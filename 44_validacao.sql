-- 44_validacao.sql  (somente leitura; roda no SQL Editor ou conector read-only)
-- Confirma que as views existem, expõem SÓ colunas físicas e NÃO vazam nada financeiro.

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
