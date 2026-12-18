'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/store.js');

const REF = '2026-12-18';

function novoProvider(S) {
  return S.addProvider({ nome: 'Dra. Helena Duarte', funcao: 'Dentista', horarioInicio: '08:00', horarioFim: '18:00' });
}

function memStorage() {
  const m = {};
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
  };
}

/* ---------- addPatient: caminho feliz ---------- */

test('addPatient cadastra cliente com campos normalizados', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: '  Ana Souza  ', telefone: ' (21) 99876-5432 ', email: ' ana@email.com ',
    cpf: '123.456.789-00', nascimento: '1990-05-20', observacoes: ' alergia a penicilina ' });
  assert.match(p.id, /^p\d+$/);
  assert.equal(p.nome, 'Ana Souza');
  assert.equal(p.telefone, '(21) 99876-5432');
  assert.equal(p.email, 'ana@email.com');
  assert.equal(p.cpf, '123.456.789-00');
  assert.equal(p.nascimento, '1990-05-20');
  assert.equal(p.observacoes, 'alergia a penicilina');
  assert.match(p.criadoEm, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(S.listPatients().length, 1);
  assert.deepEqual(S.getPatient(p.id), p);
});

test('addPatient aceita apenas o nome (campos opcionais vazios)', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Carlos Lima' });
  assert.equal(p.telefone, '');
  assert.equal(p.email, '');
  assert.equal(p.cpf, '');
  assert.equal(p.nascimento, '');
});

test('ids de clientes são únicos', () => {
  const S = C.createStore();
  const ids = [1, 2, 3, 4].map((i) => S.addPatient({ nome: 'Cliente ' + i }).id);
  assert.equal(new Set(ids).size, 4);
});

/* ---------- addPatient: validações ---------- */

test('addPatient rejeita nome vazio, só espaços ou ausente', () => {
  const S = C.createStore();
  assert.throws(() => S.addPatient({ nome: '' }), /Nome do cliente é obrigatório/);
  assert.throws(() => S.addPatient({ nome: '   ' }), /Nome do cliente é obrigatório/);
  assert.throws(() => S.addPatient({}), /Nome do cliente é obrigatório/);
  assert.equal(S.listPatients().length, 0);
});

test('addPatient rejeita e-mail inválido', () => {
  const S = C.createStore();
  for (const email of ['abc', 'ana@', '@email.com', 'ana@email', 'ana souza@email.com', 'ana@@email.com']) {
    assert.throws(() => S.addPatient({ nome: 'X', email }), /E-mail inválido/, 'deveria rejeitar: ' + email);
  }
  assert.equal(S.listPatients().length, 0);
});

test('addPatient aceita e-mail válido', () => {
  const S = C.createStore();
  assert.equal(S.addPatient({ nome: 'X', email: 'ana.souza+odonto@clinica.com.br' }).email, 'ana.souza+odonto@clinica.com.br');
});

test('addPatient rejeita data de nascimento inválida', () => {
  const S = C.createStore();
  for (const nascimento of ['2024-02-30', '31/01/1990', '1990-13-01', 'abc', '1990-5-20']) {
    assert.throws(() => S.addPatient({ nome: 'X', nascimento }), /Data de nascimento inválida/, 'deveria rejeitar: ' + nascimento);
  }
  assert.equal(S.listPatients().length, 0);
});

test('addPatient aceita data de nascimento vazia ou bissexta válida', () => {
  const S = C.createStore();
  assert.equal(S.addPatient({ nome: 'A', nascimento: '' }).nascimento, '');
  assert.equal(S.addPatient({ nome: 'B', nascimento: '2024-02-29' }).nascimento, '2024-02-29');
});

/* ---------- updatePatient ---------- */

test('updatePatient altera apenas os campos informados e mantém o id', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Ana Souza', telefone: '111', email: 'ana@email.com', cpf: '1' });
  const u = S.updatePatient(p.id, { telefone: ' 222 ', observacoes: 'nova obs' });
  assert.equal(u.id, p.id);
  assert.equal(u.nome, 'Ana Souza');
  assert.equal(u.telefone, '222');
  assert.equal(u.email, 'ana@email.com');
  assert.equal(u.cpf, '1');
  assert.equal(u.observacoes, 'nova obs');
  assert.equal(S.getPatient(p.id).telefone, '222');
});

