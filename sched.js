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
      if (c && c.pg) { const k = c.pg.replace('|', '-'); if (!ST.del.includes(k)) (kidsOf[k] || (kidsOf[k] = [])).push(o); }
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
      if (stock || P.done || !P.arr.length) { L.push({ id, P, done: true }); return; }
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
  const capDay = (l, i) => Math.max(0, C.capOf(l) - (ST.stops[`${l}|${addD(ST.start, i)}`] || 0) * 60);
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
    advance(l, clk, ch);
    if (capDay(l, clk.i) - clk.u <= 1e-6) { clk.i++; clk.u = 0; }
    const s = { i: clk.i, u: clk.u }, seg = {};
    advance(l, clk, run, (i, m) => { seg[i] = (seg[i] || 0) + m / run * o.t; });
    const e = { i: clk.i, u: clk.u };
    const endD = addD(ST.start, e.i), slack = o.due ? dIdx(endD, o.due) : null;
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

  /* ── 그리기 */
  const pct = (x) => `${(x / NDAY * 100).toFixed(3)}%`;
  const vx = (x) => x + dIdx(V0, ST.start);   // 시작일 기준 x → 보이는 첫날 기준
  const nameOf = (o) => `${o.con}-${o.ln}`;
  const pnB = (o, cls = 'pn') => (o.proc === 'cg' ? '' : `<i class="${cls}">${esc(o.label || o.item || '')}</i>`);
  const steelTxt = (o) => (o.proc === 'cg' ? o.item : o.steel || '');
  function render() {
    plan('append');
    $('sc-dirty').hidden = !DIRTY; $('sc-dirty').textContent = `저장 안 한 변경 ${DIRTY}`;
    $('sc-note').innerHTML = NOTE ? `<b>읽지 못함</b> · ${esc(NOTE)}` : Object.keys(J).length ? `<b>${Object.keys(J).length}건</b> · 컬러 ${Object.values(J).filter((o) => o.proc !== 'cg').length} · 도금 ${Object.values(J).filter((o) => o.proc === 'cg').length}(자가재 자동 ${Object.values(J).filter((o) => o.auto).length}) · ${n0(Object.values(J).reduce((s, o) => s + o.t, 0))}t` : '계약번호-행번을 넣고 <b>넣기</b>';
    document.querySelectorAll('#sc-rule button').forEach((b) => b.classList.toggle('on', b.dataset.r === ST.rule));
    $('sc-start').value = ST.start;
    const has = Object.keys(J).length > 0;
    if (has && !J[SEL]) SEL = (Object.values(J).filter((o) => R.job[o.key] && R.job[o.key].slack != null).sort((a, b) => R.job[a.key].slack - R.job[b.key].slack)[0] || Object.values(J).find((o) => o.proc !== 'cg') || Object.values(J)[0]).key;
    if (!has) SEL = '';
    if (!EDL || !R.lines[EDL]) EDL = Object.keys(R.lines)[0] || '';
    kpi(); cal(); weekCal(); side(); edit();
  }
  function kpi() {
    const js = Object.values(J), cc = js.filter((o) => o.proc !== 'cg'), cg = js.filter((o) => o.proc === 'cg');
    const days = (Ls) => Ls.filter((l) => R.lines[l]).map((l) => [l, (R.lines[l].run + R.lines[l].ch) / C.capOf(l)]);
    const dg = days(CGL), dc = days(CCL);
    const lastC = cc.map((o) => R.job[o.key].eD).sort().pop() || '';
    const nxt = []; const seenP = new Set();
    js.forEach((o) => (o.mat ? o.mat.L : []).forEach((z) => { if (!z.done && !z.late && !seenP.has(z.id)) { seenP.add(z.id); nxt.push(z); } }));
    nxt.sort((a, b) => a.d.localeCompare(b.d));
    const nx = nxt[0], nxT = nx ? nxt.filter((z) => z.d === nx.d).reduce((s, z) => s + z.t, 0) : 0;
    const lateAll = js.filter((o) => R.job[o.key].slack != null && R.job[o.key].slack < 0);
    const late = lateAll.filter((o) => o.due >= ST.start), past = lateAll.length - late.length;   // 이 일정 때문에 넘김 · 넣을 때 이미 납기 지난 주문은 따로
    const wm = js.filter((o) => R.job[o.key].E.why === '소재' && R.job[o.key].E.e > 0), wmT = wm.reduce((s, o) => s + o.t, 0);
    const lastM = wm.map((o) => o.mat.d).sort().pop();
    const K = [
      ['컬러 생산 완료일', lastC ? `${md(lastC)}<small>(${wd(lastC)})</small>` : '–', cc.length ? `컬러 ${cc.length}건 · ${n0(cc.reduce((s, o) => s + o.t, 0))}t` : '컬러 없음', ''],
      ['도금 생산일수', dg.length ? `${n1(dg.reduce((s, z) => s + z[1], 0))}<small>일</small>` : '–', dg.map(([l, d]) => `${l} ${n1(d)}`).join(' · ') || `도금 ${cg.length}건`, ''],
      ['컬러 생산일수', dc.length ? `${n1(dc.reduce((s, z) => s + z[1], 0))}<small>일</small>` : '–', dc.map(([l, d]) => `${l} ${n1(d)}`).join(' · ') || '-', ''],
      ['다음 소재입고', nx ? `${md(nx.d)}<small>(${wd(nx.d)})</small>` : '–', nx ? `${nx.P.cls} · ${n0(nxT)}t` : '미입고 없음', ''],
      ['소재 대기', `${wm.length}<small>건</small>`, wm.length ? `${n0(wmT)}t · 최종 입고 ${md(lastM)}` : '없음', ''],
      ['납기 경과', `${late.length}<small>건</small>`, `${late.length ? `${n0(late.reduce((s, o) => s + o.t, 0))}t · 최대 ${Math.max(...late.map((o) => -R.job[o.key].slack))}일` : '없음'}${past ? ` · 투입 전 경과 ${past}건` : ''}`, late.length ? 'w' : ''],
    ];
    $('sc-kpi').innerHTML = K.map(([l, v, b, c]) => `<div class="${c}"><div class="l">${l}</div><div class="v">${v}</div><div class="b">${esc(b)}</div></div>`).join('');
    $('sc-sub').textContent = `${md(ST.start)}(${wd(ST.start)}) 시작 · ${RULES[ST.rule]}`;
    $('sc-upd').innerHTML = `<i></i>MES ${esc(S.asOf || '')}`;
  }
  function pack(items, gap) {   // 겹치지 않게 줄 나눔: items [{a, b}] → row 번호
    const ends = [];
    items.sort((p, q) => p.a - q.a).forEach((z) => { let r = ends.findIndex((e) => e + gap <= z.a); if (r < 0) { r = ends.length; ends.push(0); } ends[r] = z.b; z.row = r; });
    return Math.max(1, ends.length);
  }
  const wkOf = (d) => { const f = new Date(d.slice(0, 8) + '01T00:00:00Z').getUTCDay(); return Math.ceil((+d.slice(8, 10) + (f + 6) % 7) / 7); };   // 그 달 몇째 주(월요일 시작)
  function cal() {
    const el = $('sc-tl');
    if (!Object.keys(J).length) { el.innerHTML = '<div class="empty">계약번호-행번을 넣으면 소재 입고 → 도금 → 자가재 → 컬러 일정이 여기에 그려집니다</div>'; return; }
    if (ZM === 'auto') {   // 12/21 사용자 '몇 개만 넣으면 다 겹쳐 보인다': 자동 = 이 판이 끝나는 날까지만 펼침(3~28일) — 짧은 판은 시간 단위 막대로
      V0 = ST.start; const end = Math.max(0, ...Object.values(R.job).map((r) => r.x1));
      NDAY = Math.max(3, Math.min(28, Math.ceil(end + 0.01)));
    } else NDAY = ZM;
    const BAR = NDAY <= 7, TW = Math.max(300, el.clientWidth - 150);
    const days = Array.from({ length: NDAY }, (_, k) => addD(V0, k));
    const off = dIdx(V0, ST.start), tIdx = dIdx(V0, TODAY);
    const we = (d) => /[토일]/.test(wd(d)), gt = `grid-template-columns:repeat(${NDAY},1fr)`;
    const bgc = days.map((d) => `<div class="${we(d) ? 'we' : ''}"></div>`).join('');
    const wk = []; days.forEach((d, k) => { if (k === 0 || wd(d) === '월') wk.push([k, d]); });
    const head = `<div class="head"><div class="nav"><button type="button" class="btn gh sm" data-nav="-7" aria-label="한 주 앞">‹</button><button type="button" class="btn gh sm" data-nav="0">처음</button><button type="button" class="btn gh sm" data-nav="7" aria-label="한 주 뒤">›</button><span class="zm">${[['auto', '자동'], [3, '3일'], [7, '1주'], [14, '2주'], [28, '4주']].map(([n, t]) => `<button type="button" data-zm="${n}" class="${ZM === n ? 'on' : ''}">${t}</button>`).join('')}</span></div>
      <div><div class="wk">${wk.map(([k, d], i) => `<div style="left:${pct(k)};width:${pct((wk[i + 1] ? wk[i + 1][0] : NDAY) - k)}">${((wk[i + 1] ? wk[i + 1][0] : NDAY) - k) >= 2 || NDAY <= 7 ? `${+d.slice(5, 7)}월 ${wkOf(d)}주` : ''}</div>`).join('')}</div>
      <div class="dg" style="${gt}">${days.map((d) => `<div class="${we(d) ? 'we' : ''}${d === TODAY ? ' td' : ''}">${+d.slice(8, 10)}<small>${wd(d)}</small>${BAR && NDAY <= 3 ? '<i class="hh"><span>6시</span><span>12시</span><span>18시</span></i>' : ''}</div>`).join('')}</div></div></div>`;
    const now = tIdx >= 0 && tIdx < NDAY ? `<i class="now" style="left:${pct(tIdx)}"></i>` : '';
    const lane = (cls, lab, sub, inner, h, attr = '') => `<div class="row ${cls}"><div class="lb">${lab}${sub ? `<small>${sub}</small>` : ''}</div><div class="tr" style="height:${h}px"${attr}><div class="bg" style="${gt}">${bgc}</div>${now}${inner}</div></div>`;
    const grp = (cls, t, note = '') => `<div class="grp ${cls}"><div>${t}</div><div class="gn">${note}</div></div>`;
    const chain = new Set(chainKeys(SEL));
    const js = Object.values(J), lateN = js.filter((o) => R.job[o.key].slack != null && R.job[o.key].slack < 0 && o.due >= ST.start);
    const ends = Object.keys(R.lines).map((l) => `${l} ${md(R.job[R.lines[l].keys[R.lines[l].keys.length - 1]].eD)}`).join(' · ');
    const gapD = Object.values(R.lines).reduce((a, v) => a + v.idle, 0);
    const CON = `<div class="concl"><b>${js.length}건 · ${n0(js.reduce((a, o) => a + o.t, 0))}t</b><span>생산 완료일 <b>${ends}</b></span><span class="${lateN.length ? 'bd' : ''}">납기 경과 <b>${lateN.length}건</b>${lateN.length ? ` · ${n0(lateN.reduce((a, o) => a + o.t, 0))}t` : ''}</span><span class="${gapD ? 'wn' : ''}">대기 <b>${gapD}일</b>${gapD ? '(소재 · 자가재)' : ''}</span></div>`;
    const LEG = `<div class="legend top"><b>범례</b><span>칸 = 일 생산량(t) · 건수</span><span><i style="background:var(--cg)"></i>도금</span><span><i style="background:var(--cg2)"></i>자가재 도금(자동)</span><span><i style="background:var(--cc)"></i>컬러(자가재)</span><span><i style="background:var(--cc2)"></i>컬러(외부 · 수입 소재)</span><span><i style="background:var(--bad)"></i>납기 경과</span><span><i class="pb"></i>투입 전 납기 경과</span><span><i class="gp"></i>대기(사유 표시)</span><span><i class="hz"></i>휴지 · S/D</span>${CMP ? '<span><i class="gh"></i>앞 판 위치</span>' : ''}<span><i class="dm"></i>소재입고일</span></div>`;
    let html = CON + LEG + head;
    // 소재 입고: 지금 → 입고일(◆) 점선, 같은 공급사 · 같은 날은 하나로
    html += grp('s-mat', '소재 입고');
    const selPos = new Set(chainPos(SEL)), half = NDAY > 14 ? 1.9 : 1.1;
    ['POSCO', '외부', '수입'].forEach((cl) => {
      const M = new Map();
      Object.values(J).forEach((o) => (o.mat ? o.mat.L : []).forEach((z) => { if (z.done || z.P.cls !== cl) return; const d = z.late ? ST.start : z.d, k = `${z.P.sup}|${d}|${z.late ? 1 : 0}`; const m = M.get(k) || { d, sup: z.P.sup, late: z.late, od: z.d, t: 0, ids: new Set(), stage: z.stage, how: z.how, ship: z.ship }; if (!m.ids.has(z.id)) { m.ids.add(z.id); m.t += z.t; } M.set(k, m); }));
      const items = [...M.values()].map((m) => { const x = Math.min(NDAY - half, vx(dIdx(ST.start, m.d)) + 0.5); return Object.assign(m, { x, out: vx(dIdx(ST.start, m.d)) + 0.5 > NDAY, a: x - half, b: x + half }); }).filter((m) => m.x >= 0);
      if (!items.length) { html += lane(`s-mat m-${MCLS[cl]}`, cl, '', '<span class="none">미입고 없음</span>', 30); return; }
      const nr = pack(items, 0.1), rowEnd = {};
      const inner = items.sort((p, q) => p.a - q.a).map((m) => {
        const from = rowEnd[m.row] != null ? rowEnd[m.row] : Math.max(0, tIdx + 0.5); rowEnd[m.row] = m.x;
        const sel = [...m.ids].some((id) => selPos.has(id));
        const tip = `${m.sup} · ${n1(m.t)}t · ${m.how || ''}${m.stage ? ' · 지금 ' + m.stage : ''}${m.ship ? ' · ' + m.ship : ''}${m.late ? ` · 입고 예정일 ${md(m.od)} 경과(금일 입고로 계산)` : ''}`;
        const a = Math.max(0, Math.min(from, m.x));
        return `<div class="mt ${MCLS[cl]}${sel ? ' sel' : ''}" style="top:${6 + m.row * 28}px;left:${pct(a)};width:${pct(Math.max(0, m.x - a))}" title="${esc(tip)}"><i class="trk"></i><span class="in${m.late ? ' lt' : ''}"><i></i>${m.late ? '경과 ' + md(m.od) : (m.out ? '→ ' : '') + md(m.d)} <small>${n0(m.t)}t</small></span></div>`;
      }).join('');
      html += lane(`s-mat m-${MCLS[cl]}`, cl, `${items.length}건 · ${n0(items.reduce((s, m) => s + m.t, 0))}t`, inner, 10 + nr * 28);
    });
    // 라인: 날짜 칸마다 그날 만드는 톤 · 강종 품명(하루 몇 시간짜리 일도 읽히게)
    const cells = (l) => {
      const v = R.lines[l]; if (!v) return '';
      const waits = () => { let prev = 0; return v.keys.map((k) => {   // 12/21 사용자 '빈 날은 왜 있냐' — 라인이 비는 까닭을 그 자리에 적음
        const r = R.job[k], a = prev, b = r.x0; prev = r.x1; if (b - a < 0.3) return '';
        const A = Math.max(0, vx(a)), Bx = Math.min(NDAY, vx(b)); if (Bx - A <= 0.05) return '';
        const why = r.E.why === '자가재' ? `자가재 대기(도금 ${md(addD(ST.start, r.E.e - 1))} 완료)` : r.E.why === '조건' ? `지정일 대기(${md(ST.after[k])})` : r.E.why === '소재' ? `소재 대기(${md(J[k].mat.d)} 입고)` : ST.lock[k] === '날짜' ? `${md(ST.fix[k])} 고정` : '대기';
        return `<div class="gap" style="left:${pct(A)};width:${pct(Bx - A)}" title="${esc(`${md(addD(V0, Math.floor(A)))}~ 대기 — 다음 계약 ${nameOf(J[k])}: ${why}`)}"><span>${esc(why)}</span></div>`;
      }).join(''); };
      if (BAR) {   // 짧은 판: 일마다 시간 그대로 막대(겹치지 않음) — 폭이 되는 만큼만 글자
        return v.keys.map((k) => {
          const o = J[k], r = R.job[k], a = Math.max(0, vx(r.x0)), b = Math.min(NDAY, vx(r.x1)); if (b <= 0 || a >= NDAY) return '';
          const px = (b - a) / NDAY * TW, late = r.slack != null && r.slack < 0 && o.due >= ST.start, lateP = r.slack != null && r.slack < 0;
          const cls = o.proc === 'cg' ? (o.auto ? 'cg2' : 'cg') : (o.pgKey ? 'cc' : 'cc2');
          const tip = `${nameOf(o)} · ${steelTxt(o)}${o.proc === 'cg' ? '' : ' ' + (o.label || '')} · ${o.thk}×${o.wdt} · ${n1(o.t)}t\n${md(r.sD)} ~ ${md(r.eD)} · 생산 ${Math.round(r.run)}분${r.ch > 0.5 ? ` · 전환 ${Math.round(r.ch)}분` : ''}\n납기 ${md(o.due)}${r.slack != null ? (r.slack < 0 ? ` · ${-r.slack}일 경과` : ` · 여유 ${r.slack}일`) : ''}${r.conf ? '\n⚠ ' + r.conf : ''}`;
          const txt = px >= 74 ? `<b>${n0(o.t)}<small>t</small>${ST.lock[k] ? '<em>고정</em>' : ''}${r.conf ? '<em class="w">⚠</em>' : ''}</b><span>${esc(steelTxt(o))}${o.proc === 'cg' ? '' : '·' + esc(o.label || '')} ${o.thk}×${o.wdt}</span>` : px >= 30 ? `<b>${n0(o.t)}</b>` : '';
          return `<button type="button" class="cell bx ${late ? 'bad' : lateP ? 'pbad ' + cls : cls}${chain.has(k) ? ' sel' : ''}" data-k="${esc(k)}" data-ks="${esc(k)}" data-l="${l}" data-d="${r.sD}" style="left:${pct(a)};width:calc(${pct(b - a)} - 2px)" title="${esc(tip)}">${txt}</button>`;
        }).join('') + waits() + (CMP ? v.keys.map((k) => { const g = CMP[k]; return g && g[0] === l && g[1] !== R.job[k].sD ? ghost(g, l) : ''; }).join('') : '');
      }
      const D = {}; v.keys.forEach((k) => Object.entries(R.job[k].seg).forEach(([i, t]) => { const x = +i + off; (D[x] || (D[x] = [])).push([k, t]); }));
      let s = Object.entries(D).filter(([x]) => +x >= 0 && +x < NDAY).map(([x, L]) => {
        const t = L.reduce((a, z) => a + z[1], 0), top = L.slice().sort((a, b) => b[1] - a[1])[0][0], o = J[top];
        const late = L.some(([k]) => R.job[k].slack != null && R.job[k].slack < 0 && J[k].due >= ST.start), lateP = L.some(([k]) => R.job[k].slack != null && R.job[k].slack < 0);
        const cf = L.some(([k]) => R.job[k].conf && R.job[k].sD === addD(V0, +x)), sel = L.some(([k]) => chain.has(k));
        const lk = L.some(([k]) => ST.lock[k]);
        const cls = o.proc === 'cg' ? (o.auto ? 'cg2' : 'cg') : (o.pgKey ? 'cc' : 'cc2');
        const ks = [...new Set(L.map((z) => z[0]))];
        const tip = `${l} ${md(addD(V0, +x))} · ${n0(t)}t · ${ks.length}건\n` + ks.map((k) => { const q = J[k], r = R.job[k]; return `${nameOf(q)} ${steelTxt(q)}${q.proc === 'cg' ? '' : ' ' + (q.label || '')} ${q.thk}×${q.wdt} ${n1(q.t)}t · ${md(r.sD)}~${md(r.eD)} · 납기 ${md(q.due)}${r.slack != null && r.slack < 0 ? ` (${-r.slack}일 경과)` : ''}${r.conf ? ' ⚠ ' + r.conf : ''}`; }).join('\n');
        return `<button type="button" class="cell ${late ? 'bad' : lateP ? 'pbad ' + cls : cls}${sel ? ' sel' : ''}" data-k="${esc(top)}" data-ks="${esc(ks.join(' '))}" data-l="${l}" data-d="${addD(V0, +x)}" style="left:${pct(+x)};width:${pct(1)}" title="${esc(tip)}"><b>${n0(t)}<small>t</small>${cf ? '<em class="w">⚠</em>' : lk ? '<em>고정</em>' : ''}</b><span><i class="nn">${ks.length}건</i><i class="st"> · ${esc(steelTxt(o))}${o.proc === 'cg' ? '' : '·' + esc(o.label || '')}</i></span></button>`;
      }).join('');
      s += waits();
      const after = v.keys.filter((k) => R.job[k].s.i + off >= NDAY);
      if (after.length) s += `<span class="more" title="${esc(after.map((k) => `${nameOf(J[k])} ${md(R.job[k].sD)}`).join('\n'))}">이후 ${after.length}건 ›</span>`;
      if (CMP) v.keys.forEach((k) => { const g = CMP[k]; if (g && (g[0] !== l ? false : g[1] !== R.job[k].sD)) s += ghost(g, l); });
      return s;
    };
    const offs = (l) => days.map((d, k) => { const h = ST.stops[`${l}|${d}`]; return h ? `<div class="off" style="left:${pct(k)};width:${pct(1)}" title="${md(d)} 휴지 · S/D ${h}시간 — 눌러서 고침"><span>S/D ${h}h</span></div>` : ''; }).join('');
    const lineLane = (l, gcls) => { const v = R.lines[l]; return lane(gcls, l, v ? `${v.keys.length}건 · ${n0(v.t)}t` : '없음', offs(l) + cells(l), 56, ` data-line="${l}"`); };
    const emp = (Ls) => { const e = Ls.filter((l) => !R.lines[l]); return e.length ? `${e.join(' · ')} 편성 없음` : ''; };
    html += grp('s-cg', '도금', emp(CGL));
    CGL.filter((l) => R.lines[l]).forEach((l) => { html += lineLane(l, 's-cg'); });
    // 자가재 재고: 도금 끝난 다음 날 ~ 컬러 들어가기 전까지 쌓인 톤
    const WD2 = {};
    Object.values(J).forEach((o) => { if (!o.pgKey || !R.job[o.pgKey] || !R.job[o.key]) return; const a = R.job[o.pgKey].e.i + 1, b = R.job[o.key].s.i; for (let i = a; i <= b; i++) { const x = i + off; if (x < 0 || x >= NDAY) continue; const w = WD2[x] || (WD2[x] = { t: 0, ks: [] }); w.t += o.t; w.ks.push(o.key); } });
    if (Object.values(J).some((o) => o.pgKey)) html += lane('s-cg wt', '자가재 대기', '도금 완료 → 컬러', Object.entries(WD2).map(([x, w]) => `<button type="button" class="cell wait${w.ks.some((k) => chain.has(k)) ? ' sel' : ''}" data-k="${esc(w.ks[0])}" style="left:${pct(+x)};width:${pct(1)}" title="${esc(`${md(addD(V0, +x))} 자가재 ${n0(w.t)}t · 컬러 ${w.ks.length}건 대기`)}"><b>${n0(w.t)}<small>t</small></b><span>${w.ks.length}건</span></button>`).join(''), 46);
    html += grp('s-cc', '컬러', emp(CCL));
    CCL.filter((l) => R.lines[l]).forEach((l) => { html += lineLane(l, 's-cc'); });
    const dayT = days.map((d, k) => { let g = 0, c = 0; Object.keys(J).forEach((key) => { const r = R.job[key], v = r.seg[k - off] || 0; if (isCG(r.l)) g += v; else c += v; }); return [g, c]; });
    const mx = Math.max(1, ...dayT.map(([g, c]) => g + c));
    html += `<div class="cap"><div class="lb">일별 생산<small>도금 · 컬러 t</small></div><div class="cb" style="${gt}">${dayT.map(([g, c], k) => `<div title="${md(days[k])} 도금 ${n0(g)}t · 컬러 ${n0(c)}t"><i class="c" style="height:${(c / mx * 100).toFixed(1)}%"></i><i class="g" style="height:${(g / mx * 100).toFixed(1)}%"></i></div>`).join('')}</div></div>`;
    el.innerHTML = html + '<svg class="ln" aria-hidden="true"></svg>';
    el.classList.toggle('w4', NDAY > 14); el.classList.toggle('hr', BAR);
    requestAnimationFrame(connect);
  }
  function ghost(g, l) { const a = vx(dIdx(ST.start, g[1]) + (g[2] - Math.floor(g[2]))), b = a + (g[3] - g[2]); return g[0] === l && b >= 0 && a <= NDAY ? `<i class="ghost" style="left:${pct(Math.max(0, a))};width:${pct(Math.max(0.3, Math.min(NDAY, b) - Math.max(0, a)))}"></i>` : ''; }
  function chainKeys(k) { const o = J[k]; if (!o) return []; const pg = o.proc === 'cg' ? o : o.pgKey ? J[o.pgKey] : null; return pg ? [pg.key, ...(pg.kids || [])] : [k]; }
  function chainPos(k) { return chainKeys(k).flatMap((x) => (J[x] && J[x].pos) || []); }
  function connect() {   // 고른 일: 소재 ◆ → 도금 → 컬러 점선
    const card = $('sc-tl'), svg = card.querySelector('svg.ln'); if (!svg || !SEL) return;
    const cr = card.getBoundingClientRect(), pts = [];
    const ctr = (e, side) => { const r = e.getBoundingClientRect(); return [(side === 'l' ? r.left : side === 'r' ? r.right : r.left + r.width / 2) - cr.left, r.top + r.height / 2 - cr.top]; };
    const ks = chainKeys(SEL), pg = J[ks[0]] && J[ks[0]].proc === 'cg' ? ks[0] : null;
    const pin = [...card.querySelectorAll('.mt.sel .in')][0];
    const pgB = pg ? card.querySelector(`.tr[data-line] .cell[data-ks~="${pg}"]`) : null;
    const cc = J[SEL] && J[SEL].proc !== 'cg' ? SEL : (ks[1] || null), ccB = cc ? card.querySelector(`.tr[data-line] .cell[data-ks~="${cc}"]`) : null;
    if (pin) pts.push(ctr(pin, 'c'));
    if (pgB) { pts.push(ctr(pgB, 'l')); pts.push(ctr(pgB, 'r')); }
    if (ccB) pts.push(ctr(ccB, 'l'));
    svg.setAttribute('viewBox', `0 0 ${cr.width} ${cr.height}`);
    const segs = []; for (let i = 0; i + 1 < pts.length; i++) { if (pgB && i === (pin ? 1 : 0)) continue; const [x1, y1] = pts[i], [x2, y2] = pts[i + 1]; const my = (y1 + y2) / 2; segs.push(`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`); }
    svg.innerHTML = segs.map((d) => `<path d="${d}" fill="none" stroke="var(--gold)" stroke-width="2" stroke-dasharray="5 4"/>`).join('');
  }
  function side() {
    const el = $('sc-side'), o = J[SEL];
    let h = '', h2 = '';
    if (o) {
      const r = R.job[o.key], ks = chainKeys(SEL), pg = J[ks[0]] && J[ks[0]].proc === 'cg' ? J[ks[0]] : null, cc = o.proc !== 'cg' ? o : null;
      const mats = (pg || o).mat ? (pg || o).mat.L : [];
      const st = [];
      mats.forEach((z) => st.push(z.done ? ['', `소재 ${esc(z.P.sup)}`, `${z.P.cls} · ${z.nd ? '입고일 미정(금일 입고로 계산)' : '입고 완료(재고)'} · ${esc(z.P.kind || '')}`, 'f'] : [md(z.late ? ST.start : z.d), `소재 입고 · ${esc(z.P.sup)}`, `${z.P.cls} · ${n1(z.t)}t · ${esc(z.how || '')}${z.stage ? ' · 지금 ' + esc(z.stage) : ''}${z.late ? ` · 입고 예정일 ${md(z.d)} 경과` : ''}`, z.late ? 'r' : '']));
      if (!mats.length) st.push(['', '소재', (pg || o).pos.length ? '발주 정보 없음' : o.proc === 'cg' || pg ? '소재 발주 미연결 · 재고 기준 편성' : '외부 · 수입 소재 발주 미연결 · 재고 기준 편성', '']);
      if (pg) { const q = R.job[pg.key]; st.push([md(q.sD), `도금 ${q.l} ${esc(pg.item)} ${pg.thk}×${pg.wdt}`, `${n1(pg.t)}t · ${md(q.sD)}–${md(q.eD)}${pg.auto ? ' · 자가재 자동' : ''}${q.conf ? ` · ⚠ ${esc(q.conf)}` : ''}`, '']); }
      if (pg && cc) { const w = dIdx(R.job[pg.key].eD, r.sD) - 1; st.push([md(addD(R.job[pg.key].eD, 1)), '자가재 대기', w > 0 ? `도금 완료 익일부터 · 라인 대기 ${w}일` : '도금 완료 익일 투입', '']); }
      if (cc) st.push([md(r.sD), `컬러 ${r.l} ${esc(cc.steel || '')}${pnB(cc, 'pn2')} ${cc.thk}×${cc.wdt}`, `${n1(cc.t)}t · ${md(r.sD)}–${md(r.eD)}${r.conf ? ` · ⚠ ${esc(r.conf)}` : ''}`, 'f']);
      if (o.due) st.push([md(o.due), `납기${ST.due[o.key] ? '(직접 넣음)' : ''}`, r.slack < 0 ? `${-r.slack}일 경과` : `여유 ${r.slack}일`, r.slack < 0 ? 'r' : '']);
      h += `<div class="t">선택 계약</div><h3>${esc(nameOf(o))}</h3><div class="m">${o.proc === 'cg' ? '도금' : '컬러'} · ${esc(o.grp || '')}${o.man && o.man !== '-' ? ' · ' + esc(o.man) : ''}</div>${r.slack != null && r.slack < 0 ? `<span class="chip">납기 ${-r.slack}일 경과</span>` : r.slack != null ? `<span class="chip ok">여유 ${r.slack}일</span>` : ''}
        <div class="steps">${st.map(([d, b, s, c]) => `<div class="s ${c}"><div class="d">${d}</div><div class="dot"></div><div class="x"><b>${b}</b><span>${s}</span></div></div>`).join('')}</div>`;
      const l = r.l, keys = R.lines[l].keys;
      h2 = `<div class="rec"><div class="hd2"><b>${l} 순서</b><span>${RULES[ST.rule]}</span></div>${keys.map((k, i) => { const x = J[k], q = R.job[k]; return `<button type="button" class="rl${k === SEL ? ' on' : ''}" data-k="${esc(k)}"><span class="n">${i + 1}</span><span>${esc(steelTxt(x))}${pnB(x, 'pn2')} ${x.thk}×${x.wdt} <small>${n0(x.t)}t</small></span><span class="${q.slack != null && q.slack < 0 ? 'bd' : ''}">${md(q.eD)}${q.slack != null && q.slack < 0 ? `<small>${-q.slack}일 경과</small>` : ''}</span></button>`; }).join('')}</div>`;
    } else h += '<div class="t">선택 계약</div><p class="m">-</p>';
    el.innerHTML = h;

    $('sc-prog').innerHTML = prog();
  }
  const shortCon = (o) => (/^(PGXX|PXCX)/.test(o.con) ? o.con.slice(4) : o.con) + '-' + o.ln;   // 칸이 좁아 앞 4자리(PGXX · PXCX) 생략 — 마우스 올리면 전체
  function weekCal() {   // 12/21 사용자 '일일이 눌러야 나오는 것 · 순서가 밑으로 쭉 내려가는 것 이상하다' — 월~일 7칸 달력, 날짜 칸 안에 그날 만드는 계약을 바로
    const el = $('sc-wk');
    if (!Object.keys(J).length) { el.innerHTML = ''; return; }
    const mon = (d) => addD(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
    const lastI = Math.max(0, ...Object.values(R.job).map((r) => r.e.i - (r.e.u < 1 ? 1 : 0)));
    const a = mon(ST.start), b = addD(mon(addD(ST.start, lastI)), 6), n = dIdx(a, b) + 1;
    const Ls = Object.keys(R.lines), MCLS2 = { POSCO: 'po', 외부: 'ex', 수입: 'im' };
    const gapOf = {};   // 라인 · 날 → 빈 까닭
    Ls.forEach((l) => { let prev = 0; R.lines[l].keys.forEach((k) => {
      const r = R.job[k], i0 = Math.ceil(prev - 1e-6), i1 = Math.floor(r.x0 + 1e-6);
      const why = r.E.why === '소재' ? `소재 대기(${md(J[k].mat.d)} 입고)` : r.E.why === '자가재' ? `자가재 대기(도금 ${md(addD(ST.start, r.E.e - 1))} 완료)` : r.E.why === '조건' ? '지정일 대기' : '대기';
      for (let i = i0; i < i1; i++) { const d = addD(ST.start, i); if (i === i0 || dIdx(mon(d), d) === 0) gapOf[`${l}|${i}`] = `${why} ~${md(addD(ST.start, i1 - 1))}`; }
      prev = r.x1; }); });
    const arr = {}; const seenP = new Set();
    Object.values(J).forEach((o) => (o.mat ? o.mat.L : []).forEach((z) => { if (z.done || seenP.has(z.id)) return; seenP.add(z.id); const d = z.late ? ST.start : z.d; const m = arr[d] || (arr[d] = {}); m[z.P.cls] = (m[z.P.cls] || 0) + z.t; }));
    let h = '<div class="wh">' + ['월', '화', '수', '목', '금', '토', '일'].map((x) => `<div>${x}</div>`).join('') + '</div><div class="wg">';
    for (let k = 0; k < n; k++) {
      const d = addD(a, k), i = dIdx(ST.start, d), pre = i < 0, we = k % 7 >= 5;
      let body = '';
      if (arr[d]) body += `<div class="ar">${Object.entries(arr[d]).map(([c, t]) => `<span class="${MCLS2[c]}">◆ ${c} ${n0(t)}t 입고</span>`).join('')}</div>`;
      const nAll = Ls.reduce((s2, l) => s2 + R.lines[l].keys.filter((x) => (R.job[x].seg[i] || 0) > 0.05).length, 0), dz = true;   // 12/21 사용자 '한눈에' — 칸마다 한 줄(강종 · 두께 × 폭 · 톤)   // 많은 날 = 한 줄(계약번호 · 톤), 규격은 마우스
      Ls.forEach((l) => {
        const ks = R.lines[l].keys.filter((x) => (R.job[x].seg[i] || 0) > 0.05);
        if (!ks.length) { if (gapOf[`${l}|${i}`]) body += `<div class="lg"><span class="ln">${l}</span></div><div class="gp2">${gapOf[`${l}|${i}`]}</div>`; return; }
        const tot = ks.reduce((s2, x) => s2 + R.job[x].seg[i], 0);
        body += `<div class="lg"><span class="ln ${isCG(l) ? 'g' : 'c'}">${l}</span><b>${n0(tot)}t</b><small>${ks.length}건</small></div>` + ks.map((x) => {
          const o = J[x], r = R.job[x], late = r.slack != null && r.slack < 0, lateNew = late && o.due >= ST.start, t = r.seg[i];
          const cont = r.sD === r.eD ? '' : r.sD === d ? ` → ${md(r.eD)}` : ` ${md(r.sD)}~`;
          if (dz) return `<div class="it dz${lateNew ? ' bd' : late ? ' pb' : ''}${x === SEL ? ' on' : ''}" data-k="${esc(x)}" title="${esc(`${nameOf(o)} · ${steelTxt(o)} ${o.thk}×${o.wdt} · ${n1(o.t)}t · ${md(r.sD)}~${md(r.eD)} · 납기 ${md(o.due)}`)}"><b>${esc(steelTxt(o))}${o.proc === 'cg' ? '' : ' ' + esc(o.label || '')} ${o.thk}×${o.wdt}</b><em>${n0(t)}t${cont ? `<small>${cont}</small>` : ''}</em></div>`;
          return `<div class="it${lateNew ? ' bd' : late ? ' pb' : ''}${x === SEL ? ' on' : ''}" data-k="${esc(x)}" title="${esc(`${nameOf(o)} · ${n1(o.t)}t · ${md(r.sD)}~${md(r.eD)} · 납기 ${md(o.due)}${late ? (o.due < ST.start ? ' (투입 전 납기 경과)' : ` (${-r.slack}일 경과)`) : ''}`)}"><b>${esc(steelTxt(o))}${pnB(o, 'pn2')} ${o.thk}×${o.wdt}</b><span><em>${n0(t)}t</em>${cont}${lateNew ? ` · <i>${-r.slack}일 경과</i>` : ''}</span></div>`;
        }).join('');
      });
      h += `<div class="wd${we ? ' we' : ''}${pre ? ' pre' : ''}${d === TODAY ? ' td' : ''}"><div class="dn2">${+d.slice(5, 7)}/${+d.slice(8, 10)}</div>${body}</div>`;
    }
    el.innerHTML = `<div class="hd2 wt"><b>일별 생산계획</b><span>${md(a)} ~ ${md(b)} · 강종 · 두께 × 폭 · 톤 · 빨강 = 납기 경과 · 빗금 = 대기</span></div>${h}</div>`;
  }
  function dayCard() {   // 12/21 사용자 '아무것도 모르는 사람이 봐도 이해하겠냐' — 고른 날 · 라인에 무엇을 만드는지 계약 단위로
    if (!Object.keys(J).length) return '';
    if (!SELD || !R.lines[SELD.l]) { const l = Object.keys(R.lines)[0]; SELD = { l, d: R.job[R.lines[l].keys[0]].sD }; }
    const { l, d } = SELD, i = dIdx(ST.start, d), keys = R.lines[l].keys.filter((k) => (R.job[k].seg[i] || 0) > 0.05);
    const tot = keys.reduce((a, k) => a + R.job[k].seg[i], 0);
    const rows = keys.map((k) => { const o = J[k], r = R.job[k], n = R.lines[l].keys.indexOf(k) + 1, late = r.slack != null && r.slack < 0;
      const span = r.sD === r.eD ? '그날 끝' : r.sD === d ? `~${md(r.eD)}` : `${md(r.sD)}~${md(r.eD)}`;
      return `<tr class="${k === SEL ? 'on' : ''}"><td>${n}</td><td><button type="button" class="lnk" data-k="${esc(k)}">${esc(nameOf(o))}</button></td><td>${esc(steelTxt(o))}${pnB(o, 'pn2')} ${o.thk} × ${o.wdt}</td><td><b>${n0(r.seg[i])}t</b>${Math.abs(r.seg[i] - o.t) > 0.5 ? `<small> / ${n0(o.t)}t</small>` : ''}</td><td>${span}</td><td>${o.due ? md(o.due) : '-'}</td><td class="${late ? 'bd' : ''}">${r.slack == null ? '-' : late ? (o.due < ST.start ? '투입 전 납기 경과' : `${-r.slack}일 경과`) : `+${r.slack}일`}</td></tr>`; }).join('');
    const day = (k) => addD(d, k), has = (k) => (R.lines[l].keys.some((x) => (R.job[x].seg[dIdx(ST.start, day(k))] || 0) > 0.05));
    return `<div class="rec"><div class="hd2"><b>${md(d)}(${wd(d)}) ${l} 작업</b><span><button type="button" class="dn" data-dd="-1"${has(-1) ? '' : ' disabled'} aria-label="전날">‹</button><button type="button" class="dn" data-dd="1"${has(1) ? '' : ' disabled'} aria-label="다음 날">›</button></span></div>
      <p class="m">${keys.length}건 · ${n0(tot)}t${keys.length ? '' : ' · 이날 만드는 것 없음'}</p>
      ${keys.length ? `<div class="scroll"><table class="dy" data-v3="off"><thead><tr><th>순서</th><th>계약번호-행번</th><th>강종 · 두께 × 폭</th><th>그날 톤</th><th>기간</th><th>납기</th><th>여유</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}</div>`;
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
    const one = ([c, nm, goal, act]) => { const p = P[nm] || 0, r = goal ? act / goal : 0, rp = goal ? Math.min(1, (act + p) / goal) : 0; return `<div class="pr2"><b>${esc(nm)}</b><div class="tk3"><i class="p" style="width:${(rp * 100).toFixed(1)}%;background:var(--${c}2)"></i><i style="width:${(Math.min(1, r) * 100).toFixed(1)}%;background:var(--${c})"></i></div><em class="${r < 0.5 ? 'lo' : ''}">${Math.round(r * 100)}%</em><small>${n0(act)} / ${n0(goal)}t${p > 0.5 ? ` · 이 판 +${n0(p)}t` : ''}</small></div>`; };
    return `<div class="pg"><div class="hd2"><b>그룹별 진도율</b><span>${+mon.slice(5)}월 실적 / 목표</span></div>${rows.length ? `<div class="pgs">도금</div>${rows.map(one).join('')}` : ''}${crow.length ? `<div class="pgs">컬러</div>${crow.map(one).join('')}` : ''}<div class="pgk"><span><i style="background:var(--navy)"></i>실적</span><span><i style="background:var(--cg2)"></i>이 판 더하면</span><span><i class="gl"></i>목표</span></div></div>`;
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
    $('sc-clear').onclick = () => { if (!Object.keys(J).length || confirm('이 판의 일을 모두 비울까요? (저장한 판은 그대로)')) { const h = ST.hist; ST = fresh(); ST.hist = h; log('판 비움'); build(); render(); } };
    document.querySelectorAll('.add .o').forEach((x) => x.addEventListener('change', () => document.querySelectorAll('.add .o').forEach((y) => y.classList.toggle('on', y.querySelector('input').checked))));
    $('sc-rule').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.r === ST.rule) return; ST.rule = b.dataset.r; plan('reroll'); log(`추천 순서 ${RULES[ST.rule]}로 다시 짬`); render(); };
    $('sc-start').onchange = (e) => { if (!e.target.value) return; ST.start = e.target.value; V0 = ST.start; log(`시작일 ${md(ST.start)}`); render(); };
    $('sc-tl').onclick = (e) => {
      const nv = e.target.closest('[data-nav]'); if (nv) { if (ZM === 'auto') ZM = NDAY; const st = Math.max(1, Math.min(7, Math.floor(NDAY / 2))); V0 = +nv.dataset.nav ? addD(V0, Math.sign(+nv.dataset.nav) * st) : ST.start; cal(); return; }
      const zm = e.target.closest('[data-zm]'); if (zm) { ZM = zm.dataset.zm === 'auto' ? 'auto' : +zm.dataset.zm; if (ZM === 'auto') V0 = ST.start; cal(); return; }
      const b = e.target.closest('.cell[data-k]'); if (b) { SEL = b.dataset.k; SELD = b.dataset.l ? { l: b.dataset.l, d: b.dataset.d } : SELD; if (J[SEL]) EDL = R.job[SEL].l; cal(); side(); edit(); return; }
      const tr = e.target.closest('.tr[data-line]');
      if (tr) {
        const r = tr.getBoundingClientRect(), k = Math.floor((e.clientX - r.left) / r.width * NDAY), d = addD(V0, k), l = tr.dataset.line, key = `${l}|${d}`;
        const v = prompt(`${l} ${md(d)}(${wd(d)}) 휴지 · S/D 시간(0 = 지움)`, ST.stops[key] || '');
        if (v == null) return; const h = Math.max(0, Math.min(24, parseFloat(v) || 0));
        if (h) ST.stops[key] = h; else delete ST.stops[key];
        log(`${l} ${md(d)} 휴지 ${h ? h + '시간' : '지움'}`); render();
      }
    };
    $('sc-wk').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { SEL = b.dataset.k; EDL = R.job[SEL].l; cal(); weekCal(); side(); edit(); } };
    $('sc-side').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { SEL = b.dataset.k; cal(); side(); edit(); } };
    const ed = $('sc-ed');
    ed.onclick = (e) => {
      const t = e.target;
      if (t.closest('[data-ed]')) { EDL = t.closest('[data-ed]').dataset.ed; edit(); return; }
      if (t.closest('.lnk')) { SEL = t.closest('.lnk').dataset.k; cal(); side(); edit(); return; }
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
    $('sc-cmp').onchange = (e) => { CMP = null; if (e.target.checked) { const v = CUR.vers[CUR.vi + 1]; if (v) CMP = v.p.pos || null; else { $('sc-smsg').textContent = '앞 판이 없습니다(같은 이름으로 두 번 이상 저장한 판만)'; e.target.checked = false; } } cal(); };
    $('sc-xl').onclick = xls;
    window.addEventListener('resize', () => requestAnimationFrame(connect));
  }

  /* ── 판 저장 · 불러오기(Supabase cgl_capcalc, skey 'sch:…') */
  const API = (GP.SUPABASE_URL || 'https://gatcqxrzaonjsixajrwd.supabase.co') + '/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const who = () => { try { return localStorage.getItem('cgl-who') || ''; } catch (e) { return ''; } };
  const kst = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString(); return `${+d.slice(5, 7)}/${+d.slice(8, 10)} ${d.slice(11, 16)}`; };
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
    V0 = ST.start; DIRTY = 0; SEL = ''; build(); render();
  }
  async function save(asNew) {
    if (!Object.keys(J).length) { $('sc-smsg').textContent = '저장할 일이 없습니다'; return; }
    const name = ($('sc-name').value || '').trim() || `일정 ${kst(new Date().toISOString())}`;
    const key = !asNew && CUR.key ? CUR.key : `sch:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const pos = {}; Object.keys(J).forEach((k) => { const r = R.job[k]; pos[k] = [r.l, r.sD, r.x0, r.x1]; });
    try {
      $('sc-smsg').textContent = '저장 중…';
      const env = await GP.encryptJSON({ name, ST, pos, n: Object.keys(J).length, t: Object.values(J).reduce((s, o) => s + o.t, 0) }, PW, '생산 일정 시뮬레이션');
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
      bind(); build(); render(); loadSaves();
    } catch (e) {
      $('sc-lock').querySelector('h2').textContent = '분석 암호'; $('sc-form').hidden = false; $('sc-lmsg').textContent = PW_KEY && e.message === '자료 없음' ? '자료를 못 읽었습니다(네트워크)' : '암호가 맞지 않거나 자료를 못 읽었습니다';
    }
  }
  $('sc-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('sc-pw').value); });
  let pw0 = ''; try { pw0 = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (pw0) unlock(pw0); else { $('sc-lock').querySelector('h2').textContent = '분석 암호'; $('sc-form').hidden = false; }
})();
