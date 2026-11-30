-- =====================================================================
-- 38c_rpc_set_ordem_mp.sql  (idempotente)  — GO-LIVE (Fase A), NAO na A1
-- RPC TRANSACIONAL que grava, em UMA transacao atomica:
--   - campos TECNICOS de MP em `ordens` (mp_id, mp_nome, mp_largura_mm)
--   - campos FINANCEIROS na sidecar `ordens_mp_custo`
--   - (TRANSICAO) espelha os financeiros em `ordens.mp_*` enquanto as colunas
--     antigas existirem, p/ nao haver OS so-nova/so-antiga. (remover no 39_.)
-- Substitui a dupla escrita independente do frontend (sem falha parcial):
-- funcao plpgsql = ou grava tudo, ou nada (rollback automatico em erro).
--
-- ---------------------------------------------------------------------
-- GATE DE AUTORIZACAO (ativo) = sou_gestor()  — SEGURO POR PADRAO
-- Alternativa preparada = posso_editar() (gestor+editor), NAO ativada.
-- ---------------------------------------------------------------------
-- ATENCAO — AMPLIACAO DE PRIVILEGIO (confirmar regra de negocio antes de
-- ativar posso_editar() em producao):
--   * A policy ATUAL de escrita de `ordens` e `sou_gestor()` (gestor-only).
--   * O FRONTEND, porem, libera Config/Materializacao de OS a gestor E editor
--     (tudo via `_podeEditar = perm('acao_editar') = posso_editar()`).
--   * Hoje o editor que materializa/configura tem o `update ordens.mp_*`
--     BLOQUEADO silenciosamente pela RLS (0 linhas, dentro de try/catch) ->
--     o snapshot NAO grava.
--   * Como esta RPC e SECURITY DEFINER, ela EXECUTA a escrita em `ordens`
--     IGNORANDO a policy `sou_gestor()`. Logo, com o gate `posso_editar()`,
--     o EDITOR passaria a GRAVAR `ordens` (tecnicos) + sidecar — o que HOJE
--     a RLS nao permite. Isso e uma AMPLIACAO EFETIVA de privilegio do editor
--     sobre `ordens`, mesmo sem mudar a policy da tabela.
--   * Decisao do usuario pendente: se o editor DEVE gravar MP/custo da OS,
--     trocar o gate (1 linha) para `posso_editar()`. Enquanto nao confirmado,
--     o arquivo fica com `sou_gestor()` ATIVO (status quo, sem ampliacao).
-- ---------------------------------------------------------------------
-- Demais garantias: SECURITY DEFINER, search_path=public, validacao de
-- parametros, EXECUTE revogado de PUBLIC/anon, atomicidade. Nao altera
-- calculos/fichas/apontamentos nem a importacao (`sincronizar_ordens` nao
-- grava mp_*).
-- =====================================================================

create or replace function public.set_ordem_mp(
  p_ordem_id      uuid,
  p_mp_id         bigint,
  p_mp_nome       text,
  p_mp_largura    numeric,
  p_mp_valor_m2   numeric,
  p_mp_icms_pct   numeric,
  p_mp_ipi_pct    numeric,
  p_mp_fornecedor text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- Autorizacao interna (RLS e bypassada em SECURITY DEFINER). Ver cabecalho.
  -- GATE SEGURO POR PADRAO = sou_gestor(): espelha a policy atual de `ordens`
  -- (gestor-only) e NAO amplia privilegio. A revisao de seguranca automatizada
  -- sinalizou que trocar para posso_editar() seria ampliacao efetiva do editor
  -- (DEFINER ignora a RLS de `ordens`). So troque a linha abaixo para
  -- `posso_editar()` APOS confirmar a regra de negocio (editor pode definir
  -- MP/custo da OS?). Enquanto nao confirmado, mantem-se sou_gestor().
  if not public.sou_gestor() then           -- trocar p/ public.posso_editar() SO apos confirmacao
    raise exception 'Sem permissao para definir a materia-prima da OS.';
  end if;

  -- Validacao de parametros.
  if p_ordem_id is null then
    raise exception 'ordem_id obrigatorio.';
  end if;
  if not exists (select 1 from public.ordens where id = p_ordem_id) then
    raise exception 'OS inexistente.';
  end if;

  -- Tecnicos sempre em `ordens`.
  -- TRANSICAO: os financeiros tambem vao para ordens.mp_* ate o 39_ dropar as
  -- colunas; apos o drop, remover estas 4 atribuicoes desta funcao.
  update public.ordens set
    mp_id         = p_mp_id,
    mp_nome       = p_mp_nome,
    mp_largura_mm = p_mp_largura,
    mp_valor_m2   = p_mp_valor_m2,
    mp_icms_pct   = p_mp_icms_pct,
    mp_ipi_pct    = p_mp_ipi_pct,
    mp_fornecedor = p_mp_fornecedor,
    atualizado_em = now()
  where id = p_ordem_id;

  -- Financeiros na sidecar (ou remocao, quando a MP e desvinculada).
  if p_mp_valor_m2 is null and p_mp_icms_pct is null
     and p_mp_ipi_pct is null and p_mp_fornecedor is null then
    delete from public.ordens_mp_custo where ordem_id = p_ordem_id;
  else
    insert into public.ordens_mp_custo
      (ordem_id, mp_valor_m2, mp_icms_pct, mp_ipi_pct, mp_fornecedor, atualizado_em)
    values (p_ordem_id, p_mp_valor_m2, p_mp_icms_pct, p_mp_ipi_pct, p_mp_fornecedor, now())
    on conflict (ordem_id) do update set
      mp_valor_m2   = excluded.mp_valor_m2,
      mp_icms_pct   = excluded.mp_icms_pct,
      mp_ipi_pct    = excluded.mp_ipi_pct,
      mp_fornecedor = excluded.mp_fornecedor,
      atualizado_em = now();
  end if;
end $$;

revoke all     on function public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text) from public, anon;
grant  execute on function public.set_ordem_mp(uuid,bigint,text,numeric,numeric,numeric,numeric,text) to authenticated;

-- =====================================================================
-- FIM 38c_rpc_set_ordem_mp.sql
-- =====================================================================
