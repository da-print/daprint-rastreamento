-- 47_operador_submaquina_rollback.sql
-- Reverte o 47_: restaura listar_usuarios() na assinatura anterior (sem
-- submaquinas_permitidas) e remove a coluna de profiles.
-- O frontend degrada sozinho (window._subMaqReady = false) quando a coluna some.

drop function if exists public.listar_usuarios();

create function public.listar_usuarios()
returns table(
  id uuid,
  nome text,
  papel papel_usuario,
  codigo_vendedor text,
  maquinas_permitidas text[],
  login_ou_email text,
  criado_em timestamp with time zone)
language sql
stable security definer
set search_path to 'public'
as $function$
  select
    p.id,
    p.nome,
    p.papel,
    p.codigo_vendedor,
    p.maquinas_permitidas,
    case
      when u.email like '%@operador.daprint.local'
        then split_part(u.email, '@', 1)
      else u.email
    end as login_ou_email,
    p.criado_em
  from public.profiles p
  join auth.users u on u.id = p.id
  where public.sou_gestor()
  order by p.criado_em;
$function$;

revoke all on function public.listar_usuarios() from anon;
grant execute on function public.listar_usuarios() to authenticated;

alter table public.profiles drop column if exists submaquinas_permitidas;
