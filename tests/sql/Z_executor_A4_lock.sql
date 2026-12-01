-- =====================================================================
-- Z_executor_A4_lock.sql — EXECUTOR dos testes de OPTIMISTIC LOCKING (40_)
-- *** RODAR NO SQL EDITOR DA BRANCH HOMOLOG `jtbomdvnkilbsniatejs` (como postgres) ***
-- *** NUNCA EM PRODUCAO (`bsfikgsrmrxdfzpptzia`) ***
--
-- Valida o mecanismo do 40_: coluna lock_version + trigger de bump + o contrato
-- de CAS que o frontend usa (update ... where lock_version=<lido>):
--   - UPDATE incrementa lock_version;
--   - o 2o escritor com versao ESTALE casa 0 linhas (conflito) e NAO sobrescreve;
--   - o escritor com a versao correta grava.
-- Testa a SEMANTICA do lock (nao RLS): roda como o papel do editor (postgres),
-- cada teste em subtransacao revertida; guard anti-producao pelo seed TESTE-PA-*.
-- Fixture: uma operacao de teste numa OS do seed (etapa_idx alto p/ nao colidir).
-- =====================================================================

drop table if exists _res_a4;
create temporary table _res_a4(ord int, id text, status text, motivo text);

do $$
declare
  cur text;
  v_os uuid; v_op uuid; v_op2 uuid; v0 int; v1 int; n int; carr int;
  claims_ges text; claims_ed text; ok boolean; verr text; exp jsonb; rws jsonb; rc boolean;
