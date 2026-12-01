// oee.test.mjs — Camada B: fórmulas do OEE/Disponibilidade (fase 2) extraídas do app.html.
// Oráculos independentes p/ kContaDiasUteis (dias úteis seg–sex) e kpiOEE
// (Disponibilidade × Performance × Qualidade por sub-máquina). Sem tocar o app.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractFunctions } from './extract.mjs';
import { APP_HTML } from './load.mjs';

const kNum = (x) => Number(x) || 0;
const kBase = (o) => o._base;        // stub: base operacional pré-calculada no fixture
const fns = extractFunctions(APP_HTML, ['kContaDiasUteis', 'kpiOEE']);
const kContaDiasUteis = new Function(fns.kContaDiasUteis + '\nreturn kContaDiasUteis;')();
const kpiOEE = new Function('kNum', 'kBase', 'kContaDiasUteis', fns.kpiOEE + '\nreturn kpiOEE;')(kNum, kBase, kContaDiasUteis);

const d = (y, m, day) => new Date(y, m - 1, day).getTime(); // mês 1-based

test('kContaDiasUteis: seg–sex = 5, inclui limites', () => {
  // 2026-01-05 é segunda-feira; 01-09 é sexta.
  assert.equal(kContaDiasUteis(d(2026, 1, 5), d(2026, 1, 9)), 5);
});
test('kContaDiasUteis: semana cheia (seg–dom) = 5', () => {
  assert.equal(kContaDiasUteis(d(2026, 1, 5), d(2026, 1, 11)), 5);
});
test('kContaDiasUteis: só fim de semana = 0', () => {
  assert.equal(kContaDiasUteis(d(2026, 1, 10), d(2026, 1, 11)), 0); // sáb+dom
});
test('kContaDiasUteis: um único dia útil = 1', () => {
  assert.equal(kContaDiasUteis(d(2026, 1, 7), d(2026, 1, 7)), 1); // quarta
});

const janela5 = { de: d(2026, 1, 5), ate: d(2026, 1, 9) }; // 5 dias úteis

test('kpiOEE: Disp/Perf/Qual/OEE de uma sub-máquina', () => {
  // horas/dia 8 × 5 dias × 60 = 2400 min disponíveis.
  const dispMap = { 'G||M1': 8 };
  const rows = [{
    grupo: 'G', maquina: 'M1',
    setup_real_min: 100, prod_real_min: 500, // operando = 600 -> disp = 600/2400 = 0.25
    vel_est: 10, qtd_real: 50,               // teórico = 500/60*10 = 83.333 -> perf = 50/83.33 = 0.6
    _base: 40,                                // refugo = 50-40 = 10 -> qual = 40/50 = 0.8
  }];
  const r = kpiOEE(rows, dispMap, janela5);
  assert.equal(r.diasUteis, 5);
  assert.equal(r.subs.length, 1);
  const s = r.subs[0];
  assert.ok(Math.abs(s.disp - 0.25) < 1e-9, 'disp=0.25');
  assert.ok(Math.abs(s.perf - 0.6) < 1e-6, 'perf=0.6');
  assert.ok(Math.abs(s.qual - 0.8) < 1e-9, 'qual=0.8');
  assert.ok(Math.abs(s.oee - 0.12) < 1e-6, 'oee=0.25*0.6*0.8=0.12');
  // geral = mesma sub
  assert.ok(Math.abs(r.geral.oee - 0.12) < 1e-6);
});

test('kpiOEE: sub sem horas cadastradas fica fora (geral null)', () => {
  const rows = [{ grupo: 'G', maquina: 'M1', setup_real_min: 10, prod_real_min: 90, vel_est: 10, qtd_real: 10, _base: 10 }];
  const r = kpiOEE(rows, {}, janela5);
  assert.equal(r.subs.length, 0);
  assert.equal(r.geral, null);
});

test('kpiOEE: cada fator é limitado a 100% no produto (sem OEE > 1)', () => {
  // operando enorme (disp>1), produção > teórico (perf>1) -> fatores capados em 1.
  const dispMap = { 'G||M1': 1 }; // 1h/dia × 5 = 300 min
  const rows = [{ grupo: 'G', maquina: 'M1', setup_real_min: 0, prod_real_min: 600, vel_est: 10, qtd_real: 1000, _base: 1000 }];
  const r = kpiOEE(rows, dispMap, janela5);
  const s = r.subs[0];
  assert.ok(s.disp > 1, 'disp real pode passar de 100%');
  assert.ok(s.oee <= 1, 'OEE nunca passa de 100%');
  assert.ok(Math.abs(s.oee - 1) < 1e-9, 'disp>1,perf>1,qual=1 -> oee capado em 1');
});

test('kpiOEE: período sem dias úteis -> geral null, diasUteis 0', () => {
  const r = kpiOEE([], { 'G||M1': 8 }, { de: d(2026, 1, 10), ate: d(2026, 1, 11) }); // sáb+dom
  assert.equal(r.diasUteis, 0);
  assert.equal(r.geral, null);
});
