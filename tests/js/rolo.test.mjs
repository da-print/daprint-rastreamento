// rolo.test.mjs — Camada B: conversão de apontamento em ROLOS (troqueladoras).
// Extrai as funções REAIS do app.html e valida a apropriação rolo -> etiquetas -> metros.
// Oráculo independente: etiq = rolos*epr + parcial ; metros = (etiq/carreiras)*passo/1000.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const app = loadApp();
const { rolosParaEtiq, rolosParaMetros, metrosParaRolos } = app;

function etiqOraculo(r, p, epr) { return r * epr + p; }
function metrosOraculo(r, p, epr, carr, passo) {
  const etiq = r * epr + p;
  const c = Math.max(1, carr);
  return (etiq > 0 && passo > 0) ? (etiq / c) * passo / 1000 : 0;
}

test('rolosParaEtiq: rolos cheios + parcial', () => {
  assert.equal(rolosParaEtiq(3, 250, 500), 1750);
  assert.equal(rolosParaEtiq(3, 0, 500), 1500);
  assert.equal(rolosParaEtiq(0, 250, 500), 250);
  assert.equal(rolosParaEtiq(0, 0, 500), 0);
});

test('rolosParaMetros: caso do usuário (1750 etiq, 3 carreiras, passo 10mm)', () => {
  // 3 rolos de 500 + 1 parcial de 250 = 1750 etiq; 3 carreiras; passo 10mm.
  const m = rolosParaMetros(3, 250, 500, 3, 10);
  assert.equal(m, metrosOraculo(3, 250, 500, 3, 10)); // (1750/3)*10/1000
  assert.ok(Math.abs(m - 5.8333333333) < 1e-6);
});

test('rolosParaMetros: 3 rolos cheios (sem parcial), 3 carreiras', () => {
  const m = rolosParaMetros(3, 0, 500, 3, 10);
  assert.equal(m, metrosOraculo(3, 0, 500, 3, 10)); // (1500/3)*10/1000 = 5
  assert.equal(m, 5);
});

test('rolosParaMetros: 1 carreira (mesma quantidade por rolo)', () => {
  const m = rolosParaMetros(2, 0, 500, 1, 8);
  assert.equal(m, metrosOraculo(2, 0, 500, 1, 8)); // (1000/1)*8/1000 = 8
  assert.equal(m, 8);
});

test('rolosParaMetros: varre rolos/parcial/carreiras/passo contra o oráculo', () => {
  for (const r of [0, 1, 2, 5, 12]) {
    for (const p of [0, 83, 250, 499]) {
      for (const carr of [1, 2, 3, 4]) {
        for (const passo of [5, 8, 10, 12.7]) {
          const epr = 500;
          assert.equal(
            rolosParaMetros(r, p, epr, carr, passo),
            metrosOraculo(r, p, epr, carr, passo),
            `r=${r} p=${p} carr=${carr} passo=${passo}`
          );
        }
      }
    }
  }
});

test('rolosParaMetros: passo 0 ou sem etiquetas => 0 (degrada, não NaN)', () => {
  assert.equal(rolosParaMetros(3, 0, 500, 3, 0), 0);   // passo 0
  assert.equal(rolosParaMetros(0, 0, 500, 3, 10), 0);  // nada apontado
  assert.equal(rolosParaMetros(0, 0, 0, 3, 10), 0);    // epr 0 (produto sem cadastro)
});

test('rolosParaMetros: carreiras 0/negativo é tratado como 1 (sem divisão inválida)', () => {
  assert.equal(rolosParaMetros(2, 0, 500, 0, 10), rolosParaMetros(2, 0, 500, 1, 10));
  assert.equal(rolosParaMetros(2, 0, 500, -3, 10), rolosParaMetros(2, 0, 500, 1, 10));
});

test('metrosParaRolos: inverso exato de rolosParaMetros (rolos cheios)', () => {
  for (const r of [1, 2, 3, 7]) {
    for (const carr of [1, 2, 3]) {
      for (const passo of [8, 10, 12.7]) {
        const epr = 500;
        const m = rolosParaMetros(r, 0, epr, carr, passo);
        assert.ok(Math.abs(metrosParaRolos(m, epr, carr, passo) - r) < 1e-9, `r=${r} carr=${carr} passo=${passo}`);
      }
    }
  }
});

test('metrosParaRolos: parcial vira fração de rolo (1750 etiq = 3,5 rolos)', () => {
  const epr = 500, carr = 3, passo = 10;
  const m = rolosParaMetros(3, 250, epr, carr, passo); // 1750 etiq
  assert.ok(Math.abs(metrosParaRolos(m, epr, carr, passo) - 3.5) < 1e-9);
});

test('metrosParaRolos: passo/epr 0 => 0 (não divide por zero)', () => {
  assert.equal(metrosParaRolos(5, 500, 3, 0), 0);
  assert.equal(metrosParaRolos(5, 0, 3, 10), 0);
});

test('consistência: metros a partir de rolos == metros a partir das etiquetas equivalentes', () => {
  // A relação metros=(etiq/carr)*passo/1000 é a MESMA do estimarEtapa, então apontar
  // em rolos e converter dá exatamente o mesmo metros que o sistema grava hoje.
  const r = 4, p = 125, epr = 500, carr = 2, passo = 9;
  const etiq = rolosParaEtiq(r, p, epr);
  const viaRolo = rolosParaMetros(r, p, epr, carr, passo);
  const viaEtiq = (etiq / carr) * passo / 1000;
  assert.equal(viaRolo, viaEtiq);
});