test('updatePatient troca o nome e permite limpar o e-mail', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Ana', email: 'ana@email.com' });
  const u = S.updatePatient(p.id, { nome: 'Ana Maria', email: '' });
  assert.equal(u.nome, 'Ana Maria');
  assert.equal(u.email, '');
});

test('updatePatient valida nome, e-mail e nascimento sem alterar o cliente', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Ana', email: 'ana@email.com', nascimento: '1990-01-01' });
  assert.throws(() => S.updatePatient(p.id, { nome: '  ' }), /Nome do cliente é obrigatório/);
  assert.throws(() => S.updatePatient(p.id, { email: 'invalido' }), /E-mail inválido/);
  assert.throws(() => S.updatePatient(p.id, { nascimento: '2023-02-29' }), /Data de nascimento inválida/);
  const atual = S.getPatient(p.id);
  assert.equal(atual.nome, 'Ana');
  assert.equal(atual.email, 'ana@email.com');
  assert.equal(atual.nascimento, '1990-01-01');
});

test('updatePatient de cliente inexistente lança erro', () => {
  const S = C.createStore();
  assert.throws(() => S.updatePatient('p999', { nome: 'X' }), /Cliente não encontrado/);
});

test('getPatient de id inexistente retorna null', () => {
  const S = C.createStore();
  assert.equal(S.getPatient('p404'), null);
});

/* ---------- listPatients: busca e ordenação ---------- */

function semeados() {
  const S = C.createStore();
  S.addPatient({ nome: 'Ana Souza', telefone: '(21) 99876-5432', email: 'ana@email.com', cpf: '123.456.789-00' });
  S.addPatient({ nome: 'Lily Carter', telefone: '(11) 98765-4321', email: 'lily@mail.com', cpf: '987.654.321-00' });
  S.addPatient({ nome: 'Carlos Lima', telefone: '(31) 98877-6655', email: 'carlos@mail.com', cpf: '555.111.222-33' });
  return S;
}

test('listPatients sem filtro retorna todos os clientes', () => {
  const S = semeados();
  assert.equal(S.listPatients().length, 3);
  assert.equal(S.listPatients('').length, 3);
  assert.equal(S.listPatients('   ').length, 3);
  assert.equal(S.listPatients(undefined).length, 3);
});

test('listPatients busca por nome (ignorando maiúsculas e acentos parciais)', () => {
  const S = semeados();
  assert.deepEqual(S.listPatients('ana').map((p) => p.nome), ['Ana Souza']);
  assert.deepEqual(S.listPatients('CARTER').map((p) => p.nome), ['Lily Carter']);
  assert.deepEqual(S.listPatients('  lima ').map((p) => p.nome), ['Carlos Lima']);
});

test('listPatients busca por telefone', () => {
  const S = semeados();
  assert.deepEqual(S.listPatients('98765').map((p) => p.nome), ['Lily Carter']);
  assert.deepEqual(S.listPatients('(31)').map((p) => p.nome), ['Carlos Lima']);
});

test('listPatients busca por CPF (trecho com a mesma formatação)', () => {
  const S = semeados();
  assert.deepEqual(S.listPatients('123.456').map((p) => p.nome), ['Ana Souza']);
  assert.deepEqual(S.listPatients('555.111.222-33').map((p) => p.nome), ['Carlos Lima']);
});

test('listPatients busca também por e-mail e retorna vazio sem correspondência', () => {
  const S = semeados();
  assert.deepEqual(S.listPatients('lily@').map((p) => p.nome), ['Lily Carter']);
  assert.deepEqual(S.listPatients('inexistente'), []);
});

