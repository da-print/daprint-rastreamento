-- 48_producao_lotes.sql
-- CONSOLIDAÇÃO DE PRODUÇÃO — FASE 1 (modelo + montagem, SEM apontamento).
-- Permite agrupar itens (OS diferentes) que rodam fisicamente juntos numa só teia, POR FASE:
-- mesma matéria-prima (substrato), mesma largura e mesmo passo (alt+gap). A consolidação vale
-- para UMA etapa; ao finalizar a etapa (fase 2), os itens voltam a ser individuais.
--
-- Ver desenho: CONSOLIDACAO-PRODUCAO-DESENHO.md (decisões 7.1–7.7 travadas).
--
-- ADITIVO E IDEMPOTENTE. NÃO altera produção/apontamento/KPI/custo legados:
--   * ordem_operacoes.lote_id IS NULL  ==  fluxo de hoje, intocado.
--   * esta fase NÃO re-estima ops nem aponta; só grava o agrupamento (fase 2 conduz o apontamento).
-- Escrita direta nas tabelas novas = gestor/editor (posso_editar). A montagem pelo OPERADOR do
-- digital passa pela RPC montar_lote (SECURITY DEFINER), que faz a própria autorização.
-- Rollback: 48_producao_lotes_rollback.sql

-- ============================================================ 1) TABELAS
create table if not exists public.producao_lotes (
  id              uuid primary key default gen_random_uuid(),
  grupo           text not null,                 -- grupo/etapa consolidada (ex.: DIGITAL, FLEXO)
  descricao       text,
  substrato_mp_id bigint,                         -- MP (substrato) comum aos itens (trava de compatibilidade)
  largura_mm      numeric,                        -- largura da teia
  passo_mm        numeric,                        -- passo comum (alt+gap) — todos os itens iguais
  carreiras       integer not null,               -- N carreiras da teia
  status          text not null default 'aberto', -- aberto | em_producao | finalizado | cancelado
  criado_por      uuid default auth.uid(),
  criado_em       timestamptz not null default now(),
  constraint producao_lotes_status_chk
    check (status in ('aberto','em_producao','finalizado','cancelado')),
  constraint producao_lotes_carreiras_chk check (carreiras >= 1)
);

create table if not exists public.lote_itens (
  lote_id        uuid not null references public.producao_lotes(id) on delete cascade,
  ordem_id       uuid not null references public.ordens(id),
  operacao_id    uuid not null references public.ordem_operacoes(id),
  carreiras_item integer not null,                -- quantas carreiras este item ocupa (Σ = producao_lotes.carreiras)
  qtd_est        numeric,                          -- etiquetas apropriadas ao item (preview da fase 1)
  primary key (lote_id, operacao_id),
  constraint lote_itens_carreiras_chk check (carreiras_item >= 1)
);
create index if not exists lote_itens_ordem_idx     on public.lote_itens(ordem_id);
create index if not exists lote_itens_operacao_idx  on public.lote_itens(operacao_id);

-- ============================================================ 2) COLUNAS EM ordem_operacoes
alter table public.ordem_operacoes add column if not exists lote_id    uuid;
alter table public.ordem_operacoes add column if not exists lote_lider boolean not null default false;

-- FK ordem_operacoes.lote_id -> producao_lotes(id) ON DELETE SET NULL (idempotente)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'ordem_operacoes_lote_id_fkey'
  ) then
    alter table public.ordem_operacoes
      add constraint ordem_operacoes_lote_id_fkey
      foreign key (lote_id) references public.producao_lotes(id) on delete set null;
  end if;
end $$;
create index if not exists ordem_operacoes_lote_idx on public.ordem_operacoes(lote_id);

-- ============================================================ 3) FLAG: operador pode montar lote
-- Permite que o OPERADOR do grupo monte lote (Rodar junto). Gestor/editor montam em qualquer grupo.
-- Começa DESLIGADA em todos os grupos; o gestor liga onde quiser pelo toggle na aba Máquinas
-- ("Operador pode montar lote"). Sem seed automático.
alter table public.maquinas_grupos
  add column if not exists operador_monta_lote boolean not null default false;

-- ============================================================ 4) RLS
alter table public.producao_lotes enable row level security;
alter table public.lote_itens    enable row level security;

-- SELECT: quem já enxerga a OS membro (gestor/editor/visualizador via ve_tudo; operador pelas suas ordens)
drop policy if exists pl_select on public.producao_lotes;
create policy pl_select on public.producao_lotes for select to authenticated
using (
  public.ve_tudo()
  or id in (
    select li.lote_id from public.lote_itens li
    where li.ordem_id in (select public.minhas_ordens_ids())
  )
);

