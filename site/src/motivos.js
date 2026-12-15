export const MOTIVOS = [
  { value: 'sexual', label: 'Conteúdo sexual' },
  { value: 'violencia', label: 'Violência ou crueldade' },
  { value: 'odio', label: 'Ódio ou discriminação' },
  { value: 'pessoa', label: 'Expõe uma pessoa real' },
  { value: 'outro', label: 'Outro motivo' },
];

export const nomeMotivo = (chave) => MOTIVOS.find((m) => m.value === chave)?.label ?? chave;
