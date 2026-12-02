// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCrmSummary } from "../lib/crm";
import { defaultManualData } from "../lib/manual-inputs";
import { emptyTotals, totals } from "../lib/metrics";
import type { DashboardData } from "../lib/use-dashboard";
import type { CampaignRow, Front, FrontDaily } from "../types";
import { FrontView } from "./FrontView";
import { PeriodComparisonProvider } from "../components/ui/period-comparison";
import { comparisonPeriod } from "../lib/reporting-period";

vi.mock("../lib/supabase", () => ({ supabase: null, isSupabaseConfigured: false }));
vi.mock("../lib/goals", () => ({ useGoals: vi.fn(() => defaultManualData.goals) }));
vi.mock("../lib/api", async (original) => ({
  ...await original<typeof import("../lib/api")>(),
  getAllEntities: vi.fn(async () => ({ items: [], truncated: false })),
  getAllPmax: vi.fn(async () => ({ items: [], truncated: false })),
  getClientId: vi.fn(async () => 1),
}));

import { getAllEntities, getAllPmax } from "../lib/api";
import { useGoals } from "../lib/goals";

beforeAll(() => {
  window.matchMedia ??= ((media: string) => ({ matches: true, media, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);
const range = { start: "2026-09-01", end: "2026-09-30" };
const row = (front: Front, channel: "meta_ads" | "google_ads", spend: number, leads: number): FrontDaily => ({
  date: "2026-09-03", front, channel, spend, leads, clicks: 100, impressions: 1000, reach: 900,
});
const rows = [row("franchise", "meta_ads", 120, 6), row("franchise", "google_ads", 80, 2), row("condominium", "meta_ads", 90, 3), row("condominium", "google_ads", 60, 2)];
const frontData = (front: Front) => ({ current: totals(rows.filter((r) => r.front === front)), previous: { ...emptyTotals, spend: 50, leads: 1, cpl: 50 }, rows: rows.filter((r) => r.front === front), prevRows: [row(front, "meta_ads", 50, 1)] });
const campaign = (front: Front): CampaignRow => ({ id: front, name: `Campanha existente ${front}`, front, channel: "meta_ads", objective: "Leads", status: "ACTIVE", spend: 90, leads: 3, clicks: 100, impressions: 1000, cpl: 30, cpc: .9, ctr: 10 });
const crm = (front: Front) => buildCrmSummary(front, { stages: {}, stage_days: {}, avg_ticket: 0 }, { contracts_closed: 0, revenue: 0 }, { rows: [] });
const empty = { current: emptyTotals, previous: emptyTotals, rows: [], prevRows: [] };
const data = { franchise: frontData("franchise"), condominium: frontData("condominium"), company: empty, gym: empty, hospital: empty, campaigns: [campaign("franchise"), campaign("condominium")], creatives: [], crm: { franchise: crm("franchise"), condominium: crm("condominium"), company: buildCrmSummary("company", null, null, {rows: []}), gym: buildCrmSummary("gym", null, null, {rows: []}), hospital: buildCrmSummary("hospital", null, null, {rows: []}) } } as unknown as DashboardData;

function show(front: "franchise" | "condominium" | "company" | "gym" | "hospital", passedData: DashboardData = data) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><PeriodComparisonProvider enabled range={range} previous={comparisonPeriod(range, "mtd").previous}><FrontView front={front} data={passedData} range={range} onNavigate={() => {}} /></PeriodComparisonProvider></QueryClientProvider>);
}
const kpiArticle = (name: string) => screen.getAllByText(name, { exact: true }).find((element) => element.closest(".kpi"))!.closest("article")!;
const kpi = (name: string) => within(kpiArticle(name));
const kpiValue = (name: string) => kpiArticle(name).querySelector(".kpi-value strong")!.textContent;

describe("frentes sem fonte associada", () => {
  it.each([["company", "empresas"], ["gym", "academias"], ["hospital", "hospitais"]] as const)("%s mantém a estrutura com dados ausentes", (front, label) => {
    show(front);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(`Captação de ${label}`);
    expect(document.querySelectorAll(".grid-5 .kpi")).toHaveLength(5);
    document.querySelectorAll(".grid-5 .kpi-value strong").forEach(value => expect(value.textContent).toBe("—"));
    expect(screen.getByText("Dados ainda não disponíveis para esta frente.")).toBeTruthy();
    expect(screen.queryByText(/Campanha existente/)).toBeNull();
    expect(screen.getByText(/Funil comercial/)).toBeTruthy();
    expect(screen.getByText("Etapas comerciais desta frente aguardam configuração.")).toBeTruthy();
    expect(document.querySelectorAll(".funnel3d-row")).toHaveLength(0);
  });

  it("aplica o filtro sem consultar detalhamento ausente", async () => {
    show("company");
    fireEvent.click(screen.getByRole("tab", { name: "Google Ads" }));
    await Promise.resolve();
    expect(getAllEntities).not.toHaveBeenCalled();
    expect(getAllPmax).not.toHaveBeenCalled();
    expect(kpi("Investimento").getByText("—")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Criativos que mais geram leads" })).toBeNull();
  });
});

describe("compatibilidade das frentes conectadas", () => {
  it.each([["franchise", "R$ 200,00", "8", "R$ 25,00", "R$ 120,00", "6"], ["condominium", "R$ 150,00", "5", "R$ 30,00", "R$ 90,00", "3"]] as const)("%s preserva totais, campanha, comparação e filtro", (front, spend, leads, cpl, metaSpend, metaLeads) => {
    const before = JSON.stringify(data);
    show(front);
    expect(kpiValue("Investimento")).toBe(spend);
    expect(kpiValue("Leads")).toBe(leads);
    expect(kpiValue("Custo por lead")).toBe(cpl);
    expect(kpi("Investimento").getByText(/de 01\/08 a 30\/08/)).not.toBeNull();
    expect(screen.getAllByText(`Campanha existente ${front}`).length).toBeGreaterThan(0);
    expect(screen.queryByText(`Campanha existente ${front === "franchise" ? "condominium" : "franchise"}`)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Meta Ads" }));
    expect(kpiValue("Investimento")).toBe(metaSpend);
    expect(kpiValue("Leads")).toBe(metaLeads);
    expect(JSON.stringify(data)).toBe(before);
  });
});
