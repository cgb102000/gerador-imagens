export const SENHA_MIN = 16;
const POR_PAGINA = 24;

const FILTROS = {
  pendentes: 'i.revisada = 0 AND d.total > 0',
  removidas: 'i.oculta = 1 AND i.revisada = 1',
  todas: '1 = 1',
};

const ACOES = { liberar: 0, remover: 1 };

async function resumo(texto) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(hash)].join();
}

// Senha ausente ou curta deixa a administração desligada, em vez de vulnerável.
export const adminLigado = (env) => (env.ADMIN_SENHA ?? '').length >= SENHA_MIN;

// Compara os hashes, e não as senhas, para o tempo de resposta não dar pistas.
export async function ehAdmin(request, env) {
  if (!adminLigado(env)) return false;
  const enviada = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  return (await resumo(enviada)) === (await resumo(encodeURIComponent(env.ADMIN_SENHA)));
}

export async function listarAdmin(env, url) {
  const nome = url.searchParams.get('filtro') ?? 'pendentes';
  const filtro = Object.hasOwn(FILTROS, nome) ? FILTROS[nome] : FILTROS.pendentes;
  const antes = Number(url.searchParams.get('antes')) || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare(
    `SELECT i.id, i.prompt, i.estilo, i.criado_em, i.oculta, i.revisada,
            coalesce(d.total, 0) AS denuncias, d.motivos
     FROM imagens i
     LEFT JOIN (SELECT imagem_id, count(*) AS total, group_concat(motivo) AS motivos
                FROM denuncias GROUP BY imagem_id) d ON d.imagem_id = i.id
     WHERE ${filtro} AND i.id < ?1 ORDER BY i.id DESC LIMIT ?2`,
  ).bind(antes, POR_PAGINA + 1).all();
  return {
    imagens: results.slice(0, POR_PAGINA).map((i) => ({ ...i, motivos: i.motivos ? i.motivos.split(',') : [] })),
    temMais: results.length > POR_PAGINA,
  };
}

// Devolve false se a ação ou a imagem não existir.
export async function avaliar(env, id, acao) {
  if (!Object.hasOwn(ACOES, acao)) return false;
  const linha = await env.DB.prepare('UPDATE imagens SET oculta = ?, revisada = 1 WHERE id = ? RETURNING id')
    .bind(ACOES[acao], id).first();
  return linha !== null;
}
