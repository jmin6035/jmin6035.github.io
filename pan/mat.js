/* 판생 계획 단계 5(12/3 장치 방, 「도금 관리」 91 2-F · 2-G · 2-M): 엑셀 시트 양식 그대로 보는 표 넷 — 도금소재수급(62) · FH입고조정(68) · 컬러소재수급(63) · 자가재(12.1)(44).
   자료 = published/pan_mat.enc.json(tools/pan_stage5.py, 원본 xlsb 저장값). 읽기 전용: 원장 입력 · 안 확정 단추는 아직 없음(담당자 입력은 엑셀 그대로).
   plan.js 는 소재 탭에 PANMAT.mat62() + alt68(), 자가재 탭에 cmat63() + self44() 글자를 넣음. 관문 P69~P73 이 원본 다시 셈과 대조. */
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = (v) => (v == null ? '' : Math.abs(v) < 0.5 ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const f2 = (v) => (v == null ? '' : Math.abs(v) < 0.005 ? '-' : v.toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }));
  const sg = (v) => (v == null || Math.abs(v) < 0.5 ? '-' : (v > 0 ? '+' : '') + f0(v));
  const mLab = (k) => `'${k.slice(2, 4)}.${+k.slice(5)}월`;
  let B = null; const st = { led: false };
  const CUR = '2026-12';   /* 당월(노랑 머리) — 시트 기준일 '26.12.01 */
  const cls = (k) => (k < CUR ? 'pmo' : k === CUR ? 'pac' : '');   /* 실적 달 회색 · 당월 노랑 · 계획 흰색(91 1-1-가 색 뜻) */

  /* 62 도금 소재 수급: 줄 원문 · 실적 3달 + 당월 + 계획 3달 + '27년 합, 사용량(전월 재고 + 구매량 계 − 월말 재고) 계산 줄, 조정 원장 35건 */
  function mat62() {
    const A = B && B.mat62; if (!A) return '';
    const ks = A.months.filter((k) => k >= '2026-09' && k <= '2027-03');
    const ROWS = [[11, 'pm1'], [12, ''], [13, 'pm2'], [23, ''], [24, ''], [25, 'pm2'], [26, ''], [28, ''], [30, 'pm2'], [33, ''], [34, 'pm1'], [35, 'pm1'], [36, 'pm1']];
    const head = `<tr><th class="pmn">( 톤 )</th>${ks.map((k) => `<th class="${cls(k)}">${mLab(k)}<small>${k < CUR ? '실적' : k === CUR ? '당월' : '계획'}</small></th>`).join('')}<th class="pmy">'27년 합</th></tr>`;
    const body = ROWS.map(([r, c]) => { const R = A.rows[r]; if (!R) return ''; return `<tr><th class="${c || 'pm3'}">${esc(R.name)}</th>${ks.map((k) => `<td class="n ${cls(k)}">${f0(R.m[k])}</td>`).join('')}<td class="n pmy">${f0(R.sum27)}</td></tr>`; }).join('')
      + `<tr class="pmz"><th class="pm2">사용량<small>전월 재고 + 구매량 계 − 월말 재고</small></th>${ks.map((k) => `<td class="n ${cls(k)}">${f0(A.use[k])}</td>`).join('')}<td class="n pmy"></td></tr>`;
    const L = A.ledger || [], lk = A.months.filter((k) => L.some((x) => x.m[k]));
    const led = `<div class="pml-h"><button type="button" class="x0" data-pmled="1" aria-expanded="${st.led}">조정 원장 ${L.length}건 ${st.led ? '접기' : '펼치기'}</button><span class="u">달 합 ${lk.map((k) => `${mLab(k)} ${sg(L.reduce((q, x) => q + (x.m[k] || 0), 0))}`).join(' · ')}</span></div>`
      + (st.led ? `<div class="xw pmx"><table class="t gt pml"><thead><tr><th class="pmn">이름</th><th>날짜</th>${lk.map((k) => `<th>${mLab(k)}</th>`).join('')}<th class="pmn">사유</th></tr></thead><tbody>${L.map((x) => `<tr><th class="pm3">${esc(x.name)}</th><td>${esc(x.date)}</td>${lk.map((k) => `<td class="n">${sg(x.m[k])}</td>`).join('')}<td class="l">${esc(x.why)}</td></tr>`).join('')}</tbody></table></div>` : '');
    return `<section class="pn pmw" id="pm-mat62"><header><h2>${esc(A.title || '■ FH소재 수급 실적 및 계획')}<small class="mo">${esc(String(A.asOf || '').replace(/^[\s-]+/, ''))}</small></h2><span class="u">톤, 「도금 관리」 엑셀 도금소재수급 시트(62) 양식 — 실적 회색 · 당월 노랑 · 계획 흰색</span></header>
      <div class="xw pmx"><table class="t gt pmt"><thead>${head}</thead><tbody>${body}</tbody></table></div>${led}</section>`;
  }

  /* 68 소재 조정대안 비교: 가장 늦은 판(셋째 표) — 안(월차 A · 1차 B · 2차 C · 증감 C−A) × F/H · P사 · 수입 · 월말재고 */
  function alt68() {
    const T = B && B.alt68 && B.alt68[B.alt68.length - 1]; if (!T) return '';
    const body = T.plans.map((p) => { const ks = ['F/H', 'P사', '수입', '월말재고'].filter((k) => p.rows[k]); const d = /^증감/.test(p.name);
      return ks.map((k, i) => `<tr${d ? ' class="pmz"' : ''}>${i ? '' : `<th rowspan="${ks.length}" class="pm1">${esc(p.name)}</th>`}<th class="${k === 'F/H' ? 'pm2' : 'pm3'}">${esc(k)}</th>${p.rows[k].map((v, j) => `<td class="n${j === 3 ? ' pmy' : ''}">${d ? sg(v) : f2(Math.round(v * 100) / 100)}</td>`).join('')}</tr>`).join(''); }).join('');
    return `<section class="pn pmw" id="pm-alt68"><header><h2>[소재입고계획]<small class="mo">${esc(T.title)}</small></h2><span class="u">톤, FH입고조정 시트(68) 셋째 표 — 증감 = 2차조정(C) − 월차(A)</span></header>
      <div class="xw pmx"><table class="t gt pmt"><thead><tr><th class="pmn" colspan="2">(톤)</th>${T.cols.map((c, j) => `<th${j === 3 ? ' class="pmy"' : ''}>${j === 3 ? '' : j < 3 ? "'26년 " : "'27년 "}${esc(c)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  }

  /* 63 컬러 소재 수급: 그룹 소계 줄(18 · 40 · 59 · 69) + 계(81), '27 1~3월 Posco · 기타 · 자가재 · 계 · 사용량 · 월말 재고 + '27 합, 적정 재고 */
  function cmat63() {
    const C = B && B.cmat63; if (!C) return '';
    const ks = C.months27.slice(0, 3), K = [['posco', 'Posco'], ['etc', '기타'], ['self', '자가재'], ['in', '계'], ['use', '소재사용량'], ['stock', '월말 재고']];
    const head1 = `<tr><th rowspan="2" class="pmn">그룹</th><th rowspan="2">적정<small>재고</small></th>${ks.map((k) => `<th colspan="6" class="pmh">${mLab(k)}</th>`).join('')}<th colspan="4" class="pmh pmy">'27년 합계</th></tr>`;
    const KY = K.filter(([c]) => !['posco', 'etc'].includes(c));   /* '27 합계는 자가재 · 계 · 사용량 · 재고 4칸(1366 폭에 가로로 밀지 않게) */
    const head2 = `<tr>${ks.map(() => K.map(([, n]) => `<th>${n}</th>`).join('')).join('')}${KY.map(([, n]) => `<th class="pmy">${n}</th>`).join('')}</tr>`;
    const body = C.groups.map((g) => `<tr${g.row === 81 ? ' class="pmz"' : ''}><th class="${g.row === 81 ? 'pm1' : 'pm2'}">${esc(g.name)}</th><td class="n">${f0(g.safe)}</td>${ks.map((k) => K.map(([c]) => `<td class="n${c === 'stock' && g.safe && g.m27[k].stock < g.safe ? ' bad' : ''}">${f0(g.m27[k][c])}</td>`).join('')).join('')}${KY.map(([c]) => `<td class="n pmy">${f0((g.sum27 || {})[c])}</td>`).join('')}</tr>`).join('');
    return `<section class="pn pmw" id="pm-cmat63"><header><h2>■ 컬러공장 소재수급/생산/재고 Balance</h2><span class="u">톤, 「도금 관리」 엑셀 (신버전)컬러소재수급 시트(63) 그룹 소계 줄 · '27 6칸 틀, 월말 재고가 적정 아래면 빨강</span></header>
      <div class="xw pmx"><table class="t gt pmt"><thead>${head1}${head2}</thead><tbody>${body}</tbody></table></div></section>`;
  }

  /* 44 자가재 실적: 용처 → 강종 · 1~11월 실적 · 12월 전망 · 합계, 맨 아래 회의 자가 계획 대비 차이(엑셀 TRUE/FALSE 대신 톤) */
  function self44() {
    const Z = B && B.self44; if (!Z) return '';
    const mo = [...Array(12).keys()].map((i) => i + 1);
    const body = Z.uses.map((u) => u.fams.map((f) => `<tr><th class="pm3">${esc(f.fam)}</th>${mo.map((m) => `<td class="n${m === 12 ? ' pac' : ''}">${f0(f.m[m])}</td>`).join('')}<td class="n pmy">${f0(f.sum)}</td></tr>`).join('')
      + `<tr class="pmz"><th class="pm2">${esc(u.use)}</th>${mo.map((m) => `<td class="n${m === 12 ? ' pac' : ''}">${f0(u.sub[m])}</td>`).join('')}<td class="n pmy">${f0(u.sum)}</td></tr>`).join('')
      + `<tr class="pmz"><th class="pm1">합계</th>${mo.map((m) => `<td class="n${m === 12 ? ' pac' : ''}">${f0(Z.total[m])}</td>`).join('')}<td class="n pmy">${f0(Z.sum)}</td></tr>`;
    const G = B.selfGap || {}, gk = ['MAC', 'AZ', 'AL', '합계'];
    const gap = `<tr><th class="pm2">회의 자가 대비<small>44 − 회의 계획</small></th>${mo.map((m) => { const k = `2026-${String(m).padStart(2, '0')}`, v = (G['합계'] || {})[k]; return `<td class="n${v != null && Math.abs(v) >= 0.5 ? ' bad' : ''}${m === 12 ? ' pac' : ''}" title="${gk.map((f) => `${f} ${sg((G[f] || {})[k])}`).join(' · ')}">${sg(v)}</td>`; }).join('')}<td class="n pmy"></td></tr>`;
    const d12 = gk.filter((f) => Math.abs(((G[f] || {})['2026-12']) || 0) >= 0.5).map((f) => `${f} ${sg(G[f]['2026-12'])}t`);
    return `<section class="pn pmw" id="pm-self44"><header><h2>자가재 실적<small class="mo">1~11월 실적 · 12월 전망</small>${d12.length ? `<small class="mo dsum bad">12월 회의 자가와 다름 ${d12.join(' · ')}</small>` : ''}</h2><span class="u">톤(엑셀 머리 '천톤'은 오기 — 값이 톤), 「도금 관리」 엑셀 자가재(12.1) 시트(44) 양식</span></header>
      <div class="xw pmx"><table class="t gt pmt"><thead><tr><th class="pmn">(톤)</th>${mo.map((m) => `<th${m === 12 ? ' class="pac"' : ''}>${m}월<small>${m === 12 ? '전망' : '실적'}</small></th>`).join('')}<th class="pmy">합계</th></tr></thead><tbody>${body}${gap}</tbody></table></div></section>`;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pmled]'); if (!b) return;
    st.led = !st.led; const s = document.getElementById('pm-mat62'); if (s) s.outerHTML = mat62();
  });
  window.PANMAT = { set: (r) => { B = r; }, mat62, alt68, cmat63, self44, data: () => B };
})();
