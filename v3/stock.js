/* 04 소재 · 재고 3판 — 재고 쪽(12/14 사용자 '편성 화면만 빼고 저렇게 구현해' — 시안 m13 · m27 · m28 · m10 · m29)
   숫자는 옛 화면과 같은 자료 · 같은 식(새 정의 없음):
   · 컬러건재 재고 = 옛 planstock.js(계획재 89개 사양, published/planstock.enc.json) + 옛 cbstock.js(컬러건재 전체, cb_stock.enc.json)
       계획재 적정 재고 = tot.tgtN(옛 planstock unlock: target = tgtN || 5,100) · 월말 예상 = tot.endN · 생산 = tot.prodN · 출하 예상 = tot.fcN
       재고 추이 = daily(11월 말 MES 재고 + 매일 생산 − 출하, 출발점 = 첫날 재고 − 첫날 생산 + 첫날 출하: 옛 trend 그대로) + future(점선)
       안전재고 합 · 생산 필요량 = 사양 탭 합계 줄(옛 list9 sumR: 89개 사양 ss · prodP 합) · 판정 = pat.specs[].act
       과잉 · 정체 = cb_stock kpi · grp · top(옛 cbstock kpis · grpCard · topCard) · 전체 사양 판정 = cb_stock specs[].cnt(옛 allCard)
       캘린더 = events(옛 calInit: 생산 실적 · 생산 계획 = 품목 톤 합, 소재 입고 필요 · 발주 마감) · 소재별 = byMat(옛 byMat: 남은 생산 = prodN, 남은 예상 = fcN − shipM)
   · 제품 재고 · 출하 = 옛 integrated.js secStock(published/integrated.enc.json + portal.enc.json)
       재고 = portal.sr.stock(판매생산속보: 실재고 · 상한) · 판매그룹 실제 = portal.stockTrend 'g:그룹' 마지막 날
       주말 예상 = integrated stockWeek 에 portal.stockRoll(어제 실제 + 아침 재계획 생산 − 계획 출고)을 덮어쓴 값(옛 P) · 월말 = stockRoll.month.g
       목표 = stockWeek.tgt · 안전재고 = stockWeek.ss · 상한 = 목표 × (tfRules 상한 일수 ÷ 목표 일수), 없으면 목표 × 1.3(옛 st())
       출하 = sr.ship + groups[].ship(오늘까지 기준 = groups ship.due, 실적 = ship.actual: 옛 shipH 그대로)
   빨강 = 옛 화면에 있던 기준만: 계획재 적정의 150% 넘음(옛 tn) · 과잉 · 정체 재고(옛 kpi bad) · 안전재고 미만 · 상한 넘는 재고 · 출하 기준 대비 90% 미만 · 부족 위험(안전재고 미만 주)
   주별: 10/4~11/29 주는 실제 재고 자료가 없고(stockTrend 는 11/30부터) 옛 주별 표가 그 칸에 4분기 모형 값(stockWeek.v — 컬러 그룹은 생산 없이 출하만, 도금 그룹은 출하 없이 생산만 쌓여 음수 · 5만 톤)을 보여 이 화면은 이달 주만 그림 */
