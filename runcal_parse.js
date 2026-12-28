/* 가동 일정 읽기 — 엑셀(선행관리 도금가동 · 컬러가동 시트)에서 복사해 붙여 넣은 글을 라인 · 날짜별 가동시간 · 생산량 · 표시로 바꾼다.
   모양: 제목('27.1월 …) → 날짜 줄(1 2 3 …) → 요일 줄 → 라인 묶음(도금: 강종 줄 · M/C S/D 줄 · 가동시간 / 컬러: 표시 줄 · 가동시간 · 생산량) → 특기사항 */
(function (g) {
  const cells = (txt) => { const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < txt.length; i++) { const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"' && cur === '') q = true;
      else if (ch === '\t') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch; }
    row.push(cur); rows.push(row); return rows.map((r) => r.map((c) => c.replace(/\s+/g, ' ').trim())); };
  const num = (s) => (/^-?[\d,]+(\.\d+)?$/.test(String(s).trim()) ? parseFloat(String(s).replace(/,/g, '')) : NaN);
  const famOf = (s) => { const z = String(s).replace(/\s/g, '').toUpperCase(); return z === 'AZ' ? 'AZ' : z === 'AL' ? 'AL' : /^MAC/.test(z) ? 'MAC' : /^(AL-?)?STS$/.test(z) ? 'AL-STS' : ''; };
  const LINE = /^[1-4]C[GC]L$/, WD = '일월화수목금토';
  const pad = (n) => String(n).padStart(2, '0');
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const wd1 = (y, m) => new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  function dayCols(r) {   // 날짜 줄이면 { 칸: 일 } · 날짜 글(2027-01-01)이 있으면 ym 도
    let best = null, ym = '';
    for (let s = 0; s < r.length; s++) { const m = {}; let d = 0, c = s, y2 = '';
      for (; c < r.length; c++) { const iso = r[c].match(/^(\d{4})-(\d{2})-(\d{2})/), v = iso ? +iso[3] : num(r[c]); if (v !== d + 1) break; if (iso) y2 = `${iso[1]}-${iso[2]}`; d++; m[c] = d; }
      if (d >= 20 && (!best || d > Object.keys(best).length)) { best = m; ym = y2; } if (d >= 20) break; }
    return best ? { cols: best, ym } : null;
  }
  function guessYm(title, n, w1, today) {   // 제목의 연 · 월이 요일과 맞으면 그대로, 아니면 요일 · 일수가 맞는 가장 가까운 달
    const ok = (y, m) => dim(y, m) === n && (w1 < 0 || wd1(y, m) === w1);
    if (title && ok(title[0], title[1])) return { ym: `${title[0]}-${pad(title[1])}`, sure: true };
    const t = new Date(today + 'T00:00:00Z'); let bestD = 99, best = '';
    for (let k = -14; k <= 14; k++) { const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + k, 1)), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; if (ok(y, m) && Math.abs(k) < bestD) { bestD = Math.abs(k); best = `${y}-${pad(m)}`; } }
    return { ym: best, sure: false };
  }
  function parse(txt, today) {
    const R = cells(txt), blocks = []; let title = null, B = null, buf = [];
    const flush = () => { if (!B || !buf.length) { buf = []; return; }
      const line = (buf.map((x) => x.line).filter(Boolean)[0]) || ''; if (!line) { buf = []; return; }
      const hr = buf.find((x) => x.lab === '가동시간'), tr = buf.find((x) => x.lab === '생산량'), L = B.lines[line] = {};
      Object.entries(B.cols).forEach(([c, d]) => { const e = { h: 0, t: 0, f: {}, m: [] };
        if (hr) { const v = num(hr.r[c] || ''); e.h = v > 0 ? Math.round(v * 10) / 10 : 0; } else e.h = null;
        buf.forEach((x) => { const v = x.r[c] || ''; if (!v || x === hr) return;
          if (x === tr) { const n = num(v); if (n > 0) e.t = n; return; }
          const n = num(v); if (x.fam) { if (n > 0) e.f[x.fam] = (e.f[x.fam] || 0) + n; return; }
          if (isNaN(n)) e.m.push(v); });
        if (!tr) e.t = Object.values(e.f).reduce((a, b) => a + b, 0);
        L[d] = e; });
      let span = ''; Object.keys(L).map(Number).sort((a, b) => a - b).forEach((d) => { const e = L[d], s = e.m.find((v) => /휴지|보수|수리/.test(v)); if (s) span = s; else if (e.h === 0 && !e.m.length && span) e.m.push(span.replace(/\(.*$/, '')); else if (e.h > 0) span = ''; });
      buf = []; };
    R.forEach((r) => { const j = r.join(' ');
      const tm = j.match(/['’‘]\s*(\d{2})\s*\.\s*(\d{1,2})\s*월/); if (tm && r.filter(Boolean).length <= 3) { flush(); title = [2000 + +tm[1], +tm[2], /컬러/.test(j) ? 'cc' : /도금/.test(j) ? 'cg' : '']; B = null; return; }
      const dc = dayCols(r); if (dc) { flush(); B = { cols: dc.cols, ymIso: dc.ym, title, lines: {}, w1: -1, first: Math.min(...Object.keys(dc.cols).map(Number)) }; blocks.push(B); title = null; return; }
      if (!B) return;
      if (B.w1 < 0 && !Object.keys(B.lines).length && !buf.length) { const w = WD.indexOf(r[B.first] || ''); if (w >= 0 && (r[B.first] || '').length === 1) { B.w1 = w; return; } }
      const head = r.slice(0, B.first).filter(Boolean), lab = head.join('').replace(/\s/g, '');
      if (/^특기사항/.test(lab)) { flush(); B.done = 1; B.sts = {}; B.stsK = {}; }
      if (B.done) { if (B.done > 8) return; B.done++;   // 특기사항: AL-STS 생산일과 (임) · (직) — 날짜 칸에 적힌 글만 읽음
        Object.entries(B.cols).forEach(([c, d]) => { const v = r[c] || ''; if (/STS/i.test(v)) B.sts[d] = 1; const k = v.match(/^\(([^)]+)\)$/); if (k) B.stsK[d] = k[1].trim(); });
        const lb = Object.values(B.cols).length && Object.keys(B.cols).map((c) => (r[c] || '').trim()).find((v) => v === '임' || v === '직'); if (lb) { const nm = lb === '임' ? '임가공' : '직판'; B.stsQ = B.stsQ || {}; Object.entries(B.cols).forEach(([c, d]) => { const v = +String(r[c] || '').replace(/,/g, ''); if (v > 0) (B.stsQ[d] = B.stsQ[d] || {})[nm] = v; }); } return; }   // '임' · '직' 줄 = 날짜별 톤
      const line = head.find((c) => LINE.test(c.replace(/\s/g, ''))) || '', l2 = lab.replace(/[1-4]C[GC]L/, '');
      if (line && buf.some((x) => x.line && x.line !== line.replace(/\s/g, ''))) flush();
      buf.push({ r, line: line.replace(/\s/g, ''), lab: l2, fam: famOf(l2) });
      const cur = buf.map((x) => x.line).filter(Boolean)[0] || '';
      if (l2 === '생산량' || (l2 === '가동시간' && /CGL/.test(cur))) flush(); });
    flush();
    const out = [];
    blocks.forEach((b) => { const n = Object.keys(b.cols).length, ls = Object.keys(b.lines); if (!ls.length) return;
      const g2 = b.ymIso ? { ym: b.ymIso, sure: true } : guessYm(b.title, n, b.w1, today);
      if (b.sts && b.lines['2CGL']) Object.keys(b.sts).forEach((d) => { if (b.lines['2CGL'][d]) { b.lines['2CGL'][d].s = b.stsK[d] || '생산'; if (b.stsQ && b.stsQ[d]) b.lines['2CGL'][d].q = b.stsQ[d]; } });
      out.push({ ym: g2.ym, sure: g2.sure, kind: ls.some((l) => /CGL/.test(l)) ? 'cg' : 'cc', titleYm: b.title ? `${b.title[0]}-${pad(b.title[1])}` : '', n, lines: b.lines }); });
    return out;
  }
  const api = { parse, cells };
  if (typeof module !== 'undefined') module.exports = api; g.RCP = api;
})(typeof window !== 'undefined' ? window : globalThis);
