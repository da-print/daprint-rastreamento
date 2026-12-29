-- 46_apontamento_manual_gestor_rollback.sql
-- Reverte o 46_: restaura a RPC apontamento_manual com a regra ANTERIOR
-- (operador podia lançar na própria máquina, limite 30 dias; gestor/editor 365 dias).
-- Idempotente (create or replace). Use só se o ajuste 2 precisar ser desfeito.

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
  v_grupo    text;
  v_maq      text;
  v_editor   boolean := public.posso_editar();
  v_oper     uuid;
  v_lim_dias int;
begin
  select grupo, maquina into v_grupo, v_maq
  from public.ordem_operacoes where id = p_operacao;
  if v_grupo is null then
    raise exception 'Operacao inexistente.';
  end if;

  -- Autorizacao (RLS e bypassada em SECURITY DEFINER; validar aqui).
  if not v_editor and not public.grupo_na_minha_maquina(v_grupo) then
    raise exception 'Sem permissao para lancar nesta operacao.';
  end if;

  -- Operador responsavel.
  if v_editor then
    v_oper := coalesce(p_operador, auth.uid());
    if not exists (select 1 from public.profiles where id = v_oper) then
      raise exception 'Operador invalido.';
    end if;
  else
    v_oper := auth.uid();  -- operador so lanca em seu proprio nome
  end if;

  -- Validacao de tempo e quantidade.
  if p_ini is null or p_fim is null or p_ini >= p_fim then
    raise exception 'Intervalo invalido: o inicio deve ser antes do fim.';
  end if;
  if p_fim > now() + interval '10 minutes' then
    raise exception 'O fim nao pode ser no futuro.';
  end if;
  v_lim_dias := case when v_editor then 365 else 30 end;
  if p_ini < now() - make_interval(days => v_lim_dias) then
    raise exception 'Data muito antiga (limite de % dias).', v_lim_dias;
  end if;
  if coalesce(p_metros,0) < 0 then
    raise exception 'Metros invalidos.';
  end if;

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

  update public.ordem_operacoes oo
     set status = public.status_operacao_log(p_operacao),
         atualizado_em = now()
   where oo.id = p_operacao;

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
