/**
 * AvtoZiyo Online - Main Application
 */
(function () {
    'use strict';

    // Global state
    const API_BASE = window.API_BASE || '/api/';
    const APP_URL = window.APP_URL || '/';
    const USER_DATA = window.USER_DATA || null;
    const LANG_KEY = 'avtoziyo_lang';
    let LANG = 'lat';
    let currentView = 'dashboard';
    let quizSession = null;
    let quizQuestions = [];
    let currentQuestionIndex = 0;

    // Initialize
    document.addEventListener('DOMContentLoaded', init);

    function init() {
        // Load language
        try { const saved = localStorage.getItem(LANG_KEY); if (saved === 'cyr' || saved === 'lat') LANG = saved; } catch (e) {}
        applyLanguage();

        // Setup language switcher
        document.querySelectorAll('#lang-switch [data-lang]').forEach(btn => {
            btn.addEventListener('click', () => setLang(btn.dataset.lang));
        });

        // Setup mobile menu
        const menuToggle = document.getElementById('menu-toggle');
        const sidebar = document.getElementById('sidebar');
        if (menuToggle && sidebar) {
            menuToggle.addEventListener('click', () => {
                sidebar.classList.toggle('open');
                menuToggle.setAttribute('aria-expanded', sidebar.classList.contains('open'));
            });
            document.addEventListener('click', (e) => {
                if (window.innerWidth <= 900 && sidebar.classList.contains('open')) {
                    if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
                        sidebar.classList.remove('open');
                        menuToggle.setAttribute('aria-expanded', 'false');
                    }
                }
            });
        }

        // Setup user box
        renderUserBox();

        // Setup navigation
        renderNavigation();

        // Route
        route();
    }

    // Language
    const CYR_MAP = { a:'а', b:'б', c:'с', d:'д', e:'е', f:'ф', g:'г', h:'ҳ', i:'и', j:'ж', k:'к', l:'л', m:'м', n:'н', o:'о', p:'п', q:'қ', r:'р', s:'с', t:'т', u:'у', v:'в', w:'в', x:'х', y:'й', z:'з' };
    const CYR_FIX = [['Франсия','Франция'],['франсия','франция'],['Швейтсария','Швейцария'],['швейтсария','швейцария'],['Бельгия','Бельгия'],['бельгия','бельгия'],['Польша','Польша'],['полша','польша'],['Компьютер','Компьютер'],['компьютер','компьютер'],['Пульсация','Пульсация'],['пульсация','пульсация'],['Аэропорт','Аэропорт'],['аэропорт','аэропорт'],['Коэффициент','Коэффициент'],['коэффициент','коэффициент'],['Оффлайн','Оффлайн'],['оффлайн','оффлайн'],['Онлайн','Онлайн'],['онлайн','онлайн']];
    const APOS_RE = /[\u2018\u2019\u02BB\u02BC\u00B4\u0060\u0027]/;
    const PROTECT_RE = /(Test\.xuss\.uz|localStorage|JSON|AvtoZiyo|OFFLINE|ONLINE)/g;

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
            var ch = str.charAt(i), lo = ch.toLowerCase();
            var map = { 'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'j','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'x','ц':'ts','ч':'ch','ш':'sh','щ':'sh','ъ':"'",'ы':'i','ь':'','э':'e','ю':'yu','я':'ya','ў':"o'","ғ":"g'","қ":'q',"ҳ":'h',"ү":'u',"ң":'ng' }[lo];
            if (map == null) { out += ch; continue; }
            if (ch !== lo && map) out += map.charAt(0).toUpperCase() + map.slice(1); else out += map;
        }
        return out;
    }

    function T(s) {
        if (s == null) return '';
        s = String(s);
        return LANG === 'cyr' ? latToCyr(s) : s;
    }

    function trNode(node) {
        if (!node) return;
        if (node.nodeType === 3) {
            var v = node.nodeValue;
            if (v && /[A-Za-z]/.test(v)) {
                var t = latToCyr(v);
                if (t !== v) node.nodeValue = t;
            }
        } else if (node.nodeType === 1) {
            if (node.hasAttribute && node.hasAttribute('data-raw')) return;
            ['placeholder','title','aria-label','alt'].forEach(function (a) {
                if (node.hasAttribute(a)) {
                    var av = node.getAttribute(a);
                    if (av && /[A-Za-z]/.test(av)) {
                        var at = latToCyr(av);
                        if (at !== av) node.setAttribute(a, at);
                    }
                }
            });
            for (var i = node.childNodes.length - 1; i >= 0; i--) trNode(node.childNodes[i]);
        }
    }

    function setHtml(el, html) {
        if (typeof el === 'string') el = document.getElementById(el);
        if (!el) return null;
        el.innerHTML = html;
        if (LANG === 'cyr') trNode(el);
        return el;
    }

    function applyLanguage() {
        document.title = T(LANG === 'cyr' ? 'АвтоЗиё — Онлайн' : 'AvtoZiyo — Online');
        setLangUI();
        applyLanguageToPage();
    }

    function setLangUI() {
        var cyr = LANG === 'cyr';
        var el;
        el = document.getElementById('brand-name'); if (el) el.textContent = cyr ? 'АвтоЗиё' : 'AvtoZiyo';
        el = document.getElementById('brand-sub'); if (el) el.textContent = cyr ? 'ОНЛАЙН' : 'ONLINE';
        el = document.getElementById('brand-link'); if (el) el.setAttribute('aria-label', cyr ? 'Бош саҳифа' : 'Bosh sahifa');
        var btns = document.querySelectorAll('#lang-switch [data-lang]');
        btns.forEach(function (b) {
            var lang = b.getAttribute('data-lang'), on = lang === LANG;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            var ttl = lang === 'lat' ? (cyr ? 'Лотин алифбоси' : 'Lotin alifbosi') : (cyr ? 'Кирилл алифбоси' : 'Kirill alifbosi');
            b.setAttribute('title', ttl);
        });
    }

    function applyLanguageToPage() {
        if (LANG === 'cyr') trNode(document.body);
    }

    function setLang(lang) {
        lang = lang === 'cyr' ? 'cyr' : 'lat';
        if (lang === LANG) return;
        LANG = lang;
        try { localStorage.setItem(LANG_KEY, LANG); } catch (e) {}
        setLangUI();
        applyLanguageToPage();
        renderNavigation();
        route();
    }

    // API Helper
    async function api(endpoint, options = {}) {
        const url = API_BASE + endpoint;
        const opts = {
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || ''
            },
            credentials: 'same-origin',
            ...options
        };
        if (options.body && typeof options.body === 'object') {
            opts.body = JSON.stringify(options.body);
        }
        const response = await fetch(url, opts);
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || 'API Error');
        }
        return data;
    }

    // Toast
    let toastTimer = null;
    function toast(msg, type = 'info') {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = T(msg);
        el.className = 'toast ' + (type === 'error' ? 'alert-error' : '');
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
    }

    // Escape HTML
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    // Icons
    const ICONS = {
        home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
        layers: '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
        clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2"/><path d="M9 10h6"/><path d="M9 14h6"/><path d="M9 18h4"/>',
        timer: '<path d="M10 2h4"/><path d="M12 14l3-3"/><circle cx="12" cy="14" r="8"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
        history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
        target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
        flag: '<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>',
        users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
        settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
        logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
        refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.4L3 16"/><path d="M3 21v-5h5"/>',
        back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
        list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
        check: '<path d="M20 6 9 17l-5-5"/>',
        x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        alert: '<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
        target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
        flag: '<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>',
        arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
        plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
        edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
        trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
        download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
        upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 8 5-5 5 5"/><path d="M12 3v12"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
        book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    };
    function ic(name, cls) {
        return '<svg class="' + (cls || 'icon') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
    }

    // User Box
    function renderUserBox() {
        const box = document.getElementById('userbox');
        if (!box || !USER_DATA) return;
        var label = USER_DATA.role === 'admin' ? 'Admin' : (USER_DATA.role === 'teacher' ? 'Ustoz' : 'Talaba');
        box.innerHTML = '<span class="user-chip"><b>' + esc(USER_DATA.name) + '</b><small>' + label + '</small></span>' +
            '<button type="button" class="btn btn-sm mode-btn" data-action="logout" title="Chiqish">' + ic('logout') + '<span>Chiqish</span></button>';
        box.querySelector('[data-action="logout"]').addEventListener('click', logout);
    }

    // Navigation
    function renderNavigation() {
        const topnav = document.getElementById('topnav');
        const sidenav = document.getElementById('sidenav');
        if (!topnav || !sidenav) return;

        var topLinks = '', sideLinks = '';
        var role = USER_DATA?.role || 'student';

        if (role === 'student') {
            topLinks = '<a href="#/dashboard" data-nav="dashboard">Bosh</a>' +
                '<a href="#/topics" data-nav="topics">Mavzular</a>' +
                '<a href="#/exam" data-nav="exam">Imtihon</a>' +
                '<a href="#/wrong" data-nav="wrong">Xatolar</a>' +
                '<a href="#/progress" data-nav="progress">Progress</a>' +
                '<a href="#/history" data-nav="history">Tarix</a>';
            sideLinks = '<div class="nav-label">Talaba</div>' +
                '<a href="#/dashboard" data-nav="dashboard" class="on">' + ic('home') + 'Bosh sahifa</a>' +
                '<a href="#/topics" data-nav="topics">' + ic('layers') + 'Mavzular</a>' +
                '<a href="#/exam" data-nav="exam">' + ic('timer') + 'Imtihon</a>' +
                '<a href="#/wrong" data-nav="wrong">' + ic('flag') + 'Xatolar</a>' +
                '<a href="#/progress" data-nav="progress">' + ic('target') + 'Progress</a>' +
                '<a href="#/history" data-nav="history">' + ic('history') + 'Tarix</a>';
        } else if (role === 'teacher') {
            topLinks = '<a href="#/dashboard" data-nav="t-dashboard">Dashboard</a>' +
                '<a href="#/students" data-nav="t-students">Talabalar</a>' +
                '<a href="#/topics" data-nav="t-topics">Mavzular</a>' +
                '<a href="#/results" data-nav="t-results">Natijalar</a>';
            sideLinks = '<div class="nav-label">Ustoz</div>' +
                '<a href="#/dashboard" data-nav="t-dashboard" class="on">' + ic('home') + 'Dashboard</a>' +
                '<a href="#/students" data-nav="t-students">' + ic('users') + 'Talabalar</a>' +
                '<a href="#/topics" data-nav="t-topics">' + ic('layers') + 'Mavzular</a>' +
                '<a href="#/results" data-nav="t-results">' + ic('clipboard') + 'Natijalar</a>';
        } else {
            topLinks = '<a href="#/dashboard" data-nav="a-dashboard">Dashboard</a>' +
                '<a href="#/users" data-nav="a-users">Foydalanuvchilar</a>' +
                '<a href="#/topics" data-nav="a-topics">Mavzular</a>' +
                '<a href="#/questions" data-nav="a-questions">Savollar</a>' +
                '<a href="#/settings" data-nav="a-settings">Sozlamalar</a>';
            sideLinks = '<div class="nav-label">Admin</div>' +
                '<a href="#/dashboard" data-nav="a-dashboard" class="on">' + ic('home') + 'Dashboard</a>' +
                '<a href="#/users" data-nav="a-users">' + ic('users') + 'Foydalanuvchilar</a>' +
                '<a href="#/topics" data-nav="a-topics">' + ic('layers') + 'Mavzular</a>' +
                '<a href="#/questions" data-nav="a-questions">' + ic('clipboard') + 'Savollar</a>' +
                '<a href="#/settings" data-nav="a-settings">' + ic('settings') + 'Sozlamalar</a>';
        }
        setHtml(topnav, topLinks);
        setHtml(document.getElementById('sidenav'), sideLinks);

        // Active state
        document.querySelectorAll('[data-nav]').forEach(function (a) {
            a.classList.toggle('on', a.getAttribute('data-nav') === currentView);
            a.addEventListener('click', function (e) {
                e.preventDefault();
                var nav = a.getAttribute('data-nav');
                if (nav) { location.hash = '#/' + nav; }
            });
        });
    }

    // Logout
    function logout() {
        if (confirm(T('Chiqishni tasdiqlaysizmi?'))) {
            fetch(API_BASE + 'auth.php?action=logout', { method: 'POST', credentials: 'same-origin' })
                .then(() => { location.href = APP_URL; });
        }
    }

    // Router
    function route() {
        var hash = location.hash.replace(/^#\/?/, '');
        var parts = hash.split('/').filter(Boolean);
        var view = parts[0] || 'dashboard';

        // Role-based access
        var role = USER_DATA?.role || 'student';
        if (role === 'student' && view.startsWith('t-')) view = 'dashboard';
        if (role === 'teacher' && (view.startsWith('a-') || view.startsWith('t-') === false && view !== 'dashboard')) view = 'dashboard';
        if (role === 'admin' && view.startsWith('t-')) view = 'dashboard';

        if (view === currentView) return;
        currentView = view;

        // Update active nav
        document.querySelectorAll('[data-nav]').forEach(function (a) {
            a.classList.toggle('on', a.getAttribute('data-nav') === view);
        });

        // Render view
        renderView(view, parts.slice(1));
    }

    function renderView(view, args) {
        var app = document.getElementById('app');
        if (!app) return;

        if (view === 'dashboard') return renderDashboard();
        if (view === 'topics') return renderTopics();
        if (view === 'exam') return renderExam();
        if (view === 'wrong') return renderWrong();
        if (view === 'progress') return renderProgress();
        if (view === 'history') return renderHistory();
        if (view === 't-dashboard') return renderTeacherDashboard();
        if (view === 't-students') return renderTeacherStudents();
        if (view === 'a-dashboard') return renderAdminDashboard();
        if (view === 'a-users') return renderAdminUsers();
        if (view === 'a-topics') return renderAdminTopics();
        if (view === 'a-questions') return renderAdminQuestions();
        if (view === 'a-settings') return renderAdminSettings();

        setHtml(app, '<p class="ph">Sahifa topilmadi</p>');
    }

    // Dashboard (Student)
    async function renderDashboard() {
        var app = document.getElementById('app');
        try {
            var [statsRes, topicsRes] = await Promise.all([
                api('user.php?action=stats'),
                api('questions.php?action=topics')
            ]);
            var stats = statsRes.data;
            var topics = topicsRes.data;

            var h = '<section class="hero">' +
                '<div class="hero-badge">' + ic('check') + ' Online rejim — markaziy baza</div>' +
                '<h1>Assalomu alaykum, <span>' + esc(USER_DATA.name) + '</span></h1>' +
                '<p>Test yeching, natijalarni kuzating va xatolar ustida ishlang.</p>' +
                '<div class="hero-stats">' +
                '<div class="hstat"><b>' + (stats.total_tests || 0) + '</b><span>test</span></div>' +
                '<div class="hstat"><b>' + (stats.total_correct || 0) + '</b><span>to\'g\'ri</span></div>' +
                '<div class="hstat"><b>' + (stats.avg_percentage ? Math.round(stats.avg_percentage) + '%' : '0%') + '</b><span>o\'rtacha</span></div>' +
                '<div class="hstat"><b>' + (stats.wrong_questions || 0) + '</b><span>xato</span></div>' +
                '</div>' +
                '</section>';

            h += '<div class="sec-title"><h2>Mavzular</h2></div><div class="cards">';
            topics.forEach(function (t) {
                var progress = 0; // TODO: get user progress for this topic
                h += '<a class="card" href="#/topic/' + t.id + '">' +
                    '<span class="card-ico">' + ic('layers') + '</span>' +
                    '<h3>' + esc(t.name) + '</h3>' +
                    '<p>' + t.question_count + ' ta savol</p>' +
                    '<div class="card-foot"><span>' + t.question_count + ' savol</span><span class="arrow">Boshlash →</span></div>' +
                    '<div class="pbar"><i style="width:' + progress + '%"></i></div>' +
                    '</a>';
            });
            h += '</div>';

            h += '<div class="quick-row">' +
                '<a class="card" href="#/exam"><span class="card-ico">' + ic('timer') + '</span><h3>Imtihon</h3><p>20 ta tasodifiy savol, 25 daqiqa</p></a>' +
                '<a class="card" href="#/wrong"><span class="card-ico">' + ic('flag') + '</span><h3>Xatolar ustida ishlash</h3><p>' + (stats.wrong_questions || 0) + ' ta xato savol</p></a>' +
                '</div>';

            setHtml(app, h);
        } catch (e) {
            console.error(e);
            setHtml(app, '<p class="ph">Ma\'lumotlarni yuklashda xato</p>');
        }
    }

    // Topics list
    async function renderTopics() {
        var app = document.getElementById('app');
        try {
            var topicsRes = await api('questions.php?action=topics');
            var topics = topicsRes.data;

            var h = '<a class="back-link" href="#/dashboard">' + ic('back') + ' Bosh sahifa</a>' +
                '<div class="page-head"><div><h1>Mavzular</h1><div class="sub">Tanlang va testni boshlang</div></div></div>' +
                '<div class="cards">';
            topics.forEach(function (t) {
                h += '<a class="card" href="#/topic/' + t.id + '">' +
                    '<span class="card-ico">' + ic('layers') + '</span>' +
                    '<h3>' + esc(t.name) + '</h3>' +
                    '<p>' + t.question_count + ' ta savol</p>' +
                    '<div class="card-foot"><span>' + t.question_count + ' savol</span><span class="arrow">Boshlash →</span></div>' +
                    '</a>';
            }
            h += '</div>';
            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Mavzularni yuklashda xato</p>');
        }
    }

    // Exam
    function renderExam() {
        var app = document.getElementById('app');
        var h = '<a class="back-link" href="#/dashboard">' + ic('back') + ' Bosh sahifa</a>' +
            '<div class="page-head"><div><h1>Imtihon</h1><div class="sub">20 ta savol · 25 daqiqa · 2 ta xato ruxsat etiladi</div></div></div>' +
            '<div class="card" style="max-width: 500px; margin: 0 auto;">' +
            '<h3 style="margin:0 0 16px;text-align:center">Imtihonni boshlash</h3>' +
            '<p style="color:var(--muted);text-align:center;margin:0 0 24px">20 ta tasodifiy savol, 25 daqiqa vaqt, 2 tagacha xato ruxsat etiladi.</p>' +
            '<button type="button" class="btn btn-primary btn-block" onclick="startExam()">' + ic('timer') + ' Imtihonni boshlash</button>' +
            '</div>';
        setHtml(app, h);
    }

    // Wrong questions
    async function renderWrong() {
        var app = document.getElementById('app');
        try {
            var res = await api('user.php?action=wrong_questions');
            var wrong = res.data;

            var h = '<a class="back-link" href="#/dashboard">' + ic('back') + ' Bosh sahifa</a>' +
                '<div class="page-head"><div><h1>Xatolar ustida ishlash</h1><div class="sub">' + wrong.length + ' ta xato savol</div></div></div>';

            if (wrong.length === 0) {
                h += '<p class="ph">Xatolar yo\'q! Ajoyib natija.</p>';
            } else {
                h += '<div class="sec-title"><h2>Xato savollar (' + wrong.length + ')</h2></div><div class="review-list">';
                wrong.forEach(function (w) {
                    h += '<div class="review">' +
                        '<div class="rq-no">Mavzu: ' + esc(w.topic_name) + ' · Xato soni: ' + w.wrong_count + '</div>' +
                        (w.image_url ? '<div class="q-img"><img src="' + esc(w.image_url) + '" alt="Rasm" loading="lazy"></div>' : '') +
                        '<div class="rq">' + esc(w.question_text) + '</div>' +
                        '<div class="ans-line right"><b>To\'g\'ri javob:</b> ' + esc(w['option_' + String.fromCharCode(97 + w.correct_option)]) + '</div>' +
                        '</div>';
                });
                h += '</div>';
                h += '<button class="btn btn-primary btn-block" onclick="startWrongQuiz()">' + ic('refresh') + ' Xatolarni qayta yechish</button>';
            }
            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Xatolarni yuklashda xato</p>');
        }
    }

    // Progress
    async function renderProgress() {
        var app = document.getElementById('app');
        try {
            var res = await api('user.php?action=progress');
            var progress = res.data;

            var h = '<a class="back-link" href="#/dashboard">' + ic('back') + ' Bosh sahifa</a>' +
                '<div class="page-head"><div><h1>Mening Progressim</h1><div class="sub">Mavzular bo\'yicha tayyorlik darajasi</div></div></div>' +
                '<div class="cards">';
            progress.forEach(function (p) {
                var pct = p.question_count > 0 ? Math.round(p.best_score / p.question_count * 100) : 0;
                h += '<div class="card">' +
                    '<span class="card-ico">' + ic('target') + '</span>' +
                    '<h3>' + esc(p.topic_name) + '</h3>' +
                    '<p>Eng yaxshi: ' + p.best_score + ' / ' + p.question_count + ' (' + pct + '%)</p>' +
                    '<div class="pbar"><i style="width:' + pct + '%"></i></div>' +
                    '<div class="card-foot"><span>' + p.total_attempts + ' ta urinish</span><span>' + (p.last_attempt_at ? new Date(p.last_attempt_at).toLocaleDateString('uz-UZ') : '—') + '</span></div>' +
                    '</div>';
            });
            h += '</div>';
            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Progressni yuklashda xato</p>');
        }
    }

    // History
    async function renderHistory() {
        var app = document.getElementById('app');
        try {
            var res = await api('user.php?action=history');
            var history = res.data;

            var h = '<a class="back-link" href="#/dashboard">' + ic('back') + ' Bosh sahifa</a>' +
                '<div class="page-head"><div><h1>Test tarixi</h1><div class="sub">So\'nggi ' + history.length + ' ta urinish</div></div></div>';

            if (history.length === 0) {
                h += '<p class="ph">Hali test yechilmagan</p>';
            } else {
                h += '<div class="hist">';
                history.forEach(function (item) {
                    var cls = item.score_percentage >= 80 ? 'good' : (item.score_percentage >= 50 ? 'mid' : 'low');
                    var modeLabel = item.mode === 'exam' ? 'Imtihon' : (item.mode === 'wrong' ? 'Xatolar' : 'Mashq');
                    h += '<div class="hist-item">' +
                        '<div class="hist-score ' + cls + '">' + Math.round(item.score_percentage) + '%</div>' +
                        '<div class="hist-main">' +
                        '<h3>' + esc(item.topic_name || modeLabel) + '</h3>' +
                        '<p>' + modeLabel + ' · ' + item.correct_answers + '/' + item.total_questions + ' to\'g\'ri · ' + formatTime(item.time_spent) + ' · ' + new Date(item.started_at).toLocaleString('uz-UZ') + '</p>' +
                        '</div>' +
                        '</div>';
                });
                h += '</div>';
            }
            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Tarixni yuklashda xato</p>');
        }
    }

    // Teacher Dashboard
    async function renderTeacherDashboard() {
        var app = document.getElementById('app');
        // TODO: implement teacher dashboard API
        setHtml(app, '<p class="ph">Ustoz paneli - tez orada</p>');
    }

    // Teacher Students
    async function renderTeacherStudents() {
        var app = document.getElementById('app');
        // TODO: implement
        setHtml(app, '<p class="ph">Talabalar ro\'yxati - tez orada</p>');
    }

    // Admin Dashboard
    async function renderAdminDashboard() {
        var app = document.getElementById('app');
        try {
            var res = await api('admin.php?action=stats');
            var stats = res.data;

            var h = '<div class="page-head"><div><h1>Admin Dashboard</h1><div class="sub">Tizim statistikasi</div></div></div>' +
                '<div class="stats-grid">' +
                '<div class="stat-box"><b>' + (stats.total_users || 0) + '</b><span>foydalanuvchilar</span></div>' +
                '<div class="stat-box"><b>' + (stats.total_students || 0) + '</b><span>talabalar</span></div>' +
                '<div class="stat-box"><b>' + (stats.total_teachers || 0) + '</b><span>ustozlar</span></div>' +
                '<div class="stat-box"><b>' + (stats.total_questions || 0) + '</b><span>savollar</span></div>' +
                '<div class="stat-box"><b>' + (stats.total_topics || 0) + '</b><span>mavzular</span></div>' +
                '<div class="stat-box"><b>' + (stats.total_tests || 0) + '</b><span>testlar</span></div>' +
                '</div>';

            h += '<div class="panel"><div class="panel-head"><h2>Tezkor harakatlar</h2></div>' +
                '<div class="cards">' +
                '<a class="card" href="#/a-users"><span class="card-ico">' + ic('users') + '</span><h3>Foydalanuvchilar</h3><p>Qo\'shish, tahrirlash, o\'chirish</p></a>' +
                '<a class="card" href="#/a-topics"><span class="card-ico">' + ic('layers') + '</span><h3>Mavzular</h3><p>Boshqarish</p></a>' +
                '<a class="card" href="#/a-questions"><span class="card-ico">' + ic('clipboard') + '</span><h3>Savollar</h3><p>CRUD operatsiyalar</p></a>' +
                '<a class="card" href="#/a-settings"><span class="card-ico">' + ic('settings') + '</span><h3>Sozlamalar</h3><p>Imtihon sozlamalari</p></a>' +
                '</div></div>';

            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Statistikani yuklashda xato</p>');
        }
    }

    // Admin Users
    async function renderAdminUsers() {
        var app = document.getElementById('app');
        try {
            var res = await api('admin.php?action=users_list');
            var users = res.data;

            var h = '<a class="back-link" href="#/a-dashboard">' + ic('back') + ' Dashboard</a>' +
                '<div class="page-head"><div><h1>Foydalanuvchilar</h1><div class="sub">Barcha tizim foydalanuvchilari</div></div>' +
                '<button class="btn btn-primary" onclick="openUserModal()">' + ic('plus') + ' Yangi foydalanuvchi</button></div>' +
                '<div class="table-wrap"><table class="table"><thead><tr>' +
                '<th>Ism</th><th>Email</th><th>Rol</th><th>Guruh</th><th>Login</th><th>Holati</th><th>Yaratilgan</th><th></th></tr></thead><tbody>';

            users.forEach(function (u) {
                var roleLabel = { admin: 'Admin', teacher: 'Ustoz', student: 'Talaba' }[u.role] || u.role;
                var roleClass = { admin: 'bad', teacher: 'warn', student: 'ok' }[u.role] || '';
                h += '<tr>' +
                    '<td><b>' + esc(u.name) + '</b></td>' +
                    '<td>' + esc(u.email) + '</td>' +
                    '<td><span class="chip ' + roleClass + '">' + esc(roleLabel) + '</span></td>' +
                    '<td>' + esc(u.group_name || '—') + '</td>' +
                    '<td>' + esc(u.login || '—') + '</td>' +
                    '<td>' + (u.is_active ? '<span class="chip ok">Faol</span>' : '<span class="chip bad">Nofaol</span>') + '</td>' +
                    '<td>' + new Date(u.created_at).toLocaleDateString('uz-UZ') + '</td>' +
                    '<td class="right"><button class="btn btn-sm" onclick="editUser(' + u.id + ')">' + ic('edit') + '</button> <button class="btn btn-sm btn-danger" onclick="deleteUser(' + u.id + ')">' + ic('trash') + '</button></td>' +
                    '</tr>';
            });
            h += '</tbody></table></div>';
            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Foydalanuvchilarni yuklashda xato</p>');
        }
    }

    // Admin Topics
    async function renderAdminTopics() {
        var app = document.getElementById('app');
        try {
            var res = await api('admin.php?action=topics_list');
            var topics = res.data;

            var h = '<a class="back-link" href="#/a-dashboard">' + ic('back') + ' Dashboard</a>' +
                '<div class="page-head"><div><h1>Mavzular</h1><div class="sub">Test mavzularini boshqaring</div></div>' +
                '<button class="btn btn-primary" onclick="openTopicModal()">' + ic('plus') + ' Yangi mavzu</button></div>' +
                '<div class="table-wrap"><table class="table"><thead><tr>' +
                '<th>ID</th><th>Nomi</th><th>Savollar</th><th>Tartib</th><th>Holati</th><th>Yaratilgan</th><th></th></tr></thead><tbody>';

            topics.forEach(function (t) {
                h += '<tr>' +
                    '<td>' + t.id + '</td>' +
                    '<td><b>' + esc(t.name) + '</b></td>' +
                    '<td>' + (t.question_count || 0) + '</td>' +
                    '<td>' + (t.sort_order || 0) + '</td>' +
                    '<td>' + (t.is_active ? '<span class="chip ok">Faol</span>' : '<span class="chip bad">Nofaol</span>') + '</td>' +
                    '<td>' + new Date(t.created_at).toLocaleDateString('uz-UZ') + '</td>' +
                    '<td class="right"><button class="btn btn-sm" onclick="editTopic(' + t.id + ')">' + ic('edit') + '</button> <button class="btn btn-sm btn-danger" onclick="deleteTopic(' + t.id + ')">' + ic('trash') + '</button></td>' +
                    '</tr>';
            });
            h += '</tbody></table></div>';
            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Mavzularni yuklashda xato</p>');
        }
    }

    // Admin Questions
    async function renderAdminQuestions() {
        var app = document.getElementById('app');
        try {
            var [topicsRes, questionsRes] = await Promise.all([
                api('admin.php?action=topics_list'),
                api('admin.php?action=questions_list')
            ]);
            var topics = topicsRes.data;
            var questions = questionsRes.data;

            var h = '<a class="back-link" href="#/a-dashboard">' + ic('back') + ' Dashboard</a>' +
                '<div class="page-head"><div><h1>Savollar</h1><div class="sub">Barcha test savollari</div></div>' +
                '<button class="btn btn-primary" onclick="openQuestionModal()">' + ic('plus') + ' Yangi savol</button></div>' +
                '<div class="toolbar">' +
                '<div class="searchbox">' + ic('search') +
                '<input id="question-search" class="input" type="search" placeholder="Savol matni bo\'yicha qidirish..." autocomplete="off">' +
                '</div>' +
                '<select id="topic-filter" class="select"><option value="">Barcha mavzular</option>' +
                topics.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + '</option>'; }).join('') +
                '</select>' +
                '</div>' +
                '<div class="table-wrap"><table class="table"><thead><tr>' +
                '<th>ID</th><th>Mavzu</th><th>Savol</th><th>To\'g\'ri</th><th>Rasm</th><th>Faol</th><th></th></tr></thead><tbody id="questions-table-body">';

            questions.forEach(function (q) {
                var topicName = topics.find(t => t.id === q.topic_id)?.name || '—';
                h += '<tr>' +
                    '<td>' + q.id + '</td>' +
                    '<td>' + esc(topicName) + '</td>' +
                    '<td>' + esc(q.question_text.substring(0, 80)) + (q.question_text.length > 80 ? '...' : '') + '</td>' +
                    '<td>' + String.fromCharCode(65 + q.correct_option) + '</td>' +
                    '<td>' + (q.image_url ? '<span class="chip ok">Bor</span>' : '<span class="chip">Yo\'q</span>') + '</td>' +
                    '<td>' + (q.is_active ? '<span class="chip ok">Ha</span>' : '<span class="chip bad">Yo\'q</span>') + '</td>' +
                    '<td class="right"><button class="btn btn-sm" onclick="editQuestion(' + q.id + ')">' + ic('edit') + '</button> <button class="btn btn-sm btn-danger" onclick="deleteQuestion(' + q.id + ')">' + ic('trash') + '</button></td>' +
                    '</tr>';
            });
            h += '</tbody></table></div>';
            setHtml(app, h);
        } catch (e) {
            setHtml(app, '<p class="ph">Savollarni yuklashda xato</p>');
        }
    }

    // Admin Settings
    function renderAdminSettings() {
        var app = document.getElementById('app');
        var h = '<a class="back-link" href="#/a-dashboard">' + ic('back') + ' Dashboard</a>' +
            '<div class="page-head"><div><h1>Sozlamalar</h1><div class="sub">Imtihon va tizim sozlamalari</div></div></div>' +
            '<div class="panel"><div class="panel-head"><h2>Imtihon sozlamalari</h2></div>' +
            '<div class="form-row"><label style="flex:1"><b>Savollar soni</b><input type="number" id="exam-count" class="input" value="20" min="5" max="50"></label>' +
            '<label style="flex:1"><b>Vaqt (daqiqa)</b><input type="number" id="exam-time" class="input" value="25" min="5" max="120"></label></div>' +
            '<div class="form-row"><label style="flex:1"><b>Maksimal xato</b><input type="number" id="exam-mistakes" class="input" value="2" min="0" max="10"></label>' +
            '<label style="flex:1"><b>O\'tish foizi %</b><input type="number" id="exam-pass" class="input" value="90" min="50" max="100"></label></div>' +
            '<button class="btn btn-primary" onclick="saveExamSettings()">Saqlash</button></div>';
        setHtml(app, h);
    }

    // Quiz Logic
    window.startExam = function() {
        startQuiz('exam');
    };

    window.startWrongQuiz = function() {
        startQuiz('wrong');
    };

    async function startQuiz(mode, topicId) {
        try {
            var res = await api('quiz.php?action=start', {
                method: 'POST',
                body: { mode: mode, topic_id: topicId }
            });
            if (res.success) {
                quizSession = res.data;
                quizQuestions = res.data.questions;
                currentQuestionIndex = 0;
                location.hash = '#/quiz';
                renderQuiz();
            } else {
                toast(res.error || 'Xato', 'error');
            }
        } catch (e) {
            toast('Testni boshlashda xato: ' + e.message, 'error');
        }
    }

    async function renderQuiz() {
        if (!quizSession || !quizSession.questions) return;
        var app = document.getElementById('app');
        var qid = quizSession.questions[currentQuestionIndex];
        try {
            var qRes = await api('questions.php?action=get&id=' + qid);
            var q = qRes.data;

            var total = quizSession.questions.length;
            var answered = quizSession.questions.slice(0, currentQuestionIndex).length;

            var optsHtml = ['option_a','option_b','option_c','option_d'].map(function (opt, i) {
                return '<button type="button" class="opt-btn" data-opt="' + i + '">' +
                    '<span class="opt-num">' + (i+1) + '.</span><span class="opt-text">' + esc(q[opt]) + '</span></button>';
            }).join('');

            var h = '<div class="quiz-container">' +
                '<header class="quiz-topbar">' +
                '<a href="#/dashboard" class="back-link" data-action="exit-quiz">' + ic('back') + ' Chiqish</a>' +
                '<div class="quiz-topbar-actions">' +
                '<button type="button" class="btn btn-sm" data-action="fullscreen">' + ic('target') + ' To\'liq ekran</button>' +
                '</div>' +
                '</header>' +
                '<div class="quiz-body">' +
                '<aside class="quiz-sidebar quiz-sidebar-left" id="quiz-sidebar-left" aria-label="Savollar ro\'yxati">' +
                '<div class="sidebar-header"><strong>Savollar</strong><button type="button" class="sidebar-close" data-action="toggle-left-sidebar" aria-label="Yopish">' + ic('x') + '</button></div>' +
                '<div class="sidebar-stats">' +
                '<span>' + (currentQuestionIndex + 1) + ' / ' + total + '</span>' +
                '<span class="stat correct">' + answered + ' to\'g\'ri</span>' +
                '<span class="stat wrong">0 xato</span>' +
                '<span class="stat unanswered">' + (total - currentQuestionIndex - 1) + ' qoldi</span>' +
                '</div>' +
                '<div class="question-list" id="question-list"></div>' +
                '<button type="button" class="btn btn-primary btn-sm btn-full" data-action="goto-unanswered">' + ic('arrow') + ' Javoblanmaganga o\'tish</button>' +
                '<div class="sidebar-legend"><span><i class="g"></i> to\'g\'ri</span><span><i class="r"></i> xato</span><span><i style="background:rgba(255,255,255,.15)"></i> javoblanmagan</span></div>' +
                '</aside>' +
                '<main class="quiz-main" role="main">' +
                '<div class="quiz-header"><h1>' + esc(q.question_text) + '</h1>' +
                (q.image_url ? '<div class="quiz-img"><img src="' + esc(q.image_url) + '" alt="Savol rasmi" loading="lazy"></div>' : '') +
                '</div>' +
                '<div class="quiz-options">' + optsHtml + '</div>' +
                '<nav class="quiz-nav">' +
                '<button type="button" class="btn" data-action="prev" ' + (currentQuestionIndex === 0 ? 'disabled' : '') + '>' + ic('back') + ' Oldingi</button>' +
                '<button type="button" class="btn btn-secondary" data-action="toggle-left-sidebar">' + ic('list') + ' Savollar <span class="nav-counter">' + (currentQuestionIndex + 1) + '/' + total + '</span></button>' +
                '<button type="button" class="btn btn-primary" data-action="next">' + (currentQuestionIndex < total - 1 ? 'Keyingi ' + ic('arrow') : 'Yakunlash') + '</button>' +
                '</nav>' +
                '</main>' +
                '</div>' +
                '</div>';

            setHtml(app, h);

            // Setup quiz events
            setupQuizEvents();
            // Render question list
            renderQuestionList();
        } catch (e) {
            console.error(e);
            setHtml(app, '<p class="ph">Savolni yuklashda xato</p>');
        }
    }

    function setupQuizEvents() {
        var container = document.getElementById('app');

        // Option click
        container.querySelectorAll('.opt-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var opt = parseInt(this.dataset.opt);
                submitAnswer(opt);
            });
        });

        // Navigation
        container.querySelector('[data-action="prev"]').addEventListener('click', function () {
            if (currentQuestionIndex > 0) {
                currentQuestionIndex--;
                renderQuiz();
            }
        });

        container.querySelector('[data-action="next"]').addEventListener('click', function () {
            if (currentQuestionIndex < quizSession.questions.length - 1) {
                currentQuestionIndex++;
                renderQuiz();
            } else {
                finishQuiz();
            }
        });

        container.querySelector('[data-action="toggle-left-sidebar"]').addEventListener('click', function () {
            document.getElementById('quiz-sidebar-left').classList.toggle('open');
        });

        container.querySelector('[data-action="goto-unanswered"]').addEventListener('click', function () {
            var unanswered = quizSession.questions.findIndex(function (_, i) {
                return i > currentQuestionIndex; // simplified
            });
            if (unanswered >= 0) {
                currentQuestionIndex = unanswered;
                renderQuiz();
            }
            document.getElementById('quiz-sidebar-left').classList.remove('open');
        });

        container.querySelector('[data-action="fullscreen"]').addEventListener('click', function () {
            document.querySelector('.quiz-container').classList.toggle('fullscreen-mode');
        });

        // Question list click
        container.querySelectorAll('.qnum').forEach(function (btn) {
            btn.addEventListener('click', function () {
                currentQuestionIndex = parseInt(this.dataset.index);
                renderQuiz();
                document.getElementById('quiz-sidebar-left').classList.remove('open');
            });
        });
    }

    function renderQuestionList() {
        var list = document.getElementById('question-list');
        if (!list) return;
        var html = '';
        quizSession.questions.forEach(function (qid, i) {
            var cls = 'qnum';
            if (i === currentQuestionIndex) cls += ' current';
            // TODO: add answered/correct/wrong classes based on session_answers
            html += '<button type="button" class="' + cls + '" data-index="' + i + '" title="Savol ' + (i + 1) + '">' + (i + 1) + '</button>';
        });
        list.innerHTML = html;

        // Add click events
        list.querySelectorAll('.qnum').forEach(function (btn) {
            btn.addEventListener('click', function () {
                currentQuestionIndex = parseInt(this.dataset.index);
                renderQuiz();
                document.getElementById('quiz-sidebar-left').classList.remove('open');
            });
        });
    }

    async function submitAnswer(opt) {
        if (!quizSession) return;
        var qid = quizSession.questions[currentQuestionIndex];
        try {
            var res = await api('quiz.php?action=answer', {
                method: 'POST',
                body: { session_id: quizSession.session_id, question_id: qid, answer: opt, time_spent: 0 }
            });
            if (res.success) {
                // Update UI to show correct/wrong
                var btns = document.querySelectorAll('.opt-btn');
                btns.forEach(function (btn, i) {
                    btn.disabled = true;
                    if (i === opt) {
                        btn.classList.add(res.data.is_correct ? 'right' : 'wrong');
                    }
                    if (i === q.correct_option) { // need correct_option from question
                        btn.classList.add('right');
                    }
                });
                // Show feedback
                // TODO: show feedback toast
            } else {
                toast(res.error || 'Xato', 'error');
            }
        } catch (e) {
            toast('Javob yuborishda xato: ' + e.message, 'error');
        }
    }

    async function finishQuiz() {
        try {
            var res = await api('quiz.php?action=finish', {
                method: 'POST',
                body: { session_id: quizSession.session_id }
            });
            if (res.success) {
                quizSession = null;
                location.hash = '#/result/' + res.data.session_id;
            } else {
                toast(res.error || 'Xato', 'error');
            }
        } catch (e) {
            toast('Yakunlashda xato: ' + e.message, 'error');
        }
    }

    // Helper
    function formatTime(sec) {
        sec = Math.max(0, Math.round(sec));
        var m = Math.floor(sec / 60), s = sec % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }

    // Event listeners
    window.addEventListener('hashchange', route);
    window.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            var sidebar = document.getElementById('sidebar');
            if (sidebar && sidebar.classList.contains('open')) {
                sidebar.classList.remove('open');
            }
            var quizSidebar = document.getElementById('quiz-sidebar-left');
            if (quizSidebar && quizSidebar.classList.contains('open')) {
                quizSidebar.classList.remove('open');
            }
        }
        if (e.key === 'F11') {
            e.preventDefault();
            var container = document.querySelector('.quiz-container');
            if (container) container.classList.toggle('fullscreen-mode');
        }
    });

    // Expose for inline handlers
    window.api = api;
    window.toast = toast;
    window.T = T;
    window.esc = esc;
    window.ic = ic;
    window.formatTime = formatTime;

})();