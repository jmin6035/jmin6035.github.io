/* 계획재: published/planstock.enc.json (cglplan/planstock.py)
   ① 핵심 지표 ② 계획재 캘린더(생산 · 소재 발주 마감 · 입고 필요) ③ 소재 발주 요약 | 수입 FH 월적 ④ 재고 추이 ⑤ 월별 예측 | 소재 구분별 ⑥ 사양별 상세(접힘) ⑦ 기준(접힘) */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (Math.round(v * 10) / 10).toFixed(1));
  const addD = (s, k) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00'); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const md = (s) => { const p = String(s).slice(5, 10).split('-'); return `${+p[0]}/${+p[1]}`; };
  const mon = (ym) => `${+ym.slice(5)}월`;
  const FLAG = {
    short: ['월말 결품 예상', 'bad'], low: ['안전재고 미만', 'warn'], shortNext: ['11~12월 결품', 'warn'],
    behind: ['생산 일정 지연', 'warn'], over: ['목표 2배 초과', 'info'], fcHigh: ['판매 예측 초과', 'info'],
  };
  const ORDER = ['short', 'low', 'shortNext', 'behind', 'over', 'fcHigh'];
  let O = null, flt = 'risk', sortK = 'end';
  const PS_TARGET = 5100;   // 11/18 사용자 '안전재고 빼고, 목표 5,100t으로 바꿔라': 계획재 전체 목표(사양별 목표 합 대신). cglplan/planstock.py 와 같은 값
  const card = (id, title, sm, unit, body) => `<section class="card" id="${id}"><h2>${esc(title)} ${sm ? `<small>${esc(sm)}</small>` : ''}${unit ? `<span class="unit">${unit}</span>` : ''}</h2>${body}</section>`;
  const tip = () => $('ca-tip');
  function bindTip(root) {
    root.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mousemove', (e) => { const t = tip(); t.innerHTML = el.dataset.tip; t.style.display = 'block'; t.style.left = Math.min(innerWidth - 260, e.clientX + 14) + 'px'; t.style.top = (e.clientY - 12) + 'px'; });
      el.addEventListener('mouseleave', () => { tip().style.display = 'none'; });
    });
  }


  // ---------- ② 계획재 캘린더 ----------
  const KIND = { order: { name: '소재 발주 마감', color: 'var(--bad)' }, arrive: { name: '소재 입고 필요', color: 'var(--s3)' }, prod: { name: '생산 계획', color: 'var(--s1)' }, done: { name: '생산 실적', color: 'var(--plan)' } };
  const ST = { past: ['발주 기간 지남: 발주 여부 확인', 'bad'], soon: ['2주 내 마감', 'warn'], later: ['예정', ''] };
  function orderRow(o, mode) {
    const left = Math.max(0, o.t - (o.ordered || 0));
    return `<tr><td><b>${esc(o.kind)}</b></td><td>${esc(o.sup)}</td><td>${o.o0 === o.o1 ? md(o.o1) : `${md(o.o0)}~${md(o.o1)}`}</td><td>${md(o.arr)}</td><td>${md(o.prodFrom)}~${md(o.prodTo)}</td>`
      + `<td><b>${n0(o.t)}</b></td><td>${o.ordered != null ? n0(o.ordered) : '-'}</td><td class="${left > 0.5 && o.state !== 'later' ? 'bad' : ''}"><b>${n0(left)}</b></td><td><span class="tag ${ST[o.state][1]}">${ST[o.state][0]}</span></td></tr>`
      + (mode === 'full' ? `<tr class="why-row"><td colspan="9" class="para">규칙: ${esc(o.rule)} · 사양(두께×폭) ${o.items.map((x) => `${x[0]} ${n0(x[1])}t`).join(', ')}</td></tr>` : '');
  }
  const OHEAD = '<thead><tr><th>소재</th><th>업체</th><th>발주 기간</th><th>입고일</th><th>투입 생산 기간</th><th>필요량</th><th>발주 완료분</th><th>남은 발주</th><th>판정</th></tr></thead>';
  function calInit() {
    const sp = (x, done) => { const a = String(x[1] || '').split(' '); return `${a[0]}×${a[1]} ${a[2] || ''}\n${done ? '실적' : (x[4] || '생산')}`; };   // 12/9 사용자 '생산 69t 말고 두께 폭 색상 라인 · 톤은 위에 크게'
    const ev = [];
    O.events.forEach((e) => {
      if (e.kind === 'order') { const st = e.order.state; ev.push({ ...e, chip: `${e.order.kind} ${n0(e.t)}t 발주`, tone: st === 'past' ? 'bad' : st === 'soon' ? 'warn' : '' }); return; }
      if (e.kind === 'arrive') { ev.push({ ...e, chip: `${e.order.kind} ${n0(e.t)}t 입고` }); return; }
      (e.items || []).forEach((x, j) => { const a = String(x[1] || '').split(' '); ev.push({ ...e, chip: `${a[0]}×${a[1]}\n${a[2] || ''} · ${n0(x[3])}t`, title: `${sp(x, e.kind === 'done').replace('\n', ' · ')} · ${n0(x[3])}t`, part: j }); });   // 12/10 검수 길이 · 글자: 칩 두 줄(두께×폭 / 색상 · 톤) — 실적 · 계획은 칩 색, 소재는 눌러서 상세   // 사양마다 한 칩(상세는 그날 묶음 그대로)
    });
    const months = [...new Set(ev.map((e) => e.d.slice(0, 7)))].sort().filter((m) => m >= '2026-09');
    UI.cal($('ps-calbox'), { months, kinds: KIND, events: ev, today: UI.today(O.today && O.today > O.asOf ? O.today : O.asOf), maxChips: 2, autoSel: false,
      dayTotal: (d, evs) => { const t = evs.filter((e) => e.kind === 'prod' || e.kind === 'done').reduce((q, e) => q + (+((e.items || [])[e.part] || [])[3] || 0), 0); return t ? `<b class="ps-dt">${n0(t)}<small>t</small></b>` : ''; },
      note: '발주 마감 = 팀 소재 리드타임 표로 생산일 기준 역산(GI 매주 발주 +5주 → 투입 7일 / FH 매주 발주 +5주 → 도금 5일 → 컬러 입고 1일 → 투입 7일 / 수입 FH 전전월 10~20일 발주 → 7일경 입고 / 서림 GI 27년 입고분부터). 필요량은 소재 재고를 빼기 전 값: 발주 전 소재 재고 확인.',
      detail: (d, evs) => {
        let h = '';
        const ords = evs.filter((e) => e.kind === 'order'), arr = evs.filter((e) => e.kind === 'arrive'), pr = evs.filter((e) => (e.kind === 'prod' || e.kind === 'done') && !e.part);
        if (ords.length) h += `<div class="grp" style="--kc:${KIND.order.color}"><i></i>소재 발주 마감</div><div class="scroll"><table class="t">${OHEAD}<tbody>${ords.map((e) => orderRow(e.order, 'full')).join('')}</tbody></table></div>`;
        if (arr.length) h += `<div class="grp" style="--kc:${KIND.arrive.color}"><i></i>소재 입고 기한</div><div class="scroll"><table class="t">${OHEAD}<tbody>${arr.map((e) => orderRow(e.order)).join('')}</tbody></table></div>`;
        for (const e of pr) { const hasL = e.kind === 'prod' && e.items.some((x) => x[2]), hasD = e.items.some((x) => x[5]), dm = O.pat && O.pat.destFrom ? `${+O.pat.destFrom.slice(4, 6)}~${+O.pat.destTo.slice(4, 6)}월` : '최근 3달';   /* 12/10 사용자 '어디로 가는 향인지는 알아야': 계획재는 재고 생산 → 그 사양을 사 간 출하처(최근 3달 톤 비중) */
          h += `<div class="grp" style="--kc:${KIND[e.kind].color}"><i></i>${e.kind === 'done' ? '생산 실적' : '생산 계획'} ${n0(e.t)}t</div><div class="scroll"><table class="t"><thead><tr><th>품명</th><th>사양(두께 폭 색상)</th>${hasL ? '<th>라인</th>' : ''}<th>톤</th><th>소재</th>${hasD ? `<th>주 출하처(${dm} 출하 비중)</th>` : ''}</tr></thead><tbody>${e.items.map((x) => `<tr><td><b>${esc(x[0])}</b></td><td>${esc(x[1])}</td>${hasL ? `<td>${esc(x[2])}</td>` : ''}<td>${n1(x[3])}</td><td>${esc(x[4])}</td>${hasD ? `<td>${esc(x[5] || '')}</td>` : ''}</tr>`).join('')}</tbody></table></div>`; }
        return h;
      } });
  }
  /* 12/11 사용자 '계획재 캘린더를 엑셀로 받게 — 달력 그대로면 행 · 열이 이상하게 나온다': 달력 모양 대신 사양(세로) × 날짜(가로) 표.
     시트 = 달마다 생산 일정 + 생산 목록(하루 · 사양 한 줄) + 소재 발주 · 입고. 값 = 지금 화면에 떠 있는 게시 자료(2시간 갱신) 그대로 */
  const xlLoad = () => (window.ExcelJS ? Promise.resolve() : new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'vendor/exceljs.min.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); }));
  async function calXlsx(btn) {
    btn.disabled = true; const lab = btn.textContent; btn.textContent = '만드는 중…';
    try {
      await xlLoad();
      const WD = '일월화수목금토', dw = (d) => WD[new Date(d + 'T00:00:00').getDay()], T0 = O.today && O.today > O.asOf ? O.today : O.asOf;
      const built = String(O.built || ''), bTxt = `${md(built)} ${built.slice(11, 16)}`, basis = `자료 기준 ${bTxt} · 실적 ${md(O.asOf)}까지 · 단위 톤`;
      const thin = { style: 'thin', color: { argb: 'FFBFC6D0' } }, BD = { top: thin, bottom: thin, left: thin, right: thin }, CT = { horizontal: 'center', vertical: 'middle' };
      const F = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } }), FP = F('FFDBE8F8'), FD = F('FFE4E6EA'), FH = F('FFDFE7F1'), FS = F('FFF3F5F8'), FT = F('FFE3EBE4'), FN = F('FF1F4E79');
      const cell = (ws, r, c, v, o = {}) => { const x = ws.getCell(r, c); x.value = v; x.border = BD; x.alignment = CT; if (o.fill) x.fill = o.fill; if (o.font) x.font = o.font; if (o.fmt) x.numFmt = o.fmt; return x; };
      const colL = (c) => { let s = ''; for (let n = c; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
      const R1 = (v) => Math.round(v * 10) / 10;
      const recs = [];   // 하루 · 사양 한 줄
      O.events.forEach((e) => { if (e.kind !== 'prod' && e.kind !== 'done') return; (e.items || []).forEach((x) => { const a = String(x[1] || '').split(' '); recs.push({ d: e.d, k: e.kind, nm: x[0], t: +a[0], w: +a[1], c: a[2] || '', line: x[2] || '', ton: +x[3] || 0, mat: x[4] || '', dest: x[5] || '' }); }); });
      const wb = new ExcelJS.Workbook();
      const MS = [...new Set(recs.map((r) => r.d.slice(0, 7)))].filter((m) => m >= '2026-09').sort();
      MS.forEach((m) => {
        const y = +m.slice(0, 4), mo = +m.slice(5), nd = new Date(y, mo, 0).getDate(), days = Array.from({ length: nd }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`);
        const ws = wb.addWorksheet(`${String(y).slice(2)}년 ${mo}월 생산 일정`, { views: [{ state: 'frozen', xSplit: 6, ySplit: 3 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
        const R = recs.filter((r) => r.d.slice(0, 7) === m), sp = {};
        R.forEach((r) => { const key = [r.mat, r.nm, r.t, r.w, r.c].join('|'); const s = (sp[key] = sp[key] || { mat: r.mat, nm: r.nm, t: r.t, w: r.w, c: r.c, v: {}, k: {}, tot: 0 }); s.v[r.d] = (s.v[r.d] || 0) + r.ton; if (r.k === 'prod' || !s.k[r.d]) s.k[r.d] = r.k; s.tot += r.ton; });
        const G = {}; Object.values(sp).forEach((s) => (G[s.mat] = G[s.mat] || []).push(s));
        const GL = Object.entries(G).sort((a, b) => b[1].reduce((q, s) => q + s.tot, 0) - a[1].reduce((q, s) => q + s.tot, 0));   // 톤 많은 소재 먼저
        const C0 = 7, CL = C0 + nd - 1, last = colL(CL);
        ws.mergeCells(1, 1, 1, CL); cell(ws, 1, 1, `'${String(y).slice(2)}.${mo}월 계획재 생산 일정 (${basis} · 파랑 = 계획, 회색 = 실적)`, { font: { bold: true, size: 13 } }).alignment = { horizontal: 'left', vertical: 'middle' };
        ['소재', '품명', '두께', '폭', '색상', '월 계'].forEach((h, i) => { ws.mergeCells(2, i + 1, 3, i + 1); cell(ws, 2, i + 1, h, { fill: FH, font: { bold: true } }); });
        days.forEach((d, i) => { const we = /[토일]/.test(dw(d)), td = d === T0, f = td ? { fill: FN, font: { bold: true, color: { argb: 'FFFFFFFF' } } } : { fill: FH, font: { bold: true, color: { argb: we ? 'FFC0392B' : 'FF1C2430' } } };
          cell(ws, 2, C0 + i, i + 1, f); cell(ws, 3, C0 + i, dw(d), f); });
        let r = 4; const subs = [];
        GL.forEach(([mat, L]) => {
          L.sort((a, b) => (b.t - a.t) || (b.w - a.w) || a.c.localeCompare(b.c) || a.nm.localeCompare(b.nm));   // 두께 → 폭 큰 순
          const r0 = r;
          L.forEach((s) => {
            [s.mat, s.nm, s.t, s.w, s.c].forEach((v, i) => cell(ws, r, i + 1, v, i === 2 ? { fmt: '0.00#' } : i === 3 ? { fmt: '0' } : {}));
            days.forEach((d, i) => { const v = s.v[d]; cell(ws, r, C0 + i, v ? R1(v) : null, v ? { fill: s.k[d] === 'done' ? FD : FP, fmt: '#,##0' } : {}); });
            cell(ws, r, 6, { formula: `SUM(${colL(C0)}${r}:${last}${r})`, result: R1(s.tot) }, { font: { bold: true }, fmt: '#,##0' }); r++;
          });
          ws.mergeCells(r, 1, r, 5); cell(ws, r, 1, `${mat} 계 (${L.length}사양)`, { fill: FS, font: { bold: true } });
          for (let c = 6; c <= CL; c++) { const L1 = colL(c), v = c === 6 ? L.reduce((q, s) => q + s.tot, 0) : L.reduce((q, s) => q + (s.v[days[c - C0]] || 0), 0); cell(ws, r, c, { formula: `SUM(${L1}${r0}:${L1}${r - 1})`, result: R1(v) }, { fill: FS, font: { bold: true }, fmt: '#,##0;-#,##0;""' }); }
          subs.push(r); r++;
        });
        ws.mergeCells(r, 1, r, 5); cell(ws, r, 1, '일 계', { fill: FT, font: { bold: true } });
        for (let c = 6; c <= CL; c++) { const L1 = colL(c), v = R.filter((x) => c === 6 || x.d === days[c - C0]).reduce((q, x) => q + x.ton, 0); cell(ws, r, c, { formula: subs.map((k) => `${L1}${k}`).join('+') || '0', result: R1(v) }, { fill: FT, font: { bold: true }, fmt: '#,##0;-#,##0;""' }); }
        ws.getColumn(1).width = 10; ws.getColumn(2).width = 12; ws.getColumn(3).width = 6; ws.getColumn(4).width = 6; ws.getColumn(5).width = 12; ws.getColumn(6).width = 8;
        for (let c = C0; c <= CL; c++) ws.getColumn(c).width = 5.6;
        ws.getColumn(6).eachCell((x) => { x.border = { ...BD, right: { style: 'medium', color: { argb: 'FF1D6F42' } } }; });
      });
      // 생산 목록
      const wl = wb.addWorksheet('생산 목록', { views: [{ state: 'frozen', ySplit: 2 }] });
      const LH = ['날짜', '요일', '구분', '소재', '품명', '두께', '폭', '색상', '라인', '톤', '주 출하처'];
      wl.mergeCells(1, 1, 1, LH.length); cell(wl, 1, 1, `계획재 생산 목록 (${basis} · 하루 · 사양 한 줄)`, { font: { bold: true, size: 13 } }).alignment = { horizontal: 'left', vertical: 'middle' };
      LH.forEach((h, i) => cell(wl, 2, i + 1, h, { fill: FH, font: { bold: true } }));
      recs.filter((x) => x.d >= '2026-09').sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : b.ton - a.ton)).forEach((x, i) => {
        const rr = i + 3, dd = new Date(x.d + 'T00:00:00'), f = x.k === 'done' ? { fill: FD } : {};
        [[new Date(Date.UTC(dd.getFullYear(), dd.getMonth(), dd.getDate())), 'yyyy-mm-dd'], [dw(x.d)], [x.k === 'done' ? '실적' : '계획'], [x.mat], [x.nm], [x.t, '0.00#'], [x.w, '0'], [x.c], [x.line || '-'], [R1(x.ton), '#,##0.0'], [x.dest || '-']]
          .forEach(([v, fm], j) => cell(wl, rr, j + 1, v, { ...f, ...(fm ? { fmt: fm } : {}) }));
      });
      wl.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: LH.length } };
      [12, 6, 6, 10, 12, 7, 7, 12, 7, 9, 40].forEach((w, i) => { wl.getColumn(i + 1).width = w; });
      wl.getColumn(11).alignment = { horizontal: 'left', vertical: 'middle' };
      // 소재 발주 · 입고
      const wo = wb.addWorksheet('소재 발주 · 입고', { views: [{ state: 'frozen', ySplit: 2 }] });
      const OH = ['소재', '업체', '발주 시작', '발주 마감', '입고일', '투입 생산 시작', '투입 생산 끝', '필요량', '발주 완료분', '남은 발주', '판정', '사양(두께×폭 톤)'];
      wo.mergeCells(1, 1, 1, OH.length); cell(wo, 1, 1, `계획재 소재 발주 · 입고 (${basis} · 필요량은 소재 재고를 빼기 전 값)`, { font: { bold: true, size: 13 } }).alignment = { horizontal: 'left', vertical: 'middle' };
      OH.forEach((h, i) => cell(wo, 2, i + 1, h, { fill: FH, font: { bold: true } }));
      const OD = [...new Map(O.events.filter((e) => e.kind === 'order').map((e) => [`${e.order.kind}|${e.order.o1}|${e.order.arr}`, e.order])).values()].sort((a, b) => (a.o1 < b.o1 ? -1 : 1));
      const dt = (s) => { const p = String(s || '').slice(0, 10).split('-'); return p.length === 3 ? new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])) : null; };
      OD.forEach((o, i) => { const rr = i + 3, left = Math.max(0, o.t - (o.ordered || 0)), bad = o.state === 'past' && left > 0.5;
        [[o.kind], [o.sup], [dt(o.o0), 'mm/dd'], [dt(o.o1), 'mm/dd'], [dt(o.arr), 'mm/dd'], [dt(o.prodFrom), 'mm/dd'], [dt(o.prodTo), 'mm/dd'], [R1(o.t), '#,##0'], [o.ordered != null ? R1(o.ordered) : '-', '#,##0'], [R1(left), '#,##0'], [ST[o.state][0]], [(o.items || []).map((x) => `${x[0]} ${Math.round(x[1])}t`).join(', ')]]
          .forEach(([v, fm], j) => cell(wo, rr, j + 1, v, { ...(fm ? { fmt: fm } : {}), ...(j === 10 && bad ? { font: { bold: true, color: { argb: 'FFC0392B' } } } : {}) })); });
      [9, 18, 10, 10, 9, 12, 12, 9, 10, 9, 15, 70].forEach((w, i) => { wo.getColumn(i + 1).width = w; });
      wo.getColumn(12).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a'), fn = `계획재_캘린더_${built.slice(2, 10).replace(/-/g, '')}_${built.slice(11, 16).replace(':', '')}.xlsx`;
      a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = fn; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (UI.toast) UI.toast('내려받음: ' + fn);
    } catch (e) { alert('엑셀 만들기 실패: ' + e.message); console.error(e); }
    btn.disabled = false; btn.textContent = lab;
  }
  function matStockCard() {   // 12/9 사용자 '소재 재고 어디 있는데': 재고 수준 탭에 소재 재고 · 월말 예상(소재 구매구분별) — 숫자 = 소재 재고 수준 탭 표와 같은 계산
    const R = (MO && MO.rows) || []; if (!R.length) return '';
    const T0 = MO.today || UI.today(), CM = T0.slice(0, 7), MS = (MO.months || []).filter((m) => R.some((r) => (r.mon || {})[m] > 0.5));
    const g = {};
    R.forEach((r) => { const arr = {}; ((r.det || {}).po || []).forEach((x) => { const d = String(x[3] || '').replace(/-/g, ''); let m = d.length >= 6 ? `${d.slice(0, 4)}-${d.slice(4, 6)}` : CM; if (m < CM) m = CM; arr[m] = (arr[m] || 0) + (+x[6] || 0) * (r.share ?? 1); });   /* 12/9 계획재분(판매 비율)만 */
      const G = (g[r.mat] = g[r.mat] || { n: 0, sp: 0, stock: 0, po: 0, need: 0, end: {} }); G.n++; G.sp += +r.specs || 0; G.stock += +r.stock || 0; G.po += +r.po || 0; G.sa = (G.sa || 0) + (+r.stockAll || 0); G.pa = (G.pa || 0) + (+r.poAll || 0); G.need += +r.need || 0;
      let e = +r.stock || 0; MS.forEach((m) => { e += (arr[m] || 0) - ((r.mon || {})[m] || 0); G.end[m] = (G.end[m] || 0) + e; }); });
    const L = Object.entries(g).sort((a, b) => b[1].stock - a[1].stock);
    const tot = L.reduce((q, [, G]) => { q.n += G.n; q.sp += G.sp; q.stock += G.stock; q.po += G.po; q.sa = (q.sa || 0) + (G.sa || 0); q.pa = (q.pa || 0) + (G.pa || 0); q.need += G.need; MS.forEach((m) => { q.end[m] = (q.end[m] || 0) + G.end[m]; }); return q; }, { n: 0, sp: 0, stock: 0, po: 0, need: 0, end: {} });
    const row = (k, G, cls) => `<tr class="${cls || ''}"><td class="l"><b>${esc(k)}</b></td><td>${G.sp}</td><td>${G.n}</td><td><b>${n0(G.stock)}</b><span class="ps-all"> / ${n0(G.sa)}</span></td><td><b>${n0(G.po)}</b><span class="ps-all"> / ${n0(G.pa)}</span></td><td>${n0(G.need)}</td>${MS.map((m) => `<td class="${G.end[m] < -0.5 ? 'bad' : ''}"><b>${n0(G.end[m])}</b></td>`).join('')}</tr>`;
    return card('ps-mst', '계획재 소재 재고', `${md(T0)} 아침 MES 소재재고 List · 재고 · 미입고 = MES × 계획재 비율 · 월말 = 재고 + 납기 달 미입고 − 생산에 쓸 소재`, '단위: 톤',
      `<div class="scroll"><table class="t big ps-mst" title="월말 = 두께×폭별 월말 소재 재고를 더한 값(과잉 두께×폭과 부족 두께×폭이 섞임 — 부족 두께×폭은 소재 재고 수준 탭 빨간 칸). 소재 재고 = 아직 컬러에 안 들어간 원소재 코일(제품 재고와 다름)"><thead><tr><th class="l" rowspan="2">소재</th><th rowspan="2" title="계획재 사양(두께 · 폭 · 색상) 수 — 색상만 다른 사양은 같은 소재를 씀">사양</th><th rowspan="2" title="소재는 두께×폭으로만 구분(색상은 컬러 라인에서 입힘)">두께×폭</th><th rowspan="2" title="MES 소재 재고 × 두께×폭별 계획재 비율('계획재 비율' 탭)">지금 소재 재고<br><small>계획재분 / 전체</small></th><th rowspan="2" title="MES 발주 후 미입고 × 계획재 비율">발주 후 미입고<br><small>계획재분 / 전체</small></th><th rowspan="2">생산에 쓸 소재<br><small>${MS.length ? `${mon(MS[0])}~${mon(MS[MS.length - 1])}` : ''}</small></th><th colspan="${MS.length}">월말 소재 재고(예상)</th></tr><tr>${MS.map((m) => `<th>${mon(m)}</th>`).join('')}</tr></thead><tbody>${L.map(([k, G]) => row(k, G)).join('')}${row('합계', tot, 'ps9-tot')}</tbody></table></div>
`);
  }
  function shareCard() {   // 12/9 사용자 '마케팅은 주문재/계획재 구분 없이 통으로 소재 발주 → 계획재 사양 판매 실적 비율로 계획재분 · 사양별 비율 세부 탭'
    const R = ((MO && MO.rows) || []).filter((r) => r.shareInfo);
    if (!R.length) return '<section class="card"><p class="muted">계획재 비율 자료가 없습니다(다음 포털 갱신 때 생성)</p></section>';
    const I0 = R[0].shareInfo, dd = (x) => `${+String(x).slice(4, 6)}/${+String(x).slice(6, 8)}`, pc = (v) => `${Math.round(v * 100)}%`;
    let sid = 0;
    const chips = (L, tot) => L.map(([c, t]) => `<span class="ps-chip"><b>${esc(c)}</b> ${n0(t)}t<em>${tot > 0.5 ? pc(t / tot) : '-'}</em></span>`).join('');
    const one = (r) => { const i = r.shareInfo, id = 'sh' + (sid++), oT = i.all - i.plan;   // 12/9 사용자 '배치 좀 잘해 — 임원 보고': 본 줄은 한 줄, 사양별 출하는 눌러서 아래 넓은 줄에 칩으로
      return `<tr class="ps-srow" data-x="${id}" title="눌러서 사양별 출하 보기"><td><b>${(+r.thk).toFixed(2)}</b></td><td><b>${r.wdt}</b></td><td>${r.specs}</td><td>${n0(i.all)}</td><td>${n0(i.plan)}</td>`
        + `<td class="${i.none ? 'muted' : ''}"><b>${i.none ? '출하 없음 → 100%' : pc(Math.round(i.plan) / Math.max(1, Math.round(i.all)))}</b>${i.none ? '' : `<div class="ps-shb"><i style="width:${Math.round(r.share * 100)}%"></i></div>`}${i.from !== I0.from ? `<small class="ps-b">${dd(i.from)}~ 기준</small>` : ''}</td>`
        + `<td>${n0(r.stockAll)}</td><td><b>${n0(r.stock)}</b></td><td>${n0(r.poAll)}</td><td><b>${n0(r.po)}</b></td><td class="ps-sx">▸ 보기</td></tr>`
        + `<tr class="ps-sdet" id="${id}" hidden><td colspan="11"><div class="ps-shd"><div><h4>계획재 사양 ${i.specs.length}개 · 출하 ${n0(i.plan)}t</h4><div class="ps-chips">${chips(i.specs, i.all)}</div></div>`
        + `<div><h4>계획재 아닌 색상(주문재) ${i.nOther}개 · 출하 ${n0(oT)}t${i.nOther > i.other.length ? ` — 많은 순 ${i.other.length}` : ''}</h4><div class="ps-chips">${i.other.length ? chips(i.other, i.all) : '<span class="muted">없음</span>'}</div></div></div></td></tr>`; };
    const sum = (a, lab, cls) => { const S = (f) => a.reduce((q, r) => q + (+f(r) || 0), 0), all = S((r) => r.shareInfo.all), pl = S((r) => r.shareInfo.plan);
      return `<tr class="${cls}"><td class="l" colspan="2"><b>${lab}</b></td><td>${S((r) => r.specs)}</td><td>${n0(all)}</td><td>${n0(pl)}</td><td><b>${all > 0.5 ? pc(pl / all) : '-'}</b></td><td>${n0(S((r) => r.stockAll))}</td><td><b>${n0(S((r) => r.stock))}</b></td><td>${n0(S((r) => r.poAll))}</td><td><b>${n0(S((r) => r.po))}</b></td><td></td></tr>`; };
    const G = {}; R.forEach((r) => (G[r.mat] = G[r.mat] || []).push(r));
    let body = '';
    Object.entries(G).sort((a, b) => b[1].reduce((q, r) => q + r.poAll, 0) - a[1].reduce((q, r) => q + r.poAll, 0)).forEach(([mat, a]) => {
      body += `<tr class="ps9-gh"><td colspan="11">${esc(mat)}<span>${a.length}개 두께×폭 · ${a.reduce((q, r) => q + r.specs, 0)}사양</span></td></tr>`
        + a.sort((x, y) => (+y.thk - +x.thk) || (+y.wdt - +x.wdt)).map(one).join('') + sum(a, `${esc(mat)} 계`, 'ps-sub');
    });
    body += sum(R, '합계', 'ps-tot');
    return card('ps-share', '계획재 비율', `두께×폭별 계획재분 = ${dd(I0.from)}~${dd(I0.to)} 컬러건재 출하 중 계획재 사양(두께 · 폭 · 색상) 비율 · 소재 재고 · 발주 후 미입고(MES)에 곱함`, '단위: 톤',
      `<div class="scroll"><table class="t ps9-t ps-shr"><thead><tr><th rowspan="2">두께</th><th rowspan="2">폭</th><th rowspan="2">계획재<br>사양</th><th colspan="3">출하 ${dd(I0.from)}~${dd(I0.to)}</th><th colspan="2">소재 재고</th><th colspan="2">발주 후 미입고</th><th rowspan="2">사양별<br>출하</th></tr>
      <tr><th>전체</th><th>계획재</th><th>계획재 비율</th><th>MES 전체</th><th>계획재분</th><th>MES 전체</th><th>계획재분</th></tr></thead><tbody>${body}</tbody></table></div>
      <p class="small">계획재분 = MES 전체 × 계획재 비율 — 마케팅이 주문재 · 계획재 구분 없이 같은 두께×폭으로 발주하고 같은 재고를 쓰기 때문. 출하 30t 미만 두께×폭은 1월~ 전체 출하로, 출하 없으면 100%. 이 값이 재고 수준 탭 계획재 소재 재고 · 소재 재고 수준 탭 부족 · 월말 소재 재고에 들어감</p>`);
  }

  function matCard() {   // 12/9 사용자 'MES 소재 재고 · 발주현황 그대로 · 12월에 소재를 총 얼마 발주해야 · 합계는 표 밑에 · 재고 많은 순'
    const R = (MO && MO.rows) || []; if (!R.length) return card('ps-osum', '계획재 소재 필요', '', '', '<p class="muted">발주 자료가 없습니다</p>');
    const MS = (MO.months || []).filter((m) => R.some((r) => (r.mon || {})[m] > 0.5)), T0 = MO.today || UI.today(), CM = T0.slice(0, 7), fmt = (r) => `${r.thk}×${r.wdt}`;
    const dd = (v) => { const x = String(v || '').replace(/-/g, ''); return x.length >= 8 ? `${+x.slice(4, 6)}/${+x.slice(6, 8)}` : (x || '-'); };
    const ordNow = (r) => (r.byOrd || []).filter((o) => o[2].slice(0, 7) === CM && o[2] >= T0).reduce((q, o) => q + o[4], 0);   // 이번 달 발주 마감 · 아직 안 지남
    const ordLate = (r) => (r.byOrd || []).filter((o) => o[2] < T0).reduce((q, o) => q + o[4], 0);
    R.forEach((r) => { r.now = ordNow(r); r.lateT = ordLate(r);
      const arr = {}; ((r.det || {}).po || []).forEach((x) => { const d = String(x[3] || '').replace(/-/g, ''); let m = d.length >= 6 ? `${d.slice(0, 4)}-${d.slice(4, 6)}` : CM; if (m < CM) m = CM; arr[m] = (arr[m] || 0) + (+x[6] || 0) * (r.share ?? 1); });   /* 12/9 계획재분(판매 비율)만 */   // 발주 후 미입고 → 납기 달에 들어옴(지난 납기 = 이번 달)
      let e = +r.stock || 0; r.endM = {}; MS.forEach((m) => { e += (arr[m] || 0) - ((r.mon || {})[m] || 0); r.endM[m] = e; }); r.arrM = arr; });   // 12/9 사용자 '소재 재고도 월말 예상량까지'
    const win = {}; R.forEach((r) => (r.byOrd || []).forEach((o) => { if (o[2].slice(0, 7) === CM && o[2] >= T0) { const k = r.mat; (win[k] = win[k] || { t: 0, o0: o[1], o1: o[2], arr: o[3] }).t += o[4]; } }));
    const lateSum = R.reduce((q, r) => q + r.lateT, 0), nowSum = R.reduce((q, r) => q + r.now, 0);
    const ME = MS.slice(0, 3), NC = MS.length + ME.length + 7;
    const cells = (r) => `${MS.map((m) => `<td>${n0((r.mon || {})[m])}</td>`).join('')}<td><b>${n0(r.need)}</b></td><td title="MES 전체 ${n0(r.stockAll)}t${r.wait > 0.5 ? ` · 그중 지시 대기 ${n0(r.wait)}t(계획재분)` : ''}"><b>${n0(r.stock)}</b><span class="ps-all"> / ${r.stockAll != null ? n0(r.stockAll) : '-'}</span></td><td title="MES 전체 ${n0(r.poAll)}t"><b>${n0(r.po)}</b><span class="ps-all"> / ${r.poAll != null ? n0(r.poAll) : '-'}</span></td><td class="${r.gap > 0.5 ? 'bad' : ''}"><b>${n0(r.gap)}</b>${r.lateT > 0.5 ? `<span class="ps-all neg" title="발주 마감이 이미 지난 생산분"> 지남 ${n0(r.lateT)}</span>` : ''}</td>${ME.map((m) => { const v = (r.endM || {})[m] || 0; return `<td class="${v < -0.5 ? 'bad' : ''}">${n0(v)}</td>`; }).join('')}`;
    const row = (r) => `<tr><td class="l" title="${r.raw && r.raw.length ? `소재 ${r.raw[0]}×${r.raw[1]} · ${esc(r.use || '')}` : ''}">${esc(fmt(r))}</td><td>${r.specs}</td>${cells(r)}`
      + `<td class="l">${(() => { const nx = (r.byOrd || []).filter((o) => o[2] >= T0).sort((a, b) => (a[2] < b[2] ? -1 : 1))[0]; return nx ? `${md(nx[1])}~${md(nx[2])} 발주 ${n0(nx[4])}t → ${md(nx[3])} 입고` : (r.lateT > 0.5 ? '<b class="neg">마감 지남만 남음</b>' : '충분'); })()}</td></tr>`;   /* 12/10 사용자 '상세 누르면 나오는 발주번호 · 계약번호까지 땡겨올 필요 없다': 줄 눌러 소재 코일 · 발주 줄 보던 것만 뺌(계획재분 / 전체는 그대로) */
    const sumOf = (a, mat) => { const t = { mat, mon: {}, endM: {}, need: 0, stock: 0, wait: 0, po: 0, gap: 0, now: 0, lateT: 0 }; a.forEach((r) => { MS.forEach((m) => { t.mon[m] = (t.mon[m] || 0) + ((r.mon || {})[m] || 0); t.endM[m] = (t.endM[m] || 0) + ((r.endM || {})[m] || 0); }); ['need', 'stock', 'wait', 'po', 'gap', 'now', 'lateT', 'stockAll', 'poAll'].forEach((k) => { t[k] = (t[k] || 0) + (+r[k] || 0); }); }); return t; };
    const sub = (t, cls, lab) => `<tr class="${cls}"><td class="l"><b>${lab}</b></td><td>${t.n || ''}</td>${cells(t)}<td></td></tr>`;
    const grp = {}; R.forEach((r) => (grp[r.mat] = grp[r.mat] || []).push(r));
    let body = '';
    Object.entries(grp).sort((x, y) => y[1].reduce((q, r) => q + r.stock, 0) - x[1].reduce((q, r) => q + r.stock, 0)).forEach(([mat, a]) => {
      body += `<tr class="ps9-gh"><td colspan="${NC}">${esc(mat)}<span>${a.length}개 두께×폭 · ${a.reduce((q, r) => q + r.specs, 0)}사양</span></td></tr>`
        + a.sort((x, y) => (+y.thk - +x.thk) || (+y.wdt - +x.wdt)).map((r) => row(r)).join('')   /* 12/9 사용자 '두께 폭 내림차순으로 전부' */
        + sub(Object.assign(sumOf(a, mat), { n: a.reduce((q, r) => q + r.specs, 0) }), 'ps-sub', `${esc(mat)} 계`);
    });
    body += sub(Object.assign(sumOf(R, '합계'), { n: R.reduce((q, r) => q + r.specs, 0) }), 'ps-tot', '합계');
    const OM = [...new Set(R.flatMap((r) => (r.byOrd || []).map((o) => o[2].slice(0, 7))))].filter((m) => m >= CM).sort();   // 12/9 사용자 '월별 소재 필요량 · 12월에 전부 발주 이런 식 말고'
    const gm = {}; R.forEach((r) => { const G = (gm[r.mat] = gm[r.mat] || { need: {}, ord: {}, late: 0 }); MS.forEach((m) => { G.need[m] = (G.need[m] || 0) + ((r.mon || {})[m] || 0); }); (r.byOrd || []).forEach((o) => { if (o[2] < T0) G.late += o[4]; else { const m = o[2].slice(0, 7); G.ord[m] = (G.ord[m] || 0) + o[4]; } }); });
    const gl = Object.entries(gm).sort((a, b) => Object.values(b[1].need).reduce((q, v) => q + v, 0) - Object.values(a[1].need).reduce((q, v) => q + v, 0));
    const GT = gl.reduce((q, [, G]) => { MS.forEach((m) => { q.need[m] = (q.need[m] || 0) + (G.need[m] || 0); }); OM.forEach((m) => { q.ord[m] = (q.ord[m] || 0) + (G.ord[m] || 0); }); q.late += G.late; return q; }, { need: {}, ord: {}, late: 0 });
    const mrow = (k, G, cls) => `<tr class="${cls || ''}"><td class="l"><b>${esc(k)}</b></td>${MS.map((m) => `<td>${n0(G.need[m])}</td>`).join('')}<td><b>${n0(Object.values(G.need).reduce((q, v) => q + v, 0))}</b></td>`
      + '</tr>';   /* 12/9 사용자 '발주해야 할 양 이거는 일단 없애자' */
    const head = ''   /* 12/10 검수 2250 · 2330 길이: 월별 소재 필요 표 = 아래 소재 계 · 합계 줄과 같은 숫자(중복)라 뺌 */
      + `<h3 class="ps9-h3">두께×폭별</h3>`;
    return card('ps-osum', '계획재 소재 필요', `소재 재고 = ${md(T0)} 아침 MES 소재재고 List · 발주 = MES 소재 발주현황 · 생산분 = 사양 탭 새 기준 생산`, '단위: 톤', head
      + `<div class="scroll"><table class="t ps9-t ps-mo"><thead><tr><th class="l" rowspan="2">두께×폭</th><th rowspan="2">사양</th><th colspan="${MS.length + 1}">생산분 소재 필요</th><th rowspan="2" title="MES 소재 재고(사용가능 + 작업지시대기 + 가공대기) × 계획재 비율. 작은 글씨 전체 = MES 그대로(주문재와 같이 씀)">소재 재고<br><small>계획재분 / 전체</small></th><th rowspan="2" title="MES 소재 발주현황 미입고(발주량 − 입고) × 계획재 비율 — 마케팅이 주문재 · 계획재 구분 없이 발주. 작은 글씨 전체 = MES 그대로">발주 후 미입고<br><small>계획재분 / 전체</small></th><th rowspan="2">부족</th><th colspan="${ME.length}" title="소재 재고 + 그달까지 납기인 발주 후 미입고 − 그달까지 생산분 소재 필요. 마이너스 = 그만큼 소재 없음">월말 소재 재고(예상)</th><th class="l" rowspan="2">다음 발주</th></tr>
      <tr>${MS.map((m) => `<th>${mon(m)}</th>`).join('')}<th>계</th>${ME.map((m) => `<th>${mon(m)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="small">○월 생산분 = 그 달 컬러 생산에 들어갈 소재(수입 FH 전전월 10~20일 발주 → 7일경 입고, 서림 GI 전전월 1~10일 발주 → 5일 입고). 발주 후 미입고 = 발주 나갔지만 미입고 양(수입 FH = 컬러가 도금에 낸 자가재 발주). 부족 = 필요 − (소재 재고 + 발주 후 미입고), 앞 달 생산분부터 채움</p>`);
  }

  function trend() {
    const D0 = O.daily, W = 1200, H = 160, pl0 = 64, pr = 150, pt = 16, pb = 34;
    // 12/9 사용자 '재고 그래프에 11/30 재고도 포함': 출발점(전월 말 MES 재고) = 첫날 재고 − 첫날 생산 + 첫날 출하
    const pd = new Date(D0.days[0] + 'T00:00:00'); pd.setDate(pd.getDate() - 1);
    const d00 = `${pd.getFullYear()}-${String(pd.getMonth() + 1).padStart(2, '0')}-${String(pd.getDate()).padStart(2, '0')}`;
    const D = { days: [d00].concat(D0.days), stock: [Math.round((D0.stock[0] - D0.prod[0] + D0.ship[0]) * 10) / 10].concat(D0.stock), prod: [null].concat(D0.prod), ship: [null].concat(D0.ship), future: D0.future };
    const xs = D.days.concat(D.future.map((x) => x[0]));
    const vals = D.stock.concat(D.future.map((x) => x[1]), [O.tot.target]);
    const sc = UI.scale(Math.max(...vals) * 1.05), ym = sc.hi;
    const x = (i) => pl0 + (W - pl0 - pr) * (xs.length > 1 ? i / (xs.length - 1) : 0.5), y = (v) => pt + (H - pt - pb) * (1 - v / ym);
    let g = '';
    for (const v of sc.ticks) g += `<line class="gl" x1="${pl0}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl0 - 8}" y="${y(v) + 5}" text-anchor="end">${UI.tick(v, sc.step)}</text>`;
    const every = Math.max(1, Math.ceil(xs.length / 16));
    xs.forEach((d, i) => { if (i % every === 0) g += `<text x="${x(i)}" y="${H - 10}" text-anchor="middle">${md(d)}</text>`; });
    const ref = (v, c, lab) => `<line x1="${pl0}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="${c}" stroke-width="2" stroke-dasharray="7 6"/><text x="${W - pr + 8}" y="${y(v) + 5}" class="lab" style="fill:${c}">${lab} ${n0(v)}</text>`;
    g += ref(O.tot.target, 'var(--good)', '적정 재고');
    const n = D.days.length;
    g += `<polyline class="ln" fill="none" stroke="var(--s1)" stroke-width="3" points="${D.stock.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
    if (D.future.length) g += `<polyline fill="none" stroke="var(--s1)" stroke-width="3" stroke-dasharray="4 6" opacity=".75" points="${[[n - 1, D.stock[n - 1]]].concat(D.future.map((f, j) => [n + j, f[1]])).map(([i, v]) => `${x(i)},${y(v)}`).join(' ')}"/>`;
    xs.forEach((d, i) => { if (i % every === 0 && i < xs.length - 1) { const v = i >= n ? D.future[i - n][1] : D.stock[i]; g += `<text x="${x(i) + (i ? 0 : 4)}" y="${y(v) - 9}" text-anchor="${i ? 'middle' : 'start'}" style="font-size:13.5px;font-weight:700;fill:var(--ink-2);paint-order:stroke;stroke:var(--surface);stroke-width:3.5px">${n0(v)}</text>`; } });   // 날짜 눈금마다 값(11/2 사용자 '숫자 보이게')
    const lv = D.future.length ? D.future[D.future.length - 1][1] : D.stock[n - 1];
    let ly_ = y(lv) - 10; const ty_ = y(O.tot.target) + 5;   // 12/3 장치 방(검수 1420): 월말 예상이 목표 가까이면 두 글자가 포개짐 → 목표 글자 아래(위)로 비킴
    if (Math.abs(ly_ - ty_) < 16) ly_ = ty_ + (y(lv) >= y(O.tot.target) ? 17 : -17);
    g += `<text x="${x(xs.length - 1) + 8}" y="${ly_}" class="lab">${D.future.length ? '월말 예상 ' : ''}${n0(lv)}</text>`;
    xs.forEach((d, i) => {
      const f = i >= n; const v = f ? D.future[i - n][1] : D.stock[i];
      const tp = f ? `<b>${md(d)} 예상</b><br>재고 ${n0(v)}t` : (i === 0 ? `<b>${md(d)}</b><br>월말 MES 재고 ${n0(v)}t` : `<b>${md(d)}</b><br>재고 ${n0(v)}t<br>생산 ${n0(D.prod[i])}t · 출하 ${n0(D.ship[i])}t`);
      g += `<rect class="hit" x="${x(i) - (W - pl0 - pr) / xs.length / 2}" y="${pt}" width="${(W - pl0 - pr) / xs.length}" height="${H - pt - pb}" data-tip="${tp}"/>`;
    });
    const T = O.tot, E0 = T.endN ? T.endN[0] : T.end[0], sr = T.stock / T.target, er = E0 / T.target, tn = (r) => (r > 1.5 ? 'bad' : r > 1.1 ? 'warn' : 'good');
    const head = `<div class="ps-head"><span><b class="ps-n">${n0(T.stock)}t</b> ${md(O.asOf)} ${O.stockSrc === 'today' ? 'MES 재고' : '재고'} · 적정 재고 ${n0(T.target)}t의 <b class="tone-${tn(sr)}">${Math.round(sr * 100)}%</b></span><span>${mon(O.month)} 생산 실적 <b>${n0(T.prodM)}t</b> / 예상 ${n0(T.prodN ? T.prodN[0] : T.planM)}t · 출하 실적 <b>${n0(T.shipM)}t</b> / 예상 ${n0(T.fcN ? T.fcN[0] : T.fcM)}t</span><span>${mon(O.month)}말 예상 <b>${n0(E0)}t</b> (적정 재고의 <b class="tone-${tn(er)}">${Math.round(er * 100)}%</b>)</span></div>`;   // 예전 '주요 지표' 4칸을 그래프 머리로(11/2 사용자 '숫자 따로 그래프 따로 말고 하나로')
    return card('ps-trend', '계획재 재고 추이', `${+String(O.stockMonth).slice(4)}월말 MES 재고 + 매일 생산 − 출하 · 점선 = ${mon(O.month)}말까지 예상(새 기준 생산 − 출하 예상)`, '단위: 톤',
      head + `<div class="legend"><span><i class="box" style="background:var(--s1)"></i>계획재 ${O.n}개 사양 재고</span><span><i class="box" style="background:var(--good)"></i>목표 ${n0(O.tot.target)}t</span></div><div class="chart"><svg viewBox="0 0 ${W} ${H}" class="cv" role="img" aria-label="계획재 재고 추이">${g}</svg></div>`);
  }

  function months() {   // 12/9 사용자 '가동계획은 신경 쓰지 말고 네가 계산한 단순 계산으로만': 새 기준(사양 탭 계산)만
    const T = O.tot, ms = O.months, i0 = ms.indexOf(O.month), NEW = !!T.endN;
    const rows = ms.slice(i0).map((m, k) => {
      const fc = NEW ? T.fcN[k] : T.fc[i0 + k], pr = NEW ? T.prodN[k] : T.prod[i0 + k], e = NEW ? T.endN[k] : T.end[k], tg = NEW ? T.tgtN : T.target, r = e / tg;
      return `<tr><td class="l nm">${mon(m)}${k === 0 ? ` <small class="muted">(${md(O.asOf)}까지 실적 포함)</small>` : ''}</td><td>${n0(fc)}</td><td><b>${n0(pr)}</b></td><td class="${e < 0 ? 'bad' : r < 0.8 ? 'warn' : ''}"><b>${n0(e)}</b></td><td>${n0(tg)}</td><td class="${e - tg > 0.5 ? 'warn' : ''}">${e - tg > 0 ? '+' : ''}${n0(e - tg)}</td></tr>`;
    }).join('');
    return card('ps-mon', '월별 예측', `사양마다 안전재고를 지키도록 생산 주기만큼씩 생산 · 출하 = 최근 3달 출하 속도 · 계획재 ${O.n}사양`, '단위: 톤',
      `<div class="scroll"><table class="t big"><thead><tr><th class="l">월</th><th>출하 예상</th><th>생산</th><th>월말 재고</th><th>적정 재고</th><th>적정 대비</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small">출하 예상은 달마다 다름(비정기 출하 = 다음 출하 예정 묶음) — 사양 탭 월평균 출하와 다른 까닭 · 월말 재고가 적정 재고보다 많은 것은 지금 재고 중 몇몇 사양에 쏠린 과다 재고가 출하로 줄어드는 데 시간이 걸려서입니다(그 사양은 생산 안 함, 다른 사양은 적정 재고까지 생산).</p>`);
  }


  // ---------- 컬러건재 판매계획 · 계획재 : 주문재(12/9 사용자 '판매계획 총량을 계획재 · 주문재가 나눠 먹으면 계획재가 줄지 않나') ----------
  function mixCard() {
    const X = O.mix; if (!X || !X.ship) return '';
    const yP = Object.keys(X.plan || {}).filter((y) => (X.plan[y] || []).length).sort().pop();   // 1/2: 기준 = 판매계획이 있는 해(27년) · 실적 = 그 전해 — 전엔 실적 날짜의 해라 1/1부터 27년 실적 · 28년 계획(없음)을 찾아 판이 비고 새 화면이 깨짐
    const y1 = yP || String(+String(O.asOf).slice(0, 4) + 1), y0 = String(+y1 - 1), M = [...Array(12).keys()];
    const ym = (y, i) => `${y}-${String(i + 1).padStart(2, '0')}`;
    const cur = String(O.asOf).slice(0, 7);
    const sh = (i) => X.ship[ym(y0, i)] || null, full = (i) => ym(y0, i) < cur && !!sh(i);
    const fm = M.filter(full), avg = (k) => fm.reduce((a, i) => a + sh(i)[k], 0) / (fm.length || 1);
    const pl0 = (X.plan[y0] || []).map((v) => v * 1000), fc0 = (X.fcst[y0] || []).map((v) => v * 1000), pl1 = (X.plan[y1] || []).map((v) => v * 1000);
    const ord = M.map((i) => (full(i) ? sh(i)[1] : avg(1))), pln = M.map((i) => (full(i) ? sh(i)[0] : avg(0)));
    const share = pl1.map((v, i) => v - ord[i]), gap = share.map((v, i) => v - pln[i]);
        const td = (v, c) => `<td class="${c || ''}">${v}</td>`, neg = (v) => (v < -0.5 ? 'neg' : '');
    const part = (i) => !full(i) && sh(i);
    const hd = `<thead><tr><th class="l">구분</th>${M.map((i) => `<th>${i + 1}월${part(i) ? `<small class="ps-b">${+String(O.asOf).slice(8, 10)}일까지</small>` : ''}</th>`).join('')}<th>계</th></tr></thead>`;
    const gh = (t, sub) => `<tr class="ps9-gh"><td colspan="14">${t}<span>${sub}</span></td></tr>`;
    const row = (lab, f, tot, cls) => `<tr><td class="l">${lab}</td>${M.map((i) => f(i)).join('')}${tot}</tr>`;
    const s0 = M.map((i) => sh(i)), tS = (k) => sum(fm.map((i) => s0[i][k]));
    const fmL = fm.length ? `${fm[0] + 1}~${fm[fm.length - 1] + 1}월` : '';
    const sum = (a) => a.reduce((q, v) => q + (v || 0), 0);
    const sumIf = (f) => sum(gap.filter(f)), shortM = M.filter((i) => gap[i] < -0.5), overM = M.filter((i) => gap[i] > 0.5);
    const rng = (a) => a.reduce((g, i) => { const l = g[g.length - 1]; if (l && l[1] === i - 1) l[1] = i; else g.push([i, i]); return g; }, []).map(([x, y]) => (x === y ? `${x + 1}` : `${x + 1}~${y + 1}`)).join('·') + '월';
    const head = pl1.length ? `<p class="ps9-bt">${y1.slice(2)}년 계획재분 <b>${n0(sum(share))}t</b>(판매계획 ${n0(sum(pl1))}t − 주문재 ${n0(sum(ord))}t) · ${y0.slice(2)}년 계획재 출하 ${n0(sum(pln))}t 대비 <b class="${sum(gap) < -0.5 ? 'neg' : 'pos'}">${sum(gap) > 0.5 ? '+' : ''}${n0(sum(gap))}t</b>`
      + (shortM.length ? ` · 부족 ${rng(shortM)} <b class="neg">${n0(sumIf((v) => v < -0.5))}t</b>` : '') + (overM.length ? ` · 여유 ${rng(overM)} <b class="pos">+${n0(sumIf((v) => v > 0.5))}t</b>` : '') + '</p>' : '';
    const body = `<div class="scroll"><table class="t ps9-t ps-mix">${hd}<tbody>
      ${gh(`${y0.slice(2)}년 실적`, `MES 컬러건재판매그룹 출하 · 계획재 = 계획재 사양(TF 구매 Guide ${O.n}사양)`)}
      ${row('<span title="연초 확정한 26년 경영계획 월별 판매량">경영계획</span>', (i) => td(n0(pl0[i])), td(n0(sum(fm.map((i) => pl0[i]))) + `<small class="ps-b">${fmL}</small>`))}
      ${row('<b>출하 계</b>', (i) => td(s0[i] ? `<b>${n0(s0[i][0] + s0[i][1])}</b>` : '-'), td(`<b>${n0(tS(0) + tS(1))}</b><small class="ps-b">${fmL}</small>`))}
      ${row('주문재', (i) => td(s0[i] ? n0(s0[i][1]) : '-'), td(n0(tS(1))))}
      ${row('계획재', (i) => td(s0[i] ? n0(s0[i][0]) : '-'), td(n0(tS(0))))}
      ${row('계획재 비중', (i) => td(s0[i] ? `${Math.round(100 * s0[i][0] / (s0[i][0] + s0[i][1]))}%` : '-'), td(`<b>${Math.round(100 * tS(0) / (tS(0) + tS(1)))}%</b>`))}
      ${pl1.length ? gh(`${y1.slice(2)}년 판매계획(판생 11/17 안)`, `주문재 · 계획재 출하 = ${y0.slice(2)}년 같은 달 실적(다 안 찬 달은 ${fmL} 평균)`)
      + row('<span title="판생점검(11/17) 27년 월별 판매계획">판매계획</span>', (i) => td(`<b>${n0(pl1[i])}</b>`), td(`<b>${n0(sum(pl1))}</b>`))
      + row('주문재', (i) => td(n0(ord[i])), td(n0(sum(ord))))
      + row('<b title="판매계획 − 주문재">계획재분</b>', (i) => td(`<b>${n0(share[i])}</b>`), td(`<b>${n0(sum(share))}</b>`))
      + row('계획재 출하', (i) => td(n0(pln[i])), td(n0(sum(pln))))
      + row('<b title="계획재분 − 계획재 출하">과부족</b>', (i) => td(`<b>${gap[i] > 0.5 ? '+' : ''}${n0(gap[i])}</b>`, neg(gap[i])), td(`<b>${sum(gap) > 0.5 ? '+' : ''}${n0(sum(gap))}</b>`, neg(sum(gap)))) : ''}
      </tbody></table></div><p class="small">판매계획: ${esc(X.src)}. 부족한 달은 계획재 생산을 줄이면 그만큼 재고가 빠짐: 앞 달에 재고로 미리 쌓아 둠</p>`;
    return card('ps-mix', '컬러건재 판매계획 · 계획재 : 주문재', '판매계획 총량에서 주문재를 뺀 계획재분', '단위: 톤', head + body);
  }
  function byMat() {   // 12/9: 제품 재고 · 적정 재고 · 이번 달 생산(실적 / 남은 새 기준 생산) · 출하(실적 / 남은 예상) · 월말 예상 — 가동계획 안 씀
    const M0 = mon(O.month);
    const rows = O.byMat.slice().sort((a, b) => b.stock - a.stock).map((b) => `<tr><td class="l nm">${esc(b.mat)}</td><td>${b.n}</td><td><b>${n0(b.stock)}</b></td><td>${n0(b.tgtN)}</td><td>${n0(b.prodM)}</td><td>${n0(b.prodN)}</td><td>${n0(b.shipM)}</td><td>${n0(Math.max(0, (b.fcN || 0) - (b.shipM || 0)))}</td><td><b>${n0(b.endN != null ? b.endN : b.end)}</b></td></tr>`).join('');
    const S = (k) => O.byMat.reduce((q, b) => q + (+b[k] || 0), 0);
    const tot = `<tr class="ps9-tot"><td class="l"><b>합계</b></td><td>${S('n')}</td><td><b>${n0(S('stock'))}</b></td><td>${n0(S('tgtN'))}</td><td>${n0(S('prodM'))}</td><td>${n0(S('prodN'))}</td><td>${n0(S('shipM'))}</td><td>${n0(Math.max(0, S('fcN') - S('shipM')))}</td><td><b>${n0(S('endN'))}</b></td></tr>`;
    return card('ps-mat', '소재 구분별 계획재 제품 재고', `완성된 컬러 계획재 코일 · 사양을 소재 구매구분으로 묶음 · ${M0} 진도`, '단위: 톤',
      `<div class="scroll"><table class="t big"><thead><tr><th class="l" rowspan="2">소재</th><th rowspan="2">사양</th><th rowspan="2" title="완성된 컬러 계획재 제품 재고(위 소재 재고와 다름)">제품 재고</th><th rowspan="2" title="사양 탭 새 기준 적정 재고(안전재고 + 한 번 생산량 ÷ 2)를 소재별로 더한 값">적정 재고</th><th colspan="2">${M0} 생산</th><th colspan="2">${M0} 출하</th><th rowspan="2">${M0}말 예상</th></tr>
      <tr><th>실적</th><th title="사양 탭 새 기준으로 이번 달 남은 생산">남은 생산</th><th>실적</th><th>남은 예상</th></tr></thead><tbody>${rows}${tot}</tbody></table></div>
      <p class="small">제품 재고 = 컬러 공정을 마친 계획재 코일. 위 표 소재 재고는 아직 생산에 안 들어간 원소재. 수입 FH · 서림 GI = TF 구매 Guide 구매구분, P-FH(도금 자가재 AZ·MAC) · P-GI(포스코 GI) = 구매구분 미표기 사양의 적용소재</p>`);
  }



  function specs() {
    const S = O.specs, R = O.rows;
    const has = (r) => (flt === 'all' ? true : flt === 'risk' ? (r.flags || []).some((f) => f === 'short' || f === 'low' || f === 'shortNext' || f === 'behind') : (r.flags || []).includes(flt));
    const key = { end: (r) => (r.end ? r.end[0] - S[r.i].safe : 0), stock: (r) => -r.stock, cover: (r) => (r.cover == null ? 1e9 : r.cover) }[sortK];
    const list = R.filter(has).sort((a, b) => key(a) - key(b));
    const cnt = (f) => (f === 'all' ? R.length : f === 'risk' ? R.filter((r) => (r.flags || []).some((x) => ['short', 'low', 'shortNext', 'behind'].includes(x))).length : (O.flags[f] || 0));
    const seg = [['risk', '조치 필요'], ...ORDER.map((f) => [f, FLAG[f][0]]), ['all', '전체']].map(([f, l]) => `<button type="button" data-f="${f}" aria-pressed="${f === flt}">${l} <small>${cnt(f)}</small></button>`).join('');
    const rows = list.map((r) => {
      const s = S[r.i];
      const fl = (r.flags || []).map((f) => `<span class="tag ${FLAG[f][1]}">${FLAG[f][0]}</span>`).join(' ');
      const e = r.end || [];
      const ec = (v) => (v < 0 ? 'bad' : v < s.safe ? 'warn' : '');
      return `<tr><td class="l nm">${esc(s.product)}</td><td class="l">${esc(s.spec)}</td><td class="l">${esc(s.mat)}</td><td class="l">${esc(s.owner)}</td>
        <td><b>${n1(r.stock)}</b></td><td>${n1(s.safe)} / ${n1(s.target)}</td><td>${n1(r.prodM)}<small class="muted ps-b">${n1(r.planDue)} / ${n1(r.planM)}</small></td><td>${n1(r.shipM)}<small class="muted ps-b">${n1(r.fcM)}</small></td>
        <td class="${ec(e[0])}"><b>${n1(e[0])}</b></td><td class="${ec(e[1])}">${n1(e[1])}</td><td class="${ec(e[2])}">${n1(e[2])}</td><td>${r.cover == null ? '-' : n0(r.cover)}</td><td class="l">${fl}</td></tr>`;
    }).join('') || '<tr><td colspan="13" class="muted">해당 사양 없음</td></tr>';
    const m1 = O.months.indexOf(O.month);
    return card('ps-spec', '사양별 진도·예측', '위험 사양 우선 표시 · 정렬 기준: 월말 예상(안전재고 대비) / 재고 / 커버 일수', '단위: 톤',
      `<div class="seg" id="ps-f">${seg}</div><div class="seg" id="ps-s" style="margin-top:8px">${[['end', '월말 예상 낮은 순'], ['cover', '커버 일수 짧은 순'], ['stock', '재고 많은 순']].map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${k === sortK}">${l}</button>`).join('')}</div>
      <div class="scroll" style="margin-top:12px"><table class="t"><thead><tr><th class="l">품명</th><th class="l">사양</th><th class="l">소재</th><th class="l">담당</th><th>재고<br><small>현재</small></th><th>안전 / 목표</th><th>${mon(O.month)} 생산 <small>실적 / 일정 / 월계획</small></th><th>${mon(O.month)} 출하 <small>실적 / 예측</small></th>
      <th>${mon(O.months[m1])}말</th><th>${mon(O.months[m1 + 1] || '')}말</th><th>${mon(O.months[m1 + 2] || '')}말</th><th>커버 <small>일</small></th><th class="l">판정</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small">커버 일수 = 현재 재고 ÷ (이번 달 판매 예측 ÷ 30). 일정 = 운영안 생산 배치를 월 전체에 펼친 날짜로 오늘까지 만들었어야 할 양(통합 계획과 같은 규칙).</p>`);
  }

  function basis() {
    const T = O.tot;
    const sh = Object.entries(O.shipHist).map(([m, v]) => `${mon(m)} ${n0(v)}t`).join(' · '), pr = Object.entries(O.prodHist).map(([m, v]) => `${mon(m)} ${n0(v)}t`).join(' · ');
    return card('ps-basis', '산출 기준 및 유의사항', '', '', `<ul class="small" style="line-height:1.8;margin:0;padding-left:20px">
      <li><b>대상</b> 계획재 운영안(TF) 사양 중 계획재로 정한 ${O.n}개 사양(컬러건재판매그룹, 수입 F/H·서림 GI 소재). 사양 = '두께 폭 상도색상': 운영안 '제품재고' 시트 정의 그대로(품명 무관). 생산 실적은 실측 두께라 ±0.03mm 안에서 가장 가까운 사양으로 봄.</li>
      <li><b>운영안 시작 재고</b> 운영안의 '9월말 재고' ${n0(T.stock0R15)}t 는 실제로는 <b>9/14 기준</b> 재고 목록(코일별 재고일수가 MES 8월말보다 14일 많고 9월말보다 16일 적음). MES 9월말 같은 정의 재고는 <b>${n0(T.stock0Mes)}t</b>(+${n0(T.stock0Mes - T.stock0R15)}t): 이 화면은 MES ${+String(O.stockMonth).slice(4)}월말(최근 월말 재고)에서 시작.</li>
      <li><b>현재 재고</b> MES ${+String(O.stockMonth).slice(4)}월말 재고 + 이후 생산 − 이후 출하(출하 코일번호를 재고·생산 코일과 이어 사양 판정, 판매·이송 모두). 다음 월말 재고 수신 시 해당 값으로 보정.</li>
      <li><b>판매 진도</b> 계획재 출하는 월말에 집중: 최근 3개월(${O.paceFrom.map(mon).join('·')}) 같은 사양 출하 기준 ${md(O.asOf)}까지 통상 월 출하량의 <b>${Math.round(O.pace * 100)}%</b>가 출하됨. 일수 비례로 판정할 때 생기는 과소 판정을 보정.</li>
      <li><b>최근 실적</b> 출하 ${sh} / 생산 ${pr} (같은 ${O.n}개 사양). MES 출하 기록이 속보보다 늦게 반영되는 날이 있어 이번 주 출하는 과소 집계될 수 있음.</li>
      <li><b>판정</b> 월말 결품 예상 = 예상 &lt; 0 · 안전재고 미만 = 0 ≤ 예상 &lt; 안전재고 · 생산 일정 지연 = 일정 대비 30%·5t 이상 부족 · 목표 2배 초과 = 예상 &gt; 목표×2(차이 10t 이상) · 판매 예측 초과 = 출하가 통상 진도의 1.5배+5t 초과(10일 이후).</li></ul>`);
  }

  /* 12/9 사용자 '기존 양식대로 재고 수준 · 월별 생산량 · 소재 재고 수준 두고 사양 탭 추가 · 안전재고 · 재고일수 기준은 백테스트로':
     자료 = O.pat(cglplan/planstock.py pattern, 기준 = data/plan_specs/backtest_1209.json) — ① 관리 기준(백테스트) ② 사양별 생산 판단 ③ 소재 발주 요약 */
  const PACT = (a) => (a === '생산 필요' ? 'bad' : /월 생산$/.test(a) ? 'warn' : a === '재고 과다' ? 'info' : '');
  const TIDY = ['전환 검토', '출하 중단', '출하 없음'];
  let pf = 'all', fT = '', fW = ''; const so9 = new Set();   // 12/9 사용자 '사양표에 두께 폭 필터'
  const rows9 = () => O.pat.specs.map((x, i) => { const a = String(O.specs[i].spec || '').split(' '); return { ...x, i, s: { ...O.specs[i], thk: +a[0], wdt: +a[1], color: a[2] || '' } }; });
  const live = (x) => !TIDY.includes(x.act);
  function head9() {
    const L = rows9(), A = L.filter(live), sm = (a, k) => a.reduce((q, x) => q + (+x[k] || 0), 0);
    const now = L.filter((x) => x.act === '생산 필요').length, ords = {};
    L.forEach((x) => { const o = x.orderNext; if (o) { const k = `${o.o1}|${o.kind}`; (ords[k] = ords[k] || { o1: o.o1, kind: o.kind, n: 0, t: 0 }).n++; ords[k].t += o.t; } });
    const o1 = Object.values(ords).sort((a, b) => a.o1.localeCompare(b.o1))[0];
    const stock = sm(L, 'stock'), tgt = sm(A, 'tgt'), mx = sm(A, 'max');
    return `<section class="card ps9-k"><div><small>계획재 재고</small><b>${n0(stock)}t</b></div><div><small>적정 재고</small><b>${n0(tgt)}t</b><em class="${stock > mx ? 'neg' : ''}">${stock > tgt ? '+' : ''}${n0(stock - tgt)}t</em></div><div><small>최대 재고</small><b>${n0(mx)}t</b></div>`
      + `<div><small>지금 생산 필요</small><b class="${now ? 'neg' : ''}">${now}사양</b></div><div><small>다음 소재 발주 기한</small><b>${o1 ? `${md(o1.o1)} ${esc(o1.kind)}` : '-'}</b>${o1 ? `<em>${o1.n}사양 · ${n0(o1.t)}t</em>` : ''}</div></section>`;
  }
  /* 12/9 사용자 '밑에 설명을 위 표처럼 직관적이게': 계산식 표 — 칸마다 계산과 실제 사양 숫자(상시 · 비정기 출하 가장 많이 나가는 사양 하나씩, 지금 자료로 계산) */
  function calc9(L, B) {
    const one = (k) => L.filter((x) => x.kind === k && x.day > 0.05).sort((a, b) => b.day - a.day)[0];
    const E = [one('상시 출하'), one('비정기 출하')].filter(Boolean);
    const v = E.map((x) => { const r = B.rule[x.kind], d = x.day, ss = d * r.ssDays, rop = ss + d * B.lead;
      return { x, r, d, ss, rop, mx: ss + d * r.cycle, lot: d * r.cycle, tg: ss + d * r.cycle / 2, cov: x.stock / d }; });
    const R = [
      ['일평균 출하', '최근 3달 출하 ÷ 91일', (q) => `${n0(q.d * 91)} ÷ 91 = <b>${n1(q.d)}t</b>`],
      ['안전재고', '일평균 출하 × 안전재고 일수', (q) => `${n1(q.d)} × ${q.r.ssDays}일 = <b>${n0(q.ss)}t</b>`],
      ['한 번 생산량', '일평균 출하 × 생산 주기', (q) => `${n1(q.d)} × ${q.r.cycle}일 = <b>${n0(q.lot)}t</b>`],
      ['지금 재고', O.stockSrc === 'today' ? `MES 오늘 제품 재고(${md(O.asOf)})` : `MES ${+String(O.stockMonth).slice(4)}월말 재고 + ${md(addD(O.stockMonth.slice(0, 4) + '-' + O.stockMonth.slice(4) + '-28', 4).slice(0, 8) + '01')}~${md(O.asOf)} 생산 − 출하`, (q) => `<b>${n0(q.x.stock)}t</b>`],
      ['재고일수', '지금 재고 ÷ 일평균 출하', (q) => `${n0(q.x.stock)} ÷ ${n1(q.d)} = <b>${n0(q.cov)}일</b>`],
      ['판정', '재고가 안전재고에 닿는 날 = 생산 필요일(소재 발주는 그날에서 거꾸로 셈)', (q) => (q.x.need ? `<b>${md(q.x.need)}</b> 생산` : '두 달 안 생산 없음')],
    ];
    return `<h3 class="ps9-h3">계산식 <small>예: 각 출하 유형에서 가장 많이 나가는 사양</small></h3><div class="scroll"><table class="t ps9-t ps9-c"><thead><tr><th class="l">항목</th><th class="l">계산</th>${v.map((q) => `<th class="l">${esc(q.x.kind)}<small class="ps-b">${esc(q.x.s.spec)}</small></th>`).join('')}</tr></thead><tbody>`
      + R.map(([k, f, g]) => `<tr><td class="l"><b>${k}</b></td><td class="l">${f}</td>${v.map((q) => `<td class="l">${g(q)}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>';
  }
  function rule9() {
    const B = O.pat.bt; if (!B) return ''; B.lead = B.lead || O.pat.lead || 7;
    const L = rows9().filter(live), R = B.rule, T = B.total;
    const row = (k) => { const r = R[k], a = L.filter((x) => x.kind === k), d = a.reduce((q, x) => q + x.day, 0);
      return `<tr><td class="l" title="${k === '상시 출하' ? '거의 매주 나감(출하 있는 주 간격 1.32주 미만)' : '몇 주에 한 번 묶음으로 나감'}"><b>${k}</b></td><td>${a.length}</td><td>${n0(d * 30.4)}</td>`
        + `<td><b>${r.ssDays}일</b></td><td><b>${r.cycle}일</b><small class="muted ps-b">월 ${n1(30.4 / r.cycle)}회</small></td></tr>`; };
    return card('ps9-rule', '계획재 관리 기준', `출하 유형별 · ${md(B.train[0])}~${md(B.train[1])} 실적으로 고르고 ${md(B.test[0])}~${md(B.test[1])} 실적으로 검증`, '',
      `<div class="ps9-two"><div><div class="scroll"><table class="t ps9-t"><thead><tr><th class="l">출하 유형</th><th>사양</th><th>월 출하<br><small>최근 3달, t</small></th><th title="이만큼은 늘 들고 감">안전재고</th><th title="한 번 생산할 때 며칠치를 만드나 = 며칠에 한 번 생산">생산 주기</th></tr></thead><tbody>${row('상시 출하')}${row('비정기 출하')}</tbody></table></div></div></div>
      <details class="ps9-more"><summary>정한 방법(백테스트) · 계산식 보기</summary><div class="ps9-two"><div><h3 class="ps9-h3">정한 방법 <small>백테스트</small></h3><div class="scroll"><table class="t ps9-t ps9-c"><tbody>
      <tr><td class="l"><b>시험한 규칙</b></td><td class="l">재고가 안전재고에 닿는 날 입고되도록 ${B.lead}일 앞서 생산 지시 · 한 번에 생산 주기만큼(최소 ${B.minLot}t)</td></tr>
      <tr><td class="l"><b>돌려 본 자료</b></td><td class="l">사양마다 올해 실제 출하를 하루씩 그대로 넣음</td></tr>
      <tr><td class="l"><b>비교한 범위</b></td><td class="l">상시 · 비정기 출하 각각 안전재고 0~30일 × 생산 주기 7~90일</td></tr>
      <tr><td class="l"><b>고른 조건</b></td><td class="l">${md(B.train[0])}~${md(B.train[1])} 즉시 출하율 ${esc((String(B.how || '').match(/≥ ([\d.]+%)/) || [])[1] || '98.5%')} 이상 · 생산 횟수가 실제 운영(월 ${n1(B.actPerM)}회) 이하 → 그중 평균 재고가 가장 적은 일수</td></tr>
      <tr><td class="l"><b>검증</b></td><td class="l">고를 때 안 쓴 ${md(B.test[0])}~${md(B.test[1])}: 즉시 출하율 <b>${(B.total.testFill * 100).toFixed(1)}%</b>(출하 요청 때 재고로 바로 나간 비율) · 평균 재고 <b>${n0(B.total.testAvg)}t</b>(실제 운영 ${n0(B.total.actAvg)}t) · 생산 <b>월 ${n1(B.total.testPerM)}회</b></td></tr>
      ${B.full ? `<tr><td class="l"><b>같은 기간 전체</b></td><td class="l">${md(B.full.from)}~${md(B.full.to)}: 즉시 출하율 <b>${(B.full.fill * 100).toFixed(1)}%</b> · 평균 재고 <b>${n0(B.full.avg)}t</b> · 생산 월 ${B.full.perM}회. 1~3월은 일평균 출하(직전 91일) 계산용</td></tr>` : ''}
      <tr><td class="l"><b>출하 유형 나눔</b></td><td class="l">상시 출하 = 출하 있는 주 간격 1.32주 미만(거의 매주) · 비정기 출하 = 그 이상(몇 주에 한 번 묶음) — 사양마다 따로 맞추면 앞 기간에만 맞아(검증에서 떨어짐) 유형별 공통값으로</td></tr>
      </tbody></table></div></div><div>${calc9(L, B)}</div></div></details>
      `);
  }
  function list9() {
    const L = rows9(), M = O.pat.months.slice(0, 3), T0 = O.today || O.asOf, lim = (d, k) => d && d.slice(0, 7) === M[k];
    const has = { risk: (x) => x.act === '생산 필요' || (x.orderNext && x.orderNext.o1 <= addD(T0, 31)), m0: (x) => lim(x.need, 0), m1: (x) => lim(x.need, 1), m2: (x) => lim(x.need, 2), over: (x) => x.act === '재고 과다', tidy: (x) => TIDY.includes(x.act), all: () => true };
    const F = [['all', '전체'], ['risk', '조치 필요'], ['m0', `${mon(M[0])} 생산`], ['m1', `${mon(M[1])} 생산`], ['m2', `${mon(M[2])} 생산`], ['over', '재고 과다'], ['tidy', '전환 검토 · 출하 중단']];
    const seg = F.map(([f, l]) => `<button type="button" data-pf="${f}" aria-pressed="${f === pf}">${l} <small>${L.filter(has[f]).length}</small></button>`).join('');
    const KO = { '상시 출하': 0, '비정기 출하': 1 }, list = L.filter(has[pf]).filter((x) => (!fT || (+x.s.thk).toFixed(2) === fT) && (!fW || String(Math.round(x.s.wdt)) === fW)).sort((a, b) => ((KO[a.kind] ?? 2) - (KO[b.kind] ?? 2)) || String(a.s.mat).localeCompare(String(b.s.mat)) || (+b.s.thk - +a.s.thk) || (+b.s.wdt - +a.s.wdt) || String(a.s.color).localeCompare(String(b.s.color)));   // 12/9 사용자 '두께 폭 내림차순으로 각각 표기'
    const one = (x) => {
      const cov = x.cover == null ? '-' : n0(x.cover), cc = x.cover != null && x.day > 0.05 && x.stock < x.rop ? 'neg' : '';
      const o = x.orderNext, od = o ? `<b>${md(o.o1)}</b> ${esc(o.kind)}<small class="muted ps-b">${md(o.d)} 생산분 ${n0(o.t)}t</small>` : (x.prods && x.prods.length ? '<span class="muted" title="2월 말까지 생산분은 발주 기한이 이미 지남 — 기발주 · 소재 재고로">기발주분</span>' : '-');
      return `<tr><td><b>${(+x.s.thk).toFixed(2)}</b></td><td><b>${Math.round(x.s.wdt)}</b></td><td class="l">${esc(x.s.color)}<small class="muted ps-b">${esc(x.s.product)}</small></td><td>${n0(x.day * 30.4)}</td><td><b>${n0(x.stock)}</b></td><td class="${cc}">${cov}</td>`
        + `<td title="${esc(x.ssWhy)}">${n0(x.ss)}</td><td><span class="tag ${PACT(x.act)}">${esc(x.act)}</span></td><td>${x.need ? md(x.need) : '-'}</td>`
        + `${[0, 1, 2].map((k) => `<td>${(x.prodP || [])[k] ? `<b>${n0(x.prodP[k])}</b>` : '-'}</td>`).join('')}<td class="l">${od}</td><td>${x.bt == null ? '-' : `${n0(x.bt * 100)}%`}</td></tr>`;
    };
    const sumR = (a, lab, cls, at = '') => { const S = (f) => a.reduce((q, x) => q + (+f(x) || 0), 0);   // 12/9 사용자 '표 밑엔 합계 · 사양표에도'
      return `<tr class="${cls}"${at}><td class="l" colspan="3"><b>${lab}</b><small class="muted ps-b">${a.length}사양</small></td><td>${n0(S((x) => x.day) * 30.4)}</td><td><b>${n0(S((x) => x.stock))}</b></td><td>${S((x) => x.day) > 0.05 ? n0(S((x) => x.stock) / S((x) => x.day)) : '-'}</td><td>${n0(S((x) => x.ss))}</td><td></td><td></td>${[0, 1, 2].map((k) => `<td><b>${n0(S((x) => (x.prodP || [])[k]))}</b></td>`).join('')}<td></td><td></td></tr>`; };
    const groups = []; list.forEach((x) => { const gk = `${x.kind} · ${x.s.mat}`; let G = groups[groups.length - 1]; if (!G || G.k !== gk) groups.push(G = { k: gk, x, a: [] }); G.a.push(x); });
    const fold = false;   /* 12/10 사용자 '사양별 생산 판단은 항시 펼치기' — 길이 규칙보다 우선 */   /* 12/10 검수 길이(사양 탭 7.7장): 필터 없을 땐 묶음 접고 계 줄만 — 묶음 머리를 누르면 펼침 */
    const tr = groups.map((G) => { const op = !fold || so9.has(G.k), nNeed = G.a.filter((x) => x.act === '생산 필요').length, at = ` data-g="${esc(G.k)}"`;
      if (!op) return sumR(G.a, `▸ ${esc(G.x.kind)} ${esc(G.x.s.mat)}${nNeed ? ` <span class="neg">생산 필요 ${nNeed}</span>` : ''}`, 'ps9-sub ps9-gx', at);   /* 12/10 접힘 = 계 줄 하나(누르면 펼침) */
      return `<tr class="ps9-gh${fold ? ' ps9-gx' : ''}"${at}><td colspan="15" style="text-align:center !important">${fold ? '▾ ' : ''}${esc(G.x.kind)} <span>${esc(G.x.s.mat)} · ${G.a.length}사양${nNeed ? ` · 생산 필요 ${nNeed}` : ''}</span></td></tr>` + G.a.map(one).join('') + sumR(G.a, `${esc(G.x.kind)} ${esc(G.x.s.mat)} 계`, 'ps9-sub'); }).join('')
      + (list.length ? sumR(list, '합계', 'ps9-tot') : '<tr><td colspan="15" class="muted">해당 사양 없음</td></tr>');
    return card('ps9-list', '사양별 생산 판단', `출하 유형 → 소재별 · 지금 재고와 ${mon(M[2])} 말까지 예상 출하로 생산 필요일 · 소재 발주 기한`, '단위: 톤',
      `<div class="seg" id="ps9-f">${seg}</div><div class="ps9-tw"><label>두께 <select id="ps9-ft"><option value="">전체</option>${[...new Set(L.map((x) => (+x.s.thk).toFixed(2)))].sort((a, b) => b - a).map((v) => `<option${v === fT ? ' selected' : ''}>${v}</option>`).join('')}</select></label><label>폭 <select id="ps9-fw"><option value="">전체</option>${[...new Set(L.filter((x) => !fT || (+x.s.thk).toFixed(2) === fT).map((x) => String(Math.round(x.s.wdt))))].sort((a, b) => b - a).map((v) => `<option${v === fW ? ' selected' : ''}>${v}</option>`).join('')}</select></label>${fT || fW ? '<button type="button" id="ps9-fx">필터 지우기</button>' : ''}<span>${list.length}사양</span></div><div class="scroll" style="margin-top:10px"><table class="t ps9-t ps9-l"><thead><tr><th rowspan="2">두께</th><th rowspan="2">폭</th><th class="l" rowspan="2">색상<br><small>품명</small></th><th rowspan="2" title="최근 3달 출하 ÷ 91일 × 30.4(12/9 사용자 '일평균 말고 월평균 출하')">월평균<br>출하</th><th rowspan="2">지금<br>재고</th><th rowspan="2">재고<br>일수</th><th rowspan="2">안전<br>재고</th><th rowspan="2">판정</th><th rowspan="2">생산<br>필요일</th><th colspan="3">생산 필요량</th><th class="l" rowspan="2">다음 소재<br>발주 기한</th><th rowspan="2" title="9/1~12/8 검증 즉시 출하율(출하 요청 때 재고로 바로 나간 비율)">검증</th></tr>
      <tr>${M.map((m) => `<th>${mon(m)}</th>`).join('')}</tr></thead><tbody>${tr}</tbody></table></div>`);
  }
  function order9() {
    const L = rows9(), by = {};
    L.forEach((x) => (x.prods || []).forEach((p) => { if (p.late) return; const k = `${p.o1}|${p.kind}`; const b = (by[k] = by[k] || { o0: p.o0, o1: p.o1, kind: p.kind, arr: p.arr, t: 0, n: new Set(), prodM: {} }); b.t += p.t; b.n.add(x.i); b.prodM[p.d.slice(0, 7)] = (b.prodM[p.d.slice(0, 7)] || 0) + p.t; }));
    const R = Object.values(by).sort((a, b) => a.o1.localeCompare(b.o1));
    const late = L.reduce((q, x) => q + (x.prods || []).filter((p) => p.late).reduce((a, p) => a + p.t, 0), 0);
    return card('ps9-ord', '사양별 소재 발주 기한', `${mon(O.pat.months[O.pat.months.length - 1])} 말까지 생산 필요량 중 발주 기한이 남은 것 · 기한 순`, '단위: 톤(제품)',
      `<div class="scroll"><table class="t ps9-t"><thead><tr><th>발주 기한</th><th>소재</th><th>발주 창구</th><th>입고</th><th>사양</th><th>생산 필요량</th><th class="l">생산 달</th></tr></thead><tbody>`
      + (R.map((b, j) => `<tr${b.o1 > addD(O.today || O.asOf, 45) ? ' class="ps9-later" hidden' : ''}><td><b>${md(b.o1)}</b></td><td>${esc(b.kind)}</td><td>${md(b.o0)}~${md(b.o1)}</td><td>${md(b.arr)}</td><td>${b.n.size}</td><td><b>${n0(b.t)}</b></td><td class="l">${Object.entries(b.prodM).map(([m, t]) => `${mon(m)} ${n0(t)}t`).join(' · ')}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">기한 남은 발주 없음</td></tr>')
      + (R.some((b) => b.o1 > addD(O.today || O.asOf, 45)) ? `<tr class="ps9-lx"><td colspan="7" style="cursor:pointer;color:var(--accent,#1f5fa8);font-weight:700">▸ 45일 뒤 기한 ${R.filter((b) => b.o1 > addD(O.today || O.asOf, 45)).length}개 펴기</td></tr>` : '')
      + `<tr class="ps9-tot"><td><b>합계</b></td><td></td><td></td><td></td><td>${new Set(R.flatMap((b) => [...b.n])).size}</td><td><b>${n0(R.reduce((q, b) => q + b.t, 0))}</b></td><td></td></tr>`
      + `</tbody></table></div><p class="small">${mon(O.pat.months[O.pat.months.length - 1])} 말까지 생산 필요량 중 발주 기한이 이미 지난 ${n0(late)}t는 기발주분 · 소재 재고로 대야 함(기존 소재 발주 현황과 대조).</p>`);
  }

  const specDiv = () => specs().replace(/^<section class="card" id="ps-spec">/, '<div id="ps-spec">').replace(/<\/section>$/, '</div>');
  /* 12/9 사용자 '계획재 내부에서 세부 탭 — 기존 양식대로 재고 수준 · 월별 생산량 · 소재 재고 수준 두고 사양 탭 추가' */
  let pt = 'stock';
  try { pt = sessionStorage.getItem('ps-tab') || 'stock'; } catch (e) { /* 무시 */ }
  const PT = [['stock', '재고 수준'], ['prod', '월별 생산량'], ['mat', '소재 재고 수준'], ['share', '계획재 비율'], ['spec', '사양']];
  function render() {
    const tabs = `<nav class="ps-tabs" role="tablist" aria-label="계획재">${PT.map(([k, l]) => `<button type="button" role="tab" data-pt="${k}" aria-selected="${k === pt}">${l}</button>`).join('')}</nav>`;
    const P9 = O.pat && O.pat.specs;
    $('ca-main').innerHTML = tabs
      + `<div data-pp="stock">${trend()}${matStockCard()}${mixCard()}</div>`
      + `<div data-pp="prod">${months()}<section class="card" id="ps-cal"><button type="button" class="xbtn noprint" id="ps-calx" title="사양(세로) × 날짜(가로) 표로 받기 — 달마다 생산 일정 · 생산 목록 · 소재 발주 · 입고">⤓ 엑셀</button><h2>계획재 캘린더 <small>사양별 생산 일정과 소재 발주(업체·수량·기한) · 날짜 선택 시 상세</small><span class="unit">단위: 톤</span></h2><div id="ps-calbox"></div></section></div>`
      + `<div data-pp="mat">${matCard()}${byMat()}</div>`
      + `<div data-pp="share">${shareCard()}</div>`
      + `<div data-pp="spec">${P9 ? rule9() + list9() + order9() : '<section class="card"><p class="muted">사양 판단 자료가 없습니다(다음 포털 갱신 때 생성)</p></section>'}</div>`;
    const bx = $('ps-basis-box'); if (bx) bx.innerHTML = basis().replace(/^<section[^>]*>/, '').replace(/<\/section>$/, '').replace(/<h2>[^]*?<\/h2>/, '<h3 class="ref-h">계산 기준</h3>');
    $('ca-meta').innerHTML = `<span><b>실적</b>${UI.fmtDate(O.asOf)}까지</span><span><b>시작 재고</b>${+O.stockMonth.slice(4)}월 말</span><span><b>기준</b>계획재 사양 ${O.n}개 사양</span><span><b>계산</b>${UI.fmtDateTime(O.built)}</span>`;
    show(); calInit();
    UI.reveal($('ca-main')); UI.count($('ca-main')); bindTip($('ca-main'));
    wire();
  }
  function show() {
    document.querySelectorAll('#ca-main [data-pp]').forEach((d) => { d.hidden = d.dataset.pp !== pt; });
    document.querySelectorAll('.ps-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pt === pt)));
  }
  function wire() {
    const cx = $('ps-calx'); if (cx) cx.onclick = () => calXlsx(cx);
    document.querySelectorAll('.ps-tabs button').forEach((b) => { b.onclick = () => { pt = b.dataset.pt; try { sessionStorage.setItem('ps-tab', pt); } catch (e) { /* 무시 */ } show(); }; });
    document.querySelectorAll('#ps-share tr.ps-srow').forEach((t) => { t.onclick = () => { const d = $(t.dataset.x); d.hidden = !d.hidden; t.lastElementChild.textContent = d.hidden ? '▸ 보기' : '▾ 접기'; t.classList.toggle('on', !d.hidden); }; });
    document.querySelectorAll('#ps9-ord tr.ps9-lx').forEach((t) => { t.onclick = () => { const h = !document.querySelector('#ps9-ord tr.ps9-later').hidden; document.querySelectorAll('#ps9-ord tr.ps9-later').forEach((x) => { x.hidden = h; }); t.cells[0].textContent = h ? t.cells[0].textContent.replace('▾', '▸').replace('접기', '펴기') : t.cells[0].textContent.replace('▸', '▾').replace('펴기', '접기'); }; });
    document.querySelectorAll('#ps9-f button').forEach((b) => { b.onclick = () => { pf = b.dataset.pf; $('ps9-list').outerHTML = list9(); wire(); }; });
    document.querySelectorAll('#ps9-list tr.ps9-gx').forEach((t) => { t.style.cursor = 'pointer'; t.onclick = () => { const k = t.dataset.g; so9.has(k) ? so9.delete(k) : so9.add(k); $('ps9-list').outerHTML = list9(); wire(); }; });
    const re9 = () => { $('ps9-list').outerHTML = list9(); wire(); };
    if ($('ps9-ft')) $('ps9-ft').onchange = (e) => { fT = e.target.value; fW = ''; re9(); };
    if ($('ps9-fw')) $('ps9-fw').onchange = (e) => { fW = e.target.value; re9(); };
    if ($('ps9-fx')) $('ps9-fx').onclick = () => { fT = ''; fW = ''; re9(); };
  }
  let env = null, MO = null;
  const envReady = GP.latest('planstock.enc.json');
  async function unlock(pw) {
    if (!env) env = await envReady;
    if (pw) { $('ca-lockbox').hidden = true; $('ca-skel').hidden = false; }
    try { O = await GP.decryptJSON(env, pw); if (O && O.tot) { O.tot.targetSpec = O.tot.target; O.tot.target = O.tot.tgtN || PS_TARGET;   /* 12/9: 목표 = 새 기준 적정 재고 합(사양 탭) */ } try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      try { const me = await GP.latest('mat_order.enc.json'); MO = me ? await GP.decryptJSON(me, pw) : null; } catch (e) { MO = null; }   // 발주 마감 지남(공통 기준)
      await UI.ready(); render(); }
    catch (e) { console.error(e); $('ca-lockbox').hidden = false; $('ca-skel').hidden = true; $('ca-form').hidden = false; $('ca-msg').textContent = pw ? '암호가 맞지 않습니다' : ''; }
  }
  $('ca-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('ca-pw').value); });
  envReady.then((e) => { if (!e) throw new Error();
    env = e; let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ }
    if (s) unlock(s); else $('ca-form').hidden = false;
  }).catch(() => { $('ca-msg').textContent = '자료를 찾을 수 없습니다'; });
})();
