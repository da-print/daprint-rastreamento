-- =====================================================================
-- E_t6_bloqueio_naogestor.sql — Camada A / grupo E (T6: BLOQUEIO FINANCEIRO)
-- *** RODAR NO SQL EDITOR DA BRANCH HOMOLOG (como postgres) ***
-- Confirma que NÃO-gestor (editor e operador) é BLOQUEADO pelo gate sou_gestor()
-- ao chamar set_ordem_mp — sem enfraquecer segurança e sem virar admin.
-- Transacional (begin/rollback): mesmo se o gate falhasse, nada persiste.
-- Observação: EDITOR é o caso crítico (tem posso_editar(), mas NÃO sou_gestor()).
-- =====================================================================

-- GUARD
do $$ begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%')
  then raise exception 'GUARD: seed de homologacao ausente — abortado'; end if;
end $$;

-- ---- E1: EDITOR é bloqueado ----
begin;
  select set_config('request.jwt.claims',
    json_build_object('sub',(select id::text from auth.users where email='editor.homolog@teste.local'),
                      'role','authenticated')::text, true);
  set local role authenticated;
  do $$
  declare ok boolean := false; v_err text;
  begin
    begin
      perform public.set_ordem_mp((select id from public.ordens where pedido=900003 and item=1),
                                  (select id from public.materias_primas where nome='HOMOLOG-MP-A'),
                                  'HOMOLOG-MP-A',100,1.00,18,5,'FORN-TESTE-X');
    exception when others then
      get stacked diagnostics v_err = message_text;
      if position('Sem permiss' in v_err)>0 then ok := true; end if;
    end;
    if ok then raise notice 'PASS E1: editor BLOQUEADO pelo gate (%).', v_err;
    else raise exception 'FAIL E1: RPC NAO bloqueou editor (err=%).', coalesce(v_err,'<sem excecao>'); end if;
  end $$;
rollback;

-- ---- E2: OPERADOR é bloqueado ----
begin;
  select set_config('request.jwt.claims',
    json_build_object('sub',(select id::text from auth.users where email='operador.homolog@teste.local'),
                      'role','authenticated')::text, true);
  set local role authenticated;
  do $$
  declare ok boolean := false; v_err text;
  begin
    begin
      perform public.set_ordem_mp((select id from public.ordens where pedido=900003 and item=1),
                                  (select id from public.materias_primas where nome='HOMOLOG-MP-A'),
                                  'HOMOLOG-MP-A',100,1.00,18,5,'FORN-TESTE-X');
    exception when others then
      get stacked diagnostics v_err = message_text;
      if position('Sem permiss' in v_err)>0 then ok := true; end if;
    end;
    if ok then raise notice 'PASS E2: operador BLOQUEADO pelo gate (%).', v_err;
    else raise exception 'FAIL E2: RPC NAO bloqueou operador (err=%).', coalesce(v_err,'<sem excecao>'); end if;
  end $$;
rollback;

-- Nota: a sidecar da 900003 continua vazia ao final (nada foi gravado). Verificação
-- opcional (leitura, como gestor/postgres): select count(*) from ordens_mp_custo oc
--   join ordens o on o.id=oc.ordem_id where o.pedido=900003;  -- esperado 0
