-- =====================================================================
-- D_rpc_set_ordem_mp.sql — Camada A / grupo D (RPC: INCLUIR/ALTERAR/REMOVER) — T1/T2/T3/T5
-- *** RODAR NO SQL EDITOR DA BRANCH HOMOLOG (como postgres) ***
-- Exercita o ciclo de snapshot via a RPC transacional set_ordem_mp, como GESTOR
-- (set role authenticated + JWT do gestor). Tudo dentro de begin/rollback:
-- a OS 900003 volta ao estado "sem MP" ao final (fixtures intactos).
-- A RPC é SECURITY DEFINER com gate sou_gestor(); EXECUTE só p/ authenticated.
-- =====================================================================

-- GUARD
do $$ begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%')
  then raise exception 'GUARD: seed de homologacao ausente — abortado'; end if;
end $$;

begin;
  select set_config('request.jwt.claims',
    json_build_object('sub',(select id::text from auth.users where email='gestor.homolog@teste.local'),
                      'role','authenticated')::text, true);
  set local role authenticated;

  do $$
  declare
    v_os   uuid := (select id from public.ordens where pedido=900003 and item=1);
    v_mpa  bigint := (select id from public.materias_primas where nome='HOMOLOG-MP-A');
    v_mpb  bigint := (select id from public.materias_primas where nome='HOMOLOG-MP-B');
    c int; v numeric; forn text;
  begin
    -- T1: incluir MP-A na 900003 (sem MP) -> 1 linha na sidecar, ordens espelhado
    perform public.set_ordem_mp(v_os, v_mpa,'HOMOLOG-MP-A',100, 1.00,18,5,'FORN-TESTE-X');
    select count(*) into c from public.ordens_mp_custo where ordem_id=v_os;
    if c<>1 then raise exception 'FAIL T1: sidecar tem % linhas (esperado 1) apos incluir', c; end if;
    if (select mp_valor_m2 from public.ordens where id=v_os) is distinct from 1.00
      then raise exception 'FAIL T1: ordens.mp_valor_m2 nao espelhou 1,00'; end if;
    raise notice 'PASS T1: inclusao gravou sidecar(1) + ordens espelhado (1,00)';

    -- T2: alterar para MP-B -> upsert (NAO duplica), valor 2,00, fornecedor NULL
    perform public.set_ordem_mp(v_os, v_mpb,'HOMOLOG-MP-B',200, 2.00,12,0,null);
    select count(*) , max(mp_valor_m2), max(mp_fornecedor) into c, v, forn
      from public.ordens_mp_custo where ordem_id=v_os;
    if c<>1 then raise exception 'FAIL T2: sidecar duplicou (% linhas)', c; end if;
    if v is distinct from 2.00 then raise exception 'FAIL T2: valor nao atualizou p/ 2,00 (%).', v; end if;
    if forn is not null then raise exception 'FAIL T2: fornecedor deveria ser NULL (%).', forn; end if;
    raise notice 'PASS T2: alteracao fez upsert (1 linha, 2,00, fornecedor NULL)';

    -- T3: remover MP (todos financeiros NULL) -> deleta da sidecar e limpa ordens
    perform public.set_ordem_mp(v_os, null,null,null, null,null,null,null);
    select count(*) into c from public.ordens_mp_custo where ordem_id=v_os;
    if c<>0 then raise exception 'FAIL T3: sidecar nao esvaziou (% linhas)', c; end if;
    if (select mp_valor_m2 from public.ordens where id=v_os) is not null
      then raise exception 'FAIL T3: ordens.mp_valor_m2 nao foi limpo'; end if;
    raise notice 'PASS T3: remocao apagou sidecar e limpou ordens';

    -- T5: idempotencia/congelamento — reaplicar MP-A na 900004 (ja congelada) mantem 1,00 e 1 linha
    perform public.set_ordem_mp((select id from public.ordens where pedido=900004 and item=1),
                                v_mpa,'HOMOLOG-MP-A',100, 1.00,18,5,'FORN-TESTE-X');
    select count(*), max(oc.mp_valor_m2) into c, v
      from public.ordens_mp_custo oc join public.ordens o on o.id=oc.ordem_id where o.pedido=900004;
    if c<>1 or v is distinct from 1.00 then raise exception 'FAIL T5: 900004 nao manteve 1 linha/1,00 (c=%, v=%)', c, v; end if;
    raise notice 'PASS T5: reaplicacao em 900004 manteve 1 linha e valor 1,00 (upsert idempotente)';
  end $$;
rollback;  -- desfaz T1/T2/T3/T5: 900003 volta a "sem MP", 900004 intacta
