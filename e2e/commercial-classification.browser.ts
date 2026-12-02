import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { apiOrigin, install } from "./fixtures/ui-audit.mjs";
import { adDays, awarenessDay, campaignDays, currentCampaignName, pmaxDay, priorAd, priorCampaign, searchDay } from "../tests/fixtures/commercial-audit";

const url = "/dashboard/maria-gasolina";
const kpi = (page: Page, label: string) => page.locator(".kpi").filter({ has: page.getByText(label, { exact: true }) }).locator(".kpi-value strong");
const currency = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

async function serveAudit(context: BrowserContext, baseURL: string | undefined) {
  const audit = await install(context, { appOrigin: baseURL, role: "viewer" });
  const reads: Array<{ table: string; condition: string | null; order: string | null }> = [];
  const campaigns = [...campaignDays, awarenessDay, searchDay, pmaxDay, priorCampaign];
  const ads = [...adDays, priorAd];
  await context.route(`${apiOrigin}/rest/v1/dashboard_{campaign,ad}_daily?*`, (route) => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const address = new URL(request.url());
    const condition = address.searchParams.get("or");
    const table = address.pathname.split("/").at(-1)!;
    reads.push({ table, condition, order: address.searchParams.get("order") });
    const ranges = [...(condition ?? "").matchAll(/metric_date\.gte\.([\d-]+),metric_date\.lte\.([\d-]+)/g)];
    const data = table === "dashboard_ad_daily" ? ads : campaigns;
    return route.fulfill({ headers, json: data.filter(item =>
      ranges.some(([, start, end]) => item.metric_date >= start && item.metric_date <= end),
    ) });
  });
  return { audit, reads };
}

