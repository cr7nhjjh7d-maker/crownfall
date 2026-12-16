/* 공개 웹 PWA 도우미 — 홈 화면 설치 칩 · iOS/인앱 브라우저 안내 · SW 등록
   공개 웹(dist)에만 들어간다. 미니앱 버전에는 넣지 않는다.
   외부 요청 0 · 개인정보 0 · 아무것도 전송하지 않는다. */
(function () {
  'use strict';
  var STR = {
    ko: { install: '앱으로 설치', ios: '공유 → 홈 화면에 추가', inapp: '사파리·크롬으로 열어 주세요', close: '닫기' },
    en: { install: 'Install app', ios: 'Share → Add to Home Screen', inapp: 'Open in Safari or Chrome', close: 'Close' },
    ja: { install: 'アプリとして追加', ios: '共有 → ホーム画面に追加', inapp: 'Safari・Chromeで開いてください', close: '閉じる' },
    zh: { install: '安装应用', ios: '分享 → 添加到主屏幕', inapp: '请在 Safari 或 Chrome 中打开', close: '关闭' }
  };
  function pick() {
    var saved = '';
    try { saved = String(localStorage.getItem('cf.lang') || ''); } catch (e) {}
    if (saved === 'en' || saved === 'ja' || saved === 'zh' || saved === 'ko') return saved;
    var l = '';
    try { l = String(document.documentElement.getAttribute('lang') || '').toLowerCase(); } catch (e) {}
    if (l.indexOf('zh') === 0) return 'zh';
    if (l.indexOf('ja') === 0) return 'ja';
    if (l.indexOf('en') === 0) return 'en';
    return 'ko';
  }
  var L = pick();
  function S(k, lang) { var l = lang || L; return (STR[l] && STR[l][k]) || STR.ko[k]; }
  function safe(f) { try { f(); } catch (e) {} }

  safe(function () {
    if (!navigator.serviceWorker || location.protocol !== 'https:') return;
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  });

  function standalone() {
    var r = false;
    safe(function () {
      if (navigator.standalone === true) r = true;
      if (matchMedia('(display-mode: standalone)').matches) r = true;
    });
    return r;
  }
  var ua = '';
  safe(function () { ua = String(navigator.userAgent || ''); });
  var isIOS = /iPhone|iPad|iPod/.test(ua);
  var isInApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\/|everytime|DaumApps/i.test(ua);

  function mount() {
    if (standalone()) return;
    var host = document.getElementById('scHome');
    if (!host) return;
    var b = document.createElement('button');
    b.id = 'pwaChip';
    b.type = 'button';
    b.textContent = '📲 ' + S(isIOS || isInApp ? 'ios' : 'install');
    b.style.cssText = 'flex:1;min-height:44px;padding:0 10px;border-radius:14px;' +
      'font:600 12px/1.2 -apple-system,system-ui,sans-serif;' +
      'border:1px solid var(--line);background:var(--panel2);color:var(--ink2);' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    b.addEventListener('click', function () {
      b.textContent = isIOS || isInApp ? '⬆︎ ' + S('ios') : '📲 ' + S('install');
      setTimeout(function () { b.remove(); }, 5200);
    });
    var foot = host.querySelector('.foot');
    if (foot && foot.parentNode) foot.parentNode.insertBefore(b, foot);
    else document.body.appendChild(b);
    /* 언어가 바뀌면 칩 문구를 즉시 새 언어로 바꾼다 */
    safe(function () {
      document.addEventListener('cf:lang', function (ev) {
        try {
          if (!b.isConnected) return;
          var l = (ev && ev.detail) || pick();
          b.textContent = '📲 ' + S(isIOS || isInApp ? 'ios' : 'install', l);
        } catch (e) {}
      });
    });
    setTimeout(function () { safe(function () { b.remove(); }); }, 14000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
