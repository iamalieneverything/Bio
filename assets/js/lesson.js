/* Lesson presenter: 4 parts, slides, keyboard / swipe navigation */
(function () {
  'use strict';
  var parts = Array.prototype.slice.call(document.querySelectorAll('.part'));
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.part-tab'));
  var slides = parts.map(function (p) { return Array.prototype.slice.call(p.querySelectorAll('.slide')); });
  var total = slides.reduce(function (n, s) { return n + s.length; }, 0);
  var dotsEl = document.getElementById('dots');
  var whereTxt = document.getElementById('whereTxt');
  var bar = document.getElementById('progressBar');
  var prevBtn = document.getElementById('prevBtn');
  var nextBtn = document.getElementById('nextBtn');
  var names = ['الأول', 'الثاني', 'الثالث', 'الرابع'];
  var cur = { p: 0, s: 0 };
  var narrow = window.matchMedia('(max-width: 860px)');

  function parseHash() {
    var m = /^#p([1-4])(?:-(\d+))?$/.exec(location.hash || '');
    if (!m) return { p: 0, s: 0 };
    var p = +m[1] - 1;
    var s = m[2] ? Math.min(Math.max(+m[2] - 1, 0), slides[p].length - 1) : 0;
    return { p: p, s: s };
  }

  function globalIndex(p, s) {
    var n = 0;
    for (var i = 0; i < p; i++) n += slides[i].length;
    return n + s;
  }

  function render(focusTop) {
    parts.forEach(function (part, pi) {
      part.hidden = pi !== cur.p;
      slides[pi].forEach(function (sl, si) {
        var on = pi === cur.p && si === cur.s;
        sl.classList.toggle('is-active', on);
        sl.setAttribute('aria-hidden', on ? 'false' : 'true');
      });
    });
    tabs.forEach(function (t, i) { t.setAttribute('aria-selected', i === cur.p ? 'true' : 'false'); });

    dotsEl.innerHTML = '';
    slides[cur.p].forEach(function (_, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'الشريحة ' + (i + 1));
      if (i === cur.s) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', function () { go(cur.p, i); });
      dotsEl.appendChild(b);
    });
    whereTxt.textContent = 'الجزء ' + names[cur.p] + ' · ' + (cur.s + 1) + ' / ' + slides[cur.p].length;
    bar.style.width = ((globalIndex(cur.p, cur.s) + 1) / total * 100) + '%';

    var atStart = cur.p === 0 && cur.s === 0;
    var atEnd = cur.p === parts.length - 1 && cur.s === slides[cur.p].length - 1;
    prevBtn.disabled = atStart;
    nextBtn.disabled = atEnd;

    var h = '#p' + (cur.p + 1) + (cur.s ? '-' + (cur.s + 1) : '');
    if (location.hash !== h) history.replaceState(null, '', h);
    if (focusTop && narrow.matches) window.scrollTo({ top: 0 });
  }

  function go(p, s) {
    cur = { p: p, s: s };
    render(true);
  }
  function next() {
    if (cur.s < slides[cur.p].length - 1) go(cur.p, cur.s + 1);
    else if (cur.p < parts.length - 1) go(cur.p + 1, 0);
  }
  function prev() {
    if (cur.s > 0) go(cur.p, cur.s - 1);
    else if (cur.p > 0) go(cur.p - 1, slides[cur.p - 1].length - 1);
  }

  tabs.forEach(function (t, i) { t.addEventListener('click', function () { go(i, 0); }); });
  nextBtn.addEventListener('click', next);
  prevBtn.addEventListener('click', prev);

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowLeft': case 'PageDown': case ' ': e.preventDefault(); next(); break;
      case 'ArrowRight': case 'PageUp': case 'Backspace': e.preventDefault(); prev(); break;
      case 'Home': e.preventDefault(); go(cur.p, 0); break;
      case 'End': e.preventDefault(); go(cur.p, slides[cur.p].length - 1); break;
      case 'f': case 'F': toggleFs(); break;
      case '1': case '2': case '3': case '4': go(+e.key - 1, 0); break;
    }
  });

  // swipe (RTL: finger moving right = next)
  var sx = null, sy = null;
  var stage = document.getElementById('stage');
  stage.addEventListener('touchstart', function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    if (sx === null) return;
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    sx = sy = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx > 0) next(); else prev(); }
  }, { passive: true });

  // fullscreen
  var fsBtn = document.getElementById('fsBtn');
  function toggleFs() {
    var d = document;
    if (!d.fullscreenElement && !d.webkitFullscreenElement) {
      var el = d.documentElement;
      (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el);
    } else {
      (d.exitFullscreen || d.webkitExitFullscreen || function () {}).call(d);
    }
  }
  fsBtn.addEventListener('click', toggleFs);
  function onFs() { document.body.classList.toggle('is-fs', !!(document.fullscreenElement || document.webkitFullscreenElement)); }
  document.addEventListener('fullscreenchange', onFs);
  document.addEventListener('webkitfullscreenchange', onFs);

  window.addEventListener('hashchange', function () { cur = parseHash(); render(true); });
  cur = parseHash();
  render(false);
})();
