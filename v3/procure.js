/* 04 소재 · 발주 3판(시안 m25 발주 판단 · m26 입고 예정) — 옛 procure.html(procure.js) 과 같은 자료 · 같은 식(새 정의 없음)
   · 자료 = procure.enc.json(+ fh_leadtime.enc.json 엑셀 기준 F/H 납기) · 계산 = ui/proccalc.js ProcCalc.judge()/autoArr() 그대로
     이 브라우저 저장 상태(localStorage 'cgl-procure-v0': 업체 수량 · 직접 입력 입고예정 · 결정)도 옛 화면과 같이 읽음 — 고치는 곳은 옛 발주 화면
   · 발주 판단(m25)
       발주 지연 = UI.matLate(mat_order.late) (옛 발주 캘린더 첫 칸과 같은 공통 기준)
       이번 주 · 다음 주 발주 마감 = 옛 발주 캘린더 '2주 안 마감 발주(업체별 합)'(마감 = 업체 몫마다 정해진 발주일, 기준일 + 0~14일)를 기준일 + 0~6일 · 7~14일로 나눔
       조정 필요 = 옛 판단 보드 '2~4주' 칸 '발주 완료분 확인 · 조정 필요'(kind = check · adjust · nosup) 건수 · 발주 필요 합
       판단 목록 = 옛 판단 보드 묶음(지금 조치 = adjust · nosup · alt, 발주 완료분 확인 = check, 발주 예정 = normal)을 필요 주차(1주차 · 2~4주 · 5~8주 · 9주 이후)별로 · 3월까지 = 전체 발주 필요
       구매 요청 = 4주 안 '지금 조치 · 발주 완료분 확인' 줄(첫 사용일 순) · 결정 = 옛 화면에서 넣은 상태(없으면 판단대기)
   · 입고 예정(m26)
       소재별 = 옛 입고예정 탭 표(MES 미입고 발주 autoArr: 예정일 지남 · 이번 주 · 다음 주 · 3~4주 · 5주 이후) + 장기 미입고(knownInfo.stale, 계산 제외)
       늦음 = 예정일 지남 + 장기 미입고 · 입고 예정 = 소재별 합계(예정일 지남 포함, 장기 미입고 제외 — 옛 표 '합계')
       F/H 납기 = 옛 'F/H 납기 비교' 탭(엑셀 기준 byKind: 평균 · 95% · TF 35일 안 · 인도납기 평균) · 분기별 = 같은 탭 '분기별 추이'(trend 입고 평균)
   빨강 = 옛 화면 기준만: 발주 지연(마감 지남) · 예정일 지남 · 장기 미입고 */
