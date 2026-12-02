import type { Channel, DateRange, FrontDaily } from "../types";
import { reportingToday } from "./reporting-period";

export const pacingTolerancePercent = 5;
export type PacingKind = "budget" | "lead" | "limit" | "count";
export type PacingStatus = "below" | "on" | "above";

export interface PaidCoverageRow {
  source: Channel;
  account_id: string;
  metric_date: string;
  updated_at: string;
  spend: number | string | null;
  conversions: number | string | null;
}

type PaidAccount = { source: Channel; accountId: string };
export type PacingCoverage = { spend: Set<string>; leads: Set<string> };
const accountKey = (source: Channel, accountId: string) => JSON.stringify([source, accountId]);
const completedDay = (day: string, range: DateRange) => day >= range.start && day < range.end;

/** A paid date counts only with reconciled, post-close totals from every active account. */
export function paidPacingCoverage(range: DateRange, rows: FrontDaily[], daily: PaidCoverageRow[], accounts: PaidAccount[]): PacingCoverage {
  const result: PacingCoverage = { spend: new Set(), leads: new Set() };
  if (!accounts.length) return result;
  const expected = new Set(accounts.map(account => accountKey(account.source, account.accountId)));
  const allocated = new Map<string, Map<string, { spend: number; leads: number }>>();
  const observed = new Map<string, Map<string, PaidCoverageRow>>();
  for (const row of rows) {
    if (!completedDay(row.date, range)) continue;
    const day = allocated.get(row.date) ?? new Map();
    const key = accountKey(row.channel, row.accountId ?? "");
    const values = day.get(key) ?? { spend: 0, leads: 0 };
    values.spend += row.spend;
    values.leads += row.leads;
    day.set(key, values);
    allocated.set(row.date, day);
  }
  for (const row of daily) {
    const updatedAt = new Date(row.updated_at);
    if (!completedDay(row.metric_date, range) || !Number.isFinite(updatedAt.getTime()) || reportingToday(updatedAt) <= row.metric_date) continue;
    const day = observed.get(row.metric_date) ?? new Map();
    day.set(accountKey(row.source, row.account_id), row);
    observed.set(row.metric_date, day);
  }
  for (const [date, day] of observed) {
    const used = allocated.get(date);
    if (used && [...used.keys()].some(key => !expected.has(key))) continue;
    const matches = (field: "spend" | "conversions", metric: keyof PacingCoverage, tolerance: number) => [...expected].every(key => {
      const reference = day.get(key)?.[field];
      const value = used?.get(key)?.[metric] ?? 0;
      if (reference == null || reference === "") return false;
      const sourceValue = Number(reference);
      if (value === 0 || sourceValue === 0) return value === sourceValue;
      return Math.abs(sourceValue - value) < tolerance;
    });
    if (matches("spend", "spend", 0.011)) result.spend.add(date);
    if (matches("conversions", "leads", 0.000001)) result.leads.add(date);
  }
  return result;
}

export function demoPacingCoverage(range: DateRange, rows: FrontDaily[]) {
  const dates = new Set(rows.filter(row => completedDay(row.date, range)).map(row => row.date));
  return { spend: dates, leads: dates };
}

export function pacingAttainment(actual: number | null, goal: number | null | undefined) {
  return goal != null && Number.isFinite(goal) && goal > 0 && actual != null && Number.isFinite(actual) ? actual / goal * 100 : null;
}

export function monthlyProjection(rows: FrontDaily[], metric: keyof PacingCoverage, dates: Set<string> | undefined, daysInMonth: number, goal?: number) {
  if (!dates?.size) return null;
  const achieved = rows.reduce((total, row) => dates.has(row.date) ? total + row[metric] : total, 0);
  const ratio = dates.size / daysInMonth;
  const projected = achieved / ratio;
  const attainment = pacingAttainment(projected, goal);
  const deviation = attainment == null ? null : attainment - 100;
  // Round only for threshold comparison to keep both inclusive boundaries exact.
  const rounded = deviation == null ? null : Number(deviation.toFixed(9));
  const status: PacingStatus | null = rounded == null ? null : rounded < -pacingTolerancePercent ? "below" : rounded > pacingTolerancePercent ? "above" : "on";
  return { projected, status, completeDays: dates.size, ratio, deviation };
}

export type MonthlyProjection = ReturnType<typeof monthlyProjection>;
