import { describe, expect, it } from "vitest";
import { completeWeeks, frontPerformanceSeries } from "./front-performance";
import type { FrontDaily } from "../types";

const row = (date: string, spend: number, leads: number): FrontDaily => ({
  date, front: "condominium", channel: "meta_ads", spend, leads, clicks: 1, impressions: 10, reach: null,
});

describe("séries de mídia comercial", () => {
  const range = { start: "2026-12-28", end: "2027-01-04" };
  const rows = Array.from({ length: 8 }, (_, index) => row(index < 4 ? `2026-12-${28 + index}` : `2027-01-0${index - 3}`, index + 1, index / 2));
  it("preserva datas ausentes, zero confirmado e valores fracionários", () => {
    const result = frontPerformanceSeries([row("2026-12-28", 0, 0), row("2026-12-30", 10, 0.5)], range, "daily");
    expect(result).toHaveLength(8);
    expect(result[0]).toMatchObject({ spend: 0, leads: 0, cpl: null });
    expect(result[1]).toMatchObject({ spend: null, leads: null, cpl: null });
    expect(result[2]).toMatchObject({ spend: 10, leads: .5, cpl: 20 });
  });
  it("só reconhece ausência de linhas como zero com cobertura reconciliada", () => {
    const coverage = { spend: new Set(["2026-12-29"]), leads: new Set(["2026-12-29"]) };
    const result = frontPerformanceSeries([], range, "daily", coverage);
    expect(result[0].leads).toBeNull();
    expect(result[1]).toMatchObject({ spend: 0, leads: 0, cpl: null });
    expect(result[2].leads).toBeNull();
  });
  it("agrupa segunda a domingo e calcula CPL pelos totais", () => {
    const series = frontPerformanceSeries(rows, range, "weekly");
    expect(series[0]).toMatchObject({ period: "28/12/2026 a 03/01/2027", spend: 28, leads: 10.5, cpl: 28 / 10.5 });
    expect(series[1]).toMatchObject({ period: "04/01/2027", spend: 8, leads: 3.5 });
    const partial = frontPerformanceSeries(rows.filter(item => item.date !== "2026-12-29"), range, "weekly");
    expect(partial[0]).toMatchObject({ spend: null, leads: null, cpl: null });
  });
  it("agrupa por mês e não transforma ausência em zero", () => {
    const series = frontPerformanceSeries(rows, range, "monthly");
    expect(series.map(point => point.period)).toEqual(["28/12/2026 a 31/12/2026", "01/01/2027 a 04/01/2027"]);
    expect(series[0]).toMatchObject({ spend: 10, leads: 3, cpl: 10 / 3 });
    expect(frontPerformanceSeries([], range, "monthly").every(point => point.leads == null)).toBe(true);
  });
  it("exibe apenas semanas completas anteriores ao dia vigente", () => {
    expect(completeWeeks(rows, range, "2027-01-04").weeks).toHaveLength(1);
    expect(completeWeeks(rows, range, "2027-01-03").hasCompletePeriod).toBe(false);
    const missing = completeWeeks(rows.filter(item => item.date !== "2026-12-29"), range, "2027-01-04");
    expect(missing.hasCompletePeriod).toBe(true);
    expect(missing.weeks).toHaveLength(0);
  });
});
