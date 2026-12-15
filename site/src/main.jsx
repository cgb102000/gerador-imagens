import { App, ConfigProvider, theme } from 'antd';
import ptBR from 'antd/locale/pt_BR';
import { lazy, StrictMode, Suspense, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import Pagina from './Pagina.jsx';
import './estilo.css';

// Fica em um arquivo separado: visitantes comuns não baixam a administração.
const Admin = lazy(() => import('./Admin.jsx'));

const assinarRota = (avisar) => {
  window.addEventListener('hashchange', avisar);
  return () => window.removeEventListener('hashchange', avisar);
};

const escuro = matchMedia('(prefers-color-scheme: dark)');
const assinar = (avisar) => {
  escuro.addEventListener('change', avisar);
  return () => escuro.removeEventListener('change', avisar);
};

function Raiz() {
  const modoEscuro = useSyncExternalStore(assinar, () => escuro.matches);
  const rota = useSyncExternalStore(assinarRota, () => window.location.hash);
  const cor = modoEscuro ? '#14b8a6' : '#0f766e';
  return (
    <ConfigProvider
      locale={ptBR}
      theme={{
        algorithm: modoEscuro ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { colorPrimary: cor, colorLink: cor, borderRadius: 10 },
      }}
    >
      <App>
        {rota === '#admin' ? <Suspense fallback={null}><Admin /></Suspense> : <Pagina />}
      </App>
    </ConfigProvider>
  );
}

createRoot(document.getElementById('root')).render(<StrictMode><Raiz /></StrictMode>);
