import { hashConexao } from './conexao.js';

const MOTIVOS = ['sexual', 'violencia', 'odio', 'pessoa', 'outro'];
const PARA_ESCONDER = 3;

export const motivoValido = (motivo) => MOTIVOS.includes(motivo);

export async function registrarDenuncia(env, imagemId, motivo, ip) {
  const origem = await hashConexao(env, `denuncia|${imagemId}`, ip);
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO denuncias (imagem_id, origem, motivo) VALUES (?, ?, ?)')
      .bind(imagemId, origem, motivo),
    env.DB.prepare(
      `UPDATE imagens SET oculta = 1 WHERE id = ?1 AND revisada = 0
       AND (SELECT count(*) FROM denuncias WHERE imagem_id = ?1) >= ?2`,
    ).bind(imagemId, PARA_ESCONDER),
  ]);
}
