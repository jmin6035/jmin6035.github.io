/* 판생 주문 · 소재(12/11 사용자 '실제 주문서를 날짜별로 · 소재 발주된 것은 입고 예상일에 · 소재 진행 · 소재만 발주된 것은 보통 품명 · 납기가 그 달 아닌 것도 · 전부 그룹별로').
   자료 = published/pan_lay.enc.json(tools/pan_lay.py — 계산은 그쪽, 여기는 그리기만). 양식은 선행관리 '종합' 시트의 가동 띠(날짜 가로 · 그룹 세로, 왼쪽 이름 칸 고정)와 주문 시트(주문 한 줄에 한 줄).
   표 셋: 1 그룹별 채움(얼마나 찼나) → 2 날짜별(어느 날) → 3 내역(무엇). 그룹 줄 순서는 납기 우선(수출 → 도금판매 → 자동차 → 자가재) */
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR'), n1 = (v) => (v >= 100 ? n0(v) : (Math.round(v * 10) / 10).toLocaleString('ko-KR'));
  const WD = '일월화수목금토', md = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : ''), dow = (s) => new Date(`${s}T00:00:00`).getDay();
  const GRP = { 도금: ['도금수출', '도금판매', '자동차 수출', '자동차 내수', '자가재'], 컬러: ['건재수출', '가전수출', '가전내수', '수요개발', '컬러건재'] };
  const gname = (g) => (g === '주문재' || g === '계획재' ? '컬러건재' : g);      /* 그룹은 판매그룹 합 단위(화면 규칙 10) */
  const FAMS = ['AZ', 'AL', 'MAC', 'AL-STS'];
  let P, IX, st = { ym: '', plant: '도금', split: 'fam', grp: '도금수출', sub: '', day: '' };
  const M = () => P.months.find((m) => m.ym === st.ym);
  const mon = () => +st.ym.slice(5, 7);
  const rowsOf = () => M().rows.filter((r) => r[IX.plant] === st.plant);
  const whenList = (rows) => {
    const y = +st.ym.slice(0, 4), m = mon(), nd = new Date(y, m, 0).getDate();
    const days = [...Array(nd)].map((_, i) => `${st.ym}-${String(i + 1).padStart(2, '0')}`);
    const non = [...new Set(rows.map((r) => r[IX.when]).filter((w) => !/^\d{4}-/.test(w)))];
    const pre = non.filter((w) => w.startsWith('필요일이')), post = ['월 이후', '입고 예상일 없음', '필요일 없음', '소재 발주 전'].flatMap((k) => non.filter((w) => w.endsWith(k) || w === k));
    return { pre, days, post, all: [...pre, ...post, ...days], seq: [...pre, ...days, ...post] };
  };
  const wl = (w) => (/^\d{4}-/.test(w) ? `${md(w)}(${WD[dow(w)]})` : w);
  const subKey = (r) => (st.plant === '도금' && st.split === 'fam' ? r[IX.fam] : P.kinds[r[IX.kind]]);
  const subList = (rows) => (st.plant === '도금' && st.split === 'fam' ? FAMS.filter((f) => rows.some((r) => r[IX.fam] === f)) : P.kinds.filter((k, i) => rows.some((r) => r[IX.kind] === i)));
  const subHtml = (s) => (st.plant === '도금' && st.split === 'fam' ? esc(s) : `<i class="lay-kd k${P.kinds.indexOf(s)}"></i>${esc(s)}`);
  const seg = (id, items, cur) => `<span class="lay-seg" id="${id}">${items.map(([v, t]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</span>`;

  function fillHtml() {
    const F = M().fill.filter((f) => f.plant === st.plant), g = {};
    for (const f of F) { const k = gname(f.grp), e = g[k] = g[k] || { grp: k, target: 0, a: 0, b: 0, dup: 0, sum: 0 }; for (const x of ['target', 'a', 'b', 'dup', 'sum']) e[x] += f[x]; }
    const L = GRP[st.plant].filter((k) => g[k]).map((k) => g[k]), T = { grp: '계', target: 0, a: 0, b: 0, dup: 0, sum: 0 };
    for (const r of L) for (const x of ['target', 'a', 'b', 'dup', 'sum']) T[x] += r[x];
    const bar = (r) => { if (!(r.target > 0)) return ''; const a = Math.min(100, 100 * r.a / r.target), b = Math.min(100 - a, 100 * (r.sum - r.a) / r.target), p = Math.round(100 * r.sum / r.target);
      return `<span class="lay-bar" role="img" aria-label="채움 ${p}%"><i class="a" style="width:${a}%"></i><i class="b" style="left:${a}%;width:${b}%"></i></span><span class="lay-pct${p > 100 ? ' over' : ''}">${p}%</span>`; };
    const line = (r, c) => `<tr class="${c}" data-g="${esc(r.grp)}"><td class="nm">${esc(r.grp)}</td><td>${n0(r.target)}</td><td>${n0(r.a)}</td><td>${n0(r.b)}</td><td>${n0(r.dup)}</td><td><b>${n0(r.sum)}</b></td><td>${bar(r)}</td></tr>`;
    return `<div class="xw"><table class="x lay-fill"><thead><tr><th>그룹</th><th>판생 생산량</th><th>① ${mon()}월 납기 주문</th><th>② ${mon()}월 도착 소재</th><th>②중 ①과 겹침</th><th>계</th><th>채움</th></tr></thead><tbody>${
      L.map((r) => line(r, r.grp === st.grp ? 'pick' : '')).join('')}${line(T, 'tot')}</tbody></table></div>
      <p class="lay-lgd"><span><i class="lay-kd k0"></i>① 납기 주문</span><span><i class="lay-kd kb"></i>② 도착 소재(①에 없는 양)</span><span>막대 끝 = 판생 생산량 · 단위 톤</span></p>`;
  }

  function bandHtml(rows, W) {
    const cell = {}, tot = {};      /* 그룹|줄|날 → 톤 */
    for (const r of rows) { const g = gname(r[IX.grp]), s = subKey(r), w = r[IX.when], t = r[IX.t];
      for (const k of [`${g}|${s}|${w}`, `${g}||${w}`, `||${w}`, `${g}|${s}|`, `${g}||`, '||']) cell[k] = (cell[k] || 0) + t;
      if (r[IX.off]) { tot[w] = (tot[w] || 0) + t; tot[''] = (tot[''] || 0) + t; } }
    const heat = (t) => (t >= 3000 ? ' h4' : t >= 1000 ? ' h3' : t >= 200 ? ' h2' : ' h1');
    const td = (g, s, w, cls) => { const t = cell[`${g}|${s}|${w}`] || 0, we = /^\d{4}-/.test(w) && [0, 6].includes(dow(w)), bk = !/^\d{4}-/.test(w);
      const sel = st.day === w && (st.grp === g || (!g && !st.grp)) && (st.sub || '') === s;
      return `<td class="d${bk ? ' bk' : ''}${w === W.days[0] ? ' d1' : ''}${we ? ' we' : ''}${t >= 0.05 ? heat(t) : ''}${sel ? ' sel' : ''}${cls || ''}" data-g="${esc(g)}" data-s="${esc(s)}" data-w="${esc(w)}"${t >= 0.05 ? ` tabindex="0" role="button" title="${esc(g || '전체')} ${esc(s)} ${esc(wl(w))} ${n1(t)}t"` : ''}>${t >= 0.05 ? n1(t) : ''}</td>`; };
    const head = `<tr><th class="sg" rowspan="2">그룹</th><th class="ss" rowspan="2">${st.plant === '도금' && st.split === 'fam' ? '강종' : '구분'}</th><th class="st" rowspan="2">계</th>${
      [...W.pre, ...W.post].map((w) => `<th class="bk" rowspan="2">${esc(w)}</th>`).join('')}${W.days.map((d, i) => `<th class="${[0, 6].includes(dow(d)) ? 'we' : ''}${i === 0 ? ' d1' : ''}">${+d.slice(8)}</th>`).join('')}</tr>
      <tr>${W.days.map((d, i) => `<th class="${[0, 6].includes(dow(d)) ? 'we' : ''}${i === 0 ? ' d1' : ''}">${WD[dow(d)]}</th>`).join('')}</tr>`;
    let body = '';
    for (const g of GRP[st.plant]) { const gr = rows.filter((r) => gname(r[IX.grp]) === g); if (!gr.length) continue;
      const subs = subList(gr), pk = st.grp === g;
      if (!pk) { body += `<tr class="gt"><td class="sg" data-g="${esc(g)}">${esc(g)}</td><td class="ss">계</td><td class="st">${n0(cell[`${g}||`] || 0)}</td>${W.all.map((w) => td(g, '', w)).join('')}</tr>`; continue; }
      subs.forEach((s, i) => { body += `<tr class="${!st.sub || st.sub === s ? 'pick' : ''}">${i === 0 ? `<td class="sg pick" rowspan="${subs.length + 1}" data-g="${esc(g)}">${esc(g)}</td>` : ''}<td class="ss">${subHtml(s)}</td><td class="st">${n0(cell[`${g}|${s}|`] || 0)}</td>${W.all.map((w) => td(g, s, w)).join('')}</tr>`; });
      body += `<tr class="gt${!st.sub ? ' pick' : ''}"><td class="ss">${esc(g)} 계</td><td class="st">${n0(cell[`${g}||`] || 0)}</td>${W.all.map((w) => td(g, '', w)).join('')}</tr>`; }
    body += `<tr class="all"><td class="sg" colspan="2" data-g="">계</td><td class="st">${n0(cell['||'] || 0)}</td>${W.all.map((w) => td('', '', w)).join('')}</tr>`;
    if (tot[''] >= 0.05) body += `<tr class="offr"><td class="sg" colspan="2">납기 ${mon()}월 아님</td><td class="st">${n0(tot[''])}</td>${W.all.map((w) => `<td class="${!/^\d{4}-/.test(w) ? 'bk' : ''}${w === W.days[0] ? ' d1' : ''}">${tot[w] >= 0.05 ? n1(tot[w]) : ''}</td>`).join('')}</tr>`;
    return `<div class="lay-band-w"><table class="lay-band${st.plant === '도금' && st.split === 'fam' ? '' : ' kd'}"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }

  function detailHtml(rows, W) {
    const sp = (s) => { const p = String(s).replace('(소재)', '').split('×'); return [parseFloat(p[0]) || 0, parseFloat(p[1]) || 0]; };
    const a = rows.filter((r) => (!st.grp || gname(r[IX.grp]) === st.grp) && (!st.sub || subKey(r) === st.sub) && (!st.day || r[IX.when] === st.day))
      .sort((x, y) => W.seq.indexOf(x[IX.when]) - W.seq.indexOf(y[IX.when]) || GRP[st.plant].indexOf(gname(x[IX.grp])) - GRP[st.plant].indexOf(gname(y[IX.grp])) || sp(y[IX.spec])[0] - sp(x[IX.spec])[0] || sp(y[IX.spec])[1] - sp(x[IX.spec])[1] || x[IX.kind] - y[IX.kind]);   /* 날 안에서는 두께 → 폭 내림차순(화면 규칙 29) */
    const tot = a.reduce((s, r) => s + r[IX.t], 0), off = a.filter((r) => r[IX.off]).reduce((s, r) => s + r[IX.t], 0), cc = st.plant === '컬러';
    const hd = `<div class="lay-dh"><b>${esc(st.grp || '전체 그룹')}${st.sub ? ` · ${esc(st.sub)}` : ''} · ${st.day ? esc(wl(st.day)) : '전체 날짜'}</b><span>${a.length}줄 · ${n0(tot)}t${off >= 0.5 ? ` · 납기 ${mon()}월 아님 ${n0(off)}t` : ''}</span>${st.day || st.sub ? '<span class="lay-seg"><button type="button" id="lay-all">그룹 전체 보기</button></span>' : ''}</div>`;
    if (!a.length) return `${hd}<p class="lay-none">깔린 주문 · 소재 없음</p>`;
    const showG = !st.grp, cols = ['구분', ...(showG ? ['그룹'] : []), cc ? '품명' : '강종', '두께×폭', ...(cc ? ['top color'] : []), '용도', '향', '납기', '필요일', '소재 진행', '계약번호', '톤'];
    let h = '', i = 0;
    while (i < a.length) { let j = i; while (j < a.length && a[j][IX.when] === a[i][IX.when]) j++;
      h += `<tr class="day"><td colspan="${cols.length}">${esc(wl(a[i][IX.when]))} · ${j - i}줄 · ${n0(a.slice(i, j).reduce((s, r) => s + r[IX.t], 0))}t</td></tr>`;
      for (let k = i; k < j; k++) { const r = a[k];
        h += `<tr><td class="nw"><i class="lay-kd k${r[IX.kind]}"></i>${esc(P.kinds[r[IX.kind]])}</td>${showG ? `<td class="nw">${esc(gname(r[IX.grp]))}</td>` : ''}`
          + (cc ? `<td><b>${esc(r[IX.pdt])}</b>${r[IX.usual] ? `<small>${esc(r[IX.usual])}</small>` : ''}</td>` : `<td class="nw"><span class="lay-fam">${esc(r[IX.fam])}</span>${r[IX.pdt] ? ` ${esc(r[IX.pdt])}` : ''}</td>`)
          + `<td class="nw">${esc(r[IX.spec])}</td>${cc ? `<td>${esc(r[IX.top])}</td>` : ''}<td>${esc(r[IX.use])}</td><td>${esc(r[IX.hyang])}</td>`
          + `<td class="nw">${esc(md(r[IX.due]) || '없음')}${r[IX.off] ? `<span class="off">${esc(r[IX.off])}</span>` : ''}</td><td class="nw">${esc(md(r[IX.need]))}</td><td class="mt">${esc(r[IX.mat])}</td><td class="nw">${esc(r[IX.con])}</td><td class="n">${n1(r[IX.t])}</td></tr>`; }
      i = j; }
    return `${hd}<div class="lay-dt-w"><table class="x lay-dt"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${h}</tbody></table></div>`;
  }

  function draw() {
    if (!GRP[st.plant].includes(st.grp) && st.grp !== '') st.grp = GRP[st.plant][0];
    const rows = rowsOf(), W = whenList(rows), F = M().fill.filter((f) => f.plant === st.plant);
    const tg = F.reduce((s, f) => s + f.target, 0), sm = F.reduce((s, f) => s + f.sum, 0), off = rows.filter((r) => r[IX.off]).reduce((s, r) => s + r[IX.t], 0);
    const nopo = rows.filter((r) => r[IX.kind] === 5).reduce((s, r) => s + r[IX.t], 0), ronly = rows.filter((r) => r[IX.kind] === 4).reduce((s, r) => s + r[IX.t], 0);
    const y = scrollY;
    document.getElementById('ct-main').innerHTML = `
      <div class="xl-top"><div class="lay-hd"><div><h1>주문 · 소재</h1><p class="lead">${mon()}월 납기 주문과 ${mon()}월 도착 소재, 그룹 · 날짜</p></div>
        <div class="lay-ctl">${seg('lay-ym', P.months.map((m) => [m.ym, `${+m.ym.slice(5, 7)}월`]), st.ym)}${seg('lay-plant', [['도금', '도금'], ['컬러', '컬러']], st.plant)}${st.plant === '도금' ? seg('lay-split', [['fam', '강종으로'], ['kind', '소재 구분으로']], st.split) : ''}
          <span class="lay-asof">주문 ${esc(P.asOf.orders)} · 소재 발주 ${esc(P.asOf.po)}</span></div></div>
        <div class="counts"><div><span>판생 ${mon()}월 생산량</span><b>${n0(tg)}t</b></div><div class="on"><span>깔린 주문 · 소재(채움 ${tg > 0 ? Math.round(100 * sm / tg) : 0}%)</span><b>${n0(sm)}t</b></div><div><span>소재만 발주(주문서 전)</span><b>${n0(ronly)}t</b></div><div><span>소재 발주 전</span><b>${n0(nopo)}t</b></div><div><span>납기 ${mon()}월 아님</span><b>${n0(off)}t</b></div></div></div>
      <section class="xl" id="s1"><div class="hd"><span class="no">1</span><h2>그룹별 채움</h2></div>${fillHtml()}</section>
      <section class="xl" id="s2"><div class="hd"><span class="no">2</span><h2>날짜별 주문 · 소재</h2></div>${bandHtml(rows, W)}
        <p class="lay-lgd">${P.kinds.map((k, i) => `<span><i class="lay-kd k${i}"></i>${esc(k)}</span>`).join('')}</p>
        <p class="lay-lgd"><span>깐 날짜 = 소재가 전달 안에 들어오는 주문서는 필요일, 이 달에 들어오는 소재는 발주 인도기한 날 · 그룹 이름을 누르면 ${st.plant === '도금' && st.split === 'fam' ? '강종' : '구분'} 줄이 펴짐 · 단위 톤</span></p></section>
      <section class="xl" id="s3"><div class="hd"><span class="no">3</span><h2>주문 · 소재 내역</h2></div>${detailHtml(rows, W)}</section>`;
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { f(b.dataset.v); draw(); })); };
    on('lay-ym', (v) => { st.ym = v; st.day = ''; st.sub = ''; }); on('lay-plant', (v) => { st.plant = v; st.grp = GRP[v][0]; st.day = ''; st.sub = ''; }); on('lay-split', (v) => { st.split = v; st.sub = ''; st.day = ''; });
    document.querySelectorAll('.lay-fill tbody tr[data-g]').forEach((t) => { if (t.dataset.g !== '계') t.addEventListener('click', () => { st.grp = t.dataset.g; st.sub = ''; st.day = ''; draw(); }); });
    document.querySelectorAll('.lay-band td.sg[data-g]').forEach((t) => t.addEventListener('click', () => { st.grp = t.dataset.g; st.sub = ''; st.day = ''; draw(); }));
    document.querySelectorAll('.lay-band td.d').forEach((t) => t.addEventListener('click', () => { if (!t.textContent) return; st.grp = t.dataset.g; st.sub = t.dataset.s; st.day = t.dataset.w; draw(); }));
    const all = document.getElementById('lay-all'); if (all) all.addEventListener('click', () => { st.sub = ''; st.day = ''; draw(); });
    document.querySelectorAll('.lay-band td.d[tabindex], .lay-band td.sg[data-g]').forEach((t) => { if (!t.hasAttribute('tabindex')) t.tabIndex = 0; t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); } }); });
    scrollTo(0, y);
  }

  CT.boot(['pan_lay.enc.json'], (D) => { P = D.pan_lay; if (!P || !P.months || !P.months.length) { document.getElementById('ct-main').innerHTML = '<p class="lay-none">자료 없음</p>'; return; }
    IX = {}; P.cols.forEach((c, i) => { IX[c] = i; }); if (!st.ym) st.ym = P.months[0].ym; draw(); });
})();
