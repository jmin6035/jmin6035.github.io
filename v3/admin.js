/* 관리 3판(12/14 사용자 '편성 화면만 빼고 저렇게 구현해' — 시안 m32 · m33 · m34 · m35 · m36)
   탭 다섯 개, 주소 # 로 바로 열기: #rule 계획 기준 · #calc 다시 계산 · #rep 보고 · 마감 · #iss 이슈 · 업무 · #data 자료 상태
   숫자는 옛 화면과 같은 자료 · 같은 식(새 정의 없음):
   · 계획 기준 = rules.html(규칙 수 = rules_logic.js 그대로 · 순서 그림 = drawFlow 값) + plan_calc.js(남은 M/C = mcList · 그룹 월 계획 = f3)
                 + leadtime.js(소재 유형별 리드타임 · 발주 후 투입 최소 일수)
   · 다시 계산 = analysis.js(도금 계획 조건 후보 cands: 반영 권장 줄, 차이 = 실적 ÷ 현재 − 1) + color_analysis.js(컬러 라인 속도 diff · 판정)
                 + rolling.html · color_calc.js 기준 자료 칸(게시 계획 시각 · 적용라인 · 휴지계획 건수)
   · 보고 · 마감 = report.js(weekly_report.enc.json: 요약 타일 · 월 진도 · 재고 vs 목표 · 결정 필요) + suju.js head(이번 주 마감)
   · 이슈 · 업무 = ct_issue.js build(이슈 후보 · 상태 · 조치 기한) + cg_tasks.js todayCard(오늘 할 일)
   · 자료 상태 = health.html(원천 자료 경과 · 화면별 게시 시각 · 화면 계산 · 직전 판 유지) + docs.html(문서 5개)
   입력 · 올리기 · 다시 계산 · 상태 바꾸기는 옛 화면 그대로(위 띠 단추 · 아래 칸 단추로 옛 화면을 연다)
   빨강 = 옛 화면에 있던 기준만: 실적 속도가 계획보다 5% 이상 낮음 · 재고 목표의 130% 넘음 · 조치일 지남 · 일일 자료 1일 넘게 지남 · 주간 보고 7일 넘게 지남 */
