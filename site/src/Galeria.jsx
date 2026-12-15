import { DeleteOutlined, DownloadOutlined, EditOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Empty, Flex, Image, Popconfirm, Skeleton, Tooltip, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { excluirImagem, listarImagens, urlArquivo } from './api.js';
import { nomeEstilo } from './opcoes.js';

async function baixar(id) {
  const resposta = await fetch(urlArquivo(id));
  if (!resposta.ok) throw new Error('Não foi possível baixar a imagem.');
  const blob = await resposta.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `imagem-${id}.${blob.type.includes('svg') ? 'svg' : 'jpg'}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function Galeria({ minhas, onUsarIdeia }) {
  const { message } = App.useApp();
  const [imagens, setImagens] = useState(null);
  const [temMais, setTemMais] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(null);

  const carregar = useCallback(async (antes) => {
    setCarregando(true);
    setErro(null);
    try {
      const pagina = await listarImagens({ minhas, antes });
      setImagens((atuais) => (antes ? [...atuais, ...pagina.imagens] : pagina.imagens));
      setTemMais(pagina.temMais);
    } catch (e) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [minhas]);

  useEffect(() => { carregar(); }, [carregar]);

  const excluir = async (id) => {
    try {
      await excluirImagem(id);
      setImagens((atuais) => atuais.filter((i) => i.id !== id));
      message.success('Imagem excluída');
    } catch (e) {
      message.error(e.message);
    }
  };

  if (erro && !imagens) {
    return <Alert type="error" showIcon title={erro} action={<Button size="small" onClick={() => carregar()}>Tentar de novo</Button>} />;
  }
  if (!imagens) return <Skeleton active />;
  if (!imagens.length) {
    return <Empty description={minhas ? 'As imagens que você gerar aparecem aqui.' : 'Ninguém gerou imagens ainda. Seja a primeira pessoa!'} />;
  }

  return (
    <>
      <Image.PreviewGroup>
        <div className="grade">
          {imagens.map(({ id, criado_em: criadoEm, ...item }) => (
            <Card
              key={id}
              size="small"
              cover={<Image src={urlArquivo(id)} alt={item.prompt} loading="lazy" />}
            >
              <Typography.Paragraph ellipsis={{ rows: 2, tooltip: item.prompt }} className="legenda">{item.prompt}</Typography.Paragraph>
              <Flex justify="space-between" align="center">
                <Typography.Text type="secondary">{item.estilo === 'nenhum' ? new Date(criadoEm).toLocaleDateString('pt-BR') : nomeEstilo(item.estilo)}</Typography.Text>
                <span className="acoes">
                  <Tooltip title="Usar esta ideia">
                    <Button type="text" aria-label="Usar esta ideia" icon={<EditOutlined />} onClick={() => onUsarIdeia(item)} />
                  </Tooltip>
                  <Tooltip title="Baixar">
                    <Button type="text" aria-label="Baixar imagem" icon={<DownloadOutlined />} onClick={() => baixar(id).catch((e) => message.error(e.message))} />
                  </Tooltip>
                  {minhas && (
                    <Popconfirm title="Excluir esta imagem?" description="Ela sai também da galeria pública." okText="Excluir" cancelText="Cancelar" onConfirm={() => excluir(id)}>
                      <Button type="text" danger aria-label="Excluir imagem" icon={<DeleteOutlined />} />
                    </Popconfirm>
                  )}
                </span>
              </Flex>
            </Card>
          ))}
        </div>
      </Image.PreviewGroup>
      {erro && <Alert type="error" showIcon title={erro} style={{ marginTop: 16 }} />}
      {temMais && (
        <Flex justify="center" style={{ marginTop: 24 }}>
          <Button loading={carregando} onClick={() => carregar(imagens.at(-1).id)}>Carregar mais</Button>
        </Flex>
      )}
    </>
  );
}
