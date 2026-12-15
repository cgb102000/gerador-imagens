import { expect, SENHA, test, unico } from './site.js';

test('3 denúncias tiram da galeria; o administrador libera e remove', async ({ site, page }) => {
  const texto = unico('uma torre');
  await site.abrir();
  const criada = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/imagens'));
  await site.criar(texto);
  const { id } = (await (await criada).json()).imagem;

  await test.step('denuncia pela tela', async () => {
    await site.cartao(texto).getByRole('button', { name: 'Denunciar imagem' }).click();
    const janela = page.getByRole('dialog', { name: 'Denunciar imagem' });
    await expect(janela.getByRole('button', { name: 'Denunciar' })).toBeDisabled();
    await janela.getByText('Conteúdo sexual').click();
    await janela.getByRole('button', { name: 'Denunciar' }).click();
    await expect(page.getByText('Denúncia enviada')).toBeVisible();
    await expect(site.cartao(texto)).toHaveCount(0);
  });

  await test.step('com 1 denúncia continua na galeria; com 3, sai', async () => {
    await page.reload();
    await expect(site.cartao(texto)).toBeVisible();
    await site.denunciarPelaApi(id);
    await site.denunciarPelaApi(id);
    await page.reload();
    await expect(page.locator('.grade, .ant-empty').first()).toBeVisible();
    await expect(site.cartao(texto)).toHaveCount(0);
  });

  await test.step('administrador libera', async () => {
    await site.entrarNaAdministracao(SENHA);
    const cartao = site.cartao(texto);
    await expect(cartao).toContainText('Fora da galeria');
    await expect(cartao).toContainText('Ódio ou discriminação (2)');
    await expect(cartao.getByRole('img', { name: texto })).toBeVisible();
    await cartao.getByRole('button', { name: 'Liberar' }).click();
    await expect(cartao).toHaveCount(0);
    await page.getByRole('link', { name: 'Ver o site' }).click();
    await expect(site.cartao(texto)).toBeVisible();
  });

  await test.step('administrador remove', async () => {
    await page.goto('/#admin');
    await page.getByText('Todas', { exact: true }).click();
    await site.cartao(texto).getByRole('button', { name: 'Remover' }).click();
    await expect(site.cartao(texto)).toContainText('Fora da galeria');
    await page.getByRole('link', { name: 'Ver o site' }).click();
    await expect(page.locator('.grade, .ant-empty').first()).toBeVisible();
    await expect(site.cartao(texto)).toHaveCount(0);
  });
});

test('administração recusa senha errada e sai ao clicar em Sair', async ({ site, page }) => {
  await site.entrarNaAdministracao('senha-errada-de-teste');
  await expect(page.getByRole('alert')).toContainText('Senha incorreta');
  await page.getByLabel('Senha de administrador').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('button', { name: 'Sair' }).click();
  await page.reload();
  await expect(page.getByLabel('Senha de administrador')).toBeVisible();
});
