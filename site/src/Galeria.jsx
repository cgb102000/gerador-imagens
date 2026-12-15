import { DeleteOutlined, DownloadOutlined, EditOutlined, FlagOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Empty, Flex, Image, Modal, Popconfirm, Radio, Skeleton, Tooltip, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { denunciarImagem, excluirImagem, listarImagens, urlArquivo } from './api.js';
import { nomeEstilo } from './opcoes.js';

const MOTIVOS = [
  { value: 'sexual', label: 'Conteúdo sexual' },
  { value: 'violencia', label: 'Violência ou crueldade' },
  { value: 'odio', label: 'Ódio ou discriminação' },
  { value: 'pessoa', label: 'Expõe uma pessoa real' },
  { value: 'outro', label: 'Outro motivo' },
];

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
  const [denuncia, setDenuncia] = useState(null); // { id, motivo, enviando }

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

  const denunciar = async () => {
    const { id, motivo } = denuncia;
    setDenuncia((atual) => ({ ...atual, enviando: true }));
    try {
      await denunciarImagem(id, motivo);
      setImagens((atuais) => atuais.filter((i) => i.id !== id));
      message.success('Denúncia enviada. Obrigado por avisar!');
      setDenuncia(null);
    } catch (e) {
      message.error(e.message);
      setDenuncia((atual) => atual && { ...atual, enviando: false });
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
                  {!minhas && (
                    <Tooltip title="Denunciar">
                      <Button type="text" aria-label="Denunciar imagem" icon={<FlagOutlined />} onClick={() => setDenuncia({ id, motivo: null })} />
                    </Tooltip>
                  )}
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
      <Modal
        title="Denunciar imagem"
        open={denuncia !== null}
        okText="Denunciar"
        cancelText="Cancelar"
        okButtonProps={{ danger: true, disabled: !denuncia?.motivo }}
        confirmLoading={denuncia?.enviando}
        onOk={denunciar}
        onCancel={() => setDenuncia(null)}
      >
        <Typography.Paragraph type="secondary">Por que essa imagem não deveria estar na galeria?</Typography.Paragraph>
        <Radio.Group
          vertical
          aria-label="Motivo da denúncia"
          options={MOTIVOS}
          value={denuncia?.motivo}
          onChange={(e) => setDenuncia((atual) => ({ ...atual, motivo: e.target.value }))}
        />
      </Modal>
      {erro && <Alert type="error" showIcon title={erro} style={{ marginTop: 16 }} />}
      {temMais && (
        <Flex justify="center" style={{ marginTop: 24 }}>
          <Button loading={carregando} onClick={() => carregar(imagens.at(-1).id)}>Carregar mais</Button>
        </Flex>
      )}
    </>
  );
}
