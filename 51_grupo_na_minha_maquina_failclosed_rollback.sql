-- 51_..._rollback.sql — restaura grupo_na_minha_maquina ao corpo ORIGINAL (sem coalesce).
-- Idempotente; preserva assinatura/atributos/grants. Reaparece o NULL em caso anômalo (fail-open
-- nas RPCs de lote). Só usar se precisar reverter o 51_.

create or replace function public.grupo_na_minha_maquina(p_grupo text)
  returns boolean
  language sql
  stable
  security definer
  set search_path to 'public'
as $function$ select p_grupo = any(public.minhas_maquinas()); $function$;
