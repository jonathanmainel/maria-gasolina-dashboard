import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useAuth } from "../auth";
import { CLIENT_SLUG, fetchAllRows, getClientId, isDemoMode } from "./api";
import { getMarketingSyncStatus } from "./marketing-sync";
import { demoPacingCoverage, paidPacingCoverage, type PaidCoverageRow } from "./monthly-pacing";
import { reportingToday, shiftReportingDay } from "./reporting-period";
import type { DateRange, FrontDaily } from "../types";

export type PaidPacingState = ReturnType<typeof usePaidPacingCoverage>;

export function usePaidPacingCoverage(range: DateRange, rows: FrontDaily[], enabled: boolean) {
  const { session } = useAuth();
  const userId: string | undefined = session?.user?.id;
  const today = reportingToday();
  const coverageEnd = range.end < today ? shiftReportingDay(range.end, 1) : today;
  const coverageRange = { start: range.start, end: coverageEnd };
  const enabledForPaidData = enabled && !!userId && !isDemoMode && range.start < coverageEnd;
  const status = useQuery({
    queryKey: ["marketing-sync", CLIENT_SLUG, userId, ""],
    queryFn: () => getMarketingSyncStatus(),
    enabled: enabledForPaidData, retry: false,
  });
  const daily = useQuery({
    queryKey: ["monthly-paid-coverage", CLIENT_SLUG, userId, range.start, coverageEnd],
    queryFn: async () => {
      const clientId = await getClientId();
      return fetchAllRows<PaidCoverageRow>("dashboard_daily_metrics", "source,account_id,metric_date,updated_at,spend,conversions", query =>
        query.eq("client_id", clientId).in("source", ["meta_ads", "google_ads"])
          .gte("metric_date", range.start).lte("metric_date", shiftReportingDay(coverageEnd, -1)).order("id"));
    },
    enabled: enabledForPaidData, retry: false, refetchInterval: 5 * 60_000,
  });
  const accounts = useMemo(() => status.data?.sources.flatMap(({ source, accounts }) => source === "ga4" ? [] :
    (accounts ?? []).map(account => ({ source, accountId: account.account_id, latestDate: account.last_data_date }))) ?? [], [status.data]);
  const coverage = useMemo(() => {
    if (!enabled) return undefined;
    if (isDemoMode) return demoPacingCoverage(coverageRange, rows);
    if (status.isError || daily.isError || !status.data || !daily.data) return undefined;
    return paidPacingCoverage(coverageRange, rows, daily.data, accounts);
  }, [range.start, coverageEnd, rows, enabled, accounts, status.data, status.isError, daily.data, daily.isError]);

  return {
    coverage,
    isLoading: enabledForPaidData && (status.isPending || daily.isPending),
    awaitingSync: enabled && !isDemoMode && !status.isError && accounts.some(account => !account.latestDate || account.latestDate < range.start),
  };
}
