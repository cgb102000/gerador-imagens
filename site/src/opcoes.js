// As chaves são as mesmas de api/src/opcoes.js.
export const ESTILOS = [
  { value: 'nenhum', label: 'Sem estilo' },
  { value: 'foto', label: 'Foto' },
  { value: 'aquarela', label: 'Aquarela' },
  { value: 'anime', label: 'Anime' },
  { value: '3d', label: '3D' },
  { value: 'pixel', label: 'Pixel art' },
  { value: 'lapis', label: 'Desenho a lápis' },
  { value: 'logo', label: 'Logo' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
];

export const FORMATOS = [
  { value: 'quadrado', label: 'Quadrado' },
  { value: 'retrato', label: 'Retrato' },
  { value: 'paisagem', label: 'Paisagem' },
];

export const QUALIDADES = [
  { value: 'rapida', label: 'Rápida' },
  { value: 'boa', label: 'Boa' },
  { value: 'melhor', label: 'Melhor' },
];

export const PADRAO = { estilo: 'nenhum', formato: 'quadrado', qualidade: 'rapida' };

export const nomeEstilo = (chave) => ESTILOS.find((e) => e.value === chave)?.label;

const IDEIAS = [
  'Uma raposa lendo um livro embaixo de uma árvore no outono',
  'Uma cidade construída nas costas de uma tartaruga gigante',
  'Um robô cuidando de um jardim de girassóis',
  'Uma cafeteria aconchegante em um dia de chuva, vista da janela',
  'Um dragão pequeno dormindo em cima de uma pilha de moedas',
  'Uma baleia nadando entre as nuvens ao amanhecer',
  'Uma vila de pescadores no Nordeste com barcos coloridos',
  'Um trem a vapor atravessando uma floresta cheia de vaga-lumes',
  'Uma capivara de óculos escuros relaxando na piscina',
  'Uma casa na árvore iluminada por lanternas à noite',
  'Um samurai em um campo de flores de cerejeira',
  'Um mercado de frutas em outro planeta',
];

export function sortearIdeia(atual) {
  const outras = IDEIAS.filter((ideia) => ideia !== atual);
  return outras[Math.floor(Math.random() * outras.length)];
}
