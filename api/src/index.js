import { adminLigado, avaliar, ehAdmin, listarAdmin, SENHA_MIN } from './admin.js';
import { ipDe } from './conexao.js';
import { motivoValido, registrarDenuncia } from './denuncias.js';
import { gerarImagem, promptPermitido } from './ia.js';
import { melhorarDescricao } from './melhorar.js';
import { lerOpcoes } from './opcoes.js';
import { consultarUso, marcarCotaEsgotada, reservar } from './uso.js';

const PROMPT_MIN = 3;
const PROMPT_MAX = 1000;
const POR_PAGINA = 24;
const CAMPOS = 'id, prompt, estilo, formato, qualidade, criado_em';
const BYTES_MAX = 1_900_000; // o D1 aceita até 2 MB por linha

class ErroApi extends Error {
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

const cabecalhosCors = (origem) => ({
  'Access-Control-Allow-Origin': origem,
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Autor, Authorization',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
});

// O navegador manda um código aleatório; o banco só guarda o hash dele.
async function lerAutor(request) {
  const codigo = request.headers.get('X-Autor') ?? '';
  if (!/^[0-9a-f-]{36}$/.test(codigo)) {
    throw new ErroApi(400, 'autor', 'Não foi possível identificar este navegador.');
  }
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codigo));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function validarTurnstile(env, token, ip) {
  // Sem o segredo a API para, em vez de funcionar desprotegida.
  if (!env.TURNSTILE_SECRET) throw new Error('Configure TURNSTILE_SECRET');
  if (typeof token !== 'string' || !token) {
    throw new ErroApi(400, 'captcha', 'Confirme que você não é um robô.');
  }
  const resposta = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip ?? undefined }),
  });
  const resultado = await resposta.json();
  if (!resultado.success) {
    throw new ErroApi(403, 'captcha', 'A verificação expirou. Tente de novo.');
  }
}

async function chamarIa(acao, falha = 'Não foi possível gerar essa imagem. Mude a descrição ou tente mais tarde.') {
  try {
    return await acao();
  } catch (erro) {
    console.error('Falha na IA:', erro);
    if (/3036|daily free allocation/i.test(String(erro?.message))) {
      throw new ErroApi(429, 'cota', 'As imagens gratuitas de hoje acabaram. A cota renova às 21h (horário de Brasília).');
    }
    throw new ErroApi(502, 'modelo', falha);
  }
}

const LIMITE_ATINGIDO = {
  imagens: 'Você já usou as suas imagens de hoje. O limite renova às 21h (horário de Brasília).',
  melhoria: 'Você já usou as suas melhorias de hoje. Ainda dá para gerar com o seu texto.',
};

// Se a IA falhar, devolve o uso. Descrição reprovada pelo filtro conta, porque o filtro também gasta cota.
async function comLimite(env, ip, acao, executar) {
  const devolver = await reservar(env, ip, acao);
  if (!devolver) throw new ErroApi(429, 'limite', LIMITE_ATINGIDO[acao] ?? LIMITE_ATINGIDO.imagens);
  try {
    return await executar();
  } catch (erro) {
    if (erro.codigo !== 'conteudo') await devolver();
    if (erro.codigo === 'cota') await marcarCotaEsgotada(env);
    throw erro;
  }
}

async function lerPedido(request) {
  const corpo = await request.json().catch(() => null);
  const prompt = typeof corpo?.prompt === 'string' ? corpo.prompt.trim() : '';
  if (prompt.length < PROMPT_MIN || prompt.length > PROMPT_MAX) {
    throw new ErroApi(400, 'prompt', `A descrição precisa ter de ${PROMPT_MIN} a ${PROMPT_MAX} caracteres.`);
  }
  return { corpo, prompt };
}

