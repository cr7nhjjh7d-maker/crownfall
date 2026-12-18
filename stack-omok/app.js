/* =====================================================================
   스택오목 StackOmok — 화면/조작 (UI)
   외부 요청 0 · confirm/alert/prompt 0 · 개인정보 0
   ===================================================================== */
(function () {
  'use strict';
  var E = self.StackOmokEngine, I = self.StackOmokI18N;
  var html = document.documentElement;
  function $(id) { return document.getElementById(id); }

  var PRE = { lang: 'ko', theme: 'dark', sound: true, diff: 1, mode: 'ai', hint: false };
  var REC = { w: 0, l: 0 };
  var G = null;          // 현재 대국 상태
  var HIST = [];         // 무르기 스택
  var ST = { sel: -1, pair: -1, lands: [], act: 'place', hint: null, busy: false, ended: false, quitAt: 0, flash: -1 };
  var CELLS = [];

  function t(k, v) { return I.t(PRE.lang, k, v); }

  /* ---------------- 저장 ---------------- */
  function readPrefs() {
    try {
      var l = localStorage.getItem('so.lang');
      if (l && I.langs.indexOf(l) >= 0) PRE.lang = l;
      var th = localStorage.getItem('so.theme');
      if (th === 'light' || th === 'dark') PRE.theme = th;
      var sd = localStorage.getItem('so.sound');
      if (sd === '0' || sd === '1') PRE.sound = sd === '1';
      var hn = localStorage.getItem('so.hint');
      if (hn === '0' || hn === '1') PRE.hint = hn === '1';
      var df = localStorage.getItem('so.diff');
      if (df !== null && df !== '' && +df >= 0 && +df <= 2) PRE.diff = +df;
      var md = localStorage.getItem('so.mode');
      if (md === 'ai' || md === '2p') PRE.mode = md;
      var rc = JSON.parse(localStorage.getItem('so.rec') || '{"w":0,"l":0}');
      if (rc && typeof rc.w === 'number' && typeof rc.l === 'number') REC = { w: rc.w, l: rc.l };
    } catch (e) {}
    if (!localStorage.getItem('so.theme')) {
      try { if (self.matchMedia && matchMedia('(prefers-color-scheme: light)').matches) PRE.theme = 'light'; } catch (e) {}
    }
  }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------------- 소리 ----------------
     iOS는 백그라운드·화면 잠금 뒤 AudioContext를 'interrupted'/'suspended'/'closed'로 만든다.
     복귀(visibilitychange·pageshow·focus)와 첫 터치(touchstart·pointerdown·click)에서 상태를 확인해
     resume 실패·'interrupted'/'closed'면 컨텍스트를 새로 만들어 1샘플 무음 버퍼로 잠금을 다시 푼다. */
  var AC = null, audioArmed = false;
  function newAC() {
    try {
      var C = self.AudioContext || self.webkitAudioContext;
      return C ? new C() : null;
    } catch (e) { return null; }
  }
  function silentPing(c) {
    if (!c) return;
    try {
      var b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
      s.buffer = b; s.connect(c.destination);
      var p = s.start(0);
      if (p && typeof p.then === 'function') p.then(function () { }, function () { });
    } catch (e) { }
  }
  function audio() {
    if (AC) return AC;
    AC = newAC();
    if (AC) silentPing(AC);
    return AC;
  }
  function callResume(c, ok, fail) {
    if (!c || !c.resume) { if (fail) fail(); return; }
    try {
      var p = c.resume();
      if (p && typeof p.then === 'function') p.then(function () { if (ok) ok(); }, function () { if (fail) fail(); });
      else if (ok) ok();
    } catch (e) { if (fail) fail(); }
  }
  function rebuildAudio() {
    var old = AC;
    AC = null;
    try { if (old && old.close) { var cp = old.close(); if (cp && typeof cp.catch === 'function') cp.catch(function () { }); } } catch (e) { }
    AC = newAC();
    if (!AC) return null;
    silentPing(AC);
    callResume(AC, function () { }, function () { });
    return AC;
  }
  function reviveAudio(gesture) {
    try {
      if (!AC) {
        if (!gesture || !PRE.sound) return;
        AC = newAC();
        if (!AC) return;
        silentPing(AC);
        callResume(AC, function () { }, function () { });
        return;
      }
      var st = AC.state;
      if (!st || st === 'running') return;
      if (st === 'interrupted' || st === 'closed') { rebuildAudio(); return; }
      var cur = AC;
      callResume(cur, function () {
        if (AC === cur && AC.state && AC.state !== 'running') rebuildAudio();
      }, function () { rebuildAudio(); });
      if (gesture) silentPing(cur);
    } catch (e) { }
  }
  function playSeq(kind) {
    if (!AC) return;
    try {
      var ac = AC;
      var t0 = ac.currentTime;
      var seq = kind === 'merge' ? [[520, 0], [700, 0.09]] :
        kind === 'capture' ? [[300, 0], [180, 0.07]] :
          kind === 'win' ? [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.32]] :
            kind === 'lose' ? [[392, 0], [311, 0.14], [233, 0.28]] :
              kind === 'tick' ? [[640, 0]] : [[420, 0]];
      for (var i = 0; i < seq.length; i++) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = kind === 'capture' ? 'triangle' : 'sine';
        o.frequency.value = seq[i][0];
        var st = t0 + seq[i][1];
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.16, st + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.15);
        o.connect(g); g.connect(ac.destination);
        o.start(st); o.stop(st + 0.17);
      }
    } catch (e) {}
  }
  function beep(kind) {
    if (!PRE.sound) return;
    if (!audio()) return;
    try {
      var st = AC.state;
      if (st && st !== 'running') {
        if (st === 'interrupted' || st === 'closed') {
          if (!rebuildAudio()) return;
          playSeq(kind);
          return;
        }
        var cur = AC, done = false;
        callResume(cur, function () {
          if (done) return; done = true;
          if (AC === cur && AC.state && AC.state !== 'running') rebuildAudio();
          playSeq(kind);
        }, function () {
          if (done) return; done = true;
          rebuildAudio();
          playSeq(kind);
        });
        return;
      }
      playSeq(kind);
    } catch (e) {}
  }
  function onAudioGesture() { reviveAudio(true); }
  function onAudioReturn() { reviveAudio(false); }
  function onAudioVisible() { if (document.visibilityState === 'visible') reviveAudio(false); }
  function armAudio() {
    if (audioArmed) return;
    audioArmed = true;
    try {
      ['touchstart', 'pointerdown', 'click'].forEach(function (ev) {
        try { document.addEventListener(ev, onAudioGesture, { passive: true, capture: true }); }
        catch (e) { try { document.addEventListener(ev, onAudioGesture, true); } catch (e2) { } }
      });
      document.addEventListener('visibilitychange', onAudioVisible, false);
      self.addEventListener('pageshow', onAudioReturn, false);
      self.addEventListener('focus', onAudioReturn, false);
    } catch (e) { }
  }

  /* ---------------- 그림(기물·튜토리얼) ---------------- */
  function pieceSVG(rank) {
    if (rank === 1) {
      return '<svg class="pc" viewBox="0 0 32 32" aria-hidden="true">' +
        '<rect x="8.6" y="8.6" width="14.8" height="14.8" rx="4.2" fill="currentColor"/>' +
        '<rect x="10.4" y="10" width="11.2" height="4.2" rx="2" fill="#fff" opacity=".20"/>' +
        '<rect x="10.4" y="19.4" width="11.2" height="2.2" rx="1.1" fill="#000" opacity=".18"/></svg>';
    }
    if (rank === 2) {
      return '<svg class="pc" viewBox="0 0 32 32" aria-hidden="true">' +
        '<rect x="9.4" y="5.8" width="13.2" height="8.6" rx="2.8" fill="currentColor"/>' +
        '<rect x="9.4" y="16" width="13.2" height="9.6" rx="2.8" fill="currentColor"/>' +
        '<rect x="10.8" y="7" width="10" height="2.6" rx="1.3" fill="#fff" opacity=".20"/>' +
        '<rect x="10.8" y="17.2" width="10" height="2.6" rx="1.3" fill="#fff" opacity=".14"/>' +
        '<rect x="10.8" y="23.2" width="10" height="1.8" rx=".9" fill="#000" opacity=".16"/></svg>';
    }
    return '<svg class="pc" viewBox="0 0 32 32" aria-hidden="true">' +
      '<rect x="10.6" y="1.6" width="2.9" height="3.2" rx=".8" fill="currentColor"/>' +
      '<rect x="14.6" y="1.6" width="2.9" height="3.2" rx=".8" fill="currentColor"/>' +
      '<rect x="18.6" y="1.6" width="2.9" height="3.2" rx=".8" fill="currentColor"/>' +
      '<rect x="9.8" y="4.6" width="12.4" height="6.6" rx="2.4" fill="currentColor"/>' +
      '<rect x="8.8" y="12.6" width="14.4" height="7" rx="2.6" fill="currentColor"/>' +
      '<rect x="8.8" y="21" width="14.4" height="8" rx="2.8" fill="currentColor"/>' +
      '<rect x="11" y="5.6" width="9.8" height="2.2" rx="1.1" fill="#fff" opacity=".22"/>' +
      '<rect x="10" y="13.6" width="11" height="2.2" rx="1.1" fill="#fff" opacity=".16"/>' +
      '<rect x="10" y="24.4" width="11" height="2" rx="1" fill="#000" opacity=".18"/></svg>';
  }
  var RUIN_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 26V14.5l3.6-2.6 3 2.2V10l3.4-2.4 3.2 2.6V8.6l3.9 3V26z" fill="currentColor"/></svg>';

  function figureSVG(n) {
    if (n === 1) {
      return '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<rect x="4" y="8" width="56" height="52" rx="9" fill="var(--panel2)" stroke="var(--line)"/>' +
        grid(-1) +
        '<rect x="11" y="37" width="9.5" height="9.5" rx="2.6" fill="var(--p1)" opacity=".85"/>' +
        '<rect x="23.5" y="25" width="9.5" height="9.5" rx="2.6" fill="var(--p2)" opacity=".8"/>' +
        '<rect x="36" y="37" width="9.5" height="9.5" rx="2.6" fill="var(--p1)" opacity=".45"/>' +
        '<rect x="36" y="37" width="9.5" height="9.5" rx="2.6" fill="none" stroke="var(--gold)" stroke-width="1.8" stroke-dasharray="3 2"/>' +
        '<path d="M40.7 15.5v15" stroke="var(--gold)" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M36.2 26l4.5 5 4.5-5" fill="none" stroke="var(--gold)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>';
    }
    if (n === 2) {
      return '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<rect x="4" y="8" width="56" height="52" rx="9" fill="var(--panel2)" stroke="var(--line)"/>' +
        '<rect x="10" y="44" width="9" height="9" rx="2.5" fill="var(--p1)"/>' +
        '<rect x="21" y="44" width="9" height="9" rx="2.5" fill="var(--p1)"/>' +
        '<path d="M14.5 41.5C14.5 34 24 34 27 27" fill="none" stroke="var(--gold)" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M25.5 41.5C25.5 34 30 34 31 27" fill="none" stroke="var(--gold)" stroke-width="2.2" stroke-linecap="round"/>' +
        '<rect x="27" y="16" width="10" height="6" rx="1.8" fill="var(--p1)"/>' +
        '<rect x="27" y="22.6" width="10" height="6.4" rx="1.8" fill="var(--p1)"/>' +
        '<circle cx="32" cy="15" r="1.6" fill="var(--gold)"/>' +
        '<path d="M46 24h8M50 20v8" stroke="var(--dim)" stroke-width="2" stroke-linecap="round" opacity=".6"/>' +
        '<rect x="44" y="34" width="12" height="3.4" rx="1.2" fill="var(--dim)" opacity=".45"/>' +
        '</svg>';
    }
    return '<svg viewBox="0 0 64 64" aria-hidden="true">' +
      '<rect x="4" y="8" width="56" height="52" rx="9" fill="var(--panel2)" stroke="var(--line)"/>' +
      '<path d="M9 34h46" stroke="var(--gold)" stroke-width="6" stroke-linecap="round" opacity=".22"/>' +
      '<rect x="10" y="29" width="8.6" height="8.6" rx="2.4" fill="var(--p1)"/>' +
      '<rect x="20" y="29" width="8.6" height="8.6" rx="2.4" fill="var(--p1)"/>' +
      '<rect x="30" y="29" width="8.6" height="8.6" rx="2.4" fill="var(--p1)"/>' +
      '<rect x="40" y="29" width="8.6" height="8.6" rx="2.4" fill="var(--p1)"/>' +
      '<rect x="50" y="29" width="8.6" height="8.6" rx="2.4" fill="var(--p1)"/>' +
      '<path d="M15 24l2.2 3.4h-4.4z" fill="var(--gold)"/>' +
      '<path d="M55 24l-2.2 3.4h4.4z" fill="var(--gold)"/>' +
      '</svg>';
  }
  function grid() {
    var s = '';
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      s += '<rect x="' + (9 + c * 16.5) + '" y="' + (14 + r * 16.5) + '" width="14" height="14" rx="2" fill="none" stroke="var(--line)" stroke-width="1"/>';
    }
    return s;
  }
  function heroSVG() {
    var n = 9, pad = 8, cell = 10.4, gap = 1.2;
    var s = '<svg viewBox="0 0 120 120" aria-hidden="true">' +
      '<rect x="1.5" y="1.5" width="117" height="117" rx="18" fill="var(--panel)" stroke="var(--line)"/>';
    // 다섯 줄(대각) 강조
    var five = {};
    for (var k = 0; k < 5; k++) five[2 * 9 + (1 + k)] = 1;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var x = pad + c * (cell + gap), y = pad + r * (cell + gap);
        var key = r * 9 + c;
        var fill = 'var(--cell)', op = '1';
        if (five[key]) { fill = 'var(--gold)'; op = '.88'; }
        if (r === 4 && c === 4) { fill = 'var(--cell-b)'; }
        s += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + cell + '" height="' + cell +
          '" rx="3" fill="' + fill + '" opacity="' + op + '"/>';
      }
    }
    // 기물 몇 개
    function piece(r, c, color, level) {
      var x = pad + c * (cell + gap), y = pad + r * (cell + gap);
      if (level === 1) return '<rect x="' + (x + 1.6) + '" y="' + (y + 1.6) + '" width="' + (cell - 3.2) + '" height="' + (cell - 3.2) + '" rx="3" fill="' + color + '"/>';
      return '<rect x="' + (x + 2) + '" y="' + (y + 1.4) + '" width="' + (cell - 4) + '" height="' + (cell / 2 - 1.4) + '" rx="1.6" fill="' + color + '"/>' +
        '<rect x="' + (x + 2) + '" y="' + (y + cell / 2 + 0.4) + '" width="' + (cell - 4) + '" height="' + (cell / 2 - 1.8) + '" rx="1.6" fill="' + color + '"/>';
    }
    s += piece(5, 2, 'var(--p2)', 1) + piece(3, 6, 'var(--p1)', 2) + piece(6, 6, 'var(--p1)', 1) + piece(6, 1, 'var(--p2)', 1) + piece(4, 3, 'var(--p1)', 1);
    // 폐허
    var rx0 = pad + 4 * (cell + gap), ry0 = pad + 4 * (cell + gap);
    s += '<g transform="translate(' + rx0.toFixed(1) + ',' + ry0.toFixed(1) + ') scale(' + (cell / 11).toFixed(3) + ')">' +
      '<path d="M2 10V3.6l2.6-1.8 2.2 1.8V1.4l2.6-1.6 2.4 1.8V0l2.8 2.2V10z" fill="var(--dim)" opacity=".75"/></g>';
    s += '</svg>';
    return s;
  }

  function buildFigures() {
    var hero = document.getElementById('hero');
    if (hero && !hero.innerHTML) hero.innerHTML = heroSVG();
    var figs = document.querySelectorAll('figure[data-fig]');
    for (var i = 0; i < figs.length; i++) {
      var n = +figs[i].getAttribute('data-fig');
      figs[i].innerHTML = figureSVG(n);
    }
  }

  /* ---------------- 언어/테마 ---------------- */
  function applyLang() {
    html.setAttribute('lang', PRE.lang === 'zh' ? 'zh-Hans' : PRE.lang);
    document.title = t('title');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-i18n');
      var s = t(k);
      if (typeof s === 'string') nodes[i].textContent = s;
    }
    $('btnRules').setAttribute('aria-label', t('rulesOpen'));
    $('btnSound').setAttribute('aria-label', PRE.sound ? t('soundOn') : t('soundOff'));
    $('btnTheme').setAttribute('aria-label', t('themeLabel'));
    $('btnHint').setAttribute('aria-label', t('hint'));
    syncHintBtn();
    var zw = document.querySelector('.boardwrap');
    $('btnZoom').setAttribute('aria-label', (zw && zw.classList.contains('zoom')) ? t('zoomOn') : t('zoom'));
    $('btnUndo').setAttribute('aria-label', t('undo'));
    $('btnQuit').setAttribute('aria-label', t('back'));
    $('board').setAttribute('aria-label', t('boardAria'));
    $('segLang').setAttribute('aria-label', t('langLabel'));
    $('btnPlay').setAttribute('aria-label', t('play'));
    buildRules();
    renderRec();
    updateHome();
    if (G) renderAll();
    try { document.dispatchEvent(new CustomEvent('so:lang', { detail: PRE.lang })); } catch (e) {}
  }
  function buildRules() {
    var arr = t('rules');
    var ul = $('rulesList');
    if (!ul || !arr || !arr.length) return;
    var s = '';
    for (var i = 0; i < arr.length; i++) s += '<li>' + arr[i] + '</li>';
    ul.innerHTML = s;
  }
  function applyTheme() {
    html.setAttribute('data-theme', PRE.theme);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', PRE.theme === 'dark' ? '#0A0D13' : '#F1EADA');
  }
  function renderRec() { $('recTxt').textContent = t('newRecord', { w: REC.w, l: REC.l }); }
  function updateHome() {
    var dl = $('diffLabel');
    dl.textContent = PRE.mode === '2p' ? t('mode2P') : t('diff' + PRE.diff);
    var bd = $('segDiff'), bm = $('segMode');
    var d = bd.querySelectorAll('button');
    for (var i = 0; i < d.length; i++) d[i].setAttribute('aria-pressed', String(+d[i].getAttribute('data-d') === PRE.diff));
    var m = bm.querySelectorAll('button');
    for (var j = 0; j < m.length; j++) m[j].setAttribute('aria-pressed', String(m[j].getAttribute('data-m') === PRE.mode));
    var l = $('segLang').querySelectorAll('button');
    for (var k = 0; k < l.length; k++) l[k].setAttribute('aria-pressed', String(l[k].getAttribute('data-l') === PRE.lang));
  }

  /* ---------------- 보드 ---------------- */
  function buildBoard() {
    var b = $('board');
    if (b.childElementCount) return;
    var frag = document.createDocumentFragment();
    CELLS = [];
    for (var i = 0; i < 81; i++) {
      var c = document.createElement('div');
      c.className = 'cell';
      c.setAttribute('role', 'gridcell');
      c.setAttribute('data-i', String(i));
      frag.appendChild(c);
      CELLS.push(c);
    }
    b.appendChild(frag);
    b.addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== b && !el.getAttribute('data-i')) el = el.parentNode;
      if (!el || el === b) return;
      onCell(+el.getAttribute('data-i'));
    }, false);
  }

  function renderBoard() {
    var winCells = (G && G.winner >= 0 && G.winner < 2) ? (E.findLine(G, G.winner) || []) : [];
    var firstZone = !!(G && G.ply === 0 && G.turn === 0 && G.winner < 0 && E.RULES.firstZone !== 'free');
    for (var i = 0; i < 81; i++) {
      var c = CELLS[i], cls = 'cell';
      var own = G ? G.own[i] : 0, rk = G ? G.rank[i] : 0;
      if (own === 0) cls += ' empty';
      if (own === 3) cls += ' ruin';
      if (own === 1) cls += ' own1';
      if (own === 2) cls += ' own2';
      if (firstZone && own === 0 && E.firstZoneOk(G, i)) cls += ' firstzone';
      if (ST.sel === i) cls += ' sel';
      if (ST.pair === i) cls += ' partner';
      for (var k = 0; k < ST.lands.length; k++) {
        if (ST.lands[k].i === i) cls += ' land ' + (ST.lands[k].kind === 'capture' ? 'cap' : ST.lands[k].kind === 'push' ? 'push' : 'empty');
      }
      if (ST.hint && ST.hint.act && ST.hint.act.i === i) cls += ' hint' + (own === 0 ? ' hint-empty' : '');
      if (G && G.last && G.last.i === i) cls += ' lastmove';
      if (winCells.indexOf(i) >= 0) cls += ' winline';
      c.className = cls;
      var key = own + ':' + rk + ':' + (own === 3 ? 'r' : '');
      if (c.getAttribute('data-k') !== key) {
        c.setAttribute('data-k', key);
        c.innerHTML = own === 3 ? RUIN_SVG : (own ? pieceSVG(rk) : '');
      }
    }
  }

  /* ---------------- 렌더 ---------------- */
  function isAI(p) { return PRE.mode === 'ai' && p === 1; }
  function myTurn() { return G && G.winner < 0 && !ST.busy && !isAI(G.turn); }

  function renderAll() {
    if (!G) return;
    renderBoard();
    var sc0 = E.count(G, 0), sc1 = E.count(G, 1);
    $('sc1').textContent = String(sc0.value);
    $('sc2').textContent = String(sc1.value);
    $('midTxt').textContent = PRE.mode === '2p' ? '2P' : t('diff' + PRE.diff);
    $('midSub').textContent = PRE.mode === '2p' ? 'LOCAL' : 'AI';
    var dot = $('turnDot');
    dot.style.background = G.turn === 0 ? 'var(--p1)' : 'var(--p2)';
    dot.style.color = G.turn === 0 ? 'var(--p1)' : 'var(--p2)';
    var who;
    if (ST.busy && !ST.ended) who = t('thinking');
    else if (PRE.mode === '2p') who = G.turn === 0 ? t('turnP1') : t('turnP2');
    else who = G.turn === 0 ? t('turnYou') : t('turnAI');
    $('turnTxt').textContent = who;
    $('turnNum').textContent = t('turnNo', { n: Math.min(G.acts[0], G.acts[1]) + 1 });
    $('met').style.width = Math.round((G.acts[G.turn] / G.maxTurns) * 100) + '%';
    renderDetail(sc0, sc1);
    // 액션 탭
    var tabs = $('segAct').querySelectorAll('button');
    for (var i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-pressed', String(tabs[i].getAttribute('data-a') === ST.act));
    $('btnCancel').classList.toggle('hide', ST.sel < 0 && !ST.lands.length);
    $('btnUndo').style.opacity = HIST.length ? '1' : '.38';
    // 힌트 바
    var bar = $('hintBar'), txt = $('hintTxt');
    if (ST.hint && ST.hint.act) {
      bar.classList.add('hinton');
      txt.innerHTML = '💡 <b>' + t('hintPrefix') + '</b> ' + t(ST.hint.reason.key);
    } else {
      bar.classList.remove('hinton');
      var g;
      if (ST.act === 'merge') g = ST.sel >= 0 ? t('guidePair') : t('guidePick');
      else if (G.ply === 0 && G.turn === 0) g = t('guideFirst');
      else g = t('guidePlace');
      if (!myTurn()) g = PRE.mode === '2p' ? (G.turn === 0 ? t('turnP1') : t('turnP2')) : t('turnAI');
      txt.textContent = g;
    }
  }

  function rankChips(c) {
    return '<span class="dc"><em class="di r1"></em><b class="num">' + c.stones + '</b></span>' +
      '<span class="dc"><em class="di r2"></em><b class="num">' + c.towers + '</b></span>' +
      '<span class="dc"><em class="di r3"></em><b class="num">' + c.citadels + '</b></span>';
  }
  function renderDetail(c0, c1) {
    if (!c0) { c0 = E.count(G, 0); c1 = E.count(G, 1); }
    $('d1').innerHTML = '<i class="chip p1"></i>' + rankChips(c0);
    $('d2').innerHTML = rankChips(c1) + '<i class="chip p2"></i>';
  }

  /* ---------------- 토스트 ---------------- */
  var toastTimer = 0;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); el.textContent = ''; }, 1900);
  }

  /* ---------------- 게임 시작 ---------------- */
  function newGame() {
    if (window.GameReview && window.GameReview.reset) window.GameReview.reset();
    G = E.newMatch();
    HIST = [];
    ST = { sel: -1, pair: -1, lands: [], act: 'place', hint: null, busy: false, ended: false, quitAt: 0, flash: -1 };
    $('sheetEnd').classList.add('hide');
    $('sheetRules').classList.add('hide');
    $('scHome').classList.add('hide');
    $('scGame').classList.remove('hide');
    buildBoard();
    renderAll();
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    if (PRE.hint) scheduleHint(120);
    else if (PRE.mode === 'ai' && G.turn === 0) setTimeout(function () { if (G && G.ply === 0 && !ST.ended) applyHint(false); }, 120);
  }
  function goHome() {
    $('scGame').classList.add('hide');
    $('scHome').classList.remove('hide');
    $('sheetEnd').classList.add('hide');
    G = null; HIST = [];
    updateHome(); renderRec();
  }

  function setAct(a) {
    ST.act = a;
    if (a === 'place') { ST.sel = -1; ST.pair = -1; ST.lands = []; }
    ST.hint = null;
    renderAll();
  }

  function onCell(i) {
    if (!G || G.winner >= 0 || ST.busy) return;
    if (!myTurn()) { toast(t('toastTurn')); return; }
    if (G.own[i] === 3) { toast(t('noMove')); return; }

    if (ST.act === 'place') {
      if (ST.hint && ST.hint.act && ST.hint.act.t === 'merge' && ST.hint.act.i === i) { useHint(); return; }
      if (G.own[i] !== 0) {
        if (G.own[i] === G.turn + 1) { ST.act = 'merge'; selectPiece(i); }
        else toast(t('noMove'));
        return;
      }
      if (G.ply === 0 && !E.firstZoneOk(G, i)) { toast(t('guideFirst')); return; }
      doAction({ t: 'place', i: i });
      return;
    }

    // 합체 모드
    if (G.own[i] === G.turn + 1) {
      if (ST.lands.length) {
        // 착지 선택 중에 다른 내 기물을 누르면 새로 선택
        ST.sel = -1; ST.pair = -1; ST.lands = [];
      }
      if (ST.sel < 0) { selectPiece(i); return; }
      if (ST.sel === i) { ST.sel = -1; ST.pair = -1; ST.lands = []; renderAll(); return; }
      var a = ST.sel, b = i;
      var okPair = G.rank[a] === G.rank[b] && G.rank[a] < 3 && cheb(a, b) === 1;
      if (okPair) {
        var L = E.landings(G, Math.min(a, b), Math.max(a, b));
        if (L.length) {
          ST.sel = Math.min(a, b); ST.pair = Math.max(a, b); ST.lands = L;
          ST.hint = null; renderAll(); beep('tick');
          return;
        }
      }
      selectPiece(i);
      if (!okPair) toast(t('noPair'));
      return;
    }

    // 착지 칸 선택
    for (var k = 0; k < ST.lands.length; k++) {
      if (ST.lands[k].i === i) {
        doAction({ t: 'merge', a: ST.sel, b: ST.pair, i: i });
        return;
      }
    }
    if (G.own[i] === 0) toast(t('guideLand'));
    else toast(t('noMove'));
  }
  function cheb(a, b) {
    return Math.max(Math.abs(E.rowOf(a) - E.rowOf(b)), Math.abs(E.colOf(a) - E.colOf(b)));
  }
  function selectPiece(i) {
    ST.sel = i; ST.pair = -1; ST.lands = []; ST.hint = null;
    renderAll();
    beep('tick');
  }

  /* ---------------- 행동 적용 ---------------- */
  function doAction(act) {
    if (!G || G.winner >= 0) return;
    var before = E.clone(G);
    var res = E.applyAction(G, act);
    if (!res.ok) { toast(t('noMove')); return; }
    HIST.push(before);
    if (HIST.length > 80) HIST.shift();
    ST.sel = -1; ST.pair = -1; ST.lands = []; ST.hint = null;
    beep(act.t === 'merge' ? 'merge' : 'place');
    if (G.last && G.last.captured) beep('capture');
    renderAll();
    if (G.winner >= 0) { ST.busy = false; setTimeout(endGame, 460); return; }
    if (isAI(G.turn)) queueAI();
    else if (PRE.hint) scheduleHint(60);
  }

  function queueAI() {
    if (!G || G.winner >= 0 || !isAI(G.turn)) return;
    ST.busy = true; renderAll();
    var snapshot = G.ply;
    setTimeout(function () {
      if (!G || G.winner >= 0 || G.ply !== snapshot || !isAI(G.turn)) { ST.busy = false; renderAll(); return; }
      var act = E.aiChoose(G, PRE.diff, Math.random);
      ST.busy = false;
      if (!act) { renderAll(); return; }
      var before = E.clone(G);
      var res = E.applyAction(G, act);
      if (!res.ok) { renderAll(); return; }
      HIST.push(before);
      beep(act.t === 'merge' ? 'merge' : 'place');
      if (G.last && G.last.captured) beep('capture');
      renderAll();
      if (G.winner >= 0) setTimeout(endGame, 460);
      else if (PRE.hint) scheduleHint(60);
    }, 300);
  }

  /* ---------------- 무르기 ---------------- */
  function undo() {
    if (!HIST.length || ST.busy || !G) return;
    if (window.GameReview && window.GameReview.reset) window.GameReview.reset();
    if (G.winner >= 0 && !ST.ended) return;
    var prev = HIST.pop();
    if (!prev) return;
    G = prev;
    if (PRE.mode === 'ai' && G.turn === 1 && HIST.length) {
      var prev2 = HIST.pop();
      if (prev2) G = prev2;
    }
    ST.sel = -1; ST.pair = -1; ST.lands = []; ST.hint = null; ST.ended = false;
    $('sheetEnd').classList.add('hide');
    renderAll();
    beep('tick');
    if (PRE.hint) scheduleHint(60);
  }

  /* ---------------- 확대 ---------------- */
  function toggleZoom() {
    var w = document.getElementById('boardwrap');
    if (!w) return;
    var on = w.classList.toggle('zoom');
    var btn = $('btnZoom');
    btn.textContent = on ? '⤡' : '⤢';
    btn.setAttribute('aria-label', on ? t('zoomOn') : t('zoom'));
    btn.classList.toggle('on', on);
    if (on) {
      try { w.scrollLeft = Math.max(0, (432 - w.clientWidth) / 2); } catch (e) {}
      toast(t('zoomHint'));
    } else { try { w.scrollLeft = 0; } catch (e) {} }
    beep('tick');
  }

  /* ---------------- 힌트 (상시 ON/OFF 토글) ----------------
     켜 두면 내 차례마다 추천 수를 자동으로 계산해 보여주고, 끄면 즉시 지운다. */
  var hintTimer = 0;
  function syncHintBtn() {
    var b = $('btnHint'); if (!b) return;
    b.setAttribute('aria-pressed', PRE.hint ? 'true' : 'false');
    b.classList.toggle('on', !!PRE.hint);
  }
  function hintMyTurn() {
    if (!G || G.winner >= 0 || ST.busy || ST.ended) return false;
    if (PRE.mode === 'ai') return G.turn === 0;
    return true;
  }
  function scheduleHint(delay) {
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    if (!PRE.hint) return;
    hintTimer = setTimeout(function () {
      hintTimer = 0;
      if (!PRE.hint || !hintMyTurn()) return;
      applyHint(false);
    }, delay == null ? 60 : delay);
  }
  function toggleHint() {
    if (PRE.hint) {
      PRE.hint = false; put('so.hint', '0');
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
      ST.hint = null;
      syncHintBtn(); renderAll(); beep('tick');
      toast(t('hintOff'));
      return;
    }
    PRE.hint = true; put('so.hint', '1');
    syncHintBtn(); beep('tick');
    if (hintMyTurn()) { applyHint(false); }
    toast(t('hintOn'));
  }
  function applyHint(showToast) {
    if (!G || G.winner >= 0) return;
    var act = E.aiChoose(G, 2, Math.random);
    if (!act) return;
    var reason = E.moveReason(G, act);
    ST.hint = { act: act, reason: reason };
    renderAll();
    if (showToast) beep('tick');
  }
  function useHint() {
    if (!myTurn()) { toast(t('toastTurn')); return; }
    if (!ST.hint) { applyHint(true); return; }
    var a = ST.hint.act;
    if (a.t === 'place') { ST.act = 'place'; ST.sel = -1; ST.pair = -1; ST.lands = []; }
    else {
      ST.act = 'merge';
      ST.sel = Math.min(a.a, a.b); ST.pair = Math.max(a.a, a.b);
      ST.lands = E.landings(G, ST.sel, ST.pair);
    }
    beep('tick');
    renderAll();
  }

  /* ---------------- 결과 ---------------- */
  function endGame() {
    if (!G || G.winner < 0) return;
    ST.ended = true;
    renderAll();
    var win = G.winner;
    var title, why;
    if (win === 2) title = t('resultLose');
    else if (PRE.mode === '2p') title = win === 0 ? t('winP1') : t('winP2');
    else title = win === 0 ? t('resultWin') : t('resultLose');
    why = G.reason === 'line5' ? t('whyLine5') : G.reason === 'citadel' ? t('whyCitadel') : t('whyScore');
    $('endTitle').textContent = title;
    $('endWhy').textContent = why;
    $('endTurnN').textContent = String(G.ply);
    $('endScore').textContent = E.count(G, 0).value + ':' + E.count(G, 1).value;
    $('endCap').textContent = G.caps[0] + ':' + G.caps[1];
    $('endMark').innerHTML = win === 1 && PRE.mode === 'ai'
      ? '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 46h40l3-24-11 7-12-14-12 14-11-7z" fill="var(--dim)" opacity=".8"/><rect x="14" y="48" width="36" height="6" rx="3" fill="var(--dim)" opacity=".8"/></svg>'
      : '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6l6.6 13.4L53 21.8 42.5 32 45 47l-13-7-13 7 2.5-15L11 21.8l14.4-2.4z" fill="var(--gold)"/><circle cx="32" cy="30" r="3.2" fill="var(--panel)"/></svg>';
    // 전적 반영(AI 대전만)
    if (PRE.mode === 'ai') {
      if (win === 0) REC.w++; else REC.l++;
      put('so.rec', JSON.stringify(REC));
      renderRec();
    }
    beep(win === 0 || PRE.mode === '2p' ? 'win' : 'lose');
    setTimeout(function () { $('sheetEnd').classList.remove('hide'); }, 120);
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bind() {
    // 홈
    var sd = $('segDiff').querySelectorAll('button');
    for (var i = 0; i < sd.length; i++) {
      sd[i].addEventListener('click', function () {
        PRE.diff = +this.getAttribute('data-d'); put('so.diff', String(PRE.diff)); updateHome(); beep('tick');
      });
    }
    var sm = $('segMode').querySelectorAll('button');
    for (var j = 0; j < sm.length; j++) {
      sm[j].addEventListener('click', function () {
        PRE.mode = this.getAttribute('data-m'); put('so.mode', PRE.mode); updateHome(); beep('tick');
      });
    }
    var sl = $('segLang').querySelectorAll('button');
    for (var k = 0; k < sl.length; k++) {
      sl[k].addEventListener('click', function () {
        PRE.lang = this.getAttribute('data-l'); put('so.lang', PRE.lang); applyLang(); beep('tick');
      });
    }
    $('btnPlay').addEventListener('click', function () { audio(); newGame(); });
    $('btnRules').addEventListener('click', function () { $('sheetRules').classList.remove('hide'); });
    $('btnRulesClose').addEventListener('click', function () { $('sheetRules').classList.add('hide'); });
    $('sheetRules').addEventListener('click', function (ev) { if (ev.target === this) this.classList.add('hide'); });
    $('btnSound').addEventListener('click', function () {
      PRE.sound = !PRE.sound; put('so.sound', PRE.sound ? '1' : '0');
      $('btnSound').setAttribute('aria-label', PRE.sound ? t('soundOn') : t('soundOff'));
      $('btnSound').style.opacity = PRE.sound ? '1' : '.45';
      if (PRE.sound) beep('tick');
    });
    $('btnTheme').addEventListener('click', function () {
      PRE.theme = PRE.theme === 'dark' ? 'light' : 'dark'; put('so.theme', PRE.theme); applyTheme(); beep('tick');
    });
    // 대전
    $('btnHint').addEventListener('click', toggleHint);
    $('btnZoom').addEventListener('click', toggleZoom);
    $('btnUndo').addEventListener('click', undo);
    $('btnQuit').addEventListener('click', function () {
      var now = Date.now();
      if (now - ST.quitAt < 2500) { goHome(); return; }
      ST.quitAt = now;
      toast(t('quitConfirm'));
      setTimeout(function () { ST.quitAt = 0; }, 2600);
    });
    var tabs = $('segAct').querySelectorAll('button');
    for (var m = 0; m < tabs.length; m++) {
      tabs[m].addEventListener('click', function () {
        if (!myTurn()) { toast(t('toastTurn')); return; }
        setAct(this.getAttribute('data-a')); beep('tick');
      });
    }
    $('btnCancel').addEventListener('click', function () { setAct(ST.act); });
    $('hintBar').addEventListener('click', function () { if (ST.hint) useHint(); });
    $('btnAgain').addEventListener('click', function () { $('sheetEnd').classList.add('hide'); newGame(); });
    $('btnHome').addEventListener('click', function () { $('sheetEnd').classList.add('hide'); goHome(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && G && !ST.ended) renderAll(); });
  }

  /* ---------------- 시작 ---------------- */
  function boot() {
    readPrefs();
    applyTheme();
    buildFigures();
    buildBoard();
    bind();
    applyLang();
    $('btnSound').style.opacity = PRE.sound ? '1' : '.45';
    syncHintBtn();
    armAudio();
    updateHome();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // 디버그/검증용(읽기 전용 노출)
  self.StackOmokApp = {
    state: function () { return G; }, prefs: function () { return PRE; },
    newGame: newGame, goHome: goHome, hint: function () { applyHint(false); return ST.hint; },
    toggleHint: toggleHint, scheduleHint: scheduleHint,
    setGame: function (g) { G = g; ST.busy = false; ST.ended = false; ST.sel = -1; ST.pair = -1; ST.lands = []; ST.hint = null; },
    render: function () { renderAll(); },
    act: function (a) { doAction(a); },
    hintAct: function (act) { if (!act) return; if (act.t === 'place') { ST.act = 'place'; ST.sel = -1; ST.pair = -1; ST.lands = []; ST.hint = { act: act, reason: E.moveReason(G, act) }; } else { ST.act = 'merge'; ST.sel = Math.min(act.a, act.b); ST.pair = Math.max(act.a, act.b); ST.lands = E.landings(G, ST.sel, ST.pair); ST.hint = { act: act, reason: E.moveReason(G, act) }; } renderAll(); },
    clearEnded: function () { ST.ended = false; }
  };

/* ── 하단 ⚙️ 화면 설정 연결(2026-12-17): 앱이 이미 쓰는 버튼·저장키를 그대로 쓴다 ── */
window.__PU_APP = {
  getLang: function () {
    var b = document.querySelector('#segLang button[aria-pressed="true"]');
    return b ? b.getAttribute('data-l') : (window.__CF ? __CF.CFG.lang : (window.__SO ? __SO.PRE.lang : 'ko'));
  },
  setLang: function (l) {
    var b = document.querySelector('#segLang button[data-l="' + l + '"]');
    if (b) b.click();
  },
  getTheme: function () { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; },
  setTheme: function (t) {
    if (this.getTheme() === t) return;
    var b = document.getElementById('btnTheme');
    if (b) b.click();
  }
};
window.__puHomeVisible = function () {
  var g = document.getElementById('scGame');
  return !g || g.classList.contains('hide');
};
})();
