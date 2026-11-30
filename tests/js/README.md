# Camada B — testes unitários dos cálculos (Node.js)

Testa as funções **reais** de cálculo do `app.html` (metragem/conversões, estimativa por
etapa/carreiras, setup/produção, custo, impostos/margem, arredondamentos e nulos), **sem
refatorar o `app.html`**.

## Como funciona
- `extract.mjs` lê o `../../app.html` e extrai o código-fonte EXATO das funções-alvo por nome
  (brace-matching, pulando strings/comentários). Nada no `app.html` é alterado.
- `load.mjs` avalia essas funções num contexto `node:vm` isolado, com os globais que elas leem
  (`IMPOSTO_TAXA`, `MATERIAS_PRIMAS`, `MAQUINAS_GRUPOS_DB`, …) definíveis por teste.
- `calculos.test.mjs` chama as funções com entradas fixas e compara com valores esperados
  **calculados à mão** a partir das fórmulas (oráculo independente da própria função).

Se o `app.html` mudar a assinatura/fórmula de uma função, o teste quebra (sinal de deriva) —
a extração garante que o teste use sempre o código atual, não uma cópia.

## Comando único
```
node --test "tests/js/*.test.mjs"
```
(Requer Node 18+; testado em Node 24. As aspas fazem o próprio Node expandir o glob, funcionando
igual em PowerShell e bash. Rodar a partir da raiz do projeto.)

## Funções cobertas
`fatorConvFicha`, `nAcabFicha`, `estimarEtapa` (fixo/por_cor/unidade/validação),
`custoEsts` (cascata "quanto rodar"), `apFmt`, `fmtMin`, `margemCalcNum`, `custoProduto` (integração).

## Limitação
`custoProduto` é testado em um cenário de integração (flexo, 1 etapa). Variações de acabamento
(verniz localizado/cold/hot, ribbon, tinta digital) e a geometria de clichê por acabamento ainda
não têm casos dedicados — próximos incrementos desta mesma suíte (mesmo harness).
