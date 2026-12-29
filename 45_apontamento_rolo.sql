-- 45_apontamento_rolo.sql — Apontamento de PRODUÇÃO em ROLOS (troqueladoras)
-- =====================================================================================
-- Objetivo: permitir que o operador aponte a PRODUÇÃO de um grupo (ex.: TROQUELADORAS)
-- em ROLOS, em vez de metros. O sistema CONTINUA gravando metros lineares (unidade_est
-- das ops do grupo = 'm'); a conversão rolos -> metros é feita 100% no frontend ANTES de
-- inserir o apontamento. Logo, esta migration é apenas DOIS campos aditivos:
--
--   (1) produtos.etiquetas_por_rolo  — quantas etiquetas cabem em 1 rolo (por carreira).
--       Fixo por produto; independe da UM da ficha (pode estar em MI e o rolo ter 500).
--   (2) maquinas_grupos.aponta_rolo  — liga o apontamento de produção em rolo no grupo
--       (ex.: TROQUELADORAS). O SETUP continua em metros.
--
-- NÃO altera: nenhuma RLS, função, trigger, view, cálculo ou unidade existente. A
-- produção/painel/KPIs/desperdício seguem lendo METROS. Totalmente aditivo e idempotente.
--
-- Fórmula de apropriação aplicada no app (mesma relação que o sistema já usa):
--   etiquetas = rolos * etiquetas_por_rolo + etiquetas_do_rolo_parcial
--   metros    = (etiquetas / carreiras) * passo / 1000     (passo = alt + gap)
-- =====================================================================================

alter table public.produtos
  add column if not exists etiquetas_por_rolo integer;

alter table public.maquinas_grupos
  add column if not exists aponta_rolo boolean not null default false;

comment on column public.produtos.etiquetas_por_rolo is
  'Etiquetas por rolo (por carreira), p/ apontamento de produção em rolos. NULL/0 = aponta em metros.';
comment on column public.maquinas_grupos.aponta_rolo is
  'true = operador aponta a PRODUÇÃO deste grupo em rolos (setup segue em metros). Conversão rolo->metros é no app.';

-- RLS/grants: nenhuma mudança. produtos e maquinas_grupos já têm:
--   - SELECT para authenticated;
--   - escrita por gestor/editor (posso_editar()).
-- Os dois campos herdam essas policies automaticamente.
