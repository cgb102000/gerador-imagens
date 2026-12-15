import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, test } from 'node:test';
import { redeDoIp } from '../src/conexao.js';
import worker from '../src/index.js';

const ORIGEM = 'https://exemplo.github.io';
const ANA = '11111111-1111-4111-8111-111111111111';
const BIA = '22222222-2222-4222-8222-222222222222';
const pasta = new URL('../migrations/', import.meta.url);
const sql = readdirSync(pasta).sort().map((nome) => readFileSync(new URL(nome, pasta), 'utf8')).join('\n');

// Imita a API do D1 sobre o SQLite do próprio Node.
function criarD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(sql);
  return {
    db,
    prepare: (texto) => ({
      bind: (...v) => ({
        first: async () => db.prepare(texto).get(...v) ?? null,
        all: async () => ({ results: db.prepare(texto).all(...v) }),
        run: async () => db.prepare(texto).run(...v),
      }),
    }),
    batch: async (comandos) => { for (const c of comandos) await c.run(); },
  };
}

let env;
let captchaOk;
let filtro;
let imagem;
let texto;
globalThis.fetch = async () => Response.json({ success: captchaOk });
console.error = () => {};

beforeEach(() => {
  captchaOk = true;
  filtro = async () => ({ response: 'safe' });
  imagem = async () => ({ image: 'QUJD' });
  texto = async () => ({ response: '"Um gato laranja\nao sol"' });
  env = {
    DB: criarD1(),
    AI: {
      run: (modelo, entrada) => {
        if (modelo.includes('guard')) return filtro();
        return modelo.includes('mistral') ? texto(entrada) : imagem(modelo, entrada);
      },
    },
    ORIGENS_PERMITIDAS: ORIGEM,
    TURNSTILE_SECRET: 'x',
  };
});

const chamar = (caminho, { method = 'GET', autor = ANA, origem = ORIGEM, corpo, ip, senha } = {}) =>
  worker.fetch(new Request(`https://api${caminho}`, {
    method,
    headers: { ...(origem && { Origin: origem }), ...(autor && { 'X-Autor': autor }), ...(ip && { 'CF-Connecting-IP': ip }), ...(senha && { Authorization: `Bearer ${encodeURIComponent(senha)}` }) },
    body: corpo && JSON.stringify(corpo),
  }), env);
const gerar = (extra = {}, opcoes = {}) =>
  chamar('/api/imagens', { method: 'POST', corpo: { prompt: 'um gato', token: 't', ...extra }, ...opcoes });
const total = () => env.DB.db.prepare('SELECT count(*) n FROM imagens').get().n;

test('gera, grava e serve o arquivo', async () => {
  const r = await gerar();
  assert.equal(r.status, 200);
  const { id } = (await r.json()).imagem;
  const a = await chamar(`/api/imagens/${id}/arquivo`, { origem: null, autor: null });
  assert.equal(a.headers.get('Content-Type'), 'image/jpeg');
  assert.equal(await a.text(), 'ABC');
});

test('galeria mostra todas; histórico só as do navegador', async () => {
  await gerar();
  await gerar({ prompt: 'um cachorro' }, { autor: BIA });
  const todas = await (await chamar('/api/imagens', { autor: null })).json();
  assert.deepEqual(todas.imagens.map((i) => i.prompt), ['um cachorro', 'um gato']);
  assert.ok(!JSON.stringify(todas).includes('autor'));
  const minhas = await (await chamar('/api/imagens?minhas=1')).json();
  assert.deepEqual(minhas.imagens.map((i) => i.prompt), ['um gato']);
});

test('pagina sem repetir nem pular', async () => {
  env.LIMITE_IMAGENS = '50';
  for (let i = 0; i < 25; i++) await gerar();
  const p1 = await (await chamar('/api/imagens')).json();
  assert.equal(p1.imagens.length, 24);
  assert.equal(p1.temMais, true);
  const p2 = await (await chamar(`/api/imagens?antes=${p1.imagens.at(-1).id}`)).json();
  assert.deepEqual([p2.imagens.length, p2.temMais], [1, false]);
});

