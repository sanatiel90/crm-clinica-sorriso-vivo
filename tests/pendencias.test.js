'use strict';
// Testes do painel de pendências e pagamentos (js/store.js).
// Rodar: node --test tests/pendencias.test.js
const { test, describe } = require('node:test');
const assert = require('node:assert');
const C = require('../js/store.js');

const REF = '2026-06-15';          // data de referência fixa
const ANTES = '2026-06-10';        // vencimento anterior ao REF (atrasado)
const DEPOIS = '2026-06-20';       // vencimento posterior ao REF (a vencer)

// storage em memória explícito (não depende de localStorage global)
function memStorage() {
  const m = {};
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
  };
}

function novoStore() {
  const S = C.createStore(memStorage(), 'test');
  const ana = S.addPatient({ nome: 'Ana Souza', telefone: '(21) 99876-5432' });
  const bruno = S.addPatient({ nome: 'Bruno Lima' });
  return { S, ana, bruno };
}

describe('status de cobrança (chargeStatus)', () => {
  test('vencimento igual ao ref NÃO é atrasado (a_vencer)', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: REF });
    assert.strictEqual(S.chargeStatus(c, REF), 'a_vencer');
  });

  test('vencimento anterior ao ref com saldo é atrasado', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: ANTES });
    assert.strictEqual(S.chargeStatus(c, REF), 'atrasado');
  });

  test('vencimento posterior ao ref é a_vencer', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: DEPOIS });
    assert.strictEqual(S.chargeStatus(c, REF), 'a_vencer');
  });

  test('cobrança quitada é pago mesmo vencida', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: ANTES });
    S.registerPayment(c.id, { valor: 100, data: REF });
    assert.strictEqual(S.chargeStatus(S.getCharge(c.id), REF), 'pago');
  });
});

describe('addCharge: validações', () => {
  const casosValor = [0, -10, NaN, 'abc', undefined, null, Infinity];
  for (const valor of casosValor) {
    test(`valor ${String(valor)} é rejeitado`, () => {
      const { S, ana } = novoStore();
      assert.throws(() => S.addCharge({ patientId: ana.id, valor, vencimento: DEPOIS }), /Valor/);
      assert.strictEqual(S.listCharges().length, 0);
    });
  }

  const casosVenc = ['2026-02-30', '15/06/2026', '', undefined, '2026-6-5'];
  for (const vencimento of casosVenc) {
    test(`vencimento ${String(vencimento)} é rejeitado`, () => {
      const { S, ana } = novoStore();
      assert.throws(() => S.addCharge({ patientId: ana.id, valor: 50, vencimento }), /Vencimento/);
      assert.strictEqual(S.listCharges().length, 0);
    });
  }

  test('cliente inexistente é rejeitado', () => {
    const { S } = novoStore();
    assert.throws(() => S.addCharge({ patientId: 'p999', valor: 50, vencimento: DEPOIS }), /Cliente/);
  });

  test('valor que arredonda para zero (0,001) é rejeitado', () => {
    // round2(0.001) === 0: cobrança de valor zero não faz sentido
    const { S, ana } = novoStore();
    assert.throws(() => S.addCharge({ patientId: ana.id, valor: 0.001, vencimento: DEPOIS }));
  });
});

