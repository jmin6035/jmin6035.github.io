/* 확정 뒤 바뀐 것(11/30 사용자 메일 — 업무분장 12.13 '확정 뒤 바뀐 순서 · 날짜 공유': 가동포털 03 '바뀐 것' 목록을 하루 한 번 확인).
   자료 ① published/seq_changes(tools/seq_changes.py): 그 주 첫 게시 03 작업 순서(확정 기준) 대비 지금 — 순서 · 라인 · 새로 들어감 · 빠짐
        ② published/sche_changes(tools/sche_changes.py): 주문진도 생산 예정일 · 작업지시일 · 라인 바뀜 중 확정 기준 시각 뒤의 것.
   판매그룹으로 먼저 묶고, 오늘 새로 바뀐 것이 있는 묶음은 펼쳐 둠. 사유는 공유 저장소가 풀린 뒤(지금 402). */
(() => {
  const $ = (id) => document.getElementById(id), PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const WD = ['일', '월', '화', '수', '목', '금', '토'], md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const dnm = (d) => (d ? `${md(d)}(${WD[new Date(d.slice(0, 10) + 'T00:00:00Z').getUTCDay()]})` : '-');
  const when = (a) => (a ? `${md(a.slice(0, 10))} ${a.slice(11, 16)}` : '-');
  const today = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  const GN = { 도금판매: '도금국내', 자동차강판판매: '자동차', 컬러건재판매: '컬러건재' }, gname = (g) => GN[g] || g || '그룹 미상';
  let SEQ = null, SCH = null, CF = {};   // CF[공장] = 저장소 확정본 기준 비교(있을 때만)
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_week_seq', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K', H = { apikey: KEY, Authorization: 'Bearer ' + KEY };   // week_seq.js 와 같은 공개용 키(읽기)
  /* 11/30 사용자 '추가 안 하나': 공유 저장소(cgl_week_seq)에 그 주 '확정'이 있으면 그 확정본을 기준으로, 확정 뒤 마지막 저장본(없으면 게시 초안)과 비교 — 도구(seq_changes)와 같은 셈 */
  const ranks = (lines) => { const o = {}; for (const [l, L] of Object.entries(lines || {})) { let k = 0; for (const e of L || []) if (e.k !== 'g' && e.id) o[e.id] = { line: l, rank: ++k }; } return o; };
  function compare(b, c) {
    const ev = [], both = Object.keys(c).filter((i) => b[i]);
    const lines = [...new Set(both.map((i) => c[i].line))];
    for (const ln of lines) { const b0 = both.filter((i) => b[i].line === ln && c[i].line === ln).sort((x, y) => b[x].rank - b[y].rank), c0 = b0.slice().sort((x, y) => c[x].rank - c[y].rank);
      const pb = {}, pc = {}; b0.forEach((i, n) => { pb[i] = n + 1; }); c0.forEach((i, n) => { pc[i] = n + 1; }); b0.forEach((i) => { if (pb[i] !== pc[i]) ev.push([i, 'seq', pb[i], pc[i]]); }); }
    both.forEach((i) => { if (b[i].line !== c[i].line) ev.push([i, 'line', b[i].line, c[i].line]); });
    Object.keys(c).filter((i) => !b[i]).forEach((i) => ev.push([i, 'add', '', `${c[i].line} ${c[i].rank}번째`]));
    Object.keys(b).filter((i) => !c[i]).forEach((i) => ev.push([i, 'del', `${b[i].line} ${b[i].rank}번째`, '']));
    return ev;
  }
  async function confirmed(kind, pw) {
    try {
      const env = await GP.latest(`week_seq_${kind}.enc.json`); if (!env) return null;
      const D = await GP.decryptJSON(env, pw), J = {}; D.jobs.forEach((j) => { J[j.id] = j; });
      const r = await fetch(`${API}?select=id,at,who,state,payload&plant=eq.${kind}&week=eq.${D.week}&order=id.asc&limit=200`, { headers: H }); if (!r.ok) return null;
      const V = []; for (const x of await r.json()) { try { V.push({ at: x.at, who: x.who, state: x.state, p: await GP.decryptJSON(JSON.parse(x.payload), pw) }); } catch (e) { /* 암호 다른 줄 */ } }
      let ci = -1; V.forEach((v, i) => { if (v.state === 'confirm') ci = i; }); if (ci < 0) return null;
      const C = V[ci], after = V.slice(ci + 1).filter((v) => v.state === 'save').pop();
      const draft = {}; { const k = {}; D.jobs.forEach((j) => { k[j.line] = (k[j.line] || 0) + 1; draft[j.id] = { line: j.line, rank: k[j.line] }; }); }
      const cur = after ? ranks(after.p.lines) : draft, at = String((after || C).at || '').replace(' ', 'T').slice(0, 16);
      return { week: D.week, base: String(C.at).slice(0, 16), who: C.who, now: after ? `${when(at)} 저장본` : `${when(String(D.built || '').replace(' ', 'T'))} 게시 초안`,
        ev: compare(ranks(C.p.lines), cur).map(([i, f, a, b]) => { const j = J[i] || {}; return [at, kind, i, j.con || '', f, a, b, (cur[i] || {}).line || j.line || '', String(j.grp || '').replace('그룹', ''), j.t || 0, j.man || '', j.dst || '']; }) };
    } catch (e) { return null; }
  }

  function rows() {
    const R = [], W = (SEQ && SEQ.weeks) || {};
    const EV = ((SEQ && SEQ.events) || []).filter((e) => !CF[e[1]]).concat(...Object.values(CF).map((c) => c.ev));
    for (const e of EV) {
      const [at, kind, , con, f, a, b, line, grp, t, man, dst] = e;
      const lab = { seq: '순서', line: '라인', add: '새로 들어감', del: '빠짐' }[f];
      const d = f === 'seq' ? b - a : 0;
      R.push({ at, kind, con, dst, line, grp, t, man, lab, from: f === 'seq' ? `${a}번째` : a || '-', to: f === 'seq' ? `${b}번째` : b || '-', diff: f === 'seq' ? (d > 0 ? `${d}칸 뒤로` : `${-d}칸 앞당김`) : '', bad: d > 0 || f === 'del' });
    }
    for (const e of (SCH && SCH.events) || []) {
      const [at, kind, con, f, a, b, line, grp, t, man] = e, base = (W[kind] || {}).base || '';
      const b9 = CF[kind] ? CF[kind].base : base; if (!b9 || at < b9) continue;   // 확정 기준 뒤의 것만
      const d = f !== 'line' && a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : 0;
      R.push({ at, kind, con, dst: '', line, grp, t, man, lab: { sche: '생산일', woDt: '작업지시일', line: '라인(주문진도)' }[f] || f, from: f === 'line' ? a : dnm(a), to: f === 'line' ? b : dnm(b), diff: d ? (d > 0 ? `${d}일 순연` : `${-d}일 선행`) : '', bad: d > 0 });
    }
    return R;
  }

  /* 11/30 사용자 '9.15 10.16 12.13 이것만': 메일 업무분장 세 줄의 공유 방법 — 9.15 주 확정(수요일 오전) · 10.16 우선순위(긴급 주문의 03 순서) · 12.13 바뀐 것 */
  let WK = {}; const LZ = {}; let LZN = 0;   /* 접힌 표는 펼칠 때 그림(한꺼번에 그리면 공통 표 처리로 화면이 멈춤) */
  const GORD = ['도금수출', '도금국내', '자동차', '자가재', '컬러건재', '컬러수출', '수요개발'];
  async function wk9(kind, pw) {
    try { const env = await GP.latest(`week_seq_${kind}.enc.json`); if (!env) return null; const D = await GP.decryptJSON(env, pw);
      let V = []; try { const r = await fetch(`${API}?select=id,at,who,state&plant=eq.${kind}&week=eq.${D.week}&order=id.asc&limit=200`, { headers: H }); if (r.ok) V = await r.json(); } catch (e) { /* 저장소 못 읽음 */ }
      const cf = V.filter((v) => v.state === 'confirm').pop(), sv = V.filter((v) => v.state === 'save').pop();
      return { D, cf, sv };
    } catch (e) { return null; }
  }
  /* 9.15 = 주간 관제 그룹별 물량의 주문서: 주(이번 주 · 다음 주) → 라인 → 그룹 → 계약번호-행.
     11/30 사용자 '일별 가동이랑 똑같이 가는 거 맞나 · 납기 지난 것을 택한 이유': 예전 목록(주간 관제의 납기순 가상 배정)은 실제 가동과 달랐음(다음 주 2CGL 35건 중 15건이 03에 없음, 20건은 03에서 1CGL 12/18~22).
     → 도금 주문서 = 01 일별 가동계획 · 03 주간 편성이 쓰는 도금 생산 캘린더(cg_calendar) 칸 주문 그대로(11/30 처음엔 판생 달력으로 했다가 주간 편성과 달라 바꿈).
     컬러 주문서 = 01 컬러 달력(cc_calendar)에 깐 주문. 그룹 줄의 '주간 관제 계획'은 주간 관제 그룹별 물량 그대로 */
  let ORDD = null;
  const stg9 = (C, con) => { try { const i = window.CTORD && CTORD.info && CTORD.info(C ? 'C' : 'G', con); return i ? `${esc(String(i.cat).replace(/^└\s*/, ''))}${i.sub ? `<small>${esc(i.sub)}</small>` : ''}` : '<span class="mu">–</span>'; } catch (e) { return '–'; } };   /* 12/6: 주문마다 진행 단계(주문진도 화면과 같은 함수) */   // 12/6: 주문진도(전체) 라인별 진행 단계 자료(ct_orders.js CTORD)
  let SJ = null, CGP = null, CCP = null, CCPG = {}, CCAL = null, CGCAL = null; const GMERGE = { 가전내수: '컬러수출' };
  const CCG = { 컬러수출그룹: '컬러수출', 컬러건재판매그룹: '컬러건재', 수요개발그룹: '수요개발', 가전내수그룹: '가전내수' }, ccg = (r) => (r.grp === '컬러수출그룹' && !r.exp ? '가전내수' : CCG[r.grp] || gname(r.grp));
  function draw915() {
    const sc = window.UI && UI.scope ? UI.scope() : 'all', W8 = SJ && SJ.wk8, ws = W8 ? (W8.weeks || []).slice(0, 2) : [];
    if (!ws.length) return '<p class="sc-empty">주간 관제 자료 없음</p>';
    const wi = Math.min(+(window.__w915 ?? 1), ws.length - 1), w = ws[wi], from = w.from, to = w.to;
    const st = (k) => { const x = WK[k]; if (!x) return ''; const { cf, sv, D } = x; return `${k === 'cc' ? '컬러' : '도금'} ${cf ? `<b>확정</b> ${when(String(cf.at).replace(' ', 'T'))} ${esc(cf.who || '')}` : `<b class="neg">확정 안 됨</b> ${sv ? `저장 ${when(String(sv.at).replace(' ', 'T'))}` : `초안 ${when(String(D.built || '').replace(' ', 'T'))}`}`}`; };
    const tabs = `<div class="sc-wt" role="tablist">${ws.map((x, i) => `<button type="button" role="tab" aria-selected="${i === wi}" class="${i === wi ? 'on' : ''}" data-w915="${i}">${i ? '다음 주' : '이번 주'} ${md(x.from)}~${md(x.to)}</button>`).join('')}</div>`;
    const head = `<div class="sc-st">${['cg', 'cc'].map(st).filter(Boolean).map((x) => `<span>03 ${x}</span>`).join('')}</div>`;
    const LN = {}, ln0 = (ln, pl) => (LN[ln] = LN[ln] || { pl, plan: 0, pre: 0, G: {} }), gq = (o, g) => (o.G[g] = o.G[g] || { wk: 0, O: {} });
    for (const g of w.g || []) { const nm = GMERGE[g.g] || g.g; for (const [ln, c] of Object.entries(g.byLn || {})) gq(ln0(ln, g.pl), nm).wk += c.p || 0; }
    const add = (o, g, con, t, d, z) => { const q = gq(o, g), r = (q.O[con] = q.O[con] || Object.assign({ t: 0, d0: d, d1: d }, z)); r.t += t; if (d < r.d0) r.d0 = d; if (d > r.d1) r.d1 = d; };
    const GMAP = { 수출: '도금수출', 국내: '도금국내', 자동차: '자동차', 자가재: '자가재' };
    if (sc !== 'C' && CGCAL) for (const [ln, L] of Object.entries(CGCAL.lines || {})) for (const x of L || []) { if (x.d < from || x.d > to) continue; const o = ln0(ln, 'G'); o.plan += x.cap || 0; if (!(x.cap > 0.5)) o.stopD = (o.stopD || 0) + 1, o.stopNm = o.stopNm || String(x.event || '정지').replace(/\(.*\)/, ''); for (const [g_, t_] of Object.entries(x.planGrp || {})) gq(o, GMAP[g_] || g_).p01 = (gq(o, GMAP[g_] || g_).p01 || 0) + (t_ || 0); (o.pd = o.pd || {})[x.d] = Object.values(x.planGrp || {}).reduce((q, v) => q + (v || 0), 0);   /* 11/30 사용자 '주간 관제 · 주간 편성 · 작업 순서 전부 일치': 도금도 01 일별 가동계획 · 03 주간 편성과 같은 도금 생산 캘린더(cg_calendar) 칸의 주문 그대로 */
      for (const it of x.items || []) { if (!it.con || !(it.t > 0)) continue; const r = (CGP && CGP[it.con]) || {}; add(o, GMAP[it.grp] || it.grp || '그룹 미상', it.con, it.t, x.d, { fam: it.fam, thk: it.thk, wdt: it.wdt, due: it.due, dst: it.dst || it.cus || '', man: it.man || r.man || '', rg: { kind: it.kind, w10: it.w10, need: it.need, src: it.needSrc, arr: it.arr, dept: it.dept, avail: it.avail, matLate: it.matLate, late: it.late } }); } }
    if (sc !== 'G' && CCAL) for (const [ln, L] of Object.entries(CCAL.lines || {})) for (const x of L || []) { if (x.d < from || x.d > to) continue; const o = ln0(ln, 'C'); (o.ds = o.ds || new Set()).add(x.d);   /* 11/30 사용자 '도금이랑 컬러는 왜 다른데': 컬러도 01 일별 가동(컬러 달력 cc_calendar)에 날짜별로 깐 주문 그대로 */
      for (const it of x.items || []) { if (!it.con || !(it.t > 0)) continue; o.plan += it.t; const r = (CCP && CCP[it.con]) || {}; const rg = r.grp ? r : CCPG[it.con];   /* 12/1 사용자 '그룹미상 왜 못 땡겨오는데': 주문량보다 더 만든 재작업 주문(예 PXCXSC26A332 색차 재생산)은 주문진도 목록에서 '잔량 0'으로 빠짐 → 주문진도 자료의 grpOf(빠진 주문의 판매그룹) */
      add(o, rg && rg.grp ? (GMERGE[ccg(rg)] || ccg(rg)) : '그룹 미상', it.con, it.t, x.d, { fam: '', thk: r.thk, wdt: r.wdt, due: r.due, dst: r.cus || '', man: r.man || '', st: r.st || '', top: it.color || r.top || '',   /* 탑 컬러 = 컬러 캘린더 칸 표기(주간 편성과 같은 'G·W9E1' 꼴), 없으면 주문진도 탑 코드 */ rc: { kind: it.kind || '', ready: it.ready || '', paint: it.paint || '', fixed: !!it.fixed } }); } }
    const LO = Object.keys(LN).filter((l) => (sc === 'all' || (sc === 'C') === (LN[l].pl === 'C')) && (LN[l].plan >= 0.5 || Object.values(LN[l].G).some((q) => q.wk >= 0.5 || Object.keys(q.O).length))).sort((a, b) => (/CGL/.test(b) - /CGL/.test(a)) || a.localeCompare(b));
    const wait = '';
    if (!LO.length) return tabs + head + wait + '<p class="sc-empty">이 주 생산 계획 없음</p>';
    const HD = '<thead><tr><th>계약번호-행</th><th>목적지 · 고객</th><th>강종</th><th>두께×폭</th><th>톤</th><th>생산일</th><th>편성 사유</th><th>납기</th><th>소재</th><th>담당</th></tr></thead>';
    /* 11/30 사용자 '왜 거기에 들어가 있는지 사유(입항일인지 납기인지)': 도금 캘린더 배정 규칙 그대로 — 확정(작업지시 1010 순서) → 순서안 → 소재 있음(편성) → 소재 입고 예정(예상), 같은 단계는 필요 생산일(수출 = 출항, 그 밖 = 필요 입고일 + 5) 빠른 순.
       컬러 = 컬러 편성 규칙(작업대기 → 지시대기(부원료 입고 뒤) → 부자재 입고대기 → 계획 편성) */
    const CK = { 작업대기: '작업지시 나감', 지시대기: '지시대기(부자재 입고 후)', '부자재 입고대기': '부자재 입고대기', 계획편성: '계획 편성' };
    const why9 = (r) => { if (r.rc) { const c = r.rc; return [CK[c.kind] || esc(c.kind || '계획 편성'), c.ready ? `소재 ${md(c.ready)}` : '', c.paint ? `도료 ${md(c.paint)}` : ''].filter(Boolean).join(' · '); }
      if (r.rg) { const g = r.rg, NS = { 출항: '출항', 입항: '입항', 납기: '납기' }, ov = g.need && g.need < r.d0 ? Math.round((new Date(r.d0) - new Date(g.need)) / 864e5) : 0;
        const k = g.kind === '확정' ? '<b>작업지시 확정(MES 1030)</b>' : g.w10 ? '<b>지시대기(MES 1010)</b>' : g.kind === '편성' ? '소재 있음' : `소재 입고 예정${g.avail ? ` ${md(g.avail)}` : ''}${g.matLate ? ' <b class="neg">생산일 뒤</b>' : ''}`;
        return [k, g.need ? `필요일 ${md(g.need)}${g.src && NS[g.src] ? `(${NS[g.src]} 기준${g.src === '출항' && g.dept ? ` ${md(g.dept)}` : g.src === '입항' && g.arr ? ` ${md(g.arr)}` : ''})` : ''}${ov ? ` <b class="neg">${ov}일 경과</b>` : ''}` : ''].filter(Boolean).join(' · '); }
      const z = r.rs || {}; if (z.only) return '<b>03 작업 순서 생산일</b>'; if (z.pin) return `<b>날 지정 ${md(z.pin)}</b>`;
      const ov = z.need && z.need < r.d0 ? Math.round((new Date(r.d0) - new Date(z.need)) / 864e5) : 0;
      return [`필요일 ${md(z.need)}${ov ? ` <b class="neg">${ov}일 경과</b>` : ''}`, esc(String(z.why || '').replace(/\(\d+월 \d반순\)/, '').replace(/ 1순 배/, ' 배')), z.ready ? `소재 입고 ${md(z.ready)} 뒤` : '', z.dec === 'in' ? '이달 넣기 결정' : ''].filter(Boolean).join(' · '); };
    const matOf = (con, r) => (r.st != null ? r.st : ((CGP && CGP[con]) || {}).st || '-'), badM = (m) => /미발주|소재 없음|지연/.test(m), late = (r) => r.due && r.d0 > r.due;
    /* 12/1 사용자 '이따구로 화면 구성하면 내가 어떻게 이해하는데 · 사용자 입장에서': 맨 위 = 주간 관제와 같은 그룹별 물량 표(계획 · 대상재 · 차이 · 라인별) — 줄을 누르면 아래 주문서가 그 그룹만.
       아래 = 라인별 주문서(생산일 순). 배정 규칙 글은 맨 아래 접어 둠 */
    /* 12/1 사용자 '라인별로는 안 나눌 거냐 · 탑 컬러 표시': 그룹별 물량 표도 라인 → 그룹(라인 줄 = 그 라인 합). 줄을 누르면 아래 주문서가 그 라인(그 그룹)만 */
    const sel = String(window.__g915 || ''), [sL, sG] = sel.split('|');
    /* 12/1 사용자 '이 표가 최선이야? · 사용자 입장에서 보기 편하게': 라인마다 계획 대비 대상재(%)가 한눈에, 모자라면 바로 옆에 '보충 후보'(소재 있는데 이 주에 안 들어간 주문 톤)
       계획 = 컬러 주간 관제 그룹별 물량 · 도금 01 일별 가동계획 그룹별(주간 관제에 도금 라인별 값이 없음) · 정기수리 일수는 라인 이름 옆 · 전부 0인 칸은 뺌 */
    const inWk = new Set(); for (const o of Object.values(LN)) for (const q of Object.values(o.G)) for (const c of Object.keys(q.O)) inWk.add(c);
    const cand = (ln, C) => { let t = 0, n = 0; const L = [];
      if (C) { for (const r of Object.values(CCP || {})) if (r.line === ln && (r.st === '소재 있음' || r.st === '매치 완료') && (r.remT || 0) >= 0.5 && !inWk.has(r.con)) { t += r.remT; n++; L.push({ con: r.con, dst: r.cus || '', g: ccg(r), t: r.remT, due: r.due || '', st: r.st, sp: r.top || '' }); } }
      else { for (const r of Object.values(CGP || {})) { const rem = (r.ordT || 0) - (r.prodT || 0); if ((r.line || r.pline) === ln && r.st === '입고 완료' && rem >= 0.5 && !inWk.has(r.con)) { t += rem; n++; L.push({ con: r.con, dst: r.dst || r.cus || '', g: String(r.grp || '').replace('그룹', ''), t: rem, due: r.due || '', st: '입고 완료', sp: r.fam || '' }); } } }
      L.sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')) || b.t - a.t);
      return { t, n, L }; };
    const st9 = (q, f = 1) => { const x = { wk: q.wk >= 0.5 ? q.wk * f : (q.p01 || 0), t: 0, n: 0, late: 0, lateT: 0, bad: 0 }; for (const [c, r] of Object.entries(q.O)) { x.t += r.t; x.n++; if (late(r)) { x.late++; x.lateT += r.t; } if (badM(matOf(c, r))) x.bad += r.t; } return x; };
    const SUM = LO.map((ln) => { const o = LN[ln], GE = Object.entries(o.G).filter(([, q]) => q.wk >= 0.5 || (q.p01 || 0) >= 0.5 || Object.keys(q.O).length).sort((a, b) => (GORD.indexOf(a[0]) + 1 || 99) - (GORD.indexOf(b[0]) + 1 || 99)), nD = Math.round((new Date(to) - new Date(from)) / 864e5) + 1, f = 1,   /* 12/1: 주간 관제 '잔여일 라인별 생산 계획'이 이미 남은 날 몫 → 그대로(같은 숫자) */ S = GE.map(([, q]) => st9(q, f));   /* 12/1: 이번 주는 달력이 남은 날만 있음(11/30~) → 주간 관제 계획도 남은 날 몫(계획 × 남은 날 ÷ 7)으로 비교 */
      const tot = S.reduce((a, x) => ({ wk: a.wk + x.wk, t: a.t + x.t, n: a.n + x.n, late: a.late + x.late, lateT: a.lateT + x.lateT, bad: a.bad + x.bad }), { wk: 0, t: 0, n: 0, late: 0, lateT: 0, bad: 0 });
      return { ln, o, GE, S, tot, cd: cand(ln, o.pl === 'C'), f, dn: o.ds ? o.ds.size : 0, nD }; });
    const part = SUM.find((L) => L.f < 1);
    /* 12/1 사용자 '11/25~12/1 일주일 생산이 1,000톤도 안 되나': 이번 주 라인 줄 = 지난 날 실적(MES, 수주 자료 daily) + 남은 날 대상재 = 한 주 합계, 주 계획 전체와 비교 */
    const today9 = new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10);
    const cal0 = (L) => (L.o.ds && L.o.ds.size ? [...L.o.ds].sort()[0] : (((CGCAL && CGCAL.lines && CGCAL.lines[L.ln]) || [])[0] || {}).d || today9);
    /* 12/1 사용자 '라인 그룹별 물량은 주간 관제에 나와야 되는 거 아니냐': 주간 관제와 같은 식 — 주 = 지난 날 실적(MES) + 잔여일 계획(주간 관제 표와 같은 숫자), 대상재는 잔여일 계획과 비교 */
    for (const L of SUM) { const c0 = cal0(L); if (!(from < c0)) continue; let a = 0, nd = 0; for (const r of ((SJ && SJ.daily && SJ.daily[L.ln]) || [])) if (r[0] >= from && r[0] < c0 && r[0] <= to) { a += +r[2] || 0; nd++; }
      L.act = { a, nd, c0, wkFull: a + L.tot.wk }; }
    const hasAct = SUM.some((L) => L.act);
    const hasBad = SUM.some((L) => L.tot.bad >= 0.5);
    const bar = (x) => { if (!(x.wk >= 0.5)) return `<b>${n0(x.t)}</b>`; const p = Math.round(x.t / x.wk * 100), w = Math.min(100, p), cl = p < 80 ? 'lo' : p > 110 ? 'hi' : 'ok';
      return `<b>${n0(x.t)}</b><small class="${cl === 'lo' ? 'neg' : ''}">${p}%</small><span class="g9b"><i class="${cl}" style="width:${w}%"></i></span>`; };
    const row9 = (key, lab, x, cls, cd, ac, pre) => { const d = x.t - x.wk; return `<tr class="${cls}${sel === key ? ' on' : ''}" data-g915="${esc(key)}">${pre || ''}<td class="g9n">${lab}</td><td class="r">${(x.wk0 != null ? x.wk0 : x.wk) >= 0.5 ? n0(x.wk0 != null ? x.wk0 : x.wk) : '-'}</td>${hasAct ? `<td class="r">${ac ? `${n0(ac.a)}<small>${ac.nd}일</small>` : ''}</td><td class="r">${ac ? n0(ac.t9) : n0(x.t)}</td>` : ''}<td class="r g9t">${bar(x)}</td><td class="r ${x.wk >= 0.5 && d <= -0.5 ? 'neg' : ''}">${x.wk >= 0.5 ? (d > 0 ? '+' : '') + n0(d) : '-'}</td>`
      + `<td class="r">${n0(x.n)}</td><td class="r ${x.late ? 'neg' : ''}">${x.late ? `${n0(x.late)}건<small>${n0(x.lateT)}t</small>` : '0'}</td>${hasBad ? `<td class="r ${x.bad >= 0.5 ? 'neg' : ''}">${n0(x.bad)}</td>` : ''}</tr>`; };
    const gtab = `<table class="sc-t sc-sum"><thead><tr><th class="g9n" colspan="2">라인 · 그룹</th><th class="r" title="그 주 잔여일 계획(지난 날은 실적 칸)">계획<small>t</small></th>${hasAct ? `<th class="r">실적<small>${md(from)}~ 경과일</small></th><th class="r">대상재<small>잔여일</small></th><th class="r">주 합계<small>실적 + 대상재 · 계획 대비</small></th>` : '<th class="r">대상재<small>t · 계획 대비</small></th>'}<th class="r">차이<small>t</small></th><th class="r">건수</th><th class="r">납기 경과</th>${hasBad ? '<th class="r">소재 미확보<small>t</small></th>' : ''}</tr></thead><tbody>`
      + `<tr class="all${sel ? '' : ' on'}" data-g915=""><td class="g9n" colspan="${(hasBad ? 8 : 7) + (hasAct ? 2 : 0)}"><b>전체</b></td></tr>`
      + SUM.map(({ ln, o, GE, S, tot, cd }) => { const stop = o.stopD ? ` <em class="g9s">${esc(o.stopNm || '정지')} ${o.stopD}일</em>` : '';
        const one = GE.length <= 1 && o.stopD;   // 정기수리로 더미만 남은 라인 = 그룹 줄 접음
        const AC = SUM.find((Z) => Z.ln === ln).act, X = AC ? Object.assign({}, tot, { wk: AC.wkFull, t: AC.a + tot.t, wk0: tot.wk }) : tot; if (AC) AC.t9 = tot.t;
        return row9(`${ln}|`, '계', X, 'ln', cd, AC, `<th class="lnm" rowspan="${one ? 1 : GE.length + 1}"><b>${esc(ln)}</b>${stop}</th>`) + (one ? '' : GE.map(([g, q], k) => row9(`${ln}|${g}`, esc(g), S[k], 'gr', null)).join('')); }).join('')   /* 12/6 사용자 '주간 관제처럼 표 양식만': 라인 = 세로로 합친 칸 · 그 옆 계 · 그룹 */ + '</tbody></table>'
      + `<p class="g9f">계획 = <a href="wk.html">주간 관제</a> 라인별 생산 계획(도금 자가재 = 일별 가동계획)${hasAct ? ' · 주 합계 = 실적(MES) + 잔여일' : ''} · 대상재 = 일별 가동계획 · 생산 캘린더 편성 주문 · 보충 후보 = 같은 라인 소재 확보 · 타 주차 주문</p>`;
    /* 12/1 사용자 '이렇게 빈 공간 만들어 주는 게 사용자 입장에서 좋은가': 넓은 화면 오른쪽 빈자리에 = 고른 라인(처음엔 차이가 가장 큰 라인)의 보충 후보 주문(납기 빠른 순) — 모자란 만큼 무엇으로 채울지 바로 */
    const gapOf = (L) => (L.tot.wk >= 0.5 ? L.tot.t - L.tot.wk : 0);
    const pick = SUM.find((L) => L.ln === sL) || SUM.slice().sort((a, b) => gapOf(a) - gapOf(b))[0] || SUM[0];
    const side = !pick ? '' : (() => { const gap = gapOf(pick), L = pick.cd.L, today = (window.CT && CT.today && CT.today()) || new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10);
      let acc = 0; const need = gap < 0 ? -gap : 0, hasSp = L.slice(0, 12).some((x) => x.sp);   // 탑 컬러 · 강종이 다 빈 칸이면 열을 뺌
      const rows = L.slice(0, 12).map((x) => { acc += x.t; const fill = need >= 0.5 && acc - x.t < need; return `<tr class="${fill ? 'fill' : ''}"><td class="cn">${esc(x.con)}</td><td class="dst">${esc(x.dst || '-')}<small>${esc(x.g || '')}</small></td>${hasSp ? `<td>${esc(x.sp || '-')}</td>` : ''}<td class="r">${n0(x.t)}</td><td class="${x.due && today && x.due < today ? 'neg' : ''}">${x.due ? dnm(x.due) : '-'}</td></tr>`; });   /* 12/6: 판 아래에 놓일 때 12줄을 두 표로 나란히(한 표면 창 반 장을 차지) */
      const th = `<thead><tr><th>계약번호-행</th><th>목적지 · 고객<small>그룹</small></th>${hasSp ? `<th>${pick.o.pl === 'C' ? '탑 컬러' : '강종'}</th>` : ''}<th class="r">톤</th><th>납기</th></tr></thead>`, half = Math.ceil(rows.length / 2);
      const tbl = (rs) => `<table class="sc-t g9c">${th}<tbody>${rs.join('')}</tbody></table>`;
      return `<aside class="g9side"><h4>보충 후보 · <b>${esc(pick.ln)}</b> <small>${gap <= -0.5 ? `부족 <b class="neg">${n0(-gap)}t</b> · ` : ''}소재 확보 · 타 주차 ${n0(pick.cd.n)}건 ${n0(pick.cd.t)}t · 납기순${L.length > 12 ? ' · 상위 12건' : ''}</small></h4>`
        + (L.length ? `<div class="g9two">${rows.length > 6 ? tbl(rows.slice(0, half)) + tbl(rows.slice(half)) : tbl(rows)}</div>${need >= 0.5 ? '<p class="g9f">진한 줄 = 부족량 보충 대상(납기순)</p>' : ''}` : '<p class="g9f">보충 후보 없음</p>')
        + '</aside>'; })();
    const body = LO.filter((ln) => !sL || ln === sL).map((ln) => { const o = LN[ln], R = [], C = o.pl === 'C'; for (const [g, q] of Object.entries(o.G)) if (!sG || g === sG) for (const [c, r] of Object.entries(q.O)) R.push([g, c, r]);
      if (!R.length) return ''; R.sort((a, b) => String(a[2].d0).localeCompare(String(b[2].d0)) || (GORD.indexOf(a[0]) - GORD.indexOf(b[0])) || a[1].localeCompare(b[1]));
      const tot = R.reduce((q, x) => q + x[2].t, 0), H = '<thead><tr><th>생산일</th><th>계약번호-행</th><th>목적지 · 고객' + (sG ? '' : '<small>그룹</small>') + '</th><th>' + (C ? '탑 컬러' : '강종') + ' · 두께×폭</th><th>톤</th><th>납기</th><th>소재</th><th title="주문진도와 같은 단계(소재 매치 전 · 매치 후 · 부자재 · 작업지시)">진행 단계</th><th>편성 사유</th><th>담당</th></tr></thead>';
      return `<details class="sc-g"${sel ? " open" : ""}><summary><span class="gn">${esc(ln)}</span>${C ? '' : `<span title="01 일별 가동계획 그룹 계획 합(위 표 '계획'과 같은 값)">계획 <b>${n0(Object.values(o.G).reduce((q, g) => q + (g.p01 || 0), 0))}</b>t</span>`}<span>${sG ? esc(sG) + ' ' : ''}대상재 <b>${n0(tot)}</b>t · ${n0(R.length)}건</span><span>납기 경과 <b class="${R.some((x) => late(x[2])) ? 'neg' : ''}">${n0(R.filter((x) => late(x[2])).length)}</b>건</span></summary><div class="sc-tw"><table class="sc-t">${H}<tbody>${R.map(([g, c, r]) => { const m = matOf(c, r), sp = C ? (r.top ? `<b>${esc(r.top)}</b>` : '-') : esc(r.fam === 'STS' ? 'AL-STS' : r.fam || '-'); return `<tr><td>${r.d0 === r.d1 ? dnm(r.d0) : `${md(r.d0)}~${md(r.d1)}`}</td><td class="cn">${esc(c)}</td><td class="dst">${esc(r.dst || '-')}${sG ? '' : `<small>${esc(g)}</small>`}</td><td>${sp} · ${r.thk ? `${r.thk}×${r.wdt || ''}` : '-'}</td><td>${n0(r.t)}</td><td class="${late(r) ? 'neg' : ''}">${r.due ? dnm(r.due) : '-'}</td><td class="mt ${badM(m) ? 'neg' : ''}">${esc(m)}</td><td class="stg">${stg9(C, c)}</td><td class="rs">${why9(r)}</td><td>${esc(r.man || '-')}</td></tr>`; }).join('')}</tbody></table></div></details>`; }).join('');
    const rule = '<details class="sc-rule"><summary>대상재 배정 순서</summary><p>대상재 = 01 일별 가동계획 · 03 주간 편성과 같은 생산 캘린더 칸의 주문. 도금: 작업지시 확정 순서 → 작업지시 순서안(1010) → 소재 있는 주문 → 소재 입고 예정 주문, 같은 단계는 필요일(수출 = 출항, 그 밖 = 필요 입고일 + 5일) 빠른 순. 컬러: 작업지시 나간 것 → 지시대기(부원료 입고 뒤) → 계획 편성 순. 주간 관제 계획 = 주간 관제 그룹별 물량</p></details>';
    const body2 = `<h3 class="sc-h3">라인별 진행 단계 <small>톤</small></h3><div id="sc-prog"></div><h3 class="sc-h3">${sel ? esc(sL + (sG ? ' ' + sG : '')) + ' ' : ''}주문서 <small>라인별 · 생산일순</small></h3><div class="sc-gs">${body}</div>${rule}`;   /* 12/6: 접힌 라인 줄을 세 칸으로(펴면 한 줄 전체) */
    return tabs + head + wait + body2;
  }
  function draw1016() {
    /* 03 순서 안에서 필요일 역순 편성 = 앞으로 당길(우선순위 지정) 대상. 이번 주 대상 묶음만, 라인 안 차례 그대로 */
    const sc = window.UI && UI.scope ? UI.scope() : 'all', K = ['cg', 'cc'].filter((k) => WK[k] && (sc === 'all' || (sc === 'C') === (k === 'cc')));
    const out = [];
    for (const k of K) { const by = {}; WK[k].D.jobs.forEach((j) => { (by[j.line] = by[j.line] || []).push(j); });
      for (const [ln, L] of Object.entries(by)) { let n = 0; const seen = []; for (const j of L) { n++; if (j.why !== 'week') continue; const rq = String(j.req || j.due || '').slice(0, 10); const later = seen.filter((x) => x.rq > rq && rq);
        if (later.length) out.push({ k, ln, n, j, rq, cnt: later.length, first: later[0] }); if (rq) seen.push({ rq, n }); } } }
    if (!out.length) return '<p class="sc-empty">이번 주 순서에서 필요일이 거꾸로 깔린 묶음 없음</p>';
    const byLn = {}; out.forEach((x) => { const key = `${x.k === 'cc' ? '컬러' : '도금'} ${x.ln}`; byLn[key] = (byLn[key] || 0) + 1; });
    return `<p class="sc-base">필요일 역순 편성 <b class="neg">${n0(out.length)}</b>건 (${Object.entries(byLn).map(([a, b]) => `${esc(a)} ${b}`).join(' · ')}) — 앞으로 당길 대상, 03 순서 = 작업 순서 게시판의 라인 안 차례</p>`
      + Object.keys(byLn).map((key) => { const L = out.filter((x) => `${x.k === 'cc' ? '컬러' : '도금'} ${x.ln}` === key);
        const lz = `lz${LZN++}`; LZ[lz] = `<table class="sc-t"><thead><tr><th>03 순서</th><th>계약번호-행</th><th>그룹</th><th>목적지</th><th>필요일</th><th>앞 순서 필요일</th><th>톤</th><th>담당</th></tr></thead><tbody>${L.map((x) => `<tr><td>${x.n}번째</td><td>${esc(x.j.con || '-')}</td><td>${esc(x.k === 'cc' ? '-' : gname(String(x.j.grp || '').replace('그룹', '')))}</td><td>${esc(x.j.dst || x.j.cus || '-')}</td><td class="neg">${dnm(x.rq)}</td><td>${x.cnt}묶음 (${x.first.n}번째 ${dnm(x.first.rq)} 등)</td><td>${n0(x.j.t)}</td><td>${esc(x.j.man || '-')}</td></tr>`).join('')}</tbody></table>`; return `<details class="sc-g" data-lz="${lz}"><summary><span class="gn">${esc(key)}</span><span>앞으로 당길 대상 <b class="neg">${n0(L.length)}</b>묶음 · ${n0(L.reduce((q, x) => q + (x.j.t || 0), 0))}t</span><span>가장 앞 ${L[0].n}번째 · 필요일 ${dnm(L[0].rq)}</span></summary><div class="sc-tw"></div></details>`; }).join('');
  }
  function page(k) { const v = ['915', '1016', 'chg'].includes(k) ? k : '915'; window.__pg = v; document.querySelectorAll('[data-pg]').forEach((b) => { const on = b.dataset.pg === v; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); document.querySelectorAll('[data-pp]').forEach((x) => { x.hidden = x.dataset.pp !== v; }); try { history.replaceState(null, '', '#' + v); } catch (e) { /* 무시 */ } }
  document.querySelectorAll('[data-pg]').forEach((b) => { b.onclick = () => page(b.dataset.pg); }); page((location.hash || '').slice(1));
  function draw() {
    $('sc-915').innerHTML = draw915(); $('sc-1016').innerHTML = draw1016();
    /* 12/7 사용자 '라인별 주간 계획 없애고 주문진도(전체)에 있던 그 표 다시': 주문진도(전체) '라인별 진행 단계' 그대로(CTORD.mount full) */
    if (window.CTORD && ORDD && $('sc-prog')) { try { CTORD.mount($('sc-prog'), ORDD, true); } catch (e) { console.error(e); } }
    document.querySelectorAll('[data-w915]').forEach((b) => { b.onclick = () => { window.__w915 = +b.dataset.w915; draw(); }; });
    document.querySelectorAll('[data-g915]').forEach((b) => { b.onclick = () => { window.__g915 = b.dataset.g915; draw(); const h = document.querySelector('#sc-915 .sc-h3 + table + .sc-h3') || document.querySelectorAll('#sc-915 .sc-h3')[1]; if (h) h.scrollIntoView({ block: 'start' }); }; });
    const skipTidy = () => document.querySelectorAll('#sc-main table').forEach((t) => { t.dataset.v2 = String(t.rows.length); });   /* 공통 표 다듬기(칸마다 스타일 재계산)는 큰 표에서 화면을 멈춤 — 이 화면 표는 자체 서식이라 건너뜀 */
    skipTidy();
    if (!window.__lzOn) { window.__lzOn = 1; document.addEventListener('toggle', (e) => { const d = e.target; if (!d || !d.dataset || !d.dataset.lz) return; const box = d.querySelector('.sc-tw'); if (d.open && box && !box.firstChild) { box.innerHTML = LZ[d.dataset.lz] || ''; skipTidy(); } }, true); }   /* 접힌 표는 펼칠 때 그림 — 모든 칸(나중에 그리는 바뀐 것 목록 포함) */
    const sc = window.UI && UI.scope ? UI.scope() : 'all', W = (SEQ && SEQ.weeks) || {};
    const R = rows().filter((r) => sc === 'all' || (sc === 'C') === (r.kind === 'cc'));
    const pday = (v) => { const t = Date.parse(String(v).replace(' ', 'T').slice(0, 16) + 'Z'); return isNaN(t) ? String(v).slice(0, 10) : new Date(t - 7 * 3600e3).toISOString().slice(0, 10); }, isNew = (r) => pday(r.at) === today, nNew = R.filter(isNew).length, nBad = R.filter((r) => r.bad).length;
    const bs = ['cg', 'cc'].filter((k) => W[k] || CF[k]).map((k) => (CF[k] ? `${k === 'cg' ? '도금' : '컬러'} ${dnm(CF[k].week)} 주 · 기준 확정본 ${when(CF[k].base)}(${esc(CF[k].who || '')}) · 지금 ${esc(CF[k].now)}` : `${k === 'cg' ? '도금' : '컬러'} ${dnm(W[k].week)} 주 · 기준 ${when(W[k].base)} 첫 게시판(확정본 없음) · 지금 ${when(W[k].now)} 판`)).join(' / ');
    $('sc-head').innerHTML = `<div class="sc-k"><span>오늘 새로 <b class="${nNew ? 'neg' : ''}">${n0(nNew)}</b>건</span><span>확정 뒤 전체 <b>${n0(R.length)}</b>건</span><span>뒤로 · 순연 · 빠짐 <b class="${nBad ? 'neg' : ''}">${n0(nBad)}</b>건</span><span>${n0(R.reduce((q, r) => q + (+r.t || 0), 0))}t</span></div>`
      + `<p class="sc-base">${esc(bs || '확정 기준 자료 없음')} · 확정본(작업 순서 화면 '확정')이 있으면 그것, 없으면 그 주 첫 게시판이 기준</p>`;
    if (!R.length) { $('sc-body').innerHTML = '<p class="sc-empty">확정 기준 뒤로 바뀐 것 없음</p>'; return; }
    const G = new Map(); R.forEach((r) => { const g = gname(r.grp); if (!G.has(g)) G.set(g, []); G.get(g).push(r); });
    const HD = '<thead><tr><th>바뀐 때</th><th>공장</th><th>계약번호-행</th><th>목적지</th><th>라인</th><th>구분</th><th>전</th><th>후</th><th>차이</th><th>톤</th><th>담당</th></tr></thead>';
    $('sc-body').innerHTML = [...G.entries()].sort((a, b) => b[1].filter(isNew).length - a[1].filter(isNew).length || b[1].length - a[1].length).map(([g, L]) => {
      L.sort((a, b) => (isNew(b) - isNew(a)) || String(b.at).localeCompare(String(a.at)));
      const nn = L.filter(isNew).length, nb = L.filter((r) => r.bad).length;
      const lz = `lz${LZN++}`;   /* 11/30: 그룹마다 펼쳐 두면 창 17장 — 접어 두고 펼칠 때 그림(그룹 줄에 오늘 새로 · 뒤로 · 순연 · 빠짐 건수) */
      return `<details class="sc-g" data-lz="${lz}"><summary><span class="gn">${esc(g)}</span><span>오늘 새로 <b class="${nn ? 'neg' : ''}">${n0(nn)}</b></span><span>전체 <b>${n0(L.length)}</b>건 · ${n0(L.reduce((q, r) => q + (+r.t || 0), 0))}t</span><span>뒤로 · 순연 · 빠짐 <b class="${nb ? 'neg' : ''}">${n0(nb)}</b></span></summary>`
        + `<div class="sc-tw"></div></details>` + ((LZ[lz] = `<table class="sc-t">${HD}<tbody>${L.map((r) => `<tr class="${isNew(r) ? 'tday' : ''}"><td>${when(r.at)}${isNew(r) ? '<i class="td">오늘</i>' : ''}</td><td>${r.kind === 'cc' ? '컬러' : '도금'}</td><td>${esc(r.con)}</td><td>${esc(r.dst || '-')}</td><td>${esc(r.line || '-')}</td><td>${esc(r.lab)}</td><td>${esc(r.from)}</td><td><b>${esc(r.to)}</b></td><td class="${r.bad ? 'neg' : ''}">${esc(r.diff)}</td><td>${n0(r.t)}</td><td>${esc(r.man || '-')}</td></tr>`).join('')}</tbody></table>`), '');
    }).join('');
  }

  async function unlock(pw) {
    try {
      const [a, b] = await Promise.all(['seq_changes.enc.json', 'sche_changes.enc.json'].map((n) => GP.latest(n)));
      if (!a) throw new Error('자료 없음');
      SEQ = await GP.decryptJSON(a, pw); SCH = b ? await GP.decryptJSON(b, pw).catch(() => null) : null;
      CF = {}; (await Promise.all(['cg', 'cc'].map((k) => confirmed(k, pw)))).forEach((c, i) => { if (c) CF[['cg', 'cc'][i]] = c; });
      WK = {}; (await Promise.all(['cg', 'cc'].map((k) => wk9(k, pw)))).forEach((w, i) => { if (w) WK[['cg', 'cc'][i]] = w; });
      try { SJ = await GP.decryptJSON(await GP.latest('suju.enc.json'), pw); } catch (e) { SJ = null; }
      try { const [g9, c9] = await Promise.all(['cg_order_progress.enc.json', 'cc_order_progress.enc.json'].map(async (n) => GP.decryptJSON(await GP.latest(n), pw))); CGP = {}; for (const r of g9.rows || []) CGP[r.con] = r; CCP = {}; for (const r of c9.rows || []) CCP[r.con] = r; CCPG = c9.grpOf || {}; } catch (e) { CGP = null; CCP = null; }
      try { CCAL = await GP.decryptJSON(await GP.latest('cc_calendar.enc.json'), pw); } catch (e) { CCAL = null; }
      try { CGCAL = await GP.decryptJSON(await GP.latest('cg_calendar.enc.json'), pw); } catch (e) { CGCAL = null; }
      try { if (window.CTORD) { const E = await Promise.all(CTORD.FILES.map((f) => GP.latest(f).catch(() => null))), D = {}; for (let k = 0; k < E.length; k++) D[CTORD.FILES[k].replace(/\.enc\.json$/, '')] = E[k] ? await GP.decryptJSON(E[k], pw).catch(() => null) : null; ORDD = D.cg_order_progress || D.cc_order_progress ? D : null; if (ORDD && CTORD.init) CTORD.init(ORDD); } } catch (e) { ORDD = null; }

      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      $('sc-lock').hidden = true; $('sc-main').hidden = false; draw();
    } catch (e) {
      $('sc-main').hidden = true; $('sc-lock').hidden = false; $('sc-form').hidden = false;
      $('sc-msg').textContent = pw ? (/자료 없음/.test(e.message) ? '게시 자료가 없습니다(다음 포털 갱신 때 생성)' : '암호가 맞지 않습니다') : '';
      document.querySelector('#sc-lock h2').textContent = '분석 암호';
    }
  }
  if (window.UI && UI.onScope) UI.onScope(() => { if (SEQ) draw(); });
  $('sc-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('sc-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) unlock(s); else { $('sc-form').hidden = false; document.querySelector('#sc-lock h2').textContent = '분석 암호'; }
})();
