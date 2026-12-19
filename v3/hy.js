/* 02 현황 3판(12/14 사용자 '편성 화면만 빼고 저렇게 구현해' — 시안 m8 이달 · m18 다음 달 · m17 그룹별)
   숫자는 옛 화면과 같은 자료 · 같은 식(새 정의 없음):
   · 현황(이달 · 다음 달) = 옛 hy.js 와 같음 — suju.enc.json 의 hy(tools/suju_build.py hyeonhwang)
       주문 = hy[p].sales act ÷ plan · 생산 = hy[p].prod(실적 ÷ 판생 계획, 옅은 막대 = 실적 + 남은 계획, 이달 예상 = est 100톤 단위 바깥 반올림)
       소재 입고 = 01 소재와 같은 계산(ProcCalc: 실입고 + 입고 예정 + 미발주, 옛 hy.js nwLoad 그대로) · 못 받으면 hy[p].mat
       출하 = hy[p].ship · 재고 = hy[p].stockMat / stockPdt / stockAll(now · end · cap, % = ÷ 상한)
       작업 가능 주문 = 03 주간 편성 라인별 작업가능일(CTORD.lineDays, 옛 hy.js wdLoad 그대로) · 못 받으면 hy[p].cover
       다음 달 = hy.months[i]: 주문 · 생산 월 계획 · 소재(mat: 입고 예정 · 발주 지연 · 추가 발주 · 부족 시작일 · 월초 재고로 채우는 비율) · 제품 · 총 재고 월말
       다음 달 제품 · 총 재고 '월초' = 바로 앞 달의 월말 예상(이달 = hy[p].stockX.end, 그다음 달 = months[i-1][p].stockX.end — 소재 재고 beg 와 같은 이음)
   · 그룹별 = 옛 suju.js dashV2 · matrixV2(새 양식) 와 같음 — suju.enc.json groups · gdaily(UI.grpMon) · wh(whMes: 창고 = hy 소재 + 제품)
       위 4칸 = '전체 합계(자가재 제외)' 줄: 확정(그룹별 기준선까지) ÷ 기준선 · 생산 실적 ÷ 월 계획 · 출하 실적 ÷ 월 계획 · 창고 재고 ÷ 상한
   빨강 = 옛 화면에 있던 기준만: 상한 넘는 재고 · 7일치 미만(작업 가능 주문) · 주문 부족(기준선 − 확정 > 0) · 확정률 90% 미만 · 안전재고 미만 · 재고 일수 상한 초과
         · 발주 지연 · 부족 시작 · 월초 재고로 10% 미만(시안 m18) */
