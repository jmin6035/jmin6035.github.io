/* 12/8 사용자 '계약번호-행번을 주면 바로 재시뮬레이션 — 마케팅 · 작업지시 담당 요청을 한 양식으로, 소재 현황까지'
   요청 한 줄 = 계약번호-행번 · 요청(생산 · 당김 · 다음 달로 · 보류 · 소재 대기 · 취소 · 지시 나감 · 순서) · 희망 시기 · 톤 · 사유 · 요청 부서
   받는 곳: published/pan_req.enc.json(메일 회신 · 마케팅 주문진도현황을 바꾼 것, tools/pan_req.py) + 이 화면에서 붙여넣은 요청(공유 저장 'pan-req')
   엔진: PANRQ.eng(con) → dg.js layOn 의 주문 목록에서 빼기(ex) 또는 생산 가능 시작일(ready) · 마감(need) · 생산 달(m)을 바꿈
   window.PANRQ = { set, eng, key, html, parse } */
(function () {
  let SEED = [], on = true, view = { open: false, txt: '', prev: null, ok: {}, cl: {}, dn: {} };
  const LK = 'pan-req', ORD = ['소재 대기', '보류', '취소', '다음 달로', '생산', '당김', '지시 나감', '순서'];
  const PRI = { '소재 대기': 7, '보류': 6, '취소': 6, '다음 달로': 5, '당김': 4, '생산': 3, '지시 나감': 2, '순서': 1 };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = (v) => Math.round(v || 0).toLocaleString('ko-KR'), md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const local = () => { try { return JSON.parse(localStorage.getItem(LK) || '[]') || []; } catch (e) { return []; } };
  const all = () => SEED.concat(local());
  /* 계약번호-행번마다 효력 요청 1개: 사이트에서 넣은 것이 메일보다 뒤(최신), 같은 때면 무거운 요청(소재 대기 > 보류 > 다음 달로 > 생산) */
  const eff = () => { const M = {}; for (const x of all()) { const o = M[x.con]; if (!o || (x.at || '') > (o.at || '') || ((x.at || '') === (o.at || '') && PRI[x.k] > PRI[o.k])) M[x.con] = x; } return M; };
  const lastDay = (m) => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`; };
  function eng(con) {
    if (!on || !con) return null; const x = eff()[con]; if (!x) return null;
    if (x.k === '보류' || x.k === '취소' || x.k === '소재 대기') return { ex: true };
    if (x.k === '다음 달로' && x.from) return { m: x.from.slice(0, 7), ready: x.from };
    if ((x.k === '생산' || x.k === '당김') && (x.from || x.to)) { const o = { must: true }; if (x.from) { o.ready = x.from; o.m = x.from.slice(0, 7); } if (x.to) o.need = x.to; if (!o.m && x.to) o.m = x.to.slice(0, 7); return o; }
    return null;
  }
  /* 03 작업 순서 날 고정을 이 요청이 바꾸는가: 빼기 · 다음 달로는 바꿈, 생산 · 당김은 03 날이 희망 시기 밖일 때만 */
  function beats03(con, d03) { const x = on && eff()[con]; if (!x) return false; if (['보류', '취소', '소재 대기', '다음 달로'].includes(x.k)) return true; if (x.k === '생산' || x.k === '당김') return !!d03 && ((x.to && d03 > x.to) || (x.from && d03 < x.from)); return false; }
  /* 붙여넣기 해석: 줄마다 계약번호-행번(PG…-행번 또는 계약 · 행번 칸), 요청 낱말, 희망 시기(m/d · M월 1차/2차 · M월), 톤(nnnt) */
  function parse(txt, y0) {
    const out = [], bad = [], Y = y0 || '2026';
    for (const ln of String(txt || '').split(/\r?\n/)) {
      const s = ln.trim(); if (!s) continue;
      let m = /(P[A-Z0-9]{11})\s*[-\t ]\s*(\d{3})\b/.exec(s); if (!m) { if (/PG/.test(s)) bad.push(s); continue; }
      const con = `${m[1]}-${m[2]}`, rest = s.replace(m[0], ' ');
      const k = /취소/.test(rest) ? '취소' : /보류|미요청|생산\s*안/.test(rest) ? '보류' : /소재|입고\s*지연|재공/.test(rest) ? '소재 대기' : /다음\s*달|익월/.test(rest) || (/(\d{1,2})월\s*생산\s*요청/.test(rest) && !/말/.test(rest)) ? '다음 달로' : /당김|앞당|긴급|당겨/.test(rest) ? '당김' : '생산';
      const yy = (mo) => (+mo < 6 && +Y.slice(2) ? String(+Y + 1) : Y);
      let from = null, to = null, q;
      if ((q = /(\d{1,2})\s*월\s*([12])\s*차/.exec(rest))) { const mm = `${yy(q[1])}-${String(q[1]).padStart(2, '0')}`; from = q[2] === '1' ? `${mm}-01` : `${mm}-16`; to = q[2] === '1' ? `${mm}-15` : lastDay(mm); }
      else if ((q = /(\d{1,2})\s*월\s*말/.exec(rest))) { const mm = `${yy(q[1])}-${String(q[1]).padStart(2, '0')}`; from = `${mm}-16`; to = lastDay(mm); }
      else if ((q = /(\d{4})-(\d{2})-(\d{2})/.exec(rest)) || (q = /(?:^|\D)(\d{1,2})\s*[/.]\s*(\d{1,2})(?:\D|$)/.exec(rest)) || (q = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(rest))) { const d = q.length === 4 ? `${q[1]}-${q[2]}-${q[3]}` : `${yy(q[1])}-${String(q[1]).padStart(2, '0')}-${String(q[2]).padStart(2, '0')}`; to = d; }
      else if ((q = /(\d{1,2})\s*월/.exec(rest))) { const mm = `${yy(q[1])}-${String(q[1]).padStart(2, '0')}`; from = `${mm}-01`; to = k === '다음 달로' ? null : lastDay(mm); }
      if (k === '다음 달로' && !from) { from = to ? to : null; to = null; }
      const tq = /(\d[\d,.]*)\s*(?:t|톤)\b/i.exec(rest);
      out.push({ con, k, from, to, t: tq ? +tq[1].replace(/,/g, '') : null, why: rest.replace(/\s+/g, ' ').trim().slice(0, 80), by: '', at: '', src: '화면 붙여넣기' });
    }
    return { rows: out, bad };
  }
  const placed = (A, con) => { const r = []; if (!A) return r; for (const k in A.out) for (const y of A.out[k].got) if (y.it.con === con) r.push([k.split('|')[1], k.split('|')[0], y.t]); return r.sort(); };
  const ptx = (P) => { if (!P.length) return ''; const t = P.reduce((q, x) => q + x[2], 0), d0 = P[0][0], d1 = P[P.length - 1][0]; return `${md(d0)}${d1 !== d0 ? `~${md(d1)}` : ''} ${P[0][1]} ${f0(t)}t`; };
  const matTx = (c) => { if (!c) return '주문진도에 없음'; const a = [c.st || '']; if (c.stage && !/입고 완료|생산/.test(c.st || '')) a.push(c.stage); if (c.entT > 0.5) a.push(`입고 ${f0(c.entT)}t`); if (c.prodT > 0.5) a.push(`생산 ${f0(c.prodT)}t`); if (c.eta && !/입고 완료|생산/.test(c.st || '')) a.push(`입고 예정 ${md(c.eta)}`); return a.filter(Boolean).join(' · '); };
  /* 요청 기간 안 그 강종 가동 날(달력) — 늦은 까닭을 날로 보여 줌 */
  const famDays = (PL, fam, from, to) => { const D = []; for (const k in PL || {}) for (const x of PL[k] || []) { const g = x.sts ? 'STS' : x.g; if (g === fam && x.t > 0 && (!from || x.d >= from) && (!to || x.d <= to)) D.push(x.d); } return [...new Set(D)].sort(); };
  let PLc = null, TD = '', FIX = new Set();
  function judge(x, P, c) {
    const t = P.reduce((q, y) => q + y[2], 0), first = P.length ? P[0][0] : null, last = P.length ? P[P.length - 1][0] : null;
    if (x.k === '보류' || x.k === '취소' || x.k === '소재 대기') return t < 0.5 ? ['ok', '뺌'] : ['bad', `아직 ${f0(t)}t 편성됨`];
    if (x.k === '다음 달로') return !x.from ? ['wn', '달을 못 읽음'] : t < 0.5 ? ['wn', '다음 달 3달 안에 미편성'] : first < x.from ? ['bad', `${md(first)}에 편성됨`] : ['ok', `${md(first)}부터`];
    if (x.k === '생산' || x.k === '당김') {
      const fam = c && c.fam, FD = fam ? famDays(PLc, fam, x.from && x.from > TD ? x.from : TD, x.to || null) : [], nFix = FD.filter((d) => FIX.has(d)).length, cap = fam ? (FD.length ? ` · ${md(FD[0])}~${md(FD[FD.length - 1])} ${fam} 날 ${FD.length}일${nFix ? `(그중 ${nFix}일 03 작업지시로 고정)` : ''}` : ` · ${fam} 가동 날 없음`) : '';
      if (t < 0.5) { const have = c ? (c.entT || 0) - (c.prodT || 0) : 0, need = c ? Math.max(0, (c.ordT || 0) - (c.prodT || 0)) : 0; return c && /미발주/.test(c.st || '') ? ['bad', '소재 미발주'] : c && have < Math.min(need, x.t || need) * 0.95 && !/입고 완료/.test(c.st || '') ? ['bad', '소재 없음'] : ['bad', '미편성', cap.replace(/^ · /, '')]; }
      if (x.to && last > x.to) return ['bad', `요청 ${md(x.to)}보다 늦음(${md(last)})`, cap.replace(/^ · /, ''), fam, FD.length];
      if (x.from && first < x.from) return ['wn', `요청보다 이름(${md(first)})`];
      return ['ok', '요청대로'];
    }
    return ['', x.k === '지시 나감' ? '03 작업지시에 있음' : '03 작업 순서 규칙'];
  }
  function html(ctx) {
    const { A, A0, COP, today } = ctx; PLc = ctx.PL || null; TD = today || ''; FIX = new Set(ctx.fix || []); const E = eff(), L = Object.values(E), C = COP || {};
    const rows = L.map((x) => { const P = placed(A, x.con), P0 = placed(A0, x.con), c = C[x.con], j = judge(x, P, c); return { x, P, P0, c, j }; });
    const nBad = rows.filter((r) => r.j[0] === 'bad').length, nAll = all().length, nLoc = local().length;
    const win = (x) => (x.from && x.to ? `${md(x.from)}~${md(x.to)}` : x.to ? `${md(x.to)}까지` : x.from ? `${md(x.from)}부터` : '');
    window.__rq = { rows: rows.map((r) => ({ con: r.x.con, k: r.x.k, from: r.x.from, to: r.x.to, j: r.j, t: r.P.reduce((q, y) => q + y[2], 0), P: r.P })), on };
    const tSum = (a) => a.reduce((q, r) => q + (r.x.t || (r.c ? Math.max(0, (r.c.ordT || 0) - (r.c.prodT || 0)) : 0)), 0);
    const trs = (a) => `<table class="t rqt"><thead><tr><th>계약번호-행번</th><th>희망 시기</th><th>사유 · 요청 부서</th><th>요청 전 계획</th><th>지금 계획</th><th>소재 현황</th><th>판정</th></tr></thead><tbody>${a.map((r) => `<tr><td class="rqc">${esc(r.x.con)}</td><td>${win(r.x)}${r.x.t ? `<small>${f0(r.x.t)}t</small>` : ''}</td><td class="rqw">${esc(r.x.why)}<small>${esc(r.x.by)}${r.x.at ? ` · ${md(r.x.at)}` : ''}</small></td><td>${ptx(r.P0) || '–'}</td><td>${ptx(r.P) || '–'}</td><td class="rqm">${esc(matTx(r.c))}</td><td class="rqj j-${r.j[0]}">${esc(r.j[1])}${r.j[2] ? `<small>${esc(r.j[2])}</small>` : ''}</td></tr>`).join('')}</tbody></table>`;
    /* 못 맞춘 요청 → 사유 묶음: 소재 · 그 강종 날이 03 작업지시로 고정 · 그 강종 날 부족 */
    const bads = rows.filter((r) => r.j[0] === 'bad'), CL = {};
    for (const r of bads) { const fam = r.c && r.c.fam, mat = /소재/.test(r.j[1]); let key, ty; if (mat || !fam) { key = 'mat'; ty = 'mat'; } else { const FD = famDays(PLc, fam, r.x.from && r.x.from > TD ? r.x.from : TD, r.x.to || null), nf = FD.filter((d) => FIX.has(d)).length; ty = FD.length && nf * 2 >= FD.length ? 'fix' : 'cap'; key = `${ty}|${fam}|${ty === 'cap' ? `${r.x.from || ''}|${r.x.to || ''}` : ''}`; } (CL[key] = CL[key] || { ty, fam, rows: [] }).rows.push(r); }
    const CM = (TD || '2026-12-01').slice(0, 7), DN = new Date(+CM.slice(0, 4), +CM.slice(5, 7), 0).getDate(), DS = Array.from({ length: DN }, (_, i) => `${CM}-${String(i + 1).padStart(2, '0')}`);
    const strip = (fam, from, to) => { const lines = ['1CGL', '2CGL'].filter((l) => (PLc[`${CM}|${l}`] || []).some((x) => (x.sts ? 'STS' : x.g) === fam)); return lines.map((l) => { const B = {}; for (const x of PLc[`${CM}|${l}`] || []) B[x.d] = x; const a = from && from > TD ? from : TD, b = to || DS[DS.length - 1]; return `<div class="rqs"><b>${l}</b><div class="rqd">${DS.map((d) => { const x = B[d] || {}, g = x.sts ? 'STS' : x.g || '', inW = d >= a && d <= b; return `<i class="${g === fam ? 'f' : g ? 'o' : 'n'}${FIX.has(d) ? ' x' : ''}${d < TD ? ' p' : ''}${inW ? ' w' : ''}" title="${md(d)} ${g}${x.ev ? ` ${x.ev}` : ''}${FIX.has(d) ? ' · 03 작업지시 고정' : ''}">${+d.slice(8)}${x.ev ? '<em>M/C</em>' : ''}</i>`; }).join('')}</div></div>`; }).join(''); };
    const cards = Object.entries(CL).sort((p, q) => tSum(q[1].rows) - tSum(p[1].rows)).map(([key, v], ci) => {
      const t = tSum(v.rows), op = view.cl[key], to = v.rows.map((r) => r.x.to).filter(Boolean).sort().pop(), from = v.rows.map((r) => r.x.from).filter(Boolean).sort()[0];
      let ttl, why, act;
      if (v.ty === 'mat') { ttl = `소재가 없어 편성 못 함 ${v.rows.length}건 · ${f0(t)}t`; why = `미발주 ${v.rows.filter((r) => /미발주/.test(r.j[1])).length}건 · 입고 전 ${v.rows.filter((r) => !/미발주/.test(r.j[1])).length}건`; act = ['mat', '소재 탭에서 발주 · 입고 보기']; }
      else { const FD = famDays(PLc, v.fam, from && from > TD ? from : TD, to || null), nf = FD.filter((d) => FIX.has(d)).length, Dt = (PLc[`${CM}|1CGL`] || []).concat(PLc[`${CM}|2CGL`] || []).filter((x) => FD.includes(x.d) && (x.sts ? 'STS' : x.g) === v.fam), avg = Dt.length ? Dt.reduce((q, x) => q + x.t, 0) / Dt.length : 0;
        const toMin = v.rows.map((r) => r.x.to).filter(Boolean).sort()[0]; ttl = v.ty === 'fix' && toMin !== to ? `희망 ${md(toMin)}~${md(to)}까지 ${v.fam} 요청 ${v.rows.length}건 · ${f0(t)}t 못 맞춤` : `${from ? `${md(from)}~` : ''}${md(to)}까지 ${v.fam} 요청 ${v.rows.length}건 · ${f0(t)}t 못 맞춤`;
        if (v.ty === 'fix') { why = `기간 안 ${v.fam} 날 ${FD.length}일 중 ${nf}일이 03 작업지시로 이미 고정 — 이 요청을 넣으려면 03 지시대기 순서를 바꿔야 함`; act = ['chk', '03 작업 순서 대조 보기']; }
        else { const need = avg ? t / avg : 0; why = FD.length ? `기간 안 ${v.fam} 날 ${FD.length}일(${md(FD[0])}~${md(FD[FD.length - 1])}) — 요청만 ${v.fam} 약 ${need.toFixed(1)}일치(하루 약 ${f0(avg)}t), 그 날들은 다른 주문으로도 차 있음 → ${v.fam} 날을 늘리거나(M/C 당김) 요청을 나눠야 함` : `기간 안 ${v.fam} 가동 날 없음 → 가동 달력에 ${v.fam} 넣어야 함`; act = ['cal', `가동 달력에서 ${v.fam} 날 보기`]; } }
      return `<article class="rqk"><div class="rqh"><b>${ttl}</b><span>${esc(why)}</span></div>${v.ty !== 'mat' ? strip(v.fam, from, to) : ''}<div class="rqa"><button type="button" class="x0" data-goto="${act[0]}|">${act[1]} →</button><button type="button" class="x0" data-rqcl="${esc(key)}" aria-expanded="${!!op}">${op ? '줄 접기' : `계약번호-행번 ${v.rows.length}줄 보기`}</button></div>${op ? trs(v.rows) : ''}</article>`; }).join('');
    const DONE = [['12월에서 뺌', (r) => ['소재 대기', '보류', '취소'].includes(r.x.k) && r.j[0] === 'ok'], ['다음 달로 옮김', (r) => r.x.k === '다음 달로' && r.j[0] !== 'bad'], ['요청대로 편성', (r) => (r.x.k === '생산' || r.x.k === '당김') && r.j[0] !== 'bad'], ['03 작업지시 · 순서', (r) => r.x.k === '지시 나감' || r.x.k === '순서']];
    const done = DONE.map(([nm, fn]) => [nm, rows.filter(fn)]).filter(([, a]) => a.length);
    const tiles = `<div class="rqt3"><div class="rqtile bad"><span>못 맞춘 요청</span><b>${nBad}건 · ${f0(tSum(bads))}t</b><small>${Object.keys(CL).length}가지 사유, 아래</small></div>${done.map(([nm, a]) => `<button type="button" class="rqtile" data-rqdn="${nm}" aria-expanded="${!!view.dn[nm]}"><span>${nm}</span><b>${a.length}건 · ${f0(tSum(a))}t</b><small>${view.dn[nm] ? '줄 접기' : '줄 보기'}</small></button>`).join('')}</div>`;
    const tileNote = `<p class="rqnote">칸마다 계약번호-행번 하나씩 들어가고 겹치지 않음 — 다섯 칸 합 ${rows.length}건(받은 요청 ${L.length}건). 12월에서 뺌 = 소재 대기 · 보류 · 취소, 다음 달로 옮김 = '1월 생산요청'처럼 다음 달로 넘긴 것</p>`;
    const dnOpen = done.filter(([nm]) => view.dn[nm]).map(([nm, a]) => `<h3 class="rqh3">${nm} ${a.length}건</h3>${trs(a)}`).join('');
    const pv = view.prev ? `<div class="rqpv"><p><b>${view.prev.rows.length}줄 읽음</b>${view.prev.bad.length ? ` · 계약번호-행번 못 읽은 줄 ${view.prev.bad.length}` : ''} — 저장하면 바로 다시 편성</p><table class="t rqpt"><thead><tr><th>계약번호-행번</th><th>요청</th><th>희망 시기</th><th>톤</th><th>사유</th></tr></thead><tbody>${view.prev.rows.map((x) => `<tr><td>${esc(x.con)}</td><td>${x.k}</td><td>${win(x)}</td><td>${x.t ? f0(x.t) : ''}</td><td>${esc(x.why)}</td></tr>`).join('')}</tbody></table><p><button type="button" class="pri" data-rqs="1">저장 · 다시 편성</button> <input id="rq-by" placeholder="요청 부서(예: 도금수출그룹)" aria-label="요청 부서"> <button type="button" class="x0" data-rqx="1">취소</button></p></div>` : '';
    return `<section class="pn rqv" id="rqv"><header><h2>생산 요청 <small class="mo">${L.length}건 · 문제 ${nBad}</small></h2><span class="u">계약번호-행번마다 마지막 요청 하나, 지금 계획 = 요청 반영 후 판생 엔진 결과, 소재 = 주문진도(사내 PC 2시간마다)</span></header>
      <div class="rqbar"><button type="button" class="${on ? 'pri' : 'x0'}" data-rqon="1" aria-pressed="${on}">요청 반영 ${on ? '켜짐' : '꺼짐'}</button><button type="button" class="x0" data-rqin="1" aria-expanded="${view.open}">요청 붙여넣기</button><span class="u">받은 요청 ${nAll}줄(메일 · 주문진도현황 ${nAll - nLoc} · 이 화면 ${nLoc})</span>${nLoc ? '<button type="button" class="x0" data-rqclr="1">이 화면에서 넣은 요청 지우기</button>' : ''}</div>
      ${view.open ? `<div class="rqin"><p class="u">엑셀 · 메일 표를 그대로 붙여 넣기. 줄마다 계약번호-행번과 요청 낱말(생산 · 당김 · 다음 달로 · 보류 · 소재 대기 · 취소), 희망 시기(12/20 · 12월 2차 · 1월), 톤(300t)</p><textarea id="rq-txt" rows="6" aria-label="요청 붙여넣기">${esc(view.txt)}</textarea><p><button type="button" class="pri" data-rqp="1">읽기</button></p>${pv}</div>` : ''}
      ${tiles}${tileNote}${dnOpen}${cards ? `<h3 class="rqh3">못 맞춘 요청 — 사유별</h3>${cards}` : '<p class="rqok">받은 요청이 모두 계획에 맞게 편성됨</p>'}</section>`;
  }
  const keyS = () => JSON.stringify([on, SEED.length, local()]);
  let redraw = null, saver = null;
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-rqon],[data-rqin],[data-rqp],[data-rqs],[data-rqx],[data-rqclr],[data-rqok],[data-rqcl],[data-rqdn]'); if (!t) return; if (t.dataset.rqcl) view.cl[t.dataset.rqcl] = !view.cl[t.dataset.rqcl]; if (t.dataset.rqdn) view.dn[t.dataset.rqdn] = !view.dn[t.dataset.rqdn]; if (t.dataset.rqok) view.ok[t.dataset.rqok] = !view.ok[t.dataset.rqok];
    const ta = document.getElementById('rq-txt'); if (ta) view.txt = ta.value;
    if (t.dataset.rqon) on = !on;
    if (t.dataset.rqin) view.open = !view.open;
    if (t.dataset.rqp) view.prev = parse(view.txt);
    if (t.dataset.rqx) view.prev = null;
    if (t.dataset.rqs && view.prev) { const by = (document.getElementById('rq-by') || {}).value || '', at = new Date().toISOString().slice(0, 16).replace('T', ' '); const L2 = local().concat(view.prev.rows.map((x) => ({ ...x, by, at }))); if (saver) saver(LK, L2); else try { localStorage.setItem(LK, JSON.stringify(L2)); } catch (x) { /* 무시 */ } view.prev = null; view.txt = ''; view.open = false; }
    if (t.dataset.rqclr) { if (saver) saver(LK, []); else try { localStorage.setItem(LK, '[]'); } catch (x) { /* 무시 */ } }
    if (redraw) redraw();
  });
  window.PANRQ = { set(d) { SEED = (d && d.rows) || []; }, eng, beats03, key: keyS, html, parse, has: () => SEED.length > 0 || local().length > 0, set redraw(f) { redraw = f; }, set saver(f) { saver = f; } };
})();
