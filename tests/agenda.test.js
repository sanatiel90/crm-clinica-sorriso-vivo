'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/store.js');

const DATA = '2027-03-15';

// Cada teste cria um store novo, um paciente e um dentista (08:00-12:00).
function setup() {
  const S = C.createStore();
  const p = S.addPatient({ nome: 'Ana Teste' });
  const d = S.addProvider({ nome: 'Dra. Teste', funcao: 'Dentista', horarioInicio: '08:00', horarioFim: '12:00' });
  return { S, p, d };
}

function appt(S, p, d, extra) {
  return S.addAppointment(Object.assign({ patientId: p.id, providerId: d.id, data: DATA, hora: '09:00', duracao: 30 }, extra || {}));
}

/* ---------- conflito de horário ---------- */

test('conflito: sobreposição parcial no início e no fim da consulta existente', () => {
  const { S, p, d } = setup();
  appt(S, p, d, { hora: '09:00', duracao: 60 }); // 09:00-10:00
  assert.throws(() => appt(S, p, d, { hora: '08:30', duracao: 60 }), /Conflito/); // termina 09:30
  assert.throws(() => appt(S, p, d, { hora: '09:45', duracao: 30 }), /Conflito/); // começa dentro
  assert.throws(() => appt(S, p, d, { hora: '09:10', duracao: 15 }), /Conflito/); // contida
});

test('conflito: horários adjacentes são permitidos', () => {
  const { S, p, d } = setup();
  appt(S, p, d, { hora: '09:00', duracao: 30 }); // 09:00-09:30
  assert.doesNotThrow(() => appt(S, p, d, { hora: '09:30', duracao: 30 })); // começa quando o outro termina
  assert.doesNotThrow(() => appt(S, p, d, { hora: '08:30', duracao: 30 })); // termina quando o outro começa
  assert.equal(S.listAppointments({ date: DATA }).length, 3);
});

test('conflito: consulta cancelada ou faltou não bloqueia o horário', () => {
  const { S, p, d } = setup();
  const a1 = appt(S, p, d, { hora: '09:00' });
  S.setAppointmentStatus(a1.id, 'cancelado');
  assert.doesNotThrow(() => appt(S, p, d, { hora: '09:00' }));
  const a2 = appt(S, p, d, { hora: '10:00' });
  S.markNoShow(a2.id);
  assert.doesNotThrow(() => appt(S, p, d, { hora: '10:00' }));
});

test('conflito: consulta concluída ainda bloqueia o horário', () => {
  const { S, p, d } = setup();
  const a1 = appt(S, p, d, { hora: '09:00' });
  S.setAppointmentStatus(a1.id, 'concluido');
  assert.throws(() => appt(S, p, d, { hora: '09:00' }), /Conflito/);
});

test('conflito: outro profissional ou outra data no mesmo horário não conflita', () => {
  const { S, p, d } = setup();
  const d2 = S.addProvider({ nome: 'Dr. Outro', funcao: 'Dentista', horarioInicio: '08:00', horarioFim: '12:00' });
  appt(S, p, d, { hora: '09:00' });
  assert.doesNotThrow(() => appt(S, p, d2, { hora: '09:00' }));
  assert.doesNotThrow(() => S.addAppointment({ patientId: p.id, providerId: d.id, data: '2027-03-16', hora: '09:00', duracao: 30 }));
});

/* ---------- expediente, profissional, validações ---------- */

test('fora do expediente: antes do início e terminando após o fim', () => {
  const { S, p, d } = setup();
  assert.throws(() => appt(S, p, d, { hora: '07:30' }), /expediente/);
  assert.throws(() => appt(S, p, d, { hora: '11:45', duracao: 30 }), /expediente/); // termina 12:15
  assert.doesNotThrow(() => appt(S, p, d, { hora: '11:30', duracao: 30 })); // termina exatamente 12:00
});

test('profissional inativo não recebe consultas', () => {
  const { S, p, d } = setup();
  S.updateProvider(d.id, { ativo: false });
  assert.throws(() => appt(S, p, d), /inativo/);
  const d2 = S.addProvider({ nome: 'Dr. Inativo', funcao: 'Dentista', ativo: false });
  assert.throws(() => appt(S, p, d2), /inativo/);
});

test('falta registrada do profissional na data impede agendamento', () => {
  const { S, p, d } = setup();
  S.addProviderAbsence({ providerId: d.id, data: DATA, motivo: 'Teste' });
  assert.throws(() => appt(S, p, d), /falta/);
});

