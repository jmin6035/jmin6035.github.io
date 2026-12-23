/* 편성(11/12 회의: 1주 작업지시 편성): 11/12 사용자 '편성도 더 이쁘게 간략하게': 위 = 이번 생산주(수~화) 라인별 캘린더(생산 일정 화면 칸 그대로: cg_calendar.js·cc_calendar.js 의 표를 불러 씀, 지난 날 = MES 실적),
   칸을 누르면 그날 그 라인 작업 순서가 아래에 펼쳐짐, 맨 아래 = 작업 순서 수정(week_seq.html iframe).
   작업 순서 자료 = week_seq 와 같은 게시본(published/week_seq_cg·cc.enc.json) + 같은 저장소(cgl_week_seq)의 최근 저장·확정본(읽기만).
   지시 여부 = 도금 issued(MES 1030 지시)·컬러 fixed(MES 1030 작업대기): week_seq.js 와 같은 기준.
   시각 흘리기(sim)·전환 휴지(chgCG·chgCC)·바뀜 이름(catOf·fsCG)은 week_seq.js 와 같은 식(복사: 바꾸면 둘 다). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_week_seq', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';   // week_seq.js 와 같은 공개용 키(읽기)
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (+v).toFixed(1));
  const WD = '일월화수목금토';
  const md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const dnm = (d) => `${md(d)}(${WD[new Date(d + 'T00:00:00Z').getUTCDay()]})`;
  const tms = (s) => { const m = String(s).match(/(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) / 6e4 : NaN; };
  const iso = (m) => new Date(m * 6e4).toISOString().slice(0, 16).replace('T', ' ');
  const dayOf = (m) => iso(m - 420).slice(0, 10);                 // MES 하루 = 07시 ~ 다음날 07시
  const addD = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const LINES = { cg: ['1CGL', '2CGL'], cc: ['1CCL', '2CCL', '3CCL', '4CCL'] };
  const SC = { cg: 'G', cc: 'C' };
  const X = {};                                                    // 공장별 { D, R, J, L, ver }
  let PW = '', line = null;
  const SEL = { cg: null, cc: null };                              // 누른 칸 { l, d }: 그날 작업 순서 펼침

  // ───────── 전환 휴지·바뀜 이름 (week_seq.js 와 같은 식)
  const sk = (c) => { c = String(c || ''); return c.includes('·') ? c.split('·')[1] : c.length >= 7 ? c.slice(3, 7) : c; };
  const catOf = (a, b) => { const s = [];
    if ((a.primer || '') !== (b.primer || '')) s.push('하도');
    if ((a.code || a.top || a.color || '') !== (b.code || b.top || b.color || '')) s.push('상도');
    if ((a.codeBack || a.back || '') !== (b.codeBack || b.back || '')) s.push('이면');
    if (Math.abs((a.thk || 0) - (b.thk || 0)) > 0.03 || Math.abs((a.wdt || 0) - (b.wdt || 0)) > 5) s.push('치수');
    return s.join('+') || '사양 같음'; };
  function chgCC(R, a, b, l) {
    if (!a || a.dummy || b.dummy) return 0;
    if (R.trans && R.trans[l]) { const m = R.trans[l][catOf(a, b)]; if (m != null) return m; }
    if (a.block !== b.block) { const lb = R.block[`${l}|${a.block}>${b.block}`]; if (lb) return lb; }
    const ta = a.top || a.color, tb = b.top || b.color, ct = ta && tb ? sk(ta) !== sk(tb) : true;
    const cb = !!(a.back && b.back && sk(a.back) !== sk(b.back)), cpr = !!(a.primer && b.primer && a.primer !== b.primer);
    const pa = a.block === 'print', pb = b.block === 'print', out = [pb ? '프린트 새 주문' : '새 주문(계약행번)'];
    if (cpr && cb) out.push('하도+상도+이면 바뀜'); else if (cpr) out.push('하도+상도 바뀜'); else if (ct && cb) out.push('상도+이면 바뀜'); else if (ct) out.push('상도만 바뀜'); else if (cb) out.push('이면만 바뀜');
    if (pb && !pa) out.push('프린트로 들어감'); if (pa && !pb) out.push('프린트에서 나옴'); if (pa && pb && ct) out.push('프린트끼리 색 바뀜');
    if (a.wdt && b.wdt) { const dw = b.wdt - a.wdt; const k = dw > 5 && dw <= 50 ? '폭 넓어짐 ~50mm' : dw > 50 && dw <= 100 ? '폭 넓어짐 50~100mm' : dw > 100 ? '폭 넓어짐 100mm 초과' : dw < -100 ? '폭 좁아짐 100mm 초과' : null; if (k) out.push(k); }
    if (a.thk && b.thk) { const r = Math.max(a.thk, b.thk) / Math.min(a.thk, b.thk); const k = r > 1.1 && r <= 1.3 ? '두께 1.1~1.3배' : r > 1.3 && r <= 1.5 ? '두께 1.3~1.5배' : r > 1.5 ? '두께 1.5배 초과' : null; if (k) out.push(k); }
    const pt = (z) => String(z.color || '').split('·')[0];
    if (pt(a) && pt(b) && pt(a) !== pt(b) && pt(a) !== '미상' && pt(b) !== '미상') out.push('도료 종류 바뀜');
    const lam = (z) => /^(PLY|PLS)/.test(z.item || ''); if (lam(a) !== lam(b)) out.push('Lami 들어가고 나옴');
    return out.reduce((s, c) => s + ((R.cond[c] || {})[l] || 0), 0);
  }
  const tgrp = (R, code) => { const G = (R.trtNo || {})['2CGL'] || []; for (let i = 0; i < G.length; i++) if (G[i].includes(code)) return i; return null; };
  const tfam = (R, code) => { const g = tgrp(R, code); return g != null ? 'g' + g : String(code || '').slice(0, 1); };
  function fsCG(R, a, b) {                                         // 앞 → 다음 코일에서 바뀌는 것(week_seq chgCG 의 이름 그대로)
    const fs = [];
    if (a.thick && b.thick) { const r = Math.max(a.thick, b.thick) / Math.min(a.thick, b.thick); const k = r > 1.6 ? '두께 1.6배 초과' : r > 1.35 ? '두께 1.35~1.6배' : r > 1.2 ? '두께 1.2~1.35배' : r > 1.1 ? '두께 1.1~1.2배' : null; if (k) fs.push(k); }
    const dw = (b.width || 0) - (a.width || 0);
    const k = dw > 200 ? '폭 넓어짐 200mm 초과' : dw > 100 ? '폭 넓어짐 100~200mm' : dw > 50 ? '폭 넓어짐 50~100mm' : dw > 5 ? '폭 넓어짐 ~50mm' : dw < -200 ? '폭 좁아짐 200mm 초과' : null; if (k) fs.push(k);
    const ta = a.trt || {}, tb = b.trt || {};
    if (a.trt && b.trt) {
      if (ta.cot && tb.cot && ta.cot !== tb.cot) fs.push(String(tb.cot) > String(ta.cot) ? '도금량 늘어남' : '도금량 줄어듦');
      if (ta.aft && tb.aft && ta.aft !== tb.aft) fs.push(tfam(R, ta.aft) !== tfam(R, tb.aft) ? '후처리 계열 바뀜' : '후처리 바뀜(같은 계열)');
      if (ta.oil && tb.oil && ta.oil !== tb.oil) fs.push(String(ta.oil)[0] !== String(tb.oil)[0] ? '도유 종류 바뀜' : '도유 양만 바뀜');
    }
    return fs;
  }
  function chgCG(R, a, b, l) {
    if (!a) return 0;
    const pt = R.pt[l] || {}, P = R.dummyP || 50;
    return fsCG(R, a, b).map((f) => pt[f]).reduce((s, x) => s + (x && x.p >= P ? x.m : 0), 0);
  }

  // ───────── 시간 흘리기(week_seq sim 과 같은 식): 그날 처음 닿을 때 계획 휴지 → (컬러) 도료·PF 준비 전이면 기다림 → 전환 휴지 → 생산
  function sim(p, l) {
    const { D, R, J, L } = X[p], S = L[l], dn = (R.down || {})[l] || {}, used = {}, out = [];
    let c = tms(D.lines[l].from), prev = D.lines[l].prev0 || null;
    const touch = () => { for (;;) { const d = dayOf(c), x = dn[d]; if (!x || used[d]) return; used[d] = 1; const m = typeof x === 'number' ? x : x.min; out.push({ k: 'p', s: c, e: c + m, d }); c += m; } };
    S.forEach((e, i) => {
      touch();
      if (e.k === 'g') { out.push({ k: 'g', i, e, s: c, e2: c + (+e.min || 0) }); c += +e.min || 0; return; }
      const x = J[e.id];
      if (p === 'cc' && !x.fixed && x.ready) { const r = tms(x.ready + ' 07:00'); if (c < r) { out.push({ k: 'w', s: c, e: r, x }); c = r; touch(); } }
      const chm = p === 'cg' ? chgCG(R, prev, x, l) : chgCC(R, prev, x, l), ds = c; c += chm; const st = c;
      const rm = p === 'cg' ? x.run : x.t / Math.max((x.tph || {})[l] || 0.5, 0.5) * 60; c += rm;
      out.push({ k: 'j', i, x, prev, ds, s: st, e: c, chm, rm }); prev = x;
    });
    const W0 = tms(D.w0), W1 = tms(D.w1);
    Object.keys(dn).sort().forEach((d) => {
      const b = tms(d + ' 07:00'), x = dn[d], m = typeof x === 'number' ? x : x.min;
      if (used[d] || b < W0 || b >= W1 || b + 1440 <= c) return;
      const st = Math.max(c, b); used[d] = 1; out.push({ k: 'p', s: st, e: st + m, d }); c = st + m;
    });
    return out;
  }

  // ───────── 순서 = 최근 저장·확정본(작업 순서 화면이 처음 여는 것과 같음), 없으면 초안
  function fromDraft(p) { const { D } = X[p], L = {}; LINES[p].forEach((l) => { L[l] = ((D.lines[l] || {}).seq || []).map((id) => (id && id.k === 'g' ? { k: 'g', min: +id.min || 0, note: id.note || '', sm: !!id.sm } : { k: 'j', id })); }); return L; }
  function insertAtDay(p, l, e, d) {
    const ev = sim(p, l).filter((v) => v.k !== 'p' && v.k !== 'w'), lim = tms(d + ' 07:00') + 1440;
    let pos = 0; ev.forEach((v) => { if ((v.k === 'g' ? v.e2 : v.e) <= lim) pos = v.i + 1; });
    X[p].L[l].splice(pos, 0, e);
  }
  function useSaved(p, sv) {
    const o = X[p];
    o.L = fromDraft(p);
    if (!sv) return;
    const smNew = []; LINES[p].forEach((l) => sim(p, l).forEach((v) => { if (v.k === 'g' && v.e.sm) smNew.push([l, v.e, dayOf(v.s)]); }));   // 저장 뒤 생긴 샘플·테스트 일정(week_seq useVer 와 같음)
    const L = {}; LINES[p].forEach((l) => { L[l] = ((sv.p.lines || {})[l] || []).filter((e) => e.k === 'g' || o.J[e.id]).map((e) => (e.k === 'g' ? { k: 'g', min: +e.min || 0, note: e.note || '', sm: !!e.sm } : { k: 'j', id: e.id })); });
    o.L = L;
    smNew.forEach(([l, e, d]) => { if (!L[l].some((q) => q.k === 'g' && q.sm && q.note === e.note)) insertAtDay(p, l, e, d); });
  }
  async function lastSaved(p) {
    const wk = addD(X[p].D.week, -7);
    try {
      const r = await fetch(`${API}?select=id,at,who,state,payload&plant=eq.${p}&week=gte.${wk}&order=id.desc&limit=200`, { headers: H });
      if (!r.ok) return null;
      const rows = (await r.json()).reverse(), V = [];
      let v = 0;
      for (const x of rows) { try { const pl = await GP.decryptJSON(JSON.parse(x.payload), PW); V.push({ at: x.at, who: x.who, state: x.state, p: pl, v: x.state === 'reset' ? null : ++v }); } catch (e) { /* 암호 다른 줄 */ } }
      const last = V[V.length - 1];
      return last && last.state !== 'reset' ? last : null;
    } catch (e) { return null; }
  }

  // ───────── 라인 요약: 배분(건·톤) · 작업 가능 시간(기간 − 계획 휴지) · 배분 시간(전환 휴지 + 생산, 기간 안)
  function lineSum(p, l) {
    const { D } = X[p], W0 = tms(D.w0), W1 = tms(D.w1), ev = sim(p, l);
    const js = ev.filter((q) => q.k === 'j' && q.s < W1);
    const from = Math.max(W0, tms(D.lines[l].from));
    const pl = ev.filter((q) => q.k === 'p' && q.s < W1).reduce((s, q) => s + Math.min(q.e, W1) - q.s, 0);
    const busy = js.reduce((s, q) => s + Math.max(0, Math.min(q.e, W1) - Math.max(q.ds, from)), 0);
    const avail = Math.max(0, W1 - from - pl);
    return { n: js.length, t: js.reduce((s, q) => s + q.x.t, 0), avail, busy, fill: avail ? busy / avail : 0, stop: !js.length && D.lines[l].stop };
  }
  const plants = () => ['cg', 'cc'].filter((p) => X[p] && UI.inScope(SC[p]));
  const done = (p, x) => !!(p === 'cg' ? x.issued : x.fixed);                // 작업지시 내려감(MES 1030): week_seq.js 와 같은 기준
  // 위 한 줄: 주문 마감 → 다음 마감 · 이번 주 배분 · 지시
  function drawLine() {
    const P = plants(), D0 = X[P[0] || 'cg'].D;
    const nF = { cg: 0, cc: 0 };
    P.forEach((p) => LINES[p].forEach((l) => { sim(p, l).forEach((q) => { if (q.k === 'j' && done(p, q.x)) nF[p]++; }); }));
    /* 11/17 검토: '편성량'이 작업 순서 기간(오늘부터 7일) 합이라 아래 수~화 주와 안 맞던 것 → 아래 '다음 주' 표 합계(수~화, 다음 마감 뒤 주)와 같은 값 ·
       작업대기 = MES 작업지시가 내려간 작업 순서 줄(납기 전체: 위 주문진도 '작업지시량'은 고른 납기 달만) */
    const nx = P.reduce((s, p) => s + ((WKT[p] || {}).nxt || 0), 0), w1 = addD(D0.week, 6);
    $('ps-line').innerHTML = `<span>지난 마감 <b class="dt">${dnm(addD(D0.week, -7))}</b></span><span class="ar">→</span><span>다음 마감 <b class="dt">${dnm(D0.week)}</b></span><span class="nw" title="MES 작업지시가 내려간 작업(납기 전체)">작업대기${P.includes('cg') ? ` 도금 <b>${n0(nF.cg)}건</b>` : ''}${P.includes('cc') ? `${P.includes('cg') ? ' ·' : ''} 컬러 <b>${n0(nF.cc)}건</b>` : ''}</span>`;
  }
  // 캘린더: 표 양식(행 = 라인·하루 합, 열 = 수~화)은 생산 일정 화면과 같고, 칸 안은 편성 화면용으로 다시 그림
  // 11/12 사용자 '자가재 빼고, 막대그래프 필요없다, 날짜 누르면 그날 작업, 컬러랑 도금 양식 똑같이, 이어짐 쓰지 말고 전날로 넘겨라'
  const CAL = { cg: () => window.CGCAL, cc: () => window.CCCAL };
  const HOL = new Set(['2026-12-25', '2027-01-01']);   // 공휴일: 01 gyehoek.js 와 같은 목록(머리 노랑·빨강)
  const DOWS = '일월화수목금토';
  const mdw = (d) => `${md(d)}(${DOWS[new Date(d + 'T00:00:00Z').getUTCDay()]})`;
  const tsum = (a) => a.reduce((s, i) => s + (+i.t || 0), 0);
  const famC = (f) => (f ? `<span class="fam fam-${f === 'AL-STS' ? 'STS' : esc(String(f).split('-')[0].replace(/[^A-Z]/g, ''))}">${esc(f)}</span>` : '');
  const spans = (a) => a.filter(Boolean).map((x) => `<span>${x}</span>`).join('');

  /* 컬러 '이어짐' 없앰: 작업대기를 끊지 않고 이어 돌림(현장 방식): 칸 편성 규칙(계약이 그날 남은 시간보다 길면 다음 날)이 남긴 빈 시간을
     다음 작업대기 계약 앞부분으로 채움(톤 = 그 계약 t/h 비례). cc_calendar flow() 의 woC(연속 기준 작업대기 시간)와 같은 식.
     작업대기 끝 날(woUntil)까지만, 지시대기·도료 미입고·계획편성·확정본은 제자리 */
  let CCF = null;
  function ccFlow(R) {
    if (CCF) return CCF;
    const F = {}, wk = new Set(R.days), mv = { h: 0, t: 0, inW: 0, outW: 0 };
    const isWO = (i) => i.kind === '작업대기' && !i.locked;
    LINES.cc.forEach((ln) => {
      const A = R.all(ln), D = R.allDays, wu = R.woUntil(ln), Q = [];
      const on = (k) => !A[k].stop && !!wu && D[k] <= wu;
      let lastOn = -1; A.forEach((c, k) => { if (on(k)) lastOn = k; });
      A.forEach((c, k) => { if (on(k)) c.items.forEach((i) => { if (isWO(i)) Q.push({ i, h: +i.h || 0, t: +i.t || 0, d0: D[k] }); }); });
      F[ln] = {};
      A.forEach((c, k) => {
        const d = D[k];
        let items = c.items.slice();
        if (on(k)) {
          const keep = c.items.filter((i) => !isWO(i)), P = [];
          let room = (c.capH || 0) - keep.reduce((s, i) => s + (+i.h || 0), 0);
          while (Q.length && (k === lastOn || room > 0.05)) {
            const q = Q[0], take = k === lastOn || q.h <= room + 0.05 ? q.h : room, t = q.h > 0 ? q.t * take / q.h : q.t;
            P.push(Object.assign({}, q.i, { t, h: take }));
            if (q.d0 !== d) { mv.h += take; mv.t += t; if (wk.has(d) && !wk.has(q.d0)) mv.inW += t; if (!wk.has(d) && wk.has(q.d0)) mv.outW += t; }
            q.h -= take; q.t -= t; room -= take; if (q.h <= 1e-6) Q.shift();
          }
          items = [...P, ...keep];
        }
        const h = items.reduce((s, i) => s + (+i.h || 0), 0), K = {}, G = {};
        items.forEach((i) => { K[i.kind] = (K[i.kind] || 0) + (+i.t || 0); G[i.grp || '기타'] = (G[i.grp || '기타'] || 0) + (+i.t || 0); });
        F[ln][d] = { c, d, items, t: tsum(items), h, K, G, empty: c.stop ? 0 : Math.max(0, (c.capH || 0) - h) };
      });
      console.assert(Math.abs(tsum(A.flatMap((c) => c.items)) - D.reduce((s, d) => s + F[ln][d].t, 0)) < 0.01, `편성: ${ln} 이어 돌린 뒤 전체 톤이 다름`);
    });
    CCF = { F, mv };
    return CCF;
  }

  /* 칸 한 양식(도금·컬러·지난 날 같음): ① 큰 톤 + 강종/품명 칩 + 시간 부하 % ② 상태 톤 ③ 그룹 톤 ④ 경고 칩 · 정지/비가동 = 글자만 가운데 */
  const pctB = (r, tip, h) => (r == null || r <= 1.005 || (h != null && h < 0.05) ? '' : `<span class="ld ov" title="${esc(tip)}">${h != null ? `${n1(h)}시간 초과` : `${Math.round(r * 100)}%`}</span>`);   // 11/12 사용자 '글 많다': 넘칠 때만
  /* 그룹 이름 = 관제 판매그룹(kj.js GRP 와 같은 묶음): 컬러수출 = 건재수출·가전수출·가전내수 · 컬러건재 = 주문재+계획재 · 도금 = 도금수출·도금국내·자동차·도금 자가재 */
  const GNM = { 수출: '도금수출', 도금수출: '도금수출', 국내: '도금국내', 도금국내: '도금국내', 자동차: '자동차', 자동차내수: '자동차', 자동차수출: '자동차', 자가재: '도금 자가재',
    건재수출: '컬러수출', 가전수출: '컬러수출', 가전내수: '컬러수출', 주문재: '컬러건재', 계획재: '컬러건재', 수요개발: '수요개발' };
  const gnm = (g) => GNM[g] || (g && g !== '미상' ? g : '기타');
  const regroup = (G) => { const o = {}; Object.entries(G || {}).forEach(([g, v]) => { const k = gnm(g); o[k] = (o[k] || 0) + (+v || 0); }); return o; };
  function cellH(o) {
    const at = o.past ? ' tabindex="-1"' : ` data-ln="${o.ln}" data-d="${o.d}"`;
    if (o.off) return `<button type="button" class="cell stp${o.past ? ' pcell' : ''}"${o.past ? ' tabindex="-1"' : ''} title="${esc(o.tip)}"><span class="off">${esc(o.off)}</span></button>`;
    const wn = (o.wn || []).filter(Boolean);
    return `<button type="button" class="cell${o.fl ? ' fl' : ''}${o.past ? ' pcell' : ''}"${at} title="${esc(o.tip)}">`
      + (o.band ? `<div class="band${o.mc ? ' mc' : ''}">${esc(o.band)}</div>` : '')
      + `<div class="bd"><div class="r1"><span class="tv">${o.t == null ? '–' : `${n0(o.t)}<small>t</small>`}</span>${o.chips || ''}</div>`
      + (o.pct || wn.length ? `<div class="wn">${o.pct || ''}${wn.slice(0, 1).map((x) => `<span class="wc">${esc(x)}</span>`).join('')}</div>` : '')
      + (o.sts ? `<div class="wn"><span class="wst">${esc(o.sts)}</span></div>` : '')
      + '</div></button>';
  }
  function cgCell(c, ln, rem, st) {                         // st = 그날 AL-STS {t, res}(재계획: cg_calendar.js raw().sts, 11/13)
    const fill = c.conf + c.plan + c.fcst, cap = c.cap || 0;
    const mc = /M\/C/.test(c.event || ''), ev = String(c.event || '').replace(/\s*\(([^)]*)\)/, ' $1');
    if (cap < 1) return cellH({ ln, d: c.d, off: String(c.event || '').replace(/\s*\(.*\)$/, '') || '정지', tip: `${ln} ${mdw(c.d)} ${c.event || '정지'}` });   // 01 일별 가동계획과 같은 이름(정기수리·수리·휴지)
    const r = c.hAvail >= 1 ? (c.hrs || 0) / c.hAvail : null;
    const sr = st ? Math.min(st.res || 0, st.t) : 0;
    const pt = PLT ? (PLT[`${ln}|${c.d}`] || 0) : null;   // 01 계획 톤(배정 주문 톤 fill 은 툴팁)
    return cellH({ ln, d: c.d, rem, fl: !!c.flag, band: c.event ? ev : '', mc, t: pt != null ? pt : fill, chips: famC(c.fam) + (st && c.fam !== 'AL-STS' ? famC('AL-STS') : ''),
      pct: pctB(r, `이 날 배정 주문을 실적 속도(같은 두께·폭 t/시간)로 돌리면 ${n1(c.hrs)}시간: 가동 가능 ${n1(c.hAvail)}시간을 넘어 다음 날로 밀림`, (c.hrs || 0) - c.hAvail),
      st: [['작업대기', c.conf], ['지시대기', c.plan], ['입고예정', c.fcst]], G: c.grp,
      sts: sr >= 0.5 ? `AL-STS 예약 ${n0(sr)}t(D-3 확정)` : '', wn: [c.flag && (c.flagS || c.flag), c.gap >= 0.5 && c.hAvail - (c.hrs || 0) >= 0.5 && `빈 시간 ${n1((c.hAvail - (c.hrs || 0)) / (c.eff || 1))}시간`,   /* 11/13 점검: '빈칸 Xt'(남은 시간 × 평균 속도)는 계획 톤과 안 맞아 보임 → 컬러와 같은 '빈 시간' */ c.lateE && `출항일 초과 ${c.lateE}건`, c.late - c.lateE > 0 && `납기 초과 ${c.late - c.lateE}건`],
      tip: `${ln} ${mdw(c.d)}${st ? ` · AL-STS ${n0(st.t)}t${sr >= 0.5 ? ` (예약 ${n0(sr)}${st.t - sr >= 0.5 ? ` · 주문 ${n0(st.t - sr)}` : ''}: 주문 D-3 확정)` : ' (주문)'}` : ''} · 계획 ${n0(pt != null ? pt : fill)}t(01 계획과 같은 값) · 배정 주문 ${n0(fill)}t · 작업대기 ${n0(c.conf)} · 지시대기 ${n0(c.plan)} · 입고예정 ${n0(c.fcst)} · ${Object.entries(regroup(c.grp)).filter(([, v]) => v >= 0.5).map(([g, v]) => `${g} ${n0(v)}`).join(' · ')}${c.mvIn || c.mvOut ? ` · 이동 전입 ${c.mvIn || 0} 전출 ${c.mvOut || 0}` : ''}${c.flag ? ` · 확인: ${c.flag}` : ''} · 누르면 그날 작업 순서` });
  }
  function ccCell(x, ln, KD, rem) {
    const c = x.c;
    if (c.stop) { const pend = !(c.down || []).length && x.d < new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); return cellH({ ln, d: x.d, off: pend ? '실적 집계 전' : '정지', tip: pend ? `${ln} ${mdw(x.d)} 지난 날 · MES 실적이 아직 안 들어옴` : `${ln} ${mdw(x.d)} 정지(휴지·수리)` }); }
    const P = {}; x.items.forEach((i) => { if (i.item) P[i.item] = (P[i.item] || 0) + (+i.t || 0); });
    const top = Object.entries(P).sort((a, b) => b[1] - a[1])[0], em = Math.round(x.empty * 10) / 10;
    return cellH({ ln, d: x.d, rem, fl: c.woShort > 0 || em >= 1, t: x.t, chips: top ? `<span class="fam">${esc(top[0])}</span>` : '',
      pct: pctB(c.capH ? x.h / c.capH : null, `편성 ${n1(x.h)}시간 > 가용 ${n1(c.capH)}시간`, x.h - c.capH),
      st: KD.map(([k, nm]) => [nm, x.K[k] || 0]), G: x.G,
      wn: [c.woShort > 0 && `작업대기 부족 ${n1(c.woShort)}시간`, !(c.woShort > 0) && em >= 1 && `빈 시간 ${n1(em)}시간`, c.overH && `확정량 초과 ${n1(c.overH)}시간`],
      tip: `${ln} ${mdw(x.d)} · 생산 ${n0(x.t)}t · 편성 ${n1(x.h)}시간 / 가용 ${n1(c.capH)}시간${c.lockT ? ` · 확정량 ${n1(c.lockT)}t` : ''} · 누르면 그날 작업 순서` });
  }
  function pastCell(p, a, ln, d) {
    if (!a) return cellH({ ln, d, past: 1, t: null, tip: `${ln} ${mdw(d)} 실적 자료 없음(다음 날 아침 들어옴)` });
    if (!(a.t >= 0.5)) return cellH({ ln, d, past: 1, off: '정지', tip: `${ln} ${mdw(d)} 생산 없음(정지)` });   // 앞날 정지 칸과 같은 말·같은 색
    const chips = p === 'cg' ? Object.entries(a.fam || {}).filter(([, v]) => v >= 0.5).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([f]) => famC(f)).join('')
      : (a.pr || []).filter(([, v]) => v >= 0.5).slice(0, 1).map(([q]) => `<span class="fam">${esc(q)}</span>`).join('');
    /* 11/17 사용자 '특이사항 같이': 지난 날 도금 = 그날 강종 계열이 둘 이상(AL·AZ·MAC, AL-STS 는 AL) → M/C 날로 표시 */
    const fams = p === 'cg' ? [...new Set(Object.entries(a.fam || {}).filter(([, v]) => v >= 5).map(([f]) => (String(f).startsWith('AZ') ? 'AZ' : String(f).startsWith('MAC') ? 'MAC' : 'AL')))] : [];
    return cellH({ ln, d, past: 1, t: a.t, chips, G: a.grp, band: fams.length > 1 ? `M/C ${fams.join('·')}` : '', mc: fams.length > 1, tip: `${ln} ${mdw(d)} 생산 실적(MES) ${n0(a.t)}t${a.h ? ` · ${n1(a.h)}시간` : ''}${a.pr ? ` · 품명 ${a.pr.map(([q, v]) => `${q} ${n0(v)}`).join(' · ')}` : ''}` });
  }
  /* 2주 표(11/12 사용자 '편성은 2주치로 늘려, 칸 좀 줄여서'): 열 = 이번 생산주(수~화) + 다음 생산주 14일 · 이번 주 지난 날 = 실적 · 창(월말) 밖 = 빈 칸 */
  const WKO = {}, LNO = {};   // 공장별 '이번 주' 표 펼침 · 다음 주 라인 펼침
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button.lnb'); if (!b) return; const tr = b.closest('tr'), f = tr.classList.toggle('lf'); LNO[tr.dataset.k] = !f; b.setAttribute('aria-expanded', String(!f)); });   // 공장별 '이번 주' 표 펼침
  document.addEventListener('toggle', (e) => { const d = e.target; if (d.classList && d.classList.contains('pz-d')) WKO[d.dataset.p] = d.open; }, true);
  const WKT = {};                                                   // 공장별 { cur, nxt } = 아래 두 표의 합계(수~화): 위 한 줄 '다음 주 편성'
  function grid(p) {
    const C = CAL[p](), R = C && C.raw && C.raw(); if (!R) return '';
    const { w0, days } = R, today = UI.today(), LN = LINES[p], plan = days.concat(R.days2 || []);
    const FL = p === 'cc' ? ccFlow(R).F : null;
    const w1 = addD(w0, 7), D14 = Array.from({ length: 14 }, (_, k) => addD(w0, k));
    const kind = (d) => (d < days[0] ? 'pst' : plan.includes(d) ? 'pl' : 'pad');
    const wb = () => '';
    const tdc = (d, x) => `${d === today ? 'td' : ''}${x ? ' ' + x : ''}`.trim();
    const S = SEL[p], selD = S && S.all ? S.d : null;
    const dh = (d) => (kind(d) === 'pad' ? `<th class="pad" aria-hidden="true"></th>`
      : `<th class="${kind(d) === 'pst' ? 'pst dk' : tdc(d, 'dk')}${d === selD ? ' on' : ''}${(() => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w === 0 || HOL.has(d) ? ' we sun' : w === 6 ? ' we sat' : ''; })()}" data-d="${d}" tabindex="0" role="button" aria-expanded="${d === selD}">${mdw(d)}${kind(d) === 'pst' ? '<small>실적</small>' : d === today ? '<small>오늘</small>' : ''}</th>`);
    const planT = (ln, d) => (p === 'cg' ? (() => { const c = R.cell(ln, d); return (c.cap || 0) < 1 ? 0 : PLT ? PLT[`${ln}|${d}`] || 0 : c.conf + c.plan + c.fcst; })() : FL[ln][d].t);   // 11/19 검수 틀림 2: 합계 = 칸과 같은 01 계획 톤(PLT)
    const pastT = (ln, d) => { const a = R.act(ln, d); return a ? a.t || 0 : null; };
    const dayT = (ln, d) => (kind(d) === 'pst' ? pastT(ln, d) || 0 : kind(d) === 'pl' ? planT(ln, d) : 0);
    const wT = (ln, W) => W.reduce((s, d) => s + dayT(ln, d), 0);
    const pad = () => '<td class="pad" aria-hidden="true"></td>';
    /* 11/12 사용자 '이번 주·다음 주를 아래로 내려 더 직관적으로, 글 줄여': 주마다 7칸 표 하나, 위 = 이번 주 · 아래 = 다음 주 */
    const week = (W, nm) => {
      const nx = nm === '다음 주';
      const rows = LN.map((ln) => {
        const idle = W.every((d) => kind(d) === 'pad' || (kind(d) === 'pst' ? !pastT(ln, d) : (p === 'cg' ? (R.cell(ln, d).cap || 0) < 1 : R.cell(ln, d).stop)));
        /* 11/17 사용자 '양식 다시': 하루 종일 정지(정기수리·휴지·실적 0)는 칸마다 같은 글자 대신 이어진 날을 한 칸으로 합쳐 빗금 + 이름 · 기간 */
        const offOf = (d) => { if (kind(d) === 'pad') return null;
          if (kind(d) === 'pst') { const a = R.act(ln, d); return a && !(a.t >= 0.5) ? '정지' : null; }
          if (p === 'cg') { const c = R.cell(ln, d); return (c.cap || 0) < 1 ? (String(c.event || '').replace(/\s*\(.*\)$/, '') || '정지') : null; }
          const c9 = R.cell(ln, d); return c9.stop ? (!(c9.down || []).length && d < new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10) ? '실적 집계 전' : '정지') : null; };   /* 12/1: 지난 날인데 실적이 아직 안 온 날(달력이 다 지난 날로 0시간 처리)을 '정지'로 보이던 것 */
        const tds = []; let i = 0;
        while (i < W.length) {
          const d = W[i], o = offOf(d);
          if (o) { let j = i; while (j + 1 < W.length && offOf(W[j + 1]) === o) j++;
            /* 11/17 검토: 주 경계에서 잘린 기간('11/23~11/24') → 앞뒤 주로 이어진 실제 기간 */
            const offX = (d) => { if (kind(d) !== 'pad') return offOf(d); if (p === 'cg' && window.CG_PLANEV) return window.CG_PLANEV[`${ln}|${d}`] || null; try { const c = R.cell(ln, d); if (!c) return null; return p === 'cg' ? ((c.cap || 0) < 1 ? (String(c.event || '').replace(/\s*\(.*\)$/, '') || '정지') : null) : (c.stop ? '정지' : null); } catch (e) { return null; } };   // 표 창(2주) 밖도 일정 자료로
            let a = W[i], z = W[j]; for (let k = 0; k < 60 && offX(addD(a, -1)) === o; k++) a = addD(a, -1); for (let k = 0; k < 60 && offX(addD(z, 1)) === o; k++) z = addD(z, 1);
            tds.push(`<td class="stopc${W.slice(i, j + 1).includes(today) ? ' td' : ''}" colspan="${j - i + 1}" title="${esc(`${ln} ${mdw(a)}${z > a ? '~' + mdw(z) : ''} ${o}`)}"><div class="sl">${esc(o)}${z > a ? `<small>${md(a)}~${md(z)}</small>` : ''}</div></td>`); i = j + 1; continue; }
          tds.push(kind(d) === 'pad' ? pad() : kind(d) === 'pst' ? `<td class="pst">${pastCell(p, R.act(ln, d), ln, d)}</td>`
            : `<td class="${tdc(d)}">${p === 'cg' ? cgCell(R.cell(ln, d), ln, d === today, R.sts && R.sts(ln, d)) : ccCell(FL[ln][d], ln, R.KD, d === today)}</td>`); i++;
        }
        /* 11/30 사용자 'ㄱ'(사용자_질문 11/27 추천안): 다음 주는 라인별로 날마다 톤 · 강종 · M/C 만 보이고(주의 글은 '주의 n'으로 접힘) 라인 이름을 누르면 펼침 · 지연 · 결품이 있는 라인은 처음부터 펼침 */
        const html = tds.join(''), nW = (html.match(/class="wn"/g) || []).length, lx = nx && !idle;
        const fold = lx && LNO[`${p}|${ln}`] === false;   // 11/30 16:46 사용자 결정: 처음부터 펼침(라인 이름을 누르면 접힘)
        return `<tr class="ln${idle ? ' idle' : ''}${lx ? ' lx' : ''}${fold ? ' lf' : ''}" data-k="${p}|${ln}"><th>${lx ? `<button type="button" class="lnb" aria-expanded="${!fold}" title="누르면 주의 글까지 펼침 · 접음">${ln}</button>` : ln}<small>${n0(wT(ln, W))}t${lx && nW ? ` <b class="lnw">주의 ${nW}</b>` : ''}</small></th>` + html + '</tr>';
      }).join('');
      const sumT = (d) => LN.reduce((s, l) => s + dayT(l, d), 0);
      const tot = `<tr class="dsum"><th>합계<small>${n0(LN.reduce((s, l) => s + wT(l, W), 0))}t</small></th>`
        + W.map((d) => (kind(d) === 'pad' ? pad() : kind(d) === 'pst' && !LN.some((l) => pastT(l, d) != null) ? '<td class="pst"><div class="tv">–</div></td>'
          : `<td class="${kind(d) === 'pst' ? 'pst' : tdc(d)}"><div class="tv">${n0(sumT(d))}<small>t</small></div></td>`)).join('') + '</tr>';
      const cur = nm === '이번 주';
      const cap = `<div class="pz-cap ${cur ? 'cur' : 'nxt'}"><b>${nm}</b><span>${md(W[0])}~${md(W[6])}(수~화)</span><em>${cur ? '생산 중 · 지난 날 = 실적' : '편성 계획 · 수요일 주문 마감 뒤 확정'}</em></div>`;
      const tbl = `<table class="psw v2-grid ${cur ? 'cur' : 'nxt'}"><thead><tr class="wh"><th class="cn"${cur ? '' : ' title="편성 계획 · 수요일 주문 마감 뒤 확정"'}>${nm}${cur ? '' : `<small>${md(W[0])}~${md(W[6])}</small>`}</th>${W.map(dh).join('')}</tr></thead><tbody>${rows}${tot}</tbody></table>`;
      if (!cur) return tbl;   // 11/30: 다음 주 머리 띠는 표 첫 칸과 겹쳐 뺌(기간은 첫 칸, 설명은 툴팁)   // 11/27 검수 1448: 이번 주(지난 날 실적)는 머리 줄 + 합계만, 누르면 펼침 · 다음 주 편성은 펼친 채
      return `<details class="pz-d" data-p="${p}"${WKO[p] === true ? ' open' : ''}><summary>${cap.replace('<em>', `<i class="pz-t">${n0(LN.reduce((s, l) => s + wT(l, W), 0))}t</i><em>`)}</summary>${tbl}</details>`;
    };
    const W1 = D14.slice(0, 7), W2 = D14.slice(7);
    WKT[p] = { cur: LN.reduce((s, l) => s + wT(l, W1), 0), nxt: LN.reduce((s, l) => s + wT(l, W2), 0) };
    const ov = LN.map((ln) => [ln, p === 'cg' && R.over(ln)]).filter(([, o]) => o);
    return week(W2, '다음 주') + `<div class="ps-gap"></div>` + week(W1, '이번 주')   /* 12/6: 수요일 확정 대상인 다음 주가 맨 위, 지나가는 이번 주는 접어서 아래 */
      + (ov.length ? `<p class="ps-ov">${ov.map(([ln, o]) => `${ln} ${R.end} 뒤로 ${n0(o.t)}t 초과(${n1(o.h)}시간 부족)`).join(' · ')}</p>` : '');
  }
  function drawCal(p) {
    const host = $('ps-cal-' + p), C = CAL[p]();
    host.innerHTML = (C && (C.raw ? grid(p) : C.week())) || '<p class="ps-empty">캘린더 자료 없음</p>';
    host.querySelectorAll('button.cell[data-d]').forEach((b) => {
      const on = SEL[p] && !SEL[p].all && SEL[p].l === b.dataset.ln && SEL[p].d === b.dataset.d;
      b.classList.toggle('on', !!on); b.setAttribute('aria-expanded', on ? 'true' : 'false');
      b.onclick = () => { SEL[p] = on ? null : { l: b.dataset.ln, d: b.dataset.d }; if (!on) { line = b.dataset.ln; const ed = $('ps-ed'); if (ed) ed.open = true; } drawCal(p); drawDay(p); syncFrame(); };
    });
    host.querySelectorAll('th.dk[data-d]').forEach((h) => {          // 날짜 머리 = 그날 모든 라인 작업 순서
      const go = () => { const on = SEL[p] && SEL[p].all && SEL[p].d === h.dataset.d; SEL[p] = on ? null : { all: true, d: h.dataset.d }; drawCal(p); drawDay(p); };
      h.onclick = go; h.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }
  // 펼침 목록 = 칸 숫자와 같은 자료(도금: 작업지시 MES 순서 → 1010 순서안 → 재질·폭 순 · 컬러: 작업대기(이어 돌린 뒤) → 지시대기 → 도료 미입고 → 계획편성)
  const KC = { 확정: ['작업대기', 'k1'], 편성: ['지시대기', 'k2'], 예상: ['입고예정', 'k3'], 작업대기: ['작업대기', 'w1'], 지시대기: ['지시대기', 'w2'], '부자재 입고대기': ['도료 미입고', 'w3'], 계획편성: ['계획편성', 'w4'] };
  const chip = (t, c) => (t ? `<span class="cp${c ? ' ' + c : ''}">${esc(t)}</span>` : '');
  const GRN = { CQ: 'CQ', DQ: 'DQ', DDQ: 'DDQ', EDDQ: 'EDDQ', LFQ: 'LFQ', GRC: 'Gr.C', GRD: 'Gr.D', GRE: 'Gr.E 극저', GREL: 'Gr.E 저탄', GRB: 'Gr.B' };
  const dayItems = (p, l, d) => { const C = CAL[p](); if (p === 'cc') { const R = C.raw(), x = R && ccFlow(R).F[l][d]; return x ? x.items : []; } return C.items(l, d); };
  const ymd = (d) => (!d ? '' : d.slice(0, 4) === UI.today().slice(0, 4) ? md(d) : `${d.slice(2, 4)}/${md(d)}`);   // 올해가 아니면 연도
  /* 11/23 수정 방(사용자 '색상 아직도 코드로 안 나오네'): 컬러 생산 일정 자료엔 줄인 색(G·KT60)뿐 → 작업 순서 자료(week_seq_cc)의 상도 풀 코드를 계약번호로 붙임(작업 순서 화면과 같은 값) */
  let CCM = null;
  const ccCode = (con) => { if (!CCM) { CCM = {}; ((X.cc && X.cc.D && X.cc.D.jobs) || []).forEach((x) => { if (x.code && !CCM[x.con]) CCM[x.con] = { top: x.code, back: x.codeBack || '' }; }); } return CCM[con] || null; };
  function seqTable(p, I, day) {
    const td0 = UI.today();
    const row = (i, k) => {
      const kc = KC[i.kind] || [i.kind, ''], sz = i.thk ? `${(+i.thk).toFixed(2)} × ${n0(i.wdt)}` : '–';
      const sp = p === 'cg' ? chip(i.fam, 'al') + chip(GRN[i.grade] || i.grade) + chip(i.cot) + chip(i.aft) : chip(i.item) + (() => { const c = i.code || ccCode(i.con); return c ? `<span class="cp cl" title="상도 풀 코드${c.back ? ` · 뒷면 ${esc(c.back)}` : ''}">${esc(c.top || c)}</span>` : chip(i.top || i.color, 'cl'); })();
      const dd = p === 'cg' ? i.dept || i.arr || i.due : i.ready;
      const dl = p === 'cg' ? (i.dept ? `출항 ${ymd(i.dept)}` : i.arr ? `입항 ${ymd(i.arr)}` : i.due ? `납기 ${ymd(i.due)}` : '–') : (i.ready ? `준비 ${ymd(i.ready)}` : '–');
      /* 11/17 검토: 이미 지난 납기·생산일 뒤 납기 = 빨강(작업 순서 화면과 같은 방식) */
      const bad = p === 'cg' && dd && (dd < td0 || (day && dd < day) || i.late);
      return `<tr class="${i.kind === '확정' || i.kind === '작업대기' ? 'fx' : ''}${bad ? ' pdue' : ''}"><td class="no">${k + 1}</td><td><i class="kd ${kc[1]}">${esc(kc[0])}</i></td><td class="cn" title="${esc([i.con, i.cus, i.dst].filter((v) => v && v !== '미상').join(' · '))}">${esc(i.con || '주문 연결 전')}</td><td title="${esc(i.grp && i.grp !== '미상' ? i.grp : '')}">${esc(i.grp && i.grp !== '미상' ? gnm(i.grp) : '')}</td><td class="wo-sp">${sp}</td><td class="sz">${sz}</td><td class="t">${n1(i.t)}t</td><td class="dl">${dl}</td></tr>`;
    };
    return `<table class="ps-seq"><colgroup><col style="width:52px"><col style="width:96px"><col style="width:196px"><col style="width:104px"><col><col style="width:118px"><col style="width:74px"><col style="width:112px"></colgroup>`
      + `<thead><tr><th>순서</th><th>상태</th><th>계약</th><th>그룹</th><th>${p === 'cg' ? '강종·재질·<wbr>도금량·후처리' : '품명·색상'}</th><th>두께 × 폭</th><th>톤</th><th>${p === 'cg' ? '출항·납기' : '부자재'}</th></tr></thead><tbody>${I.map(row).join('')}</tbody></table>`;
  }
  /* 지난 날 = MES 실적. 계약 단위 일 실적 게시본이 없어(재계획 rows·color_actual 은 그룹·강종/품명 합) 그룹·강종(도금) · 그룹·품명(컬러) 톤 표 */
  const pctT = (v, T) => (T ? `${Math.round(v / T * 100)}%` : '');
  function actTab(h, E, T) {
    return `<table class="ps-seq ps-act"><thead><tr>${h.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${E.map((r) => `<tr>${r.slice(0, -1).map((x) => `<td>${esc(x)}</td>`).join('')}<td class="t">${n1(r[r.length - 1])}t</td><td>${pctT(r[r.length - 1], T)}</td></tr>`).join('')}</tbody></table>`;
  }
  function actDay(p, R, d) {
    const L = LINES[p].map((l) => [l, R.act(l, d)]), T = L.reduce((s, [, a]) => s + ((a && a.t) || 0), 0);
    const one = (l, a) => {
      if (!a) return `<div class="ps-sh"><b>${l}</b><span>실적 자료 없음</span></div>`;
      if (!(a.t >= 0.5)) return `<div class="ps-sh"><b>${l}</b><span>비가동</span></div>`;
      const sh = `<div class="ps-sh"><b>${l}</b><span>${n0(a.t)}t${a.h ? ` · ${n1(a.h)}시간` : ''}</span></div>`;
      const G = Object.entries(a.grp || {}), gt = (g) => G.filter(([k]) => gnm(k) === g).reduce((s, [, v]) => s + v, 0);
      if (p === 'cg') {
        const E = Object.entries(a.x || {}).filter(([, v]) => v >= 0.5).map(([k, v]) => { const [g, f] = k.split('|'); return [gnm(g), f, v]; })
          .sort((x, y) => gt(y[0]) - gt(x[0]) || y[2] - x[2]);
        return sh + actTab(['판매그룹', '강종', '톤', '비중'], E, a.t);
      }
      const E = G.filter(([, v]) => v >= 0.5).map(([g, v]) => [gnm(g), g === gnm(g) ? '' : g, v]).sort((x, y) => gt(y[0]) - gt(x[0]) || y[2] - x[2]);
      const Pr = (a.pr || []).filter(([, v]) => v >= 0.5).map(([q, v]) => [q, v]);
      return sh + `<div class="ps-acts">${actTab(['판매그룹', '세부', '톤', '비중'], E, a.t)}${Pr.length ? actTab(['품명', '톤', '비중'], Pr, a.t) : ''}</div>`;
    };
    return `<div class="ps-dh"><b>${dnm(d)} 실적</b><span>${n0(T)}t</span><button type="button" data-x="1">접기</button></div>` + L.map(([l, a]) => one(l, a)).join('');
  }
  function drawDay(p) {
    const box = $('ps-day-' + p), S = SEL[p], C = CAL[p]();
    if (!S || !C) { box.hidden = true; box.innerHTML = ''; return; }
    const isStop = (l) => !!(C.stop && C.stop(l, S.d));
    const body = (l, I) => (I.length ? seqTable(p, I, S.d) : `<p class="ps-empty">${isStop(l) ? '라인 정지' : '배정된 주문 없음'}</p>`);
    const close = '<button type="button" data-x="1">접기</button>';
    const R0 = C.raw && C.raw();
    if (S.all && R0 && S.d < R0.days[0]) { box.innerHTML = actDay(p, R0, S.d) + ''; box.hidden = false; box.querySelector('button[data-x]').onclick = () => { SEL[p] = null; drawCal(p); drawDay(p); }; return; }
    if (S.all) {
      const L = LINES[p].map((l) => [l, dayItems(p, l, S.d)]), N = L.reduce((s, [, I]) => s + I.length, 0), T = L.reduce((s, [, I]) => s + tsum(I), 0);
      box.innerHTML = `<div class="ps-dh"><b>${dnm(S.d)} 모든 라인</b><span>${N}건 · ${n0(T)}t</span>${close}</div>`
        + L.map(([l, I]) => (!I.length && isStop(l) ? `<div class="ps-sh"><b>${l}</b><span>정지</span></div>` : `<div class="ps-sh"><b>${l}</b><span>${I.length}건 · ${n0(tsum(I))}t</span></div>${body(l, I)}`)).join('');
    } else {
      const I = dayItems(p, S.l, S.d), nk = {}; I.forEach((i) => { nk[i.kind] = (nk[i.kind] || 0) + 1; });
      box.innerHTML = `<div class="ps-dh"><b>${S.l} ${dnm(S.d)}</b><span>${I.length}건 · ${n0(tsum(I))}t</span>${Object.entries(nk).map(([k, n]) => `<span><i class="kd ${(KC[k] || [])[1] || ''}">${esc((KC[k] || [k])[0])}</i> ${n}건</span>`).join('')}${close}</div>` + body(S.l, I);
    }
    box.hidden = false;
    box.querySelector('button[data-x]').onclick = () => { SEL[p] = null; drawCal(p); drawDay(p); };
  }
  /* 맨 위 = 주문진도 화면(ct_orders.js)의 '컬러·도금 전체 주문진도' 그대로(CTORD.mount: 같은 함수·같은 자료, 라인별 미생산 카드만 뺌) */
  let ORD = null;
  // 11/18 결정(검수 결정전달 기준 3): 03 캘린더 칸 톤 = 01 계획(게시 계획 latest.plan) 같은 날·같은 라인 숫자 그대로
  let PLT = null;
  async function loadPlan(pw) {
    try { const e = await GP.latest('latest.plan.enc.json'); const o = e ? await GP.decryptJSON(e, pw) : null; const R = o && (o.result || o);
      if (R && R.rows) { PLT = {}; for (const [d, l, , , t] of R.rows) PLT[`${l}|${d}`] = (PLT[`${l}|${d}`] || 0) + t; } } catch (e) { PLT = null; }
  }
  async function loadOrd() {
    if (!window.CTORD) return null;
    const E = await Promise.all(CTORD.FILES.map((f) => GP.latest(f).catch(() => null))), D = {};
    for (let k = 0; k < E.length; k++) D[CTORD.FILES[k].replace(/\.enc\.json$/, '')] = E[k] ? await GP.decryptJSON(E[k], PW).catch(() => null) : null;
    return D.cg_order_progress || D.cc_order_progress ? D : null;
  }
  /* ───────── 주간 대상 주문(11/30 사용자 '주간편성화면 전면수정 · 주간 관제에 해당하는 주문서에 한해서만 · 라인별 · 소재 매치 전 · 후 · 부자재 = 도료 / 보호필름 / 슬리브'):
     03 편성 캘린더 칸(이번 주 · 다음 주)에 깔린 주문만 라인별로. 단계 · 소재 상황은 주문진도 화면과 같은 함수(CTORD.info), 도료 · 필름 입고예정일은 작업 순서 자료(week_seq_cc) */
  const WOS = { w: 1, f: 'all' };
  const WGORD = ['도금수출', '도금국내', '자동차', '자가재', '컬러건재', '컬러수출', '가전내수', '수요개발'];
  const WGMAP = { 수출: '도금수출', 국내: '도금국내' }, WCCG = { 컬러수출그룹: '컬러수출', 컬러건재판매그룹: '컬러건재', 수요개발그룹: '수요개발', 가전내수그룹: '가전내수' }, WCAPG = { '1CGL': 719, '2CGL': 927 };
  const WSTG = [['K0', '소재 매치 전'], ['MT', '소재 매치 후'], ['WO', '작업지시']];
  let CCJ = null;
  const ccJob = (con) => { if (!CCJ) { CCJ = {}; ((X.cc && X.cc.D && X.cc.D.jobs) || []).forEach((x) => { if (x.con && (!CCJ[x.con] || (!CCJ[x.con].code && x.code))) CCJ[x.con] = x; }); } return CCJ[con] || null; };
  /* 12/23 주 시작일 = 주간 관제 표(WKC weeks)와 같게 — 달력 w0 에서 더하면 한 주 앞당겨졌음. 자료 오기 전엔 달력 w0 */
  const wFrom = (R, w) => { const X = window.WKC && WKC.calc ? WKC.calc(w) : null; return X && X.w && X.w.from ? X.w.from : addD(R.w0, 7 * w); };
  const wDays = (p, w) => { const C = CAL[p](), R = C && C.raw && C.raw(); return R ? Array.from({ length: 7 }, (_, k) => addD(wFrom(R, w), k)) : []; };
  const stOf = (o) => (!o.inf ? 'NA' : o.inf.k === CTORD.K0 ? 'K0' : o.inf.k === '작업지시량' ? 'WO' : 'MT');
  const stNm = (o) => (!o.inf ? '주문진도 자료 없음' : o.inf.cat === '작업지시량' ? '작업지시' : o.inf.cat);
  function woEnrich(o) {
    const C = o.p === 'cc', inf = CTORD.info(C ? 'C' : 'G', o.con), r = inf && inf.r, it = o.it, job = C ? ccJob(o.con) : null;
    o.inf = inf; o.job = job; o.st = stOf(o);
    o.grp = C ? (r ? (r.grp === '컬러수출그룹' && !r.exp ? '가전내수' : WCCG[r.grp] || gnm(r.grp)) : gnm(it.grp) || '그룹 미상') : (WGMAP[it.grp] || it.grp || '그룹 미상');
    o.cus = (C ? (r && r.cus) || (job && job.cus) : it.cus || (r && r.cus)) || '';
    o.dst = (C ? job && job.dst : it.dst) || '';
    o.man = (r && r.man) || it.man || (job && job.man) || '';
    o.due = (r && r.due) || it.due || (job && job.due) || '';
    if (C) {
      o.top = it.full || (job && job.code) || (r && r.top) || ''; o.topS = it.color || ''; o.back = it.fullBack || (job && job.codeBack) || (r && r.back) || ''; o.pri = (job && job.primer) || (r && r.pri) || '';
      o.pAt = (job && job.paintAt) || it.paint || ''; o.pSt = job && job.paintSts;
      o.fNeed = job ? !!job.pfNeed : !!it.pfDate; o.fAt = (job && job.pfAt) || it.pfDate || ''; o.fSt = job && job.pfSts; o.fKnown = !!job || !!it.pfDate;
      o.slv = (r && r.slv) || (job && job.slv) || '';
      o.ready = it.ready || '';
    } else { o.h = o.t / (((r && r.src && +r.src.tph) || WCAPG[o.ln] / 24) || 1); }
    return o;
  }
  function woList(p, w) {
    const days = wDays(p, w), out = {};
    for (const ln of LINES[p]) {
      const m = new Map();
      for (const d of days) for (const it of dayItems(p, ln, d)) {
        if (!it.con) continue;
        let o = m.get(it.con); if (!o) { o = { p, ln, con: it.con, t: 0, h: 0, d0: d, d1: d, it }; m.set(it.con, o); }
        o.t += +it.t || 0; o.h += +it.h || 0; if (d > o.d1) o.d1 = d;
      }
      out[ln] = [...m.values()].map(woEnrich);
    }
    return out;
  }
  const woMat = (inf, extra) => [inf && inf.sub && esc(inf.sub), inf && inf.mat && String(inf.mat).replace(/ · /g, ', '), extra].filter(Boolean).join(', ');   // 가운뎃점 나열 대신 쉼표(글 점검)
  const woHrs = (o) => (o.p === 'cc' ? o.h : o.h || 0);
  const woAgg = (rs) => { const a = { n: rs.length, t: 0, h: 0 }; rs.forEach((o) => { a.t += o.t; a.h += woHrs(o); }); return a; };
  const woInDt = (at, sts, today) => {
    const d = at ? String(at).slice(0, 10) : '', tm = at ? String(at).slice(11, 16) : '', t = d ? `${md(d)}${tm && tm !== '00:00' ? ' ' + tm : ''}` : '';
    if (sts === 'F') return `<span class="wo-ok">입고 완료</span>${t ? ` <small>${t}</small>` : ''}`;
    if (!t) return '<span class="wo-no">납기 미기재</span>';
    return `<b${d < today ? ' class="neg"' : ''}>${t}</b> <small>${d < today ? '입고 예정 지남' : '입고 예정'}</small>`;
  };
  function woRowCC(o, today) {
    const it = o.it, inf = o.inf, bad = o.due && o.due < o.d0;
    const top = o.top ? `<b class="wo-code">${esc(o.top)}</b>` : o.topS ? `<span class="wo-code mu" title="상도 풀 코드 없음 — 줄인 색만">${esc(o.topS)}</span>` : '<span class="wo-no">상도 코드 없음</span>';
    const sub2 = [o.back && `뒷면 ${esc(o.back)}`, o.pri && `프라이머 ${esc(o.pri)}`].filter(Boolean).join(' · ');
    return `<tr class="wo-r s-${o.st}"><td class="wo-d"><div>${o.d0 === o.d1 ? dnm(o.d0) : `${dnm(o.d0)}~${md(o.d1)}`}</div><small class="${bad ? 'neg' : ''}">납기 ${o.due ? ymd(o.due) : '-'}</small></td><td class="wo-id">${esc(o.con)}</td>`
      + `<td class="wo-who"><div>${esc(o.cus || '-')}</div><small>${esc([o.dst && o.dst !== o.cus ? o.dst : '', o.man].filter(Boolean).join(' · '))}</small></td>`
      + `<td class="wo-sp"><b>${esc(it.item || (inf && inf.r && inf.r.pdtNm) || '')}</b><small>${it.thk ? `${(+it.thk).toFixed(2)} × ${n0(it.wdt)}` : ''}</small></td>`
      + `<td class="wo-n"><b>${n1(o.t)}</b>t<small>${n1(o.h)}시간</small></td>`
      + `<td class="wo-st"><span class="wo-k k-${o.st}">${esc(stNm(o))}</span><small>${woMat(inf, o.ready && `소재 준비 ${md(o.ready)}`)}</small></td>`
      + `<td class="wo-pn"><div class="wo-cl">${top}<span class="wo-in">${woInDt(o.pAt, o.pSt, today)}</span></div>${sub2 ? `<small class="wo-sub">${sub2}</small>` : ''}</td>`
      + `<td class="wo-pf">${o.fKnown ? (o.fNeed ? woInDt(o.fAt, o.fSt, today) : '<span class="mu">필요 없음</span>') : '<span class="mu">–</span>'}</td>`
      + `<td class="wo-sl">${o.slv ? `<b>${esc(o.slv)}</b>` : '<span class="mu" title="슬리브 종류는 MES 주문 상세 자료 연결 전">종류 미수신</span>'}</td></tr>`;
  }
  function woRowCG(o, today) {
    const it = o.it, inf = o.inf, dd = it.dept || it.arr || it.due, dl = it.dept ? `출항 ${ymd(it.dept)}` : it.arr ? `입항 ${ymd(it.arr)}` : it.due ? `납기 ${ymd(it.due)}` : '납기 –';
    const bad = dd && (dd < today || dd < o.d0 || it.late);
    return `<tr class="wo-r s-${o.st}"><td class="wo-d"><div>${o.d0 === o.d1 ? dnm(o.d0) : `${dnm(o.d0)}~${md(o.d1)}`}</div><small class="${bad ? 'neg' : ''}">${esc(dl)}</small></td><td class="wo-id">${esc(o.con)}</td>`
      + `<td class="wo-who"><div>${esc(o.dst || o.cus || '-')}</div><small>${esc([o.cus && o.dst ? o.cus : '', o.man].filter(Boolean).join(' · '))}</small></td>`
      + `<td class="wo-sp">${chip(it.fam, 'al')}${chip(GRN[it.grade] || it.grade)}${chip(it.cot)}${chip(it.aft)}<small>${it.thk ? `${(+it.thk).toFixed(2)} × ${n0(it.wdt)}` : ''}</small></td>`
      + `<td class="wo-n"><b>${n1(o.t)}</b>t</td>`
      + `<td class="wo-st"><span class="wo-k k-${o.st}">${esc(stNm(o))}</span><small>${woMat(inf)}</small></td></tr>`;
  }
  const WHD = { cc: ['생산일 · 납기', '계약번호-행', '고객 · 목적지 · 담당', '품명 · 두께×폭', '톤 · 시간', '소재 매치 · 상태', '도료 (상도 · 뒷면 · 프라이머)', '보호필름', '슬리브'],
    cg: ['생산일 · 출항 · 납기', '계약번호-행', '목적지 · 고객 · 담당', '강종 · 재질 · 도금량 · 후처리 · 두께×폭', '톤', '소재 매치 · 상태'] };
  const woLab = (p, html) => { let k = 0; return html.replace(/<td class="([^"]*)"/g, (m, c) => `<td class="${c}"${k++ >= 5 ? ` data-l="${esc(WHD[p][Math.min(k - 1, WHD[p].length - 1)])}"` : ''}`); };
  function woLine(p, ln, L, today) {
    const R = L.filter((o) => WOS.f === 'all' || o.st === WOS.f), a = woAgg(R);
    if (!L.length) return `<details class="wo-l" open><summary><b>${ln}</b><span>이 주 편성된 주문 없음</span></summary></details>`;
    const gs = [...new Set(R.map((o) => o.grp))].sort((x, y) => (WGORD.indexOf(x) + 1 || 99) - (WGORD.indexOf(y) + 1 || 99));
    const body = gs.map((g) => { const G = R.filter((o) => o.grp === g).sort((x, y) => x.d0.localeCompare(y.d0) || x.con.localeCompare(y.con)), ga = woAgg(G);
      return `<tr class="gh"><td colspan="${WHD[p].length}"><b>${esc(g)}</b> ${n0(G.length)}건 · ${n0(ga.t)}t</td></tr>` + G.map((o) => woLab(p, p === 'cc' ? woRowCC(o, today) : woRowCG(o, today))).join(''); }).join('');
    return `<details class="wo-l" id="wo-${ln}" open><summary><b>${ln}</b><span>${n0(R.length)}건 · ${n0(a.t)}t</span>${WOS.f !== 'all' ? `<span class="mu">${esc(WSTG.find((x) => x[0] === WOS.f)[1])}만</span>` : ''}</summary>`
      + (R.length ? `<div class="wo-tw"><table class="wo-t wo-${p}"><thead><tr>${WHD[p].map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>` : '<p class="ps-empty">이 단계 주문 없음</p>') + '</details>';
  }
  function woSum(p, LS) {
    const cell = (rs, hrs) => { const a = woAgg(rs); return a.n ? `<b>${n0(a.n)}</b>건 <span>${n0(a.t)}t</span>${hrs ? `<small>${n0(a.h)}시간 · ${(a.h / 24).toFixed(1)}일</small>` : ''}` : '<span class="mu">–</span>'; };
    const sub = (rs, k) => rs.filter((o) => o.inf && o.inf.k === k);
    const rows = Object.entries(LS).map(([ln, L]) => ({ ln, L })), all = rows.flatMap((r) => r.L);
    /* 12/6 사용자 '주간편성 니가 만든 게 맞나 · 사용자 입장': 수요일 확정 때 보는 것 = 라인별 계획 가동일 대비 소재 매치 후 작업가능일 과부족(검토 C) */
    const R9 = CAL[p] && CAL[p]() && CAL[p]().raw && CAL[p]().raw(), WD9 = R9 ? Array.from({ length: 7 }, (_, k) => addD(wFrom(R9, WOS.w), k)) : [];
    const pDays = (ln) => (!R9 ? null : WD9.filter((d) => { try { const c = R9.cell(ln, d); return p === 'cg' ? (c.cap || 0) >= 1 : !c.stop; } catch (e) { return false; } }).length);
    const rDays = (L) => woAgg(L.filter((o) => o.st === 'MT' || o.st === 'WO')).h / 24;
    const pdC = (nm, L, tot) => { const pd = tot ? rows.reduce((s, r) => s + (pDays(r.ln) || 0), 0) : pDays(nm); return pd == null ? '<td><span class="mu">–</span></td>' : `<td><b>${pd}</b>일</td>`; };
    const gapC = (nm, L, tot) => { const pd = tot ? rows.reduce((s, r) => s + (pDays(r.ln) || 0), 0) : pDays(nm); if (pd == null) return '<td><span class="mu">–</span></td>'; if (!pd) return '<td><span class="mu">정지</span></td>'; const g = rDays(L) - pd; return `<td class="${g < -0.05 ? 'neg' : ''}"><b>${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}</b>일</td>`; };
    /* 12/6 사용자 '주간 관제 라인별 생산계획으로 주간 편성': 라인별 계획 톤(주간 관제 판매재 + 자가재 = 위 흐름 띠와 같은 값) · 달력에 깐 편성 톤 */
    const WX = window.WKC && WKC.lines ? WKC.lines(WOS.w) : null, lv = (nm, tot, k) => (!WX ? null : tot ? rows.reduce((q, r) => q + ((WX.by[r.ln] || {})[k] || 0), 0) : (WX.by[nm] || {})[k] || 0);
    const plC = (nm, tot) => { const a = lv(nm, tot, 'plan'), b = lv(nm, tot, 'cal'); if (a == null) return '<td><span class="mu">–</span></td><td><span class="mu">–</span></td>'; const r = a >= 0.5 ? Math.round(b / a * 100) : null; return `<td><b>${n0(a)}</b>t</td><td class="${r != null && r < 95 ? 'neg' : ''}"><b>${n0(b)}</b>t${r != null ? `<small>${r}%</small>` : ''}</td>`; };
    const tr = (nm, L, cls = '') => `<tr class="${cls}"><th>${cls ? nm : `<a href="#wo-${nm}">${nm}</a>`}</th>${plC(nm, !!cls)}${pdC(nm, L, !!cls)}<td>${cell(L)}</td><td class="k-K0">${cell(L.filter((o) => o.st === 'K0'))}</td><td class="k-MT">${cell(L.filter((o) => o.st === 'MT'), 1)}</td>`
      + (p === 'cc' ? `<td>${cell(sub(L, '부자재 대기'))}</td><td>${cell(sub(L, '불량'))}</td><td>${cell(sub(L, '작업 대기'))}</td>` : '') + `<td class="k-WO">${cell(L.filter((o) => o.st === 'WO'), 1)}</td>${gapC(nm, L, !!cls)}</tr>`;
    return `<table class="wo-sum"><thead><tr><th>라인</th><th title="주간 관제 라인별 생산 계획(판매재) + 자가재(01 일별 가동계획) — 위 흐름 띠 '계획'과 같은 값">계획(t)</th><th title="그 주 달력에 깐 주문 톤 · 계획 대비">편성(t)</th><th title="그 주 달력에서 가동하는 날(정지 · 휴지 · 정기수리 뺌)">계획 가동일</th><th>주간 주문</th><th><button type="button" data-wof="K0" aria-pressed="${WOS.f === 'K0'}">소재 매치 전</button></th><th><button type="button" data-wof="MT" aria-pressed="${WOS.f === 'MT'}">소재 매치 후</button></th>`
      + (p === 'cc' ? '<th class="wo-sb">└ 부자재 대기</th><th class="wo-sb">└ 부자재 불량</th><th class="wo-sb">└ 부자재 준비됨</th>' : '') + `<th><button type="button" data-wof="WO" aria-pressed="${WOS.f === 'WO'}">작업지시</button></th><th title="(소재 매치 후 + 작업지시 작업시간) ÷ 24 − 계획 가동일. 부족하면 빨강">과부족(일)</th></tr></thead><tbody>${rows.map((r) => tr(r.ln, r.L)).join('')}${rows.length > 1 ? tr('계', all, 'tot') : ''}</tbody></table>`;
  }
  function woCsv(name, data) {
    const q = (v) => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const H = Object.keys(data[0] || {}), csv = [H.map(q).join(','), ...data.map((r) => H.map((h) => q(r[h])).join(','))].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  let WOALL = [];
  function drawWO() {
    const host = $('ps-wo'); if (!host) return;
    const P = plants(), today = UI.today();
    const R0 = X[P[0] || 'cg'] && CAL[P[0] || 'cg']() && CAL[P[0] || 'cg']().raw && CAL[P[0] || 'cg']().raw();
    if (!R0) { host.innerHTML = ''; return; }
    const wk = [0, 1].map((w) => { return [wFrom(R0, w), addD(wFrom(R0, w), 6)]; });   /* 12/23 주 이름 = 표(주간 관제 weeks)와 같은 주 — 달력 w0 에서 더하면 한 주 앞당겨졌음 */
    const data = {}; P.forEach((p) => { data[p] = woList(p, WOS.w); });
    WOALL = P.flatMap((p) => Object.values(data[p]).flat());
    const cnt = (k) => WOALL.filter((o) => k === 'all' || o.st === k).length;
    const tabs = `<div class="wo-bar"><div class="wo-tabs" role="tablist" aria-label="주">${wk.map((x, i) => `<button type="button" role="tab" data-wow="${i}" aria-selected="${WOS.w === i}">${i ? '다음 주' : '이번 주'} ${md(x[0])}~${md(x[1])}</button>`).join('')}</div>`
      + `<div class="wo-flt" role="group" aria-label="단계">${[['all', '전체'], ...WSTG].map(([k, nm]) => `<button type="button" data-wof="${k}" aria-pressed="${WOS.f === k}">${nm} <b>${n0(cnt(k))}</b></button>`).join('')}</div>`
      + `<button type="button" class="wo-x" data-woxl="1">⤓ 엑셀</button></div>`;
    const note = WOS.w === 0 ? '<p class="wo-note">이번 주는 지난 날이 MES 실적이라 계약별 자료가 없고, 오늘부터 편성된 주문만 나옵니다.</p>' : '';
    /* 12/1 사용자 '주간 관제 → 편성 → … 순서로 총점검': 맨 위 = 라인별 요약(주간 주문 · 소재 매치 전 · 매치 후(작업가능일) · 작업지시)만, 라인별 주문서(214건 · 창 16장)는 편성 달력 아래(#ps-wo2)로 — 달력이 17번째 창에서야 보이던 것 */
    const body = P.map((p) => `<div class="wo-p"><h3>${p === 'cg' ? '도금' : '컬러'}</h3>${woSum(p, data[p])}</div>`).join('');
    const body2 = P.map((p) => `<div class="wo-p"><h3>${p === 'cg' ? '도금' : '컬러'}</h3>${LINES[p].map((ln) => woLine(p, ln, data[p][ln] || [], today)).join('')}</div>`).join('');
    host.innerHTML = tabs + note + '<div class="wkt-host"><p class="wkt-note">주간 표를 받는 중</p></div>';   /* 12/6 사용자 '세 개 전부 똑같은 거잖아 — 주간인데 왜 다 다른 걸': 라인별 편성 가능 여부 = 주간 관제 · 대상재 편성과 같은 표(ui/wkchain.js) */
    if (window.WKC) WKC.redraw(); void body;
    const h2 = $('ps-wo2'); if (h2) { h2.innerHTML = WOALL.length ? body2 : ''; $('ps-wol').hidden = !WOALL.length; }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#ps-wo button, #ps-wo2 button'); if (!b) return;
    if (b.dataset.wow != null) { WOS.w = +b.dataset.wow; drawWO(); if (window.WKC) WKC.redraw(); return; }
    if (b.dataset.wof != null) { WOS.f = WOS.f === b.dataset.wof ? 'all' : b.dataset.wof; drawWO(); return; }
    if (b.dataset.woxl) {
      const rows = WOALL.filter((o) => WOS.f === 'all' || o.st === WOS.f).map((o) => { const C = o.p === 'cc', it = o.it; return Object.assign({ 공장: C ? '컬러' : '도금', 라인: o.ln, 생산일: o.d0, '계약번호-행': o.con, 판매그룹: o.grp, 고객사: o.cus, 목적지: o.dst, 담당: o.man, 품명: C ? it.item || '' : [it.fam, it.grade, it.cot, it.aft].filter(Boolean).join(' '), 두께: it.thk || '', 폭: it.wdt || '', '톤': +o.t.toFixed(1), 납기: o.due || '', 단계: stNm(o), '소재 상황': o.inf ? o.inf.mat || '' : '' },
        C ? { 상도: o.top || o.topS, 뒷면: o.back, 프라이머: o.pri, '도료 입고': o.pAt ? String(o.pAt).slice(0, 16) : '납기 미기재', '보호필름 입고': !o.fKnown ? '' : o.fNeed ? (o.fAt ? String(o.fAt).slice(0, 16) : '납기 미기재') : '필요 없음', 슬리브: o.slv || '종류 미수신' } : {}); });
      if (rows.length) woCsv(`주간대상주문_${WOS.w ? '다음주' : '이번주'}_${UI.today()}.csv`, rows);
    }
  });
  function drawOrd() {
    const c = $('ps-woc'); if (!c) return;
    if (!ORD || !window.CTORD || !CTORD.init) { c.hidden = true; return; }
    try { CTORD.init(ORD); c.hidden = false; drawWO(); } catch (e) { console.error(e); c.hidden = true; }
  }
  function drawAll() {
    drawOrd();
    const P = plants(); if (!P.length) return;
    if (!P.some((p) => LINES[p].includes(line))) line = LINES[P[0]].find((l) => lineSum(P[0], l).n) || LINES[P[0]][0];
    $('ps-cgc').hidden = !P.includes('cg'); $('ps-ccc').hidden = !P.includes('cc');
    P.forEach((p) => { drawCal(p); drawDay(p); }); drawLine(); chgChip(); syncFrame();
  }

  // ───────── 아래 '작업 순서 수정' = 작업 순서 화면(week_seq.html) 그대로(iframe, 높이 = 화면 높이 · 안에서 넘김: 날짜 머리줄 고정이 그대로 동작). 머리·메뉴·공장/방식 고르기·라인 요약 칸(위와 같은 내용)은 숨기고, 라인은 위 선택을 따라감
  const FR = $('ps-frame');
  const FCSS = `#shell, header.topbar, .topbar, nav, aside, .side, .sidebar, footer.foot, #ui-ctl, #ui-scope-note, #ui-stale, #v2-flag, .docmeta, #ws-plant, #ws-mode, #ws-kpis, .ws-hint { display: none !important; }
html, body { background: transparent !important; min-height: 0 !important; height: auto !important; }
body { margin: 0 !important; padding: 0 !important; display: block !important; }
main.wrap { margin: 0 !important; padding: 0 !important; max-width: none !important; width: auto !important; }
#ws-main .card { box-shadow: none; }
/* 11/17 검토(회의 규칙 9 '보기 전용, 수정은 작업 순서 화면'): 저장·확정·버전·↑↓·+휴지·✕·넣기·끌어 옮기기 숨김 */
.ws-act, .pl-i button, #ws-ck, #ws-main.cmp table.ws td.ac, #ws-main.cmp table.ws td.hd { display: none !important; }
#ws-main:not(.cmp) table.ws colgroup col:first-child, #ws-main:not(.cmp) table.ws colgroup col:last-child { width: 0 !important; }
#ws-main:not(.cmp) table.ws td.hd, #ws-main:not(.cmp) table.ws td.ac { visibility: hidden; padding: 0 !important; font-size: 0 !important; overflow: hidden; }
table.ws input, table.ws select { pointer-events: none !important; border-color: transparent !important; background: transparent !important; }
table.ws tr[draggable], .pl-i { cursor: default !important; }`;
  let frReady = false;
  function fitFrame() { if (!FR) return; FR.style.height = Math.max(640, innerHeight - 96) + 'px'; }
  addEventListener('resize', fitFrame);
  function frameLoaded() {
    const d = FR.contentDocument; if (!d) return;
    const st = d.createElement('style'); st.textContent = FCSS; d.head.appendChild(st);
    d.addEventListener('dragstart', (e) => e.preventDefault(), true);   // 보기 전용: 끌어 옮기기 막음
    frReady = true; syncFrame(); fitFrame();
  }
  let syncT = null;
  function syncFrame() {
    if (!line || !FR) return;   // 12/1: 작업 순서 iframe 은 뺌(작업 순서 화면으로 링크)
    const p = LINES.cg.includes(line) ? 'cg' : 'cc';
    if (!FR.getAttribute('src')) { FR.onload = frameLoaded; FR.src = `week_seq.html${location.search}#${p}`; return; }
    if (!frReady) return;
    const w = FR.contentWindow, d = FR.contentDocument;
    if (!/cc/.test(w.location.hash) !== (p === 'cg')) w.location.hash = p;
    clearTimeout(syncT); let k = 0;
    const pick = () => {
      if ((/cc/.test(w.location.hash) ? 'cc' : 'cg') !== p) {            // 아래에 저장 안 한 수정이 있어 공장 바꾸기를 취소함 → 위도 아래 라인으로 되돌림
        const cur = d.querySelector('#ws-kpis .ws-k[aria-pressed="true"]'); if (cur) line = cur.dataset.l; return; }
      const b = d.querySelector(`#ws-kpis .ws-k[data-l="${line}"]`);
      if (b) { if (b.getAttribute('aria-pressed') !== 'true') b.click(); fitFrame(); return; }
      if (++k < 60) syncT = setTimeout(pick, 250); };
    pick();
  }


  /* 11/26 지휘 방 넘김 ①(협의표 8.13 바뀐 생산일 마케팅 통보 · 10.15 변경일 · 사유 공유): 갱신마다 이전 판과 비교한 생산 예정일 · 라인 변경(published/sche_changes, tools/sche_changes.py).
     판매그룹으로 먼저 묶고(접음) 묶음 안은 순연이 큰 것부터. 사유는 공유 저장이 풀린 뒤 */
  let CHG = null;
  function drawChg() {
    const box = $('ps-chgc'); if (!box) return;
    const E0 = (CHG && CHG.events) || [], sc = window.UI && UI.scope ? UI.scope() : 'all';
    const E = E0.filter((e) => sc === 'all' || (sc === 'C') === (e[1] === 'cc'));
    if (!E0.length) return;
    const dd = (e) => (e[3] === 'sche' && e[4] && e[5] ? Math.round((Date.parse(e[5]) - Date.parse(e[4])) / 864e5) : 0);
    const cnt = (L) => ({ n: L.length, late: L.filter((e) => dd(e) > 0).length, early: L.filter((e) => dd(e) < 0).length, ln: L.filter((e) => e[3] === 'line').length, t: L.reduce((a, e) => a + (+e[8] || 0), 0) });
    const G = new Map(); E.forEach((e) => { const g = ({ 도금판매: '도금국내', 자동차강판판매: '자동차', 컬러건재판매: '컬러건재' })[e[7]] || e[7] || '그룹 미상'; if (!G.has(g)) G.set(g, []); G.get(g).push(e); });
    const at = E0.reduce((a, e) => (e[0] > a ? e[0] : a), ''), T = cnt(E);
    const val = (e, i) => (e[3] === 'line' ? esc(e[i] || '-') : e[i] ? dnm(e[i]) : '-');
    const row = (e) => { const d = dd(e); return `<tr><td>${md(e[0].slice(0, 10))} ${e[0].slice(11, 16)}</td><td>${e[1] === 'cc' ? '컬러' : '도금'}</td><td class="nw">${esc(e[2])}</td><td>${esc(e[6] || '-')}</td><td>${e[3] === 'line' ? '라인' : '생산일'}</td><td>${val(e, 4)}</td><td><b>${val(e, 5)}</b></td><td class="num">${d > 0 ? `<b class="neg">+${d}일</b>` : d < 0 ? `${d}일` : '-'}</td><td class="num">${n0(e[8])}</td><td>${esc(e[9] || '-')}</td></tr>`; };
    const HD = '<thead><tr><th>바뀐 때</th><th>공장</th><th>계약번호-행</th><th>라인</th><th>구분</th><th>전</th><th>후</th><th class="num" title="+ 순연 · − 선행">차이</th><th class="num">톤</th><th>담당</th></tr></thead>';
    const groups = [...G.entries()].sort((a, b) => b[1].length - a[1].length).map(([g, L]) => { const c = cnt(L);
      L.sort((a, b) => dd(b) - dd(a) || String(b[0]).localeCompare(String(a[0])));
      return `<details class="chg-g"><summary><span class="gn">${esc(g)}</span><span>${n0(c.n)}건 · ${n0(c.t)}t</span><span>순연 <b class="${c.late ? 'neg' : ''}">${n0(c.late)}</b></span><span>선행 <b>${n0(c.early)}</b></span><span>라인 바뀜 <b>${n0(c.ln)}</b></span></summary><div class="scroll"><table class="t chg-t">${HD}<tbody>${L.map(row).join('')}</tbody></table></div></details>`; }).join('');
    box.innerHTML = `<section class="card"><button type="button" class="chg-x" aria-label="닫기" title="닫기">×</button><h2>생산일 변경 내역 <small>마지막 변경 ${at ? md(at.slice(0, 10)) + ' ' + at.slice(11, 16) : '-'}</small></h2>`
      + `<div class="chg-k"><span>바뀜 <b>${n0(T.n)}</b>건</span><span>순연 <b class="${T.late ? 'neg' : ''}">${n0(T.late)}</b>건</span><span>선행 <b>${n0(T.early)}</b>건</span><span>라인 바뀜 <b>${n0(T.ln)}</b>건</span><span>${n0(T.t)}t</span></div>`
      + (E.length ? groups : '<p class="ps-empty">이 범위에 바뀐 것 없음</p>') + '</section>';
    box.querySelector('.chg-x').onclick = () => box.close();
    CHG.T = T; chgChip();
  }
  function chgChip() {                                               // 상태 띠의 단추(화면 길이를 늘리지 않게 내용은 대화 상자)
    const bar = $('ps-line'), box = $('ps-chgc'); if (!bar || !box || !CHG || !CHG.T) return;
    const old = bar.querySelector('.chg-b'); if (old) old.remove();
    const T = CHG.T, b = document.createElement('button'); b.type = 'button'; b.className = 'chg-b'; b.title = '갱신마다 이전 판과 비교한 생산일 · 라인 변경(판매그룹별 · 엑셀)';
    b.innerHTML = `생산일 변경 <b>${n0(T.n)}건</b> · 순연 <b class="${T.late ? 'neg' : ''}">${n0(T.late)}</b> ›`;
    b.onclick = () => { if (box.showModal) box.showModal(); else box.setAttribute('open', ''); };
    bar.appendChild(b);
  }
  async function unlock(pw) {
    try {
      PW = pw; CCM = null; CCJ = null;
      for (const p of ['cg', 'cc']) {
        const env = await GP.latest(`week_seq_${p}.enc.json`); if (!env) throw new Error('자료 없음');
        const D = await GP.decryptJSON(env, PW), J = {}; D.jobs.forEach((x) => { J[x.id] = x; });
        X[p] = { D, R: D.rules, J, L: {}, ver: null };
      }
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      await Promise.all(['cg', 'cc'].map(async (p) => { const sv = await lastSaved(p); X[p].ver = sv; useSaved(p, sv); }));
      await Promise.all([window.CGCAL && CGCAL.load(pw), window.CCCAL && CCCAL.load(pw), loadOrd().then((D) => { ORD = D; }), loadPlan(pw)].map((x) => Promise.resolve(x).catch(() => null)));   // 캘린더 = 생산 일정 화면과 같은 자료 · 주문진도 = 주문진도 화면과 같은 자료
      $('ps-lock').hidden = true; $('ps-main').hidden = false;
      drawAll();
      GP.latest('sche_changes.enc.json').then((e) => (e ? GP.decryptJSON(e, PW) : null)).then((D) => { CHG = D; drawChg(); }).catch(() => null);
    } catch (e) {
      $('ps-main').hidden = true; $('ps-lock').hidden = false; $('ps-form').hidden = false;
      $('ps-msg').textContent = pw ? (/자료 없음/.test(e.message) ? '게시 자료가 없습니다(다음 포털 갱신 시 생성)' : '암호가 맞지 않습니다') : '';
      document.querySelector('#ps-lock h2').textContent = '분석 암호';
    }
  }
  if (window.UI && UI.onScope) UI.onScope(() => { if (X.cg) { drawChg(); drawAll(); } });
  $('ps-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('ps-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (window.WKC) WKC.mount('ps', () => WOS.w, () => { try { if ($('ps-wo') && $('ps-wo').innerHTML) drawWO(); } catch (e) { /* 무시 */ } });   /* 12/6: 생산 편성 흐름 띠 */
  if (s) unlock(s); else { $('ps-form').hidden = false; document.querySelector('#ps-lock h2').textContent = '분석 암호'; }
})();
