/* =====================================================================
   스택오목 (StackOmok) — 게임 엔진 v1.0
   100% 자체 규칙 · 9×9 보드 · 3단 기물(초석→탑→성채) · 놓기/합체 2가지 행동
   DOM 의존 0 → Node(밸런스 시뮬레이션)와 브라우저(앱)에서 같은 코드를 쓴다.
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') module.exports = factory();
  else root.StackOmokEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var N = 9;                 // 보드 한 변
  var MAX_TURNS = 30;        // 각 플레이어 행동 수(턴) 상한
  var RANK_VALUE = [0, 1, 3, 9];   // 초석 1 · 탑 3 · 성채 9
  var WIN_CITADELS = 2;      // 상대 성채 2개 격파 시 즉시 승리

  /* 완성된 규칙(앱·시뮬레이션이 같은 값을 쓴다) */
  var RULES = { neutral: true, firstZone: 'ring', bonus: 'none', maxTurns: MAX_TURNS };

  var DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var DIRS8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  var LINES4 = [[0, 1], [1, 0], [1, 1], [1, -1]];   // 가로·세로·대각 2방향

  function idx(r, c) { return r * N + c; }
  function rowOf(i) { return (i / N) | 0; }
  function colOf(i) { return i % N; }
  function inB(r, c) { return r >= 0 && r < N && c >= 0 && c < N; }
  function cheb(a, b) {
    return Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b)));
  }

  function createGame(opts) {
    opts = opts || {};
    var st = {
      n: N,
      own: new Int8Array(N * N),      // 0 없음 · 1 플레이어1 · 2 플레이어2
      rank: new Int8Array(N * N),     // 0 없음 · 1 초석 · 2 탑 · 3 성채
      turn: 0,
      acts: [0, 0],                   // 플레이어별 행동 수
      cit: [0, 0],                    // 플레이어별로 격파한 상대 성채 수
      caps: [0, 0],                   // 플레이어별 포획(밀치기로 밀려난 것 포함) 수
      winner: -1,                     // -1 진행 · 0/1 승자 · 2 무승부
      reason: '',
      maxTurns: opts.maxTurns || MAX_TURNS,
      bonus: opts.bonus || 'none',       // 'p2double': 후공 첫 턴에 초석 2개
      bonusUsed: false,
      firstZone: opts.firstZone || 'free',  // 'ring'·'corner'·'mid': 선공 첫 수 제한, 'free': 제한 없음
      neutral: opts.neutral ? 40 : -1,     // 중앙 성채 터(중립 벽)
      pairHint: -1,
      ply: 0,
      last: null                      // 마지막 행동(하이라이트용)
    };
    if (opts.neutral) { st.own[40] = 3; }   // 중앙 중립 벽(성채 터)
    return st;
  }

  function clone(s) {
    return {
      n: s.n,
      own: new Int8Array(s.own),
      rank: new Int8Array(s.rank),
      turn: s.turn,
      acts: s.acts.slice(),
      cit: s.cit.slice(),
      caps: s.caps.slice(),
      winner: s.winner,
      reason: s.reason,
      maxTurns: s.maxTurns,
      bonus: s.bonus,
      bonusUsed: s.bonusUsed,
      firstZone: s.firstZone,
      neutral: s.neutral,
      pairHint: s.pairHint,
      ply: s.ply,
      last: s.last,
      line: s.line || null
    };
  }

  function E_opp(p) { return p === 0 ? 1 : 0; }
  var opp = E_opp;

  /* 선공 첫 수 구역: any(중앙 3×3) · corner(모서리) · ring(가장자리) · mid(중앙 3×3 바깥 한 겹) */
  function firstZoneOk(s, i) {
    if (s.neutral === i) return false;
    if (s.firstZone === 'free') return true;
    var r = rowOf(i), c = colOf(i);
    if (s.firstZone === 'corner') return (r === 0 || r === 8) && (c === 0 || c === 8);
    if (s.firstZone === 'ring') return r === 0 || r === 8 || c === 0 || c === 8;
    if (s.firstZone === 'mid') return cheb(i, 40) === 2;
    return cheb(i, 40) <= 1;
  }

  /* ---------- 합체 착지 칸 계산 ---------- */
  /* a,b: 합체할 내 기물 두 칸. 반환: [{i, kind:'empty'|'push'|'capture', to?}] */
  function landings(s, a, b) {
    var p = s.turn + 1;
    var r = s.rank[a];
    if (s.own[a] !== p || s.own[b] !== p || r !== s.rank[b] || r < 1 || r > 2) return [];
    var nr = r + 1;
    var set = {};
    function add(i) { set[i] = 1; }
    var cells = [a, b];
    var dirs = (r === 1) ? DIRS4 : DIRS8;
    var maxStep = (r === 1) ? 1 : 2;
    for (var k = 0; k < cells.length; k++) {
      var base = cells[k], br = rowOf(base), bc = colOf(base);
      for (var d = 0; d < dirs.length; d++) {
        for (var step = 1; step <= maxStep; step++) {
          var rr = br + dirs[d][0] * step, cc = bc + dirs[d][1] * step;
          if (!inB(rr, cc)) break;
          add(idx(rr, cc));
        }
      }
    }
    var out = [];
    for (var key in set) {
      var i = +key;
      if (i === a || i === b) { out.push({ i: i, kind: 'empty' }); continue; }
      if (s.own[i] === 0) { out.push({ i: i, kind: 'empty' }); continue; }
      if (s.own[i] === p) continue;                       // 내 기물 위에는 못 놓는다
      if (s.own[i] === 3) continue;                       // 중립 벽은 밀 수도 잡을 수도 없다
      if (nr === 2) {                                      // 탑: 상대 초석만 밀어낸다
        if (s.rank[i] !== 1) continue;
        var from = orthFrom(a, i) ? a : b;
        var dr = Math.sign(rowOf(i) - rowOf(from)), dc = Math.sign(colOf(i) - colOf(from));
        var pr = rowOf(i) + dr, pc = colOf(i) + dc;
        if (!inB(pr, pc)) out.push({ i: i, kind: 'push', to: -1 });
        else {
          var pi = idx(pr, pc);
          if (s.own[pi] !== 0) out.push({ i: i, kind: 'push', to: -1 });
          else out.push({ i: i, kind: 'push', to: pi });
        }
      } else {                                             // 성채: 상대 기물 포획
        out.push({ i: i, kind: 'capture' });
      }
    }
    return out;
  }
  /* 두 칸이 정확히 상하좌우 한 칸 이웃인가(밀치기 방향 계산용) */
  function orthFrom(from, to) {
    return cheb(from, to) === 1 && (rowOf(from) === rowOf(to) || colOf(from) === colOf(to));
  }

  /* 한 칸(i)에 그 기물을 놓을 수 있는지 — UI 검증용 */
  function landingInfo(s, a, b, i) {
    var L = landings(s, a, b);
    for (var k = 0; k < L.length; k++) if (L[k].i === i) return L[k];
    return null;
  }

  /* ---------- 행동 적용 ---------- */
  function applyAction(s, act) {
    if (!act) return { ok: false, err: 'no-action' };
    if (s.winner >= 0) return { ok: false, err: 'finished' };
    var p = s.turn;

    if (act.t === 'place') {
      var i = act.i | 0;
      if (i < 0 || i >= N * N) return { ok: false, err: 'out' };
      if (s.own[i] !== 0) return { ok: false, err: 'occupied' };
      if (s.ply === 0 && !firstZoneOk(s, i)) return { ok: false, err: 'first-zone' };
      s.own[i] = p + 1; s.rank[i] = 1;
      s.last = { t: 'place', p: p, i: i, rank: 1 };
      return post(s, p);
    }

    if (act.t === 'merge') {
      var a = act.a | 0, b = act.b | 0, li = act.i | 0;
      if (a === b) return { ok: false, err: 'same-cell' };
      if (s.own[a] !== p + 1 || s.own[b] !== p + 1) return { ok: false, err: 'not-mine' };
      var r = s.rank[a];
      if (r < 1 || r > 2 || s.rank[b] !== r) return { ok: false, err: 'rank' };
      if (cheb(a, b) !== 1) return { ok: false, err: 'not-adjacent' };
      var info = landingInfo(s, a, b, li);
      if (!info) return { ok: false, err: 'bad-landing' };
      var nr = r + 1;
      var captured = 0, pushed = 0;
      s.own[a] = 0; s.rank[a] = 0; s.own[b] = 0; s.rank[b] = 0;
      if (info.kind === 'capture') {
        if (s.rank[li] === 3) s.cit[p] += 1;        // 상대 성채 격파
        s.own[li] = 0; s.rank[li] = 0;
        captured = 1; s.caps[p] += 1;
      } else if (info.kind === 'push') {
        if (info.to < 0) {                          // 밀려날 곳이 없으면 깨진다
          s.own[li] = 0; s.rank[li] = 0; captured = 1;
        } else {
          s.own[info.to] = s.own[li]; s.rank[info.to] = s.rank[li];
          s.own[li] = 0; s.rank[li] = 0; pushed = 1;
        }
        s.caps[p] += 1;
      }
      s.own[li] = p + 1; s.rank[li] = nr;
      s.last = { t: 'merge', p: p, a: a, b: b, i: li, rank: nr, captured: captured, pushed: pushed };
      return post(s, p);
    }
    return { ok: false, err: 'bad-action' };
  }

  function post(s, p) {
    s.ply++;
    s.acts[p] += 1;
    var ln = findLine(s, p);
    if (ln) { s.winner = p; s.reason = 'line5'; s.line = ln; return { ok: true }; }
    if (s.cit[p] >= WIN_CITADELS) { s.winner = p; s.reason = 'citadel'; return { ok: true }; }
    if (s.acts[0] >= s.maxTurns && s.acts[1] >= s.maxTurns) {
      var w = compareScore(s);
      s.winner = w; s.reason = 'score'; return { ok: true };
    }
    if (s.bonus === 'p2double' && p === 1 && !s.bonusUsed && s.acts[1] === 1) {
      s.bonusUsed = true;                      // 후공 보정: 한 번 더 둔다
      return { ok: true };
    }
    s.turn = opp(p);
    return { ok: true };
  }

  /* ---------- 5줄 판정 ---------- */
  function findLine(s, p) {
    var want = p + 1;
    for (var d = 0; d < LINES4.length; d++) {
      var dr = LINES4[d][0], dc = LINES4[d][1];
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var pr = r - dr, pc = c - dc;
          if (inB(pr, pc) && s.own[idx(pr, pc)] === want) continue;   // 시작 칸만
          var cells = [];
          var rr = r, cc = c;
          while (inB(rr, cc) && s.own[idx(rr, cc)] === want) {
            cells.push(idx(rr, cc)); rr += dr; cc += dc;
          }
          if (cells.length >= 5) return cells;
          if (cells.length) { c += cells.length - 1; }
        }
      }
    }
    return null;
  }
  function hasLine(s, p) { return !!findLine(s, p); }

  /* ---------- 점수 ---------- */
  function count(s, p) {
    var want = p + 1, st = 0, tw = 0, ci = 0;
    for (var i = 0; i < N * N; i++) {
      if (s.own[i] !== want) continue;
      if (s.rank[i] === 1) st++;
      else if (s.rank[i] === 2) tw++;
      else if (s.rank[i] === 3) ci++;
    }
    return { stones: st, towers: tw, citadels: ci, value: st + tw * 3 + ci * 9 };
  }

  /* 동점 방지: 점수 → 성채 → 탑 → 초석 → 포획 → 구조 우세 → 후공(코미) */
  function compareScore(s) {
    var a = count(s, 0), b = count(s, 1);
    if (a.value !== b.value) return a.value > b.value ? 0 : 1;
    if (a.citadels !== b.citadels) return a.citadels > b.citadels ? 0 : 1;
    if (a.towers !== b.towers) return a.towers > b.towers ? 0 : 1;
    if (a.stones !== b.stones) return a.stones > b.stones ? 0 : 1;
    if (s.caps[0] !== s.caps[1]) return s.caps[0] > s.caps[1] ? 0 : 1;
    var ea = potential(s, 0), eb = potential(s, 1);
    if (Math.abs(ea - eb) > 0.5) return ea > eb ? 0 : 1;
    return 1;   // 그래도 같으면 후공 승(코미)
  }

  /* ---------- 평가 ---------- */
  /* 5칸 창(가로·세로·대각) 단위 위협 분석: 즉시 승리 칸과 잠재력을 한 번에 센다 */
  var WINDOWS = (function () {
    var w = [];
    function add(cells) { if (cells.length === 5) w.push(cells); }
    for (var r = 0; r < N; r++) for (var c = 0; c + 4 < N; c++) add([idx(r, c), idx(r, c + 1), idx(r, c + 2), idx(r, c + 3), idx(r, c + 4)]);
    for (var c2 = 0; c2 < N; c2++) for (var r2 = 0; r2 + 4 < N; r2++) add([idx(r2, c2), idx(r2 + 1, c2), idx(r2 + 2, c2), idx(r2 + 3, c2), idx(r2 + 4, c2)]);
    for (var r3 = 0; r3 + 4 < N; r3++) for (var c3 = 0; c3 + 4 < N; c3++) add([idx(r3, c3), idx(r3 + 1, c3 + 1), idx(r3 + 2, c3 + 2), idx(r3 + 3, c3 + 3), idx(r3 + 4, c3 + 4)]);
    for (var r4 = 0; r4 + 4 < N; r4++) for (var c4 = 4; c4 < N; c4++) add([idx(r4, c4), idx(r4 + 1, c4 - 1), idx(r4 + 2, c4 - 2), idx(r4 + 3, c4 - 3), idx(r4 + 4, c4 - 4)]);
    return w;
  })();
  var W_EMPTY = [0, 0.28, 3.2, 34, 520, 0];   // 창 안의 내 돌 수 → 잠재력
  var _mark1 = new Int16Array(N * N), _mark2 = new Int16Array(N * N), _stamp = 0;

  function threats(s) {
    _stamp++;
    var pot1 = 0, pot2 = 0, w1 = 0, w2 = 0;
    for (var k = 0; k < WINDOWS.length; k++) {
      var win = WINDOWS[k], a = 0, b = 0, empty = -1, wall = false;
      for (var j = 0; j < 5; j++) {
        var v = s.own[win[j]];
        if (v === 1) a++; else if (v === 2) b++; else if (v === 3) { wall = true; break; } else empty = win[j];
      }
      if (wall) continue;                        // 중립 벽이 낀 창은 성립하지 않는다
      if (a && b) continue;                      // 양쪽이 섞인 창은 위협 0
      if (!a && !b) continue;
      var p = a ? a : b;
      if (p === 4) {
        if (a) { if (_mark1[empty] !== _stamp) { _mark1[empty] = _stamp; w1++; } }
        else { if (_mark2[empty] !== _stamp) { _mark2[empty] = _stamp; w2++; } }
      } else if (a) pot1 += W_EMPTY[p];
      else pot2 += W_EMPTY[p];
    }
    return { pot1: pot1, pot2: pot2, w1: w1, w2: w2 };
  }
  function potential(s, p) { return p === 0 ? threats(s).pot1 : threats(s).pot2; }

  /* 열린 3(양쪽이 빈 3연) — 다음 수에 '양쪽 열린 4'를 만드는 강제 위협 */
  function patternStats(s, p) {
    var want = p + 1, o3 = 0, o4 = 0, o2 = 0;
    for (var d = 0; d < LINES4.length; d++) {
      var dr = LINES4[d][0], dc = LINES4[d][1];
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        var pr = r - dr, pc = c - dc;
        if (inB(pr, pc) && s.own[idx(pr, pc)] === want) continue;
        if (s.own[idx(r, c)] !== want) continue;
        var len = 0, rr = r, cc = c;
        while (inB(rr, cc) && s.own[idx(rr, cc)] === want) { len++; rr += dr; cc += dc; }
        var openA = inB(pr, pc) && s.own[idx(pr, pc)] === 0;
        var openB = inB(rr, cc) && s.own[idx(rr, cc)] === 0;
        if (openA && openB) {
          if (len === 2) o2++;
          else if (len === 3) o3++;
          else if (len === 4) o4++;
        }
        c += len - 1;
      }
    }
    return { o2: o2, o3: o3, o4: o4 };
  }

  function pieceScore(s, p) {
    var c = count(s, p);
    var v = c.value * 0.45 + s.cit[p] * 30 + s.caps[p] * 2.4;
    var center = 0;
    for (var i = 0; i < N * N; i++) {
      if (s.own[i] !== p + 1) continue;
      center += (4 - cheb(i, 40)) * 0.1;
    }
    return v + center;
  }

  /* p 관점 평가(클수록 p에게 좋다). 수를 둔 뒤 상대 차례이므로 상대의 즉시 승리 칸을 크게 벌한다. */
  function evaluate(s, p, opts) {
    if (s.winner === p) return 1e9;
    if (s.winner === E_opp(p)) return -1e9;
    var t = threats(s);
    var myPot = p === 0 ? t.pot1 : t.pot2;
    var opPot = p === 0 ? t.pot2 : t.pot1;
    var myW = p === 0 ? t.w1 : t.w2;
    var opW = p === 0 ? t.w2 : t.w1;
    var v = myPot - opPot * 1.05 + pieceScore(s, p) - pieceScore(s, E_opp(p));
    var my3 = patternStats(s, p), op3 = patternStats(s, E_opp(p));
    v += my3.o3 * 3200 + my3.o4 * 9000 - (op3.o3 * 5200 + op3.o4 * 14000);
    if (my3.o3 + my3.o4 >= 2) v += 220000;                 // 이중 위협
    if (op3.o3 + op3.o4 >= 2) v -= 320000;
    if (myW >= 2) v += 2.2e6;                 // 내 양쪽 위협 = 사실상 승리
    else if (myW === 1) v += 4200;            // 다음 수 승리 칸 1개(상대가 막아야 함)
    if (opW >= 2) v -= 2.4e6;
    else if (opW === 1) v -= 1.2e7;           // 상대가 다음 수에 이긴다
    return v;
  }

  /* ---------- 후보 수 생성 ---------- */
  /* prune:true 이면 기물 주변(체비쇼프 2)으로 놓기 후보를 좁힌다(AI 속도) */
  function genMoves(s, opts) {
    opts = opts || {};
    var p = s.turn, out = [];
    var occ = 0, near = new Uint8Array(N * N);
    for (var i = 0; i < N * N; i++) if (s.own[i] === 1 || s.own[i] === 2) occ++;
    if (occ === 0) {
      if (s.firstZone !== 'any' && s.firstZone !== 'free') {
        for (var z = 0; z < N * N; z++) if (firstZoneOk(s, z)) out.push({ t: 'place', i: z });
        return out;
      }
      for (var rr0 = 3; rr0 <= 5; rr0++) for (var cc0 = 3; cc0 <= 5; cc0++) { if (idx(rr0, cc0) !== s.neutral) out.push({ t: 'place', i: idx(rr0, cc0) }); }
      return out;
    }
    if (opts.prune === false) {
      for (var j = 0; j < N * N; j++) if (s.own[j] === 0) out.push({ t: 'place', i: j });
    } else {
      for (var k = 0; k < N * N; k++) {
        if (!s.own[k]) continue;
        var r0 = rowOf(k), c0 = colOf(k);
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) {
          var rr = r0 + dr, cc = c0 + dc;
          if (inB(rr, cc) && s.own[idx(rr, cc)] === 0) near[idx(rr, cc)] = 1;
        }
      }
      for (var q = 0; q < N * N; q++) if (near[q]) out.push({ t: 'place', i: q });
    }
    // 합체 후보
    var seen = {};
    for (var a = 0; a < N * N; a++) {
      if (s.own[a] !== p + 1) continue;
      var ra = s.rank[a];
      if (ra < 1 || ra > 2) continue;
      var ar = rowOf(a), ac = colOf(a);
      for (var d2 = 0; d2 < DIRS8.length; d2++) {
        var br = ar + DIRS8[d2][0], bc = ac + DIRS8[d2][1];
        if (!inB(br, bc)) continue;
        var b = idx(br, bc);
        if (s.own[b] !== p + 1 || s.rank[b] !== ra) continue;
        var lo = Math.min(a, b), hi = Math.max(a, b);
        var key = lo * 100 + hi;
        if (seen[key]) continue;
        seen[key] = 1;
        var L = landings(s, lo, hi);
        for (var m = 0; m < L.length; m++) out.push({ t: 'merge', a: lo, b: hi, i: L[m].i });
      }
    }
    return out;
  }

  /* ---------- AI ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* 후보 수를 얕게 평가해 정렬 (clone + apply + eval) */
  function rankMoves(s, p, moves, noise, rng) {
    rng = rng || Math.random;
    var scored = [];
    for (var k = 0; k < moves.length; k++) {
      var c = clone(s);
      var r = applyAction(c, moves[k]);
      if (!r.ok) continue;
      var v = evaluate(c, p);
      if (noise) v += (rng() - 0.5) * noise;
      scored.push({ m: moves[k], v: v });
    }
    scored.sort(function (x, y) { return y.v - x.v; });
    return scored;
  }

  /* 상대 최선 응수를 가정한 2수 값 */
  function searchValue(s, p, act, width, noise, rng) {
    var c2 = clone(s);
    var r2 = applyAction(c2, act);
    if (!r2.ok) return -Infinity;
    if (c2.winner === p) return 1e9;
    if (c2.winner >= 0) return -1e9;
    var rep = genMoves(c2, { prune: true });
    var scored = rankMoves(c2, E_opp(p), rep, noise ? noise * 0.5 : 0, rng);
    if (!scored.length) return evaluate(c2, p);
    var worst = Infinity;
    var lim = Math.min(width, scored.length);
    for (var q = 0; q < lim; q++) {
      var c3 = clone(c2);
      applyAction(c3, scored[q].m);
      var v = evaluate(c3, p);
      if (v < worst) worst = v;
    }
    return worst;
  }

  function pickTop(scored, k) { return scored.slice(0, Math.max(1, k)); }

  /* level: 0 입문(1수+실수) · 1 보통(2수) · 2 고수(2수 확장) */
  function aiChoose(s, level, rng) {
    rng = rng || Math.random;
    if (s.winner >= 0) return null;
    var p = s.turn;
    var moves = genMoves(s, { prune: true });
    if (!moves.length) return null;
    var noise = level <= 0 ? 12 : level === 1 ? 3 : 1;
    var scored = rankMoves(s, p, moves, noise, rng);

    if (level <= 0) {
      if (rng() < 0.1) return moves[(rng() * moves.length) | 0];
      var pool = pickTop(scored, Math.max(1, Math.ceil(scored.length * 0.35)));
      return (pool[(rng() * pool.length) | 0] || scored[0]).m;
    }
    var width = level === 1 ? 5 : 6;
    var cand = pickTop(scored, level === 1 ? 8 : 12);
    var vals = [];
    for (var t = 0; t < cand.length; t++) {
      var v = searchValue(s, p, cand[t].m, width, noise, rng);
      vals.push({ m: cand[t].m, v: v });
    }
    vals.sort(function (a, b) { return b.v - a.v; });
    if (!vals.length) return scored[0].m;
    if (level >= 2) return vals[0].m;
    // 보통 난이도: '거의 같은' 상위 수 중에서만 확률적으로 고른다(큰 실수 금지)
    var bestV = vals[0].v;
    var margin = Math.max(6, Math.abs(bestV) * 0.04);
    var pool = [];
    for (var z2 = 0; z2 < vals.length && pool.length < 3; z2++) {
      if (vals[z2].v >= bestV - margin) pool.push(vals[z2].m); else break;
    }
    var k = pool.length, r = rng(), acc = 0;
    var w = k === 1 ? [1] : k === 2 ? [0.72, 0.28] : [0.58, 0.28, 0.14];
    for (var q = 0; q < k; q++) { acc += w[q]; if (r <= acc) return pool[q]; }
    return pool[0];
  }

  /* ---------- 추천 이유(힌트) ---------- */
  function bestRun(s, p) {
    var best = 0;
    for (var d = 0; d < LINES4.length; d++) {
      var dr = LINES4[d][0], dc = LINES4[d][1];
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
        var pr = r - dr, pc = c - dc;
        if (inB(pr, pc) && s.own[idx(pr, pc)] === p + 1) continue;
        if (s.own[idx(r, c)] !== p + 1) continue;
        var len = 0, rr = r, cc = c;
        while (inB(rr, cc) && s.own[idx(rr, cc)] === p + 1) { len++; rr += dr; cc += dc; }
        if (len > best) best = len;
        c += len - 1;
      }
    }
    return best;
  }

  /* 행동을 둔 뒤의 결과로 짧은 이유 키를 만든다(다국어는 UI에서 번역) */
  function moveReason(s, act) {
    var p = s.turn;
    if (s.ply === 0) return { key: 'hintOpening' };
    var beforeOpp = bestRun(s, opp(p));
    var c = clone(s);
    var r = applyAction(c, act);
    if (!r.ok) return { key: 'hintCenter' };
    if (c.winner === p && c.reason === 'line5') return { key: 'hintWin' };
    if (c.winner === p && c.reason === 'citadel') return { key: 'hintCitadelWin' };
    var mine = bestRun(c, p), theirs = bestRun(c, opp(p));
    if (beforeOpp >= 4 && theirs < beforeOpp) return { key: 'hintBlock' };
    if (act.t === 'merge' && c.last && c.last.captured) return { key: 'hintCapture' };
    if (mine >= 4) return { key: 'hintFour' };
    if (act.t === 'merge') return { key: c.last && c.last.rank === 3 ? 'hintCitadel' : 'hintTower' };
    if (mine >= 3) return { key: 'hintThree' };
    return { key: 'hintCenter' };
  }

  function newMatch(extra) {
    var o = { neutral: RULES.neutral, firstZone: RULES.firstZone, bonus: RULES.bonus, maxTurns: RULES.maxTurns };
    if (extra) for (var k in extra) if (extra[k] !== undefined) o[k] = extra[k];
    return createGame(o);
  }

  return {
    N: N, MAX_TURNS: MAX_TURNS, RANK_VALUE: RANK_VALUE, WIN_CITADELS: WIN_CITADELS, RULES: RULES,
    createGame: createGame, newMatch: newMatch, firstZoneOk: firstZoneOk, clone: clone, applyAction: applyAction,
    landings: landings, landingInfo: landingInfo, genMoves: genMoves,
    findLine: findLine, hasLine: hasLine, count: count, compareScore: compareScore,
    potential: potential, evaluate: evaluate, aiChoose: aiChoose, mulberry32: mulberry32,
    bestRun: bestRun, moveReason: moveReason, idx: idx, rowOf: rowOf, colOf: colOf, opp: opp
  };
});