test('hora inválida é rejeitada', () => {
  const { S, p, d } = setup();
  for (const hora of ['9:00', '25:00', '24:00', '09:60', '', undefined, 'abc']) {
    assert.throws(() => appt(S, p, d, { hora }), /Hora inválida/, `hora=${hora}`);
  }
});

test('data inválida é rejeitada', () => {
  const { S, p, d } = setup();
  for (const data of ['2027-02-30', '15/03/2027', '2027-3-5', '', undefined]) {
    assert.throws(() => appt(S, p, d, { data }), /Data inválida/, `data=${data}`);
  }
});

test('duração inválida é rejeitada', () => {
  const { S, p, d } = setup();
  for (const duracao of [0, -10, 481, 'abc']) {
    assert.throws(() => appt(S, p, d, { duracao }), /Duração inválida/, `duracao=${duracao}`);
  }
});

test('duração ausente assume 30 minutos', () => {
  const { S, p, d } = setup();
  const a = S.addAppointment({ patientId: p.id, providerId: d.id, data: DATA, hora: '09:00' });
  assert.equal(a.duracao, 30);
});

test('valor negativo ou inválido é rejeitado; valor ausente vira 0', () => {
  const { S, p, d } = setup();
  assert.throws(() => appt(S, p, d, { valor: -1 }), /Valor inválido/);
  assert.throws(() => appt(S, p, d, { valor: 'abc' }), /Valor inválido/);
  assert.equal(appt(S, p, d, { hora: '10:00' }).valor, 0);
});

test('cliente ou profissional inexistente é rejeitado', () => {
  const { S, p, d } = setup();
  assert.throws(() => S.addAppointment({ patientId: 'naoexiste', providerId: d.id, data: DATA, hora: '09:00' }), /Cliente não encontrado/);
  assert.throws(() => S.addAppointment({ patientId: p.id, providerId: 'naoexiste', data: DATA, hora: '09:00' }), /Profissional não encontrado/);
});

/* ---------- listagem, filtros e ordenação ---------- */

test('listAppointments: filtros por data, período, profissional, cliente e status', () => {
  const { S, p, d } = setup();
  const p2 = S.addPatient({ nome: 'Bruno Teste' });
  const d2 = S.addProvider({ nome: 'Dr. Outro', funcao: 'Dentista', horarioInicio: '08:00', horarioFim: '12:00' });
  const a1 = appt(S, p, d, { data: '2027-03-15', hora: '09:00' });
  const a2 = appt(S, p2, d2, { data: '2027-03-15', hora: '10:00' });
  const a3 = appt(S, p2, d, { data: '2027-03-17', hora: '09:00' });
  S.setAppointmentStatus(a2.id, 'confirmado');
  S.setAppointmentStatus(a3.id, 'cancelado');

  assert.deepEqual(S.listAppointments({ date: '2027-03-15' }).map(a => a.id), [a1.id, a2.id]);
  assert.deepEqual(S.listAppointments({ from: '2027-03-15', to: '2027-03-16' }).map(a => a.id), [a1.id, a2.id]);
  assert.deepEqual(S.listAppointments({ from: '2027-03-16' }).map(a => a.id), [a3.id]);
  assert.deepEqual(S.listAppointments({ to: '2027-03-15' }).map(a => a.id), [a1.id, a2.id]);
  assert.deepEqual(S.listAppointments({ providerId: d.id }).map(a => a.id), [a1.id, a3.id]);
  assert.deepEqual(S.listAppointments({ patientId: p2.id }).map(a => a.id), [a2.id, a3.id]);
  assert.deepEqual(S.listAppointments({ status: 'confirmado' }).map(a => a.id), [a2.id]);
  assert.deepEqual(S.listAppointments({ status: 'cancelado', providerId: d.id }).map(a => a.id), [a3.id]);
  assert.deepEqual(S.listAppointments({ date: '2027-03-15', providerId: d2.id }).map(a => a.id), [a2.id]);
  assert.deepEqual(S.listAppointments({ date: '2027-01-01' }), []);
  assert.equal(S.listAppointments().length, 3);
});

test('listAppointments ordena por data e hora, mesmo com inserção fora de ordem', () => {
  const { S, p, d } = setup();
  const a1 = appt(S, p, d, { data: '2027-03-16', hora: '08:00' });
  const a2 = appt(S, p, d, { data: '2027-03-15', hora: '11:00' });
  const a3 = appt(S, p, d, { data: '2027-03-15', hora: '08:30' });
  assert.deepEqual(S.listAppointments().map(a => a.id), [a3.id, a2.id, a1.id]);
});

