/* Shared quiz core: relay (MQTT over secure WebSocket, several public
   brokers at once for redundancy), password gate, helpers. */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);

  // Public brokers. Every message goes to all of them; receivers drop duplicates.
  var DEFAULT_BROKERS = [
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt',
    'wss://test.mosquitto.org:8081/mqtt'
  ];
  // ?relay=ws://host:port (comma separated) is only for local testing.
  var BROKERS = params.get('relay') ? params.get('relay').split(',') : DEFAULT_BROKERS;
  var ROOM = /^[a-z0-9-]{1,32}$/i.test(params.get('room') || '') ? params.get('room') : 'main';
  var BASE = 'bio61-plantcells-quiz-k7q2/' + ROOM + '/';
  var PASSWORD = '1111';

  function rid(n) {
    var abc = 'abcdefghijkmnpqrstuvwxyz23456789', s = '';
    var buf = new Uint8Array(n || 8);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    for (var i = 0; i < buf.length; i++) s += abc[buf[i] % abc.length];
    return s;
  }

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------------- Relay ---------------- */
  function Relay(opts) {
    var self = this;
    var lib = window.mqtt && (window.mqtt.connect ? window.mqtt : window.mqtt.default);
    this.subs = opts.subs || [];
    this.onMessage = opts.onMessage || function () {};
    this.onStatus = opts.onStatus || function () {};
    this.seen = new Map();
    this.clients = [];
    this.up = BROKERS.map(function () { return false; });
    if (!lib) { setTimeout(function () { self.onStatus(0, BROKERS.length); }, 0); return; }

    BROKERS.forEach(function (url, i) {
      var c = lib.connect(url, {
        clientId: 'b61_' + rid(10),
        clean: true,
        keepalive: 20,
        reconnectPeriod: 2500,
        connectTimeout: 12000,
        protocolVersion: 4,
        resubscribe: true
      });
      c.on('connect', function () {
        self.up[i] = true;
        if (self.subs.length) c.subscribe(self.subs.map(function (s) { return BASE + s; }), { qos: 1 });
        self._status();
        if (opts.onConnect) opts.onConnect(i);
      });
      ['close', 'offline', 'error'].forEach(function (ev) {
        c.on(ev, function () { if (self.up[i] && !c.connected) { self.up[i] = false; self._status(); } });
      });
      c.on('message', function (topic, payload, packet) {
        var obj;
        try { obj = JSON.parse(new TextDecoder().decode(payload)); } catch (e) { return; }
        if (!obj || typeof obj !== 'object') return;
        if (obj.m) {
          if (self.seen.has(obj.m)) return;
          self.seen.set(obj.m, 1);
          if (self.seen.size > 3000) { var it = self.seen.keys(); for (var k = 0; k < 1000; k++) self.seen.delete(it.next().value); }
        }
        self.onMessage(topic.slice(BASE.length), obj, !!(packet && packet.retain));
      });
      self.clients.push(c);
    });

    // phones drop sockets while asleep; nudge reconnect when the page is visible again
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      self.clients.forEach(function (c) { if (!c.connected && !c.reconnecting) { try { c.reconnect(); } catch (e) {} } });
    });
  }
  Relay.prototype._status = function () {
    var n = this.up.filter(Boolean).length;
    this.onStatus(n, this.up.length);
  };
  Relay.prototype.connected = function () { return this.up.filter(Boolean).length; };
  Relay.prototype.publish = function (sub, obj, retain) {
    obj.m = obj.m || rid(12);
    var data = JSON.stringify(obj);
    this.clients.forEach(function (c) { c.publish(BASE + sub, data, { qos: 1, retain: !!retain }); });
    return obj.m;
  };

  /* ---------------- Password gate ---------------- */
  function gate(title, onOk) {
    var KEY = 'bio61.auth';
    var ok = false;
    try { ok = sessionStorage.getItem(KEY) === PASSWORD; } catch (e) {}
    if (ok) { onOk(); return; }
    var el = document.createElement('div');
    el.className = 'gate';
    el.innerHTML =
      '<form class="gate-card" autocomplete="off">' +
        '<h2>' + esc(title) + '</h2>' +
        '<p>هذا القسم محمي. أدخل الرمز للمتابعة.</p>' +
        '<input class="input" type="password" inputmode="numeric" maxlength="8" aria-label="الرمز" required>' +
        '<div class="err" role="alert"></div>' +
        '<div class="row"><a class="btn" href="./">رجوع</a><button class="btn btn-primary" type="submit">دخول</button></div>' +
      '</form>';
    document.body.appendChild(el);
    var form = el.querySelector('form'), input = el.querySelector('input'), err = el.querySelector('.err');
    setTimeout(function () { input.focus(); }, 50);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (input.value.trim() === PASSWORD) {
        try { sessionStorage.setItem(KEY, PASSWORD); } catch (e2) {}
        el.remove();
        onOk();
      } else {
        err.textContent = 'الرمز غير صحيح.';
        input.value = '';
        form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
        input.focus();
      }
    });
  }

  /* ---------------- Helpers ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function points(ms, dur) {
    var t = Math.min(Math.max((ms || 0) / 1000, 0), dur);
    return Math.round(1000 * (1 - (t / dur) / 2));
  }
  function cleanName(s) {
    s = String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
    return Array.from(s).slice(0, 20).join('');
  }
  function quizUrl() {
    var u = new URL('./', location.href);
    if (ROOM !== 'main') u.searchParams.set('room', ROOM);
    if (params.get('relay')) u.searchParams.set('relay', params.get('relay'));
    return u.href;
  }
  function keepAwake() {
    var lock = null;
    function req() {
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(function (l) { lock = l; }).catch(function () {});
    }
    req();
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') req(); });
  }
  function statusChip(el, n, total) {
    if (!el) return;
    el.classList.remove('is-on', 'is-off', 'is-wait');
    if (n > 0) { el.classList.add('is-on'); el.textContent = 'متصل'; el.title = 'متصل بـ ' + n + ' من ' + total + ' خوادم'; }
    else { el.classList.add('is-wait'); el.textContent = 'جارٍ الاتصال…'; el.title = ''; }
  }
  // version check for incoming state: newer game wins, then newer version
  function isNewer(s, cur) {
    if (!s || s.t !== 'state') return false;
    if (!cur) return true;
    if (s.created !== cur.created) return s.created > cur.created;
    return s.v > cur.v;
  }

  window.Q = {
    Relay: Relay, gate: gate, rid: rid, store: store, esc: esc, fmt: fmt, points: points,
    cleanName: cleanName, quizUrl: quizUrl, keepAwake: keepAwake, statusChip: statusChip, isNewer: isNewer,
    LETTERS: ['أ', 'ب', 'ج', 'د'], INTRO_MS: 4000, GRACE_MS: 900, BROKERS: BROKERS, ROOM: ROOM
  };
})();