begin
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%') then
    raise exception 'GUARD: seed de homologacao (TESTE-PA-*) ausente — ambiente nao e homolog. ABORTADO.';
  end if;

  insert into _res_a4(ord,id,status,motivo) values
    (1,'A4-1','NAO_EXEC','nao alcancado'),  -- estrutura: coluna + trigger
    (2,'A4-2','NAO_EXEC','nao alcancado'),  -- UPDATE bumpa lock_version
    (3,'A4-3','NAO_EXEC','nao alcancado'),  -- 2o escritor estale casa 0 linhas (sem sobrescrever)
    (4,'A4-4','NAO_EXEC','nao alcancado'),  -- escritor com versao correta grava
    (5,'A4-5','NAO_EXEC','nao alcancado'),  -- RPC atomica REJEITA baseline estale (CONFLITO_VERSAO) sem gravar
    (6,'A4-6','NAO_EXEC','nao alcancado'),  -- RPC atomica grava quando a versao confere
    (7,'A4-7','NAO_EXEC','nao alcancado');  -- SEGURANCA: editor atualiza ops mas NAO marca roteiro_custom (ordens = sou_gestor)

  claims_ges := json_build_object('sub',(select id::text from auth.users where email='gestor.homolog@teste.local'),'role','authenticated')::text;
  claims_ed  := json_build_object('sub',(select id::text from auth.users where email='editor.homolog@teste.local'),'role','authenticated')::text;
  v_os := (select id from public.ordens where pedido=900003 and item=1);

  -- A4-1 (static): coluna lock_version NOT NULL default 0 + trigger BEFORE UPDATE
  cur:='A4-1';
  begin
    if not exists (select 1 from information_schema.columns
       where table_schema='public' and table_name='ordem_operacoes' and column_name='lock_version') then
      raise exception 'FAIL||coluna lock_version ausente (40_ nao aplicado)'; end if;
    if not exists (select 1 from pg_trigger
       where tgrelid='public.ordem_operacoes'::regclass and tgname='trg_oo_bump_lock_version' and not tgisinternal) then
      raise exception 'FAIL||trigger trg_oo_bump_lock_version ausente'; end if;
    raise exception 'OK||';
  exception when others then
    update _res_a4 set status=(case when sqlerrm like 'OK||%' then 'PASS' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A4-2: UPDATE incrementa lock_version
  cur:='A4-2';
  begin
    if v_os is null then raise exception 'NX||seed 900003 ausente'; end if;
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values (v_os, 94, 'HOMOLOG-IMP', 1, 'aguardando') returning id, lock_version into v_op, v0;
    if v0 <> 0 then raise exception 'FAIL||lock_version inicial=% (esperado 0)', v0; end if;
    update public.ordem_operacoes set carreiras=2 where id=v_op;
    select lock_version into v1 from public.ordem_operacoes where id=v_op;
    if v1 <> 1 then raise exception 'FAIL||lock_version apos 1 update=% (esperado 1)', v1; end if;
    raise exception 'OK||';
  exception when others then
    update _res_a4 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A4-3: dois escritores leem v=0; o 1o grava (CAS where lock_version=0 -> 1 linha, v=1);
  --       o 2o (ESTALE, ainda com 0) casa 0 linhas e NAO sobrescreve.
  cur:='A4-3';
  begin
    if v_os is null then raise exception 'NX||seed 900003 ausente'; end if;
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values (v_os, 93, 'HOMOLOG-IMP', 1, 'aguardando') returning id into v_op;  -- v=0
    -- 1o escritor (versao 0): grava carreiras=5
    update public.ordem_operacoes set carreiras=5 where id=v_op and lock_version=0;
    get diagnostics n = row_count;
    if n <> 1 then raise exception 'FAIL||1o escritor casou % linha(s) (esperado 1)', n; end if;
    -- 2o escritor ESTALE (ainda pensa que a versao e 0): tenta carreiras=9
    update public.ordem_operacoes set carreiras=9 where id=v_op and lock_version=0;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL||2o escritor estale casou % linha(s) (esperado 0 = conflito)', n; end if;
    select carreiras, lock_version into carr, v1 from public.ordem_operacoes where id=v_op;
    if carr <> 5 then raise exception 'FAIL||valor sobrescrito pelo escritor estale (carreiras=%, esperado 5)', carr; end if;
    if v1 <> 1 then raise exception 'FAIL||lock_version=% apos 1 gravacao valida (esperado 1)', v1; end if;
    raise exception 'OK||conflito detectado; valor do 1o escritor preservado';
  exception when others then
    update _res_a4 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A4-4: escritor que releu a versao correta (1) consegue gravar (CAS casa) e bumpa p/ 2.
  cur:='A4-4';
  begin
    if v_os is null then raise exception 'NX||seed 900003 ausente'; end if;
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values (v_os, 92, 'HOMOLOG-IMP', 1, 'aguardando') returning id into v_op;  -- v=0
    update public.ordem_operacoes set carreiras=3 where id=v_op and lock_version=0;  -- v=1
    update public.ordem_operacoes set carreiras=4 where id=v_op and lock_version=1;  -- releu: v=2
    get diagnostics n = row_count;
    select carreiras, lock_version into carr, v1 from public.ordem_operacoes where id=v_op;
    if n <> 1 or carr <> 4 or v1 <> 2 then
      raise exception 'FAIL||CAS com versao correta falhou (linhas=%, carreiras=%, versao=%)', n, carr, v1; end if;
    raise exception 'OK||';
  exception when others then
    update _res_a4 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A4-5: RPC ATOMICA salvar_config_os REJEITA baseline estale e NAO grava.
  -- Simula gestor (gate posso_editar); cria 1 op aguardando; baseline = versao atual;
  -- outro usuario bumpa a op (versao+1); a RPC com o baseline antigo deve levantar
  -- CONFLITO_VERSAO e a carreiras NAO pode mudar.
  cur:='A4-5';
  begin
    if v_os is null then raise exception 'NX||seed 900003 ausente'; end if;
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    if public.meu_papel() <> 'gestor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    -- ISOLA as ops desta OS (revertido pela subtransacao) para que o baseline `exp`
    -- reflita TODAS as ops da OS — a RPC compara contagem+versoes contra o conjunto
    -- inteiro (no uso real o cliente envia OSR.ops = todas). Assim este teste isola o
    -- conflito por VERSAO (e nao por contagem).
    delete from public.ordem_operacoes where ordem_id=v_os;
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values (v_os, 91, 'HOMOLOG-IMP', 1, 'aguardando') returning id, lock_version into v_op, v0;
    exp := jsonb_build_array(jsonb_build_object('id',v_op::text,'lock_version',v0));  -- baseline completo (unica op)
    update public.ordem_operacoes set carreiras=2 where id=v_op;                       -- outro usuario altera -> versao v0+1
    rws := jsonb_build_array(jsonb_build_object('etapa_idx',91,'carreiras',8));
    ok := false; verr := null;
    begin
      perform public.salvar_config_os(v_os, exp, true, rws);   -- baseline estale
    exception when others then
      get stacked diagnostics verr = message_text;
      if position('CONFLITO_VERSAO' in verr) > 0 then ok := true; end if;
    end;
    if not ok then raise exception 'FAIL||RPC NAO rejeitou baseline estale (err=%)', coalesce(verr,'<sem excecao>'); end if;
    select carreiras into carr from public.ordem_operacoes where id=v_op;
    if carr <> 2 then raise exception 'FAIL||RPC sobrescreveu apesar do conflito (carreiras=%, esperado 2)', carr; end if;
    raise exception 'OK||RPC rejeitou conflito; nada gravado';
  exception when others then
    update _res_a4 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A4-6: RPC ATOMICA grava quando o baseline confere (etapa aguardando -> carreiras novas).
  cur:='A4-6';
  begin
    if v_os is null then raise exception 'NX||seed 900003 ausente'; end if;
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    -- ISOLA as ops desta OS (revertido) p/ o baseline refletir TODAS as ops (vide A4-5).
    delete from public.ordem_operacoes where ordem_id=v_os;
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values (v_os, 90, 'HOMOLOG-IMP', 1, 'aguardando') returning id, lock_version into v_op, v0;
    exp := jsonb_build_array(jsonb_build_object('id',v_op::text,'lock_version',v0));  -- baseline completo (unica op)
    rws := jsonb_build_array(jsonb_build_object('etapa_idx',90,'carreiras',6));
    perform public.salvar_config_os(v_os, exp, true, rws);
    select carreiras, lock_version into carr, v1 from public.ordem_operacoes where id=v_op;
    if carr <> 6 then raise exception 'FAIL||RPC nao gravou carreiras (=%, esperado 6)', carr; end if;
    if v1 <= v0 then raise exception 'FAIL||lock_version nao avancou (de % p/ %)', v0, v1; end if;
    if (select roteiro_custom from public.ordens where id=v_os) is not true then
      raise exception 'FAIL||roteiro_custom nao marcado'; end if;
    raise exception 'OK||RPC gravou e bumpou versao';
  exception when others then
    update _res_a4 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;

  -- A4-7 (SEGURANCA): EDITOR chama a RPC -> atualiza as OPERACOES (posso_editar), mas NAO
  -- marca ordens.roteiro_custom (gate sou_gestor). Comprova que o fix nao amplia o editor
  -- sobre `ordens` e mantem o split da RLS.
  cur:='A4-7';
  begin
    if v_os is null then raise exception 'NX||seed 900003 ausente'; end if;
    -- baseline conhecido (como gestor): isola ops e zera roteiro_custom
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    delete from public.ordem_operacoes where ordem_id=v_os;
    update public.ordens set roteiro_custom=false where id=v_os;
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values (v_os, 89, 'HOMOLOG-IMP', 1, 'aguardando') returning id, lock_version into v_op, v0;
    exp := jsonb_build_array(jsonb_build_object('id',v_op::text,'lock_version',v0));
    rws := jsonb_build_array(jsonb_build_object('etapa_idx',89,'carreiras',5));
    -- agora como EDITOR
    perform set_config('request.jwt.claims', claims_ed, true); set local role authenticated;
    if public.meu_papel() <> 'editor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    perform public.salvar_config_os(v_os, exp, true, rws);
    -- verificacao como GESTOR (evita depender da visibilidade RLS do editor nas leituras)
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    select carreiras into carr from public.ordem_operacoes where id=v_op;
    select roteiro_custom into rc from public.ordens where id=v_os;
    if carr <> 5 then raise exception 'FAIL||editor nao atualizou as operacoes (carreiras=%, esperado 5)', carr; end if;
    if rc is distinct from false then raise exception 'FAIL||editor marcou roteiro_custom=% (AMPLIACAO; esperado false)', rc; end if;
    raise exception 'OK||editor atualiza ops; roteiro_custom intacto (sem ampliacao)';
  exception when others then
    update _res_a4 set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm,position('||' in sqlerrm)+2) else 'erro: '||sqlerrm end) where id=cur;
  end;
end $$;

select ord, id, status, motivo from _res_a4 where ord<900
union all
select 999,'RESUMO',
  (case when (select count(*) from _res_a4 where status='FAIL' and ord<900) > 0 then 'REPROVADO' else 'APROVADO' end),
  'PASS='||(select count(*) from _res_a4 where status='PASS' and ord<900)
   ||'  FAIL='||(select count(*) from _res_a4 where status='FAIL' and ord<900)
   ||'  NAO_EXEC='||(select count(*) from _res_a4 where status='NAO_EXEC' and ord<900)
order by ord;
-- Nada persiste: os inserts/updates ocorreram em subtransacoes revertidas (RAISE ao fim
-- de cada bloco); _res_a4 e temp de sessao.
-- =====================================================================
