const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const CHAVE = 'gerador-imagens:autor';

// Código anônimo que liga este navegador ao histórico dele no banco.
function codigoAutor() {
  let codigo = localStorage.getItem(CHAVE);
  if (!codigo) {
    codigo = crypto.randomUUID();
    localStorage.setItem(CHAVE, codigo);
  }
  return codigo;
}

async function buscar(caminho, opcoes) {
  try {
    return await fetch(`${BASE}${caminho}`, opcoes);
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique sua internet e tente de novo.');
  }
}

async function pedir(caminho, opcoes = {}) {
  const resposta = await buscar(caminho, {
    ...opcoes,
    headers: { 'X-Autor': codigoAutor(), ...(opcoes.body && { 'Content-Type': 'application/json' }), ...opcoes.headers },
  });
  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok || !corpo) {
    throw Object.assign(new Error(corpo?.mensagem ?? 'Algo deu errado. Tente mais tarde.'), { status: resposta.status });
  }
  return corpo;
}

export const gerarImagem = (pedido) =>
  pedir('/api/imagens', { method: 'POST', body: JSON.stringify(pedido) });

export const melhorarDescricao = (prompt, token) =>
  pedir('/api/melhorar', { method: 'POST', body: JSON.stringify({ prompt, token }) });

export const consultarUso = () => pedir('/api/uso');

export function listarImagens({ minhas, antes }) {
  const busca = new URLSearchParams();
  if (minhas) busca.set('minhas', '1');
  if (antes) busca.set('antes', antes);
  return pedir(`/api/imagens?${busca}`);
}

export const excluirImagem = (id) => pedir(`/api/imagens/${id}`, { method: 'DELETE' });
export const denunciarImagem = (id, motivo) =>
  pedir(`/api/imagens/${id}/denuncias`, { method: 'POST', body: JSON.stringify({ motivo }) });
export const urlArquivo = (id) => `${BASE}/api/imagens/${id}/arquivo`;

// encodeURIComponent: cabeçalhos HTTP não aceitam acentos.
const comSenha = (senha) => ({ Authorization: `Bearer ${encodeURIComponent(senha)}` });

export const admin = {
  listar(senha, filtro, antes) {
    const busca = new URLSearchParams({ filtro });
    if (antes) busca.set('antes', antes);
    return pedir(`/api/admin/imagens?${busca}`, { headers: comSenha(senha) });
  },
  avaliar: (senha, id, acao) =>
    pedir(`/api/admin/imagens/${id}`, { method: 'POST', body: JSON.stringify({ acao }), headers: comSenha(senha) }),
  // Imagens ocultas só abrem com a senha, então o arquivo vem por aqui e não pela tag <img>.
  async arquivo(senha, id) {
    const resposta = await buscar(`/api/admin/imagens/${id}/arquivo`, { headers: comSenha(senha) });
    if (!resposta.ok) throw new Error('Não foi possível abrir a imagem.');
    return URL.createObjectURL(await resposta.blob());
  },
};
