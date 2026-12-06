-- 44_demandas_mp_views.sql  (idempotente)
-- Aba "Demandas de MP": o visualizador precisa ver substrato/laminação/ribbon a partir dos
-- pedidos em aberto, mas `materias_primas` e `produto_acabamentos` são restritas a
-- gestor/editor (proteção financeira §20 A1). Estas views expõem APENAS os atributos
-- FÍSICOS necessários para a demanda — NUNCA valor/ICMS/IPI/preço/fornecedor.
--
-- security_invoker FICA NO PADRÃO (false): a view roda com o privilégio do dono (postgres),
-- então o authenticated lê as colunas projetadas mesmo sem acesso à tabela base. É o
-- OPOSTO da v_ordem_materia (que usa security_invoker=true de propósito). Aqui a projeção
-- é a barreira: só colunas físicas entram, logo não há vazamento financeiro.

-- MP — só atributos físicos (sem valor_m2/icms_pct/ipi_pct/preco_kg/valor_rolo/gramatura/
-- setup_m/fornecedor).
create or replace view public.v_mp_fisico as
  select id, nome, tipo, largura_mm, comprimento_m, ativo
  from public.materias_primas;

-- Vínculo produto -> MP de acabamento (sem ocupacao/fita/valor_zinco/geometria de clichê).
create or replace view public.v_produto_acab_fisico as
  select produto_codigo, materia_prima_id
  from public.produto_acabamentos
  where materia_prima_id is not null;

grant select on public.v_mp_fisico to authenticated;
grant select on public.v_produto_acab_fisico to authenticated;

comment on view public.v_mp_fisico is
  'Demandas de MP: atributos FISICOS da MP para todos os papeis (sem dados financeiros). Ver 44_.';
comment on view public.v_produto_acab_fisico is
  'Demandas de MP: vinculo produto->MP de acabamento (apenas ids, sem params de custo). Ver 44_.';
