import { expect, test } from "@playwright/test";
import { apiOrigin, install } from "./fixtures/ui-audit.mjs";

const url = "/dashboard/maria-gasolina";
const cash = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const dates = Array.from({ length: 8 }, (_, i) => "2026-12-0" + (i + 1));
const placeNames = ["[COND]", "[EMP]", "[ACAD]", "[HOSP]", "[GERAL]", "Places"];
const campaign = (source: "meta_ads" | "google_ads", id: string, name: string, metric_date: string, spend: number, conversions: number) => ({
  source, account_id: source === "meta_ads" ? "meta-fixture" : "google-fixture", campaign_id: id, campaign_name: name,
  campaign_status: "ACTIVE", metric_date, spend, conversions, impressions: 100, clicks: 10, reach: null,
  link_clicks: source === "meta_ads" ? 9 : null,
});

const ads = dates.flatMap((date, index) => placeNames.map((name, i) => {
  const recent = index >= 4 && index <= 6;
  return {
    ...campaign("meta_ads", "places", "Places · captação", date, recent ? 30 : 20, recent ? 2 : 1),
    ad_id: "places-" + i, ad_name: name + " · captação", adset_id: "group", adset_name: "Diversos",
  };
}));
const campaigns = dates.flatMap((date, index) => {
  const recent = index >= 4 && index <= 6;
  const expansionSpend = index === 0 ? 1000 : index === 7 ? 2000 : recent ? 60 : 30;
  return [
    { ...campaign("meta_ads", "places", "Places · captação", date, recent ? 180 : 120, recent ? 12 : 6), impressions: 600, clicks: 60, link_clicks: 54 },
    campaign("google_ads", "places-search", "[COND] Pesquisa", date, 0, 0),
    { ...campaign("google_ads", "expansion", "[FRANQ] Pesquisa", date, expansionSpend, recent ? 2.5 : 0), clicks: recent ? 10 : 0 },
    campaign("google_ads", "other", "Marca Institucional", date, 400, 40),
  ];
}).concat(campaign("google_ads", "expansion", "[FRANQ] Pesquisa", "2026-11-03", 5000, 500));