drop policy if exists li_select on public.lote_itens;
create policy li_select on public.lote_itens for select to authenticated
using (
  public.ve_tudo()
  or ordem_id in (select public.minhas_ordens_ids())
);

-- ESCRITA DIRETA: só gestor/editor. O operador do digital monta via RPC montar_lote (DEFINER).
drop policy if exists pl_write on public.producao_lotes;
create policy pl_write on public.producao_lotes for all to authenticated
using (public.posso_editar()) with check (public.posso_editar());

drop policy if exists li_write on public.lote_itens;
create policy li_write on public.lote_itens for all to authenticated
using (public.posso_editar()) with check (public.posso_editar());

-- ============================================================ 5) RPC montar_lote (SECURITY DEFINER)
-- p_itens = jsonb array: [{"operacao_id":"uuid","carreiras_item":1,"qtd_est":1000}, ...]
-- Autorização: gestor/editor sempre; operador só se grupo_na_minha_maquina(grupo) E o grupo tem operador_monta_lote.
-- Validações: >=2 ops; todas no grupo p_grupo; status 'aguardando'; sem lote; Σ carreiras_item = p_carreiras.
-- NÃO re-estima ops (fase 1): só grava o agrupamento e marca lote_id/lote_lider.
create or replace function public.montar_lote(
  p_grupo           text,
  p_substrato_mp_id bigint,
  p_largura         numeric,
  p_passo           numeric,
  p_carreiras       integer,
  p_itens           jsonb
) returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_lote       uuid;
  v_pode       boolean := public.posso_editar();
  v_opmonta    boolean := false;
  v_item       jsonb;
  v_opid       uuid;
  v_carr       integer;
  v_qtd        numeric;
  v_soma_carr  integer := 0;
  v_n          integer := 0;
  v_lider      uuid := null;
  v_lider_qtd  numeric := -1;
  v_st         text;
  v_grp        text;
  v_lote_atual uuid;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then
    raise exception 'Lista de itens inválida';
  end if;
  if coalesce(p_carreiras,0) < 1 then
    raise exception 'Nº de carreiras inválido';
  end if;

  -- autorização: gestor/editor, ou operador na máquina do grupo com a flag ligada
  if not v_pode then
    select coalesce(bool_or(operador_monta_lote),false) into v_opmonta
      from public.maquinas_grupos where nome = p_grupo;
    if not (public.grupo_na_minha_maquina(p_grupo) and v_opmonta) then
      raise exception 'Sem permissão para montar lote neste grupo';
    end if;
  end if;

  -- trava e valida cada op (bloqueia linhas p/ não correr com outra edição)
  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_opid := (v_item->>'operacao_id')::uuid;
    v_carr := coalesce((v_item->>'carreiras_item')::int, 0);
    v_qtd  := nullif(v_item->>'qtd_est','')::numeric;
    if v_opid is null then raise exception 'operacao_id ausente'; end if;
    if v_carr < 1 then raise exception 'carreiras_item inválido na operação %', v_opid; end if;

    select status::text, grupo, lote_id into v_st, v_grp, v_lote_atual
      from public.ordem_operacoes where id = v_opid for update;
    if v_st is null then raise exception 'Operação % não encontrada', v_opid; end if;
    if v_grp <> p_grupo then raise exception 'Operação % não é do grupo %', v_opid, p_grupo; end if;
    if v_lote_atual is not null then raise exception 'Operação % já está em um lote', v_opid; end if;
    if v_st <> 'aguardando' then
      raise exception 'Operação % precisa estar aguardando (status: %)', v_opid, v_st;
    end if;

    v_n := v_n + 1;
    v_soma_carr := v_soma_carr + v_carr;
    if coalesce(v_qtd,0) > v_lider_qtd then v_lider_qtd := coalesce(v_qtd,0); v_lider := v_opid; end if;
  end loop;

  if v_n < 2 then raise exception 'Um lote precisa de pelo menos 2 itens'; end if;
  if v_soma_carr <> p_carreiras then
    raise exception 'A soma das carreiras dos itens (%) difere do total da teia (%)', v_soma_carr, p_carreiras;
  end if;

  insert into public.producao_lotes(grupo, substrato_mp_id, largura_mm, passo_mm, carreiras, status)
    values (p_grupo, p_substrato_mp_id, p_largura, p_passo, p_carreiras, 'aberto')
    returning id into v_lote;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_opid := (v_item->>'operacao_id')::uuid;
    v_carr := (v_item->>'carreiras_item')::int;
    v_qtd  := nullif(v_item->>'qtd_est','')::numeric;
    insert into public.lote_itens(lote_id, ordem_id, operacao_id, carreiras_item, qtd_est)
      select v_lote, oo.ordem_id, oo.id, v_carr, v_qtd
      from public.ordem_operacoes oo where oo.id = v_opid;
    update public.ordem_operacoes
      set lote_id = v_lote, lote_lider = (v_opid = v_lider)
      where id = v_opid;
  end loop;

  return v_lote;
