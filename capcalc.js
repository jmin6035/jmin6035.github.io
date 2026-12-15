/* 생산 가능일 계산(12/15 사용자 '메일 양식처럼 주면 t/hr · 작업순서까지 계산해서 작업 가능 일수가 몇 일 나오는지').
   붙여 넣은 주문 표(담당자 · 최종고객사 · 계약번호 · 행번 · 두께 · 폭 · TOP · BACK · 규격 · Zn · 주문량 · 주문잔량 · 요청량 · 생산요청일 · 보호필름 · 비고 · SLEEVE · 소재매치량)를
   브라우저 안에서만 계산 — 주문 · 고객사는 어디에도 저장 · 전송하지 않음.
   기준(published/capcalc.enc.json, gadong-plan tools/capcalc_data.py): 도료 → 품명 · 라인 규칙 · 실측 L/S · 전환 휴지 조건표 · 정지 계획.
   계산 = tools/wo_sequence.py(작업지시 순서)와 같은 식: t/hr = 60 × 두께 × 폭 × L/S × 7.87 · 휴지 = wo_cost.parts × 라인 보정 · 순서 = 가까운 것부터 + 옮기기 · 뒤집기 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const LINES = ['1CCL', '2CCL', '3CCL', '4CCL'];
  const LNO = { '1CCL': '1라인', '2CCL': '2라인', '3CCL': '3라인', '4CCL': '4라인' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR');
  const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const WD = '일월화수목금토';
  const addD = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const dnm = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${WD[new Date(d + 'T00:00:00Z').getUTCDay()]})`;
  const TODAY = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);          // MES 일자(07시 기준, KST)
  const hm = (m0) => { const m = Math.round(m0); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`; };
  let B = null, ROWS = [], OVR = {};
  const SHORT = { '새 주문(계약행번)': '새 주문', '프린트 새 주문': '새 주문', '상도만 바뀜': '상도 색', '이면만 바뀜': '이면 색', '상도+이면 바뀜': '상도 · 이면 색', '하도+상도 바뀜': '하도 · 상도', '하도+상도+이면 바뀜': '하도 · 상도 · 이면', '도료 종류 바뀜': '도료 종류', '프린트로 들어감': '프린트 준비', '프린트에서 나옴': '프린트 정리', '프린트끼리 색 바뀜': 'Ink 색', '폭 넓어짐 ~50mm': 'Roll(폭↑)', '폭 넓어짐 50~100mm': 'Roll(폭↑)', '폭 넓어짐 100mm 초과': 'Roll(폭↑)', '폭 좁아짐 100mm 초과': '폭↓', '두께 1.1~1.3배': '두께 Dummy', '두께 1.3~1.5배': '두께 Dummy', '두께 1.5배 초과': '두께 Dummy', 'Lami 들어가고 나옴': 'Lami', '블록 바뀜': '블록 전환' };   // 표 칸 짧은 이름(분 단위) — 전체 이름은 휴지 칸 머리 설명

  /* ── 붙여 넣은 표 읽기 */
  /* 붙여 넣은 표 읽기(12/15 사용자 '엑셀 그대로 긁어 와도 · 다른 표로 해도 안 된다'):
     ① 머리 줄(계약번호 · 두께 · 폭 …)이 있으면 칸 이름으로 칸을 찾음 — 엑셀 칸 순서 · 칸 수가 달라도, 셀 안 줄바꿈(따옴표)도 됨
     ② 머리 줄이 없거나 칸이 안 갈리면 계약번호를 찾아 그 뒤 값을 차례로 읽음(메일 표 순서)
     보호필름(00 = 없음) · SLEEVE(0 · 빈칸 = 없음)도 읽어 속도에 씀 */
  const RX_CON = /^[A-Z]{4}[A-Z0-9]{8,}$/, RX_PNT = /^[A-Z]{2}\d[A-Z0-9]{5}$/, RX_ZN = /^(Z|M|AZ|AL|ZM|GI|GL)\d{2,3}$/i, RX_SPEC = /^[A-Z]{2}\d$/;
  const HEADW = new Set(['담당자', '최종고객사', '고객사', '계약번호', '행번', '두께', '폭', '규격', '주문량(A)', '주문잔량(A-B)', '주문잔량', '요청량', '생산요청일', '보호필름', '비고', '소재매치량', '(A-B)']);
  const isQty = (t) => /^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$/.test(t) && !/^0\d*$/.test(t);   // '00'(보호필름) · '0'(SLEEVE) 은 수량 아님
  const nv = (t) => parseFloat(String(t == null ? '' : t).replace(/,/g, ''));
  const hasPF = (v) => { v = String(v || '').trim().toUpperCase(); return !!v && !/^0+$/.test(v) && v !== 'N' && v !== '-'; };
  const hasSL = (v) => { v = String(v || '').trim().toUpperCase(); return !!v && !/^0+$/.test(v) && v !== 'N' && v !== '-'; };
  const cleanTxt = (txt) => String(txt || '').normalize('NFKC').replace(/[\u200b-\u200f\u2028\u2029\u2060\ufeff\u00ad]/g, '').replace(/[\u00a0\u3000]/g, ' ').replace(/\r\n?/g, '\n');
  function cells(txt) {   // 탭 · '|' 로 가른 줄들(엑셀 따옴표 셀 안 줄바꿈 처리)
    const sep = txt.includes('\t') ? '\t' : '|', rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (q) { if (c === '"' && txt[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c === '\n' ? ' ' : c; continue; }
      if (c === '"' && !cur.trim()) { q = true; continue; }
      if (c === sep) { row.push(cur.trim()); cur = ''; } else if (c === '\n') { row.push(cur.trim()); rows.push(row); row = []; cur = ''; } else cur += c;
    }
    row.push(cur.trim()); rows.push(row);
    return rows.map((r) => (sep === '|' ? r.filter((x, i) => !(x === '' && (i === 0 || i === r.length - 1))) : r)).filter((r) => r.some((x) => x));
  }
  const COLS = [['con', /계약|CON_NO/i], ['ln', /행번|SEQ/i], ['thk', /두께|THK/i], ['wdt', /^폭|폭$|WDT/i], ['top', /TOP|상도|앞면/i], ['back', /BACK|이면|뒷면/i], ['zn', /^Zn|도금량/i],
    ['req', /요청량/], ['rem', /잔량/], ['ord', /주문량/], ['wgt', /중량|WGT|톤/i], ['man', /담당/], ['grp', /그룹|부서/], ['pf', /필름|PF/i], ['sl', /SLEEVE|슬리브/i], ['spec', /규격/]];
  function byHeader(txt) {
    const R = cells(txt), hi = R.findIndex((r) => r.some((x) => /계약|CON_NO/i.test(x)) && r.some((x) => /두께|폭|THK|WDT/i.test(x)));
    if (hi < 0) return null;
    const H = R[hi].map((h) => h.replace(/\s/g, '')), idx = {};
    COLS.forEach(([k, rx]) => { const i = H.findIndex((h, n) => rx.test(h) && !Object.values(idx).includes(n)); if (i >= 0) idx[k] = i; });
    if (idx.con == null || idx.thk == null || idx.wdt == null) return null;
    const out = [], bad = [];
    for (const r of R.slice(hi + 1)) {
      const g = (k) => (idx[k] == null ? '' : String(r[idx[k]] == null ? '' : r[idx[k]]).trim());
      let con = g('con').toUpperCase().replace(/\s/g, ''), ln = g('ln');
      const m = con.match(/^([A-Z0-9]{12,})-(\d{2,4})$/); if (m) { con = m[1]; ln = ln || m[2]; }
      if (!RX_CON.test(con)) continue;
      const o = { con, ln, thk: nv(g('thk')), wdt: nv(g('wdt')), top: g('top').toUpperCase(), back: g('back').toUpperCase(), zn: g('zn'), spec: g('spec'),
        pf: hasPF(g('pf')), sl: hasSL(g('sl')), pfRaw: g('pf'), slRaw: g('sl'), pre: [g('man')].filter(Boolean), grpIn: g('grp') };
      o.q = ['ord', 'rem', 'req'].map((k) => nv(g(k)));
      const w = nv(g('wgt'));
      o.qv = isFinite(o.q[2]) && o.q[2] > 0 ? o.q[2] : isFinite(o.q[1]) && o.q[1] > 0 ? o.q[1] : isFinite(o.q[0]) && o.q[0] > 0 ? o.q[0] : w;
      if (!(o.thk > 0 && o.thk < 5) || !(o.wdt >= 300 && o.wdt <= 2000) || !(o.qv > 0)) { bad.push(con); continue; }
      out.push(o);
    }
    return out.length ? { out, bad } : null;
  }
  function byToken(txt) {
    const tk = txt.replace(/["']/g, ' ').split(/[\s|;]+/).flatMap((t) => { const m = t.match(/^([A-Za-z]{4}[A-Za-z0-9]{8,})-(\d{2,4})$/); return m ? [m[1], m[2]] : [t]; }).map((t) => (/^[a-z]{4}[a-z0-9]{8,}$/i.test(t) || /^[a-z]{2}\d[a-z0-9]{5}$/i.test(t) ? t.toUpperCase() : t)).filter(Boolean);
    const at = tk.map((t, i) => (RX_CON.test(t) ? i : -1)).filter((i) => i >= 0);
    const out = [], bad = [];
    at.forEach((i0, k) => {
      const seg = tk.slice(i0 + 1, k + 1 < at.length ? at[k + 1] : tk.length);
      const o = { con: tk[i0] }; let j = 0;
      const pre = []; for (let b = i0 - 1; b >= 0 && b >= i0 - 6; b--) { const t = tk[b]; if (!/[가-힣]/.test(t) || /\d/.test(t) || HEADW.has(t)) break; pre.unshift(t); }
      o.pre = pre;
      if (/^\d{2,4}$/.test(seg[j] || '')) o.ln = seg[j++];
      while (j < seg.length && !(/^\d*\.?\d+$/.test(seg[j]) && nv(seg[j]) > 0.1 && nv(seg[j]) < 4)) j++;
      o.thk = nv(seg[j++]);
      while (j < seg.length && !(/^[\d,]+(\.\d+)?$/.test(seg[j]) && nv(seg[j]) >= 500 && nv(seg[j]) <= 2000)) j++;
      o.wdt = nv(seg[j++]);
      const pts = []; while (j < seg.length && pts.length < 2) { if (RX_PNT.test(seg[j])) pts.push(seg[j]); else if (pts.length) break; j++; }
      [o.top, o.back] = [pts[0] || '', pts[1] || ''];
      if (RX_SPEC.test(seg[j] || '')) o.spec = seg[j++];
      if (RX_ZN.test(seg[j] || '')) o.zn = seg[j++];
      const q = []; while (j < seg.length && isQty(seg[j])) q.push(nv(seg[j++]));
      o.q = q; o.qv = q.length >= 3 ? q[2] : q[q.length - 1];
      while (j < seg.length && /월|일$|^\d{4}[-./]|^\d{1,2}\/\d{1,2}$/.test(seg[j])) j++;      // 생산요청일
      if (/^[A-Z0-9]{2}$/.test(seg[j] || '')) { o.pfRaw = seg[j++]; }                         // 보호필름(00 · Y1 · N1 · Z7)
      if (/^([A-Z]|0)$/.test(seg[j] || '')) { o.slRaw = seg[j++]; }                            // SLEEVE(T · 0)
      o.pf = hasPF(o.pfRaw); o.sl = hasSL(o.slRaw);
      if (!(o.thk > 0 && o.thk < 5) || !(o.wdt >= 500 && o.wdt <= 2000) || !(o.qv > 0)) { bad.push(o.con); return; }
      out.push(o);
    });
    return { out, bad, n: at.length };
  }
  function parse(txt) {
    const c = cleanTxt(txt);
    const h = byHeader(c), t = byToken(c);
    const pick = h && h.out.length >= t.out.length ? h : t;
    if (!pick.out.length) return { err: t.n ? `계약번호 ${t.n}건을 찾았지만 두께 · 폭 · 수량을 읽지 못했습니다.` : '계약번호(예: PXCXMC26A002)가 있는 줄을 찾지 못했습니다.' };
    const out = pick.out;
    const kg = out.some((o) => o.qv > 300);   // 메일 · 엑셀 표 = kg(22,180 = 22.2t)
    out.forEach((o, i) => { o.t = o.qv / (kg ? 1000 : 1); o.id = i; o.key = `${o.con}-${o.ln || ''}`; });
    return { rows: out, kg, bad: pick.bad, how: pick === h ? '머리 줄' : '계약번호 순서' };
  }

  /* ── 품명 · 라인 · 속도 */
  const ck = (code) => (code && code.length >= 7 ? `${code[0]}·${code.slice(3, 7)}` : null);       // GT5L020S → G·L020
  const sk = (code) => { const c = String(code || ''); return c.includes('·') ? c.split('·')[1] : c.length >= 7 ? c.slice(3, 7) : c; };
  function itemOf(o) {
    const top = String(o.top || ''), mac = /^M/i.test(o.zn || ''), al = /^AL/i.test(o.zn || '');
    const kind = /^[01]$/.test(top[2] || '') ? 'base' : 'print';   // 도료 3번째 글자 0·1 = 일반, 그 외 = 프린트(실적: GT5 613건 전부 PPG · 4CCL, KT5 448건 전부 PPK · 4CCL)
    let it = B.paint[`${top.slice(0, 2)}|${kind}`] || B.paint[`${top.slice(0, 2)}|base`] || '';
    const base = it.replace('(MAC)', '');
    return { item: base, label: mac ? base + '(MAC)' : base, al, print: /^PP/.test(base) };
  }
  function linesOf(o) {
    const r = (o.al && B.rules[o.item + '-AL']) || B.rules[o.label] || B.rules[o.item];
    if (!r) return { cands: LINES.slice(), src: '규칙 없음 — 네 라인 모두' };
    if (r.must) return { cands: [r.must], src: `필수 ${LNO[r.must]}` };
    const c = [...r.prefer, ...r.backup.filter((l) => !r.prefer.includes(l))];
    return { cands: c.length ? c : LINES.slice(), src: `우선 ${r.prefer.map((l) => l[0]).join('·')}${r.backup.length ? ` · 백업 ${r.backup.map((l) => l[0]).join('·')}` : ''}` };
  }
  function speed(l, o) {   // 12/15 사용자 '슬리브 · 보호필름 유무마다 전부 다르다' — 1년 코일 실적(라인 · 품명 · 두께대 · 필름 · 슬리브) 먼저
    const band = (Math.floor(o.thk * 10) / 10).toFixed(1), pf = o.pf ? 1 : 0, sl = o.sl ? 1 : 0;
    const cs = (B.cspd || {})[`${l}|${o.item}|${band}|${pf}|${sl}`];
    const tag = `필름 ${pf ? '있음' : '없음'} · 슬리브 ${sl ? '있음' : '없음'}`;
    if (cs) return [cs[0], `실적 ${cs[1]}코일(같은 품명 · 두께 ${band}대 · ${tag})`];
    const k = (pf || sl) ? (((B.pfk || {})[l] || {})[`${pf}|${sl}`] || 1) : 1;
    const v = B.rspeed[`${o.thk.toFixed(2)}|${Math.round(o.wdt)}|${ck(o.top)}|${LNO[l]}`];
    const fx = (x, why) => [Math.round(x * k), `${why}${k !== 1 ? ` × ${tag} 보정 ${k}` : ''}`];
    if (v) return fx(v, '실측(같은 두께 · 폭 · 색)');
    const pick = B.spec.filter((x) => x[0] === l && x[1] === o.item && x[2] === band).sort((a, b) => b[6] - a[6])[0];
    if (pick) return fx(pick[5], `같은 품명 · 두께 ${band}대 실적`);
    if (B.lspd[`${l}|${o.item}`]) return fx(B.lspd[`${l}|${o.item}`], '같은 품명 실적');
    return fx(80, '실적 없음 — 기본 80');
  }
  const tph = (l, o) => 60 * o.thk / 1000 * o.wdt / 1000 * speed(l, o)[0] * B.grav;

  /* ── 전환 휴지(tools/wo_cost.parts 그대로) */
  function parts(p, x, l) {
    if (!p) return [];
    const out = [];
    const ct = sk(p.top) !== sk(x.top), cb = !!(p.back && x.back && sk(p.back) !== sk(x.back));
    const pa = p.block === 'print', pb = x.block === 'print';
    if (p.block !== x.block && B.learn[`${l}|${p.block}>${x.block}`]) return [['블록 바뀜', B.learn[`${l}|${p.block}>${x.block}`]]];
    out.push(pb ? '프린트 새 주문' : '새 주문(계약행번)');
    if (ct && cb) out.push('상도+이면 바뀜'); else if (ct) out.push('상도만 바뀜'); else if (cb) out.push('이면만 바뀜');
    if (pb && !pa) out.push('프린트로 들어감');
    if (pa && !pb) out.push('프린트에서 나옴');
    if (pa && pb && ct) out.push('프린트끼리 색 바뀜');
    const dw = x.wdt - p.wdt;
    const kw = dw > 5 && dw <= 50 ? '폭 넓어짐 ~50mm' : dw > 50 && dw <= 100 ? '폭 넓어짐 50~100mm' : dw > 100 ? '폭 넓어짐 100mm 초과' : dw < -100 ? '폭 좁아짐 100mm 초과' : null;
    if (kw) out.push(kw);
    const r = Math.max(x.thk, p.thk) / Math.min(x.thk, p.thk);
    const kt = r > 1.1 && r <= 1.3 ? '두께 1.1~1.3배' : r > 1.3 && r <= 1.5 ? '두께 1.3~1.5배' : r > 1.5 ? '두께 1.5배 초과' : null;
    if (kt) out.push(kt);
    if (String(p.top || '')[0] !== String(x.top || '')[0]) out.push('도료 종류 바뀜');
    const sc = B.scale[l] || 1;
    return out.map((c) => [c, ((B.trans[c] || {})[l] || 0) * sc]).filter((z) => z[1] > 0);
  }
  const dmin = (p, x, l) => parts(p, x, l).reduce((s, z) => s + z[1], 0);
  const cost = (seq, l) => seq.reduce((s, x, i) => s + (i ? dmin(seq[i - 1], x, l) : 0), 0);
  function order(list, l) {   // 가까운 것부터(넓은 폭 · 같은 색 먼저 시작) → 1~3개 옮기기 · 구간 뒤집기를 줄지 않을 때까지(wo_sequence.improve)
    if (list.length < 2) return list.slice();
    const starts = [list.slice().sort((a, b) => b.wdt - a.wdt || a.thk - b.thk)];
    let best = null;
    for (const s0 of starts.concat(list.map((x) => [x]))) {
      const left = list.filter((x) => x !== s0[0]), seq = [s0[0]];
      while (left.length) { const p = seq[seq.length - 1]; let k = 0, kv = Infinity; left.forEach((x, i) => { const v = dmin(p, x, l) - x.wdt * 1e-4; if (v < kv) { kv = v; k = i; } }); seq.push(left.splice(k, 1)[0]); }
      const c = cost(seq, l); if (!best || c < best[0]) best = [c, seq];
    }
    let seq = best[1], bc = best[0];
    for (let round = 0; round < 8; round++) {
      let better = false; const n = seq.length;
      for (let k = 1; k <= 3; k++) for (let i = 0; i + k <= n; i++) {
        const seg = seq.slice(i, i + k), rest = seq.slice(0, i).concat(seq.slice(i + k));
        for (let j = 0; j <= rest.length; j++) { if (j === i) continue; const c2 = rest.slice(0, j).concat(seg, rest.slice(j)); const v = cost(c2, l); if (v < bc - 0.05) { seq = c2; bc = v; better = true; } }
      }
      for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { const c2 = seq.slice(0, i).concat(seq.slice(i, j + 1).reverse(), seq.slice(j + 1)); const v = cost(c2, l); if (v < bc - 0.05) { seq = c2; bc = v; better = true; } }
      if (!better) break;
    }
    return seq;
  }

  /* ── 순서대로 생산 시간 · 전환 휴지 · 누계(가동계획 · 정지 계획과 무관 — 이 물량만 하루 24시간으로 쳤을 때, 12/15 사용자) */
  function steps(seq, l) {
    let cum = 0;
    return seq.map((x, i) => {
      const dz = i ? parts(seq[i - 1], x, l) : [];
      const dm = dz.reduce((s, z) => s + z[1], 0);
      const [ls, src] = speed(l, x), th = tph(l, x), run = x.t / th * 60;
      cum += dm + run;
      return { x, ls, src, th, run, dm, dz, cum };
    });
  }

  function compute() {
    ROWS.forEach((o) => {
      Object.assign(o, itemOf(o));
      const mes = (B.cman || {})[o.con];
      o.man = o.pre.find((t) => (B.mgrp || {})[t]) || (mes && mes[1]) || o.pre[0] || '-';
      o.grp = (o.grpIn ? o.grpIn.replace(/판매그룹|그룹/g, '') : '') || (mes && mes[0]) || (B.mgrp || {})[o.man] || (/^.{4}K/.test(o.con) ? '컬러수출' : '-');
      o.gsrc = mes ? 'MES 주문' : (B.mgrp || {})[o.man] ? '담당자 소속' : '계약번호';
      o.block = o.print ? 'print' : (o.item === 'PVS2' ? 'pvs2' : 'general');
      const lc = linesOf(o); o.cands = lc.cands; o.lsrc = lc.src;
      o.line = OVR[o.id] && LINES.includes(OVR[o.id]) ? OVR[o.id] : o.cands[0];
    });
    const res = {};
    for (const l of LINES) {
      const list = ROWS.filter((o) => o.line === l); if (!list.length) continue;
      const tl = steps(order(list, l), l);
      const run = tl.reduce((s, z) => s + z.run, 0), dm = tl.reduce((s, z) => s + z.dm, 0), t = list.reduce((s, o) => s + o.t, 0);
      res[l] = { tl, run, dm, t, tph: t / (run / 60) };
    }
    return res;
  }

  const dd = (m) => n1(m / 1440);
  function render() {
    const res = compute(), Ls = Object.keys(res);
    const run = Ls.reduce((s, l) => s + res[l].run, 0), dm = Ls.reduce((s, l) => s + res[l].dm, 0), tT = Ls.reduce((s, l) => s + res[l].t, 0);
    const big = Ls.reduce((a, l) => Math.max(a, res[l].run + res[l].dm), 0);   // 라인마다 따로 돌면 가장 긴 라인이 생산 일수
    const pr = run / (run + dm) * 100;
    $('cc-ans').innerHTML = `<div class="ans-h">생산 일수</div>
      <div class="ans-n">${dd(big)}<small>일</small></div><div class="ans-s" style="margin:0">${hm(big)}</div>
      <div class="ans-s">${n0(tT)}t · ${ROWS.length}건${Ls.length > 1 ? ` · ${Ls.length}개 라인 동시(가장 긴 라인 기준, 합치면 ${dd(run + dm)}일)` : ''}</div>
      <div class="bar" role="img" aria-label="생산 ${hm(run)}, 전환 휴지 ${hm(dm)}"><i class="p" style="width:${pr}%"></i><i class="d" style="width:${100 - pr}%"></i></div>
      <div class="leg"><span><i class="p"></i>생산 <b>${hm(run)}</b></span><span><i class="d"></i>전환 휴지 <b>${hm(dm)}</b></span></div>
      ${(() => { const G = {}; ROWS.forEach((o) => { const g = G[o.grp] || (G[o.grp] = { t: 0, n: 0, m: {} }); g.t += o.t; g.n += 1; g.m[o.man] = (g.m[o.man] || 0) + o.t; });
        return `<table class="ln gp v2-grid"><thead><tr><th>그룹</th><th>톤</th><th>건</th><th>담당자</th></tr></thead><tbody>${Object.entries(G).sort((a, b) => b[1].t - a[1].t).map(([g, v]) => `<tr><th>${esc(g)}</th><td><b>${n1(v.t)}t</b></td><td>${v.n}건</td><td>${Object.entries(v.m).sort((a, b) => b[1] - a[1]).map(([m, t]) => `${esc(m)} ${n1(t)}t`).join(' · ')}</td></tr>`).join('')}</tbody></table>`; })()}
      ${Ls.length > 1 ? `<table class="ln v2-grid"><tbody>${Ls.sort((a, b) => (res[b].run + res[b].dm) - (res[a].run + res[a].dm)).map((l) => `<tr><th>${LNO[l]}</th><td><b>${dd(res[l].run + res[l].dm)}일</b></td><td>${hm(res[l].run + res[l].dm)}</td><td>${n0(res[l].t)}t</td><td>${res[l].tl.length}건</td></tr>`).join('')}</tbody></table>` : ''}`;
    $('cc-ans').hidden = false; $('cc-wait').hidden = true;
    $('cc-lines').innerHTML = Ls.map((l) => { const r = res[l]; return `<section class="card cc-line"><h3>${LNO[l]} 작업 순서 <small>${r.tl.length}건 · ${n0(r.t)}t · 평균 ${n1(r.tph)} t/hr · 생산 ${hm(r.run)} + 전환 휴지 ${hm(r.dm)} = <b>${dd(r.run + r.dm)}일(${hm(r.run + r.dm)})</b></small></h3>
      <div class="scroll"><table class="dt-t v2-grid"><thead><tr><th>순서</th><th>그룹</th><th>담당자</th><th>계약번호 · 행번</th><th>품명</th><th>두께 × 폭</th><th>색<small style="display:block;font-weight:500;color:#cfd8ea">앞면 / 뒷면</small></th><th>필름 · 슬리브</th><th>요청량(t)</th><th>t/hr<small style="display:block;font-weight:500;color:#cfd8ea">L/S m/분</small></th><th>생산 시간</th><th>전환 휴지</th><th>누계(일)</th><th>라인</th></tr></thead><tbody>
      ${r.tl.map((z, i) => { const o = z.x; return `<tr class="${i % 2 ? 'z' : ''}"><td><b>${i + 1}</b></td><td title="그룹 근거: ${esc(o.gsrc)}"><b>${esc(o.grp)}</b></td><td>${esc(o.man)}</td><td class="cn">${esc(o.con)}-${esc(o.ln)}</td><td><b>${esc(o.label || '?')}</b></td><td><b>${o.thk.toFixed(2)} × ${n0(o.wdt)}</b></td><td>${esc(o.top)}<small>${esc(o.back)}</small></td><td>${o.pf ? '<b>필름</b>' : '-'}${o.sl ? '<small>슬리브</small>' : ''}</td><td>${n1(o.t)}</td>
        <td title="속도 근거: ${esc(z.src)}"><b>${n1(z.th)}</b><small>${z.ls}</small></td><td>${hm(z.run)}</td>
        <td class="dz" title="${esc(z.dz.map((q) => `${(B.names[q[0]] || [q[0]])[0]} ${Math.round(q[1])}분`).join('\n'))}">${i ? (z.dm > 0.5 ? `<b>${hm(z.dm)}</b><small>${z.dz.slice().sort((a, b) => b[1] - a[1]).slice(0, 3).map((q) => esc(SHORT[q[0]] || q[0])).join(' · ')}</small>` : '0분') : '-'}</td>
        <td><b>${dd(z.cum)}</b></td>
        <td title="${esc(o.lsrc)}"><select data-id="${o.id}" aria-label="라인 바꾸기">${LINES.map((k) => `<option value="${k}"${k === l ? ' selected' : ''}>${LNO[k]}${o.cands.includes(k) ? '' : ' ×'}</option>`).join('')}</select></td></tr>`; }).join('')}
      </tbody></table></div></section>`; }).join('');
    $('cc-res').hidden = false;
  }

  function run() {
    const p = parse($('cc-in').value);
    $('cc-err').textContent = p.err ? `${p.err} (붙여 넣은 글자 ${($('cc-in').value || '').length}자, 앞부분: ${($('cc-in').value || '').replace(/\s+/g, ' ').slice(0, 60)}…)` : ''; $('cc-read').textContent = '';
    if (p.err) { $('cc-res').hidden = true; $('cc-ans').hidden = true; $('cc-wait').hidden = false; return; }
    $('cc-read').textContent = `읽은 주문 ${p.rows.length}건 · ${n1(p.rows.reduce((x, o) => x + o.t, 0))}t(${p.how} 기준 · 필름 ${p.rows.filter((o) => o.pf).length}건 · 슬리브 ${p.rows.filter((o) => o.sl).length}건)`;
    if (p.bad && p.bad.length) $('cc-err').textContent = `못 읽은 줄 ${p.bad.length}건: ${p.bad.join(', ')} — 두께 · 폭 · 도료 · 수량 칸을 확인해 주세요`;
    ROWS = p.rows; OVR = {};
    render();
  }

  async function unlock(pw) {
    try {
      const env = await GP.latest('capcalc.enc.json'); if (!env) throw new Error('자료 없음');
      B = await GP.decryptJSON(env, pw);
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      $('cc-lock').hidden = true; $('cc-main').hidden = false;
    } catch (e) {
      $('cc-form').hidden = false; $('cc-msg').textContent = '암호가 맞지 않거나 자료를 못 읽었습니다.';
    }
  }
  $('cc-go').addEventListener('click', run);
  $('cc-in').addEventListener('paste', () => setTimeout(run, 0));   // 붙여 넣으면 바로 계산
  $('cc-clear').addEventListener('click', () => { $('cc-in').value = ''; $('cc-res').hidden = true; $('cc-ans').hidden = true; $('cc-wait').hidden = false; $('cc-err').textContent = ''; });
  $('cc-lines').addEventListener('change', (e) => { const s = e.target.closest('select[data-id]'); if (!s) return; OVR[s.dataset.id] = s.value; render(); });
  $('cc-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('cc-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) unlock(s); else { $('cc-form').hidden = false; document.querySelector('#cc-lock h2').textContent = '분석 암호'; }
  window.CAPCALC = { parse, compute, get rows() { return ROWS; } };
})();
