'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert');
const C = require('../js/store.js');

const { today, addDays } = C.util;

// Cada teste recebe um store novo (armazenamento em memória isolado).
function novoStore() {
  return C.createStore();
}

function dadosDentista(extra) {
  return Object.assign({
    nome: 'Dra. Helena Duarte',
    funcao: 'Dentista',
    especialidade: 'Clínica Geral',
    registro: 'CRO-SP 12345',
    telefone: '(11) 90000-0000',
    email: 'helena@clinica.com',
    horarioInicio: '08:00',
    horarioFim: '17:00',
  }, extra || {});
}

function dadosRecepcionista(extra) {
  return Object.assign({
    nome: 'Juliana Prado',
    funcao: 'Recepcionista',
    horarioInicio: '08:00',
    horarioFim: '18:00',
  }, extra || {});
}

function criarPaciente(S, nome) {
  return S.addPatient({ nome: nome || 'Paciente Teste' });
}

describe('cadastro de prestadores', () => {
  test('cadastra um Dentista com todos os campos', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    assert.ok(p.id, 'deve gerar id');
    assert.strictEqual(p.nome, 'Dra. Helena Duarte');
    assert.strictEqual(p.funcao, 'Dentista');
    assert.strictEqual(p.especialidade, 'Clínica Geral');
    assert.strictEqual(p.registro, 'CRO-SP 12345');
    assert.strictEqual(p.horarioInicio, '08:00');
    assert.strictEqual(p.horarioFim, '17:00');
    assert.strictEqual(p.ativo, true, 'prestador novo deve ser ativo por padrão');
    assert.strictEqual(S.getProvider(p.id).nome, 'Dra. Helena Duarte');
  });

  test('cadastra uma Recepcionista com horário padrão quando não informado', () => {
    const S = novoStore();
    const p = S.addProvider({ nome: 'Juliana Prado', funcao: 'Recepcionista' });
    assert.strictEqual(p.funcao, 'Recepcionista');
    assert.strictEqual(p.horarioInicio, '08:00');
    assert.strictEqual(p.horarioFim, '18:00');
  });

  test('aceita todas as funções listadas em FUNCOES', () => {
    const S = novoStore();
    C.FUNCOES.forEach((f) => S.addProvider({ nome: 'Pessoa ' + f, funcao: f }));
    assert.strictEqual(S.listProviders().length, C.FUNCOES.length);
  });

  test('rejeita função inválida', () => {
    const S = novoStore();
    assert.throws(() => S.addProvider(dadosDentista({ funcao: 'Faxineiro' })), /Função inválida/);
    assert.throws(() => S.addProvider(dadosDentista({ funcao: '' })), /Função inválida/);
    assert.throws(() => S.addProvider(dadosDentista({ funcao: undefined })), /Função inválida/);
    assert.strictEqual(S.listProviders().length, 0, 'nada deve ser salvo');
  });

  test('rejeita nome vazio ou só com espaços', () => {
    const S = novoStore();
    assert.throws(() => S.addProvider(dadosDentista({ nome: '' })), /Nome do prestador é obrigatório/);
    assert.throws(() => S.addProvider(dadosDentista({ nome: '   ' })), /Nome do prestador é obrigatório/);
    assert.throws(() => S.addProvider({ funcao: 'Dentista' }), /Nome do prestador é obrigatório/);
    assert.strictEqual(S.listProviders().length, 0);
  });

  test('rejeita horário em formato inválido', () => {
    const S = novoStore();
    assert.throws(() => S.addProvider(dadosDentista({ horarioInicio: '8:00' })), /Horário inválido/);
    assert.throws(() => S.addProvider(dadosDentista({ horarioFim: '25:00' })), /Horário inválido/);
    assert.throws(() => S.addProvider(dadosDentista({ horarioFim: '18:61' })), /Horário inválido/);
    assert.throws(() => S.addProvider(dadosDentista({ horarioInicio: 'abc' })), /Horário inválido/);
  });

  test('rejeita horário de início igual ou posterior ao término', () => {
    const S = novoStore();
    assert.throws(() => S.addProvider(dadosDentista({ horarioInicio: '17:00', horarioFim: '08:00' })),
      /Horário de início deve ser anterior/);
    assert.throws(() => S.addProvider(dadosDentista({ horarioInicio: '10:00', horarioFim: '10:00' })),
      /Horário de início deve ser anterior/);
    assert.strictEqual(S.listProviders().length, 0);
  });

  test('rejeita e-mail inválido e aceita e-mail válido', () => {
    const S = novoStore();
    ['sem-arroba.com', 'a@b', 'a b@c.com', '@dominio.com'].forEach((email) => {
      assert.throws(() => S.addProvider(dadosDentista({ email })), /E-mail inválido/, 'email: ' + email);
    });
    assert.strictEqual(S.listProviders().length, 0);
    const ok = S.addProvider(dadosDentista({ email: 'ok@clinica.com.br' }));
    assert.strictEqual(ok.email, 'ok@clinica.com.br');
  });

  test('e-mail vazio é permitido (campo opcional)', () => {
    const S = novoStore();
    const p = S.addProvider(dadosRecepcionista({ email: '' }));
    assert.strictEqual(p.email, '');
  });
});

