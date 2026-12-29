-- 46_apontamento_manual_gestor.sql
-- Ajuste 2 (2026-12-22): lançamento manual de apontamento SÓ para gestor/editor.
-- Antes a RPC permitia ao OPERADOR lançar na própria máquina (limite 30 dias).
-- Agora rejeita quem não é gestor/editor (posso_editar()). O frontend também esconde
-- o botão p/ operador, mas a barreira real é esta RPC.
-- Idempotente (create or replace). NADA mais muda: mesma assinatura, mesma gravação
-- dos blocos (setup/produção), mesmo re-snapshot de velocidade pela sub-máquina.
-- Rollback: 46_apontamento_manual_gestor_rollback.sql

create or replace function public.apontamento_manual(
  p_operacao uuid,
  p_bloco    text,
  p_ini      timestamp with time zone,
  p_fim      timestamp with time zone,
  p_metros   numeric default 0,
  p_operador uuid default null,
  p_motivo   text default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_grupo text;
  v_maq   text;
  v_oper  uuid;
begin
  select grupo, maquina into v_grupo, v_maq
  from public.ordem_operacoes where id = p_operacao;
  if v_grupo is null then
    raise exception 'Operacao inexistente.';
  end if;

  -- Autorizacao: SOMENTE gestor/editor (ajuste 2). RLS e bypassada em SECURITY DEFINER.
  if not public.posso_editar() then
    raise exception 'Lancamento manual permitido apenas para gestor ou editor.';
  end if;

  -- Operador responsavel: gestor/editor pode indicar; default = quem esta logado.
  v_oper := coalesce(p_operador, auth.uid());
  if not exists (select 1 from public.profiles where id = v_oper) then
    raise exception 'Operador invalido.';
  end if;

  -- Validacao de tempo e quantidade (limite 365 dias; so gestor/editor lanca).
  if p_ini is null or p_fim is null or p_ini >= p_fim then
    raise exception 'Intervalo invalido: o inicio deve ser antes do fim.';
  end if;
  if p_fim > now() + interval '10 minutes' then
    raise exception 'O fim nao pode ser no futuro.';
  end if;
  if p_ini < now() - interval '365 days' then
    raise exception 'Data muito antiga (limite de 365 dias).';
  end if;
  if coalesce(p_metros,0) < 0 then
    raise exception 'Metros invalidos.';
  end if;

  -- Sinaliza aos triggers que estes inserts sao manuais e ja validados:
  -- preservam ts/operador e nao mexem no status evento a evento.
  perform set_config('app.apont_manual','1', true);

  if p_bloco = 'setup' then
    insert into public.apontamentos(operacao_id,tipo,ts,operador_id,maquina)
      values (p_operacao,'setup_inicio',p_ini,v_oper,v_maq);
    insert into public.apontamentos(operacao_id,tipo,ts,operador_id,qtd)
      values (p_operacao,'setup_fim',p_fim,v_oper,coalesce(p_metros,0));
  elsif p_bloco = 'producao' then
    insert into public.apontamentos(operacao_id,tipo,ts,operador_id,maquina)
      values (p_operacao,'prod_inicio',p_ini,v_oper,v_maq);
    if coalesce(p_metros,0) > 0 then
      insert into public.apontamentos(operacao_id,tipo,ts,operador_id,qtd)
        values (p_operacao,'lancamento',p_fim,v_oper,p_metros);
    end if;
    insert into public.apontamentos(operacao_id,tipo,ts,operador_id)
      values (p_operacao,'prod_fim',p_fim,v_oper);
  else
    raise exception 'Bloco invalido (use setup ou producao).';
  end if;

  -- Recalcula o status pelo evento cronologicamente mais recente.
  update public.ordem_operacoes oo
     set status = public.status_operacao_log(p_operacao),
         atualizado_em = now()
   where oo.id = p_operacao;

  -- Re-snapshot da velocidade/tempo estimado pela sub-maquina da operacao (se houver).
  if v_maq is not null then
    update public.ordem_operacoes oo
       set vel_est = coalesce((select s.velocidade from public.maquinas_sub s
                                 where s.grupo = oo.grupo and s.nome = v_maq
                                   and s.velocidade is not null and s.velocidade > 0),
                              oo.vel_est),
           prod_est_min = coalesce((select round(coalesce(oo.qtd_rodar_est, oo.qtd_est, 0) / s.velocidade * 60, 2)
                                      from public.maquinas_sub s
                                      where s.grupo = oo.grupo and s.nome = v_maq
                                        and s.velocidade is not null and s.velocidade > 0),
                                   oo.prod_est_min)
     where oo.id = p_operacao;
  end if;

  perform set_config('app.apont_manual','', true);
end $function$;
