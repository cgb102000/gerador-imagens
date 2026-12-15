import { LIMITE } from './limite.js';
import { expect, test, unico } from './site.js';

test('gera com as opções escolhidas, publica na galeria e desconta do saldo', async ({ site, page }) => {
  const texto = unico('um farol');
  await site.abrir();
  await expect(site.gerar).toBeDisabled();
  await page.getByText('Aquarela', { exact: true }).first().click();
  await page.getByText('Boa', { exact: true }).click();
  const pedido = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/imagens'));
  await site.criar(texto);

  expect((await pedido).postDataJSON()).toMatchObject({ prompt: texto, estilo: 'aquarela', formato: 'quadrado', qualidade: 'boa' });
  await expect(site.saldo).toContainText(`Restam ${LIMITE - 1} de ${LIMITE} imagens hoje`);
  await expect(site.cartao(texto)).toBeVisible();
});

test('retrato e paisagem usam sempre a qualidade Melhor', async ({ site, page }) => {
  await site.abrir();
  await page.getByText('Retrato', { exact: true }).click();
  await expect(page.getByText('Retrato e paisagem usam sempre a qualidade Melhor.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Rápida' })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Melhor' })).toBeChecked();
});

test('descrição reprovada pelo filtro mostra o motivo e não vai para a galeria', async ({ site, page }) => {
  const texto = unico('algo proibido');
  await site.abrir();
  await site.prompt.fill(texto);
  await site.gerar.click();
  await expect(page.getByRole('alert')).toContainText('não é permitida');
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Galeria' })).toBeVisible();
  await expect(page.locator('.ant-skeleton')).toHaveCount(0);
  await expect(site.cartao(texto)).toHaveCount(0);
});

test('trava ao usar todas as imagens do dia, mesmo recarregando a página', async ({ site, page }) => {
  await site.abrir();
  await site.prompt.fill(unico('um barco'));
  for (let restam = LIMITE - 1; restam > 0; restam -= 1) {
    await site.gerar.click();
    await expect(site.saldo).toContainText(`${restam} de ${LIMITE} imagens hoje`);
  }
  await site.gerar.click();
  await expect(page.getByRole('alert')).toContainText(`Você usou as suas ${LIMITE} imagens de hoje`);

  // Limpar o navegador não renova o limite.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('alert')).toContainText(`Você usou as suas ${LIMITE} imagens de hoje`);
  await site.prompt.fill('mais um barco');
  // Melhorar liberado prova que o captcha já aprovou: Gerar está travado pelo limite.
  await expect(page.getByRole('button', { name: 'Melhorar descrição' })).toBeEnabled();
  await expect(site.gerar).toBeDisabled();
});

test('melhora a descrição e desfaz', async ({ site, page }) => {
  await site.abrir();
  await site.prompt.fill('gato na moto');
  await page.getByRole('button', { name: 'Melhorar descrição' }).click();
  await expect(site.prompt).toHaveValue(/^gato na moto, .+/);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(site.prompt).toHaveValue('gato na moto');
  await expect(site.saldo).toContainText(`Restam ${LIMITE} de ${LIMITE}`);
});

test('exclui a própria imagem', async ({ site, page }) => {
  const texto = unico('uma ponte');
  await site.abrir();
  await site.criar(texto);
  await page.getByRole('tab', { name: 'Minhas imagens' }).click();
  await site.cartao(texto).getByRole('button', { name: 'Excluir imagem' }).click();
  await page.locator('.ant-popconfirm').getByRole('button', { name: 'Excluir' }).click();
  await expect(site.cartao(texto)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Galeria' }).click();
  await expect(page.locator('.ant-skeleton')).toHaveCount(0);
  await expect(site.cartao(texto)).toHaveCount(0);
});
