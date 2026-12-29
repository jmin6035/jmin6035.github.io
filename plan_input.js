/* 계획 입력 — 선행관리(회의) 한 화면(12/20 사용자 '왜 구분하는데 · 한번에 · 선행관리 엑셀 수식을 봐라 · 우리도 입력하면 바뀌게').
   줄 = 회의 시트 그대로(강종 → 내수 · 수출 · 자가 → 부서), 달마다 생산 · 판매 · 월말 재고. 계산 = 엑셀 수식 그대로(HyperFormula):
   월말 재고 = 전월 재고 + 생산 − 판매, 내수 · 수출 · 강종 · 도금 계 · 합계 = 엑셀 계 수식.
   판매 12월 · '27.1월 = 세부판매계획 강종 계와 이음(엑셀에선 같은 숫자를 두 시트에 따로 입력 — 16줄 모두 같음 확인 12/20):
   ▸ 를 누르면 세부판매계획 줄(용도 · 지역)이 펼쳐지고, 고치면 세부판매계획 계 → 회의 판매 → 월말 재고 → 계가 바로 다시 계산됨.
   저장 = 엑셀 시트 탭과 같은 판(cgl_capcalc sb:hoeui · sb:sebu) — 다른 탭은 gadong-plan tools/sheetbook_sync.py 덮음 값으로 다음 갱신 때 같이 바뀜.
   단위: 회의 = 천톤(화면 톤), 세부판매계획 = 톤. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const who = () => { try { return localStorage.getItem('cgl-who') || ''; } catch (e) { return ''; } };
  const kst = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString(); return `${+d.slice(5, 7)}/${+d.slice(8, 10)} ${d.slice(11, 16)}`; };
  const cn = (s) => s.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  const colName = (n) => { let s = ''; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  const n0 = (x) => (x == null || x === '' || !isFinite(x) ? '' : Math.round(x).toLocaleString('ko-KR'));
  const sg = (d) => `${d >= 0 ? '+' : '−'}${n0(Math.abs(d))}`;
  const CONST = /^=\s*[\d.+\-*/()\s]+$/;   // 숫자 · 사칙 · 괄호만 있는 수식 = 손 입력 칸('=1.715+0.135+0.2', 이 화면이 넣는 '=(1715+135+200)/1000')   // '=1.715+0.135+0.2' 같은 손 입력 수식 = 입력 칸
  const num = (t) => { if (t == null || t === '') return 0; const s = String(t); if (s.startsWith('=')) return CONST.test(s) ? Function('"use strict";return (' + s.slice(1) + ')')() : 0; return +s.replace(/,/g, '') || 0; };

  // 회의 칸(엑셀 머리 줄 5 · 6 · 7 에서 확인): 적정재고 F · 11월 말 재고 전망 OA · 달 묶음 [이름, 생산 계획, 판매 계획, 재고 전망, 이을 세부판매계획 열]
  // 12/20 사용자 '왜 11월밖에 없노 · 이전 건 안 나오게 되어 있나' — 회의 시트 달 묶음(16칸: 생산 판생 · RP · 경영 · 실적/계획(+3) … 판매 … 실적/계획(+10) … 재고 계획 · 실적/전망(+15)) 전부.
  //   '26.1~11월 = 실적(고칠 수 없음, 11월은 12/02 판 기준 계획 · 전망), 12월부터 = 계획(고침). '26년 묶음 시작 = HH(216) + 16 × (달 − 1), '27년 = RS(487) + 16 × (달 − 1)
  const ALLMON = [];
  for (let m = 1; m <= 12; m++) { const S = 216 + 16 * (m - 1); ALLMON.push([`'26.${m}월`, colName(S + 3), colName(S + 10), colName(S + 15), m === 12 ? 'BJ' : null, m <= 10 ? 'act' : m === 11 ? 'fc' : 'plan']); }
  for (let m = 1; m <= 12; m++) { const S = 487 + 16 * (m - 1); ALLMON.push([`'27.${m}월`, colName(S + 3), colName(S + 10), colName(S + 15), m === 1 ? 'BS' : null, 'plan']); }
  let MR = [9, 13];   // 보는 달(ALLMON 번호): 기본 '26.10월 ~ '27.2월
  try { const x = JSON.parse(localStorage.getItem('cgl-pi-mon') || 'null'); if (Array.isArray(x) && x.length === 2 && x[0] >= 0 && x[1] < ALLMON.length && x[0] <= x[1]) MR = x; } catch (e) { /* 기본 */ }
  let MON = ALLMON.slice(MR[0], MR[1] + 1);
  const LINKM = ALLMON.filter((x) => x[4]);   // 세부판매계획과 잇는 달(12월 · '27.1월) — 보는 달과 상관없이 늘 이음
  // 회의 판매 줄 → 세부판매계획 강종 계 줄(12/20 12월 · 1월 16줄 값 같음 확인)
  const LINK = { 9: 122, 10: 123, 11: 124, 12: 239, 17: 167, 18: 258, 22: 130, 28: 182, 33: 264, 35: 247, 36: 243, 37: 145, 43: 230, 45: 254, 46: 255, 62: 431 };
  const BLOCK = [[8, 20, 'MACOSTA', '도금'], [21, 31, 'ALZASTA', '도금'], [32, 48, 'ALCOSTA', '도금'], [49, 59, '신도금', '도금'], [61, 74, '컬러', '컬러']];
  const isLinkCell = (a) => { const m = a.match(/([A-Z]+)(\d+)/); return !!LINK[+m[2]] && LINKM.some(([, , s]) => s === m[1]); };
  let PW = '';
  const OPEN = new Set(), BK = {};

  // ───── 시트 열기 · 계산(엑셀 시트 탭과 같은 자료 · 같은 계산 엔진)
  async function openBook(id) {
    const env = await GP.latest(`sheetbook_${id}.enc.json`); if (!env) throw new Error('자료 없음');
    const B = await GP.decryptJSON(env, PW);
    const mat = Array.from({ length: B.R }, () => new Array(B.C).fill(null)), BASE = {}, CELL = new Map();
    B.cells.forEach(([r, c, s, v, f]) => { CELL.set(r * 20000 + c, [s, v, f]); BASE[colName(c) + r] = f || (v == null ? '' : String(v)); mat[r - 1][c - 1] = f ? f.replace(/_xlfn\./g, '') : (typeof v === 'string' && /^[='']/.test(v) ? "'" + v : v); });
    const sheets = { [B.sheet]: mat };
    Object.entries(B.aux || {}).forEach(([nm, vals]) => { let R = 1, C = 1; const cells = Object.entries(vals).map(([a, v]) => { const m = a.match(/([A-Z]+)(\d+)/); const c = cn(m[1]); R = Math.max(R, +m[2]); C = Math.max(C, c); return [+m[2], c, v]; }); const mm = Array.from({ length: R }, () => new Array(C).fill(null)); cells.forEach(([r, c, v]) => { mm[r - 1][c - 1] = v; }); sheets[nm] = mm; });
    const HF = HyperFormula.buildFromSheets(sheets, { licenseKey: 'gpl-v3', useColumnIndex: true, smartRounding: true });
    const o = { id, B, HF, SID: HF.getSheetId(B.sheet), BASE, ED: {}, SAVED: {}, VERS: [], CELL, hideR: new Set(B.hideR || []) };
    await loadVers(o);
    // 12/29 사용자 '지메일 선행관리 자료로 선행관리 탭 숫자 바꿔라': 메일 값이 들어간 열(B.patch.cols)은 그 전에 저장된 고침 · 세부판매계획 이음보다 메일 값이 먼저
    const PC = new Set((B.patch && B.patch.cols) || []);
    if (id === 'hoeui' && PC.size) for (let i = LINKM.length - 1; i >= 0; i--) if (PC.has(LINKM[i][2])) { LINKM[i][4] = null; LINKM.splice(i, 1); }
    if (o.VERS[0]) { const E = Object.assign({}, o.VERS[0].edits || {}); if (PC.size && String(o.VERS[0].at || '') < String(B.patch.at || '')) Object.keys(E).forEach((a) => { if (PC.has(a.match(/[A-Z]+/)[0])) delete E[a]; }); setMany(o, E); o.SAVED = Object.assign({}, o.ED); }
    BK[id] = o; return o;
  }
  async function loadVers(o) {
    try {
      const r = await fetch(`${API}?select=id,at,who,skey,state,payload&skey=like.sb:${o.id}:*&order=id.desc&limit=200`, { headers: HD });
      const L = await r.json(), out = [];
      const seenK = new Set(); for (const x of L) { if (seenK.has(x.skey)) continue; seenK.add(x.skey); if (x.state === 'delete') continue;   /* 12/20 같은 판의 지움 표시(최신 줄)가 있으면 그 판은 건너뜀 — 전엔 지운 12/16 시험 판을 계속 불러옴 */ try { const p = await GP.decryptJSON(JSON.parse(x.payload), PW); out.push(Object.assign({ key: x.skey, at: x.at, who: x.who }, p)); } catch (e) { /* 다른 암호 */ } }
      o.VERS = out;
    } catch (e) { o.VERS = []; o.netErr = true; }
  }
  const raw = (o, r, c) => o.CELL.get(r * 20000 + c) || null;
  const val = (o, a) => { const m = a.match(/([A-Z]+)(\d+)/); const v = o.HF.getCellValue({ sheet: o.SID, row: +m[2] - 1, col: cn(m[1]) - 1 }); return typeof v === 'number' ? v : null; };
  const txt = (o, a) => (o.ED[a] != null ? o.ED[a] : o.BASE[a]);
  const isInput = (o, a) => { const t = txt(o, a); return !(typeof t === 'string' && t.startsWith('=')) || CONST.test(t); };
  function setMany(o, edits) { o.HF.batch(() => { Object.entries(edits).forEach(([a, t]) => { const m = a.match(/([A-Z]+)(\d+)/); const v = t === '' || t == null ? null : (String(t).startsWith('=') ? t : (isFinite(+t) ? +t : t)); o.HF.setCellContents({ sheet: o.SID, row: +m[2] - 1, col: cn(m[1]) - 1 }, [[v]]); }); }); Object.assign(o.ED, edits); }
  const label = (o, r, from, to) => { for (let c = from; c <= to; c++) { const x = raw(o, r, c); if (x && typeof x[1] === 'string' && x[1].trim() && !x[2]) return x[1].replace(/\((천원|\$|천톤)\)/g, '').replace(/\s+/g, ' ').trim(); } return ''; };
  const orig = (o, a) => (o.SAVED[a] != null ? o.SAVED[a] : o.BASE[a]);
  const changed = (o, a) => o.ED[a] != null && num(o.ED[a]) !== num(orig(o, a));

  // ───── 세부판매계획 강종 계 → 고칠 줄(계 수식이 가리키는 줄 끝까지, 숨긴 줄 빼고)
  const LEAF = {};
  function leaves(r) {
    if (LEAF[r]) return LEAF[r];
    const S = BK.sebu, out = [], seen = new Set();
    const walk = (row, d) => {
      if (seen.has(row) || d > 4) return; seen.add(row);
      const f = txt(S, 'BJ' + row);
      if (typeof f === 'string' && f.startsWith('=') && !CONST.test(f)) {
        const refs = []; f.replace(/BJ(\d+)(?::BJ(\d+))?/g, (_, a, b) => { for (let i = +a; i <= +(b || a); i++) refs.push(i); return _; });
        if (d > 0 && !S.hideR.has(row)) out.push({ r: row, sum: true, d });
        refs.forEach((x) => walk(x, d + 1));
      } else if (!S.hideR.has(row) && d > 0) out.push({ r: row, sum: false, d });
    };
    walk(r, 0);
    out.forEach((x) => { x.nm = label(S, x.r, 3, 9) || label(S, x.r, 2, 9); });
    return (LEAF[r] = out.filter((x) => x.nm));
  }
  // 회의 판매 칸 = 세부판매계획 계(이은 달) — 세부판매계획을 고칠 때마다 회의 칸을 같은 값으로
  function pushLinks() {
    const H = BK.hoeui, S = BK.sebu, ed = {};
    Object.entries(LINK).forEach(([hr, sr]) => LINKM.forEach(([, , sc, , bc]) => { if (!bc) return; const v = val(S, bc + sr) || 0, a = sc + hr; if (Math.abs((val(H, a) || 0) * 1000 - v) > 1e-6) ed[a] = String(+(v / 1000).toFixed(6)); }));
    if (Object.keys(ed).length) setMany(H, ed);
  }

  // ───── 그리기
  function rowsOf(r0, r1) {
    const H = BK.hoeui, out = [];
    for (let r = r0; r < r1; r++) {
      if (H.hideR.has(r)) continue; const nm = label(H, r, 1, 5); if (!nm) continue;
      const k = nm.replace(/\s+/g, '');
      out.push(k === '내수' || k === '수출' ? { r, nm: k, sum: true } : { r, nm, sum: false });
    }
    return out;
  }
  const hasAny = (rows) => rows.some((x) => val(BK.hoeui, 'F' + x.r) || ALLMON.some(([, p, s]) => val(BK.hoeui, p + x.r) || val(BK.hoeui, s + x.r)));
  function cellIn(o, a, k, cls) {
    const v = val(o, a), ch = changed(o, a), d = ch ? (num(o.ED[a]) - num(orig(o, a))) * k : 0;
    return `<td class="in ${cls || ''}${ch ? ' ed' : ''}${String(txt(o, a) || '').startsWith('=') ? ' fx' : ''}"><input inputmode="decimal" data-b="${o.id}" data-a="${a}" data-k="${k}" value="${v ? n0(v * k) : ''}" placeholder="–" aria-label="${esc(a)}">${ch ? `<small>${sg(d)}</small>` : ''}</td>`;
  }
  const cellRo = (v, cls, d0, a, b) => `<td class="${cls || ''}${d0 && Math.abs(d0) >= 0.5 ? ' mv' : ''}"${a ? ` data-fa="${a}" data-fb="${b || 'hoeui'}"` : ''}>${v && Math.abs(v) >= 0.5 ? n0(v) : '–'}${d0 && Math.abs(d0) >= 0.5 ? `<small>${sg(d0)}</small>` : ''}</td>`;
  const dv = (o, r, col, k) => { const rw = raw(o, r, cn(col)); return rw && typeof rw[1] === 'number' ? (val(o, col + r) || 0) * k - rw[1] * k : 0; };   // 엑셀 저장값 대비 바뀐 만큼
  function line(x, cls, pre) {
    const H = BK.hoeui, S = BK.sebu, edit = !x.sum && !cls, fr = 'F' + x.r;
    let h = `<tr class="${cls || (x.sum ? 'pi-s' : 'pi-l')}"><th class="${edit ? 'lv1' : 'lv0'}">${pre || ''}${esc(x.nm)}${x.sum && !cls ? ' 계' : ''}</th>`;
    h += edit && isInput(H, fr) ? cellIn(H, fr, 1000, 'sep') : cellRo((val(H, fr) || 0) * 1000, 'sep', 0, fr);
    MON.forEach(([, p, s, k, bc, kd]) => {
      if (kd !== 'plan') { h += cellRo((val(H, p + x.r) || 0) * 1000, 'sep past', 0, p + x.r) + cellRo((val(H, s + x.r) || 0) * 1000, 'past', 0, s + x.r); const st = (val(H, k + x.r) || 0) * 1000; h += `<td class="stk past${st < -0.5 ? ' neg' : ''}" data-fa="${k + x.r}" data-fb="hoeui">${Math.abs(st) < 0.5 ? '–' : n0(st)}</td>`; return; }
      h += edit && isInput(H, p + x.r) ? cellIn(H, p + x.r, 1000, 'sep') : cellRo((val(H, p + x.r) || 0) * 1000, 'sep', dv(H, x.r, p, 1000), p + x.r);
      if (edit && LINK[x.r] && bc) {
        const v = (val(H, s + x.r) || 0) * 1000, ch = leaves(LINK[x.r]).some((l) => changed(S, bc + l.r)), d = v - num(orig(H, s + x.r)) * 1000;
        h += `<td class="lk${ch ? ' ed' : ''}" data-fa="${s + x.r}" data-fb="hoeui"><button type="button" data-open="${x.r}" title="세부판매계획 줄 펼치기 — 고치면 여기 판매가 바뀜">${Math.abs(v) >= 0.5 ? n0(v) : '–'}<i>${OPEN.has(x.r) ? '▾' : '▸'}</i></button>${ch ? `<small>${sg(d)}</small>` : ''}</td>`;
      } else h += edit && isInput(H, s + x.r) ? cellIn(H, s + x.r, 1000) : cellRo((val(H, s + x.r) || 0) * 1000, '', dv(H, x.r, s, 1000), s + x.r);
      const st = (val(H, k + x.r) || 0) * 1000, rw = raw(H, x.r, cn(k)), d0 = rw && typeof rw[1] === 'number' ? st - rw[1] * 1000 : 0;   // 엑셀 저장값 대비 바뀐 만큼
      h += `<td class="stk${st < -0.5 ? ' neg' : ''}${Math.abs(d0) >= 0.5 ? ' mv' : ''}" data-fa="${k + x.r}" data-fb="hoeui">${Math.abs(st) < 0.5 ? '–' : n0(st)}${Math.abs(d0) >= 0.5 ? `<small>${sg(d0)}</small>` : ''}</td>`;
    });
    return h + '</tr>';
  }
  function detail(hr) {
    const S = BK.sebu, L = leaves(LINK[hr]);
    let h = `<tr class="pi-dh"><th colspan="${2 + MON.length * 3}">세부판매계획 · ${esc(label(S, LINK[hr], 2, 9))} — 고치면 위 판매 · 월말 재고 · 계가 바로 바뀜 · 2월부터는 세부판매계획이 비어 있어 위 판매 칸에 직접 입력</th></tr>`;
    L.forEach((l) => {
      h += `<tr class="pi-d${l.sum ? ' s' : ''}"><th class="lv2"><span style="padding-left:${(l.d - 1) * 14}px">${esc(l.nm)}${l.sum && !/계$/.test(l.nm) ? ' 계' : ''}</span></th><td class="sep"></td>`;
      MON.forEach(([, , , , bc]) => { h += '<td class="sep"></td>' + (bc ? (l.sum ? cellRo(val(S, bc + l.r), '', 0, bc + l.r, 'sebu') : cellIn(S, bc + l.r, 1)) : '<td></td>') + '<td></td>'; });
      h += '</tr>';
    });
    return h;
  }
  function draw() {
    const H = BK.hoeui, S = BK.sebu;
    const KD = { act: '실적', fc: '전망', plan: '계획' }, rz = '<i class="rz" title="끌어서 열 너비 조정"></i>';
    const head1 = `<tr><th rowspan="2" class="l" data-ck="lab">강종 · 부서${rz}</th><th rowspan="2" class="sep" data-ck="F">적정재고${rz}</th>${MON.map(([m, , , , , kd]) => `<th colspan="3" class="sep${kd !== 'plan' ? ' past' : ''}">${m} <span class="kd">${KD[kd]}</span></th>`).join('')}</tr>`;   // 12/21 사용자 '짤리는 거': 실적 · 계획 글자를 달 이름 옆 한 줄로(두 줄이면 둘째 머리 줄이 덮음)
    const head2 = `<tr>${MON.map(([, p, s, k, , kd]) => `<th class="sep${kd !== 'plan' ? ' past' : ''}" data-ck="${p}">생산${rz}</th><th class="${kd !== 'plan' ? 'past' : ''}" data-ck="${s}">판매${rz}</th><th class="${kd !== 'plan' ? 'past' : ''}" data-ck="${k}">월말 재고${rz}</th>`).join('')}</tr>`;
    const cols = ['lab', 'F', ...MON.flatMap(([, p, s, k]) => [p, s, k])], dw = (k) => (k === 'lab' ? 150 : k === 'F' ? 78 : 80);
    const colg = `<colgroup>${cols.map((k) => `<col data-ck="${k}" style="width:${CW[k] || dw(k)}px">`).join('')}</colgroup>`;
    let body = '';
    BLOCK.forEach(([r0, r1, nm, pl]) => {
      const rows = rowsOf(r0, r1); if (!hasAny(rows)) return;
      // 12/29 사용자 '맥이 밑으로 가 있는데 닌 맥이 맨 위에 있잖아': 회의 시트 · 메일 표와 같이 강종 계 줄을 묶음 맨 아래로
      body += '<tbody class="blk">';
      rows.forEach((x) => { body += line(x); if (OPEN.has(x.r) && LINK[x.r]) body += detail(x.r); });
      body += `${line({ r: r1, nm }, 'pi-g', `<span class="pl">${pl}</span>`)}</tbody>`;
      if (r1 === 48 && !hasAny(rowsOf(49, 59))) body += `<tbody>${line({ r: 60, nm: '도금 계' }, 'pi-tt')}</tbody>`;
      if (r1 === 59) body += `<tbody>${line({ r: 60, nm: '도금 계' }, 'pi-tt')}</tbody>`;
    });
    body += `<tbody>${line({ r: 75, nm: '내수', sum: true })}${line({ r: 76, nm: '수출', sum: true })}${line({ r: 77, nm: '자가', sum: true })}${line({ r: 78, nm: '생산(판매)량 합계' }, 'pi-tt')}</tbody>`;
    $('pi-tbl').innerHTML = `${colg}<thead>${head1}${head2}</thead>${body}`;
    $('pi-tbl').style.width = cols.reduce((a, k) => a + (CW[k] || dw(k)), 0) + 'px';
    const nH = Object.keys(H.ED).filter((a) => changed(H, a) && !isLinkCell(a)).length, nS = Object.keys(S.ED).filter((a) => changed(S, a)).length;
    $('pi-chg').innerHTML = nH + nS ? `고친 칸 <b>${nH + nS}</b>${nS ? `<span> · 세부판매계획 ${nS}</span>` : ''}` : '고친 칸 없음';
    $('pi-save').disabled = !(nH + nS); $('pi-undo').disabled = !(nH + nS);
    drawHist();
  }
  function drawHist() {
    const rows = [], H = BK.hoeui, S = BK.sebu;
    const labH = (a) => { const m = a.match(/([A-Z]+)(\d+)/), r = +m[2], c = m[1]; const blk = BLOCK.find(([r0, r1]) => r >= r0 && r <= r1); const mm = ALLMON.find((x) => x[1] === c || x[2] === c); const kind = c === 'F' ? '적정재고' : mm ? `${mm[0]} ${mm[1] === c ? '생산' : '판매'}` : c; return `${blk ? blk[2] + ' · ' : ''}${label(H, r, 1, 5)} · ${kind}`; };
    const labS = (a) => { const m = a.match(/([A-Z]+)(\d+)/); const mm = ALLMON.find((x) => x[4] === m[1]); return `세부판매계획 · ${label(S, +m[2], 3, 9) || label(S, +m[2], 2, 9)} · ${mm ? mm[0] : m[1]}`; };
    [[H, labH, 1000], [S, labS, 1]].forEach(([o, lab, k]) => {
      let prev = {};
      o.VERS.slice().reverse().forEach((v) => { const E = v.edits || {}; new Set([...Object.keys(E), ...Object.keys(prev)]).forEach((a) => { const now = E[a] != null ? E[a] : o.BASE[a], was = prev[a] != null ? prev[a] : o.BASE[a]; if (num(now) !== num(was) && !(o === H && isLinkCell(a))) rows.push([v.at, v.who, lab(a), num(was) * k, num(now) * k, v.note]); }); prev = E; });
    });
    rows.sort((x, y) => (x[0] < y[0] ? 1 : -1));
    $('pi-hist').innerHTML = rows.length ? `<table><thead><tr><th>언제</th><th>누가</th><th>칸</th><th>원래</th><th>바꾼 값</th><th>차이</th><th>메모</th></tr></thead><tbody>${rows.slice(0, 40).map(([at, w, a, x, y, nt]) => `<tr><td>${kst(at)}</td><td>${esc(w || '–')}</td><td class="l">${esc(a)}</td><td>${n0(x) || 0}</td><td><b>${n0(y) || 0}</b></td><td class="${y - x >= 0 ? 'pos' : 'neg'}">${sg(y - x)}</td><td class="l">${esc(nt || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="pi-idle">저장한 조정 없음 · 엑셀 원래 값</p>';
  }


  // ───── 열 너비 끌기(12/20 사용자 '열 조정 가능하게') · 보는 달 고르기 — 이 브라우저에 기억
  let CW = {}; try { CW = JSON.parse(localStorage.getItem('cgl-pi-cw') || '{}') || {}; } catch (e) { CW = {}; }
  document.addEventListener('mousedown', (e) => {
    const h = e.target.closest && e.target.closest('#pi-tbl i.rz'); if (!h) return;
    e.preventDefault(); const th = h.parentElement, k = th.dataset.ck, col = document.querySelector(`#pi-tbl col[data-ck="${k}"]`), x0 = e.clientX, w0 = col ? parseFloat(col.style.width) : th.offsetWidth, tb = $('pi-tbl'), tw0 = tb.offsetWidth;
    document.body.classList.add('pi-drag');
    const mv = (ev) => { const w = Math.max(44, Math.round(w0 + ev.clientX - x0)); CW[k] = w; if (col) col.style.width = w + 'px'; tb.style.width = (tw0 + w - w0) + 'px'; };
    const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); document.body.classList.remove('pi-drag'); try { localStorage.setItem('cgl-pi-cw', JSON.stringify(CW)); } catch (err) { /* 무시 */ } };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
  });
  document.addEventListener('dblclick', (e) => { const h = e.target.closest && e.target.closest('#pi-tbl i.rz'); if (!h) return; delete CW[h.parentElement.dataset.ck]; try { localStorage.setItem('cgl-pi-cw', JSON.stringify(CW)); } catch (err) { /* 무시 */ } draw(); });
  function monSel() {
    const opt = (sel) => ALLMON.map(([m, , , , , kd], i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${m}${kd === 'act' ? ' 실적' : kd === 'fc' ? ' 전망' : ''}</option>`).join('');
    $('pi-mon').innerHTML = `보는 달 <select id="pi-m0" aria-label="처음 달">${opt(MR[0])}</select> ~ <select id="pi-m1" aria-label="끝 달">${opt(MR[1])}</select> <button type="button" id="pi-cwr" title="끌어서 바꾼 열 너비를 처음대로">열 너비 처음대로</button>`;
  }
  document.addEventListener('change', (e) => {
    if (!e.target.matches || !e.target.matches('#pi-m0, #pi-m1')) return;
    let a = +$('pi-m0').value, b = +$('pi-m1').value; if (a > b) [a, b] = e.target.id === 'pi-m0' ? [a, a] : [b, b];
    MR = [a, b]; MON = ALLMON.slice(a, b + 1); try { localStorage.setItem('cgl-pi-mon', JSON.stringify(MR)); } catch (err) { /* 무시 */ } monSel(); draw();
  });
  document.addEventListener('click', (e) => { if (e.target.id === 'pi-cwr') { CW = {}; try { localStorage.removeItem('cgl-pi-cw'); } catch (err) { /* 무시 */ } draw(); } });

  // ───── 고치기 · 저장
  // ───── 수식 줄(12/20 사용자 '이 양식 유지하되 수식이랑 입력값'): 칸을 누르면 주소 · 이름 · 입력값 또는 수식(톤으로) · 계산 칸은 엑셀 수식을 이름과 값으로 풀어 보여 줌.
  //   입력 칸에 '=1715+135+200' 처럼 수식(더하기 · 빼기 · 곱하기 · 나누기 · 괄호)을 넣어도 됨 — 회의 시트에는 천톤 수식 '=(1715+135+200)/1000' 으로 저장
  const ARITH = /^[\d.+\-*/()\s]+$/;
  const fxShow = (o, a, k) => { const t = String(txt(o, a) == null ? '' : txt(o, a));
    if (!t.startsWith('=')) return t === '' ? '' : String(+(num(t) * k).toFixed(3));
    const m = t.match(/^=\((.*)\)\/1000$/); if (m && k === 1000) return '=' + m[1];
    if (CONST.test(t) && k === 1000) return '=' + t.slice(1).replace(/[\d.]+/g, (x) => String(+(+x * 1000).toFixed(3)));
    return t; };
  function apply(o, a, k, text) {
    let s = String(text || '').replace(/,/g, '').trim(), stored;
    if (s.startsWith('=')) { const ex = s.slice(1); if (!ARITH.test(ex)) return '수식은 숫자와 + − × ÷ ( ) 만 됩니다'; let v; try { v = Function('"use strict";return (' + ex + ')')(); } catch (e) { return '수식을 읽을 수 없습니다'; } if (!isFinite(v)) return '수식을 읽을 수 없습니다'; stored = k === 1000 ? `=(${ex})/1000` : `=${ex}`; }
    else if (s === '') stored = '';
    else if (isFinite(+s)) stored = String(+(+s / k).toFixed(6));
    else return '숫자나 = 로 시작하는 수식만 넣을 수 있습니다';
    setMany(o, { [a]: stored }); if (o.id === 'sebu') pushLinks(); return '';
  }
  const COLI = () => { const m = { F: ['', '적정재고'] }; ALLMON.forEach(([nm, p, s2, k2]) => { m[p] = [nm, '생산']; m[s2] = [nm, '판매']; m[k2] = [nm, '월말 재고']; }); return m; };
  function nameOf(b, a) {
    const o = BK[b], mm = a.match(/([A-Z]+)(\d+)/), r = +mm[2], c = mm[1];
    if (b === 'sebu') { const mo = ALLMON.find((x) => x[4] === c); return `세부판매계획 · ${label(o, r, 3, 9) || label(o, r, 2, 9)} · ${mo ? mo[0] + ' 판매' : c}`; }
    const blk = BLOCK.find(([r0, r1]) => r >= r0 && r <= r1) || [0, 0, r === 60 ? '도금 계' : r === 78 ? '합계' : ''], ci = COLI()[c] || [c, ''];
    const rl = label(o, r, 1, 5).replace(/\s+/g, ' '); return `${blk[2]}${rl && rl !== blk[2] ? ' · ' + rl : ''} · ${ci[0] ? ci[0] + ' ' : ''}${ci[1]}`.trim();
  }
  function readable(b, a) {   // 계산 칸 엑셀 수식 → 이름(값)
    const o = BK[b], t = String(txt(o, a) || ''), k = b === 'hoeui' ? 1000 : 1; if (!t.startsWith('=') || CONST.test(t)) return '';
    const one = (ref) => { const v = val(o, ref); return `${nameOf(b, ref).replace(/^[^·]+· /, '')} ${n0((v || 0) * k) || 0}`; };
    return t.slice(1).replace(/\$/g, '').replace(/([A-Z]{1,3})(\d+):([A-Z]{1,3})(\d+)/g, (_, c1, r1, c2, r2) => { if (c1 !== c2) return _; const xs = []; for (let r = +r1; r <= +r2; r++) { if (o.hideR.has(r)) continue; const v = val(o, c1 + r); if (v) xs.push(one(c1 + r)); } return xs.length ? '(' + xs.join(' + ') + ')' : '0'; })
      .replace(/SUM\(/g, '(').replace(/ROUND\(([^,]+),\d+\)/g, '$1').replace(/(^|[^A-Z])([A-Z]{1,3})(\d+)/g, (_, pre, c1, r1) => pre + one(c1 + r1)).replace(/\+/g, ' + ').replace(/-/g, ' − ').replace(/\s+/g, ' ');
  }
  let FXC = null;   // 수식 줄에 띄운 칸 { b, a, k, ro }
  function showFx(b, a, k, ro) {
    FXC = { b, a, k, ro }; const o = BK[b];
    $('pi-fa').textContent = nameOf(b, a); $('pi-fa').title = `${b === 'hoeui' ? '회의' : '세부판매계획'} 시트 ${a}`;
    const fi = $('pi-fi'); fi.readOnly = !!ro; fi.value = ro ? (String(txt(o, a) || '').startsWith('=') ? '= ' + (readable(b, a) || fxShow(o, a, k)) : (n0((val(o, a) || 0) * k) || '')) : fxShow(o, a, k);
    $('pi-fr').textContent = ro ? `계산 칸 · 엑셀 수식 ${String(txt(o, a) || '').slice(0, 60)}` : String(txt(o, a) || '').startsWith('=') ? '입력 수식 · 바꾸고 Enter' : '입력값 · 바꾸고 Enter(= 로 시작하면 수식)';
  }
  document.addEventListener('focusin', (e) => { const t = e.target; if (!t.matches || !t.matches('#pi-tbl input[data-a]')) return; showFx(t.dataset.b, t.dataset.a, +t.dataset.k, false); const f = fxShow(BK[t.dataset.b], t.dataset.a, +t.dataset.k); if (f.startsWith('=')) t.value = f; });
  document.addEventListener('click', (e) => { const td = e.target.closest && e.target.closest('#pi-tbl td[data-fa]'); if (td && !e.target.closest('button')) showFx(td.dataset.fb, td.dataset.fa, td.dataset.fb === 'hoeui' ? 1000 : 1, true); });
  document.addEventListener('keydown', (e) => { if (e.target.id !== 'pi-fi' || e.key !== 'Enter' || !FXC || FXC.ro) return; e.preventDefault(); const er = apply(BK[FXC.b], FXC.a, FXC.k, e.target.value); $('pi-fr').textContent = er || '반영함'; if (!er) { draw(); showFx(FXC.b, FXC.a, FXC.k, false); } });
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.matches || !t.matches('#pi-tbl input[data-a]')) return;
    const o = BK[t.dataset.b], k = +t.dataset.k;
    const er = apply(o, t.dataset.a, k, t.value); if (er) { $('pi-fr').textContent = er; draw(); return; }
    const all = [...document.querySelectorAll('#pi-tbl input[data-a]')], nx = all[all.indexOf(t) + 1], nxa = nx && nx.dataset.a;
    draw();
    if (nxa) { const n = document.querySelector(`#pi-tbl input[data-a="${nxa}"]`); if (n && document.activeElement === document.body) n.focus(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('#pi-tbl input')) { e.preventDefault(); e.target.blur(); } });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-open]'); if (b) { const r = +b.dataset.open; if (OPEN.has(r)) OPEN.delete(r); else OPEN.add(r); draw(); } });
  $('pi-undo').addEventListener('click', () => { [BK.sebu, BK.hoeui].forEach((o) => { const back = {}; Object.keys(o.ED).forEach((a) => { if (changed(o, a)) back[a] = orig(o, a) == null ? '' : orig(o, a); }); setMany(o, back); }); pushLinks(); draw(); });
  $('pi-save').addEventListener('click', async () => {
    const b = $('pi-save'); b.disabled = true; const note = ($('pi-note').value || '').trim(); $('pi-msg').textContent = '저장 중…';
    try {
      for (const o of [BK.sebu, BK.hoeui]) {
        if (!Object.keys(o.ED).some((a) => changed(o, a))) continue;
        const edits = {}; Object.entries(o.ED).forEach(([a, v]) => { if (num(v) !== num(o.BASE[a]) || (String(v) === '' && String(o.BASE[a] || '') !== '')) edits[a] = v; });
        const env = await GP.encryptJSON({ edits, note: note || '계획 입력', src: o.B.src, n: Object.keys(edits).length }, PW, '엑셀 시트 ' + o.id);
        const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: who().slice(0, 40), skey: `sb:${o.id}:${Date.now().toString(36)}`, state: 'save', payload: JSON.stringify(env) }) });
        if (!r.ok) throw new Error(await r.text());
        o.SAVED = Object.assign({}, o.ED); await loadVers(o);
      }
      BK.hoeui.SAVED = Object.assign({}, BK.hoeui.ED);
      $('pi-note').value = ''; $('pi-msg').textContent = `저장함 ${kst(new Date().toISOString())}`; draw();
    } catch (e) { $('pi-msg').textContent = '저장 실패: ' + String(e.message || e).slice(0, 80); b.disabled = false; }
  });
  window.addEventListener('beforeunload', (e) => { if (Object.values(BK).some((o) => Object.keys(o.ED).some((a) => changed(o, a)))) { e.preventDefault(); e.returnValue = ''; } });

  // ───── 시작
  async function start(pw) {
    PW = pw;
    try { $('pi-lmsg').textContent = '시트 여는 중…'; await openBook('hoeui'); await openBook('sebu'); try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ } }
    catch (e) { $('pi-form').hidden = false; $('pi-lock').querySelector('h2').textContent = '분석 암호'; $('pi-lmsg').textContent = String(e.message || e).includes('자료') ? '시트 자료를 못 찾았습니다' : '암호가 맞지 않습니다'; return; }
    monSel(); pushLinks(); BK.hoeui.SAVED = Object.assign({}, BK.hoeui.ED);   // 처음 이음 값 = 저장된 세부판매계획 그대로(고친 칸으로 세지 않음)
    $('pi-lock').hidden = true; $('pi-main').hidden = false;
    const L = [BK.hoeui.VERS[0], BK.sebu.VERS[0]].filter(Boolean).sort((x, y) => (x.at < y.at ? 1 : -1))[0];
    $('pi-meta').textContent = `${[...new Set([BK.hoeui.B.src, BK.sebu.B.src])].join(' · ')} 회의 · 세부판매계획${L ? ` · 마지막 저장 ${kst(L.at)}${L.who ? ' ' + L.who : ''}` : ''} · 단위 톤${BK.hoeui.B.patch && BK.hoeui.B.patch.note ? ' · ' + BK.hoeui.B.patch.note : ''}`;
    draw();
  }
  $('pi-form').addEventListener('submit', (e) => { e.preventDefault(); start($('pi-pw').value); });
  let pw0 = ''; try { pw0 = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (pw0) start(pw0); else { $('pi-form').hidden = false; $('pi-lock').querySelector('h2').textContent = '분석 암호'; }
})();
