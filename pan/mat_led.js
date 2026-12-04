/* 단계 5 조정 원장 반영(12/4 장치 방, 사용자 12/4 '예' — 91 1-2 나 '현재값 = 출발값 + 원장 합'): 소재 · 자가재 시트 값(pan_mat.enc.json)에 원장 건을 더해 다시 셈.
   한 건 = { at 시각, by 넣은 사람, scr '62' | '63' | '44', mon 'YYYY-MM', key 줄 열쇠, col 칸, dv ±톤, why 사유, src 출처, st '안' | '확정' } — 공유 저장 'pan-mat-led'.
   62: key = 시트 줄(11 F/H · 12 STS · 23 F/H(수입) · 24 수입 안전재고 · 26 F/H(외부) · 28 AL-STS · 33 임가공) → 그 줄 + 소계 · 구매량 계(34) · 입고량 계(35), 그 달부터 계획 달 월말 재고(36 + F/H 37 · STS 38).
   63: key = 그룹 줄(18 · 40 · 59 · 69), col = 'posco' | 'etc' | 'self' → 그 칸 + 계(in), 계 줄(81) 같이, 그 달부터 월말 재고(stock, 사용량은 그대로).
   44: key = 용처 이름, col = 강종, mon = '2026-MM' → 그 강종 · 용처 계 · 합계.
   '안' 은 반영하지 않음(확정만). 화면(pan/mat.js)과 관문(tools/pan_stage5.py --led-test, node)이 이 함수 하나를 씀. */
(function (root) {
  const UP62 = { 11: [13], 12: [13], 23: [25, 30], 24: [25, 30], 26: [29, 30], 28: [29, 30], 33: [] };
  const STK62 = { 11: 37, 23: 37, 24: 37, 26: 37, 12: 38 };
  const cl = (o) => JSON.parse(JSON.stringify(o));
  function apply(B, L) {
    const D = cl(B), led = (L || []).filter((e) => e && e.st !== '안' && Number.isFinite(+e.dv) && +e.dv !== 0);
    const A = D.mat62, ACT = (k) => k < '2026-12';
    for (const e of led.filter((x) => x.scr === '62' && A && A.rows[x.key] && x.mon in A.rows[x.key].m)) {
      const t = +e.dv, r = +e.key, hit = [r, ...(UP62[r] || []), ...(r === 33 ? [35] : [34, 35])];
      for (const k of hit) { A.rows[k].m[e.mon] += t; if (e.mon >= '2027-01') A.rows[k].sum27 = (A.rows[k].sum27 || 0) + t; }
      for (const m of A.months) if (m >= e.mon && !ACT(m) && r !== 33) { A.rows[36].m[m] += t; if (STK62[r]) A.rows[STK62[r]].m[m] += t; }
    }
    if (A) { const ms = A.months; A.use = {}; ms.forEach((k, i) => { if (i) A.use[k] = A.rows[36].m[ms[i - 1]] + A.rows[34].m[k] - A.rows[36].m[k]; }); }
    const C = D.cmat63;
    for (const e of led.filter((x) => x.scr === '63' && C)) {
      const t = +e.dv, g = C.groups.find((x) => String(x.row) === String(e.key)), T = C.groups.find((x) => x.row === 81);
      if (!g || !g.m27[e.mon] || !['posco', 'etc', 'self'].includes(e.col)) continue;
      for (const z of [g, T]) { z.m27[e.mon][e.col] += t; z.m27[e.mon].in += t; for (const m of C.months27) if (m >= e.mon) z.m27[m].stock += t; if (z.sum27) { z.sum27[e.col] += t; z.sum27.in += t; z.sum27.stock += t; } }
    }
    const Z = D.self44;
    for (const e of led.filter((x) => x.scr === '44' && Z)) {
      const t = +e.dv, mo = +String(e.mon).slice(5, 7), u = Z.uses.find((x) => x.use === e.key), f = u && u.fams.find((x) => x.fam === e.col);
      if (!f || !(mo >= 1 && mo <= 12)) continue;
      f.m[mo] = (f.m[mo] || 0) + t; f.sum += t; u.sub[mo] = (u.sub[mo] || 0) + t; u.sum += t; Z.total[mo] = (Z.total[mo] || 0) + t; Z.sum += t;
      Z.fam[e.col] = Z.fam[e.col] || {}; Z.fam[e.col][mo] = (Z.fam[e.col][mo] || 0) + t;
      if (D.selfGap && D.selfGap[e.col]) D.selfGap[e.col][e.mon] = (D.selfGap[e.col][e.mon] || 0) + t;
      if (D.selfGap && D.selfGap['합계']) D.selfGap['합계'][e.mon] = (D.selfGap['합계'][e.mon] || 0) + t;
    }
    D.ledN = led.length;
    return D;
  }
  const api = { apply, UP62, STK62 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PANLED = api;
})(typeof window !== 'undefined' ? window : globalThis);
