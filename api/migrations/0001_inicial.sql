CREATE TABLE imagens (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  criado_em TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  autor     TEXT    NOT NULL,            -- hash do código anônimo do navegador
  prompt    TEXT    NOT NULL,
  tipo      TEXT    NOT NULL,
  oculta    INTEGER NOT NULL DEFAULT 0   -- 1 = retirada do ar pelo dono do site
);

CREATE INDEX idx_imagens_autor ON imagens (autor, id);

-- O arquivo fica separado para a listagem não ler os bytes das imagens.
CREATE TABLE arquivos (
  imagem_id INTEGER PRIMARY KEY REFERENCES imagens (id) ON DELETE CASCADE,
  dados     BLOB NOT NULL
);
