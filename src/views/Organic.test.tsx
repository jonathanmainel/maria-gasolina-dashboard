// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { OrganicDaily, OrganicPost } from "../types";
import type { DashboardData } from "../lib/use-dashboard";
import { OrganicView, type OrganicScope } from "./Organic";
import { PeriodComparisonProvider } from "../components/ui/period-comparison";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

const row = (platform: "instagram" | "facebook", profile_visits: number): OrganicDaily => ({
  date: "2026-09-23", platform, followers: platform === "instagram" ? 100 : 200,
  new_followers: 5, unfollows: 0, reach: 100, impressions: 200, likes: 10,
  comments: 2, shares: 1, saves: 1, dms: 1, profile_visits, posts: 1, stories: 1,
});
const post = (platform: "instagram" | "facebook"): OrganicPost => ({
  id: platform, platform, format: "image", caption: `Post ${platform}`, published_at: "2026-09-23",
  likes: 10, comments: 2, shares: 1, saves: 1, reach: 100, engagement_rate: 14,
  palette: ["#123456", "#654321"],
});
const data = {
  organicRows: [row("instagram", 10), row("facebook", 20)],
  organicPrevRows: [], posts: [post("instagram"), post("facebook")],
  organicOrigin: "demo", delivery: {},
} as unknown as DashboardData;

function TestOrganic() {
  const [scope, setScope] = useState<OrganicScope>("overview");
  return <OrganicView data={data} scope={scope} onScopeChange={setScope} />;
}

describe("Orgânico: Instagram e Facebook", () => {
  it.each(["demo", undefined] as const)("sinaliza demonstração sem afirmar conexão oficial quando a origem é %s", (origin) => {
    render(<OrganicView data={{ ...data, organicOrigin: origin } as DashboardData} scope="overview" onScopeChange={() => {}} />);
    const heading = document.querySelector(".view-head")!;
    expect(heading.textContent).toContain("demonstração · integração pendente");
    expect(heading.textContent).not.toContain("conta oficial");
    expect(screen.getByText("Dados de demonstração.")).not.toBeNull();
    expect(document.querySelector(".kpi-value strong")?.textContent).toBe("300");
  });

  it("preserva os mesmos valores e remove o aviso ilustrativo apenas para uma origem conectada explícita", () => {
    const result = render(<OrganicView data={data} scope="overview" onScopeChange={() => {}} />);
    const previous = [...document.querySelectorAll(".kpi-value strong")].map((e) => e.textContent);
    result.rerender(<OrganicView data={{ ...data, organicOrigin: "supabase" }} scope="overview" onScopeChange={() => {}} />);
    expect(document.querySelector(".view-head")?.textContent).toContain("dados conectados");
    expect(screen.queryByText("Dados de demonstração.")).toBeNull();
    expect([...document.querySelectorAll(".kpi-value strong")].map((e) => e.textContent)).toEqual(previous);
  });

  it("expõe apenas Visão Geral, Instagram e Facebook — o Site saiu para a aba própria", () => {
    render(<TestOrganic />);
    const tabs = within(document.querySelector(".organic-scope") as HTMLElement).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Visão Geral", "Instagram", "Facebook"]);
    expect(screen.queryByRole("tab", { name: "Site" })).toBeNull();
  });

  it("inicia em Visão Geral e agrega Instagram com Facebook", () => {
    render(<TestOrganic />);
    expect(screen.getByRole("tab", { name: "Visão Geral" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Post instagram")).not.toBeNull();
    expect(screen.getByText("Post facebook")).not.toBeNull();
    expect(screen.getByText(/Visitas ao perfil no período:/).textContent).toContain("30");
    expect(screen.getByText("Dados de demonstração.")).not.toBeNull();
  });

  it("filtra Instagram e Facebook sem recarregar a página", () => {
    render(<TestOrganic />);
    fireEvent.click(screen.getByRole("tab", { name: "Instagram" }));
    expect(screen.getByText("Post instagram")).not.toBeNull();
    expect(screen.queryByText("Post facebook")).toBeNull();
    expect(screen.getByText(/Visitas ao perfil no período:/).textContent).toContain("10");
    fireEvent.click(screen.getByRole("tab", { name: "Facebook" }));
    expect(screen.queryByText("Post instagram")).toBeNull();
    expect(screen.getByText("Post facebook")).not.toBeNull();
    expect(screen.getByText(/Visitas ao perfil no período:/).textContent).toContain("20");
  });

  it("mantém os blocos sociais em todos os escopos, sem nenhum conteúdo de GA4", () => {
    render(<TestOrganic />);
    for (const scope of ["Instagram", "Facebook", "Visão Geral"]) {
      fireEvent.click(screen.getByRole("tab", { name: scope }));
      expect(screen.getAllByText("Seguidores").length).toBeGreaterThan(0);
      expect(screen.getByText("Conteúdos publicados")).not.toBeNull();
      expect(screen.queryByTestId("ga4-acquisition-table")).toBeNull();
      expect(screen.queryByText(/Google Analytics 4/)).toBeNull();
    }
  });

  it("organiza nove indicadores e respeita o controle e as datas de comparação", () => {
    const current = { ...data, organicPrevRows: [row("instagram", 4), row("facebook", 6)] };
    const tree = (enabled: boolean) => <PeriodComparisonProvider enabled={enabled} range={{ start: "2026-12-01", end: "2026-12-15" }} previous={{ start: "2026-11-01", end: "2026-11-15" }}><OrganicView data={current} scope="overview" onScopeChange={() => {}} /></PeriodComparisonProvider>;
    const { container, rerender } = render(tree(true));
    const groups = container.querySelectorAll(".grid-5, .grid-4");
    expect([...groups[0].querySelectorAll(".kpi-top p")].map(item => item.textContent)).toEqual(["Seguidores", "Novos seguidores", "Taxa de engajamento", "Curtidas", "Comentários"]);
    expect([...groups[1].querySelectorAll(".kpi-top p")].map(item => item.textContent)).toEqual(["Alcance", "Compartilhamentos", "Salvamentos", "Mensagens"]);
    expect(container.querySelectorAll(".period-comparison-reference")).toHaveLength(9);
    expect(container.querySelector(".period-comparison-reference")?.textContent).toContain("de 01/11 a 15/11");
    expect(screen.getByText("Quantidades informadas manualmente por formato.")).toBeTruthy();
    rerender(tree(false));
    expect(container.querySelectorAll(".period-comparison-reference, .delta")).toHaveLength(0);
    expect(container.querySelectorAll(".kpi")).toHaveLength(9);
  });
});