test('listPatients ordena alfabeticamente por nome (pt-BR) sem alterar a ordem de inserção no estado', () => {
  const S = C.createStore();
  ['Carlos Lima', 'ana Souza', 'Bruno Alves', 'Émerson Dias'].forEach((n) => S.addPatient({ nome: n }));
  const nomes = S.listPatients().map((p) => p.nome);
  assert.deepEqual(nomes, ['ana Souza', 'Bruno Alves', 'Carlos Lima', 'Émerson Dias']);
  // segunda chamada deve gerar a mesma ordem (não pode depender de estado mutado)
  assert.deepEqual(S.listPatients().map((p) => p.nome), nomes);
  assert.equal(S.snapshot().patients[0].nome, 'Carlos Lima');
});

test('listPatients retorna cópia: mutar o array devolvido não afeta o estado', () => {
  const S = semeados();
  S.listPatients().pop();
  assert.equal(S.listPatients().length, 3);
});

/* ---------- removePatient com cascata ---------- */

test('removePatient remove consultas e cobranças do cliente em cascata', () => {
  const S = C.createStore();
  const dr = novoProvider(S);
  const ana = S.addPatient({ nome: 'Ana' });
  const lily = S.addPatient({ nome: 'Lily' });

  const aAna = S.addAppointment({ patientId: ana.id, providerId: dr.id, data: '2026-03-02', hora: '09:00', valor: 200 });
  S.setAppointmentStatus(aAna.id, 'concluido'); // gera cobrança automática
  const aLily = S.addAppointment({ patientId: lily.id, providerId: dr.id, data: '2026-03-02', hora: '10:00', valor: 150 });
  S.setAppointmentStatus(aLily.id, 'concluido');
  S.addCharge({ patientId: ana.id, descricao: 'Mensalidade', valor: 80, vencimento: '2026-04-10' });
  S.addCharge({ patientId: lily.id, descricao: 'Manutenção', valor: 60, vencimento: '2026-04-10' });
  assert.equal(S.listCharges().length, 4);

  S.removePatient(ana.id);

  assert.equal(S.getPatient(ana.id), null);
  assert.equal(S.listAppointments({ patientId: ana.id }).length, 0);
  assert.equal(S.listCharges({ patientId: ana.id }).length, 0);
  assert.equal(S.getAppointment(aAna.id), null);
  assert.equal(S.listAppointments().length, 1);
  assert.equal(S.listCharges().length, 2);
  assert.ok(S.listCharges().every((c) => c.patientId === lily.id));
  assert.equal(S.getPatient(lily.id).nome, 'Lily');
});

test('removePatient de cliente inexistente lança erro', () => {
  const S = C.createStore();
  assert.throws(() => S.removePatient('p1'), /Cliente não encontrado/);
});

test('removePatient não apaga o prestador nem as faltas de funcionários', () => {
  const S = C.createStore();
  const dr = novoProvider(S);
  const ana = S.addPatient({ nome: 'Ana' });
  S.addProviderAbsence({ providerId: dr.id, data: '2026-03-02', motivo: 'x' });
  S.removePatient(ana.id);
  assert.ok(S.getProvider(dr.id));
  assert.equal(S.listProviderAbsences(dr.id).length, 1);
});

/* ---------- patientStats ---------- */

test('patientStats de cliente novo retorna zeros e situação em_dia', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Novo' });
  assert.deepEqual(S.patientStats(p.id, REF), {
    consultas: 0, faltas: 0, saldoDevedor: 0, valorAtrasado: 0, situacao: 'em_dia',
    ultimaVisita: null, proximaConsulta: null,
  });
});

test('patientStats calcula consultas, faltas, saldo, atraso e datas', () => {
  const S = C.createStore();
  const dr = novoProvider(S);
  const p = S.addPatient({ nome: 'Ana' });
  const a1 = S.addAppointment({ patientId: p.id, providerId: dr.id, data: '2026-03-01', hora: '09:00', valor: 200 });
  S.setAppointmentStatus(a1.id, 'concluido'); // cobrança 200 vencida em 2026-03-01
  const a2 = S.addAppointment({ patientId: p.id, providerId: dr.id, data: '2026-03-10', hora: '09:00', valor: 0 });
  S.markNoShow(a2.id);
  S.addAppointment({ patientId: p.id, providerId: dr.id, data: '2026-12-20', hora: '09:00', valor: 0 }); // futura, agendada

  const st = S.patientStats(p.id, REF);
  assert.equal(st.consultas, 3);
  assert.equal(st.faltas, 1);
  assert.equal(st.saldoDevedor, 200);
  assert.equal(st.valorAtrasado, 200);
  assert.equal(st.situacao, 'pendente');
  assert.equal(st.ultimaVisita, '2026-03-01');
  assert.equal(st.proximaConsulta, '2026-12-20');
});

