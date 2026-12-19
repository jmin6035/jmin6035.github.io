/* 05 실적 3판(12/14 사용자 '편성 화면만 빼고 저렇게 구현해' — 시안 m7 컬러 생산 · m30 도금 생산 · m31 가동 · 휴지)
   주소: v3/act.html#c(컬러 생산, 첫 화면) · #g(도금 생산) · #run(가동 · 휴지 6라인) · #run-g · #run-c
   숫자는 옛 화면과 같은 자료 · 같은 식(새 정의 없음):
   · 생산 = 옛 actual.js(plating_actual.html · color_actual.html) 그대로
       자료 plating_actual.enc.json · color_actual.enc.json(cglplan/pages.py) + suju.enc.json daily([날짜, 월차, 지금 계획(지난 날 = 실적), 실적])
       월 계획 = 지금 계획의 그 달 합(Σ round(r[2])) · 월차 누계 = 기준일까지 Σ r[1] · 실적 = 라인 MES 실적(같은 날까지면 suju 일별 실적 합으로 맞춤 = 옛 syncSJ)
       진도 = 실적 ÷ 월 계획 · 월차 대비 = 실적 ÷ 월차 누계(색 = UI.rate: 98% 이상 · 90% 이상 · 미만)
       계 실적 = 라인 실적(반올림)의 합 · 계 속도 = 전체 톤 ÷ 전체 시간 · 하루 생산 = 주간 t/일(앞 N주 평균 → 지난주, ±3% 넘으면 색 = 옛 dl)
       일별 막대 = suju 일별 실적(라인 합) · 계단선 = 월차 · 연한 막대 = 남은 계획(기준일 뒤 지금 계획) · 빨강 = 그날 월차의 90% 미만(UI.rate)
       주간 추이 = O.weekly 최근 10주, 점선 = 앞 N주 평균(옛 weekly 와 같은 식) · 휴지 구성 = O.stops(하루 평균 정지 시간, 앞 N주 → 지난주)
       두 번째 장 = 옛 화면의 제품 · 강종별(품명별) 생산 · 강종 전환(M/C) 실적 · 월별 생산(라인 · 판매그룹) 그대로
   · 가동 · 휴지 = 옛 ct_prod.js #run 그대로(라인 상태 · 휴지 유형별 손실 · 줄을 누르면 유형 · 휴지 기록 · 관련 주문)
       하루 비가동(도금) = 1,440 − 가동분을 휴지 기록 · 더미로 나누고 나머지 '사유 기록 없음' · 컬러 = MES 휴지, 생산 0 · 종일 정지 = 계획 휴지(손실 톤 0)
       추정 손실 = 비가동 시간 × 라인 앞 기간 평균 속도 · 가동률 = 1 − 7일 비가동 ÷ 168시간
   그림 상한: 하루 24시간(휴지 구성) · 7일 168시간(라인 상태)을 넘는 값은 막대를 끝에서 자르고 숫자는 그대로 적는다 */
