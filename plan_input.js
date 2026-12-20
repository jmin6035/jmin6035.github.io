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
  const CONST = /^=\s*[+\-]?[\d.]+(\s*[+\-]\s*[\d.]+)*\s*$/;   // '=1.715+0.135+0.2' 같은 손 입력 수식 = 입력 칸
  const num = (t) => { if (t == null || t === '') return 0; const s = String(t); if (s.startsWith('=')) return CONST.test(s) ? Function('"use strict";return (' + s.slice(1) + ')')() : 0; return +s.replace(/,/g, '') || 0; };

  // 회의 칸(엑셀 머리 줄 5 · 6 · 7 에서 확인): 적정재고 F · 11월 말 재고 전망 OA · 달 묶음 [이름, 생산 계획, 판매 계획, 재고 전망, 이을 세부판매계획 열]
  const MON = [['12월', 'OE', 'OL', 'OQ', 'BJ'], ["'27.1월", 'RV', 'SC', 'SH', 'BS'], ['2월', 'SL', 'SS', 'SX', null]];   // 당월 · 익월 · 익익월(docs/60 15번)
  // 회의 판매 줄 → 세부판매계획 강종 계 줄(12/20 12월 · 1월 16줄 값 같음 확인)
  const LINK = { 9: 122, 10: 123, 11: 124, 12: 239, 17: 167, 18: 258, 22: 130, 28: 182, 33: 264, 35: 247, 36: 243, 37: 145, 43: 230, 45: 254, 46: 255, 62: 431 };
  const BLOCK = [[8, 20, 'MACOSTA', '도금'], [21, 31, 'ALZASTA', '도금'], [32, 48, 'ALCOSTA', '도금'], [49, 59, '신도금', '도금'], [61, 74, '컬러', '컬러']];
  const isLinkCell = (a) => { const m = a.match(/([A-Z]+)(\d+)/); return !!LINK[+m[2]] && MON.some(([, , s, , bc]) => bc && s === m[1]); };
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
    if (o.VERS[0]) { setMany(o, o.VERS[0].edits || {}); o.SAVED = Object.assign({}, o.ED); }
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
    Object.entries(LINK).forEach(([hr, sr]) => MON.forEach(([, , sc, , bc]) => { if (!bc) return; const v = val(S, bc + sr) || 0, a = sc + hr; if (Math.abs((val(H, a) || 0) * 1000 - v) > 1e-6) ed[a] = String(+(v / 1000).toFixed(6)); }));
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
  const hasAny = (rows) => rows.some((x) => val(BK.hoeui, 'F' + x.r) || MON.some(([, p, s]) => val(BK.hoeui, p + x.r) || val(BK.hoeui, s + x.r)));
  function cellIn(o, a, k, cls) {
    const v = val(o, a), ch = changed(o, a), d = ch ? (num(o.ED[a]) - num(orig(o, a))) * k : 0;
    return `<td class="in ${cls || ''}${ch ? ' ed' : ''}"><input inputmode="decimal" data-b="${o.id}" data-a="${a}" data-k="${k}" value="${v ? n0(v * k) : ''}" placeholder="–" aria-label="${esc(a)}">${ch ? `<small>${sg(d)}</small>` : ''}</td>`;
  }
  const cellRo = (v, cls, d0) => `<td class="${cls || ''}${d0 && Math.abs(d0) >= 0.5 ? ' mv' : ''}">${v && Math.abs(v) >= 0.5 ? n0(v) : '–'}${d0 && Math.abs(d0) >= 0.5 ? `<small>${sg(d0)}</small>` : ''}</td>`;
  const dv = (o, r, col, k) => { const rw = raw(o, r, cn(col)); return rw && typeof rw[1] === 'number' ? (val(o, col + r) || 0) * k - rw[1] * k : 0; };   // 엑셀 저장값 대비 바뀐 만큼
  function line(x, cls, pre) {
    const H = BK.hoeui, S = BK.sebu, edit = !x.sum && !cls, fr = 'F' + x.r;
    let h = `<tr class="${cls || (x.sum ? 'pi-s' : 'pi-l')}"><th class="${edit ? 'lv1' : 'lv0'}">${pre || ''}${esc(x.nm)}${x.sum && !cls ? ' 계' : ''}</th>`;
    h += edit && isInput(H, fr) ? cellIn(H, fr, 1000, 'sep') : cellRo((val(H, fr) || 0) * 1000, 'sep');
    h += cellRo((val(H, 'OA' + x.r) || 0) * 1000, 'ro');
    MON.forEach(([, p, s, k, bc]) => {
      h += edit && isInput(H, p + x.r) ? cellIn(H, p + x.r, 1000, 'sep') : cellRo((val(H, p + x.r) || 0) * 1000, 'sep', dv(H, x.r, p, 1000));
      if (edit && LINK[x.r] && bc) {
        const v = (val(H, s + x.r) || 0) * 1000, ch = leaves(LINK[x.r]).some((l) => changed(S, bc + l.r)), d = v - num(orig(H, s + x.r)) * 1000;
        h += `<td class="lk${ch ? ' ed' : ''}"><button type="button" data-open="${x.r}" title="세부판매계획 줄 펼치기 — 고치면 여기 판매가 바뀜">${Math.abs(v) >= 0.5 ? n0(v) : '–'}<i>${OPEN.has(x.r) ? '▾' : '▸'}</i></button>${ch ? `<small>${sg(d)}</small>` : ''}</td>`;
      } else h += edit && isInput(H, s + x.r) ? cellIn(H, s + x.r, 1000) : cellRo((val(H, s + x.r) || 0) * 1000, '', dv(H, x.r, s, 1000));
      const st = (val(H, k + x.r) || 0) * 1000, rw = raw(H, x.r, cn(k)), d0 = rw && typeof rw[1] === 'number' ? st - rw[1] * 1000 : 0;   // 엑셀 저장값 대비 바뀐 만큼
      h += `<td class="stk${st < -0.5 ? ' neg' : ''}${Math.abs(d0) >= 0.5 ? ' mv' : ''}">${Math.abs(st) < 0.5 ? '–' : n0(st)}${Math.abs(d0) >= 0.5 ? `<small>${sg(d0)}</small>` : ''}</td>`;
    });
    return h + '</tr>';
  }
  function detail(hr) {
    const S = BK.sebu, L = leaves(LINK[hr]);
    let h = `<tr class="pi-dh"><th colspan="${3 + MON.length * 3}">세부판매계획 · ${esc(label(S, LINK[hr], 2, 9))} — 고치면 위 판매 · 월말 재고 · 계가 바로 바뀜 · 2월부터는 세부판매계획이 비어 있어 위 판매 칸에 직접 입력</th></tr>`;
    L.forEach((l) => {
      h += `<tr class="pi-d${l.sum ? ' s' : ''}"><th class="lv2"><span style="padding-left:${(l.d - 1) * 14}px">${esc(l.nm)}${l.sum && !/계$/.test(l.nm) ? ' 계' : ''}</span></th><td class="sep"></td><td></td>`;
      MON.forEach(([, , , , bc]) => { h += '<td class="sep"></td>' + (bc ? (l.sum ? cellRo(val(S, bc + l.r)) : cellIn(S, bc + l.r, 1)) : '<td></td>') + '<td></td>'; });
      h += '</tr>';
    });
    return h;
  }
  function draw() {
    const H = BK.hoeui, S = BK.sebu;
    const head1 = `<tr><th rowspan="2" class="l">강종 · 부서</th><th rowspan="2" class="sep">적정재고</th><th rowspan="2">11월 말<small>재고</small></th>${MON.map(([m]) => `<th colspan="3" class="sep">${m}</th>`).join('')}</tr>`;
    const head2 = `<tr>${MON.map(() => '<th class="sep">생산</th><th>판매</th><th>월말 재고</th>').join('')}</tr>`;
    let body = '';
    BLOCK.forEach(([r0, r1, nm, pl]) => {
      const rows = rowsOf(r0, r1); if (!hasAny(rows)) return;
      body += `<tbody class="blk">${line({ r: r1, nm }, 'pi-g', `<span class="pl">${pl}</span>`)}`;
      rows.forEach((x) => { body += line(x); if (OPEN.has(x.r) && LINK[x.r]) body += detail(x.r); });
      body += '</tbody>';
      if (r1 === 48 && !hasAny(rowsOf(49, 59))) body += `<tbody>${line({ r: 60, nm: '도금 계' }, 'pi-tt')}</tbody>`;
      if (r1 === 59) body += `<tbody>${line({ r: 60, nm: '도금 계' }, 'pi-tt')}</tbody>`;
    });
    body += `<tbody>${line({ r: 78, nm: '도금 · 컬러 합계' }, 'pi-tt')}</tbody>`;
    $('pi-tbl').innerHTML = `<thead>${head1}${head2}</thead>${body}`;
    const nH = Object.keys(H.ED).filter((a) => changed(H, a) && !isLinkCell(a)).length, nS = Object.keys(S.ED).filter((a) => changed(S, a)).length;
    $('pi-chg').innerHTML = nH + nS ? `고친 칸 <b>${nH + nS}</b>${nS ? `<span> · 세부판매계획 ${nS}</span>` : ''}` : '고친 칸 없음';
    $('pi-save').disabled = !(nH + nS); $('pi-undo').disabled = !(nH + nS);
    drawHist();
  }
  function drawHist() {
    const rows = [], H = BK.hoeui, S = BK.sebu;
    const labH = (a) => { const m = a.match(/([A-Z]+)(\d+)/), r = +m[2], c = m[1]; const blk = BLOCK.find(([r0, r1]) => r >= r0 && r <= r1); const mm = MON.find((x) => x[1] === c || x[2] === c); const kind = c === 'F' ? '적정재고' : mm ? `${mm[0]} ${mm[1] === c ? '생산' : '판매'}` : c; return `${blk ? blk[2] + ' · ' : ''}${label(H, r, 1, 5)} · ${kind}`; };
    const labS = (a) => { const m = a.match(/([A-Z]+)(\d+)/); const mm = MON.find((x) => x[4] === m[1]); return `세부판매계획 · ${label(S, +m[2], 3, 9) || label(S, +m[2], 2, 9)} · ${mm ? mm[0] : m[1]}`; };
    [[H, labH, 1000], [S, labS, 1]].forEach(([o, lab, k]) => {
      let prev = {};
      o.VERS.slice().reverse().forEach((v) => { const E = v.edits || {}; new Set([...Object.keys(E), ...Object.keys(prev)]).forEach((a) => { const now = E[a] != null ? E[a] : o.BASE[a], was = prev[a] != null ? prev[a] : o.BASE[a]; if (num(now) !== num(was) && !(o === H && isLinkCell(a))) rows.push([v.at, v.who, lab(a), num(was) * k, num(now) * k, v.note]); }); prev = E; });
    });
    rows.sort((x, y) => (x[0] < y[0] ? 1 : -1));
    $('pi-hist').innerHTML = rows.length ? `<table><thead><tr><th>언제</th><th>누가</th><th>칸</th><th>원래</th><th>바꾼 값</th><th>차이</th><th>메모</th></tr></thead><tbody>${rows.slice(0, 40).map(([at, w, a, x, y, nt]) => `<tr><td>${kst(at)}</td><td>${esc(w || '–')}</td><td class="l">${esc(a)}</td><td>${n0(x) || 0}</td><td><b>${n0(y) || 0}</b></td><td class="${y - x >= 0 ? 'pos' : 'neg'}">${sg(y - x)}</td><td class="l">${esc(nt || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="pi-idle">저장한 조정 없음 · 엑셀 원래 값</p>';
  }

  // ───── 고치기 · 저장
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.matches || !t.matches('#pi-tbl input[data-a]')) return;
    const o = BK[t.dataset.b], k = +t.dataset.k, s = t.value.replace(/,/g, '').trim();
    if (s !== '' && !isFinite(+s)) { draw(); return; }
    setMany(o, { [t.dataset.a]: s === '' ? '' : String(+(+s / k).toFixed(6)) });
    if (o.id === 'sebu') pushLinks();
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
    pushLinks(); BK.hoeui.SAVED = Object.assign({}, BK.hoeui.ED);   // 처음 이음 값 = 저장된 세부판매계획 그대로(고친 칸으로 세지 않음)
    $('pi-lock').hidden = true; $('pi-main').hidden = false;
    const L = [BK.hoeui.VERS[0], BK.sebu.VERS[0]].filter(Boolean).sort((x, y) => (x.at < y.at ? 1 : -1))[0];
    $('pi-meta').textContent = `${[...new Set([BK.hoeui.B.src, BK.sebu.B.src])].join(' · ')} 회의 · 세부판매계획${L ? ` · 마지막 저장 ${kst(L.at)}${L.who ? ' ' + L.who : ''}` : ''} · 단위 톤`;
    draw();
  }
  $('pi-form').addEventListener('submit', (e) => { e.preventDefault(); start($('pi-pw').value); });
  let pw0 = ''; try { pw0 = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (pw0) start(pw0); else { $('pi-form').hidden = false; $('pi-lock').querySelector('h2').textContent = '분석 암호'; }
})();