(function () {
  'use strict';
  const { n0, sg, pc, W, esc, bar } = V3;
  const PS = ['G', 'C'], PK = { G: 'dg', C: 'cc' }, PN = { G: '도금', C: '컬러' };
  const r100 = (x, f = Math.round) => n0(f(x / 100) * 100);   // 이달 예상 범위는 바깥으로(옛 hy.js 와 같음)
  const SN = (n) => ({ 'GALVALUME(AZ)': 'AZ', 'PosMAC1.5': 'MAC1.5', 'PosMAC3.0': 'MAC3.0', 'ALUMINIUM': 'AL', 'F/H(GI/GL용)': 'F/H GI·GL', 'F/H(AL용)': 'F/H AL', 'F/H(Ti용)': 'F/H Ti' }[n] || n);
  const ORD = ['도금수출', '도금국내', '도금판매', '자동차', '자동차강판', '컬러수출', '가전내수', '컬러건재', '수요개발', '컬러공장'];
  const GO = ['도금수출', '도금국내', '자동차', '자가재', '건재수출', '가전수출', '가전내수', '주문재', '계획재', '수요개발'];
  const md = (d) => (d ? `${+String(d).slice(5, 7)}/${+String(d).slice(8, 10)}` : '');
  /* 선 · 표식 이름(12/15 사용자 '저 기준선이 뭐고 저게 넘치고 — 한눈에 느껴지나'): 범례 대신 막대 바로 위 · 아래 줄에 이름과 값.
     mk([[x%, 글, 붙는 쪽 'l'(선에서 오른쪽으로) | 'r'(선에서 왼쪽으로) | 'c', class], …]) — 자리는 fixMk 가 실제 폭으로 잡음(칸 밖이면 안으로, 겹치면 다음 줄) */
  const mk = (it, cls) => { const L = it.filter((z) => z && z[0] != null && isFinite(z[0]) && z[1]); return L.length ? `<div class="mk${cls ? ' ' + cls : ''}">${L.map(([x, t, a, c]) => `<span data-x="${Math.max(0, Math.min(100, x))}" data-a="${a || 'c'}"${c ? ` class="${c}"` : ''}>${t}</span>`).join('')}</div>` : ''; };
  function fixMk() {
    document.querySelectorAll('#ct-main .mk').forEach((m) => {
      const Wd = m.clientWidth; if (!Wd) return; const rows = [];
      for (let k = 0; k < m.children.length; k++) {
        const s = m.children[k], sp = s.querySelector('.sp');
        if (sp && s.offsetWidth > Wd) {   // 칸이 좁으면 ' · ' 에서 두 줄로(같은 자리)
          const t = s.cloneNode(false); t.innerHTML = s.innerHTML.split(sp.outerHTML)[1]; s.innerHTML = s.innerHTML.split(sp.outerHTML)[0]; s.after(t);
        }
        const w = s.offsetWidth, x = +s.dataset.x / 100 * Wd, a = s.dataset.a;
        let l = a === 'l' ? x + 5 : a === 'r' ? x - 5 - w : x - w / 2; if (!m.classList.contains('lf')) l = Math.max(0, Math.min(Wd - w, l));   // lf = 왼쪽 빈 칸(이름 칸 머리)으로 넘어가도 됨
        let r = 0; while ((rows[r] || []).some(([p, q]) => l < q + 4 && l + w + 4 > p)) r++;
        (rows[r] = rows[r] || []).push([l, l + w]); s.style.left = `${l}px`; s.style.top = `${r * 17}px`;
      }
      m.style.height = `${Math.max(1, rows.length) * 17}px`;
    });
  }
  window.addEventListener('resize', fixMk);
  // 점선(오늘까지 목표) 이름: 목표 톤 · 실적과의 차이 — 목표 = 계획 × 경과일 비율(점선 자리와 같은 값)
  const tkL = (a, plan, td) => `오늘까지 목표 <b>${n0(plan * td)}</b>톤<i class="sp"> · </i>대비 <b>${sg(a - plan * td)}</b>`;

  V3.frame({ page: 'hy', title: '현황' });
  let LD = null, WD = null, NW = null, MI = 0, TAB = 0, PV = '전일';
  { const h = location.hash; TAB = /grp/.test(h) ? 1 : /flow/.test(h) ? 2 : 0; const m = h.match(/m(\d)/); if (m) MI = +m[1]; else { try { MI = +sessionStorage.getItem('hy-mi') || 0; } catch (e) { /* 무시 */ } } }
  const setHash = () => { try { history.replaceState(null, '', `#${['hy', 'grp', 'flow'][TAB]}${MI ? '-m' + MI : ''}`); sessionStorage.setItem('hy-mi', MI); } catch (e) { /* 무시 */ } };
  V3.on('mi', (i) => { MI = i; setHash(); render(); });
  V3.on('tab', (i) => { TAB = i; setHash(); render(); });

  /* ── 이달 칸 ── */
  const d1 = (v) => (v && v.d1 != null && v.d1 !== 0 ? `${PV} <b>${sg(v.d1)}</b>` : '');
  // 그룹 · 라인 작은 막대(옛 hy.js sub 와 같은 순서 · 같은 %). 머리줄 = 점선 이름(오늘까지 목표) · 숫자 칸 기준
  //   점선 있는 칸(생산 라인 · 출하 그룹) 숫자 = 오늘까지 목표 대비 톤 차이(실적 − 계획 × 경과일 비율), 없는 칸(주문) = 판매계획 대비 %
  function sub(p, L, td, hx) {
    if (!L || L.length < 2) return '';
    const oi = (g) => { const i = ORD.findIndex((k) => String(g).startsWith(k)); return i < 0 ? 99 : i; };
    L = [...L].sort((a, b) => (/CGL|CCL/.test(a.g) && /CGL|CCL/.test(b.g) ? String(a.g).localeCompare(b.g) : oi(a.g) - oi(b.g)));
    const hd = `<div class="hr"><span></span>${td != null ? `${mk([[td * 100, '오늘까지 목표', 'r']], 'lf')}<span class="hx">${hx}</span>` : `<span class="hx w">${hx}</span>`}</div>`;
    return `<div class="s">${hd}${L.map((x) => { const q = pc(x.act, x.plan), df = td != null && x.plan ? x.act - x.plan * td : null;
      return `<div title="${esc(x.g)} 실적 ${n0(x.act)} / 계획 ${n0(x.plan)}톤${q == null ? '' : ` · ${q}%`}${df == null ? '' : ` · 오늘까지 목표 ${n0(x.plan * td)}톤`}"><span class="n">${esc(x.g)}</span>${bar({ p: PK[p], size: 'sm', fill: x.plan ? x.act / x.plan * 100 : 0, tk: td != null ? td * 100 : null })}<span class="x">${td != null ? (df == null ? '–' : sg(df)) : (q == null ? '–' : q + '%')}</span></div>`; }).join('')}</div>`;
  }
  // 진도 칸: 큰 숫자(톤 · 무엇의 %) · 위 줄(점선 · 예상 이름) · 막대 · 아래 줄(실선 · 막대 끝 이름, 차이, 전일) · 오른쪽 그룹 막대
  function prog(p, o) {
    const sb = sub(p, o.grp, o.td, o.hx);
    return `<div class="c${sb ? '' : ' one'} ${PK[p]}-col" data-pl="${PN[p]}"><div><div class="top1"><span class="v">${n0(o.a)}<small>톤</small></span><span class="p"><small class="pb">${o.pb}의 </small>${o.pct == null ? '–' : o.pct}<small>%</small></span></div>
${mk(o.up || [])}${bar(Object.assign({ p: PK[p] }, o.bar))}${mk([...(o.dn || []), o.d1 ? [0, o.d1, 'l'] : null], 'dn')}</div>${sb}</div>`;
  }
  const naCell = (p, t) => `<div class="c na ${PK[p]}-col" data-pl="${PN[p]}">${esc(t || '자료 없음')}</div>`;
  // 주문: 막대 끝 = 판매계획 · 빈 몫 = 판매계획 대비 차이
  function sales(p, v, now) {
    const a = v.act || 0, pl = v.plan || 0, f = pl ? a / pl * 100 : 0;
    return prog(p, { a, pb: '판매계획', pct: pc(a, pl), d1: now ? d1(v) : '', bar: { fill: f }, grp: v.grp, hx: '판매계획 대비',
      dn: [[100, `${v.note ? `판매계획(${esc(v.note)})` : '판매계획'} <b>${n0(pl)}</b>톤`, 'r'], pl ? [Math.min(f, 100), `대비 <b>${sg(a - pl)}</b>톤`, 'l'] : null] });
  }
  function prod(p, v, td) {
    const a = v.act || 0, rem = v.rem || 0, pl = v.plan || 0, mx = Math.max(a + rem, pl) * 1.03 || 1, [lo, hi] = v.est || [];
    const est = lo == null ? null : lo === hi ? `${r100(lo)}톤` : `${r100(lo, Math.floor)}~${r100(hi, Math.ceil)}톤`;
    return prog(p, { a, pb: '판생 계획', pct: pc(a, pl), d1: d1(v), grp: v.lines, td, hx: '목표 대비',
      up: [pl ? [pl / mx * td * 100, tkL(a, pl, td)] : null, est ? [(a + rem) / mx * 100, `이달 예상 <b>${est}</b>`, 'r'] : null],
      dn: [[pl / mx * 100, `판생 계획 <b>${n0(pl)}</b>톤`, 'r']],
      bar: { fill: a / mx * 100, ext: rem ? (a + rem) / mx * 100 : null, tk: pl / mx * td * 100, pl: pl / mx * 100 } });
  }
  function simple(p, v, base, td, grp) {
    const a = v.act || 0, pl = v.plan || 0;
    return prog(p, { a, pb: base, pct: pc(a, pl), d1: d1(v), grp, td, hx: '목표 대비', up: [pl ? [td * 100, tkL(a, pl, td)] : null],
      dn: [[100, `${base} <b>${n0(pl)}</b>톤`, 'r']], bar: { fill: pl ? a / pl * 100 : 0, tk: td * 100 } });
  }
  // 재고: 지금 톤 · 상한의 % → 위 줄 ◇ 월말 이름 · 아래 줄 실선 = 상한, 빨강 = 상한 초과 톤
  function stock(p, v) {
    if (!v || v.now == null || !v.cap) return naCell(p);
    const np = pc(v.now, v.cap), ep = pc(v.end, v.cap), S = Math.max(165, (np || 0) * 1.05, (ep || 0) * 1.05), x = (q) => q / S * 100;
    const ov = np > 100, eo = ep > 100;
    return `<div class="c one ${PK[p]}-col" data-pl="${PN[p]}"><div><div class="top1"><span class="v${ov ? ' red' : ''}">${n0(v.now)}<small>톤</small></span><span class="p${ov ? ' red' : ''}"><small class="pb">상한의 </small>${np}<small>%</small></span>${v.lab ? `<span class="d">${esc(v.lab)}</span>` : ''}</div>
${mk([v.end != null ? [x(ep), `월말 예상 <b>${n0(v.end)}</b>톤 · 상한의 ${ep}%`, 'c', eo ? 'red' : ''] : null])}${bar({ p: PK[p], fill: x(Math.min(np, 100)), over: ov ? [x(100), x(np)] : null, pl: x(100), dm: v.end != null ? x(ep) : null })}${mk([[x(100), `상한 <b>${n0(v.cap)}</b>톤`, 'r'], ov ? [x(100), `상한 초과 <b>${n0(v.now - v.cap)}</b>톤`, 'l', 'red'] : null], 'dn')}</div></div>`;
  }
  // 작업 가능 주문: 라인별 일치(14일 = 막대 끝 · 세로선 = 7일치, 7일치 미만 빨강 — 빨강 줄은 숫자 옆에 기준)
  function work(p, L) {
    if (!L || !L.length) return naCell(p);
    return `<div class="c one ${PK[p]}-col" data-pl="${PN[p]}"><div class="wk"><div class="hr"><span></span>${mk([[50, '기준 7일치']])}<span></span></div>${L.map((x) => { const lo = x.days != null && x.days < 7;
      return `<div><span class="n">${esc(x.line)}</span>${bar({ p: PK[p], fill: x.days == null ? 0 : Math.min(x.days, 14) / 14 * 100, red: lo, pl: 50 })}<span class="x${lo ? ' red' : ''}">${x.days == null ? '–' : x.days + '일치'}${lo ? '<small class="red">(기준 7일)</small>' : ''} <small>${n0(x.t)}톤</small></span></div>`; }).join('')}</div></div>`;
  }

  /* ── 다음 달 칸 ── */
  function nSales(p, v) { return sales(p, v, false); }
  const LCOL = { G: ['#1f5fae', '#7fa3d1'], C: ['#00917f', '#4fb3a6', '#8fcfc5', '#bfe3dd'] };
  function nProd(p, v) {
    const L = (v.lines || []).filter((x) => x.plan != null), t = v.plan || 0, cols = LCOL[p];
    return `<div class="c one ${PK[p]}-col" data-pl="${PN[p]}"><div><div class="top1"><span class="v">${n0(t)}<small>톤</small></span><span class="d">월 계획</span></div>
<div class="sb">${L.map((x, i) => `<i style="width:${W(t ? x.plan / t * 100 : 0)};background:${cols[i % cols.length]}" title="${esc(x.g)} ${n0(x.plan)}톤"></i>`).join('')}</div>
<div class="sl" style="grid-template-columns:repeat(${L.length},minmax(0,1fr))">${L.map((x, i) => `<span><i style="background:${cols[i % cols.length]}"></i>${esc(x.g)} <b>${n0(x.plan)}</b></span>`).join('')}</div></div></div>`;
  }
  // 소재 입고(옛 hy.js matPo 와 같은 줄 · 같은 판정): 소재별 입고 예정 + 발주 지연(빨강) · 추가 발주 · 입고 확인 필요
  const SBof = (v, n) => (v.shortBy || []).filter((z) => z[0] === n || z[0].startsWith(n + '('));
  const matRows = (p, v) => v.by.filter((z) => !(p === 'G' && z[0] === 'SUS')).filter((z) => z[3] > 0.5 || z[2] > 0.5 || (v.shortBy || []).some((y) => y[0] === z[0] || y[0].startsWith(z[0] + '(')));
  const lateOf = (v, n) => SBof(v, n).reduce((a, z) => a + (z[1] > 0.5 ? z[1] : 0), 0);
  function nMatPo(p, v, mx) {
    if (!v || !v.by) return naCell(p);
    const L = matRows(p, v), tot = v.arr - (p === 'G' ? ((v.by.find((z) => z[0] === 'SUS') || [])[2] || 0) : 0);
    const rg = (a, b) => (a === b ? md(a) : `${md(a)}~${md(b)}`);
    const foot = (v.shortBy || []).filter((z) => z[2] > 0.5 && !(p === 'G' && z[0] === 'SUS')).map((z) => `<b>${esc(SN(z[0]))} 추가 발주 ${n0(z[2])}톤</b> · 마감 ${rg(z[3], z[4])}`);
    if (v.stale > 0.5) foot.push(`입고 확인 필요 ${n0(v.stale)}톤 · 예정일 30일 경과`);
    return `<div class="c one mat ${PK[p]}-col" data-pl="${PN[p]}"><div><div class="top1"><span class="v">${n0(tot)}<small>톤</small></span><span class="d">입고 예정</span></div>
<div class="mt"><div class="hr"><span>소재</span><span></span><span class="x">입고 예정 · <span class="red">발주 지연</span>(톤)</span></div>${L.map((z) => { const a = z[2] || 0, dl = lateOf(v, z[0]);
      return `<div><span class="n">${esc(SN(z[0]))}</span><span class="mb">${a > 0.5 ? `<i style="width:${W(a / mx * 100)};background:var(--${PK[p]})"></i>` : ''}${dl ? `<i style="width:${W(dl / mx * 100)};background:var(--bad)"></i>` : ''}</span><span class="x"><b>${n0(a)}</b>${dl ? ` <b class="red">· 지연 ${n0(dl)}</b>` : ' <span class="mut">확보</span>'}</span></div>`; }).join('')}
${foot.map((t) => `<div class="ft2">${t}</div>`).join('')}</div></div></div>`;
  }
  // 재고(다음 달): 막대 = 월말(상한 초과 몫 빨강) · 위 줄 ○ 월초 이름 · 아래 줄 실선 = 상한, 초과 톤
  function nStock(p, beg, end, cap, extra) {
    if (end == null || !cap) return naCell(p, '계획 기간 밖 · 자료 없음');
    const bp = beg == null ? null : pc(beg, cap), ep = pc(end, cap), S = Math.max(125, ep * 1.05, (bp || 0) * 1.05), x = (q) => q / S * 100, ov = ep > 100;
    return `<div class="c one ${PK[p]}-col" data-pl="${PN[p]}"><div><div class="top1"><span class="d">월말</span><span class="v${ov ? ' red' : ''}">${n0(end)}<small>톤</small></span><span class="p${ov ? ' red' : ''}"><small class="pb">상한의 </small>${ep}<small>%</small></span></div>
${mk([bp != null ? [x(bp), `월초 <b>${n0(beg)}</b>톤 · 상한의 ${bp}%`] : null])}${bar({ p: PK[p], fill: x(Math.min(ep, 100)), over: ov ? [x(100), x(ep)] : null, pl: x(100), o: bp != null ? x(bp) : null })}${mk([[x(100), `상한 <b>${n0(cap)}</b>톤`, 'r'], ov ? [x(100), `상한 초과 <b>${n0(end - cap)}</b>톤`, 'l', 'red'] : null], 'dn')}${extra || ''}</div></div>`;
  }
  // 소재 재고(옛 hy.js matStock 과 같은 값): 월초 → 월말 · 부족 시작일 · 소재별 '월초 재고로' 채우는 비율
  function nMatStock(p, v, sm) {
    if (!v || !v.by) return naCell(p);
    const cap = sm && sm.cap, bg = sm ? sm.beg : v.beg, en = sm ? sm.end : v.endT;
    const shD = new Map(); (v.shortBy || []).filter((z) => z[6] && (p !== 'G' || z[0] !== 'SUS')).forEach((z) => shD.set(z[6], [...(shD.get(z[6]) || []), esc(SN(z[0]))]));
    const sh = [...shD.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, ns]) => `${ns.join(' · ')} ${md(d)}부터`);   // 같은 날 부족 시작은 한 묶음(옛 화면 = 소재마다 한 줄)
    const L = v.by.filter((z) => z[3] >= 0.5 && !(p === 'G' && z[0] === 'SUS'));
    const cov = `${L.length ? '<div class="cvh">소재별 월초 재고 ÷ 소재사용량(기준 10%)</div>' : ''}<div class="ch" style="grid-template-columns:repeat(${Math.min(L.length, 4)},minmax(0,1fr))">${L.map(([n, b, , u]) => { const q = b >= u ? null : pc(b, u), lo = q != null && q < 10;
      return `<div><span class="tl"><span class="n">${esc(SN(n))}</span><span class="x${lo ? ' red' : ''}">${q == null ? '충분' : q + '%'}</span></span>${bar({ p: PK[p], size: 'sm', fill: q == null ? 100 : q, red: lo })}</div>`; }).join('')}</div>`;
    const gone = en < 0.5 && bg > 0.5;
    return nStock(p, bg, en, cap, `${sh.length || gone ? `<div class="ft" style="justify-content:center"><b class="red">${sh.length ? sh.join(' · ') + ' 부족' : '재고 없음'}</b></div>` : ''}${cov}`);
  }

  /* ── 현황 탭 ── */
  function viewNow(H) {
    const mo = +H.asOf.slice(5, 7), td = H.day / H.nDays;
    const R = [
      ['주문', '실적 + 확정 주문', null, 82, (p) => sales(p, H[p].sales, true)],
      ['생산', '판생 계획 대비', 'gyehoek.html', 100, (p) => prod(p, H[p].prod, td)],
      ['소재 입고', `${mo}월 입고 계획 대비`, 'gyehoek.html#mat', 82, (p) => simple(p, NW && NW[p] ? Object.assign({}, H[p].mat, { act: Math.round(NW[p].act), plan: Math.round(NW[p].plan) }) : H[p].mat, '입고 계획', td)],
      ['출하', '판매계획 대비', null, 82, (p) => simple(p, H[p].ship, '판매계획', td, H[p].ship.grp)],
      ['소재 재고', '현재 → 월말', null, 82, (p) => stock(p, H[p].stockMat)],
      ['제품 재고', '현재 → 월말', 'integrated.html', 82, (p) => stock(p, H[p].stockPdt)],
      ['총 재고', '소재 + 제품', null, 82, (p) => stock(p, H[p].stockAll)],
      ['작업 가능 주문', '라인별 일치 · 톤', 'pyeonseong.html', 104, (p) => work(p, WD ? (H[p].cover || []).map((x) => (WD[x.line] ? Object.assign({}, x, { t: WD[x.line].t, days: WD[x.line].days }) : x)) : H[p].cover)],
    ];
    return grid(R);   // 범례 없음: 선 · 표식 · 빨강 몫마다 그 자리에 이름과 값(12/15)
  }
  function viewNext(H, i) {
    const M = H.months[i - 1], mm = +M.ym.slice(5), prev = i === 1 ? H : H.months[i - 2];
    const prevEnd = (p, k) => { const x = prev[p] && prev[p][k]; return x ? x.end : null; };
    const mx = Math.max(1, ...PS.flatMap((p) => (M[p].mat && M[p].mat.by ? matRows(p, M[p].mat).map((z) => (z[2] || 0) + lateOf(M[p].mat, z[0])) : [])));   // 도금 · 컬러 같은 눈금
    const nL = Math.max(...PS.map((p) => (M[p].mat && M[p].mat.by ? matRows(p, M[p].mat).length : 0)));
    const R = [
      ['주문', '판매계획 대비', null, 92, (p) => nSales(p, M[p].sales)],
      ['생산', `${mm}월 월 계획`, 'gyehoek.html', 88, (p) => nProd(p, M[p].prod)],
      ['소재 입고', '입고 예정 · 발주 지연', 'matcal.html', 120, (p) => nMatPo(p, M[p].mat, mx)],
      ['소재 재고', '월초 → 월말', null, 120, (p) => nMatStock(p, M[p].mat, M[p].stockMat)],
      ['제품 재고', '월초 → 월말', 'integrated.html', 72, (p) => nStock(p, prevEnd(p, 'stockPdt'), (M[p].stockPdt || {}).end, (M[p].stockPdt || {}).cap)],
      ['총 재고', '소재 + 제품', null, 72, (p) => nStock(p, prevEnd(p, 'stockAll'), (M[p].stockAll || {}).end, (M[p].stockAll || {}).cap)],
    ];
    return grid(R);
  }
  function grid(R) {
    const rows = [MI ? "32px" : "34px", ...R.map(() => "auto")].join(" ");   // 줄 높이 = 왼쪽 이름 칸 최소 높이(시안 높이) 이상 · 내용이 더 크면 내용만큼 · 남는 세로는 auto 줄이 고르게 나눠 가짐
    const lab = (a, b, u, h) => `${u ? `<a class="lb" href="${u}"` : '<div class="lb"'} style="min-height:${h}px"><b>${a}</b><small>${b}</small>${u ? '</a>' : '</div>'}`;
    return `<div class="hy" style="grid-template-rows:${rows}"><span class="sp0"></span>${PS.map((p) => `<div class="hd ${PK[p]}">${PN[p]}</div>`).join('')}
${R.map(([a, b, u, h, f]) => lab(a, b, u, h) + PS.map((p) => f(p)).join('')).join('')}</div>`;
  }

  /* ── 그룹별 탭(이달) = 옛 suju.js matrixV2 와 같은 값 ── */
  function viewGrp(D) {
    const H = D.hy, E = +String(D.asOf).slice(8, 10) / D.nDays * 100, GM = (k) => UI.grpMon(D, k) || {};
    // 창고 재고 = hy 소재 + 제품 지금(옛 suju.js whMes) · 상한 = hy 총 재고 상한
    const wh = PS.map((p) => { const w = (D.wh || {})[p] || {}, h = H && H[p]; return h && h.stockAll && h.stockAll.now != null ? { cap: h.stockAll.cap || w.cap, mat: (h.stockMat || {}).now || 0, pdt: (h.stockPdt || {}).now || 0 } : { cap: w.cap, mat: ((w.parts || [])[0] || [0, 0])[1], pdt: ((w.parts || [])[1] || [0, 0])[1] }; });
    const whAll = wh.reduce((a, x) => a + x.mat + x.pdt, 0), whCap = wh.reduce((a, x) => a + (x.cap || 0), 0), r4 = whCap ? whAll / whCap : 0;
    const G = [...(D.groups || [])].sort((a, b) => (GO.indexOf(a.key) + 1 || 99) - (GO.indexOf(b.key) + 1 || 99));
    // 전체 합계(자가재 제외) = 옛 sub(): 확정은 그룹마다 기준선까지만 더함
    const L = G.filter((g) => g.key !== '자가재'), dm = L.filter((g) => g.base != null);
    const b = dm.reduce((a, g) => a + g.base, 0), o = dm.reduce((a, g) => a + Math.min(g.orders, g.base), 0), gp = dm.reduce((a, g) => a + (g.gap || 0), 0), pv = b ? o / b * 100 : null;
    const GX = UI.grpMon(D, L.map((g) => g.key)) || {};
    const shU = [...new Map(L.filter((g) => g.shipMon != null).map((g) => [g.shipGrp || g.key, g])).values()], shM = shU.reduce((a, g) => a + g.shipMon, 0), shA = shU.reduce((a, g) => a + g.shipAct, 0);
    const f1 = (v) => (v == null ? '–' : (+v).toFixed(1));
    // 위 4칸: 큰 숫자 = 무엇의 % · 막대 위 = 점선 이름(오늘까지 목표 · 대비) · 막대 아래 = 실선 · 막대 끝 이름과 부족 · 초과 톤
    const kt = (t, v, u, s, bo, red, up, dn) => `<div class="k"><div class="t">${t}</div><div class="v${red ? ' red' : ''}">${v}<small>${u}</small></div>${mk(up || [])}${bar(Object.assign({ p: 'kb', size: 'md' }, bo))}${mk(dn || [], 'dn')}<div class="s2">${s}</div></div>`;
    const gpct = GX.mon ? GX.act / GX.mon * 100 : null, spct = shM ? shA / shM * 100 : null, rd = pv != null && pv < 90;
    const kp = `<div class="kp">${kt('주문 확정률 · 자가재 제외', `<small class="pb">기준선의 </small>${f1(pv)}`, '%', `확정 <b>${n0(o)}</b>톤 · ${rd ? '<b class="red">기준 90% 미만</b>' : '기준 90%'}`, { fill: pv, pl: 100 }, rd,
      null, [[100, `기준선 <b>${n0(b)}</b>톤`, 'r'], gp > 0.5 ? [Math.min(pv || 0, 100), `부족 <b>${n0(gp)}</b>톤`, 'l', rd ? 'red' : ''] : null])}
${kt('생산 진도 · 자가재 제외', `<small class="pb">월 계획의 </small>${f1(gpct)}`, '%', `실적 <b>${n0(GX.act)}</b>톤`, { fill: gpct, tk: E }, false,
      [GX.mon ? [E, tkL(GX.act || 0, GX.mon, E / 100)] : null], [[100, `월 계획 <b>${n0(GX.mon)}</b>톤`, 'r']])}
${kt('출하 진도', `<small class="pb">판매계획의 </small>${f1(spct)}`, '%', `실적 <b>${n0(shA)}</b>톤`, { fill: spct, tk: E }, false,
      [shM ? [E, tkL(shA, shM, E / 100)] : null], [[100, `판매계획 <b>${n0(shM)}</b>톤`, 'r']])}
${kt('창고 재고 · 지금', n0(whAll), `톤 <span class="pb">상한의 </span>${Math.round(r4 * 100)}%`, '소재 + 제품', { fill: r4 * 100 / 1.25, red: r4 > 1, pl: 80 }, r4 > 1,
      null, [[80, `상한 <b>${n0(whCap)}</b>톤`, 'r'], r4 > 1 ? [80, `상한 초과 <b>${n0(whAll - whCap)}</b>톤`, 'l', 'red'] : null])}</div>`;
    // 칸
    const pk = (g) => PK[g.plant];
    const one = (h, col, span) => `<div class="g"${span ? ` style="grid-row:span ${span}"` : ''} data-col="${col}">${h}</div>`;
    const na = (col, t, span) => one(`<div class="na">${t || '–'}</div>`, col, span);
    const prg = (p, a, m, pct, tk) => `<div class="l1"><span class="gv">${n0(a)}</span><span class="gb">/ ${n0(m)}톤</span><span class="gp">${f1(pct)}<small>%</small></span></div>${bar({ p, size: 'md', fill: pct, tk })}${m ? `<div class="gd">목표 대비 <b>${sg(a - m * tk / 100)}</b>톤</div>` : ''}`;
    const ordC = (g) => {
      if (g.base == null) return na('주문', `주문 없음 · 판매계획 ${n0(g.sales)}톤`);
      const chk = g.progSt === '확인', w = Math.min(g.base ? g.orders / g.base * 100 : 0, 125) / 1.25;
      return one(`<div class="l1"><span class="gv">${n0(g.orders)}</span><span class="gb">/ ${n0(g.base)}톤</span>${chk ? '<span class="gp wn" title="확정이 기준선의 150% 넘음: 앞날 계획에 이 그룹 편성이 거의 없음">편성 부족</span>' : `<span class="gp">${f1(g.prog)}<small>%</small></span>`}${g.gap > 0 ? `<span class="sh">부족 ${n0(g.gap)}</span>` : ''}</div>${bar({ p: pk(g), size: 'md', fill: w, pl: 80 })}`, '주문');
    };
    const prdC = (g) => { const x = GM(g.key); return x.mon ? one(prg(pk(g), x.act, x.mon, x.act / x.mon * 100, E), '생산') : na('생산'); };
    const shpBody = (g) => prg(pk(g), g.shipAct, g.shipMon, g.shipAct / g.shipMon * 100, E);
    const stkBody = (g) => { if (g.end == null) return '<div class="na">–</div>';
      const lo = g.stockSt === '부족', hiD = g.stockSt === '경고', dd = g.endDays;
      const cx = g.cap ? Math.min(g.cap, 35) / 35 * 100 : null;   // 막대 끝 = 35일치 · 실선 = 상한 일수
      return `<div class="l1"><span class="gv${lo ? ' red' : ''}">${n0(g.end)}<small style="font-size:15px">톤</small></span>${dd == null ? '<span class="gb">일수 –</span>' : `<span class="gp${hiD || lo ? ' red' : ''}">${String(dd).replace('-', '−')}<small>일치</small></span>`}</div>${dd == null ? '' : bar({ p: pk(g), size: 'md', fill: Math.max(Math.min(dd, 35), 0) / 35 * 100, red: lo || hiD, pl: cx })}${dd == null ? '' : mk([cx != null ? [cx, `상한 ${g.cap}일${hiD ? ' 초과' : ''}`, 'r', hiD ? 'red' : ''] : null, lo ? [0, `안전재고 <b>${n0(g.safety)}</b>톤 미만`, 'l', 'red'] : null], 'dn')}`; };
    const combo = (nm, body, span, col) => one(`<div class="cbn">${esc(nm)}</div>${body}`, col, span);
    let h = `<span></span><span></span><div class="hd">주문 <small>확정 / 기준선(${md(D.cut)}까지 편성)</small></div><div class="hd">생산 <small>실적 / 월 계획</small></div><div class="hd">출하 <small>실적 / 판매계획</small></div><div class="hd">월말 재고 <small>예상 · 일치</small></div>`;
    // 머리 밑 한 줄 = 아래 막대들의 선 이름(같은 칸 막대는 같은 자리): 주문 실선 = 기준선 100% · 생산 · 출하 점선 = 오늘까지 목표
    const tkN = `오늘까지 목표(${+String(D.asOf).slice(8, 10)}/${D.nDays}일)`;
    h += `<span class="axs"></span><span class="axs"></span><div class="ax">${mk([[80, '기준선']])}</div><div class="ax">${mk([[E, tkN]])}</div><div class="ax">${mk([[E, tkN]])}</div><div class="ax"></div>`;
    const seen = new Set();
    G.forEach((g, i) => {
      const first = !G[i - 1] || G[i - 1].plant !== g.plant;
      if (first) h += `<div class="sec ${pk(g)}" style="grid-row:span ${G.filter((x) => x.plant === g.plant).length}">${PN[g.plant]}</div>`;
      const [a, s2] = /^(컬러건재) (주문재|계획재)$/.test(g.name) ? g.name.split(' ') : [g.name, ''];
      h += `<div class="nm"><div>${esc(a)}${s2 ? `<small>${s2}</small>` : ''}</div></div>` + ordC(g) + prdC(g);
      // 출하 · 재고: 묶음 합으로만 있는 값은 묶음 첫 줄에서 여러 줄을 이어 한 칸(옛 화면 '합' 줄 값)
      const run = (k) => { let n = 0; for (let j = i; j < G.length && G[j][k] === g[k]; j++) n++; return n; };
      if (g.shipGrp) { if (!seen.has('s:' + g.shipGrp)) { seen.add('s:' + g.shipGrp); h += combo(g.shipGrp, shpBody(g), run('shipGrp'), '출하'); } }
      else h += g.shipMon == null ? na('출하') : one(shpBody(g), '출하');
      if (g.stockGrp) { if (!seen.has('k:' + g.stockGrp)) { seen.add('k:' + g.stockGrp); h += combo(g.stockGrp, stkBody(g), run('stockGrp'), '월말 재고'); } }
      else h += one(stkBody(g), '월말 재고');
    });
    return kp + `<div class="mx" style="grid-template-rows:32px 17px repeat(${G.length}, auto)">${h}</div>`;
  }
  // 그룹별(다음 달): 판매그룹 주문 = hy.months 주문(납기월 확정 주문 ÷ 판매계획) — 생산 · 출하 · 재고는 그룹으로 나눈 자료가 없음
  function viewGrpNext(H, i) {
    const M = H.months[i - 1];
    let h = '<span></span><span></span><div class="hd" style="grid-column:span 4">주문 <small>확정 / 판매계획</small></div>';
    for (const p of PS) { const L = (M[p].sales.grp || []).slice().sort((a, b) => { const oi = (g) => { const k = ORD.findIndex((x) => String(g).startsWith(x)); return k < 0 ? 99 : k; }; return oi(a.g) - oi(b.g); });
      h += `<div class="sec ${PK[p]}" style="grid-row:span ${L.length}">${PN[p]}</div>`;
      for (const x of L) { const q = x.plan ? x.act / x.plan * 100 : null;
        h += `<div class="nm"><div>${esc(x.g)}</div></div><div class="g" style="grid-column:span 4" data-col="주문"><div class="l1"><span class="gv">${n0(x.act)}</span><span class="gb">/ ${n0(x.plan)}톤</span><span class="gp"><small class="pb">판매계획의 </small>${q == null ? '–' : Math.round(q)}<small>%</small></span>${x.plan ? `<span class="gb">· 대비 <b>${sg(x.act - x.plan)}</b>톤</span>` : ''}</div>${bar({ p: PK[p], size: 'md', fill: q })}</div>`; } }
    const n = PS.reduce((a, p) => a + (M[p].sales.grp || []).length, 0);
    return `<div class="mx" style="grid-template-rows:32px repeat(${n}, auto)">${h}</div>`;   // 막대 끝 = 판매계획(머리) — 범례 없음
  }

  /* ── 흐름 탭(12/19 사용자 시안 3 'ㄱㄱ' · '12월 흐름에 그룹별로 볼 수 있게 도금, 컬러 버튼') ──
     물음: '주문 → 소재 입고 → 생산 → 출하 → 재고 중 어디가 막혔나' — 칸마다 고리 = 계획(상한)의 %, 검은 눈금 = 오늘까지 목표, 늦거나 넘친 칸만 붉게.
     전체 = 현황 탭과 같은 값(H[p]) · 도금 / 컬러 = 그룹별 탭과 같은 값(D.groups · UI.grpMon) */
  let FG = 0;
  V3.on('fg', (i) => { FG = i; render(); });
  const ring = (f, tk, bad, col, R = 30, sw = 8) => { const C = 2 * Math.PI * R, z = R + sw, a = tk == null ? null : -Math.PI / 2 + 2 * Math.PI * Math.min(1, Math.max(0, tk));
    return `<svg class="rg" width="${2 * z}" height="${2 * z}" viewBox="0 0 ${2 * z} ${2 * z}" aria-hidden="true"><circle cx="${z}" cy="${z}" r="${R}" fill="none" stroke="var(--grid)" stroke-width="${sw}"/>${f > 0 ? `<circle cx="${z}" cy="${z}" r="${R}" fill="none" stroke="${bad ? 'var(--bad)' : col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(C * Math.min(1, f)).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${z} ${z})"/>` : ''}${a == null ? '' : `<line x1="${(z + (R - sw) * Math.cos(a)).toFixed(1)}" y1="${(z + (R - sw) * Math.sin(a)).toFixed(1)}" x2="${(z + (R + sw) * Math.cos(a)).toFixed(1)}" y2="${(z + (R + sw) * Math.sin(a)).toFixed(1)}" stroke="var(--ink)" stroke-width="2.5"/>`}</svg>`; };
  // 칸 하나: 고리 · 큰 숫자 · 기준 줄 · 판정 줄(붉음 = 늦음 · 넘침)
  const fc = (o) => `<div class="fc${o.bad ? ' bad' : ''}${o.na ? ' na' : ''}"${o.span ? ` style="grid-row:span ${o.span}"` : ''}>${o.na ? `<span class="fn">${o.na}</span>` : `<span class="fr">${ring(o.f, o.tk, o.bad, o.col, o.R || 30, o.R ? 10 : 8)}<b>${o.pct}</b></span><span class="ft3"><b class="fv">${o.big}</b><span>${o.l2}</span><b class="fj ${o.bad ? 'red' : o.ok ? 'ok' : ''}">${o.l3}</b></span>`}</div>`;
  const COL = { G: 'var(--dg)', C: 'var(--cc)' };
  function viewFlow(D) {
    const H = D.hy, td = H.day / H.nDays, ST = ['주문', '소재 입고', '생산', '출하', '제품 재고'];
    const prg = (p, v, base, std) => { const a = v.act || 0, pl = v.plan || 0, tg = pl * (std == null ? td : std), d = a - tg, bad = pl > 0 && d < 0 && -d > tg * 0.05;
      return { col: COL[p], f: pl ? a / pl : 0, tk: pl ? tg / pl : null, pct: pl ? Math.round(a / pl * 100) + '%' : '–', big: `${n0(a)}톤`, l2: `${base} ${n0(pl)}톤`, l3: pl ? `오늘까지 목표 대비 ${sg(d)}톤` : '', bad, ok: pl > 0 && !bad }; };
    const inv = (p, v) => { if (!v || v.now == null || !v.cap) return { na: '자료 없음' }; const ov = v.now - v.cap, bad = ov > 0;
      return { col: COL[p], f: v.now / v.cap, tk: null, pct: Math.round(v.now / v.cap * 100) + '%', big: `${n0(v.now)}톤`, l2: `상한 ${n0(v.cap)}톤${v.end != null ? ` · 월말 ${n0(v.end)}` : ''}`, l3: bad ? `상한 초과 ${n0(ov)}톤` : `여유 ${n0(-ov)}톤`, bad, ok: !bad }; };
    let h = '';
    if (!FG) {
      h = `<div class="fl"><span></span>${ST.map((t) => `<div class="fh">${t}</div>`).join('')}`;
      for (const p of PS) { const X = H[p], mat = NW && NW[p] ? { act: Math.round(NW[p].act), plan: Math.round(NW[p].plan) } : X.mat || {};
        const sl = X.sales || {}, so = prg(p, sl, '판매계획'); so.l3 = sl.plan ? `판매계획 대비 ${sg((sl.act || 0) - sl.plan)}톤` : ''; so.tk = null; so.bad = false; so.ok = false;   // 주문 = 앞당겨 받는 값이라 오늘까지 목표 없음(현황 탭과 같음)
        h += `<div class="fn0 ${PK[p]}">${PN[p]}</div>` + [so, prg(p, mat, '입고 계획'), prg(p, X.prod || {}, '판생 계획'), prg(p, X.ship || {}, '판매계획'), inv(p, X.stockPdt)].map((o) => fc(Object.assign(o, { R: 40 }))).join('') + '';
      }
      h += '</div>';
      // 아래: 오늘까지 목표 대비 — 출하 그룹 · 라인 생산(나쁜 것부터)
      const rows = [];
      for (const p of PS) { for (const x of (H[p].ship || {}).grp || []) if (x.plan) rows.push(['출하', x.g, x.act - x.plan * td, p]);
        for (const x of (H[p].prod || {}).lines || []) if (x.plan) rows.push(['생산', x.g, x.act - x.plan * td, p]); }
      const dv = (k, t) => { const R = rows.filter((r) => r[0] === k).sort((a, b) => a[2] - b[2]), m = Math.max(1, ...R.map((r) => Math.abs(r[2])));
        return `<div class="fb"><h3>${t}<small>오늘까지 목표 대비 · 톤</small></h3>${R.map(([, g, v, p]) => `<div class="dvr"><span class="n">${esc(g)}</span><span class="dvb">${v < 0 ? `<i class="neg" style="right:50%;width:${(Math.abs(v) / m * 50).toFixed(1)}%"></i>` : `<i style="left:50%;width:${(v / m * 50).toFixed(1)}%;background:${COL[p]}"></i>`}</span><b class="${v < 0 ? 'red' : 'ok'}">${sg(v)}</b></div>`).join('')}</div>`; };
      h += `<div class="fbs">${dv('출하', '출하 그룹')}${dv('생산', '라인 생산')}</div>`;
      return h;
    }
    // 도금 / 컬러: 판매그룹별(그룹별 탭과 같은 값)
    const p = FG === 1 ? 'G' : 'C', E = +String(D.asOf).slice(8, 10) / D.nDays, GM = (k) => UI.grpMon(D, k) || {};
    const G = [...(D.groups || [])].filter((g) => g.plant === p).sort((a, b) => (GO.indexOf(a.key) + 1 || 99) - (GO.indexOf(b.key) + 1 || 99));
    const S4 = ['주문 확정', '생산', '출하', '월말 재고'];
    h = `<div class="fl g4"><span></span>${S4.map((t) => `<div class="fh">${t}</div>`).join('')}`;
    const seen = new Set(), run = (i, k) => { let n = 0; for (let j = i; j < G.length && G[j][k] === G[i][k]; j++) n++; return n; };
    G.forEach((g, i) => {
      h += `<div class="fn0 g ${PK[p]}">${esc(g.name)}</div>`;
      if (g.base == null) h += fc({ na: `주문 없음 · 판매계획 ${n0(g.sales)}톤` });
      else { const chk = g.progSt === '확인', q = g.base ? g.orders / g.base : 0, bad = chk || q < 0.9;
        h += fc({ col: COL[p], f: q, pct: Math.round(q * 100) + '%', big: `${n0(g.orders)}톤`, l2: `기준선 ${n0(g.base)}톤(${md(D.cut)}까지 편성)`, l3: chk ? '편성 부족 · 확정이 기준선의 150% 넘음' : g.gap > 0 ? `부족 ${n0(g.gap)}톤` : '기준선 채움', bad, ok: !bad }); }
      { const x = GM(g.key); h += x.mon ? fc(Object.assign(prg(p, { act: x.act, plan: x.mon }, '월 계획', E), {})) : fc({ na: '–' }); }
      const shp = (gg, span, nm) => { const o = prg(p, { act: gg.shipAct, plan: gg.shipMon }, nm ? `${nm.replace(/ 합$/, '')} 합 · 판매계획` : '판매계획', E); o.span = span; return fc(o); };
      if (g.shipGrp) { if (!seen.has('s:' + g.shipGrp)) { seen.add('s:' + g.shipGrp); h += shp(g, run(i, 'shipGrp'), g.shipGrp); } }
      else h += g.shipMon == null ? fc({ na: /자가재/.test(g.key) ? '출하 없음 · 자가재' : '–' }) : shp(g);
      const stk = (gg, span) => { if (gg.end == null) return fc({ na: '–', span }); const dd = gg.endDays, hiD = gg.stockSt === '경고', lo = gg.stockSt === '부족';
        return fc({ col: COL[p], f: dd != null && gg.cap ? dd / gg.cap : 0, pct: dd == null ? '–' : `${String(dd).replace('-', '−')}일`, big: `${n0(gg.end)}톤`, l2: dd == null ? '일치 없음' : `${dd}일치 · 상한 ${gg.cap}일`, l3: hiD ? `상한 ${(dd - gg.cap).toFixed(1)}일 넘음` : lo ? `안전재고 ${n0(gg.safety)}톤 미만` : dd == null ? '' : '상한 안', bad: hiD || lo, ok: !hiD && !lo && dd != null, span }); };
      if (g.stockGrp) { if (!seen.has('k:' + g.stockGrp)) { seen.add('k:' + g.stockGrp); h += stk(g, run(i, 'stockGrp')); } }
      else h += stk(g);
    });
    return h + '</div>';
  }

  // 그룹 줄 사이 가로선(12/19 사용자): 이름 칸(.nm) 사이 틈 한가운데 · 공장이 바뀌는 곳은 굵게
  function sepRows() {
    document.querySelectorAll('#ct-main .mx').forEach((m) => {
      m.querySelectorAll('.rsep').forEach((x) => x.remove());
      const N = [...m.querySelectorAll(':scope > .nm')], S = [...m.querySelectorAll(':scope > .sec')], mr = m.getBoundingClientRect();
      const secTop = S.map((x) => x.getBoundingClientRect().top);
      for (let k = 1; k < N.length; k++) { const a = N[k - 1].getBoundingClientRect(), b = N[k].getBoundingClientRect(), y = (a.bottom + b.top) / 2 - mr.top;
        const pl = secTop.some((t) => Math.abs(t - b.top) < 2), d = document.createElement('div'); d.className = 'rsep' + (pl ? ' pl' : '');
        const x0 = (pl ? S[0].getBoundingClientRect().left : a.left) - mr.left; d.style.cssText = `left:${x0}px;right:0;top:${(y - (pl ? 1.5 : 0.75)).toFixed(1)}px`; m.appendChild(d); }
    });
  }
  window.addEventListener('resize', sepRows);
  function render() {
    const D = LD && LD.suju, H = D && D.hy, m = document.getElementById('ct-main');
    if (!H) { m.innerHTML = '<div class="err">현황 자료가 아직 없습니다 — 다음 2시간 갱신 때 만들어집니다.</div>'; return; }
    const MS = H.months || [];
    if (MI > MS.length) MI = 0;
    { const y = new Date(H.asOf); y.setDate(y.getDate() - 1); const ys = y.toISOString().slice(0, 10); PV = !H.prevAsOf || H.prevAsOf === ys ? '전일' : `${md(H.prevAsOf)} 대비`; }
    const mo = +H.asOf.slice(5, 7), mm = MI ? +MS[MI - 1].ym.slice(5) : mo;
    const note = MI ? `주문 <b>${md(H.asOf)}</b> 기준 · 생산 · 재고는 계획값` : `실적 <b>${md(TAB ? D.asOf : H.asOf)}</b>까지`;
    if (TAB === 2) MI = 0;   // 흐름 = 이번 달 실적 기준(다음 달은 실적이 없음)
    V3.top(`<h1>${mm}월 ${['판매 · 생산 현황', '판매그룹별 현황', '흐름'][TAB]}</h1>${TAB === 2 ? V3.seg(['전체', '도금', '컬러'], FG, 'fg') : V3.seg([`${mo}월`, ...MS.map((x) => `${+x.ym.slice(5)}월`)], MI, 'mi')}<span class="note">${TAB === 2 ? `실적 <b>${md(FG ? D.asOf : H.asOf)}</b>까지 · 고리 = 계획의 % · 검은 눈금 = 오늘까지 목표 · 늦거나 넘친 칸만 붉게` : note}</span>${V3.tabs(['현황', '그룹별', '흐름'], TAB, 'tab')}`);
    document.title = `${mm}월 ${['', '판매그룹별 ', ''][TAB]}${TAB === 2 ? '흐름' : '현황'}`;
    m.innerHTML = TAB === 2 ? viewFlow(D) : TAB ? (MI ? viewGrpNext(H, MI) : viewGrp(D)) : (MI ? viewNext(H, MI) : viewNow(H));
    fixMk(); sepRows(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fixMk(); sepRows(); });
  }

  /* 옛 hy.js 와 같은 보조 자료(같은 함수 · 같은 입력) */
  const nwLoad = async () => { if (NW || !window.ProcCalc || !window.GP || !LD || !LD.suju) return; try {
    let pw = null; try { pw = localStorage.getItem('cgl-analysis-pw'); } catch (x) { /* 무시 */ } if (!pw) return;
    const [eP, eO] = await Promise.all([GP.latest('procure.enc.json'), GP.latest('portal.enc.json')]); if (!eP || !eO) return;
    const [P, PO] = await Promise.all([GP.decryptJSON(eP, pw), GP.decryptJSON(eO, pw)]);
    const td = UI.today(), mon = String(LD.suju.hy.asOf).slice(0, 7), inM = (d) => String(d || '').slice(0, 7) === mon;
    let S = null; const C = ProcCalc.make(() => ({ D: P, S })); S = C.load();
    const out = { G: { act: 0, plan: 0 }, C: { act: 0, plan: 0 } }, add = (pl, k, t) => { if (out[pl]) out[pl][k] += t; };
    for (const [key, t] of Object.entries((PO.matAct || {}).inb || {})) { const [pl, , , d] = key.split('|'); if (d < td && t >= 0.05 && inM(d)) { add(pl, 'act', t); add(pl, 'plan', t); } }
    for (const a of [...C.autoArr(), ...(S.arr || []).map((x) => ({ ...x, plant: ProcCalc.plantOf(x.code), t: +x.t || 0 }))]) if (inM(a.date)) add(a.plant, 'plan', a.t || 0);
    for (const j of C.judge()) { if (j.kind === 'pos' || j.short < 1) continue; const d = j.needBy < td ? td : j.needBy; if (!inM(d)) continue; for (const x of j.split || []) if (x.t >= 1) add(j.plant, 'plan', x.t); }
    NW = out; render();
  } catch (x) { console.warn('소재 입고', x); } };
  const wdLoad = async () => { if (WD || !window.CTORD || !window.GP) return; try { let pw = null; try { pw = localStorage.getItem('cgl-analysis-pw'); } catch (x) { /* 무시 */ } const E = await Promise.all(CTORD.FILES.map((f) => GP.latest(f).catch(() => null))), X = {};
    for (let k = 0; k < E.length; k++) X[CTORD.FILES[k].replace(/\.enc\.json$/, '')] = E[k] ? await GP.decryptJSON(E[k], pw).catch(() => null) : null;
    WD = CTORD.lineDays(X); render(); } catch (e) { console.warn('작업 가능 일수', e); } };
  CT.boot(['suju.enc.json'], (D) => { LD = D; render(); wdLoad(); nwLoad(); });
})();