end $function$;

revoke all on function public.montar_lote(text,bigint,numeric,numeric,integer,jsonb) from anon, public;
grant execute on function public.montar_lote(text,bigint,numeric,numeric,integer,jsonb) to authenticated;

-- ============================================================ 6) RPC cancelar_lote / remover_item_lote
-- Decisão 7.7: antes de iniciar (status 'aberto') quem montou cancela/remove; depois de iniciado só gestor.
create or replace function public.cancelar_lote(p_lote uuid) returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_grp text; v_status text; v_pode boolean := public.posso_editar(); v_opmonta boolean := false;
begin
  select grupo, status into v_grp, v_status from public.producao_lotes where id = p_lote for update;
  if v_grp is null then raise exception 'Lote não encontrado'; end if;

  if not v_pode then
    select coalesce(bool_or(operador_monta_lote),false) into v_opmonta
      from public.maquinas_grupos where nome = v_grp;
    if not (public.grupo_na_minha_maquina(v_grp) and v_opmonta) then
      raise exception 'Sem permissão';
    end if;
    -- "depois de iniciado só gestor": o estado REAL das ops manda (o lote.status pode seguir
    -- 'aberto' até a fase 2). Trava as ops e bloqueia se alguma já saiu de 'aguardando'.
    perform 1 from public.ordem_operacoes where lote_id = p_lote for update;
    if exists (select 1 from public.ordem_operacoes where lote_id = p_lote and status <> 'aguardando') then
      raise exception 'Lote já iniciado: só o gestor pode desfazer';
    end if;
  end if;

  update public.ordem_operacoes set lote_id = null, lote_lider = false where lote_id = p_lote;
  update public.producao_lotes set status = 'cancelado' where id = p_lote;
end $function$;
revoke all on function public.cancelar_lote(uuid) from anon, public;
grant execute on function public.cancelar_lote(uuid) to authenticated;

create or replace function public.remover_item_lote(p_lote uuid, p_operacao uuid) returns void
language plpgsql security definer set search_path to 'public'
as $function$
declare v_grp text; v_status text; v_pode boolean := public.posso_editar(); v_opmonta boolean := false; v_restam int;
begin
  select grupo, status into v_grp, v_status from public.producao_lotes where id = p_lote for update;
  if v_grp is null then raise exception 'Lote não encontrado'; end if;

  if not v_pode then
    select coalesce(bool_or(operador_monta_lote),false) into v_opmonta
      from public.maquinas_grupos where nome = v_grp;
    if not (public.grupo_na_minha_maquina(v_grp) and v_opmonta) then raise exception 'Sem permissão'; end if;
    -- estado REAL das ops manda (não o lote.status). Trava e bloqueia se alguma op já iniciou.
    perform 1 from public.ordem_operacoes where lote_id = p_lote for update;
    if exists (select 1 from public.ordem_operacoes where lote_id = p_lote and status <> 'aguardando') then
      raise exception 'Lote já iniciado: só o gestor pode editar';
    end if;
  end if;

  delete from public.lote_itens where lote_id = p_lote and operacao_id = p_operacao;
  update public.ordem_operacoes set lote_id = null, lote_lider = false where id = p_operacao and lote_id = p_lote;

  -- lote com menos de 2 itens não faz sentido: cancela o resto
  select count(*) into v_restam from public.lote_itens where lote_id = p_lote;
  if v_restam < 2 then
    update public.ordem_operacoes set lote_id = null, lote_lider = false where lote_id = p_lote;
    update public.producao_lotes set status = 'cancelado' where id = p_lote;
  end if;
end $function$;
revoke all on function public.remover_item_lote(uuid,uuid) from anon, public;
grant execute on function public.remover_item_lote(uuid,uuid) to authenticated;
