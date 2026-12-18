'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert');
const C = require('../js/store.js');

const U = C.util;

// storage em memória isolado por store (não depende de localStorage)
function memStorage() {
  const m = {};
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
  };
}

function newStore() {
  return C.createStore(memStorage(), 'test');
}

let seq = 0;
// cria uma cobrança e (opcionalmente) pagamentos: pays = [[valor, dataPagamento], ...]
function charge(S, valor, vencimento, pays = []) {
  seq += 1;
  const p = S.addPatient({ nome: 'Paciente ' + seq });
  const c = S.addCharge({ patientId: p.id, descricao: 'Teste', valor, vencimento });
  pays.forEach(([v, data]) => S.registerPayment(c.id, { valor: v, data, metodo: 'Pix' }));
  return c;
}

describe('utilitários de data', () => {
  test('startOfWeek / endOfWeek: semana de segunda a domingo', () => {
    // 2024-02-29 é quinta-feira
    assert.strictEqual(U.startOfWeek('2024-02-29'), '2024-02-26');
    assert.strictEqual(U.endOfWeek('2024-02-29'), '2024-03-03');
    // segunda e domingo pertencem à mesma semana
    assert.strictEqual(U.startOfWeek('2024-02-26'), '2024-02-26');
    assert.strictEqual(U.endOfWeek('2024-02-26'), '2024-03-03');
    assert.strictEqual(U.startOfWeek('2024-03-03'), '2024-02-26');
    assert.strictEqual(U.endOfWeek('2024-03-03'), '2024-03-03');
  });

  test('startOfWeek / endOfWeek atravessam virada de ano', () => {
    // 2024-12-31 é terça-feira
    assert.strictEqual(U.startOfWeek('2024-12-31'), '2024-12-30');
    assert.strictEqual(U.endOfWeek('2024-12-31'), '2025-01-05');
    // domingo 2025-01-05
    assert.strictEqual(U.startOfWeek('2025-01-05'), '2024-12-30');
  });

  test('startOfMonth / endOfMonth: meses de 28, 29, 30 e 31 dias', () => {
    assert.strictEqual(U.startOfMonth('2024-02-15'), '2024-02-01');
    assert.strictEqual(U.endOfMonth('2024-02-15'), '2024-02-29'); // bissexto
    assert.strictEqual(U.endOfMonth('2023-02-15'), '2023-02-28'); // não bissexto
    assert.strictEqual(U.endOfMonth('2024-04-10'), '2024-04-30');
    assert.strictEqual(U.endOfMonth('2024-01-31'), '2024-01-31');
    assert.strictEqual(U.endOfMonth('2024-12-10'), '2024-12-31');
    assert.strictEqual(U.startOfMonth('2024-12-31'), '2024-12-01');
  });

  test('addDays: virada de mês, de ano e ano bissexto', () => {
    assert.strictEqual(U.addDays('2024-02-28', 1), '2024-02-29');
    assert.strictEqual(U.addDays('2024-02-29', 1), '2024-03-01');
    assert.strictEqual(U.addDays('2023-02-28', 1), '2023-03-01');
    assert.strictEqual(U.addDays('2023-12-31', 1), '2024-01-01');
    assert.strictEqual(U.addDays('2024-01-01', -1), '2023-12-31');
    assert.strictEqual(U.addDays('2024-03-01', -1), '2024-02-29');
    assert.strictEqual(U.addDays('2024-02-29', 0), '2024-02-29');
    assert.strictEqual(U.addDays('2024-01-15', -7 * 3), '2023-12-25');
  });

  test('parseISO: aceita datas válidas e rejeita inválidas (incluindo 29/02 em ano não bissexto)', () => {
    assert.ok(U.parseISO('2024-02-29') instanceof Date);
    assert.strictEqual(U.parseISO('2023-02-29'), null);
    assert.strictEqual(U.parseISO('2024-13-01'), null);
    assert.strictEqual(U.parseISO('2024-02-30'), null);
    assert.strictEqual(U.parseISO('24-02-10'), null);
    assert.strictEqual(U.parseISO(''), null);
    assert.strictEqual(U.parseISO(undefined), null);
  });

  test('toISO round-trip com parseISO', () => {
    assert.strictEqual(U.toISO(U.parseISO('2024-02-29')), '2024-02-29');
  });
});

