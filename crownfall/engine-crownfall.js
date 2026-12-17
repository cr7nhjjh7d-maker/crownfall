/* =====================================================================
   CrownFall (크라운폴) — 순수 게임 엔진
   왕의 이동 + 폴리오미노(블록) 영토 타일 + 영토가 벽이 되는 바둑식 압박
   DOM 의존 0 · 외부 라이브러리 0 · Node/browser 공용
   ---------------------------------------------------------------------
   규칙 요약
   - 7×7, 중앙 (3,3) = 왕좌. 왕 1 + 선봉 2 로 시작.
   - 매 턴 2스텝: 기물 1회 이동 + 타일 1개 배치(순서 자유).
   - 왕: 8방향 1칸. 상대 영토·기물·상대 왕 인접칸·선봉의 공격칸으로 못 감.
   - 선봉: 직선·대각 최대 2칸. 상대 선봉/왕을 잡을 수 있음. 상대 영토 통과 불가.
   - 타일: 1~3칸 폴리오미노. 내 영토/내 기물에 닿게만, 빈 칸에만, 왕좌 칸 제외.
   - 승리: ① 상대 왕의 갈 칸 0(포위) ② 내 왕이 왕좌에서 2턴 연속 버티기
           ③ 타일 소진/30턴 후 영토 우위
   ---------------------------------------------------------------------
   확장 지점(모듈형): VARIANTS 에 규칙 세트를 등록하면 스택오목·시프트링크·
   카드/특수능력 같은 변형을 같은 엔진 위에 얹을 수 있다.
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') module.exports = factory();
  else root.CrownFallEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SIZE = 7;
  var THRONE = 3 * SIZE + 3;           /* (3,3) */
  var EMPTY = -1;
  var CROWN = 1, VANGUARD = 2;
  var P1 = 0, P2 = 1;

  /* ---------- 타일(폴리오미노) 정의 : 1~3칸 (+ 카드 전용 2×2 큰 타일) ---------- */
  var TILE_DEFS = {
    M1: { id: 'M1', cells: [[0, 0]] },
    D2: { id: 'D2', cells: [[0, 0], [1, 0]] },
    I3: { id: 'I3', cells: [[0, 0], [1, 0], [2, 0]] },
    L3: { id: 'L3', cells: [[0, 0], [1, 0], [0, 1]] },
    Q4: { id: 'Q4', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] }   /* 카드 「2×2 큰 타일」 전용 */
  };

  /* ---------- 전술 카드 (카드 전술 모드 전용 · 8종) ----------
     - 매 턴 손패 3장을 새로 받아 최대 1장 사용
     - 3턴마다(턴 종료 기준) 보상 카드 3장 중 1장을 덱에 추가 */
  var CARD_IDS = ['dash', 'shield', 'reroll', 'bigtile', 'vswap', 'shove', 'blast', 'cswap'];
  var CARD_TARGET = {
    dash: 'none', shield: 'cell', reroll: 'none', bigtile: 'none',
    vswap: 'enemy', shove: 'enemy', blast: 'cell', cswap: 'vanguard'
  };
  var CARD_WEIGHT = { dash: 3, shield: 3, reroll: 2, bigtile: 3, vswap: 2, shove: 2, blast: 3, cswap: 2 };
  var CARD_AI_PICK = { dash: 3, shield: 3, reroll: 1, bigtile: 3, vswap: 2, shove: 2, blast: 3, cswap: 2 };
  var START_DECK = ['dash', 'dash', 'shield', 'shield', 'reroll', 'bigtile'];
  var DIAG4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  var ROT_CACHE = {};
  function rotCells(id, rot) {
    var key = id + ':' + (rot & 3);
    if (ROT_CACHE[key]) return ROT_CACHE[key];
    var cells = TILE_DEFS[id].cells.map(function (c) { return [c[0], c[1]]; });
    for (var r = 0; r < (rot & 3); r++) cells = cells.map(function (c) { return [-c[1], c[0]]; });
    var minX = 99, minY = 99;
    cells.forEach(function (c) { if (c[0] < minX) minX = c[0]; if (c[1] < minY) minY = c[1]; });
    cells = cells.map(function (c) { return [c[0] - minX, c[1] - minY]; });
    ROT_CACHE[key] = cells;
    return cells;
  }
  function rotCount(id) {
    var seen = {}, n = 0;
    for (var r = 0; r < 4; r++) {
      var k = JSON.stringify(rotCells(id, r));
      if (!seen[k]) { seen[k] = 1; n++; }
    }
    return n;
  }

  /* ---------- 좌표 ---------- */
  function idx(x, y) { return y * SIZE + x; }
  function inBoard(x, y) { return x >= 0 && y >= 0 && x < SIZE && y < SIZE; }
  function xOf(i) { return i % SIZE; }
  function yOf(i) { return (i / SIZE) | 0; }
  function other(p) { return p === P1 ? P2 : P1; }
  function cheb(a, b) { return Math.abs(xOf(a) - xOf(b)) + Math.abs(yOf(a) - yOf(b)); }

  /* ---------- 시드 RNG ---------- */
  function nextRand(s) {
    var t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(nextRand(s) * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  /* ---------- 규칙 세트 ---------- */
  var START_POS = [
    { p: 0, k: 1, x: 1, y: 3 },   /* 선: 왕 */
    { p: 0, k: 2, x: 1, y: 1 },   /* 선: 선봉 */
    { p: 0, k: 2, x: 1, y: 5 },
    { p: 1, k: 1, x: 5, y: 3 },   /* 후: 왕 */
    { p: 1, k: 2, x: 5, y: 5 },
    { p: 1, k: 2, x: 5, y: 1 }
  ];
  var BAG_SPEC = [['M1', 4], ['D2', 6], ['L3', 3], ['I3', 1]];   /* 14장: 7×7 보드에 맞춘 타일 경제 */
  var VARIANTS = {
    crownfall: {
      id: 'crownfall',
      name: 'CrownFall',
      size: SIZE,
      throne: THRONE,
      holdNeed: 2,
      maxRounds: 30,
      bagSpec: BAG_SPEC,
      secondBonus: 'mono',        /* 후공 보너스: 첫 턴 타일 1회 추가(1칸) */
      checkRule: true,
      cards: false,
      start: START_POS
    },
    cards: {
      id: 'cards',
      name: 'CrownFall Card Tactics',
      size: SIZE,
      throne: THRONE,
      holdNeed: 2,
      maxRounds: 30,
      bagSpec: BAG_SPEC,
      secondBonus: 'mono',
      checkRule: true,
      cards: true,                /* 전술 카드 3장 손패 · 1턴 1장 · 3턴마다 보상 1장 */
      start: START_POS
    }
  };

  /* ---------- 게임 생성 ---------- */
  function createGame(opts) {
    opts = opts || {};
    var vr = VARIANTS[opts.variant || 'crownfall'];
    var s = {
      v: 1,
      variant: vr.id,
      size: vr.size,
      throne: vr.throne,
      holdNeed: opts.holdNeed || vr.holdNeed,
      maxRounds: opts.maxRounds || vr.maxRounds,
      checkRule: opts.checkRule === undefined ? vr.checkRule : !!opts.checkRule,
      round: 1,
      turn: opts.firstPlayer || 0,
      occ: [], kind: [], terr: [],
      thumb: [0, 0], cap: [0, 0], placedCount: [0, 0],
      hands: [[], []], bags: [[], []], bonusTile: [0, 0],
      moved: false, placed: false, placeCredit: 0, moveCredit: 0, secondBonus: vr.secondBonus, bonusUsed: 0, seq: 0, firstNoPlace: false,
      cards: !!vr.cards, cardUsed: false, turnsTaken: [0, 0], cardSeq: 0,
      deck: [[], []], cDiscard: [[], []], cHand: [[], []], rewards: [],
      autoReward: opts.autoReward ? [!!opts.autoReward[0], !!opts.autoReward[1]] : [false, false],
      winner: -1, reason: '', winBy: -1,
      rng: (opts.seed === undefined ? 20260529 : (opts.seed | 0)) >>> 0,
      hist: []
    };
    for (var i = 0; i < SIZE * SIZE; i++) { s.occ.push(EMPTY); s.kind.push(0); s.terr.push(EMPTY); }
    vr.start.forEach(function (st) { var t = idx(st.x, st.y); s.occ[t] = st.p; s.kind[t] = st.k; });
    if (opts.start) {
      for (var q = 0; q < s.occ.length; q++) { s.occ[q] = EMPTY; s.kind[q] = 0; }
      opts.start.forEach(function (st) { var t = idx(st.x, st.y); s.occ[t] = st.p; s.kind[t] = st.k; });
    }
    s.secondBonus = opts.secondBonus || vr.secondBonus;
    if (opts.komiP2) opts.komiP2.forEach(function (c) { var t = idx(c.x, c.y); if (s.terr[t] === EMPTY && s.occ[t] === EMPTY) s.terr[t] = P2; });
    [P1, P2].forEach(function (p) {
      var bag = [];
      (opts.bagSpec || vr.bagSpec).forEach(function (spec) {
        for (var n = 0; n < spec[1]; n++) bag.push({ id: spec[0], uid: p + '-' + spec[0] + '-' + n });
      });
      s.bags[p] = shuffle(s, bag);
      if (vr.secondBonus === 'tile' && p === P2) s.bonusTile[p] = 1;
    });
    ensureHand(s, s.turn);
    if (s.cards) {
      [P1, P2].forEach(function (p) {
        s.deck[p] = (opts.startDeck || START_DECK).slice();
        shuffle(s, s.deck[p]);
      });
      refreshCardHand(s, s.turn);
    }
    if (opts.firstNoPlace) { s.placed = true; s.hands[P1] = []; s.firstNoPlace = true; }
    return s;
  }

  function clone(s) {
    return {
      v: s.v, variant: s.variant, size: s.size, throne: s.throne,
      holdNeed: s.holdNeed, maxRounds: s.maxRounds, checkRule: s.checkRule,
      round: s.round, turn: s.turn,
      occ: s.occ.slice(), kind: s.kind.slice(), terr: s.terr.slice(),
      thumb: s.thumb.slice(), cap: s.cap.slice(), placedCount: s.placedCount.slice(),
      hands: [s.hands[0].slice(), s.hands[1].slice()],
      bags: [s.bags[0].slice(), s.bags[1].slice()],
      bonusTile: s.bonusTile.slice(),
      moved: s.moved, placed: s.placed, placeCredit: s.placeCredit, moveCredit: s.moveCredit, secondBonus: s.secondBonus, bonusUsed: s.bonusUsed, seq: s.seq,
      cards: s.cards, cardUsed: s.cardUsed, turnsTaken: s.turnsTaken.slice(), cardSeq: s.cardSeq,
      deck: [s.deck[0].slice(), s.deck[1].slice()],
      cDiscard: [s.cDiscard[0].slice(), s.cDiscard[1].slice()],
      cHand: [s.cHand[0].slice(), s.cHand[1].slice()],
      rewards: (s.rewards || []).map(function (r) { return { p: r.p, options: r.options.slice() }; }),
      autoReward: s.autoReward.slice(),
      winner: s.winner, reason: s.reason, winBy: s.winBy,
      rng: s.rng, hist: []
    };
  }

  function ensureHand(s, p) {
    while (s.hands[p].length < 2 && s.bags[p].length) s.hands[p].push(s.bags[p].pop());
  }

  function findCrown(s, p) {
    for (var i = 0; i < s.occ.length; i++) if (s.occ[i] === p && s.kind[i] === CROWN) return i;
    return -1;
  }
  function findVanguards(s, p) {
    var out = [];
    for (var i = 0; i < s.occ.length; i++) if (s.occ[i] === p && s.kind[i] === VANGUARD) out.push(i);
    return out;
  }

  /* ---------- 선봉 이동 ---------- */
  var DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  function vanguardMovesFrom(s, p, from) {
    var out = [];
    var fx = xOf(from), fy = yOf(from);
    for (var d = 0; d < 8; d++) {
      var dx = DIRS8[d][0], dy = DIRS8[d][1];
      for (var step = 1; step <= 2; step++) {
        var tx = fx + dx * step, ty = fy + dy * step;
        if (!inBoard(tx, ty)) break;
        var t = idx(tx, ty);
        if (s.terr[t] === other(p)) break;               /* 상대 영토는 벽 */
        if (t === s.throne && s.occ[t] === EMPTY) break; /* 왕좌는 왕만 밟는다 */
        if (s.occ[t] !== EMPTY) {
          if (s.occ[t] === other(p)) out.push({ from: from, to: t, cap: true, capKind: s.kind[t] });
          break;
        }
        out.push({ from: from, to: t, cap: false, capKind: 0 });
      }
    }
    return out;
  }

  /* 선봉의 공격 범위(다음 수에 닿는 칸) */
  function attackMap(s, p) {
    var key = '_atk' + p + '_' + s.seq;
    if (s[key]) return s[key];
    var map = new Uint8Array(SIZE * SIZE);
    findVanguards(s, p).forEach(function (v) {
      vanguardMovesFrom(s, p, v).forEach(function (m) { map[m.to] = 1; });
    });
    s[key] = map;
    return map;
  }
  function attackedBy(s, p, cell) {
    if (!s.checkRule) return false;
    return attackMap(s, p)[cell] === 1;
  }

  /* ---------- 왕의 합법 이동 ---------- */
  function crownMoves(s, p) {
    var out = [];
    var c = findCrown(s, p);
    if (c < 0) return out;
    var cx = xOf(c), cy = yOf(c);
    var e = findCrown(s, other(p));
    var ex = e >= 0 ? xOf(e) : -9, ey = e >= 0 ? yOf(e) : -9;
    var atk = s.checkRule ? attackMap(s, other(p)) : null;
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        var tx = cx + dx, ty = cy + dy;
        if (!inBoard(tx, ty)) continue;
        var t = idx(tx, ty);
        if (s.occ[t] !== EMPTY) {
          if (!(s.occ[t] === other(p) && s.kind[t] === VANGUARD)) continue;  /* 바로 옆 선봉만 잡음 */
          if (s.terr[t] === other(p)) continue;                              /* 상대 영토 위 선봉은 못 잡음 */
          if (e >= 0 && Math.abs(tx - ex) <= 1 && Math.abs(ty - ey) <= 1) continue;
          if (atk && atk[t]) continue;
          out.push(t);
          continue;
        }
        if (s.terr[t] === other(p)) continue;              /* 상대 영토는 벽 */
        if (e >= 0 && Math.abs(tx - ex) <= 1 && Math.abs(ty - ey) <= 1) continue;
        if (atk && atk[t]) continue;                       /* 선봉의 공격칸 금지 */
        out.push(t);
      }
    }
    return out;
  }

  function inCheck(s, p) {
    var c = findCrown(s, p);
    if (c < 0) return false;
    return attackedBy(s, other(p), c);
  }

  function legalMoves(s, p) {
    p = p === undefined ? s.turn : p;
    var out = [];
    var c = findCrown(s, p);
    if (c >= 0) crownMoves(s, p).forEach(function (t) { out.push({ t: 'move', from: c, to: t, cap: s.occ[t] !== EMPTY, kind: CROWN, capKind: s.kind[t] }); });
    findVanguards(s, p).forEach(function (v) {
      vanguardMovesFrom(s, p, v).forEach(function (m) {
        out.push({ t: 'move', from: m.from, to: m.to, cap: m.cap, kind: VANGUARD, capKind: m.capKind });
      });
    });
    return out;
  }

  /* ---------- 타일 ---------- */
  function cellsOfPlacement(id, rot, ox, oy) {
    var cs = rotCells(id, rot), out = [];
    for (var i = 0; i < cs.length; i++) {
      var x = ox + cs[i][0], y = oy + cs[i][1];
      if (!inBoard(x, y)) return null;
      out.push(idx(x, y));
    }
    return out;
  }

  function placementOk(s, p, cells) {
    for (var i = 0; i < cells.length; i++) {
      var t = cells[i];
      if (s.occ[t] !== EMPTY) return false;
      if (s.terr[t] !== EMPTY) return false;
      if (t === s.throne) return false;
    }
    for (var j = 0; j < cells.length; j++) {
      var x = xOf(cells[j]), y = yOf(cells[j]);
      for (var d = 0; d < 4; d++) {
        var nx = x + DIRS8[d][0], ny = y + DIRS8[d][1];
        if (!inBoard(nx, ny)) continue;
        var n = idx(nx, ny);
        if (s.terr[n] === p || s.occ[n] === p) return true;
      }
    }
    return false;
  }

  function legalPlacements(s, p) {
    p = p === undefined ? s.turn : p;
    var out = [], seen = {};
    for (var hi = 0; hi < s.hands[p].length; hi++) {
      var tile = s.hands[p][hi];
      var rc = rotCount(tile.id);
      for (var r = 0; r < rc; r++) {
        var cs = rotCells(tile.id, r), maxX = 0, maxY = 0;
        cs.forEach(function (c) { if (c[0] > maxX) maxX = c[0]; if (c[1] > maxY) maxY = c[1]; });
        for (var oy = 0; oy + maxY < SIZE; oy++) {
          for (var ox = 0; ox + maxX < SIZE; ox++) {
            var cells = cellsOfPlacement(tile.id, r, ox, oy);
            if (!cells || !placementOk(s, p, cells)) continue;
            var key = hi + '|' + r + '|' + ox + '|' + oy;
            if (seen[key]) continue;
            seen[key] = 1;
            out.push({ t: 'place', hi: hi, id: tile.id, uid: tile.uid, rot: r, ox: ox, oy: oy, cells: cells });
          }
        }
      }
    }
    return out;
  }
  function canPlaceAny(s, p) { return legalPlacements(s, p === undefined ? s.turn : p).length > 0; }

  /* ---------- 승리 ---------- */
  function setWin(s, winner, reason) { s.winner = winner; s.winBy = winner; s.reason = reason; }

  function checkTrap(s, actor) {
    if (s.winner >= 0) return;
    var a = crownMoves(s, P1).length, b = crownMoves(s, P2).length;
    if (a === 0 && b === 0) { setWin(s, actor === undefined ? s.turn : actor, 'trap'); return; }
    if (a === 0) { setWin(s, P2, 'trap'); return; }
    if (b === 0) { setWin(s, P1, 'trap'); }
  }

  function territoryCount(s, p) {
    var n = 0;
    for (var i = 0; i < s.terr.length; i++) if (s.terr[i] === p) n++;
    return n;
  }

  function finishByTerritory(s) {
    var a = territoryCount(s, P1), b = territoryCount(s, P2);
    if (a !== b) { setWin(s, a > b ? P1 : P2, 'territory'); return; }
    var ma = crownMoves(s, P1).length, mb = crownMoves(s, P2).length;
    if (ma !== mb) { setWin(s, ma > mb ? P1 : P2, 'territory'); return; }
    if (s.cap[P1] !== s.cap[P2]) { setWin(s, s.cap[P1] > s.cap[P2] ? P1 : P2, 'territory'); return; }
    var da = cheb(findCrown(s, P1), THRONE), db = cheb(findCrown(s, P2), THRONE);
    if (da !== db) { setWin(s, da < db ? P1 : P2, 'territory'); return; }
    setWin(s, P1, 'territory');
  }

  function tilesLeft(s, p) { return s.bags[p].length + s.hands[p].length; }

  /* ---------- 턴 종료 ---------- */
  function endTurn(s) {
    var p = s.turn;
    var c = findCrown(s, p);
    if (c === s.throne && !inCheck(s, p)) {
      s.thumb[p] += 1;
      if (s.thumb[p] >= s.holdNeed) { setWin(s, p, 'throne'); return; }
    } else {
      s.thumb[p] = 0;
    }

    while (s.hands[p].length) s.bags[p].unshift(s.hands[p].pop());
    s.turnsTaken[p] += 1;
    s.turn = other(p);
    s.moved = false;
    s.placed = false;
    s.placeCredit = 0;
    s.moveCredit = 0;
    s.cardUsed = false;
    s.seq += 1;
    if (s.turn === P1) s.round += 1;
    if (s.round > s.maxRounds) { s.round = s.maxRounds; finishByTerritory(s); return; }
    if (tilesLeft(s, P1) === 0 && tilesLeft(s, P2) === 0) { finishByTerritory(s); return; }
    ensureHand(s, s.turn);
    if (s.cards) refreshCardHand(s, s.turn);
    grantSecondBonus(s);
    checkTrap(s, s.turn);
    if (s.winner < 0 && s.cards) grantReward(s, p);
  }

  /* ---------- 전술 카드 : 덱 · 손패 · 보상 ---------- */
  function refreshCardHand(s, p) {
    var old = s.cHand[p] || [];
    for (var i = 0; i < old.length; i++) s.cDiscard[p].push(old[i].id);
    s.cHand[p] = [];
    drawCards(s, p, 3);
  }
  function drawCards(s, p, n) {
    for (var k = 0; k < n; k++) {
      if (!s.deck[p].length) {
        if (!s.cDiscard[p].length) break;
        s.deck[p] = shuffle(s, s.cDiscard[p]);
        s.cDiscard[p] = [];
      }
      var id = s.deck[p].pop();
      s.cHand[p].push({ id: id, uid: 'c' + p + '-' + (s.cardSeq++) });
    }
  }
  function rollRewardOptions(s) {
    var pool = CARD_IDS.slice(), out = [];
    while (out.length < 3 && pool.length) {
      var total = 0, i;
      for (i = 0; i < pool.length; i++) total += CARD_WEIGHT[pool[i]] || 1;
      var r = nextRand(s) * total, pick = 0;
      for (i = 0; i < pool.length; i++) {
        r -= CARD_WEIGHT[pool[i]] || 1;
        if (r <= 0) { pick = i; break; }
      }
      out.push(pool.splice(pick, 1)[0]);
    }
    return out;
  }
  function aiPickReward(s, p, options) {
    if (!options || !options.length) return null;
    var total = 0, i;
    for (i = 0; i < options.length; i++) total += CARD_AI_PICK[options[i]] || 1;
    var r = nextRand(s) * total;
    for (i = 0; i < options.length; i++) {
      r -= CARD_AI_PICK[options[i]] || 1;
      if (r <= 0) return options[i];
    }
    return options[0];
  }
  function grantReward(s, p) {
    if (s.turnsTaken[p] % 3 !== 0) return;
    var opts = rollRewardOptions(s);
    if (s.autoReward[p]) {
      var pick = aiPickReward(s, p, opts);
      if (pick) s.deck[p].push(pick);
    } else {
      s.rewards.push({ p: p, options: opts });
    }
  }
  function takeReward(s, p, cardId) {
    var idx = -1, i;
    for (i = 0; i < s.rewards.length; i++) if (s.rewards[i].p === p) { idx = i; break; }
    if (idx < 0) return { ok: false, err: 'noreward' };
    var opts = s.rewards[idx].options;
    var added = (cardId && opts.indexOf(cardId) >= 0) ? cardId : null;
    if (added) s.deck[p].push(added);
    s.rewards.splice(idx, 1);
    return { ok: true, added: added };
  }

  /* ---------- 전술 카드 : 합법 수 ---------- */
  function adjacent4(s, p, cell) {
    var x = xOf(cell), y = yOf(cell);
    for (var d = 0; d < 4; d++) {
      var nx = x + DIRS8[d][0], ny = y + DIRS8[d][1];
      if (!inBoard(nx, ny)) continue;
      var n = idx(nx, ny);
      if (s.terr[n] === p || s.occ[n] === p) return true;
    }
    return false;
  }
  function swapSafe(s, p, cr, v) {
    var s2 = clone(s);
    s2.kind[cr] = VANGUARD; s2.kind[v] = CROWN;
    s2.occ[cr] = p; s2.occ[v] = p;
    if (attackedBy(s2, other(p), v)) return false;
    var ec = findCrown(s2, other(p));
    if (ec >= 0 && Math.max(Math.abs(xOf(v) - xOf(ec)), Math.abs(yOf(v) - yOf(ec))) <= 1) return false;
    return true;
  }
  function cardActions(s, p, chi) {
    if (!s.cards || s.winner >= 0) return [];
    if (p !== s.turn || s.cardUsed) return [];
    var card = s.cHand[p][chi];
    if (!card) return [];
    var id = card.id, out = [], i;
    if (id === 'bigtile') {
      out.push({ t: 'card', id: id, chi: chi });
    } else if (id === 'dash') {
      /* ⚡ 2칸 질주 : 내 선봉 하나를 2칸 이내(8방향) 빈 칸으로 — 잡기 불가 */
      var dvs = findVanguards(s, p);
      for (i = 0; i < dvs.length; i++) {
        var vx = xOf(dvs[i]), vy = yOf(dvs[i]);
        for (var ddy = -2; ddy <= 2; ddy++) {
          for (var ddx = -2; ddx <= 2; ddx++) {
            if (!ddx && !ddy) continue;
            var dx2 = vx + ddx, dy2 = vy + ddy;
            if (!inBoard(dx2, dy2)) continue;
            var dt = idx(dx2, dy2);
            if (dt === s.throne || s.occ[dt] !== EMPTY || s.terr[dt] === other(p)) continue;
            out.push({ t: 'card', id: id, chi: chi, from: dvs[i], cell: dt });
          }
        }
      }
    } else if (id === 'reroll') {
      if (s.bags[p].length > 0 && s.hands[p].length > 0) out.push({ t: 'card', id: id, chi: chi });
    } else if (id === 'shield') {
      var c = findCrown(s, p);
      if (c >= 0) {
        var cx = xOf(c), cy = yOf(c);
        for (var dy = -1; dy <= 1; dy++) {
          for (var dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            var tx = cx + dx, ty = cy + dy;
            if (!inBoard(tx, ty)) continue;
            var t = idx(tx, ty);
            if (t === s.throne || s.occ[t] !== EMPTY || s.terr[t] !== EMPTY) continue;
            out.push({ t: 'card', id: id, chi: chi, cell: t });
          }
        }
      }
    } else if (id === 'blast') {
      for (i = 0; i < s.terr.length; i++) {
        if (s.terr[i] !== other(p)) continue;
        if (adjacent4(s, p, i)) out.push({ t: 'card', id: id, chi: chi, cell: i });
      }
    } else if (id === 'shove') {
      var evs = findVanguards(s, other(p)), seen = {};
      for (i = 0; i < evs.length; i++) {
        var e = evs[i], ex = xOf(e), ey = yOf(e);
        for (var d = 0; d < 4; d++) {
          var ddx = DIAG4[d][0], ddy = DIAG4[d][1];
          var mx = ex - ddx, my = ey - ddy;
          if (!inBoard(mx, my)) continue;
          if (s.occ[idx(mx, my)] !== p) continue;      /* 대각으로 맞붙은 내 기물 */
          var px = ex + ddx, py = ey + ddy;
          if (!inBoard(px, py)) continue;
          var dest = idx(px, py);
          if (dest === s.throne || s.occ[dest] !== EMPTY || s.terr[dest] === p) continue;
          if (seen[e + ':' + dest]) continue;
          seen[e + ':' + dest] = 1;
          out.push({ t: 'card', id: id, chi: chi, cell: e, dest: dest });
        }
      }
    } else if (id === 'vswap') {
      var mine = findVanguards(s, p), evs2 = findVanguards(s, other(p)), pairs = [];
      for (i = 0; i < mine.length; i++) {
        for (var j = 0; j < evs2.length; j++) {
          var mv = mine[i], ev = evs2[j];
          if (s.terr[mv] === p || s.terr[ev] === other(p)) continue;  /* 영토 위 선봉은 교환 불가 */
          pairs.push({ mine: mv, cell: ev, dist: cheb(mv, ev), ord: i * 8 + j });
        }
      }
      pairs.sort(function (a, b) { return a.dist - b.dist || a.ord - b.ord; });
      for (i = 0; i < pairs.length; i++) out.push({ t: 'card', id: id, chi: chi, cell: pairs[i].cell, mine: pairs[i].mine });
    } else if (id === 'cswap') {
      var cr = findCrown(s, p);
      if (cr >= 0 && cr !== s.throne) {
        var vgs = findVanguards(s, p);
        for (i = 0; i < vgs.length; i++) {
          if (vgs[i] === s.throne) continue;
          if (swapSafe(s, p, cr, vgs[i])) out.push({ t: 'card', id: id, chi: chi, cell: vgs[i] });
        }
      }
    }
    return out;
  }
  function applyCardEffect(s, p, a) {
    var id = a.id;
    if (id === 'dash') {
      s.occ[a.cell] = p; s.kind[a.cell] = VANGUARD;
      s.occ[a.from] = EMPTY; s.kind[a.from] = 0;
    } else if (id === 'bigtile') {
      s.hands[p].push({ id: 'Q4', uid: 'q4-' + p + '-' + (s.cardSeq++), bonus: 1 });
      if (s.placed) s.placed = false; else s.placeCredit += 1;
    } else if (id === 'reroll') {
      var old = s.hands[p];
      s.hands[p] = [];
      for (var i = old.length - 1; i >= 0; i--) s.bags[p].push(old[i]);
      shuffle(s, s.bags[p]);
      ensureHand(s, p);
    } else if (id === 'shield') {
      s.terr[a.cell] = p;
      s.placedCount[p] += 1;
    } else if (id === 'blast') {
      s.terr[a.cell] = EMPTY;
    } else if (id === 'shove') {
      s.occ[a.dest] = s.occ[a.cell]; s.kind[a.dest] = s.kind[a.cell];
      s.occ[a.cell] = EMPTY; s.kind[a.cell] = 0;
    } else if (id === 'vswap') {
      s.occ[a.mine] = other(p); s.kind[a.mine] = VANGUARD;
      s.occ[a.cell] = p; s.kind[a.cell] = VANGUARD;
    } else if (id === 'cswap') {
      var cr = findCrown(s, p);
      s.occ[a.cell] = p; s.kind[a.cell] = CROWN;
      s.occ[cr] = p; s.kind[cr] = VANGUARD;
    }
    return { ok: true };
  }
  function cardLegalMoves(s, p, lv) {
    /* AI용 : 손패의 모든 카드 × 합법 대상 */
    var out = [];
    if (!s.cards || s.cardUsed) return out;
    for (var chi = 0; chi < s.cHand[p].length; chi++) {
      var id = s.cHand[p][chi].id;
      if (id === 'reroll') {
        out.push({ act: { t: 'card', id: id, chi: chi }, gain: rerollGain(s, p), chi: chi, id: id });
        continue;
      }
      var acts = cardActions(s, p, chi);
      for (var i = 0; i < acts.length; i++) out.push({ act: acts[i], gain: 0, chi: chi, id: id });
    }
    return out;
  }
  function rerollGain(s, p) {
    if (!canPlaceAny(s, p)) return 6;
    return -1;
  }
  function cardGain(s, p, entry, rnd) {
    var id = entry.id, baseline = evaluate(s, p);
    if (id === 'reroll') return entry.gain;
    if (id === 'bigtile') {
      var s2 = clone(s);
      applyCardEffect(s2, p, entry.act);
      s2.cardUsed = true;
      var canQ = legalPlacements(s2, p).some(function (pl) { return pl.id === 'Q4'; });
      var canOther = legalPlacements(s2, p).some(function (pl) { return pl.id !== 'Q4'; });
      return (canQ ? 8 : 3) + (canOther ? 2.5 : 0);
    }
    var st = clone(s);
    var r = applyAction(st, entry.act);
    if (!r.ok) return -999;
    var gain = evaluate(st, p) - baseline;
    if (id === 'blast') gain += 1.2;
    if (id === 'shield') gain += 1.0;
    if (id === 'dash') gain += 0.6;
    if (rnd) gain += rnd() * 0.4;
    return gain;
  }
  function chooseCardAction(s, p, level, rnd) {
    var entries = cardLegalMoves(s, p, level), best = null;
    for (var i = 0; i < entries.length; i++) {
      var g = cardGain(s, p, entries[i], rnd);
      if (g <= 0) continue;
      if (!best || g > best.gain) best = { act: entries[i].act, gain: g, id: entries[i].id, chi: entries[i].chi };
    }
    if (!best) return null;
    var th = level === 0 ? 9 : (level === 1 ? 1.0 : 0.2);
    if (best.gain < th) return null;
    return best;
  }

  /* 후공 보너스: 첫 턴에 타일 한 번 더 */
  function grantSecondBonus(s) {
    if (s.round !== 1 || s.turn !== P2 || s.bonusUsed) return;
    s.bonusUsed = 1;
    if (s.secondBonus === 'mono') s.hands[P2].push({ id: 'M1', uid: 'bonus-' + (s.rng % 1000), bonus: 1 });
    if (s.secondBonus === 'mono' || s.secondBonus === 'tile') s.placeCredit = 1;
  }

  /* ---------- 액션 ---------- */
  function applyAction(s, act) {
    if (s.winner >= 0) return { ok: false, err: 'over' };
    var p = s.turn;

    if (act.t === 'move') {
      if (s.moved) return { ok: false, err: 'moved' };
      var cands = legalMoves(s, p), legal = null;
      for (var i = 0; i < cands.length; i++) {
        if (cands[i].from === act.from && cands[i].to === act.to) { legal = cands[i]; break; }
      }
      if (!legal) return { ok: false, err: 'illegal' };
      s.kind[act.to] = s.kind[act.from];
      s.occ[act.to] = p;
      s.kind[act.from] = 0;
      s.occ[act.from] = EMPTY;
      if (s.moveCredit > 0) s.moveCredit -= 1; else s.moved = true;
      s.seq += 1;
      if (legal.cap) {
        s.cap[p] += 1;
        if (legal.capKind === CROWN) setWin(s, p, 'crown');
      }
      s.hist.push({ t: 'move', p: p, from: act.from, to: act.to, cap: !!legal.cap, kind: legal.kind });
      if (s.winner < 0) checkTrap(s, p);
    } else if (act.t === 'skip') {
      if (s.moved) return { ok: false, err: 'moved' };
      s.moved = true; s.moveCredit = 0; s.seq += 1;
      s.hist.push({ t: 'skip', p: p });
    } else if (act.t === 'place') {
      if (s.placed) return { ok: false, err: 'placed' };
      var tile = s.hands[p][act.hi];
      if (!tile) return { ok: false, err: 'notile' };
      var cells = cellsOfPlacement(tile.id, act.rot, act.ox, act.oy);
      if (!cells || !placementOk(s, p, cells)) return { ok: false, err: 'illegal' };
      cells.forEach(function (t) { s.terr[t] = p; });
      s.hands[p].splice(act.hi, 1);
      s.placedCount[p] += 1;
      if (s.placeCredit > 0) { s.placeCredit -= 1; s.placed = false; }
      else s.placed = true;
      s.seq += 1;
      s.hist.push({ t: 'place', p: p, cells: cells, id: tile.id });
      checkTrap(s, p);
    } else if (act.t === 'skipPlace') {
      if (s.placed) return { ok: false, err: 'placed' };
      s.placed = true; s.placeCredit = 0; s.seq += 1;
      s.hist.push({ t: 'skipPlace', p: p });
    } else if (act.t === 'card') {
      if (!s.cards) return { ok: false, err: 'bad' };
      if (s.cardUsed) return { ok: false, err: 'cardused' };
      var cands2 = cardActions(s, p, act.chi);
      var hit = null;
      for (var ci = 0; ci < cands2.length; ci++) {
        var ca = cands2[ci];
        if (ca.id !== act.id) continue;
        if ((ca.cell === undefined ? -1 : ca.cell) !== (act.cell === undefined ? -1 : act.cell)) continue;
        if ((ca.dest === undefined ? -1 : ca.dest) !== (act.dest === undefined ? -1 : act.dest)) continue;
        if ((ca.mine === undefined ? -1 : ca.mine) !== (act.mine === undefined ? -1 : act.mine)) continue;
        if ((ca.from === undefined ? -1 : ca.from) !== (act.from === undefined ? -1 : act.from)) continue;
        hit = ca; break;
      }
      if (!hit) return { ok: false, err: 'illegal' };
      applyCardEffect(s, p, hit);
      s.cHand[p].splice(act.chi, 1);
      s.cDiscard[p].push(hit.id);        /* 사용한 카드는 버림더미로 (덱 순환 유지) */
      s.cardUsed = true;
      s.seq += 1;
      s.hist.push({ t: 'card', p: p, id: hit.id, cell: hit.cell === undefined ? -1 : hit.cell, dest: hit.dest === undefined ? -1 : hit.dest });
      checkTrap(s, p);
    } else {
      return { ok: false, err: 'bad' };
    }

    if (s.winner < 0 && s.moved && s.placed) endTurn(s);
    return { ok: true, over: s.winner >= 0 };
  }

  /* ---------- 평가 ---------- */
  function crownRing(s, cell, p) {
    /* cell 둘레 8칸 중 p의 영토/기물 수 + 가장자리 가중 */
    var n = 0, x = xOf(cell), y = yOf(cell);
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        var tx = x + dx, ty = y + dy;
        if (!inBoard(tx, ty)) { n += 0.7; continue; }
        var t = idx(tx, ty);
        if (s.terr[t] === p) n += 1.0;
        else if (s.occ[t] === p) n += 0.85;
        else if (s.occ[t] === other(p)) n += 0.45;
      }
    }
    return n;
  }

  function evaluate(s, me) {
    if (s.winner >= 0) return s.winner === me ? 100000 : -100000;
    var op = other(me);
    var mc = findCrown(s, me), ec = findCrown(s, op);
    var mobMe = crownMoves(s, me).length, mobEn = crownMoves(s, op).length;
    var sc = 0;

    /* 1. 왕의 안전 */
    sc += Math.min(mobMe, 5) * 2.6;
    if (mobMe <= 1) sc -= 26;
    if (inCheck(s, me)) sc -= 150;

    /* 2. 왕좌 (주 목표) */
    if (mc >= 0) {
      if (mc === s.throne) sc += 52 + s.thumb[me] * 34;
      else sc += (6 - cheb(mc, s.throne)) * 2.8;
    }
    if (ec >= 0 && ec === s.throne) sc -= 52 + s.thumb[op] * 34;

    /* 3. 상대 왕 압박 */
    sc += (8 - mobEn) * 3.8;

    /* 4. 왕좌 둘레 영토 (내 왕의 안전한 길 + 상대 봉쇄) */
    var ringMine = 0, ringEnemy = 0;
    var tx0 = xOf(s.throne), ty0 = yOf(s.throne);
    for (var dy0 = -1; dy0 <= 1; dy0++) {
      for (var dx0 = -1; dx0 <= 1; dx0++) {
        if (!dx0 && !dy0) continue;
        var ax = tx0 + dx0, ay = ty0 + dy0;
        if (!inBoard(ax, ay)) continue;
        var at = idx(ax, ay);
        if (s.terr[at] === me) ringMine++;
        else if (s.terr[at] === op) ringEnemy++;
      }
    }
    sc += ringMine * 3.0 - ringEnemy * 3.4;

    /* 5. 영토 총량 · 전과 */
    sc += (territoryCount(s, me) - territoryCount(s, op)) * 0.7;
    sc += (s.cap[me] - s.cap[op]) * 4.5;

    /* 6. 왕 둘레 방패/압박 */
    if (mc >= 0) sc += crownRing(s, mc, me) * 1.4 - crownRing(s, mc, op) * 2.0;
    if (ec >= 0) sc += crownRing(s, ec, me) * 2.2 - crownRing(s, ec, op) * 1.4;

    /* 7. 선봉의 왕좌 공격 칸 */
    var myAtk = attackMap(s, me), enAtk = attackMap(s, op);
    var threatened = 0, threatenedBy = 0;
    for (var dy1 = -1; dy1 <= 1; dy1++) {
      for (var dx1 = -1; dx1 <= 1; dx1++) {
        var bx = tx0 + dx1, by = ty0 + dy1;
        if (!inBoard(bx, by)) continue;
        var bt = idx(bx, by);
        if (myAtk[bt]) threatened++;
        if (enAtk[bt]) threatenedBy++;
      }
    }
    sc += threatened * 1.9 - threatenedBy * 1.7;
    return sc;
  }

  /* ---------- AI ---------- */
  function legalMovePool(s, p) {
    var moves = legalMoves(s, p);
    /* 체크 상태라면 왕을 움직여야 한다 */
    if (inCheck(s, p)) {
      var cm = findCrown(s, p);
      var esc = moves.filter(function (m) { return m.from === cm && m.kind === CROWN; });
      if (esc.length) return esc;
    }
    return moves;
  }

  function rankMoves(s, p, topK, rnd) {
    var moves = legalMovePool(s, p);
    if (!moves.length) moves = [{ t: 'skip', from: -1, to: -1 }];
    var list = [];
    for (var i = 0; i < moves.length; i++) {
      var s2 = clone(s);
      if (!applyAction(s2, moves[i]).ok) continue;
      list.push({ act: moves[i], score: evaluate(s2, p) + (rnd ? rnd() * 0.9 : 0), state: s2 });
    }
    list.sort(function (a, b) { return b.score - a.score; });
    return list.slice(0, topK);
  }

  function rankPlacements(s, p, topK, rnd) {
    var pls = legalPlacements(s, p), scored = [];
    for (var i = 0; i < pls.length; i++) {
      var s2 = clone(s);
      if (!applyAction(s2, pls[i]).ok) continue;
      scored.push({ act: pls[i], score: evaluate(s2, p) + (rnd ? rnd() * 0.9 : 0), state: s2 });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, topK || 1);
  }

  function chooseTurn(s, level, rnd) {
    var p = s.turn;
    if (s.cards && !s.cardUsed) {
      var cb = chooseCardAction(s, p, level, rnd);
      if (cb) return { move: null, place: null, card: cb.act, cardId: cb.id, reason: ['center'], score: 0 };
    }
    if (s.moved) {
      /* 이미 이동을 마친 상태: 배치만 고른다 */
      var only = rankPlacements(s, p, 1, rnd);
      var a = only.length ? only[0].act : null;
      return { move: null, place: a, reason: explain(s, p, null, a), score: only.length ? only[0].score : 0 };
    }
    var K = level >= 2 ? 6 : (level === 1 ? 3 : 4);
    var moves = rankMoves(s, p, K, rnd);
    if (!moves.length) return { move: { t: 'skip' }, place: null, reason: ['center'] };

    var best = null;
    for (var i = 0; i < moves.length; i++) {
      var cand = moves[i], score = cand.score, place = null;
      if (cand.state.winner < 0) {
        var pls = rankPlacements(cand.state, p, 1, rnd);
        if (pls.length) { place = pls[0].act; score = pls[0].score; }
      }
      if (level >= 2 && cand.state.winner < 0) {
        var s3 = clone(cand.state);
        if (place) applyAction(s3, place);
        if (s3.winner < 0) {
          var oppBest = rankMoves(s3, other(p), 1);
          var oppWin = oppBest.length && oppBest[0].state.winner === other(p);
          if (!oppWin && oppBest.length && oppBest[0].state.winner < 0) {
            var o2 = rankPlacements(oppBest[0].state, other(p), 1);
            oppWin = o2.length && o2[0].state.winner === other(p);
          }
          if (oppWin) score -= 90;
        }
      }
      if (!best || score > best.score) best = { score: score, move: cand.act, place: place };
    }

    if (level === 0) {
      var pool = moves.filter(function (m) { return m.score >= moves[0].score - 24; });
      /* 입문 AI는 초반에 바로 승리하는 수를 대부분 흘려준다(초보자 보호) */
      if (s.round <= 8) {
        var soft = pool.filter(function (m) { return m.state.winner !== p || (rnd ? rnd() : Math.random()) < 0.3; });
        if (soft.length) pool = soft;
      }
      var pick = pool[Math.floor((rnd ? rnd() : Math.random()) * pool.length)] || moves[0];
      var pl = null;
      if (pick.state.winner < 0) {
        var q = rankPlacements(pick.state, p, 2, rnd);
        if (q.length) {
          var qi = 0;
          if (q.length > 1 && q[0].state.winner === p && s.round <= 8 && (rnd ? rnd() : Math.random()) < 0.7) qi = 1;
          pl = q[qi].act;
        }
      }
      best = { score: pick.score, move: pick.act, place: pl };
    }
    return { move: best.move, place: best.place, reason: explain(s, p, best.move, best.place), score: best.score };
  }

  /* 힌트 이유 코드 */
  function explain(s, p, move, place) {
    var codes = [], op = other(p);
    var ec = findCrown(s, op), mc = findCrown(s, p);
    if (move && move.t === 'move') {
      var s2 = clone(s); applyAction(s2, move);
      var before = crownMoves(s, op).length, after = crownMoves(s2, op).length;
      if (after < before) codes.push('shrink');
      if (move.to === s.throne) codes.push('throne_step');
      if (move.kind === CROWN && inCheck(s, p)) codes.push('escape');
      if (move.capKind === VANGUARD) codes.push('trade');
    }
    if (place) {
      var s3 = clone(s); applyAction(s3, place);
      var b2 = crownMoves(s, op).length, a2 = crownMoves(s3, op).length;
      if (a2 < b2) codes.push('wall');
      var nearThrone = place.cells.some(function (c) { return cheb(c, s.throne) <= 1; });
      if (nearThrone) codes.push('throne_edge');
      if (ec >= 0 && place.cells.some(function (c) { return cheb(c, ec) <= 1; })) codes.push('ring');
      if (mc >= 0 && place.cells.some(function (c) { return cheb(c, mc) <= 1; })) codes.push('guard');
      var atk = attackMap(s, p);
      if (place.cells.some(function (c) { return cheb(c, s.throne) <= 2; })) codes.push('throne_guard');
    }
    if (!codes.length) codes.push('center');
    return codes;
  }

  /* ---------- 요약 ---------- */
  function stateSummary(s) {
    return {
      round: s.round, turn: s.turn, winner: s.winner, reason: s.reason,
      terr: [territoryCount(s, P1), territoryCount(s, P2)],
      cap: s.cap.slice(), thumb: s.thumb.slice(),
      mob: [crownMoves(s, P1).length, crownMoves(s, P2).length],
      check: [inCheck(s, P1), inCheck(s, P2)]
    };
  }

  return {
    SIZE: SIZE, THRONE: THRONE, EMPTY: EMPTY, P1: P1, P2: P2, CROWN: CROWN, VANGUARD: VANGUARD,
    TILE_DEFS: TILE_DEFS, VARIANTS: VARIANTS,
    CARD_IDS: CARD_IDS, CARD_TARGET: CARD_TARGET, START_DECK: START_DECK,
    createGame: createGame, clone: clone,
    idx: idx, inBoard: inBoard, xOf: xOf, yOf: yOf, other: other, cheb: cheb,
    rotCells: rotCells, rotCount: rotCount, cellsOfPlacement: cellsOfPlacement,
    findCrown: findCrown, findVanguards: findVanguards,
    crownMoves: crownMoves, legalMoves: legalMoves, legalPlacements: legalPlacements,
    attackMap: attackMap, attackedBy: attackedBy, inCheck: inCheck,
    canPlaceAny: canPlaceAny, applyAction: applyAction,
    cardActions: cardActions, takeReward: takeReward,
    evaluate: evaluate, chooseTurn: chooseTurn, explain: explain,
    territoryCount: territoryCount, tilesLeft: tilesLeft, stateSummary: stateSummary,
    nextRand: nextRand
  };
});
