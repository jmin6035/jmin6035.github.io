/* 생산 일정 시뮬레이션(12/21 사용자 '계약번호-행번 넣으면 소재가 언제 들어와서 자가재가 언제 붙고 컬러가 이때 된다 — 가동계획과 상관없이 단독 툴, 캘린더 한 장').
   자료: capcalc.enc.json(생산 가능일 계산과 같은 라인 · t/hr · 전환 휴지 · 도금 휴지) + sched.enc.json(gadong-plan tools/sched_data.py:
     컬러 계약 → 자가재 도금 계약(A1 발주) → 소재 발주(POSCO · 외부 · 수입, 인도기한 · 선박 입고 · 포스코 진행 공정), 도금 진도율).
   일정 = 라인마다 하루 24시간(도금 = − 설비정지 · 비강종 더미, 직접 넣은 휴지 · S/D 뺌)에 순서대로 채움. 도금 먼저 → 도금 끝난 다음 날부터 그 자가재로 컬러.
   추천 순서 = 넣을 수 있는(소재가 들어온) 일 가운데 규칙(납기 우선 · 전환 최소 · 소재 도착순)으로 하나씩. 고정(순서 · 날짜) · 조건(이후 시작 · 납기)은 지킴.
   판 저장 = Supabase cgl_capcalc(skey 'sch:…', 분석 암호로 암호화) — 같은 판을 다시 저장하면 새 판(앞 판과 비교). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const C = window.CCE;
  const PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR');
  const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const WD = '일월화수목금토';
  const addD = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const dIdx = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);   // a → b 며칠
  const md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '-');
  const wd = (d) => WD[new Date(d + 'T00:00:00Z').getUTCDay()];
  const TODAY = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);   // MES 일자(07시 기준)
  const CGL = ['1CGL', '2CGL'], CCL = ['1CCL', '2CCL', '3CCL', '4CCL'], LNO = { '1CCL': '1CCL', '2CCL': '2CCL', '3CCL': '3CCL', '4CCL': '4CCL', '1CGL': '1CGL', '2CGL': '2CGL' };
  const isCG = (l) => /CGL$/.test(l);
  const fam = (it) => (/^AL/.test(it || '') ? 'AL' : it || '');
  let NDAY = 14, ZM = 'auto'; const RULES = { due: '납기 우선', chg: '전환 최소', mat: '소재입고순' };
  const MCLS = { POSCO: 'po', 외부: 'ex', 수입: 'im' };

  let MISS = [], CUTS = [];   // MISS = 주문을 못 찾은 번호 · CUTS = 일부 생산돼 잔량만 편성한 것
  let DONE = [], LINKF = null;   // DONE = 넣은 주문 가운데 이미 생산이 끝난 것(일정에서 뺌) · LINKF = 주문진도 확인(rn 화면이 넣어 줌): (공정, 계약) → { done, pg }
  let HOLD = [];   // 넣은 컬러 주문 가운데 자가재 도금 계약을 안 넣은 것 — 일정에서 빼고 따로 알림(12/28 사용자 '내가 넣은 계약번호-행번만 가지고 짜야지')
  let B = null, S = null, PW = '', ST = fresh(), J = {}, R = null, V0 = TODAY, SEL = '', EDL = '', SAVES = [], CUR = { key: '', vers: [], vi: 0 }, CMP = null, DIRTY = 0, NOTE = '', SELD = null;
  function fresh() { return { texts: [], seq: {}, lock: {}, fix: {}, after: {}, due: {}, line: {}, stops: {}, del: [], hist: [], rule: 'due', start: TODAY }; }
  const log = (what) => { ST.hist.unshift({ at: new Date().toISOString(), what }); ST.hist = ST.hist.slice(0, 60); DIRTY++; };

  /* ── 붙여 넣은 계약 → 일(job): 컬러 계약이면 이어진 자가재 도금 계약을 자동으로 붙임 */
  function build() {
    J = {}; NOTE = ''; HOLD = []; DONE = []; MISS = []; CUTS = [];
    const T0 = ST.texts.filter((t) => t.trim()); if (!T0.length) return;
    const p = { rows: [] }; let err = ''; T0.forEach((t) => { const q = C.parse(t, 'cc'); if (q.err) err = q.err; else { p.rows.push(...q.rows); (q.bad || []).forEach((k) => { const m = k.match(/^([^-]+)-?(.*)$/); MISS.push({ con: m[1], ln: m[2] }); }); } });   // 12/22: 넣은 묶음마다 따로 읽음 — 한데 이어 읽으면 kg 표와 톤 표가 섞여 톤이 1,000배로 바뀜
    if (!p.rows.length) { NOTE = err; return; }
    const rows = [], seen = new Set();
    p.rows.forEach((o) => { if (seen.has(o.key) || ST.del.includes(o.key)) return; seen.add(o.key); o.src = 'in'; rows.push(o); });
    const kidsOf = {}, GR = S.grem || {};
    rows.forEach((o) => {
      const gk0 = `${o.con}|${o.ln}`, K = LINKF ? LINKF(o.proc, `${o.con}-${o.ln}`) : null, seen0 = o.mesX || S.cx[gk0] || S.gx[gk0];
      if (K && !seen0 && !K.has) { if (!(o.thk > 0 && o.wdt > 0) || (o.filled || []).includes('두께')) o.miss = true; return; }
      o.fin = !!(K && K.done); if (K && K.im) o.im = 1;
      if (!o.fin && K && K.rem != null && K.rem < o.t - 0.5) { o.tIn = o.t; o.t = K.rem; }   // 12/28 검수: 일부 생산된 주문은 잔량만 편성
      if (o.proc === 'cg' || o.fin) return;
      const c = S.cx[`${o.con}|${o.ln}`]; o.cx = c || null;
      const alt = (K ? K.pg : []).filter((k) => k !== o.key && !ST.del.includes(k)), own = c && c.pg && !/매치 완료|소재 있음|생산 종료/.test(c.cst || '') && !(GR[c.pg] != null && GR[c.pg] <= 0.5) ? c.pg.replace('|', '-') : '';
      const cand = [...new Set([own === o.key ? own : '', ...alt, own])].filter((k) => k && !ST.del.includes(k)); if (!cand.length) return;   // 연속 계약 → 소재가 잡힌 도금 계약(같은 규격 포함) → 주문진도의 도금 계약
      const k = cand.find((x) => rows.some((r) => r.key === x)) || cand[0]; o.pgs = cand; (kidsOf[k] || (kidsOf[k] = [])).push(o);   // 12/24: 도금이 이미 끝난 계약(남은 도금 생산 0)은 붙이지 않음
    });
    Object.entries(kidsOf).forEach(([k, kids]) => {
      let g = rows.find((r) => r.key === k && r.proc === 'cg');
      if (!g && !ST.autoPg && !rows.some((r) => r.key === k)) { kids.forEach((x) => { x.noPg = k; }); return; }   // 넣지 않은 도금 계약은 스스로 붙이지 않음('연결분 포함'을 고를 때만). 연속 계약(같은 계약번호-행번)은 넣은 주문의 도금 공정이라 그대로
      if (!g) {
        const gk = rows.some((r) => r.key === k) ? `${k}·도금` : k; if (ST.del.includes(gk)) return;   // 12/24: 연속 계약(컬러 계약 = 도금 계약)은 도금 공정을 따로 한 줄로
        const [con, ln] = k.split('-'), rm = GR[`${con}|${ln}`], t = Math.min(kids.reduce((s, x) => s + x.t, 0), rm != null ? rm : Infinity);   // 도금은 남은 생산량까지만
        g = { con, ln, qv: t, qvKg: false, pre: [], tline: '', auto: true, src: 'auto' }; C.fill(g); g.t = t; g.key = gk;
        if (!(g.thk > 0 && g.wdt > 0)) { const P = (S.gx[`${con}|${ln}`] || { po: [] }).po.map((x) => S.po[x]).find((x) => x && x.thk); if (P) { g.thk = P.thk; g.wdt = P.wdt; } }
        if (!(g.thk > 0 && g.wdt > 0)) return;   // 두께 · 폭을 못 찾은 도금 계약 = 잇지 않음(컬러는 자기 소재로)
        rows.push(g);
      }
      g.kids = kids.map((x) => x.key); kids.forEach((x) => { x.pgKey = g.key; });
    });
    rows.filter((o) => o.miss).forEach((o) => { MISS.push(o); rows.splice(rows.indexOf(o), 1); });
    rows.forEach((o, i) => { o.id = i; });
    C.assign(rows);
    rows.forEach((o) => {
      const L = ST.line[o.key]; if (L && o.cands.includes(L)) o.line = L;
      const gk = `${o.con}|${o.ln}`;
      o.dueMes = (o.proc === 'cg' ? (S.gx[gk] || {}).due : (o.cx || {}).due) || '';
      if (o.fin) { o.due = o.dueMes; DONE.push(o); return; }
      if (o.tIn) CUTS.push(o);
      if (o.noPg) { o.due = o.dueMes; HOLD.push(o); return; }
      o.pos = (o.proc === 'cg' ? (S.gx[gk] || {}).po : o.pgKey ? [] : (o.cx || {}).po) || [];
      J[o.key] = o;
    });
    if (ST.part) Object.values(J).forEach((o) => {   // 입고분 먼저 생산: 덜 들어온 톤만 입고일 뒤로, 나머지는 따로 떼어 바로 편성(컬러가 이어진 도금 계약은 나누지 않음)
      if (o.proc !== 'cg' || o.kids) return;
      const seenP = new Set(), pend = matOf(o).L.filter((z) => !z.done && !seenP.has(z.id) && seenP.add(z.id)).reduce((a, z) => a + z.t, 0);
      if (!(pend > 0.5 && pend < o.t - 0.5)) return;
      const a = Object.assign({}, o, { key: o.key + '~a', t: o.t - pend, matIn: true, part: 'a', base: o.key, id: Object.keys(J).length + 1000 });
      const L = ST.line[a.key]; if (L && o.cands.includes(L)) a.line = L;
      o.t = pend; o.part = 'b'; o.base = o.key; J[a.key] = a;
    });
    Object.values(J).forEach((o) => {   // 강종(컬러 = 이어진 도금 계약 강종) · 납기(도금 = 컬러 납기에 맞춰 당김)
      o.steel = o.proc === 'cg' ? o.item : o.pgKey && J[o.pgKey] ? J[o.pgKey].item : (String(o.zn || '').match(/^(AZ|GL|AL|M|ZM|GI)/i) || [''])[0].toUpperCase().replace('GL', 'AZ').replace(/^ZM$|^M$/, 'MAC');
      o.due = ST.due[o.key] || o.dueMes || '';
    });
    Object.values(J).forEach((o) => { if (o.kids) { const kd = o.kids.map((k) => J[k] && J[k].due).filter(Boolean).sort()[0]; o.dueEff = [o.due, kd ? addD(kd, -2) : ''].filter(Boolean).sort()[0] || ''; } else o.dueEff = o.due; });
  }
  /* 소재 입고일: 발주마다 남은 물량이 마지막으로 들어오는 날(입고 끝 = 지금 있음, 지난 날짜 = 오늘로 치고 '지남') */
  function matOf(o) {
    const L = [];
    let d = '';
    const stock = o.proc === 'cg' && (S.gx[`${o.con}|${o.ln}`] || {}).in;   // 이 도금 계약 소재는 이미 다 들어옴(도금 주문진도와 같은 판단)
    o.pos.forEach((id) => {
      const P = S.po[id]; if (!P) return;
      if (stock || o.matIn || P.done || !P.arr.length) { L.push({ id, P, done: true }); return; }
      const dz = P.arr.filter((z) => z[0]); if (!dz.length) { L.push({ id, P, done: true, nd: true }); return; }
      const last = dz.reduce((a, z) => (z[0] > a[0] ? z : a), dz[0]);
      const late = last[0] < ST.start;
      L.push({ id, P, d: last[0], t: P.arr.reduce((s, z) => s + z[1], 0), stage: last[2], how: last[4], ship: last[3], late });
      const eff = late ? ST.start : last[0];
      if (eff > d) d = eff;
    });
    return { d, L };
  }

  /* ── 일정 계산 */
  let RC = null, RCAT = '', CURFAM = '', CURK = '', RCSTS = new Set();   // 가동 일정(runcal) — 라인|날짜 → { h 가동시간, f 강종별 톤, m 표시 }
  const rcOf = (l, i) => (RC && ST.useCal !== false ? RC[`${l}|${addD(ST.start, i)}`] : null);
  const stsPart = (e) => { if (!e || !e.s) return 0; const q = e.q ? Object.values(e.q).reduce((a, v) => a + v, 0) : 0, t = e.t || Object.values(e.f || {}).reduce((a, v) => a + v, 0); return q && t ? Math.min(1, q / t) : 1; };   // 그날 생산량 가운데 AL-STS(임가공 + 직판) 몫(1/28 직판 200 / 1,000 = 0.2)
  /* 12/28 사용자 '계약번호-행번 넣을 때 임가공이나 AL-STS 는 자동으로 그 날짜에 깔리게, 나머지는 그 날짜 피해서': 고정일(임가공 · 직판)마다 정해진 톤만큼 따로 깐다.
     고정 톤을 넘는 AL-STS 는 마지막 고정일이 있는 달의 다음 달부터(CURK = 'over'). 고정 줄에서는 1톤 = 1분으로 세어 그날 톤을 정확히 맞춤 */
  const kindOf = (o) => (o.im ? '임가공' : '직판'), isSts = (l, o) => o.proc === 'cg' && o.item === 'AL-STS' && ST.useCal !== false && [...RCSTS].some((k) => k.startsWith(l + '|'));
  const fixT = (e, k) => (e && e.s ? (e.q ? e.q[k] || 0 : e.t || 0) : 0);
  const fixLeft = (l, clk, k) => { let v = 0; for (let i = clk.i; i < clk.i + 400; i++) v += Math.max(0, fixT(rcOf(l, i), k) - (i === clk.i ? clk.u : 0)); return v; };
  const capDay = (l, i) => { const e = rcOf(l, i), h = e && e.h != null ? e.h : 24;
    if (CURK === 'over') { if (`${l}|${addD(ST.start, i).slice(0, 7)}` <= [...RCSTS].filter((k) => k.startsWith(l + '|')).sort().pop()) return 0; } else if (CURK) return fixT(e, CURK);
    if (e && CURFAM && isCG(l) && (CURFAM === 'AL-STS' ? (!e.s && RCSTS.has(`${l}|${addD(ST.start, i).slice(0, 7)}`)) : stsPart(e) >= 0.999)) return 0;   // 특기사항 고정: AL-STS 는 적힌 생산일에만. 그날 톤이 전부 AL-STS 면 다른 강종 못 넣음
    if (e && ST.famWin && CURFAM && isCG(l) && Object.keys(e.f || {}).length && !(e.f[CURFAM] > 0 || (CURFAM === 'AL-STS' && e.f.AL > 0))) return 0;   // 도금 강종 구간 맞춤: 그날 계획 강종이 아니면 못 넣음
    return Math.max(0, C.capOf(l) * h / 24 * (e && isCG(l) && CURFAM && e.s ? (CURFAM === 'AL-STS' ? stsPart(e) : 1 - stsPart(e)) : 1) - (ST.stops[`${l}|${addD(ST.start, i)}`] || 0) * 60); };
  const xOf = (l, c) => { const cp = capDay(l, c.i); return c.i + (cp > 0 ? Math.min(1, c.u / cp) : 1); };
  function advance(l, clk, m, seg) {
    let guard = 0;
    while (m > 1e-6 && guard++ < 4000) {
      const cp = capDay(l, clk.i), av = cp - clk.u;
      if (av <= 1e-6) { clk.i++; clk.u = 0; continue; }
      const tk = Math.min(av, m); if (seg) seg(clk.i, tk); clk.u += tk; m -= tk;
      if (clk.u >= cp - 1e-6 && m > 1e-6) { clk.i++; clk.u = 0; }
    }
  }
  const chMin = (p, x, l) => (p ? C.parts(p, x, l).reduce((s, z) => s + z[1], 0) : 0);
  function earliest(o) {   // 이 일을 시작할 수 있는 가장 이른 날(시작일 기준 며칠째)
    let e = 0, why = '';
    const m = matOf(o); o.mat = m;
    if (m.d) { const k = dIdx(ST.start, m.d); if (k > e) { e = k; why = '소재'; } }
    if (o.pgKey && R.job[o.pgKey]) { const k = R.job[o.pgKey].e.i + 1; if (k > e) { e = k; why = '자가재'; } }
    if (ST.after[o.key]) { const k = dIdx(ST.start, ST.after[o.key]); if (k > e) { e = k; why = '조건'; } }
    const fx = ST.lock[o.key] === '날짜' && ST.fix[o.key] ? dIdx(ST.start, ST.fix[o.key]) : null;
    return { e: Math.max(0, e), why, fx };
  }
  function place(l, st0, o) {   // st = { clk, prev } — 이 일을 줄 끝에 놓음. AL-STS 는 고정일 줄(임가공 · 직판)에 따로
    const E = earliest(o); let st = st0, fk = '';
    if (isSts(l, o)) { const k = kindOf(o), t = trackOf(st0, k), c = t.clk.i < E.e ? { i: E.e, u: 0 } : t.clk; if (fixLeft(l, c, k) >= o.t - 0.5) { st = t; fk = k; } else fk = 'over'; }
    const clk = st.clk, onFix = fk && fk !== 'over';
    let want = E.e, conf = '';
    if (E.fx != null) {
      if (E.e > E.fx) conf = `${E.why === '소재' ? `소재 ${md(o.mat.d)} 입고` : E.why === '자가재' ? `도금 ${md(addD(ST.start, E.e - 1))} 끝` : `${md(ST.after[o.key])} 이후 조건`} · ${md(ST.fix[o.key])} 고정 불가`;
      want = Math.max(E.e, E.fx);
    }
    let idle = 0;
    if (clk.i < want) { idle = want - clk.i - (clk.u > 0 ? 1 : 0); clk.i = want; clk.u = 0; }
    if (E.fx != null && !conf && clk.i > E.fx) conf = `앞 작업이 ${md(addD(ST.start, clk.i))}까지 · ${md(ST.fix[o.key])} 고정 불가`;
    const ch = onFix ? 0 : chMin(st.prev, o, l), run = o.t / C.tph(l, o) * 60, mv = onFix ? o.t : run;
    CURFAM = o.proc === 'cg' ? o.item : ''; CURK = fk;
    advance(l, clk, ch);
    if (capDay(l, clk.i) - clk.u <= 1e-6) { clk.i++; clk.u = 0; }
    const s = { i: clk.i, u: clk.u }, seg = {};
    advance(l, clk, mv, (i, m) => { seg[i] = (seg[i] || 0) + m / mv * o.t; });
    const e = { i: clk.i, u: clk.u }, x0 = xOf(l, s), x1 = xOf(l, e); CURFAM = ''; CURK = '';
    const endD = addD(ST.start, e.u <= 1e-6 && e.i > s.i ? e.i - 1 : e.i), slack = o.due ? dIdx(endD, o.due) : null;
    const r = { l, s, e, x0, x1, seg, ch, run, idle: Math.max(0, idle), E, conf, sD: addD(ST.start, s.i), eD: endD, slack };
    R.job[o.key] = r; st.prev = o;
    return r;
  }
  const trackOf = (st, k) => { const m = st.sub || (st.sub = {}); return m[k] || (m[k] = { clk: { i: 0, u: 0 }, prev: null }); };
  function pick(l, st, rest, pos, lockAt) {
    const lk = rest.find((o) => lockAt[o.key] === pos); if (lk) return lk;
    const clk = st.clk, info = rest.map((o) => ({ o, E: earliest(o) }));
    const fx = info.filter((z) => z.E.fx != null && z.E.fx <= clk.i).sort((a, b) => a.E.fx - b.E.fx)[0]; if (fx) return fx.o;
    let av = info.filter((z) => z.E.e <= clk.i && (z.E.fx == null || z.E.fx <= clk.i));
    if (!av.length) { const m = Math.min(...info.map((z) => Math.max(z.E.e, z.E.fx || 0))); av = info.filter((z) => Math.max(z.E.e, z.E.fx || 0) === m); }
    /* 12/24 사용자 'PVC 하다가 PGS 하다가 이게 뭐고': 납기순으로만 고르면 품명 · 강종이 왔다 갔다 함. 실제 생산(2026년 코일 실적)은 라인 주력 품명(1 · 2CCL PGS, 3CCL PCS, 4CCL PPG)만 사이에 끼우고
       나머지 품명은 한 번에 몰아 만듦(1CCL PVS2 를 다른 품명과 같이 만든 50일 중 끊긴 날 4일) → 방금 한 품명(도금은 강종)이 주력이 아니고, 지금 넣을 수 있는 같은 품명이 남아 있으면 그것부터 끝냄 */
    if (st.prev) { const gk = (o) => (isCG(l) ? fam(o.item) : o.item || ''), g0 = gk(st.prev), base = isCG(l) ? null : (C.BASEP || {})[l]; if (g0 && g0 !== base) { const same = av.filter((z) => gk(z.o) === g0); if (same.length) av = same; } }
    const due = (o) => o.dueEff || '9999-12-31', mat = (z) => z.E.e;
    const cost = (o) => chMin(st.prev, o, l) + (isCG(l) && st.prev && fam(st.prev.item) !== fam(o.item) ? 600 : 0);
    const key = ST.rule === 'mat' ? (a, b) => mat(a) - mat(b) || due(a.o).localeCompare(due(b.o)) || cost(a.o) - cost(b.o)
      : ST.rule === 'chg' ? (a, b) => cost(a.o) - cost(b.o) || due(a.o).localeCompare(due(b.o))
        : (a, b) => due(a.o).localeCompare(due(b.o)) || cost(a.o) - cost(b.o) || b.o.wdt - a.o.wdt;
    return av.sort(key)[0].o;
  }
  function plan(mode) {   // mode: 'reroll' = 고정 빼고 전부 다시 · 'append' = 지금 순서 그대로, 새 일만 뒤에
    R = { job: {}, lines: {} };
    for (const l of [...CGL, ...CCL]) {
      const list = Object.values(J).filter((o) => o.line === l);
      const old = (ST.seq[l] || []).filter((k) => J[k] && J[k].line === l);
      const st = { clk: { i: 0, u: 0 }, prev: null }, out = [];
      let rest;
      const lockAt = {};
      if (mode === 'reroll') { old.forEach((k, i) => { if (ST.lock[k] === '순서') lockAt[k] = i; }); rest = list.slice(); }
      else {
        rest = list.filter((o) => !old.includes(o.key));
        const seq = old.slice();
        if (seq.length && rest.length) {   // 뒤에 이어 붙이기: 새 일이 앞 순서의 빈 날(소재 · 자가재 기다림)에 들어가도 기존 일이 늦어지지 않으면 그 빈 날에 끼움
          const sim = (ks) => { const s2 = { clk: { i: 0, u: 0 }, prev: null }, o2 = {}; ks.forEach((k) => { const r = place(l, s2, J[k]); o2[k] = r; }); return o2; };
          rest.filter((o) => !isSts(l, o)).sort((a, b) => (a.dueEff || '9999').localeCompare(b.dueEff || '9999')).forEach((o) => {
            const base = sim(seq);
            for (let p = 0; p < seq.length; p++) {
              if (!(base[seq[p]].idle > 0) || ST.lock[seq[p]] === '순서') continue;
              const c2 = seq.slice(0, p).concat(o.key, seq.slice(p)), r2 = sim(c2);
              if (seq.every((k) => r2[k].x1 <= base[k].x1 + 1e-6)) { seq.splice(p, 0, o.key); rest = rest.filter((z) => z !== o); break; }
            }
          });
        }
        seq.forEach((k) => { place(l, st, J[k]); out.push(k); });
      }
      const run1 = (A, s1) => { while (A.length) { const o = pick(l, s1, A, out.length, lockAt); place(l, st, o); out.push(o.key); A.splice(A.indexOf(o), 1); } };
      const fxd = rest.filter((o) => isSts(l, o)); run1(rest.filter((o) => !fxd.includes(o)), st); ['임가공', '직판'].forEach((k) => run1(fxd.filter((o) => kindOf(o) === k), trackOf(st, k)));
      if (out.some((k) => isSts(l, J[k]))) out.sort((a, b) => R.job[a].x0 - R.job[b].x0);
      ST.seq[l] = out;
      if (out.length) R.lines[l] = { keys: out, run: out.reduce((s, k) => s + R.job[k].run, 0), ch: out.reduce((s, k) => s + R.job[k].ch, 0), idle: out.reduce((s, k) => s + R.job[k].idle, 0), t: out.reduce((s, k) => s + J[k].t, 0) };
    }
    Object.keys(ST.seq).forEach((l) => { if (!R.lines[l]) delete ST.seq[l]; });
  }

  /* ── 그리기(12/21 다시 구상): 결론 띠 → 한 장 표(날짜 가로 · 라인 세로, 줄마다 입고 / 강종 · 품명 / 생산) → 납기 경과 표
     읽는 법은 하나 — 라인마다 위 = 들어오는 것(소재 업체 · 톤, 컬러는 자가재), 아래 = 만드는 것(그날 톤, 납기 경과분만큼 붉게).
     몇 건을 넣든 줄 수는 라인 수 × 3. 4주를 넘으면 주 단위 칸. 줄 묶음을 입고분별로 바꿔 '이 소재 → 언제 생산'도 같은 표로. */
  const nameOf = (o) => `${o.con}-${o.ln}${o.part === 'a' ? ' (입고분)' : o.part === 'b' ? ' (입고 예정분)' : ''}`;
  const pnB = (o, cls = 'pn') => (o.proc === 'cg' ? '' : `<i class="${cls}">${esc(o.label || o.item || '')}</i>`);
  const steelTxt = (o) => (o.proc === 'cg' ? o.item : o.steel || '');
  const itemTxt = (o) => (o.proc === 'cg' ? o.item : o.label || o.item || '');
  const st1 = (k) => { const r = R.job[k], o = J[k]; return r.slack == null || r.slack >= 0 ? 'n' : o.due < TODAY ? 'p' : 'l'; };   // 이미 납기 경과 = 오늘 기준(시작일 기준이면 아직 안 지난 주문까지 셈 — 12/28 검수)
  const st3 = (k) => { const o = J[k], kd = o.auto ? (o.kids || []).filter((x) => J[x] && R.job[x]) : []; if (!kd.length) return st1(k); const v = kd.map(st1); return v.includes('l') ? 'l' : v.includes('n') ? 'n' : 'p'; };   // 자가재 도금(자동) = 이어진 컬러 주문 판정   // n 납기 내 · l 납기 경과 예상 · p 이미 납기 경과(투입 전)
  const supS = (n) => String(n || '').replace(/\(.*\)/, '');
  let UNIT = 'auto', GMODE = 'line', GSET = false, ADDOPEN = false;
  let FSUP = '', FSTL = '';   // 달력 거르기: 업체 · 강종
  const PAL = ['#b54708', '#6941c6', '#c11574', '#0e7090', '#4d7c0f', '#b42318', '#3538cd', '#9e6a03'];
  function render() {
    plan('append');
    document.querySelector('.sc .add').classList.toggle('fold', Object.keys(J).length > 0 && !ADDOPEN); const ab = $('sc-addtg'); if (ab) { ab.hidden = !Object.keys(J).length; ab.textContent = ADDOPEN ? '닫기' : '+ 주문 추가'; }
    batches();
    $('sc-dirty').hidden = !DIRTY; $('sc-dirty').textContent = `저장 안 한 변경 ${DIRTY}`;
    const js = Object.values(J);
    $('sc-note').innerHTML = NOTE ? `<b>읽지 못함</b> · ${esc(NOTE)}` : js.length ? `<b>${js.filter((o) => !o.auto).length}건</b> · 컬러 ${js.filter((o) => o.proc !== 'cg').length} · 도금 ${js.filter((o) => o.proc === 'cg' && !o.auto).length}${js.some((o) => o.auto) ? ` · 연결 자가재 도금 ${js.filter((o) => o.auto).length}` : ''}${HOLD.length ? ` · 자가재 계약 미입력 ${HOLD.length}건 제외` : ''}${DONE.length ? ` · 생산 완료 ${DONE.length}건 제외` : ''}` : '계약번호-행번 입력 후 <b>편성</b>';
    document.querySelectorAll('#sc-rule button').forEach((b) => b.classList.toggle('on', b.dataset.r === ST.rule));
    const uc = $('sc-usecal'), fw = $('sc-famwin'); if (uc) { uc.checked = ST.useCal !== false; uc.disabled = !RC; fw.checked = !!ST.famWin; fw.disabled = !RC || ST.useCal === false; $('sc-rcat').textContent = RC ? `저장 ${RCAT}` : '저장된 가동 일정 없음'; }
    document.querySelectorAll('#sc-part button').forEach((b) => b.classList.toggle('on', (b.dataset.p === '1') === !!ST.part));
    $('sc-start').value = ST.start;
    if (!EDL || !R.lines[EDL]) EDL = Object.keys(R.lines)[0] || '';
    kpi(); grid(); lateTable(); $('sc-prog').innerHTML = js.length ? prog() : ''; edit();
  }
  const endOf = (pr) => Object.values(J).filter((o) => (pr === 'cg') === (o.proc === 'cg')).map((o) => R.job[o.key].eD).sort().pop() || '';
  function sums() {
    const js = Object.values(J).filter((o) => !o.auto), late = js.filter((o) => st3(o.key) === 'l'), past = js.filter((o) => st3(o.key) === 'p');   // 자가재 도금(자동)은 컬러 주문의 앞 공정이라 건수에서 뺌
    const uq = (a) => new Set(a.map((o) => o.base || o.key)).size, n = uq(js), nl = uq(late), np = uq(past.filter((o) => !late.some((z) => (z.base || z.key) === (o.base || o.key))));
    return { n, t: js.reduce((a, o) => a + o.t, 0), late: nl, lateT: late.reduce((a, o) => a + o.t, 0), past: np, ok: n - nl - np, endG: endOf('cg'), endC: endOf('cc') };
  }
  function kpi() {
    const js = Object.values(J);
    $('sc-sub').textContent = `${md(ST.start)}(${wd(ST.start)}) 시작 · ${RULES[ST.rule]}`;
    $('sc-upd').innerHTML = `<i></i>MES ${esc(S.asOf || '')}`;
    if (!js.length) { $('sc-kpi').innerHTML = ''; return; }
    const m = sums(), pv = CMP && CMP.sum ? CMP.sum : null;
    const dl = (v, f = (x) => x) => (pv && v ? `<em class="${v > 0 ? 'up' : 'dn'}">${v > 0 ? '▲' : '▼'}${f(Math.abs(v))}</em>` : '');
    const tP = (g) => js.filter((o) => (o.proc === 'cg') === g).reduce((a, o) => a + o.t, 0);
    const K = [
      ['투입 주문', `${m.n}<small>건</small>`, `${n0(m.t)}t${js.some((o) => o.auto) ? ` · 자가재 도금 ${js.filter((o) => o.auto).length}건 별도` : ''}`, ''],
      ['도금 생산', `${n0(tP(true))}<small>t</small>`, m.endG ? `${md(m.endG)} 완료` : '', ''],
      ['컬러 생산', `${n0(tP(false))}<small>t</small>`, m.endC ? `${md(m.endC)} 완료` : '', ''],
    ];
    $('sc-kpi').innerHTML = K.map(([l, v, b, c]) => `<div class="${c}"><div class="l">${l}</div><div class="v">${v}</div><div class="b">${esc(b)}</div></div>`).join('');
  }
  function buckets() {
    const last = Math.max(0, ...Object.values(R.job).map((r) => dIdx(ST.start, r.eD))), N = last + 1;
    const u = UNIT === 'auto' ? (N > 28 ? 'w' : 'd') : UNIT, B = [];
    if (u === 'd') for (let i = 0; i < N; i++) B.push({ i0: i, i1: i + 1, d: addD(ST.start, i) });
    else for (let i = 0; i < N;) { const d = addD(ST.start, i), j = Math.min(N, i + 7 - ((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)); B.push({ i0: i, i1: j, d }); i = j; }
    return { u, B, N, at: (i) => B.findIndex((b) => i >= b.i0 && i < b.i1) };
  }
  const tonIn = (k, b) => { let t = 0; const sg = R.job[k].seg; for (let i = b.i0; i < b.i1; i++) t += sg[i] || 0; return t; };
  function arrivals(keys) {   // 날 → [{ sup, t, late, od, self }] — 소재 발주는 한 번만, 자가재는 도금 끝난 다음 날
    const seen = new Set(), A = {};
    const put = (i, sup, t, x) => { const L = A[i] || (A[i] = []); const q = L.find((z) => z.sup === sup) || (L.push(Object.assign({ sup, t: 0 }, x)), L[L.length - 1]); q.t += t; };
    keys.forEach((k) => { const o = J[k];
      if (o.pgKey && J[o.pgKey] && R.job[o.pgKey]) { put(dIdx(ST.start, R.job[o.pgKey].eD) + 1, "자가재", o.t, { self: true }); return; }
      (o.mat ? o.mat.L : []).forEach((z) => { if (z.done || seen.has(z.id)) return; seen.add(z.id); put(Math.max(0, dIdx(ST.start, z.late ? ST.start : z.d)), supS(z.P.sup), z.t, { late: z.late, od: z.d, cls: z.P.cls }); }); });
    return A;
  }
  function prodCell(keys, b, extra = '') {   // 그날(주) 생산 톤 — 이미 경과(회색) · 납기 경과 예상(붉음) · 납기 내(푸름) 비율만큼 칠함
    const part = keys.map((k) => [k, tonIn(k, b)]).filter((z) => z[1] > 0.05), t = part.reduce((a, z) => a + z[1], 0);
    if (t < 0.5) return { t: 0, h: `<td class="g-e${extra}"></td>` };
    const sh = { p: 0, l: 0, n: 0 }; part.forEach(([k, v]) => { sh[st3(k)] += v; });
    const a = sh.p / t * 100, c = (sh.p + sh.l) / t * 100;
    const bg = `linear-gradient(to right,var(--g-p) 0 ${a.toFixed(1)}%,var(--g-l) ${a.toFixed(1)}% ${c.toFixed(1)}%,var(--g-n) ${c.toFixed(1)}% 100%)`;
    const tip = `${n0(t)}t · ${part.length}건${sh.l > 0.5 ? ` · 납기 경과 예상 ${n0(sh.l)}t` : ''}${sh.p > 0.5 ? ` · 이미 납기 경과 ${n0(sh.p)}t` : ''}\n` + part.sort((x, y) => y[1] - x[1]).slice(0, 25).map(([k, v]) => { const o = J[k], r = R.job[k]; return `${steelTxt(o)}${o.proc === 'cg' ? '' : ' ' + (o.label || '')} ${o.thk}×${o.wdt} ${n0(v)}t · 납기 ${md(o.due)}${r.slack != null && r.slack < 0 ? (o.due < TODAY ? ' (이미 경과)' : ` (${-r.slack}일 경과)`) : ''}`; }).join('\n') + (part.length > 25 ? `\n… 외 ${part.length - 25}건` : '');
    return { t, h: `<td class="g-p${sh.l / t > 0.5 ? ' g-lt' : ''}${extra}" style="background:${bg}" title="${esc(tip)}">${n0(t)}${sh.l > 0.5 && sh.l < t - 0.5 ? `<small>${n0(sh.l)}</small>` : ''}</td>` };
  }
  function grid() {
    const el = $('sc-grid'), js = Object.values(J);
    if (!js.length) { el.innerHTML = '<div class="g-empty">계약번호-행번을 넣으면 라인별 소재입고 · 생산 일정이 표로 나옵니다</div>'; return; }
    if (!GSET) GMODE = 'mx';   // 자가재 컬러가 있으면 소재 흐름별이 기본
    const top = (leg, sw2) => `<div class="g-top"><b>${GMODE === 'line' ? '라인별 소재입고 · 생산' : GMODE === 'mat' ? '소재 흐름 · 업체 → 입고 → 도금 → 컬러' : GMODE === 'mx' ? `생산 일정 ${md(ST.start)} ~ ${md(addD(ST.start, buckets().N - 1))}` : ''}</b>${leg}<span class="g-sw"><span class="g-seg">${[['mx', '달력'], ['mat', '소재 흐름']].map(([v, t]) => `<button type="button" data-gm="${v}" class="${GMODE === v ? 'on' : ''}">${t}</button>`).join('')}</span>${sw2}</span></div>`;
    if (GMODE === 'mx') { const D = calData(), kinds = [...new Set(Object.values(D.ev).flat(2).flatMap((v) => v.replace(/ .*$/, '').split('·')))].sort((a, b) => (a !== '휴지') - (b !== '휴지') || a.localeCompare(b));
      el.innerHTML = top(`<span class="cal-lg">${kinds.map((k) => `<i style="--c:${SCAL.evc(k)[0]};color:${SCAL.evc(k)[1]}">${esc(k)}</i>`).join('')}</span>${SCAL.deps(D.jobs).length > 1 ? `<span class="cal-dep" id="sc-cdep">${SCAL.deps(D.jobs).map((z) => `<button type="button" data-dep="${esc(z.d)}" style="--c:${z.c}"><i></i>${esc(z.d)} <b>${n0(z.t)}</b></button>`).join('')}</span>` : ''}<button type="button" class="cal-sel" id="sc-csel" hidden></button>`, '').replace('g-top', 'g-top g-cal') + '<div id="sc-cal"></div>';
      const cs = $('sc-csel'); cs.onclick = SCAL.clear; SCAL($('sc-cal'), D, (t) => { cs.hidden = !t; cs.textContent = t; });
      const dp = $('sc-cdep'); if (dp) dp.onclick = (e) => { const b = e.target.closest('[data-dep]'); if (!b) return; const on = SCAL.dep(b.dataset.dep); dp.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.dep === on)); }; return; }
    if (GMODE === 'mat') { el.innerHTML = top('', '') + flowTable(); return; }
    const { u, B, at } = buckets(), nb = B.length;
    const wk = (d) => /[토일]/.test(wd(d));
    const head = `<tr><th class="g-c1" rowspan="2">${GMODE === 'line' ? '라인' : '업체 · 강종 · 입고'}</th><th class="g-c2" rowspan="2">${GMODE === 'line' ? '구분' : '공정'}</th>${B.map((b) => `<th class="g-d${b.d === TODAY ? ' td' : ''}${u === 'd' && wk(b.d) ? ' we' : ''}">${b.i0 === 0 || b.d.slice(8) === '01' ? `<small>${+b.d.slice(5, 7)}월</small>` : ''}${u === 'w' ? md(b.d) : +b.d.slice(8, 10)}</th>`).join('')}${GMODE === 'line' ? '' : '<th class="g-s" rowspan="2">계(t)</th><th class="g-s" rowspan="2" title="납기 경과 예상 건수 · 최대 경과일">경과<br>예상</th><th class="g-s" rowspan="2">이미<br>경과</th>'}</tr><tr>${B.map((b) => `<th class="g-w${u === 'd' && wk(b.d) ? ' we' : ''}">${u === 'd' ? wd(b.d) : `~${+addD(ST.start, b.i1 - 1).slice(8, 10)}`}</th>`).join('')}</tr>`;
    const tail = (ks) => { const late = ks.filter((k) => !J[k].auto && st3(k) === 'l'), past = ks.filter((k) => !J[k].auto && st3(k) === 'p'); return `<td class="g-s"><b>${n0(ks.reduce((a, k) => a + J[k].t, 0))}</b><small>${ks.length}건</small></td><td class="g-s${late.length ? ' bd' : ''}">${late.length ? `<b>${late.length}건</b><small>${Math.max(...late.map((k) => -R.job[k].slack))}일</small>` : '-'}</td><td class="g-s${past.length ? ' pd' : ''}">${past.length ? `<b>${past.length}건</b>` : '-'}</td>`; };
    let rows = '';
    if (GMODE === 'line') {
      Object.keys(R.lines).forEach((l) => {
        const ks = R.lines[l].keys, A = arrivals(ks);
        // 입고 줄
        const aB = B.map(() => []); Object.entries(A).forEach(([i, L]) => { const x = at(+i); if (x >= 0) L.forEach((z) => { const q = aB[x].find((y) => y.sup === z.sup); if (q) q.t += z.t; else aB[x].push(Object.assign({}, z)); }); });
        // 입고처(이어지면 한 칸) · 입고(t) 두 줄
        const nm = aB.map((L) => { if (!L.length) return ''; const q = L.slice().sort((x, y) => y.t - x.t); return q[0].sup + (q.length > 1 ? `|외 ${q.length - 1}` : ''); });
        let rA0 = ''; for (let i = 0; i < nb;) { let j = i + 1; while (j < nb && nm[j] && nm[j] === nm[i]) j++; const L = aB[i]; rA0 += nm[i] ? `<td class="g-an${L.some((z) => z.self) ? ' sf' : ''}${j - i === 1 ? ' one' : ''}${j - i === 1 && /[가-힣]{4,}/.test(nm[i].split('|')[0]) ? ' vt' : ''}" colspan="${j - i}" title="${esc(L.map((z) => z.sup).join(' · '))}"><span>${esc(nm[i].split('|')[0])}</span>${nm[i].includes('|') ? `<small>${esc(nm[i].split('|')[1])}</small>` : ''}</td>` : '<td class="g-a0"></td>'; i = j; }
        const rA = aB.map((L) => (L.length ? `<td class="g-a${L.some((z) => z.late) ? ' lt' : ''}${L.reduce((a2, z) => a2 + z.t, 0) >= 999.5 ? ' k4' : ''}" title="${esc(L.map((z) => `${z.sup} ${n0(z.t)}t${z.late ? ` · 입고 예정일 ${md(z.od)} 경과(금일 입고로 계산)` : ''}`).join('\n'))}">${n0(L.reduce((a2, z) => a2 + z.t, 0))}</td>` : '<td class="g-a0"></td>')).join('');
        // 강종 · 품명 줄(이어지면 한 칸으로) · 비는 구간은 사유
        const lab = B.map((b) => { const m = {}; ks.forEach((k) => { const t = tonIn(k, b); if (t > 0.05) m[itemTxt(J[k])] = (m[itemTxt(J[k])] || 0) + t; }); const e = Object.entries(m).sort((x, y) => y[1] - x[1]); return e.length ? e[0][0] + (e.length > 1 ? ` +${e.length - 1}` : '') : ''; });
        const lastP = lab.map((x, i) => (x ? i : -1)).reduce((a, x) => Math.max(a, x), -1);
        const why = B.map((b, i) => { if (lab[i] || i > lastP) return ''; const nx = ks.map((k) => R.job[k]).filter((r) => r.s.i >= b.i1).sort((x, y) => x.s.i - y.s.i)[0]; return nx ? `${nx.E.why === '자가재' ? '자가재 대기' : nx.E.why === '조건' ? '지정일 대기' : nx.E.why === '소재' ? '소재 대기' : '대기'} → ${md(nx.sD)}` : ''; });
        let rB = ''; for (let i = 0; i < nb;) { const v = lab[i] || why[i]; let j = i + 1; while (j < nb && (lab[j] || why[j]) === v) j++; rB += v ? `<td class="${lab[i] ? 'g-k' : 'g-wt'} ${isCG(l) ? 'cg' : 'cc'}${j - i === 1 ? ' one' : ''}" colspan="${j - i}" title="${esc(v)}"><span>${esc(!lab[i] && (j - i) === 1 ? '대기' : (j - i) < (nb > 18 ? 4 : 3) ? v.split(' → ')[0] : v)}</span></td>` : `<td class="g-e" colspan="${j - i}"></td>`; i = j; }
        const rC = B.map((b, i) => { const c = prodCell(ks, b); let dlt = ''; if (CMP && CMP.day && c.t >= 0) { let pt = 0; for (let x = b.i0; x < b.i1; x++) pt += ((CMP.day[l] || {})[addD(ST.start, x)] || 0); const dv = c.t - pt; if (Math.abs(dv) >= 1) dlt = `<em class="${dv > 0 ? 'up' : 'dn'}">${dv > 0 ? '+' : '−'}${n0(Math.abs(dv))}</em>`; } return dlt ? c.h.replace('</td>', `${dlt}</td>`) : c.h; }).join('');
        const end = ks.map((k) => R.job[k].eD).sort().pop();
        rows += `<tr class="g-r1"><th class="g-c1 ${isCG(l) ? 'cg' : 'cc'}" rowspan="4"><b>${l}</b><small>${n0(R.lines[l].t)}t · ${ks.length}건</small>${ks.some((k) => J[k].auto) ? `<small>자가재 ${ks.filter((k) => J[k].auto).length}건 포함</small>` : ''}<small>완료 ${md(end)}</small>${ks.some((k) => !J[k].auto && st3(k) === 'l') ? `<small class="bd">경과 예상 ${ks.filter((k) => !J[k].auto && st3(k) === 'l').length}건</small>` : ''}${ks.some((k) => !J[k].auto && st3(k) === 'p') ? `<small class="pd">이미 경과 ${ks.filter((k) => !J[k].auto && st3(k) === 'p').length}건</small>` : ''}</th><th class="g-c2">입고처</th>${rA0}</tr><tr><th class="g-c2" title="앞으로 들어올 소재 톤(이미 입고된 분 제외)">입고예정</th>${rA}</tr><tr><th class="g-c2">${isCG(l) ? '강종' : '품명'}</th>${rB}</tr><tr class="g-r3"><th class="g-c2">생산(t)</th>${rC}</tr>`;
      });
    } else {
      // 소재 흐름별(12/21 사용자 '어느 업체에서 어느 강종이 언제 들어와 언제 도금되고 마지막 컬러까지 가는지'): 소재 한 묶음(입고일 · 업체 · 강종)마다 입고 → 도금 라인 → 컬러 라인을 위아래로
      const G = new Map();
      js.forEach((o) => { const src = o.pgKey && J[o.pgKey] ? J[o.pgKey] : o, L = o.pgKey === o.key ? matOf({ con: o.con, ln: o.ln, proc: 'cg', pos: (S.gx[`${o.con}|${o.ln}`] || {}).po || [] }).L : src.mat ? src.mat.L : [], pend = L.filter((z) => !z.done);
        const d = pend.length ? src.mat.d : '', sup = [...new Set((pend.length ? pend : L).map((z) => supS(z.P.sup)))].join(' · ') || '재고 소재', stl = steelTxt(src) || itemTxt(src) || '-';
        const kind = pend.length ? 'in' : (L.length || (src.proc === 'cg' && (S.gx[`${src.con}|${src.ln}`] || {}).in)) ? 'ok' : 'unk';
      const k = `${d || '0'}|${sup}|${stl}|${kind}`, g = G.get(k) || { d, sup, stl, kind, ks: [], mt: 0, ids: new Set(), late: false }; G.set(k, g); g.ks.push(o.key);
        pend.forEach((z) => { if (!g.ids.has(z.id)) { g.ids.add(z.id); g.mt += z.t; if (z.late) g.late = true; } }); });
      [...G.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([, g]) => {
        const byL = {}; g.ks.forEach((k) => { (byL[R.job[k].l] || (byL[R.job[k].l] = [])).push(k); });
        const Ls = Object.keys(byL).sort((a, b) => (isCG(a) ? 0 : 1) - (isCG(b) ? 0 : 1) || a.localeCompare(b)), ax = g.d ? at(Math.max(0, dIdx(ST.start, g.d))) : -1;
        const nR = Ls.length + (g.d ? 1 : 0);
        const lab = `<th class="g-c1 g-m" rowspan="${nR}"><b>${esc(g.sup)}</b><small class="stl">${esc(g.stl)}</small>${g.d ? `<small>${md(g.d)} 입고</small><small>${n0(g.mt)}t</small>` : '<small>재고</small>'}</th>`;
        if (g.d) rows += `<tr class="g-r1">${lab}<th class="g-c2 in">입고</th>${B.map((b, i) => (i === ax ? `<td class="g-a${g.late ? ' lt' : ''}${g.mt >= 999.5 ? ' k4' : ''}">${n0(g.mt)}</td>` : `<td class="${i < ax ? 'g-pre' : 'g-e'}"></td>`)).join('')}<td class="g-s g-x" colspan="3"></td></tr>`;
        Ls.forEach((l, li) => { const cells = B.map((b, i) => prodCell(byL[l], b, i < ax ? ' g-pre' : '').h).join('');
          const its = [...new Set(byL[l].map((k) => itemTxt(J[k])))];
          rows += `<tr class="${!g.d && li === 0 ? 'g-r1 ' : ''}${li === Ls.length - 1 ? 'g-r3' : ''}">${!g.d && li === 0 ? lab : ''}<th class="g-c2 ${isCG(l) ? 'cg' : 'cc'}"><b>${l}</b>${isCG(l) ? '' : `<small>${esc(its.slice(0, 2).join('·'))}${its.length > 2 ? ` +${its.length - 2}` : ''}</small>`}</th>${cells}${tail(byL[l])}</tr>`; });
      });
    }
    const tot = B.map((b) => js.reduce((a, o) => a + tonIn(o.key, b), 0));
    const foot = Object.keys(R.lines).length > 1 || GMODE !== 'line' ? `<tr class="g-ft"><th colspan="2">생산 계(t)</th>${tot.map((t) => `<td>${t > 0.5 ? n0(t) : ''}</td>`).join('')}${GMODE === 'line' ? '' : `<td class="g-s"><b>${n0(tot.reduce((a, b) => a + b, 0))}</b></td><td class="g-s">${sums().late || '-'}</td><td class="g-s">${sums().past || '-'}</td>`}</tr>` : '';
    el.innerHTML = top(`<span class="g-lg"><span><i class="n"></i>납기 내</span><span><i class="l"></i>납기 경과 예상</span><span><i class="p"></i>이미 납기 경과</span><span><i class="w"></i>대기</span><span><em>123</em>생산 칸 = 납기 경과 예상 톤</span><span><em>123</em>입고예정 칸 = 입고 예정일 경과</span></span>`, `<span class="g-seg">${[['auto', '자동'], ['d', '일'], ['w', '주']].map(([v, t]) => `<button type="button" data-un="${v}" class="${UNIT === v ? 'on' : ''}">${t}</button>`).join('')}</span>`) + `
      <div class="g-wrap"><table class="g-t${GMODE === 'line' ? '' : ' flow'}${u === 'w' ? ' wk' : ''}${nb > 24 ? ' dense' : ''}" data-v3="off"><thead>${head}</thead><tbody>${rows}</tbody>${foot ? `<tfoot>${foot}</tfoot>` : ''}</table></div>`;
  }
  /* ── 소재 흐름(12/21 사용자 '하나도 못 알아먹겠다'): 공정 단계가 칸 — 한 줄 = 업체 · 강종 → 소재 입고 → 도금 → 컬러 → 완료 → 납기 */
  function flowGroups() {
    const js = Object.values(J), G = new Map();
    js.forEach((o) => { const src = o.pgKey && J[o.pgKey] ? J[o.pgKey] : o, L = o.pgKey === o.key ? matOf({ con: o.con, ln: o.ln, proc: 'cg', pos: (S.gx[`${o.con}|${o.ln}`] || {}).po || [] }).L : src.mat ? src.mat.L : [], pend = L.filter((z) => !z.done);
      const d = pend.length ? src.mat.d : '', sup = [...new Set((pend.length ? pend : L).map((z) => supS(z.P.sup)))].join(' · ') || ((o.cx || {}).mk === '자가재' ? '자가재' : (o.cx || {}).mk === '소재 발주' ? '소재 발주' : '재고 소재'), stl = steelTxt(src) || (L[0] && L[0].P.kind ? String(L[0].P.kind).replace(/\(.*\)/, '') : '') || '-';
      const cst = (o.cx || {}).cst || '', kind = pend.length ? 'in' : (L.length || (src.proc === 'cg' && (S.gx[`${src.con}|${src.ln}`] || {}).in)) ? 'ok' : /매치 완료|소재 있음/.test(cst) ? 'ok' : cst === '입고 대기' ? 'wait' : cst === '소재 없음' ? 'none' : cst === '생산 종료' ? 'end' : 'unk';
      const od0 = pend.filter((z) => z.late).map((z) => z.d).sort().pop() || '', k = `${d || '0'}|${od0}|${sup}|${stl}|${kind}`, g = G.get(k) || { d, sup, stl, kind, ks: [], mt: 0, ids: new Set(), late: false, od: '' }; G.set(k, g); g.ks.push(o.key);
      pend.forEach((z) => { if (!g.ids.has(z.id)) { g.ids.add(z.id); g.mt += z.t; if (z.late) { g.late = true; g.od = z.d; } } }); });
    return [...G.values()];
  }
  function fctx() {   // 소재 묶음 · 번호 · 업체/강종 단추(달력 · 일정표가 같이 씀)
    const GS = flowGroups(), gOf = {}; GS.forEach((g, gi) => g.ks.forEach((k) => { gOf[k] = gi; }));
    const sups = [...new Set(GS.flatMap((g) => g.sup.split(' · ')))].sort(), stls = [...new Set(GS.map((g) => g.stl))].sort();
    if (!sups.includes(FSUP)) FSUP = ''; if (!stls.includes(FSTL)) FSTL = '';
    const hit = (g) => (!FSUP || g.sup.split(' · ').includes(FSUP)) && (!FSTL || g.stl === FSTL);
    let nn = 0; GS.slice().map((g, gi) => [g, gi]).filter(([g]) => g.d).sort((x, y) => (x[0].late ? x[0].od : x[0].d).localeCompare(y[0].late ? y[0].od : y[0].d) || y[0].mt - x[0].mt).forEach(([g]) => { g.no = ++nn; });
    const bdg = (gi) => (GS[gi].no ? `<u class="nb" style="background:${PAL[(GS[gi].no - 1) % PAL.length]}">${GS[gi].no}</u>` : '');
    const fb = (lab, cur, at, L) => `<span class="c-fg"><em>${lab}</em>${[''].concat(L).map((v) => `<button type="button" ${at}="${esc(v)}" class="${cur === v ? 'on' : ''}">${esc(v === '-' ? '미확인' : v || '전체')}</button>`).join('')}</span>`;
    const flt = `<div class="c-flt">${fb('업체', FSUP, 'data-fs', sups)}${fb('강종', FSTL, 'data-fl', stls)}</div>`;
    const rng = (ks) => { const s0 = ks.map((k) => R.job[k].sD).sort()[0], e0 = ks.map((k) => R.job[k].eD).sort().pop(); return s0 === e0 ? md(s0) : `${md(s0)}~${md(e0)}`; };
    const lns = (ks) => [...new Set(ks.map((k) => R.job[k].l))].sort().join(' · ');
    return { GS, gOf, hit, bdg, flt, rng, lns };
  }
  /* 생산 일정 달력(12/22 승인 시안) — 그리기는 schedcal.js. 여기서는 일마다 소재 묶음 · 상세를 붙임
     DT = published/sched_dt.enc.json(gadong-plan tools/sched_detail.py): 목적지 · 상도 · 소재 입고 · 도금 생산 · 목적지별 출항 반순 */
  let DT = { dt: {}, shp: {} };
  /* 12/24 사용자 '부서확인필요 이거 뭔데 빨리 해결': 상세 자료(진행 중 주문만)에 없는 계약도 주문 원장의 부서(cgord[6] · cman)로 채움. 어디에도 없으면 MES 에 등록 안 된 계약 */
  const DEPN = (v) => { v = String(v || '').replace(/그룹$/, ''); return !v ? '' : /^\d+$/.test(v) ? '기타' : /^자동차/.test(v) ? '자동차' : /^도금(판매)?$/.test(v) ? '도금국내' : v.replace(/판매$/, ''); };
  const deptOf = (o) => { const k = keyOf(o), g = (B.cgord || {})[k], e = (o.proc !== 'cg' && DT.dt['C:' + k]) || DT.dt[k] || []; return DEPN(e[14]) || DEPN((S.cx[k] || {}).grp) || (o.proc === 'cg' && g ? DEPN(g[6]) : '') || DEPN(((B.cman || {})[o.con] || [])[0]) || (g ? DEPN(g[6]) : '') || 'MES 미등록'; };
  const keyOf = (o) => { const k = `${o.con}|${o.ln}`; if (DT.dt[k] || DT.dt['C:' + k]) return k; const a = Object.keys(DT.dt).filter((x) => x.startsWith(o.con + '|') && DT.dt[x][6] !== 'dn'); return a.length === 1 ? a[0] : k; };   // 행번이 MES 와 다르면 그 계약의 남은 줄(하나일 때만)
  function calData() {
    const js = Object.values(J), N = buckets().N, lines = Object.keys(R.lines).sort((a, b) => (isCG(b) - isCG(a)) || a.localeCompare(b));
    const lots = {}, sNm = (P) => supS(P.sup).replace('포스코', 'POSCO').replace(/^동국씨엠.*/, '동국씨엠').replace(/주식회사|\(주\)/g, '').trim(), E0 = ['', '', '', '', '', '', '', '', 0, ''];
    const D0 = (o) => { const k = keyOf(o); return (o.proc !== 'cg' && DT.dt['C:' + k]) || DT.dt[k] || E0; };
    const iso = (t) => { const p = String(t).match(/(\d+)\/(\d+)$/); if (!p) return ''; const y = +ST.start.slice(0, 4), f = (q) => `${q}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`; return [y - 1, y, y + 1].map(f).sort((a, b) => Math.abs(dIdx(ST.start, a)) - Math.abs(dIdx(ST.start, b)))[0]; };
    const remOf = (o) => { const e = D0(o); return e[6] !== 'dn' && e[12] > 0 && e[12] < o.t - 1 ? e[12] : o.t; };   // MES 잔량이 요청량보다 적으면 나머지는 이미 생산한 몫
    const span = (o) => { const a = Object.keys(R.job[o.key].seg).map(Number).sort((x, y) => x - y), p = addD(ST.start, a[0]), q = addD(ST.start, a[a.length - 1]); return p === q ? md(p) : p.slice(0, 7) === q.slice(0, 7) ? `${md(p)}~${+q.slice(8)}` : `${md(p)}~${md(q)}`; };
    const lot = (id, nm, c, o, d, sn) => { lots[id] = lots[id] || { id, nm, c, o, d: d == null ? null : d, sn }; return id; };
    const jobs = js.map((o) => {
      const pg = o.pgKey && o.pgKey !== o.key && J[o.pgKey] && R.job[o.pgKey] ? J[o.pgKey] : null, src = pg || o, e = D0(o), z = pg ? D0(pg) : e, L = o.pgKey === o.key ? matOf({ con: o.con, ln: o.ln, proc: 'cg', pos: (S.gx[`${o.con}|${o.ln}`] || {}).po || [] }).L : src.mat ? src.mat.L : [], pend = L.filter((q) => !q.done), st0 = steelTxt(src), stl = SCAL.COL[st0] && st0 !== 'cc' ? st0 : z[13] || (/MAC|M/.test(o.zn || '') ? 'MAC' : 'AZ'), col = '#64748B';   // 소재 색은 중립(막대 색 = 부서)
      let id, xt = 0, m = z[2], ms = z[3];
      const self = o.proc === 'cg' || (o.cx || {}).mk === '자가재' || e[6] === 'z';
      const byKind = (k) => (k === 'dn' ? lot('dn', '생산 완료 주문', '#94A0B0', 1.5) : k === 'pl' ? lot('pl', '도금 예정', col, 1.8) : k === 'z' ? lot('z', self ? '자가재 재고' : '컬러 소재 재고', '#5B8272', 2)
        : k === 'r' ? lot(`r|${stl}|${z[2].split(' ')[0]}`, `${z[2].split(' ')[0]} ${stl} 재고`, col, 3) : k === 'w' && iso(z[2]) ? lot(`${iso(z[2])}|${z[2].split(' ')[0]}|${stl}`, `${z[2].split(' ').pop()} ${z[2].split(' ')[0]} ${stl}`, col, 4 + dIdx('2026-01-01', iso(z[2])) / 1e4, dIdx(ST.start, iso(z[2])), z[2].split(' ')[0]) : k === 'w' ? lot(`n|${stl}`, `${stl} 입고일 미정`, col, 5) : k === 'x' ? lot('x', 'F/H 미발주', '#B4443A', 0) : '');
      const plan = !pg && /^(pl|r)$/.test(e[6]) && e[5] === '예정' && iso(e[4]) < ST.start;   // 시작일 전에 도금이 끝날 예정
      if (!pg && (plan || /^(dn|z)$/.test(e[6]))) { id = byKind(plan ? 'pl' : e[6]); if (plan) lots[id].pd = (lots[id].pd || []).concat(e[4].split(' ').pop()); }
      else if (pend.length) {
        const q = pend.reduce((a, b) => (b.d > a.d ? b : a)), sup = sNm(q.P), sh = sup.replace(/^동국.*/, '동국'), i = dIdx(ST.start, q.d);
        id = lot(`${q.d}|${sup}|${stl}`, `${md(q.d)} ${sh} ${stl}`, col, 4 + dIdx('2026-01-01', q.d) / 1e4, i, sh); m = `${sup} ${md(q.d)}`; ms = '예정';
      } else if (L.length) { const nd = L.every((q) => q.nd), sup = sNm(L[0].P); id = nd ? byKind('w') : lot(`r|${stl}|${sup}`, `${sup.replace(/^동국.*/, '동국')} ${stl} 재고`, col, 3); if (!m || ms !== '입고') { m = sup; ms = nd ? '입고일 미정' : '입고'; } }
      else id = byKind(z[6]);
      if (!id) { id = lot('q', '소재 확인 필요', '#94A0B0', 1); m = m || ''; ms = ms || '확인 필요'; }
      const rem = o.proc === 'cg' ? o.t : remOf(o), kid = pg ? pg.kids.map((k) => J[k]).filter(Boolean) : o.kids ? o.kids.map((k) => J[k]).filter(Boolean) : [o], need = kid.reduce((a, k) => a + remOf(k), 0);
      if (z[7] && z[8] > 0 && z[8] < need * 0.95 && !pend.length && !L.length) xt = (o.proc === 'cg' ? need : rem) * (1 - z[8] / need);
      const ls = [[id, Math.max(0, rem - xt) / o.t]]; if (xt) ls.push([lot('x', 'F/H 미발주', '#B4443A', 0), xt / o.t]); if (o.proc !== 'cg' && rem < o.t - 1) ls.push([lot('dn', '생산 완료 주문', '#94A0B0', 1.5), 1 - rem / o.t]);
      const ext = !pg && o.proc !== 'cg' && (o.cx || {}).mk !== '자가재' && !e[4];
      const kd0 = o.proc === 'cg' && o.kids ? o.kids.map((k) => J[k]).filter(Boolean)[0] : null, dep = deptOf(kd0 || o);
      return { k: o.key, dep, auto: !!o.auto, no: o.proc === 'cg' && z[7] ? z[7] : keyOf(o).replace('|', '-') + nameOf(o).replace(`${o.con}-${o.ln}`, ''), l: R.job[o.key].l, it: isCG(R.job[o.key].l) ? steelTxt(o) || 'AZ' : itemTxt(o) || '-', seg: Object.assign({}, R.job[o.key].seg), v: pg ? pg.key : '', lots: ls, dst: e[0], top: e[1], thk: e[10] || o.thk, wdt: e[11] || o.wdt, due: o.due ? md(o.due) : '', m, ms, xt,
        p: pg ? `${R.job[pg.key].l} ${span(pg)}` : e[4] || (ext ? '외부 도금재' : ''), ps: pg ? '예정' : e[4] ? e[5] : ext ? '' : '예정일 없음' };
    });
    if (lots.pl && lots.pl.pd) { const a = [...new Set(lots.pl.pd)].sort((p, q) => p.split('/')[0] - q.split('/')[0] || p.split('/')[1] - q.split('/')[1]); lots.pl.nm = `${a.length > 1 ? `${a[0]}~${a[a.length - 1].split('/')[0] === a[0].split('/')[0] ? a[a.length - 1].split('/')[1] : a[a.length - 1]}` : a[0]} 도금 예정`; }
    const ev = {}; lines.forEach((l) => { ev[l] = [...Array(N)].map((_, i) => { const e = rcOf(l, i), h = ST.stops[`${l}|${addD(ST.start, i)}`] || 0, m = e ? [...new Set((e.m || []).filter((v) => !/^샘플$/.test(v)).map((v) => v.replace(/\(.*$/, '').replace('계획휴지', '휴지').replace(/^test$/i, 'TEST')))] : [], off = e && e.h != null ? Math.max(0, 24 - e.h) : 0;
      const w = m.filter((v) => v !== '휴지' && v !== '수리'), hs = (x) => n1(x).replace('.0', '') + 'h';   // 정지 시간 = 24 − 가동 일정의 가동시간. 표시가 둘이면 합친 시간
      const out = w.length && off && off < 24 ? [`${w.join('·')} ${hs(off)}`].concat(m.filter((v) => !w.includes(v))) : m.slice();
      if (e && e.s) out.push(`STS ${e.s}`); if (e && e.h === 0 && !out.length) out.push('휴지'); if (h && !out.includes('휴지')) out.push(h >= 24 ? '휴지' : `휴지 ${hs(h)}`); return out; }); });
    return { start: ST.start, N, lines, ev, jobs, lots, shp: DT.shp || {} };
  }

  function flowTable() {
    const G = new Map(flowGroups().map((g, i) => [i, g]));
    const dr = (a, b) => (a === b ? `${md(a)}(${wd(a)})` : `${md(a)}~${md(b)}`);
    const stage = (ks, cg) => { const byL = {}; ks.forEach((k) => { (byL[R.job[k].l] || (byL[R.job[k].l] = [])).push(k); });
      return Object.keys(byL).sort().map((l) => { const a = byL[l], s0 = a.map((k) => R.job[k].sD).sort()[0], e0 = a.map((k) => R.job[k].eD).sort().pop(), t = a.reduce((x, k) => x + J[k].t, 0), its = [...new Set(a.map((k) => itemTxt(J[k])))];
        return `<div class="fs ${cg ? 'cg' : 'cc'}" title="${esc(a.map((k) => { const o = J[k], r = R.job[k]; return `${itemTxt(o)} ${o.thk}×${o.wdt} ${n0(o.t)}t · ${md(r.sD)}~${md(r.eD)} · 납기 ${md(o.due)}`; }).join('\n'))}"><b>${l}</b><span>${dr(s0, e0)}</span>${cg ? '' : `<em>${esc(its.slice(0, 2).join(' · '))}${its.length > 2 ? ` 외 ${its.length - 2}` : ''}</em>`}<i>${n0(t)}t</i></div>`; }).join(''); };
    const rows = [...G.values()].map((g) => {
      const cgK = g.ks.filter((k) => J[k].proc === 'cg'), ccK = g.ks.filter((k) => J[k].proc !== 'cg'), fin = g.ks.filter((k) => !J[k].auto);
      const end = g.ks.map((k) => R.job[k].eD).sort().pop(), late = fin.filter((k) => st3(k) === 'l'), past = fin.filter((k) => st3(k) === 'p');
      const dues = fin.map((k) => J[k].due).filter(Boolean).sort(), worst = late.length ? Math.max(...late.map((k) => -R.job[k].slack)) : 0;
      const slackMin = fin.map((k) => R.job[k].slack).filter((v) => v != null && v >= 0).sort((a, b) => a - b)[0];
      const first = (cgK.length ? cgK : ccK).map((k) => R.job[k].sD).sort()[0], wait = g.d ? Math.max(0, dIdx(g.late ? ST.start : g.d, first)) : 0;
      const stt = late.length ? `<b class="bd">납기 경과 예상 ${late.length}건</b><small>최대 ${worst}일</small>` : past.length === fin.length ? `<b class="pd">이미 납기 경과 ${past.length}건</b>` : `<b class="okc">납기 내</b>${slackMin != null ? `<span>여유 ${slackMin}일 이상</span>` : ''}${past.length ? `<small class="pd">이미 경과 ${past.length}건</small>` : ''}`;
      return { ord: late.length ? 0 : past.length === fin.length ? 2 : 1, key: `${g.d || '0'}${g.sup}`, h: `<tr class="${late.length ? 'r-l' : ''}"><td class="f-sup"><b>${esc(g.sup)}</b></td><td class="f-stl">${esc(g.stl)}</td><td class="f-in">${g.d ? `<b class="${g.late ? 'bd' : ''}">${g.late ? `${md(g.od)} 예정 경과` : `${md(g.d)}(${wd(g.d)})`}</b><span>${n0(g.mt)}t 입고 예정</span>${wait >= 1 ? `<small>입고 후 ${wait}일 대기</small>` : ''}` : (g.kind === 'unk' ? '<b class="stk">재고 소재</b><span>발주 없음 · 수량 미확인</span>' : '<b class="stk">입고 완료</b><span>주문진도 기준</span>')}</td><td class="f-ar">→</td><td class="f-st">${cgK.length ? stage(cgK, true) : '<span class="f-no">도금 없음</span>'}</td><td class="f-ar">→</td><td class="f-st">${ccK.length ? stage(ccK, false) : '<span class="f-no">컬러 없음(도금 판매)</span>'}</td><td class="f-end"><b>${md(end)}</b><span>${fin.length}건 · ${n0(fin.reduce((a, k) => a + J[k].t, 0))}t</span></td><td class="f-due"><span>납기 ${dues.length ? (dues[0] === dues[dues.length - 1] ? md(dues[0]) : `${md(dues[0])}~${md(dues[dues.length - 1])}`) : '-'}</span>${stt}</td></tr>` };
    }).sort((a, b) => a.ord - b.ord || a.key.localeCompare(b.key));
    return `<div class="g-wrap"><table class="g-f" data-v3="off"><thead><tr><th>업체</th><th>강종</th><th>소재 입고</th><th></th><th>도금</th><th></th><th>컬러</th><th>생산 완료</th><th>납기</th></tr></thead><tbody>${rows.map((r) => r.h).join('')}</tbody></table></div>`;
  }
  const uqN = (a) => new Set(a.map((o) => o.base || o.key)).size;   // 나눠 생산하는 조각은 한 주문
  function lateTable() {
    const el = $('sc-late'), js = Object.values(J).filter((o) => !o.auto), late = js.filter((o) => st3(o.key) === 'l');
    if (!Object.keys(J).length) { el.innerHTML = ''; return; }
    const D = {}; late.forEach((o) => { const k = `${o.due}|${itemTxt(o)}`, r = R.job[o.key], z = D[k] || (D[k] = { due: o.due, it: itemTxt(o), n: 0, t: 0, m: 0, e: '', l: new Set(), ks: new Set() }); z.n = z.ks.add(o.base || o.key).size; z.t += o.t; z.m = Math.max(z.m, -r.slack); if (r.eD > z.e) z.e = r.eD; z.l.add(r.l); });
    const rows = Object.values(D).sort((a, b) => a.due.localeCompare(b.due) || b.t - a.t).map((z) => `<tr><td>${md(z.due)}</td><td>${esc(z.it)}</td><td>${z.n}</td><td>${n0(z.t)}</td><td>${[...z.l].join(' · ')}</td><td>${md(z.e)}</td><td class="bd">${z.m}일</td></tr>`).join('');
    const past = js.filter((o) => st3(o.key) === 'p');
    el.innerHTML = `<div class="hd2 g-h"><b>납기 경과 예상</b><span>납기일 · ${late.some((o) => o.proc !== 'cg') ? '품명' : '강종'}별</span></div>${late.length ? `<table class="g-l" data-v3="off"><thead><tr><th>납기</th><th>${late.some((o) => o.proc !== 'cg') ? '강종 · 품명' : '강종'}</th><th>건</th><th>톤</th><th>라인</th><th>생산 완료</th><th>경과</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="2">계</th><td>${uqN(late)}</td><td>${n0(late.reduce((a, o) => a + o.t, 0))}</td><td colspan="3"></td></tr></tfoot></table>` : '<p class="g-ok">없음</p>'}${past.length ? `<p class="g-pp">이미 납기 경과 <b>${uqN(past)}건 · ${n0(past.reduce((a, o) => a + o.t, 0))}t</b> — ${md(past.map((o) => R.job[o.key].sD).sort()[0])}~${md(past.map((o) => R.job[o.key].eD).sort().pop())} 생산</p>` : ''}`;
  }
  function prog() {   // 그룹별 진도율: 목표 · 실적(이번 달) + 이 판 물량(이번 달 안에 만드는 몫)
    const mon = ST.start.slice(0, 7), endM = addD(mon + '-01', 40).slice(0, 7) + '-01';
    const inMon = (o) => { const r = R.job[o.key]; return Object.entries(r.seg).reduce((s, [i, t]) => { const d = addD(ST.start, +i); return s + (d >= mon + '-01' && d < endM ? t : 0); }, 0); };
    const gmap = (o) => (o.auto ? '도금 자가재' : /자동차/.test(o.grp) ? '자동차' : /도금수출/.test(o.grp) ? '도금수출' : /도금판매|수요개발/.test(o.grp) ? '도금국내' : '도금 자가재');
    const P = {}; Object.values(J).forEach((o) => { const k = o.proc === 'cg' ? gmap(o) : o.cls; P[k] = (P[k] || 0) + inMon(o); });
    const A = {}; Object.values(B.act || {}).forEach((L) => Object.entries(L).forEach(([d, v]) => { if (d.slice(0, 7) === mon) Object.entries(v).forEach(([k, t]) => { A[k] = (A[k] || 0) + t; }); }));
    const cp = (B.cplan || {})[mon] || {};
    const rows = (S.progAt || '').slice(0, 7) === mon ? S.prog.map((g) => ['cg', g.name, g.goal, g.act]) : [];
    const crow = Object.keys(cp).map((k) => ['cc', k, cp[k], A[k] || 0]);
    const one = ([c, nm, goal, act]) => { const p = P[nm] || 0, r = goal ? act / goal : 0, rp = goal ? Math.min(1, (act + p) / goal) : 0; return `<div class="pr2"><b>${esc(nm)}</b><div class="tk3"><i class="p" style="width:${(rp * 100).toFixed(1)}%;background:var(--${c}2)"></i><i style="width:${(Math.min(1, r) * 100).toFixed(1)}%;background:var(--${c})"></i></div><em class="${r < 0.5 ? 'lo' : ''}">${Math.round(r * 100)}%</em><small>${n0(act)} / ${n0(goal)}t${p > 0.5 ? ` · 본 계획 +${n0(p)}t` : ''}</small></div>`; };
    if (!rows.length && !crow.length) { const GPL = (S.gplan || {})[mon] || {}, Q = {}, CG = ['도금국내', '도금수출', '자동차', '도금 자가재'], CC = ['컬러수출', '컬러건재', '수요개발'];   // 다음 달부터: 선행관리 회의 시트 그룹별 생산 · 판매 계획 대비
      const cgrp = (o) => { const g = (S.cx[String(o.base || o.key).replace(/~a$/, '')] || {}).grp || ''; return /건재/.test(g) ? '컬러건재' : /수요개발/.test(g) ? '수요개발' : (/수출/.test(g) || String(o.con || '')[4] === 'K') ? '컬러수출' : (g || '그룹 미확인'); };
      Object.values(J).forEach((o) => { const k = o.proc === 'cg' ? gmap(o) : cgrp(o); Q[k] = (Q[k] || 0) + inMon(o); });
      const row = (k) => { const g = GPL[k] || [0, 0], p = Q[k] || 0, r = g[0] ? p / g[0] : 0; return `<div class="pr2"><b>${esc(k)}</b><div class="tk3"><i style="width:${(Math.min(1, r) * 100).toFixed(1)}%;background:var(--${CG.includes(k) ? 'cg' : 'cc'})"></i></div><em>${g[0] ? Math.round(r * 100) + '%' : ''}</em><small>${n0(p)} / 생산 ${n0(g[0])}t · 판매 ${n0(g[1])}t</small></div>`; };
      const etc = Object.keys(Q).filter((k) => Q[k] > 0.5 && !CG.includes(k) && !CC.includes(k));
      return `<div class="pg"><div class="hd2"><b>그룹별 생산 계획 대비</b><span>${+mon.slice(5)}월 · 본 계획 / 생산 계획 · ${esc(S.gplanSrc || '선행관리 회의')}</span></div><div class="pgs">도금</div>${CG.map(row).join('')}<div class="pgs">컬러</div>${CC.concat(etc).map(row).join('')}</div>`; }
    return `<div class="pg"><div class="hd2"><b>그룹별 진도율</b><span>${+mon.slice(5)}월 실적 / 목표</span></div>${rows.length ? `<div class="pgs">도금</div>${rows.map(one).join('')}` : ''}${crow.length ? `<div class="pgs">컬러</div>${crow.map(one).join('')}` : ''}<div class="pgk"><span><i style="background:var(--navy)"></i>실적</span><span><i style="background:var(--cg2)"></i>본 계획 포함</span><span><i class="gl"></i>목표</span></div></div>`;
  }
  function edit() {
    const el = $('sc-ed');
    if (!EDL) { el.innerHTML = ''; return; }
    const tabs = Object.keys(R.lines).map((l) => `<button type="button" data-ed="${l}" class="${l === EDL ? 'on' : ''}">${l} <small>${R.lines[l].keys.length}</small></button>`).join('');
    const keys = R.lines[EDL].keys;
    const dIn = (k, f, v) => `<input type="date" class="dt" data-k="${esc(k)}" data-f="${f}" value="${esc(v || '')}" aria-label="${f}">`;
    const rows = keys.map((k, i) => {
      const o = J[k], r = R.job[k], lk = ST.lock[k] || '';
      const mat = o.mat && o.mat.L.length ? (o.mat.d ? md(o.mat.d) : '재고') : o.pgKey ? '자가재' : '-';
      return `<tr draggable="true" data-k="${esc(k)}" class="${lk ? 'lkd' : ''}${k === SEL ? ' on' : ''}${r.conf ? ' cfr' : ''}">
        <td><span class="grab" title="끌어서 순서 바꿈">⋮⋮</span><button type="button" class="mv" data-mv="-1" aria-label="위로">▲</button><button type="button" class="mv" data-mv="1" aria-label="아래로">▼</button></td>
        <td><b>${i + 1}</b></td><td class="l"><button type="button" class="lnk" data-k="${esc(k)}">${esc(nameOf(o))}</button>${o.auto ? '<small class="au">자가재 자동</small>' : ''}</td>
        <td>${esc(steelTxt(o))}${pnB(o, 'pn2')}</td><td>${o.thk} × ${o.wdt}</td><td>${n1(o.t)}</td><td>${mat}</td>
        <td>${md(r.sD)}${r.idle > 0 ? `<small class="idl">${r.idle}일 대기</small>` : ''}</td><td>${md(r.eD)}</td><td>${o.due ? md(o.due) : '-'}</td><td><span class="sl ${r.slack == null ? '' : r.slack < 0 ? 'b' : 'g'}">${r.slack == null ? '-' : r.slack < 0 ? `${-r.slack}일 경과` : `+${r.slack}`}</span></td>
        <td><select data-k="${esc(k)}" data-f="line" aria-label="라인">${o.cands.map((l) => `<option${l === o.line ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
        <td><span class="tg" data-k="${esc(k)}">${['', '순서', '날짜'].map((v) => `<button type="button" data-lk="${v}" class="${lk === v ? 'on' : ''}">${v || '—'}</button>`).join('')}</span>${lk === '날짜' ? dIn(k, 'fix', ST.fix[k] || r.sD) : ''}</td>
        <td class="cnd"><label>시작일${dIn(k, 'after', ST.after[k])}</label><label>납기${dIn(k, 'due', ST.due[k] || '')}</label></td>
        <td><button type="button" class="x" data-del="${esc(k)}" aria-label="빼기" title="이 일 빼기">×</button></td></tr>${r.conf ? `<tr class="cfm"><td colspan="14">⚠ ${esc(r.conf)}</td></tr>` : ''}`;
    }).join('');
    const v = R.lines[EDL];
    el.innerHTML = `<div class="hd3"><b>작업 순서</b><div class="tabs">${tabs}</div><span>${n0(v.t)}t · 생산 ${n1(v.run / C.capOf(EDL))}일${v.ch > 0.5 ? ` · 전환 ${n1(v.ch / 60)}시간` : ''} · 끌어서 순서 · 고정 · 조건</span></div>
      <div class="scroll"><table class="ed" data-v3="off"><thead><tr><th></th><th>순서</th><th>계약번호-행번</th><th>${isCG(EDL) ? '강종' : '강종 · 품명'}</th><th>두께 × 폭</th><th>톤</th><th>소재 입고</th><th>시작</th><th>끝</th><th>납기</th><th>여유</th><th>라인</th><th>고정</th><th>지정일</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="stp"><b>휴지 · S/D</b><select id="sc-sl" aria-label="라인">${[...CGL, ...CCL].map((l) => `<option${l === EDL ? ' selected' : ''}>${l}</option>`).join('')}</select><input type="date" id="sc-sd" value="${esc(ST.start)}" aria-label="날짜"><input type="number" id="sc-sh" min="0" max="24" step="0.5" placeholder="시간" aria-label="시간"><button type="button" class="btn sm" id="sc-sa">넣기</button>${Object.entries(ST.stops).sort().map(([k, h]) => `<span class="sp1">${k.split('|')[0]} ${md(k.split('|')[1])} ${h}시간<button type="button" data-sx="${esc(k)}" aria-label="지움">×</button></span>`).join('')}</div>
      <div class="hist"><b>조정 이력</b>${ST.hist.length ? ST.hist.slice(0, 8).map((x) => `<span>${kst(x.at)} ${esc(x.what)}</span>`).join('') : '<span>아직 없음</span>'}</div>`;
  }

  /* ── 조작 */
  /* 12/22 사용자 '추가로 데이터 더 넣어야 되는데 기능이 없는 것 같다': 넣기 전 확인(건수 · 톤 · 부서 · 이미 있는 주문) + 넣은 묶음 목록(빼기) */
  const grpBy = (rows) => { const M = {}; rows.forEach((o) => { const d = deptOf(o), z = M[d] || (M[d] = { n: 0, t: 0 }); z.n++; z.t += o.t; });
    return Object.entries(M).sort((a, b) => b[1].t - a[1].t).map(([d, z]) => `<span><i style="--c:${SCAL.dcol(d)}"></i>${esc(d)} <b>${z.n}건 ${n0(z.t)}t</b></span>`).join(''); };
  const badTxt = (bad) => { if (!bad.length) return ''; const known = Object.keys(DT.dt), M = { '상도 · 품명 미등록(표째 붙여 넣기)': [], 'MES 주문 없음': [] };   // 못 넣은 계약을 이유와 함께 전부 보임
    bad.forEach((c) => { const k = known.find((x) => x.startsWith(c + '|')); M[k ? '상도 · 품명 미등록(표째 붙여 넣기)' : 'MES 주문 없음'].push(c); });
    return Object.entries(M).filter(([, a]) => a.length).map(([w, a]) => `<div class="pv-x"><b>편성 제외 ${a.length}건 · ${w}</b> ${a.map(esc).join(', ')}</div>`).join(''); };
  const uniq = (rows, seen) => rows.filter((o) => !seen.has(o.key) && seen.add(o.key));
  function preview() {
    const el = $('sc-pv'), txt = ($('sc-in').value || '').trim(); if (!txt) { el.hidden = true; return; }
    const p = C.parse(txt, 'cc'); el.hidden = false;
    if (p.err) { el.innerHTML = `<b class="pv-x">읽지 못함</b> ${esc(p.err)}`; return; }
    const seen = new Set(Object.keys(J).filter((k) => !J[k].auto)), all = p.rows.length, nw = uniq(p.rows, seen), dup = all - nw.length;
    el.innerHTML = `<b>추가 ${nw.length}건 · ${n0(nw.reduce((a, o) => a + o.t, 0))}t</b>${grpBy(nw)}${dup ? `<em>이미 있는 주문 ${dup}건 제외</em>` : ''}${badTxt(p.bad || [])}`;
  }
  function batches() {
    const el = $('sc-bat'), seen = new Set(), L = ST.texts.map((t, i) => { const p = C.parse(t, 'cc'); return p.err ? null : { i, rows: uniq(p.rows, seen).filter((o) => !ST.del.includes(o.key)) }; }).filter((z) => z && z.rows.length);
    el.hidden = !L.length; el.innerHTML = `<b class="h">편성한 주문</b>` + L.map((z, n) => `<div class="bt"><b>${n + 1}차 · ${z.rows.length}건 ${n0(z.rows.reduce((a, o) => a + o.t, 0))}t</b>${grpBy(z.rows)}<button type="button" class="btn sm" data-bx="${z.i}">빼기</button></div>`).join('');
  }
  function add() {
    const txt = ($('sc-in').value || '').trim(); if (!txt) { $('sc-note').innerHTML = '<b>넣을 것이 없습니다</b> · 계약번호-행번을 붙여 넣으세요'; return; }
    const p = C.parse(txt, 'cc'); if (p.err) { MISS = [...txt.toUpperCase().matchAll(/\b([A-Z]{3,4}[A-Z0-9]{5,10})[-\s]+([A-Z]?\d{2,4})\b/g)].map((m) => ({ con: m[1], ln: m[2] })); render(); $('sc-note').innerHTML = `<b>읽지 못함</b> · ${esc(p.err)}`; return; }   // 12/28 검수: 없는 번호만 넣어도 '주문 없음'으로 보이게
    const mode = document.querySelector('input[name="mode"]:checked').value;
    ST.texts.push(txt); ST.del = ST.del.filter((k) => !p.rows.some((o) => o.key === k));
    build();
    if (mode === 'reroll') plan('reroll');
    log(`${p.rows.length}건 편성(${mode === 'reroll' ? '전체 재편성' : '추가 편성'})`);
    $('sc-in').value = ''; $('sc-pv').hidden = true; ADDOPEN = false; render();
  }
  function moveKey(k, to) {   // 같은 라인 안 순서 바꿈 → 그 순서 그대로(뒤는 다시 계산)
    const l = J[k].line, s = ST.seq[l], i = s.indexOf(k); if (i < 0 || to < 0 || to >= s.length || to === i) return;
    s.splice(i, 1); s.splice(to, 0, k); log(`${nameOf(J[k])} ${i + 1} → ${to + 1}번째`); render();
  }
  /* 12/24 사용자 '시뮬레이션 순서 편집도 스페이스로 체크되게': 체크한 여러 줄을 한 번에(새 판 rn/sched.html 이 부름) — 옮기기(-1 위 · 1 아래 · 'top' · 'bottom') · 고정('순서' · '') · 빼기 */
  window.SCHED_SNAP = () => ({ FIX: (l, i) => { const e = rcOf(l, i); return e && e.s ? e.q || {} : null; }, J, R, ST, S, HOLD, DONE, MISS, CUTS, NOTE, today: TODAY, off: (l, d) => { const i = dIdx(ST.start, d); if (i < 0) return false; CURFAM = ''; return capDay(l, i) < 1; } });   // 소재 흐름(rn/flow.js)이 읽음
  window.SCHED_LINK = (f) => { LINKF = f; if (S && ST.texts.length) { build(); render(); } };
  window.SCHED_AUTOPG = (v) => { if (!!v === !!ST.autoPg) return; ST.autoPg = !!v; build(); plan('reroll'); log(`자가재 도금 ${v ? '연결분 포함' : '입력분만'}`); render(); };
  window.SCHED_BULK = (act, keys, arg) => { const ks = (keys || []).filter((k) => J[k]); if (!ks.length) return 0; const l = J[ks[0]].line, set = new Set(ks.filter((k) => J[k].line === l)); let s = ST.seq[l] || [];
    if (act === 'move') { if (arg === 'top' || arg === 'bottom') { const a = s.filter((k) => set.has(k)), b = s.filter((k) => !set.has(k)); s = ST.seq[l] = arg === 'top' ? a.concat(b) : b.concat(a); }
      else if (arg === -1) { for (let i = 1; i < s.length; i++) if (set.has(s[i]) && !set.has(s[i - 1])) [s[i - 1], s[i]] = [s[i], s[i - 1]]; }
      else { for (let i = s.length - 2; i >= 0; i--) if (set.has(s[i]) && !set.has(s[i + 1])) [s[i + 1], s[i]] = [s[i], s[i + 1]]; }
      log(`${set.size}건 순서 옮김`); render(); }
    else if (act === 'lock') { set.forEach((k) => { if (arg) ST.lock[k] = arg; else delete ST.lock[k]; }); log(`${set.size}건 고정 ${arg || '풂'}`); render(); }
    else if (act === 'del') { set.forEach((k) => ST.del.push(k)); log(`${set.size}건 뺌`); build(); render(); }
    return set.size; };
  function bind() {
    $('sc-add').onclick = add; let pvT = 0; $('sc-in').addEventListener('input', () => { clearTimeout(pvT); pvT = setTimeout(preview, 200); });
    $('sc-bat').onclick = (e) => { const b = e.target.closest('[data-bx]'); if (!b) return; ST.texts.splice(+b.dataset.bx, 1); log('편성한 주문 묶음 뺌'); build(); render(); };
    $('sc-clear').onclick = () => { if (!Object.keys(J).length || confirm('이 판의 일을 모두 비울까요? (저장한 판은 그대로)')) { const h = ST.hist; ST = fresh(); ST.hist = h; log("초기화"); build(); render(); } };
    document.querySelectorAll('.add .o').forEach((x) => x.addEventListener('change', () => document.querySelectorAll('.add .o').forEach((y) => y.classList.toggle('on', y.querySelector('input').checked))));
    $('sc-addtg').onclick = () => { ADDOPEN = !ADDOPEN; render(); if (ADDOPEN) $('sc-in').focus(); };
    $('sc-usecal').onchange = (e) => { ST.useCal = e.target.checked; plan('reroll'); log(`가동 일정 ${ST.useCal ? '반영' : '반영 안 함'} 재편성`); render(); };
    $('sc-famwin').onchange = (e) => { ST.famWin = e.target.checked; plan('reroll'); log(`도금 강종 구간 맞춤 ${ST.famWin ? '켬' : '끔'} 재편성`); render(); };
    $('sc-part').onclick = (e) => { const b = e.target.closest('button'); if (!b || (b.dataset.p === '1') === !!ST.part) return; ST.part = b.dataset.p === '1'; build(); plan('reroll'); log(`소재 입고 기준 ${ST.part ? '입고분 먼저 생산' : '전량 입고 후 생산'} 재편성`); render(); };
    $('sc-rule').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.r === ST.rule) return; ST.rule = b.dataset.r; plan('reroll'); log(`추천 순서 ${RULES[ST.rule]} 재편성`); render(); };
    $('sc-start').onchange = (e) => { if (!e.target.value) return; ST.start = e.target.value; log(`시작일 ${md(ST.start)}`); render(); };
    $('sc-grid').addEventListener('click', (e) => { const a = e.target.closest('[data-fs]'), b2 = e.target.closest('[data-fl]'); if (a) { FSUP = a.dataset.fs; grid(); } else if (b2) { FSTL = b2.dataset.fl; grid(); } });
    $('sc-grid').onclick = (e) => { const g = e.target.closest('[data-gm]'), u2 = e.target.closest('[data-un]'); if (g) { GMODE = g.dataset.gm; GSET = true; grid(); } else if (u2) { UNIT = u2.dataset.un; grid(); } };
    const ed = $('sc-ed');
    ed.onclick = (e) => {
      const t = e.target;
      if (t.closest('[data-ed]')) { EDL = t.closest('[data-ed]').dataset.ed; edit(); return; }
      if (t.closest('.lnk')) { SEL = t.closest('.lnk').dataset.k; edit(); return; }
      const mv = t.closest('[data-mv]'); if (mv) { const k = mv.closest('tr').dataset.k; moveKey(k, ST.seq[J[k].line].indexOf(k) + +mv.dataset.mv); return; }
      const lk = t.closest('[data-lk]'); if (lk) { const k = lk.closest('.tg').dataset.k, v = lk.dataset.lk; if (v) ST.lock[k] = v; else delete ST.lock[k]; if (v === '날짜' && !ST.fix[k]) ST.fix[k] = R.job[k].sD; log(`${nameOf(J[k])} 고정 ${v || '풂'}`); render(); return; }
      if (t.id === 'sc-sa') { const l = $('sc-sl').value, d = $('sc-sd').value, h = Math.max(0, Math.min(24, parseFloat($('sc-sh').value) || 0)); if (!d || !h) return; ST.stops[`${l}|${d}`] = h; log(`${l} ${md(d)} 휴지 ${h}시간`); render(); return; }
      const sx = t.closest('[data-sx]'); if (sx) { const k = sx.dataset.sx; delete ST.stops[k]; log(`${k.split('|')[0]} ${md(k.split('|')[1])} 휴지 지움`); render(); return; }
      const del = t.closest('[data-del]'); if (del) { const k = del.dataset.del; ST.del.push(k); log(`${nameOf(J[k])} 뺌`); build(); render(); }
    };
    ed.onchange = (e) => {
      const t = e.target, k = t.dataset.k, f = t.dataset.f; if (!k || !J[k]) return;
      if (f === 'line') { ST.line[k] = t.value; ST.seq[J[k].line] = (ST.seq[J[k].line] || []).filter((x) => x !== k); log(`${nameOf(J[k])} 라인 ${t.value}`); build(); render(); return; }
      const M = { fix: ST.fix, after: ST.after, due: ST.due }[f]; if (!M) return;
      if (t.value) M[k] = t.value; else delete M[k];
      log(`${nameOf(J[k])} ${{ fix: '고정 날짜', after: '이후 시작', due: '납기' }[f]} ${t.value ? md(t.value) : '지움'}`);
      if (f === 'due') build(); render();
    };
    let dragK = '';
    ed.addEventListener('dragstart', (e) => { const tr = e.target.closest('tr[data-k]'); if (!tr) return; dragK = tr.dataset.k; e.dataTransfer.effectAllowed = 'move'; tr.classList.add('mv'); });
    ed.addEventListener('dragover', (e) => { if (dragK && e.target.closest('tr[data-k]')) e.preventDefault(); });
    ed.addEventListener('drop', (e) => { const tr = e.target.closest('tr[data-k]'); if (!tr || !dragK) return; e.preventDefault(); const to = ST.seq[J[dragK].line].indexOf(tr.dataset.k); const k = dragK; dragK = ''; if (J[tr.dataset.k].line === J[k].line) moveKey(k, to); });
    ed.addEventListener('dragend', () => { dragK = ''; });
    $('sc-save').onclick = () => save(false); $('sc-saveas').onclick = () => save(true);
    $('sc-ver').onchange = (e) => load(e.target.value);
    $('sc-cmp').onchange = (e) => { CMP = null; if (e.target.checked) { const v = CUR.vers[CUR.vi + 1]; if (v) CMP = v.p; else { $('sc-smsg').textContent = '이전 판 없음(같은 판을 두 번 이상 저장해야 비교)'; e.target.checked = false; } } kpi(); grid(); };
    $('sc-xl').onclick = xls;
  }

  /* ── 판 저장 · 불러오기(Supabase cgl_capcalc, skey 'sch:…') */
  const API = (GP.SUPABASE_URL || 'https://gatcqxrzaonjsixajrwd.supabase.co') + '/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const who = () => { try { return localStorage.getItem('cgl-who') || ''; } catch (e) { return ''; } };
  const kst = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString(); return `${+d.slice(5, 7)}/${+d.slice(8, 10)} ${d.slice(11, 16)}`; };
  async function loadRC() {   // 가동 일정 화면(runcal.html)에서 저장한 최신 값
    try { const rk = (location.search.match(/[?&]rk=([a-z0-9]+)/) || [])[1], r = await fetch(`${API}?select=at,payload&skey=eq.${rk ? 'runcal:' + rk : 'runcal'}&state=eq.save&order=id.desc&limit=1`, { headers: HD }); if (!r.ok) return;
      const a = await r.json(); if (!a.length) return; const p = await GP.decryptJSON(JSON.parse(a[0].payload), PW); RC = p.d || null; RCAT = kst(a[0].at); RCSTS = new Set(Object.keys(RC || {}).filter((k) => RC[k] && RC[k].s).map((k) => k.slice(0, k.indexOf('|') + 8)));
      render(); } catch (e) { /* 없으면 하루 24시간 */ }
  }
  async function loadSaves() { try { await loadSaves0(); } finally { window.SCHED_SAVED = true; } }
  async function loadSaves0() {
    try {
      const r = await fetch(`${API}?select=id,at,who,skey,state,payload&skey=like.sch:*&order=id.desc&limit=300`, { headers: HD });
      const L = await r.json(), M = new Map();
      for (const x of L) {
        if (!M.has(x.skey) && x.state === 'delete') { M.set(x.skey, { key: x.skey, vers: [], del: true }); continue; }   // 가장 새 줄이 '삭제' = 목록에서 뺌
        const g = M.get(x.skey) || { key: x.skey, vers: [], del: false }; M.set(x.skey, g); if (g.del || x.state === 'delete') continue;
        let p = null; try { p = await GP.decryptJSON(JSON.parse(x.payload), PW); } catch (e) { continue; }
        g.vers.push({ id: x.id, at: x.at, who: x.who, p });
      }
      SAVES = [...M.values()].filter((g) => !g.del && g.vers.length);
      drawSaves();
    } catch (e) { $('sc-smsg').textContent = '저장한 판 목록을 못 불러왔습니다(네트워크)'; }
  }
  function drawSaves() {
    $('sc-ver').innerHTML = `<option value="">새 판</option>${SAVES.map((g) => `<option value="${esc(g.key)}"${g.key === CUR.key ? ' selected' : ''}>${esc(g.vers[0].p.name || '(이름 없음)')} · ${kst(g.vers[0].at)}${g.vers.length > 1 ? ` · ${g.vers.length}번 저장` : ''}</option>`).join('')}`;
  }
  function load(key) {
    if (DIRTY && !confirm('저장 안 한 변경이 있습니다. 다른 판을 열까요?')) { drawSaves(); return; }
    CMP = null; $('sc-cmp').checked = false;
    if (!key) { CUR = { key: '', vers: [], vi: 0 }; ST = fresh(); $('sc-name').value = ''; }
    else { const g = SAVES.find((x) => x.key === key); CUR = { key, vers: g.vers, vi: 0 }; ST = Object.assign(fresh(), JSON.parse(JSON.stringify(g.vers[0].p.ST))); $('sc-name').value = g.vers[0].p.name || ''; }
    DIRTY = 0; SEL = ''; build(); render();
  }
  async function save(asNew) {
    if (!Object.keys(J).length) { $('sc-smsg').textContent = '저장할 일이 없습니다'; return; }
    const name = ($('sc-name').value || '').trim(); if (!name) { $('sc-smsg').textContent = '판 이름을 적고 저장하세요'; $('sc-name').focus(); return; }
    const key = !asNew && CUR.key ? CUR.key : `sch:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const day = {}; Object.keys(J).forEach((k) => { const r = R.job[k], m = day[r.l] || (day[r.l] = {}); Object.entries(r.seg).forEach(([i, t]) => { const d = addD(ST.start, +i); m[d] = Math.round(((m[d] || 0) + t) * 10) / 10; }); });
    try {
      $('sc-smsg').textContent = '저장 중…';
      const env = await GP.encryptJSON({ name, ST, day, sum: sums(), n: Object.keys(J).length, t: Object.values(J).reduce((s, o) => s + o.t, 0) }, PW, '생산 일정 시뮬레이션');
      const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: who().slice(0, 40), skey: key, state: 'save', payload: JSON.stringify(env) }) });
      if (!r.ok) throw new Error(await r.text());
      log(`저장 '${name}'`); DIRTY = 0; CUR.key = key;
      await loadSaves(); const g = SAVES.find((x) => x.key === key); if (g) CUR = { key, vers: g.vers, vi: 0 };
      $('sc-smsg').textContent = `저장함 · ${kst(new Date().toISOString())}`; $('sc-dirty').hidden = true;
    } catch (e) { $('sc-smsg').textContent = '저장하지 못했습니다(네트워크)'; }
  }

  /* ── 엑셀 */
  let xlsP = null;
  const needXls = () => xlsP || (xlsP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js?v=2611120206'; s.onload = () => ok(window.ExcelJS); s.onerror = no; document.head.appendChild(s); }));
  async function xls() {
    if (!Object.keys(J).length) return;
    const X = await needXls(), wb = new X.Workbook(), ws = wb.addWorksheet('작업 순서');
    ws.addRow(['공정', '라인', '순서', '계약번호-행번', '강종', '품명', '두께', '폭', '톤', '소재 입고', '시작', '끝', '납기', '여유(일)', '고정', '이후 시작', '확인할 것']);
    Object.keys(R.lines).forEach((l) => R.lines[l].keys.forEach((k, i) => { const o = J[k], r = R.job[k]; ws.addRow([isCG(l) ? '도금' : '컬러', l, i + 1, nameOf(o) + (o.auto ? '(자가재 자동)' : ''), steelTxt(o), o.proc === 'cg' ? '' : o.label || '', o.thk, o.wdt, Math.round(o.t * 10) / 10, o.mat && o.mat.d ? o.mat.d : '', r.sD, r.eD, o.due || '', r.slack == null ? '' : r.slack, ST.lock[k] || '', ST.after[k] || '', r.conf || '']); }));
    const wd2 = wb.addWorksheet('일별 생산'), maxI = Math.max(0, ...Object.values(R.job).map((r) => r.e.i));
    wd2.addRow(['날짜', ...Object.keys(R.lines)]);
    for (let i = 0; i <= maxI; i++) wd2.addRow([addD(ST.start, i), ...Object.keys(R.lines).map((l) => Math.round(R.lines[l].keys.reduce((s, k) => s + (R.job[k].seg[i] || 0), 0) * 10) / 10)]);
    [ws, wd2].forEach((w) => { w.getRow(1).font = { bold: true }; w.columns.forEach((c) => { c.width = 13; c.alignment = { horizontal: 'center' }; }); w.views = [{ state: 'frozen', ySplit: 1 }]; });
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `생산일정_${($('sc-name').value || '').trim() || ST.start}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /* ── 열기 */
  async function unlock(pw) {
    try {
      const [e1, e2, e3] = await Promise.all([GP.latest('capcalc.enc.json'), GP.latest('sched.enc.json'), GP.latest('sched_dt.enc.json').catch(() => null)]);
      if (!e1 || !e2) throw new Error('자료 없음');
      B = await GP.decryptJSON(e1, pw); S = await GP.decryptJSON(e2, pw); PW = pw;
      if (e3) try { DT = await GP.decryptJSON(e3, pw); } catch (e) { /* 상세 자료 없이도 달력은 나옴 */ }
      C.setB(B); C.setChg(true);
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      $('sc-lock').hidden = true; $('sc-main').hidden = false;
      bind(); build(); render(); loadSaves(); loadRC();
    } catch (e) {
      $('sc-lock').querySelector('h2').textContent = '분석 암호'; $('sc-form').hidden = false; $('sc-lmsg').textContent = PW_KEY && e.message === '자료 없음' ? '자료를 못 읽었습니다(네트워크)' : '암호가 맞지 않거나 자료를 못 읽었습니다';
    }
  }
  $('sc-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('sc-pw').value); });
  let pw0 = ''; try { pw0 = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (pw0) unlock(pw0); else { $('sc-lock').querySelector('h2').textContent = '분석 암호'; $('sc-form').hidden = false; }
})();