describe('edição de prestadores', () => {
  test('updateProvider altera campos e mantém os não informados', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    S.updateProvider(p.id, { especialidade: 'Endodontia', horarioFim: '19:00' });
    const q = S.getProvider(p.id);
    assert.strictEqual(q.especialidade, 'Endodontia');
    assert.strictEqual(q.horarioFim, '19:00');
    assert.strictEqual(q.nome, 'Dra. Helena Duarte');
    assert.strictEqual(q.horarioInicio, '08:00');
  });

  test('updateProvider valida função, nome, horário e e-mail sem alterar o registro', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    assert.throws(() => S.updateProvider(p.id, { funcao: 'Xyz' }), /Função inválida/);
    assert.throws(() => S.updateProvider(p.id, { nome: '' }), /Nome do prestador é obrigatório/);
    assert.throws(() => S.updateProvider(p.id, { horarioInicio: '18:00' }), /Horário de início deve ser anterior/);
    assert.throws(() => S.updateProvider(p.id, { email: 'invalido' }), /E-mail inválido/);
    const q = S.getProvider(p.id);
    assert.strictEqual(q.funcao, 'Dentista');
    assert.strictEqual(q.nome, 'Dra. Helena Duarte');
    assert.strictEqual(q.horarioInicio, '08:00');
    assert.strictEqual(q.email, 'helena@clinica.com');
  });

  test('updateProvider de id inexistente lança erro', () => {
    const S = novoStore();
    assert.throws(() => S.updateProvider('v999', { nome: 'X' }), /Prestador não encontrado/);
  });
});

describe('ativo/inativo e filtros de listProviders', () => {
  test('filtra por função e por somenteAtivos', () => {
    const S = novoStore();
    const d1 = S.addProvider(dadosDentista({ nome: 'Ana Dentista' }));
    S.addProvider(dadosDentista({ nome: 'Bruno Dentista' }));
    S.addProvider(dadosRecepcionista({ nome: 'Carla Recepção' }));
    S.updateProvider(d1.id, { ativo: false });

    assert.strictEqual(S.listProviders().length, 3);
    assert.strictEqual(S.listProviders({ funcao: 'Dentista' }).length, 2);
    assert.strictEqual(S.listProviders({ funcao: 'Recepcionista' }).length, 1);
    assert.strictEqual(S.listProviders({ somenteAtivos: true }).length, 2);
    const ativos = S.listProviders({ somenteAtivos: true }).map((p) => p.nome);
    assert.ok(!ativos.includes('Ana Dentista'), 'inativo não deve aparecer em somenteAtivos');
    assert.deepStrictEqual(
      S.listProviders({ funcao: 'Dentista', somenteAtivos: true }).map((p) => p.nome),
      ['Bruno Dentista']
    );
  });

  test('lista ordenada por nome (pt-BR)', () => {
    const S = novoStore();
    S.addProvider(dadosRecepcionista({ nome: 'Zélia' }));
    S.addProvider(dadosRecepcionista({ nome: 'Ana' }));
    S.addProvider(dadosRecepcionista({ nome: 'Marcos' }));
    assert.deepStrictEqual(S.listProviders().map((p) => p.nome), ['Ana', 'Marcos', 'Zélia']);
  });

  test('cadastro com ativo: false já nasce inativo e pode ser reativado', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista({ ativo: false }));
    assert.strictEqual(p.ativo, false);
    assert.strictEqual(S.listProviders({ somenteAtivos: true }).length, 0);
    S.updateProvider(p.id, { ativo: true });
    assert.strictEqual(S.getProvider(p.id).ativo, true);
    assert.strictEqual(S.listProviders({ somenteAtivos: true }).length, 1);
  });

  test('profissional inativo não pode receber novo agendamento', () => {
    const S = novoStore();
    const pac = criarPaciente(S);
    const p = S.addProvider(dadosDentista());
    S.updateProvider(p.id, { ativo: false });
    assert.throws(() => S.addAppointment({ patientId: pac.id, providerId: p.id, data: addDays(today(), 3), hora: '09:00' }),
      /Profissional inativo/);
  });
});

