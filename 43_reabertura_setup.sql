-- =====================================================================
-- 43_reabertura_setup.sql  (idempotente, reaplicavel)
--
-- Ajuste de regra de negocio: REABRIR uma etapa passa a exigir NOVO SETUP.
-- Antes, o evento 'reabertura' levava a etapa para 'setup_ok' (caia direto
-- em producao, sem refazer o acerto). Reabrir = entrar de novo em producao,
-- entao o operador deve refazer o setup. Agora 'reabertura' -> 'aguardando'
-- (mesmo comportamento que ja valia para o modo 'validacao').
--
-- Nao altera mais nada: as duas funcoes sao recriadas IDENTICAS as versoes
-- em producao, mudando SO a linha do 'reabertura'. Preserva o parada_fim
-- ciente da fase (setup x producao) do 30_setup_trechos.sql e o re-snapshot
-- de velocidade no setup_inicio do 13_.
--
-- Afeta: aplicar_apontamento() (trigger de apontamentos) e
--        status_operacao_log(uuid) (recalculo apos excluir / lancamento manual).
-- =====================================================================

create or replace function public.aplicar_apontamento()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_modo public.modo_maquina;
begin
  if coalesce(current_setting('app.apont_manual', true),'') = '1' then
    return new;
  end if;

  select g.modo into v_modo
  from public.ordem_operacoes oo
  join public.maquinas_grupos g on g.nome = oo.grupo
  where oo.id = new.operacao_id;

  update public.ordem_operacoes oo set
    maquina = case when new.tipo = 'setup_inicio' and new.maquina is not null
                   then new.maquina else oo.maquina end,
    vel_est = case when new.tipo = 'setup_inicio' and new.maquina is not null
                   then coalesce((select s.velocidade from public.maquinas_sub s
                                   where s.grupo = oo.grupo and s.nome = new.maquina
                                     and s.velocidade is not null and s.velocidade > 0),
                                 oo.vel_est)
                   else oo.vel_est end,
    prod_est_min = case when new.tipo = 'setup_inicio' and new.maquina is not null
                        then coalesce((select round(coalesce(oo.qtd_rodar_est, oo.qtd_est, 0) / s.velocidade * 60, 2)
                                        from public.maquinas_sub s
                                        where s.grupo = oo.grupo and s.nome = new.maquina
                                          and s.velocidade is not null and s.velocidade > 0),
                                      oo.prod_est_min)
                        else oo.prod_est_min end,
    status = (case new.tipo::text
      when 'setup_inicio'  then 'em_setup'
      when 'setup_fim'     then 'setup_ok'
      when 'prod_inicio'   then 'em_producao'
      when 'parada_inicio' then 'parado'
      when 'parada_fim'    then (case when exists (
                                  select 1 from public.apontamentos a
                                  where a.operacao_id = new.operacao_id
                                    and a.tipo = 'prod_inicio' and a.ts < new.ts)
                                then 'em_producao' else 'em_setup' end)
      when 'prod_fim'      then 'finalizada'
      when 'validada'      then 'finalizada'
      when 'reabertura'    then 'aguardando'  -- reabrir SEMPRE exige novo setup
      else oo.status::text  -- 'lancamento' / 'setup_lancamento' / 'observacao' nao mudam status
    end)::public.status_operacao,
    atualizado_em = now()
  where oo.id = new.operacao_id;
  return new;
end $function$;

create or replace function public.status_operacao_log(p_op uuid)
 returns status_operacao
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_modo public.modo_maquina; v_tipo text; v_ts timestamptz;
begin
  select g.modo into v_modo
  from public.ordem_operacoes oo
  join public.maquinas_grupos g on g.nome = oo.grupo
  where oo.id = p_op;
  -- trechos (lancamento/setup_lancamento) e observacao nao mudam status: ignora.
  select tipo::text, ts into v_tipo, v_ts from public.apontamentos
   where operacao_id = p_op and tipo::text not in ('lancamento','setup_lancamento','observacao')
   order by ts desc, id desc limit 1;
  if v_tipo is null then return 'aguardando'; end if;
  return (case v_tipo
    when 'setup_inicio'  then 'em_setup'
    when 'setup_fim'     then 'setup_ok'
    when 'prod_inicio'   then 'em_producao'
    when 'parada_inicio' then 'parado'
    when 'parada_fim'    then (case when exists (
                                select 1 from public.apontamentos a
                                where a.operacao_id = p_op
                                  and a.tipo = 'prod_inicio' and a.ts < v_ts)
                              then 'em_producao' else 'em_setup' end)
    when 'prod_fim'      then 'finalizada'
    when 'validada'      then 'finalizada'
    when 'reabertura'    then 'aguardando'  -- reabrir SEMPRE exige novo setup
    else 'aguardando'
  end)::public.status_operacao;
end $function$;
