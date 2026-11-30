-- =====================================================================
-- 38r_rollback_view_A2.sql  — CAMINHO 1 (rollback controlado da view A2)
-- Objetivo: restaurar a compatibilidade entre o FRONTEND atual em producao
-- (que grava ordens.mp_* direto) e a view v_ordem_materia, que o 38b_ havia
-- apontado para a sidecar ordens_mp_custo.
--
-- Esta é a view ANTERIOR à A2 (identica ao BLOCO 1.2 do 38_..._rollback.sql,
-- ja preparado e validado): le os 4 campos financeiros de ordens.mp_* de novo.
--
-- PRESERVA (NAO toca):
--   * tabela ordens_mp_custo e os 319 snapshots  (NAO dropar)
--   * RPC set_ordem_mp                            (NAO dropar)
--   * RLS e privilegios existentes
--   * colunas de ordens (mp_valor_m2/icms/ipi/fornecedor permanecem)
-- Reversivel: para voltar a ler a sidecar, reaplicar o 38b_.
--
-- Como a divergencia ordens<->sidecar e 0 (verificado), a saida da view fica
-- byte-identica a atual. Mesmas 10 colunas, mesma ordem, security_invoker=true.
-- =====================================================================

-- PASSO 1 (LEITURA) — pre-check: ordens ainda tem as 4 colunas? Esperado: 4 linhas.
-- Se retornar 0, PARE e NAO rode o passo 2 (as colunas foram removidas).
select column_name
from information_schema.columns
where table_schema='public' and table_name='ordens'
  and column_name in ('mp_valor_m2','mp_icms_pct','mp_ipi_pct','mp_fornecedor')
order by column_name;

-- PASSO 2 (DDL) — restaurar a view para ler ordens.mp_* (sem join na sidecar).
create or replace view public.v_ordem_materia with (security_invoker = true) as
select o.pedido, o.item, o.produto_codigo,
       coalesce(o.mp_largura_mm, pr.larg_substrato, mp.largura_mm) as largura_mm,
       coalesce(o.mp_id, pr.materia_prima_id)                      as materia_prima_id,
       coalesce(o.mp_nome, mp.nome)                                as mp_nome,
       coalesce(o.mp_fornecedor, mp.fornecedor)                    as mp_fornecedor,
       coalesce(o.mp_valor_m2,  mp.valor_m2)                       as mp_valor_m2,
       coalesce(o.mp_icms_pct,  mp.icms_pct)                       as mp_icms_pct,
       coalesce(o.mp_ipi_pct,   mp.ipi_pct)                        as mp_ipi_pct
from public.ordens o
left join public.produtos pr        on pr.codigo_pa = o.produto_codigo
left join public.materias_primas mp on mp.id = coalesce(o.mp_id, pr.materia_prima_id);

-- =====================================================================
-- FIM 38r_rollback_view_A2.sql
-- Nenhum DROP. Nada destrutivo. So a definicao da view muda.
-- =====================================================================
