# DEPLOYS — o que está vivo em cada ambiente

Registro da versão viva do PCP por ambiente. **Produção é deploy MANUAL do usuário** (upload do
`app.html`; migrations aplicadas por ele no SQL Editor). Este arquivo existe para acabar com o
trabalho de "descobrir qual versão está no ar" — atualize-o **a cada** publicação.

## Como registrar um deploy (convenção)
1. Anote a **data**, o **commit** (`git rev-parse --short HEAD`) e o **sha256** do `app.html`
   publicado: `sha256sum app.html` (ou, no PowerShell, `Get-FileHash app.html -Algorithm SHA256`).
2. Liste as **migrations** aplicadas naquele deploy (e em qual banco).
3. Opcional, recomendado: criar uma **tag git** do commit publicado — `git tag -a prod-AAAA-MM-DD -m "..."`
   (push da tag é seu, como qualquer push). Assim um rollback parte de um ponto conhecido, não de
   backup local + comparação de hash.
4. Confirmar por leitura (MCP read-only) que o banco de destino bate (ex.: `pg_get_functiondef`).

## Estado atual

### Produção — Supabase `bsfikgsrmrxdfzpptzia` · Vercel `daprint-rastreamento`
- **Banco:** migrations `01`–`53` aplicadas. Último confirmado por leitura em **2026-12-29**:
  `50_` (endurecido — fail_closed/rejeita_produto_nulo/rejeita_qtd presentes),
  `51_grupo_na_minha_maquina_failclosed` (corpo `coalesce(...,false)`), **`52_`** (policies
  `pend_select`/`pobs_select` escopadas pela ordem, não mais `using(true)`) e **`53_`**
  (`rastrear_pedido`: match por número interno REMOVIDO, `cliente_nome` nulo) **vivos**.
- **app.html:** publicado da branch `feat/acoes-prioridade` (modo "mesmo produto" + rateio KPI +
  correções do painel do lote), upload manual em **2026-12-29**. Fonte no Git: commit `d9cbfd6`,
  `app.html` sha256 `88b92784b71c92e1…` (1.259.359 bytes). *Verificação byte-a-byte do arquivo vivo
  pendente — até aqui confirmou-se o BANCO por leitura, não os bytes do `app.html` servido.*
- **config.js:** aponta para produção (`bsfikg…`). NÃO versionar secret key.

### Homologação — Supabase `jtbomdvnkilbsniatejs`
- Projeto de testes (Camada A/B/C). `50_` aplicado (validação do modo mesmo-produto, 2026-12-29).
  `51_`/`52_`/`53_` — **não aplicados** aqui (confirmado por leitura 2026-12-29); aplicar se quiser
  espelhar a produção (recomendado para a auditoria de deriva bater).
- Artefatos locais (NÃO no Git): `homolog/` (com `config.js` da homologação), `tests/e2e/.env`.

## Branches
- **`main`:** branch de produção no GitHub; recebe o `app.html` por upload, não por merge direto do
  trabalho em andamento. **Nunca** fazer merge/push na `main` sem autorização específica (§2.1).
- **`feat/acoes-prioridade`:** branch de desenvolvimento onde o trabalho recente se acumula
  (lote, mesmo-produto, correções de segurança `50_`/`51_`). Push só `git push origin feat/acoes-prioridade`.

## `app.html` é GERADO por build (desde 2026-12-29, §38 do CLAUDE.md)
Editar **`src/app.main.js`** (ou `app.shell.html`), **nunca o `app.html` direto**, e rodar
`node tools/build.mjs`. Antes de publicar: `node tools/build.mjs --check` (valida sincronia).
O `app.html` segue versionado e é o artefato de deploy (single-file, upload manual).

## Migrations NÃO versionadas (de propósito)
Seeds e utilitários de teste ficam fora do Git (§2.1): `seed_lote_homolog.sql`,
`seed_lote_mesmo_homolog.sql`, `reset_apontamentos_teste.sql`, `diagnostico_sync_ordens.sql`.
