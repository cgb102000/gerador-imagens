import { Alert, Button, Card, Flex, Image, Input, Spin, Tabs, Typography } from 'antd';
import { useRef, useState } from 'react';
import { gerarImagem, urlArquivo } from './api.js';
import Galeria from './Galeria.jsx';
import Turnstile from './Turnstile.jsx';

export default function Pagina() {
  const [prompt, setPrompt] = useState('');
  const [token, setToken] = useState(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState(null);
  const [imagem, setImagem] = useState(null);
  const turnstile = useRef(null);
  const pronto = prompt.trim().length >= 3 && token && !gerando;

  const gerar = async () => {
    if (!pronto) return;
    setGerando(true);
    setErro(null);
    try {
      setImagem((await gerarImagem(prompt.trim(), token)).imagem);
    } catch (e) {
      setErro(e.message);
    } finally {
      setGerando(false);
      turnstile.current?.renovar();
    }
  };

  // A key muda a cada imagem nova, o que recarrega as listas.
  const versao = imagem?.id ?? 0;

  return (
    <main className="pagina">
      <header>
        <Typography.Title level={1}>Gerador de imagens</Typography.Title>
        <Typography.Paragraph type="secondary">Descreva uma ideia e veja a imagem pronta. Grátis e sem cadastro.</Typography.Paragraph>
      </header>

      <div className="criar">
        <Card>
          <Flex vertical gap={16}>
            <label htmlFor="prompt"><Typography.Text strong>O que você quer ver?</Typography.Text></label>
            <Input.TextArea
              id="prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) gerar(); }}
              placeholder="Um farol numa ilha ao pôr do sol, pintura em aquarela"
              maxLength={1000}
              showCount
              style={{ marginBottom: 12 }}
              autoSize={{ minRows: 5, maxRows: 10 }}
            />
            <Turnstile ref={turnstile} onToken={setToken} onErro={() => setErro('A verificação contra robôs não carregou. Recarregue a página ou desative o bloqueador de anúncios.')} />
            <Button type="primary" size="large" block disabled={!pronto && !gerando} loading={gerando} onClick={gerar}>
              {gerando ? 'Gerando…' : 'Gerar imagem'}
            </Button>
            {erro && <Alert type="error" showIcon title={erro} />}
            <Typography.Text type="secondary">
              A imagem e a descrição ficam públicas na galeria. Não escreva dados pessoais.
            </Typography.Text>
          </Flex>
        </Card>

        <div className="resultado" aria-live="polite">
          {gerando && <Spin size="large" />}
          {!gerando && imagem && <Image src={urlArquivo(imagem.id)} alt={imagem.prompt} />}
          {!gerando && !imagem && <Typography.Text type="secondary">Sua imagem aparece aqui</Typography.Text>}
        </div>
      </div>

      <Tabs
        destroyOnHidden
        items={[
          { key: 'galeria', label: 'Galeria', children: <Galeria key={versao} /> },
          { key: 'minhas', label: 'Minhas imagens', children: <Galeria key={versao} minhas /> },
        ]}
      />
    </main>
  );
}
