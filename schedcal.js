/* 생산 일정 달력(12/22 사용자 승인 시안): 소재 → 도금 → 컬러 한 장. 막대 · 소재를 누르면 이어진 것만 진하게 + 화살표, 톤수를 누르면 그날 주문 상세.
   SCAL(host, D) — D = { start, N, lines, ev[라인][날] = [표시…], jobs[{ k, no, l, it, seg, v(이어진 도금 일), lots[[소재 묶음 id, 비율]], dst, top, thk, wdt, due, m, ms, p, ps }], lots{ id: { nm, c, o, d } }, shp } */
(function () {
  'use strict';
  const BH = 42, GP = 10, EH = 40, LW = 78, RW = 66, MINC = 36;
  const COL = { AZ: '#A9774E', MAC: '#77698F', AL: '#5E8A86', 'AL-STS': '#6E7F5B', cc: '#4B6B85' };
  // 막대 색 = 부서(12/22 사용자 '다른 부서 것도 넣으면 부서 구분이 되어야')
  const DEP = [['컬러수출', '#2F6BDE'], ['컬러건재', '#0E9384'], ['수요개발', '#7A8B1F'], ['도금수출', '#D9730D'], ['자동차', '#6E56CF'], ['도금국내', '#C2528B']], DC = Object.fromEntries(DEP), DO = (d) => { const i = DEP.findIndex((x) => x[0] === d); return i < 0 ? 99 : i; }, dcol = (d) => DC[d] || '#6B7685';
  const EV = { 휴지: ['#FFF3BF', '#6B5200'], 'M/C': ['#111827', '#fff'], 'S/D': ['#DC2626', '#fff'], TEST: ['#fff', '#6D28D9'], STS: ['#0369A1', '#fff'] }, EV0 = ['#64748B', '#fff'];
  const evc = (v) => EV[v.replace(/[ ·].*$/, '')] || EV0, evt = (v) => esc(v).replace(/·/g, '<br>').replace(/ (\S+h)$/, '<br><em>$1</em>');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f = (v) => Math.round(v).toLocaleString('ko-KR'), G = (l) => /CGL/.test(l);
  const BN = ['1~5일', '6~10일', '11~15일', '16~20일', '21~25일', '26~말일'];
  let sel = null, pp = null, hv = null, mv = null, dep = '', host = null, D = null, runs = [], T0 = 0, onSel = () => {};
  const dt = (i) => new Date(T0 + i * 864e5), dw = (i) => '일월화수목금토'[dt(i).getUTCDay()], md = (i) => `${dt(i).getUTCMonth() + 1}/${dt(i).getUTCDate()}`;
  const rg = (a, b) => (a === b ? md(a) : dt(a).getUTCMonth() === dt(b).getUTCMonth() ? `${md(a)}~${dt(b).getUTCDate()}` : `${md(a)}~${md(b)}`);
  const days = (o) => Object.keys(o.seg).map(Number).filter((i) => o.seg[i] > 0.05).sort((a, b) => a - b);
  const inn = (o, r) => o.l === r.l && o.it === r.it && o.dep === r.dep && days(o).some((i) => i >= r.s && i <= r.e);
  const part = (o, r) => Object.entries(o.seg).filter(([i]) => +i >= r.s && +i <= r.e).reduce((a, [, t]) => a + t, 0);
  const sumBy = (A, fn) => A.reduce((a, z) => a + fn(z), 0);

  function prep(d) {
    D = d; T0 = Date.parse(d.start + 'T00:00:00Z');
    D.by = Object.fromEntries(D.jobs.map((o) => [o.k, o]));
    D.jobs.forEach((o) => {   // 자정을 넘긴 3t 미만 꼬리는 전날에 붙임(따로 있는 주문처럼 보이지 않게)
      const s = {}; Object.keys(o.seg).forEach((i) => { if (o.seg[i] > 0.05) s[i] = o.seg[i]; }); const k = Object.keys(s).map(Number).sort((a, b) => a - b), e = k[k.length - 1];
      if (k.length > 1 && s[e] < 3 && k[k.length - 2] === e - 1) { s[e - 1] += s[e]; delete s[e]; } o.seg = s; o.t = sumBy(Object.values(s), (t) => t);
    });
    runs = [];
    D.lines.forEach((l) => {
      const I = {}; D.jobs.filter((o) => o.l === l).forEach((o) => { const q = I[`${o.dep}|${o.it}`] || (I[`${o.dep}|${o.it}`] = {}); Object.entries(o.seg).forEach(([i, t]) => { q[i] = (q[i] || 0) + t; }); });
      Object.keys(I).forEach((key) => { const [dep, it] = key.split('|'); let z = null; Object.keys(I[key]).map(Number).filter((i) => I[key][i] >= 0.5).sort((a, b) => a - b).forEach((i) => { if (z && z.e === i - 1) z.e = i; else runs.push(z = { l, it, dep, s: i, e: i, q: I[key], id: `${l}|${it}|${i}|${dep}`, c: dcol(dep) }); }); });
let base = 0; [...new Set(runs.filter((r) => r.l === l).map((r) => r.dep))].sort((a, b) => DO(a) - DO(b)).forEach((dep) => { const lane = [];   // 부서마다 줄을 따로(같은 부서끼리 붙음)
        runs.filter((r) => r.l === l && r.dep === dep).sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s)).forEach((r) => { let n = lane.findIndex((e) => e < r.s); if (n < 0) n = lane.length; lane[n] = r.e; r.n = base + n; }); base += lane.length; });
    });
    D.cc = D.jobs.filter((o) => !G(o.l)); D.has = D.cc.length > 0;
    const base = D.has ? D.cc : D.jobs;   // 컬러가 있으면 컬러 톤으로(도금과 두 번 세지 않음) + 컬러로 안 이어진 도금 일
    const kidOf = new Set(D.cc.map((o) => o.v).filter(Boolean));
    D.end = base.concat(D.has ? D.jobs.filter((o) => G(o.l) && !kidOf.has(o.k)) : []);
    Object.values(D.lots).forEach((z) => { z.t = 0; }); D.end.forEach((o) => o.lots.forEach(([id, p]) => { D.lots[id].t += o.t * p; }));
    if (sel && !runs.some((r) => r.id === sel) && !D.lots[sel]) { sel = null; pp = null; } if (dep && !D.jobs.some((o) => o.dep === dep)) dep = '';
    if (pp && !runs.some((r) => r.id === pp.id && r.s <= pp.d && r.e >= pp.d)) pp = null;
  }

  function draw() {
    const vw = host.clientWidth, N = Math.min(D.NE, Math.max(D.N, Math.min(31, Math.floor((vw - LW - RW) / 40)))), fw = (vw - LW - RW) / N, cw = fw >= MINC ? fw : 43, W = Math.max(vw, Math.round(LW + RW + cw * N)), x = (i) => LW + i * cw, over = W > vw + 1;
    const box = host.querySelector('.cal'), scr = host.querySelector('.scr');
    const L0 = Object.values(D.lots).filter((z) => z.t > 0.5), da = L0.filter((z) => z.d != null && z.d >= 0 && z.d < N).sort((a, b) => a.d - b.d || b.t - a.t), un = L0.filter((z) => !da.includes(z)).sort((a, b) => a.o - b.o || (a.nm < b.nm ? -1 : 1));
    da.forEach((z, i) => { z.n = da.slice(0, i).filter((q) => q.d === z.d).length; });
    const pre = vw < 1200 ? 'nar' : ''; host.classList.toggle('nar', !!pre); const PER = Math.max(4, Math.floor((vw - LW - RW) / 182)), CW = (vw - LW - RW) / PER, ROW = Math.max(1, Math.ceil(un.length / PER));
    const uh = 30, sh = ROW * uh + 34, hy = sh; let y = hy + 60, h = ''; box.style.setProperty('--hy', hy + 'px');
    for (let i = 0; i < N;) { let j = i; while (j + 1 < N && dt(j + 1).getUTCMonth() === dt(i).getUTCMonth()) j++; h += `<div class="mn" style="left:${x(i)}px;width:${(j - i + 1) * cw}px">${dt(i).getUTCMonth() + 1}월</div>`; i = j + 1; }
    for (let i = 0; i < N; i++) { const we = /[토일]/.test(dw(i)); h += `${we ? `<div class="zwe" style="left:${x(i)}px;width:${cw}px"></div>` : ''}<div class="${i === 0 ? 'v0' : dw(i) === '월' ? 'zwk' : 'zdy'}" style="left:${x(i)}px"></div><div class="zhd${we ? ' r' : ''}" style="left:${x(i)}px;width:${cw}px">${dt(i).getUTCDate()}<u>${dw(i)}</u></div>`; }
    h += `<div class="zhd hx zsl" style="width:${LW}px">라인</div><div class="zhd hx sr" style="width:${RW}px">합계(t)</div>`;
    const lab = (t, y0, H, c = '') => `<div class="zln zsl ${c}" style="top:${y0}px;height:${H}px;width:${LW}px">${t}</div>`, tot = (v, y0, H) => `<div class="tt sr" style="top:${y0}px;height:${H}px;width:${RW}px">${v > 0.5 ? f(v) : ''}</div>`;
    const chip = (z) => { return `<button type="button" class="lo${da.includes(z) ? ' da' : ''}" data-id="${esc(z.id)}" style="left:${z.x}px;width:${z.w}px;top:${z.y}px;height:${z.h}px;--c:${z.c}" title="${esc(z.nm)}"><b>${esc(da.includes(z) ? z.sn || z.nm : z.nm)}</b><u>${f(z.t)}</u></button>`; };
    un.forEach((z, k) => { z.x = LW + 5 + (k % PER) * CW; z.w = CW - 14; z.gx = z.x + z.w + 6; z.y = 8 + Math.floor(k / PER) * uh; z.h = 24; });
    h += `<div class="zbg" style="height:${sh}px"></div>` + un.map(chip).join('') + lab(`소재<small>${md(0)} 이전</small>`, 0, sh, 'lz m') + tot(sumBy(un, (z) => z.t), 0, sh);
    const by = sh - 25; let by2 = 0;
    if (da.length) { const n = Math.max(...da.map((z) => z.n)) + 1, H = n * (BH + 6) + 28; da.forEach((z) => { z.x = x(z.d) + 1; z.w = cw - 2; z.y = y + 8 + (n - 1 - z.n) * (BH + 6); z.h = BH; }); h += da.map(chip).join('') + lab('소재<small>입고</small>', y, H, 'lz m') + tot(sumBy(da, (z) => z.t), y, H); by2 = y + H - 20; y += H; }
    h += `<div class="zrl" style="top:${y - 1}px"></div>`;
    const dT = D.lines.map((l) => [...Array(N)].map((_, i) => sumBy(runs.filter((r) => r.l === l && r.s <= i && r.e >= i), (r) => r.q[i])));
    D.lines.forEach((l, li) => {
      /* 정지(12/22 사용자 'M/C 랑 S/D 더 확실하게'): 라인마다 맨 윗줄 = 정지 전용 자리(늘 같은 높이) + M/C · S/D · 수리는 그날 칸 전체에 빗금. 하루 종일 휴지 = 노란 칸으로 묶음 */
      const E = D.ev[l], RR = runs.filter((r) => r.l === l), n = Math.max(1, ...RR.map((r) => r.n + 1)), yy = y, full = (i) => E[i].length && E[i].every((v) => v === '휴지') && dT[li][i] <= 0.5, tl = (e) => 8 + 16 * e.join('·').split('·').length + (/\dh/.test(e.join()) ? 15 : 0), e0 = Math.max(0, ...E.slice(0, N).map((e, i) => (e.length && !full(i) ? Math.max(EH, tl(e)) : 0)));   // 표시가 둘(S/D · TEST)이면 줄을 나눠 적음
      const nn = Math.max(2, n), H = e0 + nn * (BH + GP) + GP, mid = (nn - n) * (BH + GP) / 2;   // 막대가 한 줄뿐인 라인도 두 줄 높이 이상(12/22 사용자 '4라인 찌그러짐')
      for (let i = 0; i < N; i++) { const e = E[i]; if (!e.length) continue;
        if (full(i)) { if (i && full(i - 1)) continue; let z = i; while (z + 1 < N && full(z + 1)) z++; h += `<div class="ev rest" style="left:${x(i) + 1}px;width:${(z - i + 1) * cw - 2}px;top:${y + 6}px;height:${H - 12}px"><span>휴지${z > i ? ` ${z - i + 1}일` : ''}</span></div>`; continue; }
        const v = e.join('·'), k = v.replace(/[ ·].*$/, ''), c = evc(v), hard = !/^(TEST|휴지|STS)$/.test(k);
        if (k === 'TEST' && e.length === 1) {   // 이어지는 TEST = 한 덩어리, 날마다 시간
          const one = (q) => q >= 0 && q < N && E[q].length === 1 && /^TEST/.test(E[q][0]) && !/·/.test(E[q][0]), hr = (q) => (E[q][0].match(/([\d.]+h)$/) || ['', ''])[1]; if (one(i - 1)) continue; let z = i; while (one(z + 1)) z++;
          h += `<div class="ev tst" style="left:${x(i) + 1}px;width:${(z - i + 1) * cw - 2}px;top:${y + 4}px;height:${EH - 4}px"><b>TEST</b><p>${[...Array(z - i + 1)].map((_, j) => `<em>${hr(i + j)}</em>`).join('')}</p></div>`; continue; }
        if (hard) h += `<div class="evc" style="left:${x(i)}px;width:${cw}px;top:${y + 2}px;height:${H - 2}px;--c:${c[0]}"></div>`;
        h += `<div class="ev tag${hard ? ' hard' : ''}${k === 'TEST' ? ' test' : ''}" style="left:${x(i) + (hard ? 0 : 1)}px;width:${cw - (hard ? 0 : 2)}px;top:${y + 2}px;height:${Math.max(EH, tl(e)) - 2}px;--c:${c[0]};color:${c[1]}"><span>${evt(v)}</span></div>`; }
      RR.forEach((r) => { r.y = y + e0 + GP + mid + r.n * (BH + GP); r.x0 = x(r.s) + 1; r.x1 = x(r.e + 1) - 1;
        h += `<button type="button" class="pb${r.s === r.e ? ' d1' : ''}" data-id="${esc(r.id)}" style="left:${r.x0}px;width:${r.x1 - r.x0}px;top:${r.y}px;height:${BH}px;--c:${r.c}"><b>${esc(r.it)}</b>${[...Array(r.e - r.s + 1)].map((_, j) => `<i data-d="${r.s + j}" style="left:${j * cw - 1}px;width:${cw}px"><u>${f(r.q[r.s + j])}</u></i>`).join('')}</button>`; });
      y += H; h += lab(l, yy, H, G(l) ? 'lz g' : 'lz') + tot(sumBy(dT[li], (t) => t), yy, H) + `<div class="zrl" style="top:${y}px"></div>`;
    });
    h += `<div class="ft" style="top:${y + 1}px"></div>` + lab('하루 합계', y, 34, 'fl') + tot(sumBy(dT, (A) => sumBy(A, (t) => t)), y, 34).replace('class="tt', 'class="tt fl');
    for (let i = 0; i < N; i++) { const t = sumBy(dT, (A) => A[i]); if (t > 0.5) h += `<div class="zdt" style="left:${x(i) - 3}px;width:${cw + 6}px;top:${y}px">${f(t)}</div>`; } y += 34;
    box.style.width = W + 'px'; box.style.height = y + 'px'; box.innerHTML = h + `<svg width="${W}" height="${y}"></svg><svg class="tp" width="${W}" height="${y}"></svg>`;
    host.classList.toggle('ov', over); D.g = { W, vw, y, hy, cw, x, da, un, by, by2 }; hv = null;
    fix(); mark(); detail();
  }
  /* 강조 = 고른 것(누름) 또는 마우스를 올린 것 → 이어진 막대만 진하게 + 연결선. 톤수 위 = 그날 주문만, 이름 위 = 막대 전체 */
  function mark() {
    const { cw, x, da, by, by2 } = D.g, box = host.querySelector('.cal'), cur = sel !== null ? { id: sel, d: pp ? pp.d : null } : hv, id0 = cur ? cur.id : null, fd = cur ? cur.d : null;
    const SD = id0 === null && dep, S = id0 !== null || !!dep, sr = id0 !== null && runs.find((r) => r.id === id0), sl = id0 !== null && !sr && D.lots[id0];
    const F = !S ? [] : SD ? D.end.filter((o) => o.dep === dep).map((o) => ({ o, t: o.t })) : sl ? D.end.filter((o) => o.lots.some(([id]) => id === id0)).map((o) => ({ o, t: o.t * o.lots.find(([id]) => id === id0)[1], only: id0 }))
      : G(sr.l) && D.cc.some((o) => o.v && inn(D.by[o.v], sr)) ? D.end.filter((o) => { const g = o.v && inn(D.by[o.v], sr) ? D.by[o.v] : inn(o, sr) ? o : null; return g && (fd === null || g.seg[fd] > 0.05); }).map((o) => { const g = o.v && inn(D.by[o.v], sr) ? D.by[o.v] : o; return { o, t: fd === null ? o.t : o.t * g.seg[fd] / g.t }; }) : D.end.filter((o) => inn(o, sr) && (fd === null || o.seg[fd] > 0.05)).map((o) => ({ o, t: fd === null ? part(o, sr) : o.seg[fd] }));
    const on = new Set(sr ? [sr.id] : SD ? runs.filter((r) => r.dep === dep).map((r) => r.id) : []), lt = {}, tgOf = (o) => (sr && inn(o, sr) ? [sr] : runs.filter((r) => inn(o, r))), pgOf = (o) => (o.v && D.by[o.v] ? runs.filter((r) => inn(D.by[o.v], r)) : []);
    F.forEach(({ o, t, only }) => { (sr && G(sr.l) && o.v ? [sr] : pgOf(o)).forEach((r) => on.add(r.id)); tgOf(o).forEach((r) => on.add(r.id)); o.lots.forEach(([id, p]) => { if (!only || only === id) lt[id] = (lt[id] || 0) + (only ? t : t * p); }); });
    let s0 = '', s1 = '', s2 = '';
    if (S && !SD) {
      const put = (p, c, ds) => { s0 += `<path d="${p}" fill="none" stroke="#fff" stroke-width="6.5"/>`; s1 += `<path d="${p}" fill="none" stroke="${c}" stroke-width="3.2" stroke-linejoin="round"${ds ? ' stroke-dasharray="7 4"' : ''}/>`; }, tip = (X, Y, c) => { s2 += `<path d="M${X - 7} ${Y - 11}H${X + 7}L${X} ${Y - 1}Z" fill="${c}"/>`; };
      const K = {}, M = {}, first = (o, r) => (sr === r && fd !== null ? fd : Math.min(...days(o).filter((i) => i >= r.s && i <= r.e)));
      F.forEach(({ o, only }) => { const gs = (sr && G(sr.l) && o.v ? [sr] : pgOf(o)).slice(0, 1), tg = tgOf(o), L = o.lots.filter(([id]) => (!only || id === only) && D.lots[id].t > 0.5);
        const mat = (r, d) => L.forEach(([id]) => { const k = id + '>' + r.id, q = M[k] || (M[k] = { z: D.lots[id], r, d }); q.d = Math.min(q.d, d); });
        if (gs.length) { L.forEach(([id]) => { const g0 = gs[0], dd = da.includes(D.lots[id]) || (sr === g0 && fd !== null) ? first(D.by[o.v], g0) : g0.s, k = id + '>' + g0.id, q = M[k] || (M[k] = { z: D.lots[id], r: g0, d: dd }); q.d = Math.min(q.d, dd); }); tg.forEach((r) => { const k = gs[0].id + '>' + r.id, q = K[k] || (K[k] = { g: gs[0], r, d: 9999 }); q.d = Math.min(q.d, first(o, r)); }); } else tg.forEach((r) => mat(r, first(o, r))); });
      const col = ['#DC2626', '#7F8B9B', '#0b1f33'], cl = (z) => (z.id === 'x' ? 0 : z.id === 'q' || z.id === 'dn' ? 1 : 2);
      Object.values(M).sort((a, b) => cl(b.z) - cl(a.z)).forEach(({ z, r, d }) => { const c = cl(z), dd = da.includes(z), yb = (dd ? by2 : by) + c * 7, X = x(d) + cw * [0.1, 0.9, 0.2][c], zx = dd ? z.x + z.w / 2 : z.gx, Y0 = z.y + z.h / 2, st = dd ? `M${zx} ${z.y + z.h}V${yb}` : `M${z.x + z.w} ${Y0}H${zx}V${yb}`; put(Math.abs(zx - X) < 10 ? `${st}H${X}V${r.y - 9}` : `${st}H${zx > X ? X + 8 : X - 8}Q${X} ${yb} ${X} ${yb + 8}V${r.y - 9}`, col[c], c < 2); tip(X, r.y, col[c]); });
      const many = new Set(Object.values(K).map((k) => k.g.id)).size > 1;
      Object.values(K).forEach(({ g, r, d }) => { const X = x(d) + cw / 2 + (many ? (g.l === '1CGL' ? -cw * 0.14 : cw * 0.14) : 0), Y = g.y + BH / 2; put(d <= g.e ? `M${X} ${g.y + BH}V${r.y - 9}` : `M${g.x1} ${Y}H${X - 9}Q${X} ${Y} ${X} ${Y + 9}V${r.y - 9}`, g.c); tip(X, r.y, g.c); });
    }
    box.classList.toggle('sel', S); box.classList.toggle('pin', sel !== null);
    box.querySelectorAll('.pb').forEach((b) => { const id = b.dataset.id; b.classList.toggle('f', S && !on.has(id)); b.classList.toggle('on', id === id0); b.querySelectorAll('i').forEach((i) => i.classList.toggle('pk', id === id0 && fd !== null && +i.dataset.d === fd)); });
    box.querySelectorAll('.lo').forEach((b) => { const z = D.lots[b.dataset.id]; b.classList.toggle('f', S && !(lt[z.id] > 0.05)); b.classList.toggle('on', z.id === id0); b.querySelector('u').textContent = f(S && lt[z.id] > 0.05 ? lt[z.id] : z.t); });
    box.querySelectorAll('.ev,.evc').forEach((b) => b.classList.toggle('f', S));
    const sv = box.querySelectorAll('svg'); sv[0].innerHTML = s0 + s1; sv[1].innerHTML = s2;
    onSel(sel === null ? '' : sr ? `${sr.l} ${sr.dep} ${sr.it} ${fd !== null ? md(fd) : rg(sr.s, sr.e)}` : sl.nm);
  }
  function fix() { const scr = host.querySelector('.scr'), s = scr.scrollLeft; host.style.setProperty('--sx', s + 'px'); host.style.setProperty('--sr', (D.g.W - D.g.vw - s) + 'px'); }

  function detail() {
    const pop = host.querySelector('.pop'); if (!pp) { pop.hidden = true; return; }
    const r = runs.find((q) => q.id === pp.id), g = G(r.l), { vw, y: H, hy, cw, x } = D.g, sL = host.querySelector('.scr').scrollLeft;
    const L = D.jobs.filter((o) => o.l === r.l && o.it === r.it && o.dep === r.dep && o.seg[pp.d] > 0.05).sort((a, b) => (a.dst < b.dst ? -1 : a.dst > b.dst ? 1 : b.thk - a.thk || b.wdt - a.wdt || b.seg[pp.d] - a.seg[pp.d]));
    const st = (v, s) => (v ? `<b>${esc(v)}</b>${s ? `<em class="${/예정|미발주/.test(s) ? 'w' : ''}">${esc(s)}</em>` : ''}` : s ? `<em class="w">${esc(s)}</em>` : '-'), mat = (o) => (/미발주|소재 없음/.test(o.m) ? st('', o.m) : st(o.m, o.ms)) + (o.xt ? `<em class="w">미발주 ${f(o.xt)}t</em>` : '');
    const kids = (o) => { const M = {}; D.cc.forEach((c) => { if (c.v !== o.k) return; const k = `${c.l} ${c.it}|${c.top || '-'}`; M[k] = (M[k] || []).concat(days(c)); }); return Object.entries(M).map(([k, a]) => { const p = Math.min(...a), q = Math.max(...a), [nm, tp] = k.split('|'); return { p, tp, h: `<b>${esc(nm)}</b><em>${rg(p, q)}</em>` }; }).sort((a, b) => a.p - b.p || (a.tp < b.tp ? -1 : 1)); };
    const kd = new Map(L.map((o) => { const a = g ? kids(o) : []; return [o, a.length ? a : [{ h: '-', tp: '-' }]]; })), cnt = {}; L.forEach((o) => { cnt[o.dst] = (cnt[o.dst] || 0) + kd.get(o).length; });
    const av = (s) => (s.n > 1 && s.avg[1] < 0.4 ? 0 : s.avg[0]); let last = null;
    const rows = L.map((o) => { const nw = o.dst !== last, a = kd.get(o), rs = a.length > 1 ? ` rowspan="${a.length}"` : '', s = D.shp[o.dst]; last = o.dst;
      return `<tr class="${nw ? 'nw' : ''}">${nw ? `<td class="ds" rowspan="${cnt[o.dst]}">${esc(o.dst || '-')}${s ? `<small>${av(s) ? `평균 ${av(s)}반순 출항` : '출항 일정하지 않음'}</small>` : ''}</td>` : ''}<td class="zkn"${rs}>${esc(o.no)}</td>${g ? '' : `<td class="tp">${esc(o.top || '-')}</td>`}<td class="np"${rs}>${o.thk} × ${o.wdt}</td><td class="tn"${rs}>${f(o.seg[pp.d])}</td><td${rs}>${mat(o)}</td>${g ? `<td>${a[0].h}</td><td class="tp">${esc(a[0].tp)}</td>` : `<td>${st(o.p, o.ps)}</td><td>${o.due || '-'}</td>`}</tr>${a.slice(1).map((c) => `<tr><td>${c.h}</td><td class="tp">${esc(c.tp)}</td></tr>`).join('')}`; }).join('');
    const sp = [...new Set(L.map((o) => o.dst))].filter((d) => D.shp[d]).map((d) => { const s = D.shp[d], m = Math.max(...s.c); return `<tr><td class="ds">${esc(d)}</td>${s.c.map((n) => `<td class="hf" style="--p:${n ? Math.round(12 + n / m * 58) : 0}%">${n || ''}</td>`).join('')}<td><b>${av(s) ? av(s) + '반순' : '일정하지 않음'}</b></td><td class="bs">${s.src} ${s.n}회 · ${s.mo}개월</td></tr>`; }).join('');
    pop.innerHTML = `<div class="ph" style="--c:${r.c}"><b>${r.l} ${esc(r.it)}</b><mark>${esc(r.dep)}</mark><span>${md(pp.d)}(${dw(pp.d)})</span><strong>${f(r.q[pp.d])}t</strong><button type="button" aria-label="닫기">✕</button></div><div class="pc"><table class="zod" data-v3="off"><thead><tr><th>목적지</th><th>계약번호</th>${g ? '' : '<th>상도</th>'}<th>두께 × 폭</th><th>생산(t)</th><th>소재 입고</th><th>${g ? '컬러 생산' : '도금 생산'}</th><th>${g ? '상도' : '납기'}</th></tr></thead><tbody>${rows}</tbody></table>${sp ? `<table class="zsp" data-v3="off"><thead><tr><th>목적지별 출항</th>${BN.map((b, i) => `<th>${i + 1}반순<small>${b}</small></th>`).join('')}<th>평균</th><th>올해 실적</th></tr></thead><tbody>${sp}</tbody></table>` : ''}</div>`;
    pop.hidden = false; const PW = Math.min(Math.max(g ? 760 : 780, (pop.style.left = '0px', pop.style.width = 'max-content', pop.offsetWidth + 2)), vw - 12), cx = x(pp.d) + cw / 2 - sL, rt = cx + cw / 2 + 14, lf = cx - cw / 2 - 14 - PW, side = rt + PW <= vw - 6 || lf >= LW + 6, pc = pop.querySelector('.pc'); 
    pop.style.width = PW + 'px'; pop.style.left = (rt + PW <= vw - 6 ? rt : lf >= LW + 6 ? lf : Math.max(6, Math.min(vw - PW - 6, cx - PW / 2))) + 'px';
    const up = r.y - 18, dn = H - r.y - BH - 18; pc.style.maxHeight = '350px'; let ph = pop.offsetHeight;
    if (!side && ph > Math.max(up, dn)) { pc.style.maxHeight = Math.max(160, Math.max(up, dn) - (ph - pc.offsetHeight)) + 'px'; ph = pop.offsetHeight; }
    pop.style.top = (side ? Math.max(0, Math.min(hy + 4, H - ph - 6), Math.min(H - ph - 6, r.y + BH / 2 - ph / 2)) : dn >= ph ? r.y + BH + 12 : dn > up ? r.y + BH + 12 : Math.max(0, r.y - ph - 12)) + 'px';
    if (mv) { pc.style.maxHeight = '350px'; pop.style.left = mv[0] + 'px'; pop.style.top = mv[1] + 'px'; }   // 옮겨 둔 자리는 다른 톤수를 눌러도 그대로(닫으면 처음 자리로)
    const hd = pop.querySelector('.ph'); hd.querySelector('button').onclick = clear;
    hd.onpointerdown = (e) => { if (e.target.closest('button')) return; e.preventDefault(); const x0 = e.clientX - pop.offsetLeft, y0 = e.clientY - pop.offsetTop; hd.setPointerCapture(e.pointerId);
      hd.onpointermove = (m) => { const R = host.getBoundingClientRect(), cl = (v, a, b) => Math.max(a, Math.min(b, v)); mv = [cl(m.clientX - x0, 8 - R.left, window.innerWidth - R.left - pop.offsetWidth - 8), cl(m.clientY - y0, 8 - R.top, Math.max(8, window.innerHeight - 60) - R.top)]; pop.style.left = mv[0] + 'px'; pop.style.top = mv[1] + 'px'; };
      hd.onpointerup = hd.onpointercancel = () => { hd.onpointermove = null; }; };
  }
  function clear() { if (sel === null && !pp) return; if (document.activeElement && host.contains(document.activeElement)) document.activeElement.blur(); sel = null; pp = null; hv = null; mv = null; mark(); detail(); }
  const alive = () => host && host.isConnected && host.clientWidth;
  let w0 = 0, tm = 0; window.addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => { if (alive() && host.clientWidth !== w0) { w0 = host.clientWidth; draw(); } }, 80); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && alive()) clear(); });
  document.addEventListener('mousedown', (e) => { if (pp && alive() && !e.target.closest('.scal button') && !e.target.closest('.scal .pop')) clear(); });

  window.SCAL = function (el, d, cb) {
    host = el; onSel = cb || (() => {}); prep(d); host.classList.add('scal', 'noanim');
    host.innerHTML = '<div class="scr"><div class="cal"></div></div><div class="pop" role="dialog" aria-label="주문 상세" hidden></div>';
    const cal = host.querySelector('.cal'), at = (e) => { const b = e.target.closest && e.target.closest('.pb,.lo'); if (!b) return null; const i = e.target.closest('i[data-d]'); return { id: b.dataset.id, d: i ? +i.dataset.d : null }; };
    cal.addEventListener('mouseover', (e) => { if (sel !== null) return; const c = at(e); if ((c && c.id) === (hv && hv.id) && (c && c.d) === (hv && hv.d)) return; hv = c; mark(); });
    cal.addEventListener('mouseleave', () => { if (hv) { hv = null; if (sel === null) mark(); } });
    cal.addEventListener('click', (e) => { const c = at(e); if (!c) return; if (sel === c.id && (pp ? pp.d : null) === c.d) { sel = null; pp = null; hv = c; } else { sel = c.id; pp = c.d === null ? null : { id: c.id, d: c.d }; } if (!pp) mv = null; mark(); detail(); });
    host.querySelector('.scr').addEventListener('scroll', () => { fix(); if (pp) detail(); }); w0 = host.clientWidth; draw();
  };
  window.SCAL.dep = (d) => { dep = dep === d ? '' : d; sel = null; pp = null; hv = null; mv = null; mark(); detail(); return dep; }; window.SCAL.deps = (jobs) => { const M = {}; jobs.forEach((o) => { const z = M[o.dep] || (M[o.dep] = { d: o.dep, t: 0 }); if (!o.auto) z.t += sumBy(Object.values(o.seg), (t) => t); }); return Object.values(M).sort((a, b) => DO(a.d) - DO(b.d)).map((z) => Object.assign(z, { c: dcol(z.d) })); };
  window.SCAL.clear = clear; window.SCAL.evc = evc; window.SCAL.dcol = dcol; window.SCAL.COL = COL;
}());
