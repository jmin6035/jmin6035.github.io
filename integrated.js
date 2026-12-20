/* 4분기 통합 가동계획: published/integrated.enc.json(분석 암호, tools/integrated_web.py)
   ① 재고·소재 추이 표 ② 일별 가동(달력 표) ③ 일별 배치 기준 ④ 주간 재계획 ⑤ 더 필요한 데이터  (안 비교 secRec 는 V1 확정 뒤 화면에서 뺌, 함수는 남김)
   V1 = 자가재 컬러 계획에서 계산, V2 = 자가재계획 유지, V3 = V1 + M/C 2회 추가 허용. 컬러 계획은 공통. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (Math.round(v * 10) / 10).toFixed(1));
  const k1 = (v) => (v == null || isNaN(v) ? '-' : (Math.round(v / 100) / 10).toFixed(1));
  const kt = (v) => k1(v) + '천t';
  const pc = (v) => (v == null ? '-' : Math.round(v * 100) + '%');
  const md = (s) => { const p = String(s).slice(-5).split('-'); return `${+p[0]}/${+p[1]}`; };
  const SER = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'];
  const CG = ['계획재', '주문재', '건재수출', '가전수출', '가전내수', '수요개발'];
  const PC = ['도금국내', '도금수출', '자동차내수', '자동차수출', '자가재'];
  const FAM = { AL: '--s1', 'AL-LG': '--s1', 'AL-STS': '--s1', AZ: '--s2', MAC: '--s3' };
  let MONTHS = ['2026-10', '2026-11', '2026-12'];   // 11/9: 열 때 자료(컬러·도금 일별)의 달로 바꿈: 이 값은 자료 없을 때만
  const VN = { V1: '기준 계획', V2: '비교안(자가재계획)', V3: '비교안(M/C 2회 추가)' };
  const GN = new Proxy({ C수출: '컬러 수출·가전' }, { get: (o, k) => o[k] || UI.grp(k) });   // 그룹 이름 = 전 화면 공통(UI.grp)
  let O = null, V = 'V3', mon = null, sel = null;   // 11/9: mon = 열 때 이번 달
  const inS = (p) => !window.UI || UI.inScope(p);                 // 보기 전환(전체/도금/컬러)
  const plOf = (k) => (/^(C|컬러)/.test(k) ? 'C' : /^(G|FH)/.test(k) ? 'G' : 'GC');
  const niceStep = (raw) => UI.niceStep(raw);                 // 눈금 간격 = 전 화면 공통(1·2·5 × 10^k)
  function legend(items) {
    return `<div class="legend">${items.map((s) => `<span><i class="${s.box ? 'box' : ''} ${s.dash ? 'dash' : ''}" style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  }
  function lineChart(el, { x, series, unit = 't', fmt = n0, H = 220, W = 560, refs = [], tipExtra }) {
    W = Math.max(340, el.clientWidth || W);                   // 화면 폭 그대로(글자가 줄어들지 않게)
    const L = 50, R = 74, T = 12, B = 24;
    const vals = series.flatMap((s) => s.v.filter((v) => v != null)).concat(refs.map((r) => r.v));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
    if (Math.min(...vals) >= 0) lo = Math.max(0, lo);
    const step = niceStep((hi - lo) / 4); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const X = (i) => L + (i * (W - L - R)) / Math.max(1, x.length - 1);
    const Y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
    let g = '';
    for (let v = lo; v <= hi + 1e-9; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="13" fill="var(--ink-3)">${fmt(v)}</text>`;
    if (lo < 0) g += `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--ink-3)" stroke-width="1"/>`;
    x.forEach((d, i) => { if (/-01$|-15$/.test(d) || i === 0) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="13" fill="var(--ink-3)">${esc(md(d))}</text>`; });
    refs.forEach((r) => {
      g += `<line x1="${L}" x2="${W - R}" y1="${Y(r.v)}" y2="${Y(r.v)}" stroke="var(--ink-2)" stroke-width="1.2" stroke-dasharray="6 4"/>`;
      g += `<text x="${L + 4}" y="${Y(r.v) - 5}" font-size="13" fill="var(--ink-2)">${esc(r.name)} ${fmt(r.v)}</text>`;
    });
    const ends = series.map((s, k) => ({ k, y: Y(s.v[s.v.length - 1]) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
    series.forEach((s, k) => {
      let d = '';
      s.v.forEach((v, i) => { d += `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; });
      g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      const j = s.v.length - 1;
      g += `<circle cx="${X(j)}" cy="${Y(s.v[j])}" r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`;
      g += `<text x="${X(j) + 8}" y="${ends.find((e) => e.k === k).y + 4}" font-size="13" font-weight="600" fill="var(--ink)">${esc(s.name)} ${fmt(s.v[j])}</text>`;
      if (s.markMin) {
        let k = 0; s.v.forEach((v, i) => { if (v < s.v[k]) k = i; });
        if (s.v[k] < 0) g += `<circle cx="${X(k)}" cy="${Y(s.v[k])}" r="4.5" fill="var(--bad)" stroke="var(--surface)" stroke-width="2"/><text x="${X(k)}" y="${Y(s.v[k]) + 17}" text-anchor="middle" font-size="13" font-weight="700" fill="var(--bad)">${md(x[k])} ${fmt(s.v[k])}t</text>`;
      }
    });
    g += `<line class="xh" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--ink-3)" stroke-dasharray="3 3" visibility="hidden"/>`;
    const w = (W - L - R) / Math.max(1, x.length - 1);
    x.forEach((_, i) => { g += `<rect class="hb" data-i="${i}" x="${X(i) - w / 2}" y="${T}" width="${w}" height="${H - T - B}" fill="transparent"/>`; });
    el.innerHTML = legend(series.map((s) => ({ name: s.name, color: s.color }))) + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.name).join(', '))}">${g}</svg><div class="tip"></div>`;
    const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), xh = svg.querySelector('.xh');
    svg.querySelectorAll('.hb').forEach((b) => {
      b.addEventListener('mousemove', () => {
        const i = +b.dataset.i, r = svg.getBoundingClientRect();
        xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.setAttribute('visibility', 'visible');
        tip.innerHTML = `<div class="muted">${md(x[i])}</div>` + series.map((s) => `<div><span class="sw" style="background:${s.color}"></span>${esc(s.name)} <b>${fmt(s.v[i])}</b> ${unit}</div>`).join('') + (tipExtra ? tipExtra(i) : '');
        tip.style.display = 'block';
        tip.style.left = Math.max(0, Math.min((X(i) / W) * r.width + 12, r.width - tip.offsetWidth - 4)) + 'px'; tip.style.top = '28px';
      });
      b.addEventListener('mouseleave', () => { tip.style.display = 'none'; xh.setAttribute('visibility', 'hidden'); });
    });
  }


  const card = (id, num, title, sm, body) => `<section class="card" id="${id}"><h2><span class="n">${num}</span> ${esc(title)} ${sm ? `<small>${esc(sm)}</small>` : ''}</h2>${body}</section>`;
  const vlist = () => Object.keys(O.variants);

  // ---------- ① 결론 ----------
  function secRec() {
    const C = O.cmp, vs = vlist(), rec = O.rec;
    const best = (f, lowGood = true) => { const xs = vs.map((v) => f(C[v])); const b = lowGood ? Math.min(...xs) : Math.max(...xs); return (v) => f(C[v]) === b; };
    const rows = [
      ['자가재 10/11/12월', (c) => c.self.map(k1).join(' / ') + '천t', null, 'GC'],
      ['컬러 AZ 소재 부족일', (c) => (c.azNegDays ? `<span class="neg">${c.azNegDays}일 (최대 ${n0(-c.azMin)}t)</span>` : '없음'), best((c) => c.azNegDays), 'C'],
      ['AZ 자가재 재고 최고', (c) => n0(c.azMax) + 't', best((c) => c.azMax), 'GC'],
      ['자가재 평균 재고', (c) => n0(c.selfStockAvg) + 't', best((c) => c.selfStockAvg), 'GC'],
      ['1CGL 월 생산 10/11/12', (c) => c.g1.map(k1).join(' / ') + (Math.min(...c.g1) < 0.7 * Math.max(...c.g1) ? ' <span class="st warn">공백</span>' : ''), best((c) => Math.max(...c.g1) - Math.min(...c.g1)), 'G'],
      ['2CGL 월 생산 10/11/12', (c) => c.g2.map(k1).join(' / '), null, 'G'],
      ['M/C 횟수', (c) => c.mc + '회', null, 'G'],
      ['결품 · 납기 지연(톤·일)', (c) => `${n0(c.short)}t · ${n0(c.lateDue != null ? c.lateDue : c.late)}`, null, 'G'],
    ].filter((r) => inS(r[3]));
    const tb = `<div class="scroll"><table class="t cmp"><thead><tr><th></th>${vs.map((v) => `<th class="${v === rec ? 'rec' : ''}">${esc(VN[v])}${v === rec ? (O.confirmed ? ' ✔' : ' ★추천') : ''}</th>`).join('')}</tr></thead><tbody>${rows.map(([nm, f, b]) => `<tr><td class="l">${nm}</td>${vs.map((v) => `<td class="${v === rec ? 'rec' : ''} ${b && b(v) ? 'best' : ''}">${f(C[v])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const x = O.variants[vs[0]].self.AZ.map((r) => '2026-' + r[0]);
    const col = { V1: 'var(--s1)', V2: 'var(--s2)', V3: 'var(--s3)' };
    return { html: card('s-rec', '①', O.confirmed ? `기준 계획 ${O.confirmed}` : '결론', O.confirmed ? '2026-10-07 확정 · V2·V3 비교안은 정리함' : '', `<p class="lead">★ ${esc(O.recWhy)}</p>${tb}${vs.length > 1 ? '<p class="small">초록 = 그 지표에서 가장 좋은 안. 컬러 계획·판매·월 물량 기준은 세 안 공통이고, 다른 것은 자가재 납기(V2 월말 / V1·V3 10일 단위)와 M/C 허용 횟수뿐.</p>' : ''}
      ${vs.length > 1 ? '<h3>AZ 자가재 재고: 0 미만 = 컬러 소재 공급 불가일</h3><div class="chart" id="c-az"></div>' : '<p class="small">자가재·구매 소재의 일별 흐름(생산·사용·발주·입고·재고)은 <a href="supply.html">가동 캘린더</a>에서 봅니다.</p>'}`),
      after: () => { if (vs.length > 1) lineChart($('c-az'), { x, W: 1000, H: 240, series: vs.map((v) => ({ name: v, color: col[v], v: O.variants[v].self.AZ.map((r) => r[3]), markMin: v === 'V2' })) }); } };   // 비교안이 하나뿐이면 버전 비교 그래프는 숨김
  }

  // ---------- ② 재고·소재 추이 표 ----------
  let PT = null, PS = null;   // PS = 계획재(planstock.enc.json): 결론 한 줄 · 사양표
  let BASIS = '';                                                     // portal.enc.json(사내 PC 매일 게시): stockTrend = 속보 원천 표 일별 재고(그룹 g:C건재 등) → 아래 그래프·타일에 실제 값으로
  function secStock() {
    const P0 = O.variants[V], W = O.weeks, today = UI.today(O.asOf);   // 공통 기준일(ui/shell.js, 11/8)
    // 2026-10-21 사용자: 재고 추이 = 가동 캘린더와 같은 숫자: 제품 재고는 매일 롤링(portal.stockRoll: 어제 실제 재고 + 아침 재계획 생산 − 계획 출고), 자가재·구매 소재는 계획 그대로
    const SRL = PT && PT.stockRoll, P = SRL ? Object.assign({}, P0, { stockWeek: P0.stockWeek.map((r) => {
      const v = SRL.v && SRL.v[r.k]; if (!v) return r;
      return Object.assign({}, r, { v: W.map((d, i) => { const j = SRL.weeks.indexOf(d); return j >= 0 && v[j] != null ? v[j] : r.v[i]; }), roll: true });
    }) }) : P0;
    const wi = Math.max(0, W.findIndex((d) => d >= today)), last = W.length - 1;
    const st = (r, i) => {                                             // 칸 상태: bad 부족 · warn 목표 90% 미만 · over 상한일수 초과 · ok
      const v = r.v[i];
      if (v < 0 || (r.ss && r.ss[i] && v < r.ss[i])) return 'bad';
      if (r.tgt && v < r.tgt[i] * 0.9) return 'warn';
      const TR = O.tfRules || {}, dy = (TR.days || {})[r.k], tg = (TR.target || {})[r.k];   // 11/9: 과잉 = 상한일수 넘을 때만(다른 화면과 같은 기준): 목표 1.3배였음
      if (r.tgt && v > r.tgt[i] * (dy && tg ? dy / tg : 1.3)) return 'over';
      return 'ok';
    };
    const SN = { ok: '목표 부근', warn: '목표 미만', bad: '부족 위험', over: '상한 초과' };
    const ACT = {}; ((PT && PT.stockTrend) || []).forEach(([d, k, t]) => { const g = k.startsWith('g:') ? k.slice(2) : k === '도금 제품(자가재)' ? '자가재' : null; if (g) (ACT[g] = ACT[g] || []).push([d, t]); });   // 실제 재고(속보 원천 표) 일별
    const dd = (a, b) => (new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5;
    const rows = P.stockWeek.filter((r) => inS(plOf(r.k)) && !/^(FH|컬러 구매)/.test(r.k));   // 구매 소재는 소재 발주 화면
    const selfR = rows.filter((r) => /^자가재 /.test(r.k));             // 자가재 강종 나눔(품명 → 강종)이 실적과 달라 강종별 값이 음수로 나옴(10/30 재검토: AL −4,902t) → 합계 한 장으로
    if (selfR.length > 1) rows.splice(rows.indexOf(selfR[0]), selfR.length, { k: '자가재', v: selfR[0].v.map((_, i) => selfR.reduce((a, r) => a + (r.v[i] || 0), 0)), roll: false, title: selfR.map((r) => `${r.k} ${n0(r.v[wi])}t`).join(' · ') });
    const sv = SRL && SRL.v && SRL.v['G자가재'], sr0 = rows.find((r) => r.k === '자가재');   // 11/8: 자가재도 출발 = 판생 속보 실제(portal.stockRoll: 실제와 계획 차이만큼 옮긴 계획 흐름)
    if (sv && sr0) { sr0.v = W.map((d, i) => { const j = SRL.weeks.indexOf(d); return j >= 0 && sv[j] != null ? sv[j] : sr0.v[i]; }); sr0.roll = true; }
    // ② 추이 그래프(그룹별 작은 그래프, 같은 모양): 선 = 주말 재고, 점선 = 목표, 옅은 띠 = 목표의 90~130%(정상 범위), 붉은 선 = 안전재고
    /* 12/6 사용자 '월별로 · 11월 말일 ~ 해당 월 재고 추이만': 그림 가로축 = 전월 말일 → 이달 말일(날짜 비례) */
    const ymd = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const M0 = ymd(new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, 0)), M1 = ymd(new Date(+today.slice(0, 4), +today.slice(5, 7), 0));
    const inM = (d) => d >= M0 && d <= M1, WI = W.map((d, i) => i).filter((i) => inM(W[i]));
    const mini = (r) => {
      const Wd = 440, H = 175, L = 56, R = 64, T = 20, B = 26, PX = 14;   // 12/6 오른쪽 64 = 월말 톤 자리 · 11/5 사용자 '그래프 튀어나오는데': 위 여유 + 양끝 안쪽 여백 → 값 글자가 칸 밖·축 글자 위로 안 나감
      const i0 = wi, PI = WI.filter((i) => i >= i0), vv = PI.map((i) => r.v[i]);   /* 12/6 검토 D: 지난 주는 실제 선만 — 계획 선은 이번 주부터 */
      const AC = (ACT[r.k] || []).filter(([d]) => inM(d)), TI = WI;
      const hiV = 1.12 * Math.max(...vv, ...AC.map((a) => a[1]), ...(r.tgt ? TI.map((i) => r.tgt[i] * 1.3) : [])), loV = Math.min(0, ...vv);
      const sp = dd(M1, M0) || 1, sc = UI.scale(hiV, loV, 4), XD = (d) => L + PX + (dd(d, M0) / sp) * (Wd - L - R - PX), X = (i) => XD(W[i]), Y = (v) => T + (H - T - B) * (1 - (v - sc.lo) / (sc.hi - sc.lo || 1));
      let g = sc.ticks.map((v) => `<line x1="${L}" x2="${Wd - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--ink-3)">${UI.tick(v, sc.step)}</text>`).join('');
      const EP = (a) => (TI.length ? [[M0, a[TI[0]]], ...TI.map((i) => [W[i], a[i]]), [M1, a[TI[TI.length - 1]]]] : []);   // 목표 · 안전재고 선을 그림 양끝까지(가장 가까운 주 값)
      if (r.tgt && TI.length) { const tp = EP(r.tgt);
        g += `<path d="M${tp.map(([d, t]) => `${XD(d)},${Y(t * 1.3)}`).join('L')}L${tp.map(([d, t]) => `${XD(d)},${Y(t * 0.9)}`).reverse().join('L')}Z" fill="var(--good)" opacity=".1"/>`;
        g += `<polyline points="${tp.map(([d, t]) => `${XD(d)},${Y(t)}`).join(' ')}" fill="none" stroke="var(--ink-2)" stroke-width="1.4" stroke-dasharray="6 4"/>`;
      }
      if (r.ss && r.ss.some((x) => x > 0)) g += `<polyline points="${EP(r.ss).map(([d, t]) => `${XD(d)},${Y(t)}`).join(' ')}" fill="none" stroke="var(--bad)" stroke-width="1" stroke-dasharray="2 3" opacity=".8"/>`;
      if (loV < 0) g += `<line x1="${L}" x2="${Wd - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--ink-3)"/>`;
      if (inM(today)) g += `<line x1="${XD(today)}" x2="${XD(today)}" y1="${T}" y2="${H - B}" stroke="var(--brand-2)" stroke-width="1" opacity=".6"/><text x="${XD(today) + 4}" y="${T - 7}" font-size="11" fill="var(--brand-2)">오늘</text>`;
      const ac = AC.map(([d, t]) => [d, t]);
      const la = ac.length ? ac[ac.length - 1] : null, pp = [...(la ? [[la[0], la[1]]] : []), ...PI.filter((i) => !la || W[i] > la[0]).map((i) => [W[i], r.v[i]])];   // 계획 선은 마지막 실제 값에서 이어짐(공장 그림과 같게)
      if (pp.length > 1) g += `<path class="li" d="M${pp.map(([d, v]) => `${XD(d).toFixed(1)},${Y(v).toFixed(1)}`).join('L')}" fill="none" stroke="var(--brand)" stroke-width="2.4" stroke-linejoin="round"/>`;
      if (ac.length) g += `<polyline points="${ac.map(([d, t]) => `${XD(d).toFixed(1)},${Y(t).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--s3)" stroke-width="2.4" stroke-linejoin="round"/>` + ac.map(([d, t]) => `<circle data-s="a" cx="${XD(d).toFixed(1)}" cy="${Y(t).toFixed(1)}" r="2.2" fill="var(--s3)"><title>실제 ${md(d)} 말 ${n0(t)}t</title></circle>`).join('');
      g += PI.map((i) => { const v = r.v[i], k = st(r, i); return `<circle data-s="p" cx="${X(i)}" cy="${Y(v)}" r="${k === 'ok' ? 2.6 : 3.6}" fill="${k === 'bad' ? 'var(--bad)' : k === 'warn' ? 'var(--warn)' : k === 'over' ? 'var(--ink-3)' : 'var(--s4)'}"><title>${md(W[i])} 주말 ${n0(v)}t${r.tgt ? ` / 목표 ${n0(r.tgt[i])}t` : ''} · ${SN[k]}</title></circle>`; }).join('');
      const dl = []; for (let k = 0; k <= sp; k += 7) { const t = new Date(M0 + 'T00:00:00'); t.setDate(t.getDate() + k); dl.push(ymd(t)); }
      if (dd(M1, dl[dl.length - 1]) >= 5) dl.push(M1); else dl[dl.length - 1] = M1;
      g += dl.map((d) => `<text x="${XD(d)}" y="${H - 7}" text-anchor="middle" font-size="11.5" fill="var(--ink-3)">${md(d)}</text>`).join('');
      const LB = (x, y, t, c = 'var(--ink)') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${c}" stroke="var(--surface)" stroke-width="3.5" paint-order="stroke">${t}</text>`;
      const pe = PI.length ? PI[PI.length - 1] : -1;   /* 12/6 사용자 '월말에 몇 톤인지 그래프에 표시' */
      g += PI.map((i) => (i === pe ? '' : LB(X(i), Math.max(T + 9, Y(r.v[i]) - 8), k1(r.v[i])))).join('');   // 이달 주말 값(천t)
      if (pe >= 0) g += `<text x="${(X(pe) + 7).toFixed(1)}" y="${(Math.min(H - B - 14, Math.max(T + 8, Y(r.v[pe]))) - 4).toFixed(1)}" font-size="12" font-weight="600" fill="var(--brand)" stroke="var(--surface)" stroke-width="4" paint-order="stroke">월말</text><text x="${(X(pe) + 7).toFixed(1)}" y="${(Math.min(H - B - 14, Math.max(T + 8, Y(r.v[pe]))) + 12).toFixed(1)}" font-size="14.5" font-weight="800" fill="var(--brand)" stroke="var(--surface)" stroke-width="4" paint-order="stroke">${n0(r.v[pe])}t</text>`;
      const ss = r.v.map((_, i) => st(r, i)), now = ss[wi], ahead = ['bad', 'warn'].find((k) => ss.slice(wi + 1).includes(k));
      const wk = ahead ? ss.slice(wi + 1).indexOf(ahead) + wi + 1 : -1, pct = (i) => (r.tgt ? ` <small>목표의 ${Math.round(r.v[i] / r.tgt[i] * 100)}%</small>` : '');
      const a = (ACT[r.k] || []).length ? ACT[r.k][ACT[r.k].length - 1] : null;
      return `<div class="st-chart st-${now}"${r.title ? ` title="${esc(r.title)}"` : ''}><div class="st-h"><b>${esc(GN[r.k] || r.k)}</b><span class="st-b">${now === 'ok' ? '정상' : SN[now]}</span></div>
        <div class="st-s st-top"><b class="st-n">${n0(r.v[wi])}t</b><span>${md(W[wi])} 주말${r.tgt ? ` · 목표 ${n0(r.tgt[wi])}t의 ${Math.round(r.v[wi] / r.tgt[wi] * 100)}%` : ''}</span>${a ? `<span>실제 ${md(a[0])} <b>${n0(a[1])}t</b></span>` : ''}</div>
        <svg viewBox="0 0 ${Wd} ${H}" class="cv" role="img" aria-label="${esc(GN[r.k] || r.k)} 주말 재고 추이">${g}</svg>
        ${ahead ? `<div class="st-w st-${ahead}">앞으로 ${SN[ahead]}: ${md(W[wk])} 주 ${n0(r.v[wk])}t</div>` : `<div class="st-w ok">${r.tgt ? '목표 미만 없음' : '부족 없음'}</div>`}</div>`;
    };
    // ② 공장별 전체 재고(2026-10-14 사용자): 도금 = 판매재(국내·수출·자동차) + 자가재, 컬러 = 건재 + 수출: 실제(속보 원천 표, 전월 말부터 일별) vs 계획(주말 예측)
    const AD = {}; ((PT && PT.stockTrend) || []).forEach(([d, k, t]) => { (AD[d] = AD[d] || {})[k] = t; });
    const PLK = { G: { plan: ['G국내', 'G수출', 'G자동차', '자가재 AZ', '자가재 MAC', '자가재 AL'], act: ['g:G국내', 'g:G수출', 'g:G자동차', '도금 제품(자가재)'], nm: '도금 공장', sub: '판매재(국내·수출·자동차) + 자가재' },
      C: { plan: ['C건재', 'C수출'], act: ['g:C건재', 'g:C수출'], nm: '컬러 공장', sub: '건재 + 수출(가전·건재)' } };
    const plant = (pl) => {
      const K = PLK[pl], SW = {}; P.stockWeek.forEach((r) => { SW[r.k] = r.v; });
      if (pl === 'G' && sr0 && sr0.roll) { SW['자가재 AZ'] = sr0.v; SW['자가재 MAC'] = W.map(() => 0); SW['자가재 AL'] = W.map(() => 0); }   /* 12/6 검토 D: 공장 그림만 자가재를 엔진 강종별 예측(실제의 다섯 배)으로 더해 도금 공장 계획이 실제 두 배 — 판매그룹 그림과 같은 '속보 실제 출발' 자가재로 */
      const ad = Object.keys(AD).sort().filter((d) => inM(d) && K.act.every((k) => AD[d][k] != null)).map((d) => [d, K.act.reduce((a, k) => a + AD[d][k], 0), K.act.map((k) => AD[d][k])]);
      if (!ad.length) return '';
      const d0 = M0, dEnd = M1, span = dd(dEnd, d0) || 1;   // 12/6 사용자: 전월 말일 → 이달 말일
      const pv = W.map((d, i) => [d, K.plan.reduce((a, k) => a + ((SW[k] || [])[i] || 0), 0)]).filter(([d]) => d > d0 && d <= dEnd && d >= W[wi]);   // 실제 출발일(전월 말) 앞 주는 그리지 않음: 11/2 사용자 '오늘 왼쪽 선 이거 뭐고'
      const a0 = ad[ad.length - 1], plan = [[a0[0], a0[1]], ...pv.filter(([d]) => d > a0[0])];   // 계획 선은 마지막 실제 값에서 이어짐                                 // 계획 선은 출발점(전월 말 실제)에서 시작
      const Wd = 640, H = 185, L = 56, R = 70, T = 22, B = 28, PX = 14;   // 오른쪽 70 = 월말 톤 자리
      const all = [...plan.map((x) => x[1]), ...ad.map((x) => x[1])], sc = UI.scale(1.12 * Math.max(...all), Math.min(0, ...all), 4);
      const X = (d) => L + PX + (dd(d, d0) / span) * (Wd - L - R - PX), Y = (v) => T + (H - T - B) * (1 - (v - sc.lo) / (sc.hi - sc.lo || 1));
      let g = sc.ticks.map((v) => `<line x1="${L}" x2="${Wd - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--ink-3)">${UI.tick(v, sc.step)}</text>`).join('');
      { const dl = []; for (let k = 0; k <= span; k += 7) { const t = new Date(d0 + 'T00:00:00'); t.setDate(t.getDate() + k); dl.push(ymd(t)); } if (dd(dEnd, dl[dl.length - 1]) >= 5) dl.push(dEnd); else dl[dl.length - 1] = dEnd;
        g += dl.map((d) => `<text x="${X(d)}" y="${H - 9}" text-anchor="middle" font-size="11.5" fill="var(--ink-3)">${md(d)}</text>`).join(''); }
      if (today > d0 && today < dEnd) g += `<line x1="${X(today)}" x2="${X(today)}" y1="${T}" y2="${H - B}" stroke="var(--brand-2)" opacity=".6"/><text x="${X(today) + 4}" y="${T - 7}" font-size="11" fill="var(--brand-2)">오늘</text>`;
      const MX = pl === 'C' ? (O.stockMax || {})['컬러 제품'] : null;   // 공장 월말 최대('27 판생그룹 목표): 도금은 판매재만 기준이라 선 대신 글로
      if (MX && MX <= sc.hi) g += `<line x1="${L}" x2="${Wd - R}" y1="${Y(MX)}" y2="${Y(MX)}" stroke="var(--bad)" stroke-width="1.4" stroke-dasharray="6 4"/><text x="${(L + Wd - R) / 2}" y="${Y(MX) + 15}" text-anchor="middle" font-size="11.5" fill="var(--bad)" stroke="var(--surface)" stroke-width="3" paint-order="stroke">월말 최대 ${n0(MX)}t('27 목표)</text>`;
      g += `<path class="li" d="M${plan.map(([d, v]) => `${X(d).toFixed(1)},${Y(v).toFixed(1)}`).join('L')}" fill="none" stroke="var(--brand)" stroke-width="2.4" stroke-linejoin="round"/>`;
      g += plan.slice(1).map(([d, v]) => `<circle data-s="p" cx="${X(d).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.6" fill="var(--brand)"><title>${md(d)} 주말 계획 ${n0(v)}t</title></circle>`).join('');
      const LB = (x, y, t, c) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${c}" stroke="var(--surface)" stroke-width="3.5" paint-order="stroke">${t}</text>`;
      const pz = plan.length - 1;
      g += plan.slice(1).map(([d, v], k) => (k + 1 === pz ? '' : LB(X(d), Math.max(T + 9, Y(v) - 8), k1(v), 'var(--brand)'))).join('');   // 주말 계획 값(천t)
      if (pz > 0) g += `<text x="${(X(plan[pz][0]) + 7).toFixed(1)}" y="${(Math.min(H - B - 14, Math.max(T + 8, Y(plan[pz][1]))) - 4).toFixed(1)}" font-size="12" font-weight="600" fill="var(--brand)" stroke="var(--surface)" stroke-width="4" paint-order="stroke">월말</text><text x="${(X(plan[pz][0]) + 7).toFixed(1)}" y="${(Math.min(H - B - 14, Math.max(T + 8, Y(plan[pz][1]))) + 12).toFixed(1)}" font-size="14.5" font-weight="800" fill="var(--brand)" stroke="var(--surface)" stroke-width="4" paint-order="stroke">${n0(plan[pz][1])}t</text>`;   /* 12/6 사용자 '월말 몇 톤' */
      g += `<polyline points="${ad.map(([d, v]) => `${X(d).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--s3)" stroke-width="2.4" stroke-linejoin="round"/>`;
      g += ad.map(([d, v, parts]) => `<circle data-s="a" cx="${X(d).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.4" fill="var(--s3)"><title>실제 ${md(d)} 말 ${n0(v)}t (${K.act.map((k, i) => `${k === '도금 제품(자가재)' ? '자가재' : GN[k.replace('g:', '')] || k.replace('g:', '')} ${n0(parts[i])}`).join(' · ')})</title></circle>`).join('');
      const a = ad[ad.length - 1], pw = pv.find(([d]) => d >= a[0]);
      // 11/13 점검: 머리 숫자 = 위 표와 같은 공장 총계(속보 '도금 제품(판매재)' + 자가재 · '컬러 제품'), 그래프 선 = 그룹 합 → 차이 = 그룹 미지정
      const tot = pl === 'G' ? (AD[a[0]] || {})['도금 제품(판매재)'] != null ? AD[a[0]]['도금 제품(판매재)'] + (AD[a[0]]['도금 제품(자가재)'] || 0) : null : (AD[a[0]] || {})['컬러 제품'], un = tot != null ? tot - a[1] : 0;
      g += LB(X(a[0]), Y(a[1]) + 18, k1(a[1]), 'var(--s3)');                     // 실제 마지막 값
      return `<div class="st-chart"><h3>${K.nm} <small style="font-weight:500;color:var(--ink-3)">${K.sub}</small></h3>
        <div class="st-s" style="margin:2px 0 4px"><b class="st-n">${n0(tot != null ? tot : a[1])}t</b> 실제 ${md(a[0])} 말${Math.abs(un) >= 0.5 ? ` · 그룹 합 ${n0(a[1])}t ${un >= 0 ? '+' : '−'} 그룹 미지정 ${n0(Math.abs(un))}t` : ''} (그룹 합 ${md(d0)} 대비 ${a[1] >= ad[0][1] ? '+' : ''}${n0(a[1] - ad[0][1])}t)${pl === 'G' && (O.stockMax || {})['도금 제품(판매재)'] ? ` · 판매재 재고 상한 ${n0(O.stockMax['도금 제품(판매재)'])}t` : ''}</div>
        <svg viewBox="0 0 ${Wd} ${H}" class="cv" role="img" aria-label="${K.nm} 전체 재고 추이">${g}</svg></div>`;
    };
    const plants = ['G', 'C'].filter((pl) => inS(pl)).map(plant).join('');
    /* 12/6 사용자 '출하 그래프를 재고 그래프랑 똑같이': 공장별 · 판매그룹별 출하 누계 그림(같은 틀 · 같은 색) — 실제(초록) = MES 일별 출하 누계(판매생산속보 실적과 같은 값),
       기준선(점선) = 1일 0 → 오늘 '오늘까지 기준'(월 계획 × 그룹 출하 실적 패턴) → 말일 월 출하계획 */
    const SHG = [['G국내', '도금국내', 'G'], ['G수출', '도금수출', 'G'], ['G자동차', '자동차', 'G'], ['C수출', '컬러수출', 'C'], ['C건재', '컬러건재', 'C']];
    const shipSet = (() => { const Q = PT; if (!Q || !Q.groups) return null; const mon = String(Q.asOf || today).slice(0, 7), dim = new Date(+mon.slice(0, 4), +mon.slice(5), 0).getDate(), SD = (Q.shipDay && Q.shipDay.g) || {};
      const one = (k) => { const g = (Q.groups || []).find((x) => x.key === k) || {}, sh = g.ship || {}; const days = Object.entries(SD[k] || {}).filter(([d]) => d.slice(0, 7) === mon).sort(); let c = 0; const cum = days.map(([d, v]) => [+d.slice(8, 10), (c += v)]); return { k, month: sh.month || 0, due: sh.due || 0, a: sh.actual != null ? sh.actual : c, dueTo: +String(sh.dueTo || Q.asOf || '').slice(8, 10) || 1, cum }; };
      return { mon, dim, one }; })();
    const shipChart = (nm, sub, X9, big) => {
      const { dim } = shipSet, Wd = big ? 620 : 420, H = big ? 185 : 175, L = 56, R = big ? 26 : 22, T = 20, B = 26, PX = 14;
      const ln = [[0, 0], [X9.dueTo, X9.due], [dim, X9.month]], ac = [[0, 0], ...X9.cum];
      const sc = UI.scale(1.12 * Math.max(X9.month, ...ac.map((x) => x[1]), 1), 0, 4), Xd = (d) => L + PX + (d / dim) * (Wd - L - R - PX), Y = (v) => T + (H - T - B) * (1 - (v - sc.lo) / (sc.hi - sc.lo || 1));
      let g = sc.ticks.map((v) => `<line x1="${L}" x2="${Wd - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--ink-3)">${UI.tick(v, sc.step)}</text>`).join('');
      g += [1, 8, 15, 22, dim].map((d) => `<text x="${Xd(d)}" y="${H - 7}" text-anchor="middle" font-size="11.5" fill="var(--ink-3)">${+shipSet.mon.slice(5)}/${d}</text>`).join('');
      g += `<line x1="${Xd(X9.dueTo)}" x2="${Xd(X9.dueTo)}" y1="${T}" y2="${H - B}" stroke="var(--brand-2)" stroke-width="1" opacity=".6"/><text x="${Xd(X9.dueTo) + 4}" y="${T - 7}" font-size="11" fill="var(--brand-2)">오늘</text>`;
      g += `<polyline points="${ln.map(([d, v]) => `${Xd(d).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--ink-2)" stroke-width="1.4" stroke-dasharray="6 4"/>`;
      g += `<polyline points="${ac.map(([d, v]) => `${Xd(d).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--s3)" stroke-width="2.4" stroke-linejoin="round"/>` + X9.cum.map(([d, v]) => `<circle cx="${Xd(d).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.2" fill="var(--s3)"><title>${+shipSet.mon.slice(5)}/${d}까지 출하 ${n0(v)}t</title></circle>`).join('');
      const LB = (x, y, t, c) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${c}" stroke="var(--surface)" stroke-width="3.5" paint-order="stroke">${t}</text>`;
      const la = ac[ac.length - 1]; g += LB(Xd(la[0]), Math.max(T + 9, Y(la[1]) - 8), k1(la[1]), 'var(--s3)') + LB(Xd(dim) - 10, Math.max(T + 9, Y(X9.month) - 8), k1(X9.month), 'var(--ink-2)');
      const p = X9.due >= 0.5 ? Math.round(X9.a / X9.due * 100) : null, st9 = p == null ? 'ok' : p < 90 ? 'bad' : 'ok';
      return `<div class="st-chart st-${st9}"><div class="st-h"><b>${esc(nm)}</b>${sub ? `<small style="font-weight:500;color:var(--ink-3);margin-left:6px">${esc(sub)}</small>` : ''}<span class="st-b">${st9 === 'bad' ? '미달' : '정상'}</span></div>
        <div class="st-s st-top"><b class="st-n">${n0(X9.a)}t</b><span>출하 실적 · 오늘까지 기준 ${n0(X9.due)}t의 ${p ?? '–'}%</span></div>
        <svg viewBox="0 0 ${Wd} ${H}" class="cv" role="img" aria-label="${esc(nm)} 출하 누계">${g}</svg>
        <div class="st-w ${st9}">월 출하계획 ${n0(X9.month)}t · 월 진도 ${X9.month >= 0.5 ? Math.round(X9.a / X9.month * 100) : '–'}%</div></div>`;
    };
    const shipG = shipSet ? ['G', 'C'].filter((pl) => inS(pl)).map((pl) => `<h4 class="st-sub">${pl === 'G' ? '도금' : '컬러'}</h4><div class="dc-grid st-charts st-big">${SHG.filter((x) => x[2] === pl).map(([k, nm]) => shipChart(nm, '', shipSet.one(k), false)).join('')}</div>`).join('') : '';
    const shipP = shipSet ? ['G', 'C'].filter((pl) => inS(pl)).map((pl) => { const L9 = SHG.filter((x) => x[2] === pl).map(([k]) => shipSet.one(k)), byD = {}; L9.forEach((x) => { let pv = 0; x.cum.forEach(([d, v]) => { byD[d] = (byD[d] || 0) + v - pv; pv = v; }); }); let c = 0; const cum = Object.keys(byD).map(Number).sort((a, b) => a - b).map((d) => [d, (c += byD[d])]);
      return shipChart(pl === 'G' ? '도금 공장' : '컬러 공장', pl === 'G' ? '국내 · 수출 · 자동차' : '수출 · 건재', { month: L9.reduce((q, x) => q + x.month, 0), due: L9.reduce((q, x) => q + x.due, 0), a: L9.reduce((q, x) => q + x.a, 0), dueTo: Math.max(...L9.map((x) => x.dueTo)), cum }, true); }).join('') : '';
    // ⓪ 결론(11/11 소재·재고 개편: 예전 '제품 재고'(ct_prod#stock) 화면을 합침): 제품 재고 목표 대비 · 그룹 상태 · 계획재
    const SHIPK = { 도금판매: 'G국내', 도금수출: 'G수출', 자동차강판: 'G자동차', 컬러수출: 'C수출', 컬러건재: 'C건재' };
    const pmon = String((PT && PT.asOf) || today).slice(0, 7), pdim = new Date(+pmon.slice(0, 4), +pmon.slice(5), 0).getDate(), pel = +String((PT && PT.asOf) || today).slice(8, 10) / pdim;
    const why = (key) => {   // 목표 초과 근거(같은 판매그룹): 출하 일정 미달 · 생산 진도 초과(월 계획 × 경과율의 110% 넘음): 예전 제품 재고 화면과 같은 계산
      const out = [], g = ((PT && PT.groups) || []).find((x) => x.key === key), sr = ((PT && PT.sr && PT.sr.ship) || []).find((x) => SHIPK[x.name] === key);
      const SD = PT && PT.shipDay && PT.shipDay.g && PT.shipDay.g[key], mes = SD ? Object.entries(SD).filter(([d]) => d.slice(0, 7) === pmon).reduce((a, [, v]) => a + v, 0) : null;
      const a = g && g.ship ? g.ship.actual : mes != null ? mes : sr && sr.actual;
      const base = g && g.ship && g.ship.due != null ? g.ship.due : sr && sr.sched;   // 11/13: 오늘까지 출하 기준 = 통합 관제·관제판·출하 실적과 같은 값
      if (base && a < base) out.push(`출하 오늘까지 기준 미달 ${n0(base - a)}t`);
      if (g && g.prod && g.prod.month && g.prod.actual > g.prod.month * pel * 1.1) out.push(`생산 진도 초과 ${n0(g.prod.actual - g.prod.month * pel)}t`);
      return out.map((w) => `${GN[key] || key} ${w}`);
    };
    const pkeys = (nm) => (/^도금/.test(nm) ? (/자가재/.test(nm) ? [] : ['G수출', 'G국내', 'G자동차']) : ['C수출', 'C건재']);
    const cats = ((PT && PT.sr && PT.sr.stock) || []).filter((x) => !/소재/.test(x.name) && inS(/^도금/.test(x.name) ? 'G' : 'C'));
    const crow = (x) => { const r = x.target ? x.current / x.target : null, over = r != null && r > 1, hs = over ? pkeys(x.name).flatMap(why) : [];
      return `<tr><td class="l nm">${esc(x.name)}</td><td><b>${n0(x.current)}</b></td><td>${x.target ? n0(x.target) : '<span class="muted">목표 없음</span>'}</td><td>${r == null ? '-' : `<b class="${over ? 'iv-over' : 'iv-ok'}">${Math.round(r * 100)}%</b>`}</td><td>${x.target ? `${x.current >= x.target ? '+' : '−'}${n0(Math.abs(x.current - x.target))}` : '-'}</td>`
        + `<td class="l wrap">${over ? (hs.length ? hs.map((h) => `<span class="iv-why">${esc(h)}</span>`).join('') : '<span class="muted">근거 자료 없음</span>') : r == null ? '-' : '<span class="muted">목표 이내</span>'}</td></tr>`; };
    const gs = rows.map((r) => { const ss = r.v.map((_, i) => st(r, i)), ahead = ['bad', 'warn'].find((k) => ss.slice(wi + 1).includes(k)); return { r, now: ss[wi], ahead, wk: ahead ? ss.slice(wi + 1).indexOf(ahead) + wi + 1 : -1 }; });
    const chip = (tone, label, L) => (L.length ? `<div class="iv-chip ${tone}"><b>${label}</b>${L.join('<i>·</i>')}</div>` : '');
    const nm = (r) => esc(GN[r.k] || r.k);
    const PSv = PS && PS.tot ? { ...PS.tot, target: 5100 } : null;   // 11/18 사용자 '계획재 목표 5,100t'(planstock.js·cglplan/planstock.py 와 같은 값)
    const psLine = PSv && inS('C') ? `<div class="iv-chip ${PSv.stock > PSv.target * 1.5 ? 'warn' : ''}"><b>계획재</b>${n0(PS.n)}개 사양 ${n0(PSv.stock)}t · 목표 ${n0(PSv.target)}t의 ${Math.round(PSv.stock / PSv.target * 100)}% · ${+String(PS.month).slice(5)}월말 예상 ${n0(PSv.end[0])}t <i>·</i> 결품·안전재고 미만 ${n0((PS.flags.short || 0) + (PS.flags.low || 0))}개 사양 <a href="planstock.html">계획재 상세 →</a></div>` : '';
    /* 12/6 사용자 '칩 줄 지우고, 표에 목표 재고 · 계획재도 같이': 공장(합친 칸) → 계(속보 공장 재고) → 판매그룹(실제 · 목표 재고 · 이번 주말 예상) · 계획재 */
    const grpR = (k) => rows.find((r) => r.k === k), lastA = (k) => { const a = ACT[k] || []; return a.length ? a[a.length - 1] : null; };
    /* 12/20 사용자 '접는 게 아니라 더 개선된 걸': 표 안에 목표 대비 막대(띠 = 정상 범위 90~130%, 세로선 = 목표) · 주말 재고 추이 작은 그림(점선 = 목표) — 아래 그림을 안 펴도 줄마다 상태 · 흐름이 보임 */
    const bul = (cur, tgt) => { if (cur == null || !tgt) return '<td class="iv-bx"></td>'; const mx = Math.max(cur, tgt * 1.4) * 1.05, X = (v) => (v / mx * 100).toFixed(1), r = cur / tgt, c = r > 1.3 ? 'o' : r < 0.9 ? 'u' : 'k';
      return `<td class="iv-bx"><span class="iv-bul"><s style="left:${X(tgt * 0.9)}%;width:${(X(tgt * 1.3) - X(tgt * 0.9)).toFixed(1)}%"></s><i class="${c}" style="width:${X(cur)}%"></i><u style="left:${X(tgt)}%"></u></span></td>`; };
    const spk = (k) => { const r = rows.find((x) => x.k === k); if (!r || !r.v || r.v.length < 2) return '<td class="iv-sp"></td>'; const A = ACT[k] || [], aAt = (d) => { let x = null; for (const [dd, v] of A) if (dd <= d) x = v; return x; }, V = r.v.map((v, i) => (i >= wi ? v : aAt(W[i]))), T = r.tgt || [], mx = Math.max(...V.filter((x) => x != null), ...T.filter((x) => x != null)) * 1.08 || 1, w = 132, h = 30, i0 = Math.max(0, V.findIndex((x) => x != null)), X = (i) => (2 + (i - i0) / Math.max(1, V.length - 1 - i0) * (w - 4)).toFixed(1), Y = (v) => (h - 3 - (h - 6) * v / mx).toFixed(1);
      const segs = (A, st) => { const out = []; let cur = []; A.forEach((v, i) => { if (v == null || !isFinite(v)) { if (cur.length > 1) out.push(cur); cur = []; } else cur.push(`${X(i)},${Y(v)}`); }); if (cur.length > 1) out.push(cur); return out.map((c) => `<polyline points="${c.join(' ')}" fill="none" ${st}/>`).join(''); };   // 12/20: 빈 값은 0으로 떨어뜨리지 않고 선을 끊음
      const tl = T.length ? segs(T.map((x, i) => (i < i0 ? null : x)), 'stroke="var(--ink-3,#7c8896)" stroke-width="1.2" stroke-dasharray="3 2"') : '', last = V[V.length - 1], bad = T.length && T[T.length - 1] && (last > T[T.length - 1] * 1.3 || last < T[T.length - 1] * 0.9);
      return `<td class="iv-sp" title="${W.map((d, i) => (V[i] == null ? '' : `${md(d)} ${i < wi ? '실제' : '계획'} ${n0(V[i])}t`)).filter(Boolean).join(' · ')}"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${tl}${segs(V, 'stroke="var(--brand,#1f5fae)" stroke-width="2"')}<circle cx="${X(V.length - 1)}" cy="${Y(last)}" r="3" fill="${bad ? 'var(--bad,#c2362b)' : 'var(--brand,#1f5fae)'}"/></svg></td>`; };
    const tr9 = (nm, cur, tgt, wk, whyL, cls, key) => { const r = cur != null && tgt ? cur / tgt : null, over = r != null && r > 1.3;   // 12/20: 정상 범위(90~130%) 안은 초록 — 막대 띠와 같은 기준
      const rc = [cls, cls === 'tot' ? '' : r != null && r > 1.3 ? 'iv-rO' : r != null && r < 0.9 ? 'iv-rU' : ''].filter(Boolean).join(' ');
      return `<tr${rc ? ` class="${rc}"` : ''}><th class="l nm">${nm}</th><td><b>${cur == null ? '-' : n0(cur)}</b></td><td>${tgt ? n0(tgt) : '<span class="muted">목표 없음</span>'}</td><td>${r == null ? '-' : `<b class="${over ? 'iv-over' : r < 0.9 ? 'iv-warn' : 'iv-ok'}">${Math.round(r * 100)}%</b>`}</td>${bul(cur, tgt)}<td>${r == null ? '-' : `${cur - tgt >= 0 ? '+' : '−'}${n0(Math.abs(cur - tgt))}`}</td><td>${wk == null ? '-' : n0(wk)}</td>${key ? spk(key) : '<td class="iv-sp"></td>'}</tr>`; };
    const catOf = (re) => cats.find((x) => re.test(x.name));
    const blk = (pl) => { const out = [];
      if (pl === 'G') { const c = catOf(/판매재/), s9 = catOf(/자가재/); if (c) out.push(tr9('계 <small>판매재</small>', c.current, c.target, null, pkeys(c.name).flatMap(why), 'tot'));
        for (const k of ['G국내', 'G수출', 'G자동차']) { const r = grpR(k), a = lastA(k); if (r || a) out.push(tr9(esc(GN[k] || k), a ? a[1] : null, r && r.tgt ? r.tgt[wi] : null, r ? r.v[wi] : null, why(k), '', k)); }
        if (s9) { const r = grpR('자가재'); out.push(tr9('자가재', s9.current, null, r ? r.v[wi] : null, [], '', '자가재')); } }
      else { const c = catOf(/컬러/); if (c) out.push(tr9('계', c.current, c.target, null, pkeys(c.name).flatMap(why), 'tot'));
        for (const k of ['C건재', 'C수출']) { const r = grpR(k), a = lastA(k); if (r || a) out.push(tr9(esc(GN[k] || k), a ? a[1] : null, r && r.tgt ? r.tgt[wi] : null, r ? r.v[wi] : null, why(k), '', k)); }
        if (PSv) out.push(tr9('계획재 <small>컬러건재 중</small>', PSv.stock, PSv.target, null, [])); }
      return out.length ? out.map((h, i) => (i ? h : h.replace('<tr', `<tr data-first="1"`).replace('<th class="l nm">', `<th class="pl9" rowspan="${out.length}">${pl === 'G' ? '도금' : '컬러'}</th><th class="l nm">`))).join('') : ''; };
    const topH = `<div class="iv-top"><div class="scroll"><table class="t iv-t iv-t2"><thead><tr><th colspan="2" class="l">제품 재고</th><th>실재고</th><th title="'27 판생그룹 월말 최대 · 판매그룹은 TF 목표 일수 × 다음 달 하루 판매(이번 주)">목표 재고</th><th>목표 대비</th><th>목표 대비 막대<small>띠 = 정상 90~130%</small></th><th>차이</th><th>${md(W[wi])} 주말 예상</th><th>주말 재고 추이<small>실제 → 계획 · 점선 = 목표</small></th></tr></thead><tbody>${['G', 'C'].filter((pl) => inS(pl)).map(blk).join('') || '<tr><td colspan="8" class="muted">판매생산속보 재고 없음</td></tr>'}</tbody></table></div>
      <p class="iv-at">판매생산속보 ${PT && PT.sr ? esc(md(String(PT.sr.asOf).slice(0, 10))) : ''} 기준 · 판매그룹 실재고 = 속보 원천 표 마지막 날 · 계획재 = 계획재 화면과 같은 값</p></div>`;
    void gs; void chip;
    /* 12/6 사용자 '출하 탭도 제품 재고랑 동일하게 만들어서 제품 재고/출하 탭으로 합쳐': 판매그룹별 출하 = 옛 출하 탭(ct_prod.js shipRows)과 같은 식 · 제품 재고 표와 같은 양식 */
    const SHK = { 도금판매: ['G국내', '도금국내', 'G'], 도금수출: ['G수출', '도금수출', 'G'], 자동차강판: ['G자동차', '자동차', 'G'], 컬러수출: ['C수출', '컬러수출', 'C'], 컬러건재: ['C건재', '컬러건재', 'C'] };
        const shipH = (() => { const P = PT; if (!P || !P.sr || !P.sr.ship) return '';
      const SR = P.sr.ship.filter((x) => SHK[x.name] && inS(SHK[x.name][2])).map((x) => { const [k, nm] = SHK[x.name], g_ = (P.groups || []).find((y) => y.key === k), a = g_ && g_.ship && g_.ship.actual != null ? g_.ship.actual : x.actual, due = g_ && g_.ship && g_.ship.due != null ? g_.ship.due : x.sched; return { nm, m: x.month || 0, due: due || 0, a: a || 0 }; });
      if (!SR.length) return '';
      const T = SR.reduce((q, x) => ({ nm: '계', m: q.m + x.m, due: q.due + x.due, a: q.a + x.a }), { nm: '계', m: 0, due: 0, a: 0 });
      const pcx = (a, b) => (b >= 0.5 ? Math.round(a / b * 100) : null);
      const r = (x, cls) => { const d = x.a - x.due, p = pcx(x.a, x.due), rc = [cls, p != null && p < 90 && cls !== 'tot' ? 'iv-rO' : ''].filter(Boolean).join(' '); return `<tr${rc ? ` class="${rc}"` : ''}><td class="l nm">${esc(x.nm)}</td><td>${n0(x.m)}</td><td>${n0(x.due)}</td><td><b>${n0(x.a)}</b></td><td class="${d < -0.5 ? 'iv-over' : 'iv-ok'}">${d >= 0 ? '+' : '−'}${n0(Math.abs(d))}</td><td>${p == null ? '-' : `<b class="${p < 90 ? 'iv-over' : 'iv-ok'}">${p}%</b>`}</td><td>${pcx(x.a, x.m) ?? '-'}%</td><td class="iv-bx">${x.m >= 0.5 ? `<span class="iv-bul"><i class="${p != null && p < 90 ? 'o' : 'k'}" style="width:${Math.min(100, x.a / x.m * 100).toFixed(1)}%"></i><u style="left:${Math.min(100, x.due / x.m * 100).toFixed(1)}%"></u></span>` : ''}</td></tr>`; };
      return `<div class="iv-top"><div class="scroll"><table class="t iv-t"><thead><tr><th class="l">출하</th><th>월 출하계획</th><th title="월 계획 × 그룹 월중 출하 실적 패턴 누계">오늘까지 기준</th><th title="판매생산속보 출하 누계(내수 송장 · 수출 B/L)">출하 실적</th><th>기준 대비</th><th>기준 대비 달성률</th><th>월 진도</th><th>진도 막대<small>끝 = 월 계획 · 세로선 = 오늘까지 기준</small></th></tr></thead><tbody>${SR.map((x) => r(x)).join('')}${r(T, 'tot')}</tbody></table></div><p class="iv-at">판매생산속보 ${esc(md(String(P.sr.asOf || '').slice(0, 10)))} 기준</p></div>`; })();
    // ③ 주별 표(접어 둠)
    const head = `<tr><th class="l">주 끝</th>${W.map((d) => `<th>${md(d)}</th>`).join('')}<th>목표</th></tr>`;
    let prevGrp = null;
    const body = rows.map((r, ri) => {
      const grp = /^자가재/.test(r.k) ? 'S' : 'P'; const sep = ri && grp !== prevGrp ? ' class="sep"' : ''; prevGrp = grp;
      return `<tr${sep}><td class="l nm">${esc(GN[r.k] || r.k)}</td>${r.v.map((v, i) => `<td class="h-${st(r, i)}" title="${md(W[i])} ${n0(v)}t${r.tgt ? ' / 목표 ' + n0(r.tgt[i]) : ''}">${k1(v)}</td>`).join('')}<td class="muted">${r.tgt ? k1(r.tgt[r.tgt.length - 1]) : '0 이상'}</td></tr>`;
    }).join('');
    return { html: card('s-stock', '①', '제품·자가재 재고 추이', `${SRL ? `실제 ${md(SRL.asOf)}까지 + 재계획` : `${VN[V]} 기준`} · 주말 재고 · ${md(W[wi])} 주~12월 말`, `
      ${topH}
      ${shipH}
      ${plants ? `<h3 class="st-sec">공장별 전체 재고 <small>숫자 = 천t · 초록 = 실제(판매생산속보, 일별) · 파랑 = 계획(주말 예측)</small></h3><div class="dc-grid st-charts st-plant">${plants}</div>` : ''}
      <h3 class="st-sec">판매그룹별 재고 <small>숫자 = 주말 재고(천t) · 목표 = TF 목표 일수 × 다음 달 하루 판매 · 자가재 = 도금 → 컬러 소재(목표 없음, 부족해지지 않게)</small></h3>
      <div class="legend"><span><i style="background:var(--brand)"></i>주말 재고(계획)</span><span><i style="background:var(--s3)"></i>실제(속보, 일별)</span><span><i class="dash" style="background:var(--ink-2)"></i>목표</span><span><i class="box" style="background:color-mix(in srgb, var(--good) 18%, transparent)"></i>정상 범위(목표의 90~130%)</span><span><i class="dash" style="background:var(--bad)"></i>안전재고</span></div>
      ${['G', 'C'].filter((pl) => inS(pl)).map((pl) => { const R9 = rows.filter((r) => (/자가재/.test(r.k) ? 'G' : plOf(r.k)) === pl); return R9.length ? `<h4 class="st-sub">${pl === 'G' ? '도금' : '컬러'}</h4><div class="dc-grid st-charts st-big">${R9.map(mini).join('')}</div>` : ''; }).join('')}   <!-- 12/6 사용자 '판매그룹별 재고 표가 너무 작다 — 구분해서 크게': 도금 · 컬러로 나눠 한 줄 2개 -->
      ${shipP ? `<h3 class="st-sec">공장별 출하 <small>이달 출하 누계(천t) · 초록 = 실제(MES 일별 출하) · 점선 = 기준선(오늘까지 기준 → 월 출하계획)</small></h3><div class="dc-grid st-charts st-plant">${shipP}</div>` : ''}
      ${shipG ? `<h3 class="st-sec">판매그룹별 출하</h3>${shipG}` : ''}
      <details class="tv"><summary>주별 표로 보기 (단위 천t)</summary><div class="scroll"><table class="t heat"><thead>${head}</thead><tbody>${body}</tbody></table></div></details>
`) };
  }

  // 재고 그래프 마우스 올리면 수치(2026-10-14): 커서와 가장 가까운 날짜의 점들(계획·실제)을 한 상자에: 점의 <title> 문구 그대로
  function hoverTips(root) {
    let tip = document.getElementById('st-tip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'st-tip'; tip.hidden = true; document.body.appendChild(tip); }
    root.querySelectorAll('.st-chart svg').forEach((svg) => {
      const pts = [...svg.querySelectorAll('circle')].filter((c) => c.querySelector('title'));
      if (!pts.length) return;
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'g'); svg.appendChild(ring);
      svg.addEventListener('mousemove', (ev) => {
        const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, x = (ev.clientX - r.left) * vb.width / r.width;
        // 선(색)마다: 커서가 그 선의 범위(처음~끝 점 ± 3%) 안이면 가장 가까운 점: 거리 제한 없음(실제 선처럼 짧고 촘촘한 선도 대충 올려도 나옴)
        const G = {}; pts.forEach((c) => { const k = c.getAttribute('data-s') || c.getAttribute('fill'); (G[k] = G[k] || []).push(c); });   // 선 단위(계획 p · 실제 a)
        const tol = vb.width * 0.03, near = [];
        for (const L of Object.values(G)) {
          const xs = L.map((c) => +c.getAttribute('cx')); if (x < Math.min(...xs) - tol || x > Math.max(...xs) + tol) continue;
          near.push(L.reduce((m, c) => (Math.abs(+c.getAttribute('cx') - x) < Math.abs(+m.getAttribute('cx') - x) ? c : m)));
        }
        if (!near.length) { tip.hidden = true; ring.innerHTML = ''; return; }
        near.sort((p_, q_) => +p_.getAttribute('cy') - +q_.getAttribute('cy'));
        tip.innerHTML = near.map((c) => `<div><i style="background:${c.getAttribute('fill')}"></i>${esc(c.querySelector('title').textContent)}</div>`).join('');
        ring.innerHTML = `<line x1="${x}" x2="${x}" y1="0" y2="${vb.height}" stroke="var(--ink-3)" stroke-dasharray="3 3" opacity=".6"/>` + near.map((c) => `<circle cx="${c.getAttribute('cx')}" cy="${c.getAttribute('cy')}" r="5.5" fill="none" stroke="${c.getAttribute('fill')}" stroke-width="2"/>`).join('');
        tip.hidden = false;
        const w = tip.offsetWidth, h = tip.offsetHeight;
        tip.style.left = Math.min(window.innerWidth - w - 8, ev.clientX + 14) + 'px'; tip.style.top = Math.max(8, ev.clientY - h - 12) + 'px';
      });
      svg.addEventListener('mouseleave', () => { tip.hidden = true; ring.innerHTML = ''; });
    });
  }

  // ---------- ③ 일별 가동(달력 표) ----------
  function days(m) { const nd = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(); return Array.from({ length: nd }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`); }
  function secDaily() {
    const P = O.variants[V], ds = days(mon), cI = {}, pI = {};
    O.color.forEach((c) => { cI[c.d + '|' + c.l] = c; });
    P.plating.forEach((c) => { pI[c.d + '|' + c.l] = c; });
    const wd = (d) => new Date(d + 'T00:00:00').getDay();
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
    let h = `<div class="scroll cal"><table class="t calt"><thead><tr><th class="l stick">라인</th>${ds.map((d) => `<th class="${[0, 6].includes(wd(d)) ? 'we' : ''}">${+d.slice(8)}</th>`).join('')}<th>월계</th></tr></thead><tbody>`;
    ['1CCL', '2CCL', '3CCL', '4CCL'].filter(() => inS('C')).forEach((l) => {
      let sum = 0;
      h += `<tr><td class="l stick nm">${l}</td>` + ds.map((d) => {
        const c = cI[d + '|' + l]; if (!c) return `<td class="off" data-k="c|${d}|${l}">·</td>`;
        const t = Object.values(c.g).reduce((a, b) => a + b, 0); sum += t; const [g] = top(c.g);
        return `<td class="cell ${c.act ? 'act' : ''}" data-k="c|${d}|${l}" style="--c:var(${SER[CG.indexOf(g)] || '--s1'})" title="${md(d)} ${l} ${n0(t)}t · ${esc(Object.entries(c.g).map(([k, v]) => k + ' ' + n0(v)).join(', '))}">${n0(t)}</td>`;
      }).join('') + `<td class="sum">${n0(sum)}</td></tr>`;
    });
    ['1CGL', '2CGL'].filter(() => inS('G')).forEach((l, li) => {
      // 강종 캠페인 띠(병합)
      const camp = P.campaigns[l].filter((c) => c[1] >= ds[0] && c[0] <= ds[ds.length - 1]);
      h += `<tr class="${li === 0 && inS('C') ? 'sep' : ''}"><td class="l stick small">${l} 강종</td>`;
      camp.forEach((c) => {
        const a = c[0] < ds[0] ? ds[0] : c[0], b = c[1] > ds[ds.length - 1] ? ds[ds.length - 1] : c[1];
        const n = ds.indexOf(b) - ds.indexOf(a) + 1;
        h += `<td colspan="${n}" class="camp" style="--c:var(${FAM[c[2]]})">${n >= 3 ? `${esc(c[2])} ${md(c[0])}~${md(c[1])}` : esc(c[2])}</td>`;
      });
      h += '<td></td></tr>';
      let sum = 0;
      h += `<tr><td class="l stick nm">${l}</td>` + ds.map((d) => {
        const c = pI[d + '|' + l];
        if (!c || !Object.keys(c.cls).length) return `<td class="off ${c && /정기수리/.test(c.ev) ? 'sd' : ''} ${c && /M\/C|재가동/.test(c.ev) ? 'mc' : ''}" data-k="p|${d}|${l}" title="${c ? esc(c.ev) : ''}">${c && /정기수리/.test(c.ev) ? '수리' : (c && /M\/C|재가동/.test(c.ev) ? '<b>M/C</b>' : '·')}</td>`;
        const t = Object.values(c.cls).reduce((a, b) => a + b, 0); sum += t; const [g] = top(c.cls);
        const mc = /M\/C|재가동/.test(c.ev);
        return `<td class="cell ${mc ? 'mc' : ''}" data-k="p|${d}|${l}" style="--c:var(${SER[PC.indexOf(g)]})" title="${md(d)} ${l} ${n0(t)}t ${esc(c.ev)} · ${esc(Object.entries(c.cls).map(([k, v]) => k + ' ' + n0(v)).join(', '))}">${mc ? '<b>M/C</b><br>' : ''}${n0(t)}</td>`;
      }).join('') + `<td class="sum">${n0(sum)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    const tabs = `<div class="tabs">${MONTHS.map((m) => `<button type="button" data-m="${m}" aria-pressed="${m === mon}">${+m.slice(5)}월</button>`).join('')}</div>`;
    const lg = `<div class="legend" data-pl="C"><b class="small">컬러 칸 색 = 그 날 가장 많은 그룹</b>${CG.map((k, j) => `<span><i class="box" style="background:var(${SER[j]})"></i>${k}</span>`).join('')}<span><i class="box" style="background:var(--line)"></i>흐림 = 실적</span></div>
      <div class="legend" data-pl="G"><b class="small">도금 칸 색 = 가장 많은 구분</b>${PC.map((k, j) => `<span><i class="box" style="background:var(${SER[j]})"></i>${k}</span>`).join('')}<span>강종 띠: <i class="box" style="background:var(--s1)"></i>AL <i class="box" style="background:var(--s2)"></i>AZ <i class="box" style="background:var(--s3)"></i>MAC</span></div>`;
    return { html: card('s-daily', '②', '일별 가동', `${VN[V]} · 칸 숫자 = 당일 생산 톤, 칸 선택 시 품목·사유`, tabs + lg + h + `<div class="detail" id="d-detail"></div>`),
      after: () => {
        document.querySelectorAll('#s-daily .tabs button').forEach((b) => b.addEventListener('click', () => { mon = b.dataset.m; rerender(); }));
        document.querySelectorAll('#s-daily td[data-k]').forEach((el) => el.addEventListener('click', () => { sel = el.dataset.k; showDetail(); }));
        showDetail();
      } };
  }
  function showDetail() {
    const el = $('d-detail'); if (!el) return;
    document.querySelectorAll('#s-daily td.selc').forEach((z) => z.classList.remove('selc'));
    if (!sel || sel.split('|')[1].slice(0, 7) !== mon) { el.innerHTML = ''; return; }
    const td = document.querySelector(`#s-daily td[data-k="${sel}"]`); if (td) td.classList.add('selc');
    const [kind, d, l] = sel.split('|');
    if (kind === 'c') {
      const c = O.color.find((x) => x.d === d && x.l === l);
      if (!c) { el.innerHTML = `<h3>${md(d)} ${l} 비가동</h3>`; return; }
      if (!c.rows.length) { el.innerHTML = `<h3>${md(d)} ${l} 실적</h3><p>${Object.entries(c.g).map(([k, v]) => `${esc(k)} ${n0(v)}t`).join(' · ')}</p>`; return; }
      el.innerHTML = `<h3>${md(d)} ${l}: ${n0(Object.values(c.g).reduce((a, b) => a + b, 0))}t</h3><div class="scroll"><table class="t"><thead><tr><th>그룹</th><th>품명</th><th>고객·지역/사양</th><th>톤</th><th>왜 이 날·이 라인</th></tr></thead><tbody>${c.rows.map((r) => `<tr><td class="l">${esc(r[0])}</td><td class="l">${esc(r[1])}</td><td class="l">${esc(r[2] || r[3])}</td><td>${n1(r[5])}</td><td class="why">${esc(r[8])}</td></tr>`).join('')}</tbody></table></div>`;
    } else {
      const c = O.variants[V].plating.find((x) => x.d === d && x.l === l);
      if (!c) { el.innerHTML = `<h3>${md(d)} ${l} 생산 없음</h3>`; return; }
      el.innerHTML = `<h3>${md(d)} ${l}: ${n0(Object.values(c.cls).reduce((a, b) => a + b, 0))}t ${c.ev ? `<span class="st warn">${esc(c.ev)}</span>` : ''}</h3><p class="small">${c.why.map(esc).join(' · ')}</p>
        <div class="scroll"><table class="t"><thead><tr><th>강종</th><th>구분</th><th>목적지</th><th>톤</th><th>납기</th><th>납기까지</th></tr></thead><tbody>${c.items.map((it) => `<tr><td class="l">${esc(it[0])}</td><td class="l">${esc(it[1])}</td><td class="l">${esc(it[2])}${it[3] ? ' ' + esc(it[3]) : ''}</td><td>${n1(it[5])}</td><td>${md(it[6])}</td><td>${Math.round((new Date(it[6]) - new Date(d)) / 864e5)}일</td></tr>`).join('')}</tbody></table></div>`;
    }
  }

  // ---------- ④ 일별 배치 기준 ----------
  function secRule() {
    const R = [
      ['월 물량', '그룹별 월 생산', '목표재고(생산주기/2 + 안전재고) 기준, 생산능력 범위 내. 부족분 즉시 보충, 초과분 2개월 분할 감축, 대수리 월은 전월 앞당김 생산'],
      ['컬러', '① 계획재', '계획재 운영안(TF) 사양·물량·순서 준수, 생산일만 월 전체에 균등 배분(교체시간 포함)'],
      ['', '② 전용 라인 품명', 'STS → 3CCL, 후물·AL → 4CCL, PVS → 1CCL 우선 배정(범용 품명 선점 방지)'],
      ['', '③ 우선순위', '수출 벌크(선적 완료기한 전 10일) > 가전 내수 > 컨테이너 수출·수요개발 > 건재 주문재'],
      ['', '④ 라인·날짜', '실적 t/시간 높은 라인 우선, 2CCL 후순위(가동일 집중 배정), 일 1,440분·라인 월차 한도 이내'],
      ['도금', '① 강종 연속 생산', 'M/C 횟수 최소'],
      ['', '② 날짜', '납기(선적창·자가재 필요일) 이내에서 앞당김 생산량(톤·일) 최소화 → 대부분 납기 직전 생산, 연속 생산·대수리 구간은 앞당김 생산'],
      ['자가재', '필요일', '컬러 생산일 8일 전, 품명별 자가재 비중(PGS 72% · PCS 0% · POR2 100% …), 10일 단위 집계'],
      ['소재', '입고·발주', '재고가 목표(FH 16,000 · 컬러 15,500t) 미만이 되는 날 = 입고 기한, 발주 마감 = 입고 기한 − 리드타임'],
    ];
    let cur = '';
    const R2 = R.filter((r) => { if (r[0]) cur = r[0]; return inS(cur === '컬러' ? 'C' : cur === '도금' ? 'G' : 'GC'); });
    return { html: card('s-rule', '②', '일별 배치 기준', '', `<p><a href="doc.html?d=conditions"><b>전체 조건식 보기 →</b></a> (월 물량 · 컬러 · 자가재 · 도금 · 소재 · 재계획)</p>` + `<div class="scroll"><table class="t rules"><thead><tr><th>구분</th><th>단계</th><th>기준</th></tr></thead><tbody>${R2.map((r) => `<tr><td class="l nm">${r[0]}</td><td class="l">${r[1]}</td><td class="l wrap">${r[2]}</td></tr>`).join('')}</tbody></table></div>`) };
  }

  // ---------- ⑤ 매일 감시·재계획 ----------
  function secRoll() {
    const rs = (O.rolls || []).slice().sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
    const fl = `<div class="flow">${['매일 아침 MES 실적·출하 자동 수집', '계획 대비 점검(지연량·강종·재고)', '기준 초과 시 → 즉시 재계획(앞 2일 고정)', '아니면 → 월요일 정기 재계획', '월초 → 월 물량 다시 계산'].map((x, i) => `<span>${i + 1}. ${x}</span>`).join('<i>→</i>')}</div>`;
    // 매일 기록: 그날 계획(전날 재계획 기준) vs 실적
    let daily = '';
    if (rs.length && inS('G')) {
      const row = (r) => {
        const v = r.vsPlan.filter((x) => x[0] === r.asOf);
        const cell = (l) => { const x = v.find((z) => z[1] === l) || [0, 0, 0, 0]; const g = x[3] - x[2]; return `<td>${n0(x[2])}</td><td>${n0(x[3])}</td><td class="${Math.abs(g) > 0.25 * Math.max(1, x[2]) ? 'neg' : ''}">${(g > 0 ? '+' : '') + n0(g)}</td>`; };
        return `<tr><td class="l">${md(r.asOf)}</td>${cell('1CGL')}${cell('2CGL')}<td>${n0(r.actualT)} / ${n0(r.planToDateT)}</td><td>−${r.mcRemoved.length} +${r.mcAdded.length}</td><td>${r.mcLeft ?? '-'}</td><td>${n0(r.late)}</td><td>${r.optimal === false ? '<span class="st warn">시간 제한</span>' : '<span class="st good">최적</span>'}</td></tr>`;
      };
      daily = `<h3>매일 재계획 기록: 그날 계획(전날 재계획) vs 실적, 도금 (t)</h3><div class="scroll"><table class="t"><thead><tr><th rowspan="2">날짜</th><th colspan="3">1CGL</th><th colspan="3">2CGL</th><th rowspan="2">누계 실적 / 계획</th><th rowspan="2">M/C 변경</th><th rowspan="2">남은 M/C</th><th rowspan="2">지연(t·일)</th><th rowspan="2">풀이</th></tr><tr><th>계획</th><th>실적</th><th>차이</th><th>계획</th><th>실적</th><th>차이</th></tr></thead><tbody>${rs.map(row).join('')}</tbody></table></div>
        ${(() => { const dif = (l) => rs.map((r) => { const x = r.vsPlan.find((z) => z[0] === r.asOf && z[1] === l); return x ? x[3] - x[2] : 0; }); const a = dif('1CGL'), b = dif('2CGL'); const same = (v) => v.every((x) => x > 0) || v.every((x) => x < 0); return same(a) || same(b) ? `<div class="issue"><b>매일 같은 방향으로 어긋남</b>: 1CGL 은 ${a.every((x) => x > 0) ? '매일 계획보다 많이' : '들쭉날쭉'}(평균 ${a.reduce((s, x) => s + x, 0) / a.length > 0 ? '+' : ''}${n0(a.reduce((s, x) => s + x, 0) / a.length)}t), 2CGL 은 ${b.every((x) => x < 0) ? '거의 매일 적게' : '들쭉날쭉'}(평균 ${n0(b.reduce((s, x) => s + x, 0) / b.length)}t). 우연한 흔들림이 아니라 계획 기준(라인 속도·강종 순서)이 현장과 다르다는 신호 → 재계획을 자주 하는 것으로는 안 고쳐지고, 속도 조건을 실적으로 보정해야 함(분석 화면의 '반영권장' 후보).</div>` : ''; })()}
        <p class="small">10/1 계획은 10/1부터 새로 짠 기준 계획. 실제 현장은 1CGL을 이미 AZ로 돌리고 있어(계획은 10/7 전환) 첫날 차이가 큼 → 매일 재계획이 실제 강종에서 다시 출발.</p>`;
    }
    if (rs.length) {
      const r = rs[rs.length - 1];
      const st = Object.entries(r.stock).filter(([g]) => g !== 'C수요' && inS(plOf(g))).map(([g, v]) => `<tr><td class="l">${esc(GN[g] || (g === 'G자가재' ? '도금 자가재' : g))}</td><td>${n0(v.begin)}</td><td>+${n0(v.prod)}</td><td>−${n0(v.ship)}</td><td><b>${n0(v.now)}</b></td><td>${v.mes != null ? n0(v.mes) : (v.mesPair != null ? n0(v.mesPair) + '<span class="muted">(국내+자동차)</span>' : '-')}</td><td>${v.plan == null ? '-' : n0(v.plan)}</td><td class="${v.plan != null && Math.abs(v.now - v.plan) > 0.1 * Math.max(1, v.plan) ? 'neg' : ''}">${v.plan == null ? '-' : (v.now - v.plan > 0 ? '+' : '') + n0(v.now - v.plan)}</td></tr>`).join('');
      daily += `<h3>현재 재고 추정 (${md(r.asOf)} 말, t)</h3><div class="scroll"><table class="t"><thead><tr><th>그룹</th><th>기초</th><th>생산</th><th>출하</th><th>현재(추정)</th><th>MES 속보 실제</th><th>계획상</th><th>차이</th></tr></thead><tbody>${st}</tbody></table></div>`;
    }
    // 재계획 주기 비교(시뮬레이션)
    let sim = '';
    if (O.sim) {
      const P = ['fixed', 'daily', 'weekly', 'event'], PN = { fixed: '고정(변경 없음)', daily: '매일 재계획', weekly: '주 1회(월)', event: '매일 감시 + 기준 시' };
      const rowsS = Object.entries(O.sim.lines).filter(([l]) => inS(/CCL/.test(l) ? 'C' : 'G')).map(([l, x]) => {
        const lates = P.map((p) => x.pol[p].late), best = Math.min(...lates.slice(1));
        return `<tr><td class="l nm">${l}</td><td>${n1(x.cv * 100)}%</td>${P.map((p) => `<td class="${x.pol[p].late === best ? 'best' : ''}">${n0(x.pol[p].late)}</td>`).join('')}${['daily', 'weekly', 'event'].map((p) => `<td class="muted">${n0(x.pol[p].nerv)} · ${n0(x.pol[p].nre)}회</td>`).join('')}</tr>`;
      }).join('');
      sim = `<h3>재계획 주기 비교: 13주 실적의 흔들림으로 4분기를 ${O.sim.n}번 모의 운영</h3><div class="scroll"><table class="t cmp"><thead><tr><th rowspan="2">라인</th><th rowspan="2">일 생산 흔들림</th><th colspan="4">납기 지연 (t·일, 작을수록 좋음)</th><th colspan="3">앞 7일 계획 흔들림 (t) · 재계획 횟수</th></tr><tr>${P.map((p) => `<th>${PN[p]}</th>`).join('')}<th>매일</th><th>주 1회</th><th>기준 시</th></tr></thead><tbody>${rowsS}</tbody></table></div>
        <p class="small">'기준 시' = 지연량이 하루 생산 초과 시 당일 재계획, 그 외 월요일. 흔들림 = 재계획 때마다 앞 7일 계획이 바뀐 톤의 합(현장 혼란). 3CCL 은 월차 한도가 꽉 차 여유가 없어 어떤 주기로도 못 따라잡음(월차 조정 필요).</p>`;
    }
    const verdict = `<table class="t sum"><thead><tr><th>공장</th><th>권장</th><th>근거</th></tr></thead><tbody>
      <tr data-pl="G"><td class="nm l">도금</td><td class="l"><b>매일 감시, 재계획은 주 1회 + 기준 시</b></td><td class="l wrap">일 생산 흔들림 20~27%로 작음. 주 1회 재계획이 매일 재계획과 지연이 같거나 더 적고(1CGL 76 vs 129 t·일), 계획 흔들림은 절반. 매일 바꾸면 우연한 흔들림까지 쫓아가 오히려 손해</td></tr>
      <tr data-pl="C"><td class="nm l">컬러</td><td class="l"><b>매일 감시 + 지연량 ½~1일분 초과 시 당일 재계획</b>(주 2회꼴)</td><td class="l wrap">흔들림 28~55%로 큼. 주 1회면 지연이 매일의 2배(1CCL 625 vs 323), 기준 시 재계획은 지연을 크게 줄이면서 흔들림은 매일의 절반</td></tr>
      <tr><td class="nm l">월 물량</td><td class="l"><b>월 1회</b>(월말 재고 확정 후) + 재고가 목표 70% 미만·150% 초과면 월중 1회</td><td class="l wrap">판매·재고 변화는 주 단위로 느리게 움직임</td></tr></tbody></table>`;
    const play = [
      ['설비 정지·속도 저하', '지연량 > 하루 생산(도금 약 800t, 컬러 라인별 1일분) 또는 정지 ½일 이상', '그날 재계획: 동결 2일 뒤 여유일에 다시 넣고, 부족 시 납기가 먼 품목부터 순연'],
      ['현장 강종·순서 변경', '실제 강종 ≠ 계획 강종(10/1 1CGL AZ 사례)', '그날 재계획: 실제 강종에서 출발해 연속 생산 다시 정함', 'G'],
      ['선적·주문 변경', '배선 일정·긴급 주문이 3일 안 납기에 걸림', '그날 재계획, 그 밖은 월요일'],
      ['재고 이탈', '그룹 재고 < 목표 70% 또는 > 150%', '월 물량 다시 계산(그 그룹 보충·감산)'],
      ['소재 입고 지연', 'FH·컬러 소재 재고 < 7일분', '강종 순서 교환(입고된 소재 먼저), 구매에 입고 독촉'],
      ['컬러 월차 진도', '라인 누계 진도 ±5% 이상', '2CCL 가동일 조정·라인 간 품목 이동', 'C'],
    ];
    const pl = `<h3>계획대로 안 될 때: 감지 기준과 대응</h3><div class="scroll"><table class="t rules"><thead><tr><th>상황</th><th>감지 기준(매일 자동 점검)</th><th>대응</th></tr></thead><tbody>${play.filter((r) => inS(r[3])).map((r) => `<tr><td class="l nm">${r[0]}</td><td class="l wrap">${r[1]}</td><td class="l wrap">${r[2]}</td></tr>`).join('')}</tbody></table></div>`;
    return { html: card('s-roll', '④', '매일 감시 · 재계획', rs.length ? `기준일 ${rs[rs.length - 1].asOf}` : '', fl + verdict + daily + sim + pl) };
  }

  // ---------- ⑥ 더 필요한 데이터 ----------
  function secNeed() {
    const R = [
      ['bad', '일별 재고(재고현황 일자별)', '주간 재계획의 출발 재고', '월말 재고만 있음 → 생산·출하로 추정 중'],
      ['warn', '최신 판매계획(월 갱신본)', '월 물량·컬러 로트', 'TF 파일(9월 작성) 사용: 신규 파일 수령 시 재계산'],
      ['warn', '컬러 11·12월 월차', '컬러 라인 한도', '10월 월차를 11·12월에도 가정', 'C'],
      ['warn', '2CCL 가동일', '2CCL 편성(10월 미편성 해소)', '컬러 휴지계획(10/12 수령) 반영: 2CCL 가동일 확정 필요', 'C'],
      ['warn', '임가공 제품재고', '도금 자동차 재고', '재고현황에 미포함 → 자동차 재고 과소 산정', 'G'],
      ['warn', '판매계획 vs 실적 이력(3~6개월)', '안전재고를 예측 오차 기준으로 산정(현재는 출고 편차 기준)', '미수령'],
    ];
    const S = { bad: '필수', warn: '권장' };
    return { html: card('s-need', '③', '추가 필요 자료', '', `<table class="t sum"><thead><tr><th></th><th>자료</th><th>활용처</th><th>현황</th></tr></thead><tbody>${R.filter((r) => inS(r[4])).map((r) => `<tr><td class="c"><span class="st ${r[0]}">${S[r[0]]}</span></td><td class="l nm">${r[1]}</td><td class="l wrap">${r[2]}</td><td class="l wrap">${r[3]}</td></tr>`).join('')}</tbody></table>`) };
  }

  // 맨 아래 '기준·사양'(11/11): 재고 목표·안전재고 정의(TF 목표 일수 · '27 월말 최대): 화면 숫자의 기준
  let refOpen = false;
  function refBasis() {
    const TR = O.tfRules || {}, D = TR.days || {}, T = TR.target || {}, MX = O.stockMax || TR.stockMax || {};
    const ks = Object.keys(D);
    return `<h3 class="ref-h">재고 기준</h3><ul class="iv-ul">
      <li><b>목표(점선)</b> = TF 목표 일수 × 다음 달 하루 판매 · <b>정상 범위</b> = 목표의 90%~상한 · <b>상한 초과</b> = 상한 일수를 넘는 재고 · <b>안전재고(붉은 점선)</b> 아래 = 부족 위험</li>
      <li><b>제품 재고 목표</b> = '27 판생그룹 월말 최대(${Object.entries(MX).map(([k, v]) => `${esc(k)} ${n0(v)}t`).join(' · ')})</li>
      <li><b>제품 재고</b> = 매일 갱신: 전일 말 실제 재고(판매생산속보 원천 표) + 아침 재계획 생산 − 계획 출고(가동 캘린더 재고와 같은 값). 실제(초록 선) = 판매생산속보 원천 표 부서별 날짜별 합계</li>
      <li><b>자가재</b> = 기초재고(재고현황 월말) + 도금 입고 − 컬러 출고(생산일 8일 전) · 목표 없음(부족해지지 않게) · 속보에 강종별 값이 없어 실제 선은 합계만</li>
      <li>구매 소재(F/H · 컬러 소재) 재고·입고·발주 = <a href="matcal.html">소재 관제</a> · <a href="procure.html">발주</a></li></ul>
      ${ks.length ? `<div class="scroll"><table class="t ref-t"><thead><tr><th class="l">판매그룹·구분</th><th>상한 일수</th><th>목표 일수</th></tr></thead><tbody>${ks.map((k) => `<tr><td class="l">${esc(GN[k] || k)}</td><td>${n0(D[k])}</td><td>${T[k] != null ? n0(T[k]) : '<span class="muted">상한과 같음</span>'}</td></tr>`).join('')}</tbody></table></div>
      <p class="ref-n">${esc((TR.src && TR.src.who) || 'TF 확정값')} · ${esc(UI.fmtDate((TR.src && TR.src.at) || ''))}: 일수를 바꾸려면 <a href="rules.html">계획 규칙</a></p>` : ''}`;
  }
  function rerender() { const y = window.scrollY; render(); window.scrollTo(0, y); }
  function render() {
    const r1 = secRule(), r2 = secNeed(), strip = (h) => h.replace(/^<section class="card" id="[^"]+">/, '').replace(/<\/section>$/, '');
    const refs = { html: `<details class="fold" id="s-refs"${refOpen ? ' open' : ''}><summary>기준·사양 <small>재고 목표·안전재고 기준 · 계획재 사양표 · 배치 규칙 · 추가 필요 자료</small></summary>${refBasis()}${PS ? MatRef.specHtml(PS) : ''}<div class="iv-rule">${strip(r1.html)}${strip(r2.html)}</div></details>` };
    const secs = [secStock(), refs];   // 일별 가동 = 가동 캘린더·가동 현황, 매일 감시 = 자료 상태·가동 현황(겹쳐서 뺌)
    $('g-main').innerHTML = secs.map((s) => s.html).join('');
    secs.forEach((s) => s.after && s.after());
    hoverTips($('g-main'));
    const rf = $('s-refs'); if (rf) rf.addEventListener('toggle', () => { refOpen = rf.open; });
    UI.sub(`${{ all: '제품·자가재', G: '도금 제품·자가재', C: '컬러 제품' }[UI.scope()]} 주말 재고: 목표 대비 · ${(() => { const W = O.weeks && O.weeks.length ? [O.weeks[0], O.weeks[O.weeks.length - 1]] : [MONTHS[0], MONTHS[MONTHS.length - 1]]; return `${W[0].slice(0, 4)}년 ${+W[0].slice(5, 7)}~${W[1].slice(0, 4) !== W[0].slice(0, 4) ? `${W[1].slice(2, 4)}년 ` : ''}${+W[1].slice(5, 7)}월`; })()} · 기준 ${md(UI.today(O.asOf))}`);   // 11/10: 달 범위 = 재고 추이 주(weeks): 계획 자료 달(27.2월까지)로 써서 '10~2월'인데 그래프는 12월까지였음   // 계산 시각 대신 공통 기준일(11/8) · 11/9: 달 범위 = 자료
    UI.reveal($('g-main'));
    const seg = document.querySelector('.seg');
    const pb = seg && seg.closest('.pagebar'); if (pb) pb.hidden = true;   // 기준 계획 하나만 게시
    seg.innerHTML = vlist().map((v) => `<button type="button" data-v="${v}" aria-pressed="${v === V}">${esc(VN[v])}${v === O.rec ? ' ★' : ''}</button>`).join('');
    seg.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { V = b.dataset.v; rerender(); }));
  }

  // ---------- 열기 ----------
  let env = null;
  async function open(pw) {
    try {
      O = await GP.decryptJSON(env, pw);
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 저장 불가 무시 */ }
      V = O.rec && O.variants[O.rec] ? O.rec : vlist()[0];
      await UI.ready();
      const ms = [...new Set([...(O.color || []), ...((O.variants[V] || {}).plating || [])].map((c) => String(c.d).slice(0, 7)))].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();   // 11/9: 달 목록 = 자료, 기본 = 이번 달
      if (ms.length) MONTHS = ms;
      const cm = UI.today(O.asOf).slice(0, 7); mon = MONTHS.includes(cm) ? cm : MONTHS[0];
      render();
      GP.latest('portal.enc.json').then((e) => (e ? GP.decryptJSON(e, pw) : null)).then((x) => { if (x) { PT = x; rerender(); } }).catch(() => { /* 실제 재고 없으면 예측만 */ });
      MatRef.load('planstock.enc.json', pw).then((x) => { if (x) { PS = x; rerender(); } });   // 계획재 한 줄 · 사양표
      UI.onScope(() => rerender());
    } catch (e) { $('g-form').hidden = false; $('g-msg').textContent = pw ? '암호가 맞지 않습니다' : ''; }
  }
  $('g-form').addEventListener('submit', (e) => { e.preventDefault(); open($('g-pw').value); });
  fetch('published/integrated.enc.json', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((e) => {
    env = e; $('g-lock').querySelector('h2').textContent = '4분기 통합 가동계획: 암호 입력 필요';
    let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ }
    if (s) open(s); else $('g-form').hidden = false;
  }).catch(() => { $('g-msg').textContent = '계획 파일을 찾을 수 없습니다'; });
})();