(function () {
  'use strict';
  const { n0, sg, pc, esc } = V3;
  const md = (d) => (d ? `${+String(d).slice(5, 7)}/${+String(d).slice(8, 10)}` : '');
  const mon = (ym) => `${+String(ym).slice(5, 7)}월`;
  const W0 = (x) => `${Math.max(0, Math.min(100, +x || 0)).toFixed(1)}%`;
  const ymd = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const addD = (s, k) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00'); d.setDate(d.getDate() + k); return ymd(d); };
  const dd = (a, b) => (new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5;
  const spec = (s) => { const a = String(s || '').split(' '); return `${a[0]}×${a[1]} ${a[2] || ''}`.trim(); };
  const TIDY = ['전환 검토', '출하 중단', '출하 없음'];
  const tn = (r) => r > 1.5;
  const dR = (a, b) => Math.round(a) - Math.round(b);   // 차이 = 화면에 적힌 두 값(반올림)의 뺄셈
   // 옛 planstock trend: 적정 재고의 150% 넘으면 빨강

  V3.frame({ page: 'mat', title: '소재 · 재고' });
  let D = null, TAB = 0, SUB = [0, 0];
  const HS = [['cb', 'cb-mon', 'cb-spec'], ['pd', 'pd-wk']];
  { const h = location.hash.slice(1); HS.forEach((a, t) => { const i = a.indexOf(h); if (i >= 0) { TAB = t; SUB[t] = i; } }); }
  const setHash = () => { try { history.replaceState(null, '', '#' + HS[TAB][SUB[TAB]]); } catch (e) { /* 무시 */ } };
  V3.on('tab', (i) => { TAB = i; setHash(); render(); });   // 12/15 사용자 '04 소재 · 재고는 소재 빼고 컬러건재 재고 · 제품 재고 · 출하만'
  V3.on('sub', (i) => { SUB[TAB] = i; setHash(); render(); });

  /* ── 공통 부품 ── */
  const kpi = (t, sub, v, s, cls = '', m = '') => `<div class="k ${cls}"><div class="t">${t}${sub ? `<small>${sub}</small>` : ''}</div><div class="v">${v}</div>${m}<div class="s">${s}</div></div>`;
  // 12/19 가동 관제 양식('목표도 같이'): 숫자 밑 막대 = 값, 세로선 = 기준(적정 · 계획), 넘친 몫 빨강
  const mt = (v, tg, over) => { const S = Math.max(v, tg) * 1.12 || 1, ov = over && v > tg; return `<div class="km">${trk({ c: ov ? 'red' : '', f: (ov ? tg : v) / S * 100, x: ov ? [tg / S * 100, v / S * 100] : null, t: [[tg / S * 100]] })}</div>`; };
  const big = (v, u, red) => `<span${red ? ' class="red"' : ''}>${v}<small>${u}</small></span>`;
  const pv = (p, red, pre) => `<span class="p${red ? ' red' : ''}">${pre ? `<small class="pre">${pre}</small>` : ''}${p == null ? '–' : p}<small>%</small></span>`;
  const trk = (o) => `<div class="tr ${o.c || ''}">${o.f != null ? `<i style="width:${W0(o.f)}"></i>` : ''}${o.x ? `<i class="x" style="left:${W0(o.x[0])};width:${W0(o.x[1] - o.x[0])};border-radius:0 7px 7px 0"></i>` : ''}${(o.t || []).map((t) => `<span class="tk${t[1] ? ' ' + t[1] : ''}" style="left:${W0(t[0])}"></span>`).join('')}${o.dm != null ? `<span class="dm" style="left:${W0(o.dm)}"></span>` : ''}</div>`;
  const lg = (items) => `<span class="lgd">${items.map(([k, t, st]) => `<span><i class="k-${k}"${st ? ` style="${st}"` : ''}></i>${t}</span>`).join('')}</span>`;
  const T = (x, y, s, o = {}) => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" text-anchor="${o.a || 'middle'}" font-size="${o.fs || 15}" font-weight="${o.w || 500}" fill="${o.c || 'var(--ink2)'}"${o.halo ? ' stroke="var(--sf)" stroke-width="4" paint-order="stroke"' : ''}>${s}</text>`;
  const ln = (x1, y1, x2, y2, c, w = 1, da = '') => `<line x1="${(+x1).toFixed(1)}" y1="${(+y1).toFixed(1)}" x2="${(+x2).toFixed(1)}" y2="${(+y2).toFixed(1)}" stroke="${c}" stroke-width="${w}"${da ? ` stroke-dasharray="${da}"` : ''}/>`;
  const pts = (a) => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const svg = (w, h, inner, lab) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(lab)}">${inner}</svg>`;
  const yAxis = (sc, x0, x1, Y, fs = 14.5) => sc.ticks.map((v) => ln(x0, Y(v), x1, Y(v), 'var(--grid)') + T(x0 - 8, Y(v) + 5, n0(v), { a: 'end', fs, c: 'var(--ink3)' })).join('');
  const CH = {};   // 그림 = 칸 크기를 잰 뒤 그림(창 크기가 바뀌면 다시)
  const chart = (id, fn) => { CH[id] = fn; return `<div class="ch" data-ch="${id}"></div>`; };
  function drawCharts() { document.querySelectorAll('[data-ch]').forEach((el) => { const f = CH[el.dataset.ch]; const w = el.clientWidth, h = el.clientHeight; if (f && w > 40 && h > 40) el.innerHTML = f(w, h); }); }

  /* ══════════ 컬러건재 재고 ══════════ */
  const P = () => D.planstock, CB = () => D.cb_stock;
  const tgtOf = (O) => O.tot.tgtN || 5100;
  const E0 = (O) => (O.tot.endN ? O.tot.endN[0] : O.tot.end[0]);
  const pat = (O) => (O.pat && O.pat.specs ? O.pat.specs.map((x, i) => ({ ...x, i, sp: (O.specs[i] || {}).spec, mat: (O.specs[i] || {}).mat })) : []);
  const sum = (a, f) => a.reduce((q, x) => q + (+f(x) || 0), 0);

  // ── 재고 수준(시안 m13) ──
  function cbLevel() {
    const O = P(), C = CB(), K = C.kpi, Tt = O.tot, tg = tgtOf(O), L = pat(O), e0 = E0(O), M0 = mon(O.month);
    const ovn = sum(C.grp, (g) => g.ovn), need = L.filter((x) => x.act === '생산 필요');
    const kp = kpi('컬러건재 재고', `${md(C.asof)} 아침 MES`, big(n0(K.stock), '톤') + `<span class="p">${K.mon.toFixed(1)}<small>개월</small></span>`, `월 판매 <b>${n0(K.m3)}톤</b> · 90일 넘음 <b>${n0(K.o90)}톤</b>(${pc(K.o90, K.stock)}%)`)
      + kpi('계획재 재고', `${O.n}개 사양 · ${md(O.asOf)}`, big(n0(Tt.stock), '톤', tn(Tt.stock / tg)) + pv(pc(Tt.stock, tg), tn(Tt.stock / tg), '적정의'), `적정 재고 <b>${n0(tg)}톤</b> · ${M0} 말 예상 <b>${n0(e0)}톤</b>`, '', mt(Tt.stock, tg, 1))
      + kpi('과잉 · 정체 재고', `${ovn}개 사양`, big(n0(K.ov), '톤', true) + pv(pc(K.ov, K.stock), true, '전체의'), `과잉 ${C.overM}개월치 이상 · 정체 6개월 판매 없음`)
      + kpi('생산 필요 사양', `계획재 ${O.n}개 사양 중`, big(need.length, '개'), `${M0} 생산 필요량 <b>${n0(sum(L, (x) => (x.prodP || [])[0]))}톤</b>`);
    const fN = (Tt.fcN || Tt.fc)[0], pN = (Tt.prodN || Tt.prod)[0];
    const main = `<div class="card" id="s-tr"><h2>계획재 재고 추이 <small>${O.n}개 사양 · 톤 · 실선 = 실적 · 점선 = 예상</small></h2>
${chart('trend', chTrend)}
<div class="pg"><div><span class="n">${M0} 생산</span>${trk({ c: 'cc', f: pc(Tt.prodM, pN) })}<span class="x">실적 <b>${n0(Tt.prodM)}</b> / 예상 ${n0(pN)}톤</span></div>
<div><span class="n">${M0} 출하</span>${trk({ c: 'gy', f: pc(Tt.shipM, fN) })}<span class="x">실적 <b>${n0(Tt.shipM)}</b> / 예상 ${n0(fN)}톤</span></div></div></div>`;
    const top = C.top.rows.slice(0, 8), mxT = Math.max(...top.map((x) => Math.max(x[5], x[6] * C.overM))) * 1.04;
    const ov = `<div class="card" id="s-ov"><h2>과잉 · 정체 재고 큰 사양 <small>${n0(C.top.n)}개 중 재고 많은 순 ${top.length}개 · 세로선 = ${C.overM}개월치</small></h2><div class="lst">
<div class="rk h"><span>두께×폭 · 상도색상</span><span>소재구분</span><span></span><span>재고 · 개월수</span></div>
${top.map((x) => `<div class="rk"><span class="n">${x[0]}×${x[1]} ${esc(x[2])}</span><span class="g">${esc(x[3])}</span>${trk({ c: 'gy', f: x[5] / mxT * 100, t: x[6] ? [[x[6] * C.overM / mxT * 100]] : [] }).replace('class="tr gy"', 'class="tr"')}<span class="x"><b>${n0(x[5])}톤</b> · ${x[8] != null ? x[8].toFixed(1) + '개월' : '판매 없음'}</span></div>`).join('')}</div></div>`;
    const nd = need.slice().sort((a, b) => b.day - a.day).slice(0, 8), mxN = Math.max(1, ...nd.map((x) => Math.max(x.stock, x.ss))) * 1.04;
    const nl = `<div class="card" id="s-nl"><h2>생산 필요 사양 <small>${need.length}개 중 월평균 출하 큰 순 ${nd.length}개 · 세로선 = 안전재고</small></h2><div class="lst">
<div class="rk h"><span>두께×폭 · 색상</span><span>소재</span><span></span><span>재고 / 안전재고</span></div>
${nd.map((x) => { const lo = x.stock < x.ss; return `<div class="rk${lo ? ' lo' : ''}"><span class="n">${esc(spec(x.sp))}</span><span class="g">${esc(x.mat || '')}</span>${trk({ f: x.stock / mxN * 100, t: [[x.ss / mxN * 100]] }).replace('<i ', lo ? '<i class="x" ' : '<i ')}<span class="x"><b>${n0(x.stock)}</b> / ${n0(x.ss)}${lo ? ` <b>−${n0(dR(x.ss, x.stock))}</b>` : '톤'}</span></div>`; }).join('')}</div></div>`;
    // 확인할 것(규칙에 걸린 것만): 계획재 · 월말 예상 적정의 150% 넘음(옛 tn 빨강 기준) · 안전재고 미만 사양 · 과잉 · 정체 재고
    const Ck = [], lo = L.filter((x) => !TIDY.includes(x.act) && x.stock < x.ss);
    if (tn(Tt.stock / tg)) Ck.push([1, '계획재 재고', `${n0(Tt.stock)} / 적정 ${n0(tg)}톤`, `초과 ${n0(Tt.stock - tg)}톤`, '#s-tr', '재고 추이']);
    if (tn(e0 / tg)) Ck.push([2, `${M0} 말 예상`, `${n0(e0)} / 적정 ${n0(tg)}톤`, `초과 ${n0(e0 - tg)}톤`, '#s-tr', '재고 추이']);
    if (lo.length) Ck.push([1, '안전재고 미만 사양', `${lo.length}개 · 재고 0 ${lo.filter((x) => x.stock <= 0.05).length}개`, `부족 ${n0(sum(lo, (x) => x.ss - x.stock))}톤`, '#s-nl', '생산 필요 사양']);
    if (K.ov > 0.5) Ck.push([2, '과잉 · 정체 재고', `${ovn}개 사양 · 전체의 ${pc(K.ov, K.stock)}%`, `${n0(K.ov)}톤`, '#s-ov', '큰 사양']);
    return `<div class="kp">${kp}</div>${V3.chk(Ck)}<div class="mid">${main}<div class="side">${ov}${nl}</div></div>`;
  }
  function chTrend(w, h) {
    const O = P(), D0 = O.daily, Tt = O.tot, tg = tgtOf(O), L = pat(O), ssT = sum(L, (x) => x.ss);
    const d00 = addD(D0.days[0], -1), days = [d00, ...D0.days], st = [Math.round((D0.stock[0] - D0.prod[0] + D0.ship[0]) * 10) / 10, ...D0.stock];
    const fut = D0.future || [], all = [...days, ...fut.map((x) => x[0])], na = days.length;
    const i0 = O.months.indexOf(O.month), ME = (Tt.endN || []).slice(1).map((v, k) => [mon(O.months[i0 + k + 1]) + ' 말', v]), e0 = E0(O);
    const L0 = 62, R = 14, T0 = 46, B = 30, xa = L0 + (w - L0 - R) * (ME.length ? (w < 640 ? 0.5 : 0.63) : 1);
    const X = (i) => L0 + 8 + (xa - L0 - 8) * i / Math.max(1, all.length - 1), XM = (k) => xa + (w - R - 34 - xa) * (k + 1) / Math.max(1, ME.length);
    const vals = [...st, ...fut.map((x) => x[1]), ...ME.map((x) => x[1]), tg, e0], sc = UI.scale(Math.max(...vals) * 1.1, 0, 4), Y = (v) => T0 + (h - T0 - B) * (1 - v / sc.hi);
    let g = '';
    if (ME.length) g += `<rect x="${xa}" y="${T0 - 30}" width="${w - R - xa}" height="${h - B - T0 + 30}" fill="var(--sf2)"/>`;
    g += yAxis(sc, L0, w - R, Y);
    const yb = Y(0), ac = st.map((v, i) => [X(i), Y(v)]), fc = [[X(na - 1), Y(st[na - 1])], ...fut.map((f, j) => [X(na + j), Y(f[1])])];
    g += `<polygon points="${pts([[ac[0][0], yb], ...ac, [ac[ac.length - 1][0], yb]])}" fill="var(--cc-t)"/>`;
    if (fut.length) g += `<polygon points="${pts([[fc[0][0], yb], ...fc, [fc[fc.length - 1][0], yb]])}" fill="var(--cc-t)" opacity=".5"/>`;
    const xn = X(na - 1);
    g += ln(xn, T0 - 30, xn, yb, 'var(--ink3)', 1.2, '4 4') + T(xn - 8, T0 - 12, `실적 ${md(days[na - 1])}까지`, { a: 'end', w: 700, c: 'var(--ink)' }) + (fut.length ? T(xn + 8, T0 - 12, `${mon(O.month)} 예상`, { a: 'start', w: 700, c: 'var(--ink)' }) : '');
    if (ME.length) g += T((xa + w - R) / 2, T0 - 12, `${ME[0][0].replace(' 말', '')}~${ME[ME.length - 1][0].replace(' 말', '')} 월말 예상`, { w: 700, c: 'var(--ink)' });
    g += ln(L0, Y(tg), w - R, Y(tg), 'var(--mark)', 2.5, '9 6') + T(L0 + 10, Y(tg) - 8, `적정 재고 ${n0(tg)}`, { a: 'start', w: 800, c: 'var(--ink)', halo: 1 });
    if (ssT) g += ln(L0, Y(ssT), w - R, Y(ssT), 'var(--ink2)', 2, '2 4') + T(L0 + 10, Y(ssT) - 8, `안전재고 합 ${n0(ssT)}`, { a: 'start', w: 700, c: 'var(--ink)', halo: 1 });
    g += `<polyline points="${pts(ac)}" fill="none" stroke="var(--cc)" stroke-width="3" stroke-linejoin="round"/>`;
    if (fut.length) g += `<polyline points="${pts(fc)}" fill="none" stroke="var(--cc)" stroke-width="3" stroke-dasharray="3 5" stroke-linecap="round"/>`;
    g += T(X(0) + 4, Y(st[0]) + 24, `${mon(d00)} 말 ${n0(st[0])}`, { a: 'start', w: 800, c: 'var(--ink)', halo: 1 });
    g += `<circle cx="${xn}" cy="${Y(st[na - 1])}" r="5" fill="var(--cc)"/>`;
    if (fut.length) { let j = 0; fut.forEach((f, k) => { if (f[1] > fut[j][1]) j = k; }); const fx = X(na + j), fy = Y(fut[j][1]);
      g += `<circle cx="${fx}" cy="${fy}" r="5" fill="var(--dot)" stroke="var(--cc)" stroke-width="2.5"/>` + T(fx, fy - 12, `${md(fut[j][0])} ${n0(fut[j][1])}`, { w: 800, c: 'var(--ink)', halo: 1 }); }
    if (ME.length) {
      const P9 = [[xa, Y(e0)], ...ME.map((m, k) => [XM(k), Y(m[1])])];
      g += `<polyline points="${pts(P9)}" fill="none" stroke="var(--cc)" stroke-width="2.5" stroke-dasharray="3 5"/>`;
      [[`${mon(O.month)} 말`, e0], ...ME].forEach(([lab, v], k) => { const x = k ? XM(k - 1) : xa, y = Y(v);
        g += ln(x, Y(tg), x, y, 'var(--ink2)', 1.5) + `<circle cx="${x}" cy="${y}" r="6" fill="var(--dot)" stroke="var(--cc)" stroke-width="3"/>`
          + T(x + (k ? 0 : 10), y - 13, n0(v), { a: k ? 'middle' : 'start', fs: 17, w: 800, c: tn(v / tg) ? 'var(--bad)' : 'var(--ink)', halo: 1 })
          + T(x - 6, (y + Y(tg)) / 2 + 5, `${k ? '' : '적정 '}${sg(v - tg)}`, { a: 'end', fs: 14.5, w: 700, c: 'var(--ink2)', halo: 1 })
          + T(x, h - 8, lab, { w: 700, c: 'var(--ink)' }); });
    }
    const lab = [], stp = Math.max(6, Math.ceil(48 / Math.max(1, X(1) - X(0)))); for (let i = 0; i < na + fut.length; i += stp) lab.push(i);   // 날짜 글끼리 48px 넘게
    lab.forEach((i) => { if (Math.abs(X(i) - xn) > 46 && X(i) < xa - 40) g += T(X(i), h - 8, md(all[i]), { c: 'var(--ink3)' }); });
    g += T(xn, h - 8, md(days[na - 1]), { w: 800, c: 'var(--ink)' });
    return svg(w, h, g, '계획재 재고 추이');
  }

  // ── 월별 생산량(시안 m27) ──
  function cbMonth() {
    const O = P(), Tt = O.tot, tg = tgtOf(O), M0 = mon(O.month), i0 = O.months.indexOf(O.month);
    const pN = (Tt.prodN || [])[0], fN = (Tt.fcN || [])[0], e0 = E0(O), EN = Tt.endN || [], kL = EN.length - 1, eL = EN[kL];
    const kp = kpi(`${M0} 생산`, `계획재 ${O.n}개 사양`, big(n0(pN), '톤') + pv(pc(Tt.prodM, pN), false, '실적'), `실적 <b>${n0(Tt.prodM)}톤</b>(${md(O.asOf)}까지) · 남은 생산 <b>${n0(pN - Tt.prodM)}톤</b>`, '', mt(Tt.prodM, pN, 0))
      + kpi(`${M0} 출하 예상`, '최근 3달 출하 속도', big(n0(fN), '톤') + pv(pc(Tt.shipM, fN), false, '실적'), `실적 <b>${n0(Tt.shipM)}톤</b> · 남은 예상 <b>${n0(fN - Tt.shipM)}톤</b>`, '', mt(Tt.shipM, fN, 0))
      + kpi(`${M0} 말 재고 예상`, `지금 ${n0(Tt.stock)}톤`, big(n0(e0), '톤', tn(e0 / tg)) + pv(pc(e0, tg), tn(e0 / tg), '적정의'), `적정 재고 <b>${n0(tg)}톤</b> · 적정 대비 <b>${sg(e0 - tg)}톤</b>`, '', mt(e0, tg, 1))
      + kpi(`${mon(O.months[i0 + kL])} 말 재고 예상`, '생산 · 출하 반영', big(n0(eL), '톤', tn(eL / tg)) + pv(pc(eL, tg), tn(eL / tg), '적정의'), `적정 대비 <b>${sg(eL - tg)}톤</b> · ${M0} 말보다 <b>${sg(eL - e0)}톤</b>`, '', mt(eL, tg, 1));
    const main = `<div class="card"><h2>월별 생산 · 출하와 월말 재고 <small>계획재 ${O.n}개 사양 · 톤</small></h2>${chart('months', chMonths)}</div>`;
    const cal = `<div class="card"><h2>${M0} 계획재 캘린더 <small>날짜별 생산 톤 · 소재 입고 필요 · 발주 마감</small>${lg([['sq', '생산 실적', 'background:var(--cc)'], ['sq', '생산 계획', 'background:var(--cc-t)']])}</h2>${calendar(O)}</div>`;
    const B = O.byMat.slice().sort((a, b) => b.stock - a.stock), S = (k) => sum(B, (b) => b[k]);
    const one = (lab, n, pa, pp, sa, sp, e, t, cls) => { const mx = Math.max(e, t) * 1.05 || 1;
      return `<tr${cls ? ` class="${cls}"` : ''}><td class="nm">${lab}</td><td>${n}</td>`
        + `<td><div class="cb">${trk({ c: 'cc', f: pc(pa, pp) })}<span><b>${n0(pa)}</b> / ${n0(pp)}</span></div></td>`
        + `<td><div class="cb">${trk({ c: 'gy', f: pc(sa, sp) })}<span><b>${n0(sa)}</b> / ${n0(sp)}</span></div></td>`
        + `<td><div class="cb">${trk({ f: e / mx * 100, t: [[t / mx * 100]] }).replace('<i ', tn(e / t) ? '<i class="x" ' : '<i ')}<span><b class="${tn(e / t) ? 'red' : ''}">${n0(e)}</b> / ${n0(t)}</span></div></td></tr>`; };
    const rows = B.map((b) => one(esc(b.mat), b.n, b.prodM, b.prodM + b.prodN, b.shipM, b.shipM + Math.max(0, (b.fcN || 0) - (b.shipM || 0)), b.endN != null ? b.endN : b.end, b.tgtN)).join('')
      + one('계', S('n'), S('prodM'), S('prodM') + S('prodN'), S('shipM'), S('shipM') + Math.max(0, S('fcN') - S('shipM')), S('endN'), S('tgtN'), 'sum');
    const tb = `<div class="card"><h2>소재별 ${M0} <small>막대 = 실적 / 계획 · 세로선 = 적정 재고</small></h2><div class="tw tf"><table class="t9"><thead><tr><th>소재</th><th>사양</th><th>생산 실적 / 계획</th><th>출하 실적 / 예상</th><th>${M0} 말 / 적정</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    return `<div class="kp">${kp}</div><div class="mid w2">${main}<div class="side ra">${cal}${tb}</div></div>`;
  }
  function calendar(O) {
    const ym = O.month, y = +ym.slice(0, 4), m = +ym.slice(5, 7), nd = new Date(y, m, 0).getDate(), first = (new Date(y, m - 1, 1).getDay() + 6) % 7, today = UI.today(O.today || O.asOf);
    const by = {}; O.events.filter((e) => e.d.slice(0, 7) === ym).forEach((e) => (by[e.d] = by[e.d] || []).push(e));
    let h = ['월', '화', '수', '목', '금', '토', '일'].map((x) => `<div class="wd">${x}</div>`).join('') + '<div class="d e"></div>'.repeat(first);
    for (let i = 1; i <= nd; i++) {
      const d = `${ym}-${String(i).padStart(2, '0')}`, E = by[d] || [], wd = (first + i - 1) % 7;
      const pr = E.filter((e) => e.kind === 'prod' || e.kind === 'done'), t = sum(pr, (e) => sum(e.items || [], (x) => x[3])), done = pr.some((e) => e.kind === 'done');
      const ev = ['arrive', 'order'].map((kd) => { const a = E.filter((e) => e.kind === kd); if (!a.length) return '';   // 같은 날 같은 종류는 한 칸(소재 이름 · 톤 합) — 칸 안에 두 줄
        const tt = a.map((e) => `${e.order.kind} ${n0(e.t)}톤 ${kd === 'order' ? '발주 마감' : '입고 필요'}`).join(' · ');
        return `<span class="ev${kd === 'order' ? ' od' : ''}" title="${esc(tt)}">${esc([...new Set(a.map((e) => e.order.kind))].join(' · '))}</span><span class="ev${kd === 'order' ? ' od' : ''}" title="${esc(tt)}">${n0(sum(a, (e) => e.t))} ${kd === 'order' ? '발주' : '입고'}</span>`; }).join('');
      h += `<div class="d${wd > 4 ? ' we' : ''}${d === today ? ' td' : ''}"><span class="r1"><span class="dn">${d === today ? '오늘 ' : ''}${i}</span>${t >= 0.5 ? `<span class="pt ${done ? 'dn2' : 'pl'}">${n0(t)}</span>` : ''}</span>${ev}</div>`;
    }
    return `<div class="cal" style="grid-template-rows:auto repeat(${Math.ceil((first + nd) / 7)},minmax(0,1fr))">${h}</div>`;
  }
  function chMonths(w, h) {
    const O = P(), Tt = O.tot, tg = tgtOf(O), i0 = O.months.indexOf(O.month), EN = Tt.endN || [], n = EN.length;
    const M = EN.map((e, k) => ({ lab: mon(O.months[i0 + k]), pr: Tt.prodN[k], sh: Tt.fcN[k], e }));
    const L0 = 64, R = 16, hb = Math.round(h * 0.6), T0 = 34, B1 = 52, gw = (w - L0 - R) / n, bw = Math.min(82, gw * 0.36);
    const sc = UI.scale(Math.max(...M.map((x) => Math.max(x.pr, x.sh))) * 1.1, 0, 5), Y = (v) => T0 + (hb - B1 - T0) * (1 - v / sc.hi);
    let g = T(L0 - 50, 18, '월 생산 · 출하', { a: 'start', w: 700, c: 'var(--ink)' }) + yAxis(sc, L0, w - R, Y);
    M.forEach((x, k) => { const cx = L0 + gw * (k + 0.5), xp = cx - bw - 5, xs = cx + 5, y0 = Y(0);
      if (k) g += ln(L0 + gw * k, T0, L0 + gw * k, hb - 8, 'var(--grid)');
      const bar = (x0, v, c) => `<rect x="${x0}" y="${Y(v)}" width="${bw}" height="${y0 - Y(v)}" fill="${c}" rx="2"/>`;
      if (k === 0) {
        g += bar(xp, x.pr, 'var(--cc-t)') + bar(xp, Tt.prodM, 'var(--cc)') + bar(xs, x.sh, 'var(--grid)') + bar(xs, Tt.shipM, 'var(--ink3)');
        const rest = (x0, a, b) => (Y(b) - Y(a) > 46 && bw >= 38 ? T(x0 + bw / 2, (Y(a) + Y(b)) / 2 - 2, '남은', { fs: 13.5, w: 700, c: 'var(--ink)' }) + T(x0 + bw / 2, (Y(a) + Y(b)) / 2 + 15, n0(a - b), { fs: 13.5, w: 800, c: 'var(--ink)' }) : '');
        g += rest(xp, x.pr, Tt.prodM) + rest(xs, x.sh, Tt.shipM);
        g += T(xp + bw / 2, Y(Tt.prodM) + 22, n0(Tt.prodM), { fs: 14.5, w: 800, c: '#fff' }).replace('fill="#fff"', `fill="${Y(Tt.prodM) + 26 < y0 ? '#fff' : 'var(--ink)'}"`)
          + T(xs + bw / 2, Y(Tt.shipM) + 22, n0(Tt.shipM), { fs: 14.5, w: 800, c: '#fff' }).replace('fill="#fff"', `fill="${Y(Tt.shipM) + 26 < y0 ? '#fff' : 'var(--ink)'}"`);
      } else g += bar(xp, x.pr, 'var(--cc)') + bar(xs, x.sh, 'var(--ink3)');
      g += T(xp + bw / 2, Y(x.pr) - 8, n0(x.pr), { fs: 16, w: 800, c: 'var(--ink)' }) + T(xs + bw / 2, Y(x.sh) - 8, n0(x.sh), { fs: 16, w: 800, c: 'var(--ink)' });
      g += T(xp + bw / 2, y0 + 20, '생산') + T(xs + bw / 2, y0 + 20, '출하') + T(cx, y0 + 43, k === 0 ? `${x.lab} (${md(O.asOf)}까지 실적)` : x.lab, { fs: 16, w: 800, c: 'var(--ink)' });
    });
    // 아래: 월말 재고
    const t2 = hb + 40, b2 = h - 34, vs = [...M.map((x) => x.e), tg], lo = Math.min(...vs), hi = Math.max(...vs), sc2 = UI.scale(hi * 1.06, Math.max(0, lo - (hi - lo) * 0.35), 3), Y2 = (v) => t2 + (b2 - t2) * (1 - (v - sc2.lo) / (sc2.hi - sc2.lo || 1));
    g += ln(L0 - 50, hb + 6, w - R, hb + 6, 'var(--line)') + T(L0 - 50, hb + 28, '월말 재고', { a: 'start', w: 700, c: 'var(--ink)' }) + yAxis(sc2, L0, w - R, Y2);
    g += ln(L0, Y2(tg), w - R, Y2(tg), 'var(--mark)', 2.5, '9 6') + T(w - R - 4, Y2(tg) + 20, `적정 재고 ${n0(tg)}`, { a: 'end', w: 800, c: 'var(--ink)', halo: 1 });
    const pp = M.map((x, k) => [L0 + gw * (k + 0.5), Y2(x.e)]);
    g += `<polyline points="${pts(pp)}" fill="none" stroke="var(--cc)" stroke-width="3"/>`;
    M.forEach((x, k) => { const [cx, cy] = pp[k];
      g += ln(cx, Y2(tg), cx, cy, 'var(--ink2)', 1.5) + `<circle cx="${cx}" cy="${cy}" r="6.5" fill="var(--dot)" stroke="var(--cc)" stroke-width="3"/>`
        + T(cx, cy - 13, n0(x.e), { fs: 17, w: 800, c: tn(x.e / tg) ? 'var(--bad)' : 'var(--ink)', halo: 1 }) + T(cx + 10, (cy + Y2(tg)) / 2 + 5, `${k ? '' : '적정 '}${sg(x.e - tg)}`, { a: 'start', w: 700, halo: 1 })
        + T(cx, h - 8, `${x.lab} 말`, { w: 800, c: 'var(--ink)' }); });
    return svg(w, h, g, '월별 생산 · 출하와 월말 재고');
  }

  // ── 사양(시안 m28) ──
  function specGroups(O, L) {
    const M = O.pat.months || [], m3 = M.slice(0, 3).map((m) => `${mon(m)} 생산`);
    const G = [['생산 필요', (x) => x.act === '생산 필요'], ...m3.map((a) => [a, (x) => x.act === a]),
      [`${mon(M[3] || '')}~ 생산`, (x) => /월 생산$/.test(x.act) && !m3.includes(x.act)], ['두 달 안 생산 없음', (x) => x.act === '두 달 안 생산 없음'],
      ['재고 과다', (x) => x.act === '재고 과다'], ['전환 검토 · 출하 중단', (x) => TIDY.includes(x.act)]];
    const used = new Set(), out = G.map(([lab, f]) => { const a = L.filter((x) => !used.has(x.i) && f(x)); a.forEach((x) => used.add(x.i)); return { lab, a }; });
    const rest = L.filter((x) => !used.has(x.i)); if (rest.length) out.push({ lab: '그 밖', a: rest });
    const last = M.length > 3 ? `${mon(M[3])}~${mon(M[M.length - 1])} 생산` : '';
    out.forEach((g) => { if (/~ 생산$/.test(g.lab)) g.lab = last || g.lab; });
    return out.filter((g) => g.a.length);
  }
  function cbSpec() {
    const O = P(), C = CB(), L = pat(O), tg = tgtOf(O), stock = sum(L, (x) => x.stock), ssT = sum(L, (x) => x.ss);
    const live = L.filter((x) => !TIDY.includes(x.act)), over = live.filter((x) => x.tgt > 0 && x.stock > x.tgt), lo = live.filter((x) => x.stock < x.ss), z = live.filter((x) => x.stock <= 0.05), ex = L.filter((x) => x.act === '재고 과다'), td = L.filter((x) => TIDY.includes(x.act));
    const nTd = (k) => L.filter((x) => x.act === k).length;
    const kp = kpi('계획재 재고', `${O.n}개 사양 · ${md(O.asOf)}`, big(n0(stock), '톤', tn(stock / tg)) + pv(pc(stock, tg), tn(stock / tg), '적정의'), `적정 재고 <b>${n0(tg)}톤</b> · 안전재고 합 <b>${n0(ssT)}톤</b>`, '', mt(stock, tg, 1))
      + kpi('적정 넘는 사양', '재고 > 적정 재고', big(over.length, '개'), `재고 과다 판정 <b>${ex.length}개 · ${n0(sum(ex, (x) => x.stock))}톤</b>`)
      + kpi('안전재고 미만 사양', '재고 < 안전재고', big(lo.length, '개', lo.length > 0), `재고 0 <b>${z.length}개</b> · 생산 필요 판정 <b>${nTd('생산 필요')}개</b>`)
      + kpi('전환 검토 · 출하 중단', `${nTd('전환 검토')} + ${td.length - nTd('전환 검토')}개`, big(td.length, '개'), `재고 <b>${n0(sum(td, (x) => x.stock))}톤</b>`);
    const main = `<div class="card"><h2>사양별 재고 ÷ 적정 재고 <small>점 = 사양 · 크기 = 재고</small>${lg([['sq', '안전재고 미만', 'background:var(--warn);border-radius:50%'], ['sq', '안전재고 ~ 적정', 'background:var(--cc-m);border-radius:50%'], ['sq', '적정 넘음', 'background:var(--cc);border-radius:50%']])}</h2>${chart('strip', chStrip)}</div>`;
    const top = L.filter((x) => x.tgt > 0).sort((a, b) => (b.stock - b.tgt) - (a.stock - a.tgt)).slice(0, 8), mx = Math.max(...top.map((x) => x.stock)) * 1.04;
    const ov = `<div class="card"><h2>적정 재고보다 많이 넘는 사양 <small>넘는 톤 큰 ${top.length}개 · 세로선 = 적정 재고</small></h2><div class="lst">
<div class="rk c5 h"><span>두께×폭 · 색상</span><span>소재</span><span>판정</span><span></span><span>재고 / 적정</span></div>
${top.map((x) => `<div class="rk c5"><span class="n">${esc(spec(x.sp))}</span><span class="g">${esc(x.mat || '')}</span><span class="g">${esc(x.act)}</span>${trk({ f: x.stock / mx * 100, t: [[x.tgt / mx * 100]] })}<span class="x"><b>${n0(x.stock)}</b> / ${n0(x.tgt)}톤</span></div>`).join('')}</div></div>`;
    const tr = C.specs.map((g) => { const c = g.cnt || {}, nz = g.g === '사양표 밖' ? null : c['재고 없음'] || 0, rest = g.rows.length - (c['과잉'] || 0) - (c['정체'] || 0) - (nz || 0);
      return `<tr><td class="nm">${esc(g.lab)}</td><td><b>${n0(g.rows.length)}</b></td><td>${n0(c['과잉'])}</td><td>${n0(c['정체'])}</td><td>${nz == null ? '–' : n0(nz)}</td><td class="mu">${n0(rest)}</td></tr>`; }).join('');
    const tb = `<div class="card"><h2>컬러건재 전체 사양 판정 <small>${md(C.asof)} 아침 MES · 과잉 = ${C.overM}개월치 이상 · 정체 = 6개월 판매 없음</small></h2><div class="tw tf"><table class="t9"><thead><tr><th>구분</th><th>사양</th><th>과잉</th><th>정체</th><th>재고 없음</th><th>그 밖</th></tr></thead><tbody>${tr}</tbody></table></div></div>`;
    return `<div class="kp">${kp}</div><div class="mid sp">${main}<div class="side ra">${ov}${tb}</div></div>`;
  }
  function chStrip(w, h) {
    const O = P(), L = pat(O), G = specGroups(O, L);
    const LW = Math.min(250, Math.max(200, w * 0.26)), cz = 64, cn = 74, x0 = LW + cz, x1 = w - cn - 6, T0 = 30, B = 32, rh = (h - T0 - B) / G.length;
    const R = L.filter((x) => x.tgt > 0 && x.stock > 0.05).map((x) => x.stock / x.tgt), lo = Math.min(0.08, Math.min(...R) * 0.8), hi = Math.max(10, Math.min(60, Math.max(...R) * 1.25));
    const X = (r) => x0 + 14 + (x1 - x0 - 28) * (Math.log(Math.max(lo, r)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
    const mxS = Math.max(...L.map((x) => x.stock)), rad = (s) => 3.5 + 11 * Math.sqrt(Math.max(0, s) / mxS);
    let g = '';
    G.forEach((r, k) => { if (k % 2 === 0) g += `<rect x="0" y="${T0 + rh * k}" width="${w}" height="${rh}" fill="var(--sf2)"/>`; });
    g += ln(x0, T0 - 6, x0, h - B, 'var(--line)') + ln(x1, T0 - 6, x1, h - B, 'var(--line)', 1, '3 4') + ln(LW, T0 - 6, LW, h - B, 'var(--line)');
    const tk = [[0.1, 0.3, 1, 3, 10, 30], [0.1, 1, 10]].map((a) => a.filter((t) => t <= hi && t >= lo)).find((a, j) => j === 1 || a.every((t, i) => !i || X(t) - X(a[i - 1]) > 64));
    tk.forEach((t) => { if (t !== 1) g += ln(X(t), T0 - 6, X(t), h - B, 'var(--grid)'); g += T(X(t), h - 9, `${n0(t * 100)}%`, { w: t === 1 ? 800 : 500, c: t === 1 ? 'var(--ink)' : 'var(--ink3)' }); });
    g += ln(X(1), T0 - 6, X(1), h - B, 'var(--mark)', 2.5, '7 5');
    g += T(LW + cz / 2, T0 - 12, '재고 0', { w: 700, c: 'var(--ink)' }) + T(X(1), T0 - 12, '적정 재고', { w: 700, c: 'var(--ink)' }) + T(x1 + cn / 2 + 3, T0 - 12, '적정 없음', { w: 700, c: 'var(--ink)' });
    G.forEach((r, k) => { const cy = T0 + rh * (k + 0.5), a = r.a;
      g += T(LW / 2, cy - 3, `${esc(r.lab)} ${a.length}개`, { fs: 16, w: 800, c: 'var(--ink)' }) + T(LW / 2, cy + 18, `<tspan font-weight="800" fill="var(--ink)">${n0(sum(a, (x) => x.stock))}</tspan> / ${n0(sum(a, (x) => x.tgt))}톤`, { fs: 15 });
      const zr = a.filter((x) => x.tgt > 0 && x.stock <= 0.05).length, nt = a.filter((x) => !(x.tgt > 0)).length;
      if (zr) g += `<circle cx="${LW + cz / 2}" cy="${cy}" r="15" fill="var(--warn)"/>` + T(LW + cz / 2, cy + 5.5, zr, { fs: 15.5, w: 800, c: 'var(--sf)' });
      if (nt) g += `<circle cx="${x1 + cn / 2 + 3}" cy="${cy}" r="15" fill="var(--grid)"/>` + T(x1 + cn / 2 + 3, cy + 5.5, nt, { fs: 15.5, w: 800, c: 'var(--ink)' });
      a.filter((x) => x.tgt > 0 && x.stock > 0.05).sort((p, q) => q.stock - p.stock).forEach((x, j) => {
        const c = x.stock < x.ss ? 'var(--warn)' : x.stock <= x.tgt ? 'var(--cc-m)' : 'var(--cc)', jy = ((j * 7) % 5 - 2) * Math.min(9, rh / 7);
        g += `<circle cx="${X(x.stock / x.tgt).toFixed(1)}" cy="${(cy + jy).toFixed(1)}" r="${rad(x.stock).toFixed(1)}" fill="${c}" fill-opacity=".85" stroke="var(--sf)" stroke-width="1"><title>${esc(spec(x.sp))} 재고 ${n0(x.stock)}톤 / 적정 ${n0(x.tgt)}톤 · 안전재고 ${n0(x.ss)}톤 · ${esc(x.act)}</title></circle>`; });
    });
    return svg(w, h, g, '사양별 재고 ÷ 적정 재고');
  }

  /* ══════════ 제품 재고 · 출하 ══════════ */
  const GK = { G: ['G수출', 'G국내', 'G자동차'], C: ['C건재', 'C수출'] }, GNM = { G수출: '도금수출', G국내: '도금국내', G자동차: '자동차', C건재: '컬러건재', C수출: '컬러수출·가전', 자가재: '자가재' };
  const SHK = { 도금판매: ['G국내', '도금국내', 'G'], 도금수출: ['G수출', '도금수출', 'G'], 자동차강판: ['G자동차', '자동차', 'G'], 컬러수출: ['C수출', '컬러수출', 'C'], 컬러건재: ['C건재', '컬러건재', 'C'] };
  let PX = null;
  function pdPrep() {   // 옛 integrated.js secStock 앞부분과 같은 값
    if (PX && PX.D === D) return PX;
    const I = D.integrated, PT = D.portal, V = I.rec && I.variants[I.rec] ? I.rec : Object.keys(I.variants)[0], P0 = I.variants[V], Wk = I.weeks, today = UI.today(I.asOf), SRL = PT.stockRoll;
    let rows = P0.stockWeek.map((r) => { const v = SRL && SRL.v && SRL.v[r.k]; return v ? { ...r, v: Wk.map((d, i) => { const j = SRL.weeks.indexOf(d); return j >= 0 && v[j] != null ? v[j] : r.v[i]; }), roll: true } : r; }).filter((r) => !/^(FH|컬러 구매)/.test(r.k));
    const selfR = rows.filter((r) => /^자가재 /.test(r.k));
    if (selfR.length > 1) rows.splice(rows.indexOf(selfR[0]), selfR.length, { k: '자가재', v: selfR[0].v.map((_, i) => selfR.reduce((a, r) => a + (r.v[i] || 0), 0)) });
    const sv = SRL && SRL.v && SRL.v.G자가재, s0 = rows.find((r) => r.k === '자가재');
    if (sv && s0) s0.v = Wk.map((d, i) => { const j = SRL.weeks.indexOf(d); return j >= 0 && sv[j] != null ? sv[j] : s0.v[i]; });
    const wi = Math.max(0, Wk.findIndex((d) => d >= today));
    const cap = (r, i) => { if (!r.tgt) return null; const TR = I.tfRules || {}, dy = (TR.days || {})[r.k], tg = (TR.target || {})[r.k]; return r.tgt[i] * (dy && tg ? dy / tg : 1.3); };
    const st = (r, i) => { const v = r.v[i]; if (v < 0 || (r.ss && r.ss[i] && v < r.ss[i])) return 'bad'; if (r.tgt && v < r.tgt[i] * 0.9) return 'warn'; if (r.tgt && v > cap(r, i)) return 'over'; return 'ok'; };
    const ACT = {}; (PT.stockTrend || []).forEach(([d, k, t]) => { const g = k.startsWith('g:') ? k.slice(2) : k === '도금 제품(자가재)' ? '자가재' : null; if (g) (ACT[g] = ACT[g] || []).push([d, t]); });
    Object.values(ACT).forEach((a) => a.sort((p, q) => (p[0] < q[0] ? -1 : 1)));
    const AD = {}; (PT.stockTrend || []).forEach(([d, k, t]) => { (AD[d] = AD[d] || {})[k] = t; });
    const M0 = ymd(new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, 0)), M1 = ymd(new Date(+today.slice(0, 4), +today.slice(5, 7), 0));
    const WI = Wk.map((d, i) => i).filter((i) => Wk[i] >= M0 && Wk[i] <= M1);
    const cats = (PT.sr && PT.sr.stock) || [], cat = (re) => cats.find((x) => re.test(x.name));
    const SR = ((PT.sr && PT.sr.ship) || []).filter((x) => SHK[x.name]).map((x) => { const [k, nm, pl] = SHK[x.name], g = (PT.groups || []).find((y) => y.key === k);
      return { k, nm, pl, m: x.month || 0, due: (g && g.ship && g.ship.due != null ? g.ship.due : x.sched) || 0, a: (g && g.ship && g.ship.actual != null ? g.ship.actual : x.actual) || 0 }; });
    const ME = (SRL && SRL.month && SRL.month.g) || {};
    PX = { D, I, PT, Wk, wi, rows, cap, st, ACT, AD, M0, M1, WI, today, SRL, cat, SR, ME, R: (k) => rows.find((r) => r.k === k) };
    return PX;
  }
  function pdKpi(X) {
    const pl = (p) => { const c = X.cat(p === 'G' ? /판매재/ : /^컬러 제품/), e = sum(GK[p], (k) => (X.ME[k] || {}).end); return { c, e }; };
    const shp = (p) => { const a = X.SR.filter((x) => x.pl === p); return { a: sum(a, (x) => x.a), due: sum(a, (x) => x.due), m: sum(a, (x) => x.m) }; };
    const stk = (p, nm) => { const { c, e } = pl(p); if (!c) return kpi(nm, '', '–', '자료 없음', p === 'G' ? 'dg' : 'cc'); const ov = c.current > c.target;
      return kpi(`<b>${nm} 제품 재고</b>`, `상한 ${n0(c.target)}톤`, big(n0(c.current), '톤', ov) + pv(pc(c.current, c.target), ov, '상한의'), `월말 예상 <b>${n0(e)}톤</b> 상한의 ${pc(e, c.target)}% · 판매그룹 합`, p === 'G' ? 'dg' : 'cc'); };
    const sh = (p, nm) => { const s = shp(p), q = pc(s.a, s.due);
      return kpi(`<b>${nm} 출하</b>`, `판매계획 ${n0(s.m)}톤`, big(n0(s.a), '톤') + pv(pc(s.a, s.m), false, '판매계획의'), `오늘까지 기준 <b>${n0(s.due)}톤</b>의 <b class="${q != null && q < 90 ? 'red' : ''}">${q == null ? '–' : q}%</b>`, p === 'G' ? 'dg' : 'cc'); };
    return { stk, sh };
  }
  // ── 재고 · 출하(시안 m10) ──
  function pdMain() {
    const X = pdPrep(), K = pdKpi(X);
    const kp = K.stk('G', '도금') + K.stk('C', '컬러') + K.sh('G', '도금') + K.sh('C', '컬러');
    const la = (X.SRL && X.SRL.asOf) || '';
    const main = `<div class="card" style="flex:1 1 auto"><h2>제품 재고 추이 <small>판매그룹 합 · 톤 · 실선 = 실적(${md(la)}까지) · 점선 = 주말 재고 예상 · 빨간 면 = 상한 초과</small></h2>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;flex:1 1 auto;min-height:0">${chart('plG', (w, h) => chPlant('G', w, h))}${chart('plC', (w, h) => chPlant('C', w, h))}</div></div>`;
    const keys = ['G', 'C'].flatMap((p) => GK[p].map((k) => ({ k, p, a: ((X.ACT[k] || []).slice(-1)[0] || [])[1], r: X.R(k) })).sort((a, b) => (b.a || 0) - (a.a || 0)));
    const mx = Math.max(...keys.map((o) => Math.max(o.a || 0, o.r && o.r.tgt ? X.cap(o.r, X.wi) : 0, (X.ME[o.k] || {}).end || 0))) * 1.04;
    const gs = `<div class="card"><h2>판매그룹별 재고 <small>목표 재고 대비</small>${lg([['ck', '목표 재고'], ['dm', '월말 예상'], ['sq', '상한 초과', 'background:var(--bad)']])}</h2><div class="lst">
${keys.map((o) => { const tg = o.r && o.r.tgt ? o.r.tgt[X.wi] : null, cp = o.r ? X.cap(o.r, X.wi) : null, a = o.a, e = (X.ME[o.k] || {}).end, ov = cp != null && a > cp;
      return `<div class="rk" style="grid-template-columns:minmax(0,.8fr) minmax(0,1.3fr) minmax(0,1.55fr)"><span class="n">${GNM[o.k]}</span>${trk({ c: o.p === 'G' ? 'dg' : 'cc', f: Math.min(a, cp == null ? a : cp) / mx * 100, x: ov ? [cp / mx * 100, a / mx * 100] : null, t: tg ? [[tg / mx * 100]] : [], dm: e != null ? e / mx * 100 : null })}<span class="x x2"><span><b class="${ov ? 'red' : ''}">${n0(a)}톤</b>${tg ? ` 목표의 ${pc(a, tg)}%` : ''}</span><span>${ov ? `<b class="red">상한 초과 ${n0(dR(a, cp))}톤</b> · ` : ''}월말 ${n0(e)}톤</span></span></div>`; }).join('')}</div></div>`;
    const sl = ['G', 'C'].flatMap((p) => X.SR.filter((x) => x.pl === p).sort((a, b) => b.m - a.m));
    const sh = `<div class="card"><h2>판매그룹별 출하 <small>막대 끝 = 판매계획 · 빨강 = 기준의 90% 미만</small>${lg([['da', '오늘까지 기준', 'width:0;height:14px;border-top:0;border-left:2.5px dashed var(--mark);vertical-align:-2px']])}</h2><div class="lst">
${sl.map((x) => { const q = pc(x.a, x.due); return `<div class="rk" style="grid-template-columns:minmax(0,.7fr) minmax(0,1.3fr) minmax(0,1.6fr)"><span class="n">${esc(x.nm)}</span>${trk({ c: x.pl === 'G' ? 'dg' : 'cc', f: pc(x.a, x.m), t: x.m ? [[x.due / x.m * 100, 'da']] : [] })}<span class="x x2"><span><b>${n0(x.a)}톤</b> 판매계획의 ${pc(x.a, x.m)}%</span><span>오늘까지 기준 ${n0(x.due)}톤의 <b class="${q != null && q < 90 ? 'red' : ''}">${q == null ? '–' : q}%</b></span></span></div>`; }).join('')}</div></div>`;
    return `<div class="kp">${kp}</div><div class="mid" style="grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1.45fr) minmax(0,1fr)">${main}<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;min-height:0">${gs}${sh}</div></div>`;
  }
  function plantSeries(X, keys) {
    const ad = Object.keys(X.AD).sort().filter((d) => d >= X.M0 && d <= X.M1 && keys.every((k) => X.AD[d]['g:' + k] != null)).map((d) => [d, sum(keys, (k) => X.AD[d]['g:' + k])]);
    const last = ad.length ? ad[ad.length - 1][0] : X.M0;
    const fc = X.WI.filter((i) => X.Wk[i] > last).map((i) => [X.Wk[i], sum(keys, (k) => (X.R(k) || { v: [] }).v[i])]);
    return { ad, fc, last };
  }
  function chPlant(p, w, h) {
    const X = pdPrep(), keys = GK[p], c = X.cat(p === 'G' ? /판매재/ : /^컬러 제품/), cap = c && c.target, { ad, fc } = plantSeries(X, keys), col = p === 'G' ? 'var(--dg)' : 'var(--cc)', colT = p === 'G' ? 'var(--dg-t)' : 'var(--cc-t)';
    if (!ad.length) return svg(w, h, T(w / 2, h / 2, '실적 자료 없음'), '');
    const e = sum(keys, (k) => (X.ME[k] || {}).end), L0 = 58, R = 92, T0 = 66, B = 30, span = dd(X.M1, X.M0) || 1;
    const XD = (d) => L0 + 8 + (w - L0 - R - 8) * dd(d, X.M0) / span, vs = [...ad.map((x) => x[1]), ...fc.map((x) => x[1]), cap || 0, e];
    const sc = UI.scale(Math.max(...vs) * 1.1, 0, 4), Y = (v) => T0 + (h - T0 - B) * (1 - v / sc.hi), yb = Y(0);
    let g = `<rect x="0" y="0" width="${w}" height="34" rx="9" fill="${col}"/>` + T(w / 2, 23, `${p === 'G' ? '도금' : '컬러'}${cap && ad[ad.length - 1][1] > cap ? ` · ${md(ad[ad.length - 1][0])} 상한 초과 ${n0(dR(ad[ad.length - 1][1], cap))}톤` : ''}`, { fs: 17, w: 800, c: 'var(--sf)' }) + yAxis(sc, L0, w - R, Y);
    const la = ad[ad.length - 1], line = [...ad.map(([d, v]) => [XD(d), Y(v)])], fl = [[XD(la[0]), Y(la[1])], ...fc.map(([d, v]) => [XD(d), Y(v)])];
    const area = [[line[0][0], yb], ...line, ...fl.slice(1), [fl[fl.length - 1][0], yb]], cid = 'cl' + p;
    g += `<polygon points="${pts(area)}" fill="${colT}"/>`;
    if (cap) g += `<clipPath id="${cid}"><rect x="0" y="0" width="${w}" height="${Y(cap)}"/></clipPath><polygon points="${pts(area)}" fill="var(--bad-t)" clip-path="url(#${cid})"/>`;
    g += ln(XD(la[0]), T0 - 22, XD(la[0]), yb, 'var(--ink3)', 1.2, '4 4') + T(XD(la[0]) - 6, T0 - 10, `실적 ${md(la[0])}`, { a: 'end', fs: 14.5 }) + T(XD(la[0]) + 6, T0 - 10, '예상', { a: 'start', fs: 14.5 });
    if (cap) g += ln(L0, Y(cap), w - R, Y(cap), 'var(--mark)', 2.5) + T(L0 + 10, Y(cap) + 21, `상한 ${n0(cap)}`, { a: 'start', w: 800, c: 'var(--ink)', halo: 1 });
    g += `<polyline points="${pts(line)}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`;
    g += `<polyline points="${pts(fl)}" fill="none" stroke="${col}" stroke-width="3" stroke-dasharray="7 5"/>`;
    g += `<circle cx="${line[line.length - 1][0]}" cy="${line[line.length - 1][1]}" r="5" fill="${col}"/>` + T(line[line.length - 1][0] - 8, line[line.length - 1][1] - 12, n0(la[1]), { a: 'end', fs: 16, w: 800, c: cap && la[1] > cap ? 'var(--bad)' : 'var(--ink)', halo: 1 });
    fc.forEach(([d, v], k) => { const x = XD(d), y = Y(v); if (k === fc.length - 1 && d === X.M1) return;
      g += `<circle cx="${x}" cy="${y}" r="5" fill="var(--dot)" stroke="${col}" stroke-width="2.5"/>` + T(x, y - 12, n0(v), { fs: 15, w: 700, c: 'var(--ink)', halo: 1 }); });
    const ex = XD(X.M1), ey = Y(e);
    g += `<rect x="${ex - 7}" y="${ey - 7}" width="14" height="14" transform="rotate(45 ${ex} ${ey})" fill="var(--dot)" stroke="var(--mark)" stroke-width="2.5"/>` + T(ex + 14, ey - 8, '월말 예상', { a: 'start', fs: 14.5 }) + T(ex + 14, ey + 13, n0(e), { a: 'start', fs: 17, w: 800, c: cap && e > cap ? 'var(--bad)' : 'var(--ink)' });
    const dl = []; for (let k = 0; k <= span; k += 7) dl.push(addD(X.M0, k)); if (dd(X.M1, dl[dl.length - 1]) >= 4) dl.push(X.M1); else dl[dl.length - 1] = X.M1;
    g += dl.map((d) => T(XD(d), h - 8, md(d), { c: 'var(--ink3)' })).join('');
    return svg(w, h, g, `${p === 'G' ? '도금' : '컬러'} 제품 재고 추이`);
  }
  // ── 주별(시안 m29) ──
  function pdWeek() {
    const X = pdPrep(), K = pdKpi(X), wk = X.Wk[X.wi];
    const G = [...GK.G, ...GK.C].map((k) => X.R(k)).filter(Boolean), ov = G.filter((r) => X.st(r, X.wi) === 'over');
    const bad = G.map((r) => ({ r, w: X.WI.filter((i) => i >= X.wi && X.st(r, i) === 'bad') })).filter((o) => o.w.length), nb = sum(bad, (o) => o.w.length);
    const ssMin = bad.length ? Math.min(...bad.map((o) => o.r.ss[o.w[0]])) : null;
    const kp = K.stk('G', '도금').replace(' · 판매그룹 합', '') + K.stk('C', '컬러').replace(' · 판매그룹 합', '')
      + kpi('상한 초과 그룹', `${md(wk)} 주말`, big(ov.length, '개', ov.length > 0), ov.length ? ov.map((r) => `<b>${GNM[r.k]}</b>`).join(' · ') : '없음')
      + kpi('부족 위험', ssMin != null ? `안전재고 미만 주말` : '안전재고 미만 주말', big(nb, '주', nb > 0), bad.length ? bad.map((o) => `${GNM[o.r.k]} <b>${o.w.map((i) => md(X.Wk[i])).join(' · ')}</b>`).join(' / ') : '없음');
    const ks = ['G수출', 'G국내', 'G자동차', 'C건재', 'C수출', '자가재'];
    let mx = 0; ks.forEach((k) => { const r = X.R(k); if (!r) return; const a = (X.ACT[k] || []).filter(([d]) => d >= X.M0 && d <= X.M1).map((x) => x[1]); mx = Math.max(mx, ...a, ...X.WI.map((i) => r.v[i] || 0), r.tgt ? X.cap(r, X.wi) : 0); });
    const SC = UI.scale(mx * 1.08, 0, 3);
    const sm = ks.map((k) => { const r = X.R(k); if (!r) return ''; const cl = /^C/.test(k) ? 'cc' : k === '자가재' ? 'gy' : '';
      const tg = r.tgt ? r.tgt[X.wi] : null, cp = r.tgt ? X.cap(r, X.wi) : null;
      const wk2 = X.WI.map((i) => `<span>${md(X.Wk[i])}<b class="${X.st(r, i) === 'bad' ? 'red' : ''}">${n0(r.v[i])}</b></span>`).join('');
      return `<div class="${cl}"><div class="hd"><b>${GNM[k]}</b><span>${tg ? `목표 ${n0(tg)} · 상한 ${n0(cp)}` : '목표 없음'}</span></div>${chart('sm' + k, (w, h) => chSmall(k, SC, w, h))}<div class="wk" style="grid-template-columns:repeat(${X.WI.length},minmax(0,1fr))">${wk2}</div></div>`; }).join('');
    const main = `<div class="card"><h2>판매그룹별 ${mon(X.M1)} 재고 <small>같은 눈금 · 아래 = 주말 재고(톤) · 점선 = 예상 · 빨간 면 = 상한 초과</small></h2><div class="sm6">${sm}</div></div>`;
    const la = (X.SRL && X.SRL.asOf) || '', mxF = Math.max(...ks.map((k) => { const m = X.ME[k === '자가재' ? 'G자가재' : k] || {}, r = X.R(k); return Math.max(m.end || 0, r && r.tgt ? X.cap(r, X.wi) : 0); })) * 1.05;
    const fl = ks.map((k) => { const m = X.ME[k === '자가재' ? 'G자가재' : k], r = X.R(k); if (!m) return ''; const tg = r && r.tgt ? r.tgt[r.tgt.length - 1] : null, cp = r && r.tgt ? X.cap(r, r.tgt.length - 1) : null, ss = r && r.ss ? r.ss[r.ss.length - 1] : null;
      const red = (cp != null && m.end > cp) || (ss != null && m.end < ss), cl = /^C/.test(k) ? 'cc' : k === '자가재' ? 'gy' : '';
      return `<div><span class="nm ${cl}">${GNM[k]}</span><div><div class="eq">${n0(m.begin)} + ${n0(m.prod)} − ${n0(m.out)} = <b class="${red ? 'red' : ''}">${n0(m.end)}</b></div>${trk({ c: cl === 'gy' ? 'gy' : cl || 'dg', f: Math.min(m.end, cp || m.end) / mxF * 100, x: cp != null && m.end > cp ? [cp / mxF * 100, m.end / mxF * 100] : null, t: [...(tg ? [[tg / mxF * 100]] : []), ...(cp ? [[cp / mxF * 100, 'da']] : [])] })}<div class="pc2">${tg ? `목표의 ${pc(m.end, tg)}%` : '목표 없음'}${cp != null && m.end > cp ? ` · <b class="red">상한 초과 ${n0(dR(m.end, cp))}톤</b>` : ''}${ss != null && m.end < ss ? ` · <b class="red">안전재고 미만 ${n0(dR(ss, m.end))}톤</b>` : ''}</div></div></div>`; }).join('');
    const side = `<div class="card"><h2>${md(la)} → ${md(X.M1)} <small>재고 + 남은 생산 − 남은 출하 = 월말</small></h2><div class="lgd" style="flex:none;margin:-2px 0 2px"><span>막대 = 월말 예상</span><span><i class="k-ck"></i>목표</span><span><i class="k-ck" style="width:0;border-left:2.5px dashed var(--mark);background:none"></i>상한</span></div><div class="fl">${fl}</div></div>`;
    return `<div class="kp">${kp}</div><div class="mid w3">${main}${side}</div>`;
  }
  function chSmall(k, sc, w, h) {
    const X = pdPrep(), r = X.R(k), col = /^C/.test(k) ? 'var(--cc)' : k === '자가재' ? 'var(--ink2)' : 'var(--dg)';
    const L0 = 44, R = 62, T0 = 8, B = 22, span = dd(X.M1, X.M0) || 1, XD = (d) => L0 + 6 + (w - L0 - R - 6) * dd(d, X.M0) / span, Y = (v) => T0 + (h - T0 - B) * (1 - v / sc.hi), yb = Y(0);
    let g = sc.ticks.map((v) => ln(L0, Y(v), w - R, Y(v), 'var(--grid)') + T(L0 - 6, Y(v) + 5, v >= 1000 ? `${n0(v / 1000)}천` : n0(v), { a: 'end', fs: 14, c: 'var(--ink3)' })).join('');
    const ac = (X.ACT[k] || []).filter(([d]) => d >= X.M0 && d <= X.M1), la = ac[ac.length - 1];
    const fc = X.WI.filter((i) => !la || X.Wk[i] > la[0]).map((i) => [X.Wk[i], r.v[i]]), tg = r.tgt ? r.tgt[X.wi] : null, cp = r.tgt ? X.cap(r, X.wi) : null, ss = r.ss ? r.ss[X.wi] : null;
    const L = ac.map(([d, v]) => [XD(d), Y(Math.max(0, v))]), F = [...(la ? [[XD(la[0]), Y(Math.max(0, la[1]))]] : []), ...fc.map(([d, v]) => [XD(d), Y(Math.max(0, v))])];
    if (cp && L.length + F.length > 1) { const all = [...L, ...F.slice(la ? 1 : 0)], cid = 'cs' + ['G수출', 'G국내', 'G자동차', 'C건재', 'C수출', '자가재'].indexOf(k);
      g += `<clipPath id="${cid}"><rect x="0" y="0" width="${w}" height="${Y(cp)}"/></clipPath><polygon points="${pts([[all[0][0], yb], ...all, [all[all.length - 1][0], yb]])}" fill="var(--bad-t)" clip-path="url(#${cid})"/>`; }
    if (la) g += ln(XD(la[0]), T0, XD(la[0]), yb, 'var(--ink3)', 1, '3 4');
    if (cp) g += ln(L0, Y(cp), w - R, Y(cp), 'var(--mark)', 2);
    if (tg) g += ln(L0, Y(tg), w - R, Y(tg), 'var(--mark)', 2, '7 5');
    if (ss) g += ln(L0, Y(ss), w - R, Y(ss), 'var(--ink2)', 2, '2 4');
    { const nm = []; if (cp) nm.push([Y(cp), tg && Math.abs(cp - tg) < 0.5 ? '목표=상한' : '상한']); if (tg && !(cp && Math.abs(cp - tg) < 0.5)) nm.push([Y(tg), '목표']); if (ss) nm.push([Y(ss), '안전재고']);
      nm.sort((a, b) => a[0] - b[0]); let py = -99; nm.forEach(([y, t]) => { const ty = Math.max(y + 5, py + 16); if (ty > yb + 6) return; g += T(w - R + 5, ty, t, { a: 'start', fs: 13.5, w: 700, c: 'var(--ink2)' }); py = ty; }); }
    if (L.length > 1) g += `<polyline points="${pts(L)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round"/>`;
    if (F.length > 1) g += `<polyline points="${pts(F)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-dasharray="3 4" stroke-linecap="round"/>`;
    X.WI.forEach((i) => { const d = X.Wk[i]; if (la && d <= la[0]) { const a = ac.find((x) => x[0] === d); if (!a) return; } const v = r.v[i]; g += `<circle cx="${XD(d)}" cy="${Y(Math.max(0, v))}" r="4.5" fill="var(--dot)" stroke="${X.st(r, i) === 'bad' ? 'var(--bad)' : col}" stroke-width="2.5"><title>${md(d)} 주말 ${n0(v)}톤</title></circle>`; });
    return svg(w, h, g, `${GNM[k]} 재고`);
  }

  /* ══════════ 그리기 ══════════ */
  function render() {
    if (!D) return;
    const subs = [['재고 수준', '월별 생산량', '사양'], ['재고 · 출하', '주별']][TAB];
    const asof = TAB === 0 ? `실적 ${md(D.planstock.asOf)}까지` : `실적 ${md((D.portal.stockRoll || {}).asOf || D.portal.asOf)}까지`;
    V3.top(`<h1>재고</h1>${V3.tabs(['컬러건재 재고', '제품 재고 · 출하'], TAB, 'tab')}${V3.seg(subs, SUB[TAB], 'sub')}<span class="note">${asof}</span>`);
    const body = document.getElementById('ct-main');
    try {
      const f = [[cbLevel, cbMonth, cbSpec], [pdMain, pdWeek]][TAB][SUB[TAB]];
      for (const k in CH) delete CH[k];
      body.innerHTML = f();
      drawCharts();
    } catch (e) { console.error(e); body.innerHTML = `<div class="err">화면 계산 오류: ${esc(e.message)}</div>`; }
  }
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawCharts, 120); });
  CT.boot(['planstock.enc.json', 'cb_stock.enc.json', 'portal.enc.json', 'integrated.enc.json'], (X) => { D = X; PX = null; render(); });
})();
