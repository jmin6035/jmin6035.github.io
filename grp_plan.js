/* 그룹별 가동계획(12/9 사용자 '그룹장이 우리 부서는 품목-목적지로 몇 톤을 언제 생산하나를 캘린더로 · 품명 필터 · 01 계획에 추가')
   12/9 사용자 '주문 전 계획 집어치우고 월별 가동계획에 깐 것 그대로 취합 · 1~2월도 · 캘린더 진하게':
   자료 = 01 일별 가동계획과 같은 계획(도금 = 매일 재계획 목적지 배분 latest.plan dest, 컬러 = 통합 계획 integrated.color). 그룹 = 계획 구분 → 판매그룹,
   도금 = 목적지 · 강종, 컬러 = 고객사(지역) · 품명. 달 = 계획이 있는 이번 달부터. 막대 색 = 강종 · 품명, 칸 바탕 흰색 · 주말 빨강(12/9). 계획재 = '계획재', 고객 없는 주문재 등 = 같은 품명 미생산 주문 고객 */
(function () {
  const $ = (id) => document.getElementById(id), PW_KEY = 'cgl-analysis-pw', WD = '월화수목금토일';
  const n0 = (v) => Math.round(+v || 0).toLocaleString('ko-KR'), md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nm = (s) => (/^[A-Z .\-]+$/.test(s) ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s);
  const sh = (s) => nm(s).replace(/\s*주식회사\s*|\(주\)|㈜/g, '').replace(/^(경북|경기|경남|충남|충북|전남|전북)\s+/, '').replace(/광역시$/, '').replace(/\((연관단지|컬러공장)\)/, '·$1').trim();
  const sum = (a) => a.reduce((q, r) => q + r.t, 0);
  let R = [], TODAY = '', MON = '', P = '도금', G = null; const F = new Set();
  const GM = { 도금수출: '도금수출그룹', 도금국내: '도금판매그룹', 자동차내수: '자동차강판판매그룹', 자동차수출: '자동차강판판매그룹', 자가재: '컬러공장(자가재)' };
  const CGM = { 건재수출: '컬러수출그룹', 가전수출: '컬러수출그룹', 가전내수: '컬러수출그룹', 주문재: '컬러건재판매그룹', 계획재: '컬러건재판매그룹', 수요개발: '수요개발그룹' };
  function build(L, W, CP) {   // 12/9 사용자 '월별 가동계획에 깐 것 그대로 취합': 도금 = 매일 재계획 목적지 배분(latest.plan dest), 컬러 = 통합 계획(integrated.color) — 01 일별 가동계획과 같은 자료
    const out = [];
    for (const x of ((L && L.result) || {}).dest || []) {
      const [d, ln, gr, dep, dst, , , t] = x; if (!(+t > 0)) continue;
      out.push({ p: '도금', g: GM[dep] || dep, d, ln, dst: /생산 완료|^$/.test(dst || '') ? dep : dst, pdt: gr, t: +t });
    }
    // 12/9 사용자 '주문재는 목적지 없나': 통합 계획의 주문재 · 가전내수 등은 품명별 월 소요량이라 고객 칸이 비어 있음 → 같은 그룹 · 같은 품명의 미생산 주문(컬러 주문진도) 고객으로 표시
    const CU = {}; for (const o of (CP && CP.rows) || []) { if (!(+o.remT > 0.5) || !o.cus || !o.pdtNm) continue; const k = o.grp + '|' + o.pdtNm, m = (CU[k] = CU[k] || {}); m[o.cus] = (m[o.cus] || 0) + +o.remT; }
    const cusOf = (g, pd) => { const m = CU[g + '|' + String(pd).replace(/\(.*\)$/, '')]; if (!m) return null; const a = Object.entries(m).sort((x, y) => y[1] - x[1]); return { lab: sh(a[0][0]) + (a.length > 1 ? ` 외 ${a.length - 1}` : ''), tip: '이 품명 미생산 주문 고객: ' + a.slice(0, 8).map(([c, t]) => `${c} ${n0(t)}t`).join(', ') + (a.length > 8 ? ` 외 ${a.length - 8}곳` : '') }; };
    for (const c of (W && W.color) || []) for (const r of c.rows || []) {
      if (!(+r[5] > 0)) continue;
      const g = CGM[r[0]] || r[0] || '그룹 미상';
      let dst = r[2] || r[3], tip = '';
      if (r[0] === '계획재') { tip = '계획재 사양 ' + (r[2] || ''); dst = '계획재'; }   // 12/9 사용자 '건재는 왜 두께 폭 사양으로 — 계획재로 적던가'
      else if (!dst) { const cu = cusOf(g, r[1]); dst = cu ? cu.lab : r[0]; tip = cu ? cu.tip : '고객이 정해지지 않은 계획 물량'; }
      out.push({ p: '컬러', g, d: c.d, ln: c.l, dst, tip, pdt: r[1] || '-', t: +r[5] });
    }
    return out;
  }
  const PAL = ['#1f5fae', '#d9480f', '#2b8a3e', '#7048e8', '#c2255c', '#0b7285', '#e67700', '#5c940d', '#862e9c', '#495057'];
  function groups() { const m = {}; R.filter((r) => r.p === P && r.d.slice(0, 7) === MON).forEach((r) => { m[r.g] = (m[r.g] || 0) + r.t; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
  function months() { return [...new Set(R.filter((r) => r.p === P && r.d >= TODAY.slice(0, 7)).map((r) => r.d.slice(0, 7)))].sort(); }
  function draw() {
    const sc = (window.UI && UI.scope) ? UI.scope() : 'all'; if (sc === 'G' && P !== '도금') { P = '도금'; G = null; F.clear(); } if (sc === 'C' && P !== '컬러') { P = '컬러'; G = null; F.clear(); }
    $('gp-pt').hidden = sc !== 'all';
    $('gp-pt').innerHTML = ['도금', '컬러'].map((p) => `<button type="button" class="${p === P ? 'on' : ''}" data-p="${p}">${p}</button>`).join('');
    const MS = months(); if (!MS.includes(MON)) MON = MS[0] || TODAY.slice(0, 7);
    $('gp-mo').innerHTML = MS.map((m) => `<button type="button" class="${m === MON ? 'on' : ''}" data-m="${m}">${+m.slice(5)}월${m.slice(0, 4) !== TODAY.slice(0, 4) ? `<small>'${m.slice(2, 4)}</small>` : ''}</button>`).join('');
    const gs = groups(); if (!G || !gs.find((x) => x[0] === G)) G = gs.length ? gs[0][0] : null;
    $('gp-gl').innerHTML = gs.map(([g, t]) => `<div class="gp-gi${g === G ? ' on' : ''}" data-g="${esc(g)}" role="button" tabindex="0"><span>${esc(g)}</span><b>${n0(t)}t</b></div>`).join('') || '<p class="gp-none">계획 없음</p>';
    const lab = P === '도금' ? '목적지' : '고객사 · 지역', plab = P === '도금' ? '강종' : '품명', mo = +MON.slice(5, 7);
    const base = R.filter((r) => r.p === P && r.g === G && r.d.slice(0, 7) === MON && r.d >= TODAY);
    const pm = {}; base.forEach((r) => { pm[r.pdt] = (pm[r.pdt] || 0) + r.t; });
    const order = Object.entries(pm).sort((a, b) => b[1] - a[1]).map((x) => x[0]), col = {}; order.forEach((p, i) => { col[p] = PAL[i % PAL.length]; });
    [...F].forEach((f) => { if (!pm[f]) F.delete(f); });
    const rows = base.filter((r) => !F.size || F.has(r.pdt));
    $('gp-ttl').textContent = G ? `${G} ${mo}월 생산계획` : `${mo}월 생산계획`;
    $('gp-ttl').title = `01 일별 가동계획과 같은 자료(${P === '도금' ? '매일 재계획 목적지 배분' : '통합 컬러 계획'}) · ${TODAY} 이후`;
    $('gp-kp').innerHTML = `<span>${MON === TODAY.slice(0, 7) ? '남은 계획' : '월 계획'}<b>${n0(sum(rows))}t</b></span><span>${lab}<b>${n0(new Set(rows.map((r) => r.dst)).size)}곳</b></span><span>${plab}<b>${n0(new Set(rows.map((r) => r.pdt)).size)}종</b></span>`;
    $('gp-fl').innerHTML = `<span class="lb">${plab}</span>` + `<button type="button" class="gp-chip${F.size ? '' : ' on'}" data-f="">전체<small>${n0(sum(base))}t</small></button>`
      + order.map((p) => `<button type="button" class="gp-chip${F.has(p) ? ' on' : ''}" data-f="${esc(p)}" style="--pc:${col[p]}"><i></i>${esc(p)}<small>${n0(pm[p])}t</small></button>`).join('');
    const byD = {}; rows.forEach((r) => { const d = (byD[r.d] = byD[r.d] || {}), k = r.dst + '|' + r.pdt, c = (d[k] = d[k] || { dst: r.dst, pdt: r.pdt, tip: r.tip || '', t: 0 }); c.t += r.t; });
    const y = +MON.slice(0, 4), m0 = mo - 1, first = new Date(y, m0, 1), last = new Date(y, m0 + 1, 0), ds = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const st = new Date(first); st.setDate(1 - ((first.getDay() + 6) % 7));
    let h = `<table class="gp-cal${order.length === 1 ? ' one' : ''}"><thead><tr>` + [...WD].map((w, i) => `<th class="${i > 4 ? 'we' : ''}" style="text-align:center !important">${w}</th>`).join('') + '<th class="gp-wkh" style="text-align:center !important">주 계</th></tr></thead><tbody>';
    for (let c = new Date(st); c <= last; c.setDate(c.getDate() + 7)) {
      const e = new Date(c); e.setDate(c.getDate() + 6); h += `<tr${ds(e) < TODAY ? ' class="past"' : ''}>`; let WT = 0; const WD9 = {};
      for (let i = 0; i < 7; i++) {
        const x = new Date(c); x.setDate(c.getDate() + i); const s = ds(x);
        if (x < first || x > last) { h += '<td class="off"></td>'; continue; }
        if (s < TODAY) { h += `<td class="off"><div class="gp-dn" title="지난 날짜 — 실적은 생산 실적 화면">${md(s)}</div></td>`; continue; }
        const L = Object.values(byD[s] || {}).sort((a, b) => b.t - a.t), T = L.reduce((q, v) => q + v.t, 0); WT += T; L.forEach((v) => { WD9[v.dst] = (WD9[v.dst] || 0) + v.t; });
        h += `<td class="${s === TODAY ? 'today' : ''}${i > 4 ? ' we' : ''}"><div class="gp-dh"><span class="gp-dn">${md(s)}(${WD[(x.getDay() + 6) % 7]})</span>${T ? `<b class="gp-dt">${n0(T)}<small>t</small></b>` : ''}</div>`;
        L.slice(0, 4).forEach((v) => { h += `<div class="gp-it" style="--pc:${col[v.pdt] || '#495057'}" title="${esc(`${v.dst} · ${v.pdt} · ${n0(v.t)}t${v.tip ? '\n' + v.tip : ''}`)}"><span class="ds">${esc(sh(v.dst))}</span><span class="fm">${esc(v.pdt)}</span><span class="tt">${n0(v.t)}</span></div>`; });
        if (L.length > 4) h += `<div class="gp-more" title="${esc(L.slice(4).map((v) => `${v.dst} ${v.pdt} ${n0(v.t)}t`).join('\n'))}">외 ${L.length - 4}건 · ${n0(L.slice(4).reduce((q, v) => q + v.t, 0))}t</div>`;
        if (!L.length) h += '<div class="gp-none">생산 없음</div>';
        h += '</td>';
      }
      { const tp = Object.entries(WD9).sort((a, b) => b[1] - a[1]); h += `<td class="gp-wk">${WT >= 0.5 ? `<b>${n0(WT)}<small>t</small></b><span>${tp.length}곳</span>${tp.slice(0, 3).map(([d9, t9]) => `<span class="gp-wd"><em>${esc(sh(d9))}</em> ${n0(t9)}</span>`).join('')}` : ''}</td>`; }
      h += '</tr>';
    }
    $('gp-cal').innerHTML = h + '</tbody></table>';
    /* 12/20 사용자 '해당 표 자체를 바꾸라고': 달력 오른쪽 '주 계' 칸(톤 · 곳 · 많은 목적지 3) */
    { const el = document.getElementById('gp-dst'); if (el) el.remove(); }
    const tb = $('gp-cal').querySelector('table'); tb.dataset.v2 = String(tb.rows.length); tb.dataset.tidy = String(tb.tBodies[0].rows.length);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#gp-main [data-p], #gp-main [data-g], #gp-main [data-f], #gp-main [data-m]'); if (!b) return;
    if (b.dataset.m) { MON = b.dataset.m; G = null; F.clear(); } else if (b.dataset.p) { P = b.dataset.p; G = null; F.clear(); } else if (b.dataset.g !== undefined) { G = b.dataset.g; F.clear(); } else { const f = b.dataset.f; if (!f) F.clear(); else if (F.has(f)) F.delete(f); else F.add(f); }
    draw();
  });
  if (window.UI && UI.onScope) UI.onScope(() => { if (R.length) draw(); });
  async function unlock(pw) {
    try {
      const [a, b] = await Promise.all(['latest.plan.enc.json', 'integrated.enc.json'].map((n) => GP.latest(n)));
      if (!a && !b) throw new Error('자료 없음');
      const L = a ? await GP.decryptJSON(a, pw) : null, W = b ? await GP.decryptJSON(b, pw).catch(() => null) : null;
      let CP = null; try { CP = await GP.decryptJSON(await GP.latest('cc_order_progress.enc.json'), pw); } catch (e) { CP = null; }
      R = build(L, W, CP); TODAY = window.UI && UI.today ? UI.today() : new Date(Date.now() - 7 * 3600e3).toLocaleDateString('sv-SE'); MON = TODAY.slice(0, 7);
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      $('gp-lock').hidden = true; $('gp-main').hidden = false; draw();
    } catch (e) {
      $('gp-main').hidden = true; $('gp-lock').hidden = false; $('gp-form').hidden = false;
      $('gp-msg').textContent = pw ? (/자료 없음/.test(e.message) ? '게시 자료가 없습니다(다음 포털 갱신 때 생성)' : '암호가 맞지 않습니다') : '';
      document.querySelector('#gp-lock h2').textContent = '분석 암호';
    }
  }
  $('gp-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('gp-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) unlock(s); else { $('gp-form').hidden = false; document.querySelector('#gp-lock h2').textContent = '분석 암호'; }
})();
