/* 12/8 사용자 '그룹별로 그 달의 판매량 · 생산량 · 재고량 목표치가 있고 실적이 있을 거 아냐, 홈판 상단에 게이지 차트로 한눈에'
   목표 = 판생 회의 시트 이번 달(PS.ledger — 화면에서 고친 값 포함) 그룹 줄 합: 판매 s · 생산 p · 월말 재고 sf
   실적 = 판매: 판매생산속보 출하 실적(portal sr.ship, 눈금 = 오늘까지 출하 계획 sched)
          생산: 일일 생산 실적(pan_rows daily — 정품 + 주문외, 옅은 호 = 월말 전망 fc)
          재고: 그룹 제품 재고(portal stockTrend 마지막 날), 자가재 월말 목표는 판생 회의 시트에 없어 가동포털 그룹 월 계획의 목표
   window.PANGG = { set(portal), html({ L, cm, rows }) } — 관문(P77)이 같은 값을 다시 계산해 대조하도록 window.__gg 에 숫자를 남김 */
(function () {
  let P = null;
  const f0 = (v) => Math.round(v).toLocaleString('ko-KR'), sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + f0(Math.abs(v));
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const G = [   /* [이름, 판생 회의 시트 줄 고르기, 일일 실적 줄 고르기, 속보 출하 이름, 재고 추이 키] */
    ['도금판매', (x, g) => g === '도금국내' && /도금판매/.test(x.lab.replace(/\s/g, '')), (r) => r.grp === '도금판매' && /^r/.test(r.k), '도금판매', 'g:G국내'],
    ['도금수출', (x, g) => g === '도금수출', (r) => r.grp === '도금수출' && /^r/.test(r.k), '도금수출', 'g:G수출'],
    ['자동차강판', (x, g) => g === '자동차', (r) => r.grp === '자동차강판' && /^r/.test(r.k), '자동차강판', 'g:G자동차'],
    ['자가재', (x, g) => g === '자가재', (r) => r.k === 'self', null, '도금 제품(자가재)'],
  ];
  const SHOW = { 도금판매: '도금국내', 도금수출: '도금수출', 자동차강판: '자동차', 자가재: '자가재' };   /* 판생 화면 이름(관문 P14 — 판생 그룹 이름은 도금국내 · 자동차) */
  const R0 = 46, CX = 60, CY = 58, LEN = Math.PI * R0;
  const arc = `M ${CX - R0} ${CY} A ${R0} ${R0} 0 0 1 ${CX + R0} ${CY}`;
  const pt = (f, r) => { const a = Math.PI * (1 - Math.max(0, Math.min(1, f))); return [CX + r * Math.cos(a), CY - r * Math.sin(a)]; };
  /* 반원 게이지: v = 실적 비율(눈금 끝 = scale), ghost = 옅은 호(전망), tick = 눈금(오늘까지 계획 · 100%) */
  const svg = (v, scale, cls, ghost, tick, lab) => {
    const fr = (x) => Math.max(0, Math.min(1, x / scale));
    const tk = tick == null ? '' : (() => { const [x1, y1] = pt(fr(tick), R0 - 11), [x2, y2] = pt(fr(tick), R0 + 11); return `<line class="ggk" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`; })();
    return `<svg class="ggs" viewBox="0 0 120 66" role="img" aria-label="${lab}"><path class="ggt" d="${arc}"/>${ghost == null ? '' : `<path class="ggh" d="${arc}" stroke-dasharray="${(LEN * fr(ghost)).toFixed(1)} ${LEN.toFixed(1)}"/>`}<path class="ggv ${cls}" d="${arc}" stroke-dasharray="${(LEN * fr(v)).toFixed(1)} ${LEN.toFixed(1)}"/>${tk}<text x="${CX}" y="${CY - 4}" class="ggp">${Math.round(v * 100)}%</text></svg>`;
  };
  const cell = (o) => `<div class="ggc g-${o.st || ''}">${o.svg}<div class="ggx"><b>${o.big}</b><span>${o.sub}</span>${o.chip ? `<em class="g-${o.st || ''}">${o.chip}</em>` : ''}</div></div>`;
  const none = (t) => `<div class="ggc ggn"><span>${t}</span></div>`;

  function calc(L, cm, rows) {
    const B = PS.base(), Lm = L[cm] || {}, sr = P && P.sr, ship = (sr && sr.ship) || [], ST = (P && P.stockTrend) || [];
    const sd = ST.reduce((q, x) => (x[0] > q ? x[0] : q), ''), stk = {}; for (const x of ST) if (x[0] === sd) stk[x[1]] = x[2];
    const selfTg = (() => { const g = ((P && P.groups) || []).find((x) => x.key === 'G자가재'), m = g && g.prod && /목표 ([\d,]+)/.exec(g.prod.note || ''); return m ? +m[1].replace(/,/g, '') : null; })();
    const D = rows || [];
    return G.map(([nm, pick, dpick, shipNm, stKey]) => {
      const rr = B.ledger.rows.filter((x) => (x.kind === 'dept' || x.kind === 'mkt') && pick(x, PS.grpOfRow(x))).filter((x) => !(x.kind === 'mkt' && nm !== '자가재'));
      const sum = (k) => rr.reduce((q, x) => q + ((Lm[x.r] || {})[k] || 0), 0);
      const dr = D.filter(dpick), sh = ship.find((x) => x.name === shipNm);
      const o = { nm, rows: rr.map((x) => x.r), ps: sum('p'), ss: sum('s'), sf: nm === '자가재' ? selfTg : sum('sf'),
        pa: dr.reduce((q, r) => q + (r.a[0] || 0) + (r.a[1] || 0), 0), pf: dr.reduce((q, r) => q + (r.fc || 0), 0),
        sa: sh ? sh.actual : null, sd: sh ? sh.sched : null, sk: stk[stKey] != null ? stk[stKey] : null };
      return o;
    });
  }

  function html(ctx) {
    if (!P || !window.PS) return '';
    const { L, cm, rows, dAsOf } = ctx;
    { const sa0 = String((P.sr || {}).asOf || '').slice(0, 10), srM = sa0 ? new Date(Date.parse(sa0) - 864e5).toISOString().slice(0, 7) : '';   // 1/2 검수 08:34 틀림: 회의 시트 달(cm)과 속보 · 일일 실적 달이 다르면 섞지 않음(1월 열 없는 회의 시트 → 12월 목표에 1월 실적이 붙었음)
      if (srM && srM !== cm) { window.__gg = { cm, V: [], off: srM }; return `<section class="pn ggw" id="gg"><header><h2>${PS.mLab(srM)} 그룹별 목표 대비 실적</h2><span class="u">판생 회의 시트에 ${PS.mLab(srM)} 없음</span></header></section>`; } }
    const V = calc(L, cm, rows), sr = P.sr || {}, ST = P.stockTrend || [], sd = ST.reduce((q, x) => (x[0] > q ? x[0] : q), '');
    window.__gg = { cm, V };
    const sAs = String(sr.asOf || '').slice(0, 10);
    const pa4 = V.reduce((q, o) => q + (o.pa || 0), 0), dum = (rows || []).filter((r) => r.k === 'dummy').reduce((q, r) => q + (r.a[0] || 0) + (r.a[1] || 0), 0);   /* 12/9: 4그룹 합과 머리 '까지 실적'(라인 전체)의 차 = 그룹 없는 더미 */
    const body = V.map((o) => {
      const sale = o.sa == null || !o.ss ? none(o.nm === '자가재' ? '자가재는 컬러 소재로 넘김<br>출하 실적 없음' : '출하 실적 자료 없음') : (() => {
        const r = o.sa / o.ss, gap = o.sa - (o.sd || 0), st = gap >= 0 ? 'ok' : 'bad';
        return cell({ svg: svg(r, 1, st, null, o.sd != null ? o.sd / o.ss : null, `${SHOW[o.nm]} 판매 ${Math.round(r * 100)}%`), big: `${f0(o.sa)}<small> / ${f0(o.ss)}t</small>`, sub: `${md(sAs)}까지 출하 계획 ${f0(o.sd || 0)}t`, chip: `계획 대비 ${sg(gap)}t`, st });
      })();
      const prod = !o.ps ? none('생산 계획 없음') : (() => {
        const r = o.pa / o.ps, fr = o.pf / o.ps, gap = o.pf - o.ps, st = gap >= -0.5 ? 'ok' : 'bad';
        return cell({ svg: svg(r, 1, st, fr, null, `${SHOW[o.nm]} 생산 ${Math.round(r * 100)}%, 월말 전망 ${Math.round(fr * 100)}%`), big: `${f0(o.pa)}<small> / ${f0(o.ps)}t</small>`, sub: `월말 전망 ${f0(o.pf)}t(${Math.round(fr * 100)}%)`, chip: gap >= -0.5 ? `계획 달성 ${sg(gap)}t` : `미달 ${sg(gap)}t`, st });
      })();
      const stock = o.sk == null || !o.sf ? none(o.sk == null ? '재고 자료 없음' : '월말 재고 목표 없음') : (() => {
        const r = o.sk / o.sf, gap = o.sk - o.sf, st = Math.abs(r - 1) <= 0.1 ? 'ok' : 'warn';
        return cell({ svg: svg(r, 1.5, st, null, 1, `${SHOW[o.nm]} 재고 ${Math.round(r * 100)}%`), big: `${f0(o.sk)}<small> / ${f0(o.sf)}t</small>`, sub: `${md(sd)} 재고 · 월말 목표 ${f0(o.sf)}t`, chip: Math.abs(r - 1) <= 0.1 ? `목표 수준 ${sg(gap)}t` : `목표보다 ${gap > 0 ? '많음' : '적음'} ${sg(gap)}t`, st });
      })();
      return `<div class="ggr" data-gk="${o.nm}"><b class="ggg">${SHOW[o.nm]}</b>${sale}${prod}${stock}</div>`;
    }).join('');
    return `<section class="pn ggw" id="gg"><header><h2>${PS.mLab(cm)} 그룹별 목표 대비 실적</h2><span class="u">톤, 목표 = 판생 회의 시트 ${PS.mLab(cm)}(판매 계획 · 생산 계획 · 월말 재고 계획), 자가재 재고 목표는 회의 시트에 없어 가동포털 월 계획</span></header>
      <div class="ggh0"><span></span><span><b>판매</b><small>출하 실적 ÷ 판매 계획 · 눈금 = ${md(sAs)}까지 출하 계획</small></span><span><b>생산</b><small>${dAsOf ? `${md(dAsOf)}까지 ` : ''}생산 실적 ÷ 생산 계획 · 옅은 호 = 월말 전망</small></span><span><b>재고</b><small>${md(sd)} 제품 재고 ÷ 월말 재고 목표 · 눈금 = 목표(100%)</small></span></div>
      <div class="ggb">${body}</div>${dum > 0.5 ? `<p class="u ggnt">${dAsOf ? `${md(dAsOf)}까지 ` : ''}생산 4그룹 합 ${f0(pa4)}t + 그룹 없는 주문외(생산실 더미) ${f0(dum)}t = 라인 실적 ${f0(pa4 + dum)}t</p>` : ''}</section>`;
  }
  window.PANGG = { set(p) { P = p; }, html, has: () => !!P };
})();
