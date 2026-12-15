import { expect, test } from './site.js';

for (const caminho of ['/', '/#admin']) {
  test(`${caminho} cabe na tela, sem rolagem lateral`, async ({ site, page }) => {
    await page.goto(caminho);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sobra).toBe(0);
  });
}