describe('registerPayment', () => {
  test('pagamento parcial reduz o saldo e mantém a cobrança pendente', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: ANTES });
    S.registerPayment(c.id, { valor: 40, data: REF, metodo: 'Pix' });
    const atual = S.getCharge(c.id);
    assert.strictEqual(S.chargeBalance(atual), 60);
    assert.strictEqual(S.chargePaid(atual), 40);
    assert.strictEqual(S.chargeStatus(atual, REF), 'atrasado');
  });

  test('pagamento acima do saldo é rejeitado e não altera a cobrança', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: DEPOIS });
    S.registerPayment(c.id, { valor: 30, data: REF });
    assert.throws(() => S.registerPayment(c.id, { valor: 70.01, data: REF }), /maior que o saldo/);
    assert.strictEqual(S.chargeBalance(S.getCharge(c.id)), 70);
    assert.strictEqual(S.getCharge(c.id).pagamentos.length, 1);
  });

  for (const valor of [0, -5, NaN, 'abc']) {
    test(`valor ${String(valor)} é rejeitado`, () => {
      const { S, ana } = novoStore();
      const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: DEPOIS });
      assert.throws(() => S.registerPayment(c.id, { valor, data: REF }), /Valor do pagamento/);
      assert.strictEqual(S.getCharge(c.id).pagamentos.length, 0);
    });
  }

  test('forma de pagamento inválida é rejeitada', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: DEPOIS });
    assert.throws(() => S.registerPayment(c.id, { valor: 10, data: REF, metodo: 'Cheque' }), /Forma de pagamento/);
    assert.strictEqual(S.getCharge(c.id).pagamentos.length, 0);
  });

  test('data de pagamento inválida é rejeitada', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: DEPOIS });
    assert.throws(() => S.registerPayment(c.id, { valor: 10, data: '2026-13-01' }), /Data do pagamento/);
  });

  test('método padrão é Pix quando não informado', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: DEPOIS });
    const p = S.registerPayment(c.id, { valor: 10, data: REF });
    assert.strictEqual(p.metodo, 'Pix');
  });

  test('cobrança inexistente é rejeitada', () => {
    const { S } = novoStore();
    assert.throws(() => S.registerPayment('c999', { valor: 10, data: REF }), /Cobrança não encontrada/);
  });
});

describe('removeCharge', () => {
  test('remove a cobrança da lista', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 100, vencimento: DEPOIS });
    S.removeCharge(c.id);
    assert.strictEqual(S.getCharge(c.id), null);
    assert.strictEqual(S.listCharges().length, 0);
  });

  test('remover cobrança inexistente é rejeitado', () => {
    const { S } = novoStore();
    assert.throws(() => S.removeCharge('c999'), /não encontrada/);
  });
});

describe('listCharges com filtros', () => {
  function cenario() {
    const { S, ana, bruno } = novoStore();
    const pagaAtrasada = S.addCharge({ patientId: ana.id, valor: 50, vencimento: ANTES });
    S.registerPayment(pagaAtrasada.id, { valor: 50, data: REF });
    const atrasada = S.addCharge({ patientId: bruno.id, valor: 80, vencimento: ANTES });
    const aVencer = S.addCharge({ patientId: ana.id, valor: 30, vencimento: DEPOIS });
    return { S, ana, bruno, pagaAtrasada, atrasada, aVencer };
  }

  test('filtra por status pago, atrasado e a_vencer', () => {
    const { S, pagaAtrasada, atrasada, aVencer } = cenario();
    const ids = (st) => S.listCharges({ status: st, ref: REF }).map((c) => c.id).sort();
    assert.deepStrictEqual(ids('pago'), [pagaAtrasada.id]);
    assert.deepStrictEqual(ids('atrasado'), [atrasada.id]);
    assert.deepStrictEqual(ids('a_vencer'), [aVencer.id]);
  });

  test('filtra por cliente', () => {
    const { S, ana, bruno } = cenario();
    assert.strictEqual(S.listCharges({ patientId: ana.id, ref: REF }).length, 2);
    assert.strictEqual(S.listCharges({ patientId: bruno.id, ref: REF }).length, 1);
  });

  test('ordena por vencimento crescente', () => {
    const { S } = cenario();
    const venc = S.listCharges({ ref: REF }).map((c) => c.vencimento);
    assert.deepStrictEqual(venc, [...venc].sort());
  });

  test('o mesmo filtro muda conforme a data de referência', () => {
    const { S, aVencer } = cenario();
    // em 21/06, a cobrança com vencimento 20/06 passa a ser atrasada
    const depois = S.listCharges({ status: 'atrasado', ref: '2026-06-21' }).map((c) => c.id);
    assert.ok(depois.includes(aVencer.id));
  });
});

