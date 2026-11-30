# Camada C — E2E (Playwright)

**Status: PREPARADA, NÃO EXECUTADA.** Faltam credenciais (variáveis de ambiente) e a instalação
local do Playwright. A estrutura é reutilizável e segura; os specs de fluxo marcam os pontos que
dependem de seletores a calibrar na 1ª execução (`test.fixme`/comentários `TODO(calibrar)`).

## Segurança (sempre)
- Roda **somente** contra o frontend de **homologação** (config.js → branch `jtbomdvnkilbsniatejs`).
- A fixture `page` **aborta qualquer requisição** ao projeto de **produção** (`bsfikgsrmrxdfzpptzia`)
  e lança erro se alguma for detectada (defesa em profundidade).
- Todo spec chama `confirmHomologTarget()` **antes de agir**: confirma que o `config.js` servido
  aponta para a branch de homolog e **não** para produção; aborta caso contrário.
- Credenciais **só** por variáveis de ambiente (`.env` local, ignorado pelo Git). Nenhum segredo no repo.
- Usa dados fictícios (OS `900001–900004`). Nunca altera produção.

## Pré-requisitos
1. Servir o frontend de homolog em uma URL (ex.: `npx serve homolog` → `http://localhost:3000`,
   ou outro servidor estático) cujo `config.js` use a branch de homolog.
2. `cd tests/e2e && npm install && npx playwright install chromium`
3. `cp .env.example .env` e preencher `E2E_BASE_URL` + as senhas dos 4 usuários de teste da branch.

## Comando único
```
cd tests/e2e && npx playwright test
```
Specs sem credenciais aparecem como **skipped** (= NÃO EXECUTADO), não como falha.

## Cobertura (specs)
- `00_guard` — confirma alvo = homolog (bloqueia produção). **Executável sem credenciais.**
- `01_login` — login por perfil (gestor/editor/operador/representante).
- `02_ordens` — visualização de ordens (seed) + recorte do operador.
- `03_config_os` — abrir Ações → Configurações da OS.
- `04_mp_crud` — incluir/alterar/remover MP na OS 900003 (equivale ao grupo D da Camada A, pela UI).
- `05_bloqueio_financeiro` — editor/operador bloqueados (T6 autenticado) e sem valores financeiros.
- `06_apontamento` — setup → produção → parada → retomar (equivale ao grupo G, pela UI).

## Calibração (1ª execução)
Os specs 03–06 usam seletores por texto/rótulo (`Ações`, `Configurações da OS`, `Apontamento`,
`Matérias-primas`, alerta "Sem permissão"/"gravação PARCIAL"). O SPA renderiza dinamicamente; na
1ª execução ajuste os seletores aos elementos reais e remova os `test.fixme`.
