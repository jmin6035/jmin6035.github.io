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

  let B = null, S = null, PW = '', ST = fresh(), J = {}, R = null, V0 = TODAY, SEL = '', EDL = '', SAVES = [], CUR = { key: '', vers: [], vi: 0 }, CMP = null, DIRTY = 0, NOTE = '', SELD = null;
  function fresh() { return { texts: [], seq: {}, lock: {}, fix: {}, after: {}, due: {}, line: {}, stops: {}, del: [], hist: [], rule: 'due', start: TODAY }; }
  const log = (what) => { ST.hist.unshift({ at: new Date().toISOString(), what }); ST.hist = ST.hist.slice(0, 60); DIRTY++; };

  /* ── 붙여 넣은 계약 → 일(job): 컬러 계약이면 이어진 자가재 도금 계약을 자동으로 붙임 */
  function build() {
    J = {}; NOTE = '';
    const txt = ST.texts.join('\n'); if (!txt.trim()) return;
    const p = C.parse(txt);
    if (p.err) { NOTE = p.err; return; }
    const rows = [], seen = new Set();
    p.rows.forEach((o) => { if (seen.has(o.key) || ST.del.includes(o.key)) return; seen.add(o.key); o.src = 'in'; rows.push(o); });
    const kidsOf = {};
    rows.forEach((o) => {
      if (o.proc === 'cg') return;
      const c = S.cx[`${o.con}|${o.ln}`]; o.cx = c || null;
      if (c && c.pg && !/매치 완료|소재 있음|생산 종료/.test(c.cst || '')) { const k = c.pg.replace('|', '-'); if (!ST.del.includes(k)) (kidsOf[k] || (kidsOf[k] = [])).push(o); }
    });
    Object.entries(kidsOf).forEach(([k, kids]) => {
      let g = rows.find((r) => r.key === k);
      if (!g) {
        const [con, ln] = k.split('-'), t = kids.reduce((s, x) => s + x.t, 0);
        g = { con, ln, qv: t, qvKg: false, pre: [], tline: '', auto: true, src: 'auto' }; C.fill(g); g.t = t; g.key = k;
        if (!(g.thk > 0 && g.wdt > 0)) { const P = (S.gx[`${con}|${ln}`] || { po: [] }).po.map((x) => S.po[x]).find((x) => x && x.thk); if (P) { g.thk = P.thk; g.wdt = P.wdt; } }
        if (!(g.thk > 0 && g.wdt > 0)) return;   // 두께 · 폭을 못 찾은 도금 계약 = 잇지 않음(컬러는 자기 소재로)
        rows.push(g);
      }
      g.kids = kids.map((x) => x.key); kids.forEach((x) => { x.pgKey = k; });
    });
    rows.forEach((o, i) => { o.id = i; });
    C.assign(rows);
    rows.forEach((o) => {
      const L = ST.line[o.key]; if (L && o.cands.includes(L)) o.line = L;
      const gk = `${o.con}|${o.ln}`;
      o.dueMes = (o.proc === 'cg' ? (S.gx[gk] || {}).due : (o.cx || {}).due) || '';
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
  let RC = null, RCAT = '', CURFAM = '', RCSTS = new Set();   // 가동 일정(runcal) — 라인|날짜 → { h 가동시간, f 강종별 톤, m 표시 }
  const rcOf = (l, i) => (RC && ST.useCal !== false ? RC[`${l}|${addD(ST.start, i)}`] : null);
  const capDay = (l, i) => { const e = rcOf(l, i), h = e && e.h != null ? e.h : 24;
    if (e && CURFAM && isCG(l) && (CURFAM === 'AL-STS' ? (!e.s && RCSTS.has(`${l}|${addD(ST.start, i).slice(0, 7)}`)) : !!e.s)) return 0;   // 특기사항 고정: AL-STS 는 적힌 생산일에만, 그날은 AL-STS 만
    if (e && ST.famWin && CURFAM && isCG(l) && Object.keys(e.f || {}).length && !(e.f[CURFAM] > 0 || (CURFAM === 'AL-STS' && e.f.AL > 0))) return 0;   // 도금 강종 구간 맞춤: 그날 계획 강종이 아니면 못 넣음
    return Math.max(0, C.capOf(l) * h / 24 - (ST.stops[`${l}|${addD(ST.start, i)}`] || 0) * 60); };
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
  function place(l, st, o) {   // st = { clk, prev } — 이 일을 줄 끝에 놓음
    const E = earliest(o), clk = st.clk;
    let want = E.e, conf = '';
    if (E.fx != null) {
      if (E.e > E.fx) conf = `${E.why === '소재' ? `소재 ${md(o.mat.d)} 입고` : E.why === '자가재' ? `도금 ${md(addD(ST.start, E.e - 1))} 끝` : `${md(ST.after[o.key])} 이후 조건`} · ${md(ST.fix[o.key])} 고정 불가`;
      want = Math.max(E.e, E.fx);
    }
    let idle = 0;
    if (clk.i < want) { idle = want - clk.i - (clk.u > 0 ? 1 : 0); clk.i = want; clk.u = 0; }
    if (E.fx != null && !conf && clk.i > E.fx) conf = `앞 작업이 ${md(addD(ST.start, clk.i))}까지 · ${md(ST.fix[o.key])} 고정 불가`;
    const ch = chMin(st.prev, o, l), run = o.t / C.tph(l, o) * 60;
    CURFAM = o.proc === 'cg' ? o.item : '';
    advance(l, clk, ch);
    if (capDay(l, clk.i) - clk.u <= 1e-6) { clk.i++; clk.u = 0; }
    const s = { i: clk.i, u: clk.u }, seg = {};
    advance(l, clk, run, (i, m) => { seg[i] = (seg[i] || 0) + m / run * o.t; });
    const e = { i: clk.i, u: clk.u }; CURFAM = '';
    const endD = addD(ST.start, e.u <= 1e-6 && e.i > s.i ? e.i - 1 : e.i), slack = o.due ? dIdx(endD, o.due) : null;
    const r = { l, s, e, x0: xOf(l, s), x1: xOf(l, e), seg, ch, run, idle: Math.max(0, idle), E, conf, sD: addD(ST.start, s.i), eD: endD, slack };
    R.job[o.key] = r; st.prev = o;
    return r;
  }
  function pick(l, st, rest, pos, lockAt) {
    const lk = rest.find((o) => lockAt[o.key] === pos); if (lk) return lk;
    const clk = st.clk, info = rest.map((o) => ({ o, E: earliest(o) }));
    const fx = info.filter((z) => z.E.fx != null && z.E.fx <= clk.i).sort((a, b) => a.E.fx - b.E.fx)[0]; if (fx) return fx.o;
    let av = info.filter((z) => z.E.e <= clk.i && (z.E.fx == null || z.E.fx <= clk.i));
    if (!av.length) { const m = Math.min(...info.map((z) => Math.max(z.E.e, z.E.fx || 0))); av = info.filter((z) => Math.max(z.E.e, z.E.fx || 0) === m); }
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
          rest.slice().sort((a, b) => (a.dueEff || '9999').localeCompare(b.dueEff || '9999')).forEach((o) => {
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
      while (rest.length) { const o = pick(l, st, rest, out.length, lockAt); place(l, st, o); out.push(o.key); rest.splice(rest.indexOf(o), 1); }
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
  const st1 = (k) => { const r = R.job[k], o = J[k]; return r.slack == null || r.slack >= 0 ? 'n' : o.due < ST.start ? 'p' : 'l'; };
  const st3 = (k) => { const o = J[k], kd = o.auto ? (o.kids || []).filter((x) => J[x] && R.job[x]) : []; if (!kd.length) return st1(k); const v = kd.map(st1); return v.includes('l') ? 'l' : v.includes('n') ? 'n' : 'p'; };   // 자가재 도금(자동) = 이어진 컬러 주문 판정   // n 납기 내 · l 납기 경과 예상 · p 이미 납기 경과(투입 전)
  const supS = (n) => String(n || '').replace(/\(.*\)/, '');
  let UNIT = 'auto', GMODE = 'line', GSET = false, ADDOPEN = false;
  let FSUP = '', FSTL = '';   // 달력 거르기: 업체 · 강종
  const PAL = ['#b54708', '#6941c6', '#c11574', '#0e7090', '#4d7c0f', '#b42318', '#3538cd', '#9e6a03'];
  function render() {
    plan('append');
    document.querySelector('.sc .add').classList.toggle('fold', Object.keys(J).length > 0 && !ADDOPEN); const ab = $('sc-addtg'); if (ab) { ab.hidden = !Object.keys(J).length; ab.textContent = ADDOPEN ? '주문 넣기 닫기' : '주문 넣기'; }
    $('sc-dirty').hidden = !DIRTY; $('sc-dirty').textContent = `저장 안 한 변경 ${DIRTY}`;
    const js = Object.values(J);
    $('sc-note').innerHTML = NOTE ? `<b>읽지 못함</b> · ${esc(NOTE)}` : js.length ? `<b>${js.filter((o) => !o.auto).length}건</b> · 컬러 ${js.filter((o) => o.proc !== 'cg').length} · 도금 ${js.filter((o) => o.proc === 'cg' && !o.auto).length}${js.some((o) => o.auto) ? ` · 자가재 도금 자동 ${js.filter((o) => o.auto).length}` : ''}` : '계약번호-행번 입력 후 <b>편성</b>';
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
    if (!js.length) { $('sc-kpi').innerHTML = ''; $('sc-cause').textContent = ''; return; }
    const m = sums(), pv = CMP && CMP.sum ? CMP.sum : null;
    const dl = (v, f = (x) => x) => (pv && v ? `<em class="${v > 0 ? 'up' : 'dn'}">${v > 0 ? '▲' : '▼'}${f(Math.abs(v))}</em>` : '');
    const K = [
      ['투입 주문', `${m.n}<small>건</small>`, `${n0(m.t)}t${js.some((o) => o.auto) ? ` · 자가재 도금 ${js.filter((o) => o.auto).length}건 별도` : ''}`, ''],
      ['생산 완료', [m.endG ? `도금 ${md(m.endG)}` : '', m.endC ? `컬러 ${md(m.endC)}` : ''].filter(Boolean).join(' · ') || '–', pv ? `이전 판 ${[pv.endG ? `도금 ${md(pv.endG)}` : '', pv.endC ? `컬러 ${md(pv.endC)}` : ''].filter(Boolean).join(' · ')}` : '', 'ks'],
      ['납기 경과 예상', `${m.late}<small>건</small>${dl(pv ? m.late - pv.late : 0)}`, m.late ? `${n0(m.lateT)}t · 최대 ${Math.max(...js.filter((o) => !o.auto && st3(o.key) === 'l').map((o) => -R.job[o.key].slack))}일` : '없음', m.late ? 'w' : ''],
      ['이미 납기 경과', `${m.past}<small>건</small>`, m.past ? `${n0(js.filter((o) => !o.auto && st3(o.key) === 'p').reduce((a, o) => a + o.t, 0))}t` : '없음', ''],
      ['납기 내', `${m.ok}<small>건</small>`, m.ok ? `${n0(js.filter((o) => !o.auto && st3(o.key) === 'n').reduce((a, o) => a + o.t, 0))}t` : '', 'kg'],
    ];
    $('sc-kpi').innerHTML = K.map(([l, v, b, c]) => `<div class="${c}"><div class="l">${l}</div><div class="v">${v}</div><div class="b">${esc(b)}</div></div>`).join('');
    // 원인: 납기 경과 예상 주문을 소재 대기 / 라인 부하로 나누고, 라인 부하면 그 기간 라인을 무엇이 썼는지
    const late = js.filter((o) => !o.auto && st3(o.key) === 'l'); let txt = '';
    if (late.length) {
      const first = (o) => (o.pgKey && R.job[o.pgKey] ? R.job[o.pgKey] : R.job[o.key]);
      const matW = late.filter((o) => { const f = first(o); return f.E.why === '소재' && f.s.i <= f.E.e; }).length;
      const byL = {}; late.forEach((o) => { const r = R.job[o.key]; (byL[r.l] || (byL[r.l] = [])).push(o); });
      const share = Object.entries(byL).map(([l, a]) => { const i1 = Math.max(...a.map((o) => R.job[o.key].s.i)); let T = 0, Tp = 0; R.lines[l].keys.forEach((x) => { for (let i = 0; i < i1; i++) { const v = R.job[x].seg[i] || 0; T += v; if (st3(x) === 'p') Tp += v; } }); return T > 0.5 && Tp / T >= 0.2 ? `${l} ${md(ST.start)}~${md(addD(ST.start, i1 - 1))} 생산의 ${Math.round(Tp / T * 100)}%가 이미 납기 경과 주문` : ''; }).filter(Boolean);
      txt = `납기 경과 예상 원인 — ${[late.length - matW ? `라인 대기 ${late.length - matW}건` : '', matW ? `소재 대기 ${matW}건` : ''].filter(Boolean).join(' · ')}${share.length ? ` · ${share.join(' · ')}` : ''}`;
    }
    $('sc-cause').textContent = txt;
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
    const tip = `${n0(t)}t · ${part.length}건${sh.l > 0.5 ? ` · 납기 경과 예상 ${n0(sh.l)}t` : ''}${sh.p > 0.5 ? ` · 이미 납기 경과 ${n0(sh.p)}t` : ''}\n` + part.sort((x, y) => y[1] - x[1]).slice(0, 25).map(([k, v]) => { const o = J[k], r = R.job[k]; return `${steelTxt(o)}${o.proc === 'cg' ? '' : ' ' + (o.label || '')} ${o.thk}×${o.wdt} ${n0(v)}t · 납기 ${md(o.due)}${r.slack != null && r.slack < 0 ? (o.due < ST.start ? ' (이미 경과)' : ` (${-r.slack}일 경과)`) : ''}`; }).join('\n') + (part.length > 25 ? `\n… 외 ${part.length - 25}건` : '');
    return { t, h: `<td class="g-p${sh.l / t > 0.5 ? ' g-lt' : ''}${extra}" style="background:${bg}" title="${esc(tip)}">${n0(t)}${sh.l > 0.5 && sh.l < t - 0.5 ? `<small>${n0(sh.l)}</small>` : ''}</td>` };
  }
  function grid() {
    const el = $('sc-grid'), js = Object.values(J);
    if (!js.length) { el.innerHTML = '<div class="g-empty">계약번호-행번을 넣으면 라인별 소재입고 · 생산 일정이 표로 나옵니다</div>'; return; }
    if (!GSET) GMODE = 'mx';   // 자가재 컬러가 있으면 소재 흐름별이 기본
    const top = (leg, sw2) => `<div class="g-top"><b>${GMODE === 'line' ? '라인별 소재입고 · 생산' : GMODE === 'mat' ? '소재 흐름 · 업체 → 입고 → 도금 → 컬러' : GMODE === 'mx' ? '생산 일정표' : '생산 일정 달력'}</b>${leg}<span class="g-sw"><span class="g-seg">${[['mx', '일정표'], ['cal', '주 달력'], ['mat', '소재 흐름']].map(([v, t]) => `<button type="button" data-gm="${v}" class="${GMODE === v ? 'on' : ''}">${t}</button>`).join('')}</span>${sw2}</span></div>`;
    if (GMODE === 'mx') { el.innerHTML = top('<span class="c-leg"><span class="ck in">소재 입고</span><span class="ck cg">도금</span><span class="ck cc">컬러</span><span class="ck cg lt">납기 경과 예상</span><em>같은 번호 = 같은 입고분</em></span>', '') + matrix(); return; }
    if (GMODE === 'cal') { el.innerHTML = top('<span class="c-leg"><span class="ck in">소재 입고</span><span class="ck cg">도금</span><span class="ck cc">컬러</span><span class="ck cg lt">납기 경과 예상</span></span>', '') + calTable(); return; }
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
      js.forEach((o) => { const src = o.pgKey && J[o.pgKey] ? J[o.pgKey] : o, L = src.mat ? src.mat.L : [], pend = L.filter((z) => !z.done);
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
    js.forEach((o) => { const src = o.pgKey && J[o.pgKey] ? J[o.pgKey] : o, L = src.mat ? src.mat.L : [], pend = L.filter((z) => !z.done);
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
  let MXC = {}, MXSEL = '';
  function cellDetail(GS, gOf, bdg) {   // 일정표에서 고른 칸(라인 · 날)의 작업: 소재 발주 → 입고 → 자가재 도금 → 컬러
    const c = MXC[MXSEL]; if (!c) return '';
    const [l, i] = MXSEL.split('|'), day = addD(ST.start, +i), dr = (r) => (r.sD === r.eD ? md(r.sD) : `${md(r.sD)}~${md(r.eD)}`);
    const matTxt = (o) => { const src = o.pgKey && J[o.pgKey] ? J[o.pgKey] : o, L = src.mat ? src.mat.L : [], seen = new Set(), U = L.filter((z) => !seen.has(z.id) && seen.add(z.id));
      if (!U.length) return (src.proc === 'cg' && (S.gx[`${src.con}|${src.ln}`] || {}).in) ? '<span class="d-ok">입고 완료</span><small>도금 주문진도 기준 · 이어진 발주 없음</small>' : (() => { const x = o.cx || {}, t = x.cst || '', cl = /매치 완료|소재 있음/.test(t) ? 'd-ok' : t === '소재 없음' ? 'd-bd' : 'd-in'; return `<span class="${cl}">${esc(t || '소재 정보 없음')}</span><small>${x.mk === '자가재' ? '자가재' + (x.pg ? ` · 도금 계약 ${esc(x.pg.replace('|', '-'))}(일정 자료 없음)` : '') : x.pno ? `소재 발주 ${esc(x.pno)}` : '주문에 붙은 발주 없음'}${x.mch > 0.05 ? ` · 매치 ${n0(x.mch)}t` : ''}${x.mat > 0.05 ? ` · 소재 재고 ${n0(x.mat)}t` : ''}</small>`; })();
      return U.map((z) => { const P = z.P, q = P.ordT ? `발주 ${n0(P.ordT)}t · 입고 ${n0(P.gotT || 0)}t` : '';
        return `<div class="d-po"><b>${esc(supS(P.sup) || '업체 미확인')}</b> ${esc(String(P.kind || '').replace(/\(.*\)/, ''))} <i>${esc(z.id)}</i><small>${q}${q ? ' · ' : ''}${z.done ? '<span class="d-ok">입고 완료</span>' : z.late && z.d < TODAY ? `<span class="d-bd">${md(z.d)} 예정 경과 · ${P.cls === 'POSCO' ? '포스코 진행 중' : '잔'} ${n0(z.t)}t</span>` : `<span class="d-in">${md(z.d)} 입고 예정 · ${P.cls === 'POSCO' ? '포스코 진행 중' : '잔'} ${n0(z.t)}t</span>`}</small></div>`; }).join(''); };
    const rows = c.ks.slice().sort((x, y) => y[1] - x[1]).map(([k, t]) => { const o = J[k], r = R.job[k], pg = o.pgKey && J[o.pgKey] && R.job[o.pgKey] ? o.pgKey : '', kids = (o.kids || []).filter((x) => J[x] && R.job[x]), s3 = st3(k), gi = gOf[k];
      const cgT = o.proc === 'cg' ? `<span class="m-c cg">${r.l} ${dr(r)}</span>${o.auto ? '<small>자가재(컬러 계약에서 자동)</small>' : ''}` : pg ? `<span class="m-c cg">${R.job[pg].l} ${dr(R.job[pg])}</span><small>${esc(nameOf(J[pg]))} · ${n0(J[pg].t)}t</small>` : '<span class="m-no">도금 없음</span>';
      const ccT = o.proc !== 'cg' ? `<span class="m-c cc">${r.l} ${dr(r)}</span>` : kids.length ? (() => { const G2 = new Map(); kids.forEach((x) => { const k2 = `${R.job[x].l}|${itemTxt(J[x])}`, g = G2.get(k2) || { l: R.job[x].l, it: itemTxt(J[x]), s: R.job[x].sD, e: R.job[x].eD, t: 0, n: 0 }; G2.set(k2, g); if (R.job[x].sD < g.s) g.s = R.job[x].sD; if (R.job[x].eD > g.e) g.e = R.job[x].eD; g.t += J[x].t; g.n++; }); return [...G2.values()].sort((a2, b2) => a2.s.localeCompare(b2.s) || b2.t - a2.t).map((g) => `<div class="d-kd"><span class="m-c cc">${g.l} ${g.s === g.e ? md(g.s) : `${md(g.s)}~${md(g.e)}`}</span> ${esc(g.it)} ${n0(g.t)}t · ${g.n}건</div>`).join(''); })() : '<span class="m-no">도금 판매</span>';
      return `<tr><td class="d-k"><b>${esc(nameOf(o))}</b>${GS[gi] && GS[gi].no ? ' ' + bdg(gi) : ''}</td><td>${esc(steelTxt(o) || '-')}${o.proc === 'cg' ? '' : ` · <b>${esc(itemTxt(o))}</b>`}</td><td>${o.thk} × ${o.wdt}</td><td><b>${n0(t)}</b> / ${n0(o.t)}</td><td class="d-m">${matTxt(o)}</td><td>${cgT}</td><td>${ccT}</td><td>${o.due ? md(o.due) : '-'} ${s3 === 'l' ? `<b class="bd">${-r.slack}일 경과 예상</b>` : s3 === 'p' ? '<b class="pd">이미 경과</b>' : '<b class="okc">납기 내</b>'}</td></tr>`; }).join('');
    return `<div class="m-det" id="m-det"><div class="d-h"><b>${l} · ${md(day)}(${wd(day)}) 작업 ${c.ks.length}건 · ${n0(c.t)}t</b><button type="button" class="d-x" data-cx="1">닫기</button></div><div class="d-w"><table class="m-f d-t" data-v3="off"><colgroup><col style="width:14%"><col style="width:9%"><col style="width:8%"><col style="width:7%"><col style="width:22%"><col style="width:13%"><col style="width:18%"><col style="width:9%"></colgroup><thead><tr><th>계약번호-행번</th><th>강종 · 품명</th><th>두께 × 폭</th><th>이날 / 주문(t)</th><th>소재 발주 → 입고</th><th>도금</th><th>컬러</th><th>납기</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  function matrix() {   // 일정표: 날짜 가로 · 라인 세로(엑셀 가동계획과 같은 모양) — 위에 소재 연결 줄, 아래에 날짜별 생산
    const { GS, gOf, hit, bdg, flt, rng, lns } = fctx(), N = buckets().N, ds = [...Array(N)].map((_, i) => i);
    const lines = Object.keys(R.lines).sort((a, b) => (isCG(b) - isCG(a)) || a.localeCompare(b));
    MXC = {}; const D = {}; lines.forEach((l) => { D[l] = {}; });
    Object.values(J).forEach((o) => { const g = GS[gOf[o.key]]; if (!hit(g)) return; const r = R.job[o.key], late = st3(o.key) === 'l', nm = o.proc === 'cg' ? steelTxt(o) : itemTxt(o);
      Object.entries(r.seg).forEach(([i, t]) => { if (t <= 0.05) return; const c = D[r.l][i] || (D[r.l][i] = { t: 0, lt: 0, it: {}, g: {}, ok: 0, unk: 0, ks: [] }); c.ks.push([o.key, t]); c.t += t; if (late) c.lt += t; c.it[nm] = (c.it[nm] || 0) + t; if (g.no) c.g[gOf[o.key]] = (c.g[gOf[o.key]] || 0) + t; else if (g.kind !== 'ok') c.unk += t; else c.ok += t; }); });
    const IN = {}; GS.forEach((g, gi) => { if (g.d && hit(g)) { const i = g.late ? 'pre' : Math.max(0, dIdx(ST.start, g.d)); (IN[i] || (IN[i] = [])).push(gi); } });   // 12/21 사용자 '전부 1/1 에 들어오는 거 맞나': 시작일 전 입고분은 첫날 칸이 아니라 '시작 전' 칸에 실제 날짜로
    const PRE = !!IN.pre, preTh = PRE ? `<th class="m-pre">${md(ST.start)} 전<u>입고</u></th>` : '', preTd = PRE ? '<td class="m-pre"></td>' : '';
    const we = (i) => /[토일]/.test(wd(addD(ST.start, i)));
    const inTxt = (g) => (g.late ? (g.od < TODAY ? `<b class="bd">${md(g.od)} 예정 경과</b>` : `<b>${md(g.od)}(${wd(g.od)}) 입고 예정</b>`) : `<b>${md(g.d)}(${wd(g.d)})</b>`);
    const head = `<tr><th class="m-l" colspan="2">라인</th>${preTh}${ds.map((i) => { const d = addD(ST.start, i); return `<th class="${we(i) ? 'm-we' : ''}${d === TODAY ? ' m-td' : ''}">${i === 0 || d.slice(8) === '01' ? `<small>${+d.slice(5, 7)}월</small>` : ''}${+d.slice(8, 10)}<u>${wd(d)}</u></th>`; }).join('')}<th class="m-s">계</th></tr>`;
    const inRow = `<tr class="m-in"><th class="m-l" colspan="2">소재 입고</th>${(PRE ? ['pre'] : []).concat(ds).map((i) => `<td class="${i === 'pre' ? 'm-pre' : we(i) ? 'm-we' : ''}">${(IN[i] || []).slice().sort((x, y) => GS[x].no - GS[y].no).map((gi) => { const g = GS[gi]; return `<div class="m-a" data-g="${gi}" title="${esc(`${g.sup} ${g.stl} ${n0(g.mt)}t · ${g.late ? `${md(g.od)} ${g.od < TODAY ? '예정 경과' : '입고 예정(시작일 전)'}` : `${md(g.d)} 입고 예정`}`)}">${bdg(gi)}<b>${n0(g.mt)}</b>${g.late ? `<i class="${g.od < TODAY ? 'bd' : ''}">${md(g.od)} ${g.od < TODAY ? '예정 경과' : '입고 예정'}</i>` : ''}</div>`; }).join('')}</td>`).join('')}<td class="m-s">${n0(GS.filter((g) => g.d && hit(g)).reduce((a, g) => a + Math.round(g.mt), 0))}</td></tr>`;
    const body = lines.map((l) => { const cg = isCG(l); let sum = 0;
      const tds = ds.map((i) => { const c = D[l][i], e = rcOf(l, i), mk = e ? (e.m || []).filter((v) => !/^(샘플|test)$/i.test(v)).map((v) => v.replace(/\(.*$/, '').replace(/^계획휴지$/, '휴지')).concat(e.s ? [`STS ${e.s}`] : []).join(' ') : '';
        if (!c) return `<td class="${we(i) ? 'm-we' : ''}${e && e.h === 0 ? ' m-stop' : ''}"${mk ? ` title="${esc(mk)}"` : ''}>${e && e.h === 0 ? `<em>${esc(mk || '정지')}</em>` : mk ? `<em class="m-mk">${esc(mk)}</em>` : ''}</td>`;
        sum += c.t; const its = Object.entries(c.it).sort((x, y) => y[1] - x[1]), gs = Object.keys(c.g).sort((x, y) => GS[x].no - GS[y].no), lt = c.lt > c.t / 2;
        const tip = `${l} ${md(addD(ST.start, i))} ${n0(c.t)}t\n` + its.map(([k, v]) => `${k} ${n0(v)}t`).join('\n') + (gs.length || c.unk > 0.5 ? '\n' + gs.map((gi) => `${GS[gi].no}번 ${GS[gi].sup} ${GS[gi].stl} ${n0(c.g[gi])}t`).concat(c.ok > 0.5 ? [`입고 완료 소재 ${n0(c.ok)}t`] : [], c.unk > 0.5 ? [`입고 대기 · 소재 없음 ${n0(c.unk)}t`] : []).join('\n') : '') + (c.lt > 0.5 ? `\n납기 경과 예상 ${n0(c.lt)}t` : '') + (mk ? `\n${mk}${e.h != null ? ` · 가동 ${e.h}시간` : ''}` : '');
        MXC[`${l}|${i}`] = c; return `<td class="m-p ${cg ? 'f-' + (its[0][0] === 'AL-STS' ? 'AL' : its[0][0]) : 'f-cc'}${lt ? ' m-lt' : ''}${we(i) ? ' m-we' : ''}${MXSEL === `${l}|${i}` ? ' m-sel' : ''}" data-c="${l}|${i}" data-g="${gs.join(' ')}" title=""${esc(tip)}"><b>${n0(c.t)}</b>${its.map(([k]) => `<span>${esc(k)}</span>`).join('')}${gs.length ? `<div class="m-n">${gs.slice(0, 3).map((gi) => `<span class="m-bt">${bdg(gi)}${n0(c.g[gi])}</span>`).join('')}</div>` : ''}${c.lt > 0.5 && !lt ? `<em class="m-mk">경과 ${n0(c.lt)}</em>` : ''}${mk ? `<em class="m-mk">${esc(mk)}</em>` : ''}</td>`; }).join('');
      return `<tr class="${cg ? 'm-cg' : 'm-cc'}"><th class="m-l" colspan="2">${l}</th>${preTd}${tds}<td class="m-s">${n0(sum)}</td></tr>`; }).join('');
    // 소재 연결 줄: 번호 붙은 입고분마다 한 줄(업체 · 강종 · 입고 → 도금 → 컬러 → 완료 · 납기)
    const num = GS.map((g, gi) => [g, gi]).filter(([g]) => g.no && hit(g)).sort((x, y) => x[0].no - y[0].no);
    const rest = (kd) => { const a2 = GS.filter((g) => !g.no && g.kind === kd && hit(g)).flatMap((g) => g.ks).filter((k) => !J[k].auto); return [a2.length, a2.reduce((x, k) => x + J[k].t, 0)]; };
    const [okN, okT] = rest('ok'), [ukN, ukT] = rest('unk');
    const srow = ([g, gi]) => { const cgK = g.ks.filter((k) => J[k].proc === 'cg'), ccK = g.ks.filter((k) => J[k].proc !== 'cg'), fin = g.ks.filter((k) => !J[k].auto), late = fin.filter((k) => st3(k) === 'l'), past = fin.filter((k) => st3(k) === 'p'), end = g.ks.map((k) => R.job[k].eD).sort().pop();
      const its = [...new Set(ccK.map((k) => itemTxt(J[k])))];
      return `<tr data-g="${gi}"><td>${bdg(gi)}</td><td><b>${esc(g.sup)}</b></td><td class="m-st">${esc(g.stl)}</td><td>${inTxt(g)} ${n0(g.mt)}t</td><td>${cgK.length ? `<span class="m-c cg">${lns(cgK)} ${rng(cgK)}</span>` : '<span class="m-no">-</span>'}</td><td>${ccK.length ? `<span class="m-c cc">${lns(ccK)} ${rng(ccK)}</span> ${esc(its.join(' · '))}` : '<span class="m-no">도금 판매</span>'}</td><td><b>${md(end)}</b></td><td>${late.length ? `<b class="bd">납기 경과 예상 ${late.length}건</b>` : past.length === fin.length ? `<b class="pd">이미 납기 경과 ${past.length}건</b>` : '<b class="okc">납기 내</b>'} · ${fin.length}건 ${n0(fin.reduce((a2, k) => a2 + J[k].t, 0))}t</td></tr>`; };
    const stockRow = (kd, nm, note) => { const ks = GS.filter((g) => !g.no && g.kind === kd && hit(g)).flatMap((g) => g.ks), fin = ks.filter((k) => !J[k].auto); if (!fin.length) return '';
      const cgK = ks.filter((k) => J[k].proc === 'cg'), ccK = ks.filter((k) => J[k].proc !== 'cg'), late = fin.filter((k) => st3(k) === 'l'), past = fin.filter((k) => st3(k) === 'p'), end = ks.map((k) => R.job[k].eD).sort().pop();
      return `<tr class="m-stk"><td></td><td colspan="2"><b>${nm}</b></td><td>${note}</td><td>${cgK.length ? `<span class="m-c cg">${lns(cgK)} ${rng(cgK)}</span>` : '<span class="m-no">-</span>'}</td><td>${ccK.length ? `<span class="m-c cc">${lns(ccK)} ${rng(ccK)}</span>` : '<span class="m-no">도금 판매</span>'}</td><td><b>${md(end)}</b></td><td>${late.length ? `<b class="bd">납기 경과 예상 ${late.length}건</b> · ` : ''}${past.length ? `<b class="pd">이미 납기 경과 ${past.length}건</b> · ` : ''}${fin.length}건 ${n0(fin.reduce((a2, k) => a2 + J[k].t, 0))}t</td></tr>`; };
    const sum = `<div class="m-sum"><table class="m-f m-sf" data-v3="off"><colgroup><col style="width:5%"><col style="width:13%"><col style="width:7%"><col style="width:17%"><col style="width:12%"><col style="width:22%"><col style="width:7%"><col style="width:17%"></colgroup><thead><tr><th>번호</th><th>업체</th><th>강종</th><th>소재 입고</th><th>도금</th><th>컬러</th><th>생산 완료</th><th>납기</th></tr></thead><tbody>${num.map(srow).join('') || ''}${stockRow('ok', '입고 완료', '소재 재고 · 매치 완료')}${stockRow('wait', '입고 대기', '<b class="uk">발주는 있고 입고일 자료 없음</b>')}${stockRow('none', '소재 없음', '<b class="bd">컬러 주문진도 소재 없음</b>')}${stockRow('end', '생산 종료 주문', '<b class="bd">MES 에 생산 종료일이 있는 주문</b>')}${stockRow('unk', '소재 정보 없음', '<b class="uk">주문진도에 없는 주문</b>')}</tbody></table>
      <div class="m-rest">번호 = 입고일을 아는 소재 발주 · 번호 없는 줄 = 컬러 주문진도의 소재 상태(매치 완료 · 소재 있음 = 입고 완료 / 입고 대기 / 소재 없음). 입고 대기 · 소재 없음 주문은 입고일을 몰라 소재가 있는 것으로 보고 편성했습니다</div></div>`;
    const det = cellDetail(GS, gOf, bdg);
    return `${flt}${sum}<div class="g-wrap m-wrap"><table class="g-m" data-v3="off"><colgroup><col class="m-c1"><col class="m-c1b">${PRE ? '<col class="m-cp">' : ''}${'<col>'.repeat(N)}<col class="m-cs"></colgroup><thead>${head}</thead><tbody>${inRow}${body}</tbody></table></div><div class="m-hint">칸 읽는 법: 숫자 = 그날 생산 톤 · 아래 글자 = 품명(도금은 강종) · 번호 = 위 표의 입고 예정 소재를 기다렸다가 만드는 물량. 번호가 없는 칸은 입고일을 모르는 물량입니다(소재 상태는 위 표). 칸을 누르면 그날 작업(계약번호-행번 · 소재 발주 · 입고 · 도금 · 컬러)이 아래에 나옵니다</div>${det}`;
  }
  function calTable() {   // 달력: 주마다 소재 입고 · 도금 · 컬러 세 줄
    const { GS, gOf, hit, bdg, flt } = fctx();
    const N = buckets().N, D = { in: {}, cg: {}, cc: {} };
    const put = (ln, i, key, a, bq, t, gi, late) => { const L = D[ln][i] || (D[ln][i] = new Map()), c = L.get(key) || { a, b: bq, t: 0, lt: 0, g: new Set(), od: '', gt: {} }; L.set(key, c); c.t += t; if (late) c.lt += t; c.g.add(gi); c.i = i; c.gt[gi] = (c.gt[gi] || 0) + t; return c; };
    GS.forEach((g, gi) => { if (!g.d || !hit(g)) return; const c = put('in', Math.max(0, dIdx(ST.start, g.late ? ST.start : g.d)), g.sup + '|' + g.stl + '|' + (g.late ? 1 : 0), g.sup, g.stl, g.mt, gi, g.late); if (g.late) c.od = g.od; });
    Object.values(J).forEach((o) => { if (!hit(GS[gOf[o.key]])) return; const r = R.job[o.key], cg = o.proc === 'cg', nm = cg ? steelTxt(o) : [steelTxt(o), itemTxt(o)].filter(Boolean).join(' '), late = st3(o.key) === 'l';
      Object.entries(r.seg).forEach(([i, t]) => { if (t > 0.05) put(cg ? 'cg' : 'cc', +i, r.l + '|' + nm, r.l, nm, t, gOf[o.key], late); }); });
    const lanes = [['in', '소재 입고'], ['cg', '도금'], ['cc', '컬러']].filter(([ln]) => Object.keys(D[ln]).length);
    const rng = (ks) => { const s0 = ks.map((k) => R.job[k].sD).sort()[0], e0 = ks.map((k) => R.job[k].eD).sort().pop(); return s0 === e0 ? md(s0) : `${md(s0)}~${md(e0)}`; };
    const lns = (ks) => [...new Set(ks.map((k) => R.job[k].l))].sort().join(' · ');
    const useOf = (gi) => { const g = GS[gi], cgK = g.ks.filter((k) => J[k].proc === 'cg'), ccK = g.ks.filter((k) => J[k].proc !== 'cg'), t = (cgK.length ? cgK : ccK).reduce((x, k) => x + J[k].t, 0);
      return `<div class="ks u">${t - g.mt > 0.5 ? `대상 주문 ${n0(t)}t` : `사용 ${n0(t)}t${g.mt - t > 0.5 ? ` · 잔여 ${n0(g.mt - t)}t` : ''}`}</div>${cgK.length ? `<div class="ks">→ 도금 ${lns(cgK)} ${rng(cgK)}</div>` : ''}${ccK.length ? `<div class="ks">→ 컬러 ${lns(ccK)} ${rng(ccK)}</div>` : ''}`; };
    const srcOf = (c) => { const B = [...c.g].filter((gi) => GS[gi].no).sort((x, y) => GS[x].no - GS[y].no), sum = (kd) => [...c.g].filter((gi) => !GS[gi].no && GS[gi].kind === kd).reduce((x, gi) => x + c.gt[gi], 0), ok = sum('ok'), unk = sum('unk'), one = B.length + (ok > 0.05) + (unk > 0.05) === 1;
      const it = B.slice(0, 6).map((gi) => `<span class="kv">${bdg(gi)}${one ? '' : `${n0(c.gt[gi])}t`}</span>`).concat(B.length > 6 ? [`<span class="kv">외 ${B.length - 6} ${n0(B.slice(6).reduce((x, gi) => x + c.gt[gi], 0))}t</span>`] : [], ok > 0.05 ? [`<span class="kv">입고 완료${one ? '' : ` ${n0(ok)}t`}</span>`] : [], unk > 0.05 ? [`<span class="kv uk">소재 미확인${one ? '' : ` ${n0(unk)}t`}</span>`] : []);
      return `<div class="kn">${it.join('')}</div>`; };
    const chip = (ln, c) => { const lt = ln !== 'in' && c.lt > c.t / 2, tip = ln === 'in' ? `${c.a} ${c.b} ${n0(c.t)}t 입고 예정${c.od ? ` · ${md(c.od)} 예정 경과` : ''}` : `${c.a} ${c.b} ${n0(c.t)}t 생산${c.lt > 0.5 ? ` · 납기 경과 예상 ${n0(c.lt)}t` : ''}`;
      return `<div class="ck ${ln}${lt ? ' lt' : ''}${c.od ? ' od' : ''}" data-g="${[...c.g].join(' ')}" data-i="${c.i}" title="${esc(tip)}">${ln === 'in' ? [...c.g].map(bdg).join('') : ''}<b>${esc(c.a)}</b><span>${esc(c.b || '-')}</span><i>${n0(c.t)}t</i>${c.od ? `<em class="w">${md(c.od)} 예정 경과</em>` : lt ? '<em class="w">납기 경과 예상</em>' : ''}${ln === 'in' ? [...c.g].map(useOf).join('') : srcOf(c)}</div>`; };
    const rcTag = (i) => { const a = []; Object.keys(R.lines).forEach((l) => { const e = rcOf(l, i); if (!e) return; const m = (e.m || []).filter((v) => !/^(샘플|test)$/i.test(v)).map((v) => v.replace(/\(.*$/, '')).join(' '); if (e.h === 0) a.push(`${l} ${m || '정지'}`); else if (m || e.h < 20) a.push(`${l} ${m ? m + ' ' : ''}${e.h}h`); }); return a.length ? `<em class="rcm">${a.map(esc).join('<br>')}</em>` : ''; };
    const off0 = 0, W = Math.ceil(N / 7); let h = '';
    for (let w = 0; w < W; w++) { const ix = [...Array(7)].map((_, j) => w * 7 + j - off0), on = (i) => i >= 0 && i < N;
      if (w > 0 && !ix.some((i) => on(i) && (D.in[i] || D.cg[i] || D.cc[i]))) { h += `<tr class="c-h c-z"><th class="c-l"></th><th colspan="7">${md(addD(ST.start, Math.max(0, ix[0])))}~${md(addD(ST.start, Math.min(N - 1, ix[6])))} 입고 · 생산 없음</th></tr>`; continue; }
      h += `<tr class="c-h"><th class="c-l"></th>${ix.map((i, j) => { const d = addD(ST.start, i); return `<th class="${on(i) ? '' : 'c-off'}${/[토일]/.test(wd(d)) ? ' c-we' : ''}${d === TODAY ? ' c-td' : ''}">${i === 0 || d.slice(8) === '01' || (w === 0 && j === 0) ? `<small>${+d.slice(5, 7)}월</small>` : ''}${+d.slice(8, 10)}<u>${wd(d)}</u>${on(i) ? rcTag(i) : ''}</th>`; }).join('')}</tr>`;
      lanes.forEach(([ln, nm], li) => { h += `<tr class="c-r l-${ln}${li === lanes.length - 1 ? ' last' : ''}"><th class="c-l">${nm}</th>${ix.map((i, j) => `<td class="${on(i) ? '' : 'c-off'}${on(i) && /[토일]/.test(wd(addD(ST.start, i))) ? ' c-we' : ''}">${on(i) && D[ln][i] ? [...D[ln][i].values()].sort((x, y) => y.t - x.t).map((c) => chip(ln, c)).join('') : ''}</td>`).join('')}</tr>`; }); }
    const nck = Object.values(D).reduce((x, m) => x + Object.values(m).reduce((y, L) => y + L.size, 0), 0);
    return `${flt}<div class="g-wrap"><table class="g-c${nck > 45 ? ' dense' : ''}" data-v3="off"><colgroup><col class="cw0">${'<col>'.repeat(7)}</colgroup><tbody>${h}</tbody></table></div>`;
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
  function lateTable() {
    const el = $('sc-late'), js = Object.values(J).filter((o) => !o.auto), late = js.filter((o) => st3(o.key) === 'l');
    if (!Object.keys(J).length) { el.innerHTML = ''; return; }
    const D = {}; late.forEach((o) => { const k = `${o.due}|${itemTxt(o)}`, r = R.job[o.key], z = D[k] || (D[k] = { due: o.due, it: itemTxt(o), n: 0, t: 0, m: 0, e: '', l: new Set() }); z.n++; z.t += o.t; z.m = Math.max(z.m, -r.slack); if (r.eD > z.e) z.e = r.eD; z.l.add(r.l); });
    const rows = Object.values(D).sort((a, b) => a.due.localeCompare(b.due) || b.t - a.t).map((z) => `<tr><td>${md(z.due)}</td><td>${esc(z.it)}</td><td>${z.n}</td><td>${n0(z.t)}</td><td>${[...z.l].join(' · ')}</td><td>${md(z.e)}</td><td class="bd">${z.m}일</td></tr>`).join('');
    const past = js.filter((o) => st3(o.key) === 'p');
    el.innerHTML = `<div class="hd2 g-h"><b>납기 경과 예상</b><span>납기일 · ${late.some((o) => o.proc !== 'cg') ? '품명' : '강종'}별</span></div>${late.length ? `<table class="g-l" data-v3="off"><thead><tr><th>납기</th><th>${late.some((o) => o.proc !== 'cg') ? '강종 · 품명' : '강종'}</th><th>건</th><th>톤</th><th>라인</th><th>생산 완료</th><th>경과</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="2">계</th><td>${late.length}</td><td>${n0(late.reduce((a, o) => a + o.t, 0))}</td><td colspan="3"></td></tr></tfoot></table>` : '<p class="g-ok">없음</p>'}${past.length ? `<p class="g-pp">이미 납기 경과 <b>${past.length}건 · ${n0(past.reduce((a, o) => a + o.t, 0))}t</b> — ${md(past.map((o) => R.job[o.key].sD).sort()[0])}~${md(past.map((o) => R.job[o.key].eD).sort().pop())} 생산</p>` : ''}`;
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
  function add() {
    const txt = ($('sc-in').value || '').trim(); if (!txt) { $('sc-note').innerHTML = '<b>넣을 것이 없습니다</b> · 계약번호-행번을 붙여 넣으세요'; return; }
    const p = C.parse(txt); if (p.err) { $('sc-note').innerHTML = `<b>읽지 못함</b> · ${esc(p.err)}`; return; }
    const mode = document.querySelector('input[name="mode"]:checked').value;
    ST.texts.push(txt); ST.del = ST.del.filter((k) => !p.rows.some((o) => o.key === k));
    build();
    if (mode === 'reroll') plan('reroll');
    log(`${p.rows.length}건 편성(${mode === 'reroll' ? '전체 재편성' : '추가 편성'})`);
    $('sc-in').value = ''; render();
  }
  function moveKey(k, to) {   // 같은 라인 안 순서 바꿈 → 그 순서 그대로(뒤는 다시 계산)
    const l = J[k].line, s = ST.seq[l], i = s.indexOf(k); if (i < 0 || to < 0 || to >= s.length || to === i) return;
    s.splice(i, 1); s.splice(to, 0, k); log(`${nameOf(J[k])} ${i + 1} → ${to + 1}번째`); render();
  }
  function bind() {
    $('sc-add').onclick = add;
    $('sc-clear').onclick = () => { if (!Object.keys(J).length || confirm('이 판의 일을 모두 비울까요? (저장한 판은 그대로)')) { const h = ST.hist; ST = fresh(); ST.hist = h; log("초기화"); build(); render(); } };
    document.querySelectorAll('.add .o').forEach((x) => x.addEventListener('change', () => document.querySelectorAll('.add .o').forEach((y) => y.classList.toggle('on', y.querySelector('input').checked))));
    $('sc-addtg').onclick = () => { ADDOPEN = !ADDOPEN; render(); if (ADDOPEN) $('sc-in').focus(); };
    $('sc-usecal').onchange = (e) => { ST.useCal = e.target.checked; plan('reroll'); log(`가동 일정 ${ST.useCal ? '반영' : '반영 안 함'} 재편성`); render(); };
    $('sc-famwin').onchange = (e) => { ST.famWin = e.target.checked; plan('reroll'); log(`도금 강종 구간 맞춤 ${ST.famWin ? '켬' : '끔'} 재편성`); render(); };
    $('sc-part').onclick = (e) => { const b = e.target.closest('button'); if (!b || (b.dataset.p === '1') === !!ST.part) return; ST.part = b.dataset.p === '1'; build(); plan('reroll'); log(`소재 입고 기준 ${ST.part ? '입고분 먼저 생산' : '전량 입고 후 생산'} 재편성`); render(); };
    $('sc-rule').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.r === ST.rule) return; ST.rule = b.dataset.r; plan('reroll'); log(`추천 순서 ${RULES[ST.rule]} 재편성`); render(); };
    $('sc-start').onchange = (e) => { if (!e.target.value) return; ST.start = e.target.value; log(`시작일 ${md(ST.start)}`); render(); };
    $('sc-grid').onmouseover = (e) => { const mw = document.querySelector('#sc-grid .g-m'); if (mw) { const h = e.target.closest('[data-g]'), box = document.getElementById('sc-grid'); box.querySelectorAll('.m-hl').forEach((x) => x.classList.remove('m-hl')); const g = h && h.dataset.g ? new Set(h.dataset.g.split(' ')) : null; box.classList.toggle('m-dim', !!g); if (g) box.querySelectorAll('[data-g]').forEach((x) => { if (x.dataset.g && x.dataset.g.split(' ').some((v) => g.has(v))) x.classList.add('m-hl'); }); return; }
      const c = e.target.closest('.g-c .ck'), t = document.querySelector('#sc-grid .g-c'); if (!t) return; t.querySelectorAll('.ck.hl').forEach((x) => x.classList.remove('hl')); t.classList.toggle('dim', !!c); const sv = t.parentElement.querySelector('svg.c-ln'); if (sv) { sv.classList.toggle('dim', !!c); sv.querySelectorAll('path.hl').forEach((x) => x.classList.remove('hl')); } if (!c) return; const g = new Set(c.dataset.g.split(' ')); if (sv) sv.querySelectorAll('path[data-g]').forEach((x) => { if (x.dataset.g.split(' ').some((v) => g.has(v))) x.classList.add('hl'); }); t.querySelectorAll('.ck').forEach((x) => { if (x.dataset.g.split(' ').some((v) => g.has(v))) x.classList.add('hl'); }); };
    $('sc-grid').addEventListener('click', (e) => { const cc = e.target.closest('[data-c]'), cx = e.target.closest('[data-cx]'); if (cc || cx) { MXSEL = cx || MXSEL === cc.dataset.c ? '' : cc.dataset.c; grid(); const d = document.getElementById('m-det'); if (d && cc) d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      const a = e.target.closest('[data-fs]'), b2 = e.target.closest('[data-fl]'); if (a) { FSUP = a.dataset.fs; grid(); } else if (b2) { FSTL = b2.dataset.fl; grid(); } });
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
  async function loadSaves() {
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
      const [e1, e2] = await Promise.all([GP.latest('capcalc.enc.json'), GP.latest('sched.enc.json')]);
      if (!e1 || !e2) throw new Error('자료 없음');
      B = await GP.decryptJSON(e1, pw); S = await GP.decryptJSON(e2, pw); PW = pw;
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
