/* =====================================================================
   ShiftLink「시프트링크」 규칙 엔진 — 100% 자체 설계 (DOM 의존 0)
   Node(node engine) · 브라우저(window.ShiftLinkEngine) 공용.

   한 턴 = 2스텝
     ① 빈 칸에 내 돌 1개 놓기
     ② 가로줄 또는 세로줄 하나를 1칸 밀기 (끝에서 밀려난 돌 → 옵션)
   승리 = 밀기까지 끝난 상태에서 내 돌 4개가 가로·세로·대각으로 연결
   특수 = 직전 상대가 민 줄을 곧바로 반대 방향으로 되밀기 금지(무한 반복 차단)
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShiftLinkEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var N = 6;
  var EMPTY = -1;
  var P1 = 0, P2 = 1;

  /* 4칸 창(win 판정 + 평가 공용): 가로 18 · 세로 18 · 대각 18 = 54 */
  var WINDOWS = (function () {
    var out = [], dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        for (var k = 0; k < dirs.length; k++) {
          var dr = dirs[k][0], dc = dirs[k][1];
          var er = r + dr * 3, ec = c + dc * 3;
          if (er < 0 || er >= N || ec < 0 || ec >= N) continue;
          out.push([r * N + c, (r + dr) * N + c + dc, (r + dr * 2) * N + c + dc * 2, (r + dr * 3) * N + c + dc * 3]);
        }
      }
    }
    return out;
  })();

  var CENTER_W = (function () {
    var w = new Array(N * N);
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var d = Math.abs(r - 2.5) + Math.abs(c - 2.5); /* 1 ~ 5 */
        w[r * N + c] = 6 - d;
      }
    }
    return w;
  })();

  var CORE = (function () {
    var m = new Array(N * N);
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) m[r * N + c] = (r >= 1 && r <= 4 && c >= 1 && c <= 4) ? 1 : 0;
    return m;
  })();

  var DEFAULTS = {
    wrap: 'cycle',     /* 'cycle' 끝→반대편 순환 / 'pool' 밀려난 돌 회수(보드에서 제거) */
    maxTurns: 30,      /* 풀턴(양쪽 각 1턴) 기준 상한 */
    mustOwn: false,    /* true면 내 돌이 있는 줄만 밀 수 있다 */
    shiftScope: 'any', /* 'any' 아무 줄 | 'placed' 방금 놓은 돌이 있는 줄만 | 'own' 내 돌이 있는 줄만 */
    allowSkip: false,  /* true면 밀기 생략 가능(기본은 필수) */
    firstExtraPlace: 0, /* 후공 첫 턴 추가 놓기 수(핸디캡) */
    secondSeed: -1,     /* 후공 시작 전 미리 놓는 칸(핸디캡, -1이면 없음) */
    firstNoShift: false, /* 선공 첫 턴은 놓기만(밀기 생략) — 선공 우위 완화 */
    openNoShift: false,  /* 양쪽 첫 턴은 놓기만(오프닝 단순화) */
    protectPlaced: false /* 방금 놓은 돌이 판 밖으로 떨어지는 밀기는 금지 */
  };

  function createGame(opts) {
    opts = opts || {};
    var o = {};
    for (var k in DEFAULTS) o[k] = (opts[k] === undefined ? DEFAULTS[k] : opts[k]);
    var g = {
      n: N,
      board: new Array(N * N).fill(EMPTY),
      turn: P1,
      phase: 'place',       /* 'place' → 'shift' → 다음 턴 */
      turnNo: 0,            /* 완료된 풀턴 수 */
      seq: 0,
      winner: -1,
      reason: '',
      winCells: null,
      lastPlace: null,      /* 이번 턴에 놓은 칸 */
      lastShift: null,      /* {axis,idx,d,by} */
      pool: [0, 0],         /* 회수된 돌 수 (wrap='pool') */
      moves: [],
      placedThisTurn: 0,
      opts: o
    };
    if (o.secondSeed >= 0) { g.board[o.secondSeed] = P2; g.moves.push({ t: 'seed', p: P2, i: o.secondSeed, n: 0 }); }
    return g;
  }

  function clone(g) {
    var h = {
      n: g.n, board: g.board.slice(), turn: g.turn, phase: g.phase, turnNo: g.turnNo, seq: g.seq,
      winner: g.winner, reason: g.reason, winCells: g.winCells ? g.winCells.slice() : null, lastPlace: g.lastPlace,
      lastShift: g.lastShift ? { axis: g.lastShift.axis, idx: g.lastShift.idx, d: g.lastShift.d, by: g.lastShift.by } : null,
      pool: g.pool.slice(), moves: g.moves.slice(), opts: g.opts, placedThisTurn: g.placedThisTurn
    };
    return h;
  }

  /* ---------------- 줄 이동 ---------------- */
  function shiftMap(axis, idx, d) {
    /* 돌려주는 배열: [{from, to}] — UI 애니메이션용 */
    var map = [], c;
    if (axis === 'r') {
      for (c = 0; c < N; c++) {
        var nc = d < 0 ? (c - 1 + N) % N : (c + 1) % N;
        map.push({ from: idx * N + c, to: idx * N + nc });
      }
    } else {
      for (c = 0; c < N; c++) {
        var nr = d < 0 ? (c - 1 + N) % N : (c + 1) % N;
        map.push({ from: c * N + idx, to: nr * N + idx });
      }
    }
    return map;
  }

  function applyShift(g, axis, idx, d) {
    var b = g.board, i, tmp = [], pushed = EMPTY;
    if (axis === 'r') {
      for (i = 0; i < N; i++) tmp.push(b[idx * N + i]);
      if (g.opts.wrap === 'pool') {
        pushed = d < 0 ? tmp[0] : tmp[N - 1];
        for (i = 0; i < N; i++) {
          var src = d < 0 ? i + 1 : i - 1;
          b[idx * N + i] = (src >= 0 && src < N) ? tmp[src] : EMPTY;
        }
      } else {
        for (i = 0; i < N; i++) {
          var s2 = d < 0 ? (i + 1) % N : (i - 1 + N) % N;
          b[idx * N + i] = tmp[s2];
        }
      }
    } else {
      for (i = 0; i < N; i++) tmp.push(b[i * N + idx]);
      if (g.opts.wrap === 'pool') {
        pushed = d < 0 ? tmp[0] : tmp[N - 1];
        for (i = 0; i < N; i++) {
          var s3 = d < 0 ? i + 1 : i - 1;
          b[i * N + idx] = (s3 >= 0 && s3 < N) ? tmp[s3] : EMPTY;
        }
      } else {
        for (i = 0; i < N; i++) {
          var s4 = d < 0 ? (i + 1) % N : (i - 1 + N) % N;
          b[i * N + idx] = tmp[s4];
        }
      }
    }
    if (pushed !== EMPTY) g.pool[pushed] += 1;
    return pushed;
  }

  function forbiddenShift(g) {
    /* 직전 상대가 민 줄을 곧바로 반대로 되밀기 금지 */
    var ls = g.lastShift;
    if (!ls || ls.by === g.turn) return null;
    return { axis: ls.axis, idx: ls.idx, d: -ls.d };
  }

  function isForbidden(g, axis, idx, d) {
    var f = forbiddenShift(g);
    return !!f && f.axis === axis && f.idx === idx && f.d === d;
  }

  function legalShifts(g, p) {
    if (p === undefined) p = g.turn;
    var out = [], axes = ['r', 'c'], ds = [-1, 1];
    var scope = g.opts.shiftScope || 'any';
    var lpRow = g.lastPlace != null ? Math.floor(g.lastPlace / N) : -1;
    var lpCol = g.lastPlace != null ? g.lastPlace % N : -1;
    for (var a = 0; a < 2; a++) {
      for (var i = 0; i < N; i++) {
        for (var k = 0; k < 2; k++) {
          if (isForbidden(g, axes[a], i, ds[k])) continue;
          if (scope === 'placed') {
            if (lpRow < 0) continue;
            if (axes[a] === 'r' && i !== lpRow) continue;
            if (axes[a] === 'c' && i !== lpCol) continue;
          }
          if (scope === 'own' || g.opts.mustOwn) {
            var has = false;
            for (var j = 0; j < N; j++) {
              var id = axes[a] === 'r' ? i * N + j : j * N + i;
              if (g.board[id] === p) { has = true; break; }
            }
            if (!has) continue;
          }
          out.push({ axis: axes[a], idx: i, d: ds[k] });
        }
      }
    }
    return out;
  }

  function emptyCells(g) {
    var out = [];
    for (var i = 0; i < g.board.length; i++) if (g.board[i] === EMPTY) out.push(i);
    return out;
  }

  /* ---------------- 승리 판정 ---------------- */
  function findFour(board, p) {
    for (var w = 0; w < WINDOWS.length; w++) {
      var q = WINDOWS[w];
      if (board[q[0]] === p && board[q[1]] === p && board[q[2]] === p && board[q[3]] === p) return q;
    }
    return null;
  }

  function longestRun(board, p) {
    var best = 0, dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        if (board[r * N + c] !== p) continue;
        for (var k = 0; k < dirs.length; k++) {
          var pr = r - dirs[k][0], pc = c - dirs[k][1];
          if (pr >= 0 && pr < N && pc >= 0 && pc < N && board[pr * N + pc] === p) continue; /* 시작점만 */
          var len = 0, rr = r, cc = c;
          while (rr >= 0 && rr < N && cc >= 0 && cc < N && board[rr * N + cc] === p) { len++; rr += dirs[k][0]; cc += dirs[k][1]; }
          if (len > best) best = len;
        }
      }
    }
    return best;
  }

  function countIn(board, p, mask) {
    var n = 0;
    for (var i = 0; i < board.length; i++) if (board[i] === p && mask[i]) n++;
    return n;
  }

  function resolve(g) {
    var a = longestRun(g.board, P1), b = longestRun(g.board, P2);
    g.winner = -1;
    if (a > b) { g.winner = P1; g.reason = 'longest'; }
    else if (b > a) { g.winner = P2; g.reason = 'longest'; }
    else {
      var ca = countIn(g.board, P1, CENTER_W.map(function (v) { return v >= 5 ? 1 : 0; }));
      var cb = countIn(g.board, P2, CENTER_W.map(function (v) { return v >= 5 ? 1 : 0; }));
      if (ca > cb) { g.winner = P1; g.reason = 'center'; }
      else if (cb > ca) { g.winner = P2; g.reason = 'center'; }
      else {
        var ka = countIn(g.board, P1, CORE), kb = countIn(g.board, P2, CORE);
        if (ka > kb) { g.winner = P1; g.reason = 'core'; }
        else if (kb > ka) { g.winner = P2; g.reason = 'core'; }
        else { g.winner = P2; g.reason = 'second'; }   /* 완전 동률 → 후공 승(무승부 0) */
      }
    }
    return g.winner;
  }

  /* ---------------- 액션 ---------------- */
  function applyAction(g, a) {
    if (!a || g.winner >= 0) return { ok: false, err: 'over' };
    if (a.t === 'place') {
      if (g.phase !== 'place') return { ok: false, err: 'phase' };
      var i = a.i | 0;
      if (i < 0 || i >= N * N) return { ok: false, err: 'range' };
      if (g.board[i] !== EMPTY) return { ok: false, err: 'occupied' };
      g.board[i] = g.turn;
      g.lastPlace = i;
      g.seq++;
      g.placedThisTurn++;
      g.moves.push({ t: 'place', p: g.turn, i: i, n: g.turnNo });
      var maxPlaces = 1 + ((g.turnNo === 0 && g.turn === P2) ? (g.opts.firstExtraPlace | 0) : 0);
      if (g.placedThisTurn < maxPlaces) { g.phase = 'place'; return { ok: true, phase: g.phase }; }
      if ((g.opts.openNoShift || (g.opts.firstNoShift && g.turn === P1)) && g.turnNo === 0 && g.seq === (g.turn === P1 ? 1 : 2)) {
        g.phase = 'place'; g.lastPlace = null; g.placedThisTurn = 0;
        g.turn = 1 - g.turn;
        return { ok: true, phase: g.phase, skipped: true };
      }
      g.phase = 'shift';
      return { ok: true, phase: g.phase };
    }
    if (a.t === 'shift') {
      if (g.phase !== 'shift') return { ok: false, err: 'phase' };
      var axis = a.axis === 'c' ? 'c' : 'r', idx = a.idx | 0, d = a.d < 0 ? -1 : 1;
      if (idx < 0 || idx >= N) return { ok: false, err: 'range' };
      if (isForbidden(g, axis, idx, d)) return { ok: false, err: 'forbidden' };
      if (g.opts.mustOwn) {
        var has = false;
        for (var j = 0; j < N; j++) {
          var id = axis === 'r' ? idx * N + j : j * N + idx;
          if (g.board[id] === g.turn) { has = true; break; }
        }
        if (!has) return { ok: false, err: 'mustOwn' };
      }
      if (g.opts.shiftScope === 'placed' && g.lastPlace != null) {
        var lr = Math.floor(g.lastPlace / N), lc = g.lastPlace % N;
        if ((axis === 'r' && idx !== lr) || (axis === 'c' && idx !== lc)) return { ok: false, err: 'scope' };
      }
      var mover = g.turn;
      var pushed = applyShift(g, axis, idx, d);
      g.lastShift = { axis: axis, idx: idx, d: d, by: mover };
      g.seq++;
      g.moves.push({ t: 'shift', p: mover, axis: axis, idx: idx, d: d, n: g.turnNo, pushed: pushed });

      /* 승리: 밀기까지 끝난 상태에서 판정, 동시 완성은 턴을 둔 쪽 */
      var wm = findFour(g.board, mover), wo = findFour(g.board, 1 - mover);
      if (wm) { g.winner = mover; g.reason = 'link'; g.winCells = wm; return { ok: true, win: true }; }
      if (wo) { g.winner = 1 - mover; g.reason = 'link'; g.winCells = wo; return { ok: true, win: true }; }

      g.phase = 'place';
      g.lastPlace = null;
      g.placedThisTurn = 0;
      g.turn = 1 - g.turn;
      if (mover === P2) g.turnNo++;
      if (g.turnNo >= g.opts.maxTurns) { resolve(g); return { ok: true, win: true, judged: true }; }
      return { ok: true };
    }
    if (a.t === 'skip' && g.opts.allowSkip) {
      if (g.phase !== 'shift') return { ok: false, err: 'phase' };
      var mv = g.turn;
      g.phase = 'place';
      g.lastPlace = null;
      g.turn = 1 - g.turn;
      if (mv === P2) g.turnNo++;
      if (g.turnNo >= g.opts.maxTurns) { resolve(g); return { ok: true, win: true, judged: true }; }
      return { ok: true };
    }
    return { ok: false, err: 'type' };
  }

  /* ---------------- 평가 ---------------- */
  /* 창 하나의 가치: 내 돌/상대 돌 개수에 따라 */
  function windowScore(mine, theirs) {
    if (mine === 4) return 1000000;
    if (theirs === 4) return -1000000;
    if (mine === 3 && theirs === 0) return 1400;
    if (theirs === 3 && mine === 0) return -1700;
    if (mine === 2 && theirs === 0) return 150;
    if (theirs === 2 && mine === 0) return -190;
    if (mine === 1 && theirs === 0) return 14;
    if (theirs === 1 && mine === 0) return -16;
    return 0;
  }

  function evaluate(g, me) {
    var b = g.board, opp = 1 - me, s = 0, w, q, m, t, i;
    for (w = 0; w < WINDOWS.length; w++) {
      q = WINDOWS[w]; m = 0; t = 0;
      for (i = 0; i < 4; i++) {
        var v = b[q[i]];
        if (v === me) m++; else if (v === opp) t++;
      }
      if (m && t) continue;
      s += windowScore(m, t);
    }
    for (i = 0; i < b.length; i++) {
      if (b[i] === me) s += CENTER_W[i] * 6;
      else if (b[i] === opp) s -= CENTER_W[i] * 6;
    }
    return s;
  }

  /* 내 3줄(한 칸이면 4줄 완성) 개수 — 위협 세기 */
  function threats(board, p) {
    var n = 0;
    for (var w = 0; w < WINDOWS.length; w++) {
      var q = WINDOWS[w], m = 0, t = 0;
      for (var i = 0; i < 4; i++) {
        var v = board[q[i]];
        if (v === p) m++; else if (v !== EMPTY) t++;
      }
      if (t) continue;
      if (m === 3) n++;
    }
    return n;
  }

  /* ---------------- 수 생성 ---------------- */
  /* 특정 칸에 놓았을 때 밀 수 있는 줄 목록 (shiftScope 에 따라 2~4개) */
  function shiftOptsAt(g, p, cell) {
    var out = [], r = Math.floor(cell / N), c = cell % N;
    var scope = g.opts.shiftScope || 'any';
    var guard = g.opts.protectPlaced && g.opts.wrap === 'pool';
    var cand = [];
    var axes = ['r', 'c'];
    for (var a = 0; a < 2; a++) {
      for (var i = 0; i < N; i++) {
        if (scope === 'placed' && ((axes[a] === 'r' && i !== r) || (axes[a] === 'c' && i !== c))) continue;
        for (var k = 0; k < 2; k++) {
          var d = k === 0 ? -1 : 1;
          if (isForbidden(g, axes[a], i, d)) continue;
          if (guard) {
            if (axes[a] === 'r' && i === r && ((d < 0 && c === 0) || (d > 0 && c === N - 1))) continue;
            if (axes[a] === 'c' && i === c && ((d < 0 && r === 0) || (d > 0 && r === N - 1))) continue;
          }
          if (scope === 'own' || g.opts.mustOwn) {
            var has = false;
            for (var j = 0; j < N; j++) {
              var id = axes[a] === 'r' ? i * N + j : j * N + i;
              if (g.board[id] === p) { has = true; break; }
            }
            if (!has) continue;
          }
          cand.push({ axis: axes[a], idx: i, d: d });
        }
      }
    }
    return cand;
  }

  function combo(g, mv) {
    var t = clone(g);
    t.board[mv.i] = g.turn;
    t.lastPlace = mv.i;
    applyShift(t, mv.sh.axis, mv.sh.idx, mv.sh.d);
    return t;
  }

  /* 지금 바로 이길 수 있는 수 (없으면 null) */
  function findWinMove(g, me) {
    var empty = emptyCells(g), i, s;
    for (i = 0; i < empty.length; i++) {
      var opts = shiftOptsAt(g, me, empty[i]);
      for (s = 0; s < opts.length; s++) {
        var t = clone(g);
        t.turn = me;
        t.board[empty[i]] = me;
        applyShift(t, opts[s].axis, opts[s].idx, opts[s].d);
        if (findFour(t.board, me)) {
          return { place: { t: 'place', i: empty[i] }, shift: { t: 'shift', axis: opts[s].axis, idx: opts[s].idx, d: opts[s].d } };
        }
      }
    }
    return null;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, a | 1);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }

  function topK(arr, k) {
    arr.sort(function (a, b) { return b.s - a.s; });
    return arr.slice(0, k);
  }

  /* 후보 수 목록: scope='placed'는 전수(36×4), 그 외는 놓기 topK × 밀기 topS 로 줄인다 */
  function moveCandidates(g, me, level, rnd) {
    var empty = emptyCells(g), i, s;
    var noise = level <= 0 ? 90 : (level === 1 ? 26 : 0);
    var out = [];
    if ((g.opts.shiftScope || 'any') === 'placed') {
      for (i = 0; i < empty.length; i++) {
        var opts = shiftOptsAt(g, me, empty[i]);
        for (s = 0; s < opts.length; s++) out.push({ i: empty[i], sh: opts[s], s: 0 });
      }
      return out;
    }
    var pls = [], h = clone(g);
    for (i = 0; i < empty.length; i++) {
      h.board[empty[i]] = me;
      var v = evaluate(h, me) + threats(h.board, me) * 240 - threats(h.board, 1 - me) * 140;
      h.board[empty[i]] = EMPTY;
      pls.push({ i: empty[i], s: v + rnd() * noise });
    }
    pls = topK(pls, level >= 2 ? 8 : 6);
    var hb = clone(g);
    hb.board[pls[0].i] = me;
    var shs = [];
    var all = shiftOptsAt(g, me, pls[0].i);
    for (s = 0; s < all.length; s++) {
      var hh = clone(hb);
      applyShift(hh, all[s].axis, all[s].idx, all[s].d);
      shs.push({ s: evaluate(hh, me) + threats(hh.board, me) * 120 + rnd() * noise, sh: all[s] });
    }
    shs = topK(shs, level >= 2 ? 8 : 6);
    for (i = 0; i < pls.length; i++) for (s = 0; s < shs.length; s++) out.push({ i: pls[i].i, sh: shs[s].sh, s: 0 });
    return out;
  }

  /* 상대 즉시 승리 수 개수(최대 cap) — 이중 위협 세기 */
  function countWinMoves(g, p, cap) {
    var empty = emptyCells(g), n = 0, i, s;
    for (i = 0; i < empty.length; i++) {
      var opts = shiftOptsAt(g, p, empty[i]);
      for (s = 0; s < opts.length; s++) {
        var t = clone(g);
        t.turn = p;
        t.board[empty[i]] = p;
        applyShift(t, opts[s].axis, opts[s].idx, opts[s].d);
        if (findFour(t.board, p)) { n++; if (n >= cap) return n; }
      }
    }
    return n;
  }

  function scoreMove(g, me, mv, level) {
    var t = combo(g, mv);
    var sc = evaluate(t, me) + threats(t.board, me) * 300 - threats(t.board, 1 - me) * 260;
    if (level === 1) sc -= threats(t.board, 1 - me) * 120;
    return sc;
  }

  /* 고수(level 2): 상위 후보만 상대 응수까지 본다 */
  function deepScore(g, me, mv) {
    var t = combo(g, mv);
    var sc = evaluate(t, me) + threats(t.board, me) * 300;
    var u = clone(t);
    u.turn = 1 - me; u.phase = 'place'; u.lastPlace = null;
    var ow = countWinMoves(u, 1 - me, 3);
    sc -= ow * 500000;
    if (!ow) {
      /* 상대 최선 응수 1수만 근사: 상대 위협 억제력 */
      sc -= threats(t.board, 1 - me) * 320;
      var bestOpp = 0;
      var empty = emptyCells(t), i, s;
      for (i = 0; i < empty.length; i++) {
        var opts = shiftOptsAt(t, 1 - me, empty[i]);
        for (s = 0; s < opts.length; s++) {
          var v = clone(t);
          v.board[empty[i]] = 1 - me;
          applyShift(v, opts[s].axis, opts[s].idx, opts[s].d);
          var q = evaluate(v, 1 - me);
          if (q > bestOpp) bestOpp = q;
        }
      }
      sc -= bestOpp * 0.55;
    }
    return sc;
  }

  function chooseTurn(g, level, rnd) {
    rnd = rnd || Math.random;
    var me = g.turn;
    if (g.winner >= 0) return null;
    if (g.phase === 'shift') return { shift: bestShift(g, me, level, rnd) };
    var win = findWinMove(g, me);
    if (win) return win;
    var empty = emptyCells(g);
    if (level <= 0) {
      /* 입문: 중앙 선호 + 무작위 */
      var best = empty[0], bs = -1e9;
      for (var i = 0; i < empty.length; i++) {
        var v = CENTER_W[empty[i]] * 2 + rnd() * 14;
        if (v > bs) { bs = v; best = empty[i]; }
      }
      var opts = shiftOptsAt(g, me, best);
      var sh = pick(opts, rnd) || { axis: 'r', idx: 0, d: 1 };
      return { place: { t: 'place', i: best }, shift: { t: 'shift', axis: sh.axis, idx: sh.idx, d: sh.d } };
    }
    var cand = moveCandidates(g, me, level, rnd);
    var pickMv = null, pickS = -1e18, k, s;
    var ranked = [];
    for (k = 0; k < cand.length; k++) ranked.push({ mv: cand[k], s: scoreMove(g, me, cand[k], level) + (level <= 0 ? rnd() * 90 : 0) });
    ranked = topK(ranked, level >= 2 ? 8 : 6);
    for (k = 0; k < ranked.length; k++) {
      if (level >= 2) s = deepScore(g, me, ranked[k].mv);
      else {
        var tt = combo(g, ranked[k].mv);
        var uu = clone(tt); uu.turn = 1 - me; uu.phase = 'place'; uu.lastPlace = null;
        s = ranked[k].s - countWinMoves(uu, 1 - me, 2) * 500000 + rnd() * 30;
      }
      if (s > pickS) { pickS = s; pickMv = ranked[k].mv; }
    }
    if (!pickMv) {
      var o2 = shiftOptsAt(g, me, empty[0]) || [];
      pickMv = { i: empty[0], sh: o2[0] || { axis: 'r', idx: 0, d: 1 } };
    }
    return { place: { t: 'place', i: pickMv.i }, shift: { t: 'shift', axis: pickMv.sh.axis, idx: pickMv.sh.idx, d: pickMv.sh.d } };
  }

  function bestShift(g, me, level, rnd) {
    var shifts = legalShifts(g, me), best = shifts[0], bs = -1e9;
    for (var s = 0; s < shifts.length; s++) {
      var h = clone(g);
      applyShift(h, shifts[s].axis, shifts[s].idx, shifts[s].d);
      var v = evaluate(h, me) + (level <= 0 ? rnd() * 80 : 0);
      if (v > bs) { bs = v; best = shifts[s]; }
    }
    return { t: 'shift', axis: best.axis, idx: best.idx, d: best.d };
  }

  return {
    N: N, EMPTY: EMPTY, WINDOWS: WINDOWS, CENTER_W: CENTER_W,
    createGame: createGame, clone: clone, applyAction: applyAction,
    legalShifts: legalShifts, emptyCells: emptyCells, shiftMap: shiftMap, applyShift: applyShift,
    isForbidden: isForbidden, forbiddenShift: forbiddenShift, shiftOptsAt: shiftOptsAt,
    findFour: findFour, longestRun: longestRun, resolve: resolve,
    evaluate: evaluate, threats: threats, findWinMove: findWinMove, countWinMoves: countWinMoves,
    chooseTurn: chooseTurn, mulberry32: mulberry32, DEFAULTS: DEFAULTS
  };
});
