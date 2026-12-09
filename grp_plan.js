/* 그룹별 가동계획(12/9 사용자 '그룹장이 우리 부서는 품목-목적지로 몇 톤을 언제 생산하나를 캘린더로 · 품명 필터 · 01 계획에 추가')
   자료 = 01 일별 가동계획과 같은 생산 캘린더(cg_calendar · cc_calendar)의 칸 안 주문. 그룹 = 주문진도 판매그룹(도금 자가재는 주문 낸 컬러 그룹),
   품명 = MES 제품명 코드, 도금 = 목적지 · 컬러 = 고객사. 막대 색 = 진도(작업지시 나감 / 소재 있음 / 소재 입고 예정) */
(function () {
  const $ = (id) => document.getElementById(id), PW_KEY = 'cgl-analysis-pw', WD = '월화수목금토일';
  const n0 = (v) => Math.round(+v || 0).toLocaleString('ko-KR'), md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nm = (s) => (/^[A-Z .\-]+$/.test(s) ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s);
  const sh = (s) => nm(s).replace(/\s*주식회사\s*|\(주\)|㈜/g, '').replace(/^(경북|경기|경남|충남|충북|전남|전북)\s+/, '').replace(/광역시$/, '').replace(/\((연관단지|컬러공장)\)/, '·$1').trim();
  const sum = (a) => a.reduce((q, r) => q + r.t, 0);
  let R = [], TODAY = '', MON = '', P = '도금', G = null; const F = new Set();
  function build(cg, cc, gop, cop) {
    const OP = {}; for (const r of (gop && gop.rows) || []) OP[r.con] = r;
    const CP = {}; for (const r of (cop && cop.rows) || []) CP[r.con] = r; const CG = (cop && cop.grpOf) || {};
    const GM = { 수출: '도금수출그룹', 국내: '도금판매그룹', 자동차: '자동차강판판매그룹', 자가재: '컬러공장(자가재)' };
    const CGM = { 건재수출: '컬러수출그룹', 가전수출: '컬러수출그룹', 가전내수: '컬러수출그룹', 주문재: '컬러건재판매그룹', 계획재: '컬러건재판매그룹', 수요개발: '수요개발그룹' };
    const out = [];
    for (const [ln, L] of Object.entries(cg.lines || {})) for (const x of L || []) for (const it of x.items || []) {
      const o = OP[it.con] || {}; let g = o.grp || GM[it.grp] || it.grp || '미상';
      if (it.grp === '자가재') g = (g === '컬러공장' || !/컬러/.test(g)) ? '컬러공장(자가재)' : `${g}(자가재)`;
      out.push({ p: '도금', g, d: x.d, ln, dst: it.dst || '-', pdt: o.pdt || it.fam || '-', t: +it.t || 0, k: { 확정: 1, 편성: 2, 예상: 3 }[it.kind] || 3 });
    }
    for (const [ln, L] of Object.entries(cc.lines || {})) for (const x of L || []) for (const it of x.items || []) {
      const o = CP[it.con] || {}, g = o.grp || (CG[it.con] || {}).grp || CGM[it.grp] || '그룹 미상';   // 주문진도에 없는 계획 편성분 = 구분 → 판매그룹(wkchain DEP 와 같은 대응)
      const pre = !it.con;   // 계획편성 = 주문 전 계획 물량(계약 없음)
      out.push({ p: '컬러', g, d: x.d, ln, dst: pre ? '주문 전 계획' : (o.cus || o.dst || '-'), pdt: pre ? '주문 전' : (it.item || o.pdt || '-'), t: +it.t || 0, k: { 작업대기: 1, 지시대기: 1, '부자재 입고대기': 2 }[it.kind] || 3 });
    }
    return out;
  }
  function groups() { const m = {}; R.filter((r) => r.p === P && r.d.slice(0, 7) === MON).forEach((r) => { m[r.g] = (m[r.g] || 0) + r.t; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }
  function draw() {
    const sc = (window.UI && UI.scope) ? UI.scope() : 'all'; if (sc === 'G' && P !== '도금') { P = '도금'; G = null; F.clear(); } if (sc === 'C' && P !== '컬러') { P = '컬러'; G = null; F.clear(); }
    $('gp-pt').hidden = sc !== 'all';   // 위 공통 전체 · 도금 · 컬러 단추가 도금 · 컬러면 이 화면 단추는 숨김(같은 단추 두 벌 방지)
    $('gp-pt').innerHTML = ['도금', '컬러'].map((p) => `<button type="button" class="${p === P ? 'on' : ''}" data-p="${p}">${p}</button>`).join('');
    const gs = groups(); if (!G || !gs.find((x) => x[0] === G)) G = gs.length ? gs[0][0] : null;
    $('gp-gl').innerHTML = gs.map(([g, t]) => `<div class="gp-gi${g === G ? ' on' : ''}" data-g="${esc(g)}" role="button" tabindex="0"><span>${esc(g)}</span><b>${n0(t)}t</b></div>`).join('') || '<p class="gp-none">계획 없음</p>';
    const lab = P === '도금' ? '목적지' : '고객사', mo = +MON.slice(5, 7);
    const base = R.filter((r) => r.p === P && r.g === G && r.d.slice(0, 7) === MON);
    const pm = {}; base.forEach((r) => { pm[r.pdt] = (pm[r.pdt] || 0) + r.t; });
    [...F].forEach((f) => { if (!pm[f]) F.delete(f); });
    const rows = base.filter((r) => !F.size || F.has(r.pdt));
    $('gp-ttl').textContent = G ? `${G} ${mo}월 생산계획` : `${mo}월 생산계획`;
    $('gp-ttl').title = `일별 가동계획(생산 캘린더) 중 ${G || ''} 주문 · ${TODAY} 기준 · 칸 = ${lab} · 품명 · 톤`;
    $('gp-kp').innerHTML = `<span>남은 계획<b>${n0(sum(rows))}t</b></span><span>${lab}<b>${n0(new Set(rows.map((r) => r.dst)).size)}곳</b></span><span>품명<b>${n0(new Set(rows.map((r) => r.pdt)).size)}종</b></span><span>${TODAY.slice(5).replace('-', '/')} 기준</span>`;
    $('gp-fl').innerHTML = '<span class="lb">품명</span>' + `<button type="button" class="gp-chip${F.size ? '' : ' on'}" data-f="">전체<small>${n0(sum(base))}t</small></button>`
      + Object.entries(pm).sort((a, b) => b[1] - a[1]).map(([p, t]) => `<button type="button" class="gp-chip${F.has(p) ? ' on' : ''}" data-f="${esc(p)}">${esc(p)}<small>${n0(t)}t</small></button>`).join('');
    const byD = {}; rows.forEach((r) => { const d = (byD[r.d] = byD[r.d] || {}), k = r.dst + '|' + r.pdt, c = (d[k] = d[k] || { dst: r.dst, pdt: r.pdt, t: 0, k: {} }); c.t += r.t; c.k[r.k] = (c.k[r.k] || 0) + r.t; });
    const y = +MON.slice(0, 4), m0 = mo - 1, first = new Date(y, m0, 1), last = new Date(y, m0 + 1, 0), ds = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const st = new Date(first); st.setDate(1 - ((first.getDay() + 6) % 7));
    let h = '<table class="gp-cal"><thead><tr>' + [...WD].map((w) => `<th style="text-align:center !important">${w}</th>`).join('') + '</tr></thead><tbody>';
    for (let c = new Date(st); c <= last; c.setDate(c.getDate() + 7)) {
      const e = new Date(c); e.setDate(c.getDate() + 6); h += `<tr${ds(e) < TODAY ? ' class="past"' : ''}>`;
      for (let i = 0; i < 7; i++) {
        const x = new Date(c); x.setDate(c.getDate() + i); const s = ds(x);
        if (x < first || x > last) { h += `<td class="off"><div class="gp-dn">${md(s)}</div></td>`; continue; }
        if (s < TODAY) { h += `<td class="off"><div class="gp-dn">${md(s)} 지난 날</div></td>`; continue; }
        const L = Object.values(byD[s] || {}).sort((a, b) => b.t - a.t), T = L.reduce((q, v) => q + v.t, 0);
        h += `<td class="${s === TODAY ? 'today' : ''}"><div class="gp-dh"><span class="gp-dn">${md(s)}(${WD[(x.getDay() + 6) % 7]})</span><b class="gp-dt">${n0(T)}<small>t</small></b></div>`;
        L.slice(0, 4).forEach((v) => { const k = Object.entries(v.k).sort((a, b) => b[1] - a[1])[0][0]; h += `<div class="gp-it k${k}"><span class="ds" title="${esc(v.dst)}">${esc(sh(v.dst))}</span><span class="fm">${v.pdt === '주문 전' ? '' : esc(v.pdt)}</span><span class="tt">${n0(v.t)}</span></div>`; });
        if (L.length > 4) h += `<div class="gp-more" title="${esc(L.slice(4).map((v) => `${v.dst} ${v.pdt} ${n0(v.t)}t`).join('\n'))}">외 ${L.length - 4}건 · ${n0(L.slice(4).reduce((q, v) => q + v.t, 0))}t</div>`;
        if (!L.length) h += '<div class="gp-none">생산 없음</div>';
        h += '</td>';
      }
      h += '</tr>';
    }
    $('gp-cal').innerHTML = h + '</tbody></table>';
    const tb = $('gp-cal').querySelector('table'); tb.dataset.v2 = String(tb.rows.length); tb.dataset.tidy = String(tb.tBodies[0].rows.length);   // 공통 표 다듬기(v2Tidy: 긴 칸 왼쪽 · 숫자 칸 표시)는 달력에 맞지 않아 건너뜀
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#gp-main [data-p], #gp-main [data-g], #gp-main [data-f]'); if (!b) return;
    if (b.dataset.p) { P = b.dataset.p; G = null; F.clear(); } else if (b.dataset.g !== undefined) { G = b.dataset.g; F.clear(); } else { const f = b.dataset.f; if (!f) F.clear(); else if (F.has(f)) F.delete(f); else F.add(f); }
    draw();
  });
  if (window.UI && UI.onScope) UI.onScope(() => { if (R.length) draw(); });
  async function unlock(pw) {
    try {
      const [a, b] = await Promise.all(['cg_calendar.enc.json', 'cc_calendar.enc.json'].map((n) => GP.latest(n)));
      if (!a) throw new Error('자료 없음');
      const cg = await GP.decryptJSON(a, pw), cc = b ? await GP.decryptJSON(b, pw).catch(() => ({})) : {};
      const [gop, cop] = await Promise.all(['cg_order_progress.enc.json', 'cc_order_progress.enc.json'].map(async (n) => { try { return await GP.decryptJSON(await GP.latest(n), pw); } catch (e) { return null; } }));
      R = build(cg, cc, gop, cop); TODAY = (cg.asOf || (cg.days || [])[0] || '').slice(0, 10); MON = TODAY.slice(0, 7);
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
