import { useEffect, useImperativeHandle, useRef } from 'react';

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let carregando;

function carregarScript() {
  carregando ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = reject;
    document.head.append(script);
  });
  return carregando;
}

export default function Turnstile({ ref, onToken, onErro }) {
  const caixa = useRef(null);
  const widget = useRef(null);
  const avisos = useRef({ onToken, onErro });
  useEffect(() => { avisos.current = { onToken, onErro }; });

  // Cada token vale uma vez só: depois de usar, é preciso renovar.
  useImperativeHandle(ref, () => ({
    renovar() {
      avisos.current.onToken(null);
      if (widget.current) window.turnstile.reset(widget.current);
    },
  }), []);

  useEffect(() => {
    let ativo = true;
    carregarScript().then((turnstile) => {
      if (!ativo) return;
      widget.current = turnstile.render(caixa.current, {
        sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
        language: 'pt-br',
        callback: (token) => avisos.current.onToken(token),
        'expired-callback': () => avisos.current.onToken(null),
        'error-callback': () => avisos.current.onErro(),
      });
    }).catch(() => ativo && avisos.current.onErro());
    return () => {
      ativo = false;
      if (widget.current) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, []);

  return <div ref={caixa} />;
}
