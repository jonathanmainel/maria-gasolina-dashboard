import { byFront, byPlaces, dailySeries, inRange, totals } from "./metrics";
import { reportingDays, shiftReportingDay } from "./reporting-period";
import type { DateRange, FrontDaily, OrganicDaily } from "../types";

export function trendWindows(range: DateRange, today: string) {
  const end = range.end < today ? range.end : shiftReportingDay(today, -1);
  const half = Math.floor(reportingDays({ start: range.start, end }) / 2);
  if (half < 2) return null;

  const recentStart = shiftReportingDay(end, 1 - half);
  return {
    earlier: { start: shiftReportingDay(recentStart, -half), end: shiftReportingDay(recentStart, -1) },
    recent: { start: recentStart, end },
  };
}

type TrendWindows = NonNullable<ReturnType<typeof trendWindows>>;
type TrendPoint = number | null;

export interface TrendMetric {
  earlier: TrendPoint;
  recent: TrendPoint;
  points: TrendPoint[];
}

export const LEAD_TREND_TOLERANCE = 0.05;

export function leadTrend(recent: number | null, earlier: number | null) {
  if (recent == null || earlier == null) return { status: "unavailable", change: null } as const;
  if (earlier === 0) {
    if (recent > 0) return { status: "growth", change: null } as const;
    if (recent === 0) return { status: "stable", change: 0 } as const;
    return { status: "unavailable", change: null } as const;
  }
  const change = ((recent - earlier) / earlier) * 100;
  const status = change > LEAD_TREND_TOLERANCE * 100 + 1e-10 ? "growth"
    : change < -LEAD_TREND_TOLERANCE * 100 - 1e-10 ? "decline" : "stable";
  return { status, change } as const;
}

function paidTrends(rows: FrontDaily[], windows: TrendWindows, dates: string[], covered: { earlier: boolean; recent: boolean }) {
  const earlierRows = inRange(rows, windows.earlier);
  const recentRows = inRange(rows, windows.recent);
  const series = new Map(dailySeries([...earlierRows, ...recentRows]).map(day => [day.date, day]));
  const earlier = covered.earlier && earlierRows.length ? totals(earlierRows) : null;
  const recent = covered.recent && recentRows.length ? totals(recentRows) : null;
  const metric = (key: "spend" | "leads" | "cpl"): TrendMetric => ({
    earlier: earlier?.[key] ?? null,
    recent: recent?.[key] ?? null,
    points: dates.map(date => series.get(date)?.[key] ?? null),
  });
  return { spend: metric("spend"), leads: metric("leads"), cpl: metric("cpl") };
}

function followersTrend(rows: OrganicDaily[], windows: TrendWindows, dates: string[]): TrendMetric {
  const instagram = new Map<string, number>();
  const facebook = new Map<string, number>();
  for (const row of rows) {
    const platform = row.platform === "instagram" ? instagram : facebook;
    if (Number.isFinite(row.new_followers)) platform.set(row.date, row.new_followers);
  }

  const points = dates.map(date => {
    const ig = instagram.get(date);
    const fb = facebook.get(date);
    return ig == null || fb == null ? null : ig + fb;
  });
  const sum = (values: TrendPoint[]) =>
    values.reduce<TrendPoint>((total, value) => total == null || value == null ? null : total + value, 0);
  const half = reportingDays(windows.earlier);
  return { earlier: sum(points.slice(0, half)), recent: sum(points.slice(half)), points };
}

export function periodTrends(range: DateRange, today: string, paidRows: FrontDaily[], organicRows: OrganicDaily[]) {
  const windows = trendWindows(range, today);
  if (!windows) return null;

  const span = { start: windows.earlier.start, end: windows.recent.end };
  const dates = Array.from({ length: reportingDays(span) }, (_, index) => shiftReportingDay(span.start, index));
  const paidInWindows = inRange(paidRows, span);
  // Uma data sem registros de mídia não confirma atividade nem inatividade.
  const paidDates = new Set(paidInWindows.map(row => row.date));
  const half = reportingDays(windows.earlier);
  const covered = {
    earlier: dates.slice(0, half).every(date => paidDates.has(date)),
    recent: dates.slice(half).every(date => paidDates.has(date)),
  };

  return {
    windows,
    general: paidTrends(paidInWindows.filter(row => row.front !== "unclassified"), windows, dates, covered),
    places: paidTrends(byPlaces(paidInWindows), windows, dates, covered),
    expansion: paidTrends(byFront(paidInWindows, "franchise"), windows, dates, covered),
    followers: followersTrend(organicRows, windows, dates),
    paidCoverageIncomplete: !covered.earlier || !covered.recent,
  };
}
