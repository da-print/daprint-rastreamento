-- 47_operador_submaquina.sql
-- Ajuste 1 (2026-12-22): operador (visualizador_maquina) pode ter uma SUB-MÁQUINA
-- específica por grupo. Sem sub indicada p/ um grupo = vê o grupo inteiro (comportamento
-- atual). Com sub indicada, o painel mostra só os itens já atribuídos àquela sub (opção B;
-- a atribuição da sub-máquina é feita pelo gestor/editor, como hoje).
-- Aditivo e idempotente. NÃO altera a RLS do operador: a leitura continua por GRUPO
-- (minhas_maquinas()); o recorte por sub-máquina é aplicado na EXIBIÇÃO do painel.
-- Rollback: 47_operador_submaquina_rollback.sql

-- 1) Mapa grupo -> sub-máquina. {} = sem restrição de sub (operador vê o grupo inteiro).
alter table public.profiles
  add column if not exists submaquinas_permitidas jsonb not null default '{}'::jsonb;

-- 2) listar_usuarios() passa a devolver a coluna nova. A assinatura RETURNS TABLE faz
--    parte do "tipo de retorno", então é preciso DROP + CREATE (o replace não muda o tipo).
drop function if exists public.listar_usuarios();

create function public.listar_usuarios()
returns table(
  id uuid,
  nome text,
  papel papel_usuario,
  codigo_vendedor text,
  maquinas_permitidas text[],
  submaquinas_permitidas jsonb,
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
    p.submaquinas_permitidas,
    case
      when u.email like '%@operador.daprint.local'
        then split_part(u.email, '@', 1)      -- operador: mostra so o login
      else u.email                            -- demais: mostra o e-mail real
    end as login_ou_email,
    p.criado_em
  from public.profiles p
  join auth.users u on u.id = p.id
  where public.sou_gestor()   -- so o gestor recebe a lista; senao, vazio
  order by p.criado_em;
$function$;

revoke all on function public.listar_usuarios() from anon;
grant execute on function public.listar_usuarios() to authenticated;
