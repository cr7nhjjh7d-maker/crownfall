/* =====================================================================
   승부 갈림길 복기 (패배 복기) — 공통 코어
   · 각 게임은 window.GameReview.mount(adapter) 로 엔진 규칙만 넘긴다.
   · 기록: 라이브 대국 상태의 applyAction 만 잡아 국면 사본을 쌓는다.
   · 분석: 내가 둔 수마다 다른 후보 수를 얕게 탐색(반격 1수 + 필요시 굴리기)해
           점수를 가장 크게 뒤집는 순간 최대 3개를 뽑는다.
   · 표시: 시트 카드 + 보드 위 오버레이(실제로 둔 수 vs 추천 수) + 되돌려 두기.
   외부 요청 0 · 개인정보 0 · 4개국어 · 44px 터치
   ===================================================================== */
(function () {
  'use strict';
  var D = document, W = window;

  /* ---------------- 문구 ---------------- */
  var S = {
    ko: {
      title: '패배 복기', btn: '🔍 복기', sub: '엔진이 되짚어 본 승부 갈림길 · 최대 3수 (참고용 분석, 100% 정답 아님)',
      scan: '엔진이 갈림길을 찾는 중이에요…', none: '되돌아볼 만한 갈림길을 찾지 못했어요. 큰 실수 없이 밀린 판이에요.',
      r1: '가장 큰 갈림길', r2: '두 번째 갈림길', r3: '세 번째 갈림길',
      at: '{n}번째 수', you: '실제로 둔 수', best: '추천 수',
      view: '보드에서 보기', redo: '↩️ 이 수부터 다시 두기', back: '카드로 돌아가기', close: '닫기',
      d1: '흐름이 완전히 뒤집혔어요', d2: '흐름을 크게 바꿀 수 있었어요', d3: '조금 더 유리하게 갈 수 있었어요',
      rewound: '번째 수 직전으로 돌아갔어요 · 추천 수를 힌트로 켰어요',
      noopen: '지금은 이 국면을 보여 드릴 수 없어요', tip: '카드를 눌러 보드에서 확인해 보세요',
      head: '패배 복기 · 승부 갈림길',
      revWin: '이 수를 두면 엔진 분석상 {n}수 안에 이기는 흐름이었어요',
      revMeasured: '엔진이 반격 1수까지 계산해 보면, 실제로 둔 수보다 이 수가 확실히 유리했어요',
      cfWin: '이 수로 바로 이기는 흐름이었어요',
      cfTrap: '이 수로 상대 왕의 갈 칸을 거의 막아 포위 승리로 이어져요',
      cfThrone: '이 수로 왕좌를 먼저 차지해 2턴 버티는 승리로 갈 수 있어요',
      cfCheck: '이 수로 상대 왕에게 체크를 걸어 수를 강요해요',
      cfCap: '이 수로 선봉을 잡아 상대 압박을 끊어요',
      cfEscape: '이 수로 내 왕의 퇴로를 넓혀 위협을 피해요',
      cfTerr: '이 수로 왕좌 둘레 영토를 먼저 깔아 상대 왕을 가둬요',
      cfFlow: '이 수 뒤로 상대 응수를 먼저 끊는 흐름이 만들어져요',
      soWin: '이 수로 바로 이기는 자리를 만들었어요',
      soFour: '이 수로 4줄을 만들어 다음 수 승리를 노려요',
      soBlock: '이 수로 상대의 4줄 위협을 먼저 끊어요',
      soCapture: '이 수로 상대 기물을 잡아 전력을 줄여요',
      soCitadel: '이 수로 성채를 만들어 격파 승리에 다가가요',
      soDouble: '이 수로 이중 위협을 만들어 막기 어렵게 해요',
      soGain: '이 수로 내 줄이 더 길게 이어져 다음 위협이 커져요',
      slGain: '이 수로 내 줄과 위협이 함께 늘어나요',
      soFlow: '이 수 뒤로 상대 응수를 앞서는 흐름이 만들어져요',
      slWin: '이 수로 바로 4줄을 완성해요',
      slDouble: '이 수로 이중 위협을 만들어 막기 어렵게 해요',
      slBlock: '이 수로 상대의 3줄 위협을 먼저 끊어요',
      slPush: '이 수로 상대 돌을 밀어내 판 밖으로 보내요',
      slThree: '이 수로 3줄을 만들어 다음 수 승리를 노려요',
      slFlow: '이 수 뒤로 상대 응수를 앞서는 흐름이 만들어져요',
    },
    en: {
      title: 'Defeat review', btn: '🔍 Review', sub: 'Turning points the engine found · up to 3 (reference only, not always right)',
      scan: 'The engine is looking for turning points…', none: 'No big turning point found — this was a steady loss without a clear blunder.',
      r1: 'Biggest turning point', r2: 'Second turning point', r3: 'Third turning point',
      at: 'Move {n}', you: 'You played', best: 'Better move',
      view: 'Show on board', redo: '↩️ Replay from here', back: 'Back to cards', close: 'Close',
      d1: 'The game could have flipped completely', d2: 'The flow could have changed a lot', d3: 'Slightly better line was available',
      rewound: ' move — back to just before it · best move set as a hint',
      noopen: 'This position cannot be shown right now', tip: 'Tap a card to see it on the board',
      head: 'Defeat review · turning points',
      revWin: 'With this move the engine line wins within {n} plies',
      revMeasured: 'Counting one reply ahead, this move was clearly better than what you played',
      cfWin: 'This move was already winning',
      cfTrap: 'This move nearly sealed the enemy crown — trap win',
      cfThrone: 'This move takes the throne first for a hold-out win',
      cfCheck: 'This move checks the enemy crown and forces a reply',
      cfCap: 'This move captures a vanguard and ends their pressure',
      cfEscape: 'This move widens your crown escape squares',
      cfTerr: 'This move claims the throne ring and shuts the enemy crown in',
      cfFlow: 'This move cuts the opponent reply off first',
      soWin: 'This move already made the winning point',
      soFour: 'This move makes four in a row and threatens the win',
      soBlock: 'This move cuts the opponent four-line threat first',
      soCapture: 'This move takes an enemy piece and cuts their power',
      soCitadel: 'This move builds a citadel toward a breakthrough win',
      soDouble: 'This move makes a double threat that is hard to stop',
      soGain: 'This move extends your line and grows the next threat',
      slGain: 'This move grows both your line and your threats',
      soFlow: 'This move gets ahead of the opponent reply',
      slWin: 'This move completes four lines right away',
      slDouble: 'This move makes a double threat that is hard to stop',
      slBlock: 'This move cuts the opponent three-line threat first',
      slPush: 'This move shoves an enemy stone off the board',
      slThree: 'This move makes three in a row and threatens the win',
      slFlow: 'This move gets ahead of the opponent reply',
    },
    ja: {
      title: '敗因の振り返り', btn: '🔍 振り返り', sub: 'エンジンが探した勝負の分かれ目・最大3手（参考分析・100%正解ではありません）',
      scan: 'エンジンが分かれ目を探しています…', none: '振り返るべき分かれ目は見つかりませんでした。大きなミスなく押された一局です。',
      r1: '最大の分かれ目', r2: '2番目の分かれ目', r3: '3番目の分かれ目',
      at: '{n}手目', you: '実際に打った手', best: 'おすすめの手',
      view: '盤面で見る', redo: '↩️ この手から打ち直す', back: 'カードに戻る', close: '閉じる',
      d1: '流れが完全に逆転していました', d2: '流れを大きく変えられました', d3: 'もう少し有利に進められました',
      rewound: '手目の直前まで戻りました · おすすめの手をヒントにしました',
      noopen: '今はこの局面を表示できません', tip: 'カードを押すと盤面で確認できます',
      head: '敗因の振り返り · 勝負の分かれ目',
      revWin: 'この手なら解析上{n}手以内に勝てる流れでした',
      revMeasured: '相手の応手1手まで計算すると、実際に打った手より明確に有利でした',
      cfWin: 'この手ですでに勝ちの流れでした',
      cfTrap: 'この手で敵の王の逃げ道をほぼ塞ぎ、包囲勝ちに近づきます',
      cfThrone: 'この手で王座を先取りし、2ターン耐える勝ちに進めました',
      cfCheck: 'この手で敵の王にチェックをかけ、応手を強要します',
      cfCap: 'この手で先鋒を取って相手の圧力を切ります',
      cfEscape: 'この手で自王の逃げ道を広げます',
      cfTerr: 'この手で王座周りの領土を先に敷き、敵の王を閉じ込めます',
      cfFlow: 'この手の後は相手の応手を先に切る流れになります',
      soWin: 'この手ですでに勝ちの地点を作れました',
      soFour: 'この手で4連を作り、次の勝ちを狙えます',
      soBlock: 'この手で相手の4連の脅威を先に切ります',
      soCapture: 'この手で相手の駒を取り戦力を削ぎます',
      soCitadel: 'この手で城塞を作り、撃破勝ちに近づきます',
      soDouble: 'この手で受けにくい両にらみを作ります',
      soGain: 'この手で自分の列が伸び、次の脅威が大きくなります',
      slGain: 'この手で自分の列と脅威がともに増えます',
      soFlow: 'この手の後は相手の応手を上回る流れになります',
      slWin: 'この手ですぐに4列を完成できます',
      slDouble: 'この手で受けにくい両にらみを作ります',
      slBlock: 'この手で相手の3列の脅威を先に切ります',
      slPush: 'この手で相手の石を盤外へ押し出します',
      slThree: 'この手で3列を作り、次の勝ちを狙えます',
      slFlow: 'この手の後は相手の応手を上回る流れになります',
    },
    zh: {
      title: '失利复盘', btn: '🔍 复盘', sub: '引擎找出的胜负分岔点 · 最多3手（参考分析，并非100%正确）',
      scan: '引擎正在寻找胜负分岔点…', none: '没有找到值得回看的胜负分岔点——这是一局没有明显失误的败局。',
      r1: '最大的分岔点', r2: '第二个分岔点', r3: '第三个分岔点',
      at: '第{n}手', you: '实际下的棋', best: '推荐下法',
      view: '在棋盘上看', redo: '↩️ 从这一手重下', back: '回到卡片', close: '关闭',
      d1: '局势本可完全逆转', d2: '本可大幅改变走势', d3: '本可走得更有利',
      rewound: '手之前——已回到该局面 · 推荐下法已作为提示',
      noopen: '现在无法显示这个局面', tip: '点按卡片可在棋盘上查看',
      head: '失利复盘 · 胜负分岔点',
      revWin: '下这一手，解析显示{n}手内可取胜',
      revMeasured: '算到对方一手应对，这一手明显比实际下法更有利',
      cfWin: '这一手已经形成必胜走势',
      cfTrap: '这一手几乎封死对方王的退路，走向包围取胜',
      cfThrone: '这一手先占王座，走向撑过2回合的胜利',
      cfCheck: '这一手对对方王将军，逼其应对',
      cfCap: '这一手吃掉先锋，切断对方压迫',
      cfTerr: '这一手先铺王座周围领地，把对方王困住',
      cfFlow: '这一手之后可以先切断对方的应手',
      soWin: '这一手已经做出必胜点',
      soFour: '这一手连成四子，下一步可取胜',
      soBlock: '这一手先切断对方四连威胁',
      soCapture: '这一手吃掉对方棋子，削弱其战力',
      soCitadel: '这一手造出城塞，逼近击破取胜',
      soDouble: '这一手做出难以兼顾的双重威胁',
      soGain: '这一手让自己的连线更长，下一步威胁更大',
      slGain: '这一手让自己的连线与威胁同时增强',
      soFlow: '这一手之后可以先于对方应手',
      slWin: '这一手立即连成四列',
      slDouble: '这一手做出难以兼顾的双重威胁',
      slBlock: '这一手先切断对方三列威胁',
      slPush: '这一手把对方棋子挤出棋盘',
      slThree: '这一手连成三列，下一步可取胜',
      slFlow: '这一手之后可以先于对方应手',
    }
  };
  function lang() {
    var l = '';
    try { l = D.documentElement.getAttribute('lang') || ''; } catch (e) {}
    l = (l || '').slice(0, 2).toLowerCase();
    if (!S[l]) l = 'ko';
    return l;
  }
  function tx(k) { var l = lang(); return (S[l] || S.ko)[k] || S.ko[k] || ''; }
  /* revWin3 처럼 숫자가 붙은 키는 {n} 자리에 넣는다 */
  function txf(k) {
    var m = /^(revWin)(\d+)$/.exec(k);
    if (m) return tx('revWin').replace('{n}', m[2]);
    return tx(k);
  }

  /* ---------------- 상태 ---------------- */
  var A = null;                 /* 게임 어댑터 */
  var REC = { st: [], acts: [] };  /* st[k] = k번째 행동 직전 국면 사본 */
  var REV = { list: null, job: 0, view: null, orig: null, busy: false, endWas: false };
  var INT = 0;                  /* 내부 계산 중 표시(기록 금지) */
  function clone(s) { return A.clone(s); }

  /* ---------------- 기록 ---------------- */
  function reset() { REC = { st: [], acts: [] }; REV.list = null; REV.view = null; REV.orig = null; hideDock(); hideOverlay(); }

  function record(before, act) {
    REC.st.push(before);
    REC.acts.push({ a: act, p: before.turn, at: Date.now() });
  }

  function wrap() {
    var E = A.E, live = A.live, orig = E.applyAction;
    E.applyAction = function (st, act) {
      if (INT) return orig.call(E, st, act);
      var isLive = false;
      try { isLive = (st && st === live()); } catch (e) { isLive = false; }
      if (!isLive) return orig.call(E, st, act);
      var snap = null;
      try { snap = A.clone(st); } catch (e) { snap = null; }
      var r = orig.call(E, st, act);
      if (r && r.ok && snap) { try { record(snap, act); } catch (e2) {} }
      return r;
    };
  }

  /* ---------------- 값 매기기 ---------------- */
  function quick(st) {
    INT++;
    var v;
    try { v = A.quick(st); } finally { INT--; }
    return v;
  }
  function winnerOf(st) {
    var w = A.winner(st);
    if (w === -1 || w === null || w === undefined) return -1;
    return w === A.human ? 1 : -1;
  }

  /* 한 수 뒤 반격 1수를 본 값(내 관점) */
  function replyValue(st) {
    INT++;
    try {
      var w = A.winner(st);
      if (w === A.human) return 900000;
      if (w !== -1 && w !== null && w !== undefined) return -900000;
      var rep = A.cands(st, 10);
      if (!rep.length) return A.quick(st);
      var worst = Infinity;
      for (var i = 0; i < rep.length && i < 6; i++) {
        var c = A.clone(st);
        if (!A.apply(c, rep[i])) continue;
        var v = A.quick(c);
        if (v < worst) worst = v;
      }
      return worst === Infinity ? A.quick(st) : worst;
    } finally { INT--; }
  }

  /* 후보 수를 두고 그 턴을 마저(배치·밀기) 둔 뒤의 값 */
  function settleValue(base, act) {
    var st = A.clone(base);
    var side = base.turn;
    if (!A.apply(st, act)) return null;
    var guard = 0;
    while (A.midTurn(st) && guard++ < 4) {
      var follow = A.follow(st, side);
      if (!follow) break;
      if (!A.apply(st, follow)) break;
    }
    return { st: st, v: replyValue(st) };
  }

  /* 굴리기(최대 depth 플라이) — 이길 수 있었는지 확인용 */
  function roll(base, depth) {
    var st = A.clone(base), plies = 0;
    INT++;
    try {
      while (plies < depth) {
        var w = A.winner(st);
        if (w !== -1 && w !== null && w !== undefined) break;
        var me = (A.winnerSide(st) === A.human);
        var cands = A.cands(st, 12);
        if (!cands.length) break;
        var bestA = null, bestV = -Infinity;
        for (var i = 0; i < cands.length; i++) {
          var c = A.clone(st);
          if (!A.apply(c, cands[i])) continue;
          var v = A.quick(c) * (me ? 1 : -1);
          if (v > bestV) { bestV = v; bestA = cands[i]; }
        }
        if (!bestA) break;
        if (!A.apply(st, bestA)) break;
        plies++;
      }
    } finally { INT--; }
    return { st: st, plies: plies, w: A.winner(st) };
  }

  /* ---------------- 분석 ---------------- */
  function analyze(done) {
    var job = ++REV.job, out = [];
    var n = REC.st.length;
    var idx = [];
    for (var k = 0; k < n; k++) {
      var a = REC.acts[k];
      if (!a || a.p !== A.human) continue;
      if (A.skipRecord && A.skipRecord(a.a)) continue;
      idx.push(k);
    }
    /* 결정 지점이 많으면 고르게 솎아 최대 12개만 본다 */
    if (idx.length > 12) {
      var slim = [], step = (idx.length - 1) / 11;
      for (var z0 = 0; z0 < 12; z0++) slim.push(idx[Math.round(z0 * step)]);
      slim[slim.length - 1] = idx[idx.length - 1];
      idx = slim;
    }
    var deadline = Date.now() + 2600;
    var pool = [];
    for (var q = idx.length - 1; q >= 0; q--) {
      if (Date.now() > deadline && pool.length >= 2) break;
      var kk = idx[q];
      var base = REC.st[kk];
      if (!base) continue;
      var cands = A.cands(base, 22);
      var actualV = null;
      var bestC = null, bestV = -Infinity;
      try {
        var av = settleValue(base, REC.acts[kk].a);
        if (av) actualV = av.v;
      } catch (e) { actualV = null; }
      for (var c = 0; c < cands.length; c++) {
        var r;
        try { r = settleValue(base, cands[c]); } catch (e2) { r = null; }
        if (!r) continue;
        if (r.v > bestV) { bestV = r.v; bestC = cands[c]; }
      }
      if (!bestC || actualV === null) continue;
      var delta = bestV - actualV;
      if (delta <= 0) continue;
      pool.push({ k: kk, delta: delta, best: bestC, actual: REC.acts[kk].a, base: base });
    }
    pool.sort(function (x, y) { return y.delta - x.delta; });
    var top = pool.length ? pool[0].delta : 0;
    pool = pool.filter(function (x, i) { return x.delta > top * 0.12; }).slice(0, 3);
    /* 상위 3개만 굴려서 '이길 수 있었는지' 확인 + 이유 문구 만들기 */
    var maxD = pool.length ? pool[0].delta : 1;
    for (var z = 0; z < pool.length; z++) {
      var p = pool[z];
      var why = [];
      try { why = A.why(p.base, p.best) || []; } catch (e3) { why = []; }
      try {
        var rb = roll(p.base, 6);
        if (rb.w === A.human) why.unshift('revWin' + Math.min(6, Math.max(1, rb.plies + 1)));
      } catch (e4) {}
      var tier = p.delta >= maxD * 0.78 ? 'd1' : (p.delta >= maxD * 0.42 ? 'd2' : 'd3');
      var FB = { cfFlow: 1, soFlow: 1, slFlow: 1 };
      if (!why.length || (why.length === 1 && FB[why[0]])) why = ['revMeasured'];
      out.push({ k: p.k, actual: p.actual, best: p.best, why: why.slice(0, 2), tier: tier, delta: p.delta });
    }
    if (job !== REV.job) return;
    REV.list = out;
    done(out);
  }

  /* ---------------- 스타일 ---------------- */
  var CSS = [
    '#rvSheet{position:fixed;inset:0;z-index:9300;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.52);padding:0}',
    '#rvSheet.hide,#rvDock.hide,#rvOv.hide{display:none!important}',
    '#rvSheet .rv-card{width:100%;max-width:600px;max-height:88dvh;overflow:auto;background:var(--panel,#fffdf8);color:var(--ink,#221c18);border-radius:22px 22px 0 0;padding:14px 14px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -14px 40px rgba(0,0,0,.35);animation:rvUp .22s ease-out}',
    '@keyframes rvUp{from{transform:translateY(18px);opacity:.5}to{transform:none;opacity:1}}',
    '#rvSheet .rv-grab{width:38px;height:4px;border-radius:2px;background:var(--line,#e4d8c4);margin:0 auto 10px}',
    '#rvSheet h2{margin:0 0 4px;font:700 19px/1.25 var(--font-d,Jua,system-ui);display:flex;align-items:center;gap:8px}',
    '#rvSheet .rv-sub{margin:0 0 10px;font:400 12px/1.45 var(--font-b,system-ui);color:var(--ink3,#7b6b5c)}',
    '#rvSheet .rv-scan{padding:26px 8px;text-align:center;font:600 13px/1.5 var(--font-b,system-ui);color:var(--ink2,#5a4b40)}',
    '#rvSheet .rv-none{padding:18px 10px;text-align:center;font:500 13px/1.6 var(--font-b,system-ui);color:var(--ink2,#5a4b40);background:var(--panel2,#f4ecdd);border-radius:14px}',
    '#rvSheet .rv-item{border:1px solid var(--line,#e4d8c4);border-radius:16px;padding:12px;margin:0 0 10px;background:var(--panel2,#f4ecdd)}',
    '#rvSheet .rv-h{display:flex;align-items:center;gap:8px;margin:0 0 8px;flex-wrap:wrap}',
    '#rvSheet .rv-rank{font:700 12px/1 var(--font-b,system-ui);background:var(--accent,#b45309);color:#fff;padding:5px 8px;border-radius:999px}',
    '#rvSheet .rv-turn{font:600 12px/1 var(--font-n,Barlow Condensed,system-ui);color:var(--ink3,#7b6b5c)}',
    '#rvSheet .rv-tier{margin-left:auto;font:600 11px/1.3 var(--font-b,system-ui);color:var(--p2,#b23a48)}',
    '#rvSheet .rv-mv{display:flex;align-items:center;gap:7px;font:500 12.5px/1.35 var(--font-b,system-ui);margin:0 0 6px}',
    '#rvSheet .rv-mv b{font-weight:700}',
    '#rvSheet .rv-dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto;border:2px solid currentColor}',
    '#rvSheet .rv-dot.a{color:var(--p2,#b23a48)}', '#rvSheet .rv-dot.b{color:var(--gold,#c08a2c)}',
    '#rvSheet .rv-why{margin:2px 0 8px;padding:0;list-style:none;display:flex;flex-direction:column;gap:3px}',
    '#rvSheet .rv-why li{font:500 12px/1.5 var(--font-b,system-ui);color:var(--ink2,#5a4b40);display:flex;gap:5px}',
    '#rvSheet .rv-why li:before{content:"·";color:var(--accent,#b45309);font-weight:700}',
    '#rvSheet .rv-btns{display:flex;gap:8px;flex-wrap:wrap}',
    '#rvSheet .rv-btns button{flex:1 1 132px;min-height:44px;border-radius:12px;font:700 13px/1.2 var(--font-b,system-ui);border:1px solid var(--line2,#d3c4ab);background:var(--panel,#fffdf8);color:var(--ink,#221c18);padding:8px 10px;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '#rvSheet .rv-btns button.primary{background:var(--accent,#b45309);border-color:transparent;color:#fff}',
    '#rvSheet .rv-close{width:100%;min-height:44px;margin-top:4px;border-radius:14px;border:0;background:var(--panel2,#f4ecdd);color:var(--ink2,#5a4b40);font:700 13px/1 var(--font-b,system-ui)}',
    '#rvOv{position:fixed;z-index:9200;pointer-events:none}',
    '#rvOv .m{position:fixed;border-radius:50%;pointer-events:none}',
    '#rvOv .m.a{border:3px dashed #E14B5A;box-shadow:0 0 0 2px rgba(225,75,90,.22) inset}',
    '#rvOv .m.b{border:3px solid #F2B33D;box-shadow:0 0 10px rgba(242,179,61,.65)}',
    '#rvOv .m.band{border-radius:10px;background:rgba(242,179,61,.28);border:2px solid #F2B33D}',
    '#rvOv .lg{position:fixed;bottom:calc(78px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:rgba(24,18,14,.9);color:#fff;font:600 11.5px/1.35 system-ui;padding:7px 11px;border-radius:999px;display:flex;gap:10px;white-space:nowrap}',
    '#rvOv .lg i{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:4px;vertical-align:-1px}',
    '#rvOv .lg i.a{background:#E14B5A}', '#rvOv .lg i.b{background:#F2B33D}',
    '#rvDock{position:fixed;left:0;right:0;bottom:0;z-index:9250;background:var(--panel,#fffdf8);color:var(--ink,#221c18);border-top:1px solid var(--line,#e4d8c4);padding:10px 12px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -8px 24px rgba(0,0,0,.22)}',
    '#rvDock .in{max-width:600px;margin:0 auto}',
    '#rvDock .row{display:flex;gap:8px;flex-wrap:wrap;font:600 12px/1.3 var(--font-b,system-ui);margin:0 0 8px}',
    '#rvDock .row span{display:flex;align-items:center;gap:6px}',
    '#rvDock .row i{width:9px;height:9px;border-radius:50%}',
    '#rvDock .row i.a{background:#E14B5A}', '#rvDock .row i.b{background:#F2B33D}',
    '#rvDock .btns{display:flex;gap:8px}',
    '#rvDock .btns button{flex:1;min-height:44px;border-radius:12px;font:700 13px/1.2 var(--font-b,system-ui);border:1px solid var(--line2,#d3c4ab);background:var(--panel2,#f4ecdd);color:var(--ink,#221c18)}',
    '#rvDock .btns button.primary{background:var(--accent,#b45309);border-color:transparent;color:#fff}'
  ].join('');

  function style() {
    if (D.getElementById('rvStyle')) return;
    var s = D.createElement('style'); s.id = 'rvStyle'; s.textContent = CSS; D.head.appendChild(s);
  }

  /* ---------------- DOM ---------------- */
  function el(t, cls, html) { var n = D.createElement(t); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function sheetOpen() {
    style();
    var sh = D.getElementById('rvSheet');
    if (sh) sh.classList.remove('hide');
  }
  function buildSheet() {
    if (D.getElementById('rvSheet')) return D.getElementById('rvSheet');
    var sh = el('div', 'hide'); sh.id = 'rvSheet';
    sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
    sh.innerHTML = '<div class="rv-card"><div class="rv-grab"></div>' +
      '<h2><span aria-hidden="true">🔍</span><b id="rvTitle"></b></h2>' +
      '<p class="rv-sub" id="rvSub"></p><div id="rvSlot"></div>' +
      '<button class="rv-close" id="rvClose" type="button"></button></div>';
    D.body.appendChild(sh);
    sh.addEventListener('click', function (ev) { if (ev.target === sh) closeSheet(); });
    D.getElementById('rvClose').addEventListener('click', closeSheet);
    return sh;
  }
  function closeSheet() { var sh = D.getElementById('rvSheet'); if (sh) sh.classList.add('hide'); }

  function moveText(act, base) {
    var m = null;
    try { m = A.desc(act, base); } catch (e) { m = null; }
    if (!m) return '—';
    if (typeof m === 'string') return m;
    return m[lang()] || m.ko || '—';
  }

  function renderList(list) {
    buildSheet();
    D.getElementById('rvTitle').textContent = tx('head');
    D.getElementById('rvSub').textContent = tx('sub');
    var slot = D.getElementById('rvSlot');
    D.getElementById('rvClose').textContent = tx('close');
    if (!list || !list.length) {
      slot.innerHTML = '<div class="rv-none">' + esc(tx('none')) + '</div>';
      return;
    }
    var h = '';
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var rank = tx('r' + (i + 1));
      var why = '';
      for (var j = 0; j < t.why.length; j++) why += '<li>' + esc(txf(t.why[j])) + '</li>';
      var nth = Math.round((A.turnNo ? A.turnNo(REC.st[t.k]) : t.k + 1));
      h += '<div class="rv-item" data-i="' + i + '">' +
        '<div class="rv-h"><span class="rv-rank">' + esc(rank) + '</span>' +
        '<span class="rv-turn">' + esc(tx('at').replace('{n}', nth)) + '</span>' +
        '<span class="rv-tier">' + esc(tx(t.tier)) + '</span></div>' +
        '<div class="rv-mv"><i class="rv-dot a"></i>' + esc(tx('you')) + ' <b>' + esc(moveText(t.actual, REC.st[t.k])) + '</b></div>' +
        '<div class="rv-mv"><i class="rv-dot b"></i>' + esc(tx('best')) + ' <b>' + esc(moveText(t.best, REC.st[t.k])) + '</b></div>' +
        (why ? '<ul class="rv-why">' + why + '</ul>' : '') +
        '<div class="rv-btns"><button type="button" data-act="view" data-i="' + i + '">' + esc(tx('view')) + '</button>' +
        '<button type="button" class="primary" data-act="redo" data-i="' + i + '">' + esc(tx('redo')) + '</button></div>' +
        '</div>';
    }
    slot.innerHTML = h;
    var btns = slot.querySelectorAll('button[data-act]');
    Array.prototype.forEach.call(btns, function (b) {
      b.addEventListener('click', function () {
        var i2 = parseInt(b.getAttribute('data-i'), 10);
        if (b.getAttribute('data-act') === 'view') view(i2);
        else redo(i2);
      });
    });
  }

  function open() {
    if (!A) return;
    var sh = buildSheet();
    if (REV.list) { renderList(REV.list); sheetOpen(); return; }
    renderList(null);
    sheetOpen();
    D.getElementById('rvSlot').innerHTML = '<div class="rv-scan">' + esc(tx('scan')) + '</div>';
    D.getElementById('rvTitle').textContent = tx('head');
    D.getElementById('rvSub').textContent = tx('sub');
    var t0 = Date.now();
    setTimeout(function () {
      analyze(function (list) {
        try { var sl = D.getElementById('rvSlot'); if (sl) sl.setAttribute('data-ms', String(Date.now() - t0)); } catch (e0) {}
        renderList(list);
        var s2 = D.getElementById('rvSheet');
        if (s2) s2.classList.remove('hide');
      });
    }, 60);
  }

  /* ---------------- 보드 위에 보여 주기 ---------------- */
  function rectOf(i) {
    var e = null;
    try { e = A.cellEl(i); } catch (err) { e = null; }
    if (!e) return null;
    var r = e.getBoundingClientRect();
    if (!r || !r.width) return null;
    return r;
  }
  function mark(kind, r) {
    var m = D.createElement('div');
    m.className = 'm ' + kind;
    var pad = 2;
    m.style.left = (r.left + pad) + 'px'; m.style.top = (r.top + pad) + 'px';
    m.style.width = (r.width - pad * 2) + 'px'; m.style.height = (r.height - pad * 2) + 'px';
    return m;
  }
  function band(cells) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < cells.length; i++) {
      var r = rectOf(cells[i]); if (!r) continue;
      x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top);
      x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
    }
    if (x1 < 0) return null;
    var m = D.createElement('div');
    m.className = 'm band';
    m.style.left = (x0 - 2) + 'px'; m.style.top = (y0 - 2) + 'px';
    m.style.width = (x1 - x0 + 4) + 'px'; m.style.height = (y1 - y0 + 4) + 'px';
    return m;
  }
  function drawOverlay(actual, best, base) {
    hideOverlay();
    var ov = D.createElement('div'); ov.id = 'rvOv';
    var aMarks = null, bMarks = null;
    try { aMarks = A.marks(actual, base); } catch (e) { aMarks = null; }
    try { bMarks = A.marks(best, base); } catch (e2) { bMarks = null; }
    function paint(mk, kind) {
      if (!mk) return;
      if (mk.band) { var b = band(mk.band); if (b) ov.appendChild(b); }
      var cs = mk.cells || [];
      cs.forEach(function (i) { var r = rectOf(i); if (r) ov.appendChild(mark(kind, r)); });
      /* 두 칸(예: 이동)은 방향을 알 수 있게 화살선을 긋는다 */
      if (cs.length === 2) {
        var r1 = rectOf(cs[0]), r2 = rectOf(cs[1]);
        if (r1 && r2) {
          var col = kind === 'a' ? '#E14B5A' : '#F2B33D';
          var sx = r1.left + r1.width / 2, sy = r1.top + r1.height / 2;
          var ex = r2.left + r2.width / 2, ey = r2.top + r2.height / 2;
          var svg = D.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('style', 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none');
          var ln = D.createElementNS('http://www.w3.org/2000/svg', 'line');
          ln.setAttribute('x1', sx); ln.setAttribute('y1', sy); ln.setAttribute('x2', ex); ln.setAttribute('y2', ey);
          ln.setAttribute('stroke', col); ln.setAttribute('stroke-width', '3');
          ln.setAttribute('stroke-linecap', 'round'); ln.setAttribute('opacity', kind === 'a' ? '.55' : '.95');
          if (kind === 'a') ln.setAttribute('stroke-dasharray', '6 5');
          svg.appendChild(ln);
          ov.appendChild(svg);
        }
      }
    }
    paint(aMarks, 'a'); paint(bMarks, 'b');
    if (!D.getElementById('rvDock')) {
      var lg = el('div', 'lg');
      lg.innerHTML = '<span><i class="a"></i>' + esc(tx('you')) + '</span><span><i class="b"></i>' + esc(tx('best')) + '</span>';
      ov.appendChild(lg);
    }
    D.body.appendChild(ov);
  }
  function hideOverlay() { var o = D.getElementById('rvOv'); if (o && o.parentNode) o.parentNode.removeChild(o); }

  function hideDock() { var d = D.getElementById('rvDock'); if (d) d.classList.add('hide'); }
  function showDock(actual, best, idx, base) {
    style();
    var d = D.getElementById('rvDock');
    if (!d) {
      d = el('div', 'hide'); d.id = 'rvDock';
      d.innerHTML = '<div class="in"><div class="row"><span><i class="a"></i><b id="rvDockA"></b></span>' +
        '<span><i class="b"></i><b id="rvDockB"></b></span></div>' +
        '<div class="btns"><button type="button" id="rvDockBack"></button>' +
        '<button type="button" class="primary" id="rvDockRedo"></button></div></div>';
      D.body.appendChild(d);
      D.getElementById('rvDockBack').addEventListener('click', function () { closeView(); });
      D.getElementById('rvDockRedo').addEventListener('click', function () { redo(REV.view ? REV.view.idx : -1); });
    }
    D.getElementById('rvDockA').textContent = tx('you') + ' ' + moveText(actual, base);
    D.getElementById('rvDockB').textContent = tx('best') + ' ' + moveText(best, base);
    D.getElementById('rvDockBack').textContent = tx('back');
    D.getElementById('rvDockRedo').textContent = tx('redo');
    d.classList.remove('hide');
  }

  /* ---------------- 국면 보기 / 되돌려 두기 ---------------- */
  function view(i) {
    var t = REV.list && REV.list[i];
    if (!t) return;
    var st = null;
    try { st = A.clone(REC.st[t.k]); } catch (e) { st = null; }
    if (!st) { toastLocal(tx('noopen')); return; }
    if (!REV.orig) { try { REV.orig = A.clone(A.live()); } catch (e2) { REV.orig = null; } }
    REV.view = { idx: i, t: t };
    var es0 = D.getElementById('sheetEnd');
    REV.endWas = !!es0 && !es0.classList.contains('hide');
    if (es0) es0.classList.add('hide');
    closeSheet();
    try { A.set(st); } catch (e3) { return; }
    A.render();
    setTimeout(function () { drawOverlay(t.actual, t.best, REC.st[t.k]); }, 30);
    showDock(t.actual, t.best, i, REC.st[t.k]);
  }
  function closeView() {
    hideDock(); hideOverlay();
    if (REV.endWas) {
      var es1 = D.getElementById('sheetEnd');
      if (es1) es1.classList.remove('hide');
      REV.endWas = false;
    }
    if (REV.orig) { try { A.set(REV.orig); } catch (e) {} A.render(); }
    REV.orig = null; REV.view = null;
    var sh = D.getElementById('rvSheet');
    if (sh && REV.list) { renderList(REV.list); sheetOpen(); }
    else if (A.onFinished) A.onFinished();
  }
  function redo(i) {
    var t = i >= 0 ? (REV.list && REV.list[i]) : (REV.view && REV.view.t);
    if (!t) return;
    var st = null;
    try { st = A.clone(REC.st[t.k]); } catch (e) { st = null; }
    if (!st) { toastLocal(tx('noopen')); return; }
    hideDock(); hideOverlay(); closeSheet();
    /* 기록을 그 지점으로 자른다 */
    REC.st = REC.st.slice(0, t.k);
    REC.acts = REC.acts.slice(0, t.k);
    REV.list = null; REV.view = null; REV.orig = null;
    try { A.set(st); } catch (e2) { return; }
    try { A.hint(t.best); } catch (e3) {}
    A.render();
    try { if (A.onRewind) A.onRewind(t.k); } catch (e4) {}
    toastLocal((Math.round(A.turnNo ? A.turnNo(st) : t.k + 1)) + tx('rewound'));
  }

  var toastT = 0;
  function toastLocal(msg) {
    var t = D.getElementById('rvToast');
    if (!t) {
      style();
      t = el('div', ''); t.id = 'rvToast';
      t.style.cssText = 'position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9600;max-width:88vw;background:rgba(24,18,14,.94);color:#fff;font:600 12.5px/1.45 system-ui;padding:10px 14px;border-radius:12px;opacity:0;transition:opacity .18s;pointer-events:none;text-align:center';
      D.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.style.opacity = '0'; }, 2200);
  }

  /* 결과 시트에 복기 버튼 달기 */
  function addButton() {
    var row = D.querySelector('#sheetEnd .btnrow');
    if (!row || D.getElementById('rvOpenBtn')) return;
    var b = el('button', 'ghostbtn'); b.id = 'rvOpenBtn'; b.type = 'button';
    b.style.minHeight = '44px';
    b.textContent = tx('btn');
    b.addEventListener('click', function () { open(); });
    var home = row.querySelector('#btnHome');
    if (home && home.nextSibling) row.insertBefore(b, home.nextSibling); else row.appendChild(b);
  }

  /* 결과 시트가 열릴 때 감지 */
  function watchEnd(shouldReview) {
    var last = false;
    function fire() {
      var sh = D.getElementById('sheetEnd');
      if (!sh) return;
      var openNow = !sh.classList.contains('hide');
      if (openNow && !last) {
        last = true;
        try { addButton(); } catch (e) {}
        if (shouldReview()) setTimeout(function () { if (!sh.classList.contains('hide')) open(); }, 420);
      } else if (!openNow) { last = false; }
    }
    /* MutationObserver 대신 폴링 — 결과 시트는 화면 하나뿐이라 0.35초 확인으로 충분하고 끊기지 않는다 */
    setInterval(fire, 350);
    fire();
  }

  /* ---------------- 공개 API ---------------- */
  W.GameReview = {
    mount: function (adapter) {
      A = adapter;
      style();
      try { wrap(); } catch (e) {}
      var self = this;
      self.reset = reset;
      self.open = open;
      self.isLost = function () { try { return A.lost(); } catch (e) { return false; } };
      self.watchEnd = watchEnd;
      self.tx = tx;
      self.lang = lang;
      /* 언어가 바뀌면 복기 시트·버튼도 즉시 그 언어로 다시 그린다 */
      try {
        new MutationObserver(function () {
          var b = D.getElementById('rvOpenBtn');
          if (b) b.textContent = tx('btn');
          var sh = D.getElementById('rvSheet');
          if (sh && !sh.classList.contains('hide')) { try { renderList(REV.list); } catch (e) {} }
          if (REV.view) { try { showDock(REV.view.t.actual, REV.view.t.best, REV.view.idx, REC.st[REV.view.t.k]); } catch (e2) {} }
        }).observe(D.documentElement, { attributes: true, attributeFilter: ['lang'] });
      } catch (e3) {}
      try { if (A.boot) A.boot(); } catch (e2) {}
      return self;
    }
  };
})();

