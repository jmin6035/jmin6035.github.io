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
  function apply(t) { const s = W[sig(t)]; if (t.dataset.cw) { t.querySelectorAll('[data-cwz]').forEach((c) => { ['width', 'min-width', 'max-width', 'white-space', 'height', 'padding-top', 'padding-bottom'].forEach((p) => c.style.removeProperty(p)); c.removeAttribute('data-cwz'); }); delete t.dataset.cw; }
    if (!s) return;
    const G = grid(t); t.dataset.cw = '1';
    for (const [cell, c0] of G) { const c1 = c0 + cell.colSpan - 1, w = cell.colSpan === 1 && s.c && s.c[c1];
      if (w) { cell.style.setProperty('width', w + 'px', IMP); cell.style.setProperty('min-width', w + 'px', IMP); cell.style.setProperty('max-width', w + 'px', IMP); cell.style.setProperty('white-space', 'normal', IMP); cell.setAttribute('data-cwz', ''); }
      if (s.r && cell.parentElement.parentElement.tagName === 'TBODY') { cell.style.setProperty('height', s.r + 'px', IMP); cell.style.setProperty('padding-top', '1px', IMP); cell.style.setProperty('padding-bottom', '1px', IMP); cell.setAttribute('data-cwz', ''); } } }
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
    if (b.right - e.clientX <= EDGE && b.right - e.clientX >= -1) return { cell, k: 'c' }; if (b.bottom - e.clientY <= EDGE - 2 && b.bottom - e.clientY >= -1 && cell.closest('tbody')) return { cell, k: 'r' }; return null; };
  let drag = null, moved = false;
  document.addEventListener('pointermove', (e) => { if (drag) { const d = drag; moved = true; e.preventDefault();
      const s = W[d.key] = W[d.key] || {}; s._t = Date.now();
      if (d.k === 'p') { s.w = Math.max(320, Math.min(innerWidth - 40, Math.round(d.w0 - (e.clientX - d.x0)))); panAp(); return; }
      if (d.k === 'c') { s.c = s.c || {}; s.c[d.col] = Math.max(28, Math.round(d.w0 + e.clientX - d.x0)); } else s.r = Math.max(16, Math.round(d.h0 + e.clientY - d.y0));
      apply(d.t); return; }
    const h = where(e); document.documentElement.style.cursor = h ? (h.k === 'r' ? 'row-resize' : 'col-resize') : ''; }, { passive: false });
  document.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; const h = where(e); if (!h) return; e.preventDefault(); e.stopPropagation();
    if (h.k === 'p') { drag = { k: 'p', key: pk(h.pn), w0: h.pn.getBoundingClientRect().width, x0: e.clientX }; moved = false; document.body.style.userSelect = 'none'; return; }
    const t = h.cell.closest('table'), G = grid(t), b = h.cell.getBoundingClientRect();
    drag = { k: h.k, t, key: sig(t), col: G.get(h.cell) + h.cell.colSpan - 1, w0: b.width, x0: e.clientX, h0: b.height, y0: e.clientY }; moved = false;
    if (h.k === 'c' && h.cell.colSpan > 1) { /* 묶음 머리 끝 = 묶음 마지막 열 */ const last = [...G].find(([c, i]) => c.colSpan === 1 && i === drag.col); if (last) drag.w0 = last[0].getBoundingClientRect().width; }
    document.body.style.userSelect = 'none'; }, true);
  const end = () => { if (!drag) return; drag = null; document.body.style.userSelect = ''; document.documentElement.style.cursor = ''; if (moved) { mine = true; put(); } };
  document.addEventListener('pointerup', end, true); document.addEventListener('pointercancel', end, true);
  /* 끈 뒤 손을 뗄 때 칸 누름(달력 날짜 열기 · 줄 접기)이 같이 되지 않게 */
  document.addEventListener('click', (e) => { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('dblclick', (e) => { const h = where(e); if (!h) return; e.preventDefault(); e.stopPropagation();
    if (h.k === 'p') { delete W[pk(h.pn)]; mine = true; panAp(); put(); return; }
    const t = h.cell.closest('table'), key = sig(t), s = W[key]; if (!s) return;
    if (h.k === 'c' && s.c) delete s.c[grid(t).get(h.cell) + h.cell.colSpan - 1]; else if (h.k === 'r') delete s.r;
    if ((!s.c || !Object.keys(s.c).length) && !s.r) delete W[key]; else s._t = Date.now(); mine = true; apply(t); put(); }, true);
})();
