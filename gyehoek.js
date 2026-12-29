/* 계획(gyehoek.html): 11/12 회의·화이트보드 '# 계획'(엑셀로 인쇄하던 일별 가동계획 양식)
   이 화면에서 볼 것 · 보는 순서
     ① 판 고르기(월차 → 매주 조정(수요일 마감) → 지금) + 일별 가동계획 표 = 사용자가 보낸 엑셀 가동계획 양식 그대로(11/12)
        한 달 = 한 표(1~31일 + 계), 머리 2줄(날짜·요일, 토·일·공휴일 노랑 바탕 빨강 굵게), 얇은 회색 격자 · 가운데 정렬
        도금 라인: 첫 강종 행 → 이벤트 행(M/C·S/D 노랑) → 다음 강종 행 → 가동시간 행(초록). 강종 = 그 달에 먼저 나온 순, 칸 색 AZ 주황 · AL 파랑 · MACOSTA 보라
        여러 날 정지(정기수리·수리·휴지) = 직전 강종 행에 남색 합친 칸 '이름 (N일)'. 컬러 라인 = 톤 행(회청) + 이벤트 행. 도금·컬러 합계 행, 맨 아래 특기사항(계 = 도금/컬러/총합)
        지난 날 = 실적(한 단계 진한 색 + 왼쪽 위 점), 오늘 = 굵은 틀, ◥ = 앞 판 대비 바뀐 앞날 칸. 칸을 누르면 표 아래 가동 상세(가동 캘린더와 같은 카드, 머리 = 판마다 그 칸 값 + 도금 소재 발주 상태)
        가동시간: 지난 날 = MES 실적 가동 분(plating_actual.dayMin), 앞날 = 24 − 재계획 cal 의 정지 분(blackout + M/C·재가동 분, 엔진 switchDummy·restart)
        특기사항: AL-STS(임)·AL-LG 생산 날(재계획 rows), 실적 S/D 겸 M/C 날(plating_actual.mc), 컬러 시험·샘플(통합 colorDown)
     ② 조정 표(화이트보드 '조정(실적반영)'): 판 × 라인 월 합계, 앞 판 대비 ±. 줄을 누르면 그 판을 ① 표로
     소재 탭: ① 소재 종합(소재 캘린더 '입고' 줄 = 입고 완료 + 발주 + 미발주, 가로 막대 + 숫자) → ② 소재 캘린더(일별 발주·입고·투입) → ③ 소재 리드타임
   자료·계산: 도금 = 매일 재계획(latest.plan, 지난 날 = MES 실적 + plating_actual), 컬러 = 확정 통합 계획(integrated.color, 지난 날 = color_actual),
   정지 = 재계획 cal · 통합 colorDown, 리드타임 = leadtime.enc.json, 소재 발주 상태 = mat_order.enc.json(groups.mats).
   월차·매주 조정 판 = gyehoek_hist.enc.json(사이트 git 이력: 월차 = 그 달 첫 게시 통합 계획 = 수주 관제 월초 계획, 조정 = 수요일 24시 직전 마지막 게시본): 없으면 suju 월초 톤만.
   소재 캘린더 수치 = supply.js(같은 칸 id)가 계산: 종합 그래프는 캘린더 '입고' 줄을 읽어 다시 그림 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v || 0).toLocaleString('en-US');
  const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + n0(Math.abs(v));
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const wd = (d) => new Date(d + 'T00:00:00').getDay();
  const add = (d, k) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + k); return x.toLocaleDateString('sv-SE'); };
  const mAdd = (m, k) => { const x = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
  const daysOf = (m) => { const n = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); return Array.from({ length: n }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`); };
  const FAM = (a) => (/^AZ/.test(a) ? 'AZ' : /^MAC/.test(a) ? 'MAC' : 'AL');
  const sumV = (o) => Object.values(o || {}).reduce((a, v) => a + (+v || 0), 0);
  const KEY = 'cgl-analysis-pw';
  const LINES = { G: ['1CGL', '2CGL'], C: ['1CCL', '2CCL', '3CCL', '4CCL'] }, PN = { G: '도금', C: '컬러' };
  const KN = { plan: '휴지', sd: 'S/D', repair: '수리', jr: '정기수리' };
  const CK = { sd: 'S/D', repair: '수리', clean: '청소' };            // 컬러 부분 정지(이벤트 행 노랑)
  let D = null, mon = null, tab = 'plan', today = '', busy = false, vSel = {};

  // ---------- 자료: 가동 캘린더(supply.js prep·live)와 같은 칸 ----------
  async function load(pw) {
    const get = async (n) => { try { const e = await GP.latest(n); return e ? await GP.decryptJSON(e, pw) : null; } catch (x) { return null; } };
    const [W, LP, CA, PA, SJ, LT, HI, MO, AD, PT] = await Promise.all(['integrated.enc.json', 'latest.plan.enc.json', 'color_actual.enc.json', 'plating_actual.enc.json', 'suju.enc.json', 'leadtime.enc.json', 'gyehoek_hist.enc.json', 'mat_order.enc.json', 'act_detail.enc.json', 'portal.enc.json'].map(get));
    if (!W) throw new Error('integrated');
    await UI.ready(); today = UI.today(W.asOf && add(String(W.asOf).slice(0, 10), 1));
    const pl = {}, ev = {}, co = {}, cdn = {}, p0 = {};
    const R = LP && (LP.result || LP); let actG = '', at = '';
    if (R && R.rows && R.cal) {
      const t0 = (R.replan || {}).t0 || ''; actG = t0;
      for (const [d, l, a, gr, t] of R.rows) { const x = (pl[`${l}|${d}`] = pl[`${l}|${d}`] || { t: 0, al: {}, sub: {}, gg: {}, aa: {} }); x.t += t; const gk = gNm(gr); x.gg[gk] = (x.gg[gk] || 0) + t; x.aa[a] = (x.aa[a] || 0) + t; x.al[FAM(a)] = (x.al[FAM(a)] || 0) + t; if (/^AL-/.test(a) && t >= 0.5) x.sub[a] = 1; }
      for (const c of R.cal) ev[`${c.line}|${c.date}`] = c;
      window.OPT_STOPEV = {}; for (const c of R.cal) if (!((+c.cap || 0) >= 1) && c.event) window.OPT_STOPEV[`${c.line}|${c.date}`] = String(c.event).replace(/\s*\(.*\)$/, '');   // 11/18 검수: 달 넘는 정지 기간(ui/optable)
      if (PA && PA.asOf && Array.isArray(PA.daily) && t0) for (const r of PA.daily) {   // 재계획 실적일 뒤에 들어온 MES 실적 = 라인 합계를 실적으로(supply.js 와 같게)
        if (!(r.d <= PA.asOf)) continue;
        /* 11/22 장치 방 넘김: 재계획 실적일(t0) 이전 날도 라인 합 = MES 도금 실적(plating_actual.daily, 홈·수주 관제와 같은 값): 재계획 rows 는 수요에 배정한 실적이라 수요개발그룹 코일이 빠짐. 강종·그룹 나눔은 rows 비율 */
        if (r.d <= t0) { for (const l of LINES.G) { const k = `${l}|${r.d}`, x = pl[k], v = r[l]; if (v == null) continue; if (!x) { pl[k] = { t: v, al: {}, sub: {}, gg: {}, aa: {} }; continue; } const f = x.t > 0 ? v / x.t : 1; for (const o of [x.al, x.gg, x.aa]) if (o) for (const q of Object.keys(o)) if (typeof o[q] === 'number') o[q] *= f; x.t = v; } continue; }
        for (const l of LINES.G) { const k = `${l}|${r.d}`; pl[k] = Object.assign(pl[k] || { al: {}, sub: {} }, { t: r[l] || 0 }); }
        if (r.d > actG) actG = r.d;
      }
      at = LP.savedAt ? new Date(new Date(LP.savedAt).getTime() + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ') : '';
    } else {                                                             // 재계획이 없으면 확정 통합 계획
      const V = W.variants[W.rec] || W.variants.V1;
      for (const x of V.plating) { const al = {}; for (const [a, v] of Object.entries(x.alloy)) al[FAM(a)] = (al[FAM(a)] || 0) + v; pl[`${x.l}|${x.d}`] = { t: sumV(x.cls), al }; if (x.ev) ev[`${x.l}|${x.d}`] = { event: x.ev, blackout: /수리|S\/D|휴지/.test(x.ev) && sumV(x.cls) < 0.5 ? 1440 : 0 }; }
      actG = W.asOf || '';
    }
    for (const x of W.color || []) { const k = `${x.l}|${x.d}`; co[k] = (co[k] || 0) + sumV(x.g); }
    const BD = CA && CA.byGroup && CA.byGroup.days, actC = BD ? CA.byGroup.asOf : '';
    const cdx = {};                                                      // 컬러 정지 전부(부분 정지·시험·샘플 포함): 이벤트 행·특기사항
    for (const [d, l, k, mn] of W.colorDown || []) { const z = (cdx[`${l}|${d}`] = cdx[`${l}|${d}`] || {}); z[k] = (z[k] || 0) + mn; if (KN[k]) { const y = (cdn[`${l}|${d}`] = cdn[`${l}|${d}`] || {}); y[k] = (y[k] || 0) + mn; } }
    const dayMin = (PA && PA.dayMin) || {}, gsd = new Set(((PA && PA.mc) || []).filter((m) => m.sd).map((m) => `${m.line}|${m.d}`));   // 도금 실적 가동 분(MES) · 실적 S/D 날
    const SW = ((R && R.P) || {}).switchDummy || {};                     // M/C 1회 정지(분): 엔진 파라미터(재계획에 쓴 값)
    if (SJ && SJ.daily && SJ.month) for (const [l, rows] of Object.entries(SJ.daily)) for (const r of rows) p0[`${l}|${r[0]}`] = +r[1] || 0;
    const ms = [today.slice(0, 7), mAdd(today.slice(0, 7), 1), mAdd(today.slice(0, 7), 2)];
    const MATS = Object.fromEntries((((MO || {}).groups || {}).mats || []).filter((m) => m.plant === 'G').map((m) => [m.key, m]));
    D = { rcMark: ((R && R.replan) || {}).rcMark || {}, HY: SJ && SJ.hy, WK: SJ && SJ.wk8, sts: R && R.rows ? OPT.sts(R) : {}, W, pl, ev, co, BD, actG, actC, cdn, cdx, dayMin, gsd, SW, p0, m0: SJ && SJ.month, at, ms, LT, H: HI && Array.isArray(HI.vers) ? HI : null, MATS, AD: AD && AD.days ? AD : null,
      SR: PT && Array.isArray(PT.lines) ? { m: String((PT.lines.find((x) => x.asOf) || {}).asOf || '').slice(0, 7), v: Object.fromEntries(PT.lines.filter((x) => x.month > 0).map((x) => [x.line, x.month])) } : null };   // 판매생산속보 월차계획(라인별, 이번 달): 11/13 사용자 '월차 대비에 판생 월차 추가'
    mon = ms[0];
  }

  // ---------- 판(版): 월차 → 매주 조정(수요일 마감) → 지금. 칸 하나 = {t, fam, mc, stop, act} ----------
  function curCell(l, d) {                                               // 지금 = 실적 + 매일 재계획
    const G = /CGL$/.test(l), k = `${l}|${d}`, e = G ? D.ev[k] : null;
    let t, act = false;
    if (G) { t = (D.pl[k] || {}).t || 0; act = !!D.actG && d <= D.actG; }
    else if (D.BD && d <= D.actC) { const v = (D.BD[d] || {})[l]; t = v ? sumV(v[0]) : 0; act = true; }
    else t = D.co[k] || 0;
    const mc = G && !!e && /M\/C/.test(e.event || '');
    let fam = null, stop = '', al = {};
    if (G) {
      const a0 = (D.pl[k] || {}).al || {}, s0 = sumV(a0);
      fam = Object.keys(a0).sort((a, b) => a0[b] - a0[a])[0] || FAM((e && e.fam) || 'AL');
      if (t >= 0.5) { if (s0 >= 0.5) for (const [f, v] of Object.entries(a0)) al[f] = v * t / s0; else al[fam] = t; }   // MES 실적 날 = 계획 강종 비율로 나눔
    }
    if (t < 0.5 && !mc) {
      if (G) stop = e && e.blackout >= 1439 ? (/정기수리/.test(e.event) ? '정기수리' : /수리/.test(e.event) ? '수리' : /S\/D/.test(e.event) ? 'S/D' : '휴지') : '휴지';
      else { const z = D.cdn[k] || {}, top = Object.keys(z).sort((a, b) => z[b] - z[a])[0]; stop = top && sumV(z) >= 1439 ? KN[top] : '휴지'; }
    }
    const sd = G ? (/S\/D 재가동/.test((e && e.event) || '') || D.gsd.has(k)) : false;
    const xm = G && e ? /추가정지 ([\d,.]+)분/.exec(e.event || '') : null;  // 12/22: 그날 추가 정지(가동 일정 화면의 단축 가동 등)도 가동시간에서 뺌 — 예전엔 톤만 줄고 24시간으로 나옴
    const dn = G && e ? (e.blackout || 0) + (e.mcdummy || 0) + (xm ? +xm[1].replace(/,/g, '') : 0) : null;      // 계획 정지 분(정지 + M/C·재가동 + 추가 정지)
    return { t: t < 0.5 ? 0 : t, act, fam, mc, stop, al, sd, dn, ev: e && e.event, sts: G ? D.sts[k] : null, lab: G && !act ? D.rcMark[k] : '' };   // lab = 가동 일정 화면이 그날 적은 표시(S/D · M/C)
  }
  // 가동시간(시간): 지난 날 = MES 실적 가동 분, 앞날 = 24 − 계획 정지(재계획 cal 의 정지 + M/C 분), 판 자료에 분이 없으면 M/C = 24 − 엔진 M/C 분
  function hrs(l, d, c) {
    const am = (D.dayMin[d] || {})[l];
    if (c.act && am != null) return am / 60;
    if (c.t < 0.5 && !c.mc) return 0;
    if (c.dn != null) return Math.max(0, 24 - c.dn / 60);
    return c.mc ? 24 - (D.SW[l] || 0) / 60 : 24;
  }
  const mdA = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}${s.length > 10 ? ' ' + s.slice(11, 16) : ''}` : '');
  function chain() {                                                     // 이 달의 판 목록(앞 → 뒤)
    const V = ((D.H && D.H.vers) || []).filter((v) => v.mon === mon).map((v) => ({
      id: v.id, kind: v.kind, lab: v.kind === 'm0' ? `월차 ${mdA(v.at).split(' ')[0]}` : v.lab, at: v.at,
      get: (l, d) => { const x = v.c[`${l}|${d}`] || [0, '', '휴지'], G = /CGL$/.test(l);
        return { t: x[0], fam: G ? x[1] || 'AL' : null, al: G && x[0] >= 0.5 ? { [x[1] || 'AL']: x[0] } : {}, mc: x[2] === 'M', stop: x[2] === 'M' ? '' : x[2], act: G ? !!v.aG && d <= v.aG : !!v.aC && d <= v.aC }; } }));
    if (!V.some((v) => v.kind === 'm0') && D.m0 === mon)                 // 월차 판을 못 찾은 달: 수주 관제 월초 톤만(강종·M/C·정지 없음)
      V.unshift({ id: 'm0p', kind: 'm0', lab: '월차', toneOnly: true, get: (l, d) => { const t = D.p0[`${l}|${d}`] || 0; return { t, fam: null, al: t ? { X: t } : {}, mc: false, stop: '', act: false }; } });
    V.push({ id: 'now', kind: 'now', lab: D.at ? `현재 계획(${mdA(D.at)})` : '현재 계획', at: D.at, get: curCell });
    return V;
  }
  const cellT = (c) => (c.stop ? 0 : c.al && Object.keys(c.al).length ? Object.values(c.al).reduce((a, v) => a + (v >= 0.5 ? Math.round(v) : 0), 0) : Math.round(c.t));   // 표 칸과 같은 반올림
  const lineSum = (V, l, ds) => ds.reduce((a, d) => a + cellT(V.get(l, d)), 0);

  // ---------- 표: 엑셀 일별 가동계획 양식 그대로(한 달 = 한 표, 1~31일 + 계): 그리는 코드는 ui/optable.js(OPT, 월간 가동과 같은 함수) ----------
  const hfmt = (h) => OPT.hfmt(h);
  const OO = () => ({ today, hrs,
    cEv: (l, d) => { const z = D.cdx[`${l}|${d}`] || {}, k = Object.keys(CK).find((x) => z[x] && z[x] < 1439); return k ? [CK[k], `${l} ${CK[k]} ${hfmt(z[k] / 60)}시간`] : null; } });
  const table = (ds, V, P) => OPT.table(ds, V, P, OO());
  const legend = (V, P, ds) => OPT.legend(V, P, ds, OO());

  // 조정 표(화이트보드 '조정(실적반영)'): 판(월차 → 매주 조정 → 지금) × 라인 월 합계, 앞 판 대비 ±. 줄을 누르면 그 판을 위 표로
  function adjTable(CH, ds, si) {
    const cols = ['G', 'C'].filter((p) => UI.inScope(p)).flatMap((pc) => [...LINES[pc].map((l) => [l, [l]]), [`${PN[pc]} 합계`, LINES[pc]]]);
    const val = (V, ls) => ls.reduce((a, l) => a + lineSum(V, l, ds), 0);
    const A = CH.map((V) => cols.map(([, ls]) => val(V, ls)));
    // 판마다 '월 합계 | 앞 판 대비' 두 칸(11/12 사용자 '조정 이해가 안 된다: 칸 구분')
    const rows = CH.map((V, i) => `<tr class="${i === si ? 'on' : ''}" data-i="${i}" tabindex="0"><th${V.kind === 'now' && V.at ? ` title="${esc(V.lab)}"` : ''}>${V.kind === 'now' && V.at ? `${esc(mdA(V.at).split(' ')[0])} 현재` : esc(V.lab)}</th>${A[i].map((v, j) => { const df = i ? Math.round(v - A[0][j]) : null,   // 월차(첫 판) 대비(11/12 사용자)
      sm = /합계/.test(cols[j][0]) ? ' sm' : '';
      return `<td class="bl${sm}"><b>${n0(v)}</b></td><td class="df${sm}${df != null && df <= -0.5 ? ' dn' : df != null && df >= 0.5 ? ' up' : ''}">${df == null ? '–' : df === 0 ? '0' : sg(df)}</td>`; }).join('')}</tr>`).join('');
    const SRm = D.SR && D.SR.m === ds[0].slice(0, 7) && Object.keys(D.SR.v).length ? D.SR.v : null;
    const srRow = SRm ? `<tr class="sr"><th>판생 계획</th>${cols.map(([n, ls], j) => { const ok = ls.every((l) => SRm[l] != null), v = ok ? ls.reduce((a, l) => a + SRm[l], 0) : null, df = v == null ? null : Math.round(v - A[0][j]), sm = /합계/.test(n) ? ' sm' : '';
      return `<td class="bl${sm}"><b>${v == null ? '–' : n0(v)}</b></td><td class="df${sm}${df != null && df <= -0.5 ? ' dn' : df != null && df >= 0.5 ? ' up' : ''}">${df == null ? '–' : df === 0 ? '0' : sg(df)}</td>`; }).join('')}</tr>` : '';
    return `<h3 class="gk-adjh">계획 변경 이력 <small>월 생산 톤 · 월차 대비 ±</small></h3><div class="gk-adjw"><table class="gk-adj"><colgroup><col style="width:112px">${cols.map(() => '<col style="width:61px"><col style="width:52px">').join('')}</colgroup><thead><tr><th rowspan="2">계획</th>${cols.map(([n]) => `<th colspan="2" class="bl${/합계/.test(n) ? ' sm' : ''}">${n}</th>`).join('')}</tr><tr>${cols.map(([n]) => `<th class="sub bl${/합계/.test(n) ? ' sm' : ''}">월 생산</th><th class="sub${/합계/.test(n) ? ' sm' : ''}" title="월차 대비">±</th>`).join('')}</tr></thead><tbody>${rows}${srRow}</tbody></table></div>`;
  }

  // 누른 칸 한 줄(가동 상세 머리): 판마다 그 칸(월차 → 매주 조정 → 지금) + 도금은 그 날 소재(F/H) 발주 마감과 발주 상태
  function info(l, d, noMat) {
    const CH = chain(), C = CH.map((V) => V.get(l, d)), last = C[C.length - 1], first = C[0];
    const tx = (c) => (c.stop ? c.stop : c.mc ? `M/C · 생산 ${n0(c.t)}t` : `${n0(c.t)}t${c.fam ? ' ' + c.fam : ''}`);   // 11/17 검토 '435t M/C' 오해
    let h = `<b>${md(d)}(${WD[wd(d)]}) ${l}</b> ` + CH.map((V, i) => `<span class="${i === CH.length - 1 ? 'nw' : ''}">${esc(V.kind === 'now' ? '현재 계획' : V.lab.replace(/ \d+:\d+$/, ''))} ${esc(tx(C[i]))}</span>`).join('<i>→</i>');
    if (CH.length > 1) { const df = Math.round(last.t - first.t); h += ` <em class="${df <= -0.5 ? 'dn' : ''}">(월차 대비 ${sg(df)}t)</em>`; }
    if (!noMat && /CGL$/.test(l) && D.LT && !last.act && last.t >= 0.5) {   // 상세 카드에 품목별 발주 마감·판정이 있으면 머리에서는 뺌(중복)
      const sf = ((D.LT.fixed || []).find((f) => f[0] === 'safety.G') || [])[2] || 0, T = Object.fromEntries((D.LT.types || []).map((t) => [t[0], t[1]]));
      const M = D.MATS[last.fam === 'AL' ? 'G:H' : 'G:F'], lt = M && M.lt ? M.lt : T['P-FH'], dl = lt != null ? add(d, -(sf + lt)) : '';
      if (dl) {
        let s;
        if (M && M.first && d < M.first) s = ['ok', '발주 나감 · 확보'];
        else if (dl < today) s = ['bad', `발주 지연${M && M.late ? ` ${n0(M.late)}t` : ''}`];
        else s = ['', `발주 전${M && M.next ? ` · 다음 발주 ${md(M.next)}` : ''}`];
        h += `<span class="mt">${esc(M ? M.name : 'F/H')} 발주 마감 <b class="dt">${md(dl)}</b> <b class="${s[0]}">${s[1]}</b></span>`;
      }
    }
    return h;
  }
  // 칸을 누르면 표 아래 '가동 상세'(가동 캘린더 상세와 같은 카드: supply.js window.supDet) · 다시 누르거나 닫기 = 접힘
  // 지난 날(실적) 칸 = 계획 카드 대신 실적 상세(판매그룹·강종/품명 톤 · 가동시간): 11/12 사용자 '뭔데 이거'(빈 계획 카드)
  function gNm(g) { return /자동차/.test(g) ? '자동차' : /자가재/.test(g) ? '도금 자가재' : /수출/.test(g) ? '도금수출' : /국내|판매/.test(g) ? '도금국내' : g; }
  function cNm(g) { return /수출|가전내수/.test(g) ? '컬러수출' : /주문재|계획재|건재/.test(g) ? '컬러건재' : /수요/.test(g) ? '수요개발' : g; }
  // 지난 날 = 계약별 실적 표(act_detail.enc.json: 앞날 계획 카드와 같은 칸, supply.js window.supAct). 그 날 자료가 없으면 아래 요약(판매그룹·강종/품명 톤)
  function actDet(l, d) {
    const G = /CGL$/.test(l), rows = D.AD && (D.AD.days[d] || {})[l];
    if (rows && rows.length && window.supAct) {
      const t = G ? (D.pl[`${l}|${d}`] || {}).t || 0 : sumV((((D.BD || {})[d] || {})[l] || [])[0]), m = G ? (D.dayMin[d] || {})[l] : ((((D.BD || {})[d] || {})[l] || [])[1]);
      return window.supAct(l, d, rows, `${l} · 실적 ${n0(t)}t${m ? ` · 가동 ${(m / 60).toFixed(1)}시간` : ''}`, D.AD.entFrom);
    }
    const kv = (o) => Object.entries(o || {}).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]);
    const tb = (h, rows) => (rows.length ? `<table class="gk-act"><thead><tr><th>${h}</th><th>톤</th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${n0(v)}</td></tr>`).join('')}</tbody></table>` : '');
    if (/CGL$/.test(l)) { const x = D.pl[`${l}|${d}`] || {}, m = (D.dayMin[d] || {})[l];
      if (!(x.t >= 0.5)) return '';
      return `<div class="gk-actw"><h4>${l} · 실적 ${n0(x.t)}t${m ? ` · 가동 ${(m / 60).toFixed(1)}시간` : ''}</h4><div class="gk-acts">${tb('판매그룹', kv(x.gg))}${tb('강종', kv(x.aa))}</div></div>`; }
    const v = ((D.BD || {})[d] || {})[l]; if (!v) return '';
    const g = {}; for (const [k, t] of Object.entries(v[0] || {})) { const c = cNm(k); g[c] = (g[c] || 0) + t; }
    return `<div class="gk-actw"><h4>${l} · 실적 ${n0(sumV(v[0]))}t · 가동 ${((v[1] || 0) / 60).toFixed(1)}시간</h4><div class="gk-acts">${tb('판매그룹', kv(g))}${tb('품명', (v[2] || []).filter((r) => r[1] >= 0.5))}</div></div>`;
  }
  let detK = '';
  function detail(td) {
    const el = $('gk-det'), k = td ? td.dataset.c : '';
    document.querySelectorAll('table.gk td.sel').forEach((x) => x.classList.remove('sel'));
    if (!k || k === detK) { detK = ''; el.hidden = true; el.innerHTML = ''; return; }
    detK = k; td.classList.add('sel');
    const [l, d] = k.split('|'), past = /CGL$/.test(l) ? d <= D.actG : d <= D.actC, body = past ? actDet(l, d) : window.supDet ? window.supDet(d, [l]) : null;
    el.innerHTML = `<div class="dethd g"><span class="gk-info">${info(l, d, /class="dt mt fl"/.test(body || ''))}</span><button type="button" class="fold noprint" data-x>닫기</button></div>`
      + (body == null ? '<p class="gk-none">상세 자료를 불러오는 중입니다: 잠시 뒤 다시 누르세요</p>' : body || '<p class="gk-none">이 날 품목 상세 없음</p>');
    el.hidden = false;
    el.querySelector('[data-x]').onclick = () => detail(null);
    if (UI.reveal) UI.reveal(el);
    const r = el.getBoundingClientRect(); if (r.top > innerHeight - 120) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }


  /* ── 12/19 사용자 '좋다 · ㄱㄱ'(가동 관제 시안): 첫 화면 위 6칸(실적 / 목표 · 차이 · 막대 끝 = 월 목표 · 눈금 = 오늘까지 목표) + 확인할 것(문제만 · 실적 / 목표 · 차이)
     숫자 = 02 현황(v3/hy.js)과 같은 자료(suju.enc.json hy) · 같은 보정(소재 입고 = 발주 화면 계산 NW, 작업 가능 일치 = 주문진도 계산 WDY) */
  let NW = null, WDY = null;
  async function hubLoad(pw) {
    try { if (window.ProcCalc && D && D.HY) {
      const [eP, eO] = await Promise.all([GP.latest('procure.enc.json'), GP.latest('portal.enc.json')]);
      if (eP && eO) { const [P, PO] = await Promise.all([GP.decryptJSON(eP, pw), GP.decryptJSON(eO, pw)]);
        const td = UI.today(), mn = String(D.HY.asOf).slice(0, 7), inM = (d) => String(d || '').slice(0, 7) === mn;
        let S = null; const C = ProcCalc.make(() => ({ D: P, S })); S = C.load();
        const out = { G: { act: 0, plan: 0 }, C: { act: 0, plan: 0 } }, ad = (pl, k, t) => { if (out[pl]) out[pl][k] += t; };
        for (const [key, t] of Object.entries((PO.matAct || {}).inb || {})) { const [pl, , , d] = key.split('|'); if (d < td && t >= 0.05 && inM(d)) { ad(pl, 'act', t); ad(pl, 'plan', t); } }
        for (const x of [...C.autoArr(), ...(S.arr || []).map((y) => ({ ...y, plant: ProcCalc.plantOf(y.code), t: +y.t || 0 }))]) if (inM(x.date)) ad(x.plant, 'plan', x.t || 0);
        for (const j of C.judge()) { if (j.kind === 'pos' || j.short < 1) continue; const d = j.needBy < td ? td : j.needBy; if (!inM(d)) continue; for (const y of j.split || []) if (y.t >= 1) ad(j.plant, 'plan', y.t); }
        NW = out; } } } catch (e) { console.warn('첫 화면 소재 입고', e); }
    try { if (window.CTORD) { const E = await Promise.all(CTORD.FILES.map((f) => GP.latest(f).catch(() => null))), X = {};
      for (let k = 0; k < E.length; k++) X[CTORD.FILES[k].replace(/\.enc\.json$/, '')] = E[k] ? await GP.decryptJSON(E[k], pw).catch(() => null) : null;
      WDY = CTORD.lineDays(X); } } catch (e) { console.warn('첫 화면 작업 가능 일치', e); }
    if (D && tab === 'plan') render();
  }
  function hub() {
    const H = D && D.HY; if (!H || mon !== D.ms[0] || !H.G || !H.C) return '';
    const td = H.day / H.nDays, PS = ['G', 'C'], S = (f) => PS.reduce((a, p) => a + (+f(H[p]) || 0), 0);
    const mat = (p) => (NW && NW[p] ? { act: Math.round(NW[p].act), plan: Math.round(NW[p].plan) } : H[p].mat || {});
    const tile = (l, v, tg, tgName, full, fullName, href, cap, calm) => { const d = v - tg, bad = !calm && (cap ? d > 0 : d < 0 && -d > tg * 0.02);
      return `<a class="hb-w${bad ? ' hot' : ''}" href="${href}"><span class="l">${l}</span><span class="n"><span>${n0(v)}<span class="u">톤</span></span><b class="${bad ? 'bd' : d >= 0 && !cap ? 'ok' : ''}">${cap ? (d > 0 ? '초과 ' : '여유 ') + n0(Math.abs(d)) : calm && d < 0 ? '부족 ' + n0(-d) : sg(d)}</b></span>
        ${tg !== full ? `<span class="tl">${tgName} ${n0(tg)}톤</span>` : ''}
        <span class="tb"><i style="width:${Math.min(100, full ? v / full * 100 : 0).toFixed(1)}%"></i>${tg !== full ? `<u style="left:${(full ? tg / full * 100 : 0).toFixed(1)}%"></u>` : ''}</span>
        <span class="s2">${fullName} ${n0(full)}톤 · ${full ? Math.round(v / full * 100) : 0}%</span></a>`; };
    const prA = (p) => H[p].prod.act || 0, prP = (p) => H[p].prod.plan || 0;
    let w = '<div class="hb-wall">';
    w += tile('도금 생산', prA('G'), prP('G') * td, '오늘까지 판생 계획 균등', prP('G'), '월 계획(판생)', 'plating_actual.html');
    w += tile('컬러 생산', prA('C'), prP('C') * td, '오늘까지 판생 계획 균등', prP('C'), '월 계획(판생)', 'color_actual.html');
    const shA = S((x) => x.ship.act), shP = S((x) => x.ship.plan);
    w += tile('출하 · 도금 + 컬러', shA, shP * td, '오늘까지 판매계획 균등', shP, '판매계획', 'integrated.html');
    const stN = S((x) => (x.stockAll || {}).now), stC = S((x) => (x.stockAll || {}).cap);
    w += tile('창고 재고 · 소재 + 제품', stN, stC, '적정재고', stC, '적정재고', 'integrated.html', 1);
    w += tile('주문 · 실적 + 확정', S((x) => x.sales.act), S((x) => x.sales.plan), '판매계획', S((x) => x.sales.plan), '판매계획', 'hy.html', 0, 1);
    const mA = PS.reduce((a, p) => a + (mat(p).act || 0), 0), mP = PS.reduce((a, p) => a + (mat(p).plan || 0), 0);
    w += tile('소재 입고', mA, mP * td, '오늘까지 입고 계획 균등', mP, '입고 계획', 'matcal.html') + '</div>';
    // 확인할 것: 규칙에 걸린 것만(출하 · 생산 늦음 5% 넘게, 재고 상한 초과, 작업 가능 7일 미만, 소재 입고 늦음 5% 넘게)
    const C = [];
    for (const p of PS) { const v = H[p].ship, t = v.plan * td, d = v.act - t; if (t && d < -t * 0.05) C.push([1, `${PN[p]} 출하`, `${n0(v.act)} / 판매계획 균등 ${n0(t)}톤`, `${sg(d)}톤`, 'integrated.html', '출하 화면']); }
    for (const p of PS) { const t = prP(p) * td, d = prA(p) - t; if (t && d < -t * 0.05) C.push([1, `${PN[p]} 생산`, `${n0(prA(p))} / 판생 계획 균등 ${n0(t)}톤`, `${sg(d)}톤`, p === 'G' ? 'plating_actual.html' : 'color_actual.html', '실적 화면']); }
    for (const p of PS) for (const [k, nm, hf] of [['stockMat', '소재 재고', 'matcal.html'], ['stockPdt', '제품 재고', 'integrated.html']]) { const x = H[p][k]; if (x && x.cap && x.now > x.cap) C.push([2, `${PN[p]} ${nm}`, `${n0(x.now)} / 적정재고 ${n0(x.cap)}톤`, `초과 ${n0(x.now - x.cap)}톤`, hf, nm.replace(' 재고', '') + ' 화면']); }
    const cov = PS.flatMap((p) => (H[p].cover || []).map((x) => (WDY && WDY[x.line] ? Object.assign({}, x, { days: WDY[x.line].days }) : x))).filter((x) => x.days != null && x.days < 7);
    if (cov.length) C.push([2, `${cov.map((x) => x.line).join(' · ')} 작업 가능 주문`, `${cov.map((x) => x.days).join(' · ')}일치 / 기준 7일`, '부족', 'pyeonseong.html', '편성 화면']);
    for (const p of PS) { const m = mat(p), t = (m.plan || 0) * td, d = (m.act || 0) - t; if (t && d < -t * 0.05) C.push([3, `${PN[p]} 소재 입고`, `${n0(m.act)} / 입고 계획 균등 ${n0(t)}톤`, `${sg(d)}톤`, 'matcal.html', '발주 화면']); }
    const chk = C.length ? `<div class="hb-chk" style="--n:${C.length}"><b class="hb-h">확인할 것 ${C.length}</b><div class="hb-cs">${C.map(([lv, t, d1, d2, hf, go]) => `<a class="hb-c l${lv}" href="${hf}"><span class="t">${t}</span><span class="d1">${d1}</span><span class="rw"><b>${d2}</b><span class="go">${go} →</span></span></a>`).join('')}</div></div>` : '';
    return w + chk;
  }
  /* 12/19 사용자 '이거 어디로 갔냐'(시안 2 아래 줄): 달력 밑 — 오늘 라인별(강종 · 톤 · 작업 가능 주문) · 도금 / 컬러 진도(막대 = 실적, 끝 = 월 계획, 선 = 오늘까지 목표) */
  function hubLow(ds, V) {
    const H = D && D.HY; if (!H || mon !== D.ms[0] || !H.G || !H.C || !ds.includes(today)) return '';
    const td = H.day / H.nDays, KCOL = { AZ: '#e8650f', AL: '#2563c9', MAC: '#6c3fd0', 'AL-STS': '#0891b2', C: '#1e8e57' };
    const cv = {}; ['G', 'C'].forEach((p) => (H[p].cover || []).forEach((x) => { cv[x.line] = WDY && WDY[x.line] ? WDY[x.line].days : x.days; }));
    const dd = new Date(today + 'T00:00:00'), lab = `${dd.getMonth() + 1}/${dd.getDate()}(${'일월화수목금토'[dd.getDay()]})`;
    const rows = ['G', 'C'].flatMap((p) => LINES[p]).map((l) => { const c = V.get(l, today), t = cellT(c), mx = Math.max(1, ...ds.map((d) => cellT(V.get(l, d)))), G = /CGL$/.test(l);
      const st = c.mc ? 'M/C' : c.stop ? (KN[c.stop] || CK[c.stop] || c.stop) : t ? (G ? c.fam : '컬러') : '휴지', col = t ? KCOL[G ? c.fam : 'C'] || KCOL.AL : null, w = cv[l];
      return `<div class="hl-r"><b>${l}</b><span class="hl-k"${col ? ` style="color:${col};background:${col}1a"` : ''}>${esc(st)}</span><span class="hl-b"><i style="width:${(t / mx * 100).toFixed(0)}%;${col ? `background:${col}` : ''}"></i></span><b class="hl-t">${t ? n0(t) + '톤' : '–'}</b><span class="hl-w${w != null && w < 7 ? ' lo' : ''}">${w == null ? '' : w + '일치'}</span></div>`; }).join('');
    const mat = (p) => (NW && NW[p] ? { act: Math.round(NW[p].act), plan: Math.round(NW[p].plan) } : H[p].mat || {});
    const pg = (p) => { const col = p === 'G' ? '#2563c9' : '#1e8e57';
      return [['주문', H[p].sales, 'hy.html'], ['생산', H[p].prod, p === 'G' ? 'plating_actual.html' : 'color_actual.html'], ['소재 입고', mat(p), 'matcal.html'], ['출하', H[p].ship, 'integrated.html']].map(([n, v, hf]) => {
        const a = (v && v.act) || 0, pl = (v && v.plan) || 0, tg = pl * td, late = n !== '주문' && pl && a < tg * 0.95, mx = Math.max(pl, a) || 1;
        return `<a class="hl-p" href="${hf}"><span>${n}</span><span class="hl-b"><i style="width:${(a / mx * 100).toFixed(1)}%;background:${late ? '#d4572a' : col}"></i>${n === '주문' ? '' : `<u style="left:${(tg / mx * 100).toFixed(1)}%"></u>`}</span><span class="hl-v"><b${late ? ' class="bd"' : ''}>${n0(a)}</b> / ${n0(pl)}</span></a>`; }).join(''); };
    return `<div class="hl"><div class="hl-c"><h3>${lab} 라인별<small>톤 · 작업 가능 주문(기준 7일)</small></h3>${rows}</div>
      <div class="hl-c"><h3>도금<small>막대 = 실적 · 끝 = 월 계획 · 선 = 오늘까지 판생 계획 균등</small></h3>${pg('G')}</div>
      <div class="hl-c"><h3>컬러<small>막대 = 실적 · 끝 = 월 계획 · 선 = 오늘까지 판생 계획 균등</small></h3>${pg('C')}</div></div>`;
  }

  function render() {
    const ds = daysOf(mon), M = +mon.slice(5), CH = chain();
    const si = Math.min(CH.length - 1, vSel[mon] != null ? vSel[mon] : CH.length - 1), V = CH[si], P = si > 0 ? CH[0] : null;   // ◥ = 월차 대비 바뀐 칸
    const el = $('gk-plan');
    let h = hub() + `<section class="card gk-card"><h2>${M}월 일별 가동계획<span class="unit">톤</span></h2>`;
    /* 12/6 사용자 '판생 본받아라'(검토 A: '12월 월차 채우나'가 둘째 장 맨 아래): 판생처럼 표 위 결론 숫자 칸 — 공장별 지금 계획 · 월차 대비 · 라인별 차이 */
    h += (() => { const last = CH[CH.length - 1], first = CH[0], SRm = D.SR && D.SR.m === ds[0].slice(0, 7) && Object.keys(D.SR.v || {}).length ? D.SR.v : null;
      const tile = (pc) => { const ls = LINES[pc], now = ls.reduce((q, l) => q + lineSum(last, l, ds), 0), base = ls.reduce((q, l) => q + lineSum(first, l, ds), 0), df = Math.round(now - base);
        const sr = SRm && ls.every((l) => SRm[l] != null) ? ls.reduce((q, l) => q + SRm[l], 0) : null;
        const per = ls.map((l) => { const d = Math.round(lineSum(last, l, ds) - lineSum(first, l, ds)); return Math.abs(d) >= 0.5 ? `${l} <b class="${d < 0 ? 'neg' : 'pos'}">${sg(d)}</b>` : null; }).filter(Boolean).join(' · ');
        return `<div class="gk-k"><div class="l">${PN[pc]} ${M}월 계획</div><div class="v">${n0(now)}<small>t</small></div><div class="s">${CH.length > 1 ? `${esc(first.lab)} 대비 <b class="${df < 0 ? 'neg' : df > 0 ? 'pos' : ''}">${df === 0 ? '0' : sg(df)}</b>` : ''}${sr != null ? ` · 판생 계획 ${n0(sr)}t` : ''}</div>${per ? `<div class="s2">${per}</div>` : ''}</div>`; };
      return `<div class="gk-ks">${['G', 'C'].filter((pc) => UI.inScope(pc)).map(tile).join('')}</div>`; })();
    if (CH.length > 1) h += `<div class="gk-ver" role="group" aria-label="판">${CH.map((x, i) => `${i ? '<i>→</i>' : ''}<button type="button" data-i="${i}" aria-pressed="${i === si}">${esc(x.lab)}</button>`).join('')}</div>`;
    if (V.toneOnly) h += '<p class="gk-none">월차 강종·M/C·정지 자료 없음: 톤만</p>';
    h += table(ds, V, P);
    h += legend(V, P, ds) + '<div class="det gk-det" id="gk-det" hidden></div>' + hubLow(ds, V);
    if (CH.length > 1) h += adjTable(CH, ds, si);
    h += '</section>';
    el.innerHTML = h;
    detK = '';
    el.querySelectorAll('table.gk td[data-c]').forEach((td) => td.onclick = () => detail(td));
    const pick = (i) => { vSel[mon] = i; render(); };
    el.querySelectorAll('.gk-ver button').forEach((b) => b.onclick = () => pick(+b.dataset.i));
    el.querySelectorAll('table.gk-adj tbody tr').forEach((tr) => { tr.onclick = () => pick(+tr.dataset.i); tr.onkeydown = (e) => { if (e.key === 'Enter') pick(+tr.dataset.i); }; });
    snap();
  }
  const snap = () => OPT.snap();                                        // 오늘 틀·지난 날 덮개 자리 맞춤(ui/optable.js: 창 크기·글꼴이 바뀌면 자동)

  // 소재 현황 · 발주·입고 캘린더 = mat_v2.js(11/12 시안4: 예전 '소재 종합'·소재 캘린더 3줄을 대체)
  // 소재 리드타임(발주 → 입고, 리드타임 화면과 같은 값): 공장별 짧게
  function leadTable() {
    const L = D.LT, el = $('gk-lt'); if (!L || !L.types) { el.closest('details').hidden = true; return; }
    const pt = {}; (L.sup || []).forEach((s) => { (pt[s[3]] = pt[s[3]] || new Set()).add(s[0]); });
    const grp = { G: [], C: [] }; L.types.forEach((t) => { const ps = pt[t[0]]; (ps && ps.has('G') && !ps.has('C') ? grp.G : grp.C).push(t); });
    const tb = (pl, T) => `<div><h3 style="margin:0 0 8px;font-size:16px;font-weight:800">${PN[pl]} 소재</h3><table class="t lt"><thead><tr><th>소재 유형</th><th>발주 → 입고</th><th>발주 방식</th></tr></thead><tbody>${T.sort((a, b) => a[1] - b[1]).map((t) => `<tr><td><b>${esc(t[0])}</b></td><td><b>${t[1]}</b>일</td><td>${esc(String(t[2]).replace('동종 AZ와 같게 봄(표에 없음)', '동종AZ와 같음'))}</td></tr>`).join('')}</tbody></table></div>`;
    el.innerHTML = `<p style="margin:0 0 10px;font-size:14px;color:var(--ink-2)">발주→입고 일수 · 수정은 <a href="leadtime.html">리드타임 화면</a></p><div class="lt-l">${grp.G.length ? tb('G', grp.G) : ''}${tb('C', grp.C)}</div>`;
  }

  // ---------- 소재 탭: supply.js 의 월 탭(#s-mon, 숨김)을 위 월 선택과 맞춤 ----------
  // 소재 대시보드(11/17 사용자 '그룹별로 이달 필요·입고 완료·발주 예정·미발주·확보율'): 수주 관제 주간과 같은 주문 채움(그 달 생산분)
  function matDash() {
    // 11/17 사용자 '소재는 발주한 거, 입고된 거만: 생산이랑 연계하지 말고': 발주 원장(발주번호 → 판매그룹·발주일) × MES 미입고(입고 예정·예정일 지난 것)
    const el = $('m4-grp'); if (!el) return;
    const S = window.SupMat;
    if (!S || !S.MP || !S.fhp) { el.innerHTML = '<h2 class="m4-h">그룹별 소재 발주 · 입고</h2><p class="gk-none">소재 자료를 불러오는 중입니다</p>'; setTimeout(matDash, 800); return; }
    const GN_ = { 자동차강판: '자동차', 컬러수출: '컬러수출(가전 포함)', 가전수출: '컬러수출(가전 포함)', 건재수출: '컬러수출(가전 포함)', 가전내수: '컬러수출(가전 포함)' };   // 판매그룹 이름을 02 현황·주간 관제와 같게(가전내수는 컬러수출에 포함)
    const gname = (g) => GN_[g] || g || '판매그룹 미상';
    const nz = (x) => String(x || '').replace(/\s/g, ''), P = S.MP.P || {}, F = S.fhp;
    const info = {}; for (const [k, L] of Object.entries(F.ord || {})) { const [pl, , , dt] = k.split('|'); for (const x of L) info[nz(x)] = { pl, dt }; }
    const grpOf = {}; for (const [k, v] of Object.entries(F.po || {})) grpOf[nz(k)] = gname(v[2]);
    const mEnd = add(add(mon + '-01', 32).slice(0, 7) + '-01', -1), cur = today.slice(0, 7) === mon;
    const A = {}, get = (pl, g) => (A[`${pl}|${g}`] = A[`${pl}|${g}`] || { pl, g, o: 0, op: 0, arr: 0, od: 0 });
    const open = {};
    // 입고 지연 = 예정일 지남 ~30일(계획이 내일 입고로 보는 것): 아래 '소재 현황' 입고 지연과 같은 기준(11/17 검토: 30일 넘은 미입고까지 넣어 5,724 vs 4,312).
    // 30일 넘게 지난 미입고(계획에서 뺌, 입고 확인 필요)는 머리 칸 말풍선에만
    const stl = {}; for (const x of (P.knownInfo || {}).stale || []) { const k = nz(x.po); open[k] = (open[k] || 0) + (x.t || 0); stl[x.plant] = (stl[x.plant] || 0) + (x.t || 0); }
    for (const x of P.known || []) {
      const k = nz(x.po), g = grpOf[k] || '판매그룹 미상', pl = (info[k] || {}).pl || x.plant;
      open[k] = (open[k] || 0) + (x.t || 0);
      const over = /예정일 지남/.test(x.note || '');
      if (over) { if (cur) get(pl, g).od += x.t; }
      else if (x.date >= mon + '-01' && x.date <= mEnd) get(pl, g).arr += x.t;
    }
    for (const [k, v] of Object.entries(F.po || {})) { const kk = nz(k), I = info[kk]; if (!I || I.dt.slice(0, 7) !== mon) continue; const a = get(I.pl, gname(v[2])); a.o += v[1] || 0; a.op += Math.min(v[1] || 0, open[kk] || 0); }   // 아직 안 들어옴 = MES 미입고(발주 − 입고 실적). 11/17 확인: 발주 종료(PUR_END_YN) 표시는 입고 뒤에도 N 으로 남는 것이 많아(포스코 지급 SUS 'Y' 발주는 발주일 전량 입고) 쓰지 않음
    const z = (v, c) => (v >= 0.5 ? `<td class="${c || ''}">${n0(v)}</td>` : '<td class="z">–</td>');
    const hasO = Object.values(A).some((a) => a.g !== '판매그룹 미상' && a.o >= 0.5);   // 다음 달처럼 그 달 발주가 아직 없으면 발주 두 칸을 뺌(11/17 검토 '–'뿐인 두 칸)
    const row = (lab, c, tot) => `<tr class="${tot ? 'tot' : ''}"><th>${esc(lab)}</th>${cur ? z(c.od, 'bad') : ''}${hasO ? `<td class="b">${c.o >= 0.5 ? n0(c.o) : '–'}</td>${z(c.op)}` : ''}${z(c.arr, 'b')}</tr>`;
    const PL0 = [['G', ['도금수출', '도금국내', '자동차', '자가재']], ['C', ['컬러수출(가전 포함)', '컬러건재', '수요개발']]];
    const ix = (gs, g) => { const i = gs.indexOf(g); return i < 0 ? 99 : i; };
    let body = '';
    for (const [pl, gs] of PL0) {
      if (!UI.inScope(pl)) continue;
      const L = Object.values(A).filter((a) => a.pl === pl && a.g !== '판매그룹 미상' && (a.o >= 0.5 || a.arr >= 0.5 || a.od >= 0.5)).sort((x, y) => ix(gs, x.g) - ix(gs, y.g));   // 11/17 사용자 '판매그룹 미상 빼라': 판매그룹에 안 이어진 발주는 줄·합계에서 뺌(합계 = 보이는 줄 합)
      if (!L.length) continue;
      const T = L.reduce((t, a) => ({ o: t.o + a.o, op: t.op + a.op, arr: t.arr + a.arr, od: t.od + a.od }), { o: 0, op: 0, arr: 0, od: 0 });
      body += row(`${PN[pl]} 소재 합계`, T, true) + L.map((a) => row(a.g, a)).join('');
    }
    const M_ = +mon.slice(5);
    if (!cur) {   // 11/18 사용자 '위엔 실입고 0인데 그룹별로 하면 확보율이 나오냐': 다음 달 그룹 표 = 위 '소재 현황'과 같은 기준
      // 그 달 입고 계획 = 입고 예정(발주 완료분, 그 달 입고일) + 미발주(그 달에 들어와야 하는 부족분 = 소재 현황 'new' 와 같은 j.split·needBy) · 확보율 = 입고 예정 ÷ 입고 계획(지금 재고는 넣지 않음)
      const GU = (g0) => { const g = String(g0 || '').replace(/\s/g, ''); return /^자동차/.test(g) ? '자동차' : /수요개발/.test(g) ? '수요개발' : /가전|건재수출|컬러수출/.test(g) ? '컬러수출(가전 포함)' : /건재|계획재|주문재/.test(g) ? '컬러건재' : gname(g); };
      const B = {}, gb = (pl, g) => (B[`${pl}|${g}`] = B[`${pl}|${g}`] || { pl, g, ord: 0, nw: 0, late: 0, dl: '' });
      const inM = (d) => d >= mon + '-01' && d <= mEnd;
      for (const j of S.MP.J || []) {
        if (j.kind === 'pos' || j.short < 1 || !UI.inScope(j.plant)) continue;
        const ib = j.needBy < today ? today : j.needBy; if (!inM(ib)) continue;
        const t = (j.split || []).filter((x) => x.t >= 1).reduce((a_, x) => a_ + x.t, 0); if (t < 0.5) continue;
        const U = (j.use || []).filter((u) => u[3] > 0), ut = U.reduce((x, u) => x + u[3], 0);
        const parts = ut ? U.map((u) => [GU(u[1]), t * u[3] / ut]) : [['판매그룹 미상', t]];
        for (const [g, v] of parts) { const b = gb(j.plant, g); b.nw += v; if (j.deadline && j.deadline < today) b.late += v; else if (j.deadline && (!b.dl || j.deadline < b.dl)) b.dl = j.deadline; }
      }
      for (const x of P.known || []) { if (/예정일 지남/.test(x.note || '') || !inM(x.date) || !UI.inScope(x.plant)) continue; gb((info[nz(x.po)] || {}).pl || x.plant, GU(grpOf[nz(x.po)] || '')).ord += x.t || 0; }
      const zz = (v, c) => (v >= 0.5 ? `<td class="${c || ''}">${n0(v)}</td>` : '<td class="z">–</td>');
      const fr = (lab, c, tot) => { const need = c.ord + c.nw, pc = need >= 0.5 ? Math.min(Math.round(c.ord / need * 100), c.nw >= 0.5 ? 99 : 100) : null;
        return `<tr class="${tot ? 'tot' : ''}"><th>${esc(lab)}</th>${zz(need, 'b')}<td class="z">–</td>${zz(c.ord)}${zz(c.nw, 'bad')}<td class="b${pc != null && pc < 100 ? ' bad' : ''}">${pc != null ? pc + '%' : '–'}</td>${c.late >= 0.5 ? `<td class="bad"><b>발주 지연</b> ${n0(c.late)}</td>` : c.dl ? `<td><b class="dt">${md(c.dl)}</b></td>` : '<td class="z">–</td>'}</tr>`; };
      let bd = '';
      for (const [pl, gs] of PL0) {
        if (!UI.inScope(pl)) continue;
        const L = Object.values(B).filter((b) => b.pl === pl && b.g !== '판매그룹 미상' && b.ord + b.nw >= 0.5).sort((x, y) => ix(gs, x.g) - ix(gs, y.g));   // 판매그룹에 안 이어진 몫은 뺌(합계 = 보이는 줄 합, 11/17 사용자)
        if (!L.length) continue;
        const T = L.reduce((t, b) => ({ ord: t.ord + b.ord, nw: t.nw + b.nw, late: t.late + b.late, dl: !t.dl || (b.dl && b.dl < t.dl) ? b.dl || t.dl : t.dl }), { ord: 0, nw: 0, late: 0, dl: '' });
        bd += fr(`${PN[pl]} 소재 합계`, T, true) + L.map((b) => fr(b.g, b)).join('');
      }
      el.innerHTML = `<h2 class="m4-h">${M_}월 그룹별 소재 <small>톤</small></h2>
<div class="m4-sc"><table class="m4-gd"><colgroup><col style="width:190px"><col><col><col><col><col><col style="width:18%"></colgroup>
<thead><tr><th>판매그룹</th><th>${M_}월 입고 계획</th><th>${M_}월 실입고</th><th>입고 예정</th><th>미발주</th><th>확보율</th><th>발주 마감</th></tr></thead>
<tbody>${bd || `<tr><td colspan="7" class="z">${M_}월 입고 계획 없음</td></tr>`}</tbody></table></div>`;
      return;
    }
    el.innerHTML = `<h2 class="m4-h">${M_}월 그룹별 소재 발주 · 입고 <small>톤</small></h2>
<div class="m4-sc"><table class="m4-gd"><colgroup><col style="width:190px">${cur ? '<col>' : ''}${hasO ? '<col><col>' : ''}<col></colgroup>
<thead><tr><th>판매그룹</th>${cur ? `<th${Object.keys(stl).length ? ` title="${esc(`예정일 30일 넘게 지난 미입고(계획에서 뺌, 입고 확인 필요): ${Object.entries(stl).filter(([p_]) => UI.inScope(p_)).map(([p_, t_]) => `${PN[p_]} ${n0(t_)}t`).join(' · ')}`)}"` : ''}>입고 지연</th>` : ''}${hasO ? `<th>${M_}월 발주</th><th>${M_}월 발주 중 미입고</th>` : ''}<th title="지난달 발주 포함">${cur ? `<b class="dt">${md(today)}~${md(mEnd)}</b> 입고 예정` : `${M_}월 입고 예정`}</th></tr></thead><tbody>${body || `<tr><td colspan="${1 + (cur ? 1 : 0) + (hasO ? 2 : 0) + 1}" class="z">이 달 발주·입고 예정 없음</td></tr>`}</tbody></table></div>`;
  }
  function matSync() {
    matDash();
    const b = document.querySelector(`#s-mon button[data-m="${mon}"]`);
    $('gk-matnone').hidden = !!b || !document.querySelector('#s-mon button');
    $('gk-matbody').hidden = !b && !!document.querySelector('#s-mon button');
    if (!b) { const last = document.querySelector('#s-mon button:last-child'); $('gk-matnone').textContent = `${+mon.slice(5)}월 소재 캘린더는 아직 없습니다: 소재 계획은 ${last ? last.textContent : ''}까지`; return; }
    if (b.getAttribute('aria-pressed') !== 'true') b.click();
  }
  function bar() {
    $('gk-mon').innerHTML = D.ms.map((m) => `<button type="button" data-m="${m}" aria-pressed="${m === mon}">${+m.slice(5)}월</button>`).join('');
    $('gk-mon').querySelectorAll('button').forEach((b) => b.onclick = () => { mon = b.dataset.m; bar(); render(); if (tab === 'mat') matSync(); });
    $('gk-print').hidden = tab !== 'plan';
  }
  function setTab(t) {
    tab = t;
    $('gk-tab').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
    $('gk-plan').hidden = t !== 'plan'; $('gk-mat').hidden = t !== 'mat'; if ($('gk-rl')) $('gk-rl').hidden = t !== 'plan';
    $('gk-print').hidden = t !== 'plan';
    if (t === 'mat') matSync(); else if (D) render();
  }

  async function open(pw) {
    if (busy || D) return; busy = true;
    try {
      await load(pw);
      $('lock').hidden = true; $('main').hidden = false;
      bar(); render(); leadTable(); setTab(location.hash === '#mat' ? 'mat' : 'plan'); hubLoad(pw);
      if (UI.v2) $('gk-tab').hidden = true;                              // 새 양식: 하위 탭(일별 가동계획 · 소재)은 공통 머리(shell) 탭 막대가 그림
      UI.onScope(() => { if (D) render(); if (D && tab === 'mat') matDash(); });
    } catch (e) { console.error(e); } finally { busy = false; }
  }
  $('gk-tab').querySelectorAll('button').forEach((b) => b.onclick = () => { location.hash = b.dataset.t === 'mat' ? 'mat' : ''; });
  addEventListener('hashchange', () => { if (D) setTab(location.hash === '#mat' ? 'mat' : 'plan'); });
  $('gk-print').onclick = () => window.print();
  new MutationObserver(() => { if (D && tab === 'mat') matSync(); }).observe($('s-mon'), { childList: true });
  $('f').addEventListener('submit', () => { const v = $('pw').value; if (v) setTimeout(() => open(v), 0); });
  let s = null; try { s = localStorage.getItem(KEY); } catch (x) { /* 무시 */ }
  if (s) open(s);
})();