describe('faturamento por dia (regime de caixa)', () => {
  test('revenueDay soma apenas pagamentos com data exatamente no dia', () => {
    const S = newStore();
    charge(S, 200, '2024-02-10', [[100, '2024-02-28'], [50, '2024-02-29'], [30, '2024-03-01']]);
    assert.strictEqual(S.revenueDay('2024-02-28'), 100);
    assert.strictEqual(S.revenueDay('2024-02-29'), 50);
    assert.strictEqual(S.revenueDay('2024-03-01'), 30);
    assert.strictEqual(S.revenueDay('2024-02-27'), 0);
  });

  test('regime de caixa: conta pela data do pagamento, não pelo vencimento da cobrança', () => {
    const S = newStore();
    charge(S, 300, '2024-01-05', [[300, '2024-02-29']]);
    assert.strictEqual(S.revenueDay('2024-01-05'), 0);
    assert.strictEqual(S.revenueDay('2024-02-29'), 300);
  });

  test('pagamento parcial: cada parcela conta no seu dia', () => {
    const S = newStore();
    const c = charge(S, 300, '2024-02-01');
    S.registerPayment(c.id, { valor: 100, data: '2024-02-10' });
    S.registerPayment(c.id, { valor: 50, data: '2024-02-29' });
    assert.strictEqual(S.revenueDay('2024-02-10'), 100);
    assert.strictEqual(S.revenueDay('2024-02-29'), 50);
    assert.strictEqual(S.revenueMonth('2024-02-15'), 150);
    assert.strictEqual(S.chargeBalance(S.getCharge(c.id)), 150);
  });

  test('cobranças não pagas não contam', () => {
    const S = newStore();
    charge(S, 500, '2024-02-29');
    charge(S, 80, '2024-02-10', [[80, '2024-02-15']]);
    assert.strictEqual(S.revenueDay('2024-02-29'), 0);
    assert.strictEqual(S.revenueMonth('2024-02-29'), 80);
    assert.strictEqual(S.revenueWeek('2024-02-29'), 0); // pagamento de 15/02 é de outra semana
  });

  test('valores decimais são arredondados corretamente (0,1 + 0,2 = 0,3)', () => {
    const S = newStore();
    charge(S, 1, '2024-02-29', [[0.1, '2024-02-29'], [0.2, '2024-02-29']]);
    assert.strictEqual(S.revenueDay('2024-02-29'), 0.3);
  });
});

describe('faturamento por semana (segunda a domingo)', () => {
  test('bordas: domingo anterior e segunda seguinte ficam de fora', () => {
    const S = newStore();
    charge(S, 1000, '2024-02-01', [
      [10, '2024-02-25'], // domingo anterior
      [20, '2024-02-26'], // segunda (início)
      [30, '2024-03-03'], // domingo (fim)
      [40, '2024-03-04'], // segunda seguinte
    ]);
    assert.strictEqual(S.revenueWeek('2024-02-29'), 50);
    assert.strictEqual(S.revenueWeek('2024-02-26'), 50);
    assert.strictEqual(S.revenueWeek('2024-03-03'), 50);
    assert.strictEqual(S.revenueWeek('2024-03-04'), 40);
    assert.strictEqual(S.revenueWeek('2024-02-25'), 10);
  });

  test('semana atravessa a virada de ano', () => {
    const S = newStore();
    charge(S, 1000, '2024-12-01', [[100, '2024-12-29'], [200, '2024-12-30'], [300, '2025-01-05'], [400, '2025-01-06']]);
    assert.strictEqual(S.revenueWeek('2025-01-01'), 500);
    assert.strictEqual(S.revenueWeek('2024-12-30'), 500);
  });
});

