/* Screen = the game engine. It keeps the full game, scores answers,
   and publishes the public state (retained) for host and students. */
(function () {
  'use strict';
  var QS = window.QUIZ_QUESTIONS, N = QS.length;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'bio61.screen.game.' + Q.ROOM;
  var SCR = Q.rid(8);              // this screen instance
  var CIRC = 2 * Math.PI * 52;
  var G = null, relay = null, pubTimer = null, standby = false, lastRenderKey = '';

  function now() { return Date.now(); }
  function newGame(dur) {
    return { sid: Q.rid(8), created: now(), v: 0, ph: 'lobby', qi: -1, dur: dur || 20,
             introAt: 0, qAt: 0, endsAt: 0, lastAnsAt: 0,
             players: {}, kicked: {}, ans: {}, scores: {}, last: {}, prev: {}, cnt: [] };
  }
  function load() {
    var g = Q.store.get(KEY, null);
    if (g && g.sid && g.players && now() - g.created < 8 * 3600e3) return g;
    return null;
  }
  function pids() { return Object.keys(G.players); }

  /* ---------- ranking & state ---------- */
  function ranking() {
    var ids = pids();
    ids.sort(function (a, b) { return (G.scores[b] || 0) - (G.scores[a] || 0) || G.players[a].at - G.players[b].at; });
    var ranks = {};
    ids.forEach(function (id, i) {
      ranks[id] = (i > 0 && (G.scores[id] || 0) === (G.scores[ids[i - 1]] || 0)) ? ranks[ids[i - 1]] : i + 1;
    });
    return { ids: ids, ranks: ranks };
  }

  function buildState() {
    G.v++;
    var s = { t: 'state', sid: G.sid, created: G.created, v: G.v, ts: now(), scr: SCR,
              ph: G.ph, qi: G.qi, n: N, dur: G.dur, key: G.ph + ':' + G.qi, pl: {}, kk: Object.keys(G.kicked) };
    pids().forEach(function (id) { s.pl[id] = G.players[id].n; });
    if (G.ph === 'intro') s.introLeft = Math.max(0, G.introAt + Q.INTRO_MS - now());
    if (G.ph === 'q') {
      s.opts = QS[G.qi].a.length;
      s.left = Math.max(0, G.endsAt - now());
      s.endsAt = G.endsAt;
      s.ans = Object.keys(G.ans[G.qi] || {});
    }
    if (G.ph === 'rev' || G.ph === 'board' || G.ph === 'final') {
      var r = ranking();
      s.res = {};
      r.ids.forEach(function (id) {
        var l = G.last[id] || [-1, 0];
        s.res[id] = [l[0], l[1], G.scores[id] || 0, r.ranks[id]];
      });
      s.top = r.ids.slice(0, 5).map(function (id) { return [id, G.scores[id] || 0, (G.last[id] || [0, 0])[1]]; });
      s.np = r.ids.length;
      if (G.ph !== 'final' && G.qi >= 0) { s.ok = QS[G.qi].ok; s.cnt = G.cnt; }
    }
    return s;
  }

  function publish() {
    clearTimeout(pubTimer); pubTimer = null;
    if (standby || !relay) return;
    var s = buildState();
    Q.store.set(KEY, G);
    relay.publish('state', s, true);
  }
  function schedule() { if (!pubTimer) pubTimer = setTimeout(publish, 150); }

  /* ---------- game flow ---------- */
  function startIntro(qi) {
    G.qi = qi; G.ph = 'intro'; G.introAt = now(); G.ans[qi] = {}; G.last = {};
    render(); publish();
  }
  function openQ() {
    G.ph = 'q'; G.qAt = now(); G.endsAt = G.qAt + G.dur * 1000; G.lastAnsAt = 0;
    render(); publish();
  }
  function closeQ() {
    if (G.ph !== 'q') return;
    var q = QS[G.qi], A = G.ans[G.qi] || {};
    var cnt = q.a.map(function () { return 0; });
    var before = ranking().ranks;
    G.prev = before;
    G.last = {};
    pids().forEach(function (id) {
      var a = A[id];
      if (!a) { G.last[id] = [-1, 0]; return; }
      cnt[a.c]++;
      if (a.c === q.ok) {
        var g = Q.points(a.ms, G.dur);
        G.scores[id] = (G.scores[id] || 0) + g;
        G.last[id] = [1, g];
      } else G.last[id] = [0, 0];
    });
    G.cnt = cnt; G.ph = 'rev';
    render(); publish();
  }
  function showBoard() { if (G.ph !== 'rev') return; G.ph = 'board'; render(); publish(); }
  function nextQ() {
    if (G.ph !== 'rev' && G.ph !== 'board') return;
    if (G.qi < N - 1) startIntro(G.qi + 1); else finish();
  }
  function finish() {
    if (G.ph === 'lobby' || G.ph === 'final') return;
    if (G.ph === 'q') closeQ();
    G.ph = 'final'; render(); publish();
  }
  function reset() { var d = G.dur; G = newGame(d); render(); publish(); }
  function start() { if (G.ph === 'lobby' && pids().length) startIntro(0); }
  function primary() {
    if (standby) return;
    if (G.ph === 'lobby') start();
    else if (G.ph === 'q') closeQ();
    else if (G.ph === 'rev') showBoard();
    else if (G.ph === 'board') nextQ();
  }

  /* ---------- incoming ---------- */
  function uniqueName(name, pid) {
    var taken = {};
    pids().forEach(function (id) { if (id !== pid) taken[G.players[id].n.toLowerCase()] = 1; });
    if (!taken[name.toLowerCase()]) return name;
    for (var i = 2; ; i++) { var n2 = name + ' ' + i; if (!taken[n2.toLowerCase()]) return n2; }
  }
  function onJoin(j) {
    var pid = String(j.pid || '');
    if (!/^[a-z0-9]{6,16}$/.test(pid) || G.kicked[pid]) return;
    var name = Q.cleanName(j.name);
    if (!name) return;
    var p = G.players[pid];
    if (p) {
      if (G.ph === 'lobby' && p.n !== name) p.n = uniqueName(name, pid);
      render(); schedule(); return;
    }
    if (pids().length >= 250) return;
    G.players[pid] = { n: uniqueName(name, pid), at: now() };
    G.scores[pid] = G.scores[pid] || 0;
    render(); schedule();
  }
  function onAns(a) {
    if (a.sid !== G.sid || G.ph !== 'q' || a.q !== G.qi || !G.players[a.pid]) return;
    var A = G.ans[G.qi] || (G.ans[G.qi] = {});
    if (A[a.pid]) { schedule(); return; }
    var c = a.c | 0;
    if (c < 0 || c >= QS[G.qi].a.length) return;
    var ms = +a.ms;
    if (!isFinite(ms)) ms = G.dur * 1000;
    A[a.pid] = { c: c, ms: Math.min(Math.max(ms, 0), G.dur * 1000) };
    G.lastAnsAt = now();
    renderCount(); schedule();
  }
  function onCmd(c) {
    if (c.sid !== G.sid) return;
    var key = G.ph + ':' + G.qi;
    switch (c.cmd) {
      case 'start': if (c.ref === key) start(); break;
      case 'close': if (c.ref === key) closeQ(); break;
      case 'board': if (c.ref === key) showBoard(); break;
      case 'next': if (c.ref === key) nextQ(); break;
      case 'end': if (c.ref === G.sid) finish(); break;
      case 'reset': if (c.ref === G.sid) reset(); break;
      case 'kick':
        if (G.players[c.arg]) {
          delete G.players[c.arg]; delete G.scores[c.arg];
          G.kicked[c.arg] = 1; render(); publish();
        }
        break;
      case 'dur':
        if (G.ph === 'lobby' && [10, 15, 20, 30, 45, 60].indexOf(+c.arg) >= 0) { G.dur = +c.arg; publish(); }
        break;
    }
  }
  function onOtherScreen(s, retained) {
    if (retained || s.scr === SCR || standby) return;
    if (s.created > G.created) { standby = true; render(); }
  }

  /* ---------- rendering ---------- */
  function counterText() {
    if (G.ph === 'intro' || G.ph === 'q' || G.ph === 'rev' || G.ph === 'board') return 'السؤال ' + (G.qi + 1) + ' من ' + N;
    if (G.ph === 'final') return 'انتهى الكويز';
    return '';
  }
  function render() {
    document.body.setAttribute('data-ph', standby ? 'standby' : G.ph);
    $('counter').textContent = standby ? '' : counterText();
    $('pcount').textContent = 'المشاركون: ' + pids().length;
    if (standby) return;
    var rk = G.ph + ':' + G.qi;
    if (G.ph === 'lobby') renderLobby();
    else if (G.ph === 'intro') { if (rk !== lastRenderKey) renderIntro(); }
    else if (G.ph === 'q') { if (rk !== lastRenderKey) renderQ(); renderCount(); renderTimer(); }
    else if (G.ph === 'rev') renderReveal();
    else if (G.ph === 'board') renderBoard();
    else if (G.ph === 'final') renderFinal();
    lastRenderKey = rk;
  }
  function renderLobby() {
    var ids = pids().sort(function (a, b) { return G.players[a].at - G.players[b].at; });
    var list = $('lobbyList');
    var have = {};
    Array.prototype.forEach.call(list.children, function (li) { have[li.dataset.id] = li; });
    ids.forEach(function (id) {
      var li = have[id];
      if (!li) { li = document.createElement('li'); li.dataset.id = id; list.appendChild(li); }
      li.textContent = G.players[id].n;
      delete have[id];
    });
    Object.keys(have).forEach(function (id) { have[id].remove(); });
    list.classList.toggle('dense', ids.length > 24);
    $('lobbyCount').textContent = ids.length;
    $('lobbyEmpty').hidden = ids.length > 0;
  }
  function renderIntro() {
    $('introNum').textContent = 'السؤال ' + (G.qi + 1) + ' من ' + N;
    $('introText').textContent = QS[G.qi].q;
    var bar = $('introBar');
    var left = Math.max(300, G.introAt + Q.INTRO_MS - now());
    bar.classList.remove('run'); void bar.offsetWidth;
    bar.style.setProperty('--d', left + 'ms');
    bar.classList.add('run');
  }
  var CHECK = '<svg class="ok" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function tilesHtml(q, reveal) {
    return q.a.map(function (t, i) {
      var cls = 'tile a' + i + (reveal ? (i === q.ok ? ' right' : ' wrong') : '');
      return '<div class="' + cls + '"><span class="let">' + Q.LETTERS[i] + '</span><span class="txt">' + Q.esc(t) + '</span>' + CHECK + '</div>';
    }).join('');
  }
  function renderQ() {
    var q = QS[G.qi];
    $('qNum').textContent = G.qi + 1;
    $('qText').textContent = q.q;
    $('qBig').textContent = q.q;
    var tiles = $('tiles');
    tiles.className = 'tiles' + (q.a.length === 2 ? ' two' : '');
    tiles.innerHTML = tilesHtml(q, false);
    $('chart').innerHTML = '';
  }
  function renderCount() {
    if (G.ph !== 'q') return;
    $('ansCount').textContent = Object.keys(G.ans[G.qi] || {}).length;
    $('ansOf').textContent = 'إجابة من ' + pids().length;
  }
  function renderTimer() {
    if (G.ph !== 'q') return;
    var leftMs = Math.max(0, G.endsAt - now());
    var sec = Math.ceil(leftMs / 1000);
    $('timerNum').textContent = sec;
    var fg = $('timerFg');
    fg.style.strokeDasharray = CIRC;
    fg.style.strokeDashoffset = CIRC * (1 - leftMs / (G.dur * 1000));
    $('timer').classList.toggle('low', sec <= 5);
  }
  function renderReveal() {
    var q = QS[G.qi];
    $('qNum').textContent = G.qi + 1;
    $('qText').textContent = q.q;
    var tiles = $('tiles');
    tiles.className = 'tiles' + (q.a.length === 2 ? ' two' : '');
    tiles.innerHTML = tilesHtml(q, true);
    var max = Math.max.apply(null, G.cnt.concat([1]));
    $('chart').innerHTML = G.cnt.map(function (n, i) {
      return '<div class="col a' + i + (i === q.ok ? '' : ' wrong') + '"><b>' + n + '</b><i style="height:0"></i><span class="lt">' + Q.LETTERS[i] + '</span></div>';
    }).join('');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        Array.prototype.forEach.call($('chart').querySelectorAll('.col i'), function (el, i) {
          el.style.height = (G.cnt[i] / max * 70) + '%';
        });
      });
    });
  }
  function renderBoard() {
    var r = ranking();
    $('boardTitle').textContent = 'أفضل 5 بعد السؤال ' + (G.qi + 1);
    $('boardSub').textContent = G.qi === N - 1 ? 'كان هذا السؤال الأخير' : 'باقي ' + (N - G.qi - 1) + ' سؤالًا';
    var top = r.ids.slice(0, 5);
    $('board').innerHTML = top.length ? top.map(function (id, i) {
      var g = (G.last[id] || [0, 0])[1];
      return '<li style="animation-delay:' + (i * 80) + 'ms"><span class="rk">' + r.ranks[id] + '</span><span class="nm">' + Q.esc(G.players[id].n) + '</span>' +
        (g ? '<span class="gn">+' + Q.fmt(g) + '</span>' : '') + '<span class="sc">' + Q.fmt(G.scores[id]) + '</span></li>';
    }).join('') : '<li class="none">لا يوجد مشاركون</li>';
  }
  function renderFinal() {
    var r = ranking();
    var ids = r.ids;
    var order = [1, 0, 2]; // RTL: 2nd on the right, 1st in the middle, 3rd on the left
    $('podium').innerHTML = order.map(function (k) {
      var id = ids[k];
      if (!id) return '<div class="pod p' + (k + 1) + ' empty"><div class="nm">—</div><div class="sc">&nbsp;</div><div class="blk">' + (k + 1) + '</div></div>';
      return '<div class="pod p' + (k + 1) + '"><div class="nm">' + Q.esc(G.players[id].n) + '</div><div class="sc">' + Q.fmt(G.scores[id]) + ' نقطة</div><div class="blk">' + r.ranks[id] + '</div></div>';
    }).join('');
    var rest = ids.slice(3, 5);
    $('finalRest').hidden = !rest.length;
    $('finalRest').innerHTML = rest.map(function (id) {
      return '<span>' + r.ranks[id] + '. ' + Q.esc(G.players[id].n) + ' — ' + Q.fmt(G.scores[id]) + '</span>';
    }).join('');
  }

  /* ---------- boot ---------- */
  function tick() {
    if (standby || !G) return;
    var t = now();
    if (G.ph === 'intro' && t >= G.introAt + Q.INTRO_MS) openQ();
    else if (G.ph === 'q') {
      var na = Object.keys(G.ans[G.qi] || {}).length, np = pids().length;
      if (t >= G.endsAt + Q.GRACE_MS) closeQ();
      else if (np > 0 && na >= np && t >= G.lastAnsAt + 600) closeQ();
      else renderTimer();
    }
  }

  function init() {
    G = load() || newGame(20);
    var url = Q.quizUrl();
    try {
      var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } catch (e) { $('qr').textContent = url; }
    $('joinUrl').textContent = url.replace(/^https?:\/\//, '').replace(/\/$/, '');

    var downSince = now();
    relay = new Q.Relay({
      subs: ['join', 'ans', 'cmd', 'state'],
      onConnect: function () { publish(); },
      onStatus: function (n, total) {
        Q.statusChip($('net'), n, total);
        downSince = n ? 0 : (downSince || now());
      },
      onMessage: function (topic, obj, retained) {
        if (!G) return;
        if (topic === 'join' && obj.t === 'join') onJoin(obj);
        else if (topic === 'ans' && obj.t === 'ans') onAns(obj);
        else if (topic === 'cmd' && obj.t === 'cmd') onCmd(obj);
        else if (topic === 'state' && obj.t === 'state') onOtherScreen(obj, retained);
      }
    });
    setInterval(function () { $('netBanner').hidden = !(downSince && now() - downSince > 5000); }, 1000);

    // a reload during a question restarts that question
    if (G.ph === 'intro' || G.ph === 'q') startIntro(G.qi); else { render(); publish(); }
    setInterval(tick, 200);
    setInterval(function () { if (!standby) publish(); }, 3000);

    document.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA|BUTTON/.test(e.target.tagName) && e.key !== ' ') return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); primary(); }
      else if ((e.key === 'n' || e.key === 'N') && G.ph === 'rev') nextQ();
    });
    $('takeover').addEventListener('click', function () { standby = false; G = newGame(G.dur); render(); publish(); });
    Q.keepAwake();
  }

  Q.gate('الشاشة', init);
})();
