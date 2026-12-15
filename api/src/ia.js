import { ESTILOS, FORMATOS, QUALIDADES } from './opcoes.js';

const MODELO_SCHNELL = '@cf/black-forest-labs/flux-1-schnell';
const MODELO_KLEIN = '@cf/black-forest-labs/flux-2-klein-4b';
const MODELO_FILTRO = '@cf/meta/llama-guard-3-8b';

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

function imagemSimulada([largura, altura], { estilo, qualidade }) {
  const matiz = Math.floor(Math.random() * 360);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">
    <rect width="100%" height="100%" fill="hsl(${matiz} 45% 40%)"/>
    <circle cx="50%" cy="42%" r="180" fill="hsl(${(matiz + 40) % 360} 70% 70%)"/>
    <text x="50%" y="80%" fill="#fff" font-family="sans-serif" font-size="48" text-anchor="middle">Exemplo: ${estilo}, ${qualidade}</text></svg>`;
  return { bytes: new TextEncoder().encode(svg), tipo: 'image/svg+xml' };
}

function chamarKlein(env, prompt, [largura, altura]) {
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('width', String(largura));
  form.append('height', String(altura));
  // O Response monta o corpo multipart e o contentType com o boundary.
  const corpo = new Response(form);
  return env.AI.run(MODELO_KLEIN, {
    multipart: { body: corpo.body, contentType: corpo.headers.get('content-type') },
  });
}

export async function gerarImagem(env, prompt, opcoes) {
  const tamanho = FORMATOS[opcoes.formato];
  if (simulada(env)) return imagemSimulada(tamanho, opcoes);

  const { modelo, passos } = QUALIDADES[opcoes.qualidade];
  const completo = ESTILOS[opcoes.estilo] ? `${prompt}. Style: ${ESTILOS[opcoes.estilo]}` : prompt;
  const resultado = modelo === 'klein'
    ? await chamarKlein(env, completo, tamanho)
    : await env.AI.run(MODELO_SCHNELL, { prompt: completo, steps: passos });
  if (!resultado?.image) throw new Error('O modelo não devolveu imagem');
  return {
    bytes: Uint8Array.from(atob(resultado.image), (c) => c.charCodeAt(0)),
    tipo: 'image/jpeg',
  };
}
