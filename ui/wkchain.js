/* 생산 편성 흐름 띠(12/6 사용자 '주간 관제 라인별 생산계획으로 주간 편성이랑 생산 대상재 편성하는 거 아니냐 — 왜 이어지는 게 하나도 없냐'):
   주간 관제 · 주간 편성 · 생산 대상재 편성 세 탭 맨 위에 같은 한 줄 — 같은 주 · 같은 계획 숫자로
   계획(판매재 = 주간 관제 라인별 생산 계획 + 자가재 = 01 일별 가동계획) → 주문 확보(판매재) → 편성(달력에 깐 주문) → 작업지시 나감 → 작업 순서.
   자료 = suju.enc.json(wk8) · cg_calendar.enc.json · cc_calendar.enc.json(세 탭이 이미 읽는 자료와 같음). 라인별 값은 WKC.lines(wi) 로 각 탭 표가 같이 씀 */
(() => {
  const PW_KEY = 'cgl-analysis-pw';
  const CSS = `.wkc{display:flex;align-items:stretch;gap:6px;flex-wrap:wrap;margin:0 0 14px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
.wkc-w{display:flex;flex-direction:column;justify-content:center;padding:0 10px 0 2px;font-size:14px;color:var(--ink-2);white-space:nowrap}.wkc-w b{font-size:16px;color:var(--ink)}
.wkc-ar{align-self:center;color:var(--ink-3);font-size:18px}
.wkc-s{flex:1 1 200px;display:flex;flex-direction:column;gap:3px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;text-decoration:none!important;color:var(--ink)!important;background:var(--surface-2)}
.wkc-s:hover{border-color:var(--brand-2)}.wkc-s.on{background:var(--brand);border-color:var(--brand);color:#fff!important}
.wkc-n{font-size:14.5px;font-weight:800}.wkc-n small{font-weight:500;font-size:13.5px;opacity:.75;margin-left:4px}
.wkc-v{font-size:14.5px;font-variant-numeric:tabular-nums}.wkc-v b{font-size:17px}.wkc-v small{font-size:13px;opacity:.75}.wkc-v b.neg{color:var(--bad)}.wkc-s.on .wkc-v b.neg{color:#ffd0c8}
@media (max-width:1100px){.wkc-ar{display:none}}`;
  const n0 = (v) => Math.round(v || 0).toLocaleString('ko-KR');
  const md = (s) => `${+String(s).slice(5, 7)}/${+String(s).slice(8, 10)}`;
  const pc = (a, b) => (b >= 0.5 ? Math.round(a / b * 100) : null);
  let SJ = null, CG = null, CC = null, ready = null;
  const scopeNow = () => { const sc = (window.UI && UI.scope && UI.scope()) || 'all'; return sc === 'G' ? ['G'] : sc === 'C' ? ['C'] : ['G', 'C']; };
  async function load() {
    if (ready) return ready;
    ready = (async () => {
      let pw = ''; try { pw = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
      if (!pw || !window.GP) return false;
      const g = async (n) => { try { const e = await GP.latest(n); return e ? await GP.decryptJSON(e, pw) : null; } catch (e) { return null; } };
      [SJ, CG, CC] = await Promise.all([g('suju.enc.json'), g('cg_calendar.enc.json'), g('cc_calendar.enc.json')]);
      return !!(SJ && SJ.wk8);
    })();
    return ready;
  }
  /* 주 wi(0 = 이번 주, 1 = 다음 주)의 라인별 값: sale 판매재 계획 · ord 판매재 주문 · self 자가재 계획 · cal 달력에 깐 주문 · wo 작업지시 나감 */
  function lines(wi) {
    const W = SJ && SJ.wk8 && SJ.wk8.weeks, w = W && W[Math.min(wi, W.length - 1)]; if (!w) return null;
    const PS = scopeNow(), L = {}, ln = (l, pl) => (L[l] = L[l] || { ln: l, pl, sale: 0, ord: 0, self: 0, cal: 0, wo: 0 });
    for (const g of w.g || []) { if (!PS.includes(g.pl)) continue; for (const [l, c] of Object.entries(g.byLn || {})) { const o = ln(l, g.pl); o.sale += c.p || 0; o.ord += c.o || 0; } }
    if (PS.includes('G') && CG) for (const [l, D] of Object.entries(CG.lines || {})) for (const x of D || []) { if (x.d < w.from || x.d > w.to) continue; const o = ln(l, 'G'); o.self += ((x.planGrp || {})['자가재']) || 0; for (const it of x.items || []) { o.cal += it.t || 0; if (it.kind === '확정') o.wo += it.t || 0; } }
    if (PS.includes('C') && CC) for (const [l, D] of Object.entries(CC.lines || {})) for (const x of D || []) { if (x.d < w.from || x.d > w.to) continue; const o = ln(l, 'C'); for (const it of x.items || []) { o.cal += it.t || 0; if (it.kind === '작업대기') o.wo += it.t || 0; } }
    const R = Object.values(L).filter((o) => o.sale + o.self + o.cal >= 0.5).sort((a, b) => (/CGL/.test(b.ln) - /CGL/.test(a.ln)) || a.ln.localeCompare(b.ln));
    R.forEach((o) => { o.plan = o.sale + o.self; });
    const G9 = (w.g || []).filter((g) => PS.includes(g.pl)), cons = new Set();   /* 판매재 계획 · 주문 확보 합은 주간 관제 숫자 칸과 같은 식(그룹 합: 주문이 계획보다 많은 그룹의 넘는 주문은 다른 그룹을 못 메움) */
    if (PS.includes('G') && CG) for (const D of Object.values(CG.lines || {})) for (const x of D || []) if (x.d >= w.from && x.d <= w.to) for (const it of x.items || []) cons.add(it.con);
    if (PS.includes('C') && CC) for (const D of Object.values(CC.lines || {})) for (const x of D || []) if (x.d >= w.from && x.d <= w.to) for (const it of x.items || []) cons.add(it.con);
    const T = R.reduce((a, o) => { for (const k of ['sale', 'ord', 'self', 'cal', 'wo', 'plan']) a[k] += o[k]; return a; }, { sale: 0, ord: 0, self: 0, cal: 0, wo: 0, plan: 0 });
    T.sale = G9.reduce((a, g) => a + (g.p || 0), 0); T.ord = G9.reduce((a, g) => a + (g.o || 0), 0); T.plan = T.sale + T.self; T.nCon = cons.size;
    return { from: w.from, to: w.to, R, T, by: Object.fromEntries(R.map((o) => [o.ln, o])) };
  }
  const STEP = [['wk', 'wk.html', '1 주간 관제', '주문 · 소재 준비'], ['ps', 'pyeonseong.html', '2 주간 편성', '날짜에 깔기'], ['sc', 'seq_chg.html', '3 생산 대상재 편성', '주문 확정'], ['ws', 'week_seq.html', '4 작업 순서', '순서 · 작업지시']];
  function band(cur, wi) {
    const X = lines(wi); if (!X) return '';
    const T = X.T, o = pc(T.ord, T.sale), c = pc(T.cal, T.plan), wo = pc(T.wo, T.plan);
    const val = {
      wk: `계획 <b>${n0(T.plan)}</b>t <small>판매재 ${n0(T.sale)} + 자가재 ${n0(T.self)}</small> · 주문 확보 <b class="${o != null && o < 90 ? 'neg' : ''}">${n0(T.ord)}</b>t <small>판매재의 ${o ?? '–'}%</small>`,
      ps: `편성 <b class="${c != null && c < 95 ? 'neg' : ''}">${n0(T.cal)}</b>t <small>달력에 깐 주문 · 계획의 ${c ?? '–'}%</small>`,
      sc: `확정할 대상재 <b>${n0(T.nCon)}</b>건 · ${n0(T.cal)}t <small>달력에 깐 주문</small>`,
      ws: `작업지시 나감 <b>${n0(T.wo)}</b>t <small>계획의 ${wo ?? '–'}%</small>`,
    };
    return `<nav class="wkc" aria-label="생산 편성 흐름"><div class="wkc-w">${wi ? '다음 주' : '이번 주'} <b>${md(X.from)}~${md(X.to)}</b></div>${STEP.map(([k, href, nm, what], i) => `${i ? '<span class="wkc-ar" aria-hidden="true">→</span>' : ''}<a class="wkc-s${k === cur ? ' on' : ''}" href="${href}"${k === cur ? ' aria-current="step"' : ''}><span class="wkc-n">${nm} <small>${what}</small></span><span class="wkc-v">${val[k]}</span></a>`).join('')}</nav>`;
  }
  /* 그 탭 맨 위(main 첫 자리)에 띠를 넣고, 주가 바뀌면 다시 그림 */
  async function mount(cur, wiFn, onReady) {
    if (!document.getElementById('wkc-css')) { const st = document.createElement('style'); st.id = 'wkc-css'; st.textContent = CSS; document.head.appendChild(st); }
    if (!(await load())) return;
    const put = () => { const m = document.querySelector('main'); if (!m) return; let el = document.getElementById('wkc-band'); if (!el) { el = document.createElement('div'); el.id = 'wkc-band'; m.prepend(el); } el.innerHTML = band(cur, wiFn ? wiFn() : 1); };
    put(); WKC.redraw = put; if (window.UI && UI.onScope) UI.onScope(put); if (onReady) onReady();
  }
  window.WKC = { load, lines, band, mount, redraw: () => {} };
})();
