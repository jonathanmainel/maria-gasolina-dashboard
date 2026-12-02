import { describe, expect, it } from "vitest";
import { demoOrganicDaily } from "../data/demo";
import { leadTrend, periodTrends, trendWindows } from "./period-trends";
import { reportingDays, reportingToday, shiftReportingDay } from "./reporting-period";
import type { FrontDaily, PaidFront } from "../types";

const start = "2026-11-01";
const today = "2026-12-02";
const range = { start, end: "2026-11-05" };

describe("classificação da tendência de leads", () => {
  it.each([
    [106, 100, "growth", 6],
    [105, 100, "stable", 5],
    [95, 100, "stable", -5],
    [94, 100, "decline", -6],
    [0, 0, "stable", 0],
    [0.5, 0, "growth", null],
    [null, 0, "unavailable", null],
    [0, null, "unavailable", null],
  ] as const)("classifica %s contra %s", (recent, earlier, status, change) => {
    expect(leadTrend(recent, earlier)).toEqual({ status, change });
  });
});

function row(date: string, spend: number, leads: number, front: PaidFront = "franchise"): FrontDaily {
  return { date, front, channel: "meta_ads", spend, leads, clicks: 0, impressions: 0, reach: null };
}

describe("janelas de Tendências", () => {
  it.each([1, 3, 4, 7, 14, 15, 28, 29, 30, 31])("divide %i dias completos pelo calendário, com janelas iguais", days => {
    const start = "2026-10-01";
    const end = shiftReportingDay(start, days - 1);
    const windows = trendWindows({ start, end }, today);
    if (days < 4) {
      expect(windows).toBeNull();
      return;
    }

    expect(windows).not.toBeNull();
    const { earlier, recent } = windows!;
    expect(earlier.start).toBe(shiftReportingDay(start, days % 2));
    expect(recent.start).toBe(shiftReportingDay(earlier.end, 1));
    expect(recent.end).toBe(end);
    expect([reportingDays(earlier), reportingDays(recent)]).toEqual([Math.floor(days / 2), Math.floor(days / 2)]);
  });

  it("usa o dia civil de Brasília e exclui hoje e datas futuras", () => {
    const range = { start: "2026-12-01", end: "2026-12-16" };
    expect(reportingToday(new Date("2026-12-16T02:59:59Z"))).toBe("2026-12-15");
    expect(trendWindows(range, reportingToday(new Date("2026-12-16T02:59:59Z")))).toEqual({
      earlier: { start: "2026-12-01", end: "2026-12-07" },
      recent: { start: "2026-12-08", end: "2026-12-14" },
    });
    expect(trendWindows({ start: "2026-12-13", end: "2026-12-16" }, "2026-12-16")).toBeNull();
    expect(trendWindows({ start: "2026-12-16", end: "2026-12-16" }, "2026-12-16")).toBeNull();
  });

  it("atravessa meses e anos com datas consecutivas", () => {
    expect(trendWindows({ start: "2026-12-28", end: "2027-01-04" }, "2027-01-04")).toEqual({
      earlier: { start: "2026-12-29", end: "2026-12-31" },
      recent: { start: "2027-01-01", end: "2027-01-03" },
    });
    expect(trendWindows({ start, end: "2026-11-30" }, today)).toEqual({
      earlier: { start, end: "2026-11-15" },
      recent: { start: "2026-11-16", end: "2026-11-30" },
    });
  });
});

describe("agregação de Tendências", () => {
  const dates = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"];
  const [a, b, c, d] = dates;

  it("reaproveita Places consolidado, exclui não classificados e mantém o CPL ponderado com frações", () => {
    const subcategories = ["condominium", "hospital", "gym", "company", "general", "places_unassigned"] as const;
    const rows = [
      ...subcategories.map(front => row(d, 10, .5, front)),
      row(a, 10, 1, "condominium"), row(b, 20, 4, "hospital"), row(c, 30, 1.25, "gym"),
      row(a, 5, .5), row(b, 15, 1), row(c, 70, .25), row(d, 10, 2),
      row(d, 400, 100, "unclassified"), row(start, 900, 90, "company"), row("2026-11-06", 700, 70, "gym"),
    ];
    const { general, places, expansion } = periodTrends({ start, end: "2026-11-06" }, "2026-11-06", rows, [])!;
    expect(general.spend).toEqual({ earlier: 50, recent: 170, points: [15, 35, 100, 70] });
    expect(general.leads).toEqual({ earlier: 6.5, recent: 6.5, points: [1.5, 5, 1.5, 5] });
    expect(general.cpl.recent).toBeCloseTo(170 / 6.5);
    expect(general.cpl.earlier).toBeCloseTo(50 / 6.5);
    expect(places.leads.recent).toBe(4.25);
    expect(places.spend.recent).toBe(90);
    expect(expansion.leads.recent).toBe(2.25);
    for (const window of ["earlier", "recent"] as const) {
      expect(general.leads[window]).toBe(places.leads[window]! + expansion.leads[window]!);
      expect(general.spend[window]).toBe(places.spend[window]! + expansion.spend[window]!);
    }
  });

  it("mantém lacunas na série e só usa totais de janelas com registros no calendário de mídia", () => {
    const rows = [row(a, 0, 2, "hospital"), row(c, 20, 0), row(d, 30, 0)];
    const { general, expansion, places, paidCoverageIncomplete } = periodTrends(range, today, rows, [])!;
    expect(paidCoverageIncomplete).toBe(true);
    expect(general.spend).toEqual({ earlier: null, recent: 50, points: [0, null, 20, 30] });
    expect(expansion.leads).toEqual({ earlier: null, recent: 0, points: [null, null, 0, 0] });
    expect(general.cpl.recent).toBeNull();
    expect(places.spend.recent).toBeNull();
  });

  it("mantém zeros que foram registrados, inclusive CPL zero quando há leads e não há investimento", () => {
    const rows = [row(a, 0, 0), row(b, 0, 0), row(c, 0, .25), row(d, 0, 2)];
    const { general, places } = periodTrends(range, today, rows, [])!;
    expect(general.spend.earlier).toBe(0);
    expect(general.leads.earlier).toBe(0);
    expect(general.cpl).toEqual({ earlier: null, recent: 0, points: [null, null, 0, 0] });
    expect(places.leads.recent).toBeNull();
  });

  it("compara novos seguidores com os mesmos dias e exige dados de IG e FB", () => {
    const examples = Object.fromEntries(demoOrganicDaily.map(row => [row.platform, row]));
    const organic = dates.flatMap((date, index) => (["instagram", "facebook"] as const).map(platform => ({
      ...examples[platform], date, new_followers: index,
    })));
    expect(periodTrends(range, today, [], organic)?.followers).toEqual({ earlier: 2, recent: 10, points: [0, 2, 4, 6] });
    expect(periodTrends(range, today, [], organic.slice(1))?.followers).toEqual({ earlier: null, recent: 10, points: [null, 2, 4, 6] });
  });
});
