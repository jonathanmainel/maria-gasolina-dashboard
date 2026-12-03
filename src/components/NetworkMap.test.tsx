// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { NetworkCity } from "../types";
import { NetworkMap } from "./NetworkMap";

const cities: NetworkCity[] = Array.from({ length: 21 }, (_, index) => ({
  city: index === 0 ? "Campinas" : `Município ${index}`, state: "SP", normalized_city: `cidade-${index}`,
  unit_count: index + 1, resolved: index !== 3, municipality_ibge_code: null, latitude: null, longitude: null,
}));
afterEach(cleanup);

describe("mapa da rede", () => {
  it("mostra todas as UFs, distingue presença e detalha todos os municípios, inclusive não geocodificados", () => {
    const { container } = render(<NetworkMap cities={cities} />);
    const sp = screen.getByRole("button", { name: /São Paulo: 227 localizações/ });
    expect(screen.getAllByRole("button")).toHaveLength(27);
    expect(sp.classList.contains("has-units")).toBe(true);
    expect(screen.getByRole("button", { name: /Acre: 0 localizações/ }).classList.contains("no-units")).toBe(true);
    expect(container.querySelectorAll("circle.network-map-headquarters")).toHaveLength(1);
    fireEvent.pointerEnter(sp, { pointerType: "mouse" });
    const tip = screen.getByRole("region", { name: "Localizações em São Paulo" });
    expect(within(tip).getByText("227 localizações · 20 municípios")).toBeTruthy();
    expect(within(tip).getByRole("list", { name: "Municípios em São Paulo" }).tabIndex).toBe(0);
    const rows = within(tip).getAllByRole("listitem");
    expect(rows).toHaveLength(20);
    expect(rows[0].textContent).toContain("Município 20");
    expect(rows.some(row => row.textContent?.includes("Município 3"))).toBe(false);
    fireEvent.keyDown(sp, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Localizações em São Paulo" })).toBeNull();
  });

  it("permite abrir e fechar os detalhes pelo teclado e pelo toque", () => {
    render(<NetworkMap cities={cities} />);
    const sp = screen.getByRole("button", { name: /São Paulo: 227 localizações/ });
    fireEvent.focus(sp);
    expect(screen.getByRole("region", { name: "Localizações em São Paulo" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fechar detalhes do estado" }));
    expect(screen.queryByRole("region", { name: "Localizações em São Paulo" })).toBeNull();
    fireEvent.click(sp);
    expect(screen.getByRole("region", { name: "Localizações em São Paulo" })).toBeTruthy();
  });
});
