/* ============================================================
   AvtoZiyo Onlayn — Supabase PostgREST RPC mijozi
   Tashqi kutubxonalarsiz (faqat fetch).
   ============================================================ */
(function () {
  'use strict';

  var cfg = window.AVTOZIYO_ONLINE || {};
  var URL = String(cfg.url || '').replace(/\/+$/, '');
  var KEY = String(cfg.key || '');
  var enabled = !!(cfg.enabled !== false && URL && KEY);
  var DEFAULT_TIMEOUT = 25000;

  function makeErr(code, message, extra) {
    var e = new Error(message || code);
    e.code = code;
    if (extra) { for (var k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) e[k] = extra[k]; } }
    return e;
  }

  function call(fn, args, opts) {
    opts = opts || {};
    if (!enabled) return Promise.reject(makeErr('DISABLED', 'Onlayn rejim sozlanmagan'));
    var ctrl = null, timer = null;
    var init = {
      method: 'POST',
      headers: {
        'apikey': KEY,
        'Authorization': 'Bearer ' + KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args || {})
    };
    if (typeof AbortController !== 'undefined' && !opts.keepalive) {
      ctrl = new AbortController();
      init.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, opts.timeout || DEFAULT_TIMEOUT);
    }
    if (opts.keepalive) init.keepalive = true;

    var p;
    try {
      p = fetch(URL + '/rest/v1/rpc/' + encodeURIComponent(fn), init);
    } catch (e) {
      return Promise.reject(makeErr('NETWORK', 'Server bilan aloqa yo\u2018q'));
    }
    return p.then(function (res) {
      if (timer) clearTimeout(timer);
      return res.text().then(function (txt) {
        var data = null;
        if (txt) { try { data = JSON.parse(txt); } catch (e) { data = null; } }
        if (!res.ok) {
          var msg = (data && (data.message || data.msg || data.hint || data.error_description || data.error)) || ('HTTP ' + res.status);
          throw makeErr('HTTP', msg, { status: res.status, data: data });
        }
        return data;
      });
    }, function (err) {
      if (timer) clearTimeout(timer);
      if (err && err.code) throw err;
      throw makeErr('NETWORK', 'Server bilan aloqa yo\u2018q');
    });
  }

  // Sahifa yopilayotganda kichik so'rovni yuborishga urinish (keepalive)
  function callKeepalive(fn, args) {
    if (!enabled) return false;
    try {
      fetch(URL + '/rest/v1/rpc/' + encodeURIComponent(fn), {
        method: 'POST',
        headers: {
          'apikey': KEY,
          'Authorization': 'Bearer ' + KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(args || {}),
        keepalive: true
      }).catch(function () {});
      return true;
    } catch (e) { return false; }
  }

  window.AvtoZiyoOnline = {
    enabled: enabled,
    url: URL,
    call: call,
    callKeepalive: callKeepalive
  };
})();
