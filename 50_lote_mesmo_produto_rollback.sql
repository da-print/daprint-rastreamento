-- 50_lote_mesmo_produto_rollback.sql — reverte o 50_.
-- Só executar sem lotes 'mesmo_produto' ativos (a coluna modo seria perdida). A trava abaixo
-- ABORTA se existir algum lote modo='mesmo_produto' não cancelado. Não dropa dados de lote.

do $$
begin
  if exists (
    select 1 from public.producao_lotes
    where modo = 'mesmo_produto' and status <> 'cancelado'
  ) then
    raise exception 'Existem lotes modo=mesmo_produto ativos; cancele-os antes do rollback.';
  end if;
end $$;

drop function if exists public.montar_lote_mesmo_produto(text,bigint,numeric,numeric,integer,jsonb);

alter table public.producao_lotes drop constraint if exists producao_lotes_modo_chk;
alter table public.producao_lotes drop column if exists modo;
