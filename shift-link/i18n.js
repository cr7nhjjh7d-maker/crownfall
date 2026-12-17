/* ShiftLink i18n — ko / en / ja / zh
   화면에 나오는 모든 문장은 여기서만 나온다(잔존 한글 0 검증은 verify.py가 한다). */
(function (root) {
  'use strict';
  var S = {
    ko: {
      title: '시프트링크', sub: 'ShiftLink', tagline: '놓고, 밀면, 이어진다',
      cut1t: '놓기', cut1d: '빈 칸에 돌 1개',
      cut2t: '밀기', cut2d: '놓은 돌의 줄을 1칸',
      cut3t: '연결', cut3d: '4개가 이어지면 승리',
      play: '대전 시작', again: '한 판 더', home: '홈',
      diff0: '입문', diff1: '보통', diff2: '고수',
      modeAI: 'AI 대전', mode2P: '2인 대전',
      rules: '규칙', rulesTitle: '규칙 · 30초',
      turn: '턴', myTurn: '내 차례', oppTurn: '상대 차례', p1Turn: '선공 차례', p2Turn: '후공 차례',
      step1: '놓기', step2: '밀기',
      hintPlace: '빈 칸을 눌러 돌을 놓으세요', hintShift: '밀 방향을 고르세요',
      hint: '힌트', undo: '무르기', sound: '소리', light: '밝게', dark: '어둡게',
      win: '승리', lose: '패배',
      whyLink: '4개를 이었습니다', whyLongest: '턴 제한 — 가장 긴 연결',
      whyCenter: '턴 제한 — 중앙 우위', whyCore: '턴 제한 — 안쪽 우위',
      whySecond: '턴 제한 — 완전 동률, 후공 승',
      onboardTitle: '10초면 충분해요', onboardGo: '시작', gotit: '알겠어요',
      hr_win: '이 줄을 밀면 4개가 이어져요',
      hr_push: '상대 돌을 판 밖으로 밀어낼 수 있어요',
      hr_double: '위협이 두 줄 — 다음 수가 결정타',
      hr_three: '3개를 만들어 다음 수를 노려요',
      hr_center: '가운데를 잡으면 연결이 쉬워요',
      toastForbidden: '상대가 방금 민 줄은 바로 되밀 수 없어요',
      toastFirst: '첫 수는 놓기만 해요',
      toastEdge: '놓은 돌이 떨어지는 쪽으로는 못 밀어요',
      toastFall: '돌이 판 밖으로 나갔어요',
      toastMine: '내 돌이 판 밖으로 나갔어요',
      toastOpp: '상대 돌을 밀어냈어요',
      toastTurn: '내 차례예요',
      statTurn: '턴', statBest: '최장 연결', statLinks: '연결 위협',
      you: '나', ai: 'AI', p1: '선공', p2: '후공',
      a11yBoard: '보드', a11yLang: '언어', a11yCell: '칸', a11yArrow: '밀기 방향',
      loading: '준비 중',
      rulesBody: [
        '① 빈 칸에 내 돌을 하나 놓습니다.',
        '② 방금 놓은 돌이 있는 가로줄이나 세로줄을 골라 좌우 또는 위아래로 1칸 밉니다.',
        '끝에서 밀려난 돌은 판 밖으로 나가 사라집니다.',
        '방금 놓은 돌이 떨어지는 방향으로는 밀 수 없습니다.',
        '상대가 방금 민 줄을 곧바로 반대로 되밀 수는 없습니다.',
        '첫 수는 양쪽 모두 놓기만 합니다.',
        '밀기가 끝난 뒤 내 돌 4개가 가로·세로·대각으로 이어지면 바로 승리입니다.',
        '30턴이 지나면 긴 연결 → 중앙 → 안쪽 → 후공 순으로 우승자를 정합니다.'
      ]
    },
    en: {
      title: 'ShiftLink', sub: 'ShiftLink', tagline: 'Place. Slide. Link.',
      cut1t: 'Place', cut1d: 'One stone on an empty cell',
      cut2t: 'Slide', cut2d: 'Its line, one cell over',
      cut3t: 'Link', cut3d: 'Four in a line wins',
      play: 'Play', again: 'Play again', home: 'Home',
      diff0: 'Easy', diff1: 'Normal', diff2: 'Hard',
      modeAI: 'vs AI', mode2P: 'Two players',
      rules: 'Rules', rulesTitle: 'Rules · 30 seconds',
      turn: 'Turn', myTurn: 'Your turn', oppTurn: 'Opponent', p1Turn: 'First player', p2Turn: 'Second player',
      step1: 'Place', step2: 'Slide',
      hintPlace: 'Tap an empty cell to place', hintShift: 'Choose a direction',
      hint: 'Hint', undo: 'Undo', sound: 'Sound', light: 'Light', dark: 'Dark',
      win: 'You win', lose: 'You lose',
      whyLink: 'Four linked', whyLongest: 'Turn limit — longest link',
      whyCenter: 'Turn limit — centre holds', whyCore: 'Turn limit — inner board',
      whySecond: 'Turn limit — dead even, second player wins',
      onboardTitle: 'Ten seconds is enough', onboardGo: 'Start', gotit: 'Got it',
      hr_win: 'This slide links four',
      hr_push: 'It pushes an enemy stone off the board',
      hr_double: 'Two threats at once — next turn finishes',
      hr_three: 'It makes three and sets up the next move',
      hr_center: 'The centre makes linking easier',
      toastForbidden: 'You cannot slide the line back right away',
      toastFirst: 'First turn: place only',
      toastEdge: 'That slide would drop your own stone',
      toastFall: 'A stone left the board',
      toastMine: 'Your stone left the board',
      toastOpp: 'You pushed an enemy stone off',
      toastTurn: 'Your turn',
      statTurn: 'Turns', statBest: 'Longest link', statLinks: 'Threats',
      you: 'You', ai: 'AI', p1: 'First', p2: 'Second',
      a11yBoard: 'Board', a11yLang: 'Language', a11yCell: 'Cell', a11yArrow: 'Slide direction',
      loading: 'Loading',
      rulesBody: [
        '1. Place one of your stones on an empty cell.',
        '2. Slide the row or column holding that stone one cell: left, right, up or down.',
        'A stone pushed off the edge leaves the board for good.',
        'You cannot slide in a direction that drops the stone you just placed.',
        'You cannot slide the line your opponent just slid straight back.',
        'On their first turn both players place only.',
        'After the slide, four of your stones in a row, column or diagonal win at once.',
        'After 30 turns the longest link wins, then the centre, then the inner board, then the second player.'
      ]
    },
    ja: {
      title: 'シフトリンク', sub: 'ShiftLink', tagline: '置いて、ずらして、つなぐ',
      cut1t: '置く', cut1d: '空きマスに石を1個',
      cut2t: 'ずらす', cut2d: 'その列を1マス',
      cut3t: 'つなぐ', cut3d: '4個そろえば勝ち',
      play: '対戦開始', again: 'もう一局', home: 'ホーム',
      diff0: '入門', diff1: '普通', diff2: '上級',
      modeAI: 'AI対戦', mode2P: '2人対戦',
      rules: 'ルール', rulesTitle: 'ルール · 30秒',
      turn: 'ターン', myTurn: 'あなたの番', oppTurn: '相手の番', p1Turn: '先手の番', p2Turn: '後手の番',
      step1: '置く', step2: 'ずらす',
      hintPlace: '空きマスをタップして石を置きます', hintShift: 'ずらす方向を選びます',
      hint: 'ヒント', undo: '待った', sound: '音', light: '明るく', dark: '暗く',
      win: '勝利', lose: '敗北',
      whyLink: '4個をつなぎました', whyLongest: 'ターン制限 — 最長の連結',
      whyCenter: 'ターン制限 — 中央を確保', whyCore: 'ターン制限 — 内側を確保',
      whySecond: 'ターン制限 — 完全同点、後手の勝ち',
      onboardTitle: '10秒で覚えられます', onboardGo: '開始', gotit: 'わかりました',
      hr_win: 'この列をずらすと4個がつながります',
      hr_push: '相手の石を盤外へ押し出せます',
      hr_double: '脅威が二列 — 次の手で決まります',
      hr_three: '3個にして次の手を狙います',
      hr_center: '中央を取るとつなぎやすくなります',
      toastForbidden: '相手がずらした列はすぐには戻せません',
      toastFirst: '最初の手は置くだけです',
      toastEdge: '置いた石が落ちる方向にはずらせません',
      toastFall: '石が盤外に出ました',
      toastMine: '自分の石が盤外に出ました',
      toastOpp: '相手の石を押し出しました',
      toastTurn: 'あなたの番です',
      statTurn: 'ターン', statBest: '最長連結', statLinks: '連続の脅威',
      you: 'あなた', ai: 'AI', p1: '先手', p2: '後手',
      a11yBoard: 'ボード', a11yLang: '言語', a11yCell: 'マス', a11yArrow: 'ずらす方向',
      loading: '準備中',
      rulesBody: [
        '① 空きマスに自分の石を1個置きます。',
        '② 置いた石がある行または列を選び、左右または上下に1マスずらします。',
        '端から押し出された石は盤外に出て消えます。',
        '置いた石が落ちる方向にはずらせません。',
        '相手がずらした列をすぐに逆へ戻すことはできません。',
        '最初の手は両者とも置くだけです。',
        'ずらした後に自分の石が4個、縦・横・斜めにつながれば即勝利です。',
        '30ターン経過後は、長い連結 → 中央 → 内側 → 後手の順で勝者を決めます。'
      ]
    },
    zh: {
      title: '移位连线', sub: 'ShiftLink', tagline: '落子，推移，连线',
      cut1t: '落子', cut1d: '空格放一颗棋子',
      cut2t: '推移', cut2d: '把它所在的线推1格',
      cut3t: '连线', cut3d: '四子连线即获胜',
      play: '开始对战', again: '再来一局', home: '首页',
      diff0: '入门', diff1: '普通', diff2: '高手',
      modeAI: '人机对战', mode2P: '双人对战',
      rules: '规则', rulesTitle: '规则 · 30秒',
      turn: '回合', myTurn: '你的回合', oppTurn: '对手回合', p1Turn: '先手回合', p2Turn: '后手回合',
      step1: '落子', step2: '推移',
      hintPlace: '点击空格放下一颗棋子', hintShift: '选择推移方向',
      hint: '提示', undo: '悔棋', sound: '声音', light: '明亮', dark: '暗色',
      win: '胜利', lose: '失败',
      whyLink: '四子成功连线', whyLongest: '回合上限 — 最长连线',
      whyCenter: '回合上限 — 占据中央', whyCore: '回合上限 — 内侧占优',
      whySecond: '回合上限 — 完全持平，后手获胜',
      onboardTitle: '十秒就能学会', onboardGo: '开始', gotit: '明白了',
      hr_win: '推这一线就能四子连线',
      hr_push: '可以把对方的棋子推出棋盘',
      hr_double: '双线威胁 — 下一手决定胜负',
      hr_three: '连成三个，为下一手做准备',
      hr_center: '占据中央更容易连线',
      toastForbidden: '对方刚推的线不能马上推回去',
      toastFirst: '第一手只能落子',
      toastEdge: '朝会把自己的棋子挤出的方向不能推',
      toastFall: '有棋子被推出棋盘',
      toastMine: '你的棋子被推出棋盘了',
      toastOpp: '你把对方的棋子挤出去了',
      toastTurn: '轮到你了',
      statTurn: '回合', statBest: '最长连线', statLinks: '连线威胁',
      you: '你', ai: 'AI', p1: '先手', p2: '后手',
      a11yBoard: '棋盘', a11yLang: '语言', a11yCell: '格', a11yArrow: '推移方向',
      loading: '准备中',
      rulesBody: [
        '① 在空格放下一颗自己的棋子。',
        '② 选择这颗棋子所在的行或列，向左、右、上或下推移1格。',
        '被挤出边缘的棋子会离开棋盘并消失。',
        '不能朝会把自己刚放的棋子挤出的方向推移。',
        '不能把对方刚推过的线立刻推回去。',
        '双方的第一手都只能落子。',
        '推移结束后，自己的四颗棋子横、竖或斜着连成一线即立刻获胜。',
        '30回合后按最长连线 → 中央 → 内侧 → 后手的顺序判定胜者。'
      ]
    }
  };
  var LANGS = ['ko', 'en', 'ja', 'zh'];
  function t(lang, key) {
    var pack = S[lang] || S.ko;
    if (pack[key] !== undefined) return pack[key];
    if (S.ko[key] !== undefined) return S.ko[key];
    return key;
  }
  function norm(l) {
    l = String(l || '').toLowerCase();
    if (l.indexOf('zh') === 0) return 'zh';
    if (l.indexOf('ja') === 0) return 'ja';
    if (l.indexOf('en') === 0) return 'en';
    if (l.indexOf('ko') === 0) return 'ko';
    return '';
  }
  root.SLI18N = { STR: S, LANGS: LANGS, t: t, norm: norm };
})(typeof window !== 'undefined' ? window : this);
