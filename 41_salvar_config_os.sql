-- =====================================================================
-- 41_salvar_config_os.sql  (idempotente)  — FASE CONCORRENCIA (fix atomico)
-- Fecha a JANELA de concorrencia do "Salvar roteiro desta OS" (salvarConfigOS):
-- hoje o cliente faz checagem + delete/insert (ou updates) em CHAMADAS SEPARADAS,
-- deixando uma fresta entre ler as versoes e gravar. Esta RPC faz
-- CHECK-E-GRAVA em UMA transacao, com row locks, de forma ATOMICA.
--
-- O CALCULO continua no cliente (osrComputarRows / estimarEtapa) — fonte unica
-- da verdade; a RPC apenas PERSISTE as linhas ja computadas, validando o
-- optimistic locking contra o baseline lido ao abrir o popup. Em conflito,
-- levanta 'CONFLITO_VERSAO' (o cliente avisa e recarrega; nao sobrescreve).
--
-- Gate = posso_editar() (gestor+editor) — ESPELHA a policy atual de escrita de
-- ordem_operacoes ("operacoes: gestor materializa" = posso_editar()); NAO amplia
-- permissao. Depende do 40_ (lock_version). Preserva calculos, Realtime, A1/A2/A3.
-- =====================================================================

create or replace function public.salvar_config_os(
  p_ordem_id uuid,
  p_expected jsonb,   -- baseline lido ao abrir: [{"id":"<uuid>","lock_version":<int>}, ...]
  p_started  boolean,
  p_rows     jsonb    -- linhas computadas no cliente (osrComputarRows), c/ etapa_idx
) returns void
language plpgsql security definer set search_path = public as $fn$
declare
  n_now int; n_exp int; mism int;
begin
  if not public.posso_editar() then
    raise exception 'Sem permissao para configurar a OS.';
  end if;
  if p_ordem_id is null then raise exception 'ordem_id obrigatorio.'; end if;
  if not exists (select 1 from public.ordens where id = p_ordem_id) then
    raise exception 'OS inexistente.';
  end if;

  -- Trava a OS e suas operacoes para a transacao (fecha a janela de concorrencia).
  perform 1 from public.ordens where id = p_ordem_id for update;
  perform 1 from public.ordem_operacoes where ordem_id = p_ordem_id for update;

  -- Optimistic locking: o conjunto e as versoes atuais tem de bater com o baseline.
  select count(*) into n_now from public.ordem_operacoes where ordem_id = p_ordem_id;
  select count(*) into n_exp from jsonb_array_elements(coalesce(p_expected,'[]'::jsonb));
  if n_now <> n_exp then raise exception 'CONFLITO_VERSAO'; end if;
  select count(*) into mism
    from jsonb_array_elements(coalesce(p_expected,'[]'::jsonb)) e
    left join public.ordem_operacoes o
      on o.id = (e->>'id')::uuid and o.ordem_id = p_ordem_id
    where o.id is null or o.lock_version is distinct from (e->>'lock_version')::int;
  if mism > 0 then raise exception 'CONFLITO_VERSAO'; end if;

  if not p_started then
    -- OS nao iniciada: reconstroi o roteiro inteiro desta OS.
    delete from public.ordem_operacoes where ordem_id = p_ordem_id;
    insert into public.ordem_operacoes
      (ordem_id,etapa_idx,grupo,carreiras,repeticoes,acab_verniz,acab_laminacao,
       unidade_est,qtd_est,qtd_rodar_est,setup_est_min,prod_est_min,desp_setup_est,desp_prod_est,vel_est)
    select p_ordem_id,
      (r->>'etapa_idx')::int, (r->>'grupo')::text, coalesce((r->>'carreiras')::int,1), coalesce((r->>'repeticoes')::int,1),
      coalesce((r->>'acab_verniz')::boolean,false), coalesce((r->>'acab_laminacao')::boolean,false),
      (r->>'unidade_est')::text, (r->>'qtd_est')::numeric, (r->>'qtd_rodar_est')::numeric, (r->>'setup_est_min')::numeric,
      (r->>'prod_est_min')::numeric, (r->>'desp_setup_est')::numeric, (r->>'desp_prod_est')::numeric, (r->>'vel_est')::numeric
    from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) r;
  else
    -- OS iniciada: atualiza SO as etapas ainda 'aguardando' (mesmos campos do fluxo atual),
    -- casando por etapa_idx. Nao mexe nas etapas ja iniciadas/finalizadas.
    update public.ordem_operacoes o set
      carreiras      = (r->>'carreiras')::int,
      qtd_est        = (r->>'qtd_est')::numeric,
      qtd_rodar_est  = (r->>'qtd_rodar_est')::numeric,
      prod_est_min   = (r->>'prod_est_min')::numeric,
      desp_prod_est  = (r->>'desp_prod_est')::numeric,
      desp_setup_est = (r->>'desp_setup_est')::numeric,
      setup_est_min  = (r->>'setup_est_min')::numeric,
      vel_est        = (r->>'vel_est')::numeric,
      unidade_est    = (r->>'unidade_est')::text
    from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) r
    where o.ordem_id = p_ordem_id
      and o.etapa_idx = (r->>'etapa_idx')::int
      and o.status = 'aguardando';
  end if;

  -- `ordens` tem RLS de ESCRITA gestor-only (policy "ordens: gestor escreve" = sou_gestor()).
  -- Como esta RPC e SECURITY DEFINER, marcar roteiro_custom sem gate AMPLIARIA o editor
  -- sobre `ordens` (que a RLS nao permite) — e divergiria do comportamento atual (no caminho
  -- cliente o UPDATE de `ordens` por um editor casa 0 linhas por RLS). Mantem o split:
  -- so o GESTOR marca roteiro_custom; o editor atualiza apenas as operacoes (posso_editar).
  if public.sou_gestor() then
    update public.ordens set roteiro_custom = true where id = p_ordem_id;
  end if;
end $fn$;

revoke all     on function public.salvar_config_os(uuid,jsonb,boolean,jsonb) from public, anon;
grant  execute on function public.salvar_config_os(uuid,jsonb,boolean,jsonb) to authenticated;

-- =====================================================================
-- FIM 41_salvar_config_os.sql
-- =====================================================================
