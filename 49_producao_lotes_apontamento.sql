-- 49_producao_lotes_apontamento.sql  —  FASE 2 da consolidação de produção ("Rodar junto")
-- Idempotente (create or replace). Aditivo: NÃO altera aplicar_apontamento/status_operacao_log
-- nem o fluxo fora de lote. Depende do 48_ (tabelas producao_lotes/lote_itens + colunas
-- ordem_operacoes.lote_id/lote_lider).
--
-- Decisões (seção 10 do CONSOLIDACAO-PRODUCAO-DESENHO.md):
--  10.1 Líder conduz o apontamento real (setup/produção/paradas); rateio por item = fase 3.
--  10.2 Finaliza o lote inteiro de uma vez.
--  10.3 Sobreprodução fica com o item (não re-locada).
--
-- finalizar_lote(p_lote):
--  - Fecha a produção REAL na op líder (prod_fim agora) e recalcula o status por status_operacao_log.
--  - Para cada MEMBRO: grava 'lancamento' com os metros da teia (p/ o item ter quantidade) + 'prod_fim'
--    (SEM prod_inicio => tempo de produção 0, não duplica tempo de máquina) e recalcula o status.
--  - Marca producao_lotes.status='finalizado'. Idempotente pelos guards por-op (fecha membros
--    atrasados mesmo com o lote já marcado 'finalizado'; NÃO retorna cedo nesse caso).
--  Autorização: gestor/editor, OU operador do grupo com a flag operador_monta_lote (mesma regra do 48_).
--  Usa a GUC transacional app.apont_manual='1' (como apontamento_manual) p/ os triggers preservarem
--  ts/operador e não mexerem no status evento-a-evento; o status é recalculado por status_operacao_log.

create or replace function public.finalizar_lote(p_lote uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_grp     text;
  v_status  text;
  v_opmonta boolean;
  v_lider   uuid;
  v_maq     text;
  v_oper    uuid;
  v_metros  numeric;
  m         record;
begin
  select grupo, status into v_grp, v_status
  from public.producao_lotes where id = p_lote for update;
  if v_grp is null then raise exception 'Lote inexistente.'; end if;
  if v_status = 'cancelado' then raise exception 'Lote cancelado.'; end if;
  -- NÃO retorna cedo em 'finalizado': a idempotência fica por conta dos guards por-op
  -- (if status <> 'finalizada') abaixo. Assim, se a LÍDER foi fechada por outro caminho
  -- (ex.: bloco manual) e os MEMBROS ficaram abertos, uma nova chamada ainda os fecha —
  -- evita o painel "quebrar" (líder avança sozinha e sobra 'lote de N-1').

  -- Autorização (mesma regra do 48_): gestor/editor OU operador do grupo com a flag.
  if not public.posso_editar() then
    select coalesce(bool_or(operador_monta_lote), false) into v_opmonta
    from public.maquinas_grupos where nome = v_grp;
    if not (public.grupo_na_minha_maquina(v_grp) and v_opmonta) then
      raise exception 'Sem permissão para finalizar o lote.';
    end if;
  end if;

  -- Trava as ops do lote e localiza a líder.
  perform 1 from public.ordem_operacoes where lote_id = p_lote for update;
  select id, maquina into v_lider, v_maq
  from public.ordem_operacoes where lote_id = p_lote and lote_lider limit 1;
  if v_lider is null then raise exception 'Lote sem líder.'; end if;

  -- Metros reais rodados na teia (lançamentos da líder) e o operador do bloco de produção.
  select coalesce(sum(qtd), 0) into v_metros
  from public.apontamentos where operacao_id = v_lider and tipo = 'lancamento';
  select operador_id into v_oper
  from public.apontamentos
  where operacao_id = v_lider and tipo in ('prod_inicio','lancamento','setup_inicio')
  order by ts desc limit 1;
  v_oper := coalesce(v_oper, auth.uid());

  perform set_config('app.apont_manual','1', true);

  -- LÍDER: fecha a produção real (prod_fim agora), se ainda não finalizada.
  if (select status from public.ordem_operacoes where id = v_lider) <> 'finalizada' then
    insert into public.apontamentos(operacao_id, tipo, ts, operador_id)
      values (v_lider, 'prod_fim', now(), v_oper);
    update public.ordem_operacoes
      set status = public.status_operacao_log(v_lider), atualizado_em = now()
    where id = v_lider;
  end if;

  -- MEMBROS: lançamento (metros da teia) + prod_fim, sem prod_inicio (tempo de produção = 0).
  for m in
    select operacao_id from public.lote_itens
    where lote_id = p_lote and operacao_id <> v_lider
  loop
    if (select status from public.ordem_operacoes where id = m.operacao_id) <> 'finalizada' then
      if v_metros > 0 then
        insert into public.apontamentos(operacao_id, tipo, ts, operador_id, qtd)
          values (m.operacao_id, 'lancamento', now(), v_oper, v_metros);
      end if;
      insert into public.apontamentos(operacao_id, tipo, ts, operador_id)
        values (m.operacao_id, 'prod_fim', now(), v_oper);
      update public.ordem_operacoes
        set status = public.status_operacao_log(m.operacao_id), atualizado_em = now()
      where id = m.operacao_id;
    end if;
  end loop;

  perform set_config('app.apont_manual','', true);

  update public.producao_lotes set status = 'finalizado' where id = p_lote;
end
$function$;

revoke all on function public.finalizar_lote(uuid) from public, anon;
grant execute on function public.finalizar_lote(uuid) to authenticated;
