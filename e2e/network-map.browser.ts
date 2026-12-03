import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { apiOrigin, install } from "./fixtures/ui-audit.mjs";

test("mapa estadual acessível nos dois temas, no celular e na apresentação", async ({ page, context, baseURL }) => {
  await install(context, { appOrigin: baseURL, role: "viewer", map: true });
  const names = ["Campinas", "São Paulo", "Araraquara", "Paulínia", "Louveira", "Vinhedo", "Indaiatuba", "Americana", "Hortolândia", "Sorocaba", "Santos", "Valinhos", "Jaguariúna", "Itupeva", "Franca", "Matão", "Nova Odessa", "Pindamonhangaba", "Ribeirão Preto", "Santana de Parnaíba", "Santo André"];
  const cities = names.map((city, i) => ({ city, state: "SP", normalized_city: `cidade-${i}`, unit_count: 21 - i, resolved: i !== 20, latitude: null, longitude: null, municipality_ibge_code: null }));
  cities.push({ city: "Rio de Janeiro", state: "RJ", normalized_city: "rio", unit_count: 2, resolved: true, latitude: null, longitude: null, municipality_ibge_code: null });
  await context.route(`${apiOrigin}/rest/v1/rpc/get_dashboard_network_units`, route => route.fulfill({
    headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" },
    json: { units: [], cities, summary: { total_units: 233, total_cities: 22, unresolved_cities: 1 }, headquarters: { city: "Campinas", state: "SP" } },
  }));
  const evidence = resolve(process.cwd(), "../network-map-evidence"); mkdirSync(evidence, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/dashboard/maria-gasolina");
  const map = page.locator(".panel.hero");
  await expect(map.locator(".network-map-state")).toHaveCount(27);
  await expect(map.getByRole("button", { name: /São Paulo: 230 localizações/ })).toBeVisible();
  await expect(map.getByRole("button", { name: /Acre: 0 localizações/ })).toHaveClass(/no-units/);
  await map.screenshot({ path: resolve(evidence, "mapa-escuro.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Alternar tema" }).click();
  await map.screenshot({ path: resolve(evidence, "mapa-claro.png"), animations: "disabled" });
  await map.getByRole("button", { name: /São Paulo: 230 localizações/ }).hover();
  const tip = page.getByRole("region", { name: "Localizações em São Paulo" });
  await expect(tip).toContainText("230 localizações · 20 municípios");
  await expect(tip.locator("li")).toHaveCount(20);
  await map.screenshot({ path: resolve(evidence, "tooltip-sao-paulo.png"), animations: "disabled" });
  await tip.getByText("Santana de Parnaíba").scrollIntoViewIfNeeded();
  await expect(tip.getByText("Santana de Parnaíba")).toBeInViewport();
  await map.screenshot({ path: resolve(evidence, "tooltip-sao-paulo-final.png"), animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await tip.getByRole("button", { name: "Fechar detalhes do estado" }).click();
  await map.screenshot({ path: resolve(evidence, "mapa-mobile.png"), animations: "disabled" });
  await map.getByRole("button", { name: /São Paulo: 230 localizações/ }).click();
  await expect(tip).toContainText("20 municípios");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await map.screenshot({ path: resolve(evidence, "tooltip-mobile.png"), animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Modo apresentação" }).click();
  await expect(page.locator(".presentation-executive .network-map-svg")).toBeVisible();
  await page.screenshot({ path: resolve(evidence, "mapa-apresentacao.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Sair da apresentação" }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Modo apresentação" }).click();
  await expect(page.locator(".presentation-executive .network-map-svg")).toBeVisible();
});
