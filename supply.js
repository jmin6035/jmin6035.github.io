/* 가동 캘린더(supply.html) · 소재 캘린더(matcal.html): published/integrated.enc.json(확정 통합 계획 V1): 일별 가동·자가재·구매 소재(발주·입고·재고)·제품 재고 + 날짜 상세
   매일 바뀌는 부분(2026-10-15): 도금 = 사내 PC 아침 재계획(latest.plan: 지난 날 = MES 실적, 이후 = 재계획), 컬러 지난 날 = MES 실적(color_actual), 제품 재고 = 매일 롤링(portal.stockRoll). 자가재·구매 소재는 기준 계획 */
(function () {
  'use strict';
  const NOEL = document.createElement('div');                      // 가동 캘린더(supply.html)·소재 캘린더(matcal.html)가 같은 코드: 없는 칸은 빈 자리로
  const $ = (id) => document.getElementById(id) || NOEL;
  const PAGE = (document.getElementById('shell') || {}).dataset ? document.getElementById('shell').dataset.page : 'supply';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v || 0).toLocaleString('ko-KR');
  const dayN = (v) => Math.round(v || 0).toLocaleString('en-US');   // 11/11 사용자 '네 자리 이상 쉼표, 12.2k 안 됨': 칸 사이 구분선으로 붙어 보이지 않게   // 11/10 점검: 날짜 칸은 쉼표 없이(1,418·1,031 이 붙어 '1,4181,031' 로 보이던 것), 1만 이상은 k
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const wd = (d) => new Date(d + 'T00:00:00').getDay();
  const add = (d, k) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + k); return x.toLocaleDateString('sv-SE'); };
  let today = new Date(Date.now() - 7 * 3600e3).toLocaleDateString('sv-SE');   // 생산일 = 07시 기준(MES 일수 기준, 10/22): 그리기 전에 공통 기준일(UI.today, 11/8)로 바꿈
  const diff = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5);
  const FAM = (a) => (/^AZ/.test(a) ? 'AZ' : /^MAC/.test(a) ? 'MAC' : 'AL');
  const KEY = 'cgl-analysis-pw';
  let D = null, PM = null, MP = null, mon = null, sel = null;
  let FHP = null;                                                        // 발주번호-행번 → [계약, 톤, 판매그룹, 목적지, 고객사, 수출, 필요일]

  // ---------- 자료 정리: 날짜(YYYY-MM-DD) 기준 표 ----------
  function prep(W) {
    const V = W.variants[W.rec] || W.variants.V1, Y = (W.asOf || '2026').slice(0, 4);
    // 12/15 사용자 '숫자들이 왜 이래(컬러 투입 9/9)': 자가재 표 날짜(MM-DD)에 기준 연도만 붙여 1월이 2026-01 로 앞에 섞였음 → 표 첫 달보다 앞 달이면 다음 해
    const M0 = +((V.self.AZ[0] || ['01'])[0].slice(0, 2)), full = (mmdd) => `${+mmdd.slice(0, 2) < M0 ? +Y + 1 : Y}-${mmdd}`;
    const days = V.self.AZ.map((r) => full(r[0]));
    const pl = {}, co = {}, self = {}, mat = {}, ord = { FH: {}, CMAT: {} }, sw = {};
    for (const x of V.plating) {
      const t = Object.values(x.cls).reduce((a, v) => a + v, 0), fa = {};
      for (const [a, v] of Object.entries(x.alloy)) fa[FAM(a)] = (fa[FAM(a)] || 0) + v;
      pl[`${x.l}|${x.d}`] = { t, fam: Object.keys(fa).sort((a, b) => fa[b] - fa[a])[0], al: fa, ev: x.ev || '', cls: x.cls, items: x.items || [], why: x.why || [] };
    }
    for (const x of W.color) co[`${x.l}|${x.d}`] = { t: Object.values(x.g).reduce((a, v) => a + v, 0), g: x.g, act: x.act, rows: x.rows || [] };
    for (const [a, rows] of Object.entries(V.self)) for (const r of rows) self[`${a}|${full(r[0])}`] = { use: r[1], prod: r[2], stock: r[3] };
    for (const [k, m] of Object.entries(V.mat)) for (const r of m.rows) {
      const d = full(r[0]);
      mat[`${k}|${d}`] = { use: r[1], inb: r[2], od: r[3] ? full(r[3]) : '', stock: r[4] };
      if (r[2] > 0.5 && r[3]) { const o = full(r[3]); (ord[k][o] = ord[k][o] || []).push([d, r[2]]); }
    }
    const est = {};                                                      // 계획 기간(12/31) 너머 1월분을 추정해 낸 12월 발주
    for (const [k, e] of Object.entries(V.matExt || {})) for (const [o, a, t] of e.orders) { (ord[k][o] = ord[k][o] || []).push([a, t, 1]); est[`${k}|${o}`] = 1; }
    if (V.stockDay) for (const [g, arr] of Object.entries(V.stockDay)) days.forEach((d, i) => { sw[`${g}|${d}`] = { v: arr[i], tgt: V.stockTgt[g][+d.slice(5, 7) - 10] }; });
    else W.weeks.forEach((w, i) => { for (const s of V.stockWeek) if (!/자가재|FH|구매소재/.test(s.k)) sw[`${s.k}|${w}`] = { v: s.v[i], tgt: s.tgt[i] }; });
    const flow = (V.selfFlow || []).map((f, i) => Object.assign({ i }, f)), fMade = {}, fUse = {};
    for (const f of flow) { for (const [d, l, t] of f.made) (fMade[`${l}|${d}`] = fMade[`${l}|${d}`] || []).push([f, t]); for (const [d, l, t] of f.use) (fUse[`${l}|${d}`] = fUse[`${l}|${d}`] || []).push([f, t]); }
    const months = [...new Set(days.map((d) => d.slice(0, 7)))];
    return { W, V, days, months, pl, co, self, mat, ord, sw, est, flow, fMade, fUse, selfEst: V.selfEstFrom || '9999', matInfo: V.mat, groups: V.stockWeek.filter((s) => !/자가재|FH|구매소재/.test(s.k)).map((s) => s.k) };
  }

  // ---------- 매일 재계획 반영(2026-10-15 사용자: 가동 캘린더 매일 재계획) ----------
  async function live(pw) {
    const get = async (n) => { try { const e = await GP.latest(n); return e ? await GP.decryptJSON(e, pw) : null; } catch (x) { return null; } };
    const [LP, CA, PO, PA, HI] = await Promise.all([get('latest.plan.enc.json'), get('color_actual.enc.json'), get('portal.enc.json'), get('plating_actual.enc.json'), PAGE === 'supply' ? get('gyehoek_hist.enc.json') : null]);
    D.M0 = {};                                                           // 월차 = 그 달 첫 게시 통합 계획(01 일별 가동계획 '월차' 판과 같은 자료): 라인|날짜 → 톤
    if (HI && Array.isArray(HI.vers)) for (const v of HI.vers) if (v.kind === 'm0' && v.c) D.M0[v.mon] = { at: v.at || '', c: v.c };
    const inQ = (d) => d >= D.days[0] && d <= D.days[D.days.length - 1], info = {};
    const R = LP && (LP.result || LP);
    if (R && R.rows && R.cal) {                                          // 도금: 기준 계획 화면과 같은 칸 구성(tools/integrated_web.plating_view)
      const t0 = (R.replan || {}).t0 || '', cells = {}, ev = {}, runs = {};
      const cell = (l, d) => (cells[`${l}|${d}`] = cells[`${l}|${d}`] || { cls: {}, alloy: {}, items: [] });
      for (const [d, l, a, c, t] of R.rows) { const x = cell(l, d); x.cls[c] = (x.cls[c] || 0) + t; x.alloy[a] = (x.alloy[a] || 0) + t; }
      for (const [d, l, a, c, dest, port, win, t, due] of R.dest || []) cell(l, d).items.push([a, c, dest, port || '', win || '', Math.round(t * 10) / 10, due]);
      for (const c of R.cal.slice().sort((a, b) => (a.date < b.date ? -1 : 1))) {
        ev[`${c.line}|${c.date}`] = c;
        const L = (runs[c.line] = runs[c.line] || []), z = L[L.length - 1];
        const fm = (+c.cap || 0) < 1 ? '' : c.fam;                  // 11/18 검수: 하루 종일 정지(정기수리 등)에서 연속 생산 구간을 끊음('MAC 연속 생산 11/16~12/6' → 11/16~11/22)
        if (z && z[2] === fm) z[1] = c.date; else L.push([c.date, c.date, fm]);
      }
      const pl = {};
      for (const k of new Set([...Object.keys(cells), ...Object.keys(ev)])) {
        const [l, d] = k.split('|'); if (d < D.days[0]) continue;   // 11/16 사용자 '1/21 품목 상세 없음': 4분기(12/31) 너머 재계획 기간(2월 말)도 상세 카드: 예전엔 inQ 로 12/31 까지만
        const x = cells[k] || { cls: {}, alloy: {}, items: [] }, e = ev[k] || {}, fa = {};
        const t = Object.values(x.cls).reduce((a, v) => a + v, 0);
        if (t < 0.5 && !e.event) continue;
        for (const [a, v] of Object.entries(x.alloy)) fa[FAM(a)] = (fa[FAM(a)] || 0) + v;
        const act = d <= t0, cp = (runs[l] || []).find((r) => r[0] <= d && d <= r[1]), why = [];
        if (!act) {
          if (cp && cp[2]) why.push(`${l} ${cp[2]} 연속 생산 ${md(cp[0])}~${md(cp[1])}`);
          const early = x.items.filter((it) => diff(it[6], d) > 14);
          if (early.length) why.push(`납기보다 15일 이상 앞선 생산 ${n0(early.reduce((a, it) => a + it[5], 0))}t`);
        }
        pl[k] = { t, fam: Object.keys(fa).sort((a, b) => fa[b] - fa[a])[0] || FAM(e.fam || 'AL'), al: fa, e: !!ev[k], ev: e.event || '', bo: e.blackout || 0, mcd: e.mcdummy || 0, cls: x.cls, items: x.items.sort((a, b) => (a[6] < b[6] ? -1 : 1)), why, act };   // al = 강종별 톤(01 강종 행) · e = 재계획 cal 자료 있음(가동시간)
      }
      let actTo = t0;                                                    // 11/10: 재계획이 쓴 실적일(replan.t0) 뒤에 들어온 MES 실적(plating_actual.daily)은 라인 합계를 실적으로: 머리·달력·타일이 같은 실적일
      if (PA && PA.asOf && Array.isArray(PA.daily) && t0) for (const r of PA.daily) {
        if (!(r.d > t0 && r.d <= PA.asOf) || !inQ(r.d)) continue;
        for (const l of ['1CGL', '2CGL']) { const k = `${l}|${r.d}`, v = r[l] || 0, x = pl[k];
          if (x) Object.assign(x, { t: v, act: true, why: [], lineOnly: true });
          else if (v >= 0.5) pl[k] = { t: v, fam: FAM((ev[k] || {}).fam || 'AL'), ev: '', bo: 0, mcd: 0, cls: {}, items: [], why: [], act: true, lineOnly: true }; }
        if (r.d > actTo) actTo = r.d;
      }
      D.pl = pl; D.sts = OPT.sts(R);                                   // AL-STS 날별 톤·예약(11/13): 가동 캘린더 청록 칸
      D.dayMin = (PA && PA.dayMin) || {}; D.SW = (R.P || {}).switchDummy || {};   // 가동시간 줄(01 과 같은 정의): 지난 날 = MES 실적 가동 분, 앞날 = 24 − 계획 정지 분
      const kst = LP.savedAt ? new Date(new Date(LP.savedAt).getTime() + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ') : '';   // 한국 시각
      info.pl = { t0, actTo, at: kst, notes: (R.replan || {}).notes || [] };
    }
    D.downAct = (CA && CA.downAct) || null;
    const BD = CA && CA.byGroup && CA.byGroup.days;
    if (BD) {                                                            // 컬러: 지난 날은 MES 실적으로 덮음(기준 계획 계산 뒤의 실적일)
      const last = CA.byGroup.asOf;
      for (const d of D.days) {
        if (d > last) break;
        for (const l of ['1CCL', '2CCL', '3CCL', '4CCL']) {
          const v = (BD[d] || {})[l];
          if (!v) { delete D.co[`${l}|${d}`]; continue; }
          const t = Object.values(v[0]).reduce((a, x) => a + x, 0);
          D.co[`${l}|${d}`] = { t, g: v[0], act: true, rows: (v[2] || []).map(([p, tt]) => ['실적', p, '', '', '실적', tt, 0, 0, 'MES 생산 실적', '', p, 0, [], '']) };
        }
      }
      info.co = last;
    }
    D.PO = PO || null;
    const SR = PO && PO.stockRoll;
    if (SR && SR.days && SR.d0) {                                        // 제품 재고: 어제 말 실제 → 재계획 생산 − 계획 출고(매일 롤링)
      for (const [g, arr] of Object.entries(SR.days)) arr.forEach((v, i) => { const d = add(SR.d0, i), k = `${g}|${d}`; if (v == null || !D.sw[k]) return; D.sw[k] = { ...D.sw[k], v, act: d <= SR.asOf }; });
      info.st = SR.asOf;
    }
    return info;
  }

  // ---------- 구매 소재: 오늘 재고(소재재고List·FH 추정) − 계획 필요량(주 단위를 7일에 고르게) + 알려진 입고(수입 FH 발주 완료분): 새 발주 없다고 보면 언제 바닥나나 ----------
  const SAFE = { C: 7, G: 5 };
  function prepMat(P, MO) {
    if (!P) return null;
    const MV = Object.fromEntries(UI.matView(MO).map((m) => [m.key, m]));   // 11/10: 발주 마감·부족 시작 = 소재 관제와 같은 값(mat_order)
    const t0 = P.today && P.today < today ? P.today : today;   // 11/7 점검: 재고는 자료일(11/5 아침 = 11/4 마감) 기준 → 그날부터 소요를 빼야 함(오늘부터 빼면 이틀치 사용이 빠짐)
    const ds = (D.matDays || D.days).filter((d) => d >= t0), out = [];   // 계획 > 소재: 통합 계획(12/31) 너머 달도 재고를 굴림(matExtend)
    const keys = [...new Set(P.units.map((u) => `${u.plant}:${u.code}`))];
    for (const k of keys) {
      const [plant, code] = k.split(':');
      // 11/17 검토: 도금 SUS(N)도 구매 소재(P-FH(STS)·외부FH(STS)): 재고·판정에 넣음(예전엔 임가공으로 보고 뺐음)
      const use = {}, arr = {};
      for (const u of P.units) if (`${u.plant}:${u.code}` === k) {   // 날짜별 소요(days): 예전엔 주 합을 7일로 나눠 소진일이 소재 관제와 2~3일 달랐음
        if (u.days) { for (const [d, t] of Object.entries(u.days)) if (d >= t0) use[d] = (use[d] || 0) + t; } else for (let i = 0; i < 7; i++) { const d = add(u.wk, i); if (d >= t0) use[d] = (use[d] || 0) + u.t / 7; }
      }
      if (k === 'G:N' && D.sts && Object.keys(D.sts).length) {         // 11/17 검토: 도금 SUS 소요 = 재계획 AL-STS 생산(발주 화면 units 는 옛 계획 날짜): 재계획 기간 안은 계획으로 바꿈(02 현황과 같은 규칙)
        const lastP = Object.keys(D.sts).map((kk) => kk.split('|')[1]).sort().pop();
        for (const d of Object.keys(use)) if (d <= lastP) delete use[d];
        for (const [kk, x] of Object.entries(D.sts)) { const d = kk.split('|')[1]; if (d >= t0 && !x.act && x.t >= 0.5) use[d] = (use[d] || 0) + x.t; }
      }
      if ((k === 'G:H' || k === 'G:F') && D.pl) {                       // 11/18: 도금 F/H 소요 = 지금 계획의 강종별 생산(AL → F/H AL용, AZ·MAC → F/H GI/GL용): 옛 소요표(units)는 11월 AL 을 11,575t 로 잡아 소재가 실제보다 일찍 떨어지게 보였음
        const pds = Object.keys(D.pl).map((kk) => kk.split('|')[1]).sort(), lastP = pds[pds.length - 1];
        for (const d of Object.keys(use)) if (d <= lastP) delete use[d];
        for (const [kk, x] of Object.entries(D.pl)) { const d = kk.split('|')[1]; if (d < t0) continue;
          for (const [a, t] of Object.entries(x.al || {})) { const c = /STS/.test(a) ? null : /^AL/.test(a) ? 'H' : 'F'; if (c && `G:${c}` === k && t > 0) use[d] = (use[d] || 0) + t; } }
      }
      let past = 0;                                                     // 오늘 이전 날짜의 발주 완료분 = 이미 들어온 것 → 오늘 재고에 더함(FH 재고는 입고 자료가 없어서)
      for (const a of P.known || []) if (`${a.plant}:${a.code}` === k) { if (a.date < t0) past += a.t; else arr[a.date] = (arr[a.date] || 0) + a.t; }
      const s0 = (P.stock[k] || 0) + past;
      let st = s0, run = null; const stock = {};
      for (const d of ds) { st += (arr[d] || 0) - (use[d] || 0); stock[d] = st; if (run == null && st < 0) run = d; }
      const tot = Object.values(use).reduce((a, v) => a + v, 0); if (tot < 5) continue;
      const u28 = ds.slice(0, 28).reduce((a, d) => a + (use[d] || 0), 0) / 28;
      const sup = P.suppliers.filter((x) => x.plant === plant && x.code === code).sort((a, b) => a.prio - b.prio)[0];
      const mv = MV[k], needBy = run ? add(run, -SAFE[plant]) : null, dl = mv ? (mv.st === 'ok' ? null : mv.deadline) : (needBy && sup ? ProcCalc.orderDay(add(needBy, -sup.lt), sup.cls) : null);
      const kg = {}; for (const a of P.known || []) if (`${a.plant}:${a.code}` === k) kg[a.date] = (kg[a.date] || 0) + a.t;
      const rows = (P.known || []).filter((a) => `${a.plant}:${a.code}` === k && a.date > today);   // 입고 예정 발주별(업체·발주번호·근거)
      out.push({ k, plant, code, nm: (P.matCode || {})[code] || code, stock0: s0, past, use, arr, stock, run, u28, tot, sup, needBy, dl, rows,
        known: Object.entries(kg).sort().map(([d, t]) => ({ date: d, t })) });
    }
    SUPN = P.supNames || {};
    return out.sort((a, b) => (a.plant < b.plant ? 1 : a.plant > b.plant ? -1 : b.tot - a.tot));
  }
  let SUPN = {};
  const PLN = { G: '도금 FH', C: '컬러 구매' };
  const calAll = (sel = '[data-d]') => document.querySelectorAll(`#s-cal ${sel}, #s-cal2 ${sel}`);
  const ordSum = (k, d) => (D.ord[k][d] || []).reduce((a, x) => a + x[1], 0);
  const useNext = (a, d, n) => { let s = 0; for (let i = 1; i <= n; i++) { const x = D.self[`${a}|${add(d, i)}`]; if (x) s += x.use; } return s; };

  // ---------- 소재 유형 캘린더(2026-10-14 회의): 줄 = 팀 리드타임 표 소재 유형, 칸 = 그날 발주할 양 · 들어올 양 ----------
  // 발주 = 소재 발주 화면과 같은 계산(ui/proccalc.js: 재고·발주 완료분 충당 후 부족분을 27년 배정 비중대로 업체별로 나눔): 업체별 발주 마감일에 놓음, 마감이 지난 몫은 오늘 칸(빨강)
  // 입고 = MES 발주 완료분 입고 예정 + 아직 발주 안 함이 들어와야 할 날(입고 필요일 = 첫 사용일 − 투입 여유)
  const TYPES = { G: ['P-FH', '수입-FH', '동종-FH', 'P-FH(STS)', '외부FH(STS)'], C: ['P-GI', '서림GI', '외부GI', '수입GI', '동종GI', 'P-EG', '외부EG', 'P-CR', '동종AZ', '수입AZ', 'P-MAC', 'P-SUS', '외부SUS', '외부Alu'] };
  const TPL = { G: '도금 소재', C: '컬러 소재' };
  function matPlan(P, MO) {
    let S = null;
    const C = ProcCalc.make(() => ({ D: P, S }));
    S = C.load();
    const J = C.judge(), cls = {}, top = {}, T = {};
    for (const s_ of P.suppliers) { cls[`${s_.plant}:${s_.code}:${s_.sup}`] = s_.cls; const k = `${s_.plant}:${s_.code}`; if (!top[k] || (s_.share || 0) > (top[k].share || 0)) top[k] = s_; }
    const clsOf = (plant, code, sup) => ((P.supTypes || {})[sup] || {})[code] || cls[`${plant}:${code}:${sup}`] || (top[`${plant}:${code}`] || {}).cls || '기타(코드표에 없는 업체)';   // 제조사 코드(발주번호 앞 2자리) × 소재그룹 → 코드조회 소재제조업체의 소재유형
    const ALIAS = { 'P-전기강판': 'P-MAC' };   // 11/17 검토: 공급사 코드표의 P-전기강판(코드 W) = PosMAC3.0: P-MAC 으로 묶음
    const get = (plant, c) => { c = ALIAS[c] || c; return (T[c] = T[c] || { plant, ord: {}, inb: {}, use: {} }); };
    const push = (o, d, e) => (o[d] = o[d] || []).push(e);
    for (const j of J) {                                                 // 생산 투입 = 그 주 소요(첫 사용일~주말에 고르게) × 업체 배정 비중 → 유형별
      if (j.kind === 'pos') continue;
      const el = j.cand.filter(j.specOk), ws = el.reduce((a, x) => a + (+x.share || 0), 0), end = add(j.wk, 6), nd = Math.max(1, diff(end, j.first < j.wk ? j.wk : j.first) + 1);
      for (const x of el) { const t = j.t * (ws > 0 ? (+x.share || 0) / ws : 1 / el.length) / nd; if (t < 0.01) continue; for (let i = 0; i < nd; i++) push(get(j.plant, x.cls || clsOf(j.plant, j.code, x.sup)).use, add(j.first < j.wk ? j.wk : j.first, i), { j, s: x, t, kind: 'use' }); }
    }
    for (const j of J) {
      if (j.kind === 'pos' || j.short < 1) continue;
      for (const x of j.split) {
        if (x.t < 1) continue;
        const R = get(j.plant, x.s.cls || clsOf(j.plant, j.code, x.s.sup)), late = x.dl < today;
        if (!late) push(R.ord, x.dl, { j, x, t: x.t, late });   // 11/10: 마감 지난 몫은 아래 공통 기준(mat_order.late)으로 오늘 칸에: 업체별 계산 합(5,746t)과 소재 관제(4,9xx t)가 달랐음
        push(R.inb, j.needBy < today ? today : j.needBy, { j, x, t: x.t, kind: 'new' });
      }
    }
    const MC = Object.fromEntries((((MO || {}).groups || {}).mats || []).map((m) => [m.key, m.cls]));
    for (const x of UI.lateItems(MO && MO.late)) {            // 마감 지난 부족 = 소재 관제와 같은 값, 그 소재의 발주 유형 줄 오늘 칸
      const ty = x.by === 'spec' ? (x.key === 'G:F' ? '수입-FH' : x.key === 'C:G' ? '서림GI' : MC[x.key]) : MC[x.key];
      if (ty && x.t >= 0.5) push(get(x.plant, ty).ord, today, { t: x.t, late: true, kind: 'mlate', m: x });
    }
    const arrs = [...C.autoArr(), ...S.arr.map((a) => ({ ...a, plant: ProcCalc.plantOf(a.code), t: +a.t || 0 }))];
    for (const a of arrs) {
      // 11/17 검토: 도금 SUS(P-FH(STS))도 발주·입고 대상(02 현황·발주 원장과 같게): 예전엔 임가공으로 빼서 01 소재 탭에만 없었음
      push(get(a.plant, clsOf(a.plant, a.code, a.sup)).inb, a.date, { a, t: a.t, kind: 'arr' });
    }
    const act = (D && D.PO || {}).matAct || {};                            // 지난 날 = MES 실적(발주 원장 발주일 · 입고 원장 실입고일), 사용자 10/21
    for (const k of ['ord', 'inb']) for (const [key, t] of Object.entries(act[k] || {})) {
      const [pl, code, sup, d] = key.split('|');
      if (d >= today || t < 0.05) continue;
      push(get(pl, clsOf(pl, code, sup))[k], d, { t, kind: 'act', a: { code, sup, date: d, t } });
    }
    return { T, J, P, arrs, codeNm: (c) => (P.matCode || {})[c] || c, supNm: (s_) => (s_ ? ((P.supNames || {})[s_.sup] || s_.name || s_.sup) : '-') };
  }
  const sumT = (L) => (L || []).reduce((x, e) => x + e.t, 0);
  const typeList = () => ['G', 'C'].filter((pl) => UI.inScope(pl)).flatMap((pl) => [...TYPES[pl], ...Object.keys(MP.T).filter((c) => MP.T[c].plant === pl && !TYPES[pl].includes(c))].filter((c) => MP.T[c] && MP.T[c].plant === pl).map((c) => [pl, c]));
  function weekBox() {
    if (!MP) { $('s-mcal').innerHTML = '<p class="small">소재 발주 자료가 없습니다.</p>'; return; }
    const w0 = mondayOf(today), w1 = add(w0, 6);
    const rows = typeList().map(([pl, c]) => { const R = MP.T[c]; let t = 0, late = 0; for (const [d, L] of Object.entries(R.ord)) if (d >= w0 && d <= w1) { t += sumT(L); late += sumT(L.filter((e) => e.late)); } return { pl, c, t, late }; }).filter((r) => r.t >= 1);
    const tot = rows.reduce((x, r) => x + r.t, 0);
    $('s-mcal').innerHTML = `<div class="wkbox"><div class="wkh">이번 주 발주 <small>${md(w0)}~${md(w1)} · 소재 유형별 합계(발주 지연 포함)</small> <b>${n0(tot)}t</b></div>
      <div class="wkl">${rows.map((r) => `<button type="button" class="wkc" data-c="${esc(r.c)}" data-d="${today}"><span>${esc(r.c)}</span><b>${n0(r.t)}t</b>${r.late >= 1 ? `<small class="neg" title="발주 지연 = 원래 발주 마감이 지난 부족량(오늘 발주해도 필요일보다 늦게 들어옴)">발주 지연 ${n0(r.late)}t</small>` : ''}</button>`).join('') || '<span class="muted">이번 주 발주할 소재 없음</span>'}</div></div>`;
    $('s-mcal').querySelectorAll('.wkc').forEach((b) => b.onclick = () => typeDetail(b.dataset.c, null, 'ord'));
  }
  const MK = [['ord', '발주', 'm-ord'], ['inb', '입고', 'm-inb'], ['use', '생산 투입', 'm-use']];
  // 소재 캘린더(소재 관제): 11/13 사용자 '생긴 걸 똑같이(01 과)': 표 모양 = 01 일별 가동계획(ui/optable.js·css: 머리 2줄(날짜/요일)·왼쪽 두 칸(소재·구분) 연두·
  //   소재마다 발주·입고·생산 투입 세 줄 + 굵은 묶음 선·지난 날 덮개·오늘 틀·범례 아래). 숫자 색 = 발주 주황 · 입고 초록 · 마감 지남 빨강(01 소재 캘린더와 같게)
  function typeCal(ds) {
    if (!MP) { $('s-cal3').innerHTML = ''; return; }
    let h = '', last = '';
    for (const [pl, c] of typeList()) {
      const R = MP.T[c];
      if (!ds.some((d) => MK.some(([k]) => sumT(R[k][d]) >= 0.5))) continue;   // 이 달에 발주·입고·투입이 모두 없는 유형은 숨김
      if (pl !== last) { h += `<tr class="sec" data-dom="${pl}"><th colspan="34">${TPL[pl]}</th></tr>`; last = pl; }
      MK.forEach(([k, nm, cl], ri) => {
        let s_ = 0;
        h += `<tr class="${cl}${ri === 2 ? ' le' : ''}">${ri === 0 ? `<th class="c0 le" rowspan="3">${esc(c)}</th>` : ''}<th class="c1 ${cl}">${nm}</th>${ds.map((d) => {
          const L = R[k][d] || [], t = sumT(L); s_ += t;
          if (t < 0.5) return '<td></td>';
          const lt = sumT(L.filter((e) => e.late)), late = lt >= 0.5 && lt >= t * 0.5, nw = L.some((e) => e.kind === 'new');   // 마감 지난 몫이 절반 넘으면 빨강(01 소재 달력과 같은 규칙, 11/17): 이 표는 칸이 좁아 지연 양은 툴팁·'발주할 소재' 상자로
          const isAct = L.every((e) => e.kind === 'act');
          const tip = isAct ? `${md(d)} ${c} ${k === 'ord' ? '발주' : '입고'} 실적 ${n0(t)}t (MES)` : k === 'ord' ? `${md(d)} ${c} 발주 ${n0(t)}t${lt >= 0.5 ? `: 그중 발주 지연 ${n0(lt)}t` : ''}` : k === 'inb' ? `${md(d)} ${c} 입고 ${n0(t)}t (발주 완료분 ${n0(sumT(L.filter((e) => e.kind === 'arr')))}t · 아직 발주 안 함 ${n0(sumT(L.filter((e) => e.kind === 'new')))}t)` : `${md(d)} ${c} 생산 투입 ${n0(t)}t`;
          return `<td data-c="${esc(c)}" data-k="${k}" data-d="${d}" class="v${late ? ' late' : ''}${isAct ? ' act' : ''}${k === 'inb' && nw ? ' nw' : ''}${t >= 9999.5 ? ' w5' : ''}" title="${esc(tip)}">${n0(t)}</td>`;
        }).join('')}<td class="tot">${s_ >= 0.5 ? n0(s_) : ''}</td></tr>`;
      });
    }
    const ti = ds.indexOf(today), np = ds.filter((d) => d < today).length;
    $('s-cal3').innerHTML = OPT.wrap(OPT.pad31(OPT.head(ds, today, '', '', ti) + '<tbody>' + h, ds.length) + '</tbody>', np, ti, 'tcal')
      + OPT.lg([['o-ord', '발주: 업체별 발주 마감일'], ['o-late', '발주 지연(오늘 칸에 모음)'], ['o-inb', '입고: 발주 완료분 입고 예정'], ['o-nw', '입고: 미발주분 입고 필요일'], ['o-use', '생산 투입'], np && ['pst', '지난 날'], ['sep'], ti >= 0 && ['tdy', '오늘']]);
    $('s-cal3').querySelectorAll('td[data-c]').forEach((el) => el.onclick = () => typeDetail(el.dataset.c, el.dataset.d, el.dataset.k));
  }
  // 소재 유형 칸 상세: 어떤 소재(코드)를 어느 업체에 얼마: 언제 들어와 언제 쓰고, 무엇을 만드는지(역으로 생산·용도)
  // 발주 → 어느 판매그룹·목적지를 위한 것인지(10/29 사용자): 판매그룹 → 목적지별 톤, 펼치면 계약별
  const pdtNm = (p) => (p ? String(p).split(' ').slice(1).join(' ') || String(p) : '');   // 'CGT PGS (폴리에스테르)' → 'PGS (폴리에스테르)'
  function forWhom(pos) {
    const GNx = (g) => String(g || '').replace(/(판매)?그룹$/, '').replace(/^자동차강판$/, '자동차').replace(/^도금판매$/, '도금국내').replace(/^부원료$/, '부자재') || '기타';   // 11/18: 원장 그룹명 → 화면 이름(docs/32)
    const L = (pos || []).map((p) => FHP && FHP.po[p]).filter(Boolean).map((r) => { const r2 = r.slice(); r2[2] = GNx(r[2]); return r2; });
    if (!L.length) return '';
    const G = {};
    const dk = (dst, exp, cus) => dst || (exp ? '수출(목적지 미확인)' : cus ? `국내 ${cus}` : '국내');   // 11/11: 내수는 목적지 코드가 없는 게 보통 → 고객사로
    L.forEach(([con, t, g, dst, cus, exp]) => { const x = (G[g] = G[g] || { t: 0, d: {} }); x.t += t; const k = dk(dst, exp, cus); x.d[k] = (x.d[k] || 0) + t; });
    const sum = Object.entries(G).sort((a, b) => b[1].t - a[1].t).map(([g, x]) => `<div class="fw"><b>${esc(g)}</b> ${n0(x.t)}t <span class="muted">— ${Object.entries(x.d).sort((a, b) => b[1] - a[1]).map(([dd, t]) => `${esc(dd)} ${n0(t)}`).join(' · ')}</span></div>`).join('');
    const det = L.length > 1 ? `<details class="fwd"><summary>계약 ${L.length}건 보기</summary><table class="t fwt"><tbody>${L.sort((a, b) => (G[b[2]].t - G[a[2]].t) || dk(a[3], a[5], a[4]).localeCompare(dk(b[3], b[5], b[4])) || b[1] - a[1]).map(([con, t, g, dst, cus, exp, need, usg, ns, pdt]) => `<tr><td class="l nw">${esc(con || '-')}</td><td class="l">${esc(g)}${pdt || usg ? ` <small class="muted">${[pdtNm(pdt), usg].filter(Boolean).map(esc).join(' · ')}</small>` : ''}</td><td class="l">${esc(cus || '')}${cus ? ' → ' : ''}${esc(dk(dst, exp))}</td><td>${n0(t)}t</td><td class="nw">${need ? `${ns || (exp ? '입항' : '납기')} ${md(need)}` : ''}</td></tr>`).join('')}</tbody></table></details>`
      : (() => { const [con, , , , cus, exp, need, usg, ns, pdt] = L[0]; return `<div class="muted">${esc(con || '')}${pdt ? ` · ${esc(pdtNm(pdt))}` : ''}${usg ? ` · ${esc(usg)}` : ''}${cus ? ` · ${esc(cus)}` : ''}${need ? ` · ${ns || (exp ? '입항' : '납기')} ${md(need)}` : ''}</div>`; })();
    return sum + det;
  }
  const WIN = { '수입-FH': [10, 20], '수입AZ': [10, 20], '수입GI': [10, 20], '서림GI': [1, 10], '동종AZ': [10, 15], '동종GI': [10, 15], 'P-MAC': [1, 5] };
  const nextOrd = (cls) => { const w = WIN[cls], dy = +today.slice(8, 10); if (w) return dy < w[0] ? today.slice(0, 8) + String(w[0]).padStart(2, '0') : dy <= w[1] ? today : add(add(today.slice(0, 8) + '01', 32).slice(0, 8) + '01', w[0] - 1);
    const t = /^P-FH/.test(cls || '') ? 1 : 0, wd = (new Date(today + 'T00:00:00').getDay() + 6) % 7; return add(today, (t - wd + 7) % 7); };
  /* 12/23 사용자 '입고 필요일이 27일인데 예상 입고일이 2/2이면 의미없는 거 아냐': 발주 마감이 지난 몫은 발주가 아니라 소재 부족 → 지금 발주하면 언제 들어오나(배정 업체 중 가장 빠른 곳) */
  const lateEta = (m) => { const SL = MP && MP.P ? MP.P.suppliers.filter((x) => x.plant === m.plant && x.code === String(m.key).split(':')[1] && (x.share || 0) > 0) : [];
    const o = [...new Set(SL.map((x) => x.cls))].map((c) => { const od = nextOrd(c); return { c, od, eta: add(od, Math.max(...SL.filter((x) => x.cls === c).map((x) => +x.lt || 0))) }; }).sort((a, b) => a.eta.localeCompare(b.eta))[0]; return o || null; };
  function typeDetail(c, d, k) {
    const R = MP.T[c]; if (!R) return;
    const w0 = mondayOf(today), inRange = (x) => (d ? x === d : x >= w0 && x <= add(w0, 6));
    const L = Object.entries(R[k]).filter(([x]) => inRange(x)).flatMap(([x, es]) => es.map((e) => ({ d: x, ...e })));
    const when = d ? `${md(d)}(${WD[wd(d)]})` : `이번 주(${md(w0)}~${md(add(w0, 6))})`;
    const etaPO = (pos) => { const S = new Set(pos || []), ds = []; Object.entries(R.inb || {}).forEach(([x, es]) => es.forEach((e) => { if (e.kind === 'arr' && e.a && S.has(e.a.po)) ds.push(x); })); ds.sort(); return ds.length ? md(ds[0]) + (ds[ds.length - 1] !== ds[0] ? `~${md(ds[ds.length - 1])}` : '') : '<span class="muted">–</span>'; };   // 11/13 사용자 '입고 필요일 앞에 예상 입고일'
    const openPO = (pos) => { const S = new Set(pos || []); let t = 0, d0 = null; Object.entries(R.inb || {}).forEach(([x, es]) => es.forEach((e) => { if (e.kind === 'arr' && e.a && S.has(e.a.po)) { t += e.t; if (!d0 || x < d0) d0 = x; } })); return { t, d0 }; };   // 11/17 검토: 같은 날 발주 중 입고 전 톤(MES 발주 − 입고)
    const useTxt = (j) => j.use.slice().sort((a, b) => b[3] - a[3]).slice(0, 4).map((r) => `${/^(도금|컬러)$/.test(r[0]) ? '' : esc(r[0]) + ' '}${esc(r[1])} ${esc(r[2])} ${n0(r[3])}t`).join(' · ');   // 11/17 검토 '도금 도금수출': 공장 이름은 빼고 판매그룹부터
    const rows = L.sort((a, b) => b.t - a.t).map((e) => {
      if (e.kind === 'use') { const j = e.j; return `<tr><td class="l"><b>${esc(MP.codeNm(j.code))}</b></td><td class="l">${esc(MP.supNm(e.s))} <small class="muted">배정 ${Math.round((e.s.share || 0) * 100)}%</small></td><td>${n0(e.t)}</td><td>-</td><td>생산 투입</td><td>-</td><td>-</td><td class="l small wfor">${useTxt(j)}</td></tr>`; }
      if (e.kind === 'act') { const a = e.a; return `<tr><td class="l"><b>${esc(MP.codeNm(a.code))}</b></td><td class="l">${esc((MP.P.supNames || {})[a.sup] || a.sup || '-')}</td><td>${n0(e.t)}</td><td>${k === 'ord' ? `<span class="muted">${md(e.d)} 발주함</span>` : '-'}</td><td>${k === 'ord' ? ((o) => { const pos = (FHP && FHP.ord[`${R.plant}|${a.code}|${a.sup}|${e.d}`]) || [], neg = R.plant === 'G' && a.code === 'N' ? null : negDay(`${R.plant}:${a.code}`); if (!pos.length) return '<b>발주 완료</b> <small class="muted">MES</small>'; if (o.t < 0.5) return '<b>발주 완료</b> · 전량 입고 <small class="muted">MES</small>'; return `<b>발주 완료</b> · ${e.t - o.t >= 0.5 ? `${n0(e.t - o.t)}t 입고 · ` : ''}${n0(o.t)}t 입고 예정${neg && o.d0 && neg < o.d0 ? ` · <span class="neg">입고 지연: ${md(neg)}부터 부족</span>` : ''}`; })(openPO((FHP && FHP.ord[`${R.plant}|${a.code}|${a.sup}|${e.d}`]) || [])) : '<b>입고 완료</b> <small class="muted">MES</small>'}</td><td>${k === 'ord' ? etaPO((FHP && FHP.ord[`${R.plant}|${a.code}|${a.sup}|${e.d}`]) || []) : md(e.d)}</td><td>${k === 'ord' ? (() => { const ns = ((FHP && FHP.ord[`${R.plant}|${a.code}|${a.sup}|${e.d}`]) || []).map((p_) => FHP.po[p_] && FHP.po[p_][6]).filter((d) => /^20[23]\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d || '')).sort(); return ns.length ? md(ns[0]) + (ns.length > 1 && ns[ns.length - 1] !== ns[0] ? `~${md(ns[ns.length - 1])}` : '') : '<span class="muted">미정</span>'; })() : '<span class="muted">–</span>'}</td><td class="l small wfor">${k === 'ord' && FHP ? forWhom(FHP.ord[`${R.plant}|${a.code}|${a.sup}|${e.d}`]) : ''}</td></tr>`; }
      if (e.kind === 'mlate') {   // 11/17 사용자 '17일에 발주해야 되는 거 아냐? 왜 9/20이 나와': 원래 마감이 지났으면 할 일 = 오늘 발주 → 발주 마감 칸 = 오늘, 예상 입고일 = 오늘 + (필요일 − 원래 마감), 사양마다 한 줄
        const m = e.m, dd = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
        const nz = (v) => String(v || '').replace(/[-\s]/g, ''), SL = MP && MP.P ? MP.P.suppliers.filter((x) => x.plant === m.plant && x.code === String(m.key).split(':')[1] && (x.share || 0) > 0) : [];   // 예상 입고일 = 오늘 + 업체 리드타임(27년 배정 업체: 사양 업체 이름이 맞으면 그 업체, 아니면 배정 비중 큰 업체)
        const ltOf = (sup) => { const k = nz(String(sup).split(' ').slice(0, 2).join('')), h = SL.filter((x) => k && (nz(x.cls) === k || k.startsWith(nz(x.cls)))); const L = (h.length ? h : SL).slice().sort((x, y) => (y.share || 0) - (x.share || 0)); return L.length && L[0].lt != null ? +L[0].lt : null; };
        const L_ = m.by === 'spec' && m.sizes && m.sizes.length ? m.sizes.map((z) => ({ sup: `${z[0]} ${z[1]}`, t: z[2], need: z[3], dl: z[4] })) : [{ sup: '-', t: e.t, need: m.first, dl: m.deadline }];
        // 11/17 사용자 '오늘인데 왜 발주 지연? 입고 필요 12월인데 예상 입고 1월이면 필요 있나': 할 일 = 발주 필요. 업체마다(두께 범위 맞는 곳) 다음 발주일 + 리드타임 → 필요일에 대는 업체 중 가장 늦게 내도 되는 곳 / 없으면 가장 빠른 곳
        const CLS = [...new Set(SL.map((x) => x.cls))].map((c) => { const xs = SL.filter((x) => x.cls === c); return { c, lt: Math.max(...xs.map((x) => +x.lt || 0)), thk: xs.map((x) => x.thk).filter(Boolean) }; });
        const thkOk = (C_, sz) => { const t = parseFloat(String(sz).split('×')[0]); return !C_.thk.length || isNaN(t) || C_.thk.some((r) => t >= r[0] - 0.005 && t <= r[1] + 0.005); };
        return L_.sort((a, b) => (a.need || '').localeCompare(b.need || '')).map((z, i) => {
          const asg = String(z.sup).split(' ').slice(0, 2).join(' '), size = String(z.sup).split(' ').slice(2).join(' ');
          const opts = CLS.filter((C_) => thkOk(C_, size)).map((C_) => { const od = nextOrd(C_.c); return { c: C_.c, od, eta: add(od, C_.lt), asg: nz(C_.c) === nz(asg) }; });
          const own = opts.find((o) => o.asg) || opts.slice().sort((a, b) => a.eta.localeCompare(b.eta))[0];   // 배정 업체(운영안 소재) 기준으로 보여 주고, 늦으면 다른 업체·생산 조정을 비고에
          const alt = own && z.need && own.eta > z.need ? opts.filter((o) => o !== own && o.eta <= z.need).sort((a, b) => a.eta.localeCompare(b.eta))[0] : null;
          const gap = own && z.need ? dd(own.eta, z.need) : 0, plan = m.by === 'spec';   // spec = 컬러 계획재(재고 보충) 사양: 납기 없음
          const tip = opts.map((o) => `${o.c}: ${md(o.od)} 발주 → ${md(o.eta)} 입고`).join(' · ') + (z.dl ? ` · 원래 발주 마감 ${md(z.dl)}` : '') + (plan ? ' · 컬러 계획재(재고 보충) 생산용' : '');
          const later = plan ? `계획재 생산을 ${md(own && own.eta)} 뒤로` : '생산 날짜 조정';
          const note = !own ? '-' : gap <= 0 ? '필요일 안에 입고' : `<span class="neg">${gap}일 지연</span> → ${alt ? `${esc(alt.c)}로 바꾸면 <b class="dt">${md(alt.eta)}</b> 입고 · 아니면 ${later}` : later}`;
          return `<tr title="${esc(tip)}"><td class="l">${i ? '' : `<b>${esc(m.name)}</b>${plan ? ' <small class="muted">계획재</small>' : ''}`}</td><td class="l">${esc(own ? own.c : asg)} ${esc(size)}</td><td>${n0(z.t)}</td><td>${own ? `<small class="muted">지금 발주 시</small> ${md(own.od)}` : '-'}</td><td><span class="neg">${gap > 0 ? '소재 부족' : '발주 필요'}</span></td><td>${own ? `<span class="${gap > 0 ? 'neg' : ''}">${md(own.eta)}</span>` : '-'}</td><td>${z.need ? `<b class="dt">${md(z.need)}</b>` : '-'}</td><td class="small wfor" style="min-width:250px">${note}</td></tr>`;
        }).join('');
      }
      if (e.kind === 'arr') { const a = e.a; return `<tr><td class="l"><b>${esc(MP.codeNm(a.code))}</b></td><td class="l">${esc((MP.P.supNames || {})[a.sup] || a.sup || '-')}</td><td>${n0(e.t)}</td><td title="${esc(a.po || '')}">${a.ord ? md(a.ord) : ordDay(a) || '-'}</td><td>${((neg) => (neg && neg < e.d && !(a.plant === 'G' && a.code === 'N') ? `<span class="neg" title="이 입고 전에 재고가 부족해짐(추가 발주 없음 가정)">입고 지연: ${md(neg)}부터 부족</span>` : '<span class="pos">입고 예정(발주 완료)</span>'))(negDay(`${a.plant}:${a.code}`))}</td><td>${md(e.d)}</td><td>-</td><td class="l small wfor">${forWhom([a.po]) || esc(a.note || '')}</td></tr>`; }
      const j = e.j, x = e.x;
      // 11/17 검토: 상태 칸 = 할 일(발주 마감 칸과 같은 날짜 반복 안 함) · 마감이 지났으면 01 소재 발주 상세(mlate)와 같게 '발주 필요' + 마감 칸 = 오늘
      const lateO = !!(x.dl && x.dl < today), dl0 = lateO ? today : x.dl;
      const st = k === 'ord' ? `<span class="${lateO || dl0 === today ? 'neg' : ''}">발주 필요</span>` : (j.needBy < today ? '<span class="neg">발주 지연</span>' : '미발주');
      return `<tr><td class="l"><b>${esc(MP.codeNm(j.code))}</b>${j.thk ? ` <small class="muted">${j.thk[0]}~${j.thk[1]}mm</small>` : ''}</td><td class="l">${esc(MP.supNm(x.s))} <small class="muted">LT ${x.s.lt}일</small></td><td>${n0(e.t)}</td><td>${dl0 ? `<b class="${dl0 === today ? 'neg' : ''}">${md(dl0)}${dl0 === today ? '(오늘)' : ''}</b>` : '-'}</td><td>${st}</td><td>${(() => { const eta = add(x.dl && x.dl > today ? x.dl : today, x.s.lt || 0); return eta > j.needBy ? `<span class="neg">${md(eta)}</span>` : md(eta); })()}</td><td>${md(j.needBy)}</td><td class="l small wfor">${useTxt(j)}</td></tr>`;
    }).join('');
    $('s-det2').innerHTML = `<div class="dethd m"><span>${esc(c)} ${k === 'ord' ? '발주' : k === 'inb' ? '입고' : '생산 투입'} · ${when}</span><button type="button" class="det-x noprint" data-close="1">닫기 ✕</button></div>
      <section class="card wide"><div class="scroll"><table class="t mt"><thead><tr><th class="l">소재</th><th class="l">업체</th><th>톤</th><th>발주일</th><th>상태</th><th>예상 입고일</th><th>입고 필요일</th><th class="l" title="판매그룹 → 목적지 · 톤 (발주 실적·입고 예정 = 발주에 걸린 계약 / 새로 낼 발주 = 그 주 생산 계획 용도)">무엇을 위해</th></tr></thead><tbody>${rows || '<tr><td colspan="8">없음</td></tr>'}</tbody>
      <tfoot><tr><td class="l"><b>합계</b></td><td></td><td><b>${n0(sumT(L))}</b></td><td colspan="5"></td></tr></tfoot></table></div>
      </section>`;
    $('s-det2').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- 차트 공통(2026-10-21 사용자: 막대그래프 다시: 한 색조 단계·2px 칸 사이·4px 둥근 끝·가는 격자·글자 안 늘어남) ----------
  const kf = (v) => (Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1)}k` : String(Math.round(v)));   // 천 단위 줄임 = 소문자 k(UI.tick 과 같게)
  // 세로 막대: cats = [{ name, a(진한 칸), b(옅은 칸), plan(높이 기준: 모자라는 몫은 회색 트랙), cap(위 숫자 HTML), sub(아래 작은 글), neg(sub 빨강), tip }]
  // 세로 막대(사용자 10/21: 막대 위 숫자 두 줄이 아마추어 같음): 막대 위엔 달성률 하나, 계획은 가로 표시선, 숫자는 막대 아래 정렬된 표(행 = labels)
  function colChart(cats, vh = 180, labels = ['실적', '계획', '남은 계획']) {
    const mx = Math.max(1, ...cats.map((c) => Math.max(c.plan || 0, (c.a || 0) + (c.b || 0)))), sc = UI.scale(mx * 1.15, 0), P = (v) => (v / sc.hi * 100).toFixed(2);
    const y = sc.ticks.map((t) => `<span style="bottom:${P(t)}%">${kf(t)}</span>`).join(''), gl = sc.ticks.filter((t) => t > 0).map((t) => `<i class="gl" style="bottom:${P(t)}%"></i>`).join('');
    const col = (c) => { const a = c.a || 0, b = c.b || 0, top = a + b, pl = c.plan || 0;
      const seg = [[a, 'a'], [b, 'b']].filter(([v]) => v > Math.max(top, pl) * 0.004).map(([v, k]) => `<i class="${k}" style="flex:${v} 0 0"></i>`).join('');
      const pc = c.pc !== undefined ? c.pc : (pl ? Math.round(top / pl * 100) : null);
      return `<div class="vz-c" title="${esc(c.tip || '')}"><div class="vz-st" style="height:${P(top)}%">${seg}</div>${pl ? `<em class="vz-pl" style="bottom:${P(pl)}%"></em>` : ''}`
        + `<div class="vz-cap${c.neg || c.lag ? ' neg' : ''}" style="bottom:${P(Math.max(top, pl))}%">${pc == null ? esc(c.cap || '') : pc + '%'}</div></div>`; };
    const tbl = labels.map((lb, i) => `<div class="vz-r"><span class="vz-rl">${lb}</span><div class="vz-rv">${cats.map((c) => { const v = (c.vals || [])[i]; return `<span class="${i === labels.length - 1 && c.neg ? 'neg' : ''}${i === 0 ? ' b' : ''}">${v == null ? '-' : n0(v)}</span>`; }).join('')}</div></div>`).join('');
    return `<div class="vz-col" style="--vh:${vh}px"><div class="vz-y">${y}</div><div class="vz-plot">${gl}${cats.map(col).join('')}</div>`
      + `<div class="vz-x">${cats.map((c) => `<div><b>${esc(c.name)}</b></div>`).join('')}</div></div><div class="vz-tbl">${tbl}</div>`;
  }
  const vzLegend = (items) => `<div class="vz-lg">${items.map(([k, t]) => `<span><i class="${k}"></i>${t}</span>`).join('')}</div>`;

  // ---------- 캘린더 ----------
  const V2 = () => !!(window.UI && UI.v2);                               // 새 양식 미리보기(?ui=v2): 표 구성만 바꿈, 계산은 같음
  // 판매그룹 일 출하: 지난 날 = MES 출하 실적, 앞날 = 계획 출고(재고 롤링과 같은 값: 국내·컬러는 날마다 고르게, 이번 달은 속보 월차 − 실적, 사용자 10/21)
  function gshipF(g, d) {
    const SD = (D.PO || {}).shipDay, OD = D.V.outDay || {}, RO = ((D.PO || {}).stockRoll || {});
    if (SD && SD.asOf && d <= SD.asOf) return { t: ((SD.g || {})[g] || {})[d] || 0, act: true };
    if (RO.out && RO.out[g]) { const v = RO.out[g][diff(d, RO.d0)]; return { t: v || 0, act: false }; }
    const i = diff(d, D.days[0]); const v = (OD[g] || [])[i]; return { t: v || 0, act: false };
  }
  function tabs() {
    $('s-mon').innerHTML = (D.matMonths || D.months).filter((m) => m >= today.slice(0, 7)).map(   // 11/13: 달 탭 = 이번 달부터(지난달 빼기, 01 계획과 같게)
      (m) => `<button type="button" data-m="${m}" aria-pressed="${m === mon}">${+m.slice(5)}월</button>`).join('');
    $('s-mon').querySelectorAll('button').forEach((b) => b.onclick = () => { mon = b.dataset.m; tabs(); if (!D.months.includes(mon)) { cal(); return; } progress(); cal(); if (PAGE === 'matcal') monthSum(); });
  }
  // 11/12 사용자 '1월껀 왜 없지': 통합 계획(가동·자가재)은 12/31까지지만 소재 수요(procure: 도금 = 일별 계획 ~2/28, 컬러 = 월 소재량)·MES 발주 완료분은 그 너머도 있음
  // → 계획 > 소재(gyehoek)만 이번 달 + 2달까지 소재 달을 늘림(가동 캘린더 등 다른 화면은 그대로). 늘린 달은 소재 유형 캘린더만 그림
  function matExtend(P) {
    if (PAGE !== 'gyehoek' || !P) return;
    const last = (P.units || []).reduce((a, u) => Object.keys(u.days || {}).reduce((x, d) => (d > x ? d : x), a), '');
    const mAdd = (m, k) => { const x = new Date(m + '-01T00:00:00'); x.setMonth(x.getMonth() + k); return x.toLocaleDateString('sv-SE').slice(0, 7); };
    const lim = mAdd(today.slice(0, 7), 2), ms = [...D.months], ds = [...D.days];
    for (let m = mAdd(ms[ms.length - 1], 1); m <= lim && m <= last.slice(0, 7); m = mAdd(m, 1)) { ms.push(m); for (let d = m + '-01'; d.slice(0, 7) === m; d = add(d, 1)) ds.push(d); }
    D.matMonths = ms; D.matDays = ds;
  }
  const kt = (v) => { const a = Math.abs(v) / 1000; return (v < -0.5 ? '−' : '') + (a >= 1 ? a.toFixed(1) : a.toFixed(2)); };   // 재고 표 천t(사용자 10/21: 5자리 넘침 → 한 달 한 화면 유지)
  function cal() {
    if (!D.months.includes(mon)) {                                       // 통합 계획 너머 달(matExtend): 소재 유형 캘린더만
      const ds = (D.matDays || []).filter((d) => d.slice(0, 7) === mon);
      typeCal(ds);
      return;
    }
    const ds = D.days.filter((d) => d.slice(0, 7) === mon);
    const H = { a: '', b: '' }; let tg = 'a';
    const sec = (t, dom) => { H[tg] += `<tr class="sec" data-dom="${dom}"><th colspan="34">${t}</th></tr>`; };   // 11/13: 아래 재고 표도 01 표 모양(OPT)
    const row = (lb, cell, tot, cls = '') => { let s = 0, h = ''; h += `<tr class="${cls} le"><th class="c0" colspan="2">${lb}</th>`; ds.forEach((d) => { const c = cell(d); s += c.n || 0; h += `<td data-d="${d}" data-l="${esc(lb.replace(/<[^>]+>/g, ' ').trim())}" class="${c.c || ''}"${c.tip ? ` title="${esc(c.tip)}"` : ''}>${c.x == null ? '' : c.x}</td>`; }); h += `<td class="tot">${tot === false ? '' : n0(tot != null ? tot : s)}</td></tr>`; H[tg] += h; };
    const gship = gshipF;
    const NM = { G수출: '도금수출', G국내: '도금국내', G자동차: '자동차', G자가재: '자가재(→ 컬러 소재)', C수출: '컬러수출', C건재: '컬러건재', C수요: '수요개발' };
    // 2026-10-21 사용자: 가동 캘린더 = 가동 현황 캘린더를 라인별로만: 라인마다 생산(t)·휴지(h), M/C 날 노랑, 종일 정지는 블록. 출하·재고는 아래 따로(s-ship)
    const KN = { plan: '계획휴지', sd: 'S/D', repair: '수리', clean: '청소', test: '시험', sample: '샘플', jr: '정기수리', color: '색상교체·청소', roll: '폭·롤 전환', etc: '기타 정지', gap: '기록 없는 정지(TEST 등)' }, HARD = ['plan', 'sd', 'repair', 'jr'];
    const dEnd = ds[ds.length - 1], dNow = ds.includes(today) ? today : null;
    const dn = {};                                                       // 라인|날짜 → [[종류, 분]]
    for (const [d, l, k, mn] of D.W.colorDown || []) if (d.slice(0, 7) === mon) (dn[`${l}|${d}`] = dn[`${l}|${d}`] || []).push([k, mn]);
    const dnPlan = Object.assign({}, dn);                                // 휴지계획(실적으로 덮기 전): 생산 없는 날 이유 찾기용
    const DA = D.downAct;                                                // 지난 날 컬러 = MES 실제 휴지(휴지계획 아님, 사용자 10/21): 종일 기록 없고 계획이 S/D·수리면 계획 이름 유지
    if (DA && DA.days) for (const d of ds) { if (d > DA.asOf) break; for (const l of ['1CCL', '2CCL', '3CCL', '4CCL']) { const k = `${l}|${d}`, act = (DA.days[d] || {})[l] || [], gap = act.filter((x) => x[0] === 'gap').reduce((a, x) => a + x[1], 0), plan = (dn[k] || []).filter((x) => HARD.includes(x[0]));
      if (gap >= 1439 && plan.length) dn[k] = plan; else if (act.length) dn[k] = act.map((x) => [x[0], x[1]]); else delete dn[k]; } }
    for (const l of ['1CGL', '2CGL']) for (const d of ds) { const x = D.pl[`${l}|${d}`]; if (!x) continue; const L_ = [];
      if (x.bo > 0.5) L_.push([/정기수리/.test(x.ev) ? 'jr' : 'plan', x.bo]); if (/M\/C/.test(x.ev) && x.mcd > 0.5) L_.push(['mc', x.mcd]); if (L_.length) dn[`${l}|${d}`] = L_; }
    const full = (l, d) => (dn[`${l}|${d}`] || []).filter((x) => HARD.includes(x[0])).reduce((a, x) => a + x[1], 0) >= 1439;
    const dTxt = (l, d) => (dn[`${l}|${d}`] || []).map((x) => `${x[0] === 'mc' ? 'M/C' : KN[x[0]]} ${n0(x[1])}분`).join(', ');
    // 2026-10-21 사용자: 도금/컬러 구분 + 색 줄이기: 색은 강종(AL·AZ·MAC 막대)·M/C·종일 정지만, 숫자 칸은 무채색
    const kindOf = (l, d) => { const k0 = (dn[`${l}|${d}`] || []).filter((x) => HARD.includes(x[0])).sort((a, b) => b[1] - a[1])[0]; return k0 ? k0[0] : 'plan'; };
    const runsOf = (l) => { const rs = [];                               // [시작, 끝, 종류]: 종류가 바뀌면 다른 칸(휴지·수리 구분, 10/22 사용자)
      const src = /CGL$/.test(l) ? D.pl : D.co;                         // 생산 없는 날도 이유를 붙여 합침(10/22 사용자: 왜 생산 없는지 · 붙은 휴지와 왜 따로냐)
      const K = ds.map((d) => { const x = src[`${l}|${d}`];
        if (full(l, d)) return [kindOf(l, d), 0];
        if ((x && (x.t || 0) >= 0.5) || (x && /M\/C/.test(x.ev || ''))) return [null, 0];
        const pk = (dnPlan[`${l}|${d}`] || []).filter((y) => HARD.includes(y[0])).sort((a, b) => b[1] - a[1])[0];
        if (pk) return [pk[0], 1];                                       // 그날 휴지계획(계획휴지·S/D·수리)
        const past = DA && DA.asOf && d <= DA.asOf;
        return [past ? 'plan' : 'idle', past ? 2 : 3]; });               // 2 = 지난 날 실적 없음(MES 사유 기록 없음) → 휴지, 3 = 앞날 계획 물량 없음
      const hard = (k) => k[0] && k[0] !== 'idle' && k[1] !== 2;
      for (let i = 1; i < K.length; i++) if (K[i][1] >= 2 && hard(K[i - 1])) K[i] = [K[i - 1][0], 1];     // 바로 앞 휴지·수리에 붙임(이어진 날까지)
      for (let i = K.length - 2; i >= 0; i--) if (K[i][1] >= 2 && hard(K[i + 1])) K[i] = [K[i + 1][0], 1];  // 바로 뒤 휴지·수리에 붙임
      for (let i = 1; i < K.length; i++) if (K[i][1] === 3 && K[i - 1][0] === 'plan') K[i] = ['plan', 2];   // 실적 없는 휴지에 이어지는 앞날(계획 물량 없음) = 휴지가 이어지는 것
      ds.forEach((d, i) => { const kk = K[i][0]; if (!kk) return;
        const r = rs[rs.length - 1]; if (r && r[1] === i - 1 && r[2] === kk) r[1] = i; else rs.push([i, i, kk]); }); return rs; };
    const SHN = { plan: '휴지', sd: 'S/D', repair: '수리', jr: '정기수리' };            // 01 과 같은 이름 '휴지 (19일)'
    const isMC = (x) => x && /M\/C/.test(x.ev || '');
    const CGM = { 가전수출: 'C수출', 가전내수: 'C수출', 건재수출: 'C수출', 계획재: 'C건재', 주문재: 'C건재', 수요개발: 'C수요' }, CGN = { C수출: '컬러수출', C건재: '컬러건재', C수요: '수요개발' };
    const cMix = (x) => { const a = {}; for (const [g, t] of Object.entries(x.g || {})) { const k = CGN[CGM[g] || g] || g; a[k] = (a[k] || 0) + t; } return Object.entries(a).sort((p, q) => q[1] - p[1]).filter(([, t]) => t >= 0.5).map(([k, t]) => `${k} ${n0(t)}t`).join(' · '); };
    const CK = { sd: 'S/D', repair: '수리', clean: '청소' }, cdx = {};                // 01 과 같게: 컬러 부분 정지(하루 안) = 둘째 줄 노랑 칸 이름
    for (const [d, l, k, mn] of D.W.colorDown || []) if (d.slice(0, 7) === mon) { const z = (cdx[`${l}|${d}`] = cdx[`${l}|${d}`] || {}); z[k] = (z[k] || 0) + mn; }
    const RUN = {}; for (const l of ['1CGL', '2CGL', '1CCL', '2CCL', '3CCL', '4CCL']) RUN[l] = runsOf(l).filter((r) => r[2] !== 'idle');   // 계획 물량 없는 날 = 빈 칸(01 과 같게)
    // 11/13 사용자 '생긴 걸 똑같이(01 과)': 가동 캘린더 = 01 일별 가동계획과 같은 함수(ui/optable.js OPT.table): 도금 라인은 강종별 줄 + M/C·S/D 줄 + 가동시간 줄, 컬러는 생산 + 정지 줄, 범례는 표 아래
    const stopAt = {};                                                   // 라인|날짜 → [정지 이름, 툴팁] (위 runsOf: MES 실제 휴지·휴지계획)
    for (const l of Object.keys(RUN)) for (const r of RUN[l]) { const n = r[1] - r[0] + 1; for (let i = r[0]; i <= r[1]; i++) stopAt[`${l}|${ds[i]}`] = [SHN[r[2]] || KN[r[2]], `${l} ${KN[r[2]]} ${md(ds[r[0]])}${n > 1 ? '~' + md(ds[r[1]]) : ''} · ${dTxt(l, ds[r[0]]) || '생산 실적 없음(MES 휴지 사유 기록 없음)'}`]; }
    const cellOf = (l, d) => {
      const G = /CGL$/.test(l), x = (G ? D.pl : D.co)[`${l}|${d}`], s = stopAt[`${l}|${d}`], t = x ? x.t || 0 : 0, mc = G && isMC(x), al = {};
      if (G && t >= 0.5 && !s) { const a0 = x.al || {}, s0 = Object.values(a0).reduce((p, v) => p + v, 0); if (s0 >= 0.5) for (const [f, v] of Object.entries(a0)) al[f] = v * t / s0; else al[x.fam || 'AL'] = t; }   // MES 실적 날 = 계획 강종 비율로 나눔(01 과 같게)
      return { t: s || t < 0.5 ? 0 : t, act: !!(x && x.act), fam: G ? (x && x.fam) || null : null, al, mc, sd: G && !mc && /S\/D/.test((x && x.ev) || ''), stop: s ? s[0] : '', stopTip: s ? s[1] : '', evTip: mc ? x.ev.split(' · ')[0] : '', x, sts: G ? (D.sts || {})[`${l}|${d}`] : null };
    };
    const VV = { kind: 'now', lab: '지금', get: cellOf };
    const M0 = D.M0 && D.M0[mon];                                        // 월차 판(01 '월차' 판과 같은 자료): ◥ = 월차 대비 바뀐 앞날 칸
    const PP = M0 ? { lab: `월차 ${md(String(M0.at).slice(0, 10))}`, get: (l, d) => { const x = M0.c[`${l}|${d}`] || [0, '', '휴지'], G = /CGL$/.test(l);
      return { t: x[0], fam: G ? x[1] || 'AL' : null, al: G && x[0] >= 0.5 ? { [x[1] || 'AL']: x[0] } : {}, mc: x[2] === 'M', stop: x[2] === 'M' ? '' : x[2], act: false }; } } : null;
    const hrs = (l, d, c) => {                                           // 가동시간(01 hrs 와 같은 정의)
      const am = ((D.dayMin || {})[d] || {})[l]; if (c.act && am != null) return am / 60;
      if (c.t < 0.5 && !c.mc) return 0;
      const x = c.x; if (x && x.e) { const xm = /추가정지 ([\d,.]+)분/.exec(x.ev || ''); return Math.max(0, 24 - ((x.bo || 0) + (x.mcd || 0) + (xm ? +xm[1].replace(/,/g, '') : 0)) / 60); }   // 12/22: 추가 정지 분도 뺌
      return c.mc ? 24 - ((D.SW || {})[l] || 0) / 60 : 24;
    };
    const tip = (l, d, c) => { const x = c.x; if (!x) return ''; const G = /CGL$/.test(l), tp = [`${md(d)} ${l}${G && x.fam ? ' ' + x.fam : ''} 생산 ${n0(x.t)}t${x.act ? '(실적)' : '(계획)'}`];
      if (!G && x.g) tp.push(cMix(x)); if (dn[`${l}|${d}`]) tp.push('휴지: ' + dTxt(l, d)); return tp.join(' · '); };
    const OO = { today, hrs: D.dayMin ? hrs : null, tip,
      cEv: (l, d) => { const z = cdx[`${l}|${d}`] || {}, k = Object.keys(CK).find((y) => z[y] && z[y] < 1439); return k ? [CK[k], `${l} ${CK[k]} ${n0(z[k])}분`] : null; } };
    $('s-cal').innerHTML = OPT.table(ds, VV, PP, OO) + OPT.legend(VV, PP, ds, OO);
    const sub = document.getElementById('s-shipsub'); if (sub) sub.textContent = '일 출하 · 기말 재고';
    // 판매그룹 출하·재고(라인 구분 없는 자료: 사용자 10/21: 밑으로 따로 하나 더): 11/13 모양 = 01 표(OPT 머리·연두 이름 칸·묶음 굵은 선·합계 줄·지난 날 덮개·오늘 틀·범례 아래)
    const tiS = ds.indexOf(today);
    let S2 = OPT.head(ds, today, '', '', tiS) + '<tbody>';
    const shipBlock = (pl, gs) => gs.forEach((g) => {
      // 11/10 사용자 '그룹별로 구분 · 오늘·월말 몇 톤인지 강조': 그룹마다 굵은 구분선 + (이전 양식) 이름 칸에 오늘 → 월말 재고
      const kN = dNow && D.sw[`${g}|${dNow}`], kE = D.sw[`${g}|${dEnd}`];
      const kTxt = (x) => (x ? (x.v / 1000).toFixed(1) : '-');
      const nmCell = V2() ? NM[g].replace('자동차강판', '자동차') : `${NM[g]}<small>${dNow ? `오늘 ${kTxt(kN)} · ` : ''}월말 ${kTxt(kE)}천t</small>`;
      (V2() ? [['s', '출하'], ['k', '재고']] : [['s', '출하(t)'], ['k', '재고(천t)']]).forEach(([rk, lb], ri) => {
        S2 += `<tr class="${rk === 's' ? 'r-s' : 'r-k le'}">` + (ri === 0 ? `<th class="c0 le" rowspan="2">${nmCell}</th>` : '') + `<th class="c1">${lb}</th>`;
        let tot = 0; const actT = ds.filter((d) => d < today).reduce((a, d) => a + gship(g, d).t, 0);
        ds.forEach((d) => {
          let txt = '', cls = [], tip = '';
          if (rk === 's') { const x = gship(g, d); tot += x.t; if (x.t >= 0.5) { txt = dayN(x.t); tip = `${md(d)} ${NM[g]} 출하 ${n0(x.t)}t${x.act ? ' (MES 출하 실적)' : ' (계획 출고)'}`; } }
          else { const x = D.sw[`${g}|${d}`]; if (x) { const r = x.tgt ? x.v / x.tgt : 0; txt = V2() ? dayN(x.v) : (x.v / 1000).toFixed(1); tip = `${md(d)} ${NM[g]} 기말 재고 ${n0(x.v)}t / 목표 ${n0(x.tgt)}t (${x.tgt ? Math.round(r * 100) : '-'}%)`; cls.push(x.v < 0 ? 'neg' : !x.tgt ? '' : V2() ? (r > 1 ? 'kov' : '') : r > 1.3 ? 'hi2' : r > 1 ? 'hi' : 'ok'); } }
          if (txt.length > 5) cls.push('w5');
          S2 += `<td class="${cls.join(' ')}" data-d="${d}"${tip ? ` title="${esc(tip)}"` : ''}>${txt}</td>`;
        });
        // 11/10 사용자 '재고·출하 표에도 같은 기준': 이번 달 출하 실적 누계 vs 출하 기준선(그룹 출하 실적 패턴): 계 칸 툴팁(이전 양식은 계 칸 아래 한 줄)
        const sh_ = (((D.PO || {}).groups || []).find((x) => x.key === g) || {}).ship || null, cur_ = ds.includes(today) && sh_ && sh_.due != null && sh_.month > 0;
        const gp_ = cur_ ? Math.round((actT - sh_.due) / sh_.month * 100) : null;
        const tt_ = cur_ ? ` title="${esc(`${NM[g]} 출하 실적 누계 ${n0(actT)}t / 기준선 ${n0(sh_.due)}t(${sh_.dueBy || ''}) · 월 계획 ${n0(sh_.month)}t${V2() ? ` · 기준선 대비 ${gp_ > 0 ? '+' : ''}${gp_}%p` : ''}`)}"` : '';
        if (V2()) { S2 += `<td class="tot"${rk === 's' ? tt_ : ''}>${rk === 's' ? n0(tot) : ''}</td></tr>`; return; }
        S2 += `<td class="tot"${tt_}>${rk === 's' ? n0(tot) : cur_ ? `<span style="font-size:13.5px;font-weight:700;color:${gp_ <= -10 ? 'var(--bad)' : gp_ <= -5 ? 'var(--warn)' : 'var(--good)'}">${gp_ > 0 ? "+" : ""}${gp_}%p</span>` : ''}</td></tr>`;
      });
    });
    const shipSum = (cls, lab, gs) => (V2() ? [['s', '출하'], ['k', '재고']] : [['s', '출하(t)'], ['k', '재고(천t)']]).forEach(([rk, lb], ri) => {   // 출하·재고 합(사용자 10/21: 도금·컬러 합): 01 합계 줄 모양
      S2 += `<tr class="sum ${cls} ${ri === 0 ? 's1' : 's2'}">` + (ri === 0 ? `<th class="c0" rowspan="2">${lab}</th>` : '') + `<th class="c1">${lb}</th>`;
      let tot = 0;
      ds.forEach((d) => { let txt = '', tip = '';
        if (rk === 's') { const t = gs.reduce((a, g) => a + gship(g, d).t, 0); tot += t; if (t >= 0.5) { txt = dayN(t); tip = `${md(d)} ${lab} 출하 ${n0(t)}t`; } S2 += `<td data-d="${d}"${txt.length > 5 ? ' class="w5"' : ''}${tip ? ` title="${esc(tip)}"` : ''}>${txt}</td>`; return; }
        const xs = gs.map((g) => D.sw[`${g}|${d}`]).filter(Boolean); if (xs.length) { const v = xs.reduce((a, x) => a + x.v, 0), tg = xs.reduce((a, x) => a + (x.tgt || 0), 0); txt = V2() ? dayN(v) : (v / 1000).toFixed(1); tip = `${md(d)} ${lab} 기말 재고 ${n0(v)}t / 목표 ${n0(tg)}t (${tg ? Math.round(v / tg * 100) : '-'}%)`; }
        S2 += `<td data-d="${d}"${txt.length > 5 ? ' class="w5"' : ''}${tip ? ` title="${esc(tip)}"` : ''}>${txt}</td>`; });
      S2 += `<td class="tot">${rk === 's' ? n0(tot) : ''}</td></tr>`;
    });
    const GG = ['G수출', 'G국내', 'G자동차'], CC = ['C수출', 'C건재'];
    // 합계 줄은 각 묶음 맨 아래, 전체(도금+컬러)는 표 맨 아래(사용자 10/21)
    if (UI.inScope('G')) { shipBlock('G', GG); shipSum('G', '도금 합', GG); }
    if (UI.inScope('C')) { shipBlock('C', CC); shipSum('C', '컬러 합', CC); }
    if (UI.inScope('G') && UI.inScope('C')) { shipSum('A', '도금+컬러', [...GG, ...CC]); }
    shipSummary(GG, CC, NM);
    tg = 'b';
    sec('자가재 재고 (도금 → 컬러 소재, 기말)', 'C');
    for (const a of ['AZ', 'MAC', 'AL']) row(`자가재 ${a}`, (d) => { const x = D.self[`${a}|${d}`]; if (!x) return {}; const nx = useNext(a, d, 3); return { x: kt(x.stock), c: (x.stock < 0 ? 'neg' : nx > 0 && x.stock < nx ? 'lo' : '') + (d >= D.selfEst ? ' est' : ''), tip: `${d >= D.selfEst ? '[추정: 1월 초 컬러 출고 = 12월 일평균] ' : ''}${md(d)} 자가재 ${a}: 도금 입고 +${n0(x.prod)} · 컬러 출고 −${n0(x.use)} → 기말 재고 ${n0(x.stock)}t (향후 3일 소요 ${n0(nx)}t)` }; }, false, 'sub');
    if (PM && PM.length) {
      sec('구매 소재 (기말 예상 재고: 추가 발주 없음 가정)', 'M');
      for (const m of PM) {
        if (!UI.inScope(m.plant)) continue;
        row(`${m.nm}`, (d) => {
          if (d < today) return { x: '', c: 'nd' };
          const v = m.stock[d], a = m.arr[d] || 0, u = m.use[d] || 0;
          const c = [v < 0 ? 'neg' : v < u * 7 ? 'lo' : '', a > 0.5 ? 'inb2' : '', d === m.dl ? 'dl' : ''].filter(Boolean).join(' ');
          return { x: kt(v), c, tip: `${md(d)} ${PLN[m.plant]} ${m.nm}: 소요 −${n0(u)}${a ? ` · 입고 +${n0(a)}(발주 완료분)` : ''} → 기말 재고 ${n0(v)}t${d === m.dl ? ` · 발주 마감: ${m.sup ? m.sup.name : ''}(리드타임 ${m.sup ? m.sup.lt : '-'}일)` : ''}${m.run && d >= m.run ? ' · 재고 소진(추가 발주 필요)' : ''}` };
        }, false, 'sub');
      }
    }
    $('s-ship').innerHTML = OPT.wrap(OPT.pad31(S2, ds.length) + '</tbody>', ds.filter((d) => d < today).length, tiS, 'shp')
      + OPT.lg([ds.some((d) => d < today) && ['pst', '지난 날'], [null, '<b class="kov">갈색 글자</b>&nbsp;= 재고 목표 초과'], tiS >= 0 && ['tdy', '오늘']]);
    document.querySelectorAll('#s-ship [data-d]').forEach((el) => el.onclick = () => pick(el.dataset.d, 'g'));
    for (const t_ of [$('s-cal'), $('s-ship')]) { const r0 = t_.tHead && t_.tHead.rows[0]; if (r0) t_.style.setProperty('--h1', r0.getBoundingClientRect().height + 'px'); }
    { const ti = ds.indexOf(today); $('s-cal2').innerHTML = OPT.wrap(OPT.pad31(OPT.head(ds, today, '', '', ti) + '<tbody>' + H.b, ds.length) + '</tbody>', ds.filter((d) => d < today).length, ti, 'sc2'); }
    typeCal(ds);
    document.querySelectorAll('#s-cal [data-d]').forEach((el) => el.onclick = () => pick(el.dataset.d, 'g'));      // 가동 캘린더 → 생산 상세
    document.querySelectorAll('#s-cal2 [data-d]').forEach((el) => el.onclick = () => pick(el.dataset.d, 'm'));     // 소재 캘린더 → 소재 상세
    const snap = () => { for (const [w, t] of [[$('s-calw'), $('s-cal')], [$('s-shw'), $('s-ship')], [$('s-calw3'), $('s-cal3')], [$('s-calw2'), $('s-cal2')]]) { if (!w || !t || !w.offsetParent) continue; w.style.maxWidth = ''; const th = t.querySelector(`thead th[data-d="${add(today, -2)}"]`); if (!th || w.scrollWidth <= w.clientWidth) continue;
      const r0 = t.querySelector('thead tr:first-child'), t0 = t.getBoundingClientRect().left;
      const st = [...r0.querySelectorAll(':is(.c0,.c1,.lb)')].reduce((a, x) => a + x.getBoundingClientRect().width, 0) || 122, tw = (r0.querySelector('.tot') || { getBoundingClientRect: () => ({ width: 0 }) }).getBoundingClientRect().width;
      const cols = [...r0.querySelectorAll('th[data-d]')].map((x) => { const r = x.getBoundingClientRect(); return [r.left - t0 - st, r.right - t0 - st]; });
      const A = w.clientWidth - st - tw, want = th.getBoundingClientRect().left - t0 - st;   // 날짜 칸이 들어갈 폭
      let i = cols.findIndex((c) => c[0] >= want - 0.5); if (i < 0) i = 0;
      while (i > 0 && cols[cols.length - 1][1] - cols[i - 1][0] <= A + 0.5) i--;               // 끝까지 다 보이면 앞 칸을 더 보여 줌
      let j = i; while (j + 1 < cols.length && cols[j + 1][1] - cols[i][0] <= A + 0.5) j++;
      w.style.maxWidth = Math.floor(st + tw + cols[j][1] - cols[i][0]) + 'px';                 // 보이는 폭을 날짜 칸 경계에 맞춤: 왼쪽(라인)·오른쪽(계) 고정 칸에 날짜가 반쯤 가려지지 않게(10/21 사용자: 겹친다)
      w.scrollLeft = 0; } };   /* 12/4 사용자: 자동으로 오른쪽 당기지 않음 */
    if (!cal.snapR) { const ro = new ResizeObserver(() => { clearTimeout(cal.snapT); cal.snapT = setTimeout(() => cal.snap && cal.snap(), 120); }); ['s-calw', 's-shw', 's-calw3', 's-calw2'].forEach((id) => { const e = document.getElementById(id); if (e && e.parentElement) ro.observe(e.parentElement); }); document.querySelectorAll('details.tv').forEach((x) => x.addEventListener('toggle', () => setTimeout(() => cal.snap(), 30))); cal.snapR = true; }
    cal.snap = snap; snap(); requestAnimationFrame(snap); setTimeout(snap, 400);
    const sync = (a, b) => a.addEventListener('scroll', () => { if (Math.abs(b.scrollLeft - a.scrollLeft) > 1) b.scrollLeft = a.scrollLeft; });   // 두 달력 가로 스크롤 함께
    if (!cal.synced) { const W3 = [$('s-calw'), $('s-calw3'), $('s-calw2')]; for (const x of W3) for (const y of W3) if (x !== y) sync(x, y); cal.synced = true; }
    charts(ds);
    const pm = PAGE === 'matcal' ? 'm' : 'g';
    if (sel && sel.slice(0, 7) === mon) pick(sel, pm, true); else pick(ds.includes(today) ? today : ds[0], pm, true);   // 자동 선택(달 바꿈·다시 그림)은 스크롤하지 않음(10/22 사용자)
  }

  // ---------- 자가재 도우미(도금 생산 → 컬러 투입 연결) ----------
  const span = (L) => { if (!L.length) return '-'; const ds = L.map((x) => x[0]).sort(); const ls = [...new Set(L.map((x) => x[1]))].sort(); return `${md(ds[0])}${ds.length > 1 && ds[ds.length - 1] !== ds[0] ? '~' + md(ds[ds.length - 1]) : ''} ${ls.join('·')}`; };
  const sum3 = (L) => L.reduce((a, x) => a + x[2], 0);
  const flowOf = (due, sec, a) => D.flow.find((f) => f.due === due && f.sec === sec && f.a === a);
  // ---------- 팀 소재 리드타임 표(2026-10-12) → 입고 예정일·발주일 ----------
  // need = 입고 필요일(컬러 생산 − 7일). 고정 일수형은 need 에 맞춰 입고, 달력형(○일 발주 → 차차월 ○일 입고)은 need 이전 가장 늦은 입고일
  const ymd = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
  const mondayOf = (s_) => add(s_, -((wd(s_) + 6) % 7));
  const eom = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  function cal2(need, arrDay, ordFrom, ordTo, ok = () => true) {        // 차차월 arrDay 입고, ordFrom~ordTo 일 발주
    let y = +need.slice(0, 4), m = +need.slice(5, 7);
    for (let k = 0; k < 4; k++) {
      const a = ymd(y, m, Math.min(arrDay, eom(y, m)));
      if (a <= need && ok(m)) { const om = m - 2 <= 0 ? m + 10 : m - 2, oy = m - 2 <= 0 ? y - 1 : y; return { arrive: a, ord: ymd(oy, om, ordFrom), ordTo: ymd(oy, om, ordTo) }; }
      m -= 1; if (m === 0) { m = 12; y -= 1; }
    }
    return null;
  }
  function teamRule(code, cust, need) {
    const lg = /엘지|LG/i.test(cust || '');
    const fix = (type, days, weekly) => { const o = add(need, -days); return { type, arrive: need, ord: weekly ? mondayOf(o) : o, rule: `${weekly ? '매주 발주 · ' : ''}+${days % 7 === 0 ? days / 7 + '주' : days + '일'}` }; };
    switch (code) {
      case 'G': return fix('P-GI', 35, true);
      case 'E': return fix('P-EG', 35, true);
      case 'C': return fix('P-CR', 32, true);
      case 'S': return lg ? fix('외부SUS(LG)', 2) : fix('외부SUS', 28);
      case 'L': return fix('외부Alu', 45);
      case 'V': { const r = cal2(need, 20, 10, 15); return r && { type: '동종-AZ', ...r, rule: '10~15일 발주 → 차차월 20일 입고' }; }
      case 'O': { const r = cal2(need, 30, 1, 7, (m) => m % 2 === 0); return r && { type: 'MAC(P) 1.5', ...r, rule: '매월 초 발주 → 차차월 30일(1.5는 짝수달 생산)' }; }
      case 'W': { const r = cal2(need, 30, 1, 7, (m) => m % 2 === 1); return r && { type: 'MAC(P) 3.0', ...r, rule: '매월 초 발주 → 차차월 30일(3.0은 홀수달 생산)' }; }
      default: return null;
    }
  }

  // ---------- 품목 한 줄: 요청 납기 → 생산 → 소재(자가재: 도금 생산·컬러 입고 / 구매: 발주 시한·입고 필요일) → 판정 ----------
  // r = [구분, 품명, 규격/지역, 목적지, 선적, 톤, 분, t/h, 이유, 납기, 기본품명, 자가재비중, [[구역, 강종, 1t당]], 고객]
  // 자가재 선입선출(11/17 사용자 '재고활용인데 언제 생산된 건지 / 언제 생산해야 하는지'): 강종별 기초 재고 → 도금 자가재 생산일 순으로 컬러 사용을 채움
  const LOTS = {};
  function selfLots(a) {
    if (LOTS[a]) return LOTS[a];
    const rows = (D.V.self || {})[a]; if (!rows || !rows.length) return (LOTS[a] = null);
    const Y = (D.W.asOf || '2026').slice(0, 4), M0 = +rows[0][0].slice(0, 2), full = (x) => `${+x.slice(0, 2) < M0 ? +Y + 1 : Y}-${x}`;   // 12/15: 해 넘김(위 prep 과 같게)
    const r0_ = rows[0], lots = [{ d: null, t: Math.max(0, r0_[3] - r0_[2] + r0_[1]) }], useCum = {};
    let cu = 0;
    for (const r of rows) { if (r[2] > 0.5) lots.push({ d: full(r[0]), t: r[2] }); cu += r[1]; useCum[full(r[0])] = cu; }
    let c = 0; for (const L of lots) { L.from = c; c += L.t; L.to = c; }
    return (LOTS[a] = { lots, useCum, d0: full(r0_[0]) });
  }
  function selfSrc(a, d) {   // d 날 컬러 사용분이 쓰는 자가재 = 그날 누적 사용 구간에 걸치는 생산 묶음
    const S = selfLots(a) || selfLots(FAM(a)); if (!S) return null;
    const hi = S.useCum[d]; if (hi == null) return null;
    const lo = hi - (D.self[`${a}|${d}`] || D.self[`${FAM(a)}|${d}`] || { use: 0 }).use;
    const L = S.lots.filter((x) => x.to > lo + 0.5 && x.from < hi - 0.5);
    if (!L.length) return { short: true };
    const ds = L.map((x) => x.d), lines = [...new Set(L.filter((x) => x.d).flatMap((x) => Object.keys(D.fMade).filter((k) => k.endsWith('|' + x.d) && D.fMade[k].some(([f]) => f.a === a || FAM(f.a) === FAM(a))).map((k) => k.split('|')[0])))];
    return { stock0: ds.includes(null), d0: ds.filter(Boolean)[0] || null, d1: ds.filter(Boolean).pop() || null, lines, short: L[L.length - 1].to < hi - 0.5, lo, hi, S };
  }
  // 11/18 사용자 '자가재 재고 10/1 이전 생산: 이게 제일 중요': 첫날 자가재 재고 = 그 전에 컬러공장에 들어온 자가재 코일(MES 입고, 최근 것부터 재고 톤만큼): 먼저 들어온 것 먼저 씀.
  // 코일마다 MES 로 이은 날짜(procure selfIn): o 소재 발주 · i 소재 입고 · p 도금 생산 · c 컬러공장 입고
  function selfStockSteps(a, fs) {
    const E = ((MP && MP.P.selfIn) || {})[FAM(a)], S = fs && fs.S; if (!E || !S) return null;
    const t0 = S.lots[0].t, lo = Math.max(0, fs.lo), hi = Math.min(t0, fs.hi); if (hi <= lo) return null;
    const B = []; let acc = 0; for (let i = E.length - 1; i >= 0 && acc < t0; i--) { if (E[i].c && E[i].c < S.d0) { B.push(E[i]); acc += E[i].t; } }
    B.reverse(); let c0 = Math.max(0, acc - t0); const U = [];   // 재고보다 많이 모였으면 가장 오래된 몫부터 뺌
    let pos = -c0; for (const z of B) { const a0 = pos; pos += z.t; if (pos > lo + 0.01 && a0 < hi - 0.01) U.push(z); }
    if (!U.length) return null;
    const R = (f) => { const A = U.map((z) => z[f]).filter(Boolean).sort(); return A.length ? md(A[A.length - 1]) : null; };
    const o = R('o'), i = R('i'), p = R('p'), c = R('c');
    return [...(o ? [['소재 발주', o, null, 'due']] : []), ...(i ? [['소재 입고 완료', i, null, 'due']] : []), ...(p ? [['도금 생산', p, null, 'due']] : []), ...(c ? [['컬러공장 입고 완료', c, null, 'due']] : [])];
  }
  // 자가재 판정 칩(11/10 규칙: 컬러 생산 1~8일 전에 도금 생산): '도금 생산 날짜·라인' 다음에 한 칩만
  // 11/18 사용자 '기준 1~8일 전 맞음·재고 사용 n일 전 생산분: 이건 왜 넣는건데': 판정 칩 대신 소재가 컬러에 들어온 날(도금 생산 다음 날)만. 도금이 컬러 생산보다 늦은 경우만 경고
  const selfJudge = (pd, d) => { const i = add(pd, 1); return pd >= d ? null : [i <= today ? '컬러공장 입고 완료' : '컬러공장 입고 예정', md(i), i, 'due']; };
  // 11/18 사용자 '소재 발주 → 소재 입고 → 도금 생산 → 컬러공장 입고 완료 → 컬러 생산 → 납기': 자가재 앞에 도금 소재(F/H) 발주·입고
  const fhPre = (pd, a) => (pd ? lotSteps(`G:${/AL/.test(a || '') && !/STS/.test(a || '') ? 'H' : 'F'}`, pd, 'F/H', FAM(a)) || [] : []);
  // 11/18 사용자 '소재가 언제 발주돼서 언제 입고되는지 전부': 재고 굴림(소재 관제와 같은 순서 = 지금 재고 → 발주 입고 예정일 순)에서 그날 쓰는 몫이 어느 발주인지
  const ordDay = (r) => { const m = /(\d{2})\/(\d{2}) 발주/.exec(r.note || ''); return m ? `${+m[1]}/${+m[2]}` : null; };
  function lotOf(k, d) {
    const m = (PM || []).find((x) => x.k === k); if (!m || !MP) return null;
    let before = 0; for (const [dd, t] of Object.entries(m.use)) if (dd < d) before += t;
    const end = before + (m.use[d] || 0), R = (MP.P.known || []).filter((a) => `${a.plant}:${a.code}` === k && a.date >= today).sort((x, y) => (x.date < y.date ? -1 : 1));
    let cum = m.stock0;
    const L = [], stock = before < cum - 0.5;
    const S = [];   // 지금 재고 중 그날 쓰는 입고분(발주일·입고일): procure stockLots(먼저 들어온 것 먼저)
    if (stock) { let c0 = 0; for (const z of ((MP.P.stockLots || {})[k] || [])) { const a0 = c0; c0 += z.t; if (a0 >= end - 0.5) break; if (c0 > before + 0.5) S.push(z); } }
    for (const r of R) { const a0 = cum; cum += r.t; if (a0 >= end - 0.5) break; if (cum > before + 0.5) L.push(r); }
    return { stock, S, L, short: cum < end - 0.5 };
  }
  const rng = (A) => { const u = [...new Set(A.filter(Boolean))]; return u.length ? u[u.length - 1] : null; };   // 11/18 사용자 '왜 날짜가 기간으로 나오냐: 딱 박혀 있잖아': 날짜 하나 = 그 몫이 다 갖춰진 날(마지막)
  // 11/18 사용자 '도금(컬러) 생산일 기준으로 역산해서 입고일·발주 다 채워라': 발주 안 된 몫 = 입고 필요일(생산일 − 투입 여유) · 발주일(입고 필요일 − 주 업체 리드타임)
  // 자가재 묶음(도금 생산일 pd)이 컬러에서 쓰이기 시작하는 날 = 컬러 누적 사용이 그 묶음 시작 톤을 넘는 첫날(먼저 들어온 것 먼저)
  function useOf(a, pd) {
    const S = selfLots(a) || selfLots(FAM(a)); if (!S) return '계획 기간 뒤';
    const L = S.lots.find((x) => x.d === pd);
    if (!L) {   // 자가재 표 기간 뒤 생산 = 표 끝 재고를 하루 평균 사용으로 다 쓰는 날 이후(생산 다음 날보다 빠르지 않게)
      const ks = Object.keys(S.useCum).sort(), last = ks[ks.length - 1], avg = ks.length > 1 ? (S.useCum[last] - S.useCum[ks[0]]) / (ks.length - 1) : 0;
      const left = S.lots[S.lots.length - 1].to - S.useCum[last];
      if (!(avg > 0.5)) return '계획 기간 뒤';
      const e = add(last, Math.max(0, Math.ceil(left / avg))); return md(e > add(pd, 1) ? e : add(pd, 1));
    }
    const ks = Object.keys(S.useCum).sort(), d = ks.find((k) => S.useCum[k] > L.from + 0.5);
    if (d) return md(d);
    const last = ks[ks.length - 1], avg = ks.length > 1 ? (S.useCum[last] - S.useCum[ks[0]]) / (ks.length - 1) : 0;   // 자가재 표 기간 뒤 = 그 기간 하루 평균 사용으로 이어 셈
    return avg > 0.5 ? md(add(last, Math.ceil((L.from - S.useCum[last]) / avg))) : '계획 기간 뒤';
  }
  function backSteps(k, d) {
    const [pl, code] = k.split(':'), need = add(d, -(pl === 'G' ? SAFE_G : 7));   // 투입 여유: 도금 1일(11/9 회의) · 컬러 7일(matLine IN 과 같게)
    const sp = (MP && MP.P.suppliers || []).filter((x) => x.plant === pl && x.code === code && (x.share || 0) > 0).sort((a_, b_) => (b_.share || 0) - (a_.share || 0))[0];
    const od = add(need, -((sp && +sp.lt) || 35));
    return [['소재 발주', md(od), od, od < today ? 'late' : 'due'], ['소재 입고', md(need), need, 'due']];
  }
  function lotSteps(k, d, lb, fam) {   // [칩…]: 지난 날 생산 = 입고 완료
    if (d < today) {   // 이미 생산한 날 = MES 코일 추적(그날 도금 코일의 소재 → 입고일·발주일, procure cgRaw)
      const cr = Object.entries((MP && MP.P.cgRaw) || {}).filter(([kk]) => kk.startsWith(d + '|') && (!fam || kk.endsWith('|' + fam))).map(([, v]) => v);
      if (cr.length) { const R2 = (f) => { const A = cr.flatMap((v) => v[f] || []).sort(); return A.length ? md(A[A.length - 1]) : null; }, o = R2('ord');
        return [...(o ? [['소재 발주', o, null, 'due']] : []), ['소재 입고 완료', R2('in') || '-', null, 'due']]; }
      return [['소재 입고', '완료', null, 'due']];
    }
    const x = lotOf(k, d); if (!x) return null;
    const out = [];
    const md0 = (v) => (v ? md(v) : null);
    // 12/15 사용자 '숫자들이 왜 이래': 재고분(발주 11/23 · 입고 12/14)과 들어올 몫(발주 10/13 · 입고 예정 12/15)을 따로 이어 붙여 날짜가 거꾸로 섞였음
    //   → 그날 쓰는 소재 전부를 한 줄로: 소재 발주 = 마지막 발주일, 소재 입고 = 마지막 입고일(오늘 지났으면 완료, 아니면 예정)
    if (x.stock && x.S && x.S.length && x.L.length && !x.short) {
      const os = [...x.S.map((z) => z.ord).filter(Boolean).map(md0), ...x.L.map(ordDay).filter(Boolean)];
      const toKey = (m_) => { const [a_, b_] = m_.split('/').map(Number); return a_ * 100 + b_ + (a_ < 6 ? 1200 : 0); };   // 12월 → 1월 넘어감
      const o = os.length ? os.sort((a_, b_) => toKey(a_) - toKey(b_)).pop() : null;
      const ins = [...x.S.map((z) => z.in).filter(Boolean), ...x.L.map((r) => r.date)].sort(), last = ins[ins.length - 1];
      if (o) out.push(['소재 발주', o, null, 'due']);
      out.push([last <= today ? '소재 입고 완료' : '소재 입고 예정', md(last), last, 'due']);
      return out;
    }
    if (x.stock) {
      if (x.S && x.S.length) { const sd = (f) => rng(x.S.map((z) => z[f]).filter(Boolean).sort().map(md0)), o = sd('ord'); if (o) out.push(['소재 발주', o, null, 'due']); out.push(['소재 입고 완료', sd('in'), null, 'due']); }   // 발주일이 MES 에 없으면 입고일 − 리드타임(11/18 사용자)
      else out.push(['소재 입고', '완료', null, 'due']);
      if (!x.L.length && !x.short) return out;
    }
    if (x.L.length) { const o = rng(x.L.map(ordDay)); if (o) out.push(['소재 발주', o, null, 'due']); out.push(['소재 입고 예정', rng(x.L.map((r) => md(r.date))), x.L[0].date, 'due']); }
    return x.short ? backSteps(k, d) : out;   // 일부만 발주돼 있으면 소재가 다 갖춰지는 날 = 나머지(미발주) 역산 날짜 하나
  }
  // 11/18 사용자 '진행해'(주문별 실제 코일 날짜): 계획 행(품목·목적지·납기)과 같은 컬러 계약 중 MES 소재 매치 코일이 붙은 것 → 그 코일의 날짜(procure ordChain)
  function ordOf(r, d) {
    const L = ((MP && MP.P.ordChain) || []).filter((z) => z.pn === r[1] && (r[3] ? z.dst === r[3] : true));   // 목적지가 있으면 같은 목적지만
    if (!L.length) return null;
    const ref = r[9] || d, dd = (z) => Math.abs((new Date(z.due || ref) - new Date(ref)) / 864e5);
    return L.reduce((a_, b_) => (dd(b_) < dd(a_) ? b_ : a_));
  }
  const ordSteps = (z) => [...(z.o ? [['소재 발주', md(z.o), z.o, 'due']] : []), ['소재 입고 완료', md(z.i), z.i, 'due'],
    ...(z.p ? [['도금 생산', md(z.p), z.p, 'due']] : []), ...(z.c ? [['컬러공장 입고 완료', md(z.c), z.c, 'due']] : [])];
  function matLine(r, d, l) {
    const M = D.W.mat || {}, IN = (M.inLead || {}).C || 7, TL = M.selfLeadTeam || 8, out = [];
    const sh = r[11] || 0, base = r[10] || r[1];
    if (sh > 0.02) {
      for (const [sec, a, w] of r[12] || []) {
        const f = D.flow.find((x) => x.sec === sec && x.a === a && x.use.some((u) => u[0] === d && u[1] === l));
        const made = f ? f.made.map((m) => m[0]).sort() : [];
        const last = made[made.length - 1];
        const gap = last ? Math.round((new Date(d) - new Date(last)) / 864e5) : null;
        const f2 = !last ? D.flow.filter((x) => x.sec === '컬러 사용' && FAM(x.a) === FAM(a) && x.made.length && x.due <= d && x.due >= add(d, -2)).sort((x, y) => (x.due < y.due ? 1 : -1))[0] : null;   // 재계획이 컬러 사용일 − 1일 마감으로 잡은 자가재(1월 이후)
        const m2 = f2 ? f2.made.map((m) => m[0]).sort() : [];
        const near = !last && !f2 && !(D.V.self && D.V.self[FAM(a)] && D.self[`${FAM(a)}|${d}`]) ? D.flow.filter((x) => FAM(x.a) === FAM(a)).flatMap((x) => x.made).filter((m) => m[0] <= add(d, -1)).sort((x, y) => (x[0] < y[0] ? 1 : -1))[0] : null;   // 재고 자료(12/31) 너머: 그 강종 직전 도금 자가재 생산
        const fs = !last && !f2 ? selfSrc(a, d) : null;
        const st = !last ? ['warn', '도금 재고 사용'] : gap >= TL ? ['ok', `여유 (도금 ${gap}일 전)`] : gap >= 1 ? ['warn', `여유 적음 (도금 ${gap}일 전, 기준 ${TL}일)`] : ['warn', '재고 선사용 · 도금 생산이 더 뒤'];
        out.push({ kind: '자가재', nm: a, sh: w, what: `${a} <b>${n0(r[5] * w)}t</b> <small class="muted">${Math.round(w * 100)}%</small>`, src: last ? `도금 ${span(f.made)}` : '-', inb: last ? md(add(last, 1)) + ' 컬러 입고' : '-', ord: '-', st, f, steps: last ? [...fhPre(made[0], a), ['도금 생산', span(f.made), made[0]], [add(last, 1) <= today ? '컬러공장 입고 완료' : '컬러공장 입고 예정', md(add(last, 1)), add(last, 1)]] : f2 ? [...fhPre(m2[0], a), ['도금 생산', md(m2[m2.length - 1]), m2[m2.length - 1]], selfJudge(m2[m2.length - 1], d)] : fs && fs.d0 ? [...fhPre(fs.d0, a), ['도금 생산', `${md(fs.d1 || fs.d0)}${fs.lines.length ? ' · ' + fs.lines.join('·') : ''}`, fs.d1 || fs.d0], selfJudge(fs.d1 || fs.d0, d)] : fs && fs.stock0 ? (selfStockSteps(a, fs) || [['자가재 재고', `${md((fs.S || {}).d0 || '')} 이전 생산분`, null]]) : fs && fs.short ? [['도금 생산', `재고 부족: ${md(add(d, -TL))}~${md(add(d, -1))}에 필요`, null, 'late']] : near ? [...fhPre(near[0], a), ['도금 생산', `${md(near[0])} · ${near[1]}`, near[0]], selfJudge(near[0], d)] : [['도금 생산', `계획 없음: ${md(add(d, -TL))}~${md(add(d, -1))}에 필요`, null, 'late']] });
      }
    }
    if (1 - sh > 0.02) {
      const mix = (M.codeMix || {})[base] || (M.codeMix || {})[String(base).slice(0, 3)] || null;
      const codes = mix ? Object.entries(mix).sort((x, y) => y[1] - x[1]) : [];
      const need = add(d, -IN);
      if (!codes.length) out.push({ kind: '구매', nm: '소재 미확인', sh: 1 - sh, what: `<b>${n0(r[5] * (1 - sh))}t</b> <small class="muted">${Math.round((1 - sh) * 100)}%</small> (소재 미확인)`, src: '-', inb: `${md(need)}까지`, ord: '-', st: ['warn', '품명 → 소재 연결 없음'], steps: backSteps('C:?', d) });
      for (const [code, w] of codes.slice(0, 2)) {
        const nm = (M.matCode || {})[code] || code;
        // 업체 유형별(27년 배정 업체: P-GI·서림GI·수입GI 등) 발주일: 달력형(동종AZ·P-MAC)은 팀 규칙, 나머지는 입고 필요 − 리드타임
        const sups = MP ? MP.P.suppliers.filter((x) => x.plant === 'C' && x.code === code && (x.share || 0) > 0) : [];
        const byT = {}; for (const x of sups) { const t = (byT[x.cls] = byT[x.cls] || { lt: x.lt, sh: 0, n: [] }); t.sh += x.share || 0; t.n.push(MP.supNm(x)); }
        const tr0 = teamRule(code, r[13], need);
        let TT = Object.entries(byT).sort((x, y) => y[1].sh - x[1].sh).map(([c, t]) => { const cal = /동종|MAC/.test(c) && tr0 ? tr0 : null; return { c, sh: t.sh, n: t.n, ord: cal ? cal.ord : add(need, -t.lt), ordTo: cal ? cal.ordTo : null, arrive: cal ? cal.arrive : need }; });
        if (!TT.length && tr0) TT = [{ c: tr0.type, sh: 1, n: [], ord: tr0.ord, ordTo: tr0.ordTo, arrive: tr0.arrive }];
        const oTxt = (t) => (t.ordTo ? `${md(t.ord)}~${md(t.ordTo)}` : md(t.ord));
        const ordTxt = TT.length ? TT.map((t) => (TT.length > 1 ? `${esc(t.c)} ${oTxt(t)}` : oTxt(t))).join(' · ') : '-';
        const first = TT.length ? TT.map((t) => t.ordTo || t.ord).sort()[0] : null, last = TT.length ? TT.map((t) => t.ordTo || t.ord).sort().pop() : null;
        const st = !TT.length ? ['warn', '팀 리드타임 표에 없는 소재'] : first >= today ? ['ok', `발주 예정 ${md(first)}~`] : last >= today ? ['warn', '일부 업체 발주 지남'] : ['info', '발주 완료분 사용'];
        const arr = TT.length ? TT.map((t) => t.arrive).sort()[0] : need;
        const src = TT.length ? TT.map((t) => `${esc(t.c)} ${Math.round(t.sh * 100)}%${t.n.length ? ` (${esc(t.n.slice(0, 3).join('·'))}${t.n.length > 3 ? ` 외 ${t.n.length - 3}` : ''})` : ''}`).join(' · ') : '-';
        out.push({ kind: '구매', nm: esc(nm), sh: (1 - sh) * w, what: `${esc(nm)} <b>${n0(r[5] * (1 - sh) * w)}t</b> <small class="muted">${Math.round((1 - sh) * w * 100)}%</small>`, src, inb: `${md(arr)} 입고 예정`, ord: ordTxt, st, steps: (() => { const ls = lotSteps(`C:${code}`, d, '소재'); return ls && ls.length ? ls : backSteps(`C:${code}`, d); })() });
      }
    }
    const z = ordOf(r, d); if (z) out.forEach((m) => { if ((m.kind === '자가재') === !!z.p) m.steps = ordSteps(z); });   // 소재 종류(자가재·구매)가 같을 때만
    return out;
  }

  // 11/17 사용자: 날짜 상세의 한 품목 = 소재 하나(자가재면 도금 생산, 구매면 구매): matLine 중 비중이 가장 큰 소재만 보임
  // ---------- 일정 흐름(칩 → 칩): 지난 날짜 = 완료(회색 ✓), 오늘 생산 = 강조 ----------
  const dueChip = (du, txt, d) => (!du && (!txt || txt === '-') ? ['납기', '당월 내 출고', null, 'due'] : du && du < d ?   // 11/17 사용자 '납기 - 이건 뭔데': 주문이 아직 없는 월 판매계획 물량 = '주문 전'
    [`납기 · ${Math.round((new Date(d) - new Date(du)) / 864e5)}일 지연`, txt, du, 'warn'] : ['납기', txt, du || null, 'due']);   // 납기가 생산보다 앞서면 빨강
  // 칩 하나 = '›' + 칩(한 묶음으로 줄바꿈: '›'만 혼자 남지 않게) · 지난 날짜 단계(발주 마감 포함) = 모두 완료(흐림 + ✓), 11/17 검토
  const flowHtml = (steps0) => { const steps = steps0.filter(Boolean); return `<div class="flw">${steps.map(([lb, v, dt, cl], i) => `<span class="fu">${i ? '<i>›</i>' : ''}<span class="fs ${cl || ''} ${dt && dt < today && (!cl || cl === 'due') ? 'done' : ''}"><small>${esc(lb)}</small><b>${v}</b></span></span>`).join('')}</div>`; };
  // 도금 소재(F/H): 강종 → 소재 코드, 입고 필요 = 생산일 − 투입 여유(팀 리드타임 표 1일: 11/9 회의, 예전 5일), 발주 마감 = 입고 필요 − 업체 유형별 리드타임(27년 배정 업체)
  const SAFE_G = 1;
  const negDay = (k) => { const m = (PM || []).find((x) => x.k === k); if (!m) return null; return Object.keys(m.stock).sort().find((d) => d >= today && m.stock[d] < -0.5) || null; };   // 11/17 검토: 재고 굴림 첫 음수일
  function matG(r, d) {
    const a = r[0] || '', code = /STS/.test(a) ? 'N' : /^AL/.test(a) ? 'H' : 'F', need = add(d, -SAFE_G);
    const P = MP && MP.P, nm = P ? (P.matCode || {})[code] || code : code;
    const sups = P ? P.suppliers.filter((x) => x.plant === 'G' && x.code === code && (x.share || 0) > 0) : [];
    const byT = {}; for (const x of sups) { const t = (byT[x.cls] = byT[x.cls] || { lt: x.lt, sh: 0 }); t.sh += x.share || 0; }
    const ords = Object.entries(byT).sort((x, y) => y[1].sh - x[1].sh).map(([c, t]) => `${esc(c)} ${md(add(need, -t.lt))}`).join(' · ') || '-';
    const j = MP && MP.J.find((x) => x.plant === 'G' && x.code === code && x.wk === mondayOf(d));
    const st = !j ? ['info', '-'] : j.short < 1 ? ['ok', '재고·발주 완료분으로 충분'] : ['warn', `그 주 부족 ${n0(j.short)}t: 소재 발주에서 확인`];
    const stc = !j || FHS.has(d) || j.short < 1 ? null : j.kind === 'nosup' ? [`${code === 'H' ? 'F/H(AL용)' : code === 'F' ? 'F/H(GI/GL용)' : 'F/H'} 그 주`, `${n0(j.short)}t 발주할 업체 없음`, null, 'late']: j.kind === 'adjust' || j.kind === 'check' ? [`${code === 'H' ? 'F/H(AL용)' : code === 'F' ? 'F/H(GI/GL용)' : 'F/H'} 그 주`, `${n0(j.short)}t 발주 마감 지남: 생산 조정 대상(생산계획)`, null, 'late'] : [`${code === 'H' ? 'F/H(AL용)' : code === 'F' ? 'F/H(GI/GL용)' : 'F/H'} 그 주`, `${n0(j.short)}t 발주 필요${j.deadline === today ? ': 오늘 마감' : ''}(소재)`, null, 'warn'];
    if (stc) FHS.add(d);   // 그 주 판정은 날짜 상세에서 한 번만   // 11/17 검토: 발주했는지·확보됐는지
    const dl = j && j.deadline;   // 발주 마감 = 엔진 주별 마감(캘린더·소재 관제와 같은 값)
    const ok_ = j && j.short < 1;   // 그 주 확보면 마감이 지났어도 경고 아님
    const dlc = ok_ ? ['F/H', '확보됨', null, 'due'] : dl ? (dl < today ? ['발주 마감', `${md(dl)} 지남`, null, 'late'] : dl === today ? ['발주 마감', '오늘', null, 'late'] : ['발주 마감', `${md(dl)}까지`, null, 'due']) : ['발주 마감', ords, null, 'due'];
    if (code === 'N') { const ln = lotSteps('G:N', d, 'SUS'); return { what: nm, steps: ln && ln.length ? ln : backSteps('G:N', d), st: ['info', 'SUS: MES 발주·입고'] }; }   // 11/18 사용자 '하나도 빠짐없이': SUS 도 발주일·입고일(MES 재고 입고분 → 발주 입고 예정 → 역산)   // 11/17 검토: MES 상 도금 SUS 는 발주일에 입고(P2…Y·Y…): 리드타임 판정은 오경보
    const ls = lotSteps(`G:${code}`, d, 'F/H');
    if (ls && ls.length) return { what: nm, steps: ls, st };
    return { what: nm, steps: ok_ ? [['소재 입고', '완료', null, 'due']] : backSteps(`G:${code}`, d), st };
  }

  // 날짜 상세 카드(라인별 품목·소재·일정): 가동 캘린더 상세와 계획 화면(gyehoek.js, window.supDet)이 같이 씀. ls = 보일 라인(없으면 전부)
  const FHS = new Set();
  function detG(d, ls) {
    FHS.clear();
    const mergeRows = (rows, ks, ti) => { const M = new Map();          // 11/10: 0t 줄 숨김 · 보이는 값이 같은 줄은 톤 합침
      for (const r of rows) { if (!(r[ti] >= 0.5)) continue; const k = ks.map((i) => r[i] == null ? '' : r[i]).join('|'), z = M.get(k); if (z) z[ti] += r[ti]; else M.set(k, r.slice()); }
      return [...M.values()]; };
    const pcard = (l) => { const x = D.pl[`${l}|${d}`]; if (!x) return ''; return `<section class="card rv wide" data-noexport data-dom="G"><h3>${l} · ${x.t > 0.5 ? `${x.fam} ${n0(x.t)}t` : '생산 없음'} ${x.act ? '<small>(실적)</small>' : ''} ${x.ev ? `<small style="color:#8a5a00">${esc(x.ev)}</small>` : ''}</h3>
      <div class="scroll"><table class="dt mt fl"><thead><tr><th>품목 · 그룹</th><th>목적지 · 고객</th><th class="r">톤</th><th>소재</th><th>일정 (소재 → 생산 → 납기)</th></tr></thead><tbody>${(x.lineOnly ? [] : mergeRows(x.items, [0, 1, 2, 3, 6], 5)).map((r) => { const f = r[1] === '자가재' ? flowOf(r[6], r[2], r[0]) : null, m = matG(r, d);
        const steps = [...m.steps, ['도금 생산', md(d), d, 'now'], ...(f ? (() => { const U = f.use.map((u) => u[0]).filter((x) => x >= d).sort();   // 12/15: 컬러가 쓸 날(필요일)이 도금 생산보다 앞이면 '필요일 지남 · n일 지연'(예전엔 엉뚱한 옛 날짜 9/9 를 찾아 보였음)
          if (U.length) return [['컬러 투입', md(U[0]), null]];
          return f.due < d ? [['컬러 투입 필요', `${md(f.due)} · ${Math.round((new Date(d) - new Date(f.due)) / 864e5)}일 지연`, null, 'late']] : [['컬러 투입 필요', md(f.due), null, 'due']]; })() : [dueChip(r[6], md(r[6]), d)])];
        return `<tr><td><b>${esc(r[0])}</b> <small>${esc(r[1])}</small></td><td>${esc([String(r[2] || '').replace(/^주문 /, ''), r[3]].filter(Boolean).join(' · '))}</td><td class="r">${n0(r[5])}</td><td>${esc(m.what)}</td><td>${flowHtml(steps)}</td></tr>`; }).join('') || `<tr><td colspan="5" class="small">${x.lineOnly && x.t > 0.5 ? '라인 합계 실적 · 품목 내역 차기 재계획 반영' : '생산 없음'}</td></tr>`}</tbody></table></div>
      ${x.why.length ? `<div class="why">${x.why.map(esc).join('<br>')}</div>` : ''}</section>`; };
    const ccard = (l) => { const x0 = D.co[`${l}|${d}`]; if (!x0 || x0.t < 0.5) return ''; const x = { ...x0, rows: mergeRows(x0.rows || [], [0, 1, 2, 3, 4, 9, 13], 5) }; const fu = D.fUse[`${l}|${d}`] || []; return `<section class="card rv wide" data-noexport data-dom="C"><h3>${l} · ${n0(x.t)}t ${x.act ? '<small>(실적)</small>' : ''}</h3>
      ${fu.length ? `<div class="fin">${fu.map(([f, t]) => `<span>자가재 ${esc(f.a)} ${n0(t)}t ← 도금 ${span(f.made)}</span>`).join('')}</div>` : ''}
      ${x.rows.length ? `<div class="scroll"><table class="dt mt fl"><thead><tr><th>품목 · 그룹</th><th>목적지 · 고객</th><th class="r">톤</th><th>소재</th><th>일정 (소재 → 생산 → 납기)</th></tr></thead><tbody>${x.rows.slice(0, 12).map((r) => { const ML0 = x.act ? [] : matLine(r, d, l), ML = ML0.length ? [ML0.reduce((a_, b_) => (b_.sh > a_.sh ? b_ : a_))] : []; const n = Math.max(1, ML.length); const due = r[9] ? md(r[9]) : esc(r[4] || '-'); const head_ = (k) => (k ? '' : `<td rowspan="${n}"><b>${esc(r[1])}</b> <small>${esc(r[0] === '주문재' ? '건재 주문재' : r[0])}</small></td><td rowspan="${n}">${r[0] === '계획재' ? `<span class="muted">재고 보충</span><small class="spec">${esc([r[13] || r[2], r[3]].filter(Boolean).join(' '))}</small>` : esc([r[13] || r[2], r[3]].filter(Boolean).join(' · '))}</td><td class="r" rowspan="${n}">${n0(r[5])}</td>`); return ML.length ? ML.map((m, k) => `<tr class="${k ? 'cont' : ''}"${r[8] ? ` title="배치 사유: ${esc(r[8])}"` : ''}>${head_(k)}<td><small class="kd2 ${m.kind === '자가재' ? 'self' : 'buy'}">${m.kind === '자가재' ? '자가재(도금)' : '구매'}</small> ${m.nm}</td><td>${flowHtml([...(m.steps || []), ['컬러 생산', md(d), d, 'now'], dueChip(r[9], due, d)])}</td></tr>`).join('') : `<tr>${head_(0)}<td colspan="3" class="small">실적일</td></tr>`; }).join('')}</tbody></table></div>${x.rows.length > 12 ? `<div class="why">외 ${x.rows.length - 12}건</div>` : ''}` : `<div class="why">${Object.entries(x.g).map(([k, v]) => `${esc(k)} ${n0(v)}t`).join(' · ')}</div>`}</section>`; };
    const on = (l) => !ls || ls.includes(l);
    return (UI.inScope('G') ? ['1CGL', '2CGL'].filter(on).map(pcard).join('') : '') + (UI.inScope('C') ? ['1CCL', '2CCL', '3CCL', '4CCL'].filter(on).map(ccard).join('') : '');
  }
  window.supDet = (d, ls) => (D ? detG(d, ls) : null);
  // 지난 날 실적 카드(계획 화면 gyehoek.js): 위 계획 카드와 같은 표·칸(품명·구분 | 고객·지역 | 톤 | 소재 | 일정). rows = act_detail.enc.json 의 그 날·라인 계약 행
  // 일정 = 소재 입고(구매: 입고 원장 실입고일 / 자가재: 도금 생산일) → 생산(실적) → 납기(·출항). 생산이 납기보다 늦으면 납기 칩에 'n일 지남'
  window.supAct = (l, d, rows, head, entFrom) => {
    const ix = Object.fromEntries(['grp', 'name', 'spec', 'cus', 'dst', 't', 'n', 'kind', 'sup', 'in0', 'in1', 'due', 'ship'].map((k, i) => [k, i]));
    const M = new Map();                                                 // 보이는 값이 같은 계약은 한 줄(톤·코일 합)
    for (const r of rows || []) { const k = [ix.grp, ix.name, ix.spec, ix.cus, ix.dst, ix.kind, ix.sup, ix.in0, ix.in1, ix.due, ix.ship].map((i) => r[i] || '').join('|'), z = M.get(k); if (z) { z[ix.t] += r[ix.t]; z[ix.n] += r[ix.n]; } else M.set(k, r.slice()); }
    const R = [...M.values()].filter((r) => r[ix.t] >= 0.05).sort((a, b) => b[ix.t] - a[ix.t]), N = 15, more = R.slice(N);
    const G = /CGL$/.test(l), rng = (a, b) => (a ? md(a) + (b && b !== a ? `~${md(b)}` : '') : '-');
    const tr = (r) => {
      const self = r[ix.kind] === '자가재', due = r[ix.due], late = due && due < d ? diff(d, due) : 0;
      const steps = [[self ? '도금 생산' : '소재 입고', r[ix.in0] ? rng(r[ix.in0], r[ix.in1]) : r[ix.kind] && entFrom ? `${md(entFrom)} 이전` : '-', r[ix.in1] || null],
        [`${G ? '도금' : '컬러'} 생산(실적)`, md(d), d, 'now']];
      if (due || !r[ix.ship]) steps.push([late ? `납기 · ${late}일 지연` : '납기', due ? md(due) : '없음', due || null, late ? 'done late' : '']);
      if (r[ix.ship]) steps.push(['출항', md(r[ix.ship]), r[ix.ship]]);
      const mat = r[ix.kind] ? `<small class="kd2 ${self ? 'self' : 'buy'}">${r[ix.kind]}</small> ${esc(self ? (G ? '' : '도금 코일') : r[ix.sup])}` : '<span class="muted">미확인</span>';
      return `<tr><td><b>${esc(r[ix.name])}</b> <small>${esc(r[ix.grp] || '-')}</small></td><td>${esc([r[ix.cus], r[ix.dst]].filter(Boolean).join(' · ') || '-')}<small class="spec">${esc(r[ix.spec] || '')}</small></td><td class="r">${n0(r[ix.t])}</td><td>${mat}</td><td>${flowHtml(steps)}</td></tr>`;
    };
    const mt = more.reduce((a, r) => a + r[ix.t], 0);
    return `<section class="card rv wide" data-noexport data-dom="${G ? 'G' : 'C'}"><h3>${esc(head)}</h3>
      <div class="scroll"><table class="dt mt fl"><thead><tr><th>품목 · 그룹</th><th>목적지 · 고객</th><th class="r">톤</th><th>소재</th><th>일정 (소재 → 생산 → 납기)</th></tr></thead><tbody>${R.slice(0, N).map(tr).join('')}</tbody></table></div>${more.length ? `<div class="why">외 ${more.length}건 ${n0(mt)}t</div>` : ''}</section>`;
  };

  // ---------- 날짜 상세 ----------
  function pick(d, mode = 'g', auto = false) {
    sel = d;
    calAll('.sel').forEach((el) => el.classList.remove('sel'));
    if (!(auto && mode === 'g')) document.querySelectorAll(`${mode === 'm' ? '#s-cal2' : '#s-cal'} [data-d="${d}"]`).forEach((el) => el.classList.add('sel'));   // 처음 열 때(오늘 자동 선택)는 칸 표시 없음: 01 과 같은 모양
    if (mode === 'm') { $('s-det').innerHTML = ''; matDetail(d, auto); return; }
    $('s-det2').innerHTML = '';
    const sc = `<section class="card rv" data-noexport data-dom="C"><h3>자가재 (당일)</h3><table class="dt"><thead><tr><th>강종</th><th class="r">도금 입고</th><th class="r">컬러 출고</th><th class="r">기말 재고</th><th class="r">향후 3일 출고</th></tr></thead><tbody>${['AZ', 'MAC', 'AL'].map((a) => { const x = D.self[`${a}|${d}`] || {}; return `<tr><td>${a}</td><td class="r">${n0(x.prod)}</td><td class="r">${n0(x.use)}</td><td class="r"><b>${n0(x.stock)}</b></td><td class="r">${n0(useNext(a, d, 3))}</td></tr>`; }).join('')}</tbody></table></section>`;
    const mc = PM && PM.length ? `<section class="card rv" data-noexport data-dom="M"><h3>구매 소재 (당일, 추가 발주 없음 가정)</h3><table class="dt"><thead><tr><th>소재</th><th class="r">사용</th><th class="r">입고 예정(발주 완료)</th><th class="r">재고</th><th>발주 마감</th></tr></thead><tbody>${PM.filter((m) => UI.inScope(m.plant)).slice(0, 10).map((m) => `<tr><td>${esc(m.nm)}</td><td class="r">${d < today ? '-' : n0(m.use[d] || 0)}</td><td class="r">${m.arr[d] ? n0(m.arr[d]) : ''}</td><td class="r">${d < today ? '-' : `<b class="${m.stock[d] < 0 ? 'neg' : ''}">${n0(m.stock[d])}</b>`}</td><td>${m.dl ? md(m.dl) : '-'}</td></tr>`).join('')}</tbody></table><div class="why">자세한 업체 판단·구매 요청은 <a href="procure.html">소재 발주</a></div></section>` : '';
    $('s-det').innerHTML = `<div class="dethd g"><span>${md(d)}(${WD[wd(d)]}) 가동 상세 <small><a href="matcal.html">소재 발주·입고는 소재 관제</a></small></span>${foldBtn('s-det')}</div>` + detG(d);
    UI.reveal($('s-det'));
  }


  // ---------- 상세 접기·펼치기(상태는 이 브라우저에 기억, 날짜를 다시 골라도 유지) ----------
  const FKEY = 'cgl-supply-fold';
  let fold = {}; try { fold = JSON.parse(localStorage.getItem(FKEY) || '{}'); } catch (e) { /* 무시 */ }
  const foldBtn = (id) => { $(id).classList.toggle('folded', !!fold[id]); return `<button type="button" class="fold noprint" data-fold="${id}" aria-expanded="${!fold[id]}">${fold[id] ? '펼치기 ▾' : '접기 ▴'}</button>`; };
  ['s-det', 's-det2'].forEach((id) => $(id).addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { $(id).innerHTML = ''; return; }   // 11/18 사용자 '닫는 버튼'
    const b = e.target.closest('[data-fold]'); if (!b) return;
    fold[id] = !fold[id]; try { localStorage.setItem(FKEY, JSON.stringify(fold)); } catch (x) { /* 무시 */ }
    $(id).classList.toggle('folded', fold[id]); b.textContent = fold[id] ? '펼치기 ▾' : '접기 ▴'; b.setAttribute('aria-expanded', String(!fold[id]));
  }));

  // ---------- 소재 상세(소재 캘린더에서 날짜를 누를 때): 자가재 입출고 · 구매 소재 재고·입고·발주 마감 · 당일 투입 소재 ----------
  function matDetail(d, auto = false) {
    if (auto) { $('s-det2').innerHTML = ''; return; }   // 11/11 개편: 날짜 상세는 칸을 눌렀을 때만(처음엔 접힘)
    const M = D.W.mat || {};
    // ① 자가재: 그날 도금 생산(라인) → 언제 컬러에 투입 / 그날 컬러 사용(라인) ← 언제 도금 생산
    const selfRows = ['AZ', 'MAC', 'AL'].map((a) => { const x = D.self[`${a}|${d}`] || {};
      const made = ['1CGL', '2CGL'].flatMap((l) => (D.fMade[`${l}|${d}`] || []).filter(([f]) => f.a === a).map(([f, t]) => `${l} ${n0(t)}t → 컬러 ${span(f.use)}`));
      const used = ['1CCL', '2CCL', '3CCL', '4CCL'].flatMap((l) => (D.fUse[`${l}|${d}`] || []).filter(([f]) => f.a === a).map(([f, t]) => `${l} ${n0(t)}t ← 도금 ${span(f.made)}`));
      return `<tr><td><b>${a}</b></td><td>${n0(x.prod)}</td><td>${n0(x.use)}</td><td class="${x.stock < 0 ? 'neg' : ''}"><b>${n0(x.stock)}</b></td><td>${n0(useNext(a, d, 3))}</td><td class="para">${made.join('<br>') || '-'}</td><td class="para">${used.join('<br>') || '-'}</td></tr>`; }).join('');
    const sc = `<section class="card rv wide" data-noexport><h3>자가재 (도금 → 컬러)</h3><div class="scroll"><table class="dt"><thead><tr><th>강종</th><th>입고 <small>(도금 생산)</small></th><th>출고 <small>(컬러 투입 전날)</small></th><th>기말 재고</th><th>향후 3일 출고</th><th>당일 입고분 → 컬러 투입일</th><th>당일 컬러 투입분 ← 도금 생산일</th></tr></thead><tbody>${selfRows}</tbody></table></div></section>`;
    // ② 구매 소재: 전 소재
    const pm = (PM || []).filter((m) => UI.inScope(m.plant)).map((m) => { const past = d < today, v = m.stock[d], u = m.use[d] || 0, a = m.arr[d] || 0;
      const left = !past && m.u28 > 0 ? Math.round(v / m.u28) : null;
      const flags = [a > 0.5 ? `<span class="tag good">입고 ${n0(a)}t</span>` : '', d === m.dl ? '<span class="tag bad">발주 마감</span>' : '', m.run && !past && d >= m.run ? '<span class="tag bad">소진</span>' : ''].filter(Boolean).join(' ');
      return `<tr><td><b>${esc(m.nm)}</b> <small class="muted">${PLN[m.plant]}</small></td><td>${past ? '-' : n0(u)}</td><td>${past ? '-' : `<b class="${v < 0 ? 'neg' : ''}">${n0(v)}</b>`}</td><td>${left != null ? left + '일' : '-'}</td><td>${m.run ? md(m.run) : '없음'}</td><td>${m.dl ? md(m.dl) : '-'}</td><td>${m.sup ? `${esc(m.sup.name)} · ${m.sup.lt}일` : '-'}</td><td>${flags || '-'}</td></tr>`; }).join('');
    const mc = PM && PM.length ? `<section class="card rv wide" data-noexport><h3>구매 소재 <small>${d < today ? '과거 일자: 예상 재고는 당일부터 표시' : '추가 발주 없음 가정'}</small></h3><div class="scroll"><table class="dt"><thead><tr><th>소재</th><th>당일 사용</th><th>기말 재고</th><th>재고 일수</th><th>소진 예정일</th><th>발주 마감</th><th>기본 업체 · 리드타임</th><th>당일 조치</th></tr></thead><tbody>${pm}</tbody></table></div></section>` : '';
    // ③ 그날 컬러가 쓰는 소재(라인 × 소재): 자가재 = 품명별 강종 비중, 구매 = 품명 → 소재 코드 비중(13주 실적)
    const use = {}, lines = ['1CCL', '2CCL', '3CCL', '4CCL'];
    for (const l of lines) { const x = D.co[`${l}|${d}`]; if (!x) continue;
      for (const r of x.rows || []) { const t = +r[5] || 0, sh = r[11] || 0, base = r[10] || r[1];
        for (const [sec, a, w] of r[12] || []) { const k = `자가재 ${a}`; (use[k] = use[k] || {})[l] = (use[k][l] || 0) + t * w; }
        const mix = (M.codeMix || {})[base] || (M.codeMix || {})[String(base).slice(0, 3)] || null;
        if (1 - sh > 0.02) { if (mix) for (const [c, w] of Object.entries(mix)) { const k = (M.matCode || {})[c] || c; (use[k] = use[k] || {})[l] = (use[k][l] || 0) + t * (1 - sh) * w; } else { (use['소재 미확인'] = use['소재 미확인'] || {})[l] = (use['소재 미확인'][l] || 0) + t * (1 - sh); } } } }
    const keys = Object.keys(use).sort((a, b) => lines.reduce((s_, l) => s_ + (use[b][l] || 0), 0) - lines.reduce((s_, l) => s_ + (use[a][l] || 0), 0)).filter((k) => lines.reduce((s_, l) => s_ + (use[k][l] || 0), 0) >= 0.5);
    const uc = keys.length ? `<section class="card rv wide" data-noexport><h3>당일 컬러 생산 투입 소재 <small>라인별 · 제품 톤 기준(품명별 소재 비중): 자가재 표의 출고는 투입 전날 기준이라 수치가 다름</small></h3><div class="scroll"><table class="dt"><thead><tr><th>소재</th>${lines.map((l) => `<th>${l}</th>`).join('')}<th>합계</th></tr></thead><tbody>${keys.map((k) => `<tr><td><b>${esc(k)}</b></td>${lines.map((l) => `<td>${use[k][l] ? n0(use[k][l]) : ''}</td>`).join('')}<td><b>${n0(lines.reduce((s_, l) => s_ + (use[k][l] || 0), 0))}</b></td></tr>`).join('')}</tbody></table></div></section>` : '';
    $('s-det2').innerHTML = `<div class="dethd m"><span>${md(d)}(${WD[wd(d)]}) 소재 상세 <small>자가재 입출고 · 구매 소재 재고·입고·발주 마감 · 당일 투입 소재: 라인별 품목은 <a href="supply.html">가동 캘린더</a>에서</small></span>${foldBtn('s-det2')}</div>` + sc + mc + uc;
    UI.reveal($('s-det2'));
    if (!auto) $('s-det2').scrollIntoView({ behavior: 'smooth', block: 'start' });   // 칸을 눌렀을 때만 상세로 스크롤(처음 열 때·달 바꿀 때 자동 선택은 그대로)
  }

  // ---------- 추이 그래프(달 단위) ----------
  function lineChart(title, series, ds, tgt) {   // 10/21: 글자·선이 늘어나지 않게(비율 고정 viewBox), 2px 선, 오른쪽 끝 값, 오늘 세로선, 가는 격자
    const W = 640, H = 230, L = 44, R = 78, T = 14, B = 26, all = series.flatMap((s_) => s_.v).concat(tgt ? tgt.map((t) => t.v) : []).filter((v) => v != null);
    const sc = UI.scale(Math.max(...all, 1), Math.min(0, ...all)), mx = sc.hi, mn = sc.lo;
    const X = (i) => L + i * (W - L - R) / Math.max(1, ds.length - 1), Y = (v) => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
    let g = '';
    for (const v of sc.ticks) g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${kf(v)}</text>`;
    g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${Y(Math.max(0, mn))}" y2="${Y(Math.max(0, mn))}"/>`;
    ds.forEach((d, i) => { if (i % 5 === 0 || i === ds.length - 1) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${+d.slice(8)}</text>`; });
    const ti = ds.indexOf(today); if (ti >= 0) g += `<line x1="${X(ti)}" x2="${X(ti)}" y1="${T}" y2="${H - B}" stroke="var(--ink-3)" stroke-width="1"/><text x="${X(ti) + 3}" y="${T + 9}">오늘</text>`;
    (tgt || []).forEach((t) => { g += `<line x1="${L}" x2="${W - R}" y1="${Y(t.v)}" y2="${Y(t.v)}" stroke="${t.c}" stroke-width="1"/>`; });
    const ends = [];
    for (const s_ of series) { const pts = s_.v.map((v, i) => (v == null ? null : [X(i), Y(v), v, i])).filter(Boolean); if (!pts.length) continue;
      g += `<path d="M${pts.map((p_) => `${p_[0].toFixed(1)},${p_[1].toFixed(1)}`).join(' L')}" fill="none" stroke="${s_.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><title>${s_.n}</title></path>`;
      const e = pts[pts.length - 1]; g += `<circle cx="${e[0]}" cy="${e[1]}" r="4" fill="${s_.c}" stroke="var(--surface)" stroke-width="2"/>`; ends.push({ y: e[1], t: `${s_.n} ${n0(e[2])}`, c: s_.c });
      pts.forEach((p_) => { g += `<circle cx="${p_[0].toFixed(1)}" cy="${p_[1].toFixed(1)}" r="6" fill="transparent"><title>${md(ds[p_[3]])} ${s_.n} ${n0(p_[2])}t</title></circle>`; }); }
    ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;   // 끝 글자 겹침 방지(짧은 이동만)
    ends.forEach((e) => { g += `<text class="v" x="${W - R + 8}" y="${e.y + 4}">${e.t}</text>`; });
    return `<h2>${title}<span class="unit">톤</span></h2><div class="vz-lg" style="margin-left:0">${series.map((s_) => `<span><i style="background:${s_.c};height:3px;vertical-align:3px"></i>${s_.n}</span>`).join('')}</div><svg class="vz" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title.replace(/<[^>]+>/g, ''))}">${g}</svg>`;
  }
  // 주별 발주량(소재 유형별 누적 막대): 이번 주부터 13주: 구매팀이 주마다 낼 양. 이번 주 막대에는 마감 지난 몫(빗금)이 포함
  function weekOrdChart() {   // 10/21: 유형이 11개라 색이 겹쳐 못 읽음 → 13주 합 상위 5개 + 기타(회색), 고정 색 순서, 늘어남 없는 viewBox
    const w0 = mondayOf(today), WK = Array.from({ length: 13 }, (_, i) => add(w0, i * 7)), TL = typeList().map((x) => x[1]);
    const V = WK.map((w) => TL.map((c) => { let t = 0, late = 0; for (const [d, L] of Object.entries(MP.T[c].ord)) if (d >= w && d < add(w, 7)) { t += sumT(L); late += sumT(L.filter((e) => e.late)); } return { c, t, late }; }));
    const totc = TL.map((c, k) => V.reduce((a, r) => a + r[k].t, 0)), top = TL.map((c, k) => [c, totc[k]]).filter((x) => x[1] >= 1).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]);
    const KEYS = [...top, ...(TL.some((c, k) => totc[k] >= 1 && !top.includes(c)) ? ['기타'] : [])], CV = ['--vz-c1', '--vz-c2', '--vz-c3', '--vz-c4', '--vz-c5'];
    const colr = (k) => (k === '기타' ? 'var(--vz-other)' : `var(${CV[top.indexOf(k)]})`);
    const Wk = V.map((r) => KEYS.map((k) => { const es = k === '기타' ? r.filter((e) => !top.includes(e.c)) : r.filter((e) => e.c === k); return { k, t: es.reduce((a, e) => a + e.t, 0), late: es.reduce((a, e) => a + e.late, 0) }; }));
    const tot = Wk.map((r) => r.reduce((x, e) => x + e.t, 0)), W = 640, H = 240, L = 44, R = 8, T = 18, B = 26, sc = UI.scale(Math.max(...tot, 1) * 1.08, 0), slot = (W - L - R) / WK.length, bw = Math.min(24, slot * 0.55);
    const Y = (v) => T + (H - T - B) * (1 - v / sc.hi);
    let g = '<defs><pattern id="hz" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.2" height="6" fill="var(--surface)" opacity=".7"/></pattern></defs>';
    for (const v of sc.ticks) g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${kf(v)}</text>`;
    g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}"/>`;
    WK.forEach((w, i) => {
      const x = L + i * slot + (slot - bw) / 2, segs = Wk[i].filter((e) => e.t >= 1); let y0 = 0;
      segs.forEach((e, j) => { const y1 = y0 + e.t, yt = Y(y1), yb = Y(y0) - (j ? 2 : 0), h = Math.max(0, yb - yt), last = j === segs.length - 1;
        const r = last ? Math.min(4, h) : 0;
        g += last ? `<path d="M${x},${yb} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + bw - r} Q${x + bw},${yt} ${x + bw},${yt + r} V${yb} Z" fill="${colr(e.k)}"><title>${md(w)} 주 ${e.k} ${n0(e.t)}t${e.late >= 1 ? ` (마감 지난 몫 ${n0(e.late)}t)` : ''}</title></path>`
          : `<rect x="${x}" y="${yt}" width="${bw}" height="${h}" fill="${colr(e.k)}"><title>${md(w)} 주 ${e.k} ${n0(e.t)}t${e.late >= 1 ? ` (마감 지난 몫 ${n0(e.late)}t)` : ''}</title></rect>`;
        if (e.late >= 1) g += `<rect x="${x}" y="${Y(y0 + e.late)}" width="${bw}" height="${Math.max(0, Y(y0) - Y(y0 + e.late) - (j ? 2 : 0))}" fill="url(#hz)" pointer-events="none"/>`;
        y0 = y1; });
      if (tot[i] >= 1) g += `<text class="v" x="${x + bw / 2}" y="${Y(tot[i]) - 5}" text-anchor="middle">${kf(tot[i])}</text>`;
      if (i % 2 === 0) g += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${md(w)}</text>`;
    });
    return `<h2>주별 발주량 <small>이번 주부터 13주 · 빗금 = 마감 지난 몫(이번 주에 모음)</small><span class="unit">톤</span></h2><div class="vz-lg" style="margin-left:0">${KEYS.map((k) => `<span><i style="background:${colr(k)}"></i>${esc(k)}</span>`).join('')}</div><svg class="vz" viewBox="0 0 ${W} ${H}" role="img" aria-label="주별 발주량">${g}</svg>`;
  }
  function charts(ds) {
    $('s-ch1').innerHTML = lineChart('자가재 재고 추이 <small>도금 → 컬러 소재, 계획 기준 기말 재고</small>', [['AL', 'var(--vz-c1)'], ['AZ', 'var(--vz-c2)'], ['MAC', 'var(--vz-c3)']].map(([a, c]) => ({ n: a, c, v: ds.map((d) => (D.self[`${a}|${d}`] || {}).stock) })), ds);
    $('s-ch2').innerHTML = MP ? weekOrdChart() : '';
  }

  // ---------- 소재 월별 요약(2026-10-20 회의: 위는 월로: 그 달에 들어와야 할 양 중 입고·발주된 양과 남은 양, 소재 그룹별 막대) ----------
  let msMode = 'grp';
  const USE_G = (pl, lb) => (pl === 'G' ? ({ 도금국내: '도금국내', 도금수출: '도금수출', 자가재: '자가재', 자동차: '자동차강판', 자동차내수: '자동차강판', 자동차수출: '자동차강판' }[lb] || '기타')
    : (/계획재|주문재/.test(lb) ? '컬러건재' : /수요/.test(lb) ? '수요개발' : /건재수출/.test(lb) ? '건재수출' : /내수/.test(lb) ? '가전내수' : '가전수출'));   // 10/20: 소재 발주엔 색이 없어(컬러건재 669건 중 21건) 계획재·주문재를 소재 단계에서 못 나눔 → 한 줄
  const GORD = { G: ['도금수출', '도금국내', '자동차강판', '자가재'], C: ['가전수출', '가전내수', '건재수출', '컬러건재', '수요개발'] };
  const GLB = { 자동차강판: '자동차', 컬러건재: '컬러건재', 기타: '기타', '컬러수출(세부 대기)': '컬러수출(세부?)', '컬러건재(세부 대기)': '컬러건재(세부?)' };
  // 월별 막대(2026-10-20 사용자: 알아보기 쉽게): 막대 통 높이 = 그 달 들어와야 할 양, 아래부터 입고(진하게)·발주(연하게)로 차오르고 빈 곳(빨간 점선) = 아직 발주 안 한 양
  function fillChart(pl, codes, cell, ms, nmf) {   // 월 × 그룹 칸: 확보(입고+발주)/계획 톤 + 막대(입고·발주·남음): 사용자 10/20: 글자 겹침·%만으로는 톤을 모름 → 칸 표로
    const v = (c, m) => cell[`${pl}|${c}|${m}`] || { rec: 0, ord: 0, nw: 0 };
    const sum = (m) => codes.reduce((a, c) => { const x = v(c, m); a.rec += x.rec; a.ord += x.ord; a.nw += x.nw; return a; }, { rec: 0, ord: 0, nw: 0 });
    const td = (x, tot) => {
      const p = x.rec + x.ord + x.nw;
      if (p < 0.5) return '<td class="fm-c fm-0">-</td>';
      const f = x.rec + x.ord, pc = Math.min(x.nw >= 0.5 ? 99 : 100, Math.round(f / p * 100)), w = (t) => (t / p * 100).toFixed(1);
      const cls = pc >= 100 ? 'ok' : pc >= 60 ? 'mid' : 'lo';
      return `<td class="fm-c${tot ? ' fm-t' : ''}" title="${esc(`계획 ${n0(p)}t = 실입고 ${n0(x.rec)} + 입고 예정 ${n0(x.ord)} + 미발주 ${n0(x.nw)}`)}">`
        + `<div class="fm-h"><b>${n0(f)}</b><span> / ${n0(p)}t</span><em class="${cls}">${pc}%</em></div>`
        + `<div class="fm-b"><i class="r" style="width:${w(x.rec)}%"></i><i class="o" style="width:${w(x.ord)}%"></i></div>`
        + `<div class="fm-s"><span class="r">입고 ${n0(x.rec)}</span><span class="o">발주 ${n0(x.ord)}</span><span class="${x.nw >= 1 ? 'n' : ''}">미발주 ${n0(x.nw)}</span></div></td>`;
    };
    return `<div class="scroll"><table class="fm fm-${pl}"><thead><tr><th class="l">${msMode === 'grp' ? '판매그룹' : '소재 유형'}</th>${ms.map((m) => `<th>${+m.slice(5)}월</th>`).join('')}</tr></thead><tbody>`
      + `<tr class="fm-tr"><td class="l"><b>합계</b></td>${ms.map((m) => td(sum(m), true)).join('')}</tr>`
      + codes.map((c) => `<tr${/^(미상|기타)|대기/.test(c) ? ' class="unk"' : ''}><td class="l">${esc(nmf(c))}</td>${ms.map((m) => td(v(c, m))).join('')}</tr>`).join('')
      + '</tbody></table></div>'
      + '<div class="fm-lg"><span><i class="r"></i>입고 완료</span><span><i class="o"></i>발주(입고 예정)</span><span><i class="e"></i>미발주</span><span>굵은 숫자 = 확보(입고+발주) / 입고 계획</span></div>';
  }
  function vMat(pl, codes, cell, m, nmf) {   // 사용자 10/21: 세로 막대로 도금·컬러를 한 화면에: 선택한 달(위 월 탭): 진한 = 입고 완료, 옅은 = 발주(입고 예정), 회색 = 잔여(아직 발주 안 함), 높이 = 그 달 들어와야 할 양
    const v = (c) => cell[`${pl}|${c}|${m}`] || { rec: 0, ord: 0, nw: 0 };
    const cs = codes.filter((c) => { const x = v(c); return x.rec + x.ord + x.nw >= 1; });
    const T = cs.reduce((a, c) => { const x = v(c); a.rec += x.rec; a.ord += x.ord; a.nw += x.nw; return a; }, { rec: 0, ord: 0, nw: 0 });
    const P = T.rec + T.ord + T.nw, F = T.rec + T.ord, pc = P ? Math.min(T.nw >= 0.5 ? 99 : 100, Math.round(F / P * 100)) : 0;   // 잔여가 있으면 100% 로 올리지 않음(01 소재와 같게)
    return `<div class="mv-h"><b>${pl === 'G' ? '도금 소재 (F/H)' : '컬러 구매 소재'}</b><span>${+m.slice(5)}월 확보 <b>${n0(F)}</b> / ${n0(P)}t (${pc}%)</span><span class="mv-s">입고 ${n0(T.rec)} · 발주 ${n0(T.ord)} · <span class="${T.nw >= 1 ? 'n' : ''}">미발주 ${n0(T.nw)}</span></span></div>`
      + (cs.length ? colChart(cs.map((c) => { const x = v(c), p = x.rec + x.ord + x.nw;
        return { name: nmf(c), a: x.rec, b: x.ord, plan: p, vals: [x.rec + x.ord, p, x.nw], neg: x.nw >= 1,
          tip: `${nmf(c)} ${+m.slice(5)}월 입고 계획 ${n0(p)}t = 입고 완료 ${n0(x.rec)} + 발주(입고 예정) ${n0(x.ord)} + 미발주 ${n0(x.nw)}` }; }), 170, ['확보', '필요', '미발주']) : '<p class="small muted">이 달 들어와야 할 소재 없음</p>');
  }
  function monthSum() {
    if (!$('s-msum').id) return;
    if (!MP) { $('s-msum').innerHTML = '<p class="small">소재 발주 자료가 없습니다.</p>'; return; }
    const PO_ = D.PO || {}, RV = msMode === 'grp' ? ((PO_.matGrp || {}).recv) : PO_.matRecv, POG = (PO_.matGrp || {}).po || {}, ms = D.months, ym = (d) => d.slice(0, 7);
    const cell = {}, add_ = (pl, c, m, k, t) => { if (!ms.includes(m) || t < 0.01) return; if (msMode === 'grp' && /^(미상|기타)/.test(c)) c = '기타'; const x = (cell[`${pl}|${c}|${m}`] = cell[`${pl}|${c}|${m}`] || { rec: 0, ord: 0, nw: 0 }); x[k] += t; };
    for (const [k, t] of Object.entries(RV || {})) { const [pl, c, d] = k.split('|'); if (msMode !== 'grp' && pl === 'G' && c === 'N') continue; if (d >= today) continue; add_(pl, c, ym(d), 'rec', t); }   // 11/13 점검: 오늘 실입고는 MES 입고 예정(arrs, 오늘 칸)에도 남아 있어 두 번 셈(도금 1,336t): 입고 완료 = 어제까지(01 소재와 같은 값)
    for (const a of MP.arrs || []) { if (a.plant === 'G' && a.code === 'N') continue; add_(a.plant, msMode === 'grp' ? (POG[a.po] || '기타(계약 부서 없음)') : a.code, ym(a.date < today ? today : a.date), 'ord', +a.t || 0); }
    for (const j of MP.J) {
      if (j.kind === 'pos' || j.short < 1) continue;
      const tot = (j.use || []).reduce((a, r) => a + (+r[3] || 0), 0), sh = {};
      for (const r of j.use || []) { const g = USE_G(j.plant, r[1]); sh[g] = (sh[g] || 0) + (tot > 0 ? (+r[3] || 0) / tot : 0); }
      if (!Object.keys(sh).length) sh['기타'] = 1;
      for (const x of j.split) if (x.t >= 1) { const m = ym(j.needBy < today ? today : j.needBy); if (msMode === 'grp') for (const [g, w] of Object.entries(sh)) add_(j.plant, g, m, 'nw', x.t * w); else add_(j.plant, j.code, m, 'nw', x.t); }
    }
    const nm = (c) => (msMode === 'grp' ? c : MP.codeNm(c)), html = [];
    for (const pl of ['G', 'C'].filter((p_) => UI.inScope(p_))) {
      const all = [...new Set(Object.keys(cell).filter((k) => k[0] === pl).map((k) => k.split('|')[1]))];
      const val = (c) => ms.reduce((a, m) => { const x = cell[`${pl}|${c}|${m}`]; return a + (x ? x.rec + x.ord + x.nw : 0); }, 0);
      const codes = (msMode === 'grp' ? [...GORD[pl].filter((g) => all.includes(g)), ...all.filter((g) => !GORD[pl].includes(g))] : all.sort((a, b) => val(b) - val(a))).filter((c) => val(c) >= 1);
      if (!codes.length) continue;
      html.push(`<div class="mss" data-dom="${pl}">${vMat(pl, codes, cell, ms.includes(mon) ? mon : ms[0], (c) => (msMode === 'grp' ? (GLB[c] || c) : MP.codeNm(c)))}</div>`);
    }
    const unk = Object.entries(cell).filter(([k]) => /\|(미상|기타)/.test(k)).reduce((a, [, x]) => a + x.rec + x.ord, 0);
    $('s-msum').innerHTML = `<h2>월별 소재 입고 계획 <small>입고 계획 = 입고 완료 + 발주(입고 예정) + 미발주</small><span class="unit">톤</span></h2>`
      + `<div class="seg" id="s-msm" style="margin:2px 0 8px"><button type="button" data-m="grp" aria-pressed="${msMode === 'grp'}">판매그룹별</button><button type="button" data-m="code" aria-pressed="${msMode === 'code'}">소재 유형별</button></div>`
      + (msMode === 'grp' ? `<p class="small muted">판매그룹: 미발주 = 그 소재를 쓰는 생산 계획의 판매그룹 비중으로 나눔 · 입고·발주 = 소재 발주의 판매 계약 → 계약 부서. 도금 소재인데 컬러 부서 계약이면 자가재.${unk >= 1 ? ` <b style="color:var(--warn)">판매그룹을 못 정한 입고·발주 ${n0(unk)}t는 "기타": 대부분 발주를 찾지 못한 입고(조회 범위 180일보다 오래된 발주, 또는 발주 없이 들어온 입고).</b>` : ''}</p>` : '')
      + (RV ? '' : '<p class="small" style="color:var(--warn)">입고 실적(MES 소재 입고)이 아직 게시되지 않았습니다: 다음 자동 실행부터 들어옵니다.</p>')

      + `<div class="mss2">${html.join('')}</div>`
      + vzLegend([['a', '입고 완료'], ['b', '발주(입고 예정)'], ['t', '미발주']]) + '<p class="small muted" style="margin:2px 0 0 46px">위 숫자 = 확보(입고+발주) / 입고 계획</p>';
    $('s-msm').querySelectorAll('button').forEach((b) => b.onclick = () => { msMode = b.dataset.m; monthSum(); });
  }

  // ---------- 판매그룹 출하·재고 요약(11/10 사용자 '답답하고 구분 안 됨'): 전체 한 줄 → 공장 묶음 → 그룹 줄(출하 진도 막대 · 재고 · 목표 대비 막대 · 상태), 문제 그룹이 위
  function shipSummary(GG, CC, NM) {
    const el = document.getElementById('s-shipsum'), S = D.shipSum; if (!el) return; if (!S || S.m !== mon) { el.innerHTML = ''; return; }
    const sd = S.kind === 'cur' ? S.aTo : S.end, pace = S.kind === 'cur' ? S.pace : S.kind === 'past' ? 100 : null;
    const one = (gs) => { let a = 0, p = 0, v = 0, t = 0, e = 0, has = false; for (const g of gs) { const x = S.v[g] || [0, 0, 0], w = D.sw[`${g}|${sd}`]; a += x[0]; p += x[2]; e += (S.due || {})[g] || 0; if (w) { has = true; v += w.v; t += w.tgt || 0; } }
      const pc = p ? Math.round(a / p * 100) : null, bp = pace == null || !p ? null : Math.round(e / p * 100), dp = pc != null && bp != null ? pc - bp : null, sr = has && t ? Math.round(v / t * 100) : null;
      const sh = dp == null ? 0 : dp < -15 ? 2 : dp < -5 ? 1 : 0, st = sr == null ? 0 : sr > 130 ? 2 : sr > 100 ? 1 : 0;
      return { a, p, v, t, e, has, pc, bp, dp, sr, lv: Math.max(sh, st), msg: sh && st ? '출하 미달 · 재고 초과' : sh ? '출하 기준선 대비 미달' : st ? '재고 목표 초과' : '정상' }; };
    const LV = ['ok', 'warn', 'bad'];
    const line = (nm, x, cls) => { const sx = Math.max(100, x.sr || 0, 130) * 1.08;
      return `<div class="sg-r ${cls}"><div class="sg-n">${nm}</div>`
        + `<div class="sg-s"><div class="sg-t"><b>${n0(x.a)}</b> / ${n0(x.p)}t${x.pc != null && S.kind !== 'fut' ? `<em>${x.pc}%</em>` : ''}</div><div class="sg-bar" title="${esc(`출하 실적 ${n0(x.a)}t / 월 계획 ${n0(x.p)}t${S.kind === 'cur' && x.bp != null ? ` · 출하 예정 ${n0(x.e)}t(${x.bp}%) · 차이 ${x.dp >= 0 ? '+' : '−'}${Math.abs(x.dp)}%p` : ''}`)}"><i class="${x.dp != null && x.dp < -15 ? 'bad' : x.dp != null && x.dp < -5 ? 'warn' : 'ok'}" style="width:${Math.min(100, x.pc || 0)}%"></i>${S.kind === 'cur' && x.bp != null ? `<u style="left:${Math.min(100, x.bp)}%"></u>` : ''}</div></div>`
        + (x.has ? `<div class="sg-k"><div class="sg-t"><b>${n0(x.v)}</b>t${x.sr != null ? ` / 목표 ${n0(x.t)}t<em class="${x.sr > 130 ? 'bad' : x.sr > 100 ? 'warn' : ''}">${x.sr}%</em>` : ''}</div>${x.sr != null ? `<div class="sg-bar" title="${esc(`재고 ${n0(x.v)}t / 목표 ${n0(x.t)}t`)}"><i class="${x.sr > 130 ? 'bad' : x.sr > 100 ? 'warn' : 'ok'}" style="width:${Math.min(100, x.sr / sx * 100)}%"></i><u style="left:${100 / sx * 100}%"></u></div>` : ''}</div>` : '<div class="sg-k"></div>')
        + `<div class="sg-st"><span class="sg-c ${LV[x.lv]}">${x.msg}</span></div></div>`; };
    const blk = (pl, lab, gs) => { if (!UI.inScope(pl)) return ''; const rows = gs.map((g) => [g, one([g])]).sort((p, q) => q[1].lv - p[1].lv || (p[1].dp || 0) - (q[1].dp || 0));
      return line(`${lab}`, one(gs), `sg-p ${pl}`) + rows.map(([g, x]) => line(NM[g].replace(/\(.*/, ''), x, 'sg-g')).join(''); };
    const all = [...(UI.inScope('G') ? GG : []), ...(UI.inScope('C') ? CC : [])];
    el.innerHTML = `<div class="sg-r sg-hd"><div>${S.kind === 'cur' ? `${md(S.aTo)}까지` : S.kind === 'past' ? '월말 결산' : '계획'}</div><div>출하 <small>실적 / 월 계획${S.kind === 'cur' ? ' · 선 = 출하 기준선(그룹 실적 패턴)' : ''}</small></div><div>${S.kind === 'cur' ? '재고' : '월말 재고'} <small>목표 대비 · 선 = 목표</small></div><div>상태</div></div>`
      + (UI.inScope('G') && UI.inScope('C') ? line('전체', one(all), 'sg-all') : '') + blk('G', '도금', GG) + blk('C', '컬러', CC);
  }

  // ---------- 이번 달 진행(2026-10-20 회의: 도금 생산·출하, 컬러 생산·출하 4개 그래프) ----------
  /* 11/3 사용자 '10월 고르면 10월 말 기준, 12월은 실적 0·월 계획만': 이번 달이 아닌 달 = 그 달 일별 자료(지난 날 실적 + 잔여일 계획)와 월 물량 계획(LP)으로 */
  const GMAP = { 도금수출: 'G수출', 도금국내: 'G국내', 자동차내수: 'G자동차', 자동차수출: 'G자동차', 자가재: 'G자가재', 건재수출: 'C수출', 가전수출: 'C수출', 가전내수: 'C수출', 주문재: 'C건재', 계획재: 'C건재', 수요개발: 'C수요' };
  const GNM = { G수출: '도금수출', G국내: '도금국내', G자동차: '자동차', G자가재: '자가재', C수출: '컬러수출', C건재: '컬러건재', C수요: '수요개발' };
  function progressMonth() { progress(); }
  // 11/3 사용자 '모든 달 같은 틀·그래프 적당한 크기·숫자 맞게': 달마다 KPI 4칸 + 작은 막대 4개(도금·컬러 × 생산·출하). 지난 달 = 월말 실적, 이번 달 = 실적 + 남은 계획, 다음 달 = 계획만
  function progress() {
    if (!$('s-prog').id) return;
    const m = mon, cur = today.slice(0, 7), kind = m < cur ? 'past' : m === cur ? 'cur' : 'fut', end = D.days.filter((d) => d.slice(0, 7) === m).pop() || '';
    const PO = D.PO || {}, GR = Object.fromEntries((PO.groups || []).map((g) => [g.key, g]));
    const act = {}, pln = {}, AD = {}, PD_ = {};   // 11/17 재검토: 그룹·날짜 칸마다 정수로 반올림해 더함(01 일별 가동계획·수주 관제와 같은 규칙, 11/13 사용자)
    for (const [k, x] of Object.entries(D.pl)) { const d = k.split('|')[1]; if (d.slice(0, 7) !== m) continue; for (const [c, t] of Object.entries(x.cls || {})) { const g = GMAP[c]; if (!g) continue; if (kind === 'past' || x.act) AD[`${g}|${d}`] = (AD[`${g}|${d}`] || 0) + t; else PD_[`${g}|${d}`] = (PD_[`${g}|${d}`] || 0) + t; } }
    for (const [k, x] of Object.entries(D.co)) { const d = k.split('|')[1]; if (d.slice(0, 7) !== m) continue; for (const [c, t] of Object.entries(x.g || {})) { const g = GMAP[c]; if (!g) continue; if (kind === 'past' || x.act) AD[`${g}|${d}`] = (AD[`${g}|${d}`] || 0) + t; else PD_[`${g}|${d}`] = (PD_[`${g}|${d}`] || 0) + t; } }
    for (const [k, v] of Object.entries(AD)) { const g = k.split('|')[0]; act[g] = (act[g] || 0) + Math.round(v); }
    for (const [k, v] of Object.entries(PD_)) { const g = k.split('|')[0]; pln[g] = (pln[g] || 0) + Math.round(v); }
    const P = D.V.plan || {}, mi = D.months.indexOf(m), MPn = (PO.monthPlan || {})[m] || {};
    const mp = (g, k) => { const x = MPn[g] || {}; if (k === 'prod' && x.prod != null) return x.prod; if (k === 'sales' && x.ship != null) return x.ship; const r = (P[g] || [])[mi]; return r ? r[k] || 0 : 0; };
    const SD = PO.shipDay, shipA = (g) => (SD && SD.g && SD.g[g] ? Object.entries(SD.g[g]).filter(([d]) => d.slice(0, 7) === m).reduce((a, [, v]) => a + v, 0) : 0);
    const val = (g, k) => {   // [진한(실적), 옅은(남은 계획), 월 계획]
      if (k === 'prod') {   // 11/13 사용자 결정: 월 계획 = 지금 계획의 그 달 합(실적 + 앞날 가동 캘린더 계획, 그룹 배정)
        if (kind === 'cur') { const sk = Object.keys(GMAP).filter((c) => GMAP[c] === g).map((c) => (c.startsWith('자동차') ? '자동차' : c)), gm = D.SJ && D.SJ.month === m && UI.grpMon && UI.grpMon(D.SJ, [...new Set(sk)]);
          if (gm) return [gm.act, Math.max(0, gm.mon - gm.act), gm.mon];
          const a = act[g] != null ? act[g] : GR[g] && GR[g].prod ? GR[g].prod.actual : 0; return [a, pln[g] || 0, a + (pln[g] || 0)]; }
        return kind === 'past' ? [act[g] || 0, 0, act[g] || 0] : [0, (act[g] || 0) + (pln[g] || 0), (act[g] || 0) + (pln[g] || 0)];
      }
      const p = kind === 'cur' && GR[g] && GR[g].ship ? GR[g].ship.month : mp(g, 'sales');
      if (kind === 'fut') return [0, p, p];
      const a = kind === 'cur' && GR[g] && GR[g].ship && GR[g].ship.actual != null ? GR[g].ship.actual : shipA(g); return [a, kind === 'cur' ? Math.max(0, p - a) : 0, p];   // 11/17: 이달 출하 = 판생속보 누계(모든 화면 같은 값)
    };
    const groups = ['G수출', 'G국내', 'G자동차', 'G자가재', 'C수출', 'C건재', 'C수요'].filter((g) => UI.inScope(g[0]));
    const keys = (pl, k) => groups.filter((g) => g[0] === pl && (k === 'prod' || !['G자가재', 'C수요'].includes(g)));
    const tot = (pl, k) => keys(pl, k).reduce((a, g) => { const v = val(g, k); return [a[0] + v[0], a[1] + v[1], a[2] + v[2]]; }, [0, 0, 0]);
    const W = k => (k === 'prod' ? '생산' : '출하');
    const shipSrc = (Object.values(MPn).find((x) => x.shipSrc) || {}).shipSrc || (kind === 'cur' ? '판생속보' : 'TF 판매계획');
    // 11/10: 타일 = 실적 · 월 계획(이름에 기준) · 월말(실적 + 남은 일별 계획) · 차이 한 줄(±5% 넘으면 색). 경과일 기준 = 실적일 ÷ 그 달 일수
    const tfPlan = kind === 'cur' ? Object.values(GR).some((g) => /월 계획/.test((g.prod || {}).afterSrc || '')) : Object.values(MPn).some((x) => /TF/.test(x.prodSrc || ''));
    const aTo = (PO.groupDaily || {}).asOf || (Object.values(GR).find((g) => g.prod && g.prod.asOf) || { prod: {} }).prod.asOf || add(today, -1);
    const pace = kind === 'cur' && end ? Math.round(Math.min(+end.slice(8), Math.max(0, +aTo.slice(8) * (aTo.slice(0, 7) === m))) / +end.slice(8) * 100) : null;
    const sg = (v, u) => `${v >= 0 ? '+' : '−'}${n0(Math.abs(v))}${u}`;
    // 11/10 사용자 '단순 출하 기준': 출하 진도 기준선 = 그날까지 출하 예정 누계(pages.ship_due: 수출분 = 배 출항 예정, 내수분 = 경과일). 없으면 경과일
    const due = (g) => { const [, , p] = val(g, 'ship'), x = kind === 'cur' && GR[g] && GR[g].ship; return x && x.due != null ? x.due : p * (kind === 'past' ? 100 : pace || 0) / 100; };
    const kpi = (pl, k) => { const [a, b, p] = tot(pl, k), big = kind === 'fut' ? b : a, pc = p ? Math.round((kind === 'fut' ? b : a) / p * 100) : null;
      const pn = k === 'prod' ? (tfPlan ? '판매 기준 월 계획' : '월 계획') : `${/속보/.test(shipSrc) ? '판생속보' : '판매'} 월 계획`;
      let l2 = '', l3 = '';
      if (kind === 'cur' && k === 'prod') { const e = a + b, df = e - p, big5 = p && Math.abs(df) > p * 0.05;
        l2 = `월말 전망(현 계획) <b>${n0(e)}</b>t`; l3 = `<span class="pk-d ${big5 ? (df > 0 ? 'warn' : 'neg') : ''}">${sg(df, 't')} ${big5 ? (df > 0 ? '초과 예상' : '미달 예상') : '· 계획 수준'}</span>`; }
      else if (kind === 'cur') { const du = keys(pl, k).reduce((s, g) => s + due(g), 0), bp = p ? Math.round(du / p * 100) : null, dp = pc != null && bp != null ? pc - bp : null;
        l2 = `남은 계획 <b>${n0(b)}</b>t`; l3 = dp == null ? '' : `<span class="pk-d ${dp < -5 ? 'neg' : ''}" title="${esc(`출하 기준선 ${n0(du)}t(${bp}%): 그룹 출하 실적 패턴(최근 완결 월 평균)`)}">출하 예정 대비 ${sg(dp, '%p')}</span>`; }
      else if (kind === 'past') { const df = a - p, big5 = p && Math.abs(df) > p * 0.05;
        l3 = `<span class="pk-d ${big5 ? (df > 0 ? 'warn' : 'neg') : ''}">${sg(df, 't')} ${big5 ? (df > 0 ? '초과' : '미달') : '· 계획 수준'}</span>`; }
      return `<div class="pk" data-dom="${pl}"><div class="pk-h">${pl === 'G' ? '도금' : '컬러'} ${W(k)}</div><div class="pk-v">${n0(big)}<small>t</small>${kind !== 'fut' && pc != null ? `<em>${pc}%</em>` : ''}</div>`
        + `<div class="pk-s">${pn} <b>${n0(p)}</b>t</div>${l2 ? `<div class="pk-s">${l2}</div>` : ''}${l3 ? `<div class="pk-s">${l3}</div>` : ''}</div>`; };
    // 가장 뒤처진 그룹(생산·출하 하나씩): 이번 달 = 기준(생산 경과일 · 출하 예정 누계)보다 모자란 톤이 가장 큰 그룹, 지난 달 = 월 계획에 가장 못 미친 그룹
    const lagOf = (k) => ['G', 'C'].flatMap((pl) => keys(pl, k)).map((g) => { const [a, , p] = val(g, k), e = k === 'ship' ? due(g) : p * pace / 100;
      return { g, a, p, pc: p ? Math.round(a / p * 100) : null, bp: p ? Math.round(e / p * 100) : null, gap: kind === 'cur' ? e - a : p - a }; })
      .filter((x) => x.p > 0 && (kind === 'cur' ? x.pc - x.bp < 0 && x.gap >= 0.5 : x.gap > x.p * 0.05)).sort((x, y) => y.gap - x.gap)[0];
    const lagG = {}, LG = ['prod', 'ship'].map((k) => [k, lagOf(k)]);
    const lagLine = kind === 'fut' || (kind === 'cur' && pace == null) ? '' : `<div class="cc-r ${LG.some(([, x]) => x) ? 'bad' : 'ok'}"><span class="cc-h">가장 뒤처진 그룹${kind === 'cur' ? `<small title="생산 기준 = 월 계획 × 경과일, 출하 기준 = 그룹 출하 실적 패턴">${md(aTo)}까지 · 경과 ${pace}%</small>` : '<small>월 계획 대비</small>'}</span>`
      + LG.map(([k, x]) => { if (x) lagG[`${x.g}|${k}`] = 1;
        return `<span class="cc-i"><i>${W(k)}</i>${x ? `<b class="neg">${GNM[x.g]} ${x.pc}%</b> ${kind === 'cur' ? `기준 ${x.bp}% · <b class="neg">${n0(x.gap)}t</b> 미달` : `${sg(x.a - x.p, 't')}`}` : `<b class="pos">${kind === 'cur' ? '전 그룹 기준 이상' : '전 그룹 계획 수준'}</b>`}</span>`; }).join('') + '</div>';
    // 어제 실적 한 줄(11/11 사용자 '어제 실적은 이랬구나'): 마지막 실적일 라인별 생산 · 판매그룹 출하
    let yLine = '';
    if (kind === 'cur') {
      const yd = aTo, lt = (src, l) => { const x = src[`${l}|${yd}`]; return x && x.act ? x.t || 0 : null; }, SDg = (SD && SD.g) || {};
      const part = (pl, src, ls) => { const v = ls.map((l) => [l, lt(src, l)]); if (v.every(([, t]) => t == null)) return '';
        const T = v.reduce((a, [, t]) => a + (t || 0), 0); return `<span class="cc-i"><i>${pl === 'G' ? '도금' : '컬러'} 생산</i><b>${n0(T)}</b>t <span title="라인별">(${v.filter(([, t]) => t != null && t >= 0.5).map(([l, t]) => `${l.slice(0, 2)} ${n0(t)}`).join(' · ') || '생산 없음'})</span></span>`; };
      const shp = (pl) => { const gs = groups.filter((g) => g[0] === pl); if (!SD || !(SD.asOf >= yd)) return ''; return `<span class="cc-i"><i>${pl === 'G' ? '도금' : '컬러'} 출하</i><b>${n0(gs.reduce((a, g) => a + ((SDg[g] || {})[yd] || 0), 0))}</b>t</span>`; };
      const body = ['G', 'C'].filter((pl) => UI.inScope(pl)).map((pl) => part(pl, pl === 'G' ? D.pl : D.co, pl === 'G' ? ['1CGL', '2CGL'] : ['1CCL', '2CCL', '3CCL', '4CCL'])).join('')
        + ['G', 'C'].filter((pl) => UI.inScope(pl)).map(shp).join('');
      if (body) yLine = `<div class="cc-r"><span class="cc-h">전일 실적<small>${md(yd)}(${WD[wd(yd)]})</small></span>${body}</div>`;
    }
    D.shipSum = { m, kind, pace, aTo, end, v: Object.fromEntries(['G', 'C'].flatMap((pl) => keys(pl, 'ship')).map((g) => [g, val(g, 'ship')])),
      due: Object.fromEntries(['G', 'C'].flatMap((pl) => keys(pl, 'ship')).map((g) => [g, kind === 'fut' ? null : due(g)])) };
    const LB = kind === 'past' ? ['실적', '월 계획', '차이'] : kind === 'cur' ? ['실적', '월 계획', '남은 계획'] : ['계획', '월 계획'];
    const chart = (pl, k) => { const ks = keys(pl, k); if (!ks.length) return '';
      return `<div class="pgv" data-dom="${pl}"><h3>${pl === 'G' ? '도금' : '컬러'} ${W(k)}</h3>` + colChart(ks.map((g) => { const [a, b, p] = val(g, k);
        return { name: GNM[g].replace(/^(도금|컬러)(?=수출|국내|건재)/, '').replace('자동차강판', '자동차'), a, b, plan: p, pc: kind === 'fut' ? null : (p ? Math.round(a / p * 100) : null), neg: kind === 'past' && a < p - 0.5, lag: !!lagG[`${g}|${k}`],
          vals: kind === 'past' ? [a, p, a - p] : kind === 'cur' ? [a, p, b] : [b, p],
          cap: k === 'prod' && !p && a + b > 0 ? '계획 0' : '',
          tip: `${GNM[g]} ${+m.slice(5)}월 ${W(k)}: 실적 ${n0(a)}t · ${kind === 'cur' ? `남은 계획 ${n0(b)}t · ` : ''}월 계획 ${n0(p)}t${k === 'prod' && ((kind === 'cur' && GR[g] && GR[g].prod && GR[g].prod.note) || (MPn[g] || {}).prodNote) ? ` · ${(kind === 'cur' && GR[g] && GR[g].prod && GR[g].prod.note) || (MPn[g] || {}).prodNote}` : ''}` }; }), 110, LB) + '</div>'; };
    const sub = kind === 'past' ? `${md(end)} 월말 기준` : kind === 'cur' ? `${md(today)} 현재` : '실적 없음 · 계획만';
    const L = kind === 'past' ? [['a', '실적'], ['p', '월 계획']] : kind === 'cur' ? [['a', '실적'], ['b', '남은 계획'], ['p', '월 계획']] : [['b', '계획'], ['p', '월 계획']];
    if (V2()) {   // 새 양식: 공장·지표별 표 + 그룹별 표(같은 숫자 한 번), 그래프는 접기
      const ms = D.days.filter((d) => d.slice(0, 7) === m), dash = '<td class="n mu">-</td>';
      const shipE = (pl) => keys(pl, 'ship').reduce((s, g) => s + ms.reduce((a, d) => a + gshipF(g, d).t, 0), 0);   // 실적 + 잔여일 계획 출고 = 아래 출하 캘린더 '계'
      const bpOf = (pl, k) => { const p = tot(pl, k)[2]; if (kind !== 'cur' || !p) return null; return k === 'prod' ? pace : Math.round(keys(pl, k).reduce((s, g) => s + due(g), 0) / p * 100); };
      const prog = (a, p, bp) => { if (kind === 'fut' || !p) return dash; const pc = Math.round(a / p * 100), low = kind === 'cur' ? bp != null && pc - bp < -5 : a < p * 0.95;
        return `<td class="n"><span class="${low ? 'neg' : ''}">${pc}%</span>${kind === 'cur' && bp != null ? `<small class="mu l2">기준 ${bp}%</small>` : ''}</td>`; };
      // 11/13 사용자 결정: 생산 '월 계획' = 지금 계획의 그 달 합계(지난 날 실적 + 앞날 현재 계획 = 아래 가동 캘린더 '계'), 진도 = 실적 ÷ 월 계획,
      // 작은 글씨 = 전일까지 월차(그 달 첫 판: 01 일별 가동계획 '월차' 판) 계획 대비. 판매 기준 월 생산량(TF 공식)은 기준 아님: 마우스 올림에만
      const PLL = { G: ['1CGL', '2CGL'], C: ['1CCL', '2CCL', '3CCL', '4CCL'] };
      const prodNow = (pl) => { const src = pl === 'G' ? D.pl : D.co; let p = 0, a = 0;
        for (const l of PLL[pl]) for (const d of ms) { const x = src[`${l}|${d}`], t = Math.round((x && x.t) || 0); p += t; if (x && x.act) a += t; } return [a, p]; };
      const M0 = (D.M0 || {})[m], m0Of = (pl, to) => (M0 ? PLL[pl].reduce((s, l) => s + ms.filter((d) => !to || d <= to).reduce((q, d) => q + Math.round(((M0.c[`${l}|${d}`] || [])[0]) || 0), 0), 0) : null);
      const r1 = (pl, k) => {
        if (k === 'prod') { const [a, p] = prodNow(pl), m0 = m0Of(pl), m0t = kind === 'fut' ? null : m0Of(pl, kind === 'cur' ? aTo : null), tf = keys(pl, k).reduce((q, g) => q + (tfOf(g) || 0), 0);
          const pc = p ? Math.round(a / p * 100) : null, vs = m0t ? Math.round(a / m0t * 100) : null, df = m0 != null ? p - m0 : null;
          const tipP = `월 계획 = 지금 계획의 ${+m.slice(5)}월 합계(지난 날 실적 + 앞날 현재 계획 = 아래 가동 캘린더 계)${tf ? ` · 참고: 판매 기준 월 생산량(TF 공식) ${n0(tf)}t` : ''}`;
          return `<tr><td>${pl === 'G' ? '도금' : '컬러'} 생산</td><td class="n" title="${esc(tipP)}">${n0(p)}</td>${kind === 'fut' ? dash + dash : `<td class="n">${n0(a)}</td><td class="n" title="${esc(`큰 숫자 = 실적 ÷ 월 계획 · 작은 글씨 = ${kind === 'cur' ? `${md(aTo)}까지 ` : ''}월차 계획 ${m0t != null ? n0(m0t) + 't ' : ''}대비`)}"><span>${pc}%</span>${vs != null ? `<small class="mu l2">월차 대비 <b class="${vs < 95 ? 'neg' : ''}">${vs}%</b></small>` : ''}</td>`}`
            + `<td class="n" title="${esc(M0 ? `월차 = ${M0.at.slice(5, 10).replace('-', '/')} 첫 게시 계획의 ${+m.slice(5)}월 합계` : '이 달 월차(첫 게시 계획) 자료 없음')}">${m0 != null ? `<small class="mu">월차</small> ${n0(m0)}` : '-'}</td><td class="n" title="지금 월 계획 − 월차">${df != null ? sg(df, '') : '-'}</td></tr>`; }
        const [a, b, p] = tot(pl, k), bp = bpOf(pl, k);
        const e = kind === 'past' ? a : shipE(pl), df = e - p;
        const et = '출하 실적 + 잔여일 계획 출고(아래 출하 캘린더 계와 같은 값)';
        return `<tr><td>${pl === 'G' ? '도금' : '컬러'} 출하</td><td class="n" title="${esc(shipSrc)} 월 계획">${n0(p)}</td>${kind === 'fut' ? dash : `<td class="n">${n0(a)}</td>`}${prog(a, p, bp)}`
          + `<td class="n" title="${et}"><small class="mu">전망</small> ${n0(e)}</td><td class="n" title="전망 − 월 계획"><span class="${p && df < -p * 0.05 ? 'neg' : ''}">${sg(df, '')}</span></td></tr>`; };
      const PLs = ['G', 'C'].filter((pl) => UI.inScope(pl));
      const GNv = { G수출: '도금수출', G국내: '도금국내', G자동차: '자동차', G자가재: '도금 자가재', C수출: '컬러 수출·가전', C건재: '컬러건재', C수요: '수요개발' };
      const GTv = { C수출: '컬러건재수출 + 컬러가전수출 + 컬러가전내수(월 계획이 이 묶음 단위)', C건재: '컬러건재 주문재 + 계획재' };
      const tfOf = (g) => (kind === 'cur' && GR[g] && GR[g].prod ? GR[g].prod.month : mp(g, 'prod'));   // 판매 기준 월 생산량(TF 공식): 참고만
      const r2 = (g) => { const hasS = keys(g[0], 'ship').includes(g), [pa, , pp] = val(g, 'prod'), tf = tfOf(g), [sa, , spp] = hasS ? val(g, 'ship') : [0, 0, 0];
        const cl = (a, p, k) => (kind === 'fut' ? dash + dash : `<td class="n">${n0(a)}</td>` + prog(a, p, kind === 'cur' && p && k === 'ship' ? Math.round(due(g) / p * 100) : null).replace(/<small[^]*?<\/small>/, ''));
        return `<tr><td${GTv[g] ? ` title="${GTv[g]}"` : ''}>${GNv[g]}</td><td class="n" title="${esc(`지금 계획 그룹 합(실적 + 앞날 계획) · 참고: 판매 기준 월 생산량(TF 공식) ${n0(tf)}t${(GR[g] && GR[g].prod && GR[g].prod.note) ? ' · ' + GR[g].prod.note : ''}`)}">${n0(pp)}</td>${cl(pa, pp, 'prod')}<td class="n sep">${hasS ? n0(spp) : '-'}</td>${hasS ? cl(sa, spp, 'ship') : dash + dash}</tr>`; };
      const cg = (ws) => `<colgroup>${ws.map((w) => `<col${w ? ` style="width:${w}px"` : ''}>`).join('')}</colgroup>`;
      const hTip = `% = 실적 ÷ 월 계획 · 생산 월 계획 = 지금 계획의 그 달 합계(실적 + 앞날 계획), 작은 글씨 = 전일까지 월차(첫 게시 계획) 대비 · 출하 기준 = 그룹 출하 실적 패턴(출하 기준선), 빨강 = 기준보다 5%p 넘게 뒤처짐 · 출하 월 계획 = ${shipSrc}`;
      $('s-prog').innerHTML = `<h2 title="${esc(hTip)}">${+m.slice(5)}월 ${kind === 'past' ? '결산' : kind === 'cur' ? '진행' : '계획'} <small>${sub}</small><span class="unit">톤</span></h2>`
        + `<div class="v2p"><div class="scroll"><table class="v2t">${cg([130, 100, 100, 136, 140, 90])}<thead><tr><th>공장·지표</th><th class="n">월 계획</th><th class="n">실적</th><th class="n">진도</th><th class="n">비교 계획</th><th class="n">차이</th></tr></thead><tbody>`
        + PLs.map((pl) => r1(pl, 'prod')).join('') + PLs.map((pl) => r1(pl, 'ship')).join('') + '</tbody></table></div>'
        + `<div class="scroll"><table class="v2t">${cg([170, 104, 104, 80, 104, 104, 80])}<thead><tr><th>판매그룹</th><th class="n">생산 월 계획</th><th class="n">생산 실적</th><th class="n">생산 진도</th><th class="n sep">출하 계획</th><th class="n">출하 실적</th><th class="n">출하 진도</th></tr></thead><tbody>`
        + groups.map(r2).join('') + '</tbody></table></div></div>'
        + `<details class="v2g"><summary>그래프</summary><div class="pgv4">${['G', 'C'].map((pl) => UI.inScope(pl) ? chart(pl, 'prod') : '').join('')}${['G', 'C'].map((pl) => UI.inScope(pl) ? chart(pl, 'ship') : '').join('')}</div><div class="pgl">${vzLegend(L)}</div></details>`;
      return;
    }
    $('s-prog').innerHTML = `<h2>${+m.slice(5)}월 ${kind === 'past' ? '결산' : kind === 'cur' ? '진행' : '계획'} <small>${sub}</small><span class="unit">톤</span></h2>`
      + `<div class="concl">${lagLine}${yLine}</div>`
      + `<div class="pks">${['G', 'C'].filter((pl) => UI.inScope(pl)).flatMap((pl) => [kpi(pl, 'prod')]).join('')}${['G', 'C'].filter((pl) => UI.inScope(pl)).map((pl) => kpi(pl, 'ship')).join('')}</div>`
      + `<div class="pgv4">${['G', 'C'].map((pl) => UI.inScope(pl) ? chart(pl, 'prod') : '').join('')}${['G', 'C'].map((pl) => UI.inScope(pl) ? chart(pl, 'ship') : '').join('')}</div>`
      + `<div class="pgl">${vzLegend(L)}<span class="small muted">% = 실적 ÷ 월 계획 · 생산 월 계획 = ${tfPlan ? 'F3 공식' : '최신 가동계획'} · 출하 월 계획 = ${esc(shipSrc)}: 기준·사양은 맨 아래</span></div>`;
  }

  /* 소재 관제(11/3 사용자 '관제: 그룹별로 한눈에'): published/mat_order.enc.json: groups(판매그룹 × 소재 상태) + rows(계획재 소재 사양별 판정) */
  const OJS = { late: ['발주 지연', 'oj-late'], soon: ['2주 안 발주', 'oj-go'], plan: ['발주 예정', 'oj-plan'], ok: ['충분', 'oj-ok'] };
  // 11/3 사용자 '소재 관제 UI 왜 이러노': 한 표로: 줄 = 소재(발주 마감 순), 칸 = 판매그룹별 3달 사용량(색 = 그 소재 상태). 그룹 표·소재 표 따로(같은 부족이 그룹마다 반복)였던 것을 합침
  function orderJudge(MO) {
    const el = document.getElementById('s-ojudge'); if (!el) return;
    const GV = MO && MO.groups;
    if (!GV) { el.innerHTML = '<h2>부족·발주 마감</h2><p class="small">자료가 없습니다: 매일 아침 자동 점검 뒤 채워집니다.</p>'; return; }
    const dot = (st) => `<span class="oj-dot ${OJS[st][1]}">${OJS[st][0]}</span>`;
    const ms = UI.matView(MO).filter((m) => UI.inScope(m.plant));   // 11/10: 상태·마감 = 공통 기준(UI.matView: 규격별 마감 지남(CGI·F/H GI/GL)도 상태에 반영, 예전엔 머리 6개·표 4개)
    const LT = UI.matLate(MO.late);                       // 마감 지남 = 공통 기준(ui/shell.js UI.matLate, 11/8: 부족·조치·수주 관제·계획재와 같은 값)
    const kpi = (st) => { const xs = ms.filter((m) => m.st === st), t = xs.reduce((a, m) => a + (m.short || 0), 0);
      if (st === 'late') return `<div class="oj-b ${OJS[st][1]}" title="${esc(LT ? LT.tip : '')}"><div class="oj-bh">${OJS[st][0]}</div><div class="oj-n">${xs.length}<small>개 소재</small></div><div class="oj-bs">${LT ? `발주 지연 ${n0(LT.t)}t` : '다음 자동 실행부터'}</div></div>`;
      return `<div class="oj-b ${OJS[st][1]}"><div class="oj-bh">${OJS[st][0]}</div><div class="oj-n">${xs.length}<small>개 소재</small></div><div class="oj-bs">${st === 'ok' ? '3달 재고·입고 예정으로 충분' : `3달 발주 필요 ${n0(t)}t`}</div></div>`; };
    const dlCell = (m) => { if (!m.deadline) return '<span class="muted">–</span>';   // 11/9 회의 F14: 정해진 발주일 · 발주 기간이면 매일 알람
      const nx = m.next && m.next !== m.deadline ? `<div class="oj-nx">다음 ${md(m.next)}${m.nextT >= 1 ? ` · ${n0(m.nextT)}t` : ''}</div>` : '';
      return m.st === 'late' ? `<b class="neg">${md(m.deadline)} 지남</b>${nx}${m.orderNow ? '<div class="oj-now">이번 발주 기간</div>' : ''}` : `<b>${md(m.deadline)}</b>${m.nextT >= 1 ? `<div class="oj-nx">${n0(m.nextT)}t</div>` : ''}${m.orderNow ? '<div class="oj-now">이번 발주 기간</div>' : ''}`; };
    const block = (pl, title) => {
      const gs = GV.groups.filter((g) => g.plant === pl), rows = ms.filter((m) => m.plant === pl);
      if (!gs.length || !rows.length || !UI.inScope(pl)) return '';
      const U = {}; gs.forEach((g) => g.mats.forEach((m) => { U[`${g.group}|${m.key}`] = m.use; }));
      const SM = Object.fromEntries(ms.map((m) => [m.key, m.st]));
      const gst = (g) => g.mats.map((m) => SM[m.key] || m.st).sort((a, b) => ['late', 'soon', 'plan', 'ok'].indexOf(a) - ['late', 'soon', 'plan', 'ok'].indexOf(b))[0] || 'ok';
      const short = (g) => g.replace('컬러수출', '수출').replace('컬러건재 ', '건재 ');
      const cell = (g, m) => { const u = U[`${g.group}|${m.key}`]; return u >= 1 ? `<td class="r nw oj-u ${m.st !== 'ok' ? OJS[m.st][1] : ''}" title="${esc(`${g.group} · ${m.name} 3달 사용 ${n0(u)}t`)}">${n0(u)}</td>` : '<td class="r oj-0">·</td>'; };
      const tr = (m) => `<tr><td class="nw"><b>${esc(m.name)}</b></td><td class="nw">${m.pos ? '<span class="oj-dot oj-ok" title="AL-STS 임가공: 포스코가 소재 지급, 우리 발주 아님">포스코 지급</span>' : dot(m.st)}</td>`
        + `<td class="nw">${dlCell(m)}</td>`
        + `<td class="r nw">${m.lateT >= 0.5 ? `<b class="neg">${n0(m.lateT)}</b>` : '<span class="muted">–</span>'}</td>`
        + `<td class="r nw">${m.short ? n0(m.short) : '<span class="muted">–</span>'}</td>`
        + `<td class="nw muted">${m.first ? `${md(m.first)}부터` : ''}</td>`
        + gs.map((g) => cell(g, m)).join('')
        + `<td class="r nw" title="${esc(`업체 ${(m.sup || []).filter(Boolean).join(', ') || '정보 없음'}\n필요 ${n0(m.need)} · 재고 ${n0(m.stock)} · 입고 예정 ${n0(m.arr)}${m.rule ? `\n${m.rule}` : ''}\n리드타임 ${m.lt}일 + 투입 여유 ${m.safe || (pl === 'G' ? 5 : 7)}일${m.ltDef ? '\n업체 기준정보 없음: 기본 35일' : ''}`)}">${m.lt}일${m.ltDef ? ' <span class="oj-def">기본</span>' : ''}</td></tr>`;
      const head = `<tr><th>소재</th><th>상태</th><th>발주 마감</th><th class="r" title="발주 지연 = 원래 발주 마감이 지난 부족량(오늘 발주해도 필요일보다 늦게 들어옴)">발주 지연(t)</th><th class="r" title="3달 필요 − 재고 − 입고 예정. 경고 아님(11/9 회의 F13)">3달 발주 필요(t)</th><th>부족 시작</th>${gs.map((g) => `<th class="r oj-gh" title="${esc(g.group)}">${esc(short(g.group))}</th>`).join('')}<th class="r">리드타임</th></tr>`
        + `<tr class="oj-gst"><td colspan="6" class="muted">판매그룹 상태 · 3달 소재 필요(t)</td>${gs.map((g) => `<td class="r nw">${dot(gst(g))}<div class="oj-gn">${n0(g.need)}</div></td>`).join('')}<td></td></tr>`;
      return `<h3 class="oj-h">${title}</h3><div class="oj-wrap"><table class="oj-t oj-mx"><thead>${head}</thead><tbody>${rows.map(tr).join('')}</tbody></table></div>`;
    };
    const spec = UI.inScope('C') ? specTbl(MO) : '';
    el.innerHTML = `<h2>부족·발주 마감 <small>${md(GV.from)}~${md(GV.to)} 3달 · 기준 ${md(MO.today || GV.from)} · 발주 마감 = 정해진 발주일(P-FH 화 · 그 외 월 · 수입 10~20일)</small></h2>
      <div class="oj-sum">${['late', 'soon', 'plan', 'ok'].map(kpi).join('')}</div>
      ${block('G', '도금 소재 (F/H · 도금용 SUS)')}${block('C', '컬러 구매 소재')}
      ${spec ? `<details class="oj-det"><summary>컬러건재 계획재 소재 사양별 판정</summary>${spec}</details>` : ''}`;
  }
  function specTbl(MO) {
    const rows = (MO.rows || []).filter((r) => r.judge !== '발주 안 함').sort((a, b) => (+b.thk - +a.thk) || (+b.wdt - +a.wdt));   // 12/9 사용자 '모든 표 내림차순'(docs/16 규칙 29): 두께 → 폭 내림차순
    if (!rows.length) return '';
    const J = { '발주': 'oj-go', '확인(마감 지남)': 'oj-late' };
    return `<div class="oj-spec-h">계획재 소재 사양: 발주 필요·발주 지연 ${rows.length}건</div><table class="oj-t oj-st"><thead><tr><th>소재(두께×폭)</th><th>구매</th><th>판정</th><th class="r">3달 필요</th><th class="r">재고</th><th class="r">발주 완료분</th><th class="r">3달 발주 필요</th><th class="r">발주 지연</th><th>발주 → 입고</th></tr></thead><tbody>`
      + rows.map((r) => `<tr><td class="nw"><b>${r.thk} × ${r.wdt}</b></td><td class="nw">${esc(r.mat)}</td><td class="nw"><span class="oj-dot ${J[r.judge] || 'oj-plan'}">${r.judge === '발주' ? '지금 발주' : '발주 지연'}</span></td><td class="r nw">${n0(r.need)}</td><td class="r nw">${n0(r.stock)}</td><td class="r nw">${n0(r.po)}</td><td class="r nw">${n0(r.gap)}</td><td class="r nw">${r.late >= 0.5 ? `<b class="neg">${n0(r.late)}</b>` : '<span class="muted">–</span>'}</td><td class="nw">${r.order ? `${r.order[0] === r.order[1] ? md(r.order[0]) : `${md(r.order[0])}~${md(r.order[1])}`} → ${md(r.arrive)}` : ''}</td></tr>`).join('') + '</tbody></table>';
  }

  async function render(W, pw) {
    await UI.ready(); today = UI.today(W.asOf && add(String(W.asOf).slice(0, 10), 1));   // 기준일 = 마지막 자료 생산일(시계 날짜 아님)
    D = prep(W);
    D.live = await live(pw);
    if ($('s-det2')) { try { const fe = await GP.latest('fh_po.enc.json'); FHP = fe ? await GP.decryptJSON(fe, pw) : null; } catch (e) { FHP = null; } }   // 소재 발주 → 계약·판매그룹·목적지(tools/fh_po_detail.py)
    let MOx = null;
    if (document.getElementById('s-ojudge')) { try { const me = await GP.latest('mat_order.enc.json'); MOx = me ? await GP.decryptJSON(me, pw) : null; orderJudge(MOx); } catch (e) { orderJudge(null); } }
    if (!render.sub) { render.sub = true; UI.onScope(() => { if (!D) return; if (document.getElementById('s-ojudge')) orderJudge(MOx); weekBox(); progress(); monthSum(); cal(); }); }   // 11/11 사용자 '도금·컬러·전체를 눌러도 표가 안 바뀜'
    try { const se = await GP.latest('suju.enc.json'); D.SJ = se ? await GP.decryptJSON(se, pw) : null; } catch (e) { D.SJ = null; }   // 11/17 재검토: 월간 그룹 생산 = 수주 관제 매트릭스와 같은 값(UI.grpMon: 일별 칸 정수 합)
    try { const pe = await GP.latest('procure.enc.json'); const P = pe ? await GP.decryptJSON(pe, pw) : null; matExtend(P); PM = P ? prepMat(P, MOx) : null; MP = P ? matPlan(P, MOx) : null; } catch (e) { PM = null; MP = null; }
    const POD = {}; for (const [k, L] of Object.entries((FHP && FHP.ord) || {})) { const dt = k.split('|').pop(); for (const p_ of L) POD[String(p_).replace(/\s/g, '')] = dt; }   // 11/17 사용자 '입고 보면 언제 발주했는지': 발주번호 → 발주일(소재 주문 요청 원장)
    window.SupMat = { MP, PM, today, sumT, typeDetail, lateEta, late: (MOx && MOx.late) || null, fhp: FHP, poDate: (po) => POD[String(po || '').replace(/\s/g, '')] || null, ext: (D.matMonths || []).filter((m) => !D.months.includes(m)) };   // ext = 통합 계획 너머 소재 달(matExtend)   // 계획 > 소재(mat_v2.js)가 같은 값을 읽음
    mon = D.months.includes(today.slice(0, 7)) ? today.slice(0, 7) : D.months[0];
    const LV = D.live || {};
    $('s-meta').innerHTML = LV.pl ? `실적 <b class="dt">${md(LV.pl.actTo || LV.pl.t0)}</b>까지 · 재계획 ${esc(UI.fmtDateTime(LV.pl.at))}` : `기준 <b>기준 계획</b> · 계산 ${esc(UI.fmtDateTime(W.built))} · 실적 ${esc(UI.fmtDate(W.asOf))}까지`;
    $('main').hidden = false; $('lock').hidden = true;
    tabs(); weekBox(); progress(); monthSum(); cal(); UI.reveal(document);
    const dt_ = document.querySelector('.sg-det'); if (dt_) dt_.ontoggle = () => { if (dt_.open) cal(); };   // 접힌 표는 펼칠 때 머리 높이 다시 잼
  }
  let env = null;
  async function open(pw) {
    try { const W = await GP.decryptJSON(env, pw); try { localStorage.setItem(KEY, pw); } catch (e) { /* 무시 */ } await render(W, pw); }
    catch (e) { console.error(e); $('lock').hidden = false; $('msg').textContent = pw ? '암호가 맞지 않습니다' : ''; }
  }
  $('f').onsubmit = (e) => { e.preventDefault(); open($('pw').value); };
  GP.latest('integrated.enc.json').then((e) => { if (!e) throw new Error(); env = e; let s = null; try { s = localStorage.getItem(KEY); } catch (x) { /* 무시 */ } if (s) open(s); else $('lock').hidden = false; })
    .catch(() => { $('lock').hidden = false; $('msg').textContent = '자료를 찾을 수 없습니다'; });
})();
