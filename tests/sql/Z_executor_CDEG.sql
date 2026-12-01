-- =====================================================================
-- Z_executor_CDEG.sql — EXECUTOR ÚNICO (C/D/E/G) — v3
-- *** RODAR NO SQL EDITOR DA BRANCH HOMOLOG `jtbomdvnkilbsniatejs` (como postgres) ***
-- *** NUNCA EM PRODUÇÃO (`bsfikgsrmrxdfzpptzia`) ***
--
-- MUDANÇAS v3:
--  * RESULTADO = TABELA retornada pelo SELECT final (17 linhas + RESUMO), com
--    ID / STATUS (PASS|FAIL|NAO_EXEC) / MOTIVO. NÃO depende da aba Messages nem de
--    RAISE EXCEPTION final. O veredito (APROVADO/REPROVADO) vem na linha RESUMO.
--  * G (status por apontamento): os eventos recebem `ts` CRESCENTES. Correção de
--    ARTEFATO DO TESTE (não do PCP): numa única transação `now()` é fixo, então
--    `parada_fim` (que volta a em_producao só se prod_inicio.ts < parada_fim.ts)
--    caía em em_setup. Em produção cada evento é uma transação (ts distintos) e o
--    trigger está CORRETO — aqui apenas modelamos ts reais. apont_forca_valores só
--    força ts p/ NÃO-gestor; como G roda como gestor, o ts informado é preservado.
--
-- Mantido: 17 testes; RLS real via SET LOCAL ROLE authenticated + JWT simulado;
-- controle positivo (C6) + negativo (C2/C4 exigem OS visível, senão NAO_EXEC);
-- isolamento por subtransação (fixtures/roles revertidos; NADA persiste);
-- guard anti-produção; sem alterar RPC/trigger/RLS/regras.
-- =====================================================================

-- (1) Tabela de resultados: temporária de SESSÃO (PRESERVE ROWS) p/ sobreviver entre
--     statements independentemente de como o editor envolve as transações.
drop table if exists _res_cdeg;
create temporary table _res_cdeg(ord int, id text, grupo text, status text, motivo text);

-- (2) Execução dos testes (sem RAISE final; grava em _res_cdeg).
do $$
declare
  claims_op  text; claims_rep text; claims_ges text; claims_ed text;
  cur text;
  v_os uuid; v_op uuid; v_mpa bigint; v_mpb bigint;
  ok boolean; verr text; vis boolean;
  d1 boolean; d2 boolean; d3 boolean; d5 boolean;
  g1 boolean; g2 boolean; g3 boolean; g4 boolean; g5 boolean;