test('patientStats volta a em_dia após pagamento total e considera pagamento parcial', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Ana' });
  const c = S.addCharge({ patientId: p.id, valor: 300, vencimento: '2026-11-01' });
  let st = S.patientStats(p.id, REF);
  assert.equal(st.situacao, 'pendente');
  assert.equal(st.valorAtrasado, 300);

  S.registerPayment(c.id, { valor: 100, data: '2026-12-01' });
  st = S.patientStats(p.id, REF);
  assert.equal(st.saldoDevedor, 200);
  assert.equal(st.valorAtrasado, 200);

  S.registerPayment(c.id, { valor: 200, data: '2026-12-02' });
  st = S.patientStats(p.id, REF);
  assert.equal(st.saldoDevedor, 0);
  assert.equal(st.valorAtrasado, 0);
  assert.equal(st.situacao, 'em_dia');
});

test('patientStats não considera como atrasada cobrança com vencimento hoje', () => {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Ana' });
  S.addCharge({ patientId: p.id, valor: 90, vencimento: REF });
  const st = S.patientStats(p.id, REF);
  assert.equal(st.saldoDevedor, 90);
  assert.equal(st.valorAtrasado, 0);
  assert.equal(st.situacao, 'em_dia');
});

/* ---------- persistência ---------- */

test('dados de clientes persistem entre instâncias com o mesmo storage', () => {
  const storage = memStorage();
  const S1 = C.createStore(storage);
  const ana = S1.addPatient({ nome: 'Ana Souza', telefone: '999', email: 'ana@email.com' });
  S1.updatePatient(ana.id, { telefone: '888' });

  const S2 = C.createStore(storage);
  assert.equal(S2.listPatients().length, 1);
  assert.equal(S2.getPatient(ana.id).telefone, '888');
  assert.deepEqual(S2.listPatients('souza').map((p) => p.id), [ana.id]);
});

test('remoção de cliente e cascata persistem', () => {
  const storage = memStorage();
  const S1 = C.createStore(storage);
  const dr = novoProvider(S1);
  const ana = S1.addPatient({ nome: 'Ana' });
  const lily = S1.addPatient({ nome: 'Lily' });
  const a = S1.addAppointment({ patientId: ana.id, providerId: dr.id, data: '2026-03-02', hora: '09:00', valor: 100 });
  S1.setAppointmentStatus(a.id, 'concluido');
  S1.addCharge({ patientId: lily.id, valor: 50, vencimento: '2026-04-01' });
  S1.removePatient(ana.id);

  const S2 = C.createStore(storage);
  assert.equal(S2.listPatients().length, 1);
  assert.equal(S2.listAppointments().length, 0);
  assert.equal(S2.listCharges().length, 1);
  assert.equal(S2.listCharges()[0].patientId, lily.id);
});

test('contador de ids continua após recarregar: novos clientes não colidem com os antigos', () => {
  const storage = memStorage();
  const S1 = C.createStore(storage);
  const antigo = S1.addPatient({ nome: 'Antigo' });
  const S2 = C.createStore(storage);
  const novo = S2.addPatient({ nome: 'Novo' });
  assert.notEqual(novo.id, antigo.id);
  const S3 = C.createStore(storage);
  assert.equal(S3.listPatients().length, 2);
});

test('storage corrompido não impede a criação do store (inicia vazio)', () => {
  const storage = memStorage();
  storage.setItem('sorrisovivo.v1', '{nao-e-json');
  const S = C.createStore(storage);
  assert.equal(S.listPatients().length, 0);
  S.addPatient({ nome: 'Ana' });
  assert.equal(C.createStore(storage).listPatients().length, 1);
});
