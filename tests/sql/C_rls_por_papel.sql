-- =====================================================================
-- C_rls_por_papel.sql — Camada A / grupo C (RLS POR PAPEL) — T7
-- *** RODAR NO SQL EDITOR DA BRANCH HOMOLOG (como postgres) ***
-- NÃO roda pelo conector read-only: ele tem rolbypassrls=true e NÃO pode
-- `set role authenticated` (permission denied). A ÚNICA forma legítima de
-- testar RLS é dropar para o papel `authenticated` (bypassrls=false) e simular
-- o JWT do usuário — sem virar admin para "fingir" operador.
-- Cada teste é transacional (begin/rollback): não altera dados.
-- Resultado: RAISE NOTICE 'PASS …' ou RAISE EXCEPTION 'FAIL …'.
-- =====================================================================

-- GUARD
do $$ begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%')
  then raise exception 'GUARD: seed de homologacao ausente — abortado'; end if;
end $$;

-- ---- C1/C2: OPERADOR (visualizador_maquina) NÃO vê sidecar nem financeiro ----
begin;
  select set_config('request.jwt.claims',
    json_build_object('sub',(select id::text from auth.users where email='operador.homolog@teste.local'),
                      'role','authenticated')::text, true);
  set local role authenticated;
  do $$
  begin
    if (select count(*) from public.ordens_mp_custo) <> 0 then
      raise exception 'FAIL C1: operador viu % linha(s) na sidecar (esperado 0)', (select count(*) from public.ordens_mp_custo);
    end if;
    if (select mp_valor_m2 from public.v_ordem_materia where pedido=900001 and item=1) is not null then
      raise exception 'FAIL C2: operador viu financeiro na view (900001) — esperado NULL';
    end if;
    raise notice 'PASS C1/C2: operador NAO ve sidecar e financeiro da view = NULL';
  end $$;
rollback;

-- ---- C3/C4: REPRESENTANTE também não vê ----
begin;
  select set_config('request.jwt.claims',
    json_build_object('sub',(select id::text from auth.users where email='rep.homolog@teste.local'),
                      'role','authenticated')::text, true);
  set local role authenticated;
  do $$
  begin
    if (select count(*) from public.ordens_mp_custo) <> 0 then
      raise exception 'FAIL C3: representante viu % linha(s) na sidecar (esperado 0)', (select count(*) from public.ordens_mp_custo);
    end if;
    if (select mp_valor_m2 from public.v_ordem_materia where pedido=900001 and item=1) is not null then
      raise exception 'FAIL C4: representante viu financeiro na view (900001) — esperado NULL';
    end if;
    raise notice 'PASS C3/C4: representante NAO ve sidecar e financeiro da view = NULL';
  end $$;
rollback;

-- ---- C5/C6: GESTOR vê (controle positivo) ----
begin;
  select set_config('request.jwt.claims',
    json_build_object('sub',(select id::text from auth.users where email='gestor.homolog@teste.local'),
                      'role','authenticated')::text, true);
  set local role authenticated;
  do $$
  begin
    if (select count(*) from public.ordens_mp_custo) < 1 then
      raise exception 'FAIL C5: gestor NAO viu linhas na sidecar (esperado >=1)';
    end if;
    if (select mp_valor_m2 from public.v_ordem_materia where pedido=900001 and item=1) is distinct from 1.00 then
      raise exception 'FAIL C6: gestor nao viu financeiro 1,00 na view (900001)';
    end if;
    raise notice 'PASS C5/C6: gestor ve sidecar e financeiro (900001 = 1,00)';
  end $$;
rollback;
