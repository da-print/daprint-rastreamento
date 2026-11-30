-- =====================================================================
-- G_producao_apontamento.sql — Camada A / grupo G (PRODUÇÃO: transições de status)
-- *** RODAR NO SQL EDITOR DA BRANCH HOMOLOG (como postgres) ***
-- Cria um fixture mínimo de operação (para a OS 900003) e exercita o trigger
-- aplicar_apontamento: setup_inicio -> em_setup; prod_inicio -> em_producao;
-- parada_inicio -> parado; parada_fim (fase produção) -> em_producao;
-- lancamento -> NÃO muda status. Tudo em begin/rollback (não persiste).
-- Como GESTOR (set role authenticated + JWT). Máquina = HOMOLOG-SUB-1 (grupo HOMOLOG-IMP).
-- Se o schema/triggers de apontamento divergirem, a 1ª execução aqui aponta o ajuste.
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
    v_os  uuid := (select id from public.ordens where pedido=900003 and item=1);
    v_op  uuid;
    st    public.status_operacao;
  begin
    -- fixture: cria uma operação "aguardando" (etapa_idx alto p/ não colidir com testes de materializacao)
    insert into public.ordem_operacoes(ordem_id, etapa_idx, grupo, carreiras, status)
    values (v_os, 99, 'HOMOLOG-IMP', 1, 'aguardando')
    returning id into v_op;

    -- setup_inicio -> em_setup (+ maquina)
    -- ts CRESCENTES: numa unica transacao now() e fixo; parada_fim depende de prod_inicio.ts < parada_fim.ts
    insert into public.apontamentos(operacao_id, tipo, maquina, ts) values (v_op,'setup_inicio','HOMOLOG-SUB-1', now() + interval '1 second');
    select status into st from public.ordem_operacoes where id=v_op;
    if st <> 'em_setup' then raise exception 'FAIL G1: apos setup_inicio status=% (esperado em_setup)', st; end if;
    raise notice 'PASS G1: setup_inicio -> em_setup';

    -- prod_inicio -> em_producao
    insert into public.apontamentos(operacao_id, tipo, ts) values (v_op,'prod_inicio', now() + interval '2 second');
    select status into st from public.ordem_operacoes where id=v_op;
    if st <> 'em_producao' then raise exception 'FAIL G2: apos prod_inicio status=% (esperado em_producao)', st; end if;
    raise notice 'PASS G2: prod_inicio -> em_producao';

    -- lancamento NAO muda status
    insert into public.apontamentos(operacao_id, tipo, qtd, ts) values (v_op,'lancamento',500, now() + interval '3 second');
    select status into st from public.ordem_operacoes where id=v_op;
    if st <> 'em_producao' then raise exception 'FAIL G3: lancamento mudou status p/ % (esperado em_producao)', st; end if;
    raise notice 'PASS G3: lancamento NAO altera status (em_producao)';

    -- parada_inicio -> parado ; parada_fim -> em_producao (fase produção)
    insert into public.apontamentos(operacao_id, tipo, motivo, ts) values (v_op,'parada_inicio','TESTE PARADA', now() + interval '4 second');
    select status into st from public.ordem_operacoes where id=v_op;
    if st <> 'parado' then raise exception 'FAIL G4: apos parada_inicio status=% (esperado parado)', st; end if;
    insert into public.apontamentos(operacao_id, tipo, ts) values (v_op,'parada_fim', now() + interval '5 second');
    select status into st from public.ordem_operacoes where id=v_op;
    if st <> 'em_producao' then raise exception 'FAIL G5: apos parada_fim status=% (esperado em_producao)', st; end if;
    raise notice 'PASS G4/G5: parada_inicio -> parado ; parada_fim -> em_producao';
  end $$;
rollback;  -- remove o fixture (operação + apontamentos) e restaura 900003
