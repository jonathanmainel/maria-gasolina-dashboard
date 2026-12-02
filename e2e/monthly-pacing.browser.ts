import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { apiOrigin, install } from "./fixtures/ui-audit.mjs";

const path = "/dashboard/maria-gasolina";
const heading = "Ritmo do mês contra as metas";
const cash = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const card = (page: Page, label: string) => page.locator(".kpi").filter({ has: page.getByText(label, { exact: true }) });
const panel = (page: Page) => page.locator("section.panel").filter({ has: page.getByRole("heading", { name: heading }) });
const pacing = (page: Page, label: string) => panel(page).locator(".pacing").filter({ has: page.getByText(label, { exact: true }) });

const campaign = (source: "meta_ads" | "google_ads", date: string, spend: number, conversions: number) => ({
  source, account_id: source === "meta_ads" ? "m" : "g", campaign_id: source === "meta_ads" ? "places-mixed" : "expansion",
  campaign_name: source === "meta_ads" ? "Places - captação" : "[FRANQ] Search", campaign_status: "ACTIVE",
  metric_date: date, spend, conversions, impressions: 100, clicks: 10, reach: null, link_clicks: 9,
});
const ad = (date: string, id: string, name: string, spend: number, leads: number) => ({
  ...campaign("meta_ads", date, spend, leads), ad_id: id, ad_name: name, adset_id: "placements", adset_name: "Diversos",
});
const media = [
  campaign("meta_ads", "2026-11-01", 500, 5), campaign("meta_ads", "2026-11-02", 100, 2),
  campaign("meta_ads", "2026-12-01", 380, 6), campaign("meta_ads", "2026-12-02", 100, 2.25),
  campaign("google_ads", "2026-12-01", 0, 1.5), campaign("google_ads", "2026-12-02", 0, 0),
];
const ads = [
  ad("2026-12-01", "c", "[COND] Anúncio", 200, 2.5), ad("2026-12-01", "h", "[HOSP] Anúncio", 180, 3.5),
  ad("2026-12-02", "h", "[HOSP] Anúncio", 100, 2.25),
];

async function serveMetrics(context: BrowserContext, baseURL: string | undefined, theme = "dark") {
  const state = await install(context, { appOrigin: baseURL, role: "viewer", theme });
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,OPTIONS" };
  await context.route(`${apiOrigin}/**`, (route) => {
    const request = route.request();
    const address = new URL(request.url());
    const name = address.pathname.split("/").at(-1);
    const respond = (json: unknown) => request.method() === "OPTIONS" ? route.fulfill({ status: 204, headers }) : route.fulfill({ json, headers });
    if (name === "dashboard_campaign_daily" || name === "dashboard_ad_daily") {
      const bounds = [...(address.searchParams.get("or") ?? "").matchAll(/metric_date\.gte\.([\d-]+),metric_date\.lte\.([\d-]+)/g)];
      return respond((name === "dashboard_campaign_daily" ? media : ads).filter(row =>
        bounds.some(([, start, end]) => row.metric_date >= start && row.metric_date <= end)));
    }
    if (name === "dashboard_daily_metrics" && address.searchParams.get("select")?.includes("account_id")) {
      state.calls.push({ path: address.pathname, method: request.method(), body: address.search });
      return respond(media.filter(row => row.metric_date === "2026-12-01").map(row => ({ ...row, updated_at: "2026-12-02T04:00:00Z" })));
    }
    if (name === "dashboard_manual_inputs" && address.searchParams.get("scope") === "eq.business") {
      return respond({ payload: {
        goals: { media_budget: 10000, leads_condominium: 200, leads_franchise: 42, posts: 20, stories: 20 },
        delivery: { posts_published: 0 },
      } });
    }
    if (name === "get_dashboard_overview") {
      const totals = { has_data: true, sessions: 30, new_users: 20, engaged_sessions: 10, generate_leads: 2, engagement_rate: 50, lead_rate: 6.67 };
      return respond({ analytics: { current: totals, previous: { ...totals, sessions: 25 },
        daily: ["2026-12-01", "2026-12-02"].map((date, index) => ({ ...totals, date, sessions: 10 + index * 10 })),
      } });
    }
    if (name === "request-dashboard-sync") {
      if (request.method() !== "OPTIONS" && request.postDataJSON()?.action !== "status") throw Error("Fixture coverage must be read-only");
      return respond({ client_id: 1, role: "viewer", can_request: false, server_time: "2026-12-02T15:00:00Z", today: "2026-12-02", requested_runs: [],
        sources: [{ source: "meta_ads", accounts: [{ account_id: "m", last_data_date: "2026-12-01" }] }, { source: "google_ads", accounts: [{ account_id: "g", last_data_date: "2026-12-01" }] }]
          .map(source => ({ ...source, enabled: true, latest_run: null, last_success_at: null, available_through: "2026-12-01", missing_accounts: 0, next_manual_at: null })),
      });
    }
    return route.fallback();
  });
  return state;
}

