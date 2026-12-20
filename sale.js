/* 세부판매계획(12/5 사용자 '세부판매계획 따로 빼라, 도금 · 컬러 동시에 · 포트별 출하 · 최대 입항일 −1~−N일 안에만 생산'
   · '세부판매계획 시트랑 똑같이 · 판생 사이트처럼'): 시트 「세부판매계획」 5. 도금수출그룹과 같은 줄 순서
   (강종 블록 MAC → AZ → 일반 AL, 블록 안 지역은 시트 순서, 블록 끝에 강종 계), 달은 가로. 지역 줄 밑에 포트 줄.
   포트 톤 = 지역 판매계획 × 포트 비율, 생산 가능 기간 = 입항 −최대 재고 일수 ~ 입항 −1일.
   자료 = published/pan_sale.enc.json(gadong-plan/tools/pan_sale.py). 날짜를 까는 것은 엔진(작업 규칙). */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const t0 = (v) => (v == null || Math.abs(v) < 0.5 ? '–' : Math.round(v).toLocaleString('ko-KR'));
  const ML = (k) => `${+k.slice(5)}월`;
  const REG = ['중국', '유럽', '북미', '서남아', '중남미', '중동', '일본', '동남아', '대양주', '아프리카', '기타', '그 밖'];
  const GRADE = [['MAC', 'MAC'], ['AZ', 'A Z'], ['AL', '일반 AL']];
  const SHUT = new Set();   // 접은 지역
  let PMX = 1, BMX = 1;   /* 12/20 사용자 '해당 표 자체를 바꾸라고': 표 칸 안 막대(판매계획 = 가장 큰 지역 달 대비) · 생산 상중하순 칸 진하기(가장 큰 지역 순 대비) */
  const GM = {}, pb = (v, mx) => (v >= 0.5 ? ` style="--w:${Math.min(100, v / (mx || 1) * 100).toFixed(1)}%"` : '');   // 막대 = 지역 줄은 같은 강종 안 가장 큰 칸, 포트 줄은 같은 지역 안 가장 큰 칸 대비
  const hb = (v) => (v >= 0.5 ? ` style="--h:${Math.min(1, v / BMX).toFixed(2)}"` : '');
  let S;
  const win = (m, a, b, N) => {
    const [y, mo] = m.split('-').map(Number), d = (x) => new Date(y, mo - 1, x), f = (x) => `${x.getMonth() + 1}/${x.getDate()}`;
    const s = d(a), e = d(b); s.setDate(s.getDate() - N); e.setDate(e.getDate() - 1); return `${f(s)}~${f(e)}`;
  };
  const asof = (v) => { const d = new Date(v); return isNaN(d) ? String(v || '') : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const ri = (r) => { const i = REG.indexOf(r); return i < 0 ? 99 : i; };
  /* 12/6 사용자 '12월 입항 톤이 아니라 12월 생산 상중하순으로': 포트마다 달 톤을 그 달 생산 가능 기간(입항 −N일 ~ −1일)에 날짜마다 고르게 펴고, 첫 달(12월)에 드는 날만 상순(1~10일) · 중순(11~20일) · 하순(21일~)으로 셈 — 1월 입항분을 12월에 만드는 것도 들어감. 입항 자료 없는 포트는 뺌 */
  const prod = (p, N) => { const out = [0, 0, 0], a = p.arr, cur = S.months[0]; if (!a) return null; const [cy, cm] = cur.split('-').map(Number);
    for (const m of S.months) { const t = p.t[m] || 0; if (t < 0.5) continue; const [y, mo] = m.split('-').map(Number), s = new Date(y, mo - 1, a.a), e = new Date(y, mo - 1, a.b); s.setDate(s.getDate() - N); e.setDate(e.getDate() - 1);
      const n = Math.round((e - s) / 864e5) + 1; if (n < 1) continue; for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) if (d.getFullYear() === cy && d.getMonth() === cm - 1) out[d.getDate() <= 10 ? 0 : d.getDate() <= 20 ? 1 : 2] += t / n; }
    return out; };
  const NC = () => 3 + S.months.length * 2 + 3 + 1;   // 칸 수(구분 · 비율 · 입항 · 달 톤 · 순 3 · 달 기간 · 최대 재고)

  function head() {
    const M = S.months, cur = M[0];
    return `<thead><tr><th rowspan="2" class="sp-c0">구분</th><th rowspan="2">포트<br>비율</th><th colspan="${M.length}">판매계획(톤)</th>`
      + `<th rowspan="2">입항일</th><th colspan="3">${ML(cur)} 생산 톤<small>생산 가능 기간에 고르게</small></th><th colspan="${M.length}">생산 가능 기간<small>입항 −최대 재고 일수 ~ −1일</small></th><th rowspan="2">최대<br>재고<small>일</small></th></tr><tr>`
      + M.map((m) => `<th>${ML(m)}</th>`).join('') + '<th>상순</th><th>중순</th><th>하순</th>' + M.map((m) => `<th>${ML(m)}</th>`).join('') + '</tr></thead>';
  }
  /* 지역 1줄 + 포트 줄 */
  function region(side, g) {
    const M = S.months, cur = M[0], key = side + '|' + g.reg + '|' + g.grade, shut = SHUT.has(key);
    const tot = g.ports.reduce((a, p) => a + p.share, 0) || 1;
    const ban = [0, 0, 0];
    for (const p of g.ports) { const b = prod(p, g.N); if (b) b.forEach((x, i) => { ban[i] += x; }); }
    let h = `<tr class="sp-rg" data-k="${esc(key)}"><td class="sp-c0"${g.fb ? ` title="포트 비율: ${esc(g.fb)}"` : ''}><span class="sp-tg">${shut ? '▸' : '▾'}</span>${esc(g.reg)}<em>${g.ports.length}곳</em>${g.fb ? '<sup class="sp-fb">*</sup>' : ''}</td><td></td>`
      + M.map((m) => `<td class="sp-n sp-pb"${pb(g.plan[m] || 0, GM[side + '|' + g.grade])}>${t0(g.plan[m])}</td>`).join('') + '<td></td>' + ban.map((x) => `<td class="sp-n sp-hb"${hb(x)}>${t0(x)}</td>`).join('')
      + M.map(() => '<td></td>').join('') + `<td class="sp-n">${g.N}</td></tr>`;
    if (shut) return h;
    const PM = Math.max(1, ...g.ports.flatMap((p) => M.map((m) => p.t[m] || 0)));
    const big = g.ports.filter((p) => p.share / tot >= 0.05).sort((a, b) => b.share - a.share), small = g.ports.filter((p) => p.share / tot < 0.05);
    for (const p of big) {
      const a = p.arr, bt = prod(p, g.N);
      const arr = a ? `${a.a === a.b ? a.a + '일' : a.a + '~' + a.b + '일'} <em>${esc(a.src)}${a.n ? ' ' + a.n + '척' : ''}</em>` : '<span class="sp-na">자료 없음</span>';
      h += `<tr class="sp-po"><td class="sp-c0">${esc(p.port)}</td><td class="sp-n">${Math.round(p.share / tot * 100)}%</td>` + M.map((m) => `<td class="sp-n sp-pb po"${pb(p.t[m] || 0, PM)}>${t0(p.t[m])}</td>`).join('')
        + `<td${a ? '' : ' class="sp-nac"'}>${arr}</td>` + [0, 1, 2].map((i) => `<td class="sp-n sp-hb"${bt ? hb(bt[i]) : ''}>${bt ? t0(bt[i]) : '–'}</td>`).join('')
        + M.map((m) => `<td class="sp-w">${a && (p.t[m] || 0) >= 0.5 ? win(m, a.a, a.b, g.N) : '–'}</td>`).join('') + '<td></td></tr>';
    }
    if (small.length) {
      const ts = M.map((m) => small.reduce((x, p) => x + (p.t[m] || 0), 0));
      h += `<tr class="sp-po sp-mo"><td class="sp-c0" title="${esc(small.map((p) => p.port).join(', '))}">그 밖 ${small.length}곳 <em>5% 미만</em></td><td class="sp-n">${Math.round(small.reduce((x, p) => x + p.share, 0) / tot * 100)}%</td>`
        + ts.map((x) => `<td class="sp-n">${t0(x)}</td>`).join('') + `<td colspan="${4 + M.length + 1}"></td></tr>`;
    }
    return h;
  }
  const sumRow = (cls, label, G) => {
    const M = S.months, cur = M[0], ban = [0, 0, 0];
    for (const g of G) for (const p of g.ports) { const b = prod(p, g.N); if (b) b.forEach((x, i) => { ban[i] += x; }); }
    return `<tr class="${cls}"><td class="sp-c0">${esc(label)}</td><td></td>` + M.map((m) => `<td class="sp-n">${t0(G.reduce((a, g) => a + (g.plan[m] || 0), 0))}</td>`).join('')
      + '<td></td>' + ban.map((x) => `<td class="sp-n">${t0(x)}</td>`).join('') + `<td colspan="${S.months.length + 1}"></td></tr>`;
  };
  function block(side) {
    const G = S[side] || [], dept = side === 'cg' ? '도금수출' : '컬러수출', src = S.src || {};
    const cur = S.months[0], noArr = G.reduce((a, g) => a + g.ports.filter((p) => !p.arr).reduce((x, p) => x + (p.t[cur] || 0), 0), 0);
    let body = '';
    if (side === 'cg') {
      for (const [k, lab] of GRADE) {
        const GG = G.filter((g) => g.grade === k).sort((a, b) => ri(a.reg) - ri(b.reg));
        if (!GG.length) continue;
        body += `<tr class="sp-gr"><td class="sp-c0" colspan="${NC()}">${esc(lab)}</td></tr>` + GG.map((g) => region(side, g)).join('') + sumRow('sp-st', `${lab} 계`, GG);
      }
    } else {
      body += G.slice().sort((a, b) => ri(a.reg) - ri(b.reg)).map((g) => region(side, g)).join('');
    }
    body += sumRow('sp-tt', `${dept} 계`, G);
    const why = side === 'cg' ? `판매계획 ${src.cgPlan || ''} · 포트 비율 ${src.cgShare || ''}` : `판매계획 ${src.ccPlan || ''} · 포트 비율 ${src.ccShare || ''}`;
    return `<section class="sp-sb"><div class="sp-sh"><h2>${dept}</h2><span>${ML(cur)} ${t0(G.reduce((a, g) => a + (g.plan[cur] || 0), 0))}톤 · 포트 ${G.reduce((a, g) => a + g.ports.length, 0)}곳`
      + `${noArr >= 0.5 ? ` · <b>입항 자료 없음 ${t0(noArr)}톤</b>` : ''}</span></div>`
      + `<div class="sp-xw"><table class="xs">${head()}<tbody>${body}</tbody></table></div><p class="sp-src">${esc(why)} · 입항일 ${esc(src.arr || '')}</p></section>`;
  }
  function draw() {
    const y = scrollY, sc = (window.UI && UI.scope && UI.scope()) || 'all';   // 머리 '전체 · 도금 · 컬러'
    $('ct-main').innerHTML = `<div class="sp-tb"><span title="지역 줄을 누르면 포트를 접고 폅니다">기준 ${esc(asof(S.asOf))}</span><button type="button" id="fold">${SHUT.size ? '포트 모두 펴기' : '포트 모두 접기'}</button></div>` + (sc === 'C' ? '' : block('cg')) + (sc === 'G' ? '' : block('cc'));
    document.querySelectorAll('tr.sp-rg').forEach((r) => { r.onclick = () => { const k = r.dataset.k; if (SHUT.has(k)) SHUT.delete(k); else SHUT.add(k); draw(); }; });
    $('fold').onclick = () => {
      if (SHUT.size) SHUT.clear(); else for (const s of ['cg', 'cc']) for (const g of S[s] || []) SHUT.add(s + '|' + g.reg + '|' + g.grade);
      draw();
    };
    scrollTo(0, y);
  }
  CT.boot(['pan_sale.enc.json'], (D) => { S = D.pan_sale; if (!S) { $('ct-main').innerHTML = '<p>자료 없음</p>'; return; }
    PMX = 0; BMX = 0; for (const k of ['cg', 'cc']) for (const g of S[k] || []) { for (const m of S.months) { PMX = Math.max(PMX, g.plan[m] || 0); GM[k + '|' + g.grade] = Math.max(GM[k + '|' + g.grade] || 1, g.plan[m] || 0); } const bn = [0, 0, 0]; for (const p of g.ports) { const b = prod(p, g.N); if (b) b.forEach((x, i2) => { bn[i2] += x; }); } BMX = Math.max(BMX, ...bn); }
    /* 12/6 사용자 '들어올 때부터 전부 펼치기' — 처음 접던 것(검수 0000 어긋남 2) 되돌림 */
    draw(); if (window.UI && UI.onScope) UI.onScope(() => draw()); });
})();
