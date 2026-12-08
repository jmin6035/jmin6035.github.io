/* 판생 계획 단계 2(12/3, 「도금 관리」 91 2-C · 2-D · 2-E): 엑셀 시트 양식 그대로 보는 표 셋 — 회의(60) · 도금제품재고(61) · 세부판매계획(70).
   자료 = published/pan_meet.enc.json(tools/pan_meet.py, 원본 xlsb 저장값). 읽기 전용: 입력 칸 · 조정 원장 · 판 고정 단추는 아직 없음(담당자 입력은 엑셀 그대로 보임).
   plan.js 는 PANMEET.meet / stock / sales 가 준 글자를 탭에 넣고, 단추 눌림은 이 파일이 자기 상자(#pm-*)만 다시 그림. */
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f3 = (v) => (v == null ? '' : Math.abs(v) < 0.0005 ? '-' : v.toLocaleString('ko-KR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
  const f0 = (v) => (v == null ? '' : Math.abs(v) < 0.5 ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const sg0 = (v) => (Math.abs(v) < 0.5 ? '' : (v > 0 ? '+' : '') + Math.round(v).toLocaleString('ko-KR')), sg3 = (v) => (v == null ? '' : Math.abs(v) < 0.0005 ? '-' : (v > 0 ? '+' : '') + f3(v));
  let B = null; const st = { open: {}, zero: false, more: false };
  const SUM = new Set([20, 31, 48, 59, 60, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90]);
  const BIG = new Set([20, 31, 48, 60, 74, 78, 87]);
  /* 처음 펼친 칸(엑셀 보이는 열): 마감 달 · 당월 · 익월은 비교 칸까지, 그 뒤 달은 생산 · 판매 · 재고만. 달 머리를 누르면 16칸 전부 */
  const SLOT = { pre: [3, 10, 15], cur: [3, 4, 6, 10, 13, 15], nxt: [3, 6, 10, 13, 15], far: [3, 10, 15], all: [...Array(16).keys()] };   /* 1366 폭에 가로로 밀지 않고 들어오는 칸 수(24)로 줄임 — 달 머리를 누르면 16칸 전부 */
  const role = (M, k) => { const cm = (B.meet.curMonth || '2026-12'); if (k === 'Y2026') return 'far'; if (k < cm) return k === prevOf(cm) ? 'pre' : 'none'; if (k === cm) return 'cur'; if (k === nextOf(cm)) return 'nxt'; return k <= (st.more ? '2027-12' : nextOf(nextOf(cm))) ? 'far' : 'none'; };
  const nextOf = (k) => { const [y, m] = k.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
  const prevOf = (k) => { const [y, m] = k.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
  const slots = (m) => { const r = role(B.meet, m.k); return st.open[m.k] ? SLOT.all : (SLOT[r] || []); };
  const lab = (rw) => { const i = rw.nm.findIndex((x) => x); return i < 0 ? ['', 0] : [rw.nm[i], i]; };
  const hd = (m, j) => { const a = m.h6[j]; let b = String(m.h7[j] == null ? '' : m.h7[j]).replace(/^\d+월판생/, '판생').replace('2차R/P', 'R/P'); if (m.k < (B.meet.curMonth || '2026-12') && m.k !== 'Y2026' && [3, 10, 15].includes(j)) b = '실적';   /* 마감 달 · 지난 달은 값이 실적 — 엑셀 머리 '계획' 은 손으로 안 바꾼 것(91 2-C 월 마감 자동 덮기) */ return `<small>${j < 7 ? '생산' : j < 14 ? '판매' : '재고'}</small>` + esc(b || ''); };

  /* 재고 사슬 · 라인 합 · 음수 재고를 화면 값에서 다시 셈(관문 P51 이 파이썬 쪽 값과 대조) */
  function checks(D) {
    const ms = D.months, tol = 0.0005, bad = [], neg = [], idx = {}; ms.forEach((m, i) => { idx[m.k] = i; });
    for (const rw of D.rows) { if (SUM.has(rw.r)) continue; for (let i = 1; i < ms.length; i++) { if (ms[i].k === 'Y2026' || ms[i].k < '2026-11') continue; const pi = i - 1 - (ms[i - 1].k === 'Y2026' ? 1 : 0), a = rw.v[pi][15], b = rw.v[i]; if (a == null || b[3] == null || b[10] == null || b[15] == null) continue; if (Math.abs(a + b[3] - b[10] - b[15]) > tol) bad.push([rw.r, ms[i].k]); } }
    for (const rw of D.rows) if (rw.r >= 8 && rw.r <= 74) for (let i = idx['2026-11']; i < ms.length; i++) if (rw.v[i][15] != null && rw.v[i][15] < -tol) neg.push([rw.r, ms[i].k]);
    const t = D.rows.find((r) => r.r === 60), ln = {}; for (const k of ['2026-11', '2026-12', '2027-01']) { const i = idx[k]; ln[k] = Math.round((D.line['212'][i][3] + D.line['213'][i][3] - t.v[i][3]) * 1000) / 1000; }
    return { bad, neg, ln };
  }

  function meetBox() {
    const D = B.meet, ms = D.months.filter((m) => role(D, m.k) !== 'none'), C = checks(D);
    const rows = D.rows.filter((rw) => rw.nm.some((x) => x)), z = (rw) => !SUM.has(rw.r) && ms.every((m) => slots(m).every((j) => !rw.v[D.months.indexOf(m)][j] || Math.abs(rw.v[D.months.indexOf(m)][j]) < 0.0005));
    const nz = rows.filter(z).length;
    const head1 = ms.map((m) => `<th colspan="${slots(m).length}" class="pmh" data-pm-m="${m.k}" role="button" tabindex="0" aria-expanded="${!!st.open[m.k]}" title="누르면 ${st.open[m.k] ? '줄이기' : '16칸 전부 펴기'}">${esc(m.lab)}</th>`).join('');
    const head2 = ms.map((m) => slots(m).map((j) => `<th class="${j >= 7 && j <= 13 ? 'pms' : ''}">${hd(m, j)}</th>`).join('')).join('');
    const body = rows.filter((rw) => st.zero || !z(rw)).map((rw) => { const [nm, ind] = lab(rw), big = BIG.has(rw.r), sub = SUM.has(rw.r);
      return `<tr class="${big ? 'sum' : sub ? 'dsub' : ''}"><th scope="row" class="pmn" style="padding-left:${6 + ind * 10}px">${esc(nm)}</th>${(() => { const xa = XA('회의', 'F' + rw.r); return `<td class="pmf${xa.cls}"${xa.at}>${rw.fit == null ? '' : f3(rw.fit)}</td>`; })()}${ms.map((m) => slots(m).map((j) => { const v = rw.v[D.months.indexOf(m)][j]; const cmp = [4, 5, 6, 11, 12, 13].includes(j); const xa = XA('회의', XLF_CL(m.c0 + j) + rw.r); return `<td class="${cmp && v != null && v < -0.0005 ? 'bad' : ''}${xa.cls}"${xa.at}>${cmp ? sg3(v) : f3(v)}</td>`; }).join('')).join('')}</tr>`; }).join('');
    const chip = (ok, t) => `<span class="pmc ${ok ? 'ok' : 'bad'}">${t}</span>`;
    return `<section class="pn pmw" id="pm-meet"><header><h2>회의<small class="mo">${esc(String(D.asOf || '').replace(/^[\s-]+/, ''))}</small></h2><span class="u">천톤, 「도금 관리」 엑셀 회의 시트(60) 양식 그대로, 달 머리를 누르면 16칸 전부</span>
      <span class="dbt"><button type="button" class="x0" data-pm-more="1" aria-pressed="${st.more}">이후 달 ${st.more ? '접기' : `${D.months.filter((m) => m.k > nextOf(nextOf(D.curMonth || '2026-12')) && m.k <= '2027-12' && m.k !== 'Y2026').length}개 펼치기`}</button>${nz ? `<button type="button" class="x0" data-pm-z="1" aria-pressed="${st.zero}">0 줄 ${nz}개 ${st.zero ? '접기' : '펼치기'}</button>` : ''}</span></header>
      <p class="pmk">${chip(!C.bad.length, `재고 사슬 어긋남 ${C.bad.length}칸${C.bad.length ? ` (${[...new Set(C.bad.map((x) => x[1]))].join(' · ')} 엑셀 값)` : ''}`)}${chip(!C.neg.length, `음수 재고 ${C.neg.length}칸`)}${chip(Object.values(C.ln).every((x) => Math.abs(x) < 0.0005), `라인 합 − 도금 계 ${Object.entries(C.ln).map(([k, v]) => `${+k.slice(5)}월 ${sg3(v)}`).join(' · ')}`)}</p>
      ${xBar('회의')}<div class="xw pmx"><table class="t gt pmt"><thead><tr><th rowspan="2" class="pmn">(천톤)</th><th rowspan="2">적정<small>재고</small></th>${head1}</tr><tr>${head2}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  }

  function sheetBox(id, title, sub, S, r0, r1, cols) {
    const rows = S.rows.filter((x) => x.r >= r0 && x.r <= r1), H = (r) => (S.rows.find((x) => x.r === r) || { v: {} }).v;
    return { rows, H };
  }
  function stockBox() {
    const S = B.s61; if (!S) return '';
    const R = (r) => (S.rows.find((x) => x.r === r) || { v: {} }).v;
    /* 12/7 사용자 '똑같이 나오는 게 왜 · 3/6/9 는 뭔지': 엑셀 M · N 열은 모든 줄에서 K · L 과 같은 값(엑셀 수식이 같은 칸을 다시 가리킴)이라 접음. 표 2 머리(엑셀 27 · 28줄)는 담당자가 안 고친 옛 글자(9월 두 번 · 10월 · 모두 '11월 판생')라 표 1 머리(7 · 8줄)를 씀 — 두 표 열은 같은 뜻(표 2 = 표 1 재집계) */
    const DUP = ['M', 'N'].filter((c, i) => S.rows.filter((x) => typeof x.v.K === 'number' || typeof x.v.L === 'number').every((x) => x.v[c] === x.v[['K', 'L'][i]])), C = 'EFGHIJKLMNOPQRS'.split('').filter((c) => !DUP.includes(c)).filter((c) => R(7)[c] || R(8)[c] || S.rows.some((x) => typeof x.v[c] === 'number' && Math.abs(x.v[c]) >= 0.0005));   /* 머리도 값도 없는 열(엑셀 S) 뺌 */
    const tab = (t, h6, h7, h8, r0, r1) => { const body = S.rows.filter((x) => x.r >= r0 && x.r <= r1).map((x) => { const v = x.v, nm = v.B || v.C || v.D || '', ind = v.B ? 0 : v.C ? 1 : 2, big = !!v.B; return `<tr class="${big ? 'sum' : ''}"><th scope="row" class="pmn" style="padding-left:${6 + ind * 12}px">${esc(nm)}</th>${C.map((c) => { const x2 = v[c]; const cm = (c === 'P' || c === 'Q'), xa = XA('제품재고', c + x.r); return `<td class="${cm && x2 < -0.0005 ? 'bad' : ''}${xa.cls}"${xa.at}>${typeof x2 === 'number' ? (cm ? sg3(x2) : f3(x2)) : esc(x2 || '')}</td>`; }).join('')}</tr>`; }).join('');
      const g = (r) => R(r); const head = (r6, r7, r8) => `<tr><th rowspan="3" class="pmn">(천톤)</th>${C.map((c) => `<th>${esc([R(r6)[c], R(r7)[c]].filter(Boolean).join(' '))}<small>${esc(String(R(r8)[c] || '').replace(/\n/g, ' '))}</small></th>`).join('')}</tr>`;
      return `<h3 class="pmh3">${esc(t)}</h3><div class="xw pmx"><table class="t gt pmt"><thead><tr><th class="pmn">(천톤)</th>${C.map((c) => `<th>${esc([R(h6)[c], R(h7)[c]].filter(Boolean).join(' '))}<small>${esc(String(R(h8)[c] || '').replace(/\n/g, ' '))}</small></th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`; };
    const o1 = R(9).O, o2 = R(29).O, es = R(22).O, note = typeof o1 === 'number' && typeof o2 === 'number' && Math.abs(o1 - o2) > 0.0005 ? `<p class="u" id="pm-snote">표2 총 계 전망 ${f3(o2)} 대 표1 ${f3(o1)}: 차 ${f3(o1 - o2)} = e-Sale ${f3(es)}(엑셀 표2 총 계가 e-Sale 줄을 안 더함 — 우리는 표1 값으로 봄)</p>` : '';
    return `<section class="pn pmw" id="pm-stock"><header><h2>제품재고<small class="mo">${esc(R(2).B || '')}</small></h2><span class="u">천톤(엑셀 머리는 '톤'이나 값이 천톤), ${esc(String(R(3).B || '').trim())}, 도금제품재고 시트(61) 양식 그대로. 왼쪽 실적 열 = 24 · 25년 말과 26년 3 · 6 · 9월 분기 말 기준점${DUP.length ? `, 엑셀 ${DUP.join(' · ')} 열은 K · L 열과 같은 값이라 뺌` : ''}</span></header>
      ${xBar('제품재고')}${tab('1. 부서별', 6, 7, 8, 9, 23)}${tab('2. 제품별', 6, 7, 8, 29, 45)}${note}</section>`;
  }
  /* 12/7 사용자 '세부판매계획에서 바꾸는 걸로 · 가동포털 세부판매계획처럼 상세하게': 부서 묶음(도금판매 · 도금수출 · 자동차) → 강종 묶음 → 용도 · 지역 줄 → (도금수출) 포트 줄.
     어느 줄이 어느 계에 드는지는 엑셀 계 줄 수식이 가리키는 줄(pan_xlf) 그대로. 달은 10 · 11월 실적, 12 · 1 · 2 · 3월, 끝에 4분기 · 2026 · 2027년. 상세 줄을 고치면 계 · 회의 대조 · 판매계획 3달 판이 같이 바뀜 */
  const SECS = [[114, 149, '도금판매'], [150, 235, '도금수출'], [236, 266, '자동차강판판매']], MCOL = [['BD', '10월', 1], ['BG', '11월', 1], ['BJ', '12월'], ['BS', "'27년 1월"], ['BV', '2월'], ['BY', '3월'], ['BM', '4분기', 2], ['N', '2026년', 2], ['CF', '2027년', 2]];
  const GRK = { 'MAC': 'MAC', 'A Z': 'AZ', 'AZ': 'AZ', '일반 AL': 'AL' }, PM = { BJ: '2026-12', BS: '2027-01', BV: '2027-02' };
  let SALE = null;
  function tree70() {
    const S = B.s70, by = {}; S.rows.forEach((r) => { by[r.r] = r; }); const F7 = XB && XB.sheets['세부판매계획'] ? XB.sheets['세부판매계획'].f : {}, ref = {};
    for (const r of S.rows) { const js = F7['BJ' + r.r] || F7['BS' + r.r] || F7['K' + r.r]; if (!js) continue; const z = new Set(); for (const m of js.matchAll(/G\(null,"[A-Z]+(\d+)"\)/g)) z.add(+m[1]); for (const m of js.matchAll(/R\(null,"[A-Z]+(\d+)","[A-Z]+(\d+)"\)/g)) for (let q = +m[1]; q <= +m[2]; q++) z.add(q); ref[r.r] = [...z].filter((x) => by[x] && x !== r.r); }
    const par = {}; for (const p9 of Object.keys(ref).map(Number).sort((x, y) => x - y)) for (const c of ref[p9]) { const sec = SECS.find((z) => c >= z[0] && c <= z[1]); if (!sec || p9 < sec[0] || p9 > sec[1]) continue; if (par[c] == null || (par[c] < c && p9 > c) || (p9 > c && p9 < par[c])) par[c] = p9; }
    const kids = {}; for (const c in par) (kids[par[c]] = kids[par[c]] || []).push(+c); for (const k in kids) kids[k].sort((x, y) => x - y);
    return { by, kids, par };
  }
  const v70 = (rw, c) => (rw && rw.v[c] != null ? rw.v[c] : null), lab70 = (rw) => String(rw.lab[rw.lab.length - 1] || '').replace(/^[\s]+/, '');
  /* 12/7 사용자 '포트별로 비율을 정해 가동을 배치 → 이때 필요하니 소재 발주를 언제 해야 된다까지 · 포트마다 소재 발주처가 다르니 그것까지 · 유기적으로':
     포트 톤 = 세부판매 지역 값(고치면 바로) × 포트 비율(가동포털 세부판매계획), 소재 필요일 = 입항 첫날 − 2일(주문진도 필요 입고일과 같은 규칙),
     발주 마감 = 필요일 − 그 포트 실제 리드타임(소재 발주 원장 fh_po: 발주일 → 계약 필요일 중앙값, 없으면 도금수출 전체 중앙값), 공급사 = 그 포트 실제 발주 업체(발주번호 앞 두 자리),
     이미 발주 = 그 포트 · 그 달 필요일 계약에 묶인 소재 발주 톤 */
  let PO = null; const SUPN = { P2: '포스코(포항)', P1: '포스코(광양)', V3: '연산강철', '8C': '연산강철', DX: '국풍냉연', '8A': 'ZHONGPU', CA: '동국씨엠' };
  const poIdx = () => { if (!PO || PO.__i) return PO && PO.__i; const own = {}; for (const [k, lst] of Object.entries(PO.ord || {})) for (const po of lst) own[po] = k; const by = {}, all = [];
    for (const [po, v] of Object.entries(PO.po || {})) { const [, t, grp, dst, , , need] = v; if (grp !== '도금수출' || !own[po] || !dst) continue; const [, , sup, od] = own[po].split('|'); const z = by[dst] = by[dst] || { t: 0, sup: {}, lead: [], need: {} }; z.t += t || 0; z.sup[sup] = (z.sup[sup] || 0) + (t || 0);
      const L = need && od ? Math.round((new Date(need.slice(0, 10)) - new Date(od.slice(0, 10))) / 864e5) : null; if (L != null && L > 0 && L < 200) { z.lead.push(L); all.push(L); } if (need) z.need[need.slice(0, 7)] = (z.need[need.slice(0, 7)] || 0) + (t || 0); }
    const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; }; PO.__i = { by, med, all: med(all) }; return PO.__i; };
  function poBox(T) {
    const I = poIdx(); if (!SALE || !I) return ''; const MS = ['2026-12', '2027-01', '2027-02'], COLM = { '2026-12': 'BJ', '2027-01': 'BS' }, today = new Date(String(PO.asOf || new Date().toISOString()).slice(0, 10)), md = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
    const regRow = (grade, reg) => { for (const rw of B.s70.rows) { if (rw.r < SECS[1][0] || rw.r > SECS[1][1] || lab70(rw) !== reg) continue; let p9 = T.par[rw.r]; while (p9 != null) { if (GRK[lab70(T.by[p9])] === grade) return rw; p9 = T.par[p9]; } } return null; };
    let nLate = 0, nSoon = 0; const GR = [['MAC', 'MAC'], ['AZ', 'AZ'], ['AL', '일반 AL']];
    const body = GR.map(([gk, gl]) => { const G = (SALE.cg || []).filter((g) => g.grade === gk); if (!G.length) return ''; let rows = '';
      for (const g of G) { const rw = regRow(gk, g.reg), tot = g.ports.reduce((q, p9) => q + p9.share, 0) || 1;
        for (const p9 of g.ports.slice().sort((x, y) => y.share - x.share)) { const z = I.by[p9.port] || null, lead = (z && I.med(z.lead)) || I.all, sup = z ? Object.entries(z.sup).sort((x, y) => y[1] - x[1]).map(([k]) => SUPN[k] || k) : [];
          const cells = MS.map((m) => { const col = COLM[m], reg = col && rw ? v70(rw, col) : null, t = reg != null ? (reg || 0) * p9.share / tot : (p9.t[m] || 0); if (t < 0.5) return '<td class="s7b">-</td><td>-</td><td>-</td>';
            const a = p9.arr ? p9.arr.a : 1, need = new Date(+m.slice(0, 4), +m.slice(5) - 1, a - 2), dl = new Date(need - lead * 864e5), done = z ? (z.need[m] || 0) : 0, more = Math.max(0, t - done), late = more > 0.5 && dl < today, soon = more > 0.5 && !late && dl - today < 14 * 864e5; if (late) nLate++; if (soon) nSoon++;
            return `<td class="s7b">${f0(t)}<small>입항 ${p9.arr ? `${+m.slice(5)}/${p9.arr.a}` : '?'}</small></td><td class="${late ? 'bad' : soon ? 'warn' : ''}">${md(dl)}<small>${late ? '마감 경과' : soon ? '2주 안' : '여유'}</small></td><td class="${more > 0.5 ? (late ? 'bad' : '') : ''}">${f0(more)}${done > 0.5 ? `<small>기발주 ${f0(done)}</small>` : ''}</td>`; }).join('');
          if (!/[0-9]/.test(cells.replace(/<small>.*?<\/small>/g, ''))) continue;
          rows += `<tr><th scope="row" class="pmn">${esc(p9.port)}<small>${esc(g.reg)} ${Math.round(p9.share / tot * 100)}%</small></th><td>${sup.length ? esc(sup.join(' · ')) : '실적 없음'}</td><td>${lead}일${z && z.lead.length ? '' : '<small>전체 값</small>'}</td>${cells}</tr>`; } }
      return rows ? `<tr class="s7sec"><th scope="row" class="pmn" colspan="${3 + MS.length * 3}">${gl}</th></tr>${rows}` : ''; }).join('');
    return `<h3 class="pmh3">도금수출 포트 → 소재 발주<small>마감 경과 ${nLate} · 2주 안 ${nSoon} — 포트 톤 = 위 지역 값 × 포트 비율, 소재 필요일 = 입항 첫날 − 2일, 발주 마감 = 필요일 − 그 포트 실제 리드타임(발주일 → 필요일 중앙값), 공급사 = 그 포트 실제 발주 업체</small></h3>
      <div class="xw pmx s7po"><table class="t gt pmt"><thead><tr><th rowspan="2" class="pmn">포트</th><th rowspan="2">소재 공급사<small>실적</small></th><th rowspan="2">리드타임</th>${MS.map((m) => `<th colspan="3" class="s7b">${+m.slice(5)}월</th>`).join('')}</tr><tr>${MS.map(() => '<th class="s7b">톤</th><th>발주 마감</th><th>더 발주<small>톤</small></th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function salesBox() {
    const S = B.s70; if (!S) return '';
    const cmp = B.cmp, ok = cmp.filter((x) => Math.abs(x.diff) < 0.0005).length, labs = [...new Set(cmp.map((x) => x.lab))], mk = [...new Set(cmp.map((x) => x.m))];
    const pick = (l, m) => cmp.find((x) => x.lab === l && x.m === m) || {};
    const ct = `<table class="t gt pmt"><thead><tr><th rowspan="2" class="pmn">회의 판매와 대조(천톤)</th>${mk.map((m) => `<th colspan="3" class="pmh">${+m.slice(5)}월</th>`).join('')}</tr><tr>${mk.map(() => '<th>세부판매계획</th><th>회의</th><th>차이</th>').join('')}</tr></thead><tbody>${(() => { /* 12/7 사용자 '도금판매 하위로 MAC · AZ · AL, 도금판매는 합계': 그룹 계 줄 → 그 밑 강종 줄 */ const gOf = (l) => l.split(' ')[0], GS = [...new Set(labs.map(gOf))];
      const cells = (xs) => mk.map((m) => { const z = xs.map((l) => pick(l, m)), a = z.reduce((q, x) => q + (x.s70 || 0), 0), b = z.reduce((q, x) => q + (x.meet || 0), 0), d = Math.round((b - a) * 1000) / 1000; return `<td>${f3(a)}</td><td>${f3(b)}</td><td class="${Math.abs(d) > 0.0005 ? 'bad' : ''}">${sg3(d)}</td>`; }).join('');
      return GS.map((g) => { const L = labs.filter((l) => gOf(l) === g); return `<tr class="sum"><th scope="row" class="pmn">${esc(g)} 계</th>${cells(L)}</tr>` + L.map((l) => `<tr><th scope="row" class="pmn pm2">${esc(l.slice(g.length).trim())}</th>${cells([l])}</tr>`).join(''); }).join(''); })()}</tbody></table>`;
    const T = tree70(), nz = (rw) => MCOL.some(([c, , k]) => k !== 2 && Math.abs(v70(rw, c) || 0) >= 0.5) || (XE['세부판매계획'] && MCOL.some(([c]) => (c + rw.r) in XE['세부판매계획']));
    st.s70p = st.s70p || {}; st.s70f = st.s70f || {};
    const MC = MCOL.filter(([c]) => (st.s70all || ['BG', 'BJ', 'BS'].includes(c)) && S.rows.some((rw) => Math.abs(v70(rw, c) || 0) >= 0.5)), REG9 = /^(중국|유럽|북미|서부|동부|걸프|캐나다|서남아|중남미|중동|일본|동남아|대양주|아프리카|기타|가공센터|멕시코)/;
    const X7 = XV['세부판매계획'], dif7 = (rw, c) => { if (!X7 || !PM[c]) return ''; const o = X7.orig(c + rw.r), v = v70(rw, c); return typeof o === 'number' && Math.abs((v || 0) - o) >= 0.5 ? `<small class="s7d">${sg0(v - o)}</small>` : ''; };
    const cells = (rw) => MC.map(([c, , k]) => { const xa = XA('세부판매계획', c + rw.r); return `<td class="${k === 1 ? 'pm-a' : k === 2 ? 'pm-y' : ''}${c === 'BJ' || c === 'BM' ? ' s7b' : ''}${xa.cls}"${xa.at}>${v70(rw, c) == null ? '-' : f0(v70(rw, c))}${dif7(rw, c)}</td>`; }).join('');
    const ports = (rw, gk, d) => { if (!SALE || !gk) return ''; const g = (SALE.cg || []).find((x) => x.reg === lab70(rw) && x.grade === gk); if (!g || !g.ports.length) return ''; const tot = g.ports.reduce((q, p9) => q + p9.share, 0) || 1, key = `${gk}|${rw.r}`, open = st.s70p[key];
      const btn = `<button type="button" class="x0 s7p" data-s7p="${key}" aria-expanded="${!!open}">${open ? '▾' : '▸'} 포트 ${g.ports.length}곳</button>`;
      if (!open) return btn; return btn + '\u0001' + g.ports.slice().sort((x, y) => y.share - x.share).map((p9) => `<tr class="s7port"><th scope="row" class="pmn" style="--d:${d + 1}">${esc(p9.port)}<small>${Math.round(p9.share / tot * 100)}% · 입항 ${p9.arr ? `${p9.arr.a === p9.arr.b ? p9.arr.a : `${p9.arr.a}~${p9.arr.b}`}일` : '자료 없음'}</small></th>${MC.map(([c, , k]) => { const m = PM[c], v = m ? (v70(rw, c) || 0) * p9.share / tot : null; return `<td class="${k === 1 ? 'pm-a' : k === 2 ? 'pm-y' : ''}${c === 'BJ' || c === 'BM' ? ' s7b' : ''}">${v == null ? '-' : f0(v)}</td>`; }).join('')}</tr>`).join(''); };
    const row = (r, d, gk) => { const rw = T.by[r]; if (!rw) return ''; const ks = (T.kids[r] || []).filter((c) => st.s70z || nz(T.by[c]) || (T.kids[c] || []).length), nm = lab70(rw), g2 = GRK[nm] || gk;
      if (!st.s70z && !nz(rw) && !ks.length) return ''; if (!ks.length && /^구분/.test(nm)) return '';
      if (ks.length && d === 0 && /계/.test(nm)) { const inner = ks.map((c) => row(c, 0, g2)).join(''); return `${inner}<tr class="sum"><th scope="row" class="pmn">${esc(nm.replace(/\(\$\)/, ''))}</th>${cells(rw)}</tr>`; }   /* 부서 전체 계(수출 계 등)는 머리줄 없이 맨 끝 줄만 */
      if (ks.length && !REG9.test(nm)) { const leafG = !ks.some((c) => (T.kids[c] || []).length && !REG9.test(lab70(T.by[c]))), shut = st.s70f[r] != null ? st.s70f[r] : leafG;
        if (shut) return nz(rw) || st.s70z ? `<tr class="${d ? 'dsub' : 'sum'} s7fold" data-s7f="${r}" title="누르면 ${esc(nm)} 용도 · 지역 펴기"><th scope="row" class="pmn" style="--d:${d}">▸ ${esc((/계/.test(nm) ? nm : nm + ' 계').replace(/\(\$\)/, ''))}</th>${cells(rw)}</tr>` : '';
        const inner = ks.map((c) => row(c, d + 1, g2)).join(''); if (!inner && !nz(rw)) return '';
        return `<tr class="s7h" data-s7f="${r}" title="누르면 ${shut ? '펴기' : '접기'}"><th scope="row" class="pmn" colspan="${MC.length + 1}" style="--d:${d}">${shut ? '▸' : '▾'} ${esc(nm.replace(/\s*계$/, '').replace(/\(\$\)/, ''))}</th></tr>${inner}<tr class="${d ? 'dsub' : 'sum'}"><th scope="row" class="pmn" style="--d:${d}">${esc((/계/.test(nm) ? nm : nm + ' 계').replace(/\(\$\)/, ''))}</th>${cells(rw)}</tr>`; }
      const pt = d >= 1 && SECS[1][0] <= r && r <= SECS[1][1] ? ports(rw, g2, d) : '', [pb, prow] = pt.includes('\u0001') ? pt.split('\u0001') : [pt, ''];
      return `<tr class="${ks.length ? 'dsub' : ''}"><th scope="row" class="pmn" style="--d:${d}">${esc(nm)}${pb}</th>${cells(rw)}</tr>${prow}${ks.map((c) => row(c, d + 1, g2)).join('')}`; };
    const head = `<tr><th class="pmn">구분<small>톤</small></th>${MC.map(([c, t, k]) => `<th class="${k === 1 ? 'pm-a' : k === 2 ? 'pm-y' : ''}${c === 'BJ' || c === 'BM' ? ' s7b' : ''}">${esc(t)}<small>${k === 1 ? '실적' : k === 2 ? '합' : '계획'}</small></th>`).join('')}</tr>`;
    const nzr = S.rows.filter((rw) => !nz(rw)).length;
    const secs = SECS.map(([a, b, nm]) => { const roots = S.rows.filter((rw) => rw.r > a && rw.r <= b && T.par[rw.r] == null && !/^\d\./.test(lab70(rw))).map((rw) => rw.r); const body = roots.map((r) => row(r, 0, null)).join('');
      const SR = { '도금판매': [122, 130, 145], '도금수출': [233], '자동차강판판매': [250, 261, 265] }[nm] || [], sumRw = { r: 0, v: Object.fromEntries(MC.map(([c]) => [c, SR.reduce((q, r9) => q + (v70(T.by[r9], c) || 0), 0)])) }, o9 = (c) => SR.reduce((q, r9) => { const o = X7 && X7.orig(c + r9); return q + (typeof o === 'number' ? o : 0); }, 0);
      return `<div class="s7card"><table class="t gt pmt"><thead>${head}</thead><tbody><tr class="s7sec"><th scope="row" class="pmn">${esc(nm)} 계</th>${MC.map(([c, , k]) => { const v = sumRw.v[c], dd = X7 && PM[c] ? v - o9(c) : 0; return `<td class="${c === 'BJ' || c === 'BM' ? 's7b' : ''}">${f0(v)}${Math.abs(dd) >= 0.5 ? `<small class="s7d">${sg0(dd)}</small>` : ''}</td>`; }).join('')}</tr>${body}</tbody></table></div>`; }).join('');
    return `<section class="pn pmw s70w" id="pm-sales"><header><h2>세부판매계획<small class="mo">${esc(S.title || '')}</small><small class="mo dsum">회의 판매와 대조 같음 ${ok} · 다름 ${cmp.length - ok}</small></h2><span class="u">톤. 판매계획은 여기서 고침 — 강종 계 · 회의 대조 · 판매계획 3달 판(생산 · 월말 재고 · 작업일수)이 같이 바뀜. 도금수출 지역은 포트 비율(가동포털 세부판매계획)로 나눔</span><span class="dbt"><button type="button" class="x0" data-s7all="1" aria-pressed="${!!st.s70all}">${st.s70all ? '11월 실적 · 12 · 1월만' : '다른 달 펴기(10월 · 4분기 · 연간)'}</button><button type="button" class="x0" data-s7open="1">${Object.values(st.s70f).some((x) => x === false) ? '용도 · 지역 모두 접기' : '용도 · 지역 모두 펴기'}</button><button type="button" class="x0" data-pm-s="1" aria-pressed="${!!st.s70z}">0 줄 ${nzr}개 ${st.s70z ? '접기' : '펼치기'}</button></span></header>
      ${xBar('세부판매계획')}<div class="s7grid s70t">${secs}</div><p class="s7go" hidden>판매계획(포트 · 반순)별 생산 날짜와 소재 발주 마감 · 공급사는 <button type="button" class="x0" data-gotab="grp">1 그룹 탭</button>에서 — 여기서 판매를 고치면 같이 바뀜</p><details class="s7cmp"><summary>회의 판매와 대조 — 같음 ${ok} · 다름 ${cmp.length - ok}</summary><div class="xw pmx">${ct}</div></details></section>`;
  }

  /* 12/7 사용자 '이 값들을 전부 내가 바꿀 수 있게 · 엑셀처럼 수식이 전부 자동으로': 엑셀 칸을 누르면 고침 → 엑셀 수식 그대로(pan/xlf.js) 다시 계산.
     고친 칸 = 이 브라우저(pan-xl-edit) + 판생 공유 저장소(다른 담당자도 같은 값). 빈칸으로 두고 넣으면 엑셀 값으로 되돌림 */
  const XK = 'pan-xl-edit', XLF_CL = (n) => (window.XLF ? XLF.cl(n) : '');
  let XB = null, XE = {}, XV = {}, XO = null;
  const xRead = () => { try { XE = JSON.parse(localStorage.getItem(XK) || '{}') || {}; } catch (e) { XE = {}; } };
  const xSave = async () => { try { localStorage.setItem(XK, JSON.stringify(XE)); } catch (e) { /* 그대로 */ } setTimeout(() => { xApply(); if (window.__onXl) window.__onXl(); }, 0);
    try { const pw = localStorage.getItem('cgl-analysis-pw') || ''; if (!pw || !window.GP) return; const env = await GP.encryptJSON({ share: 'pan', sk: XK, sv: XE, at: new Date().toISOString() }, pw, 'pan-share');
      const K = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K', r = await fetch('https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_decisions', { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ payload: JSON.stringify(env) }) }); window.__xlOk = r.ok; } catch (e) { window.__xlOk = false; } };
  const XA = (sh, a) => { if (!XV[sh] || !XV[sh].has(a) && !(XE[sh] && a in XE[sh])) return { cls: '', at: '' }; const ed = XE[sh] && a in XE[sh], o = XV[sh].orig(a);
    return { cls: ed ? ' xed' : XV[sh].isF(a) ? ' xf' : ' xi', at: ` data-xa="${sh}|${a}" title="${esc(`${a}${XV[sh].isF(a) ? ' 수식' : ' 입력'}${ed ? `, 엑셀 값 ${typeof o === 'number' ? Math.round(o * 1000) / 1000 : o ?? '빈칸'}` : ''} — 눌러서 고침`)}"` }; };
  const num = (v) => (typeof v === 'number' && isFinite(v) ? Math.round(v * 1e6) / 1e6 : null);
  function xApply() {
    if (!XB || !window.XLF || !B) return; for (const k of Object.keys(XB.sheets)) XV[k] = XLF.make(XB, k, XE[k] || {});
    if (!XO) XO = JSON.parse(JSON.stringify({ m: B.meet.rows.map((r) => [r.v, r.fit]), l: B.meet.line, s61: B.s61 && B.s61.rows.map((r) => r.v), s70: B.s70 && B.s70.rows.map((r) => r.v), cmp: B.cmp }));
    const M = XV['회의'], D = B.meet;
    if (M) { for (const rw of D.rows) { D.months.forEach((m, i) => { for (let j = 0; j < 16; j++) { const a = XLF.cl(m.c0 + j) + rw.r; if (M.has(a) || (XE['회의'] && a in XE['회의'])) rw.v[i][j] = num(M.val(a)); } }); const f = 'F' + rw.r; if (M.has(f)) rw.fit = num(M.val(f)); }
      for (const r of ['212', '213']) D.months.forEach((m, i) => { for (let j = 0; j < 16; j++) { const a = XLF.cl(m.c0 + j) + r; if (M.has(a)) D.line[r][i][j] = num(M.val(a)); } }); }
    const S6 = XV['제품재고']; if (S6 && B.s61) for (const x of B.s61.rows) for (const c of 'EFGHIJKLMNOPQRS') { const a = c + x.r; if (S6.has(a) || (XE['제품재고'] && a in XE['제품재고'])) { const v = S6.val(a); x.v[c] = typeof v === 'number' ? num(v) : v === XLF.EV ? null : v; } }
    const S7 = XV['세부판매계획']; if (S7 && B.s70) for (const x of B.s70.rows) for (const c of Object.keys(x.v)) { const a = c + x.r; if (S7.has(a) || (XE['세부판매계획'] && a in XE['세부판매계획'])) x.v[c] = num(S7.val(a)); }
    if (B.cmp && B.s70) { const byr = {}, x70 = {}; for (const r of D.rows) byr[r.r] = r; for (const r of B.s70.rows) x70[r.r] = r; const idx = {}; D.months.forEach((m, i) => { idx[m.k] = i; });
      for (const c of B.cmp) { const lab = CMP[c.lab]; if (!lab) continue; const col = { '2026-12': 'BJ', '2027-01': 'BS' }[c.m]; if (!col || idx[c.m] == null) continue;
        c.s70 = Math.round(lab[0].reduce((q, r) => q + ((x70[r] || { v: {} }).v[col] || 0), 0) / 1000 * 1000) / 1000; c.meet = Math.round(lab[1].reduce((q, r) => q + ((byr[r] || { v: [] }).v[idx[c.m]] || [])[10] || 0, 0) * 1000) / 1000; c.diff = Math.round((c.meet - c.s70) * 1000) / 1000; } }
  }
  /* 70 줄 ↔ 회의 줄(tools/pan_meet.py CMP 와 같은 표) */
  const CMP = { '도금판매 MAC': [[122], [9]], '도금판매 AZ': [[130], [22]], '도금판매 AL': [[135], [37]], '도금수출 MAC': [[167], [17]], '도금수출 AZ': [[182], [28]], '도금수출 AL': [[199], [43, 44]],
    '자동차 내수 MAC': [[239], [12]], '자동차 내수 AL(일반)': [[243], [36]], '자동차 내수 AL-STS 직판': [[244, 245], [35]], '자동차 수출 MAC': [[258], [18]], '자동차 수출 AL': [[254], [45]], '자동차 임가공 AL-STS': [[265], [33]] };
  const nEd = () => Object.values(XE).reduce((q, o) => q + Object.keys(o || {}).length, 0);
  const xBar = (sh) => (XB ? `<p class="xbar"><span>칸을 누르면 고침 · 엑셀 수식 그대로 다시 계산</span>${nEd() ? `<b>고친 칸 ${Object.keys(XE[sh] || {}).length}개(전체 ${nEd()})</b><button type="button" class="x0" data-xr="${sh}">이 표 엑셀 값으로 되돌리기</button>` : ''}</p>` : '');
  const redraw = () => { xApply(); put('pm-meet', meetBox()); put('pm-stock', stockBox()); put('pm-sales', salesBox()); };
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-xr]'); if (r) { delete XE[r.dataset.xr]; xSave(); redraw(); return; }
    const td = e.target.closest('td[data-xa]'); if (!td || td.querySelector('input')) return;
    const [sh, a] = td.dataset.xa.split('|'), X = XV[sh]; if (!X) return; const v0 = X.val(a);
    /* 칸 크기를 바꾸지 않게: 입력칸을 칸 위에 그대로 겹침(12/7 사용자 '왜 칸이 늘어나면서 편집이 되나') */
    td.style.position = 'relative'; td.classList.add('xedit'); const inp = document.createElement('input'); inp.className = 'xin'; inp.type = 'text'; inp.inputMode = 'decimal';
    inp.value = typeof v0 === 'number' ? String(Math.round(v0 * 1e6) / 1e6) : ''; inp.setAttribute('aria-label', `${a} 값`); td.appendChild(inp); inp.focus(); inp.select(); let done = false;
    /* 12/7 엑셀처럼: Enter · ↓ 아래 칸, ↑ 위 칸, Tab · → 오른쪽 칸(글자 끝에서), ← 왼쪽 칸, 여러 칸 붙여넣기 */
    const tb = td.closest('table'), secId = td.closest('section') && td.closest('section').id, tIdx = secId ? [...document.querySelectorAll(`#${secId} table`)].indexOf(tb) : -1, ROWS = () => [...tb.querySelectorAll('tbody tr')];
    const pos = (cell) => { const tr = cell.parentElement; return [ROWS().indexOf(tr), [...tr.children].indexOf(cell)]; };
    const nextTd = (dr, dc) => { const [r0, c0] = pos(td), R = ROWS(); let r = r0 + dr, c = c0 + dc; while (r >= 0 && r < R.length) { const tr = R[r]; if (dc) { for (let k = c; k >= 0 && k < tr.children.length; k += dc) if (tr.children[k].dataset && tr.children[k].dataset.xa) return [r, k]; return null; } if (tr.children[c] && tr.children[c].dataset.xa) return [r, c]; r += dr; } return null; };
    const openAt = (rc) => { if (!rc || tIdx < 0) return; setTimeout(() => { const t2 = document.querySelectorAll(`#${secId} table`)[tIdx], tr = t2 && t2.querySelectorAll('tbody tr')[rc[0]], c = tr && tr.children[rc[1]]; if (c && c.dataset.xa) c.click(); }, 30); };
    const fin = (ok, go) => { if (done) return; done = true; if (ok) { const t = inp.value.replace(/[,\s]/g, ''); XE[sh] = XE[sh] || {};
        const same = typeof v0 === 'number' && !isNaN(+t) && t !== '' && Math.abs(+t - Math.round(v0 * 1e6) / 1e6) < 1e-9, o9 = X.orig(a);   /* 지나가기만 한 칸은 고친 칸으로 안 남김, 엑셀 값으로 되돌리면 표시 지움 */
        if (t === '' || (!isNaN(+t) && typeof o9 === 'number' && Math.abs(+t - o9) < 1e-9)) delete XE[sh][a]; else if (!same && !isNaN(+t)) XE[sh][a] = +t; if (!Object.keys(XE[sh]).length) delete XE[sh]; if (!same) xSave(); } redraw(); openAt(go); };
    inp.addEventListener('keydown', (k) => { if (k.isComposing) return; if (k.key === 'Enter' || k.key === 'ArrowDown') { k.preventDefault(); fin(true, nextTd(1, 0)); } else if (k.key === 'ArrowUp') { k.preventDefault(); fin(true, nextTd(-1, 0)); }
      else if (k.key === 'Tab' || (k.key === 'ArrowRight' && inp.selectionStart === inp.value.length)) { k.preventDefault(); fin(true, nextTd(0, k.shiftKey ? -1 : 1)); } else if (k.key === 'ArrowLeft' && inp.selectionEnd === 0) { k.preventDefault(); fin(true, nextTd(0, -1)); } else if (k.key === 'Escape') fin(false); });
    inp.addEventListener('paste', (e) => { const tx = (e.clipboardData || window.clipboardData).getData('text'); if (!/[\t\n]/.test(tx.trim())) return; e.preventDefault(); const [r0, c0] = pos(td), R = ROWS();
      tx.replace(/\r/g, '').replace(/\n$/, '').split('\n').forEach((line, i) => line.split('\t').forEach((v, j) => { const c = R[r0 + i] && R[r0 + i].children[c0 + j], t = v.replace(/[,\s]/g, ''); if (!c || !c.dataset.xa || t === '' || isNaN(+t)) return; const [sh2, a2] = c.dataset.xa.split('|'); XE[sh2] = XE[sh2] || {}; XE[sh2][a2] = +t; }));
      done = true; xSave(); redraw(); });
    inp.addEventListener('blur', () => fin(true));
  });
  const put = (id, h) => { const e = document.getElementById(id); if (e) e.outerHTML = h; };
  document.addEventListener('click', (e) => {
    if (!B) return; const m = e.target.closest('[data-pm-m]'), z = e.target.closest('[data-pm-z]');
    const mo = e.target.closest('[data-pm-more]'); if (mo) { st.more = !st.more; put('pm-meet', meetBox()); return; }
    const sz = e.target.closest('[data-pm-s]'); if (sz) { st.s70z = !st.s70z; put('pm-sales', salesBox()); return; }
    const s7f = e.target.closest('[data-s7f]'); if (s7f && !e.target.closest('td[data-xa]')) { st.s70f = st.s70f || {}; const k9 = s7f.dataset.s7f; st.s70f[k9] = !s7f.classList.contains('s7fold'); put('pm-sales', salesBox()); return; }
    const sa = e.target.closest('[data-s7all]'); if (sa) { st.s70all = !st.s70all; put('pm-sales', salesBox()); return; }
    const so = e.target.closest('[data-s7open]'); if (so) { const T9 = tree70(), anyOpen = Object.values(st.s70f || {}).some((x) => x === false); st.s70f = {}; if (!anyOpen) for (const k in T9.kids) st.s70f[k] = false; put('pm-sales', salesBox()); return; }
    const s7 = e.target.closest('[data-s7p]'); if (s7) { st.s70p = st.s70p || {}; st.s70p[s7.dataset.s7p] = !st.s70p[s7.dataset.s7p]; put('pm-sales', salesBox()); return; }
    if (m) { st.open[m.dataset.pmM] = !st.open[m.dataset.pmM]; put('pm-meet', meetBox()); }
    else if (z) { st.zero = !st.zero; put('pm-meet', meetBox()); }
  });
  window.PANMEET = { meetDelta(r, mk, off) { const M = XV['회의'], D = B && B.meet; if (!M || !D) return null; const m = D.months.find((x) => x.k === mk); if (!m) return null; const ad = XLF.cl(m.c0 + off) + r; if ((!M.has(ad) && !(XE['회의'] && ad in XE['회의']))) return null; const v = M.val(ad), o = M.orig(ad); return (typeof v === 'number' ? v : 0) - (typeof o === 'number' ? o : 0); },   /* 12/8 판생 회의 시트 생산 계획 칸 → 가동 엔진 생산량(dg.js __onXl) */
    setPo(x) { PO = x; }, setSale(x) { SALE = x; }, s70delta(rs, col) { const X = XV['세부판매계획']; if (!X) return null; let d = 0; for (const r of rs) { const a = col + r, v = X.val(a), o = X.orig(a); d += (typeof v === 'number' ? v : 0) - (typeof o === 'number' ? o : 0); } return d; }, xlReady: () => !!XV['세부판매계획'], setX(x) { XB = x; xRead(); xApply(); setTimeout(() => { if (window.__onXl) window.__onXl(); }, 0); }, set(b) { B = b; XO = null; if (XB) { xRead(); xApply(); } if (B && B.meet && !B.meet.curMonth) B.meet.curMonth = (B.asOfMonth || '2026-12'); }, ready: () => !!B,
    meet: () => (B ? meetBox() : ''), stock: () => (B ? stockBox() : ''), sales: () => (B ? salesBox() : ''), checks: () => (B ? checks(B.meet) : null), data: () => B };
})();
