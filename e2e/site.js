import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { LIMITE } from './limite.js';

const API = 'http://localhost:8788';
const exemplo = readFileSync(new URL('../api/.dev.vars.example', import.meta.url), 'utf8');
export const SENHA = exemplo.match(/^ADMIN_SENHA=(.+)$/m)[1].trim();

let contador = 0;
// Cada teste usa uma conexão diferente, então começa com o limite diário cheio.
const novoIp = () => `10.${process.pid % 250}.${Math.floor(Date.now() / 1000) % 250}.${(contador += 1)}`;

class Site {
  constructor(page) {
    this.page = page;
    this.prompt = page.getByLabel('O que você quer ver?');
    this.gerar = page.getByRole('button', { name: 'Gerar imagem' });
    this.resultado = page.locator('.resultado');
    this.saldo = page.locator('.saldo');
  }

  async abrir() {
    await this.page.goto('/');
    await expect(this.saldo).toContainText(`Restam ${LIMITE} de ${LIMITE} imagens hoje`);
  }

  // O botão só libera depois que o captcha de teste aprova.
  async criar(texto) {
    await this.prompt.fill(texto);
    await this.gerar.click();
    await expect(this.resultado.getByRole('img', { name: texto })).toBeVisible();
  }

  cartao(texto) {
    return this.page.locator('.grade .ant-card').filter({ hasText: texto });
  }

  async denunciarPelaApi(id) {
    const resposta = await this.page.request.post(`${API}/api/imagens/${id}/denuncias`, {
      headers: { Origin: 'http://localhost:5174', 'CF-Connecting-IP': novoIp() },
      data: { motivo: 'odio' },
    });
    expect(resposta.ok()).toBe(true);
  }

  async entrarNaAdministracao(senha) {
    await this.page.goto('/#admin');
    await this.page.getByLabel('Senha de administrador').fill(senha);
    await this.page.getByRole('button', { name: 'Entrar' }).click();
  }
}

export const test = base.extend({
  site: async ({ page }, use) => {
    const ip = novoIp();
    await page.route(`${API}/api/**`, async (rota) => {
      await rota.continue({ headers: { ...(await rota.request().allHeaders()), 'cf-connecting-ip': ip } });
    });
    await use(new Site(page));
  },
});

export { expect };

// Descrição única, para achar a imagem do teste na galeria.
export const unico = (texto) => `${texto} ${Date.now().toString(36)}`;
