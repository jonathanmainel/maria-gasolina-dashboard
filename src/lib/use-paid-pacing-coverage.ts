import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useAuth } from "../auth";
import { CLIENT_SLUG, fetchAllRows, getClientId, isDemoMode } from "./api";
import { getMarketingSyncStatus } from "./marketing-sync";
import { demoPacingCoverage, paidPacingCoverage, type PaidCoverageRow } from "./monthly-pacing";
import { shiftReportingDay } from "./reporting-period";
import type { DateRange, FrontDaily } from "../types";

export function usePaidPacingCoverage(range: DateRange, rows: FrontDaily[], enabled: boolean) {
  const { session } = useAuth();
  const userId: string | undefined = session?.user?.id;
  const enabledForPaidData = enabled && !!userId && !isDemoMode && range.start < range.end;
  const status = useQuery({
    queryKey: ["marketing-sync", CLIENT_SLUG, userId, ""],
    queryFn: () => getMarketingSyncStatus(),
    enabled: enabledForPaidData, retry: false,
  });
  const daily = useQuery({
    queryKey: ["monthly-paid-coverage", CLIENT_SLUG, userId, range.start, range.end],
    queryFn: async () => {
      const clientId = await getClientId();
      return fetchAllRows<PaidCoverageRow>("dashboard_daily_metrics", "source,account_id,metric_date,updated_at,spend,conversions", query =>
        query.eq("client_id", clientId).in("source", ["meta_ads", "google_ads"])
          .gte("metric_date", range.start).lte("metric_date", shiftReportingDay(range.end, -1)).order("id"));
    },
    enabled: enabledForPaidData, retry: false, refetchInterval: 5 * 60_000,
  });
  const coverage = useMemo(() => {
    if (!enabled) return undefined;
    if (isDemoMode) return demoPacingCoverage(range, rows);
    if (status.isError || daily.isError || !status.data || !daily.data) return undefined;
    const accounts = status.data.sources.flatMap(({ source, accounts }) => source === "ga4" ? [] :
      (accounts ?? []).map(account => ({ source, accountId: account.account_id })));
    return paidPacingCoverage(range, rows, daily.data, accounts);
  }, [range, rows, enabled, status.data, status.isError, daily.data, daily.isError]);

  return { coverage, isLoading: enabledForPaidData && (status.isPending || daily.isPending) };
}
