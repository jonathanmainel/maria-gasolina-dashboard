import { expect, test } from "@playwright/test";
import { apiOrigin, install } from "./fixtures/ui-audit.mjs";

const url = "/dashboard/maria-gasolina";
const cash = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const dates = Array.from({ length: 8 }, (_, i) => "2026-12-0" + (i + 1));
const placeNames = ["[COND]", "[EMP]", "[ACAD]", "[HOSP]", "[GERAL]", "Places"];
const campaign = (source: "meta_ads" | "google_ads", id: string, name: string, metric_date: string, spend: number, conversions: number) => ({
  source, account_id: source === "meta_ads" ? "meta-fixture" : "google-fixture", campaign_id: id, campaign_name: name,
  campaign_status: "ACTIVE", metric_date, spend, conversions, impressions: 100, clicks: 10, reach: null, link_clicks: 9,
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
    campaign("google_ads", "expansion", "[FRANQ] Pesquisa", date, expansionSpend, recent ? 2.5 : 0),
    campaign("google_ads", "other", "Marca Institucional", date, 400, 40),
  ];
}).concat(campaign("google_ads", "expansion", "[FRANQ] Pesquisa", "2026-11-03", 5000, 500));

test("tendências internas conciliam as frentes e preservam datas e atalhos em três larguras", async ({ page, context, baseURL }, info) => {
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
  const places = trends.getByRole("link", { name: "Places", exact: true });
  const expansion = trends.getByRole("link", { name: "Expansão", exact: true });
  const picker = page.getByRole("dialog", { name: "Escolher período" });
  const pacing = page.getByRole("heading", { name: "Ritmo do mês contra as metas" });

  await expect(page.getByText("Investimento em mídia", { exact: true }).locator("xpath=ancestor::article")).toContainText(cash(4410));
  await expect(pacing).toBeVisible();
  await expect(trends).toContainText("Comparação de 05/12 a 07/12 com 02/12 a 04/12.");
  await expect(spend.locator(".kpi-value strong")).toHaveText(cash(720));
  await expect(spend.locator(".delta")).toHaveText("60,0%");
  await expect(spend).toContainText(cash(450) + " de 02/12 a 04/12");
  await expect(kpi("Leads gerados").locator(".kpi-value strong")).toHaveText("43,5");
  await expect(kpi("Custo por lead").locator(".kpi-value strong")).toHaveText(cash(720 / 43.5));
  await expect(kpi("Custo por lead")).toContainText(cash(25) + " de 02/12 a 04/12");
  await expect(trends.locator(".front-card-head h4")).toHaveText(["Places", "Expansão", "Orgânico"]);
  await expect(places.locator(".front-main strong")).toHaveText("36");
  await expect(places).toContainText("18 de 02/12 a 04/12");
  await expect(places.locator(".delta")).toHaveText(["100,0%", "50,0%", "25,0%"]);
  await expect(expansion.locator(".front-main strong")).toHaveText("7,5");
  await expect(expansion).toContainText("0 de 02/12 a 04/12");
  await expect(expansion.locator(".front-main .delta")).toHaveCount(0);
  await expect(expansion).toContainText("Anterior indisponível");
  await expect(trends.getByRole("link", { name: "Orgânico" })).toContainText("Integração orgânica pendente");
  const trendLine = await spend.locator('.kpi-spark path[stroke]').getAttribute("d");
  expect(trendLine?.match(/[ML]/g)).toHaveLength(6);

  await page.getByRole("button", { name: /Período/ }).click();
  await picker.getByRole("checkbox").press("Space");
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  await expect(page.locator(".period-comparison-reference")).toHaveCount(0);
  await expect(spend.locator(".delta")).toHaveText("60,0%");
  await expect(places.locator(".delta").first()).toHaveText("100,0%");

  await page.getByRole("button", { name: /Período/ }).click();
  await picker.getByLabel("De", { exact: true }).fill("2026-12-02");
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  await expect(pacing).toHaveCount(0);
  await expect(spend.locator('.kpi-spark path[stroke]')).toHaveAttribute("d", trendLine!);
  await expect(spend.locator(".delta")).toHaveText("60,0%");

  for (const [width, height] of [[1440, 1000], [820, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await expect(trends.getByRole("heading", { name: "Tendências por frente" })).toBeVisible();
    const overflow = await trends.locator(".kpi, .front-card, .trends-front-meta > div").evaluateAll(cards => cards.flatMap(card => {
      const bounds = card.getBoundingClientRect();
      return [...card.querySelectorAll<HTMLElement>("strong, b, small, .kpi-foot-labels, .delta, .front-spark, .kpi-spark")]
        .filter(item => {
          const box = item.getBoundingClientRect();
          return box.width && (box.left < bounds.left - 1 || box.right > bounds.right + 1 ||
            (item.clientWidth > 0 && item.scrollWidth > item.clientWidth + 1));
        }).map(item => item.textContent);
    }));
    expect(overflow, `Conteúdo fora dos cards em ${width}px`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await trends.screenshot({
      path: info.outputPath("tendencias-" + width + ".png"),
      animations: "disabled",
      style: ".topbar { visibility: hidden }",
    });
  }

  await places.press("Enter");
  const placesSummary = page.getByText("Campanhas de Places", { exact: true }).locator("xpath=ancestor::summary");
  const placesDetails = placesSummary.locator("xpath=parent::details");
  await expect(placesDetails).toHaveJSProperty("open", true);
  await expect(placesSummary).toBeFocused();
  await expansion.press("Enter");
  await expect(page).toHaveURL(/view=franchise/);
  await page.goto(url);
  await trends.getByRole("link", { name: "Orgânico" }).press("Enter");
  await expect(page).toHaveURL(/view=organic/);

  expect(audit.writes).toEqual([]);
  expect(audit.blocked).toEqual([]);
});
