/* 생산 일정 시뮬레이션 — 소재 흐름(12/28 사용자 '소재가 언제 들어와서 자가재를 언제 생산해서 컬러까지 간다')
   12/28 사용자 '내가 계약번호-행번 넣은 것만 가지고 짜야지' → 일정은 sched.js(넣은 주문만)가 짠 것을 그대로 그린다. 여기서는 주문을 더하지도 빼지도 않는다.
   소재 톤 · 발주번호 · 업체 · 입고일만 published/flow.enc.json(tools/flow_data.py, 코일 단위)에서 계약번호로 찾아 붙인다. */
(function () {
  const RN = window.RN, { $, $$, esc } = RN, DAY = 864e5, MIN = 100;
  const CG = ['1CGL', '2CGL'], CC = ['1CCL', '2CCL', '3CCL', '4CCL'], ms = (d) => Date.parse(d + 'T00:00:00Z');
  const addD = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10), diff = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
  const md = (d) => (d ? +d.slice(5, 7) + '/' + +d.slice(8, 10) : '-'), nf = (v) => Math.round(v).toLocaleString('en-US'), sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  const HOL = new Set(['2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05', '2027-05-13', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-25']);
  const wd = (d) => new Date(ms(d)).getUTCDay(), WD = '일월화수목금토', famOf = (x) => x || '-';
  const DEP = (g) => String(g || '').replace(/판매그룹|그룹|부품개발/g, '') || '부서 확인';

  async function load() { const r = await fetch('../published/flow.enc.json?t=' + Math.floor(Date.now() / 6e4), { cache: 'no-store' }); if (!r.ok) return null;
    const D = await window.GP.decryptJSON(await r.json(), localStorage.getItem('cgl-analysis-pw')); return { g: D.g, c: Object.fromEntries(D.c.map((x) => [x.id, x])), x: D.x ? new Set(D.x) : null, today: D.today }; }

  /* 주문 하나의 소재: 재고 · 입고(날짜) · 부족 · 이미 생산한 톤. 합 = 넣은 톤 */
  function matOf(o, F, S) { const id = o.con + '-' + o.ln, cg = o.proc === 'cg', q = (cg ? F.g : F.c)[id]; let need = o.t; const m = { st: 0, in: [], no: 0, done: 0, why: '', po: [], sup: '' };
    if (!q) { m.no = need; m.why = '소재 확인'; return m; }
    m.done = Math.max(0, need - q.t); if (m.done < Math.max(1, need * .04)) m.done = 0; need -= m.done;
    m.st = Math.min(need, cg ? q.st : q.own || 0); need -= m.st; (q.in || []).slice().sort((a, b) => (a[0] < b[0] ? -1 : 1)).forEach((x) => { const u = Math.min(need, x[1]); if (u > .05) { m.in.push([x[0], u, x[2], x[3]]); need -= u; } });
    if (need > Math.max(3, o.t * .07)) { m.no = need; m.why = q.why || '소재 확인'; } else if (m.in.length) m.in[m.in.length - 1][1] += need; else m.st += need;
    m.po = [...new Set([q.po, ...m.in.map((x) => x[3])].filter(Boolean))].map((x) => x.replace(/-010$/, '')); m.sup = q.sup || ''; return m; }

  /* 짠 일정(N = SCHED_SNAP) → 묶음(라인 · 부서 · 품명/강종) */
  function groups(N, F) {
    const { J, R, S, ST } = N, d0 = ST.start, M = new Map(), jobs = Object.values(J), mat = {}; jobs.forEach((o) => { mat[o.key] = matOf(o, F, S); });
    const get = (o, cg) => { const l = o.line, p = cg ? famOf(o.item) : o.label || o.item || '-', d = DEP(o.grp), k = l + '|' + d + '|' + p; if (!M.has(k)) M.set(k, { k, l, cg, d, p, st: 0, raw: {}, g: {}, c: {}, t: 0, own: 0, no: 0, od: 0, pt: 0, end: 0, fam: {}, L: [] }); return M.get(k); };
    const add = (o, i, v) => { o[i] = (o[i] || 0) + v; }, seg = (key, to, f) => Object.entries((R.job[key] || { seg: {} }).seg).forEach(([i, v]) => add(to, +i, v * f));
    const raw = (m, x, f) => { m.st += x.st * f; m.no += x.no * f; m.end += x.done * f; x.in.forEach((z) => add(m.raw, diff(d0, z[0]), z[1] * f)); };
    const judge = (m, o) => { const r = R.job[o.key]; if (o.due && o.due < d0) m.pt++; else if (r && r.slack != null && r.slack < 0) m.od++; };
    const used = {};
    jobs.filter((o) => o.proc !== 'cg').forEach((o) => { const m = get(o), g = o.pgKey && J[o.pgKey]; m.t += o.t; m.L.push({ o, g, m: mat[g ? g.key : o.key] }); judge(m, o); seg(o.key, m.c, 1);
      if (g) { const kt = sum(g.kids, (k) => (J[k] ? J[k].t : 0)), f = Math.min(1, g.t / kt) * o.t / g.t; used[g.key] = (used[g.key] || 0) + f; raw(m, mat[g.key], f); seg(g.key, m.g, f); m.own += g.t * f; m.fam[g.line + ' ' + famOf(g.item)] = 1; } else raw(m, mat[o.key], 1); });
    jobs.filter((o) => o.proc === 'cg').forEach((o) => { const f = 1 - (used[o.key] || 0); if (f * o.t < .5) return; const m = get(o, 1); m.t += o.t * f; m.L.push({ o, m: mat[o.key], f }); judge(m, o); raw(m, mat[o.key], f); seg(o.key, m.g, f); });
    return [...M.values()]; }

  /* 날짜 칸: 시작일(그 앞 7일 안에 들어올 소재가 있으면 그날부터) ~ 마지막 생산일. 31칸이 넘으면 주 단위 */
  function columns(G, d0, today) { let a = 0, b = 6; G.forEach((m) => { Object.keys(m.raw).forEach((i) => { i = +i; if (addD(d0, i) >= today) a = Math.min(a, i); b = Math.max(b, i); }); [m.g, m.c].forEach((x) => Object.keys(x).forEach((i) => { b = Math.max(b, +i); })); }); a = Math.max(-7, a);
    const C = []; if (b - a < 31) for (let i = a; i <= b; i++) { const d = addD(d0, i), w = wd(d); C.push({ a: i, b: i, d, w: WD[w], we: w === 0 || w === 6 || HOL.has(d), t: i === a || d.slice(8) === '01' ? md(d) : +d.slice(8) }); }
    else for (let i = a; i <= b;) { const d = addD(d0, i), n = 7 - (wd(d) + 6) % 7; C.push({ a: i, b: i + n - 1, d, w: '~' + md(addD(d, n - 1)), we: 0, t: md(d) }); i += n; }
    return C; }

  let N = null, F = null, G = [], el = null; const open = new Set();
  const at = (o, c, j) => { let v = 0; Object.entries(o).forEach(([i, t]) => { if ((+i >= c.a || !j) && +i <= c.b) v += t; }); return v; };
  const cells = (o, cls, C, l) => C.map((c, j) => { const v = at(o, c, j), on = v >= .5, x = !on && l && c.a === c.b && N.off(l, c.d); return '<td class="d' + (c.we ? ' we' : '') + (on ? ' a ' + cls : x ? ' rs' : '') + '">' + (on ? nf(v) : '') + '</td>'; }).join('');
  const judgeH = (m) => (m.no >= 1 ? '<em>부족 ' + nf(m.no) + '</em>' : '') + (m.pt ? '<em>납기 경과 ' + m.pt + '건</em>' : '') + (m.od ? '<em class="w">경과 예상 ' + m.od + '건</em>' : '') + (m.end >= 1 ? '<span>생산 완료 ' + nf(m.end) + '</span>' : '') || '정상';
  const tot = (o) => sum(Object.values(o), (v) => v);
  function table() { const C = columns(G, N.ST.start, F.today || N.ST.start), n = C.length, all = G.length > 8; let gi = 0;
    let h = '<table class="gt fl_"><colgroup><col style="width:52px"><col style="width:96px"><col style="width:80px"><col style="width:52px">' + '<col>'.repeat(n) + '<col style="width:56px"><col style="width:94px"></colgroup><thead><tr><th rowspan="2" class="c0">라인</th><th rowspan="2">품명 · 강종</th><th rowspan="2">단계</th><th rowspan="2" class="stx">재고</th>' + C.map((c) => '<th class="' + (c.we ? 'we' : '') + '">' + c.t + '</th>').join('') + '<th rowspan="2" class="tot">합계</th><th rowspan="2" class="jd">판정</th></tr><tr>' + C.map((c) => '<th class="' + (c.we ? 'we' : '') + '">' + c.w + '</th>').join('') + '</tr></thead><tbody>';
    [...CG, ...CC].forEach((l) => { const A = G.filter((m) => m.l === l); if (!A.length) return; const op = open.has(l), sm = all ? A.filter((m) => m.t < MIN) : [], big = A.filter((m) => op || !sm.includes(m)), rows = [], first = (m) => Math.min(...Object.keys(m.cg ? m.g : m.c).map(Number)); big.sort((a, b) => first(a) - first(b) || b.t - a.t);
      big.forEach((m) => { gi++; const st = [['소재 입고', m.raw, 'rw', m.st + tot(m.raw)]]; if (m.cg) st.push([l, m.g, 'gl_', m.t]); else { if (m.own >= .5) { const f = Object.keys(m.fam), ln = [...new Set(f.map((x) => x.slice(0, 4)))]; st.push([f.length === 1 ? f[0] : ln.length === 1 ? ln[0] : '1 · 2CGL', m.g, 'gl_', m.own]); } st.push([l, m.c, 'cl_', m.t]); }
        st.forEach((x, j) => rows.push(['data-g="' + gi + '" data-s="' + (x[2] === 'rw' ? 0 : x[2] === 'gl_' ? 1 : 2) + '" data-k="' + esc(m.k) + '"', j ? '' : 'g0', (j ? '' : '<th class="nmx" rowspan="' + st.length + '"><b>' + esc(m.p) + '</b><span>' + esc(m.d) + (st.length < 3 ? ' ' : '</span><span>') + m.L.length + '건</span></th>') + '<th class="sg">' + x[0] + '</th><td class="stx' + (!j && m.st >= .5 ? ' a rw' : '') + '">' + (!j && m.st >= .5 ? nf(m.st) : '') + '</td>' + cells(x[1], x[2], C, j === st.length - 1 ? l : '') + '<td class="tot">' + nf(x[3]) + '</td>' + (j ? '' : '<td class="jd" rowspan="' + st.length + '">' + judgeH(m) + '</td>')])); });
      if (sm.length) { const c = {}, s = (f) => sum(sm, f); sm.forEach((m) => Object.entries(m.cg ? m.g : m.c).forEach(([i, v]) => { c[i] = (c[i] || 0) + v; })); rows.push(['data-op="' + l + '"', 'g0 sm', '<th class="nmx" colspan="2"><button type="button" class="opb" aria-expanded="' + op + '"><i>›</i>' + (op ? '100톤 미만 접기' : '100톤 미만 ' + sm.length + '묶음') + '</button></th><td class="stx"></td>' + (op ? '<td colspan="' + n + '"></td>' : cells(c, CG.includes(l) ? 'gm_' : 'cm_', C, l)) + '<td class="tot">' + nf(s((m) => m.t)) + '</td><td class="jd">' + (op ? '' : judgeH({ no: s((m) => m.no), pt: s((m) => m.pt), od: s((m) => m.od), end: s((m) => m.end) })) + '</td>']); }
      rows.forEach((r, j) => { h += '<tr ' + r[0] + ' class="' + (j ? '' : 'gr ') + r[1] + '">' + (j ? '' : '<th class="c0 ' + (CC.includes(l) ? 'lnC' : 'lnG') + '" rowspan="' + rows.length + '">' + l + '</th>') + r[2] + '</tr>'; }); });
    return h + '</tbody></table>'; }

  /* 화살표: 재고 · 입고 → 도금 → 컬러. 한 줄 안에 앞 물량이 막고 있으면 줄 사이로 돌아간다 */
  function arrows() { const w = el && $('.fw', el), s = w && $('svg', w); if (!s) return; const Q = w.getBoundingClientRect(); if (!Q.width) return; s.setAttribute('width', Q.width); s.setAttribute('height', Q.height); let p = '';
    const X = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - Q.left, r: r.right - Q.left, b: r.bottom - Q.top, c: r.left + r.width / 2 - Q.left, m: r.top + r.height / 2 - Q.top }; }, num = (e) => RN.num(e.textContent), stk = (e) => e.classList.contains('stx');
    const L = (x, y) => { const u = X(x), v = X(y); if (v.l - u.c < 9) return; if ($$('td.a', y.parentElement).some((e) => { const q = X(e); return q.r > u.c - 1 && q.l < v.l - 2; })) { const k = v.l - 9; if (k - u.c < 6) return; p += `<path d="M${u.c} ${u.b - 1}V${u.b + 1}H${k - 4}Q${k} ${u.b + 1} ${k} ${u.b + 5}V${v.m - 4}Q${k} ${v.m} ${k + 4} ${v.m}H${v.l - 1}" marker-end="url(#fk)"/>`; } else p += `<path d="M${u.c} ${u.b}V${v.m - 5}Q${u.c} ${v.m} ${u.c + 5} ${v.m}H${v.l - 2}" marker-end="url(#fk)"/>`; };
    const runs = (A) => { const o = []; A.forEach((e) => { const l = o[o.length - 1]; if (l && l[l.length - 1].nextElementSibling === e) l.push(e); else o.push([e]); }); return o; };
    for (const g of new Set($$('tr[data-g]', w).map((r) => r.dataset.g))) { const f = (n) => $$('tr[data-g="' + g + '"][data-s="' + n + '"] td.a', w), a = f(0), r1 = runs(f(1)), r2 = runs(f(2)), rb = r1.length ? r1 : r2, rc = r1.length ? r2 : [], st = a.find(stk), ar = a.filter((e) => !stk(e));
      rb.forEach((q, i) => { const t = X(q[0]); if (!i && st) return L(st, q[0]); if (i && t.l - X(rb[i - 1][rb[i - 1].length - 1]).r <= 60) return; const bf = ar.filter((e) => X(e).r <= t.l + 1).sort((m, n) => num(n) - num(m))[0]; if (bf) L(bf, q[0]); });
      rc.forEach((q, i) => { const t = X(q[0]), pv = i ? X(rc[i - 1][0]).l : -1, cand = rb.filter((z) => X(z[0]).r <= t.l + 1 && X(z[0]).l >= pv - 1); if (cand.length) L((i ? cand[cand.length - 1] : cand[0])[0], q[0]); }); }
    s.innerHTML = '<defs><marker id="fk" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 .5 7.5 4 0 7.5z" fill="var(--ink)" stroke="none"/></marker></defs><g fill="none" stroke="var(--ink)" stroke-width="1.7">' + p + '</g>'; }

  /* 창 두 가지: 묶음의 주문 상세 · 자가재 계약 미입력 목록 */
  const shut = () => { const d = $('#fdlg'); if (d) d.remove(); };
  function dlg(head, body) { shut(); const e = document.createElement('div'); e.className = 'dlg'; e.id = 'fdlg'; e.innerHTML = '<div class="box" role="dialog" aria-label="주문 상세" style="width:min(1180px,95vw)"><div class="dh">' + head + '<button class="ico" type="button" aria-label="닫기">✕</button></div><div class="db">' + body + '</div></div>'; document.body.append(e); e.addEventListener('click', (x) => { if (x.target === e || x.target.closest('.ico')) shut(); }); return e; }
  const tbl = (H, rows) => '<table class="xt"><thead><tr>' + H.map((x) => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>', idOf = (o) => esc(o.con + '-' + o.ln), when = (k) => { const r = N.R.job[k]; return r ? r.l + ' ' + md(r.sD) + (r.sD === r.eD ? '' : '–' + md(r.eD)) : '-'; };
  const matH = (m) => [m.done >= .5 ? '생산 완료 ' + nf(m.done) + '톤' : '', m.st >= .5 ? '재고 ' + nf(m.st) + '톤' + (m.sup ? ' · ' + esc(m.sup) : '') : '', ...m.in.map((x) => '입고 ' + md(x[0]) + ' ' + nf(x[1]) + '톤 · ' + esc(x[2]))].filter(Boolean).slice(0, 4).join('<br>') || '-';
  function detail(k) { const m = G.find((x) => x.k === k); if (!m) return; const self = m.L.some((x) => x.g), H = m.cg ? ['도금 계약', '톤', '소재 발주번호', '소재 F/H', '도금 생산', '납기', '부족'] : ['컬러 계약', '톤', '소재 발주번호', '소재', ...(self ? ['도금 계약', '도금 생산'] : []), '컬러 생산', '납기', '부족'];
    dlg('<b>' + esc(m.p) + '</b><mark>' + esc(m.d) + '</mark><span>' + m.l + ' · ' + m.L.length + '건</span><strong>' + nf(m.t) + '<small>톤</small></strong>', tbl(H, m.L.slice().sort((a, b) => b.o.t - a.o.t).map((x) => { const o = x.o, r = N.R.job[o.key], bad = r && r.slack != null && r.slack < 0; return '<tr class="nw"><td class="cn">' + idOf(o) + '</td><td><b>' + nf(o.t * (x.f == null ? 1 : x.f)) + '</b></td><td>' + esc(x.m.po.slice(0, 3).join(' · ') || '-') + '</td><td>' + matH(x.m) + '</td>' + (self ? (x.g ? '<td class="cn">' + idOf(x.g) + (x.g.auto ? '<br><small>연결분</small>' : '') + '</td><td>' + when(x.g.key) + '</td>' : '<td>-</td><td>-</td>') : '') + '<td><b>' + when(o.key) + '</b></td><td class="' + (bad ? 'bd' : '') + '">' + md(o.due) + '</td><td class="' + (x.m.no >= 1 ? 'bd' : '') + '">' + (x.m.no >= 1 ? nf(x.m.no) + '톤 ' + esc(x.m.why) : '-') + '</td></tr>'; }))); }
  function held() { const A = N.HOLD; dlg('<b>자가재 계약 미입력</b><span>컬러 ' + A.length + '건 · 도금 계약 ' + new Set(A.map((o) => o.noPg)).size + '건</span><strong>' + nf(sum(A, (o) => o.t)) + '<small>톤</small></strong>', tbl(['컬러 계약', '라인', '품명', '부서', '톤', '납기', '연결된 도금 계약', '강종', '도금 소재'], A.slice().sort((a, b) => (a.noPg < b.noPg ? -1 : a.noPg > b.noPg ? 1 : b.t - a.t)).map((o) => { const q = F.g[o.noPg]; return '<tr class="nw"><td class="cn">' + idOf(o) + '</td><td>' + esc(o.line) + '</td><td>' + esc(o.label || o.item || '-') + '</td><td>' + esc(DEP(o.grp)) + '</td><td><b>' + nf(o.t) + '</b></td><td>' + md(o.due) + '</td><td class="cn">' + esc(o.noPg) + '</td><td>' + (q ? q.l + ' ' + q.f : '-') + '</td><td>' + (q ? matH({ done: 0, st: q.st, sup: q.sup, in: q.in }) : '-') + '</td></tr>'; }))); }

  function done() { const A = N.DONE; dlg('<b>생산 완료</b><span>주문진도에 남은 잔량 없음 · ' + A.length + '건</span><strong>' + nf(sum(A, (o) => o.t)) + '<small>톤</small></strong>', tbl(['계약번호-행번', '라인', '품명 · 강종', '부서', '입력 톤', '납기'], A.slice().sort((a, b) => (a.line < b.line ? -1 : a.line > b.line ? 1 : b.t - a.t)).map((o) => '<tr class="nw"><td class="cn">' + idOf(o) + '</td><td>' + esc(o.line) + '</td><td>' + esc(o.label || o.item || '-') + '</td><td>' + esc(DEP(o.grp)) + '</td><td><b>' + nf(o.t) + '</b></td><td>' + md(o.due) + '</td></tr>'))); }

  /* 판 편성 화면이 부름: head() = 제목 옆 글, body() = 표 */
  RN.flow = { async load() { try { F = F || await load(); } catch (e) { console.warn(e); } F = F || { g: {}, c: {}, x: null, today: '' }; },
    /* 주문진도 확인: 진도(잔량 있는 주문)에 없으면 생산 완료 · 자가재로 쓸 도금 계약(원래 계약이 끝났으면 같은 규격 계약) */
    link(proc, id) { const q = (proc === 'cg' ? F.g : F.c)[id], a = q && q.pg && q.pg[0]; return { done: !!F.x && !q && !F.x.has(id), pg: a && a[1] > Math.max(3, q.t * .07) ? a[0] : '' }; }, set(n) { N = n; G = groups(N, F); return G.length; },
    head() { const js = Object.values(N.J), inn = js.filter((o) => !o.auto), same = (o) => /·도금$/.test(o.key), au = js.filter((o) => o.auto && !same(o)), cn = js.filter((o) => o.auto && same(o)), t = (a) => nf(sum(a, (o) => o.t)); return '소재 → 자가재 → 컬러<small>입력한 주문 ' + inn.length + '건 ' + t(inn) + '톤' + (au.length ? ' · 연결 자가재 ' + au.length + '건 ' + t(au) + '톤' : '') + (cn.length ? ' · 연속 계약 도금 ' + cn.length + '건 ' + t(cn) + '톤' : '') + '</small>' + (N.HOLD.length ? '<button type="button" class="hld" id="fhold">자가재 계약 미입력 ' + N.HOLD.length + '건 ' + t(N.HOLD) + '톤 제외</button>' : '') + (N.DONE.length ? '<button type="button" class="hld dn_" id="fdone">생산 완료 ' + N.DONE.length + '건 ' + t(N.DONE) + '톤 제외</button>' : ''); },
    body() { return '<div class="fw">' + (G.length ? table() : '<div class="none-b"><b>일정에 들어간 주문 없음</b></div>') + '<svg aria-hidden="true"></svg></div>'; },
    mount(e) { el = e; arrows(); }, arrows,
    click(e) { const b = e.target.closest('button'); if (b && b.id === 'fhold') { held(); return true; } if (b && b.id === 'fdone') { done(); return true; } const r = e.target.closest('tr[data-op]'); if (r) { const k = r.dataset.op; open.has(k) ? open.delete(k) : open.add(k); return 'redraw'; } const g = e.target.closest('.fl_ tr[data-g]'); if (g && !String(getSelection())) { detail(g.dataset.k); return true; } return false; } };
  RN.flowCalc = { groups, columns, matOf };                // 검사(tests/test_flow.js)가 부름
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); }); let tm = 0; addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(arrows, 120); }); if (document.fonts && document.fonts.ready) document.fonts.ready.then(arrows);
})();
