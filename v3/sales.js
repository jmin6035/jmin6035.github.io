/* 01 계획 › 판매계획 3판(시안 m9) — 물음: '달마다 그룹별로 얼마를 팔 계획인가, 어디로 가는가'
   자료 = 옛 sale.js 와 같은 published/pan_sale.enc.json(세부판매계획: S.cg 도금수출 = 강종 블록 × 지역, S.cc 컬러수출 = 지역, 포트 톤 = 지역 판매계획 × 포트 비율)
   · 큰 숫자 = 그룹 달 합(옛 '도금수출 계' · '컬러수출 계' 줄) · 입항 자료 없음 = 입항일 없는 포트의 이달 톤(옛 머리 줄 '입항 자료 없음')
   · 지역 = 같은 지역 줄 합(도금수출은 MAC · AZ · 일반 AL 블록에 걸쳐 합), 순서 = 이달 두 그룹 합 큰 순
   · 달별 = 강종 블록 계(옛 'MAC 계' · 'A Z 계' · '일반 AL 계') + 컬러수출 계 · 포트 = 같은 포트 이름의 이달 톤 합(두 그룹), 큰 순 8곳 */
(function () {
  'use strict';
  const { n0, sg, esc } = V3;
  const GR = [['AL', 'var(--kAL)'], ['AZ', 'var(--kAZ)'], ['MAC', 'var(--kMAC)']], OP = [1, 0.5, 0.24];
  const ML = (k) => `${+k.slice(5)}월`;
  const asof = (v) => { const d = new Date(v); return isNaN(d) ? String(v || '') : `${d.getMonth() + 1}/${d.getDate()}`; };
  V3.frame({ page: 'plan', title: '계획' });
  V3.on('tab', (i) => { if (i === 0) location.href = 'v3/plan.html'; });

  function draw(S) {
    const M = (S.months || []).slice(0, 3), cur = M[0], CG = S.cg || [], CC = S.cc || [];
    V3.top(`<h1>계획</h1>${V3.tabs(['가동계획', '판매계획'], 1, 'tab')}<span class="note">수출 판매계획 · 기준 <b>${esc(asof(S.asOf))}</b></span><div class="r"><a href="sale.html" title="포트 비율 · 입항일 · 이달 생산 상 · 중 · 하순 · 생산 가능 기간 · 최대 재고 일수">포트별 세부</a></div>`);
    const tot = (G, m) => G.reduce((a, g) => a + (g.plan[m] || 0), 0);
    const noArr = (G) => G.reduce((a, g) => a + g.ports.filter((p) => !p.arr).reduce((x, p) => x + (p.t[cur] || 0), 0), 0);
    // ① 큰 숫자 4칸
    const k = (c, g, m, v, s) => `<div class="k" style="--c:${c}"><div class="t">${g} <span>· ${ML(m)}</span></div><div class="v">${n0(v)}<small>톤</small></div><div class="s">${s}</div></div>`;
    const kp = [['var(--dg)', '도금수출', CG], ['var(--cc)', '컬러수출', CC]].map(([c, g, G]) => {
      const a = M.map((m) => Math.round(tot(G, m))), na = noArr(G);
      return k(c, g, M[0], a[0], na >= 0.5 ? `입항 자료 없음 <b class="red">${n0(na)}톤</b>` : '입항 자료 모두 있음')
        + (M[1] ? k(c, g, M[1], a[1], `${ML(M[0])} 대비 <b>${sg(a[1] - a[0])}</b>${M[2] ? ` · ${ML(M[2])} <b>${n0(a[2])}</b>` : ''}`) : '');
    }).join('');
    // ② 지역 × 달
    const reg = {}; const addR = (side, g) => { const r = (reg[g.reg] = reg[g.reg] || { n: g.reg, cg: null, cc: null }); r[side] = r[side] || M.map(() => 0); M.forEach((m, i) => { r[side][i] += g.plan[m] || 0; }); };
    CG.forEach((g) => addR('cg', g)); CC.forEach((g) => addR('cc', g));
    const R = Object.values(reg).filter((r) => (r.cg || []).concat(r.cc || []).some((v) => v >= 0.5)).sort((a, b) => ((b.cg || [0])[0] + (b.cc || [0])[0]) - ((a.cg || [0])[0] + (a.cc || [0])[0]));
    const MX = Math.max(1, ...R.flatMap((r) => (r.cg || []).concat(r.cc || []))) * 1.08;
    // 12/15 '범례 안 보고 막대만 보고 뜻을 알게': 맨 윗줄(가장 큰 지역)의 세 막대에 달 이름을 붙임(진한 = 당월 · 연한 = 익월 · 익익월)
    const cell = (v, c, top) => `<div class="rc">${v && v.some((x) => x >= 0.5) ? v.map((x, i) => `<div class="b m${i}" title="${ML(M[i])} ${n0(x)}톤"><i style="width:calc((100% - ${top ? 96 : 62}px) * ${(x / MX).toFixed(4)});background:${c};opacity:${OP[i]}"></i><span>${top ? `<em>${ML(M[i])}</em> ` : ''}${n0(x)}</span></div>`).join('') : '<div class="b na"><span>–</span></div>'}</div>`;
    const rg = `<span></span><div class="hd" style="background:var(--dg)">도금수출</div><div class="hd" style="background:var(--cc)">컬러수출</div>` + R.map((r, ri) => `<div class="rn">${esc(r.n)}</div>${cell(r.cg, 'var(--dg)', !ri)}${cell(r.cc, 'var(--cc)', !ri)}`).join('');
    // ③ 달별: 도금수출(강종 쌓음) · 컬러수출
    const gm = (gk, m) => CG.filter((g) => g.grade === gk).reduce((a, g) => a + (g.plan[m] || 0), 0);
    const MM = Math.max(1, ...M.map((m) => Math.max(tot(CG, m), tot(CC, m)))) * 1.14;
    const mo = M.map((m) => {
      let acc = 0, seg = '', side = '', lastSide = -99;
      // 강종 이름을 칸 안(높으면 두 줄) · 옆 글에 같이 적음 — 범례를 안 봐도 AL · AZ · MAC 을 읽게
      for (const [gk, c] of GR) { const v = gm(gk, m); if (v < 0.5) continue; const h = v / MM * 100, big = h >= 9, two = h >= 16;
        seg += `<i class="${gk}${big ? '' : ' sm'}${two ? ' two' : ''}" style="height:${h.toFixed(2)}%;background:${c}" title="${gk} ${n0(v)}톤">${big ? (two ? `<small>${gk}</small>${n0(v)}` : `<b class="one">${gk} ${n0(v)}</b>`) : ''}</i>`;
        if (!big) { let b = acc + h / 2; if (b - lastSide < 14) b = lastSide + 14; lastSide = b; side += `<span class="side" style="position:absolute;right:calc(100% + 6px);bottom:calc(${b.toFixed(2)}% - 15px);color:${c}">${gk}<br>${n0(v)}</span>`; }
        acc += h; }
      const t = tot(CG, m), c = tot(CC, m);
      return `<div class="mg"><div class="bs"><div class="st">${seg}${side}<span class="tt" style="position:absolute;left:50%;transform:translateX(-50%);bottom:calc(${acc.toFixed(2)}% + 2px)">${n0(t)}</span></div>
<div class="cs" style="position:relative"><i style="height:${(c / MM * 100).toFixed(2)}%" title="컬러수출 ${n0(c)}톤"></i><span class="tt" style="position:absolute;left:50%;transform:translateX(-50%);bottom:calc(${(c / MM * 100).toFixed(2)}% + 2px)">${n0(c)}</span></div></div><div class="gl"><span style="color:var(--dg)">도금</span><span style="color:var(--cc)">컬러</span></div><div class="ml">${ML(m)}</div></div>`;
    }).join('');
    // ④ 이달 주요 포트
    const P = {}; for (const [side, G] of [['cg', CG], ['cc', CC]]) for (const g of G) for (const p of g.ports) { const v = p.t[cur] || 0; if (v < 0.5) continue; const x = (P[p.port] = P[p.port] || { n: p.port, r: g.reg, cg: 0, cc: 0 }); x[side] += v; }
    const PT = Object.values(P).sort((a, b) => (b.cg + b.cc) - (a.cg + a.cc)).slice(0, 8), pm = PT.length ? PT[0].cg + PT[0].cc : 1;
    const pt = PT.map((p) => `<div class="pt" title="${esc(`${p.n} 도금수출 ${n0(p.cg)}톤 · 컬러수출 ${n0(p.cc)}톤`)}"><span class="n">${esc(p.n)}<small>${esc(p.r)}</small></span><span class="g">${p.cg >= 0.5 ? `<i style="width:${(p.cg / pm * 100).toFixed(1)}%;background:var(--dg)"></i>` : ''}${p.cc >= 0.5 ? `<i style="width:${(p.cc / pm * 100).toFixed(1)}%;background:var(--cc)"></i>` : ''}</span><span class="x">${n0(p.cg + p.cc)}</span></div>`).join('');
    document.getElementById('ct-main').innerHTML = `<div class="kp">${kp}</div><div class="r2">
<div class="card"><h2>지역별 판매계획 <small>톤 · ${ML(cur)} 큰 순 · 막대 = ${M.map(ML).join(' · ')}</small></h2><div class="rg" style="grid-template-rows:32px repeat(${R.length},minmax(0,1fr))">${rg}</div></div>
<div class="col"><div class="card" style="flex:1"><h2>달별 판매계획 <small>톤 · 도금수출은 강종별로 쌓음</small></h2><div class="mo">${mo}</div></div>
<div class="card"><h2>${ML(cur)} 주요 포트 <small>톤 · 큰 순</small>${V3.lgd([['sw', '도금수출', 'background:var(--dg)'], ['sw', '컬러수출', 'background:var(--cc)']])}</h2>${pt || '<p class="err">포트 자료 없음</p>'}</div></div></div>`;
  }
  CT.boot(['pan_sale.enc.json'], (D) => { const S = D.pan_sale; if (!S) { document.getElementById('ct-main').innerHTML = '<div class="err">판매계획 자료가 아직 없습니다.</div>'; return; } draw(S); });
})();
