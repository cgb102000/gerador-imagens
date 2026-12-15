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

async function pedir(caminho, opcoes = {}) {
  let resposta;
  try {
    resposta = await fetch(`${BASE}${caminho}`, {
      ...opcoes,
      headers: { 'X-Autor': codigoAutor(), ...(opcoes.body && { 'Content-Type': 'application/json' }) },
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique sua internet e tente de novo.');
  }
  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok || !corpo) throw new Error(corpo?.mensagem ?? 'Algo deu errado. Tente mais tarde.');
  return corpo;
}

export const gerarImagem = (pedido) =>
  pedir('/api/imagens', { method: 'POST', body: JSON.stringify(pedido) });

export const melhorarDescricao = (prompt, token) =>
  pedir('/api/melhorar', { method: 'POST', body: JSON.stringify({ prompt, token }) });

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
