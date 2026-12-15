export const ipDe = (request) => request.headers.get('CF-Connecting-IP') ?? 'local';

// Em IPv6 uma mesma casa tem muitos endereços; os 4 primeiros blocos identificam a rede.
export function redeDoIp(ip) {
  if (!ip.includes(':')) return ip;
  const [inicio, fim] = ip.split('::');
  const antes = inicio ? inicio.split(':') : [];
  const depois = fim ? fim.split(':') : [];
  const zeros = fim === undefined ? [] : Array(Math.max(0, 8 - antes.length - depois.length)).fill('0');
  return [...antes, ...zeros, ...depois].slice(0, 4).map((b) => parseInt(b, 16).toString(16)).join(':');
}

// O contexto (imagem ou dia) entra no hash: não dá para seguir a mesma conexão entre contextos.
export async function hashConexao(env, contexto, ip) {
  if (!env.TURNSTILE_SECRET) throw new Error('Configure TURNSTILE_SECRET');
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey('raw', enc.encode(env.TURNSTILE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = await crypto.subtle.sign('HMAC', chave, enc.encode(`${contexto}|${redeDoIp(ip)}`));
  return [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