describe('faturamento por mês', () => {
  test('bordas de mês: 31/01 e 01/03 ficam fora de fevereiro de 2024', () => {
    const S = newStore();
    charge(S, 1000, '2024-01-01', [
      [1, '2024-01-31'],
      [2, '2024-02-01'],
      [4, '2024-02-29'], // último dia de fevereiro bissexto
      [8, '2024-03-01'],
    ]);
    assert.strictEqual(S.revenueMonth('2024-02-15'), 6);
    assert.strictEqual(S.revenueMonth('2024-01-15'), 1);
    assert.strictEqual(S.revenueMonth('2024-03-15'), 8);
  });

  test('fevereiro de 2023 (não bissexto) termina em 28', () => {
    const S = newStore();
    charge(S, 1000, '2023-02-01', [[5, '2023-02-28'], [7, '2023-03-01']]);
    assert.strictEqual(S.revenueMonth('2023-02-10'), 5);
  });

  test('virada de ano: dezembro e janeiro são meses separados', () => {
    const S = newStore();
    charge(S, 1000, '2024-12-01', [[10, '2024-12-31'], [20, '2025-01-01']]);
    assert.strictEqual(S.revenueMonth('2024-12-31'), 10);
    assert.strictEqual(S.revenueMonth('2025-01-01'), 20);
  });
});

describe('revenueBetween', () => {
  test('intervalo inclusivo nas duas pontas e soma de vários pacientes', () => {
    const S = newStore();
    charge(S, 100, '2024-02-01', [[10, '2024-02-10']]);
    charge(S, 100, '2024-02-01', [[25, '2024-02-20']]);
    charge(S, 100, '2024-02-01', [[5, '2024-02-21']]);
    assert.strictEqual(S.revenueBetween('2024-02-10', '2024-02-20'), 35);
    assert.strictEqual(S.revenueBetween('2024-02-11', '2024-02-19'), 0);
  });
});

describe('revenueSeries', () => {
  test('granularidade day: n pontos em ordem cronológica terminando em ref', () => {
    const S = newStore();
    charge(S, 500, '2024-02-01', [[10, '2024-02-28'], [20, '2024-02-29'], [40, '2024-03-01']]);
    const s = S.revenueSeries('day', 3, '2024-03-01');
    assert.strictEqual(s.length, 3);
    assert.deepStrictEqual(s.map((x) => x.label), ['2024-02-28', '2024-02-29', '2024-03-01']);
    assert.deepStrictEqual(s.map((x) => x.total), [10, 20, 40]);
    assert.strictEqual(s[0].from, '2024-02-28');
    assert.strictEqual(s[0].to, '2024-02-28');
  });

  test('granularidade week: pontos são segundas-feiras com from/to de segunda a domingo', () => {
    const S = newStore();
    charge(S, 500, '2024-01-01', [[7, '2024-02-12'], [11, '2024-02-19'], [13, '2024-02-26'], [17, '2024-03-03']]);
    const s = S.revenueSeries('week', 3, '2024-02-29'); // quinta
    assert.deepStrictEqual(s.map((x) => x.label), ['2024-02-12', '2024-02-19', '2024-02-26']);
    assert.deepStrictEqual(s.map((x) => x.to), ['2024-02-18', '2024-02-25', '2024-03-03']);
    assert.deepStrictEqual(s.map((x) => x.total), [7, 11, 30]); // 13 + 17 na última semana
  });

  test('granularidade month: atravessa virada de ano', () => {
    const S = newStore();
    charge(S, 500, '2023-11-01', [[1, '2023-12-15'], [2, '2024-01-15'], [4, '2024-02-15']]);
    const s = S.revenueSeries('month', 3, '2024-02-29');
    assert.deepStrictEqual(s.map((x) => x.label), ['2023-12', '2024-01', '2024-02']);
    assert.deepStrictEqual(s.map((x) => x.from), ['2023-12-01', '2024-01-01', '2024-02-01']);
    assert.deepStrictEqual(s.map((x) => x.to), ['2023-12-31', '2024-01-31', '2024-02-29']);
    assert.deepStrictEqual(s.map((x) => x.total), [1, 2, 4]);
  });

  test('granularidade month com ref em janeiro não gera mês inválido', () => {
    const S = newStore();
    const s = S.revenueSeries('month', 4, '2024-01-31');
    assert.deepStrictEqual(s.map((x) => x.label), ['2023-10', '2023-11', '2023-12', '2024-01']);
  });

  test('n = 1 retorna apenas o período de ref', () => {
    const S = newStore();
    charge(S, 100, '2024-02-01', [[9, '2024-02-29']]);
    const s = S.revenueSeries('day', 1, '2024-02-29');
    assert.strictEqual(s.length, 1);
    assert.strictEqual(s[0].total, 9);
  });

  test('granularidade inválida lança erro', () => {
    const S = newStore();
    assert.throws(() => S.revenueSeries('year', 3, '2024-02-29'), /Granularidade inválida/);
    assert.throws(() => S.revenueSeries('', 3, '2024-02-29'), /Granularidade inválida/);
    assert.throws(() => S.revenueSeries(undefined, 3, '2024-02-29'), /Granularidade inválida/);
  });

  test('soma da série é coerente com revenueBetween no mesmo intervalo', () => {
    const S = newStore();
    charge(S, 1000, '2024-01-01', [
      [10, '2024-01-03'], [20, '2024-01-31'], [30, '2024-02-01'], [40, '2024-02-18'],
      [50, '2024-02-25'], [60, '2024-02-29'], [70, '2024-03-02'],
    ]);
    ['day', 'week', 'month'].forEach((gran) => {
      const s = S.revenueSeries(gran, 4, '2024-02-29');
      const soma = s.reduce((acc, x) => acc + x.total, 0);
      const total = S.revenueBetween(s[0].from, s[s.length - 1].to);
      assert.strictEqual(Math.round(soma * 100) / 100, total, 'granularidade ' + gran);
    });
  });

  test('n = 0 retorna lista vazia', () => {
    const S = newStore();
    assert.deepStrictEqual(S.revenueSeries('day', 0, '2024-02-29'), []);
  });
});