describe('remoção de prestadores', () => {
  test('remoção bloqueada quando há consulta futura agendada', () => {
    const S = novoStore();
    const pac = criarPaciente(S);
    const p = S.addProvider(dadosDentista());
    S.addAppointment({ patientId: pac.id, providerId: p.id, data: addDays(today(), 5), hora: '09:00' });
    assert.throws(() => S.removeProvider(p.id), /Prestador possui consultas futuras agendadas/);
    assert.ok(S.getProvider(p.id), 'prestador deve continuar cadastrado');
  });

  test('remoção bloqueada para consulta confirmada para hoje ou futuro', () => {
    const S = novoStore();
    const pac = criarPaciente(S);
    const p = S.addProvider(dadosDentista());
    const a = S.addAppointment({ patientId: pac.id, providerId: p.id, data: today(), hora: '09:00' });
    S.setAppointmentStatus(a.id, 'confirmado');
    assert.throws(() => S.removeProvider(p.id), /consultas futuras agendadas/);
  });

  test('remoção permitida sem consulta futura em aberto', () => {
    const S = novoStore();
    const p = S.addProvider(dadosRecepcionista());
    S.removeProvider(p.id);
    assert.strictEqual(S.getProvider(p.id), null);
    assert.strictEqual(S.listProviders().length, 0);
  });

  test('remoção permitida quando a única consulta futura está cancelada', () => {
    const S = novoStore();
    const pac = criarPaciente(S);
    const p = S.addProvider(dadosDentista());
    const a = S.addAppointment({ patientId: pac.id, providerId: p.id, data: addDays(today(), 5), hora: '09:00' });
    S.setAppointmentStatus(a.id, 'cancelado');
    S.removeProvider(p.id);
    assert.strictEqual(S.getProvider(p.id), null);
  });

  test('remoção de id inexistente lança erro', () => {
    const S = novoStore();
    assert.throws(() => S.removeProvider('v404'), /Prestador não encontrado/);
  });

  test('remoção do prestador apaga suas faltas e preserva as de outros', () => {
    const S = novoStore();
    const p1 = S.addProvider(dadosDentista({ nome: 'Dr. A' }));
    const p2 = S.addProvider(dadosDentista({ nome: 'Dr. B' }));
    S.addProviderAbsence({ providerId: p1.id, data: addDays(today(), -10), motivo: 'Atestado' });
    S.addProviderAbsence({ providerId: p1.id, data: addDays(today(), -11) });
    S.addProviderAbsence({ providerId: p2.id, data: addDays(today(), -10) });
    S.removeProvider(p1.id);
    assert.strictEqual(S.listProviderAbsences(p1.id).length, 0);
    assert.strictEqual(S.listProviderAbsences().length, 1);
    assert.strictEqual(S.listProviderAbsences()[0].providerId, p2.id);
    assert.strictEqual(S.providerAbsent(p1.id, addDays(today(), -10)), false);
  });
});

