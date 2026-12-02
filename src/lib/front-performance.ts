import { format, parseISO, startOfWeek } from "date-fns";
import type { DateRange, FrontDaily } from "../types";
import { reportingDays, shiftReportingDay } from "./reporting-period";
import { monthLabel, totals } from "./metrics";
import { shortDate } from "./format";
import type { PacingCoverage } from "./monthly-pacing";

export type FrontChartMode = "daily" | "weekly" | "monthly";
export interface FrontChartPoint { label: string; period: string; leads: number | null; spend: number | null; cpl: number | null }
const iso = (date: Date) => format(date, "yyyy-MM-dd");
const periodLabel = (start: string, end = start) => {
  const full = (date: string) => format(parseISO(date), "dd/MM/yyyy");
  return start === end ? full(start) : `${full(start)} a ${full(end)}`;
};

export function frontPerformanceSeries(rows: FrontDaily[], range: DateRange, mode: FrontChartMode, coverage?: PacingCoverage, today?: string): FrontChartPoint[] {
  const buckets = new Map<string, { start: string; end: string; dates: string[]; rows: FrontDaily[] }>();
  for (let index = 0; index < reportingDays(range); index++) {
    const date = shiftReportingDay(range.start, index);
    const key = mode === "daily" ? date : mode === "weekly" ? iso(startOfWeek(parseISO(date), { weekStartsOn: 1 })) : date.slice(0, 7);
    const bucket = buckets.get(key) ?? { start: date, end: date, dates: [], rows: [] };
    bucket.end = date;
    bucket.dates.push(date);
    buckets.set(key, bucket);
  }
  for (const row of rows) {
    if (row.date < range.start || row.date > range.end) continue;
    const key = mode === "daily" ? row.date : mode === "weekly" ? iso(startOfWeek(parseISO(row.date), { weekStartsOn: 1 })) : row.date.slice(0, 7);
    buckets.get(key)?.rows.push(row);
  }
  return [...buckets.values()].map(bucket => {
    const dates = new Set(bucket.rows.map(row => row.date));
    const available = bucket.dates.every(date => date === today ? dates.has(date)
      : coverage ? coverage.leads.has(date) && coverage.spend.has(date) : dates.has(date));
    const result = available ? totals(bucket.rows) : null;
    const label = mode === "daily" ? shortDate(bucket.start)
      : mode === "monthly" ? monthLabel(bucket.start.slice(0, 7))
      : `${shortDate(bucket.start)}–${shortDate(bucket.end)}`;
    return { label, period: periodLabel(bucket.start, bucket.end), leads: result?.leads ?? null, spend: result?.spend ?? null, cpl: result?.cpl ?? null };
  });
}

export function completeWeeks(rows: FrontDaily[], range: DateRange, today: string, coverage?: PacingCoverage) {
  const periods = frontPerformanceSeries(rows, range, "weekly", coverage);
  const end = range.end < today ? range.end : shiftReportingDay(today, -1);
  const eligible = periods.filter(point => {
    const [start, finish] = point.period.split(" a ").map(value => value.split("/").reverse().join("-"));
    return start && finish && start >= range.start && finish <= end && reportingDays({ start, end: finish }) === 7
      && iso(startOfWeek(parseISO(start), { weekStartsOn: 1 })) === start;
  });
  return { weeks: eligible.filter(point => point.leads != null), hasCompletePeriod: eligible.length > 0 };
}
