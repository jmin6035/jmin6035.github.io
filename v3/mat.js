/* 04 소재 3판(12/14 사용자 '편성 화면만 빼고 저렇게 구현해' — 시안 m4 부족 · 일정 · m23 한 소재 펼침 · m24 입고 계획)
   숫자는 옛 화면과 같은 자료 · 같은 식(새 정의 없음):
   · 부족 · 일정(m4) = 옛 matcal.html '부족·발주 마감'(supply.js orderJudge) — mat_order.enc.json groups.mats 를 UI.matView(상태 · 발주 마감 · 다음 발주 공통 기준)로
       위 4칸 = 상태별 소재 수 · 발주 지연 = UI.matLate(mat_order.late).t · 2주 안 · 발주 예정 = 3달 발주 필요(short) 합
       소재 재고 = 옛 matcal 머리 줄과 같은 값(suju.enc.json hy[p].stockMat now ÷ cap, MES 소재재고 · 상한 = '27 판생그룹 월말 최대)
       일정 줄(그림에만 쓰는 값): 발주일 = 발주 지연이면 다음 발주일(없으면 기준일), 아니면 다음 발주일(없으면 발주 마감) · 입고 = 발주일 + 리드타임 · 늦음 일수 = 입고 − 부족 시작
   · 한 소재 펼침(m23) = 옛 matcal '해당 주문 · 조치'(ct_mat.js) 와 같은 고름: 확인 = 도금 주문 중 소재 문제(입고 지연 · 미발주)이고 강종이 맞는 것,
       추정 = 사용 판매그룹 주문 중 생산 필요일이 부족 시작 이후 · 칸 = 판매그룹 × 생산 필요일 구간(주문 잔량 톤 · 건)
       3달 소재 수지 = 재고 + 입고 예정 + 발주 지연 + (3달 발주 필요 − 발주 지연) = 3달 필요 · 판매그룹별 3달 사용 = groups.groups[].mats[].use
   · 입고 계획(m24) = 옛 gyehoek.html#mat 과 같은 계산: 옛 supply.js · mat_v2.js 를 숨긴 칸에 그대로 실어 window.SupMat.view(달별 소재 현황)를 읽음
       판매그룹 표 = 옛 gyehoek.js matDash 와 같은 식(이달 = 발주 원장 × MES 미입고 · 다음 달 = 입고 예정 + 미발주(j.split), 확보율 = 입고 예정 ÷ 입고 계획)
       판생 계획재 소재 부족 = 옛 mat_v2.js 발주 · 입고 캘린더 머리(mat_order.late.planDefer 중 12월까지 필요)
   빨강 = 옛 화면에 있던 기준만: 발주 지연 · 부족 시작 · 입고가 부족 시작보다 늦음 · 상한 넘는 소재 재고 · 입고 지연 · 미발주 중 마감 지남 */
