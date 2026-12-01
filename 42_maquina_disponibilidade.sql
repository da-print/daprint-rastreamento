-- 42_maquina_disponibilidade.sql — Fase 2 (OEE / Disponibilidade)
-- Cadastro de HORAS DISPONÍVEIS POR DIA por sub-máquina (turno fixo).
-- Decisões (2026-11-30/12-01): granularidade = sub-máquina; turno fixo (horas/dia
-- constante); dias úteis = seg–sex (regra fixa no cálculo, sem coluna); o SETUP conta
-- como operação na Disponibilidade. Feriados/manutenção programada ficam p/ etapa 2b.
--
-- ADITIVO e idempotente. NÃO altera cálculo/produção/apontamento existentes. Reaplicável.
-- A coluna é operacional (não-sensível): segue a RLS atual de `maquinas_sub`
--   (SELECT p/ authenticated; escrita p/ gestor/editor) — NENHUMA policy nova é precisa,
--   o frontend já edita `maquinas_sub` (ex.: velocidade) por gestor/editor.

alter table public.maquinas_sub
  add column if not exists horas_disp_dia numeric;

-- Guarda de sanidade: 0..24 h/dia (NULL = não cadastrado → fica fora do OEE).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'maquinas_sub_horas_disp_dia_chk'
      and conrelid = 'public.maquinas_sub'::regclass
  ) then
    alter table public.maquinas_sub
      add constraint maquinas_sub_horas_disp_dia_chk
      check (horas_disp_dia is null or (horas_disp_dia >= 0 and horas_disp_dia <= 24));
  end if;
end $$;

comment on column public.maquinas_sub.horas_disp_dia is
  'Horas disponíveis por dia (turno fixo) desta sub-máquina, p/ a Disponibilidade/OEE. '
  'NULL = não cadastrado. Dias úteis (seg–sex) são regra fixa no cálculo do frontend.';