(function () {
  'use strict';
  const { n0, esc } = V3;
  const addD = ProcCalc.addD, diff = ProcCalc.diff;
  const md = (d) => (d ? `${+String(d).slice(5, 7)}/${+String(d).slice(8, 10)}` : '–');
  const PN = { G: '도금', C: '컬러' }, PK = { G: 'dg', C: 'cc' };
  const WD = '일월화수목금토', wd = (d) => WD[new Date(d + 'T00:00:00Z').getUTCDay()];
  V3.frame({ page: 'mat', title: '소재 · 재고' });
  let LD = null, PV = /^#arr/.test(location.hash) ? 1 : 0;
  V3.on('mt', (i) => { if (i === 1) location.href = 'v3/stock.html'; else if (i === 2) location.href = 'v3/stock.html#pdt'; });
  V3.on('sv', (i) => { if (i === 0) location.href = 'v3/mat.html#sh'; else if (i === 2) location.href = 'v3/mat.html#in'; });
  V3.on('pv', (i) => { PV = i; try { history.replaceState(null, '', i ? '#arr' : '#judge'); } catch (e) { /* 무시 */ } render(); });
  addEventListener('hashchange', () => { PV = /^#arr/.test(location.hash) ? 1 : 0; render(); });
  const kc = (t, v, u, s, red) => `<div class="k"><div class="t">${t}</div><div class="v${red ? ' red' : ''}">${v}${u ? `<small>${u}</small>` : ''}</div><div class="s">${s}</div></div>`;

  function calc(D) {
    const P = D.procure; if (!P) return null;
    if (D.fh_leadtime) P.fhExcel = D.fh_leadtime;
    P.today = UI.today(P.today);
    let S = null; const C = ProcCalc.make(() => ({ D: P, S })); S = C.load();
    return { P, S, C, MO: D.mat_order, codeNm: (c) => P.matCode[c] || c || '–' };
  }

  /* ── 발주 판단(m25) ── */
  function viewJudge(X) {
    const { P, S, C, MO, codeNm } = X, td = S.today;
    const J = C.judge().filter((j) => UI.inScope(j.plant));
    const short = J.filter((j) => j.short >= 1 && j.kind !== 'pos');
    const P_ = short.flatMap((j) => (j.parts.length ? j.parts.map((p) => ({ ...j, short: p.t, deadline: p.dl, p })) : [{ ...j, deadline: j.deadline || j.needBy, p: null }]));
    const LT = UI.matLate(MO && MO.late);
    const soon = P_.filter((j) => j.deadline >= td && diff(j.deadline, td) <= 14).sort((a, b) => (a.deadline < b.deadline ? -1 : 1));
    const w1 = soon.filter((j) => diff(j.deadline, td) <= 6), w2 = soon.filter((j) => diff(j.deadline, td) >= 7), sm = (L) => L.reduce((a, j) => a + j.short, 0);
    const mon = C.monday(td), wkOf = (j) => diff(j.wk, mon) / 7;
    const PER = [['1주차', (w) => w < 1], ['2~4주', (w) => w >= 1 && w < 4], ['5~8주', (w) => w >= 4 && w < 8], ['9주 이후', (w) => w >= 8]];
    const GI = (j) => (['adjust', 'nosup', 'alt'].includes(j.kind) ? 0 : j.kind === 'check' ? 1 : 2);
    const V4 = J.filter((j) => wkOf(j) >= 1 && wkOf(j) < 4), adj = V4.filter((j) => ['adjust', 'nosup', 'check'].includes(j.kind));
    const nChk = V4.filter((j) => j.kind === 'check').length, nAdj = V4.filter((j) => ['adjust', 'nosup'].includes(j.kind)).length;
    const kp = `<div class="kp">${kc('발주 지연', LT ? n0(LT.t) : '–', '톤', LT ? `${LT.items.length}개 소재 · 마감 지남` : '소재 관제 자료 없음', LT && LT.t >= 0.5)}
${kc(`이번 주 발주 마감 ${md(td)}~${md(addD(td, 6))}`, n0(sm(w1)), '톤', `${w1.length}건${w1[0] ? ` · 첫 마감 ${md(w1[0].deadline)}` : ''}`)}
${kc(`다음 주 발주 마감 ${md(addD(td, 7))}~${md(addD(td, 14))}`, n0(sm(w2)), '톤', `${w2.length}건`)}
${kc('조정 필요 · 확인 2~4주', n0(adj.reduce((a, j) => a + j.short, 0)), '톤', `조정 필요 ${nAdj}건 · 발주 완료분 확인 ${nChk}건`)}</div>`;
    // 2주 발주 마감: 줄 = 소재, 칸 = 발주 지연 + 날짜(업체 몫 합)
    const days = Array.from({ length: 15 }, (_, i) => addD(td, i));
    const R = new Map(), row = (pl, nm) => { const k = `${pl}|${nm}`; if (!R.has(k)) R.set(k, { pl, nm, late: 0, dl: null, d: {}, t: 0 }); return R.get(k); };
    for (const x of (LT ? LT.items : [])) { const r = row(x.plant, x.name); r.late += x.t || 0; r.dl = x.deadline || r.dl; }
    for (const j of soon) { const r = row(j.plant, codeNm(j.code)); r.d[j.deadline] = (r.d[j.deadline] || 0) + j.short; r.t += j.short; }
    const rows = [...R.values()].sort((a, b) => (a.pl === b.pl ? 0 : a.pl === 'G' ? -1 : 1) || (b.late + b.t) - (a.late + a.t));
    const mx = Math.max(1, ...rows.flatMap((r) => Object.values(r.d)));
    const gc = `grid-template-columns:196px 150px repeat(15, minmax(0, 1fr));grid-template-rows:auto auto repeat(${rows.length}, minmax(0, 1fr))`;
    const wkH = (L, a, b, lab) => `<div class="wk${a ? ' sep' : ''}" style="grid-column:span ${b - a}">${lab}<small>${n0(sm(L))}톤 · ${L.length}건</small></div>`;
    let g = `<div></div><div class="h lt" style="border:0;background:none"></div>${wkH(w1, 0, 7, '이번 주')}${wkH(w2, 7, 15, '다음 주')}`;
    g += `<div class="h">소재</div><div class="h lt">발주 지연</div>${days.map((d, i) => `<div class="dh${i === 0 ? ' td' : ''}${i === 7 ? ' sep' : ''}">${md(d)}<small>${i === 0 ? '오늘' : wd(d)}</small></div>`).join('')}`;
    for (const r of rows) {
      g += `<div class="nm">${esc(r.nm)}<small>${PN[r.pl]}</small></div><div class="lt">${r.late >= 0.5 ? `<b>${n0(r.late)}</b><small>마감 ${md(r.dl)}</small>` : '<span class="mut">–</span>'}</div>`;
      g += days.map((d, i) => { const v = r.d[d]; return `<div class="v ${PK[r.pl]}${i === 0 ? ' td' : ''}${i === 7 ? ' sep' : ''}">${v >= 0.5 ? `<b>${v >= 9.5 ? n0(v) : (+v).toFixed(1)}</b><i style="width:${Math.max(8, v / mx * 100).toFixed(1)}%"></i>` : ''}</div>`; }).join('');
    }
    const lg = `<div class="lgd2"><span><i style="background:var(--bad-t);box-shadow:inset 0 0 0 1px var(--bad)"></i>마감 지남</span><span><i style="background:var(--dg)"></i>도금 발주량</span><span><i style="background:var(--cc)"></i>컬러 발주량</span><span><i style="background:var(--warn-t)"></i>오늘</span></div>`;
    const cal = `<section class="card"><div class="hrow"><h2>2주 발주 마감<small>소재별 발주량(톤) · 마감 = 입고 필요일 − 업체 리드타임 이전 정해진 발주일</small></h2>${lg}</div><div class="cgw"><div class="cg" style="${gc}">${g}</div></div></section>`;
    // 판단 목록: 필요 주차별 지금 조치 · 발주 완료분 확인 · 발주 예정
    const pr = PER.map(([nm, f]) => { const L = J.filter((j) => j.short >= 1 && f(wkOf(j))); const s = [0, 1, 2].map((k) => L.filter((j) => GI(j) === k).reduce((a, j) => a + j.short, 0)); return { nm, s, n: L.length, t: s[0] + s[1] + s[2] }; }).filter((x) => x.t >= 0.5);
    const allT = J.reduce((a, j) => a + (j.short >= 1 ? j.short : 0), 0), pmx = Math.max(1, ...pr.map((x) => x.t));
    const e = new Date(td + 'T00:00:00Z'); e.setUTCMonth(e.getUTCMonth() + 2, 0); const end = e.toISOString().slice(0, 10), nearT = P_.filter((j) => j.deadline >= td && j.deadline <= end).reduce((a, j) => a + j.short, 0);
    const pd = `<section class="card"><div class="hrow"><h2>판단 목록<small>필요 주차별 발주 필요 · 3월까지 ${n0(allT)}톤 · ${+end.slice(5, 7)}월 말까지 마감 ${n0(nearT)}톤</small></h2><div class="lgd2"><span><i class="a"></i>지금 조치</span><span><i class="b"></i>발주 완료분 확인</span><span><i class="c"></i>발주 예정</span></div></div>
<div class="pd">${pr.map((x) => `<span class="n">${x.nm}</span><div class="sk" style="width:${Math.max(4, x.t / pmx * 100).toFixed(1)}%">${x.s.map((v, k) => (v >= 0.5 ? `<i class="${'abc'[k]}" style="width:${(v / x.t * 100).toFixed(2)}%">${v / pmx > 0.3 ? n0(v) : ''}</i>` : '')).join('')}</div><span class="x"><b>${n0(x.t)}</b><small>지금 조치 ${n0(x.s[0])}${x.s[1] >= 0.5 ? ` · 확인 ${n0(x.s[1])}` : ''} · 발주 예정 ${n0(x.s[2])}</small></span>`).join('') || '<span class="n">–</span><span>발주 필요 없음</span><span></span>'}</div></section>`;
    // 구매 요청: 4주 안 지금 조치 · 발주 완료분 확인
    const RQ = J.filter((j) => j.short >= 1 && wkOf(j) < 4 && GI(j) < 2).sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0));
    const rmx = Math.max(1, ...RQ.map((j) => j.t));
    const rq = `<section class="card"><div class="hrow"><h2>구매 요청<small>4주 안 · 지금 조치 · 발주 완료분 확인 ${RQ.length}건</small></h2><a class="go" href="procure.html">결정 입력 ›</a></div>
<div class="rq"><span class="h">첫 사용</span><span class="h">필요 = 재고 · 입고 + 발주 필요</span><span class="h">발주 필요</span><span class="h">결정</span>
${RQ.slice(0, 4).map((j) => `<span class="d">${md(j.first)}</span><div class="m"><span>${esc(codeNm(j.code))} ${PN[j.plant]} · 필요 ${n0(j.t)}</span><div class="sk" style="width:${(j.t / rmx * 100).toFixed(1)}%">${j.cover >= 0.5 ? `<i class="cv" style="width:${(j.cover / j.t * 100).toFixed(2)}%"></i>` : ''}<i class="a" style="width:${(j.short / j.t * 100).toFixed(2)}%"></i></div></div><span class="x">${n0(j.short)}</span><span><span class="st">${esc((j.dec && j.dec.status) || '판단대기')}</span></span>`).join('') || '<span></span><span class="m"><span>4주 안 조치할 발주 없음</span></span><span></span><span></span>'}</div>
${RQ.length > 4 ? `<div class="mut" style="text-align:center;margin-top:4px">외 ${RQ.length - 4}건 · ${n0(RQ.slice(4).reduce((a, j) => a + j.short, 0))}톤</div>` : ''}</section>`;
    return kp + cal + `<div class="p2">${pd}${rq}</div>`;
  }

  /* ── 입고 예정(m26) ── */
  function viewArr(X) {
    const { P, S, C, codeNm } = X, td = S.today, KI = P.knownInfo || {};
    const AA = C.autoArr().filter((a) => UI.inScope(a.plant));
    const wk0 = C.monday(td), BK = [['late', '예정일 지남', (a) => /지남/.test(a.note || '')], ['w0', '이번 주', (a) => a.date < addD(wk0, 7)], ['w1', '다음 주', (a) => a.date < addD(wk0, 14)], ['w2', '3~4주', (a) => a.date < addD(wk0, 28)], ['w4', '5주 이후', () => true]];
    const bOf = (a) => BK.find(([, , f]) => f(a))[0];
    const G = {}, get = (pl, code) => (G[`${pl}:${code}`] = G[`${pl}:${code}`] || { pl, code, n: 0, t: 0, b: {}, st: 0, sn: 0 });
    for (const a of AA) { const g = get(a.plant, a.code); g.n++; g.t += a.t; const b = bOf(a); g.b[b] = (g.b[b] || 0) + a.t; }
    const SL = (KI.stale || []).filter((a) => UI.inScope(a.plant));
    for (const a of SL) { const g = get(a.plant, a.code); g.st += a.t || 0; g.sn++; }
    const sumB = (k) => Object.values(G).reduce((a, g) => a + (g.b[k] || 0), 0), nLate = AA.filter((a) => bOf(a) === 'late').length;
    const stT = SL.reduce((a, x) => a + (x.t || 0), 0), allT = AA.reduce((a, x) => a + x.t, 0);
    const XL = P.fhExcel && P.fhExcel.byKind && P.fhExcel.byKind.length ? P.fhExcel : null, F = XL || P.fhDue || {};
    const V = (r) => (!XL && r.rcvMean != null ? { m: r.rcvMean, p95: r.rcvP95, tf: r.rcvInTf } : { m: r.arrMean, p95: r.arrP95, tf: r.inTf });
    const PK0 = (F.byKind || []).filter((r) => r.arrDays != null), al = PK0.find((r) => /AL용/.test(r.kind)) || PK0[0];
    const kp = `<div class="kp">${kc('예정일 지남', n0(sumB('late')), '톤', `${nLate}건 · ${KI.staleDays || 30}일 안`, sumB('late') >= 0.5)}
${kc('장기 미입고', n0(stT), '톤', `${SL.length}건 · ${KI.staleDays || 30}일 이상 지남 · 계산 제외`)}
${kc('입고 예정 발주 완료 잔량', n0(allT), '톤', `${AA.length}건 · 지남 포함`)}
${al ? kc(`${esc(al.kind)} 발주 → 입고`, V(al).m, '일', `TF ${al.tfDays}일 안 ${V(al).tf}% · 95% ${V(al).p95}일`) : kc('F/H 발주 → 입고', '–', '', '자료 없음')}</div>`;
    // 소재별 입고 예정(왼쪽 = 늦음, 오른쪽 = 앞으로)
    const has0 = sumB('w0') >= 0.5, RK = has0 ? ['w0', 'w1', 'w2', 'w4'] : ['w1', 'w2', 'w4'], CL = has0 ? { w0: 'w0', w1: 'w1', w2: 'w2', w4: 'w4' } : { w1: 'w0', w2: 'w1', w4: 'w2' };
    const L = Object.values(G), lmx = Math.max(1, ...L.map((g) => g.st + (g.b.late || 0))), rmx = Math.max(1, ...L.map((g) => RK.reduce((a, k) => a + (g.b[k] || 0), 0)));
    const zp = lmx / (lmx + rmx) * 100, sc = 100 / (lmx + rmx);
    const seg = (cls, v, tot, title) => (v >= 0.5 ? `<i class="${cls}" style="width:${(v / tot * 100).toFixed(3)}%" title="${title} ${n0(v)}톤">${v * sc > 10 ? n0(v) : ''}</i>` : '');
    const rowH = (g) => { const lt = g.st + (g.b.late || 0), rt = RK.reduce((a, k) => a + (g.b[k] || 0), 0);
      return `<div class="dv r"><span class="n">${esc(codeNm(g.code))}</span><span class="l${lt >= 0.5 ? ' red' : ''}">${lt >= 0.5 ? n0(lt) : '–'}</span><div class="db"><span class="z" style="left:${zp.toFixed(2)}%"></span>`
        + `<span class="s" style="right:${(100 - zp).toFixed(2)}%;width:${(lt * sc).toFixed(3)}%">${seg('st', g.st, lt, '장기 미입고')}${seg('ov', g.b.late || 0, lt, '예정일 지남')}</span>`
        + `<span class="s" style="left:${zp.toFixed(2)}%;width:${(rt * sc).toFixed(3)}%">${RK.map((k) => seg(CL[k], g.b[k] || 0, rt, BK.find((x) => x[0] === k)[1])).join('')}</span></div>`
        + `<span class="t"><b>${g.t >= 0.5 ? n0(g.t) : '–'}</b><small>${g.n}건</small></span></div>`; };
    let rows = '';
    for (const pl of ['G', 'C']) { const LL = L.filter((g) => g.pl === pl).sort((a, b) => b.t - a.t || b.st - a.st); if (!LL.length) continue; rows += `<div class="dv gp"><span>${PN[pl]} 소재</span><span></span><span></span><span></span></div>` + LL.map(rowH).join(''); }
    const lg = `<div class="lgd2"><span><i class="st"></i>장기 미입고</span><span><i class="ov"></i>예정일 지남</span>${RK.map((k) => `<span><i class="${CL[k]}"></i>${BK.find((x) => x[0] === k)[1]}</span>`).join('')}</div>`;
    const main = `<section class="card"><div class="hrow"><h2>소재별 입고 예정<small>톤 · 세로선 = ${md(td)}</small></h2>${lg}</div><div class="dv hd"><span>소재</span><span class="red">늦음</span><span style="display:flex;justify-content:space-between;padding:0 10px"><span>← 늦음</span><span>앞으로 →</span></span><span>입고 예정</span></div>${rows}</section>`;
    // F/H 납기 비교
    const AX = 80, xp = (v) => (Math.max(0, Math.min(AX, v)) / AX * 100).toFixed(2);
    const fh = PK0.length ? `<section class="card"><h2>F/H 납기 비교<small>발주 → 입고 일수 · ${md(F.from)}~${md(F.to)} 발주 ${n0(F.nPo)}건</small></h2>
<div class="lgd2" style="margin-bottom:4px"><span><i style="background:var(--dg);border-radius:50%"></i>평균</span><span><i style="background:var(--dg-m)"></i>평균~95%</span><span><i style="width:3px;background:var(--mark)"></i>95%</span><span><i style="width:0;border-left:2px dashed var(--mark);border-radius:0"></i>TF ${PK0[0].tfDays}일</span></div>
<div class="fh">${PK0.map((r) => { const v = V(r); return `<span class="n">${esc(r.kind)}<small>${n0(r.n)}건 · 인도납기 ${r.dueMean}일</small></span><div class="fl"><div class="bg"></div><div class="rg" style="left:${xp(v.m)}%;width:${(xp(v.p95) - xp(v.m)).toFixed(2)}%"></div><div class="tf" style="left:${xp(r.tfDays)}%"></div><div class="mn" style="left:${xp(v.m)}%"></div><div class="p9" style="left:${xp(v.p95)}%"></div><span class="tx a" style="left:${xp(v.m)}%;transform:translateX(-110%)">${v.m}일</span><span class="tx b" style="left:${xp(v.p95)}%">${v.p95}일</span></div><span class="x"><b>${v.tf}%</b><small>${r.tfDays}일 안</small></span>`; }).join('')}
<span></span><div class="fax">${[0, 20, 35, 60, 80].map((d) => `<span style="left:${xp(d)}%">${d}일</span>`).join('')}</div><span></span></div></section>` : '';
    const tr = `<section class="card"><div class="hrow"><h2>분기별 입고 평균<small>일 · 점선 = TF ${al ? al.tfDays : 35}일</small></h2><div class="lgd2" id="pc-trl"></div></div><div class="ch" id="pc-tr"></div></section>`;
    return kp + `<div class="ar2">${main}<div class="side">${fh}${tr}</div></div>`;
  }
  // 분기별 입고 평균(선 그림): 그린 뒤 칸 크기에 맞춰 SVG(글자 14px 그대로)
  function drawTrend(X) {
    const el = document.getElementById('pc-tr'); if (!el) return;
    const XL = X.P.fhExcel, T = (XL && XL.trend) || [];
    if (!T.length) { el.innerHTML = '<div class="err">분기별 자료 없음</div>'; return; }
    const COL = ['#2f6fb7', '#e08a2e', '#c2478f'];
    const lg = document.getElementById('pc-trl'); if (lg) lg.innerHTML = T.map((t, k) => `<span><i style="background:${COL[k % 3]}"></i>${esc(String(t.kind).replace(/^F\/H\((.+)\)$/, '$1'))}</span>`).join('');
    el.innerHTML = '';
    const W = el.clientWidth, H = Math.max(150, el.clientHeight), ml = 34, mr = 48, mt = 14, mb = 26;
    const qs = T[0].q.map((q) => String(q.q).replace(/(\d+)년 (\d)분기/, '$1.$2Q'));
    const vs = T.flatMap((t) => t.q.map((q) => q.mean)).filter((v) => v != null), tf = 35;
    const lo = Math.floor(Math.min(...vs, tf) / 5) * 5 - 5, hi = Math.ceil(Math.max(...vs, tf) / 5) * 5;
    const x = (i) => ml + (W - ml - mr) * (qs.length > 1 ? i / (qs.length - 1) : 0.5), y = (v) => mt + (H - mt - mb) * (1 - (v - lo) / (hi - lo));
    let s = '';
    for (let v = lo; v <= hi; v += 5) s += `<line class="gl" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v) + 5}" text-anchor="end">${v}</text>`;
    s += `<line class="tf" x1="${ml}" x2="${W - mr}" y1="${y(tf)}" y2="${y(tf)}"/>`;
    qs.forEach((q, i) => { s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${q}</text>`; });   // 마지막 값은 선 끝 오른쪽에
    const ends = [];
    T.forEach((t, k) => { const pts = t.q.map((q, i) => (q.mean == null ? null : [x(i), y(q.mean), q.mean])).filter(Boolean);
      s += `<polyline fill="none" stroke="${COL[k % 3]}" stroke-width="2.5" points="${pts.map((p) => p[0] + ',' + p[1]).join(' ')}"/>` + pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${COL[k % 3]}"><title>${esc(t.kind)} ${p[2]}일</title></circle>`).join('');
      ends.push({ k, x: pts[pts.length - 1][0], y: pts[pts.length - 1][1], v: pts[pts.length - 1][2] }); });
    ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 17) ends[i].y = ends[i - 1].y + 17;
    ends.forEach((e) => { s += `<text x="${e.x + 8}" y="${e.y + 5}" style="fill:${COL[e.k % 3]};font-weight:800">${e.v}</text>`; });
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="분기별 F/H 입고 평균 일수">${s}</svg>`;
  }

  let X = null;
  function render() {
    const m = document.getElementById('ct-main'); if (!m || !LD) return;
    if (!X) X = calc(LD);
    if (!X) { m.innerHTML = '<div class="err">발주 자료가 아직 없습니다 — 다음 자동 갱신 뒤 채워집니다.</div>'; return; }
    V3.top(`<h1>소재 · 재고</h1>${V3.tabs(['소재', '컬러건재 재고', '제품 재고 · 출하'], 0, 'mt')}${V3.seg(['부족 · 일정', '발주', '입고 계획'], 1, 'sv')}${V3.seg(['발주 판단', '입고 예정'], PV, 'pv')}<span class="note">기준일 <b>${md(X.S.today)}</b></span>`);
    document.title = PV ? '소재 입고 예정' : '소재 발주 판단';
    m.innerHTML = PV ? viewArr(X) : viewJudge(X);
    if (PV) requestAnimationFrame(() => drawTrend(X));
  }
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (PV && X) drawTrend(X); }, 150); });
  CT.boot(['procure.enc.json', 'mat_order.enc.json', 'fh_leadtime.enc.json'], (D) => { LD = D; X = null; render(); });
})();
