// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoDelivery, demoGoals } from "../data/demo";
import { buildCrmSummary } from "../lib/crm";
import { integer, money } from "../lib/format";
import { emptyTotals, organicSummary, totals } from "../lib/metrics";
import type { DashboardData } from "../lib/use-dashboard";
import type { DateRange, Front, FrontDaily } from "../types";
import { ExecutiveView } from "./Executive";
import { PeriodComparisonProvider } from "../components/ui/period-comparison";
import { Presentation } from "./Presentation";

const mode = vi.hoisted(() => ({ demo: false }));
vi.mock("../lib/api", async (original) => ({ ...await original<typeof import("../lib/api")>(), get isDemoMode() { return mode.demo; } }));
vi.mock("../lib/goals", () => ({ useGoals: () => demoGoals }));
vi.mock("../components/DataRefreshPanel", () => ({ DataRefreshPanel: () => null }));
vi.mock("../components/NetworkHero", () => ({ NetworkHero: () => <section>Rede</section> }));
vi.mock("../lib/network-units", () => ({ useNetworkUnits: () => ({ data: null }), toMapCities: () => [] }));
vi.mock("./FrontView", () => ({ CreativeCard: () => null }));
vi.mock("motion/react", async (original) => ({ ...await original<typeof import("motion/react")>(), useReducedMotion: () => true }));

afterEach(() => { cleanup(); mode.demo = false; });
const range = { start: "2026-09-20", end: "2026-09-23" };
const rows: FrontDaily[] = [
  { date: range.start, front: "franchise", channel: "meta_ads", spend: 500, leads: 16, clicks: 100, impressions: 1000, reach: 900 },
  { date: "2026-09-21", front: "franchise", channel: "meta_ads", spend: 100, leads: 4, clicks: 0, impressions: 0, reach: null },
  { date: "2026-09-22", front: "condominium", channel: "google_ads", spend: 200, leads: 8, clicks: 80, impressions: 900, reach: 800 },
  { date: range.end, front: "condominium", channel: "google_ads", spend: 100, leads: 2, clicks: 0, impressions: 0, reach: null },
];
const paid = (front: Front) => ({ current: totals(rows.filter((r) => r.front === front)), previous: emptyTotals, rows: rows.filter((r) => r.front === front), prevRows: [] });
const manual = (front: Front, contracts: number, revenue: number) => buildCrmSummary(front, { stages: { lead: 4 }, stage_days: {}, avg_ticket: 0 }, { contracts_closed: contracts, revenue }, { rows });
function fixture(origin: DashboardData["organicOrigin"] | undefined = "demo"): DashboardData {
  return {
    organicOrigin: origin, paidOrigin: "supabase", manualStorage: "supabase",
    all: { current: totals(rows), previous: emptyTotals }, franchise: paid("franchise"), condominium: paid("condominium"), places: paid("condominium"), placesCampaigns: [],
    current: rows, paidRows: rows, previous: [], organicRows: [], organicPrevRows: [], unclassified: { campaigns: [], spend: 0, leads: 0 },
    instagram: { current: { ...organicSummary([], "instagram"), followers: 4321, new_followers: 11, dms: 17 }, previous: organicSummary([], "instagram") },
    facebook: { current: { ...organicSummary([], "facebook"), followers: 1234, new_followers: 7, dms: 13 }, previous: organicSummary([], "facebook") },
    crm: { franchise: manual("franchise", 2, 40000), condominium: manual("condominium", 3, 60000) },
    delivery: demoDelivery, creatives: [], posts: [],
  } as unknown as DashboardData;
}
function kpi(label: string) {
  return screen.getByText(label, { exact: true }).closest(".kpi") as HTMLElement;
}
const value = (label: string) => kpi(label).querySelector(".kpi-value strong")?.textContent;
function executive(data = fixture(), selected: DateRange = range, today = "2026-09-24") {
  return render(<ExecutiveView data={data} range={selected} today={today} onNavigate={() => undefined} />);
}
function presentation(data = fixture()) {
  const result = render(<Presentation data={data} range={range} onExit={() => undefined} />);
  fireEvent.click(screen.getByRole("button", { name: "Pausar" }));
  return result;
}
function goToSlide(id: string) {
  for (let index = 0; index < 40 && document.querySelector('.present-slide')?.getAttribute('data-slide') !== id; index++) fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
  expect(document.querySelector('.present-slide')?.getAttribute('data-slide')).toBe(id);
}
function organicSlide() { goToSlide('organic'); }

