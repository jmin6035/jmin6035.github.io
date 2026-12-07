/* 도금 작업지시 순서 제안: published/cg_wo_proposal.enc.json (tools/cg_wo_sequence.py)
   라인 탭 → 요약(1010 대상 · 제안대로면 · 예상 더미 · MES 비교) → 표면사상 묶음 → 날짜별 제안 순서(하루 띠, 계약번호-행번 단위: 10/28 사용자) → 현장 시계 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  /* 11/17 용어 기준: 자료 값(선정 이유·현장 시계 문장)의 금지어·옛 그룹 이름은 화면 글자만 바꿈 */
  const ko = (s) => String(s == null ? '' : s).replace(/캠페인\(같은 강종 연속 생산\)/g, '연속 생산').replace(/캠페인/g, '연속 생산').replace(/도금판매그룹/g, '도금국내').replace(/(도금수출|도금국내|자동차|컬러수출|컬러건재)그룹/g, '$1').replace(/자동차강판/g, '자동차').replace(/t\/h\b/g, 't/시간');
  const esc = (s) => ko(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (+v).toFixed(1));
  const md = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '');
  const WD = '일월화수목금토';
  const dayNm = (d) => `${md(d)}(${WD[new Date(d + 'T00:00:00').getDay()]})`;
  const tm = (s, d) => (!s ? '' : (d && s.slice(0, 5) === d.slice(5) ? s.slice(6) : `${+s.slice(0, 2)}/${+s.slice(3, 5)} ${s.slice(6)}`));
  const hm = (m) => { m = Math.round(m); return m >= 60 ? `${Math.floor(m / 60)}시간\u00a0${m % 60}분` : `${m}분`; };   // 줄바꿈 때 '분'만 떨어지지 않게
  let O = null, line = null;
  const view = 'seq';                                          // 11/11: 규칙 탭 → 작업 순서 화면 맨 아래 '기준·사양'(rulesInto)
  const tabs = () => '';
  const bindTabs = () => {};

  // 표 열(10/28 사용자 '다시 재구성': 어떤 조건으로 골랐나 · 몇 톤 몇 분 · 더미 얼마): 순서·시간 | 계약 | 사양 | 생산 예상 | 선정 조건 | 예상 더미
  const IND = { A: '508', B: '610', C: '305' };
  function gatesHtml(x) {
    const G = x.gates || [];
    const warn = (x.why || '').startsWith('⚠');
    let h = `<div class="wo-why${warn ? ' bad' : ''}">${esc(x.why || '')}</div>` + (x.whySkip ? `<div class="wo-skip">${esc(x.whySkip)}</div>` : '');
    if (!G.length || x.why === '같은 계약-행번 이어서') return h;
    const same = G.filter((g) => g.ok && g.t === '같음').map((g) => g.k);
    const diff = G.filter((g) => g.ok !== null && g.t !== '같음');
    const none = G.filter((g) => g.ok === null).map((g) => g.k);
    h += diff.map((g) => `<div class="wo-g ${g.ok ? 'ok' : 'no'}">${g.ok ? '✓' : '✗'} <b>${esc(g.k)}</b> ${esc(g.t)}</div>`).join('');
    if (same.length) h += `<div class="wo-g ok">✓ <b>같음</b> ${esc(same.join('·'))}</div>`;
    if (none.length) h += `<div class="wo-g na" title="내경 = 제품 내경코드 조회는 다음 자동 실행부터 반영 · 재질 = 소재 입고 표에 이 코일 규격이 없음">– 미확인 ${esc(none.join('·'))}</div>`;
    return h;
  }
  const GR = { CQ: 'CQ', DQ: 'DQ', DDQ: 'DDQ', EDDQ: 'EDDQ', LFQ: 'LFQ', GRC: 'Gr.C', GRD: 'Gr.D', GRE: 'Gr.E 극저', GREL: 'Gr.E 저탄', GRA: 'Gr.A', GRB: 'Gr.B' };   // 재질(열처리 등급): 주문 제품 규격 우선, 없으면 소재 규격
  function row(x, day) {
    const dn = x.exp >= 1;                                         // 1분 미만은 '거의 없음'(사양이 안 바뀌어도 생기는 수준)
    const t = x.trt || {};
    const sp = [t.cot && `도금량 ${t.cot}`, x.trt && `후처리 ${t.aft || '없음'}`, t.oil && `도유 ${t.oil}`, x.ind && `내경 ${IND[x.ind] || x.ind}`].filter(Boolean);
    return `<tr${dn ? ' class="hasdn"' : ''}>`
      + `<td class="tm"><div class="wo-no">${x.seq}</div><b>${String(x.start || '').slice(6)}</b>–${String(x.end || '').slice(6)}${day && x.start && x.start.slice(0, 5) !== day.slice(5) ? '<div class="bk">다음날</div>' : ''}${dn ? `<div class="bk">더미 ${String(x.downStart || '').slice(6)}부터</div>` : ''}</td>`
      + `<td class="l">${x.con ? `<b class="wo-con">${esc(x.con)}</b>` : '<span class="bk">계약 미연결</span>'}${x.dummy ? ' <span class="gt gt3" title="계약번호 PGXXD… = 더미 코일(주문 아님)">더미</span>' : ''}${x.conf ? '' : '<span class="gt gt3">미확정</span>'}<div class="bk">소재 ${esc(x.raw)}${x.req ? ` · 예정 ${md(x.req)}` : ''}${x.dlv ? ` · 납기 ${md(x.dlv)}` : ''}</div></td>`
      + `<td class="l"><b class="wo-sz">${(+x.thick).toFixed(2)} × ${n0(x.width)}</b>${x.grade ? ` <span class="wo-gr" title="열처리 등급: ${esc(x.pspec || x.spec || '')}">${esc(GR[x.grade] || x.grade)}</span>` : ''}<div class="bk">${esc(x.sur)}${sp.length ? ' · ' + esc(sp.join(' · ')) : (x.con ? ' · 후처리 조회 대기' : '')}</div></td>`
      + `<td class="num" title="${x.wgt ? '톤 = 소재 입고 무게' : '톤 = 추정(같은 두께·폭 보통 무게)'} · 시간당 생산량 = ${esc(x.tphSrc)}"><b>${n1(x.t)}t</b> · <b>${n0(x.runMin)}분</b><div class="bk nw">${n1(x.tph)}t/시간${x.cnt ? ` · 제품 ${esc(x.cnt)}코일` : ''}${x.wgt ? '' : ' · 톤 추정'}</div></td>`
      + `<td class="l wr">${gatesHtml(x)}</td>`
      + `<td class="l wr">${dn ? `<div class="wo-dum"><b>${n1(x.exp)}분</b>${x.dumT >= 0.05 ? ` · 약 ${n1(x.dumT)}t` : ''}</div>` + (x.downs || []).map((d) => `<div class="bk">${esc(d.c)} ${n1(d.m)}분: ${esc(d.b)}</div>`).join('') : (x.exp >= 0.05 ? `<span class="bk">거의 없음(${n1(x.exp)}분)</span>` : '<span class="bk">없음</span>')}</td></tr>`;
  }
  const HEAD = '<thead><tr><th class="l">순서 · 시간</th><th class="l">계약번호-행번 · 소재</th><th class="l">사양</th><th>생산 예상<br><small class="bk">톤 · 분</small></th><th class="l">선정 사유 · 조건 <small class="bk">앞 코일 대비</small></th><th class="l">예상 더미<br><small class="bk">분 · 톤 · 근거</small></th></tr></thead>';
  const NC = 6;
  const mins = (s, d) => { if (!s) return 0; const y = +d.slice(0, 4), t = Date.UTC(y, +s.slice(0, 2) - 1, +s.slice(3, 5), +s.slice(6, 8), +s.slice(9, 11)), b = Date.UTC(y, +d.slice(5, 7) - 1, +d.slice(8, 10), 7, 0); return Math.max(0, Math.min(1440, (t - b) / 6e4)); };   // 하루 = 07시~다음날 07시(MES 일수 기준, 10/22 사용자)
  function strip(v, d, byS) {
    const seg = [];
    const add = (a, b, cls, tip) => { const x0 = mins(a, d), x1 = mins(b, d); if (x1 > x0) seg.push(`<i class="${cls}" style="left:${(x0 / 14.4).toFixed(2)}%;width:${(Math.max(x1 - x0, 2) / 14.4).toFixed(2)}%" title="${esc(tip)}"></i>`); };
    (v.events || []).forEach((e) => { const x = byS[e.seq]; if (!x) return; if (x.exp >= 0.05) add(x.downStart, x.start, 'sd', `${x.seq} 앞 예상 더미 ${n1(x.exp)}분`); add(x.start, x.end, 'sr', `${x.seq} ${x.raw} ${x.thick}×${n0(x.width)} ${n1(x.t)}t`); });
    return `<div class="strip">${seg.join('')}<span class="h0">7시</span><span class="h6">13시</span><span class="h12">19시</span><span class="h18">1시</span><span class="h24">7시</span></div>`;
  }
  /* 12/7 사용자 '작업 순서에 작업지시 제안, 작업 순서랑 동일한 양식으로 다시 깔아라': 작업 순서 화면(주간 순서)과 같은 줄 — 날 머리(작업 n건 · 톤 · 생산 · 더미 + 하루 띠) · 더미 줄(앞 코일 대비, 주간 순서의 휴지 줄과 같은 칸) · 순번 · 시간 · 계약(납기 칩 · 소재 · 생산 예정) · 사양 칩(사양 / 주문) · 톤 · 시간. 끝 칸은 순서 바꾸기 단추 대신 선정 사유 */
  function tableWS(v) {
    const F = window.WSFMT, byS = {}; v.items.forEach((x) => { byS[x.seq] = x; });
    const hmOf = (s) => String(s || '').slice(6);
    const bar = (d) => { const seg = (a, z, c) => { const x0 = mins(a, d), x1 = mins(z, d); return x1 > x0 ? `<i class="${c}" style="left:${(x0 / 14.4).toFixed(2)}%;width:${(Math.max(x1 - x0, 2) / 14.4).toFixed(2)}%"></i>` : ''; };
      return `<div class="dbar">${(v.events || []).map((e) => { const x = byS[e.seq]; return x && x.day === d ? (x.exp >= 0.05 ? seg(x.downStart, x.start, 'd') : '') + seg(x.start, x.end, 'r') : ''; }).join('')}</div>`; };
    let h = '', cur = null;
    v.items.forEach((x) => {
      if (x.day !== cur) {
        cur = x.day; const o = (v.days || {})[cur] || {};
        h += `<tr class="dh"><td colspan="7"><div class="dhh"><b>${F.dnm(cur)}</b><span>작업 ${n0(o.n)}건 · ${n0(o.t)}t</span><span>생산 ${F.hrs(o.run || 0)} · 예상 더미 ${n1(o.down)}분${o.dumT >= 0.05 ? ` · 약 ${n1(o.dumT)}t` : ''}</span></div>${bar(cur)}</td></tr>`;
      }
      if (x.exp >= 1) h += `<tr class="ch"><td colspan="7">예상 더미 <b>${n1(x.exp)}분</b> ${hmOf(x.downStart)}부터${x.dumT >= 0.05 ? ` · 약 ${n1(x.dumT)}t` : ''}${(x.downs || []).map((d) => ` · ${esc(d.c)} ${n1(d.m)}분`).join('')}</td></tr>`;
      else if (x.exp >= 0.05) h += `<tr class="ch may" title="${esc((x.downs || []).map((d) => d.b).join(' · '))}"><td colspan="7">${(x.downs || []).map((d) => esc(d.c)).join(' · ') || '사양 바뀜'} · 더미 거의 없음(${n1(x.exp)}분)</td></tr>`;
      const cx = { ...x, noEnt: true, len: null };
      const tag = (x.dummy ? '<span class="cp wr" title="계약번호 PGXXD… = 더미 코일(주문 아님)">더미</span>' : '') + (x.conf ? '' : '<span class="cp wr" title="작업지시 확정 전">미확정</span>');
      const nd = x.start && x.end && x.start.slice(0, 5) !== x.end.slice(0, 5);
      h += `<tr class="j" data-id="${esc(x.con || '')}"><td></td><td class="no">${x.seq}</td>`
        + `<td class="tm"><b>${hmOf(x.start)}</b>–${hmOf(x.end)}${nd ? '<div class="sub">익일 종료</div>' : ''}</td>`
        + `<td class="c-con"><div class="cn">${esc(x.con || '계약 미연결')}</div><div class="cd">${tag}${x.dlv ? `<span class="${x.dlv < cur ? 'cp bd' : 'cp'}" title="납기">납기 ${F.md(x.dlv)}</span>` : ''}</div><div class="sub">${x.cnt > 1 ? x.cnt + '코일 · ' : ''}<span class="nw">소재 ${esc(x.raw || '-')}</span>${x.req ? ' · 생산 예정 ' + F.md(x.req) : ''}</div></td>`
        + `<td class="c-sp"><div class="sp">${F.chips(cx)}</div></td>`
        + `<td class="nm" title="${x.wgt ? '톤 = 소재 입고 무게' : '톤 = 추정(같은 두께·폭 보통 무게)'} · 시간당 생산량 = ${esc(x.tphSrc)}"><b>${n1(x.t)}<small>t</small></b><div class="sub"><span class="nw">${F.hrs(x.runMin)}</span> · <span class="nw">${n1(x.tph)}t/시간</span></div></td>`
        + `<td class="wy">${gatesHtml(x)}</td></tr>`;
    });
    return `<table class="ws wo-ws"><colgroup><col style="width:12px"><col style="width:44px"><col style="width:118px"><col style="width:196px"><col><col style="width:150px"><col style="width:240px"></colgroup>${h}</table>`
      + '<p class="hint lg"><i class="sr"></i>생산 <i class="sd"></i>예상 더미(앞 코일 대비 변경) · 끝 칸 = 이 순서로 고른 이유(앞 코일 대비)</p>';
  }
  function table(v) {
    if (window.WSFMT) return tableWS(v);
    const byS = {}; v.items.forEach((x) => { byS[x.seq] = x; });
    let h = '', cur = null;
    v.items.forEach((x) => {
      if (x.day !== cur) {
        cur = x.day;
        const s = (v.days || {})[cur] || {};
        h += `<tr class="day"><td colspan="${NC}"><div class="dayh"><b>${dayNm(cur)}</b><span>${n0(s.n)}코일 · ${n0(s.t)}t · 생산 ${hm(s.run || 0)} · <em>예상 더미 ${n1(s.down)}분${s.dumT >= 0.05 ? ` · 약 ${n1(s.dumT)}t` : ''}</em></span></div>${strip(v, cur, byS)}</td></tr>`;
      }
      h += row(x, cur);
    });
    return `<div class="scroll"><table class="t wo cgwo"><colgroup><col style="width:8%"><col style="width:16%"><col style="width:15%"><col style="width:10%"><col style="width:31%"><col style="width:20%"></colgroup>${HEAD}<tbody>${h}</tbody></table></div>`
      + '<p class="hint lg"><i class="sr"></i>생산 <i class="sd"></i>예상 더미(앞 코일 대비 변경)</p>';
  }

  function conditions(l) {
    // 처음 보는 사람도 읽히게(10/27 사용자: 화면번호·표 이름·내부 용어 빼고, M/C·표면사상은 그대로, 지키는 정도는 지난 1년 %)
    const K = (O.keep || {})[l] || {};
    const pc = (no, what) => (K[no] == null ? '<span class="bk">—</span>' : `<b>${(+K[no]).toFixed(K[no] >= 99.95 ? 0 : 1)}%</b><div class="bk">${what}</div>`);
    const na = '<span class="bk">해당 없음(2CGL만)</span>';
    const sts = l === '2CGL';
    // 작업지시서 우선순위 차례(두께·폭 > 재질 > 도금량 > 후처리 > 내경). 모든 조건은 '관문': 하나라도 못 맞추면 다음 순서로 못 옴(10/27 사용자). 한눈에 보이게 한 줄씩(10/27 사용자)
    const ok1 = l === '1CGL' ? '97' : '94';
    const C = [
      ['순서', '아래 조건을 <b>모두</b> 지키는 코일 중 <b>지금 폭에 가장 가까운 코일</b>(광폭 → 소폭을 길게) · 같은 폭이면 같은 계약 → 두께 → 재질 → 도금량 → 후처리 → 내경', '하나라도 위반 시 후속 불가. 이을 코일이 없으면 가장 넓은 폭으로 새 단위, 두께 묶음이 끝나면 가장 가까운 두께 묶음으로 ⚠', `<b>${ok1}%</b><div class="bk">1년 모두 지킨 이음</div>`],
      ['대상', 'MES 작업지시 대상 선정 화면의 코일 전부', '매일 아침 받아 옴', '<span class="bk">—</span>'],
      ['① 강종', '가동계획 그대로(M/C 날짜 유지)', 'M/C는 가동계획에서 정함', pc('1', '같은 강종 연속')],
      ['② 두께', '차 <b>0.3mm</b>(2CGL 박물 0.2) · 비 <b>1.3배</b> 이내', '용접부 파단', '<b>99%</b><div class="bk">1.0t 미만 0.3mm 안</div>'],
      ['③ 폭', '넓은 폭 → 좁은 폭. 넓힘은 <b>모든 강종 300mm</b>까지, 같은 두께면 안 넓힘', '롤 가장자리 자국', pc('2', '넓어지지 않은 이음')],
      ['④ 재질', '같은 재질(CQ·DQ·DDQ·EDDQ·Gr.C·Gr.E 극저·Gr.E 저탄)끼리 묶음: 폭보다 재질 먼저 · 0.6t 이하 DQ·DDQ(극저 = ULC, 극저탄소강)는 꼭 묶음. 연속 불가 조합(올리든 내리든 같음): <b>AZ</b> CQ↔EDDQ(사이 DQ·DDQ) · <b>CQ↔Gr.E 저탄</b>(사이 Gr.E 극저 1개) · LFQ·DQ·DDQ·EDDQ↔Gr.E · Gr.C/D↔EDDQ / <b>PosMAC</b> Gr.C↔LFQ·DQ·DDQ·EDDQ · CQ↔DDQ·EDDQ · Gr.E↔DQ·DDQ·EDDQ · CQ↔Gr.E 저탄 / 바로 이어도 됨: CQ↔Gr.E 극저 · Gr.B→Gr.E 저탄 · AL(알코스타)은 온도가 비슷해 묶기만. Gr.E 저탄/극저 = 소재강종(CSP1-FL = 저탄 · CSP570-HG = 극저, 공정출하 10/29)', '노 온도 차(녹취 10/27: 저탄 550℃·Gr.C 650℃ vs DQ계 780~850℃)', '<b>적용</b> <span class="bk">등급 = 주문 제품 규격(KS-SA1C·SGLCC = CQ, A463DQ = DQ, DX53D·A463DDS = DDQ, DX54D·SA1E = EDDQ, A792Gr.550·SGLC570 = Gr.E → 소재강종으로 저탄/극저, S350GD·SGMC400 = Gr.C), 없으면 소재 규격 코드표</span>'],
      ['⑤ 도금량', '같은 도금량끼리 되도록 묶음', '바뀌면 더미(아래 기준표)', '<span class="bk">—</span>'],
      ['⑥ 후처리', sts ? '같은 층 약액 바로 안 이음, 사이 <b>2코일</b>: 1층 TX·SX·RX·QX·MX·GX·DP·DA·BX·BP / 2층 KX·IX / LX·NX' : '연결 큰 상관 없음(AL·AZ)', sts ? '코터 청소 약 2시간' : '', sts ? pc('15', '같은 층 바로 이음 1년 1번') : na],
      ['⑦ 내경', '<b>508·610</b> 같은 것끼리. 0.6t 미만은 유지, 후물만 한두 번', '슬리브 교체 · 주문 내경 조회 추가', '<span class="bk">자료 대기</span>'],
      ['⑧ 표면사상', '같은 표면사상끼리 묶음', sts ? '451일 중 431일' : '1CGL은 ①과 같음', sts ? '<b>96%</b>' : '<b>100%</b>'],
      ['⑨ AL-STS', 'AL 기간 안에만, 두껍고 넓은 것 → 얇고 좁은 것', '1년 25번 모두', sts ? pc('13', 'AL-STS 25번') : na],
      ['⑩ M/C 뒤 가전', 'M/C 날 첫 <b>10코일</b> 가전(GE) 금지', '롤 안정 전', '<b>100%</b>'],
      ['⑪ 보류·산적', '품질 보류 코일 제외 · 같은 계약·사이즈는 2단 먼저', '보류 표·저장위치 조회 추가', '<span class="bk">자료 대기</span>'],
      ['시간', '무게 ÷ 시간당 생산량(2026년 같은 두께·폭 실적)', '무게는 지금 추정', '<span class="bk">추정</span>'],
    ];
    const WORDS = '<p class="hint"><b>더미</b> = 사양이 바뀔 때 흘리는 연결용 코일 · <b>후처리</b> = 도금 위에 바르는 약액 · <b>지킴</b> = 지난 1년 실제 생산에서 지킨 비율</p>';
    return `<section class="card"><h2>편성 조건 <small class="bk">${l} · 작업지시서 우선순위 차례</small></h2>` + WORDS
      + '<div class="scroll"><table class="t cond"><thead><tr><th>조건</th><th class="l">기준</th><th class="l">이유 · 비고</th><th>지키는 정도<br><small class="bk">지난 1년</small></th></tr></thead><tbody>'
      + C.map((r) => `<tr><td class="l"><b>${r[0]}</b></td><td class="l wrap">${r[1]}</td><td class="l bk wrap">${r[2]}</td><td class="num">${r[3]}</td></tr>`).join('') + '</tbody></table></div></section>'
      + dummyBox(l);
  }

  function dummyBox(l) {
    // 더미 기준표(10/27 사용자 "다시 생각해"): (가) 1년 더미가 어디서 들어갔나 → (나) 순서로 줄일 수 있는 것(사양 변화별, 계산에 쓰는 값) → (다) 순서로 못 바꾸는 것(M/C·재가동, 참고)
    const X = (O.dummyCtx || {})[l] || {};
    const pt = O.condSrc === '학습 방 1년 조건표';
    const T = (O.cond || []).map((r) => ({ c: r.cond, ...(r.lines[l] || {}) })).filter((x) => x.n);
    const NAME = { '새 지시서': '다른 작업지시로 넘어감' };
    const base = T.find((x) => x.c === '새 생산번호');
    const big = T.filter((x) => x.c !== '새 생산번호' && x.exp >= 1);
    const small = T.filter((x) => x.c !== '새 생산번호' && x.exp < 1);
    const sh = (X.share || []).slice().sort((a, b) => b.t - a.t);
    const tot = sh.reduce((s, r) => s + r.t, 0);
    const CAN = (c) => (c.startsWith('두께') ? '<b>예</b>: 아래 (나)' : c.startsWith('강종') ? '아니오: M/C(가동계획에서 정함)' : c.startsWith('긴 휴지') ? '아니오: 휴지 뒤라 불가피' : '아니오: 불량·설비 문제 등');
    const sCan = sh.filter((r) => r.cat.startsWith('두께')).reduce((s, r) => s + r.pct_t, 0);
    const cv = (O.condVal || {})[l];
    let h = `<section class="card"><h2>더미 기준표 <small class="bk">${l} · 지난 1년 실적</small></h2>`;
    if (sh.length) {
      h += `<h3>(가) 더미는 어디서 들어갔나</h3><p class="hint">지난 1년 ${l} 더미 ${n0(tot)}t 중 작업지시 순서로 줄일 수 있는 몫은 <b>${n0(sCan)}%</b>(두께·폭이 크게 바뀐 곳). 나머지는 M/C·휴지·설비 문제 때라 순서와 상관없음.</p>`
        + '<div class="scroll"><table class="t cond"><thead><tr><th class="l">언제 들어갔나</th><th>횟수</th><th>더미 코일 · 톤</th><th>비중</th><th class="l">순서로 줄일 수 있나</th></tr></thead><tbody>'
        + sh.map((r) => `<tr><td class="l">${esc(r.cat)}</td><td class="num">${n0(r.events)}번</td><td class="num">${n0(r.coils)}코일 · ${n0(r.t)}t</td><td class="num"><b>${n0(r.pct_t)}%</b></td><td class="l">${CAN(r.cat)}</td></tr>`).join('')
        + '</tbody></table></div>';
    }
    h += `<h3>(나) 순서 계산에 쓰는 값: 사양이 이렇게 바뀌면</h3><p class="hint">같은 강종 안에서 앞 코일 → 다음 코일 사이에 이것이 바뀌었을 때 지난 1년 실적. 여러 개가 같이 바뀌면 더함. 매일 새 실적으로 다시 계산(바뀐 값은 아래 '기준 변경 이력').</p>`
      + `<div class="scroll"><table class="t cond dtab"><thead><tr><th class="l">바뀌는 것</th><th>${pt ? '지난 1년' : '최근 3개월'} 횟수</th><th>더미가 들어간 비율</th><th>들어가면 보통</th><th>계산에 쓰는 값<br><small class="bk">한 번 바뀔 때 평균</small></th></tr></thead><tbody>`
      + big.map((x) => { const r = x.rate || 0; return `<tr><td class="l">${esc(NAME[x.c] || x.c)}</td><td class="num">${n0(x.n)}번</td><td class="num">${(r * 100).toFixed(0)}%</td><td class="num">${pt && r > 0 ? `${n1(x.dn / r)}코일 · ${n1(x.dt / r)}t` : (x.minIf ? `${n0(x.minIf)}분` : '-')}</td><td class="num"><b>${n1(x.exp)}분</b></td></tr>`; }).join('')
      + '</tbody></table></div>'
      + (small.length ? `<p class="hint">그 밖의 변화(${small.map((x) => esc(NAME[x.c] || x.c)).join(' · ')})는 더미가 들어간 비율이 ${Math.round(Math.min(...small.map((x) => (x.rate || 0) * 100)))}~${Math.round(Math.max(...small.map((x) => (x.rate || 0) * 100)))}%로, 사양이 안 바뀌어도 생기는 수준(같은 사양 다음 코일 ${base ? ((base.rate || 0) * 100).toFixed(1) : '-'}%)과 거의 같아 <b>0분으로 봄</b>.</p>` : '');
    if ((X.mc || []).length || (X.restart || []).length) {
      h += '<h3>(다) 순서로 조정 불가한 더미 (참고)</h3><div class="scroll"><table class="t cond"><thead><tr><th class="l">경우</th><th>지난 1년</th><th>라인 정지(보통)</th><th>더미(보통)</th></tr></thead><tbody>'
        + (X.mc || []).map((r) => `<tr><td class="l">M/C ${esc(r.a)} → ${esc(r.b)}</td><td class="num">${n0(r.n)}번</td><td class="num">${hm(r.stop)}</td><td class="num">${n0(r.dn)}코일 · ${n0(r.dt)}t</td></tr>`).join('')
        + (X.restart || []).filter((r) => r.n >= 3).map((r) => `<tr><td class="l">${esc(r.stop)} 쉬고 다시 돌릴 때</td><td class="num">${n0(r.n)}번</td><td class="num bk">—</td><td class="num">${n0(r.dn)}코일 · ${n0(r.dt)}t</td></tr>`).join('')
        + '</tbody></table></div>';
    }
    if (cv) h += `<p class="hint">맞는지 확인(${esc(cv.period)}): 하루 실제 더미 평균 ${cv.actual}분 · (나)로 계산 ${cv.pred}분. 날마다의 실제 더미와는 잘 안 맞는데(같이 오르내리는 정도 ${cv.corr}, 1이면 완전히 맞음), 하루 더미의 큰 몫이 (가)의 M/C·설비 문제처럼 순서와 상관없는 데서 나오기 때문. 순서끼리 비교(어느 순서가 더미가 적나)에만 씀.</p>`;
    return h + learnBox() + '</section>';
  }

  // 현장 시계 · 지난 작업 돌아보기(10/27 사용자 '패치 시작해': 작업순서 분석 화면에서 옮김): 강종 연속 생산 며칠째·AL-STS 다음 예상 / 제안 vs 실제 / 규칙과 다르게 넘어간 곳
  function boardCard(l) {
    const B = O.board;
    if (!B) return '';
    const ck = (B.clock || []).filter((c) => c.line === l);
    const ev = (B.eval || {})[l], ux = (B.unexp || {})[l];
    const pc = (v) => (v == null ? '-' : `${(+v).toFixed(0)}%`);
    const dd = (s) => (s && s.length === 8 ? `${+s.slice(4, 6)}/${+s.slice(6, 8)}` : md(s));
    let h = `<section class="card"><h2>작업 실적 비교 <small class="bk">${l} · 최근 1년 실적 대비</small></h2><div class="wb-g">`;
    h += `<div class="wb"><h3>강종 연속 생산 · AL-STS</h3>${ck.length ? ck.map((c) => `<p class="wb-ck"><b class="gt ${c.kind === 'STS' ? 'gt2' : 'gt1'}">${c.kind === 'STS' ? 'AL-STS' : '강종'}</b> ${esc(String(c.text || '').replace(/^강종 /, '').replace(/\((\d+\/\d+)부터\)\.?\s*지난\s*1년\s*\S+\s*(?:캠페인|연속\s*생산)은\s*/u, '($1~) · 최근 1년 ').replace(/\((\d+)번\)/, '($1회)'))} <span class="bk">(${md(c.date)} 기준)</span></p>`).join('') : '<p class="bk">자료 없음</p>'}</div>`;
    h += `<div class="wb"><h3>제안 순서 vs 실제 작업지시</h3>${ev ? `<p class="bk">${dd(ev.day)} 대상 ${n0(ev.pool)}코일 · 작업지시 ${n0(ev.issued)}코일 기준</p>`
      + '<table class="t cond wb-t"><thead><tr><th class="l"></th><th>제안 순서</th><th>MES 등록 순서</th></tr></thead><tbody>'
      + `<tr><td class="l">바로 다음 코일을 맞힌 비율</td><td class="num"><b>${pc(ev.next_p)}</b></td><td class="num">${pc(ev.next_m)}</td></tr>`
      + `<tr><td class="l">실제 지시된 코일이 앞쪽에 든 비율</td><td class="num"><b>${pc(ev.top_p)}</b></td><td class="num">${pc(ev.top_m)}</td></tr></tbody></table>`
      + `<p class="hint">${(ev.next_p ?? 0) < (ev.next_m ?? 0) ? 'MES 등록 순서 대비 적중률 낮음(납기 · 주문 우선순위 미반영)' : 'MES 등록 순서 대비 적중률 높음'}</p>` : '<p class="bk">작업지시 3코일 이상인 날 없음</p>'}</div>`;
    h += '</div>';
    if (ux && ux.items && ux.items.length) {
      h += `<h3>${md(ux.date)} 규칙 예외 <small class="bk">${ux.items.length}곳 · 사유별(괄호 = 최근 1년)</small></h3><div class="wb-cats">`
        + ux.cats.map((c) => `<span class="cgb" title="${esc(c.desc || '')}"><b>${esc(c.cat)}</b> ${c.n}곳${c.n1y ? ` <span class="bk">(${n0(c.n1y)})</span>` : ''}</span>`).join('') + '</div>'
        + '<details class="fx"><summary>상세</summary><div class="scroll"><table class="t cond wbx"><thead><tr><th>시각</th><th class="l">앞 코일 → 다음 코일</th><th class="l">예외 규칙</th><th class="l">이유</th><th class="l">규칙 준수 시 다음 코일</th></tr></thead><tbody>'
        + ux.items.map((x) => `<tr><td>${esc(x.time)}</td><td class="l">${esc(x.a_spec)} → ${esc(x.b_spec)}</td><td class="l">${esc(x.rule)}</td><td class="l">${esc(x.why_s)}<div class="bk">${esc(x.ctx_s || '')}</div></td><td class="l bk">${esc(x.alt_s || '')}</td></tr>`).join('')
        + '</tbody></table></div></details>';
    }
    return h + '</section>';
  }

  function learnBox() {             // 기준 변경 이력(보고용, tools/learn_sync.publish): 적용한 기준 변경 · 검토 결과
    const E = O.learnLog || [];
    if (!E.length || !E[0].applied) return '<h3>기준 변경 이력</h3><p class="hint">최근 바뀐 기준 없음</p>';
    const sgn = (p) => (p == null ? '-' : `${p > 0 ? '+' : '−'}${Math.abs(p)}%`);
    const ST = { '적용 중': 'ok', '휴지 기준으로 반영': 'ok', '미적용': 'no', '점검용': 'mid', '검토 중': 'mid' };
    return '<h3>기준 변경 이력</h3>' + E.slice().reverse().map((e) => `<div class="lg-day"><b>${esc(e.at)}</b></div>`
      + (e.applied.length ? '<div class="scroll"><table class="t cond lgt"><thead><tr><th class="l">조정한 기준</th><th>이전</th><th>변경</th><th>증감</th></tr></thead><tbody>'
        + e.applied.map((c) => `<tr><td class="l">${esc(c.what)}</td><td class="num">${esc(c.before)}${c.u}</td><td class="num"><b>${esc(c.after)}${c.u}</b></td><td class="num">${sgn(c.pct)}</td></tr>`).join('') + '</tbody></table></div>' : '')
      + (e.review.length ? '<div class="scroll"><table class="t cond lgt"><thead><tr><th>구분</th><th class="l">검토한 조건·규칙</th><th class="l">근거 수치</th><th>결과</th><th class="l">비고</th></tr></thead><tbody>'
        + e.review.map((r) => `<tr><td>${esc(r.kind)}</td><td class="l wrap">${esc(r.what)}</td><td class="l bk wrap">${esc(r.detail || '-')}</td><td><span class="lgs ${ST[r.status] || 'mid'}">${esc(r.status)}</span></td><td class="l bk wrap">${esc(r.why || '')}</td></tr>`).join('') + '</tbody></table></div>' : '')).join('');
  }


  let rLine = null;
  function rulesInto(el) {                                      // 기준·사양(작업 순서 화면 맨 아래): 라인 고르기 + 편성 조건 · 기준표 · 기준 변경 이력
    if (!el || !O) return;
    const L = Object.keys(O.lines);
    rLine = rLine && L.includes(rLine) ? rLine : (line && L.includes(line) ? line : L[0]);
    el.innerHTML = `<div class="seg wo-rl">${L.map((l) => `<button type="button" data-l="${l}" aria-pressed="${l === rLine}">${l}</button>`).join('')}</div>` + conditions(rLine);
    el.querySelectorAll('.wo-rl button').forEach((b) => b.onclick = () => { rLine = b.dataset.l; rulesInto(el); });
  }

  /* 판매그룹별(10/29 사용자 '그룹별로 수치 · 합계로 그래프'): 돌릴 대상 코일을 그룹마다 날짜별 톤(진한 칸 = 첫날, 옅은 칸 = 그 뒤) */
  function grpBars(v) {
    const its = v.items || [];
    if (!its.length) return '';
    const d0 = its.map((x) => x.day).filter(Boolean).sort()[0];
    const G = {};
    its.forEach((x) => { const gk = x.grp && x.grp !== '미상' ? ko(x.grp) : '기타', g = (G[gk] = G[gk] || { a: 0, b: 0, n: 0 }); g[x.day === d0 ? 'a' : 'b'] += x.t || 0; g.n += 1; });
    const R = [['합계', Object.values(G).reduce((s, g) => ({ a: s.a + g.a, b: s.b + g.b, n: s.n + g.n }), { a: 0, b: 0, n: 0 })], ...Object.entries(G).sort((x, y) => (y[1].a + y[1].b) - (x[1].a + x[1].b))];
    const mx = Math.max(1, ...R.map(([, g]) => g.a + g.b)), P = (x) => (100 * x / mx).toFixed(2) + '%';
    return `<div class="gbl"><span><i class="a"></i>${esc(md(d0))}</span><span><i class="b"></i>그 뒤</span><span class="bk">판매그룹별 톤</span></div><div class="gbs">`
      + R.map(([g, x], i) => `<div class="gb${i === 0 ? ' gbt' : ''}" title="${esc(g)} · ${x.n}코일 · ${n0(x.a + x.b)}t (${esc(md(d0))} ${n0(x.a)} · 그 뒤 ${n0(x.b)})"><span class="gbn">${esc(g)}</span>`
        + `<span class="gbr"><i class="a" style="width:${P(x.a)}"></i><i class="b" style="width:${P(x.b)}"></i></span><span class="gbv"><b>${n0(x.a + x.b)}</b>t · ${x.n}코일 <small class="bk">${x.a + x.b ? Math.round(100 * (x.a + x.b) / (R[0][1].a + R[0][1].b)) : 0}%</small></span></div>`).join('') + '</div>';
  }
  function render() {
    const L = Object.keys(O.lines);
    line = line && L.includes(line) ? line : L[0];
    const v = O.lines[line];
    $('wo-meta').textContent = `${UI.fmtDateTime(O.now)} 기준 · 계산 ${UI.fmtDateTime(O.built || '')}`;
    const gain = (v.mes || 0) - (v.ours || 0);
    const plan = v.plan ? Object.entries(v.plan).map(([a, t]) => `${a} ${n0(t)}t`).join(' · ') : '-';
    const blk = (v.blocks || []).map((b) => `<span class="cgb"><b>${esc(b.sur)}</b> ${n0(b.n)}코일 · ${n0(b.t)}t</span>`).join('<span class="cga">→</span>');
    $('wo-main').innerHTML = tabs() + (O.missing && O.missing.length ? `<div class="miss"><b>미반영 조건</b>: ${O.missing.map(esc).join(' / ')}</div>` : '')
      + `<section class="card"><div class="seg" id="wo-lines">${L.map((l) => `<button type="button" data-l="${l}" aria-pressed="${l === line}">${l} <small>${O.lines[l].n}코일</small></button>`).join('')}</div>`
      + '<div class="kpis" style="margin-top:12px">'
      + `<div class="kpi"><div class="l">돌릴 대상</div><div class="v">${n0(v.n)}<small>코일 · ${n0(v.tSum)}t</small></div><div class="b">대상 선정 화면 · 그중 확정 ${n0(v.nConf)}코일 · 가동계획상 ${esc(md(v.day))} 강종 ${esc(plan)}</div></div>`
      + `<div class="kpi"><div class="l">제안 순서대로면</div><div class="v">${v.until ? esc(tm(v.until)) : '-'}<small>까지</small></div><div class="b">${esc(tm(v.from))} 출발${v.after1030 ? `(이미 지시된 코일 ${n1(v.after1030)}시간 뒤)` : ''} · 생산 ${hm(v.runSum || 0)}${v.ours >= 0.5 ? ` + 예상 더미 ${n0(v.ours)}분` : ''}</div></div>`
      + `<div class="kpi"><div class="l">예상 더미 (제안 순서)</div><div class="v wv">${n1(v.ours)}<small>분</small></div><div class="b">더미 약 ${n1(v.oursDumT)}t · 사양 바뀜 ${n0(v.oursChg)}번</div></div>`
      + '</div>' + grpBars(v)
      + (v.n ? `<div class="wo-cmp${gain < 0 ? ' bad' : ''}"><b>MES 등록 순서와 비교</b>: 같은 ${n0(v.n)}코일을 대상 선정 MES 등록 순서대로 돌리면 예상 더미 ${n1(v.mes)}분 (사양 바뀜 ${n0(v.mesChg)}번) → 제안이 <b>${gain >= 0 ? `${n1(gain)}분 짧음` : `${n1(-gain)}분 김`}</b></div>` : '')
      + (blk ? `<div class="cgbs"><span class="bk">표면사상 묶음</span> ${blk}</div>` : '')
      + '</section>'
      + (v.n ? `<section class="card"><h2>${v.issued ? `이미 지시된 순서 점검 <small class="bk">대상 선정 화면 자료 없음(작업지시 전량 완료): 지시 후 생산 대기 코일을 MES 지시 순서대로 조건 점검</small>` : '제안 순서'}</h2>`
        + ((v.runs || []).length ? `<details class="wo-runs"><summary><b>편성 방식</b> · 폭 단위 ${v.runs.length}개</summary>조건(두께·폭·재질·후처리·내경)을 모두 지키는 코일 중 <b>지금 폭에 가장 가까운 코일</b>을 다음으로 → 넓은 폭에서 좁은 폭으로 길게 내려감. 더 내려갈 코일이 없으면 남은 코일 중 가장 넓은 폭으로 새 단위.<ol>`
          + v.runs.map((r) => `<li><b>${r.from}번부터 ${n0(r.n)}코일 · ${n0(r.t)}t</b>: 폭 ${n0(r.w0)} → ${n0(r.w1)} · 두께 ${r.th0 === r.th1 ? r.th0 : `${r.th0}~${r.th1}`}t${r.down >= 1 ? ` · 예상 더미 ${n1(r.down)}분` : ''}</li>`).join('') + '</ol></details>' : '')
        + `<div class="strip-lg"><span>막대 = 07시~익일 07시 라인 가동:</span><span><i class="sr"></i>생산(코일)</span><span><i class="sd"></i>예상 더미</span><span>빈 칸 = 제안 대상 아닌 시간(앞 지시 작업·대기)</span></div>${table(v)}</section>` : (O.schOld ? `<section class="card"><p><b>${esc(line)} 대상 선정 목록: 다음 자동 실행부터 나옵니다.</b> 지금까지 받은 목록이 '담당자가 편성해 둔 소재'로 걸러져 있어 ${esc(line)}가 빠졌음(10/28 조회 고침: 작업지시 대상 선정 화면 목록 = 도금생산예정일 표 전부).</p></section>`
        : `<section class="card"><p>지금 대상 선정 목록에 ${esc(line)} 코일이 없습니다(생산예정일 내일까지 · 이미 지시된 소재 제외)${v.issuedWait ? `: 지시 후 생산 대기 <b>${n0(v.issuedWait)}코일</b>` : ''}.</p></section>`))
      + boardCard(line);
    $('wo-lines').querySelectorAll('button').forEach((b) => b.onclick = () => { line = b.dataset.l; render(); });
    bindTabs();
    if (window.UI) UI.reveal($('wo-main'));
  }
  const envReady = GP.latest('cg_wo_proposal.enc.json');
  async function unlock(pw) {
    const env = await envReady;
    if (!env) { $('wo-msg').textContent = '게시된 제안이 없습니다.'; return; }
    try { O = await GP.decryptJSON(env, pw); }
    catch (e) { $('wo-msg').textContent = '⚠ 암호가 맞지 않습니다'; return; }
    if (!O.lines || !Object.values(O.lines).every((v) => !v.n || v.events)) { $('wo-msg').textContent = '예전 형식의 제안입니다: 다시 계산 후 게시가 필요합니다.'; return; }
    render();
  }
  /* 작업 순서 화면(week_seq.html)이 필요할 때 불러 붙임: 암호는 그 화면이 이미 받아 저장해 둔 것 */
  let pend = null;
  const ready = envReady.then(() => { let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ } return unlock(s || ''); }).then(() => { if (pend) rulesInto(pend); });
  window.WO_CG = { rules: (el) => { pend = el; if (O) rulesInto(el); return ready; } };
})();
