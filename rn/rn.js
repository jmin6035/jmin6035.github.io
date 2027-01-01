/* 가동포털 새 판(시안) 틀: 머리 줄 · 전체 메뉴 · 화면 찾기 · 밝게/어둡게 · 탭 밑줄 · 복사 알림 */
/* 12/31 사용자(휴대폰 캡처 '이게 맞아?'): 새 판은 1366 폭부터 맞춘 화면이라 휴대폰 폭에서는 탭 · 숫자가 겹치고 그래프가 찌그러짐 → 좁은 기기(짧은 변 900 미만)에서는 화면 폭을 1366 으로 잡아 PC 화면 그대로 줄여 보여 줌(손가락으로 넓혀 봄) */
(function () { try { var m = document.querySelector('meta[name=viewport]'); if (m && !document.documentElement.hasAttribute('data-phone') && Math.min(screen.width, screen.height) < 900) m.setAttribute('content', 'width=1366'); } catch (e) { /* 그대로 */ } })();
(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const RN = window.RN = { $, $$, esc };
  const NEW = { 'hy.html': 'home.html', 'hy.html?new': 'home.html', 'gyehoek.html': 'cal.html', 'gyehoek.html#mat': 'mat.html', 'suju.html#dash': 'suju.html', 'ct_prod.html#run': 'run.html', 'ct_plan.html#load': 'load.html', 'plating_actual.html?new': 'plating_actual.html' };
  RN.href = (h) => NEW[h] || String(h).replace(/[?#].*$/, '');
  try { const t = localStorage.getItem('rn-theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
  const I = { find: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>', sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>', moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>' };
  RN.shell = function (nav, cur, fresh) {
    const gi = nav.findIndex((g) => g.sub.some((s) => RN.href(s.href) === cur));
    const top = document.createElement('header'); top.className = 'top';
    top.innerHTML = '<a class="brand" href="home.html"><svg viewBox="0 0 40 40"><defs><clipPath id="mk"><rect width="40" height="40" rx="11"/></clipPath></defs><g clip-path="url(#mk)"><rect width="40" height="40" fill="#0b1220"/><path d="M-6 30 30-6h9L3 30z" fill="#2452d6"/><path d="M4 40 40 4v9L13 40z" fill="#7da2ff"/><path d="M17 40 40 17v8L25 40z" fill="#fff"/></g></svg>가동포털<small>도금 · 컬러</small></a>'
      + '<nav class="nav">' + nav.map((g, i) => '<button type="button" data-g="' + i + '" class="' + (i === gi ? 'cur' : '') + '">' + esc(g.name) + '</button>').join('') + '</nav><span class="sp"></span>'
      + '<span class="fresh"><i></i><span>실적 <b>' + esc(fresh.act) + '</b>까지</span><span>자료 ' + esc(fresh.data) + '</span></span>'
      + '<button type="button" class="find" id="rn-find">' + I.find + '<span>화면 찾기</span><kbd>Ctrl K</kbd></button>'
      + '<button type="button" class="ico" id="rn-theme" aria-label="밝게 · 어둡게">' + I.moon + '</button>';
    // 1/1 지휘 방 · 사용자 '12월 실적은 따로 챙기고, 1월로 전면개편': 지난달 마감 자료 보기(?arc=YYYY-MM → engine/crypto.js 가 published/archive_YYYY-MM/ 을 먼저 읽음)
    const ARCS = ['2026-12'], arc = (() => { try { const q = new URLSearchParams(location.search).get('arc'); if (q !== null) { if (/^\d{4}-\d{2}$/.test(q)) sessionStorage.setItem('gp-arc', q); else sessionStorage.removeItem('gp-arc'); } return sessionStorage.getItem('gp-arc') || ''; } catch (e) { return ''; } })();
    const mLab = (ym) => +ym.slice(5) + '월';
    if (!arc) { const a = document.createElement('a'); a.className = 'arc-go'; a.href = '?arc=' + ARCS[0]; a.textContent = mLab(ARCS[0]) + ' 실적'; a.title = mLab(ARCS[0]) + ' 마감 자료로 보기(보관본)'; top.querySelector('.fresh').before(a); }
    let arcBar = null; if (arc) { arcBar = document.createElement('div'); arcBar.className = 'arc-bar'; arcBar.innerHTML = '<b>' + esc(mLab(arc)) + ' 마감 자료(보관본)</b> 보는 중 — 숫자는 ' + esc(mLab(arc)) + ' 기준입니다 <a href="?arc=">지금 자료로</a>'; }
    const mega = document.createElement('div'); mega.className = 'mega';
    mega.innerHTML = nav.map((g, i) => '<div class="col" data-g="' + i + '"><h4>' + esc(g.no) + '<span>' + esc(g.name) + '</span></h4>' + g.sub.map((s) => '<a href="' + esc(RN.href(s.href)) + '" class="' + (RN.href(s.href) === cur ? 'cur' : '') + '">' + esc(s.t) + '</a>').join('') + '</div>').join('');
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    document.body.prepend(scrim); document.body.prepend(mega); document.body.prepend(top);
    if (arcBar) top.after(arcBar);
    let tm = 0;
    const open = (i) => { clearTimeout(tm); mega.classList.add('on'); scrim.classList.add('on'); $$('.col', mega).forEach((c) => c.classList.toggle('hi', +c.dataset.g === i)); $$('.nav button', top).forEach((b) => b.classList.toggle('open', +b.dataset.g === i)); };
    const close = () => { tm = setTimeout(() => { mega.classList.remove('on'); scrim.classList.remove('on'); $$('.nav button', top).forEach((b) => b.classList.remove('open')); }, 140); };
    $$('.nav button', top).forEach((b) => { b.addEventListener('mouseenter', () => open(+b.dataset.g)); b.addEventListener('click', () => open(+b.dataset.g)); b.addEventListener('mouseleave', close); });
    mega.addEventListener('mouseenter', () => clearTimeout(tm)); mega.addEventListener('mouseleave', close); scrim.addEventListener('click', close);
    $$('.col', mega).forEach((c) => c.addEventListener('mouseenter', () => open(+c.dataset.g)));
    // 밝게 · 어둡게
    const tb = $('#rn-theme', top), setIcon = () => { tb.innerHTML = document.documentElement.dataset.theme === 'dark' ? I.sun : I.moon; }; setIcon();
    tb.addEventListener('click', () => { const d = document.documentElement.dataset.theme === 'dark' ? '' : 'dark'; if (d) document.documentElement.dataset.theme = d; else delete document.documentElement.dataset.theme; try { localStorage.setItem('rn-theme', d); } catch (e) {} setIcon(); });
    // 화면 찾기
    const all = []; nav.forEach((g) => g.sub.forEach((s) => all.push({ t: s.t, g: g.name, href: RN.href(s.href) })));
    const pal = document.createElement('div'); pal.className = 'pal'; pal.innerHTML = '<div class="box"><input type="text" placeholder="화면 이름" aria-label="화면 찾기"><ul></ul></div>'; document.body.append(pal);
    const inp = $('input', pal), ul = $('ul', pal); let sel = 0, hits = [];
    const draw = () => { const q = inp.value.trim(); hits = all.filter((x) => !q || (x.t + x.g).replace(/\s/g, '').includes(q.replace(/\s/g, ''))).slice(0, 9); sel = Math.min(sel, Math.max(0, hits.length - 1)); ul.innerHTML = hits.map((x, i) => '<li class="' + (i === sel ? 'on' : '') + '" data-i="' + i + '">' + esc(x.t) + '<small>' + esc(x.g) + '</small></li>').join(''); };
    const popen = () => { pal.classList.add('on'); inp.value = ''; sel = 0; draw(); setTimeout(() => inp.focus(), 30); }, pclose = () => pal.classList.remove('on');
    $('#rn-find', top).addEventListener('click', popen); pal.addEventListener('click', (e) => { if (e.target === pal) pclose(); const li = e.target.closest('li'); if (li) location.href = hits[+li.dataset.i].href; });
    inp.addEventListener('input', () => { sel = 0; draw(); });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); popen(); return; }
      if (!pal.classList.contains('on')) return;
      if (e.key === 'Escape') pclose(); else if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter' && hits[sel]) location.href = hits[sel].href;
    });
    // 복사 알림
    const toast = document.createElement('div'); toast.className = 'toast'; document.body.append(toast); let tt = 0;
    document.addEventListener('copy', () => { const n = String(getSelection()).trim(); if (!n) return; toast.textContent = '복사됨'; toast.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('on'), 1300); });
    return gi;
  };
  RN.setFresh = function (f) { const el = $('.top .fresh'); if (el && f) el.innerHTML = '<i></i><span>실적 <b>' + esc(f.act) + '</b>까지</span><span>자료 ' + esc(f.data) + '</span>'; };
  /* 12/23 검수: 날짜 범위의 물결표(1/1 ~ 1/24)는 줄표로, 겹친 단위 · 풀어 쓴 말 바로잡기 — 옛 화면에서 읽어 온 글에도 똑같이 */
  RN.tidy = function (root) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.nodeValue; if (!t || t.length < 2) continue; const u = t.replace(/(\d\)?|[일월화수목금토]\)|시)\s*~\s*(?=\d|다음날|익일)/g, '$1–').replace(/톤\s*톤/g, '톤').replace(/고치기/g, '수정'); if (u !== t) n.nodeValue = u; } };
  document.addEventListener('DOMContentLoaded', () => { const pg = document.querySelector('.page'); if (!pg) return; let q = 0; new MutationObserver(() => { if (q) return; q = 1; requestAnimationFrame(() => { q = 0; RN.tidy(pg); }); }).observe(pg, { childList: true, subtree: true, characterData: true }); });
  RN.tabs = function (nav, gi, cur) {
    const g = nav[gi]; if (!g) return '';
    return '<div class="tabs">' + g.sub.map((s) => '<a href="' + esc(RN.href(s.href)) + '" class="' + (RN.href(s.href) === cur ? 'cur' : '') + '">' + esc(s.t) + '</a>').join('') + '<i class="ink"></i></div>';
  };
  RN.ink = function () { const t = $('.tabs'), c = t && $('a.cur', t), k = t && $('.ink', t); if (!c) return; let from = null; try { from = JSON.parse(sessionStorage.getItem('rn-ink') || 'null'); } catch (e) {} const to = { l: c.offsetLeft + 14, w: c.offsetWidth - 28 }; if (from) { k.style.transition = 'none'; k.style.left = from.l + 'px'; k.style.width = from.w + 'px'; k.offsetWidth; k.style.transition = ''; } k.style.left = to.l + 'px'; k.style.width = to.w + 'px'; try { sessionStorage.setItem('rn-ink', JSON.stringify(to)); } catch (e) {} };
  RN.seg = function (el) { const p = document.createElement('i'); p.className = 'pill'; el.prepend(p); const mv = () => { const b = $('button[aria-pressed="true"]', el); if (b) { p.style.left = b.offsetLeft + 'px'; p.style.width = b.offsetWidth + 'px'; } }; mv(); el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach((x) => x.setAttribute('aria-pressed', x === b)); mv(); }); };
  RN.count = function (root) { $$('[data-n]', root).forEach((el) => { const to = +el.dataset.n, t0 = performance.now(), D = 700; const f = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / D)), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(f); }; if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('noanim')) el.textContent = to.toLocaleString('en-US'); else requestAnimationFrame(f); }); };
  RN.num = (s) => +String(s).replace(/[^\d.-]/g, '');
})();
/* 12/23 사용자 '마우스로 긁으면 합계 나오게, 엑셀처럼': 옛 판에 있던 끌어 고르기(ui/drag.js — 합계 · 복사 · 담기)를 새 판에도 */
(function () { if (window.__cglDragL) return; window.__cglDragL = 1; var s = document.createElement('script'); s.src = '../ui/drag.js?v=2612231700'; s.defer = true; document.head.appendChild(s); })();