describe("origem do Organico nas visualizacoes operacionais", () => {
  it("organiza os blocos de mídia e avalia metas independentemente da comparação", () => {
    const data = fixture();
    data.configuredGoals = { cpl_condominium: 30, cpl_franchise: 20 };
    data.places.current = { ...data.places.current, cpl: 30 };
    data.franchise.current = { ...data.franchise.current, cpl: 25 };
    data.places.previous = { ...data.places.previous, cpl: 40 };
    data.franchise.previous = { ...data.franchise.previous, cpl: 20 };
    data.places.prevRows = [rows[0]];
    data.franchise.prevRows = [rows[0]];
    const tree = (enabled: boolean) => <PeriodComparisonProvider enabled={enabled} range={range} previous={{ start: "2026-09-16", end: "2026-09-19" }}>
      <ExecutiveView data={data} range={range} today="2026-09-24" onNavigate={() => undefined} />
    </PeriodComparisonProvider>;
    const { rerender } = render(tree(true));
    const efficiency = screen.getByRole("heading", { name: "Eficiência por frente" }).closest<HTMLElement>(".panel")!;
    expect(within(efficiency).getByText("Dentro da meta")).toBeTruthy();
    expect(within(efficiency).getByText("Acima da meta")).toBeTruthy();
    expect(efficiency.querySelectorAll(".delta")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Evolução diária por frente" }).compareDocumentPosition(screen.getByRole("heading", { name: "Tendências no período" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Resultado do período" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Pipeline por etapa · Expansão" }).closest(".panel")?.textContent).not.toContain("% do pipeline aberto");
    const origin = screen.getByRole("heading", { name: "Origem dos leads" }).closest(".panel")!;
    expect(origin.textContent).toContain("66,67%");
    expect(origin.textContent).toContain("33,33%");
    expect(origin.textContent).toContain("Total de leads: 30");
    rerender(tree(false));
    expect(efficiency.querySelectorAll(".delta")).toHaveLength(0);
    expect(within(efficiency).getByText("Dentro da meta")).toBeTruthy();
    expect(within(efficiency).getByText("Acima da meta")).toBeTruthy();
    data.places.current = { ...data.places.current, cpl: 29 };
    data.franchise.current = { ...data.franchise.current, cpl: null };
    rerender(tree(false));
    expect(within(efficiency).getByText("Dentro da meta")).toBeTruthy();
    expect(within(efficiency).queryByText("Acima da meta")).toBeNull();
  });

  it("exibe meta indefinida e omite avaliação quando o CPL está ausente", () => {
    const data = fixture();
    data.configuredGoals = {};
    data.places.current = { ...data.places.current, cpl: null };
    executive(data);
    const efficiency = screen.getByRole("heading", { name: "Eficiência por frente" }).closest<HTMLElement>(".panel")!;
    expect(efficiency.textContent).toContain("Meta não definida");
    expect(efficiency.textContent).not.toContain("Dentro da meta");
    expect(efficiency.textContent).not.toContain("Acima da meta");
  });
  it.each(["demo", undefined] as const)("Executiva: origem %s indisponivel, sem somar demonstracao ao mix", (origin) => {
    const data = fixture(); data.organicOrigin = origin as DashboardData["organicOrigin"];
    executive(data);
    for (const label of ["Novos seguidores (IG + FB)", "Novos seguidores"]) {
      expect(value(label)).toBe("—");
      expect(kpi(label).querySelector(".delta")).toBeNull();
      expect(kpi(label).querySelector(".kpi-foot")?.textContent).toContain("Integração orgânica pendente");
    }
    expect(screen.queryByRole("link", { name: "Orgânico" })).toBeNull();
    expect(screen.queryByText("Orgânico (DMs + perfil)")).toBeNull();
    expect(screen.queryByText("Modo demonstração.")).toBeNull();
    expect(value("Investimento em mídia")).toBe(money(900));
    expect(value("Leads gerados (todas as frentes)")).toBe("30");
  });

  it("Executiva: ausência de linhas de mídia deixa os indicadores principais sem valor", () => {
    const data = fixture();
    data.current = [];
    data.paidRows = [];
    data.all.current = emptyTotals;
    executive(data);
    expect(value("Investimento em mídia")).toBe("—");
    expect(value("Leads gerados (todas as frentes)")).toBe("—");
    expect(value("Custo por lead médio")).toBe("—");
  });

  it("Tendências divide os totais de investimento e leads da mesma janela", () => {
    const data = fixture();
    data.current = [
      { ...rows[0], date: "2026-09-01", spend: 30, leads: 1 },
      { ...rows[0], date: "2026-09-02", spend: 30, leads: 3 },
      { ...rows[0], date: "2026-09-03", spend: 30, leads: 1 },
      { ...rows[0], date: "2026-09-04", spend: 270, leads: 3 },
    ];
    data.paidRows = data.current;
    data.all.current = totals(data.current);
    executive(data, { start: "2026-09-01", end: "2026-09-04" });
    expect(value("Custo por lead")).toBe(money(75));
  });

  it("Tendências mostra o ano na virada e diferencia falta de registros de período curto", () => {
    const data = fixture();
    data.paidRows = [];
    const first = executive(data, { start: "2026-12-29", end: "2027-01-04" }, "2027-01-04");
    expect(screen.getByRole("heading", { name: "Tendências no período" })).toBeTruthy();
    expect(screen.getByText("Comparação de 01/01/2027 a 03/01/2027 com 29/12/2026 a 31/12/2026.")).toBeTruthy();
    expect(screen.getByText("Dados insuficientes para calcular tendências no período selecionado.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Tendências por frente" })).toBeNull();
    first.unmount();

    executive(data, { start: "2027-01-01", end: "2027-01-04" }, "2027-01-04");
    expect(screen.getByText("Período insuficiente para análise de tendências")).toBeTruthy();
    expect(screen.getByText("Selecione um intervalo de pelo menos 4 dias completos para analisar a evolução dos indicadores.")).toBeTruthy();
    expect(screen.queryByText("Dados insuficientes para calcular tendências no período selecionado.")).toBeNull();
  });

  it("Executiva: fonte real preserva os numeros e o mix organico", () => {
    executive(fixture("supabase"));
    expect(value("Novos seguidores (IG + FB)")).toBe("18");
    expect(screen.queryByText("Orgânico (DMs + perfil)")).toBeNull();
    expect(screen.queryByText(/Dados reais de Instagram e Facebook ainda não disponíveis/)).toBeNull();
  });

  it("Executiva: zero informado por fonte real continua zero", () => {
    const data = fixture("supabase"); data.instagram.current.new_followers = 0; data.facebook.current.new_followers = 0;
    executive(data);
    expect(value("Novos seguidores (IG + FB)")).toBe("0");
  });

  it("Executiva: demonstracao explicita exibe valores com identificacao", () => {
    mode.demo = true; executive();
    expect(screen.getByText("Modo demonstração.").closest('[role="status"]')?.textContent).toContain("ilustrativos");
    expect(value("Novos seguidores (IG + FB)")).toBe("18");
    expect(screen.queryByText("Orgânico (DMs + perfil)")).toBeNull();
  });

  it.each(["supabase", "local"] as const)("preserva valores comerciais fornecidos, storage=%s, sem inferir sua origem", (storage) => {
    const data = fixture(); data.manualStorage = storage; const before = JSON.stringify(data.crm);
    executive(data);
    expect(value("Contratos no período")).toBe("5");
    expect(value("Receita no período")).toBe(money(100000));
    expect(JSON.stringify(data.crm)).toBe(before);
  });

  it("Apresentacao: organic demo nao vira resultado; controles e CRM continuam disponiveis", () => {
    presentation();
    expect(value("Novos seguidores")).toBe("—");
    expect(value("Investimento")).toBe(money(900));
    organicSlide();
    expect(screen.getByRole("heading", { name: "Integração orgânica pendente" })).not.toBeNull();
    expect(document.querySelectorAll(".kpi")).toHaveLength(0);
    goToSlide('franchise-crm-0');
    expect(value("Contratos no período")).toBe("2");
    expect(value("Receita no período")).toBe(money(40000));
  });

  it("Apresentacao: fonte real mantem seguidores e slide organico", () => {
    presentation(fixture("supabase"));
    expect(value("Novos seguidores")).toBe("18");
    organicSlide();
    expect(value("Seguidores IG")).toBe(integer(4321));
    expect(screen.queryByRole("heading", { name: "Integração orgânica pendente" })).toBeNull();
  });

  it("Apresentacao: demonstracao explicita identifica inclusive o slide organico", () => {
    mode.demo = true; presentation();
    expect(screen.getByRole("status").textContent).toContain("Modo demonstração");
    expect(value("Novos seguidores")).toBe("18");
    organicSlide();
    expect(screen.getByRole("status").textContent).toContain("ilustrativos");
    expect(value("Seguidores IG")).toBe(integer(4321));
  });
});


