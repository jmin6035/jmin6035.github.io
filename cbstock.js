/* 컬러건재 재고: published/cb_stock.enc.json (tools/cb_stock_spread.py --site, 2시간 갱신)
   12/10 사용자 '어제 보낸 엑셀을 가동웹에 그대로' — outputs/컬러건재_재고_1209.xlsx 두 시트 = 탭 둘(사양별 · 소재별), 숫자는 엑셀과 같은 식(미리 셈, 화면은 그리기만).
   상세 목록(발주번호 · 계약번호 · 코일)은 넣지 않음(12/10 사용자). docs/82 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const md = (s) => { const p = String(s || '').slice(5, 10).split('-'); return p.length > 1 ? `${+p[0]}/${+p[1]}` : '-'; };
  const pct = (v) => `${Math.round((v || 0) * 100)}%`;
  const card = (id, title, sm, body) => `<section class="card" id="${id}"><h2>${esc(title)} ${sm ? `<small>${sm}</small>` : ''}<span class="unit">단위: 톤</span></h2>${body}</section>`;
  const JC = { '과잉': 'j-ov', '정체': 'j-st', '재고 없음': 'j-no' };
  const jd = (j) => (j ? `<span class="jg ${JC[j] || ''}">${esc(j)}</span>` : '');
  let O = null, tab = 'spec';
  const openG = new Set(), openB = new Set(['수입 FH', '서림 GI']), openT = new Set();
  let onlyX = false;   // 12/21 사용자 '전체로 바로 보이게'
  // 12/21 사용자 '머리행 필터 — 우리가 원하는 걸로 보게': 전체 사양 표 머리 아래 칸마다 거르기(엑셀 필터처럼). 값 = 칸 번호 → 고른 값 / 입력 글자 / 최소값
  const FL = {};
  const FCOL = [[0, 'sel'], [1, 'sel'], [2, 'txt'], [13, 'sel'], [3, 'sel'], [4, 'sel'], [5, 'min'], [6, 'min'], [7, 'min'], [8, 'min'], [9, 'min'], [10, 'min'], [11, 'sel']];
  // 12/21 검수 1710: 빈 값이 거르기 목록 맨 위에 이름 없이 나옴 → 판정 빈칸 = '정상', 품명 빈칸 = '품명 없음'
  const fval = (x, c) => (c === 13 ? String(x[13] || '').split(' · ').map((s) => s || '품명 없음') : [x[c] == null ? '-' : String(x[c]) === '' ? (c === 11 ? '정상' : '빈칸') : String(x[c])]);
  const fOn = () => Object.keys(FL).some((c) => FL[c] !== '' && FL[c] != null);
  // 소재별 탭 두께×폭 표 거르기(12/21 사용자 '제안처럼 추가해'): 'k' = 두께×폭
  // 12/21 사용자 '내림차순 기능도': 머리 누르면 그 칸 내림차순 → 오름차순 → 처음 순서
  const SO = { c: null, d: -1 }, SO2 = { c: null, d: -1 };
  const COLS = [0, 1, 2, 13, 3, 4, 5, 6, 7, 8, 9, 10, 11], COLS2 = ['k', 2, 13, 3, 4, 5, 6, 7, 8, 9, 11, 12];
  const sv = (x, c) => { const v = c === 'k' ? x.k : x[c]; return v == null ? null : v; };
  function sortBy(arr, S) {
    if (S.c == null || S.c === 'mst' || S.c === 'mpo') return arr;
    return [...arr].sort((a, b) => { const x = sv(a, S.c), y = sv(b, S.c); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko')) * S.d; });
  }
  const mark = (S, c) => (S.c === c ? (S.d < 0 ? ' ▼' : ' ▲') : '');
  const clickSort = (S, c) => { if (S.c !== c) { S.c = c; S.d = -1; } else if (S.d < 0) S.d = 1; else { S.c = null; S.d = -1; } };
  const FL2 = {};
  const FCOL2 = [['k', 'sel'], [2, 'txt'], [13, 'sel'], [3, 'sel'], [4, 'sel'], [5, 'min'], [6, 'min'], [7, 'min'], [8, 'min'], [9, 'min'], [11, 'sel'], [12, 'min'], [-1, ''], [-1, '']];
  const fOn2 = () => Object.keys(FL2).some((c) => FL2[c] !== '' && FL2[c] != null);
  const fcellOf = (F, uniq, at) => ([c, t]) => {
    const v = F[c] == null ? '' : F[c];
    if (!t) return '<th class="cb-fh"></th>';
    if (t === 'sel') return `<th class="cb-fh"><select data-${at}="${c}" aria-label="거르기"><option value="">전체</option>${uniq(c).map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></th>`;
    if (t === 'txt') return `<th class="cb-fh"><input data-${at}="${c}" type="search" placeholder="포함" value="${esc(v)}" aria-label="거르기"></th>`;
    return `<th class="cb-fh"><input data-${at}="${c}" type="number" min="0" step="any" placeholder="≥" value="${esc(v)}" aria-label="이상만"></th>`;
  };
  function pass(x, F = FL, C = FCOL) {
    for (const [c, t] of C) {
      const v = F[c]; if (v === '' || v == null || c === 'k' || c === -1) continue;
      if (t === 'sel' && !fval(x, c).includes(v)) return false;
      if (t === 'txt' && !String(x[c] || '').toUpperCase().includes(String(v).toUpperCase())) return false;
      if (t === 'min' && !(x[c] != null && x[c] >= +v)) return false;
    }
    return true;
  }
  try { tab = localStorage.getItem('cb-tab') || 'spec'; } catch (e) { /* 무시 */ }

  // 한 사양 줄: [두께, 폭, 상도색상, 소재구분, 구분, 재고, 월 판매 3개월, 6개월, 재고 개월수, 90일 넘은 재고, 평균 재고일수, 판정, 월 소재 필요, 품명(12/21 사용자 — 재고 · 판매 톤 큰 순, ' · ' 로)]
  const monTxt = (x) => (x[8] != null ? n1(x[8]) : (x[5] > 0.05 ? '판매 없음' : '-'));
  const tdMon = (x) => `<td class="${x[11] === '과잉' ? 'bad b' : ''}">${monTxt(x)}</td>`;

  function kpis() {
    const K = O.kpi, st = K.stock || 1;
    const k = (l, v, u, b, tone) => `<div class="kpi${tone ? ' tone-' + tone : ''}"><div class="l">${l}</div><div class="v${tone === 'bad' ? ' bv' : ''}">${v}<small>${u}</small></div><div class="b">${b}</div></div>`;
    return `<div class="kpis cb-k">${k('현재 재고', n0(K.stock), 't', `AZ ${n0(K.ty.AZ)} · MAC ${n0(K.ty.MAC)} · GI ${n0(K.ty.GI)}${K.stock - K.ty.AZ - K.ty.MAC - K.ty.GI >= 0.5 ? ` · 기타 ${n0(K.stock - K.ty.AZ - K.ty.MAC - K.ty.GI)}` : ''}`)}`
      + k('월 판매', n0(K.m3), 't', `최근 3개월 평균 · 6개월 평균 ${n0(K.m6)}t`)
      + k('재고 개월수', n1(K.mon), '개월', '재고 ÷ 월 판매(3개월)')
      + k('90일 넘은 재고', n0(K.o90), 't', `재고의 ${pct(K.o90 / st)}`, 'bad')
      + k('과잉 · 정체 재고', n0(K.ov), 't', `재고의 ${pct(K.ov / st)} · 과잉 = ${O.overM}개월치 이상, 정체 = 6개월 판매 없음`, 'bad') + '</div>';
  }

  // ① 사양별(엑셀 1시트)
  function grpCard() {
    const G = O.grp, S = (k) => G.reduce((a, g) => a + (g[k] || 0), 0), st = S('stock'), m3 = S('m3');
    const tr = (g, cls) => `<tr class="${cls || ''}"><td class="b">${esc(g.lab)}</td><td>${n0(g.n)}</td><td class="b">${n0(g.stock)}</td><td>${pct(g.share)}</td><td>${n0(g.m3)}</td><td>${n0(g.m6)}</td><td>${n1(g.mon)}</td><td>${n0(g.o90)}</td><td class="bad b">${n0(g.ov)}</td><td>${n0(g.ovn)}</td></tr>`;
    const tot = { lab: '합계', n: S('n'), stock: st, share: 1, m3, m6: S('m6'), mon: m3 ? st / m3 : null, o90: S('o90'), ov: S('ov'), ovn: S('ovn') };
    return card('cb-grp', '구분별', '공통 · 개별 = 계획재 사양표(TF 구매 Guide) · 주문재 = 사양표에 없는 사양',
      `<div class="scroll"><table class="t cb-t"><thead><tr><th>구분</th><th>재고 있는 사양</th><th>현재 재고</th><th>재고 비중</th><th>월 판매<br><small>3개월</small></th><th>월 판매<br><small>6개월</small></th><th>재고 개월수</th><th>90일 넘은 재고</th><th>과잉 · 정체 재고</th><th>과잉 · 정체 사양</th></tr></thead><tbody>${G.map((g) => tr(g)).join('')}${tr(tot, 'sum')}</tbody></table></div>`);
  }
  const HS = '<th>두께</th><th>폭</th><th>상도색상</th><th>품명</th><th>소재구분</th><th>구분</th><th>현재 재고</th><th>월 판매<br><small>3개월</small></th><th>월 판매<br><small>6개월</small></th><th>재고 개월수</th><th>90일 넘은 재고</th><th>평균 재고일수</th><th>판정</th>';
  const specTds = (x) => `<td>${x[0] != null ? x[0] : '-'}</td><td>${x[1] || '-'}</td><td>${esc(x[2])}</td><td class="cb-nm">${esc(x[13] || '-')}</td><td class="${x[3] === 'MAC' ? 'mac' : ''}">${esc(x[3])}</td><td>${esc(x[4])}</td><td class="b">${n1(x[5])}</td><td>${n1(x[6])}</td><td>${n1(x[7])}</td>${tdMon(x)}<td>${n1(x[9])}</td><td>${x[10] != null ? x[10] : '-'}</td><td>${jd(x[11])}</td>`;
  function topCard() {
    const T = O.top, s15 = T.rows.reduce((a, x) => a + x[5], 0);
    return card('cb-top', `과잉 · 정체 재고 큰 사양 ${T.rows.length}개`, `전체 ${n0(T.n)}개 · ${n0(T.t)}t 중 ${n0(s15)}t · 재고 많은 순`,
      `<div class="scroll"><table class="t cb-t"><thead><tr><th>순번</th>${HS}</tr></thead><tbody>${T.rows.map((x, i) => `<tr><td>${i + 1}</td>${specTds(x)}</tr>`).join('')}</tbody></table></div>`);
  }
  function allCard() {
    // 12/21 사용자 '공통 · 개별 · 사양표 밖으로 나누지 말고 전체로 바로 보이게' — 한 표, 두께 → 폭 내림차순(구분은 칸 · 거르기로)
    const ALL = O.specs.flatMap((g) => g.rows).sort((a, b) => ((b[0] == null ? -1 : b[0]) - (a[0] == null ? -1 : a[0])) || ((b[1] || 0) - (a[1] || 0)) || String(a[2]).localeCompare(String(b[2])) || (b[5] - a[5]));
    const base = onlyX ? ALL.filter((x) => x[11]) : ALL, rs = sortBy(base.filter((x) => pass(x)), SO);
    const sum = (k) => rs.reduce((a, x) => a + (x[k] || 0), 0), m3 = sum(6);
    let body = `<tr class="sum"><td colspan="6">${fOn() || onlyX ? '거른 결과' : '전체'} ${n0(rs.length)}사양</td><td>${n0(sum(5))}</td><td>${n0(m3)}</td><td>${n0(sum(7))}</td><td>${n1(m3 ? sum(5) / m3 : null)}</td><td>${n0(sum(9))}</td><td></td><td></td></tr>`;
    body += rs.map((x) => `<tr>${specTds(x)}</tr>`).join('') || '<tr><td colspan="13" class="muted">거른 조건에 맞는 사양 없음</td></tr>';
    const uniq = (c) => [...new Set(base.flatMap((x) => fval(x, c)))].sort((a, b) => (isNaN(+a) || isNaN(+b) ? a.localeCompare(b, 'ko') : +b - +a));
    const fcell = fcellOf(FL, uniq, 'fc');
    return card('cb-all', '전체 사양', `재고 있는 사양 + 계획재인데 재고 없는 사양 ${n0(ALL.length)}개 · 두께 → 폭 내림차순 · 머리 아래 칸에서 거르기(숫자 칸 = 그 값 이상) · 머리를 누르면 내림차순 → 오름차순`,
      `<div class="seg cb-f" role="group" aria-label="보기"><button type="button" data-x="0" aria-pressed="${!onlyX}">전체</button><button type="button" data-x="1" aria-pressed="${onlyX}">과잉 · 정체 · 재고 없음만</button>${fOn() ? '<button type="button" class="cb-fx">거르기 모두 풀기</button>' : ''}</div>`
      + `<div class="scroll cb-sc cb-frz"><table class="t cb-t"><thead><tr>${HS.split('</th>').filter(Boolean).map((h, i) => `<th class="cb-so" data-sc="${COLS[i]}" title="눌러서 내림차순 · 오름차순">${h.replace('<th>', '')}${mark(SO, COLS[i])}</th>`).join('')}</tr><tr class="cb-fr">${FCOL.map(fcell).join('')}</tr></thead><tbody>${body}</tbody></table></div>`);
  }

  // ② 소재별(엑셀 2시트)
  function typCard() {
    const GL = ['공통', '개별', '사양표 밖'], GN = { '사양표 밖': '주문재' }, T = O.typ;
    const tot = { t: '합계', g: GL.map((_, i) => [T.reduce((a, r) => a + r.g[i][0], 0), T.reduce((a, r) => a + r.g[i][1], 0)]), stock: T.reduce((a, r) => a + r.stock, 0), m3: T.reduce((a, r) => a + r.m3, 0) };
    tot.mon = tot.m3 ? tot.stock / tot.m3 : null;
    const tr = (r, cls) => `<tr class="${cls || ''}"><td class="b">${esc(r.t)}</td>${r.g.map(([a, b]) => `<td>${n0(a)}</td><td>${n0(b)}</td>`).join('')}<td class="b">${n0(r.stock)}</td><td class="b">${n0(r.m3)}</td><td>${n1(r.mon)}</td></tr>`;
    return card('cb-typ', '소재구분별', '소재구분 = 주문규격(SGLCC · A792 = AZ, SGMCC = MAC, SGCC = GI) · 월 판매 = 최근 3개월 평균',
      `<div class="scroll"><table class="t cb-t"><thead><tr><th rowspan="2">소재구분</th>${GL.map((g) => `<th colspan="2">${GN[g] || g}</th>`).join('')}<th colspan="3">계</th></tr><tr>${GL.map(() => '<th>재고</th><th>월 판매</th>').join('')}<th>재고</th><th>월 판매</th><th>재고 개월수</th></tr></thead><tbody>${T.map((r) => tr(r)).join('')}${tr(tot, 'sum')}</tbody></table></div>`);
  }
  function buyCard() {
    const B = O.buy, S = (f) => B.reduce((a, b) => a + (f(b) || 0), 0);
    const tr = (b, cls) => `<tr class="${cls || ''}"><td class="b wl">${esc(b.lab)}</td><td>${n0(b.n)}</td><td class="b">${n0(b.stock)}</td>${b.sp.map((v) => `<td>${n0(v)}</td>`).join('')}<td class="b">${n0(b.tot)}</td><td>${n1(b.mon)}</td><td>${n0(b.need)}</td><td>${b.mst != null ? n0(b.mst) : '-'}</td><td>${b.mpo != null ? n0(b.mpo) : '-'}</td></tr>`;
    const tot = { lab: '합계', n: S((b) => b.n), stock: S((b) => b.stock), sp: [0, 1, 2, 3].map((i) => S((b) => b.sp[i])), tot: S((b) => b.tot), need: S((b) => b.need), mst: S((b) => b.mst), mpo: S((b) => b.mpo) };
    tot.mon = tot.tot ? tot.stock / tot.tot : null;
    return card('cb-buy', '소재 구매구분별', '계획재 소재 구매 Guide 방식: 그 소재로 만든 제품의 재고 · 판매 · 소재',
      `<div class="scroll"><table class="t cb-t"><thead><tr><th rowspan="2">소재 구매구분</th><th rowspan="2">두께×폭 수</th><th rowspan="2">제품 재고</th><th colspan="5">월 판매(최근 3개월)</th><th rowspan="2">재고 개월수</th><th rowspan="2">월 소재 필요</th><th rowspan="2">소재 재고</th><th rowspan="2">발주 후 미입고</th></tr>`
      + `<tr><th>계획재</th><th>주문재 AZ</th><th>주문재 MAC</th><th>주문재 GI · 기타</th><th>계</th></tr></thead><tbody>${B.map((b) => tr(b)).join('')}${tr(tot, 'sum')}</tbody></table></div>`
      + '<p class="small">월 소재 필요 = 월 판매(3개월) × 컬러 수율(AZ · MAC 는 도금 수율도 곱함) · 소재 재고 · 발주 후 미입고 = MES 소재재고 · 소재 발주현황 합(수입 FH · 서림 GI 두께×폭만 — 계획재 탭 소재 재고 수준과 같은 값)</p>');
  }
  function twCard() {
    const BL = { '수입 FH': '수입 FH', '서림 GI': '서림 GI', '미표기': '미표기(포스코 GI · 자가재 F/H)', '사양표 밖': '주문재만' };
    let body = '';
    for (const b of Object.keys(BL)) {
      const F = fOn2(), L0 = O.tw.filter((g) => g.buy === b);
      const L = F ? L0.filter((g) => (!FL2.k || g.k === FL2.k) && g.rows.some((x) => pass(x, FL2, FCOL2))) : L0; if (!L.length) continue;
      const op = openB.has(b) || F, S = (k) => L0.reduce((a, g) => a + (g[k] || 0), 0), m3 = S('m3');
      const fr = F ? L.flatMap((g) => g.rows.filter((x) => pass(x, FL2, FCOL2))) : [];
      body += `<tr class="grp cb-bx" data-b="${esc(b)}" aria-expanded="${op}"><td colspan="5" class="b cb-gw">${op ? '▾' : '▸'} ${esc(BL[b])} <span class="cb-gs">${L0.length}개 두께×폭${F ? ` · 거른 결과 ${L.length}개 두께×폭 ${fr.length}사양 ${n0(fr.reduce((a, x) => a + x[5], 0))}t` : ''}</span></td><td class="b">${n0(S('stock'))}</td><td>${n0(m3)}</td><td>${n0(S('m6'))}</td><td>${n1(m3 ? S('stock') / m3 : null)}</td><td>${n0(S('o90'))}</td><td></td><td>${n0(S('need'))}</td><td>${L.some((g) => g.mst != null) ? n0(S('mst')) : '-'}</td><td>${L.some((g) => g.mpo != null) ? n0(S('mpo')) : '-'}</td></tr>`;
      if (!op) continue;
      const GK = { 5: 'stock', 6: 'm3', 7: 'm6', 8: 'mon', 9: 'o90', 12: 'need', mst: 'mst', mpo: 'mpo' };
      const LS = SO2.c != null && GK[SO2.c] ? [...L].sort((a, b) => { const x = a[GK[SO2.c]], y = b[GK[SO2.c]]; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x - y) * SO2.d; })
        : SO2.c === 'k' ? [...L].sort((a, b) => (parseFloat(a.k) - parseFloat(b.k) || parseInt(a.k.split('×')[1]) - parseInt(b.k.split('×')[1])) * SO2.d) : L;
      for (const g of LS) {
        const id = `${b}|${g.k}`, o2 = openT.has(id) || F, gl = Object.entries(g.cnt).filter(([, n]) => n).map(([j, n]) => `${j} ${n}`).join(' · ');
        body += `<tr class="cb-tx" data-t="${esc(id)}" aria-expanded="${o2}"><td class="b">${o2 ? '▾' : '▸'} ${esc(g.k)}</td><td colspan="3" class="cb-al">${g.alloy ? `적용 ${esc(g.alloy)}` : ''}</td><td>${g.rows.length}사양</td><td class="b">${n0(g.stock)}</td><td>${n0(g.m3)}</td><td>${n0(g.m6)}</td><td class="${g.mon != null && g.mon >= O.overM ? 'bad b' : ''}">${g.mon != null ? n1(g.mon) : (g.stock > 0.05 ? '판매 없음' : '-')}</td><td>${n0(g.o90)}</td><td class="cb-gl">${esc(gl)}</td><td>${n0(g.need)}</td><td>${g.mst != null ? n0(g.mst) : '-'}</td><td>${g.mpo != null ? n0(g.mpo) : '-'}</td></tr>`;
        if (o2) body += sortBy(F ? g.rows.filter((x) => pass(x, FL2, FCOL2)) : g.rows, SO2).map((x) => `<tr class="cb-sp"><td>${esc(g.k)}</td><td>${esc(x[2])}</td><td class="cb-nm">${esc(x[13] || '-')}</td><td class="${x[3] === 'MAC' ? 'mac' : ''}">${esc(x[3])}</td><td>${esc(x[4])}</td><td>${n1(x[5])}</td><td>${n1(x[6])}</td><td>${n1(x[7])}</td>${tdMon(x)}<td>${n1(x[9])}</td><td>${jd(x[11])}</td><td>${n1(x[12])}</td><td></td><td></td></tr>`).join('');
      }
    }
    if (fOn2() && !body) body = '<tr><td colspan="14" class="muted">거른 조건에 맞는 사양 없음</td></tr>';
    const all = O.tw.flatMap((g) => g.rows.map((x) => Object.assign([...x], { k: g.k })));
    const uniq = (c) => [...new Set(c === 'k' ? O.tw.map((g) => g.k) : all.flatMap((x) => fval(x, c)))].sort((a, b) => { const na = parseFloat(a), nb = parseFloat(b); return isNaN(na) || isNaN(nb) ? a.localeCompare(b, 'ko') : (nb - na) || (parseInt(String(b).split('×')[1]) - parseInt(String(a).split('×')[1])); });
    const fcell = fcellOf(FL2, uniq, 'fc2');
    return card('cb-tw', '두께×폭별', '구매구분 → 두께 → 폭 내림차순 · 구매구분 줄 · 두께×폭 줄을 누르면 펼침(사양 = 상도색상 × 품명 × 소재구분) · 머리 아래 칸에서 거르기(숫자 칸 = 그 값 이상) · 머리를 누르면 두께×폭 줄 · 사양 줄 모두 그 칸 내림차순 → 오름차순',
      (fOn2() ? '<div class="seg cb-f"><button type="button" class="cb-fx2">거르기 모두 풀기</button></div>' : '')
      + `<div class="scroll cb-sc"><table class="t cb-t"><thead><tr><th rowspan="2" class="cb-so" data-sc2="k" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">두께×폭${mark(SO2, 'k')}</th><th rowspan="2" class="cb-so" data-sc2="2" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">상도색상${mark(SO2, 2)}</th><th rowspan="2" class="cb-so" data-sc2="13" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">품명${mark(SO2, 13)}</th><th rowspan="2" class="cb-so" data-sc2="3" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">소재구분${mark(SO2, 3)}</th><th rowspan="2" class="cb-so" data-sc2="4" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">구분${mark(SO2, 4)}</th><th rowspan="2" class="cb-so" data-sc2="5" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">제품 재고${mark(SO2, 5)}</th><th colspan="2">월 판매</th><th rowspan="2" class="cb-so" data-sc2="8" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">재고 개월수${mark(SO2, 8)}</th><th rowspan="2" class="cb-so" data-sc2="9" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">90일 넘은 재고${mark(SO2, 9)}</th><th rowspan="2" class="cb-so" data-sc2="11" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">판정${mark(SO2, 11)}</th><th rowspan="2" class="cb-so" data-sc2="12" title="두께×폭 줄 · 사양 줄을 눌러서 내림차순 · 오름차순">월 소재 필요${mark(SO2, 12)}</th><th rowspan="2" class="cb-so" data-sc2="mst" title="두께×폭 줄을 눌러서 내림차순 · 오름차순">소재 재고${mark(SO2, 'mst')}</th><th rowspan="2" class="cb-so" data-sc2="mpo" title="두께×폭 줄을 눌러서 내림차순 · 오름차순">발주 후 미입고${mark(SO2, 'mpo')}</th></tr><tr><th class="cb-so" data-sc2="6" title="눌러서 내림차순 · 오름차순">3개월${mark(SO2, 6)}</th><th class="cb-so" data-sc2="7" title="눌러서 내림차순 · 오름차순">6개월${mark(SO2, 7)}</th></tr><tr class="cb-fr">${FCOL2.map(fcell).join('')}</tr></thead><tbody>${body}</tbody></table></div>`);
  }

  function render() {
    const TB = [['spec', '사양별'], ['mat', '소재별']];
    $('ca-meta').innerHTML = `재고 <b>${md(O.asof)}</b> 아침 MES · 판매 = 컬러건재판매그룹 출하(최근 3개월 ${md(O.s3[0])}~${md(O.s3[1])}, 6개월 ${md(O.s6[0])}~) · 재고 개월수 = 재고 ÷ 최근 3개월 월평균 판매`;
    $('ca-main').innerHTML = kpis()
      + `<nav class="ps-tabs" role="tablist" aria-label="컬러건재 재고">${TB.map(([k, l]) => `<button type="button" role="tab" data-tb="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</nav>`
      + `<div data-tp="spec"${tab === 'spec' ? '' : ' hidden'}>${grpCard()}${topCard()}${allCard()}</div>`
      + `<div data-tp="mat"${tab === 'mat' ? '' : ' hidden'}>${typCard()}${buyCard()}${twCard()}</div>`;
    wire();
  }
  function freeze() {                                                   // 12/21 사용자 '틀 고정 똑바로' — 머리 줄 높이를 재어 겹치지 않게, 전체 사양은 왼쪽 3칸도
    document.querySelectorAll('#ca-main .cb-sc table').forEach((t) => {
      let y = 0;
      t.querySelectorAll('thead tr').forEach((tr) => { tr.querySelectorAll('th').forEach((th) => { th.style.top = y + 'px'; }); y += tr.getBoundingClientRect().height; });
      if (!t.closest('.cb-frz')) return;
      const first = t.querySelector('tbody tr:not(.sum)') || t.querySelector('thead tr'); if (!first) return;
      const w = [...first.children].slice(0, 3).map((c) => c.getBoundingClientRect().width);
      const L = [0, w[0], w[0] + w[1]];
      t.querySelectorAll('tr').forEach((tr) => { if (tr.classList.contains('sum')) { const c = tr.children[0]; c.style.left = '0px'; c.classList.add('cb-lk'); return; }
        [...tr.children].slice(0, 3).forEach((c, i) => { c.style.left = L[i] + 'px'; c.classList.add('cb-lk'); }); });
    });
  }
  function wire() {
    freeze();
    document.querySelectorAll('.ps-tabs button').forEach((b) => (b.onclick = () => { tab = b.dataset.tb; try { localStorage.setItem('cb-tab', tab); } catch (e) { /* 무시 */ } render(); }));
    document.querySelectorAll('#cb-all tr.cb-gx').forEach((t) => (t.onclick = () => { const k = t.dataset.g; openG.has(k) ? openG.delete(k) : openG.add(k); $('cb-all').outerHTML = allCard(); wire(); }));
    document.querySelectorAll('#cb-all .cb-f button[data-x]').forEach((b) => (b.onclick = () => { onlyX = b.dataset.x === '1'; $('cb-all').outerHTML = allCard(); wire(); }));
    const reAll = (foc) => { $('cb-all').outerHTML = allCard(); wire(); if (foc) { const e = document.querySelector(`#cb-all [data-fc="${foc}"]`); if (e) { e.focus(); if (e.setSelectionRange && e.type === 'search') e.setSelectionRange(e.value.length, e.value.length); } } };
    document.querySelectorAll('#cb-all [data-fc]').forEach((e) => {
      const c = e.dataset.fc;
      if (e.tagName === 'SELECT') e.onchange = () => { FL[c] = e.value; reAll(c); };
      else { let tm = null; e.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { FL[c] = e.value; reAll(c); }, 350); }; }
    });
    const fx = document.querySelector('#cb-all .cb-fx'); if (fx) fx.onclick = () => { for (const k of Object.keys(FL)) delete FL[k]; reAll(); };
    const reTw = (foc) => { $('cb-tw').outerHTML = twCard(); wire(); if (foc) { const e = document.querySelector(`#cb-tw [data-fc2="${foc}"]`); if (e) { e.focus(); if (e.setSelectionRange && e.type === 'search') e.setSelectionRange(e.value.length, e.value.length); } } };
    document.querySelectorAll('#cb-tw [data-fc2]').forEach((e) => {
      const c = e.dataset.fc2;
      if (e.tagName === 'SELECT') e.onchange = () => { FL2[c] = e.value; reTw(c); };
      else { let tm = null; e.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { FL2[c] = e.value; reTw(c); }, 350); }; }
    });
    document.querySelectorAll('#cb-all th[data-sc]').forEach((th) => (th.onclick = () => { const c = th.dataset.sc; clickSort(SO, c === 'k' ? c : +c); reAll(); }));
    document.querySelectorAll('#cb-tw th[data-sc2]').forEach((th) => (th.onclick = () => { const c = th.dataset.sc2; clickSort(SO2, isNaN(+c) ? c : +c); reTw(); }));
    const fx2 = document.querySelector('#cb-tw .cb-fx2'); if (fx2) fx2.onclick = () => { for (const k of Object.keys(FL2)) delete FL2[k]; reTw(); };
    document.querySelectorAll('#cb-tw tr.cb-bx').forEach((t) => (t.onclick = () => { const k = t.dataset.b; openB.has(k) ? openB.delete(k) : openB.add(k); $('cb-tw').outerHTML = twCard(); wire(); }));
    document.querySelectorAll('#cb-tw tr.cb-tx').forEach((t) => (t.onclick = () => { const k = t.dataset.t; openT.has(k) ? openT.delete(k) : openT.add(k); $('cb-tw').outerHTML = twCard(); wire(); }));
  }

  let env = null;
  const envReady = GP.latest('cb_stock.enc.json');
  async function unlock(pw) {
    if (!env) env = await envReady;
    if (pw) { $('ca-lockbox').hidden = true; $('ca-skel').hidden = false; }
    try { O = await GP.decryptJSON(env, pw); try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ } await UI.ready(); render(); }
    catch (e) { console.error(e); $('ca-lockbox').hidden = false; $('ca-skel').hidden = true; $('ca-form').hidden = false; $('ca-msg').textContent = pw ? '암호가 맞지 않습니다' : ''; }
  }
  $('ca-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('ca-pw').value); });
  envReady.then((e) => { if (!e) throw new Error();
    env = e; let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ }
    if (s) unlock(s); else $('ca-form').hidden = false;
  }).catch(() => { $('ca-msg').textContent = '자료를 찾을 수 없습니다'; });
})();
