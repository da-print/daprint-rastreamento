-- 44_demandas_mp_views.sql  (idempotente)
-- Aba "Demandas de MP": o visualizador precisa ver substrato/laminação/ribbon a partir dos
-- pedidos em aberto, mas `materias_primas` e `produto_acabamentos` são restritas a
-- gestor/editor (proteção financeira §20 A1). Estas views expõem APENAS os atributos
-- FÍSICOS necessários para a demanda — NUNCA valor/ICMS/IPI/preço/fornecedor.
--
-- security_invoker FICA NO PADRÃO (false): a view roda com o privilégio do dono (postgres),
-- então quem está autorizado lê as colunas projetadas mesmo sem acesso à tabela base. Como
-- isso IGNORA o RLS das tabelas-base (e uma view de 1 tabela é auto-updatable, podendo virar
-- caminho de ESCRITA com o privilégio do dono), a autorização é reposta DENTRO da view e nos
-- grants — defesa em profundidade:
--   (1) WHERE public.ve_tudo()  -> só gestor/editor/visualizador (= escopo de ver_demandas);
--       operador/representante e o anon (sem auth.uid()) recebem ZERO linhas.
--   (2) REVOKE ALL de anon/authenticated/public e GRANT **apenas SELECT** a authenticated ->
--       o anon não tem acesso nenhum (o schema public concede tudo ao anon por padrão em
--       objetos novos do postgres, por isso o revoke é OBRIGATÓRIO) e ninguém escreve pela view.
-- A projeção (só colunas físicas) garante que, mesmo lido, não há dado financeiro.

-- MP — só atributos físicos (sem valor_m2/icms_pct/ipi_pct/preco_kg/valor_rolo/gramatura/
-- setup_m/fornecedor).
create or replace view public.v_mp_fisico as
  select id, nome, tipo, largura_mm, comprimento_m, ativo
  from public.materias_primas
  where public.ve_tudo();

-- Vínculo produto -> MP de acabamento (sem ocupacao/fita/valor_zinco/geometria de clichê).
create or replace view public.v_produto_acab_fisico as
  select produto_codigo, materia_prima_id
  from public.produto_acabamentos
  where materia_prima_id is not null and public.ve_tudo();

-- Grants: tira tudo (inclui o acesso-padrão herdado pelo anon) e devolve só SELECT ao authenticated.
revoke all on public.v_mp_fisico          from anon, authenticated, public;
revoke all on public.v_produto_acab_fisico from anon, authenticated, public;
grant select on public.v_mp_fisico          to authenticated;
grant select on public.v_produto_acab_fisico to authenticated;

comment on view public.v_mp_fisico is
  'Demandas de MP: atributos FISICOS da MP (sem dados financeiros). Gate: WHERE ve_tudo() (gestor/editor/visualizador); anon sem acesso. Ver 44_.';
comment on view public.v_produto_acab_fisico is
  'Demandas de MP: vinculo produto->MP de acabamento (so ids). Gate: WHERE ve_tudo(); anon sem acesso. Ver 44_.';