(function () {
  'use strict';
  const { n0, esc, bar } = V3;
  const PW_KEY = 'cgl-analysis-pw';
  const md = (d) => (d ? `${+String(d).slice(5, 7)}/${+String(d).slice(8, 10)}` : '–');
  const kst = (s) => { if (!s) return '–'; const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + '+09:00'); if (isNaN(d)) return String(s); const k = d.toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }); return `${md(k)} ${k.slice(11, 16)}`; };
  const addD = (s, n) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const dif = (a, b) => Math.round((Date.parse(String(a).slice(0, 10)) - Date.parse(String(b).slice(0, 10))) / 864e5);
  const f1 = (v) => (v == null || isNaN(v) ? '–' : (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const n2 = (v) => (v == null ? '–' : Number(v).toLocaleString('ko-KR', { maximumFractionDigits: 2 }));
  const pcs = (d) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${f1(Math.abs(d * 100))}%`;
  const TABS = [['rule', '계획 기준'], ['calc', '다시 계산'], ['rep', '보고 · 마감'], ['iss', '이슈 · 업무'], ['data', '자료 상태']];
  const lk = (L) => `<div class="lk">${L.map(([t, u]) => `<a href="${u}">${esc(t)}</a>`).join('')}</div>`;
  const kt = (t, v, s, o = {}) => `<div class="k${o.c ? ' ' + o.c : ''}"><div class="t">${t}</div><div class="v${o.dt ? ' dt' : ''}${o.red ? ' red' : ''}">${v}</div>${o.bar || ''}<div class="s">${s}</div></div>`;

  V3.frame({ page: 'admin', title: '관리' });
  let TAB = Math.max(0, TABS.findIndex(([k]) => location.hash.slice(1) === k)), TOK = 0;
  V3.on('tab', (i) => { TAB = i; try { history.replaceState(null, '', '#' + TABS[i][0]); } catch (e) { /* 무시 */ } show(); });
  addEventListener('hashchange', () => { const i = TABS.findIndex(([k]) => location.hash.slice(1) === k); if (i >= 0 && i !== TAB) { TAB = i; show(); } });

  /* ── 자료: 탭마다 필요한 게시 파일만 받아 풂(옛 화면과 같은 파일 · 같은 GP.latest) ── */
  const D = {}, P = {};
  const pw = () => { try { return localStorage.getItem(PW_KEY); } catch (e) { return null; } };
  const need = (fs) => Promise.all(fs.map((f) => (P[f] = P[f] || (async () => {
    const k = f.replace(/\.enc\.json$/, ''); if (k in D) return;
    const e = await GP.latest(f).catch(() => null);
    D['@' + k] = e ? (e.created || e.savedAt || null) : null;
    D[k] = e ? await GP.decryptJSON(e, pw()).catch(() => null) : null;
  })())));
  const NEED = [['integrated.enc.json', 'latest.plan.enc.json', 'portal.enc.json', 'leadtime.enc.json'],
    ['analysis.enc.json', 'color_cond.enc.json', 'latest.plan.enc.json', 'integrated.enc.json'],
    ['weekly_report.enc.json', 'suju.enc.json'],
    ['cg_order_progress.enc.json', 'cc_order_progress.enc.json', 'cg_calendar.enc.json', 'mat_order.enc.json', 'portal.enc.json', 'integrated.enc.json', 'cg_tasks.enc.json'],
    []];
  const head = (note, links, extra) => V3.top(`<h1>관리</h1>${V3.tabs(TABS.map((x) => x[1]), TAB, 'tab')}${links ? lk(links) : ''}${note ? `<span class="note">${note}</span>` : ''}${extra || ''}`);
  async function show() {
    const t = ++TOK, m = document.getElementById('ct-main');
    head('', null); document.title = `관리 · ${TABS[TAB][1]}`;
    m.innerHTML = '<div class="wait">불러오는 중…</div>';
    try {
      await need(NEED[TAB]);
      if (t !== TOK) return;
      await [vRule, vCalc, vRep, vIss, vData][TAB](m, t);
    } catch (e) { console.error(e); if (t === TOK) m.innerHTML = `<div class="wait">화면을 그리지 못했습니다: ${esc(e.message)}</div>`; }
  }

  /* ════ ① 계획 기준(rules.html · plan_calc.js · leadtime.js) ════ */
  // rules.html 의 DEF · full 그대로(규칙 값 = 게시 통합 계획 tfRules, 빈 칸은 11/23 기본)
  const DEF = { days: { 'G수출': 15, 'G국내': 15, 'G자가재': 15, 'AL-STS': 30, '임가공': 15, '기타': 45, '건재수출': 15, '가전수출': 15, '가전내수': 30, '주문재': 15, '수요개발': 15 },
    target: { 'G국내': 15, '주문재': 15, '수요개발': 15, '건재수출': 15, '가전수출': 15 },
    stockMax: { '도금 소재(F/H)': 12600, '도금 제품(판매재)': 22300, '컬러 소재': 20940, '컬러 제품': 19320 },
    plating: { switchDummy: { '1CGL': 614.5, '2CGL': 811 }, nonfamDummy: { '1CGL': 5.97, '2CGL': 6.48 }, equipDown: { '1CGL': 12.76, '2CGL': 21.17 }, restartFamchg: { '1CGL': 462, '2CGL': 719 }, restartSame: { '1CGL': 106, '2CGL': 295 }, releaseDays: 15 },
    replan: { tradeoff: 100, freezeDays: 2 } };
  const full = (o) => ({ days: Object.assign({}, DEF.days, o && o.days), stockMax: Object.assign({}, DEF.stockMax, o && o.stockMax),
    plating: Object.assign({}, DEF.plating, o && o.plating), replan: Object.assign({}, DEF.replan, o && o.replan), target: Object.assign({}, DEF.target, o && o.target), grade: Object.assign({}, o && o.grade), modeG: o && o.modeG, modeC: o && o.modeC });
  const lockToR = () => { const t = new Date(Date.now() + 9 * 3600e3 - 864e5); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 2, 0)).toISOString().slice(0, 10); };   // rules.html lockTo
  const lpRes = () => { const L = D['latest.plan']; return L ? (L.result ? Object.assign({ savedAt: L.savedAt }, L.result) : L) : {}; };
  const nextME = (d) => { const t = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 2, 0)).toISOString().slice(0, 10); };
  const lockToP = (LP) => ((LP.replan || {}).options || {}).lockTo || nextME((LP.replan || {}).t0 || new Date().toISOString());   // plan_calc.js lockTo
  function ltx() { const L = D.leadtime, fx = Object.fromEntries(((L && L.fixed) || []).map((x) => [x[0], x[2]]));
    return { selfLead: fx.selfLead ?? 8, selfLeadMin: fx.selfLeadMin ?? 1, safetyC: fx['safety.C'] ?? 7, safetyG: fx['safety.G'] ?? 1, newOrderLT: fx.newOrderLT ?? 35, release: L && L.release }; }
  // plan_calc.js mcList 그대로: 재계획 cal 에서 강종이 바뀐 날(t0 뒤)
  function mcList(LP) {
    const t0 = (LP.replan || {}).t0, O = (LP.replan || {}).options || {}, fix = new Set((O.fixMC || []).map((x) => `${x.line}|${x.date}`)), lt = lockToP(LP);
    const cal = (LP.cal || []).slice().sort((a, b) => a.line.localeCompare(b.line) || a.date.localeCompare(b.date)), out = {};
    let prev = null;
    for (const c of cal) { const L = out[c.line] = out[c.line] || [];
      if (prev && prev.line === c.line && prev.fam !== c.fam && c.date > t0) L.push({ d: c.date, a: prev.fam, b: c.fam, fx: c.date <= lt, sel: fix.has(`${c.line}|${c.date}`) });
      prev = c; }
    return out;
  }
  // plan_calc.js f3 · curIdx 그대로
  const GG = [['G수출', '도금수출'], ['G국내', '도금국내'], ['G자동차', '자동차'], ['G자가재', '자가재(컬러 소재)']];
  function curIdx() { const PO = D.portal || {}, ms = PO.months || [], ym = (PO.today || new Date(Date.now() + 9 * 3600e3).toISOString()).slice(0, 7), i = ms.indexOf(ym); return { i: i < 0 ? 0 : i, ym: i < 0 ? ms[0] : ym }; }
  function f3(g) { const { i } = curIdx(), x = ((((D.integrated || {}).variants || {}).V1 || {}).plan || {})[g], r = x && x[i]; if (!r) return null;
    const s = r.sales || 0, tg = r.target || 0, p = r.prod || 0; let b = s + tg - p; const m = /기초 ([\d,]+)/.exec(r.note || ''); if (m) b = +m[1].replace(/,/g, ''); return { s, tg, b, p }; }
  let RC = null;
  function ruleCount(A, Pp, LT) {   // rules_logic.js 가 그리는 규칙 묶음 · 개수를 그대로 읽음(숨은 칸)
    if (RC || !window.RULES) return RC;
    try { RULES.init({ A, P: Pp || null, LT, lockTo: lockToR() }); } catch (e) { return null; }
    const T = [...document.querySelectorAll('#r-tabs button')].map((b) => [b.firstChild.textContent.trim(), +(b.querySelector('small') || {}).textContent || 0]);
    RC = { total: +String(document.getElementById('r-cnt').textContent).replace(/\D/g, '') || T.reduce((a, x) => a + x[1], 0), T };
    return RC;
  }
  function vRule(m) {
    const IG = D.integrated || {}, LP = lpRes(), LT = ltx(), A = full(IG.tfRules || { modeG: 'tf', modeC: 'cycle' }), Pp = IG.planP || LP.P || {}, rb = Pp.rateBase || {};
    const RCn = ruleCount(A, Pp, LT), c = (nm) => ((RCn && RCn.T.find((x) => x[0] === nm)) || [0, '–'])[1];
    const MC = mcList(LP), nmc = Object.values(MC).reduce((a, L) => a + L.length, 0), nfx = Object.values(MC).reduce((a, L) => a + L.filter((x) => x.fx).length, 0), lt = lockToP(LP);
    const { ym } = curIdx(), mon = +String(ym).slice(5);
    const tot = GG.map(([g]) => f3(g) || { s: 0, tg: 0, b: 0, p: 0 }).reduce((a, x) => ({ s: a.s + x.s, tg: a.tg + x.tg, b: a.b + x.b, p: a.p + x.p }), { s: 0, tg: 0, b: 0, p: 0 });
    const T = (k) => Math.min(A.target[k] ?? A.days[k], A.days[k]), tph = (k) => (rb[k] ? (rb[k] * 60).toFixed(1) : '–'), gr = A.grade || {};
    head(`재계획 <b>${kst(LP.savedAt)}</b>`, [['계획 규칙 전체', 'rules.html'], ['규칙 수치 바꾸기', 'rules.html#edit'], ['리드타임 입력', 'leadtime.html'], ['계획 계산 · 왜 그날', 'plan_calc.html']]);
    const kp = `<div class="kp">${kt('계획 규칙', `${RCn ? n0(RCn.total) : '–'}<small>개</small>`, RCn ? `${RCn.T.length}개 묶음 · 도금 ${c('도금')} · 컬러 ${c('컬러')} · 소재 ${c('소재')}` : '규칙 자료 없음')}
${kt('남은 M/C', `${n0(nmc)}<small>회</small>`, `${md(lt)}까지 판생 확정 ${nfx} · 그 뒤 엔진 ${nmc - nfx}`)}
${kt(`${mon}월 도금 그룹 월 계획`, `${n0(tot.p)}<small>톤</small>`, `판매 ${n0(tot.s)} + 목표 ${n0(tot.tg)} − 기초 ${n0(tot.b)}`)}
${kt('월말 목표 재고(상한)', `${T('주문재')}<small>일</small>`, `가전내수 ${A.days['가전내수']}일 · 도금 수출 AL ${gr['도금수출 AL'] ?? T('G수출')}일`)}</div>`;
    // 순서 그림(rules.html drawFlow 와 같은 값)
    const sd = (Pp.shutdowns || []).map((x) => `${esc(x.line)} ${md(x.start)}~${md(x.end)}`).join(' · ') || '없음';
    const bx = (k, li, big) => `<div class="bx"><b class="k1">${k}</b>${big ? `<b class="big">${big}</b>` : ''}${li.map((x) => `<div>${x}</div>`).join('')}</div>`;
    const flow = `<section class="card"><h2>계획 만드는 순서<small>수요 → 월 계획 → 편성 → 제약 · 지금 값</small></h2><div class="fl">
<span></span><div class="sh">① 수요</div><div class="sh">② 월 계획</div><div class="sh">③ 편성</div><div class="sh">④ 제약</div>
<div class="pl pl-dg">도금</div>
${bx('실주문 먼저 + 판매계획 보충', ['수출 = 출항 −1일', '내수 = 납기월 말일', `자가재 = 컬러 사용일 −${LT.selfLead}~−${LT.selfLeadMin}일`])}
${bx('판매 + 목표 − 기초', Object.keys(gr).length ? [`목표 수출 AL ${gr['도금수출 AL']} · AZ·MAC ${gr['도금수출 AZ']}일`, `STS 임가공 ${gr['자동차 STS 임가공']} · 자동차 AL ${gr['자동차 AL']}일`] : [`목표 = 하루 판매 × ${T('G수출')}일(상한)`, `자동차 ${A.days['기타']} · AL-STS ${A.days['AL-STS']}일`], `${n0(tot.p)}톤`)}
${bx('결품 → 지연 → M/C → 선생산', [`M/C 1회 = 납기 지연 ${n0(A.replan.tradeoff)}톤·일`, `앞 ${A.replan.freezeDays}일 강종 고정`, '하루 한 강종'])}
${bx(`M/C 고정 ${md(lockToR())}까지`, [`속도 1CGL AL ${tph('1CGL|AL')} · AZ ${tph('1CGL|AZ')}톤/시간`, `2CGL AL ${tph('2CGL|AL')} · MAC ${tph('2CGL|MAC')}톤/시간`, `M/C 1회 손실 ${n2(A.plating.switchDummy['1CGL'])} · ${n2(A.plating.switchDummy['2CGL'])}분`, `정기수리 ${sd}`])}
<div class="pl pl-cc">컬러</div>
${bx('그룹 월 계획 → 품목', ['품목 = 판매계획 비율', `수출 = 선적 기한 전 ${A.days['건재수출']}일 창`, '계획재 = 운영안 안전재고'])}
${bx('판매 + 목표 − 기초', ['이번 달 남은 양 매일 다시 계산', '기초 = 전달 말 MES 재고'], `${T('주문재')}일 · 가전내수 ${A.days['가전내수']}일`)}
${bx('집약 → 수출 → 주문재 → 계획재', ['시간당 생산량 높은 라인 우선 · 2CCL 최후', '프린트 4CCL · STS·라미 3CCL', '확정 = 오늘 ~ 다음 주 일요일'])}
${bx('하루 1,440분 − 계획정지', ['수입 FH = 입고월 13일 이후', `구매 소재 투입 여유 ${LT.safetyC}일`, '휴지 집약 최대 30일 당김'])}
</div></section>`;
    return (m.innerHTML = kp + flow + `<div class="g2" style="grid-template-columns:minmax(0,1fr) minmax(0,1.25fr)">${leadCard(LT)}${mcCard(LP, MC, lt)}</div>`);
  }
  function leadCard(LT) {
    const L = (D.leadtime && D.leadtime.types) || [];
    if (!L.length) return '<section class="card"><h2>소재 유형별 리드타임</h2><div class="wait">자료 없음</div></section>';
    const S = L.slice().sort((a, b) => b[1] - a[1]), G = [];   // 같은 일수가 이어지면 한 줄
    for (const t of S) { const g = G[G.length - 1]; if (g && g.d === t[1]) g.n.push(t[0]); else G.push({ d: t[1], n: [t[0]] }); }
    const mx = S[0][1] * 1.25, x = (d) => d / mx * 100;   // 12/15: 끝 막대 값 글자가 칸 밖으로 안 나가게 1.15 → 1.25
    return `<section class="card"><h2>소재 유형별 리드타임<small>발주 → 입고 · 일</small><a href="leadtime.html">입력</a></h2>
<div class="lt"><span></span><div class="tr hd"><em class="rfl" style="left:${x(LT.newOrderLT).toFixed(1)}%">발주 후 투입 최소 ${LT.newOrderLT}일</em><span class="ref" style="left:${x(LT.newOrderLT).toFixed(1)}%"></span></div>${G.map((g) => `<span class="n">${esc(g.n.join(' · '))}</span><div class="tr"><i style="width:${x(g.d).toFixed(1)}%"></i><em style="left:${x(g.d).toFixed(1)}%">${g.d}일</em><span class="ref" style="left:${x(LT.newOrderLT).toFixed(1)}%"></span></div>`).join('')}</div></section>`;
  }
  function mcCard(LP, MC, lt) {
    const t0 = (LP.replan || {}).t0, cal = (LP.cal || []).filter((c) => c.date > t0), Pp = LP.P || {}, lines = Pp.lines || ['1CGL', '2CGL'];
    if (!cal.length) return '<section class="card"><h2>강종 전환(M/C) 일정</h2><div class="wait">자료 없음</div></section>';
    const a = cal.map((c) => c.date).sort()[0], z = cal.map((c) => c.date).sort().pop(), N = dif(z, a) + 1, x = (d) => Math.max(0, Math.min(100, dif(d, a) / N * 100));
    const sds = (Pp.shutdowns || []).filter((s) => s.end >= a && s.start <= z);
    const mons = []; for (let d = a; d <= z; d = addD(d, 1)) if (d === a || d.slice(8) === '01') mons.push(d);
    const row = (l) => {
      const C = cal.filter((c) => c.line === l).sort((p, q) => p.date.localeCompare(q.date)), sg = [];
      for (const c of C) { const fd = c.date > lt, g = sg[sg.length - 1]; if (g && g.f === c.fam && g.fd === fd) g.b = c.date; else sg.push({ f: c.fam, a: c.date, b: c.date, fd }); }
      const L = MC[l] || [];
      return `<span class="ln">${esc(l)}</span><div class="tk">${mons.map((d) => `<span class="grid" style="left:${x(d)}%"></span>`).join('')}
${sg.map((g) => `<span class="sg f-${esc(g.f)}${g.fd ? ' fd' : ''}" style="left:${x(g.a).toFixed(2)}%;width:${(x(addD(g.b, 1)) - x(g.a)).toFixed(2)}%" title="${esc(g.f)} ${md(g.a)}~${md(g.b)}">${x(addD(g.b, 1)) - x(g.a) >= 5 ? esc(g.f) : ''}</span>`).join('')}
${sds.filter((s) => s.line === l).map((s) => `<span class="sd" style="left:${x(s.start < a ? a : s.start)}%;width:${x(addD(s.end > z ? z : s.end, 1)) - x(s.start < a ? a : s.start)}%" title="정기수리 ${md(s.start)}~${md(s.end)}"></span>`).join('')}
${L.map((c, i) => `<span class="mc${c.sel ? ' sel' : ''}" style="left:${x(c.d)}%"></span><span class="lb ${i % 2 ? 'd' : 'u'}" style="left:${x(c.d)}%" title="${esc(c.a)} → ${esc(c.b)}${c.sel ? ' · 지정' : ''}">${md(c.d)}</span>`).join('')}</div>`;
    };
    const sdTxt = sds.length ? ` · 정기수리 ${sds.map((s) => `${esc(s.line)} ${md(s.start)}~${md(s.end)}`).join(' · ')}` : '';
    return `<section class="card"><h2>강종 전환(M/C) 일정<small>${md(a)} ~ ${md(z)} · 세로선 = 강종 전환 날${sdTxt}</small><a href="plan_calc.html">계획 계산</a></h2>
<div class="tl"><span></span><div class="mo">${mons.map((d) => `<span style="left:${x(d)}%">${d === a ? md(d) : `${+d.slice(5, 7)}월`}</span>`).join('')}</div>${lines.map(row).join('')}</div>
${V3.lgd([['fd', `연한 띠 = ${md(addD(lt, 1))}부터 엔진이 정함`], ['sel', '지정(회사 결정)'], ...(sds.length ? [['sd', '정기수리']] : [])])}</section>`;
  }

  /* ════ ② 다시 계산(rolling.html · color_calc.js · analysis.js · color_analysis.js) ════ */
  let CF = null;   // 컬러 계산 기준 자료(color_calc_files: 적용라인 · 휴지계획) — 5MB 라 이 탭에서만 뒤에 받음
  const b64j = (f) => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f), (c) => c.charCodeAt(0)))); } catch (e) { return null; } };
  async function loadCF(t) {
    if (CF) return;
    try { const e = await GP.latest('color_calc_files.enc.json'); if (!e) { CF = {}; return; } const d = await GP.decryptJSON(e, pw());
      CF = { created: e.created, lr: b64j(d.files['data/line_rules.json']), dn: b64j(d.files['data/color_downtime_2026Q4.json']) };
    } catch (e) { CF = {}; }
    if (TAB === 1) vCalc(document.getElementById('ct-main'), TOK);
  }
  function vCalc(m, t) {
    const A = D.analysis || {}, C = D.color_cond || {}, LP = lpRes(), IG = D.integrated || {};
    const cands = A.cands || [], ap = cands.filter((c) => c.apply), fl = cands.filter((c) => !c.apply && c.flag);
    const ccL = (C.cands || []).filter((c) => c.kind === 'line').sort((a, b) => String(a.line).localeCompare(b.line)), ccAp = (C.cands || []).filter((c) => c.kind !== 'line' && c.apply).length, ccOut = ccL.filter((c) => Math.abs(c.diff || 0) >= 0.05).length;
    const ymM = (s) => `${+String(s).slice(5, 7)}/${+String(s).slice(8, 10)}`;
    head(`분석 <b>${kst(A.analyzedAt)}</b>`, [['도금 다시 계산', 'rolling.html'], ['컬러 다시 계산', 'color_calc.html'], ['조건 분석', 'analysis.html']]);
    const st = (no, h, g, c) => `<div><h3><i>${no}</i>${h}</h3><p><span class="tg G">도금</span><span>${g}</span></p><p><span class="tg C">컬러</span><span>${c}</span></p></div>`;
    const cf = CF || {};
    const stp = `<div class="stp">${st(1, '기준 자료', '판매계획 · 배선일정 <b>판생 10/25</b>', `판매계획 · 운영안 <b>${cf.created ? kst(cf.created).split(' ')[0] : 'R15'}</b>`)}
${st(2, '바꿀 자료 올리기', '판매 · 자가재 · 배선일정 <b>2개 파일</b>', '적용라인 · 휴지계획 <b>2개 파일</b>')}
${st(3, '계획 조건', `실적 ${md(A.period && A.period.from)}~${md(A.period && A.period.to)} · 반영 권장 <b>${ap.length}</b>`, `${C.planFrom ? `${ymM(C.planFrom)}~${ymM(C.planTo)}` : '–'} 실적 속도 · 반영 권장 <b>${ccAp}</b>`)}
${st(4, '입력 확인 · 계산', `게시 <b>${kst(LP.savedAt)}</b> · 실적 ${md((LP.replan || {}).t0)}`, `게시 <b>${kst(IG.built)}</b> · 실적 ${md(IG.asOf)}`)}</div>`;
    // 도금: 반영 권장 후보(현재 조건 → 실적)
    const R = ap.map((c) => { const ln = String(c.label).split(' ')[0], nm = String(c.label).slice(ln.length + 1).replace('강종전환(M/C) 손실', 'M/C 손실'), sp = /속도/.test(c.label), sc = c.scale || 1;
      return { ln, nm: sp ? nm : `${nm}(${String(c.unit || '').replace('t/hr', '톤/시간')})`, sp, cur: c.cur * sc, act: c.act * sc, d: c.cur && c.act != null ? c.act / c.cur - 1 : 0 }; });
    const lo = Math.min(-0.2, Math.floor(Math.min(0, ...R.map((r) => r.d)) * 10) / 10), hi = 0.4, X = (d) => (Math.max(lo, Math.min(hi, d)) - lo) / (hi - lo) * 100;
    const tk = []; for (let v = lo; v <= hi + 1e-9; v += 0.2) tk.push(Math.round(v * 100) / 100);
    const dot = (r, cls) => { const a = X(0), b = X(r.d), bad = r.sp && r.d <= -0.05;
      return `<div class="dt2${bad ? ' bad' : ''}${cls ? ' ' + cls : ''}"><span class="bd" style="left:${X(-0.05)}%;width:${X(0.05) - X(-0.05)}%"></span><span class="z" style="left:${a}%"></span><span class="ln2" style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></span>${r.d > hi ? '<span class="ar">▶</span>' : `<span class="p" style="left:${b}%"></span>`}<span class="o" style="left:${a}%"></span></div>`; };
    let rows = '', pl = null;
    for (const r of R) { if (r.ln !== pl) { pl = r.ln; rows += `<span class="ln">${esc(r.ln)}</span><span></span>`; }
      rows += `<span class="n">${esc(r.nm)}</span>${dot(r)}<span class="v">${f1(r.cur)} → <b>${f1(r.act)}</b></span><span class="x${r.sp && r.d <= -0.05 ? ' red' : ''}">${pcs(r.d)}${r.sp && r.d <= -0.05 ? '<small>기준 −5%</small>' : ''}</span>`; }
    const left = `<section class="card"><h2>도금 계획 조건 → 최근 실적<small>실적 ${md(A.period && A.period.from)}~${md(A.period && A.period.to)} · 반영 권장 ${ap.length}개 · 회색 띠 = ±5%</small><a href="analysis.html">조건 분석</a></h2>
<div class="db"><span></span><div class="dbax">${tk.map((v) => `<span style="left:${X(v)}%">${v ? `${v > 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%` : '○ 지금 조건'}</span>`).join('')}</div><span class="hd v">조건 → 실적(●)</span><span class="hd">조건 대비</span>${rows || '<span class="na" style="grid-column:1/-1;text-align:center">반영 권장 없음 · 계획 조건이 최근 실적과 맞음</span>'}</div></section>`;
    // 컬러: 라인 속도(품목 구성 감안) 계획 대비
    const N4 = C.n4 || 4, CX = (d) => (Math.max(-0.25, Math.min(0.25, d)) + 0.25) / 0.5 * 100;
    const basis = (b) => { const q = /([\d,]+)t · 계획 속도대로면 ([\d,.]+)h, 실제 ([\d,.]+)h/.exec(String(b || '')); return q ? `${q[1]}톤 · 계획 ${q[2]} → 실제 ${q[3]}시간` : esc(String(b || '').replace(/(\d)h\b/g, '$1시간')); };
    const ccRows = ccL.map((c) => { const d = c.diff || 0, bad = d <= -0.05, a = CX(0), b = CX(d), vd = c.apply ? '반영 권장' : c.flag ? '검토' : '유지';
      return `<div class="ccl"><span class="nm">${esc(c.line)}</span><div class="dt2 cc${bad ? ' bad' : ''}"><span class="bd" style="left:${CX(-0.05)}%;width:${CX(0.05) - CX(-0.05)}%"></span><span class="z" style="left:${a}%"></span><span class="ln2" style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></span><span class="p" style="left:${b}%"></span><span class="o" style="left:${a}%"></span></div><span class="x${bad ? ' red' : ''}"><small>계획 대비</small>${pcs(d)}${bad ? '<small>기준 −5%</small>' : ''}<small>${vd}</small></span><span class="b">${basis(c.basis)}</span></div>`; }).join('');
    const right = `<section class="card"><h2>컬러 라인 속도 → 최근 ${N4}주<small>품목 구성 감안 · ○ 계획 ● 실적 · 회색 띠 = ±5%</small><a href="analysis.html">조건 분석</a></h2>${ccRows || '<div class="wait">자료 없음</div>'}
<div class="mini"><div><span>도금 반영 권장 · 검토 · 유지</span><b>${ap.length} · ${fl.length} · ${cands.length - ap.length - fl.length}</b></div><div><span>컬러 라인 ±5% 넘음 · 품명 반영 권장</span><b>${ccOut} · ${ccAp}</b></div></div></section>`;
    const lr = cf.lr, dn = cf.dn, wt = CF ? '' : '불러오는 중';
    const tile = (p, t, s, u) => `<a href="${u}"><span class="tg ${p}">${p === 'G' ? '도금' : '컬러'}</span><b>${t}</b><span>${s}</span><span class="go">올리기 · 계산 →</span></a>`;
    const tiles = `<div class="tiles">${tile('G', '판매계획 · 자가재계획', '판생 10/25 · 시트 2개', 'rolling.html')}${tile('G', '배선일정', '정리_배선일정 시트', 'rolling.html')}${tile('G', 'MES 실적 엑셀', `자동 분석 ${kst(A.analyzedAt)}`, 'analysis.html')}
${tile('C', '판매계획 · 운영안', CF ? (cf.created ? `${kst(cf.created).split(' ')[0]} 게시 · R15` : '자료 없음') : wt, 'color_calc.html')}${tile('C', '품목별 적용라인', CF ? (lr ? `${md(lr.extracted)} · ${n0((lr.rules || []).length)}행` : '자료 없음') : wt, 'color_calc.html')}
${tile('C', '컬러 휴지계획', CF ? (dn ? `4분기 · ${n0((dn.items || []).length)}건` : '자료 없음') : wt, 'color_calc.html')}${tile('C', '캘린더 일정 옮기기', `게시 계획 ${kst(IG.built)}`, 'color_calc.html')}</div>`;
    m.innerHTML = stp + `<div class="g2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)">${left}${right}</div>` + tiles;
    if (!CF) loadCF(t);
  }

  /* ════ ③ 보고 · 마감(report.js · suju.js) ════ */
  function vRep(m) {
    const o = D.weekly_report, J = D.suju;
    if (!o || o.version !== 2) { head('', [['주간 보고', 'report.html'], ['월 실적 마감', 'suju.html#close']]); m.innerHTML = '<div class="wait">게시된 주간 보고가 없습니다</div>'; return; }
    const Pd = o.period, N = o.notes || {}, S = o.sections, M = S.month, ST_ = S.stock;
    const w1 = `${md(Pd.w1[0])}~${md(Pd.w1[1])}`, asOf = (M && M.asOf) || (ST_ && ST_.asOf), asOfS = asOf ? md(asOf) : md(Pd.to);
    const MN = (() => { const a_ = String((M && M.asOf) || Pd.to || ''), m_ = +a_.slice(5, 7), d_ = +a_.slice(8, 10); return d_ > 1 ? m_ : (m_ + 10) % 12 + 1; })();
    const wkGap = (() => { const e0 = new Date(String(Pd.w1[1]).slice(0, 10) + 'T00:00:00'), y = new Date(); y.setHours(0, 0, 0, 0); y.setDate(y.getDate() - 1);
      const n = Math.floor((y - e0) / 864e5 / 7); if (!(n >= 1)) return null; const e = new Date(e0); e.setDate(e.getDate() + 7 * n); const s0 = new Date(e); s0.setDate(e.getDate() - 6);
      const f = (d) => `${d.getMonth() + 1}/${d.getDate()}`; return `${f(s0)}~${f(e)}`; })();
    head(`<b>${w1}</b> 보고 · ${kst(o.createdAt).split(' ')[0]} 작성`, [['주간 보고', 'report.html'], ['월 실적 마감', 'suju.html#close']], wkGap ? `<span class="chip">${wkGap} 보고 미게시</span>` : '');
    // 요약 타일(report.js big · K.st 그대로)
    const rate = (a, b) => (b ? Math.round(a / b * 100) : null);
    const prod = (nm) => M && M.prod.find((x) => x.line === nm), shipT = M && M.ship.find((x) => x.name === '합계'), stk = (nm) => ST_ && ST_.now && ST_.now.find((x) => x.name === nm);
    const pG = prod('도금 계'), pC = prod('컬러 계'), cp = stk('컬러 제품'), sm = {}; (N.summary || []).forEach((x) => { sm[x.area] = x; });
    const auto = (r) => (r == null || isNaN(r) ? null : { ok: 'good', warn: 'warn', bad: 'bad' }[UI.rate(r)]);
    const KS = { plating: auto(pG && pG.actual / pG.sched * 100), color: auto(pC && pC.actual / pC.sched * 100), ship: auto(shipT && shipT.actual / shipT.sched * 100),
      stock: ST_ && ST_.now ? (ST_.now.some((x) => x.target && x.current / x.target > 1.3) ? 'bad' : ST_.now.some((x) => x.target && x.current / x.target > 1.1) ? 'warn' : 'good') : null };
    const STN = { good: '양호', warn: '주의', bad: '조치 필요' };
    const big = [['plating', '도금 생산', 'G', pG && { a: pG.actual, b: pG.sched, l: '일정' }], ['color', '컬러 생산', 'C', pC && { a: pC.actual, b: pC.sched, l: '일정' }],
      ['ship', '출하', 'S', shipT && { a: shipT.actual, b: shipT.sched, l: '일정' }], ['stock', '컬러 제품 재고', 'C', cp && { a: cp.current, b: cp.target, l: '목표', over: true }]];
    const kp = `<div class="kp">${big.map(([k, nm, c, B]) => { const s = (sm[k] || {}).status || KS[k], r = B && B.b ? B.a / B.b : null, sc = B && B.over ? 2.5 : 1.2;
      const dv = B && B.b ? Math.round(B.a) - Math.round(B.b) : null, dT = dv == null ? '' : B.over ? (dv > 0 ? `넘침 ${n0(dv)}톤` : `목표보다 −${n0(-dv)}톤`) : `${B.l}보다 ${dv < 0 ? '−' : '+'}${n0(Math.abs(dv))}톤`;
      return kt(`${nm}${s ? `<small class="${s === 'bad' ? 'red' : s === 'warn' ? 'wn' : 'mut'}">${STN[s]}</small>` : ''}`, B ? `<small>${B.l}의 </small>${rate(B.a, B.b) ?? '–'}<small>%</small>` : '–', B ? `<span class="nw"><b>${n0(B.a)}</b>톤 · ${B.l}(실선) ${n0(B.b)}</span> <span class="nw"><b>${dT}</b></span>` : '자료 없음',
        { c, bar: B ? bar({ p: 'kb', size: 'md', fill: r == null ? 0 : Math.min(100, r / sc * 100), pl: 1 / sc * 100 }) : '' }); }).join('')}</div>`.replace(/class="wn"/g, 'style="color:var(--warn)"');
    // 월 진도: 라인 · 출하 그룹(report.js bullets 와 같은 실적 ÷ 일정)
    const NM = (s) => String(s).replace(/^자동차강판(판매)?/, '자동차').replace(/^도금판매(\(국내\))?/, '도금국내');
    const row = (p, nm, a, b) => { const q = b ? a / b * 100 : null;
      return `<span class="n">${esc(NM(nm))}</span>${bar({ p, cls: p === 'st' ? 'st' : '', fill: q == null ? 0 : Math.min(q, 200) / 2, pl: 50 })}<span class="v"><b>${n0(a)}</b> / ${b ? `${n0(b)} <small class="${a < b ? 'red' : ''}">${a < b ? '−' : '+'}${n0(Math.abs(Math.round(a) - Math.round(b)))}</small>` : '일정 없음'}</span><span class="x">${q == null ? '–' : Math.round(q) + '%'}</span>`; };
    const PR = (pl, p) => (M ? M.prod.filter((x) => x.plant === pl && !/계$/.test(x.line)).map((x) => row(p, x.line, x.actual, x.sched)) : []);
    const SR = M ? M.ship.filter((x) => x.month && x.name !== '합계').map((x) => row('st', x.name, x.actual, x.sched)) : [];
    const pg2 = (lab, cls, L) => (L.length ? `<div class="sec ${cls}" style="grid-row:span ${L.length}">${lab}</div>${L.join('')}` : '');
    const prog = `<section class="card"><h2>${MN}월 진도 · 라인 · 그룹별<small>실적 누계 ÷ ${asOfS}까지 일정 · 막대 끝 = 200%</small></h2>
<div class="pg"><span class="hd"></span><span class="hd"></span><div class="hd ax3"><span>0%</span><span>일정</span><span>200%</span></div><span class="hd v">실적 / 일정 · 차이 톤</span><span class="hd">일정 대비</span>
${pg2('도금<br>생산', 'pl-dg', PR('도금', 'dg'))}${pg2('컬러<br>생산', 'pl-cc', PR('컬러', 'cc'))}${pg2('출하', 'S', SR)}</div></section>`;
    // 재고 vs 목표(report.js mode stock: 빨강 130% 넘음 · 주황 110% 넘음 또는 80% 미만)
    const SK = (ST_ && ST_.now) || [];
    const stock = `<section class="card"><h2>재고 · 목표 대비<small>판매생산속보 ${asOfS} · 막대 끝 = 목표의 200%</small></h2><div class="sk sh"><span></span><div class="hd ax3"><span>0%</span><span>목표</span><span>200%</span></div><span class="hd">목표의</span></div>${SK.map((x) => { const r = x.target ? x.current / x.target * 100 : null, c = r == null ? '' : r > 130 ? 'x' : r > 110 || r < 80 ? 'w' : 'f';
      return `<div class="sk"><span class="n">${esc(x.name)}</span><div class="bar ${/컬러/.test(x.name) ? 'cc' : 'dg'}" style="margin:0">${r == null ? '' : `<i class="${c}" style="width:${Math.min(r, 200) / 2}%"></i><span class="pl" style="left:50%"></span>`}</div><span class="x${r > 130 ? ' red' : ''}">${r == null ? '–' : `${Math.round(r)}%${r > 130 ? '<small>기준 130%</small>' : r > 110 ? '<small>기준 110%</small>' : r < 80 ? '<small>기준 80%</small>' : ''}`}</span><span class="s"><span class="nw"><b>${n0(x.current)}</b>톤 · ${x.target ? `목표 ${n0(x.target)}</span> <b class="nw${r > 130 ? ' red' : ''}">${x.current > x.target ? `넘침 ${n0(Math.round(x.current) - Math.round(x.target))}톤` : `목표보다 −${n0(Math.round(x.target) - Math.round(x.current))}톤`}</b>` : '목표 없음</span>'}</span></div>`; }).join('')}
${V3.lgd([['b', '목표의 130% 넘음'], ['w', '110% 넘음 · 80% 미만']])}${ST_ && ST_.longTerm ? `<div class="lgd" style="margin-top:4px"><span>장기재고(3개월 이상) <b>${n0(ST_.longTerm.total)}</b>톤 · 컬러 ${n0(ST_.longTerm['컬러'])} · 도금 ${n0(ST_.longTerm['도금'])}</span></div>` : ''}</section>`;
    // 결정 필요 · 이번 주 마감(suju.js head 와 같은 칸)
    const dec = (N.decisions || []).map((s, i) => { const [hd, ...rest] = String(s).split(' — '); return `<i>${i + 1}</i><p><b>${esc(hd)}</b>${rest.length ? `<small>${esc(rest.join(' — '))}</small>` : ''}</p>`; }).join('');
    let cl = '';
    if (J && J.cfg) {
      const td = J.today, ym = J.month, nd = J.nDays, dday = (d) => { const n = dif(d, td); return n === 0 ? 'D-day' : n > 0 ? `D-${n}` : `D+${-n}`; }, chips = [];
      for (const s of J.cfg.schedule || []) { const a = `${ym}-${String(s.from).padStart(2, '0')}`, z = `${ym}-${String(Math.min(s.to, nd)).padStart(2, '0')}`, k = dif(a, td);
        if (z >= td && k <= 7) chips.push([a, k <= 0 ? '진행' : 'D-' + k, k <= 2, esc(s.label), `${md(a)}${s.to !== s.from ? '~' + md(z) : ''}`]); }
      const nw = (J.weeks || []).map((w) => w.deadline).find((d) => d >= td);
      if (nw) chips.push([nw, dday(nw), true, `주문 마감(수) 오전 → 생산주 ${md(addD(nw, 7))}~${md(addD(nw, 13))}`, md(nw)]);
      chips.sort((a, b) => (a[0] < b[0] ? -1 : 1));
      cl = `<section class="card"><h2>이번 주 마감<small>기준 ${md(td)} · 경과 ${+td.slice(8) - 1} / ${nd}일</small><a href="suju.html#close">월 실적 마감</a></h2><div class="cl">${chips.map((c) => `<span class="d${c[2] ? ' r' : ''}">${c[1]}</span><span>${c[3]}</span><span class="w">${c[4]}</span>`).join('') || '<span></span><span class="na">없음</span><span></span>'}</div></section>`;
    }
    m.innerHTML = kp + `<div class="g2" style="grid-template-columns:minmax(0,1.45fr) minmax(0,1fr)">${prog}${stock}</div>`
      + `<div class="g2" style="grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)"><section class="card"><h2>결정 필요<small>${(N.decisions || []).length}건 · ${asOfS} 기준</small><a href="report.html">주간 보고</a></h2><div class="dc">${dec || '<i></i><p class="na">없음</p>'}</div></section>${cl}</div>`;
  }

  /* ════ ④ 이슈 · 업무(ct_issue.js build · cg_tasks.js todayCard) ════ */
  const TYPE = { mat: '소재', match: '생산', paint: '소재', plate: '생산', cap: '생산', ship: '출하', data: '자료' };
  const ACT = { mat: '소재 발주·입고 앞당김 요청', match: '규격 재고 매치·편성', paint: '도료 입고 앞당김 요청', cap: '생산 순서·편성 조정', plate: '자가재(도금) 생산 앞당김', ship: '선적·배차 일정 확인', data: 'MES 주문 종결·자료 정정' };
  const CSH = { mat: '소재', match: '매치', paint: '도료', cap: '생산', plate: '자가재', ship: '출하', data: '자료' };
  let EV = null, evErr = '', evGo = false;
  function build(DD) {   // ct_issue.js build 그대로(조치 상태 = 공유 저장소 이벤트를 번호별로 접은 마지막 값)
    const M = CT.orders(DD), asOf = M.asOf, out = [], by = new Map();
    for (const o of M.all) { if (o.risk !== '위험' || !CT.inScope(o.pl)) continue; const k = `${o.cause}|${o.pl}|${o.grp}`; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
    for (const [k, L] of by) { const [cause, pl, grp] = k.split('|'), lastD = L.map((o) => o.last).filter(Boolean).sort()[0] || null;
      out.push({ key: 'ord|' + k, no: `납기-${pl === 'G' && /^(컬러|수요)/.test(grp) ? '자가재·' : ''}${grp}-${CSH[cause] || cause}`, act: ACT[cause] || '확인', type: TYPE[cause] || '납기', cause, pl, title: `${grp} · ${CT.CAUSE[cause]}`, t: L.reduce((a, o) => a + (o.remT || 0), 0), n: L.length, dept: CT.DEPT[cause], due: lastD }); }
    for (const mm of UI.matView(DD.mat_order, DD.portal)) { if (!['late', 'soon'].includes(mm.st) || !CT.inScope(mm.plant)) continue;
      out.push({ key: 'mat|' + mm.key, no: `소재-${CT.matNm(mm.name)}`, type: '소재', cause: 'mat', pl: mm.plant, nm: CT.matNm(mm.name), title: `${CT.matNm(mm.name)} ${mm.st === 'late' ? '발주 지연' : '발주 2주 안 마감'}`, t: mm.st === 'late' ? mm.lateT : mm.short, dept: CT.DEPT.mat, due: mm.deadline }); }
    for (const e of (DD.portal && DD.portal.exceptions) || []) { if (CT.idleSkip(DD, e.text)) continue;
      const pl = /컬러/.test(e.area + e.text) ? 'C' : /도금|CGL|F\/H/.test(e.area + e.text) ? 'G' : ''; if (pl && !CT.inScope(pl)) continue;
      const dm = /(\d{1,2})\/(\d{1,2})까지/.exec(e.text), tm = /(?:몫|작업지시|물량)\s*([\d,]+(?:\.\d+)?)t/.exec(e.text);
      const eDue = dm ? `${asOf.slice(0, 4)}-${String(dm[1]).padStart(2, '0')}-${String(dm[2]).padStart(2, '0')}` : null, eT = tm ? +tm[1].replace(/,/g, '') : null;
      out.push({ key: 'exc|' + e.text, no: `현장-${e.area || '기타'}`, type: e.area, pl, title: e.text.split(' — ')[0], t: eT, n: 0, dept: ({ 구매: CT.DEPT.mat })[e.who] || e.who || '생산기획', due: eDue }); }
    const E = {}; for (const e of (EV || []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)))) (E[e.id] = E[e.id] || []).push(e);
    const fold = (x) => { x.id = x.id || CT.issueId(x.key); const H = E[x.id] || []; x.st = 'auto';
      for (const e of H) { if (e.st) x.st = e.st; if (e.due) x.dueSet = e.due; }
      if (!H.length || x.st === 'auto') x.st = '신규';
      x.at0 = H.length ? String(H[0].at).slice(0, 10) : asOf;
      if (x.key.startsWith('ord|') && x.due && x.due < x.at0) x.due = CT.addD(x.at0, 3);
      x.dueEff = x.dueSet || x.due; x.over = x.st !== '완료' && x.dueEff && x.dueEff < asOf; return x; };
    out.forEach(fold);
    const have = new Set(out.map((x) => x.id));
    for (const [id, H] of Object.entries(E)) if (!have.has(id)) { const l = H[H.length - 1]; out.push(fold({ key: '', id, title: l.title || id, t: null, n: 0, dept: l.owner ? '기록' : '-', due: null })); }
    return { asOf, list: out };
  }
  async function loadEV(t) {
    try { EV = (await CT.store.events()).filter((e) => e && e.t === 'issue' && e.id); evErr = ''; } catch (e) { EV = []; evErr = e.message || '공유 저장소 읽기 실패'; }
    if (TAB === 3) vIss(document.getElementById('ct-main'), TOK);
  }
  const DOW = ['월', '화', '수', '목', '금', '토', '일'], HALF = { am: '오전', pm: '오후' }, PER = { D: '매일', W: '매주', M: '월 1회', C: '수시' };
  const wdN = (d) => (d.getDay() + 6) % 7, pad = (n) => String(n).padStart(2, '0');
  function bizDays(y, mo, days) {   // cg_tasks.js bizDays 그대로
    const nd = new Date(y, mo + 1, 0).getDate();
    if (days[0] === -1) { const d = new Date(y, mo, nd - 1); while (wdN(d) > 4) d.setDate(d.getDate() - 1); return [d]; }
    const ds = days.filter((k) => k <= nd).map((k) => new Date(y, mo, k)), w = ds.filter((d) => wdN(d) < 5);
    if (w.length) return w;
    const d = new Date(ds[0]); while (wdN(d) > 4) d.setDate(d.getDate() + 1);
    return d.getMonth() === mo ? [d] : [];
  }
  function today(O) {   // cg_tasks.js todayCard 와 같은 날 · 같은 일
    const d = new Date(); while (wdN(d) > 4) d.setDate(d.getDate() + 1);
    const mon = {}; O.tasks.filter((t) => t.when[0] === 'M').forEach((t) => bizDays(d.getFullYear(), d.getMonth(), t.when[1]).forEach((x) => { (mon[`${x.getDate()}|${t.when[2]}`] = mon[`${x.getDate()}|${t.when[2]}`] || []).push(t); }));
    const tOf = (t) => (String(t.time || '').match(/\d{1,2}:\d{2}/) || [''])[0];
    const byTime = (a, b) => (a.cat === '확정' ? -1 : 0) - (b.cat === '확정' ? -1 : 0) || (tOf(a) || '99').localeCompare(tOf(b) || '99');
    const col = (h) => [...(mon[`${d.getDate()}|${h}`] || []), ...O.tasks.filter((t) => t.when[0] === 'W' && t.when[1] === wdN(d) && t.when[2] === h), ...O.tasks.filter((t) => t.when[0] === 'D' && t.when[1] === h)].sort(byTime);
    const lab = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` === (() => { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; })() ? '오늘' : '다음 영업일';
    // 12/15: 시각이 적힌 일은 시각으로 오전 · 오후를 가름(업무 자료에 '오후'로 적힌 10:00 일이 오후 칸에 들어가던 것)
    const all = [...col('am'), ...col('pm')], hr = (t) => { const m = tOf(t).match(/^(\d{1,2}):/); return m ? +m[1] : null; };
    const am = all.filter((t) => (hr(t) == null ? t.when[t.when[0] === 'D' ? 1 : 2] === 'am' : hr(t) < 12)).sort(byTime), pm = all.filter((t) => !am.includes(t)).sort(byTime);
    return { d, lab, am, pm, tOf };
  }
  function vIss(m, t) {
    if (!evGo) { evGo = true; loadEV(t); }
    const B = build(D), L = B.list, open = L.filter((x) => x.st !== '완료'), td = CT.today();
    const cnt = { new: L.filter((x) => x.st === '신규').length, rcv: L.filter((x) => x.st === '접수').length, prg: L.filter((x) => x.st === '조치 중').length, hold: L.filter((x) => x.st === '보류').length, done: L.filter((x) => x.st === '완료').length };
    const ov = open.filter((x) => x.over).sort((a, b) => (b.t || 0) - (a.t || 0)), ovT = ov.reduce((a, x) => a + (x.t || 0), 0);
    const deps = [...new Set(open.map((x) => x.dept))];
    const TK = D.cg_tasks && D.cg_tasks.tasks ? today(D.cg_tasks) : null, TL = TK ? [...TK.am, ...TK.pm] : [];
    const pc_ = (k) => TL.filter((x) => x.when[0] === k).length;
    head(`납기 <b>${md(B.asOf)}</b> · 소재 <b>${md(D.mat_order && D.mat_order.today)}</b>`, [['이슈 상태 바꾸기', 'ct_issue.html#now'], ['조정 요청', 'ct_issue.html#req'], ['업무 캘린더', 'cg_tasks.html'], ['결정 기록', 'decisions.html']],
      '');
    const kp = `<div class="kp">${kt('열린 이슈', `${n0(open.length)}<small>건</small>`, `영향 ${n0(deps.reduce((a, dp) => a + Math.round(open.filter((x) => x.dept === dp).reduce((b, x) => b + (x.t || 0), 0)), 0))}톤 · 부서 ${deps.length}곳`)}
${kt('조치일 지남', `${n0(ov.length)}<small>건</small>`, `물량 ${n0(ovT)}톤`, { red: ov.length > 0 })}
${kt('담당 미지정', `${n0(cnt.new)}<small>건</small>`, EV == null ? '조치 상태 불러오는 중' : evErr ? '<span style="color:var(--warn)">조치 상태 못 읽음 · 후보만</span>' : `조치 진행 ${cnt.rcv + cnt.prg} · 종결 ${cnt.done}`)}
${kt(`${TK ? TK.lab : '오늘'} 할 일`, `${n0(TL.length)}<small>건</small>`, TK ? `${TK.d.getMonth() + 1}/${TK.d.getDate()}(${DOW[wdN(TK.d)]}) · 매일 ${pc_('D')} · 매주 ${pc_('W')} · 월 1회 ${pc_('M')}` : '자료 없음')}</div>`;
    // 단계(ct_issue 상태 순서) · 부서별 조치 기한
    const sf = `<div class="sf"><div class="on">담당 미지정<b>${cnt.new}</b></div><div>접수<b>${cnt.rcv}</b></div><div>조치 진행${cnt.hold ? ` · 보류 ${cnt.hold}` : ''}<b>${cnt.prg + cnt.hold}</b></div><div>종결<b>${cnt.done}</b></div></div>`;
    const bk = (x) => { if (x.over) return 0; if (!x.dueEff) return 5; const d = CT.diff(x.dueEff, td); return d <= 0 ? 1 : d <= 3 ? 2 : d <= 7 ? 3 : 4; };
    const BN = ['지남', `오늘 ${md(B.asOf)}`, 'D-1~3', 'D-4~7', 'D-8 이후', '즉시 확인(기한 없음)'];
    const DR = deps.map((dp) => { const R = open.filter((x) => x.dept === dp); return { dp, R, n: R.length, t: R.reduce((a, x) => a + (x.t || 0), 0) }; }).sort((a, b) => b.n - a.n || b.t - a.t);
    const mxN = Math.max(1, ...DR.map((x) => x.n)), BS = ['지남', '오늘', 'D-1~3', 'D-4~7', 'D-8~', '기한 없음'];   // 12/15: 칸 안 짧은 이름
    const dRows = DR.map((g) => { const c = [0, 0, 0, 0, 0, 0]; g.R.forEach((x) => c[bk(x)]++);
      return `<span class="n">${esc(g.dp)}</span><div class="sb">${c.map((v, i) => (v ? `<i class="b${i}" style="width:${(v / mxN * 100).toFixed(1)}%" title="${BN[i]} ${v}건">${v / mxN >= 0.25 ? `${v}건 · ${BS[i]}` : v}</i>` : '')).join('')}</div><span class="c">${g.n}</span><span class="t">${g.t >= 0.5 ? n0(g.t) : '–'}</span>`; }).join('');
    const used = new Set(open.map(bk));
    const ovT2 = ov.length ? `<div class="ov" style="grid-template-columns:130px repeat(${Math.min(ov.length, 6)},minmax(0,1fr))"><div class="h">조치일 지남 ${ov.length}건</div>${ov.slice(0, 6).map((x) => `<div><b>${esc(x.nm || x.title)}</b>${x.t != null ? `${n0(x.t)}톤` : ''}<b class="red">${CT.diff(td, x.dueEff)}일 지남</b></div>`).join('')}</div>` : '';
    const left = `<section class="card"><h2>이슈 단계 · 담당 부서별 조치 기한<small>건수 · 오른쪽 = 영향 톤</small><a href="ct_issue.html#now">이슈 현황</a></h2>${sf}
<div class="dp"><span class="hd">담당 부서</span><span class="hd">조치 기한</span><span class="hd">건</span><span class="hd t">영향 톤</span>${dRows || '<span class="na" style="grid-column:1/-1;text-align:center">열린 이슈 없음</span>'}</div>${ovT2}
<div style="margin-top:8px">${V3.lgd(BN.map((n, i) => [`b${i}`, n]).filter((_, i) => used.has(i)))}</div></section>`;
    const item = (x) => `<a class="it" href="cg_tasks.html"><span class="tm">${esc(TK.tOf(x) || HALF[x.when[x.when[0] === 'D' ? 1 : 2]] || '')}</span><span class="nm">${esc(x.name)}<small>${esc(x.out)} → ${esc(x.to)}</small></span><span class="pp ${x.when[0]}">${PER[x.when[0]]}</span></a>`;
    const right = `<section class="card td"><h2>${TK ? TK.lab : '오늘'} 할 일<small>${TK ? `${TK.d.getMonth() + 1}/${TK.d.getDate()}(${DOW[wdN(TK.d)]}) · 시각 순` : ''}</small><a href="cg_tasks.html">업무 캘린더</a></h2>${TK ? `<h3>오전 ${TK.am.length}건</h3>${TK.am.map(item).join('')}<h3>오후 ${TK.pm.length}건</h3>${TK.pm.map(item).join('')}` : '<div class="wait">자료 없음</div>'}</section>`;
    m.innerHTML = kp + `<div class="g2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)">${left}${right}</div>`;
  }

  /* ════ ⑤ 자료 상태(health.html · docs.html) ════ */
  const PAGES = [['portal.enc.json', '홈 요약', 1], ['color_actual.enc.json', '컬러 실적', 1], ['procure.enc.json', '발주 검토', 1], ['latest.plan.enc.json', '가동 현황(도금 계획)', 1], ['analysis.enc.json', '도금 실적 분석', 1, 'remote'], ['weekly_report.enc.json', '주간 보고', 7], ['integrated.enc.json', '통합 가동계획', null]];
  let HS = null;
  async function loadHealth() {
    const get = (u) => fetch(u + (u.startsWith('http') ? '?v=' + Date.now() : ''), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const st = (await Promise.all([UI.statusP.then(() => UI.statusRemote || null).catch(() => null), get('published/status.json')])).filter(Boolean).sort((a, b) => (String(a.runAt) < String(b.runAt) ? 1 : -1))[0];
    const envs = await Promise.all(PAGES.map(async ([n, , , only]) => { if (GP.REMOTE && GP.REMOTE.has(n)) { const e = await GP.latest(n).catch(() => null), c = e && (e.created || e.savedAt); return c ? { src: e.__src === 'remote' ? '자동 갱신' : '수동 게시', at: c } : null; }
      const b = only === 'remote' ? null : await get('published/' + n), cb = b && (b.created || b.savedAt); return cb ? { src: '수동 게시', at: cb } : null; }));
    let H = null; try { const he = pw() && await get('published/refresh_hold.enc.json'); H = he && await GP.decryptJSON(he, pw()).catch(() => null); } catch (e) { /* 표시만 빠짐 */ }
    HS = { st, envs, H };
  }
  async function vData(m, t) {
    head('', [['자료 상태', 'health.html'], ['문서', 'docs.html']]);
    if (!HS) { await loadHealth(); if (t !== TOK) return; }
    const { st, envs, H } = HS, t0 = (() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); })();
    const age = (d) => (d ? Math.floor((t0 - new Date(String(d).slice(0, 10) + 'T00:00:00')) / 864e5) : null);
    head(`기준 <b>${md(UI.today())}</b>`, [['자료 상태', 'health.html'], ['문서', 'docs.html']]);
    const fs = (st && st.feeds) || [], daily = fs.filter((f) => f.last && !/월말/.test(f.name)), worst = daily.length ? Math.max(...daily.map((f) => age(f.last))) : null;
    const ag = envs.filter(Boolean).map((e) => age(new Date(Date.parse(e.at) + 2 * 36e5).toISOString().slice(0, 10))).filter((x) => isFinite(x)), pwA = ag.length ? Math.max(...ag) : null;
    const reTxt = st && st.auto && st.auto.actualTo ? [UI.fmtDateTime(st.auto.actualTo), st.auto.replanned ? '재계획함' : '–'] : envs[3] ? [kst(envs[3].at), `게시 계획 · ${envs[3].src}`] : ['–', '–'];
    const kp = `<div class="kp">${kt('가장 오래된 일일 자료', worst == null ? '–' : `${worst}<small>일 전</small>`, worst == null ? '자료 상태 파일 없음' : worst <= 1 ? '정상 · 매일 갱신 중(기준 1일)' : `기준 1일 · ${daily.filter((f) => age(f.last) === worst).length}종 · 자동 실행 확인 필요`, { red: worst > 1 })}
${kt('화면 계산', pwA == null ? '–' : `${pwA}<small>일 전</small>`, pwA == null ? '–' : pwA <= 1 ? '정상 · 화면 숫자가 오늘 자료' : '화면 갱신 멈춤 · 원자료만 들어옴', { red: pwA > 1 })}
${kt('원천 자료 마지막 게시', st ? kst(st.runAt) : '–', 'MES 자동 수집', { dt: true })}
${kt('마지막 재계획', reTxt[0], reTxt[1], { dt: true })}</div>`;
    // 경과 막대: 0~14일 · 점선 = 기준(일일 1일 · 주간 7일)
    const MX = 14, X = (v) => Math.min(v, MX) / MX * 100;
    const ab = (a, ref, how) => { if (how) return `<div class="agb"><em style="left:0">${how}</em></div>`;
      const rf = ref == null ? '' : `<span class="rf" style="left:${X(ref)}%"></span>`, x0 = ref == null ? 0 : X(ref) + 0.4;
      if (a == null) return `<div class="agb">${rf}<em class="red" style="left:${x0}%">자료 없음</em></div>`;
      const r = ref != null && a > ref; return `<div class="agb"><i class="${r ? 'r' : ''}" style="width:${Math.max(1.2, X(a)).toFixed(1)}%"></i>${rf}<em class="${r ? 'red' : ''}${r && X(a) > 45 ? ' in' : ''}" style="${r && X(a) > 45 ? `right:${(100 - X(a)).toFixed(1)}%` : `left:${Math.max(1.2, X(a), x0).toFixed(1)}%`}">${a <= 0 ? '오늘' : a + '일 전'}${r ? ` · 기준 ${ref}일(점선)` : ''}</em></div>`; };
    const fRows = fs.map((f) => { const mo = /월말/.test(f.name);
      return `<span class="n">${esc(f.name)}</span>${ab(mo ? 0 : age(f.last), 1, mo ? '월 1회 · 기준 안' : null)}<span class="d">${f.last ? (mo ? `${+String(f.last).slice(5, 7)}월분` : md(f.last)) : '–'}${f.n != null ? ` <small>· ${n0(f.n)}건</small>` : ''}</span>`; }).join('');
    const pRows = PAGES.map(([, nm, ref], i) => { const e = envs[i], a = e ? age(new Date(e.at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })) : null;
      return `<span class="n">${esc(nm)}</span>${ab(a, ref)}<span class="d">${e ? kst(e.at) : '–'}${e ? ` <small>· ${e.src}</small>` : ''}</span>`; }).join('');
    const left = `<section class="card"><h2>자료 · 화면별 마지막 갱신 뒤 지난 날<small>점선 = 기준(일일 1일 · 주간 보고 7일) · 막대 끝 = 14일</small><a href="health.html">자료 상태</a></h2>
<div class="ag"><span></span><div class="ax">${[0, 7, 14].map((v) => `<span style="left:${X(v)}%">${v}일</span>`).join('')}</div><span></span>
<div class="sec"><span>MES 원천 자료</span></div>${fRows || '<span class="na" style="grid-column:1/-1;text-align:center">자료 상태 파일 없음</span>'}
<div class="sec"><span>화면 게시</span></div>${pRows}</div>
${V3.lgd([['bar', '기준 안', 'background:var(--st2)'], ['bar', '기준 넘음 · 없음', 'background:var(--bad)']])}</section>`;
    const hold = H && (H.hold || H.stale) ? `<div class="hold">${H.hold ? `직전 판 유지 · ${kst(H.since || H.at)}부터${H.count > 1 ? ` · ${H.count}회` : ''}` : ''}${H.stale ? ` 도금 실적 ${md(H.actAsOf)} 기준에 머묾` : ''}</div>` : '';
    const right = `<div style="display:flex;flex-direction:column;gap:12px">${hold}<section class="card"><h2>갱신 멈췄을 때 점검<small>순서대로</small></h2><ol class="ck">
<li><i>1</i><span>자동 실행 컴퓨터 켜짐 · 로그인</span></li><li><i>2</i><span>작업 스케줄러 등록 확인 <code>schtasks /Query /TN "CGL 자동수집"</code></span></li>
<li><i>3</i><span>설치 폴더에서 <code>py mes_download.py</code> 실행 → 새로고침</span></li><li><i>4</i><span>실패 기록 <code>out\\auto_log.txt</code> 마지막 줄</span></li></ol></section>
<section class="card"><h2>기준 · 사양 문서<small>5건</small><a href="docs.html">문서</a></h2><div class="docs">
<a href="doc.html?d=glossary">용어 · 정의<small>확인 대기</small></a><a href="doc.html?d=conditions">계획 조건식</a><a href="doc.html?d=procure_guide">발주 검토 사용법</a><a href="doc.html?d=requests">협조 요청 메일</a><a href="doc.html?d=ops">운영 매뉴얼</a></div></section></div>`;
    m.innerHTML = kp + `<div class="g2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)">${left}${right}</div>`;
  }

  /* 암호 · 첫 자료: CT.boot(옛 화면과 같은 잠금 판) → 탭 그리기 */
  let on = false;
  CT.boot(['integrated.enc.json'], (X) => { Object.assign(D, X); CT.D = D; P['integrated.enc.json'] = Promise.resolve(); if (!on) { on = true; show(); } });
})();
