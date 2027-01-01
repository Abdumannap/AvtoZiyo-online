(function () {
'use strict';

var PASS = window.AvtoZiyoPass;

/* ---------- Onlayn rejim holati (Supabase RPC) ---------- */
var ONLINE = !!(window.AvtoZiyoOnline && window.AvtoZiyoOnline.enabled);
var ONLINE_AUTH_KEY = 'avtoziyo_online_auth_v2';
var ONLINE_CONTENT_KEY = 'avtoziyo_online_content_at_v1';
var PENDING_FINISH_KEY = 'avtoziyo_pending_finish_v1';
var online = {
  token: '', me: null,
  contentAt: null, dataAt: null,
  usersSince: null, dataSince: null,
  staffSyncing: false, staffSyncPromise: null,
  studentSyncing: false,
  lastStudentSync: 0, lastStaffSync: 0,
  contentDirty: false, contentTimer: null, contentInFlight: false,
  storeDirty: false, storeTimer: null, storeInFlight: false,
  suppressStorePush: false,
  contentReady: false, lastContentJson: null,
  pendingContent: null,
  pendingFinishes: [],
  authBusy: false, profileSaving: false, userSaving: false,
  finishFlushing: false, finishFlushPromise: null,
  msgSyncing: false, msgUnsupported: false, msgSending: false,
  tickTimer: null
};
if (ONLINE) { try { online.contentAt = localStorage.getItem(ONLINE_CONTENT_KEY) || null; } catch (e) {} }

/* ---------- Language (Lotin / Кирилл) & transliteration ---------- */
var LANG_KEY = 'avtoziyo_lang';
var LANG = 'lat';
try { var savedLang = localStorage.getItem(LANG_KEY); if (savedLang === 'cyr' || savedLang === 'lat') LANG = savedLang; } catch (e) {}
var APOS_RE = /[\u2018\u2019\u02BB\u02BC\u00B4\u0060\u0027]/;
var APOS_FIND_RE = /[\u2018\u2019\u02BB\u02BC\u00B4\u0060\u0027]/g;
var PROTECT_RE = /(Test\.xuss\.uz|localStorage|JSON|AvtoZiyo|OFFLINE)/g;
var CYR_MAP = { a:'а', b:'б', c:'с', d:'д', e:'е', f:'ф', g:'г', h:'ҳ', i:'и', j:'ж', k:'к', l:'л', m:'м', n:'н', o:'о', p:'п', q:'қ', r:'р', s:'с', t:'т', u:'у', v:'в', w:'в', x:'х', y:'й', z:'з' };
var CYR_FIX = [
  ['Франсия', 'Франция'], ['франсия', 'франция'],
  ['Швейтсария', 'Швейцария'], ['швейтсария', 'швейцария'],
  ['Белгия', 'Бельгия'], ['белгия', 'бельгия'],
  ['Полша', 'Польша'], ['полша', 'польша'],
  ['Компютер', 'Компьютер'], ['компютер', 'компьютер'],
  ['Пулсация', 'Пульсация'], ['пулсация', 'пульсация'],
  ['Аеропорт', 'Аэропорт'], ['аеропорт', 'аэропорт'],
  ['Коеффи', 'Коэффи'], ['коеффи', 'коэффи'],
  ['Оффлине', 'Оффлайн'], ['оффлине', 'оффлайн'],
  ['Онлине', 'Онлайн'], ['онлине', 'онлайн']
];
var CYR_TO_LAT = {
  'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'j','з':'z','и':'i','й':'y',
  'к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f',
  'х':'x','ц':'ts','ч':'ch','ш':'sh','щ':'sh','ъ':"'",'ы':'i','ь':'','э':'e','ю':'yu','я':'ya',
  'ў':"o'",'ғ':"g'",'қ':'q','ҳ':'h','ү':'u','ң':'ng'
};
function latToCyr(str) {
  if (str == null) return str;
  str = String(str);
  if (!/[A-Za-z]/.test(str)) return str;
  var tokens = [];
  var s = str.replace(PROTECT_RE, function (m) { tokens.push(m); return '\uE000' + (tokens.length - 1) + '\uE001'; });
  var out = '', i = 0, n = s.length;
  while (i < n) {
    var ch = s.charAt(i), lo = ch.toLowerCase(), up = ch !== lo;
    if (APOS_RE.test(ch)) {
      var prev0 = i > 0 ? s.charAt(i - 1) : '';
      out += /[A-Za-z]/.test(prev0) ? 'ъ' : ch;
      i++; continue;
    }
    if (!/[A-Za-z]/.test(ch)) { out += ch; i++; continue; }
    var c1lo = (i + 1 < n ? s.charAt(i + 1) : '').toLowerCase();
    var c2raw = i + 2 < n ? s.charAt(i + 2) : '';
    var c2lo = c2raw.toLowerCase();
    var c3lo = (i + 3 < n ? s.charAt(i + 3) : '').toLowerCase();
    if (lo === 'y') {
      if (c1lo === 'o' && APOS_RE.test(c2raw)) { out += up ? 'Й' : 'й'; i++; continue; }
      if (c1lo === 'a') { out += up ? 'Я' : 'я'; i += 2; continue; }
      if (c1lo === 'u') { out += up ? 'Ю' : 'ю'; i += 2; continue; }
      if (c1lo === 'o') { out += up ? 'Ё' : 'ё'; i += 2; continue; }
      if (c1lo === 'e') { out += up ? 'Е' : 'е'; i += 2; continue; }
      out += up ? 'Й' : 'й'; i++; continue;
    }
    if (lo === 's' && c1lo === 'h') { out += up ? 'Ш' : 'ш'; i += 2; continue; }
    if (lo === 'c' && c1lo === 'h') { out += up ? 'Ч' : 'ч'; i += 2; continue; }
    if (lo === 't' && c1lo === 's' && !(c2lo === 'a' || (c2lo === 'i' && c3lo === 'z'))) { out += up ? 'Ц' : 'ц'; i += 2; continue; }
    if ((lo === 'o' || lo === 'g' || lo === 'l') && i + 1 < n && APOS_RE.test(s.charAt(i + 1))) {
      if (lo === 'o') out += up ? 'Ў' : 'ў';
      else if (lo === 'g') out += up ? 'Ғ' : 'ғ';
      else out += up ? 'ЛЬ' : 'ль';
      i += 2; continue;
    }
    if (lo === 'e') {
      var prev2 = i > 0 ? s.charAt(i - 1) : '';
      if (!/[A-Za-z]/.test(prev2)) { out += up ? 'Э' : 'э'; i++; continue; }
      out += up ? 'Е' : 'е'; i++; continue;
    }
    var map = CYR_MAP[lo];
    if (map) out += up ? map.toUpperCase() : map; else out += ch;
    i++;
  }
  for (var f = 0; f < CYR_FIX.length; f++) out = out.split(CYR_FIX[f][0]).join(CYR_FIX[f][1]);
  if (tokens.length) out = out.replace(/\uE000(\d+)\uE001/g, function (_, k) { return tokens[+k]; });
  return out;
}
function cyrToLat(str) {
  if (str == null) return '';
  str = String(str);
  if (!/[\u0400-\u04FF]/.test(str)) return str;
  var out = '';
  for (var i = 0; i < str.length; i++) {
    var ch = str.charAt(i), lo = ch.toLowerCase(), m = CYR_TO_LAT[lo];
    if (m == null) { out += ch; continue; }
    if (ch !== lo && m) out += m.charAt(0).toUpperCase() + m.slice(1);
    else out += m;
  }
  return out;
}
function T(s) {
  if (s == null) return '';
  s = String(s);
  return LANG === 'cyr' ? latToCyr(s) : s;
}
function askConfirm(msg) { return window.confirm(T(msg)); }
function askPrompt(msg, def) { return window.prompt(T(msg), def); }
var TR_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
function trSubtree(root) {
  if (!root) return;
  var stack = [root], node, i;
  while ((node = stack.pop())) {
    if (node.nodeType === 3) {
      var v = node.nodeValue;
      if (v && /[A-Za-z]/.test(v)) {
        var t = latToCyr(v);
        if (t !== v) node.nodeValue = t;
      }
    } else if (node.nodeType === 1) {
      /* Elements marked data-raw keep their exact text (e.g. passwords, file names). */
      if (node.hasAttribute && node.hasAttribute('data-raw')) continue;
      for (i = 0; i < TR_ATTRS.length; i++) {
        var a = TR_ATTRS[i];
        if (node.hasAttribute && node.hasAttribute(a)) {
          var av = node.getAttribute(a);
          if (av && /[A-Za-z]/.test(av)) {
            var at = latToCyr(av);
            if (at !== av) node.setAttribute(a, at);
          }
        }
      }
      for (i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]);
    }
  }
}
function setHtml(el, html) {
  if (typeof el === 'string') el = document.getElementById(el);
  if (!el) return null;
  el.innerHTML = html;
  if (LANG === 'cyr') trSubtree(el);
  return el;
}
function applyChrome() {
  var cyr = LANG === 'cyr';
  document.title = ONLINE ? (cyr ? 'АвтоЗиё — Ҳайдовчилик тестлари' : 'AvtoZiyo — Haydovchilik testlari') : (cyr ? 'АвтоЗиё — Ҳайдовчилик тестлари (офлайн)' : 'AvtoZiyo — Haydovchilik testlari (oflayn)');
  var el;
  el = document.getElementById('brand-name'); if (el) el.textContent = cyr ? 'Авто' : 'Avto';
  el = document.getElementById('brand-em'); if (el) el.textContent = cyr ? 'Зиё' : 'Ziyo';
  el = document.getElementById('brand-link'); if (el) el.setAttribute('aria-label', cyr ? 'Бош саҳифа' : 'Bosh sahifa');
  el = document.getElementById('topnav'); if (el) el.setAttribute('aria-label', cyr ? 'Асосий навигация' : 'Asosiy navigatsiya');
  el = document.getElementById('lang-switch'); if (el) el.setAttribute('aria-label', cyr ? 'Алифбо танлаш' : 'Alifbo tanlash');
  el = document.getElementById('install-btn');
  if (el) {
    var ilab = cyr ? 'Бош экранга чиқариш' : 'Bosh ekranga chiqarish';
    el.setAttribute('aria-label', ilab); el.setAttribute('title', ilab);
    var itxt = el.querySelector('.ti-txt');
    if (itxt) itxt.textContent = cyr ? 'Ўрнатиш' : 'O‘rnatish';
  }
  /* Sidebar footer */
  el = document.getElementById('side-foot-text'); if (el) el.textContent = ONLINE ? (cyr ? 'Онлайн тест платформаси ·' : 'Onlayn test platformasi ·') : (cyr ? 'Test.xuss.uz базасидан оффлайн нусха ·' : 'Test.xuss.uz bazasidan offline nusxa ·');
  el = document.getElementById('side-foot-note'); if (el) el.textContent = ONLINE ? (cyr ? 'Онлайн режим' : 'Onlayn rejim') : (cyr ? 'Интернет талаб қилмайди' : 'Internet talab qilmaydi');
  el = document.getElementById('side-foot-total'); if (el) el.textContent = (DATA.meta && DATA.meta.total) ? DATA.meta.total : ALL_IDS.length;
  el = document.getElementById('side-foot-unit'); if (el) el.textContent = cyr ? 'савол' : 'savol';
  var btns = document.querySelectorAll('#lang-switch [data-lang]');
  for (var i = 0; i < btns.length; i++) {
    var lang = btns[i].getAttribute('data-lang'), on = lang === LANG;
    btns[i].classList.toggle('on', on);
    btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    var ttl = lang === 'lat' ? (cyr ? 'Лотин алифбоси' : 'Lotin alifbosi') : (cyr ? 'Кирилл алифбоси' : 'Kirill alifbosi');
    btns[i].setAttribute('title', ttl);
  }
}
function setLang(lang) {
  lang = lang === 'cyr' ? 'cyr' : 'lat';
  if (lang === LANG) return;
  LANG = lang;
  try { localStorage.setItem(LANG_KEY, LANG); } catch (e) {}
  applyChrome();
  if (ROLE) { renderNav(); route(); }
  else if (DATA) { renderRoleSelect(); }
}

var DATA = window.OFFLINE_DATA;
var app = document.getElementById('app');
if (!DATA || !DATA.sections) {
  setHtml(app, '<p class="ph">data.js topilmadi yoki noto‘g‘ri.</p>');
  return;
}
var Q = DATA.questions;
var SECTIONS = DATA.sections;
var SEC = {}, ITEM = {};
SECTIONS.forEach(function (s) {
  SEC[s.id] = s;
  s.items.forEach(function (it, i) {
    ITEM[it.id] = { sec: s.id, item: it, idx: i };
  });
});
var ALL_IDS = Object.keys(Q);
var BASE_Q_IDS = {};
ALL_IDS.forEach(function (qid) { BASE_Q_IDS[qid] = 1; });
/* Asosiy savollarning o‘zgartirilmas nusxasi — tahrirlarni bekor qilish/restart uchun */
var BASE_Q_SNAP = {};
Object.keys(Q).forEach(function (qid) {
  var r = Q[qid];
  BASE_Q_SNAP[qid] = [r[0], r[1].slice(), r[2], r[3] || ''];
});
/* Storage keys stay as before so existing profiles/results are preserved. */
var KEY = 'avtoimtihon_offline_v1';
var TOPIC_SEC = SEC.topics3 || null;
var TEST10_SEC = SEC.test10 || null;
var BASE_TOPIC_ITEMS = TOPIC_SEC ? TOPIC_SEC.items.slice() : [];
var BASE_TOPIC_IDS = {};
BASE_TOPIC_ITEMS.forEach(function (it) { BASE_TOPIC_IDS[it.id] = 1; });
var BASE_TOPIC_NAMES = {};
BASE_TOPIC_ITEMS.forEach(function (it) { BASE_TOPIC_NAMES[it.id] = it.name; });
/* data.js ga tegmasdan, faqat ish vaqtida savollarni to‘g‘ri mavzularga joylashtirish */
var PLACEMENT_FIXES = {
  '15': '543',
  '50': '536',
  '64': '543',
  '66': '543',
  '74': '543',
  '87': '543',
  '150': '543',
  '193': '543',
  '204': '543',
  '207': '543',
  '221': '543',
  '227': '523',
  '230': '535',
  '246': '543',
  '282': '523',
  '294': '534',
  '306': '543',
  '327': '543',
  '338': '543',
  '339': '543',
  '379': '543',
  '435': '534',
  '447': '543',
  '452': '543',
  '460': '543',
  '503': '530',
  '506': '543',
  '586': '543',
  '600': '543',
  '677': '530',
  '695': '536',
  '726': '567',
  '745': '530',
  '773': '549',
  '795': '539',
  '810': '534',
  '829': '535',
  '838': '549',
  '930': '530',
  '959': '530',
  '981': '543',
  '1014': '535',
  '1032': '543',
  '1035': '549',
  '1048': '543',
  '1066': '543',
  '1069': '543',
  '1111': '543',
  '1139': '523',
  '1140': '523',
  '1143': '536',
  '1153': '543',
  '1174': '543',
  '1175': '543',
  '1192': '535',
  '1201': '523',
  '1213': '543',
  '1229': '543',
  '1231': '535',
  '1237': '543',
  '1243': '543',
  '1247': '543',
  '1266': '530',
  '1270': '530',
  '1274': '543',
  '1277': '555',
  '1284': '543',
  '1324': '543',
  '1331': '549'
};
/* "Tartibga solinmagan: asosiy yo'l o'zgardi" (2.1 + 2.3.x jadvali bilan) mavzusi uchun savollar.
   Bu savollar 2.3.2-2.3.4 jadvali (asosiy yo'l burilib ketishi) qo'yilgan chorrahalarga oid. */
var MAIN_ROAD_BEND_TOPIC_QIDS = [
  '69', '99', '119', '136', '201', '222', '233', '249', '273', '390', '392', '455', '545',
  '629', '632', '641', '857', '876', '942', '952', '963', '1183', '1245',
  '438', '516', '1075', '1083', '1288', '1305', '1318'
];
var ORIG_TOPIC_LISTS = {}, ORIG_TOPIC_OF = {};
if (TOPIC_SEC) {
  TOPIC_SEC.items.forEach(function (it) {
    ORIG_TOPIC_LISTS[it.id] = it.qs.slice();
    it.qs.forEach(function (qid) { ORIG_TOPIC_OF[qid] = it.id; });
  });
  Object.keys(PLACEMENT_FIXES).forEach(function (qid) {
    var target = PLACEMENT_FIXES[qid];
    var from = ORIG_TOPIC_OF[qid];
    if (!Q[qid] || !from || from === target) return;
    if (!ORIG_TOPIC_LISTS[target]) return;
    ORIG_TOPIC_LISTS[from] = ORIG_TOPIC_LISTS[from].filter(function (x) { return x !== qid; });
    if (ORIG_TOPIC_LISTS[target].indexOf(qid) < 0) ORIG_TOPIC_LISTS[target].push(qid);
    ORIG_TOPIC_OF[qid] = target;
  });
}
/* Baza mavzulari ro‘yxatining tuzatilgan nusxasi: ustoz mavzulari har safar
   qayta qo‘llanganda asosiy ro‘yxatlar shu nusxadan tiklanadi. */
var BASE_ORIG_TOPIC_LISTS = {}, BASE_ORIG_TOPIC_OF = {};
Object.keys(ORIG_TOPIC_LISTS).forEach(function (id) { BASE_ORIG_TOPIC_LISTS[id] = ORIG_TOPIC_LISTS[id].slice(); });
Object.keys(ORIG_TOPIC_OF).forEach(function (qid) { BASE_ORIG_TOPIC_OF[qid] = ORIG_TOPIC_OF[qid]; });

/* ---------- Icons ---------- */
var ICONS = {
  back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  alert: '<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.4L3 16"/><path d="M3 21v-5h5"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  layers: '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2"/><path d="M9 10h6"/><path d="M9 14h6"/><path d="M9 18h4"/>',
  timer: '<path d="M10 2h4"/><path d="M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  flag: '<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  fullscreen: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  fullscreenExit: '<path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 8 5-5 5 5"/><path d="M12 3v12"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  shuffle: '<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.8-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>',
  crown: '<path d="m3 7 4.5 4L12 4l4.5 7L21 7l-1.6 11H4.6L3 7z"/>',
  sparkles: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
  headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2" y="14" width="5" height="7" rx="2"/><rect x="17" y="14" width="5" height="7" rx="2"/><path d="M20 19a3 3 0 0 1-3 3h-3"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  car: '<path d="M5 11l1.6-4.2A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.9 1.3L19 11v5h-2v-1.5H7V16H5v-5z"/><path d="M7 11h10"/><path d="M7.5 13.3h.01"/><path d="M16.5 13.3h.01"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="m3 3 18 18"/><path d="M10.6 6.1A10.9 10.9 0 0 1 12 6c6.5 0 10 6 10 6a18.5 18.5 0 0 1-3.2 3.8"/><path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 6 10 6c1.4 0 2.7-.3 3.9-.7"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  pin: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.7a2 2 0 0 1-.5 2.1L8.1 9.7a16 16 0 0 0 6.2 6.2l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.5 2.7.6a2 2 0 0 1 1.7 2.1z"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>'
};
function ic(name, cls) {
  return '<svg class="' + (cls || 'icon') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
}

/* ---------- Utils ---------- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function norm(s) {
  return cyrToLat(String(s || '')).replace(/[‘’`ʻʼ´]/g, "'").toLowerCase();
}
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  var m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function fmtDate(ts) {
  var d = new Date(ts);
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
var toastT = null;
function toast(msg) {
  var el = document.getElementById('toast');
  if (!el) return;
  el.textContent = T(msg); el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(function () { el.hidden = true; }, 2200);
}

/* ---------- Store / profiles ---------- */
var SCHEMA = (DATA.meta && DATA.meta.schema) || 1;
var DB_KEY = 'avtoimtihon_offline_profiles_v1';
var ROLE = null, ACTIVE = null, roleStep = 'home', loginMode = 'phone';
var DB = loadDB();
(function migrateStudentAttemptUsage() {
  var changed = false;
  DB.users.forEach(function (u) {
    if (u.role !== 'student') return;
    var d = DB.data && DB.data[u.id];
    var h = (d && Array.isArray(d.history)) ? d.history.length : 0;
    var st = (typeof u.attemptsUsed === 'number' && isFinite(u.attemptsUsed)) ? Math.floor(u.attemptsUsed) : 0;
    if (h > st) { u.attemptsUsed = h; changed = true; }
  });
  if (changed) { try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) {} }
})();
var store = emptyStore();
var CUSTOM_QIDS = [];
var CUSTOM_TOPIC_IDS = [];
var newqDraft = null;
var editqDraft = null;
var PENDING_CUSTOM_SYNC = false;
DB.customTopics = normalizeCustomTopics(DB.customTopics);
DB.removedTopics = normalizeRemovedTopics(DB.removedTopics);
applyCustomTopics();
DB.customQuestions = normalizeCustomQuestions(DB.customQuestions);
DB.topicOrder = compactTopicOrder(normalizeTopicOrder(DB.topicOrder));
DB.topicQOrder = normalizeTopicQOrder(DB.topicQOrder);
applyCustomQuestions();
DB.topicEdits = normalizeTopicEdits(DB.topicEdits);
DB.questionEdits = normalizeQuestionEdits(DB.questionEdits);
applyTopicEdits();
applyQuestionEdits();
updateDataTotals();
var MOVES = normalizeMoves(DB.topicMoves);
var COPIES = normalizeCopies(DB.topicCopies, MOVES);
applyTopicOrder();
rebuildTopics();

function emptyStore() {
  return { progress: {}, history: [], wrong: {}, solved: {}, examBest: null, notices: [], schema: SCHEMA };
}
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
function solvedFromLegacyProgress(progress) {
  var out = {};
  if (!progress || typeof progress !== 'object') return out;
  SECTIONS.forEach(function (s) {
    (s.items || []).forEach(function (it) {
      var p = progress[it.id];
      if (!p || typeof p.best !== 'number' || p.best <= 0 || !it.qs || !it.qs.length) return;
      var n = Math.min(Math.floor(p.best), it.qs.length);
      for (var i = 0; i < n; i++) out[it.qs[i]] = 1;
    });
  });
  return out;
}
function normalizeStore(o) {
  o = o || {};
  var wrong = o.wrong || {};
  var solved = (o.solved && typeof o.solved === 'object' && !Array.isArray(o.solved)) ? o.solved : {};
  if (!Object.keys(solved).length) solved = solvedFromLegacyProgress(o.progress);
  if (DATA.qaliases && o.schema !== SCHEMA) {
    var nw = {};
    Object.keys(wrong).forEach(function (k) {
      var to = DATA.qaliases[k];
      if (to && Q[to]) nw[to] = (nw[to] || 0) + wrong[k];
    });
    wrong = nw;
  }
  return {
    progress: o.progress || {},
    history: o.history || [],
    wrong: wrong,
    solved: solved,
    examBest: (typeof o.examBest === 'number' ? o.examBest : null),
    notices: normalizeNotices(o.notices),
    schema: SCHEMA
  };
}
function loadLegacyStore() {
  try { return normalizeStore(JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { return emptyStore(); }
}
function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function normalizeUser(u) {
  var changed = false;
  if (u.role === 'student' && !u.login) u.login = String(u.id).replace(/^stu_/, '');
  if (u.role === 'teacher' && !u.login) u.login = 'ustoz';
  if (u.role === 'admin' && !u.login) u.login = 'admin';
  if (!u.password) {
    u.password = u.role === 'teacher' ? 'ustoz123' : (u.role === 'admin' ? 'admin' : '1234');
    changed = true;
  }
  if (PASS && PASS.migrate(u)) changed = true;
  if (typeof u.phone !== 'string') { u.phone = ''; changed = true; }
  if (typeof u.address !== 'string') { u.address = ''; changed = true; }
  if (u.paymentStatus !== 'paid' && u.paymentStatus !== 'remaining' && u.paymentStatus !== 'unpaid') {
    u.paymentStatus = 'unpaid'; changed = true;
  }
  var payLeft = Number(u.paymentLeft);
  payLeft = (isFinite(payLeft) && payLeft > 0) ? Math.floor(payLeft) : 0;
  if (u.paymentLeft !== payLeft) { u.paymentLeft = payLeft; changed = true; }
  if (u.paymentStatus !== 'remaining' && u.paymentLeft !== 0) { u.paymentLeft = 0; changed = true; }
  return changed;
}
function normalizeUsers(users) {
  users.forEach(function (u) { normalizeUser(u); });
  return users;
}
function loadDB() {
  try {
    var saved = JSON.parse(localStorage.getItem(DB_KEY) || 'null');
    if (saved && Array.isArray(saved.users)) {
      var users = saved.users.filter(function (u) { return u && u.id && u.name && (u.role === 'teacher' || u.role === 'student' || u.role === 'admin'); });
      var changed = false;
      users.forEach(function (u) { if (normalizeUser(u)) changed = true; });
      var savedData = saved.data || {};
      Object.keys(savedData).forEach(function (uid) { savedData[uid] = normalizeStore(savedData[uid]); });
      var out = {
        version: 1,
        users: users,
        data: savedData,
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
  var db = {
    version: 1,
    users: normalizeUsers([
      { id: 'admin_1', name: 'Administrator', role: 'admin', group: '', login: 'admin', password: 'admin' },
      { id: 'tea_ustoz', name: 'Ustoz', role: 'teacher', group: '', login: 'ustoz', password: 'ustoz123' },
      { id: 'stu_talaba1', name: 'Talaba 1', role: 'student', group: '1-guruh', login: 'talaba1', password: '1234' }
    ]),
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
  db.data.stu_talaba1 = loadLegacyStore();
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {}
  return db;
}
function cacheDB() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) {}
}
function saveDB() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); }
  catch (e) {
    if (!ONLINE) { toast('Saqlashda xatolik: brauzer xotirasi to‘lgan bo‘lishi mumkin'); return false; }
  }
  if (ONLINE && ROLE === 'teacher' && online.contentReady) {
    var cj = JSON.stringify(contentFromDb());
    if (cj !== online.lastContentJson) onlineScheduleContentPush();
  }
  return true;
}
function getStudentData(id) {
  if (!DB.data[id]) DB.data[id] = emptyStore();
  return DB.data[id];
}
function saveStore() {
  if (ROLE === 'student' && ACTIVE && ACTIVE.role === 'student') {
    DB.data[ACTIVE.id] = store;
    ACTIVE.lastSeen = Date.now();
    if (ONLINE) {
      cacheDB();
      if (!online.suppressStorePush) onlineScheduleStorePush();
    } else {
      saveDB();
    }
  }
}
function wrongCount() {
  return Object.keys(store.wrong).filter(function (k) { return Q[k]; }).length;
}

/* ============================================================
   ONLINE REJIM YORDAMCHILARI (Supabase RPC)
   ============================================================ */
var SESSION_END_MSG = 'Sessiya muddati tugadi. Qaytadan kiring.';

function onlineErrMsg(code, fallback) {
  var map = {
    BAD_CREDENTIALS: 'Telefon raqam yoki parol noto‘g‘ri',
    BLOCKED: 'Hisobingiz bloklangan. Administrator bilan bog‘laning.',
    PHONE_TAKEN: 'Bu telefon raqam allaqachon ro‘yxatdan o‘tgan',
    BAD_PHONE: 'Telefon raqamni to‘liq kiriting: +998 dan keyin 9 ta raqam',
    BAD_ADDRESS: 'Manzil juda uzun (maksimal 200 belgi)',
    BAD_PAYMENT: 'Oqibat yoki qolgan summa noto‘g‘ri kiritilgan',
    BAD_PASSWORD: 'Parol talabga mos emas (kamida 4 belgi)',
    BAD_NAME: 'Ismni kiriting',
    BAD_LOGIN: 'Login kamida 3 belgi, bo‘sh joysiz bo‘lsin',
    BAD_ROLE: 'Rol noto‘g‘ri tanlangan',
    BAD_VIP: 'VIP kunlar soni noto‘g‘ri',
    LOGIN_TAKEN: 'Bu login allaqachon band. Boshqa login tanlang.',
    SELF_ROLE: 'O‘z hisobingizning rolini o‘zgartira olmaysiz',
    SELF_BLOCK: 'O‘z hisobingizni bloklay olmaysiz',
    SELF_DELETE: 'O‘z hisobingizni o‘chira olmaysiz',
    LAST_ADMIN: 'Kamida bitta faol administrator qolishi kerak',
    NOT_FOUND: 'Foydalanuvchi topilmadi',
    AUTH: 'Sessiya muddati tugadi. Qaytadan kiring.',
    FORBIDDEN: 'Bu amal uchun ruxsat yo‘q',
    TOO_BIG: 'Ma’lumot hajmi juda katta',
    BAD_DATA: 'Ma’lumot formati noto‘g‘ri',
    LIMIT: 'Bepul urinishlar tugagan. VIP oling yoki ustozga murojaat qiling.',
    NETWORK: 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.',
    DISABLED: 'Onlayn rejim o‘chirilgan'
  };
  return map[code] || fallback || 'Xatolik yuz berdi. Birozdan so‘ng urinib ko‘ring.';
}
function onlineErrorText(err, fallback) {
  if (!err) return fallback || 'Xatolik yuz berdi';
  if (err.code === 'NETWORK') return onlineErrMsg('NETWORK');
  return fallback || 'Serverda xatolik yuz berdi. Birozdan so‘ng urinib ko‘ring.';
}
function onlineMissingAddressRpc(err) {
  if (!err || err.code !== 'HTTP') return false;
  var msg = String(err.message || '');
  return Number(err.status) === 404 || /PGRST202|Could not find the function|schema cache/i.test(msg);
}
/* Eski SQL bilan moslik: manzil ustuni hali qo‘shilmagan bo‘lsa, p_address'siz qayta yuboradi. */
function onlineCallWithAddress(fn, args) {
  var p = window.AvtoZiyoOnline.call(fn, args);
  if (!Object.prototype.hasOwnProperty.call(args, 'p_address')) return p;
  return p.catch(function (err) {
    if (!onlineMissingAddressRpc(err)) throw err;
    var legacy = {};
    Object.keys(args).forEach(function (k) { if (k !== 'p_address') legacy[k] = args[k]; });
    online.addressUnsupported = true;
    return window.AvtoZiyoOnline.call(fn, legacy);
  });
}
function mapProfile(me) {
  if (!me) return null;
  var payKnown = Object.prototype.hasOwnProperty.call(me, 'paymentStatus');
  var payStatus = (me.paymentStatus === 'paid' || me.paymentStatus === 'remaining' || me.paymentStatus === 'unpaid') ? me.paymentStatus : 'unpaid';
  var payLeft = Number(me.paymentLeft);
  payLeft = (isFinite(payLeft) && payLeft > 0) ? Math.floor(payLeft) : 0;
  if (payStatus !== 'remaining') payLeft = 0;
  return {
    id: String(me.id),
    name: me.name || 'Foydalanuvchi',
    login: me.login || '',
    phone: me.phone || '',
    address: me.address || '',
    role: me.role || 'student',
    group: me.group || '',
    vipUntil: Number(me.vipUntil) || 0,
    blocked: !!me.blocked,
    attemptsUsed: Number(me.attemptsUsed) || 0,
    paymentStatus: payStatus,
    paymentLeft: payLeft,
    paymentKnown: payKnown,
    lastSeen: Number(me.lastSeen) || 0,
    created: Number(me.created) || 0
  };
}
function upsertLocalUser(mapped) {
  if (!mapped) return null;
  var payKnown = mapped.paymentKnown !== false;
  delete mapped.paymentKnown;
  for (var i = 0; i < DB.users.length; i++) {
    if (DB.users[i].id === mapped.id) {
      var u = DB.users[i];
      u.name = mapped.name; u.login = mapped.login; u.phone = mapped.phone; u.address = mapped.address || ''; u.role = mapped.role;
      u.group = mapped.group; u.vipUntil = mapped.vipUntil; u.blocked = mapped.blocked;
      u.attemptsUsed = mapped.attemptsUsed;
      if (payKnown) {
        u.paymentStatus = mapped.paymentStatus || 'unpaid';
        u.paymentLeft = mapped.paymentLeft || 0;
      }
      if (mapped.lastSeen || !u.lastSeen) u.lastSeen = mapped.lastSeen;
      if (!u.created) u.created = mapped.created;
      return u;
    }
  }
  DB.users.push(mapped);
  return mapped;
}
function onlineSaveSession(role, id) {
  var raw = JSON.stringify({ token: online.token, role: role, id: id || '' });
  try { localStorage.setItem(ONLINE_AUTH_KEY, raw); } catch (e) {}
  try { sessionStorage.setItem(ONLINE_AUTH_KEY, raw); } catch (e) {}
}
function onlineReadSession() {
  var raw = null;
  try { raw = localStorage.getItem(ONLINE_AUTH_KEY); } catch (e) {}
  if (!raw) {
    try {
      raw = sessionStorage.getItem(ONLINE_AUTH_KEY);
      if (raw) localStorage.setItem(ONLINE_AUTH_KEY, raw);
    } catch (e) {}
  }
  try {
    if (!raw) return null;
    var s = JSON.parse(raw);
    if (!s || !s.token) return null;
    return s;
  } catch (e) { return null; }
}
function onlineClearSession() {
  try { localStorage.removeItem(ONLINE_AUTH_KEY); } catch (e) {}
  try { sessionStorage.removeItem(ONLINE_AUTH_KEY); } catch (e) {}
}

/* --- Kontent (mavzular/savollar tahrirlari) --- */
function contentFromDb() {
  return {
    customTopics: DB.customTopics || [],
    removedTopics: DB.removedTopics || [],
    customQuestions: DB.customQuestions || {},
    topicEdits: DB.topicEdits || {},
    questionEdits: DB.questionEdits || {},
    topicOrder: DB.topicOrder || [],
    topicQOrder: DB.topicQOrder || {},
    topicMoves: DB.topicMoves || {},
    topicCopies: DB.topicCopies || {}
  };
}
function onlineSetContentAt(ts) {
  online.contentAt = ts || null;
  try {
    if (ts) localStorage.setItem(ONLINE_CONTENT_KEY, ts);
    else localStorage.removeItem(ONLINE_CONTENT_KEY);
  } catch (e) {}
}
function applyOnlineContent(content, updatedAt) {
  if (!content || typeof content !== 'object') return false;
  DB.customTopics = normalizeCustomTopics(content.customTopics);
  DB.removedTopics = normalizeRemovedTopics(content.removedTopics);
  DB.customQuestions = normalizeCustomQuestions(content.customQuestions);
  DB.topicEdits = normalizeTopicEdits(content.topicEdits);
  DB.questionEdits = normalizeQuestionEdits(content.questionEdits);
  DB.topicOrder = normalizeTopicOrder(content.topicOrder);
  DB.topicQOrder = normalizeTopicQOrder(content.topicQOrder);
  DB.topicMoves = normalizeMoves(content.topicMoves);
  DB.topicCopies = (content.topicCopies && typeof content.topicCopies === 'object' && !Array.isArray(content.topicCopies)) ? content.topicCopies : {};
  applyDbRuntime();
  online.lastContentJson = JSON.stringify(contentFromDb());
  if (updatedAt) onlineSetContentAt(updatedAt);
  return true;
}
function onlineTeacherEditing() {
  var h = location.hash || '';
  return /^#\/t\/(topics\/[^\/?#]+|q\/[^\/?#]+(?:\/edit)?|new|new-topic)/.test(h);
}
function onlineReceiveContent(content, at) {
  if (!content) return false;
  if (ROLE === 'student' && activeView === 'quiz' && session) {
    online.pendingContent = { content: content, at: at };
    PENDING_CUSTOM_SYNC = true;
    return false;
  }
  if (ROLE === 'teacher' && (onlineTeacherEditing() || online.contentDirty || online.contentInFlight)) {
    online.pendingContent = { content: content, at: at };
    return false;
  }
  applyOnlineContent(content, at);
  return true;
}
function onlineApplyPendingContent() {
  if (!ONLINE || !online.pendingContent) return false;
  if (ROLE === 'teacher' && (online.contentDirty || online.contentInFlight || onlineTeacherEditing())) return false;
  var pc = online.pendingContent;
  online.pendingContent = null;
  applyOnlineContent(pc.content, pc.at);
  cacheDB();
  if (ROLE) renderNav();
  return true;
}
function onlineScheduleContentPush() {
  if (!ONLINE || ROLE !== 'teacher' || !online.token || !online.contentReady) return;
  online.contentDirty = true;
  clearTimeout(online.contentTimer);
  online.contentTimer = setTimeout(function () { onlinePushContent(); }, 350);
}
function onlinePushContent() {
  if (!ONLINE || !online.token || ROLE !== 'teacher' || !online.contentReady) return Promise.resolve(false);
  if (online.contentInFlight) { online.contentDirty = true; return Promise.resolve(false); }
  clearTimeout(online.contentTimer);
  online.contentInFlight = true;
  online.contentDirty = false;
  var payload = contentFromDb();
  var token = online.token;
  return window.AvtoZiyoOnline.call('api_staff_save_content', { p_token: token, p_data: payload }).then(function (res) {
    online.contentInFlight = false;
    if (token !== online.token) return false;
    if (!res || !res.ok) {
      online.contentDirty = true;
      if (res) {
        if (res.code === 'TOO_BIG') toast('Kontent hajmi juda katta — ortiqcha rasmlarni olib tashlang yoki kichikroq rasm tanlang');
        onlineHandleBusinessFail(res);
      }
      return false;
    }
    online.lastContentJson = JSON.stringify(payload);
    if (online.pendingContent) {
      var pt = Date.parse(online.pendingContent.at || '') || 0;
      var st = Date.parse(res.content_updated_at || '') || 0;
      if (pt <= st) {
        online.pendingContent = null;
        onlineSetContentAt(res.content_updated_at);
        onlineApplyPendingContent();
      }
    } else {
      onlineSetContentAt(res.content_updated_at);
    }
    if (online.contentDirty) onlineScheduleContentPush();
    return true;
  }, function (err) {
    online.contentInFlight = false;
    if (token !== online.token) return false;
    online.contentDirty = true;
    if (err && err.code === 'NETWORK') toast('Internet yo‘q — o‘zgarishlar serverga keyinroq saqlanadi');
    else toast('Kontentni serverga saqlashda xatolik');
    return false;
  });
}

/* --- Talaba store'ini saqlash --- */
function onlineScheduleStorePush() {
  if (!ONLINE || ROLE !== 'student' || !online.token) return;
  online.storeDirty = true;
  clearTimeout(online.storeTimer);
  online.storeTimer = setTimeout(function () { onlinePushStore(); }, 500);
}
function onlinePushStore() {
  if (!ONLINE || ROLE !== 'student' || !online.token || !ACTIVE) return Promise.resolve(false);
  if (online.storeInFlight) { online.storeDirty = true; return Promise.resolve(false); }
  clearTimeout(online.storeTimer);
  online.storeInFlight = true;
  online.storeDirty = false;
  var token = online.token;
  var snapshot = JSON.parse(JSON.stringify(store));
  return window.AvtoZiyoOnline.call('api_save_student_data', { p_token: token, p_store: snapshot }).then(function (res) {
    online.storeInFlight = false;
    if (token !== online.token) return false;
    if (!res || !res.ok) {
      if (res) {
        onlineHandleBusinessFail(res);
        if (res.code !== 'AUTH' && res.code !== 'FORBIDDEN') online.storeDirty = true;
      } else online.storeDirty = true;
      return false;
    }
    if (res.data_updated_at) online.dataAt = res.data_updated_at;
    else if (res.updated_at) online.dataAt = res.updated_at;
    if (online.storeDirty) onlineScheduleStorePush();
    return true;
  }, function () {
    online.storeInFlight = false;
    if (token !== online.token) return false;
    online.storeDirty = true;
    return false;
  });
}

/* --- Yakunlangan urinishlarni serverga yuborish (idempotent, tarmoq xatosida qayta urinadi) --- */
function pendingFinishesLoad() {
  try {
    var arr = JSON.parse(localStorage.getItem(PENDING_FINISH_KEY) || '[]');
    online.pendingFinishes = Array.isArray(arr) ? arr.filter(function (x) { return x && x.client_id && x.user_id && x.args; }) : [];
  } catch (e) { online.pendingFinishes = []; }
}
function pendingFinishesSave() {
  try { localStorage.setItem(PENDING_FINISH_KEY, JSON.stringify(online.pendingFinishes)); } catch (e) {}
}
function onlineGenClientId() {
  try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
  return 'c' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
}
function onlineRollbackFinish(item) {
  try {
    var prev = item.prev_store ? normalizeStore(JSON.parse(item.prev_store)) : emptyStore();
    if (ROLE === 'student' && ACTIVE && ACTIVE.id === item.user_id) {
      store = prev;
      DB.data[ACTIVE.id] = store;
    }
  } catch (e) {}
}
function onlineRefreshStudentViewSoft() {
  if (ROLE !== 'student') return;
  renderNav();
  var h = location.hash || '#/';
  if ((activeView === 'quiz' && session) || h.indexOf('#/profile') === 0) return;
  route();
}
function onlineFlushPendingFinishes() {
  if (!ONLINE || !online.token || ROLE !== 'student' || !ACTIVE) return Promise.resolve();
  if (online.finishFlushing) return online.finishFlushPromise || Promise.resolve();
  var uid = ACTIVE.id;
  var items = online.pendingFinishes.filter(function (x) { return String(x.user_id) === String(uid); });
  if (!items.length) return Promise.resolve();
  online.finishFlushing = true;
  var chain = Promise.resolve();
  items.forEach(function (item) {
    chain = chain.then(function () {
      if (!online.token || ROLE !== 'student' || !ACTIVE || String(ACTIVE.id) !== String(uid)) return;
      var token = online.token;
      var args = {};
      for (var k in item.args) args[k] = item.args[k];
      args.p_token = token;
      return window.AvtoZiyoOnline.call('api_finish_quiz', args).then(function (res) {
        return { res: res };
      }, function () {
        return { res: null };
      }).then(function (out) {
        var res = out.res;
        if (!res) return; // tarmoq xatosi: keyinroq qayta urinamiz
        online.pendingFinishes = online.pendingFinishes.filter(function (x) { return x.client_id !== item.client_id; });
        pendingFinishesSave();
        if (res.ok) {
          if (ROLE === 'student' && ACTIVE && String(ACTIVE.id) === String(uid)) {
            var hasEntry = store.history.some(function (h) { return h && h.date === item.historyDate; });
            if (!hasEntry && item.args && item.args.p_store) {
              try {
                store = normalizeStore(JSON.parse(JSON.stringify(item.args.p_store)));
                DB.data[uid] = store;
              } catch (e) {}
            }
            ACTIVE.attemptsUsed = Number(res.attempts_used) || ACTIVE.attemptsUsed;
          }
          if (res.me) onlineApplyMe(res.me, { keepOptimistic: false });
          if (res.data_updated_at) online.dataAt = res.data_updated_at;
          cacheDB();
          onlineRefreshStudentViewSoft();
          return;
        }
        var code = res.code || 'ERROR';
        if (code === 'AUTH') { onlineSessionEnded(SESSION_END_MSG); return; }
        if (code === 'LIMIT' || code === 'BLOCKED') {
          onlineRollbackFinish(item);
          if (res.me) onlineApplyMe(res.me, { keepOptimistic: false });
          if (ACTIVE && String(ACTIVE.id) === String(uid)) {
            ACTIVE.attemptsUsed = Number(res.attempts_used) || ACTIVE.attemptsUsed;
            if (res.me && res.me.vipUntil) ACTIVE.vipUntil = Number(res.me.vipUntil) || ACTIVE.vipUntil;
          }
          cacheDB();
          if (lastResult && lastResult.historyDate === item.historyDate) lastResult = null;
          toast(onlineErrMsg(code));
          if (code === 'LIMIT' && ROLE === 'student') {
            if (location.hash === '#/vip') route(); else location.hash = '#/vip';
          } else if (code === 'BLOCKED' && ROLE === 'student') {
            onlineSessionEnded(onlineErrMsg('BLOCKED'));
          }
          return;
        }
        toast(onlineErrMsg(code, 'Natija server tomonidan qabul qilinmadi'));
      });
    });
  });
  online.finishFlushPromise = chain.then(function () { online.finishFlushing = false; online.finishFlushPromise = null; });
  return online.finishFlushPromise;
}

/* --- Profilni lokal holatga qo'llash --- */
function onlineApplyMe(me, opts) {
  if (!me) return false;
  opts = opts || {};
  var mapped = mapProfile(me);
  if (!mapped) return false;
  if (opts.keepOptimistic && ACTIVE && String(ACTIVE.id) === mapped.id && (ACTIVE.attemptsUsed || 0) > mapped.attemptsUsed) {
    mapped.attemptsUsed = ACTIVE.attemptsUsed;
  }
  var before = userById(mapped.id);
  var changed = false;
  if (!before) {
    changed = true;
  } else {
    changed = before.name !== mapped.name || before.login !== mapped.login || before.phone !== mapped.phone || (before.address || '') !== (mapped.address || '') ||
      before.role !== mapped.role || before.group !== mapped.group || before.vipUntil !== mapped.vipUntil ||
      before.blocked !== mapped.blocked || before.attemptsUsed !== mapped.attemptsUsed ||
      (mapped.paymentKnown && ((before.paymentStatus || 'unpaid') !== mapped.paymentStatus || (before.paymentLeft || 0) !== mapped.paymentLeft)) ||
      Math.abs((before.lastSeen || 0) - mapped.lastSeen) > 5000;
  }
  upsertLocalUser(mapped);
  if (ACTIVE && String(ACTIVE.id) === mapped.id) ACTIVE = userById(mapped.id);
  return changed;
}

/* --- Onlayn sessiya tugashi --- */
function onlineSessionEnded(msg) {
  if (!ONLINE) return;
  if (tuModal) closeTuModal();
  ROLE = null; ACTIVE = null; store = emptyStore();
  session = null; lastResult = null; roleStep = 'home';
  online.token = ''; online.me = null;
  online.contentDirty = false; online.storeDirty = false; online.pendingContent = null;
  online.dataAt = null;
  clearTimeout(online.contentTimer); clearTimeout(online.storeTimer);
  online.usersSince = null; online.dataSince = null;
  onlineClearSession();
  try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
  try { sessionStorage.removeItem(AUTH_KEY); } catch (e) {}
  document.body.classList.remove('quiz-mode');
  var tb = document.querySelector('.topbar'); if (tb) tb.style.display = '';
  var sb = document.getElementById('sidebar'); if (sb) sb.style.display = '';
  renderNav();
  if (location.hash === '#/') { route(); } else { location.hash = '#/'; }
  if (msg) toast(msg);
}
function onlineHandleBusinessFail(res) {
  if (!res) return;
  if (res.code === 'AUTH') onlineSessionEnded(SESSION_END_MSG);
  else if (res.code === 'FORBIDDEN') onlineSessionEnded('Bu amal uchun ruxsat yo‘q. Qaytadan kiring.');
}

/* --- Talaba sinxronizatsiyasi --- */
function onlineStudentSync() {
  if (!ONLINE || !online.token || ROLE !== 'student' || !ACTIVE || online.studentSyncing) return Promise.resolve(false);
  online.studentSyncing = true;
  var token = online.token;
  var uid = String(ACTIVE.id);
  return window.AvtoZiyoOnline.call('api_sync_student', {
    p_token: token,
    p_content_since: online.contentAt,
    p_data_since: online.dataAt
  }).then(function (res) {
    online.studentSyncing = false;
    if (token !== online.token) return false;
    if (!res || !res.ok) { if (res) onlineHandleBusinessFail(res); return false; }
    if (res.me && res.me.blocked) { onlineApplyMe(res.me, { keepOptimistic: false }); onlineSessionEnded(onlineErrMsg('BLOCKED')); return false; }
    if (!ACTIVE || String(ACTIVE.id) !== uid) return false;
    var hasMinePending = (online.pendingFinishes || []).some(function (x) { return String(x.user_id) === uid; });
    var changed = onlineApplyMe(res.me, { keepOptimistic: hasMinePending || online.storeDirty });
    var contentChanged = false;
    if (res.content) contentChanged = onlineReceiveContent(res.content, res.content_updated_at);
    if (res.content_updated_at && online.contentAt == null) onlineSetContentAt(res.content_updated_at);
    // Serverdagi shaxsiy ma'lumot (masalan, ustoz natijalarni tozalagan yoki admin import qilgan) o'zgargan bo'lsa qo'llaymiz.
    // Lokal saqlanmagan o'zgarish yoki davom etayotgan test bo'lsa — keyingi safarga qoldiramiz.
    var dataChanged = false;
    if (res.data && typeof res.data === 'object') {
      var inQuiz = (activeView === 'quiz' && !!session);
      var localBusy = online.storeDirty || online.storeInFlight || hasMinePending;
      if (!inQuiz && !localBusy) {
        var ns = normalizeStore(res.data);
        var oldJson = DB.data[uid] ? JSON.stringify(normalizeStore(DB.data[uid])) : null;
        if (JSON.stringify(ns) !== oldJson) {
          store = ns;
          DB.data[uid] = ns;
          if (lastResult && !lastResult.historyDate) lastResult = null;
          dataChanged = true;
        }
        if (res.data_updated_at) online.dataAt = res.data_updated_at;
      }
    } else if (res.data_updated_at && !res.data) {
      // Store o'zgarmagan — vaqtni yangilab qo'yamiz (server eskiroq ma'lumotni qayta yubormasin)
      if (!online.storeDirty && !online.storeInFlight && !hasMinePending && !(activeView === 'quiz' && session)) {
        online.dataAt = res.data_updated_at;
      }
    }
    if (changed || contentChanged || dataChanged) {
      cacheDB();
      if (!(ROLE === 'student' && activeView === 'quiz' && session)) onlineRefreshStudentViewSoft();
    }
    onlineSyncMessages();
    return true;
  }, function () {
    online.studentSyncing = false;
    return false;
  });
}
/* --- Ustozdan kelgan sayt xabarlari --- */
function onlineSyncMessages() {
  if (!ONLINE || online.msgUnsupported || online.msgSyncing || !online.token || ROLE !== 'student' || !ACTIVE) return Promise.resolve(false);
  online.msgSyncing = true;
  var token = online.token, uid = String(ACTIVE.id);
  return window.AvtoZiyoOnline.call('api_student_messages', { p_token: token }).then(function (res) {
    online.msgSyncing = false;
    if (token !== online.token || ROLE !== 'student' || !ACTIVE || String(ACTIVE.id) !== uid) return false;
    if (!res) return false;
    if (!res.ok) {
      if (res.code === 'AUTH' || res.code === 'FORBIDDEN') onlineHandleBusinessFail(res);
      return false;
    }
    var list = Array.isArray(res.messages) ? res.messages : [];
    if (!list.length) return true;
    var ids = [], added = false;
    list.forEach(function (m) {
      if (!m || !m.id) return;
      var id = String(m.id), text = String(m.text || '').trim();
      if (!text) return;
      ids.push(id);
      var exists = (store.notices || []).some(function (n) { return n && String(n.id) === id; });
      if (!exists) {
        store.notices = Array.isArray(store.notices) ? store.notices : [];
        store.notices.unshift({ id: id, text: text, at: Number(m.at) || Date.now(), from: String(m.from || 'Ustoz') });
        added = true;
      }
    });
    if (!ids.length) return true;
    if (added) {
      store.notices = normalizeNotices(store.notices);
      DB.data[uid] = store;
      cacheDB();
      onlineScheduleStorePush();
      if (!(activeView === 'quiz' && session)) {
        onlineRefreshStudentViewSoft();
        var newest = normalizeNotices(store.notices)[0];
        if (newest) toast('Ustozdan yangi xabar: ' + newest.text.slice(0, 90));
      } else {
        toast('Ustozdan yangi xabar bor — bosh sahifada ko‘rinadi');
      }
    }
    function markRead() {
      ids.forEach(function (id) {
        window.AvtoZiyoOnline.call('api_student_message_read', { p_token: token, p_id: id }).catch(function () {});
      });
    }
    if (added) onlinePushStore().then(function (ok) { if (ok && token === online.token) markRead(); });
    else markRead();
    return true;
  }, function (err) {
    online.msgSyncing = false;
    if (onlineMissingAddressRpc(err)) online.msgUnsupported = true;
    return false;
  });
}
function onlineStudentSyncThrottled() {
  if (!ONLINE || !online.token || ROLE !== 'student') return;
  var now = Date.now();
  if (now - online.lastStudentSync < 4000) return;
  online.lastStudentSync = now;
  onlineStudentSync();
}

/* --- Ustoz sinxronizatsiyasi --- */
function onlineStaffSync(full) {
  if (!ONLINE || !online.token) return Promise.resolve(false);
  if (ROLE && ROLE !== 'teacher') return Promise.resolve(false);
  if (online.staffSyncing) return online.staffSyncPromise || Promise.resolve(false);
  online.staffSyncing = true;
  online.lastStaffSync = Date.now();
  var token = online.token;
  var args = {
    p_token: token,
    p_users_since: full ? null : online.usersSince,
    p_data_since: full ? null : online.dataSince,
    p_content_since: full ? null : online.contentAt
  };
  online.staffSyncPromise = window.AvtoZiyoOnline.call('api_staff_sync', args).then(function (res) {
    online.staffSyncing = false;
    if (token !== online.token) return false;
    if (!res || !res.ok) { if (res) onlineHandleBusinessFail(res); return false; }
    return onlineApplyStaffSync(res, !!full);
  }, function () {
    online.staffSyncing = false;
    return false;
  });
  return online.staffSyncPromise;
}
function onlineStaffSyncThrottled() {
  if (!ONLINE || !online.token || ROLE !== 'teacher') return;
  var now = Date.now();
  if (now - online.lastStaffSync < 4000) return;
  onlineStaffSync(false);
}
function onlineApplyStaffSync(res, full) {
  var changed = false, contentChanged = false;
  var ids = {};
  if (Array.isArray(res.user_ids)) res.user_ids.forEach(function (id) { ids[String(id)] = 1; });
  var serverUsers = Array.isArray(res.users) ? res.users : [];
  serverUsers.forEach(function (pu) {
    var mapped = mapProfile(pu);
    var before = userById(mapped.id);
    if (!before) changed = true;
    else if (before.name !== mapped.name || before.login !== mapped.login || before.phone !== mapped.phone || (before.address || '') !== (mapped.address || '') ||
             before.role !== mapped.role || before.group !== mapped.group || before.vipUntil !== mapped.vipUntil ||
             before.blocked !== mapped.blocked || before.attemptsUsed !== mapped.attemptsUsed ||
             (mapped.paymentKnown && ((before.paymentStatus || 'unpaid') !== mapped.paymentStatus || (before.paymentLeft || 0) !== mapped.paymentLeft)) ||
             Math.abs((before.lastSeen || 0) - mapped.lastSeen) > 5000) changed = true;
    upsertLocalUser(mapped);
  });
  if (Array.isArray(res.user_ids)) {
    var removed = DB.users.filter(function (u) { return !ids[u.id]; }).map(function (u) { return u.id; });
    if (removed.length) {
      DB.users = DB.users.filter(function (u) { return !!ids[u.id]; });
      removed.forEach(function (id) { delete DB.data[id]; });
      changed = true;
    }
  }
  var dmap = (res.data && typeof res.data === 'object') ? res.data : {};
  Object.keys(dmap).forEach(function (uid) {
    if (!userById(uid)) return;
    var ns = normalizeStore(dmap[uid]);
    var oldJson = DB.data[uid] ? JSON.stringify(normalizeStore(DB.data[uid])) : null;
    if (JSON.stringify(ns) !== oldJson) {
      DB.data[uid] = ns;
      changed = true;
    }
  });
  if (res.content && !online.contentDirty && !online.contentInFlight) {
    contentChanged = onlineReceiveContent(res.content, res.content_updated_at);
  } else if (res.content && (online.contentDirty || online.contentInFlight)) {
    // lokal saqlanmagan tahrirlar ustuvor — keyingi safar qayta olinadi
  } else if (res.content_updated_at && online.contentAt == null && !online.pendingContent) {
    onlineSetContentAt(res.content_updated_at);
  }
  if (res.sync_at) { online.usersSince = res.sync_at; online.dataSince = res.sync_at; }
  if (full) online.contentReady = true;
  if (online.contentReady && !online.pendingContent && online.lastContentJson == null) {
    online.lastContentJson = JSON.stringify(contentFromDb());
  }
  if (ACTIVE) ACTIVE = userById(ACTIVE.id) || ACTIVE;
  if (changed || contentChanged) cacheDB();
  if (ROLE === 'teacher' && ACTIVE) {
    var meNow = userById(ACTIVE.id);
    if (!meNow || meNow.blocked || meNow.role !== 'teacher') {
      onlineSessionEnded('Sessiya yakunlandi. Qaytadan kiring.');
      return false;
    }
  }
  if (!full && (changed || contentChanged)) onlineRefreshTeacherSoft(contentChanged);
  return true;
}
function onlineRefreshTeacherSoft(contentChanged) {
  if (ROLE !== 'teacher') return;
  if (onlineTeacherEditing()) return;
  var parts = (location.hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
  if (!parts.length || parts[0] !== 't') return;
  if (parts[1] === 'users') {
    if (document.getElementById('tu-users-body')) tuRefreshUsers();
    else renderTeacherUsers();
  } else if (parts[1] === 's' && parts[2]) {
    renderTeacherStudent(parts[2]);
  } else if (parts[1] === 'results') {
    renderNav(); renderTeacherResults();
  } else if (parts[1] === 'topics' && !parts[2]) {
    renderNav(); renderTeacherTopics();
  } else if (!parts[1]) {
    renderNav(); renderTeacherHome();
  }
}

/* --- Ustoz amallari uchun umumiy RPC yordamchisi --- */
function onlineStaffCall(fn, args) {
  args = args || {};
  args.p_token = online.token;
  return window.AvtoZiyoOnline.call(fn, args).then(function (res) {
    if (!res) { toast('Serverdan javob kelmadi'); return null; }
    if (!res.ok) {
      if (res.code === 'AUTH' || res.code === 'FORBIDDEN') { onlineHandleBusinessFail(res); return null; }
      toast(onlineErrMsg(res.code, 'Amalni bajarishda xatolik'));
      return null;
    }
    return res;
  }, function (err) {
    toast(onlineErrorText(err, 'Amalni bajarishda xatolik'));
    return null;
  });
}

/* --- Onlayn autentifikatsiya natijasini qo'llash --- */
function onlineHandleAuthResult(res, fromRegister) {
  if (!res || !res.ok) {
    toast(onlineErrMsg(res && res.code, 'Kirishda xatolik. Birozdan so‘ng urinib ko‘ring.'));
    return false;
  }
  var mapped = mapProfile(res.me);
  if (!mapped || mapped.blocked) {
    toast(onlineErrMsg('BLOCKED'));
    return false;
  }
  if (mapped.role === 'admin') {
    if (res.token) window.AvtoZiyoOnline.call('api_logout', { p_token: res.token }).catch(function () {});
    toast('Administrator admin panel orqali kiradi');
    return false;
  }
  online.token = res.token || '';
  online.me = res.me || null;
  if (mapped.role === 'student') {
    pendingFinishesLoad();
    DB.users = [mapped];
    DB.data = {};
    DB.data[mapped.id] = normalizeStore(res.data || {});
    online.dataAt = res.data_updated_at || null;
    if (res.content) applyOnlineContent(res.content, res.content_updated_at);
    else if (res.content_updated_at && !online.contentAt) onlineSetContentAt(res.content_updated_at);
    online.storeDirty = false;
    online.contentDirty = false;
    enterStudent(mapped.id);
    if (fromRegister) toast('Profil yaratildi');
    onlineFlushPendingFinishes();
    onlineSyncMessages();
    return true;
  }
  if (mapped.role === 'teacher') {
    upsertLocalUser(mapped);
    onlineSaveSession('teacher', mapped.id);
    renderOnlineLoading('Ma’lumotlar yuklanmoqda...', false);
    onlineStaffSync(true).then(function (okSync) {
      if (!online.token) return;
      if (!okSync) {
        renderOnlineLoading('Ma’lumotlarni yuklab bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.', true);
        return;
      }
      if (!userById(mapped.id)) { onlineSessionEnded(SESSION_END_MSG); return; }
      enterTeacher(mapped.id);
    });
    return true;
  }
  return false;
}
function renderOnlineLoading(msg, withRetry) {
  setHtml(app, '<div class="auth-box panel login-card" style="text-align:center">' +
    '<h2>AvtoZiyo</h2>' +
    '<p class="auth-sub">' + esc(msg || 'Yuklanmoqda...') + '</p>' +
    (withRetry ? '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-primary" data-action="online-retry">Qayta urinish</button>' +
      '<button type="button" class="btn" data-action="online-retry-logout">Boshqa hisob bilan kirish</button></div>' : '') +
  '</div>');
}
function onlineRestoreFromToken(s) {
  return window.AvtoZiyoOnline.call('api_me', { p_token: s.token, p_content_since: online.contentAt }).then(function (res) {
    if (!res || !res.ok) return { ok: false, auth: false };
    var mapped = mapProfile(res.me);
    if (!mapped || mapped.blocked) return { ok: false, auth: false };
    if (mapped.role !== 'student' && mapped.role !== 'teacher') return { ok: false, auth: false };
    online.token = s.token;
    if (mapped.role === 'student') {
      pendingFinishesLoad();
      DB.users = [mapped];
      DB.data = {};
      DB.data[mapped.id] = normalizeStore(res.data || {});
      online.dataAt = res.data_updated_at || null;
      if (res.content) { applyOnlineContent(res.content, res.content_updated_at); cacheDB(); }
      else if (res.content_updated_at && !online.contentAt) onlineSetContentAt(res.content_updated_at);
      ROLE = 'student'; ACTIVE = userById(mapped.id); store = getStudentData(mapped.id);
      roleStep = 'home';
      onlineSaveSession('student', mapped.id);
      document.body.classList.remove('no-role');
      renderNav();
      route();
      onlineFlushPendingFinishes();
      onlineSyncMessages();
      return { ok: true };
    }
    upsertLocalUser(mapped);
    return onlineStaffSync(true).then(function (okSync) {
      if (!okSync) {
        if (!online.token) return { ok: false, auth: false };
        return { ok: false, retry: true, message: 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.' };
      }
      var u = userById(mapped.id);
      if (!u) return { ok: false, auth: false };
      ROLE = 'teacher'; ACTIVE = u; store = emptyStore();
      roleStep = 'home';
      onlineSaveSession('teacher', mapped.id);
      document.body.classList.remove('no-role');
      renderNav();
      route();
      return { ok: true };
    });
  }, function () {
    return { ok: false, retry: true, message: 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.' };
  });
}
function onlineBoot() {
  pendingFinishesLoad();
  var s = onlineReadSession();
  if (s && s.token && (s.role === 'student' || s.role === 'teacher')) {
    online.token = s.token;
    renderOnlineLoading('Sessiya tekshirilmoqda...', false);
    onlineRestoreFromToken(s).then(function (out) {
      if (out && out.ok) return;
      if (out && out.retry) {
        renderOnlineLoading(out.message || 'Server bilan aloqa yo‘q', true);
        return;
      }
      online.token = '';
      onlineClearSession();
      ROLE = null; ACTIVE = null; store = emptyStore();
      try { localStorage.removeItem(AUTH_KEY); } catch (e) {}
      try { sessionStorage.removeItem(AUTH_KEY); } catch (e) {}
      renderNav();
      if (out && out.auth) toast(SESSION_END_MSG);
      route();
    });
  } else {
    route();
  }
  if (!online.tickTimer) online.tickTimer = setInterval(onlineTick, 15000);
}
function onlineTick() {
  if (!ONLINE || !online.token) return;
  if (document.hidden) return;
  if (ROLE === 'student' && ACTIVE) {
    var hasPending = online.pendingFinishes.some(function (x) { return String(x.user_id) === String(ACTIVE.id); });
    var chain = Promise.resolve();
    if (hasPending) chain = chain.then(onlineFlushPendingFinishes);
    if (online.storeDirty) chain = chain.then(onlinePushStore);
    chain.then(function () { if (ROLE === 'student' && online.token) onlineStudentSync(); });
  } else if (ROLE === 'teacher') {
    if (online.contentDirty) onlinePushContent();
    onlineStaffSync(false);
  }
}
function onlineFlushOnHide() {
  if (!ONLINE || !online.token) return;
  if (ROLE === 'teacher' && online.contentDirty) {
    window.AvtoZiyoOnline.callKeepalive('api_staff_save_content', { p_token: online.token, p_data: contentFromDb() });
  }
  if (ROLE === 'student' && online.storeDirty && ACTIVE) {
    try {
      window.AvtoZiyoOnline.callKeepalive('api_save_student_data', { p_token: online.token, p_store: JSON.parse(JSON.stringify(store)) });
    } catch (e) {}
  }
}
document.addEventListener('visibilitychange', function () {
  if (!ONLINE) return;
  if (document.hidden) onlineFlushOnHide();
  else onlineTick();
});
window.addEventListener('focus', function () { if (ONLINE) onlineTick(); });
window.addEventListener('online', function () { if (ONLINE) onlineTick(); });
window.addEventListener('pagehide', function () { if (ONLINE) onlineFlushOnHide(); });

/* ---------- Topic moves & copies (Ustoz > Mavzular) ---------- */
/* ---------- Ustoz qo‘shgan mavzular va ro‘yxatdan olib tashlangan asosiy mavzular ---------- */
function normalizeCustomTopics(o) {
  var out = [], seen = {};
  if (!Array.isArray(o)) return out;
  o.forEach(function (rec) {
    if (!rec || typeof rec !== 'object') return;
    var id = String(rec.id == null ? '' : rec.id).trim();
    if (!/^ct[a-z0-9]{4,}$/.test(id)) return;
    if (seen[id] || BASE_TOPIC_IDS[id]) return;
    if (ITEM[id] && ITEM[id].sec !== 'topics3') return;
    var name = String(rec.name == null ? '' : rec.name).replace(/\s+/g, ' ').trim();
    if (!name) return;
    if (name.length > 120) name = name.slice(0, 120);
    seen[id] = 1;
    out.push({ id: id, name: name, createdAt: (typeof rec.createdAt === 'number' ? rec.createdAt : Date.now()) });
  });
  return out;
}
function normalizeRemovedTopics(o) {
  var out = [], seen = {};
  if (!Array.isArray(o)) return out;
  o.forEach(function (id) {
    id = String(id);
    if (!BASE_TOPIC_IDS[id] || seen[id]) return;
    seen[id] = 1; out.push(id);
  });
  return out;
}
function baseTopicHidden(tid) {
  return !!(Array.isArray(DB.removedTopics) && DB.removedTopics.indexOf(String(tid)) >= 0);
}
function customTopicRecord(tid) {
  var arr = DB.customTopics || [];
  for (var i = 0; i < arr.length; i++) { if (arr[i].id === tid) return arr[i]; }
  return null;
}
function isCustomTopic(tid) { return !!customTopicRecord(tid); }
function nextCustomTopicId() {
  var id;
  do { id = 'ct' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  while ((DB.customTopics || []).some(function (t) { return t.id === id; }) || (ITEM[id] && ITEM[id].sec !== 'topics3'));
  return id;
}
function resetAppliedCustomTopics() {
  CUSTOM_TOPIC_IDS.forEach(function (tid) {
    var meta = ITEM[tid];
    if (meta && meta.sec === 'topics3') delete ITEM[tid];
    delete ORIG_TOPIC_LISTS[tid];
  });
  CUSTOM_TOPIC_IDS = [];
}
function syncBaseTopicsRegistry() {
  BASE_TOPIC_ITEMS.forEach(function (it, i) {
    if (baseTopicHidden(it.id)) {
      delete ITEM[it.id];
    } else {
      ITEM[it.id] = { sec: 'topics3', item: it, idx: i };
      if (!ORIG_TOPIC_LISTS[it.id]) ORIG_TOPIC_LISTS[it.id] = it.qs.slice();
    }
  });
}
function isMainRoadBendTopicName(name) {
  var n = String(name == null ? '' : name).toLowerCase().replace(/[^a-z0-9]+/g, '');
  return n.indexOf('asosiyyol') >= 0 && n.indexOf('ozgar') >= 0;
}
/* Ustoz yaratgan "asosiy yo'l o'zgardi" mavzusiga mos savollarni biriktiradi
   (manba mavzulardan olib tashlaydi, mavzu qayta nomlangan bo'lsa ham ishlaydi). */
function placeMainRoadBendQids(tid) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3' || !ORIG_TOPIC_LISTS[tid]) return;
  MAIN_ROAD_BEND_TOPIC_QIDS.forEach(function (qid) {
    if (!Q[qid]) return;
    Object.keys(ORIG_TOPIC_LISTS).forEach(function (k) {
      if (k === tid) return;
      var arr = ORIG_TOPIC_LISTS[k];
      if (arr.indexOf(qid) >= 0) ORIG_TOPIC_LISTS[k] = arr.filter(function (x) { return x !== qid; });
    });
    if (ORIG_TOPIC_LISTS[tid].indexOf(qid) < 0) ORIG_TOPIC_LISTS[tid].push(qid);
    ORIG_TOPIC_OF[qid] = tid;
  });
}
function resetBaseTopicLists() {
  Object.keys(ORIG_TOPIC_LISTS).forEach(function (id) {
    if (!BASE_ORIG_TOPIC_LISTS[id]) delete ORIG_TOPIC_LISTS[id];
  });
  Object.keys(ORIG_TOPIC_OF).forEach(function (qid) {
    if (!BASE_ORIG_TOPIC_OF[qid]) delete ORIG_TOPIC_OF[qid];
  });
  Object.keys(BASE_ORIG_TOPIC_LISTS).forEach(function (id) {
    ORIG_TOPIC_LISTS[id] = BASE_ORIG_TOPIC_LISTS[id].slice();
  });
  Object.keys(BASE_ORIG_TOPIC_OF).forEach(function (qid) {
    ORIG_TOPIC_OF[qid] = BASE_ORIG_TOPIC_OF[qid];
  });
}
function applyCustomTopics() {
  if (!TOPIC_SEC) return;
  resetBaseTopicLists();
  syncBaseTopicsRegistry();
  CUSTOM_TOPIC_IDS = [];
  var bendTopicId = null;
  (DB.customTopics || []).forEach(function (t, i) {
    var item = { id: t.id, name: t.name, qs: [] };
    ITEM[t.id] = { sec: 'topics3', item: item, idx: BASE_TOPIC_ITEMS.length + i };
    ORIG_TOPIC_LISTS[t.id] = [];
    if (!bendTopicId && isMainRoadBendTopicName(t.name)) bendTopicId = t.id;
    CUSTOM_TOPIC_IDS.push(t.id);
  });
  if (bendTopicId) placeMainRoadBendQids(bendTopicId);
}
function defaultTopicOrderIds() {
  var ids = [];
  BASE_TOPIC_ITEMS.forEach(function (it) { if (!baseTopicHidden(it.id)) ids.push(it.id); });
  (DB.customTopics || []).forEach(function (t) { if (t && t.id) ids.push(t.id); });
  return ids;
}

/* ---------- Yangi savollar (ustoz qo‘shgan) ---------- */
function normalizeCustomQuestions(o) {
  var out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  Object.keys(o).forEach(function (qid) {
    if (!/^\d+$/.test(qid) || BASE_Q_IDS[qid]) return;
    var rec = o[qid];
    var q = rec && rec.q;
    if (!Array.isArray(q) || q.length < 4) return;
    var text = String(q[0] == null ? '' : q[0]).trim();
    if (!text || !Array.isArray(q[1])) return;
    var opts = [];
    for (var i = 0; i < q[1].length; i++) {
      var opt = String(q[1][i] == null ? '' : q[1][i]).trim();
      if (!opt) return;
      opts.push(opt);
    }
    if (opts.length < 2 || opts.length > 5) return;
    var correct = Number(q[2]);
    if (Math.floor(correct) !== correct || correct < 0 || correct >= opts.length) return;
    var img = (typeof q[3] === 'string') ? q[3].trim() : '';
    var topic = String(rec.topic == null ? '' : rec.topic);
    if (!ITEM[topic] || ITEM[topic].sec !== 'topics3') return;
    out[qid] = {
      q: [text, opts, correct, img],
      topic: topic,
      createdAt: (typeof rec.createdAt === 'number' ? rec.createdAt : Date.now())
    };
  });
  return out;
}
function resetAppliedCustomQuestions() {
  CUSTOM_QIDS.forEach(function (qid) {
    delete Q[qid];
    ALL_IDS = ALL_IDS.filter(function (id) { return id !== qid; });
    Object.keys(ORIG_TOPIC_LISTS).forEach(function (tid) {
      ORIG_TOPIC_LISTS[tid] = ORIG_TOPIC_LISTS[tid].filter(function (id) { return id !== qid; });
    });
    delete ORIG_TOPIC_OF[qid];
    if (TEST10_SEC) {
      TEST10_SEC.items.forEach(function (it) {
        var ix = it.qs.indexOf(qid);
        if (ix >= 0) it.qs.splice(ix, 1);
      });
    }
    if (TOPIC_SEC) {
      TOPIC_SEC.items.forEach(function (it) {
        var ix = it.qs.indexOf(qid);
        if (ix >= 0) it.qs.splice(ix, 1);
      });
    }
  });
  CUSTOM_QIDS = [];
}
function updateDataTotals() {
  if (!DATA.meta) DATA.meta = {};
  DATA.meta.total = ALL_IDS.length;
  var imgCount = 0;
  Object.keys(Q).forEach(function (qid) { if (Q[qid] && Q[qid][3]) imgCount++; });
  DATA.meta.images = imgCount;
  var ft = document.getElementById('side-foot-total');
  if (ft) ft.textContent = String(ALL_IDS.length);
}
function applyCustomQuestions() {
  if (!TOPIC_SEC) return;
  var custom = normalizeCustomQuestions(DB.customQuestions);
  Object.keys(custom).forEach(function (qid) {
    var rec = custom[qid], topic = rec.topic;
    Q[qid] = rec.q.slice();
    if (ALL_IDS.indexOf(qid) < 0) ALL_IDS.push(qid);
    if (!ORIG_TOPIC_LISTS[topic]) ORIG_TOPIC_LISTS[topic] = [];
    if (ORIG_TOPIC_LISTS[topic].indexOf(qid) < 0) ORIG_TOPIC_LISTS[topic].push(qid);
    ORIG_TOPIC_OF[qid] = topic;
    if (TEST10_SEC && TEST10_SEC.items.length) {
      var tail = TEST10_SEC.items[TEST10_SEC.items.length - 1];
      if (tail && tail.qs.indexOf(qid) < 0) tail.qs.push(qid);
    }
    if (CUSTOM_QIDS.indexOf(qid) < 0) CUSTOM_QIDS.push(qid);
  });
  updateDataTotals();
  SEARCH_INDEX = null;
}
function isCustomQuestion(qid) {
  return !!(DB.customQuestions && DB.customQuestions[qid]);
}
function nextQuestionId() {
  var mx = 0;
  Object.keys(Q).forEach(function (k) {
    if (/^\d+$/.test(k)) { var n = parseInt(k, 10); if (n > mx) mx = n; }
  });
  return String(mx + 1);
}

/* ---------- Mavzu nomi va savol matnini tahrirlash ---------- */
function collapseSpaces(s) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
}
function topicBaselineName(tid) {
  tid = String(tid);
  if (BASE_TOPIC_IDS[tid]) return String(BASE_TOPIC_NAMES[tid] == null ? '' : BASE_TOPIC_NAMES[tid]);
  var rec = customTopicRecord(tid);
  return rec ? String(rec.name || '') : '';
}
function questionBaseline(qid) {
  qid = String(qid);
  if (BASE_Q_SNAP[qid]) return BASE_Q_SNAP[qid];
  if (DB.customQuestions && DB.customQuestions[qid] && DB.customQuestions[qid].q) return DB.customQuestions[qid].q;
  return null;
}
function isTopicEdited(tid) {
  return !!(DB.topicEdits && Object.prototype.hasOwnProperty.call(DB.topicEdits, String(tid)));
}
function isQuestionEdited(qid) {
  return !!(DB.questionEdits && Object.prototype.hasOwnProperty.call(DB.questionEdits, String(qid)));
}
function allEffectiveTopicNames(excludeTid) {
  var out = [], skip = excludeTid == null ? '' : String(excludeTid);
  BASE_TOPIC_ITEMS.forEach(function (it) {
    if (it.id === skip) return;
    var edited = DB.topicEdits && Object.prototype.hasOwnProperty.call(DB.topicEdits, it.id);
    out.push({ id: it.id, name: edited ? DB.topicEdits[it.id] : String(BASE_TOPIC_NAMES[it.id] == null ? '' : BASE_TOPIC_NAMES[it.id]) });
  });
  (DB.customTopics || []).forEach(function (t) {
    if (!t || !t.id || t.id === skip) return;
    var edited = DB.topicEdits && Object.prototype.hasOwnProperty.call(DB.topicEdits, t.id);
    out.push({ id: t.id, name: edited ? DB.topicEdits[t.id] : t.name });
  });
  return out;
}
function normalizeTopicEdits(o) {
  var out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  Object.keys(o).forEach(function (tid) {
    tid = String(tid);
    if (!BASE_TOPIC_IDS[tid] && !customTopicRecord(tid)) return;
    var name = collapseSpaces(o[tid]);
    if (!name) return;
    if (name.length > 120) name = name.slice(0, 120);
    if (name === collapseSpaces(topicBaselineName(tid))) return;
    out[tid] = name;
  });
  return out;
}
function normalizeQuestionEdits(o) {
  var out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  Object.keys(o).forEach(function (qid) {
    qid = String(qid);
    var base = questionBaseline(qid);
    if (!base) return;
    var rec = o[qid];
    if (!Array.isArray(rec) || rec.length < 4) return;
    var text = String(rec[0] == null ? '' : rec[0]).trim();
    if (!text) return;
    if (!Array.isArray(rec[1]) || rec[1].length < 2 || rec[1].length > 5) return;
    var opts = [], bad = false;
    for (var i = 0; i < rec[1].length; i++) {
      var opt = String(rec[1][i] == null ? '' : rec[1][i]).trim();
      if (!opt) { bad = true; break; }
      opts.push(opt);
    }
    if (bad) return;
    var correct = Number(rec[2]);
    if (Math.floor(correct) !== correct || correct < 0 || correct >= opts.length) return;
    var img = (typeof rec[3] === 'string') ? rec[3].trim() : '';
    if (img && !/^images\//.test(img) && !/^data:image\//i.test(img)) return;
    var same = text === String(base[0] == null ? '' : base[0]) &&
      correct === Number(base[2]) &&
      img === String(base[3] == null ? '' : base[3]) &&
      opts.length === base[1].length;
    if (same) {
      for (var j = 0; j < opts.length; j++) {
        if (opts[j] !== String(base[1][j] == null ? '' : base[1][j])) { same = false; break; }
      }
    }
    if (same) return;
    out[qid] = [text, opts, correct, img];
  });
  return out;
}
function restoreBaseRuntime() {
  Object.keys(BASE_Q_SNAP).forEach(function (qid) {
    var b = BASE_Q_SNAP[qid];
    Q[qid] = [b[0], b[1].slice(), b[2], b[3]];
  });
  BASE_TOPIC_ITEMS.forEach(function (it) {
    it.name = BASE_TOPIC_NAMES[it.id];
  });
}
function applyTopicEdits() {
  if (!DB.topicEdits || typeof DB.topicEdits !== 'object') return;
  Object.keys(DB.topicEdits).forEach(function (tid) {
    var meta = ITEM[tid];
    if (meta && meta.sec === 'topics3' && meta.item) meta.item.name = DB.topicEdits[tid];
  });
}
function applyQuestionEdits() {
  if (!DB.questionEdits || typeof DB.questionEdits !== 'object') return;
  Object.keys(DB.questionEdits).forEach(function (qid) {
    var e = DB.questionEdits[qid];
    if (Array.isArray(e) && Q[qid]) Q[qid] = [e[0], e[1].slice(), e[2], e[3]];
  });
}
function applyDbRuntime() {
  resetAppliedCustomQuestions();
  resetAppliedCustomTopics();
  restoreBaseRuntime();
  DB.customTopics = normalizeCustomTopics(DB.customTopics);
  DB.removedTopics = normalizeRemovedTopics(DB.removedTopics);
  applyCustomTopics();
  DB.customQuestions = normalizeCustomQuestions(DB.customQuestions);
  DB.topicEdits = normalizeTopicEdits(DB.topicEdits);
  DB.questionEdits = normalizeQuestionEdits(DB.questionEdits);
  DB.topicOrder = compactTopicOrder(normalizeTopicOrder(DB.topicOrder));
  DB.topicQOrder = normalizeTopicQOrder(DB.topicQOrder);
  applyCustomQuestions();
  applyTopicEdits();
  applyQuestionEdits();
  updateDataTotals();
  MOVES = normalizeMoves(DB.topicMoves);
  COPIES = normalizeCopies(DB.topicCopies, MOVES);
  DB.topicMoves = MOVES;
  DB.topicCopies = COPIES;
  applyTopicOrder();
  rebuildTopics();
  SEARCH_INDEX = null;
}

/* ---------- Mavzular va savollar tartibi (Ustoz > Mavzular) ---------- */
function normalizeTopicOrder(o) {
  if (!TOPIC_SEC) return [];
  var out = [], seen = {};
  function add(id) {
    id = String(id);
    if (seen[id]) return;
    var meta = ITEM[id];
    if (!meta || meta.sec !== 'topics3') return;
    if (BASE_TOPIC_IDS[id] && baseTopicHidden(id)) return;
    seen[id] = 1; out.push(id);
  }
  if (Array.isArray(o)) o.forEach(add);
  BASE_TOPIC_ITEMS.forEach(function (it) { add(it.id); });
  (DB.customTopics || []).forEach(function (t) { if (t && t.id) add(t.id); });
  return out;
}
function compactTopicOrder(order) {
  var def = defaultTopicOrderIds();
  var same = order.length === def.length && order.every(function (id, i) { return id === def[i]; });
  return same ? [] : order;
}
function applyTopicOrder() {
  if (!TOPIC_SEC) return;
  var order = normalizeTopicOrder(DB.topicOrder);
  TOPIC_SEC.items = order.map(function (id) { return ITEM[id].item; });
}
function normalizeTopicQOrder(o) {
  var out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  Object.keys(o).forEach(function (tid) {
    if (!ITEM[tid] || ITEM[tid].sec !== 'topics3' || !Array.isArray(o[tid])) return;
    var seen = {}, list = [];
    o[tid].forEach(function (qid) {
      qid = String(qid);
      if (!Q[qid] || seen[qid]) return;
      seen[qid] = 1; list.push(qid);
    });
    if (list.length) out[tid] = list;
  });
  return out;
}
function applyTopicQOrder() {
  if (!TOPIC_SEC) return;
  var qo = DB.topicQOrder || {};
  Object.keys(qo).forEach(function (tid) {
    var meta = ITEM[tid];
    if (!meta || meta.sec !== 'topics3' || !Array.isArray(qo[tid]) || !qo[tid].length) return;
    var it = meta.item, present = {}, ordered = [];
    it.qs.forEach(function (qid) { present[qid] = 1; });
    qo[tid].forEach(function (qid) {
      qid = String(qid);
      if (present[qid] && ordered.indexOf(qid) < 0) ordered.push(qid);
    });
    it.qs.forEach(function (qid) { if (ordered.indexOf(qid) < 0) ordered.push(qid); });
    it.qs = ordered;
  });
}
function topicOrderChangesCount() {
  var n = (DB.topicOrder && DB.topicOrder.length) ? 1 : 0;
  if (DB.topicQOrder) {
    Object.keys(DB.topicQOrder).forEach(function (tid) {
      if (ITEM[tid] && ITEM[tid].sec === 'topics3' && Array.isArray(DB.topicQOrder[tid]) && DB.topicQOrder[tid].length) n++;
    });
  }
  return n;
}
function saveTopicOrder(arr) {
  DB.topicOrder = compactTopicOrder(normalizeTopicOrder(arr));
  saveDB();
}
/* Mavzuni ro‘yxatdagi aniq o‘ringa (0 dan boshlab) qo‘yish */
function moveTopicToPos(tid, targetIndex) {
  if (!TOPIC_SEC) return null;
  var items = TOPIC_SEC.items, from = -1;
  for (var k = 0; k < items.length; k++) { if (items[k].id === tid) { from = k; break; } }
  if (from < 0) return null;
  targetIndex = Number(targetIndex);
  if (!isFinite(targetIndex)) return null;
  var arr = items.slice(), moved = arr.splice(from, 1)[0];
  var to = Math.max(0, Math.min(arr.length, Math.round(targetIndex)));
  arr.splice(to, 0, moved);
  if (to === from) return { pos: from, changed: false };
  TOPIC_SEC.items = arr;
  saveTopicOrder(arr.map(function (it) { return it.id; }));
  return { pos: to, changed: true };
}
/* Belgilangan mavzuni boshqa mavzuning roppa-rosiga oldiga qo‘yish */
function moveTopicBefore(tid, beforeTid) {
  if (!TOPIC_SEC || tid === beforeTid) return null;
  var items = TOPIC_SEC.items, from = -1;
  for (var k = 0; k < items.length; k++) { if (items[k].id === tid) { from = k; break; } }
  if (from < 0) return null;
  var arr = items.slice(), moved = arr.splice(from, 1)[0], at = -1;
  for (var j = 0; j < arr.length; j++) { if (arr[j].id === beforeTid) { at = j; break; } }
  if (at < 0) return null;
  arr.splice(at, 0, moved);
  var finalPos = arr.indexOf(moved);
  if (finalPos === from) return { pos: from, changed: false };
  TOPIC_SEC.items = arr;
  saveTopicOrder(arr.map(function (it) { return it.id; }));
  return { pos: finalPos, changed: true };
}
function moveTopicBy(tid, dir) {
  if (!TOPIC_SEC) return false;
  var items = TOPIC_SEC.items, from = -1;
  for (var k = 0; k < items.length; k++) { if (items[k].id === tid) { from = k; break; } }
  if (from < 0) return false;
  var res = moveTopicToPos(tid, from + dir);
  return !!(res && res.changed);
}
function saveTopicQuestionOrder(tid, arr) {
  if (!DB.topicQOrder || typeof DB.topicQOrder !== 'object' || Array.isArray(DB.topicQOrder)) DB.topicQOrder = {};
  DB.topicQOrder[tid] = arr.slice();
  DB.topicQOrder = normalizeTopicQOrder(DB.topicQOrder);
  saveDB();
  SEARCH_INDEX = null;
}
/* Savolni mavzu ro‘yxatidagi aniq o‘ringa (0 dan boshlab) qo‘yish */
function moveQuestionToPos(tid, qid, targetIndex) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') return null;
  var it = meta.item, from = it.qs.indexOf(qid);
  if (from < 0) return null;
  targetIndex = Number(targetIndex);
  if (!isFinite(targetIndex)) return null;
  var arr = it.qs.slice();
  arr.splice(from, 1);
  var to = Math.max(0, Math.min(arr.length, Math.round(targetIndex)));
  arr.splice(to, 0, qid);
  if (to === from) return { pos: from, changed: false };
  it.qs = arr;
  saveTopicQuestionOrder(tid, arr);
  return { pos: to, changed: true };
}
/* Belgilangan savolni boshqa savolning roppa-rosiga oldiga qo‘yish */
function moveQuestionBefore(tid, qid, beforeQid) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3' || qid === beforeQid) return null;
  var it = meta.item, from = it.qs.indexOf(qid);
  if (from < 0 || it.qs.indexOf(beforeQid) < 0) return null;
  var arr = it.qs.slice();
  arr.splice(from, 1);
  var at = arr.indexOf(beforeQid);
  if (at < 0) return null;
  arr.splice(at, 0, qid);
  var finalPos = arr.indexOf(qid);
  if (finalPos === from) return { pos: from, changed: false };
  it.qs = arr;
  saveTopicQuestionOrder(tid, arr);
  return { pos: finalPos, changed: true };
}
function moveQuestionBy(tid, qid, dir) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') return false;
  var res = moveQuestionToPos(tid, qid, meta.item.qs.indexOf(qid) + dir);
  return !!(res && res.changed);
}

function normalizeMoves(o) {
  var out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  Object.keys(o).forEach(function (qid) {
    var target = o[qid];
    if (!Q[qid] || !ORIG_TOPIC_OF[qid]) return;
    if (!ITEM[target] || ITEM[target].sec !== 'topics3') return;
    if (target !== ORIG_TOPIC_OF[qid]) out[qid] = target;
  });
  return out;
}
function normalizeCopies(o, moves) {
  var out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  Object.keys(o).forEach(function (qid) {
    if (!Q[qid] || !ORIG_TOPIC_OF[qid]) return;
    var arr = o[qid];
    if (!Array.isArray(arr)) return;
    var base = (moves && moves[qid]) || ORIG_TOPIC_OF[qid];
    var seen = {}, list = [];
    arr.forEach(function (tid) {
      if (tid == null) return;
      tid = String(tid);
      if (tid === base) return;
      if (!ITEM[tid] || ITEM[tid].sec !== 'topics3') return;
      if (seen[tid]) return;
      seen[tid] = 1; list.push(tid);
    });
    if (list.length) out[qid] = list;
  });
  return out;
}
function rebuildTopics() {
  if (!TOPIC_SEC) return;
  TOPIC_SEC.items.forEach(function (it) {
    it.qs = ORIG_TOPIC_LISTS[it.id].filter(function (qid) { return !MOVES[qid]; });
  });
  Object.keys(MOVES).forEach(function (qid) {
    var meta = ITEM[MOVES[qid]];
    if (meta && meta.sec === 'topics3' && meta.item && Q[qid]) meta.item.qs.push(qid);
  });
  Object.keys(COPIES).forEach(function (qid) {
    if (!Q[qid]) return;
    COPIES[qid].forEach(function (tid) {
      var meta = ITEM[tid];
      if (meta && meta.sec === 'topics3' && meta.item && meta.item.qs.indexOf(qid) < 0) meta.item.qs.push(qid);
    });
  });
  applyTopicQOrder();
  SEARCH_INDEX = null;
}
function persistTopics() {
  MOVES = normalizeMoves(MOVES);
  COPIES = normalizeCopies(COPIES, MOVES);
  DB.topicMoves = MOVES;
  DB.topicCopies = COPIES;
  saveDB();
  rebuildTopics();
}
function baseTopicOf(qid) {
  return MOVES[qid] || ORIG_TOPIC_OF[qid];
}
function isCopyIn(qid, tid) {
  var arr = COPIES[qid];
  return !!(arr && arr.indexOf(tid) >= 0);
}
function topicHasQuestion(qid, tid) {
  return baseTopicOf(qid) === tid || isCopyIn(qid, tid);
}
function addCopy(qid, tid) {
  if (tid === baseTopicOf(qid)) return;
  var arr = COPIES[qid] || (COPIES[qid] = []);
  if (arr.indexOf(tid) < 0) arr.push(tid);
}
function removeCopy(qid, tid) {
  var arr = COPIES[qid];
  if (!arr) return;
  var i = arr.indexOf(tid);
  if (i >= 0) arr.splice(i, 1);
  if (!arr.length) delete COPIES[qid];
}
function currentTopicOf(qid) {
  if (!TOPIC_SEC) return null;
  var base = baseTopicOf(qid);
  if (base && ITEM[base] && ITEM[base].item.qs.indexOf(qid) >= 0) return ITEM[base].item;
  for (var i = 0; i < TOPIC_SEC.items.length; i++) {
    if (TOPIC_SEC.items[i].qs.indexOf(qid) >= 0) return TOPIC_SEC.items[i];
  }
  return null;
}
function topicMoveStats() {
  var inn = {}, out = {}, copyIn = {}, copies = 0;
  Object.keys(MOVES).forEach(function (qid) {
    var to = MOVES[qid], from = ORIG_TOPIC_OF[qid];
    if (to) inn[to] = (inn[to] || 0) + 1;
    if (from) out[from] = (out[from] || 0) + 1;
  });
  Object.keys(COPIES).forEach(function (qid) {
    COPIES[qid].forEach(function (tid) {
      copyIn[tid] = (copyIn[tid] || 0) + 1;
      copies++;
    });
  });
  var total = Object.keys(MOVES).length;
  var orderChanges = topicOrderChangesCount();
  var added = (DB.customQuestions && typeof DB.customQuestions === 'object') ? Object.keys(DB.customQuestions).length : 0;
  var customTopics = (DB.customTopics && Array.isArray(DB.customTopics)) ? DB.customTopics.length : 0;
  var removed = (DB.removedTopics && Array.isArray(DB.removedTopics)) ? DB.removedTopics.length : 0;
  return { inn: inn, out: out, copyIn: copyIn, total: total, copies: copies, orderChanges: orderChanges, added: added, customTopics: customTopics, removed: removed, changes: total + copies + orderChanges + removed };
}
function applyTopicMoveFrom(qid, fromTid, targetTid) {
  if (!Q[qid] || !ORIG_TOPIC_OF[qid] || !ITEM[targetTid] || ITEM[targetTid].sec !== 'topics3') return { ok: false, code: 'bad' };
  if (targetTid === fromTid) return { ok: false, code: 'same' };
  var base = baseTopicOf(qid);
  if (isCopyIn(qid, fromTid)) {
    removeCopy(qid, fromTid);
    var already = topicHasQuestion(qid, targetTid);
    if (!already) addCopy(qid, targetTid);
    persistTopics();
    return { ok: true, code: already ? 'moved-existing' : 'moved', targetTid: targetTid };
  }
  if (base !== fromTid) return { ok: false, code: 'bad' };
  removeCopy(qid, targetTid);
  if (targetTid === ORIG_TOPIC_OF[qid]) delete MOVES[qid]; else MOVES[qid] = targetTid;
  persistTopics();
  return { ok: true, code: targetTid === ORIG_TOPIC_OF[qid] ? 'restored' : 'moved', targetTid: targetTid };
}
function applyTopicCopyFrom(qid, fromTid, targetTid) {
  if (!Q[qid] || !ORIG_TOPIC_OF[qid] || !ITEM[targetTid] || ITEM[targetTid].sec !== 'topics3') return { ok: false, code: 'bad' };
  if (targetTid === fromTid) return { ok: false, code: 'same' };
  if (topicHasQuestion(qid, targetTid)) return { ok: false, code: 'exists', targetTid: targetTid };
  addCopy(qid, targetTid);
  persistTopics();
  return { ok: true, code: 'copied', targetTid: targetTid };
}
function applyTopicRestoreFrom(qid, fromTid) {
  if (!Q[qid] || !ORIG_TOPIC_OF[qid]) return false;
  if (isCopyIn(qid, fromTid)) {
    removeCopy(qid, fromTid);
    persistTopics();
    return true;
  }
  if (MOVES[qid] === fromTid) {
    delete MOVES[qid];
    removeCopy(qid, ORIG_TOPIC_OF[qid]);
    persistTopics();
    return true;
  }
  return false;
}
function resetAllTopicMoves() {
  clearTopicChangesConfirmed();
  MOVES = {}; COPIES = {}; pickTopicId = null;
  DB.topicMoves = {}; DB.topicCopies = {};
  DB.topicOrder = []; DB.topicQOrder = {};
  DB.removedTopics = [];
  applyDbRuntime();
  saveDB();
}

/* ---------- Global state ---------- */
var session = null, lastResult = null, timerId = null, activeView = null;
/* Javob tasdiqlangach keyingi savolga avtomatik o‘tish; imtihonda 3 xatoda yoki barcha savollar tugagach avtomatik yakunlash taymerlari */
var examAdvanceTimer = null, examFinishTimer = null;
var EXAM_ADVANCE_MS = 1200, EXAM_FINISH_MS = 1400, EXAM_MAX_WRONG = 3;
function cancelExamAdvance() {
  if (examAdvanceTimer) { clearTimeout(examAdvanceTimer); examAdvanceTimer = null; }
}
function cancelExamTimers() {
  cancelExamAdvance();
  if (examFinishTimer) { clearTimeout(examFinishTimer); examFinishTimer = null; }
}
var filters = {};
var search = { q: '', sec: '', shown: 20, res: null, timer: null };
var curSection = null;
var SEARCH_INDEX = null;
var teacherFilter = '';
var resFilter = { q: '', student: '' };
var tuFilter = { q: '', role: 'all' };
var tuModal = null;
var teacherTopicQ = '', teacherTopicFilter = '', teacherTopicTimer = null, curTeacherTopic = null, pickQid = null, pickTid = null, pickTopicId = null;

/* ---------- Test ko‘rinish sozlamalari (shrift qalinligi va o‘lchami) ---------- */
var QUIZ_PREFS_KEY = 'avtoziyo_quiz_prefs_v1';
var QUIZ_PREFS = { w: '600', s: 'medium', examMode: 'one', zoom: 1 };
try {
  var qpSaved = JSON.parse(localStorage.getItem(QUIZ_PREFS_KEY) || 'null');
  if (qpSaved && /^(400|600|800)$/.test(String(qpSaved.w))) QUIZ_PREFS.w = String(qpSaved.w);
  if (qpSaved && /^(small|medium|large)$/.test(String(qpSaved.s))) QUIZ_PREFS.s = String(qpSaved.s);
  if (qpSaved && /^(one|two)$/.test(String(qpSaved.examMode))) QUIZ_PREFS.examMode = String(qpSaved.examMode);
  if (qpSaved && isFinite(Number(qpSaved.zoom))) QUIZ_PREFS.zoom = Math.max(0.8, Math.min(2, Number(qpSaved.zoom)));
} catch (e) {}
function saveQuizPrefs() {
  try { localStorage.setItem(QUIZ_PREFS_KEY, JSON.stringify(QUIZ_PREFS)); } catch (e) {}
}
function applyQuizPrefs() {
  var shell = document.querySelector('.op-shell');
  if (shell) { shell.setAttribute('data-fw', QUIZ_PREFS.w); shell.setAttribute('data-fs', QUIZ_PREFS.s); shell.style.setProperty('--op-zoom', String(QUIZ_PREFS.zoom || 1)); }
  /* Shrift sozlamalari ro‘yxat sahifalarida ham qo‘llanishi uchun */
  var appEl = document.getElementById('app');
  if (appEl) { appEl.setAttribute('data-fw', QUIZ_PREFS.w); appEl.setAttribute('data-fs', QUIZ_PREFS.s); }
  var wb = document.querySelectorAll('[data-action="set-weight"]');
  for (var i = 0; i < wb.length; i++) wb[i].classList.toggle('on', wb[i].getAttribute('data-v') === QUIZ_PREFS.w);
  var sb = document.querySelectorAll('[data-action="set-size"]');
  for (var j = 0; j < sb.length; j++) sb[j].classList.toggle('on', sb[j].getAttribute('data-v') === QUIZ_PREFS.s);
}
function settingsPanelHtml() {
  return '<div class="op-set-title">' + ic('settings') + '<span>Sozlamalar</span><button type="button" class="op-set-close" data-action="test-settings" aria-label="Yopish">' + ic('x') + '</button></div>' +
    '<div class="op-set-group">' +
      '<div class="op-set-label">Shrift qalinligi</div>' +
      '<div class="op-set-row">' +
        '<button type="button" class="op-set-btn' + (QUIZ_PREFS.w === '400' ? ' on' : '') + '" data-action="set-weight" data-v="400" style="font-weight:400">Yupqaroq</button>' +
        '<button type="button" class="op-set-btn' + (QUIZ_PREFS.w === '600' ? ' on' : '') + '" data-action="set-weight" data-v="600" style="font-weight:600">O‘rta</button>' +
        '<button type="button" class="op-set-btn' + (QUIZ_PREFS.w === '800' ? ' on' : '') + '" data-action="set-weight" data-v="800" style="font-weight:800">Qalin</button>' +
      '</div>' +
    '</div>' +
    '<div class="op-set-group">' +
      '<div class="op-set-label">Shrift o‘lchami</div>' +
      '<div class="op-set-row">' +
        '<button type="button" class="op-set-btn' + (QUIZ_PREFS.s === 'small' ? ' on' : '') + '" data-action="set-size" data-v="small">Kichik</button>' +
        '<button type="button" class="op-set-btn' + (QUIZ_PREFS.s === 'medium' ? ' on' : '') + '" data-action="set-size" data-v="medium">O‘rta</button>' +
        '<button type="button" class="op-set-btn' + (QUIZ_PREFS.s === 'large' ? ' on' : '') + '" data-action="set-size" data-v="large">Katta</button>' +
      '</div>' +
    '</div>' +
    '<div class="op-set-group">' +
      '<div class="op-set-label">Savol masshtabi <span id="op-zoom-val" style="color:#e0f2fe">' + Math.round((QUIZ_PREFS.zoom || 1) * 100) + '%</span></div>' +
      '<div class="op-set-row">' +
        '<button type="button" class="op-set-btn" data-action="zoom-out" aria-label="Kichraytirish" title="Kichraytirish">−</button>' +
        '<button type="button" class="op-set-btn" data-action="zoom-reset" title="Asl o‘lcham">100%</button>' +
        '<button type="button" class="op-set-btn" data-action="zoom-in" aria-label="Kattalashtirish" title="Kattalashtirish">+</button>' +
      '</div>' +
    '</div>';
}
/* Sozlamalar paneli bitta nusxada, body ichida turadi: ham testda, ham boshqa sahifalarda ishlaydi */
function ensureSettingsPanel(force) {
  var panel = document.getElementById('op-settings');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'op-settings';
    panel.className = 'op-settings';
    panel.setAttribute('hidden', '');
    document.body.appendChild(panel);
    force = true;
  }
  if (force || !panel.firstChild) setHtml(panel, settingsPanelHtml());
  applyQuizPrefs();
  return panel;
}
var lastSettingsToggle = null;
function positionSettingsPanel(toggleEl, panel) {
  panel = panel || document.getElementById('op-settings');
  if (!panel || panel.hasAttribute('hidden')) return;
  var btn = (toggleEl && toggleEl.getBoundingClientRect) ? toggleEl : lastSettingsToggle;
  if (!btn) return;
  lastSettingsToggle = btn;
  var r = btn.getBoundingClientRect();
  var pw = panel.offsetWidth, ph = panel.offsetHeight;
  var vw = window.innerWidth || document.documentElement.clientWidth;
  var vh = window.innerHeight || document.documentElement.clientHeight;
  var left = Math.max(8, Math.min(r.right - pw, vw - pw - 8));
  var top = r.bottom + 8;
  if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 8);
  panel.style.top = top + 'px';
  panel.style.left = left + 'px';
  panel.style.right = 'auto';
}
function syncFullscreenUI() {
  var on = !!(window.AvtoZiyo && window.AvtoZiyo.fullscreenMode);
  var btns = document.querySelectorAll('[data-action="fullscreen"]');
  for (var i = 0; i < btns.length; i++) {
    var b = btns[i];
    var label = T(on ? 'To‘liq ekrandan chiqish' : 'To‘liq ekran');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('aria-label', label);
    b.setAttribute('title', label);
    b.innerHTML = ic(on ? 'fullscreenExit' : 'fullscreen');
  }
}

/* ---------- Savol rasmini kattalashtirish (lightbox) ---------- */
var lastZoomTrigger = null;
function openLightbox(src, alt, trigger) {
  var lb = document.getElementById('op-lightbox');
  if (!lb || !src) return;
  var im = lb.querySelector('img');
  if (im) { im.src = src; im.alt = alt || 'Savol rasmi'; }
  lastZoomTrigger = trigger || null;
  lb.removeAttribute('hidden');
  document.body.classList.add('op-zoom-open');
  var cb = lb.querySelector('.op-lightbox-close');
  if (cb && cb.focus) { try { cb.focus({ preventScroll: true }); } catch (e) { cb.focus(); } }
}
function closeLightbox(restoreFocus) {
  var lb = document.getElementById('op-lightbox');
  if (!lb || lb.hasAttribute('hidden')) return;
  lb.setAttribute('hidden', '');
  document.body.classList.remove('op-zoom-open');
  if (restoreFocus && lastZoomTrigger && document.body.contains(lastZoomTrigger) && lastZoomTrigger.focus) {
    try { lastZoomTrigger.focus({ preventScroll: true }); } catch (e) { lastZoomTrigger.focus(); }
  }
}

/* ---------- Router ---------- */
function setNav(key) {
  document.querySelectorAll('#topnav a').forEach(function (a) {
    a.classList.toggle('on', a.getAttribute('data-nav') === key);
  });
}
function route() {
  if (ONLINE && online.pendingContent) onlineApplyPendingContent();
  if (newqDraft && (location.hash || '').indexOf('#/t/new') !== 0) newqDraft = null;
  var _eqHash = /^#\/t\/q\/([^\/?#]+)\/edit(?:[?#]|$)/.exec(location.hash || '');
  if (editqDraft && (!_eqHash || _eqHash[1] !== editqDraft.qid)) editqDraft = null;
  var _pickHash = /^#\/t\/topics\/([^\/?#]+)/.exec(location.hash || '');
  if (pickQid && (!_pickHash || _pickHash[1] !== pickTid)) clearQuestionPick();
  if (pickTopicId && !/^#\/t\/topics\/?(?:[?#]|$)/.test(location.hash || '')) pickTopicId = null;
  if (tuModal && !/^#\/t(?:\/(?:users|s\/[^\/?#]+))?(?:[?#]|$)/.test(location.hash || '')) closeTuModal();
  if (PENDING_CUSTOM_SYNC) { PENDING_CUSTOM_SYNC = false; applyDbRuntime(); if (ROLE) renderNav(); }
  closeLightbox(false);
  closeProfileMenu();
  var _sp = document.getElementById('op-settings');
  if (_sp && !_sp.hasAttribute('hidden')) {
    _sp.setAttribute('hidden', '');
    var _st = document.querySelectorAll('.op-set-toggle');
    for (var _si = 0; _si < _st.length; _si++) _st[_si].setAttribute('aria-expanded', 'false');
  }
  if (timerId) { clearInterval(timerId); timerId = null; }
  cancelExamTimers();
  document.body.classList.remove('quiz-mode');
  var _tb = document.querySelector('.topbar'); if (_tb) _tb.style.display = '';
  var _sb = document.getElementById('sidebar'); if (_sb) _sb.style.display = '';
  var hash = location.hash.replace(/^#\/?/, '');
  var parts = hash.split('/').filter(Boolean);
  var view = parts[0] || 'home';
  // Admin panel alohida sahifada: #/admin yoki #/a -> admin.html
  if (!ROLE && (view === 'admin' || view === 'a')) { location.replace('admin.html'); return; }
  if (!ROLE) {
    activeView = 'roles';
    roleStep = 'home';
    document.body.classList.add('no-role');
    if (_sb) _sb.style.display = 'none';
    window.scrollTo(0, 0);
    renderNav();
    renderRoleSelect();
    setNav(null);
    return;
  }
  document.body.classList.remove('no-role');
  var prev = activeView;
  if (prev === 'quiz' && view !== 'quiz') {
    cancelExamAdvance();
    session = null;
  }
  activeView = view;
  window.scrollTo(0, 0);

  if (view === 'profile') { renderProfileSettings(); setNav(null); return; }
  if (view === 'vip') { renderVipPage(); setNav(null); return; }
  if (view === 'support') { renderSupportPage(); setNav(null); return; }
  if (ROLE === 'teacher') { teacherRoute(parts); return; }

  if (view === 'exam') {
    var examSid = parts[1] || '';
    if (examSid) {
      if (examSectionById(examSid)) renderExamMode(examSid);
      else location.replace('#/exam');
    } else renderExamStart();
    setNav('exam'); return;
  }
  if (view === 'quiz') {
    if (!session) { location.replace('#/'); return; }
    renderQuiz();
    if (session.mode === 'exam') ensureTimer();
    var navKey = session.mode === 'exam' ? 'exam' : 'topics';
    if (session.mode !== 'exam' && session.tid && ITEM[session.tid] && ITEM[session.tid].sec.indexOf('test') === 0) navKey = 'tests';
    if (session.mode === 'wrong') navKey = 'history';
    setNav(navKey);
    return;
  }
  if (view === 'result') {
    if (!lastResult) { location.replace('#/'); return; }
    renderResult();
    var rk = lastResult.mode === 'exam' ? 'exam' : (lastResult.mode === 'wrong' ? 'history' : 'topics');
    if (lastResult.mode === 'practice' && lastResult.tid && ITEM[lastResult.tid] && ITEM[lastResult.tid].sec.indexOf('test') === 0) rk = 'tests';
    setNav(rk);
    return;
  }
  if (view === 's') {
    var sid = parts[1];
    if (!SEC[sid]) { location.replace('#/'); return; }
    curSection = sid;
    renderSection(sid);
    setNav(SEC[sid].group === 'tests' ? 'tests' : 'topics');
    return;
  }
  if (view === 'search') {
    renderSearch();
    setNav('search');
    return;
  }
  if (view === 'history') {
    renderHistory();
    setNav('history');
    return;
  }
  renderHome();
  setNav('home');
}

/* ---------- Roles / mode selection ---------- */
function userById(id) {
  for (var i = 0; i < DB.users.length; i++) { if (DB.users[i].id === id) return DB.users[i]; }
  return null;
}
function studentsList() { return DB.users.filter(function (u) { return u.role === 'student'; }); }
function teachersList() { return DB.users.filter(function (u) { return u.role === 'teacher'; }); }
function sameDay(a, b) {
  var x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}
function readinessOf(id) {
  var st = getStudentData(id), total = (DATA.meta && DATA.meta.total) ? DATA.meta.total : ALL_IDS.length;
  if (!total) return { best: 0, total: 0, pct: 0 };
  var solved = (st && st.solved && typeof st.solved === 'object') ? st.solved : {};
  var best = 0;
  ALL_IDS.forEach(function (qid) { if (solved[qid]) best++; });
  if (best > total) best = total;
  return { best: best, total: total, pct: pct(best, total) };
}
function lastDateOf(id) {
  var h = getStudentData(id).history, m = 0;
  h.forEach(function (x) { if (x && x.date > m) m = x.date; });
  return m;
}
function allAttempts() {
  var out = [];
  studentsList().forEach(function (u) {
    getStudentData(u.id).history.forEach(function (h) { out.push({ user: u, h: h }); });
  });
  out.sort(function (a, b) { return (b.h.date || 0) - (a.h.date || 0); });
  return out;
}
function roleChip(p) {
  return '<span class="chip ' + (p >= 80 ? 'ok' : (p >= 50 ? 'warn' : 'bad')) + '">' + p + '%</span>';
}
function initials(name) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); }).join('');
}
/* ---------- Profil menyusi (topbar o‘ng burchagi) ---------- */
function vipDaysLeft(u) {
  return (u && u.vipUntil && u.vipUntil > Date.now()) ? Math.ceil((u.vipUntil - Date.now()) / 86400000) : 0;
}
/* Bepul urinishlar: VIP bo‘lmagan talabalar uchun 2 ta yakunlangan urinish */
var FREE_ATTEMPT_LIMIT = 2;
function studentAttemptsUsed(u) {
  if (!u) return 0;
  var stored = (typeof u.attemptsUsed === 'number' && isFinite(u.attemptsUsed) && u.attemptsUsed > 0) ? Math.floor(u.attemptsUsed) : 0;
  var hist = 0;
  var d = DB && DB.data ? DB.data[u.id] : null;
  if (d && Array.isArray(d.history)) hist = d.history.length;
  return Math.max(stored, hist);
}
function studentFreeRemaining(u) {
  if (!u || u.role !== 'student') return Infinity;
  if (vipDaysLeft(u) > 0) return Infinity;
  return Math.max(0, FREE_ATTEMPT_LIMIT - studentAttemptsUsed(u));
}
function studentLimitReached(u) {
  return !!u && u.role === 'student' && vipDaysLeft(u) <= 0 && studentAttemptsUsed(u) >= FREE_ATTEMPT_LIMIT;
}
function ensureAttemptAllowed() {
  if (ROLE !== 'student' || !ACTIVE) return true;
  if (!studentLimitReached(ACTIVE)) return true;
  toast('Bepul urinishlar limiti tugadi (2 ta). Davom etish uchun ustozdan VIP kunlarini so‘rang.');
  if ((location.hash || '') !== '#/vip') location.hash = '#/vip';
  return false;
}
function attemptLimitBannerHtml(u) {
  if (!u || u.role !== 'student') return '';
  var days = vipDaysLeft(u);
  if (days > 0) {
    return '<div class="limit-banner vip">' +
      '<div class="lb-text"><b>' + ic('crown') + ' VIP faol</b><span>Urinishlar cheklanmagan · yana ' + days + ' kun amal qiladi</span></div>' +
      '<a class="btn btn-sm" href="#/vip">VIP ma’lumoti</a>' +
    '</div>';
  }
  var used = studentAttemptsUsed(u), left = Math.max(0, FREE_ATTEMPT_LIMIT - used);
  if (left > 0) {
    return '<div class="limit-banner">' +
      '<div class="lb-text"><b>' + ic('sparkles') + ' Bepul urinishlar: ' + left + ' ta qoldi</b><span>' + used + ' / ' + FREE_ATTEMPT_LIMIT + ' urinish ishlatildi. Keyingi urinishlar uchun ustoz VIP kunlarini belgilaydi.</span></div>' +
      '<a class="btn btn-sm" href="#/vip">Batafsil</a>' +
    '</div>';
  }
  return '<div class="limit-banner out">' +
    '<div class="lb-text"><b>' + ic('alert') + ' Bepul urinishlar limiti tugadi</b><span>' + used + ' / ' + FREE_ATTEMPT_LIMIT + ' urinish ishlatildi. Davom etish uchun ustozdan VIP kunlarini so‘rang.</span></div>' +
    '<a class="btn btn-primary btn-sm" href="#/vip">VIP haqida</a>' +
  '</div>';
}
function avatarLetter(u) {
  return String((u && u.name) || '?').trim().charAt(0).toUpperCase() || '?';
}
function roleHomeHash() {
  return ROLE === 'teacher' ? '#/t' : '#/';
}
function closeProfileMenu() {
  var pm = document.getElementById('profile-menu');
  if (pm && !pm.hasAttribute('hidden')) pm.setAttribute('hidden', '');
  var tr = document.querySelectorAll('.profile-trigger');
  for (var i = 0; i < tr.length; i++) tr[i].setAttribute('aria-expanded', 'false');
  var pw = document.querySelector('.profile-wrap.open');
  if (pw) pw.classList.remove('open');
}
/* Profil menyusini ekran o‘lchami va masshtabiga moslab joylashtirish */
function positionProfileMenu() {
  var menu = document.getElementById('profile-menu');
  if (!menu || menu.hasAttribute('hidden')) return;
  var trigger = document.querySelector('.profile-trigger');
  if (!trigger) return;
  var vw = document.documentElement.clientWidth || window.innerWidth || 320;
  var vh = window.innerHeight || document.documentElement.clientHeight || 480;
  var tr = trigger.getBoundingClientRect();
  var w = Math.min(300, Math.max(0, vw - 24));
  var left = Math.max(8, Math.min(tr.right - w, vw - w - 8));
  menu.style.position = 'fixed';
  menu.style.right = 'auto';
  menu.style.width = Math.round(w) + 'px';
  menu.style.left = '0px';
  menu.style.top = '0px';
  menu.style.maxHeight = 'none';
  var naturalH = menu.scrollHeight;
  var top = tr.bottom + 10;
  if (top + naturalH > vh - 8) {
    var above = tr.top - 10 - naturalH;
    top = above >= 8 ? above : Math.max(8, vh - naturalH - 8);
  }
  var maxH = Math.max(80, vh - top - 8);
  menu.style.left = Math.round(left) + 'px';
  menu.style.top = Math.round(top) + 'px';
  menu.style.maxHeight = Math.round(maxH) + 'px';
  menu.style.overflowY = 'auto';
}
function profileMenuHtml(u, roleLabel) {
  var vip = vipDaysLeft(u) > 0;
  var phone = String((u && u.phone) || '').replace(/[^\d+]/g, '');
  var handle = phone || (u && u.login) || '';
  var ls = LANG === 'cyr' ? 'cyr' : 'lat';
  return '<div class="pf-card">' +
      '<span class="pf-avatar">' + esc(avatarLetter(u)) +
        (vip ? '<b class="pf-crown">' + ic('crown') + '</b>' : '') +
        '<i class="pf-online"></i></span>' +
      '<div class="pf-info">' +
        '<b>' + esc(u && u.name ? u.name : '') + '</b>' +
        '<small>' + (handle ? (phone ? esc(u && u.phone) : '@' + esc(handle)) : esc(roleLabel)) + '</small>' +
        '<span class="pf-vip-line' + (vip ? ' on' : '') + '">' + ic('sparkles') + (vip ? 'VIP: Faol' : 'VIP: Faol emas') + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="pf-sep"></div>' +
    '<a class="pf-item" href="#/vip" data-action="profile-close"><span class="pf-ico gold">' + ic('crown') + '</span><span>VIP obuna</span></a>' +
    '<a class="pf-item" href="#/profile" data-action="profile-close"><span class="pf-ico">' + ic('settings') + '</span><span>Profil sozlamalari</span></a>' +
    '<a class="pf-item" href="#/support" data-action="profile-close"><span class="pf-ico cyan">' + ic('headset') + '</span><span>Qo‘llab-quvvatlash</span><span class="pf-ext">' + ic('external') + '</span></a>' +
    '<button type="button" class="pf-item pf-danger" data-action="profile-logout"><span class="pf-ico red">' + ic('logout') + '</span><span>Chiqish</span></button>' +
    '<div class="pf-sep"></div>' +
    '<div class="pf-lang-label">TILNI TANLANG</div>' +
    '<div class="pf-langs">' +
      '<button type="button" class="pf-lang' + (ls === 'lat' ? ' on' : '') + '" data-action="menu-lang" data-lang="lat" title="O‘zbekcha (lotin)"><span data-raw>UZ</span></button>' +
      '<button type="button" class="pf-lang' + (ls === 'cyr' ? ' on' : '') + '" data-action="menu-lang" data-lang="cyr" title="Ўзбекча (кирилл)"><span data-raw>ЎЗ</span></button>' +
      '<button type="button" class="pf-lang" data-action="menu-lang" data-lang="ru" title="Русский"><span data-raw>RU</span></button>' +
      '<button type="button" class="pf-lang" data-action="menu-lang" data-lang="qq" title="Qaraqalpaqsha"><span data-raw>QQ</span></button>' +
    '</div>';
}
function renderNav() {
  var nav = document.getElementById('topnav'), ub = document.getElementById('userbox');
  var sideNav = document.getElementById('sidenav');
  if (!nav || !ub) return;
  if (!ROLE) { setHtml(nav, ''); setHtml(ub, ''); if (sideNav) setHtml(sideNav, ''); return; }
  var links = '', sideLinks = '';
  if (ROLE === 'student') {
    links = '<a href="#/" data-nav="home">Bosh</a>' +
      '<a href="#/s/topics3" data-nav="topics">Mavzular</a>' +
      '<a href="#/s/test10" data-nav="tests">Shablonlar</a>' +
      '<a href="#/exam" data-nav="exam">Imtihon</a>' +
      '<a href="#/search" data-nav="search">Qidiruv</a>' +
      '<a href="#/history" data-nav="history">Tarix</a>';
    sideLinks = '<div class="nav-label">Talaba</div>' +
      '<a href="#/" data-nav="home" class="on"><span class="icon">' + ic('home') + '</span>Bosh sahifa</a>' +
      '<a href="#/s/topics3" data-nav="topics"><span class="icon">' + ic('layers') + '</span>Mavzular</a>' +
      '<a href="#/s/test10" data-nav="tests"><span class="icon">' + ic('clipboard') + '</span>Shablonlar</a>' +
      '<a href="#/exam" data-nav="exam"><span class="icon">' + ic('timer') + '</span>Imtihon</a>' +
      '<a href="#/search" data-nav="search"><span class="icon">' + ic('search') + '</span>Qidiruv</a>' +
      '<a href="#/history" data-nav="history"><span class="icon">' + ic('history') + '</span>Tarix</a>';
  } else if (ROLE === 'teacher') {
    links = '<a href="#/t" data-nav="t-home">Nazorat</a>' +
      '<a href="#/t/topics" data-nav="t-topics">Mavzular</a>' +
      '<a href="#/t/results" data-nav="t-results">Natijalar</a>' +
      '<a href="#/t/users" data-nav="t-users">Foydalanuvchilar</a>';
    sideLinks = '<div class="nav-label">Ustoz</div>' +
      '<a href="#/t" data-nav="t-home" class="on"><span class="icon">' + ic('home') + '</span>Nazorat</a>' +
      '<a href="#/t/topics" data-nav="t-topics"><span class="icon">' + ic('layers') + '</span>Mavzular</a>' +
      '<a href="#/t/results" data-nav="t-results"><span class="icon">' + ic('clipboard') + '</span>Natijalar</a>' +
      '<a href="#/t/users" data-nav="t-users"><span class="icon">' + ic('users') + '</span>Foydalanuvchilar</a>';
  }
  setHtml(nav, links);
  if (sideNav) setHtml(sideNav, sideLinks);
  var label = ROLE === 'teacher' ? 'Ustoz' : 'Talaba';
  var me = ACTIVE || { name: '', role: ROLE, login: '' };
  var meVip = vipDaysLeft(me) > 0;
  var mePay = tuPayStatus(me);
  var payWarnHtml = '';
  if (ROLE === 'student' && mePay !== 'paid') {
    var payLabel = tuPayText(me);
    payWarnHtml = '<span class="pay-warn ' + mePay + '" role="status" aria-label="To‘lov: ' + esc(payLabel) + '" title="To‘lov: ' + esc(payLabel) + '"><span class="pay-txt-full">' + esc(payLabel) + '</span><span class="pay-txt-short">' + esc(tuPayShortText(me)) + '</span></span>';
  }
  var fsOn = !!(window.AvtoZiyo && window.AvtoZiyo.fullscreenMode);
  var fsLabel = fsOn ? 'To‘liq ekrandan chiqish' : 'To‘liq ekran';
  setHtml(ub,
    payWarnHtml +
    '<div class="profile-wrap">' +
      '<button type="button" class="profile-trigger" data-action="profile-menu" aria-haspopup="true" aria-expanded="false" aria-controls="profile-menu" title="Profil menyusi">' +
        '<span class="profile-avatar">' + esc(avatarLetter(me)) + '</span>' +
        (meVip ? '<span class="pf-badge vip">' + ic('crown') + '<span data-raw>VIP</span></span>' : '') +
        '<span class="profile-name">' + esc(me.name || '') + '</span>' +
        '<span class="profile-caret">' + ic('chevron') + '</span>' +
      '</button>' +
      '<div class="profile-menu" id="profile-menu" role="menu" aria-label="Profil menyusi" hidden>' + profileMenuHtml(me, label) + '</div>' +
    '</div>' +
    '<span class="topbar-tools">' +
      '<button type="button" class="op-icon-btn" data-action="fullscreen" aria-label="' + fsLabel + '" title="' + fsLabel + '" aria-pressed="' + (fsOn ? 'true' : 'false') + '">' + ic(fsOn ? 'fullscreenExit' : 'fullscreen') + '</button>' +
      '<button type="button" class="op-icon-btn op-set-toggle" data-action="test-settings" aria-label="Sozlamalar" title="Sozlamalar" aria-expanded="false" aria-controls="op-settings">' + ic('settings') + '</button>' +
    '</span>');
  ensureSettingsPanel(true);
}
function renderRoleSelect() {
  if (roleStep === 'register') {
    setHtml(app, renderStudentAuth());
    var regFocus = document.getElementById('reg-phone');
    if (regFocus) regFocus.focus();
    return;
  }
  var h = '<section class="role-hero">' +
    '<h1>AvtoZiyo <span>kirish</span></h1>' +
    '<p>Telefon raqamingiz va parolingiz bilan kiring: talabalar test yechadi, ustozlar natijalarni kuzatadi.</p>' +
    '</section>';
  loginMode = 'phone';
  h += renderStudentAuth();
  setHtml(app, h);
  var focusEl = document.getElementById('student-login');
  if (focusEl) focusEl.focus();
}

function renderStudentAuth() {
  if (roleStep === 'register') {
    return '<div class="auth-box reg-card">' +
      '<div class="reg-brand"><span class="reg-brand-logo">' + ic('car') + '</span><span class="reg-brand-name">AvtoImtihon</span></div>' +
      '<h2>Ro‘yxatdan o‘tish</h2>' +
      '<p class="auth-sub">Testlarni yechish uchun hisob yarating</p>' +
      '<div class="reg-field"><label for="reg-phone">Telefon raqam</label>' +
        '<div class="reg-control"><span class="reg-phone-prefix">+998</span><input id="reg-phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="90 123 45 67" aria-describedby="reg-phone-hint"></div>' +
        '<p class="reg-hint" id="reg-phone-hint">O‘zbekiston mobil raqami. Ro‘yxatdan o‘tishdan keyin shu raqam <b>tizimga kirish uchun</b> ishlatiladi.</p>' +
      '</div>' +
      '<div class="reg-field"><label for="reg-name">F.I.O.</label>' +
        '<div class="reg-control has-ico">' + ic('user', 'reg-ico') + '<input id="reg-name" type="text" placeholder="Ismingiz, familiyangiz" autocomplete="name"></div>' +
      '</div>' +
      '<div class="reg-field"><label for="reg-address">Manzil</label>' +
        '<div class="reg-control has-ico">' + ic('pin', 'reg-ico') + '<input id="reg-address" type="text" maxlength="200" placeholder="Viloyat, tuman, ko‘cha" autocomplete="street-address"></div>' +
        '<p class="reg-hint">Yashash manzilingiz (viloyat, tuman yoki shahar).</p>' +
      '</div>' +
      '<div class="reg-field"><label for="reg-pass">Parol</label>' +
        '<div class="reg-control has-ico">' + ic('lock', 'reg-ico') + '<input id="reg-pass" type="password" placeholder="Kamida 6 ta belgi" autocomplete="new-password">' +
          '<button type="button" class="pass-toggle" data-action="toggle-pass" data-target="reg-pass" aria-label="Parolni ko‘rsatish" aria-pressed="false">' + ic('eye') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="reg-field"><label for="reg-pass2">Parol (takror)</label>' +
        '<div class="reg-control has-ico">' + ic('lock', 'reg-ico') + '<input id="reg-pass2" type="password" placeholder="Parolni qayta kiriting" autocomplete="new-password">' +
          '<button type="button" class="pass-toggle" data-action="toggle-pass" data-target="reg-pass2" aria-label="Parolni ko‘rsatish" aria-pressed="false">' + ic('eye') + '</button>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-primary reg-submit" data-action="student-register">Ro‘yxatdan o‘tish</button>' +
      '<p class="auth-switch">Profilingiz bormi? <a href="#" data-action="student-login-switch">Kirish</a></p>' +
    '</div>';
  }
  return '<div class="auth-box panel login-card">' +
    '<h2>Kirish</h2>' +
    '<p class="auth-sub">Telefon raqamingiz yoki loginingiz va parolni kiriting</p>' +
    '<div class="reg-field"><div class="reg-label-row"><label for="student-login" id="student-login-label">Telefon raqam</label>' +
      '<button type="button" class="login-mode-btn" id="login-mode-btn" data-action="login-mode-toggle">Login bilan kirish</button></div>' +
      '<div class="reg-control"><span class="reg-phone-prefix" id="student-login-prefix">+998</span><input id="student-login" type="tel" inputmode="numeric" autocomplete="username" placeholder="90 123 45 67"></div>' +
    '</div>' +
    '<div class="reg-field"><label for="student-pass">Parol</label>' +
      '<div class="reg-control has-ico">' + ic('lock', 'reg-ico') + '<input id="student-pass" type="password" placeholder="Parolingiz" autocomplete="current-password">' +
        '<button type="button" class="pass-toggle" data-action="toggle-pass" data-target="student-pass" aria-label="Parolni ko‘rsatish" aria-pressed="false">' + ic('eye') + '</button>' +
      '</div>' +
    '</div>' +
    '<button type="button" class="btn btn-primary reg-submit" data-action="student-login">Kirish</button>' +
    '<p class="auth-switch">Profilingiz yo‘qmi? <a href="#" data-action="student-register-switch">Ro‘yxatdan o‘tish</a></p>' +
  '</div>';
}

function digitsUzPhone(v) {
  var d = String(v == null ? '' : v).replace(/\D/g, '');
  if (d.length >= 12 && d.slice(0, 3) === '998') d = d.slice(3);
  else if (d.length === 10 && d.charAt(0) === '8') d = d.slice(1);
  return d.slice(0, 9);
}
function formatUzPhone(v) {
  var d = digitsUzPhone(v);
  if (d.length <= 2) return d;
  if (d.length <= 5) return d.slice(0, 2) + ' ' + d.slice(2);
  if (d.length <= 7) return d.slice(0, 2) + ' ' + d.slice(2, 5) + ' ' + d.slice(5);
  return d.slice(0, 2) + ' ' + d.slice(2, 5) + ' ' + d.slice(5, 7) + ' ' + d.slice(7);
}
function uzPhoneE164(v) {
  var d = digitsUzPhone(v);
  return d.length === 9 ? '+998' + d : '';
}
function phoneMatchKey(v) {
  var raw = String(v == null ? '' : v).trim();
  if (!raw) return '';
  var d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 12 && d.slice(0, 3) === '998') return '+' + d;
  if (d.length === 10 && d.charAt(0) === '8') return '+998' + d.slice(1);
  if (d.length === 9 && raw.length <= 12) return '+998' + d;
  return '';
}

function applyLoginMode() {
  var input = document.getElementById('student-login');
  if (!input) return;
  var prefix = document.getElementById('student-login-prefix');
  var label = document.getElementById('student-login-label');
  var btn = document.getElementById('login-mode-btn');
  var isLogin = loginMode === 'login';
  input.value = '';
  if (isLogin) {
    input.type = 'text';
    input.setAttribute('inputmode', 'text');
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('spellcheck', 'false');
    input.placeholder = 'Login (masalan: ustoz)';
    if (prefix) prefix.style.display = 'none';
    if (label) label.textContent = 'Login';
    if (btn) btn.textContent = 'Telefon bilan kirish';
  } else {
    input.type = 'tel';
    input.setAttribute('inputmode', 'numeric');
    input.setAttribute('autocapitalize', 'off');
    input.placeholder = '90 123 45 67';
    if (prefix) prefix.style.display = '';
    if (label) label.textContent = 'Telefon raqam';
    if (btn) btn.textContent = 'Login bilan kirish';
  }
  input.focus();
}

function tryStudentLogin() {
  var loginEl = document.getElementById('student-login');
  var passEl = document.getElementById('student-pass');
  if (!loginEl || !passEl) return;
  var login = loginEl.value.trim();
  var pass = passEl.value;
  if (!login || !pass) { toast('Telefon raqam va parolni kiriting'); return; }
  if (ONLINE) {
    if (online.authBusy) return;
    online.authBusy = true;
    var loginBtn = document.querySelector('[data-action="student-login"]');
    if (loginBtn) { loginBtn.disabled = true; loginBtn.classList.add('is-loading'); }
    window.AvtoZiyoOnline.call('api_login', { p_login: login, p_password: pass, p_content_since: online.contentAt }).then(function (res) {
      online.authBusy = false;
      if (loginBtn) { loginBtn.disabled = false; loginBtn.classList.remove('is-loading'); }
      if (res && res.ok) {
        onlineHandleAuthResult(res, false);
        return;
      }
      if (res && res.code === 'BLOCKED') toast(onlineErrMsg('BLOCKED'));
      else toast(onlineErrMsg(res && res.code, 'Kirishda xatolik'));
      passEl.value = ''; passEl.focus();
    }, function (err) {
      online.authBusy = false;
      if (loginBtn) { loginBtn.disabled = false; loginBtn.classList.remove('is-loading'); }
      toast(onlineErrorText(err, 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.'));
    });
    return;
  }
  var phoneKey = /^[\d\s()+\-]+$/.test(login) ? phoneMatchKey(login) : '';
  var legacyLogin = phoneKey ? '' : login;
  var user = DB.users.find(function (u) {
    if (u.role !== 'student' && u.role !== 'teacher') return false;
    var loginMatch = phoneKey
      ? (phoneMatchKey(u.login) === phoneKey || phoneMatchKey(u.phone) === phoneKey)
      : u.login === legacyLogin;
    return loginMatch && PASS.check(u, pass);
  });
  if (!user) {
    toast('Telefon raqam yoki parol noto‘g‘ri');
    passEl.value = ''; passEl.focus();
    return;
  }
  if (user.blocked) {
    toast('Hisobingiz bloklangan. Administrator bilan bog‘laning.');
    passEl.value = ''; passEl.focus();
    return;
  }
  if (user.role === 'teacher') enterTeacher(user.id);
  else enterStudent(user.id);
}

function tryStudentRegister() {
  var phoneEl = document.getElementById('reg-phone');
  var nameEl = document.getElementById('reg-name');
  var addressEl = document.getElementById('reg-address');
  var passEl = document.getElementById('reg-pass');
  var pass2El = document.getElementById('reg-pass2');
  if (!phoneEl || !nameEl || !passEl || !pass2El) return;
  var phone = uzPhoneE164(phoneEl.value);
  var name = nameEl.value.trim();
  var address = addressEl ? addressEl.value.trim().slice(0, 200) : '';
  var pass = passEl.value;
  var pass2 = pass2El.value;
  if (!phone) { toast('Telefon raqamni to‘liq kiriting: +998 dan keyin 9 ta raqam'); phoneEl.focus(); return; }
  if (!name) { toast('F.I.O.ni kiriting'); nameEl.focus(); return; }
  if (pass.length < 6) { toast('Parol kamida 6 belgi bo‘lishi kerak'); passEl.focus(); return; }
  if (pass !== pass2) { toast('Parollar mos kelmaydi'); pass2El.focus(); return; }
  if (ONLINE) {
    if (online.authBusy) return;
    online.authBusy = true;
    var regBtn = document.querySelector('[data-action="student-register"]');
    if (regBtn) { regBtn.disabled = true; regBtn.classList.add('is-loading'); }
    onlineCallWithAddress('api_register', { p_name: name, p_phone: phone, p_password: pass, p_address: address, p_content_since: online.contentAt }).then(function (res) {
      online.authBusy = false;
      if (regBtn) { regBtn.disabled = false; regBtn.classList.remove('is-loading'); }
      if (res && res.ok) {
        if (online.addressUnsupported && res.me && !res.me.address) res.me.address = address;
        onlineHandleAuthResult(res, true);
        return;
      }
      if (res && res.code === 'PHONE_TAKEN') { toast(onlineErrMsg('PHONE_TAKEN')); phoneEl.focus(); return; }
      if (res && res.code === 'BAD_PHONE') { toast(onlineErrMsg('BAD_PHONE')); phoneEl.focus(); return; }
      if (res && res.code === 'BAD_ADDRESS') { toast(onlineErrMsg('BAD_ADDRESS')); if (addressEl) addressEl.focus(); return; }
      toast(onlineErrMsg(res && res.code, 'Ro‘yxatdan o‘tishda xatolik'));
    }, function (err) {
      online.authBusy = false;
      if (regBtn) { regBtn.disabled = false; regBtn.classList.remove('is-loading'); }
      toast(onlineErrorText(err, 'Server bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.'));
    });
    return;
  }
  if (DB.users.some(function (u) { return phoneMatchKey(u.login) === phone || phoneMatchKey(u.phone) === phone; })) {
    toast('Bu telefon raqam allaqachon ro‘yxatdan o‘tgan'); phoneEl.focus(); return;
  }
  var id = 'stu_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  var newUser = { id: id, name: name, role: 'student', group: '', login: phone, password: PASS.hash(pass), phone: phone, address: address, paymentStatus: 'unpaid', paymentLeft: 0, created: Date.now(), vipUntil: 0, blocked: false, lastSeen: Date.now(), attemptsUsed: 0 };
  DB.users.push(newUser);
  DB.data[id] = emptyStore();
  saveDB();
  toast('Profil yaratildi');
  enterStudent(id);
}

/* Kirish sessiyasi: sahifa yangilanganda yoki brauzer orqaga/oldinga o‘tganda hisobdan chiqib ketmaslik uchun */
var AUTH_KEY = 'avtoziyo_auth_session_v1';
function saveAuth() {
  if (ONLINE) {
    if (ROLE && online.token) onlineSaveSession(ROLE, ACTIVE ? ACTIVE.id : '');
    else onlineClearSession();
    return;
  }
  try {
    if (!ROLE) {
      localStorage.removeItem(AUTH_KEY); sessionStorage.removeItem(AUTH_KEY);
      return;
    }
    var raw = JSON.stringify({ role: ROLE, id: ACTIVE ? ACTIVE.id : '' });
    localStorage.setItem(AUTH_KEY, raw);
    sessionStorage.setItem(AUTH_KEY, raw);
  } catch (e) {}
}
function restoreAuth() {
  if (ONLINE) return false;
  try {
    var raw = null;
    try { raw = localStorage.getItem(AUTH_KEY); } catch (e) {}
    if (!raw) {
      try {
        raw = sessionStorage.getItem(AUTH_KEY);
        if (raw) localStorage.setItem(AUTH_KEY, raw);
      } catch (e) {}
    }
    if (!raw) return false;
    var a = JSON.parse(raw);
    if (!a || (a.role !== 'student' && a.role !== 'teacher')) return false;
    var u = userById(a.id);
    if (!u || u.role !== a.role || u.blocked) return false;
    ROLE = a.role; ACTIVE = u;
    store = u.role === 'student' ? getStudentData(u.id) : emptyStore();
    return true;
  } catch (e) { return false; }
}
function goRoleHome(hash) {
  if (location.hash === hash) { route(); } else { location.hash = hash; }
}
function enterStudent(id) {
  var u = userById(id);
  if (!u || u.role !== 'student') return;
  ROLE = 'student'; ACTIVE = u; store = getStudentData(u.id);
  u.lastSeen = Date.now(); saveDB();
  session = null; lastResult = null; roleStep = 'home';
  saveAuth();
  renderNav(); goRoleHome('#/');
}
function enterTeacher(id) {
  var u = userById(id);
  if (!u || u.role !== 'teacher') return;
  ROLE = 'teacher'; ACTIVE = u; store = emptyStore();
  u.lastSeen = Date.now(); saveDB();
  session = null; lastResult = null; roleStep = 'home';
  saveAuth();
  renderNav(); goRoleHome('#/t');
}
function logout() {
  if (tuModal) closeTuModal();
  if (ONLINE) {
    if (online.token) {
      var oldToken = online.token;
      var endChain = Promise.resolve();
      if (ROLE === 'teacher' && online.contentDirty) {
        endChain = window.AvtoZiyoOnline.call('api_staff_save_content', { p_token: oldToken, p_data: contentFromDb() }).catch(function () {});
      } else if (ROLE === 'student' && online.storeDirty && ACTIVE) {
        endChain = window.AvtoZiyoOnline.call('api_save_student_data', { p_token: oldToken, p_store: JSON.parse(JSON.stringify(store)) }).catch(function () {});
      }
      endChain.then(function () {
        return window.AvtoZiyoOnline.call('api_logout', { p_token: oldToken });
      }).catch(function () {});
    }
    clearTimeout(online.contentTimer); clearTimeout(online.storeTimer);
    online.token = ''; online.me = null;
    online.contentDirty = false; online.storeDirty = false;
    online.contentInFlight = false; online.storeInFlight = false;
    online.pendingContent = null; online.contentReady = false;
    online.dataAt = null;
    online.usersSince = null; online.dataSince = null;
    onlineClearSession();
  }
  ROLE = null; ACTIVE = null; store = emptyStore();
  session = null; lastResult = null; roleStep = 'home';
  saveAuth();
  if (ONLINE) { onlineApplyPendingContent(); }
  renderNav();
  if (location.hash === '#/') { route(); } else { location.hash = '#/'; }
}

/* ---------- Home ---------- */
function sectionStats(s) {
  var totalQ = 0, done = 0, seen = {};
  s.items.forEach(function (it) {
    it.qs.forEach(function (qid) { if (!seen[qid]) { seen[qid] = 1; totalQ++; } });
    if (store.progress[it.id]) done++;
  });
  return { totalQ: totalQ, done: done, pct: pct(done, s.items.length) };
}
function sectionIcon(s) {
  return s.group === 'tests' ? 'clipboard' : 'layers';
}
function studentNoticesHtml() {
  var list = normalizeNotices(store && store.notices);
  if (!list.length) return '';
  return '<div class="notice-list">' + list.map(function (n) {
    return '<div class="notice-card" role="status">' +
      '<span class="notice-ico">' + ic('bell') + '</span>' +
      '<div class="notice-txt"><div class="notice-meta"><b>' + esc(n.from || 'Ustoz') + '</b><span>' + esc(n.at ? fmtDate(n.at) : '') + '</span></div>' +
        '<p>' + esc(n.text) + '</p></div>' +
      '<button type="button" class="notice-x" data-action="notice-dismiss" data-id="' + esc(n.id) + '" title="O‘qildi" aria-label="Xabarni yopish">' + ic('x') + '</button>' +
    '</div>';
  }).join('') + '</div>';
}
function dismissStudentNotice(id) {
  if (!id || ROLE !== 'student') return;
  var before = normalizeNotices(store.notices);
  var after = before.filter(function (n) { return String(n.id) !== String(id); });
  if (after.length === before.length) return;
  store.notices = after;
  saveStore();
  var card = document.querySelector('.notice-card [data-id="' + String(id).replace(/[^a-zA-Z0-9_-]/g, '') + '"]');
  var box = card ? card.closest('.notice-card') : null;
  if (box) {
    var wrap = box.parentNode;
    box.remove();
    if (wrap && !wrap.querySelector('.notice-card')) wrap.remove();
  }
}
function renderHome() {
  var wc = wrongCount();
  var totalQ = DATA.meta && DATA.meta.total ? DATA.meta.total : ALL_IDS.length;
  var h = studentNoticesHtml() + attemptLimitBannerHtml(ACTIVE);
  h += '<div class="sec-title"><h2>Bo‘limlar</h2></div><div class="cards">';
  SECTIONS.forEach(function (s) {
    var st = sectionStats(s);
    var unit = s.unit || (s.group === 'tests' ? 'shablon' : 'mavzu');
    h += '<a class="card" href="#/s/' + esc(s.id) + '">' +
      '<span class="card-ico">' + ic(sectionIcon(s)) + '</span>' +
      '<h3>' + esc(s.title) + '</h3>' +
      '<p>' + esc(s.desc || '') + '</p>' +
      '<div class="card-foot"><span>' + s.items.length + ' ta ' + unit + ' · ' + st.totalQ + ' savol</span><span class="arrow">Kirish →</span></div>' +
      '<div class="pbar"><i style="width:' + st.pct + '%"></i></div>' +
      '<div class="card-foot" style="padding-top:0"><span>' + st.done + '/' + s.items.length + ' yakunlangan</span><span>' + st.pct + '%</span></div>' +
    '</a>';
  });
  h += '<button type="button" class="card" data-action="start-exam">' +
      '<span class="card-ico">' + ic('timer') + '</span>' +
      '<h3>Imtihon</h3>' +
      '<p>8 ta bo‘lim: har biridan 20 ta tasodifiy savol · 25 daqiqa · 3 ta noto‘g‘ri javobda imtihon to‘xtatiladi. 2 xil rejim.</p>' +
      '<div class="card-foot"><span>20 savol · 25 daqiqa</span><span class="arrow">Boshlash →</span></div>' +
      '<div class="pbar"><i style="width:' + (store.examBest != null ? store.examBest : 0) + '%"></i></div>' +
      '<div class="card-foot" style="padding-top:0"><span>' + (store.examBest != null ? 'Eng yaxshi natija: ' + store.examBest + '%' : 'Hali topshirilmagan') + '</span><span>' + (store.examBest != null ? store.examBest + '%' : '') + '</span></div>' +
    '</button>';
  h += '</div>';

  if (wc > 0) {
    h += '<div class="banner">' +
      '<div><h3>' + ic('alert') + ' Xatolar ustida ishlash</h3><p>Siz xato qilgan ' + wc + ' ta savol yig‘ilgan. Ularni takroran yechib, mustahkamlang.</p></div>' +
      '<button type="button" class="btn btn-primary" data-action="start-wrong">Boshlash →</button>' +
    '</div>';
  }

  h += '<div class="quick-row">' +
    '<a class="card" href="#/search"><span class="card-ico">' + ic('search') + '</span><h3>Savollar qidiruvi</h3><p>' + totalQ + ' savol ichidan matn bo‘yicha qidiring va to‘g‘ri javobni ko‘ring.</p></a>' +
    '<a class="card" href="#/history"><span class="card-ico">' + ic('history') + '</span><h3>Natijalar tarixi</h3><p>' + (store.history.length ? 'Oxirgi ' + store.history.length + ' ta urinish saqlangan.' : 'Urinishlaringiz shu yerda saqlanadi.') + '</p></a>' +
  '</div>';

  setHtml(app, h);
}

/* ---------- Profil: sozlamalar, VIP, qo‘llab-quvvatlash ---------- */
function renderProfileSettings() {
  var u = ACTIVE || {};
  var isStudent = u.role === 'student';
  var h = '<a class="back-link" href="' + roleHomeHash() + '">' + ic('back') + ' Bosh sahifa</a>' +
    '<div class="page-head"><div><h1>Profil sozlamalari</h1><div class="sub">Ism, aloqa va parolingizni o‘zgartiring</div></div></div>' +
    '<div class="panel pf-set-panel">' +
      '<div class="pf-field"><label for="pf-name">Ism va familiya</label>' +
        '<input id="pf-name" class="input no-ico" type="text" value="' + esc(u.name || '') + '" autocomplete="name"></div>' +
      (isStudent ? '<div class="pf-field"><label for="pf-group">Guruh</label>' +
        '<input id="pf-group" class="input no-ico" type="text" value="' + esc(u.group || '') + '" placeholder="Masalan: 1-guruh" autocomplete="off"></div>' : '') +
      '<div class="pf-field"><label for="pf-phone">Telefon</label>' +
        '<input id="pf-phone" class="input no-ico" type="text" value="' + esc(u.phone || '') + '" placeholder="+998 90 123 45 67" autocomplete="tel"></div>' +
      '<div class="pf-field"><label for="pf-address">Manzil</label>' +
        '<input id="pf-address" class="input no-ico" type="text" maxlength="200" value="' + esc(u.address || '') + '" placeholder="Viloyat, tuman, ko‘cha" autocomplete="street-address"></div>' +
      '<div class="pf-field"><label for="pf-login">Login</label>' +
        '<input id="pf-login" class="input no-ico" type="text" value="' + esc(u.login || '') + '" autocomplete="username"></div>' +
      '<div class="pf-pass-title">Parolni o‘zgartirish <small>(o‘zgartirmaslik uchun bo‘sh qoldiring)</small></div>' +
      '<div class="pf-field"><label for="pf-pass">Yangi parol</label>' +
        '<input id="pf-pass" class="input no-ico" type="password" placeholder="Kamida 4 belgi" autocomplete="new-password"></div>' +
      '<div class="pf-field"><label for="pf-pass2">Yangi parolni tasdiqlang</label>' +
        '<input id="pf-pass2" class="input no-ico" type="password" placeholder="Parolni qayta kiriting" autocomplete="new-password"></div>' +
      '<div class="pf-actions"><button type="button" class="btn btn-primary" data-action="profile-save">' + ic('check') + ' Saqlash</button></div>' +
    '</div>';
  setHtml(app, h);
}
function saveProfile() {
  if (!ACTIVE) return;
  var u = userById(ACTIVE.id);
  if (!u) { toast('Profil topilmadi'); return; }
  var nameEl = document.getElementById('pf-name'), groupEl = document.getElementById('pf-group'),
      phoneEl = document.getElementById('pf-phone'), addressEl = document.getElementById('pf-address'), loginEl = document.getElementById('pf-login'),
      passEl = document.getElementById('pf-pass'), pass2El = document.getElementById('pf-pass2');
  var name = nameEl ? nameEl.value.trim() : '';
  var group = groupEl ? groupEl.value.trim() : (u.group || '');
  var phone = phoneEl ? phoneEl.value.trim() : '';
  var address = addressEl ? addressEl.value.trim().slice(0, 200) : (u.address || '');
  var login = loginEl ? loginEl.value.trim() : (u.login || '');
  var pass = passEl ? passEl.value : '';
  var pass2 = pass2El ? pass2El.value : '';
  if (!name) { toast('Ism va familiyani kiriting'); if (nameEl) nameEl.focus(); return; }
  if (login.length < 3) { toast('Login kamida 3 belgi bo‘lishi kerak'); if (loginEl) loginEl.focus(); return; }
  if (DB.users.some(function (x) { return x.id !== u.id && (x.login || '').toLowerCase() === login.toLowerCase(); })) {
    toast('Bu login band'); if (loginEl) loginEl.focus(); return;
  }
  if (pass || pass2) {
    if (pass.length < 4) { toast('Parol kamida 4 belgi bo‘lishi kerak'); if (passEl) passEl.focus(); return; }
    if (pass !== pass2) { toast('Parollar mos kelmaydi'); if (pass2El) pass2El.focus(); return; }
    u.password = PASS.hash(pass);
  }
  if (ONLINE) {
    if (online.profileSaving) return;
    online.profileSaving = true;
    var saveBtn = document.querySelector('[data-action="profile-save"]');
    if (saveBtn) saveBtn.disabled = true;
    onlineCallWithAddress('api_update_profile', {
      p_token: online.token, p_name: name, p_phone: phone, p_login: login, p_password: pass || null,
      p_group: u.role === 'student' ? group : null, p_address: address
    }).then(function (res) {
      online.profileSaving = false;
      if (saveBtn) saveBtn.disabled = false;
      if (!res) { toast('Serverdan javob kelmadi'); return; }
      if (!res.ok) {
        if (res.code === 'AUTH' || res.code === 'FORBIDDEN') { onlineHandleBusinessFail(res); return; }
        if (res.code === 'LOGIN_TAKEN') { toast(onlineErrMsg('LOGIN_TAKEN')); if (loginEl) loginEl.focus(); return; }
        if (res.code === 'BAD_PASSWORD') { toast('Parol 4–72 belgi oralig‘ida bo‘lsin'); if (passEl) passEl.focus(); return; }
        toast(onlineErrMsg(res.code, 'Profilni saqlashda xatolik'));
        return;
      }
      if (online.addressUnsupported && res.me && !res.me.address) res.me.address = address;
      onlineApplyMe(res.me, { keepOptimistic: false });
      if (ACTIVE) ACTIVE = userById(ACTIVE.id) || ACTIVE;
      cacheDB();
      toast('Profil saqlandi');
      renderNav();
      renderProfileSettings();
    }, function (err) {
      online.profileSaving = false;
      if (saveBtn) saveBtn.disabled = false;
      toast(onlineErrorText(err, 'Profilni saqlashda xatolik'));
    });
    return;
  }
  u.name = name;
  u.phone = phone;
  u.address = address;
  if (u.role === 'student') u.group = group;
  u.login = login;
  saveDB();
  ACTIVE = u;
  toast('Profil saqlandi');
  renderNav();
  renderProfileSettings();
}
function renderVipPage() {
  var u = userById(ACTIVE && ACTIVE.id) || ACTIVE || {};
  var days = vipDaysLeft(u);
  var limitP = '';
  if (u.role === 'student') {
    if (days > 0) limitP = '<p><b>Urinishlar:</b> VIP faol — cheklov yo‘q.</p>';
    else {
      var used = studentAttemptsUsed(u), left = Math.max(0, FREE_ATTEMPT_LIMIT - used);
      limitP = '<p><b>Bepul urinishlar:</b> ' + used + ' / ' + FREE_ATTEMPT_LIMIT + ' ishlatildi' +
        (left > 0 ? ' — yana <b>' + left + ' ta</b> qoldi.' : ' — <b>limit tugadi</b>.') + '</p>';
    }
  }
  var h = '<a class="back-link" href="' + roleHomeHash() + '">' + ic('back') + ' Bosh sahifa</a>' +
    '<div class="page-head"><div><h1>VIP obuna</h1><div class="sub">VIP holati va amal qilish muddati</div></div></div>' +
    '<div class="panel vip-card' + (days ? ' on' : '') + '">' +
      '<span class="vip-crown">' + ic('crown') + '</span>' +
      '<h2>' + (days ? 'VIP: Faol' : 'VIP faol emas') + '</h2>' +
      (days
        ? '<p>Obuna yana <b>' + days + ' kun</b> amal qiladi. Tugash sanasi: <b>' + fmtDate(u.vipUntil) + '</b>.</p>'
        : '<p>VIP obuna ustoz tomonidan beriladi. Hisobingiz uchun ustozga murojaat qiling.</p>') +
      limitP +
      '<p class="muted">VIP muddati ustoz paneli → Foydalanuvchilar bo‘limida boshqariladi.</p>' +
    '</div>';
  setHtml(app, h);
}
function renderSupportPage() {
  var h = '<a class="back-link" href="' + roleHomeHash() + '">' + ic('back') + ' Bosh sahifa</a>' +
    '<div class="page-head"><div><h1>Qo‘llab-quvvatlash</h1><div class="sub">Savol, taklif yoki muammo bo‘lsa, biz bilan bog‘laning</div></div></div>' +
    '<div class="panel support-card">' +
      '<div class="support-row"><span class="support-ico">' + ic('headset') + '</span><div><b>Administrator orqali</b>' +
        '<p class="muted">' + (ONLINE
          ? 'Savollar, VIP yoki boshqa masalalar bo‘yicha ustozingiz yoki administratorga murojaat qiling.'
          : 'Sayt offline nusxada ishlaydi. Savollar bo‘yicha ustozingiz yoki administratorga murojaat qiling.') + '</p></div></div>' +
      '<div class="support-row"><span class="support-ico">' + ic('book') + '</span><div><b>Ko‘p beriladigan savollar</b>' +
        '<p class="muted">' + (ONLINE
          ? 'Natijalar va profilingiz serverda saqlanadi — boshqa qurilmada ham xuddi shu ma’lumotlar ko‘rinadi.'
          : 'Natijalar va profillar shu brauzer xotirasida saqlanadi. Zaxira uchun Admin panel → Sozlamalar → Eksport qilishdan foydalaning.') + '</p></div></div>' +
    '</div>';
  setHtml(app, h);
}

/* ---------- Section view ---------- */
function itemHtml(it, i) {
  var p = store.progress[it.id];
  var percent = p ? pct(p.best, p.total) : 0;
  return '<button type="button" class="item" data-action="start-item" data-tid="' + esc(it.id) + '">' +
    '<div class="item-top"><span class="item-no">' + (i + 1) + '</span><span class="item-name">' + esc(it.name) + '</span></div>' +
    '<div class="item-meta"><span>' + it.qs.length + ' ta savol</span><span class="st' + (p ? ' done' : '') + '">' + (p ? 'Natija: ' + p.best + '/' + p.total + ' · ' + percent + '%' : 'Yechilmagan') + '</span></div>' +
    (p ? '<div class="pbar"><i style="width:' + percent + '%"></i></div>' : '') +
  '</button>';
}
function renderSectionItems(sid) {
  var s = SEC[sid];
  var q = norm(filters[sid] || '').trim();
  var html = '', n = 0;
  s.items.forEach(function (it, i) {
    if (q && norm(it.name).indexOf(q) < 0) return;
    n++;
    html += itemHtml(it, i);
  });
  var box = document.getElementById('sec-items');
  if (box) setHtml(box, n ? html : '<p class="ph">Hech narsa topilmadi.</p>');
}
function sectionItemIndex(s) {
  var idx = { ids: {}, byName: {} };
  s.items.forEach(function (it) {
    idx.ids[it.id] = 1;
    var k = norm(it.name);
    if (!idx.byName[k]) idx.byName[k] = [];
    idx.byName[k].push(it.qs.length);
  });
  return idx;
}
function historyInSection(h, idx) {
  if (!h || h.mode !== 'practice') return false;
  if (h.tid) return !!idx.ids[h.tid];
  /* Eski yozuvlarda tid yo‘q — nom va savollar soni bo‘yicha moslashtiramiz */
  var lens = idx.byName[norm(h.title || '')];
  if (!lens) return false;
  return !lens.length || lens.indexOf(h.total) >= 0;
}
function sectionHasAttempts(s) {
  for (var i = 0; i < s.items.length; i++) { if (store.progress[s.items[i].id]) return true; }
  var idx = sectionItemIndex(s);
  for (var j = 0; j < store.history.length; j++) { if (historyInSection(store.history[j], idx)) return true; }
  return false;
}
function resetSectionAttempts(sid) {
  var s = SEC[sid];
  if (!s) return;
  if (!sectionHasAttempts(s)) { toast('Bu bo‘limda hali urinishlar yo‘q'); return; }
  if (!askConfirm('«' + s.title + '» bo‘limidagi barcha urinishlar 0 ga tushirilsinmi? Natijalar o‘chiriladi.')) return;
  var idx = sectionItemIndex(s);
  s.items.forEach(function (it) { delete store.progress[it.id]; });
  store.history = store.history.filter(function (h) { return !historyInSection(h, idx); });
  saveStore();
  renderSection(sid);
  toast('Urinishlar 0 ga tushirildi');
}
function renderSection(sid) {
  var s = SEC[sid];
  curSection = sid;
  if (filters[sid] === undefined) filters[sid] = '';
  var groupSecs = SECTIONS.filter(function (x) { return x.group === s.group; });
  var h = '<div class="sec-bar"><div class="tabs">' + groupSecs.map(function (x) {
      return '<a href="#/s/' + esc(x.id) + '" class="' + (x.id === sid ? 'on' : '') + '">' + esc(x.title) + '</a>';
    }).join('') + '</div>' +
      '<button type="button" class="btn btn-danger btn-sm btn-reset-att" data-action="reset-section-attempts" data-sid="' + esc(sid) + '" title="Barcha urinishlarni 0 ga tushirish">' + ic('refresh') + ' Urinishlarni 0 qilish</button>' +
    '</div>' +
    '<div class="toolbar"><div class="searchbox">' + ic('search') +
      '<input id="sec-filter" class="input" type="search" placeholder="Nom bo‘yicha qidirish..." value="' + esc(filters[sid]) + '" autocomplete="off">' +
    '</div></div>' +
    '<div id="sec-items" class="items"></div>';
  setHtml(app, h);
  renderSectionItems(sid);
}

/* ---------- Quiz logic ---------- */
function startPractice(tid) {
  if (!ensureAttemptAllowed()) return;
  var meta = ITEM[tid];
  if (!meta) return;
  var s = SEC[meta.sec], it = meta.item;
  if (!it.qs.length) { toast('Bu bo‘limda savollar yo‘q'); return; }
  session = {
    mode: 'practice', tid: tid, title: it.name, sub: s.title,
    qids: it.qs.slice(), answers: new Array(it.qs.length).fill(null), locked: new Array(it.qs.length).fill(false),
    idx: 0, startedAt: Date.now(), deadline: null, back: '#/s/' + s.id
  };
  location.hash = '#/quiz';
}
function startWrongQuiz(qidsOverride) {
  if (!ensureAttemptAllowed()) return;
  var ids = (qidsOverride || Object.keys(store.wrong)).filter(function (q) { return !!Q[q]; });
  if (!ids.length) { toast('Hozircha xato savollar yo‘q'); return; }
  shuffle(ids);
  session = {
    mode: 'wrong', tid: null, title: 'Xatolar ustida ishlash', sub: ids.length + ' ta savol',
    qids: ids, answers: new Array(ids.length).fill(null), locked: new Array(ids.length).fill(false),
    idx: 0, startedAt: Date.now(), deadline: null, back: '#/history'
  };
  location.hash = '#/quiz';
}
/* Imtihon bo‘limlari: mavzular 7 ta nomlangan bo‘limga, qolganlari 8-bo‘limga (Boshqa mavzular) kiradi */
var EXAM_SECTION_DEFS = [
  { id: 'uncontrolled', title: 'Tartibga solinmagan chorrahalar', topics: ['541', '567'] },
  { id: 'controlled', title: 'Tartibga solingan chorrahalar', topics: ['559'] },
  { id: 'stopping', title: 'To‘xtash va to‘xtab turish', topics: ['526'] },
  { id: 'app34', title: '3-ilova va 4-ilova', topics: ['528', '564'] },
  { id: 'app2', title: '2-ilova', topics: ['531', '560'] },
  { id: 'app1a', title: '1-ilova: ogohlantiruvchi, imtiyoz, taqiqlovchi belgilar', topics: ['542', '536', '530'] },
  { id: 'app1b', title: '1-ilova: buyuruvchi, axborot, servis, qo‘shimcha axborot belgilari', topics: ['543', '539', '561', '554'] },
  { id: 'other', title: 'Boshqa mavzular', topics: null }
];
function examSectionById(sid) {
  for (var i = 0; i < EXAM_SECTION_DEFS.length; i++) {
    if (EXAM_SECTION_DEFS[i].id === sid) return EXAM_SECTION_DEFS[i];
  }
  return null;
}
function examTopicsSection() {
  if (typeof SEC !== 'undefined' && SEC && SEC.topics3 && SEC.topics3.items) return SEC.topics3;
  for (var i = 0; i < SECTIONS.length; i++) {
    if (SECTIONS[i].group === 'topics') return SECTIONS[i];
  }
  return null;
}
function examSectionPool(sid) {
  var def = examSectionById(sid);
  if (!def) return [];
  var sec = examTopicsSection();
  if (!sec || !sec.items) return [];
  var ids = [], seen = {}, match;
  if (def.id === 'other') {
    var assigned = {};
    EXAM_SECTION_DEFS.forEach(function (d) {
      if (d.topics) d.topics.forEach(function (t) { assigned[String(t)] = 1; });
    });
    match = function (it) { return !assigned[String(it.id)]; };
  } else {
    var mine = {};
    (def.topics || []).forEach(function (t) { mine[String(t)] = 1; });
    match = function (it) { return !!mine[String(it.id)]; };
  }
  sec.items.forEach(function (it) {
    if (!match(it)) return;
    (it.qs || []).forEach(function (qid) {
      qid = String(qid);
      if (!seen[qid] && Q[qid]) { seen[qid] = 1; ids.push(qid); }
    });
  });
  return ids;
}
function examSectionTopicsCount(sid) {
  var def = examSectionById(sid);
  if (!def) return 0;
  var sec = examTopicsSection();
  if (!sec || !sec.items) return 0;
  if (def.id === 'other') {
    var assigned = {};
    EXAM_SECTION_DEFS.forEach(function (d) {
      if (d.topics) d.topics.forEach(function (t) { assigned[String(t)] = 1; });
    });
    return sec.items.filter(function (it) { return !assigned[String(it.id)]; }).length;
  }
  var mine = {};
  (def.topics || []).forEach(function (t) { mine[String(t)] = 1; });
  return sec.items.filter(function (it) { return !!mine[String(it.id)]; }).length;
}
/* Imtihon: 1) bo‘lim tanlash, 2) rejim tanlash (1-bosishda / 2-bosishda tasdiqlash) */
function renderExamStart() {
  var best = store.examBest != null ? 'Eng yaxshi natija: ' + store.examBest + '%' : 'Hali topshirilmagan';
  var h = '<a class="back-link" href="#/">' + ic('back') + ' Bosh sahifa</a>' +
    '<div class="page-head"><div><h1>Imtihon</h1><div class="sub">Bo‘limni tanlang: tanlangan bo‘limdan 20 ta savol tasodifiy tanlanadi · 25 daqiqa · 3 ta noto‘g‘ri javobda imtihon to‘xtatiladi · ' + best + '</div></div></div>' +
    '<div class="sec-title"><h2>Imtihon bo‘limlari</h2></div>' +
    '<div class="cards exam-modes exam-sections">';
  EXAM_SECTION_DEFS.forEach(function (def, ix) {
    var pool = examSectionPool(def.id);
    var take = Math.min(20, pool.length);
    h += '<button type="button" class="card exam-mode-card exam-sec-card" data-action="exam-section" data-sid="' + esc(def.id) + '">' +
      '<span class="exam-sec-num">' + (ix + 1) + '</span>' +
      '<h3>' + esc(def.title) + '</h3>' +
      '<p>' + examSectionTopicsCount(def.id) + ' ta mavzu · ' + pool.length + ' ta savol</p>' +
      '<div class="card-foot"><span>' + (take ? take + ' ta tasodifiy savol · 25 daqiqa' : 'Savollar yo‘q') + '</span><span class="arrow">' + (take ? 'Kirish →' : '—') + '</span></div>' +
    '</button>';
  });
  h += '</div>';
  setHtml(app, h);
}
function renderExamMode(sid) {
  var def = examSectionById(sid);
  if (!def) { location.replace('#/exam'); return; }
  var pool = examSectionPool(def.id);
  var take = Math.min(20, pool.length);
  var best = store.examBest != null ? 'Eng yaxshi natija: ' + store.examBest + '%' : 'Hali topshirilmagan';
  var h = '<a class="back-link" href="#/exam">' + ic('back') + ' Imtihon bo‘limlari</a>' +
    '<div class="page-head"><div><h1>' + esc(def.title) + '</h1><div class="sub">' + (take ? take + ' ta tasodifiy savol · 25 daqiqa · 3 ta noto‘g‘ri javobda imtihon to‘xtatiladi' : 'Bu bo‘limda hozircha savollar yo‘q') + ' · Bo‘limda ' + pool.length + ' ta savol · ' + best + '</div></div></div>' +
    '<div class="sec-title"><h2>Imtihon rejimini tanlang</h2></div>';
  if (!take) {
    h += '<div class="banner"><div><h3>' + ic('alert') + ' Savollar topilmadi</h3><p>Bu bo‘limda hozircha savollar mavjud emas. Boshqa bo‘limni tanlab ko‘ring.</p></div><a class="btn btn-primary" href="#/exam">Bo‘limlar →</a></div>';
    setHtml(app, h);
    return;
  }
  h += '<div class="cards exam-modes">' +
      '<button type="button" class="card exam-mode-card" data-action="exam-start" data-mode="one" data-sid="' + esc(def.id) + '">' +
        '<span class="card-ico">' + ic('check') + '</span>' +
        '<h3>1-bosishda tasdiqlash</h3>' +
        '<p>Variantni bir marta bosishingiz bilan javobingiz tasdiqlanadi. To‘g‘ri yoki noto‘g‘ri ekani va to‘g‘ri javob darhol ko‘rsatiladi.</p>' +
        '<div class="card-foot"><span>Tezkor rejim</span><span class="arrow">Boshlash →</span></div>' +
      '</button>' +
      '<button type="button" class="card exam-mode-card" data-action="exam-start" data-mode="two" data-sid="' + esc(def.id) + '">' +
        '<span class="card-ico">' + ic('target') + '</span>' +
        '<h3>2-bosishda tasdiqlash</h3>' +
        '<p>Birinchi bosishda variant belgilanadi — xohlasangiz boshqasini tanlashingiz mumkin. Tasdiqlash uchun tanlangan variantni ikkinchi marta bosing, shundan keyin javob ko‘rsatiladi.</p>' +
        '<div class="card-foot"><span>Ehtiyotkor rejim</span><span class="arrow">Boshlash →</span></div>' +
      '</button>' +
    '</div>';
  setHtml(app, h);
}
function startExam(fromRoute, mode, sectionId) {
  cancelExamTimers();
  var def = sectionId ? examSectionById(sectionId) : null;
  var pool = def ? examSectionPool(def.id) : ALL_IDS.slice();
  pool = pool.filter(function (qid) { return !!Q[qid]; });
  var take = Math.min(20, pool.length);
  if (!take) { toast('Bu bo‘limda savollar yo‘q'); return; }
  if (!ensureAttemptAllowed()) return;
  var em = (mode === 'one' || mode === 'two') ? mode : (QUIZ_PREFS.examMode === 'two' ? 'two' : 'one');
  if (QUIZ_PREFS.examMode !== em) { QUIZ_PREFS.examMode = em; saveQuizPrefs(); }
  var ids = shuffle(pool.slice()).slice(0, take);
  var passNeed = Math.ceil(take * 0.9);
  session = {
    mode: 'exam', examMode: em, examSection: def ? def.id : null, examSectionTitle: def ? def.title : '', passNeed: passNeed, tid: null,
    title: def ? 'Imtihon: ' + def.title : 'Imtihon',
    sub: take + ' savol · 25 daqiqa · 3 ta noto‘g‘ri javobda imtihon to‘xtatiladi',
    qids: ids, answers: new Array(take).fill(null), locked: new Array(take).fill(false),
    idx: 0, startedAt: Date.now(), deadline: Date.now() + 25 * 60 * 1000, back: '#/'
  };
  if (location.hash === '#/quiz') { route(); }
  else if (fromRoute) { location.replace('#/quiz'); }
  else { location.hash = '#/quiz'; }
}
function timeLeft() {
  return session && session.deadline ? Math.max(0, Math.round((session.deadline - Date.now()) / 1000)) : 0;
}
function ensureTimer() {
  if (timerId) return;
  timerId = setInterval(tick, 500);
}
function tick() {
  if (!session || session.mode !== 'exam') { clearInterval(timerId); timerId = null; return; }
  var left = timeLeft();
  var el = document.getElementById('timer'), val = document.getElementById('timer-val');
  if (val) val.textContent = fmtTime(left);
  if (el) el.classList.toggle('low', left <= 60);
  if (left <= 0) { clearInterval(timerId); timerId = null; finishQuiz(true); }
}
function rememberScroll(fn) {
  var y = window.scrollY;
  fn();
  window.scrollTo(0, y);
}
function choose(j) {
  if (!session) return;
  var i = session.idx;
  if (session.locked[i]) return;
  var qid = session.qids[i], r = Q[qid];
  if (j < 0 || j >= r[1].length) return;
  if (session.mode === 'exam') {
    if (session.examMode === 'two' && session.answers[i] !== j) {
      /* 1-bosish: variant belgilanadi, hali tasdiqlanmagan */
      session.answers[i] = j;
      rememberScroll(renderQuiz);
      return;
    }
    /* 1-bosishda tasdiqlash rejimi yoki 2-bosish: javob qulflanadi va natija ko‘rsatiladi */
    session.answers[i] = j;
    session.locked[i] = true;
    rememberScroll(renderQuiz);
    if (j !== r[2] && examWrongCount(session) >= EXAM_MAX_WRONG) {
      /* 3 ta noto‘g‘ri javob — imtihon to‘xtatiladi */
      scheduleExamFinish(session, EXAM_FINISH_MS);
    } else {
      scheduleExamAdvance(session, i);
    }
    return;
  }
  session.answers[i] = j;
  session.locked[i] = true;
  if (j === r[2]) {
    if (store.wrong[qid]) { delete store.wrong[qid]; saveStore(); }
  } else {
    store.wrong[qid] = (store.wrong[qid] || 0) + 1;
    saveStore();
  }
  rememberScroll(renderQuiz);
  /* Barcha testlarda javob tasdiqlangach keyingi savolga avtomatik o‘tish */
  scheduleExamAdvance(session, i);
}
/* Imtihonda tasdiqlangan noto‘g‘ri javoblar soni */
function examWrongCount(s) {
  if (!s || s.mode !== 'exam') return 0;
  var n = 0;
  for (var k = 0; k < s.qids.length; k++) {
    var a = s.answers[k];
    if (a !== null && s.locked[k] && a !== Q[s.qids[k]][2]) n++;
  }
  return n;
}
/* Kechiktirilgan yakunlash: javob feedbacki ko‘rinib ulgurgach natija sahifasiga o‘tish
   (3 ta xato yoki barcha savollar belgilanib, tasdiqlanganda) */
function scheduleExamFinish(s, delay) {
  cancelExamAdvance();
  if (examFinishTimer) { clearTimeout(examFinishTimer); examFinishTimer = null; }
  examFinishTimer = setTimeout(function () {
    examFinishTimer = null;
    if (session !== s) return;
    finishQuiz(false);
  }, delay || EXAM_FINISH_MS);
}
/* Javob tasdiqlangach qisqa tanaffus bilan keyingi savolga o‘tish (barcha testlar) */
function scheduleExamAdvance(s, fromIdx) {
  cancelExamAdvance();
  if (!s) return;
  if (s.mode === 'exam') {
    /* Barcha savollar belgilanib tasdiqlangan bo‘lsa — imtihon avtomatik yakunlanadi */
    var allConfirmed = s.locked.every(function (x) { return !!x; });
    if (allConfirmed) { scheduleExamFinish(s, EXAM_FINISH_MS); return; }
  }
  if (fromIdx >= s.qids.length - 1) return;
  examAdvanceTimer = setTimeout(function () {
    examAdvanceTimer = null;
    if (session !== s || s.idx !== fromIdx || !s.locked[fromIdx]) return;
    s.idx = fromIdx + 1;
    renderQuiz();
    window.scrollTo(0, 0);
  }, EXAM_ADVANCE_MS);
}
function prevQ() {
  cancelExamAdvance();
  if (!session || session.idx <= 0) return;
  session.idx--;
  renderQuiz(); window.scrollTo(0, 0);
}
function nextQ() {
  cancelExamAdvance();
  if (!session) return;
  if (session.idx < session.qids.length - 1) {
    session.idx++;
    renderQuiz(); window.scrollTo(0, 0);
  } else if (session.mode === 'exam') {
    /* Imtihonda oxirgi savol — tasdiqlash nazorati */
    askFinish();
  }
  /* Boshqa testlarda oxirgi savolda to‘xtaydi — 1-savolga qaytib o‘tmaydi */
}
function jumpQ(i) {
  cancelExamAdvance();
  if (!session || i < 0 || i >= session.qids.length) return;
  session.idx = i;
  renderQuiz(); window.scrollTo(0, 0);
}
function askFinish() {
  cancelExamAdvance();
  if (!session) return;
  if (session.mode === 'exam') {
    /* Imtihon faqat barcha savollar belgilanib tasdiqlangach yakunlanadi */
    var left = 0, firstUnconfirmed = -1;
    for (var k = 0; k < session.qids.length; k++) {
      if (!session.locked[k]) { left++; if (firstUnconfirmed < 0) firstUnconfirmed = k; }
    }
    if (left > 0) {
      toast('Hali ' + left + ' ta savol tasdiqlanmagan. Ularni belgilab, tasdiqlang.');
      if (firstUnconfirmed >= 0 && session.idx !== firstUnconfirmed) {
        session.idx = firstUnconfirmed;
        renderQuiz();
        window.scrollTo(0, 0);
      }
      return;
    }
    finishQuiz(false);
    return;
  }
  /* Boshqa testlarda oxirgi savoldan keyin yoki “Yakunlash” bosilganda tasdiqlash so‘ralmaydi */
  finishQuiz(false);
}
function exitQuiz() {
  cancelExamTimers();
  if (!session) { location.hash = '#/'; return; }
  var msg = session.mode === 'exam' ? 'Imtihondan chiqasizmi? Javoblaringiz saqlanmaydi.' : 'Testdan chiqasizmi? Javoblaringiz saqlanmaydi.';
  if (!askConfirm(msg)) return;
  window.AvtoZiyo.fullscreenMode = false;
  var back = session.back || '#/';
  session = null;
  location.hash = back;
}
/* Quiz sarlavhasidagi “Orqaga” tugmasi — brauzerdagi orqaga tugmasi kabi darhol qaytaradi */
function quizBack() {
  cancelExamTimers();
  window.AvtoZiyo.fullscreenMode = false;
  var back = (session && session.back) || '#/';
  session = null;
  if (location.hash === back) { route(); return; }
  location.replace(back);
}
function finishQuiz(auto) {
  cancelExamTimers();
  if (!session) return;
  var prevStoreJson = ONLINE ? JSON.stringify(store) : null;
  var s = session, correct = 0, wrongQids = [], unanswered = [];
  if (!store.solved || typeof store.solved !== 'object') store.solved = {};
  s.qids.forEach(function (qid, i) {
    var j = s.answers[i], c = Q[qid][2];
    if (j === null) unanswered.push(qid);
    if (j === c) { correct++; store.solved[qid] = 1; } else wrongQids.push(qid);
  });
  var total = s.qids.length, percent = pct(correct, total);
  var dur = Math.round((Date.now() - s.startedAt) / 1000);
  if (s.mode === 'practice' && s.tid) {
    var p = store.progress[s.tid] || { best: 0, total: total, tries: 0 };
    if (typeof p.best !== 'number') p.best = 0;
    p.best = Math.max(p.best, correct);
    p.total = total; p.last = correct; p.tries = (p.tries || 0) + 1;
    store.progress[s.tid] = p;
  }
  if (s.mode === 'exam') {
    wrongQids.forEach(function (qid) { store.wrong[qid] = (store.wrong[qid] || 0) + 1; });
    if (store.examBest == null || percent > store.examBest) store.examBest = percent;
  }
  if (s.mode === 'practice') {
    unanswered.forEach(function (qid) { store.wrong[qid] = (store.wrong[qid] || 0) + 1; });
  }
  lastResult = {
    mode: s.mode, examMode: s.examMode || null, examSection: s.examSection || null, examSectionTitle: s.examSectionTitle || '', passNeed: s.passNeed || 18, tid: s.tid || null, title: s.title, sub: s.sub || '',
    qids: s.qids.slice(), answers: s.answers.slice(),
    correct: correct, total: total, pct: percent, wrongQids: wrongQids, unanswered: unanswered,
    dur: dur, passed: s.mode === 'exam' ? correct >= (s.passNeed || 18) : null,
    failedByMistakes: s.mode === 'exam' ? examWrongCount(s) >= EXAM_MAX_WRONG : false,
    auto: !!auto
  };
  if (ACTIVE && ACTIVE.role === 'student') ACTIVE.attemptsUsed = studentAttemptsUsed(ACTIVE) + 1;
  store.history.unshift({ mode: s.mode, title: s.title, tid: s.tid || null, correct: correct, total: total, pct: percent, date: Date.now(), dur: dur });
  if (store.history.length > 150) store.history.length = 150;
  if (ONLINE && ROLE === 'student' && ACTIVE) {
    var cid = onlineGenClientId();
    var histDate = store.history[0].date;
    var item = {
      client_id: cid,
      user_id: ACTIVE.id,
      historyDate: histDate,
      args: {
        p_client_id: cid,
        p_mode: s.mode,
        p_title: s.title || '',
        p_tid: s.tid || '',
        p_correct: correct,
        p_total: total,
        p_pct: percent,
        p_dur: dur,
        p_store: JSON.parse(JSON.stringify(store))
      },
      prev_store: prevStoreJson
    };
    online.pendingFinishes.push(item);
    pendingFinishesSave();
    online.suppressStorePush = true;
    saveStore();
    online.suppressStorePush = false;
    session = null;
    window.AvtoZiyo.fullscreenMode = false;
    if (timerId) { clearInterval(timerId); timerId = null; }
    if (location.hash === '#/result') route(); else location.hash = '#/result';
    onlineFlushPendingFinishes();
    return;
  }
  saveStore();
  session = null;
  window.AvtoZiyo.fullscreenMode = false;
  if (timerId) { clearInterval(timerId); timerId = null; }
  if (location.hash === '#/result') route(); else location.hash = '#/result';
}

function renderQuiz() {
  var s = session;
  if (!s) { location.hash = '#/'; return; }
  document.body.classList.add('quiz-mode');
  var _qtb = document.querySelector('.topbar'); if (_qtb) _qtb.style.display = 'none';
  var _qsb = document.getElementById('sidebar'); if (_qsb) _qsb.style.display = 'none';
  var n = s.qids.length, i = s.idx, r = Q[s.qids[i]];
  var text = r[0], opts = r[1], correct = r[2], img = r[3];
  var isExam = s.mode === 'exam';
  var examTwo = isExam && s.examMode === 'two';
  var locked = !!s.locked[i];
  var picked = s.answers[i];

  // Savol raqamlari qatori
  var questionListHtml = '';
  for (var k = 0; k < n; k++) {
    var cls = 'qnum';
    var qid = s.qids[k];
    var ans = s.answers[k];
    /* Imtihonda 2-bosishli rejimda tasdiqlanmagan tanlov rang bilan ko‘rsatilmaydi */
    var confirmed = !isExam || !!s.locked[k];
    var isCorrect = ans !== null && confirmed && ans === Q[qid][2];
    var isWrong = ans !== null && confirmed && ans !== Q[qid][2];
    if (k === i) cls += ' current';
    if (isCorrect) cls += ' correct';
    else if (isWrong) cls += ' wrong';
    else if (ans !== null) cls += ' answered';
    questionListHtml += '<button type="button" class="' + cls + '" data-action="jump" data-i="' + k + '" title="Savol ' + (k + 1) + '">' + (k + 1) + '</button>';
  }

  // Javob variantlari (F1, F2, F3, F4)
  var optsHtml = opts.map(function (o, j) {
    var cls = 'opt-btn op-opt';
    if (locked) {
      if (j === correct) cls += ' right';
      else if (picked === j) cls += ' wrong';
      else cls += ' dim';
    } else if (isExam && picked === j) {
      cls += ' picked';
    }
    var badge = 'F' + (j + 1);
    return '<button type="button" class="' + cls + '" data-action="opt" data-j="' + j + '"' + (locked ? ' disabled' : '') + '>' +
      '<span class="opt-num">' + badge + '</span><span class="opt-text">' + esc(o) + '</span></button>';
  }).join('');

  var feedback = '';
  if (locked) {
    if (picked === correct) {
      feedback = '<div class="feedback ok">' + ic('check') + ' <span>To‘g‘ri javob!</span></div>';
    } else {
      feedback = '<div class="feedback bad">' + ic('x') + ' <span>Noto‘g‘ri. To‘g‘ri javob: <b>F' + (correct + 1) + ')</b> ' + esc(opts[correct]) + '</span></div>';
    }
  } else if (examTwo && picked !== null) {
    feedback = '<div class="feedback hint">' + ic('check') + ' <span>Tanlangan javob: <b>F' + (picked + 1) + ')</b> ' + esc(opts[picked]) + '. Tasdiqlash uchun shu variantni yana bir marta bosing.</span></div>';
  }

  var imgHtml = img
    ? '<button type="button" class="op-img-card" data-zoom="1" aria-label="Rasmni kattalashtirish" title="Kattalashtirish uchun bosing"><img src="' + esc(img) + '" alt="Savol rasmi" loading="lazy" onerror="this.parentNode.classList.add(\'img-fail\');this.remove()"></button>'
    : '';

  var fsOn = !!(window.AvtoZiyo && window.AvtoZiyo.fullscreenMode);
  var fsLabel = fsOn ? 'To‘liq ekrandan chiqish' : 'To‘liq ekran';
  var topbarHtml = '<div class="op-topbar"><div class="op-topbar-in">' +
      '<button type="button" class="op-back-btn" data-action="quiz-back" aria-label="Orqaga" title="Orqaga">' + ic('back') + '</button>' +
      '<span class="op-topic-name" title="' + esc(s.title || '') + '">' + ic('layers') + '<span>' + esc(s.title || 'Test') + '</span></span>' +
      '<div class="op-top-actions">' +
        (isExam ? '<span id="timer" class="op-exam-timer' + (timeLeft() <= 60 ? ' low' : '') + '">' + ic('timer') + '<span id="timer-val">' + fmtTime(timeLeft()) + '</span></span>' : '') +
        '<button type="button" class="op-icon-btn" data-action="fullscreen" aria-label="' + fsLabel + '" title="' + fsLabel + '" aria-pressed="' + (fsOn ? 'true' : 'false') + '">' + ic(fsOn ? 'fullscreenExit' : 'fullscreen') + '</button>' +
        '<button type="button" class="op-icon-btn op-set-toggle" data-action="test-settings" aria-label="Sozlamalar" title="Sozlamalar" aria-expanded="false" aria-controls="op-settings">' + ic('settings') + '</button>' +
      '</div>' +
    '</div></div>';

  ensureSettingsPanel();

  var prevStripEl = document.querySelector('.op-qstrip-in');
  var prevStripScroll = prevStripEl ? prevStripEl.scrollLeft : 0;

  setHtml(app,
    '<div class="quiz-container op-shell' + (fsOn ? ' fullscreen-mode' : '') + '" data-fw="' + QUIZ_PREFS.w + '" data-fs="' + QUIZ_PREFS.s + '" style="--op-zoom:' + (QUIZ_PREFS.zoom || 1) + '">' +
      topbarHtml +

      '<div class="op-qstrip"><div class="op-qstrip-in" id="question-list">' + questionListHtml + '</div></div>' +

      '<main class="op-main" role="main">' +
        '<div class="op-content' + (img ? ' has-img' : '') + '">' +
          '<section class="op-left">' +
            '<h1 class="op-question">' + esc(text) + '</h1>' +
            '<div class="op-options">' + optsHtml + '</div>' +
            feedback +
            '<nav class="op-nav' + (i === n - 1 ? ' op-nav-last' : '') + '" aria-label="Savollar navigatsiyasi">' +
              '<button type="button" class="op-nav-btn op-nav-prev" data-action="prev"' + (i === 0 ? ' disabled' : '') + '>' + ic('back') + ' Oldingi</button>' +
              ((i < n - 1 || !isExam) ? '<button type="button" class="op-nav-btn op-nav-finish" data-action="finish-quiz">' + ic('check') + ' Yakunlash</button>' : '') +
              ((i < n - 1 || isExam) ? '<button type="button" class="op-nav-btn op-nav-next" data-action="next">' + (i < n - 1 ? 'Keyingi ' + ic('arrow') : 'Testni tugatish') + '</button>' : '') +
            '</nav>' +
          '</section>' +
          (img ? '<section class="op-right">' + imgHtml + '</section>' : '') +
        '</div>' +
      '</main>' +

      '<a class="op-study" href="#/s/topics3">' + ic('book') + ' O‘rganish</a>' +
      '<div class="fullscreen-hint">ESC — To‘liq ekrandan chiqish</div>' +
    '</div>');

  // Timer (imtihon rejimi)
  var t = document.getElementById('timer'), tv = document.getElementById('timer-val');
  if (isExam && t) { if (tv) tv.textContent = fmtTime(timeLeft()); t.classList.toggle('low', timeLeft() <= 60); }

  // Joriy savol raqamini ko‘rinishda ushlash: oldingi surilish saqlanadi,
  // faqat joriy raqam ko‘rinmay qolsa, qator minimal (darhol) suriladi — raqamlar sakrab o‘ynamaydi.
  var stripEl = document.querySelector('.op-qstrip-in');
  var currentBtn = stripEl ? stripEl.querySelector('.qnum.current') : null;
  if (stripEl && currentBtn) {
    stripEl.scrollLeft = prevStripScroll;
    var sRect = stripEl.getBoundingClientRect(), bRect = currentBtn.getBoundingClientRect();
    var edgePad = 8, delta = 0;
    if (bRect.left < sRect.left + edgePad) delta = bRect.left - sRect.left - edgePad;
    else if (bRect.right > sRect.right - edgePad) delta = bRect.right - sRect.right + edgePad;
    if (delta) {
      var maxLeft = Math.max(0, stripEl.scrollWidth - stripEl.clientWidth);
      stripEl.scrollLeft = Math.max(0, Math.min(prevStripScroll + delta, maxLeft));
    }
  }
}


/* ---------- Result ---------- */
function renderResult() {
  var r = lastResult;
  var col = r.pct >= 80 ? '#34d399' : (r.pct >= 50 ? '#fbbf24' : '#fb7185');
  var title = r.mode === 'exam' ? 'Imtihon yakunlandi' : (r.mode === 'wrong' ? 'Xatolar ustida ishlash' : r.title);
  var msg, msgCls = '';
  if (r.mode === 'exam') {
    if (r.passed) { msg = 'Imtihondan muvaffaqiyatli o‘tdingiz! 🎉'; msgCls = ' pass'; }
    else if (r.failedByMistakes) { msg = 'Imtihondan o‘ta olmadingiz. 3 ta noto‘g‘ri javob — imtihon to‘xtatildi.'; msgCls = ' fail'; }
    else { msg = 'Imtihondan o‘ta olmadingiz. O‘tish uchun kamida ' + (r.passNeed || 18) + ' ta to‘g‘ri javob kerak.'; msgCls = ' fail'; }
  } else {
    if (r.pct === 100) msg = 'A’lo! Barcha savollarga to‘g‘ri javob berdingiz.';
    else if (r.pct >= 80) msg = 'Yaxshi natija! Yana ozgina mashq qilsangiz bo‘ldi.';
    else if (r.pct >= 50) msg = 'Yaxshi, lekin xatolar ustida ishlash kerak.';
    else msg = 'Takrorlash kerak. Xatolarni ko‘rib chiqing va yana urinib ko‘ring.';
  }
  var wrongCountR = r.wrongQids.length;
  var rstats = '<div class="rstats">' +
    '<div class="rstat ok"><b>' + r.correct + '</b><span>To‘g‘ri</span></div>' +
    '<div class="rstat bad"><b>' + (r.total - r.correct) + '</b><span>Xato</span></div>' +
    '<div class="rstat"><b>' + fmtTime(r.dur) + '</b><span>Sarflangan vaqt</span></div>' +
    '<div class="rstat"><b>' + r.correct + '/' + r.total + '</b><span>Natija</span></div>' +
  '</div>';

  var actions = '<button type="button" class="btn btn-primary" data-action="retry">' + ic('refresh') + (r.mode === 'exam' ? 'Yana imtihon' : 'Qaytadan urinish') + '</button>';
  if (wrongCountR > 0 && r.mode !== 'exam') {
    actions += '<button type="button" class="btn btn-ok" data-action="retry-wrong">' + ic('target') + ' Faqat xatolarni takrorlash (' + wrongCountR + ')</button>';
  }
  if (r.mode === 'practice' && r.tid && ITEM[r.tid]) actions += '<a class="btn" href="#/s/' + esc(ITEM[r.tid].sec) + '">Ro‘yxatga qaytish</a>';
  actions += '<a class="btn" href="#/">' + ic('home') + ' Bosh sahifa</a>';

  var review = '';
  if (wrongCountR) {
    review = '<div class="sec-title"><h2>Xato javoblar (' + wrongCountR + ')</h2></div><div class="review-list">';
    r.wrongQids.forEach(function (qid) {
      var idx = r.qids.indexOf(qid);
      var q = Q[qid], ua = idx >= 0 ? r.answers[idx] : null;
      review += '<div class="review">' +
        '<div class="rq-no">Savol ' + (idx + 1) + (ua === null ? ' · Javob berilmagan' : '') + '</div>' +
        (q[3] ? '<div class="q-img"><img src="' + esc(q[3]) + '" alt="Savol rasmi" loading="lazy" onerror="this.parentNode.classList.add(\'img-fail\');this.remove()"></div>' : '') +
        '<div class="rq">' + esc(q[0]) + '</div>' +
        (ua !== null ? '<div class="ans-line you"><b>Sizning javobingiz:</b> ' + 'ABCDE'[ua] + ') ' + esc(q[1][ua]) + '</div>' : '') +
        '<div class="ans-line right"><b>To‘g‘ri javob:</b> ' + 'ABCDE'[q[2]] + ') ' + esc(q[1][q[2]]) + '</div>' +
      '</div>';
    });
    review += '</div>';
  } else {
    review = '<p class="ph">Xatolar yo‘q — barcha savollar to‘g‘ri! 🎉</p>';
  }

  setHtml(app, '<div class="result-wrap">' +
    '<div class="result-top">' +
      '<div class="ring" style="background:conic-gradient(' + col + ' ' + (r.pct * 3.6) + 'deg, rgba(255,255,255,.08) 0)"><div><b>' + r.pct + '%</b><span>' + r.correct + ' / ' + r.total + '</span></div></div>' +
      '<div class="result-info">' +
        '<h1>' + esc(title) + '</h1>' +
        (r.mode === 'exam' && r.examSectionTitle ? '<div class="result-section">' + ic('layers') + ' ' + esc(r.examSectionTitle) + '</div>' : '') +
        '<div class="msg' + msgCls + '">' + msg + (r.auto ? ' (vaqt tugadi)' : '') + '</div>' +
        rstats +
      '</div>' +
    '</div>' +
    '<div class="result-actions">' + actions + '</div>' +
    (r.mode === 'wrong' && wrongCount() > 0 ? '<p class="ph" style="text-align:left;padding:0 0 14px;font-size:13.5px">Hali o‘zlashtirilmagan xato savollar: ' + wrongCount() + ' ta. Ularni bosh sahifadagi «Xatolar ustida ishlash» tugmasi orqali davom ettirishingiz mumkin.</p>' : '') +
    review +
  '</div>');
}
function retry() {
  var r = lastResult;
  if (!r) { location.hash = '#/'; return; }
  if (r.mode === 'exam') { startExam(false, r.examMode, r.examSection || ''); return; }
  if (r.mode === 'wrong') { startWrongQuiz(r.qids); return; }
  if (r.tid) startPractice(r.tid);
}

/* ---------- Search ---------- */
function buildSearchIndex() {
  SEARCH_INDEX = [];
  SECTIONS.forEach(function (s) {
    s.items.forEach(function (it, ix) {
      it.qs.forEach(function (qid) {
        var r = Q[qid];
        SEARCH_INDEX.push({
          qid: qid, sec: s.id, secTitle: s.title, secGroup: s.group, itemId: it.id, itemName: it.name,
          n: norm(r[0] + ' ' + r[1].join(' '))
        });
      });
    });
  });
}
function hl(text, rawTerms) {
  var out = esc(text);
  rawTerms.forEach(function (raw) {
    var t = cyrToLat(String(raw || '')).replace(APOS_FIND_RE, "'");
    if (t.length < 2) return;
    var pat = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "(?:&#39;|[\\u2018\\u2019\\u02BB\\u02BC\\u00B4\\u0060'])");
    var re = new RegExp('(' + pat + ')', 'gi');
    out = out.replace(re, '<mark>$1</mark>');
  });
  return out;
}
function renderSearch() {
  var opts = '<option value="">Barcha bo‘limlar</option>' + SECTIONS.map(function (s) {
    return '<option value="' + esc(s.id) + '"' + (search.sec === s.id ? ' selected' : '') + '>' + esc(s.title) + '</option>';
  }).join('');
  var totalAll = (DATA.meta && DATA.meta.total) ? DATA.meta.total : ALL_IDS.length;
  setHtml(app, '<a class="back-link" href="#/">' + ic('back') + ' Bosh sahifa</a>' +
    '<div class="page-head"><div><h1>Savollar qidiruvi</h1><div class="sub">Barcha ' + totalAll + ' savol matni va variantlari bo‘yicha qidiruv</div></div></div>' +
    '<div class="toolbar">' +
      '<div class="searchbox">' + ic('search') + '<input id="search-q" class="input" type="search" placeholder="Savol yoki javob matnini kiriting..." value="' + esc(search.q) + '" autocomplete="off"></div>' +
      '<select id="search-sec" class="select">' + opts + '</select>' +
    '</div>' +
    '<div id="search-results"></div>');
  runSearch();
}
function runSearch() {
  if (!SEARCH_INDEX) buildSearchIndex();
  search.shown = 20;
  var nq = norm(search.q).trim();
  var terms = nq ? nq.split(/\s+/).filter(Boolean) : [];
  var res = [];
  if (terms.length) {
    var seen = search.sec ? null : {};
    for (var i = 0; i < SEARCH_INDEX.length; i++) {
      var e = SEARCH_INDEX[i];
      if (search.sec && e.sec !== search.sec) continue;
      var ok = true;
      for (var k = 0; k < terms.length; k++) { if (e.n.indexOf(terms[k]) < 0) { ok = false; break; } }
      if (ok) {
        if (seen) { if (seen[e.qid]) continue; seen[e.qid] = 1; }
        res.push(e);
      }
    }
  }
  search.res = res;
  search.terms = search.q.trim().split(/\s+/).filter(Boolean);
  renderSearchResults();
}
function renderSearchResults() {
  var box = document.getElementById('search-results');
  if (!box) return;
  var res = search.res || [];
  var terms = search.terms || [];
  if (!search.q.trim()) {
    setHtml(box, '<p class="ph">Qidirish uchun so‘z kiriting. Masalan: «quvib o‘tish», «chorraha», «tormoz»...</p>');
    return;
  }
  if (!res.length) {
    setHtml(box, '<p class="ph">Hech narsa topilmadi. Boshqa so‘z yoki bo‘limni sinab ko‘ring.</p>');
    return;
  }
  var end = Math.min(res.length, search.shown);
  var h = '<div class="search-meta"><span><b>' + res.length + '</b> ta savol topildi</span><span>' + end + ' / ' + res.length + ' ko‘rsatilmoqda</span></div><div class="res-list">';
  for (var i = 0; i < end; i++) {
    var e = res[i], r = Q[e.qid];
    var opts = r[1].map(function (o, j) {
      var c = j === r[2] ? ' correct' : '';
      return '<div class="ro' + c + '"><b>' + 'ABCDE'[j] + ')</b><span>' + hl(o, terms) + '</span></div>';
    }).join('');
    h += '<div class="res">' +
      '<div class="res-meta"><span class="chip acc">' + esc(e.secTitle) + '</span><span class="chip">' + esc(e.itemName) + '</span></div>' +
      '<div class="q-text">' + hl(r[0], terms) + '</div>' +
      (r[3] ? '<div class="q-img"><img src="' + esc(r[3]) + '" alt="Savol rasmi" loading="lazy" onerror="this.parentNode.classList.add(\'img-fail\');this.remove()"></div>' : '') +
      '<div class="res-opts">' + opts + '</div>' +
      '<div class="res-foot"><button type="button" class="btn btn-sm" data-action="start-item" data-tid="' + esc(e.itemId) + '">Shu mavzuni boshlash →</button></div>' +
    '</div>';
  }
  h += '</div>';
  if (end < res.length) h += '<div class="more-row"><button type="button" class="btn" data-action="search-more">Yana 20 ta ko‘rsatish</button></div>';
  setHtml(box, h);
}

/* ---------- History ---------- */
var MODE_LABEL = { exam: 'Imtihon', wrong: 'Xatolar ustida ishlash', practice: 'Mashq' };
function renderHistory() {
  var h = '<a class="back-link" href="#/">' + ic('back') + ' Bosh sahifa</a>' +
    '<div class="page-head"><div><h1>Natijalar tarixi</h1><div class="sub">' + (store.history.length ? 'Oxirgi ' + store.history.length + ' ta urinish (brauzerda saqlanadi)' : 'Hali urinishlar yo‘q') + '</div></div>' +
    (store.history.length ? '<button type="button" class="btn btn-danger btn-sm" data-action="clear-history">Tozalash</button>' : '') + '</div>';
  var wc = wrongCount();
  if (wc > 0) {
    h += '<div class="banner" style="margin:0 0 16px"><div><h3>' + ic('alert') + ' Xatolar ustida ishlash</h3><p>' + wc + ' ta xato savol yig‘ilgan — ularni takroran yeching.</p></div>' +
      '<button type="button" class="btn btn-primary" data-action="start-wrong">Boshlash →</button></div>';
  }
  if (!store.history.length) {
    h += '<p class="ph">Test yechganingizdan so‘ng natijalar shu yerda ko‘rinadi.</p>';
  } else {
    h += '<div class="hist">';
    store.history.forEach(function (it) {
      var cls = it.pct >= 80 ? 'good' : (it.pct >= 50 ? 'mid' : 'low');
      h += '<div class="hist-item">' +
        '<div class="hist-score ' + cls + '">' + it.pct + '%</div>' +
        '<div class="hist-main"><h3>' + esc(it.title) + '</h3><p>' + esc(MODE_LABEL[it.mode] || 'Test') + ' · ' + it.correct + '/' + it.total + ' to‘g‘ri · ' + fmtTime(it.dur) + ' · ' + fmtDate(it.date) + '</p></div>' +
      '</div>';
    });
    h += '</div>';
  }
  setHtml(app, h);
}

/* ---------- Teacher / Admin panels ---------- */
function attemptTableHtml(rows, showUser) {
  if (!rows.length) return '<p class="ph">Hali test urinishlari yo‘q.</p>';
  var h = '<div class="table-wrap"><table class="table res-table' + (showUser ? ' res-table-users' : ' res-table-plain') + '"><thead><tr>' +
    (showUser ? '<th>O‘quvchi</th>' : '') +
    '<th>Sana</th><th>Test</th><th>Natija</th><th>Foiz</th><th>Vaqt</th></tr></thead><tbody>';
  rows.forEach(function (x) {
    var u = x.user || {}, a = x.h || {};
    var p = typeof a.pct === 'number' ? a.pct : pct(a.correct || 0, a.total || 0);
    h += '<tr>' +
      (showUser ? '<td><b>' + esc(u.name || '—') + '</b><small class="muted">' + esc(u.group || 'Guruhsiz') + '</small></td>' : '') +
      '<td>' + (a.date ? fmtDate(a.date) : '—') + '</td>' +
      '<td>' + esc(a.title || 'Test') + '<small class="muted">' + esc(MODE_LABEL[a.mode] || 'Test') + '</small></td>' +
      '<td>' + (a.correct || 0) + ' / ' + (a.total || 0) + '</td>' +
      '<td>' + roleChip(p) + '</td>' +
      '<td>' + fmtTime(a.dur || 0) + '</td>' +
    '</tr>';
  });
  return h + '</tbody></table></div>';
}
function teacherFilteredStudents() {
  var q = norm(teacherFilter).trim();
  return studentsList().filter(function (u) {
    return !q || norm([u.name, u.login, u.phone, u.address || '', u.group || ''].join(' ')).indexOf(q) >= 0;
  }).sort(function (a, b) {
    return (Number(b.created) || 0) - (Number(a.created) || 0) || String(a.name || '').localeCompare(String(b.name || ''), 'uz');
  });
}
var TU_PRESENCE_MS = 3 * 60 * 1000;
function tuPresenceOnline(ts) {
  ts = Number(ts) || 0;
  return !!ts && (Date.now() - ts) <= TU_PRESENCE_MS;
}
function tuPresenceDotHtml(u) {
  var ts = Number(u && u.lastSeen) || 0, on = tuPresenceOnline(ts);
  var label = on ? 'Hozir saytda' : 'Saytda emas';
  return '<span class="tu-online-dot ' + (on ? 'online' : 'offline') + '" data-seen="' + ts + '" role="img" title="' + label + '" aria-label="' + label + '"></span>';
}
function tuPresenceTick() {
  var els = document.querySelectorAll('.tu-online-dot[data-seen]');
  for (var i = 0; i < els.length; i++) {
    var el = els[i], on = tuPresenceOnline(el.getAttribute('data-seen'));
    if (on !== el.classList.contains('online')) {
      el.classList.toggle('online', on);
      el.classList.toggle('offline', !on);
      var label = on ? 'Hozir saytda' : 'Saytda emas';
      el.title = label;
      el.setAttribute('aria-label', label);
    }
  }
}
function tuPhoneBtnHtml(u) {
  var p = u && u.phone ? String(u.phone).trim() : '';
  if (!p) return '<span class="muted">—</span>';
  return '<button type="button" class="tu-phone-link" data-action="tu-phone" data-id="' + esc(u.id) + '" title="Qo‘ng‘iroq, SMS yoki saytga xabar">' + ic('phone') + '<span>' + esc(p) + '</span></button>';
}
function teacherStudentRowHtml(u) {
  var blocked = !!u.blocked;
  var address = String(u.address || '').trim();
  var subline = address || 'Manzil kiritilmagan';
  var last = tuLastActivity(u);
  var daily = tuDailyPct(u), overall = tuOverallPct(u), avg = tuAvgPct(u), exam = tuExamPct(u);
  return '<tr class="rowlink' + (blocked ? ' tu-row-blocked' : '') + '" data-action="teacher-student" data-id="' + esc(u.id) + '">' +
    '<td><div class="tu-user">' +
      '<span class="tu-ava student" title="Rol: Talaba" aria-label="Rol: Talaba">T</span>' +
      '<div class="tu-user-info"><b>' + esc(u.name) + (blocked ? ' <span class="tu-chip blocked">Bloklangan</span>' : '') + '</b>' +
        '<small' + (address ? ' class="tu-addr" title="' + esc(address) + '"' : ' class="tu-no-addr"') + '>' +
          (address ? ic('pin', 'tu-pin') : '') + '<span>' + esc(subline) + (u.group ? ' · ' + esc(u.group) : '') + '</span>' +
        '</small></div>' +
      tuPresenceDotHtml(u) +
    '</div></td>' +
    '<td class="tu-col-last">' + (last ? esc(tuFmtWhen(last)) : '—') + '</td>' +
    '<td class="tu-col-daily">' + tuPctChip(daily) + '</td>' +
    '<td class="tu-col-overall">' + tuPctChip(overall) + '</td>' +
    '<td class="tu-col-avg">' + tuPctChip(avg) + '</td>' +
    '<td class="tu-col-exam">' + tuPctChip(exam) + '</td>' +
    '<td class="tu-col-phone">' + tuPhoneBtnHtml(u) + '</td>' +
  '</tr>';
}
function teacherRowsHtml() {
  var list = teacherFilteredStudents();
  if (!list.length) return '<div class="tu-empty">' + ic('users') + '<div>Talaba topilmadi. «Foydalanuvchilar» bo‘limidan yangi talaba qo‘shishingiz mumkin.</div></div>';
  return '<div class="table-wrap"><table class="table tu-table tu-teacher-table"><thead><tr>' +
    '<th>Foydalanuvchi</th><th class="tu-col-last">Oxirgi faollik</th><th class="tu-col-daily">Bir kunlik %</th>' +
    '<th class="tu-col-overall">Umumiy %</th><th class="tu-col-avg">O‘rtacha %</th>' +
    '<th class="tu-col-exam">Imtihon %</th><th class="tu-col-phone">Telefon</th>' +
    '</tr></thead><tbody>' + list.map(teacherStudentRowHtml).join('') + '</tbody></table></div>';
}
function renderTeacherHome() {
  activeView = 'teacher'; setNav('t-home');
  var sts = studentsList(), atts = allAttempts();
  var avg = sts.length ? Math.round(sts.reduce(function (a, u) { return a + readinessOf(u.id).pct; }, 0) / sts.length) : 0;
  var today = atts.filter(function (x) { return sameDay(x.h.date, Date.now()); }).length;
  setHtml(app, '<div class="page-head"><div><h1>Ustoz paneli</h1><div class="sub">' + esc(ACTIVE.name) + ' · talabalar nazorati va tayyorlik darajasi</div></div></div>' +
    '<div class="stats-grid">' +
      '<div class="stat-box"><b>' + sts.length + '</b><span>talaba</span></div>' +
      '<div class="stat-box"><b>' + avg + '%</b><span>o‘rtacha tayyorlik</span></div>' +
      '<div class="stat-box"><b>' + atts.length + '</b><span>test urinishi</span></div>' +
      '<div class="stat-box"><b>' + today + '</b><span>bugungi urinish</span></div>' +
    '</div>' +
    '<div class="panel">' +
      '<div class="panel-head"><h2>Talabalar</h2><span class="chip">' + sts.length + ' ta</span></div>' +
      '<div class="toolbar"><div class="searchbox">' + ic('search') +
        '<input id="teacher-filter" class="input" type="search" placeholder="Ism, telefon yoki manzil bo‘yicha qidirish..." value="' + esc(teacherFilter) + '" autocomplete="off"></div></div>' +
      '<div id="teacher-list">' + teacherRowsHtml() + '</div>' +
    '</div>');
}
function renderTeacherStudent(id) {
  var u = userById(id);
  if (!u || u.role !== 'student') { location.replace('#/t'); return; }
  activeView = 'teacher'; setNav('t-home');
  var st = getStudentData(id), rd = readinessOf(id);
  var hist = st.history.slice().sort(function (a, b) { return (b.date || 0) - (a.date || 0); });
  var avg = hist.length ? Math.round(hist.reduce(function (a, x) { return a + (x.pct || 0); }, 0) / hist.length) : 0;
  var last = lastDateOf(id);
  var topicRows = SEC.topics3.items.map(function (it) {
    var p = st.progress[it.id], b = p && typeof p.best === 'number' ? p.best : null;
    return '<tr><td>' + esc(it.name) + '</td>' +
      '<td>' + (b === null ? '—' : b + ' / ' + it.qs.length) + '</td>' +
      '<td>' + (b === null ? '<span class="chip">Boshlanmagan</span>' : roleChip(pct(b, it.qs.length))) + '</td></tr>';
  }).join('');
  setHtml(app, '<a class="back-link" href="#/t">' + ic('back') + ' Talabalar</a>' +
    '<div class="page-head"><div><h1>' + esc(u.name) + '</h1><div class="sub">' + esc(u.group || 'Guruhsiz') + ' · ' + esc(ACTIVE.name) + ' nazorati</div></div>' +
      '<div class="tu-student-actions">' + (u.phone ? '<button type="button" class="btn btn-sm" data-action="tu-phone" data-id="' + esc(u.id) + '">' + ic('phone') + ' Qo‘ng‘iroq / xabar</button>' : '') + roleChip(rd.pct) + '</div></div>' +
    '<div class="stats-grid">' +
      '<div class="stat-box"><b>' + rd.pct + '%</b><span>tayyorlik</span></div>' +
      '<div class="stat-box"><b>' + hist.length + '</b><span>urinish</span></div>' +
      '<div class="stat-box"><b>' + avg + '%</b><span>o‘rtacha natija</span></div>' +
      '<div class="stat-box"><b>' + (st.examBest == null ? '—' : st.examBest + '%') + '</b><span>imtihon eng yaxshi</span></div>' +
      '<div class="stat-box"><b>' + (last ? fmtDate(last) : '—') + '</b><span>oxirgi faollik</span></div>' +
    '</div>' +
    '<div class="panel"><div class="panel-head"><h2>Tayyorlik</h2><span class="chip acc">' + rd.best + ' / ' + rd.total + ' savol</span></div>' +
      '<div class="pbar big"><i style="width:' + rd.pct + '%"></i></div>' +
      '<p class="hint">To‘g‘ri yechilgan savollar asosida hisoblanadi. 100% — barcha ' + rd.total + ' savol to‘liq yashil bo‘lganda.</p></div>' +
    '<div class="panel"><div class="panel-head"><h2>Test natijalari</h2><span class="chip">' + hist.length + ' ta</span></div>' +
      attemptTableHtml(hist.map(function (x) { return { user: u, h: x }; }), false) + '</div>' +
    '<div class="panel"><div class="panel-head"><h2>Mavzular bo‘yicha</h2></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Mavzu</th><th>Natija</th><th>Foiz</th></tr></thead><tbody>' + topicRows + '</tbody></table></div></div>');
}

/* ---------- Ustoz > Foydalanuvchilar ---------- */
var TU_ROLE_LABEL = { student: 'Talaba', teacher: 'Ustoz', admin: 'Administrator' };
var TU_ROLE_INITIAL = { admin: 'A', teacher: 'U', student: 'T' };
var TU_ROLE_ORDER = { admin: 0, teacher: 1, student: 2 };
var TU_DAY = 86400000;

function tuRoleLabel(role) { return TU_ROLE_LABEL[role] || role || ''; }
function tuRoleInitial(role) { return TU_ROLE_INITIAL[role] || '?'; }
function tuUserHistory(u) {
  if (!u || u.role !== 'student' || !DB.data[u.id] || !Array.isArray(DB.data[u.id].history)) return [];
  return DB.data[u.id].history;
}
function tuEntryPct(x) {
  if (!x) return 0;
  if (typeof x.pct === 'number') return x.pct;
  if (x.total) return Math.round((x.correct || 0) / x.total * 100);
  return 0;
}
function tuAvgPct(u) {
  var h = tuUserHistory(u);
  if (!h.length) return null;
  var sum = 0, cnt = 0;
  h.forEach(function (x) { if (x) { sum += tuEntryPct(x); cnt++; } });
  return cnt ? Math.round(sum / cnt) : null;
}
function tuDailyPct(u) {
  var sumC = 0, sumT = 0;
  tuUserHistory(u).forEach(function (x) {
    if (!x || !x.date || !sameDay(x.date, Date.now())) return;
    var total = Number(x.total) || 0, correct = Number(x.correct) || 0;
    if (total > 0) { sumC += Math.max(0, Math.min(correct, total)); sumT += total; }
  });
  return sumT ? pct(sumC, sumT) : null;
}
function tuOverallPct(u) {
  if (!u) return 0;
  return readinessOf(u.id).pct;
}
function tuExamPct(u) {
  var exams = tuUserHistory(u).filter(function (x) { return x && x.mode === 'exam'; })
    .slice().sort(function (a, b) { return (Number(b.date) || 0) - (Number(a.date) || 0); }).slice(0, 5);
  if (!exams.length) return null;
  var sum = 0;
  exams.forEach(function (x) { sum += tuEntryPct(x); });
  return Math.round(sum / exams.length);
}
function tuLastActivity(u) {
  var last = u && u.lastSeen ? u.lastSeen : 0;
  tuUserHistory(u).forEach(function (x) { if (x && x.date > last) last = x.date; });
  return last;
}
function tuFmtWhen(ts) {
  if (!ts) return '—';
  var d = new Date(ts), n = new Date();
  var day0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  function p(x) { return (x < 10 ? '0' : '') + x; }
  var hhmm = p(d.getHours()) + ':' + p(d.getMinutes());
  if (ts >= day0) return 'Bugun, ' + hhmm;
  if (ts >= day0 - TU_DAY) return 'Kecha, ' + hhmm;
  return fmtDate(ts);
}
function tuActiveAdminsExcluding(id) {
  return DB.users.filter(function (x) { return x.role === 'admin' && !x.blocked && x.id !== id; }).length;
}
function tuRoleOptions(selected) {
  var opts = [['all', 'Barcha rollar'], ['student', 'Talabalar'], ['teacher', 'Ustozlar'], ['admin', 'Administratorlar']];
  return opts.map(function (o) {
    return '<option value="' + o[0] + '"' + (selected === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
  }).join('');
}
function tuFilteredUsers() {
  var q = norm(tuFilter.q).trim();
  var list = DB.users.slice().sort(function (a, b) {
    var ca = Number(a.created) || 0, cb = Number(b.created) || 0;
    if (cb !== ca) return cb - ca;
    var oa = TU_ROLE_ORDER[a.role] == null ? 9 : TU_ROLE_ORDER[a.role];
    var ob = TU_ROLE_ORDER[b.role] == null ? 9 : TU_ROLE_ORDER[b.role];
    return (oa - ob) || String(a.name || '').localeCompare(String(b.name || ''), 'uz');
  });
  if (tuFilter.role !== 'all') list = list.filter(function (u) { return u.role === tuFilter.role; });
  if (q) {
    list = list.filter(function (u) {
      return norm([u.name, u.login, u.phone, u.address || '', u.group || '', tuRoleLabel(u.role), tuPayText(u), u.created ? fmtDate(u.created) : ''].join(' ')).indexOf(q) >= 0;
    });
  }
  return list;
}
function tuPctChip(p) {
  if (p == null) return '<span class="muted">—</span>';
  var cls = p >= 80 ? 'ok' : (p >= 50 ? 'warn' : 'bad');
  return '<span class="chip ' + cls + '">' + p + '%</span>';
}
function tuPayStatus(u) {
  return u && u.paymentStatus === 'paid' ? 'paid' : (u && u.paymentStatus === 'remaining' ? 'remaining' : 'unpaid');
}
function tuFmtSom(n) {
  var v = Math.max(0, Math.floor(Number(n) || 0));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
function tuPayText(u) {
  var st = tuPayStatus(u);
  if (st === 'paid') return 'To‘landi';
  if (st === 'remaining') return 'Qolgan: ' + tuFmtSom(u.paymentLeft) + ' so‘m';
  return 'To‘lanmadi';
}
function tuPayShortText(u) {
  if (tuPayStatus(u) === 'remaining') return 'Qolgan: ' + tuFmtSom(u.paymentLeft);
  return tuPayText(u);
}
function tuPaymentBtnHtml(u) {
  var st = tuPayStatus(u);
  return '<button type="button" class="tu-pay-btn ' + st + '" data-tu-act="pay" data-id="' + esc(u.id) + '" title="Oqibatni o‘zgartirish: ' + esc(tuPayText(u)) + '">' + esc(tuPayText(u)) + '</button>';
}
function tuUserRowHtml(u, opts) {
  opts = opts || {};
  var vd = vipDaysLeft(u), blocked = !!u.blocked;
  var roleCls = u.role === 'student' ? 'student' : (u.role === 'teacher' ? 'teacher' : 'admin');
  var self = ACTIVE && u.id === ACTIVE.id;
  var address = String(u.address || '').trim();
  var subline = address || 'Manzil kiritilmagan';
  var rowAttrs = (blocked ? ' class="tu-row-blocked' + (opts.rowAction ? ' rowlink' : '') + '"' : (opts.rowAction ? ' class="rowlink"' : '')) +
    (opts.rowAction ? ' data-action="teacher-student" data-id="' + esc(u.id) + '"' : '');
  return '<tr' + rowAttrs + '>' +
    '<td><div class="tu-user">' +
      '<span class="tu-ava ' + roleCls + '" title="Rol: ' + esc(tuRoleLabel(u.role)) + '" aria-label="Rol: ' + esc(tuRoleLabel(u.role)) + '">' + esc(tuRoleInitial(u.role)) + '</span>' +
      '<div class="tu-user-info"><b>' + esc(u.name) + (self ? ' <span class="tu-chip self">Siz</span>' : '') + (blocked ? ' <span class="tu-chip blocked">Bloklangan</span>' : '') + '</b>' +
        '<small' + (address ? ' class="tu-addr" title="' + esc(address) + '"' : ' class="tu-no-addr"') + '>' +
          (address ? ic('pin', 'tu-pin') : '') + '<span>' + esc(subline) + (u.group ? ' · ' + esc(u.group) : '') + '</span>' +
        '</small></div>' +
    '</div></td>' +
    '<td class="tu-col-created">' + (u.created ? '<span class="tu-created">' + esc(fmtDate(u.created)) + '</span>' : '<span class="muted">—</span>') + '</td>' +
    '<td class="tu-col-pay">' + tuPaymentBtnHtml(u) + '</td>' +
    '<td class="tu-col-phone">' + tuPhoneBtnHtml(u) + '</td>' +
    '<td class="tu-col-vip">' + (vd ? '<span class="tu-chip gold">' + ic('crown') + ' VIP · ' + vd + ' kun</span>' : '<span class="muted">—</span>') + '</td>' +
    '<td class="tu-col-acts"><div class="tu-acts">' +
      '<button type="button" class="tu-act' + (blocked ? ' cyan' : ' red') + '" data-tu-act="block" data-id="' + esc(u.id) + '" title="' + (blocked ? 'Blokdan chiqarish' : 'Bloklash') + '">' + ic(blocked ? 'unlock' : 'lock') + '<span>' + (blocked ? 'Blokdan' : 'Bloklash') + '</span></button>' +
      '<button type="button" class="tu-act gold" data-tu-act="vip15" data-id="' + esc(u.id) + '" title="VIP +15 kun">VIP+15</button>' +
      '<button type="button" class="tu-act gold" data-tu-act="vip30" data-id="' + esc(u.id) + '" title="VIP +30 kun">VIP+30</button>' +
      '<button type="button" class="tu-act" data-tu-act="vipclear" data-id="' + esc(u.id) + '" title="VIPni olib tashlash">VIP✕</button>' +
      '<button type="button" class="tu-act icon" data-tu-act="edit" data-id="' + esc(u.id) + '" title="Tahrirlash" aria-label="Tahrirlash">' + ic('edit') + '</button>' +
      '<button type="button" class="tu-act red icon" data-tu-act="delete" data-id="' + esc(u.id) + '" title="O‘chirish" aria-label="O‘chirish">' + ic('trash') + '</button>' +
    '</div></td>' +
  '</tr>';
}
function tuUsersBodyHtml(list) {
  if (!list.length) {
    return '<div class="tu-empty">' + ic('users') + '<div>Foydalanuvchi topilmadi. Qidiruv yoki filtrni o‘zgartirib ko‘ring.</div></div>';
  }
  return '<div class="table-wrap"><table class="table tu-table tu-users-table"><thead><tr>' +
    '<th>Foydalanuvchi</th><th class="tu-col-created">Ro‘yxatdan o‘tgan</th><th class="tu-col-pay">Oqibat</th><th class="tu-col-phone">Telefon</th><th class="tu-col-vip">VIP</th><th class="tu-col-acts">Amallar</th>' +
    '</tr></thead><tbody>' + list.map(tuUserRowHtml).join('') + '</tbody></table></div>';
}
function tuStatsHtml() {
  var st = 0, vip = 0, blocked = 0;
  DB.users.forEach(function (u) {
    if (u.role === 'student') st++;
    if (vipDaysLeft(u) > 0) vip++;
    if (u.blocked) blocked++;
  });
  return '<div class="stats-grid tu-stats">' +
    '<div class="stat-box cyan"><b>' + DB.users.length + '</b><span>Jami foydalanuvchilar</span></div>' +
    '<div class="stat-box green"><b>' + st + '</b><span>Talabalar</span></div>' +
    '<div class="stat-box gold"><b>' + vip + '</b><span>Faol VIP</span></div>' +
    '<div class="stat-box red"><b>' + blocked + '</b><span>Bloklangan</span></div>' +
  '</div>';
}
function renderTeacherUsers() {
  activeView = 'teacher';
  setNav('t-users');
  setHtml(app, '<div class="page-head"><div><h1>Foydalanuvchilar <span class="tu-count">' + DB.users.length + '</span></h1>' +
      '<div class="sub">Talaba, ustoz va administratorlarni boshqaring: qo‘shish, tahrirlash, VIP berish, bloklash</div></div>' +
      '<div class="tu-head-actions">' +
        '<button type="button" class="btn btn-sm" data-tu-act="new-admin">' + ic('shield') + ' Yangi administrator</button>' +
        '<button type="button" class="btn btn-sm" data-tu-act="new-teacher">' + ic('users') + ' Yangi ustoz</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-tu-act="new-user">' + ic('plus') + ' Yangi foydalanuvchi</button>' +
      '</div>' +
    '</div>' +
    '<div id="tu-users-stats">' + tuStatsHtml() + '</div>' +
    '<div class="toolbar">' +
      '<div class="searchbox">' + ic('search') + '<input id="tu-user-q" class="input" type="search" placeholder="Ism, login, telefon yoki manzil bo‘yicha qidirish..." value="' + esc(tuFilter.q) + '" autocomplete="off"></div>' +
      '<select id="tu-role-filter" class="select" aria-label="Rol bo‘yicha filtr">' + tuRoleOptions(tuFilter.role) + '</select>' +
    '</div>' +
    '<div id="tu-users-body">' + tuUsersBodyHtml(tuFilteredUsers()) + '</div>');
}
function tuRefreshUsers() {
  var stats = document.getElementById('tu-users-stats');
  if (stats) setHtml(stats, tuStatsHtml());
  var body = document.getElementById('tu-users-body');
  if (body) setHtml(body, tuUsersBodyHtml(tuFilteredUsers()));
  if ((location.hash || '') === '#/t' || (location.hash || '') === '#/t/') renderTeacherHome();
}
function refreshStaffAfterUserChange() {
  var hash = location.hash || '';
  if (hash.indexOf('#/t/users') === 0) renderTeacherUsers();
  else if (hash === '#/t' || hash === '#/t/') renderTeacherHome();
}
function ensureTuModalRoot() {
  var root = document.getElementById('tu-modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'tu-modal-root';
    document.body.appendChild(root);
  }
  return root;
}
function closeTuModal() {
  tuModal = null;
  var root = document.getElementById('tu-modal-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('tu-modal-open');
}
function tuVal(id) {
  var el = document.getElementById(id);
  return el ? String(el.value == null ? '' : el.value).trim() : '';
}
function tuFormError(msg) {
  var el = document.getElementById('tu-f-error');
  if (!el) return;
  el.textContent = msg || '';
  el.hidden = !msg;
}
function tuFocus(id) { var el = document.getElementById(id); if (el) el.focus(); }
function tuPayError(msg) {
  var el = document.getElementById('tu-pay-error');
  if (!el) return;
  el.textContent = msg || '';
  el.hidden = !msg;
}
function tuPayOptionHtml(value, title, desc, cur) {
  return '<label class="tu-pay-opt ' + value + (cur === value ? ' on' : '') + '">' +
    '<input type="radio" name="tu-pay-status" value="' + value + '"' + (cur === value ? ' checked' : '') + '>' +
    '<span class="tu-pay-radio" aria-hidden="true"></span>' +
    '<span class="tu-pay-opt-txt"><b>' + title + '</b><small>' + desc + '</small></span>' +
  '</label>';
}
function openTuPaymentModal(id) {
  var u = userById(id);
  if (!u) return;
  var cur = tuPayStatus(u);
  var left = cur === 'remaining' ? Math.max(0, Number(u.paymentLeft) || 0) : 0;
  tuModal = { mode: 'pay', id: id };
  var html = '<div class="tu-modal-backdrop" data-tu-backdrop="1">' +
    '<div class="tu-modal tu-pay-modal" role="dialog" aria-modal="true" aria-labelledby="tu-pay-title">' +
      '<div class="tu-modal-head"><h3 id="tu-pay-title">Oqibat — to‘lov holati</h3>' +
        '<button type="button" class="tu-x" data-tu-close aria-label="Yopish">×</button></div>' +
      '<form class="tu-form" id="tu-pay-form" novalidate>' +
        '<div class="tu-pay-user">' + ic('user') + '<span>' + esc(u.name) + '</span></div>' +
        '<div class="tu-pay-opts">' +
          tuPayOptionHtml('unpaid', 'To‘lanmadi', 'To‘lov hali amalga oshirilmagan (qizil)', cur) +
          tuPayOptionHtml('paid', 'To‘landi', 'To‘lov to‘liq amalga oshirilgan (yashil)', cur) +
          tuPayOptionHtml('remaining', 'Qolgan', 'To‘lov qisman bo‘lgan — qolgan summani kiriting (sariq)', cur) +
        '</div>' +
        '<div class="tu-field tu-pay-left" id="tu-pay-left-wrap"' + (cur === 'remaining' ? '' : ' hidden') + '>' +
          '<label for="tu-pay-left">Qancha qoldi? (so‘m) *</label>' +
          '<input id="tu-pay-left" type="text" inputmode="numeric" autocomplete="off" placeholder="Masalan: 150000" value="' + (left > 0 ? String(left) : '') + '">' +
          '<small>Qolgan summani raqam bilan kiriting. Masalan: 150000 (150 000 so‘m).</small>' +
        '</div>' +
        '<p class="tu-form-error" id="tu-pay-error" hidden></p>' +
        '<div class="tu-modal-foot">' +
          '<span class="tu-spacer"></span>' +
          '<button type="button" class="btn btn-sm" data-tu-close>Bekor qilish</button>' +
          '<button type="submit" class="btn btn-primary btn-sm">' + ic('check') + ' Saqlash</button>' +
        '</div>' +
      '</form>' +
    '</div></div>';
  var root = ensureTuModalRoot();
  root.innerHTML = html;
  if (LANG === 'cyr') trSubtree(root);
  document.body.classList.add('tu-modal-open');
}
function tuApplyPaymentLocal(u, status, amount, persist) {
  if (!u) return false;
  var prevStatus = u.paymentStatus, prevLeft = u.paymentLeft;
  u.paymentStatus = status;
  u.paymentLeft = status === 'remaining' ? amount : 0;
  if (persist) {
    if (!saveDB()) {
      u.paymentStatus = prevStatus; u.paymentLeft = prevLeft;
      return false;
    }
  } else {
    cacheDB();
  }
  if (ACTIVE && ACTIVE.id === u.id) { ACTIVE = u; renderNav(); }
  return true;
}
function tuAfterPaymentSaved(u, silent) {
  closeTuModal();
  if (!silent) toast('Oqibat saqlandi: ' + tuPayText(u));
  renderNav();
  refreshStaffAfterUserChange();
}
function saveTuPaymentForm() {
  if (!tuModal || tuModal.mode !== 'pay') return;
  var u = userById(tuModal.id);
  if (!u) { closeTuModal(); return; }
  tuPayError('');
  var checked = document.querySelector('input[name="tu-pay-status"]:checked');
  var status = checked ? String(checked.value || '') : '';
  if (status !== 'unpaid' && status !== 'paid' && status !== 'remaining') {
    tuPayError('Rejimni tanlang'); return;
  }
  var amount = 0;
  if (status === 'remaining') {
    var raw = tuVal('tu-pay-left').replace(/[^\d]/g, '');
    if (!raw || parseInt(raw, 10) <= 0) {
      tuPayError('Qolgan summani kiriting (0 dan katta son)');
      tuFocus('tu-pay-left'); return;
    }
    if (raw.length > 12) {
      tuPayError('Summa juda katta (maksimal 12 xona)');
      tuFocus('tu-pay-left'); return;
    }
    amount = parseInt(raw, 10);
  }
  if (ONLINE && !online.paymentUnsupported) {
    if (online.paymentSaving) return;
    online.paymentSaving = true;
    var formEl = document.getElementById('tu-pay-form');
    var btn = formEl ? formEl.querySelector('button[type="submit"]') : null;
    if (btn) btn.disabled = true;
    window.AvtoZiyoOnline.call('api_staff_set_payment', {
      p_token: online.token, p_id: tuModal.id, p_status: status, p_amount: amount
    }).then(function (res) {
      online.paymentSaving = false;
      if (btn) btn.disabled = false;
      if (!res) { tuPayError('Serverdan javob kelmadi'); return; }
      if (!res.ok) {
        if (res.code === 'AUTH' || res.code === 'FORBIDDEN') { onlineHandleBusinessFail(res); return; }
        tuPayError(onlineErrMsg(res.code, 'Oqibatni saqlashda xatolik'));
        return;
      }
      var mapped = mapProfile(res.user);
      if (mapped) {
        upsertLocalUser(mapped);
        if (ACTIVE && ACTIVE.id === mapped.id) ACTIVE = userById(mapped.id) || ACTIVE;
      }
      cacheDB();
      tuAfterPaymentSaved(mapped ? userById(mapped.id) || mapped : u);
    }, function (err) {
      online.paymentSaving = false;
      if (btn) btn.disabled = false;
      if (onlineMissingAddressRpc(err)) {
        online.paymentUnsupported = true;
        if (tuApplyPaymentLocal(u, status, amount, false)) tuAfterPaymentSaved(u);
        return;
      }
      tuPayError(onlineErrorText(err, 'Oqibatni saqlashda xatolik'));
    });
    return;
  }
  if (tuApplyPaymentLocal(u, status, amount, !ONLINE)) tuAfterPaymentSaved(u);
  else tuPayError('Saqlashda xatolik. Brauzer xotirasini tekshiring.');
}
function tuContactPhone(u) {
  return phoneMatchKey(u && u.phone) || String((u && u.phone) || '').replace(/[^\d+]/g, '');
}
function tuSmsHref(phone, text) {
  var base = 'sms:' + String(phone || '');
  var body = String(text || '').trim();
  if (!body) return base;
  var ua = (navigator && navigator.userAgent) || '';
  var sep = /iPad|iPhone|iPod/.test(ua) ? '&' : '?';
  return base + sep + 'body=' + encodeURIComponent(body);
}
function updateTuContactSms() {
  var sms = document.getElementById('tu-contact-sms');
  if (!sms || !tuModal || tuModal.mode !== 'contact') return;
  var ta = document.getElementById('tu-contact-text');
  var text = ta ? String(ta.value || '') : '';
  sms.setAttribute('href', tuSmsHref(tuModal.phone, text));
}
function openTuContactModal(id) {
  var u = userById(id);
  if (!u) return;
  if (!String(u.phone || '').trim()) { toast('Bu foydalanuvchida telefon raqam yo‘q'); return; }
  var phone = tuContactPhone(u);
  var isStudent = u.role === 'student';
  tuModal = { mode: 'contact', id: id, phone: phone };
  var presets = [
    'Nega saytga kirmayapsan?',
    'Iltimos, saytga kiring va testlarni davom ettiring.',
    'Bugun darsga kirishingiz kerak.'
  ];
  var html = '<div class="tu-modal-backdrop" data-tu-backdrop="1">' +
    '<div class="tu-modal tu-contact-modal" role="dialog" aria-modal="true" aria-labelledby="tu-contact-title">' +
      '<div class="tu-modal-head"><h3 id="tu-contact-title">Bog‘lanish — ' + esc(u.name) + '</h3>' +
        '<button type="button" class="tu-x" data-tu-close aria-label="Yopish">×</button></div>' +
      '<form class="tu-form" id="tu-contact-form" novalidate>' +
        '<div class="tu-contact-user">' + ic('user') + '<span>' + esc(u.name) + '</span><b>' + esc(u.phone || '') + '</b></div>' +
        '<div class="tu-contact-grid">' +
          '<a class="tu-contact-act call" id="tu-contact-call" href="' + esc('tel:' + phone) + '">' + ic('phone') +
            '<span><b>Qo‘ng‘iroq qilish</b><small>' + esc(u.phone || '') + '</small></span></a>' +
          '<a class="tu-contact-act sms" id="tu-contact-sms" href="' + esc(tuSmsHref(phone, '')) + '">' + ic('message') +
            '<span><b>SMS yuborish</b><small>Xabar matni bilan ochiladi</small></span></a>' +
        '</div>' +
        (isStudent
          ? '<div class="tu-field tu-contact-msg"><label for="tu-contact-text">Xabar matni (SMS va sayt uchun)</label>' +
              '<textarea id="tu-contact-text" maxlength="500" rows="3" placeholder="Masalan: Nega saytga kirmayapsan?"></textarea>' +
              '<small>SMS ilovasi shu matn bilan ochiladi. «Saytga yuborish» bosilsa, talaba saytga kirganda xabar ko‘rinadi.</small></div>' +
            '<div class="tu-presets" aria-label="Tayyor xabarlar">' +
              presets.map(function (t) { return '<button type="button" class="tu-preset" data-tu-preset="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') +
            '</div>' +
            '<p class="tu-form-error" id="tu-contact-error" hidden></p>' +
            '<div class="tu-modal-foot">' +
              '<span class="tu-spacer"></span>' +
              '<button type="button" class="btn btn-sm" data-tu-close>Yopish</button>' +
              '<button type="submit" class="btn btn-primary btn-sm" id="tu-contact-send">' + ic('send') + ' Saytga yuborish</button>' +
            '</div>'
          : '<p class="hint">Sayt xabari faqat talabalarga yuboriladi. Qo‘ng‘iroq yoki SMS dan foydalanishingiz mumkin.</p>' +
            '<div class="tu-modal-foot"><span class="tu-spacer"></span><button type="button" class="btn btn-sm" data-tu-close>Yopish</button></div>') +
      '</form>' +
    '</div></div>';
  var root = ensureTuModalRoot();
  root.innerHTML = html;
  if (LANG === 'cyr') trSubtree(root);
  document.body.classList.add('tu-modal-open');
}
function tuContactError(msg) {
  var el = document.getElementById('tu-contact-error');
  if (!el) return;
  el.textContent = msg || '';
  el.hidden = !msg;
}
function sendTuContactNotice() {
  if (!tuModal || tuModal.mode !== 'contact') return;
  var u = userById(tuModal.id);
  if (!u) { closeTuModal(); return; }
  var ta = document.getElementById('tu-contact-text');
  var text = ta ? String(ta.value || '').trim() : '';
  tuContactError('');
  if (!text) { tuContactError('Xabar matnini kiriting'); if (ta) ta.focus(); return; }
  if (text.length > 500) { tuContactError('Xabar 500 belgidan oshmasin'); if (ta) ta.focus(); return; }
  var btn = document.getElementById('tu-contact-send');
  if (ONLINE) {
    if (online.msgUnsupported) {
      tuContactError('Serverda xabarnoma moduli hali o‘rnatilmagan. supabase/patch_messages.sql ni ishga tushiring.');
      return;
    }
    if (online.msgSending) return;
    online.msgSending = true;
    if (btn) btn.disabled = true;
    window.AvtoZiyoOnline.call('api_staff_send_message', {
      p_token: online.token, p_user_id: tuModal.id, p_text: text
    }).then(function (res) {
      online.msgSending = false;
      if (btn) btn.disabled = false;
      if (!res) { tuContactError('Serverdan javob kelmadi'); return; }
      if (!res.ok) {
        if (res.code === 'AUTH' || res.code === 'FORBIDDEN') { onlineHandleBusinessFail(res); return; }
        tuContactError(onlineErrMsg(res.code, 'Xabarni yuborishda xatolik'));
        return;
      }
      closeTuModal();
      toast('Xabar saytga yuborildi: ' + u.name);
    }, function (err) {
      online.msgSending = false;
      if (btn) btn.disabled = false;
      if (onlineMissingAddressRpc(err)) {
        online.msgUnsupported = true;
        tuContactError('Serverda xabarnoma moduli hali o‘rnatilmagan. supabase/patch_messages.sql ni ishga tushiring.');
        return;
      }
      tuContactError(onlineErrorText(err, 'Xabarni yuborishda xatolik'));
    });
    return;
  }
  var st = getStudentData(u.id);
  var prev = st.notices;
  st.notices = normalizeNotices([{ id: newId('ntc_'), text: text, at: Date.now(), from: (ACTIVE && ACTIVE.name) || 'Ustoz' }].concat(st.notices || []));
  if (!saveDB()) {
    st.notices = prev;
    tuContactError('Saqlashda xatolik. Brauzer xotirasini tekshiring.');
    return;
  }
  closeTuModal();
  toast('Xabar talabaning saytiga yuborildi');
}
function openTuModal(mode, id) {
  var u = id ? userById(id) : null;
  if (id && !u) return;
  var isEdit = mode === 'edit';
  tuModal = { mode: mode, id: id || null, vipInit: isEdit && u ? vipDaysLeft(u) : 0 };
  var isTeacher = mode === 'new-teacher';
  var isAdmin = mode === 'new-admin';
  var role = u ? u.role : (isAdmin ? 'admin' : (isTeacher ? 'teacher' : 'student'));
  var title = isEdit ? 'Foydalanuvchini tahrirlash' : (isAdmin ? 'Yangi administrator' : (isTeacher ? 'Yangi ustoz' : 'Yangi foydalanuvchi'));
  var roleHtml;
  if (isAdmin || isTeacher) {
    roleHtml = '<select id="tu-f-role" disabled><option value="' + (isTeacher ? 'teacher' : 'admin') + '" selected>' + (isTeacher ? 'Ustoz' : 'Administrator') + '</option></select>';
  } else {
    roleHtml = '<select id="tu-f-role">' +
      '<option value="student"' + (role === 'student' ? ' selected' : '') + '>Talaba</option>' +
      '<option value="teacher"' + (role === 'teacher' ? ' selected' : '') + '>Ustoz</option>' +
      (isEdit ? '<option value="admin"' + (role === 'admin' ? ' selected' : '') + '>Administrator</option>' : '') +
    '</select>';
  }
  var fieldsHtml;
  if (mode === 'new-user') {
    fieldsHtml =
      '<input type="hidden" id="tu-f-id" value="">' +
      '<input type="hidden" id="tu-f-role" value="student">' +
      '<div class="reg-field"><label for="tu-f-name">F.I.O. *</label>' +
        '<div class="reg-control has-ico">' + ic('user', 'reg-ico') + '<input id="tu-f-name" type="text" placeholder="Ismingiz, familiyangiz" autocomplete="off"></div>' +
      '</div>' +
      '<div class="reg-field"><label for="tu-f-address">Manzil</label>' +
        '<div class="reg-control has-ico">' + ic('pin', 'reg-ico') + '<input id="tu-f-address" type="text" maxlength="200" placeholder="Viloyat, tuman, ko‘cha" autocomplete="off"></div>' +
      '</div>' +
      '<div class="reg-field"><label for="tu-f-phone">Telefon raqam *</label>' +
        '<div class="reg-control"><span class="reg-phone-prefix">+998</span><input id="tu-f-phone" class="tu-phone-local" type="tel" inputmode="numeric" placeholder="90 123 45 67" autocomplete="off"></div>' +
        '<p class="reg-hint">Login sifatida shu telefon raqam ishlatiladi.</p>' +
      '</div>' +
      '<div class="reg-field"><label for="tu-f-pass">Parol *</label>' +
        '<div class="reg-control has-ico">' + ic('lock', 'reg-ico') + '<input id="tu-f-pass" type="password" placeholder="Kamida 6 ta belgi" autocomplete="new-password">' +
          '<button type="button" class="pass-toggle" data-action="toggle-pass" data-target="tu-f-pass" aria-label="Parolni ko‘rsatish" aria-pressed="false">' + ic('eye') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="reg-field"><label for="tu-f-pass2">Parol (takror) *</label>' +
        '<div class="reg-control has-ico">' + ic('lock', 'reg-ico') + '<input id="tu-f-pass2" type="password" placeholder="Parolni qayta kiriting" autocomplete="new-password">' +
          '<button type="button" class="pass-toggle" data-action="toggle-pass" data-target="tu-f-pass2" aria-label="Parolni ko‘rsatish" aria-pressed="false">' + ic('eye') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="reg-field"><label for="tu-f-vip">VIP (kun)</label>' +
        '<div class="reg-control has-ico">' + ic('crown', 'reg-ico') + '<input id="tu-f-vip" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="0" autocomplete="off"></div>' +
        '<p class="reg-hint">0 qoldirsangiz — VIP berilmaydi. VIP faol bo‘lsa, urinishlar cheklanmaydi.</p>' +
      '</div>';
  } else {
    var vipEditField = isEdit ? '<div class="tu-field"><label for="tu-f-vip">VIP (kun)</label>' +
      '<input id="tu-f-vip" type="number" min="0" step="1" inputmode="numeric" value="' + vipDaysLeft(u) + '" autocomplete="off">' +
      '<small>0 — VIP o‘chiriladi. N kun — bugundan N kun VIP beriladi. Hozir: ' + vipDaysLeft(u) + ' kun.</small></div>' : '';
    fieldsHtml =
      '<input type="hidden" id="tu-f-id" value="' + esc(u ? u.id : '') + '">' +
      '<div class="tu-field"><label for="tu-f-name">Ism va familiya *</label>' +
        '<input id="tu-f-name" type="text" value="' + esc(u ? u.name : '') + '" placeholder="Masalan: Ali Valiyev" autocomplete="off"></div>' +
      '<div class="tu-field"><label for="tu-f-address">Manzil</label>' +
        '<input id="tu-f-address" type="text" maxlength="200" value="' + esc(u ? (u.address || '') : '') + '" placeholder="Viloyat, tuman, ko‘cha" autocomplete="off"></div>' +
      '<div class="tu-grid2">' +
        '<div class="tu-field"><label for="tu-f-phone">Telefon</label>' +
          '<input id="tu-f-phone" type="text" value="' + esc(u ? (u.phone || '') : '') + '" placeholder="+998 90 123 45 67" autocomplete="off"></div>' +
        '<div class="tu-field"><label for="tu-f-role">Rol *</label>' + roleHtml + '</div>' +
      '</div>' +
      '<div class="tu-grid2">' +
        '<div class="tu-field"><label for="tu-f-group">Guruh</label>' +
          '<input id="tu-f-group" type="text" value="' + esc(u ? (u.group || '') : '') + '" placeholder="Masalan: 1-guruh" autocomplete="off"></div>' +
        '<div class="tu-field"><label for="tu-f-login">Login *</label>' +
          '<input id="tu-f-login" type="text" value="' + esc(u ? (u.login || '') : '') + '" placeholder="kamida 3 belgi" autocomplete="off"></div>' +
      '</div>' +
      '<div class="tu-field"><label for="tu-f-pass">Parol' + (isEdit ? '' : ' *') + '</label>' +
        '<input id="tu-f-pass" type="password" value="" placeholder="' + (isEdit ? 'O‘zgartirmaslik uchun bo‘sh qoldiring' : 'kamida 4 belgi') + '" autocomplete="new-password">' +
        '<small>' + (isEdit ? 'Parolni o‘zgartirmaslik uchun bo‘sh qoldiring.' : (isTeacher ? 'Ustoz shu login va parol bilan asosiy saytga kirib, talabalar natijalarini kuzatadi.' : (isAdmin ? 'Administrator shu login va parol bilan admin panelga kiradi.' : 'Foydalanuvchi shu login va parol bilan saytga kiradi.'))) + '</small></div>' +
      vipEditField;
  }
  var html = '<div class="tu-modal-backdrop" data-tu-backdrop="1">' +
    '<div class="tu-modal" role="dialog" aria-modal="true" aria-labelledby="tu-modal-title">' +
      '<div class="tu-modal-head"><h3 id="tu-modal-title">' + title + '</h3>' +
        '<button type="button" class="tu-x" data-tu-close aria-label="Yopish">×</button></div>' +
      '<form class="tu-form" id="tu-user-form" novalidate>' +
        fieldsHtml +
        '<p class="tu-form-error" id="tu-f-error" hidden></p>' +
        '<div class="tu-modal-foot">' +
          (isEdit && u && u.role === 'student' ? '<button type="button" class="btn btn-danger btn-sm" data-tu-act="reset-user" data-id="' + esc(u.id) + '">' + ic('refresh') + ' Natijalarni tozalash</button>' : '') +
          '<span class="tu-spacer"></span>' +
          '<button type="button" class="btn btn-sm" data-tu-close>Bekor qilish</button>' +
          '<button type="submit" class="btn btn-primary btn-sm">' + ic('check') + ' Saqlash</button>' +
        '</div>' +
      '</form>' +
    '</div></div>';
  var root = ensureTuModalRoot();
  root.innerHTML = html;
  if (LANG === 'cyr') trSubtree(root);
  document.body.classList.add('tu-modal-open');
  var first = document.getElementById('tu-f-name');
  if (first) setTimeout(function () { try { first.focus(); first.select(); } catch (e) {} }, 20);
}
function saveTuUserForm() {
  tuFormError('');
  var id = tuVal('tu-f-id');
  var name = tuVal('tu-f-name');
  var roleEl = document.getElementById('tu-f-role');
  var role = roleEl ? String(roleEl.value || '') : 'student';
  var isRegLike = !id && tuModal && tuModal.mode === 'new-user';
  var phoneRaw = tuVal('tu-f-phone');
  var pass2El = document.getElementById('tu-f-pass2');
  var phone = isRegLike ? uzPhoneE164(phoneRaw) : phoneRaw;
  var address = tuVal('tu-f-address').slice(0, 200);
  var group = tuVal('tu-f-group');
  var loginEl = document.getElementById('tu-f-login');
  var login = isRegLike ? phone : (loginEl ? tuVal('tu-f-login') : phone);
  var passEl = document.getElementById('tu-f-pass');
  var pass = passEl ? String(passEl.value) : '';
  var vipEl = document.getElementById('tu-f-vip');
  var vipDays = 0;
  if (vipEl) {
    var vipRaw = String(vipEl.value == null ? '' : vipEl.value).trim();
    if (vipRaw === '') vipRaw = '0';
    if (!/^\d+$/.test(vipRaw)) { tuFormError('VIP kunni 0 yoki butun son sifatida kiriting'); vipEl.focus(); return; }
    vipDays = parseInt(vipRaw, 10);
    if (vipDays > 36500) { tuFormError('VIP kunlar soni juda katta (maksimal 36500)'); vipEl.focus(); return; }
  }

  if (!name) { tuFormError('Ism va familiyani kiriting'); tuFocus('tu-f-name'); return; }
  if (role !== 'student' && role !== 'teacher' && role !== 'admin') { tuFormError('Rolni tanlang'); return; }
  if (id && ACTIVE && ROLE === 'teacher' && id === ACTIVE.id && role !== 'teacher') { tuFormError('O‘z hisobingizning rolini o‘zgartira olmaysiz'); return; }
  if (isRegLike) {
    if (!phone) { tuFormError('Telefon raqamni to‘liq kiriting: +998 dan keyin 9 ta raqam'); tuFocus('tu-f-phone'); return; }
    if (pass.length < 6) { tuFormError('Parol kamida 6 belgidan iborat bo‘lsin'); if (passEl) passEl.focus(); return; }
    if (pass !== (pass2El ? String(pass2El.value) : '')) { tuFormError('Parollar mos kelmaydi'); if (pass2El) pass2El.focus(); return; }
    if (DB.users.some(function (x) { return phoneMatchKey(x.login) === phone || phoneMatchKey(x.phone) === phone; })) {
      tuFormError('Bu telefon raqam allaqachon ro‘yxatdan o‘tgan'); tuFocus('tu-f-phone'); return;
    }
  } else {
    if (login.length < 3) { tuFormError('Login kamida 3 belgidan iborat bo‘lsin'); tuFocus('tu-f-login'); return; }
    if (/\s/.test(login)) { tuFormError('Loginda bo‘sh joy bo‘lmasin'); tuFocus('tu-f-login'); return; }
    if (!id && pass.length < 4) { tuFormError('Parol kamida 4 belgidan iborat bo‘lsin'); if (passEl) passEl.focus(); return; }
    if (id && pass && pass.length < 4) { tuFormError('Yangi parol kamida 4 belgidan iborat bo‘lsin'); if (passEl) passEl.focus(); return; }
    if (DB.users.some(function (x) { return x.id !== id && String(x.login || '').toLowerCase() === login.toLowerCase(); })) {
      tuFormError('Bu login allaqachon band. Boshqa login tanlang.'); tuFocus('tu-f-login'); return;
    }
  }

  if (ONLINE) {
    if (online.userSaving) return;
    online.userSaving = true;
    var formEl = document.getElementById('tu-user-form');
    var submitBtn = formEl ? formEl.querySelector('button[type="submit"]') : null;
    if (submitBtn) submitBtn.disabled = true;
    onlineCallWithAddress('api_staff_save_user', {
      p_token: online.token,
      p_id: id || null,
      p_name: name,
      p_phone: phone,
      p_login: login,
      p_role: role,
      p_group: group,
      p_password: pass || null,
      p_vip_days: vipEl ? vipDays : null,
      p_address: address
    }).then(function (res) {
      online.userSaving = false;
      if (submitBtn) submitBtn.disabled = false;
      if (!res) { tuFormError('Serverdan javob kelmadi'); return; }
      if (!res.ok) {
        if (res.code === 'AUTH' || res.code === 'FORBIDDEN') { onlineHandleBusinessFail(res); return; }
        tuFormError(onlineErrMsg(res.code, 'Saqlashda xatolik'));
        return;
      }
      var mapped = mapProfile(res.user);
      if (online.addressUnsupported && !mapped.address) mapped.address = address;
      upsertLocalUser(mapped);
      if (mapped.role === 'student' && !DB.data[mapped.id]) DB.data[mapped.id] = emptyStore();
      if (ACTIVE && ACTIVE.id === mapped.id) ACTIVE = userById(mapped.id) || ACTIVE;
      cacheDB();
      toast(res.created ? (mapped.role === 'admin' ? 'Administrator qo‘shildi' : (mapped.role === 'teacher' ? 'Ustoz qo‘shildi' : 'Foydalanuvchi qo‘shildi' + (vipDaysLeft(mapped) > 0 ? ' · VIP ' + vipDaysLeft(mapped) + ' kun' : ''))) : 'Saqlandi');
      closeTuModal();
      renderNav();
      refreshStaffAfterUserChange();
    }, function (err) {
      online.userSaving = false;
      if (submitBtn) submitBtn.disabled = false;
      tuFormError(onlineErrorText(err, 'Saqlashda xatolik'));
    });
    return;
  }

  if (id) {
    var u = userById(id);
    if (!u) { closeTuModal(); return; }
    var oldRole = u.role, oldBlocked = !!u.blocked;
    if (oldRole === 'admin' && role !== 'admin') {
      var otherAdmins = DB.users.filter(function (x) { return x.role === 'admin' && x.id !== id; }).length;
      if (!oldBlocked && tuActiveAdminsExcluding(id) === 0) { tuFormError('Kamida bitta faol administrator qolishi kerak'); return; }
      if (otherAdmins === 0) { tuFormError('Kamida bitta administrator qolishi kerak'); return; }
    }
    var prev = { name: u.name, phone: u.phone, address: u.address || '', role: u.role, group: u.group, login: u.login, password: u.password, vipUntil: u.vipUntil || 0 };
    var prevData = Object.prototype.hasOwnProperty.call(DB.data, id) ? DB.data[id] : undefined;
    var createdData = false;
    u.name = name;
    u.phone = phone;
    u.address = address;
    u.role = role;
    u.group = (role === 'student' || role === 'teacher') ? group : '';
    u.login = login;
    if (pass) u.password = PASS.hash(pass);
    if (vipEl) {
      var vipInit = tuModal && typeof tuModal.vipInit === 'number' ? tuModal.vipInit : vipDaysLeft(u);
      if (vipDays !== vipInit) u.vipUntil = vipDays > 0 ? Date.now() + vipDays * TU_DAY : 0;
    }
    if (role === 'student' && oldRole !== 'student' && !DB.data[id]) { DB.data[id] = emptyStore(); createdData = true; }
    if (!saveDB()) {
      u.name = prev.name; u.phone = prev.phone; u.address = prev.address; u.role = prev.role; u.group = prev.group; u.login = prev.login; u.password = prev.password; u.vipUntil = prev.vipUntil;
      if (createdData || prevData === undefined) delete DB.data[id];
      return;
    }
    if (ACTIVE && u.id === ACTIVE.id) ACTIVE = u;
    toast('Saqlandi');
    closeTuModal();
    renderNav();
    refreshStaffAfterUserChange();
    return;
  }
  var nu = {
    id: newId(role === 'student' ? 'stu_' : (role === 'teacher' ? 'tea_' : 'adm_')),
    name: name, role: role, group: (role === 'student' || role === 'teacher') ? group : '',
    login: login, password: PASS.hash(pass), phone: phone, address: address,
    paymentStatus: 'unpaid', paymentLeft: 0, created: Date.now(),
    vipUntil: vipDays > 0 ? Date.now() + vipDays * TU_DAY : 0,
    attemptsUsed: 0, blocked: false, lastSeen: 0
  };
  DB.users.push(nu);
  var createdNewData = false;
  if (role === 'student') { DB.data[nu.id] = emptyStore(); createdNewData = true; }
  if (!saveDB()) {
    DB.users = DB.users.filter(function (x) { return x.id !== nu.id; });
    if (createdNewData) delete DB.data[nu.id];
    return;
  }
  toast(role === 'admin' ? 'Administrator qo‘shildi' : (role === 'teacher' ? 'Ustoz qo‘shildi' : 'Foydalanuvchi qo‘shildi' + (vipDays > 0 ? ' · VIP ' + vipDays + ' kun' : '')));
  closeTuModal();
  refreshStaffAfterUserChange();
}
function tuToggleBlock(id) {
  var u = userById(id);
  if (!u) return;
  var willBlock = !u.blocked;
  if (willBlock && ACTIVE && u.id === ACTIVE.id) { toast('O‘z hisobingizni bloklay olmaysiz'); return; }
  if (willBlock && u.role === 'admin' && !u.blocked && tuActiveAdminsExcluding(id) === 0) { toast('Kamida bitta faol administrator qolishi kerak'); return; }
  if (willBlock && !askConfirm('«' + u.name + '» bloklansinmi? U saytga kira olmaydi.')) return;
  if (ONLINE) {
    onlineStaffCall('api_staff_set_blocked', { p_id: id, p_blocked: willBlock }).then(function (res) {
      if (!res || !res.user) return;
      upsertLocalUser(mapProfile(res.user));
      cacheDB();
      toast(willBlock ? 'Foydalanuvchi bloklandi' : 'Blokdan chiqarildi');
      tuRefreshUsers();
    });
    return;
  }
  u.blocked = willBlock;
  if (!saveDB()) { u.blocked = !willBlock; return; }
  toast(willBlock ? 'Foydalanuvchi bloklandi' : 'Blokdan chiqarildi');
  tuRefreshUsers();
}
function tuAddVip(id, days) {
  var u = userById(id);
  if (!u) return;
  var prevVip = u.vipUntil || 0;
  var base = Math.max(Date.now(), prevVip);
  if (ONLINE) {
    onlineStaffCall('api_staff_add_vip', { p_id: id, p_days: days }).then(function (res) {
      if (!res || !res.user) return;
      var mapped = mapProfile(res.user);
      upsertLocalUser(mapped);
      cacheDB();
      toast(mapped.name + ': VIP +' + days + ' kun (jami ' + vipDaysLeft(mapped) + ' kun qoldi)');
      tuRefreshUsers();
    });
    return;
  }
  u.vipUntil = base + days * TU_DAY;
  if (!saveDB()) { u.vipUntil = prevVip; return; }
  toast(u.name + ': VIP +' + days + ' kun (jami ' + vipDaysLeft(u) + ' kun qoldi)');
  tuRefreshUsers();
}
function tuClearVip(id) {
  var u = userById(id);
  if (!u) return;
  if (!u.vipUntil) { toast('Bu foydalanuvchida VIP yo‘q'); return; }
  if (ONLINE) {
    if (vipDaysLeft(u) <= 0) { toast('Bu foydalanuvchida VIP yo‘q'); return; }
    onlineStaffCall('api_staff_clear_vip', { p_id: id }).then(function (res) {
      if (!res || !res.user) return;
      upsertLocalUser(mapProfile(res.user));
      cacheDB();
      toast('VIP olib tashlandi');
      tuRefreshUsers();
    });
    return;
  }
  var prevVip = u.vipUntil;
  u.vipUntil = 0;
  if (!saveDB()) { u.vipUntil = prevVip; return; }
  toast('VIP olib tashlandi');
  tuRefreshUsers();
}
function tuDeleteUser(id) {
  var u = userById(id);
  if (!u) return;
  if (ACTIVE && u.id === ACTIVE.id) { toast('O‘z hisobingizni o‘chira olmaysiz'); return; }
  if (u.role === 'admin' && !u.blocked && tuActiveAdminsExcluding(id) === 0) { toast('Kamida bitta faol administrator qolishi kerak'); return; }
  if (u.role === 'admin' && DB.users.filter(function (x) { return x.role === 'admin'; }).length <= 1) { toast('Kamida bitta administrator qolishi kerak'); return; }
  if (!askConfirm('«' + u.name + '» o‘chirilsinmi? Uning natijalari ham o‘chiriladi.')) return;
  if (ONLINE) {
    onlineStaffCall('api_staff_delete_user', { p_id: id }).then(function (res) {
      if (!res) return;
      DB.users = DB.users.filter(function (x) { return x.id !== id; });
      delete DB.data[id];
      cacheDB();
      toast('O‘chirildi');
      tuRefreshUsers();
    });
    return;
  }
  var idx = DB.users.indexOf(u);
  var hadData = Object.prototype.hasOwnProperty.call(DB.data, id);
  var oldData = DB.data[id];
  DB.users.splice(idx, 1);
  delete DB.data[id];
  if (!saveDB()) {
    DB.users.splice(idx, 0, u);
    if (hadData) DB.data[id] = oldData;
    return;
  }
  toast('O‘chirildi');
  tuRefreshUsers();
}
function tuResetUser(id) {
  var u = userById(id);
  if (!u) return;
  if (!askConfirm('«' + u.name + '» natijalari va progressi tozalansinmi?')) return;
  if (ONLINE) {
    onlineStaffCall('api_staff_reset_user', { p_id: id }).then(function (res) {
      if (!res) return;
      DB.data[id] = emptyStore();
      cacheDB();
      toast('Natijalar tozalandi');
      closeTuModal();
      tuRefreshUsers();
    });
    return;
  }
  var hadData = Object.prototype.hasOwnProperty.call(DB.data, id);
  var oldData = DB.data[id];
  DB.data[id] = emptyStore();
  if (!saveDB()) {
    if (hadData) DB.data[id] = oldData; else delete DB.data[id];
    return;
  }
  toast('Natijalar tozalandi');
  closeTuModal();
  tuRefreshUsers();
}

/* ---------- Ustoz > Mavzular ---------- */
function topicSelectHtml(currentTid) {
  return TOPIC_SEC.items.map(function (it) {
    return '<option value="' + esc(it.id) + '"' + (it.id === currentTid ? ' selected' : '') + '>' +
      esc(it.name) + ' (' + it.qs.length + ' ta savol)</option>';
  }).join('');
}
function topicFlagsHtml(tid) {
  var stats = topicMoveStats(), inn = stats.inn[tid] || 0, out = stats.out[tid] || 0, cin = stats.copyIn[tid] || 0;
  var customOrder = !!(DB.topicQOrder && Array.isArray(DB.topicQOrder[tid]) && DB.topicQOrder[tid].length);
  return (isCustomTopic(tid) ? '<span class="chip acc">yangi mavzu</span>' : '') +
    (isTopicEdited(tid) ? '<span class="chip acc">nomi tahrirlangan</span>' : '') +
    (inn ? '<span class="chip warn">+' + inn + ' kirgan</span>' : '') +
    (out ? '<span class="chip">−' + out + ' chiqqan</span>' : '') +
    (cin ? '<span class="chip copy">+' + cin + ' nusxa</span>' : '') +
    (customOrder ? '<span class="chip acc">tartib qo‘lda</span>' : '');
}
var TOPIC_CONFIRMED_KEY = 'avtoziyo_topics_confirmed_v1';
function topicChangeSignature() {
  var m = {}, c = {}, q = {}, i;
  Object.keys(MOVES).sort().forEach(function (k) { m[k] = MOVES[k]; });
  Object.keys(COPIES).sort().forEach(function (k) { c[k] = COPIES[k].slice().sort(); });
  Object.keys(DB.topicQOrder || {}).sort().forEach(function (k) { q[k] = DB.topicQOrder[k].slice(); });
  return JSON.stringify({
    m: m, c: c,
    t: (DB.topicOrder || []).slice(),
    q: q,
    r: (DB.removedTopics || []).slice()
  });
}
function isTopicChangesConfirmed() {
  try { return localStorage.getItem(TOPIC_CONFIRMED_KEY) === topicChangeSignature(); }
  catch (e) { return false; }
}
function confirmTopicChanges() {
  try { localStorage.setItem(TOPIC_CONFIRMED_KEY, topicChangeSignature()); }
  catch (e) {}
}
function clearTopicChangesConfirmed() {
  try { localStorage.removeItem(TOPIC_CONFIRMED_KEY); }
  catch (e) {}
}
function resetMovesBtnHtml(total) {
  if (!total || isTopicChangesConfirmed()) return '';
  return '<span class="reset-moves-actions">' +
    '<button type="button" class="btn btn-sm btn-danger" data-action="t-reset-moves" title="Barcha mavzular va savollar o‘zgarishlarini asl holatiga qaytarish">' + ic('refresh') + ' Barcha o‘zgarishlarni bekor qilish (' + total + ')</button>' +
    '<button type="button" class="btn btn-sm btn-ok" data-action="t-confirm-moves" title="Hozirgi o‘zgarishlarni tasdiqlash">' + ic('check') + ' Tasdiqlash</button>' +
  '</span>';
}
function syncTeacherTopicChrome(tid) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') return;
  var it = meta.item;
  var sub = document.getElementById('t-topic-sub');
  if (sub) sub.textContent = T(it.qs.length + ' ta savol · ↑ ↓ bilan suring, «Belgilash» orqali kerakli joyga qo‘ying yoki boshqa mavzuga o‘tkazing');
  var flags = document.getElementById('t-topic-flags');
  if (flags) setHtml(flags, topicFlagsHtml(tid));
  var list = document.getElementById('t-item-list');
  if (list) setHtml(list, teacherTopicListHtml(tid));
}
function syncTeacherTopicsChrome() {
  var stats = topicMoveStats();
  var tc = document.getElementById('t-topics-count');
  if (tc && TOPIC_SEC) tc.textContent = TOPIC_SEC.items.length;
  var b = document.getElementById('t-moved-stat');
  if (b) b.textContent = stats.total;
  var c = document.getElementById('t-copied-stat');
  if (c) c.textContent = stats.copies;
  var ad = document.getElementById('t-added-stat');
  if (ad) ad.textContent = stats.added;
  var cts = document.getElementById('t-custom-topics-stat');
  if (cts) cts.textContent = stats.customTopics;
  var slot = document.getElementById('t-topics-reset-slot');
  if (slot) setHtml(slot, resetMovesBtnHtml(stats.changes));
}
function afterTopicMove(qid) {
  var h = location.hash || '';
  if (h.indexOf('#/t/q/') === 0) { renderTeacherQuestion(qid); return; }
  if (h.indexOf('#/t/topics/') === 0 && curTeacherTopic) { syncTeacherTopicChrome(curTeacherTopic); return; }
  var box = document.getElementById('t-topic-results');
  if (box) setHtml(box, teacherTopicsBodyHtml());
  syncTeacherTopicsChrome();
}
function clearQuestionPick() { pickQid = null; pickTid = null; }
function questionPickActive(tid) {
  if (!pickQid || pickTid !== tid) return false;
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3' || !meta.item || meta.item.qs.indexOf(pickQid) < 0) {
    if (pickTid === tid) clearQuestionPick();
    return false;
  }
  return true;
}
function shortQuestionText(qid, max) {
  var r = Q[qid], t = r ? String(r[0] == null ? '' : r[0]).replace(/\s+/g, ' ').trim() : '';
  if (!t) t = 'Savol #' + qid;
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}
function questionPickBarHtml(tid) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') return '';
  var it = meta.item, total = it.qs.length, idx = it.qs.indexOf(pickQid);
  if (idx < 0) return '';
  var opts = '';
  for (var i = 0; i < total; i++) {
    var extra = i === 0 ? ' · eng boshiga' : (i === total - 1 ? ' · eng oxiri' : '');
    if (i === idx) extra += extra ? ' (hozir)' : ' · hozir shu yerda';
    opts += '<option value="' + (i + 1) + '"' + (i === idx ? ' selected' : '') + '>' + (i + 1) + '-o‘rin' + extra + '</option>';
  }
  return '<div class="tq-pick-bar" id="tq-pick-bar" role="region" aria-label="Belgilangan savolni boshqa joyga qo‘yish">' +
    '<div class="tq-pick-info">' +
      '<span class="tq-pick-badge">' + ic('grip') + ' Belgilangan savol</span>' +
      '<span class="tq-pick-text"><b>' + (idx + 1) + '-o‘rin</b> · Savol #' + esc(pickQid) + ' — ' + esc(shortQuestionText(pickQid, 95)) + '</span>' +
    '</div>' +
    '<div class="tq-pick-controls">' +
      '<label class="tq-pick-pos-label" for="tq-pick-pos">Qo‘yish joyi:</label>' +
      '<select id="tq-pick-pos" class="select tq-pick-pos" aria-label="Yangi o‘rin">' + opts + '</select>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="t-q-place-pos" data-tid="' + esc(tid) + '">' + ic('check') + ' Qo‘yish</button>' +
      '<button type="button" class="btn btn-sm" data-action="t-q-unpick">' + ic('x') + ' Bekor qilish</button>' +
    '</div>' +
    '<div class="tq-pick-hint">Ro‘yxatdan kerakli savolni topib, uning oldidagi <b>«Shu yerga qo‘yish»</b> tugmasini bossangiz, belgilangan savol o‘sha savolning roppa-rosiga oldiga qo‘yiladi. Yoki yuqoridagi ro‘yxatdan o‘rin raqamini tanlab «Qo‘yish» tugmasini bosing.</div>' +
  '</div>';
}
function teacherQuestionCardHtml(qid, curTid, index, terms, pickable) {
  var r = Q[qid];
  var cm = ITEM[curTid];
  var cur = cm && cm.sec === 'topics3' ? cm.item : currentTopicOf(qid);
  if (!r || !cur) return '';
  var moved = MOVES[qid] === cur.id;
  var copied = isCopyIn(qid, cur.id);
  var custom = isCustomQuestion(qid);
  var qpos = cur.qs.indexOf(qid), qtotal = cur.qs.length;
  var canUp = qpos > 0, canDown = qpos >= 0 && qpos < qtotal - 1;
  var pickOn = !!(pickable && pickTid === cur.id && pickQid && cur.qs.indexOf(pickQid) >= 0);
  var isPicked = pickOn && pickQid === qid;
  var canPlaceHere = pickOn && !isPicked;
  var origMeta = ITEM[ORIG_TOPIC_OF[qid]];
  var orig = origMeta ? origMeta.item : null;
  var correct = r[2], img = r[3];
  var opts = r[1].map(function (o, j) {
    return '<div class="opt' + (j === correct ? ' right' : '') + '">' +
      '<span class="letter">' + 'ABCDE'[j] + '</span><span>' + esc(o) + '</span>' +
      (j === correct ? '<span class="q-correct-tag">To‘g‘ri javob</span>' : '') + '</div>';
  }).join('');
  return '<article class="tq-card' + (moved ? ' moved' : (copied ? ' copied' : '')) + (isPicked ? ' picked' : '') + '" data-qcard="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' +
    '<div class="tq-head">' +
      '<span class="tq-id">' + (index == null ? '#' + esc(qid) : index) + '</span>' +
      '<div class="tq-head-meta">' +
        '<span class="chip">Savol #' + esc(qid) + '</span>' +
        '<span class="chip acc">' + esc(cur.name) + '</span>' +
        (moved && orig ? '<span class="chip warn">ko‘chirilgan · asli: ' + esc(orig.name) + '</span>' : '') +
        (copied && orig ? '<span class="chip copy">nusxa · asli: ' + esc(orig.name) + '</span>' : '') +
        (custom ? '<span class="chip ok">yangi savol</span>' : '') +
        (isQuestionEdited(qid) ? '<span class="chip acc">tahrirlangan</span>' : '') +
        (img ? '<span class="chip">rasmli</span>' : '') +
      '</div>' +
      '<div class="tq-order-btns">' +
        (pickable ? (isPicked
          ? '<button type="button" class="btn btn-sm tq-picked-btn" data-action="t-q-unpick" title="Belgilashni bekor qilish">' + ic('x') + ' Belgilangan</button>'
          : (canPlaceHere
            ? '<button type="button" class="btn btn-primary btn-sm tq-place-btn" data-action="t-q-place-here" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '" title="Belgilangan savolni shu savolning oldiga qo‘yish">↧ Shu yerga qo‘yish</button>'
            : '<button type="button" class="btn btn-sm tq-pick-btn" data-action="t-q-pick" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '" title="Savolni belgilab, keyin kerakli joyga qo‘yish">' + ic('grip') + ' Belgilash</button>')) : '') +
        '<button type="button" class="t-order-btn" data-action="t-q-up" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '" title="Yuqoriga" aria-label="Yuqoriga"' + (canUp ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" class="t-order-btn" data-action="t-q-down" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '" title="Pastga" aria-label="Pastga"' + (canDown ? '' : ' disabled') + '>↓</button>' +
      '</div>' +
    '</div>' +
    '<div class="tq-question">' + ((terms && terms.length) ? hl(r[0], terms) : esc(r[0])) + '</div>' +
    (img ? '<div class="q-img tq-q-img"><img src="' + esc(img) + '" alt="Savol rasmi" loading="lazy" onerror="this.parentNode.classList.add(\'img-fail\');this.remove()"></div>' : '') +
    '<div class="opts static compact">' + opts + '</div>' +
    '<div class="tq-move-row">' +
      '<a class="btn btn-sm" href="#/t/q/' + esc(qid) + '/edit">' + ic('edit') + ' Tahrirlash</a>' +
      '<button type="button" class="btn btn-sm tq-img-btn" data-action="t-q-img" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '" title="Savol rasmini almashtirish">' + ic('image') + (img ? ' Rasmni almashtirish' : ' Rasm qo‘shish') + '</button>' +
      '<span class="tq-move-label">Mavzuni almashtirish:</span>' +
      '<select class="select t-move-select" data-qid="' + esc(qid) + '" aria-label="Savol mavzusi">' + topicSelectHtml(cur.id) + '</select>' +
      '<button type="button" class="btn btn-copy btn-sm" data-action="t-copy-q" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('plus') + ' Nusxalash</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="t-move-q" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('arrow') + ' O‘tkazish</button>' +
      (moved ? '<button type="button" class="btn btn-sm" data-action="t-reset-q" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('refresh') + ' Asl mavzuga qaytarish</button>' : '') +
      (copied ? '<button type="button" class="btn btn-sm" data-action="t-remove-copy" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('x') + ' Nusxani olib tashlash</button>' : '') +
      (custom ? '<button type="button" class="btn btn-sm btn-danger" data-action="t-del-custom-q" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('trash') + ' O‘chirish</button>' : '') +
    '</div>' +
  '</article>';
}
function clearTopicPick() { pickTopicId = null; }
function topicExists(tid) {
  if (!tid || !TOPIC_SEC) return false;
  for (var k = 0; k < TOPIC_SEC.items.length; k++) { if (TOPIC_SEC.items[k].id === tid) return true; }
  return false;
}
function topicPickActive() {
  if (!pickTopicId) return false;
  if (!topicExists(pickTopicId)) { pickTopicId = null; return false; }
  return true;
}
function topicPickBtnHtml(tid) {
  if (!topicPickActive()) {
    return '<button type="button" class="btn btn-sm tq-pick-btn" data-action="t-topic-pick" data-tid="' + esc(tid) + '" title="Mavzuni belgilab, keyin kerakli joyga qo‘yish">' + ic('grip') + ' Belgilash</button>';
  }
  if (tid === pickTopicId) {
    return '<button type="button" class="btn btn-sm tq-picked-btn" data-action="t-topic-unpick" title="Belgilashni bekor qilish">' + ic('x') + ' Belgilangan</button>';
  }
  return '<button type="button" class="btn btn-primary btn-sm tq-place-btn" data-action="t-topic-place-here" data-tid="' + esc(tid) + '" title="Belgilangan mavzuni shu mavzuning oldiga qo‘yish">↧ Shu yerga qo‘yish</button>';
}
function topicPickBarHtml() {
  if (!TOPIC_SEC || !topicPickActive()) return '';
  var items = TOPIC_SEC.items, total = items.length, idx = -1;
  for (var k = 0; k < total; k++) { if (items[k].id === pickTopicId) { idx = k; break; } }
  if (idx < 0) return '';
  var opts = '';
  for (var i = 0; i < total; i++) {
    var extra = i === 0 ? ' · eng boshiga' : (i === total - 1 ? ' · eng oxiri' : '');
    if (i === idx) extra += extra ? ' (hozir)' : ' · hozir shu yerda';
    opts += '<option value="' + (i + 1) + '"' + (i === idx ? ' selected' : '') + '>' + (i + 1) + '-o‘rin' + extra + '</option>';
  }
  return '<div class="tq-pick-bar tp-pick-bar" id="t-topic-pick-bar" role="region" aria-label="Belgilangan mavzuni boshqa joyga qo‘yish">' +
    '<div class="tq-pick-info">' +
      '<span class="tq-pick-badge">' + ic('grip') + ' Belgilangan mavzu</span>' +
      '<span class="tq-pick-text"><b>' + (idx + 1) + '-o‘rin</b> · ' + esc(items[idx].name) + '</span>' +
    '</div>' +
    '<div class="tq-pick-controls">' +
      '<label class="tq-pick-pos-label" for="t-topic-pick-pos">Qo‘yish joyi:</label>' +
      '<select id="t-topic-pick-pos" class="select tq-pick-pos" aria-label="Mavzuning yangi o‘rni">' + opts + '</select>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="t-topic-place-pos">' + ic('check') + ' Qo‘yish</button>' +
      '<button type="button" class="btn btn-sm" data-action="t-topic-unpick">' + ic('x') + ' Bekor qilish</button>' +
    '</div>' +
    '<div class="tq-pick-hint">Ro‘yxatdan kerakli mavzuni topib, uning oldidagi <b>«Shu yerga qo‘yish»</b> tugmasini bossangiz, belgilangan mavzu o‘sha mavzuning roppa-rosiga oldiga qo‘yiladi. Yoki yuqoridagi ro‘yxatdan o‘rin raqamini tanlab «Qo‘yish» tugmasini bosing.</div>' +
  '</div>';
}
function refreshTeacherTopicsList() {
  var root = document.getElementById('t-topic-results');
  if (root) setHtml(root, teacherTopicsBodyHtml());
  syncTeacherTopicsChrome();
}
function teacherTopicsBodyHtml() {
  var q = norm(teacherTopicQ).trim();
  if (q) {
    var terms = q.split(/\s+/).filter(Boolean), hits = [];
    TOPIC_SEC.items.forEach(function (it) {
      it.qs.forEach(function (qid) {
        var r = Q[qid], n = norm(r[0] + ' ' + r[1].join(' ')), ok = true;
        terms.forEach(function (t) { if (n.indexOf(t) < 0) ok = false; });
        if (ok) hits.push({ qid: qid, it: it });
      });
    });
    if (!hits.length) return '<p class="ph">Savol topilmadi. Boshqa so‘z bilan qidirib ko‘ring.</p>';
    var shown = hits.slice(0, 50);
    return '<div class="search-meta"><span><b>' + hits.length + '</b> ta savol topildi</span>' +
      (hits.length > 50 ? '<span>Birinchi 50 tasi ko‘rsatilgan</span>' : '') + '</div>' +
      '<div class="tq-list">' + shown.map(function (x) {
        return teacherQuestionCardHtml(x.qid, x.it.id, null, terms);
      }).join('') + '</div>';
  }
  var stats = topicMoveStats();
  var pickOn = topicPickActive();
  var topicTotal = TOPIC_SEC.items.length;
  if (!topicTotal) return '<p class="ph">Hozircha mavzu yo‘q. «Yangi mavzu» tugmasi orqali yangi mavzu qo‘shing yoki olib tashlangan asosiy mavzularni «Barcha o‘zgarishlarni bekor qilish» orqali qaytaring.</p>';
  var h = topicPickBarHtml() + '<div class="cards">';
  TOPIC_SEC.items.forEach(function (it, i) {
    var isPicked = pickOn && pickTopicId === it.id;
    var inn = stats.inn[it.id] || 0, out = stats.out[it.id] || 0, cin = stats.copyIn[it.id] || 0;
    var customOrder = !!(DB.topicQOrder && Array.isArray(DB.topicQOrder[it.id]) && DB.topicQOrder[it.id].length);
    var fp = [];
    if (inn) fp.push('+' + inn + ' kirgan');
    if (out) fp.push('−' + out + ' chiqqan');
    if (cin) fp.push('+' + cin + ' nusxa');
    if (customOrder) fp.push('tartib qo‘lda');
    if (isTopicEdited(it.id)) fp.push('nomi tahrirlangan');
    var ct = isCustomTopic(it.id);
    var flags = fp.length ? fp.join(' · ') : (ct ? 'Ustoz qo‘shgan mavzu' : 'O‘zgarishsiz');
    h += '<div class="card topic-card' + (isPicked ? ' picked' : '') + (ct ? ' custom-topic' : '') + '" data-tid="' + esc(it.id) + '">' +
      '<button type="button" class="topic-open" data-action="t-open-topic" data-tid="' + esc(it.id) + '">' +
        '<div class="topic-top"><span class="item-no">' + (i + 1) + '</span>' +
          '<span class="topic-chips"><span class="chip">' + it.qs.length + ' ta savol</span>' +
          (ct ? '<span class="chip acc">yangi mavzu</span>' : '') + '</span></div>' +
        '<h3>' + esc(it.name) + '</h3>' +
      '</button>' +
      '<div class="card-foot"><span>' + flags + '</span>' +
        '<div class="topic-order-actions">' +
          topicPickBtnHtml(it.id) +
          '<a class="t-order-btn" href="#/t/topics/' + esc(it.id) + '/edit" title="Mavzu nomini tahrirlash" aria-label="Mavzu nomini tahrirlash">' + ic('edit') + '</a>' +
          '<button type="button" class="t-order-btn" data-action="t-topic-up" data-tid="' + esc(it.id) + '" title="Yuqoriga" aria-label="Mavzuni yuqoriga"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="t-order-btn" data-action="t-topic-down" data-tid="' + esc(it.id) + '" title="Pastga" aria-label="Mavzuni pastga"' + (i >= topicTotal - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" class="topic-go" data-action="t-open-topic" data-tid="' + esc(it.id) + '">Savollar →</button>' +
          '<button type="button" class="t-order-btn t-topic-del" data-action="t-del-topic" data-tid="' + esc(it.id) + '" title="' + (ct ? 'Mavzuni o‘chirish' : 'Mavzuni ro‘yxatdan olib tashlash') + '" aria-label="Mavzuni o‘chirish">' + ic('trash') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  });
  return h + '</div>' +
    (pickOn ? '<div class="tq-place-end"><button type="button" class="btn tq-place-end-btn" data-action="t-topic-place-end">↧ Belgilangan mavzuni eng oxiriga qo‘yish</button></div>' : '');
}
function renderTeacherTopics() {
  activeView = 'teacher'; setNav('t-topics');
  teacherTopicQ = '';
  curTeacherTopic = null;
  var stats = topicMoveStats();
  setHtml(app, '<div class="page-head"><div><h1>Mavzular</h1>' +
      '<div class="sub">Mavzularni ↑ ↓ bilan suring yoki «Belgilash» orqali kerakli joyga qo‘ying, yangi mavzu qo‘shing yoki keraksizini o‘chiring; savollarni tahrirlang, rasmni almashtiring, boshqa mavzuga o‘tkazing yoki nusxalang. O‘zgartirishlar avtomatik saqlanadi.</div></div>' +
      '<div class="teacher-head-actions"><a class="btn" href="#/t/new-topic">' + ic('plus') + ' Yangi mavzu</a>' +
      '<a class="btn btn-primary" href="#/t/new">' + ic('plus') + ' Yangi savol</a>' +
      '<span id="t-topics-reset-slot">' + resetMovesBtnHtml(stats.changes) + '</span></div>' +
    '</div>' +
    '<div class="stats-grid">' +
      '<div class="stat-box"><b id="t-topics-count">' + TOPIC_SEC.items.length + '</b><span>mavzu</span></div>' +
      '<div class="stat-box"><b id="t-custom-topics-stat">' + stats.customTopics + '</b><span>yangi mavzu</span></div>' +
      '<div class="stat-box"><b>' + ((DATA.meta && DATA.meta.total) || ALL_IDS.length) + '</b><span>savol</span></div>' +
      '<div class="stat-box"><b id="t-added-stat">' + stats.added + '</b><span>qo‘shilgan savol</span></div>' +
      '<div class="stat-box"><b id="t-moved-stat">' + stats.total + '</b><span>ko‘chirilgan savol</span></div>' +
      '<div class="stat-box"><b id="t-copied-stat">' + stats.copies + '</b><span>nusxalangan savol</span></div>' +
    '</div>' +
    '<div class="toolbar"><div class="searchbox">' + ic('search') +
      '<input id="t-topic-q" class="input" type="search" placeholder="Savol matni bo‘yicha qidirish..." value="' + esc(teacherTopicQ) + '" autocomplete="off"></div></div>' +
    '<div id="t-topic-results">' + teacherTopicsBodyHtml() + '</div>');
}
function teacherTopicListHtml(tid) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') return '<p class="ph">Mavzu topilmadi.</p>';
  var it = meta.item, total = it.qs.length;
  var f = norm(teacherTopicFilter).trim(), terms = f.split(/\s+/).filter(Boolean);
  var pickOn = questionPickActive(tid);
  var cards = [];
  it.qs.forEach(function (qid, i) {
    var r = Q[qid], n = norm(r[0] + ' ' + r[1].join(' ')), ok = true;
    terms.forEach(function (t) { if (n.indexOf(t) < 0) ok = false; });
    if (!ok) return;
    cards.push(teacherQuestionCardHtml(qid, tid, i + 1, terms, true));
  });
  var bar = pickOn ? questionPickBarHtml(tid) : '';
  if (!cards.length) return bar + '<p class="ph">' + (total === 0 ? (isCustomTopic(tid) ? 'Bu mavzuda hozir savol yo‘q — «Shu mavzuga savol qo‘shish» orqali yangi savol qo‘shing.' : 'Bu mavzuda hozir savol yo‘q — barchasi boshqa mavzuga o‘tkazilgan.') : 'Savol topilmadi.') + '</p>';
  var hint = pickOn
    ? 'Belgilangan savolni kerakli joyga qo‘yish uchun o‘sha savol oldidagi «Shu yerga qo‘yish» tugmasini bosing'
    : 'Savolni «Belgilash» tugmasi bilan belgilab, kerakli joyga qo‘yish yoki mavzusini almashtirish mumkin';
  return bar + '<div class="search-meta"><span><b>' + cards.length + '</b> ta savol' + (f ? ' (jami ' + total + ')' : '') + '</span>' +
    '<span>' + hint + '</span></div>' +
    '<div class="tq-list">' + cards.join('') + '</div>' +
    (pickOn ? '<div class="tq-place-end"><button type="button" class="btn tq-place-end-btn" data-action="t-q-place-end" data-tid="' + esc(tid) + '">↧ Belgilangan savolni eng oxiriga qo‘yish</button></div>' : '');
}
function renderTeacherTopic(tid) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') { location.replace('#/t/topics'); return; }
  if (pickQid && pickTid !== tid) clearQuestionPick();
  curTeacherTopic = tid;
  teacherTopicFilter = '';
  activeView = 'teacher'; setNav('t-topics');
  var it = meta.item;
  setHtml(app, '<a class="back-link" href="#/t/topics">' + ic('back') + ' Mavzular</a>' +
    '<div class="page-head"><div><h1>' + esc(it.name) + '</h1>' +
      '<div class="sub" id="t-topic-sub">' + it.qs.length + ' ta savol · ↑ ↓ bilan suring, «Belgilash» orqali kerakli joyga qo‘ying yoki boshqa mavzuga o‘tkazing</div></div>' +
      '<div class="teacher-head-actions"><div class="topic-flags" id="t-topic-flags">' + topicFlagsHtml(tid) + '</div>' +
      '<a class="btn btn-sm" href="#/t/topics/' + esc(tid) + '/edit">' + ic('edit') + ' Nomni tahrirlash</a>' +
      '<a class="btn btn-primary btn-sm" href="#/t/new/' + esc(tid) + '">' + ic('plus') + ' Shu mavzuga savol qo‘shish</a>' +
      '<button type="button" class="btn btn-danger btn-sm" data-action="t-del-topic" data-tid="' + esc(tid) + '">' + ic('trash') + ' ' + (isCustomTopic(tid) ? 'Mavzuni o‘chirish' : 'Mavzuni olib tashlash') + '</button></div>' +
    '</div>' +
    '<div class="toolbar"><div class="searchbox">' + ic('search') +
      '<input id="t-item-filter" class="input" type="search" placeholder="Shu mavzudagi savollar ichidan qidirish..." autocomplete="off"></div></div>' +
    '<div id="t-item-list">' + teacherTopicListHtml(tid) + '</div>');
}
/* ---------- Ustoz > Yangi savol qo‘shish ---------- */
function defaultNewqDraft(tid) {
  var first = (TOPIC_SEC && TOPIC_SEC.items[0]) ? TOPIC_SEC.items[0].id : '';
  var topic = (tid && ITEM[tid] && ITEM[tid].sec === 'topics3') ? tid : first;
  return { topicId: topic, text: '', options: ['', '', '', ''], correct: 0, img: '' };
}
function newqTopicOptions(selected) {
  return TOPIC_SEC.items.map(function (it) {
    return '<option value="' + esc(it.id) + '"' + (it.id === selected ? ' selected' : '') + '>' + esc(it.name) + '</option>';
  }).join('');
}
function renderTeacherNewTopic() {
  if (!TOPIC_SEC) { location.replace('#/t/topics'); return; }
  activeView = 'teacher'; setNav('t-topics');
  setHtml(app, '<a class="back-link" href="#/t/topics">' + ic('back') + ' Mavzular</a>' +
    '<div class="page-head"><div><h1>Yangi mavzu qo‘shish</h1>' +
      '<div class="sub">Yangi mavzu ro‘yxat oxiriga qo‘shiladi. Keyin uni «Belgilash» yoki ↑ ↓ orqali kerakli joyga surtishingiz mumkin.</div></div></div>' +
    '<form id="newtopic-form" class="panel newq-panel" novalidate>' +
      '<div class="newq-field"><label for="newtopic-name">Mavzu nomi *</label>' +
        '<input id="newtopic-name" class="input no-ico" type="text" maxlength="120" placeholder="Masalan: Tormoz tizimi" autocomplete="off">' +
        '<small>Nom 120 ta belgidan oshmasin. Bir xil nomli mavzu ikki marta qo‘shilmaydi.</small></div>' +
      '<p class="hint">Mavzu ichiga savollar qo‘shish uchun mavzu sahifasidagi «Shu mavzuga savol qo‘shish» tugmasidan foydalanasiz. Yangi savollar avvalgidek «Shablon 136» ga ham qo‘shiladi.</p>' +
      '<div class="newq-actions" style="margin-top:16px"><a class="btn" href="#/t/topics">Bekor qilish</a>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + ' Mavzu qo‘shish</button></div>' +
    '</form>');
  var inp = document.getElementById('newtopic-name');
  if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
}
function saveNewTopic() {
  if (!TOPIC_SEC) return;
  var inp = document.getElementById('newtopic-name');
  var name = inp ? String(inp.value || '').replace(/\s+/g, ' ').trim() : '';
  if (!name) { toast('Mavzu nomini kiriting'); if (inp) inp.focus(); return; }
  if (name.length > 120) name = name.slice(0, 120);
  var nm = norm(name), dup = false;
  allEffectiveTopicNames(null).forEach(function (t) { if (norm(t.name) === nm) dup = true; });
  if (dup) { toast('Bunday nomli mavzu allaqachon mavjud'); if (inp) inp.focus(); return; }
  var id = nextCustomTopicId();
  DB.customTopics = (DB.customTopics || []).slice();
  DB.customTopics.push({ id: id, name: name, createdAt: Date.now() });
  applyDbRuntime();
  saveDB();
  location.hash = '#/t/topics/' + id;
  toast('Yangi mavzu qo‘shildi: ' + name);
}
function renderTeacherTopicEdit(tid) {
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') { location.replace('#/t/topics'); return; }
  activeView = 'teacher'; setNav('t-topics');
  var it = meta.item, edited = isTopicEdited(tid), baseName = topicBaselineName(tid);
  setHtml(app, '<a class="back-link" href="#/t/topics/' + esc(tid) + '">' + ic('back') + ' ' + esc(it.name) + '</a>' +
    '<div class="page-head"><div><h1>Mavzu nomini tahrirlash</h1>' +
      '<div class="sub">Mavzu nomi o‘zgartirilsa, u barcha ro‘yxatlar, testlar va talabalar sahifalarida yangi nom bilan ko‘rinadi.</div></div></div>' +
    '<form id="edittopic-form" class="panel newq-panel" data-tid="' + esc(tid) + '" novalidate>' +
      '<div class="newq-field"><label for="edittopic-name">Mavzu nomi *</label>' +
        '<input id="edittopic-name" class="input no-ico" type="text" maxlength="120" value="' + esc(it.name) + '" autocomplete="off">' +
        '<small>Nom 120 ta belgidan oshmasin, ortiqcha bo‘sh joylar avtomatik tozalanadi. Bir xil nomli mavzu bo‘lishi mumkin emas.</small></div>' +
      (edited ? '<p class="hint">Asl nom: <b>' + esc(baseName) + '</b>. «Asl holiga qaytarish» tugmasi orqali nomni tiklash mumkin.</p>' : '') +
      '<div class="newq-actions">' +
        '<button type="button" class="btn btn-sm" data-action="t-topic-edit-reset" data-tid="' + esc(tid) + '"' + (edited ? '' : ' disabled') + '>' + ic('refresh') + ' Asl holiga qaytarish</button>' +
        '<a class="btn" href="#/t/topics/' + esc(tid) + '">Bekor qilish</a>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + ' Saqlash</button>' +
      '</div>' +
    '</form>');
  var inp = document.getElementById('edittopic-name');
  if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
}
function saveTopicEdit(tid) {
  if (tid == null) {
    var f = document.getElementById('edittopic-form');
    tid = f ? f.getAttribute('data-tid') : '';
  }
  tid = String(tid || '');
  var meta = ITEM[tid];
  if (!meta || meta.sec !== 'topics3') return false;
  var inp = document.getElementById('edittopic-name');
  var name = collapseSpaces(inp ? inp.value : '');
  if (!name) { toast('Mavzu nomini kiriting'); if (inp) inp.focus(); return false; }
  if (name.length > 120) name = name.slice(0, 120);
  var nm = norm(name), dup = false;
  allEffectiveTopicNames(tid).forEach(function (t) { if (norm(t.name) === nm) dup = true; });
  if (dup) { toast('Bunday nomli mavzu allaqachon mavjud'); if (inp) inp.focus(); return false; }
  if (!DB.topicEdits || typeof DB.topicEdits !== 'object' || Array.isArray(DB.topicEdits)) DB.topicEdits = {};
  var prevHad = Object.prototype.hasOwnProperty.call(DB.topicEdits, tid), prevVal = prevHad ? DB.topicEdits[tid] : null;
  var baseName = collapseSpaces(topicBaselineName(tid));
  if (name === baseName) delete DB.topicEdits[tid]; else DB.topicEdits[tid] = name;
  applyDbRuntime();
  if (!saveDB()) {
    if (!DB.topicEdits || typeof DB.topicEdits !== 'object' || Array.isArray(DB.topicEdits)) DB.topicEdits = {};
    if (prevHad) DB.topicEdits[tid] = prevVal; else delete DB.topicEdits[tid];
    applyDbRuntime();
    return false;
  }
  var savedName = ITEM[tid] && ITEM[tid].item ? ITEM[tid].item.name : name;
  toast('Mavzu nomi o‘zgartirildi: ' + savedName);
  if ((location.hash || '').indexOf('#/t/topics/' + tid + '/edit') === 0) location.hash = '#/t/topics/' + tid;
  else route();
  return true;
}
function resetTopicEdit(tid) {
  tid = String(tid || '');
  if (!isTopicEdited(tid)) return false;
  var prevVal = DB.topicEdits[tid];
  delete DB.topicEdits[tid];
  applyDbRuntime();
  if (!saveDB()) {
    if (!DB.topicEdits || typeof DB.topicEdits !== 'object' || Array.isArray(DB.topicEdits)) DB.topicEdits = {};
    DB.topicEdits[tid] = prevVal;
    applyDbRuntime();
    return false;
  }
  toast('Mavzu nomi asl holatiga qaytarildi');
  if ((location.hash || '').indexOf('#/t/topics/' + tid + '/edit') === 0) renderTeacherTopicEdit(tid);
  else route();
  return true;
}
function deleteTopic(tid) {
  if (!TOPIC_SEC || !tid || !topicExists(tid)) return false;
  var meta = ITEM[tid], item = meta.item;
  var custom = isCustomTopic(tid);
  var cq = [], movedIn = 0, copiedIn = 0;
  Object.keys(DB.customQuestions || {}).forEach(function (qid) {
    var r = DB.customQuestions[qid];
    if (r && String(r.topic) === tid) cq.push(qid);
  });
  Object.keys(MOVES || {}).forEach(function (qid) { if (MOVES[qid] === tid) movedIn++; });
  Object.keys(COPIES || {}).forEach(function (qid) { if ((COPIES[qid] || []).indexOf(tid) >= 0) copiedIn++; });
  var msg;
  if (custom) {
    msg = '«' + item.name + '» mavzusi butunlay o‘chirilsinmi?' +
      (cq.length ? ' Undagi ' + cq.length + ' ta yangi savol ham o‘chiriladi.' : '') +
      ((movedIn || copiedIn) ? ' Boshqa mavzulardan ko‘chirilgan/nusxalangan savollar asl mavzusiga qaytadi.' : '');
  } else {
    msg = '«' + item.name + '» mavzusi ro‘yxatdan olib tashlansinmi? Mavzuning asosiy savollari test shablonlarida qoladi.' +
      (cq.length ? ' Undagi ' + cq.length + ' ta ustoz qo‘shgan yangi savol ham o‘chiriladi.' : '') +
      ((movedIn || copiedIn) ? ' Boshqa mavzulardan ko‘chirilgan/nusxalangan savollar asl mavzusiga qaytadi.' : '') +
      ' «Barcha o‘zgarishlarni bekor qilish» orqali qaytarish mumkin.';
  }
  if (!askConfirm(msg)) return false;
  if (!DB.customQuestions || typeof DB.customQuestions !== 'object' || Array.isArray(DB.customQuestions)) DB.customQuestions = {};
  cq.forEach(function (qid) {
    delete DB.customQuestions[qid];
    if (DB.questionEdits && typeof DB.questionEdits === 'object') delete DB.questionEdits[qid];
  });
  if (DB.topicMoves && typeof DB.topicMoves === 'object') {
    Object.keys(DB.topicMoves).forEach(function (qid) { if (String(DB.topicMoves[qid]) === tid) delete DB.topicMoves[qid]; });
  }
  if (DB.topicCopies && typeof DB.topicCopies === 'object') {
    Object.keys(DB.topicCopies).forEach(function (qid) {
      var arr = DB.topicCopies[qid];
      if (!Array.isArray(arr)) { delete DB.topicCopies[qid]; return; }
      var next = arr.filter(function (x) { return String(x) !== tid; });
      if (next.length) DB.topicCopies[qid] = next; else delete DB.topicCopies[qid];
    });
  }
  if (DB.topicQOrder && typeof DB.topicQOrder === 'object' && !Array.isArray(DB.topicQOrder)) delete DB.topicQOrder[tid];
  if (Array.isArray(DB.topicOrder)) DB.topicOrder = DB.topicOrder.filter(function (x) { return String(x) !== tid; });
  if (custom) {
    DB.customTopics = (DB.customTopics || []).filter(function (t) { return t.id !== tid; });
    if (DB.topicEdits && typeof DB.topicEdits === 'object') delete DB.topicEdits[tid];
  } else {
    if (!Array.isArray(DB.removedTopics)) DB.removedTopics = [];
    if (DB.removedTopics.indexOf(tid) < 0) DB.removedTopics.push(tid);
  }
  if (pickTopicId === tid) pickTopicId = null;
  if (curTeacherTopic === tid) curTeacherTopic = null;
  if (pickQid && pickTid === tid) clearQuestionPick();
  applyDbRuntime();
  saveDB();
  return true;
}
function renderTeacherNewQuestion(tidArg) {
  if (!TOPIC_SEC) { location.replace('#/t/topics'); return; }
  if (!newqDraft) newqDraft = defaultNewqDraft(tidArg);
  if (tidArg && ITEM[tidArg] && ITEM[tidArg].sec === 'topics3') newqDraft.topicId = tidArg;
  if (!newqDraft.topicId || !ITEM[newqDraft.topicId] || ITEM[newqDraft.topicId].sec !== 'topics3') {
    newqDraft.topicId = (TOPIC_SEC.items[0] || {}).id || '';
  }
  activeView = 'teacher'; setNav('t-topics');
  var d = newqDraft;
  var optRows = d.options.map(function (o, i) {
    return '<div class="nq-opt-row">' +
      '<label class="nq-radio" title="To‘g‘ri javobni belgilash">' +
        '<input type="radio" name="nq-correct" value="' + i + '"' + (d.correct === i ? ' checked' : '') + '>' +
        '<span>' + 'ABCDE'[i] + '</span>' +
      '</label>' +
      '<input type="text" class="input no-ico nq-opt-input" data-opt="' + i + '" value="' + esc(o) + '" placeholder="' + (i + 1) + '-variant matni">' +
      (d.options.length > 2 ? '<button type="button" class="btn btn-sm nq-del-opt" data-action="nq-remove-opt" data-i="' + i + '" title="Variantni o‘chirish" aria-label="Variantni o‘chirish">' + ic('x') + '</button>' : '') +
    '</div>';
  }).join('');
  var preview = d.img
    ? '<div class="nq-preview"><img src="' + esc(d.img) + '" alt="Yuklangan rasm"></div>'
    : '<div class="nq-preview nq-preview-empty">Rasm tanlanmagan (ixtiyoriy)</div>';
  setHtml(app, '<a class="back-link" href="#/t/topics">' + ic('back') + ' Mavzular</a>' +
    '<div class="page-head"><div><h1>Yangi savol qo‘shish</h1>' +
      '<div class="sub">Savol tanlangan mavzuga va 136 ta 10-talik shablonning oxirgisi — «Shablon 136» ga avtomatik qo‘shiladi.</div></div></div>' +
    '<form id="newq-form" class="panel newq-panel" novalidate>' +
      '<div class="newq-field"><label for="nq-topic">Mavzu *</label>' +
        '<select id="nq-topic" class="select">' + newqTopicOptions(d.topicId) + '</select>' +
        '<small>Savol qaysi mavzuga tegishli bo‘lsa, shuni tanlang.</small></div>' +
      '<div class="newq-field"><label for="nq-text">Savol matni *</label>' +
        '<textarea id="nq-text" class="input no-ico nq-textarea" rows="4" placeholder="Savol matnini to‘liq yozing...">' + esc(d.text) + '</textarea></div>' +
      '<div class="newq-field"><label for="nq-img-file">Rasm (ixtiyoriy)</label>' +
        '<div class="nq-img-row"><input id="nq-img-file" class="nq-file nq-file-hide" type="file" accept="image/*">' +
          '<label for="nq-img-file" class="btn btn-sm nq-img-pick">' + ic('image') + (d.img ? ' Rasmni almashtirish' : ' Rasm tanlash') + '</label>' +
          '<button type="button" class="btn btn-sm" data-action="nq-img-clear"' + (d.img ? '' : ' disabled') + '>' + ic('x') + ' Rasmni olib tashlash</button></div>' +
        preview + '<small>JPG, PNG yoki WEBP (maks. 8 MB). Rasm avtomatik siqiladi va sayt xotirasida saqlanadi.</small></div>' +
      '<div class="newq-field"><label>Javob variantlari * <span class="nq-label-note">(to‘g‘ri javobni chapdagi belgi bilan tanlang)</span></label>' +
        '<div id="nq-options">' + optRows + '</div>' +
        '<div class="nq-opt-actions"><button type="button" class="btn btn-sm" data-action="nq-add-opt"' + (d.options.length >= 5 ? ' disabled' : '') + '>' + ic('plus') + ' Variant qo‘shish (' + d.options.length + '/5)</button></div>' +
        '<small>Kamida 2 ta, ko‘pi bilan 5 ta variant. Bo‘sh variant qoldirmang.</small></div>' +
      '<div class="newq-actions"><a class="btn" href="#/t/topics">Bekor qilish</a>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + ' Saqlash va mavzuga qo‘shish</button></div>' +
    '</form>');
}
function readNewQuestionForm() {
  if (!newqDraft) return;
  var t = document.getElementById('nq-topic');
  if (t && ITEM[t.value] && ITEM[t.value].sec === 'topics3') newqDraft.topicId = t.value;
  var tx = document.getElementById('nq-text');
  if (tx) newqDraft.text = tx.value;
  var inputs = document.querySelectorAll('.nq-opt-input');
  for (var i = 0; i < inputs.length; i++) {
    var idx = Number(inputs[i].getAttribute('data-opt'));
    if (idx >= 0 && idx < newqDraft.options.length) newqDraft.options[idx] = inputs[i].value;
  }
  var checked = document.querySelector('input[name="nq-correct"]:checked');
  if (checked) newqDraft.correct = Number(checked.value);
}
function refreshNewQuestionForm() {
  var y = window.scrollY || 0;
  renderTeacherNewQuestion();
  window.scrollTo(0, y);
}
function compressNewQImage(src, cb) {
  /* Kichik rasmlar allaqachon yengil — qayta kodlashsiz ishlatamiz */
  if (src.length < 350000) { cb(src); return; }
  var img = new Image();
  img.onload = function () {
    try {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      var drawJpeg = function (maxSide, quality) {
        var scale = Math.min(1, maxSide / Math.max(w || 1, h || 1));
        var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        return canvas.toDataURL('image/jpeg', quality);
      };
      var out = drawJpeg(1200, 0.82);
      if (out.length > 900000) out = drawJpeg(1000, 0.68);
      if (out.length > 1200000) out = drawJpeg(800, 0.6);
      cb(out.length < src.length ? out : src);
    } catch (e) { cb(src); }
  };
  img.onerror = function () { cb(src); };
  img.src = src;
}
function handleNewQImage(file) {
  readNewQuestionForm();
  if (!file) return;
  if (file.type && !/^image\//.test(file.type)) { toast('Faqat rasm faylini tanlang'); return; }
  if (file.size > 8 * 1024 * 1024) { toast('Rasm juda katta (maksimal 8 MB)'); return; }
  var reader = new FileReader();
  reader.onload = function () {
    compressNewQImage(String(reader.result || ''), function (out) {
      if (!newqDraft) return;
      newqDraft.img = out;
      refreshNewQuestionForm();
      toast('Rasm qo‘shildi');
    });
  };
  reader.onerror = function () { toast('Rasmni o‘qishda xatolik'); };
  reader.readAsDataURL(file);
}
function saveNewQuestion() {
  readNewQuestionForm();
  if (!newqDraft) return;
  var d = newqDraft, err = '', focusSel = '';
  var text = String(d.text || '').trim();
  if (!d.topicId || !ITEM[d.topicId] || ITEM[d.topicId].sec !== 'topics3') { err = 'Mavzuni tanlang'; focusSel = '#nq-topic'; }
  else if (!text) { err = 'Savol matnini kiriting'; focusSel = '#nq-text'; }
  var opts = [], badIdx = -1;
  if (!err) {
    for (var i = 0; i < d.options.length; i++) {
      var o = String(d.options[i] == null ? '' : d.options[i]).trim();
      if (!o) { badIdx = i; break; }
      opts.push(o);
    }
    if (opts.length < 2 || opts.length > 5) { err = 'Kamida 2 ta va ko‘pi bilan 5 ta variant kiriting'; focusSel = '#nq-options'; }
    else if (badIdx >= 0) { err = (badIdx + 1) + '-variant matnini kiriting'; focusSel = '.nq-opt-input[data-opt="' + badIdx + '"]'; }
  }
  var correct = Number(d.correct);
  if (!err && (Math.floor(correct) !== correct || correct < 0 || correct >= opts.length)) {
    err = 'To‘g‘ri javob variantini belgilang'; focusSel = 'input[name="nq-correct"]';
  }
  if (err) {
    toast(err);
    var fe = document.querySelector(focusSel);
    if (fe && fe.focus) fe.focus();
    return;
  }
  var qid = nextQuestionId(), topicId = d.topicId;
  DB.customQuestions = DB.customQuestions || {};
  DB.customQuestions[qid] = {
    q: [text, opts, correct, d.img || ''],
    topic: topicId,
    createdAt: Date.now()
  };
  if (!saveDB()) { delete DB.customQuestions[qid]; return; }
  applyDbRuntime();
  var meta = ITEM[topicId];
  if (meta && meta.item) {
    var ix = meta.item.qs.indexOf(qid);
    if (ix >= 0) meta.item.qs.splice(ix, 1);
    meta.item.qs.push(qid);
    DB.topicQOrder[topicId] = meta.item.qs.slice();
    DB.topicQOrder = normalizeTopicQOrder(DB.topicQOrder);
    saveDB();
  }
  newqDraft = null;
  var topicName = meta && meta.item ? meta.item.name : '';
  location.hash = '#/t/topics/' + topicId;
  toast('Yangi savol #' + qid + ' qo‘shildi · ' + topicName + ' · Shablon 136');
}
function deleteCustomQuestion(qid, tid) {
  if (!isCustomQuestion(qid)) return false;
  var raw = Q[qid] ? String(Q[qid][0]) : ('#' + qid);
  if (!askConfirm('«' + raw.slice(0, 70) + (raw.length > 70 ? '…' : '') + '» yangi savoli butunlay o‘chirilsinmi?')) return false;
  delete DB.customQuestions[qid];
  if (DB.questionEdits && typeof DB.questionEdits === 'object') delete DB.questionEdits[qid];
  if (DB.topicMoves) delete DB.topicMoves[qid];
  if (DB.topicCopies) delete DB.topicCopies[qid];
  if (DB.topicQOrder) {
    Object.keys(DB.topicQOrder).forEach(function (k) {
      if (Array.isArray(DB.topicQOrder[k])) {
        DB.topicQOrder[k] = DB.topicQOrder[k].filter(function (x) { return String(x) !== String(qid); });
        if (!DB.topicQOrder[k].length) delete DB.topicQOrder[k];
      }
    });
  }
  applyDbRuntime();
  saveDB();
  return true;
}

function initQuestionEditDraft(qid) {
  var r = Q[qid];
  if (!r) { editqDraft = null; return; }
  editqDraft = {
    qid: String(qid),
    text: String(r[0] == null ? '' : r[0]),
    options: r[1].slice(),
    correct: Number(r[2]),
    img: r[3] || ''
  };
}
function renderTeacherQuestionEdit(qid) {
  qid = String(qid || '');
  if (!Q[qid]) { location.replace('#/t/topics'); return; }
  var cur = currentTopicOf(qid);
  if (!cur) { location.replace('#/t/topics'); return; }
  if (!editqDraft || editqDraft.qid !== qid) initQuestionEditDraft(qid);
  activeView = 'teacher'; setNav('t-topics');
  var d = editqDraft, edited = isQuestionEdited(qid);
  var optRows = d.options.map(function (o, i) {
    return '<div class="nq-opt-row">' +
      '<label class="nq-radio" title="To‘g‘ri javobni belgilash">' +
        '<input type="radio" name="eq-correct" value="' + i + '"' + (d.correct === i ? ' checked' : '') + '>' +
        '<span>' + 'ABCDE'[i] + '</span>' +
      '</label>' +
      '<input type="text" class="input no-ico eq-opt-input" data-opt="' + i + '" value="' + esc(o) + '" placeholder="' + (i + 1) + '-variant matni">' +
      (d.options.length > 2 ? '<button type="button" class="btn btn-sm nq-del-opt" data-action="eq-remove-opt" data-i="' + i + '" title="Variantni o‘chirish" aria-label="Variantni o‘chirish">' + ic('x') + '</button>' : '') +
    '</div>';
  }).join('');
  var preview = d.img
    ? '<div class="nq-preview"><img src="' + esc(d.img) + '" alt="Savol rasmi"></div>'
    : '<div class="nq-preview nq-preview-empty">Rasm tanlanmagan (ixtiyoriy)</div>';
  setHtml(app, '<a class="back-link" href="#/t/q/' + esc(qid) + '">' + ic('back') + ' Savol #' + esc(qid) + '</a>' +
    '<div class="page-head"><div><h1>Savolni tahrirlash</h1>' +
      '<div class="sub">Savol #' + esc(qid) + ' · ' + esc(cur.name) + '. Matn, javob variantlari, to‘g‘ri javob va rasmni o‘zgartirish mumkin.</div></div></div>' +
    '<form id="editq-form" class="panel newq-panel" data-qid="' + esc(qid) + '" novalidate>' +
      '<div class="newq-field"><label for="eq-text">Savol matni *</label>' +
        '<textarea id="eq-text" class="input no-ico nq-textarea" rows="4" placeholder="Savol matnini to‘liq yozing...">' + esc(d.text) + '</textarea></div>' +
      '<div class="newq-field"><label for="eq-img-file">Rasm (ixtiyoriy)</label>' +
        '<div class="nq-img-row"><input id="eq-img-file" class="nq-file nq-file-hide" type="file" accept="image/*">' +
          '<label for="eq-img-file" class="btn btn-sm nq-img-pick">' + ic('image') + (d.img ? ' Rasmni almashtirish' : ' Rasm tanlash') + '</label>' +
          '<button type="button" class="btn btn-sm" data-action="eq-img-clear"' + (d.img ? '' : ' disabled') + '>' + ic('x') + ' Rasmni olib tashlash</button></div>' +
        preview + '<small>JPG, PNG yoki WEBP (maks. 8 MB). Rasm avtomatik siqiladi va o‘zgarish sayt xotirasida saqlanadi.</small></div>' +
      '<div class="newq-field"><label>Javob variantlari * <span class="nq-label-note">(to‘g‘ri javobni chapdagi belgi bilan tanlang)</span></label>' +
        '<div id="eq-options">' + optRows + '</div>' +
        '<div class="nq-opt-actions"><button type="button" class="btn btn-sm" data-action="eq-add-opt"' + (d.options.length >= 5 ? ' disabled' : '') + '>' + ic('plus') + ' Variant qo‘shish (' + d.options.length + '/5)</button></div>' +
        '<small>Kamida 2 ta, ko‘pi bilan 5 ta variant. Bo‘sh variant qoldirmang.</small></div>' +
      '<div class="newq-actions">' +
        '<button type="button" class="btn btn-sm" data-action="t-q-edit-reset" data-qid="' + esc(qid) + '"' + (edited ? '' : ' disabled') + '>' + ic('refresh') + ' Asl holiga qaytarish</button>' +
        '<a class="btn" href="#/t/q/' + esc(qid) + '">Bekor qilish</a>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + ' Saqlash</button>' +
      '</div>' +
    '</form>');
}
function readQuestionEditForm() {
  if (!editqDraft) return;
  var tx = document.getElementById('eq-text');
  if (tx) editqDraft.text = tx.value;
  var inputs = document.querySelectorAll('.eq-opt-input');
  for (var i = 0; i < inputs.length; i++) {
    var idx = Number(inputs[i].getAttribute('data-opt'));
    if (idx >= 0 && idx < editqDraft.options.length) editqDraft.options[idx] = inputs[i].value;
  }
  var checked = document.querySelector('input[name="eq-correct"]:checked');
  if (checked) editqDraft.correct = Number(checked.value);
}
function refreshQuestionEditForm() {
  if (!editqDraft) return;
  var qid = editqDraft.qid;
  var y = window.scrollY || 0;
  renderTeacherQuestionEdit(qid);
  window.scrollTo(0, y);
}
function handleEditQImage(file) {
  readQuestionEditForm();
  if (!editqDraft || !file) return;
  var qid = editqDraft.qid;
  if (file.type && !/^image\//.test(file.type)) { toast('Faqat rasm faylini tanlang'); return; }
  if (file.size > 8 * 1024 * 1024) { toast('Rasm juda katta (maksimal 8 MB)'); return; }
  var reader = new FileReader();
  reader.onload = function () {
    compressNewQImage(String(reader.result || ''), function (out) {
      if (!editqDraft || editqDraft.qid !== qid) return;
      editqDraft.img = out;
      refreshQuestionEditForm();
      toast('Rasm almashtirildi');
    });
  };
  reader.onerror = function () { toast('Rasmni o‘qishda xatolik'); };
  reader.readAsDataURL(file);
}
/* Ustoz panelidagi savol kartochkasidan rasmni to‘g‘ridan-to‘g‘ri almashtirish */
function teacherQuickImageSave(qid, newImg) {
  qid = String(qid || '');
  if (!Q[qid] || ROLE !== 'teacher') return false;
  var cur = Q[qid];
  var rec = [String(cur[0] == null ? '' : cur[0]), cur[1].slice(), Number(cur[2]), String(newImg || '')];
  if (!DB.questionEdits || typeof DB.questionEdits !== 'object' || Array.isArray(DB.questionEdits)) DB.questionEdits = {};
  var prevHad = Object.prototype.hasOwnProperty.call(DB.questionEdits, qid), prevVal = prevHad ? DB.questionEdits[qid] : null;
  var base = questionBaseline(qid);
  if (base && sameQuestionRecord(rec, base)) delete DB.questionEdits[qid]; else DB.questionEdits[qid] = rec;
  applyDbRuntime();
  if (!saveDB()) {
    if (!DB.questionEdits || typeof DB.questionEdits !== 'object' || Array.isArray(DB.questionEdits)) DB.questionEdits = {};
    if (prevHad) DB.questionEdits[qid] = prevVal; else delete DB.questionEdits[qid];
    applyDbRuntime();
    toast('Rasmni saqlashda xatolik: xotira to‘lgan bo‘lishi mumkin');
    return false;
  }
  return true;
}
function quickQuestionImage(qid, tid) {
  qid = String(qid || '');
  if (!Q[qid] || ROLE !== 'teacher') return;
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.className = 'nq-file-hide';
  inp.setAttribute('aria-hidden', 'true'); inp.tabIndex = -1;
  document.body.appendChild(inp);
  var done = false;
  var cleanup = function () { if (done) return; done = true; try { if (inp.parentNode) inp.parentNode.removeChild(inp); } catch (e) {} };
  var cleanupTimer = setTimeout(cleanup, 120000);
  inp.addEventListener('cancel', function () { setTimeout(cleanup, 50); });
  inp.addEventListener('change', function () {
    var file = inp.files && inp.files[0];
    clearTimeout(cleanupTimer);
    cleanup();
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) { toast('Faqat rasm faylini tanlang'); return; }
    if (file.size > 8 * 1024 * 1024) { toast('Rasm juda katta (maksimal 8 MB)'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      compressNewQImage(String(reader.result || ''), function (out) {
        if (!teacherQuickImageSave(qid, out)) return;
        toast('Rasm almashtirildi');
        var h = location.hash || '';
        if (h.indexOf('#/t/q/' + qid) === 0) {
          if (h.indexOf('#/t/q/' + qid + '/edit') !== 0) renderTeacherQuestion(qid);
          return;
        }
        if (/^#\/t\/topics\/[^\/?#]+/.test(h) && curTeacherTopic) { syncTeacherTopicChrome(curTeacherTopic); return; }
        if (h.indexOf('#/t/topics') === 0) {
          var box = document.getElementById('t-topic-results');
          if (box) setHtml(box, teacherTopicsBodyHtml());
          syncTeacherTopicsChrome();
        }
      });
    };
    reader.onerror = function () { toast('Rasmni o‘qishda xatolik'); };
    reader.readAsDataURL(file);
  });
  inp.click();
}
function sameQuestionRecord(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (String(a[0] == null ? '' : a[0]) !== String(b[0] == null ? '' : b[0])) return false;
  if (Number(a[2]) !== Number(b[2])) return false;
  if (String(a[3] == null ? '' : a[3]) !== String(b[3] == null ? '' : b[3])) return false;
  var ao = Array.isArray(a[1]) ? a[1] : [], bo = Array.isArray(b[1]) ? b[1] : [];
  if (ao.length !== bo.length) return false;
  for (var i = 0; i < ao.length; i++) {
    if (String(ao[i] == null ? '' : ao[i]) !== String(bo[i] == null ? '' : bo[i])) return false;
  }
  return true;
}
function saveQuestionEdit(qid) {
  if (qid == null) {
    var f = document.getElementById('editq-form');
    qid = f ? f.getAttribute('data-qid') : '';
  }
  qid = String(qid || '');
  if (!Q[qid]) return false;
  if (!editqDraft || editqDraft.qid !== qid) initQuestionEditDraft(qid);
  readQuestionEditForm();
  var d = editqDraft, err = '', focusSel = '';
  var text = String(d.text || '').trim();
  if (!text) { err = 'Savol matnini kiriting'; focusSel = '#eq-text'; }
  var opts = [], badIdx = -1;
  if (!err) {
    for (var i = 0; i < d.options.length; i++) {
      var o = String(d.options[i] == null ? '' : d.options[i]).trim();
      if (!o) { badIdx = i; break; }
      opts.push(o);
    }
    if (opts.length < 2 || opts.length > 5) { err = 'Kamida 2 ta va ko‘pi bilan 5 ta variant kiriting'; focusSel = '#eq-options'; }
    else if (badIdx >= 0) { err = (badIdx + 1) + '-variant matnini kiriting'; focusSel = '.eq-opt-input[data-opt="' + badIdx + '"]'; }
  }
  var correct = Number(d.correct);
  if (!err && (Math.floor(correct) !== correct || correct < 0 || correct >= opts.length)) {
    err = 'To‘g‘ri javob variantini belgilang'; focusSel = 'input[name="eq-correct"]';
  }
  var img = (typeof d.img === 'string') ? d.img.trim() : '';
  if (!err && img && !/^images\//.test(img) && !/^data:image\//i.test(img)) {
    err = 'Rasm manzili noto‘g‘ri'; focusSel = '#eq-img-file';
  }
  if (err) {
    toast(err);
    var fe = document.querySelector(focusSel);
    if (fe && fe.focus) fe.focus();
    return false;
  }
  if (!DB.questionEdits || typeof DB.questionEdits !== 'object' || Array.isArray(DB.questionEdits)) DB.questionEdits = {};
  var prevHad = Object.prototype.hasOwnProperty.call(DB.questionEdits, qid), prevVal = prevHad ? DB.questionEdits[qid] : null;
  var rec = [text, opts, correct, img];
  var base = questionBaseline(qid);
  if (sameQuestionRecord(rec, base)) delete DB.questionEdits[qid]; else DB.questionEdits[qid] = rec;
  applyDbRuntime();
  if (!saveDB()) {
    if (!DB.questionEdits || typeof DB.questionEdits !== 'object' || Array.isArray(DB.questionEdits)) DB.questionEdits = {};
    if (prevHad) DB.questionEdits[qid] = prevVal; else delete DB.questionEdits[qid];
    applyDbRuntime();
    return false;
  }
  editqDraft = null;
  toast('Savol tahriri saqlandi');
  if ((location.hash || '').indexOf('#/t/q/' + qid + '/edit') === 0) location.hash = '#/t/q/' + qid;
  else route();
  return true;
}
function resetQuestionEdit(qid) {
  qid = String(qid || '');
  if (!isQuestionEdited(qid)) return false;
  var prevVal = DB.questionEdits[qid];
  delete DB.questionEdits[qid];
  applyDbRuntime();
  if (!saveDB()) {
    if (!DB.questionEdits || typeof DB.questionEdits !== 'object' || Array.isArray(DB.questionEdits)) DB.questionEdits = {};
    DB.questionEdits[qid] = prevVal;
    applyDbRuntime();
    return false;
  }
  editqDraft = null;
  toast('Savol tahriri asl holatiga qaytarildi');
  if ((location.hash || '').indexOf('#/t/q/' + qid + '/edit') === 0) renderTeacherQuestionEdit(qid);
  else route();
  return true;
}

function renderTeacherQuestion(qid) {
  if (!Q[qid]) { location.replace('#/t/topics'); return; }
  var cur = currentTopicOf(qid);
  if (!cur) { location.replace('#/t/topics'); return; }
  activeView = 'teacher'; setNav('t-topics');
  var origTid = ORIG_TOPIC_OF[qid], orig = ITEM[origTid] ? ITEM[origTid].item : null;
  var moved = !!MOVES[qid], r = Q[qid], opts = r[1], correct = r[2], img = r[3];
  var idx = cur.qs.indexOf(qid), total = cur.qs.length;
  var prevQid = idx > 0 ? cur.qs[idx - 1] : null;
  var nextQid = idx >= 0 && idx < total - 1 ? cur.qs[idx + 1] : null;
  var optsHtml = opts.map(function (o, j) {
    return '<div class="opt' + (j === correct ? ' right' : '') + '">' +
      '<span class="letter">' + 'ABCDE'[j] + '</span><span>' + esc(o) + '</span>' +
      (j === correct ? '<span class="q-correct-tag">To‘g‘ri javob</span>' : '') + '</div>';
  }).join('');
  setHtml(app, '<a class="back-link" href="#/t/topics/' + esc(cur.id) + '">' + ic('back') + ' ' + esc(cur.name) + ' savollari</a>' +
    '<div class="page-head"><div><h1>Savol #' + esc(qid) + '</h1>' +
      '<div class="sub">Joriy mavzu: ' + esc(cur.name) + ' · ' + (idx + 1) + ' / ' + total + '</div></div>' +
      '<div class="teacher-head-actions"><a class="btn btn-sm" href="#/t/q/' + esc(qid) + '/edit">' + ic('edit') + ' Tahrirlash</a>' +
      '<button type="button" class="btn btn-sm tq-img-btn" data-action="t-q-img" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '" title="Savol rasmini almashtirish">' + ic('image') + (img ? ' Rasmni almashtirish' : ' Rasm qo‘shish') + '</button>' +
      '<span class="chip ' + (moved ? 'warn' : 'acc') + '">' + (moved ? 'Mavzusi o‘zgartirilgan' : 'Asl mavzusida') + '</span></div></div>' +
    '<div class="q-card teach-q">' +
      '<div class="q-meta"><span class="chip acc">Mavzu: ' + esc(cur.name) + '</span>' +
        '<span class="chip">Savol #' + esc(qid) + '</span>' + (img ? '<span class="chip">rasmli</span>' : '') + '</div>' +
      '<div class="q-text">' + esc(r[0]) + '</div>' +
      (img ? '<div class="q-img"><img src="' + esc(img) + '" alt="Savol rasmi" loading="lazy" onerror="this.parentNode.classList.add(\'img-fail\');this.remove()"></div>' : '') +
      '<div class="opts static">' + optsHtml + '</div>' +
    '</div>' +
    '<div class="panel move-panel"><div class="panel-head"><h2>Mavzuni almashtirish yoki nusxalash</h2>' +
      '<span class="chip acc">Hozir: ' + esc(cur.name) + '</span></div>' +
      '<p class="muted">Agar savol boshqa mavzuga tegishli bo‘lsa, yangi mavzuni tanlab «Nusxalash» (ikkala mavzuda qoladi) yoki «O‘tkazish» (shu mavzudan o‘tadi) tugmasini bosing.</p>' +
      '<div class="form-row move-row">' +
        '<select id="t-move-select" class="select t-move-select">' + topicSelectHtml(cur.id) + '</select>' +
        '<button type="button" class="btn btn-copy" data-action="t-copy-q" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('plus') + ' Nusxalash</button>' +
        '<button type="button" class="btn btn-primary" data-action="t-move-q" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('arrow') + ' O‘tkazish</button>' +
        (moved ? '<button type="button" class="btn" data-action="t-reset-q" data-qid="' + esc(qid) + '" data-tid="' + esc(cur.id) + '">' + ic('refresh') + ' Asl mavzuga qaytarish</button>' : '') +
      '</div>' +
      '<p class="hint">Asl mavzusi: <b>' + esc(orig ? orig.name : '—') + '</b>' +
        (moved ? ' · Hozir «' + esc(cur.name) + '» mavzusida.' : '') + '</p>' +
    '</div>' +
    '<div class="q-nav">' +
      '<button type="button" class="btn btn-sm" data-action="t-open-q" data-qid="' + esc(prevQid || '') + '"' + (prevQid ? '' : ' disabled') + '>← Oldingi</button>' +
      '<span class="chip">' + (idx + 1) + ' / ' + total + ' savol</span>' +
      '<button type="button" class="btn btn-sm" data-action="t-open-q" data-qid="' + esc(nextQid || '') + '"' + (nextQid ? '' : ' disabled') + '>Keyingi →</button>' +
    '</div>');
}
function resultsListHtml() {
  var rows = allAttempts();
  if (resFilter.student) rows = rows.filter(function (x) { return x.user.id === resFilter.student; });
  var q = norm(resFilter.q).trim();
  if (q) rows = rows.filter(function (x) { return norm(x.user.name + ' ' + (x.user.group || '') + ' ' + x.h.title).indexOf(q) >= 0; });
  return '<div class="search-meta"><span><b>' + rows.length + '</b> ta urinish</span><span>Eng yangilari yuqorida</span></div>' +
    attemptTableHtml(rows, true);
}
function renderResultsPage() {
  activeView = 'teacher';
  setNav('t-results');
  var opts = '<option value="">Barcha talabalar</option>' + studentsList().map(function (u) {
    return '<option value="' + esc(u.id) + '"' + (resFilter.student === u.id ? ' selected' : '') + '>' + esc(u.name) + (u.group ? ' · ' + esc(u.group) : '') + '</option>';
  }).join('');
  setHtml(app, '<div class="page-head"><div><h1>Natijalar</h1><div class="sub">Qaysi talaba qaysi testni qachon va necha foiz bajargani</div></div></div>' +
    '<div class="toolbar">' +
      '<div class="searchbox">' + ic('search') + '<input id="res-q" class="input" type="search" placeholder="Talaba, guruh yoki test nomi..." value="' + esc(resFilter.q) + '" autocomplete="off"></div>' +
      '<select id="res-student" class="select">' + opts + '</select>' +
    '</div>' +
    '<div id="res-list">' + resultsListHtml() + '</div>');
}
function renderTeacherResults() { renderResultsPage(); }
function teacherRoute(parts) {
  if (parts[0] !== 't') { location.replace('#/t'); return; }
  if (parts[1] === 'results') { renderTeacherResults(); return; }
  if (parts[1] === 'users') { renderTeacherUsers(); return; }
  if (parts[1] === 'topics') {
    if (parts[2]) {
      if (parts[3] === 'edit') { renderTeacherTopicEdit(parts[2]); return; }
      renderTeacherTopic(parts[2]); return;
    }
    renderTeacherTopics(); return;
  }
  if (parts[1] === 'q' && parts[2]) {
    if (parts[3] === 'edit') { renderTeacherQuestionEdit(parts[2]); return; }
    renderTeacherQuestion(parts[2]); return;
  }
  if (parts[1] === 's' && parts[2]) { renderTeacherStudent(parts[2]); return; }
  if (parts[1] === 'new') { renderTeacherNewQuestion(parts[2] || ''); return; }
  if (parts[1] === 'new-topic') { renderTeacherNewTopic(); return; }
  renderTeacherHome();
}
/* ---------- Events ---------- */
document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-action]');
  if (!el) return;
  var a = el.getAttribute('data-action');
  if (a === 'install-app') { e.preventDefault(); handleInstallClick(); }
  else if (a === 'opt') { choose(+el.getAttribute('data-j')); }
  else if (a === 'next') { nextQ(); }
  else if (a === 'prev') { prevQ(); }
  else if (a === 'jump') { jumpQ(+el.getAttribute('data-i')); }
  else if (a === 'finish') { askFinish(); }
  else if (a === 'exit-quiz') { exitQuiz(); }
  else if (a === 'quiz-back') { quizBack(); }
  else if (a === 'toggle-left-sidebar') { 
    var sidebar = document.getElementById('quiz-sidebar-left');
    if (sidebar) sidebar.classList.toggle('open'); 
  }
  else if (a === 'goto-unanswered') {
    if (!session) return;
    var unansweredIdx = session.answers.findIndex(function (x) { return x === null; });
    if (unansweredIdx >= 0) { jumpQ(unansweredIdx); }
    else { toast('Barcha savollarga javob berilgan'); }
    var sidebar = document.getElementById('quiz-sidebar-left');
    if (sidebar && window.innerWidth <= 1024) sidebar.classList.remove('open');
  }
  else if (a === 'bookmark') { 
    // Future: bookmark functionality
    toast('Belgilash funksiyasi yaqin orada qo‘shiladi'); 
  }
  else if (a === 'tu-phone') {
    e.preventDefault();
    openTuContactModal(el.getAttribute('data-id'));
  }
  else if (a === 'notice-dismiss') {
    e.preventDefault();
    dismissStudentNotice(el.getAttribute('data-id'));
  }
  else if (a === 'finish-quiz') { askFinish(); }
  else if (a === 'report-error') { 
    toast('Xatolik xabari yuborish funksiyasi yaqin orada qo‘shiladi'); 
  }
  else if (a === 'fullscreen') { 
    window.AvtoZiyo.toggleFullscreen();
  }
  else if (a === 'test-settings') { 
    closeProfileMenu();
    var setPanel = ensureSettingsPanel();
    if (setPanel) {
      var willOpen = setPanel.hasAttribute('hidden');
      if (willOpen) setPanel.removeAttribute('hidden'); else setPanel.setAttribute('hidden', '');
      var setToggles = document.querySelectorAll('.op-set-toggle');
      for (var sti = 0; sti < setToggles.length; sti++) setToggles[sti].setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (willOpen) positionSettingsPanel(el, setPanel);
    }
  }
  else if (a === 'profile-menu') {
    var pmEl = document.getElementById('profile-menu');
    if (pmEl) {
      var openPm = pmEl.hasAttribute('hidden');
      if (openPm) pmEl.removeAttribute('hidden'); else pmEl.setAttribute('hidden', '');
      var ptEl = document.querySelector('.profile-trigger');
      if (ptEl) ptEl.setAttribute('aria-expanded', openPm ? 'true' : 'false');
      var pwEl = document.querySelector('.profile-wrap');
      if (pwEl) pwEl.classList.toggle('open', openPm);
      if (openPm) {
        positionProfileMenu();
        var spEl = document.getElementById('op-settings');
        if (spEl && !spEl.hasAttribute('hidden')) {
          spEl.setAttribute('hidden', '');
          var spT = document.querySelectorAll('.op-set-toggle');
          for (var spi = 0; spi < spT.length; spi++) spT[spi].setAttribute('aria-expanded', 'false');
        }
      }
    }
  }
  else if (a === 'profile-close') { closeProfileMenu(); }
  else if (a === 'profile-logout') { closeProfileMenu(); logout(); }
  else if (a === 'menu-lang') {
    var mlang = el.getAttribute('data-lang');
    if (mlang === 'lat' || mlang === 'cyr') { closeProfileMenu(); setLang(mlang); }
    else toast('Bu til hozircha mavjud emas');
  }
  else if (a === 'profile-save') { saveProfile(); }
  else if (a === 'set-weight') {
    var wv = el.getAttribute('data-v');
    if (/^(400|600|800)$/.test(wv)) { QUIZ_PREFS.w = wv; saveQuizPrefs(); applyQuizPrefs(); }
  }
  else if (a === 'set-size') {
    var sv = el.getAttribute('data-v');
    if (/^(small|medium|large)$/.test(sv)) { QUIZ_PREFS.s = sv; saveQuizPrefs(); applyQuizPrefs(); }
  }
  else if (a === 'zoom-in') { e.preventDefault(); applyQuizZoom((QUIZ_PREFS.zoom || 1) + 0.1, true); }
  else if (a === 'zoom-out') { e.preventDefault(); applyQuizZoom((QUIZ_PREFS.zoom || 1) - 0.1, true); }
  else if (a === 'zoom-reset') { e.preventDefault(); applyQuizZoom(1, true); }
  else if (a === 'start-item') { e.preventDefault(); startPractice(el.getAttribute('data-tid')); }
  else if (a === 'start-exam') { e.preventDefault(); location.hash = '#/exam'; }
  else if (a === 'exam-section') { e.preventDefault(); var esid = el.getAttribute('data-sid'); if (esid) location.hash = '#/exam/' + esid; }
  else if (a === 'exam-start') { e.preventDefault(); startExam(true, el.getAttribute('data-mode'), el.getAttribute('data-sid') || ''); }
  else if (a === 'start-wrong') { e.preventDefault(); startWrongQuiz(null); }
  else if (a === 'retry') { e.preventDefault(); retry(); }
  else if (a === 'retry-wrong') { e.preventDefault(); if (lastResult) startWrongQuiz(lastResult.wrongQids); }
  else if (a === 'search-more') { search.shown += 20; renderSearchResults(); }
  else if (a === 'clear-history') {
    if (askConfirm('Barcha natijalar tarixi o‘chirilsinmi?')) { store.history = []; saveStore(); renderHistory(); }
  }
  else if (a === 'reset-section-attempts') {
    resetSectionAttempts(el.getAttribute('data-sid') || curSection);
  }
  else if (a === 'student-login') { tryStudentLogin(); }
  else if (a === 'login-mode-toggle') { e.preventDefault(); loginMode = loginMode === 'login' ? 'phone' : 'login'; applyLoginMode(); }
  else if (a === 'student-register') { tryStudentRegister(); }
  else if (a === 'online-retry') {
    if (!ONLINE) return;
    var rs = onlineReadSession();
    if (!rs || !rs.token) { onlineSessionEnded(SESSION_END_MSG); return; }
    online.token = rs.token;
    renderOnlineLoading('Qayta urinilmoqda...', false);
    onlineRestoreFromToken(rs).then(function (out) {
      if (out && out.ok) return;
      if (out && out.retry) { renderOnlineLoading(out.message || 'Server bilan aloqa yo‘q', true); return; }
      online.token = ''; onlineClearSession(); ROLE = null; ACTIVE = null; store = emptyStore();
      renderNav();
      if (out && out.auth) toast(SESSION_END_MSG);
      route();
    });
  }
  else if (a === 'online-retry-logout') {
    if (!ONLINE) return;
    online.token = ''; onlineClearSession(); ROLE = null; ACTIVE = null; store = emptyStore();
    onlineApplyPendingContent();
    renderNav();
    if (location.hash === '#/') route(); else location.hash = '#/';
  }
  else if (a === 'toggle-pass') {
    var tpId = el.getAttribute('data-target');
    var tpInp = tpId ? document.getElementById(tpId) : null;
    if (tpInp) {
      var tpShow = tpInp.type === 'password';
      tpInp.type = tpShow ? 'text' : 'password';
      el.setAttribute('aria-pressed', tpShow ? 'true' : 'false');
      el.setAttribute('aria-label', tpShow ? 'Parolni yashirish' : 'Parolni ko‘rsatish');
      el.innerHTML = ic(tpShow ? 'eyeOff' : 'eye');
    }
  }
  else if (a === 'student-login-switch') { e.preventDefault(); roleStep = 'login'; window.scrollTo(0, 0); renderRoleSelect(); }
  else if (a === 'student-register-switch') { e.preventDefault(); roleStep = 'register'; window.scrollTo(0, 0); renderRoleSelect(); }
  else if (a === 'teacher-student') {
    if (e.target && e.target.closest && e.target.closest('[data-tu-act]')) return;
    e.preventDefault(); location.hash = '#/t/s/' + el.getAttribute('data-id');
  }
  else if (a === 't-open-topic') { location.hash = '#/t/topics/' + el.getAttribute('data-tid'); }
  else if (a === 't-open-q') {
    var tqid = el.getAttribute('data-qid');
    if (tqid) location.hash = '#/t/q/' + tqid;
  }
  else if (a === 't-topic-edit') {
    var etTid = el.getAttribute('data-tid');
    if (etTid) location.hash = '#/t/topics/' + etTid + '/edit';
  }
  else if (a === 't-q-edit') {
    var eqQid = el.getAttribute('data-qid');
    if (eqQid) location.hash = '#/t/q/' + eqQid + '/edit';
  }
  else if (a === 't-q-img') {
    e.preventDefault();
    quickQuestionImage(el.getAttribute('data-qid'), el.getAttribute('data-tid'));
  }
  else if (a === 't-topic-edit-reset') {
    e.preventDefault();
    var etrTid = el.getAttribute('data-tid');
    if (etrTid) resetTopicEdit(etrTid);
  }
  else if (a === 't-q-edit-reset') {
    e.preventDefault();
    var eqrQid = el.getAttribute('data-qid');
    if (eqrQid) resetQuestionEdit(eqrQid);
  }
  else if (a === 't-del-topic') {
    e.preventDefault();
    var delTid = el.getAttribute('data-tid');
    if (delTid && topicExists(delTid)) {
      var wasCustomT = isCustomTopic(delTid);
      if (deleteTopic(delTid)) {
        var delHash = location.hash || '';
        if (delHash.indexOf('#/t/topics/') === 0) location.replace('#/t/topics');
        else refreshTeacherTopicsList();
        toast(wasCustomT ? 'Mavzu o‘chirildi' : 'Mavzu ro‘yxatdan olib tashlandi');
      }
    }
  }
  else if (a === 't-topic-pick') {
    e.preventDefault();
    var ptTid = el.getAttribute('data-tid');
    if (ptTid && topicExists(ptTid)) {
      pickTopicId = ptTid;
      refreshTeacherTopicsList();
      toast('Mavzu belgilandi — endi kerakli joyni tanlang');
    }
  }
  else if (a === 't-topic-unpick') {
    e.preventDefault();
    if (pickTopicId) {
      pickTopicId = null;
      refreshTeacherTopicsList();
      toast('Belgilash bekor qilindi');
    }
  }
  else if (a === 't-topic-place-here') {
    e.preventDefault();
    var phTtid = el.getAttribute('data-tid');
    if (pickTopicId && phTtid && phTtid !== pickTopicId && topicPickActive()) {
      var phTres = moveTopicBefore(pickTopicId, phTtid);
      if (phTres) {
        if (phTres.changed) {
          pickTopicId = null;
          refreshTeacherTopicsList();
          toast('Mavzu ' + (phTres.pos + 1) + '-o‘ringa qo‘yildi');
        } else {
          toast('Mavzu allaqachon shu yerda');
        }
      }
    }
  }
  else if (a === 't-topic-place-pos') {
    e.preventDefault();
    var tpSel = document.getElementById('t-topic-pick-pos');
    if (pickTopicId && tpSel && topicPickActive()) {
      var tpRes = moveTopicToPos(pickTopicId, Number(tpSel.value) - 1);
      if (tpRes) {
        if (tpRes.changed) {
          pickTopicId = null;
          refreshTeacherTopicsList();
          toast('Mavzu ' + (tpRes.pos + 1) + '-o‘ringa qo‘yildi');
        } else {
          toast('Mavzu allaqachon ' + (tpRes.pos + 1) + '-o‘rinda');
        }
      }
    }
  }
  else if (a === 't-topic-place-end') {
    e.preventDefault();
    if (pickTopicId && TOPIC_SEC && topicPickActive()) {
      var teRes = moveTopicToPos(pickTopicId, TOPIC_SEC.items.length - 1);
      if (teRes) {
        if (teRes.changed) {
          pickTopicId = null;
          refreshTeacherTopicsList();
          toast('Mavzu eng oxiriga — ' + (teRes.pos + 1) + '-o‘ringa qo‘yildi');
        } else {
          toast('Mavzu allaqachon eng oxirida');
        }
      }
    }
  }
  else if (a === 't-topic-up' || a === 't-topic-down') {
    e.preventDefault();
    var ordTid = el.getAttribute('data-tid');
    if (ordTid && moveTopicBy(ordTid, a === 't-topic-up' ? -1 : 1)) {
      refreshTeacherTopicsList();
      toast('Mavzu tartibi o‘zgartirildi');
    }
  }
  else if (a === 't-q-up' || a === 't-q-down') {
    e.preventDefault();
    var ordQid = el.getAttribute('data-qid'), ordQtid = el.getAttribute('data-tid');
    if (ordQid && ordQtid && moveQuestionBy(ordQtid, ordQid, a === 't-q-up' ? -1 : 1)) {
      var ordHash = location.hash || '';
      if (ordHash.indexOf('#/t/q/') === 0) renderTeacherQuestion(ordQid);
      else if (ordHash.indexOf('#/t/topics/') === 0) syncTeacherTopicChrome(ordQtid);
      else {
        var ordBox = document.getElementById('t-topic-results');
        if (ordBox) setHtml(ordBox, teacherTopicsBodyHtml());
      }
      toast('Savol tartibi o‘zgartirildi');
    }
  }
  else if (a === 't-q-pick') {
    e.preventDefault();
    var pkQid = el.getAttribute('data-qid'), pkTid = el.getAttribute('data-tid') || curTeacherTopic;
    var pkMeta = ITEM[pkTid];
    if (pkQid && pkTid && pkMeta && pkMeta.sec === 'topics3' && pkMeta.item.qs.indexOf(pkQid) >= 0) {
      pickQid = pkQid; pickTid = pkTid;
      syncTeacherTopicChrome(pkTid);
      toast('Savol belgilandi — endi kerakli joyni tanlang');
    }
  }
  else if (a === 't-q-unpick') {
    e.preventDefault();
    if (pickQid) {
      var upTid = pickTid;
      clearQuestionPick();
      if (upTid) syncTeacherTopicChrome(upTid);
      toast('Belgilash bekor qilindi');
    }
  }
  else if (a === 't-q-place-here') {
    e.preventDefault();
    var phTid = el.getAttribute('data-tid') || pickTid;
    var phBefore = el.getAttribute('data-qid');
    if (pickQid && phTid && pickTid === phTid && phBefore && questionPickActive(phTid)) {
      var phRes = moveQuestionBefore(phTid, pickQid, phBefore);
      if (phRes) {
        if (phRes.changed) {
          clearQuestionPick();
          syncTeacherTopicChrome(phTid);
          toast('Savol ' + (phRes.pos + 1) + '-o‘ringa qo‘yildi');
        } else {
          toast('Savol allaqachon shu yerda');
        }
      }
    }
  }
  else if (a === 't-q-place-pos') {
    e.preventDefault();
    var ppTid = el.getAttribute('data-tid') || pickTid;
    var ppSel = document.getElementById('tq-pick-pos');
    if (pickQid && ppTid && pickTid === ppTid && ppSel && questionPickActive(ppTid)) {
      var ppRes = moveQuestionToPos(ppTid, pickQid, Number(ppSel.value) - 1);
      if (ppRes) {
        if (ppRes.changed) {
          clearQuestionPick();
          syncTeacherTopicChrome(ppTid);
          toast('Savol ' + (ppRes.pos + 1) + '-o‘ringa qo‘yildi');
        } else {
          toast('Savol allaqachon ' + (ppRes.pos + 1) + '-o‘rinda');
        }
      }
    }
  }
  else if (a === 't-q-place-end') {
    e.preventDefault();
    var peTid = el.getAttribute('data-tid') || pickTid;
    var peMeta = ITEM[peTid];
    if (pickQid && peTid && peMeta && peMeta.sec === 'topics3' && questionPickActive(peTid)) {
      var peRes = moveQuestionToPos(peTid, pickQid, peMeta.item.qs.length - 1);
      if (peRes) {
        if (peRes.changed) {
          clearQuestionPick();
          syncTeacherTopicChrome(peTid);
          toast('Savol eng oxiriga — ' + (peRes.pos + 1) + '-o‘ringa qo‘yildi');
        } else {
          toast('Savol allaqachon eng oxirida');
        }
      }
    }
  }
  else if (a === 't-del-custom-q') {
    e.preventDefault();
    var delQid = el.getAttribute('data-qid');
    if (delQid && isCustomQuestion(delQid)) {
      if (deleteCustomQuestion(delQid, el.getAttribute('data-tid'))) {
        if ((location.hash || '').indexOf('#/t/q/') === 0) location.replace('#/t/topics');
        else afterTopicMove(delQid);
        toast('Yangi savol o‘chirildi');
      }
    }
  }
  else if (a === 'nq-add-opt') {
    readNewQuestionForm();
    if (!newqDraft) return;
    if (newqDraft.options.length >= 5) { toast('Ko‘pi bilan 5 ta variant bo‘lishi mumkin'); return; }
    newqDraft.options.push('');
    refreshNewQuestionForm();
    var nqIn = document.querySelector('.nq-opt-input[data-opt="' + (newqDraft.options.length - 1) + '"]');
    if (nqIn) nqIn.focus();
  }
  else if (a === 'nq-remove-opt') {
    readNewQuestionForm();
    if (!newqDraft) return;
    if (newqDraft.options.length <= 2) { toast('Kamida 2 ta variant qolishi kerak'); return; }
    var ri = Number(el.getAttribute('data-i'));
    if (!(ri >= 0 && ri < newqDraft.options.length)) return;
    newqDraft.options.splice(ri, 1);
    if (newqDraft.correct === ri) newqDraft.correct = 0;
    else if (newqDraft.correct > ri) newqDraft.correct--;
    refreshNewQuestionForm();
  }
  else if (a === 'nq-img-clear') {
    readNewQuestionForm();
    if (!newqDraft) return;
    newqDraft.img = '';
    refreshNewQuestionForm();
    toast('Rasm olib tashlandi');
  }
  else if (a === 'eq-add-opt') {
    readQuestionEditForm();
    if (!editqDraft) return;
    if (editqDraft.options.length >= 5) { toast('Ko‘pi bilan 5 ta variant bo‘lishi mumkin'); return; }
    editqDraft.options.push('');
    refreshQuestionEditForm();
    var eqIn = document.querySelector('.eq-opt-input[data-opt="' + (editqDraft.options.length - 1) + '"]');
    if (eqIn) eqIn.focus();
  }
  else if (a === 'eq-remove-opt') {
    readQuestionEditForm();
    if (!editqDraft) return;
    if (editqDraft.options.length <= 2) { toast('Kamida 2 ta variant qolishi kerak'); return; }
    var eri = Number(el.getAttribute('data-i'));
    if (!(eri >= 0 && eri < editqDraft.options.length)) return;
    editqDraft.options.splice(eri, 1);
    if (editqDraft.correct === eri) editqDraft.correct = 0;
    else if (editqDraft.correct > eri) editqDraft.correct--;
    refreshQuestionEditForm();
  }
  else if (a === 'eq-img-clear') {
    readQuestionEditForm();
    if (!editqDraft) return;
    editqDraft.img = '';
    refreshQuestionEditForm();
    toast('Rasm olib tashlandi');
  }
  else if (a === 't-move-q' || a === 't-copy-q') {
    var tqid2 = el.getAttribute('data-qid');
    var tcard = el.closest ? el.closest('.tq-card') : null;
    var tsel = tcard ? tcard.querySelector('.t-move-select') : document.getElementById('t-move-select');
    if (!tsel || !tqid2) return;
    var tfrom = el.getAttribute('data-tid') || (tcard && tcard.getAttribute('data-tid'));
    if (!tfrom) tfrom = ((location.hash || '').indexOf('#/t/topics/') === 0 && curTeacherTopic) ? curTeacherTopic : baseTopicOf(tqid2);
    var ttarget = tsel.value;
    var ttargetName = ITEM[ttarget] && ITEM[ttarget].item ? ITEM[ttarget].item.name : '';
    var tres;
    if (a === 't-copy-q') {
      tres = applyTopicCopyFrom(tqid2, tfrom, ttarget);
      if (!tres.ok) {
        if (tres.code === 'same') toast('Savol allaqachon shu mavzuda');
        else if (tres.code === 'exists') toast('Savol «' + ttargetName + '» mavzusida allaqachon bor');
        return;
      }
      afterTopicMove(tqid2);
      toast('Savol «' + ttargetName + '» mavzusiga nusxalandi');
    } else {
      tres = applyTopicMoveFrom(tqid2, tfrom, ttarget);
      if (!tres.ok) {
        if (tres.code === 'same') toast('Savol allaqachon shu mavzuda');
        return;
      }
      afterTopicMove(tqid2);
      if (tres.code === 'restored') toast('Savol asl mavzusiga qaytarildi');
      else if (tres.code === 'moved-existing') toast('Savol «' + ttargetName + '» mavzusida bor — nusxa olib tashlandi');
      else toast('Savol «' + ttargetName + '» mavzusiga o‘tkazildi');
    }
  }
  else if (a === 't-reset-q' || a === 't-remove-copy') {
    var trq = el.getAttribute('data-qid');
    var trcard = el.closest ? el.closest('.tq-card') : null;
    var trfrom = el.getAttribute('data-tid') || (trcard && trcard.getAttribute('data-tid'));
    if (!trfrom) trfrom = ((location.hash || '').indexOf('#/t/topics/') === 0 && curTeacherTopic) ? curTeacherTopic : baseTopicOf(trq);
    if (trq && trfrom) {
      var trWasCopy = isCopyIn(trq, trfrom);
      if (applyTopicRestoreFrom(trq, trfrom)) {
        afterTopicMove(trq);
        toast(trWasCopy ? 'Nusxa olib tashlandi' : 'Savol asl mavzusiga qaytarildi');
      }
    }
  }
  else if (a === 't-reset-moves') {
    if (!topicMoveStats().changes) return;
    resetAllTopicMoves();
    refreshTeacherTopicsList();
    var ttItem = document.getElementById('t-item-list');
    if (ttItem && curTeacherTopic) {
      syncTeacherTopicChrome(curTeacherTopic);
    }
    toast('Barcha o‘zgarishlar bekor qilindi');
  }
  else if (a === 't-confirm-moves') {
    if (!topicMoveStats().changes) return;
    confirmTopicChanges();
    syncTeacherTopicsChrome();
    toast('O‘zgarishlar tasdiqlandi');
  }
  else if (a === 'img-close') { closeLightbox(true); }
});
/* Ustoz > Foydalanuvchilar: amallar va modal */
document.addEventListener('click', function (e) {
  var t = e.target;
  if (!t || !t.closest) return;
  if (t.getAttribute && t.getAttribute('data-tu-backdrop')) { closeTuModal(); return; }
  if (t.closest('[data-tu-close]')) { closeTuModal(); return; }
  var presetBtn = t.closest('[data-tu-preset]');
  if (presetBtn) {
    var pta = document.getElementById('tu-contact-text');
    if (pta) {
      pta.value = presetBtn.getAttribute('data-tu-preset') || '';
      updateTuContactSms();
      pta.focus();
    }
    return;
  }
  var el = t.closest('[data-tu-act]');
  if (!el) return;
  var act = el.getAttribute('data-tu-act');
  var id = el.getAttribute('data-id');
  if (act === 'new-user') openTuModal('new-user');
  else if (act === 'new-teacher') openTuModal('new-teacher');
  else if (act === 'new-admin') openTuModal('new-admin');
  else if (act === 'edit') openTuModal('edit', id);
  else if (act === 'block') tuToggleBlock(id);
  else if (act === 'vip15') tuAddVip(id, 15);
  else if (act === 'vip30') tuAddVip(id, 30);
  else if (act === 'vipclear') tuClearVip(id);
  else if (act === 'delete') tuDeleteUser(id);
  else if (act === 'reset-user') tuResetUser(id);
  else if (act === 'pay') openTuPaymentModal(id);
});
/* Savol rasmini bosganda katta ko‘rinishda ochish (test, natija va o‘qituvchi ko‘rinishlarida) */
document.addEventListener('click', function (e) {
  if (!e.target || !e.target.closest) return;
  var lb = document.getElementById('op-lightbox');
  if (lb && !lb.hasAttribute('hidden')) return;
  var img = e.target.closest('.op-img-card img, .q-img img, .quiz-img img');
  var trigger = img ? (img.closest('.op-img-card') || img) : null;
  if (!img) {
    var card = e.target.closest('.op-img-card');
    if (card) { img = card.querySelector('img'); trigger = card; }
  }
  if (img) openLightbox(img.currentSrc || img.src, img.alt, trigger);
});
document.addEventListener('click', function (e) {
  var panel = document.getElementById('op-settings');
  if (panel && !panel.hasAttribute('hidden')) {
    if (!(e.target && e.target.closest && (e.target.closest('#op-settings') || e.target.closest('[data-action="test-settings"]')))) {
      panel.setAttribute('hidden', '');
      var toggles = document.querySelectorAll('.op-set-toggle');
      for (var i = 0; i < toggles.length; i++) toggles[i].setAttribute('aria-expanded', 'false');
    }
  }
  var pm = document.getElementById('profile-menu');
  if (!pm || pm.hasAttribute('hidden')) return;
  if (e.target && e.target.closest && e.target.closest('.profile-wrap')) return;
  closeProfileMenu();
});
document.addEventListener('input', function (e) {
  if (e.target.id === 'reg-phone') {
    e.target.value = formatUzPhone(e.target.value);
  } else if (e.target.id === 'student-login') {
    if (!/[a-zA-Zа-яА-Я]/.test(e.target.value)) e.target.value = formatUzPhone(e.target.value);
  } else if (e.target.id === 'tu-f-phone' && e.target.classList && e.target.classList.contains('tu-phone-local')) {
    e.target.value = formatUzPhone(e.target.value);
  } else if (e.target && e.target.id === 'tu-contact-text') {
    updateTuContactSms();
  } else if (e.target.id === 'sec-filter' && curSection) {
    filters[curSection] = e.target.value;
    renderSectionItems(curSection);
  } else if (e.target.id === 'search-q') {
    search.q = e.target.value;
    clearTimeout(search.timer);
    search.timer = setTimeout(runSearch, 160);
  } else if (e.target.id === 'teacher-filter') {
    teacherFilter = e.target.value;
    var tbox = document.getElementById('teacher-list');
    if (tbox) setHtml(tbox, teacherRowsHtml());
  } else if (e.target.id === 'tu-user-q') {
    tuFilter.q = e.target.value;
    tuRefreshUsers();
  } else if (e.target.id === 'res-q') {
    resFilter.q = e.target.value;
    var rbox = document.getElementById('res-list');
    if (rbox) setHtml(rbox, resultsListHtml());
  } else if (e.target.id === 't-topic-q') {
    teacherTopicQ = e.target.value;
    clearTimeout(teacherTopicTimer);
    teacherTopicTimer = setTimeout(function () {
      var tbox2 = document.getElementById('t-topic-results');
      if (tbox2) setHtml(tbox2, teacherTopicsBodyHtml());
    }, 120);
  } else if (e.target.id === 't-item-filter') {
    teacherTopicFilter = e.target.value;
    var tlist = document.getElementById('t-item-list');
    if (tlist && curTeacherTopic) setHtml(tlist, teacherTopicListHtml(curTeacherTopic));
  } else if (e.target.id === 'nq-text') {
    if (newqDraft) newqDraft.text = e.target.value;
  } else if (e.target.classList && e.target.classList.contains('nq-opt-input')) {
    if (newqDraft) {
      var nqi = Number(e.target.getAttribute('data-opt'));
      if (nqi >= 0 && nqi < newqDraft.options.length) newqDraft.options[nqi] = e.target.value;
    }
  } else if (e.target.id === 'eq-text') {
    if (editqDraft) editqDraft.text = e.target.value;
  } else if (e.target.classList && e.target.classList.contains('eq-opt-input')) {
    if (editqDraft) {
      var eqi = Number(e.target.getAttribute('data-opt'));
      if (eqi >= 0 && eqi < editqDraft.options.length) editqDraft.options[eqi] = e.target.value;
    }
  }
});
document.addEventListener('change', function (e) {
  if (e.target.name === 'tu-pay-status') {
    var payWrap = document.getElementById('tu-pay-left-wrap');
    if (payWrap) payWrap.hidden = e.target.value !== 'remaining';
    var opts = document.querySelectorAll('.tu-pay-opt');
    for (var poi = 0; poi < opts.length; poi++) {
      var inp = opts[poi].querySelector('input');
      opts[poi].classList.toggle('on', !!(inp && inp.checked));
    }
    if (e.target.value === 'remaining') { var pl = document.getElementById('tu-pay-left'); if (pl) setTimeout(function () { try { pl.focus(); } catch (x) {} }, 30); }
    return;
  }
  if (e.target.id === 'search-sec') { search.sec = e.target.value; runSearch(); }
  else if (e.target.id === 'res-student') {
    resFilter.student = e.target.value;
    var rbox = document.getElementById('res-list');
    if (rbox) setHtml(rbox, resultsListHtml());
  } else if (e.target.id === 'tu-role-filter') {
    tuFilter.role = e.target.value;
    tuRefreshUsers();
  } else if (e.target.id === 'nq-topic') {
    if (newqDraft) newqDraft.topicId = e.target.value;
  } else if (e.target.name === 'nq-correct') {
    readNewQuestionForm();
  } else if (e.target.id === 'nq-img-file') {
    var nqFile = e.target.files && e.target.files[0];
    handleNewQImage(nqFile);
    e.target.value = '';
  } else if (e.target.name === 'eq-correct') {
    readQuestionEditForm();
  } else if (e.target.id === 'eq-img-file') {
    var eqFile = e.target.files && e.target.files[0];
    handleEditQImage(eqFile);
    e.target.value = '';
  }
});
document.addEventListener('submit', function (e) {
  if (e.target && e.target.id === 'newq-form') { e.preventDefault(); saveNewQuestion(); }
  if (e.target && e.target.id === 'newtopic-form') { e.preventDefault(); saveNewTopic(); }
  if (e.target && e.target.id === 'edittopic-form') { e.preventDefault(); saveTopicEdit(e.target.getAttribute('data-tid')); }
  if (e.target && e.target.id === 'editq-form') { e.preventDefault(); saveQuestionEdit(e.target.getAttribute('data-qid')); }
  if (e.target && e.target.id === 'tu-user-form') { e.preventDefault(); saveTuUserForm(); }
  if (e.target && e.target.id === 'tu-pay-form') { e.preventDefault(); saveTuPaymentForm(); }
  if (e.target && e.target.id === 'tu-contact-form') { e.preventDefault(); sendTuContactNotice(); }
});
/* ---------- Savollar orasida gorizontal surish va ikki barmoq bilan masshtablash ---------- */
var QUIZ_ZOOM_MIN = 0.8, QUIZ_ZOOM_MAX = 2;
var qSwipe = { id: null, x: 0, y: 0, lx: 0, ly: 0, axis: '', active: false, down: false, blockClickUntil: 0 };
var qPinch = { on: false, d0: 1, z0: 1, moved: false, ids: [] }, qZoomHudTimer = null;
function quizOverlayOpen() {
  var lb = document.getElementById('op-lightbox');
  if (lb && !lb.hasAttribute('hidden')) return true;
  var sp = document.getElementById('op-settings');
  return !!(sp && !sp.hasAttribute('hidden'));
}
function quizInArea(target) {
  if (activeView !== 'quiz' || !session) return false;
  if (!target || !target.closest) return false;
  if (!target.closest('.quiz-container')) return false;
  return !quizOverlayOpen();
}
function qSwipeCanStart(target) {
  if (!quizInArea(target)) return false;
  if (target.closest('input,textarea,select,a,.op-nav,.op-topbar,.op-qstrip,.op-study,.op-settings')) return false;
  var main = target.closest('.op-main');
  var el = target;
  while (el && el !== main && !(el.classList && el.classList.contains('quiz-container'))) {
    if (el.scrollWidth > el.clientWidth + 4) {
      var ox = window.getComputedStyle(el).overflowX;
      if (ox === 'auto' || ox === 'scroll') return false;
    }
    el = el.parentElement;
  }
  return true;
}
function quizZoomClamp(z) {
  z = Math.round((Number(z) || 1) * 100) / 100;
  return Math.max(QUIZ_ZOOM_MIN, Math.min(QUIZ_ZOOM_MAX, z));
}
function applyQuizZoom(z, save) {
  z = quizZoomClamp(z);
  QUIZ_PREFS.zoom = z;
  var shells = document.querySelectorAll('.quiz-container.op-shell');
  for (var i = 0; i < shells.length; i++) shells[i].style.setProperty('--op-zoom', String(z));
  var lbl = document.getElementById('op-zoom-val');
  if (lbl) lbl.textContent = Math.round(z * 100) + '%';
  if (save) saveQuizPrefs();
  showQuizZoomHud(z);
}
function showQuizZoomHud(z) {
  var hud = document.getElementById('op-zoom-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'op-zoom-hud';
    hud.className = 'op-zoom-hud';
    hud.setAttribute('aria-live', 'polite');
    document.body.appendChild(hud);
  }
  hud.textContent = Math.round(z * 100) + '%';
  hud.classList.add('on');
  if (qZoomHudTimer) { clearTimeout(qZoomHudTimer); qZoomHudTimer = null; }
  qZoomHudTimer = setTimeout(function () {
    hud.classList.remove('on');
    qZoomHudTimer = null;
  }, 900);
}
function qPinchDist(a, b) {
  var dx = a.x - b.x, dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy) || 1;
}
function qPinchStart(t1, t2) {
  qPinch.on = true; qPinch.moved = false; qPinch.ids = [t1.identifier, t2.identifier];
  qPinch.d0 = qPinchDist({ x: t1.clientX, y: t1.clientY }, { x: t2.clientX, y: t2.clientY });
  qPinch.z0 = QUIZ_PREFS.zoom || 1;
  qSwipe.down = false; qSwipe.active = false; qSwipe.axis = '';
}
function qPinchEnd(blockClick) {
  if (!qPinch.on) return;
  qPinch.on = false;
  qSwipe.down = false; qSwipe.active = false; qSwipe.axis = '';
  if (qPinch.moved) {
    saveQuizPrefs();
    if (blockClick) qSwipe.blockClickUntil = Date.now() + 450;
    if (qZoomHudTimer) { clearTimeout(qZoomHudTimer); qZoomHudTimer = null; }
    qZoomHudTimer = setTimeout(function () {
      var hud = document.getElementById('op-zoom-hud');
      if (hud) hud.classList.remove('on');
      qZoomHudTimer = null;
    }, 700);
  }
}
function qTouchFind(list, id) {
  for (var i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i];
  return null;
}
function qChangedHas(list, id) {
  list = list || [];
  for (var i = 0; i < list.length; i++) if (list[i].identifier === id) return true;
  return false;
}
document.addEventListener('touchstart', function (e) {
  if (!e.touches || !e.touches.length) return;
  if (!quizInArea(e.target)) return;
  if (e.touches.length >= 2) {
    qPinchStart(e.touches[0], e.touches[1]);
    if (e.cancelable) e.preventDefault();
    return;
  }
  var t = e.touches[0];
  qPinch.on = false; qPinch.moved = false; qPinch.ids = [];
  qSwipe.id = t.identifier;
  qSwipe.x = t.clientX; qSwipe.y = t.clientY;
  qSwipe.lx = t.clientX; qSwipe.ly = t.clientY;
  qSwipe.axis = ''; qSwipe.down = true;
  qSwipe.active = qSwipeCanStart(e.target);
}, { passive: false });
document.addEventListener('touchmove', function (e) {
  if (!e.touches || !e.touches.length) return;
  if (qPinch.on) {
    if (e.touches.length >= 2) {
      var a = qTouchFind(e.touches, qPinch.ids[0]), b = qTouchFind(e.touches, qPinch.ids[1]);
      if (a && b) {
        if (e.cancelable) e.preventDefault();
        var ratio = qPinchDist({ x: a.clientX, y: a.clientY }, { x: b.clientX, y: b.clientY }) / qPinch.d0;
        if (Math.abs(ratio - 1) > 0.02) qPinch.moved = true;
        if (qPinch.moved) {
          var z = quizZoomClamp(qPinch.z0 * ratio);
          if (Math.abs(z - (QUIZ_PREFS.zoom || 1)) > 0.004) applyQuizZoom(z, false);
        }
      }
    }
    return;
  }
  if (!qSwipe.down || !qSwipe.active) return;
  var t = qTouchFind(e.touches, qSwipe.id);
  if (!t) return;
  qSwipe.lx = t.clientX; qSwipe.ly = t.clientY;
  var dx = t.clientX - qSwipe.x, dy = t.clientY - qSwipe.y;
  if (!qSwipe.axis) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dx) >= Math.abs(dy) * 1.05) qSwipe.axis = 'x';
    else if (Math.abs(dy) > Math.abs(dx) * 1.4) { qSwipe.axis = 'y'; return; }
    else return;
  }
  if (qSwipe.axis === 'x' && e.cancelable) e.preventDefault();
}, { passive: false });
function qTouchEnd(e) {
  var changed = e.changedTouches || [];
  if (qPinch.on) {
    if (e.type === 'touchcancel' || qChangedHas(changed, qPinch.ids[0]) || qChangedHas(changed, qPinch.ids[1]) || (e.touches && e.touches.length < 2)) {
      qPinchEnd(e.type !== 'touchcancel');
    }
    return;
  }
  if (!qSwipe.down) return;
  if (e.type !== 'touchcancel' && !qChangedHas(changed, qSwipe.id)) return;
  var dx = qSwipe.lx - qSwipe.x, dy = qSwipe.ly - qSwipe.y;
  var active = qSwipe.active, axis = qSwipe.axis;
  qSwipe.down = false; qSwipe.active = false; qSwipe.axis = '';
  if (e.type === 'touchcancel' || !active || axis === 'y') return;
  if (axis === '' && Math.abs(dx) <= Math.abs(dy) * 1.2) return;
  var vw = window.innerWidth || document.documentElement.clientWidth || 360;
  var th = Math.max(44, Math.min(90, Math.round(vw * 0.12)));
  if (Math.abs(dx) < th || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
  qSwipe.blockClickUntil = Date.now() + 450;
  if (dx < 0) nextQ(); else prevQ();
}
document.addEventListener('touchend', qTouchEnd, true);
document.addEventListener('touchcancel', qTouchEnd, true);
window.addEventListener('blur', function () {
  qPinch.on = false; qPinch.moved = false; qPinch.ids = [];
  qSwipe.down = false; qSwipe.active = false; qSwipe.axis = ''; qSwipe.id = null;
});
document.addEventListener('gesturestart', function (e) { if (activeView === 'quiz' && session) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturechange', function (e) { if (activeView === 'quiz' && session) e.preventDefault(); }, { passive: false });
document.addEventListener('click', function (e) {
  if (Date.now() < qSwipe.blockClickUntil) {
    e.preventDefault();
    e.stopPropagation();
    qSwipe.blockClickUntil = 0;
  }
}, true);
document.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target) {
    if (e.target.id === 'student-login' || e.target.id === 'student-pass') { e.preventDefault(); tryStudentLogin(); return; }
    if (e.target.id === 'reg-phone' || e.target.id === 'reg-name' || e.target.id === 'reg-address' || e.target.id === 'reg-pass' || e.target.id === 'reg-pass2') { e.preventDefault(); tryStudentRegister(); return; }
  }
  if (e.key === 'Escape' && tuModal) { e.preventDefault(); closeTuModal(); return; }
  var lbEl = document.getElementById('op-lightbox');
  if (lbEl && !lbEl.hasAttribute('hidden')) {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); closeLightbox(true); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Tab') { e.preventDefault(); }
    return;
  }
  if (e.key === 'Escape') {
    var escPmAny = document.getElementById('profile-menu');
    if (escPmAny && !escPmAny.hasAttribute('hidden')) {
      closeProfileMenu();
      e.preventDefault();
      return;
    }
    var escPanelAny = document.getElementById('op-settings');
    if (escPanelAny && !escPanelAny.hasAttribute('hidden')) {
      escPanelAny.setAttribute('hidden', '');
      var escAnyToggles = document.querySelectorAll('.op-set-toggle');
      for (var eai = 0; eai < escAnyToggles.length; eai++) escAnyToggles[eai].setAttribute('aria-expanded', 'false');
      e.preventDefault();
      return;
    }
  }
  if (activeView !== 'quiz' || !session) return;
  var tag = (e.target && e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (e.key === 'Escape') {
    var escPanel = document.getElementById('op-settings');
    if (escPanel && !escPanel.hasAttribute('hidden')) {
      escPanel.setAttribute('hidden', '');
      var escToggles = document.querySelectorAll('.op-set-toggle');
      for (var esi = 0; esi < escToggles.length; esi++) escToggles[esi].setAttribute('aria-expanded', 'false');
      return;
    }
    if (window.AvtoZiyo.fullscreenMode) {
      window.AvtoZiyo.toggleFullscreen();
    }
    return;
  }
  if (e.key === 'ArrowLeft') { e.preventDefault(); prevQ(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); nextQ(); }
  else if (/^[1-5]$/.test(e.key)) {
    var j = +e.key - 1;
    if (j < Q[session.qids[session.idx]][1].length) choose(j);
  }
  else if (/^F[1-4]$/.test(e.key)) {
    e.preventDefault();
    var fj = +e.key.charAt(1) - 1;
    if (fj < Q[session.qids[session.idx]][1].length) choose(fj);
  }
});
window.addEventListener('hashchange', route);
window.addEventListener('hashchange', function () { if (ONLINE) onlineTick(); });
/* Admin panel boshqa tabda bazani o‘zgartirsa — joriy sessiyani yangilash */
function customRuntimeSig(db) {
  var cq = db && db.customQuestions && typeof db.customQuestions === 'object' ? db.customQuestions : {};
  var ct = db && Array.isArray(db.customTopics) ? db.customTopics : [];
  var rt = db && Array.isArray(db.removedTopics) ? db.removedTopics : [];
  var te = db && db.topicEdits && typeof db.topicEdits === 'object' && !Array.isArray(db.topicEdits) ? db.topicEdits : {};
  var qe = db && db.questionEdits && typeof db.questionEdits === 'object' && !Array.isArray(db.questionEdits) ? db.questionEdits : {};
  return JSON.stringify([cq, ct, rt, te, qe]);
}
window.addEventListener('storage', function (e) {
  if (ONLINE) return; /* onlayn rejimda ma’lumot server orqali sinxronlanadi */
  if (e.key !== DB_KEY && e.key !== null) return;
  var oldCustomSig = customRuntimeSig(DB);
  DB = loadDB();
  var newCustomSig = customRuntimeSig(DB);
  if (newCustomSig !== oldCustomSig && activeView === 'quiz') {
    PENDING_CUSTOM_SYNC = true; /* test tugagach yangi savollarni qo‘llash */
    return;
  }
  applyDbRuntime();
  if (!ROLE) return;
  var u = userById(ACTIVE && ACTIVE.id);
  if (!u || u.role !== ROLE || u.blocked) { logout(); return; }
  ACTIVE = u;
  if (ROLE === 'student') store = getStudentData(u.id);
  if (activeView === 'quiz') return; /* test paytida sahifani buzmaslik uchun */
  renderNav();
  route();
});
/* Imtihon paytida brauzerning “Orqaga” tugmasi bosilsa — hisobdan chiqmasdan bosh menyuga qaytamiz */
window.addEventListener('popstate', function () {
  if (session && session.mode === 'exam' && activeView === 'quiz') {
    session = null;
    lastResult = null;
    if (timerId) { clearInterval(timerId); timerId = null; }
    if (window.AvtoZiyo) window.AvtoZiyo.fullscreenMode = false;
    var fc = document.querySelector('.quiz-container');
    if (fc) fc.classList.remove('fullscreen-mode');
    if (location.hash !== '#/') { location.replace('#/'); } else { route(); }
  }
});
document.addEventListener('fullscreenchange', function () {
  if (document.fullscreenElement || !window.AvtoZiyo || !window.AvtoZiyo.fullscreenMode) return;
  /* Brauzer to‘liq ekrandan chiqarildi (ESC yoki tizim tugmasi) */
  window.AvtoZiyo.fullscreenMode = false;
  var fc = document.querySelector('.quiz-container');
  if (fc) fc.classList.remove('fullscreen-mode');
  syncFullscreenUI();
});

/* ---------- Bosh ekranga o‘rnatish (PWA) ---------- */
var installDeferredPrompt = null;
var installSessionDone = false;
function isStandaloneApp() {
  try {
    if (window.navigator.standalone === true) return true;
    if (!window.matchMedia) return false;
    return !!(window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches);
  } catch (e) { return false; }
}
function syncInstallUI() {
  var btn = document.getElementById('install-btn');
  if (!btn) return;
  if (isStandaloneApp() || installSessionDone) btn.setAttribute('hidden', '');
  else btn.removeAttribute('hidden');
  btn.classList.toggle('has-prompt', !!installDeferredPrompt);
}
function installPlatform() {
  var ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}
function closeInstallHelp() {
  var root = document.getElementById('install-help-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('install-open');
}
function openInstallHelp() {
  var root = document.getElementById('install-help-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'install-help-root';
    document.body.appendChild(root);
  }
  var p = installPlatform();
  var steps = p === 'ios' ? [
    'Safari brauzerining pastki qismidagi «Ulashish» tugmasini bosing.',
    'Ro‘yxatdan «Bosh ekranga qo‘shish» bandini tanlang.',
    '«Qo‘shish» tugmasini bosing — AvtoZiyo belgisi bosh ekranda paydo bo‘ladi.'
  ] : (p === 'android' ? [
    'Brauzerning yuqori o‘ng burchagidagi menyusini oching (⋮).',
    '«Ilovani o‘rnatish» yoki «Bosh ekranga qo‘shish» bandini tanlang.',
    '«O‘rnatish» yoki «Qo‘shish» tugmasini bosing.'
  ] : [
    'Brauzer menyusidan «Ilovani o‘rnatish» yoki «Bosh ekranga chiqarish» bandini tanlang.',
    '«O‘rnatish» tugmasini tasdiqlang — AvtoZiyo alohida ilova kabi ochiladi.'
  ]);
  var ol = '';
  for (var i = 0; i < steps.length; i++) {
    ol += '<li><span class="ist-num">' + (i + 1) + '</span><span>' + esc(steps[i]) + '</span></li>';
  }
  root.innerHTML = '<div class="tu-modal-backdrop" data-install-backdrop="1">' +
    '<div class="tu-modal install-help" role="dialog" aria-modal="true" aria-labelledby="install-help-title">' +
      '<div class="tu-modal-head"><h3 id="install-help-title">Bosh ekranga chiqarish</h3>' +
        '<button type="button" class="tu-x" data-install-close aria-label="Yopish">×</button></div>' +
      '<div class="install-help-body">' +
        '<p>AvtoZiyo-ni bosh ekranga qo‘shsangiz, u alohida ilova kabi ochiladi va keyingi kirishlarda parol qayta so‘ralmaydi.</p>' +
        '<ol class="install-steps">' + ol + '</ol>' +
        '<div class="install-help-foot"><button type="button" class="btn btn-primary btn-sm" data-install-close>Tushunarli</button></div>' +
      '</div>' +
    '</div></div>';
  if (LANG === 'cyr') trSubtree(root);
  document.body.classList.add('install-open');
  var okBtn = root.querySelector('.install-help-foot .btn');
  if (okBtn) setTimeout(function () { try { okBtn.focus(); } catch (e) {} }, 20);
}
function handleInstallClick() {
  if (isStandaloneApp()) { syncInstallUI(); toast('AvtoZiyo allaqachon bosh ekranga o‘rnatilgan'); return; }
  var ev = installDeferredPrompt;
  if (ev && typeof ev.prompt === 'function') {
    installDeferredPrompt = null;
    var choice = null, promptRes = null;
    try { promptRes = ev.prompt(); choice = ev.userChoice; } catch (err) { openInstallHelp(); syncInstallUI(); return; }
    if (promptRes && typeof promptRes.catch === 'function') {
      promptRes.catch(function () { openInstallHelp(); syncInstallUI(); });
    }
    if (choice && typeof choice.then === 'function') {
      choice.then(function (res) {
        if (res && res.outcome === 'accepted') {
          installSessionDone = true;
          toast('AvtoZiyo bosh ekranga o‘rnatilmoqda');
        }
        syncInstallUI();
      }, function () { syncInstallUI(); });
    } else {
      syncInstallUI();
    }
  } else {
    openInstallHelp();
  }
}
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  installDeferredPrompt = e;
  syncInstallUI();
});
window.addEventListener('appinstalled', function () {
  installDeferredPrompt = null;
  installSessionDone = true;
  closeInstallHelp();
  syncInstallUI();
  toast('AvtoZiyo bosh ekranga o‘rnatildi');
});
document.addEventListener('click', function (e) {
  var t = e.target;
  if (!t || !t.closest) return;
  if ((t.getAttribute && t.getAttribute('data-install-backdrop')) || t.closest('[data-install-close]')) {
    closeInstallHelp();
  }
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && document.body.classList.contains('install-open')) {
    e.preventDefault();
    closeInstallHelp();
  }
});
try {
  if (window.matchMedia) {
    var installMq = window.matchMedia('(display-mode: standalone)');
    if (installMq.addEventListener) installMq.addEventListener('change', syncInstallUI);
    else if (installMq.addListener) installMq.addListener(syncInstallUI);
  }
} catch (e) {}

/* init */
applyChrome();
syncInstallUI();
ensureSettingsPanel();
applyQuizPrefs();
window.addEventListener('resize', function () { positionSettingsPanel(lastSettingsToggle); positionProfileMenu(); });
var ft = document.getElementById('foot-total');
if (ft) ft.textContent = (DATA.meta && DATA.meta.total) ? DATA.meta.total : ALL_IDS.length;
var langSwitch = document.getElementById('lang-switch');
if (langSwitch) {
  langSwitch.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-lang]') : null;
    if (btn) setLang(btn.getAttribute('data-lang'));
  });
}
/* Sidebar toggle for mobile */
var menuToggle = document.getElementById('menu-toggle');
var sidebar = document.getElementById('sidebar');
function updateMenuToggle() {
  if (menuToggle) menuToggle.style.display = window.innerWidth <= 900 ? 'inline-flex' : 'none';
  if (sidebar && window.innerWidth > 900) sidebar.classList.remove('open');
}
updateMenuToggle();
window.addEventListener('resize', updateMenuToggle);
if (menuToggle && sidebar) {
  menuToggle.addEventListener('click', function () {
    var open = sidebar.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.addEventListener('click', function (e) {
    if (window.innerWidth <= 900 && sidebar.classList.contains('open')) {
      if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
        sidebar.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
      }
    }
  });
  /* Close sidebar when clicking a nav link on mobile */
  sidebar.addEventListener('click', function (e) {
    var link = e.target.closest('a[data-nav]');
    if (link && window.innerWidth <= 900) {
      sidebar.classList.remove('open');
      menuToggle.setAttribute('aria-expanded', 'false');
    }
  });
}
window.AvtoZiyo = {
  latToCyr: latToCyr,
  cyrToLat: cyrToLat,
  getLang: function () { return LANG; },
  setLang: setLang,
  // Quiz functions for external access
  jumpQ: function (i) { jumpQ(i); },
  nextQ: function () { nextQ(); },
  prevQ: function () { prevQ(); },
  choose: function (j) { choose(j); },
  finishQuiz: function (auto) { finishQuiz(auto); },
  exitQuiz: function () { exitQuiz(); },
  gotoUnanswered: function () {
    if (!session) return;
    var unansweredIdx = session.answers.findIndex(function (x) { return x === null; });
    if (unansweredIdx >= 0) { jumpQ(unansweredIdx); }
    else { toast('Barcha savollarga javob berilgan'); }
    var sidebar = document.getElementById('quiz-sidebar-left');
    if (sidebar && window.innerWidth <= 1024) sidebar.classList.remove('open');
  },
  getSession: function () { return session; },
  getStore: function () { return store; },
  presenceTick: tuPresenceTick,
  fullscreenMode: false,
  toggleFullscreen: function () {
    this.fullscreenMode = !this.fullscreenMode;
    var container = document.querySelector('.quiz-container');
    if (container) container.classList.toggle('fullscreen-mode', this.fullscreenMode);
    syncFullscreenUI();
    try {
      if (this.fullscreenMode) {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          var rq = document.documentElement.requestFullscreen();
          if (rq && rq.catch) rq.catch(function () {});
        }
        toast('To‘liq ekran rejimi. Chiqish uchun ESC yoki tugmani bosing.');
      } else if (document.fullscreenElement && document.exitFullscreen) {
        var ex = document.exitFullscreen();
        if (ex && ex.catch) ex.catch(function () {});
      }
    } catch (e) {}
  }
};
/* /admin manzili orqali kirilganda alohida admin panelga yo‘naltirish */
if (!ROLE && /\/admin\/?$/i.test(location.pathname)) {
  location.replace(location.pathname.replace(/\/+$/, '') + '.html' + location.search + location.hash);
  return;
}
setInterval(tuPresenceTick, 15000);
/* Oldingi sessiyani tiklash (sahifa yangilanishi yoki back/forward dan keyin) */
if (ONLINE) {
  onlineBoot();
} else {
  if (restoreAuth()) {
    document.body.classList.remove('no-role');
    renderNav();
  }
  route();
}

})();
