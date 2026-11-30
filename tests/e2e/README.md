# Camada C — E2E (Playwright)

**Status: testes de leitura 9/9 PASS (2026-11-30).** Os testes que gravam dados continuam como
`test.fixme` e só podem ser implementados/executados com autorização específica.

## Segurança (sempre)
- Roda **somente** contra o frontend **local** de homologação (`E2E_BASE_URL` em `localhost` ou
  `127.0.0.1`; `config.js` → branch `jtbomdvnkilbsniatejs`).
- A fixture `page` bloqueia: o projeto de **produção**, **qualquer outro projeto Supabase** (HTTP e
  WebSocket) e **toda gravação** — passam só leituras, login/logout e as RPCs de consulta listadas em
  `RPC_LEITURA`. Qualquer bloqueio **reprova** o teste.
- Um teste de gravação futuro **não passará** por essa trava: a liberação deve ser explícita,
  restrita ao teste autorizado e revisada.
- Todo spec chama `confirmHomologTarget()` **antes de agir**.
- Credenciais **só** no `.env` local (ignorado pelo Git). `trace` desligado, para não gravar senha
  nem token. `test-results/` (capturas de falha) também é ignorado.
- Usa dados fictícios (OS `900001–900004`).

## Pré-requisitos (em cada computador)
1. Pasta `homolog/` na raiz do projeto (local, não versionada): cópias de `app.html` e `index.html`
   e um `config.js` com a URL e a chave **publicável** da homologação. Atualizar as cópias quando o
   app mudar. O Playwright sobe o servidor sozinho (`serve-homolog.mjs`, só em `127.0.0.1:5500`).
2. `cd tests/e2e && npm ci`, e `npx playwright install chromium` (ou uma config local
   `*.local.config.ts` com `channel: 'msedge'`, usando `-c <arquivo>`).
3. Copiar `.env.example` para `.env` e preencher as senhas dos 4 usuários de teste.

## Comando (somente leitura)
```
cd tests/e2e && npx playwright test 00_guard 01_login 02_ordens 03_config_os "05_bloqueio_financeiro.spec.ts:16"
```
Specs sem credenciais aparecem como **skipped** (= NÃO EXECUTADO), não como falha.

## Cobertura (specs)
| Spec | O que comprova | Situação |
|---|---|---|
| `00_guard` | URL servida é a da homologação (não valida a chave) | PASS |
| `01_login` | login dos 4 perfis chega ao `app.html` (não testa permissões) | 4 PASS |
| `02_ordens` | gestor vê OS de teste; operador: só que a página abre | 2 PASS |
| `03_config_os` | abre Configurações desta OS e **cancela** | PASS |
| `05` (operador) | nenhum valor financeiro **visível** no painel e na ficha (não testa a API) | PASS |
| `04_mp_crud` | incluir/alterar/remover MP na OS 900003 — **grava** | `fixme`, não autorizado |
| `05` (editor) | tentativa de gravar MP é bloqueada — **tenta gravar** | `fixme`, não autorizado |
| `06_apontamento` | setup → produção → parada → retomar — **grava** | `fixme`, não autorizado |
