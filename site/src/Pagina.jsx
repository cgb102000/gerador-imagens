import { BulbOutlined, HighlightOutlined, ReloadOutlined, UndoOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Form, Image, Input, Radio, Segmented, Spin, Tabs, Typography } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { consultarUso, gerarImagem, melhorarDescricao, urlArquivo } from './api.js';
import Galeria from './Galeria.jsx';
import { ESTILOS, FORMATOS, PADRAO, QUALIDADES, sortearIdeia } from './opcoes.js';
import Turnstile from './Turnstile.jsx';

function Saldo({ uso }) {
  const { restam, limite } = uso.imagens;
  if (uso.cotaRestante === 0) {
    return <Alert type="warning" showIcon title="As imagens gratuitas do site acabaram por hoje. Elas renovam às 21h (horário de Brasília)." />;
  }
  if (restam === 0) {
    return <Alert type="warning" showIcon title={`Você usou as suas ${limite} imagens de hoje. O limite renova às 21h (horário de Brasília).`} />;
  }
  return (
    <Flex wrap justify="space-between" gap="4px 16px" className="saldo">
      <Typography.Text>{restam === 1 ? 'Resta' : 'Restam'} {restam} de {limite} imagens hoje</Typography.Text>
      <Typography.Text type="secondary">Cota do site: {uso.cotaRestante}% livre</Typography.Text>
    </Flex>
  );
}