async function melhorar(request, env) {
  const { corpo, prompt } = await lerPedido(request);
  await validarTurnstile(env, corpo.token, request.headers.get('CF-Connecting-IP'));
  const ip = ipDe(request);
  const texto = await comLimite(env, ip, 'melhoria', () => chamarIa(
    () => melhorarDescricao(env, prompt),
    'Não foi possível melhorar a descrição agora. Você pode gerar com o seu texto mesmo.',
  ));
  return { prompt: texto.slice(0, PROMPT_MAX), uso: await consultarUso(env, ip) };
}

async function gerar(request, env) {
  const autor = await lerAutor(request);
  const { corpo, prompt } = await lerPedido(request);
  const opcoes = lerOpcoes(corpo);
  if (!opcoes) throw new ErroApi(400, 'opcoes', 'Opção de estilo, formato ou qualidade inválida.');
  await validarTurnstile(env, corpo.token, request.headers.get('CF-Connecting-IP'));
  const ip = ipDe(request);
  const imagem = await comLimite(env, ip, opcoes.qualidade, () => criarImagem(env, autor, prompt, opcoes));
  return { imagem, uso: await consultarUso(env, ip) };
}

async function criarImagem(env, autor, prompt, opcoes) {
  if (!(await chamarIa(() => promptPermitido(env, prompt)))) {
    throw new ErroApi(422, 'conteudo', 'Essa descrição não é permitida na galeria pública. Tente outra ideia.');
  }
  const { bytes, tipo } = await chamarIa(() => gerarImagem(env, prompt, opcoes));
  if (bytes.length > BYTES_MAX) throw new Error(`Imagem grande demais: ${bytes.length} bytes`);

  const imagem = await env.DB.prepare(
    `INSERT INTO imagens (autor, prompt, tipo, estilo, formato, qualidade)
     VALUES (?, ?, ?, ?, ?, ?) RETURNING ${CAMPOS}`,
  ).bind(autor, prompt, tipo, opcoes.estilo, opcoes.formato, opcoes.qualidade).first();
  try {
    await env.DB.prepare('INSERT INTO arquivos (imagem_id, dados) VALUES (?, ?)')
      .bind(imagem.id, bytes).run();
  } catch (erro) {
    await env.DB.prepare('DELETE FROM imagens WHERE id = ?').bind(imagem.id).run();
    throw erro;
  }
  return imagem;
}

async function listar(request, env, url) {
  const antes = Number(url.searchParams.get('antes')) || Number.MAX_SAFE_INTEGER;
  const minhas = url.searchParams.get('minhas') === '1';
  const filtro = minhas ? 'AND autor = ?3' : '';
  const valores = [antes, POR_PAGINA + 1];
  if (minhas) valores.push(await lerAutor(request));

  const { results } = await env.DB.prepare(
    `SELECT ${CAMPOS} FROM imagens
     WHERE oculta = 0 AND id < ?1 ${filtro} ORDER BY id DESC LIMIT ?2`,
  ).bind(...valores).all();
  return { imagens: results.slice(0, POR_PAGINA), temMais: results.length > POR_PAGINA };
}

async function excluir(request, env, id) {
  const linha = await env.DB.prepare('SELECT id FROM imagens WHERE id = ? AND autor = ?')
    .bind(id, await lerAutor(request)).first();
  if (!linha) throw new ErroApi(404, 'imagem', 'Imagem não encontrada.');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM denuncias WHERE imagem_id = ?').bind(id),
    env.DB.prepare('DELETE FROM arquivos WHERE imagem_id = ?').bind(id),
    env.DB.prepare('DELETE FROM imagens WHERE id = ?').bind(id),
  ]);
  return { ok: true };
}

async function denunciar(request, env, id) {
  const corpo = await request.json().catch(() => null);
  if (!motivoValido(corpo?.motivo)) throw new ErroApi(400, 'motivo', 'Escolha o motivo da denúncia.');
  const linha = await env.DB.prepare('SELECT id FROM imagens WHERE id = ? AND oculta = 0').bind(id).first();
  if (!linha) throw new ErroApi(404, 'imagem', 'Essa imagem já saiu da galeria.');
  await registrarDenuncia(env, id, corpo.motivo, ipDe(request));
  return { ok: true };
}