describe("ausencia comercial nas superficies consolidadas", () => {
  it("funis ilustrativos são opt-in, reversíveis e não alteram os KPIs executivos ou a fonte real", () => {
    const data = fixture(); const before = JSON.stringify(data);
    presentation(data);
    fireEvent.click(screen.getByRole('button', { name: 'Funis ilustrativos' }));
    goToSlide('franchise-crm-0');
    expect(value('Contratos no período')).toBe('9');
    expect(value('Receita no período')).toBe(money(760500));
    expect(screen.getByRole('status').textContent).toContain('Dados comerciais ilustrativos');
    goToSlide('executive');
    expect(value('Investimento')).toBe(money(900));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar aos dados reais' }));
    goToSlide('franchise-crm-0');
    expect(value('Contratos no período')).toBe('2');
    expect(value('Receita no período')).toBe(money(40000));
    expect(JSON.stringify(data)).toBe(before);
  });
  function empty() {
    const data = fixture();
    data.crm = { ...data.crm, franchise: buildCrmSummary("franchise", null, null, { rows }), condominium: buildCrmSummary("condominium", null, null, { rows }) };
    return data;
  }
  it("Executiva: nenhum resultado comercial vira zero ou recebe exemplo", () => {
    executive(empty());
    for (const label of ["Contratos no período", "Receita no período", "Oportunidades abertas", "Ticket médio · Expansão"]) expect(value(label)).toBe("—");
    expect(screen.getAllByText("Aguardando preenchimento manual.").length).toBeGreaterThan(0);
    expect(value("Investimento em mídia")).toBe(money(900));
    expect(value("Leads gerados (todas as frentes)")).toBe("30");
    expect(document.querySelector(".proj-total")).toBeNull();
  });
  it("Apresentacao: etapas preservadas sem volumes, mantendo os indicadores de midia", () => {
    presentation(empty());
    expect(value("Investimento")).toBe(money(900));
    goToSlide('franchise-crm-0');
    expect([...document.querySelectorAll(".funnel3d-row-bottom b")].every((node) => node.textContent === "—")).toBe(true);
    expect(document.querySelector(".funnel3d-shape")).toBeNull();
    for (const front of ['franchise','condominium']) {
      goToSlide(`${front}-crm-0`);
      for (const label of ["Contratos no período", "Receita no período", "Oportunidades abertas"]) expect(value(label)).toBe("—");
      expect(document.querySelectorAll(".funnel3d-row-bottom b").length).toBe(0);
      expect(screen.getAllByText("Aguardando preenchimento manual.").length).toBeGreaterThan(0);
    }
  });
});
