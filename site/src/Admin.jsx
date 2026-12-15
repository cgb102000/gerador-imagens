import { CheckOutlined, EyeInvisibleOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Empty, Flex, Form, Image, Input, Segmented, Skeleton, Tag, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { admin } from './api.js';
import { nomeMotivo } from './motivos.js';

// sessionStorage: a senha some quando a aba é fechada.
const CHAVE = 'gerador-imagens:admin';

const FILTROS = [
  { value: 'pendentes', label: 'Denunciadas' },
  { value: 'removidas', label: 'Removidas' },
  { value: 'todas', label: 'Todas' },
];

const VAZIO = {
  pendentes: 'Nenhuma denúncia para avaliar.',
  removidas: 'Você ainda não removeu nenhuma imagem.',
  todas: 'A galeria está vazia.',
};

function contarMotivos(motivos) {
  const total = {};
  for (const motivo of motivos) total[motivo] = (total[motivo] ?? 0) + 1;
  return Object.entries(total);
}

function Arquivo({ senha, id, alt }) {
  const [url, setUrl] = useState(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let ativo = true;
    let criada;
    admin.arquivo(senha, id).then((nova) => {
      criada = nova;
      if (ativo) setUrl(nova);
      else URL.revokeObjectURL(nova);
    }).catch(() => ativo && setFalhou(true));
    return () => {
      ativo = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [senha, id]);

  if (falhou) return <Flex className="sem-arquivo" align="center" justify="center">Imagem indisponível</Flex>;
  return url ? <Image src={url} alt={alt} /> : <Skeleton.Node active className="sem-arquivo" />;
}

function Entrar({ onEntrar }) {
  const [erro, setErro] = useState(null);
  const [entrando, setEntrando] = useState(false);

  const entrar = async ({ senha }) => {
    setEntrando(true);
    setErro(null);
    try {
      await admin.listar(senha, 'pendentes');
      onEntrar(senha);
    } catch (e) {
      setErro(e.message);
      setEntrando(false);
    }
  };

  return (
    <Card className="entrar">
      <Form layout="vertical" onFinish={entrar} requiredMark={false}>
        <Form.Item name="senha" label="Senha de administrador" rules={[{ required: true, message: 'Digite a senha.' }]}>
          <Input.Password autoFocus autoComplete="current-password" />
        </Form.Item>
        {erro && <Alert type="error" showIcon title={erro} style={{ marginBottom: 16 }} />}
        <Button type="primary" htmlType="submit" block loading={entrando}>Entrar</Button>
      </Form>
    </Card>
  );
}

function Lista({ senha, filtro, onSair }) {
  const { message } = App.useApp();
  const [imagens, setImagens] = useState(null);
  const [temMais, setTemMais] = useState(false);
  const [erro, setErro] = useState(null);
  const [avaliando, setAvaliando] = useState(null);

  const carregar = useCallback(async (antes) => {
    setErro(null);
    try {
      const pagina = await admin.listar(senha, filtro, antes);
      setImagens((atuais) => (antes ? [...atuais, ...pagina.imagens] : pagina.imagens));
      setTemMais(pagina.temMais);
    } catch (e) {
      if (e.status === 401) onSair();
      else setErro(e.message);
    }
  }, [senha, filtro, onSair]);

  useEffect(() => { carregar(); }, [carregar]);

  const avaliar = async (id, acao) => {
    setAvaliando(id);
    try {
      await admin.avaliar(senha, id, acao);
      const oculta = acao === 'remover' ? 1 : 0;
      setImagens((atuais) => (filtro === 'todas'
        ? atuais.map((i) => (i.id === id ? { ...i, oculta, revisada: 1 } : i))
        : atuais.filter((i) => i.id !== id)));
      message.success(oculta ? 'Imagem removida da galeria' : 'Imagem liberada na galeria');
    } catch (e) {
      message.error(e.message);
    } finally {
      setAvaliando(null);
    }
  };

  if (erro && !imagens) return <Alert type="error" showIcon title={erro} action={<Button size="small" onClick={() => carregar()}>Tentar de novo</Button>} />;
  if (!imagens) return <Skeleton active />;
  if (!imagens.length) return <Empty description={VAZIO[filtro]} />;

  return (
    <>
      <div className="grade grade-admin">
        {imagens.map((i) => (
          <Card key={i.id} size="small" cover={<Arquivo senha={senha} id={i.id} alt={i.prompt} />}>
            <Typography.Paragraph ellipsis={{ rows: 3, tooltip: i.prompt }}>{i.prompt}</Typography.Paragraph>
            <Flex wrap gap={6} style={{ marginBottom: 12 }}>
              <Tag color={i.oculta ? 'red' : 'green'}>{i.oculta ? 'Fora da galeria' : 'Na galeria'}</Tag>
              {contarMotivos(i.motivos).map(([motivo, total]) => (
                <Tag key={motivo} color="orange">{nomeMotivo(motivo)}{total > 1 && ` (${total})`}</Tag>
              ))}
            </Flex>
            <Flex gap={8}>
              {(i.oculta === 1 || i.revisada === 0) && (
                <Button block icon={<CheckOutlined />} disabled={avaliando === i.id} onClick={() => avaliar(i.id, 'liberar')}>Liberar</Button>
              )}
              {(i.oculta === 0 || i.revisada === 0) && (
                <Button block danger icon={<EyeInvisibleOutlined />} disabled={avaliando === i.id} onClick={() => avaliar(i.id, 'remover')}>Remover</Button>
              )}
            </Flex>
          </Card>
        ))}
      </div>
      {erro && <Alert type="error" showIcon title={erro} style={{ marginTop: 16 }} />}
      {temMais && (
        <Flex justify="center" style={{ marginTop: 24 }}>
          <Button onClick={() => carregar(imagens.at(-1).id)}>Carregar mais</Button>
        </Flex>
      )}
    </>
  );
}

export default function Admin() {
  const [senha, setSenha] = useState(() => sessionStorage.getItem(CHAVE));
  const [filtro, setFiltro] = useState('pendentes');

  const entrar = (nova) => {
    sessionStorage.setItem(CHAVE, nova);
    setSenha(nova);
  };
  const sair = useCallback(() => {
    sessionStorage.removeItem(CHAVE);
    setSenha(null);
  }, []);

  return (
    <main className="pagina">
      <Flex justify="space-between" align="center" wrap gap={12} style={{ marginBottom: 24 }}>
        <Typography.Title level={1} style={{ margin: 0 }}>Administração</Typography.Title>
        <Flex gap={8}>
          <Button type="link" href="#">Ver o site</Button>
          {senha && <Button onClick={sair}>Sair</Button>}
        </Flex>
      </Flex>
      {senha ? (
        <>
          <Segmented options={FILTROS} value={filtro} onChange={setFiltro} aria-label="Filtro" style={{ marginBottom: 20 }} />
          <Lista key={filtro} senha={senha} filtro={filtro} onSair={sair} />
        </>
      ) : <Entrar onEntrar={entrar} />}
    </main>
  );
}
