/* 도금 생산 · 주문 진행 — 담당자가 매일 아침 메일로 보내는 '도금공장 생산 계획 및 실적 · 소재 진행 · 과부족' 표를 가동포털에서(12/21 사용자 '판생 사이트에 있는 것을 가동포털로').
   자료 = published/pan_rows.enc.json 의 daily(gadong-plan tools/pan_rows.py): 월차 · 판생 · 실적(MES 코일) · 소재 진행(주문진도 단계) · 과부족. 읽기 전용. */
(() => {
  const $ = (id) => document.getElementById(id), GP = window.GP;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || Math.abs(v) < 0.5 ? '' : Math.round(v).toLocaleString('ko-KR'));
  const sg = (v) => (v == null || Math.abs(v) < 0.5 ? '<td></td>' : `<td class="${v < 0 ? 'dp-neg' : 'dp-pos'}">${v > 0 ? '+' : '−'}${Math.round(Math.abs(v)).toLocaleString('ko-KR')}</td>`);
  const pc = (v, b) => (b && Math.abs(v) >= 0.5 ? `<small>${Math.round(v / b * 100)}%</small>` : '');
  const md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ''), PW_KEY = 'cgl-analysis-pw';
  const FN = { ALCOSTA: 'ALCOSTA', MACOSTA: 'MACOSTA', ALZASTA: 'ALZASTA' };
  // 12/22 사용자 '메일 양식이랑 똑같이': 담당자 아침 메일의 두 시트 그대로 — ① 생산 계획 및 실적 · 소재 진행 · 과부족 ② 가동계획(실적)
  const f0 = (v) => (v == null || Math.abs(v) < 0.5 ? '-' : Math.round(v).toLocaleString('ko-KR')), f1 = (v) => (v == null || Math.abs(v) < 0.05 ? '-' : v.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const f2 = (v) => (v == null || Math.abs(v) < 0.005 ? '-' : v.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const ng = (v) => (v < -0.5 ? ' dp-neg' : ''), dm = (d) => `${+d.slice(5, 7)}.${+d.slice(8, 10)}.`;
  function runs(D) {   // 라인 가동 칸: 강종별 생산 구간(지난 날 = 실적, 남은 날 = 월차 계획)
    const M = D.mc, out = { ALCOSTA: [], MACOSTA: [], ALZASTA: [] }, FK = { AZ: 'ALZASTA', AL: 'ALCOSTA', MAC: 'MACOSTA' };
    ['1CGL', '2CGL'].forEach((l) => { let cur = null; M.days.forEach((d) => { const x = d[l], src = d.d <= M.asOf ? x.act : x.plan, f = Object.keys(src).filter((k) => src[k] > 50).sort((a, b) => src[b] - src[a])[0];
      if (f && cur && cur.f === f) cur.e = d; else if (f) { cur = { l, f, s: d, e: d }; out[FK[f]].push(cur); } else if (!f && cur && d.d > M.asOf) cur = null; }); });
    return out;
  }
  function sheet1(D) {
    const mo = +D.month.slice(5), yy = D.month.slice(2, 4), R = runs(D), last = D.mc.days[D.mc.days.length - 1].d, act = (r) => (r.a[0] || 0) + (r.a[1] || 0);
    const pl = (D.book && D.book.plan || '월차').replace(/^월차/, ''), pn = (D.panLab || '판생').replace(/^판생/, '');
    const lineTxt = (fam) => { const a = R[fam] || []; if (!a.length) return ''; const on = a.some((x) => x.s.d <= D.mc.asOf && x.e.d >= D.mc.asOf);
      a.sort((x, y) => x.s.d.localeCompare(y.s.d)); return `<b class="${on ? 'dp-on' : 'dp-mon'}">${on ? '생산 中' : mo + '월'}</b>` + a.map((x) => `<i>[#${x.l[0]}]</i><u>${dm(x.s.d)}(${x.s.wd})</u><em>~</em><u>${dm(x.e.d)}(${x.e.wd})</u>`).join(''); };
    const cls = (r) => (r.k === 'fam' ? 'dp-fam' : r.k === 'all' ? 'dp-all' : r.k === 'direct' || r.k === 'self' || r.k === 'dummy' ? 'dp-sub' : '');
    const lab = (r, first) => { if (r.k === 'fam') return `<th colspan="3" class="dp-l">${esc(r.fam === 'MACOSTA' ? 'MAC' : r.fam)}</th>`; if (r.k === 'all') return '<th colspan="3" class="dp-l">합 계</th>';
      if (r.k === 'direct') return '<th colspan="3" class="dp-l dp-l1">직판재</th>'; if (r.k === 'self') return '<th colspan="3" class="dp-l dp-l1">자가재</th>'; if (r.k === 'dummy') return '<th class="dp-ind"></th><th colspan="2" class="dp-l dp-l2">생산실 <small>Dummy</small></th>';
      const s = r.k[0] === 's', g = s ? r.nm.split(' ')[0] : r.grp, n = s ? r.nm.split(' ').slice(1).join(' ') : r.nm; return `<th class="dp-ind"></th>${first ? `<th class="dp-g" rowspan="${first}">${esc(g)}</th>` : ''}<th class="dp-n">${esc(n)}</th>`; };
    const mxc = (r) => { const m = r.mx || [0, 0, 0, 0, 0, 0, 0], tot = m[0] + m[1] + m[3] + m[4]; return `<td class="dp-b dp-mt">${f0(tot)}</td>` + m.map((v, i) => `<td class="${i < 4 && v > 0.5 && !cls(r) ? 'dp-y' : ''}">${f0(v)}</td>`).join(''); };
    const gp = (r) => (r.gapx || [0, 0, 0]).map((v) => { const p = r.p[0] || 0; return `<td class="dp-gv${ng(v)}">${f0(v)}</td><td class="dp-gp${ng(v)}">${p ? `(${Math.round(v / p * 100)})` : ''}</td>`; }).join('');
    let body = ''; const fams = ['ALCOSTA', 'MACOSTA', 'ALZASTA'];
    fams.forEach((fam) => { const F = D.rows.filter((r) => r.fam === fam);
      F.forEach((r, i) => { const a = act(r), p0 = r.p[0] || 0, p1 = r.p[1] || 0, leaf = !cls(r); let first = 0;
        if (leaf) { const g = (x) => (x.k[0] === 's' ? x.nm.split(' ')[0] : x.grp); if (i === 0 || cls(F[i - 1]) || g(F[i - 1]) !== g(r)) { first = 1; while (F[i + first] && !cls(F[i + first]) && g(F[i + first]) === g(r)) first++; } }
        body += `<tr class="${cls(r)}">${lab(r, first)}<td class="dp-b">${f0(p0)}</td><td class="dp-b">${f0(p1)}</td><td class="dp-a">${f1(r.a[0])}</td><td class="dp-a">${f1(r.a[1])}</td><td class="dp-a2">${f2(a)}</td><td class="dp-b${ng(a - p0)}">${f0(a - p0)}</td><td class="dp-pv${ng(a - p1)}">${f0(a - p1)}</td>${i === 0 ? `<td class="dp-run" rowspan="${F.length}">${lineTxt(fam)}</td>` : ''}<td class="dp-nt">${esc(r.note || '')}</td>${mxc(r)}<td class="dp-gap"></td>${gp(r)}</tr>`; }); });
    const all = D.rows.find((r) => r.k === 'all'), aA = act(all);
    body += `<tr class="dp-all"><th colspan="3" class="dp-l">합 계</th><td class="dp-b">${f0(all.p[0])}</td><td class="dp-b">${f0(all.p[1])}</td><td class="dp-a">${f1(all.a[0])}</td><td class="dp-a">${f1(all.a[1])}</td><td class="dp-a2 dp-hl">${f2(aA)}</td><td class="dp-b${ng(aA - all.p[0])}">${f0(aA - all.p[0])}</td><td class="dp-pv${ng(aA - all.p[1])}">${f0(aA - all.p[1])}</td><td class="dp-run0"></td><td></td>${mxc(all)}<td class="dp-gap"></td>${gp(all)}</tr>`;
    [['외판', 'direct'], ['자가', 'self'], ['Dummy', 'dummy']].forEach(([nm, k]) => { const X = D.rows.filter((r) => r.k === k), s = (f) => X.reduce((t, r) => t + (f(r) || 0), 0), p0 = s((r) => r.p[0]), p1 = s((r) => r.p[1]), a0 = s((r) => r.a[0]), a1 = s((r) => r.a[1]);
      body += `<tr class="dp-ft"><th colspan="3" class="dp-l dp-l1">${nm}</th><td class="dp-b">${f0(p0)}</td><td>${f0(p1)}</td><td>${f1(a0)}</td><td>${f1(a1)}</td><td>${f2(a0 + a1)}</td><td class="dp-b${ng(a0 + a1 - p0)}">${f0(a0 + a1 - p0)}</td><td class="dp-pv${ng(a0 + a1 - p1)}">${f0(a0 + a1 - p1)}</td><td class="dp-x" colspan="18"></td></tr>`; });
    const head = `<tr><th colspan="3" rowspan="2" class="dp-l">( 톤 )</th><th rowspan="2">월차<br>${esc(pl)}</th><th rowspan="2">판생<br>${esc(pn)}</th><th colspan="2">${String(mo).padStart(2, '0')}. 01. ~ ${+D.asOf.slice(8)}.</th><th rowspan="2">계</th><th colspan="2" class="dp-hy">차이</th><th rowspan="2" class="dp-hr">라인 가동</th><th rowspan="2">비 고</th><th rowspan="2">소재<br>진행</th><th colspan="5" class="dp-hx"></th><th colspan="2">주문진행</th><th rowspan="2" class="dp-gap"></th><th colspan="6">과 부 족</th></tr>
      <tr><th>정품</th><th>주문외</th><th>월차<br>${esc(pl)}比</th><th>판생<br>${esc(pn)}比</th><th>재공</th><th>하차장</th><th>제품창고</th><th>진행</th><th>미출강</th><th>투입</th><th class="dp-rd">미투입</th><th>실적기준</th><th>(%)</th><th>진행기준</th><th>(%)</th><th>투입기준</th><th>(%)</th></tr>`;
    const box = fams.map((fam) => { const r = D.rows.find((x) => x.fam === fam && x.k === 'fam'), m = r.mx || []; return `<table class="dp-bx"><tr><th>${fam === 'ALCOSTA' ? 'AL · AL-STS/HPF' : fam === 'MACOSTA' ? 'PosMAC' : 'AZ'}</th><td class="dp-or">${f0(m[0] + m[1] + m[3] + m[4])}</td></tr><tr><th>재공</th><td>${f0(m[0])}</td></tr><tr><th>진행</th><td>${f0(m[3])}</td></tr><tr><th class="dp-rd">미출강</th><td>${f0(m[4])}</td></tr><tr><th class="dp-rd">미투입</th><td>${f0(m[6])}</td></tr></table>`; }).join('');
    return `<div class="dp-shot" id="dp-s1"><div class="dp-ttl"><b>■ '${yy}. ${mo}월 도금공장 생산 계획 및 실적</b><b class="dp-t2">■ 소재 진행</b></div><div class="dp-dt">- 실적 ${md(D.asOf)}까지 · 주문 · 소재 ${md(D.orderAsOf)} 기준</div>
      <div class="dp-wrap"><table class="dp-t dp-t1"><thead>${head}</thead><tbody>${body}</tbody></table></div>
      <div class="dp-nt2">* 재공 : 작업대기 포함 · 제품창고 : 포스코 출하지시 대기~출하지시(재공 안에 포함) · 하차장 · 투입 · 미투입은 ${D.mxManual ? `담당자 메일 표 값(${esc(md(D.mxManual.asOf))} 아침 메일)` : '자료가 없어 빈칸'} · 과부족 (%) = 월차 대비</div><div class="dp-bxs">${box}</div></div>`;
  }
  function sheet2(D) {
    const M = D.mc, mo = +D.month.slice(5), yy = D.month.slice(2, 4), ds = M.days.filter((d) => d.d <= M.asOf), we = (d) => /[토일]/.test(d.wd);
    const row = (l, f, nm, c) => { let s = 0; return `<tr><th class="dp-n2">${nm}</th>${ds.map((d) => { const v = d[l].act[f] || 0; s += v; return `<td class="${v > 0.5 ? c : ''}">${v > 0.5 ? Math.round(v).toLocaleString('ko-KR') : '-'}</td>`; }).join('')}<td class="dp-sm">${f0(s)}</td></tr>`; };
    const mark = (l) => `<tr class="dp-mk"><th class="dp-n2"></th>${ds.map((d, i) => { const a = d[l].act, ks = Object.keys(a).filter((k) => a[k] > 0.5), pv = i ? Object.keys(ds[i - 1][l].act).filter((k) => ds[i - 1][l].act[k] > 0.5) : ks, h = d[l].actH || 0;
      const t = ks.length > 1 || (ks.length === 1 && pv.length === 1 && ks[0] !== pv[0]) ? 'M/C' : h < 0.5 ? '정지' : h < 16 ? `휴지 ${Math.round(24 - h)}Hr` : ''; return `<td class="${t ? 'dp-mc' : ''}">${t}</td>`; }).join('')}<td class="dp-sm">-</td></tr>`;
    const hr = (l) => { let s = 0; return `<tr class="dp-hrw"><th class="dp-n2">가동시간</th>${ds.map((d) => { const h = d[l].actH || 0; s += h; return `<td>${h < 0.5 ? '-' : Math.round(h)}</td>`; }).join('')}<td class="dp-sm">${f0(s)}</td></tr>`; };
    const tot = ds.reduce((t, d) => t + ['1CGL', '2CGL'].reduce((u, l) => u + Object.values(d[l].act).reduce((x, y) => x + y, 0), 0), 0);
    return `<div class="dp-shot" id="dp-s2"><div class="dp-ttl"><b>■ '${yy}. ${mo}월 도금공장 가동계획 <small>(실적)</small></b></div>
      <div class="dp-wrap"><table class="dp-t dp-t2x"><thead><tr><th colspan="2" rowspan="2"></th>${ds.map((d) => `<th class="${we(d) ? 'dp-we' : ''}">${+d.d.slice(8)}</th>`).join('')}<th rowspan="2">계</th></tr><tr>${ds.map((d) => `<th class="${we(d) ? 'dp-we' : ''}">${d.wd}</th>`).join('')}</tr></thead>
      <tbody class="dp-ln"><tr><th class="dp-lnn" rowspan="5">1CGL</th></tr>${row('1CGL', 'AZ', 'A Z', 'dp-az')}${mark('1CGL')}${row('1CGL', 'AL', 'A L', 'dp-al')}${hr('1CGL')}</tbody>
      <tbody class="dp-ln"><tr><th class="dp-lnn" rowspan="5">2CGL</th></tr>${row('2CGL', 'MAC', 'PosMAC', 'dp-mac')}${mark('2CGL')}${row('2CGL', 'AL', 'A L', 'dp-al')}${hr('2CGL')}</tbody>
      <tbody><tr class="dp-sp"><th colspan="2">특기사항</th>${ds.map((d) => `<td>${esc(d.note || '-').replace(/ 생산 /, '<br>생산<br>')}</td>`).join('')}<td class="dp-hl">도금 계<br>${f0(tot)}</td></tr></tbody></table></div></div>`;
  }
  function draw(D) {
    const mo = +D.month.slice(5);
    $('dp-sub').textContent = `${+D.month.slice(0, 4)}년 ${mo}월 · 실적 ${md(D.asOf)}까지`;
    $('dp-upd').innerHTML = `<i></i>주문 · 소재 ${esc(md(D.orderAsOf))} 기준`;
    $('dp-tbl').innerHTML = sheet1(D) + (D.mc ? sheet2(D) : '');
  }
  async function unlock(pw) {
    try { const e = await GP.latest('pan_rows.enc.json'); if (!e) throw new Error('자료 없음'); const P = await GP.decryptJSON(e, pw); if (!P.daily) throw new Error('자료 없음');
      try { localStorage.setItem(PW_KEY, pw); } catch (x) { /* 무시 */ }
      $('dp-lock').hidden = true; $('dp-main').hidden = false; draw(P.daily);
    } catch (e) { $('dp-lock').querySelector('h2').textContent = '분석 암호'; $('dp-form').hidden = false; $('dp-lmsg').textContent = '암호가 맞지 않거나 자료를 못 읽었습니다'; }
  }
  $('dp-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('dp-pw').value); });
  let pw0 = ''; try { pw0 = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (pw0) unlock(pw0); else { $('dp-lock').querySelector('h2').textContent = '분석 암호'; $('dp-form').hidden = false; }
})();
