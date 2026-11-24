-- 37_pedidos_preco_margem.sql  (idempotente / reaplicavel)
-- MARGEM REAL fase 1 — a planilha de pedidos passa a trazer PRECO UNITARIO,
-- COMISSAO e EMISSAO. Guardamos em pedidos_abertos (camada-foto; refresca a cada upload).
--
-- NAO mexe na RPC critica `upload_pedidos_abertos` (que a producao pode ter divergente
-- do arquivo). Em vez disso, uma RPC ADITIVA preenche os 3 campos por pedido+item DEPOIS
-- do upload. Aditivo; nao toca producao/apontamento.

alter table public.pedidos_abertos
  add column if not exists preco_un     numeric,
  add column if not exists comissao_pct numeric,
  add column if not exists emissao      date;

-- Preenche preco/comissao/emissao nas linhas ja inseridas (por pedido+item).
create or replace function public.atualizar_pedidos_extra(linhas jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  if not public.sou_gestor() then
    raise exception 'Apenas o gestor pode subir planilhas.';
  end if;
  update public.pedidos_abertos p
     set preco_un     = x.preco_un,
         comissao_pct = x.comissao_pct,
         emissao      = x.emissao
    from jsonb_to_recordset(linhas) as x(
      pedido integer, item integer, preco_un numeric, comissao_pct numeric, emissao date
    )
   where p.pedido = x.pedido and p.item = x.item;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.atualizar_pedidos_extra(jsonb) from anon;
grant execute on function public.atualizar_pedidos_extra(jsonb) to authenticated;

-- =====================================================================
-- FIM DO 37_pedidos_preco_margem.sql
-- =====================================================================
