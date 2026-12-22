/* 가동표 공통(11/13 사용자 '생긴 걸 똑같이 맞추라고'): 01 일별 가동계획(gyehoek.js) 표를 그리던 코드를 떼어 낸 것.
   01(gyehoek.js)·월간 가동(supply.js)이 같은 함수로 그림 → 칸·줄·색·범례 위치가 같음. 서식 = ui/optable.css
   OPT.table(ds, V, P, o): ds = 그 달 날짜들, V = 보일 판 { kind:'now'|…, get(l, d) → 칸 }, P = 비교할 판(월차, 없으면 null)
     칸 = { t 톤, act 실적 날, fam 대표 강종, al {강종: 톤}, mc M/C 날, sd S/D 날, stop '정기수리'|'수리'|'S/D'|'휴지'|'', sts {t, res} AL-STS 톤·그중 예약(OPT.sts) }
     AL-STS(11/13 사용자 '칸을 늘리지 말고 색깔을'): AL 줄 칸 중 AL-STS 가 절반 이상인 날 = 청록 칸(kSTS), 툴팁 'AL-STS ○t (예약/주문)'
     o = { today, hrs(l, d, c) → 가동시간(없으면 가동시간 줄 없음), cEv(l, d) → [글, 툴팁] 컬러 부분 정지(노랑 칸), tip(l, d, c) → 칸 툴팁 }
     도금 라인 = 첫 강종 행 → 이벤트 행(M/C·S/D 노랑) → 다음 강종 행 → 가동시간 행. 여러 날 정지 = 직전 강종 행에 남색 합친 칸 '이름 (N일)'
     컬러 라인 = 생산 행 + 이벤트 행(부분 정지 노랑, 정지·휴지 남색 합친 칸). 도금·컬러 합계 행. 31일 칸 고정(짧은 달은 끝에 빈 칸)
   OPT.legend(V, P, ds, o): 표 아래 가운데 범례 · OPT.snap(): 지난 날 덮개·오늘 틀 자리 맞춤(표가 바뀌거나 창 크기가 바뀌면 자동) */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v || 0).toLocaleString('en-US');
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  /* 11/18 검수: 달을 넘는 정지(2CGL 정기수리 11/23~12/6)를 달마다 '(8일)'·'(6일)'로 나눠 쓰지 않게: window.OPT_STOPEV = {'라인|날짜': 이름}(gyehoek.js 가 계획 전체 날짜로 채움) */
  const addD1 = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const stopNm = (l, k, a0, z0, n) => { const E = window.OPT_STOPEV, nz = (v) => String(v || '').replace(/\s*\(.*\)$/, '');
    let a = a0, z = z0;
    if (E && nz(E[`${l}|${a0}`]) === nz(k)) { for (let i = 0; i < 90 && nz(E[`${l}|${addD1(a, -1)}`]) === nz(k); i++) a = addD1(a, -1); for (let i = 0; i < 90 && nz(E[`${l}|${addD1(z, 1)}`]) === nz(k); i++) z = addD1(z, 1); }
    return (a !== a0 || z !== z0) ? `${k} ${md(a)}~${md(z)}` : k + (n > 1 ? ` (${n}일)` : ''); };
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const wd = (d) => new Date(d + 'T00:00:00').getDay();
  const LINES = { G: ['1CGL', '2CGL'], C: ['1CCL', '2CCL', '3CCL', '4CCL'] };
  const FN = { AZ: 'AZ', AL: 'AL', MAC: 'MAC' }, PL = { '1CGL': ['AL', 'AZ'], '2CGL': ['AL', 'MAC'] };   // 엑셀 양식의 강종 행 이름 · 라인 강종
  const HOL = new Set(['2026-12-25', '2027-01-01']);                      // 공휴일(머리 칸 노랑·빨강)
  const red = (d) => wd(d) % 6 === 0 || HOL.has(d);
  const hfmt = (h) => { const r = Math.round(h * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
  const scope = (p) => (window.UI && UI.inScope ? UI.inScope(p) : true);
  // 앞 판 대비 의미 있게 바뀐 칸: 정지·M/C·강종이 바뀌었거나 톤이 ±20% 이상(50t 이상)
  function differs(c, p, toneOnly) {
    if (!toneOnly) {
      if (c.stop !== p.stop || c.mc !== p.mc) return true;
      if (c.fam && p.fam && c.t >= 0.5 && p.t >= 0.5 && c.fam !== p.fam) return true;
    }
    const df = Math.abs(c.t - p.t);
    return df >= 50 && (p.t < 0.5 || df / p.t >= 0.2);
  }
  // 머리 2줄(날짜 · 요일) + 열 너비: 다른 '구분 × 날짜' 표도 이 머리를 씀. lab0·lab1 = 왼쪽 두 칸 글(01 은 빈 칸)
  function head(ds, today, lab0, lab1, ti) {
    const dc = (i) => (i === ti ? ' tdy' : '') + (wd(ds[i]) === 1 ? ' mon' : '');
    return `<colgroup><col class="c0"><col class="c1">${ds.map(() => '<col>').join('')}<col class="tot"></colgroup><thead>`
      + `<tr><th class="c0" rowspan="2">${lab0 || ''}</th><th class="c1" rowspan="2">${lab1 || ''}</th>${ds.map((d, i) => `<th class="dn${red(d) ? ' we' : ''}${dc(i)}" data-dh="${d}">${+d.slice(8)}</th>`).join('')}<th class="tot" rowspan="2">계</th></tr>`
      + `<tr>${ds.map((d, i) => `<th class="dw${red(d) ? ' we' : ''}${dc(i)}">${WD[wd(d)]}</th>`).join('')}</tr></thead>`;
  }
  // 짧은 달 = 끝에 빈 칸(31일 칸 고정, 달마다 표 크기 같게)
  function pad31(h, n) {
    const pad = 31 - n; if (pad <= 0) return h;
    return h.replace('<col class="tot">', '<col class="pad">'.repeat(pad) + '<col class="tot">').replace('<th class="tot" rowspan="2">', `<th class="padc" rowspan="2" colspan="${pad}"></th><th class="tot" rowspan="2">`).replace(/<td class="tot/g, `<td class="padc" colspan="${pad}"></td><td class="tot`);
  }
  // 표를 감싸는 틀 + 지난 날 덮개 + 오늘 틀
  function wrap(inner, np, ti, cls) {
    return `<div class="gk-wrap"><table class="gk${cls ? ' ' + cls : ''}">${inner}</table>${np ? `<i class="gk-past" data-n="${np}" aria-hidden="true"></i>` : ''}${ti >= 0 ? '<i class="gk-tdy" aria-hidden="true"></i>' : ''}</div>`;
  }

  // AL-STS 날별 톤(재계획 R.rows 강종 AL-STS: 지난 날 = MES 실적) + 그중 예약(R.replan.sts.days: 판매계획 보충, 주문은 D-3 확정) → {'라인|날짜': {t, res, act}}
  function sts(R) {
    const m = {}, t0 = ((R && R.replan) || {}).t0 || '';
    for (const [d, l, a, , t] of (R && R.rows) || []) if (a === 'AL-STS') { const x = (m[`${l}|${d}`] = m[`${l}|${d}`] || { t: 0, res: 0, act: d <= t0 }); x.t += t; }
    for (const [d, l, , r] of (((R && R.replan) || {}).sts || {}).days || []) if (m[`${l}|${d}`]) m[`${l}|${d}`].res = r;
    return m;
  }
  // 'AL-STS 812t (예약 600 · 주문 212)' · 지난 날 '(실적)'
  function stsTip(c) {
    const x = c && c.sts; if (!x || x.t < 0.5) return '';
    if (x.act) return `AL-STS ${n0(x.t)}t (실적)`;
    const r = Math.min(x.res || 0, x.t), o = x.t - r;
    return `AL-STS ${n0(x.t)}t (${r >= 0.5 && o >= 0.5 ? `예약 ${n0(r)} · 주문 ${n0(o)}` : r >= 0.5 ? '예약: 주문 D-3 확정' : '주문'})`;
  }
  function table(ds, V, P, o) {
    const today = o.today || '';
    const ti = V.kind === 'now' ? ds.indexOf(today) : -1;
    const dc = (i) => (i === ti ? ' tdy' : '') + (wd(ds[i]) === 1 ? ' mon' : '');   // 오늘 = 굵은 테두리 · 월요일 = 주 구분선(12/19 사용자 '날짜별 선 구분')
    const runs = (key) => { const out = []; for (let i = 0; i < ds.length; i++) { const k = key(i); if (!k) continue; let j = i; while (j + 1 < ds.length && key(j + 1) === k) j++; out.push({ i, j, k }); i = j; } return out; };
    const chgOf = (C, Q, i) => (Q && !C[i].act && differs(C[i], Q[i], P.toneOnly) ? ' chg' : '');
    const empty = (i) => `<td class="e${dc(i)}"></td>`;
    const at_ = (l, i) => `data-c="${l}|${ds[i]}" data-d="${ds[i]}"`;
    const tip = (l, i, c) => { const t = [o.tip ? o.tip(l, ds[i], c) : '', stsTip(c)].filter(Boolean).join(' · '); return t ? ` title="${esc(t)}"` : ''; };
    const lab = (nm) => `<span>${esc(nm)}</span>`;                        // 11/12 사용자 '휴지·수리 가운데 맞춤'
    let h = head(ds, today, '라인', '구분', ti) + '<tbody>';
    if (scope('G')) {
      const day = ds.map(() => 0);
      for (const l of LINES.G) {
        const C = ds.map((d) => V.get(l, d)), Q = P ? ds.map((d) => P.get(l, d)) : null;
        const fams = [], amt = {}, at = ds.map(() => null), f0 = {};       // at[i] = 그 날까지 마지막 강종(정지 칸을 놓을 '직전 강종 행')
        let prev = null;
        C.forEach((c, i) => {
          const ks = Object.keys(c.al || {}).filter((f) => c.al[f] >= 0.5).sort((a, b) => (a === prev ? -1 : b === prev ? 1 : c.al[b] - c.al[a]));
          for (const f of ks) { if (!amt[f]) { amt[f] = ds.map(() => 0); fams.push(f); f0[f] = i; } amt[f][i] = Math.round(c.al[f]); }
          if (ks.length) prev = ks[ks.length - 1];
          at[i] = prev;
        });
        const SR = runs((i) => C[i].stop).map((r) => {                      // 정지 묶음 → 직전 강종 행(달 첫머리 정지면 그 날 자료의 강종)
          const f = (r.i > 0 && at[r.i - 1]) || C[r.i].fam || fams[0] || (PL[l] || ['AL'])[0];
          if (!amt[f]) { amt[f] = ds.map(() => 0); fams.push(f); }
          f0[f] = Math.min(f0[f] != null ? f0[f] : 99, r.i);
          return Object.assign(r, { f, n: r.j - r.i + 1 });
        });
        if (!fams.length) { const f = C.find((c) => c.fam) ? C.find((c) => c.fam).fam : (PL[l] || ['AL'])[0]; amt[f] = ds.map(() => 0); fams.push(f); }
        fams.sort((a, b) => (f0[a] || 0) - (f0[b] || 0));                  // 강종 행 = 그 달에 먼저 나온 순
        const inStop = ds.map(() => false); SR.forEach((r) => { for (let x = r.i; x <= r.j; x++) inStop[x] = true; });
        const nR = fams.length + (o.hrs ? 2 : 1);
        const famRow = (f, first, last) => {
          let r = `<tr class="gr${first ? ' ls' : ''}${last ? ' le' : ''}">${first ? `<th class="c0 lnG" rowspan="${nR}">${l}</th>` : ''}<th class="c1 k${f}">${FN[f] || (f === 'X' ? '톤' : f)}</th>`, tot = 0;
          for (let i = 0; i < ds.length; i++) {
            const s = SR.find((x) => x.i === i);
            if (s && s.f === f) {
              const nm = stopNm(l, s.k, ds[s.i], ds[s.j], s.n);
              r += `<td class="sp${dc(i)}${chgOf(C, Q, i)}" colspan="${s.j - s.i + 1}" ${at_(l, i)} title="${esc(`${l} ${s.k} ${md(ds[s.i])}${s.j > s.i ? '~' + md(ds[s.j]) : ''}`)}">${lab(nm)}</td>`;
              i = s.j; continue;
            }
            const v = inStop[i] ? 0 : amt[f][i];
            tot += v; day[i] += v;
            const kf = f === 'AL' && C[i].sts && C[i].sts.t >= 0.5 && C[i].sts.t >= v / 2 ? 'STS' : f;   // AL-STS 날 = AL 줄 안 다른 색(새 줄 없음)
            r += v ? `<td class="d k${kf}${C[i].act ? ' a' : ''}${chgOf(C, Q, i)}${dc(i)}" ${at_(l, i)}${tip(l, i, C[i])}>${n0(v)}</td>` : empty(i);
          }
          return r + `<td class="tot${f === 'AZ' ? ' red' : ''}">${n0(tot)}</td></tr>`;
        };
        let ev = `<tr class="ev${!o.hrs && fams.length === 1 ? ' le' : ''}"><th class="c1"></th>`;
        for (let i = 0; i < ds.length; i++) {
          const c = C[i], t = inStop[i] ? '' : c.mc ? (/S\/D/.test(c.lab || '') ? 'S/D' : 'M/C') : c.sd ? 'S/D' : '';   // 12/22: 강종이 바뀌는 날이라도 가동 일정 화면이 S/D 로 적은 날은 S/D
          ev += t ? `<td class="y ${t === 'M/C' ? 'ymc' : 'ysd'}${dc(i)}" ${at_(l, i)}${c.evTip ? ` title="${esc(c.evTip)}"` : ''}>${t}</td>` : empty(i);
        }
        ev += '<td class="tot">-</td></tr>';
        let hr = '';
        if (o.hrs) {
          hr = '<tr class="hr le"><th class="c1">가동시간</th>'; let hs = 0;
          for (let i = 0; i < ds.length; i++) { const v = Math.round(o.hrs(l, ds[i], C[i]) * 10) / 10; hs += v; hr += `<td class="${dc(i).trim()}">${hfmt(v)}</td>`; }
          hr += `<td class="tot">${hfmt(hs)}</td></tr>`;
        }
        const rest = fams.slice(1);
        h += famRow(fams[0], true, false) + ev + rest.map((f, k) => famRow(f, false, !o.hrs && k === rest.length - 1)).join('') + hr;
      }
      h += `<tr class="sum sumG"><th class="c0" colspan="2">도금 합계</th>${day.map((v, i) => `<td class="${dc(i).trim()}">${v ? n0(v) : ''}</td>`).join('')}<td class="tot">${n0(day.reduce((a, v) => a + v, 0))}</td></tr>`;
    }
    if (scope('C')) {
      const day = ds.map(() => 0);
      for (const l of LINES.C) {
        const C = ds.map((d) => V.get(l, d)), Q = P ? ds.map((d) => P.get(l, d)) : null;
        let r = `<tr class="cr ls"><th class="c0 lnC" rowspan="2">${l}</th><th class="c1 kC">생산</th>`, tot = 0;
        for (let i = 0; i < ds.length; i++) {
          const v = C[i].stop ? 0 : Math.round(C[i].t); tot += v; day[i] += v;
          r += v ? `<td class="d kC${C[i].act ? ' a' : ''}${chgOf(C, Q, i)}${dc(i)}" ${at_(l, i)}${tip(l, i, C[i])}>${n0(v)}</td>` : empty(i);
        }
        h += r + `<td class="tot">${n0(tot)}</td></tr>`;
        const SR = runs((i) => C[i].stop);
        let ev = '<tr class="ev le"><th class="c1"></th>';
        for (let i = 0; i < ds.length; i++) {
          const s = SR.find((x) => x.i === i);
          if (s) {
            const n = s.j - s.i + 1, nm = stopNm(l, s.k, ds[s.i], ds[s.j], n);
            ev += `<td class="sp${dc(i)}${chgOf(C, Q, i)}" colspan="${n}" ${at_(l, i)} title="${esc(C[i].stopTip || `${l} ${s.k} ${md(ds[s.i])}${s.j > s.i ? '~' + md(ds[s.j]) : ''}`)}">${lab(nm)}</td>`;
            i = s.j; continue;
          }
          const e = o.cEv ? o.cEv(l, ds[i]) : null;
          ev += e && e[0] ? `<td class="y ${/S\/D/.test(e[0]) ? 'ysd' : 'ycl'}${dc(i)}" ${at_(l, i)}${e[1] ? ` title="${esc(e[1])}"` : ''}>${esc(e[0])}</td>` : empty(i);
        }
        h += ev + '<td class="tot">-</td></tr>';
      }
      h += `<tr class="sum"><th class="c0" colspan="2">컬러 합계</th>${day.map((v, i) => `<td class="${dc(i).trim()}">${v ? n0(v) : ''}</td>`).join('')}<td class="tot">${n0(day.reduce((a, v) => a + v, 0))}</td></tr>`;
    }
    h = pad31(h, ds.length);
    const np = ds.filter((d) => d < today).length;   // 11/12 사용자 '지난 날은 음영, 미래는 흰색': 지난 날 열 위에 회색 막(합친 칸도 끊지 않음)
    return wrap(h + '</tbody>', np, ti, 'nv');   // nv = 12/19 새 양식(밝은 단순판: optable.css 'nv' 묶음) — 이 함수로 그리는 01 일별 가동계획 · 월간 가동만
  }
  // 범례(표 아래 가운데): 지난 날이 없는 달은 '지난 날' 뺌 · 가동시간 줄은 색이 없어 뺌
  function legend(V, P, ds, o) {
    const sw = (c, t) => `<span><i class="${c}"></i>${t}</span>`, hasPast = (ds || []).some((d) => d < ((o && o.today) || ''));
    return `<div class="gk-lg nv">${scope('G') ? sw('kAZ', 'AZ') + sw('kAL', 'AL') + sw('kSTS', 'AL-STS') + sw('kMAC', 'MAC') : ''}${scope('C') ? sw('kC', '컬러') : ''}${sw('ymc', 'M/C')}${sw('sp', '정지 · 휴지')}<span class="sep"></span>`
      + (hasPast ? sw('fut', '옅은 칸 = 오늘 뒤 계획') : '') + (V.kind === 'now' && ds.includes((o && o.today) || '') ? sw('tdy', '오늘') : '') + '</div>';
  }
  // 다른 표용 범례: items = [[class, 글], …] (같은 네모·같은 자리)
  const lg = (items) => `<div class="gk-lg">${items.filter(Boolean).map(([c, t]) => (c === 'sep' ? '<span class="sep"></span>' : c ? `<span><i class="${c}"></i>${t}</span>` : `<span>${t}</span>`)).join('')}</div>`;

  // 오늘 틀(오늘 열 전체 굵은 테두리) · 지난 날 덮개 자리 맞춤 · 좁은 화면(표가 가로로 밀릴 때: 첫 두 열 고정): 오늘 앞 2일부터 보이게
  function snap() {
    document.querySelectorAll('.gk-wrap').forEach((w) => {
      if (!w.offsetParent) return;
      const tb = w.querySelector('table.gk'); if (!tb) return;
      const th = w.querySelector('thead th.dn.tdy'), fr = w.querySelector('.gk-tdy'), ps = w.querySelector('.gk-past');
      const W = w.getBoundingClientRect(), T = tb.getBoundingClientRect(), hd = tb.querySelector('thead');
      if (ps && hd) { const D0 = [...w.querySelectorAll('thead tr:first-child th.dn')], n = +ps.dataset.n, a0 = D0[0] && D0[0].getBoundingClientRect(), b0 = D0[n - 1] && D0[n - 1].getBoundingClientRect(), h0 = hd.getBoundingClientRect();
        if (a0 && b0) Object.assign(ps.style, { left: (a0.left - W.left - w.clientLeft + w.scrollLeft) + 'px', top: (h0.bottom - W.top - w.clientTop + w.scrollTop) + 'px', width: (b0.right - a0.left) + 'px', height: (T.bottom - h0.bottom) + 'px' }); }
      if (th && fr) { const a = th.getBoundingClientRect(); Object.assign(fr.style, { left: (a.left - W.left - w.clientLeft + w.scrollLeft) + 'px', top: (T.top - W.top - w.clientTop + w.scrollTop) + 'px', width: a.width + 'px', height: T.height + 'px' }); }   // 소수점 픽셀까지(offsetLeft 반올림 → 칸 선과 어긋남, 11/12 사용자)
      if (w.scrollWidth <= w.clientWidth + 1) return;
      if (w.dataset.snapped != null && Math.abs(w.scrollLeft - +w.dataset.snapped) > 1) return;   // 사람이 옮겼으면 그대로
      // 처음 위치: 오늘 2일 앞 날짜 칸이 고정 칸(라인·구분) 바로 오른쪽에 딱 붙게(칸 폭이 소수라 '칸 수 × 폭'은 앞 칸이 잘려 비침: 11/17 검토)
      const days = [...w.querySelectorAll('thead tr:first-child th.dn')], i0 = days.findIndex((x) => x.classList.contains('tdy')), c1 = tb.querySelector('thead th.c1');
      const mx = w.scrollWidth - w.clientWidth, at = (k) => Math.ceil(w.scrollLeft + days[k].getBoundingClientRect().left - c1.getBoundingClientRect().right);   // c1 은 고정 칸이라 오른쪽 끝 자리가 그대로
      const k = -1, x = 0;   /* 12/4 사용자 '캘린더가 오른쪽으로 자동 당겨져 보기 불편' — 처음 위치는 왼쪽 끝(달 첫날부터) */
      if (x > mx) {                                                        // 끝까지 밀어도 칸 경계에 못 닿으면 오른쪽 끝에 빈 자리를 조금 덧댐(잘린 칸이 고정 칸 옆에 비치지 않게)
        const sp = w.querySelector('.gk-xs') || w.appendChild(Object.assign(document.createElement('i'), { className: 'gk-xs' }));
        Object.assign(sp.style, { position: 'absolute', top: '0', width: '1px', height: '1px', left: (x + w.clientWidth - 1) + 'px' });
      }
      w.scrollLeft = x;
      w.dataset.snapped = String(w.scrollLeft);
    });
  }
  let rsT = 0; const later = () => { clearTimeout(rsT); rsT = setTimeout(snap, 120); };
  if (document.fonts) document.fonts.ready.then(snap);
  if (window.ResizeObserver) new ResizeObserver(later).observe(document.documentElement);   // 표 너비가 늦게 바뀌어도 오늘 틀 다시 맞춤
  addEventListener('resize', later); addEventListener('beforeprint', snap);
  new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((x) => x.nodeType === 1 && (x.matches('.gk-wrap') || x.querySelector('.gk-wrap'))))) { snap(); requestAnimationFrame(snap); } }).observe(document.documentElement, { childList: true, subtree: true });   // 표를 새로 그리면 바로 자리 맞춤
  document.addEventListener('toggle', later, true);                      // 접힌 칸(details)을 펼칠 때

  // 이름 칸(64px)에 안 들어가는 긴 그룹 이름: 앞의 '도금'·'컬러'를 뗌(구분 띠·툴팁에 전체 이름): 예: 컬러건재수출 → 건재수출
  const short = (nm) => { const s = String(nm || ''); return s.replace(/\s/g, '').length > 4 && /^(도금|컬러)\s?\S{2}/.test(s) ? s.replace(/^(도금|컬러)\s?/, '') : s; };
  window.OPT = { short, sts, stsTip, table, legend, lg, head, pad31, wrap, snap, differs, hfmt, red, LINES, WD };
})();
