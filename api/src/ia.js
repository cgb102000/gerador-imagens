const MODELO_IMAGEM = '@cf/black-forest-labs/flux-1-schnell';
const MODELO_FILTRO = '@cf/meta/llama-guard-3-8b';
const PASSOS = 4;

const simulada = (env) => env.IA_SIMULADA === '1';

// Só libera com um "safe" explícito: resposta estranha conta como reprovada.
export async function promptPermitido(env, prompt) {
  if (simulada(env)) return !/proibido/i.test(prompt);
  const resultado = await env.AI.run(MODELO_FILTRO, {
    messages: [{ role: 'user', content: `Generate an image of: ${prompt}` }],
    temperature: 0,
    max_tokens: 20,
  });
  const resposta = resultado?.response;
  if (typeof resposta === 'string') return /^\s*safe\b/i.test(resposta);
  return resposta?.safe === true;
}

export async function gerarImagem(env, prompt) {
  if (simulada(env)) {
    const matiz = Math.floor(Math.random() * 360);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
      <rect width="1024" height="1024" fill="hsl(${matiz} 45% 40%)"/>
      <circle cx="512" cy="430" r="190" fill="hsl(${(matiz + 40) % 360} 70% 70%)"/>
      <text x="512" y="800" fill="#fff" font-family="sans-serif" font-size="56" text-anchor="middle">Imagem de exemplo</text></svg>`;
    return { bytes: new TextEncoder().encode(svg), tipo: 'image/svg+xml' };
  }
  const resultado = await env.AI.run(MODELO_IMAGEM, { prompt, steps: PASSOS });
  if (!resultado?.image) throw new Error('O modelo não devolveu imagem');
  return {
    bytes: Uint8Array.from(atob(resultado.image), (c) => c.charCodeAt(0)),
    tipo: 'image/jpeg',
  };
}
