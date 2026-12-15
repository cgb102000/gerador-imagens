# Gerador de imagens

[![Publicar site](https://github.com/cgb102000/gerador-imagens/actions/workflows/pages.yml/badge.svg)](https://github.com/cgb102000/gerador-imagens/actions/workflows/pages.yml)

Site gratuito para gerar imagens com IA, com galeria pública e histórico por navegador.

<a href="https://cgb102000.github.io/gerador-imagens/"><img src="docs/site.jpg" alt="Tela do gerador: descrição, estilos, formato e qualidade à esquerda, a imagem de um samurai gerada à direita e a galeria embaixo"></a>

## Links

| Página | Endereço |
|---|---|
| Site | https://cgb102000.github.io/gerador-imagens/ |
| Administração (exige senha) | https://cgb102000.github.io/gerador-imagens/#admin |
| Publicações do site | https://github.com/cgb102000/gerador-imagens/actions |

A API fica em `https://gerador-imagens-api.caiogabriel10.workers.dev`. Ela só aceita chamadas feitas pelo site, então abrir o endereço no navegador mostra "Origem não permitida".

## O que dá para fazer

- Gerar imagens a partir de uma descrição, sem cadastro.
- Escolher estilo, formato e qualidade.
- Pedir uma ideia pronta (**Surpreenda-me**) ou detalhar a sua (**Melhorar descrição**).
- Ver a galeria pública, baixar imagens e reaproveitar descrições.
- Ver e excluir as próprias imagens em **Minhas imagens**.
- Denunciar imagens impróprias.

## Exemplos gerados no site

<table>
  <tr>
    <td width="33%"><img src="docs/exemplo-samurai.jpg" alt="Samurai entre flores rosas, com um sol vermelho ao fundo"><br><sub><b>Anime</b> · Um samurai em um campo de flores de cerejeira</sub></td>
    <td width="33%"><img src="docs/exemplo-casa.jpg" alt="Casa em pixel art entre árvores, com lanternas acesas à noite"><br><sub><b>Pixel art</b> · Uma casa na árvore iluminada por lanternas à noite</sub></td>
    <td width="33%"><img src="docs/exemplo-gato.jpg" alt="Desenho de um gato de capacete pilotando uma moto na floresta"><br><sub><b>Sem estilo</b> · um gato andando de moto, trail, ilustração colorida</sub></td>
  </tr>
</table>
<table>
  <tr>
    <td width="50%"><img src="docs/exemplo-trem.jpg" alt="Trem a vapor em uma floresta escura com luzes neon"><br><sub><b>Cyberpunk, paisagem</b> · Um trem a vapor atravessando uma floresta cheia de vaga-lumes</sub></td>
    <td width="50%"><img src="docs/exemplo-vila.jpg" alt="Vila de pescadores na praia, com barcos e coqueiros"><br><sub><b>Pixel art, paisagem</b> · Uma vila de pescadores no Nordeste com barcos coloridos</sub></td>
  </tr>
</table>

<details>
<summary><b>Ver no celular</b></summary>
<br>
<img src="docs/celular.jpg" width="300" alt="O gerador em uma tela de celular">
</details>

## Tecnologias

| Parte | Tecnologia | Onde roda |
|---|---|---|
| `site/` | React, Vite e Ant Design | GitHub Pages |
| `api/` | JavaScript | Cloudflare Workers |
| Banco | D1 (SQLite) | Cloudflare |
| Imagens | `flux-1-schnell` e `flux-2-klein-4b` | Cloudflare Workers AI |
| Melhorar descrição | `mistral-small-3.1-24b-instruct` | Cloudflare Workers AI |

## Opções de geração

| Opção | Valores |
|---|---|
| Estilo | Foto, Aquarela, Anime, 3D, Pixel art, Desenho a lápis, Logo, Cyberpunk ou nenhum |
| Formato | Quadrado (1024x1024), Retrato (768x1344) ou Paisagem (1344x768) |
| Qualidade | Rápida (schnell, 4 passos), Boa (schnell, 8 passos) ou Melhor (klein) |

O schnell só gera imagens quadradas, por isso Retrato e Paisagem usam sempre a qualidade Melhor.

Para criar um estilo, adicione a mesma chave em `api/src/opcoes.js` (texto enviado ao modelo) e em `site/src/opcoes.js` (nome do botão).

## Rodar no computador

Precisa do Node 22.19 ou mais novo. Não exige conta na Cloudflare: a IA é simulada e o banco é um SQLite local.

```bash
npm install
cp api/.dev.vars.example api/.dev.vars
npm run dev:api     # em um terminal
npm run dev:site    # em outro
```

Abra http://localhost:5173. Para ver o filtro de conteúdo agindo, use a palavra "proibido" na descrição.

## Testes

| Comando | O que testa |
|---|---|
| `npm test` | API: regras, limites, denúncias, administração e falhas da IA (`node:test`) |
| `npm run test:e2e` | Telas no Chromium, em tamanho de computador e de celular (Playwright) |

Na primeira vez, rode `npx playwright install chromium`. Os testes de tela sobem a própria API e o site compilado, com banco vazio e IA simulada, então não gastam a cota. Eles precisam de internet, porque usam o captcha de teste do Turnstile.

Cobrem gerar com opções, limite diário, filtro de conteúdo, melhorar e desfazer, excluir, denunciar, moderar e o ajuste à tela.

A cada envio para a `main`, o site só é publicado se todos passarem. Quando algum falha, o relatório com print e gravação dos passos fica anexado à execução.

## Publicar

### 1. Banco e API (Cloudflare)

```bash
cd api
npx wrangler login
npx wrangler d1 create gerador-imagens
```

1. Copie o `database_id` que aparecer para `api/wrangler.jsonc`.
2. Confira `ORIGENS_PERMITIDAS` no mesmo arquivo. É só `https://usuario.github.io`, sem o nome do repositório.
3. No painel da Cloudflare, em **Turnstile**, crie um widget para o domínio `usuario.github.io`. Ele gera uma *site key* (pública) e uma *secret key*.
4. Crie as tabelas, publique e cadastre a *secret key*:

```bash
npm run db:migrar
npm run deploy
npx wrangler secret put TURNSTILE_SECRET
```

O deploy mostra o endereço da API, algo como `https://gerador-imagens-api.SEU-SUBDOMINIO.workers.dev`.

### 2. Site (GitHub Pages)

No repositório do GitHub:

1. **Settings > Pages > Source**: GitHub Actions.
2. **Settings > Secrets and variables > Actions > Variables**:
   - `VITE_API_URL`: o endereço da API.
   - `VITE_TURNSTILE_SITE_KEY`: a *site key* do Turnstile.
3. Envie para a branch `main`. O workflow roda os testes, compila e publica.

## Moderação

- **Filtro:** o `llama-guard-3-8b` avalia cada descrição antes de gerar, mas nenhum filtro acerta sempre.
- **Denúncias:** com 3 denúncias de conexões diferentes, a imagem sai da galeria até você avaliar.

### Página de administração

<img src="docs/administracao.jpg" width="700" alt="Página de administração com três imagens denunciadas, os motivos e os botões Liberar e Remover">

<sub>Denúncias de exemplo, criadas para o print.</sub>

Fica em https://cgb102000.github.io/gerador-imagens/#admin (em uma cópia do projeto, troque pelo seu endereço). Mostra as imagens denunciadas, com botões para liberar ou remover.

Para ativar, cadastre na API um segredo chamado `ADMIN_SENHA` com no mínimo 16 caracteres (painel da Cloudflare, em **Settings > Variables and secrets**, ou `npx wrangler secret put ADMIN_SENHA` dentro de `api/`). Sem ele, ou com uma senha mais curta, a administração fica desligada e a página avisa o motivo. No computador, a senha de teste está em `api/.dev.vars.example`.

### Pelo banco

Rode os comandos abaixo no console do D1, no painel da Cloudflare, ou com `npx wrangler d1 execute DB --remote --command "..."` dentro de `api/`.

Ver as imagens denunciadas:

```sql
SELECT i.id, i.prompt, i.oculta, i.revisada, count(*) AS denuncias, group_concat(d.motivo) AS motivos
FROM denuncias d JOIN imagens i ON i.id = d.imagem_id
GROUP BY i.id ORDER BY denuncias DESC;
```

Liberar (novas denúncias não a escondem mais) ou tirar do ar:

```sql
UPDATE imagens SET oculta = 0, revisada = 1 WHERE id = 123;
UPDATE imagens SET oculta = 1 WHERE id = 123;
```

Ela some da galeria na hora. Quem já a abriu pode continuar vendo por até 1 hora, pelo cache do navegador.

## Limites do plano grátis

- **Geração:** 10.000 neurons por dia, somando todos os visitantes. A renovação é às 21h de Brasília.
- **Por conexão:** 10 imagens e 20 melhorias de descrição por dia. Quem usa a mesma internet divide o limite. Para mudar, edite `LIMITE_IMAGENS` e `LIMITE_MELHORIAS` em `api/wrangler.jsonc` e publique a API. Se a IA falhar, o uso é devolvido; descrição reprovada pelo filtro conta.
- **Contador do site:** a porcentagem na tela é uma estimativa pelo gasto médio de cada ação.
- **Banco:** 500 MB. As imagens ficam nele; quando encher, apague as antigas ou mova os arquivos para o Cloudflare R2.

## Privacidade

Imagens e descrições são públicas. Não há cadastro: cada navegador recebe um código aleatório, e o banco guarda só o hash dele. Nas denúncias, o banco guarda um hash do endereço de rede, para contar cada conexão uma vez. O limite diário usa outro hash, que muda todo dia e é apagado no primeiro uso do dia seguinte. Limpar os dados do navegador desliga a pessoa do próprio histórico, mas as imagens continuam na galeria.
