/* 끌어다 놓기 공통(12/12 사용자 — 가동포털 · 판생 둘 다). 화면마다 따로 만들지 않고 이 한 파일이 모든 화면에 같은 동작을 붙인다(ui/shell.js · ui/ct.js 가 불러옴).
   ① 드래그 선택: 표 칸을 끌어 네모로 고르면 아래 띠에 칸 수 · 합계 · 평균 · 최소 · 최대, [복사](엑셀에 붙는 꼴) · [담기]
   ② 담기(장바구니 · 폴더로 드롭 · 묶기): 고른 칸을 끌어 오른쪽 아래 '담은 것'의 묶음 위에 놓으면 그 줄이 담김. 묶음을 다른 묶음 위에 놓으면 하나로. 묶음마다 복사 · CSV
   ③ 드롭존: 파일 올리기 칸이 있는 화면은 파일을 끌어 그 칸 위에 놓으면 올라감(칸이 하나면 화면 어디든)
   ④ 리사이즈 핸들: 안에서 스크롤되는 상자에 마우스를 올리면 아래 끝에 손잡이가 뜸 — 끌어 높이를 바꿈(두 번 누르면 처음대로, 이 브라우저에 기억)
   누르기(클릭)는 그대로다 — 8px 넘게 끌었을 때만 끌기로 본다. 입력 칸 · 단추 · 이미 끌기를 쓰는 것(draggable) · 엑셀식 편집 표(.psg)는 건드리지 않는다. */
