-- Uso do dia por conexão. Linhas de dias anteriores são apagadas pela API.
CREATE TABLE uso (
  dia       TEXT    NOT NULL,           -- data UTC: vira às 21h de Brasília, junto com a cota
  origem    TEXT    NOT NULL,           -- hash da conexão, diferente a cada dia
  imagens   INTEGER NOT NULL DEFAULT 0,
  melhorias INTEGER NOT NULL DEFAULT 0,
  neurons   INTEGER NOT NULL DEFAULT 0, -- gasto estimado
  PRIMARY KEY (dia, origem)
);