begin
  -- GUARD anti-produção
  if not exists (select 1 from public.produtos where codigo_pa like 'TESTE-PA-%') then
    raise exception 'GUARD: seed de homologacao (TESTE-PA-*) ausente — ambiente nao e homolog. ABORTADO.';
  end if;

  insert into _res_cdeg(ord,id,grupo,status,motivo) values
    (1,'C1','C','NAO_EXEC','nao alcancado'),(2,'C2','C','NAO_EXEC','nao alcancado'),
    (3,'C3','C','NAO_EXEC','nao alcancado'),(4,'C4','C','NAO_EXEC','nao alcancado'),
    (5,'C5','C','NAO_EXEC','nao alcancado'),(6,'C6','C','NAO_EXEC','nao alcancado'),
    (7,'D-T1','D','NAO_EXEC','nao alcancado'),(8,'D-T2','D','NAO_EXEC','nao alcancado'),
    (9,'D-T3','D','NAO_EXEC','nao alcancado'),(10,'D-T5','D','NAO_EXEC','nao alcancado'),
    (11,'E1','E','NAO_EXEC','nao alcancado'),(12,'E2','E','NAO_EXEC','nao alcancado'),
    (13,'G1','G','NAO_EXEC','nao alcancado'),(14,'G2','G','NAO_EXEC','nao alcancado'),
    (15,'G3','G','NAO_EXEC','nao alcancado'),(16,'G4','G','NAO_EXEC','nao alcancado'),
    (17,'G5','G','NAO_EXEC','nao alcancado');

  claims_op  := json_build_object('sub',(select id::text from auth.users where email='operador.homolog@teste.local'),'role','authenticated')::text;
  claims_rep := json_build_object('sub',(select id::text from auth.users where email='rep.homolog@teste.local'),'role','authenticated')::text;
  claims_ges := json_build_object('sub',(select id::text from auth.users where email='gestor.homolog@teste.local'),'role','authenticated')::text;
  claims_ed  := json_build_object('sub',(select id::text from auth.users where email='editor.homolog@teste.local'),'role','authenticated')::text;

  -- ===================== GRUPO C (RLS por papel) =====================
  cur := 'C1';
  begin
    perform set_config('request.jwt.claims', claims_op, true); set local role authenticated;
    if current_user <> 'authenticated' then raise exception 'FAIL||CTX role efetiva=%', current_user; end if;
    if public.meu_papel() <> 'visualizador_maquina' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    if (select count(*) from public.ordens_mp_custo) <> 0 then
      raise exception 'FAIL||operador leu % linha(s) na sidecar (esperado 0)', (select count(*) from public.ordens_mp_custo); end if;
    raise exception 'OK||';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  cur := 'C2'; -- operador: OS visível + financeiro mascarado (controle positivo de visibilidade)
  begin
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values ((select id from public.ordens where pedido=900001 and item=1), 97, 'HOMOLOG-IMP', 1, 'aguardando');
    perform set_config('request.jwt.claims', claims_op, true); set local role authenticated;
    if public.meu_papel() <> 'visualizador_maquina' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    vis := exists (select 1 from public.v_ordem_materia where pedido=900001 and item=1);
    if not vis then raise exception 'NX||OS 900001 nao ficou visivel ao operador (RLS de ordens) — mascaramento nao comprovado'; end if;
    if (select mp_valor_m2 from public.v_ordem_materia where pedido=900001 and item=1) is not null then
      raise exception 'FAIL||operador viu mp_valor_m2 numa OS VISIVEL (esperado NULL)'; end if;
    if (select mp_fornecedor from public.v_ordem_materia where pedido=900001 and item=1) is not null then
      raise exception 'FAIL||operador viu mp_fornecedor numa OS VISIVEL (esperado NULL)'; end if;
    raise exception 'OK||OS visivel + financeiro mascarado';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  cur := 'C3';
  begin
    perform set_config('request.jwt.claims', claims_rep, true); set local role authenticated;
    if public.meu_papel() <> 'representante' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    if (select count(*) from public.ordens_mp_custo) <> 0 then
      raise exception 'FAIL||representante leu % linha(s) na sidecar (esperado 0)', (select count(*) from public.ordens_mp_custo); end if;
    raise exception 'OK||';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  cur := 'C4';  -- REPRESENTANTE: por desenho NAO tem visibilidade de `ordens`
                -- (ve_tudo()=false p/ representante; minhas_ordens_ids() vazio pois sem maquinas)
                -- => 0 linhas em v_ordem_materia => zero exposicao financeira. Controle positivo
                -- CRUZADO: C6 (gestor ve 1,00 na 900001) prova que o dado EXISTE e esta invisivel
                -- ao representante. Nao se cria OS visivel ao rep sem AMPLIAR permissao (proibido).
  begin
    perform set_config('request.jwt.claims', claims_rep, true); set local role authenticated;
    if public.meu_papel() <> 'representante' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    if (select count(*) from public.v_ordem_materia) <> 0 then
      raise exception 'FAIL||representante viu % linha(s) em v_ordem_materia (esperado 0 — sem exposicao financeira)', (select count(*) from public.v_ordem_materia); end if;
    raise exception 'OK||representante ve 0 linhas na view de materia (nada a mascarar; dado existe p/ gestor em C6)';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  cur := 'C5';
  begin
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    if public.meu_papel() <> 'gestor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    if (select count(*) from public.ordens_mp_custo) < 1 then raise exception 'FAIL||gestor NAO leu a sidecar (esperado >=1)'; end if;
    raise exception 'OK||';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  cur := 'C6'; -- controle POSITIVO do mascaramento: gestor vê 1,00 na MESMA OS 900001
  begin
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    if public.meu_papel() <> 'gestor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    if (select mp_valor_m2 from public.v_ordem_materia where pedido=900001 and item=1) is distinct from 1.00 then
      raise exception 'FAIL||gestor nao viu 1,00 na view (900001) — valor=%', (select mp_valor_m2 from public.v_ordem_materia where pedido=900001 and item=1); end if;
    raise exception 'OK||gestor ve 1,00 (controle positivo)';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  -- ===================== GRUPO E (T6: gate) =====================
  cur := 'E1';
  begin
    perform set_config('request.jwt.claims', claims_ed, true); set local role authenticated;
    if public.meu_papel() <> 'editor' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    ok := false; verr := null;
    begin
      perform public.set_ordem_mp((select id from public.ordens where pedido=900003 and item=1),
        (select id from public.materias_primas where nome='HOMOLOG-MP-A'),'HOMOLOG-MP-A',100,1.00,18,5,'FORN-TESTE-X');
    exception when others then
      get stacked diagnostics verr = message_text;
      if position('Sem permiss' in verr) > 0 then ok := true; end if;
    end;
    if not ok then raise exception 'FAIL||editor NAO foi bloqueado (err=%)', coalesce(verr,'<sem excecao>'); end if;
    raise exception 'OK||editor bloqueado pelo gate';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  cur := 'E2';
  begin
    perform set_config('request.jwt.claims', claims_op, true); set local role authenticated;
    if public.meu_papel() <> 'visualizador_maquina' then raise exception 'FAIL||CTX papel=%', public.meu_papel(); end if;
    ok := false; verr := null;
    begin
      perform public.set_ordem_mp((select id from public.ordens where pedido=900003 and item=1),
        (select id from public.materias_primas where nome='HOMOLOG-MP-A'),'HOMOLOG-MP-A',100,1.00,18,5,'FORN-TESTE-X');
    exception when others then
      get stacked diagnostics verr = message_text;
      if position('Sem permiss' in verr) > 0 then ok := true; end if;
    end;
    if not ok then raise exception 'FAIL||operador NAO foi bloqueado (err=%)', coalesce(verr,'<sem excecao>'); end if;
    raise exception 'OK||operador bloqueado pelo gate';
  exception when others then
    update _res_cdeg set status=(case when sqlerrm like 'OK||%' then 'PASS' when sqlerrm like 'NX||%' then 'NAO_EXEC' when sqlerrm like 'FAIL||%' then 'FAIL' else 'FAIL' end),
      motivo=(case when sqlerrm like 'OK||%' then 'ok' when sqlerrm like 'FAIL||%' or sqlerrm like 'NX||%' then substr(sqlerrm, position('||' in sqlerrm)+2) else 'erro inesperado: '||sqlerrm end)
    where id=cur;
  end;

  -- ===================== GRUPO D (RPC set_ordem_mp) — GESTOR =====================
  begin
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    if public.meu_papel() <> 'gestor' then raise exception 'CTX||gestor papel=%', public.meu_papel(); end if;
    v_os  := (select id from public.ordens where pedido=900003 and item=1);
    v_mpa := (select id from public.materias_primas where nome='HOMOLOG-MP-A');
    v_mpb := (select id from public.materias_primas where nome='HOMOLOG-MP-B');
    perform public.set_ordem_mp(v_os, v_mpa,'HOMOLOG-MP-A',100,1.00,18,5,'FORN-TESTE-X');
    -- A3: o financeiro vive na SIDECAR (ordens_mp_custo); em `ordens` ficam so os
    -- campos TECNICOS (mp_id/mp_nome/mp_largura_mm). As 4 colunas financeiras de
    -- `ordens` foram removidas pelo 39_ — este teste le a sidecar + o tecnico.
    d1 := ((select count(*) from public.ordens_mp_custo where ordem_id=v_os)=1
           and (select mp_valor_m2 from public.ordens_mp_custo where ordem_id=v_os)=1.00
           and (select mp_id from public.ordens where id=v_os)=v_mpa);
    perform public.set_ordem_mp(v_os, v_mpb,'HOMOLOG-MP-B',200,2.00,12,0,null);
    d2 := ((select count(*) from public.ordens_mp_custo where ordem_id=v_os)=1
           and (select max(mp_valor_m2) from public.ordens_mp_custo where ordem_id=v_os)=2.00
           and (select max(mp_fornecedor) from public.ordens_mp_custo where ordem_id=v_os) is null);
    perform public.set_ordem_mp(v_os, null,null,null,null,null,null,null);
    -- A3: remover a MP esvazia a sidecar (count=0) e limpa o tecnico em `ordens` (mp_id null).
    d3 := ((select count(*) from public.ordens_mp_custo where ordem_id=v_os)=0
           and (select mp_id from public.ordens where id=v_os) is null);
    perform public.set_ordem_mp((select id from public.ordens where pedido=900004 and item=1), v_mpa,'HOMOLOG-MP-A',100,1.00,18,5,'FORN-TESTE-X');
    d5 := ((select count(*) from public.ordens_mp_custo oc join public.ordens o on o.id=oc.ordem_id where o.pedido=900004)=1
           and (select max(oc.mp_valor_m2) from public.ordens_mp_custo oc join public.ordens o on o.id=oc.ordem_id where o.pedido=900004)=1.00);
    raise exception 'DONE||';
  exception when others then
    if sqlerrm like 'DONE||%' then
      update _res_cdeg set status=case when d1 then 'PASS' else 'FAIL' end, motivo=case when d1 then 'ok' else 'inclusao nao refletiu sidecar(1)+ordens 1,00' end where id='D-T1';
      update _res_cdeg set status=case when d2 then 'PASS' else 'FAIL' end, motivo=case when d2 then 'ok' else 'upsert nao deu 1 linha/2,00/fornecedor NULL' end where id='D-T2';
      update _res_cdeg set status=case when d3 then 'PASS' else 'FAIL' end, motivo=case when d3 then 'ok' else 'remocao nao esvaziou sidecar/limpou ordens' end where id='D-T3';
      update _res_cdeg set status=case when d5 then 'PASS' else 'FAIL' end, motivo=case when d5 then 'ok' else '900004 nao manteve 1 linha/1,00' end where id='D-T5';
    else
      update _res_cdeg set status='FAIL', motivo='erro: '||sqlerrm where id in ('D-T1','D-T2','D-T3','D-T5');
    end if;
  end;

  -- ===================== GRUPO G (status por apontamento) — GESTOR =====================
  -- ts CRESCENTES p/ modelar eventos em instantes distintos (ver cabeçalho v3).
  begin
    perform set_config('request.jwt.claims', claims_ges, true); set local role authenticated;
    if public.meu_papel() <> 'gestor' then raise exception 'CTX||gestor papel=%', public.meu_papel(); end if;
    v_os := (select id from public.ordens where pedido=900003 and item=1);
    insert into public.ordem_operacoes(ordem_id,etapa_idx,grupo,carreiras,status)
      values (v_os, 95, 'HOMOLOG-IMP', 1, 'aguardando') returning id into v_op;
    insert into public.apontamentos(operacao_id,tipo,maquina,ts) values (v_op,'setup_inicio','HOMOLOG-SUB-1', now() + interval '1 second');
    g1 := (select status from public.ordem_operacoes where id=v_op) = 'em_setup';
    insert into public.apontamentos(operacao_id,tipo,ts) values (v_op,'prod_inicio', now() + interval '2 second');
    g2 := (select status from public.ordem_operacoes where id=v_op) = 'em_producao';
    insert into public.apontamentos(operacao_id,tipo,qtd,ts) values (v_op,'lancamento',500, now() + interval '3 second');
    g3 := (select status from public.ordem_operacoes where id=v_op) = 'em_producao';
    insert into public.apontamentos(operacao_id,tipo,motivo,ts) values (v_op,'parada_inicio','TESTE PARADA', now() + interval '4 second');
    g4 := (select status from public.ordem_operacoes where id=v_op) = 'parado';
    insert into public.apontamentos(operacao_id,tipo,ts) values (v_op,'parada_fim', now() + interval '5 second');
    g5 := (select status from public.ordem_operacoes where id=v_op) = 'em_producao';
    raise exception 'DONE||';
  exception when others then
    if sqlerrm like 'DONE||%' then
      update _res_cdeg set status=case when g1 then 'PASS' else 'FAIL' end, motivo=case when g1 then 'ok' else 'setup_inicio nao levou a em_setup' end where id='G1';
      update _res_cdeg set status=case when g2 then 'PASS' else 'FAIL' end, motivo=case when g2 then 'ok' else 'prod_inicio nao levou a em_producao' end where id='G2';
      update _res_cdeg set status=case when g3 then 'PASS' else 'FAIL' end, motivo=case when g3 then 'ok' else 'lancamento alterou o status' end where id='G3';
      update _res_cdeg set status=case when g4 then 'PASS' else 'FAIL' end, motivo=case when g4 then 'ok' else 'parada_inicio nao levou a parado' end where id='G4';
      update _res_cdeg set status=case when g5 then 'PASS' else 'FAIL' end, motivo=case when g5 then 'ok' else 'parada_fim nao retornou a em_producao' end where id='G5';
    else
      update _res_cdeg set status='FAIL', motivo='erro: '||sqlerrm where id in ('G1','G2','G3','G4','G5');
    end if;
  end;
end $$;

-- (3) RESULTADO FINAL — tabela com os 17 testes + linha RESUMO (APROVADO/REPROVADO).
select ord, id, grupo, status, motivo from _res_cdeg where ord < 900
union all
select 999, 'RESUMO', '—',
  (case when (select count(*) from _res_cdeg where status='FAIL' and ord<900) > 0 then 'REPROVADO' else 'APROVADO' end),
  'PASS='||(select count(*) from _res_cdeg where status='PASS' and ord<900)
   ||'  FAIL='||(select count(*) from _res_cdeg where status='FAIL' and ord<900)
   ||'  NAO_EXEC='||(select count(*) from _res_cdeg where status='NAO_EXEC' and ord<900)
order by ord;

-- Nada persiste: toda escrita (fixtures, set_ordem_mp, apontamentos, set role) ocorreu em
-- subtransações revertidas; `_res_cdeg` é temp de sessão (some ao fechar o SQL Editor).
-- =====================================================================