test("tendências conciliam Places e Expansão sem navegação nos dois temas", async ({ page, context, baseURL }, info) => {
  const audit = await install(context, { appOrigin: baseURL, role: "viewer" });
  await context.route(apiOrigin + "/rest/v1/dashboard_{campaign,ad}_daily?*", route => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const address = new URL(request.url());
    const ranges = [...(address.searchParams.get("or") ?? "").matchAll(/metric_date\.gte\.([\d-]+),metric_date\.lte\.([\d-]+)/g)];
    const rows = address.pathname.endsWith("dashboard_ad_daily") ? ads : campaigns;
    return route.fulfill({ headers, json: rows.filter(row => ranges.some(([, start, end]) => row.metric_date >= start && row.metric_date <= end)) });
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.setFixedTime(new Date("2026-12-08T18:00:00Z"));
  await page.goto(url);
  const trends = page.getByRole("region", { name: "Tendências no período" });
  const kpi = (label: string) => trends.locator("article.kpi").filter({ has: page.getByText(label, { exact: true }).and(page.locator(".kpi-top p")) });
  const spend = kpi("Investimento");
  const places = trends.getByRole("article", { name: "Places", exact: true });
  const expansion = trends.getByRole("article", { name: "Expansão", exact: true });
  const picker = page.getByRole("dialog", { name: "Escolher período" });
  const pacing = page.getByRole("heading", { name: "Ritmo do mês contra as metas" });

  await expect(page.getByText("Investimento em mídia", { exact: true }).locator("xpath=ancestor::article")).toContainText(cash(4410));
  await expect(pacing).toBeVisible();
  const media = page.getByRole("heading", { name: "Evolução diária por frente" }).locator("xpath=ancestor::div[contains(@class,'grid-wide')]");
  const source = page.getByRole("heading", { name: "Origem dos leads" }).locator("xpath=ancestor::section");
  const efficiency = page.getByRole("heading", { name: "Eficiência por frente" }).locator("xpath=ancestor::section");
  await expect(media.locator(".legend")).toContainText("Places");
  await expect(media.locator(".legend")).toContainText("Expansão");
  await expect(source).toContainText("Meta Ads");
  await expect(source).toContainText("Google Ads");
  await expect(source).toContainText("Total de leads");
  await expect(efficiency).toContainText("CPL Places");
  await expect(efficiency).toContainText("CPL Expansão");
  await expect(efficiency).not.toContainText("Conversão");
  await expect(page.getByRole("heading", { name: "Pipeline por etapa · Expansão" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Resultado do período", exact: true })).toHaveCount(0);
  await expect(trends).toContainText("Comparação de 05/12 a 07/12 com 02/12 a 04/12.");
  await expect(spend.locator(".kpi-value strong")).toHaveText(cash(720));
  await expect(spend.locator(".delta")).toHaveText("60,0%");
  await expect(spend).toContainText(cash(450) + " de 02/12 a 04/12");
  await expect(kpi("Leads gerados").locator(".kpi-value strong")).toHaveText("43,5");
  await expect(kpi("Custo por lead").locator(".kpi-value strong")).toHaveText(cash(720 / 43.5));
  await expect(kpi("Custo por lead")).toContainText(cash(25) + " de 02/12 a 04/12");
  await expect(trends.locator(".front-card-head h4")).toHaveText(["Places", "Expansão"]);
  await expect(places.locator(".front-main strong")).toHaveText("36");
  await expect(places).toContainText("18 de 02/12 a 04/12");
  await expect(places.locator(".delta")).toHaveText(["50,0%", "25,0%"]);
  await expect(places.locator(".front-main .delta")).toHaveCount(0);
  await expect(expansion.locator(".front-main strong")).toHaveText("7,5");
  await expect(expansion).toContainText("0 de 02/12 a 04/12");
  await expect(expansion.locator(".front-main .delta")).toHaveCount(0);
  await expect(expansion).toContainText("Anterior indisponível");
  await expect(trends.getByRole("link", { name: "Orgânico" })).toHaveCount(0);
  await expect(kpi("Novos seguidores")).toContainText("Integração orgânica pendente");
  for (const front of [places, expansion]) {
    const indicators = front.locator(".trends-front-meta > div");
    await expect(indicators.locator(":scope > small:first-child")).toHaveText(["Investimento", "CPL", "Tendência de leads"]);
  }
  const trendLine = await spend.locator('.kpi-spark path[stroke]').getAttribute("d");
  expect(trendLine?.match(/[ML]/g)).toHaveLength(6);

  await page.getByRole("button", { name: /Período/ }).click();
  await picker.getByRole("checkbox").press("Space");
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  await expect(page.locator(".period-comparison-reference")).toHaveCount(0);
  await expect(spend.locator(".delta")).toHaveText("60,0%");
  await expect(places.locator(".lead-trend")).toHaveText("Em crescimento");
  await expect(places.locator(".trends-front-meta > div").last()).toContainText("+100,0%");
  await expect(expansion.locator(".lead-trend")).toHaveText("Em crescimento");
  await expect(expansion.locator(".trends-front-meta > div").last()).toContainText("Percentual indisponível");

  await page.getByRole("button", { name: /Período/ }).click();
  await picker.getByLabel("De", { exact: true }).fill("2026-12-02");
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  await expect(pacing).toHaveCount(0);
  await expect(spend.locator('.kpi-spark path[stroke]')).toHaveAttribute("d", trendLine!);
  await expect(spend.locator(".delta")).toHaveText("60,0%");

  for (const theme of ["dark", "light"]) {
    if (theme === "light") await page.getByRole("button", { name: "Alternar tema" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (const [width, height] of [[1440, 1000], [820, 1024], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      const layout = await trends.locator(".front-card").evaluateAll(([first, second]) => {
        const places = first.getBoundingClientRect();
        const expansion = second.getBoundingClientRect();
        return {
          places: { left: places.left, right: places.right, top: places.top, bottom: places.bottom, width: places.width },
          expansion: { left: expansion.left, right: expansion.right, top: expansion.top, width: expansion.width },
          gridWidth: first.parentElement!.getBoundingClientRect().width,
        };
      });
      expect(layout.places.width).toBeCloseTo(layout.expansion.width, 0);
      if (width === 1440) {
        expect(layout.places.top).toBeCloseTo(layout.expansion.top, 0);
        expect(layout.places.right).toBeLessThan(layout.expansion.left);
        expect(layout.expansion.right - layout.places.left).toBeCloseTo(layout.gridWidth, 0);
      } else {
        expect(layout.places.left).toBeCloseTo(layout.expansion.left, 0);
        expect(layout.places.bottom).toBeLessThan(layout.expansion.top);
        expect(layout.places.width).toBeCloseTo(layout.gridWidth, 0);
      }
      const overflow = await trends.locator(".kpi, .front-card, .trends-front-meta > div").evaluateAll(cards => cards.flatMap(card => {
        const bounds = card.getBoundingClientRect();
        return [...card.querySelectorAll<HTMLElement>("strong, b, small, .kpi-foot-labels, .delta, .front-spark, .kpi-spark")]
          .filter(item => {
            const box = item.getBoundingClientRect();
            return box.width && (box.left < bounds.left - 1 || box.right > bounds.right + 1 ||
              (item.clientWidth > 0 && item.scrollWidth > item.clientWidth + 1));
          }).map(item => item.textContent);
      }));
      expect(overflow, `Conteúdo fora dos cards em ${width}px, tema ${theme}`).toEqual([]);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        { message: `Largura após redimensionamento em ${width}px, tema ${theme}` }).toBeLessThanOrEqual(1);
      await trends.screenshot({
        path: info.outputPath(`tendencias-${theme}-${width}.png`),
        animations: "disabled",
        style: ".topbar { visibility: hidden }",
      });
      await media.screenshot({ path: info.outputPath(`executiva-midia-${theme}-${width}.png`), animations: "disabled", style: ".topbar { visibility: hidden }" });
    }
  }

  await expect(page.getByText("Campanhas de Places", { exact: true })).toHaveCount(0);
  await expect(trends.getByRole("link")).toHaveCount(0);
  await expect(trends.locator(".front-card-head svg")).toHaveCount(0);
  await expect(places).toHaveCSS("cursor", "default");
  await expect(expansion).toHaveCSS("cursor", "default");
  const beforeClick = page.url();
  await places.click();
  await expansion.click();
  await expect(page).toHaveURL(beforeClick);
  await page.getByRole("button", { name: "Abrir navegação" }).click();
  await page.getByRole("button", { name: "Orgânico", exact: true }).click();
  await expect(page).toHaveURL(/view=organic/);

  expect(audit.writes).toEqual([]);
  expect(audit.blocked).toEqual([]);
});
