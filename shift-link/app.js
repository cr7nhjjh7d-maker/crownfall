/* =====================================================================
   ShiftLink — 화면 · 입력 · 애니메이션 · 사운드
   규칙은 engine-shiftlink.js, 문장은 i18n.js. 이 파일은 껍데기만 담당한다.
   ===================================================================== */
(function () {
  'use strict';
  var E = window.ShiftLinkEngine, I = window.SLI18N;
  var HUMAN = 0, AI_P = 1;
  var N = 6;

  /* ---------------- 저장 ---------------- */
  function LS(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) { localStorage.removeItem(k); return null; }
      localStorage.setItem(k, v); return v;
    } catch (e) { return null; }
  }
  var CFG = {
    lang: I.norm(LS('sl.lang')) || I.norm(navigator.language || '') || 'ko',
    theme: LS('sl.theme') || 'dark',
    sound: LS('sl.sound') !== '0',
    diff: parseInt(LS('sl.diff') || '1', 10),
    mode: LS('sl.mode') || 'ai',
    obs: LS('sl.obs') === '1',
    hint: LS('sl.hint') === '1'
  };
  if (CFG.diff !== 0 && CFG.diff !== 1 && CFG.diff !== 2) CFG.diff = 1;

  /* ---------------- 사운드 (AudioContext 없으면 조용히) ----------------
     iOS는 백그라운드·화면 잠금 뒤 AudioContext를 'interrupted'/'suspended'/'closed'로 만든다.
     복귀(visibilitychange·pageshow·focus)와 첫 터치(touchstart·pointerdown·click)에서 상태를 확인해
     resume 실패·'interrupted'/'closed'면 컨텍스트를 새로 만들어 1샘플 무음 버퍼로 잠금을 다시 푼다. */
  var actx = null, audioArmed = false;
  function newAC() {
    try { var C = window.AudioContext || window.webkitAudioContext; return C ? new C() : null; } catch (e) { return null; }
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
  function callResume(c, ok, fail) {
    if (!c || !c.resume) { if (fail) fail(); return; }
    try {
      var p = c.resume();
      if (p && typeof p.then === 'function') p.then(function () { if (ok) ok(); }, function () { if (fail) fail(); });
      else if (ok) ok();
    } catch (e) { if (fail) fail(); }
  }
  function rebuildAudio() {
    var old = actx;
    actx = null;
    try { if (old && old.close) { var cp = old.close(); if (cp && typeof cp.catch === 'function') cp.catch(function () { }); } } catch (e) { }
    actx = newAC();
    if (!actx) return null;
    silentPing(actx);
    callResume(actx, function () { }, function () { });
    return actx;
  }
  function reviveAudio(gesture) {
    try {
      if (!actx) {
        if (!gesture || !CFG.sound) return;
        actx = newAC();
        if (!actx) return;
        silentPing(actx);
        callResume(actx, function () { }, function () { });
        return;
      }
      var st = actx.state;
      if (!st || st === 'running') return;
      if (st === 'interrupted' || st === 'closed') { rebuildAudio(); return; }
      var cur = actx;
      callResume(cur, function () {
        if (actx === cur && actx.state && actx.state !== 'running') rebuildAudio();
      }, function () { rebuildAudio(); });
      if (gesture) silentPing(cur);
    } catch (e) { }
  }
  function playTone(freq, dur, type, vol, delay) {
    if (!actx) return;
    try {
      var t0 = actx.currentTime + (delay || 0);
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* 무시 */ }
  }
  function tone(freq, dur, type, vol, delay) {
    if (!CFG.sound) return;
    try {
      if (!actx) {
        actx = newAC();
        if (!actx) return;
        silentPing(actx);
      }
      var st = actx.state;
      if (st && st !== 'running') {
        if (st === 'interrupted' || st === 'closed') {
          if (!rebuildAudio()) return;
          playTone(freq, dur, type, vol, delay);
          return;
        }
        var cur = actx, done = false;
        callResume(cur, function () {
          if (done) return; done = true;
          if (actx === cur && actx.state && actx.state !== 'running') rebuildAudio();
          playTone(freq, dur, type, vol, delay);
        }, function () {
          if (done) return; done = true;
          rebuildAudio();
          playTone(freq, dur, type, vol, delay);
        });
        return;
      }
      playTone(freq, dur, type, vol, delay);
    } catch (e) { /* 무시 */ }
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
      window.addEventListener('pageshow', onAudioReturn, false);
      window.addEventListener('focus', onAudioReturn, false);
    } catch (e) { }
  }
  function sfx(kind) {
    if (!CFG.sound) return;
    if (kind === 'tap') tone(720, 0.035, 'sine', 0.04);
    else if (kind === 'place') { tone(430, 0.075, 'triangle', 0.10); tone(620, 0.055, 'sine', 0.05, 0.02); }
    else if (kind === 'slide') { tone(280, 0.13, 'sine', 0.10); tone(360, 0.10, 'sine', 0.05, 0.04); }
    else if (kind === 'drop') { tone(190, 0.16, 'sawtooth', 0.06); tone(120, 0.2, 'sine', 0.07, 0.04); }
    else if (kind === 'deny') tone(150, 0.08, 'square', 0.05);
    else if (kind === 'win') { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.10, i * 0.085); }); }
    else if (kind === 'lose') { [392, 330, 262].forEach(function (f, i) { tone(f, 0.28, 'sine', 0.09, i * 0.11); }); }
  }

  /* ---------------- 자체 SVG 기물 ---------------- */
  function stoneSVG(p, sizeCls) {
    var c = p === 0 ? 'var(--c1)' : 'var(--c2)';
    var id = p === 0 ? 'sa' : 'sb';
    if (p === 0) {
      return '<svg class="stone ' + (sizeCls || '') + '" viewBox="0 0 40 40" aria-hidden="true">' +
        '<defs><radialGradient id="' + id + '" cx="38%" cy="30%" r="78%">' +
        '<stop offset="0" stop-color="#C9FBFF"/><stop offset="52%" stop-color="' + c + '"/><stop offset="100%" stop-color="#0C6C80"/></radialGradient></defs>' +
        '<circle cx="20" cy="20" r="16.2" fill="url(#' + id + ')"/>' +
        '<circle cx="20" cy="20" r="16.2" fill="none" stroke="#EAFEFF" stroke-opacity=".35" stroke-width="1.1"/>' +
        '<rect x="9.4" y="16.6" width="21.2" height="6.8" rx="3.4" fill="#04202B" opacity=".62"/>' +
        '<circle cx="14.4" cy="13.2" r="2.6" fill="#FFFFFF" opacity=".55"/></svg>';
    }
    return '<svg class="stone ' + (sizeCls || '') + '" viewBox="0 0 40 40" aria-hidden="true">' +
      '<defs><radialGradient id="' + id + '" cx="38%" cy="30%" r="78%">' +
      '<stop offset="0" stop-color="#FFD7DE"/><stop offset="52%" stop-color="' + c + '"/><stop offset="100%" stop-color="#8B1636"/></radialGradient></defs>' +
      '<path d="M20 3.6 L36.4 20 L20 36.4 L3.6 20 Z" fill="url(#' + id + ')"/>' +
      '<path d="M20 3.6 L36.4 20 L20 36.4 L3.6 20 Z" fill="none" stroke="#FFEFF3" stroke-opacity=".32" stroke-width="1.1"/>' +
      '<rect x="16.6" y="9.4" width="6.8" height="21.2" rx="3.4" fill="#2B0410" opacity=".55"/>' +
      '<circle cx="13.6" cy="12.8" r="2.4" fill="#FFFFFF" opacity=".5"/></svg>';
  }

  /* 3컷 그림 튜토리얼 — 4×4 미니 보드 */
  function cutFig(kind) {
    kind = parseInt(kind, 10) || 1;
    var K = 4, C = 15, G = 2, P = 3, W = K * C + (K - 1) * G + P * 2;
    var o = ['<svg viewBox="0 0 ' + W + ' ' + W + '" aria-hidden="true">'];
    o.push('<defs>' +
      '<radialGradient id="cg1' + kind + '" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#C9FBFF"/><stop offset="55%" stop-color="#35E0F0"/><stop offset="100%" stop-color="#0C6C80"/></radialGradient>' +
      '<radialGradient id="cg2' + kind + '" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#FFD7DE"/><stop offset="55%" stop-color="#FF6E8E"/><stop offset="100%" stop-color="#8B1636"/></radialGradient>' +
      '</defs>');
    function X(i) { return P + i * (C + G); }
    for (var y = 0; y < K; y++) {
      for (var x = 0; x < K; x++) {
        o.push('<rect x="' + X(x) + '" y="' + X(y) + '" width="' + C + '" height="' + C + '" rx="4" fill="var(--cell)" stroke="var(--cellb)"/>');
      }
    }
    function stone(cx, cy, p, r) {
      var d = (r || 6.1);
      if (p === 0) return '<circle cx="' + cx + '" cy="' + cy + '" r="' + d + '" fill="url(#cg1' + kind + ')"/>' +
        '<rect x="' + (cx - d * 0.66) + '" y="' + (cy - d * 0.21) + '" width="' + (d * 1.32) + '" height="' + (d * 0.42) + '" rx="' + (d * 0.21) + '" fill="#04202B" opacity=".55"/>';
      return '<path d="M' + cx + ' ' + (cy - d) + ' L' + (cx + d) + ' ' + cy + ' L' + cx + ' ' + (cy + d) + ' L' + (cx - d) + ' ' + cy + ' Z" fill="url(#cg2' + kind + ')"/>';
    }
    var mid = function (i) { return X(i) + C / 2; };

    if (kind === 1) {
      /* 빈 칸에 돌이 내려앉는 그림 */
      o.push('<rect x="' + X(1) + '" y="' + X(1) + '" width="' + C + '" height="' + C + '" rx="4" fill="var(--c1)" opacity=".16" stroke="var(--c1)" stroke-dasharray="3 2.4" stroke-width="1.2"/>');
      o.push(stone(mid(1), mid(1), 0));
      o.push('<path d="M' + mid(1) + ' ' + (X(0) + 2) + ' V' + (X(1) - 3) + '" stroke="var(--c1)" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>');
      o.push('<path d="M' + (mid(1) - 3) + ' ' + (X(1) - 6) + ' L' + mid(1) + ' ' + (X(1) - 2.4) + ' L' + (mid(1) + 3) + ' ' + (X(1) - 6) + ' Z" fill="var(--c1)" opacity=".9"/>');
      o.push(stone(mid(2), mid(2), 1));
    } else if (kind === 2) {
      /* 한 줄이 옆으로 밀리고, 끝 돌이 빠져나가는 그림 */
      o.push(stone(mid(0), mid(2), 0));
      o.push(stone(mid(1), mid(2), 0));
      o.push(stone(mid(2), mid(2), 1));
      o.push('<rect x="' + X(0) + '" y="' + X(2) + '" width="' + (C * 3 + G * 2) + '" height="' + C + '" rx="4" fill="none" stroke="var(--gold)" stroke-width="1.2" opacity=".75"/>');
      o.push('<path d="M' + (X(3) + 2) + ' ' + mid(2) + ' h' + (C * 0.75) + '" stroke="var(--gold)" stroke-width="2" stroke-linecap="round"/>');
      o.push('<path d="M' + (X(3) + C * 0.95) + ' ' + (mid(2) - 3.4) + ' L' + (X(3) + C * 1.35) + ' ' + mid(2) + ' L' + (X(3) + C * 0.95) + ' ' + (mid(2) + 3.4) + ' Z" fill="var(--gold)"/>');
      o.push('<g opacity=".45">' + stone(X(3) + C * 1.55, mid(2), 1, 4.6) + '</g>');
      o.push(stone(mid(2), mid(0), 1));
    } else {
      /* 4개 연결 + 승리 표시 */
      o.push('<rect x="' + (X(0) - 1) + '" y="' + (mid(2) - 5) + '" width="' + (C * 4 + G * 3 + 2) + '" height="10" rx="5" fill="var(--gold)" opacity=".18"/>');
      for (var i = 0; i < 4; i++) o.push(stone(mid(i), mid(2), 0));
      o.push('<path d="M' + (X(0) + 4) + ' ' + mid(2) + ' H' + (X(3) + C - 4) + '" stroke="var(--gold)" stroke-width="2.2" stroke-linecap="round" opacity=".95"/>');
      o.push(stone(mid(1), mid(0), 1));
      o.push(stone(mid(2), mid(1), 1));
      o.push('<path d="M' + (W - 13) + ' ' + (W - 15) + ' l3.4 3.4 l5.6 -6.6" fill="none" stroke="var(--c1)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>');
    }
    o.push('</svg>');
    return o.join('');
  }

  /* ---------------- DOM 도우미 ---------------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }

  /* ---------------- 상태 ---------------- */
  var UI = {
    game: null, mode: 'ai', busy: false,
    hint: null, undo: [], winCells: null, aiTimer: null, lastPlaceCell: -1,
    toastTimer: null, movedFrom: null
  };

  function T(k) { return I.t(CFG.lang, k); }

  /* ---------------- i18n 적용 ---------------- */
  function applyI18n() {
    document.documentElement.lang = CFG.lang;
    document.title = T('title');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = T(nodes[i].getAttribute('data-i18n'));
    var bt = document.querySelector('.bt b');
    if (bt) bt.textContent = T('title');
    var bs = document.querySelector('.bt i');
    if (bs) bs.textContent = T('sub');
    if ($('btnRules')) $('btnRules').setAttribute('aria-label', T('rules'));
    if ($('btnRules2')) $('btnRules2').setAttribute('aria-label', T('rules'));
    if ($('btnHint')) $('btnHint').setAttribute('aria-label', T('hint'));
    syncHintBtn();
    if ($('btnUndo')) $('btnUndo').setAttribute('aria-label', T('undo'));
    if ($('btnSound')) $('btnSound').setAttribute('aria-label', T('sound'));
    if ($('btnQuit')) $('btnQuit').setAttribute('aria-label', T('home'));
    if ($('btnTheme')) $('btnTheme').setAttribute('aria-label', CFG.theme === 'dark' ? T('light') : T('dark'));
    if ($('board')) $('board').setAttribute('aria-label', T('a11yBoard'));
    var dirs = { u: '↑', l: '←', r: '→', d: '↓' };
    var arws = document.querySelectorAll('.arw');
    for (var k = 0; k < arws.length; k++) arws[k].setAttribute('aria-label', T('a11yArrow') + ' ' + (dirs[arws[k].getAttribute('data-dir')] || ''));

    /* 언어 세그먼트 */
    [[$('segLang'), 0], [$('segLang2'), 1]].forEach(function (pair) {
      var box = pair[0]; if (!box) return;
      if (!box.children.length) {
        I.LANGS.forEach(function (l) {
          var b = el('button', '', l === 'ko' ? 'KO' : (l === 'en' ? 'EN' : (l === 'ja' ? '日本語' : '中文')));
          b.setAttribute('data-l', l);
          box.appendChild(b);
        });
      }
      if (!box.getAttribute('data-bound')) {
        box.setAttribute('data-bound', '1');
        box.addEventListener('click', function (ev) {
          var t = ev.target && ev.target.closest ? ev.target.closest('button[data-l]') : null;
          if (t) setLang(t.getAttribute('data-l'));
        });
      }
      for (var j = 0; j < box.children.length; j++) {
        box.children[j].setAttribute('aria-pressed', box.children[j].getAttribute('data-l') === CFG.lang ? 'true' : 'false');
      }
    });

    /* 규칙 */
    var rl = $('rulesList'); rl.innerHTML = '';
    (T('rulesBody') || []).forEach(function (line) { rl.appendChild(el('li', '', line)); });

    /* 3컷 */
    var figs = document.querySelectorAll('.cut figure');
    for (var f = 0; f < figs.length; f++) figs[f].innerHTML = cutFig(figs[f].getAttribute('data-cut'));

    /* 온보딩 */
    var obs = $('obsSteps'); obs.innerHTML = '';
    [['1', 'cut1t', 'cut1d'], ['2', 'cut2t', 'cut2d'], ['3', 'cut3t', 'cut3d']].forEach(function (p) {
      var row = el('div', 'obstep');
      var fg = el('figure'); fg.innerHTML = cutFig(p[0]);
      var tx = el('div', 'tx');
      tx.appendChild(el('b', '', T(p[1])));
      tx.appendChild(el('span', '', T(p[2])));
      row.appendChild(fg); row.appendChild(tx);
      obs.appendChild(row);
    });

    if (UI.game && UI.game.winner >= 0 && $('sheetEnd') && !$('sheetEnd').classList.contains('hide')) fillResult();
    var tt = $('toast');
    if (tt && UI.toastI18n && !tt.hasAttribute('data-raw') && tt.classList.contains('on')) {
      tt.textContent = (tt.textContent.indexOf('💡') === 0 ? '💡 ' : '') + T(UI.toastI18n);
    }
    /* 난이도/모드 */
    var dbtns = $('segDiff').children;
    for (var d = 0; d < dbtns.length; d++) dbtns[d].setAttribute('aria-pressed', (+dbtns[d].getAttribute('data-d')) === CFG.diff ? 'true' : 'false');
    var mbtns = $('segMode').children;
    for (var m = 0; m < mbtns.length; m++) mbtns[m].setAttribute('aria-pressed', mbtns[m].getAttribute('data-m') === CFG.mode ? 'true' : 'false');
    document.documentElement.setAttribute('data-theme', CFG.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', CFG.theme === 'dark' ? '#070A14' : '#EDF1F9');
    if ($('btnSound')) $('btnSound').style.opacity = CFG.sound ? '1' : '.4';
    if (UI.game) render();
  }

  function setLang(l) {
    CFG.lang = I.norm(l) || 'ko';
    LS('sl.lang', CFG.lang);
    applyI18n();
    try { document.dispatchEvent(new CustomEvent('sl:lang', { detail: CFG.lang })); } catch (e) {}
  }
  function setTheme(t) {
    CFG.theme = t === 'light' ? 'light' : 'dark';
    LS('sl.theme', CFG.theme);
    document.documentElement.setAttribute('data-theme', CFG.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', CFG.theme === 'dark' ? '#070A14' : '#EDF1F9');
    if ($('btnTheme')) $('btnTheme').setAttribute('aria-label', CFG.theme === 'dark' ? T('light') : T('dark'));
  }

  /* ---------------- 화면 전환 ---------------- */
  function show(id) {
    ['scHome', 'scGame'].forEach(function (s) {
      var n = $(s);
      if (n) n.classList.toggle('hide', s !== id);
    });
  }
  function openSheet(id) {
    var s = $(id);
    if (!s) return;
    s.classList.remove('hide');
    requestAnimationFrame(function () { s.classList.add('on'); });
  }
  function closeSheet(id) {
    var s = $(id);
    if (!s) return;
    s.classList.remove('on');
    setTimeout(function () { s.classList.add('hide'); }, 190);
  }

  function placeToast(t) {
    var vs = $('vsStrip'), sc = $('scGame');
    if (vs && sc && !sc.classList.contains('hide')) {
      var r = vs.getBoundingClientRect();
      t.style.top = Math.round(r.bottom + 8) + 'px';
      t.style.bottom = 'auto';
    } else {
      t.style.top = 'auto';
      t.style.bottom = 'calc(96px + env(safe-area-inset-bottom))';
    }
  }
  function toast(msg, ms) {
    var t = $('toast');
    if (!t) return;
    placeToast(t);
    t.textContent = msg;
    t.setAttribute('data-raw', '1');
    t.classList.add('on');
    clearTimeout(UI.toastTimer);
    UI.toastTimer = setTimeout(function () { t.classList.remove('on'); }, ms || 2100);
  }
  /* 언어를 바꾸면 떠 있는 안내도 새 언어로 다시 쓴다 */
  function toastKey(key, ms, prefix) {
    var t = $('toast');
    if (!t) return;
    UI.toastI18n = key || null;
    placeToast(t);
    t.removeAttribute('data-raw');
    t.textContent = (prefix || '') + T(key);
    t.classList.add('on');
    clearTimeout(UI.toastTimer);
    UI.toastTimer = setTimeout(function () { t.classList.remove('on'); }, ms || 2100);
  }

  /* ---------------- 게임 시작 ---------------- */
  function newGame() {
    if (window.GameReview && window.GameReview.reset) window.GameReview.reset();
    if (UI.aiTimer) { clearTimeout(UI.aiTimer); UI.aiTimer = null; }
    UI.mode = CFG.mode;
    UI.busy = false;
    UI.hint = null;
    UI.undo = [];
    UI.winCells = null;
    UI.lastPlaceCell = -1;
    UI.game = E.createGame({
      wrap: 'pool', shiftScope: 'placed', protectPlaced: true, openNoShift: true, maxTurns: 30
    });
    closeSheet('sheetEnd');
    show('scGame');
    render();
    var g = UI.game;
    if (UI.mode === 'ai' && g.turn === AI_P) { aiTurn(); }
    else {
      pushUndo();
      greet();
    }
  }

  function greet() {
    var g = UI.game;
    if (!g || g.winner >= 0) return;
    if (CFG.hint) { scheduleHint(80); return; }
    if (g.turnNo === 0 && g.seq === 0) {
      /* 첫 수: AI 추천 + 이유 (그림 최소화, 한 줄) */
      autoHint();
    } else if (UI.mode === '2p') {
      toastKey(g.turn === 0 ? 'p1Turn' : 'p2Turn', 1500);
    } else if (g.turn === HUMAN) {
      toastKey('toastTurn', 1300);
    }
  }

  /* ---------------- 렌더 ---------------- */
  function cellEl(i) { return document.querySelector('.cell[data-i="' + i + '"]'); }

  function render() {
    var g = UI.game;
    if (!g) return;
    var board = $('board');
    if (!board.children.length) {
      for (var i = 0; i < N * N; i++) {
        var c = el('button', 'cell');
        c.setAttribute('data-i', i);
        c.setAttribute('role', 'gridcell');
        c.setAttribute('type', 'button');
        c.addEventListener('click', onCell);
        board.appendChild(c);
      }
    }
    var myTurn = (UI.mode === '2p') || g.turn === HUMAN;
    var placeable = g.phase === 'place' && g.winner < 0 && myTurn && !UI.busy;
    for (var k = 0; k < N * N; k++) {
      var ce = board.children[k], v = g.board[k];
      ce.className = 'cell';
      ce.innerHTML = '';
      ce.setAttribute('aria-label', T('a11yCell') + ' ' + (Math.floor(k / N) + 1) + '-' + (k % N + 1));
      if (v >= 0) {
        var sv = stoneSVG(v, UI.movedFrom && UI.movedFrom.to === k ? 'slide' : '');
        ce.innerHTML = sv;
      } else if (placeable) {
        ce.classList.add('legal');
      }
      if (UI.hint && UI.hint.place === k && placeable) ce.classList.add('sel');
      if (UI.hint && UI.hint.shift && UI.hint.shift.axis === 'r' && Math.floor(k / N) === UI.hint.shift.idx && g.phase === 'shift' && myTurn) ce.classList.add('lastline');
      if (UI.hint && UI.hint.shift && UI.hint.shift.axis === 'c' && (k % N) === UI.hint.shift.idx && g.phase === 'shift' && myTurn) ce.classList.add('lastline');
      if (UI.winCells && UI.winCells.indexOf(k) >= 0) ce.classList.add('win');
    }

    /* 상단 턴 표시 */
    var dot = $('turnDot'), txt = $('turnTxt');
    var isMy = UI.mode === '2p' ? false : g.turn === HUMAN;
    if (dot) dot.className = 'dot' + (g.turn === 1 ? ' p2' : '');
    if (txt) {
      var label;
      if (UI.mode === '2p') label = T(g.turn === 0 ? 'p1Turn' : 'p2Turn');
      else label = g.turn === HUMAN ? T('myTurn') : (T('oppTurn') + ' · ' + T(CFG.diff === 0 ? 'diff0' : CFG.diff === 2 ? 'diff2' : 'diff1'));
      txt.textContent = label;
    }
    if ($('turnLabel')) $('turnLabel').textContent = (g.turnNo + 1) + '/' + g.opts.maxTurns;
    if ($('st1')) $('st1').className = g.phase === 'place' ? 'on' : 'done';
    if ($('st2')) $('st2').className = g.phase === 'shift' ? 'on' : '';

    /* 점수: 최장 연결 + 이름 */
    if ($('scBest1')) $('scBest1').textContent = E.longestRun(g.board, 0);
    if ($('scBest2')) $('scBest2').textContent = E.longestRun(g.board, 1);
    var p1name = UI.mode === '2p' ? T('p1') : T('you');
    var p2name = UI.mode === '2p' ? T('p2') : (T('ai') + ' · ' + T(CFG.diff === 0 ? 'diff0' : CFG.diff === 2 ? 'diff2' : 'diff1'));
    if ($('nm1')) $('nm1').textContent = p1name;
    if ($('nm2')) $('nm2').textContent = p2name;
    var cards = document.querySelectorAll('.pcard');
    if (cards.length === 2) {
      cards[0].classList.toggle('on', g.turn === 0 && g.winner < 0);
      cards[1].classList.toggle('on', g.turn === 1 && g.winner < 0);
    }

    /* 독 */
    var arrows = $('arrows'), msg = $('dockMsg');
    if (g.phase === 'shift' && g.winner < 0 && myTurn && !UI.busy) {
      arrows.classList.remove('off');
      msg.textContent = T('hintShift');
      msg.className = 'dockmsg act';
      updateArrows();
    } else {
      arrows.classList.add('off');
      msg.textContent = g.winner >= 0 ? '' : (myTurn ? T('hintPlace') : '');
      msg.className = 'dockmsg';
    }
    if ($('btnUndo')) $('btnUndo').style.opacity = UI.undo.length ? '1' : '.35';
  }

  function dirToShift(dir, cell) {
    var r = Math.floor(cell / N), c = cell % N;
    if (dir === 'l') return { axis: 'r', idx: r, d: -1 };
    if (dir === 'r') return { axis: 'r', idx: r, d: 1 };
    if (dir === 'u') return { axis: 'c', idx: c, d: -1 };
    return { axis: 'c', idx: c, d: 1 };
  }

  function shiftState(sh) {
    var g = UI.game;
    if (E.isForbidden(g, sh.axis, sh.idx, sh.d)) return 'forbidden';
    var lp = g.lastPlace;
    if (lp == null) return 'ok';
    var r = Math.floor(lp / N), c = lp % N;
    if (g.opts.protectPlaced && g.opts.wrap === 'pool') {
      if (sh.axis === 'r' && sh.idx === r && ((sh.d < 0 && c === 0) || (sh.d > 0 && c === N - 1))) return 'edge';
      if (sh.axis === 'c' && sh.idx === c && ((sh.d < 0 && r === 0) || (sh.d > 0 && r === N - 1))) return 'edge';
    }
    return 'ok';
  }

  function updateArrows() {
    var g = UI.game, lp = g.lastPlace;
    var arws = document.querySelectorAll('.arw');
    for (var i = 0; i < arws.length; i++) {
      var dir = arws[i].getAttribute('data-dir');
      var sh = lp == null ? null : dirToShift(dir, lp);
      var st = sh ? shiftState(sh) : 'ok';
      var bad = st !== 'ok';
      arws[i].classList.toggle('primary', !bad);
      arws[i].setAttribute('aria-disabled', bad ? 'true' : 'false');
      arws[i].style.pointerEvents = 'auto';
      arws[i].innerHTML = arrowSVG(dir, !bad);
    }
  }

  function arrowSVG(dir, ok) {
    var paths = {
      u: 'M12 4.5 L19 13.5 H14.6 V20 H9.4 V13.5 H5 Z',
      l: 'M4.5 12 L13.5 5 V9.4 H20 V14.6 H13.5 V19 Z',
      r: 'M19.5 12 L10.5 19 V14.6 H4 V9.4 H10.5 V5 Z',
      d: 'M12 19.5 L5 10.5 H9.4 V4 H14.6 V10.5 H19 Z'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[dir] + '"/></svg>';
  }

  /* ---------------- 입력: 칸 ---------------- */
  function onCell(ev) {
    var g = UI.game;
    if (!g || g.winner >= 0 || UI.busy) return;
    if (UI.mode === 'ai' && g.turn !== HUMAN) return;
    var i = parseInt(ev.currentTarget.getAttribute('data-i'), 10);
    if (g.phase === 'shift') {
      toastKey('hintShift', 1200);
      sfx('deny');
      return;
    }
    if (g.board[i] !== E.EMPTY) { sfx('deny'); return; }
    UI.hint = null;
    placeAt(i);
  }

  function placeAt(i) {
    var g = UI.game;
    var r = E.applyAction(g, { t: 'place', i: i });
    if (!r.ok) { sfx('deny'); return; }
    UI.lastPlaceCell = i;
    sfx('place');
    render();
    var st = cellEl(i);
    if (st && st.firstChild) st.firstChild.classList.add('pop');
    if (r.skipped) {
      /* 첫 수는 놓기만 */
      toastKey('toastFirst', 1700);
      afterTurn(true);
      return;
    }
    if (g.phase === 'shift') {
      render();
      updateArrows();
      if (CFG.hint) scheduleHint(40);
      if (UI.mode === 'ai' && g.turn !== HUMAN) scheduleAI();
    } else if (CFG.hint) {
      scheduleHint(40);
    }
  }

  /* ---------------- 입력: 밀기 ---------------- */
  function onArrow(ev) {
    var g = UI.game;
    if (!g || g.winner >= 0 || UI.busy) return;
    if (UI.mode === 'ai' && g.turn !== HUMAN) return;
    if (g.phase !== 'shift' || g.lastPlace == null) return;
    var dir = ev.currentTarget.getAttribute('data-dir');
    var sh = dirToShift(dir, g.lastPlace);
    var st = shiftState(sh);
    if (st === 'forbidden') { sfx('deny'); toastKey('toastForbidden', 1800); return; }
    if (st === 'edge') { sfx('deny'); toastKey('toastEdge', 1800); return; }
    UI.hint = null;
    doShift(sh);
  }

  function trail(axis, idx, d) {
    /* 밀려서 이동하는 칸 목록 + 판 밖으로 나가는 칸 */
    var moves = [], drop = [];
    for (var k = 0; k < N; k++) {
      if (axis === 'r') {
        var nc = k + d;
        if (nc < 0 || nc >= N) drop.push(idx * N + k); else moves.push({ from: idx * N + k, to: idx * N + nc });
      } else {
        var nr = k + d;
        if (nr < 0 || nr >= N) drop.push(k * N + idx); else moves.push({ from: k * N + idx, to: nr * N + idx });
      }
    }
    return { moves: moves, drop: drop };
  }

  function doShift(sh) {
    var g = UI.game;
    var mover = g.turn;
    var before = g.board.slice();
    var tr = trail(sh.axis, sh.idx, sh.d);
    var res = E.applyAction(g, { t: 'shift', axis: sh.axis, idx: sh.idx, d: sh.d });
    if (!res.ok) { sfx('deny'); return; }
    sfx('slide');
    /* 이동 애니메이션용 정보 */
    var moving = [];
    for (var i = 0; i < tr.moves.length; i++) {
      var m = tr.moves[i];
      if (before[m.from] >= 0) moving.push({ from: m.from, to: m.to });
    }
    var drops = [];
    for (var j = 0; j < tr.drop.length; j++) if (before[tr.drop[j]] >= 0) drops.push({ cell: tr.drop[j], p: before[tr.drop[j]] });
    var fromCells = {};
    moving.forEach(function (m) { fromCells[m.to] = m.from; });
    UI.movedFrom = null;
    render();
    animateShift(moving, drops, sh);

    if (drops.length) {
      var mine = drops.some(function (x) { return x.p === (UI.mode === 'ai' ? HUMAN : mover); });
      var theirs = drops.some(function (x) { return x.p !== (UI.mode === 'ai' ? HUMAN : mover); });
      setTimeout(function () { sfx('drop'); }, 120);
      if (theirs) toastKey('toastOpp', 1500);
      else if (mine) toastKey('toastMine', 1500);
    }
    if (g.winner >= 0) { finish(); return; }
    afterTurn(false);
  }

  function animateShift(moving, drops, sh) {
    var board = $('board');
    if (!board) return;
    requestAnimationFrame(function () {
      moving.forEach(function (m) {
        var to = cellEl(m.to), from = cellEl(m.from);
        if (!to || !from || !to.firstChild) return;
        var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
        var sx = a.left - b.left, sy = a.top - b.top;
        var st = to.firstChild;
        st.style.transition = 'transform .21s cubic-bezier(.25,.8,.25,1)';
        st.style.transform = 'translate(' + sx + 'px,' + sy + 'px)';
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { st.style.transform = ''; });
        });
      });
      drops.forEach(function (d) {
        var c = cellEl(d.cell);
        if (!c) return;
        var r = c.getBoundingClientRect(), br = board.getBoundingClientRect();
        var fly = document.createElement('div');
        fly.className = 'flyer';
        fly.style.cssText = 'position:absolute;width:' + (r.width * 0.76) + 'px;height:' + (r.width * 0.76) + 'px;' +
          'left:' + (r.left - br.left + r.width * 0.12) + 'px;top:' + (r.top - br.top + r.width * 0.12) + 'px;' +
          'pointer-events:none;transition:transform .34s ease-out, opacity .34s ease-out;z-index:5;';
        fly.innerHTML = stoneSVG(d.p);
        board.appendChild(fly);
        var dx = (sh.axis === 'r' ? sh.d : 0) * 46, dy = (sh.axis === 'c' ? sh.d : 0) * 46;
        requestAnimationFrame(function () {
          fly.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.7) rotate(' + (sh.d > 0 ? 25 : -25) + 'deg)';
          fly.style.opacity = '0';
        });
        setTimeout(function () { if (fly.parentNode) fly.parentNode.removeChild(fly); }, 420);
      });
    });
  }

  /* ---------------- 턴 넘김 / AI ---------------- */
  function afterTurn(skipped) {
    var g = UI.game;
    render();
    if (g.winner >= 0) { finish(); return; }
    if (UI.mode === 'ai') {
      if (g.turn === AI_P) { scheduleAI(); }
      else { pushUndo(); if (!skipped) { /* 인간 차례 */ } }
    } else {
      pushUndo();
      toastKey(g.turn === 0 ? 'p1Turn' : 'p2Turn', 1200);
    }
    if (CFG.hint && hintMyTurn(g)) scheduleHint(60);
  }

  function scheduleAI() {
    var g = UI.game;
    if (!g || g.winner >= 0) return;
    UI.busy = true;
    render();
    if (UI.aiTimer) clearTimeout(UI.aiTimer);
    UI.aiTimer = setTimeout(function () {
      if (!UI.game || UI.game.winner >= 0) { UI.busy = false; return; }
      var mv = E.chooseTurn(UI.game, CFG.diff, Math.random);
      if (!mv || !mv.place) { UI.busy = false; return; }
      var r = E.applyAction(UI.game, mv.place);
      if (!r.ok) { UI.busy = false; render(); return; }
      UI.lastPlaceCell = mv.place.i;
      sfx('place');
      render();
      var ce = cellEl(mv.place.i);
      if (ce && ce.firstChild) ce.firstChild.classList.add('pop');
      if (r.skipped) { UI.busy = false; render(); afterTurn(true); return; }
      UI.aiTimer = setTimeout(function () {
        if (!UI.game || UI.game.winner >= 0) { UI.busy = false; return; }
        var sh = { axis: mv.shift.axis, idx: mv.shift.idx, d: mv.shift.d };
        var before = UI.game.board.slice();
        var tr = trail(sh.axis, sh.idx, sh.d);
        var res = E.applyAction(UI.game, { t: 'shift', axis: sh.axis, idx: sh.idx, d: sh.d });
        UI.busy = false;
        if (!res.ok) { render(); return; }
        sfx('slide');
        var moving = [];
        tr.moves.forEach(function (m) { if (before[m.from] >= 0) moving.push(m); });
        var drops = [];
        tr.drop.forEach(function (c) { if (before[c] >= 0) drops.push({ cell: c, p: before[c] }); });
        render();
        animateShift(moving, drops, sh);
        if (UI.game.winner >= 0) { finish(); return; }
        render();
        pushUndo();
        if (CFG.hint) scheduleHint(60);
      }, 520);
    }, 420);
  }

  /* 돌아왔을 때 AI 차례가 멈춰 있으면 이어서 둔다 */
  function resumeAI() {
    var g = UI.game;
    if (!g || g.winner >= 0 || UI.mode !== 'ai' || g.turn !== AI_P) return;
    if (UI.aiTimer) return;
    UI.busy = false;
    if (g.phase === 'shift') {
      var opts = E.legalShifts(g, g.turn), best = null, bs = -1e18;
      for (var i = 0; i < opts.length; i++) {
        var c = E.clone(g);
        E.applyShift(c, opts[i].axis, opts[i].idx, opts[i].d);
        var v = E.evaluate(c, g.turn);
        if (v > bs) { bs = v; best = opts[i]; }
      }
      if (best) { doShift(best); return; }
    }
    scheduleAI();
  }

  /* ---------------- 무르기 ---------------- */
  function snapshot() {
    var g = UI.game;
    return {
      board: g.board.slice(), turn: g.turn, phase: g.phase, turnNo: g.turnNo, seq: g.seq,
      winner: g.winner, reason: g.reason, winCells: g.winCells ? g.winCells.slice() : null,
      lastPlace: g.lastPlace, placedThisTurn: g.placedThisTurn, pool: g.pool.slice(),
      lastShift: g.lastShift ? { axis: g.lastShift.axis, idx: g.lastShift.idx, d: g.lastShift.d, by: g.lastShift.by } : null,
      moves: g.moves.slice()
    };
  }
  function pushUndo() {
    if (!UI.game) return;
    UI.undo.push(snapshot());
    if (UI.undo.length > 24) UI.undo.shift();
    render();
  }
  function doUndo() {
    var g = UI.game;
    if (!g || !UI.undo.length || UI.busy) return;
    if (window.GameReview && window.GameReview.reset) window.GameReview.reset();
    if (UI.aiTimer) { clearTimeout(UI.aiTimer); UI.aiTimer = null; }
    var s = UI.undo.pop();
    g.board = s.board; g.turn = s.turn; g.phase = s.phase; g.turnNo = s.turnNo; g.seq = s.seq;
    g.winner = s.winner; g.reason = s.reason; g.winCells = s.winCells;
    g.lastPlace = s.lastPlace; g.placedThisTurn = s.placedThisTurn; g.pool = s.pool;
    g.lastShift = s.lastShift; g.moves = s.moves;
    UI.busy = false; UI.winCells = null; UI.hint = null;
    sfx('tap');
    closeSheet('sheetEnd');
    render();
    if (CFG.hint) scheduleHint(60);
  }

  /* ---------------- 힌트 ---------------- */
  function explainMove(g, mv) {
    var t = E.clone(g);
    t.turn = g.turn;
    t.board[mv.place.i] = g.turn;
    E.applyShift(t, mv.shift.axis, mv.shift.idx, mv.shift.d);
    if (E.findFour(t.board, g.turn)) return 'hr_win';
    var tr = trail(mv.shift.axis, mv.shift.idx, mv.shift.d);
    for (var i = 0; i < tr.drop.length; i++) if (g.board[tr.drop[i]] === 1 - g.turn) return 'hr_push';
    if (E.threats(t.board, g.turn) >= 2) return 'hr_double';
    if (E.threats(t.board, g.turn) >= 1) return 'hr_three';
    return 'hr_center';
  }

  function autoHint(silent) {
    var g = UI.game;
    if (!g || g.winner >= 0 || UI.busy) return;
    var myTurn = (UI.mode === '2p') || g.turn === HUMAN;
    if (!myTurn) return;
    var mv;
    if (g.phase === 'place') {
      mv = E.chooseTurn(g, 2, Math.random);
      if (!mv || !mv.place) return;
      UI.hint = { place: mv.place.i, shift: mv.shift };
    } else {
      var sh = null, best = -1e18;
      var opts = E.legalShifts(g, g.turn);
      for (var i = 0; i < opts.length; i++) {
        var c = E.clone(g);
        E.applyShift(c, opts[i].axis, opts[i].idx, opts[i].d);
        var v = E.evaluate(c, g.turn);
        if (v > best) { best = v; sh = opts[i]; }
      }
      if (!sh) return;
      UI.hint = { place: null, shift: sh };
      mv = { place: { i: g.lastPlace }, shift: sh };
    }
    render();
    if (!silent) {
      var key = explainMove(g, mv);
      toastKey(key, 3200, '💡 ');
      sfx('tap');
    }
  }

  /* ---------------- 힌트 상시 ON/OFF 토글 ----------------
     켜 두면 내 차례마다 추천 수를 자동으로 계산해 보여주고, 끄면 즉시 지운다. */
  var hintTimer = 0;
  function syncHintBtn() {
    var b = $('btnHint'); if (!b) return;
    b.setAttribute('aria-pressed', CFG.hint ? 'true' : 'false');
    b.classList.toggle('on', !!CFG.hint);
  }
  function hintMyTurn(g) {
    if (!g || g.winner >= 0 || UI.busy) return false;
    return UI.mode === '2p' || g.turn === HUMAN;
  }
  function scheduleHint(delay) {
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    if (!CFG.hint) return;
    hintTimer = setTimeout(function () {
      hintTimer = 0;
      if (!CFG.hint) return;
      var g = UI.game;
      if (!hintMyTurn(g)) return;
      autoHint();
    }, delay == null ? 60 : delay);
  }
  function toggleHint() {
    if (CFG.hint) {
      CFG.hint = false; LS('sl.hint', '0');
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
      UI.hint = null;
      syncHintBtn(); render(); sfx('tap');
      toastKey('hintOff', 1800);
      return;
    }
    CFG.hint = true; LS('sl.hint', '1');
    syncHintBtn(); sfx('tap');
    var g = UI.game;
    if (hintMyTurn(g)) autoHint(false);
    else toastKey('hintOn', 2000);
  }

  /* ---------------- 종료 ---------------- */
  function finish() {
    var g = UI.game;
    if (!g) return;
    UI.winCells = g.winCells;
    UI.busy = false;
    render();
    drawLink(g.winCells);
    var win = (UI.mode === 'ai') ? (g.winner === HUMAN) : true;
    setTimeout(function () {
      fillResult();
      openSheet('sheetEnd');
      sfx(win ? 'win' : 'lose');
    }, 520);
  }

  /* 결과 시트 문구 채우기 — 언어 변경 때도 다시 부른다 */
  function fillResult() {
    var g = UI.game;
    if (!g || g.winner < 0) return;
    var win = (UI.mode === 'ai') ? (g.winner === HUMAN) : (g.winner === 0);
    var title = $('endTitle'), why = $('endWhy'), mark = $('endMark');
    if (UI.mode === 'ai') {
      title.textContent = win ? T('win') : T('lose');
      title.className = 'result-title ' + (win ? 'win' : 'lose');
    } else {
      title.textContent = T(g.winner === 0 ? 'p1' : 'p2') + ' · ' + T('win');
      title.className = 'result-title ' + (g.winner === 0 ? 'win' : 'lose');
    }
    why.textContent = T(g.reason === 'link' ? 'whyLink' : g.reason === 'longest' ? 'whyLongest' : g.reason === 'center' ? 'whyCenter' : g.reason === 'core' ? 'whyCore' : 'whySecond');
    mark.innerHTML = win
      ? '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" fill="none" stroke="var(--c1)" stroke-width="2.4" opacity=".55"/><path d="M24 7 L27.4 19.2 L40 24 L27.4 28.8 L24 41 L20.6 28.8 L8 24 L20.6 19.2 Z" fill="var(--c1)" opacity=".9"/></svg>'
      : '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" fill="none" stroke="var(--c2)" stroke-width="2.4" opacity=".55"/><path d="M15 24 H33" stroke="var(--c2)" stroke-width="3" stroke-linecap="round"/></svg>';
    $('endTurn').textContent = g.turnNo;
    $('endBest').textContent = E.longestRun(g.board, UI.mode === 'ai' ? HUMAN : g.winner);
    $('endThreat').textContent = E.threats(g.board, UI.mode === 'ai' ? HUMAN : g.winner);
  }

  function drawLink(cells) {
    var svg = $('linkline'), board = $('board');
    if (!svg || !board) return;
    svg.innerHTML = '';
    svg.classList.remove('on');
    if (!cells || cells.length < 2) return;
    var br = board.getBoundingClientRect();
    var wr = board.parentNode.getBoundingClientRect();
    svg.setAttribute('viewBox', '0 0 ' + br.width + ' ' + br.height);
    svg.style.left = (br.left - wr.left) + 'px';
    svg.style.top = (br.top - wr.top) + 'px';
    svg.style.width = br.width + 'px';
    svg.style.height = br.height + 'px';
    function ctr(i) {
      var c = cellEl(i);
      if (!c) return null;
      var r = c.getBoundingClientRect();
      return { x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2 };
    }
    var a = ctr(cells[0]), b = ctr(cells[cells.length - 1]);
    if (!a || !b) return;
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len, uy = dy / len;
    var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', a.x - ux * 6); line.setAttribute('y1', a.y - uy * 6);
    line.setAttribute('x2', b.x + ux * 6); line.setAttribute('y2', b.y + uy * 6);
    svg.appendChild(line);
    requestAnimationFrame(function () { svg.classList.add('on'); });
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bind() {
    $('btnPlay').addEventListener('click', function () { sfx('tap'); newGame(); });
    $('btnRules').addEventListener('click', function () { sfx('tap'); openSheet('sheetRules'); });
    $('btnRules2').addEventListener('click', function () { sfx('tap'); openSheet('sheetRules'); });
    var closers = document.querySelectorAll('[data-close]');
    for (var i = 0; i < closers.length; i++) {
      closers[i].addEventListener('click', function (ev) { closeSheet(ev.currentTarget.getAttribute('data-close')); });
    }
    $('btnQuit').addEventListener('click', function () {
      sfx('tap');
      if (UI.aiTimer) { clearTimeout(UI.aiTimer); UI.aiTimer = null; }
      UI.busy = false;
      show('scHome');
    });
    $('btnTheme').addEventListener('click', function () { setTheme(CFG.theme === 'dark' ? 'light' : 'dark'); });
    $('btnSound').addEventListener('click', function () {
      CFG.sound = !CFG.sound; LS('sl.sound', CFG.sound ? '1' : '0');
      $('btnSound').style.opacity = CFG.sound ? '1' : '.4';
      sfx('tap');
    });
    $('segDiff').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-d]'); if (!b) return;
      CFG.diff = parseInt(b.getAttribute('data-d'), 10); LS('sl.diff', String(CFG.diff));
      applyI18n(); sfx('tap');
    });
    $('segMode').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-m]'); if (!b) return;
      CFG.mode = b.getAttribute('data-m'); LS('sl.mode', CFG.mode);
      applyI18n(); sfx('tap');
    });
    $('btnHint').addEventListener('click', toggleHint);
    $('btnUndo').addEventListener('click', doUndo);
    var arws = document.querySelectorAll('.arw');
    for (var a = 0; a < arws.length; a++) arws[a].addEventListener('click', onArrow);
    $('btnObsGo').addEventListener('click', function () {
      LS('sl.obs', '1'); CFG.obs = true;
      closeSheet('sheetObs');
      sfx('tap');
    });
    $('btnAgain').addEventListener('click', function () { sfx('tap'); newGame(); });
    $('btnHome').addEventListener('click', function () { closeSheet('sheetEnd'); show('scHome'); });
    /* 시트 바깥 탭으로 닫기 */
    ['sheetRules', 'sheetObs', 'sheetEnd'].forEach(function (id) {
      var s = $(id);
      if (!s) return;
      s.addEventListener('click', function (ev) { if (ev.target === s) closeSheet(id); });
    });
    window.addEventListener('resize', function () {
      if (!$('scGame').classList.contains('hide')) { render(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      resumeAI();
    });
  }

  /* ---------------- 시작 ---------------- */
  function boot() {
    document.documentElement.setAttribute('data-theme', CFG.theme);
    applyI18n();
    bind();
    syncHintBtn();
    armAudio();
    if (!CFG.obs) {
      openSheet('sheetObs');
    }
    window.__SL = { E: E, I: I, CFG: CFG, UI: UI, render: render, newGame: newGame, placeAt: placeAt, doShift: doShift, dirToShift: dirToShift, showHint: autoHint, finish: finish, hint: toggleHint, scheduleHint: scheduleHint };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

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
