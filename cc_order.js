/* 컬러 주문진도(11/11 '컬러 주문·납기'에서 이름 통일): published/cc_order_progress.enc.json (tools/cc_order_progress.py)
   11/3 사용자 '주문 납기 컬러 버전: 재고기반 주문서·소재발주·자가재 구분, 소재 매치 됐다/안 됐다를 주문·납기 탭과 최대한 똑같이'
   원천 = MES 작업지시대상선정(SSCHC1010) 라인별(주문·생산·지시·잔여·매치·소재량·작업예정) + 가동편성(가동가능일) + 주문서 소재 연결 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw', BY_KEY = 'cc-order-by';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (+v).toLocaleString('ko-KR', { maximumFractionDigits: 1 }));
  let O = null;
  const md = (s) => { if (!s) return ''; s = String(s); const y = O && O.asOf && (s.slice(0, 4) < O.asOf.slice(0, 4) || Math.abs(Date.parse(s.slice(0, 10)) - Date.parse(String(O.asOf).slice(0, 10))) > 183 * 864e5);   // 기준일보다 앞 해 · 반년 넘게 떨어진 날이면 YY/MM/DD(다음 해 가까운 날 1/5 등은 M/D)(11/17 검토: 납기 1/23·3/31 = 올해 1·3월로 지난 주문인데 연도가 없어 내년처럼 읽힘)
    return y ? `${s.slice(2, 4)}/${s.slice(5, 7)}/${s.slice(8, 10)}` : `${+s.slice(5, 7)}/${+s.slice(8, 10)}`; };
  let flt = 'act', q = '', ln = '', by = 'cus';

  const ogOpen = new Set();   // 11/26 검수 2304: 판매그룹 머리 줄만 보이고 목록은 접음(누르면 펼침, 찾기 · 상태 고르면 전부 펼침)
  function foldOg() {
    const auto = !!q || flt !== 'act';
    document.querySelectorAll('#od-main section.og').forEach((s) => {
      const h = s.querySelector(':scope > .og-h'), set = (c) => { s.classList.toggle('og-c', c); h.setAttribute('aria-expanded', String(!c)); };
      set(!auto && !ogOpen.has(s.dataset.g));
      h.tabIndex = 0; h.setAttribute('role', 'button');
      h.onclick = (e) => { if (e.target.closest('button, a, input, select')) return; const c = !s.classList.contains('og-c'); set(c); if (c) ogOpen.delete(s.dataset.g); else ogOpen.add(s.dataset.g); };
      h.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); h.onclick(e); } };
    });
  }
  try { by = localStorage.getItem(BY_KEY) || 'cus'; } catch (e) { /* 무시 */ }
  const act = (x) => x.st === '소재 없음' || x.lateCan || (x.lateDue && x.st !== '매치 완료');
  const F = {
    act: ['조치 필요', act],
    nomch: ['미매치', (x) => x.st !== '매치 완료'],
    mch: ['매치 완료', (x) => x.st === '매치 완료'],
    stock: ['소재 있음(매치 전)', (x) => x.st === '소재 있음'],
    wait: ['입고 대기', (x) => x.st === '입고 대기'],
    none: ['소재 없음', (x) => x.st === '소재 없음'],
    late: ['납기 경과', (x) => x.lateDue],
    stale: ['종결 확인', (x) => x.stale],
    all: ['전체', () => true],
  };
  const BY = { cus: ['고객사', (x) => x.cus || (O.cusLoaded ? '고객사 미확인' : '고객사: 다음 자동 실행부터')], man: ['담당자', (x) => x.man || '담당자 미확인'], route: ['소재 경로', (x) => x.route] };
  if (!BY[by]) by = 'cus';
  const ST = { '매치 완료': 'ok', '소재 있음': 'mid', '입고 대기': 'hurry', '소재 없음': 'late' };
  const stBadge = (x) => `<span class="st ${ST[x.st] || 'na'}">${esc(x.st)}</span>` + (x.lateDue ? '<div class="sub" style="color:var(--bad);font-weight:700">납기 경과</div>' : '');
  const GS = { 컬러수출그룹: '컬러수출', 컬러건재판매그룹: '컬러건재', 수요개발그룹: '수요개발', 자동차강판판매그룹: '자동차', 자동차부품개발그룹: '자동차', 도금판매그룹: '도금국내', 도금수출그룹: '도금수출' };
  const gs = (g) => GS[g] || g;
  function matCell(x) {                                       // 소재 연결: 재고기반(규격상 재고) · 소재 발주(공급사·발주일·인도기한·입고) · 자가재(도금 주문 진행)
    const out = [`<span class="ch rt-${x.route === '소재발주' ? 'po' : x.route === '재고기반' ? 'stk' : 'etc'}">${esc(x.route)}</span>`];
    if (x.route === '재고기반') out.push(x.matT > 0.0005 ? `<div>규격 재고 <b>${n1(x.matT)}t</b></div>` : '<div class="rem">규격 재고 없음</div>');
    if (x.po) {
      const p = x.po;
      out.push(`<div class="nw">발주 <b>${esc(p.no)}</b>${p.sup ? ` · ${esc(p.sup)}` : ''}</div>`);
      if (p.t) out.push(`<div class="sub">${n1(p.t)}t${p.ordDt ? ` · 발주 ${md(p.ordDt)}` : ''}${p.dle ? ` · 인도기한 ${md(p.dle)}` : ''}</div>`);
      out.push(`<div class="sub">입고 ${n1(p.entT)}t${p.entFirst ? ` (첫 ${md(p.entFirst)})` : ''}${p.stock ? ` · 재고 ${n1(p.stock)}t` : ''}</div>`);
    } else if (x.route === '소재발주') out.push('<div class="rem">소재 발주 미연결</div>');
    if (x.self) out.push(`<div class="nw">자가재 <b>${esc(x.self)}</b></div>${x.selfSt ? `<div class="sub">도금 ${esc(x.selfSt.st || '')}${x.selfSt.prodT ? ` · 생산 ${n1(x.selfSt.prodT)}t` : ''}${x.selfSt.sche ? ` · 예정 ${md(x.selfSt.sche)}` : ''}</div>` : ''}`);
    return out.join('');
  }
  function row(x) {
    const clr = `${x.pdtNm ? `<span class="ch clr" title="품명 ${esc(x.pdt || '')}${x.top ? ` · 상도 도료 코드 ${esc(x.top)}` : ''}">${esc(x.pdtNm)}</span>` : ''}<div class="sub" title="Primer · Back">${[x.pri && `P ${esc(x.pri)}`, x.back && `B ${esc(x.back)}`].filter(Boolean).join(' · ')}</div>`;
    const pct = x.ordT ? Math.min(100, x.prodT / x.ordT * 100) : 0;
    return `<tr class="${x.st !== '매치 완료' ? 'f-nomch ' : ''}${x.st === '소재 없음' ? 'f-none ' : ''}${x.lateDue ? 'f-late' : ''}"><td>${stBadge(x)}</td>`
      + `<td><div class="con">${esc(x.con)}</div><div class="sub">${esc(x.line)}${x.spec ? ` · <span style="white-space:nowrap">규격 ${window.UI && UI.specHtml ? UI.specHtml(x.spec) : esc(x.spec)}</span>` : ''}${x.pdt ? ` · ${esc(x.pdt)}` : ''}${by !== 'man' && x.man ? ` · 담당 ${esc(x.man)}` : ''}${by !== 'cus' && x.cus ? ` · ${esc(x.cus)}` : ''}</div></td>`
      + `<td><div class="sz">${x.thk != null ? `${(+x.thk).toFixed(2)} × ${n0(x.wdt)}` : ''}</div>${clr}</td>`
      + `<td class="nw">납기 <b class="${x.lateDue ? 'neg' : ''}">${md(x.due) || '-'}</b></td>`
      + `<td class="num"><b>${n1(x.remT)}t</b><div class="sub">주문 ${n1(x.ordT)} · 생산 ${n1(x.prodT)}</div><div class="hb" style="--gc:var(--g3a);margin-top:4px" title="생산 ${Math.round(pct)}%"><i style="width:${pct.toFixed(1)}%"></i></div></td>`
      + `<td class="num">${x.mchT > 0.0005 ? `<b>${n1(x.mchT)}t</b>` : '<span class="sub">매치 0</span>'}${x.woT ? `<div class="sub">지시 ${n1(x.woT)}t</div>` : ''}</td>`
      + `<td>${matCell(x)}</td>`
      + `<td class="num">${x.sche ? `<div>예정 <b>${md(x.sche)}</b></div>` : '<span class="sub">-</span>'}${x.can ? (x.can <= O.asOf ? `<div class="sub" title="가동가능일(도료·PF·잉크·라미 입고 중 가장 늦은 날) ${md(x.can)}: 경과">가동 가능</div>` : `<div class="${x.lateCan ? 'rem' : 'sub'}" title="가동가능일 = 도료·PF·잉크·라미 입고 중 가장 늦은 날">가능 ${md(x.can)}${x.canBy ? ` · ${esc(String(x.canBy).replace('입고예정일', '').replace('생산일', ''))}` : ''}</div>`) : ''}</td></tr>`;
  }
  const COLS = '<colgroup>' + [8, 14, 13, 8.5, 11, 9, 21.5, 15].map((w) => `<col style="width:${w}%">`).join('') + '</colgroup>';
  const HEAD = '<thead><tr><th>상태</th><th>계약번호-행번</th><th>두께×폭 · 색</th><th>납기</th><th class="num" title="미생산 = 주문량 − 생산량">미생산 · 주문 · 생산</th><th class="num">매치 · 지시</th><th>소재 연결</th><th class="num">작업 예정 · 가동가능</th></tr></thead>';
  const sumOf = (L) => ({ n: L.length, rem: L.reduce((s, x) => s + x.remT, 0), late: L.filter((x) => x.lateDue).length, none: L.filter((x) => x.st === '소재 없음').length, nomch: L.filter((x) => x.st !== '매치 완료').length });
  /* 11/11 회의 '누르면 그것만 나올 줄 알았는데 전부 나온다: 컬러도 똑같다': 묶음 머리 칩 = 그 묶음 안 거르기('N건' = 전체) */
  const stat = (S) => `<button type="button" class="gs gf" data-sf="" title="이 묶음 전체"><b>${n0(S.n)}</b>건</button><span class="gs">미생산 <b>${n0(S.rem)}</b>t</span>`
    + (S.nomch ? `<button type="button" class="gs gf warn" data-sf="nomch" title="이 묶음에서 미매치만">미매치 <b>${S.nomch}</b></button>` : '') + (S.none ? `<button type="button" class="gs gf bad" data-sf="none" title="이 묶음에서 소재 없음만">소재 없음 <b>${S.none}</b></button>` : '') + (S.late ? `<button type="button" class="gs gf bad" data-sf="late" title="이 묶음에서 납기 경과만">납기 경과 <b>${S.late}</b></button>` : '');
  function grpChart(byG) {                                    // 판매그룹별 잔량 = 매치 완료 + 소재 있음 + 입고 대기 + 소재 없음(t)
    if (!byG.length) return '';
    const sm = (L) => { const t = (s) => L.filter((x) => x.st === s).reduce((a, x) => a + x.remT, 0); return { m: t('매치 완료'), s: t('소재 있음'), w: t('입고 대기'), z: t('소재 없음'), ...sumOf(L) }; };
    const R = [['합계', sm(byG.flatMap(([, v]) => v))], ...byG.map(([g, v]) => [g, sm(v)])], mx = Math.max(1, ...R.map(([, s]) => s.rem));
    const P = (v) => (100 * v / mx).toFixed(2) + '%';
    const tr = ([g, s], i) => `<tr${i === 0 ? ' class="tot"' : ''}><td>${i ? `<a href="#og-${i - 1}"><b>${esc(gs(g))}</b></a>` : `<b>${esc(gs(g))}</b>`}</td><td class="num">${n0(s.n)}</td>`
      + `<td class="gbcell"><div class="gb" title="${esc(gs(g))} 미생산 ${n0(s.rem)}t = 매치 완료 ${n0(s.m)} + 소재 있음 ${n0(s.s)} + 입고 대기 ${n0(s.w)} + 소재 없음 ${n0(s.z)}"><span class="gbr"><i class="a" style="width:${P(s.m)}"></i><i class="m" style="width:${P(s.s)}"></i><i class="w" style="width:${P(s.w)}"></i><i class="z" style="width:${P(s.z)}"></i></span><span class="gbv">${n0(s.rem)}t</span></div></td>`
      + `<td class="num">${n0(s.m)}</td><td class="num">${n0(s.s)}</td><td class="num">${n0(s.w)}</td><td class="num ${s.z ? 'bad' : ''}">${n0(s.z)}</td><td class="num ${s.late ? 'bad' : ''}">${s.late ? `<button type="button" class="gcn" data-gf="late" data-g="${i ? esc(g) : ''}" title="${esc(gs(g))} 납기 경과 ${s.late}건만 보기">${s.late}</button>` : '-'}</td></tr>`;
    return '<div class="gcard"><div class="gbl"><span><i class="a"></i>매치 완료</span><span><i class="m"></i>소재 있음(매치 전)</span><span><i class="w"></i>입고 대기</span><span><i class="z"></i>소재 없음</span><span class="sub">미생산 톤</span></div>'
      + '<div class="scroll"><table class="t gtab"><thead><tr><th>그룹</th><th>건</th><th>미생산 t</th><th>매치 완료 t</th><th>소재 있음 t</th><th>입고 대기 t</th><th>소재 없음 t</th><th>납기 경과 건</th></tr></thead>'
      + `<tbody>${R.map((x, i) => tr(x, i)).join('')}</tbody></table></div></div>`;
  }
  /* ── 새 양식(UI.v2, ?ui=v2): 도금 주문진도(cg_order.js)와 같은 칸 순서·이름: 계약 한 줄 = 한 줄 높이, 세부는 줄을 누르면 펼침. 숫자·계산은 그대로(표시만) ── */
  const V2 = () => !!(window.UI && UI.v2);
  const dPast = (a) => Math.round((Date.parse(O.asOf) - Date.parse(a)) / 864e5);
  const s2 = (t, c, tip) => `<span class="s2${c ? ' ' + c : ''}"${tip ? ` title="${esc(tip)}"` : ''}>${t}</span>`;
  const spk = (c) => (window.UI && UI.specHtml ? UI.specHtml(c) : esc(c));
  const badgeV2 = (x) => `<span class="st2 ${x.st === '소재 없음' ? 'w' : x.st === '매치 완료' ? 'ok' : ''}" title="${esc(TIP[{ '소재 없음': 'none', '입고 대기': 'wait', '소재 있음': 'stock' }[x.st]] || x.st)}">${esc(x.st)}</span>`;
  function rowV2(x) {
    const past = x.lateDue && x.due ? dPast(x.due) : 0;
    const nm = x.pdtNm || x.pdt || '-', nmTip = [x.pdt && `품명 ${x.pdt}`, x.top && `상도 ${x.top}`, x.pri && `Primer ${x.pri}`, x.back && `Back ${x.back}`].filter(Boolean).join(' · ');
    const can = !x.can ? '<span class="mu">-</span>' : x.can <= O.asOf ? '<span class="mu" title="도료·PF·잉크·라미 준비 끝">가능</span>'
      : md(x.can) + (x.lateCan ? s2('납기 뒤', 'wn', '가동 가능일이 납기 뒤') : x.canBy ? s2(esc(String(x.canBy).replace('입고예정일', '').replace('생산일', ''))) : '');
    const fc = `${x.st !== '매치 완료' ? 'f-nomch ' : ''}${x.st === '소재 없음' ? 'f-none ' : ''}${x.lateDue ? 'f-late' : ''}`;
    return `<tr class="r ${fc}" title="누르면 상세"><td>${badgeV2(x)}</td>`
      + `<td class="cn">${esc(x.con)}</td>`
      + `<td class="gr"${nmTip ? ` title="${esc(nmTip)}"` : ''}>${esc(nm)}${x.top ? s2(esc(x.top)) : ''}</td>`
      + `<td class="n">${x.thk != null ? `${(+x.thk).toFixed(2)}×${n0(x.wdt)}` : '-'}</td>`
      + `<td class="n">${n1(x.ordT)}</td>`
      + `<td>${md(x.due) || '-'}${past > 0 ? `<span class="dd">지남 ${past}일</span>` : ''}</td>`
      + `<td class="n">${x.mchT > 0.0005 ? n1(x.mchT) : '<span class="mu">매치 0</span>'}${s2(`미생산 ${n1(x.remT)}`)}</td>`
      + `<td class="n">${x.sche ? md(x.sche) + (x.prodT ? s2(`${n1(x.prodT)}t 생산`) : '') : x.prodT ? `<span class="mu">${n1(x.prodT)}t 생산</span>` : '-'}</td>`
      + `<td class="n">${can}</td></tr>`
      + `<tr class="dt ${fc}" hidden><td colspan="9">${detailV2(x)}</td></tr>`;
  }
  /* 주문 상세(11/13 사용자 '구분이라도 좀 더 잘되게 · 정리 좀 잘해봐라': 도금 주문진도와 같은 양식): 판정 한 줄 → ① 주문 | ② 납기 → ③ 흐름(소재 → 매치 → 작업 지시 → 생산 → 출하) */
  const dI = (k, v, cls) => (v ? `<div class="dx-i"><div class="k">${k}</div><div class="v${cls ? ' ' + cls : ''}">${v}</div></div>` : '');
  const dS = (nm, st, word, v, lines = []) => `<div class="dx-s ${st}"><div class="h">${nm}${word ? `<span class="w">${word}</span>` : ''}</div><div class="v">${v}</div>${lines.filter(Boolean).map((l) => (typeof l === 'string' ? `<div class="l">${l}</div>` : `<div class="l ${l[1]}">${l[0]}</div>`)).join('')}</div>`;
  function detailV2(x) {
    const a = O.asOf, ordT = x.ordT || 0, rem = x.remT || 0, done = rem <= 0.5;
    const V = [];
    if (x.st === '소재 없음') V.push(['bad', '소재 없음: 규격 재고·발주·자가재 모두 없음 → 소재 발주 필요']);
    if (x.lateDue) V.push(['bad', `납기 ${dPast(x.due)}일 지남 · 미생산 ${n1(rem)}t`]);
    if (x.stale) V.push(['warn', `납기 60일 넘게 지남 · MES 종결 확인`]);
    if (x.lateCan) V.push(['warn', `가동 가능 ${md(x.can)}: 납기 뒤(${String(x.canBy || '').replace('입고예정일', '').replace('생산일', '')})`]);
    if (!V.length) V.push(['ok', `${x.st}${x.sche ? ` · 작업 예정 ${md(x.sche)}` : ''}`]);
    const tone = V.some((v) => v[0] === 'bad') ? 'bad' : V.some((v) => v[0] === 'warn') ? 'warn' : 'ok';
    const chips = [x.pdtNm && `<b>${esc(x.pdtNm)}</b>${x.pdt ? ` ${esc(x.pdt)}` : ''}`, x.top && `상도 <b>${esc(x.top)}</b>`, x.pri && `P ${esc(x.pri)}`, x.back && `B ${esc(x.back)}`].filter(Boolean).map((t) => `<span class="dx-c">${t}</span>`).join('');
    const o1 = '<section class="dx"><h4>주문</h4><div class="dx-g">'
      + dI('고객사', esc(x.cus || '-')) + dI('담당', esc(x.man || '-'))
      + dI('라인 · 용도', `${esc(x.line || '-')}<div class="s">${[x.usg && `용도 ${esc(x.usg)}`, x.exp === true ? '수출' : x.exp === false ? '내수' : ''].filter(Boolean).join(' · ') || '&nbsp;'}</div>`)
      + dI('규격', x.spec ? spk(x.spec) : '-')
      + dI('품명 · 도료', chips ? `<div class="dx-cs">${chips}</div>` : '-')
      + dI('두께 × 폭', x.thk != null ? `${(+x.thk).toFixed(2)} × ${n0(x.wdt)}` : '-', 'big')
      + dI('주문', `${n1(ordT)}t`, 'big')
      + '</div></section>';
    const o2 = '<section class="dx"><h4>납기</h4><div class="dx-g c2">'
      + dI('납기', `${md(x.due) || '-'}${x.lateDue ? `<div class="s neg">${dPast(x.due)}일 지남</div>` : ''}`, `big${x.lateDue ? ' neg' : ''}`)
      + (x.dueOrig && x.dueOrig !== x.due ? dI('원래 납기', md(x.dueOrig), 'big') : '')
      + dI('가동 가능', !x.can ? '-' : x.can <= a ? '준비 끝' : `${md(x.can)}${x.canBy ? `<div class="s${x.lateCan ? ' neg' : ''}">${esc(String(x.canBy).replace('입고예정일', '').replace('생산일', ''))}${x.lateCan ? ' · 납기 뒤' : ''}</div>` : ''}`, `big${x.lateCan ? ' neg' : ''}`)
      + '</div></section>';
    const p = x.po;
    const mSt = x.st === '소재 없음' ? 'bad' : x.st === '입고 대기' ? 'cur' : 'done';
    const s1 = x.route === '재고기반' ? dS('소재', mSt, '재고기반', x.matT > 0.0005 ? `${n1(x.matT)}t` : '없음', ['규격 맞는 재고'])
      : x.self ? dS('소재', mSt, '자가재', x.selfSt && x.selfSt.prodT ? `${n1(x.selfSt.prodT)}t` : '-', [`도금 ${esc(x.self)}`, x.selfSt && `${esc(x.selfSt.st || '')}${x.selfSt.sche ? ` · 예정 ${md(x.selfSt.sche)}` : ''}`, p && `발주 입고 ${n1(p.entT)} / ${n1(p.t)}t`])
      : p ? dS('소재', mSt, '소재발주', `${n1(p.entT)}<small> / ${n1(p.t)}t</small>`, [`발주 ${esc(p.no)}${p.sup ? ` · ${esc(p.sup)}` : ''}`, p.ordDt && `발주 ${md(p.ordDt)}${p.dle ? ` · 인도기한 ${md(p.dle)}` : ''}`, p.entFirst && `첫 입고 ${md(p.entFirst)}`, p.stock && `재고 ${n1(p.stock)}t`])
      : dS('소재', 'bad', esc(x.route || '-'), '미연결', ['소재 발주 연결 없음']);
    const s2c = dS('매치', x.st === '매치 완료' ? 'done' : x.mchT > 0.0005 ? 'cur' : 'todo', x.st === '매치 완료' ? '끝' : x.mchT > 0.0005 ? '일부' : '전', x.mchT > 0.0005 ? `${n1(x.mchT)}t` : '0');
    const s3 = dS('작업 지시', x.woT > 0.0005 ? 'cur' : x.sche ? 'cur' : 'todo', x.woT > 0.0005 ? '지시' : x.sche ? '예정' : '전', x.sche ? md(x.sche) : x.woT > 0.0005 ? `${n1(x.woT)}t` : '-', [x.sche && x.woT > 0.0005 && `지시 ${n1(x.woT)}t`, x.sche && '작업 예정일']);
    const s4 = dS('생산', done ? 'done' : x.lateDue ? 'bad' : x.prodT > 0.5 ? 'cur' : 'todo', done ? '끝' : x.prodT > 0.5 ? '진행' : '전', `${n1(x.prodT || 0)}<small> / ${n1(ordT)}t</small>`, [!done && [`미생산 ${n1(rem)}t`, x.lateDue ? 'neg' : 'wn']]);
    const fDone = ordT && (x.fwdT || 0) >= ordT - 0.5;
    const s5 = dS('출하', fDone ? 'done' : (x.fwdT || 0) >= 0.5 ? 'cur' : 'todo', fDone ? '끝' : (x.fwdT || 0) >= 0.5 ? '일부' : '전', (x.fwdT || 0) >= 0.5 ? `${n1(x.fwdT)}t` : '-', [x.fwdLast && `마지막 ${md(x.fwdLast)}`]);
    return `<div class="dx-v ${tone}">${V.map((v) => `<span class="${v[0]}">${esc(v[1])}</span>`).join('')}</div><div class="dx-top">${o1}${o2}</div>`
      + `<section class="dx dx-fl"><h4>소재 → 생산 → 출하</h4><div class="dx-f">${s1}${s2c}${s3}${s4}${s5}</div>${x.note ? `<div class="dx-n">${esc(x.note)}</div>` : ''}</section>`;
  }
  const COLS2 = '<colgroup>' + [112, 236, null, 128, 72, 138, 146, 160, 170].map((w) => `<col${w ? ` style="width:${w}px"` : ''}>`).join('') + '</colgroup>';
  const HEAD2 = '<thead><tr><th>상태</th><th>계약번호-행</th><th title="품명 약호 · 상도 도료">품명 · 도료</th><th class="n">두께×폭</th><th class="n">주문 t</th><th title="지남 = 납기 경과">납기</th><th class="n" title="매치 t · 미생산 t(주문 − 생산)">매치 · 미생산</th><th class="n" title="작업 예정일">생산(예정)</th><th class="n" title="도료·PF·잉크·라미 입고 중 가장 늦은 날">가동 가능</th></tr></thead>';
  const firstDue = (L) => L.filter((x) => x.st !== '매치 완료').map((x) => x.due).filter(Boolean).sort()[0];
  // 묶음 머리 한 줄(도금과 같은 칸): 이름 | 건 | 미생산 | 소재 없음 | 미매치 | 납기 경과 | 가장 이른 납기(미매치)
  const statV2 = (S, L) => { const d = firstDue(L);
    return `<span class="c1"><button type="button" class="gs gf" data-sf="" title="이 묶음 전체"><b>${n0(S.n)}</b>건</button></span><span class="c2">미생산 <b>${n0(S.rem)}</b>t</span>`
    + `<span class="c3">${S.none ? `<button type="button" class="gs gf bad" data-sf="none" title="이 묶음에서 소재 없음만">소재 없음 <b>${S.none}</b></button>` : ''}</span>`
    + `<span class="c4">${S.nomch ? `<button type="button" class="gs gf" data-sf="nomch" title="이 묶음에서 미매치만">미매치 <b>${S.nomch}</b></button>` : ''}</span>`
    + `<span class="c5">${S.late ? `<button type="button" class="gs gf" data-sf="late" title="이 묶음에서 납기 경과만">납기 경과 <b>${S.late}</b></button>` : ''}</span>`
    + `<span class="c6">${d ? `<span title="미매치 중 가장 이른 납기">납기 <b>${md(d)}</b></span>` : ''}</span>`; };
  // 판매그룹 요약(도금과 같은 칸): 그룹 | 건 | 주문 t | 생산 진도 | 생산 완료 | 소재 있음(매치 완료 + 매치 전) | 미입고(입고 대기 + 소재 없음) | 문제 3칸
  const OG2COLS = '<colgroup>' + [130, 64, 92, null, 108, 104, 96, 96, 104, 96].map((w) => `<col${w ? ` style="width:${w}px"` : ''}>`).join('') + '</colgroup>';
  function grpChartV2(byG) {
    if (!byG.length) return '';
    const sm = (L) => { const t = (f) => L.filter(f).reduce((a, x) => a + x.remT, 0);
      return { o: L.reduce((a, x) => a + (x.ordT || 0), 0), p: L.reduce((a, x) => a + Math.min(x.prodT || 0, x.ordT || 0), 0), h: t((x) => x.st === '매치 완료' || x.st === '소재 있음'), r: t((x) => x.st === '입고 대기' || x.st === '소재 없음'), ...sumOf(L) }; };
    const R = [['합계', sm(byG.flatMap(([, v]) => v))], ...byG.map(([g, v]) => [g, sm(v)])];
    const cnt = (f, v, g, i, cls) => `<td class="n">${v ? `<button type="button" class="gcn ${cls || ''}" data-gf="${f}" data-g="${i ? esc(g) : ''}" title="${esc(gs(g))} ${F[f][0]} ${v}건만 보기">${v}</button>` : '<span class="mu">-</span>'}</td>`;
    const tr = ([g, s], i) => `<tr${i === 0 ? ' class="tot"' : ''}><td>${i ? `<a href="#og-${i - 1}">${esc(gs(g))}</a>` : '합계'}</td><td class="n">${n0(s.n)}</td><td class="n">${n0(s.o)}</td>`
      + `<td><div class="pb2" title="생산 완료 ${n0(s.p)}t ÷ 주문 ${n0(s.o)}t"><i style="width:${s.o ? (100 * s.p / s.o).toFixed(1) : 0}%"></i></div><span class="pbv">${s.o ? Math.round(100 * s.p / s.o) : 0}%</span></td>`
      + `<td class="n">${n0(s.p)}</td><td class="n">${n0(s.h)}</td><td class="n">${n0(s.r)}</td>`
      + cnt('none', s.none, g, i, 'bad') + cnt('nomch', s.nomch, g, i) + cnt('late', s.late, g, i) + '</tr>';
    return `<div class="scroll"><table class="t og2">${OG2COLS}<thead><tr><th>판매그룹</th><th class="n">건</th><th class="n">주문 t</th><th>생산 진도</th><th class="n">생산 완료 t</th><th class="n" title="미생산 중 매치 완료 + 규격 맞는 재고 있음(매치 전)">소재 있음 t</th><th class="n" title="미생산 중 입고 대기 + 소재 없음">미입고 t</th><th class="n" title="규격 재고·발주·자가재 모두 없음">소재 없음</th><th class="n" title="매치 전 계약">미매치</th><th class="n" title="납기일 지남 · 생산 남음">납기 경과</th></tr></thead>`
      + `<tbody>${R.map((x, i) => tr(x, i)).join('')}</tbody></table></div>`;
  }
  const ORD = { '소재 없음': 0, '입고 대기': 1, '소재 있음': 2, '매치 완료': 3 };
  function sub(name, L, i) {
    const S = sumOf(L);
    L.sort((a, b) => (ORD[a.st] - ORD[b.st]) || (b.lateDue - a.lateDue) || String(a.due || '9').localeCompare(String(b.due || '9')) || a.con.localeCompare(b.con));
    if (V2()) return `<details class="sg sg2${S.nomch ? ' h-nomch' : ''}${S.none ? ' h-none' : ''}${S.late ? ' h-late' : ''}"${S.none && L.length <= 40 && i < 1 ? ' open' : ''}><summary><span class="sn" title="${esc(name)}">${esc(name)}</span>${statV2(S, L)}</summary>`
      + `<div class="scroll od-wrap2"><table class="t od2">${COLS2}${HEAD2}<tbody>${L.map(rowV2).join('')}</tbody></table></div></details>`;
    return `<details class="sg${S.nomch ? ' h-nomch' : ''}${S.none ? ' h-none' : ''}${S.late ? ' h-late' : ''}"${S.none && L.length <= 40 && i < 1 ? ' open' : ''}><summary><span class="sn">${esc(name)}</span><span class="ss">${stat(S)}</span></summary>`
      + `<div class="scroll od-wrap"><table class="t od">${COLS}${HEAD}<tbody>${L.map(row).join('')}</tbody></table></div></details>`;
  }
  function group(g, L, gi) {
    const m = new Map();
    for (const x of L) { const k = BY[by][1](x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    const subs = [...m.entries()].map((e) => [e[0], e[1], sumOf(e[1])]).sort((a, b) => (b[2].none - a[2].none) || (b[2].late - a[2].late) || (b[2].n - a[2].n));
    if (V2()) return `<section class="og og2" id="og-${gi}" data-g="${esc(g)}"><header class="og-h"><h2>${esc(gs(g))}</h2>${statV2(sumOf(L), L)}</header>`
      + `<div class="og-b">${subs.map(([k, v], i) => sub(k, v, i)).join('')}</div></section>`;
    return `<section class="og" id="og-${gi}" data-g="${esc(g)}"><header class="og-h"><h2>${esc(gs(g))}</h2><div class="og-s">${stat(sumOf(L))}</div></header>`
      + `<div class="og-b">${subs.map(([k, v], i) => sub(k, v, i)).join('')}</div></section>`;
  }
  /* 첫 화면 결론(11/11): 조치가 필요한 묶음(건·미생산 t)을 크게 → 누르면 아래 목록이 그 묶음만 · 이번 주(수~화) 납기 한 줄 */
  const TOP = ['none', 'late', 'wait', 'stock', 'act'], TIP = { none: '규격 재고·발주·자가재 모두 없음: 소재 발주 필요', late: '납기일 지남 · 생산 남음(60일 넘게 지난 미종결은 종결 확인으로 따로)', wait: '소재 발주·자가재 입고 대기', stock: '규격 맞는 재고 있음: 매치만 하면 됨', act: '소재 없음 + 도료·소재 준비가 납기 이후 + 납기 경과 미매치' };
  const wed = (s) => { const d = new Date(s + 'T00:00:00Z'); return new Date(d.getTime() - ((d.getUTCDay() + 4) % 7) * 864e5).toISOString().slice(0, 10); };
  const addD = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  function topCard(R) {
    const sm = (X) => ({ n: X.length, t: X.reduce((a, x) => a + (x.remT || 0), 0) });
    const tiles = TOP.map((f) => { const S = sm(R.filter(F[f][1])), tone = f === 'none' || f === 'late' ? 'bad' : f === 'act' ? 'warn' : '';
      return `<button type="button" data-f="${f}" aria-pressed="${f === flt}" class="${S.n ? tone : ''}${f === 'act' ? ' all' : ''}" title="${esc(TIP[f])}"><div class="l">${F[f][0]}</div><div class="v">${n0(S.n)}<small>건</small></div><div class="s">미생산 ${n0(S.t)}t</div></button>`; }).join('');
    const td = window.UI && UI.today ? UI.today(O.asOf) : O.asOf, w0 = wed(td), w1 = addD(w0, 6), W = R.filter((x) => x.due && x.due >= w0 && x.due <= w1), WN = W.filter((x) => x.st !== '매치 완료');
    return `<section class="card od-top"><h2>지금 문제 · 할 일 <small>누르면 아래 목록이 그 계약만</small></h2><div class="od-kpi od-k5" id="od-kpi">${tiles}</div>`
      + `<p class="od-wk">이번 주(${md(w0)}~${md(w1)}) 납기 <b>${n0(W.reduce((a, x) => a + x.remT, 0))}t</b> · ${n0(W.length)}건${WN.length ? ` · 그중 미매치 <b class="neg">${n0(WN.reduce((a, x) => a + x.remT, 0))}t</b>` : ' · 모두 매치 완료'}</p></section>`;
  }
  function basisFold() {
    const li = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    return `<details class="fold od-fold"><summary>기준·사양</summary><dl class="od-def">`
      + li('기준일', `${UI.fmtDate(O.asOf)} · ${O.lines.map((l) => `${l} ${md(O.srcs[l].date)}`).join(' · ')}${O.missing.length ? ` · ${O.missing.join('·')} 자료 없음` : ''}`)
      + li('대상', 'MES 작업지시대상선정 라인별 주문: 미생산 0 이하·1,000kg 이하 제외(계약번호 5번째 T·Q 는 포함)')
      + li('미생산', '주문량 − 생산량')
      + li('소재 경로', '계약번호 6번째 C = 재고기반(규격상 재고), M = 소재 발주 + 고객주문 · 자가재 = 도금 주문 연결')
      + li('매치', 'MES 작업지시대상선정 매치량 · 소재 있음(매치 전) = 규격 맞는 재고가 있으나 매치 전')
      + li('가동 가능일', '도료·PF·잉크·라미 입고 중 가장 늦은 날')
      + li('규격 이름', 'MES 코드표(주문규격기준·컬러소재규격)의 규격 번호·품질 등급(CQ 일반용 · DQ 가공용 · DDQ 심가공용 · EDDQ 초심가공용 · Gr 구조용)으로 붙인 이름: 마우스를 올리면 원코드')
      + li('참고', '<a href="leadtime.html">소재 리드타임 표 →</a> · <a href="risk.html">납기 위험 →</a> · <a href="ct_orders.html#track">주문진도(작업지시대상 단계) →</a>')
      + '</dl></details>';
  }

  /* 11/26 지휘 방 넘김 ③(협의표 · 1124 회의 '부원료 발주는 매일, 소재 매치 시점 정보로'): 소재 매치된 생산 전 주문의 도료 · 필름 소요를 코드별로 모아 내려받기.
     자료 = 작업 순서 자료(week_seq_cc)의 주문별 상도 · 뒷면 · 프라이머 풀 코드 · 잔량 길이 · 도료/필름 입고(예정) + 이 화면 주문의 생산 예정일. 면적 = 길이 × 폭(한 면) */
  let SQ = null;
  function paintCard() {
    const J = ((SQ && SQ.jobs) || []).filter((x) => !x.dummy && x.len > 0);
    if (!J.length) return '';
    const sche = {}; (O.rows || []).forEach((r) => { if (r.sche) sche[r.con] = r.sche; });
    const fut = (at) => at && String(at).slice(0, 10) > String(O.asOf).slice(0, 10);
    const dt = (at, sts) => (at ? md(String(at).slice(0, 10)) + (String(at).slice(11, 16) && String(at).slice(11, 16) !== '00:00' ? ' ' + String(at).slice(11, 16) : '') : sts === 'F' ? '입고 완료' : sts ? '입고일 미정' : '-');
    const wait = (at, sts) => !(sts === 'F' && !fut(at)) && !(at && !fut(at));
    const G = new Map();
    const add = (kind, code, x, at, sts) => { if (!code) return; const k = kind + '|' + code; const g = G.get(k) || { kind, code, n: 0, t: 0, len: 0, area: 0, sche: '', at: '', nw: 0 };
      g.n++; g.t += x.t || 0; g.len += x.len; g.area += x.len * (x.wdt || 0) / 1000; const sc = sche[x.con] || '';
      if (sc && (!g.sche || sc < g.sche)) g.sche = sc;
      if (wait(at, sts)) { g.nw++; if (at && (!g.at || at < g.at)) g.at = at; }
      G.set(k, g); };
    J.forEach((x) => { add('상도', x.code || x.top, x, x.paintAt, x.paintSts); add('뒷면', x.codeBack || x.back, x, x.paintAt, x.paintSts); add('프라이머', x.primer, x, x.paintAt, x.paintSts); if (x.pfNeed) add('보호필름', '필름 필요', x, x.pfAt, x.pfSts); });
    const KO = ['상도', '뒷면', '프라이머', '보호필름'];
    const L = [...G.values()].sort((a, b) => KO.indexOf(a.kind) - KO.indexOf(b.kind) || (b.nw > 0) - (a.nw > 0) || (a.sche || '9').localeCompare(b.sche || '9') || b.len - a.len);
    const nW = J.filter((x) => wait(x.paintAt, x.paintSts) || (x.pfNeed && wait(x.pfAt, x.pfSts))).length, tl = J.reduce((a, x) => a + (x.t || 0), 0);
    const tr = (g) => `<tr><td class="pw-c">${/^[A-Z]X{5,}$/.test(g.code) ? '<span class="sub">코드 미정</span>' : esc(g.code)}</td><td class="num">${n0(g.n)}</td><td class="num">${n0(g.len)}</td><td class="num">${n0(g.area)}</td><td>${g.sche ? md(g.sche) : '<span class="sub">-</span>'}</td><td>${g.nw ? `${g.at ? (g.sche && String(g.at).slice(0, 10) > g.sche ? `<b class="neg" title="입고 예정 ${dt(g.at)} · 첫 생산 예정보다 늦음">${md(String(g.at).slice(0, 10))}</b>` : `<span title="입고 예정 ${dt(g.at)}">${md(String(g.at).slice(0, 10))}</span>`) : '<span class="wrn" title="입고일 미정">미정</span>'}${g.nw > 1 ? ` <span class="sub">${n0(g.nw)}건</span>` : ''}` : '<span class="sub">입고 완료</span>'}</td></tr>`;
    const grpRows = (R) => KO.map((k) => { const X = R.filter((g) => g.kind === k); return X.length ? `<tr class="pw-g"><th colspan="6">${k} <span class="sub">${X.length}종</span></th></tr>` + X.map(tr).join('') : ''; }).join('');
    const W0 = L.filter((g) => g.nw), D0 = L.filter((g) => !g.nw);
    const nLate = W0.filter((g) => g.at && g.sche && String(g.at).slice(0, 10) > g.sche).length, nNo = W0.filter((g) => !g.at).length;
    const HD = '<thead><tr><th>코드</th><th class="num">건</th><th class="num" title="잔량 길이 합">길이 m</th><th class="num" title="길이 × 폭(한 면)">면적 m²</th><th title="이 코드를 쓰는 주문 중 가장 이른 생산 예정일">첫 생산</th><th title="가장 이른 입고 예정(입고 전 주문이 여럿이면 건수)">입고 예정</th></tr></thead>';
    const det = J.slice().sort((a, b) => (sche[a.con] || '9').localeCompare(sche[b.con] || '9')).map((x) => `<tr><td class="nw">${esc(x.con)}</td><td>${esc(x.code || x.top || '-')}</td><td>${esc(x.codeBack || x.back || '-')}</td><td>${esc(x.primer || '-')}</td><td class="num nw">${(+x.thk).toFixed(2)} × ${n0(x.wdt)}</td><td class="num">${n0(x.len)}</td><td>${sche[x.con] ? md(sche[x.con]) : '-'}</td><td>${dt(x.paintAt, x.paintSts)}</td><td>${x.pfNeed ? dt(x.pfAt, x.pfSts) : '<span class="sub">필요 없음</span>'}</td></tr>`).join('');
    return `<section class="card pw-card"><h2>도료 · 필름 소요 <small>소재 매치 후 생산 전 ${n0(J.length)}건 ${n0(tl)}t, 그중 도료 · 필름 입고 전 ${n0(nW)}건</small></h2>`
      + `<details class="fold od-fold pw-f"><summary>입고 전 코드 <b>${n0(W0.length)}종</b>${nLate ? ` · 입고 예정이 첫 생산보다 늦음 <b class="neg">${n0(nLate)}종</b>` : ''}${nNo ? ` · 입고일 미정 <b class="wrn">${n0(nNo)}종</b>` : ''}</summary>`
      + (W0.length ? `<div class="pw-2">${[W0.filter((g) => g.kind === '상도'), W0.filter((g) => g.kind !== '상도')].filter((X) => X.length).map((X) => `<div class="scroll"><table class="t pw-t">${HD}<tbody>${grpRows(X)}</tbody></table></div>`).join('')}</div>` : '<p class="od-note">입고 전 코드 없음</p>') + '</details>'
      + (D0.length ? `<details class="fold od-fold"><summary>입고 완료 코드 ${n0(D0.length)}종</summary><div class="scroll"><table class="t pw-t">${HD}<tbody>${grpRows(D0)}</tbody></table></div></details>` : '')
      + `<details class="fold od-fold"><summary>주문별 ${n0(J.length)}건</summary><div class="scroll"><table class="t pw-d"><thead><tr><th>계약번호-행</th><th>상도</th><th>뒷면</th><th>프라이머</th><th class="num">두께×폭</th><th class="num">길이 m</th><th>생산 예정</th><th>도료 입고</th><th>필름 입고</th></tr></thead><tbody>${det}</tbody></table></div></details></section>`;
  }
  function render() {
    const R = O.rows;
    let L = R.filter(F[flt][1]);
    if (ln) L = L.filter((x) => x.line === ln);
    if (q) { const qq = q.toUpperCase(); L = L.filter((x) => [x.con, x.man, x.cus, x.top, x.pdtNm, x.spec, window.UI && UI.specKo && (UI.specKo(x.spec) || {}).ko, x.grp, x.po && x.po.no, x.self].join(' ').toUpperCase().includes(qq)); }
    const G0 = O.groups || [];
    const groups = G0.concat([...new Set(L.map((x) => x.grp))].filter((g) => !G0.includes(g)));
    const byG = groups.map((g) => [g, L.filter((x) => x.grp === g)]).filter((e) => e[1].length);
    const S = sumOf(L);
    $('od-meta').textContent = `${UI.fmtDate(O.asOf)} 기준 · ${O.lines.map((l) => `${l} ${md(O.srcs[l].date)}`).join(' · ')}${O.missing.length ? ` · ${O.missing.join('·')} 자료 없음` : ''}`;
    const scN = window.UI && UI.scope && UI.scope() === 'G' ? '<p class="od-wait">이 화면은 컬러 주문입니다: <a href="cg_order.html?pl=G">도금 주문진도 →</a></p>' : '';
    $('od-main').innerHTML = scN + topCard(R) + paintCard() + `<section class="card"><h2>판매그룹 → ${BY[by][0]}별 주문진도</h2>`
      + (O.missing.length ? `<p class="od-wait">⏳ ${O.missing.join('·')}: 작업지시대상선정 자료 없음: 라인별 내려받기 수신 시 같은 화면에 표시</p>` : '')
      + `<div class="od-flt"><span class="lb">묶음</span><span class="seg" id="od-by">${Object.keys(BY).map((b) => `<button type="button" data-b="${b}" aria-pressed="${b === by}">${BY[b][0]}별</button>`).join('')}</span>`
      + `<select id="od-f" aria-label="상태">${Object.keys(F).map((f) => `<option value="${f}"${f === flt ? ' selected' : ''}>${F[f][0]} ${n0(R.filter(F[f][1]).length)}</option>`).join('')}</select>`
      + `<select id="od-ln" aria-label="라인"><option value="">라인 전체</option>${['1CCL', '2CCL', '3CCL', '4CCL'].map((l) => `<option${ln === l ? ' selected' : ''}${O.lines.includes(l) ? '' : ' disabled'}>${l}</option>`).join('')}</select>`
      + `<input id="od-q" placeholder="계약번호·고객사·담당자·색상·규격 찾기" value="${esc(q)}"><span class="cnt">${n0(S.n)}건 · 미생산 ${n0(S.rem)}t</span>`
      + '<button type="button" class="lnk" id="od-open">모두 펼치기</button><button type="button" class="lnk" id="od-close">모두 접기</button></div>'
      + (byG.length ? '' : '<p class="od-note">해당 주문이 없습니다.</p>')
      + (V2() ? grpChartV2(byG) : grpChart(byG)) + byG.map(([g, v], gi) => group(g, v, gi)).join('') + '</section>' + basisFold();
    $('od-kpi').querySelectorAll('button').forEach((b) => b.onclick = () => { flt = flt === b.dataset.f ? 'all' : b.dataset.f; render(); });
    $('od-f').onchange = (e) => { flt = e.target.value; render(); };
    foldOg();
    $('od-main').querySelectorAll('.gf').forEach((b) => b.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      const box = b.closest('details.sg') || b.closest('section.og'), f = box.dataset.sf === b.dataset.sf ? '' : b.dataset.sf;
      box.dataset.sf = f;
      const og = b.closest('section.og'); if (og) { ogOpen.add(og.dataset.g); og.classList.remove('og-c'); og.querySelector(':scope > .og-h').setAttribute('aria-expanded', 'true'); }
      box.querySelectorAll(':scope > summary .gf, :scope > header .gf').forEach((x) => x.setAttribute('aria-pressed', String(!!f && x.dataset.sf === f)));
      if (box.tagName === 'DETAILS') box.open = true; else if (f) box.querySelectorAll(`details.sg.h-${f}`).forEach((d) => { d.open = true; });
    });
    $('od-main').querySelectorAll('.gcn').forEach((b) => b.onclick = () => {
      const g = b.dataset.g; if (g) ogOpen.add(g); flt = b.dataset.gf; render();
      const sec = g ? [...document.querySelectorAll('section.og')].find((x) => x.dataset.g === g) : null;
      if (sec) { sec.querySelectorAll('details.sg').forEach((d) => { d.open = true; }); sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    });
    $('od-by').querySelectorAll('button').forEach((b) => b.onclick = () => { by = b.dataset.b; try { localStorage.setItem(BY_KEY, by); } catch (e) { /* 무시 */ } render(); });
    $('od-q').oninput = (e) => { q = e.target.value; clearTimeout(render.t); render.t = setTimeout(() => { render(); const i = $('od-q'); i.focus(); i.setSelectionRange(q.length, q.length); }, 250); };
    $('od-ln').onchange = (e) => { ln = e.target.value; render(); };
    $('od-open').onclick = () => { document.querySelectorAll('#od-main section.og').forEach((x) => ogOpen.add(x.dataset.g)); foldOg(); document.querySelectorAll('details.sg').forEach((d) => { d.open = true; }); };
    $('od-close').onclick = () => { ogOpen.clear(); foldOg(); document.querySelectorAll('details.sg').forEach((d) => { d.open = false; }); };
    if (V2() && !render.tg) { render.tg = 1; $('od-main').addEventListener('click', (e) => {   // 계약 줄 누르면 상세 줄 펼침
      const tr = e.target.closest('table.od2 tr.r'); if (!tr || e.target.closest('a, button')) return;
      const d = tr.nextElementSibling; if (d && d.classList.contains('dt')) { d.hidden = !d.hidden; tr.classList.toggle('on', !d.hidden); }
    }); }
    if (window.UI) UI.reveal($('od-main'));
  }
  // 11/11 회의 '도금·컬러 나누는 거: 눌러도 똑같다': 위 보기에서 도금을 누르면 도금 주문진도로
  if (window.UI && UI.onScope) UI.onScope(() => { if (UI.scope() === 'G') location.href = 'cg_order.html?pl=G'; });
  const envReady = GP.latest('cc_order_progress.enc.json');
  async function unlock(pw) {
    const env = await envReady;
    if (!env) { $('od-msg').textContent = '게시된 자료가 없습니다.'; return; }
    try { O = await GP.decryptJSON(env, pw);
      // 11/13 점검: 납기 60일 넘게 지난 미종결 = '종결 확인'(주문진도(전체)·납기 위험과 같은 기준, ui/ct.js STALE): 납기 경과에서 뺌
      { const td = window.UI && UI.today ? UI.today(O.asOf) : O.asOf; for (const x of O.rows || []) if (x.lateDue && x.due && (Date.parse(String(x.due).slice(0, 10)) - Date.parse(String(td).slice(0, 10))) / 864e5 < -60) { x.stale = true; x.lateDue = false; } }
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ } }
    catch (e) { $('od-form').hidden = false; $('od-msg').textContent = pw ? '⚠ 암호가 맞지 않습니다' : ''; return; }
    render();
    try { const we = await GP.latest('week_seq_cc.enc.json'); SQ = we && await GP.decryptJSON(we, pw); if (SQ) render(); } catch (e) { console.warn('도료 · 필름 소요', e); }
  }
  $('od-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('od-pw').value); });
  envReady.then(() => { let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ } if (s) unlock(s); else $('od-form').hidden = false; });
})();
