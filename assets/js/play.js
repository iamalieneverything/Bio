/* Student phone: join with a name, answer with colours, see result and rank. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var ME_KEY = 'bio61.me.' + Q.ROOM;
  var ME = Q.store.get(ME_KEY, null);
  if (!ME || !/^[a-z0-9]{6,16}$/.test(ME.pid || '')) ME = { pid: Q.rid(10), name: '', joinedSid: '' };
  function saveMe() { Q.store.set(ME_KEY, ME); }
  saveMe();

  var S = null, relay = null, liveAt = 0;
  var joining = false, lastJoinSent = 0;
  var answers = {};          // "sid:qi" -> { c, ms, at }
  var shownAt = {};          // "sid:qi" -> performance.now() when buttons appeared
  var view = '', renderedBtnsFor = '', lastResultFor = '';
  var RANKS = ['الأول', 'الثاني', 'الثالث'];

  function live() { return Date.now() - liveAt < 10000; }
  function inGame() { return !!(S && S.pl && S.pl[ME.pid]); }
  function qkey() { return S ? S.sid + ':' + S.qi : ''; }

  function show(id) {
    if (view === id) return;
    view = id;
    Array.prototype.forEach.call(document.querySelectorAll('.pv'), function (el) { el.classList.toggle('on', el.id === 'pv-' + id); });
  }

  function sendJoin() {
    lastJoinSent = Date.now();
    relay.publish('join', { t: 'join', pid: ME.pid, name: ME.name, sid: S ? S.sid : '' });
  }
  function sendAnswer() {
    var a = answers[qkey()];
    if (!a || !S) return;
    a.at = Date.now();
    relay.publish('ans', { t: 'ans', sid: S.sid, pid: ME.pid, q: S.qi, c: a.c, ms: Math.round(a.ms) });
  }

  function topbar() {
    $('who').textContent = inGame() ? S.pl[ME.pid] : 'كويز الأحياء';
    var showQ = S && inGame() && ['intro', 'q', 'rev', 'board'].indexOf(S.ph) >= 0;
    $('qn').textContent = showQ ? 'السؤال ' + (S.qi + 1) + ' / ' + S.n : '';
    var r = S && S.res && S.res[ME.pid];
    $('sc').hidden = !r;
    if (r) $('sc').textContent = Q.fmt(r[2]);
  }

  function aheadText(r) {
    if (!S.res) return '';
    if (r[3] === 1) return 'أنت في الصدارة!';
    var best = null;
    Object.keys(S.res).forEach(function (id) {
      var o = S.res[id];
      if (o[2] > r[2] && (!best || o[2] < best[1])) best = [id, o[2]];
    });
    if (!best) return '';
    return 'خلف «' + Q.esc(S.pl[best[0]] || '') + '» بـ ' + Q.fmt(best[1] - r[2]) + ' نقطة';
  }

  var ICON_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var ICON_BAD = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_NONE = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';

  function renderResult() {
    var r = S.res && S.res[ME.pid];
    if (!r) { show('wait'); return; }
    var key = qkey() + ':' + S.ph;
    var st = r[0], box = $('resbox');
    box.className = 'resbox ' + (st === 1 ? 'ok' : st === 0 ? 'bad' : 'none');
    var okLetter = typeof S.ok === 'number' ? Q.LETTERS[S.ok] : '';
    box.innerHTML = st === 1
      ? '<div class="mark">' + ICON_OK + '</div><div class="big">إجابة صحيحة</div><div class="gain">+' + Q.fmt(r[1]) + '</div>'
      : st === 0
        ? '<div class="mark">' + ICON_BAD + '</div><div class="big">إجابة خاطئة</div>' + (okLetter ? '<div>الإجابة الصحيحة: ' + okLetter + '</div>' : '')
        : '<div class="mark">' + ICON_NONE + '</div><div class="big">لم تُجب في الوقت</div>' + (okLetter ? '<div>الإجابة الصحيحة: ' + okLetter + '</div>' : '');
    $('resinfo').innerHTML = '<div class="rank">المركز ' + r[3] + ' من ' + S.np + '</div>' +
      '<div class="ahead">' + aheadText(r) + '</div>' +
      '<div class="hmuted">مجموع نقاطك: ' + Q.fmt(r[2]) + '</div>';
    if (lastResultFor !== qkey()) {
      lastResultFor = qkey();
      try { if (navigator.vibrate) navigator.vibrate(st === 1 ? 80 : [50, 60, 50]); } catch (e) {}
    }
    show('result');
  }

  function renderFinal() {
    var r = S.res && S.res[ME.pid];
    if (!r) { show('wait'); return; }
    $('finalBox').innerHTML = '<h2>انتهى الكويز</h2>' +
      (r[3] <= 3 ? '<span class="medal">المركز ' + RANKS[r[3] - 1] + '</span>' : '') +
      '<p>مركزك النهائي</p><div class="finalnum">' + r[3] + '</div><p>من ' + S.np + ' مشاركًا</p>' +
      '<div class="nameplate">' + Q.fmt(r[2]) + ' نقطة</div><p>شكرًا لمشاركتك.</p>';
    show('final');
  }

  function renderAnswer() {
    var key = qkey();
    if (answers[key]) {
      var a = answers[key];
      var ch = $('chosen');
      ch.className = 'chosen a' + a.c;
      ch.style.background = '';
      ch.textContent = Q.LETTERS[a.c];
      var got = (S.ans || []).indexOf(ME.pid) >= 0;
      $('sentTitle').textContent = got ? 'تم تسجيل إجابتك' : 'جارٍ إرسال إجابتك…';
      $('sentText').textContent = 'انتظر النتيجة على الشاشة.';
      show('sent');
      return;
    }
    if (shownAt[key] && performance.now() - shownAt[key] > S.dur * 1000 + 400) {
      var c2 = $('chosen');
      c2.className = 'chosen'; c2.style.background = '#5C6662'; c2.textContent = '!';
      $('sentTitle').textContent = 'انتهى الوقت';
      $('sentText').textContent = 'انتظر النتيجة على الشاشة.';
      show('sent');
      return;
    }
    if (renderedBtnsFor !== key) {
      renderedBtnsFor = key;
      var n = S.opts || 4, g = $('btns');
      g.className = 'pgrid4' + (n === 2 ? ' two' : '');
      var h = '';
      for (var i = 0; i < n; i++) h += '<button class="pbtn a' + i + '" data-c="' + i + '" aria-label="الخيار ' + Q.LETTERS[i] + '">' + Q.LETTERS[i] + '</button>';
      g.innerHTML = h;
      $('chosen').style.background = '';
    }
    if (!shownAt[key]) shownAt[key] = performance.now();
    show('answer');
  }

  function render() {
    topbar();
    // banner
    var b = $('banner');
    if (relay && relay.connected() === 0) { b.hidden = false; b.textContent = 'جارٍ الاتصال بالإنترنت…'; }
    else if (S && !live() && inGame()) { b.hidden = false; b.textContent = 'لا يوجد اتصال بالشاشة حاليًا…'; }
    else b.hidden = true;

    if (S && S.kk && S.kk.indexOf(ME.pid) >= 0) { show('kicked'); return; }

    if (!inGame()) {
      if (joining) {
        $('waitTitle').textContent = 'جارٍ الانضمام…';
        $('waitName').textContent = ME.name;
        $('waitText').textContent = live() ? 'لحظات…' : 'بانتظار الشاشة. تأكد أن المضيف فتح صفحة الشاشة.';
        show('wait');
        return;
      }
      // after "new game", rejoin automatically with the same name
      if (S && live() && S.ph === 'lobby' && ME.name && ME.joinedSid && ME.joinedSid !== S.sid) {
        joining = true; sendJoin(); render(); return;
      }
      if (view !== 'join') {
        $('nameIn').value = ME.name || '';
        show('join');
      }
      return;
    }

    joining = false;
    if (ME.joinedSid !== S.sid) { ME.joinedSid = S.sid; saveMe(); }

    switch (S.ph) {
      case 'lobby':
        $('waitTitle').textContent = 'أنت في الكويز';
        $('waitName').textContent = S.pl[ME.pid];
        $('waitText').textContent = 'انظر إلى الشاشة، سيبدأ الكويز قريبًا.';
        show('wait'); break;
      case 'intro':
        $('introQn').textContent = 'السؤال ' + (S.qi + 1) + ' من ' + S.n;
        show('intro'); break;
      case 'q': renderAnswer(); break;
      case 'rev': case 'board': renderResult(); break;
      case 'final': renderFinal(); break;
    }
  }

  /* answer taps */
  $('btns').addEventListener('click', function (e) {
    var t = e.target.closest('.pbtn');
    if (!t || !S || S.ph !== 'q') return;
    var key = qkey();
    if (answers[key]) return;
    var ms = performance.now() - (shownAt[key] || performance.now());
    answers[key] = { c: +t.dataset.c, ms: ms, at: 0 };
    try { if (navigator.vibrate) navigator.vibrate(25); } catch (e2) {}
    sendAnswer();
    render();
  });

  /* join */
  $('joinForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = Q.cleanName($('nameIn').value);
    var note = $('joinNote');
    if (!name) { note.textContent = 'اكتب اسمك أولًا.'; note.className = 'note err'; return; }
    note.textContent = ''; note.className = 'note';
    ME.name = name; saveMe();
    $('nameIn').blur();
    joining = true;
    if (relay) sendJoin();
    render();
  });

  relay = new Q.Relay({
    subs: ['state'],
    onStatus: function () { render(); },
    onMessage: function (topic, s, retained) {
      if (topic !== 'state' || !Q.isNewer(s, S)) return;
      if (!retained || Math.abs(s.ts - Date.now()) < 15000) liveAt = Date.now();
      S = s;
      render();
    }
  });

  // retries: join until confirmed, answer until the screen lists it
  setInterval(function () {
    if (joining && !inGame() && Date.now() - lastJoinSent > 2000) sendJoin();
    if (S && S.ph === 'q' && inGame()) {
      var a = answers[qkey()];
      if (a && (S.ans || []).indexOf(ME.pid) < 0 && Date.now() - a.at > 1500) sendAnswer();
      if (!a && view === 'answer') renderAnswer();   // local time-out check
    }
  }, 500);
  setInterval(render, 4000);

  Q.keepAwake();
  render();
})();
