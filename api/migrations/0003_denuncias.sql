-- 1 = o dono do site já avaliou e liberou: novas denúncias não escondem mais.
ALTER TABLE imagens ADD COLUMN revisada INTEGER NOT NULL DEFAULT 0;

CREATE TABLE denuncias (
  imagem_id INTEGER NOT NULL REFERENCES imagens (id) ON DELETE CASCADE,
  origem    TEXT    NOT NULL,   -- hash da conexão: uma denúncia por conexão em cada imagem
  motivo    TEXT    NOT NULL,
  criado_em TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (imagem_id, origem)
);
