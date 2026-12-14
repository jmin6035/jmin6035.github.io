/* 12/15 사용자 '각 대표 탭에 니가 만든 거 넣어라': 포털 틀(ui/shell.js 왼쪽 메뉴 · 세부 탭)은 그대로 두고, 대표 탭(현황 · 일별 가동계획 · 부족·발주 · 도금 실적 · 계획 규칙)의
   내용 자리에 3판 화면(v3/*.html)을 넣음. 옛 내용은 숨김(주소 끝 ?old 면 옛 내용 그대로). 새 화면 높이에 맞춰 칸 높이를 늘림 */
(function () {
  'use strict';
  if (!window.V3EMB) return;
  const st = document.createElement('style');
  st.textContent = 'html.v3emb #ct-main, html.v3emb main.wrap > :not(#v3emb) { display: none !important; } html.v3emb main.wrap { max-width: none !important; padding: 0 !important; }'
    + ' html.v3emb .scope, html.v3emb .hd-scope, html.v3emb #v2-flag, html.v3emb #ui-ctl { display: none !important; }'   /* 숨긴 옛 내용만 바꾸는 단추(전체 · 도금 · 컬러, 이전 양식) */
    + ' #v3emb { display: block; width: 100%; border: 0; min-height: 860px; background: transparent; }';
  document.head.appendChild(st);
  const main = document.querySelector('main.wrap') || document.getElementById('ct-main').parentNode;
  const f = document.createElement('iframe');
  f.id = 'v3emb';
  f.title = document.title;
  f.src = window.V3EMB.replace(/(#|$)/, (m) => (window.V3EMB.includes('?') ? '&' : '?') + 'embed=1' + m);
  main.insertBefore(f, main.firstChild);
  const fit = () => { try { const d = f.contentDocument; if (d && d.body) { const h = Math.max(d.documentElement.scrollHeight, d.body.scrollHeight); if (h && Math.abs(f.offsetHeight - h) > 2) f.style.height = h + 'px'; } } catch (e) { /* 무시 */ } };
  f.addEventListener('load', fit);
  setInterval(fit, 700);
  // 12/15 사용자 '대표 화면만 띄워 놓고 세부 탭을 못 들어가게 하면': 같은 파일의 세부 탭(예 일별 가동계획 → '4 소재' = gyehoek.html#mat)은 옛 내용 그대로 — 주소에 # 이 있으면 새 화면을 내림
  const sync = () => { const on = !location.hash || location.hash === '#'; document.documentElement.classList.toggle('v3emb', on); f.style.display = on ? '' : 'none'; };
  window.addEventListener('hashchange', sync);
  sync();
  const offSub = () => document.querySelectorAll('.shell-nav .nv-sub a[aria-current], .ct-tabs a[aria-current], .ct-tabs a.on').forEach((a) => { a.removeAttribute('aria-current'); a.classList.remove('on'); });
  [300, 1000, 2500].forEach((ms) => setTimeout(offSub, ms));
})();
