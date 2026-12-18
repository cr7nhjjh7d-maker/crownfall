/* =====================================================================
   CrownFall — UI (홈 · 대전 · 결과) + 상호작용 + 사운드 + i18n 적용
   엔진(engine-crownfall.js)과 문자열(i18n.js)을 분리해
   스택오목·시프트링크·카드/특수능력 모듈을 같은 UI 위에 얹을 수 있다.
   ===================================================================== */
(function () {
  'use strict';
  var E = window.CrownFallEngine, I = window.CFI18N;
  var AI_P = 1;                    /* AI는 후공 */
  var HUMAN = 0;

  /* ---------------- 저장 ---------------- */
  function LS(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) { localStorage.removeItem(k); return null; }
      localStorage.setItem(k, v); return v;
    } catch (e) { return null; }
  }
  var CFG = {
    lang: I.norm(LS('cf.lang')) || (function () {
      var n = I.norm(navigator.language || ''); return n || 'ko';
    })(),
    theme: LS('cf.theme') || 'dark',
    sound: LS('cf.sound') !== '0',
    diff: parseInt(LS('cf.diff') || '1', 10),
    mode: LS('cf.mode') || 'ai',
    variant: LS('cf.variant') === 'cards' ? 'cards' : 'classic',
    obs: LS('cf.obs') === '1',
    hintDone: LS('cf.hintDone') === '1',
    hint: LS('cf.hint') === '1'
  };

  /* ---------------- 사운드 (iPhone 안전 try/catch) ----------------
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
      g.gain.exponentialRampToValueAtTime(vol || 0.14, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) { /* 조용히 무시 */ }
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
    } catch (e) { /* 조용히 무시 */ }
  }
  /* 복귀·첫 제스처에서 오디오 깨우기 */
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
    if (kind === 'move') { tone(520, 0.08, 'triangle', 0.10); tone(660, 0.06, 'sine', 0.06, 0.02); }
    else if (kind === 'place') { tone(300, 0.11, 'sine', 0.13); tone(200, 0.16, 'sine', 0.09, 0.03); }
    else if (kind === 'cap') { tone(180, 0.16, 'square', 0.10); tone(120, 0.2, 'sine', 0.09, 0.05); }
    else if (kind === 'deny') { tone(150, 0.09, 'sawtooth', 0.06); }
    else if (kind === 'tap') { tone(760, 0.04, 'sine', 0.05); }
    else if (kind === 'card') { tone(660, 0.07, 'triangle', 0.10); tone(880, 0.09, 'triangle', 0.08, 0.05); tone(1040, 0.12, 'sine', 0.07, 0.10); }
    else if (kind === 'win') { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.11, i * 0.09); }); }
    else if (kind === 'lose') { [392, 330, 262].forEach(function (f, i) { tone(f, 0.3, 'sine', 0.10, i * 0.11); }); }
  }

  /* ---------------- SVG 자산 (100% 자체 디자인) ---------------- */
  var SVG_CROWN_A = '<svg class="pc c1" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M3.4 17.6 L4.6 7.6 L8.6 11.4 L12 4.9 L15.4 11.4 L19.4 7.6 L20.6 17.6 Z" fill="currentColor"/>' +
    '<rect x="3.1" y="18.2" width="17.8" height="3.1" rx="1.5" fill="currentColor"/>' +
    '<path d="M6.2 16.4 L12 8.6 L17.8 16.4 Z" fill="#fff" opacity=".16"/>' +
    '<circle cx="12" cy="15" r="1.6" fill="var(--bg)" opacity=".55"/></svg>';
  var SVG_CROWN_B = '<svg class="pc c2" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M2.9 17.6 L3.9 7 L6.1 10.6 L8.1 5.6 L10.1 10.6 L12 4.6 L13.9 10.6 L15.9 5.6 L17.9 10.6 L20.1 7 L21.1 17.6 Z" fill="currentColor"/>' +
    '<rect x="2.7" y="18.2" width="18.6" height="3.1" rx="1.5" fill="currentColor"/>' +
    '<circle cx="8.1" cy="8.4" r="1.15" fill="#fff" opacity=".35"/>' +
    '<circle cx="15.9" cy="8.4" r="1.15" fill="#fff" opacity=".35"/>' +
    '<circle cx="12" cy="15" r="1.5" fill="var(--bg)" opacity=".5"/></svg>';
  var SVG_VANG_A = '<svg class="pc v1" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M12 3.2 L19.6 6.4 V12.6 C19.6 16.9 16.2 19.9 12 21.2 C7.8 19.9 4.4 16.9 4.4 12.6 V6.4 Z" fill="currentColor"/>' +
    '<path d="M12 7.4 L15.8 12.4 L12 11 L8.2 12.4 Z" fill="var(--bg)" opacity=".62"/>' +
    '<rect x="11.1" y="12.4" width="1.8" height="5" rx=".9" fill="var(--bg)" opacity=".62"/></svg>';
  var SVG_VANG_B = '<svg class="pc v2" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M12 2.9 L20.4 12 L12 21.4 L3.6 12 Z" fill="currentColor"/>' +
    '<path d="M12 6.6 L16.4 12 L12 10.2 L7.6 12 Z" fill="var(--bg)" opacity=".62"/>' +
    '<path d="M12 11.6 L15.1 14.8 L12 13.6 L8.9 14.8 Z" fill="var(--bg)" opacity=".5"/></svg>';
  var THRONE_MARK = '<svg class="thmark" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M3.6 17.4 L4.8 8 L8.6 11.6 L12 5.4 L15.4 11.6 L19.2 8 L20.4 17.4 Z" fill="var(--gold)"/>' +
    '<rect x="3.4" y="18" width="17.2" height="2.6" rx="1.3" fill="var(--gold)"/></svg>';

  function pieceSVG(kind, p) {
    if (kind === E.CROWN) return p === 0 ? SVG_CROWN_A : SVG_CROWN_B;
    return p === 0 ? SVG_VANG_A : SVG_VANG_B;
  }

  /* ---- 전술 카드 자체 SVG 아이콘 8종 (외부 에셋 0) ---- */
  var CARD_SVG = {
    dash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18 L10 12 L4 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 18 L18 12 L12 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="21" cy="12" r="1.6" fill="currentColor"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 L20 5.8 V12.2 C20 16.9 16.5 20.3 12 21.7 C7.5 20.3 4 16.9 4 12.2 V5.8 Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><rect x="8" y="7.4" width="3.6" height="3.6" rx=".8" fill="currentColor"/><rect x="12.4" y="7.4" width="3.6" height="3.6" rx=".8" fill="currentColor" opacity=".7"/><rect x="8" y="11.8" width="3.6" height="3.6" rx=".8" fill="currentColor" opacity=".7"/><rect x="12.4" y="11.8" width="3.6" height="3.6" rx=".8" fill="currentColor"/></svg>',
    reroll: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 10.4 A7.2 7.2 0 0 1 18.2 8.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M20.2 4.4 L19 9.4 L14.4 8.2 Z" fill="currentColor"/><path d="M18.8 13.6 A7.2 7.2 0 0 1 5.8 15.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3.8 19.6 L5 14.6 L9.6 15.8 Z" fill="currentColor"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx=".9" fill="currentColor" opacity=".85"/></svg>',
    bigtile: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="8" height="8" rx="2" fill="currentColor"/><rect x="12.5" y="3.5" width="8" height="8" rx="2" fill="currentColor" opacity=".78"/><rect x="3.5" y="12.5" width="8" height="8" rx="2" fill="currentColor" opacity=".78"/><rect x="12.5" y="12.5" width="8" height="8" rx="2" fill="currentColor"/></svg>',
    vswap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.4 L10.6 7 L7 10.6 L3.4 7 Z" fill="currentColor"/><path d="M17 13.4 L20.6 17 L17 20.6 L13.4 17 Z" fill="currentColor" opacity=".8"/><path d="M12.4 6.2 C15.2 6.2 17.2 7.9 18.1 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M19.4 11.8 L15.9 9.8 L19.2 8.4 Z" fill="currentColor"/><path d="M11.6 17.8 C8.8 17.8 6.8 16.1 5.9 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4.6 12.2 L8.1 14.2 L4.8 15.6 Z" fill="currentColor"/></svg>',
    shove: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20.6 L2.8 16.4 L7 12.2 L11.2 16.4 Z" fill="currentColor" opacity=".78"/><path d="M9.8 16.2 L17.2 8.8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M21.4 4.6 L13.4 7 L19 12.6 Z" fill="currentColor"/></svg>',
    blast: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 12 L15.97 13.65 L18.7 18.7 L13.65 15.97 L12 21.5 L10.35 15.97 L5.3 18.7 L8.03 13.65 L2.5 12 L8.03 10.35 L5.3 5.3 L10.35 8.03 L12 2.5 L13.65 8.03 L18.7 5.3 L15.97 10.35 Z" fill="currentColor"/><rect x="9.8" y="9.8" width="4.4" height="4.4" rx="1" fill="var(--bg)" opacity=".62" transform="rotate(45 12 12)"/></svg>',
    cswap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 11.4 L5.4 4.8 L8.5 7.6 L12 3.4 L15.5 7.6 L18.6 4.8 L19.6 11.4 Z" fill="currentColor"/><rect x="4.2" y="12" width="15.6" height="2.4" rx="1.2" fill="currentColor"/><path d="M5.6 18.2 C8.4 21 15.6 21 18.4 18.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19.6 14.8 L20.4 19.6 L15.6 19.5 Z" fill="currentColor" opacity=".85"/></svg>'
  };
  function cardIcon(id) { return CARD_SVG[id] || ''; }

  /* ---- 규칙 도식(4×4 미니 보드) : 그림만으로 룰 3컷 ---- */
  function miniFig(kind) {
    kind = parseInt(kind, 10) || 1;
    if (kind === 4) {
      /* 카드 전술 : 카드 3장 손패(가운데 1장 사용) */
      return '<svg viewBox="0 0 62 62" aria-hidden="true">' +
        '<rect x="8" y="15" width="19" height="28" rx="4" fill="var(--panel2)" stroke="var(--line)" stroke-width="1.4" transform="rotate(-14 17.5 29)"/>' +
        '<rect x="35" y="15" width="19" height="28" rx="4" fill="var(--panel2)" stroke="var(--line)" stroke-width="1.4" transform="rotate(14 44.5 29)"/>' +
        '<rect x="21.5" y="16" width="19" height="29" rx="4" fill="var(--panel2)" stroke="var(--gold)" stroke-width="1.9"/>' +
        '<path d="M32.8 20.6 L26.4 30 H31.6 L29.4 40.4 L37.2 29.4 H31.8 Z" fill="var(--gold)"/>' +
        '</svg>';
    }
    var N = 4, C = 13, G = 1.7, PAD = 2;
    var W = N * C + (N - 1) * G + PAD * 2;
    var out = ['<svg viewBox="0 0 ' + W + ' ' + W + '" aria-hidden="true">'];
    out.push('<defs><linearGradient id="mg' + kind + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5CE78"/><stop offset="1" stop-color="#C28F31"/></linearGradient></defs>');
    function cx(i) { return PAD + i * (C + G); }
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var fill = 'var(--cell)', stroke = 'var(--cell-b)', sw = 0.8;
        if (kind === 2 && ((x === 0 && y === 2) || (x === 1 && y === 2) || (x === 0 && y === 3))) fill = 'var(--p1)';
        if (kind === 3) {
          if (x === 1 && y === 1) fill = 'var(--gold)';
          else if ((x === 0 && y === 1) || (x === 2 && y === 1) || (x === 1 && y === 0) || (x === 1 && y === 2) ||
                   (x === 0 && y === 0) || (x === 2 && y === 0) || (x === 0 && y === 2) || (x === 2 && y === 2)) fill = 'var(--p2)';
          if (fill === 'var(--p2)') {
            out.push('<rect x="' + cx(x) + '" y="' + cx(y) + '" width="' + C + '" height="' + C + '" rx="3" fill="var(--p2)" opacity=".42"/>');
            continue;
          }
        }
        out.push('<rect x="' + cx(x) + '" y="' + cx(y) + '" width="' + C + '" height="' + C + '" rx="3" fill="' + fill +
          '" stroke="' + stroke + '" stroke-width="' + sw + '"' + (kind === 2 && fill === 'var(--p1)' ? ' opacity=".92"' : '') + '/>');
      }
    }
    if (kind === 1) {
      /* 왕 + 8방향 점 + 한 칸 화살표 */
      var dots = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]];
      dots.forEach(function (d) {
        out.push('<circle cx="' + (cx(d[0]) + C / 2) + '" cy="' + (cx(d[1]) + C / 2) + '" r="2.1" fill="var(--gold)" opacity=".85"/>');
      });
      out.push('<g transform="translate(' + (cx(1) + 1.5) + ',' + (cx(1) + 1.5) + ') scale(' + (10 / 24) + ')">' +
        SVG_CROWN_A.replace(/class="pc c1"/, 'fill="var(--p1)"').replace(/currentColor/g, 'var(--p1)') + '</g>');
      /* 화살표: (1,1) → (3,1) */
      var y0 = cx(1) + C / 2;
      out.push('<path d="M' + (cx(2) + 1) + ' ' + y0 + ' H' + (cx(3) - 1) + '" stroke="var(--gold)" stroke-width="2" stroke-linecap="round"/>');
      out.push('<path d="M' + (cx(3) - 4.2) + ' ' + (y0 - 3.2) + ' L' + (cx(3) - 0.4) + ' ' + y0 + ' L' + (cx(3) - 4.2) + ' ' + (y0 + 3.2) + ' Z" fill="var(--gold)"/>');
    } else if (kind === 2) {
      /* 놓일 타일(점선 고스트) + 회전 아이콘 */
      [[2, 2], [3, 2], [2, 3]].forEach(function (d) {
        out.push('<rect x="' + cx(d[0]) + '" y="' + cx(d[1]) + '" width="' + C + '" height="' + C + '" rx="3" fill="var(--gold)" opacity=".22" stroke="var(--gold)" stroke-width="1.2" stroke-dasharray="3 2.4"/>');
      });
      out.push('<path d="M' + (cx(2) + C / 2) + ' ' + (cx(2) + C / 2 - 3.4) + ' a3.4 3.4 0 1 1 -3.2 4.6" fill="none" stroke="var(--gold)" stroke-width="1.5" stroke-linecap="round"/>');
    } else {
      /* 왕좌 위 왕 + 왕관 배지 */
      out.push('<g transform="translate(' + (cx(1) + 2.2) + ',' + (cx(1) + 1.6) + ') scale(' + (9 / 24) + ')">' +
        '<path d="M3.4 17.6 L4.6 7.6 L8.6 11.4 L12 4.9 L15.4 11.4 L19.4 7.6 L20.6 17.6 Z" fill="#241a06"/>' +
        '<rect x="3.1" y="18.2" width="17.8" height="3.1" rx="1.5" fill="#241a06"/></g>');
      /* 2턴 표시 핍 */
      out.push('<circle cx="' + (cx(1) + C / 2 - 3.4) + '" cy="' + (cx(1) + C - 3) + '" r="1.4" fill="#2A1F08" opacity=".75"/>');
      out.push('<circle cx="' + (cx(1) + C / 2 + 0.6) + '" cy="' + (cx(1) + C - 3) + '" r="1.4" fill="#2A1F08" opacity=".75"/>');
    }
    out.push('</svg>');
    return out.join('');
  }

  /* ---------------- DOM ---------------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }

  var UI = {
    game: null, sel: { piece: -1, tile: -1, rot: 0, card: -1 }, busy: false,
    undo: [], hint: null, cells: [], lastMove: null, pop: -1, flash: [], rewardP: -1, endG: null,
    hintSel: false, hintCard: -1
  };

  /* ---------------- i18n ---------------- */
  function T(k) { return I.t(CFG.lang, k); }
  function applyI18n() {
    document.documentElement.lang = CFG.lang;
    document.title = T('title');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = T(nodes[i].getAttribute('data-i18n'));
    $('btnRules').setAttribute('aria-label', T('rules'));
    $('btnHint').setAttribute('aria-label', T('hint'));
    syncHintBtn();
    $('btnUndo').setAttribute('aria-label', T('undo'));
    $('btnRot').setAttribute('aria-label', T('rotate'));
    $('btnSound').setAttribute('aria-label', T('sound'));
    $('btnQuit').setAttribute('aria-label', T('home'));
    $('btnTheme').setAttribute('aria-label', CFG.theme === 'dark' ? T('light') : T('dark'));
    $('board').setAttribute('aria-label', T('a11yBoard'));
    $('handbar').setAttribute('aria-label', T('cardHandLbl'));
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
    /* 규칙 목록 */
    var rl = $('rulesList'); rl.innerHTML = '';
    (T('rulesBody') || []).forEach(function (line) { rl.appendChild(el('li', '', line)); });
    var crl = $('cardRulesList'); crl.innerHTML = '';
    (T('rulesCard') || []).forEach(function (line) { crl.appendChild(el('li', '', line)); });
    /* 온보딩 스텝 */
    var obs = $('obsSteps'); obs.innerHTML = '';
    var steps = [['1', 'onboard1'], ['2', 'onboard2'], ['3', 'onboard3']];
    if (CFG.variant === 'cards') steps.push(['4', 'onboardCard']);
    steps.forEach(function (p) {
      var row = el('div', 'obstep');
      var fg = el('figure'); fg.innerHTML = miniFig(p[0]);
      row.appendChild(fg);
      row.appendChild(el('p', '', T(p[1])));
      obs.appendChild(row);
    });
    render();
    if (UI.endG) renderEnd(UI.endG);
  }
  function setLang(l) {
    CFG.lang = l; LS('cf.lang', l);
    try { document.dispatchEvent(new CustomEvent('cf:lang', { detail: l })); } catch (e) {}
    var tt = $('toast'); if (tt) { tt.textContent = ''; tt.classList.remove('on'); }
    applyI18n();
    if (UI.game && UI.game.winner < 0) render();
    sfx('tap');
  }

  /* ---------------- 테마 ---------------- */
  function setTheme(t) {
    CFG.theme = t; LS('cf.theme', t);
    document.documentElement.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0C0E13' : '#F2EADA');
    $('btnTheme').textContent = t === 'dark' ? '☾' : '☀';
    $('btnTheme').setAttribute('aria-label', t === 'dark' ? T('light') : T('dark'));
  }

  /* ---------------- 보드 구성 ---------------- */
  function buildBoard() {
    var b = $('board'); b.innerHTML = ''; UI.cells = [];
    for (var y = 0; y < 7; y++) {
      for (var x = 0; x < 7; x++) {
        var i = y * 7 + x;
        var c = el('button', 'cell');
        c.setAttribute('data-i', i);
        c.setAttribute('role', 'gridcell');
        c.setAttribute('aria-label', T('a11yCell') + ' ' + (x + 1) + ',' + (y + 1));
        c.addEventListener('click', onCell);
        b.appendChild(c);
        UI.cells.push(c);
      }
    }
  }

  /* ---------------- 그리기 ---------------- */
  function render() {
    var g = UI.game;
    buildHeader(g);
    if (!g) { buildBoard(); renderTray(null); renderHand(null); return; }
    drawBoard(g);
    renderTray(g);
    renderHand(g);
  }

  /* ---------------- 전술 카드 손패 바 ---------------- */
  function renderHand(g) {
    var bar = $('handbar');
    bar.innerHTML = '';
    $('toast').classList.toggle('up', !!(g && g.cards));
    if (!g || !g.cards) { bar.classList.add('hide'); return; }
    bar.classList.remove('hide');
    var p = g.turn;
    var myTurn = CFG.mode === '2p' ? true : (p === HUMAN);
    var myTurnNow = !UI.busy && g.winner < 0 && myTurn;
    var hand = g.cHand[p] || [];
    if (UI.sel.card >= hand.length) UI.sel.card = -1;
    hand.forEach(function (card, hi) {
      var acts = E.cardActions(g, p, hi);
      var usable = myTurnNow && !g.cardUsed && acts.length > 0;
      var b = el('button', 'ccard' + (UI.sel.card === hi ? ' sel' : '') + (usable ? '' : ' off'));
      b.setAttribute('type', 'button');
      b.setAttribute('data-card', card.id);
      b.setAttribute('aria-label', T('cname_' + card.id));
      b.setAttribute('aria-pressed', UI.sel.card === hi ? 'true' : 'false');
      b.innerHTML = '<span class="ci">' + cardIcon(card.id) + '</span><span class="cnm">' + T('cname_' + card.id) + '</span>';
      b.addEventListener('click', function () {
        if (!myTurnNow) return;
        if (g.cardUsed) { sfx('deny'); toast(T('cardUsed')); return; }
        if (!usable) { sfx('deny'); toast(T('cardNoTarget')); return; }
        UI.sel.card = hi; UI.sel.piece = -1; UI.sel.tile = -1; UI.sel.rot = 0;
        UI.hint = null;
        sfx('tap'); render(); openCardSheet(hi);
      });
      bar.appendChild(b);
    });
  }

  function openCardSheet(hi) {
    var g = UI.game; if (!g || !g.cards) return;
    var p = g.turn, card = g.cHand[p] && g.cHand[p][hi];
    if (!card) return;
    var acts = E.cardActions(g, p, hi);
    $('cardHero').innerHTML = cardIcon(card.id);
    $('cardName').textContent = T('cname_' + card.id);
    $('cardDesc').textContent = T('cdesc_' + card.id);
    $('cardNote').textContent = (acts.length && acts[0].cell !== undefined) ? T('cardPickTarget') : '';
    $('btnCardPlay').disabled = acts.length === 0;
    $('sheetCard').classList.remove('hide');
  }

  function hideCardSheet() {
    $('sheetCard').classList.add('hide');
    $('cardHero').innerHTML = '';
    $('cardName').textContent = '';
    $('cardDesc').textContent = '';
    $('cardNote').textContent = '';
  }

  function hideRewardSheet() {
    $('sheetReward').classList.add('hide');
    $('rewList').innerHTML = '';
  }

  function closeCardSheet() {
    hideCardSheet();
    UI.sel.card = -1;
    sfx('tap'); render();
  }

  function playSelectedCard() {
    var g = UI.game;
    if (!g || !g.cards || g.winner >= 0 || UI.busy) return;
    var hi = UI.sel.card; if (hi < 0) return;
    var p = g.turn;
    var myTurn = CFG.mode === '2p' ? true : (p === HUMAN);
    if (!myTurn) return;
    var acts = E.cardActions(g, p, hi);
    if (!acts.length) { sfx('deny'); toast(T('cardNoTarget')); return; }
    if (acts[0].cell !== undefined) {
      hideCardSheet();
      sfx('tap');
      toast(T('cardPickTarget'));
      render();
      return;
    }
    pushUndo();
    E.applyAction(g, acts[0]);
    UI.sel.card = -1;
    hideCardSheet();
    sfx('card');
    afterAction();
  }

  function buildHeader(g) {
    if (!g) {
      $('turnTxt').textContent = T('myTurn');
      $('turnNum').textContent = '';
      $('stMove').className = '';
      $('stPlace').className = '';
      return;
    }
    var p = g.turn;
    var mine = CFG.mode === '2p' ? true : (p === HUMAN);
    var nm = CFG.mode === '2p' ? (p === 0 ? T('p1') : T('p2')) : (mine ? T('myTurn') : T('oppTurn'));
    $('turnTxt').textContent = nm;
    $('turnTxt').className = p === 0 ? 'p1c' : 'p2c';
    $('turnDot').style.background = p === 0 ? 'var(--p1)' : 'var(--p2)';
    $('turnDot').style.color = p === 0 ? 'var(--p1)' : 'var(--p2)';
    $('turnNum').textContent = T('turn') + ' ' + g.round + ' · ' + (g.moved ? T('stepPlace') : T('stepMove'));
    $('stMove').className = g.moved ? 'on' : '';
    $('stPlace').className = g.placed ? 'on' : '';
    $('sc1').textContent = E.territoryCount(g, 0);
    $('sc2').textContent = E.territoryCount(g, 1);
    $('thTxt').textContent = (g.thumb[0] || g.thumb[1]) ? (g.thumb[0] + ':' + g.thumb[1]) : '–';
    $('btnUndo').disabled = UI.undo.length === 0;
  }

  function drawBoard(g) {
    var p = g.turn;
    var myTurn = CFG.mode === '2p' ? true : (p === HUMAN);
    var canAct = !UI.busy && g.winner < 0 && myTurn;
    var sel = UI.sel;
    var dest = {};
    if (canAct && !g.moved && sel.piece >= 0) {
      E.legalMoves(g, p).forEach(function (m) { if (m.from === sel.piece) dest[m.to] = m; });
    }
    var phSet = {};
    if (canAct && !g.placed && sel.tile >= 0) {
      E.legalPlacements(g, p).forEach(function (pl) {
        if (pl.hi !== sel.tile) return;
        pl.cells.forEach(function (c) { phSet[c] = 1; });
      });
    }
    var ctSet = {};
    if (canAct && g.cards && sel.card >= 0 && !g.cardUsed) {
      E.cardActions(g, p, sel.card).forEach(function (a) { if (a.cell !== undefined && a.cell >= 0) ctSet[a.cell] = 1; });
    }
    var hint = UI.hint || null;
    var chkP = [-1, -1];
    if (g.winner < 0) { if (E.inCheck(g, 0)) chkP[0] = 0; if (E.inCheck(g, 1)) chkP[1] = 1; }
    for (var i = 0; i < 49; i++) {
      var c = UI.cells[i];
      var cls = 'cell';
      if (g.terr[i] === 0) cls += ' t1'; else if (g.terr[i] === 1) cls += ' t2';
      if (i === g.throne) cls += ' throne';
      if (g.occ[i] !== -1) {
        cls += g.occ[i] === 0 ? ' p1' : ' p2';
        if (canAct && g.occ[i] === p) cls += ' mine';
      }
      if (i === sel.piece) cls += ' sel';
      if (dest[i]) cls += ' mv' + (dest[i].cap ? ' cap' : '');
      if (phSet[i]) cls += ' ph';
      if (ctSet[i]) cls += ' ct';
      if (UI.lastMove && (UI.lastMove.from === i || UI.lastMove.to === i)) cls += ' last';
      if (hint && hint.cells && hint.cells.indexOf(i) >= 0) cls += ' hint';
      if (UI.pop === i) cls += ' pop';
      if (UI.flash.indexOf(i) >= 0) cls += ' flash';
      if (g.kind[i] === E.CROWN && chkP[g.occ[i]] === g.occ[i] && g.occ[i] >= 0) cls += ' check';
      c.className = cls;
      c.innerHTML = '';
      if (i === g.throne) c.innerHTML = THRONE_MARK;
      if (g.occ[i] !== -1) c.insertAdjacentHTML('beforeend', pieceSVG(g.kind[i], g.occ[i]));
    }
    UI.pop = -1; UI.flash = [];
  }

  function renderTray(g) {
    var tray = $('tray'); tray.innerHTML = '';
    if (!g || g.winner >= 0) { $('btnRot').disabled = true; return; }
    var p = g.turn;
    var myTurn = CFG.mode === '2p' ? true : (p === HUMAN);
    var hand = g.hands[p] || [];
    var places = E.legalPlacements(g, p);
    var anyFor = function (hi) { return places.some(function (pl) { return pl.hi === hi; }); };
    if (!hand.length) {
      var d = el('div', 'tilecard dead');
      d.innerHTML = '<span class="cn">' + T('noTile') + '</span>';
      tray.appendChild(d);
    } else {
      /* 같은 모양 타일이 손패에 둘이면 카드도 하나로 묶고 '×2' 로 표기한다
         (예전엔 똑같은 'D2' 카드가 두 장 나와 중복 버그처럼 보였다) */
      var groups = [], byId = {};
      hand.forEach(function (tile, hi) {
        var gr = byId[tile.id];
        if (!gr) { gr = byId[tile.id] = { id: tile.id, idx: [] }; groups.push(gr); }
        gr.idx.push(hi);
      });
      groups.forEach(function (gr) {
        var anyPl = gr.idx.some(function (hi) { return anyFor(hi); });
        var card = el('button', 'tilecard p' + (p + 1) + (anyPl ? '' : ' dead'));
        var isSel = gr.idx.indexOf(UI.sel.tile) >= 0;
        card.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        var label = gr.id.toUpperCase() + (gr.idx.length > 1 ? ' ×' + gr.idx.length : '');
        card.innerHTML = tileSVG(gr.id, isSel ? UI.sel.rot : 0) + '<span class="cn">' + label + '</span>';
        card.setAttribute('aria-label', label);
        card.addEventListener('click', function () {
          if (!myTurn || UI.busy) return;
          if (gr.idx.indexOf(UI.sel.tile) >= 0) { UI.sel.rot = (UI.sel.rot + 1) % 4; }
          else { UI.sel.tile = gr.idx[0]; UI.sel.rot = 0; UI.sel.piece = -1; UI.sel.card = -1; }
          UI.hint = null;
          sfx('tap'); render();
        });
        tray.appendChild(card);
      });
    }
    /* 놓을 곳이 전혀 없으면 건너뛰기 카드 */
    if (!g.placed && places.length === 0) {
      var sk = el('button', 'tilecard');
      sk.innerHTML = '<span class="cn" style="font-size:11px">' + T('stepPlace') + ' ▸</span>';
      sk.addEventListener('click', function () {
        if (!myTurn || UI.busy) return;
        UI.sel.card = -1; UI.sel.tile = -1;
        pushUndo(); E.applyAction(g, { t: 'skipPlace' }); afterAction();
      });
      tray.appendChild(sk);
    }
    $('btnRot').disabled = !(myTurn && !UI.busy && UI.sel.tile >= 0);
  }

  function tileSVG(id, rot) {
    var cells = E.rotCells(id, Math.abs(rot || 0) % 4);
    var maxX = 0, maxY = 0;
    cells.forEach(function (c) { if (c[0] > maxX) maxX = c[0]; if (c[1] > maxY) maxY = c[1]; });
    var w = maxX + 1, h = maxY + 1, s = 12, g = 1.6;
    var W = w * s + (w - 1) * g, H = h * s + (h - 1) * g;
    var side = Math.max(W, H) + 2;
    var ox = (side - W) / 2, oy = (side - H) / 2;
    var out = ['<svg viewBox="0 0 ' + side + ' ' + side + '" aria-hidden="true">'];
    cells.forEach(function (c) {
      out.push('<rect x="' + (ox + c[0] * (s + g)) + '" y="' + (oy + c[1] * (s + g)) + '" width="' + s + '" height="' + s +
        '" rx="3" fill="currentColor" opacity=".92"/>');
    });
    out.push('</svg>');
    return out.join('');
  }

  /* ---------------- 상호작용 ---------------- */
  function onCell(ev) {
    var g = UI.game;
    if (!g || g.winner >= 0 || UI.busy) return;
    var p = g.turn;
    var myTurn = CFG.mode === '2p' ? true : (p === HUMAN);
    if (!myTurn) return;
    var i = parseInt(ev.currentTarget.getAttribute('data-i'), 10);

    /* 0) 전술 카드 대상 선택 */
    if (g.cards && UI.sel.card >= 0) {
      var cacts = E.cardActions(g, p, UI.sel.card);
      var chit = null;
      for (var cq = 0; cq < cacts.length; cq++) {
        if (cacts[cq].cell === i) { chit = cacts[cq]; break; }
      }
      if (chit) {
        pushUndo();
        UI.flash = [];
        ['cell', 'dest', 'from', 'mine'].forEach(function (k) {
          if (chit[k] !== undefined && chit[k] >= 0 && UI.flash.indexOf(chit[k]) < 0) UI.flash.push(chit[k]);
        });
        E.applyAction(g, chit);
        UI.sel.card = -1;
        sfx('card');
        afterAction();
        return;
      }
      sfx('deny');
      return;
    }

    /* 1) 타일이 선택돼 있으면 배치 시도 */
    if (UI.sel.tile >= 0 && !g.placed) {
      if (tryPlace(i)) return;
    }
    var inChk = E.inCheck(g, p);
    /* 2) 내 기물 선택 */
    if (!g.moved && g.occ[i] === p) {
      if (inChk && g.kind[i] !== E.CROWN) { toast(T('checkWarn')); sfx('deny'); return; }
      UI.sel.piece = (UI.sel.piece === i) ? -1 : i;
      UI.sel.tile = -1; UI.sel.card = -1;
      UI.hint = null;
      sfx('tap'); render(); return;
    }
    /* 3) 선택한 기물 이동 */
    if (!g.moved && UI.sel.piece >= 0) {
      var moves = E.legalMoves(g, p);
      var mv = null;
      for (var k = 0; k < moves.length; k++) {
        if (moves[k].from === UI.sel.piece && moves[k].to === i) { mv = moves[k]; break; }
      }
      if (mv) {
        pushUndo();
        UI.lastMove = { from: mv.from, to: mv.to };
        UI.pop = mv.to;
        E.applyAction(g, { t: 'move', from: mv.from, to: mv.to });
        UI.sel.piece = -1;
        UI.flash = mv.cap ? [mv.to] : [];
        sfx(mv.cap ? 'cap' : 'move');
        afterAction();
        return;
      }
    }
    sfx('deny');
  }

  function tryPlace(i) {
    var g = UI.game, p = g.turn;
    var pls = E.legalPlacements(g, p).filter(function (pl) { return pl.hi === UI.sel.tile; });
    var cand = null, k;
    for (k = 0; k < pls.length; k++) if (pls[k].rot === UI.sel.rot && pls[k].cells.indexOf(i) >= 0) { cand = pls[k]; break; }
    if (!cand) for (k = 0; k < pls.length; k++) if (pls[k].cells.indexOf(i) >= 0) { cand = pls[k]; break; }
    if (!cand) return false;
    pushUndo();
    UI.flash = cand.cells.slice();
    E.applyAction(g, { t: 'place', hi: cand.hi, rot: cand.rot, ox: cand.ox, oy: cand.oy });
    UI.sel.tile = -1; UI.sel.rot = 0; UI.sel.card = -1;
    sfx('place');
    afterAction();
    return true;
  }

  function pushUndo() {
    var g = UI.game; if (!g) return;
    UI.undo.push({ s: E.clone(g), turn: g.turn, round: META(g).round, label: g.turn });
    if (UI.undo.length > 40) UI.undo.shift();
  }
  function META(g) { return { round: g.round }; }

  function afterAction() {
    var g = UI.game;
    UI.hint = null;
    if (!g.winner) {
      /* 이동/배치 단계가 자동으로 넘어가야 하는 경우 */
      var p = g.turn;
      if (!g.moved && E.legalMoves(g, p).length === 0) E.applyAction(g, { t: 'skip' });
      if (g.winner < 0 && !g.placed && g.hands[p].length === 0) E.applyAction(g, { t: 'skipPlace' });
    }
    render();
    if (g.winner >= 0) { setTimeout(showEnd, 420); return; }
    if (g.cards && showPendingReward()) return;
    if (E.inCheck(g, g.turn) && (CFG.mode === '2p' || g.turn === HUMAN)) {
      setTimeout(function () { toast('⚠ ' + T('checkWarn')); }, 260);
    }
    if (CFG.mode === 'ai' && g.turn === AI_P) aiTurn();
    else if (CFG.hint && g.winner < 0 && hintMyTurn(g)) scheduleHint(40);
  }

  /* ---------------- 보상 카드 (3턴마다 덱빌딩) ---------------- */
  function showPendingReward() {
    var g = UI.game;
    if (!g || !g.cards || !g.rewards || !g.rewards.length) return false;
    var r = null;
    for (var i = 0; i < g.rewards.length; i++) {
      if (CFG.mode === '2p' || g.rewards[i].p === HUMAN) { r = g.rewards[i]; break; }
    }
    if (!r) return false;
    renderReward(r);
    return true;
  }

  function renderReward(r) {
    UI.rewardP = r.p;
    var box = $('rewList'); box.innerHTML = '';
    r.options.forEach(function (id) {
      var b = el('button', 'rewcard');
      b.setAttribute('type', 'button');
      b.setAttribute('data-card', id);
      b.innerHTML = '<span class="ci">' + cardIcon(id) + '</span><span class="rt"><b>' + T('cname_' + id) + '</b><span>' + T('cdesc_' + id) + '</span></span>';
      b.addEventListener('click', function () { pickReward(r.p, id); });
      box.appendChild(b);
    });
    $('sheetReward').classList.remove('hide');
  }

  function pickReward(p, id) {
    var g = UI.game; if (!g) return;
    var res = E.takeReward(g, p, id);
    hideRewardSheet();
    UI.rewardP = -1;
    if (res.ok && res.added) { sfx('card'); toast(T('rewardTaken') + ' · ' + T('cname_' + res.added)); }
    else sfx('tap');
    render();
    if (!g.winner && g.cards && showPendingReward()) return;
    if (CFG.mode === 'ai' && g.turn === AI_P && !UI.busy && g.winner < 0) aiTurn();
    else if (CFG.hint && g.winner < 0 && hintMyTurn(g)) scheduleHint(40);
  }

  /* ---------------- AI ---------------- */
  function aiTurn() {
    var g = UI.game;
    if (!g || g.winner >= 0 || g.turn !== AI_P) return;
    UI.busy = true; render();
    setTimeout(function () {
      var guard = 0;
      while (g.winner < 0 && g.turn === AI_P && guard < 14) {
        var ch = E.chooseTurn(g, CFG.diff, Math.random);
        var act = null;
        if (ch && ch.card && !g.cardUsed) act = ch.card;
        else if (!g.moved) act = (ch && ch.move) ? ch.move : { t: 'skip' };
        else if (!g.placed) act = (ch && ch.place && ch.place.t === 'place') ? ch.place : { t: 'skipPlace' };
        else break;
        var rr = E.applyAction(g, act);
        if (!rr.ok) break;
        guard++;
      }
      UI.busy = false;
      sfx('tap');
      render();
      if (g.winner >= 0) setTimeout(showEnd, 460);
      else if (CFG.hint) scheduleHint(40);
    }, 300 + Math.random() * 220);
  }

  /* ---------------- 결과 ---------------- */
  function renderEnd(g) {
    var iWon = CFG.mode === '2p' ? null : (g.winner === HUMAN);
    $('endTitle').textContent = CFG.mode === '2p'
      ? (g.winner === 0 ? T('p1') : T('p2')) + ' · ' + T('win')
      : (iWon ? T('win') : T('lose'));
    $('endTitle').className = 'result-title ' + (g.winner === 0 ? 'p1c' : 'p2c');
    var why = g.reason === 'trap' ? T('winTrap') : g.reason === 'throne' ? T('winThrone') :
      g.reason === 'crown' ? T('winCrown') : T('winTerr');
    $('endWhy').textContent = why;
    $('endMark').innerHTML = '<svg viewBox="0 0 24 24"><path d="M3.4 17.6 L4.6 7.6 L8.6 11.4 L12 4.9 L15.4 11.4 L19.4 7.6 L20.6 17.6 Z" fill="' +
      (g.winner === 0 ? 'var(--p1)' : 'var(--p2)') + '"/><rect x="3.1" y="18.2" width="17.8" height="3.1" rx="1.5" fill="' +
      (g.winner === 0 ? 'var(--p1)' : 'var(--p2)') + '"/></svg>';
    $('endTurnN').textContent = g.round;
    $('endTerr').textContent = E.territoryCount(g, 0) + ':' + E.territoryCount(g, 1);
    $('endCap').textContent = g.cap[0] + ':' + g.cap[1];
  }

  function showEnd() {
    var g = UI.game; if (!g || g.winner < 0) return;
    var iWon = CFG.mode === '2p' ? null : (g.winner === HUMAN);
    UI.endG = g;
    renderEnd(g);
    $('sheetEnd').classList.remove('hide');
    hideCardSheet();
    sfx(iWon === false ? 'lose' : 'win');
    /* 전적 저장 */
    try {
      var w = parseInt(LS('cf.w') || '0', 10), l = parseInt(LS('cf.l') || '0', 10);
      if (CFG.mode === 'ai') { if (g.winner === HUMAN) w++; else l++; LS('cf.w', String(w)); LS('cf.l', String(l)); }
    } catch (e) {}
  }

  /* ---------------- 게임 시작 ---------------- */
  function startGame() {
    if (window.GameReview && window.GameReview.reset) window.GameReview.reset();
    UI.game = E.createGame({
      seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      variant: CFG.variant === 'cards' ? 'cards' : 'crownfall',
      autoReward: CFG.mode === 'ai' ? [false, true] : [false, false]
    });
    UI.sel = { piece: -1, tile: -1, rot: 0, card: -1 };
    UI.undo = []; UI.hint = null; UI.hintSel = false; UI.hintCard = -1; UI.lastMove = null; UI.busy = false; UI.rewardP = -1; UI.endG = null;
    $('endTitle').textContent = ''; $('endWhy').textContent = ''; $('endMark').innerHTML = '';
    $('scHome').classList.add('hide');
    $('scGame').classList.remove('hide');
    $('sheetEnd').classList.add('hide');
    hideCardSheet();
    hideRewardSheet();
    window.scrollTo(0, 0);
    render();
    /* 힌트 토글이 켜져 있으면 내 차례마다 자동 추천. 첫 방문 1회 안내는 토글이 꺼져 있을 때만 */
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    if (CFG.hint) { scheduleHint(80); }
    else if (!CFG.hintDone) { setTimeout(autoHint, 480); }
  }

  /* ---------------- 힌트 (상시 ON/OFF 토글) ---------------- */
  var hintTimer = 0;
  function syncHintBtn() {
    var b = $('btnHint'); if (!b) return;
    b.setAttribute('aria-pressed', CFG.hint ? 'true' : 'false');
    b.classList.toggle('on', !!CFG.hint);
  }
  function hintMyTurn(g) {
    if (!g || g.winner >= 0 || UI.busy) return false;
    return CFG.mode === '2p' ? true : (g.turn === HUMAN);
  }
  function clearHintNow() {
    var hadHint = !!UI.hint;
    UI.hint = null;
    if (UI.hintSel && hadHint) UI.sel = { piece: -1, tile: -1, rot: 0, card: -1 };
    UI.hintSel = false;
    if (UI.hintCard >= 0) {
      if (UI.sel.card === UI.hintCard) UI.sel.card = -1;
      if ($('sheetCard') && !$('sheetCard').classList.contains('hide')) hideCardSheet();
      UI.hintCard = -1;
    }
  }
  /* 지금 국면의 추천 수를 계산해 표시. UI.hint(보드 강조) 또는 카드 선택(전술 카드)으로 보여준다 */
  function showHintNow(silent) {
    var g = UI.game;
    if (!hintMyTurn(g)) return false;
    var ch = E.chooseTurn(g, Math.max(1, CFG.diff), Math.random);
    if (!ch) return false;
    UI.hint = null; UI.hintSel = false; UI.hintCard = -1;
    if (ch.card && g.cards) {
      UI.sel = { piece: -1, tile: -1, rot: 0, card: ch.card.chi };
      UI.hintCard = ch.card.chi;
      render();
      toast('💡 ' + T('cname_' + ch.card.id) + ' · ' + T('cdesc_' + ch.card.id));
      return true;
    }
    if (ch.move && ch.move.t === 'move') {
      UI.hint = { cells: [ch.move.from, ch.move.to] };
      UI.sel.piece = ch.move.from; UI.sel.tile = -1; UI.sel.card = -1; UI.hintSel = true;
    } else if (ch.place) {
      UI.hint = { cells: ch.place.cells.slice() };
      UI.sel.tile = ch.place.hi; UI.sel.rot = ch.place.rot; UI.sel.piece = -1; UI.sel.card = -1; UI.hintSel = true;
    }
    render();
    if (!silent) toast('💡 ' + (T('hr_' + ch.reason[0]) || T('hr_center')));
    return !!UI.hint;
  }
  function scheduleHint(delay) {
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
    if (!CFG.hint) return;
    hintTimer = setTimeout(function () {
      hintTimer = 0;
      if (!CFG.hint) return;
      var g = UI.game;
      if (!hintMyTurn(g)) return;
      if ($('sheetReward') && !$('sheetReward').classList.contains('hide')) return;
      showHintNow(false);
    }, delay == null ? 60 : delay);
  }
  function toggleHint() {
    if (CFG.hint) {
      CFG.hint = false; LS('cf.hint', '0');
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
      syncHintBtn(); clearHintNow(); render(); sfx('tap');
      toast(T('hintOff'));
      return;
    }
    CFG.hint = true; LS('cf.hint', '1');
    syncHintBtn(); sfx('tap');
    if (!showHintNow(false)) toast(T('hintOn'));
  }

  function autoHint() {
    var g = UI.game;
    if (!g || g.winner >= 0 || g.turn !== HUMAN) return;
    var ch = E.chooseTurn(g, CFG.diff, Math.random);
    if (ch.card) {
      if (g.cards) {
        UI.sel.card = ch.card.chi; UI.sel.piece = -1; UI.sel.tile = -1;
        render();
        toast('💡 ' + T('cname_' + ch.card.id) + ' · ' + T('cdesc_' + ch.card.id));
      }
      CFG.hintDone = true; LS('cf.hintDone', '1');
      return;
    }
    if (!ch.move) return;
    if (ch.move.t === 'move') {
      UI.hint = { cells: [ch.move.from, ch.move.to] };
      UI.sel.piece = ch.move.from;
    } else if (ch.place) {
      UI.hint = { cells: ch.place.cells.slice() };
      UI.sel.tile = ch.place.hi; UI.sel.rot = ch.place.rot; UI.sel.card = -1;
    }
    render();
    toast('💡 ' + (T('hr_' + ch.reason[0]) || T('hr_center')));
    CFG.hintDone = true; LS('cf.hintDone', '1');
  }

  /* ---------------- 무르기 ---------------- */
  function doUndo() {
    var g = UI.game;
    if (!g || !UI.undo.length) return;
    if (window.GameReview && window.GameReview.reset) window.GameReview.reset();
    var wantTurn = CFG.mode === 'ai' ? HUMAN : g.turn;
    var snap = null;
    while (UI.undo.length) {
      var s = UI.undo.pop();
      if (s.turn === wantTurn) { snap = s; break; }
    }
    if (!snap) return;
    UI.game = snap.s;
    UI.sel = { piece: -1, tile: -1, rot: 0, card: -1 };
    UI.endG = null;
    UI.hint = null; UI.lastMove = null;
    $('sheetEnd').classList.add('hide');
    hideCardSheet();
    hideRewardSheet();
    sfx('tap');
    render();
    toast(T('undo'));
    if (CFG.hint) scheduleHint(40);
  }

  /* ---------------- 토스트 ---------------- */
  var toastT = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    if (toastT) clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bind() {
    $('btnPlay').addEventListener('click', function () { sfx('tap'); startGame(); });
    $('btnRules').addEventListener('click', function () { sfx('tap'); $('sheetRules').classList.remove('hide'); });
    $('btnTheme').addEventListener('click', function () { sfx('tap'); setTheme(CFG.theme === 'dark' ? 'light' : 'dark'); });
    $('btnSound').addEventListener('click', function () {
      CFG.sound = !CFG.sound; LS('cf.sound', CFG.sound ? '1' : '0');
      $('btnSound').textContent = CFG.sound ? '♪' : '✕';
      if (CFG.sound) sfx('tap');
    });
    Array.prototype.forEach.call($('segDiff').children, function (b) {
      b.addEventListener('click', function () {
        CFG.diff = parseInt(b.getAttribute('data-d'), 10); LS('cf.diff', String(CFG.diff));
        Array.prototype.forEach.call($('segDiff').children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        sfx('tap');
      });
    });
    Array.prototype.forEach.call($('segMode').children, function (b) {
      b.addEventListener('click', function () {
        CFG.mode = b.getAttribute('data-m'); LS('cf.mode', CFG.mode);
        Array.prototype.forEach.call($('segMode').children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        sfx('tap');
      });
    });
    Array.prototype.forEach.call($('segVariant').children, function (b) {
      b.addEventListener('click', function () {
        if (CFG.variant === b.getAttribute('data-v')) return;
        CFG.variant = b.getAttribute('data-v') === 'cards' ? 'cards' : 'classic';
        LS('cf.variant', CFG.variant);
        Array.prototype.forEach.call($('segVariant').children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        sfx('tap');
      });
    });
    $('btnCardPlay').addEventListener('click', playSelectedCard);
    $('btnCardClose').addEventListener('click', closeCardSheet);
    $('btnRewardSkip').addEventListener('click', function () {
      var p = UI.rewardP;
      if (p >= 0) pickReward(p, null);
    });
    $('btnQuit').addEventListener('click', function () {
      $('scGame').classList.add('hide'); $('scHome').classList.remove('hide');
      $('sheetEnd').classList.add('hide');
      hideCardSheet();
      hideRewardSheet();
      UI.busy = false; sfx('tap');
    });
    $('btnHint').addEventListener('click', toggleHint);
    $('btnUndo').addEventListener('click', doUndo);
    $('btnRot').addEventListener('click', function () {
      if (UI.sel.tile < 0) return;
      UI.sel.rot = (UI.sel.rot + 1) % 4;
      sfx('tap'); render();
    });
    $('btnObsGo').addEventListener('click', function () {
      CFG.obs = true; LS('cf.obs', '1');
      $('sheetObs').classList.add('hide');
      sfx('tap');
      startGame();
    });
    $('btnAgain').addEventListener('click', function () { sfx('tap'); startGame(); });
    $('btnHome').addEventListener('click', function () {
      $('sheetEnd').classList.add('hide'); $('scGame').classList.add('hide'); $('scHome').classList.remove('hide'); sfx('tap');
    });

    /* ---------- 결과 공유 (2026-12-17): 결과 복사 · 링크 공유 ---------- */
    var shareCopyBtn = $('btnShareCopy'), shareLinkBtn = $('btnShareLink');
    function cfShareUrl() {
      var lk = document.querySelector('link[rel="canonical"]');
      return (lk && lk.href) ? lk.href : (location.origin + location.pathname);
    }
    function cfShareText() {
      var g = UI.endG || UI.game;
      if (!g || g.winner < 0) return '';
      var res = CFG.mode === '2p'
        ? ((g.winner === 0 ? T('p1') : T('p2')) + ' · ' + T('win'))
        : (g.winner === HUMAN ? T('win') : T('lose'));
      var why = g.reason === 'trap' ? T('winTrap') : g.reason === 'throne' ? T('winThrone') :
        g.reason === 'crown' ? T('winCrown') : T('winTerr');
      var lines = [];
      lines.push(T('title') + ' · ' + T('sub') + ' — ' + T('tagline'));
      lines.push(res + (why ? ' · ' + why : ''));
      lines.push(T('statTurn') + ' ' + g.round + ' · ' + T('statTerr') + ' ' +
        E.territoryCount(g, 0) + ':' + E.territoryCount(g, 1) + ' · ' + T('statCap') + ' ' +
        g.cap[0] + ':' + g.cap[1]);
      lines.push(T('shareTail'));
      lines.push(cfShareUrl());
      return lines.join('\n');
    }
    function cfCopy(text, okKey) {
      if (window.PU && typeof window.PU.copy === 'function') {
        try { window.PU.copy(text, function (ok) { if (ok) toast(T(okKey)); }); return; } catch (e0) {}
      }
      try {
        navigator.clipboard.writeText(text).then(function () { toast(T(okKey)); },
          function () { toast(T('shareFailed')); });
      } catch (e) { toast(T('shareFailed')); }
    }
    if (shareCopyBtn) shareCopyBtn.addEventListener('click', function () {
      sfx('tap');
      var txt = cfShareText();
      if (txt) cfCopy(txt, 'shareCopied');
    });
    if (shareLinkBtn) shareLinkBtn.addEventListener('click', function () {
      sfx('tap');
      var url = cfShareUrl(), txt = cfShareText();
      if (navigator.share) {
        try {
          var pr = navigator.share({ title: T('title') + ' · ' + T('sub'), text: txt, url: url });
          if (pr && pr.catch) pr.catch(function (e) { if (e && e.name === 'AbortError') return; cfCopy(url, 'shareLinkCopied'); });
          return;
        } catch (e) {}
      }
      cfCopy(url, 'shareLinkCopied');
    });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { $(b.getAttribute('data-close')).classList.add('hide'); sfx('tap'); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('sheetRules').classList.add('hide'); } });
  }

  /* ---------------- 부팅 ---------------- */
  function boot() {
    document.documentElement.setAttribute('data-theme', CFG.theme);
    setTheme(CFG.theme);
    $('btnSound').textContent = CFG.sound ? '♪' : '✕';
    syncHintBtn();
    armAudio();
    Array.prototype.forEach.call($('segDiff').children, function (b) {
      b.setAttribute('aria-pressed', parseInt(b.getAttribute('data-d'), 10) === CFG.diff ? 'true' : 'false');
    });
    Array.prototype.forEach.call($('segMode').children, function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-m') === CFG.mode ? 'true' : 'false');
    });
    Array.prototype.forEach.call($('segVariant').children, function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-v') === CFG.variant ? 'true' : 'false');
    });
    document.querySelectorAll('[data-fig]').forEach(function (f) { f.innerHTML = miniFig(f.getAttribute('data-fig')); });
    bind();
    buildBoard();
    applyI18n();
    if (window.innerWidth >= 720) document.documentElement.setAttribute('data-wide', '');
    if (!CFG.obs) $('sheetObs').classList.remove('hide');
    /* 디버그/검증용 노출 */
    window.__CF = { UI: UI, E: E, CFG: CFG, start: startGame, render: render, T: T, end: showEnd, after: afterAction, hint: toggleHint, showHint: showHintNow, scheduleHint: scheduleHint };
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