describe('dashboard', () => {
  test('dashboard(ref) reporta faturamento de dia, semana e mês coerentes com as funções', () => {
    const S = newStore();
    charge(S, 1000, '2024-02-01', [
      [10, '2024-02-01'], [20, '2024-02-26'], [40, '2024-02-29'], [80, '2024-03-03'], [160, '2024-03-04'],
    ]);
    const d = S.dashboard('2024-02-29');
    assert.strictEqual(d.faturamentoDia, 40);
    assert.strictEqual(d.faturamentoSemana, 140); // 26/02 a 03/03
    assert.strictEqual(d.faturamentoMes, 70); // 01/02 a 29/02: 10+20+40 (03/03 e 04/03 ficam fora)
  });

  test('dashboard usa ref explícito, não o dia atual', () => {
    const S = newStore();
    charge(S, 100, '2020-01-01', [[33, '2020-06-15']]);
    const d = S.dashboard('2020-06-15');
    assert.strictEqual(d.faturamentoDia, 33);
    assert.strictEqual(d.faturamentoMes, 33);
    assert.strictEqual(S.dashboard('2020-06-16').faturamentoDia, 0);
  });
});

describe('pagamentos inválidos afetam o faturamento', () => {
  test('pagamento acima do saldo é rejeitado e não entra no faturamento', () => {
    const S = newStore();
    const c = charge(S, 100, '2024-02-01', [[60, '2024-02-10']]);
    assert.throws(() => S.registerPayment(c.id, { valor: 50, data: '2024-02-11' }), /saldo/);
    assert.strictEqual(S.revenueMonth('2024-02-15'), 60);
  });

  test('data de pagamento inválida (29/02 em ano não bissexto) é rejeitada', () => {
    const S = newStore();
    const c = charge(S, 100, '2023-02-01');
    assert.throws(() => S.registerPayment(c.id, { valor: 10, data: '2023-02-29' }), /Data do pagamento inválida/);
    assert.strictEqual(S.revenueMonth('2023-02-15'), 0);
  });
});
