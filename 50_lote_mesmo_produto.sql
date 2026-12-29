-- 50_lote_mesmo_produto.sql — CONSOLIDAÇÃO DE PRODUÇÃO: modo "MESMO PRODUTO"
-- Dois (ou mais) pedidos do MESMO produto rodados numa só corrida, 1 setup. Diferente do
-- "Rodar junto" por apropriação (produtos diferentes dividindo a teia em carreiras disjuntas):
-- aqui todos compartilham AS MESMAS carreiras (da ficha), soma-se a quantidade e divide-se a
-- saída por pedido. Rateio de KPI/custo é POR QUANTIDADE (não por carreiras); clichê/fixos 1×.
--
-- ADITIVO E IDEMPOTENTE. NÃO altera montar_lote/finalizar_lote/cancelar_lote/remover_item_lote
-- (o apontamento pela líder, 49_, serve aos dois modos sem mudança). Depende do 48_.
-- Rollback: 50_lote_mesmo_produto_rollback.sql

-- ============================================================ 1) COLUNA modo
alter table public.producao_lotes
  add column if not exists modo text not null default 'apropriacao';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'producao_lotes_modo_chk'
  ) then
    alter table public.producao_lotes
      add constraint producao_lotes_modo_chk
      check (modo in ('apropriacao','mesmo_produto'));
  end if;
end $$;

-- ============================================================ 2) RPC montar_lote_mesmo_produto
-- p_itens = jsonb array: [{"operacao_id":"uuid","qtd_est":1000}, ...]
-- Autorização idêntica à montar_lote (48_): gestor/editor sempre; operador só no grupo com a flag.
-- Validações: >=2 ops; todas no grupo p_grupo; status 'aguardando'; sem lote; MESMO produto_codigo.
-- Grava producao_lotes.modo='mesmo_produto', carreiras = p_carreiras (as carreiras da ficha) e
-- lote_itens.carreiras_item = p_carreiras p/ TODOS (compartilham as mesmas carreiras). Líder = maior qtd.
-- NÃO re-estima ops (igual à fase 1 por apropriação).
create or replace function public.montar_lote_mesmo_produto(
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
  v_qtd        numeric;
  v_n          integer := 0;
  v_lider      uuid := null;
  v_lider_qtd  numeric := -1;
  v_st         text;
  v_grp        text;
  v_lote_atual uuid;
  v_pa         text;
  v_pa0        text := null;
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
    -- fail-closed: grupo_na_minha_maquina() pode retornar NULL (sem máquinas) -> coalesce p/ false
    if not coalesce(public.grupo_na_minha_maquina(p_grupo) and v_opmonta, false) then
      raise exception 'Sem permissão para montar lote neste grupo';
    end if;
  end if;

  -- trava e valida cada op; exige o MESMO produto (produto_codigo da ordem)
  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_opid := (v_item->>'operacao_id')::uuid;
    v_qtd  := nullif(v_item->>'qtd_est','')::numeric;
    if v_opid is null then raise exception 'operacao_id ausente'; end if;

    select oo.status::text, oo.grupo, oo.lote_id, o.produto_codigo
      into v_st, v_grp, v_lote_atual, v_pa
      from public.ordem_operacoes oo
      join public.ordens o on o.id = oo.ordem_id
     where oo.id = v_opid for update of oo;
    if v_st is null then raise exception 'Operação % não encontrada', v_opid; end if;
    if v_grp <> p_grupo then raise exception 'Operação % não é do grupo %', v_opid, p_grupo; end if;
    if v_lote_atual is not null then raise exception 'Operação % já está em um lote', v_opid; end if;
    if v_st <> 'aguardando' then
      raise exception 'Operação % precisa estar aguardando (status: %)', v_opid, v_st;
    end if;
    -- rejeita produto ausente (sem ficha) e qtd inválida (null/<=0/NaN) antes de comparar/usar
    if v_pa is null then raise exception 'Operação % sem produto definido (sem ficha)', v_opid; end if;
    if v_qtd is null or v_qtd <= 0 or v_qtd = 'NaN'::numeric then
      raise exception 'Quantidade inválida para a operação %', v_opid;
    end if;
    -- 1ª iteração pelo contador (não pela nulidade de v_pa0)
    if v_n = 0 then v_pa0 := v_pa;
    elsif v_pa is distinct from v_pa0 then
      raise exception 'Todos os itens precisam ser do MESMO produto (% ≠ %)', v_pa, v_pa0;
    end if;

    v_n := v_n + 1;
    if v_qtd > v_lider_qtd then v_lider_qtd := v_qtd; v_lider := v_opid; end if;
  end loop;

  if v_n < 2 then raise exception 'Um lote precisa de pelo menos 2 itens'; end if;

  insert into public.producao_lotes(grupo, substrato_mp_id, largura_mm, passo_mm, carreiras, status, modo)
    values (p_grupo, p_substrato_mp_id, p_largura, p_passo, p_carreiras, 'aberto', 'mesmo_produto')
    returning id into v_lote;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_opid := (v_item->>'operacao_id')::uuid;
    v_qtd  := nullif(v_item->>'qtd_est','')::numeric;
    insert into public.lote_itens(lote_id, ordem_id, operacao_id, carreiras_item, qtd_est)
      select v_lote, oo.ordem_id, oo.id, p_carreiras, v_qtd
      from public.ordem_operacoes oo where oo.id = v_opid;
    update public.ordem_operacoes
      set lote_id = v_lote, lote_lider = (v_opid = v_lider)
      where id = v_opid;
  end loop;

  return v_lote;
end $function$;

revoke all on function public.montar_lote_mesmo_produto(text,bigint,numeric,numeric,integer,jsonb) from anon, public;
grant execute on function public.montar_lote_mesmo_produto(text,bigint,numeric,numeric,integer,jsonb) to authenticated;