test('só o autor exclui, e o arquivo some junto', async () => {
  await gerar();
  assert.equal((await chamar('/api/imagens/1', { method: 'DELETE', autor: BIA })).status, 404);
  assert.equal(total(), 1);
  assert.equal((await chamar('/api/imagens/1', { method: 'DELETE' })).status, 200);
  assert.equal(env.DB.db.prepare('SELECT count(*) n FROM arquivos').get().n, 0);
});

test('imagem oculta sai da galeria e do link direto', async () => {
  await gerar();
  env.DB.db.exec('UPDATE imagens SET oculta = 1');
  assert.equal((await (await chamar('/api/imagens')).json()).imagens.length, 0);
  assert.equal((await chamar('/api/imagens/1/arquivo')).status, 404);
});

test('filtro reprovado ou com resposta estranha não gera', async () => {
  let geradas = 0;
  imagem = async () => { geradas++; return { image: 'QUJD' }; };
  for (const response of ['unsafe\nS12', '', undefined, { safe: false }]) {
    filtro = async () => ({ response });
    assert.equal((await gerar()).status, 422);
  }
  assert.equal(geradas, 0);
});

test('captcha ausente ou reprovado não chama a IA', async () => {
  let chamadas = 0;
  filtro = async () => { chamadas++; return { response: 'safe' }; };
  assert.equal((await gerar({ token: '' })).status, 400);
  captchaOk = false;
  assert.equal((await gerar()).status, 403);
  delete env.TURNSTILE_SECRET;
  assert.equal((await gerar()).status, 500);
  assert.equal(chamadas, 0);
});

test('cota diária esgotada e falha do modelo têm mensagens próprias', async () => {
  imagem = async () => { throw new Error('3036: You have used up your daily free allocation'); };
  assert.equal((await gerar()).status, 429);
  imagem = async () => { throw new Error('outro'); };
  assert.equal((await gerar()).status, 502);
  assert.equal(total(), 0);
});

test('estilo e qualidade chegam ao modelo, e só a descrição fica na galeria', async () => {
  let recebido;
  imagem = async (modelo, entrada) => { recebido = { modelo, ...entrada }; return { image: 'QUJD' }; };
  const r = await (await gerar({ estilo: 'aquarela', qualidade: 'boa' })).json();
  assert.match(recebido.modelo, /schnell/);
  assert.equal(recebido.steps, 8);
  assert.match(recebido.prompt, /^um gato\. Style: watercolor/);
  assert.deepEqual([r.imagem.prompt, r.imagem.estilo, r.imagem.qualidade], ['um gato', 'aquarela', 'boa']);
});

test('retrato usa o modelo que aceita tamanho, mesmo pedindo qualidade rápida', async () => {
  let recebido;
  imagem = async (modelo, { multipart }) => {
    const form = await new Response(multipart.body, { headers: { 'content-type': multipart.contentType } }).formData();
    recebido = { modelo, ...Object.fromEntries(form) };
    return { image: 'QUJD' };
  };
  const r = await (await gerar({ formato: 'retrato', qualidade: 'rapida' })).json();
  assert.match(recebido.modelo, /klein/);
  assert.deepEqual([recebido.width, recebido.height], ['768', '1344']);
  assert.equal(r.imagem.qualidade, 'melhor');
});

test('recusa opção desconhecida', async () => {
  for (const extra of [{ estilo: 'x' }, { formato: 'x' }, { qualidade: 'toString' }, { estilo: null }]) {
    assert.equal((await gerar(extra)).status, 400);
  }
});

test('melhora a descrição, limpa o texto e não publica nada', async () => {
  const melhorar = (corpo) => chamar('/api/melhorar', { method: 'POST', corpo: { prompt: 'gato', token: 't', ...corpo } });
  let recebido;
  const original = texto;
  texto = async (entrada) => { recebido = entrada.messages.at(-1).content; return original(); };
  assert.equal((await (await melhorar()).json()).prompt, 'Um gato laranja ao sol');
  assert.equal(recebido, '<ideia>gato</ideia>');
  assert.equal(total(), 0);

  assert.equal((await melhorar({ token: '' })).status, 400);
  texto = async () => ({ response: '' });
  const falha = await melhorar();
  assert.equal(falha.status, 502);
  assert.match((await falha.json()).mensagem, /melhorar a descrição/);
});

