// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { rankCreatives } from "../lib/creatives";
import type { Creative } from "../types";
import { CreativeCard, CreativeRanking } from "./FrontView";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

const creative = (over: Partial<Creative> = {}): Creative => ({
  id: "ad-1", name: "Criativo Meta", front: "franchise", channel: "meta_ads", format: "image",
  headline: "Campanha FRANQ", palette: ["#123456", "#654321"], spend: 100, impressions: 1000,
  clicks: 50, leads: 5, cpl: 20, ctr: 5, hook_rate: null,
  creative_type: "image", preview_url: "https://storage.example/creative.jpg", ...over,
});

describe("creative ranking cards", () => {
  it("shows real Meta artwork without changing rank or metrics, and opens shared lightbox", () => {
    render(<CreativeCard c={creative({ creative_type: "video" })} rank={1} />);
    expect(screen.getByText("Vídeo")).not.toBeNull();
    expect(screen.getByText("1")).not.toBeNull();
    expect(screen.getByText("5")).not.toBeNull();
    const button = screen.getByRole("button", { name: "Ampliar imagem: Criativo Meta" });
    expect(button.querySelector("img")?.getAttribute("src")).toContain("creative.jpg");
    fireEvent.click(button);
    expect(within(screen.getByRole("dialog")).getByRole("img").getAttribute("src")).toContain("creative.jpg");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(button);
    fireEvent.click(screen.getByTestId("lightbox-backdrop"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([["image", "Estático"], ["carousel", "Carrossel"], ["dynamic", "Dinâmico"]] as const)(
    "uses real creative_type %s", (type, label) => {
      render(<CreativeCard c={creative({ creative_type: type })} rank={4} />);
      expect(screen.getByText(label)).not.toBeNull();
    },
  );

  it("keeps gradient fallback when metadata or browser image is missing", () => {
    const { rerender } = render(<CreativeCard c={creative({ preview_url: null })} rank={2} />);
    expect(screen.queryByRole("button", { name: /Ampliar imagem:/ })).toBeNull();
    rerender(<CreativeCard c={creative({})} rank={2} />);
    const button = screen.getByRole("button", { name: /Ampliar imagem:/ });
    fireEvent.error(button.querySelector("img") as HTMLImageElement);
    expect(screen.queryByRole("button", { name: /Ampliar imagem:/ })).toBeNull();
    expect(screen.getByText("2")).not.toBeNull();
  });
});

describe("creative ranking expansion", () => {
  const creatives = Array.from({ length: 10 }, (_, index) => creative({
    id: `ad-${index + 1}`,
    name: `Criativo ${index + 1}`,
    leads: 100 - index,
    preview_url: `https://storage.example/creative-${index + 1}.jpg`,
  }));

  it.each([0, 3, 4, 6, 7, 9, 10])("limita a expansão com %i criativos", count => {
    render(<CreativeRanking creatives={creatives.slice(0, count)} />);
    expect(screen.queryAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(Math.min(count, 3));
    const expand = screen.queryByRole("button", { name: "Ver mais criativos" });
    if (count <= 3) { expect(expand).toBeNull(); return; }
    fireEvent.click(expand!);
    expect(screen.queryAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(Math.min(count, 6));
    fireEvent.click(screen.getByRole("button", { name: "Mostrar menos" }));
    expect(screen.queryAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(3);
  });

  it("shows Top 3, expands to at most 6, and collapses without changing rank", () => {
    const { container } = render(<CreativeRanking creatives={creatives} />);
    expect(screen.getAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(3);
    expect([...container.querySelectorAll(".rank")].map((node) => node.textContent)).toEqual(["1", "2", "3"]);

    const expand = screen.getByRole("button", { name: "Ver mais criativos" });
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(expand);
    expect(screen.getAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(6);
    expect([...container.querySelectorAll(".rank")].map((node) => node.textContent)).toEqual(["1", "2", "3", "4", "5", "6"]);

    fireEvent.click(screen.getByRole("button", { name: "Mostrar menos" }));
    expect(screen.getAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(3);
    expect([...container.querySelectorAll(".rank")].map((node) => node.textContent)).toEqual(["1", "2", "3"]);
  });

  it("keeps the ranking expanded after metric values refresh", () => {
    const { rerender } = render(<CreativeRanking creatives={creatives} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver mais criativos" }));
    rerender(<CreativeRanking creatives={creatives.map(item => ({ ...item, leads: item.leads + 1 }))} />);
    expect(screen.getByRole("button", { name: "Mostrar menos" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(6);
  });

  it("does not show expansion with three or fewer creatives", () => {
    const { rerender } = render(<CreativeRanking creatives={creatives.slice(0, 3)} />);
    expect(screen.queryByRole("button", { name: "Ver mais criativos" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(3);

    rerender(<CreativeRanking creatives={creatives.slice(0, 2)} />);
    expect(screen.getAllByRole("button", { name: /Ampliar imagem:/ })).toHaveLength(2);
  });

  it("anúncios do Google nunca ocupam vaga do Top 6, porque não chegam até aqui", () => {
    // A seção recebe a lista já filtrada por rankCreatives; o card do Google só
    // apareceria se o filtro tivesse escapado, então seis peças Meta + Google
    // filtrado devem render exatamente seis cards.
    const { container } = render(<CreativeRanking creatives={rankCreatives([
      ...creatives.slice(0, 6),
      creative({ id: "g-search", channel: "google_ads", name: "GT+ | SEARCH | MAX.CLIQUES - COND", leads: 999 }),
      creative({ id: "g-pmax", channel: "google_ads", name: "MG | PERFORMANCE MAX | FRANQ", leads: 998 }),
    ], "franchise")} />);

    fireEvent.click(screen.getByRole("button", { name: "Ver mais criativos" }));
    expect([...container.querySelectorAll(".rank")].map((node) => node.textContent)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(screen.queryByText("GT+ | SEARCH | MAX.CLIQUES - COND")).toBeNull();
    expect(screen.queryByText("MG | PERFORMANCE MAX | FRANQ")).toBeNull();
    expect(screen.getByText("Criativo 1")).not.toBeNull();
  });

  it("mostra estado vazio em vez de cair para cards do Google", () => {
    render(<CreativeRanking creatives={rankCreatives([
      creative({ id: "g-only", channel: "google_ads", name: "GT+ | SEARCH | MAX.CLIQUES - COND", leads: 500 }),
    ], "franchise")} />);
    expect(screen.getByText("Nenhum criativo de Meta Ads com dados neste período.")).not.toBeNull();
    expect(screen.queryByText("GT+ | SEARCH | MAX.CLIQUES - COND")).toBeNull();
    expect(screen.queryByRole("button", { name: "Ver mais criativos" })).toBeNull();
    expect(document.querySelector(".creative-grid")).toBeNull();
  });
});
