/* 소재 진행상황(12/16 사용자 '10월부터 발주한 것 중 아직 안 들어온 것 — 언제쯤 입고 예정인지 그룹별 캘린더, 어느 업체 · 사이즈 · 강종까지, 한 화면에').
   자료 = published/mat_progress.enc.json(gadong-plan tools/mat_progress.py): 발주 줄마다 남은 양 · 입고 예정(운송 중 예정일 · 선박 / 발주 납기) · 지연 여부.
   화면 = 그룹 카드(누르면 그 그룹만) → 표: 그룹 → 업체(누르면 강종 · 사이즈 펼침) × 주(월~일), 맨 앞 '지연'(예정일 · 납기 지남). 칸을 누르면 그 칸의 발주 줄. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const ORDER = ['도금수출', '도금국내', '자동차강판', '자가재', '컬러건재', '건재수출', '가전내수', '가전수출', '수요개발', '기타(계약 부서 없음)'];   // 도금 → 자가재 → 컬러(다른 화면 그룹 순서)
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (Math.abs(v) < 0.5 ? '' : Math.round(v).toLocaleString('ko-KR'));
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const addD = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const monday = (d) => addD(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
  let O = null, G = '전체', OPEN = new Set(), Q = '', SELC = null;

  function cols() {
    const t = O.today, w0 = monday(t);
    let last = w0;
    O.lines.forEach((x) => x.arr.forEach((a) => { if (a.d && a.d >= t && a.d > last) last = a.d; }));
    const W = []; for (let w = w0; w <= monday(last) && W.length < 20; w = addD(w, 7)) W.push(w);
    return [{ k: 'late', h: '지연', s: '예정 · 납기 지남' }, ...W.map((w, i) => ({ k: w, h: i === 0 ? '이번 주' : i === 1 ? '다음 주' : md(w) + '~', s: `${md(w)}~${md(addD(w, 6))}` })), { k: 'none', h: '납기 없음', s: '날짜 미정' }];
  }
  const colOf = (a) => (!a.d ? 'none' : a.late ? 'late' : monday(a.d));
  const label = (x) => `${x.specNm || x.spec || '-'}${x.pdt ? ` (${x.pdt})` : ''}`;
  const size = (x) => `${x.thk != null ? (+x.thk).toFixed(2) : '-'} × ${x.wdt != null ? Math.round(x.wdt) : '-'}`;
  const hit = (x) => !Q || [x.sup, x.spec, x.specNm, x.pdt, x.po, String(x.thk), String(x.wdt)].some((v) => String(v || '').toLowerCase().includes(Q));

  function render() {
    const C = cols(), ck = C.map((c) => c.k);
    const L = O.lines.filter((x) => (G === '전체' || x.grp === G) && hit(x));
    // 그룹 카드
    const byG = {}; O.lines.forEach((x) => { const g = byG[x.grp] || (byG[x.grp] = { t: 0, late: 0, wk: 0 }); g.t += x.rem; x.arr.forEach((a) => { if (a.late) g.late += a.t; if (colOf(a) === C[1].k) g.wk += a.t; }); });
    const all = Object.values(byG).reduce((s, g) => ({ t: s.t + g.t, late: s.late + g.late, wk: s.wk + g.wk }), { t: 0, late: 0, wk: 0 });
    const gs = ORDER.filter((g) => byG[g]).concat(Object.keys(byG).filter((g) => !ORDER.includes(g)));
    $('mp-cards').innerHTML = [['전체', all], ...gs.map((g) => [g, byG[g]])].map(([g, v]) => `<button type="button" class="mp-card" data-g="${esc(g)}" aria-pressed="${g === G}"><div class="g">${esc(g)}</div><div class="t">${n0(v.t) || 0}t</div><div class="s">지연 <b class="late">${n0(v.late) || 0}t</b> · 이번 주 ${n0(v.wk) || 0}t</div></button>`).join('');
    // 표: 그룹 → 업체 → 강종 · 사이즈
    const tree = {};
    L.forEach((x) => {
      const g = tree[x.grp] || (tree[x.grp] = { v: {}, t: 0, s: {} }), s = g.s[x.sup] || (g.s[x.sup] = { v: {}, t: 0, p: {} });
      const p = s.p[label(x)] || (s.p[label(x)] = { v: {}, t: 0, i: {} });
      const ik = size(x), it = p.i[ik] || (p.i[ik] = { v: {}, t: 0, size: ik, thk: +x.thk || 0, wdt: +x.wdt || 0 });
      x.arr.forEach((a) => { const c = colOf(a); [g, s, p, it].forEach((o) => { o.v[c] = (o.v[c] || 0) + a.t; o.t += a.t; }); });
    });
    const cell = (o, key) => ck.map((c) => `<td class="c${c === 'late' && o.v[c] ? ' late' : ''}${SELC === key + '§' + c ? ' on' : ''}" data-k="${esc(key)}" data-c="${c}">${n0(o.v[c] || 0)}</td>`).join('') + `<td class="tot">${n0(o.t)}</td>`;
    let body = '', nItems = 0;
    ORDER.filter((g) => tree[g]).concat(Object.keys(tree).filter((g) => !ORDER.includes(g))).forEach((gn) => {
      const g = tree[gn];
      body += `<tr class="g"><td class="nm">${esc(gn)} <small style="font-weight:500;color:#5b6676">업체 ${Object.keys(g.s).length}곳</small></td>${cell(g, gn)}</tr>`;
      Object.entries(g.s).sort((a, b) => b[1].t - a[1].t).forEach(([sn, s]) => {
        const k = gn + '|' + sn, op = OPEN.has(k) || !!Q;
        body += `<tr class="s${op ? ' open' : ''}" data-open="${esc(k)}"><td class="nm">업체 ${esc(sn)} <small style="font-weight:500;color:#5b6676">강종 ${Object.keys(s.p).length}</small></td>${cell(s, k)}</tr>`;
        if (op) Object.entries(s.p).sort((a, b) => b[1].t - a[1].t).forEach(([pn, p]) => {   // 업체 → 강종(규격) → 두께 × 폭
          const kp = k + '|' + pn, opp = OPEN.has(kp) || !!Q, sz = Object.values(p.i);
          const th = sz.map((z) => z.thk).filter(Boolean), wd = sz.map((z) => z.wdt).filter(Boolean);
          const rng = th.length ? `${Math.min(...th).toFixed(2)}~${Math.max(...th).toFixed(2)} × ${Math.min(...wd)}~${Math.max(...wd)}` : '';
          body += `<tr class="p s${opp ? ' open' : ''}" data-open="${esc(kp)}"><td class="nm">${esc(pn)} <small style="font-weight:500;color:#5b6676">${sz.length}사이즈${sz.length > 1 ? ' · ' + rng : ' · ' + esc(sz[0].size)}</small></td>${cell(p, kp)}</tr>`;
          if (opp) sz.sort((a, b) => b.thk - a.thk || b.wdt - a.wdt || b.t - a.t).forEach((it) => { nItems++; body += `<tr class="i"><td class="nm"><b>${esc(it.size)}</b></td>${cell(it, kp + '|' + it.size)}</tr>`; });
        });
      });
    });
    $('mp-t').innerHTML = `<thead><tr><th class="nm">그룹 → 업체 → 강종(규격) · 두께 × 폭</th>${C.map((c) => `<th class="${c.k === 'late' ? 'late' : c.k === C[1].k ? 'now' : ''}">${esc(c.h)}<small>${esc(c.s)}</small></th>`).join('')}<th>미입고 계</th></tr></thead><tbody>${body || `<tr><td colspan="${C.length + 2}">해당 없음</td></tr>`}</tbody>`;
    $('mp-cnt').textContent = `${L.length}줄 · ${n0(L.reduce((s, x) => s + x.rem, 0)) || 0}t`;
    window.__MP = tree;
  }

  function detail(key, c) {
    const C = cols(), col = C.find((x) => x.k === c);
    const [gn, sn, lab, sz] = key.split('|');
    const L = O.lines.filter((x) => x.grp === gn && (!sn || x.sup === sn) && (!lab || label(x) === lab) && (!sz || size(x) === sz) && hit(x));
    const rows = []; L.forEach((x) => x.arr.forEach((a) => { if (colOf(a) === c) rows.push([x, a]); }));
    rows.sort((p, q) => String(p[1].d || '').localeCompare(String(q[1].d || '')) || q[1].t - p[1].t);
    $('mp-det').hidden = false;
    $('mp-det').innerHTML = `<h3>${esc(gn)}${sn ? ' · 업체 ' + esc(sn) : ''}${lab ? ' · ' + esc(lab) + ' ' + esc(sz) : ''} — ${esc(col ? col.h + ' (' + col.s + ')' : c)} · ${rows.length}줄 · ${n0(rows.reduce((s, r) => s + r[1].t, 0)) || 0}t</h3>
      <div style="overflow:auto"><table class="mp"><thead><tr><th>입고 예정</th><th>근거</th><th>톤</th><th>업체</th><th>강종(규격)</th><th>두께 × 폭</th><th>발주번호</th><th>발주일</th><th>발주 납기</th><th>발주량</th><th>입고</th><th>선박</th></tr></thead><tbody>${rows.map(([x, a]) => `<tr><td${a.late ? ' style="color:#c0392b;font-weight:700"' : ''}>${a.d ? md(a.d) : '-'}${a.late ? ' 지연' : ''}</td><td>${esc(a.how)}</td><td><b>${(+a.t).toFixed(1)}</b></td><td>${esc(x.sup)}</td><td>${esc(label(x))}</td><td>${esc(size(x))}</td><td>${esc(x.po)}</td><td>${x.ordDt ? md(x.ordDt) : '-'}</td><td>${x.due ? md(x.due) : '-'}</td><td>${(+x.ordT).toFixed(1)}</td><td>${(+x.gotT).toFixed(1)}</td><td>${esc(a.ship || '-')}</td></tr>`).join('')}</tbody></table></div>`;
    $('mp-det').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  $('mp-cards').addEventListener('click', (e) => { const b = e.target.closest('button[data-g]'); if (!b) return; G = b.dataset.g; SELC = null; $('mp-det').hidden = true; render(); });
  $('mp-t').addEventListener('click', (e) => {
    const c = e.target.closest('td.c');
    if (c) { SELC = c.dataset.k + '§' + c.dataset.c; render(); detail(c.dataset.k, c.dataset.c); return; }
    const r = e.target.closest('tr[data-open]'); if (!r) return;
    const k = r.dataset.open; if (OPEN.has(k)) OPEN.delete(k); else OPEN.add(k); render();
  });
  $('mp-open').addEventListener('click', () => { O.lines.forEach((x) => OPEN.add(x.grp + '|' + x.sup)); render(); });
  $('mp-close').addEventListener('click', () => { OPEN.clear(); render(); });
  let qt = 0; $('mp-q').addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { Q = $('mp-q').value.trim().toLowerCase(); render(); }, 150); });

  async function open(pw) {
    try {
      const env = await GP.latest('mat_progress.enc.json'); if (!env) throw new Error('자료 없음');
      O = await GP.decryptJSON(env, pw); try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
    } catch (e) { $('mp-form').hidden = false; $('mp-lock').querySelector('h2').textContent = '분석 암호'; $('mp-lmsg').textContent = String(e.message || e).includes('자료') ? '자료를 못 찾았습니다' : '암호가 맞지 않습니다'; return; }
    $('mp-lock').hidden = true; $('mp-main').hidden = false;
    $('mp-meta').textContent = `자료 ${O.asOf} · ${md(O.from)} 이후 발주 · 오늘 ${md(O.today)}`;
    $('mp-note').innerHTML = '<b>남은 양</b> = 발주량 − 실입고(입고 원장 · 코일 입고). <b>입고 예정</b> = 운송 중이면 예정일(선박), 나머지는 발주 납기 — 예정일 · 납기가 오늘 전인데 안 들어왔으면 <b style="color:#c0392b">지연</b>. 발주 종결된 줄 · 자사(도금 → 컬러 자가재) 발주는 뺌. 업체는 발주 업체 부호. 칸을 누르면 그 칸의 발주 줄, 업체 줄을 누르면 강종 · 사이즈가 펼쳐짐.';
    render();
  }
  $('mp-form').addEventListener('submit', (e) => { e.preventDefault(); open($('mp-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) open(s); else { $('mp-form').hidden = false; $('mp-lock').querySelector('h2').textContent = '분석 암호'; }
})();