// Devolve dados (viram JSON) ou uma Response pronta, no caso do arquivo.
async function administrar(request, env, url) {
  if (!adminLigado(env)) {
    throw new ErroApi(503, 'admin_desligado', `Administração desligada: cadastre na Cloudflare uma ADMIN_SENHA com no mínimo ${SENHA_MIN} caracteres.`);
  }
  if (!(await ehAdmin(request, env))) throw new ErroApi(401, 'senha', 'Senha incorreta.');
  if (url.pathname === '/api/admin/imagens' && request.method === 'GET') return listarAdmin(env, url);

  const [, id, resto] = url.pathname.match(/^\/api\/admin\/imagens\/(\d+)(\/arquivo)?$/) ?? [];
  if (id && resto && request.method === 'GET') return arquivo(env, Number(id), true);
  if (id && !resto && request.method === 'POST') {
    const corpo = await request.json().catch(() => null);
    if (!(await avaliar(env, Number(id), corpo?.acao))) throw new ErroApi(404, 'imagem', 'Imagem ou ação não encontrada.');
    return { ok: true };
  }
  throw new ErroApi(404, 'rota', 'Rota não encontrada.');
}

async function arquivo(env, id, admin = false) {
  const linha = await env.DB.prepare(
    `SELECT i.tipo, a.dados FROM imagens i JOIN arquivos a ON a.imagem_id = i.id
     WHERE i.id = ?1 AND (i.oculta = 0 OR ?2 = 1)`,
  ).bind(id, admin ? 1 : 0).first();
  if (!linha) return new Response('Imagem não encontrada', { status: 404 });
  return new Response(new Uint8Array(linha.dados), {
    headers: {
      'Content-Type': linha.tipo,
      'Cache-Control': admin ? 'private, no-store' : 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const doArquivo = url.pathname.match(/^\/api\/imagens\/(\d+)\/arquivo$/);
    // A tag <img> não envia Origin, por isso esta rota fica fora da checagem.
    if (doArquivo && request.method === 'GET') return arquivo(env, Number(doArquivo[1]));

    const origem = request.headers.get('Origin');
    const permitidas = (env.ORIGENS_PERMITIDAS ?? '').split(',').map((o) => o.trim());
    if (!origem || !permitidas.includes(origem)) {
      return Response.json({ codigo: 'origem', mensagem: 'Origem não permitida.' }, { status: 403 });
    }

    const headers = cabecalhosCors(origem);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    try {
      const umaImagem = url.pathname.match(/^\/api\/imagens\/(\d+)$/);
      const denuncia = url.pathname.match(/^\/api\/imagens\/(\d+)\/denuncias$/);
      let corpo;
      if (url.pathname.startsWith('/api/admin/')) corpo = await administrar(request, env, url);
      else if (url.pathname === '/api/imagens' && request.method === 'GET') corpo = await listar(request, env, url);
      else if (url.pathname === '/api/imagens' && request.method === 'POST') corpo = await gerar(request, env);
      else if (url.pathname === '/api/melhorar' && request.method === 'POST') corpo = await melhorar(request, env);
      else if (url.pathname === '/api/uso' && request.method === 'GET') corpo = await consultarUso(env, ipDe(request));
      else if (umaImagem && request.method === 'DELETE') corpo = await excluir(request, env, Number(umaImagem[1]));
      else if (denuncia && request.method === 'POST') corpo = await denunciar(request, env, Number(denuncia[1]));
      else throw new ErroApi(404, 'rota', 'Rota não encontrada.');
      return corpo instanceof Response ? corpo : Response.json(corpo, { headers });
    } catch (erro) {
      if (erro instanceof ErroApi) {
        return Response.json({ codigo: erro.codigo, mensagem: erro.message }, { status: erro.status, headers });
      }
      console.error(erro);
      return Response.json({ codigo: 'interno', mensagem: 'Erro interno. Tente mais tarde.' }, { status: 500, headers });
    }
  },
};