/* 크라운폴 — 승부 갈림길 복기 어댑터 (core.js 뒤에 로드) */
(function () {
  'use strict';
  var E = window.CrownFallEngine;
  if (!E || !window.GameReview) return;
  function CF() { return window.__CF; }
  function live() { var c = CF(); return c && c.UI ? c.UI.game : null; }
  function clone(s) { return E.clone(s); }
  function X(i) { return 'ABCDEFG'.charAt(i % 7) + (Math.floor(i / 7) + 1); }

  /* ---- 어댑터 ---- */
  function cands(st, n) {
    if (!st || st.winner >= 0) return [];
    var out = [], p = 0;
    if (st.cards && !st.cardUsed && st.cHand && st.cHand[p]) {
      for (var h = 0; h < st.cHand[p].length && out.length < 4; h++) {
        var ca = [];
        try { ca = E.cardActions(st, p, h) || []; } catch (e) { ca = []; }
        for (var q = 0; q < ca.length && q < 3; q++) out.push(ca[q]);
      }
    }
    if (!st.moved) {
      var mv = [];
      try { mv = E.legalMoves(st, p) || []; } catch (e2) { mv = []; }
      for (var i = 0; i < mv.length; i++) out.push({ t: 'move', from: mv[i].from, to: mv[i].to });
    } else if (!st.placed && st.hands && st.hands[p]) {
      var pls = [];
      try { pls = E.legalPlacements(st, p) || []; } catch (e3) { pls = []; }
      /* 왕좌·상대 왕 가까운 배치를 우선, 나머지는 고르게 솎기 */
      pls.sort(function (a, b) {
        var da = 99, db = 99;
        try { da = Math.min.apply(null, a.cells.map(function (c) { return E.cheb(c, st.throne); })); } catch (e) {}
        try { db = Math.min.apply(null, b.cells.map(function (c) { return E.cheb(c, st.throne); })); } catch (e) {}
        return da - db;
      });
      var cap = Math.min(pls.length, 14), step = Math.max(1, Math.floor(pls.length / cap));
      for (var k = 0; k < pls.length && out.length < n; k += step) out.push(pls[k]);
    }
    return out.slice(0, n || 22);
  }

  function follow(st, side) {
    if (!st || st.winner >= 0 || st.turn !== side) return null;
    if (!st.moved) {
      var mv = [], best = null, bv = -1e18;
      try { mv = E.legalMoves(st, side) || []; } catch (e) { mv = []; }
      for (var i = 0; i < mv.length && i < 20; i++) {
        var c = E.clone(st);
        if (!E.applyAction(c, { t: 'move', from: mv[i].from, to: mv[i].to }).ok) continue;
        var v = E.evaluate(c, side);
        if (v > bv) { bv = v; best = { t: 'move', from: mv[i].from, to: mv[i].to }; }
      }
      return best || { t: 'skip' };
    }
    if (!st.placed) {
      var pls = [], pick = null; bv = -1e18;
      try { pls = E.legalPlacements(st, side) || []; } catch (e2) { pls = []; }
      var cap = Math.min(pls.length, 22), step = Math.max(1, Math.floor(pls.length / cap));
      for (var j = 0; j < pls.length; j += step) {
        var c2 = E.clone(st);
        var a = pls[j], act = { t: 'place', hi: a.hi, rot: a.rot, ox: a.ox, oy: a.oy, cells: a.cells };
        if (!E.applyAction(c2, act).ok) continue;
        var v2 = E.evaluate(c2, side);
        if (v2 > bv) { bv = v2; pick = act; }
      }
      return pick || { t: 'skipPlace' };
    }
    return null;
  }

  function why(base, act) {
    var out = [], st = E.clone(base);
    if (!E.applyAction(st, act).ok) return out;
    try { if (st.winner === 0) out.push('cfWin'); } catch (e) {}
    try { if (E.crownMoves(st, 1).length <= 1) out.push('cfTrap'); } catch (e2) {}
    try { var c0 = E.findCrown(st, 0); if (c0 === st.throne) out.push('cfThrone'); } catch (e3) {}
    try { if (E.inCheck(st, 1)) out.push('cfCheck'); } catch (e4) {}
    try { if (st.cap[0] > base.cap[0]) out.push('cfCap'); } catch (e5) {}
    try {
      if (E.crownMoves(st, 0).length - E.crownMoves(base, 0).length >= 2) out.push('cfEscape');
    } catch (e6) {}
    try {
      if (E.territoryCount(st, 0) - E.territoryCount(base, 0) >= 2) out.push('cfTerr');
    } catch (e7) {}
    if (!out.length) out.push('cfFlow');
    return out;
  }

  function tid(act, base) {
    if (act && act.id) return act.id;
    try { if (base && base.hands && base.hands[0] && base.hands[0][act.hi]) return base.hands[0][act.hi].id; } catch (e) {}
    return '';
  }
  function desc(act, base) {
    if (!act) return '—';
    if (act.t === 'move') return X(act.from) + '→' + X(act.to);
    if (act.t === 'place') {
      var cells = act.cells || [];
      if (!cells.length) { try { cells = E.cellsOfPlacement(tid(act, base), act.rot, act.ox, act.oy) || []; } catch (e) {} }
      var nm = tid(act, base) || '🧱';
      return cells.length ? nm + ' ' + X(cells[0]) + '·' + cells.length : nm;
    }
    if (act.t === 'card') return '🃏 ' + String(act.id || '');
    if (act.t === 'skip') return '—';
    if (act.t === 'skipPlace') return '—';
    return '—';
  }
  var TILE = {};
  function stTileId(act) { return act.id || TILE[act.hi] || ''; }
  function marks(act, base) {
    if (!act) return { cells: [] };
    if (act.t === 'move') return { cells: [act.from, act.to] };
    if (act.t === 'place') {
      var cells = act.cells || [];
      if (!cells.length) { try { cells = E.cellsOfPlacement(tid(act, base), act.rot, act.ox, act.oy) || []; } catch (e) {} }
      return { cells: cells };
    }
    if (act.t === 'card') return { cells: (act.cell !== undefined && act.cell >= 0) ? [act.cell] : [] };
    return { cells: [] };
  }

  function lost() {
    var c = CF();
    if (!c || !c.UI || !c.UI.game) return false;
    var g = c.UI.game;
    return c.CFG.mode === 'ai' && g.winner >= 0 && g.winner !== 0;
  }

  var A = {
    key: 'cf', human: 0, E: E,
    clone: clone, live: live,
    set: function (st) { var c = CF(); if (c && c.UI) c.UI.game = st; },
    render: function () { var c = CF(); if (c && c.render) c.render(); },
    applied: function (act) { return false; },
    apply: function (st, act) { try { return !!(E.applyAction(st, act) || {}).ok; } catch (e) { return false; } },
    quick: function (st) { return E.evaluate(st, 0); },
    cands: cands, follow: follow, why: why, desc: desc, marks: marks,
    winner: function (st) { return st.winner; },
    midTurn: function (st) { return st.winner < 0 && !(st.moved && st.placed); },
    skipRecord: function (act) { return act && (act.t === 'skip' || act.t === 'skipPlace'); },
    turnNo: function (st) { return st.round || 1; },
    cellEl: function (i) { return document.querySelector('#board .cell[data-i="' + i + '"]'); },
    lost: lost,
    hint: function (act) {
      var c = CF(); if (!c || !c.UI) return;
      if (act.t === 'move') { c.UI.hint = { cells: [act.from, act.to] }; c.UI.sel.piece = act.from; }
      else if (act.t === 'place') {
        c.UI.hint = { cells: marks(act).cells.slice() };
        c.UI.sel.tile = act.hi; c.UI.sel.rot = act.rot;
      }
    },
    onRewind: function () {
      var c = CF(); if (!c || !c.UI) return;
      c.UI.sel = { piece: -1, tile: -1, rot: 0, card: -1 };
      c.UI.busy = false; c.UI.endG = null; c.UI.hint = null;
      var es = document.getElementById('sheetEnd'); if (es) es.classList.add('hide');
      c.render();
      var g = c.UI.game;
      if (g && g.winner < 0 && c.CFG.mode === 'ai' && g.turn !== 0) {
        try { c.after && c.after(); } catch (e) {}
      }
    },
    onFinished: function () {
      var es = document.getElementById('sheetEnd');
      if (es && !es.classList.contains('hide')) return;
      var c = CF(); if (c && c.UI && c.UI.endG) { if (c.end) c.end(); }
    },
    boot: function () {
      /* 앱(__CF)은 DOMContentLoaded 뒤에 만들어지므로 여기서 기다리지 않는다 */
      window.GameReview.watchEnd(function () { return lost(); });
    }
  };
  window.GameReview.mount(A);
})();