const denunciar = (ip, motivo = 'odio', id = 1) =>
  chamar(`/api/imagens/${id}/denuncias`, { method: 'POST', corpo: { motivo }, ip });
const naGaleria = async () => (await (await chamar('/api/imagens')).json()).imagens.length;

test('esconde após 3 denúncias de conexões diferentes; repetir não conta', async () => {
  await gerar();
  for (const ip of ['1.1.1.1', '1.1.1.1', '1.1.1.1', '2.2.2.2']) assert.equal((await denunciar(ip)).status, 200);
  assert.equal(await naGaleria(), 1);
  await denunciar('3.3.3.3');
  assert.equal(await naGaleria(), 0);
  assert.equal((await denunciar('4.4.4.4')).status, 404);
  assert.ok(!JSON.stringify(env.DB.db.prepare('SELECT * FROM denuncias').all()).includes('1.1.1.1'));
});

test('imagem revisada pelo dono não é escondida de novo', async () => {
  await gerar();
  env.DB.db.exec('UPDATE imagens SET revisada = 1');
  for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) await denunciar(ip);
  assert.equal(await naGaleria(), 1);
});

test('denúncia exige motivo válido e some ao excluir a imagem', async () => {
  await gerar();
  assert.equal((await denunciar('1.1.1.1', 'x')).status, 400);
  assert.equal((await denunciar('1.1.1.1', 'odio', 99)).status, 404);
  await denunciar('1.1.1.1');
  assert.equal((await chamar('/api/imagens/1', { method: 'DELETE' })).status, 200);
  assert.equal(env.DB.db.prepare('SELECT count(*) n FROM denuncias').get().n, 0);
});

test('endereços IPv6 da mesma rede contam como um', () => {
  assert.equal(redeDoIp('2001:db8:1:2:aaaa::1'), redeDoIp('2001:0db8:1:2:bbbb:1:2:3'));
  assert.notEqual(redeDoIp('2001:db8:1:2::1'), redeDoIp('2001:db8:1:3::1'));
  assert.equal(redeDoIp('2001:db8::1'), '2001:db8:0:0');
});

const SENHA = 'senha-bem-comprida-ç1';

test('administração exige a senha certa e fica desligada sem senha forte', async () => {
  const tentar = async (senha) => (await chamar('/api/admin/imagens', { senha })).status;
  assert.equal(await tentar(SENHA), 503);
  env.ADMIN_SENHA = SENHA;
  assert.equal(await tentar(SENHA), 200);
  assert.equal(await tentar('errada'), 401);
  assert.equal(await tentar(), 401);
  env.ADMIN_SENHA = 'curta';
  assert.equal(await tentar('curta'), 503);
  assert.match((await (await chamar('/api/admin/imagens', { senha: 'curta' })).json()).mensagem, /16 caracteres/);
  env.ADMIN_SENHA = SENHA;
  await gerar();
  assert.equal((await chamar('/api/admin/imagens/1', { method: 'POST', corpo: { acao: 'remover' } })).status, 401);
  assert.equal((await chamar('/api/admin/imagens/1/arquivo')).status, 401);
});

test('admin vê a denunciada, remove e libera de volta', async () => {
  env.ADMIN_SENHA = SENHA;
  await gerar();
  await gerar();
  const lista = async (filtro) => (await (await chamar(`/api/admin/imagens?filtro=${filtro}`, { senha: SENHA })).json()).imagens;
  const avaliar = (acao) => chamar('/api/admin/imagens/1', { method: 'POST', corpo: { acao }, senha: SENHA });
  for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) await denunciar(ip);

  const [pendente, ...resto] = await lista('pendentes');
  assert.equal(resto.length, 0);
  assert.deepEqual([pendente.id, pendente.denuncias, pendente.oculta, pendente.motivos.length], [1, 3, 1, 3]);
  assert.equal((await chamar('/api/admin/imagens/1/arquivo', { senha: SENHA })).status, 200);

  assert.equal((await avaliar('remover')).status, 200);
  assert.equal((await lista('pendentes')).length, 0);
  assert.equal((await lista('removidas')).length, 1);
  assert.equal(await naGaleria(), 1);
  await avaliar('liberar');
  assert.equal(await naGaleria(), 2);
  assert.equal((await lista('todas')).length, 2);
  assert.equal((await avaliar('toString')).status, 404);
});

