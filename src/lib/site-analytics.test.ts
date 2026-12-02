import { describe, expect, it } from "vitest";
import {
  channelPerformance, siteDailySeries, siteMonthlySeries,
  siteSeries, siteWeeklySeries,
} from "./site-analytics";
import type { AnalyticsAcquisitionItem, AnalyticsDailyMetric } from "../types";

const day = (date: string, sessions: number, engaged: number, leads: number): AnalyticsDailyMetric => ({
  date, sessions, engaged_sessions: engaged, active_users: sessions, new_users: Math.round(sessions * 0.8),
  views: sessions * 2, events: sessions * 5, conversions: leads, revenue: 0,
  page_views: sessions * 2, scrolls: sessions, generate_leads: leads,
});

// 14 dias em dois meses, para exercitar diário, semanal e mensal com o mesmo dado.
const daily: AnalyticsDailyMetric[] = [
  day("2026-08-25", 100, 50, 5), day("2026-08-26", 100, 50, 5), day("2026-08-27", 100, 50, 5),
  day("2026-08-28", 100, 50, 5), day("2026-08-29", 100, 50, 5), day("2026-08-30", 100, 50, 5),
  day("2026-08-31", 100, 20, 1),
  day("2026-09-01", 200, 100, 10), day("2026-09-02", 200, 100, 10), day("2026-09-03", 200, 100, 10),
  day("2026-09-04", 200, 100, 10), day("2026-09-05", 200, 100, 10), day("2026-09-06", 200, 100, 10),
  day("2026-09-07", 200, 40, 2),
];

describe("séries do gráfico Tráfego e geração de leads", () => {
  it("diário devolve um ponto por dia, na ordem da data", () => {
    const series = siteDailySeries(daily);
    expect(series).toHaveLength(14);
    expect(series[0].key).toBe("2026-08-25");
    expect(series[0].label).toBe("25/08");
    expect(series.at(-1)!.key).toBe("2026-09-07");
    expect(series[0].sessions).toBe(100);
    expect(series[0].generate_leads).toBe(5);
  });

  it("diário soma dias repetidos em vez de desenhar dois pontos no mesmo rótulo", () => {
    const series = siteDailySeries([day("2026-09-01", 10, 5, 1), day("2026-09-01", 30, 10, 2)]);
    expect(series).toHaveLength(1);
    expect(series[0].sessions).toBe(40);
    expect(series[0].generate_leads).toBe(3);
    expect(series[0].engagement_rate).toBeCloseTo(37.5);
  });

  it("semanal soma blocos de 7 dias contados do início do período", () => {
    const weeks = siteWeeklySeries(daily);
    expect(weeks).toHaveLength(2);
    expect(weeks[0].label).toBe("25/08");
    expect(weeks[0].sessions).toBe(700);
    expect(weeks[0].engaged_sessions).toBe(320);
    expect(weeks[0].generate_leads).toBe(31);
    expect(weeks[1].sessions).toBe(1400);
  });

  it("mensal agrupa por mês de calendário", () => {
    const months = siteMonthlySeries(daily);
    expect(months.map((m) => m.key)).toEqual(["2026-08", "2026-09"]);
    expect(months.map((m) => m.label)).toEqual(["ago/26", "set/26"]);
    expect(months[0].sessions).toBe(700);
    expect(months[1].sessions).toBe(1400);
    expect(months[1].generate_leads).toBe(62);
  });

  it("taxa de engajamento é soma/soma, nunca média das taxas diárias", () => {
    // Médias diárias da semana 1: (6 × 50% + 1 × 20%) / 7 ≈ 45,7%.
    // O correto é 320 engajadas / 700 sessões ≈ 45,71% — aqui coincide de perto,
    // então o teste usa um caso em que média e soma/soma divergem de verdade.
    const skewed = [day("2026-09-01", 10, 10, 0), day("2026-09-02", 990, 99, 0)];
    const weeks = siteWeeklySeries(skewed);
    expect(weeks[0].engagement_rate).toBeCloseTo((109 * 100) / 1000);
    const averageOfRates = (100 + 10) / 2;
    expect(weeks[0].engagement_rate).not.toBeCloseTo(averageOfRates);
  });

  it("taxa de conversão é soma/soma, nunca média das taxas diárias", () => {
    const skewed = [day("2026-09-01", 10, 5, 5), day("2026-09-02", 990, 500, 5)];
    const months = siteMonthlySeries(skewed);
    expect(months[0].lead_rate).toBeCloseTo((10 * 100) / 1000);
    const averageOfRates = (50 + 0.5050505) / 2;
    expect(months[0].lead_rate).not.toBeCloseTo(averageOfRates);
  });

  it("um período sem dias devolve série vazia em qualquer modo", () => {
    expect(siteSeries([], "daily")).toEqual([]);
    expect(siteSeries([], "weekly")).toEqual([]);
    expect(siteSeries([], "monthly")).toEqual([]);
  });

  it("siteSeries encaminha para a agregação do modo escolhido", () => {
    expect(siteSeries(daily, "daily")).toHaveLength(14);
    expect(siteSeries(daily, "weekly")).toHaveLength(2);
    expect(siteSeries(daily, "monthly")).toHaveLength(2);
  });
});

const acquisition = (channel: string, source: string, sessions: number, engaged: number, leads: number): AnalyticsAcquisitionItem => ({
  channel_group: channel, source_medium: source, sessions, engaged_sessions: engaged,
  new_users: Math.round(sessions * 0.8), views: sessions * 2, events: sessions * 5,
  key_events: leads, generate_leads: leads,
  engagement_rate: sessions ? (engaged * 100) / sessions : null,
  lead_rate: sessions ? (leads * 100) / sessions : null,
});

const channelRows: AnalyticsAcquisitionItem[] = [
  acquisition("Cross-network", "google / cross-network", 1200, 500, 20),
  acquisition("Cross-network", "facebook / cpc", 1018, 500, 10),
  acquisition("Paid Search", "google / cpc", 1155, 600, 40),
  acquisition("Organic Search", "google / organic", 762, 500, 6),
  acquisition("Referral", "parceiro / referral", 8, 8, 4),
];

describe("performance por canal", () => {
  it("colapsa origem/mídia em um registro por canal, ordenado por sessões", () => {
    const channels = channelPerformance(channelRows);
    expect(channels.map((c) => c.channel)).toEqual(["Cross-network", "Paid Search", "Organic Search", "Referral"]);
    expect(channels[0].sessions).toBe(2218);
    expect(channels[0].generate_leads).toBe(30);
  });

  it("recalcula as taxas a partir dos totais do canal", () => {
    const [crossNetwork] = channelPerformance(channelRows);
    expect(crossNetwork.engagement_rate).toBeCloseTo((1000 * 100) / 2218);
    expect(crossNetwork.lead_rate).toBeCloseTo((30 * 100) / 2218);
  });

  it("calcula a fatia de sessões e de leads do período", () => {
    const channels = channelPerformance(channelRows);
    const total = 2218 + 1155 + 762 + 8;
    expect(channels[0].session_share).toBeCloseTo((2218 * 100) / total);
    expect(channels[1].lead_share).toBeCloseTo((40 * 100) / 80);
  });

  it("não quebra com lista vazia", () => {
    expect(channelPerformance([])).toEqual([]);
  });
});
