/* 01 계획 3판(12/14 사용자 '편성 화면만 빼고 저렇게 구현해' — 시안 m6 그림 · m15 표 · 인쇄 · m14 그룹별 · m16 라인 부하)
   숫자는 옛 화면과 같은 자료 · 같은 식(새 정의 없음):
   · 라인별 그림 · 표 = 옛 gyehoek.js(01 일별 가동계획)의 load · curCell · hrs · chain · cellT 를 그대로 옮김
       도금 = 매일 재계획(latest.plan rows · cal, 지난 날 = MES 실적 plating_actual.daily), 컬러 = 통합 계획(integrated.color, 지난 날 = color_actual.byGroup)
       판 = 월차(gyehoek_hist) → 매주 조정 → 현재 계획. 위 두 칸 = 옛 표 위 결론 칸(gk-ks)과 같은 식: 현재 계획 월 합 · 월차 대비 · 판생 계획(portal.lines month)
       일별 합 = 칸 값(cellT: 강종별 반올림 합)의 합 = 표의 '도금 합계' 줄과 같은 값. 표는 ui/optable.js OPT.table(옛 화면과 같은 함수)이 그림
   · 그룹별 = 옛 grp_plan.js build 와 같음: 도금 = latest.plan result.dest(판매그룹 · 강종), 컬러 = integrated.color rows(그룹). 실적 = 도금 '생산 완료' 줄 · 컬러 act 날
   · 라인 부하 = 옛 ct_plan.js prep · loadView(#load) 와 같은 식: 필요 = 계획 톤, 도금 능력 = 가용분 ÷ 60 × 최근 t/시간(portal tph), 컬러 = 편성분 ÷ 가용분,
       주 = 수요일 시작 · 달 경계에서 끊음 · 오늘 이후만. 빨강 = 100% 초과(옛 화면 기준 r > 1.005)
   빨강 = 옛 화면에 있던 기준만: 월차 대비 줄어든 톤 · 부하 100% 초과 · 주말 날짜 */
