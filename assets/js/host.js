/* Host = remote control. Reads the screen's state and sends commands. */
(function () {
  'use strict';
  var QS = window.QUIZ_QUESTIONS;
  var $ = function (id) { return document.getElementById(id); };
  var S = null, relay = null, liveAt = 0, offset = 0, pending = null, pendingTimer = null, lastSig = '';

  function live() { return Date.now() - liveAt < 9000; }
  function names() { return S ? S.pl || {} : {}; }
  function count() { return Object.keys(names()).length; }

  function send(cmd, ref, arg) {
    if (!S || pending) return;
    relay.publish('cmd', { t: 'cmd', sid: S.sid, cmd: cmd, ref: ref, arg: arg });
    pending = cmd;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(function () { pending = null; render(); }, 4000);
    render();
  }
  function flow(cmd) { send(cmd, S.key); }

  function btn(label, opts) {
    opts = opts || {};
    var cls = 'btn ' + (opts.primary ? 'btn-primary btn-lg ' : '') + (opts.danger ? 'btn-danger ' : '') + 'btn-block';
    var dis = (opts.disabled || pending) ? ' disabled' : '';
    return '<button class="' + cls + '" data-act="' + opts.act + '"' + dis + '>' + label + '</button>';
  }
  function optsHtml(q, counts, showRight) {
    return '<div class="hopts">' + q.a.map(function (t, i) {
      return '<div class="hopt a' + i + (showRight && i === q.ok ? ' right' : '') + '"><span class="lt">' + Q.LETTERS[i] + '</span><span>' + Q.esc(t) + '</span>' +
        (counts ? '<span class="n">' + (counts[i] || 0) + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function rankList(list, max) {
    var pl = names();
    if (!list || !list.length) return '<p class="hmuted">لا يوجد مشاركون.</p>';
    return '<ol class="hrank">' + list.slice(0, max).map(function (r, i) {
      return '<li><b>' + (S.res && S.res[r[0]] ? S.res[r[0]][3] : i + 1) + '</b><span>' + Q.esc(pl[r[0]] || '') + '</span><span class="hmuted">' + Q.fmt(r[1]) + '</span></li>';
    }).join('') + '</ol>';
  }
  function fullRanking() {
    if (!S.res) return [];
    return Object.keys(S.res).map(function (id) { return [id, S.res[id][2], S.res[id][3]]; })
      .sort(function (a, b) { return a[2] - b[2]; });
  }

  function render() {
    var hv = $('hv'), acts = $('acts');
    var scr = $('scr');
    scr.classList.remove('is-on', 'is-off', 'is-wait');
    if (S && live()) { scr.classList.add('is-on'); scr.textContent = 'الشاشة: متصلة'; }
    else { scr.classList.add(S ? 'is-off' : 'is-wait'); scr.textContent = S ? 'الشاشة: غير متصلة' : 'الشاشة: بانتظار…'; }

    // only rebuild the panel when something visible changed (keeps taps reliable)
    var sig = JSON.stringify([S && S.sid, S && S.key, S && live(), pending, S && S.dur, S && Object.keys(S.pl || {}).join(',')]);
    if (sig === lastSig) {
      if (S && S.ph === 'q' && $('hAns')) $('hAns').textContent = (S.ans || []).length + '/' + count();
      tickTimer();
      return;
    }
    lastSig = sig;

    if (!S || !live()) {
      hv.innerHTML = '<div class="hcard"><h2>بانتظار الشاشة</h2><p class="hmuted">افتح «الشاشة» على جهاز العرض (الحاسب المتصل بالسبورة) وأدخل الرمز. ستظهر أدوات التحكم هنا تلقائيًا.</p></div>';
      acts.innerHTML = '';
      return;
    }
    var q = S.qi >= 0 ? QS[S.qi] : null;
    var n = count();
    var last = S.qi === S.n - 1;
    var html = '', a = '';

    if (S.ph === 'lobby') {
      var pl = names();
      var ids = Object.keys(pl);
      html += '<div class="hcard"><h2>المشاركون <span class="pill">' + n + '</span></h2>' +
        (ids.length ? '<ul class="hplayers">' + ids.map(function (id) {
          return '<li><span>' + Q.esc(pl[id]) + '</span><button data-kick="' + id + '">إزالة</button></li>';
        }).join('') + '</ul>' : '<p class="hmuted">لم ينضم أحد بعد. اطلب من الطلاب مسح الرمز على الشاشة.</p>') + '</div>';
      html += '<div class="hcard"><h2>الوقت لكل سؤال</h2><div class="seg">' + [10, 20, 30].map(function (d) {
        return '<button data-dur="' + d + '" aria-pressed="' + (S.dur === d) + '">' + d + ' ثانية</button>';
      }).join('') + '</div></div>';
      a = btn(n ? 'ابدأ الكويز' : 'بانتظار انضمام الطلاب', { primary: true, act: 'start', disabled: !n });
    }
    else if (S.ph === 'intro' || S.ph === 'q') {
      var answered = S.ph === 'q' ? (S.ans || []).length : 0;
      html += '<div class="hcard"><div class="hphase">' + (S.ph === 'intro' ? 'استعد · ' : '') + 'السؤال ' + (S.qi + 1) + ' من ' + S.n + '</div>' +
        '<div class="hq">' + Q.esc(q.q) + '</div>' + optsHtml(q, null, true) + '</div>';
      html += '<div class="hcard hbig"><div><b id="hAns">' + answered + '/' + n + '</b><span>أجابوا</span></div><div><b class="htimer" id="hLeft">' + (S.ph === 'q' ? '' : '—') + '</b><span>ثانية متبقية</span></div></div>';
      a = S.ph === 'q' ? btn('إنهاء الوقت الآن', { primary: true, act: 'close' }) : btn('يبدأ السؤال بعد لحظات…', { primary: true, act: 'none', disabled: true });
    }
    else if (S.ph === 'rev') {
      var right = (S.cnt || [])[S.ok] || 0;
      html += '<div class="hcard"><div class="hphase">نتيجة السؤال ' + (S.qi + 1) + ' من ' + S.n + '</div>' +
        '<div class="hq">' + Q.esc(q.q) + '</div>' + optsHtml(q, S.cnt, true) + '</div>';
      html += '<div class="hcard hbig"><div><b>' + right + '/' + n + '</b><span>إجابات صحيحة</span></div></div>';
      a = btn('عرض أفضل 5', { primary: true, act: 'board' }) +
          btn(last ? 'النتائج النهائية' : 'السؤال التالي', { act: 'next' });
    }
    else if (S.ph === 'board') {
      html += '<div class="hcard"><h2>أفضل 5 بعد السؤال ' + (S.qi + 1) + '</h2>' + rankList(S.top, 5) + '</div>';
      a = btn(last ? 'النتائج النهائية' : 'السؤال التالي (' + (S.qi + 2) + ')', { primary: true, act: 'next' });
    }
    else if (S.ph === 'final') {
      html += '<div class="hcard"><h2>النتائج النهائية</h2>' + rankList(fullRanking(), 10) + '</div>';
      a = btn('لعبة جديدة', { primary: true, act: 'reset' });
    }

    if (S.ph !== 'lobby' && S.ph !== 'final') {
      a += '<div class="row2">' + btn('إنهاء الكويز', { act: 'end', danger: true }) + btn('لعبة جديدة', { act: 'reset', danger: true }) + '</div>';
    }
    hv.innerHTML = html;
    acts.innerHTML = a;
    tickTimer();
  }

  function tickTimer() {
    var el = $('hLeft');
    if (!el || !S || S.ph !== 'q') return;
    var left = Math.max(0, S.endsAt - (Date.now() + offset));
    el.textContent = Math.ceil(left / 1000);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t || !S) return;
    if (t.dataset.kick) {
      var nm = names()[t.dataset.kick] || '';
      if (confirm('إزالة «' + nm + '» من الكويز؟')) relay.publish('cmd', { t: 'cmd', sid: S.sid, cmd: 'kick', arg: t.dataset.kick });
      return;
    }
    if (t.dataset.dur) { relay.publish('cmd', { t: 'cmd', sid: S.sid, cmd: 'dur', arg: +t.dataset.dur }); return; }
    var act = t.dataset.act;
    if (!act || act === 'none') return;
    if (act === 'end') { if (confirm('إنهاء الكويز الآن وعرض النتائج النهائية؟')) send('end', S.sid); return; }
    if (act === 'reset') { if (S.ph === 'final' || confirm('بدء لعبة جديدة؟ ستُحذف النقاط الحالية.')) send('reset', S.sid); return; }
    flow(act);
  });

  function init() {
    relay = new Q.Relay({
      subs: ['state'],
      onStatus: function (n, total) { Q.statusChip($('net'), n, total); },
      onMessage: function (topic, s, retained) {
        if (topic !== 'state' || !Q.isNewer(s, S)) return;
        if (!retained || Math.abs(s.ts - Date.now()) < 15000) liveAt = Date.now();
        if (!retained) offset = s.ts - Date.now();
        var changed = !S || S.key !== s.key || S.sid !== s.sid;
        S = s;
        if (changed) { pending = null; clearTimeout(pendingTimer); }
        render();
      }
    });
    setInterval(function () { tickTimer(); }, 250);
    setInterval(function () { render(); }, 3000);
    Q.keepAwake();
    render();
  }

  Q.gate('لوحة المضيف', init);
})();
