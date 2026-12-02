// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { buildCrmSummary } from "../lib/crm";
import { emptyTotals, organicSummary } from "../lib/metrics";
import type { DashboardData } from "../lib/use-dashboard";
import type { Front } from "../types";
import { ExecutiveView, executiveDailySeries } from "./Executive";

vi.mock("../lib/goals", () => ({
  useGoals: () => ({ media_budget: 0, leads_franchise: 0, leads_condominium: 0, posts: 0, stories: 0 }),
}));
vi.mock("../components/three/BrazilMap", () => ({ BrazilMap: () => null }));
// Sem Supabase configurado a leitura da base falha: é de propósito, para provar
// que a Visão executiva inteira continua de pé quando só o mapa cai.
vi.mock("../lib/supabase", () => ({ isSupabaseConfigured: false, supabase: null }));

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

// Resumo real e vazio, em vez de um objeto parcial: assim a fixture acompanha
// o contrato de CrmSummary sozinha quando ele muda.
const emptyCrm = (front: Front) =>
  buildCrmSummary(front, { stages: {}, stage_days: {}, avg_ticket: 0 }, { contracts_closed: 0, revenue: 0 }, { rows: [] });
const front = { current: emptyTotals, previous: emptyTotals, rows: [], prevRows: [] };
const data = {
  all: { current: emptyTotals, previous: emptyTotals },
  franchise: front, condominium: front, places: front, placesCampaigns: [],
  instagram: { current: organicSummary([], "instagram"), previous: organicSummary([], "instagram") },
  facebook: { current: organicSummary([], "facebook"), previous: organicSummary([], "facebook") },
  current: [], paidRows: [], previous: [], organicRows: [], unclassified: { campaigns: [], spend: 0, leads: 0 },
  crm: { franchise: emptyCrm("franchise"), condominium: emptyCrm("condominium") },
  delivery: { posts_published: 0, stories_published: 0 },
} as unknown as DashboardData;

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const view = () => render(
  <ExecutiveView data={data} range={{ start: "2026-09-01", end: "2026-09-23" }} today="2026-09-24" onNavigate={() => undefined} />,
  { wrapper },
);

describe("Visão Executiva sem GA4", () => {
  it("preserva os blocos executivos e não duplica a seção Site", () => {
    view();
    expect(screen.getByText("O crescimento da rede,")).not.toBeNull();
    expect(screen.getByText("Evolução diária por frente")).not.toBeNull();
    expect(screen.queryByText("Site · Google Analytics 4")).toBeNull();
    expect(screen.queryByText("Aquisição")).toBeNull();
  });

  it("segue de pé quando a base de unidades não carrega", async () => {
    const { container } = view();
    await waitFor(
      () => expect(screen.getByText("Não foi possível carregar a distribuição das unidades.")).not.toBeNull(),
      { timeout: 5000 },
    );
    expect(screen.getByText("Evolução diária por frente")).not.toBeNull();
    expect(screen.getByText("Ritmo do mês contra as metas")).not.toBeNull();
    // Nenhum resquício do mapa fictício aparece no lugar do mapa real.
    const text = container.textContent ?? "";
    expect(text).not.toContain("147");
    expect(text).not.toMatch(/praça/i);
    expect(text).not.toMatch(/leads em negociação/i);
  });
});

it("agrega Places por dia e preserva lacunas e zero em todas as séries", () => {
  const base = { date: "2026-11-01", channel: "meta_ads" as const, clicks: 0, impressions: 0, reach: null };
  const rows = [
    { ...base, front: "condominium" as const, spend: 10, leads: 1 },
    { ...base, front: "hospital" as const, spend: 20, leads: 1.5 },
    { ...base, front: "places_unassigned" as const, spend: 5, leads: 0 },
    { ...base, front: "franchise" as const, spend: 0, leads: 0 },
  ];
  const range = { start: "2026-11-01", end: "2026-11-02" };
  expect(executiveDailySeries(rows, range, "leads")).toEqual([{ label: "01/11", Places: 2.5, Expansão: 0 }, { label: "02/11", Places: null, Expansão: null }]);
  expect(executiveDailySeries(rows, range, "spend")[0]).toMatchObject({ Places: 35, Expansão: 0 });
  expect(executiveDailySeries(rows, range, "cpl")[0]).toMatchObject({ Places: 14, Expansão: null });
});
