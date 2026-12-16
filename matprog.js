/* 소재 진행상황(12/16 사용자 '10월부터 발주한 것 중 아직 안 들어온 것 — 언제쯤 입고 예정인지, 그룹별 · 업체별 캘린더, 업체 · 사이즈 · 강종까지' → 구상안 2 승인 '만들어봐').
   자료 = published/mat_progress.enc.json(gadong-plan tools/mat_progress.py): 발주 줄마다 남은 양 · 입고 예정(운송 중 선박 예정일 / 포스코 공정 단계 / 발주 납기) · 날짜 지남.
   화면 = 그룹 단추 → 업체 카드(톤 큰 순): 왼쪽 포스코 공정 단계 · 날짜 지남, 가운데 달력 2달(날짜 칸 = 그날 입고 예정 톤), 오른쪽 강종 · 두께 × 폭. 누르면 그 발주 줄 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const ORDER = ['도금수출', '도금국내', '자동차강판', '자가재', '컬러건재', '건재수출', '가전내수', '가전수출', '수요개발', '기타(계약 부서 없음)'];
  const STG = ['제강', '슬라브 정정', '열연', '열연 정정', '냉연', '냉연(3차)', '소둔', '도금', '정정', '판정', '입고 대기', '운송 지시', '운송', '물류기지 입고', '물류기지 출하 지시', '물류기지 운송'];
  const WD = '월화수목금토일';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR');
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  let EXP = null;
  const addD = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const weeks = () => { const t = new Date(O.today + 'T00:00:00Z'), m = addD(O.today, -((t.getUTCDay() + 6) % 7)); return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => addD(m, 7 * k)); };
  let O = null, G = null, M0 = null, Q = '', OPEN = null, ALLSZ = new Set();
  const kindOf = (x) => x.kind || x.pdt || '-';
  const specOf = (x) => x.specNm || x.spec || '';
  const size = (x) => `${x.thk != null ? (+x.thk).toFixed(2) : '-'} × ${x.wdt != null ? Math.round(x.wdt) : '-'}`;
  const hit = (x) => !Q || [x.supNm, x.sup, x.kind, x.spec, x.specNm, x.po, String(x.thk), String(x.wdt)].some((v) => String(v || '').toLowerCase().includes(Q));
  // 입고 예정 한 조각의 자리: 포스코 공정 중(날짜 없음) · 날짜 지남 · 날짜
  const slot = (a) => (a.stage && !a.d && !/출하/.test(a.how) ? 'stg' : a.late ? 'late' : a.d ? 'day' : 'none');   // 12/16: 포스코 공정 중도 인도기한이 있으면 달력에(공정 단계는 왼쪽 목록에 따로)

  function months() {
    const y0 = +O.today.slice(0, 4), m0 = +O.today.slice(5, 7) + (M0 || 0);
    return [0, 1].map((k) => { const d = new Date(Date.UTC(y0, m0 - 1 + k, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 }; });
  }
  function cal(mo, dayT, key) {
    const first = new Date(Date.UTC(mo.y, mo.m - 1, 1)), days = new Date(Date.UTC(mo.y, mo.m, 0)).getUTCDate(), st = (first.getUTCDay() + 6) % 7;
    const mx = Math.max(1, ...Object.values(dayT));
    let h = `<table class="mp-cal xs" data-v3="off"><caption>${mo.y !== +O.today.slice(0, 4) ? mo.y + '년 ' : ''}${mo.m}월 <small>${n0(Object.entries(dayT).filter(([d]) => d.startsWith(`${mo.y}-${String(mo.m).padStart(2, '0')}`)).reduce((a, [, v]) => a + v, 0))}t</small></caption><thead><tr>${WD.split('').map((d, i) => `<th class="${i > 4 ? 'mp-we' : ''}">${d}</th>`).join('')}</tr></thead><tbody><tr>`;
    let i = 0; for (; i < st; i++) h += '<td class="mp-x"></td>';
    for (let d = 1; d <= days; d++, i++) {
      if (i % 7 === 0 && d > 1) h += '</tr><tr>';
      const k = `${mo.y}-${String(mo.m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, v = dayT[k] || 0;
      const a = v ? 0.12 + 0.33 * Math.min(1, v / mx) : 0;
      h += `<td class="${v ? 'mp-has' : ''}${k === O.today ? ' mp-today' : ''}${k < O.today ? ' mp-past' : ''}"${v ? ` data-k="${esc(key)}" data-d="${k}" style="background:rgba(46,109,164,${a.toFixed(2)})" title="${md(k)} 입고 예정 ${n0(v)}t — 누르면 발주 줄"` : ''}><span class="mp-d">${d}</span>${v ? `<span class="mp-v">${n0(v)}</span>` : ''}</td>`;
    }
    while (i % 7) { h += '<td class="mp-x"></td>'; i++; }
    return h + '</tr></tbody></table>';
  }

  function render() {
    const L0 = O.lines.filter(hit);
    const gt = {}; L0.forEach((x) => { const g = gt[x.grp] || (gt[x.grp] = { t: 0, late: 0, mo: 0 }); g.t += x.rem; x.arr.forEach((a) => { if (slot(a) === 'late') g.late += a.t; if (slot(a) === 'day' && a.d.slice(0, 7) === O.today.slice(0, 7)) g.mo += a.t; }); });
    const gs = ORDER.filter((g) => gt[g]).concat(Object.keys(gt).filter((g) => !ORDER.includes(g)));
    if (!G || !gt[G]) G = gs[0];
    $('mp-tabs').innerHTML = gs.map((g) => `<button type="button" class="mp-tab" data-g="${esc(g)}" aria-pressed="${g === G}">${esc(g)}<b>${n0(gt[g].t)}t</b><small>지남 ${n0(gt[g].late)}</small></button>`).join('');
    const L = L0.filter((x) => x.grp === G), MO = months();
    const bySup = {}; L.forEach((x) => { (bySup[x.supNm || x.sup] = bySup[x.supNm || x.sup] || []).push(x); });
    const sups = Object.entries(bySup).sort((a, b) => b[1].reduce((s, x) => s + x.rem, 0) - a[1].reduce((s, x) => s + x.rem, 0));
    const g = gt[G] || { t: 0, late: 0, mo: 0 };
    $('mp-sum').innerHTML = `<b class="mp-g">${esc(G)}</b> 미입고 <b>${n0(g.t)}t</b> · 업체 ${sups.length}곳 · 이번 달 입고 예정 <b>${n0(g.mo)}t</b> · <span class="mp-late">날짜 지남 <b>${n0(g.late)}t</b></span>
      <span class="mp-nav"><button type="button" class="mp-btn" id="mp-prev" aria-label="앞 달">◀</button> ${MO[0].m}월 · ${MO[1].m}월 <button type="button" class="mp-btn" id="mp-next" aria-label="다음 달">▶</button></span>`;
    $('mp-list').innerHTML = sups.map(([sn, xs]) => {
      const t = xs.reduce((a, x) => a + x.rem, 0), dayT = {}, late = {}, stg = {};
      xs.forEach((x) => x.arr.forEach((a) => {
        const s = slot(a);
        if (a.stage && !/출하/.test(a.how)) stg[a.stage] = (stg[a.stage] || 0) + a.t;
        if (s === 'stg') { /* 날짜 없는 포스코 공정 중 — 왼쪽 목록에만 */ }
        else if (s === 'late') late[kindOf(x)] = (late[kindOf(x)] || 0) + a.t;
        else if (s === 'day') dayT[a.d] = (dayT[a.d] || 0) + a.t;
        else late['날짜 없음'] = (late['날짜 없음'] || 0) + a.t;
      }));
      const lt = Object.values(late).reduce((a, b) => a + b, 0), st = Object.values(stg).reduce((a, b) => a + b, 0);
      const it = {}; xs.forEach((x) => { const k = `${kindOf(x)}|${specOf(x)}|${size(x)}`; it[k] = (it[k] || 0) + x.rem; });
      const its = Object.entries(it).sort((a, b) => b[1] - a[1]);
      const side = (st ? `<div class="mp-box mp-pipe"><h4>포스코 공정 단계 <small>(달력 = 인도기한)</small></h4>${Object.entries(stg).sort((a, b) => STG.indexOf(a[0]) - STG.indexOf(b[0])).map(([k, v]) => `<button type="button" class="mp-ln" data-k="${esc(sn)}" data-s="stg|${esc(k)}"><span>${esc(k)}</span><b>${n0(v)}t</b></button>`).join('')}</div>` : '')
        + (lt ? `<div class="mp-box mp-late"><h4>날짜 지남 <small>(납기 · 예정일 지남)</small></h4>${Object.entries(late).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<button type="button" class="mp-ln" data-k="${esc(sn)}" data-s="late|${esc(k)}"><span>${esc(k)}</span><b>${n0(v)}t</b></button>`).join('')}</div>` : '')
        + (!st && !lt ? '<div class="mp-box mp-ok">날짜 지남 없음</div>' : '');
      return `<section class="mp-sup" data-sup="${esc(sn)}"><div class="mp-sh"><span class="mp-n">${esc(sn)}</span><span>미입고 <b>${n0(t)}t</b></span>${lt ? `<span class="mp-late">날짜 지남 <b>${n0(lt)}t</b></span>` : ''}${st ? `<span class="mp-pos">포스코 공정 중 <b>${n0(st)}t</b></span>` : ''}<span class="mp-m">${xs.length}줄 · 강종 ${new Set(xs.map(kindOf)).size}</span></div>
        <div class="mp-row"><div class="mp-side">${side}</div><div class="mp-cals">${MO.map((mo) => cal(mo, dayT, sn)).join('')}</div>
        <div class="mp-box mp-sz"><h4>강종 · 두께 × 폭 <small>(톤 큰 순)</small></h4><table class="mp-it xs" data-v3="off"><thead><tr><th>강종 · 규격</th><th>두께 × 폭</th><th>톤</th></tr></thead><tbody>${its.slice(0, 8).map(([k, v]) => { const [kd, sp, z] = k.split('|'); return `<tr><td>${esc(kd)}${sp ? ` <small>${esc(sp)}</small>` : ''}</td><td>${esc(z)}</td><td><b>${n0(v)}</b></td></tr>`; }).join('')}</tbody></table>
        <button type="button" class="mp-more" data-all="${esc(sn)}">${its.length > 8 ? `외 ${its.length - 8}종 · ` : ''}전체 새 창으로 ↗</button></div></div></section>`;
    }).join('') || '<p class="mp-none">해당 없음</p>';
    $('mp-prev').onclick = () => { M0 = (M0 || 0) - 1; render(); };
    $('mp-next').onclick = () => { M0 = (M0 || 0) + 1; render(); };
  }

  function detail(sn, sel) {
    const xs = O.lines.filter((x) => x.grp === G && (x.supNm || x.sup) === sn && hit(x)), rows = [];
    const [kind, val] = sel.split(/\|(.*)/s);
    xs.forEach((x) => x.arr.forEach((a) => {
      const s = slot(a);
      if (kind === 'day' && s === 'day' && a.d === val) rows.push([x, a]);
      else if (kind === 'wk' && s === 'day' && a.d >= val && a.d < addD(val, 7)) rows.push([x, a]);
      else if (kind === 'aft' && s === 'day' && a.d >= val) rows.push([x, a]);
      else if (val === '*' && kind === 'stg' && s === 'stg') rows.push([x, a]);
      else if (val === '*' && kind === 'late' && (s === 'late' || s === 'none' || (s === 'day' && a.d < weeks()[0]))) rows.push([x, a]);
      else if (kind === 'stg' && a.stage === val && !/출하/.test(a.how)) rows.push([x, a]);
      else if (kind === 'late' && (s === 'late' || s === 'none') && (val === '날짜 없음' ? s === 'none' : kindOf(x) === val && s === 'late')) rows.push([x, a]);
    }));
    rows.sort((p, q) => q[1].t - p[1].t);
    const title = val === '*' ? (kind === 'stg' ? '포스코 공정 중 전체' : '날짜 지남 전체') : kind === 'wk' ? `${md(val)}주 입고 예정` : kind === 'aft' ? `${md(val)} 이후 입고 예정` : kind === 'day' ? `${md(val)} 입고 예정` : kind === 'stg' ? `포스코 ${val}` : val === '날짜 없음' ? '날짜 없음' : `날짜 지남 · ${val}`;
    return win(`${sn} · ${title}`, `${rows.length}줄 · ${n0(rows.reduce((s, r) => s + r[1].t, 0))}t`, `<table><thead><tr><th>톤</th><th>입고 예정</th><th>근거</th><th>강종 · 규격</th><th>두께 × 폭</th><th>발주번호</th><th>발주일</th><th>발주 납기</th><th>발주량</th><th>입고</th><th>선박</th></tr></thead><tbody>
      ${rows.map(([x, a]) => `<tr><td><b>${(+a.t).toFixed(1)}</b></td><td${a.late ? ' class="mp-late"' : ''}>${a.d ? md(a.d) : '-'}${a.late ? ' 지남' : ''}</td><td>${esc(a.how)}</td><td>${esc(kindOf(x))}${specOf(x) ? ` <small>${esc(specOf(x))}</small>` : ''}</td><td>${esc(size(x))}</td><td>${esc(x.po)}</td><td>${x.ordDt ? md(x.ordDt) : '-'}</td><td>${x.due ? md(x.due) : '-'}</td><td>${(+x.ordT).toFixed(1)}</td><td>${(+x.gotT).toFixed(1)}</td><td>${esc(a.ship || '-')}</td></tr>`).join('')}</tbody></table>`);
  }
  function sizes(sn) {   // 12/16 사용자 '강종 두께 폭을 펼치면 쭉 내려가게 하는 게 말이 되나 — 새 창으로': 강종(묶음) → 규격 · 두께 × 폭
    const xs = O.lines.filter((x) => x.grp === G && (x.supNm || x.sup) === sn && hit(x)), K = {};
    xs.forEach((x) => { const k = K[kindOf(x)] || (K[kindOf(x)] = { t: 0, r: {} }); k.t += x.rem; const r = `${specOf(x)}|${size(x)}`; const q = k.r[r] || (k.r[r] = { t: 0, n: 0, late: 0 }); q.t += x.rem; q.n += 1; x.arr.forEach((a) => { if (slot(a) === 'late' || slot(a) === 'none') q.late += a.t; }); });
    const tot = xs.reduce((a, x) => a + x.rem, 0);
    return win(`${sn} · 강종 · 두께 × 폭`, `${G} · 미입고 ${n0(tot)}t · 강종 ${Object.keys(K).length} · ${Object.values(K).reduce((a, k) => a + Object.keys(k.r).length, 0)}종`, `<table><thead><tr><th>강종</th><th>규격</th><th>두께 × 폭</th><th>미입고(t)</th><th>날짜 지남(t)</th><th>발주 줄</th></tr></thead><tbody>${Object.entries(K).sort((a, b) => b[1].t - a[1].t).map(([kd, k]) => `<tr class="g"><th colspan="3">${esc(kd)}</th><td><b>${n0(k.t)}</b></td><td></td><td></td></tr>` + Object.entries(k.r).sort((a, b) => b[1].t - a[1].t).map(([r, q]) => { const [sp, z] = r.split('|'); return `<tr><td></td><td>${esc(sp || '-')}</td><td>${esc(z)}</td><td><b>${n0(q.t)}</b></td><td class="${q.late >= 0.5 ? 'l' : ''}">${q.late >= 0.5 ? n0(q.late) : ''}</td><td>${q.n}</td></tr>`; }).join('')).join('')}</tbody></table>`);
  }
  function win(title, sub, body) {   // 새 창(같은 창 이름 = 다시 누르면 그 창에 바꿔 씀)
    const w = window.open('', 'mp-win', 'width=1180,height=820,scrollbars=yes,resizable=yes');
    if (!w) { alert('팝업이 막혔습니다 — 주소창 오른쪽에서 이 사이트 팝업을 허용해 주세요'); return; }
    w.document.open();
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      body{margin:0;padding:14px 18px;font-family:Pretendard,'Malgun Gothic',sans-serif;color:#1b2430;background:#fff}
      h1{font-size:18px;margin:0 0 2px} p{margin:0 0 10px;color:#5b6676;font-size:13.5px}
      table{border-collapse:collapse;width:100%;font-size:13.5px;font-variant-numeric:tabular-nums}
      th,td{border-bottom:1px solid #e6e9ee;padding:4px 8px;text-align:center;white-space:nowrap}
      thead th{position:sticky;top:0;background:#1b3f5f;color:#fff;font-weight:700}
      tr.g th,tr.g td{background:#eef2f7;font-weight:800;text-align:center;border-top:2px solid #c9d2de}
      td small{color:#8a93a3;margin-left:4px} .l,.mp-late{color:#b03a2e;font-weight:700}
    </style></head><body><h1>${esc(title)}</h1><p>${esc(sub)} · 자료 ${esc(O.asOf)}</p>${body}</body></html>`);
    w.document.close(); w.focus();
  }

  $('mp-tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-g]'); if (!b) return; G = b.dataset.g; OPEN = null; render(); window.scrollTo(0, 0); });
  $('mp-list').addEventListener('click', (e) => {
    const m = e.target.closest('button[data-all]'); if (m) { sizes(m.dataset.all); return; }
    const c = e.target.closest('td[data-d]'); if (c) { detail(c.dataset.k, 'day|' + c.dataset.d); return; }
    const l = e.target.closest('button[data-s]'); if (l) detail(l.dataset.k, l.dataset.s);
  });
  let qt = 0; $('mp-q').addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { Q = $('mp-q').value.trim().toLowerCase(); OPEN = null; render(); }, 200); });

  async function open(pw) {
    try {
      const env = await GP.latest('mat_progress.enc.json'); if (!env) throw new Error('자료 없음');
      O = await GP.decryptJSON(env, pw); try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
    } catch (e) { $('mp-form').hidden = false; $('mp-lock').querySelector('h2').textContent = '분석 암호'; $('mp-lmsg').textContent = String(e.message || e).includes('자료') ? '자료를 못 찾았습니다' : '암호가 맞지 않습니다'; return; }
    $('mp-lock').hidden = true; $('mp-main').hidden = false;
    $('mp-meta').textContent = `자료 ${O.asOf} · ${md(O.from)} 이후 발주 중 아직 안 들어온 소재 · 오늘 ${md(O.today)}`;
    render();
  }
  $('mp-form').addEventListener('submit', (e) => { e.preventDefault(); open($('mp-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) open(s); else { $('mp-form').hidden = false; $('mp-lock').querySelector('h2').textContent = '분석 암호'; }
})();
