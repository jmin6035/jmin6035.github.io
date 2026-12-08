/* 표 열 너비 · 줄 높이 직접 조절(12/6 사용자 '열이랑 행 크기 줄이고 늘리고를 내가 정할 순 없나 · 내가 수정하고 저장'):
   머리 칸 오른쪽 끝을 끌면 그 열 너비, 아무 칸 아래 끝을 끌면 그 표 줄 높이, 날짜 판 왼쪽 끝을 끌면 판 폭. 끝을 두 번 누르면 처음대로.
   저장 = 이 브라우저(pan-colw) + 판생 공유 저장소(dg.js 와 같은 cgl_decisions, {share:'pan', sk:'pan-colw'}) — 다른 담당자 화면에도 같은 크기.
   표 구분 = 화면 주소 + 첫 머리 줄 글자(같은 표는 다시 그려도 같은 열쇠). 숫자 · 계산은 건드리지 않음 */
(() => {
  const K = 'pan-colw', EDGE = 6;
  const SHA = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_decisions', SHKY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const rd = () => { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } };
  let W = rd(), tmr = 0, mine = false;
  const put = () => { try { localStorage.setItem(K, JSON.stringify(W)); } catch (e) { /* 저장 못 해도 화면은 그대로 */ }
    clearTimeout(tmr); tmr = setTimeout(async () => { try { const pw = localStorage.getItem('cgl-analysis-pw') || ''; if (!pw || !window.GP) return;
      const env = await GP.encryptJSON({ share: 'pan', sk: K, sv: W, at: new Date().toISOString() }, pw, 'pan-share');
      const r = await fetch(SHA, { method: 'POST', headers: { apikey: SHKY, Authorization: 'Bearer ' + SHKY, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ payload: JSON.stringify(env) }) }); window.__colwOk = r.ok; } catch (e) { window.__colwOk = false; } }, 2500); };
  const inT = (el) => el && el.closest && el.closest('#ct-main table, .dw table');
  const sig = (t) => { const r = t.querySelector('thead tr') || t.querySelector('tr'); const h = r ? [...r.cells].map((c) => c.textContent.trim().replace(/\s+/g, ' ')).join('|') : ''; return location.pathname.split('/').pop() + '#' + (t.closest('.dw') ? 'dw:' : '') + h.slice(0, 120); };
  /* 칸마다 시작 열 번호(colspan · rowspan 반영) */
  const grid = (t) => { const M = new Map(), occ = []; [...t.rows].forEach((row, ri) => { let c = 0; occ[ri] = occ[ri] || [];
    for (const cell of row.cells) { while (occ[ri][c]) c++; M.set(cell, c); for (let i = 0; i < cell.rowSpan; i++) { occ[ri + i] = occ[ri + i] || []; for (let j = 0; j < cell.colSpan; j++) occ[ri + i][c + j] = 1; } c += cell.colSpan; } }); return M; };
  const IMP = 'important';
  function apply(t) { const s = W[sig(t)]; if (t.dataset.cw) { t.querySelectorAll('[data-cwz]').forEach((c) => { ['width', 'min-width', 'max-width', 'white-space', 'height', 'padding-top', 'padding-bottom', 'line-height', 'font-size'].forEach((p) => c.style.removeProperty(p)); c.removeAttribute('data-cwz'); }); t.querySelectorAll('col[data-cw0]').forEach((c) => { c.style.width = c.dataset.cw0; c.removeAttribute('data-cw0'); }); delete t.dataset.cw; }
    if (!s) return;
    const G = grid(t); t.dataset.cw = '1';
    /* 12/8 검수 1520: <colgroup> 폭이 정해진 표(table-layout: fixed)는 칸 폭보다 col 폭이 이기므로 col 폭도 같이 바꿈 */
    const CL = []; t.querySelectorAll(':scope > colgroup > col').forEach((c) => { for (let i = 0; i < (c.span || 1); i++) CL.push(c); });
    if (s.c && CL.length) for (const k in s.c) { const c = CL[+k]; if (c && (c.span || 1) === 1) { if (c.dataset.cw0 == null) c.dataset.cw0 = c.style.width || ''; c.style.width = s.c[k] + 'px'; } }
    for (const [cell, c0] of G) { const c1 = c0 + cell.colSpan - 1, w = cell.colSpan === 1 && s.c && s.c[c1];
      if (w) { cell.style.setProperty('width', w + 'px', IMP); cell.style.setProperty('min-width', w + 'px', IMP); cell.style.setProperty('max-width', w + 'px', IMP); cell.style.setProperty('white-space', 'normal', IMP); cell.setAttribute('data-cwz', ''); }
      const sec = cell.parentElement.parentElement.tagName, rh = sec === 'TBODY' ? s.r : sec === 'THEAD' && s.h ? s.h / (t.tHead ? t.tHead.rows.length : 1) : 0;
      if (rh) { const fs = Math.min(13.5, Math.max(8, rh * 0.62));   /* 줄을 글자보다 낮게 줄이면 글자도 같이 작게 */
        cell.style.setProperty('height', rh + 'px', IMP); cell.style.setProperty('padding-top', '0px', IMP); cell.style.setProperty('padding-bottom', '0px', IMP); cell.style.setProperty('line-height', '1.15', IMP);
        if (rh < 26) cell.style.setProperty('font-size', fs + 'px', IMP); cell.setAttribute('data-cwz', ''); } } }
  const PAN = (el) => el && el.closest && (el.closest('.rgt.ovl') || el.closest('.dw'));
  const pk = (pn) => location.pathname.split('/').pop() + '#판:' + (pn.classList.contains('ovl') ? 'ovl' : pn.classList.contains('wide') ? 'wide' : 'dw');
  const panAp = () => document.querySelectorAll('.rgt.ovl, .dw').forEach((pn) => { if (pn.classList.contains('dw') && pn.closest('.rgt.ovl')) return; const w = (W[pk(pn)] || {}).w; if (w) pn.style.setProperty('width', w + 'px', IMP); else pn.style.removeProperty('width'); });
  const all = () => { document.querySelectorAll('#ct-main table, .dw table').forEach(apply); panAp(); };
  let busy = false; const mo = new MutationObserver(() => { if (busy) return; busy = true; requestAnimationFrame(() => { all(); busy = false; }); });
  const start = () => { mo.observe(document.body, { childList: true, subtree: true }); all(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  /* 공유 저장소 값은 dg.js 가 열 때 localStorage 로 받아 둠 — 받은 뒤 한 번 더 */
  [1500, 4000, 9000].forEach((ms) => setTimeout(() => { if (!mine) W = rd(); all(); }, ms));

  const where = (e) => { const pn = PAN(e.target); if (pn) { const P = pn.closest('.rgt.ovl') || pn, b0 = P.getBoundingClientRect(); if (e.clientX - b0.left <= EDGE + 2 && e.clientX - b0.left >= -2 && getComputedStyle(P).position === 'fixed') return { pn: P, k: 'p' }; }
    const cell = e.target.closest && e.target.closest('th, td'); if (!cell || !inT(cell)) return null; const b = cell.getBoundingClientRect();
    if (b.right - e.clientX <= EDGE && b.right - e.clientX >= -1) return { cell, k: 'c' }; if (b.bottom - e.clientY <= EDGE && b.bottom - e.clientY >= -2) return { cell, k: 'r' }; return null; };
  let drag = null, moved = false;
  document.addEventListener('pointermove', (e) => { if (drag) { const d = drag; moved = true; e.preventDefault();
      const s = W[d.key] = W[d.key] || {}; s._t = Date.now();
      if (d.k === 'p') { s.w = Math.max(320, Math.min(innerWidth - 40, Math.round(d.w0 - (e.clientX - d.x0)))); panAp(); return; }
      if (d.k === 'c') { s.c = s.c || {}; s.c[d.col] = Math.max(28, Math.round(d.w0 + e.clientX - d.x0)); } else if (d.hd) s.h = Math.max(14, Math.round(d.h0 + e.clientY - d.y0)); else s.r = Math.max(12, Math.round(d.h0 + e.clientY - d.y0));
      apply(d.t); return; }
    const h = where(e); document.documentElement.style.cursor = h ? (h.k === 'r' ? 'row-resize' : 'col-resize') : ''; }, { passive: false });
  let last = { at: 0, x: 0, y: 0 };
  document.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; const h = where(e); if (!h) return; e.preventDefault(); e.stopPropagation();
    const now = Date.now(), dbl = now - last.at < 450 && Math.abs(e.clientX - last.x) < 8 && Math.abs(e.clientY - last.y) < 8; last = { at: dbl ? 0 : now, x: e.clientX, y: e.clientY };
    if (dbl) { reset(h); return; }
    if (h.k === 'p') { drag = { k: 'p', key: pk(h.pn), w0: h.pn.getBoundingClientRect().width, x0: e.clientX }; moved = false; document.body.style.userSelect = 'none'; return; }
    const t = h.cell.closest('table'), G = grid(t), b = h.cell.getBoundingClientRect();
    const hd = !!h.cell.closest('thead');
    drag = { k: h.k, hd, t, key: sig(t), col: G.get(h.cell) + h.cell.colSpan - 1, w0: b.width, x0: e.clientX, h0: hd ? t.tHead.getBoundingClientRect().height : b.height, y0: e.clientY }; moved = false;
    if (h.k === 'c' && h.cell.colSpan > 1) { /* 묶음 머리 끝 = 묶음 마지막 열 */ const last = [...G].find(([c, i]) => c.colSpan === 1 && i === drag.col); if (last) drag.w0 = last[0].getBoundingClientRect().width; }
    document.body.style.userSelect = 'none'; }, true);
  const end = () => { if (!drag) return; drag = null; document.body.style.userSelect = ''; document.documentElement.style.cursor = ''; if (moved) { mine = true; put(); } };
  document.addEventListener('pointerup', end, true); document.addEventListener('pointercancel', end, true);
  /* 끈 뒤 손을 뗄 때 칸 누름(달력 날짜 열기 · 줄 접기)이 같이 되지 않게 */
  document.addEventListener('click', (e) => { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); } }, true);
  function reset(h) {
    if (h.k === 'p') { delete W[pk(h.pn)]; mine = true; panAp(); put(); return; }
    const t = h.cell.closest('table'), key = sig(t), s = W[key]; if (!s) return;
    if (h.k === 'c' && s.c) delete s.c[grid(t).get(h.cell) + h.cell.colSpan - 1]; else if (h.k === 'r') { if (h.cell.closest('thead')) delete s.h; else delete s.r; }
    if ((!s.c || !Object.keys(s.c).length) && !s.r && !s.h) delete W[key]; else s._t = Date.now(); mine = true; apply(t); put(); }
  document.addEventListener('dblclick', (e) => { if (where(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
})();
