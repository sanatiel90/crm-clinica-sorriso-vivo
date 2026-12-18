/* Clínica Sorriso Vivo — núcleo de dados e regras de negócio.
   Funciona no navegador (window.Clinica) e no Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Clinica = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FUNCOES = ['Dentista', 'Recepcionista', 'Auxiliar', 'Administrativo'];
  var STATUS_CONSULTA = ['agendado', 'confirmado', 'em_atendimento', 'concluido', 'faltou', 'cancelado'];
  var METODOS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto'];

  /* ---------- datas (sempre strings locais 'YYYY-MM-DD') ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return toISO(d) === s ? d : null;
  }
  function today() { return toISO(new Date()); }
  function addDays(iso, n) { var d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
  function startOfWeek(iso) { var d = parseISO(iso); var wd = (d.getDay() + 6) % 7; return addDays(iso, -wd); } // segunda
  function endOfWeek(iso) { return addDays(startOfWeek(iso), 6); }
  function startOfMonth(iso) { return iso.slice(0, 8) + '01'; }
  function endOfMonth(iso) { var d = parseISO(iso); return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
  function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t || ''); }
  function toMin(t) { return +t.slice(0, 2) * 60 + +t.slice(3); }
  function round2(n) { return Math.round(n * 100) / 100; }

  /* ---------- armazenamento ---------- */
  function memoryStorage() {
    var m = {};
    return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; } };
  }
  function emptyState() {
    return { seq: 0, patients: [], providers: [], appointments: [], charges: [], providerAbsences: [] };
  }

  function createStore(storage, key) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : memoryStorage());
    key = key || 'sorrisovivo.v1';
    var state;
    try { state = JSON.parse(storage.getItem(key)) || emptyState(); } catch (e) { state = emptyState(); }
    var listeners = [];

    function save() { storage.setItem(key, JSON.stringify(state)); listeners.forEach(function (fn) { fn(); }); }
    function nid(prefix) { state.seq += 1; return prefix + state.seq; }
    function req(cond, msg) { if (!cond) throw new Error(msg); }
    function str(v) { return (v == null ? '' : String(v)).trim(); }
    function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

    var S = {};
    S.onChange = function (fn) { listeners.push(fn); };
    S.reset = function () { state = emptyState(); save(); };
    S.isEmpty = function () { return !state.patients.length && !state.providers.length; };
    S.snapshot = function () { return JSON.parse(JSON.stringify(state)); };

    /* ===== Pacientes (clientes) ===== */
    S.listPatients = function (q) {
      var list = state.patients.slice();
      q = str(q).toLowerCase();
      if (q) list = list.filter(function (p) {
        return (p.nome + ' ' + p.telefone + ' ' + p.cpf + ' ' + p.email).toLowerCase().indexOf(q) >= 0;
      });
      return list.sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
    };
    S.getPatient = function (id) { return byId(state.patients, id); };
    S.addPatient = function (d) {
      var nome = str(d.nome);
      req(nome, 'Nome do cliente é obrigatório');
      if (d.nascimento) req(parseISO(d.nascimento), 'Data de nascimento inválida');
      if (str(d.email)) req(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(str(d.email)), 'E-mail inválido');
      var p = { id: nid('p'), nome: nome, telefone: str(d.telefone), email: str(d.email), cpf: str(d.cpf),
        nascimento: d.nascimento || '', observacoes: str(d.observacoes), criadoEm: today() };
      state.patients.push(p); save(); return p;
    };
    S.updatePatient = function (id, d) {
      var p = byId(state.patients, id); req(p, 'Cliente não encontrado');
      var nome = d.nome !== undefined ? str(d.nome) : p.nome;
      req(nome, 'Nome do cliente é obrigatório');
      if (d.nascimento) req(parseISO(d.nascimento), 'Data de nascimento inválida');
      if (str(d.email)) req(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(str(d.email)), 'E-mail inválido');
      ['telefone', 'email', 'cpf', 'observacoes'].forEach(function (k) { if (d[k] !== undefined) p[k] = str(d[k]); });
      if (d.nascimento !== undefined) p.nascimento = d.nascimento;
      p.nome = nome; save(); return p;
    };
    /* remove o cliente e, em cascata, suas consultas e cobranças */
    S.removePatient = function (id) {
      req(byId(state.patients, id), 'Cliente não encontrado');
      state.patients = state.patients.filter(function (p) { return p.id !== id; });
      state.appointments = state.appointments.filter(function (a) { return a.patientId !== id; });
      state.charges = state.charges.filter(function (c) { return c.patientId !== id; });
      save();
    };
    S.patientStats = function (id, ref) {
      ref = ref || today();
      var appts = state.appointments.filter(function (a) { return a.patientId === id; });
      var faltas = appts.filter(function (a) { return a.status === 'faltou'; }).length;
      var cobr = state.charges.filter(function (c) { return c.patientId === id; });
      var devido = 0, atrasado = 0;
      cobr.forEach(function (c) { var s = S.chargeBalance(c); devido += s; if (s > 0 && c.vencimento < ref) atrasado += s; });
      var concl = appts.filter(function (a) { return a.status === 'concluido'; }).map(function (a) { return a.data; }).sort();
      var fut = appts.filter(function (a) { return a.data >= ref && (a.status === 'agendado' || a.status === 'confirmado'); }).map(function (a) { return a.data; }).sort();
      return { consultas: appts.length, faltas: faltas, saldoDevedor: round2(devido), valorAtrasado: round2(atrasado),
        situacao: atrasado > 0 ? 'pendente' : 'em_dia', ultimaVisita: concl.length ? concl[concl.length - 1] : null,
        proximaConsulta: fut.length ? fut[0] : null };
    };

    /* ===== Prestadores de serviço (dentistas, recepcionistas...) ===== */
    S.listProviders = function (opts) {
      opts = opts || {};
      var list = state.providers.slice();
      if (opts.funcao) list = list.filter(function (p) { return p.funcao === opts.funcao; });
      if (opts.somenteAtivos) list = list.filter(function (p) { return p.ativo; });
      return list.sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
    };
    S.getProvider = function (id) { return byId(state.providers, id); };
    function checkProvider(d, cur) {
      var nome = d.nome !== undefined ? str(d.nome) : (cur ? cur.nome : '');
      var funcao = d.funcao !== undefined ? d.funcao : (cur ? cur.funcao : undefined);
      req(nome, 'Nome do prestador é obrigatório');
      req(FUNCOES.indexOf(funcao) >= 0, 'Função inválida');
      var ini = d.horarioInicio !== undefined ? d.horarioInicio : (cur ? cur.horarioInicio : '08:00');
      var fim = d.horarioFim !== undefined ? d.horarioFim : (cur ? cur.horarioFim : '18:00');
      req(validTime(ini) && validTime(fim), 'Horário inválido');
      req(toMin(ini) < toMin(fim), 'Horário de início deve ser anterior ao de término');
      if (str(d.email)) req(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(str(d.email)), 'E-mail inválido');
      return { nome: nome, funcao: funcao, ini: ini, fim: fim };
    }
    S.addProvider = function (d) {
      var v = checkProvider(d, null);
      var p = { id: nid('v'), nome: v.nome, funcao: v.funcao, especialidade: str(d.especialidade), registro: str(d.registro),
        telefone: str(d.telefone), email: str(d.email), horarioInicio: v.ini, horarioFim: v.fim, ativo: d.ativo !== false };
      state.providers.push(p); save(); return p;
    };
    S.updateProvider = function (id, d) {
      var p = byId(state.providers, id); req(p, 'Prestador não encontrado');
      var v = checkProvider(d, p);
      ['especialidade', 'registro', 'telefone', 'email'].forEach(function (k) { if (d[k] !== undefined) p[k] = str(d[k]); });
      p.nome = v.nome; p.funcao = v.funcao; p.horarioInicio = v.ini; p.horarioFim = v.fim;
      if (d.ativo !== undefined) p.ativo = !!d.ativo;
      save(); return p;
    };
    /* não remove prestador com consultas futuras em aberto */
    S.removeProvider = function (id) {
      req(byId(state.providers, id), 'Prestador não encontrado');
      var abertas = state.appointments.filter(function (a) {
        return a.providerId === id && a.data >= today() && (a.status === 'agendado' || a.status === 'confirmado');
      });
      req(!abertas.length, 'Prestador possui consultas futuras agendadas');
      state.providers = state.providers.filter(function (p) { return p.id !== id; });
      state.providerAbsences = state.providerAbsences.filter(function (f) { return f.providerId !== id; });
      state.appointments.forEach(function (a) { if (a.providerId === id) a.providerId = null; });
      save();
    };

    /* ===== Faltas de funcionários ===== */
    S.listProviderAbsences = function (providerId) {
      return state.providerAbsences.filter(function (f) { return !providerId || f.providerId === providerId; })
        .sort(function (a, b) { return a.data < b.data ? 1 : -1; });
    };
    S.addProviderAbsence = function (d) {
      req(byId(state.providers, d.providerId), 'Prestador não encontrado');
      req(parseISO(d.data), 'Data inválida');
      req(!state.providerAbsences.some(function (f) { return f.providerId === d.providerId && f.data === d.data; }), 'Falta já registrada nesta data');
      var f = { id: nid('f'), providerId: d.providerId, data: d.data, motivo: str(d.motivo), justificada: !!d.justificada };
      state.providerAbsences.push(f); save(); return f;
    };
    S.removeProviderAbsence = function (id) {
      req(byId(state.providerAbsences, id), 'Falta não encontrada');
      state.providerAbsences = state.providerAbsences.filter(function (f) { return f.id !== id; }); save();
    };
    S.providerAbsent = function (providerId, data) {
      return state.providerAbsences.some(function (f) { return f.providerId === providerId && f.data === data; });
    };

    /* ===== Agenda / consultas ===== */
    function inactive(st) { return st === 'cancelado' || st === 'faltou'; }
    function overlaps(a, hora, dur) {
      var s1 = toMin(a.hora), e1 = s1 + a.duracao, s2 = toMin(hora), e2 = s2 + dur;
      return s1 < e2 && s2 < e1;
    }
    function checkAppt(d, ignoreId) {
      req(byId(state.patients, d.patientId), 'Cliente não encontrado');
      var prov = byId(state.providers, d.providerId);
      req(prov, 'Profissional não encontrado');
      req(prov.ativo, 'Profissional inativo');
      req(parseISO(d.data), 'Data inválida');
      req(validTime(d.hora), 'Hora inválida');
      var dur = d.duracao === undefined || d.duracao === '' ? 30 : Number(d.duracao);
      req(isFinite(dur) && dur > 0 && dur <= 480, 'Duração inválida');
      var valor = d.valor === undefined || d.valor === '' ? 0 : Number(d.valor);
      req(isFinite(valor) && valor >= 0, 'Valor inválido');
      req(toMin(d.hora) >= toMin(prov.horarioInicio) && toMin(d.hora) + dur <= toMin(prov.horarioFim), 'Fora do expediente do profissional');
      req(!S.providerAbsent(d.providerId, d.data), 'Profissional com falta registrada nesta data');
      var conflito = state.appointments.some(function (a) {
        return a.id !== ignoreId && a.providerId === d.providerId && a.data === d.data && !inactive(a.status) && overlaps(a, d.hora, dur);
      });
      req(!conflito, 'Conflito de horário com outra consulta do profissional');
      return { dur: dur, valor: round2(valor) };
    }
    S.listAppointments = function (f) {
      f = f || {};
      return state.appointments.filter(function (a) {
        return (!f.date || a.data === f.date) && (!f.from || a.data >= f.from) && (!f.to || a.data <= f.to) &&
          (!f.providerId || a.providerId === f.providerId) && (!f.patientId || a.patientId === f.patientId) && (!f.status || a.status === f.status);
      }).sort(function (a, b) { return (a.data + a.hora) < (b.data + b.hora) ? -1 : (a.data + a.hora) > (b.data + b.hora) ? 1 : 0; });
    };
    S.getAppointment = function (id) { return byId(state.appointments, id); };
    S.addAppointment = function (d) {
      var v = checkAppt(d, null);
      var a = { id: nid('a'), patientId: d.patientId, providerId: d.providerId, data: d.data, hora: d.hora, duracao: v.dur,
        procedimento: str(d.procedimento) || 'Consulta', valor: v.valor, status: 'agendado', observacoes: str(d.observacoes) };
      state.appointments.push(a); save(); return a;
    };
    S.updateAppointment = function (id, d) {
      var a = byId(state.appointments, id); req(a, 'Consulta não encontrada');
      var m = { patientId: a.patientId, providerId: a.providerId, data: a.data, hora: a.hora, duracao: a.duracao, valor: a.valor };
      Object.keys(d).forEach(function (k) { if (k in m) m[k] = d[k]; });
      var v = checkAppt(m, id);
      a.patientId = m.patientId; a.providerId = m.providerId; a.data = m.data; a.hora = m.hora; a.duracao = v.dur; a.valor = v.valor;
      if (d.procedimento !== undefined) a.procedimento = str(d.procedimento) || 'Consulta';
      if (d.observacoes !== undefined) a.observacoes = str(d.observacoes);
      save(); return a;
    };
    /* Ao concluir uma consulta com valor > 0, gera automaticamente a cobrança (vencimento = data da consulta). */
    S.setAppointmentStatus = function (id, status) {
      var a = byId(state.appointments, id); req(a, 'Consulta não encontrada');
      req(STATUS_CONSULTA.indexOf(status) >= 0, 'Status inválido');
      a.status = status;
      if (status === 'concluido' && a.valor > 0 && !state.charges.some(function (c) { return c.appointmentId === id; })) {
        state.charges.push({ id: nid('c'), patientId: a.patientId, appointmentId: id, descricao: a.procedimento,
          valor: a.valor, vencimento: a.data, pagamentos: [] });
      }
      save(); return a;
    };
    S.markNoShow = function (id) { return S.setAppointmentStatus(id, 'faltou'); };
    S.removeAppointment = function (id) {
      req(byId(state.appointments, id), 'Consulta não encontrada');
      state.appointments = state.appointments.filter(function (a) { return a.id !== id; });
      state.charges.forEach(function (c) { if (c.appointmentId === id) c.appointmentId = null; });
      save();
    };
    /* faltas de clientes (no-show) */
    S.listNoShows = function (f) { f = f || {}; f.status = 'faltou'; return S.listAppointments(f); };
    S.noShowRanking = function () {
      var map = {};
      state.appointments.forEach(function (a) { if (a.status === 'faltou') map[a.patientId] = (map[a.patientId] || 0) + 1; });
      return Object.keys(map).map(function (pid) { return { patient: byId(state.patients, pid), faltas: map[pid] }; })
        .filter(function (r) { return r.patient; }).sort(function (a, b) { return b.faltas - a.faltas || a.patient.nome.localeCompare(b.patient.nome, 'pt-BR'); });
    };
    /* horários livres de um profissional num dia, em blocos de `passo` minutos */
    S.freeSlots = function (providerId, data, duracao, passo) {
      var prov = byId(state.providers, providerId); req(prov, 'Profissional não encontrado');
      duracao = duracao || 30; passo = passo || 30;
      if (!prov.ativo || S.providerAbsent(providerId, data)) return [];
      var out = [], t = toMin(prov.horarioInicio), end = toMin(prov.horarioFim);
      for (; t + duracao <= end; t += passo) {
        var hh = pad(Math.floor(t / 60)) + ':' + pad(t % 60);
        var busy = state.appointments.some(function (a) { return a.providerId === providerId && a.data === data && !inactive(a.status) && overlaps(a, hh, duracao); });
        if (!busy) out.push(hh);
      }
      return out;
    };

    /* ===== Financeiro ===== */
    S.chargeBalance = function (c) {
      var pago = 0; c.pagamentos.forEach(function (p) { pago += p.valor; });
      return round2(Math.max(0, c.valor - pago));
    };
    S.chargePaid = function (c) { return round2(c.valor - S.chargeBalance(c)); };
    /* 'pago' | 'atrasado' (saldo e vencida) | 'a_vencer' */
    S.chargeStatus = function (c, ref) {
      ref = ref || today();
      if (S.chargeBalance(c) <= 0) return 'pago';
      return c.vencimento < ref ? 'atrasado' : 'a_vencer';
    };
    S.listCharges = function (f) {
      f = f || {}; var ref = f.ref || today();
      return state.charges.filter(function (c) {
        return (!f.patientId || c.patientId === f.patientId) && (!f.status || S.chargeStatus(c, ref) === f.status);
      }).sort(function (a, b) { return a.vencimento < b.vencimento ? -1 : a.vencimento > b.vencimento ? 1 : 0; });
    };
    S.getCharge = function (id) { return byId(state.charges, id); };
    S.addCharge = function (d) {
      req(byId(state.patients, d.patientId), 'Cliente não encontrado');
      var valor = Number(d.valor); req(isFinite(valor) && round2(valor) > 0, 'Valor deve ser maior que zero');
      req(parseISO(d.vencimento), 'Vencimento inválido');
      var c = { id: nid('c'), patientId: d.patientId, appointmentId: d.appointmentId || null, descricao: str(d.descricao) || 'Cobrança',
        valor: round2(valor), vencimento: d.vencimento, pagamentos: [] };
      state.charges.push(c); save(); return c;
    };
    S.removeCharge = function (id) {
      req(byId(state.charges, id), 'Cobrança não encontrada');
      state.charges = state.charges.filter(function (c) { return c.id !== id; }); save();
    };
    /* pagamento total ou parcial; não aceita valor acima do saldo */
    S.registerPayment = function (chargeId, d) {
      var c = byId(state.charges, chargeId); req(c, 'Cobrança não encontrada');
      var valor = Number(d.valor); req(isFinite(valor) && round2(valor) > 0, 'Valor do pagamento deve ser maior que zero');
      var data = d.data || today(); req(parseISO(data), 'Data do pagamento inválida');
      req(round2(valor) <= S.chargeBalance(c), 'Pagamento maior que o saldo da cobrança');
      var metodo = d.metodo || 'Pix'; req(METODOS.indexOf(metodo) >= 0, 'Forma de pagamento inválida');
      var p = { id: nid('g'), valor: round2(valor), data: data, metodo: metodo };
      c.pagamentos.push(p); save(); return p;
    };
    /* situação de todos os clientes: em dia x com pendência */
    S.patientBalances = function (ref) {
      ref = ref || today();
      return state.patients.map(function (p) {
        var st = S.patientStats(p.id, ref);
        return { patient: p, saldoDevedor: st.saldoDevedor, valorAtrasado: st.valorAtrasado, situacao: st.situacao };
      }).sort(function (a, b) { return b.valorAtrasado - a.valorAtrasado || a.patient.nome.localeCompare(b.patient.nome, 'pt-BR'); });
    };
    S.pendingSummary = function (ref) {
      var b = S.patientBalances(ref);
      return {
        emDia: b.filter(function (x) { return x.situacao === 'em_dia'; }).length,
        comPendencia: b.filter(function (x) { return x.situacao === 'pendente'; }).length,
        totalAtrasado: round2(b.reduce(function (s, x) { return s + x.valorAtrasado; }, 0)),
        totalAReceber: round2(b.reduce(function (s, x) { return s + x.saldoDevedor; }, 0))
      };
    };

    /* ===== Faturamento (regime de caixa: soma dos pagamentos recebidos) ===== */
    S.revenueBetween = function (from, to) {
      var total = 0;
      state.charges.forEach(function (c) { c.pagamentos.forEach(function (p) { if (p.data >= from && p.data <= to) total += p.valor; }); });
      return round2(total);
    };
    S.revenueDay = function (iso) { return S.revenueBetween(iso, iso); };
    S.revenueWeek = function (iso) { return S.revenueBetween(startOfWeek(iso), endOfWeek(iso)); };
    S.revenueMonth = function (iso) { return S.revenueBetween(startOfMonth(iso), endOfMonth(iso)); };
    /* série para gráfico: granularidade 'day' | 'week' | 'month', terminando em ref, com n pontos */
    S.revenueSeries = function (gran, n, ref) {
      ref = ref || today(); var out = [], i;
      for (i = n - 1; i >= 0; i--) {
        if (gran === 'day') { var d = addDays(ref, -i); out.push({ label: d, from: d, to: d, total: S.revenueDay(d) }); }
        else if (gran === 'week') { var w = addDays(startOfWeek(ref), -7 * i); out.push({ label: w, from: w, to: endOfWeek(w), total: S.revenueWeek(w) }); }
        else if (gran === 'month') {
          var r = parseISO(ref); var m0 = toISO(new Date(r.getFullYear(), r.getMonth() - i, 1));
          out.push({ label: m0.slice(0, 7), from: m0, to: endOfMonth(m0), total: S.revenueMonth(m0) });
        } else throw new Error('Granularidade inválida');
      }
      return out;
    };
    S.dashboard = function (ref) {
      ref = ref || today();
      var hoje = S.listAppointments({ date: ref });
      return {
        faturamentoDia: S.revenueDay(ref), faturamentoSemana: S.revenueWeek(ref), faturamentoMes: S.revenueMonth(ref),
        consultasHoje: hoje.length, faltasHoje: hoje.filter(function (a) { return a.status === 'faltou'; }).length,
        totalClientes: state.patients.length, pendencias: S.pendingSummary(ref)
      };
    };

    /* ===== Dados de demonstração ===== */
    S.seed = function () {
      var t = today(), nomes = [['Ethan Moore', '(11) 91234-5678'], ['Lily Carter', '(11) 98765-4321'], ['Noah Blake', '(11) 93456-7890'],
        ['Mia Foster', '(11) 94567-1234'], ['Ana Souza', '(21) 99876-5432'], ['Carlos Lima', '(31) 98877-6655']];
      var pt = nomes.map(function (n) { return S.addPatient({ nome: n[0], telefone: n[1], email: n[0].split(' ')[0].toLowerCase() + '@email.com' }); });
      var dr1 = S.addProvider({ nome: 'Dra. Helena Duarte', funcao: 'Dentista', especialidade: 'Clínica Geral', registro: 'CRO-SP 12345', horarioInicio: '08:00', horarioFim: '17:00' });
      var dr2 = S.addProvider({ nome: 'Dr. Rafael Mendes', funcao: 'Dentista', especialidade: 'Endodontia', registro: 'CRO-SP 23456', horarioInicio: '10:00', horarioFim: '18:00' });
      var dr3 = S.addProvider({ nome: 'Dra. Priya Nair', funcao: 'Dentista', especialidade: 'Prótese', registro: 'CRO-SP 34567', horarioInicio: '09:00', horarioFim: '17:00' });
      S.addProvider({ nome: 'Juliana Prado', funcao: 'Recepcionista', horarioInicio: '08:00', horarioFim: '18:00' });
      var rows = [[-12, '09:00', 0, dr1, 'Limpeza', 180, 'concluido', 180], [-9, '10:30', 1, dr2, 'Canal', 650, 'concluido', 650],
        [-6, '14:00', 2, dr1, 'Restauração', 320, 'concluido', 100], [-5, '11:00', 3, dr3, 'Consulta', 150, 'concluido', 0],
        [-3, '15:00', 4, dr2, 'Clareamento', 900, 'concluido', 900], [-2, '09:30', 5, dr1, 'Avaliação', 150, 'faltou', 0],
        [-1, '16:00', 0, dr3, 'Coroa', 1240, 'concluido', 744], [0, '09:00', 0, dr1, 'Canal #36', 650, 'em_atendimento', 0],
        [0, '10:30', 1, dr2, 'Restauração #14', 320, 'confirmado', 0], [0, '11:15', 2, dr1, 'Preparo de coroa', 1240, 'confirmado', 0],
        [0, '13:00', 3, dr3, 'Consulta', 150, 'agendado', 0], [2, '10:00', 4, dr1, 'Retorno', 0, 'agendado', 0], [5, '14:30', 5, dr2, 'Avaliação', 150, 'agendado', 0]];
      rows.forEach(function (r) {
        var a = S.addAppointment({ patientId: pt[r[2]].id, providerId: r[3].id, data: addDays(t, r[0]), hora: r[1], duracao: 45, procedimento: r[4], valor: r[5] });
        S.setAppointmentStatus(a.id, r[6]);
        if (r[7] > 0) { var c = S.listCharges({ patientId: pt[r[2]].id }).filter(function (x) { return x.appointmentId === a.id; })[0];
          if (c) S.registerPayment(c.id, { valor: r[7], data: addDays(t, r[0]), metodo: 'Pix' }); }
      });
      S.addCharge({ patientId: pt[5].id, descricao: 'Mensalidade ortodontia', valor: 280, vencimento: addDays(t, -15) });
      S.addCharge({ patientId: pt[4].id, descricao: 'Manutenção aparelho', valor: 120, vencimento: addDays(t, 6) });
      S.addProviderAbsence({ providerId: dr2.id, data: addDays(t, -4), motivo: 'Consulta médica', justificada: true });
    };

    return S;
  }

  return { createStore: createStore, FUNCOES: FUNCOES, STATUS_CONSULTA: STATUS_CONSULTA, METODOS: METODOS,
    util: { toISO: toISO, parseISO: parseISO, today: today, addDays: addDays, startOfWeek: startOfWeek, endOfWeek: endOfWeek,
      startOfMonth: startOfMonth, endOfMonth: endOfMonth } };
});