export default function Pagina() {
  const [prompt, setPrompt] = useState('');
  const [opcoes, setOpcoes] = useState(PADRAO);
  const [token, setToken] = useState(null);
  const [gerando, setGerando] = useState(false);
  const [melhorando, setMelhorando] = useState(false);
  // Guarda o texto da pessoa para desfazer a melhoria.
  const [original, setOriginal] = useState(null);
  const [erro, setErro] = useState(null);
  const [imagem, setImagem] = useState(null);
  const [uso, setUso] = useState(null);
  const turnstile = useRef(null);
  const campo = useRef(null);

  const mudar = (nome) => (valor) => setOpcoes((atuais) => ({ ...atuais, [nome]: valor }));
  // Retrato e paisagem só existem no modelo da qualidade "Melhor".
  const quadrado = opcoes.formato === 'quadrado';
  const qualidade = quadrado ? opcoes.qualidade : 'melhor';
  const ocupado = gerando || melhorando;
  const pronto = prompt.trim().length >= 3 && token && !ocupado;
  // Sem resposta do contador, os botões ficam liberados: quem decide é a API.
  const semImagens = uso !== null && (uso.imagens.restam === 0 || uso.cotaRestante === 0);
  const semMelhorias = uso !== null && (uso.melhorias.restam === 0 || uso.cotaRestante === 0);

  const atualizarUso = useCallback(() => consultarUso().then(setUso).catch(() => {}), []);
  useEffect(() => { atualizarUso(); }, [atualizarUso]);

  const escrever = (texto) => {
    setPrompt(texto);
    setOriginal(null);
  };

  const melhorar = async () => {
    if (!pronto || semMelhorias) return;
    setMelhorando(true);
    setErro(null);
    try {
      const { prompt: novo, uso: atual } = await melhorarDescricao(prompt.trim(), token);
      setPrompt(novo);
      setOriginal(prompt);
      setUso(atual);
    } catch (e) {
      setErro(e.message);
      atualizarUso();
    } finally {
      setMelhorando(false);
      turnstile.current?.renovar();
    }
  };

  const gerar = async (pedido) => {
    if (!token || ocupado || semImagens || pedido.prompt.length < 3) return;
    setGerando(true);
    setErro(null);
    try {
      const { imagem: nova, uso: atual } = await gerarImagem({ ...pedido, token });
      setImagem(nova);
      setUso(atual);
    } catch (e) {
      setErro(e.message);
      atualizarUso();
    } finally {
      setGerando(false);
      turnstile.current?.renovar();
    }
  };
  const gerarFormulario = () => gerar({ prompt: prompt.trim(), ...opcoes, qualidade });
  const gerarVariacao = () => gerar({
    prompt: imagem.prompt, estilo: imagem.estilo, formato: imagem.formato, qualidade: imagem.qualidade,
  });

  const usarIdeia = (item) => {
    escrever(item.prompt);
    setOpcoes({ estilo: item.estilo, formato: item.formato, qualidade: item.qualidade });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    campo.current?.focus({ preventScroll: true });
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
          <Form layout="vertical" component="div" className="formulario">
            <Form.Item
              label="O que você quer ver?"
              htmlFor="prompt"
              extra={(
                <Flex wrap gap="4px 16px" className="ajudas">
                  <Button type="link" size="small" icon={<BulbOutlined />} disabled={melhorando} onClick={() => escrever(sortearIdeia(prompt))}>
                    Surpreenda-me
                  </Button>
                  <Button type="link" size="small" icon={<HighlightOutlined />} loading={melhorando} disabled={(!pronto || semMelhorias) && !melhorando} onClick={melhorar}>
                    {melhorando ? 'Melhorando…' : 'Melhorar descrição'}
                  </Button>
                  {original !== null && (
                    <Button type="link" size="small" icon={<UndoOutlined />} onClick={() => escrever(original)}>Desfazer</Button>
                  )}
                </Flex>
              )}
            >
              <Input.TextArea
                id="prompt"
                ref={campo}
                value={prompt}
                readOnly={melhorando}
                onChange={(e) => escrever(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) gerarFormulario(); }}
                placeholder="Um farol numa ilha ao pôr do sol"
                maxLength={1000}
                autoSize={{ minRows: 3, maxRows: 8 }}
              />
            </Form.Item>

            <Form.Item label="Estilo">
              <Radio.Group
                className="estilos"
                aria-label="Estilo"
                optionType="button"
                buttonStyle="solid"
                options={ESTILOS}
                value={opcoes.estilo}
                onChange={(e) => mudar('estilo')(e.target.value)}
              />
            </Form.Item>

            <Form.Item label="Formato">
              <Segmented block aria-label="Formato" options={FORMATOS} value={opcoes.formato} onChange={mudar('formato')} />
            </Form.Item>

            <Form.Item label="Qualidade" extra={quadrado ? null : 'Retrato e paisagem usam sempre a qualidade Melhor.'}>
              <Segmented
                block
                aria-label="Qualidade"
                options={QUALIDADES.map((q) => ({ ...q, disabled: !quadrado && q.value !== 'melhor' }))}
                value={qualidade}
                onChange={mudar('qualidade')}
              />
            </Form.Item>

            <Flex vertical gap={16}>
              <Turnstile ref={turnstile} onToken={setToken} onErro={() => setErro('A verificação contra robôs não carregou. Recarregue a página ou desative o bloqueador de anúncios.')} />
              <Button type="primary" size="large" block disabled={(!pronto || semImagens) && !gerando} loading={gerando} onClick={gerarFormulario}>
                {gerando ? 'Gerando…' : 'Gerar imagem'}
              </Button>
              {uso && <Saldo uso={uso} />}
              {erro && <Alert type="error" showIcon title={erro} />}
              <Typography.Text type="secondary">
                A imagem e a descrição ficam públicas na galeria. Não escreva dados pessoais.
              </Typography.Text>
            </Flex>
          </Form>
        </Card>

        <Flex vertical gap={12} className="lado">
          <div className="resultado" aria-live="polite">
            {gerando && <Spin size="large" />}
            {!gerando && imagem && <Image src={urlArquivo(imagem.id)} alt={imagem.prompt} />}
            {!gerando && !imagem && <Typography.Text type="secondary">Sua imagem aparece aqui</Typography.Text>}
          </div>
          {imagem && (
            <Button icon={<ReloadOutlined />} disabled={!token || ocupado || semImagens} onClick={gerarVariacao}>Gerar variação</Button>
          )}
        </Flex>
      </div>

      <Tabs
        destroyOnHidden
        items={[
          { key: 'galeria', label: 'Galeria', children: <Galeria key={versao} onUsarIdeia={usarIdeia} /> },
          { key: 'minhas', label: 'Minhas imagens', children: <Galeria key={versao} minhas onUsarIdeia={usarIdeia} /> },
        ]}
      />
    </main>
  );
}
