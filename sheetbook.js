/* 엑셀 시트 탭(12/16 사용자 '선행관리 회의 시트 · 세부판매계획 시트 두 개 — 양식 서식 그대로, 수식 그대로, 수정 · 저장 반드시').
   자료 = published/sheetbook_<id>.enc.json(gadong-plan tools/sheetbook_build.py 가 엑셀 시트 XML 을 그대로 옮김: 값 · 수식 · 서식 · 병합 · 너비 · 높이 · 숨김 · 틀 고정).
   계산 = HyperFormula(엑셀 호환 계산 엔진, GPL-3.0, vendor/) — 칸을 고치면 연결된 수식이 엑셀처럼 바로 다시 계산.
   저장 = 공유 저장소 cgl_capcalc(분석 암호로 잠금), 키 sb:<id>:<시각> 한 판씩 — 기준 엑셀 대비 고친 칸 전부 + 메모 · 누가 · 언제. 판끼리 비교해 칸별 조정 이력 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const BOOKS = [['hoeui', '선행관리 · 회의'], ['sebu', '세부판매 · 세부판매계획']];
  const PW_KEY = 'cgl-analysis-pw';
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const who = () => { try { return localStorage.getItem('cgl-who') || ''; } catch (e) { return ''; } };
  const kst = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString(); return `${+d.slice(5, 7)}/${+d.slice(8, 10)} ${d.slice(11, 16)}`; };
  const colName = (n) => { let s = ''; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  const A = (r, c) => colName(c) + r;
  let BID = (location.hash.slice(1) || 'hoeui'); if (!BOOKS.some((b) => b[0] === BID)) BID = 'hoeui';
  let PW = '', B = null, HF = null, SID = 0, BASE = {}, ED = {}, SAVED = {}, UNDO = [], VERS = [], SEL = [1, 1], Z = 0.85;
  try { Z = +localStorage.getItem('cgl-sb-zoom') || 0.85; } catch (e) { /* 기본 */ }
  const HW = 46, HH = 22;   // 줄 번호 칸 너비 · 열 머리 높이

  // ───── 숫자 서식(엑셀 서식 문자열 그대로 — 구역(양수;음수;0;글자) · [색] · 천 단위 · 소수 · % · 글자 · 날짜)
  const FCACHE = new Map();
  function fmtParts(fmt) {
    if (FCACHE.has(fmt)) return FCACHE.get(fmt);
    const secs = []; let cur = '', q = false;
    for (let i = 0; i < fmt.length; i++) { const ch = fmt[i]; if (ch === '"') q = !q; if (ch === ';' && !q) { secs.push(cur); cur = ''; } else cur += ch; if (ch === '\\' && !q) { cur += fmt[++i] || ''; } }
    secs.push(cur);
    const out = secs.map((s) => { const m = s.match(/\[(Red|Blue|Black|Green|White|Yellow|Magenta|Cyan|Color\d+)\]/i); return { s: s.replace(/\[[^\]]*\]/g, ''), color: m ? m[1].toLowerCase() : null }; });
    FCACHE.set(fmt, out); return out;
  }
  const COLORS = { red: '#ff0000', blue: '#0000ff', green: '#008000', black: '#000', white: '#fff', yellow: '#ff0', magenta: '#f0f', cyan: '#0ff' };
  function numSec(v, s) {
    // 글자 조각(따옴표 · \x · _x · *x) 정리
    let pct = 0, body = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"') { const j = s.indexOf('"', i + 1); body += '\u0001' + s.slice(i + 1, j < 0 ? s.length : j) + '\u0002'; i = j < 0 ? s.length : j; continue; }
      if (ch === '\\') { body += '\u0001' + (s[i + 1] || '') + '\u0002'; i++; continue; }
      if (ch === '_') { body += '\u0001 \u0002'; i++; continue; }
      if (ch === '*') { i++; continue; }
      if (ch === '%') pct++;
      body += ch;
    }
    const lit = body.replace(/\u0001([^\u0002]*)\u0002/g, '');
    if (/[yd]|m(?![^\u0001]*\u0002)/i.test(lit) && !/[0#?]/.test(lit) && typeof v === 'number') return dateFmt(v, body);
    const m = lit.match(/[0#?,.]+/);
    if (!m) return body.replace(/\u0001([^\u0002]*)\u0002/g, '$1').replace('@', '');
    let core = m[0];
    const thousands = /[0#?],[0#?]/.test(core);
    let scale = 0; while (/,$/.test(core)) { scale++; core = core.slice(0, -1); }
    const dec = (core.split('.')[1] || '').replace(/[^0#?]/g, '');
    const minDec = (dec.match(/0/g) || []).length, maxDec = dec.length;
    let x = Math.abs(v) * Math.pow(100, pct) / Math.pow(1000, scale);
    let t = x.toLocaleString('en-US', { useGrouping: thousands, minimumFractionDigits: minDec, maximumFractionDigits: maxDec });
    const intPart = core.split('.')[0];
    if (!/0/.test(intPart) && /^0(\.|$)/.test(t)) t = t.replace(/^0/, '');
    // 첫 숫자 자리 앞뒤 글자
    let res = '', placed = false;
    const tok = body.split(/(\u0001[^\u0002]*\u0002)/);
    tok.forEach((p) => {
      if (p.startsWith('\u0001')) { res += p.slice(1, -1); return; }
      const mm = p.match(/[0#?,.]+/);
      if (mm && !placed) { res += p.slice(0, mm.index) + t + p.slice(mm.index + mm[0].length).replace(/[0#?,.]/g, ''); placed = true; } else res += p.replace(/[0#?]/g, '');
    });
    return res.replace('@', '');
  }
  const lit = (sec) => { let o = ''; for (let i = 0; i < sec.length; i++) { const ch = sec[i]; if (ch === '"') { const j = sec.indexOf('"', i + 1); o += sec.slice(i + 1, j < 0 ? sec.length : j); i = j < 0 ? sec.length : j; } else if (ch === '\\') { o += sec[i + 1] || ''; i++; } else if (ch === '_') { o += ' '; i++; } else if (ch === '*') { i++; } else o += ch; } return o.trim() === '' ? '' : o; };   // 글자 구역: 따옴표 · \x · _x(빈칸) · *x(채움) 처리
  const WDK = '일월화수목금토';
  function dateFmt(v, body) {
    const d = new Date(Math.round((v - 25569) * 864e5));
    const Y = d.getUTCFullYear(), Mo = d.getUTCMonth() + 1, D = d.getUTCDate(), wd = d.getUTCDay();
    let out = '';
    const parts = body.split(/(\u0001[^\u0002]*\u0002)/);
    parts.forEach((p) => {
      if (p.startsWith('\u0001')) { out += p.slice(1, -1); return; }
      out += p.replace(/yyyy|yy|mmmm|mmm|mm|m|dd|d|aaaa|aaa|ddd/gi, (k) => {
        const l = k.toLowerCase();
        return l === 'yyyy' ? Y : l === 'yy' ? String(Y).slice(2) : l === 'mm' ? String(Mo).padStart(2, '0') : l === 'm' ? Mo : l === 'mmm' || l === 'mmmm' ? Mo + '월'
          : l === 'dd' ? String(D).padStart(2, '0') : l === 'd' ? D : l === 'aaaa' ? WDK[wd] + '요일' : l === 'aaa' || l === 'ddd' ? WDK[wd] : k;
      });
    });
    return out;
  }
  function show(v, st) {
    if (v == null || v === '') return ['', null];
    if (typeof v === 'object') return [v.value || '#오류', null];   // 계산 오류(#REF! 등)
    if (typeof v === 'boolean') return [v ? 'TRUE' : 'FALSE', null];
    const fmt = st.fmt;
    if (typeof v !== 'number') {
      if (fmt) { const P = fmtParts(fmt); if (P[3] && P[3].s.includes('@')) return [lit(P[3].s).replace('@', v), P[3].color]; }
      return [String(v), null];
    }
    if (!fmt || /^general$/i.test(fmt)) { const r = Math.abs(v) >= 1e11 ? v.toExponential(4) : String(Math.round(v * 1e10) / 1e10); return [r.length > 12 ? String(+v.toPrecision(10)) : r, null]; }
    const P = fmtParts(fmt);
    const sec = v > 0 || (v === 0 && !P[2]) ? P[0] : v < 0 ? (P[1] || P[0]) : P[2];
    const neg = v < 0 && !P[1];
    const t = numSec(v, sec.s);
    return [(neg && t !== '' && !/^[-\s]*$/.test(t) ? '-' : '') + t, sec.color];
  }

  // ───── 화면 크기(엑셀 너비 · 높이 × 배율)
  let CX = [], RY = [], CWs = [], RHs = [], COVER = new Map(), MERGE = new Map(), HIDEC = new Set(), HIDER = new Set();
  function geom() {
    HIDEC = new Set(B.hideC); HIDER = new Set(B.hideR);
    CX = [0, 0]; CWs = [0];
    for (let c = 1; c <= B.C; c++) { const w = HIDEC.has(c) ? 0 : Math.round((B.colw[c] || B.dcw) * Z); CWs[c] = w; CX[c + 1] = CX[c] + w; }
    RY = [0, 0]; RHs = [0];
    for (let r = 1; r <= B.R; r++) { const h = HIDER.has(r) ? 0 : Math.max(0, Math.round((B.rowh[r] != null ? B.rowh[r] : B.drh) * Z)); RHs[r] = h; RY[r + 1] = RY[r] + h; }
    COVER = new Map(); MERGE = new Map();
    B.merges.forEach(([r1, c1, r2, c2]) => { MERGE.set(r1 * 20000 + c1, [r2, c2]); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) COVER.set(r * 20000 + c, [r1, c1]); });
    $('sb-spacer').style.width = (HW + CX[B.C + 1]) + 'px'; $('sb-spacer').style.height = (HH + RY[B.R + 1]) + 'px';
  }
  const bsearch = (P, v, n) => { let lo = 1, hi = n; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m] <= v) lo = m; else hi = m - 1; } return lo; };

  // ───── 칸 서식 → CSS
  const BW = { thin: 1, hair: 1, dotted: 1, dashed: 1, dashDot: 1, dashDotDot: 1, medium: 2, mediumDashed: 2, mediumDashDot: 2, mediumDashDotDot: 2, slantDashDot: 2, thick: 3, double: 3 };
  const BS = { dotted: 'dotted', dashed: 'dashed', mediumDashed: 'dashed', dashDot: 'dashed', dashDotDot: 'dashed', mediumDashDot: 'dashed', mediumDashDotDot: 'dashed', double: 'double', hair: 'dotted' };
  const SCSS = [];
  /* 12/20 사용자 '선행관리 세부판매계획 시트 수정' — 표 양식 시안 B(짙은 남색 · 금색 · 옅은 베이지)로 다시 칠함.
     칸 위치 · 병합 · 숫자 · 수식 · 줄 구분(색이 다른 칸은 다른 색 그대로 갈라짐)은 엑셀 그대로, 색만 바꿈. '엑셀 색' 단추 = 원래 엑셀 색(12/16 '양식 그대로'). */
  let RAW = false; try { RAW = localStorage.getItem('cgl-sb-raw') === '1'; } catch (e) { /* 기본 */ }
  const BXF = { FFFFFF: ['ffffff'], FFFF99: ['faf5e6'], FFFFCC: ['fcf9ef'], FFFF00: ['e4cf96', '3d2f14'], FFC000: ['e3c27c', '4a3408'],
    D7E4BD: ['efe7d4', '3d2f14'], EBF1DE: ['f5f7f9'], CCFFCC: ['f1f4f1'], C6D9F1: ['d9e2ee'], DCE6F2: ['eef2f8'], B9CDE5: ['d3ddea'], CCECFF: ['e9eff7'], CCFFFF: ['eef3f8'],
    B7DEE8: ['dfe6ef', '14233a'], '8EB4E3': ['d9c08a', '3d2f14'], DDD9C3: ['ece6d6', '3d2f14'], FDEADA: ['faf4ee'], FCD5B4: ['f4e3d0'], FCD5B5: ['f4e3d0'], FAC090: ['ecd2b4'], F2DCDB: ['f8eceb'], F2F2F2: ['f4f5f7'] };
  const BXT = { '0000FF': '1f5fae', FF0000: 'b8362c', C00000: 'b8362c' };
  const BXB = (st, c) => { if (c !== '000000') return [st, c]; const w = BW[st] || 1; return w >= 2 ? ['thin', '44546a'] : st === 'dotted' || st === 'hair' ? ['dotted', 'd5dbe3'] : ['thin', 'd5dbe3']; };
  const BXH = { '8EB4E3': 1, FFC000: 1, FFFF00: 1 }, BXN = { FAC090: 1, FCD5B4: 1, FCD5B5: 1, FDEADA: 1 };   // BXN = 입력 표시 칸(주황) — 머리 줄에 있어도 그대로   // 머리 줄에서 금색으로 띄울 칸(분기 · 강조)
  let HDR_R = 0;   // 틀 고정 줄(표 머리) — 이 줄까지 색 칸은 남색 머리
  function scss(i, hdr) {
    const ck = i * 2 + (hdr ? 1 : 0);
    if (SCSS[ck] != null) return SCSS[ck];
    const s0 = B.styles[i] || {}; let bg = '', bd = '', tx = '';
    let s = s0;
    if (!RAW) { const ob = String(s0.bg || '').toUpperCase(), f = ob && BXF[ob]; s = Object.assign({}, s0); if (f) { s.bg = f[0]; if (f[1] && (!s0.c || s0.c === '000000')) s.c = f[1]; } if (s0.c && BXT[String(s0.c).toUpperCase()]) s.c = BXT[String(s0.c).toUpperCase()];
      if (s0.bd) { s.bd = {}; Object.entries(s0.bd).forEach(([k, [st, c]]) => { s.bd[k] = BXB(st, String(c).toUpperCase()); }); }
      if (hdr && ob && ob !== 'FFFFFF' && !BXN[ob]) { s.bg = BXH[ob] ? 'b08a3c' : '14233a'; s.c = 'ffffff'; s.b = true; if (s.bd) Object.keys(s.bd).forEach((k) => { s.bd[k] = ['thin', '2c3f5c']; }); } }
    if (s.bg) bg += `background:#${s.bg};`;
    if (s.bd) Object.entries(s.bd).forEach(([k, [st, c]]) => { const side = { l: 'left', r: 'right', t: 'top', b: 'bottom' }[k]; bd += `border-${side}:${Math.max(1, Math.round((BW[st] || 1) * Math.min(1, Z + 0.15)))}px ${BS[st] || 'solid'} #${c};`; });
    tx += `font-size:${((s.sz || 11) * 4 / 3 * Z).toFixed(1)}px;`;
    if (s.b) tx += 'font-weight:700;'; if (s.i) tx += 'font-style:italic;'; if (s.u || s.st) tx += `text-decoration:${s.u ? 'underline' : ''} ${s.st ? 'line-through' : ''};`;
    if (s.c) tx += `color:#${s.c};`;
    tx += `align-items:${s.v === 'top' ? 'flex-start' : s.v === 'center' ? 'center' : 'flex-end'};`;
    if (s.ind) tx += `padding-left:${3 + s.ind * 9 * Z}px;`;
    SCSS[ck] = { bg, bd, tx, h: s.h, wrap: !!s.wrap };
    return SCSS[ck];
  }

  // ───── 그리기: 줄 번호 · 열 머리 · 고정 칸(왼쪽 위) · 고정 줄 · 고정 열 · 본문 4 구역
  const VAL = (r, c) => { const v = HF.getCellValue({ sheet: SID, row: r - 1, col: c - 1 }); return v; };
  const CELL = new Map();   // 키 → [서식, 원래 값, 수식]
  function draw() {
    const sc = $('sb-scroll'), W = sc.clientWidth, H = sc.clientHeight, sl = sc.scrollLeft, st = sc.scrollTop;
    const stage = $('sb-stage'); stage.style.width = W + 'px'; stage.style.height = H + 'px';
    const fr = Math.min(B.freeze[0], B.R), fc = Math.min(B.freeze[1], B.C); HDR_R = fr;
    const fw = CX[fc + 1], fh = RY[fr + 1];
    // 보이는 범위
    const c0 = bsearch(CX, fw + sl, B.C), c1 = bsearch(CX, fw + sl + W - HW, B.C);
    const r0 = bsearch(RY, fh + st, B.R), r1 = bsearch(RY, fh + st + H - HH, B.R);
    const zones = [
      { x: HW, y: HH, w: fw, h: fh, ox: 0, oy: 0, rs: [1, fr], cs: [1, fc] },
      { x: HW + fw, y: HH, w: W - HW - fw, h: fh, ox: fw + sl, oy: 0, rs: [1, fr], cs: [Math.max(fc + 1, c0), c1] },
      { x: HW, y: HH + fh, w: fw, h: H - HH - fh, ox: 0, oy: fh + st, rs: [Math.max(fr + 1, r0), r1], cs: [1, fc] },
      { x: HW + fw, y: HH + fh, w: W - HW - fw, h: H - HH - fh, ox: fw + sl, oy: fh + st, rs: [Math.max(fr + 1, r0), r1], cs: [Math.max(fc + 1, c0), c1] },
    ];
    let html = '';
    zones.forEach((z) => {
      if (z.w <= 0 || z.h <= 0 || z.rs[0] > z.rs[1] || z.cs[0] > z.cs[1]) return;
      let bg = '', fg = '', sel = '';
      const done = new Set();
      const put = (r, c, rr2, cc2) => {
        const x = CX[c] - z.ox, y = RY[r] - z.oy, w = CX[cc2 + 1] - CX[c], h = RY[rr2 + 1] - RY[r];
        if (w <= 0 || h <= 0) return;
        const k = r * 20000 + c, cell = CELL.get(k), s = cell ? scss(cell[0], r <= HDR_R) : null;
        const v = VAL(r, c), ed = ED[A(r, c)] != null;
        bg += `<div class="gl" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${s ? s.bg + s.bd : ''}"></div>`;
        if (v !== null && v !== '' && v !== undefined) {
          const [t, col] = show(v, cell ? B.styles[cell[0]] || {} : {});
          if (t !== '') {
            const isNum = typeof v === 'number', hal = s && s.h && s.h !== 'general' ? s.h : (isNum ? 'right' : (typeof v === 'object' ? 'center' : 'left'));
            const jc = hal === 'center' || hal === 'centerContinuous' ? 'center' : hal === 'right' ? 'flex-end' : 'flex-start';
            let ww = w;
            if (!isNum && !(s && s.wrap) && jc === 'flex-start' && !MERGE.has(k)) {   // 엑셀처럼 오른쪽 빈 칸으로 글자 넘침
              for (let cc = cc2 + 1; cc <= Math.min(B.C, cc2 + 30); cc++) { const vv = VAL(r, cc); if ((vv !== null && vv !== '') || COVER.has(r * 20000 + cc) || MERGE.has(r * 20000 + cc)) break; ww += CWs[cc]; }
            }
            fg += `<div class="t${s && s.wrap ? ' w' : ''}" style="left:${x}px;top:${y}px;width:${ww}px;height:${h}px;justify-content:${jc};${s ? s.tx : ''}${col ? `color:${COLORS[col] || '#000'};` : ''}${s && s.wrap ? `text-align:${hal === 'center' ? 'center' : hal === 'right' ? 'right' : 'left'};` : ''}">${esc(t)}</div>`;
          }
        }
        if (ed) fg += `<div class="edd" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`;
        if (SEL[0] >= r && SEL[0] <= rr2 && SEL[1] >= c && SEL[1] <= cc2) sel = `<div class="sel" style="left:${x - 1}px;top:${y - 1}px;width:${w + 2}px;height:${h + 2}px"></div>`;
      };
      for (let r = z.rs[0]; r <= z.rs[1]; r++) {
        if (!RHs[r]) continue;
        for (let c = z.cs[0]; c <= z.cs[1]; c++) {
          if (!CWs[c]) continue;
          const k = r * 20000 + c;
          const cv = COVER.get(k);
          if (cv) { const ak = cv[0] * 20000 + cv[1]; if (!done.has(ak)) { done.add(ak); const m = MERGE.get(ak); put(cv[0], cv[1], m[0], m[1]); } continue; }
          const m = MERGE.get(k);
          if (m) { if (!done.has(k)) { done.add(k); put(r, c, m[0], m[1]); } continue; }
          put(r, c, r, c);
        }
      }
      html += `<div class="sb-ly" style="left:${z.x}px;top:${z.y}px;width:${z.w}px;height:${z.h}px">${bg}${fg}${sel}</div>`;
    });
    // 열 머리 · 줄 번호
    let ch = '', rh = '';
    const colHead = (c, ox) => { if (!CWs[c]) return; ch += `<div class="hd${SEL[1] === c ? ' on' : ''}" style="left:${CX[c] - ox}px;top:0;width:${CWs[c]}px;height:${HH}px">${colName(c)}</div>`; };
    for (let c = 1; c <= fc; c++) colHead(c, 0);
    let chs = ''; const ch0 = ch; ch = '';
    for (let c = Math.max(fc + 1, c0); c <= c1; c++) colHead(c, fw + sl);
    chs = ch;
    const rowHead = (r, oy) => { if (!RHs[r]) return; rh += `<div class="hd${SEL[0] === r ? ' on' : ''}" style="left:0;top:${RY[r] - oy}px;width:${HW}px;height:${RHs[r]}px">${r}</div>`; };
    for (let r = 1; r <= fr; r++) rowHead(r, 0);
    const rh0 = rh; rh = '';
    for (let r = Math.max(fr + 1, r0); r <= r1; r++) rowHead(r, fh + st);
    html += `<div class="sb-ly" style="left:0;top:0;width:${HW}px;height:${HH}px"><div class="hd" style="left:0;top:0;width:${HW}px;height:${HH}px"></div></div>`;
    html += `<div class="sb-ly" style="left:${HW}px;top:0;width:${fw}px;height:${HH}px">${ch0}</div><div class="sb-ly" style="left:${HW + fw}px;top:0;width:${W - HW - fw}px;height:${HH}px">${chs}</div>`;
    html += `<div class="sb-ly" style="left:0;top:${HH}px;width:${HW}px;height:${fh}px">${rh0}</div><div class="sb-ly" style="left:0;top:${HH + fh}px;width:${HW}px;height:${H - HH - fh}px">${rh}</div>`;
    if (fw) html += `<div class="sb-ly" style="left:${HW + fw - 1}px;top:0;width:2px;height:${H}px;background:var(--sb-frz,#8a93a3)"></div>`;
    if (fh) html += `<div class="sb-ly" style="left:0;top:${HH + fh - 1}px;width:${W}px;height:2px;background:var(--sb-frz,#8a93a3)"></div>`;
    stage.innerHTML = html;
  }
  let raf = 0; const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };

  // ───── 고르기 · 입력
  function cellAt(ev) {
    const sc = $('sb-scroll'), rc = sc.getBoundingClientRect(), x = ev.clientX - rc.left, y = ev.clientY - rc.top;
    if (x < HW || y < HH || x > sc.clientWidth || y > sc.clientHeight) return null;
    const fr = B.freeze[0], fc = B.freeze[1], fw = CX[fc + 1], fh = RY[fr + 1];
    const gx = x - HW < fw ? x - HW : x - HW + sc.scrollLeft, gy = y - HH < fh ? y - HH : y - HH + sc.scrollTop;
    let r = bsearch(RY, gy, B.R), c = bsearch(CX, gx, B.C);
    const cv = COVER.get(r * 20000 + c); if (cv) [r, c] = cv;
    return [r, c];
  }
  const raw = (r, c) => { const a = A(r, c); if (ED[a] != null) return ED[a]; const x = CELL.get(r * 20000 + c); return x ? (x[2] || (x[1] == null ? '' : String(x[1]))) : ''; };
  function pick(r, c) {
    SEL = [Math.max(1, Math.min(B.R, r)), Math.max(1, Math.min(B.C, c))];
    const a = A(SEL[0], SEL[1]); $('sb-ad').value = a; $('sb-in').value = raw(SEL[0], SEL[1]);
    $('sb-his').textContent = hist(a); $('sb-his').title = $('sb-his').textContent;
    ensureVisible(); redraw();
  }
  function ensureVisible() {
    const sc = $('sb-scroll'), fr = B.freeze[0], fc = B.freeze[1], fw = CX[fc + 1], fh = RY[fr + 1];
    const [r, c] = SEL, W = sc.clientWidth - HW - fw, H = sc.clientHeight - HH - fh;
    if (c > fc) { const x0 = CX[c] - fw, x1 = CX[c + 1] - fw; if (x0 < sc.scrollLeft) sc.scrollLeft = x0; else if (x1 > sc.scrollLeft + W) sc.scrollLeft = x1 - W; }
    if (r > fr) { const y0 = RY[r] - fh, y1 = RY[r + 1] - fh; if (y0 < sc.scrollTop) sc.scrollTop = y0; else if (y1 > sc.scrollTop + H) sc.scrollTop = y1 - H; }
  }
  const step = (dr, dc) => { let [r, c] = SEL; do { r += dr; } while (dr && r > 1 && r < B.R && !RHs[r]); do { c += dc; } while (dc && c > 1 && c < B.C && !CWs[c]); const m = MERGE.get(SEL[0] * 20000 + SEL[1]); if (m && dr > 0) r = m[0] + 1; if (m && dc > 0) c = m[1] + 1; pick(r, c); };
  function setCell(r, c, text, rec = true) {
    const a = A(r, c), base = BASE[a] == null ? '' : BASE[a];
    const prev = ED[a] != null ? ED[a] : base;
    if (text === prev) return false;
    if (rec) UNDO.push([r, c, prev]);
    if (text === base) delete ED[a]; else ED[a] = text;
    const t = String(text).trim();
    let content = text;
    if (t === '') content = null; else if (t[0] === '=') content = t; else { const n = t.replace(/,/g, ''); content = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?%?$/i.test(n) ? (n.endsWith('%') ? parseFloat(n) / 100 : parseFloat(n)) : t; }
    try { HF.setCellContents({ sheet: SID, row: r - 1, col: c - 1 }, [[content]]); } catch (e) { msg('수식을 못 읽음: ' + e.message); }
    return true;
  }
  function commit() {
    const v = $('sb-in').value;
    if (setCell(SEL[0], SEL[1], v)) { dirty(); }
    redraw();
  }
  const msg = (t) => { $('sb-msg').textContent = t; };
  const dirty = () => { const n = Object.keys(ED).length, ch = JSON.stringify(ED) !== JSON.stringify(SAVED); msg(ch ? `저장 안 한 고침 있음 · 고친 칸 ${n}개` : `고친 칸 ${n}개(저장됨)`); $('sb-hn').textContent = `(${n}칸)`; drawHist(); };

  // ───── 조정 이력(판끼리 비교)
  function hist(a) {
    const out = []; let prev = BASE[a] == null ? '' : BASE[a];
    VERS.slice().reverse().forEach((v) => { const now = (v.edits || {})[a] != null ? v.edits[a] : (BASE[a] == null ? '' : BASE[a]); if (now !== prev) { out.push(`${kst(v.at)}${v.who ? ' ' + v.who : ''}: ${prev === '' ? '(빈칸)' : prev} → ${now === '' ? '(빈칸)' : now}`); prev = now; } });
    if (ED[a] != null && ED[a] !== prev) out.push(`지금(저장 전): ${prev === '' ? '(빈칸)' : prev} → ${ED[a]}`);
    return out.length ? '조정 이력 ' + out.slice(-3).join(' · ') : (BASE[a] != null || CELL.has(SEL[0] * 20000 + SEL[1]) ? '원래 엑셀 값' : '');
  }
  function drawHist() {
    const ks = Object.keys(ED).sort((x, y) => { const [, a1, b1] = x.match(/([A-Z]+)(\d+)/), [, a2, b2] = y.match(/([A-Z]+)(\d+)/); return +b1 - +b2 || a1.length - a2.length || a1.localeCompare(a2); });
    $('sb-hlist').innerHTML = ks.slice(0, 400).map((a) => `<li><a href="#" data-a="${a}"><b>${a}</b></a> ${esc(BASE[a] == null || BASE[a] === '' ? '(빈칸)' : BASE[a])} → <b>${esc(ED[a] === '' ? '(빈칸)' : ED[a])}</b></li>`).join('') || '<li>고친 칸 없음</li>';
  }

  // ───── 저장 · 판
  async function put(key, state, obj) {
    const env = await GP.encryptJSON(obj, PW, '엑셀 시트 ' + BID);
    const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: who().slice(0, 40), skey: key, state, payload: JSON.stringify(env) }) });
    if (!r.ok) throw new Error(await r.text());
  }
  async function loadVers() {
    const r = await fetch(`${API}?select=id,at,who,skey,state,payload&skey=like.sb:${BID}:*&order=id.desc&limit=200`, { headers: HD });
    const L = await r.json(), out = [];
    const seenK = new Set(); for (const x of L) { if (seenK.has(x.skey)) continue; seenK.add(x.skey); if (x.state === 'delete') continue;   /* 12/20 같은 판의 지움 표시(최신 줄)가 있으면 그 판은 건너뜀 — 전엔 지운 12/16 시험 판을 계속 불러옴 */ try { const p = await GP.decryptJSON(JSON.parse(x.payload), PW); if (p.src && p.src !== B.src) p.old = true; out.push(Object.assign({ key: x.skey, at: x.at, who: x.who }, p)); } catch (e) { /* 다른 암호 */ } }
    VERS = out;
    $('sb-ver').innerHTML = `<option value="">저장한 판 ${VERS.length}개</option>` + VERS.map((v, i) => `<option value="${i}">${kst(v.at)}${v.who ? ' · ' + esc(v.who) : ''} · ${Object.keys(v.edits || {}).length}칸${v.note ? ' · ' + esc(v.note) : ''}${v.old ? ' (옛 기준)' : ''}${i === 0 ? ' — 최신' : ''}</option>`).join('');
  }
  function apply(edits) {
    Object.keys(ED).forEach((a) => { if (edits[a] == null) { const m = a.match(/([A-Z]+)(\d+)/); const c = m[1].split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); setCell(+m[2], c, BASE[a] == null ? '' : BASE[a], false); } });
    HF.batch(() => { Object.entries(edits).forEach(([a, v]) => { const m = a.match(/([A-Z]+)(\d+)/); const c = m[1].split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); setCell(+m[2], c, v, false); }); });
    UNDO = [];
  }
  $('sb-save').addEventListener('click', async () => {
    if (!Object.keys(ED).length && !VERS.length) { msg('고친 칸이 없습니다'); return; }
    const b = $('sb-save'); b.disabled = true; msg('저장 중…');
    try {
      await put(`sb:${BID}:${Date.now().toString(36)}`, 'save', { edits: ED, note: ($('sb-note').value || '').trim(), src: B.src, n: Object.keys(ED).length });
      SAVED = Object.assign({}, ED); $('sb-note').value = ''; await loadVers(); msg(`저장함 · 고친 칸 ${Object.keys(ED).length}개 · ${kst(new Date().toISOString())}`);
    } catch (e) { msg('저장 실패: ' + String(e.message || e).slice(0, 80)); }
    b.disabled = false;
  });
  $('sb-ver').addEventListener('change', () => {
    const v = VERS[+$('sb-ver').value]; if (!v) return;
    if (JSON.stringify(ED) !== JSON.stringify(SAVED) && !confirm('저장 안 한 고침이 있습니다. 버리고 이 판을 불러올까요?')) { $('sb-ver').value = ''; return; }
    apply(v.edits || {}); SAVED = Object.assign({}, ED); dirty(); pick(SEL[0], SEL[1]); msg(`불러옴: ${kst(v.at)} 판${v.old ? '(옛 기준 엑셀에서 고친 판)' : ''}`);
  });
  $('sb-reset').addEventListener('click', () => { if (!confirm('저장하지 않은 고침을 버리고 마지막 저장 판으로 돌아갈까요?')) return; apply(SAVED); dirty(); pick(SEL[0], SEL[1]); });
  $('sb-undo').addEventListener('click', () => { const u = UNDO.pop(); if (!u) return; setCell(u[0], u[1], u[2], false); dirty(); pick(u[0], u[1]); });

  // ───── 엑셀(서식 · 수식 · 고친 값 그대로)
  let xlsP = null;
  const needXls = () => xlsP || (xlsP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js?v=2611120206'; s.onload = () => ok(window.ExcelJS); s.onerror = no; document.head.appendChild(s); }));
  $('sb-xls').addEventListener('click', async () => {
    const b = $('sb-xls'); b.disabled = true; msg('엑셀 만드는 중…(수십 초)');
    try {
      const X = await needXls(), wb = new X.Workbook(), ws = wb.addWorksheet(B.sheet, { views: [{ state: 'frozen', xSplit: B.freeze[1], ySplit: B.freeze[0], zoomScale: 85 }] });
      Object.entries(B.aux || {}).forEach(([nm, vals]) => { const w = wb.addWorksheet(nm, { state: 'hidden' }); Object.entries(vals).forEach(([a, v]) => { w.getCell(a).value = v; }); });
      for (let c = 1; c <= B.C; c++) { const col = ws.getColumn(c); col.width = ((B.colw[c] || B.dcw) - 5) / 7; if (HIDEC.has(c)) col.hidden = true; }
      for (let r = 1; r <= B.R; r++) { const row = ws.getRow(r); if (B.rowh[r] != null) row.height = B.rowh[r] * 3 / 4; if (HIDER.has(r)) row.hidden = true; }
      const XS = B.styles.map((s) => {
        const o = { font: { name: '맑은 고딕', size: s.sz || 11, bold: !!s.b, italic: !!s.i, underline: !!s.u, strike: !!s.st, color: s.c ? { argb: 'FF' + s.c } : undefined } };
        if (s.bg) o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + s.bg } };
        if (s.bd) { o.border = {}; Object.entries(s.bd).forEach(([k, [st, c]]) => { o.border[{ l: 'left', r: 'right', t: 'top', b: 'bottom' }[k]] = { style: st, color: { argb: 'FF' + c } }; }); }
        if (s.fmt) o.numFmt = s.fmt;
        o.alignment = { horizontal: s.h, vertical: s.v === 'center' ? 'middle' : s.v, wrapText: !!s.wrap, indent: s.ind || undefined };
        return o;
      });
      CELL.forEach((x, k) => {
        const r = Math.floor(k / 20000), c = k % 20000, a = A(r, c), cell = ws.getCell(r, c);
        const t = ED[a] != null ? ED[a] : (x[2] || x[1]);
        const v = VAL(r, c);
        if (typeof t === 'string' && t.startsWith('=')) cell.value = { formula: t.slice(1), result: typeof v === 'object' && v ? undefined : v };
        else if (ED[a] != null) cell.value = typeof v === 'object' ? null : v; else cell.value = x[1];
        const st = XS[x[0]]; if (st) { cell.font = st.font; if (st.fill) cell.fill = st.fill; if (st.border) cell.border = st.border; if (st.numFmt) cell.numFmt = st.numFmt; cell.alignment = st.alignment; }
      });
      Object.keys(ED).forEach((a) => { if (!CELL.has(+a.match(/\d+/)[0] * 20000 + a.match(/[A-Z]+/)[0].split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0))) { const t = ED[a]; ws.getCell(a).value = t.startsWith('=') ? { formula: t.slice(1) } : (isNaN(+t.replace(/,/g, '')) ? t : +t.replace(/,/g, '')); } });
      B.merges.forEach(([r1, c1, r2, c2]) => { try { ws.mergeCells(r1, c1, r2, c2); } catch (e) { /* 겹침 */ } });
      const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      a.download = `${B.sheet}_${new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      msg('엑셀 내려받음');
    } catch (e) { msg('엑셀 실패: ' + String(e.message || e).slice(0, 80)); }
    b.disabled = false;
  });

  // ───── 시작
  async function open(pw) {
    try {
      $('sb-lmsg').textContent = '자료 여는 중…';
      const env = await GP.latest(`sheetbook_${BID}.enc.json`); if (!env) throw new Error('자료 없음');
      B = await GP.decryptJSON(env, pw); PW = pw; try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
    } catch (e) { $('sb-form').hidden = false; $('sb-lock').querySelector('h2').textContent = '분석 암호'; $('sb-lmsg').textContent = String(e.message || e).includes('자료') ? '시트 자료를 못 찾았습니다' : '암호가 맞지 않습니다'; return; }
    $('sb-lmsg').textContent = `수식 ${B.cells.filter((x) => x[4]).length.toLocaleString()}개 계산 중…`;
    await new Promise((ok) => setTimeout(ok, 20));
    const mat = Array.from({ length: B.R }, () => new Array(B.C).fill(null));
    CELL.clear();
    B.cells.forEach(([r, c, s, v, f]) => {
      CELL.set(r * 20000 + c, [s, v, f]);
      const a = A(r, c); BASE[a] = f || (v == null ? '' : String(v));
      mat[r - 1][c - 1] = f ? f.replace(/_xlfn\./g, '') : (typeof v === 'string' && /^[='']/.test(v) ? "'" + v : v);   // 글자 앞 ' · = 는 글자 그대로(계산 엔진이 ' 를 지우지 않게)
    });
    const sheets = { [B.sheet]: mat };
    Object.entries(B.aux || {}).forEach(([nm, vals]) => {
      let R = 1, C = 1; const cells = Object.entries(vals).map(([a, v]) => { const m = a.match(/([A-Z]+)(\d+)/); const c = m[1].split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0); R = Math.max(R, +m[2]); C = Math.max(C, c); return [+m[2], c, v]; });
      const mm = Array.from({ length: R }, () => new Array(C).fill(null)); cells.forEach(([r, c, v]) => { mm[r - 1][c - 1] = v; }); sheets[nm] = mm;
    });
    const t0 = performance.now();
    HF = HyperFormula.buildFromSheets(sheets, { licenseKey: 'gpl-v3', useColumnIndex: true, smartRounding: true });
    SID = HF.getSheetId(B.sheet);
    B.colw0 = Object.assign({}, B.colw); try { Object.entries(JSON.parse(localStorage.getItem(CWK()) || '{}')).forEach(([c, w]) => { B.colw[c] = +w; }); } catch (e) { /* 기본 */ }
    geom();
    $('sb-lock').hidden = true; $('sb-main').hidden = false;
    $('sb-zoom').value = String(Z);
    $('sb-meta').textContent = `기준 엑셀 ${B.src} · ${B.R}줄 × ${B.C}칸 · 수식 ${B.cells.filter((x) => x[4]).length.toLocaleString()}개 · 계산 ${Math.round(performance.now() - t0)}ms`;
    try { await loadVers(); if (VERS[0]) { apply(VERS[0].edits || {}); SAVED = Object.assign({}, ED); $('sb-ver').value = '0'; msg(`최신 저장 판: ${kst(VERS[0].at)}${VERS[0].who ? ' · ' + VERS[0].who : ''} · 고친 칸 ${Object.keys(ED).length}개${VERS[0].old ? ' (옛 기준 엑셀에서 고친 판)' : ''}`); } else msg('저장한 판 없음 — 원래 엑셀 그대로'); }
    catch (e) { msg('저장 판을 못 불러왔습니다(네트워크) — 원래 엑셀 그대로'); }
    $('sb-hn').textContent = `(${Object.keys(ED).length}칸)`; drawHist();
    pick(B.freeze[0] + 1 || 1, B.freeze[1] + 1 || 1);
  }

  $('sb-tabs').innerHTML = BOOKS.map(([k, nm]) => `<a href="#${k}"${k === BID ? ' aria-current="page"' : ''}>${nm}</a>`).join('');
  window.addEventListener('hashchange', () => { if (JSON.stringify(ED) !== JSON.stringify(SAVED) && !confirm('저장 안 한 고침이 있습니다. 다른 시트로 갈까요?')) { history.replaceState(null, '', '#' + BID); return; } location.reload(); });
  window.addEventListener('beforeunload', (e) => { if (B && JSON.stringify(ED) !== JSON.stringify(SAVED)) { e.preventDefault(); e.returnValue = ''; } });
  $('sb-scroll').addEventListener('scroll', redraw);
  window.addEventListener('resize', redraw);
  // 12/20 사용자 '열 조정 가능하게': 열 머리(A · B · C …) 경계를 끌면 그 열 너비가 바뀜(이 브라우저에 기억, 두 번 누르면 원래대로) — 엑셀 원본 · 저장 값은 그대로
  const CWK = () => 'cgl-sb-cw-' + BID;
  const colEdge = (e) => { const sc = $('sb-scroll'), rc = sc.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top; if (!B || y < 0 || y > HH || x < HW) return 0;
    const fc = B.freeze[1], fw = CX[fc + 1], gx = x - HW < fw ? x - HW : x - HW + sc.scrollLeft; const c = bsearch(CX, gx, B.C); const R = CX[c + 1];
    if (Math.abs(gx - R) <= 5 && CWs[c]) return c; if (c > 1 && Math.abs(gx - CX[c]) <= 5) { let k = c - 1; while (k > 0 && !CWs[k]) k--; return k; } return 0; };
  $('sb-scroll').addEventListener('mousemove', (e) => { if (!e.buttons) $('sb-scroll').style.cursor = colEdge(e) ? 'col-resize' : ''; });
  $('sb-scroll').addEventListener('mousedown', (e) => {
    const c = colEdge(e);
    if (c) { e.preventDefault(); const x0 = e.clientX, w0 = (B.colw[c] || B.dcw);
      const mv = (ev) => { B.colw[c] = Math.max(2, w0 + (ev.clientX - x0) / Z); geom(); redraw(); };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); try { const m = JSON.parse(localStorage.getItem(CWK()) || '{}'); m[c] = B.colw[c]; localStorage.setItem(CWK(), JSON.stringify(m)); } catch (err) { /* 무시 */ } };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); return; }
    const p = cellAt(e); if (p) { pick(p[0], p[1]); $('sb-scroll').focus(); }
  });
  $('sb-scroll').addEventListener('dblclick', (e) => { const ce = colEdge(e); if (ce) { if (B.colw0[ce] != null) B.colw[ce] = B.colw0[ce]; else delete B.colw[ce]; try { const m = JSON.parse(localStorage.getItem(CWK()) || '{}'); delete m[ce]; localStorage.setItem(CWK(), JSON.stringify(m)); } catch (err) { /* 무시 */ } geom(); redraw(); return; }
 const p = cellAt(e); if (p) { pick(p[0], p[1]); const i = $('sb-in'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } });
  $('sb-scroll').addEventListener('keydown', (e) => {
    if (!B) return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); $('sb-undo').click(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') { e.preventDefault(); $('sb-save').click(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'c') { const v = VAL(SEL[0], SEL[1]); navigator.clipboard && navigator.clipboard.writeText(typeof v === 'object' && v ? v.value : v == null ? '' : String(v)); return; }
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [1, 0], Tab: [0, 1] }[k];
    if (mv) { e.preventDefault(); step(e.shiftKey && (k === 'Enter' || k === 'Tab') ? -mv[0] : mv[0], e.shiftKey && (k === 'Enter' || k === 'Tab') ? -mv[1] : mv[1]); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); if (setCell(SEL[0], SEL[1], '')) dirty(); pick(SEL[0], SEL[1]); return; }
    if (k === 'F2') { e.preventDefault(); $('sb-in').focus(); return; }
    if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { const i = $('sb-in'); i.value = ''; i.focus(); }
  });
  // 12/16 사용자 '엑셀 긁어서 주면 읽어서 값 수정되게': 엑셀에서 복사한 칸(시트 통째 · 일부)을 고른 칸부터 붙여 넣음.
  //   입력 칸(숫자)만 바꾸고 수식 칸은 수식 그대로(값은 다시 계산), 글자(이름) 칸은 그대로 두고 줄 · 칸이 맞는지 확인에만 씀, 뺀 가격 열 · 줄은 건너뜀
  function tsv(txt) {   // 엑셀 클립보드 글: 탭 · 줄바꿈 구분, 줄바꿈 · 탭 · 따옴표가 든 칸은 "…"로 감쌈(따옴표는 "")
    const rows = []; let row = [], cur = '', q = false;
    txt = txt.replace(/\r\n?/g, '\n');
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
      if (ch === '"' && cur === '') { q = true; continue; }
      if (ch === '\t') { row.push(cur); cur = ''; continue; }
      if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; continue; }
      cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  const DROPC = () => new Set(B.dropC || []), DROPR = () => new Set(B.drop || []);
  const numOf = (t) => { const n = String(t).replace(/[,\s]/g, '').replace(/^△/, '-').replace(/^\((.*)\)$/, '-$1'); return n !== '' && n !== '-' && isFinite(+n) ? +n : null; };
  function pasteGrid(txt, r0, c0) {
    const L = tsv(txt);
    const dc = DROPC(), dr = DROPR();
    let ok = 0, bad = 0;
    L.forEach((row, i) => row.forEach((v, j) => {          // 줄 맞춤 확인: 원래 글자 칸과 붙여 넣은 글자가 같은가
      const r = r0 + i, c = c0 + j, x = CELL.get(r * 20000 + c);
      if (!x || x[2] || typeof x[1] !== 'string' || !x[1].trim() || !v.trim() || numOf(v) != null) return;
      if (x[1].trim() === v.trim()) ok++; else if (!/고객사[A-Z]/.test(x[1])) bad++;
    }));
    if (ok + bad >= 5 && ok / (ok + bad) < 0.85) return { err: `줄 · 칸이 맞지 않습니다(이름 칸 ${ok + bad}개 중 ${ok}개만 같음) — 엑셀의 ${A(1, 1)}부터 복사했다면 여기서도 ${A(1, 1)}을 고른 뒤 붙여 넣으세요` };
    let n = 0, keepF = 0, keepT = 0, same = 0;
    HF.batch(() => {
      L.forEach((row, i) => row.forEach((v, j) => {
        const r = r0 + i, c = c0 + j;
        if (r > B.R || c > B.C || dc.has(c) || dr.has(r)) return;
        const a = A(r, c), base = BASE[a] == null ? '' : BASE[a], x = CELL.get(r * 20000 + c);
        if (base.startsWith('=')) { keepF++; return; }                 // 수식 칸 = 수식 유지
        const pv = numOf(v), bv = numOf(base);
        if (x && typeof x[1] === 'string' && x[1].trim()) { keepT++; return; }   // 글자(이름 · 머리) 칸 = 그대로
        if (pv == null && !v.trim() && base === '') return;
        const cur = ED[a] != null ? ED[a] : base;
        // 엑셀은 '보이는 값'(서식대로 반올림)을 복사함 → 붙여 넣은 자리수 안에서 같으면 같은 값(원래 정밀 값 유지)
        const dp = ((String(v).replace(/[,\s%]/g, '').split('.')[1] || '').length), tol = 0.5 * Math.pow(10, -dp) + 1e-9;
        const pv2 = /%\s*$/.test(v) && pv != null ? pv / 100 : pv;
        const near = (q) => q != null && pv2 != null && (Math.abs(q - pv2) <= tol || (/%\s*$/.test(v) && Math.abs(q * 100 - pv) <= tol));
        if (near(numOf(cur))) { same++; return; }
        if (near(bv)) { if (ED[a] != null && setCell(r, c, base)) n++; else same++; return; }   // 원래 값으로 돌아옴
        if (setCell(r, c, pv != null ? String(pv) : v.trim())) n++;
      }));
    });
    return { n, keepF, keepT, same, ok, bad };
  }
  $('sb-scroll').addEventListener('paste', (e) => {
    const txt = (e.clipboardData && e.clipboardData.getData('text/plain')) || ''; if (!txt) return;
    e.preventDefault();
    const R = pasteGrid(txt, SEL[0], SEL[1]);
    if (R.err) { msg(R.err); return; }
    dirty(); pick(SEL[0], SEL[1]);
    msg(`붙여 넣음: 바뀐 입력 칸 ${R.n}개 · 수식 칸 ${R.keepF}개는 수식 유지 · 같은 값 ${R.same}개${R.ok ? ` · 이름 칸 ${R.ok}/${R.ok + R.bad} 일치` : ''} — 맞으면 [저장]`);
  });
  $('sb-pastehelp').addEventListener('click', () => { pick(1, 1); $('sb-scroll').focus(); msg('엑셀에서 이 시트를 통째로 고르고(Ctrl+A) 복사(Ctrl+C) → 여기서 붙여 넣기(Ctrl+V). A1 칸이 골라져 있습니다'); });
  $('sb-in').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); commit(); $('sb-scroll').focus(); step(e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0, e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0); }
    if (e.key === 'Escape') { $('sb-in').value = raw(SEL[0], SEL[1]); $('sb-scroll').focus(); }
  });
  $('sb-ad').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const m = $('sb-ad').value.trim().toUpperCase().match(/^([A-Z]{1,3})(\d+)$/); if (!m) { $('sb-ad').value = A(SEL[0], SEL[1]); return; } pick(+m[2], m[1].split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)); $('sb-scroll').focus(); });
  const rawBtn = $('sb-raw'); if (rawBtn) { const lab = () => { rawBtn.textContent = RAW ? '새 색' : '엑셀 색'; rawBtn.title = RAW ? '시안 B 색으로 보기' : '원래 엑셀 색으로 보기(칸 · 숫자는 같음)'; document.body.classList.toggle('sb-rawc', RAW); }; lab();
    rawBtn.addEventListener('click', () => { RAW = !RAW; try { localStorage.setItem('cgl-sb-raw', RAW ? '1' : '0'); } catch (e) { /* 무시 */ } lab(); SCSS.length = 0; redraw(); }); }
  $('sb-zoom').addEventListener('change', () => { Z = +$('sb-zoom').value; try { localStorage.setItem('cgl-sb-zoom', String(Z)); } catch (e) { /* 무시 */ } SCSS.length = 0; geom(); ensureVisible(); redraw(); });
  $('sb-hlist').addEventListener('click', (e) => { const a = e.target.closest('a[data-a]'); if (!a) return; e.preventDefault(); const m = a.dataset.a.match(/([A-Z]+)(\d+)/); pick(+m[2], m[1].split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)); });
  $('sb-form').addEventListener('submit', (e) => { e.preventDefault(); open($('sb-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) open(s); else { $('sb-form').hidden = false; $('sb-lock').querySelector('h2').textContent = '분석 암호'; }
})();