test("Vendas mantém seleção comercial e layout responsivo", async ({ page, context, baseURL }, info) => {
  const { audit } = await serveAudit(context, baseURL);
  await page.goto(`${url}?view=crm`);
  await expect(page.locator(".grid-6 .kpi")).toHaveCount(6);
  await expect(kpi(page, "Ticket médio")).toHaveText("—");
  await expect(page.getByRole("heading", { name: "Pipeline por etapa · Expansão" })).toBeVisible();
  await expect(page.getByText("Leads de mídia mês a mês")).toHaveCount(0);
  await page.getByRole("tab", { name: "Places" }).click();
  await page.getByLabel("Frente comercial").selectOption("company");
  await expect(page.getByText("Etapas comerciais desta frente aguardam configuração.").first()).toBeVisible();
  await expect(kpi(page, "Oportunidades abertas")).toHaveText("—");
  for (const theme of ["dark", "light"]) {
    if (theme === "light") await page.getByRole("button", { name: "Alternar tema" }).click();
    for (const [width, height] of [[1440, 1000], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`vendas-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
    }
  }
  expect(audit.writes).toEqual([]);
});

test("metas e compartilhamento preservam navegação e responsividade", async ({ page, context, baseURL }, info) => {
  const { audit } = await serveAudit(context, baseURL);
  await page.goto(`${url}?view=settings`);
  await expect(page.getByRole("heading", { name: "Metas do mês" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Compartilhar visualização somente leitura" })).toHaveCount(0);
  await page.getByLabel("Frente comercial").selectOption("hospital");
  await page.getByRole("tab", { name: "Expansão", exact: true }).click();
  await expect(page.getByLabel("Frente comercial")).toHaveCount(0);
  await page.getByRole("tab", { name: "Places", exact: true }).click();
  await expect(page.getByLabel("Frente comercial")).toHaveValue("hospital");
  for (const theme of ["dark", "light"]) {
    if (theme === "light") await page.getByRole("button", { name: "Alternar tema" }).click();
    for (const [width, height] of [[1440, 1000], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`metas-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
    }
  }
  await page.getByRole("button", { name: "Compartilhar" }).click();
  await expect(page.getByRole("dialog", { name: "Compartilhar visualização" })).toContainText("login com uma conta autorizada");
  expect(audit.writes).toEqual([]);
});


test("padroniza as frentes comerciais e respeita os filtros de plataforma", async ({ page, context, baseURL }, info) => {
  const { audit } = await serveAudit(context, baseURL);
  await page.clock.setFixedTime(new Date("2026-11-30T18:00:00Z"));
  for (const [front, title] of [["condominium", "Captação de condomínios"], ["company", "Captação de empresas"], ["gym", "Captação de academias"], ["hospital", "Captação de hospitais"]] as const) {
    await page.goto(`${url}?view=${front}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator(".grid-5 .kpi")).toHaveCount(5);
    await expect(page.getByText("Conversão clique → lead", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Metas do mês" })).toBeVisible();
    const panel = page.getByRole("heading", { name: "Metas do mês" }).locator("xpath=ancestor::section");
    await expect(panel.locator(".pacing-label")).toHaveText([`Leads · ${front === "condominium" ? "Condomínios" : front === "company" ? "Empresas" : front === "gym" ? "Academias" : "Hospitais"}`, "Custo por lead", "Verba de mídia"]);
    await page.getByRole("tab", { name: "Google Ads", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Metas do mês" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Meta Ads", exact: true })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Criativos que mais geram leads" })).toHaveCount(0);
    await page.getByRole("tab", { name: "Visão geral", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Metas do mês" })).toBeVisible();
  }
  for (const theme of ["dark", "light"]) {
    if (theme === "light") await page.getByRole("button", { name: "Alternar tema" }).click();
    for (const [width, height] of [[1440, 1000], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`comercial-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
    }
  }
  expect(audit.writes).toEqual([]);
  expect(audit.blocked).toEqual([]);
});

test("usa as mesmas parcelas classificadas nos cards, campanhas, conjuntos e criativos", async ({ page, context, baseURL }) => {
  const { audit, reads } = await serveAudit(context, baseURL);
  await page.clock.setFixedTime(new Date("2026-11-30T18:00:00Z"));
  await page.goto(`${url}?view=hospital`);
  await expect(kpi(page, "Investimento")).toHaveText(currency(610.62));
  await expect(kpi(page, "Leads")).toHaveText("202");
  await expect(kpi(page, "Leads").locator("xpath=ancestor::article").locator(".period-comparison-reference")).toHaveText("10 de 01/10 a 30/10");
  await expect(page.getByTestId("front-performance-chart")).toBeVisible();
  await page.getByRole("tab", { name: "Meta Ads", exact: true }).click();
  const campaign = page.getByRole("row").filter({ hasText: currentCampaignName });
  await expect(campaign).toHaveCount(1);
  await expect(campaign).toContainText(currency(610.62));
  await expect(campaign).toContainText("202");
  await page.getByRole("tab", { name: "Conjuntos de anúncios" }).click();
  const group = page.getByRole("row").filter({ hasText: "ADV | DIVERSOS" });
  await expect(group).toHaveCount(1);
  await expect(group).toContainText(currency(610.62));
  await expect(group).toContainText("202");
  await page.getByRole("tab", { name: "Anúncios", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "AD4 - HOSPITAL" })).toContainText(currency(610.48));
  await expect(page.getByRole("row").filter({ hasText: "AD5 - ACADEMIA" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Criativos que mais geram leads" }).getByText("AD4 - HOSPITAL", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Empresas", exact: true }).click();
  await expect(kpi(page, "Investimento")).toHaveText(currency(0));
  await expect(kpi(page, "Cliques")).toHaveText("1");
  await page.getByRole("button", { name: "Academias", exact: true }).click();
  await expect(kpi(page, "Investimento")).toHaveText(currency(0));
  await expect(kpi(page, "Impressões")).toHaveText("1");

  await page.getByRole("button", { name: "Condomínios", exact: true }).click();
  await page.getByRole("tab", { name: "Meta Ads", exact: true }).click();
  await expect(kpi(page, "Investimento")).toHaveText(currency(865.11));
  await expect(page.getByRole("row").filter({ hasText: currentCampaignName })).toContainText(currency(561.90));
  await expect(page.getByRole("row").filter({ hasText: "MORADORES CONDOMINIOS" })).toContainText("Reconhecimento");
  await page.getByRole("tab", { name: "Google Ads", exact: true }).click();
  await expect(kpi(page, "Leads")).toHaveText("1,25");
  expect(reads.map(read => read.table)).toEqual(expect.arrayContaining(["dashboard_ad_daily", "dashboard_campaign_daily"]));
  expect(reads.every(read => read.order === "id.asc")).toBe(true);
  expect(reads.every(read => read.condition?.includes("metric_date.gte.2026-10-01") &&
    read.condition?.includes("metric_date.lte.2026-10-30") && read.condition?.includes("metric_date.lte.2026-11-30"))).toBe(true);
  expect(audit.blocked).toEqual([]);
  expect(audit.writes).toEqual([]);
});

test("consolida Places uma vez e mantém a comparação ao editar o período", async ({ page, context, baseURL }) => {
  const { reads } = await serveAudit(context, baseURL);
  await page.clock.setFixedTime(new Date("2026-11-30T18:00:00Z"));
  await page.goto(url);
  await expect(page.getByText("Dados insuficientes para calcular tendências no período selecionado.")).toBeVisible();
  await page.getByText("Campanhas de Places", { exact: true }).click();
  const campaign = page.getByRole("row").filter({ hasText: currentCampaignName });
  await expect(campaign).toHaveCount(1);
  await expect(campaign).toContainText(currency(1264.83));
  await expect(campaign).toContainText("394");
  await page.getByText("Conciliação da classificação").click();
  await expect(page.getByText("Places sem subcategoria", { exact: true }).locator("..")).toContainText(currency(92.31));
  await expect(page.getByText("Places sem subcategoria", { exact: true }).locator("..")).toContainText("7 leads");

  await page.getByRole("button", { name: /Período/ }).click();
  const picker = page.getByRole("dialog", { name: "Escolher período" });
  await picker.getByLabel("De", { exact: true }).fill("2026-11-12");
  await picker.getByRole("button", { name: "Aplicar período" }).click();
  const section = page.getByText("Campanhas de Places", { exact: true }).locator("xpath=ancestor::details");
  if (!(await section.evaluate(element => (element as HTMLDetailsElement).open))) await page.getByText("Campanhas de Places", { exact: true }).click();
  await expect(campaign).toContainText(currency(767.88));
  await expect(campaign).toContainText("217");
  expect(reads.some(read => read.table === "dashboard_ad_daily" && read.condition?.includes("metric_date.gte.2026-10-24") &&
    read.condition?.includes("metric_date.lte.2026-11-11"))).toBe(true);
});
