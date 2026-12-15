// As chaves são as mesmas de site/src/opcoes.js. O texto vai em inglês porque os modelos o seguem melhor.
export const ESTILOS = {
  nenhum: '',
  foto: 'realistic photograph, natural light, sharp focus, high detail',
  aquarela: 'watercolor painting, soft washes, paper texture',
  anime: 'anime illustration, clean line art, vibrant colors',
  '3d': '3D render, soft studio lighting, smooth materials',
  pixel: 'pixel art, 16-bit video game style, limited palette',
  lapis: 'pencil sketch, hand drawn, graphite shading on paper',
  logo: 'minimalist flat vector logo, simple shapes, plain background',
  cyberpunk: 'cyberpunk style, neon lights, futuristic city mood',
};

export const FORMATOS = {
  quadrado: [1024, 1024],
  retrato: [768, 1344],
  paisagem: [1344, 768],
};

export const QUALIDADES = {
  rapida: { modelo: 'schnell', passos: 4 },
  boa: { modelo: 'schnell', passos: 8 },
  melhor: { modelo: 'klein' },
};

// Devolve null se alguma opção não existir.
export function lerOpcoes({ estilo = 'nenhum', formato = 'quadrado', qualidade = 'rapida' }) {
  if (!Object.hasOwn(ESTILOS, estilo) || !Object.hasOwn(FORMATOS, formato) || !Object.hasOwn(QUALIDADES, qualidade)) {
    return null;
  }
  // Só o klein aceita tamanho; o schnell é sempre quadrado.
  return { estilo, formato, qualidade: formato === 'quadrado' ? qualidade : 'melhor' };
}
