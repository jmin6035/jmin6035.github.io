/* 판생 계획 단계 5(12/3 장치 방, 「도금 관리」 91 2-F · 2-G · 2-M): 엑셀 시트 양식 그대로 보는 표 넷 — 도금소재수급(62) · FH입고조정(68) · 컬러소재수급(63) · 자가재(12.1)(44).
   자료 = published/pan_mat.enc.json(tools/pan_stage5.py, 원본 xlsb 저장값). 읽기 전용: 원장 입력 · 안 확정 단추는 아직 없음(담당자 입력은 엑셀 그대로).
   plan.js 는 소재 탭에 PANMAT.mat62() + alt68(), 자가재 탭에 cmat63() + self44() 글자를 넣음. 관문 P69~P73 이 원본 다시 셈과 대조. */
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = (v) => (v == null ? '' : Math.abs(v) < 0.5 ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const f2 = (v) => (v == null ? '' : Math.abs(v) < 0.005 ? '-' : v.toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }));
  const sg = (v) => (v == null || Math.abs(v) < 0.5 ? '-' : (v > 0 ? '+' : '') + f0(v));
  const mLab = (k) => `'${k.slice(2, 4)}.${+k.slice(5)}월`;
  let B = null, B0 = null, LK = ''; const st = { led: false };
  /* 12/4 조정 원장(공유 저장 'pan-mat-led', 확정 건만): 시트 값 + 원장 합으로 다시 셈 — pan/mat_led.js 하나를 관문(pan_stage5.py)도 씀 */
  const sync = () => { if (!B0) return; let L = []; try { L = JSON.parse(localStorage.getItem('pan-mat-led') || '[]') || []; } catch (e) { L = []; } const k = JSON.stringify(L); if (k === LK && B) return; LK = k; B = window.PANLED && L.length ? PANLED.apply(B0, L) : B0; };
  const ledNote = () => (B && B.ledN ? `<p class="u">조정 내역 확정 ${B.ledN}건 반영(시트 값 + 내역 합)</p>` : '');
  const CUR = '2026-12';   /* 당월(노랑 머리) — 시트 기준일 '26.12.01 */
  const cls = (k) => (k < CUR ? 'pmo' : k === CUR ? 'pac' : '');   /* 실적 달 회색 · 당월 노랑 · 계획 흰색(91 1-1-가 색 뜻) */

  /* 62 도금 소재 수급: 줄 원문 · 실적 3달 + 당월 + 계획 3달 + '27년 합, 사용량(전월 재고 + 구매량 계 − 월말 재고) 계산 줄, 조정 원장 35건 */

  /* 12/4 단계 5 조정 원장 입력 칸(사용자 12/4 '예'): 소재(62) · 컬러소재(63) · 자가재(44) 표 아래 '조정 넣기' — 한 건 = { at, by, scr, mon, key, col, dv ±톤, why, st '안' | '확정' }, 저장 = 공유 저장 'pan-mat-led'(화면이 PANMAT.saver 로 넘김). 확정 건만 표에 반영, 안 건은 목록에만 */
  const LEDK = 'pan-mat-led';
  const ledRead = () => { try { return JSON.parse(localStorage.getItem(LEDK) || '[]') || []; } catch (e) { return []; } };
  const ledSave = (L) => { if (api && api.saver) api.saver(LEDK, L); else { try { localStorage.setItem(LEDK, JSON.stringify(L)); } catch (e) { /* 무시 */ } } };
  const ledWho = () => ((window.CT && CT.me && CT.me()) || '이름 없음');
  const opt = (a, sel) => a.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const ledBox = (scr) => {
    const D = B0; if (!D) return ''; let keys = [], cols = null, mons = [];
    if (scr === '62') { keys = [[11, 'F/H'], [12, 'STS'], [23, '수입 F/H'], [24, '수입 안전재고'], [26, '외부 F/H'], [28, 'AL-STS'], [33, '임가공']]; mons = ['2026-12', '2027-01', '2027-02', '2027-03']; }
    else if (scr === '63') { keys = (D.cmat63 ? D.cmat63.groups : []).filter((g) => g.row !== 81).map((g) => [g.row, g.name]); cols = [['posco', 'Posco'], ['etc', '기타'], ['self', '자가재']]; mons = D.cmat63 ? D.cmat63.months27.slice(0, 3) : []; }
    else { keys = (D.self44 ? D.self44.uses : []).map((u) => [u.use, u.use]); cols = [...new Set((D.self44 ? D.self44.uses : []).flatMap((u) => u.fams.map((f) => f.fam)))].map((f) => [f, f]); mons = ['2026-12']; }
    if (!keys.length) return '';
    const L = ledRead(), mine = L.map((e, i) => [e, i]).filter(([e]) => e.scr === scr);
    const lst = mine.length ? `<div class="xw pmx"><table class="t gt pml"><thead><tr><th class="pmn">넣은 사람</th><th>시각</th><th>달</th><th class="pmn">줄${cols ? ' · 칸' : ''}</th><th>±톤</th><th class="pmn">사유</th><th>상태</th><th></th></tr></thead><tbody>${mine.map(([e, i]) => `<tr><th class="pm3">${esc(e.by || '')}</th><td>${esc(String(e.at || '').slice(5, 16).replace('T', ' '))}</td><td>${esc(mLab(e.mon))}</td><td class="l">${esc((keys.find((k) => String(k[0]) === String(e.key)) || [0, e.key])[1])}${cols ? ` · ${esc((cols.find((c) => c[0] === e.col) || [0, e.col])[1])}` : ''}</td><td class="n${+e.dv < 0 ? ' bad' : ''}">${sg(+e.dv)}</td><td class="l">${esc(e.why || '')}</td><td><button type="button" class="x0" data-ledst="${i}" title="안 ↔ 확정(확정 건만 표에 반영)">${e.st === '확정' ? '확정' : '초안'}</button></td><td><button type="button" class="x0" data-leddel="${i}">지우기</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="u">넣은 조정 없음</p>';
    return `<div class="pml-b" data-scr="${scr}"><div class="pml-h"><b>조정 넣기</b><span class="u">확정 건만 표 숫자에 더해짐 · 안 건은 목록에만 · 같은 곳(공유 저장)에 모임</span></div>
      <div class="pml-f"><label>줄<select data-f="key">${opt(keys)}</select></label>${cols ? `<label>칸<select data-f="col">${opt(cols)}</select></label>` : ''}<label>달<select data-f="mon">${opt(mons.map((m) => [m, mLab(m)]))}</select></label><label>±톤<input type="number" step="any" data-f="dv" placeholder="예 -300" /></label><label class="pml-w">사유<input type="text" data-f="why" placeholder="왜 바꾸나(필수)" /></label><label>상태<select data-f="st"><option value="안">초안(표에 안 더함)</option><option value="확정">확정(표에 더함)</option></select></label><button type="button" class="btn pri" data-ledadd="${scr}">조정 넣기</button><span class="pml-e" role="alert"></span></div>${lst}</div>`;
  };
  function mat62() {
    sync(); const A = B && B.mat62; if (!A) return '';
    const ks = A.months.filter((k) => k >= '2026-09' && k <= '2027-03');
    const ROWS = [[5, 'pm1'], [6, ''], [7, ''], [11, 'pm1'],   /* 12/5: 원본 5 도금 생산량 · 6 AL-STS · 7 탄소강 줄(00q ①) — 자료에 있었는데 화면이 안 그림 */
       [12, ''], [13, 'pm2'], [23, ''], [24, ''], [25, 'pm2'], [26, ''], [28, ''], [29, 'pm2'], [30, 'pm2'], [31, ''], [33, ''], [34, 'pm1'], [35, 'pm1'], [36, 'pm1'], [37, ''], [38, '']];
    const head = `<tr><th class="pmn">( 톤 )</th>${ks.map((k) => `<th class="${cls(k)}">${mLab(k)}<small>${k < CUR ? '실적' : k === CUR ? '당월' : '계획'}</small></th>`).join('')}<th class="pmy">'27년 합</th></tr>`;
    const body = ROWS.map(([r, c]) => { const R = A.rows[r]; if (!R) return ''; return `<tr><th class="${c || 'pm3'}">${esc(r === 37 || r === 38 ? `월말 재고 ${R.name}` : R.name)}</th>${ks.map((k) => `<td class="n ${cls(k)}">${f0(R.m[k])}</td>`).join('')}<td class="n pmy">${f0(R.sum27)}</td></tr>`; }).join('')
      + `<tr class="pmz"><th class="pm2">사용량<small>전월 재고 + 구매량 계 − 월말 재고</small></th>${ks.map((k) => `<td class="n ${cls(k)}">${f0(A.use[k])}</td>`).join('')}<td class="n pmy"></td></tr>`
      + (A.real ? `<tr><th class="pm3">실재고<small>재고현황 · 실적 달만</small></th>${ks.map((k) => `<td class="n ${cls(k)}">${A.real[k] != null ? f0(A.real[k]) : ''}</td>`).join('')}<td class="n pmy"></td></tr><tr><th class="pm3">차이<small>실재고 − 월말 소재 재고</small></th>${ks.map((k) => { const v = A.real[k] != null && A.rows[36] && A.rows[36].m[k] != null ? A.real[k] - A.rows[36].m[k] : null; return `<td class="n ${cls(k)}">${v == null ? '' : sg(v)}</td>`; }).join('')}<td class="n pmy"></td></tr>` : '');
    const L = A.ledger || [], lk = A.months.filter((k) => L.some((x) => x.m[k]));
    const led = `<div class="pml-h"><button type="button" class="x0" data-pmled="1" aria-expanded="${st.led}">조정 내역 ${L.length}건 ${st.led ? '접기' : '펼치기'}</button><span class="u">달 합 ${lk.map((k) => `${mLab(k)} ${sg(L.reduce((q, x) => q + (x.m[k] || 0), 0))}`).join(' · ')}</span></div>`
      + (st.led ? `<div class="xw pmx"><table class="t gt pml"><thead><tr><th class="pmn">이름</th><th>날짜</th>${lk.map((k) => `<th>${mLab(k)}</th>`).join('')}<th class="pmn">사유</th></tr></thead><tbody>${L.map((x) => `<tr><th class="pm3">${esc(x.name)}</th><td>${esc(x.date)}</td>${lk.map((k) => `<td class="n">${sg(x.m[k])}</td>`).join('')}<td class="l">${esc(x.why)}</td></tr>`).join('')}</tbody></table></div>` : '');
    return ledNote() + `<section class="pn pmw" id="pm-mat62"><header><h2>${esc(A.title || '■ FH소재 수급 실적 및 계획')}<small class="mo">${esc(String(A.asOf || '').replace(/^[\s-]+/, ''))}</small></h2><span class="u">톤, 「도금 관리」 엑셀 도금소재수급 시트(62) 양식 — 실적 회색 · 당월 노랑 · 계획 흰색</span></header>
      <div class="xw pmx"><table class="t gt pmt"><thead>${head}</thead><tbody>${body}</tbody></table></div>${led}${ledBox('62')}</section>`;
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
    sync(); const C = B && B.cmat63; if (!C) return '';
    const ks = C.months27.slice(0, 3), K = [['posco', 'Posco'], ['etc', '기타'], ['self', '자가재'], ['in', '계'], ['use', '소재사용량'], ['stock', '월말 재고']];
    const head1 = `<tr><th rowspan="2" class="pmn">그룹 · 소재</th><th rowspan="2">적정<small>재고</small></th>${ks.map((k) => `<th colspan="6" class="pmh">${mLab(k)}</th>`).join('')}<th colspan="4" class="pmh pmy">'27년 합계</th></tr>`;
    const KY = K.filter(([c]) => !['posco', 'etc'].includes(c));   /* '27 합계는 자가재 · 계 · 사용량 · 재고 4칸(1366 폭에 가로로 밀지 않게) */
    const head2 = `<tr>${ks.map(() => K.map(([, n]) => `<th>${n}</th>`).join('')).join('')}${KY.map(([, n]) => `<th class="pmy">${n}</th>`).join('')}</tr>`;
    /* 12/5(00q ②): 원본처럼 그룹 → 소재 종류 — 소재 줄(값 있는 것만)이 위, 그룹 계 줄이 아래 */
    const mrow = (m) => `<tr><th class="pm3">${esc(m.name)}</th><td class="n">${f0(m.safe)}</td>${ks.map((k) => K.map(([c]) => `<td class="n">${f0(m.m27[k][c])}</td>`).join('')).join('')}${KY.map(([c]) => `<td class="n pmy">${f0((m.sum27 || {})[c])}</td>`).join('')}</tr>`;
    const live = (m) => ks.some((k) => K.some(([c]) => Math.abs(m.m27[k][c] || 0) >= 0.5));
    /* 12/6 검수 0000 어긋남 1: 원본 엑셀의 그룹 계 줄이 소재 줄 합과 다른 곳 — 원본 값 그대로 두고 차이를 표 밑에 적음 */
    const gapL = []; C.groups.filter((g) => g.row !== 81 && (g.mats || []).length).forEach((g) => ks.forEach((k) => { const d = g.m27[k].stock - g.mats.reduce((a, m) => a + (m.m27[k].stock || 0), 0); if (Math.abs(d) >= 0.5) gapL.push(`${esc(g.name)} ${mLab(k)} ${sg(d)}`); }));
    const gapN = gapL.length ? `<p class="pmgap">원본 엑셀 그룹 계 줄 월말 재고 − 소재 줄 합: ${gapL.join(' · ')}t — 원본 값 그대로 표시(엑셀 수식 확인 필요)</p>` : '';
    const body = C.groups.map((g) => (g.mats || []).filter(live).map(mrow).join('') + `<tr${g.row === 81 ? ' class="pmz"' : ''}><th class="${g.row === 81 ? 'pm1' : 'pm2'}">${esc(g.name)}</th><td class="n">${f0(g.safe)}</td>${ks.map((k) => K.map(([c]) => `<td class="n${c === 'stock' && g.safe && g.m27[k].stock < g.safe ? ' bad' : ''}">${f0(g.m27[k][c])}</td>`).join('')).join('')}${KY.map(([c]) => `<td class="n pmy">${f0((g.sum27 || {})[c])}</td>`).join('')}</tr>`).join('');
    const CK = C.check || {}, ckm = Object.keys(CK).sort(), ckBad = ckm.filter((k) => ['MAC', 'AZ', 'AL'].some((f) => Math.abs((CK[k] || {})[f] || 0) >= 0.5));
    /* 12/4 검수 1930 어긋남 6(장치 방): 당월 값은 늘 · 다른 달은 빨강 · 몇 달 중 몇 달 같은지 · 비교 대상 이름(63 시트 대조 줄 = 컬러소재수급 자가재 − 회의 자가, 44 표 = 자가재(12.1) − 회의 계획 — 12월 63 은 같음 · 44 는 −220 이라 같은 이름이면 모순으로 보임) */
    const ckF = (k) => ['MAC', 'AZ', 'AL'].map((f) => `${f} ${sg((CK[k] || {})[f] || 0)}`).join(' · '), ckCur = CK[CUR] && !ckBad.includes(CUR) ? `<span>${mLab(CUR)}(당월) ${ckF(CUR)}</span>` : '';
    const chk = `<div class="pmck"><b>컬러소재수급 자가재 − 회의 자가</b>${ckCur}${ckBad.sort((x, y) => (x === CUR ? -1 : y === CUR ? 1 : 0)).map((k) => `<span class="bad">${mLab(k)}${k === CUR ? '(당월)' : k < CUR ? '(실적)' : ''} ${['MAC', 'AZ', 'AL'].filter((f) => Math.abs(CK[k][f]) >= 0.5).map((f) => `${f} ${sg(CK[k][f])}t`).join(' · ')}</span>`).join('')}<small>대조 ${ckm.length}개월 중 다른 달 ${ckBad.length} · 같음 ${ckm.length - ckBad.length}(${ckm.length ? `${mLab(ckm[0])}~${mLab(ckm[ckm.length - 1])}` : ''}), 톤 · '-' 는 0 — 시트 맨 위 대조 줄, 지난 달 다름은 마감 값. 자가재(12.1) 시트와 회의의 차이는 아래 '자가재 실적' 표</small></div>`;
    const sub = `<nav class="btn dsubt" role="tablist" aria-label="컬러소재수급 표"><button type="button" role="tab" class="${st.cb ? 'x0' : 'pri'}" data-pmcb="" aria-selected="${!st.cb}">소재수급/생산/재고</button><button type="button" role="tab" class="${st.cb ? 'pri' : 'x0'}" data-pmcb="1" aria-selected="${!!st.cb}">경영계획 대비</button></nav>`;
    const G6 = [['in', '계'], ['use', '소재사용량'], ['stock', '월말 재고']];
    const bizT = () => { const Bz = C.biz || {}, gn = Object.keys(Bz), ms = ks; if (!gn.length) return '';
      const hd = `<tr><th rowspan="2" class="pmn">그룹</th><th rowspan="2" class="pmn">구분</th>${ms.map((k) => `<th colspan="3" class="pmh">${mLab(k)}</th>`).join('')}</tr><tr>${ms.map(() => G6.map(([, n]) => `<th>${n}</th>`).join('')).join('')}</tr>`;
      const bd = gn.map((g) => ['경영계획', '판생', '증감'].map((r, i) => `<tr${r === '증감' ? ' class="pmz"' : ''}>${i === 0 ? `<th rowspan="3" class="pm2">${esc(g)}</th>` : ''}<th class="pm3">${r}</th>${ms.map((k) => G6.map(([c]) => { const v = ((Bz[g][r] || {})[k] || {})[c]; return `<td class="n${r === '증감' && v != null && Math.abs(v) >= 0.5 ? ' bad' : ''}">${r === '증감' ? sg(v) : f0(v)}</td>`; }).join('')).join('')}</tr>`).join('')).join('');
      return `<div class="xw pmx"><table class="t gt pmt"><thead>${hd}</thead><tbody>${bd}</tbody></table></div>`; };
    const m26 = () => { const mk = (C.months26 || []).filter((k) => k >= '2026-07'); if (!mk.length) return '';
      const hd = `<tr><th rowspan="2" class="pmn">그룹</th>${mk.map((k) => `<th colspan="3" class="pmh">${mLab(k)}</th>`).join('')}</tr><tr>${mk.map(() => G6.map(([, n]) => `<th>${n}</th>`).join('')).join('')}</tr>`;
      const bd = C.groups.map((g) => `<tr${g.row === 81 ? ' class="pmz"' : ''}><th class="${g.row === 81 ? 'pm1' : 'pm2'}">${esc(g.name)}</th>${mk.map((k) => G6.map(([c]) => `<td class="n">${f0(((g.m26 || {})[k] || {})[c])}</td>`).join('')).join('')}</tr>`).join('');
      return `<div class="xw pmx"><table class="t gt pmt"><thead>${hd}</thead><tbody>${bd}</tbody></table></div>`; };
    const fold = `<div class="pml-h"><button type="button" class="x0" data-pm26="1" aria-expanded="${!!st.m26}">'26 하반기 실적 ${st.m26 ? '접기' : '펼치기'}</button><span class="u">달마다 입고 계 · 소재사용량 · 월말 재고</span></div>${st.m26 ? m26() : ''}`;
    if (st.cb) return ledNote() + `<section class="pn pmw" id="pm-cmat63"><header><h2>■ 컬러공장 소재수급/생산/재고 Balance</h2><span class="u">톤, 경영계획 대비 판생 — 증감이 0 이 아니면 빨강</span></header>${chk}${sub}${bizT()}</section>`;
    return ledNote() + `<section class="pn pmw" id="pm-cmat63"><header><h2>■ 컬러공장 소재수급/생산/재고 Balance</h2><span class="u">톤, 「도금 관리」 엑셀 (신버전)컬러소재수급 시트(63) 그룹 → 소재 종류(값 있는 소재 줄 · 그룹 계 줄) · '27 6칸 틀, 월말 재고가 적정 아래면 빨강</span></header>
      ${chk}${sub}<div class="xw pmx"><table class="t gt pmt"><thead>${head1}${head2}</thead><tbody>${body}</tbody></table></div>${gapN}${fold}${ledBox('63')}</section>`;
  }

  /* 44 자가재 실적: 용처 → 강종 · 1~11월 실적 · 12월 전망 · 합계, 맨 아래 회의 자가 계획 대비 차이(엑셀 TRUE/FALSE 대신 톤) */
  function self44() {
    sync(); const Z = B && B.self44; if (!Z) return '';
    const mo = [...Array(12).keys()].map((i) => i + 1);
    const body = Z.uses.map((u) => u.fams.map((f) => `<tr><th class="pm3">${esc(f.fam)}</th>${mo.map((m) => `<td class="n${m === 12 ? ' pac' : ''}">${f0(f.m[m])}</td>`).join('')}<td class="n pmy">${f0(f.sum)}</td></tr>`).join('')
      + `<tr class="pmz"><th class="pm2">${esc(u.use)}</th>${mo.map((m) => `<td class="n${m === 12 ? ' pac' : ''}">${f0(u.sub[m])}</td>`).join('')}<td class="n pmy">${f0(u.sum)}</td></tr>`).join('')
      + `<tr class="pmz"><th class="pm1">합계</th>${mo.map((m) => `<td class="n${m === 12 ? ' pac' : ''}">${f0(Z.total[m])}</td>`).join('')}<td class="n pmy">${f0(Z.sum)}</td></tr>`;
    const G = B.selfGap || {}, gk = ['MAC', 'AZ', 'AL', '합계'];
    const gap = `<tr><th class="pm2">회의 자가 대비<small>자가재(12.1) − 회의 계획</small></th>${mo.map((m) => { const k = `2026-${String(m).padStart(2, '0')}`, v = (G['합계'] || {})[k]; return `<td class="n${v != null && Math.abs(v) >= 0.5 ? ' bad' : ''}${m === 12 ? ' pac' : ''}" title="${gk.map((f) => `${f} ${sg((G[f] || {})[k])}`).join(' · ')}">${sg(v)}</td>`; }).join('')}<td class="n pmy"></td></tr>`;
    const d12 = gk.filter((f) => Math.abs(((G[f] || {})['2026-12']) || 0) >= 0.5).map((f) => `${f} ${sg(G[f]['2026-12'])}t`);
    return ledNote() + `<section class="pn pmw" id="pm-self44"><header><h2>자가재 실적<small class="mo">1~11월 실적 · 12월 전망</small>${d12.length ? `<small class="mo dsum bad">12월 회의 자가와 다름 ${d12.join(' · ')}</small>` : ''}</h2><span class="u">톤(엑셀 머리 '천톤'은 오기 — 값이 톤), 「도금 관리」 엑셀 자가재(12.1) 시트(44) 양식</span></header>
      <div class="xw pmx"><table class="t gt pmt"><thead><tr><th class="pmn">(톤)</th>${mo.map((m) => `<th${m === 12 ? ' class="pac"' : ''}>${m}월<small>${m === 12 ? '전망' : '실적'}</small></th>`).join('')}<th class="pmy">합계</th></tr></thead><tbody>${body}${gap}</tbody></table></div>${ledBox('44')}</section>`;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pmled]'); if (!b) return;
    st.led = !st.led; const s = document.getElementById('pm-mat62'); if (s) s.outerHTML = mat62();
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pmcb],[data-pm26]'); if (!b) return;
    if (b.hasAttribute('data-pmcb')) st.cb = !!b.getAttribute('data-pmcb'); else st.m26 = !st.m26;
    const s = document.getElementById('pm-cmat63'); if (s) s.outerHTML = cmat63();
  });
  document.addEventListener('click', (e) => {
    const t = e.target, add = t.closest && t.closest('[data-ledadd]'), stb = t.closest && t.closest('[data-ledst]'), del = t.closest && t.closest('[data-leddel]');
    if (!add && !stb && !del) return; const L = ledRead();
    if (add) { const box = add.closest('.pml-f'), g = (f) => { const x = box.querySelector(`[data-f="${f}"]`); return x ? x.value : ''; }, er = box.querySelector('.pml-e'), dv = parseFloat(g('dv')), why = g('why').trim();
      if (!isFinite(dv) || Math.abs(dv) < 0.5) { er.textContent = '±톤을 넣어 주세요(0 제외)'; return; } if (!why) { er.textContent = '사유를 넣어 주세요'; return; }
      const e1 = { at: new Date().toISOString(), by: ledWho(), scr: add.dataset.ledadd, mon: g('mon'), key: g('key'), dv: Math.round(dv * 100) / 100, why, src: '화면', st: g('st') === '확정' ? '확정' : '안' }; if (box.querySelector('[data-f="col"]')) e1.col = g('col'); L.push(e1); }
    else if (stb) { const x = L[+stb.dataset.ledst]; if (x) x.st = x.st === '확정' ? '안' : '확정'; }
    else if (del) L.splice(+del.dataset.leddel, 1);
    ledSave(L); sync(); if (api.redraw) api.redraw();
  });
  const api = window.PANMAT = { set: (r) => { B0 = r; B = null; LK = ''; sync(); }, mat62, alt68, cmat63, self44, ledNote, data: () => B };
})();
