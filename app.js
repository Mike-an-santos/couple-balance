// Couple Balance — lógica da app
import { createStore } from './store.js';

const NAMES = { ana: 'Ana Braga', mike: 'Mike Santos' };
const FIRST = { ana: 'Ana', mike: 'Mike' };
const ART = { ana: 'da', mike: 'do' };      // "lado da Ana" / "lado do Mike"
const PELO = { ana: 'pela', mike: 'pelo' };
const COLORS = { ana: '#B4532A', mike: '#2F5D62' };
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const REPEAT_LABEL = { weekly: 'semanal', monthly: 'mensal', yearly: 'anual' };
const DAY = 86400000;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const other = (w) => (w === 'ana' ? 'mike' : 'ana');

const state = {
  store: null, user: null, me: null,
  tasks: [], messages: [], profiles: {},
  screen: 'board', hist: 'all',
  form: { id: null, who: 'ana', kind: 'Casa', repeat: '' },
  unsubs: [], layers: []
};

/* ─────────────── Datas ─────────────── */
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / DAY);
function addInterval(iso, rep) {
  const d = parseISO(iso || todayISO());
  if (rep === 'weekly') d.setDate(d.getDate() + 7);
  if (rep === 'monthly') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
  if (rep === 'yearly') d.setFullYear(d.getFullYear() + 1);
  return isoOf(d);
}
function dueInfo(t) {
  if (!t.due) return null;
  const diff = daysBetween(todayISO(), t.due);
  const d = parseISO(t.due);
  if (diff < 0) return { label: diff === -1 ? 'atrasada 1 dia' : `atrasada ${-diff} dias`, cls: 'tag-late', late: true, diff };
  if (diff === 0) return { label: 'hoje', cls: 'tag-soon', diff };
  if (diff === 1) return { label: 'amanhã', cls: 'tag-soon', diff };
  return { label: `até ${d.getDate()} ${MONTHS[d.getMonth()]}`, cls: '', diff };
}
function reminderActive(t) {
  if (t.done || !t.due) return false;
  const diff = daysBetween(todayISO(), t.due);
  if (diff <= 0) return true;
  return t.remind !== '' && t.remind != null && diff <= Number(t.remind);
}
const timeOf = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function dayLabel(ms) {
  const iso = isoOf(new Date(ms));
  const diff = daysBetween(iso, todayISO());
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
}

/* ─────────────── Pequenas ajudas ─────────────── */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
function icon(id, cls) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  const u = document.createElementNS(ns, 'use'); u.setAttribute('href', '#' + id);
  s.append(u); return s;
}
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignorar */ } }
};
function fail(err) {
  console.error(err);
  showToast('Não foi possível guardar. Verifica a ligação à internet e tenta outra vez.');
}

/* ─────────────── Avatares ─────────────── */
const photoOk = {};
function photoFor(who) { return state.profiles[who] && state.profiles[who].photo; }
function paintAvatars() {
  $$('[data-avatar]').forEach(el => {
    const who = el.dataset.avatar === 'me' ? state.me : el.dataset.avatar;
    if (!who) return;
    el.dataset.who = who;
    el.textContent = FIRST[who][0];
    const url = photoFor(who);
    if (!url) { el.classList.remove('has-photo'); el.style.backgroundImage = ''; return; }
    const apply = () => { el.style.backgroundImage = `url("${url}")`; el.classList.add('has-photo'); };
    if (photoOk[url] === true) apply();
    else if (photoOk[url] !== false) {
      const img = new Image();
      img.onload = () => { photoOk[url] = true; paintAvatars(); };
      img.onerror = () => { photoOk[url] = false; };
      img.src = url;
    }
  });
}

