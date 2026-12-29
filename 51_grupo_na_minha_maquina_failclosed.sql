-- 51_grupo_na_minha_maquina_failclosed.sql — ENDURECIMENTO (correção de raiz)
-- grupo_na_minha_maquina(p_grupo) podia retornar NULL em caso de anomalia de dado
-- (ex.: profiles.maquinas_permitidas com um elemento NULL no array, ou p_grupo NULL).
-- Nas RPCs de lote (48_/49_) o padrão `if not (grupo_na_minha_maquina(...) and v_opmonta)`
-- deixava um NULL "passar" (fail-open). Envolver em coalesce(..., false) torna fail-closed
-- em TODOS os chamadores de uma vez (RPCs irmãs + policies, onde NULL já era restritivo).
--
-- ADITIVO, IDEMPOTENTE (create or replace), SEM mudança de comportamento para dados normais:
-- operador SEM máquinas já dá `p_grupo = any('{}')` = false (não NULL). Só muda o caso NULL→false.
-- Preserva assinatura e atributos (STABLE, SECURITY DEFINER, search_path=public); grants/owner
-- são mantidos pelo create-or-replace. Depende de minhas_maquinas() (já existente).
-- Rollback: 51_grupo_na_minha_maquina_failclosed_rollback.sql

create or replace function public.grupo_na_minha_maquina(p_grupo text)
  returns boolean
  language sql
  stable
  security definer
  set search_path to 'public'
as $function$ select coalesce(p_grupo = any(public.minhas_maquinas()), false); $function$;

-- Verificação (opcional): deve achar o coalesce no corpo vivo.
-- select position('coalesce(p_grupo = any(public.minhas_maquinas()), false)'
--   in pg_get_functiondef('public.grupo_na_minha_maquina(text)'::regprocedure)) as fail_closed;
