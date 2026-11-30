-- =====================================================================
-- 00_guard_ambiente.sql — GUARD de ambiente (incluído no topo de TODO teste)
-- Garante que a suíte NUNCA rode em produção. Dois sinais independentes:
--   1) o seed de homologação (TESTE-PA-*) PRECISA existir;
--   2) a URL/base NÃO pode ser a de produção.
-- Em produção o (1) é falso => aborta. Rode a suíte só na branch homolog
-- (jtbomdvnkilbsniatejs). Produção (bsfikgsrmrxdfzpptzia) é PROIBIDA p/ escrita.
-- =====================================================================
do $$
begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%') then
    raise exception 'GUARD: seed de homologacao (TESTE-PA-*) ausente — este NAO parece ser o ambiente de homolog. Abortado.';
  end if;
  -- Dupla trava: se por acaso existir um marcador de producao, aborta.
  if exists (select 1 from public.ordens where pedido < 900000 limit 1)
     and not exists (select 1 from public.ordens where pedido between 900001 and 900004) then
    raise exception 'GUARD: parece base de producao (OS reais sem o seed 900001-900004). Abortado.';
  end if;
  raise notice 'GUARD OK: ambiente de homologacao com seed presente.';
end $$;