(function () {
  'use strict';
  const { n0, sg, esc } = V3;
  const LINES = { G: ['1CGL', '2CGL'], C: ['1CCL', '2CCL', '3CCL', '4CCL'] }, PN = { G: '도금', C: '컬러' };
  const FC = { AZ: 'var(--kAZ)', AL: 'var(--kAL)', MAC: 'var(--kMAC)' };
  const WDN = ['일', '월', '화', '수', '목', '금', '토'];
  const HOL = new Set(['2026-12-25', '2027-01-01']);
  const wd = (d) => new Date(d + 'T00:00:00').getDay();
  const red = (d) => wd(d) % 6 === 0 || HOL.has(d);
  const md = (d) => `${+String(d).slice(5, 7)}/${+String(d).slice(8, 10)}`;
  const add = (d, k) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + k); return x.toLocaleDateString('sv-SE'); };
  const mAdd = (m, k) => { const x = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
  const daysOf = (m) => { const n = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); return Array.from({ length: n }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`); };
  const FAM = (a) => (/^AZ/.test(a) ? 'AZ' : /^MAC/.test(a) ? 'MAC' : 'AL');
  const sumV = (o) => Object.values(o || {}).reduce((a, v) => a + (+v || 0), 0);
  const KN = { plan: '휴지', sd: 'S/D', repair: '수리', jr: '정기수리' };
  const CK = { sd: 'S/D', repair: '수리', clean: '청소' };
  const sgn = (v) => (Math.round(v) === 0 ? '0' : sg(v));

  V3.frame({ page: 'plan', title: '계획' });
  let G = null, X = null, GR = null, MI = 0, GV = 0, VW = 0, today = '';
  { const h = location.hash; VW = /tbl/.test(h) ? 1 : /load/.test(h) ? 2 : 0; GV = /grp/.test(h) && VW !== 2 ? 1 : 0; const m = h.match(/-m(\d)/); if (m) MI = +m[1]; }
  const setHash = () => { try { history.replaceState(null, '', `${location.pathname}${location.search}#${['fig', 'tbl', 'load'][VW]}${GV ? '-grp' : ''}${MI ? '-m' + MI : ''}`); } catch (e) { /* 무시 */ } };
  V3.on('tab', (i) => { if (i === 1) location.href = 'v3/sales.html'; });
  V3.on('mi', (i) => { MI = i; setHash(); render(); });
  V3.on('gv', (i) => { GV = i; if (GV && VW === 2) VW = 0; setHash(); render(); });
  V3.on('vw', (i) => { VW = i; if (VW === 2) GV = 0; setHash(); render(); });

  /* ── 자료: 옛 gyehoek.js load() 와 같은 칸 ── */
  function gNm(g) { return /자동차/.test(g) ? '자동차' : /자가재/.test(g) ? '도금 자가재' : /수출/.test(g) ? '도금수출' : /국내|판매/.test(g) ? '도금국내' : g; }
  function prepG(F) {
    const W = F.integrated, LP = F['latest.plan'], CA = F.color_actual, PA = F.plating_actual, SJ = F.suju, HI = F.gyehoek_hist, PT = F.portal;
    if (!W) throw new Error('integrated');
    today = UI.today(W.asOf && add(String(W.asOf).slice(0, 10), 1));
    const pl = {}, ev = {}, co = {}, cdn = {}, p0 = {};
    const R = LP && (LP.result || LP); let actG = '', at = '';
    if (R && R.rows && R.cal) {
      const t0 = (R.replan || {}).t0 || ''; actG = t0;
      for (const [d, l, a, gr, t] of R.rows) { const x = (pl[`${l}|${d}`] = pl[`${l}|${d}`] || { t: 0, al: {}, sub: {}, gg: {}, aa: {} }); x.t += t; const gk = gNm(gr); x.gg[gk] = (x.gg[gk] || 0) + t; x.aa[a] = (x.aa[a] || 0) + t; x.al[FAM(a)] = (x.al[FAM(a)] || 0) + t; if (/^AL-/.test(a) && t >= 0.5) x.sub[a] = 1; }
      for (const c of R.cal) ev[`${c.line}|${c.date}`] = c;
      window.OPT_STOPEV = {}; for (const c of R.cal) if (!((+c.cap || 0) >= 1) && c.event) window.OPT_STOPEV[`${c.line}|${c.date}`] = String(c.event).replace(/\s*\(.*\)$/, '');
      if (PA && PA.asOf && Array.isArray(PA.daily) && t0) for (const r of PA.daily) {
        if (!(r.d <= PA.asOf)) continue;
        if (r.d <= t0) { for (const l of LINES.G) { const k = `${l}|${r.d}`, x = pl[k], v = r[l]; if (v == null) continue; if (!x) { pl[k] = { t: v, al: {}, sub: {}, gg: {}, aa: {} }; continue; } const f = x.t > 0 ? v / x.t : 1; for (const o of [x.al, x.gg, x.aa]) if (o) for (const q of Object.keys(o)) if (typeof o[q] === 'number') o[q] *= f; x.t = v; } continue; }
        for (const l of LINES.G) { const k = `${l}|${r.d}`; pl[k] = Object.assign(pl[k] || { al: {}, sub: {} }, { t: r[l] || 0 }); }
        if (r.d > actG) actG = r.d;
      }
      at = LP.savedAt ? new Date(new Date(LP.savedAt).getTime() + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ') : '';
    } else {
      const V = W.variants[W.rec] || W.variants.V1;
      for (const x of V.plating) { const al = {}; for (const [a, v] of Object.entries(x.alloy)) al[FAM(a)] = (al[FAM(a)] || 0) + v; pl[`${x.l}|${x.d}`] = { t: sumV(x.cls), al }; if (x.ev) ev[`${x.l}|${x.d}`] = { event: x.ev, blackout: /수리|S\/D|휴지/.test(x.ev) && sumV(x.cls) < 0.5 ? 1440 : 0 }; }
      actG = W.asOf || '';
    }
    for (const x of W.color || []) { const k = `${x.l}|${x.d}`; co[k] = (co[k] || 0) + sumV(x.g); }
    const BD = CA && CA.byGroup && CA.byGroup.days, actC = BD ? CA.byGroup.asOf : '';
    const cdx = {};
    for (const [d, l, k, mn] of W.colorDown || []) { const z = (cdx[`${l}|${d}`] = cdx[`${l}|${d}`] || {}); z[k] = (z[k] || 0) + mn; if (KN[k]) { const y = (cdn[`${l}|${d}`] = cdn[`${l}|${d}`] || {}); y[k] = (y[k] || 0) + mn; } }
    const dayMin = (PA && PA.dayMin) || {}, gsd = new Set(((PA && PA.mc) || []).filter((m) => m.sd).map((m) => `${m.line}|${m.d}`));
    const SW = ((R && R.P) || {}).switchDummy || {};
    if (SJ && SJ.daily && SJ.month) for (const [l, rows] of Object.entries(SJ.daily)) for (const r of rows) p0[`${l}|${r[0]}`] = +r[1] || 0;
    const ms = [today.slice(0, 7), mAdd(today.slice(0, 7), 1), mAdd(today.slice(0, 7), 2)];
    return { sts: R && R.rows ? OPT.sts(R) : {}, W, pl, ev, co, BD, actG, actC, cdn, cdx, dayMin, gsd, SW, p0, m0: SJ && SJ.month, at, ms, H: HI && Array.isArray(HI.vers) ? HI : null,
      SR: PT && Array.isArray(PT.lines) ? { m: String((PT.lines.find((x) => x.asOf) || {}).asOf || '').slice(0, 7), v: Object.fromEntries(PT.lines.filter((x) => x.month != null && x.month >= 0).map((x) => [x.line, +x.month])) } : null };
  }
  // 칸 하나(옛 curCell 그대로): {t, act, fam, mc, stop, al, sd, dn, ev, sts}
  function curCell(l, d) {
    const D = G, isG = /CGL$/.test(l), k = `${l}|${d}`, e = isG ? D.ev[k] : null;
    let t, act = false;
    if (isG) { t = (D.pl[k] || {}).t || 0; act = !!D.actG && d <= D.actG; }
    else if (D.BD && d <= D.actC) { const v = (D.BD[d] || {})[l]; t = v ? sumV(v[0]) : 0; act = true; }
    else t = D.co[k] || 0;
    const mc = isG && !!e && /M\/C/.test(e.event || '');
    let fam = null, stop = '';
    const al = {};
    if (isG) {
      const a0 = (D.pl[k] || {}).al || {}, s0 = sumV(a0);
      fam = Object.keys(a0).sort((a, b) => a0[b] - a0[a])[0] || FAM((e && e.fam) || 'AL');
      if (t >= 0.5) { if (s0 >= 0.5) for (const [f, v] of Object.entries(a0)) al[f] = v * t / s0; else al[fam] = t; }
    }
    if (t < 0.5 && !mc) {
      if (isG) stop = e && e.blackout >= 1439 ? (/정기수리/.test(e.event) ? '정기수리' : /수리/.test(e.event) ? '수리' : /S\/D/.test(e.event) ? 'S/D' : '휴지') : '휴지';
      else { const z = D.cdn[k] || {}, tp = Object.keys(z).sort((a, b) => z[b] - z[a])[0]; stop = tp && sumV(z) >= 1439 ? KN[tp] : '휴지'; }
    }
    const sd = isG ? (/S\/D 재가동/.test((e && e.event) || '') || D.gsd.has(k)) : false;
    const dn = isG && e ? (e.blackout || 0) + (e.mcdummy || 0) : null;
    return { t: t < 0.5 ? 0 : t, act, fam, mc, stop, al, sd, dn, ev: e && e.event, sts: isG ? D.sts[k] : null };
  }
  function hrs(l, d, c) {
    const am = (G.dayMin[d] || {})[l];
    if (c.act && am != null) return am / 60;
    if (c.t < 0.5 && !c.mc) return 0;
    if (c.dn != null) return Math.max(0, 24 - c.dn / 60);
    return c.mc ? 24 - (G.SW[l] || 0) / 60 : 24;
  }
  const mdA = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}${s.length > 10 ? ' ' + s.slice(11, 16) : ''}` : '');
  function chain(mon) {
    const V = ((G.H && G.H.vers) || []).filter((v) => v.mon === mon).map((v) => ({
      id: v.id, kind: v.kind, lab: v.kind === 'm0' ? `월차 ${mdA(v.at).split(' ')[0]}` : v.lab, at: v.at,
      get: (l, d) => { const x = v.c[`${l}|${d}`] || [0, '', '휴지'], isG = /CGL$/.test(l);
        return { t: x[0], fam: isG ? x[1] || 'AL' : null, al: isG && x[0] >= 0.5 ? { [x[1] || 'AL']: x[0] } : {}, mc: x[2] === 'M', stop: x[2] === 'M' ? '' : x[2], act: isG ? !!v.aG && d <= v.aG : !!v.aC && d <= v.aC }; } }));
    if (!V.some((v) => v.kind === 'm0') && G.m0 === mon)
      V.unshift({ id: 'm0p', kind: 'm0', lab: '월차', toneOnly: true, get: (l, d) => { const t = G.p0[`${l}|${d}`] || 0; return { t, fam: null, al: t ? { X: t } : {}, mc: false, stop: '', act: false }; } });
    V.push({ id: 'now', kind: 'now', lab: G.at ? `현재 계획(${mdA(G.at)})` : '현재 계획', at: G.at, get: curCell });
    return V;
  }
  const cellT = (c) => (c.stop ? 0 : c.al && Object.keys(c.al).length ? Object.values(c.al).reduce((a, v) => a + (v >= 0.5 ? Math.round(v) : 0), 0) : Math.round(c.t));
  const lineSum = (V, l, ds) => ds.reduce((a, d) => a + cellT(V.get(l, d)), 0);
  const hfmt = (h) => OPT.hfmt(h);
  const OO = () => ({ today, hrs,
    cEv: (l, d) => { const z = G.cdx[`${l}|${d}`] || {}, k = Object.keys(CK).find((x) => z[x] && z[x] < 1439); return k ? [CK[k], `${l} ${CK[k]} ${hfmt(z[k] / 60)}시간`] : null; } });

  /* ── 생산주(수~화): 달 안 날짜를 수요일에서 끊음 ── */
  function weeks(ds) { const W = []; ds.forEach((d, i) => { if (!i || wd(d) === 3) W.push([i, i]); else W[W.length - 1][1] = i; }); return W; }
  const wkLab = (ds, a, b) => (b - a >= 2 ? `${md(ds[a])}~${+ds[b].slice(8)}` : '');

  /* ── 위 두 칸: 공장 합 · 판생 계획 · 월차 대비 / 라인(그룹)별 ──
     12/15 사용자 '저 기준선이 뭐고 넘친 게 얼마인지 한눈에 느껴지나': 선(판생 계획)에 이름 · 값을 그 자리에, 차이(판생비 · 월차비)는 숫자로, 작은 막대도 머리 줄에 뜻과 차이 칸 */
  // 막대 아래 글: 선 위치(%)에 끝을 맞춤(선이 오른쪽 절반이면 선에서 왼쪽으로, 아니면 선에서 오른쪽으로)
  const atLine = (pct, html) => `<span class="ll" style="${pct > 50 ? `right:${(100 - pct).toFixed(2)}%` : `left:${pct.toFixed(2)}%`}">${html}</span>`;
  function tile(pc, o) {
    const k = pc === 'G' ? 'dg' : 'cc', mx = Math.max(o.now, o.sr || 0) * 1.04 || 1;
    const rmx = Math.max(...o.rows.map((r) => Math.max(r.v, r.sr || 0)), 1) * 1.04;
    const hasS = o.rows.some((r) => r.sd != null), hasD = o.rows.some((r) => r.d != null), grp = !!o.cols;
    const cols = grp ? '78px minmax(0, 1fr) 70px 82px' : `58px minmax(0, 1fr) 72px${hasS ? ' 66px' : ''}${hasD ? ' 66px' : ''}`;
    const head = `<div class="hd"><span></span><span class="bl">${grp ? (o.act != null ? '진한 막대 = 실적' : '') : o.sr ? '선 = 판생 계획' : ''}</span>${grp ? `<span>${o.cols[0]}</span><span>${o.cols[1]}</span>` : `<span>현재 계획</span>${hasS ? '<span>판생비</span>' : ''}${hasD ? `<span>${esc(o.dlab)}비</span>` : ''}`}</div>`;
    const dc = (v, red) => `<span class="x${red && v < 0 ? ' dn' : ''}" style="${red && v < 0 ? '' : 'color:var(--ink2)'}">${sgn(v)}</span>`;
    const srP = o.sr ? o.sr / mx * 100 : null, sdf = o.sr ? Math.round(o.now - o.sr) : null;
    const ftL = o.act != null ? `실적 ${esc(o.ad)} <b>${n0(o.act)}톤</b>(월 계획의 ${Math.round(o.act / o.now * 100)}%)` : esc(o.lab);
    return `<div class="c"><div class="m"><div class="top1"><span class="nm" style="color:var(--${k})">${PN[pc]}</span><span class="vl">${esc(o.vl)}</span><span class="v">${n0(o.now)}<small>톤</small></span>${sdf != null ? `<span class="d" style="color:var(--ink)">판생비 ${sgn(sdf)}</span>` : ''}${o.df != null ? `<span class="d ${o.df < 0 ? 'dn' : o.df > 0 ? 'up' : ''}">${esc(o.dlab)}비 ${sgn(o.df)}</span>` : ''}</div>
${V3.bar({ p: k, fill: o.act != null ? o.act / mx * 100 : o.now / mx * 100, ext: o.act != null ? o.now / mx * 100 : null, pl: srP })}<div class="ft">${ftL ? `<span>${ftL}</span>` : ''}${srP != null ? atLine(srP, `판생 계획 <b>${n0(o.sr)}톤</b>`) : atLine(100, `${grp || o.df != null ? '판생 계획' : '판생 계획 · 월차'} 없음`)}</div></div>
<div class="s" style="--sc:${cols}">${head}${o.rows.map((r) => `<div title="${esc(r.tip || '')}"><span class="n">${esc(r.n)}</span>${V3.bar({ p: k, size: 'sm', fill: (r.a != null ? r.a : r.v) / rmx * 100, ext: r.a != null ? r.v / rmx * 100 : null, pl: r.sr ? r.sr / rmx * 100 : null })}<span class="x">${n0(r.v)}</span>${grp ? `<span class="y">${r.y}</span>` : `${hasS ? (r.sd != null ? dc(r.sd, false) : '<span></span>') : ''}${hasD ? (r.d != null ? dc(r.d, true) : '<span></span>') : ''}`}</div>`).join('')}</div></div>`;
  }
  function linesTiles(CH, ds) {
    const last = CH[CH.length - 1], first = CH[0], SRm = G.SR && G.SR.m === ds[0].slice(0, 7) && Object.keys(G.SR.v).length ? G.SR.v : null;
    const one = (pc) => { const ls = LINES[pc], now = ls.reduce((q, l) => q + lineSum(last, l, ds), 0), base = ls.reduce((q, l) => q + lineSum(first, l, ds), 0);
      const sr = SRm && ls.every((l) => SRm[l] != null) ? ls.reduce((q, l) => q + SRm[l], 0) : null;
      return tile(pc, { now, df: CH.length > 1 ? Math.round(now - base) : null, dlab: first.kind === 'm0' ? '월차' : first.lab, sr, vl: '현재 계획', lab: '',
        rows: ls.map((l) => { const v = lineSum(last, l, ds), s = SRm && SRm[l] != null ? SRm[l] : null; return { n: l, v, sr: s, sd: s != null ? Math.round(v - s) : null, d: CH.length > 1 ? Math.round(v - lineSum(first, l, ds)) : null, tip: `${l} 현재 ${n0(v)}톤${s != null ? ` · 판생 계획 ${n0(s)}톤` : ''}${CH.length > 1 ? ` · ${first.lab} ${n0(lineSum(first, l, ds))}톤` : ''}` }; }) }); };
    return `<div class="two">${['G', 'C'].filter((p) => UI.inScope(p)).map(one).join('')}</div>`;
  }

  /* ── 날짜 머리(생산주 · 날짜) ── */
  function dayHead(ds, WK) {
    const n = ds.length, ti = ds.indexOf(today);
    return `<div class="hd2" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${WK.map(([a, b]) => `<span class="wh" style="grid-column:${a + 1}/${b + 2}">${wkLab(ds, a, b)}</span>`).join('')}`
      + ds.map((d, i) => `<span class="dh${i === ti ? ' td' : red(d) ? ' we' : ''}" style="grid-row:2;grid-column:${i + 1}" title="${md(d)}(${WDN[wd(d)]})">${+d.slice(8)}</span>`).join('') + '</div>';
  }
  /* 띠 하나: cells[i] = { parts: [[색, 톤, 실적?]], tip }, evs = [[시작, 끝, 글, 종류]], 주 합 */
  function lane(ds, WK, cells, evs, mx, top) {
    const n = ds.length, ti = ds.indexOf(today), wsI = new Set(WK.map((w) => w[0]));
    let h = `<div class="ln${top ? ' tp' : ''}" style="grid-template-columns:repeat(${n},minmax(0,1fr))">`;
    cells.forEach((c, i) => {
      const bars = c.parts.filter((p) => p[1] >= 0.5).map((p) => `<i class="${p[2] ? '' : 'p'}" style="height:calc((100% - 2px) * ${(p[1] / mx).toFixed(4)});background:${p[0]}"></i>`).join('');
      h += `<div class="dc${wsI.has(i) && i ? ' ws' : ''}${i === ti ? ' td' : ''}" style="grid-row:1;grid-column:${i + 1}"${c.tip ? ` title="${esc(c.tip)}"` : ''}>${bars}</div>`;
    });
    for (const [a, b, t, k] of evs) h += `<span class="ev ${k}" style="grid-row:1;grid-column:${a + 1}/${b + 2}" title="${esc(`${md(ds[a])}${b > a ? '~' + md(ds[b]) : ''} ${t}`)}">${esc(t)}</span>`;
    h += WK.map(([a, b]) => { const s = cells.slice(a, b + 1).reduce((q, c) => q + c.sum, 0); return `<span class="ws2${s ? '' : ' z'}" style="grid-row:2;grid-column:${a + 1}/${b + 2}${a ? '' : ';border-left:0'}">${s ? n0(s) : '–'}</span>`; }).join('');
    return h + '</div>';
  }
  const runs = (n, key) => { const out = []; for (let i = 0; i < n; i++) { const k = key(i); if (!k) continue; let j = i; while (j + 1 < n && key(j + 1) === k) j++; out.push([i, j, k]); i = j; } return out; };
  const stopLab = (k, a, b, ds) => { const n = b - a + 1; return n >= 4 ? (ds[b] < today ? `${k} ${n}일` : `${k} ${md(ds[b])}까지`) : n >= 2 ? `${k} ${n}일` : k; };

  /* ── 라인별 그림(시안 m6) ── */
  function viewFig(mon) {
    const ds = daysOf(mon), CH = chain(mon), V = CH[CH.length - 1], WK = weeks(ds), M = +mon.slice(5);
    const PL = ['G', 'C'].filter((p) => UI.inScope(p));
    const C = {}; for (const p of PL) for (const l of LINES[p]) C[l] = ds.map((d) => V.get(l, d));
    const mx = {}; for (const p of PL) mx[p] = Math.max(1, ...LINES[p].flatMap((l) => C[l].map(cellT)));
    let g = `<span></span>${dayHead(ds, WK)}`;
    PL.forEach((p, pi) => LINES[p].forEach((l, li) => {
      const cells = C[l].map((c, i) => {
        const sum = cellT(c), d = ds[i];
        let parts;
        if (p === 'G') { const ks = Object.keys(c.al || {}).filter((f) => c.al[f] >= 0.5).sort((a, b) => c.al[a] - c.al[b]); parts = c.stop ? [] : ks.map((f) => [FC[f] || FC.AL, Math.round(c.al[f]), c.act]); if (!ks.length && sum) parts = [[FC[c.fam] || FC.AL, sum, c.act]]; }
        else parts = sum ? [['var(--kC)', sum, c.act]] : [];
        const tip = `${md(d)}(${WDN[wd(d)]}) ${l} ${c.stop ? c.stop : `${n0(sum)}톤 ${c.act ? '실적' : '계획'}`}${p === 'G' && !c.stop ? Object.entries(c.al || {}).filter(([, v]) => v >= 0.5).map(([f, v]) => ` · ${f} ${n0(v)}`).join('') : ''}${c.mc ? ' · M/C' : ''}`;
        return { parts, sum, tip };
      });
      const evs = runs(ds.length, (i) => C[l][i].stop).map(([a, b, k]) => [a, b, stopLab(k, a, b, ds), 'dnx']);
      ds.forEach((d, i) => { const c = C[l][i]; if (c.stop) return;
        if (p === 'G') { if (c.mc) evs.push([i, i, 'M/C', 'mc']); else if (c.sd) evs.push([i, i, 'S/D', 'mc']); }
        else { const e = OO().cEv(l, d); if (e) evs.push([i, i, e[0], e[0] === 'S/D' ? 'mc' : 'cl']); } });
      g += `<div class="lb${pi && !li ? ' tp' : ''}">${l}</div>${lane(ds, WK, cells, evs, mx[p], pi && !li)}`;
    }));
    const lg = V3.lgd([...(PL.includes('G') ? [['sw', 'AL', 'background:var(--kAL)'], ['sw', 'AZ', 'background:var(--kAZ)'], ['sw', 'MAC', 'background:var(--kMAC)']] : []), ...(PL.includes('C') ? [['sw', '컬러', 'background:var(--kC)']] : []), ['sw', 'M/C · S/D', 'background:var(--mcy)'], ['sw', '정기수리 · 휴지', 'background:var(--stop)']]);
    return linesTiles(CH, ds) + `<section class="card fig"><h2>${M}월 일별 가동계획 <small>톤 · 진한 막대 = 실적 · 연한 막대 = 계획 · 아래 숫자 = 생산주(수~화) 합계</small>${lg}</h2>
<div class="gw"><div class="gn" style="grid-template-rows:auto repeat(${PL.reduce((q, p) => q + LINES[p].length, 0)},minmax(62px,1fr))">${g}</div></div></section>`;
  }

  /* ── 표 · 인쇄(시안 m15): 옛 01 표 그대로(OPT.table) ── */
  function viewTbl(mon) {
    const ds = daysOf(mon), CH = chain(mon), V = CH[CH.length - 1], P = CH.length > 1 ? CH[0] : null, M = +mon.slice(5);
    return linesTiles(CH, ds) + `<section class="card tb"><h2>${M}월 일별 가동계획 <small>톤 · 굵은 숫자 = 실적 · 가동시간 = 시간</small></h2>${OPT.table(ds, V, P, OO())}${OPT.legend(V, P, ds, OO())}</section>`;
  }

  /* ── 그룹별(시안 m14): 옛 grp_plan.js build 와 같은 자료 ── */
  const GM = { 도금수출: '도금수출그룹', 도금국내: '도금판매그룹', 자동차내수: '자동차강판판매그룹', 자동차수출: '자동차강판판매그룹', 자가재: '컬러공장(자가재)' };
  const CGM = { 건재수출: '컬러수출그룹', 가전수출: '컬러수출그룹', 가전내수: '컬러수출그룹', 주문재: '컬러건재판매그룹', 계획재: '컬러건재판매그룹', 수요개발: '수요개발그룹' };
  const GS = (g) => ({ '컬러공장(자가재)': '자가재', 자동차강판판매그룹: '자동차', 자동차부품개발그룹: '자동차', 컬러건재판매그룹: '컬러건재' }[g] || String(g).replace(/그룹$/, ''));
  function prepGrp(F) {
    const L = F['latest.plan'], W = F.integrated, out = [];
    for (const x of ((L && L.result) || {}).dest || []) { const [d, ln, gr, dep, dst, , , t] = x; if (!(+t > 0)) continue; out.push({ p: 'G', g: GS(GM[dep] || dep), d, ln, f: FAM(gr), t: +t, a: /생산 완료/.test(dst || '') }); }
    for (const c of (W && W.color) || []) for (const r of c.rows || []) { if (!(+r[5] > 0)) continue; out.push({ p: 'C', g: GS(CGM[r[0]] || r[0] || '그룹 미상'), d: c.d, ln: c.l, f: 'C', t: +r[5], a: !!c.act }); }
    return out;
  }
  function grpData(mon) {
    const ds = daysOf(mon), out = {};
    for (const p of ['G', 'C']) {
      if (!UI.inScope(p)) continue;
      const rows = GR.filter((r) => r.p === p && r.d.slice(0, 7) === mon), m = {};
      for (const r of rows) { const x = (m[r.g] = m[r.g] || { g: r.g, t: 0, a: 0, ad: '', day: ds.map(() => ({ t: 0, a: 0, f: {} })) }), i = +r.d.slice(8) - 1, c = x.day[i];
        x.t += r.t; c.t += r.t; c.f[r.f] = (c.f[r.f] || 0) + r.t; if (r.a) { x.a += r.t; c.a += r.t; if (r.d > x.ad) x.ad = r.d; } }
      out[p] = Object.values(m).sort((a, b) => b.t - a.t);
    }
    return { ds, out };
  }
  function grpTiles(mon, D) {
    const SRm = G.SR && G.SR.m === mon && Object.keys(G.SR.v).length ? G.SR.v : null;
    return `<div class="two">${Object.entries(D.out).map(([p, L]) => { const now = L.reduce((q, x) => q + x.t, 0), act = L.reduce((q, x) => q + x.a, 0), ad = L.reduce((q, x) => (x.ad > q ? x.ad : q), '');
      const sr = SRm && LINES[p].every((l) => SRm[l] != null) ? LINES[p].reduce((q, l) => q + SRm[l], 0) : null;
      return tile(p, { now, act: act >= 0.5 ? act : null, ad: ad ? `${md(ad)}까지` : '', sr, vl: '월 계획', lab: '', cols: ['월 계획', ad ? `실적 ${md(ad)}` : '실적'],
        rows: L.map((x) => ({ n: x.g, v: x.t, a: x.a, y: x.a >= 0.5 ? n0(x.a) : '–', tip: `${x.g} 월 계획 ${n0(x.t)}톤 · 실적 ${n0(x.a)}톤` })) }); }).join('')}</div>`;
  }
  function viewGrp(mon) {
    const D = grpData(mon), ds = D.ds, WK = weeks(ds), M = +mon.slice(5);
    const all = Object.values(D.out).flat(), mx = Math.max(1, ...all.flatMap((x) => x.day.map((c) => c.t)));
    let g = `<span></span>${dayHead(ds, WK)}`, n = 0;
    Object.entries(D.out).forEach(([p, L], pi) => L.forEach((x, li) => {
      const cells = x.day.map((c, i) => {
        const past = c.a >= 0.5 && c.a >= c.t - 0.5, ks = Object.keys(c.f).filter((f) => c.f[f] >= 0.5).sort((a, b) => c.f[a] - c.f[b]);
        return { sum: Math.round(c.t), parts: ks.map((f) => [p === 'G' ? FC[f] : 'var(--kC)', c.f[f], past]),
          tip: c.t >= 0.5 ? `${md(ds[i])}(${WDN[wd(ds[i])]}) ${x.g} ${n0(c.t)}톤 ${past ? '실적' : '계획'}${p === 'G' ? ks.map((f) => ` · ${f} ${n0(c.f[f])}`).join('') : ''}` : '' };
      });
      g += `<div class="lb ${p === 'G' ? 'dgc' : 'ccc'}${pi && !li ? ' tp' : ''}">${esc(x.g)}<small>${n0(x.t)}톤</small></div>${lane(ds, WK, cells, [], mx, pi && !li)}`; n++;
    }));
    const PL = Object.keys(D.out);
    const lg = V3.lgd([...(PL.includes('G') ? [['sw', 'AL', 'background:var(--kAL)'], ['sw', 'AZ', 'background:var(--kAZ)'], ['sw', 'MAC', 'background:var(--kMAC)']] : []), ...(PL.includes('C') ? [['sw', '컬러', 'background:var(--kC)']] : [])]);
    return grpTiles(mon, D) + `<section class="card fig"><h2>${M}월 그룹별 일별 생산계획 <small>톤 · 모든 그룹 같은 눈금 · 진한 막대 = 실적 · 아래 숫자 = 생산주(수~화) 합계</small>${lg}</h2>
<div class="gw"><div class="gn grp" style="grid-template-rows:auto repeat(${n},minmax(64px,1fr))">${g || '<p class="err">계획 없음</p>'}</div></div></section>`;
  }
  function viewGrpTbl(mon) {
    const D = grpData(mon), ds = D.ds, M = +mon.slice(5), ti = ds.indexOf(today);
    let h = `<colgroup><col style="width:84px">${ds.map(() => "<col>").join("")}<col style="width:60px"></colgroup><thead><tr><th>그룹</th>${ds.map((d, i) => `<th class="${i === ti ? 'tdy' : red(d) ? 'we' : ''}">${+d.slice(8)}</th>`).join('')}<th>계</th></tr></thead><tbody>`;
    for (const [p, L] of Object.entries(D.out)) {
      const day = ds.map(() => 0);
      for (const x of L) { h += `<tr class="${p === 'C' ? 'cc' : ''}"><th class="g" style="color:var(--${p === 'G' ? 'dg' : 'cc'})">${esc(x.g)}</th>${x.day.map((c, i) => { const v = Math.round(c.t); day[i] += v; return v ? `<td class="v${c.a >= 0.5 ? ' a' : ''}">${n0(v)}</td>` : '<td></td>'; }).join('')}<td class="tot">${n0(x.t)}</td></tr>`; }
      h += `<tr class="sum"><th class="g">${PN[p]} 합계</th>${day.map((v) => `<td>${v ? n0(v) : ''}</td>`).join('')}<td class="tot">${n0(L.reduce((q, x) => q + x.t, 0))}</td></tr>`;
    }
    return grpTiles(mon, D) + `<section class="card tb"><h2>${M}월 그룹별 일별 생산계획 <small>톤 · 굵은 숫자 = 실적</small></h2><div class="gk-wrap"><table class="gt">${h}</tbody></table></div></section>`;
  }

  /* ── 라인 부하(시안 m16): 옛 ct_plan.js prep · loadView 와 같은 식 ── */
  function prepLoad(F) {
    const LG = LINES.G, L = (F['latest.plan'] || {}).result || {}, I = F.integrated || {}, P = F.portal || {};
    const asOf = P.asOf || (L.replan || {}).t0 || CT.today(), td = CT.today();
    const cell = {}, C = (k) => (cell[k] = cell[k] || { t: 0, act: false, down: 0 });
    for (const r of L.rows || []) { const c = C(`${r[1]}|${r[0]}`); c.t += +r[4] || 0; if (r[0] <= asOf) c.act = true; }
    const capG = {};
    for (const c0 of L.cal || []) { const k = `${c0.line}|${c0.date}`, c = C(k); capG[k] = c0.cap; if (c0.blackout > 0.5) c.down += c0.blackout; }
    for (const x of I.color || []) { const c = C(`${x.l}|${x.d}`); c.min = (c.min || 0) + (+x.min || 0); for (const t of Object.values(x.g || {})) c.t += t; if (x.act) c.act = true; }
    for (const [d, l, , m] of I.colorDown || []) { const c = C(`${l}|${d}`); c.down += +m || 0; }
    const tph = {};
    for (const x of P.lines || []) { tph[x.line] = x.tph; for (const [d, t] of x.days || []) { if (d >= td) continue; const c = C(`${x.line}|${d}`); if (!c.act && (+t || 0) > 0.5) c.t = +t; c.act = true; } }
    const avail = (l, d) => { const c = cell[`${l}|${d}`] || {}; if (LG.includes(l)) { const m = capG[`${l}|${d}`]; return m == null ? null : Math.max(0, m - (c.down || 0)); } return Math.max(0, 1440 - Math.min(1440, c.down || 0)); };
    const used = (l, d) => { const c = cell[`${l}|${d}`] || {}; return LG.includes(l) ? (tph[l] ? (c.t || 0) / tph[l] * 60 : null) : (c.min || 0); };
    let OM = { all: [] }; try { OM = CT.orders(F); } catch (e) { console.warn('주문', e); }
    const hz = { G: [...(L.rows || []).map((r) => r[0]), ...(L.cal || []).map((c) => c.date)].sort().pop() || '', C: (I.color || []).map((x) => x.d).sort().pop() || '' };
    return { today: td, cell, avail, used, tph, hz, OM };
  }
  function loadData() {
    const LG = LINES.G, LS = [...(UI.inScope('G') ? LG : []), ...(UI.inScope('C') ? LINES.C : [])], m0 = X.today.slice(0, 7), addD = CT.addD;
    const lastD = [X.hz.G, X.hz.C].filter(Boolean).sort().pop() || addD(X.today, 55);
    const months = []; for (let m = m0; m <= lastD.slice(0, 7) && months.length < 4; m = addD(m + '-01', 32).slice(0, 7)) months.push(m);
    const mEnd = (m) => addD(addD(m + '-01', 32).slice(0, 7) + '-01', -1);
    const calc = (l, ds) => {
      let need = 0, av = 0, us = 0, ok = true, n = 0, nOut = 0;
      const h = X.hz[LG.includes(l) ? 'G' : 'C'];
      for (const d of ds) { if (d < X.today) continue; n++; if (h && d > h) { nOut++; continue; } need += (X.cell[`${l}|${d}`] || {}).t || 0; const a = X.avail(l, d), u = X.used(l, d); if (a == null || u == null) { if (((X.cell[`${l}|${d}`] || {}).t || 0) > 0.5) ok = false; continue; } av += a; us += u; }
      const r = ok && av > 0 ? us / av : null;
      return { need, r, n, out: n > 0 && nOut === n, idle: n > 0 && nOut < n && av <= 0 && need < 0.5, cap: r ? need / r : (ok && av > 0 && LG.includes(l) && X.tph[l] ? av / 60 * X.tph[l] : null) };
    };
    return { LS, months: months.map((m) => {
      const e = mEnd(m), s0 = m + '-01', wk = [];
      for (let a = s0; a <= e;) { let b = addD(CT.wed(addD(a, 7)), -1); if (b > e) b = e; if (b >= X.today) wk.push([a < X.today ? X.today : a, b]); a = addD(b, 1); }
      const R = LS.map((l) => {
        const w = wk.map(([a, b]) => { const ds = []; for (let d = a; d <= b; d = addD(d, 1)) ds.push(d); return Object.assign({ a, b }, calc(l, ds)); });
        const need = w.reduce((x, y) => x + y.need, 0), capOk = w.every((x) => x.out || x.idle || x.cap != null || x.need < 0.5), out = w.every((x) => x.out);
        const cap = capOk ? w.reduce((x, y) => x + (y.cap || 0), 0) : null;
        const over = w.reduce((x, y) => x + (y.cap != null ? Math.max(0, y.need - y.cap) : 0), 0);
        const from = m === m0 ? X.today : s0;
        const aff = X.OM.all.filter((o) => !o.closed && o.line === l && o.risk === '위험' && o.needProd && o.needProd >= from && o.needProd <= e);
        return { l, m, w, need, cap, over, aff: aff.length, out };
      });
      return { m, from: m === m0 ? X.today : s0, e, R };
    }) };
  }
  function viewLoad() {
    const LD = loadData(), LG = LINES.G, ov = (r) => r != null && r > 1.005;
    const kp = LD.months.map((M) => {
      const part = (p) => { const R = M.R.filter((x) => LINES[p].includes(x.l)); if (!R.length) return null; const ok = R.filter((x) => !x.out && x.cap);
        if (!ok.length) return `<div><b>–</b><span>${R.every((x) => x.out) ? `${PN[p]} 계획 범위 밖` : `${PN[p]} 계획 없음`}</span></div>`;
        const nd = ok.reduce((q, x) => q + x.need, 0), cp = ok.reduce((q, x) => q + x.cap, 0), r = nd / cp;
        return `<div><span class="pn">${PN[p]} 부하율</span><b style="color:var(--${p === 'G' ? 'dg' : 'cc'})"${ov(r) ? ' class="red"' : ''}>${Math.round(r * 100)}<small>%</small></b>${nd - cp >= 0.5 ? `<span class="ov">초과 ${n0(nd - cp)}톤</span>` : `<span>여유 ${n0(Math.max(0, cp - nd))}톤</span>`}</div>`; };
      return `<div class="k"><div class="t">${+M.m.slice(5)}월<small>${md(M.from)}~${md(M.e)}</small></div><div class="r2">${[part('G'), part('C')].filter(Boolean).join('')}</div></div>`;
    }).join('');
    const nM = LD.months.length;
    let g = '<span></span>' + LD.months.map((M) => `<div class="mh">${+M.m.slice(5)}월<small>${md(M.from)}~${md(M.e)}</small></div>`).join('');
    LD.LS.forEach((l, li) => {
      const sep = li && LG.includes(LD.LS[li - 1]) && !LG.includes(l) ? ' sep' : '', isG = LG.includes(l);
      g += `<div class="lr${sep}" style="color:var(--${isG ? 'dg' : 'cc'})">${l}</div>`;
      for (const M of LD.months) {
        const x = M.R.find((y) => y.l === l), r = x.cap ? x.need / x.cap : null;
        if (x.out) { g += `<div class="lc${sep}"><div class="band out">계획 범위 밖 · ${isG ? '도금 재계획' : '컬러 계획'}은 ${md(X.hz[isG ? 'G' : 'C'])}까지</div></div>`; continue; }
        if (x.w.every((w) => w.idle || w.out)) { g += `<div class="lc${sep}"><div class="band dnx">정비 · 휴지</div></div>`; continue; }
        const col = isG ? 'var(--dg)' : 'var(--cc)', S = 1.15;
        const tip = `${l} ${+M.m.slice(5)}월 계획 ${n0(x.need)}톤 · 생산가능량 ${x.cap ? n0(x.cap) + '톤' : '–'} · 주별 초과 합 ${n0(x.over)}톤 · 해당 주문 ${x.aff}건`;
        const wb = x.w.map((w) => { const nn = w.out || w.idle || w.r == null || w.r < 0.005;
          return `<div class="w${nn ? ' nn' : ''}" title="${esc(`${md(w.a)}~${md(w.b)} 계획 ${n0(w.need)}톤${w.cap ? ` / 생산가능량 ${n0(w.cap)}톤 · 부하율 ${Math.round(w.need / w.cap * 100)}%${w.need - w.cap >= 0.5 ? ` · 초과 ${n0(w.need - w.cap)}톤` : ''}` : ''}`)}">${nn ? '<i></i>' : `<i style="height:${(Math.min(w.r, S) / S * 100).toFixed(1)}%;background:${ov(w.r) ? 'var(--bad)' : col};opacity:${ov(w.r) ? 1 : 0.55}"></i>`}</div>`; }).join('');
        const wl = x.w.map((w) => { const nn = w.out || w.idle || w.r == null || w.r < 0.005; return `<span class="${!nn && ov(w.r) ? 'ov' : ''}">${nn ? '–' : Math.round(w.r * 100) + '%'}</span>`; }).join('');
        // 12/15 '기준선이 뭐고 넘친 게 얼마인가': % 앞에 '부하율', 옆에 여유 · 초과 톤(월 · 주별), 선 밑에 '생산가능량 n톤', 막대 끝 쪽 '계획 n톤'
        const st = x.cap ? (x.need - x.cap >= 0.5 ? `<span class="ov">초과 ${n0(x.need - x.cap)}톤</span>` : `<span>여유 ${n0(x.cap - x.need)}톤</span>`) : '';
        const wo = x.over >= 0.5 ? `<span class="ov">주별 초과 ${n0(x.over)}톤</span>` : '';
        g += `<div class="lc${sep}" title="${esc(tip)}"><div class="hd"><span class="pn">부하율</span><b style="color:${ov(r) ? 'var(--bad)' : col}">${r == null ? '–' : Math.round(r * 100)}<small>%</small></b>${st}${wo}</div>
<div class="mb"><i style="width:${r == null ? 0 : (Math.min(r, S) / S * 100).toFixed(1)}%;background:${ov(r) ? 'var(--bad)' : col}"></i><span class="cap" style="left:${(100 / S).toFixed(1)}%"></span></div>
<div class="ml2"><span>계획 <b>${n0(x.need)}</b></span><span class="cl">생산가능량 <b>${x.cap ? n0(x.cap) : '–'}</b></span></div>
<div class="wb">${wb}<span class="line" style="bottom:${(100 / S).toFixed(1)}%"></span></div><div class="wl">${wl}</div></div>`;
      }
    });
    const lg = V3.lgd([['sw', '생산가능량 초과', 'background:var(--bad)'], ['dsh', '주별 생산가능량(100%)'], ['hz', '정비 · 휴지 · 물량 없음']]);
    return `<div class="kp" style="grid-template-columns:repeat(${nM},minmax(0,1fr))">${kp}</div><section class="card ldc"><h2>라인별 부하율 <small>톤 · 부하율 = 계획 ÷ 생산가능량 · 위 막대 = 월 · 아래 작은 막대와 % = 주별(수~화)</small>${lg}</h2>
<div class="lg2" style="grid-template-columns:84px repeat(${nM},minmax(0,1fr))">${g}</div></section>`;
  }

  /* ── 그리기 ── */
  function render() {
    const m = document.getElementById('ct-main');
    if (!G) { m.innerHTML = '<div class="err">계획 자료가 아직 없습니다 — 다음 2시간 갱신 때 만들어집니다.</div>'; return; }
    if (MI >= G.ms.length) MI = 0;
    const mon = G.ms[MI];
    const segM = VW === 2 ? '' : V3.seg(G.ms.map((x) => `${+x.slice(5)}월`), MI, 'mi');
    const r = VW === 1 ? `<button type="button" class="pr" id="pl-print">인쇄</button>${GV ? '<a href="grp_plan.html" title="그룹마다 목적지 · 강종 · 품명별 달력">목적지 상세</a>' : '<a href="gyehoek.html" title="칸을 누르면 가동 상세 · 월차 · 조정 판 비교">칸 상세</a>'}` : VW === 2 ? '<a href="ct_plan.html#load" title="라인 · 달별 해당 주문 목록">해당 주문</a>' : '';
    V3.top(`<h1>계획</h1>${V3.tabs(['가동계획', '판매계획'], 0, 'tab')}${segM}${V3.seg(['라인별', '그룹별'], GV, 'gv')}${V3.seg(['그림', '표 · 인쇄', '라인 부하'], VW, 'vw')}<div class="r">${G.at ? `<span>현재 계획 <b style="color:var(--ink)">${mdA(G.at)}</b></span>` : ''}${r}</div>`);
    const pb = document.getElementById('pl-print'); if (pb) pb.onclick = () => window.print();
    document.title = VW === 2 ? '라인 부하' : `${+mon.slice(5)}월 ${GV ? '그룹별 ' : ''}가동계획`;
    m.classList.toggle('tbv', VW === 1);
    m.innerHTML = VW === 2 ? viewLoad() : GV ? (VW === 1 ? viewGrpTbl(mon) : viewGrp(mon)) : VW === 1 ? viewTbl(mon) : viewFig(mon);
    if (VW === 1 && !GV) requestAnimationFrame(() => OPT.snap());
  }
  CT.boot(['integrated.enc.json', 'latest.plan.enc.json', 'color_actual.enc.json', 'plating_actual.enc.json', 'suju.enc.json', 'gyehoek_hist.enc.json', 'portal.enc.json', 'cg_order_progress.enc.json', 'cc_order_progress.enc.json', 'cg_calendar.enc.json'], (F) => {
    try { G = prepG(F); } catch (e) { console.error(e); G = null; }
    if (G) { GR = prepGrp(F); X = prepLoad(F); }
    render();
  });
})();