async function period(page: Page) {
  await page.getByRole("button", { name: /Período/i }).click();
  return page.getByRole("dialog");
}

test("comparison references are rendered across views and only MTD renders pacing", async ({ page, context, baseURL }, info) => {
  const state = await serveMetrics(context, baseURL);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.setFixedTime(new Date("2026-12-02T18:00:00Z"));
  await page.goto(path);
  const spend = card(page, "Investimento em mídia");
  await expect(spend.locator(".kpi-value strong")).toHaveText(cash(480));
  await expect(spend.locator(".delta")).toHaveText("20,0%");
  await expect(spend.locator(".period-comparison-reference")).toHaveText(`${cash(600)} de 01/11 a 02/11`);
  await expect(spend.locator(".kpi-spark")).toBeVisible();
  await expect(panel(page).locator(".pacing-label")).toHaveText(["Verba de mídia", "Leads · Places", "Leads · Expansão", "Posts publicados", "Stories publicados"]);
  await expect(pacing(page, "Verba de mídia").locator(".pacing-values b")).toHaveText(cash(480));
  await expect(pacing(page, "Verba de mídia")).toContainText(`Acima do ritmo · projeção ${cash(11780)}`);
  await expect(pacing(page, "Verba de mídia")).toContainText("5% da meta");
  await expect(pacing(page, "Leads · Places").locator(".pacing-values b")).toHaveText("8,25");
  await expect(page.getByText("Período insuficiente para análise de tendências")).toBeVisible();
  await expect(pacing(page, "Leads · Expansão").locator(".pacing-values b")).toHaveText("1,5");
  await expect(pacing(page, "Posts publicados")).toContainText("0% da meta");
  await expect(pacing(page, "Stories publicados")).toContainText("Aguardando preenchimento manual.");
  await expect(pacing(page, "Posts publicados").locator(".pacing-projection")).toHaveCount(0);
  await expect(pacing(page, "Stories publicados").locator(".pacing-projection")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("desktop-comparacao-e-pacing.png") });

  let picker = await period(page);
  await picker.getByRole("checkbox").press("Space");
  await expect(picker.getByRole("checkbox")).not.toBeChecked();
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  await expect(spend.locator(".delta")).toHaveCount(0);
  await expect(page.locator(".period-comparison-reference")).toHaveCount(0);
  await expect(spend.locator(".kpi-spark")).toBeVisible();
  await expect(page.getByText("Hoje é parcial e pode sofrer alterações.", { exact: true })).toBeVisible();
  await expect(page.getByText("Período insuficiente para análise de tendências")).toBeVisible();
  await expect(pacing(page, "Verba de mídia")).toContainText(cash(11780));

  await page.getByRole("button", { name: "Site", exact: true }).click();
  await expect(card(page, "Sessões")).toBeVisible();
  await expect(card(page, "Sessões").locator(".delta")).toHaveCount(0);
  await expect(card(page, "Sessões").locator(".kpi-spark")).toBeVisible();
  await page.getByRole("button", { name: "Orgânico", exact: true }).click();
  await expect(page.getByText("Dados de demonstração.", { exact: true })).toBeVisible();
  await expect(page.locator(".period-comparison-reference")).toHaveCount(0);
  await page.getByRole("button", { name: "Visão executiva", exact: true }).click();

  await page.getByRole("button", { name: "Modo apresentação" }).click();
  await page.getByRole("button", { name: "Pausar" }).click();
  await expect(page.locator(".present .period-comparison-reference")).toHaveCount(0);
  await expect(page.locator(".present .delta")).toHaveCount(0);
  await page.getByRole("button", { name: "Próximo" }).click();
  await expect(page.locator("[data-kind=pacing]")).toBeVisible();
  await expect(page.locator(".present")).toContainText(cash(11780));
  await page.getByRole("button", { name: "Sair da apresentação" }).click();

  for (const name of ["Hoje", "Ontem", "Últimos 7 dias", "Últimos 30 dias", "Mês passado"]) {
    picker = await period(page);
    await picker.getByRole("button", { name, exact: true }).click();
    await picker.getByRole("button", { name: "Aplicar período" }).click();
    await expect(page.getByRole("heading", { name: heading })).toHaveCount(0);
  }
  picker = await period(page);
  await picker.getByLabel("De", { exact: true }).fill("2026-12-01");
  await picker.getByLabel("Até", { exact: true }).fill("2026-12-02");
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  await expect(page.getByRole("heading", { name: heading })).toHaveCount(0);
  const map = page.locator(".hero").first();
  await expect(map).toBeVisible();
  const width = await map.evaluate(element => ({ map: element.getBoundingClientRect().width, layout: element.parentElement!.getBoundingClientRect().width }));
  expect(width.map).toBeCloseTo(width.layout, 1);

  picker = await period(page);
  await picker.getByRole("button", { name: "Hoje", exact: true }).click();
  await picker.getByRole("checkbox").press("Space");
  await expect(picker.getByRole("checkbox")).toBeChecked();
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  await expect(spend.locator(".period-comparison-reference")).toHaveText(`${cash(380)} em 01/12`);
  await page.getByRole("button", { name: "Modo apresentação" }).click();
  await page.getByRole("button", { name: "Pausar" }).click();
  await expect(page.locator(".present .period-comparison-reference").first()).toHaveText(`${cash(380)} em 01/12`);
  await page.getByRole("button", { name: "Próximo" }).click();
  await expect(page.locator("[data-slide=franchise]")).toBeVisible();
  await page.getByRole("button", { name: "Sair da apresentação" }).click();
  await page.getByRole("button", { name: "Metas e ajustes", exact: true }).click();
  await expect(page.getByText("Meta de leads de Places", { exact: true }).locator("..", { hasText: "200" })).toBeVisible();
  await page.getByRole("tab", { name: "Expansão", exact: true }).click();
  await expect(page.getByText("Meta de leads de Expansão", { exact: true }).locator("..", { hasText: "42" })).toBeVisible();
  expect(state.writes).toEqual([]);
  expect(state.blocked).toEqual([]);
});

