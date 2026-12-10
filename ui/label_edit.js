/* 글자 수정(12/10 지휘 방: 이름 '고치기' → '수정'(docs/61 고치다 = 쓰지 않음) · 평소엔 작은 ✎ 단추(오른쪽 아래 여백 안 — 표 칸을 가리던 것, overlap.js), 누르면 '수정 끝' — 12/9 사용자 '글자들 내가 수정하게 할 수 없나 · 매번 요청만 하니 답답'):
   화면 위 '글자 고치기' → 고칠 글자를 누름 → 새 글자 입력 → 공유 저장소(결정 기록과 같은 cgl_decisions, 분석 암호로 암호화 · 추가만)에 저장.
   화면을 열 때마다 그 화면에서 고친 글자를 덮어씀(글자 덩어리가 원래 글자와 똑같을 때만 — 숫자가 섞인 문장은 숫자가 바뀌면 원래 글자로 돌아감).
   숫자만 있는 칸은 못 고침. 빈칸으로 저장 = 원래대로. 판생(pan/) 화면은 제외 */
(function () {
  'use strict';
  if (/\/pan\//.test(location.pathname) || window.__lblEdit) return;
  window.__lblEdit = 1;
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_decisions', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const PAGE = (location.pathname.split('/').pop() || 'index.html').replace(/\?.*$/, '');
  const NUM = /^[\s\d,.\-+−~%t()/:·×]*$/;
  const SKIP = 'script,style,textarea,input,select,option,svg,canvas,#lbl-bar';
  const map = new Map();          // 원래 글자 → 새 글자
  let on = false, busy = false;
  const pw = () => { for (const k of ['cgl-analysis-pw', 'cgl-supply-pw']) { try { const v = localStorage.getItem(k); if (v) return v; } catch (e) { /* 무시 */ } } return null; };
  const me = () => { try { return localStorage.getItem('cgl-me') || ''; } catch (e) { return ''; } };
  const toast = (m) => { if (window.UI && UI.toast) UI.toast(m); };
  const needGP = () => (window.GP && GP.decryptJSON ? Promise.resolve() : new Promise((res) => { const s = document.createElement('script'); s.src = (document.querySelector('script[src*="ui/shell.js"]') || { src: 'ui/shell.js' }).src.replace(/ui\/shell\.js.*$/, 'engine/crypto.js'); s.onload = res; s.onerror = res; document.head.appendChild(s); }));

  function apply(root) {
    if (!map.size || !root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const todo = []; let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.trim(); if (!t) continue;
      const k = n.__lbl || t;
      if (map.has(k) && n.nodeValue.trim() !== map.get(k) && !(n.parentElement && n.parentElement.closest(SKIP))) todo.push([n, k]);
    }
    todo.forEach(([n, k]) => { const t = n.nodeValue.trim(); n.__lbl = k; n.nodeValue = n.nodeValue.replace(t, map.get(k)); });
  }
  let raf = 0;
  const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; apply(document.querySelector('main') || document.body); }); };

  async function load() {
    const p = pw(); if (!p) return;
    await needGP(); if (!window.GP || !GP.decryptJSON) return;
    const all = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetch(API + `?select=id,payload&order=id.asc&limit=1000&offset=${off}`, { headers: H });
      if (!r.ok) return;
      const part = await r.json(); all.push(...part); if (part.length < 1000) break;
    }
    for (const x of all) {
      let e = null; try { e = await GP.decryptJSON(JSON.parse(x.payload), p); } catch (er) { continue; }
      if (!e || e.t !== 'label' || e.page !== PAGE || !e.from) continue;
      if (!e.to || e.to === e.from) map.delete(e.from); else map.set(e.from, e.to);
    }
    soon(); bar();
  }

  function textAt(ev) {
    let n = null;
    if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(ev.clientX, ev.clientY); n = r && r.startContainer; }
    else if (document.caretPositionFromPoint) { const r = document.caretPositionFromPoint(ev.clientX, ev.clientY); n = r && r.offsetNode; }
    if (n && n.nodeType === 3 && n.nodeValue.trim()) return n;
    const el = ev.target; if (!el) return null;
    const ts = [...el.childNodes].filter((c) => c.nodeType === 3 && c.nodeValue.trim());
    return ts.length === 1 ? ts[0] : null;
  }
  async function edit(ev) {
    if (!on || busy || ev.target.closest('#lbl-bar') || !ev.target.closest('main, header, .h1row')) return;
    ev.preventDefault(); ev.stopPropagation();
    const n = textAt(ev);
    if (!n || (n.parentElement && n.parentElement.closest(SKIP))) { toast('이 자리는 글자 덩어리를 못 찾았습니다: 글자 바로 위를 누르세요'); return; }
    const cur = n.nodeValue.trim(), orig = n.__lbl || cur;
    if (NUM.test(orig)) { toast('숫자는 수정할 수 없습니다(자료에서 계산된 값)'); return; }
    const to = prompt(`새 글자를 입력하세요 (비우면 원래대로)\n원래: ${orig}`, cur);
    if (to == null) return;
    const v = to.trim();
    if (v === cur) return;
    const p = pw(); if (!p) { toast('분석 암호가 없어 저장할 수 없습니다'); return; }
    let who = me(); if (!who) { who = (prompt('이름(수정한 사람 기록용)', '') || '').trim(); if (who) try { localStorage.setItem('cgl-me', who); } catch (e) { /* 무시 */ } }
    busy = true;
    try {
      await needGP();
      const env = await GP.encryptJSON({ t: 'label', at: new Date().toISOString(), by: who || '이름 없음', page: PAGE, from: orig, to: v && v !== orig ? v : '' }, p, 'decision');
      const r = await fetch(API, { method: 'POST', headers: H, body: JSON.stringify({ payload: JSON.stringify(env) }) });
      if (!r.ok) throw new Error('저장 실패 ' + r.status);
      if (!v || v === orig) { map.delete(orig); n.nodeValue = n.nodeValue.replace(cur, orig); delete n.__lbl; } else { map.set(orig, v); soon(); }
      toast(!v || v === orig ? '원래 글자로 되돌렸습니다' : '고쳤습니다: 다른 사람 화면에도 새로 열면 보입니다');
      bar();
    } catch (e) { toast('⚠ ' + e.message); }
    busy = false;
  }
  function bar() {
    let b = document.getElementById('lbl-bar');
    if (!b) {
      b = document.createElement('div'); b.id = 'lbl-bar'; b.className = 'noprint';
      b.style.cssText = 'position:fixed;right:10px;bottom:16px;z-index:9999;display:flex;gap:8px;align-items:center;font-size:14px';
      document.body.appendChild(b);
      b.addEventListener('click', (e) => { const k = e.target.dataset && e.target.dataset.k; if (k === 'tog') { if (!on && !pw()) { toast('분석 암호를 먼저 입력해야 수정할 수 있습니다'); return; } on = !on; document.documentElement.classList.toggle('lbl-on', on); bar(); } });
    }
    b.innerHTML = (on ? `<span style="background:#fff7d6;border:1px solid #e0b400;border-radius:8px;padding:6px 10px">수정할 글자를 누르세요 · 이 화면에서 수정한 글자 ${map.size}개</span>` : '')
      + `<button type="button" data-k="tog" style="border:0;border-radius:999px;padding:${on ? '8px 14px' : '6px 9px'};font:inherit;font-size:${on ? '14px' : '16px'};line-height:1;font-weight:800;cursor:pointer;background:${on ? '#b42318' : '#1f5fae'};color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.2)" title="글자 수정" aria-label="${on ? '수정 끝' : '글자 수정'}">${on ? '수정 끝' : '✎'}</button>`;
  }
  const css = document.createElement('style');
  css.textContent = 'html.lbl-on main :is(h1,h2,h3,h4,th,td,p,small,span,b,button,a,label,li,summary,div):hover{outline:1px dashed #e0b400;outline-offset:1px;cursor:text}@media print{#lbl-bar{display:none}}';
  document.head.appendChild(css);
  document.addEventListener('click', edit, true);
  const start = () => { bar(); load().catch(() => {}); try { new MutationObserver(soon).observe(document.querySelector('main') || document.body, { childList: true, subtree: true }); } catch (e) { /* 무시 */ } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  addEventListener('storage', (e) => { if (e.key === 'cgl-analysis-pw' && !map.size) load().catch(() => {}); });
  setTimeout(() => { if (!map.size) load().catch(() => {}); }, 4000);   // 암호를 이 화면에서 처음 입력한 경우
})();
