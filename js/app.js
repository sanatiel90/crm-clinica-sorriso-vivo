/* Clínica Sorriso Vivo — interface */
(function () {
  'use strict';
  var C = window.Clinica, U = C.util, S = C.createStore();
  var view = document.getElementById('view'), nav = document.getElementById('nav');

  /* ---------- utilidades ---------- */
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { return (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function fdate(iso) { return iso ? iso.split('-').reverse().join('/') : '—'; }
  function wdName(iso, long) { return U.parseISO(iso).toLocaleDateString('pt-BR', { weekday: long ? 'long' : 'short' }).replace('.', ''); }
  function initials(n) { return n.replace(/^(Dr\.|Dra\.)\s*/, '').split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  function avatar(n) { return '<div class="avatar">' + h(initials(n)) + '</div>'; }
  var P = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.6"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', badge: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5 17c.5-2 2-3 4-3s3.5 1 4 3M15 9h3M15 13h3"/>',
    off: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>', money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', alert: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>', check: '<path d="m5 12 5 5 9-10"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  function ic(n) { return '<svg class="i" viewBox="0 0 24 24">' + P[n] + '</svg>'; }

  var STATUS = { agendado: ['Agendado', 't-gray'], confirmado: ['Confirmado', 't-blue'], em_atendimento: ['Em atendimento', 't-ok'],
    concluido: ['Concluído', 't-ok'], faltou: ['Faltou', 't-bad'], cancelado: ['Cancelado', 't-gray'] };
  function stTag(s) { var x = STATUS[s]; return '<span class="tag ' + x[1] + '">' + x[0] + '</span>'; }
  function cTag(c) {
    var s = S.chargeStatus(c);
    return s === 'pago' ? '<span class="tag t-ok">Pago</span>' : s === 'atrasado' ? '<span class="tag t-bad">Atrasado</span>' : '<span class="tag t-warn">A vencer</span>';
  }
  function sitTag(s) { return s === 'em_dia' ? '<span class="tag t-ok">Em dia</span>' : '<span class="tag t-bad">Com pendência</span>'; }

  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  function safe(fn) { try { fn(); } catch (e) { toast(e.message); } }

  /* ---------- modal com formulário ---------- */
  function closeModal() { var m = document.querySelector('.modal-bg'); if (m) m.remove(); }
  function openForm(o) {
    closeModal();
    var bg = document.createElement('div'); bg.className = 'modal-bg';
    var html = '<form class="modal" novalidate><h3>' + h(o.title) + '</h3><div class="err" hidden></div>';
    var i = 0;
    while (i < o.fields.length) {
      var f = o.fields[i], nx = o.fields[i + 1];
      if (f.half && nx && nx.half) { html += '<div class="row2">' + fieldHtml(f) + fieldHtml(nx) + '</div>'; i += 2; }
      else { html += fieldHtml(f); i += 1; }
    }
    html += '<div class="foot"><button type="button" class="btn" data-x>Cancelar</button><button class="btn primary">' + h(o.submit || 'Salvar') + '</button></div></form>';
    bg.innerHTML = html; document.body.appendChild(bg);
    var form = bg.querySelector('form'), err = bg.querySelector('.err');
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) closeModal(); });
    form.querySelector('[data-x]').onclick = closeModal;
    var first = form.querySelector('input,select,textarea'); if (first) first.focus();
    form.onsubmit = function (e) {
      e.preventDefault(); var v = {};
      o.fields.forEach(function (f) { var el = form.elements[f.name]; v[f.name] = f.type === 'checkbox' ? el.checked : el.value; });
      try { o.onSubmit(v); closeModal(); } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    };
  }
  function fieldHtml(f) {
    var v = f.value == null ? '' : f.value, a = 'name="' + f.name + '" id="f_' + f.name + '"';
    var inner;
    if (f.type === 'select') inner = '<select ' + a + '>' + f.options.map(function (op) {
      return '<option value="' + h(op[0]) + '"' + (String(op[0]) === String(v) ? ' selected' : '') + '>' + h(op[1]) + '</option>'; }).join('') + '</select>';
    else if (f.type === 'textarea') inner = '<textarea ' + a + ' rows="3">' + h(v) + '</textarea>';
    else if (f.type === 'checkbox') return '<div class="field"><label><input type="checkbox" ' + a + (v ? ' checked' : '') + '> ' + h(f.label) + '</label></div>';
    else inner = '<input ' + a + ' type="' + (f.type || 'text') + '" value="' + h(v) + '"' + (f.step ? ' step="' + f.step + '"' : '') + (f.placeholder ? ' placeholder="' + h(f.placeholder) + '"' : '') + '>';
    return '<div class="field"><label for="f_' + f.name + '">' + h(f.label) + '</label>' + inner + '</div>';
  }
  function confirmBox(msg, fn) {
    openForm({ title: 'Confirmar', fields: [], submit: 'Confirmar', onSubmit: fn });
    var f = document.querySelector('.modal form'); var p = document.createElement('p'); p.style.marginBottom = '16px'; p.textContent = msg;
    f.insertBefore(p, f.querySelector('.foot'));
  }

  /* ---------- opções ---------- */
  function patientOpts() { return S.listPatients().map(function (p) { return [p.id, p.nome]; }); }
  function dentistOpts(all) { return S.listProviders({ somenteAtivos: true }).filter(function (p) { return all || p.funcao === 'Dentista'; }).map(function (p) { return [p.id, p.nome + ' — ' + p.funcao]; }); }
  function provName(id) { var p = S.getProvider(id); return p ? p.nome : '— removido —'; }
  function patName(id) { var p = S.getPatient(id); return p ? p.nome : '—'; }

  /* ============================ FORMULÁRIOS ============================ */
  function patientForm(p) {
    p = p || {};
    openForm({ title: p.id ? 'Editar cliente' : 'Novo cliente', fields: [
      { name: 'nome', label: 'Nome completo *', value: p.nome },
      { name: 'telefone', label: 'Telefone', value: p.telefone, half: 1 }, { name: 'cpf', label: 'CPF', value: p.cpf, half: 1 },
      { name: 'email', label: 'E-mail', value: p.email, half: 1 }, { name: 'nascimento', label: 'Nascimento', type: 'date', value: p.nascimento, half: 1 },
      { name: 'observacoes', label: 'Observações', type: 'textarea', value: p.observacoes }
    ], onSubmit: function (v) { if (p.id) S.updatePatient(p.id, v); else S.addPatient(v); toast('Cliente salvo'); } });
  }
  function providerForm(p) {
    p = p || {};
    openForm({ title: p.id ? 'Editar prestador' : 'Novo prestador de serviço', fields: [
      { name: 'nome', label: 'Nome *', value: p.nome },
      { name: 'funcao', label: 'Função *', type: 'select', value: p.funcao || 'Dentista', options: C.FUNCOES.map(function (f) { return [f, f]; }), half: 1 },
      { name: 'especialidade', label: 'Especialidade', value: p.especialidade, half: 1 },
      { name: 'registro', label: 'Registro (CRO)', value: p.registro, half: 1 }, { name: 'telefone', label: 'Telefone', value: p.telefone, half: 1 },
      { name: 'email', label: 'E-mail', value: p.email },
      { name: 'horarioInicio', label: 'Início do expediente', type: 'time', value: p.horarioInicio || '08:00', half: 1 },
      { name: 'horarioFim', label: 'Fim do expediente', type: 'time', value: p.horarioFim || '18:00', half: 1 },
      { name: 'ativo', label: 'Ativo', type: 'checkbox', value: p.id ? p.ativo : true }
    ], onSubmit: function (v) { if (p.id) S.updateProvider(p.id, v); else S.addProvider(v); toast('Prestador salvo'); } });
  }
  function apptForm(a, pre) {
    a = a || pre || {};
    if (!S.listPatients().length) return toast('Cadastre um cliente antes de agendar.');
    if (!dentistOpts(true).length) return toast('Cadastre um profissional antes de agendar.');
    openForm({ title: a.id ? 'Editar consulta' : 'Nova consulta', fields: [
      { name: 'patientId', label: 'Cliente *', type: 'select', value: a.patientId, options: patientOpts() },
      { name: 'providerId', label: 'Profissional *', type: 'select', value: a.providerId, options: dentistOpts() },
      { name: 'data', label: 'Data *', type: 'date', value: a.data || U.today(), half: 1 }, { name: 'hora', label: 'Hora *', type: 'time', value: a.hora || '09:00', half: 1 },
      { name: 'duracao', label: 'Duração (min)', type: 'number', value: a.duracao || 30, half: 1 }, { name: 'valor', label: 'Valor (R$)', type: 'number', step: '0.01', value: a.valor || 0, half: 1 },
      { name: 'procedimento', label: 'Procedimento', value: a.procedimento, placeholder: 'Ex.: Limpeza, Canal…' }
    ], onSubmit: function (v) { if (a.id) S.updateAppointment(a.id, v); else S.addAppointment(v); toast('Consulta salva'); } });
  }
  function chargeForm(patientId) {
    if (!S.listPatients().length) return toast('Cadastre um cliente primeiro.');
    openForm({ title: 'Nova cobrança', fields: [
      { name: 'patientId', label: 'Cliente *', type: 'select', value: patientId, options: patientOpts() },
      { name: 'descricao', label: 'Descrição', placeholder: 'Ex.: Mensalidade ortodontia' },
      { name: 'valor', label: 'Valor (R$) *', type: 'number', step: '0.01', half: 1 }, { name: 'vencimento', label: 'Vencimento *', type: 'date', value: U.today(), half: 1 }
    ], onSubmit: function (v) { S.addCharge(v); toast('Cobrança criada'); } });
  }
  function payForm(c) {
    openForm({ title: 'Registrar pagamento — ' + patName(c.patientId), submit: 'Receber', fields: [
      { name: 'valor', label: 'Valor (R$) — saldo ' + money(S.chargeBalance(c)), type: 'number', step: '0.01', value: S.chargeBalance(c), half: 1 },
      { name: 'data', label: 'Data', type: 'date', value: U.today(), half: 1 },
      { name: 'metodo', label: 'Forma de pagamento', type: 'select', value: 'Pix', options: C.METODOS.map(function (m) { return [m, m]; }) }
    ], onSubmit: function (v) { S.registerPayment(c.id, v); toast('Pagamento registrado'); } });
  }
  function absenceForm(providerId) {
    openForm({ title: 'Registrar falta de funcionário', fields: [
      { name: 'providerId', label: 'Funcionário *', type: 'select', value: providerId, options: S.listProviders().map(function (p) { return [p.id, p.nome + ' — ' + p.funcao]; }) },
      { name: 'data', label: 'Data *', type: 'date', value: U.today() }, { name: 'motivo', label: 'Motivo' },
      { name: 'justificada', label: 'Falta justificada', type: 'checkbox' }
    ], onSubmit: function (v) { S.addProviderAbsence(v); toast('Falta registrada'); } });
  }

  /* ============================ PÁGINAS ============================ */
  var ui = { chart: 'day', agendaDate: U.today(), agendaProv: '', finTab: '', falTab: 'clientes', q: '' };

  function pageHead(title, sub, actions) {
    return '<div class="page-h"><div><h1>' + title + '</h1><div class="sub">' + (sub || '') + '</div></div><div class="sp"></div>' + (actions || '') + '</div>';
  }
  function apptRow(a) {
    var live = a.status === 'em_atendimento';
    return '<div class="slot' + (live ? ' live' : '') + (a.status === 'cancelado' ? ' off' : '') + '"><div class="time">' + h(a.hora) + '<small>' + a.duracao + ' min</small></div><div class="bar"></div>' +
      avatar(patName(a.patientId)) + '<div class="grow"><b>' + h(patName(a.patientId)) + '</b><small>' + h(a.procedimento) + ' · ' + h(provName(a.providerId)) + '</small></div>' + stTag(a.status) + '</div>';
  }

  function dashboard() {
    var d = S.dashboard(), t = U.today(), pend = d.pendencias;
    var series = S.revenueSeries(ui.chart, ui.chart === 'day' ? 14 : ui.chart === 'week' ? 8 : 6);
    var max = Math.max.apply(null, series.map(function (s) { return s.total; }).concat([1]));
    function lab(s) {
      if (ui.chart === 'month') { var p = s.label.split('-'); return ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][+p[1] - 1] + '/' + p[0].slice(2); }
      var q = s.label.split('-'); return q[2] + '/' + q[1];
    }
    var chart = '<div class="chart">' + series.map(function (s) {
      return '<div class="col" title="' + h(money(s.total)) + '"><div class="val">' + (s.total ? Math.round(s.total) : '') + '</div><div class="bar" style="height:' + Math.max(1, s.total / max * 100) + '%"></div><div class="lb">' + lab(s) + '</div></div>'; }).join('') + '</div>';
    var total = pend.emDia + pend.comPendencia, pct = total ? Math.round(pend.emDia / total * 100) : 100;
    var hoje = S.listAppointments({ date: t });
    var devedores = S.patientBalances().filter(function (b) { return b.situacao === 'pendente'; }).slice(0, 4);
    var equipe = S.listProviders({ funcao: 'Dentista', somenteAtivos: true });

    view.innerHTML = pageHead('Painel', 'Visão geral da Clínica Sorriso Vivo · ' + wdName(t, true) + ', ' + fdate(t),
      '<button class="btn primary" data-act="new-appt">' + ic('plus') + ' Nova consulta</button>') +
      '<div class="grid g4">' +
      kpi('money', 'Faturamento do dia', money(d.faturamentoDia), 'Recebido hoje') + kpi('chart', 'Faturamento da semana', money(d.faturamentoSemana), 'Segunda a domingo') +
      kpi('chart', 'Faturamento do mês', money(d.faturamentoMes), 'Mês corrente') + kpi('alert', 'Em atraso', money(pend.totalAtrasado), pend.comPendencia + ' cliente(s) com pendência', 'warn') + '</div>' +
      '<div class="grid g21" style="margin-top:18px"><div class="card"><h2>' + ic('chart') + ' Faturamento <span class="sp"></span><span class="seg" id="seg">' +
      [['day', 'Diário'], ['week', 'Semanal'], ['month', 'Mensal']].map(function (x) { return '<button data-chart="' + x[0] + '" class="' + (ui.chart === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</span></h2>' + chart + '</div>' +
      '<div class="card"><h2>' + ic('check') + ' Situação dos clientes</h2><div class="hero"><div class="donut" style="--p:' + pct + '"><div>' + pct + '%<small>em dia</small></div></div><div class="legend">' +
      '<div><span>Em dia</span><b>' + pend.emDia + '</b></div><div><span>Com pendência</span><b style="color:var(--bad)">' + pend.comPendencia + '</b></div><div><span>A receber</span><b>' + money(pend.totalAReceber) + '</b></div></div></div>' +
      '<h2 style="margin:20px 0 10px">' + ic('alert') + ' Maiores pendências</h2>' +
      (devedores.length ? devedores.map(function (b) { return '<div class="slot">' + avatar(b.patient.nome) + '<div class="grow"><b>' + h(b.patient.nome) + '</b><small>' + h(b.patient.telefone) + '</small></div><b style="color:var(--bad)">' + money(b.valorAtrasado) + '</b></div>'; }).join('') : '<div class="empty">Nenhum cliente com pendência 🎉</div>') + '</div></div>' +
      '<div class="grid g21" style="margin-top:18px"><div class="card"><h2>' + ic('cal') + ' Agenda de hoje <span class="sp"></span><a class="btn sm" href="#agenda">Ver agenda</a></h2>' +
      (hoje.length ? hoje.map(apptRow).join('') : '<div class="empty">Nenhuma consulta hoje.</div>') + '</div>' +
      '<div class="card"><h2>' + ic('badge') + ' Dentistas</h2>' + (equipe.length ? equipe.map(function (p) {
        var aus = S.providerAbsent(p.id, t), n = S.listAppointments({ date: t, providerId: p.id }).length;
        return '<div class="slot">' + avatar(p.nome) + '<div class="grow"><b>' + h(p.nome) + '</b><small>' + h(p.especialidade || p.funcao) + ' · ' + p.horarioInicio + '–' + p.horarioFim + '</small></div>' +
          (aus ? '<span class="tag t-bad">Ausente</span>' : '<span class="tag t-ok">' + n + ' hoje</span>') + '</div>'; }).join('') : '<div class="empty">Sem dentistas cadastrados.</div>') + '</div></div>';
  }
  function kpi(icon, label, value, sub, cls) {
    return '<div class="card kpi ' + (cls || '') + '"><div class="l"><span class="ic">' + ic(icon) + '</span>' + label + '</div><div class="v">' + value + '</div><div class="d">' + sub + '</div></div>';
  }

  function clientes() {
    var list = S.listPatients(ui.q);
    view.innerHTML = pageHead('Clientes', S.listPatients().length + ' cadastrados', '<button class="btn primary" data-act="new-patient">' + ic('plus') + ' Novo cliente</button>') +
      '<div class="card"><div class="filters"><input id="q" placeholder="Filtrar por nome, telefone, CPF…" value="' + h(ui.q) + '" style="flex:1;max-width:380px"></div>' +
      (list.length ? '<table><thead><tr><th>Cliente</th><th>Contato</th><th>Próxima consulta</th><th>Faltas</th><th>Situação</th><th class="r">Em aberto</th><th></th></tr></thead><tbody>' +
        list.map(function (p) {
          var s = S.patientStats(p.id);
          return '<tr><td><div class="who">' + avatar(p.nome) + '<div><b>' + h(p.nome) + '</b><small>' + h(p.cpf || 'CPF não informado') + '</small></div></div></td><td>' + h(p.telefone || '—') + '<small style="display:block;color:var(--muted)">' + h(p.email) + '</small></td><td>' + fdate(s.proximaConsulta) + '</td><td>' +
            (s.faltas ? '<span class="tag t-warn">' + s.faltas + '</span>' : '0') + '</td><td>' + sitTag(s.situacao) + '</td><td class="r">' + money(s.saldoDevedor) + '</td><td class="act">' +
            '<button class="btn sm" data-act="view-patient" data-id="' + p.id + '">Ficha</button> <button class="btn sm" data-act="edit-patient" data-id="' + p.id + '">Editar</button> <button class="btn sm danger" data-act="del-patient" data-id="' + p.id + '">Excluir</button></td></tr>'; }).join('') + '</tbody></table>'
        : '<div class="empty">Nenhum cliente encontrado.</div>') + '</div>';
  }
  function patientSheet(id) {
    var p = S.getPatient(id), s = S.patientStats(id); if (!p) return;
    closeModal(); var bg = document.createElement('div'); bg.className = 'modal-bg';
    var ap = S.listAppointments({ patientId: id }).reverse(), ch = S.listCharges({ patientId: id });
    bg.innerHTML = '<div class="modal" style="width:min(680px,100%)"><div class="who" style="margin-bottom:14px">' + avatar(p.nome) + '<div><h3 style="margin:0">' + h(p.nome) + '</h3><small style="color:var(--muted)">' +
      h(p.telefone) + ' · ' + h(p.email) + '</small></div><div style="margin-left:auto">' + sitTag(s.situacao) + '</div></div>' +
      '<div class="grid g3" style="margin-bottom:14px"><div class="card kpi"><div class="l">Última visita</div><div class="v" style="font-size:17px">' + fdate(s.ultimaVisita) + '</div></div>' +
      '<div class="card kpi"><div class="l">Próxima consulta</div><div class="v" style="font-size:17px">' + fdate(s.proximaConsulta) + '</div></div>' +
      '<div class="card kpi"><div class="l">Faltas</div><div class="v" style="font-size:17px">' + s.faltas + '</div></div></div>' +
      (p.observacoes ? '<p style="margin-bottom:12px;color:var(--muted)">' + h(p.observacoes) + '</p>' : '') +
      '<b>Consultas</b><table style="margin:6px 0 14px"><tbody>' + (ap.length ? ap.map(function (a) { return '<tr><td>' + fdate(a.data) + ' ' + a.hora + '</td><td>' + h(a.procedimento) + '</td><td>' + h(provName(a.providerId)) + '</td><td>' + stTag(a.status) + '</td></tr>'; }).join('') : '<tr><td class="empty">Sem consultas</td></tr>') + '</tbody></table>' +
      '<b>Cobranças</b><table style="margin:6px 0"><tbody>' + (ch.length ? ch.map(function (c) { return '<tr><td>' + h(c.descricao) + '</td><td>' + fdate(c.vencimento) + '</td><td class="r">' + money(c.valor) + '</td><td>' + cTag(c) + '</td></tr>'; }).join('') : '<tr><td class="empty">Sem cobranças</td></tr>') + '</tbody></table>' +
      '<div class="foot"><button class="btn" data-x>Fechar</button></div></div>';
    document.body.appendChild(bg);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) closeModal(); }); bg.querySelector('[data-x]').onclick = closeModal;
  }

  function agenda() {
    var d = ui.agendaDate, ws = U.startOfWeek(d), t = U.today();
    var provs = S.listProviders({ somenteAtivos: true }).filter(function (p) { return p.funcao === 'Dentista'; });
    var list = S.listAppointments({ date: d, providerId: ui.agendaProv || undefined });
    var days = ''; for (var i = 0; i < 7; i++) { var x = U.addDays(ws, i), n = S.listAppointments({ date: x, providerId: ui.agendaProv || undefined }).length;
      days += '<div class="d' + (x === d ? ' sel' : '') + '" data-day="' + x + '"><small>' + wdName(x) + '</small><b>' + x.slice(8) + '</b><div class="n">' + n + ' cons.' + (x === t ? ' · hoje' : '') + '</div></div>'; }
    var absents = S.listProviderAbsences().filter(function (f) { return f.data === d; });
    view.innerHTML = pageHead('Agenda', wdName(d, true) + ', ' + fdate(d), '<button class="btn primary" data-act="new-appt">' + ic('plus') + ' Nova consulta</button>') +
      '<div class="filters"><button class="btn sm" data-week="-7">‹ Semana</button><button class="btn sm" data-week="0">Hoje</button><button class="btn sm" data-week="7">Semana ›</button>' +
      '<input type="date" id="agd" value="' + d + '"><select id="agp"><option value="">Todos os profissionais</option>' + provs.map(function (p) { return '<option value="' + p.id + '"' + (ui.agendaProv === p.id ? ' selected' : '') + '>' + h(p.nome) + '</option>'; }).join('') + '</select></div>' +
      '<div class="week">' + days + '</div>' +
      absents.map(function (f) { return '<div class="err">⚠ ' + h(provName(f.providerId)) + ' ausente neste dia' + (f.motivo ? ' (' + h(f.motivo) + ')' : '') + '</div>'; }).join('') +
      '<div class="card">' + (list.length ? '<table><thead><tr><th>Hora</th><th>Cliente</th><th>Profissional</th><th>Procedimento</th><th class="r">Valor</th><th>Status</th><th></th></tr></thead><tbody>' +
        list.map(function (a) {
          var open = a.status === 'agendado' || a.status === 'confirmado' || a.status === 'em_atendimento';
          return '<tr><td><b>' + a.hora + '</b><small style="display:block;color:var(--muted)">' + a.duracao + ' min</small></td><td>' + h(patName(a.patientId)) + '</td><td>' + h(provName(a.providerId)) + '</td><td>' + h(a.procedimento) + '</td><td class="r">' + money(a.valor) + '</td><td>' + stTag(a.status) + '</td><td class="act">' +
            (open ? (a.status === 'agendado' ? '<button class="btn sm" data-st="confirmado" data-id="' + a.id + '">Confirmar</button> ' : '') + (a.status !== 'em_atendimento' ? '<button class="btn sm" data-st="em_atendimento" data-id="' + a.id + '">Iniciar</button> ' : '') +
              '<button class="btn sm primary" data-st="concluido" data-id="' + a.id + '">Concluir</button> <button class="btn sm danger" data-st="faltou" data-id="' + a.id + '">Faltou</button> ' : '') +
            '<button class="btn sm" data-act="edit-appt" data-id="' + a.id + '">Editar</button> ' + (open ? '<button class="btn sm danger" data-st="cancelado" data-id="' + a.id + '">Cancelar</button> ' : '') + '<button class="btn sm danger" data-act="del-appt" data-id="' + a.id + '">✕</button></td></tr>'; }).join('') + '</tbody></table>'
        : '<div class="empty">Nenhuma consulta neste dia.</div>') + '</div>';
  }

  function profissionais() {
    var list = S.listProviders(), t = U.today();
    view.innerHTML = pageHead('Prestadores de serviço', 'Dentistas, recepcionistas e equipe', '<button class="btn primary" data-act="new-provider">' + ic('plus') + ' Novo prestador</button>') +
      '<div class="card">' + (list.length ? '<table><thead><tr><th>Nome</th><th>Função</th><th>Contato</th><th>Expediente</th><th>Consultas hoje</th><th>Faltas</th><th>Status</th><th></th></tr></thead><tbody>' +
        list.map(function (p) {
          var fl = S.listProviderAbsences(p.id).length, aus = S.providerAbsent(p.id, t);
          return '<tr><td><div class="who">' + avatar(p.nome) + '<div><b>' + h(p.nome) + '</b><small>' + h(p.especialidade || p.registro || '') + '</small></div></div></td><td><span class="tag t-blue">' + h(p.funcao) + '</span></td><td>' + h(p.telefone || '—') + '</td><td>' + p.horarioInicio + ' – ' + p.horarioFim + '</td><td>' + S.listAppointments({ date: t, providerId: p.id }).length + '</td><td>' + fl + '</td><td>' +
            (aus ? '<span class="tag t-bad">Ausente hoje</span>' : p.ativo ? '<span class="tag t-ok">Ativo</span>' : '<span class="tag t-gray">Inativo</span>') + '</td><td class="act"><button class="btn sm" data-act="abs-provider" data-id="' + p.id + '">Anotar falta</button> <button class="btn sm" data-act="edit-provider" data-id="' + p.id + '">Editar</button> <button class="btn sm danger" data-act="del-provider" data-id="' + p.id + '">Excluir</button></td></tr>'; }).join('') + '</tbody></table>'
        : '<div class="empty">Nenhum prestador cadastrado.</div>') + '</div>';
  }

  function faltas() {
    var cli = ui.falTab === 'clientes';
    var body;
    if (cli) {
      var l = S.listNoShows().reverse(), rk = S.noShowRanking().slice(0, 5);
      body = '<div class="grid g21"><div class="card"><h2>' + ic('off') + ' Faltas de clientes</h2>' + (l.length ? '<table><thead><tr><th>Data</th><th>Cliente</th><th>Profissional</th><th>Procedimento</th></tr></thead><tbody>' +
        l.map(function (a) { return '<tr><td>' + fdate(a.data) + ' ' + a.hora + '</td><td>' + h(patName(a.patientId)) + '</td><td>' + h(provName(a.providerId)) + '</td><td>' + h(a.procedimento) + '</td></tr>'; }).join('') + '</tbody></table>' : '<div class="empty">Nenhuma falta registrada. Marque “Faltou” na Agenda.</div>') + '</div>' +
        '<div class="card"><h2>' + ic('alert') + ' Quem mais faltou</h2>' + (rk.length ? rk.map(function (r) { return '<div class="slot">' + avatar(r.patient.nome) + '<div class="grow"><b>' + h(r.patient.nome) + '</b></div><span class="tag t-warn">' + r.faltas + ' falta(s)</span></div>'; }).join('') : '<div class="empty">—</div>') + '</div></div>';
    } else {
      var f = S.listProviderAbsences();
      body = '<div class="card"><h2>' + ic('off') + ' Faltas de funcionários <span class="sp"></span><button class="btn sm primary" data-act="new-absence">' + ic('plus') + ' Anotar falta</button></h2>' + (f.length ? '<table><thead><tr><th>Data</th><th>Funcionário</th><th>Motivo</th><th>Tipo</th><th></th></tr></thead><tbody>' +
        f.map(function (x) { return '<tr><td>' + fdate(x.data) + '</td><td>' + h(provName(x.providerId)) + '</td><td>' + h(x.motivo || '—') + '</td><td>' + (x.justificada ? '<span class="tag t-ok">Justificada</span>' : '<span class="tag t-bad">Injustificada</span>') + '</td><td class="act"><button class="btn sm danger" data-act="del-absence" data-id="' + x.id + '">Remover</button></td></tr>'; }).join('') + '</tbody></table>' : '<div class="empty">Nenhuma falta de funcionário registrada.</div>') + '</div>';
    }
    view.innerHTML = pageHead('Faltas', 'Controle de faltas de clientes e funcionários', '<span class="seg"><button data-fal="clientes" class="' + (cli ? 'on' : '') + '">Clientes</button><button data-fal="func" class="' + (!cli ? 'on' : '') + '">Funcionários</button></span>') + body;
  }

  function financeiro() {
    var pend = S.pendingSummary(), bal = S.patientBalances();
    var list = S.listCharges(ui.finTab ? { status: ui.finTab } : {});
    var tabs = [['', 'Todas'], ['atrasado', 'Atrasadas'], ['a_vencer', 'A vencer'], ['pago', 'Pagas']];
    view.innerHTML = pageHead('Financeiro', 'Cobranças, pagamentos e pendências dos clientes', '<button class="btn primary" data-act="new-charge">' + ic('plus') + ' Nova cobrança</button>') +
      '<div class="grid g4">' + kpi('check', 'Clientes em dia', pend.emDia, 'Sem parcelas vencidas', 'good') + kpi('alert', 'Com pendência', pend.comPendencia, 'Pagamento em atraso', 'warn') +
      kpi('alert', 'Total em atraso', money(pend.totalAtrasado), 'Vencido e não pago', 'warn') + kpi('money', 'Total a receber', money(pend.totalAReceber), 'Em atraso + a vencer') + '</div>' +
      '<div class="grid g21" style="margin-top:18px"><div class="card"><h2>' + ic('money') + ' Cobranças <span class="sp"></span><span class="seg">' + tabs.map(function (x) { return '<button data-fin="' + x[0] + '" class="' + (ui.finTab === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</span></h2>' +
      (list.length ? '<table><thead><tr><th>Cliente</th><th>Descrição</th><th>Vencimento</th><th class="r">Valor</th><th class="r">Saldo</th><th>Status</th><th></th></tr></thead><tbody>' +
        list.map(function (c) { var sd = S.chargeBalance(c); return '<tr><td>' + h(patName(c.patientId)) + '</td><td>' + h(c.descricao) + '</td><td>' + fdate(c.vencimento) + '</td><td class="r">' + money(c.valor) + '</td><td class="r">' + money(sd) + '</td><td>' + cTag(c) + '</td><td class="act">' +
          (sd > 0 ? '<button class="btn sm primary" data-act="pay" data-id="' + c.id + '">Receber</button> ' : '') + '<button class="btn sm danger" data-act="del-charge" data-id="' + c.id + '">✕</button></td></tr>'; }).join('') + '</tbody></table>' : '<div class="empty">Nenhuma cobrança.</div>') + '</div>' +
      '<div class="card"><h2>' + ic('users') + ' Clientes: em dia × pendentes</h2>' + (bal.length ? bal.map(function (b) {
        return '<div class="slot">' + avatar(b.patient.nome) + '<div class="grow"><b>' + h(b.patient.nome) + '</b><small>' + (b.valorAtrasado ? 'Atrasado: ' + money(b.valorAtrasado) : b.saldoDevedor ? 'A vencer: ' + money(b.saldoDevedor) : 'Sem débitos') + '</small></div>' + sitTag(b.situacao) + '</div>'; }).join('') : '<div class="empty">Sem clientes.</div>') + '</div></div>';
  }

  /* ============================ ROTAS / EVENTOS ============================ */
  var ROUTES = { painel: ['Painel', 'home', dashboard], clientes: ['Clientes', 'users', clientes], agenda: ['Agenda', 'cal', agenda],
    profissionais: ['Prestadores', 'badge', profissionais], faltas: ['Faltas', 'off', faltas], financeiro: ['Financeiro', 'money', financeiro] };
  function route() { var k = location.hash.slice(1); return ROUTES[k] ? k : 'painel'; }
  function render() {
    var k = route(), late = S.pendingSummary().comPendencia;
    nav.innerHTML = Object.keys(ROUTES).map(function (r) {
      return '<a href="#' + r + '" class="' + (r === k ? 'active' : '') + '">' + ic(ROUTES[r][1]) + '<span class="t">' + ROUTES[r][0] + '</span>' + (r === 'financeiro' && late ? '<span class="badge">' + late + '</span>' : '') + '</a>'; }).join('');
    ROUTES[k][2]();
  }
  window.addEventListener('hashchange', render);
  S.onChange(function () { render(); });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act],[data-st],[data-chart],[data-day],[data-week],[data-fin],[data-fal]'); if (!el) return;
    var id = el.dataset.id;
    if (el.dataset.chart) { ui.chart = el.dataset.chart; return render(); }
    if (el.dataset.day) { ui.agendaDate = el.dataset.day; return render(); }
    if (el.dataset.week !== undefined) { ui.agendaDate = el.dataset.week === '0' ? U.today() : U.addDays(ui.agendaDate, +el.dataset.week); return render(); }
    if (el.dataset.fin !== undefined) { ui.finTab = el.dataset.fin; return render(); }
    if (el.dataset.fal) { ui.falTab = el.dataset.fal; return render(); }
    if (el.dataset.st) return safe(function () { S.setAppointmentStatus(id, el.dataset.st); toast('Status: ' + STATUS[el.dataset.st][0]); });
    switch (el.dataset.act) {
      case 'new-appt': return apptForm(null, { data: location.hash === '#agenda' ? ui.agendaDate : U.today() });
      case 'edit-appt': return apptForm(S.getAppointment(id));
      case 'del-appt': return confirmBox('Excluir esta consulta?', function () { S.removeAppointment(id); });
      case 'new-patient': return patientForm();
      case 'edit-patient': return patientForm(S.getPatient(id));
      case 'view-patient': return patientSheet(id);
      case 'del-patient': return confirmBox('Excluir o cliente e todo o seu histórico (consultas e cobranças)?', function () { S.removePatient(id); });
      case 'new-provider': return providerForm();
      case 'edit-provider': return providerForm(S.getProvider(id));
      case 'del-provider': return confirmBox('Excluir este prestador?', function () { S.removeProvider(id); });
      case 'abs-provider': return absenceForm(id);
      case 'new-absence': if (!S.listProviders().length) return toast('Cadastre um funcionário primeiro.'); return absenceForm();
      case 'del-absence': return S.removeProviderAbsence(id);
      case 'new-charge': return chargeForm();
      case 'pay': return payForm(S.getCharge(id));
      case 'del-charge': return confirmBox('Excluir esta cobrança?', function () { S.removeCharge(id); });
    }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'q') { ui.q = e.target.value; var pos = e.target.selectionStart; clientes(); var q = document.getElementById('q'); q.focus(); q.setSelectionRange(pos, pos); }
    if (e.target.id === 'gsearch') { ui.q = e.target.value; if (location.hash !== '#clientes') location.hash = '#clientes'; else clientes(); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'agd' && e.target.value) { ui.agendaDate = e.target.value; render(); }
    if (e.target.id === 'agp') { ui.agendaProv = e.target.value; render(); }
  });
  document.getElementById('btn-demo').onclick = function () {
    if (!S.isEmpty()) return confirmBox('Já existem dados. Apagar tudo e carregar os dados de exemplo?', function () { S.reset(); S.seed(); });
    S.seed(); toast('Dados de exemplo carregados');
  };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  render();
})();
