-- =====================================================================
-- 38b_v_ordem_materia_sidecar.sql  (idempotente)  — GO-LIVE (Fase A), NAO na A1
-- Aponta a view v_ordem_materia para a tabela financeira protegida.
--
-- APLICAR JUNTO com a publicacao do app.html que grava via RPC set_ordem_mp
-- (38c_) — leitura e escrita migram no mesmo momento, para nao haver janela
-- em que novos snapshots fiquem so em `ordens` e a view leia a sidecar vazia.
--
-- security_invoker=true: para operador/representante o LEFT JOIN na sidecar
-- (RLS posso_editar) nao retorna linha e o fallback materias_primas ja esta
-- fechado (A1) => mp_valor/icms/ipi/fornecedor = NULL; campos tecnicos seguem.
-- KPI "por materia-prima" (gestor) mantem os mesmos numeros (mesmas colunas).
-- =====================================================================

create or replace view public.v_ordem_materia with (security_invoker = true) as
select o.pedido, o.item, o.produto_codigo,
       coalesce(o.mp_largura_mm, pr.larg_substrato, mp.largura_mm) as largura_mm,
       coalesce(o.mp_id, pr.materia_prima_id)                      as materia_prima_id,
       coalesce(o.mp_nome, mp.nome)                                as mp_nome,
       coalesce(oc.mp_fornecedor, mp.fornecedor)                   as mp_fornecedor,
       coalesce(oc.mp_valor_m2,  mp.valor_m2)                      as mp_valor_m2,
       coalesce(oc.mp_icms_pct,  mp.icms_pct)                      as mp_icms_pct,
       coalesce(oc.mp_ipi_pct,   mp.ipi_pct)                       as mp_ipi_pct
from public.ordens o
left join public.ordens_mp_custo oc on oc.ordem_id  = o.id
left join public.produtos pr        on pr.codigo_pa = o.produto_codigo
left join public.materias_primas mp on mp.id = coalesce(o.mp_id, pr.materia_prima_id);

-- =====================================================================
-- FIM 38b_v_ordem_materia_sidecar.sql
-- =====================================================================
