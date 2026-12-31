/* 생산 가능일 계산(12/15 사용자 '메일 양식처럼 주면 t/hr · 작업순서까지 계산해서 작업 가능 일수가 몇 일 나오는지').
   붙여 넣은 주문 표(담당자 · 최종고객사 · 계약번호 · 행번 · 두께 · 폭 · TOP · BACK · 규격 · Zn · 주문량 · 주문잔량 · 요청량 · 생산요청일 · 보호필름 · 비고 · SLEEVE · 소재매치량)를
   브라우저 안에서만 계산 — 주문 · 고객사는 어디에도 저장 · 전송하지 않음.
   기준(published/capcalc.enc.json, gadong-plan tools/capcalc_data.py): 도료 → 품명 · 라인 규칙 · 실측 L/S · 전환 휴지 조건표 · 정지 계획.
   계산 = tools/wo_sequence.py(작업지시 순서)와 같은 식: t/hr = 60 × 두께 × 폭 × L/S × 7.87 · 휴지 = wo_cost.parts × 라인 보정 · 순서 = 가까운 것부터 + 옮기기 · 뒤집기 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const LINES = ['1CCL', '2CCL', '3CCL', '4CCL'], CGL = ['1CGL', '2CGL'], ALL = LINES.concat(CGL);   // 12/15 사용자 '도금도 가능하게': 1 · 2CGL
  const LNO = { '1CCL': '1라인', '2CCL': '2라인', '3CCL': '3라인', '4CCL': '4라인', '1CGL': '1CGL', '2CGL': '2CGL' };
  const isCG = (l) => /CGL$/.test(l);
  const capOf = (l) => (isCG(l) ? 1440 - (B.cg.equip[l] || 0) - (B.cg.nonfam[l] || 0) : 1440);   // 컬러 하루 = 24시간(12/28 사용자 '가동 캘린더에 나온 정지 시간 말고는 전부 24시간으로' — 12/21 실적 보정 없앰. 정지는 쓰는 화면이 따로 뺌)   // 도금 하루 = 1,440분 − 휴지(설비정지 · 비강종 더미, 엔진 값) · M/C 는 넣지 않음(12/15 사용자 '전환은 M/C 없이' · 12/16 '휴지 체크 다시 넣어라')
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR');
  const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const WD = '일월화수목금토';
  const addD = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const dnm = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${WD[new Date(d + 'T00:00:00Z').getUTCDay()]})`;
  const TODAY = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);          // MES 일자(07시 기준, KST)
  const hm = (m0) => { const m = Math.round(m0); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`; };
  const CLS = ['컬러건재', '컬러건재수출', '컬러가전'];
  let B = null, ROWS = [], OVR = {}, CLIP = '', PW = '', SAVES = [], CURK = '', DEEP = 0, WK = 0;
  const OCACHE = new Map(), SEARCH = {};   // 순서 기억(같은 라인 · 같은 주문 묶음이면 다시 안 짬) · 라인별 찾아본 출발점 수
  const CGS = { '두께 1.1~1.2배': '두께', '두께 1.2~1.35배': '두께', '두께 1.35~1.6배': '두께', '두께 1.6배 초과': '두께', '폭 넓어짐 ~50mm': '폭 넓어짐', '폭 넓어짐 50~100mm': '폭 넓어짐', '폭 넓어짐 100~200mm': '폭 넓어짐', '폭 넓어짐 200mm 초과': '폭 넓어짐', '폭 좁아짐 200mm 초과': '폭 좁아짐', '도유 종류 바뀜': '도유', '도유 양만 바뀜': '도유' };   // 도금 더미 짧은 이름
  const SHORT = { '강종 전환': '강종 전환', '강종 전환(M/C)': '강종 전환', '새 주문(계약행번)': '새 주문', '프린트 새 주문': '새 주문', '상도만 바뀜': '상도 색', '이면만 바뀜': '이면 색', '상도+이면 바뀜': '상도 · 이면 색', '하도+상도 바뀜': '하도 · 상도', '하도+상도+이면 바뀜': '하도 · 상도 · 이면', '도료 종류 바뀜': '도료 종류', '프린트로 들어감': '프린트 준비', '프린트에서 나옴': '프린트 정리', '프린트끼리 색 바뀜': 'Ink 색', '폭 넓어짐 ~50mm': 'Roll(폭↑)', '폭 넓어짐 50~100mm': 'Roll(폭↑)', '폭 넓어짐 100mm 초과': 'Roll(폭↑)', '폭 좁아짐 100mm 초과': '폭↓', '두께 1.1~1.3배': '두께 Dummy', '두께 1.3~1.5배': '두께 Dummy', '두께 1.5배 초과': '두께 Dummy', 'Lami 들어가고 나옴': 'Lami', '블록 바뀜': '블록 전환' };   // 표 칸 짧은 이름(분 단위) — 전체 이름은 휴지 칸 머리 설명

  /* ── 붙여 넣은 표 읽기 */
  /* 붙여 넣은 표 읽기(12/15 사용자 '엑셀 그대로 긁어 와도 · 다른 표로 해도 안 된다'):
     ① 머리 줄(계약번호 · 두께 · 폭 …)이 있으면 칸 이름으로 칸을 찾음 — 엑셀 칸 순서 · 칸 수가 달라도, 셀 안 줄바꿈(따옴표)도 됨
     ② 머리 줄이 없거나 칸이 안 갈리면 계약번호를 찾아 그 뒤 값을 차례로 읽음(메일 표 순서)
     보호필름(00 = 없음) · SLEEVE(0 · 빈칸 = 없음)도 읽어 속도에 씀 */
  const RX_CON = /^(?=[A-Z0-9]{9,14}$)(?=(?:\D*\d){2})[A-Z]{3,4}[A-Z0-9]+$/,   // PXCXMC26A002 · 옛 GFCA5B015(도료 8자 · 소재 AA6… · 코일 XA6… 와 구분)
       RX_CON_I = /^[a-z]{3,4}[a-z0-9]{5,10}$/i;
  const RX_PNT = /^[A-Z]{2}\d[A-Z0-9]{5}$/, RX_ZN = /^(Z|M|AZ|AL|ZM|GI|GL)\d{2,3}$/i, RX_SPEC = /^[A-Z]{2}\d$/;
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
  /* 12/21 사용자 '주문량이랑 요청량이 다르다 · 요청량으로': 수량 칸 = 요청량 > 주문잔량 > 주문량. 요청량 이름이 표마다 달라('요청량' · '생산요청량' · '요청량(t)' · 도금수출 '생산대상량') 모두 요청량으로 읽음 — 전엔 '생산대상량'을 못 읽어 주문량(또는 MES 잔량)으로 셈 */
  const COLS = [['con', /계약|CON_NO/i], ['ln', /행번|SEQ/i], ['thk', /두께|THK/i], ['wdt', /^폭|폭$|WDT/i], ['top', /TOP|상도|앞면/i], ['back', /BACK|이면|뒷면/i], ['zn', /^Zn|도금량|강종/i],
    ['req', /요청량|생산요청(?!일)|대상량|대상재|편성량/], ['rem', /잔량/], ['ord', /주문량/], ['wgt', /중량|WGT|톤/i], ['man', /담당/], ['grp', /그룹|부서/], ['pf', /필름|PF|P\/F/i], ['sl', /SLEEVE|슬리브/i], ['spec', /규격/], ['aft', /후처리|AFT/i], ['oil', /도유|OIL/i], ['usg', /용도|USG/i]];
  const find = (M, o) => M[`${o.con}|${o.ln || ''}`] || Object.entries(M).find(([k]) => k.startsWith(o.con + '|'))?.[1];
  let ASCC = false;   // 12/24: 도금 · 컬러 주문 양쪽에 있는 계약(PGC… 연속 계약)을 컬러로 읽는 중
  function fill(o) { o.mesX = [B.ord, B.cgord].some((M) => M && M[`${o.con}|${o.ln || ''}`]); fill0(o); }   // mesX = 계약번호-행번이 MES 주문에 그대로 있음(mes 는 같은 계약 다른 행번으로 채운 것도 참)
  function fill0(o) {   // 빈 칸은 MES 주문(계약 · 행번)에서: 두께 · 폭 · 도료 · 수량(요청량 없으면 잔량 → 주문량) · 슬리브 · 품명 · 예정 라인 — 도금 계약이면 도금 주문에서(강종 · 예정 CGL)
    const g = o.top || (ASCC && find(B.ord || {}, o)) ? null : find(B.cgord || {}, o);   // 12/24 검수: 연속 계약 때 컬러 주문에도 있는 줄만 도금 주문을 건너뜀(순수 도금 줄은 그대로 도금)
    if (g) {
      o.proc = 'cg'; o.mes = true; o.mesKg = g[4]; o.dual = !!find(B.ord || {}, o); const used = [];
      if (!(o.thk > 0)) { o.thk = g[0]; used.push('두께'); }
      if (!(o.wdt > 0)) { o.wdt = g[1]; used.push('폭'); }
      if (!(o.qv > 0)) { o.qv = g[3] > 0 ? g[3] : g[4]; o.qvKg = true; used.push(g[3] > 0 ? '잔량' : '주문량'); }
      o.cgFam = g[2]; o.mesLine = g[5]; o.cgGrp = g[6]; o.cgMan = g[7]; o.aft = o.aft || g[8]; o.oil = o.oil || g[9]; o.usg = o.usg || g[10]; o.cot = g[11] || ''; o.filled = used; return;
    }
    const M = (B.ord || {}), m = find(M, o);
    if (/^PG/i.test(o.con) && !o.top && !(ASCC && m)) {   // 12/16 사용자 '도금 넣었는데 왜 컬러가 뜨노': 'PG…' = 도금 계약 — 도금 진행 주문에 없고 같은 번호 컬러 주문만 있어도 도금으로(붙여 넣은 표에 도료 칸이 있을 때만 컬러)
      o.proc = 'cg'; o.mes = !!m; const used = [];
      if (m) { if (!(o.thk > 0)) { o.thk = m[0]; used.push('두께'); } if (!(o.wdt > 0)) { o.wdt = m[1]; used.push('폭'); } if (!(o.qv > 0)) { o.qv = m[4] > 0 ? m[4] : m[5]; o.qvKg = true; used.push(m[4] > 0 ? '잔량' : '주문량'); } }
      o.cgFam = /AZ|GL/i.test(o.zn || '') ? 'AZ' : /^M|ZM|MAC/i.test(o.zn || '') ? 'MAC' : /STS/i.test(o.zn || '') ? 'AL-STS' : 'AL'; o.filled = used; return;
    }
    o.proc = m || o.top ? 'cc' : (/^(AZ|AL|M|ZM|GL|A)\d/i.test(o.zn || '') || /STS/i.test(o.zn || '') ? 'cg' : 'cc');
    o.mes = !!m; if (!m) return; o.mesKg = m[5];
    const used = [];
    if (!(o.thk > 0)) { o.thk = m[0]; used.push('두께'); }
    if (!(o.wdt > 0)) { o.wdt = m[1]; used.push('폭'); }
    if (!o.top) { o.top = m[2]; used.push('도료'); }
    if (!o.back) o.back = m[3];
    if (!(o.qv > 0)) { o.qv = m[4] > 0 ? m[4] : m[5]; o.qvKg = true; used.push(m[4] > 0 ? '잔량' : '주문량'); }
    if (o.slRaw == null && m[7] != null) { o.slRaw = m[7]; o.sl = hasSL(m[7]); }
    o.mesItem = m[8]; o.mesLine = m[6]; o.usg = o.usg || m[9] || ''; o.filled = used;
  }
  const titleAt = (txt, con) => {   // 엑셀 시트 제목 '3라인 생산대상재' — 그 계약번호 바로 위 제목(여러 라인 구역을 한 번에 붙여도 구역마다)
    const pos = txt.toUpperCase().indexOf(con); let ln = '';
    for (const m of txt.matchAll(/(^|[^\d])([1-4](?:\s*[,·.\/]\s*[1-4])*)\s*라인\s*생산\s*대상/g)) { if (pos < 0 || m.index < pos) ln = m[2].match(/[1-4]/g).map((d) => `${d}CCL`).join(','); }   // '1,2 라인 생산대상재' = 1 · 2라인 둘 다
    return ln;
  };
  /* 12/31 사용자 '담당자마다 관리하는 말이 다 달라서 숫자를 잘 못 읽는다': 읽은 칸을 화면에 보여 주고 틀리면 그 자리에서 칸을 고름. 고른 것은 머리 줄이 같은 표에 다음부터 그대로(이 브라우저에 저장) */
  const CMAP_K = 'cc-colmap', cmapAll = () => { try { return JSON.parse(localStorage.getItem(CMAP_K) || '{}') || {}; } catch (e) { return {}; } };
  const cmapSet = (sig, k, name) => { const A = cmapAll(), m = A[sig] || {}; if (name) m[k] = name; else delete m[k]; if (Object.keys(m).length) A[sig] = m; else delete A[sig]; const ks = Object.keys(A); if (ks.length > 40) delete A[ks[0]]; try { localStorage.setItem(CMAP_K, JSON.stringify(A)); } catch (e) { /* 저장 못 해도 이번 계산은 됨 */ } };
  function byHeader(txt) {
    const R = cells(txt), isH = (r) => r.some((x) => /계약|CON_NO/i.test(x)) && r.some((x) => /두께|폭|THK|WDT/i.test(x));
    // 12/21: 머리 줄이 두 줄로 나뉜 표(1줄 = 고객사 · 두께 · 폭 · 주문량, 2줄 = 계약번호 · 생산요청량 — 자동차 진행 표)는 두 줄을 칸마다 합쳐 읽음
    let hi = R.findIndex(isH), two = false;
    if (hi < 0) { hi = R.findIndex((r, i) => i + 1 < R.length && isH(r.map((x, k) => `${x || ''} ${R[i + 1][k] || ''}`))); two = hi >= 0; }
    if (hi < 0) return null;
    const H0 = two ? R[hi].map((x, k) => `${x || ''}${R[hi + 1][k] || ''}`).concat(R[hi + 1].slice(R[hi].length)) : R[hi];
    const H = H0.map((h) => String(h).replace(/\s/g, '')), idx = {};
    COLS.forEach(([k, rx]) => { const i = H.findIndex((h, n) => rx.test(h) && !Object.values(idx).includes(n)); if (i >= 0) idx[k] = i; });
    const sig = H.join('|'), ov = cmapAll()[sig] || {}, picked = {};
    Object.entries(ov).forEach(([k, name]) => { const i = H.indexOf(name); if (i < 0) return; picked[k] = 1; if (k === 'qty') { idx.req = i; delete idx.rem; delete idx.ord; delete idx.wgt; } else idx[k] = i; });
    if (idx.wdt == null && idx.thk != null && /두께.*폭|폭.*두께/.test(H[idx.thk])) idx.wdt = idx.thk;   // '규격(두께×폭)' 한 칸
    if (idx.con == null || idx.thk == null || idx.wdt == null) return null;
    const out = [], bad = [], zero = [];
    for (const r of R.slice(hi + (two ? 2 : 1))) {
      const g = (k) => (idx[k] == null ? '' : String(r[idx[k]] == null ? '' : r[idx[k]]).trim());
      let con = g('con').toUpperCase().replace(/\s/g, ''), ln = g('ln');
      const m = con.match(/^([A-Z0-9]{9,14})-([A-Z]?\d{2,4})$/); if (m) { con = m[1]; ln = ln || m[2]; }
      if (!RX_CON.test(con)) continue;
      const tw = (g('thk') + ' ' + g('wdt')).match(/(\d*\.\d+)\s*[x×*X]\s*(\d{3,4}(?:\.\d+)?)/);
      const o = { con, ln, thk: tw ? nv(tw[1]) : nv(g('thk')), wdt: tw ? nv(tw[2]) : nv(g('wdt')), top: g('top').toUpperCase(), back: g('back').toUpperCase(), zn: g('zn'), spec: g('spec'),
        pf: hasPF(g('pf')), sl: hasSL(g('sl')), pfRaw: g('pf'), slRaw: idx.sl == null ? undefined : g('sl'), pre: [g('man')].filter(Boolean), grpIn: g('grp'), aft: g('aft'), oil: g('oil'), usg: g('usg') };
      o.q = ['ord', 'rem', 'req'].map((k) => nv(g(k)));
      if (idx.req != null && !(o.q[2] > 0)) { zero.push(con + (ln ? '-' + ln : '')); continue; }   // 12/21: 요청량 칸이 있는데 '-' · 0 이면 요청 없음 → 계산에서 뺌(전엔 잔량 · 주문량 · MES 로 채워 넣음)
      const w = nv(g('wgt'));
      o.qv = isFinite(o.q[2]) && o.q[2] > 0 ? o.q[2] : isFinite(o.q[1]) && o.q[1] > 0 ? o.q[1] : isFinite(o.q[0]) && o.q[0] > 0 ? o.q[0] : w;
      fill(o);
      if (!(o.thk > 0 && o.thk < 5) || !(o.wdt >= 300 && o.wdt <= 2000) || !(o.qv > 0)) { bad.push(con + (ln ? '-' + ln : '')); continue; }
      out.push(o);
    }
    const qk = ['req', 'rem', 'ord', 'wgt'].find((k) => idx[k] != null) || '';
    return out.length ? { out, bad, zero, cols: { H, sig, idx: { con: idx.con, ln: idx.ln, thk: idx.thk, wdt: idx.wdt, qty: qk ? idx[qk] : null }, qk, picked } } : null;
  }
  function byToken(txt) {
    const tk = txt.replace(/["']/g, ' ').split(/[\s|;]+/).flatMap((t) => { const m = t.match(/^([A-Za-z]{3,4}[A-Za-z0-9]{5,10})-([A-Za-z]?\d{2,4})$/); if (m) return [m[1], m[2]]; const x = t.match(/^(\d*\.\d+)[x×*X](\d{3,4}(?:\.\d+)?)$/); return x ? [x[1], x[2]] : [t]; }).map((t) => (RX_CON_I.test(t) || /^[a-z]{2}\d[a-z0-9]{5}$/i.test(t) ? t.toUpperCase() : t)).filter(Boolean);
    const at = tk.map((t, i) => (RX_CON.test(t) ? i : -1)).filter((i) => i >= 0);
    const out = [], bad = [];
    at.forEach((i0, k) => {
      const seg = tk.slice(i0 + 1, k + 1 < at.length ? at[k + 1] : tk.length);
      const o = { con: tk[i0] }; let j = 0;
      const pre = []; for (let b = i0 - 1; b >= 0 && b >= i0 - 6; b--) { const t = tk[b]; if (!/[가-힣]/.test(t) || /\d/.test(t) || HEADW.has(t)) break; pre.unshift(t); }
      o.pre = pre;
      if (/^[A-Z]?\d{2,4}$/.test(seg[j] || '') && !/^\d{4}$/.test(seg[j] || '')) o.ln = seg[j++];
      if (seg.length - j <= 2 && seg.slice(j).every((t) => isQty(t) || !t)) { o.qv = seg[j] ? nv(seg[j]) : NaN; fill(o); if (o.thk > 0 && o.wdt > 0 && o.qv > 0) out.push(o); else bad.push(o.con + (o.ln ? '-' + o.ln : '')); return; }   // 계약번호 [행번] [요청량] 만 적은 줄 → MES 로 채움
      while (j < seg.length && !(/^\d*\.?\d+$/.test(seg[j]) && nv(seg[j]) > 0.1 && nv(seg[j]) < 4)) j++;
      o.thk = nv(seg[j++]);
      while (j < seg.length && !(/^[\d,]+(\.\d+)?$/.test(seg[j]) && nv(seg[j]) >= 500 && nv(seg[j]) <= 2000)) j++;
      o.wdt = nv(seg[j++]);
      const pts = []; for (let n = 0; j < seg.length && pts.length < 2 && n < 3; n++) { if (RX_PNT.test(seg[j])) { pts.push(seg[j]); j++; } else if (pts.length) break; else if (isQty(seg[j])) break; else j++; }
      [o.top, o.back] = [pts[0] || '', pts[1] || ''];
      for (let n = 0; n < 4 && j < seg.length && !isQty(seg[j]); n++, j++) { if (RX_ZN.test(seg[j])) o.zn = seg[j]; else if (!o.spec) o.spec = seg[j]; }   // 규격 · Zn(C01 · Z10 · SHL …) — 수량 앞 글자 칸
      const q = []; while (j < seg.length && isQty(seg[j])) q.push(nv(seg[j++]));
      o.q = q; o.qv = q.length >= 3 ? q[2] : q[q.length - 1];
      while (j < seg.length && /월|일$|^\d{4}[-./]|^\d{1,2}\/\d{1,2}$/.test(seg[j])) j++;      // 생산요청일
      if (/^[A-Z0-9]{2}$/.test(seg[j] || '')) { o.pfRaw = seg[j++]; }                         // 보호필름(00 · Y1 · N1 · Z7)
      if (/^([A-Z]|0)$/.test(seg[j] || '')) { o.slRaw = seg[j++]; }                            // SLEEVE(T · 0)
      o.pf = hasPF(o.pfRaw); o.sl = hasSL(o.slRaw);
      fill(o);
      if (!(o.thk > 0 && o.thk < 5) || !(o.wdt >= 300 && o.wdt <= 2000) || !(o.qv > 0)) { bad.push(o.con + (o.ln ? '-' + o.ln : '')); return; }
      out.push(o);
    });
    return { out, bad, n: at.length };
  }
  /* 12/24 사용자 '컬러 주문서 넣었는데 도금 나오는 건 뭔데': 'PGC…' 연속 계약은 한 번호가 도금 주문 · 컬러 주문 양쪽에 있어 계약번호만 넣으면 도금으로만 읽혔음.
     같이 넣은 줄에 컬러가 도금보다 많으면 컬러로 읽음(도금 목록에 섞여 있으면 12/16 대로 도금). mode 'cc' = 양쪽에 있으면 항상 컬러(생산 일정 시뮬레이션: 도금은 앞 공정으로 따로 붙임) */
  function parse(txt, mode) {
    const p = parse0(txt); if (p.err || !p.rows.some((o) => o.dual)) return p;
    const nCC = p.rows.filter((o) => o.proc !== 'cg').length, nCG = p.rows.filter((o) => o.proc === 'cg' && !o.dual).length;
    if (mode !== 'cc' && nCC <= nCG) return p;
    ASCC = true; try { return parse0(txt); } finally { ASCC = false; }
  }
  function parse0(txt) {
    const c = cleanTxt(txt);
    const h = byHeader(c), t = byToken(c);
    const pick = h && h.out.length + (h.zero || []).length >= t.out.length ? h : t;   // 요청량 0 이라 뺀 줄도 머리 줄로 읽은 것으로 셈
    if (!pick.out.length) return { err: t.n ? `계약번호 ${t.n}건을 찾았지만 두께 · 폭 · 수량을 읽지 못했습니다.` : '계약번호(예: PXCXMC26A002)가 있는 줄을 찾지 못했습니다. 계약번호만 한 줄에 하나씩 적어도 됩니다(뒤에 행번 · 요청량 kg 은 있으면)' };
    const out = pick.out;
    const qs = out.filter((o) => !o.qvKg).map((o) => o.qv).sort((a, b) => a - b);
    let kg = qs.length > 0 && qs[Math.floor(qs.length / 2)] > 300;   // 메일 · 엑셀 표 = kg(22,180 = 22.2t) — 12/16 사용자 '안된다': 도금 진행 표는 톤(75 · 25 …)인데 한 줄이 300t 넘는다고 전부 kg 으로 봐 59건 12t · 0.0일 → 가운데 값으로 판단
    if (kg && qs[qs.length - 1] < 5000 && out.some((o) => !o.qvKg && o.qv > 300 && o.mesKg > 0 && o.qv * 1000 <= o.mesKg * 1.1)) kg = false;   // 12/28: 600톤 주문 한 건만 톤으로 적으면 0.6톤으로 읽던 것 — MES 주문량 안에 드는 톤이면 톤
    out.forEach((o, i) => { o.t = o.qv / (kg || o.qvKg ? 1000 : 1); o.id = i; o.ln = o.ln || ''; o.key = `${o.con}-${o.ln}`; o.tline = titleAt(c, o.con); });
    return { rows: out, kg, bad: pick.bad, zero: pick.zero || [], how: pick === h ? '머리 줄' : '계약번호 순서', cols: pick === h ? h.cols : null };
  }

  /* ── 품명 · 라인 · 속도 */
  const ck = (code) => (code && code.length >= 7 ? `${code[0]}·${code.slice(3, 7)}` : null);       // GT5L020S → G·L020
  const famOf = (o) => { const z = String(o.zn || '').toUpperCase(); return o.cgFam || (/STS/.test(z) ? 'AL-STS' : /^AZ|^GL/.test(z) ? 'AZ' : /^M|^ZM/.test(z) ? 'MAC' : /^AL|^A\d/.test(z) ? 'AL' : ''); };
  const sk = (code) => { const c = String(code || ''); return c.includes('·') ? c.split('·')[1] : c.length >= 7 ? c.slice(3, 7) : c; };
  function itemOf(o) {   // 품명 = ① 그 도료로 1년 동안 가장 많이 만든 품명(코일 실적) ② MES 주문 품명 ③ 도료 앞 두 글자 표 · 도금은 강종
    if (o.proc === 'cg') { const f = famOf(o) || 'AL'; return { item: f, label: f, al: false, print: false, ptLine: '', ptSrc: '' }; }
    const top = String(o.top || ''), mac = /^M/i.test(o.zn || ''), al = /^AL/i.test(o.zn || '');
    const pt = (B.ptop || {})[top];
    let it = pt ? pt[0] : o.mesItem || '';
    if (!it) { const kind = /^[01]$/.test(top[2] || '') ? 'base' : 'print'; it = B.paint[`${top.slice(0, 2)}|${kind}`] || B.paint[`${top.slice(0, 2)}|base`] || ''; }
    const base = it.replace('(MAC)', '');
    return { item: base, label: mac ? base + '(MAC)' : base, al, print: /^PP/.test(base), ptLine: pt && pt[2] / pt[3] >= 0.6 ? pt[1] : '', ptSrc: pt ? `${top} 실적 ${pt[3]}코일 중 ${pt[2]}코일 ${pt[0]} · ${LNO[pt[1]] || ''}` : '' };
  }
  function linesOf(o) {
    if (o.proc === 'cg') {   // 12/15 사용자 '1 · 2 구분 규칙' — 판생 tools/plan_new/inp/build.py line_cand 그대로
      const t = o.thk, w = o.wdt, one = (l, why) => ({ cands: [l], src: why });
      if (o.item === 'AZ') return one('1CGL', 'AZ = 1CGL 전용');
      if (o.item === 'MAC') return one('2CGL', 'MAC = 2CGL 전용');
      if (o.item === 'AL-STS') return one('2CGL', 'AL-STS = 2CGL 전용');
      if (t && (t <= 0.35 || t >= 1.6)) return one('2CGL', '두께 0.35 이하 · 1.6 이상 = 2CGL 전용');
      if (w > 1270) return one('2CGL', '폭 1,270 초과 = 2CGL 전용');
      if (String(o.aft || '').toUpperCase() === 'LX') return one('2CGL', '후처리 LX = 2CGL 전용');
      if (['FG', 'FL', 'FS'].includes(String(o.oil || '').toUpperCase())) return one('1CGL', '도유(FG · FL · FS) = 1CGL 전용');
      if (/도금판매/.test(o.cgGrp || o.grpIn || '') && /^GE/i.test(o.usg || '')) return one('1CGL', 'AL 도금판매 가전용 = 1CGL');
      return { cands: CGL.slice(), src: 'AL 두 라인 가능' };
    }
    const r = (o.al && B.rules[o.item + '-AL']) || B.rules[o.label] || B.rules[o.item];
    if (!r) {   // 규칙 파일에 없는 품명 = 1년 실적에서 그 품명을 만든 라인(2% 넘게)만, 많이 만든 순(12/16 — 예전엔 네 라인 모두 → 1라인)
      const A = (B.iact || {})[o.item] || {}, tot = Object.values(A).reduce((x, y) => x + y, 0);
      const c = Object.entries(A).filter(([, n]) => n / tot > 0.02).sort((x, y) => y[1] - x[1]).map(([l]) => l).filter((l) => LINES.includes(l));
      return c.length ? { cands: c, src: `${o.item} 규칙 없음 · 1년 실적 ${c.map((l) => `${LNO[l]} ${Math.round(A[l] / tot * 100)}%`).join(' · ')}` } : { cands: LINES.slice(), src: '규칙 · 실적 없음 — 네 라인 모두' };
    }
    if (r.must) { const bk = (r.backup || []).filter((l) => l !== r.must); return { cands: [r.must, ...bk], src: `필수 ${LNO[r.must]}${bk.length ? ` · 백업 ${bk.map((l) => LNO[l]).join(' · ')}` : ''}` }; }   // 12/16: 백업 라인도 후보(가전 PCS 3CCL 기본 · 백업 4 · 2CCL)
    const c = [...r.prefer, ...r.backup.filter((l) => !r.prefer.includes(l))];
    return { cands: c.length ? c : LINES.slice(), src: `우선 ${r.prefer.map((l) => l[0]).join('·')}${r.backup.length ? ` · 백업 ${r.backup.map((l) => l[0]).join('·')}` : ''}` };
  }
  const bis = (arr, v) => arr.filter((x) => v >= x).length;   // bisect_right(tools/cg_rate_learn.py 와 같은 구간)
  function cgRate(l, o) {   // 도금 t/분 = 올해 코일 실적(라인 · 강종 · 두께대 · 폭대 → 강종 · 두께대 → 두께대 → 라인)
    const R = B.cg.rate, f = o.item === 'AL-STS' || o.item === 'AL-LG' ? 'AL' : o.item, tb = bis(B.cg.thk, o.thk), wb = bis(B.cg.wdt, o.wdt), Q = B.cg.fine;
    if (Q) {   // 12/22 사용자 '도금 t/hr 좀 다른 것 같다 · MAC 도 확인': AL-STS 를 AL 과 나누고 도금량까지(tools/cg_rate_learn.py learn_fine — 키 순서 같음)
      const g = o.item === 'AL-LG' ? 'AL' : o.item, zn = String(o.zn || '').toUpperCase().replace(/\s/g, ''), c = o.cot || (/^(A|AZ|M)\d{2,3}[A-Z]?$/.test(zn) ? zn : ''), t1 = `t${Math.floor((o.thk + 1e-9) * 10 + 0.5)}|w${Math.floor(o.wdt / 100)}`, b = `${l}|${g}`;
      for (const [k, why] of [[c && `${b}|${t1}|${c}`, `두께 0.1 · 폭 100 · ${c}`], [c && `${b}|${tb}|${wb}|${c}`, `두께대 · 폭대 · ${c}`], [`${b}|${t1}`, '두께 0.1 · 폭 100'], [`${b}|${tb}|${wb}`, '두께대 · 폭대'], [`${b}|${tb}`, '두께대'], [b, '강종 평균']]) if (k && Q[k]) return [Q[k][0], `${g} 올해 실적 ${Q[k][1]}코일(${why})`];
    }
    for (const [k, why] of [[`${l}|${f}|${tb}|${wb}`, '같은 강종 · 두께대 · 폭대'], [`${l}|${f}|${tb}`, '같은 강종 · 두께대'], [`${l}|${tb}`, '같은 두께대'], [l, '라인 평균']]) if (R[k]) return [R[k][0], `도금 실적 ${R[k][1]}코일(${why})`];
    return [0.5, '실적 없음 — 기본 0.5t/분'];
  }
  function speed(l, o) {   // 12/15 사용자 '슬리브 · 보호필름 유무마다 전부 다르다' — 1년 코일 실적(라인 · 품명 · 두께대 · 필름 · 슬리브) 먼저
    if (isCG(l)) { const [r, why] = cgRate(l, o); return [`${n1(r * 60)}`, why]; }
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
  const tph = (l, o) => (isCG(l) ? cgRate(l, o)[0] * 60 : 60 * o.thk / 1000 * o.wdt / 1000 * speed(l, o)[0] * B.grav);

  /* 도금 더미(12/21): 앞 코일 대비 바뀐 사양마다 학습 방 1년 조건표의 예상 더미 분(B.cg.trans, tools/cg_wo_sequence.pfeats 와 같은 구간) 합.
     하루 공제의 비강종 더미(평균)는 불량 · 설비 문제 등 순서와 상관없는 더미 몫으로 그대로 둠 */
  function cgDummy(p, x, l) {
    const T = (B.cg && B.cg.trans) || {}, out = [];
    const r = Math.max(x.thk, p.thk) / Math.min(x.thk, p.thk);
    const kt = r > 1.6 ? '두께 1.6배 초과' : r > 1.35 ? '두께 1.35~1.6배' : r > 1.2 ? '두께 1.2~1.35배' : r > 1.1 ? '두께 1.1~1.2배' : null;
    if (kt) out.push(kt);
    const dw = x.wdt - p.wdt;
    const kw = dw > 200 ? '폭 넓어짐 200mm 초과' : dw > 100 ? '폭 넓어짐 100~200mm' : dw > 50 ? '폭 넓어짐 50~100mm' : dw > 5 ? '폭 넓어짐 ~50mm' : dw < -200 ? '폭 좁아짐 200mm 초과' : null;
    if (kw) out.push(kw);
    if (p.oil && x.oil && p.oil !== x.oil) out.push(String(p.oil)[0] !== String(x.oil)[0] ? '도유 종류 바뀜' : '도유 양만 바뀜');
    return out.map((c) => [c, T[`${l}|${c}`] || 0]).filter((z) => z[1] > 0);
  }
  /* ── 전환 휴지(tools/wo_cost.parts 그대로) */
  function parts(p, x, l) {
    if (!p) return [];
    if (isCG(l)) return cgDummy(p, x, l);   // 도금: M/C 는 없음(12/15 · 12/16 · 12/21 사용자 'M/C 없이') — 사양 바뀜 더미만(12/21 사용자 '전환휴지 아직도 0분 · 더미는 안 넣냐')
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
  const famBase = (f) => (/^AL/.test(f) ? 'AL' : f);
  const dmin = (p, x, l) => parts(p, x, l).reduce((s, z) => s + z[1], 0);
  const cost = (seq, l) => seq.reduce((s, x, i) => s + (i ? dmin(seq[i - 1], x, l) : 0), 0);
  /* 작업 순서 = 현장 방식(12/15 사용자 '두께가 뒤죽박죽' — 1년 코일 순서 실측: 같은 색 구간 안 폭이 넓어지지 않음 95~99% · 두께비 1.1배 넘는 이동 2% · 같은 두께끼리)
     ① 묶음 = 컬러: 같은 앞면 · 뒷면 색(프린트 · PVS2 블록 따로) / 도금: 같은 강종
     ② 묶음 안 = 가장 넓은 폭에서 시작 → 지금 폭 이하 중 두께 한도(컬러 두께비 1.1 · 도금 두께 차 0.3mm(2CGL 0.4t 미만 0.2) · 두께비 1.3, tools/cg_wo_sequence) 안에서
       가장 덜 좁아지는 것 · 같은 폭이면 같은 두께 → 두께가 가까운 것. 없으면 한도 안 가장 넓은 폭(새 단위) → 그래도 없으면 두께가 가장 가까운 것
     ③ 묶음 순서 = 앞 묶음 끝 → 다음 묶음 첫 코일 전환(휴지 분 + 두께 차)이 가장 작게(모든 시작 묶음을 해 보고 합이 가장 작은 것) */
  const grpKey = (x, l) => (isCG(l) ? famBase(x.item) : `${x.block}|${sk(x.top)}|${sk(x.back)}`);
  function thkOk(l, a, b) {
    const r = Math.max(a.thk, b.thk) / Math.min(a.thk, b.thk);
    if (isCG(l)) { const lim = l === '2CGL' && Math.min(a.thk, b.thk) < 0.4 ? 0.2 : 0.3; return Math.abs(a.thk - b.thk) <= lim + 1e-9 && r <= 1.3 + 1e-9; }
    return r <= 1.1 + 1e-9;
  }
  function inGroup(items, l, prev) {
    const left = items.slice(), seq = [];
    const near = (z, c) => [Math.abs(z.thk - c.thk) > 1e-9 ? 1 : 0, Math.abs(z.thk - c.thk)];
    let cur = null;
    // 시작: 가장 넓은 폭(같으면 앞 묶음 끝 두께에 가까운 것)
    left.sort((a, b) => b.wdt - a.wdt || (prev ? Math.abs(a.thk - prev.thk) - Math.abs(b.thk - prev.thk) : b.thk - a.thk));
    while (left.length) {
      let pick;
      if (!cur) pick = left[0];
      else {
        const ok = left.filter((z) => thkOk(l, cur, z));
        const down = ok.filter((z) => z.wdt <= cur.wdt + 0.5);
        const cmp = (a, b) => b.wdt - a.wdt || near(a, cur)[0] - near(b, cur)[0] || near(a, cur)[1] - near(b, cur)[1];
        pick = (down.length ? down.sort(cmp)[0] : ok.length ? ok.sort(cmp)[0] : left.slice().sort((a, b) => Math.abs(a.thk - cur.thk) - Math.abs(b.thk - cur.thk) || b.wdt - a.wdt)[0]);
      }
      left.splice(left.indexOf(pick), 1); seq.push(pick); cur = pick;
    }
    return seq;
  }
  function order(list, l) {   // 두께 한도 안 → 같은 묶음 · 폭 줄어드는 것 먼저 → 다른 묶음(휴지 적은 것) → 한도 안에 없을 때만 가장 가까운 두께로(tools/cg_wo_sequence pick_field 와 같은 생각)
    if (list.length < 2) return list.slice();
    const run = (start) => {
      const left = list.slice(), seq = []; let cur = start;
      left.splice(left.indexOf(start), 1); seq.push(start);
      while (left.length) {
        const ok = left.filter((z) => thkOk(l, cur, z));
        let pick;
        const same = ok.filter((z) => grpKey(z, l) === grpKey(cur, l) && z.wdt <= cur.wdt + 0.5);
        if (same.length) pick = same.sort((a, b) => b.wdt - a.wdt || Math.abs(a.thk - cur.thk) - Math.abs(b.thk - cur.thk))[0];
        else if (ok.length) pick = ok.sort((a, b) => (dmin(cur, a, l) + (a.wdt > cur.wdt + 0.5 ? 30 : 0) + Math.abs(a.thk - cur.thk) * 300 - a.wdt * 0.01) - (dmin(cur, b, l) + (b.wdt > cur.wdt + 0.5 ? 30 : 0) + Math.abs(b.thk - cur.thk) * 300 - b.wdt * 0.01))[0];
        else pick = left.slice().sort((a, b) => Math.abs(a.thk - cur.thk) - Math.abs(b.thk - cur.thk) || b.wdt - a.wdt)[0];
        left.splice(left.indexOf(pick), 1); seq.push(pick); cur = pick;
      }
      return seq;
    };
    const starts = [...new Map(list.map((x) => [x.thk, list.filter((y) => y.thk === x.thk).sort((a, b) => b.wdt - a.wdt)[0]])).values()];   // 두께마다 가장 넓은 폭에서 시작해 봄
    let best = null;
    WK = 0; const END = DEEP ? 3e7 : 6e6;   // 순서 계산 횟수 한도(12/21 사용자 '횟수 한도로 변경' — 전엔 2초 · 10초 시간 한도라 컴퓨터 속도에 따라 결과가 달랐음): 보통 600만 · 더 찾기 3,000만(작업 수 × 평가 횟수, 2초 · 10초 남짓)
    for (const st of starts) { const sq = WK < END ? improveSeq(run(st), l, END) : run(st); const sc = evalSeq(sq, l); if (!best || cmpEv(sc, best[0]) < 0) best = [sc, sq]; }
    // 큰 목록: 정해진 무작위(매번 같은 결과) 출발점을 계산 한도 안에서(순서 더 찾기 = 5배 · 씨앗 다르게) 더 돌려 가장 나은 것(12/16 사용자 '최소화 확실하냐')
    if (list.length >= 9) {
      let seed = 1234567 + DEEP * 7919; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const t0 = performance.now();
      let tries = 0;
      for (let k = 0; k < (DEEP ? 5000 : 400) && WK < END; k++, tries++) {
        const a0 = list.slice(); for (let i = a0.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a0[i], a0[j]] = [a0[j], a0[i]]; }
        const sq = improveSeq(a0, l, END), sc = evalSeq(sq, l); if (cmpEv(sc, best[0]) < 0) best = [sc, sq];
      }
      SEARCH[l] = (SEARCH[l] || 0) + tries + starts.length;
    } else SEARCH[l] = -1;   // 8건 이하 = 시험에서 모든 경우를 센 최소와 같음 확인
    return best[1];
  }
  /* 순서 평가(12/16 사용자 '최소화하는 결과 맞냐'): 앞이 같을 때만 다음을 봄 — ⓪ 도금 강종 전환 횟수 ① 두께 한도 넘음 ② 두께 오르내림 ③ 같은 묶음에서 폭 넓어짐 ④ 전환 휴지 분
     → 두께 순서를 깨지 않는 범위에서 휴지 최소. improveSeq = 1~3개 옮기기 · 구간 뒤집기를 줄지 않을 때까지(전환 분은 미리 표로 계산) */
  const BASEP = { '1CCL': 'PGS', '2CCL': 'PGS', '3CCL': 'PCS', '4CCL': 'PPG' };   // 라인 주력 품명(실적에서 다른 품명 사이에 가장 자주 끼는 품명)
  function evalSeq(seq, l, D) {
    if (D) WK += seq.length;   // 계산량(12/21 사용자 '횟수 한도로 변경'): 순서 하나 평가 = 작업 수만큼
    let c = 0, v = 0, f = 0, w = 0, m = 0, g = 0;
    /* 12/24 사용자 'PVC 하다가 PGS 하다가 이게 뭐고': 컬러는 라인의 주력 품명(1 · 2CCL PGS, 3CCL PCS, 4CCL PPG)만 사이사이 끼워 만들고 나머지 품명은 한 번에 몰아 만듦.
       2026년 코일 실적 62,487개: 1CCL PVS2 를 다른 품명과 같이 만든 50일 중 중간에 끊긴 날 4일(8%) · PDF 7% · PGS4 0% / 주력 PGS 는 54%. → 주력 아닌 품명이 끊겼다 다시 나오는 횟수 g 를 두께 한도 다음 기준으로 */
    if (!isCG(l)) { const base = BASEP[l], seen = {}; let prev = null; for (let i = 0; i < seq.length; i++) { const p = seq[i].item || ''; if (p !== prev) { if (p !== base && seen[p]) g++; seen[p] = 1; prev = p; } } }
    for (let i = 1; i < seq.length; i++) {
      const a = seq[i - 1], x = seq[i];
      if (isCG(l) && famBase(a.item) !== famBase(x.item)) c++;   // 도금: 강종 전환 횟수가 맨 앞(전환 1번 = 10~13시간)
      if (!thkOk(l, a, x)) v++;
      if (i > 1 && (a.thk - seq[i - 2].thk) * (x.thk - a.thk) < -1e-9) f++;
      if (grpKey(a, l) === grpKey(x, l) && x.wdt > a.wdt + 0.5) w++;
      m += D ? D.get(a).get(x) : dmin(a, x, l);
    }
    return isCG(l) ? [c, v, w, Math.round(m * 10) / 10, f] : [c, v, g, f, w, Math.round(m * 10) / 10];   // 도금(12/21 사용자 '둘 다 고쳐'): 두께 한도 → 폭 넓어짐 → 예상 더미 분 → 두께 오르내림(맨 뒤) — 1.35배 안 오르내림은 실제 코일 사이 시간 0~0.4분, 시험 172일 실제 순서와 같은 비율이 가장 높음(docs/capcalc_검증_1221.md)
  }
  const cmpEv = (a, b) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] - b[i]; return 0; };
  function improveSeq(seq0, l, END = Infinity) {
    const D = new Map(seq0.map((a) => [a, new Map(seq0.map((b) => [b, a === b ? 0 : dmin(a, b, l)]))]));
    let seq = seq0.slice(), be = evalSeq(seq, l, D);
    for (let round = 0; round < 10; round++) {
      let better = false; const n = seq.length;
      for (let k = 1; k <= 5; k++) for (let i = 0; i + k <= n; i++) {   // 1~5개 묶어 옮기기
        if (WK > END) return seq;
        const seg = seq.slice(i, i + k), rest = seq.slice(0, i).concat(seq.slice(i + k));
        for (let j = 0; j <= rest.length; j++) { if (j === i) continue; const c2 = rest.slice(0, j).concat(seg, rest.slice(j)); const e = evalSeq(c2, l, D); if (cmpEv(e, be) < 0) { seq = c2; be = e; better = true; } }
      }
      for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { const c2 = seq.slice(); [c2[i], c2[j]] = [c2[j], c2[i]]; const e = evalSeq(c2, l, D); if (cmpEv(e, be) < 0) { seq = c2; be = e; better = true; } }   // 두 개 맞바꾸기
      for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { const c2 = seq.slice(0, i).concat(seq.slice(i, j + 1).reverse(), seq.slice(j + 1)); const e = evalSeq(c2, l, D); if (cmpEv(e, be) < 0) { seq = c2; be = e; better = true; } }
      if (!better) break;
    }
    return seq;
  }

  /* ── 순서대로 생산 시간 · 전환 휴지 · 누계(가동계획 · 정지 계획과 무관 — 이 물량만 하루 24시간으로 쳤을 때, 12/15 사용자) */
  let CHG = true; try { CHG = localStorage.getItem('cgl-capcalc-chg') !== '0'; } catch (e) { /* 무시 */ }   // 12/15 사용자 '휴지 체크 on off'
  function steps(seq, l) {
    let cum = 0;
    return seq.map((x, i) => {
      const dz = i && CHG ? parts(seq[i - 1], x, l) : [];
      const dm = dz.reduce((s, z) => s + z[1], 0);
      const [ls, src] = speed(l, x), th = tph(l, x), run = x.t / th * 60;
      cum += dm + run;
      const p = i ? seq[i - 1] : null, warn = !p ? '' : !thkOk(l, p, x) ? `두께 ${p.thk.toFixed(2)} → ${x.thk.toFixed(2)} 한도 넘음` : grpKey(p, l) === grpKey(x, l) && x.wdt > p.wdt + 0.5 ? '같은 묶음에서 폭 넓어짐' : '';
      return { x, ls, src, th, run, dm, dz, cum, warn };
    });
  }

  function compute() {
    assignRows();
    return computeLines();
  }
  function assignRows() {
    ROWS.forEach((o) => {
      Object.assign(o, itemOf(o));
      if (o.cgGrp && /^\d+$/.test(o.cgGrp)) o.cgGrp = `기타(부서 ${o.cgGrp})`;   // MES 에 그룹 이름 없이 부서 코드만 있는 주문
      const mes = o.proc === 'cg' ? (o.cgGrp || o.cgMan ? [o.cgGrp, o.cgMan] : null) : (B.cman || {})[o.con];
      o.man = o.pre.find((t) => (B.mgrp || {})[t]) || (mes && mes[1]) || o.pre[0] || '-';
      o.grp = (o.grpIn ? o.grpIn.replace(/판매그룹|그룹/g, '') : '') || (mes && mes[0]) || (B.mgrp || {})[o.man] || (/^.{4}K/.test(o.con) ? '컬러수출' : '-');
      o.gsrc = mes ? 'MES 주문' : (B.mgrp || {})[o.man] ? '담당자 소속' : '계약번호';
      o.block = o.print ? 'print' : (o.item === 'PVS2' ? 'pvs2' : 'general');
      const lc = linesOf(o); o.cands = lc.cands; o.lsrc = lc.src;
      // 라인(12/16 사용자 'KT5 프린트가 1라인 — 확실하게'): ① 가능 라인이 하나(필수 규칙 · 도금 규칙)면 그것 ② 그 도료 1년 실적 60% 넘는 라인(가능 라인 안) ③ 표 제목 라인(가능 라인 안) ④ MES 예정 라인(가능 라인 안) ⑤ 가능 라인 중 그 품명을 가장 많이 만든 라인
      const A = (B.iact || {})[o.item] || {}, inC = (l) => l && o.cands.includes(l);
      const byAct = o.cands.slice().sort((x, y) => (A[y] || 0) - (A[x] || 0))[0];
      const tl = String(o.tline || '').split(',').filter(inC), tlBest = tl.slice().sort((x, y) => (A[y] || 0) - (A[x] || 0))[0];   // 표 제목 라인(여러 개면 그중 실적 많은 것)
      const auto = o.cands.length === 1 ? o.cands[0] : inC(o.ptLine) ? o.ptLine : o.proc !== 'cg' && tlBest ? tlBest : inC(o.mesLine) ? o.mesLine : o.proc === 'cg' ? (inC(o.mesLine) ? o.mesLine : '1CGL') : byAct;
      o.lwhy = o.proc === 'cg' ? (o.cands.length === 1 ? o.lsrc : inC(o.mesLine) ? `AL 두 라인 가능 · MES 예정 ${o.mesLine}` : 'AL 두 라인 가능 · 예정 없음 → 1CGL')
        : o.cands.length === 1 ? o.lsrc + (o.tline && !String(o.tline).split(',').includes(o.cands[0]) ? ` (표 제목 ${String(o.tline).split(',').map((l) => LNO[l]).join(' · ')} 보다 규칙 먼저)` : '')
        : inC(o.ptLine) ? o.ptSrc : tlBest ? `붙여 넣은 표 제목 ${tl.map((l) => LNO[l]).join(' · ')} · ${o.lsrc}` : inC(o.mesLine) ? `MES 예정 ${LNO[o.mesLine]} · ${o.lsrc}` : `${o.lsrc} · 실적 가장 많은 ${LNO[byAct]}`;
      o.line = OVR[o.id] && (o.proc === 'cg' ? CGL : LINES).includes(OVR[o.id]) ? OVR[o.id] : auto;
      // 12/16 사용자 '부서 선택': 캘린더 부서 = 컬러건재판매 → 컬러건재 · 컬러수출 → 담당자 지정(진도율과 같음) → 용도 CE = 컬러가전 · 고르면 그 값
      const ca = /수출/.test(o.grp) ? (B.pcls || {})[o.man] || (/^CE/i.test(o.usg || '') ? '컬러가전' : '컬러건재수출') : '컬러건재';
      o.cls = ((OVR._cls || {})[o.id] && CLS.includes(OVR._cls[o.id])) ? OVR._cls[o.id] : ca; o.clsAuto = ca;
    });
  }
  function computeLines() {
    const res = {};
    for (const l of ALL) {
      const list = ROWS.filter((o) => o.line === l); if (!list.length) continue;
      const ck_ = l + '|' + list.map((o) => o.key + ':' + o.t).sort().join(',');
      let ord = OCACHE.get(ck_);
      if (!ord || DEEP) { const prev = ord; ord = order(list, l); if (prev && cmpEv(evalSeq(prev, l), evalSeq(ord, l)) <= 0) ord = prev; OCACHE.set(ck_, ord); }
      const tl = steps(ord.map((x) => list.find((o) => o.key === x.key && o.t === x.t) || x), l);
      const run = tl.reduce((s, z) => s + z.run, 0), dm = tl.reduce((s, z) => s + z.dm, 0), t = list.reduce((s, o) => s + o.t, 0);
      res[l] = { tl, run, dm, t, tph: t / (run / 60), days: (run + dm) / capOf(l) };
    }
    return res;
  }

  const dd = (m, l) => n1(m / (l ? capOf(l) : 1440));
  function render() {
    const res = compute(), Ls = Object.keys(res);
    const run = Ls.reduce((s, l) => s + res[l].run, 0), dm = Ls.reduce((s, l) => s + res[l].dm, 0), tT = Ls.reduce((s, l) => s + res[l].t, 0);
    const bigL = Ls.reduce((a, l) => (!a || res[l].days > res[a].days ? l : a), ''), big = res[bigL].run + res[bigL].dm;   // 라인마다 따로 돌면 가장 긴 라인이 생산 일수(도금 하루 = 1,440 − 설비정지 − 비강종 더미)
    const sumD = Ls.reduce((a, l) => a + res[l].days, 0);
    const pr = run / (run + dm) * 100, DL = Ls.every(isCG) ? '더미' : Ls.some(isCG) ? '전환 휴지 · 더미' : '전환 휴지';
    $('cc-ans').innerHTML = `<div class="ans-h">생산 일수</div>
      <div class="ans-n">${n1(res[bigL].days)}<small>일</small></div><div class="ans-s" style="margin:0">${hm(big)}</div>
      <div class="ans-s">${n0(tT)}t · ${ROWS.length}건${Ls.length > 1 ? ` · ${Ls.length}개 라인 동시(가장 긴 ${LNO[bigL]} 기준, 합치면 ${n1(sumD)}일)` : ''}</div>
      <div class="bar" role="img" aria-label="생산 ${hm(run)}, ${DL} ${hm(dm)}"><i class="p" style="width:${pr}%"></i><i class="d" style="width:${100 - pr}%"></i></div>
      <div class="leg"><span><i class="p"></i>생산 <b>${hm(run)}</b></span><span><i class="d"></i>${DL} <b>${hm(dm)}</b></span></div>
      ${(() => { const G = {}; ROWS.forEach((o) => { const g = G[o.grp] || (G[o.grp] = { t: 0, n: 0, m: {} }); g.t += o.t; g.n += 1; g.m[o.man] = (g.m[o.man] || 0) + o.t; });
        return `<table class="ln gp v2-grid"><thead><tr><th>그룹</th><th>톤</th><th>건</th><th>담당자</th></tr></thead><tbody>${Object.entries(G).sort((a, b) => b[1].t - a[1].t).map(([g, v]) => `<tr><th>${esc(g)}</th><td><b>${n1(v.t)}t</b></td><td>${v.n}건</td><td>${Object.entries(v.m).sort((a, b) => b[1] - a[1]).map(([m, t]) => `${esc(m)} ${n1(t)}t`).join(' · ')}</td></tr>`).join('')}</tbody></table>`; })()}
      ${Ls.length > 1 ? `<table class="ln v2-grid"><tbody>${Ls.slice().sort((a, b) => res[b].days - res[a].days).map((l) => `<tr><th>${isCG(l) ? '도금 ' : '컬러 '}${LNO[l]}</th><td><b>${n1(res[l].days)}일</b></td><td>${hm(res[l].run + res[l].dm)}</td><td>${n0(res[l].t)}t</td><td>${res[l].tl.length}건</td></tr>`).join('')}</tbody></table>` : ''}`;
    $('cc-ans').hidden = false; $('cc-wait').hidden = true;
    // 12/20 사용자 '생산가능일계산 개선' — 표 자체를 바꿈: 줄마다 같은 그룹 · 담당자는 제목으로 올리고(다를 때만 칸), 점검(두께 한도 · 폭 넓어짐)은 따로 칸 + 줄 붉게,
    //   표 위에 작업 순서 띠(생산 = 남색 · 전환 = 금색 · 점검 = 빨강, 칸 길이 = 시간, 눈금 = 하루) · 한 줄 한 칸(색 · t/hr 두 줄 → 한 줄)
    LAST = res;
    $('cc-lines').innerHTML = Ls.map((l) => { const r = res[l], cg = isCG(l);
      const uniq = (f) => [...new Set(r.tl.map((z) => f(z.x)))], gU = uniq((o) => o.grp), mU = uniq((o) => o.man);
      const showG = !cg || gU.length > 1, showM = mU.length > 1, nW = r.tl.filter((z) => z.warn).length;
      const tot = r.tl.reduce((s, z) => s + z.run + (z.dm || 0), 0) || 1, cap = capOf(l);
      const strip = `<div class="cc-tl" role="img" aria-label="작업 순서 띠">${r.tl.map((z, i) => `${z.dm > 0.5 ? `<i class="d" style="width:${(z.dm / tot * 100).toFixed(3)}%" title="${i + 1}번 앞 ${cg ? '더미' : '전환'} ${hm(z.dm)}"></i>` : ''}<i class="p${z.warn ? ' w' : ''}" style="width:${(z.run / tot * 100).toFixed(3)}%" title="${i + 1}번 ${esc(z.x.con)} ${z.x.thk.toFixed(2)}×${n0(z.x.wdt)} · ${hm(z.run)}${z.warn ? ' · ' + esc(z.warn) : ''}"></i>`).join('')}${Array.from({ length: Math.floor(tot / cap) }, (_, k) => `<u style="left:${((k + 1) * cap / tot * 100).toFixed(2)}%"><b>${k + 1}일</b></u>`).join('')}</div>`;
      return `<section class="card cc-line" data-noexport><button type="button" class="xbtn noprint" data-xl="${l}">⤓ 엑셀</button><h3>${cg ? '도금 ' : '컬러 '}${LNO[l]} 작업 순서${gU.length === 1 || !showM ? `<span class="who">${gU.length === 1 ? esc(gU[0]) : ''}${gU.length === 1 && !showM ? ' · ' : ''}${!showM ? esc(mU[0]) : ''}</span>` : ''}<small class="srch">${SEARCH[l] === -1 ? '8건 이하 · 모든 경우 중 최소' : SEARCH[l] ? `출발점 ${n0(SEARCH[l])}개 중 최선` : ''}</small><span class="mvall">이 라인 전부 → <select data-all="${l}" aria-label="이 라인 전부 옮기기"><option value="">라인 고르기</option>${(cg ? CGL : LINES).filter((k) => k !== l).map((k) => `<option value="${k}">${LNO[k]}</option>`).join('')}</select></span></h3>
      <div class="cc-kpi"><span><b>${n1(r.days)}일</b>${hm(r.run + r.dm)}</span><span><b>${r.tl.length}건</b>${n0(r.t)}t</span><span><b>${n1(r.tph)}</b>평균 t/hr</span><span><b>${hm(r.run)}</b>생산</span><span class="${r.dm > 0.5 ? 'dd' : ''}"><b>${r.dm > 0.5 ? hm(r.dm) : '0분'}</b>${cg ? '순서 더미' : '전환 휴지'}</span><span class="${nW ? 'bad' : ''}"><b>${nW}건</b>점검</span>${cg ? `<em>하루 ${n0(cap)}분(설비정지 ${n1(B.cg.equip[l])} · 비강종 더미 ${n1(B.cg.nonfam[l])}분 뺌)</em>` : ''}</div>
      ${strip}
      <div class="scroll"><table class="dt-t v2-grid"><thead><tr><th>순서</th>${showG ? `<th>${gU.length > 1 ? '그룹' : '캘린더 부서'}</th>` : ''}${showM ? '<th>담당자</th>' : ''}<th>계약번호 · 행번</th><th>품명</th><th>두께 × 폭</th>${cg ? '<th>강종 · 도금량</th>' : '<th>색<small>앞면 / 뒷면</small></th><th>필름 · 슬리브</th>'}<th>요청량(t)</th><th>t/hr${cg ? '' : '<small>L/S m/분</small>'}</th><th>생산 시간</th><th>${cg ? '더미' : '전환 휴지'}</th><th>누계(일)</th><th>점검</th><th>라인</th></tr></thead><tbody>
      ${r.tl.map((z, i) => { const o = z.x; return `<tr class="${i % 2 ? 'z' : ''}${z.warn ? ' wr' : ''}"><td><b>${i + 1}</b></td>${showG ? `<td title="그룹 근거: ${esc(o.gsrc)}">${gU.length > 1 ? `<b>${esc(o.grp)}</b>` : ''}${cg ? '' : `<select class="cls${o.cls !== o.clsAuto ? ' set' : ''}" data-cls="${o.id}" aria-label="캘린더 부서">${CLS.map((k) => `<option${k === o.cls ? ' selected' : ''}>${k}</option>`).join('')}</select>`}</td>` : ''}${showM ? `<td>${esc(o.man)}</td>` : ''}<td class="cn">${esc(o.con)}${o.ln ? '-' + esc(o.ln) : ''}</td><td><b>${esc(o.label || '?')}</b></td><td class="tw"><b>${o.thk.toFixed(2)}</b> × ${n0(o.wdt)}</td>${cg ? `<td><b>${esc(o.item)}</b>${o.zn || o.cot ? ` <span class="zn">${esc(o.zn || o.cot)}</span>` : ''}</td>` : `<td>${esc(o.top)}<small>${esc(o.back)}</small></td><td>${o.pf ? '<b>필름</b>' : '–'}${o.sl ? '<small>슬리브</small>' : ''}</td>`}<td>${n1(o.t)}</td>
        <td title="속도 근거: ${esc(z.src)}"><b>${n1(z.th)}</b>${cg ? '' : `<small>${z.ls}</small>`}</td><td>${hm(z.run)}</td>
        <td class="dz" title="${esc(z.dz.map((q) => `${(B.names[q[0]] || [q[0]])[0]} ${Math.round(q[1])}분`).join('\n'))}">${i && z.dm > 0.5 ? `<b>${hm(z.dm).replace('시간 ', '시간')}</b><small class="why">${esc((cg ? CGS : SHORT)[z.dz.slice().sort((a, b) => b[1] - a[1])[0][0]] || z.dz.slice().sort((a, b) => b[1] - a[1])[0][0])}${z.dz.length > 1 ? ` 외 ${z.dz.length - 1}` : ''}</small>` : '–'}</td>
        <td><b>${dd(z.cum, l)}</b></td><td class="ck">${z.warn ? `<span class="warn">${esc(z.warn.replace(' 한도 넘음', '').replace(' → ', '→').replace('같은 묶음에서 ', ''))}</span>` : ''}</td>
        <td title="${esc(o.lwhy + (o.filled && o.filled.length ? ` · MES 로 채움: ${o.filled.join(', ')}` : ''))}"><select data-id="${o.id}" aria-label="라인 바꾸기">${(cg ? CGL : LINES).map((k) => `<option value="${k}"${k === l ? ' selected' : ''}>${LNO[k]}${o.cands.includes(k) ? '' : ' ×'}</option>`).join('')}</select></td></tr>`; }).join('')}
      </tbody></table></div></section>`; }).join('');
    $('cc-lines').insertAdjacentHTML('beforeend', `<p class="cc-def">${CHG ? '' : '<b>전환 휴지 끔</b> — 작업 사이 휴지를 0으로 보고 순수 생산 시간만 셈(순서는 그대로) · '}<b>필름</b> = 보호필름(PF): 도장한 면 위에 붙여 출하하는 비닐 필름 · 주문 '보호필름' 칸이 00이 아니면 붙임 · <b>슬리브</b> = 코일 안쪽(내경)에 끼우는 원통(지관) · 주문 'SLEEVE' 칸이 0 · 빈칸이 아니면 넣음 — 둘 다 붙으면 라인 속도(L/S)가 그 조건 실적으로 바뀜</p>`);
    $('cc-res').hidden = false; fillBulk(); shareCal(res);
  }


  // ───── 작업 순서 엑셀(12/20 사용자 '엑셀 서식 봐라 · t/hr 랑 L/S 같은 열 · 색 · 가운데 맞춤') — 전엔 화면 글자를 CSV 로(두 줄 칸이 한 열에 붙음)
  // 12/21 생산 일정 시뮬레이션(sched.html)이 같은 계산(주문 읽기 · 품명 · 라인 · t/hr · 작업 순서 · 전환 휴지)을 쓰게 — 이 화면이 아니면 여기까지만
  window.CCE = { BASEP, setB: (b) => { B = b; }, getB: () => B, parse, fill, itemOf, linesOf, tph, speed, steps, order, improveSeq, parts, isCG, capOf, LNO, LINES, CGL, ALL,
    assign: (rows) => { const keep = ROWS; ROWS = rows; assignRows(); ROWS = keep; return rows; }, setChg: (v) => { CHG = !!v; } };
  if (!document.getElementById('cc-in')) return;
  let LAST = null, xlsP = null;
  const needXls = () => xlsP || (xlsP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js?v=2611120206'; s.onload = () => ok(window.ExcelJS); s.onerror = no; document.head.appendChild(s); }));
  async function xlLine(l) {
    const r = LAST && LAST[l]; if (!r) return;
    const XL = await needXls(), wb = new XL.Workbook(), cg = isCG(l), nm = `${cg ? '도금 ' : '컬러 '}${LNO[l]}`;
    const ws = wb.addWorksheet(nm, { views: [{ state: 'frozen', ySplit: 3 }] });
    const H = ['순서', '그룹', ...(cg ? [] : ['캘린더 부서']), '담당자', '계약번호-행번', '품명', '두께', '폭', ...(cg ? ['강종', '도금량'] : ['앞면 색', '뒷면 색', '필름', '슬리브']), '요청량(t)', 't/hr', ...(cg ? [] : ['L/S(m/분)']), '생산 시간(분)', '전환 휴지(분)', '전환 사유', '누계(일)', '점검', '라인'];
    const W = { '순서': 6, '그룹': 12, '캘린더 부서': 13, '담당자': 10, '계약번호-행번': 22, '품명': 8, '두께': 8, '폭': 8, '강종': 7, '도금량': 8, '앞면 색': 12, '뒷면 색': 12, '필름': 6, '슬리브': 7, '요청량(t)': 10, 't/hr': 8, 'L/S(m/분)': 10, '생산 시간(분)': 12, '전환 휴지(분)': 12, '전환 사유': 44, '누계(일)': 9, '점검': 26, '라인': 8 };
    const F = { '두께': '0.00', '폭': '#,##0', '요청량(t)': '#,##0.0', 't/hr': '0.0', 'L/S(m/분)': '0', '생산 시간(분)': '#,##0', '전환 휴지(분)': '#,##0', '누계(일)': '0.0' };
    ws.columns = H.map((h) => ({ key: h, width: W[h] || 10 }));
    const NAVY = 'FF14233A', GOLD = 'FFB08A3C', BEIGE = 'FFF6F3EC', RED = 'FFB8362C', REDT = 'FFFBF1F0', LINE = 'FFD5DBE3';
    const bd = { top: { style: 'thin', color: { argb: LINE } }, bottom: { style: 'thin', color: { argb: LINE } }, left: { style: 'thin', color: { argb: LINE } }, right: { style: 'thin', color: { argb: LINE } } };
    ws.mergeCells(1, 1, 1, H.length);
    const t1 = ws.getCell(1, 1); t1.value = `${nm} 작업 순서 — ${r.tl.length}건 · ${n0(r.t)}t · 평균 ${n1(r.tph)} t/hr · 생산 ${hm(r.run)} + ${cg ? '순서 더미' : '전환 휴지'} ${hm(r.dm)} = ${n1(r.days)}일`;
    t1.font = { bold: true, size: 13, color: { argb: NAVY } }; t1.alignment = { vertical: 'middle', horizontal: 'left' }; ws.getRow(1).height = 24;
    ws.mergeCells(2, 1, 2, H.length);
    const t2 = ws.getCell(2, 1); t2.value = `생산 가능일 계산 ${TODAY}${cg ? ` · 하루 ${n0(capOf(l))}분(설비정지 ${n1(B.cg.equip[l])} · 비강종 더미 ${n1(B.cg.nonfam[l])}분 뺌, 순서 더미 = 앞 코일 대비 두께 · 폭 · 도유가 바뀔 때 1년 실적 예상 분)` : ''} · t/hr = 60 × 두께 × 폭 × L/S × 7.87 · 점검 = 두께 한도 넘음 · 같은 묶음에서 폭 넓어짐`;
    t2.font = { size: 10, color: { argb: 'FF5B6776' } };
    const hr = ws.getRow(3); hr.values = H.map((h) => (cg ? { '전환 휴지(분)': '더미(분)', '전환 사유': '더미 사유' }[h] || h : h)); hr.height = 22;
    hr.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = bd; });
    r.tl.forEach((z, i) => {
      const o = z.x, why = z.dz.slice().sort((a, b) => b[1] - a[1]).map((q) => `${(B.names[q[0]] || [q[0]])[0]} ${Math.round(q[1])}분`).join(' · ');
      const v = { '순서': i + 1, '그룹': o.grp, '캘린더 부서': o.cls, '담당자': o.man, '계약번호-행번': o.con + (o.ln ? '-' + o.ln : ''), '품명': o.label || '', '두께': o.thk, '폭': o.wdt, '강종': o.item, '도금량': o.zn || o.cot || '', '앞면 색': o.top || '', '뒷면 색': o.back || '', '필름': o.pf ? '필름' : '', '슬리브': o.sl ? '슬리브' : '',
        '요청량(t)': o.t, 't/hr': Math.round(z.th * 10) / 10, 'L/S(m/분)': z.ls, '생산 시간(분)': Math.round(z.run), '전환 휴지(분)': i ? Math.round(z.dm) : '', '전환 사유': i && z.dm > 0.5 ? why : '', '누계(일)': Math.round(z.cum / capOf(l) * 10) / 10, '점검': z.warn || '', '라인': LNO[l] };
      const row = ws.addRow(H.map((h) => v[h])); row.height = Math.max(18, 15 * Math.ceil(String(v['전환 사유'] || '').length / 30));   // 전환 사유가 길면 줄 높이를 늘려 겹치지 않게
      row.eachCell({ includeEmpty: true }, (c, k) => { const h = H[k - 1]; c.alignment = { horizontal: h === '전환 사유' ? 'left' : 'center', vertical: 'middle', wrapText: h === '전환 사유' }; c.border = bd; if (F[h]) c.numFmt = F[h];
        if (z.warn) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REDT } }; else if (i % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F9FB' } };
        if (h === '점검' && z.warn) c.font = { bold: true, color: { argb: RED } };
        if (h === '전환 휴지(분)' && z.dm > 0.5) c.font = { bold: true, color: { argb: 'FF7A5C1E' } };
        if (h === '두께' || h === '계약번호-행번') c.font = Object.assign({}, c.font || {}, { bold: true }); });
    });
    const sumRow = ws.addRow(H.map((h) => ({ '순서': '계', '요청량(t)': r.t, '생산 시간(분)': Math.round(r.run), '전환 휴지(분)': Math.round(r.dm), '누계(일)': Math.round(r.days * 10) / 10, 't/hr': Math.round(r.tph * 10) / 10 }[h] ?? '')));
    sumRow.height = 20;
    sumRow.eachCell({ includeEmpty: true }, (c, k) => { const h = H[k - 1]; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BEIGE } }; c.font = { bold: true, color: { argb: 'FF7A5C1E' } }; c.alignment = { horizontal: 'center', vertical: 'middle' }; c.border = Object.assign({}, bd, { top: { style: 'medium', color: { argb: GOLD } } }); if (F[h]) c.numFmt = F[h]; });
    ws.eachRow((row) => row.eachCell({ includeEmpty: true }, (c) => { c.font = Object.assign({ name: '맑은 고딕', size: 10 }, c.font || {}, { name: '맑은 고딕' }); }));
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: H.length } };
    ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:3' };
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `생산가능일_${nm.replace(/\s/g, '')}_작업순서_${TODAY}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-xl]'); if (b) { e.preventDefault(); b.disabled = true; xlLine(b.dataset.xl).catch((err) => alert('엑셀 실패: ' + (err.message || err))).finally(() => { b.disabled = false; }); } });

  // 12/16 사용자 '따로따로 넣어야 되는데 엎쳐서 적용 · 넣고 빼고': 묶음 = 한 번에 붙여 넣은 표. 넣은 묶음(켜진 것) + 지금 입력 칸을 합쳐 계산
  let BATS = [], DRAFT = '';
  const rowsOf = (text, bid) => { const p = parse(text); if (!p.err) p.rows.forEach((o, i) => { o.id = `${bid}:${i}`; o.key = `${bid}:${o.key}`; o.bat = bid; }); return p; };
  const moveOvr = (from, to) => {   // 입력 칸 → 묶음으로 옮길 때 라인 · 부서 지정도 같이
    Object.keys(OVR).forEach((k) => { if (k.startsWith(from + ':')) { OVR[to + k.slice(from.length)] = OVR[k]; delete OVR[k]; } });
    const c = OVR._cls || {}; Object.keys(c).forEach((k) => { if (k.startsWith(from + ':')) { c[to + k.slice(from.length)] = c[k]; delete c[k]; } });
  };
  const dropOvr = (pre) => { Object.keys(OVR).forEach((k) => { if (k.startsWith(pre + ':')) delete OVR[k]; }); const c = OVR._cls || {}; Object.keys(c).forEach((k) => { if (k.startsWith(pre + ':')) delete c[k]; }); };
  function drawBats() {
    const ul = $('cc-bats'); if (!ul) return;
    $('cc-batw').hidden = !BATS.length;
    ul.innerHTML = BATS.map((b) => `<li class="${b.on ? '' : 'off'}"><label><input type="checkbox" data-bon="${b.id}"${b.on ? ' checked' : ''} aria-label="계산에 넣기"></label><input type="text" class="bn" data-bname="${b.id}" value="${esc(b.name)}" maxlength="40" aria-label="묶음 이름"><small>${b.n}건 · ${n1(b.t)}t</small><button type="button" class="bx" data-bdel="${b.id}" title="이 묶음 빼기">빼기</button></li>`).join('');
  }
  function run() {
    const txt = $('cc-in').value || '';
    if (CLIP && !txt.trim()) { $('cc-err').textContent = CLIP; CLIP = ''; $('cc-read').textContent = ''; if (!BATS.some((b) => b.on)) { $('cc-res').hidden = true; $('cc-ans').hidden = true; $('cc-wait').hidden = false; } return; }
    CLIP = '';
    if (txt !== DRAFT) { dropOvr('d'); DRAFT = txt; }
    const p = txt.trim() ? rowsOf(txt, 'd') : null;
    $('cc-err').textContent = p && p.err ? `${p.err} (붙여 넣은 글자 ${txt.length}자, 앞부분: ${txt.replace(/\s+/g, ' ').slice(0, 60)}…)` : [p && p.rows ? (() => { const nm = p.rows.filter((o) => !((B.ord || {})[`${o.con}|${o.ln || ''}`] || (B.cgord || {})[`${o.con}|${o.ln || ''}`])); return nm.length ? `MES 주문에 없는 계약번호-행번 ${nm.length}건: ${nm.slice(0, 8).map((o) => o.con + (o.ln ? '-' + o.ln : '')).join(', ')}${nm.length > 8 ? ' 외' : ''} — 행번 · 새 주문인지 확인(같은 계약의 다른 행번 값으로 채웠을 수 있음)` : ''; })() : '', p && p.bad && p.bad.length ? `못 읽은 줄 ${p.bad.length}건: ${p.bad.join(', ')} — 두께 · 폭 · 도료 · 수량 칸을 확인해 주세요` : '', p && p.zero && p.zero.length ? `요청량이 비어 있어(– · 0) 뺀 줄 ${p.zero.length}건: ${p.zero.join(', ')}` : ''].filter(Boolean).join(' · ');
    const rows = [], on = BATS.filter((b) => b.on);
    on.forEach((b) => { const q = rowsOf(b.text, b.id); if (!q.err) rows.push(...q.rows); });
    const nb = rows.length, tb = rows.reduce((x, o) => x + o.t, 0);
    if (p && !p.err) rows.push(...p.rows);
    const pd = p && !p.err ? p.rows : [];
    $('cc-read').textContent = [on.length ? `넣은 묶음 ${on.length}개 ${nb}건 · ${n1(tb)}t` : '', pd.length ? `입력 칸 ${pd.length}건 · ${n1(pd.reduce((x, o) => x + o.t, 0))}t(${p.how} 기준${pd.some((o) => o.filled && o.filled.length) ? ` · MES 주문으로 채운 줄 ${pd.filter((o) => o.filled && o.filled.length).length}건` : ''}) — [묶음에 추가]를 누르면 쌓임` : ''].filter(Boolean).join(' + ');
    drawCols(p);
    drawBats();
    if (!rows.length) { $('cc-res').hidden = true; $('cc-ans').hidden = true; $('cc-wait').hidden = false; return; }
    ROWS = rows; Object.keys(SEARCH).forEach((k) => delete SEARCH[k]);
    render();
  }
  function drawCols(p) {   // 읽은 칸 줄: 수량 · 두께 · 폭 · 계약번호 · 행번을 어느 칸으로 읽었는지, 고르면 다시 계산
    const el = $('cc-cols'); if (!el) return; const c = p && !p.err && p.cols; if (!c) { el.hidden = true; el.innerHTML = ''; return; }
    const QN = { req: '요청량', rem: '잔량', ord: '주문량', wgt: '중량' }, opt = (cur, none) => (none ? `<option value=""${cur == null ? ' selected' : ''}>${none}</option>` : '') + c.H.map((h, i) => (h ? `<option value="${esc(h)}"${i === cur ? ' selected' : ''}>${esc(h)}</option>` : '')).join('');
    const one = (k, lab, none) => `<label class="${c.picked[k] ? 'pk' : ''}">${lab}<select data-k="${k}" data-sig="${esc(c.sig)}" aria-label="${lab} 칸">${opt(c.idx[k], none)}</select></label>`;
    el.innerHTML = `<b>읽은 칸</b>${one('qty', '수량', 'MES 주문에서')}${one('thk', '두께')}${one('wdt', '폭')}${one('con', '계약번호')}${one('ln', '행번', '없음')}<span>${c.qk && !c.picked.qty ? `수량은 '${esc(c.H[c.idx.qty])}' 칸(${QN[c.qk]})으로 읽음 · ` : ''}틀리면 칸을 고르세요. 같은 양식은 다음부터 그대로 읽습니다.</span>`;
    el.hidden = false;
  }
  function addBat() {
    const txt = $('cc-in').value || ''; if (!txt.trim()) { $('cc-err').textContent = '추가할 표가 없습니다 — 입력 칸에 붙여 넣은 뒤 누르세요'; return; }
    const p = parse(txt); if (p.err) { run(); return; }
    const id = 'b' + Date.now().toString(36);
    moveOvr('d', id);
    BATS.push({ id, name: `묶음 ${BATS.length + 1}`, text: txt, on: true, n: p.rows.length, t: p.rows.reduce((x, o) => x + o.t, 0) });
    $('cc-in').value = ''; DRAFT = ''; run();
  }

  async function unlock(pw) {
    try {
      const env = await GP.latest('capcalc.enc.json'); if (!env) throw new Error('자료 없음');
      B = await GP.decryptJSON(env, pw); PW = pw; loadSaves();
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      $('cc-lock').hidden = true; $('cc-main').hidden = false;
    } catch (e) {
      $('cc-form').hidden = false; $('cc-msg').textContent = '암호가 맞지 않거나 자료를 못 읽었습니다.';
    }
  }
  /* ── 저장 · 불러오기 · 수정 · 삭제(12/15 사용자) — Supabase cgl_capcalc(공개 키 = 읽기 · 추가만), 내용은 분석 암호로 암호화.
     수정 = 같은 저장 번호로 새 판 추가(최신 판이 보임) · 삭제 = '삭제' 판 추가(목록에서 빠짐, 기록은 남음) */
  const API = (GP.SUPABASE_URL || 'https://gatcqxrzaonjsixajrwd.supabase.co') + '/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const who = () => { try { return localStorage.getItem('cgl-who') || ''; } catch (e) { return ''; } };
  const kst = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString(); return `${+d.slice(5, 7)}/${+d.slice(8, 10)} ${d.slice(11, 16)}`; };
  async function loadSaves() {
    try {
      const r = await fetch(`${API}?select=id,at,who,skey,state,payload&order=id.desc&limit=500`, { headers: HD });
      const L = await r.json(), seen = new Set(), out = [];
      for (const x of L) {
        if (/^(cal|sch:|sb:)/.test(x.skey || '')) continue;   // 부서별 캘린더(capcal) · 생산 일정 시뮬레이션(sched) · 엑셀 시트(sheetbook) 저장은 따로
        if (seen.has(x.skey)) continue; seen.add(x.skey);
        if (x.state === 'delete') continue;
        try { const p = await GP.decryptJSON(JSON.parse(x.payload), PW); out.push(Object.assign({ key: x.skey, at: x.at, who: x.who }, p)); } catch (e) { /* 암호 다른 판 */ }
      }
      SAVES = out; drawSaves();
    } catch (e) { $('cc-smsg').textContent = '저장 목록을 못 불러왔습니다(네트워크).'; }
  }
  function drawSaves() {
    $('cc-slist').innerHTML = SAVES.length ? SAVES.map((x) => `<li class="${x.key === CURK ? 'on' : ''}"><button type="button" class="ld" data-k="${esc(x.key)}"><b>${esc(x.name || '(이름 없음)')}</b><small>${kst(x.at)}${x.who ? ' · ' + esc(x.who) : ''} · ${x.n || 0}건 · ${x.t ? n1(x.t) + 't' : ''}${x.days != null ? ' · ' + n1(x.days) + '일' : ''}</small></button><button type="button" class="adb" data-k="${esc(x.key)}" title="지금 계산에 이 저장을 묶음으로 더함(따로 넣은 표를 합쳐 보기)">묶음으로 넣기</button><button type="button" class="del" data-k="${esc(x.key)}" aria-label="삭제">삭제</button></li>`).join('') : '<li class="none">저장한 계산이 없습니다</li>';
  }
  async function put(key, state, obj) {
    const env = await GP.encryptJSON(obj, PW, '생산 가능일 계산');
    const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: who().slice(0, 40), skey: key, state, payload: JSON.stringify(env) }) });
    if (!r.ok) throw new Error(await r.text());
  }
  async function save(asNew) {
    const txt = $('cc-in').value || '';
    if (!txt.trim() && !BATS.length) { $('cc-smsg').textContent = '저장할 표가 없습니다'; return; }
    const name = ($('cc-name').value || '').trim() || `계산 ${kst(new Date().toISOString())}`;
    const key = !asNew && CURK ? CURK : `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    let n = 0, t = 0, days = null;
    try { const R = compute(), Ls = Object.keys(R); n = ROWS.length; t = ROWS.reduce((a, o) => a + o.t, 0); days = Ls.length ? Math.max(...Ls.map((l) => R[l].days)) : null; } catch (e) { /* 계산 전 */ }
    try {
      await put(key, 'save', { name, text: txt, bats: BATS, ovr: OVR, n, t, days });
      CURK = key; $('cc-smsg').textContent = `${asNew || !SAVES.some((x) => x.key === key) ? '저장함' : '수정함'}: ${name}`;
      await loadSaves();
    } catch (e) { $('cc-smsg').textContent = '저장 실패: ' + String(e.message || e).slice(0, 80); }
  }
  $('cc-save').addEventListener('click', () => save(false));
  $('cc-saveas').addEventListener('click', () => save(true));
  $('cc-slist').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    const x = SAVES.find((z) => z.key === b.dataset.k); if (!x) return;
    if (b.classList.contains('del')) {
      if (!confirm(`'${x.name}' 을(를) 삭제할까요?`)) return;
      try { await put(x.key, 'delete', { name: x.name }); if (CURK === x.key) { CURK = ''; $('cc-name').value = ''; } $('cc-smsg').textContent = `삭제함: ${x.name}`; await loadSaves(); } catch (err) { $('cc-smsg').textContent = '삭제 실패'; }
      return;
    }
    if (b.classList.contains('adb')) {   // 12/16 사용자 '따로따로 넣은 것 엎쳐서': 저장 하나 = 묶음(저장에 묶음이 여럿이면 그대로)
      const src = (x.bats && x.bats.length ? x.bats.map((z) => ({ text: z.text, name: z.name, old: z.id })) : []).concat((x.text || '').trim() ? [{ text: x.text, name: x.name, old: x.bats ? 'd' : '' }] : []);
      let k = 0;
      src.forEach((z, i) => {
        const p = parse(z.text); if (p.err) return;
        const id = 'b' + Date.now().toString(36) + i;
        Object.entries(x.ovr || {}).forEach(([ok, v]) => { if (ok === '_cls') { Object.entries(v || {}).forEach(([ck, cv]) => { if (z.old && ck.startsWith(z.old + ':')) (OVR._cls || (OVR._cls = {}))[id + ck.slice(z.old.length)] = cv; }); return; }
          if (z.old ? ok.startsWith(z.old + ':') : /^\d+$/.test(ok)) OVR[z.old ? id + ok.slice(z.old.length) : `${id}:${ok}`] = v; });
        BATS.push({ id, name: (src.length > 1 ? `${x.name} · ${z.name}` : x.name || `묶음 ${BATS.length + 1}`).slice(0, 40), text: z.text, on: true, n: p.rows.length, t: p.rows.reduce((a, o) => a + o.t, 0) }); k++;
      });
      run(); $('cc-smsg').textContent = k ? `묶음으로 넣음: ${x.name}` : `넣을 표가 없습니다: ${x.name}`;
      return;
    }
    CURK = x.key; $('cc-name').value = x.name || ''; $('cc-in').value = x.text || ''; DRAFT = x.text || '';
    BATS = (x.bats || []).map((b) => Object.assign({}, b));
    OVR = {}; Object.entries(x.ovr || {}).forEach(([k, v]) => { OVR[x.bats || k === '_cls' ? k : 'd:' + k] = v; });   // 예전 저장(묶음 없음) = 입력 칸 하나
    run();
    $('cc-smsg').textContent = `불러옴: ${x.name} — 고친 뒤 [저장]을 누르면 이 저장에 덮어씀, [새로 저장]은 따로`; drawSaves();
  });
  /* 일괄 라인 바꾸기(12/16 사용자 '하나하나 말고 일괄 적용') — 기준(전체 · 지금 라인 · 품명/강종 · 그룹 · 담당자 · 두께대) 값이 같은 주문을 한 번에. 컬러 주문은 컬러 라인, 도금 주문은 도금 라인으로만 */
  const bandOf = (o) => `${(Math.floor(o.thk * 10) / 10).toFixed(1)}대`;
  const BK = { all: () => '전체', line: (o) => o.line, item: (o) => o.label || o.item, grp: (o) => o.grp, man: (o) => o.man, band: bandOf };
  function fillBulk() {
    const by = $('bk-by').value, f = BK[by], vals = {};
    ROWS.forEach((o) => { const v = f(o); vals[v] = (vals[v] || 0) + o.t; });
    const keep = $('bk-val').value;
    $('bk-val').innerHTML = Object.entries(vals).sort((a, b) => b[1] - a[1]).map(([v, t]) => `<option value="${esc(v)}">${esc(by === 'line' ? LNO[v] || v : v)} (${n1(t)}t)</option>`).join('');
    if ([...$('bk-val').options].some((x) => x.value === keep)) $('bk-val').value = keep;
    const procs = new Set(ROWS.filter((o) => String(f(o)) === $('bk-val').value).map((o) => o.proc));
    const opts = (procs.has('cg') && !procs.has('cc') ? CGL : procs.has('cc') && !procs.has('cg') ? LINES : ALL);
    const keepTo = $('bk-to').value;
    $('bk-to').innerHTML = opts.map((k) => `<option value="${k}">${isCG(k) ? '도금 ' : '컬러 '}${LNO[k]}</option>`).join('');
    if (opts.includes(keepTo)) $('bk-to').value = keepTo;
  }
  function moveRows(pred, to, why) {
    let n = 0, skip = 0;
    ROWS.forEach((o) => { if (!pred(o)) return; if ((o.proc === 'cg') !== isCG(to)) { skip++; return; } OVR[o.id] = to; n++; });
    render();
    $('bk-msg').textContent = `${why} ${n}건 → ${isCG(to) ? '도금 ' : '컬러 '}${LNO[to]}${skip ? ` · 공정이 달라 안 옮긴 것 ${skip}건` : ''}`;
  }
  $('bk-by').addEventListener('change', () => { $('bk-val').innerHTML = ''; fillBulk(); });
  $('bk-val').addEventListener('change', fillBulk);
  $('bk-go').addEventListener('click', () => { const by = $('bk-by').value, v = $('bk-val').value, f = BK[by]; moveRows((o) => String(f(o)) === v, $('bk-to').value, by === 'all' ? '전체' : `${$('bk-by').selectedOptions[0].text} '${by === 'line' ? LNO[v] || v : v}'`); });
  $('bk-reset').addEventListener('click', () => { OVR = { _cls: OVR._cls || {} }; render(); $('bk-msg').textContent = '모두 자동 배정으로 되돌림'; });
  $('cc-lines').addEventListener('change', (e) => { const s = e.target.closest('select[data-all]'); if (!s || !s.value) return; const from = s.dataset.all; moveRows((o) => o.line === from, s.value, `${LNO[from]} 전부`); });
  $('cc-deep').addEventListener('click', () => {   // 순서 더 찾기(계산 5배)
    if (!ROWS.length) return; const bt = $('cc-deep'); bt.disabled = true; bt.textContent = '찾는 중…';
    setTimeout(() => { DEEP += 1; try { render(); } finally { DEEP = 0; bt.disabled = false; bt.textContent = '순서 더 찾기'; } }, 30);
  });
  $('cc-go').addEventListener('click', run);
  if ($('cc-cols')) $('cc-cols').addEventListener('change', (e) => { const t = e.target; if (!t.dataset || !t.dataset.k) return; cmapSet(t.dataset.sig, t.dataset.k, t.value); DRAFT = null; run(); });
  $('cc-add').addEventListener('click', addBat);
  let itT = 0;   // 12/16 사용자 '삭제해도 생산일수 값 그대로 남아 있다': 입력 칸을 비우거나 고치면 계산을 다시(비우면 바로)
  $('cc-in').addEventListener('input', () => { if (($('cc-in').value || '') === DRAFT) return; clearTimeout(itT); itT = setTimeout(run, ($('cc-in').value || '').trim() ? 900 : 0); });
  $('cc-bats').addEventListener('change', (e) => {
    const on = e.target.dataset.bon, nm = e.target.dataset.bname;
    if (on) { const b = BATS.find((z) => z.id === on); if (b) { b.on = e.target.checked; run(); } }
    if (nm) { const b = BATS.find((z) => z.id === nm); if (b) b.name = e.target.value.trim() || b.name; }
  });
  $('cc-bats').addEventListener('click', (e) => { const id = e.target.dataset && e.target.dataset.bdel; if (!id) return; const b = BATS.find((z) => z.id === id); if (!b || !confirm(`'${b.name}'(${b.n}건 · ${n1(b.t)}t)을 뺄까요?`)) return; BATS = BATS.filter((z) => z.id !== id); dropOvr(id); run(); });
  { const c = $('cc-chg'); if (c) { c.checked = CHG; c.addEventListener('change', () => { CHG = c.checked; try { localStorage.setItem('cgl-capcalc-chg', CHG ? '1' : '0'); } catch (e) { /* 무시 */ } if (!$('cc-res').hidden) render(); }); } }
  $('cc-in').addEventListener('paste', (e) => {   // 붙여 넣으면 바로 계산 — 글자가 없고 HTML 표만 오면 표를 글로 바꿔 넣음, 아무것도 없으면 무엇이 왔는지 알림(회사 보안 문서는 복사가 막힘)
    const cd = e.clipboardData; if (!cd) { setTimeout(run, 0); return; }
    const txt = cd.getData('text/plain'), html = cd.getData('text/html'), types = [...(cd.types || [])];
    if (!txt.trim() && html) {
      e.preventDefault();
      const d = new DOMParser().parseFromString(html, 'text/html');
      const rows = [...d.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join('\t'));
      $('cc-in').value = rows.length ? rows.join('\n') : d.body.textContent;
    } else if (!txt.trim() && !html) {
      e.preventDefault();
      CLIP = types.length ? `클립보드에 글자가 없습니다(온 것: ${types.join(', ')}). 회사 보안 문서(DRM)라 브라우저로 복사가 막힌 것으로 보입니다 — 계약번호(와 행번 · 요청량)만 직접 적어도 MES 주문으로 채워 계산합니다` : '클립보드가 비어 있습니다. 회사 보안 문서(DRM)라 복사가 막혔을 수 있습니다 — 계약번호(와 행번 · 요청량)만 직접 적어도 MES 주문으로 채워 계산합니다';
    }
    setTimeout(run, 0);
  });
  $('cc-clear').addEventListener('click', () => { $('cc-in').value = ''; $('cc-err').textContent = ''; if (!BATS.length) { CURK = ''; $('cc-name').value = ''; drawSaves(); } run(); });   // 입력 칸만 지움(넣은 묶음은 그대로 — 묶음은 '빼기')
  $('cc-lines').addEventListener('change', (e) => {
    const c = e.target.closest('select[data-cls]'); if (c) { (OVR._cls || (OVR._cls = {}))[c.dataset.cls] = c.value; render(); return; }
    const s = e.target.closest('select[data-id]'); if (!s) return; OVR[s.dataset.id] = s.value; render();
  });
  // 12/16 사용자 '창이 하나 더 떠서 바로바로 확인': 캘린더 창(capcal.html)에 계산 결과를 넘김 — 같은 브라우저 저장소 + 방송(창이 열려 있으면 즉시 다시 그림)
  let LASTCAL = null;
  const BC = (() => { try { const c = new BroadcastChannel('cgl-capcal'); c.onmessage = (e) => { if (e.data && e.data.req && LASTCAL) c.postMessage(LASTCAL); }; return c; } catch (e) { return null; } })();
  function shareCal(res) {
    const lines = {};
    Object.keys(res).filter((l) => !isCG(l)).forEach((l) => { lines[l] = res[l].tl.map((z) => ({ con: z.x.con + (z.x.ln ? '-' + z.x.ln : ''), cls: z.x.cls, t: +z.x.t, dm: z.dm, run: z.run })); });
    const msg = { at: Date.now(), lines, down: B.down || {}, act: B.act || {}, cplan: B.cplan || {}, built: B.built };
    LASTCAL = msg; window.__capcal = () => LASTCAL;   // 캘린더 창이 새로 열리면 여기서 바로 가져감(저장소가 꽉 차 옛 값이 남던 문제 — 12/16 사용자 '껐다 켜고 라인 바꾸면 적용 안 됨')
    try { localStorage.setItem('cgl-capcal-data', JSON.stringify(msg)); } catch (e) { try { localStorage.removeItem('cgl-capcal-data'); } catch (e2) { /* 무시 */ } }
    if (BC) BC.postMessage(msg);
  }
  $('cc-cal').addEventListener('click', () => { const w = window.open('capcal.html', 'cgl-capcal', 'width=1600,height=900'); if (w) w.focus(); });
  $('cc-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('cc-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) unlock(s); else { $('cc-form').hidden = false; document.querySelector('#cc-lock h2').textContent = '분석 암호'; }
  window.CAPCALC = { parse, compute, _lines: (txt) => { const p0 = parse(txt); if (p0.err) return []; ROWS = p0.rows; OVR = {}; assignRows(); return ROWS.map((o) => ({ con: o.con, ln: o.ln, top: o.top, item: o.item, line: o.line, why: o.lwhy, proc: o.proc, mesLine: o.mesLine, ptLine: o.ptLine })); }, _eval: (seq, l) => evalSeq(seq, l), _order: (list, l) => order(list, l), _improve: (seq, l) => improveSeq(seq, l), get rows() { return ROWS; } };
})();
