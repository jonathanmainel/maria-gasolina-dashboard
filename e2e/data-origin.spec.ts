import { expect, test } from "./fixtures";

test("origem: demonstracao identificada na Executiva e na aba Organico", async ({ page }, info) => {
  await page.goto("/dashboard/maria-gasolina?demo=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("O crescimento da rede, em uma tela");
  await expect(page.getByRole("status").filter({ hasText: "Modo demonstração." })).toContainText("ilustrativos");
  await expect(page.getByText("Orgânico (DMs + perfil)", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("executive-demo.png") });
  await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("button", { name: "Orgânico", exact: true }).click();
  await expect(page.getByText("Dados de demonstração.", { exact: true })).toBeVisible();
  await expect(page.locator(".demo-note")).toContainText("Os valores desta seção são ilustrativos e não devem ser usados em relatórios.");
  await page.getByRole("tab", { name: "Facebook", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Facebook", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Dados de demonstração.", { exact: true })).toBeVisible();
});

test("origem: Apresentacao preserva navegacao e identifica demonstracao em todos os slides", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/dashboard/maria-gasolina?demo=1");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Modo apresentação", exact: true }).click();
  await page.getByRole("button", { name: "Pausar", exact: true }).click();
  const total = Number((await page.locator('.presentation-counter').textContent())!.match(/\/ (\d+)/)![1]);
  for (let index = 0; index < total; index++) {
    await expect(page.locator('.present-top').getByRole("status")).toContainText("dados de mídia ilustrativos");
    if (await page.locator('.present-slide').getAttribute('data-slide') === 'organic') {
      await expect(page.getByText("Seguidores IG", { exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath("presentation-organic-demo.png") });
    }
    await page.getByRole("button", { name: "Próximo", exact: true }).click();
  }
  await page.getByRole("button", { name: "Sair da apresentação", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("O crescimento da rede, em uma tela");
});

test("origem: aviso demonstrativo legivel no mobile", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard/maria-gasolina?demo=1");
  await expect(page.getByRole("status").filter({ hasText: "Modo demonstração." })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath("executive-demo-mobile.png") });
});
