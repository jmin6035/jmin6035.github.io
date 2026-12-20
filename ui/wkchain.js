/* 주간 라인별 표 하나(12/6 사용자 '라인별 편성 가능 여부 · 주차별 생산 대상재 확정 · 라인별 생산 계획 세 개 전부 똑같은 거잖아 — 주간인데 왜 다 다른 걸 보여주냐'):
   주간 관제 · 주간 편성 · 생산 대상재 편성 세 탭이 같은 표를 씀 — 같은 주 · 같은 줄(라인 → 부서) · 같은 칸.
   계획 = 주간 관제 판매재(wk8 byLn.p) + 자가재(01 일별 가동계획 = 도금 달력 planGrp), 주문 = wk8 byLn.o(그 주 생산할 주문),
   편성 = 그 주 달력에 깐 주문(도금 cg_calendar · 컬러 cc_calendar items), 편성 주문의 진행 단계 = 주문진도와 같은 함수(ct_orders.js CTORD.info),
   납기 지연 = wk8 byLn.dln. 자료 = suju.enc.json · cg_calendar.enc.json · cc_calendar.enc.json · 주문진도(CTORD.FILES) */
(() => {
  const PW_KEY = 'cgl-analysis-pw';
  const CSS = `.wkb{display:flex;flex-direction:column;gap:12px;margin:12px 0}.wkb .card{margin:0}
.lanes{display:flex;flex-direction:column}.wfold{all:unset;cursor:pointer;margin-left:auto;font-size:13.5px;font-weight:700;color:var(--brand,#1f5fae);border:1px solid var(--line);border-radius:8px;padding:4px 10px;background:var(--surface,#fff)}.wkb-h h2,.wkb-l h2{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.lb{display:grid;grid-template-columns:86px minmax(0,1fr);border-top:1px solid var(--line)}.lb.pc{border-top:3px solid var(--ink-2)}.lb.tt{border-top:2px solid var(--ink)}.lb.lbh{border-top:0}
.lbn{display:flex;flex-direction:column;justify-content:center;padding:4px 6px;background:var(--tint-2,#eef2f6)}.lbn b{font-size:17px;font-weight:800}.lbn span{font-size:13.5px;color:var(--ink-2)}.lbh .lbn{background:none;font-size:13.5px;font-weight:700;color:var(--ink-2)}
.lr{display:grid;grid-template-columns:84px 76px repeat(4,minmax(0,1fr)) 70px;gap:4px;align-items:stretch;padding:2px 0 2px 6px}
.lr>div{min-width:0;border-radius:7px;padding:1px 8px;display:flex;flex-direction:column;justify-content:center}
.lr.lhd>div{font-size:13.5px;font-weight:700;color:var(--ink-2);text-align:center;align-items:center}.lr.lhd small{font-size:12.5px;font-weight:500;color:var(--ink-3)}.lr.lhd .lg{align-items:flex-start}
.lr .lg{font-size:14.5px;font-weight:700}.lr.ls .lg{font-weight:800;font-size:15px}.lr.self .lg,.lr.self .lp b{color:var(--ink-2)}
.lr .lp{text-align:right;align-items:flex-end}.lr .lp b{font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}.lr.ls .lp b{font-size:18px}
.lr.ls{background:var(--tint,#f4f7fa);border-radius:8px}.lr.gp+.lr.gp{border-top:1px dashed var(--grid,#e1e7ee)}
.lr .stg{background:none}.lr .stg.na{color:var(--ink-3);align-items:center;font-size:14px}
.lr .sv{display:flex;align-items:center;gap:8px}.lr .sv b{font-size:16px;font-weight:800;font-variant-numeric:tabular-nums;min-width:46px}.lr.ls .sv b{font-size:17px}
.lr .sb{position:relative;flex:1;height:6px;border-radius:3px;background:var(--grid,#e1e7ee)}.lr .sb i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:var(--brand,#1f5fae)}.lr .sb u{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--ink)}
.lr .ss{font-size:13.5px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}.lr .ss em{font-style:normal;color:var(--bad);font-weight:700}
.lr .stg.bad{background:#fde8e3;box-shadow:inset 0 0 0 1.5px #ef9f8c}.lr .stg.bad .sv b{color:var(--bad)}.lr .stg.bad .sb i{background:var(--bad)}
.lr .ldl{align-items:center}.lr .ldl b{font-size:16px;font-weight:800;color:var(--ink-3)}.lr .ldl.on{background:rgba(109,40,217,.09)}.lr .ldl.on b{color:#6d28d9}
.wkh{display:grid;gap:4px;font-variant-numeric:tabular-nums;align-items:stretch}
.wkh .hh{all:unset;box-sizing:border-box;text-align:center;font-size:14px;font-weight:800;color:var(--ink);padding:4px 2px;border-radius:8px;cursor:pointer;white-space:nowrap}.wkh .hh small{display:block;font-size:13px;font-weight:600;color:var(--ink-3)}.wkh .hh.l{cursor:default;text-align:left;color:var(--ink-2)}.wkh .hh.on{background:var(--ink);color:#fff}.wkh .hh.on small{color:#dfe6ee}
.wkh .hl{display:flex;align-items:center;font-size:15px;font-weight:800;padding-left:4px;background:var(--tint-2,#eef2f6);border-radius:8px}.wkh .hg{display:flex;align-items:center;font-size:14px;font-weight:600;color:var(--ink-2)}.wkh .hg.ls{font-weight:800;color:var(--ink)}.wkh .hc.gp{min-height:30px;flex-direction:row;align-items:center;gap:6px;justify-content:center}.wkh .hc.gp b{font-size:14.5px}.wkh .hc.gp span{font-size:12.5px}.wkh .ls:not(.hl){margin-top:6px}
.wkh .hc{all:unset;box-sizing:border-box;cursor:pointer;min-height:40px;border-radius:8px;text-align:center;background:var(--tint,#f1f5f9);display:flex;flex-direction:column;justify-content:center;padding:2px 3px;min-width:0}.wkh .hc b{font-size:16px;font-weight:800}.wkh .hc span{font-size:13px;color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wkh .hc.y{background:#fdf0d0}.wkh .hc.y b{color:#8a5a00}.wkh .hc.r{background:#f9d4cc}.wkh .hc.r b{color:var(--bad)}.wkh .hc.na{color:var(--ink-3);font-size:14px}.wkh .hc:hover{filter:brightness(.96)}
.wkh .hc.on{box-shadow:inset 0 0 0 3px var(--ink)}.wkh .pc{margin-top:14px}.wkh .tt{margin-top:6px}.wkh .hl.tt{border-top:2px solid var(--ink);padding-top:4px}.wkh .hc.tt b{font-size:17px}
.hlg2{display:flex;gap:14px;font-size:13.5px;color:var(--ink-2);margin-top:8px}.hlg2 i{display:inline-block;width:13px;height:13px;border-radius:3px;margin-right:5px;vertical-align:-2px;background:var(--tint,#f4f7fa)}.hlg2 i.y{background:#fdf0d0}.hlg2 i.r{background:#f9d4cc}
.wkb-kpi>div:not(.wkc-chk){display:none}.wkb-kpi{display:block!important}.wkb-kpi>.wkc-chk{margin:0;display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px}
details.wkd{margin:12px 0}details.wkd>summary{cursor:pointer;font-size:15.5px;font-weight:800;padding:10px 14px;background:var(--surface,#fff);border:1px solid var(--line);border-radius:12px;list-style:none}details.wkd>summary::before{content:'▸ ';color:var(--ink-3)}details.wkd[open]>summary::before{content:'▾ '}details.wkd>summary small{font-weight:500;color:var(--ink-2);margin-left:8px;font-size:13.5px}

@media (max-width:1100px){.lr{grid-template-columns:76px 64px repeat(4,minmax(0,1fr))}.lr .ldl,.lr.lhd>div:last-child{display:none}}
table.wkt{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:15px}
table.wkt :is(th,td){border:1px solid var(--line);padding:6px 7px;text-align:center;white-space:nowrap}
table.wkt thead th{background:var(--th,#0b3a75);color:var(--th-ink,#fff);font-weight:700;font-size:14px}
table.wkt thead th small{display:block;font-weight:500;font-size:12px;opacity:.85}
table.wkt td.n{text-align:right}table.wkt td.z{color:var(--ink-3)}
table.wkt th.ln{background:var(--tint-2);color:var(--ink);vertical-align:middle;font-size:16px;font-weight:800}table.wkt th.ln small{display:block;font-size:12.5px;font-weight:500;color:var(--ink-2)}
table.wkt tr.ls>*{background:var(--tint);font-weight:800;border-top:2px solid var(--ink-2)}table.wkt tr.ls>th.ln{border-top:2px solid var(--ink-2)}
table.wkt tr.gp th{font-weight:600;color:var(--ink)}table.wkt tr.self td,table.wkt tr.self th{color:var(--ink-2)}
table.wkt tr.tt>*{background:var(--tint-2);font-weight:800;border-top:2px solid var(--ink)}
table.wkt .neg{color:var(--bad)!important}table.wkt .dl{color:#6d28d9!important;font-weight:700}
table.wkt td small{color:var(--ink-3);font-size:12.5px;margin-left:3px}
table.wkt td.pgb{width:84px;min-width:64px;padding:6px 8px}table.wkt .sb3{display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--grid,#e9edf2);gap:1px}table.wkt .sb3 i{display:block;height:100%}table.wkt .sb3 .k0{background:#d4572a}table.wkt .sb3 .mt{background:#1f5fae}table.wkt .sb3 .wo{background:#1d7a46}
.wkt-w{overflow-x:auto;scroll-margin-top:90px}table.wkt td.neg:not(.z){background:rgba(212,87,42,.09)}table.wkt td.dl:not(.z){background:rgba(109,40,217,.08)}
.k-kpi>.wkc-chk{grid-column:1/-1;order:9;background:none;border:0;padding:0;display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px}.wkc-chk .wh{display:flex;align-items:center;justify-content:center;text-align:center;background:#d4572a;color:#fff;border-radius:12px;font-size:15px;font-weight:800;padding:6px}.wkc-chk .wcs{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px}.wkc-chk .wc{display:flex;flex-direction:column;gap:2px;background:var(--surface,#fff);border:1.5px solid #f3c4b1;border-left:6px solid #e0533f;border-radius:12px;padding:7px 11px;text-decoration:none;color:var(--ink)}.wkc-chk .wc.l2{border-color:#f6d3b6;border-left-color:#f08a3c}.wkc-chk .wc:hover{box-shadow:0 2px 10px rgba(15,30,50,.08)}.wkc-chk .t{font-weight:800;font-size:15px}.wkc-chk .d1{font-size:13.5px;color:var(--ink-2)}.wkc-chk .rw{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:2px 6px;margin-top:auto}.wkc-chk .rw b{font-size:15px;font-weight:800;color:#b4430f}.wkc-chk .go{font-size:13.5px;color:#1f5fae;white-space:nowrap}table.wkt tr.ls.pc>*{border-top:4px solid var(--ink)}
.wkt-kpi .kd{font-size:15px;font-weight:800;color:var(--ink-2);margin-left:10px;letter-spacing:0}.wkt-kpi .kd.bad{color:var(--bad)}
.wkt-kpi .kmb{position:relative;height:8px;border-radius:4px;background:var(--grid,#e9edf2);margin:6px 0 5px}.wkt-kpi .kmb i{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--brand,#1f5fae)}.wkt-kpi .kmb i.bd{background:var(--bad)}.wkt-kpi .kmb u{position:absolute;top:-4px;bottom:-4px;width:2.5px;margin-left:-1px;background:var(--ink)}.wkt-note{font-size:13.5px;color:var(--ink-2);margin:6px 0 0}`;
  const n0 = (v) => Math.round(v || 0).toLocaleString('ko-KR');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let SJ = null, CG = null, CC = null, ready = null;
  const scopeNow = () => { const sc = (window.UI && UI.scope && UI.scope()) || 'all'; return sc === 'G' ? ['G'] : sc === 'C' ? ['C'] : ['G', 'C']; };
  const DEP = { 수출: '도금수출', 국내: '도금국내', 도금수출: '도금수출', 도금국내: '도금국내', 자동차: '자동차', 자가재: '자가재', 건재수출: '컬러수출', 가전수출: '컬러수출', 가전내수: '컬러수출', 컬러수출: '컬러수출', 주문재: '컬러건재', 계획재: '컬러건재', 컬러건재: '컬러건재', 수요개발: '수요개발' };
  const ORDER = ['도금수출', '도금국내', '자동차', '자가재', '컬러수출', '컬러건재', '수요개발', '그룹 미상'];
  async function load() {
    if (ready) return ready;
    ready = (async () => {
      let pw = ''; try { pw = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
      if (!pw || !window.GP) return false;
      const g = async (n) => { try { const e = await GP.latest(n); return e ? await GP.decryptJSON(e, pw) : null; } catch (e) { return null; } };
      [SJ, CG, CC] = await Promise.all([g('suju.enc.json'), g('cg_calendar.enc.json'), g('cc_calendar.enc.json')]);
      if (window.CTORD && CTORD.FILES && CTORD.init && !window.__wktOrd) { const E = await Promise.all(CTORD.FILES.map(g)), D = {}; CTORD.FILES.forEach((f, k) => { D[f.replace(/\.enc\.json$/, '')] = E[k]; }); if (D.cg_order_progress || D.cc_order_progress) { try { CTORD.init(D); window.__wktOrd = 1; } catch (e) { /* 무시 */ } } }
      return !!(SJ && SJ.wk8);
    })();
    return ready;
  }
  const stg = (pl, con) => { try { const i = window.CTORD && CTORD.info && CTORD.info(pl, con); if (!i) return 'na'; return i.k === CTORD.K0 ? 'k0' : i.k === '작업지시량' ? 'wo' : 'mt'; } catch (e) { return 'na'; } };
  function calc(wi) {
    const W = SJ && SJ.wk8 && SJ.wk8.weeks, w = W && W[Math.min(wi, W.length - 1)]; if (!w) return null;
    const PS = scopeNow(), L = {};
    const z = () => ({ p: 0, o: 0, cal: 0, k0: 0, mt: 0, wo: 0, na: 0, dln: 0 });
    const cell = (ln, pl, dep) => { const o = (L[ln] = L[ln] || { ln, pl, run: null, G: {} }); return (o.G[dep] = o.G[dep] || z()); };
    for (const g of w.g || []) { if (!PS.includes(g.pl)) continue; const dep = DEP[g.g] || g.g; for (const [ln, c] of Object.entries(g.byLn || {})) { const x = cell(ln, g.pl, dep); x.p += c.p || 0; x.o += c.o || 0; x.dln += c.dln || 0; } }
    const put = (ln, pl, it) => { const x = cell(ln, pl, DEP[it.grp] || '그룹 미상'); x.cal += it.t || 0; x[stg(pl === 'G' ? 'G' : 'C', it.con)] += it.t || 0; };
    if (PS.includes('G') && CG) for (const [ln, D] of Object.entries(CG.lines || {})) { let run = 0, any = 0; for (const x of D || []) { if (x.d < w.from || x.d > w.to) continue; any = 1; if ((x.cap || 0) >= 1) run++; const s = ((x.planGrp || {})['자가재']) || 0; if (s) cell(ln, 'G', '자가재').p += s; for (const it of x.items || []) put(ln, 'G', it); } if (any && L[ln]) L[ln].run = run; }
    if (PS.includes('C') && CC) for (const [ln, D] of Object.entries(CC.lines || {})) { let run = 0, any = 0; for (const x of D || []) { if (x.d < w.from || x.d > w.to) continue; any = 1; if (!x.stop) run++; for (const it of x.items || []) put(ln, 'C', it); } if (any && L[ln]) L[ln].run = run; }
    const R = Object.values(L).filter((o) => Object.values(o.G).some((x) => x.p + x.o + x.cal >= 0.5)).sort((a, b) => (/CGL/.test(b.ln) - /CGL/.test(a.ln)) || a.ln.localeCompare(b.ln));
    return { w, R };
  }
  const sum = (A) => A.reduce((a, x) => { for (const k of Object.keys(a)) a[k] += x[k] || 0; return a; }, { p: 0, o: 0, cal: 0, k0: 0, mt: 0, wo: 0, na: 0, dln: 0, gp: 0 });
  const v = (x, c) => (Math.abs(x) < 0.5 ? '<td class="n z">–</td>' : `<td class="n ${c || ''}">${n0(x)}</td>`);
  const sg = (x) => (Math.abs(x) < 0.5 ? '<td class="n z">–</td>' : `<td class="n ${x < 0 ? 'neg' : ''}">${x > 0 ? '+' : '−'}${n0(Math.abs(x))}</td>`);
  // 12/19 '전체를 수정해라': 진행 단계 비율 막대(편성 = 막대 끝: 빨강 소재 매치 전 · 파랑 매치 후 · 초록 작업지시)
  const stg3 = (x) => { const c = x.k0 + x.mt + x.wo; if (c < 0.5) return '<td class="pgb z">–</td>'; return `<td class="pgb" title="소재 매치 전 ${n0(x.k0)} · 매치 후 ${n0(x.mt)} · 작업지시 ${n0(x.wo)}톤"><span class="sb3">${[['k0', x.k0], ['mt', x.mt], ['wo', x.wo]].filter(([, t]) => t >= 0.5).map(([k, t]) => `<i class="${k}" style="width:${(t / c * 100).toFixed(1)}%"></i>`).join('')}</span></td>`; };
  const cells = (x, self) => {
    const gap = x.gp != null ? x.gp : Math.max(0, x.p - x.o), pc = x.p >= 0.5 ? Math.round(x.cal / x.p * 100) : null;
    return `${v(x.p)}${self ? '<td class="n z">–</td><td class="n z">–</td>' : `${v(x.o)}${v(gap, 'neg')}`}`
      + `<td class="n">${x.cal >= 0.5 ? `${n0(x.cal)}${pc != null ? `<small>${pc}%</small>` : ''}` : '<span class="z">–</span>'}</td>${sg(x.cal - x.p)}`
      + `${v(x.k0, 'neg')}${v(x.mt)}${v(x.wo)}${stg3(x)}${self ? '<td class="n z">–</td>' : v(x.dln, 'dl')}`;
  };
  function table(wi) {
    const X = calc(wi); if (!X) return '<p class="wkt-note">주간 자료를 받는 중</p>';
    if (!X.R.length) return '<p class="wkt-note">이 주 생산 계획 없음</p>';
    const hd = `<thead><tr><th rowspan="2" colspan="2">라인 · 부서</th><th rowspan="2">계획<small>톤</small></th><th colspan="2">주문<small>그 주 생산할 주문</small></th><th colspan="2">편성<small>달력에 깐 주문</small></th><th colspan="4">편성 주문 진행 단계<small>주문진도와 같은 단계</small></th><th rowspan="2">납기 지연<small>신규</small></th></tr>`
      + '<tr><th>주문</th><th>주문 부족</th><th>톤 · 계획 대비</th><th>차이</th><th>소재 매치 전</th><th>소재 매치 후</th><th>작업지시</th><th>비율</th></tr></thead>';
    let body = ''; const ALL = [];
    let prevG = null;
    for (const o of X.R) {
      const isG = /CGL/.test(o.ln), pcB = prevG === true && !isG; prevG = isG;
      const deps = ORDER.filter((d) => o.G[d] && (o.G[d].p + o.G[d].o + o.G[d].cal >= 0.5));
      deps.forEach((d) => { const x = o.G[d]; x.gp = d === '자가재' ? 0 : Math.max(0, x.p - x.o); });   /* 주문 부족 = 판매재 부서마다(계획 − 주문)의 합 — 자가재는 주문이 없어 뺌, 다른 부서 넘는 주문으로 메우지 않음 */
      const T = sum(deps.map((d) => o.G[d])); ALL.push(T);
      body += `<tr class="ls${pcB ? ' pc' : ''}"><th class="ln" rowspan="${deps.length + 1}">${esc(o.ln)}${o.run != null ? `<small>가동 ${o.run}일</small>` : ''}</th><th>계</th>${cells(T)}</tr>`
        + deps.map((d) => `<tr class="gp${d === '자가재' ? ' self' : ''}"><th>${esc(d)}</th>${cells(o.G[d], d === '자가재')}</tr>`).join('');
    }
    body += `<tr class="tt"><th colspan="2">합계</th>${cells(sum(ALL))}</tr>`;
    return `<div class="wkt-w"><table class="wkt">${hd}<tbody>${body}</tbody></table></div><p class="wkt-note">비율 막대 = 빨강 소재 매치 전 · 파랑 매치 후 · 초록 작업지시 · 계획 = 주간 관제 판매재 + 자가재(01 일별 가동계획) · 주문 부족 = 계획 − 주문 · 편성 = 그 주 달력(01 일별 가동계획)에 깐 주문 · 진행 단계 = 편성 주문의 주문진도 단계 · 납기 지연 = 계획대로 만들면 납기를 넘기는 주문</p>`;
  }
  /* 숫자 칸 4개 = 표 합계 그대로 */
  function kpi(wi) {
    const X = calc(wi); if (!X || !X.R.length) return '';
    const A = []; let sale = 0, self = 0, gp = 0;
    for (const o of X.R) for (const [d, x] of Object.entries(o.G)) { A.push(x); if (d === '자가재') self += x.p; else { sale += x.p; gp += Math.max(0, x.p - x.o); } }
    const T = sum(A), pc = (a, b) => (b >= 0.5 ? Math.round(a / b * 100) : null), oc = pc(sale - gp, sale), cc = pc(T.cal, T.p), k0 = pc(T.k0, T.cal);
    /* 12/19 가동 관제 양식('목표도 같이 — 마이너스만 적으면 목표가 얼마길래'): 숫자 옆 = 기준 대비 차이, 밑 = 기준, 막대(세로선 = 기준) */
    const mb = (f, tk, bad) => `<div class="kmb"><i style="width:${Math.max(0, Math.min(100, f)).toFixed(1)}%"${bad ? ' class="bd"' : ''}></i>${tk != null ? `<u style="left:${Math.min(100, tk).toFixed(1)}%"></u>` : ''}</div>`;
    const c = (l, v, u, d, s, cls, m) => `<div><div class="l">${l}</div><div class="v ${cls || ''}">${v}<small>${u}</small>${d ? `<b class="kd${cls === 'bad' ? ' bad' : ''}">${d}</b>` : ''}</div>${m || ''}<div class="s">${s}</div></div>`;
    const S2 = Math.max(T.p, T.cal) * 1.08 || 1;
    // 확인할 것(12/19 첫 화면 가동 관제와 같은 양식 — 규칙에 걸린 것만): 라인 판매재 주문 부족 · 편성이 계획보다 5% 넘게 적음 · 소재 매치 전이 편성의 20% 넘음 · 납기 지연
    const Ck = [];
    for (const o of X.R) { const G = Object.entries(o.G), sp = G.filter(([d]) => d !== '자가재'), lp = G.reduce((a, [, x]) => a + x.p, 0), lc = G.reduce((a, [, x]) => a + x.cal, 0), lk = G.reduce((a, [, x]) => a + x.k0, 0);
      const lg = sp.reduce((a, [, x]) => a + Math.max(0, x.p - x.o), 0), ls = sp.reduce((a, [, x]) => a + x.p, 0);
      if (lg >= 0.5) Ck.push([lg > ls * 0.3 ? 1 : 2, `${o.ln} 주문 부족`, `주문 ${n0(ls - lg)} / 판매재 계획 ${n0(ls)}톤`, `부족 ${n0(lg)}톤`]);
      if (lp >= 0.5 && lc < lp * 0.95) Ck.push([2, `${o.ln} 편성`, `${n0(lc)} / 계획 ${n0(lp)}톤`, `−${n0(lp - lc)}톤`]);
      if (lc >= 0.5 && lk > lc * 0.2) Ck.push([2, `${o.ln} 소재 매치 전`, `${n0(lk)} / 편성 ${n0(lc)}톤 · 기준 20%`, `${Math.round(lk / lc * 100)}%`]); }
    if (T.dln >= 0.5) Ck.push([1, '납기 지연 · 신규', `계획대로 만들면 납기 넘김`, `${n0(T.dln)}톤`]);
    Ck.sort((a, b) => a[0] - b[0]);
    const chk = Ck.length ? `<div class="wkc-chk"><b class="wh">확인할 것 ${Ck.length}</b><div class="wcs">${Ck.map(([lv, t, d1, d2]) => `<a class="wc l${lv}" href="javascript:void 0" data-wgo="1"><span class="t">${esc(t)}</span><span class="d1">${d1}</span><span class="rw"><b>${d2}</b><span class="go">라인별 표 →</span></span></a>`).join('')}</div></div>` : '';
    return chk + c('계획', n0(T.p), '톤', '', `판매재 ${n0(sale)} + 자가재 ${n0(self)}`, '', mb(sale / T.p * 100, null))
      + c('주문 확보율', oc ?? '–', '%', gp >= 0.5 ? `부족 ${n0(gp)}톤` : '', `판매재 계획 ${n0(sale)}톤 · 기준 90%`, oc != null && oc < 90 ? 'bad' : '', mb(oc || 0, 90, oc != null && oc < 90))
      + c('편성', cc ?? '–', '%', `${T.cal - T.p >= 0 ? '+' : '−'}${n0(Math.abs(T.cal - T.p))}톤`, `계획 ${n0(T.p)}톤 · 편성 ${n0(T.cal)}톤`, cc != null && cc < 95 ? 'bad' : '', mb(T.cal / S2 * 100, T.p / S2 * 100, cc != null && cc < 95))
      + c('소재 매치 전', k0 ?? '–', '%', `${n0(T.k0)}톤`, `편성 ${n0(T.cal)}톤 중 · 기준 20% · 작업지시 ${n0(T.wo)}톤`, k0 != null && k0 > 20 ? 'bad' : '', mb(k0 || 0, 20, k0 != null && k0 > 20));
  }
  /* 12/19 사용자 '아예 새로 만들어봐라': 주간 관제 새 틀 — ① 라인 × 8주 판(칸 = 판매재 주문 확보율, 누르면 그 주) ② 고른 주 라인별 준비 흐름(계획 → 주문 → 편성 → 소재 매치 → 작업지시, 걸린 단계만 빨강) */
  const lnSum = (o) => { let P = 0, sale = 0, gp = 0; const A = []; for (const [d, x] of Object.entries(o.G)) { A.push(x); P += x.p; if (d !== '자가재') { sale += x.p; gp += Math.max(0, x.p - x.o); } } const T = sum(A); return { ...T, P, sale, gp, own: sale - gp }; };
  /* 12/20 사용자 '주간 관제는 라인 - 그룹별로 하라고': 8주 판 · 준비 흐름 모두 라인 계 줄 → 그 라인에서 만드는 그룹 줄(도금수출 · 도금국내 · 자동차 · 자가재 · 컬러수출 · 컬러건재 · 수요개발 순) */
  let ALLG = false;   /* 12/20 'ㄱㄱ': 기준에 다 맞는 그룹 줄은 접음(예외 먼저) — 단추로 펼침 */
  const gSum = (d, x) => { const sale = d === '자가재' ? 0 : x.p, gp = d === '자가재' ? 0 : Math.max(0, x.p - x.o); return { ...x, P: x.p, sale, gp, own: sale - gp }; };
  function board(wi) {
    const W = SJ && SJ.wk8 && SJ.wk8.weeks; if (!W) return '';
    const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}`, pc = (a, b) => (b >= 0.5 ? Math.round(a / b * 100) : null);
    const C = W.map((w, i) => calc(i)), LN = [...new Set(C.flatMap((x) => (x ? x.R.map((o) => o.ln) : [])))].sort((a, b) => (/CGL/.test(b) - /CGL/.test(a)) || a.localeCompare(b));
    const has = (x) => x && x.p + x.o + x.cal >= 0.5;
    const DG = Object.fromEntries(LN.map((ln) => [ln, ORDER.filter((d) => C.some((X) => { const o = X && X.R.find((y) => y.ln === ln); return o && has(o.G[d]); }))]));
    const hc = (r) => (r == null ? 'na' : r >= 90 ? 'ok' : r >= 70 ? 'y' : 'r');
    const nb = (ln) => ln === LN.find((l) => !/CGL/.test(l));
    const get = (X, ln, d) => { if (!X) return null; if (ln === '계') return X.R.length ? X.R.map(lnSum).reduce((a, x) => { for (const k of ['sale', 'own', 'P']) a[k] += x[k]; return a; }, { sale: 0, own: 0, P: 0 }) : null; const o = X.R.find((y) => y.ln === ln); if (!o) return null; return d ? (has(o.G[d]) ? gSum(d, o.G[d]) : null) : lnSum(o); };
    const hcell = (X, i, ln, d, cls) => { const s = get(X, ln, d), c2 = `${i === wi ? ' on' : ''}${cls}`;
      if (!s || s.sale < 0.5) return `<button type="button" class="hc na${c2}" data-wbi="${i}">${!d && s && s.P >= 0.5 ? `<span>자가재만</span>` : '–'}</button>`;
      const r = pc(s.own, s.sale); return `<button type="button" class="hc ${hc(r)}${c2}" data-wbi="${i}" title="${esc(ln)}${d ? ' ' + esc(d) : ''} ${md(W[i].from)}주 판매재 계획 ${n0(s.sale)}톤 · 주문 ${n0(s.own)}톤"><b>${r}%</b><span>${cls.includes('gp') ? '' : '계획 '}${n0(s.sale)}</span></button>`; };
    let hm = `<div class="wkh" style="grid-template-columns:62px 80px repeat(${W.length},minmax(0,1fr))"><span class="hh l">라인</span><span class="hh l">그룹</span>${W.map((w, i) => `<button type="button" class="hh${i === wi ? ' on' : ''}" data-wbi="${i}">${md(w.from)}~${w.from.slice(5, 7) === w.to.slice(5, 7) ? +w.to.slice(8) : md(w.to)}<small>${i === 0 ? '이번 주' : i === 1 ? '다음 주' : `${i}주 뒤`}</small></button>`).join('')}`;
    const okG = (ln, d) => C.every((X) => { const v = get(X, ln, d); return !v || v.sale < 0.5 || v.own / v.sale >= 0.895; });
    let nH = 0;
    for (const ln of LN) { const g0 = DG[ln].filter((d) => d !== '자가재'), gs = ALLG ? g0 : g0.filter((d) => !okG(ln, d)), pcx = nb(ln) ? ' pc' : ''; nH += g0.length - gs.length;
      hm += `<span class="hl ls${pcx}" style="grid-row:span ${gs.length + 1}">${esc(ln)}</span><span class="hg ls${pcx}">계</span>${C.map((X, i) => hcell(X, i, ln, null, ' ls' + pcx)).join('')}`
        + gs.map((d) => `<span class="hg">${esc(d)}</span>${C.map((X, i) => hcell(X, i, ln, d, ' gp')).join('')}`).join(''); }
    hm += `<span class="hl tt" style="grid-column:span 2">합계</span>${C.map((X, i) => hcell(X, i, '계', null, ' tt')).join('')}</div>`;
    const X = C[wi], w = W[wi];
    let lanes = '<p class="wkt-note">이 주 생산 계획 없음</p>', nF = 0;
    const isBad = (s) => { const q = (a, b) => (b >= 0.5 ? a / b * 100 : null), r1 = q(s.own, s.sale), r2 = q(s.cal, s.P), r3 = q(s.mt + s.wo, s.cal); return (r1 != null && r1 < 89.5) || (r2 != null && r2 < 94.5) || (r3 != null && r3 < 79.5) || s.dln >= 0.5; };
    if (X && X.R.length) {
      const st = (r, th, main, sub, bad, na) => (na ? '<div class="stg na">–</div>' : `<div class="stg${bad ? ' bad' : ''}"><div class="sv"><b>${r == null ? '–' : r + '%'}</b><span class="sb"><i style="width:${Math.min(100, r || 0)}%"></i>${th != null ? `<u style="left:${th}%"></u>` : ''}</span></div><span class="ss">${main}${main && sub ? ' · ' : ''}${sub ? `<em>${sub}</em>` : ''}</span></div>`);
      const row = (nm, s, cls) => {
        const r1 = pc(s.own, s.sale), r2 = pc(s.cal, s.P), r3 = pc(s.mt + s.wo, s.cal), r4 = pc(s.wo, s.cal);
        return `<div class="lr ${cls}"><div class="lg">${nm}</div><div class="lp"><b>${n0(s.P)}</b></div>`
          + st(r1, 90, `주문 ${n0(s.own)}`, s.gp >= 0.5 ? `부족 ${n0(s.gp)}` : '', r1 != null && r1 < 90, s.sale < 0.5)
          + st(r2, 95, `편성 ${n0(s.cal)}`, s.cal < s.P - 0.5 ? `−${n0(s.P - s.cal)}` : '', r2 != null && r2 < 95, s.P < 0.5 && s.cal < 0.5)
          + st(r3, 80, s.k0 >= 0.5 ? '' : `매치 후 ${n0(s.mt + s.wo)}`, s.k0 >= 0.5 ? `매치 전 ${n0(s.k0)}` : '', r3 != null && r3 < 80, s.cal < 0.5)
          + st(r4, null, `${n0(s.wo)}`, '', false, s.cal < 0.5)
          + `<div class="ldl${s.dln >= 0.5 ? ' on' : ''}"><b>${s.dln >= 0.5 ? n0(s.dln) : '–'}</b></div></div>`;
      };
      const hd = '<div class="lr lhd"><div class="lg">그룹</div><div class="lp">계획</div><div>주문 확보<small>기준 90%</small></div><div>편성<small>기준 95%</small></div><div>소재 매치<small>기준 80%</small></div><div>작업지시</div><div>납기 지연</div></div>';
      const S = X.R.map((o) => [o, lnSum(o)]), TT = S.reduce((a, [, x]) => { for (const k of Object.keys(a)) a[k] += x[k] || 0; return a; }, { P: 0, sale: 0, gp: 0, own: 0, cal: 0, k0: 0, mt: 0, wo: 0, dln: 0 });
      lanes = `<div class="lb lbh"><div class="lbn">라인</div><div class="lbr">${hd}</div></div>` + S.map(([o, s], k) => { const pcx = k && /CGL/.test(S[k - 1][0].ln) && !/CGL/.test(o.ln) ? ' pc' : '';
        const g0 = ORDER.filter((d) => has(o.G[d])), gs = ALLG ? g0 : g0.filter((d) => isBad(gSum(d, o.G[d]))); nF += g0.length - gs.length; const one = g0.length === 1 ? g0[0] : null; if (one) { nF -= g0.length - gs.length; gs.length = 0; }   /* 그룹이 하나뿐인 라인은 계 줄 = 그 그룹 줄 → 한 줄로(중복 없이) */
        return `<div class="lb${pcx}"><div class="lbn"><b>${esc(o.ln)}</b>${o.run != null ? `<span>가동 ${o.run}일</span>` : ''}</div><div class="lbr">${row(one ? `계 · ${esc(one)}` : '계', s, 'ls')}${gs.map((d) => row(esc(d), gSum(d, o.G[d]), d === '자가재' ? 'gp self' : 'gp')).join('')}</div></div>`; }).join('')
        + `<div class="lb tt"><div class="lbn"><b>합계</b></div><div class="lbr">${row('', TT, 'ls')}</div></div>`;
    }
    return `<section class="card wkb-h"><h2>8주 판매재 주문 확보율 <small>라인 → 그룹 · 주문 ÷ 판매재 계획(톤) · 칸을 누르면 그 주 준비 흐름</small>${nH || ALLG ? `<button type="button" class="wfold" data-wfold="1">${ALLG ? '기준 맞는 그룹 접기' : `8주 내내 90% 이상인 그룹 ${nH}줄 펼치기`}</button>` : ''}</h2>${hm}<div class="hlg2"><span><i class="ok"></i>90% 이상</span><span><i class="y"></i>70~90%</span><span><i class="r"></i>70% 미만</span><span>굵은 테두리 = 고른 주 · 자가재는 주문이 없어 뺌</span></div></section>`
      + `<section class="card wkb-l"><h2>${md(w.from)}~${md(w.to)} 라인 · 그룹별 준비 흐름 <small>톤 · 계획 → 주문 → 편성 → 소재 매치 → 작업지시 · 기준 밑 칸만 빨강</small>${nF || ALLG ? `<button type="button" class="wfold" data-wfold="1">${ALLG ? '기준 맞는 그룹 접기' : `기준에 다 맞는 그룹 ${nF}줄 펼치기`}</button>` : ''}</h2><div class="lanes">${lanes}</div></section>`;
  }
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-wfold]'); if (!a) return; ALLG = !ALLG; const y = scrollY; WKC.redraw(); scrollTo(0, y); });
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-wbi]'); if (!a || !WKC.onPick) return; WKC.onPick(+a.dataset.wbi); });
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-wgo]'); if (!a) return; e.preventDefault(); const t = document.querySelector('.wkt-w'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  async function mount(cur, wiFn, onReady) {
    if (!document.getElementById('wkt-css')) { const st = document.createElement('style'); st.id = 'wkt-css'; st.textContent = CSS; document.head.appendChild(st); }
    if (!(await load())) return;
    const put = () => { document.querySelectorAll('.wkt-host').forEach((h) => { h.innerHTML = table(wiFn ? wiFn() : 1); }); document.querySelectorAll('.wkt-kpi').forEach((h) => { h.innerHTML = kpi(wiFn ? wiFn() : 1); }); document.querySelectorAll('.wkb-host').forEach((h) => { h.innerHTML = board(wiFn ? wiFn() : 1); }); };
    put(); WKC.redraw = put; if (window.UI && UI.onScope) UI.onScope(put); if (onReady) onReady();
  }
  window.WKC = { load, calc, table, kpi, board, mount, redraw: () => {}, onPick: null };
})();
