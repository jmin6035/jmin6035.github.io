/* 03 생산 편성 · 주간 관제(11/17 사용자 '이번 주 총 몇 톤 계획, 부서별로 얼마, 부서별 소재·부자재 준비, 그래서 수주에서 마케팅·소재·공정출하에 뭘 독촉할지')
   숫자 = suju.enc.json 의 wk8(tools/suju_build.py week_check, 2시간 갱신)
   · 계획 = 우리 생산 계획(도금 재계획 그룹·목적지·강종 일 계획, 컬러 통합 계획)의 그 주(수~화) 합
   · 주문 = 계획 칸을 같은 그룹·목적지(도금은 강종까지) 주문으로 납기 순서대로 채운 양 · 빈 곳 = 계획 − 주문 → 마케팅
   · 소재 = 채운 주문의 소재: 확보 · 입고 예정(생산 전날까지) · 입고 지연 · 없음 → 소재
   · 부자재 = 컬러 소재 확보 주문의 도료·필름(1020 부자재 상태): 준비 · 대기 → 소재(부자재) · 도금은 주문 단위 부자재 없음
   · 납기 넘김 = 계획대로 만들면 생산일이 납기 뒤(표에만) · 공정·출하에는 부자재만 */
(function () {
  'use strict';
  const { esc, n0 } = CT;
  const pc = (a, b) => (b ? Math.round(a / b * 100) : null);
  const Y0 = new Date().getFullYear();
  const md = (s) => (s ? `${+s.slice(0, 4) !== Y0 && +s.slice(0, 4) !== Y0 + 1 ? `'${s.slice(2, 4)}.` : ''}${+s.slice(5, 7)}/${+s.slice(8)}` : '');
  const KEYS = ['p', 'o', 'dl', 'ok', 'on', 'late', 'wait', 'none', 'so', 'sw', 'sb', 'sn'];
  const tot = (L) => Object.fromEntries(KEYS.map((k) => [k, L.reduce((a, x) => a + (x[k] || 0), 0)]));
  const DEPT = [['도금수출', ['도금수출'], 'G'], ['도금국내', ['도금국내'], 'G'], ['자동차', ['자동차'], 'G'], ['컬러수출', ['컬러수출', '가전내수'], 'C'], ['컬러건재', ['컬러건재'], 'C'], ['수요개발', ['수요개발'], 'C']];   // 판매그룹 그대로(11/17 사용자 '그룹별로')
  /* 11/17 검토: 같은 값은 한 번 반올림해 같이 씀(표 401 · 위 402 어긋남): 주문 부족 합계 = 라인 줄 부족(반올림 전) 합을 한 번 반올림 */
  const gapI = (p, o) => Math.max(0, (p || 0) - (o || 0));
  const GMAP = { 가전내수: '컬러수출' };
  const addc0 = (a_, c_) => { for (const [k_, v_] of Object.entries(c_ || {})) if (typeof v_ === 'number') a_[k_] = (a_[k_] || 0) + v_; return a_; };   // docs/32 그룹 이름: 컬러수출(가전 포함)
  const KN = { none: '미발주', late: '입고 지연', wait: '입고일 미정', sub: '부자재 대기', dl: '납기 지연' };
  function bar(v) {
    const p = v.p || 0; if (!p) return '<div class="kb"></div>';
    const seg = [['ok', (v.ok || 0) + (v.on || 0)], ['late', v.late], ['none', v.none], ['wait', v.wait], ['gap', Math.max(0, p - v.o)]];
    return `<div class="kb">${seg.filter(([, t]) => t > 0.5).map(([k, t]) => `<i class="${k}" style="width:${(t / p * 100).toFixed(1)}%"></i>`).join('')}</div>`;
  }
  let SEL = null, VIEW = 'a', ASKL = '';   /* ASKL = 요청 카드 라인 고르기(12/1 사용자 '마케팅 소재 공정출하 이것도 라인별로') */   /* 12/1 사용자 'ㄱ'(생산 편성 5화면): 주간 관제는 다음 주(W+1, 수요일 오전 마감 → 확정) 준비를 보는 화면 → 처음 열면 다음 주 */
  try { VIEW = sessionStorage.getItem('wk-v') || 'a'; } catch (e) { /* 무시 */ }
  const addd = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  function render(D) {
    const S = D.suju || {}, K = S.wk8, m = document.getElementById('ct-main');
    if (!K) { m.innerHTML = '<section class="card"><h2>주간 관제 자료가 아직 없습니다</h2><p>다음 2시간 갱신 때 만들어집니다.</p></section>'; return; }
    const sc = window.UI && UI.scope ? UI.scope() : 'all', PS = sc === 'G' ? ['G'] : sc === 'C' ? ['C'] : ['G', 'C'];
    if (SEL == null) SEL = K.weeks && K.weeks.length > 1 ? 1 : 0;
    const W = K.weeks, lab = (i) => (W[i] ? `${md(W[i].from)}주` : `W+${i}`);   // 11/17 검토: 탭마다 '이번 주'가 달라 날짜로 표기(생산주 = 수~화)
    const DP = DEPT.filter((d) => PS.includes(d[2]));
    const dv = (w, d) => { const L = w.g.filter((x) => d[1].includes(x.g)); return { ...tot(L), iss: L.flatMap((x) => (x.iss || []).map((it) => ({ ...it, dept: d[0] }))), rows: L.flatMap((x) => (x.rows || []).map((r) => ({ ...r, dept: d[0] }))), mkt: L.flatMap((x) => x.mkt || []), pl: d[2], ln: L.reduce((a_, x) => { Object.entries(x.ln || {}).forEach(([l, t]) => { a_[l] = (a_[l] || 0) + t; }); return a_; }, {}) }; };
    const wk = (w) => tot(DP.map((d) => dv(w, d)));
    /* 11/24 사용자 '도금수출 103톤 실화냐': 이번 주는 잔여일 계획만 세고 지난 날 실적을 빼고 있었음 → 주 생산 = 지난 날 실적(그룹 일별 실적 gdaily) + 잔여일 계획 */
    const ASO = String(S.asOf || '').slice(0, 10), GD = S.gdaily || {}, GK = { 도금수출: ['도금수출'], 도금국내: ['도금국내'], 자동차: ['자동차'], 컬러수출: ['건재수출', '가전수출', '가전내수'], 컬러건재: ['주문재'], 수요개발: ['수요개발'] };
    const actD = (w, d) => (GK[d[0]] || []).reduce((q, k) => q + (GD[k] || []).filter((x) => x[0] >= w.from && x[0] <= w.to && x[0] <= ASO).reduce((a_, x) => a_ + (+x[2] || 0), 0), 0);
    const actW = (w) => (w.from <= ASO ? DP.reduce((q, d) => q + actD(w, d), 0) : 0), part = (w) => w.from <= ASO && ASO < w.to;
    const restFrom = (w) => { const t = new Date(ASO + 'T00:00:00'); t.setDate(t.getDate() + 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
    // 주 고르기(칩): 칩마다 계획·주문%·소재%
    const chips = `<div class="k-wk">${W.map((w, i) => { const v = wk(w), f = pc(v.o, v.p), ms = pc(v.ok + v.on, v.o); return `<button type="button" data-i="${i}" class="${i === SEL ? 'on' : ''}" title="${md(w.from)}~${md(w.to)} 판매재 생산 ${n0(v.p + actW(w))}t${part(w) ? ` (실적 ${n0(actW(w))}t + 남은 계획 ${n0(v.p)}t)` : ''}"><b class="dt">${md(w.from)}~${md(w.to)}${i === 1 ? '<em>다음 주</em>' : i === 0 ? '<em>이번 주</em>' : ''}</b><div class="mm">${v.p || actW(w) ? `<span class="t">${n0(v.p + actW(w))}t</span><span class="${f < 90 ? 'bad' : ''}">주문 ${f}%</span><span class="${ms < 50 ? 'bad' : ms < 80 ? 'warn' : ''}">소재 ${ms}%</span>` : '<span>계획 없음</span>'}</div></button>`; }).join('')}</div>`;
    /* 11/24 사용자 '주차별 밑에 그룹별 전체 진도율(판매량, 생산량) 한 줄': 이달 그룹별 판매(출하 실적 ÷ 판매계획) · 생산(생산 실적 ÷ 월 생산계획) */
    const prog = (() => { const G9 = S.groups || []; if (!G9.length) return ''; const one = (nm, ks, pl) => { const L = G9.filter((g) => ks.includes(g.key)); if (!L.length || !PS.includes(pl)) return null; const sh = L[0].shipGrp, pr = L[0].achGrp;
        const sP = sh ? +L[0].shipMon || 0 : L.reduce((q, g) => q + (+g.shipMon || 0), 0), sA = sh ? +L[0].shipAct || 0 : L.reduce((q, g) => q + (+g.shipAct || 0), 0);
        let pP = pr ? +L[0].planMon || 0 : L.reduce((q, g) => q + (+g.planMon || 0), 0); const pA = pr ? +L[0].actMon || 0 : L.reduce((q, g) => q + (+g.actMon || 0), 0); if (pP < 0.5) pP = L.reduce((q, g) => q + (+g.sales || 0), 0);
        return { nm, sP, sA, pP, pA }; };
      const R9 = [one('도금수출', ['도금수출'], 'G'), one('도금국내', ['도금국내'], 'G'), one('자동차', ['자동차'], 'G'), one('컬러수출', ['건재수출', '가전수출', '가전내수'], 'C'), one('컬러건재', ['주문재', '계획재'], 'C'), one('수요개발', ['수요개발'], 'C')].filter(Boolean);
      const A9 = { nm: '전체', sP: R9.reduce((q, r) => q + r.sP, 0), sA: R9.reduce((q, r) => q + r.sA, 0), pP: R9.reduce((q, r) => q + r.pP, 0), pA: R9.reduce((q, r) => q + r.pA, 0) };
      const el = S.nDays ? Math.round((S.elapsed || 0) / S.nDays * 100) : null, cl = (v) => (v == null || el == null ? '' : v < el - 10 ? 'bad' : v < el ? 'warn' : '');
      const cell = (r) => { const a = pc(r.sA, r.sP), b = pc(r.pA, r.pP); return `<div class="pg${r.nm === '전체' ? ' all' : ''}"><b>${r.nm}</b><span title="출하 ${n0(r.sA)} / 판매계획 ${n0(r.sP)}톤">판매 <i class="${cl(a)}">${a == null ? '–' : a + '%'}</i></span><span title="생산 ${n0(r.pA)} / 월 생산계획 ${n0(r.pP)}톤">생산 <i class="${cl(b)}">${b == null ? '–' : b + '%'}</i></span></div>`; };
      window.__wkprog = [A9, ...R9];
      return `<div class="k-pg" aria-label="이달 그룹별 진도율"><div class="pg hd" title="실적 ${md(ASO)}까지, 날짜 경과 ${el == null ? '–' : el + '%'}. 빨강 = 날짜 경과보다 10%p 넘게 낮음"><b>${+String(S.month || '').slice(5) || ''}월 진도율</b><span>${md(ASO)}까지</span></div>${[A9, ...R9].map(cell).join('')}</div>`; })();
    const w = W[SEL], V = DP.map((d) => [d, dv(w, d)]), T = tot(V.map(([, v]) => v));
    const sub = T.so + T.sw + T.sb + T.sn;
    const lnGap = (() => { const A = {}; w.g.filter((x) => PS.includes(x.pl)).forEach((x) => Object.entries(x.byLn || {}).forEach(([l, c]) => { const a = A[l] = A[l] || { p: 0, o: 0 }; a.p += c.p || 0; a.o += c.o || 0; })); return Object.values(A).reduce((s_, a) => s_ + gapI(a.p, a.o), 0); })();
    const SELF_T = w.g.filter((x) => PS.includes(x.pl)).reduce((a_, x) => a_ + Object.values(x.byLn || {}).reduce((b_, c_) => b_ + (c_.noneSelf || 0), 0), 0);   // 자가재 대기(도금 생산): 미발주와 나눔
    const kpi = T.p < 0.5 && T.o < 0.5 ? `<div class="k-card"><div class="k-more" style="font-size:16px;padding:6px 0"><b class="dt">${md(w.from)}~${md(w.to)}</b> <b>판매재 생산 계획 없음</b></div></div>` : `<div class="k-kpi${PS.includes('C') ? '' : ' n3'}">
<div><div class="l">${part(w) ? '판매재 주 생산' : '판매재 생산 계획'}<small> (자가재 제외)</small></div><div class="v">${n0(T.p + actW(w))}<small>톤</small></div><div class="s">${part(w) ? `<b>실적 ${n0(actW(w))}</b>(${md(w.from)}~${md(ASO)}) + 남은 계획 ${n0(T.p)}<br>` : ''}${DP.map((d, i) => [d[0], V[i][1].p + (part(w) ? actD(w, d) : 0)]).filter((z_) => z_[1] > 0.5).map((z_) => `${z_[0]} ${n0(z_[1])}`).join(', ')}</div></div>
<div><div class="l">주문 확보율</div><div class="v ${pc(T.o, T.p) < 90 ? 'bad' : ''}">${pc(T.o, T.p) ?? '–'}<small>%</small></div><div class="s">${n0(T.o)}톤 · 주문 부족 ${n0(lnGap)}톤</div></div>
<div><div class="l">소재 확보율(생산 전날 기준)</div><div class="v ${pc(T.ok + T.on, T.o) < 50 ? 'bad' : pc(T.ok + T.on, T.o) < 80 ? 'warn' : ''}">${pc(T.ok + T.on, T.o) ?? '–'}<small>%</small></div><div class="s">입고 지연 ${n0(T.late)} · 미발주 ${n0(Math.max(0, T.none - SELF_T))}</div></div>
${PS.includes('C') ? `<div><div class="l">부자재 준비(컬러)</div><div class="v ${sub && pc(T.so, sub) < 80 ? 'subc' : ''}">${sub ? pc(T.so, sub) : '–'}<small>%</small></div><div class="s">${sub ? `준비 ${n0(T.so)} · 대기 ${n0(T.sw + T.sb)} · 작업지시 전 ${n0(T.sn)}` : '도금은 주문 단위 부자재 없음'}</div></div>` : ''}</div>`;
    // 부서별 준비 현황
    const z = (v, c) => (v > 0.5 ? `<td class="${c || ''}">${n0(v)}</td>` : '<td class="z">–</td>');
    // 라인별 대구분 → 그룹별(11/17 사용자): 라인 머리 줄(합계) 아래 그 라인에서 만드는 그룹
    const GS = Object.values(w.g.filter((x) => PS.includes(x.pl)).reduce((a_, x) => { const g = GMAP[x.g] || x.g, o = a_[g];
      if (!o) { a_[g] = { ...x, g, byLn: Object.fromEntries(Object.entries(x.byLn || {}).map(([l, c]) => [l, { ...c }])) }; return a_; }
      o.p = (o.p || 0) + (x.p || 0); Object.entries(x.byLn || {}).forEach(([l, c]) => { o.byLn[l] = addc0(o.byLn[l] || {}, c); }); return a_; }, {}));   // 11/17 검토: 가전내수는 컬러수출에 합침
    const LNO = [...new Set(GS.flatMap((x) => Object.keys(x.byLn || {})))].sort((a_, b_) => (/CGL/.test(b_) - /CGL/.test(a_)) || a_.localeCompare(b_));
    const addc = (a_, c_) => { for (const [k_, v_] of Object.entries(c_ || {})) a_[k_] = (a_[k_] || 0) + v_; return a_; };
    const cells = (c, pl, gT) => { const ms = c.o ? pc((c.ok || 0) + (c.on || 0), c.o) : null; return `<td class="pp">${n0(c.p || 0)}</td>${z(c.o || 0)}${z(gT != null ? gT : gapI(c.p, c.o), 'bad')}<td class="sep ${ms != null && ms < 50 ? 'bad' : ms != null && ms < 80 ? 'warn' : ''}">${ms != null ? ms + '%' : '–'}</td>${z(c.ok || 0)}${z(c.on || 0)}${z(c.late || 0, 'warn')}${z(c.wait || 0, 'warn')}${z(c.noneSelf || 0, 'self')}${z(Math.max(0, (c.none || 0) - (c.noneSelf || 0)), 'bad')}${!PS.includes('C') ? '' : pl === 'G' ? '<td class="sep z">–</td><td class="z">–</td>' : `<td class="sep">${(c.so || 0) + (c.sw || 0) + (c.sb || 0) > 0.5 ? n0(c.so || 0) : '–'}</td>${z((c.sw || 0) + (c.sb || 0), 'subc')}`}${z(c.dln || 0, 'dlc')}`; };
    const lnInfo = (l) => { const x = (w.lines || []).find((y) => y.line === l); return x ? [x.fams && x.fams.length ? x.fams.join('·') : '', x.runD < 7 ? `가동 ${x.runD}일` : ''].filter(Boolean).join(' · ') : ''; };
    const TT = {};
    const WX = window.WKC && WKC.lines ? WKC.lines(SEL) : null; let SELF_ALL = 0;
    const body_ = LNO.map((l) => {
      const pl = /CGL/.test(l) ? 'G' : 'C', gs = GS.filter((x) => (x.byLn || {})[l]), LT = gs.reduce((a_, x) => addc(a_, x.byLn[l]), {});
      addc(TT, LT);
      /* 12/6 사용자 '주간 관제 라인별 생산계획으로 주간 편성 · 대상재 편성': 도금 라인에 자가재(01 일별 가동계획) 줄 — 라인 계획 = 판매재 + 자가재 = 주간 편성 · 대상재 편성 계획과 같은 값(위 흐름 띠) */
      const sf = pl === 'G' && WX && WX.by[l] ? WX.by[l].self : 0; SELF_ALL += sf;
      return `<tr class="lnh ${pl}"><th class="lnm" rowspan="${gs.length + 1 + (sf >= 0.5 ? 1 : 0)}"><b>${esc(l)}</b><small>${esc(lnInfo(l))}</small></th><th class="gsum">계</th>${cells({ ...LT, p: (LT.p || 0) + sf }, pl, gapI(LT.p, LT.o))}</tr>${gs.map((x) => `<tr class="gr"><th>${esc(x.g)}</th>${cells(x.byLn[l], pl)}</tr>`).join('')}${sf >= 0.5 ? `<tr class="gr gself"><th title="01 일별 가동계획 자가재(컬러 소재) — 주문 · 소재는 판매재만">자가재</th>${cells({ p: sf }, pl, 0)}</tr>` : ''}`;   /* 12/6 사용자 '표 양식부터 바꿔라': 판생 표처럼 라인 = 세로로 합친 칸 · 그 옆 부서 · 격자 */
    }).join('');
    // 11/18 사용자 '이 주 판매재 계획 없음: 무슨 말이야': 도금 라인이 그 주에 무엇을 하는지(정지·자가재)를 같이 적음
    const gWhy = () => { const L = (w.lines || []).filter((y) => /CGL/.test(y.line));
      const t = L.map((y) => (!y.runD ? `${y.line} 정지` : `${y.line} ${(y.fams || []).join('·')}${(y.fams || []).some((f) => /AZ/.test(f)) ? '(컬러 소재용)' : ''}`)).join(' · ');
      return GS.some((y) => y.pl === 'G' && y.p) || !t ? '이 주 생산 계획 없음' : `이 주 생산 계획 없음: ${t}`; };   // 도금 판매재가 그 주에 하나도 없을 때만 라인 사정
    const none_ = GS.filter((x) => !x.p).map((x) => { const lt = Object.entries(K.left || {}).filter(([g]) => (GMAP[g] || g) === x.g).reduce((a_, [, v]) => a_ + v, 0); const why_ = x.pl === 'G' ? gWhy().replace(/^이 주 생산 계획 없음:?\s*/, '') : (lt >= 50 ? `미계획 주문 ${n0(lt)}t` : ''); return `<span>${esc(x.g)}${why_ ? `<small>${why_}</small>` : ''}</span>`; }).join('');
    const dtab = `<div class="k-card"><h2><b class="dt">${part(w) ? `${md(restFrom(w))}~${md(w.to)}` : `${md(w.from)}~${md(w.to)}`}</b> ${part(w) ? '잔여일 ' : ''}라인별 생산 계획(톤)${part(w) ? `<small style="font-weight:400;margin-left:8px">${md(w.from)}~${md(ASO)} 실적 ${n0(actW(w))}톤은 위 주 생산에 포함</small>` : ''}</h2><div class="k-dscroll"><table class="k-d k-dl">
<thead><tr class="grp"><th colspan="2" rowspan="2" class="lh">라인 · 부서</th><th class="gs">생산</th><th colspan="2" class="gs">주문</th><th colspan="7" class="gs">소재</th>${PS.includes('C') ? '<th colspan="2" class="gs">부자재(컬러)</th>' : ''}<th class="gs">납기</th></tr>
<tr><th>계획</th><th>주문</th><th>주문 부족</th><th class="sep">소재 확보율</th><th>확보</th><th>입고 예정</th><th>입고 지연</th><th>입고일 미정<small>발주 완료</small></th><th>소재 배정 전<small>자가재·입고분</small></th><th>미발주</th>${PS.includes('C') ? '<th class="sep">준비</th><th>대기</th>' : ''}<th>납기 지연(신규)</th></tr></thead>
<tbody>${body_}<tr class="tot"><th colspan="2">합계</th>${cells({ ...TT, ...Object.fromEntries(['p', 'o', 'ok', 'on', 'late', 'wait', 'none', 'so', 'sw', 'sb', 'sn'].map((k_) => [k_, T[k_] || 0])), p: (T.p || 0) + SELF_ALL }, PS.includes('C') ? 'C' : 'G', lnGap)}</tr></tbody></table></div>
${none_ ? `<div class="k-none"><b>이 주 계획 없음</b>${none_}</div>` : ''}<div class="k-lg"><span class="bad">빨강 = 주문 부족·미발주</span><span class="warn">주황 = 입고 지연·입고일 미정</span><span class="self">연보라 = 소재 배정 전</span>${PS.includes('C') ? '<span class="subc">남색 = 부자재 대기</span>' : ''}<span class="dlc">보라 = 납기 지연(신규)</span></div></div>`;
    // 독촉할 곳: 마케팅(빈 곳) · 소재(늦음·없음·부자재 대기) · 공정·출하(납기 넘김)
    const ALL0 = V.flatMap(([, v]) => v.iss), ALN = [...new Set(ALL0.map((it) => it.ln).filter(Boolean))].sort((a_, b_) => (/CGL/.test(b_) - /CGL/.test(a_)) || a_.localeCompare(b_));
    if (ASKL && !ALN.includes(ASKL)) ASKL = '';
    const ALL = ASKL ? ALL0.filter((it) => it.ln === ASKL) : ALL0;
    const grp = (L) => Object.values(L.reduce((a, it) => { const k = `${it.ln || ''}|${it.dept}|${it.k}|${it.dst || it.cus}|${it.man || ''}`; const g = a[k] || (a[k] = { ...it, t: 0, n: 0, pd: [], due: [], eta: [], items: [] }); g.items.push(it); g.t += it.t; g.n += 1; g.pd.push(it.pd); g.due.push(it.due); if (it.eta) g.eta.push(it.eta); return a; }, {})).sort((a, b) => b.t - a.t);
    const rng = (L, f = md) => { const s_ = [...L].filter(Boolean).sort(); return !s_.length ? '' : s_[0] === s_[s_.length - 1] ? f(s_[0]) : `${f(s_[0])}~${f(s_[s_.length - 1])}`; };
    let uid = 0;
    const li = (g, extra) => { const id = `kx${uid++}`; return `<div class="k-li op" data-x="${id}"><div class="n"><span class="k-tag ${g.k}">${KN[g.k]}</span>${g.ln && !ASKL ? `<b class="k-ln">${esc(g.ln)}</b>` : ''}${esc(g.dst || g.cus || '')}</div><div class="t">${n0(g.t)}t <span class="cv">▾</span></div><div class="d">${esc(g.dept)} · ${esc(g.man || '담당 미정')} · ${g.n}건 · ${extra(g)}</div></div>
${((he) => `<div class="k-con ${he ? '' : 'ne'}" id="${id}" hidden><div class="r h"><span>계약번호</span><span>톤</span><span>생산</span>${he ? '<span>입고</span>' : ''}<span>납기</span></div>${g.items.sort((a, b) => b.t - a.t).map((it) => `<div class="r"><span>${esc(it.con || '–')}</span><span>${n0(it.t)}</span><span>${md(it.pd)}</span>${he ? `<span class="${it.eta && it.eta < K.today ? 'bad' : ''}">${it.eta ? md(it.eta) + (it.eta < K.today ? ' 지남' : '') : ''}</span>` : ''}<span class="${it.due < it.pd ? 'dlc' : ''}">${md(it.due)}</span></div>`).join('')}</div>`)(g.items.some((it) => it.eta))}`; };
    const TOPN = 3;   // 12/1 사용자 'ㄱ'(한 탭 창 2장 안): 요청 카드는 큰 순 3곳 · 나머지는 '외 n곳'을 누르면 펼침(전엔 8곳 · 다음 주는 카드 한 줄이 660px)
    const more = (R, row) => (R.length ? `<details class="k-dt"><summary>외 ${R.length}곳 · ${n0(R.reduce((a, g) => a + g.t, 0))}t</summary>${R.map(row).join('')}</details>` : '');
    const list = (L, extra, empty) => (L.length ? L.slice(0, TOPN).map((g) => li(g, extra)).join('') + more(L.slice(TOPN), (g) => li(g, extra)) : `<div class="k-more">${empty}</div>`);
    const GAPS = ASKL ? w.g.filter((x) => PS.includes(x.pl) && x.byLn && x.byLn[ASKL]).map((x) => ({ dept: x.g, dst: ASKL, t: (x.byLn[ASKL].p || 0) - (x.byLn[ASKL].o || 0), p: x.byLn[ASKL].p || 0 })).filter((x) => x.t > 0.5).sort((a_, b_) => b_.t - a_.t) : V.flatMap(([d, v]) => (d[2] === 'G' ? v.rows.filter((r) => r.p - r.o > 0.5).map((r) => ({ dept: d[0], dst: r.d, t: r.p - r.o, p: r.p })) : (v.p - v.o > 0.5 ? [{ dept: d[0], dst: `시장 ${v.mkt.slice(0, 3).map(([a]) => a).join('·')}`, t: v.p - v.o, p: v.p }] : []))).sort((a, b) => b.t - a.t);
    const gapT = GAPS.reduce((a, g) => a + g.t, 0);
    const MAT = grp(ALL.filter((it) => ['none', 'late', 'wait'].includes(it.k) && !it.self && !it.rcv)),   // 배정 전(자가재 재고·입고분 매치 안 됨)은 입고 독촉 대상 아님: 표 '배정 전' 칸
    matT = MAT.reduce((a, g) => a + g.t, 0);
    const SUBs = grp(ALL.filter((it) => it.k === 'sub')), subT = SUBs.reduce((a, g) => a + g.t, 0);
    const DLs = grp(ALL.filter((it) => it.k === 'dl' && it.due >= K.today)), dlT = DLs.reduce((a, g) => a + g.t, 0);   // 계획 때문에 새로 납기 넘김
    const OLDs = grp(ALL.filter((it) => it.k === 'dl' && it.due < K.today)), oldT = OLDs.reduce((a, g) => a + g.t, 0);   // 이미 납기 지난 주문: 출하 일정 안내
    const sumD = (o) => DP.map((d) => [d[0], d[1].reduce((a_, g) => a_ + ((o || {})[g] || 0), 0)]).filter(([, t]) => t >= 50).sort((a_, b_) => b_[1] - a_[1]);
    const LF = sumD(K.left), ST = sumD(K.stale);
    const outL = (A, c, sb) => `<div class="tt">${n0(A.reduce((a_, z_) => a_ + z_[1], 0))}<small>톤</small></div><div class="k-more" style="padding:0 0 4px">${sb}</div>${A.map(([n, t]) => `<div class="k-li"><div class="n">${esc(n)}</div><div class="t ${c}">${n0(t)}t</div></div>`).join('')}`;
    const askl = ALN.length ? `<div class="k-askl" role="group" aria-label="라인"><span>라인</span>${['', ...ALN].map((l) => `<button type="button" data-askl="${l}" aria-pressed="${ASKL === l}">${l || '전체'}</button>`).join('')}</div>` : '';
    const ask = `${askl}<div class="k-ask">
<div class="k-card k-side"><h2>마케팅: 납기 조정<span class="who">고객 협의</span></h2><div class="tt">${n0(dlT)}<small>톤 · 납기 지연 ${DLs.length}곳</small></div>
${list(DLs, (g) => `납기 <b class="dt">${rng(g.due)}</b> → 생산 <b class="dt">${rng(g.pd)}</b>${g.dept.startsWith('컬러') || g.dept === '수요개발' ? '(추정)' : ''}`, '신규 납기 지연 없음')}
<details class="k-dt"><summary>납기 경과 ${n0(oldT)}t · ${OLDs.length}곳 <small>출하 일정 안내</small></summary>${list(OLDs, (g) => `납기 <b class="dt">${rng(g.due)}</b> → 생산 <b class="dt">${rng(g.pd)}</b>${g.dept.startsWith('컬러') || g.dept === '수요개발' ? '(추정)' : ''}`, '없음')}</details></div>
<div class="k-card k-side"><h2>마케팅: 주문 확보 요청<span class="who">주문 부족</span></h2><div class="tt">${n0(gapT)}<small>톤 · ${GAPS.length}곳</small></div><div class="k-n" title="표의 계 줄은 같은 라인 안 여유 그룹 물량으로 부족을 메운 값이라 이 합보다 작음">그룹별 부족 합(라인 안 상계 전)</div>
${GAPS.length ? ((gl) => GAPS.slice(0, TOPN).map(gl).join('') + more(GAPS.slice(TOPN), gl))((g) => `<div class="k-li"><div class="n"><span class="k-tag none">주문 부족</span>${esc(g.dept)} · ${esc(g.dst)}</div><div class="t bad">${n0(g.t)}t</div><div class="d">계획 ${n0(g.p)}t 중 주문 ${n0(g.p - g.t)}t</div></div>`) : '<div class="k-more">주문 부족 없음</div>'}</div>
<div class="k-card k-side"><h2>소재: 입고 요청<span class="who">소재·구매</span></h2><div class="tt">${n0(matT)}<small>톤 · ${MAT.length}곳</small></div>
${list(MAT, (g) => { const old = g.eta.filter((e) => e < addd(K.today, -30)), ov = g.eta.filter((e) => e < K.today && e >= addd(K.today, -30)), fu = g.eta.filter((e) => e >= K.today); return `필요 <b class="dt">${rng(g.pd.map((d) => addd(d, -1)))}</b>${old.length ? ' · <b class="bad">인도기한 30일 경과 · 발주 잔량 확인</b>' : ''}${ov.length ? ` · <b class="bad">인도기한 ${rng(ov)} 경과</b>` : ''}${fu.length ? ` · 입고 예정 <b class="dt">${rng(fu)}</b>` : ''}${g.k === 'none' ? (g.items.some((it) => it.rcv) ? ' · 발주량 입고 완료 · 소재 배정 확인' : g.items.some((it) => it.self) ? ' · 자가재 도금 생산 대기' : '') : ''}`; }, '소재 문제 없음')}</div>
<div class="k-card k-side"><h2>공정·출하: 부자재<span class="who">도료·필름</span></h2><div class="tt">${n0(subT)}<small>톤 · ${SUBs.length}곳</small></div>
${list(SUBs, (g) => `생산 <b class="dt">${rng(g.pd)}</b> · 납기 <b class="dt">${rng(g.due)}</b>`, PS.includes('C') ? '부자재 대기 없음' : '도금은 주문 단위 부자재 없음')}</div></div>
${false && (LF.length || ST.length) ? `<div class="k-ask">${LF.length ? `<div class="k-card k-side"><h2>생산계획: 계획 없는 주문<span class="who">9주 합</span></h2>${outL(LF, 'bad', '9주 안 생산 계획 칸이 없음: 판매계획·생산계획 협의@@PULL@@')}</div>` : ''}${ST.length ? `<div class="k-card k-side"><h2>마케팅: 오래 밀린 주문<span class="who">취소·재납기</span></h2>${outL(ST, 'dlc', '납기 30일 넘게 지났고 9주 계획에 없음(생산 중 잔량 포함): 취소·재납기·잔량 정리 확인')}</div>` : ''}</div>` : ''}`;
    // 대응안(11/17 사용자 '생산이 계획대로 안 되거나, 주문 충당이 안 되거나, 소재가 결국 안 들어오면: 차주 작업 당기기')
    const SW = (w.swap || []).filter((x) => PS.includes(x.pl));
    const PLN = { G: '도금', C: '컬러' };
    const GN = (g) => { const d = DEPT.find((d_) => d_[1].includes(g)); return d ? d[0] : g; };   // 그룹 → 표와 같은 부서 이름(가전내수 → 컬러수출)   // 한 그룹 = 한 부서면 표의 부서 이름, 여러 그룹이 한 부서면 그룹 이름(가전내수)   // 그룹 → 표와 같은 부서 이름
    const crow = (e, kind) => `<div class="r"><span title="${esc(e.con || '')}">${esc(e.con || '–')}</span><span>${n0(e.t)}</span><span>${esc(GN(e.g))} · ${esc(e.dst || '')}</span><span>${e.pd ? `${md(e.pd)}${e.ln ? ` ${esc(e.ln)}` : ''}` : '계획 없음'}</span><span class="${e.pd && e.due < e.pd ? 'dlc' : ''}">${md(e.due)}</span></div>`;
    const clist = (L, kind, n) => `<div class="k-con sw"><div class="r h"><span>계약번호</span><span>톤</span><span>부서 · 목적지</span><span>${kind === 'pull' ? '원래 생산' : '생산'}</span><span>납기</span></div>${L.slice(0, n).map((e) => crow(e, kind)).join('')}${L.length > n ? `<div class="k-more">외 ${L.length - n}건 · ${n0(L.slice(n).reduce((a_, e) => a_ + e.t, 0))}톤</div>` : ''}</div>`;
    // 빈 곳 메우기(11/17 사용자 '이번 주 부족하면 다음 주, 없으면 다다음 주: 재고가 많아지면 휴지가 낫다는 판단도'):
    // 판정 규칙: W+1·W+2 = 당김 · W+3 이후 = 납기 2주 안 급한 주문만 · 어느 주든 납기가 달을 넘겨 재고로 남는 주문은 공장 재고 상한을 넘기면 안 당김 · 그래도 남으면 휴지 검토
    const H = S.hy || {};
    const stockOf = (p) => { const ym = w.from.slice(0, 7), cur = H.asOf && H.asOf.slice(0, 7) === ym; const M_ = (H.months || []).find((x) => x.ym === ym); const sp = cur ? (H[p] || {}).stockPdt : M_ && M_[p] && M_[p].stockPdt; const e = sp ? (cur ? (sp.end ?? sp.now) : sp.end) : null; return { v: e ?? null, cap: (sp && sp.cap) || (H[p] || {}).stockPdt?.cap, cur }; };
    const USED = new Set(), HELD = { G: 0, C: 0 }, HOLE = {};   // 카드끼리 같은 주문 두 번 안 당김 · 재고는 공장 합 · 다른 라인 주문을 당기면 그 라인 그 주에 주문 미달
    const urgentTo = addd(w.to, 14);
    const plan = (x) => {
      const stk = stockOf(x.pl);
      let rem = x.need, added = 0, held = 0;   // held = 납기가 그 주 뒤라 재고로 머무는 양(이미 납기 지난·이번 주 납기 주문은 만들면 바로 나감)
      const st = (x.steps || []).filter((s_) => s_.k || x.pl === 'G').map((s_) => {   // 계획 밖 단계는 도금만(컬러 계획 밖 주문은 라인 미정)
        const rule = s_.k <= 2 ? 'all' : 'urgent';   // W+1·W+2 = 당김(재고는 주문마다 판단) · W+3 이후 = 급한 주문만
        const pool = rule === 'all' ? s_.items : rule === 'urgent' ? s_.items.filter((e) => e.due <= urgentTo) : [];
        const take = [];
        let skip = 0;
        const mEnd = addd(addd(w.from.slice(0, 7) + '-01', 32).slice(0, 7) + '-01', -1);   // 그 주가 속한 달 말
        for (const e of pool) {
          if (rem <= 0.5) break;
          if (e.con && USED.has(e.con)) continue;
          if (e.t > rem * 1.1 + 5) continue;                                   // 필요보다 큰 주문은 건너뜀(검토 11/17)
          const stays = e.due > mEnd;                                           // 납기가 달을 넘기면 월말 재고로 남음
          if (stays && stk.v != null && stk.cap && stk.v + HELD[x.pl] + e.t > stk.cap) { skip += e.t; continue; }   // 재고 상한을 넘기면 안 당김
          take.push(e); rem -= e.t; added += e.t; if (e.con) USED.add(e.con); if (stays) { held += e.t; HELD[x.pl] += e.t; }
          if (s_.k) { const cr = e.ln && e.ln !== x.line, hk = `${cr ? e.ln : x.line}|${s_.k}|${cr ? 'x' : 's'}|${x.line}`; HOLE[hk] = (HOLE[hk] || 0) + e.t; }   // 당긴 주 그 라인에 빈 칸(같은 라인 = 앞당김, 다른 라인 = 옮김)
        }
        const tt = take.reduce((a_, e) => a_ + e.t, 0);
        const early = tt && s_.k ? Math.round(take.reduce((a_, e) => a_ + e.t * Math.max(0, (new Date(e.pd) - new Date(addd(w.from, 3))) / 864e5), 0) / tt) : 0;
        return { ...s_, rule, take, tt, early, skip };
      });
      return { st, rem: Math.max(0, rem), added, held, heldAll: HELD[x.pl], stk, cross: st.flatMap((s_) => s_.take.filter((e) => e.ln && e.ln !== x.line).map((e) => ({ ...e, k: s_.k }))) };
    };
    const RULE = { all: '당김', urgent: `납기 ${md(urgentTo)} 이내만` };
    // 라인별 판단(11/17 사용자 '라인별로 보여줘야지'): 그룹마다 당긴 주문을 원래 라인에 모아, 라인의 빠질 몫에서 빼고 남는 몫 → 휴지·감속 일수
    const PUL = {};
    const PLANS = SW.map((x) => plan(x));
    SW.forEach((x, i) => { PUL[x.line] = (PUL[x.line] || 0) + (x.need - PLANS[i].rem); });
    const LN = (w.lines || []).filter((l) => PS.includes(/CGL/.test(l.line) ? 'G' : 'C')).sort((a_, b_) => (/CGL/.test(b_.line) - /CGL/.test(a_.line)) || a_.line.localeCompare(b_.line));
    // 11/17 사용자 '부족하거나 생산 이슈 나면 어떻게 할지 보여라': 라인마다 문제 → 대응 ①②③ 순서로 한 장
    const PW = {};   // 라인 → 당긴 주(라벨) → 톤
    SW.forEach((x, i) => PLANS[i].st.forEach((s_) => { if (s_.tt > 0.5) { const k_ = `${String(s_.k).padStart(2, '0')}|${s_.k ? lab(SEL + s_.k) : '미계획 주문'}`; (PW[x.line] = PW[x.line] || {})[k_] = ((PW[x.line] || {})[k_] || 0) + s_.tt; } }));
    const sumHtml = LN.length ? `<div class="k-card k-rs"><h2>라인별 부족 대응 <b class="dt">${md(w.from)}~${md(w.to)}</b></h2><div class="k-rsg">${LN.map((l) => {
      const pu = Math.min(PUL[l.line] || 0, l.need), rem = Math.max(0, l.need - pu), d = l.dayT ? rem / l.dayT : null, small = d != null && d < 0.2;
      const ho = Object.entries(HOLE).filter(([k_, v]) => k_.split('|')[0] === l.line && v > 0.5);
      const hoW = Object.entries(ho.reduce((a_, [k_, v]) => { const n_ = +k_.split('|')[1]; a_[n_] = (a_[n_] || 0) + v; return a_; }, {})).sort((a_, b_) => a_[0] - b_[0]);
      if (l.need < 0.5) return `<div><div class="h">${esc(l.line)} <small>판매재 ${n0(l.plan)}t</small></div><div class="v ok">문제 없음</div><div class="s">계획대로 생산, ${l.sel > 0.5 ? `소재 배정 전 ${n0(l.sel)}t 배정 확인` : '소재·주문 모두 있음'}</div></div>`;
      const acts = [];
      if (pu > 0.5) acts.push(`<li><b>당겨 생산 ${n0(pu)}t</b>: ${Object.entries(PW[l.line] || {}).sort((a_, b_) => (a_[0] < b_[0] ? -1 : 1)).map(([k_, t]) => `${esc(k_.split('|')[1])} ${n0(t)}t`).join(' · ')} <span class="who">편성</span></li>`);
      if (l.out > 0.5) acts.push(`<li><b>소재 지연 주문 ${n0(l.out)}t → 입고 후로 연기</b> <span class="who">소재</span></li>`);
      if (l.gap > 0.5) acts.push(`<li><b>주문 부족 ${n0(l.gap)}t</b>: 주문 확보 요청 <span class="who">마케팅</span></li>`);
      acts.push(rem > 0.5 ? (small ? `<li class="last">남는 ${n0(rem)}t는 하루치가 안 됨 → <b>작업 순서 조정</b> <span class="who">편성</span></li>` : `<li class="last bad"><b>${n0(rem)}t 부족 → 휴지 약 ${d.toFixed(1)}일 검토</b> <span class="who">생산계획</span></li>`) : '<li class="last ok"><b>다 채움</b>: 휴지 없음</li>');
      if (l.sel > 0.5) acts.push(`<li class="note">소재 배정 전 ${n0(l.sel)}t는 부족량에서 제외</li>`);
      const hoX = ho.filter(([k_]) => k_.split('|')[2] === 'x').reduce((a_, [k_, v]) => { const [, n_, , t_] = k_.split('|'); (a_[t_] = a_[t_] || {})[n_] = (a_[t_][n_] || 0) + v; return a_; }, {});   // 다른 라인이 이 라인 주문을 옮겨 감(주별)
      const outX = Object.entries(HOLE).filter(([k_, v]) => k_.split('|')[2] === 'x' && k_.split('|')[3] === l.line && v > 0.5).reduce((a_, [k_, v]) => { const f_ = k_.split('|')[0]; a_[f_] = (a_[f_] || 0) + v; return a_; }, {});
      if (hoW.length) acts.push(`<li class="note">앞당겨 여유 생기는 주: ${hoW.map(([n_, v]) => `${lab(SEL + +n_)} ${n0(v)}t`).join(' · ')}${Object.keys(hoX).length ? `: 이 중 ${Object.entries(hoX).map(([t_, W_]) => `${esc(t_)}로 이동 ${Object.entries(W_).sort((a_, b_) => a_[0] - b_[0]).map(([n_, v]) => `${lab(SEL + +n_)} ${n0(v)}t`).join('·')}`).join(' · ')}` : ''}</li>`);
      if (Object.keys(outX).length) acts.push(`<li class="note">${Object.entries(outX).map(([f_, v]) => `${esc(f_)} 주문 ${n0(v)}t 이동 → ${esc(f_)} 해당 주 여유 생김`).join(' · ')}</li>`);
      return `<div class="${rem > 0.5 && !small ? 'idle' : ''}"><div class="h">${esc(l.line)} <small>${l.fams && l.fams.length ? `${l.fams.join('·')} · ` : ''}판매재 ${n0(l.plan)}t${l.runD < 7 ? ` · 가동 ${l.runD}일` : ''}</small></div>
<div class="v">부족량 ${n0(l.need)}t</div><div class="s flow">소재 지연·미확보 ${n0(l.out)}t${l.gap > 0.5 ? ` + 주문 부족 ${n0(l.gap)}t` : ''} → 앞당겨 ${n0(pu)}t 보충 → ${rem > 0.5 ? `<b class="bad">${n0(rem)}t 부족</b>` : '<b>다 채움</b>'}</div><ol class="k-act">${acts.join('')}</ol></div>`;
    }).join('')}</div></div>` : '';
    const swHtml = SW.length ? SW.map((x, ix) => {
      const P = PLANS[ix];
      const flow = P.st.map((s_) => `<div class="k-step ${s_.tt > 0.5 ? 'on' : ''}"><div class="h">${s_.k ? (W[SEL + s_.k] ? `<b class="dt">${md(W[SEL + s_.k].from)}~${md(W[SEL + s_.k].to)}</b>` : lab(SEL + s_.k)) : '미계획 주문 <small>소재 있음</small>'}</div><div class="t">${s_.tt > 0.5 ? `+${n0(s_.tt)}t` : '–'}</div><div class="r">${s_.avail < 0.5 ? (s_.noFit > 0.5 ? `두께·폭 안 맞음 ${n0(s_.noFit)}t` : '소재 확보 주문 없음') : RULE[s_.rule]}${s_.tt > 0.5 && s_.k ? ` · 평균 ${s_.early}일 앞당김` : ''}${s_.skip > 0.5 ? ` · 재고 상한으로 ${n0(s_.skip)}t 제외` : ''}</div></div><div class="k-arr">›</div>`).join('');
      const idle = `<div class="k-step ${P.rem > 0.5 ? 'idle' : 'off'}"><div class="h">최종 부족</div><div class="t">${P.rem > 0.5 ? `${n0(P.rem)}t` : '0'}</div><div class="r">${P.rem > 0.5 ? '휴지 검토' : '다 채움'}</div></div>`;
      const stkTxt = P.stk.v != null && P.stk.cap ? `제품 재고 ${P.stk.cur ? '월말 예상' : '그 달 말'} ${n0(P.stk.v)}t / 재고 상한 ${n0(P.stk.cap)}t(${Math.round(P.stk.v / P.stk.cap * 100)}%)${P.held > 0.5 ? ` → 당긴 뒤 ${n0(P.stk.v + P.heldAll)}t(${Math.round((P.stk.v + P.heldAll) / P.stk.cap * 100)}%)` : ''}` : '제품 재고 자료 없음';
      const verdict = P.rem > 0.5
        ? `${P.st.filter((s_) => s_.tt > 0.5).map((s_) => `${s_.k ? lab(SEL + s_.k) : '미계획'} ${n0(s_.tt)}t`).join(' · ') || '당길 주문 없음'}${x.need - P.rem > 0.5 ? ' 당겨 생산' : ''} · ${n0(P.rem)}t 부족 → 휴지 검토`
        : `${P.st.filter((s_) => s_.tt > 0.5).map((s_) => `${s_.k ? lab(SEL + s_.k) : '미계획'} ${n0(s_.tt)}t`).join(' · ')} 당겨 생산해 다 채움`;
      const pulled = P.st.flatMap((s_) => s_.take.map((e) => ({ ...e, wk: s_.k ? lab(SEL + s_.k) : '미계획' })));
      const crossTxt = P.cross.length ? `<span class="bad">${Object.entries(P.cross.reduce((a_, e) => { const k_ = `${e.ln}|${e.k}`; a_[k_] = (a_[k_] || 0) + e.t; return a_; }, {})).map(([k_, v]) => `${k_.split('|')[0]} ${lab(SEL + +k_.split('|')[1])} ${n0(v)}t을 ${esc(x.line)}로 옮김(${k_.split('|')[0]} 해당 주 여유 생김)`).join(' · ')}</span>` : '';
      return `<details class="k-card k-sw"><summary><span class="sh"><b>${esc(GN(x.g))} · ${esc(x.line)}</b>${x.al ? ` <span class="k-al">${esc(x.al)}</span>` : ''}</span><span class="sv">부족량 ${n0(x.need)}t${x.out > 0.5 ? `(소재 ${n0(x.out)}${x.gap ? ` · 주문 부족 ${n0(x.gap)}` : ''})` : x.gap ? '(주문 부족)' : ''} → ${P.rem > 0.5 ? `<b class="idl">${n0(P.rem)}t 부족</b>` : '<b>다 채움</b>'}${P.cross.length ? ' · <b class="bad">다른 라인 주문 포함</b>' : ''}</span><span class="cv">▾</span></summary>
<div class="k-flow">${flow}${idle}</div>
<div class="k-vd ${P.rem > 0.5 ? 'idle' : ''}">${verdict}<span>${stkTxt}</span>${crossTxt}</div>
<div class="k-swl"><div><h3>미룰 주문(소재 지연·미확보)<span>${n0(x.out)}t</span></h3>${x.push.length ? clist(x.push, 'push', 5) : '<div class="k-more">없음</div>'}</div>
<div><h3>당겨 생산할 주문<span>${n0(P.added)}t</span></h3>${pulled.length ? clist(pulled, 'pull', 5) : '<div class="k-more">당길 주문 없음</div>'}</div></div>
<details class="k-dt"><summary>${W[SEL + 1] ? `${lab(SEL + 1)}로` : '다음 주로'} 미뤄도 되는 주문 ${(x.defer || []).length}건</summary>${(x.defer || []).length ? clist(x.defer, 'defer', 8) : '<div class="k-more">없음</div>'}</details></details>`;
    }).join('') : '<div class="k-card"><div class="k-more">이 주 부족량 없음</div></div>';
    // 일정 지연 대비(11/17 사용자 '수리나 test, 작업이 예상보다 늦게 진행되면')
    const DL = (K.delay || []).slice().sort((a_, b_) => (a_.from < b_.from ? -1 : a_.from > b_.from ? 1 : a_.line.localeCompare(b_.line))).filter((e) => !/재가동/.test(e.ev) && PS.includes(/CGL/.test(e.line) ? 'G' : 'C') && e.to >= (SEL === 0 ? K.today : w.from) && e.from <= W[Math.min(SEL + 3, W.length - 1)].to);
    const dlHtml = DL.length ? DL.map((e, i) => `<div class="k-li op" data-x="dl${i}"><div class="n"><span class="k-tag wait">${esc(e.line)}</span>${esc(e.ev)} · <b class="dt">${md(e.from)}${e.to !== e.from ? `~${md(e.to)}` : ''}</b></div><div class="t">1일 늦으면 −${n0(e.lost1)}t <span class="cv">▾</span></div>
<div class="d">2일 늦으면 −${n0(e.lost2)}t · 7일간 영향 주문 ${n0(e.totT ?? 0)}t${e.riskT ? ` · <b class="bad">추가 납기 지연 ${n0(e.riskT)}t</b>` : ''}${e.lateT ? ` · <span class="dlc">납기 경과 ${n0(e.lateT)}t</span>` : ''}${!e.orders.length ? ' · 판매 주문 없음: 자가재 생산(지연 시 컬러 소재 영향)' : ''}</div></div>
<div class="k-con sw" id="dl${i}" hidden><div class="r h"><span>계약번호</span><span>톤</span><span>부서 · 목적지</span><span>생산</span><span>납기</span></div>${e.orders.map((z) => `<div class="r"><span>${esc(z.con || '–')}</span><span>${n0(z.t)}</span><span>${esc(GN(z.g))} · ${esc(z.dst || '')}</span><span>${md(z.pd)}</span><span class="${z.risk ? 'bad' : z.late ? 'dlc' : ''}">${md(z.due)}</span></div>`).join('')}
</div>`).join('') : '<div class="k-more">이 기간 수리·M/C·휴지 일정 없음</div>';
    const dlSec = `<div class="k-h">수리·M/C·휴지 지연 대비<b class="dt">${md(w.from)}~${md(W[Math.min(SEL + 3, W.length - 1)].to)}</b></div><div class="k-card k-side">${dlHtml}</div>`;
    const VW = [['a', '준비 현황'], ['b', '부족 대응'], ['c', '일정 지연 대비']];
    const seg = `<div class="k-seg">${VW.map(([k, t]) => `<button type="button" data-v="${k}" class="${VIEW === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const pull0 = PLANS.reduce((a_, P) => a_ + P.st.filter((s_) => !s_.k).reduce((b_, s_) => b_ + s_.tt, 0), 0);
    const NOP = T.p < 0.5 && T.o < 0.5;   // 11/17 검토: 판매재 계획 없는 주 = 한 줄만
    const body = NOP && VIEW !== 'c' ? kpi : VIEW === 'a' ? `${kpi}<div style="margin:14px 0">${dtab}</div>${ask.replace('@@PULL@@', pull0 > 0.5 ? ` · 이 중 ${n0(pull0)}t은 이 주 부족분에 당김` : '')}`   /* 12/6 사용자 '라인별 생산계획은 다시 위로': 주 숫자 → 라인별 표 → 할 일 카드(원래 순서), 표 양식만 바뀜 */
      : VIEW === 'b' ? `${sumHtml}<div class="k-h">그룹·라인별 상세</div>${swHtml}`
      : `<div class="k-h">수리·M/C·휴지 지연 대비<b class="dt">${md(w.from)}~${md(W[Math.min(SEL + 3, W.length - 1)].to)}</b></div><div class="k-card k-side">${dlHtml}</div>`;
    m.innerHTML = `<div class="k-top"><span class="as">기준 <b class="dt">${md(K.today)}</b>${K.planAt ? ` · 계획 <b class="dt">${md(K.planAt)}</b>` : ''}</span>${seg}</div>
${chips}${prog}${body}`;
    /* 12/6: 라인별 표에서 값이 하나도 없는 칸(전부 '–')은 숨기고 표 밑에 이름만 — 예외 먼저(docs/60 ⑩) */
    m.querySelectorAll('table.k-dl').forEach((t) => { if (!t.tHead || t.tHead.rows.length < 2) return; const hr = t.tHead.rows[1], n = hr.cells.length, B = [...t.tBodies[0].rows].map((r) => [...r.cells].slice(-n)), E = [];   /* 줄마다 끝 n칸 = 숫자 칸(앞 칸은 합친 라인 칸 · 부서 칸) */
      for (let c = 0; c < n; c++) if (B.length && B.every((r) => /^[–\-]?$/.test(r[c].innerText.trim()))) E.push(c);
      if (!E.length) return; let p = 0; const G = [...t.tHead.rows[0].cells].slice(1).map((g) => { const a_ = p; p += g.colSpan; return [g, a_, p]; });
      E.forEach((c) => { hr.cells[c].hidden = true; B.forEach((r) => { r[c].hidden = true; }); const g = G.find(([, a_, b_]) => c >= a_ && c < b_); if (g) { if (g[0].colSpan > 1) g[0].colSpan -= 1; else g[0].hidden = true; } });
      const nm = E.map((c) => hr.cells[c].childNodes[0].textContent.trim()).join(' · '), lg = t.closest('.k-card') && t.closest('.k-card').querySelector('.k-lg'); if (lg) { const hn = nm.split(' · '); lg.querySelectorAll('span').forEach((sp) => { const r = (sp.textContent.split('=')[1] || '').split('·').map((x) => x.trim()).filter(Boolean); if (r.length && r.every((x) => hn.includes(x))) sp.remove(); }); lg.insertAdjacentHTML('afterbegin', `<span class="k-emp">값 없는 칸 숨김: ${esc(nm)}</span>`); } });
    if (window.WKC) { if (!WKC._m) { WKC._m = 1; WKC.mount('wk', () => SEL, () => render(D)); } else WKC.redraw(); }   /* 12/6: 생산 편성 흐름 띠(주간 관제 → 주간 편성 → 대상재 편성 → 작업 순서, 같은 주 · 같은 계획) */
    m.querySelectorAll('[data-v]').forEach((e) => e.addEventListener('click', () => { VIEW = e.dataset.v; try { sessionStorage.setItem('wk-v', VIEW); } catch (x) { /* 무시 */ } render(D); }));
    m.querySelectorAll('[data-i]').forEach((e) => e.addEventListener('click', () => { SEL = +e.dataset.i; render(D); }));
    m.querySelectorAll('[data-askl]').forEach((e) => e.addEventListener('click', () => { ASKL = e.dataset.askl; const y = scrollY; render(D); scrollTo(0, y); }));
    m.querySelectorAll('.k-li.op').forEach((e) => e.addEventListener('click', () => { const c = document.getElementById(e.dataset.x); c.hidden = !c.hidden; e.classList.toggle('open', !c.hidden); }));
  }
  let LD = null, SUB = false;
  CT.boot(['suju.enc.json'], (D) => { LD = D; render(D); if (!SUB && window.UI && UI.onScope) { SUB = true; UI.onScope(() => render(LD)); } });
})();