const uso = async (ip) => (await chamar('/api/uso', { ip })).json();
const melhorar = (ip) => chamar('/api/melhorar', { method: 'POST', corpo: { prompt: 'um gato', token: 't' }, ip });

test('limita imagens por conexão, mesmo com pedidos simultâneos', async () => {
  env.LIMITE_IMAGENS = '3';
  const status = (await Promise.all(Array.from({ length: 6 }, () => gerar({}, { ip: '1.1.1.1' })))).map((r) => r.status);
  assert.deepEqual(status.sort(), [200, 200, 200, 429, 429, 429]);
  assert.equal(total(), 3);
  // Trocar o código do navegador não renova o limite; outra conexão tem o dela.
  assert.equal((await gerar({}, { ip: '1.1.1.1', autor: BIA })).status, 429);
  assert.equal((await gerar({}, { ip: '2.2.2.2' })).status, 200);
  assert.equal((await uso('1.1.1.1')).imagens.restam, 0);
  assert.equal((await uso('2.2.2.2')).imagens.restam, 2);
  assert.ok(!JSON.stringify(env.DB.db.prepare('SELECT * FROM uso').all()).includes('1.1.1.1'));
});

test('melhorias têm limite próprio', async () => {
  env.LIMITE_MELHORIAS = '1';
  const r = await melhorar('1.1.1.1');
  assert.deepEqual((await r.json()).uso.melhorias, { restam: 0, limite: 1 });
  assert.equal((await melhorar('1.1.1.1')).status, 429);
  assert.equal((await gerar({}, { ip: '1.1.1.1' })).status, 200);
});

test('falha da IA devolve o uso; descrição reprovada conta', async () => {
  imagem = async () => { throw new Error('fora do ar'); };
  assert.equal((await gerar()).status, 502);
  assert.deepEqual(await uso(), { imagens: { restam: 10, limite: 10 }, melhorias: { restam: 20, limite: 20 }, cotaRestante: 100 });
  filtro = async () => ({ response: 'unsafe' });
  assert.equal((await gerar()).status, 422);
  assert.equal((await uso()).imagens.restam, 9);
});

test('cota do site: soma o gasto e zera quando a Cloudflare recusa', async () => {
  await gerar({ qualidade: 'boa' }, { ip: '1.1.1.1' });
  assert.equal((await uso('2.2.2.2')).cotaRestante, 99);
  imagem = async () => { throw new Error('3036: daily free allocation'); };
  assert.equal((await gerar()).status, 429);
  assert.equal((await gerar()).status, 429);
  assert.equal((await uso()).cotaRestante, 0);
  assert.equal((await uso()).imagens.restam, 10);
});

test('uso de dias anteriores não conta e é apagado', async () => {
  env.DB.db.exec("INSERT INTO uso (dia, origem, imagens, neurons) VALUES ('2020-01-01', 'x', 10, 9000)");
  assert.equal((await uso()).cotaRestante, 100);
  await gerar();
  assert.equal(env.DB.db.prepare("SELECT count(*) n FROM uso WHERE dia = '2020-01-01'").get().n, 0);
});

test('recusa outra origem, prompt e autor inválidos', async () => {
  assert.equal((await gerar({}, { origem: 'https://outro.com' })).status, 403);
  assert.equal((await gerar({ prompt: 'a' })).status, 400);
  assert.equal((await gerar({ prompt: 'a'.repeat(1001) })).status, 400);
  assert.equal((await gerar({}, { autor: 'x' })).status, 400);
});
