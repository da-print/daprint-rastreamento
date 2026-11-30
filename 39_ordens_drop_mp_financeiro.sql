-- =====================================================================
-- 39_ordens_drop_mp_financeiro.sql  (idempotente)  — FASE A3 (objetivo 2)
-- Elimina a EXPOSICAO FINANCEIRA de `ordens`: remove as 4 colunas antigas
--   mp_valor_m2, mp_icms_pct, mp_ipi_pct, mp_fornecedor
-- (legiveis hoje pelo operador nas OS da maquina dele). Os dados ja vivem,
-- fieis, na sidecar protegida `ordens_mp_custo` (A1/A2, EM PRODUCAO).
--
-- PRE-REQUISITOS (A1/A2, ja em producao):
--   * `ordens_mp_custo` existe e e a fonte financeira (38_).
--   * `v_ordem_materia` LE a sidecar (38b_) — confirmado: nao referencia
--     o.mp_valor_m2/icms/ipi/fornecedor, so oc.* e o.mp_id/nome/largura.
--   * `set_ordem_mp` grava sidecar + espelha ordens.mp_* (38c_) — este
--     espelho e REMOVIDO aqui (passo 2).
--
-- CAMPOS TECNICOS (mp_id, mp_nome, mp_largura_mm) PERMANECEM em `ordens`.
-- Nao altera calculos, apontamentos, fichas nem a importacao de ordens.
--
-- *** APLICAR SO COM AUTORIZACAO ESPECIFICA. NUNCA EM PRODUCAO SEM OS 5
--     CRITERIOS OBJETIVOS CONFIRMADOS (ver CLAUDE.md §20). ***
-- Rodar primeiro em HOMOLOG e validar com 39_validacao.sql.
-- =====================================================================

do $$
declare
  v_sem_sidecar int;
  v_dropou      boolean := false;
begin
  -- --- TRAVA DE INTEGRIDADE (protecao de dados) --------------------------------
  -- So faz sentido dropar se TODA OS com financeiro em `ordens` tiver espelho na
  -- sidecar. Se existir QUALQUER OS com dado so em `ordens`, ABORTA sem dropar
  -- (o dado seria perdido). Idempotente: se as colunas ja nao existem, nada a fazer.
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='ordens'
      and column_name in ('mp_valor_m2','mp_icms_pct','mp_ipi_pct','mp_fornecedor')
  ) then
    select count(*) into v_sem_sidecar
    from public.ordens o
    where (o.mp_valor_m2 is not null or o.mp_icms_pct is not null
        or o.mp_ipi_pct is not null or o.mp_fornecedor is not null)
      and not exists (select 1 from public.ordens_mp_custo c where c.ordem_id = o.id);

    if v_sem_sidecar > 0 then
      raise exception
        'ABORTADO: % OS tem financeiro em ordens SEM linha na sidecar. Rode o repovoamento da sidecar antes do drop.',
        v_sem_sidecar;
    end if;
    v_dropou := true;
  end if;

  -- --- PASSO 1: RPC sem o espelho em ordens.mp_* -------------------------------
  -- Mantem assinatura, gate sou_gestor(), campos TECNICOS em ordens e a sidecar.
  -- Remove APENAS as 4 atribuicoes financeiras em `ordens` (que seriam invalidas
  -- apos o drop). Frontend inalterado: continua passando os 4 parametros, que
  -- agora so alimentam a sidecar.
  create or replace function public.set_ordem_mp(
    p_ordem_id      uuid,
    p_mp_id         bigint,
    p_mp_nome       text,
    p_mp_largura    numeric,
    p_mp_valor_m2   numeric,
    p_mp_icms_pct   numeric,
    p_mp_ipi_pct    numeric,
    p_mp_fornecedor text
  ) returns void
  language plpgsql security definer set search_path = public as $fn$
  begin
    if not public.sou_gestor() then
      raise exception 'Sem permissao para definir a materia-prima da OS.';
    end if;
    if p_ordem_id is null then
      raise exception 'ordem_id obrigatorio.';
    end if;
    if not exists (select 1 from public.ordens where id = p_ordem_id) then
      raise exception 'OS inexistente.';
    end if;

    -- Tecnicos em `ordens` (sem mais financeiro aqui).
    update public.ordens set
      mp_id         = p_mp_id,
      mp_nome       = p_mp_nome,
      mp_largura_mm = p_mp_largura,
      atualizado_em = now()
    where id = p_ordem_id;

    -- Financeiros SO na sidecar.
    if p_mp_valor_m2 is null and p_mp_icms_pct is null
       and p_mp_ipi_pct is null and p_mp_fornecedor is null then
      delete from public.ordens_mp_custo where ordem_id = p_ordem_id;
    else
      insert into public.ordens_mp_custo
        (ordem_id, mp_valor_m2, mp_icms_pct, mp_ipi_pct, mp_fornecedor, atualizado_em)
      values (p_ordem_id, p_mp_valor_m2, p_mp_icms_pct, p_mp_ipi_pct, p_mp_fornecedor, now())
      on conflict (ordem_id) do update set
        mp_valor_m2   = excluded.mp_valor_m2,
        mp_icms_pct   = excluded.mp_icms_pct,
        mp_ipi_pct    = excluded.mp_ipi_pct,
        mp_fornecedor = excluded.mp_fornecedor,
        atualizado_em = now();
    end if;
  end $fn$;

  -- Preserva o contrato de EXECUTE (status quo).
  revoke all     on function public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text) from public, anon;
  grant  execute on function public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text) to authenticated;

  -- --- PASSO 2: DROP das 4 colunas financeiras de `ordens` ---------------------
  if v_dropou then
    alter table public.ordens
      drop column if exists mp_valor_m2,
      drop column if exists mp_icms_pct,
      drop column if exists mp_ipi_pct,
      drop column if exists mp_fornecedor;
    raise notice '39_: 4 colunas financeiras removidas de ordens; RPC sem espelho.';
  else
    raise notice '39_: colunas ja ausentes; so a RPC foi realinhada (idempotente).';
  end if;
end $$;

-- =====================================================================
-- FIM 39_ordens_drop_mp_financeiro.sql
-- =====================================================================
