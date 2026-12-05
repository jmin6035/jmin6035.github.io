/* 세부판매계획(12/5 사용자 '세부판매계획 따로 빼라, 도금 · 컬러 동시에 · 포트별 출하 · 최대 입항일 −1~−N일 안에만 생산'):
   수출 판매계획(지역 × 강종)을 포트 비율로 나누고, 포트별 입항일과 부서|강종 최대 재고 일수로 생산 가능 기간을 보여 줌.
   자료 = published/pan_sale.enc.json(gadong-plan/tools/pan_sale.py). 생산 날짜를 까는 것은 엔진(작업 규칙) — 이 화면은 기간까지. */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const t0 = (v) => (v == null || Math.abs(v) < 0.5 ? '–' : Math.round(v).toLocaleString('ko-KR'));
  const ML = (k) => `${+k.slice(5)}월`;
  let S, side = 'cg'; const OPEN = new Set();
  try { side = localStorage.getItem('pan-sale-side') || 'cg'; } catch (e) { /* 무시 */ }
  /* 입항 a~b일, 최대 재고 N일 → 그 달 생산 가능 기간 = 입항 −N일 ~ 입항 −1일 */
  const win = (m, a, b, N) => {
    const [y, mo] = m.split('-').map(Number), d = (x) => new Date(y, mo - 1, x), f = (x) => `${x.getMonth() + 1}/${x.getDate()}`;
    const s = d(a), e = d(b); s.setDate(s.getDate() - N); e.setDate(e.getDate() - 1); return `${f(s)}~${f(e)}`;
  };
  function table(G) {
    const M = S.months, cur = M[0];
    let h = `<div class="xw"><table class="x"><thead><tr><th rowspan="2">지역 · 강종 · 포트</th><th rowspan="2">지역 안 비율</th>`
      + `<th colspan="${M.length}">판매계획(t)</th><th rowspan="2">입항일<small>근거</small></th><th colspan="3">${ML(cur)} 입항 톤</th>`
      + `<th rowspan="2">${ML(cur)} 생산 가능 기간<small>입항 −최대 재고 일수 ~ −1일</small></th><th rowspan="2">최대 재고<small>일</small></th></tr><tr>`
      + M.map((m) => `<th>${ML(m)}</th>`).join('') + '<th>상순</th><th>중순</th><th>하순</th></tr></thead><tbody>';
    const T = M.map(() => 0);
    const GG = [...G].sort((a, b) => (b.plan[cur] || 0) - (a.plan[cur] || 0) || (b.plan[M[1]] || 0) - (a.plan[M[1]] || 0));
    for (const g of GG) {
      const key = g.reg + '|' + g.grade, op = OPEN.has(key);
      const tot = g.ports.reduce((a, p) => a + p.share, 0) || 1;
      const ban = [0, 0, 0];
      for (const p of g.ports) { const b = (p.arr && p.arr.ban) || [1 / 3, 1 / 3, 1 / 3]; b.forEach((x, i) => { ban[i] += (p.t[cur] || 0) * x; }); }
      M.forEach((m, i) => { T[i] += g.plan[m] || 0; });
      h += `<tr class="rg" data-k="${esc(key)}" style="cursor:pointer"><td class="pt">${op ? '▾' : '▸'} ${esc(g.reg)}${g.grade ? ' · ' + esc(g.grade) : ''}${g.fb ? `<small>${esc(g.fb)}</small>` : ''}</td><td></td>`
        + M.map((m) => `<td class="num">${t0(g.plan[m])}</td>`).join('') + '<td></td>' + ban.map((x) => `<td class="num">${t0(x)}</td>`).join('') + `<td></td><td class="num">${g.N}</td></tr>`;
      const big = g.ports.filter((p) => p.share / tot >= 0.05), small = g.ports.filter((p) => p.share / tot < 0.05);
      const row = (p) => {
        const a = p.arr, b = (a && a.ban) || null, sh = p.share / tot;
        const arr = a ? `${a.a === a.b ? a.a + '일' : a.a + '~' + a.b + '일'}<small>${esc(a.src)}${a.n ? ' ' + a.n + '척' : ''}</small>` : '<span class="no-arr">입항 자료 없음</span>';
        const bt = b ? b.map((x) => (p.t[cur] || 0) * x) : [null, null, null];
        return `<tr><td class="pt">${esc(p.port)}</td><td class="num">${Math.round(sh * 100)}%</td>` + M.map((m) => `<td class="num">${t0(p.t[m])}</td>`).join('')
          + `<td>${arr}</td>` + bt.map((x) => `<td class="num">${x == null ? '–' : t0(x)}</td>`).join('')
          + `<td class="win">${a && (p.t[cur] || 0) >= 0.5 ? win(cur, a.a, a.b, g.N) : '–'}</td><td></td></tr>`;
      };
      if (!op) continue;
      h += big.map(row).join('');
      if (small.length) {
        const ts = M.map((m) => small.reduce((x, p) => x + (p.t[m] || 0), 0));
        h += `<tr class="more"><td class="pt">그 밖 ${small.length}곳<small>${esc(small.map((p) => p.port).join(' · '))}</small></td><td class="num">${Math.round(small.reduce((x, p) => x + p.share, 0) / tot * 100)}%</td>`
          + ts.map((x) => `<td class="num">${t0(x)}</td>`).join('') + '<td colspan="6"></td></tr>';
      }
    }
    h += `<tr class="grp"><td class="pt"><b>${side === 'cg' ? '도금수출' : '컬러수출'} 계</b></td><td></td>` + T.map((x) => `<td class="num"><b>${t0(x)}</b></td>`).join('') + '<td colspan="6"></td></tr>';
    return h + '</tbody></table></div>';
  }
  function draw() {
    const G = S[side] || [], src = S.src || {};
    const cur = S.months[0], tot = G.reduce((a, g) => a + (g.plan[cur] || 0), 0);
    const ports = G.reduce((a, g) => a + g.ports.length, 0), noArr = G.reduce((a, g) => a + g.ports.filter((p) => !p.arr).reduce((x, p) => x + (p.t[cur] || 0), 0), 0);
    $('ct-main').innerHTML = `<section class="xl-top"><h1>세부판매계획</h1>`
      + `<p class="lead">수출 판매계획을 포트별로 나누고, 포트 입항일에서 최대 재고 일수 안에만 생산하도록 생산 가능 기간을 보여 줍니다. 날짜는 엔진이 작업 규칙에 맞게 그 기간 안에 깝니다.</p>`
      + `<div class="sw" role="group" aria-label="도금 · 컬러"><button type="button" data-s="cg" aria-pressed="${side === 'cg'}">도금수출</button><button type="button" data-s="cc" aria-pressed="${side === 'cc'}">컬러수출</button></div>`
      + `<div class="counts" style="margin-top:var(--space-md)"><div><span>${ML(cur)} 수출 판매계획</span><b>${t0(tot)}t</b></div><div><span>포트</span><b>${ports}곳</b></div><div><span>${ML(cur)} 입항 자료 없는 톤</span><b>${t0(noArr)}t</b></div></div></section>`
      + `<section class="xl"><div class="hd"><h2>${side === 'cg' ? '도금수출' : '컬러수출'} 포트별 판매 · 생산 가능 기간</h2></div>`
      + `<p class="sub">지역 줄을 누르면 포트가 펼쳐집니다 · 판매계획: ${esc(side === 'cg' ? src.cgPlan : src.ccPlan)} · 포트 비율: ${esc(side === 'cg' ? src.cgShare : src.ccShare)} · 입항일: ${esc(src.arr)}</p>`
      + table(G) + '</section>';
    document.querySelectorAll('tr.rg').forEach((r) => { r.onclick = () => { const k = r.dataset.k; if (OPEN.has(k)) OPEN.delete(k); else OPEN.add(k); const y = scrollY; draw(); scrollTo(0, y); }; });
    document.querySelectorAll('.sw button').forEach((b) => { b.onclick = () => { side = b.dataset.s; try { localStorage.setItem('pan-sale-side', side); } catch (e) { /* 무시 */ } draw(); }; });
  }
  CT.boot(['pan_sale.enc.json'], (D) => { S = D.pan_sale; if (!S) { $('ct-main').innerHTML = '<p>자료 없음</p>'; return; } draw(); });
})();
