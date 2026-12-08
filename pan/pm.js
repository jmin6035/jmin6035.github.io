/* 판생 '생산 · 소재' 탭(12/7 사용자 확정): 반순 칸마다 생산 톤 · 재고 · 입고 예정 · 발주 필요, 칸을 누르면 재고 공급사 · 입고일 · 발주처 선택지.
   자료: 판생 배치 결과(주문 · 계획분 날짜 · 소재 입고일) + 주문진도 용도 코드(window.__USG) + 소재 발주 실적(window.__FHPO, 공급사 · 비율)
         + published/pan_prodmat.enc.json(엑셀 세부판매계획 줄 구조 · 용도별 두께 실적 비율, gadong-plan/tools/pan_prodmat.py).
   발주 마감 = 그 반순 첫 생산일 2일 전 입고: 포스코 FH 5주 전 주 · 포스코 STS 8주 · 수입 FH(연산강철 · 국풍) 차차월 7일 입고 → 10~20일 발주 · 고객사 사급 STS 5일 */
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = (v) => (v == null || Math.abs(v) < 0.5 ? '' : Math.round(v).toLocaleString('ko-KR'));
  let PM = null, last = null;
  const ST = { g: '도금국내', sel: null, open: {}, so: {} };
  const D = (s) => new Date(s + 'T00:00:00Z'), ymd = (d) => d.toISOString().slice(0, 10), addD = (s, n) => ymd(new Date(D(s) - 0 + n * 864e5)), md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  const bsOf = (s) => Math.min(6, Math.floor((+s.slice(8, 10) - 1) / 5) + 1);
  const nextM = (m, n) => { const y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + n; return `${y + Math.floor(mo / 12)}-${String((mo % 12) + 1).padStart(2, '0')}`; };
  const SUPN = (c) => (/^P/.test(c) ? '포스코' : ['V3', '8C', 'V4'].includes(c) ? '연산강철' : c === 'DX' ? '국풍' : /^Y/.test(c) ? '고객사 사급' : c === '8A' ? 'ZHONGPU' : null);
  const MAT = { AL: 'H', AZ: 'F', MAC: 'F', STS: 'N' }, GPN = { 도금국내: '도금국내', 도금수출: '도금수출', 자동차: '자동차강판' };
  const ugrp = (u) => { u = u || ''; return /^GE/.test(u) ? '가전' : /^GC/.test(u) ? '건재' : u === 'GZ1' ? '컬러소재' : u === 'GM2' ? '페일캔' : /^GA/.test(u) ? '자동차' : '기타'; };
  const bandk = (t) => (t < 0.5 ? '~0.5' : t < 0.8 ? '0.5~0.8' : t < 1.2 ? '0.8~1.2' : '1.2~');
  /* 소재 발주 실적 → 그룹 · 소재별 공급사 비율, 포트별 공급사, 주문별 공급사 */
  let FPC = null;
  const fp = () => { const F = window.__FHPO; if (!F) return null; if (FPC && FPC.src === F) return FPC; const own = {}; for (const [k, l] of Object.entries(F.ord || {})) for (const po of l) own[po] = k;
    const shr = {}, port = {}, con = {}; for (const [po, v] of Object.entries(F.po || {})) { if (!own[po]) continue; const [, mg, sc] = own[po].split('|'), n = SUPN(sc), t = v[1] || 0;
      if (n) { const a = shr[`${v[2]}|${mg}`] = shr[`${v[2]}|${mg}`] || {}; a[n] = (a[n] || 0) + t; if (v[2] === '도금수출' && v[3]) { const b = port[v[3]] = port[v[3]] || {}; b[n] = (b[n] || 0) + t; } }
      if (v[0]) { const c = con[v[0]] = con[v[0]] || {}; c[sc] = (c[sc] || 0) + t; } }
    FPC = { src: F, shr, port, con }; return FPC; };
  const norm = (d) => { const s = Object.values(d).reduce((q, x) => q + x, 0) || 1, o = {}; for (const [k, x] of Object.entries(d)) if (x / s >= 0.01) o[k] = x / s; return Object.keys(o).length ? o : { 포스코: 1 }; };
  const sups = (x) => { const C = fp(); if (!C) return { 포스코: 1 }; if (x.ps && x.ps.length === 1 && C.port[x.ps[0]]) return norm(C.port[x.ps[0]]); return norm(C.shr[`${GPN[x.g]}|${MAT[x.f]}`] || {}); };
  const supOf = (con) => { const C = fp(), d = C && C.con[con]; if (!d) return '미상'; const k = Object.entries(d).sort((a, b) => b[1] - a[1])[0][0]; return SUPN(k) || '기타'; };
  /* 발주 마감(입고 필요일 nd 기준) */
  const odate = (n, f, nd) => { if (n === '고객사 사급') { const d = addD(nd, -5); return [md(d), d]; }
    if (n === '포스코') { let d = addD(nd, f === 'STS' ? -56 : -35); const w = (D(d).getUTCDay() + 6) % 7; d = addD(d, -w); return [`${md(d)} 주`, d]; }
    let y = +nd.slice(0, 4), m = +nd.slice(5, 7); if (+nd.slice(8, 10) < 7) m -= 1; m -= 2; while (m < 1) { m += 12; y -= 1; } const d = `${y}-${String(m).padStart(2, '0')}-20`; return [`${m}/10~20`, d]; };
  const options = (x, firstProd, today) => { const nd = addD(firstProd, -2); return Object.entries(x.S).sort((a, b) => b[1] - a[1]).map(([n, sh]) => { const [txt, d] = odate(n, x.f, nd); return { n, txt, d, ok: d >= today, sh, nd }; }); };
  /* 배치 결과 → 항목(주문 · 계획분) */
  const itemsOf = (A, M3) => { const O = [], P = []; for (const k in A.out) { const d = k.split('|')[1]; for (const y of A.out[k].got) { const it = y.it; if (!(y.t > 0.01) || !M3.includes(it.m)) continue; const z = { d, t: y.t, con: it.con, grp: it.grp, fam: it.fam, dst: it.dst, m: it.m, eta: it.eta || '', thk: it.thk }; (it.k === 'o' ? O : P).push(z); } } return { O, P }; };
  function cells(x, IT, M3, today, famRest) {
    if (x.sc !== 'ok' || !x.f) return null;
    const ok = (p) => p.grp === x.g && p.fam === x.f && (!x.ps || x.ps.includes(p.dst));
    const C = Array.from({ length: 18 }, () => ({ t: 0, stk: {}, eta: {}, need: 0, nd: null }));
    const at = (d) => { const i = M3.indexOf(d.slice(0, 7)); return i < 0 ? null : C[i * 6 + bsOf(d) - 1]; };
    const U = window.__USG || {};
    for (const p of IT.O) { if (!ok(p)) continue; if (x.ug && ugrp(U[p.con]) !== x.ug) continue; const c = at(p.d); if (!c) continue; c.t += p.t;
      if (!p.eta) { c.need += p.t; if (!c.nd || p.d < c.nd) c.nd = p.d; } else if (p.eta <= today) { const s = supOf(p.con); c.stk[s] = (c.stk[s] || 0) + p.t; } else { const k = `${p.eta}|${supOf(p.con)}`; c.eta[k] = (c.eta[k] || 0) + p.t; } }
    let P = IT.P.filter(ok).map((p) => ({ ...p }));
    if (x.ug) { const sh = (PM.band || {})[`${x.f}|${x.ug}`] || {}, m1 = M3[1], j1 = P.filter((p) => p.m === m1), o2 = P.filter((p) => p.m !== m1);
      const rest = Math.max(0, (x.sal[1] || 0) - IT.O.filter((p) => ok(p) && p.m === m1 && ugrp(U[p.con]) === x.ug).reduce((q, p) => q + p.t, 0));
      for (const p of j1) p.t *= sh[bandk(p.thk || 0)] || 0; const tot = j1.reduce((q, p) => q + p.t, 0); if (tot > 0) for (const p of j1) p.t *= rest / tot;
      const r = famRest[x.f] ? rest / famRest[x.f] : 0; for (const p of o2) p.t *= r; P = j1.concat(o2); }
    for (const p of P) { if (!(p.t > 0.05)) continue; const c = at(p.d); if (!c) continue; c.t += p.t; c.need += p.t; if (!c.nd || p.d < c.nd) c.nd = p.d; }
    return C;
  }
  function html(A, today, cm) {
    last = { A, today, cm };
    if (!PM) return '<section class="pn sm7v"><p class="u">생산 · 소재 자료를 받는 중</p></section>';
    const M3 = [cm, nextM(cm, 1), nextM(cm, 2)], IT = itemsOf(A, M3), cb = bsOf(today);
    const VIEWS = [['도금국내', '도금판매그룹'], ['도금수출', '도금수출그룹'], ['자동차', '자동차강판판매'], ['전체', '세부판매계획 전체']];
    const R = PM.rows.map((x) => (x.k === 'sec' ? x : { ...x, S: sups(x) }));
    const famRest = {}; for (const x of R) if (x.g === '도금국내' && x.k === 'sum' && x.f && famRest[x.f] == null) famRest[x.f] = Math.max(0, (x.sal[1] || 0) - IT.O.filter((p) => p.grp === '도금국내' && p.fam === x.f && p.m === M3[1]).reduce((q, p) => q + p.t, 0));
    let V = ST.g === '전체' ? R : R.filter((x) => x.g === ST.g && x.k !== 'sec');
    const FAMN = new Set(['MAC', 'A Z', 'AZ', '일반 AL', 'ALCOSTA', 'AL', 'AL-STS', '고온내변색 AL', 'SUPER AL', 'ALCOSTA 계', 'ALCOSTA 직판 계']), isFam = (x) => x.k === 'sum' && FAMN.has(String(x.l).trim());
    if (ST.g !== '전체') { const out = []; let buf = [], lastF = null; for (const x of V) { if (isFam(x)) { if (!buf.length && lastF === x.f) continue; out.push(x, ...buf); buf = []; lastF = x.f; } else buf.push(x); } V = out.concat(buf); }   /* 12/8 사용자 '뭐가 어디에 속해 있는지 구분이 안 간다' — 엑셀은 계가 아래, 그룹 화면은 강종 머리를 위로 */
    const lvOf = (x) => (x.k === 'sec' ? '' : isFam(x) ? 'L1' : x.k === 'port' ? 'L3' : 'L2');
    let famN = 0;
    const act = ST.g === '전체', COLS = [];
    for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) if (!(k === 0 && j + 1 < cb)) COLS.push([k, j]);
    const TW = 1468, wl = act ? 120 : 150, wa = act ? 54 : 0, wm = 78, ws = 58, wc = (TW - wl - wa - wm - 2 * ws) / COLS.length, pc = (v) => `${((100 * v) / TW).toFixed(3)}%`;
    const CEL = V.map((x) => (x.k === 'sec' ? null : cells(x, IT, M3, today, famRest)));
    const mLab = (k) => `${+M3[k].slice(5, 7)}월`;
    window.__pm = { g: ST.g, V, CEL, M3, today, COLS };
    if (ST.sel) setTimeout(() => place(), 0);   /* 관문 P75 가 다시 셈 */
    let rows = ''; const NC = (act ? 3 : 2) + 2 + COLS.length;
    const PC = {}; { let rk = null; for (const x of V) { if (x.hp) rk = `${x.g}|${x.f}|${x.l}`; else if (x.k === 'port' && rk) PC[rk] = (PC[rk] || 0) + 1; else if (x.k !== 'port') rk = null; } }
    /* 12/8 검수 1520 '수출 1,924px · 전체 3,806px — 창 2장 넘음': 세 달 모든 반순에 생산이 없는 줄(강종 머리 · 구간 제목 빼고)은 접어 둠, 머리 단추로 폄(docs/60 ⑩ 예외 먼저) */
    let nZ = 0; const zHide = (x, i) => !ST.zo && x.k !== 'sec' && lvOf(x) !== 'L1' && (CEL[i] ? CEL[i].every((c) => c.t < 0.5) : true);
    const nZall = V.filter((x, i) => x.k !== 'sec' && lvOf(x) !== 'L1' && (CEL[i] ? CEL[i].every((c) => c.t < 0.5) : true) && !(x.k === 'port')).length;
    let curS = null, prevT = null; const SN = {}; { let sc = null; for (const x of V) { if (x.k === 'sec') sc = x.l; else if (lvOf(x) !== 'L1' && x.k !== 'port' && sc) SN[sc] = (SN[sc] || 0) + 1; } }
    let curR = null;   /* 12/8 검수 '수출 화면 5.4장' — 포트 줄은 접어 두고 지역 줄을 누르면 폄 */
    V.forEach((x, i) => {
      if (x.k !== 'port') curR = x.hp ? `${x.g}|${x.f}|${x.l}` : null;
      if (x.k === 'port' && !(curR && ST.open[curR])) return;
      if (x.k === 'sec') { curS = x.l; const n = SN[x.l] || 0; rows += `<tr class="sm7sec"><th colspan="${NC}">${esc(x.l)}${n ? `<button type="button" class="sm7o sm7so" data-pms="${esc(x.l)}" aria-expanded="${!!ST.so[x.l]}">${ST.so[x.l] ? '▾ 접기' : `▸ 용도 · 지역 줄 ${n}개 펴기`}</button>` : ''}</th></tr>`; prevT = null; return; }
      if (act && lvOf(x) !== 'L1' && !ST.so[curS]) return;   /* 12/8 검수 1520 길이: 전체 화면은 강종 줄만 펴고 구간마다 펴기 */
      if (zHide(x, i)) { nZ++; return; }
      { const sig = CEL[i] ? CEL[i].map((c) => Math.round(c.t)).join(',') + '|' + x.sal.join(',') : null; if (sig && x.k === 'sum' && sig === prevT && !ST.zo) { nZ++; return; } prevT = sig; }   /* 바로 위 줄과 숫자가 모두 같은 계 줄(엑셀 계 · 직판 계)은 접음(docs/60 ⑨ 중복) */
      const C = CEL[i], lv = lvOf(x); if (lv === 'L1') famN++; let h = `<th class="sm7h">${lv === 'L3' ? '<span class="sm7tr">└</span>' : ''}${esc(x.l)}${x.hp && PC[`${x.g}|${x.f}|${x.l}`] ? `<button type="button" class="sm7o" data-pmo="${esc(`${x.g}|${x.f}|${x.l}`)}" aria-expanded="${!!ST.open[`${x.g}|${x.f}|${x.l}`]}">${ST.open[`${x.g}|${x.f}|${x.l}`] ? '▾' : '▸'} 포트 ${PC[`${x.g}|${x.f}|${x.l}`]}</button>` : ''}</th>${act ? `<td class="sm7a">${f0(x.act)}</td>` : ''}<td class="sm7m">${esc(x.mat).replace('(', '<br>(')}</td>`;
      if (!C) { const n0 = COLS.filter(([k]) => k === 0).length, nm1 = COLS.filter(([k]) => k === 1).length; h += `<td class="sm7s">${f0(x.sal[0])}</td><td class="sm7q" colspan="${n0}">${esc(x.note || '용도 구분 불가')}</td><td class="sm7s">${f0(x.sal[1])}</td><td class="sm7q" colspan="${nm1}">${esc(x.note || '용도 구분 불가')}</td><td class="sm7q sm70" colspan="${COLS.length - n0 - nm1}">${esc(x.note || '용도 구분 불가')}</td>`; rows += `<tr class="sm7-${x.k} sm7${lv} sm7f${famN % 2}">${h}</tr>`; return; }
      let pk = -1;
      for (const [k, j] of COLS) {
        if (k !== pk && k < 2) h += `<td class="sm7s">${f0(x.sal[k])}</td>`; pk = k;
        const c = C[k * 6 + j], b0 = k === 2 && j === 0 ? ' sm70' : '';
        if (c.t < 0.5) { h += `<td class="sm7z${b0}"></td>`; continue; }
        const fd = `${M3[k]}-${String(j * 5 + 1).padStart(2, '0')}`, stk = Object.values(c.stk).reduce((q, v) => q + v, 0), et = Object.values(c.eta).reduce((q, v) => q + v, 0), late = Object.entries(c.eta).reduce((q, [e, v]) => q + (e.split('|')[0] > fd ? v : 0), 0);
        const w = (v) => Math.max(0, (100 * v) / c.t).toFixed(1);
        let ln = '';
        if (stk >= 0.5) ln += `<div class="sm7k sm7G">재고 ${f0(stk)}</div>`;
        if (et >= 0.5) ln += `<div class="sm7k ${late >= 0.5 ? 'sm7R' : 'sm7Y'}">입고 ${f0(et)}</div>`;
        if (c.need >= 0.5) { const op = options(x, c.nd, today), okn = op.filter((o) => o.ok), st = !okn.length ? 'sm7late' : okn.some((o) => o.d < addD(today, 14)) ? 'sm7warn' : 'sm7go';
          ln += `<div class="sm7k sm7O ${st}">발주 ${f0(c.need)}</div>${okn.length > 1 ? `<div class="sm7k sm7ch">${okn.length}곳 중 선택</div>` : ''}`; }
        const sel = ST.sel && ST.sel.g === ST.g && ST.sel.i === i && ST.sel.k === k && ST.sel.j === j ? ' sm7sel' : '';
        h += `<td class="sm7c${sel}${b0}" data-pm="${i}|${k}|${j}" tabindex="0" title="누르면 아래 상세"><div class="sm7n">${f0(c.t)}</div><div class="sm7b"><i class="sm7G" style="width:${w(stk)}%"></i><i class="sm7Y" style="width:${w(et - late)}%"></i><i class="sm7R" style="width:${w(late)}%"></i><i class="sm7O" style="width:${w(c.need)}%"></i></div>${ln}</td>`;
      }
      rows += `<tr class="sm7-${x.k} sm7${lv} sm7f${famN % 2}">${h}</tr>`;
    });
    const hd = (k) => COLS.filter(([kk]) => kk === k).map(([, j]) => `<th class="${k === 2 && j === 0 ? 'sm70' : ''}">${j + 1}<br><span>${j * 5 + 1}~${j === 5 ? '말' : j * 5 + 5}</span></th>`).join('');
    const nK = (k) => COLS.filter(([kk]) => kk === k).length;
    const head = `<tr><th rowspan="2" class="sm7h">구분</th>${act ? '<th rowspan="2" class="sm7a">11월<br>실적</th>' : ''}<th rowspan="2">소재</th><th colspan="${nK(0) + 1}" class="sm7M">${mLab(0)} 반순</th><th colspan="${nK(1) + 1}" class="sm7M">${mLab(1)} 반순</th><th colspan="${nK(2)}" class="sm7M sm70">${mLab(2)} 반순</th></tr><tr><th class="sm7s">판매</th>${hd(0)}<th class="sm7s">판매</th>${hd(1)}${hd(2)}</tr>`;
    const colg = `<colgroup><col style="width:${pc(wl)}">${act ? `<col style="width:${pc(wa)}">` : ''}<col style="width:${pc(wm)}"><col style="width:${pc(ws)}">${`<col style="width:${pc(wc)}">`.repeat(nK(0))}<col style="width:${pc(ws)}">${`<col style="width:${pc(wc)}">`.repeat(nK(1) + nK(2))}</colgroup>`;
    let pan = '';
    if (ST.sel && ST.sel.g === ST.g && V[ST.sel.i] && CEL[ST.sel.i]) {
      const { i, k, j } = ST.sel, x = V[i], c = CEL[i][k * 6 + j], fd = `${M3[k]}-${String(j * 5 + 1).padStart(2, '0')}`, end = j === 5 ? '말일' : j * 5 + 5;
      const stk = Object.entries(c.stk).sort((a, b) => b[1] - a[1]).map(([n, t]) => `<tr><td>${esc(n)}</td><td class="sm7N">${f0(t)}t</td></tr>`).join('') || '<tr><td colspan="2" class="sm7q">없음</td></tr>';
      const eta = Object.entries(c.eta).sort().map(([kk, t]) => { const [e, n] = kk.split('|'), lt = e > fd; return `<tr class="${lt ? 'sm7bad' : ''}"><td>${md(e)}</td><td>${esc(n)}</td><td class="sm7N">${f0(t)}t</td><td>${lt ? '생산 뒤 입고' : '생산 전 입고'}</td></tr>`; }).join('') || '<tr><td colspan="4" class="sm7q">없음</td></tr>';
      const op = c.need >= 0.5 ? options(x, c.nd, today).map((o) => `<tr class="${o.ok ? '' : 'sm7bad'}"><td><b>${esc(o.n)}</b></td><td>${o.txt}</td><td>${o.ok ? '○ 가능' : '✕ 마감 넘김'}</td><td>${md(o.nd)}까지 입고</td><td class="sm7N">${f0(c.need)}t</td><td>${Math.round(o.sh * 100)}%</td></tr>`).join('') : '<tr><td colspan="6" class="sm7q">발주 필요 없음</td></tr>';
      pan = `<div class="sm7d sm7pop" role="dialog"><h3>${esc(x.l)} (${esc(x.f)}) · ${mLab(k)} ${j + 1}반순(${j * 5 + 1}~${end}일) 생산 ${f0(c.t)}t<button type="button" class="x0" data-pmx="1">닫기</button></h3>
        <div class="sm7g"><div><h4>재고 ${f0(Object.values(c.stk).reduce((q, v) => q + v, 0)) || 0}t</h4><table class="sm7dt"><tr><th>공급사</th><th>톤</th></tr>${stk}</table></div>
        <div><h4>입고 예정 ${f0(Object.values(c.eta).reduce((q, v) => q + v, 0)) || 0}t</h4><table class="sm7dt"><tr><th>입고일</th><th>공급사</th><th>톤</th><th></th></tr>${eta}</table></div>
        <div><h4>발주 필요 ${f0(c.need) || 0}t — 발주처 선택</h4><table class="sm7dt"><tr><th>발주처</th><th>발주 마감</th><th>가능</th><th>조건</th><th>톤</th><th>지난 발주 비율</th></tr>${op}</table></div></div></div>`;
    }
    return `<section class="pn sm7v" id="pmv"><nav class="btn sm7tab" role="tablist" aria-label="그룹">${VIEWS.map(([g, n]) => `<button type="button" role="tab" class="${ST.g === g ? 'pri' : 'x0'}" data-pmg="${g}" aria-selected="${ST.g === g}">${n}</button>`).join('')}${nZall || nZ ? `<button type="button" class="x0 sm7zt" data-pmz="1" aria-expanded="${!!ST.zo}">${ST.zo ? `생산 없는 줄 · 같은 계 줄 접기` : `생산 없는 줄 · 같은 계 줄 ${nZ}개 펴기`}</button>` : ''}</nav>
      <table class="sm7t">${colg}<thead>${head}</thead><tbody>${rows}</tbody></table>
      <div class="sm7l"><span>칸 = 생산 톤</span><span><i style="background:#3f8f55"></i>재고(입고됨)</span><span><i style="background:#b9c6bc"></i>입고 예정</span><span><i style="background:#d3543a"></i>입고가 생산보다 늦음</span><span><i style="background:#e39a2d"></i>발주 필요(<b class="sm7w2">마감 2주 안</b> · <b class="sm7w3">마감 넘김</b> · <b class="sm7w4">2곳 중 선택</b> = 발주처 둘 다 마감 안 넘김)</span><span>칸을 누르면 아래 상세</span></div>
      ${pan}<p class="sm7f">발주 마감 = 그 반순 첫 생산일 2일 전 입고 기준 · 포스코 FH 5주 · 포스코 STS 8주 · 연산강철 · 국풍(수입 FH) 차차월 7일 입고 → 10~20일 발주 · 고객사 사급 STS 5일 · 발주처 = 그 줄에 지난 발주 실적이 있는 곳 · 공급사 = 주문에 묶인 소재 발주의 공급사 · 국내 용도 줄의 주문 없는 톤 = 강종 계획분을 9~11월 용도별 두께 실적으로 나눔</p></section>`;
  }
  const place = () => { const sec = document.getElementById('pmv'), pop = sec && sec.querySelector('.sm7pop'), td = sec && sec.querySelector('td.sm7sel'); if (!pop || !td) return;
    const S = sec.getBoundingClientRect(), T = td.getBoundingClientRect(), w = pop.offsetWidth; let left = T.left - S.left + T.width / 2 - w / 2; left = Math.max(8, Math.min(left, S.width - w - 8));
    pop.style.left = `${left}px`; pop.style.top = `${T.bottom - S.top + 4}px`; };   /* 12/8 사용자 '칸 누르면 바로 뜨게 — 맨 밑으로 내리지 말고' */
  const redraw = () => { const el = document.getElementById('pmv'); if (!el || !last) return; const t = document.createElement('div'); t.innerHTML = html(last.A, last.today, last.cm); el.replaceWith(t.firstElementChild); place(); };
  document.addEventListener('click', (e) => { const o = e.target.closest('[data-pmo]'); if (o) { const k = o.dataset.pmo; ST.open[k] = !ST.open[k]; ST.sel = null; redraw(); return; } const g = e.target.closest('[data-pmg]'); if (g) { ST.g = g.dataset.pmg; ST.sel = null; redraw(); return; }
    { const so = e.target.closest('[data-pms]'); if (so) { ST.so[so.dataset.pms] = !ST.so[so.dataset.pms]; ST.sel = null; redraw(); return; } }
    if (e.target.closest('[data-pmz]')) { ST.zo = !ST.zo; ST.sel = null; redraw(); return; }
    if (e.target.closest('[data-pmx]')) { ST.sel = null; redraw(); return; }
    const c = e.target.closest('td[data-pm]'); if (c) { const [i, k, j] = c.dataset.pm.split('|').map(Number); if (ST.sel && ST.sel.g === ST.g && ST.sel.i === i && ST.sel.k === k && ST.sel.j === j) ST.sel = null; else ST.sel = { g: ST.g, i, k, j }; redraw(); const p = document.querySelector('.sm7pop'); if (p) p.scrollIntoView({ block: 'nearest' }); return; }
    if (ST.sel && !e.target.closest('.sm7pop') && e.target.closest('#pmv')) { ST.sel = null; redraw(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ST.sel) { ST.sel = null; redraw(); return; } if (e.key === 'Enter' && e.target.matches && e.target.matches('td[data-pm]')) e.target.click(); });
  window.PANPM = { set: (r) => { PM = r; }, html, has: () => !!PM };
})();
