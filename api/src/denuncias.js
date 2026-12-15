const MOTIVOS = ['sexual', 'violencia', 'odio', 'pessoa', 'outro'];
const PARA_ESCONDER = 3;

export const motivoValido = (motivo) => MOTIVOS.includes(motivo);

// Em IPv6 uma mesma casa tem muitos endereços; os 4 primeiros blocos identificam a rede.
export function redeDoIp(ip) {
  if (!ip.includes(':')) return ip;
  const [inicio, fim] = ip.split('::');
  const antes = inicio ? inicio.split(':') : [];
  const depois = fim ? fim.split(':') : [];
  const zeros = fim === undefined ? [] : Array(Math.max(0, 8 - antes.length - depois.length)).fill('0');
  return [...antes, ...zeros, ...depois].slice(0, 4).map((b) => parseInt(b, 16).toString(16)).join(':');
}

// O id da imagem entra no hash: não dá para ligar denúncias da mesma pessoa entre imagens.
async function hashOrigem(segredo, ip, imagemId) {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = await crypto.subtle.sign('HMAC', chave, enc.encode(`denuncia|${imagemId}|${redeDoIp(ip)}`));
  return [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function registrarDenuncia(env, imagemId, motivo, ip) {
  const origem = await hashOrigem(env.TURNSTILE_SECRET, ip, imagemId);
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO denuncias (imagem_id, origem, motivo) VALUES (?, ?, ?)')
      .bind(imagemId, origem, motivo),
    env.DB.prepare(
      `UPDATE imagens SET oculta = 1 WHERE id = ?1 AND revisada = 0
       AND (SELECT count(*) FROM denuncias WHERE imagem_id = ?1) >= ?2`,
    ).bind(imagemId, PARA_ESCONDER),
  ]);
}
