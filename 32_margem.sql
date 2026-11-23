-- 32_margem.sql  (idempotente / reaplicavel)
-- KPI de MARGEM (fase 1): preco de venda por cliente + impostos -> margem.
-- Margem = preco_cliente - resultado_final, onde (COM nota):
--   subtotal1   = custo / (1 - pis_cofins%)        (PIS/COFINS "por dentro")
--   resultado   = subtotal1 / (1 - icms%)          (ICMS da UF do cliente, "por dentro")
--   (IPI NAO reduz margem — e repassado ao cliente; mostrado so como informativo)
-- SEM nota -> todos os impostos zeram -> resultado = custo.
--
-- Tudo ADITIVO e SENSIVEL (leitura/escrita gestor/editor). NAO toca producao/painel.
-- Depende de: 31_ (custo), 13_ (produtos), e da tabela clientes (legada) por codigo.

-- =====================================================================
-- A) CLIENTES FISCAIS (import por UF) — tabela PROPRIA (nao e tocada pelo upload,
--    que substitui pedidos_abertos/pcp/faturamento). A UF aponta a aliquota de ICMS.
-- =====================================================================
create table if not exists public.clientes_fiscal (
  cliente_codigo text primary key,
  nome           text,
  uf             text,
  atualizado_em  timestamptz not null default now()
);
-- UF em formato valido (2 maiusculas) ou nulo — defesa extra (alem da validacao no app)
do $$ begin
  if not exists (select 1 from pg_constraint where conname='clientes_fiscal_uf_chk') then
    alter table public.clientes_fiscal add constraint clientes_fiscal_uf_chk check (uf is null or uf ~ '^[A-Z]{2}$');
  end if;
end $$;

-- =====================================================================
-- B) ICMS por UF de DESTINO (saindo de SP). Ex.: SP=18, PR=12.
-- =====================================================================
create table if not exists public.imposto_uf (
  uf            text primary key,
  icms_pct      numeric not null default 0,
  atualizado_em timestamptz not null default now()
);
do $$ begin
  if not exists (select 1 from pg_constraint where conname='imposto_uf_uf_chk') then
    alter table public.imposto_uf add constraint imposto_uf_uf_chk check (uf ~ '^[A-Z]{2}$');
  end if;
end $$;

-- =====================================================================
-- C) PIS/COFINS global (linha unica) -> em custo_parametros (do 31_).
-- =====================================================================
alter table public.custo_parametros add column if not exists pis_cofins_pct numeric not null default 0;

-- =====================================================================
-- D) PRECO DE VENDA por produto x cliente (um item pode ter varios clientes).
--    com_nota muda os impostos (false = sem nota = impostos zerados).
-- =====================================================================
create table if not exists public.produto_preco_cliente (
  id             bigint generated always as identity primary key,
  produto_codigo text not null references public.produtos(codigo_pa) on delete cascade,
  cliente_codigo text not null,
  preco          numeric not null default 0,
  com_nota       boolean not null default true,
  atualizado_em  timestamptz not null default now(),
  unique (produto_codigo, cliente_codigo)
);

-- =====================================================================
-- E) RLS: dados sensiveis (preco/impostos) -> leitura E escrita gestor/editor.
-- =====================================================================
alter table public.clientes_fiscal        enable row level security;
alter table public.imposto_uf             enable row level security;
alter table public.produto_preco_cliente  enable row level security;

drop policy if exists cf_select on public.clientes_fiscal;
drop policy if exists cf_write  on public.clientes_fiscal;
create policy cf_select on public.clientes_fiscal for select to authenticated using (posso_editar());
create policy cf_write  on public.clientes_fiscal for all    to authenticated using (posso_editar()) with check (posso_editar());

drop policy if exists iu_select on public.imposto_uf;
drop policy if exists iu_write  on public.imposto_uf;
create policy iu_select on public.imposto_uf for select to authenticated using (posso_editar());
create policy iu_write  on public.imposto_uf for all    to authenticated using (posso_editar()) with check (posso_editar());

drop policy if exists ppc_select on public.produto_preco_cliente;
drop policy if exists ppc_write  on public.produto_preco_cliente;
create policy ppc_select on public.produto_preco_cliente for select to authenticated using (posso_editar());
create policy ppc_write  on public.produto_preco_cliente for all    to authenticated using (posso_editar()) with check (posso_editar());

-- =====================================================================
-- FIM DO 32_margem.sql
-- =====================================================================