(() => {
  'use strict';
  if (window.__cglDrag) return; window.__cglDrag = true;
  const $c = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nf = (v) => (Math.round(v * 10) / 10).toLocaleString('ko-KR');
  const css = `
  .cgl-sel{box-shadow:inset 0 0 0 9999px rgba(37,125,224,.2)!important}
  body.cgl-dragging,body.cgl-dragging *{user-select:none!important;-webkit-user-select:none!important;cursor:crosshair!important}
  body.cgl-carry,body.cgl-carry *{user-select:none!important;-webkit-user-select:none!important;cursor:grabbing!important}
  .cgl-mq{position:fixed;z-index:590;border:1.5px solid #257de0;background:rgba(37,125,224,.1);pointer-events:none;border-radius:2px}
  .cgl-bar,.cgl-tray,.cgl-pill,.cgl-toast,.cgl-ghost,.cgl-dzmsg{font:14px/1.45 "Pretendard Variable",Pretendard,"Noto Sans KR","Malgun Gothic",system-ui,sans-serif;letter-spacing:0}
  .cgl-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:580;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;max-width:calc(100vw - 24px);padding:8px 12px;border-radius:10px;background:#1c2530;color:#f4f6f8;box-shadow:0 8px 24px rgba(12,20,30,.28)}
  .cgl-bar b{font-weight:800;font-variant-numeric:tabular-nums}.cgl-bar span{white-space:nowrap}
  .cgl-bar button,.cgl-tray button{font:inherit;font-weight:700;border:0;border-radius:7px;padding:4px 10px;cursor:pointer;background:#f4f6f8;color:#1c2530}
  .cgl-bar button.q,.cgl-tray button.q{background:transparent;color:inherit;box-shadow:inset 0 0 0 1px currentColor;opacity:.85}
  .cgl-bar button:focus-visible,.cgl-tray button:focus-visible,.cgl-pill:focus-visible{outline:3px solid #f2a600;outline-offset:2px}
  .cgl-pill{position:fixed;right:16px;bottom:16px;z-index:570;border:0;border-radius:999px;padding:8px 14px;font-weight:800;cursor:pointer;background:#1c2530;color:#f4f6f8;box-shadow:0 6px 18px rgba(12,20,30,.3)}
  .cgl-pill.hot,.cgl-tray .bd.hot,.cgl-tray .new.hot{outline:3px solid #f2a600;outline-offset:2px}
  .cgl-tray{position:fixed;right:16px;bottom:60px;z-index:575;width:min(560px,calc(100vw - 32px));max-height:min(62vh,640px);overflow:auto;padding:12px;border-radius:12px;background:#fdfdfc;color:#1c2530;box-shadow:0 12px 36px rgba(12,20,30,.32);border:1px solid #d5dae1}
  .cgl-tray h3{margin:0 0 8px;font-size:16px;font-weight:800;display:flex;gap:8px;align-items:center;color:#1c2530}.cgl-tray h3 span{font-weight:400;font-size:14px;color:#56616f}.cgl-tray h3 button{margin-left:auto}
  .cgl-tray .bd{border:1px solid #d5dae1;border-radius:9px;margin-bottom:8px;background:#fff}
  .cgl-tray .bh{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 8px;background:#eef1f5;border-radius:9px 9px 0 0;cursor:grab}.cgl-tray .bh b{font-weight:800}.cgl-tray .bh span{color:#56616f}.cgl-tray .bh .sp{margin-left:auto;display:flex;gap:4px}
  .cgl-tray .bh button{background:#1c2530;color:#f4f6f8}.cgl-tray .bh button.q{background:transparent;color:#1c2530}
  .cgl-tray .rw{display:flex;gap:8px;align-items:center;padding:4px 8px;border-top:1px solid #eef1f5}.cgl-tray .rw span{flex:1;min-width:0;word-break:break-all}.cgl-tray .rw button{background:transparent;color:#c0392b;padding:2px 6px}
  .cgl-tray .new{border:2px dashed #9aa4b0;border-radius:9px;padding:10px;text-align:center;color:#56616f;font-weight:700}
  .cgl-tray .mt{padding:8px;color:#56616f;text-align:center}
  .cgl-ghost{position:fixed;z-index:600;pointer-events:none;padding:4px 10px;border-radius:7px;background:#257de0;color:#fff;font-weight:800;box-shadow:0 6px 16px rgba(12,20,30,.3)}
  .cgl-toast{pointer-events:none;position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:610;padding:8px 14px;border-radius:9px;background:#1c2530;color:#f4f6f8;font-weight:700;box-shadow:0 8px 24px rgba(12,20,30,.28)}
  .cgl-dz{outline:3px dashed #257de0!important;outline-offset:3px;background-color:rgba(37,125,224,.08)!important}.cgl-dz.hot{outline-style:solid!important;background-color:rgba(37,125,224,.2)!important}
  .cgl-dzmsg{position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:610;padding:8px 16px;border-radius:10px;background:#257de0;color:#fff;font-weight:800;box-shadow:0 8px 24px rgba(12,20,30,.28);pointer-events:none}
  .cgl-dzall{position:fixed;inset:10px;z-index:605;border:3px dashed #257de0;border-radius:14px;background:rgba(37,125,224,.1);pointer-events:none}
  .cgl-rz{position:fixed;z-index:560;width:64px;height:14px;border-radius:7px;cursor:ns-resize;touch-action:none;background:#1c2530 linear-gradient(#f4f6f8,#f4f6f8) center/28px 2px no-repeat;box-shadow:0 2px 8px rgba(12,20,30,.3);opacity:.82}
  .cgl-rz[hidden]{display:none}.cgl-rz:hover,.cgl-rz.on{opacity:1;background-color:#257de0}
  body.cgl-rzing,body.cgl-rzing *{user-select:none!important;-webkit-user-select:none!important;cursor:ns-resize!important}`;
  document.head.appendChild($c('style', '', css));
  let toastT; const toast = (m) => { let t = document.querySelector('.cgl-toast'); if (!t) { t = $c('div', 'cgl-toast'); t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = m; clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2200); };
  const copy = async (txt, n) => { try { await navigator.clipboard.writeText(txt); } catch (e) { const a = $c('textarea'); a.value = txt; a.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (x) { /* 무시 */ } a.remove(); } toast(`${n}줄 복사함 — 엑셀에 붙여넣기`); };
  const cellTxt = (c) => (c.innerText || '').replace(/\s*\n\s*/g, ' ').trim();
  const isPct = (c) => /%$/.test((c.innerText || '').trim().split('\n')[0].trim());
  const num = (c) => { const t = (c.innerText || '').trim().split('\n')[0].trim().replace(/−/g, '-'); const m = /^[-+]?[\d,]*\.?\d+\s*(t|톤|%|건|일|h|시간|천톤|kg|줄|코일|개|장|회)?$/.exec(t); if (!m) return null; const v = parseFloat(t.replace(/,/g, '')); return isFinite(v) ? v : null; };

  /* ── ① 드래그 선택 ───────────────────────────────────────────── */
  let SEL = [], down = null, mq = null, bar = null, eatClick = false;
  const NO = 'a[href],button,label,summary,input,textarea,select,option,[contenteditable=""],[contenteditable="true"],[draggable="true"],table.psg,.cgl-bar,.cgl-tray,.cgl-pill,.cgl-rz,[data-nodragsel]';
  const clearSel = () => { for (const c of SEL) c.classList.remove('cgl-sel'); SEL = []; if (bar) { bar.remove(); bar = null; } };
  const rowsOf = (cells) => { const m = new Map(); for (const c of cells) { const tr = c.parentElement; if (!m.has(tr)) m.set(tr, []); m.get(tr).push(c); } return [...m.entries()].sort((a, b) => (a[0].compareDocumentPosition(b[0]) & 4 ? -1 : 1)); };
  const tsvOfSel = () => rowsOf(SEL).map(([, cs]) => cs.sort((a, b) => a.cellIndex - b.cellIndex).map(cellTxt).join('\t')).join('\n');
  /* 12/23 사용자 '마우스로 긁으면 합계 나오게, 엑셀처럼'(주문량 · 요청량을 같이 긁음): 숫자 열이 둘 이상이면 열 이름마다 합계를 따로 보임(다른 열끼리 더한 값은 뜻이 없어 안 보임) */
  const colName = (c) => { const h = c.closest('table').tHead; if (!h) return ''; const r = c.getBoundingClientRect(), x = r.left + r.width / 2; let n = ''; for (const tr of h.rows) for (const th of tr.cells) { const q = th.getBoundingClientRect(); if (q.left <= x && q.right >= x) { const t = (th.innerText || '').trim().split('\n')[0].trim(); if (t) n = t; } } return n; };
  const colSums = () => { const m = new Map(); for (const c of SEL) { if (c.tagName !== 'TD' || c.colSpan > 1) continue; const v = num(c); if (v == null || isPct(c)) continue; const k = Math.round(c.getBoundingClientRect().left); if (!m.has(k)) m.set(k, { n: colName(c), s: 0 }); m.get(k).s += v; } return [...m.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]); };
  function showBar() {
    if (bar) bar.remove(); if (!SEL.length) return;
    /* 비율(%) 칸은 톤 · 건수와 더하지 않는다 — 섞여 있으면 % 칸을 빼고, 전부 % 면 합계 없이 평균 · 최소 · 최대만 */
    const all = SEL.map((c) => ({ v: num(c), pct: isPct(c) })).filter((x) => x.v != null), abs = all.filter((x) => !x.pct), onlyPct = !abs.length && all.length > 0, ns = (onlyPct ? all : abs).map((x) => x.v), nPct = onlyPct ? 0 : all.length - abs.length, s = ns.reduce((a, b) => a + b, 0), nr = rowsOf(SEL).length, u = onlyPct ? '%' : '';
    if (SEL.length < 2 && !ns.length) return;   // 12/15 사용자 '이건 뭐냐 무슨 기능인데' — 숫자 없는 칸 하나만 끌렸을 때 띠를 띄우지 않음(실수로 끈 것)
    const cs = colSums(), many = cs.length > 1 && cs.length <= 6 && cs.every((c) => c.n);
    bar = $c('div', 'cgl-bar', many ? `<span>${rowsOf(SEL.filter((c) => c.tagName === 'TD' && c.colSpan === 1)).length}줄</span>${cs.map((c) => `<span>${esc(c.n)} <b>${nf(c.s)}</b></span>`).join('')}<button type="button" data-a="copy">복사</button><button type="button" data-a="put">담기</button><button type="button" class="q" data-a="x" aria-label="선택 풀기">닫기</button>` : `<span>칸 <b>${SEL.length}</b></span>${ns.length ? `${onlyPct ? '' : `<span>합계 <b>${nf(s)}</b></span>`}<span>평균 <b>${nf(s / ns.length)}${u}</b></span><span>최소 <b>${nf(Math.min(...ns))}${u}</b></span><span>최대 <b>${nf(Math.max(...ns))}${u}</b></span>${nPct ? `<span>% 칸 ${nPct}개는 뺌</span>` : ''}` : '<span>숫자 칸 없음</span>'}<button type="button" data-a="copy">복사</button><button type="button" data-a="put">담기</button><button type="button" class="q" data-a="x" aria-label="선택 풀기">닫기</button>`);
    bar.setAttribute('role', 'status'); document.body.appendChild(bar);
    bar.querySelector('[data-a="copy"]').onclick = () => copy(tsvOfSel(), nr);
    bar.querySelector('[data-a="put"]').onclick = () => { putRows(pickRows(), null); clearSel(); };
    bar.querySelector('[data-a="x"]').onclick = clearSel;
  }
  function hit(table, x0, y0, x1, y1) {
    const L = Math.min(x0, x1), R = Math.max(x0, x1), T = Math.min(y0, y1), B = Math.max(y0, y1), out = [];
    for (const tr of table.rows) { const rr = tr.getBoundingClientRect(); if (rr.bottom < T || rr.top > B || !rr.height) continue;
      for (const c of tr.cells) { const r = c.getBoundingClientRect(); if (r.right > L && r.left < R && r.bottom > T && r.top < B && r.width) out.push(c); } }
    return out;
  }
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (!(t instanceof Element)) return;
    if (t.closest('.cgl-bar,.cgl-tray,.cgl-pill')) return;
    const cell = t.closest('td,th'), table = cell && cell.closest('table');
    if (cell && cell.classList.contains('cgl-sel') && SEL.length) { down = { x: e.clientX, y: e.clientY, carry: true }; return; }   /* 고른 칸을 다시 끌면 = 담으러 가져가기 */
    if (SEL.length) clearSel();
    if (!cell || !table || t.closest(NO) || /resize/.test(getComputedStyle(t).cursor)) return;
    const r0 = table.getBoundingClientRect(); down = { x: e.clientX, y: e.clientY, table, on: false, ox: e.clientX - r0.left, oy: e.clientY - r0.top, l0: r0.left, t0: r0.top };
  });
  /* 끄는 중에 표가 움직이면(가장자리 자동 스크롤 · 휠) 시작 칸은 그대로 두고 이어서 고름 */
  const org = (d) => { const r = d.table.getBoundingClientRect(); return [r.left + d.ox, r.top + d.oy]; };
  const boxOf = (t) => { for (let e = t.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; return document.scrollingElement; };
  function selTo(d) {
    if (!d.table.isConnected) return; const [ox, oy] = org(d);
    mq.style.cssText = `left:${Math.min(ox, d.cx)}px;top:${Math.min(oy, d.cy)}px;width:${Math.abs(d.cx - ox)}px;height:${Math.abs(d.cy - oy)}px`;
    const h = hit(d.table, ox, oy, d.cx, d.cy), S = new Set(h); for (const c of SEL) if (!S.has(c)) c.classList.remove('cgl-sel'); for (const c of h) c.classList.add('cgl-sel'); SEL = h;
  }
  function follow() { const d = down; if (!d || !d.on || d.carry) return;
    const b = d.box, page = b === document.scrollingElement, r = page ? { top: 0, bottom: innerHeight } : b.getBoundingClientRect(), T = Math.max(0, r.top), B = Math.min(innerHeight, r.bottom), up = T + 36 - d.cy, dn = d.cy - (B - 36);
    const v = dn > 0 ? Math.min(22, 4 + dn / 2) : up > 0 && d.cy < d.y ? -Math.min(22, 4 + up / 2) : 0; if (v) { const s0 = b.scrollTop; b.scrollTop += v; if (b.scrollTop === s0 && !page) document.scrollingElement.scrollTop += v; selTo(d); }
    requestAnimationFrame(follow); }
  document.addEventListener('scroll', () => { if (down && down.on && !down.carry) selTo(down); }, { passive: true, capture: true });
  document.addEventListener('mousemove', (e) => {
    if (!down) return;
    if (down.carry) { if (!down.on && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return; if (!down.on) { down.on = true; carryStart(); } carryMove(e); e.preventDefault(); return; }
    if (!down.on) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return; down.on = true; document.body.classList.add('cgl-dragging'); mq = $c('div', 'cgl-mq'); document.body.appendChild(mq); down.box = boxOf(down.table); down.cx = e.clientX; down.cy = e.clientY; requestAnimationFrame(follow); }
    e.preventDefault(); const g = window.getSelection && window.getSelection(); if (g && g.removeAllRanges) g.removeAllRanges();
    down.cx = e.clientX; down.cy = e.clientY; if (down.raf) return;
    down.raf = requestAnimationFrame(() => { if (!down) return; down.raf = 0; selTo(down); });
  }, { passive: false });
  document.addEventListener('mouseup', (e) => {
    if (!down) return; const d = down; down = null;
    if (d.carry) { if (d.on) { carryEnd(e); eatClick = true; setTimeout(() => { eatClick = false; }, 0); } return; }
    if (!d.on) return;
    if (d.raf) cancelAnimationFrame(d.raf); document.body.classList.remove('cgl-dragging'); if (mq) { mq.remove(); mq = null; }
    if (d.table.isConnected) { const [ox, oy] = org(d), still = Math.abs(ox - d.x) < 2 && Math.abs(oy - d.y) < 2; let h = hit(d.table, ox, oy, e.clientX, e.clientY);
      if (still && h.length <= 3000) { const L = Math.max(0, Math.min(d.x, e.clientX)), R = Math.min(innerWidth, Math.max(d.x, e.clientX)), T = Math.max(0, Math.min(d.y, e.clientY)), B = Math.min(innerHeight, Math.max(d.y, e.clientY));
        h = h.filter((c) => { const r = c.getBoundingClientRect(), x = (Math.max(r.left, L) + Math.min(r.right, R)) / 2, y = (Math.max(r.top, T) + Math.min(r.bottom, B)) / 2, el = document.elementFromPoint(x, y); return !el || c.contains(el) || el.classList.contains('cgl-mq'); }); }      /* 고정 칸 밑에 깔려 안 보이는 칸 · 스크롤 상자 밖으로 잘린 칸은 뺌 */ for (const c of SEL) c.classList.remove('cgl-sel'); for (const c of h) c.classList.add('cgl-sel'); SEL = h; }
    showBar(); eatClick = true; setTimeout(() => { eatClick = false; }, 0);
  });
  document.addEventListener('click', (e) => { if (eatClick) { e.stopPropagation(); e.preventDefault(); eatClick = false; } }, true);   /* 끌고 난 뒤 손을 떼며 생기는 누르기는 버림(칸의 원래 누르기가 같이 나가지 않게) */
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && SEL.length) clearSel(); });
  /* 12/22 사용자 '숫자 · 계약번호 등 모든 걸 드래그해서 복사하게': 칸을 끌어 고른 뒤 Ctrl+C(⌘C) = 바로 복사(엑셀에 붙는 꼴). 글자를 따로 긁어 고른 것이 있으면 그쪽이 먼저 */
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C') && SEL.length) { const g = window.getSelection && String(window.getSelection()); if (g) return; e.preventDefault(); copy(tsvOfSel(), rowsOf(SEL).length); } });
  setInterval(() => { if (SEL.length && !SEL.some((c) => c.isConnected)) clearSel(); }, 1500);   /* 화면이 다시 그려져 고른 칸이 사라지면 띠도 지움 */

  /* ── ② 담기 ─────────────────────────────────────────────────── */
  const TK = 'cgl-tray'; let TRAY = { b: [] }; try { TRAY = JSON.parse(sessionStorage.getItem(TK) || '{"b":[]}'); } catch (e) { /* 무시 */ }
  const saveTray = () => { try { sessionStorage.setItem(TK, JSON.stringify(TRAY)); } catch (e) { /* 무시 */ } drawPill(); };
  const nRows = () => TRAY.b.reduce((a, x) => a + x.r.length, 0);
  let pill = null, panel = null, ghost = null;
  const pickRows = () => rowsOf(SEL).map(([tr]) => { const tb = tr.closest('table'), hr = tb && tb.tHead && tb.tHead.rows.length ? [...tb.tHead.rows[tb.tHead.rows.length - 1].cells].map(cellTxt) : []; return { p: document.title, h: hr, c: [...tr.cells].map(cellTxt) }; }).filter((r) => r.c.some(Boolean));
  function putRows(rows, bi) {
    if (!rows.length) return; if (bi == null || !TRAY.b[bi]) { TRAY.b.push({ n: `묶음 ${TRAY.b.length + 1}`, r: [] }); bi = TRAY.b.length - 1; }
    const B = TRAY.b[bi], have = new Set(B.r.map((r) => r.c.join('\t'))); let add = 0; for (const r of rows) if (!have.has(r.c.join('\t'))) { B.r.push(r); add++; }
    saveTray(); if (panel) drawPanel(); toast(add ? `${B.n}에 ${add}줄 담음` : '이미 담긴 줄');
  }
  /* 알약 자리: 오른쪽 아래. 화면이 이미 그 자리에 떠 있는 단추를 두었으면(가동포털 메모 단추 등) 그 위로 비켜 앉는다 */
  const fixedAnc = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') return e; return null; };
  function seatPill() { if (!pill) return; pill.style.bottom = '';
    for (let n = 0; n < 4; n++) { const r = pill.getBoundingClientRect(); let f = null;
      for (const [x, y] of [[r.left + 4, r.top + 4], [r.right - 4, r.bottom - 4], [r.left + r.width / 2, r.top + r.height / 2], [r.right - 4, r.top + 4], [r.left + 4, r.bottom - 4]]) { for (const el of document.elementsFromPoint(x, y)) { if (el === pill || el.closest('.cgl-tray,.cgl-bar,.cgl-pill,.cgl-toast')) continue; const fa = fixedAnc(el); if (fa && fa.offsetHeight <= 160 && fa.offsetWidth <= 420) { f = fa; break; } } if (f) break; }
      if (!f) break; pill.style.bottom = `${Math.round(innerHeight - f.getBoundingClientRect().top + 8)}px`; }
    if (panel) panel.style.bottom = `${Math.round(innerHeight - pill.getBoundingClientRect().top + 8)}px`; }
  window.addEventListener('resize', () => seatPill()); setTimeout(seatPill, 1500);
  function drawPill() { const n = nRows(); if (!n && !TRAY.b.length) { if (pill) { pill.remove(); pill = null; } return; } if (!pill) { pill = $c('button', 'cgl-pill'); pill.type = 'button'; pill.onclick = () => { if (panel) closePanel(); else drawPanel(); }; document.body.appendChild(pill); } pill.textContent = `담은 것 ${n}줄`; seatPill(); }
  const closePanel = () => { if (panel) { panel.remove(); panel = null; } };
  const tsvOfB = (B) => { const h = B.r[0] && B.r.every((r) => r.h.join('\t') === B.r[0].h.join('\t')) && B.r[0].h.length ? [B.r[0].h.join('\t')] : []; return h.concat(B.r.map((r) => r.c.join('\t'))).join('\n'); };
  function drawPanel(dropMode) {
    if (!panel) { panel = $c('div', 'cgl-tray'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '담은 것'); document.body.appendChild(panel); }
    panel.innerHTML = `<h3>담은 것<span>${TRAY.b.length}묶음 · ${nRows()}줄</span><button type="button" class="q" data-a="close">닫기</button></h3>${TRAY.b.map((B, i) => `<div class="bd" data-cgl-b="${i}"><div class="bh" draggable="true" data-bi="${i}"><b>${esc(B.n)}</b><span>${B.r.length}줄</span><span class="sp"><button type="button" data-a="copy" data-i="${i}">복사</button><button type="button" data-a="csv" data-i="${i}">CSV</button><button type="button" class="q" data-a="name" data-i="${i}">이름</button><button type="button" class="q" data-a="del" data-i="${i}">비우기</button></span></div>${dropMode ? '' : B.r.slice(0, 40).map((r, j) => `<div class="rw"><span>${esc(r.c.filter(Boolean).slice(0, 7).join(' · '))}</span><button type="button" data-a="rm" data-i="${i}" data-j="${j}" aria-label="이 줄 빼기">빼기</button></div>`).join('') + (B.r.length > 40 ? `<div class="mt">${B.r.length - 40}줄 더 있음(복사 · CSV 에는 전부)</div>` : '')}</div>`).join('')}<div class="new" data-cgl-b="new">${dropMode ? '여기에 놓으면 새 묶음' : TRAY.b.length ? '묶음을 다른 묶음 위에 끌어 놓으면 하나로 묶임' : '표에서 칸을 끌어 고른 뒤 담기'}</div>`;
    seatPill();
    panel.onclick = (e) => { const b = e.target.closest('button[data-a]'); if (!b) return; const a = b.dataset.a, i = +b.dataset.i, B = TRAY.b[i];
      if (a === 'close') return closePanel(); if (a === 'copy') return copy(tsvOfB(B), B.r.length);
      if (a === 'csv') { const rows = tsvOfB(B).split('\n').map((l) => l.split('\t').map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\r\n'), u = URL.createObjectURL(new Blob(['﻿' + rows], { type: 'text/csv;charset=utf-8' })), l = $c('a'); l.href = u; l.download = `${B.n}.csv`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); return; }
      if (a === 'name') { const v = prompt('묶음 이름', B.n); if (v && v.trim()) { B.n = v.trim().slice(0, 30); saveTray(); drawPanel(); } return; }
      if (a === 'del') { TRAY.b.splice(i, 1); saveTray(); if (TRAY.b.length) drawPanel(); else closePanel(); return; }
      if (a === 'rm') { B.r.splice(+b.dataset.j, 1); saveTray(); drawPanel(); } };
    /* 묶기: 묶음 머리를 끌어 다른 묶음 위에 */
    panel.querySelectorAll('.bh[draggable]').forEach((h) => { h.ondragstart = (e) => { e.dataTransfer.setData('text/cgl-b', h.dataset.bi); e.dataTransfer.effectAllowed = 'move'; }; });
    panel.querySelectorAll('.bd').forEach((d) => { d.ondragover = (e) => { if ([...e.dataTransfer.types].includes('text/cgl-b')) { e.preventDefault(); d.classList.add('hot'); } }; d.ondragleave = () => d.classList.remove('hot');
      d.ondrop = (e) => { const from = +e.dataTransfer.getData('text/cgl-b'), to = +d.dataset.cglB; d.classList.remove('hot'); if (isNaN(from) || from === to || !TRAY.b[from] || !TRAY.b[to]) return; e.preventDefault(); const have = new Set(TRAY.b[to].r.map((r) => r.c.join('\t'))); for (const r of TRAY.b[from].r) if (!have.has(r.c.join('\t'))) TRAY.b[to].r.push(r); const nm = TRAY.b[from].n, tn = TRAY.b[to].n; TRAY.b.splice(from, 1); saveTray(); drawPanel(); toast(`${nm} → ${tn} 하나로 묶음`); }; });
  }
  /* 고른 칸을 끌어 담기(장바구니 · 폴더로 드롭) */
  let carryRows = [];
  function carryStart() { carryRows = pickRows(); document.body.classList.add('cgl-carry'); ghost = $c('div', 'cgl-ghost'); ghost.textContent = `${carryRows.length}줄`; document.body.appendChild(ghost); drawPill(); if (!pill) { pill = $c('button', 'cgl-pill'); pill.type = 'button'; pill.onclick = () => { if (panel) closePanel(); else drawPanel(); }; pill.textContent = '담은 것 0줄'; document.body.appendChild(pill); seatPill(); } drawPanel(true); }
  const dropAt = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest ? el.closest('[data-cgl-b],.cgl-pill') : null; };
  function carryMove(e) { ghost.style.left = `${e.clientX + 12}px`; ghost.style.top = `${e.clientY + 12}px`; document.querySelectorAll('.cgl-tray .hot,.cgl-pill.hot').forEach((x) => x.classList.remove('hot')); const d = dropAt(e); if (d) d.classList.add('hot'); }
  function carryEnd(e) { const d = dropAt(e); document.body.classList.remove('cgl-carry'); if (ghost) { ghost.remove(); ghost = null; }
    if (d) { const k = d.dataset ? d.dataset.cglB : null; putRows(carryRows, k == null || k === 'new' ? null : +k); clearSel(); } else if (!nRows() && !TRAY.b.length) { closePanel(); if (pill) { pill.remove(); pill = null; } }
    if (panel) drawPanel(); carryRows = []; }
  drawPill();

  /* ── ③ 드롭존 ───────────────────────────────────────────────── */
  let dz = null;
  const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  const fileInputs = () => [...document.querySelectorAll('input[type="file"]')].filter((i) => !i.disabled && i.isConnected).map((i) => ({ i, z: i.offsetWidth ? (i.closest('label') || i) : (i.closest('label') || i.parentElement) })).filter((x) => { if (!x.z || x.z === document.body || !x.z.offsetWidth || !x.z.offsetHeight) return false; const r = x.z.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; });      /* 지금 안 보이는 탭 · 접힌 판 · 화면 옆으로 밀어 둔 서랍의 올리기 칸은 뺌 */
  const dzEnd = () => { if (!dz) return; for (const x of dz.list) x.z.classList.remove('cgl-dz', 'hot'); if (dz.msg) dz.msg.remove(); if (dz.all) dz.all.remove(); dz = null; };
  const inZ = (x, e) => { const r = x.z.getBoundingClientRect(); return e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6; };      /* 자리로 판정(올리기 칸을 투명하게 덮어 둔 화면도 있어 '무엇 위인가'로는 못 가림) */
  const zoneAt = (e) => { if (!dz) return null; if (dz.list.length === 1) return dz.list[0]; return dz.list.find((x) => inZ(x, e)) || null; };
  window.addEventListener('dragenter', (e) => { if (!hasFiles(e) || dz) return; const list = fileInputs(); if (!list.length) return;
    dz = { list, msg: $c('div', 'cgl-dzmsg') }; dz.msg.textContent = list.length === 1 ? '여기에 놓으면 올리기' : '올릴 칸 위에 놓기'; document.body.appendChild(dz.msg); if (list.length === 1) { dz.all = $c('div', 'cgl-dzall'); document.body.appendChild(dz.all); } for (const x of list) x.z.classList.add('cgl-dz'); });
  window.addEventListener('dragover', (e) => { if (!dz) return; e.preventDefault(); const z = zoneAt(e); for (const x of dz.list) x.z.classList.toggle('hot', x === z); e.dataTransfer.dropEffect = z ? 'copy' : 'none'; });
  window.addEventListener('dragleave', (e) => { if (dz && (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth || e.clientY >= innerHeight)) dzEnd(); });
  const accOf = (i) => (i.getAttribute('accept') || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const okFor = (i, f) => { const acc = accOf(i); return !acc.length || acc.some((a) => (a[0] === '.' ? f.name.toLowerCase().endsWith(a) : a.endsWith('/*') ? f.type.startsWith(a.slice(0, -1)) : f.type === a)); };
  window.addEventListener('drop', (e) => { if (!dz) return; e.preventDefault(); const fs = [...(e.dataTransfer.files || [])];
    /* 한 자리에 올리기 칸이 여럿이면(같은 상자 안) 파일 종류가 맞는 칸, 그중 가장 안쪽 칸 */
    let cand = dz.list.length === 1 ? dz.list.slice() : dz.list.filter((x) => inZ(x, e)); dzEnd(); if (!cand.length || !fs.length) return;
    cand.sort((x, y) => (x.z.contains(y.z) && x.z !== y.z ? 1 : y.z.contains(x.z) && x.z !== y.z ? -1 : 0)); const z = cand.find((x) => fs.some((f) => okFor(x.i, f))) || cand[0];
    const use = (z.i.multiple ? fs : fs.slice(0, 1)).filter((f) => okFor(z.i, f)); if (!use.length) { toast(`이 칸은 ${accOf(z.i).join(' · ')} 파일만`); return; }
    try { const dt = new DataTransfer(); for (const f of use) dt.items.add(f); z.i.files = dt.files; z.i.dispatchEvent(new Event('input', { bubbles: true })); z.i.dispatchEvent(new Event('change', { bubbles: true })); toast(`올림: ${use.map((f) => f.name).join(', ')}`); } catch (x) { toast('이 브라우저는 끌어서 올리기를 못 씀 — 칸을 눌러 고르기'); } });

  /* ── ④ 리사이즈 핸들(안에서 스크롤되는 상자) — 화면 틀에 아무것도 끼우지 않는다. 상자 위에 마우스가 오면 아래 끝 가운데에 손잡이 하나가 뜬다 ── */
  const RK = `cgl-rz:${location.pathname}`; let RZ = {}; try { RZ = JSON.parse(localStorage.getItem(RK) || '{}'); } catch (e) { /* 무시 */ }
  const saveRZ = () => { try { if (Object.keys(RZ).length) localStorage.setItem(RK, JSON.stringify(RZ)); else localStorage.removeItem(RK); } catch (e) { /* 무시 */ } };
  const keyOf = (el) => { if (!el.classList.length && !el.id) return null; const s2 = el.id ? `#${CSS.escape(el.id)}` : el.tagName.toLowerCase() + [...el.classList].filter((c) => !/^cgl-/.test(c)).slice(0, 3).map((c) => `.${CSS.escape(c)}`).join(''); return `${s2}|${[...document.querySelectorAll(s2)].indexOf(el)}`; };
  const byKey = (k) => { const [s2, i] = k.split('|'); try { return document.querySelectorAll(s2)[+i] || null; } catch (e) { return null; } };
  const scrollBox = (t) => { for (let e = t, n = 0; e && e !== document.body && e !== document.documentElement && n < 12; e = e.parentElement, n++) { if (e.classList.contains('cgl-tray')) return null; if (e.clientHeight < 140 || (e.scrollHeight <= e.clientHeight + 24 && !e.dataset.cglRz)) continue; const c = getComputedStyle(e); if (!/auto|scroll/.test(c.overflowY) || c.position === 'fixed') continue; return e; } return null; };
  const rz = $c('div', 'cgl-rz'); rz.title = '끌어서 높이 바꾸기 · 두 번 누르면 처음대로'; rz.setAttribute('role', 'separator'); rz.setAttribute('aria-orientation', 'horizontal'); rz.setAttribute('aria-label', '표 높이 바꾸기'); rz.hidden = true; document.body.appendChild(rz);
  let rzBox = null, rzDrag = false;
  const rzPlace = () => { if (!rzBox || !rzBox.isConnected) { rz.hidden = true; rzBox = null; return; } const r = rzBox.getBoundingClientRect(); if (r.bottom > innerHeight - 2 || r.bottom < 80 || r.width < 120) { rz.hidden = true; return; } rz.hidden = false; rz.style.left = `${Math.round(Math.max(4, Math.min(innerWidth - 68, r.left + r.width / 2 - 32)))}px`; rz.style.top = `${Math.round(r.bottom - 7)}px`; };
  const setH = (px) => { rzBox.style.maxHeight = `${px}px`; rzBox.style.height = `${px}px`; rzBox.dataset.cglRz = '1'; };
  let hovT = 0, hovEl = null;      /* 마지막으로 올라간 곳을 0.1초 뒤에 한 번 봄(빠르게 지나가도 마지막 자리는 놓치지 않게) */
  document.addEventListener('mouseover', (e) => { if (rzDrag || !(e.target instanceof Element) || e.target === rz) return; hovEl = e.target; if (hovT) return; hovT = setTimeout(() => { hovT = 0; if (rzDrag || !hovEl || !hovEl.isConnected) return; const b = scrollBox(hovEl); rzBox = b && keyOf(b) ? b : null; rzPlace(); }, 100); }, { passive: true });
  window.addEventListener('scroll', () => { if (!rz.hidden && !rzDrag) rzPlace(); }, { passive: true, capture: true }); window.addEventListener('resize', () => { if (!rz.hidden) rzPlace(); });
  rz.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !rzBox) return; e.preventDefault(); rz.setPointerCapture(e.pointerId); rzDrag = true; rz.classList.add('on'); document.body.classList.add('cgl-rzing'); const y0 = e.clientY, h0 = rzBox.getBoundingClientRect().height, k = keyOf(rzBox);
    const mv = (ev) => { setH(Math.max(120, Math.min(4000, Math.round(h0 + ev.clientY - y0)))); const r = rzBox.getBoundingClientRect(); rz.style.top = `${Math.round(r.bottom - 7)}px`; }, up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); rz.removeEventListener('pointercancel', up); rzDrag = false; rz.classList.remove('on'); document.body.classList.remove('cgl-rzing'); if (k) { RZ[k] = Math.round(rzBox.getBoundingClientRect().height); saveRZ(); } rzPlace(); };
    rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); rz.addEventListener('pointercancel', up); });
  rz.addEventListener('dblclick', () => { if (!rzBox) return; rzBox.style.maxHeight = ''; rzBox.style.height = ''; delete rzBox.dataset.cglRz; const k = keyOf(rzBox); if (k) { delete RZ[k]; saveRZ(); } rzPlace(); });
  const applyRZ = () => { for (const k in RZ) { const el = byKey(k); if (el && el.isConnected && !el.style.height) { el.style.maxHeight = `${RZ[k]}px`; el.style.height = `${RZ[k]}px`; el.dataset.cglRz = '1'; } } };      /* 화면이 다시 그려져도 바꿔 둔 높이를 다시 입힘 */
  let moT; new MutationObserver(() => { if (!Object.keys(RZ).length) return; clearTimeout(moT); moT = setTimeout(applyRZ, 400); }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== 'loading') setTimeout(applyRZ, 300); else document.addEventListener('DOMContentLoaded', () => setTimeout(applyRZ, 300));
  window.CGLDrag = { clear: clearSel, tray: () => TRAY, put: putRows };
})();
