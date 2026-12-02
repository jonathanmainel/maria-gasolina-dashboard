import { describe, expect, it } from "vitest";
import { monthProgress } from "./metrics";
import { monthlyProjection, pacingAttainment, paidPacingCoverage, type PaidCoverageRow } from "./monthly-pacing";
import { monthToDate, reportingToday } from "./reporting-period";
import type { FrontDaily } from "../types";

const month = monthToDate("2026-12-02");
const day = month.start;
const accounts = [{ source: "meta_ads", accountId: "m" }, { source: "google_ads", accountId: "g" }] as const;
const allocation = (date: string, spend: number, leads: number, account = "m"): FrontDaily =>
  ({ date, front: "hospital", channel: account === "m" ? "meta_ads" : "google_ads", accountId: account, spend, leads, reach: null, clicks: 0, impressions: 0 });
const observed = (date: string, account: typeof accounts[number], spend: number | null, conversions: number | null): PaidCoverageRow => ({
  metric_date: date, source: account.source, account_id: account.accountId, spend, conversions, updated_at: "2026-12-02T04:00:00Z",
});

describe("cobertura para o pacing", () => {
  it("confirma por conta, exclui o dia parcial e projeta apenas o realizado de 01/12", () => {
    const rows = [allocation(day, 380, 2.5), allocation(month.end, 100, 1.25)];
    const dates = paidPacingCoverage(month, rows, [
      observed(day, accounts[0], 380, 2.5), observed(day, accounts[1], 0, 0),
      observed(month.end, accounts[0], 100, 1.25), observed(month.end, accounts[1], 0, 0),
    ], [...accounts]);
    expect([...dates.spend]).toEqual([day]);
    expect([...dates.leads]).toEqual([day]);
    expect(monthlyProjection(rows, "spend", dates.spend, 31, 10_000)).toMatchObject({ projected: 11_780, status: "above", completeDays: 1 });
    expect(monthlyProjection(rows, "leads", dates.leads, 31, 100)?.projected).toBeCloseTo(77.5);
    expect(pacingAttainment(480, 10_000)).toBe(4.8);
  });

  it("não interpreta ausência, cobertura parcial, conflito ou escrita em D0 como observação", () => {
    const rows = [allocation(day, 380, 2.5)];
    const onDay = { ...observed(day, accounts[0], 380, 2.5), updated_at: "2026-12-02T02:59:59Z" };
    expect(paidPacingCoverage(month, rows, [onDay, observed(day, accounts[1], 0, 0)], [...accounts]).spend.size).toBe(0);
    const meta = observed(day, accounts[0], 380, 2.5);
    expect(paidPacingCoverage(month, rows, [meta], [...accounts]).spend.size).toBe(0);
    const different = paidPacingCoverage(month, rows, [meta, observed(day, accounts[1], 0, 1)], [...accounts]);
    expect(different.spend.has(day)).toBe(true);
    expect(different.leads.has(day)).toBe(false);
    expect(paidPacingCoverage(month, rows, [meta, observed(day, accounts[1], 0.01, 0)], [...accounts]).spend.size).toBe(0);
    expect(paidPacingCoverage(month, rows, [meta, observed(day, accounts[1], null, 0)], [...accounts]).spend.size).toBe(0);
    expect(paidPacingCoverage(month, rows, [meta], []).spend.size).toBe(0);
  });

  it("preserva zero confirmado mesmo sem campanha e usa somente os dias observados", () => {
    const coverage = paidPacingCoverage(monthToDate("2026-12-04"), [], [
      observed(day, accounts[0], 0, 0), observed(day, accounts[1], 0, 0),
    ], [...accounts]);
    expect(monthlyProjection([], "spend", coverage.spend, 31, 10_000)).toMatchObject({ projected: 0, status: "below", completeDays: 1 });
    expect(monthlyProjection([], "spend", new Set(), 31, 10_000)).toBeNull();
    expect(paidPacingCoverage(monthToDate(day), [], [observed(day, accounts[0], 0, 0)], [accounts[0]]).spend.size).toBe(0);
  });

  it.each([[-6, "below"], [-5, "on"], [0, "on"], [5, "on"], [6, "above"]] as const)(
    "classifica desvio de %s dentro dos limites inclusivos", (deviation, status) => {
      const rows = [allocation(day, 100 + deviation, 0)];
      expect(monthlyProjection(rows, "spend", new Set([day]), 31, 3100)?.status).toBe(status);
      expect(monthlyProjection(rows, "spend", new Set([day]), 31, 0)?.status).toBeNull();
    },
  );

  it("distingue meta ausente, zero definido e atingimento acima de 100%", () => {
    expect(pacingAttainment(100, undefined)).toBeNull();
    expect(pacingAttainment(100, 0)).toBeNull();
    expect(pacingAttainment(null, 100)).toBeNull();
    expect(pacingAttainment(106, 100)).toBe(106);
    expect(pacingAttainment(0, 100)).toBe(0);
  });

  it.each([["2026-02-28T22:00:00Z", 28], ["2028-02-29T22:00:00Z", 29], ["2026-11-15T22:00:00Z", 30], ["2026-12-01T03:00:00Z", 31]] as const)(
    "usa o calendário civil brasileiro em %s", (instant, days) => {
      const today = reportingToday(new Date(instant));
      expect(monthProgress(monthToDate(today))).toMatchObject({ daysInMonth: days, elapsed: Number(today.slice(-2)) });
    },
  );
});