(function () {
  'use strict';
  const { n0, esc, bar } = V3;
  const addD = (s, k) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
  const diff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
  const dR = (a, b) => Math.round(a) - Math.round(b);   // 차이 = 화면에 적힌 두 값(반올림)의 뺄셈
  const md = (d) => (d ? `${+String(d).slice(5, 7)}/${+String(d).slice(8, 10)}` : '–');
  const PN = { G: '도금', C: '컬러' }, PK = { G: 'dg', C: 'cc' };
  const STN = { late: '발주 지연', soon: '2주 안 발주', plan: '발주 예정', ok: '충분' };
  // 소재 관제 판매그룹 → 주문 판매그룹(ct_mat.js GMAP 그대로)
  const GMAP = { 도금수출: ['도금수출'], 도금국내: ['도금국내'], 자동차: ['자동차', '자동차강판'], 자가재: ['자가재(컬러수출)', '자가재(컬러건재)', '자가재(수요개발)'],
    '컬러수출(건재)': ['컬러수출'], '컬러수출(가전)': ['컬러수출'], 가전내수: ['컬러수출'], '컬러건재 주문재': ['컬러건재'], '컬러건재 계획재': ['컬러건재'], 수요개발: ['수요개발'] };

  V3.frame({ page: 'mat', title: '소재 · 재고' });
  let LD = null, OM = null, SV = 0, KEY = null, MI = 0;
  const readHash = () => { const h = decodeURIComponent(location.hash || ''); SV = /^#in/.test(h) ? 2 : 0; const k = h.match(/^#sh=(.+)$/); KEY = k ? k[1] : null; const m = h.match(/-m(\d)/); MI = m ? +m[1] : 0; };
  readHash();
  const setHash = (h) => { if (location.hash !== h) history.pushState(null, '', h); readHash(); render(); };
  addEventListener('hashchange', () => { readHash(); render(); });
  addEventListener('popstate', () => { readHash(); render(); });
  V3.on('mt', (i) => { if (i === 1) location.href = 'v3/stock.html'; else if (i === 2) location.href = 'v3/stock.html#pd'; });
  V3.on('sv', (i) => { if (i === 1) location.href = 'v3/procure.html'; else setHash(i === 2 ? '#in' : '#sh'); });
  V3.on('mi', (i) => setHash(`#in${i ? '-m' + i : ''}`));

  const kc = (t, v, u, s, red, extra) => `<div class="k"><div class="t">${t}</div><div class="v${red ? ' red' : ''}">${v}${u ? `<small>${u}</small>` : ''}${extra || ''}</div><div class="s">${s}</div></div>`;
  const chip = (m) => (m.pos ? '<span class="chip pos">포스코 지급</span>' : `<span class="chip ${m.st}">${STN[m.st]}</span>`);
  const rank = (m) => (m.pos ? 3 : { late: 0, soon: 1, plan: 2, ok: 4 }[m.st]);

  /* ── 일정 띠 하나: 기준일(왼쪽 끝) ~ 3달 끝. 마감 지난 발주는 왼쪽 끝 ◆, 발주 → 입고 = 굵은 선, 부족 기간 = 옅은 빨강 ── */
  const P = (x) => `clamp(7px, ${x.toFixed(2)}%, calc(100% - 7px))`;
  function sched(m, td, end, o = {}) {
    const st = o.from || td, span = Math.max(1, diff(end, st)), X = (d) => Math.max(0, Math.min(100, diff(d, st) / span * 100));
    const late = m.st === 'late', need = m.short > 0.5 && !m.pos;
    const od = !need ? null : late ? (m.next && m.next >= td ? m.next : td) : (m.next || m.deadline);
    const ar = od ? addD(od, m.lt) : null;
    let h = '<div class="bg"></div>';
    if (need && m.first) h += `<div class="sh" style="left:${X(m.first).toFixed(2)}%;right:0"></div>`;
    if (ar) h += `<div class="ln" style="left:${X(od).toFixed(2)}%;width:${(X(ar) - X(od)).toFixed(2)}%"></div><div class="in" style="left:${P(X(ar))}"></div>`;
    if (o.today) h += `<div class="tdl" style="left:${X(td).toFixed(2)}%"></div><span class="tx b" style="left:${X(td).toFixed(2)}%;transform:translateX(calc(-100% - 6px))">오늘</span>`;
    if (late) h += `<div class="dm x" style="left:${P(X(m.deadline))}"></div>`;
    if (od && (!late || (m.next && m.next !== td))) h += `<div class="dm" style="left:${P(X(od))}"></div>`;
    const al = (x) => (x < 12 ? 'translateX(0)' : x > 88 ? 'translateX(-100%)' : 'translateX(-50%)');
    const tx = (x, cls, t, red) => `<span class="tx ${cls}${red ? ' red' : ''}" data-x="${x}" style="left:${x.toFixed(2)}%;transform:${al(x)}">${t}</span>`;
    if (late) h += tx(X(m.deadline), 't', `마감 ${md(m.deadline)} 지남`, o.redDl);
    if (od && (!late || (m.next && m.next !== td))) h += tx(X(od), o.big ? 't2' : 't', `${late ? '다음 발주' : '발주'} ${md(od)}${m.nextT >= 1 ? ` · ${n0(m.nextT)}톤` : ''}`);
    if (need && m.first) { const x = X(m.first); h += `<span class="tx t sht" data-x="${x}" style="left:${x.toFixed(2)}%;transform:${x > 80 ? 'translateX(-100%)' : 'none'}">${md(m.first)}부터 부족</span>`; }
    if (ar) { const lt = m.first && ar > m.first ? diff(ar, m.first) : 0; h += tx(X(ar), 'b', `입고 ${md(ar)}${lt ? ` · 부족 시작 대비 ${lt}일 지연` : m.first ? ' · 부족 시작 전' : ''}`, lt > 0).replace('class="tx b"', `class="tx b${lt > 0 ? '' : ' grn'}"`); }
    return `<div class="ax${o.big ? ' big' : ''}">${h}</div>`;
  }
  // 위 글자끼리 겹치면 뒤 글자를 오른쪽으로 민다(창 폭마다 다름)
  function unclash(root) {
    root.querySelectorAll('.ax').forEach((ax) => {
      for (const sel of ['.tx.t', '.tx.b']) { const L = [...ax.querySelectorAll(sel)].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left), R = ax.getBoundingClientRect();
        for (let i = 1; i < L.length; i++) { const a = L[i - 1].getBoundingClientRect(), b = L[i].getBoundingClientRect();
          if (b.left < a.right + 10) { const nl = Math.min(a.right + 10 - R.left, R.width - b.width); L[i].style.left = nl + 'px'; L[i].style.transform = 'none'; } } }
    });
  }
  const monTicks = (td, end) => {
    const span = Math.max(1, diff(end, td)); let h = `<span style="left:0">${+td.slice(5, 7)}월</span>`;
    for (let d = addD(td.slice(0, 8) + '01', 32).slice(0, 8) + '01'; d <= end; d = addD(d, 32).slice(0, 8) + '01') h += `<span style="left:${(diff(d, td) / span * 100).toFixed(2)}%">${+d.slice(5, 7)}월</span>`;
    return `<div class="mon">${h}</div>`;
  };
  const stockCard = (S) => {
    const H = S && S.hy; if (!H) return '';
    const row = (p, nm) => { const x = (H[p] || {}).stockMat; if (!x || x.now == null || !x.cap || !UI.inScope(p)) return '';
      const q = Math.round(x.now / x.cap * 100), sc = Math.max(160, q * 1.05), ov = q > 100;
      return `<span class="n">${nm}</span>${bar({ p: PK[p], fill: Math.min(q, 100) / sc * 100, over: ov ? [100 / sc * 100, q / sc * 100] : null, pl: 100 / sc * 100 })}<span class="x${ov ? ' red' : ''}">${n0(x.now)}톤 · 상한의 ${q}%</span><span class="cp">상한 ${n0(x.cap)}${ov ? ` · <b class="red">초과 ${n0(dR(x.now, x.cap))}톤</b>` : ` · 여유 ${n0(dR(x.cap, x.now))}톤`}</span>`; };
    return `<div class="k stk" title="MES 소재재고(02 현황과 같은 값) · 세로선 = 상한('27 판생그룹 월말 최대)"><div class="h">소재 재고<small>MES ${md(H.asOf)}</small></div>${row('G', `도금 ${esc(((H.G || {}).stockMat || {}).lab || '')}`.trim())}${row('C', '컬러 소재')}</div>`;
  };

  /* ── 부족 · 일정(m4) ── */
  function viewShort(D) {
    const MO = D.mat_order, GV = MO && MO.groups;
    if (!GV) return '<div class="err">소재 관제 자료가 아직 없습니다 — 매일 아침 자동 점검 뒤 채워집니다.</div>';
    const td = MO.today, end = GV.to, ms = UI.matView(MO).filter((m) => UI.inScope(m.plant)), LT = UI.matLate(MO.late);
    const of = (st) => ms.filter((m) => m.st === st), sh = (L) => L.reduce((a, m) => a + (m.short || 0), 0);
    const kp = `<div class="kp k5">${kc('발주 지연', of('late').length, '개 소재', LT ? `발주 지연 물량 ${n0(LT.t)}톤` : '–', of('late').length > 0)}
${kc('2주 안 발주', of('soon').length, '개 소재', `3달 발주 필요 ${n0(sh(of('soon')))}톤`)}
${kc('발주 예정', of('plan').length, '개 소재', `3달 발주 필요 ${n0(sh(of('plan')))}톤`)}
${kc('충분', of('ok').length, '개 소재', '재고 · 입고 예정으로 충분')}${stockCard(D.suju)}</div>`;
    let rows = '';
    for (const p of ['G', 'C']) {
      const L = ms.filter((m) => m.plant === p).sort((a, b) => rank(a) - rank(b) || (b.lateT || 0) - (a.lateT || 0) || (b.short || 0) - (a.short || 0));
      if (!L.length) continue;
      rows += `<div class="tl gp"><span>${p === 'G' ? '도금 소재' : '컬러 구매 소재'}</span><span></span><span></span><span></span></div>`;
      for (const m of L.filter((x) => rank(x) < 4)) rows += `<div class="tl r" tabindex="0" role="link" data-k="${esc(m.key)}" title="${esc(m.name)} 해당 주문 · 3달 수지 보기"><div class="nm">${esc(m.name)}<small>${m.lt}일</small></div><div class="st">${chip(m)}</div>${sched(m, td, end)}<div class="lt${m.lateT >= 0.5 ? ' red' : ''}">${m.lateT >= 0.5 ? n0(m.lateT) : '–'}</div></div>`;
      const ok = L.filter((x) => rank(x) === 4);
      if (ok.length) rows += `<div class="tl r okr">${ok.length === 1 ? `<div class="nm">${esc(ok[0].name)}<small>${ok[0].lt}일</small></div>` : `<div class="nm">충분 ${ok.length}개</div>`}<div class="st"><span class="chip ok">충분</span></div><div class="okl">${ok.length === 1 ? '3달 재고 · 입고 예정으로 충분' : ok.map((m) => `<a href="v3/mat.html#sh=${encodeURIComponent(m.key)}">${esc(m.name)}</a>`).join(' · ')}</div><div class="lt">–</div></div>`;
    }
    return kp + `<section class="card tlw"><div class="hrow"><h2>발주 · 입고 일정<small>${md(td)}~${md(end)} 3달 · 굵은 선 = 발주 → 입고(리드타임) · 빨간 칸 = 부족 기간</small></h2></div>
<div class="tl hd"><span>소재 · 리드타임</span><span>상태</span>${monTicks(td, end)}<span>발주 지연 톤</span></div>${rows}</section>`;
  }

  /* ── 한 소재 펼침(m23) ── */
  function orders(D, m) {
    const GV = D.mat_order.groups;
    if (!OM) OM = CT.orders(D);
    const usedBy = {}; for (const g of GV.groups || []) for (const x of g.mats || []) (usedBy[x.key] = usedBy[x.key] || []).push({ group: g.group, use: x.use });
    const gs = (usedBy[m.key] || []).filter((x) => x.use >= 1);
    const og = new Set(gs.flatMap((x) => GMAP[x.group] || [x.group]));
    const fit = (o) => { const f = String((o.src && o.src.fam) || o.item || ''), t = `${o.item} ${(o.src && o.src.usgNm) || ''} ${(o.src && o.src.spec) || ''}`;
      return /AL용/.test(m.name) ? /^AL/.test(f) : /GI\/GL/.test(m.name) ? /AZ|MAC|GI/.test(f) : /SUS/.test(m.name) ? /STS|SUS/i.test(t) : false; };
    const live = (o) => !o.closed && !CT.isStale(o) && o.remT > 0.5;
    const conf = m.plant === 'G' ? OM.G.filter((o) => live(o) && (o.src.lateIn || o.matSt === '미발주') && fit(o)) : [];
    const cs = new Set(conf.map((o) => o.id));
    const est = m.first ? OM.all.filter((o) => o.pl === m.plant && og.has(o.grp) && live(o) && o.needProd && o.needProd >= m.first && !cs.has(o.id)) : [];
    // 줄 이름 = 주문의 판매그룹(자동차강판 → 자동차, 자가재(…) → 자가재: 02 현황 · 주간 관제와 같은 묶음)
    return { gs, conf, est, gOf: (o) => (/^자동차/.test(o.grp) ? '자동차' : /^자가재/.test(o.grp) ? '자가재' : o.grp || '판매그룹 미상') };
  }
  function viewDetail(D, key) {
    const MO = D.mat_order, GV = MO.groups, td = MO.today, end = GV.to;
    const m = UI.matView(MO).find((x) => x.key === key);
    if (!m) return '<div class="err">이 소재를 찾을 수 없습니다.</div>';
    const late = m.lateT >= 0.5, hasShort = m.short > 0.5 && !m.pos;
    const kp = `<div class="kp">${kc('발주 지연', late ? n0(m.lateT) : '0', '톤', m.deadline ? `발주 마감 ${md(m.deadline)}${late ? ' 지남' : ''}` : '발주 마감 –', late)}
${kc('3달 발주 필요', hasShort ? n0(m.short) : '0', '톤', `3달 필요 ${n0(m.need)}톤`)}
${kc('부족 시작', hasShort && m.first ? md(m.first) : '–', '', `리드타임 ${m.lt}일${m.ltDef ? '(기본)' : ''}`)}
${kc('다음 발주', m.next ? md(m.next) : '–', '', esc(m.rule || '–'), false, m.next && m.nextT >= 1 ? ` <span class="v2">· ${n0(m.nextT)}톤</span>` : '')}</div>`;
    // 해당 주문(판매그룹 × 생산 필요일 구간)
    const O = hasShort ? orders(D, m) : { gs: [], conf: [], est: [], gOf: () => '' };
    const all = [...O.conf.map((o) => [o, 1]), ...O.est.map((o) => [o, 0])];
    const lastD = addD(addD(td.slice(0, 8) + '01', 32).slice(0, 8) + '01', -1);
    const maxNd = all.reduce((a, [o]) => (o.needProd && o.needProd > a ? o.needProd : a), end);
    const cols = [{ k: 'past', h: '생산 필요 지남', s: `${md(addD(td, -1))}까지`, f: (d) => !d || d < td }, { k: 'cur', h: `${md(td)}~${+lastD.slice(8)}`, f: (d) => d <= lastD }];
    for (let d = addD(lastD, 1); d.slice(0, 7) <= end.slice(0, 7); d = addD(d, 32).slice(0, 8) + '01') { const ym = d.slice(0, 7); cols.push({ k: ym, h: `${+ym.slice(5)}월`, f: (x) => x.slice(0, 7) === ym }); }
    if (maxNd.slice(0, 7) > end.slice(0, 7)) { const nx = addD(end.slice(0, 8) + '01', 32).slice(0, 7); cols.push({ k: 'after', h: `${+nx.slice(5)}월 이후`, f: () => true }); }   // 3달 뒤 생산 필요 주문은 한 칸으로
    cols.forEach((c) => { if (m.first && c.f(m.first) && c.k !== 'past') c.s = `${md(m.first)} 부족`; });
    const colOf = (d) => cols.findIndex((c) => c.f(d));
    const cell = {}, add = (g, ci, cf, t) => { const k = `${g}|${ci}`; const x = (cell[k] = cell[k] || { c: 0, ct: 0, e: 0, et: 0 }); if (cf) { x.c++; x.ct += t; } else { x.e++; x.et += t; } };
    for (const [o, cf] of all) { const ci = colOf(o.needProd), g = O.gOf(o); add(g, ci, cf, o.remT); add('계', ci, cf, o.remT); add(g, 'T', cf, o.remT); add('계', 'T', cf, o.remT); }
    const G = [...new Set(all.map(([o]) => O.gOf(o)))].sort((a, b) => ((cell[`${b}|T`] || {}).ct + (cell[`${b}|T`] || {}).et) - ((cell[`${a}|T`] || {}).ct + (cell[`${a}|T`] || {}).et));
    const tot = (x) => (x ? x.ct + x.et : 0), cnt = (x) => (x ? x.c + x.e : 0);
    const mx = Math.max(1, ...Object.entries(cell).filter(([k]) => !k.endsWith('|T')).map(([, x]) => tot(x)));
    const cc = (g, ci, sum) => { const x = cell[`${g}|${ci}`], ps = cols[ci].k === 'past';
      if (!x || tot(x) < 0.5) return `<div class="c${ps ? ' ps' : ''}${sum ? ' tt' : ''}"><span class="z">–</span></div>`;
      return `<div class="c${ps ? ' ps' : ''}${sum ? ' tt' : ''}" title="확인 ${x.c}건 ${n0(x.ct)}톤 · 추정 ${x.e}건 ${n0(x.et)}톤"><div><b class="${ps ? 'red' : ''}">${n0(tot(x))}</b><small>${cnt(x)}건</small></div><span class="mb">${x.ct >= 0.5 ? `<i style="width:${(x.ct / mx * 100).toFixed(2)}%;background:var(--${PK[m.plant]})"></i>` : ''}${x.et >= 0.5 ? `<i style="width:${(x.et / mx * 100).toFixed(2)}%;background:var(--${PK[m.plant]}-m)"></i>` : ''}</span></div>`; };
    const tc = (g, sum) => { const x = cell[`${g}|T`]; return `<div class="c tt"><div><b>${n0(tot(x))}</b><small>${cnt(x)}건</small></div></div>`; };
    const gt = `grid-template-columns:118px repeat(${cols.length}, minmax(0, 1fr)) minmax(0, 1.1fr)`;
    const og = all.length ? `<div class="og" style="${gt};grid-template-rows:auto repeat(${G.length + 1}, minmax(0, 1fr))"><div class="h">판매그룹</div>${cols.map((c) => `<div class="h${c.k === 'past' ? ' ps' : ''}">${c.h}${c.s ? `<small>${c.s}</small>` : ''}</div>`).join('')}<div class="h tt">계</div>
${G.map((g) => `<div class="g">${esc(g)}</div>${cols.map((c, ci) => cc(g, ci)).join('')}${tc(g)}`).join('')}
<div class="g tt">계</div>${cols.map((c, ci) => cc('계', ci, true)).join('')}${tc('계', true)}</div>` : `<div class="err">${hasShort ? '걸린 주문 없음' : m.pos ? '포스코 지급 소재 — 우리 발주 아님' : '3달 재고 · 입고 예정으로 충분 — 걸린 주문 없음'}</div>`;
    const cA = O.conf.length, eA = O.est.length;
    const ordCard = `<section class="card"><div class="hrow"><h2>해당 주문<small>주문 잔량(톤) · 생산 필요일 구간 × 판매그룹 · 확인 ${n0(cA)}건 · 추정 ${n0(eA)}건${hasShort ? ` · 담당 ${esc(CT.DEPT.mat)} 미조치` : ''}</small></h2>
<div class="lgd2"><span><i style="background:var(--${PK[m.plant]})"></i>확인</span><span><i style="background:var(--${PK[m.plant]}-m)"></i>추정</span></div></div>${og}</section>`;
    // 3달 소재 수지
    const sg = [['재고', m.stock || 0, 'var(--s1)'], ['입고 예정', m.arr || 0, 'var(--s2)'], ['발주 지연', m.lateT || 0, 'var(--bad)'], ['발주 예정', Math.max(0, (m.short || 0) - (m.lateT || 0)), 'var(--s3)']];
    const sT = sg.reduce((a, x) => a + x[1], 0) || 1;
    const bal = `<div class="sb">${sg.filter((x) => x[1] >= 0.5).map(([n, v, c]) => `<i style="width:${(v / sT * 100).toFixed(2)}%;background:${c}${c === 'var(--s3)' ? ';color:var(--s3-tx)' : c === 'var(--s1)' ? ';color:var(--s1-tx)' : ''}" title="${n} ${n0(v)}톤">${v / sT > 0.09 ? n0(v) : ''}</i>`).join('')}</div>
<div class="sl">${sg.map(([n, v, c]) => `<span><b class="${n === '발주 지연' && v >= 0.5 ? 'red' : ''}">${v >= 0.5 ? n0(v) : '–'}</b><i style="background:${c}"></i>${n}</span>`).join('')}</div>`;
    const GU = (O.gs.length ? O.gs : []).slice().sort((a, b) => b.use - a.use), gmx = Math.max(1, ...GU.map((x) => x.use));
    const gu = GU.length ? `<h2 style="margin:10px 0 2px">판매그룹별 3달 사용<small>톤</small></h2><div class="gu">${GU.map((x) => `<span class="n">${esc(x.group)}</span>${bar({ p: PK[m.plant], size: 'md', fill: x.use / gmx * 100 })}<span class="x">${n0(x.use)}</span>`).join('')}</div>` : '';
    const side1 = `<section class="card"><h2>3달 소재 수지<small>${md(td)}~${md(end)} · 네 칸 합 = 필요 ${n0(m.need)}톤</small></h2>${bal}${gu}</section>`;
    const fromD = addD(m.deadline && m.deadline < td ? m.deadline : td, -6);
    const side2 = `<section class="card"><h2>발주 · 입고 일정<small>${m.next ? '다음 발주' : '발주 마감'} + 리드타임 ${m.lt}일</small></h2><div class="bigax">${monTicks(fromD, end)}${sched(m, td, end, { today: true, redDl: true, big: true, from: fromD })}</div>
<div class="facts"><div><b>${m.lt}일</b><span>리드타임</span></div><div><b>${m.safe != null ? m.safe + '일' : '–'}</b><span>투입 여유</span></div><div><b>${hasShort ? esc(CT.DEPT.mat) : '–'}</b><span>담당부서</span></div><div><b>${hasShort ? '미조치' : '–'}</b><span>조치 상태</span></div></div></section>`;
    return kp + `<div class="dt">${ordCard}<div class="side">${side1}${side2}</div></div>`;
  }

  /* ── 입고 계획(m24): 옛 gyehoek.html#mat 계산을 그대로 실어 읽음 ── */
  let SINK = null, SINK_OK = false;
  const loadJs = (u) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = u; s.onload = res; s.onerror = rej; document.body.appendChild(s); });
  const wait = (f, ms = 30000) => new Promise((res, rej) => { const t0 = Date.now(); (function go() { let v = null; try { v = f(); } catch (e) { /* 아직 */ } if (v) res(v); else if (Date.now() - t0 > ms) rej(new Error('시간 초과')); else setTimeout(go, 80); })(); });
  function sink() {
    if (SINK) return SINK;
    // 옛 gyehoek.html 소재 탭과 같은 칸(supply.js · mat_v2.js 가 찾는 id) — 화면에는 안 보임
    document.body.insertAdjacentHTML('beforeend', `<div id="mt-sink" aria-hidden="true"><div id="shell" data-page="gyehoek" hidden></div><section id="lock" hidden><form id="f"><input id="pw"></form><p id="msg"></p></section><div id="main" hidden>
<div class="sbar"><span id="s-meta"></span><div class="tabs" id="s-mon"></div></div><section id="s-ojudge" hidden></section><section id="s-msum"></section>
<div id="m4"><section id="m4-grp"></section><section id="m4-cal"></section><div class="det" id="s-det2"></div><section id="m4-sum"></section></div><section><div id="s-cal3"></div></section></div><div id="s-tip"></div></div>`);
    SINK = (async () => {
      for (const u of ['ui/cal.js?v=1620490828', 'ui/proccalc.js?v=7222817409', 'ui/optable.js?v=4952956940', 'supply.js?v=8158912930', 'mat_v2.js?v=9421740526']) await loadJs(u);
      await wait(() => window.SupMat && SupMat.MP && SupMat.view && document.querySelector('#s-mon button'), 60000);
      SINK_OK = true;
    })();
    return SINK;
  }
  const months = () => [...document.querySelectorAll('#s-mon button[data-m]')].map((b) => b.dataset.m);
  async function viewOf(mon) {
    const b = document.querySelector(`#s-mon button[data-m="${mon}"]`);
    if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
    return wait(() => SupMat.view && SupMat.view.mon === mon && SupMat.view, 15000);
  }
  // 옛 gyehoek.js matDash 와 같은 식(판매그룹별 소재 발주 · 입고)
  function grpCalc(mon) {
    const S = window.SupMat, today = S.today;
    const GN_ = { 자동차강판: '자동차', 컬러수출: '컬러수출(가전 포함)', 가전수출: '컬러수출(가전 포함)', 건재수출: '컬러수출(가전 포함)', 가전내수: '컬러수출(가전 포함)' };
    const gname = (g) => GN_[g] || g || '판매그룹 미상';
    const nz = (x) => String(x || '').replace(/\s/g, ''), P0 = S.MP.P || {}, F = S.fhp || {};
    const info = {}; for (const [k, L] of Object.entries(F.ord || {})) { const [pl, , , dt] = k.split('|'); for (const x of L) info[nz(x)] = { pl, dt }; }
    const grpOf = {}; for (const [k, v] of Object.entries(F.po || {})) grpOf[nz(k)] = gname(v[2]);
    const mEnd = addD(addD(mon + '-01', 32).slice(0, 7) + '-01', -1), cur = today.slice(0, 7) === mon;
    const PL0 = [['G', ['도금수출', '도금국내', '자동차', '자가재']], ['C', ['컬러수출(가전 포함)', '컬러건재', '수요개발']]];
    const ix = (gs, g) => { const i = gs.indexOf(g); return i < 0 ? 99 : i; };
    const out = { cur, mon, P: {} };
    if (cur) {
      const A = {}, get = (pl, g) => (A[`${pl}|${g}`] = A[`${pl}|${g}`] || { pl, g, o: 0, op: 0, arr: 0, od: 0 }), open = {};
      for (const x of (P0.knownInfo || {}).stale || []) { const k = nz(x.po); open[k] = (open[k] || 0) + (x.t || 0); }
      for (const x of P0.known || []) { const k = nz(x.po), g = grpOf[k] || '판매그룹 미상', pl = (info[k] || {}).pl || x.plant; open[k] = (open[k] || 0) + (x.t || 0);
        if (/예정일 지남/.test(x.note || '')) get(pl, g).od += x.t; else if (x.date >= mon + '-01' && x.date <= mEnd) get(pl, g).arr += x.t; }
      for (const [k, v] of Object.entries(F.po || {})) { const kk = nz(k), I = info[kk]; if (!I || I.dt.slice(0, 7) !== mon) continue; const a = get(I.pl, gname(v[2])); a.o += v[1] || 0; a.op += Math.min(v[1] || 0, open[kk] || 0); }
      for (const [pl, gs] of PL0) { if (!UI.inScope(pl)) continue; const L = Object.values(A).filter((a) => a.pl === pl && a.g !== '판매그룹 미상' && (a.o >= 0.5 || a.arr >= 0.5 || a.od >= 0.5)).sort((x, y) => ix(gs, x.g) - ix(gs, y.g));
        if (L.length) out.P[pl] = { L, T: L.reduce((t, a) => ({ o: t.o + a.o, op: t.op + a.op, arr: t.arr + a.arr, od: t.od + a.od }), { o: 0, op: 0, arr: 0, od: 0 }) }; }
      return out;
    }
    const GU = (g0) => { const g = String(g0 || '').replace(/\s/g, ''); return /^자동차/.test(g) ? '자동차' : /수요개발/.test(g) ? '수요개발' : /가전|건재수출|컬러수출/.test(g) ? '컬러수출(가전 포함)' : /건재|계획재|주문재/.test(g) ? '컬러건재' : gname(g); };
    const B = {}, gb = (pl, g) => (B[`${pl}|${g}`] = B[`${pl}|${g}`] || { pl, g, ord: 0, nw: 0, late: 0, dl: '' }), inM = (d) => d >= mon + '-01' && d <= mEnd;
    for (const j of S.MP.J || []) {
      if (j.kind === 'pos' || j.short < 1 || !UI.inScope(j.plant)) continue;
      const ib = j.needBy < today ? today : j.needBy; if (!inM(ib)) continue;
      const t = (j.split || []).filter((x) => x.t >= 1).reduce((a_, x) => a_ + x.t, 0); if (t < 0.5) continue;
      const U = (j.use || []).filter((u) => u[3] > 0), ut = U.reduce((x, u) => x + u[3], 0);
      for (const [g, v] of (ut ? U.map((u) => [GU(u[1]), t * u[3] / ut]) : [['판매그룹 미상', t]])) { const b = gb(j.plant, g); b.nw += v; if (j.deadline && j.deadline < today) b.late += v; else if (j.deadline && (!b.dl || j.deadline < b.dl)) b.dl = j.deadline; }
    }
    for (const x of P0.known || []) { if (/예정일 지남/.test(x.note || '') || !inM(x.date) || !UI.inScope(x.plant)) continue; gb((info[nz(x.po)] || {}).pl || x.plant, GU(grpOf[nz(x.po)] || '')).ord += x.t || 0; }
    for (const [pl, gs] of PL0) { if (!UI.inScope(pl)) continue; const L = Object.values(B).filter((b) => b.pl === pl && b.g !== '판매그룹 미상' && b.ord + b.nw >= 0.5).sort((x, y) => ix(gs, x.g) - ix(gs, y.g));
      if (L.length) out.P[pl] = { L, T: L.reduce((t, b) => ({ ord: t.ord + b.ord, nw: t.nw + b.nw, late: t.late + b.late, dl: !t.dl || (b.dl && b.dl < t.dl) ? b.dl || t.dl : t.dl }), { ord: 0, nw: 0, late: 0, dl: '' }) }; }
    return out;
  }
  const fpc = (c) => { const need = c.ord + c.nw; return need >= 0.5 ? Math.min(Math.round(c.ord / need * 100), c.nw >= 0.5 ? 99 : 100) : null; };   // 옛 matDash fr() 확보율
  const tpc = (r) => (r.need ? Math.min(Math.round((r.rec + r.ord) / r.need * 100), r.nw + (r.ovr || 0) >= 0.5 ? 99 : 100) : 100);   // 옛 mat_v2.js pc()
  function judge(C) {   // 옛 mat_v2.js judge() 와 같은 판정 · 같은 글
    if (C.st === 'na' && C.giv) return ['지급재', ''];
    if (C.st === 'na') return ['–', ''];
    if (C.st === 'bad' && C.lateOnly) return [`발주 지연 · ${md(C.day)}부터 부족`, 'red'];
    if (C.st === 'bad') return [`${md(C.day)}부터 부족${C.dNm ? ' ' + String(C.dNm).replace(/^F\/H\((.+)\)$/, '$1') : ''}`, 'red'];
    if (C.st === 'warn' && C.low) return [`월말 ${C.low.days.toFixed(1)}일분`, 'wn'];
    if (C.st === 'warn') return [`${md(C.day)} 재고 적음`, 'wn'];
    return ['충분', 'grn'];
  }
  function planDefer() {   // 옛 mat_v2.js 발주 · 입고 캘린더 머리
    const LT_ = SupMat.late || {}, PD = (LT_.planDefer || (LT_.items || []).filter((x) => x.by === 'spec')).filter((x) => UI.inScope(x.plant)).flatMap((x) => (x.sizes || []).map((z) => ({ mat: z[0], t: +z[2] || 0, need: z[3] }))).filter((z) => z.t >= 0.5 && z.need && z.need < '2027-01-01');
    const t = PD.reduce((a, z) => a + z.t, 0), ms = [...new Set(PD.map((z) => +z.need.slice(5, 7)))].sort((a, b) => a - b);
    const by = Object.entries(PD.reduce((o, z) => { o[z.mat] = (o[z.mat] || 0) + z.t; return o; }, {})).sort((a, b) => b[1] - a[1]);
    return { t, ms, by };
  }
  let INV = null;   // 입고 계획 그림(달마다 한 번 계산)
  async function loadIn() {
    await sink();
    const MS = months(), R = {};
    for (const mo of MS) R[mo] = await viewOf(mo);
    const today = SupMat.today, G = {}; for (const mo of MS) G[mo] = grpCalc(mo);
    INV = { MS, R, G, today, pd: planDefer() };
    const b = document.querySelector(`#s-mon button[data-m="${today.slice(0, 7)}"]`); if (b) b.click();
    render();
  }
  function viewIn() {
    if (!INV) { if (!SINK) loadIn().catch((e) => { console.error(e); const el = document.getElementById('ct-main'); if (el && SV === 2) el.innerHTML = '<div class="err">소재 입고 자료를 불러오지 못했습니다.</div>'; }); return '<div class="ldg">입고 계획 계산 중…</div>'; }
    const { MS, R, G, today, pd } = INV, mon = MS[Math.min(MI, MS.length - 1)], V = R[mon], M = +mon.slice(5), cur = today.slice(0, 7) === mon;
    const gOf = (p) => V.groups.find((g) => g.pl === p);
    const nx = MS[MS.indexOf(mon) + 1], NG = nx ? G[nx] : null;   // 선택한 달의 다음 달
    const card = (p) => { const g = gOf(p); if (!g) return kc(`${M}월 ${PN[p]} 소재`, '–', '', '자료 없음');
      return cur ? kc(`${M}월 ${PN[p]} 소재 실입고`, PRE + (g.need ? Math.round(g.rec / g.need * 100) : '–'), '%', `실입고 ${n0(g.rec)} / 계획 ${n0(g.need)}톤 · 확보율 ${tpc(g)}%`)
        : kc(`${M}월 ${PN[p]} 소재 확보율`, PRE + tpc(g), '%', `예정 ${n0(g.ord)} / 계획 ${n0(g.need)} · 미발주 ${n0(g.nw)}톤`, g.nw >= 0.5 && tpc(g) < 100 ? false : false); };
    const PRE = '<span class="pre">입고 계획의</span>';
    const nT = (p) => (NG && NG.P[p] ? NG.P[p].T : null);
    const c3 = NG ? `<div class="k"><div class="t">${+nx.slice(5)}월 확보율 · 입고 계획 대비</div><div class="v">${['G', 'C'].map((p) => { const t = nT(p); return t ? `${fpc(t)}<small>%</small><span class="lb2">${PN[p]}</span>` : ''; }).join('')}</div><div class="s">미발주 ${['G', 'C'].map((p) => (nT(p) ? `${PN[p]} ${n0(nT(p).nw)}` : '')).filter(Boolean).join(' · ')}톤</div></div>` : (() => { const GT = G[mon].P, lt = (p) => ((GT[p] || {}).T || {}).late || 0, t = lt('G') + lt('C');   // 마지막 달: 그 달 미발주 중 발주 마감 지남(옛 matDash 같은 값)
      return kc(`${M}월 미발주 중 발주 지연`, n0(t), '톤', ['G', 'C'].filter((p) => GT[p]).map((p) => `${PN[p]} ${n0(lt(p))}`).join(' · ') || '–', t >= 0.5); })();
    const c4 = kc(`${pd.ms.length ? pd.ms.map((x) => x + '월').join('·') + ' ' : ''}판생 계획재 소재 부족`, n0(pd.t), '톤', pd.by.length ? pd.by.map(([mt, t]) => `${esc(mt)} ${n0(t)}`).join(' · ') : '없음', pd.t >= 0.5);
    const kp = `<div class="kp">${card('G')}${card('C')}${c3}${c4}</div>`;
    // 소재 유형별 입고(주 그림)
    const nD = +addD(addD(mon + '-01', 32).slice(0, 7) + '-01', -1).slice(8), tk = cur ? (+today.slice(8) - 1) / nD * 100 : null;
    const seg = (r) => { const T = r.need || 1, w = (v) => (v / T * 100).toFixed(2), lab = (v) => (v / T > 0.13 ? n0(v) : '');
      return `<div class="skw"><div class="sk" title="실입고 ${n0(r.rec)} · 입고 예정 ${n0(r.ord)} · 입고 지연 ${n0(r.ovr || 0)} · 미발주 ${n0(r.nw)}톤">${r.rec >= 0.5 ? `<i class="a" style="width:${w(r.rec)}%">${lab(r.rec)}</i>` : ''}${r.ord >= 0.5 ? `<i class="b" style="width:${w(r.ord)}%">${lab(r.ord)}</i>` : ''}${(r.ovr || 0) >= 0.5 ? `<i class="c" style="width:${w(r.ovr)}%">${lab(r.ovr)}</i>` : ''}${r.nw >= 0.5 ? `<i class="d" style="width:${w(r.nw)}%">${lab(r.nw)}</i>` : ''}</div>${tk != null ? `<span class="tdl" style="left:${tk.toFixed(2)}%"></span>` : ''}</div>`; };
    let rows = '';
    for (const g of V.groups) {
      if (!g.cs.length) continue;
      rows += `<div class="it r gp"><span class="n">${PN[g.pl]} 소재</span>${seg(g)}<span class="x">${n0(g.need)}</span><span class="x">${tpc(g)}%</span><span class="x">${g.stock == null ? '–' : n0(g.stock)}</span><span class="j">${g.flag ? `<span class="red">부족 · 적음 ${g.flag}종</span>` : '<span class="grn">충분</span>'}</span></div>`;
      for (const C of g.cs) C.rows.forEach((t, i) => { const [jt, jc] = judge(C);
        rows += `<div class="it r"><span class="n">${esc(t.c)}</span>${seg(t)}<span class="x">${n0(t.need)}</span><span class="x">${tpc(t)}%</span><span class="x"${C.names.length ? ` title="${esc(C.byNm ? C.byNm.map(([nm, v]) => `${nm} ${n0(v)}톤`).join(' · ') : C.names.join(', '))}"` : ''}>${i === 0 ? (C.stock == null ? '–' : n0(C.stock)) : ''}</span><span class="j ${jc === 'red' ? 'red' : jc === 'grn' ? 'grn' : ''}"${jc === 'wn' ? ' style="color:var(--warn)"' : ''} title="${esc(jt)}">${i === 0 ? esc(jt) : ''}</span></div>`; });
    }
    const lg = `<div class="lgd2"><span><i class="a"></i>${cur ? '실입고' : '실입고'}</span><span><i class="b"></i>입고 예정</span><span><i class="c"></i>입고 지연</span><span><i class="d"></i>미발주</span></div>`;
    const main = `<section class="card"><div class="hrow"><h2>${M}월 소재 유형별 입고<small>막대 끝 = 입고 계획 100%</small></h2>${lg}</div>
<div class="it hd"><span>소재</span>${cur ? `<span class="skw"><span class="tdh${tk > 55 ? ' r' : ''}" style="left:${tk.toFixed(2)}%">${md(addD(today, -1))} 기준 ${Math.round(tk)}%</span></span>` : '<span>입고 계획 대비</span>'}<span>입고 계획</span><span>확보율<small>계획 대비</small></span><span>지금 재고</span><span>재고 상태</span></div>${rows}</section>`;
    // 판매그룹별 확보율(다음 두 달)
    const n2 = MS.slice(MS.indexOf(today.slice(0, 7)) + 1).slice(0, 2);
    const gl = [];
    for (const p of ['G', 'C']) { const names = new Set(); n2.forEach((mo) => ((G[mo].P[p] || {}).L || []).forEach((b) => names.add(b.g))); if (!names.size) continue; gl.push([p, null]); for (const nm of [...names]) gl.push([p, nm]); }
    const pcOf = (mo, p, nm) => { const X = G[mo].P[p]; if (!X) return null; const c = nm == null ? X.T : X.L.find((b) => b.g === nm); return c ? fpc(c) : null; };
    const gq = n2.length ? `<section class="card"><h2>판매그룹별 확보율<small>입고 예정 ÷ 입고 계획</small></h2><div class="gq" style="grid-template-columns:118px repeat(${n2.length}, minmax(0, 1fr))"><div class="h">판매그룹</div>${n2.map((mo) => `<div class="h">${+mo.slice(5)}월</div>`).join('')}
${gl.map(([p, nm]) => `<div class="n${nm == null ? ' gp' : ''}">${nm == null ? PN[p] + ' 소재' : esc(nm.replace('(가전 포함)', ''))}</div>${n2.map((mo) => { const q = pcOf(mo, p, nm); return q == null ? '<div class="pc"><span></span><b>–</b></div>' : `<div class="pc">${bar({ p: PK[p], size: 'md', fill: q })}<b>${q}%</b></div>`; }).join('')}`).join('')}</div></section>` : '';
    // 이달: 판매그룹별 입고 지연 · 다른 달: 판매그룹별 미발주 · 발주 마감
    const GM = G[mon]; let gd = '';
    if (GM.cur) {
      const L = ['G', 'C'].flatMap((p) => ((GM.P[p] || {}).L || []).map((a) => ({ ...a, p }))), mx = Math.max(1, ...L.map((a) => a.od));
      const T = ['G', 'C'].map((p) => GM.P[p] && { ...GM.P[p].T, g: `${PN[p]} 소재`, p, tot: 1 }).filter(Boolean);
      const ln = (a) => `<span class="n${a.tot ? ' gp' : ''}">${esc(a.g.replace('(가전 포함)', ''))}</span><div class="t0">${a.od >= 0.5 && !a.tot ? `<i style="width:${(a.od / mx * 100).toFixed(2)}%"></i>` : ''}</div><span class="x${a.od >= 0.5 ? ' red' : ''}">${a.od >= 0.5 ? n0(a.od) : '–'}</span><span class="y">${a.o >= 0.5 ? `${n0(a.o)}<small> (${n0(a.op)})</small>` : '–'}</span><span class="y">${a.arr >= 0.5 ? n0(a.arr) : '–'}</span>`;
      gd = `<section class="card"><h2>${M}월 판매그룹별 입고 지연<small>톤 · ${M}월 발주(그중 미입고) · ${md(today)}~ 입고 예정</small></h2><div class="gd"><span class="h">판매그룹</span><span class="h"></span><span class="h">입고 지연</span><span class="h">${M}월 발주</span><span class="h">입고 예정</span>
${['G', 'C'].map((p) => T.filter((t) => t.p === p).map(ln).join('') + L.filter((a) => a.p === p).map(ln).join('')).join('')}</div></section>`;
    } else {
      const L = ['G', 'C'].flatMap((p) => ((GM.P[p] || {}).L || []).map((b) => ({ ...b, p }))), mx = Math.max(1, ...L.map((b) => b.nw));
      const T = ['G', 'C'].map((p) => GM.P[p] && { ...GM.P[p].T, g: `${PN[p]} 소재`, p, tot: 1 }).filter(Boolean);
      const ln = (b) => `<span class="n${b.tot ? ' gp' : ''}">${esc(b.g.replace('(가전 포함)', ''))}</span><div class="t0" style="background:var(--grid)">${b.nw >= 0.5 && !b.tot ? `<i style="width:${(b.nw / mx * 100).toFixed(2)}%;background:var(--s4);box-shadow:none"></i>` : ''}${b.late >= 0.5 && !b.tot ? `<i style="width:${(b.late / mx * 100).toFixed(2)}%"></i>` : ''}</div><span class="x">${b.nw >= 0.5 ? n0(b.nw) : '–'}</span><span class="y">${b.ord >= 0.5 ? n0(b.ord) : '–'}</span><span class="y${b.late >= 0.5 ? ' red' : ''}">${b.late >= 0.5 ? `지연 ${n0(b.late)}` : b.dl ? md(b.dl) : '–'}</span>`;
      gd = `<section class="card"><h2>${M}월 판매그룹별 미발주<small>톤 · 빨강 = 발주 마감 지남</small></h2><div class="gd"><span class="h">판매그룹</span><span class="h"></span><span class="h">미발주</span><span class="h">입고 예정</span><span class="h">발주 마감</span>
${['G', 'C'].map((p) => T.filter((t) => t.p === p).map(ln).join('') + L.filter((b) => b.p === p).map(ln).join('')).join('')}</div></section>`;
    }
    return kp + `<div class="ip">${main}<div class="side">${gq}${gd}</div></div>`;
  }

  function render() {
    const m = document.getElementById('ct-main'); if (!m || !LD) return;
    const MO = LD.mat_order, GV = MO && MO.groups;
    const td = (MO && MO.today) || UI.today();
    let note = '';
    if (SV === 0 && KEY && GV) { const x = (GV.mats || []).find((y) => y.key === KEY); note = `<span class="note crumb"><a href="v3/mat.html#sh">${x && x.plant === 'G' ? '도금 소재' : '컬러 구매 소재'}</a> › <b>${esc(x ? x.name : KEY)}</b> · 3달(${md(GV.from)}~${md(GV.to)})</span>`; }
    else if (SV === 0) note = `<span class="note">기준 <b>${md(td)}</b>${GV ? ` · 3달(${md(GV.from)}~${md(GV.to)})` : ''}</span>`;
    const mseg = SV === 2 && INV ? V3.seg(INV.MS.map((x) => `${+x.slice(5)}월`), Math.min(MI, INV.MS.length - 1), 'mi') + `<span class="note">기준 <b>${md(addD(INV.today, -1))}</b></span>` : '';
    V3.top(`<h1>소재 · 재고</h1>${V3.tabs(['소재', '컬러건재 재고', '제품 재고 · 출하'], 0, 'mt')}${V3.seg(['부족 · 일정', '발주', '입고 계획'], SV, 'sv')}${mseg}${note}`);
    document.title = SV === 2 ? '소재 입고 계획' : KEY ? `소재 · ${KEY}` : '소재 부족 · 일정';
    m.innerHTML = SV === 2 ? viewIn() : KEY ? viewDetail(LD, KEY) : viewShort(LD);
    unclash(m);
    m.querySelectorAll('.sk i').forEach((i) => { if (i.textContent && i.scrollWidth > i.clientWidth + 1) i.textContent = ''; });   // 칸보다 긴 숫자는 지움(툴팁에 남음)
  }
  document.addEventListener('click', (e) => { const r = e.target.closest && e.target.closest('.tl.r[data-k]'); if (r && !e.target.closest('a')) setHash(`#sh=${encodeURIComponent(r.dataset.k)}`); });
  document.addEventListener('keydown', (e) => { const r = e.target.closest && e.target.closest('.tl.r[data-k]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setHash(`#sh=${encodeURIComponent(r.dataset.k)}`); } });
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const m = document.getElementById('ct-main'); if (m) { m.querySelectorAll('.tx.t, .tx.b').forEach((t) => { t.style.left = t.dataset.x + '%'; t.style.transform = ''; }); render(); } }, 150); });
  CT.boot(['mat_order.enc.json', 'suju.enc.json', 'cg_order_progress.enc.json', 'cc_order_progress.enc.json', 'cg_calendar.enc.json', 'portal.enc.json'], (D) => { LD = D; OM = null; render(); });
})();