test("updates the civil month at midnight and preserves the mobile and tablet layout", async ({ page, context, baseURL }, info) => {
  await serveMetrics(context, baseURL, "light");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date("2026-12-01T02:59:55Z") });
  await page.goto(path);
  await expect(panel(page)).toContainText("Dia 30 de 30");
  await page.clock.fastForward(10_000);
  await expect(panel(page)).toContainText("Dia 1 de 31");
  await expect(panel(page)).toContainText("O mês ainda não tem dias completos.");
  await expect(pacing(page, "Verba de mídia").locator(".pacing-values b")).toHaveText(cash(380));
  await expect(panel(page).locator(".pacing-projection")).toHaveCount(0);
  await panel(page).screenshot({ path: info.outputPath("mobile-primeiro-dia.png") });
  await page.clock.fastForward(24 * 60 * 60 * 1000 + 60_000);
  await expect(panel(page)).toContainText("Dia 2 de 31");
  await expect(pacing(page, "Verba de mídia")).toContainText(cash(11780));
  await page.setViewportSize({ width: 820, height: 1024 });
  await panel(page).evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
  await panel(page).screenshot({ path: info.outputPath("tablet-segundo-dia.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

  await page.clock.setSystemTime(new Date("2027-01-01T03:01:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(pacing(page, "Verba de mídia")).toContainText("Dados de mídia ainda não sincronizados para este mês.");
  await expect(pacing(page, "Verba de mídia").locator(".pacing-values b")).toHaveText("—");
  await expect(panel(page).locator(".pacing-projection")).toHaveCount(0);
  await expect(card(page, "Investimento em mídia").locator(".period-comparison-reference")).toHaveText(`${cash(380)} em 01/12/2026`);
});
