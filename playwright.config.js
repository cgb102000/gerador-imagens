import { defineConfig, devices } from '@playwright/test';
import { LIMITE } from './e2e/limite.js';

// Portas e banco próprios: não mexe no ambiente de desenvolvimento.
const API = 'http://localhost:8788';
const SITE = 'http://localhost:5174';
const BANCO = '--persist-to .wrangler/e2e';
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'e2e',
  // Um por vez: a galeria é a mesma para todos os testes.
  workers: 1,
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  timeout: 60_000,
  // O captcha de teste é um serviço externo e às vezes demora.
  expect: { timeout: 15_000 },
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: SITE,
    locale: 'pt-BR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'computador', use: devices['Desktop Chrome'] },
    { name: 'celular', use: devices['Pixel 7'] },
  ],
  webServer: [
    {
      // Banco vazio, IA simulada e as chaves de teste de .dev.vars.example.
      command: [
        'node -e "require(\'fs\').rmSync(\'.wrangler/e2e\',{recursive:true,force:true})"',
        `npx wrangler d1 migrations apply DB --local -c wrangler.local.jsonc ${BANCO}`,
        `npx wrangler dev -c wrangler.local.jsonc --port 8788 --env-file .dev.vars.example --var ORIGENS_PERMITIDAS:${SITE} --var LIMITE_IMAGENS:${LIMITE} ${BANCO}`,
      ].join(' && '),
      cwd: 'api',
      port: 8788,
      timeout: 120_000,
    },
    {
      // Testa o site compilado, como ele vai para o ar.
      command: 'npx vite build --mode development --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 5174 --strictPort',
      cwd: 'site',
      env: { VITE_API_URL: API },
      port: 5174,
      timeout: 120_000,
    },
  ],
});
