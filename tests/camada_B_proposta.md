# Camada B — testes unitários JS (cálculos e conversões) — PROPOSTA

**Status: proposta de estrutura. NÃO implementada nesta etapa. NÃO refatorar `app.html` agora.**

## Objetivo
Cobrir as funções **puras** de cálculo do PCP, onde erros são silenciosos e caros: estimativa/cascata,
custo, margem, conversões e formatação. Hoje elas vivem no `app.html` (escopo global, monólito), o que
impede importá-las direto.

## Alvos (funções puras já existentes no `app.html`)
- `estimarEtapa` / cascata (`qtd_rodar_est`, `prod_est_min`) — invariante do desperdício.
- `custoProduto` (motor de custo) e `custoEsts` (cascata de custo).
- `margemCalcNum` (receita, "após custo" por dentro, "no final" sobre a receita, sem nota, IPI fora).
- Conversões: `fatorConv` / `fatorConvFicha`, `fmtMin` ("min" / "1h10"), `clicheGeo`.

## Estratégia (sem refatorar o `app.html`)
Extrair as funções por **cópia controlada** para um módulo testável, sem alterar o `app.html`:
1. `tests/js/extracted/` — cópias das funções puras alvo, como ES modules (`calculos.js`), **geradas**
   a partir do `app.html` por um script de extração (`tests/js/extract.mjs`) que lê os blocos marcados.
   Alternativa menor: marcar no `app.html` um bloco `// <calc-exports>` e exportá-lo condicionalmente
   (`if (typeof module!=='undefined') module.exports={...}`) — **mudança mínima e opcional**, a decidir.
2. Runner: **Vitest** ou **node:test** (sem dependências pesadas). Casos de teste com números fixos do
   seed (ex.: 1.000 etiquetas, passo, carreiras) e **valores esperados** conferidos contra o SQL/ERP.
3. Oráculo: reutilizar os números já validados nos KPIs e no Relatório de Custos do ERP do usuário.

## Riscos / cuidados
- **Deriva de cópia:** se as funções mudarem no `app.html` e não na cópia, o teste vira ilusão. Mitigar
  com o script de extração (fonte única) + checagem de hash do trecho no CI.
- Não mover lógica para o backend nesta fase; só espelhar para teste.

## Entregáveis quando aprovada
`tests/js/` (runner + specs), script de extração, npm script `test:unit`, e doc de cobertura.
