(function () {
'use strict';

/* ============================================================
   AvtoZiyo — Admin panel (alohida sahifa)
   Ma'lumotlar index.html bilan bir xil localStorage'da saqlanadi.
   ============================================================ */

var DB_KEY = 'avtoimtihon_offline_profiles_v1';
var LEGACY_KEY = 'avtoimtihon_offline_v1';
var PASS = window.AvtoZiyoPass;
var DAY = 86400000;
var DATA = window.OFFLINE_DATA || {};
var ROLE_LABEL = { student: 'Talaba', teacher: 'Ustoz', admin: 'Administrator' };
var ROLE_ORDER = { admin: 0, teacher: 1, student: 2 };
var MODE_LABEL = { practice: 'Mashq', exam: 'Imtihon', wrong: 'Xatolar' };

var ICONS = {
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  crown: '<path d="M2 18h20l-2-9-5 4-3-7-3 7-5-4-2 9z"/><line x1="2" y1="21" x2="22" y2="21"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  check: '<polyline points="20 6 9 17 4 12"/>'
};

function ic(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function norm(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[\u2018\u2019\u02BB\u02BC\u00B4`']/g, "'");
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function fmtDate(ts) { var d = new Date(ts); return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear(); }
function fmtClock(ts) { var d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function fmtWhen(ts) {
  if (!ts) return '—';
  var n = new Date();
  var day0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  if (ts >= day0) return 'Bugun, ' + fmtClock(ts);
  if (ts >= day0 - DAY) return 'Kecha, ' + fmtClock(ts);
  return fmtDate(ts);
}
function fmtDur(sec) {
  if (sec == null || isNaN(sec)) return '—';
  sec = Math.max(0, Math.round(sec));
  return Math.floor(sec / 60) + ':' + pad2(sec % 60);
}
function initials(name) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); }).join('') || '?';
}
function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* ---------- Saqlash (index.html bilan bir xil format) ---------- */
function normalizeNotices(list) {
  if (!Array.isArray(list)) return [];
  var seen = {}, out = [];
  list.forEach(function (n) {
    if (!n || typeof n !== 'object') return;
    var text = String(n.text || n.body || '').trim();
    if (!text) return;
    var id = String(n.id || '').trim();
    var at = Number(n.at) || 0;
    if (!id) id = 'ntc_' + (at || Date.now()) + '_' + (out.length + 1);
    if (seen[id]) return;
    seen[id] = 1;
    out.push({ id: id, text: text.slice(0, 600), at: at || Date.now(), from: String(n.from || 'Ustoz').slice(0, 80) });
  });
  out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  return out.slice(0, 30);
}
function emptyStore() {
  return { progress: {}, history: [], wrong: {}, solved: {}, examBest: null, notices: [], schema: (DATA.meta && DATA.meta.schema) || 1 };
}
function normalizeStore(o) {
  o = o || {};
  return {
    progress: (o.progress && typeof o.progress === 'object') ? o.progress : {},
    history: Array.isArray(o.history) ? o.history : [],
    wrong: (o.wrong && typeof o.wrong === 'object') ? o.wrong : {},
    solved: (o.solved && typeof o.solved === 'object' && !Array.isArray(o.solved)) ? o.solved : {},
    examBest: (typeof o.examBest === 'number' ? o.examBest : null),
    notices: normalizeNotices(o.notices),
    schema: (DATA.meta && DATA.meta.schema) || 1
  };
}
function normalizeUser(u) {
  if (u.role === 'student' && !u.login) u.login = String(u.id).replace(/^stu_/, '');
  if (u.role === 'teacher' && !u.login) u.login = 'ustoz';
  if (u.role === 'admin' && !u.login) u.login = 'admin';
  if (!u.password) u.password = u.role === 'teacher' ? 'ustoz123' : (u.role === 'admin' ? 'admin' : '1234');
  if (PASS) PASS.migrate(u);
  if (typeof u.phone !== 'string') u.phone = '';
  if (typeof u.address !== 'string') u.address = '';
  if (u.paymentStatus !== 'paid' && u.paymentStatus !== 'remaining' && u.paymentStatus !== 'unpaid') u.paymentStatus = 'unpaid';
  var payLeft = Number(u.paymentLeft);
  u.paymentLeft = (isFinite(payLeft) && payLeft > 0 && u.paymentStatus === 'remaining') ? Math.floor(payLeft) : 0;
  if (typeof u.vipUntil !== 'number') u.vipUntil = 0;
  if (typeof u.lastSeen !== 'number') u.lastSeen = 0;
  u.blocked = !!u.blocked;
  return u;
}
function createDefaultDB() {
  var db = {
    version: 1,
    users: [
      { id: 'admin_1', name: 'Administrator', role: 'admin', group: '', login: 'admin', password: 'admin', phone: '', vipUntil: 0, blocked: false, lastSeen: 0 },
      { id: 'tea_ustoz', name: 'Ustoz', role: 'teacher', group: '', login: 'ustoz', password: 'ustoz123', phone: '', vipUntil: 0, blocked: false, lastSeen: 0 },
      { id: 'stu_talaba1', name: 'Talaba 1', role: 'student', group: '1-guruh', login: 'talaba1', password: '1234', phone: '', vipUntil: 0, blocked: false, lastSeen: 0 }
    ].map(normalizeUser),
    data: {},
    topicMoves: {},
    topicCopies: {},
    topicOrder: [],
    topicQOrder: {},
    customQuestions: {},
    customTopics: [],
    removedTopics: [],
    topicEdits: {},
    questionEdits: {}
  };
  db.data.stu_talaba1 = emptyStore();
  try {
    var leg = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
    if (leg && typeof leg === 'object') db.data.stu_talaba1 = normalizeStore(leg);
  } catch (e) {}
  return db;
}
function loadDB() {
  try {
    var saved = JSON.parse(localStorage.getItem(DB_KEY) || 'null');
    if (saved && Array.isArray(saved.users)) {
      var changed = false;
      var users = saved.users.filter(function (u) {
        return u && u.id && u.name && (u.role === 'teacher' || u.role === 'student' || u.role === 'admin');
      }).map(function (u) {
        var before = u.password;
        u = normalizeUser(u);
        if (u.password !== before) changed = true;
        return u;
      });
      var out = {
        version: 1,
        users: users,
        data: (saved.data && typeof saved.data === 'object') ? saved.data : {},
        topicMoves: (saved.topicMoves && typeof saved.topicMoves === 'object' && !Array.isArray(saved.topicMoves)) ? saved.topicMoves : {},
        topicCopies: (saved.topicCopies && typeof saved.topicCopies === 'object' && !Array.isArray(saved.topicCopies)) ? saved.topicCopies : {},
        topicOrder: Array.isArray(saved.topicOrder) ? saved.topicOrder : [],
        topicQOrder: (saved.topicQOrder && typeof saved.topicQOrder === 'object' && !Array.isArray(saved.topicQOrder)) ? saved.topicQOrder : {},
        customQuestions: (saved.customQuestions && typeof saved.customQuestions === 'object' && !Array.isArray(saved.customQuestions)) ? saved.customQuestions : {},
        customTopics: Array.isArray(saved.customTopics) ? saved.customTopics : [],
        removedTopics: Array.isArray(saved.removedTopics) ? saved.removedTopics : [],
        topicEdits: (saved.topicEdits && typeof saved.topicEdits === 'object' && !Array.isArray(saved.topicEdits)) ? saved.topicEdits : {},
        questionEdits: (saved.questionEdits && typeof saved.questionEdits === 'object' && !Array.isArray(saved.questionEdits)) ? saved.questionEdits : {}
      };
      if (changed) { try { localStorage.setItem(DB_KEY, JSON.stringify(out)); } catch (e) {} }
      return out;
    }
  } catch (e) {}
  var db = createDefaultDB();
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {}
  return db;
}

var DB = loadDB();
function saveDB() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); }
  catch (e) { toast('Saqlashda xatolik: brauzer xotirasi to‘lgan bo‘lishi mumkin'); }
}

/* ---------- Onlayn rejim (Supabase RPC) ---------- */
var ONL = !!(window.AvtoZiyoOnline && window.AvtoZiyoOnline.enabled);
var ADM_ONLINE_KEY = 'avtoziyo_admin_session_v2';
var ADMIN_TOKEN = '';
var admSyncAt = null;
var admPollTimer = null;
var admLoading = false;
var admBusy = false;
function emptyOnlineDB() {
  return {
    version: 1, users: [], data: {},
    topicMoves: {}, topicCopies: {}, topicOrder: [], topicQOrder: {},
    customQuestions: {}, customTopics: [], removedTopics: [], topicEdits: {}, questionEdits: {}
  };
}
if (ONL) DB = emptyOnlineDB();
function mapProfile(me) {
  if (!me) return null;
  var payStatus = (me.paymentStatus === 'paid' || me.paymentStatus === 'remaining' || me.paymentStatus === 'unpaid') ? me.paymentStatus : 'unpaid';
  var payLeft = Math.max(0, Math.floor(Number(me.paymentLeft) || 0));
  if (payStatus !== 'remaining') payLeft = 0;
  return {
    id: String(me.id), name: me.name || 'Foydalanuvchi', login: me.login || '', phone: me.phone || '', address: me.address || '',
    role: me.role || 'student', group: me.group || '', vipUntil: Number(me.vipUntil) || 0,
    blocked: !!me.blocked, attemptsUsed: Number(me.attemptsUsed) || 0,
    paymentStatus: payStatus, paymentLeft: payLeft,
    lastSeen: Number(me.lastSeen) || 0, created: Number(me.created) || 0
  };
}
function onlineErrMsg(code, fallback) {
  var map = {
    BAD_CREDENTIALS: 'Login yoki parol noto‘g‘ri',
    BLOCKED: 'Bu hisob bloklangan',
    FORBIDDEN: 'Bu hisob administrator emas',
    AUTH: 'Sessiya muddati tugadi. Qaytadan kiring.',
    NETWORK: 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.',
    TOO_BIG: 'Fayl hajmi juda katta',
    BAD_DATA: 'Ma’lumot formati noto‘g‘ri'
  };
  return map[code] || fallback || 'Xatolik yuz berdi. Birozdan so‘ng urinib ko‘ring.';
}
function onlineErrText(err, fallback) {
  if (err && err.code === 'NETWORK') return onlineErrMsg('NETWORK');
  return fallback || 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.';
}
function onlineReadAdmSession() {
  try {
    var raw = sessionStorage.getItem(ADM_ONLINE_KEY);
    if (!raw) return null;
    var s = JSON.parse(raw);
    return (s && s.token) ? s : null;
  } catch (e) { return null; }
}
function onlineSaveAdmSession() {
  try {
    if (ADMIN_TOKEN) sessionStorage.setItem(ADM_ONLINE_KEY, JSON.stringify({ token: ADMIN_TOKEN }));
    else sessionStorage.removeItem(ADM_ONLINE_KEY);
  } catch (e) {}
}
function onlineLoadAdminData() {
  if (!ADMIN_TOKEN) return Promise.resolve({ ok: false, auth: false });
  return window.AvtoZiyoOnline.call('api_staff_sync', {
    p_token: ADMIN_TOKEN, p_users_since: null, p_data_since: null, p_content_since: null
  }).then(function (res) {
    if (!res || !res.ok) {
      if (res && (res.code === 'AUTH' || res.code === 'FORBIDDEN')) return { ok: false, auth: true };
      return { ok: false, retry: true };
    }
    var users = (res.users || []).map(mapProfile).filter(function (u) { return u && u.id; });
    var data = {};
    var dmap = (res.data && typeof res.data === 'object') ? res.data : {};
    Object.keys(dmap).forEach(function (uid) { data[uid] = normalizeStore(dmap[uid]); });
    DB.users = users;
    DB.data = data;
    if (res.content && typeof res.content === 'object') {
      var c = res.content;
      DB.customTopics = Array.isArray(c.customTopics) ? c.customTopics.filter(function (t) { return t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string' && t.name.trim(); }) : [];
      DB.removedTopics = Array.isArray(c.removedTopics) ? c.removedTopics.filter(function (x) { return typeof x === 'string'; }) : [];
      DB.customQuestions = (c.customQuestions && typeof c.customQuestions === 'object' && !Array.isArray(c.customQuestions)) ? c.customQuestions : {};
      DB.topicEdits = (c.topicEdits && typeof c.topicEdits === 'object' && !Array.isArray(c.topicEdits)) ? c.topicEdits : {};
      DB.questionEdits = (c.questionEdits && typeof c.questionEdits === 'object' && !Array.isArray(c.questionEdits)) ? c.questionEdits : {};
      DB.topicOrder = Array.isArray(c.topicOrder) ? c.topicOrder : [];
      DB.topicQOrder = (c.topicQOrder && typeof c.topicQOrder === 'object' && !Array.isArray(c.topicQOrder)) ? c.topicQOrder : {};
      DB.topicMoves = (c.topicMoves && typeof c.topicMoves === 'object' && !Array.isArray(c.topicMoves)) ? c.topicMoves : {};
      DB.topicCopies = (c.topicCopies && typeof c.topicCopies === 'object' && !Array.isArray(c.topicCopies)) ? c.topicCopies : {};
    }
    if (res.sync_at) admSyncAt = res.sync_at;
    return { ok: true };
  }, function () {
    return { ok: false, retry: true };
  });
}
function onlineAdminEnd(msg) {
  if (ADMIN_TOKEN) window.AvtoZiyoOnline.call('api_logout', { p_token: ADMIN_TOKEN }).catch(function () {});
  ADMIN_TOKEN = '';
  onlineSaveAdmSession();
  ADMIN = null;
  admSyncAt = null;
  clearInterval(admPollTimer); admPollTimer = null;
  DB = emptyOnlineDB();
  try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (e) {}
  renderLogin();
  if (msg) toast(msg);
}
function onlineAdminRefresh() {
  if (!ONL || !ADMIN || !ADMIN_TOKEN || admLoading) return;
  admLoading = true;
  onlineLoadAdminData().then(function (out) {
    admLoading = false;
    if (!ADMIN) return;
    if (out && out.ok) {
      if (state.tab === 'results' && !admBusy) renderResultsBody();
    } else if (out && out.auth) {
      onlineAdminEnd(onlineErrMsg('AUTH'));
    }
  });
}
function onlineRestoreAdmin() {
  if (!ADMIN_TOKEN) return Promise.resolve({ ok: false, auth: true });
  return window.AvtoZiyoOnline.call('api_me', { p_token: ADMIN_TOKEN, p_content_since: null }).then(function (res) {
    if (!res) return { ok: false, retry: true };
    if (!res.ok) return res.code === 'AUTH' ? { ok: false, auth: true } : { ok: false, retry: true };
    if (!res.me || res.me.role !== 'admin' || res.me.blocked) return { ok: false, auth: true };
    var mapped = mapProfile(res.me);
    return onlineLoadAdminData().then(function (out) {
      if (!out || !out.ok) return out || { ok: false, retry: true };
      ADMIN = userById(mapped.id) || mapped;
      return { ok: true };
    });
  }, function () { return { ok: false, retry: true }; });
}
function startAdminPoll() {
  clearInterval(admPollTimer);
  admPollTimer = setInterval(function () { if (!document.hidden) onlineAdminRefresh(); }, 20000);
}
function renderOnlineWait(msg, retry) {
  var main = document.getElementById('adm-main');
  var titleEl = document.getElementById('adm-title');
  var subEl = document.getElementById('adm-sub');
  if (titleEl) titleEl.textContent = 'Admin panel';
  if (subEl) subEl.textContent = '';
  setAdminChrome(false);
  if (!main) return;
  main.innerHTML = '<div class="adm-login-wrap"><div class="adm-login-card adm-panel" style="text-align:center">' +
    '<div class="adm-login-head" style="justify-content:center"><span class="adm-login-ico">' + ic('shield') + '</span><div><h2>AvtoZiyo Admin</h2><p>' + esc(msg || 'Yuklanmoqda...') + '</p></div></div>' +
    (retry ? '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button type="button" class="adm-btn adm-btn-primary" data-act="online-retry">Qayta urinish</button><button type="button" class="adm-btn adm-btn-ghost" data-act="online-forget">Boshqa hisob bilan kirish</button></div>' : '') +
  '</div></div>';
}

/* ---------- Admin sessiyasi (login/parol bilan himoya) ---------- */
var ADMIN_SESSION_KEY = 'avtoziyo_admin_auth_v1';
function adminSessionGet() {
  try {
    var id = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!id) return null;
    var u = userById(id);
    return (u && u.role === 'admin' && !u.blocked) ? u : null;
  } catch (e) { return null; }
}
function adminSessionSet(u) {
  try {
    if (u) sessionStorage.setItem(ADMIN_SESSION_KEY, u.id);
    else sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch (e) {}
}
var ADMIN = ONL ? null : adminSessionGet();

function userById(id) {
  for (var i = 0; i < DB.users.length; i++) { if (DB.users[i].id === id) return DB.users[i]; }
  return null;
}
function getStore(id) {
  if (!DB.data[id] || typeof DB.data[id] !== 'object') DB.data[id] = emptyStore();
  if (!Array.isArray(DB.data[id].history)) DB.data[id].history = [];
  return DB.data[id];
}
function isStudent(u) { return !!(u && u.role === 'student'); }
function entryPct(h) {
  if (!h) return 0;
  if (typeof h.pct === 'number') return h.pct;
  if (h.total) return Math.round((h.correct || 0) / h.total * 100);
  return 0;
}
function pctChip(p) {
  if (p == null) return '<span class="adm-muted">—</span>';
  var cls = p >= 80 ? 'ok' : (p >= 50 ? 'warn' : 'bad');
  return '<span class="adm-chip ' + cls + '">' + p + '%</span>';
}

function allAttempts() {
  var rows = [];
  DB.users.forEach(function (u) {
    if (!isStudent(u)) return;
    getStore(u.id).history.forEach(function (x) { if (x) rows.push({ user: u, h: x }); });
  });
  rows.sort(function (a, b) { return (b.h.date || 0) - (a.h.date || 0); });
  return rows;
}

/* ---------- State ---------- */
var state = { tab: 'results', resQ: '', resStudent: '' };
var toastTimer = null;
function toast(msg) {
  var el = document.getElementById('adm-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.hidden = true; }, 2700);
}
function tabFromHash() {
  var h = location.hash.replace(/^#\/?/, '').split('?')[0];
  return (h === 'results' || h === 'settings') ? h : 'results';
}
function syncNav() {
  var links = document.querySelectorAll('.adm-nav a[data-tab]');
  for (var i = 0; i < links.length; i++) {
    links[i].classList.toggle('on', links[i].getAttribute('data-tab') === state.tab);
  }
}

/* ---------- Natijalar ---------- */
function filteredAttempts() {
  var rows = allAttempts();
  if (state.resStudent) rows = rows.filter(function (r) { return r.user.id === state.resStudent; });
  var q = norm(state.resQ).trim();
  if (q) {
    rows = rows.filter(function (r) {
      return norm([r.user.name, r.user.group || '', r.h.title || '', MODE_LABEL[r.h.mode] || ''].join(' ')).indexOf(q) >= 0;
    });
  }
  return rows;
}
function resultsPageHtml() {
  var sts = DB.users.filter(isStudent);
  var opts = '<option value="">Barcha talabalar</option>' + sts.map(function (u) {
    return '<option value="' + esc(u.id) + '"' + (state.resStudent === u.id ? ' selected' : '') + '>' + esc(u.name) + (u.group ? ' · ' + esc(u.group) : '') + '</option>';
  }).join('');
  return '<div class="adm-head-row">' +
      '<div><h2>' + ic('chart') + ' Natijalar <span class="adm-count">' + allAttempts().length + '</span></h2>' +
        '<p>Har bir talabaning test topshirish tarixi va natijalari</p></div>' +
    '</div>' +
    '<div class="adm-toolbar">' +
      '<div class="adm-search">' + ic('search') + '<input id="adm-res-q" type="search" placeholder="Talaba, test nomi yoki turi..." value="' + esc(state.resQ) + '" autocomplete="off"></div>' +
      '<select id="adm-res-student" class="adm-select" aria-label="Talaba bo‘yicha filtr">' + opts + '</select>' +
    '</div>' +
    '<div id="adm-res-body"></div>';
}
function resultsBodyHtml(rows) {
  var avg = rows.length ? Math.round(rows.reduce(function (a, r) { return a + entryPct(r.h); }, 0) / rows.length) : 0;
  var exams = rows.filter(function (r) { return r.h.mode === 'exam'; });
  var passed = exams.filter(function (r) { return entryPct(r.h) >= 90; }).length;
  var h = '<div class="adm-stats">' +
    '<div class="adm-stat cyan"><b>' + rows.length + '</b><span>Urinishlar</span></div>' +
    '<div class="adm-stat green"><b>' + avg + '%</b><span>O‘rtacha foiz</span></div>' +
    '<div class="adm-stat gold"><b>' + exams.length + '</b><span>Imtihonlar</span></div>' +
    '<div class="adm-stat red"><b>' + passed + '</b><span>Muvaffaqiyatli imtihon</span></div>' +
  '</div>';
  if (!rows.length) {
    return h + '<div class="adm-table-wrap"><div class="adm-empty">' + ic('chart') + '<div>Hozircha natijalar yo‘q.</div></div></div>';
  }
  var trs = rows.map(function (r) {
    var u = r.user, x = r.h, p = entryPct(x), mode = x.mode || 'practice';
    var mCls = mode === 'exam' ? 'teacher' : (mode === 'wrong' ? 'bad' : 'student');
    var when = x.date ? fmtDate(x.date) + '<br><small class="adm-muted">' + fmtClock(x.date) + '</small>' : '—';
    return '<tr>' +
      '<td class="adm-nowrap">' + when + '</td>' +
      '<td><div class="adm-user"><span class="adm-ava">' + esc(initials(u.name)) + '</span>' +
        '<div><b>' + esc(u.name) + '</b><small>' + esc(u.group || 'Guruhsiz') + '</small></div></div></td>' +
      '<td>' + esc(x.title || '—') + '</td>' +
      '<td><span class="adm-chip ' + mCls + '">' + (MODE_LABEL[mode] || esc(mode)) + '</span></td>' +
      '<td><b>' + (x.correct || 0) + ' / ' + (x.total || 0) + '</b></td>' +
      '<td>' + pctChip(p) + '</td>' +
      '<td>' + fmtDur(x.dur) + '</td>' +
    '</tr>';
  }).join('');
  return h + '<div class="adm-table-wrap"><table class="adm-table" style="min-width:960px"><thead><tr>' +
    '<th>Sana</th><th>Talaba</th><th>Test</th><th>Turi</th><th>Natija</th><th>Foiz</th><th>Davomiylik</th>' +
    '</tr></thead><tbody>' + trs + '</tbody></table></div>';
}
function renderResultsBody() {
  var body = document.getElementById('adm-res-body');
  if (body) body.innerHTML = resultsBodyHtml(filteredAttempts());
}

/* ---------- Sozlamalar ---------- */
function settingsPageHtml() {
  return '<div class="adm-head-row">' +
      '<div><h2>' + ic('settings') + ' Sozlamalar</h2><p>Ma’lumotlarni eksport qilish, import qilish va tozalash</p></div>' +
    '</div>' +
    '<div class="adm-cols">' +
      '<div class="adm-panel">' +
        '<h3>' + ic('download') + ' Eksport</h3>' +
        '<p>Barcha foydalanuvchilar, natijalar, mavzu o‘tkazmalari va nusxalari bitta JSON faylga saqlanadi. Boshqa kompyuterga ko‘chirish yoki zaxira uchun ishlatiladi.</p>' +
        '<div class="adm-panel-actions"><button type="button" class="adm-btn adm-btn-primary" data-act="export">' + ic('download') + ' JSON eksport qilish</button></div>' +
      '</div>' +
      '<div class="adm-panel">' +
        '<h3>' + ic('upload') + ' Import</h3>' +
        '<p>JSON fayldan ma’lumotlarni yuklash. Mavjud profillar, natijalar va sozlamalar almashtiriladi — avval eksport qilib zaxira olish tavsiya etiladi.</p>' +
        '<div class="adm-panel-actions"><label class="adm-btn" for="adm-import-input">' + ic('upload') + ' Fayl tanlash</label>' +
        '<input id="adm-import-input" type="file" accept="application/json,.json" hidden></div>' +
      '</div>' +
      '<div class="adm-panel">' +
        '<h3>' + ic('trash') + ' Natijalarni tozalash</h3>' +
        '<p>Barcha talabalarning progressi, urinishlar tarixi va xatolari o‘chiriladi. Foydalanuvchi profillari saqlanib qoladi.</p>' +
        '<div class="adm-panel-actions"><button type="button" class="adm-btn adm-btn-danger" data-act="clear-results">' + ic('trash') + ' Barcha natijalarni tozalash</button></div>' +
      '</div>' +
      '<div class="adm-panel">' +
        '<h3>' + ic('target') + ' Admin panel haqida</h3>' +
        '<p>Admin panel alohida manzilda ochiladi: onlayn saytda <b data-raw>/admin</b>, oflayn rejimda <b data-raw>admin.html</b> fayli orqali. Oddiy foydalanuvchilar va ustozlar <b data-raw>index.html</b> sahifasida login va parol bilan kirishadi.</p>' +
        (ONL
          ? '<p>Ma’lumotlar <b>serverda (Supabase)</b> saqlanadi, shuning uchun admin panel, ustoz va talabalar turli qurilmalarda bir xil ma’lumotlarni ko‘radi. Import faqat mavzular/savollar sozlamalarini va login bo‘yicha mavjud talabalar natijalarini yangilaydi.</p>'
          : '<p>Ma’lumotlar shu brauzerning <b>localStorage</b> xotirasida saqlanadi, shuning uchun admin panel va sayt bir xil brauzerda bir xil ma’lumotlarni ko‘radi.</p>') +
        '<div class="adm-panel-actions"><a class="adm-btn adm-btn-ghost" href="index.html">' + ic('home') + ' Saytga o‘tish</a></div>' +
      '</div>' +
    '</div>';
}

/* ---------- Amallar ---------- */
function exportDB() {
  var data = {
    app: ONL ? 'AvtoZiyo online' : 'AvtoZiyo offline', exportedAt: new Date().toISOString(),
    users: DB.users, data: DB.data,
    topicMoves: DB.topicMoves || {}, topicCopies: DB.topicCopies || {},
    topicOrder: DB.topicOrder || [], topicQOrder: DB.topicQOrder || {},
    customQuestions: DB.customQuestions || {},
    customTopics: DB.customTopics || [], removedTopics: DB.removedTopics || [],
    topicEdits: DB.topicEdits || {}, questionEdits: DB.questionEdits || {}
  };
  var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  var d = new Date();
  a.href = url;
  a.download = 'avtoziyo-admin-' + d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  toast('Eksport qilindi');
}
function importDB(file) {
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function () {
    var obj;
    try { obj = JSON.parse(reader.result); }
    catch (e) { toast('Fayl noto‘g‘ri JSON'); return; }
    if (!obj || !Array.isArray(obj.users) || !obj.data || typeof obj.data !== 'object') {
      toast('Fayl formati mos emas'); return;
    }
    if (!window.confirm(ONL
      ? 'Import qilinsinmi? Serverdagi mavzular/savollar sozlamalari almashtiriladi va mavjud talabalarning (login bo‘yicha) natijalari yoziladi.'
      : 'Import qilinsinmi? Mavjud profillar, natijalar va sozlamalar almashtiriladi.')) return;
    if (ONL) { importDBNetwork(obj); return; }
    var users = obj.users.filter(function (u) {
      return u && u.id && u.name && (u.role === 'teacher' || u.role === 'student' || u.role === 'admin');
    }).map(normalizeUser);
    var data = {};
    users.forEach(function (u) {
      if (u.role === 'student') data[u.id] = normalizeStore(obj.data[u.id]);
    });
    DB.users = users;
    DB.data = data;
    if (obj.topicMoves && typeof obj.topicMoves === 'object' && !Array.isArray(obj.topicMoves)) DB.topicMoves = obj.topicMoves;
    if (obj.topicCopies && typeof obj.topicCopies === 'object' && !Array.isArray(obj.topicCopies)) DB.topicCopies = obj.topicCopies;
    DB.topicOrder = Array.isArray(obj.topicOrder) ? obj.topicOrder : [];
    DB.topicQOrder = (obj.topicQOrder && typeof obj.topicQOrder === 'object' && !Array.isArray(obj.topicQOrder)) ? obj.topicQOrder : {};
    DB.customQuestions = (obj.customQuestions && typeof obj.customQuestions === 'object' && !Array.isArray(obj.customQuestions)) ? obj.customQuestions : {};
    DB.customTopics = Array.isArray(obj.customTopics) ? obj.customTopics.filter(function (t) { return t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string' && t.name.trim(); }) : [];
    DB.removedTopics = Array.isArray(obj.removedTopics) ? obj.removedTopics.filter(function (x) { return typeof x === 'string'; }) : [];
    DB.topicEdits = (obj.topicEdits && typeof obj.topicEdits === 'object' && !Array.isArray(obj.topicEdits)) ? obj.topicEdits : {};
    DB.questionEdits = (obj.questionEdits && typeof obj.questionEdits === 'object' && !Array.isArray(obj.questionEdits)) ? obj.questionEdits : {};
    saveDB();
    toast('Import yakunlandi');
    render();
  };
  reader.onerror = function () { toast('Faylni o‘qishda xatolik'); };
  reader.readAsText(file);
}
function contentFromImportObj(obj) {
  return {
    customTopics: Array.isArray(obj.customTopics) ? obj.customTopics.filter(function (t) { return t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string' && t.name.trim(); }) : [],
    removedTopics: Array.isArray(obj.removedTopics) ? obj.removedTopics.filter(function (x) { return typeof x === 'string'; }) : [],
    customQuestions: (obj.customQuestions && typeof obj.customQuestions === 'object' && !Array.isArray(obj.customQuestions)) ? obj.customQuestions : {},
    topicEdits: (obj.topicEdits && typeof obj.topicEdits === 'object' && !Array.isArray(obj.topicEdits)) ? obj.topicEdits : {},
    questionEdits: (obj.questionEdits && typeof obj.questionEdits === 'object' && !Array.isArray(obj.questionEdits)) ? obj.questionEdits : {},
    topicOrder: Array.isArray(obj.topicOrder) ? obj.topicOrder : [],
    topicQOrder: (obj.topicQOrder && typeof obj.topicQOrder === 'object' && !Array.isArray(obj.topicQOrder)) ? obj.topicQOrder : {},
    topicMoves: (obj.topicMoves && typeof obj.topicMoves === 'object' && !Array.isArray(obj.topicMoves)) ? obj.topicMoves : {},
    topicCopies: (obj.topicCopies && typeof obj.topicCopies === 'object' && !Array.isArray(obj.topicCopies)) ? obj.topicCopies : {}
  };
}
function importDBNetwork(obj) {
  if (!ADMIN_TOKEN) { toast(onlineErrMsg('AUTH')); return; }
  if (admBusy) return;
  admBusy = true;
  var stores = {};
  var fileUsers = Array.isArray(obj.users) ? obj.users : [];
  fileUsers.forEach(function (u) {
    if (!u || u.role !== 'student') return;
    var key = String(u.login || '').trim();
    if (!key) return;
    stores[key.toLowerCase()] = normalizeStore(obj.data ? obj.data[u.id] : {});
  });
  var content = contentFromImportObj(obj);
  toast('Import qilinmoqda...');
  window.AvtoZiyoOnline.call('api_admin_import', { p_token: ADMIN_TOKEN, p_content: content, p_stores: stores }).then(function (res) {
    admBusy = false;
    if (!res) { toast('Serverdan javob kelmadi'); return; }
    if (!res.ok) {
      if (res.code === 'AUTH' || res.code === 'FORBIDDEN') { onlineAdminEnd(onlineErrMsg(res.code)); return; }
      toast(onlineErrMsg(res.code, 'Importda xatolik'));
      return;
    }
    var skippedNote = res.skipped ? ' (' + res.skipped + ' ta yangi/notanish talaba o‘tkazilmadi)' : '';
    toast('Import yakunlandi: ' + res.imported + ' talaba' + skippedNote);
    onlineAdminRefresh();
    render();
  }, function (err) {
    admBusy = false;
    toast(onlineErrText(err, 'Importda xatolik'));
  });
}
function clearAllResults() {
  if (!window.confirm('Barcha talabalarning natijalari va progressi o‘chirilsinmi? Bu amalni qaytarib bo‘lmaydi.')) return;
  if (ONL) {
    if (!ADMIN_TOKEN || admBusy) return;
    admBusy = true;
    window.AvtoZiyoOnline.call('api_admin_clear_results', { p_token: ADMIN_TOKEN }).then(function (res) {
      admBusy = false;
      if (!res) { toast('Serverdan javob kelmadi'); return; }
      if (!res.ok) {
        if (res.code === 'AUTH' || res.code === 'FORBIDDEN') { onlineAdminEnd(onlineErrMsg(res.code)); return; }
        toast(onlineErrMsg(res.code, 'Tozalashda xatolik'));
        return;
      }
      DB.users.forEach(function (u) { if (isStudent(u)) DB.data[u.id] = emptyStore(); });
      toast('Barcha natijalar tozalandi');
      render();
    }, function (err) {
      admBusy = false;
      toast(onlineErrText(err, 'Tozalashda xatolik'));
    });
    return;
  }
  DB.users.forEach(function (u) { if (isStudent(u)) DB.data[u.id] = emptyStore(); });
  saveDB();
  toast('Barcha natijalar tozalandi');
  render();
}

/* ---------- Render ---------- */
function setAdminChrome(on) {
  var els = document.querySelectorAll('[data-admin-only]');
  for (var i = 0; i < els.length; i++) {
    if (on) els[i].removeAttribute('hidden'); else els[i].setAttribute('hidden', '');
  }
}
function renderLogin() {
  setAdminChrome(false);
  var titleEl = document.getElementById('adm-title');
  var subEl = document.getElementById('adm-sub');
  var main = document.getElementById('adm-main');
  if (titleEl) titleEl.textContent = 'Admin kirish';
  if (subEl) subEl.textContent = 'Boshqaruv paneliga kirish uchun login va parolni kiriting';
  if (!main) return;
  var hasDefault = !ONL && DB.users.some(function (u) { return u.role === 'admin' && u.login === 'admin' && !u.blocked && PASS && PASS.check(u, 'admin'); });
  main.innerHTML = '<div class="adm-login-wrap"><form class="adm-login-card adm-panel" id="adm-login-form" novalidate>' +
    '<div class="adm-login-head"><span class="adm-login-ico">' + ic('shield') + '</span><div><h2>Admin panel</h2><p>Faqat administratorlar uchun</p></div></div>' +
    '<div class="adm-field"><label for="adm-login-user">Login</label><input id="adm-login-user" type="text" placeholder="Login" autocomplete="username" autofocus></div>' +
    '<div class="adm-field"><label for="adm-login-pass">Parol</label><input id="adm-login-pass" type="password" placeholder="Parol" autocomplete="current-password"></div>' +
    '<p class="adm-form-error" id="adm-login-error" hidden></p>' +
    '<button type="submit" class="adm-btn adm-btn-primary adm-login-btn">' + ic('lock') + ' Kirish</button>' +
    (hasDefault ? '<p class="adm-login-hint">Boshlang‘ich hisob: <b data-raw>admin</b> / <b data-raw>admin</b>. Birinchi kirishdan so‘ng parolni almashtiring.</p>' : '') +
  '</form></div>';
  var f = document.getElementById('adm-login-user');
  if (f) { try { f.focus(); } catch (e) {} }
}
function tryAdminLogin() {
  var uEl = document.getElementById('adm-login-user'), pEl = document.getElementById('adm-login-pass');
  var err = document.getElementById('adm-login-error');
  var login = uEl ? uEl.value.trim() : '', pass = pEl ? pEl.value : '';
  function fail(msg) {
    if (err) { err.textContent = msg; err.hidden = false; }
    if (pEl) { pEl.value = ''; pEl.focus(); }
  }
  if (!login || !pass) { fail('Login va parolni kiriting'); return; }
  if (ONL) {
    if (admBusy) return;
    admBusy = true;
    if (err) err.hidden = true;
    var btn = document.querySelector('#adm-login-form button[type="submit"]');
    if (btn) btn.disabled = true;
    window.AvtoZiyoOnline.call('api_login', { p_login: login, p_password: pass, p_content_since: null }).then(function (res) {
      admBusy = false;
      if (btn) btn.disabled = false;
      if (!res || !res.ok) {
        if (res && res.code === 'BLOCKED') fail(onlineErrMsg('BLOCKED'));
        else fail(onlineErrMsg(res && res.code, 'Kirishda xatolik'));
        return;
      }
      if (!res.me || res.me.role !== 'admin' || res.me.blocked) {
        if (res.token) window.AvtoZiyoOnline.call('api_logout', { p_token: res.token }).catch(function () {});
        fail(res.me && res.me.role !== 'admin' ? 'Bu hisob administrator emas' : onlineErrMsg('BLOCKED'));
        return;
      }
      ADMIN_TOKEN = res.token || '';
      onlineSaveAdmSession();
      if (err) err.hidden = true;
      renderOnlineWait('Ma’lumotlar yuklanmoqda...', false);
      onlineRestoreAdmin().then(function (out) {
        if (!ADMIN_TOKEN) return;
        if (out && out.ok) {
          startAdminPoll();
          render();
          toast('Xush kelibsiz, ' + ADMIN.name);
        } else if (out && out.retry) {
          renderOnlineWait('Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.', true);
        } else {
          onlineAdminEnd(onlineErrMsg('AUTH'));
        }
      });
    }, function (e2) {
      admBusy = false;
      if (btn) btn.disabled = false;
      fail(onlineErrText(e2, 'Kirishda xatolik'));
    });
    return;
  }
  var u = null;
  for (var i = 0; i < DB.users.length; i++) {
    if (DB.users[i].role === 'admin' && DB.users[i].login === login) { u = DB.users[i]; break; }
  }
  if (!u || !PASS.check(u, pass)) { fail('Login yoki parol noto‘g‘ri'); return; }
  if (u.blocked) { fail('Bu hisob bloklangan'); return; }
  if (err) err.hidden = true;
  ADMIN = u;
  adminSessionSet(u);
  render();
  toast('Xush kelibsiz, ' + u.name);
}
function adminLogout() {
  if (ONL) { onlineAdminEnd('Admin paneldan chiqdingiz'); return; }
  ADMIN = null;
  adminSessionSet(null);
  renderLogin();
  toast('Admin paneldan chiqdingiz');
}

function render() {
  if (!ADMIN) { renderLogin(); return; }
  setAdminChrome(true);
  syncNav();
  var titleEl = document.getElementById('adm-title');
  var subEl = document.getElementById('adm-sub');
  var main = document.getElementById('adm-main');
  if (!main) return;
  if (state.tab === 'settings') {
    if (titleEl) titleEl.textContent = 'Sozlamalar';
    if (subEl) subEl.textContent = 'Ma’lumotlarni saqlash, eksport va import';
    main.innerHTML = settingsPageHtml();
    return;
  }
  state.tab = 'results';
  if (titleEl) titleEl.textContent = 'Natijalar';
  if (subEl) subEl.textContent = 'Talabalarning barcha test urinishlari';
  main.innerHTML = resultsPageHtml();
  renderResultsBody();
}

/* ---------- Events ---------- */
document.addEventListener('click', function (e) {
  var t = e.target;
  if (!t || !t.closest) return;
  if (t.closest('#adm-logout')) { adminLogout(); return; }
  var el = t.closest('[data-act]');
  if (!el) return;
  var act = el.getAttribute('data-act');
  if (act === 'export') exportDB();
  else if (act === 'clear-results') clearAllResults();
  else if (act === 'online-retry') {
    if (!ADMIN_TOKEN) { onlineAdminEnd(); return; }
    renderOnlineWait('Qayta urinilmoqda...', false);
    onlineRestoreAdmin().then(function (out) {
      if (!ADMIN_TOKEN) return;
      if (out && out.ok) { startAdminPoll(); render(); toast('Xush kelibsiz, ' + ADMIN.name); }
      else if (out && out.retry) renderOnlineWait('Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.', true);
      else onlineAdminEnd(onlineErrMsg('AUTH'));
    });
  }
  else if (act === 'online-forget') { onlineAdminEnd(); }
});
document.addEventListener('input', function (e) {
  if (!e.target) return;
  if (e.target.id === 'adm-res-q') { state.resQ = e.target.value; renderResultsBody(); }
});
document.addEventListener('change', function (e) {
  if (!e.target) return;
  if (e.target.id === 'adm-res-student') { state.resStudent = e.target.value; renderResultsBody(); }
  else if (e.target.id === 'adm-import-input') { importDB(e.target.files && e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('submit', function (e) {
  if (e.target && e.target.id === 'adm-login-form') { e.preventDefault(); tryAdminLogin(); }
});
window.addEventListener('hashchange', function () {
  state.tab = tabFromHash();
  render();
});
window.addEventListener('storage', function (e) {
  if (ONL) return;
  if (e.key !== DB_KEY && e.key !== null) return;
  DB = loadDB();
  if (ADMIN) {
    var cur = userById(ADMIN.id);
    if (!cur || cur.role !== 'admin' || cur.blocked) {
      ADMIN = null;
      adminSessionSet(null);
      renderLogin();
      toast('Admin sessiyasi yakunlandi');
      return;
    }
    ADMIN = cur;
  }
  render();
});

document.addEventListener('visibilitychange', function () {
  if (ONL && !document.hidden && ADMIN) onlineAdminRefresh();
});
window.addEventListener('focus', function () {
  if (ONL && ADMIN) onlineAdminRefresh();
});

/* ---------- Init ---------- */
state.tab = tabFromHash();
if (ONL) {
  var footNote = document.getElementById('adm-foot-note');
  if (footNote) footNote.textContent = 'Onlayn boshqaruv paneli';
}
if (ONL) {
  var s0 = onlineReadAdmSession();
  if (s0 && s0.token) {
    ADMIN_TOKEN = s0.token;
    renderOnlineWait('Sessiya tekshirilmoqda...', false);
    onlineRestoreAdmin().then(function (out) {
      if (!ADMIN_TOKEN) return;
      if (out && out.ok) {
        startAdminPoll();
        render();
      } else if (out && out.retry) {
        renderOnlineWait('Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.', true);
      } else {
        onlineAdminEnd(onlineErrMsg('AUTH'));
      }
    });
  } else {
    render();
  }
} else {
  render();
}

})();
