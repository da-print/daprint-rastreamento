-- 44_validacao.sql  (somente leitura; roda no SQL Editor ou conector read-only)
-- Confirma que as views existem, expõem SÓ colunas físicas, estão com o gate de papel
-- (ve_tudo) e NÃO são acessíveis pelo anon.

-- 1) As duas views existem
select 'V1 views existem' as teste,
       (select count(*) from pg_views where schemaname='public'
          and viewname in ('v_mp_fisico','v_produto_acab_fisico')) as achou,
       2 as esperado;

-- 2) v_mp_fisico expõe exatamente as colunas físicas esperadas (ordenadas)
select 'V2 colunas v_mp_fisico' as teste,
       string_agg(column_name, ',' order by ordinal_position) as colunas,
       'id,nome,tipo,largura_mm,comprimento_m,ativo' as esperado
from information_schema.columns
where table_schema='public' and table_name='v_mp_fisico';

-- 3) v_mp_fisico NÃO contém nenhuma coluna financeira/sensível
select 'V3 sem colunas financeiras' as teste,
       count(*) as vazamentos_esperado_0
from information_schema.columns
where table_schema='public' and table_name='v_mp_fisico'
  and column_name in ('valor_m2','icms_pct','ipi_pct','preco_kg','valor_rolo',
                      'gramatura','setup_m','fornecedor');

-- 4) v_produto_acab_fisico expõe só o vínculo (produto_codigo, materia_prima_id)
select 'V4 colunas v_produto_acab_fisico' as teste,
       string_agg(column_name, ',' order by ordinal_position) as colunas,
       'produto_codigo,materia_prima_id' as esperado
from information_schema.columns
where table_schema='public' and table_name='v_produto_acab_fisico';

-- 5) GRANT select para authenticated nas duas views
select 'V5 grant authenticated' as teste,
       count(*) as achou, 2 as esperado
from information_schema.role_table_grants
where table_schema='public' and grantee='authenticated' and privilege_type='SELECT'
  and table_name in ('v_mp_fisico','v_produto_acab_fisico');

-- 6) anon NÃO tem SELECT em nenhuma das views (esperado: ambos false)
select 'V6 anon sem SELECT' as teste,
       has_table_privilege('anon','public.v_mp_fisico','SELECT')          as anon_mp,
       has_table_privilege('anon','public.v_produto_acab_fisico','SELECT') as anon_pacf,
       'ambos false' as esperado;

-- 7) authenticated tem SOMENTE SELECT (sem INSERT/UPDATE/DELETE) — view não vira caminho de escrita
select 'V7 authenticated so SELECT' as teste,
       string_agg(distinct privilege_type, ',' order by privilege_type) as privs,
       'SELECT' as esperado
from information_schema.role_table_grants
where table_schema='public' and grantee='authenticated'
  and table_name in ('v_mp_fisico','v_produto_acab_fisico');

-- 8) As duas views têm o gate de papel (ve_tudo) na definição
select 'V8 gate ve_tudo' as teste,
       count(*) as com_gate, 2 as esperado
from pg_views
where schemaname='public' and viewname in ('v_mp_fisico','v_produto_acab_fisico')
  and definition ilike '%ve_tudo%';
