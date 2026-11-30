# Camada C — testes E2E (Playwright) — PROPOSTA

**Status: proposta de estrutura. NÃO implementada nesta etapa.**

## Objetivo
Validar os fluxos reais **autenticados** ponta-a-ponta contra a branch de homologação, incluindo o que
a Camada A não cobre por rodar fora do navegador: o **T6 autenticado** (editor/operador logados no app
real tentam gravar MP e são barrados) e a **gravação parcial** (UI mostra o alerta, sem falso sucesso).

## Ambiente
- Alvo: `homolog/` apontando para a branch `jtbomdvnkilbsniatejs` (config isolada, banner HOMOLOGAÇÃO).
- **Nunca** apontar para produção. Guard de URL no `homolog/config.js` já bloqueia o ref de produção.
- Usuários de teste `*.homolog@teste.local`; **senhas fora do repositório** (variáveis de ambiente /
  arquivo `.env.local` não versionado — adicionar ao `.gitignore`).

## Cenários (mínimos)
1. **Login** por papel (gestor/editor/operador/representante).
2. **Config da OS → definir MP** (gestor): grava e aparece no KPI por matéria-prima. (T1/T9 pela UI)
3. **Editor/operador** abrem Config da OS e **não** conseguem gravar MP → alerta "Sem permissão"/"parcial"
   (T6 autenticado — fecha a lacuna da Camada A).
4. **Gravação parcial** simulada: com `set_ordem_mp` indisponível (cenário controlado só na branch),
   a UI mostra o alerta de "gravação PARCIAL" e **não** reporta sucesso.
5. **Operador** não vê colunas/campos financeiros no painel/ficha (reforço visual do RLS).

## Ferramenta
- **Playwright** (`@playwright/test`), headless no CI. Fixtures via o seed SQL (Camada A) + login programático.
- Estrutura: `tests/e2e/` (specs), `playwright.config.ts`, `tests/e2e/fixtures/` (sessões por papel).

## Riscos / cuidados
- E2E é o mais frágil (seletores/tempo). Manter poucos cenários de alto valor (segurança/financeiro).
- Credenciais só por env; nunca commitar. Rodar exclusivamente contra a branch homolog.
- Não depende de refatorar o `app.html`.

## Entregáveis quando aprovada
`tests/e2e/` (config + specs + fixtures de login), npm script `test:e2e`, doc de execução e de credenciais.