/* ---------- updateAppointment ---------- */

test('updateAppointment não conflita consigo mesma', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { hora: '09:00', duracao: 60 });
  assert.doesNotThrow(() => S.updateAppointment(a.id, { hora: '09:00', duracao: 60 }));
  assert.doesNotThrow(() => S.updateAppointment(a.id, { hora: '09:15', duracao: 60 })); // desloca, sobrepõe só a si mesma
  assert.doesNotThrow(() => S.updateAppointment(a.id, { procedimento: 'Outro', observacoes: 'x' }));
  const r = S.getAppointment(a.id);
  assert.equal(r.hora, '09:15');
  assert.equal(r.procedimento, 'Outro');
  assert.equal(r.observacoes, 'x');
});

test('updateAppointment: conflito com outra consulta é rejeitado e não altera nada', () => {
  const { S, p, d } = setup();
  const a1 = appt(S, p, d, { hora: '09:00' });
  appt(S, p, d, { hora: '10:00' });
  assert.throws(() => S.updateAppointment(a1.id, { hora: '10:15' }), /Conflito/);
  assert.equal(S.getAppointment(a1.id).hora, '09:00');
});

test('updateAppointment: mover para horário livre e validar expediente', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { hora: '09:00' });
  S.updateAppointment(a.id, { hora: '10:30' });
  assert.equal(S.getAppointment(a.id).hora, '10:30');
  assert.throws(() => S.updateAppointment(a.id, { hora: '11:45' }), /expediente/);
  assert.throws(() => S.updateAppointment(a.id, { data: 'invalida' }), /Data inválida/);
  assert.equal(S.getAppointment(a.id).hora, '10:30');
});

test('updateAppointment: troca de profissional checa conflito no novo profissional', () => {
  const { S, p, d } = setup();
  const d2 = S.addProvider({ nome: 'Dr. Outro', funcao: 'Dentista', horarioInicio: '08:00', horarioFim: '12:00' });
  const a = appt(S, p, d, { hora: '09:00' });
  appt(S, p, d2, { hora: '09:00' });
  assert.throws(() => S.updateAppointment(a.id, { providerId: d2.id }), /Conflito/);
  assert.doesNotThrow(() => S.updateAppointment(a.id, { providerId: d2.id, hora: '10:00' }));
});

/* ---------- status, faltas e ranking ---------- */

test('markNoShow marca como faltou e listNoShows lista só as faltas', () => {
  const { S, p, d } = setup();
  const a1 = appt(S, p, d, { hora: '09:00' });
  const a2 = appt(S, p, d, { hora: '10:00' });
  S.markNoShow(a1.id);
  assert.equal(S.getAppointment(a1.id).status, 'faltou');
  assert.deepEqual(S.listNoShows().map(a => a.id), [a1.id]);
  assert.deepEqual(S.listNoShows({ date: DATA }).map(a => a.id), [a1.id]);
  assert.deepEqual(S.listNoShows({ date: '2027-01-01' }), []);
  assert.equal(S.getAppointment(a2.id).status, 'agendado');
});

test('setAppointmentStatus rejeita status inválido e consulta inexistente', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d);
  assert.throws(() => S.setAppointmentStatus(a.id, 'voando'), /Status inválido/);
  assert.throws(() => S.setAppointmentStatus('naoexiste', 'concluido'), /Consulta não encontrada/);
  assert.equal(S.getAppointment(a.id).status, 'agendado');
});

test('noShowRanking conta faltas por cliente, ordenado do maior para o menor', () => {
  const { S, p, d } = setup();
  const p2 = S.addPatient({ nome: 'Bruno Teste' });
  const p3 = S.addPatient({ nome: 'Carla Teste' });
  const d2 = S.addProvider({ nome: 'Dr. Outro', funcao: 'Dentista', horarioInicio: '08:00', horarioFim: '12:00' });
  S.markNoShow(appt(S, p2, d, { hora: '08:00' }).id);
  S.markNoShow(appt(S, p, d, { hora: '09:00' }).id);
  S.markNoShow(appt(S, p, d, { hora: '10:00' }).id);
  S.markNoShow(appt(S, p, d2, { hora: '08:00', data: '2027-03-20' }).id);
  S.markNoShow(appt(S, p3, d, { hora: '11:00' }).id);
  appt(S, p3, d, { hora: '08:30' }); // agendada, não conta
  const rank = S.noShowRanking();
  assert.deepEqual(rank.map(r => [r.patient.nome, r.faltas]), [
    ['Ana Teste', 3],
    ['Bruno Teste', 1],
    ['Carla Teste', 1],
  ]);
});

