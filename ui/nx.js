/* 새 화면 틀의 UI · 움직임(12/22 사용자 '깃허브 스킬로 고급스럽게, 애니메이션과 UI까지 전부').
   기준 = dashboard-design references/motion.md: 움직임은 ① 가리킨 것을 보여 주거나 ② 값이 바뀐 것을 알리거나 ③ 어디로 갔는지 보여 줄 때만.
   120~150ms 강조 · 240~320ms 판 · 튕김 없음 · 움직임 줄이기 설정이면 즉시. ui/shell.js 가 새 틀(html.nx)일 때만 붙인다.
   들어 있는 것: 화면 찾기(Ctrl+K) · 가동표/캘린더 십자 강조 + 값 풍선 · 탭 밑줄 이어 움직이기 · 옆 메뉴 접기 · 복사 알림 · 머리 그림자 */
(function () {
  'use strict';
  if (window.__nxUI) return; window.__nxUI = 1;
  const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ── 알림(복사 등) ── */
  let tt = 0;
  const toast = (msg) => { let t = $('.nxu-toast'); if (!t) { t = el('div', 'nxu-toast'); t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 1400); };
  document.addEventListener('copy', () => { const s = String(window.getSelection ? window.getSelection() : ''); setTimeout(() => toast(s.trim() ? `복사 ${s.trim().split(/\n/).length > 1 ? s.trim().split(/\n/).length + '줄' : s.trim().slice(0, 24)}` : '복사'), 0); });

  /* ── 화면 찾기(Ctrl+K · /) ── */
  let pal = null, items = [], cur = 0;
  const collect = () => { const out = [], seen = new Set(); let grp = '';
    for (const n of $$('.shell-nav a[href], .shell-nav .nv-grp, .shell-nav .nv-m')) {
      if (!n.matches('a[href]') || n.matches('.nv-m')) { const t = n.textContent.replace(/^\s*\d+\s*/, '').trim(); if (t) grp = t.replace(/\s*\d+$/, ''); continue; }
      const name = n.textContent.replace(/^\s*\d+\s*/, '').trim(), href = n.getAttribute('href'); if (!name || !href || seen.has(href)) continue; seen.add(href); out.push({ name, grp, href }); }
    return out; };
  const draw = (q) => { const k = q.trim().toLowerCase().replace(/\s+/g, ''); const L = items.filter((i) => !k || (i.name + i.grp).toLowerCase().replace(/\s+/g, '').includes(k)); cur = Math.min(cur, Math.max(0, L.length - 1));
    $('.nxu-pl', pal).innerHTML = L.length ? L.map((i, n) => `<a href="${esc(i.href)}" class="${n === cur ? 'on' : ''}" data-n="${n}"><b>${esc(i.name)}</b><span>${esc(i.grp)}</span></a>`).join('') : '<p>해당 화면 없음</p>';
    const on = $('.nxu-pl a.on', pal); if (on) on.scrollIntoView({ block: 'nearest' }); return L; };
  const openPal = () => { if (pal) return; items = collect(); cur = 0;
    pal = el('div', 'nxu-pal', '<div class="nxu-pb" role="dialog" aria-label="화면 찾기"><input type="text" placeholder="화면 이름 — 예: 가동 일정, 진도율" aria-label="화면 이름"><div class="nxu-pl"></div><footer><kbd>↑</kbd><kbd>↓</kbd> 고르기 <kbd>Enter</kbd> 열기 <kbd>Esc</kbd> 닫기</footer></div>');
    document.body.appendChild(pal); const inp = $('input', pal); let L = draw('');
    inp.addEventListener('input', () => { cur = 0; L = draw(inp.value); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { cur = Math.min(L.length - 1, cur + 1); L = draw(inp.value); e.preventDefault(); } else if (e.key === 'ArrowUp') { cur = Math.max(0, cur - 1); L = draw(inp.value); e.preventDefault(); } else if (e.key === 'Enter' && L[cur]) { location.href = L[cur].href; } });
    pal.addEventListener('mousedown', (e) => { if (e.target === pal) closePal(); });
    requestAnimationFrame(() => { pal.classList.add('on'); inp.focus(); }); };
  const closePal = () => { if (!pal) return; const p = pal; pal = null; p.classList.remove('on'); setTimeout(() => p.remove(), RM ? 0 : 160); };
  document.addEventListener('keydown', (e) => { const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || (e.target && e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); pal ? closePal() : openPal(); }
    else if (e.key === '/' && !typing && !pal) { e.preventDefault(); openPal(); }
    else if (e.key === 'Escape' && pal) closePal();
    else if (e.key === '[' && !typing && !e.ctrlKey && !e.metaKey) toggleSide(); });

  /* ── 옆 메뉴 접기(넓은 가동표 · 캘린더를 한 화면에) ── */
  const toggleSide = (v) => { const on = v == null ? !document.documentElement.classList.contains('nxu-wide') : v; document.documentElement.classList.toggle('nxu-wide', on); try { localStorage.setItem('nxu-wide', on ? '1' : ''); } catch (e) { /* 무시 */ } const b = $('.nxu-sb'); if (b) { b.setAttribute('aria-pressed', on); b.title = on ? '옆 메뉴 펴기 ( [ )' : '옆 메뉴 접기 ( [ )'; } window.dispatchEvent(new Event('resize')); };
  try { if (localStorage.getItem('nxu-wide') === '1') document.documentElement.classList.add('nxu-wide'); } catch (e) { /* 무시 */ }

  /* ── 머리 줄: 화면 찾기 단추 · 옆 메뉴 접기 단추 · 탭 밑줄 이어 움직이기 ── */
  const head = () => { const row = $('.shell-head .h1row'); if (!row || $('.nxu-find', row)) return;
    const sb = el('button', 'nxu-sb noprint', '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M7.5 3.5v13" stroke="currentColor" stroke-width="1.4"/></svg>'); sb.type = 'button'; sb.setAttribute('aria-label', '옆 메뉴 접기'); sb.onclick = () => toggleSide(); row.insertBefore(sb, row.firstChild); toggleSide(document.documentElement.classList.contains('nxu-wide'));
    const f = el('button', 'nxu-find noprint', '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M13.2 13.2 17 17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><span>화면 찾기</span><kbd>Ctrl K</kbd>'); f.type = 'button'; f.onclick = openPal; row.appendChild(f);
    const tabs = $('.shell-head .ct-tabs'), act = tabs && $('a[aria-current="page"], a.on, a.active', tabs);
    if (tabs && act) { const ink = el('i', 'nxu-ink'); tabs.appendChild(ink); const put = (r, anim) => { const b = tabs.getBoundingClientRect(); ink.style.transition = anim && !RM ? '' : 'none'; ink.style.transform = `translate(${r.left - b.left}px, ${r.bottom - b.top - 2}px)`; ink.style.width = r.width + 'px'; };
      let from = null; try { from = JSON.parse(sessionStorage.getItem('nxu-tab') || 'null'); sessionStorage.removeItem('nxu-tab'); } catch (e) { /* 무시 */ }
      const to = () => act.getBoundingClientRect(); const b0 = tabs.getBoundingClientRect();
      if (from && from.g === tabs.children.length) { put({ left: b0.left + from.x, bottom: b0.top + from.y, width: from.w }, false); requestAnimationFrame(() => requestAnimationFrame(() => put(to(), true))); } else put(to(), false);
      tabs.classList.add('nxu-inked'); addEventListener('resize', () => put(to(), false));
      tabs.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a || a === act) return; const r = act.getBoundingClientRect(), b = tabs.getBoundingClientRect(); try { sessionStorage.setItem('nxu-tab', JSON.stringify({ x: r.left - b.left, y: r.bottom - b.top, w: r.width, g: tabs.children.length - 1 })); } catch (e2) { /* 무시 */ } put(a.getBoundingClientRect(), true); }); }
    const sh = $('.shell-head'); if (sh) { const onS = () => sh.classList.toggle('nxu-sc', scrollY > 8); addEventListener('scroll', onS, { passive: true }); onS(); } };

  /* ── 가동표 · 캘린더 십자 강조 + 값 풍선(가리킨 칸의 라인 · 날짜 · 값) ── */
  let band = null, tip = null, lastTd = null;
  const cross = (td) => { if (td === lastTd) return; lastTd = td; const t = td && td.closest('table'); const wrap = t && (t.closest('.gk-wrap, .scroll, .stk-box') || t.parentElement);
    if (!td || !t || !td.textContent.trim() && !td.className) { uncross(); return; }
    if (!band) { band = [el('i', 'nxu-bv'), el('i', 'nxu-bh')]; tip = el('div', 'nxu-tip'); document.body.append(band[0], band[1], tip); }
    const r = td.getBoundingClientRect(), tr = t.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); const top = Math.max(tr.top, wr.top), bot = Math.min(tr.bottom, wr.bottom), lf = Math.max(tr.left, wr.left), rt = Math.min(tr.right, wr.right);
    band[0].style.cssText = `left:${r.left}px;top:${top}px;width:${r.width}px;height:${bot - top}px`; band[1].style.cssText = `left:${lf}px;top:${r.top}px;width:${rt - lf}px;height:${r.height}px`; band[0].classList.add('on'); band[1].classList.add('on');
    const row = td.parentElement; let kind = '', line = ''; const k = row.querySelector('th.c1, th.lb, th:last-of-type'); if (k) kind = k.textContent.trim();
    for (let x = row; x && !line; x = x.previousElementSibling) { const c = x.querySelector('th.c0, th.ln'); if (c) line = c.textContent.trim(); }
    const th = t.tHead; let day = ''; if (th) { const cx = r.left + r.width / 2; for (const hr of th.rows) for (const c of hr.cells) { const b = c.getBoundingClientRect(); if (cx > b.left && cx < b.right && b.width < r.width * 2.5) day += (day ? ' ' : '') + c.textContent.trim(); } }
    const v = td.textContent.trim(); if (!v) { tip.classList.remove('on'); return; }
    tip.innerHTML = `<small>${esc([line, kind !== line ? kind : ''].filter(Boolean).join(' · '))}${day ? ' · ' + esc(day.replace(/\s+/g, ' ')) : ''}</small><b>${esc(v || '–')}</b>`; tip.classList.add('on');
    const w = tip.offsetWidth, h = tip.offsetHeight; let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8; if (y < 8) y = r.bottom + 8; x = Math.max(8, Math.min(innerWidth - w - 8, x)); tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  const uncross = () => { lastTd = null; if (band) { band[0].classList.remove('on'); band[1].classList.remove('on'); tip.classList.remove('on'); } };
  document.addEventListener('mouseover', (e) => { const td = e.target.closest && e.target.closest('table.gk tbody td, table.rt tbody td'); if (td) cross(td); else if (lastTd) uncross(); });
  addEventListener('scroll', uncross, { passive: true, capture: true });

  const boot = () => { head(); new MutationObserver(() => head()).observe($('#shell') || document.body, { childList: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
