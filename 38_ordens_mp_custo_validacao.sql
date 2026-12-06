-- =====================================================================
-- 38_ordens_mp_custo_validacao.sql  — SOMENTE LEITURA (SELECT)
-- Verificacoes de integridade da migracao de dados. Nao altera nada.
-- Rodar apos 38_..._copia.sql (e de novo na reconciliacao final).
-- =====================================================================

-- (a) Contagem: origem (OS com algum financeiro) x destino. Devem ser IGUAIS.
select
  (select count(*) from public.ordens
     where mp_valor_m2 is not null or mp_icms_pct is not null
        or mp_ipi_pct is not null or mp_fornecedor is not null) as origem_com_financeiro,
  (select count(*) from public.ordens_mp_custo)                 as destino_total;

-- (b) Divergencias campo a campo (is distinct from trata NULL). Deve retornar 0 linhas.
select o.id, o.pedido, o.item
from public.ordens o
join public.ordens_mp_custo c on c.ordem_id = o.id
where o.mp_valor_m2   is distinct from c.mp_valor_m2
   or o.mp_icms_pct   is distinct from c.mp_icms_pct
   or o.mp_ipi_pct    is distinct from c.mp_ipi_pct
   or o.mp_fornecedor is distinct from c.mp_fornecedor;

-- (c) OS com financeiro na origem SEM registro no destino. Deve ser 0.
select count(*) as faltantes
from public.ordens o
where (o.mp_valor_m2 is not null or o.mp_icms_pct is not null
       or o.mp_ipi_pct is not null or o.mp_fornecedor is not null)
  and not exists (select 1 from public.ordens_mp_custo c where c.ordem_id = o.id);

-- (d) Registros no destino SEM OS correspondente (orfaos). Deve ser 0.
--     (A FK ja impede; este SELECT e so conferencia dupla.)
select count(*) as orfaos
from public.ordens_mp_custo c
where not exists (select 1 from public.ordens o where o.id = c.ordem_id);

-- (e) Resumo de nulos por campo no destino (conferencia de forma).
select
  count(*)                                   as linhas,
  count(mp_valor_m2)                         as com_valor_m2,
  count(mp_icms_pct)                         as com_icms,
  count(mp_ipi_pct)                          as com_ipi,
  count(mp_fornecedor)                       as com_fornecedor
from public.ordens_mp_custo;

-- =====================================================================
-- FIM 38_ordens_mp_custo_validacao.sql
-- =====================================================================
