/* 12/8 사용자 'T/Hr 를 그룹 · 목적지 · 포트 · 두께(극박 · 중박 · 후물)별 26년 월별로 깔고, 맨 끝 열 = 이번 달 적용 T/Hr(평균값), 기존 T/Hr 삭제'
   자료 published/pan_tph.enc.json(tools/pan_tph.py — MES 코일 실적 톤 ÷ 가동시간). 적용 = 26년 톤 가중 평균.
   엔진: PS.tphIt(라인, 일감) → 그룹 · 포트(수출) 또는 용도(국내) · 두께 칸 적용값 × 라인 가동률. 코일 5개 미만이면 한 단계 넓은 묶음(목적지 → 그룹 · 두께), 없으면 기존 사양 톤파워
   window.PANTPH = { set, html, has } */
(function () {
  let D = null, IX = null; const ST = { g: '도금수출', open: {} };
  const BN = ['극박', '중박', '후물'], GN = ['도금수출', '도금판매', '자동차강판', '자가재', '수요개발', '기타'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = (v) => (v == null ? '' : (Math.round(v * 10) / 10).toFixed(1)), f0 = (v) => Math.round(v || 0).toLocaleString('ko-KR');
  const band = (t) => (t < 0.4 ? '극박' : t < 0.6 ? '중박' : '후물');
  const usg = (u) => { u = u || ''; return u.startsWith('GE') ? '가전' : u.startsWith('GC') ? '건재' : u.startsWith('GZ') ? '컬러소재' : u === 'GM2' ? '페일캔' : u.startsWith('GA') ? '자동차' : '기타 용도'; };
  const add = (a, b) => { for (const m in b.m) { const x = a.m[m] = a.m[m] || [0, 0, 0]; x[0] += b.m[m][0]; x[1] += b.m[m][1]; x[2] += b.m[m][2]; } a.t += b.t; a.h += b.h; a.n += Object.values(b.m).reduce((q, x) => q + x[2], 0); return a; };
  const agg = (rows) => rows.reduce((a, r) => add(a, r), { m: {}, t: 0, h: 0, n: 0 });
  const LNS = ['1CGL', '2CGL'];
  function index() {   /* 찾기표: (g|P|포트|두께 · g|D|목적지|두께 · g|두께) × (라인 또는 전체) */
    IX = {}; const put = (k, t, h, n) => { const x = IX[k] = IX[k] || { t: 0, h: 0, n: 0 }; x.t += t; x.h += h; x.n += n; };
    for (const r of D.rows) for (const base of [`${r.g}|P|${r.p}|${r.b}`, `${r.g}|D|${r.d}|${r.b}`, `${r.g}|${r.b}`]) { put(base, r.t, r.h, Object.values(r.m).reduce((q, x) => q + x[2], 0)); for (const l of LNS) { const v = (r.L || {})[l]; if (v) put(`${base}|${l}`, v[0], v[1], v[2]); } }
  }
  /* 엔진: 일감 하나의 시간당 톤 — 그 라인 실적 먼저, 없으면 두 라인 합 */
  function tphIt(l, it) {
    if (!D || !it || !it.thk) return null; if (!IX) index();
    const g = { 도금수출: '도금수출', 도금국내: '도금판매', 자동차: '자동차강판', 자가재: '자가재' }[it.grp]; if (!g) return null;
    const cp = window.__COP && it.con ? window.__COP[it.con] : null, b = band(+it.thk), port = String((cp && cp.exp && cp.dst) || it.dst || '').toUpperCase().trim(), u = window.__USG && it.con ? usg(window.__USG[String(it.con).split('-')[0]] || window.__USG[it.con]) : null;
    const ks = [`${g}|P|${port}|${b}`, u && g !== '도금수출' ? `${g}|D|${u}|${b}` : null, `${g}|${b}`].filter(Boolean);
    for (const k of ks) for (const kk of [`${k}|${l}`, k]) { const x = IX[kk]; if (x && x.n >= 5 && x.h > 0) return (x.t / x.h) * PS.kv(`rule|opf|${l}`, 0.95); }
    return null;
  }
  const tv = (t, h, n) => (h ? `<td class="${n < 3 ? 'tl' : ''}" title="${f0(t)}t · ${f1(h)}시간 · ${n}코일">${f1(t / h)}</td>` : '<td class="tz"></td>');
  /* 한 줄 = 그룹 · 목적지 · 포트 · 두께 · 라인(엑셀처럼 칸 묶음), 달은 가로, 맨 끝 = 이번 달 적용(26년 평균) */
  function html() {
    if (!D) return '<p class="sub">T/Hr 자료를 받는 중</p>';
    const MO = D.months.map((m) => `${+m.slice(5)}월`), cml = `${new Date().getMonth() + 1}월 적용`, NC = 5 + D.months.length + 2;
    const lineRows = (r) => LNS.map((l) => [l, (r.L || {})[l]]).filter(([, v]) => v && v[1] > 0);
    let body = '', nRow = 0;
    for (const g of GN) { const R = D.rows.filter((r) => r.g === g); if (!R.length) continue;
      const G = agg(R), GL = LNS.map((l) => { let t = 0, h = 0; for (const r of R) { const v = (r.L || {})[l]; if (v) { t += v[0]; h += v[1]; } } return [l, t, h]; });
      body += `<tbody class="tg"><tr class="tgh" data-g="${g}"><td colspan="4" class="tgn">${g}<small>${f0(G.t)}t</small></td>${D.months.map((m) => tv(...(G.m[m] || [0, 0, 0]))).join('')}<td class="ta">${f1(G.t / G.h)}</td><td class="tt">${GL.map(([l, t, h]) => (h ? `${l} ${f1(t / h)}` : '')).filter(Boolean).join(' · ')}</td></tr>`;
      const DS = [...new Set(R.map((r) => r.d))];
      for (const d of DS) { const Rd = R.filter((r) => r.d === d), nD = Rd.reduce((q, r) => q + lineRows(r).length, 0); let firstD = true;
        for (const p of [...new Set(Rd.map((r) => r.p))]) { const Rp = Rd.filter((r) => r.p === p), nP = Rp.reduce((q, r) => q + lineRows(r).length, 0); let firstP = true;
          for (const b of BN) { const r = Rp.find((x) => x.b === b); if (!r) continue; const LR = lineRows(r); let firstB = true;
            for (const [l, v] of LR) { nRow++;
              body += `<tr class="${firstD ? 'td1' : firstP ? 'tp1' : firstB ? 'tb1' : ''}" data-k="${esc(`${g}|${d}|${p}|${b}|${l}`)}">${firstD ? `<td rowspan="${nD}" class="tc tdn">${esc(d)}</td>` : ''}${firstP ? `<td rowspan="${nP}" class="tc tpn">${p === '-' ? '' : esc(p)}</td>` : ''}${firstB ? `<td rowspan="${LR.length}" class="tc tbn">${b}</td>` : ''}<td class="tc tln">${l}</td>${D.months.map((m) => tv(...(r.L[`${l}|${m}`] || [0, 0, 0]))).join('')}<td class="ta" title="${f0(v[0])}t ÷ ${f1(v[1])}시간 · ${v[2]}코일">${f1(v[0] / v[1])}</td><td class="tt">${f0(v[0])}</td></tr>`;
              firstD = firstP = firstB = false; } } } } body += '</tbody>'; }
    window.__tph = { rows: nRow, months: D.months };
    const jump = GN.map((g) => `<a href="pan/base.html#tg-${g}" data-tgj="${g}">${g}</a>`).join('');
    return `<p class="sub">MES 코일 실적 ${MO[0]}~${MO[MO.length - 1]} ${f0(D.tot)}t, T/Hr = 톤 ÷ 가동시간. 두께 극박 0.4 미만 · 중박 0.4~0.6 · 후물 0.6 이상(현장 규칙). ${cml} = 26년 평균(톤 가중) — 판생 계산이 그 라인 값 × 라인 가동률을 씀(코일 5개 미만이면 넓은 묶음). 옅은 숫자 = 그 달 코일 3개 미만</p>
      <nav class="tjump">그룹으로 가기 ${jump}</nav><div class="xw tphw"><table class="x tph"><thead><tr><th>목적지</th><th>포트</th><th>두께</th><th>라인</th>${MO.map((m) => `<th>${m}</th>`).join('')}<th class="ta">${cml}<small>26년 평균</small></th><th>26년 톤</th></tr></thead>${body.replace(/<tbody class="tg"><tr class="tgh"><td colspan="4" class="tgn">([^<]+)/g, (a0, g) => a0.replace('<tr class="tgh">', `<tr class="tgh" id="tg-${g}">`))}</table></div>`;
  }
  let redraw = null;
  async function load() { try { const pw = localStorage.getItem('cgl-analysis-pw'); const e = await GP.latest('pan_tph.enc.json'); if (e) { D = await GP.decryptJSON(e, pw); IX = null; if (redraw) redraw(); } } catch (x) { /* 자료 없음 */ } }
  if (window.PS && new URLSearchParams(location.search).get('tph') !== '0') PS.tphIt = tphIt;   /* ?tph=0 = 옛 사양 톤파워로 비교 */
  window.PANTPH = { set(d) { D = d; IX = null; }, html, has: () => !!D, n: () => (D ? D.rows.length : 0), tphIt, load, set redraw(f) { redraw = f; } };
  load();
})();