(function () {
  'use strict';
  const { n0, pc, W, esc, bar } = V3;
  const { md, addD } = CT;
  const n1 = (v) => (v == null || isNaN(v) ? '–' : (Math.round(v * 10) / 10).toFixed(1));
  const sgn = (v) => (v < 0 ? '−' : '');
  const PN = { G: '도금', C: '컬러' }, PK = { G: 'dg', C: 'cc' }, LS = { G: ['1CGL', '2CGL'], C: ['1CCL', '2CCL', '3CCL', '4CCL'] };
  const RC = { ok: 'up', warn: 'wn', bad: 'dn' };
  const FULL = '종일 정지(계획 휴지)';
  const CCAT = { color: '색상교체·청소', test: '테스트·도막조정', roll: '폭·롤·두께 전환', gap: '정지(사유 기록 없음)', etc: '기타' };

  V3.frame({ page: 'act', title: '생산 실적' });
  let LD = null, PL = 'C', VW = 'prod', RF = null, DSEL = 'all', WM = 0, OPEN = new Set(), ORD = null;
  { const h = location.hash; if (/^#run/.test(h)) { VW = 'run'; RF = /-g/.test(h) ? 'G' : /-c/.test(h) ? 'C' : null; } else if (/^#g/.test(h)) PL = 'G'; }
  const setHash = () => { try { history.replaceState(null, '', VW === 'run' ? `#run${RF ? '-' + RF.toLowerCase() : ''}` : `#${PL.toLowerCase()}`); } catch (e) { /* 무시 */ } };
  V3.on('pl', (i) => { const p = i ? 'C' : 'G'; if (VW === 'run') RF = RF === p ? null : p; else { PL = p; DSEL = 'all'; } setHash(); render(); });
  V3.on('vw', (i) => { const v = i ? 'run' : 'prod'; if (v === VW) return; if (v === 'prod' && RF) PL = RF; if (v === 'run') RF = null; VW = v; DSEL = 'all'; setHash(); render(); });
  V3.on('ds', (i) => { DSEL = i ? LS[PL][i - 1] : 'all'; render(); });
  V3.on('wm', (i) => { WM = i; render(); });
  const dl = (v) => { if (v == null || isNaN(v)) return ''; const up = v >= 0, c = Math.abs(v) < 3 ? '' : up ? 'up' : 'dn'; return `<b class="${c}">${up ? '▲' : '▼'}${Math.abs(v).toFixed(1)}%</b>`; };   // 옛 actual.js dl: ±3% 미만은 색 없음
  const chg = (a, b) => (b ? (a / b - 1) * 100 : null);

  /* ════════ 생산(옛 actual.js) ════════ */
  function model(p) {
    const O = LD[p === 'G' ? 'plating_actual' : 'color_actual']; if (!O || !O.lines) return null;
    const L = LS[p], S = LD.suju;
    const a0 = String((O.month && O.month.asOf) || O.asOf).slice(0, 10), MON = +new Date(Date.parse(a0) - 864e5).toISOString().slice(5, 7);   // 진도 달 = 속보 기준일 전날의 달
    const SJ = S && S.daily && S.month && +S.month.slice(5) === MON ? S : null;
    const monPlan = (l) => (SJ && SJ.daily[l] ? SJ.daily[l].reduce((a, r) => a + Math.round(r[2] || 0), 0) : null);
    const m0To = (l) => (SJ && SJ.daily[l] ? SJ.daily[l].filter((r) => r[0] <= SJ.asOf).reduce((a, r) => a + (r[1] || 0), 0) : null);
    // 옛 syncSJ: 같은 날짜까지면 라인 실적 = suju 일별 실적 합(02 현황과 같은 값)
    const rows = ((O.month && O.month.rows) || []).map((x) => ({ ...x }));
    const last = (O.daily || []).reduce((a, d) => (d.d > a ? d.d : a), '');
    if (SJ && last && SJ.asOf === last) for (const m of rows) { const r = (SJ.daily[m.line] || []).filter((x) => x[0] <= SJ.asOf && x[3] != null); if (r.length) m.actual = r.reduce((a, x) => a + (+x[3] || 0), 0); }
    const M = Object.fromEntries(rows.map((x) => [x.line, x]));
    const t = rows.find((x) => /계$/.test(x.line)), mes = rows.some((x) => x.src === 'MES');
    const tA = t ? (mes ? L.reduce((a, l) => a + Math.round((M[l] || {}).actual || 0), 0) : t.actual) : null;
    const lines = O.lines.map((x) => ({ ...x, act: (M[x.line] || {}).actual, mp: monPlan(x.line), m0: m0To(x.line), off: !x.w1.days }));
    const TPH = (w) => { const L2 = O.lines.filter((x) => x[w].tpd > 0 && x[w].tph); const h = L2.reduce((a, x) => a + x[w].tpd / x[w].tph, 0); return h ? L2.reduce((a, x) => a + x[w].tpd, 0) / h : null; };
    const S0 = O.lines.reduce((a, x) => a + (x.w0.tpd || 0), 0), S1 = O.lines.reduce((a, x) => a + (x.w1.tpd || 0), 0);
    const tot = { line: `${PN[p]} 계`, act: tA, mp: L.reduce((a, l) => a + (monPlan(l) || 0), 0) || null, m0: L.reduce((a, l) => a + (m0To(l) || 0), 0) || null, w0: { tph: TPH('w0'), tpd: S0 }, w1: { tph: TPH('w1'), tpd: S1 } };
    return { p, O, L, SJ, MON, lines, tot, NW: O.nW0 || 12 };
  }

  // 큰 숫자 칸: 실적 · 진도 · 막대(점선 = 월차 누계 자리) · 월 계획 · 월차 누계 · 월차 대비 · 속도
  function kLine(p, x, next, ext) {
    const noPlan = !x.mp || (!x.m0 && x.mp - (x.act || 0) < 1);   // 월차 0 · 남은 계획 0 = 이달 계획 없음(계획 휴지 라인)
    const spd = `<span class="nw">속도 ${n1(x.w0.tph)} → ${x.off ? '<b>휴지</b>' : `<b>${n1(x.w1.tph)}</b>톤/시간`}</span>`;
    if (noPlan) return `<div class="k"><div class="t">${esc(x.line)}</div><div class="v">${n0(x.act)}<small>톤</small></div>${bar({ p: PK[p], cls: 'na' })}<div class="s">${next ? `${md(next[0])} ${esc(next[1])}` : '이달 계획 없음'}</div><div class="s">${spd}</div></div>`;
    const q = pc(x.act, x.mp), v = x.m0 ? Math.round(x.act / x.m0 * 100) : null, dv = x.m0 ? Math.round(x.act || 0) - Math.round(x.m0) : null;
    // 12/15 '한눈에': 막대 끝 = 월 계획, 점선 = 월차 누계 — 이름 · 값 · 차이를 막대 바로 밑에(범례 없이 읽히게)
    // 12/19 가동 관제 양식(사용자 '목표도 같이'): 큰 숫자 옆 = 월차 대비 차이, 그 밑 = 목표(월차 누계) · 막대 끝 = 월 계획, 눈금 = 월차 누계
    return `<div class="k"><div class="t">${esc(x.line)}</div><div class="v2"><span class="v">${n0(x.act)}<small>톤</small></span>${v != null ? `<b class="dv ${RC[UI.rate(v)] || ''}">${dv < 0 ? '−' : '+'}${n0(Math.abs(dv))}</b>` : ''}</div>
<div class="s">${x.m0 != null ? `<span class="nw">월차 누계 <b>${n0(x.m0)}</b>톤${v != null ? ` · ${v}%` : ''}</span>` : '월차 계획 없음'}</div>${bar({ p: PK[p], fill: x.act / x.mp * 100, tk: x.m0 != null ? x.m0 / x.mp * 100 : null })}
<div class="s"><span class="nw">월 계획 ${n0(x.mp)}톤 · ${q}%</span></div><div class="s">${spd}</div>${ext || ''}</div>`;
  }
  function kDay(m) {
    const { tot, lines, NW } = m, a = tot.w1.tpd, b = tot.w0.tpd, S = Math.max(a, b) * 1.15 || 1;
    const cg = chg(a, b);
    return `<div class="k"><div class="t">하루 생산 · 지난주</div><div class="v2"><span class="v">${n0(a)}<small>톤/일</small></span>${cg == null ? '' : `<b class="dv ${Math.abs(cg) < 3 ? '' : cg >= 0 ? 'up' : 'dn'}">${cg >= 0 ? '+' : '−'}${Math.abs(cg).toFixed(1)}%</b>`}</div>
<div class="s"><span class="nw">앞 ${NW}주 평균 <b>${n0(b)}</b>톤/일</span></div>${bar({ p: PK[m.p], fill: a / S * 100, tk: b / S * 100 })}
<div class="s">${lines.map((x) => `<span class="nw">${x.line} ${x.off ? '휴지' : `${n0(x.w1.tpd)} ${dl(chg(x.w1.tpd, x.w0.tpd))}`}</span>`).join(' · ')}</div></div>`;
  }

  // 일별: 막대 = 실적 · 계단선 = 월차 · 연한 막대 = 남은 계획(지금 계획)
  function dailyRows(m) {
    const L = DSEL === 'all' ? m.L : [DSEL], SJ = m.SJ;
    if (!SJ) return { R: (m.O.daily || []).map((d) => ({ d: d.d, a: L.reduce((s, l) => s + (d[l] || 0), 0), p: 0, q: 0, by: L.map((l) => [l, d[l]]) })), asOf: m.O.asOf };
    const R = SJ.daily[m.L[0]].map((r0, i) => {
      let p = 0, q = 0, a = 0, has = false; const by = [];
      for (const l of L) { const r = SJ.daily[l][i]; p += r[1] || 0; if (r[0] > SJ.asOf) q += Math.round(r[2] || 0); if (r[0] <= SJ.asOf && r[3] != null) { a += +r[3]; has = true; by.push([l, r[3]]); } }
      return { d: r0[0], p, q, a: has ? a : null, by };
    });
    return { R, asOf: SJ.asOf };
  }
  // 12/15 사용자 '아예 틀을 바꿔라' → '달력 칸': 한 달을 달력(월~일)으로, 칸마다 그날 실적 톤 · 월차 대비 %, 칸 색 = 초록(100% 이상) · 노랑(90~100%) · 빨강(90% 미만), 남은 날 = 계획 톤 연하게
  function drawDaily(el, m) {
    const { R, asOf } = dailyRows(m), k = PK[m.p];
    if (!R.length) { el.innerHTML = ''; return; }
    const dow = (d) => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7;   // 월 = 0
    const A = R.filter((x) => x.a != null), sa = A.reduce((a, x) => a + x.a, 0), sp = A.reduce((a, x) => a + x.p, 0), rem = R.filter((x) => x.a == null), rq = rem.reduce((a, x) => a + x.q, 0);
    const cnt = { g: 0, y: 0, r: 0 };
    const cell = (x) => {
      const dd = +x.d.slice(8, 10), tip = `${md(x.d)} ${x.a != null ? `실적 ${n0(x.a)}톤${x.by.length > 1 ? ` (${x.by.map(([l, v]) => `${l} ${n0(v)}`).join(' · ')})` : ''}` : `남은 계획 ${n0(x.q)}톤`} · 그날 월차 ${n0(x.p)}톤`;
      if (x.a != null) {
        const r = x.p > 0 ? x.a / x.p * 100 : null, c = r == null ? 'n' : r >= 100 ? 'g' : r >= 90 ? 'y' : 'r';
        if (c !== 'n') cnt[c]++;
        return `<div class="dc dc-${c}" title="${esc(tip)}"><i>${dd}</i><b>${x.a ? n0(x.a) : '휴지'}</b><span>${r == null ? '월차 없음' : `월차의 ${Math.round(r)}%`}</span></div>`;
      }
      return `<div class="dc dc-f" title="${esc(tip)}"><i>${dd}${x.d === addD(asOf, 1) ? ' 오늘' : ''}</i><b>${x.q ? n0(x.q) : '–'}</b><span>계획</span></div>`;
    };
    let h = '<div class="dcal">' + ['월', '화', '수', '목', '금', '토', '일'].map((w, i) => `<div class="dh${i > 4 ? ' we' : ''}">${w}</div>`).join('');
    for (let i = 0; i < dow(R[0].d); i++) h += '<div class="dc dc-x"></div>';
    h += R.map(cell).join('') + '</div>';
    const side = `<div class="dsum">`
      + (A.length ? `<div><small>${md(A[0].d)}~${+A[A.length - 1].d.slice(8, 10)} 실적</small><b class="t-${k}">${n0(sa)}톤</b><em style="color:${sa >= sp ? 'var(--ok, #1a7f4b)' : 'var(--bad)'}">월차보다 ${sa - sp >= 0 ? '+' : '−'}${n0(Math.abs(sa - sp))}톤</em><small>하루 평균 ${n0(sa / A.length)}톤</small></div>` : '')
      + burn(R, k)
      + `<div class="dlg"><span><i class="dc-g"></i>월차의 100% 이상 ${cnt.g}일</span><span><i class="dc-y"></i>90~100% ${cnt.y}일</span><span><i class="dc-r"></i>90% 미만 ${cnt.r}일</span></div>`
      + (rem.length && rq > 0 ? `<div><small>${md(rem[0].d)}~${+rem[rem.length - 1].d.slice(8, 10)} 남은 계획</small><b>${n0(rq)}톤</b><small>하루 평균 ${n0(rq / rem.length)}톤</small></div>` : '')
      + '</div>';
    el.innerHTML = `<div class="dwrap">${h}${side}</div>`;
  }

  // 12/19 '전체를 수정해라': 누적 그림 — 실선 = 누적 실적, 회색 점선 = 누적 월차, 옅은 점선 = 실적 + 남은 계획(월말 예상), 가로선 = 월차 합
  function burn(R, k) {
    const Wd = 230, H = 150, n = R.length; if (n < 2) return '';
    let ca = 0, cp = 0, cq = 0; const A = [], P = [], Q = [];
    R.forEach((x, i) => { cp += x.p || 0; P.push([i, cp]); if (x.a != null) { ca += x.a; A.push([i, ca]); } else { cq = (cq || ca) + (x.q || 0); Q.push([i, cq]); } });
    const MP = cp, end = Q.length ? Q[Q.length - 1][1] : ca, mx = Math.max(MP, end, ca) * 1.06 || 1;
    const X = (i) => 4 + i / (n - 1) * (Wd - 8), Y = (v) => H - 18 - (H - 30) * v / mx, pt = (L) => L.map(([i, v]) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    const lastA = A[A.length - 1], late = lastA && P[lastA[0]] && lastA[1] < P[lastA[0]][1] * 0.98;
    let g = `<line x1="4" x2="${Wd - 4}" y1="${Y(MP).toFixed(1)}" y2="${Y(MP).toFixed(1)}" stroke="var(--ink3)" stroke-dasharray="2 3"/><text class="ax" x="${Wd - 4}" y="${(Y(MP) - 5).toFixed(1)}" text-anchor="end">월차 ${n0(MP)}</text>`;
    g += `<polyline points="${pt(P)}" fill="none" stroke="var(--ink3)" stroke-width="1.6" stroke-dasharray="5 4"/>`;
    if (Q.length && lastA) g += `<polyline points="${pt([lastA, ...Q])}" fill="none" stroke="var(--${k})" stroke-opacity=".45" stroke-width="2" stroke-dasharray="4 3"/>`;
    if (A.length) g += `<polyline points="${pt(A)}" fill="none" stroke="${late ? 'var(--bad)' : `var(--${k})`}" stroke-width="2.6"/><circle cx="${X(lastA[0]).toFixed(1)}" cy="${Y(lastA[1]).toFixed(1)}" r="4" fill="var(--sf)" stroke="${late ? 'var(--bad)' : `var(--${k})`}" stroke-width="2.4"/>`;
    g += `<line class="bl" x1="4" x2="${Wd - 4}" y1="${H - 18}" y2="${H - 18}"/><text class="ax" x="4" y="${H - 3}">${md(R[0].d)}</text><text class="ax" x="${Wd - 4}" y="${H - 3}" text-anchor="end">${md(R[n - 1].d)}</text>`;
    return `<div><small>누적 · 실선 실적 · 회색 점선 월차 · 옅은 점선 월말 예상 ${n0(end)}</small><svg width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="누적 생산">${g}</svg></div>`;
  }
  // 라인별 주간 추이: 최근 10주 · 같은 눈금 · 점선 = 앞 N주 평균(옛 weekly 의 avg 식)
  function drawWeekly(el, m) {
    const Wk = m.O.weekly || [], last = Wk.length - 1, f = WM ? 'tph' : 'tpd', fmt = WM ? n1 : n0, show = Wk.slice(-10), k = PK[m.p];
    const avg = (l) => { const v = Wk.slice(Math.max(0, last - 12), last).map((w) => (w[l] || {})[f]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const AV = Object.fromEntries(m.L.map((l) => [l, avg(l)]));
    const all = Math.max(1, ...show.flatMap((w) => m.L.map((l) => (w[l] || {})[f] || 0)), ...Object.values(AV).map((x) => x || 0)) * 1.22;
    const cells = [...el.querySelectorAll('.wkc')];
    cells.forEach((c, j) => {
      const l = m.L[j], v = show.map((w) => (w[l] || {})[f]), Wd = Math.max(120, c.clientWidth), H = 150, bw = Wd / v.length, y = (q) => H - 24 - (H - 52) * q / all;
      let s = `<svg width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="${l} 주간 추이"><line class="bl" x1="0" x2="${Wd}" y1="${H - 24}" y2="${H - 24}"/>`;
      v.forEach((q, i) => { const lt = i === v.length - 1, lw = lt && AV[l] && q < AV[l] * 0.9; if (q > 0) s += `<rect class="${lw ? 'f-bad' : `f-${k}${lt ? '' : 'm'}`}" x="${i * bw + bw * 0.12}" y="${y(q)}" width="${bw * 0.76}" height="${H - 24 - y(q)}" rx="2.5"><title>${md(show[i].w)} 주 ${fmt(q)}${WM ? '톤/시간' : '톤/일'}</title></rect>`;
        if (lt) s += `<text class="lv" x="${Math.min(Wd - 4, i * bw + bw / 2 + 14)}" y="${y(q || 0) - 7}" text-anchor="end">${q ? fmt(q) : '휴지'}</text>`; });
      if (AV[l] != null) s += `<line class="mk" x1="0" x2="${Wd}" y1="${y(AV[l])}" y2="${y(AV[l])}" stroke-width="1.8" stroke-dasharray="5 4"/><text class="lv" x="3" y="${y(AV[l]) - 6}" style="font-weight:700">평균 ${fmt(AV[l])}</text>`;
      s += `<text class="ax" x="2" y="${H - 5}">${md(show[0].w)}</text><text class="ax" x="${Wd - 2}" y="${H - 5}" text-anchor="end">${md(show[show.length - 1].w)}</text>`;
      c.innerHTML = s + '</svg>';
    });
  }

  // 휴지 구성: 하루 평균 정지 시간(앞 N주 → 지난주), 눈금 끝 = 24시간 이하 값의 최대, 넘는 값은 잘라 그리고 숫자 그대로
  function stopsHtml(m) {
    const S = m.O.stops; if (!S) return '<div class="err">자료 없음</div>';
    const C = S.cats, tot = (w, l) => C.reduce((a, c) => a + ((S[w][l] || {})[c] || 0), 0);
    const all = m.L.flatMap((l) => [tot('w0', l), tot('w1', l)]), ok = all.filter((v) => v <= 24);
    const sc = UI.scale(Math.max(1, ...ok) * 1.05, 0, 4), MX = sc.hi;
    // 24시간 넘는 값의 원인(도금 = 일별 휴지 기록): 지난주 7일 중 가장 큰 기록 하나를 마우스 올림에
    const why = (l) => { const DS = m.O.dayStops; if (!DS) return ''; let best = null; for (let i = 0; i < 7; i++) { const d = addD(m.O.w1, i); for (const s of ((DS[d] || {})[l] || [])) if (!best || s[1] > best[1]) best = [d, s[1], s[2]]; }
      return best ? `하루 24시간 넘음: ${md(best[0])} 휴지 기록 '${best[2]}' ${n0(best[1])}분(${n1(best[1] / 60)}시간)이 이날에 들어옴` : ''; };
    const rows = m.L.map((l) => [[`앞 ${m.NW}주`, 'w0'], ['지난주', 'w1']].map(([t, w], j) => {
      const ln = m.lines.find((x) => x.line === l), off = w === 'w1' && ln && ln.off, T0 = tot(w, l);
      let x = 0, o = '';
      C.forEach((c, i) => { const v = (S[w][l] || {})[c] || 0; if (v > 0 && x < MX) { const ww = Math.min(v, MX - x); o += `<i class="c${i + 1}" style="left:${W(x / MX * 100)};width:calc(${W(ww / MX * 100)} - ${x ? 2 : 0}px);margin-left:${x ? 2 : 0}px" title="${esc(c)} ${n1(v)}시간"></i>`; x += ww; } });
      if (T0 > MX) o += '<span class="cut" style="left:calc(100% - 30px)"></span>';
      if (T0 > 24) o += '<em class="ov">하루 24시간 넘음</em>';   // 12/15: 색 · 자른 표시만으로 말하지 않게
      const tp = T0 > 24 ? why(l) : '';
      return `<div class="st"${j ? ' style="margin-bottom:6px"' : ''}><span class="n">${j ? '' : l}</span><span class="w">${t}</span><div class="sg"${tp ? ` title="${esc(tp)}"` : ''}>${off ? '' : o}</div><span class="x${!off && j && T0 > 4 && T0 > tot('w0', l) * 2 ? ' red' : ''}">${off ? '휴지' : n1(T0) + '시간'}</span></div>`;
    }).join('')).join('');
    const ax = `<div class="sx"><span></span><span></span><div>${sc.ticks.map((v, i) => `<span>${v}${i === sc.ticks.length - 1 ? '시간' : ''}</span>`).join('')}</div><span></span></div>`;
    return V3.lgd(C.map((c, i) => ['bar', c, `background:var(--k${i + 1})`])) + `<div style="margin-top:6px">${rows}</div>${ax}`;
  }

  // 계 = 라인 평균(옛 SHA: 지난주는 가동한 라인만)
  function stAvg(m) { const S = m.O.stops; if (!S) return ''; const SH = (w, l) => S.cats.reduce((a, c) => a + ((S[w][l] || {})[c] || 0), 0), A = (w) => { const L2 = m.lines.filter((x) => w === 'w0' || !x.off); return L2.length ? L2.reduce((a, x) => a + SH(w, x.line), 0) / L2.length : null; };
    return ` · ${PN[m.p]} 평균 ${n1(A('w0'))} → <b style="color:var(--ink)">${n1(A('w1'))}</b>시간`; }
  // 두 번째 장: 제품 · 강종별(품명별) · 강종 전환 실적 · 월별 생산(옛 화면 그대로)
  function second(m) {
    const { O, L, p } = m, k = PK[p];
    const prod = L.map((l) => { const P = (O.products || {})[l] || [], mx = Math.max(1, ...P.map((x) => x[1]));
      return `<div class="pc"><h3>${l}</h3>${P.length ? `<div class="scr"><table class="t"><thead><tr><th>${p === 'G' ? '제품 · 강종' : '품명'}</th><th>생산량</th><th>톤</th><th>속도</th><th>평균 두께</th></tr></thead><tbody>${P.map((x) => `<tr><td><b>${esc(x[0])}</b></td><td class="bw"><div class="hb"><i style="width:${W(x[1] / mx * 100)};background:var(--${k})"></i></div></td><td><b>${n0(x[1])}</b></td><td>${n1(x[2])}</td><td>${x[3] ? x[3].toFixed(2) : '–'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="err">최근 4주 생산 없음</div>'}</div>`; }).join('');
    const prodCard = `<section class="card"><h2>${p === 'G' ? '제품 · 강종별 생산' : '품명별 생산'} <small>최근 4주 · 톤 · 속도 = 톤/시간 · 평균 두께 mm</small></h2><div class="r3" style="grid-template-columns:repeat(${L.length},minmax(0,1fr))">${prod}</div></section>`;
    const mc = p === 'G' && O.mc && O.mc.length ? `<section class="card"><h2>강종 전환(M/C) 실적 <small>${md(O.from)} 이후 ${O.mc.length}회 · MES 휴지 시간</small></h2><div class="scr"><table class="t"><thead><tr><th>날짜</th><th>라인</th><th>전환</th><th>정지 시간</th><th>구분</th></tr></thead><tbody>${O.mc.slice().reverse().map((x) => `<tr><td>${md(x.d)}</td><td><b>${x.line}</b></td><td${x.from || x.to ? '' : ' style="white-space:normal"'}>${x.from || x.to ? `${esc(x.from || '?')} → ${esc(x.to || '?')}` : '<span class="mut">휴지 기록에 강종 없음</span>'}</td><td><b class="${x.h > 20 ? 'red' : ''}">${n1(x.h)}</b>시간</td><td>${x.sd ? '정기수리와 함께' : '단독'}</td></tr>`).join('')}</tbody></table></div></section>` : '';
    const mL = (mm) => `${+mm.m.slice(5)}월${O.from && O.from.slice(0, 7) === mm.m && +O.from.slice(8) > 1 ? ` <small class="mut">(${+O.from.slice(8)}일~)</small>` : ''}${mm.m === O.asOf.slice(0, 7) ? ` <small class="mut">(${md(O.asOf)}까지)</small>` : ''}`;
    const sj = m.SJ && m.SJ.month; const MO = (O.monthly || []).map((x) => { if (x.m === sj) { const y = { ...x }; m.lines.forEach((l) => { if (l.act != null) y[l.line] = Math.round(l.act); }); return y; } return x; });   // 옛 syncSJ: 이달 줄 = 라인 실적
    const nm = (s) => (/^\d+$/.test(s) ? `기타(${s})` : s.replace(/그룹$/, '').replace(/^자동차강판(판매)?$/, '자동차').replace(/^도금판매$/, '도금국내').replace(/^컬러건재판매$/, '컬러건재'));
    const DP = O.dept || { names: [], rows: [] };
    const mon = `<section class="card"><h2>월별 생산 <small>라인 · 판매그룹 · 톤</small></h2><div class="r3" style="grid-template-columns:${p === 'G' ? 'minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1fr)'}">
<div class="scr"><table class="t"><thead><tr><th>월</th>${L.map((l) => `<th>${l}</th>`).join('')}<th>합계</th></tr></thead><tbody>${((mxM) => MO.slice().reverse().map((x) => { const t = L.reduce((a, l) => a + (x[l] || 0), 0); return `<tr><td>${mL(x)}</td>${L.map((l) => `<td>${n0(x[l])}</td>`).join('')}<td class="tb2"><span class="hb2"><i style="width:${W(t / mxM * 100)};background:var(--${k})"></i></span><b>${n0(t)}</b></td></tr>`; }).join(''))(Math.max(1, ...MO.map((x) => L.reduce((a, l) => a + (x[l] || 0), 0))))}</tbody></table></div>
<div class="scr"><table class="t"><thead><tr><th>월</th>${DP.names.map((s) => `<th>${esc(nm(s))}</th>`).join('')}</tr></thead><tbody>${DP.rows.slice().reverse().map((x) => `<tr><td>${mL(x)}</td>${DP.names.map((s) => `<td>${n0(x[s])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></section>`;
    return prodCard + (mc ? `<div class="r3" style="grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)">${mc}${mon}</div>` : mon);
  }

  /* 12/19 사용자 '아예 새로 만들어봐라': 첫 화면 새 틀 — ① 큰 누적 그래프(이달 진도 · 월말 예상) + 라인 순위(월차 대비 늦은 라인부터) ② 라인 × 날짜 판(달력 대신 라인을 한 판에) */
  const allRows = (m) => { const Ld = DSEL; DSEL = 'all'; const r = dailyRows(m); DSEL = Ld; return r; };
  function hero(m) {
    const { R, asOf } = allRows(m), k = PK[m.p], T = m.tot; if (!m.SJ || R.length < 2) return '';
    const n = R.length, A = [], P = [], Q = []; let ca = 0, cp = 0, cq = null;
    R.forEach((x, i) => { cp += x.p || 0; P.push([i, cp]); if (x.a != null) { ca += x.a; A.push([i, ca]); } else { cq = (cq == null ? ca : cq) + (x.q || 0); Q.push([i, cq]); } });
    const MP = cp, rq = R.filter((x) => x.a == null).reduce((a, x) => a + (x.q || 0), 0), act = T.act != null ? T.act : ca, fc = act + rq;
    const lastA = A[A.length - 1], p0 = lastA ? P[lastA[0]][1] : 0, gap = lastA ? lastA[1] - p0 : 0, late = gap < -p0 * 0.02;
    const Wd = 760, H = 270, l0 = 56, r0 = 92, t0 = 16, b0 = 30, mx = Math.max(MP, fc, ca) * 1.05 || 1;
    const X = (i) => l0 + i / (n - 1) * (Wd - l0 - r0), Y = (v) => H - b0 - (H - b0 - t0) * v / mx, pt = (L) => L.map(([i, v]) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    const stp = Math.pow(10, Math.floor(Math.log10(mx / 4))), st = [1, 2, 2.5, 5, 10].map((s) => s * stp).find((s) => mx / s <= 5);
    let g = ''; for (let v = 0; v <= mx; v += st) g += `<line x1="${l0}" x2="${Wd - r0}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--grid)"/><text class="ax" x="${l0 - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${n0(v)}</text>`;
    const cl = late ? 'var(--bad)' : `var(--${k})`;
    if (A.length) g += `<polygon points="${X(0).toFixed(1)},${Y(0)} ${pt(A)} ${X(lastA[0]).toFixed(1)},${Y(0)}" fill="var(--${k}-t)" opacity=".75"/>`;
    g += `<polyline points="${pt(P)}" fill="none" stroke="var(--ink3)" stroke-width="2" stroke-dasharray="6 5"/>`;
    if (Q.length && lastA) g += `<polyline points="${pt([lastA, ...Q])}" fill="none" stroke="var(--${k})" stroke-opacity=".55" stroke-width="2.6" stroke-dasharray="3 4"/>`;
    if (A.length) g += `<polyline points="${pt(A)}" fill="none" stroke="${cl}" stroke-width="3.4" stroke-linejoin="round"/>`;
    if (lastA) { const x = X(lastA[0]); g += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${t0}" y2="${H - b0}" stroke="var(--ink2)" stroke-width="1"/><circle cx="${x.toFixed(1)}" cy="${Y(lastA[1]).toFixed(1)}" r="6" fill="var(--sf)" stroke="${cl}" stroke-width="3"/>`
      + `<text class="hv" x="${(x - 10).toFixed(1)}" y="${(Y(lastA[1]) - 14).toFixed(1)}" text-anchor="end" fill="${late ? 'var(--bad)' : 'var(--good)'}">${gap >= 0 ? '+' : '−'}${n0(Math.abs(gap))}톤</text>`
      + `<text class="ax" x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle">${md(R[lastA[0]].d)}</text>`; }
    const ye = (v) => Y(v).toFixed(1), xe = Wd - r0 + 8, y1 = +ye(MP), y2 = +ye(fc), sep = Math.abs(y1 - y2) < 18 ? (y1 < y2 ? [-9, 9] : [9, -9]) : [0, 0];
    g += `<text class="hl" x="${xe}" y="${(y1 + 4 + sep[0]).toFixed(1)}">월차 ${n0(MP)}</text>${Q.length ? `<text class="hl" x="${xe}" y="${(y2 + 4 + sep[1]).toFixed(1)}" fill="var(--${k})">예상 ${n0(fc)}</text>` : ''}`;
    g += `<line x1="${l0}" x2="${Wd - r0}" y1="${H - b0}" y2="${H - b0}" stroke="var(--line)" stroke-width="1.4"/><text class="ax" x="${l0}" y="${H - 10}">${md(R[0].d)}</text><text class="ax" x="${Wd - r0}" y="${H - 10}" text-anchor="end">${md(R[n - 1].d)}</text>`;
    const pv = T.m0 ? Math.round(act / T.m0 * 100) : null, dv = T.m0 ? Math.round(act) - Math.round(T.m0) : null, de = fc - MP;
    const fig = (t, v, u, sub, c) => `<div class="hf"><span class="t">${t}</span><b class="${c || ''}">${v}<small>${u}</small></b><span class="s">${sub}</span></div>`;
    const figs = fig(`${m.MON}월 실적 · ${md(asOf)}까지`, n0(act), '톤', T.m0 ? `월차 누계 ${n0(T.m0)}톤 대비 <b class="${dv < 0 ? 'bad' : 'good'}">${dv < 0 ? '−' : '+'}${n0(Math.abs(dv))} · ${pv}%</b>` : '월차 없음')
      + fig('월말 예상', n0(fc), '톤', `월차 ${n0(MP)}톤 대비 <b class="${de < 0 ? 'bad' : 'good'}">${de < 0 ? '−' : '+'}${n0(Math.abs(de))}</b>`)
      + fig(`남은 ${R.filter((x) => x.a == null).length}일 계획`, n0(rq), '톤', `하루 ${n0(rq / Math.max(1, R.filter((x) => x.a == null).length))}톤 · 지난주 하루 ${n0(T.w1.tpd)}톤`);
    const lg = `<div class="hlg"><span><i class="ln" style="background:${cl}"></i>누적 실적</span><span><i class="ln dsh"></i>누적 월차</span><span><i class="ln dot" style="border-color:var(--${k})"></i>남은 계획 더한 예상</span></div>`;
    return `<section class="card hero-c"><div class="hfs">${figs}</div>${lg}<svg class="hsv" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="이달 누적 생산">${g}</svg></section>`;
  }
  // 라인 순위: 월차 누계 대비 늦은 라인부터 — 가운데 0, 왼쪽 빨강 = 늦음, 오른쪽 = 앞섬
  function rank(m, C) {
    const P = LD.portal, nx = (l) => { const x = ((P && P.lines) || []).find((y) => y.line === l); return x && x.next; }, SJ = m.SJ;
    const fcL = (l) => { const D = (SJ && SJ.daily[l]) || []; return { mp: D.reduce((a, r) => a + (r[1] || 0), 0), rq: D.filter((r) => r[0] > SJ.asOf).reduce((a, r) => a + Math.round(r[2] || 0), 0) }; };
    const L = m.lines.map((x) => ({ x, d: x.m0 ? (x.act || 0) - x.m0 : null, r: x.m0 ? (x.act || 0) / x.m0 * 100 : null })).sort((a, b) => (a.r == null) - (b.r == null) || (a.r || 0) - (b.r || 0));
    const S = Math.max(1, ...L.map((o) => Math.abs(o.d || 0)));
    const row = ({ x, d, r }) => {
      const nP = !x.mp || (!x.m0 && x.mp - (x.act || 0) < 1), cg = chg(x.w1.tpd, x.w0.tpd), w = d == null ? 0 : Math.abs(d) / S * 50, bad = r != null && r < 95, nt = nx(x.line), F = fcL(x.line), fe = (x.act || 0) + F.rq - F.mp;
      return `<div class="rk${bad ? ' bad' : ''}"><div class="rn"><b>${esc(x.line)}</b></div>`
        + `<div class="rb">${d == null ? `<span class="na">${nP ? (nt ? `${md(nt[0])} ${esc(nt[1])}` : '이달 계획 없음') : '월차 없음'}</span>` : `<span class="ax0"></span><i class="${d < 0 ? 'neg' : 'pos'}" style="${d < 0 ? 'right:50%' : 'left:50%'};width:${w.toFixed(1)}%"></i>`}</div>`
        + `<div class="rkv">${d == null ? '–' : `<b class="${d < 0 ? 'bad' : 'good'}">${d < 0 ? '−' : '+'}${n0(Math.abs(d))}</b><span>${Math.round(r)}%</span>`}</div>`
        + `<div class="rd"><span>실적 <b>${n0(x.act)}</b>톤${x.m0 ? ` / 월차 누계 ${n0(x.m0)}` : ''}</span>${F.mp >= 0.5 ? `<span>월말 예상 <b>${n0((x.act || 0) + F.rq)}</b> · 월차 ${n0(F.mp)} 대비 <b class="${fe < 0 ? 'bad' : 'good'}">${fe < 0 ? '−' : '+'}${n0(Math.abs(fe))}</b></span>` : ''}<span>${x.off ? '지난주 휴지' : `지난주 하루 ${n0(x.w1.tpd)}톤 ${dl(cg)} · 속도 ${n1(x.w1.tph)}톤/시간`}</span></div></div>`;
    };
    // 확인할 것(규칙에 걸린 것만) — 같은 판 아래에 목록으로
    const ck = (C || []).length ? `<div class="rc"><h3>확인할 것 <b>${C.length}</b></h3>${C.map(([lv, t, d1, d2, href, go]) => `<a class="ri l${lv}" href="javascript:void 0" data-go="${href.slice(1)}"><span class="t">${esc(t)}</span><span class="d">${d1}</span><b>${d2}</b><span class="g">${esc(go)} →</span></a>`).join('')}</div>` : '<div class="rc"><h3>확인할 것 <b>0</b></h3><p class="ok0">규칙에 걸린 것 없음</p></div>';
    return `<section class="card rk-c"><h2>라인별 월차 대비 <small>누계 차이 · 늦은 라인부터</small></h2><div class="rkh"><span>라인</span><span><em>늦음</em><em>앞섬</em></span><span>차이</span></div>${L.map(row).join('')}${ck}</section>`;
  }
  // 라인 × 날짜 판: 칸 = 그날 실적(색 = 월차 대비 100% 이상 · 90~100% · 90% 미만), 남은 날 = 계획(연하게)
  function strip(m) {
    const SJ = m.SJ; if (!SJ) return '';
    const L = m.L.filter((l) => SJ.daily[l]), D0 = SJ.daily[L[0]] || [], dow = (d) => '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()], nx = addD(SJ.asOf, 1);
    const rowOf = (ls) => D0.map((r0, i) => { let p = 0, q = 0, a = 0, h = false; for (const l of ls) { const r = SJ.daily[l][i]; p += r[1] || 0; if (r[0] > SJ.asOf) q += Math.round(r[2] || 0); if (r[0] <= SJ.asOf && r[3] != null) { a += +r[3]; h = true; } } return { d: r0[0], p, q, a: h ? a : null }; });
    const cell = (x, ln) => { const tip = `${ln} ${md(x.d)} ${x.a != null ? `실적 ${n0(x.a)}톤` : `계획 ${n0(x.q)}톤`} · 월차 ${n0(x.p)}톤`;
      if (x.a == null) return `<td class="f${x.d === nx ? ' td' : ''}" title="${esc(tip)}">${x.q >= 0.5 ? n0(x.q) : '·'}</td>`;
      if (x.a < 0.5 && x.p < 0.5) return `<td class="o" title="${esc(tip)}">휴지</td>`;
      const r = x.p > 0 ? x.a / x.p : null, c = r == null ? '' : r >= 1 ? 'g' : r >= 0.9 ? 'y' : 'r';
      return `<td class="${c}" title="${esc(tip)}${r == null ? '' : ` · ${Math.round(r * 100)}%`}">${x.a < 0.5 ? '0' : n0(x.a)}</td>`; };
    const end = (R) => { const A = R.filter((x) => x.a != null), a = A.reduce((s, x) => s + x.a, 0), p = A.reduce((s, x) => s + x.p, 0), d = a - p; return `<td class="e"><b>${n0(a)}</b><span class="${d < 0 ? 'bad' : 'good'}">${d < 0 ? '−' : '+'}${n0(Math.abs(d))}</span></td>`; };
    const rows = [...L.map((l) => [l, rowOf([l])]), [`${PN[m.p]} 계`, rowOf(L)]];
    const cnt = { g: 0, y: 0, r: 0 }; rows[rows.length - 1][1].forEach((x) => { if (x.a != null && x.p > 0) { const r = x.a / x.p; cnt[r >= 1 ? 'g' : r >= 0.9 ? 'y' : 'r']++; } });
    /* 좁은 창(1700 미만)은 한 달을 두 판(1~15일 · 16일~)으로 — 칸이 좁아 숫자가 잘리지 않게 */
    const cut = innerWidth < 1700 ? [[0, 15], [15, D0.length]] : [[0, D0.length]];
    const tb = ([a, b]) => { const hd = `<tr><th class="l">라인</th>${D0.slice(a, b).map((r) => { const w = dow(r[0]); return `<th class="${w === '토' || w === '일' ? 'we' : ''}${r[0] === nx ? ' td' : ''}">${+r[0].slice(8)}<small>${r[0] === nx ? '오늘' : w}</small></th>`; }).join('')}<th class="e">${cut.length > 1 ? `${+D0[a][0].slice(8)}~${+D0[b - 1][0].slice(8)}일 ` : ''}실적 · 월차 차이</th></tr>`;
      const body = rows.map(([ln, R], i) => `<tr class="${i === rows.length - 1 ? 'tt' : ''}"><th class="l">${esc(ln)}</th>${R.slice(a, b).map((x) => cell(x, ln)).join('')}${end(R.slice(a, b))}</tr>`).join('');
      return `<table class="dst">${'<colgroup><col class="l">' + D0.slice(a, b).map(() => '<col>').join('') + '<col class="e"></colgroup>'}<thead>${hd}</thead><tbody>${body}</tbody></table>`; };
    const lg = `<div class="slg"><span><i class="g"></i>월차의 100% 이상 ${cnt.g}일</span><span><i class="y"></i>90~100% ${cnt.y}일</span><span><i class="r"></i>90% 미만 ${cnt.r}일</span><span><i class="f"></i>남은 날 = 계획</span><span class="z">일수 = ${PN[m.p]} 계 기준</span></div>`;
    return `<div class="dsw">${cut.map(tb).join('')}</div>${lg}`;
  }
  function viewProd(p) {
    const m = model(p); if (!m) return { html: '<div class="err">실적 자료가 아직 없습니다.</div>' };
    const P = LD.portal, nx = (l) => { const x = ((P && P.lines) || []).find((y) => y.line === l); return x && x.next; };
    const T = m.tot, ks = [kLine(p, m.tot, null, p === 'C' ? `<div class="s">하루 ${n0(T.w0.tpd)} → <b>${n0(T.w1.tpd)}</b>톤 ${dl(chg(T.w1.tpd, T.w0.tpd))}</div>` : ''), ...m.lines.map((x) => kLine(p, x, nx(x.line)))];
    if (p === 'G') ks.push(kDay(m));
    
    const ds = V3.seg([`${PN[p]} 전체`, ...m.L], DSEL === 'all' ? 0 : m.L.indexOf(DSEL) + 1, 'ds');
    const lg = `실적 · 톤`;
    const caps = m.lines.map((x) => `<div><div class="nm">${x.line}</div><div class="wkc"></div><div class="cap">${x.off ? '지난주 휴지' : `<span class="nw">지난주 <b>${WM ? n1(x.w1.tph) : n0(x.w1.tpd)}</b></span> <span class="nw">평균보다 ${dl(chg(WM ? x.w1.tph : x.w1.tpd, WM ? x.w0.tph : x.w0.tpd))}</span>`}</div><div class="cap"><span class="nw">가동 ${n1(x.w1.days).replace(/\.0$/, '')}일</span>${x.off ? '' : ` <span class="nw" style="margin-left:6px">${x.w0.thick ? x.w0.thick.toFixed(2) : '–'}→${x.w1.thick ? x.w1.thick.toFixed(2) : '–'}mm</span>`}</div></div>`).join('');
    // 확인할 것(규칙에 걸린 것만): 월차 누계보다 5% 넘게 늦은 라인 · 월차의 90% 미만 날 · 지난주 하루 생산이 평균보다 10% 넘게 적은 라인 · 지난주 정지가 평균의 2배 넘고 하루 4시간 넘는 라인
    const C = [];
    for (const x of m.lines) if (!x.off && x.m0 && x.act != null && x.act < x.m0 * 0.95) C.push([1, `${x.line} 생산`, `${n0(x.act)} / 월차 누계 ${n0(x.m0)}톤`, `${n0(x.act - x.m0).replace(/^-/, '−')}톤`, '#a-dy', '일별 생산']);
    { const Ld = DSEL; DSEL = 'all'; const { R } = dailyRows(m); DSEL = Ld; const low = R.filter((x) => x.a != null && x.p > 0 && x.a / x.p < 0.9);
      if (low.length) { const w = low.reduce((a, x) => (x.a / x.p < a.a / a.p ? x : a)); C.push([2, '월차의 90% 미만 날', `${low.length}일 · 가장 낮은 ${md(w.d)} ${Math.round(w.a / w.p * 100)}%`, `${n0(low.reduce((a, x) => a + x.a - x.p, 0)).replace(/^-/, '−')}톤`, '#a-dy', '일별 생산']); } }
    for (const x of m.lines) { const cg = chg(x.w1.tpd, x.w0.tpd); if (!x.off && cg != null && cg < -10) C.push([3, `${x.line} 지난주 하루 생산`, `${n0(x.w1.tpd)} / 평균 ${n0(x.w0.tpd)}톤`, `−${Math.abs(cg).toFixed(1)}%`, '#a-wkc', '주간 추이']); }
    { const S = m.O.stops; if (S) { const tt = (w, l) => S.cats.reduce((a, c) => a + ((S[w][l] || {})[c] || 0), 0);
      for (const x of m.lines) { const a = tt('w1', x.line), b = tt('w0', x.line); if (!x.off && a > 4 && a > b * 2) C.push(a > 24 ? [2, `${x.line} 지난주 정지 기록`, `하루 ${n1(a)}시간 · 24시간 넘음`, '기록 확인', '#a-st', '휴지 구성'] : [2, `${x.line} 지난주 정지`, `하루 ${n1(a)} / 평균 ${n1(b)}시간`, `+${n1(a - b)}시간`, '#a-st', '휴지 구성']); } } }
    const HE = hero(m), NEW = !!HE;
    const top = NEW ? `<div class="hero">${HE}${rank(m, C)}</div>
<section class="card" id="a-dy"><h2>라인별 날짜별 생산 <small>톤 · 칸 색 = 그날 월차 대비</small></h2>${strip(m)}</section>` : `<div class="kp" style="grid-template-columns:repeat(${ks.length},minmax(0,1fr))">${ks.join('')}</div>${V3.chk(C)}
<section class="card"><h2>일별 생산 <small>톤</small>${ds}</h2><div class="ch" id="a-dy"></div></section>`;
    const html = `${top}
<div class="r2"><section class="card" id="a-wkc"><h2>라인별 주간 추이 <small>최근 10주 · ${WM ? '톤/시간' : '하루 평균 톤'} · 점선 = 앞 ${m.NW}주 평균</small>${V3.seg(['생산량', '속도'], WM, 'wm')}</h2><div class="sm ch" id="a-wk" style="grid-template-columns:repeat(${m.L.length},minmax(0,1fr))">${caps}</div></section>
<section class="card" id="a-st"><h2>휴지 구성 <small>하루 평균 정지 시간${stAvg(m)}</small></h2>${stopsHtml(m)}</section></div>
${second(m)}`;
    return { html, draw: () => { const a = document.getElementById('a-dy'), b = document.getElementById('a-wk'); if (a && !NEW) drawDaily(a, m); if (b) drawWeekly(b, m); }, m };
  }

  /* ════════ 가동 · 휴지(옛 ct_prod.js #run) ════════ */
  function ctx() {
    const D = LD, P = D.portal, GA = D.plating_actual || {}, CA = D.color_actual || {};
    const asOfG = P.asOf, asOfC0 = CA.asOf || asOfG, asOfC = asOfC0 >= CT.today() ? addD(asOfC0, -1) : asOfC0;
    const lines = (P.lines || []).filter((l) => !RF || l.pl === RF).map((l) => { const ref = ((l.pl === 'G' ? GA.lines : CA.lines) || []).find((x) => x.line === l.line) || {}; return { ...l, asOfL: l.pl === 'G' ? asOfG : asOfC, rate: (ref.w0 && ref.w0.tph) || l.tph || 0 }; });
    const daily = (pl) => (pl === 'G' ? GA.daily : CA.daily) || [];
    const accA = {}; (GA.accHist || []).forEach((a) => { accA[`${a[1]}|${a[0]}`] = a[3]; });
    const cBy = (CA.byGroup || {}).days || {};
    const prodOn = (l, d) => { const r = daily(l.pl).find((x) => x.d === d); if (r) return +r[l.line] || 0;
      if (l.pl === 'G') return accA[`${l.line}|${d}`] != null ? +accA[`${l.line}|${d}`] : null;
      const v = (cBy[d] || {})[l.line]; return v ? Object.values(v[0] || {}).reduce((a, t) => a + (+t || 0), 0) : (cBy[d] ? 0 : null); };
    const stopsOn = (l, d) => {
      if (l.pl === 'G') {
        const run = ((GA.dayMin || {})[d] || {})[l.line]; if (run == null) return null;
        const S = (((GA.dayStops || {})[d] || {})[l.line] || []).map((s) => [s[0], s[1], s[2] || s[0]]);
        const dm = ((GA.dayDummy || {})[d] || {})[l.line] || 0; if (dm) S.push(['더미(전환 손실)', dm, '더미']);
        const rest = 1440 - run - S.reduce((a, s) => a + s[1], 0); if (rest >= 5) S.push(['사유 기록 없음', rest, '사유 기록 없음']);
        return S;
      }
      const R = (((CA.downAct || {}).days || {})[d] || {})[l.line]; if (!R) return null;
      const out = R.map((s) => [CCAT[s[0]] || s[0], s[1], CCAT[s[0]] || s[0]]);
      return !prodOn(l, d) && out.reduce((a, s) => a + s[1], 0) >= 1380 ? [[FULL, out.reduce((a, s) => a + s[1], 0), FULL]] : out;
    };
    return { P, asOfG, asOfC, lines, prodOn, stopsOn };
  }
  // 12/15 '한눈에': 상태 알약 밑에 판정 기준(viewRun st 식 그대로 — 기준일 하루 비가동 4시간 · 23시간)
  const STQ = { '가동': '기준 비가동 4시간 미만', '부분 정지': '기준 비가동 4시간 이상', '정지': '기준 생산 0 · 23시간 이상', '휴지 · 실적 0': '기준 7일 생산 0', '계획 휴지': '기준 종일 정지' };
  const h1 = CT.n1;   // 옛 ct_prod 시간 표기(소수 한 자리까지, 0 은 0)
  const days = (to, n) => Array.from({ length: n }, (_, i) => addD(to, i - n + 1));
  function viewRun() {
    const X = ctx(), ev = (X.P.week && X.P.week.events) || [];
    const R = X.lines.map((l) => {
      const D7 = days(l.asOfL, 7), p7 = D7.reduce((a, d) => a + (X.prodOn(l, d) || 0), 0), s7 = D7.reduce((a, d) => a + (X.stopsOn(l, d) || []).reduce((b, s) => b + s[1], 0), 0) / 60;
      const p1 = X.prodOn(l, l.asOfL), s1 = (X.stopsOn(l, l.asOfL) || []).reduce((b, s) => b + s[1], 0) / 60;
      const nx = l.pl === 'G' || l.next ? l.next : (() => { const e = ev.find((e_) => e_.pl === 'C' && e_.text.startsWith(l.line)); return e ? [e.d, e.text.replace(l.line + ' ', '')] : null; })();
      const st = p7 < 0.5 ? ['휴지 · 실적 0', 'off'] : !p1 && (X.stopsOn(l, l.asOfL) || []).some((s) => s[0] === FULL) ? ['계획 휴지', 'off'] : !p1 && s1 >= 23 ? ['정지', 'bad'] : s1 >= 4 ? ['부분 정지', 'wn'] : ['가동', 'ok'];
      const cat = {}; D7.forEach((d) => (X.stopsOn(l, d) || []).forEach((s) => { cat[s[0]] = (cat[s[0]] || 0) + s[1] / 60; }));
      const log = []; D7.slice().reverse().forEach((d) => (X.stopsOn(l, d) || []).forEach((s) => log.push([d, s[2], s[1]])));
      return { l, p7, s7, p1, s1, nx, st, cat, log };
    });
    const loss = R.flatMap((x) => Object.entries(x.cat).filter(([, h]) => h >= 0.1).map(([c, h]) => ({ l: x.l, c, h, t: c === FULL ? 0 : h * x.l.rate }))).sort((a, b) => b.t - a.t);
    const tot = loss.reduce((a, z) => [a[0] + z.h, a[1] + z.t], [0, 0]), fullH = loss.filter((z) => z.c === FULL).reduce((a, z) => a + z.h, 0);
    // 위 4칸
    const cnt = (s) => R.filter((x) => x.st[0] === s).length, on = cnt('가동');
    const parts = [['가동', on], ['부분 정지', cnt('부분 정지')], ['정지', cnt('정지')], ['휴지', R.filter((x) => x.st[1] === 'off').length]].filter((x) => x[1]);
    const top = loss[0];
    const kp = `<div class="kp" style="grid-template-columns:repeat(4,minmax(0,1fr))">
<div class="k"><div class="t">지금 가동</div><div class="v">${on}<small> / ${R.length}라인</small></div><div class="dots">${R.map((x) => `<span title="${esc(x.l.line + ' ' + x.st[0])}"><i class="d-${x.st[1]}"></i>${x.l.line}</span>`).join('')}</div><div class="s">${parts.map(([a, b]) => `${a} ${b}`).join(' · ')}</div></div>
<div class="k"><div class="t">7일 비가동</div><div class="v">${h1(tot[0])}<small>시간</small></div><div class="s">${R.length}라인 · 최근 7일 합</div><div class="s">${fullH ? `계획 휴지 ${h1(fullH)} 포함` : '계획 휴지 없음'}</div></div>
<div class="k"><div class="t">추정 손실</div><div class="v">${n0(tot[1])}<small>톤</small></div><div class="s">비가동 시간 × 라인 속도</div><div class="s">최근 7일 합</div></div>
<div class="k"><div class="t">가장 큰 손실</div>${top ? `<div class="v" style="font-size:26px">${top.l.line} ${esc(top.c)}</div><div class="s"><b>${h1(top.h)}시간 · ${n0(top.t)}톤</b></div><div class="s">추정 손실의 ${pc(top.t, tot[1])}%</div>` : '<div class="v">–</div>'}</div></div>`;
    // 라인 줄
    const MX = 168, nxT = (nx) => (nx ? `${md(nx[0])} ${esc(String(nx[1] || '').replace(/\s*~\s*(\d{1,2}\/\d{1,2})/g, ' $1까지').replace(/\bTest\b/g, '테스트'))}` : '–');
    const row = (x) => {
      const col = PK[x.l.pl], tc = Object.entries(x.cat).sort((a, b) => b[1] - a[1])[0], w = Math.min(x.s7, MX) / MX * 100, ur = x.p7 < 0.5 ? null : pc(168 - x.s7, 168), op = OPEN.has(x.l.line);
      return `<div class="ln r" data-l="${esc(x.l.line)}" role="button" tabindex="0" aria-expanded="${op}"><span class="nm"><i style="background:var(--${col})"></i>${x.l.line}</span><span style="line-height:1.25"><span class="pill p-${x.st[1]}">${x.st[0]}</span> <span class="sub">${md(x.l.asOfL)}</span><br><span class="sub q">${STQ[x.st[0]] || ''}</span></span>
<span style="line-height:1.2"><span class="big">${x.p1 == null ? '–' : n0(x.p1)}</span><span class="sub">톤</span><br><span class="sub">비가동 ${h1(x.s1)}시간</span></span>
<div class="bw2"><div><div class="hb"><i style="width:${W(w)};background:var(--${x.st[1] === 'off' ? 'ink3' : col})"></i>${x.s7 > MX ? `<span class="cut" style="left:calc(100% - 30px)"></span><em class="ov">168시간 넘음 +${h1(x.s7 - MX)}</em>` : ''}</div><div class="tp">${tc ? `${esc(tc[0])} ${h1(tc[1])}시간` : '기록 없음'}</div></div><span class="x"><b>${h1(x.s7)}</b>시간</span></div>
<span class="big">${n0(x.p7)}<span class="sub">톤</span></span><span class="big">${ur == null ? '–' : `${sgn(ur)}${Math.abs(ur)}%`}</span><span style="font-weight:650">${nxT(x.nx)}</span></div>${op ? detail(X, x) : ''}`;
    };
    const head = `<div class="ln h"><span>라인</span><span>상태 · 기준일</span><span>하루 생산</span><span>최근 7일 비가동(막대 끝 168시간) · 가장 큰 유형</span><span>7일 생산</span><span>가동률<br><small>168시간 중</small></span><span>다음 일정</span></div>`;
    const ax = `<div class="lx"><span></span><span></span><span></span><div class="sc"><div><span>0</span><span>42</span><span>84</span><span>126</span><span>168시간</span></div><span></span></div></div>`;
    const lst = `<section class="card"><h2>라인 상태 <small>줄을 누르면 휴지 유형 · 기록 · 관련 주문</small></h2>${head}${R.map(row).join('')}${ax}</section>`;
    // 유형별
    const ty = {}; loss.forEach((z) => { const y = ty[z.c] = ty[z.c] || { h: 0, t: 0, by: [] }; y.h += z.h; y.t += z.t; y.by.push(`${z.l.line} ${h1(z.h)}시간 ${n0(z.t)}톤`); });
    const TY = Object.entries(ty).sort((a, b) => b[1].t - a[1].t || b[1].h - a[1].h), TX = Math.max(1, ...TY.map(([, y]) => y.t)), half = Math.ceil(TY.length / 2);
    const tyRow = ([c, y]) => `<div title="${esc(y.by.join(' · '))}"><span class="n">${esc(c)}</span><div class="hb"><i style="width:${W(y.t / TX * 100)}${y.t > 0 ? ';min-width:3px' : ''}"></i></div><span class="x"><b>${n0(y.t)}</b>톤 <small>${h1(y.h)}시간</small></span></div>`;
    const tyHtml = `<section class="card"><h2>휴지 유형별 손실 <small>최근 7일 · 막대 = 추정 손실 톤(비가동 시간 × 라인 속도) · ${R.length}라인 합</small></h2><div class="ty"><div class="tc">${TY.slice(0, half).map(tyRow).join('')}</div><div class="tc">${TY.slice(half).map(tyRow).join('')}</div></div></section>`;
    // 확인할 것: 정지 · 부분 정지 라인(기준일 비가동 4시간 이상) · 7일 추정 손실 1위
    const Ck = R.filter((x) => x.st[1] === 'bad' || x.st[1] === 'wn').map((x) => [x.st[1] === 'bad' ? 1 : 2, `${x.l.line} ${x.st[0]}`, `${md(x.l.asOfL)} 비가동 ${h1(x.s1)}시간 · 생산 ${x.p1 == null ? '–' : n0(x.p1)}톤`, `7일 ${h1(x.s7)}시간`, '#r-ln', '라인 상태']);
    if (top && top.t >= 1) Ck.push([3, '가장 큰 손실', `${top.l.line} ${esc(top.c)} · ${h1(top.h)}시간`, `${n0(top.t)}톤`, '#r-ty', '유형별 손실']);
    return { html: kp + V3.chk(Ck) + lst.replace('<section class="card">', '<section class="card" id="r-ln">') + tyHtml.replace('<section class="card">', '<section class="card" id="r-ty">'), X, R };
  }
  function detail(X, x) {
    const C = Object.entries(x.cat).filter(([, h]) => h >= 0.05).sort((a, b) => b[1] - a[1]);
    const t1 = C.length ? `<table class="t"><thead><tr><th>휴지 유형</th><th>시간</th><th>추정 손실</th></tr></thead><tbody>${C.map(([c, h]) => `<tr><td>${esc(c)}</td><td><b>${h1(h)}</b></td><td>${c === FULL ? '0' : n0(h * x.l.rate)}톤</td></tr>`).join('')}</tbody></table><div class="s mut" style="text-align:center;font-size:15px;margin-top:4px">라인 속도 ${h1(x.l.rate)}톤/시간</div>` : '<div class="na">기록 없음</div>';
    const lg = x.log.filter((s) => s[2] >= 1), t2 = lg.length ? `<table class="t"><thead><tr><th>날짜</th><th>사유</th><th>시간</th></tr></thead><tbody>${lg.slice(0, 10).map((s) => `<tr><td>${md(s[0])}</td><td style="white-space:normal">${esc(s[1])}</td><td>${n0(s[2])}분</td></tr>`).join('')}</tbody></table>${lg.length > 10 ? `<div class="na">외 ${lg.length - 10}건</div>` : ''}` : '<div class="na">기록 없음</div>';
    let t3 = '<div class="na">주문 자료 없음</div>';
    try {
      if (!ORD) ORD = CT.orders(LD);
      const to = addD(ORD.asOf, 7), O = ORD.all.filter((o) => o.line === x.l.line && !o.closed && o.remT > 0.5 && o.needProd && o.needProd <= to).sort((a, b) => String(a.needProd).localeCompare(String(b.needProd)));
      t3 = `<div style="text-align:center;font-weight:700;margin-bottom:4px">${O.length}건 · ${n0(O.reduce((a, o) => a + o.remT, 0))}톤 <span class="mut" style="font-weight:500">생산 필요일 ${md(to)}까지 · 미완료</span></div>${O.length ? `<table class="t"><thead><tr><th>주문</th><th>판매그룹</th><th>남은 양</th><th>생산 필요일</th></tr></thead><tbody>${O.slice(0, 8).map((o) => `<tr><td>${esc(o.id)}</td><td>${esc(o.grp)}</td><td>${h1(o.remT)}톤</td><td>${md(o.needProd)}</td></tr>`).join('')}</tbody></table>${O.length > 8 ? `<div class="na">생산 필요일 빠른 8건 · 외 ${O.length - 8}건</div>` : ''}` : ''}`;
    } catch (e) { console.warn('관련 주문', e); }
    return `<div class="dt"><div><h4>휴지 유형 · 최근 7일</h4>${t1}</div><div><h4>휴지 기록 · 최근 7일</h4>${t2}</div><div><h4>관련 주문</h4>${t3}</div></div>`;
  }

  /* ════════ 그리기 ════════ */
  let DRAW = null;
  let WIDE = innerWidth >= 1700; addEventListener('resize', () => { const w = innerWidth >= 1700; if (w !== WIDE) { WIDE = w; if (LD) render(); } });
  function render() {
    const m = document.getElementById('ct-main');
    if (!LD || !LD.portal) { m.innerHTML = '<div class="err">실적 자료가 아직 없습니다.</div>'; return; }
    const plOn = VW === 'run' ? (RF ? (RF === 'G' ? 0 : 1) : -1) : PL === 'G' ? 0 : 1;
    let note;
    if (VW === 'run') { const X = ctx(); note = `${!RF || RF === 'G' ? `도금 <b>${md(X.asOfG)}</b>` : ''}${!RF ? ' · ' : ''}${!RF || RF === 'C' ? `컬러 <b>${md(X.asOfC)}</b>` : ''} 실적 · 최근 7일`; }
    else { const O = LD[PL === 'G' ? 'plating_actual' : 'color_actual'] || {}; note = O.asOf ? `실적 <b>${md(O.asOf)}</b>까지 · 지난주 ${md(O.w1)}~${+addD(O.w1, 6).slice(8, 10)} · 앞 ${O.nW0 || 12}주 ${md(O.w0[0])}~${md(addD(O.w0[1], 6))}` : ''; }
    const ttl = VW === 'run' ? '가동 · 휴지' : '생산 실적';
    V3.top(`<h1>${ttl}</h1>${V3.seg(['도금', '컬러'], plOn, 'pl')}${V3.seg(['생산', '가동 · 휴지'], VW === 'run' ? 1 : 0, 'vw')}<span class="note">${note}</span>`);
    document.title = VW === 'run' ? `가동 · 휴지${RF ? ' · ' + PN[RF] : ''}` : `${PN[PL]} 생산 실적`;
    const V = VW === 'run' ? viewRun() : viewProd(PL);
    m.innerHTML = V.html; DRAW = V.draw || null; if (DRAW) DRAW();
    if (VW === 'run') m.querySelectorAll('.ln.r').forEach((r) => { const t = () => { const l = r.dataset.l; if (OPEN.has(l)) OPEN.delete(l); else OPEN.add(l); const st = m.scrollTop; render(); m.scrollTop = st; }; r.onclick = t; r.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t(); } }; });
  }
  let rz = null; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (DRAW) DRAW(); }, 120); });
  CT.boot(['portal.enc.json', 'plating_actual.enc.json', 'color_actual.enc.json', 'suju.enc.json', 'cg_order_progress.enc.json', 'cc_order_progress.enc.json', 'cg_calendar.enc.json'], (D) => { LD = D; ORD = null; render(); });
})();
