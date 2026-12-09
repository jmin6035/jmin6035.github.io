/* 12/10 사용자: 소재(AZ · MAC · AL) 묶음 · 달마다 생산 톤 추가. 12/8 사용자 'T/Hr 를 그룹 · 목적지 · 포트 · 두께(극박 · 중박 · 후물)별 26년 월별로 깔고, 맨 끝 열 = 이번 달 적용 T/Hr(평균값), 기존 T/Hr 삭제'
   자료 published/pan_tph.enc.json(tools/pan_tph.py — MES 코일 실적 톤 ÷ 가동시간). 적용 = 26년 톤 가중 평균.
   엔진: PS.tphIt(라인, 일감) → 그룹 · 포트(수출) 또는 용도(국내) · 두께 칸 적용값 × 라인 가동률. 코일 5개 미만이면 한 단계 넓은 묶음(목적지 → 그룹 · 두께), 없으면 기존 사양 톤파워
   window.PANTPH = { set, html, has } */
(function () {
  let D = null, IX = null; const ST = { g: '도금수출', l: '1CGL', f: '', open: {} };   /* 12/8 검수 2010 길이: 처음엔 한 그룹(전체는 단추로) */
  const BN = ['극박', '중박', '후물'], GN = ['도금수출', '도금판매', '자동차강판', '자가재', '수요개발', '기타'], FN = ['AZ', 'MAC', 'AL'];   /* 12/10 사용자 '소재별로도 나눠 — az, mac, al' */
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
    if (!D || !it || !it.thk) return null; if (it.k === 'o' && it.wdt) return null;   /* 12/8 사용자: 사양(두께 · 폭)이 나온 주문은 사양 톤파워가 더 정확 → 옛 사양표, 사양 모르는 계획분만 이 표 */
    if (!IX) index();
    const g = { 도금수출: '도금수출', 도금국내: '도금판매', 자동차: '자동차강판', 자가재: '자가재' }[it.grp]; if (!g) return null;
    const cp = window.__COP && it.con ? window.__COP[it.con] : null, b = band(+it.thk), port = String((cp && cp.exp && cp.dst) || it.dst || '').toUpperCase().trim(), u = window.__USG && it.con ? usg(window.__USG[String(it.con).split('-')[0]] || window.__USG[it.con]) : null;
    const ks = [`${g}|P|${port}|${b}`, u && g !== '도금수출' ? `${g}|D|${u}|${b}` : null, `${g}|${b}`].filter(Boolean);
    for (const k of ks) for (const kk of [`${k}|${l}`, k]) { const x = IX[kk]; if (x && x.n >= 5 && x.h > 0) return (x.t / x.h) * PS.kv(`rule|opf|${l}`, 0.95); }
    return null;
  }
  /* 12/10 사용자 '월별 생산량도 추가': 달 칸 = 위 T/Hr · 아래 생산 톤 */
  const tv = (t, h, n) => (h ? `<td class="${n < 3 ? 'tl' : ''}" title="${f0(t)}t · ${f1(h)}시간 · ${n}코일"><b>${f1(t / h)}</b><small>${f0(t)}</small></td>` : '<td class="tz"></td>');
  /* 12/8 사용자 '라인으로 구분 — 1라인 · 2라인별로 그룹을 나누고, 그룹도 위에서 고르게': 위 = 라인 탭 · 그룹 단추, 아래 = 그 라인의 그룹별 표(목적지 · 포트 · 두께 × 달) */
  function html() {
    if (!D) return '<p class="sub">T/Hr 자료를 받는 중</p>';
    const L = ST.l || '1CGL', MO = D.months.map((m) => `${+m.slice(5)}월`), cml = `${new Date().getMonth() + 1}월 적용`;
    const lv = (r, k) => (r.L || {})[k] || null, onL = (r) => { const v = lv(r, L); return v && v[1] > 0; };
    const FS = FN.filter((f) => D.rows.some((r) => r.f === f && onL(r))), fOk = (r) => !ST.f || r.f === ST.f;
    const GS = GN.filter((g) => D.rows.some((r) => r.g === g && onL(r) && fOk(r))), sel = ST.g && GS.includes(ST.g) ? [ST.g] : GS;
    const sumL = (R, k) => R.reduce((a, r) => { const v = lv(r, k); if (v) { a[0] += v[0]; a[1] += v[1]; a[2] += v[2]; } return a; }, [0, 0, 0]);
    let body = '', nRow = 0;
    for (const g of sel) { const R = D.rows.filter((r) => r.g === g && onL(r) && fOk(r)), Gt = sumL(R, L);
      body += `<tbody class="tg"><tr class="tgh" data-g="${g}"><td colspan="3" class="tgn">${g}<small>${f0(Gt[0])}t</small></td>${D.months.map((m) => tv(...sumL(R, `${L}|${m}`))).join('')}<td class="ta">${f1(Gt[0] / Gt[1])}</td><td class="tt">${f0(Gt[0])}</td></tr>`;
      const nF = FN.filter((f) => R.some((r) => r.f === f)).length;   /* 소재가 하나뿐이면 소재 줄 = 그룹 줄과 같은 숫자 → 안 깖(중복) */
      for (const f of FN) { const Rf = R.filter((r) => r.f === f); if (!Rf.length) continue; const Ft = sumL(Rf, L);
      if (nF > 1) body += `<tr class="tfh" data-gf="${g}|${f}"><td colspan="3" class="tfn">${f}<small>${f0(Ft[0])}t</small></td>${D.months.map((m) => tv(...sumL(Rf, `${L}|${m}`))).join('')}<td class="ta">${f1(Ft[0] / Ft[1])}</td><td class="tt">${f0(Ft[0])}</td></tr>`;
      for (const d of [...new Set(Rf.map((r) => r.d))]) { const Rd = Rf.filter((r) => r.d === d); let firstD = true;
        for (const p of [...new Set(Rd.map((r) => r.p))]) { const Rp = BN.map((b) => Rd.find((r) => r.p === p && r.b === b)).filter(Boolean); let firstP = true;
          for (const r of Rp) { const v = lv(r, L); nRow++;
            body += `<tr class="${firstD ? 'td1' : firstP ? 'tp1' : ''}" data-k="${esc(`${g}|${f}|${d}|${p}|${r.b}|${L}`)}">${firstD ? `<td rowspan="${Rd.length}" class="tc tdn">${esc(d)}</td>` : ''}${firstP ? `<td rowspan="${Rp.length}" class="tc tpn">${p === '-' ? '–' : esc(p)}</td>` : ''}<td class="tc tbn">${r.b}</td>${D.months.map((m) => tv(...(lv(r, `${L}|${m}`) || [0, 0, 0]))).join('')}<td class="ta" title="${f0(v[0])}t ÷ ${f1(v[1])}시간 · ${v[2]}코일">${f1(v[0] / v[1])}</td><td class="tt">${f0(v[0])}</td></tr>`;
            firstD = firstP = false; } } } } body += '</tbody>'; }
    window.__tph = { rows: nRow, months: D.months, l: L, g: ST.g || '', f: ST.f || '' };
    const lt = ['1CGL', '2CGL'].map((l) => { const t = sumL(D.rows, l); return `<button type="button" class="tl0 ${L === l ? 'on' : ''}" data-tl="${l}" aria-pressed="${L === l}">${l}<small>${f1(t[0] / t[1])} t/hr · ${f0(t[0] / 1000)}천t</small></button>`; }).join('');
    const gt = ['', ...GS].map((g) => `<button type="button" class="tg0 ${(ST.g || '') === g ? 'on' : ''}" data-tgs="${g}" aria-pressed="${(ST.g || '') === g}">${g || '전체 그룹'}</button>`).join('');
    const ft = ['', ...FS].map((f) => { const t = sumL(D.rows.filter((r) => !f || r.f === f), L); return `<button type="button" class="tf0 ${(ST.f || '') === f ? 'on' : ''}" data-tfs="${f}" aria-pressed="${(ST.f || '') === f}">${f || '전체 소재'}<small>${f0(t[0] / 1000)}천t</small></button>`; }).join('');
    return `<p class="sub">MES 코일 실적 ${MO[0]}~${MO[MO.length - 1]}, T/Hr = 톤 ÷ 가동시간. 두께 극박 0.4 미만 · 중박 0.4~0.6 · 후물 0.6 이상(현장 규칙). 옅은 숫자 = 그 달 코일 3개 미만</p>
      <div class="tsel"><div class="tlr" role="group" aria-label="라인">${lt}</div><div class="tgr" role="group" aria-label="소재">${ft}</div><div class="tgr" role="group" aria-label="그룹">${gt}</div></div>
      <p class="tlg"><span class="tl">옅은 숫자</span> = 그 달 코일 3개 미만 · 달 칸 위 = T/Hr, 아래 = 생산 톤 · 빈칸 = 그 달 생산 없음 · <b>노란 열</b> = 판생 계산에 쓰는 값(코일 5개 미만 칸은 계산 때 목적지 → 그룹 · 두께 묶음 값)</p><div class="tphw"><table class="tph"><colgroup><col class="c1"><col class="c2"><col class="c3">${D.months.map(() => '<col class="cm">').join('')}<col class="ca"><col class="ct"></colgroup>
      <thead><tr><th rowspan="2">목적지</th><th rowspan="2">포트</th><th rowspan="2">두께</th><th colspan="${D.months.length}">${L} 월별 T/Hr · 생산 톤(26년)</th><th rowspan="2" class="ta">${cml} T/Hr<small>판생 계산에 쓰는 값<br>26년 톤 ÷ 가동시간<br>(월 값 단순 평균 아님)</small></th><th rowspan="2">26년 생산<small>톤</small></th></tr>
      <tr>${MO.map((m) => `<th>${m}</th>`).join('')}</tr></thead>${body}</table></div>`;
  }
  let redraw = null;
  document.addEventListener('click', (e) => { const t = e.target.closest('#s2 [data-tl],#s2 [data-tgs],#s2 [data-tfs]'); if (!t) return; if (t.dataset.tl) ST.l = t.dataset.tl; if (t.dataset.tfs != null) ST.f = t.dataset.tfs; if (t.dataset.tgs != null) ST.g = t.dataset.tgs; if (redraw) redraw(); });
  async function load() { try { const pw = localStorage.getItem('cgl-analysis-pw'); const e = await GP.latest('pan_tph.enc.json'); if (e) { D = await GP.decryptJSON(e, pw); IX = null; if (redraw) redraw(); } } catch (x) { /* 자료 없음 */ } }
  if (window.PS && new URLSearchParams(location.search).get('tph') !== '0') PS.tphIt = tphIt;   /* ?tph=0 = 옛 사양 톤파워로 비교 */
  window.PANTPH = { set(d) { D = d; IX = null; }, html, has: () => !!D, n: () => (D ? D.rows.length : 0), tphIt, load, set redraw(f) { redraw = f; } };
  load();
})();
