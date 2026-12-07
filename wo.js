/* 작업지시 순서 제안: published/wo_proposal.enc.json (tools/wo_sequence.py)
   라인 탭 → 요약(지금 라인 · 이번 제안 · 예상 휴지 · MES 순서와 비교) → 날짜별 제안 순서 표 → 확정 대기열(접힘)
   작업지시 규칙 탭: 라인 탭 → 편성 조건 → 휴지 기준표 → 최근 바뀐 기준 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id.replace(/^wo-/, 'wc-'));   // 작업 순서 화면 안에서 도금 제안(wo-)과 같이 쓰므로 id 앞머리 wc-
  const PW_KEY = 'cgl-analysis-pw';
  /* 11/17 용어 기준: 자료 값의 영어(Lami·Test·Roll·Dummy)·t/h 는 화면 글자만 바꿈 */
  const ko = (s) => String(s == null ? '' : s).replace(/Lami/g, '라미').replace(/단판\s*TEST|TEST|Test/g, (m) => (/단판/.test(m) ? '단판 시험' : '시험')).replace(/\(Roll\)/g, '(롤)').replace(/\(Dummy\)|DUMMY|Dummy/g, (m) => (m[0] === '(' ? '(더미)' : '더미')).replace(/t\/h\b/g, 't/시간');
  const esc = (s) => ko(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const md = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '');
  const WD = '일월화수목금토';
  const dayNm = (d) => `${md(d)}(${WD[new Date(d + 'T00:00:00').getDay()]})`;
  // 'MM-DD HH:MM' → 그날이면 시각만, 다른 날이면 날짜도
  const tm = (s, d) => (!s ? '' : (d && s.slice(0, 5) === d.slice(5) ? s.slice(6) : `${+s.slice(0, 2)}/${+s.slice(3, 5)} ${s.slice(6)}`));
  const hm = (m) => { m = Math.round(m); return m >= 60 ? `${Math.floor(m / 60)}시간\u00a0${m % 60}분` : `${m}분`; };   // 줄바꿈 때 '분'만 떨어지지 않게
  const TIER = { 1: '수출', 2: '내수·수요개발·주문재', 3: '계획재' };
  const BLK = { general: '일반', pvs2: 'PVS2', print: '프린트' };
  const DZ = [['col', '색·도료 교체'], ['order', '주문 바뀜'], ['test', '단판 시험'], ['roll', '폭(롤)'], ['dummy', '두께(더미)'], ['block', '블록·프린트 전환']];
  let O = null, line = null;
  const openDays = new Set();                                     // 펼친 날(11/10: 날짜 줄만 먼저: 표가 2만px 이던 것)
  const view = 'seq';                                          // 11/11: 규칙 탭 → 작업 순서 화면 맨 아래 '기준·사양'(rulesInto)
  const tabs = () => '';
  const bindTabs = () => {};

  function row(x, day) {
    const dn = x.downMin > 0.5;
    const rdy = x.ready > O.today;
    const why = (x.why || '').replace(/PF입고예정일 비어 있음\(PF종류 [^)]*\)( · )?/, '');   // 준비 칸에 따로 보임
    const prep = [];
    if (x.paint) prep.push(`도료 ${rdy && x.ready === x.paint ? `<b class="rdy">${md(x.paint)}</b>` : md(x.paint)}`);
    if (x.pf && x.pf !== '00') prep.push(`PF ${esc(x.pf)} ${x.pfDate ? md(x.pfDate) : (x.dateErr && x.dateErr.includes('PF') ? '' : '<b class="rdy">입고일 없음</b>')}`);
    if (x.dateErr) prep.push(`<b class="rdy" title="MES 입고예정일이 반년 넘게 먼 날짜: 입력 오류로 보고 기다리지 않게 계산">${esc(x.dateErr)} (확인)</b>`);
    if (x.smat) prep.push(`<b class="rdy">부자재 ${esc(x.smat)}</b>`);
    if (why) prep.push(`<span class="why">${esc(why)}</span>`);
    return `<tr${dn ? ' class="hasdn"' : ''}><td class="c"><b>${x.seq}</b></td>`
      + `<td class="tm">${dn ? `<span class="bk">휴지 ${tm(x.downStart, day)}</span><br>` : ''}<b>${tm(x.start, day)}</b> – ${tm(x.end, day)}</td>`
      + `<td class="l"><b>${esc(x.item)}</b><span class="gt gt${x.tier}">${TIER[x.tier]}</span><br><span class="bk">${esc(x.pdt)} · ${BLK[x.block]} · ${esc(x.con)}</span></td>`
      + `<td class="l wr">${x.thk} × ${n0(x.wdt)}<br><span class="bk">${esc(x.top || x.color)}${x.back ? ` / 이면 ${esc(x.back)}` : ''}${x.top ? '' : ' <span title="풀 코드 대기(도료 코드 조회)">…</span>'}</span></td>`
      + `<td class="num" title="${esc(x.speedSrc)}"><b>${x.t.toFixed(1)}t</b> · <span style="white-space:nowrap">${n0(x.runMin)}분</span><br><span class="bk">L/S ${x.ls} · ${x.tph}t/시간</span>${x.tMade > 0.5 ? `<br><span class="bk" title="지시 ${x.tDrt}t 중 ${x.tMade}t 이미 생산">남은 양</span>` : ''}</td>`
      + `<td class="l wr">${(x.chg || []).map((c) => `<div>${esc(c)}</div>`).join('')}</td>`
      + `<td class="l wr">${(x.downs || []).length ? ((x.downs.length > 1 && dn) ? `<div class="wo-ds">합계 ${n0(x.downMin)}분</div>` : '') + x.downs.filter((d) => d.m).map((d) => `<div class="wo-dl" title="${esc(d.b)}">${esc(String(d.c).replace(/^\d{4}\s*/, '').replace(/\s*—.*$/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim())} <span class="wo-dm">${d.m}분</span></div>`).join('') : '<span class="bk">없음</span>'}</td>`
      + `<td class="l">${prep.join('<br>') || '<span class="bk">-</span>'}</td></tr>`;
  }
  const HEAD = '<thead><tr><th>순서</th><th>시간</th><th class="l">품명 · 그룹</th><th class="l">두께 × 폭 · 색</th><th>톤 · 생산</th><th class="l">앞 작업 대비 변경</th><th class="l">전환 휴지</th><th class="l">준비 (도료·PF·부자재)</th></tr></thead>';
  const NC = 8;
  const LEG = '<div class="strip-lg"><span>막대 = 07시~익일 07시 라인 가동:</span><span><i class="sr"></i>생산(숫자 = 순서)</span><span><i class="sd"></i>전환 휴지</span><span><i class="sp"></i>휴지계획</span><span><i class="sw"></i>대기(도료·PF 준비 전)</span><span><i class="sc"></i>이미 확정된 지시 작업</span></div>';
  // 하루 띠: 07시~다음날 07시 위에 생산(파랑)·휴지(주황)·휴지계획(회색)·대기(빨강)
  const mins = (s, d) => { if (!s) return 0; const y = +d.slice(0, 4), t = Date.UTC(y, +s.slice(0, 2) - 1, +s.slice(3, 5), +s.slice(6, 8), +s.slice(9, 11)), b = Date.UTC(y, +d.slice(5, 7) - 1, +d.slice(8, 10), 7, 0); return Math.max(0, Math.min(1440, (t - b) / 6e4)); };   // 하루 = 07시~다음날 07시(MES 일수 기준, 10/22 사용자)
  function strip(v, ph, d, byS, first) {
    const seg = []; let x0min = null;
    const add = (a, b, cls, tip, lab) => { const x0 = mins(a, d), x1 = mins(b, d); if (x1 <= x0) return; if (x0min == null || x0 < x0min) x0min = x0;
      seg.push(`<i class="${cls}" style="left:${(x0 / 14.4).toFixed(2)}%;width:${((x1 - x0) / 14.4).toFixed(2)}%" title="${esc(tip)}">${lab && x1 - x0 >= 40 ? `<b>${lab}</b>` : ''}</i>`); };
    (v.events || []).forEach((e) => {
      if (e.kind === 'job') { const x = byS[e.seq]; if (!x) return; if (x.downMin > 0.5) add(x.downStart, x.start, 'sd', `${x.seq} 앞 전환 휴지 ${n0(x.downMin)}분`); add(x.start, x.end, 'sr', `${x.seq}번 ${x.item} ${x.color} ${x.t}t · ${tm(x.start, d)}~${tm(x.end, d)}`, x.seq); }
      else if (e.ph === ph) add(e.start, e.end, e.kind === 'plan' ? 'sp' : 'sw', `${e.kind === 'plan' ? '휴지계획' : '대기(준비 안 된 지시)'} ${n0(e.min)}분`, e.kind === 'plan' ? '휴지' : '대기');
    });
    if (first && x0min > 0) seg.unshift(`<i class="sc" style="left:0;width:${(x0min / 14.4).toFixed(2)}%" title="작업대기(MES 작업지시 내려감: 제안 대상 아님)">${x0min >= 90 ? '<b>작업대기</b>' : ''}</i>`);
    return `<div class="strip">${seg.join('')}<span class="h0">7시</span><span class="h6">13시</span><span class="h12">19시</span><span class="h18">1시</span><span class="h24">7시</span></div>`;
  }

  /* 12/7 사용자 '작업지시 제안을 작업 순서랑 동일한 양식으로': 주간 순서와 같은 줄(날 머리 · 전환 휴지 줄 · 순번 · 시간 · 계약 · 사양 칩 · 톤 · 시간). 날짜 줄을 눌러 펼치는 것(11/10)은 그대로, 끝 칸 = 앞 작업 대비 변경 · 준비 */
  function tableWS(v, items, ph) {
    const F = window.WSFMT, byS = {}; items.forEach((x) => { byS[x.seq] = x; });
    const hmOf = (s) => String(s || '').slice(6);
    const bar = (d) => { const seg = (a, z, c) => { const x0 = mins(a, d), x1 = mins(z, d); return x1 > x0 ? `<i class="${c}" style="left:${(x0 / 14.4).toFixed(2)}%;width:${((x1 - x0) / 14.4).toFixed(2)}%"></i>` : ''; };
      return `<div class="dbar">${(v.events || []).map((e) => { if (e.kind === 'job') { const x = byS[e.seq]; return x && x.day === d ? (x.downMin > 0.5 ? seg(x.downStart, x.start, 'd') : '') + seg(x.start, x.end, 'r') : ''; } return e.ph === ph && e.day === d ? seg(e.start, e.end, e.kind === 'plan' ? 'p' : 'g') : ''; }).join('')}</div>`; };
    let h = '', cur = null;
    (v.events || []).forEach((e) => {
      if (e.kind === 'job' ? !byS[e.seq] : e.ph !== ph) return;
      const d = e.kind === 'job' ? byS[e.seq].day : e.day;
      if (d !== cur) {
        cur = d; const o = ((v.days || {})[ph] || {})[d] || {};
        h += `<tr class="dh day" data-day="${ph}${d}" tabindex="0" aria-expanded="${openDays.has(ph + d)}" style="cursor:pointer"><td colspan="7"><div class="dhh"><b><i class="wo-ch">▸</i> ${F.dnm(d)}</b><span>작업 ${n0(o.n)}건 · ${n0(o.t)}t</span><span>생산 ${F.hrs(o.run || 0)} · 휴지 ${n0(o.down)}분${o.plan ? ` · 휴지계획 ${F.hrs(o.plan)}` : ''}${o.wait ? ` · 대기 ${F.hrs(o.wait)}` : ''}</span></div>${bar(d)}</td></tr>`;
      }
      const of = ` data-of="${ph}${cur}"${openDays.has(ph + cur) ? '' : ' hidden'}`;
      if (e.kind !== 'job') { h += `<tr${of} class="ev ${e.kind === 'plan' ? 'pz' : 'w'}"><td></td><td></td><td class="tm"><b>${hmOf(e.start)}</b>–${hmOf(e.end)}</td><td colspan="4">${e.kind === 'plan' ? '계획 휴지' : '기다림'} <b>${F.hrs(e.min)}</b> · ${esc(e.why)}</td></tr>`; return; }
      const x = byS[e.seq];
      if (x.downMin >= 1) h += `<tr${of} class="ch"><td colspan="7">휴지 <b>${n0(x.downMin)}분</b> ${hmOf(x.downStart)}부터${(x.downs || []).filter((q) => q.m).map((q) => ` · ${esc(String(q.c).replace(/^\d{4}\s*/, '').replace(/\s*—.*$/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim())} ${q.m}분`).join('')}</td></tr>`;
      const cx = { ...x, code: x.top, codeBack: x.back, len: x.lenDrt };
      const tag = x.fixed ? '<span class="cp kw" title="확정 작업지시">작업대기</span>' : '<span class="cp kj" title="소재 매치 · 작업지시 확정 전">지시대기</span>';
      const prep = [];
      if (x.dateErr) prep.push(`<b class="rdy" title="MES 입고예정일이 반년 넘게 먼 날짜: 입력 오류로 보고 기다리지 않게 계산">${esc(x.dateErr)} (확인)</b>`);
      if (x.smat) prep.push(`<b class="rdy">부자재 ${esc(x.smat)}</b>`);
      const why = (x.why || '').replace(/PF입고예정일 비어 있음\(PF종류 [^)]*\)( · )?/, ''); if (why) prep.push(esc(why));
      h += `<tr${of} class="j${x.fixed ? ' fx' : ''}" data-id="${esc(x.con || '')}"><td></td><td class="no">${x.seq}</td>`
        + `<td class="tm"><b>${hmOf(x.start)}</b>–${hmOf(x.end)}${x.start && x.end && x.start.slice(0, 5) !== x.end.slice(0, 5) ? '<div class="sub">익일 종료</div>' : ''}</td>`
        + `<td class="c-con"><div class="cn">${esc(x.con || '계약 미연결')}</div><div class="cd">${tag}</div><div class="sub"><b title="품명(제품 코드 ${esc(x.pdt)})">${esc(x.item || x.pdt)}</b>${x.ready && x.ready > O.today ? '<div class="wr" title="도료·필름 입고 뒤">' + F.md(x.ready) + '부터 가능</div>' : ''}</div></td>`
        + `<td class="c-sp"><div class="sp">${F.chips(cx)}</div></td>`
        + `<td class="nm" title="${esc(x.speedSrc)}"><b>${(+x.t).toFixed(1)}<small>t</small></b><div class="sub"><span class="nw">${F.hrs(x.runMin)}</span> · <span class="nw">기준 속도 ${n0(x.ls)}m/분</span></div>${x.tMade > 0.5 ? `<div class="sub" title="지시 ${x.tDrt}t 중 ${x.tMade}t 이미 생산">남은 양</div>` : ''}</td>`
        + `<td class="wy">${(x.chg || []).map((c) => `<div class="wo-why">${esc(c)}</div>`).join('')}${prep.map((q) => `<div>${q}</div>`).join('')}</td></tr>`;
    });
    return `<table class="ws wo-ws"><colgroup><col style="width:12px"><col style="width:44px"><col style="width:118px"><col style="width:196px"><col><col style="width:150px"><col style="width:220px"></colgroup>${h}</table>`
      + '<p class="hint lg"><i class="sr"></i>생산 <i class="sd"></i>전환 휴지 <i class="sp"></i>휴지계획 <i class="sw"></i>대기 · 날짜 줄을 누르면 펼침 · 끝 칸 = 앞 작업 대비 변경 · 준비</p>';
  }
  function table(v, items, ph) {
    if (window.WSFMT) return tableWS(v, items, ph);
    const byS = {}; items.forEach((x) => { byS[x.seq] = x; });
    let h = '', curDay = null;
    (v.events || []).forEach((e) => {
      if (e.kind === 'job' ? !byS[e.seq] : e.ph !== ph) return;
      const d = e.kind === 'job' ? byS[e.seq].day : e.day;
      if (d !== curDay) {
        const first = curDay == null;
        curDay = d;
        const s = ((v.days || {})[ph] || {})[d] || {};
        h += `<tr class="day" data-day="${ph}${d}" tabindex="0" aria-expanded="${openDays.has(ph + d)}"><td colspan="${NC}"><div class="dayh"><i class="wo-ch">▸</i><b>${dayNm(d)}</b><span>${n0(s.n)}건 · ${n0(s.t)}t · 생산 ${hm(s.run || 0)} · <em>휴지 ${n0(s.down)}분</em>${s.plan ? ` · 휴지계획 ${hm(s.plan)}` : ''}${s.wait ? ` · 대기 ${hm(s.wait)}` : ''}</span></div>${strip(v, ph, d, byS, first)}</td></tr>`;
      }
      const hid = openDays.has(ph + curDay) ? '' : ' hidden';
      if (e.kind === 'job') { h += row(byS[e.seq], curDay).replace('<tr', `<tr data-of="${ph}${curDay}"${hid}`); return; }
      h += `<tr data-of="${ph}${curDay}"${hid} class="ev ${e.kind}"><td class="c">—</td><td class="tm">${tm(e.start, curDay)} – ${tm(e.end, curDay)}</td><td colspan="${NC - 2}"><b>${e.kind === 'plan' ? '휴지계획' : '라인 멈춤(대기)'} ${hm(e.min)}</b> · ${esc(e.why)}</td></tr>`;
    });
    return `<div class="scroll"><table class="t wo"><colgroup><col style="width:5%"><col style="width:10%"><col style="width:13%"><col style="width:12%"><col style="width:9%"><col style="width:17%"><col style="width:23%"><col style="width:11%"></colgroup>${HEAD}<tbody>${h}</tbody></table></div>`
      + '<p class="hint lg"><i class="sr"></i>생산 <i class="sd"></i>전환 휴지 <i class="sp"></i>휴지계획 <i class="sw"></i>대기</p>';
  }

  // 편성 조건(순서대로) + 휴지 계산표: 사용자 10/20: 조건을 1. 2. 순번으로, 첨부 파일 이름까지
  function downTable(l) {          // 휴지 기준표: 우리 기준(조건표 × 라인 보정) · 엑셀 · 차이(분·%)
    const T = O.downTable || [], ck = ((O.downCheck || {}).lines || {})[l], f0 = (v) => (v == null ? '-' : Math.round(v));
    if (!T.length) return '';
    const sg = (d) => (d > 0.5 ? `<b class="up">+${f0(d)}</b>` : d < -0.5 ? `<b class="dn">−${f0(-d)}</b>` : '0');
    const pc = (o, e) => (e > 0.5 ? (() => { const p = (o - e) / e * 100; return p > 0.5 ? `<b class="up">+${f0(p)}%</b>` : p < -0.5 ? `<b class="dn">−${f0(-p)}%</b>` : '0%'; })() : (o > 0.5 ? '<span class="bk">엑셀 0</span>' : '-'));
    const rows = T.map((r) => {
      const x = r.lines[l] || {}, o = x.ours, e = x.excel;
      if (o == null && !e) return '';
      return `<tr><td class="l">${esc(r.name)}</td><td class="l bk wrap">${esc(x.code || '')}</td><td class="num"><b>${o == null ? '0' : f0(o)}</b></td>`
        + `<td class="num">${f0(e)}</td><td class="num">${sg((o || 0) - (e || 0))}</td><td class="num">${pc(o || 0, e || 0)}</td><td class="l bk wrap">${esc(x.excelNote || '')}</td></tr>`;
    }).join('');
    const blk = Object.entries(O.learn || {}).filter(([k]) => k.startsWith(l + '|')).map(([k, v]) => `${k.split('|')[1].replace('general', '일반').replace('pvs2', 'PVS2').replace('print', '프린트').replace('>', ' → ')} ${f0(v.median)}분`).join(' · ');
    const day = ck ? `<tr class="tot-r"><td class="l"><b>하루 합 (최근 90일 실제 순서에 적용)</b></td><td class="l bk">실제 ${f0(ck.actual)}분 · 주문 바뀜 하루 ${(ck.changes / Math.max(ck.days, 1)).toFixed(1)}번</td><td class="num"><b>${f0(ck.ours)}</b></td><td class="num">${f0(ck.excel)}</td><td class="num">${sg(ck.ours - ck.excel)}</td><td class="num">${pc(ck.ours, ck.excel)}</td><td class="l bk wrap">실제 대비 엑셀 ${f0((ck.excel - ck.actual) / ck.actual * 100)}% · 우리 기준은 1년 조건표 ${f0(ck.cond)}분을 실제에 맞춰 ×${ck.scale}</td></tr>` : '';
    return `<h3>휴지 기준표: ${l} (지시가 바뀔 때, 해당하는 줄의 분을 모두 더함)</h3>`
      + `<p class="hint">우리 기준 = 지난 1년 코일 실적으로 만든 조건표(조건끼리 겹치는 시간은 이미 뺌) × 이 라인 최근 90일 실적 보정. 같은 주문·같은 사양을 이어 돌리면 0분. 예: 상도 색이 바뀌면서 폭이 100mm 넘게 넓어지면 = 새 주문 + 상도 색만 바뀜 + 폭 넓어짐 100mm 넘게. 블록 전환은 1년 실측 중앙값(${esc(blk || '해당 없음')}). 엑셀 = ${esc(O.file || '첨부 파일')} 규칙, 차이 = 우리 기준 − 엑셀 (<b class="up">+</b> 우리가 더 길게, <b class="dn">−</b> 우리가 더 짧게).</p>`
      + '<div class="scroll"><table class="t cond dtab"><thead><tr><th class="l">바뀌는 것</th><th class="l">MES 휴지 코드</th><th>우리 기준(분)</th><th>엑셀(분)</th><th>차이(분)</th><th>차이(%)</th><th class="l">엑셀 규칙</th></tr></thead><tbody>'
      + rows + day + '</tbody></table></div>' + learnBox();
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


  function conditions(l) {
    const K = O.r15 || {}, f0 = (v) => (v == null ? '-' : Math.round(v));
    const lb = (k) => { const v = (O.learn || {})[k]; return v ? `${f0(v.median)}분 (지난 1년 ${v.n}번 중앙값)` : '-'; };
    const C = [
      ['편성 대상', 'MES 작업지시 화면의 확정여부 N · 소재매치 Y · 지시 종료일 없음 (지시일 1년 안)', '확정여부 · 소재매치 · 지시 종료일', '대상 정의'],
      ['남은 양', '지시량 − 같은 계약·지시일로 이미 생산된 코일 무게. 95% 넘게 생산됐으면 끝난 지시로 봄', '지시량 − 코일 실적 무게', '대상 정의'],
      ['① 도료 입고일', '도료생산일(입고일) 07시부터 넣을 수 있음: 당일 생산 가능(MES 일수 기준 07시)', '도료 입고예정일', '반드시 지킴'],
      ['② PF 입고일', 'PF종류가 00 이 아니면 PF입고예정일 07시부터 (당일 가능). 날짜가 비어 있으면 경고만', 'PF 종류 · PF 입고예정일', '반드시 지킴'],
      ['③ 작업대기', 'MES 작업지시가 내려간 것(작업대기)은 MES 순서 그대로 맨 앞(순서 안 바꿈)', '작업예정일 · 작업 순번', '반드시 지킴'],
      ['④ 준비된 날 순', '도료·PF 준비가 끝난 날이 빠른 지시부터(이미 준비된 지시는 모두 오늘 묶음). 그룹 순위(수출 → 내수 → 계획재)는 보지 않음: 그룹 순위는 분기 가동계획에만, 주간 실제 작업지시는 고려 안 함', '①·② 날짜', '반드시 지킴'],
      ['⑤ 휴지 최소', '같은 날 준비된 지시끼리 아래 휴지 기준표로 셈한 휴지 합이 가장 적은 순서 (블록끼리 모음: 결과적으로 같은 색·같은 주문 연속, 상도만 바뀌는 쪽 먼저, 넓은 폭 → 좁은 폭, 비슷한 두께끼리)', '아래 표', '최대한'],
      ['시각 계산', '출발 = 지금과 마지막 실적 코일 끝 중 늦은 때. 지시마다 휴지 → 생산(톤 ÷ (두께 × 폭 × L/S × 7.87)). L/S = 우리 실적. 그날 휴지계획은 그날 첫 작업 앞', '최근 코일 실적 · 휴지계획', ''],
      ['부자재상태', '불량·입고대기를 "준비" 칸에 표시 (순서에서 뺄지는 확인 중)', '부자재 상태(입고대기 · 불량)', '표시만'],
    ];
    return `<section class="card"><h2>편성 조건 <small class="bk">이 순서로 봅니다: ${l}</small></h2>`
      + '<div class="scroll"><table class="t cond"><thead><tr><th>조건</th><th class="l">내용</th><th class="l">MES 칸·자료</th><th>지키는 정도</th></tr></thead><tbody>'
      + C.map((r) => `<tr><td class="l"><b>${r[0]}</b></td><td class="l wrap">${r[1]}</td><td class="l bk">${r[2]}</td><td>${r[3]}</td></tr>`).join('') + '</tbody></table></div>'
      + '</section><section class="card">' + downTable(l) + '</section>';
  }

  let rLine = null;
  function rulesInto(el) {                                      // 기준·사양(작업 순서 화면 맨 아래): 라인 고르기 + 편성 조건 · 기준표 · 기준 변경 이력
    if (!el || !O) return;
    const L = Object.keys(O.lines);
    rLine = rLine && L.includes(rLine) ? rLine : (line && L.includes(line) ? line : L[0]);
    el.innerHTML = `<div class="seg wo-rl">${L.map((l) => `<button type="button" data-l="${l}" aria-pressed="${l === rLine}">${l}</button>`).join('')}</div>` + conditions(rLine);
    el.querySelectorAll('.wo-rl button').forEach((b) => b.onclick = () => { rLine = b.dataset.l; rulesInto(el); });
  }

  function render() {
    const L = Object.keys(O.lines);
    line = line && L.includes(line) ? line : (L.find((l) => O.lines[l].nFree) || L[0]);
    const v = O.lines[line];
    const free = v.items.filter((x) => !x.fixed), fx = v.items.filter((x) => x.fixed);
    $('wo-meta').textContent = `${UI.fmtDateTime(O.now)} 기준 · 계산 ${UI.fmtDateTime(O.built || '')}`;
    const dz = DZ.filter(([k]) => v.downFree[k] > 0.5).map(([k, nm]) => `${nm} ${n0(v.downFree[k])}`).join(' · ') || '없음';
    const gain = v.mes.sum - v.ours.sum;
    const stop = v.stop ? `<div class="miss"><b>${line} 휴지 중</b>: ${esc(v.stop.note)}. ${v.stop.until ? `재가동 ${md(v.stop.until)} 07시부터 시각 계산` : '재가동일 미정: 아래 시각은 <b>지금 바로 재가동한다고 가정</b>한 것'}</div>` : '';
    const ns = (O.nospec || []).filter((x) => x.line === line);
    const tot = { fx: 0, tfx: 0, n: 0, t: 0, dn: 0, gain: 0, wait: 0 };
    const all = L.map((l) => { const q = O.lines[l], nf = q.items.filter((x) => x.fixed).length, g = q.nFree ? q.mes.sum - q.ours.sum : 0;
      tot.fx += nf; tot.tfx += q.tFixed || 0; tot.n += q.nFree; tot.t += q.tFree || 0; tot.dn += q.downFreeSum || 0; tot.gain += g; tot.wait += q.waitN || 0;
      const fr = q.items.filter((x) => !x.fixed);
      return `<tr class="ln${l === line ? ' on' : ''}" data-l="${l}" tabindex="0"><td><b>${l}</b></td><td>${q.stop ? `<span class="wo-st off">휴지</span>` : '<span class="wo-st on">가동</span>'}</td><td><b>${nf}</b>건 · ${n0(q.tFixed)}t</td><td>${nf ? esc(tm(q.fixedUntil)) : '-'}</td><td><b>${q.nFree}</b>건 · ${n0(q.tFree)}t</td><td>${q.nFree ? `${esc(tm(fr[0].start))}부터 ${esc(tm(q.until))}까지` : '-'}</td><td><b>${hm(q.downFreeSum || 0)}</b></td><td>${q.nFree ? `<b class="${g >= 0 ? 'wo-g' : 'wo-b'}">${g >= 0 ? '−' : '+'}${hm(Math.abs(g))}</b>` : '-'}</td><td>${q.waitN ? `<b class="wo-w">${q.waitN}건</b>` : '-'}</td></tr>`; }).join('');
    const allCard = `<section class="card"><h2>전체</h2>
      <div class="scroll"><table class="t wo-all"><thead><tr><th>라인</th><th>상태</th><th>작업대기</th><th>작업대기 끝</th><th>편성 제안</th><th>제안 기간</th><th>예상 휴지</th><th title="같은 지시를 MES 작업예정일·순번대로 돌릴 때와 비교(휴지 + 도료 대기)">MES 순서 대비</th><th title="도료·PF 준비를 기다리는 지시">준비 대기</th></tr></thead><tbody>${all}
      <tr class="tot-r"><td><b>합계</b></td><td></td><td><b>${tot.fx}</b>건 · ${n0(tot.tfx)}t</td><td></td><td><b>${tot.n}</b>건 · ${n0(tot.t)}t</td><td></td><td><b>${hm(tot.dn)}</b></td><td><b class="${tot.gain >= 0 ? 'wo-g' : 'wo-b'}">${tot.gain >= 0 ? '−' : '+'}${hm(Math.abs(tot.gain))}</b></td><td>${tot.wait ? `<b class="wo-w">${tot.wait}건</b>` : '-'}</td></tr></tbody></table></div></section>`;
    $('wo-main').innerHTML = tabs() + allCard + (O.missing && O.missing.length ? `<div class="miss"><b>아직 안 들어온 자료</b>: ${O.missing.map(esc).join(' / ')}</div>` : '')
      + (ns.length ? `<div class="miss"><b>순서에서 뺀 지시 ${ns.length}건: 계약 상세(두께·폭)가 MES 에 없음</b>: ${ns.map((x) => `${esc(x.con)} ${esc(x.item)} ${x.t}t(지시 ${/^\d{4}-/.test(String(x.drtDate || '')) && (Date.now() - Date.parse(x.drtDate)) / 864e5 > 90 ? String(x.drtDate).slice(2, 4) + '/' : ''}${md(x.drtDate)})`).join(' · ')}. 오래전 지시가 종료되지 않고 남은 것으로 보임: MES 정리 확인</div>` : '')
      + `<section class="card"><div class="seg" id="wc-lines">${L.map((l) => `<button type="button" data-l="${l}" aria-pressed="${l === line}">${l} <small>${O.lines[l].stop ? '휴지' : `${O.lines[l].nFree}건`}</small></button>`).join('')}</div>${stop}`
      + '<div class="kpis" style="margin-top:12px">'
      + `<div class="kpi"><div class="l">지금 라인 · 작업대기</div><div class="v">${fx.length}<small>건</small></div><div class="b">마지막 코일 ${esc(v.lastCoil ? tm(v.lastCoil) : '-')} 끝 · 작업대기 ${n0(v.tFixed)}t 은 ${esc(tm(v.fixedUntil))}까지</div></div>`
      + `<div class="kpi"><div class="l">이번 제안(편성 대상)</div><div class="v">${v.nFree}<small>건 · ${n0(v.tFree)}t</small></div><div class="b">${v.nFree ? `${esc(tm(free[0].start))} → ${esc(tm(v.until))}` : '편성할 지시 없음'}${v.waitN ? ` · 도료·PF 준비 기다리는 지시 ${v.waitN}건` : ''}</div></div>`
      + `<div class="kpi"><div class="l">예상 휴지(제안 순서)</div><div class="v wv">${v.downFreeSum >= 60 ? `${n0(Math.floor(v.downFreeSum / 60))}<small>시간</small> ${Math.round(v.downFreeSum % 60)}<small>분</small>` : `${n0(v.downFreeSum)}<small>분</small>`}</div><div class="b">${dz}</div></div>`
      + '</div>'
      + (v.nFree ? `<div class="wo-cmp${gain < 0 ? ' bad' : ''}"><b>MES 순서 대비</b> ${v.nFree}건 · MES 작업예정일 · 순번 기준 휴지 ${n0(v.mes.down)}분${v.mes.wait ? ` + 도료 대기 ${n0(v.mes.wait)}분` : ''} → 제안 휴지 <b>${gain >= 0 ? `${n0(gain)}분 단축` : `${n0(-gain)}분 증가`}</b></div>` : '')
      + '</section>'
      + (v.nFree ? `<section class="card"><h2>${line} 제안 순서 <button type="button" class="btn sm" id="wc-exp" style="margin-left:10px">모두 펼치기·접기</button></h2>${LEG}${table(v, free, 'free')}</section>` : '')
      + (fx.length ? `<section class="card"><details class="fx"><summary>작업대기 ${fx.length}건 ${n0(v.tFixed)}t · MES 순서 유지(${esc(tm(v.from))} → ${esc(tm(v.fixedUntil))})</summary>${table(v, fx, 'fixed')}</details></section>` : '');
    $('wo-lines').querySelectorAll('button').forEach((b) => b.onclick = () => { line = b.dataset.l; render(); });
    $('wo-main').querySelectorAll('tr.ln').forEach((r) => { const f = () => { line = r.dataset.l; render(); const c = $('wo-lines'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }; r.onclick = f; r.onkeydown = (e) => { if (e.key === 'Enter') f(); }; });
    $('wo-main').querySelectorAll('tr.day').forEach((r) => { const f = () => { const k = r.dataset.day; if (openDays.has(k)) openDays.delete(k); else openDays.add(k); const on = openDays.has(k); r.setAttribute('aria-expanded', on);
      $('wo-main').querySelectorAll(`tr[data-of="${CSS.escape(k)}"]`).forEach((x) => { x.hidden = !on; }); }; r.onclick = f; r.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }; });
    const ex = $('wo-exp'); if (ex) ex.onclick = () => { const days = [...$('wo-main').querySelectorAll('tr.day')].map((r) => r.dataset.day), allOn = days.every((k) => openDays.has(k)); days.forEach((k) => (allOn ? openDays.delete(k) : openDays.add(k))); render(); };
    bindTabs();
    if (window.UI) UI.reveal($('wo-main'));
  }
  const envReady = GP.latest('wo_proposal.enc.json');
  async function unlock(pw) {
    const env = await envReady;
    if (!env) { $('wo-msg').textContent = '아직 게시된 제안이 없습니다.'; return; }
    try { O = await GP.decryptJSON(env, pw); }
    catch (e) { $('wo-msg').textContent = '⚠ 암호가 맞지 않습니다'; return; }
    if (!O.lines || !Object.values(O.lines).every((v) => v.mes)) { $('wo-msg').textContent = '예전 형식의 제안입니다: 다시 계산 후 게시가 필요합니다.'; return; }
    render();
  }
  /* 작업 순서 화면(week_seq.html)이 필요할 때 불러 붙임: 암호는 그 화면이 이미 받아 저장해 둔 것 */
  let pend = null;
  const ready = envReady.then(() => { let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ } return unlock(s || ''); }).then(() => { if (pend) rulesInto(pend); });
  window.WO_CC = { rules: (el) => { pend = el; if (O) rulesInto(el); return ready; } };
})();