describe('faltas de funcionários', () => {
  test('registra falta e lista por prestador', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    const data = addDays(today(), -3);
    const f = S.addProviderAbsence({ providerId: p.id, data, motivo: 'Consulta médica', justificada: true });
    assert.ok(f.id);
    assert.strictEqual(f.justificada, true);
    assert.strictEqual(f.motivo, 'Consulta médica');
    assert.strictEqual(S.listProviderAbsences(p.id).length, 1);
    assert.strictEqual(S.providerAbsent(p.id, data), true);
    assert.strictEqual(S.providerAbsent(p.id, addDays(data, 1)), false);
  });

  test('falta duplicada na mesma data é recusada', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    const data = addDays(today(), -3);
    S.addProviderAbsence({ providerId: p.id, data });
    assert.throws(() => S.addProviderAbsence({ providerId: p.id, data, motivo: 'outra' }), /Falta já registrada nesta data/);
    assert.strictEqual(S.listProviderAbsences(p.id).length, 1);
  });

  test('mesma data para prestadores diferentes é permitida', () => {
    const S = novoStore();
    const p1 = S.addProvider(dadosDentista({ nome: 'Dr. A' }));
    const p2 = S.addProvider(dadosDentista({ nome: 'Dr. B' }));
    const data = addDays(today(), -3);
    S.addProviderAbsence({ providerId: p1.id, data });
    S.addProviderAbsence({ providerId: p2.id, data });
    assert.strictEqual(S.listProviderAbsences().length, 2);
  });

  test('rejeita falta para prestador inexistente ou data inválida', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    assert.throws(() => S.addProviderAbsence({ providerId: 'v999', data: today() }), /Prestador não encontrado/);
    assert.throws(() => S.addProviderAbsence({ providerId: p.id, data: '2026-13-01' }), /Data inválida/);
    assert.throws(() => S.addProviderAbsence({ providerId: p.id, data: '' }), /Data inválida/);
    assert.strictEqual(S.listProviderAbsences().length, 0);
  });

  test('removeProviderAbsence remove a falta e falha para id inexistente', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    const data = addDays(today(), -3);
    const f = S.addProviderAbsence({ providerId: p.id, data });
    S.removeProviderAbsence(f.id);
    assert.strictEqual(S.providerAbsent(p.id, data), false);
    assert.strictEqual(S.listProviderAbsences().length, 0);
    assert.throws(() => S.removeProviderAbsence(f.id), /Falta não encontrada/);
  });

  test('falta impede novo agendamento do prestador naquele dia', () => {
    const S = novoStore();
    const pac = criarPaciente(S);
    const p = S.addProvider(dadosDentista());
    const data = addDays(today(), 4);
    S.addProviderAbsence({ providerId: p.id, data });
    assert.throws(
      () => S.addAppointment({ patientId: pac.id, providerId: p.id, data, hora: '09:00' }),
      /Profissional com falta registrada nesta data/
    );
    assert.strictEqual(S.listAppointments().length, 0);
  });

  test('falta não impede agendamento em outro dia', () => {
    const S = novoStore();
    const pac = criarPaciente(S);
    const p = S.addProvider(dadosDentista());
    S.addProviderAbsence({ providerId: p.id, data: addDays(today(), 4) });
    const a = S.addAppointment({ patientId: pac.id, providerId: p.id, data: addDays(today(), 5), hora: '09:00' });
    assert.ok(a.id);
  });

  test('falta também zera os horários livres do dia', () => {
    const S = novoStore();
    const p = S.addProvider(dadosDentista());
    const data = addDays(today(), 4);
    assert.ok(S.freeSlots(p.id, data, 30, 30).length > 0);
    S.addProviderAbsence({ providerId: p.id, data });
    assert.deepStrictEqual(S.freeSlots(p.id, data, 30, 30), []);
  });

  test('após remover a falta, o agendamento volta a ser permitido', () => {
    const S = novoStore();
    const pac = criarPaciente(S);
    const p = S.addProvider(dadosDentista());
    const data = addDays(today(), 4);
    const f = S.addProviderAbsence({ providerId: p.id, data });
    S.removeProviderAbsence(f.id);
    const a = S.addAppointment({ patientId: pac.id, providerId: p.id, data, hora: '09:00' });
    assert.ok(a.id);
  });

  test('falta de prestador inexistente em providerAbsent retorna false', () => {
    const S = novoStore();
    assert.strictEqual(S.providerAbsent('v999', today()), false);
  });
});