/* ─────────────── Ecrãs e navegação ─────────────── */
const MAIN = ['board', 'chat', 'history'];
function show(screen) {
  $$('.screen').forEach(s => { s.hidden = s.id !== 'screen-' + screen; });
  const nav = MAIN.includes(screen);
  $('#tabbar').hidden = !nav;
  $$('.screen').forEach(s => s.classList.toggle('has-nav', nav));
  if (nav) {
    state.screen = screen;
    $$('.tab').forEach(t => { if (t.dataset.tab === screen) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
  }
  if (screen === 'chat') { markChatSeen(); renderChat(); requestAnimationFrame(scrollChatEnd); }
  if (screen === 'history') renderHistory();
}

// Botão "voltar" do Android: fecha a folha ou o formulário em vez de sair da app.
let skipPop = 0;
function pushLayer(name, close, replace) {
  state.layers.push({ name, close });
  if (replace) history.replaceState({ layer: name }, '');
  else history.pushState({ layer: name }, '');
}
function popLayer(fromUser) {
  const top = state.layers.pop();
  if (!top) return;
  top.close();
  if (fromUser) { skipPop++; history.back(); }
}
window.addEventListener('popstate', () => {
  if (skipPop) { skipPop--; return; }
  if (state.layers.length) { const top = state.layers.pop(); top.close(); }
});
// Fecha a folha e abre o formulário no mesmo passo do histórico.
function sheetToForm(t) {
  state.layers.pop();
  hideSheet();
  openForm(t, true);
}

/* ─────────────── Quadro ─────────────── */
function pending(who) {
  return state.tasks.filter(t => !t.done && t.who === who).sort((a, b) => {
    if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : (a.createdAt || 0) - (b.createdAt || 0);
    if (a.due) return -1;
    if (b.due) return 1;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}
function renderBoard() {
  const ana = pending('ana'), mike = pending('mike');
  for (const [who, list] of [['ana', ana], ['mike', mike]]) {
    const box = $(`[data-list="${who}"]`);
    box.replaceChildren(...(list.length ? list.map(taskCard) : [h('p', { class: 'empty', text: who === state.me ? 'Nada por fazer. Aproveita!' : 'Nada por fazer.' })]));
    $(`[data-count="${who}"]`).textContent = `${list.length} por fazer`;
  }
  renderScale(ana.length, mike.length);
  renderBell();
}
function taskCard(t) {
  const due = dueInfo(t);
  const tags = [h('span', { class: 'tag', text: t.kind || 'Casa' })];
  if (due) tags.push(h('span', { class: 'tag ' + due.cls, text: due.label }));
  if (t.repeat) tags.push(h('span', { class: 'tag' }, icon('i-repeat'), REPEAT_LABEL[t.repeat]));
  if (t.remind !== '' && t.remind != null && t.due) tags.push(h('span', { class: 'tag', title: 'Tem lembrete' }, icon('i-alarm')));
  const card = h('article', { class: `task task-${t.who}${due && due.late ? ' is-late' : ''}` },
    h('button', { class: 'chk', type: 'button', 'aria-label': `Marcar “${t.title}” como feita`, onclick: (e) => complete(t, e.currentTarget) }, icon('i-check')),
    h('button', { class: 'task-body', type: 'button', 'aria-label': `Editar “${t.title}”`, onclick: () => openForm(t) },
      h('div', { class: 'task-title', text: t.title }),
      h('div', { class: 'tags' }, tags)
    )
  );
  return card;
}
function renderScale(a, m) {
  const diff = Math.max(-4, Math.min(4, a - m));
  // O prato com mais tarefas pesa mais e desce.
  const ang = -diff * 3.5;
  const r = ang * Math.PI / 180, L = 80;
  const lx = 120 - L * Math.cos(r), ly = 38 - L * Math.sin(r);
  const rx = 120 + L * Math.cos(r), ry = 38 + L * Math.sin(r);
  $('#scale-beam').style.transform = `rotate(${ang}deg)`;
  $('#scale-left').style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px)`;
  $('#scale-right').style.transform = `translate(${rx.toFixed(1)}px, ${ry.toFixed(1)}px)`;
  $('#scale-left-n').textContent = a;
  $('#scale-right-n').textContent = m;
  let txt = 'Equilíbrio perfeito. Bom trabalho, equipa!';
  if (a === 0 && m === 0) txt = 'Quadro vazio. Equilíbrio perfeito!';
  else if (a > m) txt = 'A balança pende para a Ana: tem mais tarefas pendentes.';
  else if (m > a) txt = 'A balança pende para o Mike: tem mais tarefas pendentes.';
  $('#scale-text').textContent = txt;
  $('#scale-svg').setAttribute('aria-label', `Balança: Ana ${a} pendentes, Mike ${m} pendentes. ${txt}`);
}

async function complete(t, btn) {
  const store = state.store;
  btn.classList.add('is-done');
  btn.disabled = true;
  const card = btn.closest('.task');
  if (card) card.classList.add('leaving');
  const now = Date.now();
  try {
    await store.updateTask(t.id, { done: true, doneAt: now, doneBy: state.me });
    let nextId = null;
    if (t.repeat) {
      const { id, done, doneAt, doneBy, ...rest } = t;
      nextId = await store.addTask({ ...rest, due: addInterval(t.due, t.repeat), done: false, doneAt: null, doneBy: null, createdAt: now, createdBy: state.me });
    }
    const side = t.who === state.me ? '' : ` (lado ${ART[t.who]} ${FIRST[t.who]})`;
    const msgId = await store.addMessage({ type: 'event', from: state.me, text: `${FIRST[state.me]} concluiu “${t.title}”${side}`, createdAt: now });
    showToast(`“${t.title}” feita e guardada no histórico${t.repeat ? '. A próxima já está no quadro.' : ''}`, async () => {
      try {
        await store.updateTask(t.id, { done: false, doneAt: null, doneBy: null });
        if (nextId) await store.deleteTask(nextId);
        await store.deleteMessage(msgId);
      } catch (e) { fail(e); }
    });
  } catch (e) {
    btn.classList.remove('is-done'); btn.disabled = false; if (card) card.classList.remove('leaving');
    fail(e);
  }
}

/* ─────────────── Lembretes ─────────────── */
function alerts() {
  return state.tasks.filter(reminderActive).sort((a, b) => (a.due < b.due ? -1 : 1));
}
function renderBell() {
  const n = alerts().filter(t => t.who === state.me).length;
  const b = $('#bell-badge');
  b.hidden = n === 0; b.textContent = n;
  $('#btn-bell').setAttribute('aria-label', n ? `Lembretes: ${n} para ti` : 'Lembretes');
  notifyDue();
}
function openReminders() {
  const list = alerts();
  const body = [];
  if (!list.length) body.push(h('p', { class: 'muted', text: 'Não há prazos a chegar. Tudo tranquilo.' }));
  for (const who of [state.me, other(state.me)]) {
    const mine = list.filter(t => t.who === who);
    if (!mine.length) continue;
    body.push(h('div', { class: 'section-label', text: who === state.me ? 'Para ti' : `Para ${ART[who] === 'da' ? 'a' : 'o'} ${FIRST[who]}` }));
    mine.forEach(t => {
      const d = dueInfo(t);
      body.push(h('button', { class: 'row-btn', type: 'button', onclick: () => sheetToForm(t) },
        h('span', { class: 'avatar', 'data-avatar': t.who }),
        h('span', { class: 'grow' }, h('div', { class: 'row-title', text: t.title }), h('div', { class: 'row-sub', text: `${t.kind} · ${d ? d.label : ''}` }))
      ));
    });
  }
  if ('Notification' in window && Notification.permission !== 'granted') {
    body.push(h('button', { class: 'btn btn-ghost', type: 'button', onclick: askNotify }, icon('i-bell'), 'Avisar-me também no telemóvel'));
    body.push(h('p', { class: 'hint', text: 'O aviso aparece quando abres a app no dia do lembrete.' }));
  }
  openSheet('Lembretes', body);
}
async function askNotify() {
  try {
    const p = await Notification.requestPermission();
    if (p === 'granted') { showToast('Avisos ligados.'); closeSheet(true); notifyDue(true); }
    else showToast('Os avisos ficaram desligados. Podes ligá-los nas definições do Android.');
  } catch (e) { showToast('Este navegador não permite avisos.'); }
}
async function notifyDue() {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !state.me) return;
  const today = todayISO();
  const sent = ls.get('cb-notified', {});
  for (const k of Object.keys(sent)) if (sent[k] !== today) delete sent[k];
  const due = alerts().filter(t => t.who === state.me && !sent[t.id]);
  if (!due.length) return;
  due.forEach(t => { sent[t.id] = today; });
  ls.set('cb-notified', sent);
  const title = due.length === 1 ? due[0].title : `${due.length} tarefas com prazo a chegar`;
  const body = due.length === 1 ? `${due[0].kind} · ${dueInfo(due[0]).label}` : due.map(t => t.title).slice(0, 4).join(', ');
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'cb-due' });
    else new Notification(title, { body, icon: 'icons/icon-192.png' });
  } catch (e) { /* sem avisos */ }
}

/* ─────────────── Formulário ─────────────── */
function setPressed(group, val) {
  $$(`[data-group="${group}"] .pill`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === val)));
}
function setFormWho(who) {
  state.form.who = who;
  $$('[data-pick-who]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pickWho === who)));
  if (!state.form.id) $('#f-save').textContent = `Pôr no lado ${ART[who]} ${FIRST[who]}`;
}
function openForm(task, replace) {
  const t = task || null;
  state.form = { id: t ? t.id : null, who: t ? t.who : state.me, kind: t ? (t.kind || 'Casa') : 'Casa', repeat: t ? (t.repeat || '') : '' };
  $('#form-title').textContent = t ? 'Editar tarefa' : 'Nova tarefa';
  $('#f-title').value = t ? t.title : '';
  $('#f-title').removeAttribute('aria-invalid');
  $('#f-title-error').hidden = true;
  $('#f-due').value = t ? (t.due || '') : '';
  $('#f-remind').value = t ? (t.remind || '') : '';
  $('#f-note').value = t ? (t.note || '') : '';
  setPressed('kind', state.form.kind);
  setPressed('repeat', state.form.repeat);
  $('#f-repeat-hint').hidden = !state.form.repeat;
  setFormWho(state.form.who);
  if (t) $('#f-save').textContent = 'Guardar alterações';
  resetDelete();
  $('#f-delete').hidden = !t;
  show('form');
  pushLayer('form', () => show(state.screen), replace);
  if (!t) setTimeout(() => $('#f-title').focus(), 80);
}
function closeForm() { popLayer(true); }
function resetDelete() {
  const b = $('#f-delete');
  b.dataset.armed = '';
  b.className = 'btn btn-danger-ghost';
  b.textContent = 'Apagar tarefa';
}
async function saveForm(e) {
  e.preventDefault();
  const title = $('#f-title').value.trim();
  if (!title) {
    $('#f-title').setAttribute('aria-invalid', 'true');
    $('#f-title-error').hidden = false;
    $('#f-title').focus();
    return;
  }
  const f = state.form;
  const due = $('#f-due').value;
  const data = {
    title, who: f.who, kind: f.kind, repeat: f.repeat,
    due, remind: due ? $('#f-remind').value : '',
    note: $('#f-note').value.trim()
  };
  const btn = $('#f-save');
  btn.disabled = true;
  try {
    if (f.id) {
      const before = state.tasks.find(x => x.id === f.id);
      await state.store.updateTask(f.id, data);
      closeForm();
      if (before && before.who !== data.who) showToast(`Passou para o lado ${ART[data.who]} ${FIRST[data.who]}.`);
    } else {
      await state.store.addTask({ ...data, done: false, doneAt: null, doneBy: null, createdAt: Date.now(), createdBy: state.me });
      closeForm();
      if (data.who !== state.me) {
        state.store.addMessage({ type: 'event', from: state.me, text: `${FIRST[state.me]} pôs “${title}” no lado ${ART[data.who]} ${FIRST[data.who]}`, createdAt: Date.now() }).catch(() => {});
      }
    }
  } catch (err) { fail(err); }
  btn.disabled = false;
}
async function deleteTask() {
  const b = $('#f-delete');
  if (!b.dataset.armed) {
    b.dataset.armed = '1';
    b.className = 'btn btn-danger';
    b.textContent = 'Toca outra vez para apagar';
    clearTimeout(b._t); b._t = setTimeout(resetDelete, 4000);
    return;
  }
  const t = state.tasks.find(x => x.id === state.form.id);
  try {
    await state.store.deleteTask(state.form.id);
    closeForm();
    if (t) showToast(`“${t.title}” apagada.`, async () => {
      const { id, ...rest } = t;
      try { await state.store.addTask(rest); } catch (e) { fail(e); }
    });
  } catch (e) { fail(e); }
}

/* ─────────────── Chat ─────────────── */
function chatSeen() { return ls.get('cb-chat-seen', 0); }
function markChatSeen() {
  const last = state.messages.reduce((m, x) => Math.max(m, x.createdAt || 0), 0);
  if (last > chatSeen()) ls.set('cb-chat-seen', last);
  renderChatBadge();
}
function renderChatBadge() {
  const seen = chatSeen();
  const n = state.messages.filter(m => m.from !== state.me && (m.createdAt || 0) > seen && m.type !== 'event').length;
  const b = $('#chat-badge');
  b.hidden = n === 0 || state.screen === 'chat'; b.textContent = n > 9 ? '9+' : n;
}
function scrollChatEnd() { const l = $('#chat-list'); l.scrollTop = l.scrollHeight; }
function renderChat() {
  const list = $('#chat-list');
  const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  const out = [];
  if (!state.messages.length) out.push(h('p', { class: 'empty', text: 'Ainda não há mensagens. Diz olá!' }));
  let lastDay = '';
  const msgs = state.messages.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  msgs.forEach((m, i) => {
    const day = dayLabel(m.createdAt || Date.now());
    if (day !== lastDay) { out.push(h('div', { class: 'day-sep', text: day })); lastDay = day; }
    if (m.type === 'event') {
      out.push(h('div', { class: 'event' }, icon('i-check'), m.text));
      return;
    }
    const mine = m.from === state.me;
    const next = msgs[i + 1];
    const showMeta = !next || next.from !== m.from || next.type === 'event' || (next.createdAt - m.createdAt) > 5 * 60000;
    let bubble;
    if (m.type === 'task') {
      const live = state.tasks.find(t => t.id === m.taskId);
      const color = COLORS[m.who] || COLORS.ana;
      const status = live && live.done ? 'Feita' : `${m.kind || ''}${m.dueLabel ? ' · ' + m.dueLabel : ''}`;
      bubble = h('button', { class: 'task-card', type: 'button', onclick: () => { if (live && !live.done) openForm(live); else if (live) showToast('Esta tarefa já foi feita.'); else showToast('Esta tarefa já não existe.'); } },
        h('span', { class: 'stripe', style: `background:${color}` }),
        h('span', {},
          h('div', { class: 'tc-label', text: `Tarefa partilhada · lado ${ART[m.who]} ${FIRST[m.who]}` }),
          h('div', { class: 'tc-title', text: m.title }),
          h('div', { class: 'tc-meta', style: `color:${color}`, text: status })
        )
      );
    } else {
      bubble = h('div', { class: 'bubble', text: m.text });
    }
    out.push(h('div', { class: `msg ${mine ? 'msg-out' : 'msg-in'} from-${m.from}` },
      bubble,
      showMeta ? h('div', { class: 'msg-meta', text: `${mine ? '' : FIRST[m.from] + ' · '}${timeOf(m.createdAt)}` }) : null
    ));
  });
  list.replaceChildren(...out);
  if (atEnd || state._chatFirst !== false) { scrollChatEnd(); state._chatFirst = false; }
}
async function sendText(text) {
  const t = (text || '').trim();
  if (!t) return;
  try { await state.store.addMessage({ type: 'text', from: state.me, text: t, createdAt: Date.now() }); requestAnimationFrame(scrollChatEnd); }
  catch (e) { fail(e); }
}
function openShareTask() {
  const list = [...pending(state.me), ...pending(other(state.me))];
  const body = list.length ? list.map(t => h('button', { class: 'row-btn', type: 'button', onclick: async () => {
    closeSheet(true);
    const d = dueInfo(t);
    try {
      await state.store.addMessage({ type: 'task', from: state.me, taskId: t.id, title: t.title, who: t.who, kind: t.kind, dueLabel: d ? d.label : '', createdAt: Date.now() });
      requestAnimationFrame(scrollChatEnd);
    } catch (e) { fail(e); }
  } },
    h('span', { class: 'avatar', 'data-avatar': t.who }),
    h('span', { class: 'grow' }, h('div', { class: 'row-title', text: t.title }), h('div', { class: 'row-sub', text: `${t.kind}${t.due ? ' · ' + dueInfo(t).label : ''}` }))
  )) : [h('p', { class: 'muted', text: 'Não há tarefas por fazer para partilhar.' })];
  openSheet('Partilhar uma tarefa', body);
}

/* ─────────────── Histórico ─────────────── */
function renderHistory() {
  const done = state.tasks.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const now = new Date();
  const monthDone = done.filter(t => { const d = new Date(t.doneAt || 0); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
  const a = monthDone.filter(t => (t.doneBy || t.who) === 'ana').length;
  const m = monthDone.filter(t => (t.doneBy || t.who) === 'mike').length;
  $('#sum-month').textContent = MONTHS_LONG[now.getMonth()];
  $('#sum-ana').textContent = a;
  $('#sum-mike').textContent = m;
  $('#sum-bar-ana').style.flex = String(a || (m ? 0 : 1));
  $('#sum-bar-mike').style.flex = String(m || (a ? 0 : 1));
  $('#sum-bar-ana').hidden = !a && m > 0;
  $('#sum-bar-mike').hidden = !m && a > 0;
  if (!a && !m) { $('#sum-bar-ana').hidden = true; $('#sum-bar-mike').hidden = true; }
  $('#sum-casa').textContent = `Casa ${monthDone.filter(t => t.kind !== 'Burocracia').length}`;
  $('#sum-buro').textContent = `Burocracia ${monthDone.filter(t => t.kind === 'Burocracia').length}`;

  const f = state.hist;
  const list = done.filter(t => f === 'all' || (t.doneBy || t.who) === f).slice(0, 150);
  const out = [];
  if (!list.length) out.push(h('p', { class: 'empty', text: 'Ainda nada feito aqui. Quando marcares uma tarefa, ela aparece nesta lista.' }));
  let last = '';
  list.forEach(t => {
    const day = dayLabel(t.doneAt || Date.now());
    if (day !== last) { out.push(h('div', { class: 'h-day', text: day })); last = day; }
    const by = t.doneBy || t.who;
    const meta = [FIRST[by] + (t.doneBy && t.doneBy !== t.who ? ` (lado ${ART[t.who]} ${FIRST[t.who]})` : ''), t.kind, t.repeat ? REPEAT_LABEL[t.repeat] : timeOf(t.doneAt)].filter(Boolean).join(' · ');
    out.push(h('article', { class: 'h-item' },
      h('span', { class: 'h-dot', style: `background:${COLORS[by]}` }, icon('i-check')),
      h('div', { style: 'flex:1;min-width:0' }, h('div', { class: 'h-title', text: t.title }), h('div', { class: 'h-meta', text: meta })),
      h('button', { class: 'h-restore', type: 'button', 'aria-label': `Voltar a pôr “${t.title}” no quadro`, onclick: async () => {
        try { await state.store.updateTask(t.id, { done: false, doneAt: null, doneBy: null }); showToast(`“${t.title}” voltou ao quadro.`); }
        catch (e) { fail(e); }
      } }, 'Repor')
    ));
  });
  $('#history-list').replaceChildren(...out);
}

/* ─────────────── Perfil ─────────────── */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });

function openProfile() {
  const s = state.store;
  const body = [
    h('p', { class: 'muted' }, 'Estás a usar a app como ', h('strong', { text: NAMES[state.me] }), '.'),
    h('div', { class: 'section-label', text: 'Fotos' }),
    ...['ana', 'mike'].map(who => h('button', { class: 'row-btn', type: 'button', onclick: () => pickPhoto(who) },
      h('span', { class: 'avatar avatar-md', 'data-avatar': who }),
      h('span', { class: 'grow' }, h('div', { class: 'row-title', text: `Mudar a foto ${ART[who]} ${FIRST[who]}` }), h('div', { class: 'row-sub', text: 'Escolher da galeria' }))
    ))
  ];
  if (installPrompt) {
    body.push(h('div', { class: 'section-label', text: 'Telemóvel' }));
    body.push(h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => { installPrompt.prompt(); installPrompt = null; closeSheet(true); } }, 'Instalar no ecrã inicial'));
  }
  if ('Notification' in window && Notification.permission !== 'granted') {
    body.push(h('button', { class: 'btn btn-ghost', type: 'button', onclick: askNotify }, icon('i-bell'), 'Ligar avisos de prazos'));
  }
  if (s.mode === 'demo') {
    body.push(h('div', { class: 'section-label', text: 'Modo de demonstração' }));
    body.push(h('p', { class: 'hint', text: 'Ainda não está ligada ao Firebase: os dados ficam só neste aparelho.' }));
    body.push(h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => {
      const w = other(state.me); await s.setMember('demo', w); state.me = w; closeSheet(true); paintAvatars(); renderAll(); showToast(`Agora estás a ver como ${FIRST[w]}.`);
    } }, `Experimentar como ${FIRST[other(state.me)]}`));
    body.push(h('button', { class: 'btn btn-link', type: 'button', onclick: () => { try { localStorage.removeItem('cb-demo-v1'); localStorage.removeItem('cb-chat-seen'); } catch (e) { /* */ } location.reload(); } }, 'Repor os dados de exemplo'));
  } else {
    body.push(h('button', { class: 'btn btn-link', type: 'button', onclick: async () => { closeSheet(true); await s.signOut(); } }, 'Sair da conta'));
  }
  openSheet('Perfil', body);
}
let photoTarget = null;
function pickPhoto(who) { photoTarget = who; $('#photo-input').value = ''; $('#photo-input').click(); }
async function onPhotoChosen() {
  const file = $('#photo-input').files[0];
  if (!file || !photoTarget) return;
  try {
    const url = await shrinkPhoto(file, 320);
    await state.store.setPhoto(photoTarget, url);
    showToast('Foto atualizada.');
  } catch (e) { fail(e); }
}
function shrinkPhoto(file, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const src = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - s) / 2, sy = Math.max(0, (img.naturalHeight - s) / 2 - s * 0.08);
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, sx, sy, s, s, 0, 0, size, size);
      URL.revokeObjectURL(src);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = reject;
    img.src = src;
  });
}

/* ─────────────── Folha e aviso ─────────────── */
let lastFocus = null;
function openSheet(title, kids) {
  lastFocus = document.activeElement;
  $('#sheet-title').textContent = title;
  $('#sheet-body').replaceChildren(...kids);
  $('#sheet').hidden = false; $('#sheet-backdrop').hidden = false;
  paintAvatars();
  pushLayer('sheet', hideSheet);
  setTimeout(() => $('[data-close-sheet]').focus(), 30);
}
function hideSheet() {
  $('#sheet').hidden = true; $('#sheet-backdrop').hidden = true;
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
function closeSheet(fromUser) { if (!$('#sheet').hidden) popLayer(fromUser); }

let toastTimer = null, toastUndo = null;
function showToast(text, undo) {
  $('#toast-text').textContent = text;
  toastUndo = undo || null;
  $('#toast-undo').hidden = !undo;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').hidden = true; toastUndo = null; }, undo ? 6000 : 3500);
}

/* ─────────────── Arranque ─────────────── */
function renderAll() { renderBoard(); renderChatBadge(); if (state.screen === 'chat') renderChat(); if (state.screen === 'history') renderHistory(); }

function stopWatching() { state.unsubs.forEach(u => { try { u(); } catch (e) { /* */ } }); state.unsubs = []; }
function startWatching() {
  const s = state.store;
  const onErr = (e) => { console.error(e); showToast('Sem acesso aos dados. Confirma as regras do Firestore (ver guia).'); };
  state.unsubs.push(s.watchTasks(list => { state.tasks = list; renderBoard(); if (state.screen === 'history') renderHistory(); if (state.screen === 'chat') renderChat(); }, onErr));
  state.unsubs.push(s.watchMessages(list => {
    state.messages = list;
    if (state.screen === 'chat') { renderChat(); markChatSeen(); } else renderChatBadge();
  }, onErr));
  state.unsubs.push(s.watchProfiles(p => { state.profiles = p; paintAvatars(); }));
}

function authMessage(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found') || c.includes('invalid-login')) return 'Email ou palavra-passe errados. Tenta outra vez.';
  if (c.includes('invalid-email')) return 'Esse email não parece completo. Confirma que tem @ e o domínio.';
  if (c.includes('too-many-requests')) return 'Muitas tentativas seguidas. Espera um minuto e tenta outra vez.';
  if (c.includes('network')) return 'Sem ligação à internet. Liga os dados ou o Wi-Fi e tenta outra vez.';
  return 'Não foi possível entrar. Tenta outra vez daqui a pouco.';
}

function bind() {
  $$('.tab').forEach(t => t.addEventListener('click', () => show(t.dataset.tab)));
  $('#btn-add').addEventListener('click', () => openForm(null));
  $('#btn-bell').addEventListener('click', openReminders);
  $('#btn-profile').addEventListener('click', openProfile);
  $$('[data-back]').forEach(b => b.addEventListener('click', closeForm));
  $('#task-form').addEventListener('submit', saveForm);
  $('#f-title').addEventListener('input', () => { if ($('#f-title').value.trim()) { $('#f-title').removeAttribute('aria-invalid'); $('#f-title-error').hidden = true; } });
  $('#f-delete').addEventListener('click', deleteTask);
  $$('[data-pick-who]').forEach(b => b.addEventListener('click', () => setFormWho(b.dataset.pickWho)));
  $$('[data-group="kind"] .pill').forEach(b => b.addEventListener('click', () => { state.form.kind = b.dataset.val; setPressed('kind', b.dataset.val); }));
  $$('[data-group="repeat"] .pill').forEach(b => b.addEventListener('click', () => { state.form.repeat = b.dataset.val; setPressed('repeat', b.dataset.val); $('#f-repeat-hint').hidden = !b.dataset.val; }));
  $$('[data-group="hist"] .pill').forEach(b => b.addEventListener('click', () => { state.hist = b.dataset.val; setPressed('hist', b.dataset.val); renderHistory(); }));
  $('#chat-form').addEventListener('submit', (e) => { e.preventDefault(); const i = $('#chat-input'); const v = i.value; i.value = ''; sendText(v); });
  $$('[data-quick]').forEach(b => b.addEventListener('click', () => sendText(b.dataset.quick)));
  $('#btn-share-task').addEventListener('click', openShareTask);
  $('#toast-undo').addEventListener('click', () => { const u = toastUndo; $('#toast').hidden = true; toastUndo = null; if (u) u(); });
  $('[data-close-sheet]').addEventListener('click', () => closeSheet(true));
  $('#sheet-backdrop').addEventListener('click', () => closeSheet(true));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(true); });
  $('#photo-input').addEventListener('change', onPhotoChosen);
  $$('.who-btn').forEach(b => b.addEventListener('click', async () => {
    const who = b.dataset.who;
    try { await state.store.setMember(state.user.uid, who); state.me = who; enterApp(); } catch (e) { fail(e); }
  }));

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#login-email').value.trim(), pass = $('#login-pass').value;
    const err = $('#login-error');
    if (!email || !pass) { err.textContent = 'Escreve o email e a palavra-passe.'; err.hidden = false; return; }
    const btn = e.submitter || $('#login-form .btn-primary');
    btn.disabled = true; btn.textContent = 'A entrar…'; err.hidden = true;
    try { await state.store.signIn(email, pass); }
    catch (ex) { err.textContent = authMessage(ex); err.hidden = false; }
    btn.disabled = false; btn.textContent = 'Entrar';
  });
  $('#login-reset').addEventListener('click', async () => {
    const email = $('#login-email').value.trim();
    const err = $('#login-error');
    if (!email) { err.textContent = 'Escreve primeiro o teu email, e depois toca aqui outra vez.'; err.hidden = false; return; }
    try { await state.store.resetPassword(email); err.hidden = true; showToast('Enviámos um email para criares uma nova palavra-passe.'); }
    catch (ex) { err.textContent = authMessage(ex); err.hidden = false; }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.me) { renderBoard(); } });
}

function enterApp() {
  paintAvatars();
  show('board');
  stopWatching();
  startWatching();
}

async function main() {
  bind();
  try {
    state.store = await createStore();
  } catch (e) {
    console.error(e);
    document.body.insertAdjacentHTML('afterbegin', '<p style="padding:20px">Não foi possível arrancar a app. Confirma o ficheiro firebase-config.js.</p>');
    return;
  }
  state.store.onAuth(async (user) => {
    state.user = user;
    if (!user) { stopWatching(); state.me = null; show('login'); $('#tabbar').hidden = true; return; }
    try { state.me = await state.store.getMember(user.uid); } catch (e) { console.error(e); state.me = null; }
    if (!state.me) { paintAvatars(); show('who'); return; }
    enterApp();
  });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

main();