describe('situação dos clientes (em_dia x pendente)', () => {
  test('cliente sem cobranças é em_dia', () => {
    const { S, ana } = novoStore();
    const st = S.patientStats(ana.id, REF);
    assert.strictEqual(st.situacao, 'em_dia');
    assert.strictEqual(st.saldoDevedor, 0);
    assert.strictEqual(st.valorAtrasado, 0);
  });

  test('cliente só com cobrança a vencer é em_dia, mas com saldo devedor', () => {
    const { S, ana } = novoStore();
    S.addCharge({ patientId: ana.id, valor: 120, vencimento: DEPOIS });
    const st = S.patientStats(ana.id, REF);
    assert.strictEqual(st.situacao, 'em_dia');
    assert.strictEqual(st.saldoDevedor, 120);
    assert.strictEqual(st.valorAtrasado, 0);
  });

  test('cliente com cobrança vencida e não paga é pendente', () => {
    const { S, ana } = novoStore();
    S.addCharge({ patientId: ana.id, valor: 120, vencimento: ANTES });
    const st = S.patientStats(ana.id, REF);
    assert.strictEqual(st.situacao, 'pendente');
    assert.strictEqual(st.valorAtrasado, 120);
  });

  test('pagamento parcial de cobrança vencida mantém pendente com valor atrasado reduzido', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 120, vencimento: ANTES });
    S.registerPayment(c.id, { valor: 100, data: REF });
    const st = S.patientStats(ana.id, REF);
    assert.strictEqual(st.situacao, 'pendente');
    assert.strictEqual(st.valorAtrasado, 20);
    assert.strictEqual(st.saldoDevedor, 20);
  });

  test('cliente que quitou a dívida vencida volta a em_dia', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 120, vencimento: ANTES });
    S.registerPayment(c.id, { valor: 120, data: REF });
    assert.strictEqual(S.patientStats(ana.id, REF).situacao, 'em_dia');
  });
});

describe('patientBalances e pendingSummary', () => {
  function cenario() {
    const { S, ana, bruno } = novoStore();
    const carlos = S.addPatient({ nome: 'Carlos Dias' });
    const diana = S.addPatient({ nome: 'Diana Reis' });
    S.addCharge({ patientId: ana.id, valor: 100, vencimento: ANTES });      // atrasado 100
    S.addCharge({ patientId: bruno.id, valor: 300, vencimento: ANTES });    // atrasado 300
    S.addCharge({ patientId: carlos.id, valor: 200, vencimento: ANTES });   // atrasado 200
    S.addCharge({ patientId: carlos.id, valor: 50, vencimento: DEPOIS });   // a vencer 50
    S.addCharge({ patientId: diana.id, valor: 70, vencimento: DEPOIS });    // a vencer 70
    return { S, ana, bruno, carlos, diana };
  }

  test('ordena por valor atrasado decrescente', () => {
    const { S } = cenario();
    const nomes = S.patientBalances(REF).map((b) => b.patient.nome);
    assert.deepStrictEqual(nomes, ['Bruno Lima', 'Carlos Dias', 'Ana Souza', 'Diana Reis']);
  });

  test('empate em valor atrasado ordena por nome', () => {
    const { S, ana, bruno } = novoStore();
    S.addCharge({ patientId: ana.id, valor: 10, vencimento: ANTES });
    S.addCharge({ patientId: bruno.id, valor: 10, vencimento: ANTES });
    const nomes = S.patientBalances(REF).map((b) => b.patient.nome);
    assert.deepStrictEqual(nomes, ['Ana Souza', 'Bruno Lima']);
  });

  test('pendingSummary: contagens e totais', () => {
    const { S } = cenario();
    const r = S.pendingSummary(REF);
    assert.strictEqual(r.comPendencia, 3);      // Ana, Bruno, Carlos
    assert.strictEqual(r.emDia, 1);             // Diana (só a vencer)
    assert.strictEqual(r.totalAtrasado, 600);   // 100 + 300 + 200
    assert.strictEqual(r.totalAReceber, 720);   // 600 + 50 + 70
  });

  test('pendingSummary sem cobranças zera tudo e conta todos em dia', () => {
    const { S } = novoStore();
    assert.deepStrictEqual(S.pendingSummary(REF), { emDia: 2, comPendencia: 0, totalAtrasado: 0, totalAReceber: 0 });
  });
});

