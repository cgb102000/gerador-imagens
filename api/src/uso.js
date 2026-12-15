import { hashConexao } from './conexao.js';

const COTA_DIARIA = 10_000; // neurons grátis do Workers AI
// Gasto médio de cada ação, já com o filtro de conteúdo.
const CUSTO = { rapida: 71, boa: 111, melhor: 118, melhoria: 14 };
const SITE = 'site'; // linha usada quando a Cloudflare avisa que a cota acabou

const limites = (env) => ({
  imagens: Number(env.LIMITE_IMAGENS) || 10,
  melhorias: Number(env.LIMITE_MELHORIAS) || 20,
});
const hoje = () => new Date().toISOString().slice(0, 10);

export async function consultarUso(env, ip) {
  const dia = hoje();
  const maximo = limites(env);
  const linha = await env.DB.prepare(
    `SELECT coalesce(sum(neurons), 0) AS neurons,
            coalesce(sum(CASE WHEN origem = ?2 THEN imagens END), 0) AS imagens,
            coalesce(sum(CASE WHEN origem = ?2 THEN melhorias END), 0) AS melhorias
     FROM uso WHERE dia = ?1`,
  ).bind(dia, await hashConexao(env, `uso|${dia}`, ip)).first();
  return {
    imagens: { restam: Math.max(0, maximo.imagens - linha.imagens), limite: maximo.imagens },
    melhorias: { restam: Math.max(0, maximo.melhorias - linha.melhorias), limite: maximo.melhorias },
    cotaRestante: Math.max(0, Math.round(100 - (linha.neurons / COTA_DIARIA) * 100)),
  };
}

// Desconta antes de chamar a IA, em um só comando: pedidos simultâneos não furam o limite.
// Devolve null se o limite acabou, ou uma função que devolve o que foi descontado.
export async function reservar(env, ip, acao) {
  const dia = hoje();
  const origem = await hashConexao(env, `uso|${dia}`, ip);
  const coluna = acao === 'melhoria' ? 'melhorias' : 'imagens';
  const linha = await env.DB.prepare(
    `INSERT INTO uso (dia, origem, ${coluna}, neurons) VALUES (?1, ?2, 1, ?3)
     ON CONFLICT (dia, origem) DO UPDATE SET ${coluna} = ${coluna} + 1, neurons = neurons + ?3
     WHERE ${coluna} < ?4 RETURNING ${coluna} AS total`,
  ).bind(dia, origem, CUSTO[acao], limites(env)[coluna]).first();
  if (!linha) return null;
  if (linha.total === 1) await env.DB.prepare('DELETE FROM uso WHERE dia < ?').bind(dia).run();

  return () => env.DB.prepare(
    `UPDATE uso SET ${coluna} = ${coluna} - 1, neurons = neurons - ?3 WHERE dia = ?1 AND origem = ?2`,
  ).bind(dia, origem, CUSTO[acao]).run();
}

// O gasto é estimado; quando a Cloudflare recusa, o contador do site passa a mostrar zero.
export const marcarCotaEsgotada = (env) => env.DB.prepare(
  'INSERT INTO uso (dia, origem, neurons) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
).bind(hoje(), SITE, COTA_DIARIA).run();