test('noShowRanking vazio quando não há faltas', () => {
  const { S, p, d } = setup();
  appt(S, p, d);
  assert.deepEqual(S.noShowRanking(), []);
});

/* ---------- horários livres ---------- */

test('freeSlots: lista horários livres em blocos de 30 min, descontando consultas', () => {
  const { S, p, d } = setup();
  appt(S, p, d, { hora: '09:00', duracao: 30 });
  assert.deepEqual(S.freeSlots(d.id, DATA, 30, 30),
    ['08:00', '08:30', '09:30', '10:00', '10:30', '11:00', '11:30']);
});

test('freeSlots: padrões de duração e passo', () => {
  const { S, p, d } = setup();
  assert.equal(S.freeSlots(d.id, DATA)[0], '08:00');
  assert.equal(S.freeSlots(d.id, DATA).length, 8); // 08:00 até 11:30
  assert.equal(S.freeSlots(d.id, DATA, 60, 60).length, 4); // 08,09,10,11
  assert.equal(S.freeSlots(d.id, DATA, 240, 30).length, 1); // só 08:00
  assert.deepEqual(S.freeSlots(d.id, DATA, 300, 30), []); // maior que o expediente
});

test('freeSlots: consulta cancelada libera o horário; consulta ocupada com duração bloqueia parcialmente', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { hora: '09:00', duracao: 60 }); // 09:00-10:00
  let slots = S.freeSlots(d.id, DATA, 30, 30);
  assert.ok(!slots.includes('09:00') && !slots.includes('09:30'));
  assert.ok(slots.includes('10:00'));
  S.setAppointmentStatus(a.id, 'cancelado');
  assert.ok(S.freeSlots(d.id, DATA, 30, 30).includes('09:00'));
});

test('freeSlots: dia com falta do profissional retorna vazio; profissional inexistente lança erro', () => {
  const { S, d } = setup();
  S.addProviderAbsence({ providerId: d.id, data: DATA, motivo: 'Teste' });
  assert.deepEqual(S.freeSlots(d.id, DATA), []);
  assert.throws(() => S.freeSlots('naoexiste', DATA), /Profissional não encontrado/);
});

/* ---------- cobrança automática na conclusão ---------- */

test('concluir consulta com valor > 0 gera uma cobrança com os dados da consulta', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { valor: 150, procedimento: 'Limpeza' });
  S.setAppointmentStatus(a.id, 'concluido');
  const charges = S.listCharges();
  assert.equal(charges.length, 1);
  assert.equal(charges[0].patientId, p.id);
  assert.equal(charges[0].appointmentId, a.id);
  assert.equal(charges[0].valor, 150);
  assert.equal(charges[0].descricao, 'Limpeza');
  assert.equal(charges[0].vencimento, DATA);
});

test('concluir consulta gera cobrança apenas uma vez, mesmo com reconclusões', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { valor: 150 });
  S.setAppointmentStatus(a.id, 'concluido');
  S.setAppointmentStatus(a.id, 'agendado');
  S.setAppointmentStatus(a.id, 'concluido');
  S.setAppointmentStatus(a.id, 'concluido');
  assert.equal(S.listCharges().filter(c => c.appointmentId === a.id).length, 1);
});

test('concluir consulta com valor 0 não gera cobrança', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { valor: 0 });
  S.setAppointmentStatus(a.id, 'concluido');
  assert.equal(S.listCharges().length, 0);
});

test('outros status (agendado, confirmado, faltou, cancelado) não geram cobrança', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { valor: 150 });
  for (const st of ['confirmado', 'em_atendimento', 'faltou', 'cancelado']) {
    S.setAppointmentStatus(a.id, st);
  }
  assert.equal(S.listCharges().length, 0);
});

test('removeAppointment remove a consulta mas mantém a cobrança já gerada (sem vínculo)', () => {
  const { S, p, d } = setup();
  const a = appt(S, p, d, { valor: 150 });
  S.setAppointmentStatus(a.id, 'concluido');
  S.removeAppointment(a.id);
  assert.equal(S.getAppointment(a.id), null);
  const charges = S.listCharges();
  assert.equal(charges.length, 1);
  assert.equal(charges[0].appointmentId, null);
  assert.throws(() => S.removeAppointment(a.id), /Consulta não encontrada/);
});