describe('precisão de centavos', () => {
  test('0.1 + 0.2 não gera resíduo: cobrança de 0.3 pago em duas parcelas fica quitada', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 0.3, vencimento: ANTES });
    S.registerPayment(c.id, { valor: 0.1, data: REF });
    S.registerPayment(c.id, { valor: 0.2, data: REF });
    const atual = S.getCharge(c.id);
    assert.strictEqual(S.chargeBalance(atual), 0);
    assert.strictEqual(S.chargePaid(atual), 0.3);
    assert.strictEqual(S.chargeStatus(atual, REF), 'pago');
  });

  test('soma de saldos de cobranças 0.1 e 0.2 é exatamente 0.3', () => {
    const { S, ana } = novoStore();
    S.addCharge({ patientId: ana.id, valor: 0.1, vencimento: DEPOIS });
    S.addCharge({ patientId: ana.id, valor: 0.2, vencimento: DEPOIS });
    assert.strictEqual(S.pendingSummary(REF).totalAReceber, 0.3);
  });

  test('pagamento de 0.30 em cobrança de 0.1 + 0.2 (soma) é aceito como total, não acima do saldo', () => {
    const { S, ana } = novoStore();
    const c = S.addCharge({ patientId: ana.id, valor: 0.1 + 0.2, vencimento: DEPOIS });
    assert.doesNotThrow(() => S.registerPayment(c.id, { valor: 0.3, data: REF }));
    assert.strictEqual(S.chargeBalance(S.getCharge(c.id)), 0);
  });
});

describe('createStore().seed()', () => {
  test('em store vazio gera clientes, prestadores, consultas e cobranças coerentes', () => {
    const S = C.createStore(memStorage(), 'seed-test');
    assert.doesNotThrow(() => S.seed());
    assert.ok(S.listPatients().length >= 5, 'deveria haver vários clientes');
    assert.ok(S.listProviders().some((p) => p.funcao === 'Dentista'), 'deveria haver dentista');
    assert.ok(S.listProviders().some((p) => p.funcao === 'Recepcionista'), 'deveria haver recepcionista');
    assert.ok(S.listAppointments().length > 0, 'deveria haver consultas');
    assert.ok(S.listCharges().length > 0, 'deveria haver cobranças');
  });

  test('seed gera ao menos um cliente pendente e um em dia', () => {
    const S = C.createStore(memStorage(), 'seed-test2');
    S.seed();
    const r = S.pendingSummary(C.util.today());
    assert.ok(r.comPendencia >= 1, 'falta cliente pendente');
    assert.ok(r.emDia >= 1, 'falta cliente em dia');
    assert.strictEqual(r.emDia + r.comPendencia, S.listPatients().length);
  });

  test('seed é coerente: saldos nunca negativos e pagamentos não excedem o valor', () => {
    const S = C.createStore(memStorage(), 'seed-test3');
    S.seed();
    for (const c of S.listCharges()) {
      const pago = c.pagamentos.reduce((s, p) => s + p.valor, 0);
      assert.ok(pago <= c.valor + 1e-9, `cobrança ${c.id} paga acima do valor`);
      assert.ok(S.chargeBalance(c) >= 0);
    }
  });
});
