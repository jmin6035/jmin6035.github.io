/* 사이트 공통 움직임(12/18 사용자 '누를 때마다 그래프나 숫자가 올라가고 — 웹사이트 전문가가 만든 티' · '깃허브 스킬도 같이 봐라')
   기준 = ui-ux-pro-max 움직임 자료: 들어올 때 감속 곡선(expo.out), 여러 개는 30~50ms 차례, 정보 화면에는 튕김 없음, 크기 대신 transform,
   움직임 줄이기 설정이면 끝 상태 그대로. 처음 열 때 · 단추를 누를 때만 움직이고, 화면 밖 판은 그대로 그림(12/6 빈 판 문제 — 내려야 나타나는 효과 없음).
   숫자는 움직임 끝에 원래 글자 그대로 돌려놓는다. ui/shell.js 가 모든 화면에 붙임 */
(function () {
  'use strict';
  if (window.GPM) return;
  /* 12/23: 새 판(rn/)이 뒤에서 띄운 틀 안에서는 움직임 없이 바로 마지막 값을 그린다(새 화면이 값을 읽으려고 움직임이 끝나기를 기다리던 2~3초를 없앰) */
  const FRAMED = (function () { try { return window.top !== window.self; } catch (e) { return true; } })();
  const RM = FRAMED ? { matches: true } : (window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false });
  const EASE = 'cubic-bezier(.16, 1, .3, 1)';
  const off = () => RM.matches || window.matchMedia && matchMedia('print').matches || !Element.prototype.animate;
  const big = (e) => e && e.getBoundingClientRect().height > 80;
  const rootOf = () => { const c = document.getElementById('ct-main'), m = document.querySelector('main'); return big(c) ? c : big(m) ? m : c && c.offsetParent && c.childElementCount ? c : document.body; };   // 내용이 본문 밖에 그려지는 화면은 body
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };

  /* ── 숫자 ── */
  const NF = new Intl.NumberFormat('ko-KR');
  const NUM = /^([+−±-]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%|t|건|톤|일)?$/;
  const val = (t) => { const m = NUM.exec(t); if (!m) return null; const v = +(m[2].replace(/,/g, '') + (m[3] || ''));
    return { v: m[1] === '−' || m[1] === '-' ? -v : v, sg: m[1], cm: m[2].includes(','), dp: m[3] ? m[3].length - 1 : 0, sf: m[4] || '' }; };
  const fmt = (x, o) => { const r = Math.abs(x).toFixed(o.dp), [ip, fp] = r.split('.'); const ii = o.cm ? NF.format(+ip) : ip;
    const sg = x < 0 ? '−' : o.sg === '+' && x > 0 ? '+' : o.sg === '±' && !x ? '±' : ''; return sg + ii + (fp ? '.' + fp : '') + o.sf; };
  const keyOf = (el, root) => { let k = '', n = el; for (let d = 0; n && n !== root && d < 6; d++, n = n.parentElement) k = n.tagName + '.' + (typeof n.className === 'string' ? n.className.replace(/\bgpm-\S+/g, '') : '') + '>' + k; return k; };
  const isDay = (a) => !a.cm && !a.sf && !a.dp && a.v >= 0 && a.v <= 31;   // 날짜 칸(1~31)은 세지 않음
  function nums(root, minPx) {
    const m = new Map(), cnt = {}; let i = 0;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let t;
    while ((t = w.nextNode()) && i < 800) {
      const el = t.parentElement; if (!el || el.closest('thead, th, button, select, option, input, textarea, svg, .noanim, nav, aside, script, style')) continue;
      const s = t.data.trim(), v = val(s); if (!v) continue;
      if (minPx && parseFloat(getComputedStyle(el).fontSize) < minPx) continue;
      const k = keyOf(el, root); cnt[k] = (cnt[k] || 0) + 1; m.set(k + '#' + cnt[k], { el, nd: t, s, raw: t.data, v }); i++;
    }
    return m;
  }
  const RUN = new Map();
  function count(runs, D) {
    if (!runs.length) return;
    runs.forEach((r) => { const o = RUN.get(r.nd); if (o) o.stop = true; RUN.set(r.nd, r); const w = /^\s*/.exec(r.raw)[0], z = /\s*$/.exec(r.raw)[0]; r.w = w; r.z = z; });
    const T0 = performance.now();
    const step = (t) => { const p = Math.min(1, Math.max(0, (t - T0) / D)), e = 1 - Math.pow(1 - p, 4); let live = false;
      runs.forEach((r) => { if (r.stop || !r.nd.isConnected) return; r.nd.data = p < 1 ? r.w + fmt(r.a + (r.b - r.a) * e, r.o) + r.z : r.raw; if (p < 1) live = true; else RUN.delete(r.nd); });
      if (live) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ── 막대 · 그래프 ── */
  const BAR = '.bar i, .hbar i, td.pbar i, .load-fill, .bul-bar, .hb > i, .hb > u, .meter i, .mtr i, .prog i, .pbar i, .gbar i';
  const seen = new WeakSet();
  function grow(root, onlyNew, limit) {
    let n = 0;
    root.querySelectorAll(BAR).forEach((el) => {
      if (n >= limit || (onlyNew && seen.has(el))) return; seen.add(el); if (!inView(el)) return;
      play1(el, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 700, delay: Math.min(n, 24) * 28, easing: EASE, fill: 'backwards' });
      el.style.transformOrigin = el.style.transformOrigin || 'left center'; n++;
    });
    root.querySelectorAll('svg').forEach((svg) => {
      if ((onlyNew && seen.has(svg)) || !inView(svg) || svg.closest('button, .noanim') || svg.getBoundingClientRect().width < 60) { seen.add(svg); return; }
      seen.add(svg);
      const rects = [...svg.querySelectorAll('rect')].filter((r) => { const b = r.getBBox(); return b.height > 3 && b.height >= b.width * 1.2 && b.height < svg.getBBox().height * .98; });
      rects.sort((a, b) => a.getBBox().x - b.getBBox().x).slice(0, 80).forEach((r, i) => {
        r.style.transformBox = 'fill-box'; r.style.transformOrigin = 'center bottom';
        r.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 650, delay: Math.min(i, 30) * 30, easing: EASE, fill: 'backwards' });
      });
      const hr = [...svg.querySelectorAll('rect')].filter((r) => !rects.includes(r)).filter((r) => { const b = r.getBBox(); return b.width > 6 && b.width >= b.height * 2 && b.width < svg.getBBox().width * .98; });
      hr.slice(0, 60).forEach((r, i) => { r.style.transformBox = 'fill-box'; r.style.transformOrigin = 'left center';
        r.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 650, delay: Math.min(i, 30) * 30, easing: EASE, fill: 'backwards' }); });
      svg.querySelectorAll('path, polyline, line, circle').forEach((p) => {
        const cs = getComputedStyle(p); if (cs.stroke === 'none' || !p.getTotalLength) return;
        const fillNone = cs.fill === 'none' || cs.fillOpacity === '0';
        if (!fillNone) return;
        let L = 0; try { L = p.getTotalLength(); } catch (e) { return; }
        if (L < 40 || cs.strokeDasharray !== 'none' && p.tagName !== 'circle') return;
        if (p.tagName === 'circle' && cs.strokeDasharray !== 'none') {   // 도넛 · 게이지 조각
          const off0 = parseFloat(cs.strokeDashoffset) || 0, seg = parseFloat(cs.strokeDasharray) || 0;
          p.animate([{ strokeDashoffset: off0 + seg }, { strokeDashoffset: off0 }], { duration: 900, easing: EASE, fill: 'backwards' }); return;
        }
        if (p.tagName === 'line') return;
        p.animate([{ strokeDasharray: `${L} ${L}`, strokeDashoffset: L }, { strokeDasharray: `${L} ${L}`, strokeDashoffset: 0 }], { duration: 1000, easing: EASE, fill: 'backwards' });
      });
      svg.querySelectorAll('path, polygon').forEach((p) => {   // 면적 그래프 = 왼쪽부터 펼침
        const cs = getComputedStyle(p); if (cs.fill === 'none' || p.closest('defs, marker')) return;
        const b = p.getBBox(); if (b.width < 80 || b.height < 12) return;
        p.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1000, easing: EASE, fill: 'backwards' });
      });
    });
  }
  /* ── 판(카드) 차례로 ── */
  const CARD = '.card, .kpi, .v3-card, .ct-card, .panel, .tile';
  function rise(root, D, dy, max) {
    let n = 0;
    root.querySelectorAll(CARD).forEach((el) => { if (n >= max || seen.has(el) || el.parentElement.closest(CARD) || !inView(el)) return; seen.add(el);
      play1(el, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: D, delay: n * 40, easing: EASE, fill: 'backwards' }); n++; });
    // 표: 판 밖에 있는 표는 줄이 차례로(목록 차례 — 줄마다 30ms, 앞 20줄)
    if (max) root.querySelectorAll('table').forEach((t) => { if (seen.has(t) || t.closest(CARD) || !inView(t)) return; seen.add(t);
      [...t.querySelectorAll(':scope > tbody > tr')].filter(inView).slice(0, 20).forEach((tr, i) => play1(tr, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 60 + i * 30, easing: EASE, fill: 'backwards' })); });
  }
  // 움직이는 동안만 .gpm-a(옛 화면의 '나타나는 효과 끔' 강제 설정을 그동안만 풂)
  function play1(el, kf, o) { el.classList.add('gpm-a'); const a = el.animate(kf, o); const end = () => el.classList.remove('gpm-a'); a.onfinish = end; a.oncancel = end; return a; }

  /* ── 처음 열 때: 판 차례로 · 큰 숫자 0부터 · 막대 · 그래프 그리기(화면에 보이는 것만, 1초 안) ── */
  const T_END = performance.now() + 7000; let entered = false;
  function enter() {
    if (entered || performance.now() > T_END || off()) { entered = true; return; } const root = rootOf();
    const LOCK = '.lock, form, #lock, .lockbox, [id*=lock]';
    if ([...root.querySelectorAll(LOCK)].some((e) => e.offsetParent)) return;   // 암호 칸이 떠 있는 동안은 아직 내용 아님
    const ready = [...root.querySelectorAll('table, svg, .card, .kpi, .bar, ' + BAR)].filter((e) => !e.closest(LOCK) && inView(e));
    if (!ready.length) return;
    // 처음 7초 안에 새로 그려진 것만(빈 자리 판 → 자료 판처럼 나눠 그려지는 화면도 자료 판이 움직임)
    rise(root, 520, 12, 14);
    grow(root, true, 120);
    const runs = []; nums(root, 19).forEach((n) => { if (seenN.has(n.nd)) return; seenN.add(n.nd); if (inView(n.el) && n.v.v && !isDay(n.v)) runs.push({ el: n.el, nd: n.nd, raw: n.raw, a: 0, b: n.v.v, o: n.v, s: n.s }); });
    count(runs.slice(0, 40), 900);
  }
  const seenN = new WeakSet();

  /* ── 누를 때: 바뀐 숫자는 이전 값에서 이어서, 새로 그린 막대 · 그래프는 다시 자람, 전환 단추 배경은 미끄러짐 ── */
  let pre = null, armed = 0, pill = null;
  const SEGC = '.seg, .tabs, .scope-seg, [role=group], [role=tablist], .ct-tabs, .sb-seg';
  const isOn = (b) => b.classList.contains('on') || b.classList.contains('active') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-selected') === 'true' || b.getAttribute('aria-current') === 'page';
  function arm(t) {
    if (off()) return; const root = rootOf();
    pre = nums(root, 0); armed = performance.now() + 1200;
    const box = t && t.closest && t.closest(SEGC);
    if (box) { const old = [...box.children].find((b) => isOn(b) && b !== t); pill = old ? { key: t.dataset && t.dataset.k, i: [...box.children].indexOf(t), from: old.getBoundingClientRect(), boxSel: box.className, t } : null; } else pill = null;
  }
  function play() {
    const root = rootOf(), old = pre; pre = null; if (!old) return;
    const runs = [];
    nums(root, 0).forEach((n, k) => { const o = old.get(k); if (!o || o.s === n.s || o.v.v === n.v.v || (isDay(o.v) && isDay(n.v))) return; if (!inView(n.el)) return; runs.push({ el: n.el, nd: n.nd, raw: n.raw, a: o.v.v, b: n.v.v, o: n.v, s: n.s }); });
    count(runs.slice(0, 200), 650);
    grow(root, true, 80);
    rise(root, 300, 4, 0);
    slide();
  }
  function slide() {
    const p = pill; pill = null; if (!p) return;
    let to = p.t.isConnected ? p.t : p.key ? document.querySelector(`[data-k="${p.key}"][data-i="${p.i}"]`) : null;
    if (!to || !isOn(to)) to = to && to.parentElement ? [...to.parentElement.children].find(isOn) : null;
    if (!to) return;
    const box = to.parentElement, a = p.from, b = to.getBoundingClientRect(), r = box.getBoundingClientRect(), cs = getComputedStyle(to);
    if (Math.abs(a.left - b.left) < 2 && Math.abs(a.top - b.top) < 2) return;
    const offB = [...box.children].find((x) => x !== to && x.tagName === to.tagName);
    const g = document.createElement('i'); g.className = 'gpm-pill'; g.setAttribute('aria-hidden', 'true');
    g.style.cssText = `position:absolute;left:${b.left - r.left - box.clientLeft}px;top:${b.top - r.top - box.clientTop}px;width:${b.width}px;height:${b.height}px;border-radius:${cs.borderRadius};background:${cs.backgroundColor};pointer-events:none;z-index:0;`;
    const bg0 = box.style.backgroundColor; if (offB) box.style.backgroundColor = getComputedStyle(offB).backgroundColor;
    box.classList.add('gpm-pilling'); box.appendChild(g);
    const anim = g.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)`, width: a.width + 'px' }, { transform: 'none', width: b.width + 'px' }], { duration: 320, easing: EASE });
    let fin = false; const done = () => { if (fin) return; fin = true; g.remove(); box.classList.remove('gpm-pilling'); box.style.backgroundColor = bg0; };
    anim.onfinish = done; anim.oncancel = done; setTimeout(done, 700);
  }
  const st = document.createElement('style');
  st.textContent = '.gpm-pilling { position: relative; } .gpm-pilling > :not(.gpm-pill) { background-color: transparent !important; position: relative; z-index: 1; }'
    + ' .gpm-pill { display: block; }'
    + ' @media print { .gpm-pill { display: none !important; } }';
  (document.head || document.documentElement).appendChild(st);

  function watch() {
    const root = rootOf(); if (root._gpm) return; root._gpm = true;
    let tq = 0;
    new MutationObserver(() => {
      if (pre && performance.now() < armed) { armed = 0; entered = true; requestAnimationFrame(() => requestAnimationFrame(play)); }
      else if (!entered) { clearTimeout(tq); tq = setTimeout(enter, 140); }
    }).observe(root, { childList: true, subtree: true, characterData: true });
    setTimeout(enter, 120);
    setTimeout(() => { entered = true; }, 7000);   // 7초 뒤 그려지는 것은 처음 움직임 없이
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('button, [role=tab], [role=button], .seg > *, .tabs > *, label, summary');
    if (t && !t.closest('form.lock, .lock')) arm(t);
  }, true);
  document.addEventListener('change', (e) => { if (e.target.closest && e.target.closest('select, input')) arm(null); }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  window.GPM = { arm, enter };
})();
