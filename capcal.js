/* 부서별 생산량 캘린더(12/16 사용자 '캘린더형식 부서별 생산량 관리 사진 그대로 · 계약번호 넣으면 며칠치가 깔리나 · 1일이나 2일부터 깔면 총 며칠치 ·
   창이 하나 더 떠서 바로바로 · 라인 · 주문서 옮기면 바로 · 월차 · 생산량 숫자 수정 · 엑셀').
   자료 = 생산 가능일 계산(capcalc.js shareCal)이 넘긴 라인별 작업 순서(계약 · 부서 · 톤 · 전환 휴지 분 · 생산 분) + MES 컬러 실적(라인 · 날 · 부서).
   깔기: 라인마다 시작일 07시부터 순서대로 전환 휴지 → 생산을 이어 붙이고, 하루 = 24시간 − 손으로 넣은 휴지(라인마다 '휴지(시간)' 줄, 가동계획과 연동 안 함). 날을 넘는 작업은 생산 분 비율로 톤을 나눔.
   손으로 고친 숫자는 이 브라우저에 저장(주황 테두리) — 계산 값보다 우선 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const LET = { '1CCL': 'X', '2CCL': 'Y', '3CCL': 'Z', '4CCL': 'W' };
  const ORDER = { '1CCL': ['컬러건재', '컬러건재수출', '컬러가전'], '2CCL': ['컬러건재', '컬러가전', '컬러건재수출'], '3CCL': ['컬러건재', '컬러가전', '컬러건재수출'], '4CCL': ['컬러건재', '컬러가전', '컬러건재수출'] };   // 사진 줄 순서 그대로
  const LINES = ['1CCL', '2CCL', '3CCL', '4CCL'];
  const WD = '일월화수목금토';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR');
  const sg = (v) => { const r = Math.round(v); return r > 0 ? '+' + n0(r) : r < 0 ? '△' + n0(-r) : '0'; };
  const addD = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const wd = (d) => new Date(d + 'T00:00:00Z').getUTCDay();
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const kstToday = () => new Date(Date.now() + 9 * 3600e3 - 7 * 3600e3).toISOString().slice(0, 10);   // 작업일(07시 시작)
  // 12/16 사용자 '새로 창 띄우면 저장도 안 했는데 이전 숫자가 뜨노': 고친 숫자 · 메모 · 시작일은 이 창에서만(창 닫으면 사라짐) — 남기려면 [저장] · 늘 쓰는 값은 [기본 틀로 저장]
  const SS = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem(k) || 'null'); sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } return null; };
  try { ['cgl-capcal-edit', 'cgl-capcal-lstart', 'cgl-capcal-memo', 'cgl-capcal-start'].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* 예전 판이 남긴 값 지움 */ }
  const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } return null; };

  let D = LS('cgl-capcal-data');
  let START = SS('cgl-capcal-start') || kstToday();
  let LST = SS('cgl-capcal-lstart') || {};          // 라인별 시작일(비우면 위 시작일)
  let ED = SS('cgl-capcal-edit') || {};             // 손으로 고친 숫자: 칸 키 → 값
  $('cl-start').value = START;

  // ───── 깔기: 라인 → { days: {날: {부서: 톤}}, end, frac, t }
  function lay(l) {
    const jobs = (D && D.lines && D.lines[l]) || [], st = LST[l] || START;
    const out = { days: {}, start: st, end: null, frac: 0, t: 0, n: jobs.length };
    if (!jobs.length) return out;
    let day = st, used = 0, guard = 0;
    const cap = (d) => Math.max(0, 1440 - dn(l, d));   // 12/16 사용자 '순수하게 까는 것만 · 휴지는 우리가 수동으로 · 가동계획과 연동 아님': 하루 24시간 − 손으로 넣은 휴지
    const eat = (min, cls, tpm) => {
      while (min > 1e-9 && guard++ < 100000) {
        const av = cap(day) - used;
        if (av <= 1e-9) { day = addD(day, 1); used = 0; continue; }
        const k = Math.min(av, min);
        if (cls) { const x = out.days[day] || (out.days[day] = {}); x[cls] = (x[cls] || 0) + k * tpm; out.end = day; }
        used += k; min -= k;
      }
    };
    jobs.forEach((j) => {
      out.run = (out.run || 0) + (j.run || 0); out.dm = (out.dm || 0) + (j.dm || 0);
      eat(j.dm || 0, null, 0);
      if (!(j.run > 0)) { const x = out.days[day] || (out.days[day] = {}); x[j.cls] = (x[j.cls] || 0) + j.t; out.end = day; }
      else eat(j.run, j.cls, j.t / j.run);
      out.t += j.t;
    });
    const nd = Math.round((Date.parse(out.end) - Date.parse(st)) / 864e5);
    out.frac = nd + (cap(out.end) ? used / cap(out.end) : 1);
    return out;
  }

  // ───── 칸 값(고친 값 우선)
  const key = (...a) => a.join('|');
  // 12/16 사용자 '기본 틀 저장 — 월 계획량 등 미리 지정해 두면 새로 켤 때마다': 기본 틀(BASE, 공유 저장소) < 손으로 고친 값(ED) 순서
  let BASE = {};
  const BASE_RE = /^(m|mc|gp|h|s|t)\|/;   // 기본 틀에 들어가는 칸 = 월차계획 · 월차 누계 · 그룹 계획량 · 휴지 · S/D · Test
  const val = (k, auto) => (ED[k] != null ? ED[k] : BASE[k] != null ? BASE[k] : auto);
  // 12/16 사용자 'S/D · Test 도 추가, 시간이랑 일 선택': 정지 = 휴지 · S/D · Test 세 줄(저장은 시간, 보기 · 입력 단위는 위에서 시간/일)
  const STOPS = [['h', '휴지'], ['s', 'S/D'], ['t', 'Test']];
  let UNIT = LS('cgl-capcal-unit') || 'h';
  const sh = (k, l, d) => Math.max(0, +val(`${k}|${l}|${d}`, 0) || 0);
  const dn = (l, d) => Math.min(24, STOPS.reduce((a, [k]) => a + sh(k, l, d), 0)) * 60;   // 정지(분) = 손으로 넣은 휴지 + S/D + Test
  const uv = (hrs) => (UNIT === 'd' ? Math.round(hrs / 24 * 100) / 100 : Math.round(hrs * 10) / 10);
  const isStop = (k) => /^[hst]\|/.test(k);
  const parseStop = (txt) => { const x = String(txt).replace(/[,\s]/g, ''); if (x === '' || x === '-') return null; const m = x.match(/^(-?[\d.]+)(일|d|시간|h)?$/i); if (!m) return undefined; const n = +m[1]; const d = m[2] ? /일|d/i.test(m[2]) : UNIT === 'd'; return d ? n * 24 : n; };

  function build() {
    if (!D || !D.lines) return null;
    const L = {}; LINES.forEach((l) => { L[l] = lay(l); });
    const s0 = LINES.reduce((a, l) => (L[l].start < a ? L[l].start : a), START);
    const ym = START.slice(0, 7), mEnd = addD(addD(ym + '-01', 32).slice(0, 7) + '-01', -1);
    let last = mEnd; LINES.forEach((l) => { if (L[l].end && L[l].end > last) last = L[l].end; });
    const dates = []; for (let d = s0; d <= last && dates.length < 92; d = addD(d, 1)) dates.push(d);
    const inM = (d) => d.slice(0, 7) === ym;
    const m1 = ym + '-01';
    const cumAct = (l, c) => { let s = 0; const A = (D.act || {})[l] || {}; Object.keys(A).forEach((d) => { if (d >= m1 && d < s0) s += A[d][c] || 0; }); return s; };
    const rows = [];                                  // {kind, l, c, label, cum, cells[], ck(칸 키 함수)}
    const totP = dates.map(() => 0), totM = dates.map(() => 0); let totPc = 0, totMc = 0;
    LINES.forEach((l) => {
      const sumD = dates.map(() => 0); let sumC = 0;
      ORDER[l].forEach((c, i) => {
        const cum = val(key('c', l, c), Math.round(cumAct(l, c)));
        const cells = dates.map((d, j) => { const v = val(key('p', l, c, d), Math.round(((L[l].days[d] || {})[c]) || 0)); sumD[j] += v; return v; });
        sumC += cum;
        rows.push({ kind: 'dp', l, c, label: c, first: i === 0, cum, cells, ek: (d) => key('p', l, c, d), ekc: key('c', l, c) });
      });
      rows.push({ kind: 'sm', l, label: `${LET[l]} 요약`, cum: sumC, cells: sumD });
      const pc = val(key('mc', l), 0);
      const pl = dates.map((d) => val(key('m', l, d), 0));
      rows.push({ kind: 'pl', l, label: '월차계획', cum: pc, cells: pl, ek: (d) => key('m', l, d), ekc: key('mc', l) });
      rows.push({ kind: 'rt', l, label: '계획비', cum: sumC - pc, cells: sumD.map((v, j) => v - pl[j]) });
      STOPS.forEach(([k, nm], i) => rows.push({ kind: 'hz', st: k, last: i === STOPS.length - 1, l, label: `${nm}(${UNIT === 'd' ? '일' : '시간'})`, cum: 0, cells: dates.map((d) => sh(k, l, d)), ek: (d) => `${k}|${l}|${d}` }));   // 화면 전용(엑셀 양식에는 안 넣음)
      sumD.forEach((v, j) => { totP[j] += v; totM[j] += pl[j]; }); totPc += sumC; totMc += pc;
    });
    rows.push({ kind: 'tot', label: '실적 총 합계', cum: totPc, cells: totP });
    rows.push({ kind: 'rt', label: '계획비', cum: totPc - totMc, cells: totP.map((v, j) => v - totM[j]) });
    rows.push({ kind: 'pt', label: '계획 총 합계', cum: totMc, cells: totM });
    rows.forEach((r) => { r.per = r.cells.reduce((a, v) => a + v, 0); r.mon = r.cum + r.cells.reduce((a, v, j) => a + (inM(dates[j]) ? v : 0), 0); });
    // 오른쪽 위: 부서별 요청량 · 생산 잔여일수(시작일부터 그 부서 마지막 생산일까지)
    const REQ = { 컬러건재수출: ['컬러수출', 0, null], 컬러건재: ['컬러건재', 0, null], 컬러가전: ['컬러가전', 0, null] };
    LINES.forEach((l) => { ((D.lines || {})[l] || []).forEach((j) => { if (REQ[j.cls]) REQ[j.cls][1] += j.t; }); Object.keys(L[l].days).forEach((d) => Object.keys(L[l].days[d]).forEach((c) => { if (REQ[c] && (!REQ[c][2] || d > REQ[c][2])) REQ[c][2] = d; })); });
    // 12/16 사용자 '오른쪽 위: 그룹명 · 계획량 · 생산량 · 생산잔여일수': 계획량 = 진도율 월차(조정)(고칠 수 있음) · 생산량 = 그 달 총계(누계 실적 + 깔린 것) · 생산잔여일수 = 시작일 ~ 그 부서 마지막 생산일
    const GRP = ['컬러건재수출', '컬러건재', '컬러가전'].map((c) => {
      const z = REQ[c], days = z[2] ? Math.round((Date.parse(z[2]) - Date.parse(START)) / 864e5) + 1 : 0;
      return { c, nm: z[0], plan: val(key('gp', ym, c), ((D.cplan || {})[ym] || {})[c] || 0), prod: rows.filter((r) => r.kind === 'dp' && r.c === c).reduce((a, r) => a + r.mon, 0), days: val(key('rd', c), days), req: z[1] };
    });
    return { L, dates, ym, s0, rows, REQ, GRP, inM };
  }

  // ───── 그리기(사진 양식 그대로: 라인 · 부서 · 누계(실적) · 날짜 · 기간 계 · 월 총계)
  function cellNum(r, v) { if (r.kind === 'rt') return sg(v); if (r.kind === 'hz') return v ? String(uv(v)) : ''; if (r.kind === 'dp' && !v) return ''; return n0(v); }
  function cls(r, v) { return r.kind === 'rt' ? (Math.round(v) < 0 ? 'neg' : Math.round(v) > 0 ? 'pos' : '') : ''; }
  function render() {
    const M = build();
    if (!M) { $('cl-wrap').innerHTML = '<p class="none">생산 가능일 계산 화면에서 주문 표를 계산하면 여기에 바로 깔립니다.</p>'; $('cl-ends').innerHTML = ''; $('cl-meta').textContent = ''; return; }
    const { L, dates, ym, s0, rows, REQ, inM } = M;
    const sx = $('cl-wrap').scrollLeft, sy = window.scrollY;
    $('cl-meta').textContent = `받은 시각 ${new Date(D.at + 9 * 3600e3).toISOString().slice(11, 16)} · 기준 자료 ${D.built || '-'} · 칸을 눌러 숫자를 고치면 저장(주황 테두리)`;
    const hh = (m) => { const h = m / 60; return h >= 24 ? `${(h / 24).toFixed(1)}일` : `${h.toFixed(1)}시간`; };
    $('cl-ends').innerHTML = LINES.map((l) => { const x = L[l];
      const st = STOPS.map(([k, nm]) => [nm, dates.reduce((a, d) => a + sh(k, l, d), 0) * 60]).filter((z) => z[1] > 0);
      const tm = x.n ? `<div class="tm">생산 <b>${hh(x.run || 0)}</b> · 전환 휴지 <b>${hh(x.dm || 0)}</b>${st.map(([nm, m]) => ` · ${nm} <b>${hh(m)}</b>`).join('')} · 정지 합 <b>${hh((x.dm || 0) + st.reduce((a, z) => a + z[1], 0))}</b></div>` : (st.length ? `<div class="tm">${st.map(([nm, m]) => `${nm} <b>${hh(m)}</b>`).join(' · ')}</div>` : '');   // 12/16 사용자 '시간 · 휴지 시간도 종합적으로 위에'
      return `<div class="e"><b>${LET[l]}</b> <small style="margin:0 6px 0 2px">${l}</small>${x.n ? `<b>${n0(x.t)}t</b><small>${x.n}건</small> → 끝 <b>${md(x.end)}(${WD[wd(x.end)]})</b> <b>${(Math.round(x.frac * 10) / 10).toFixed(1)}일치</b>` : '<small style="margin:0">주문 없음</small>'}
        <span class="ls">시작 <input type="date" data-ls="${l}" value="${LST[l] || ''}" title="비우면 위 시작일(${md(START)})"></span>${tm}</div>`; }).join('');
    const cumH = `${+addD(s0, -1).slice(8, 10)}일 누계<br>(실적)`;
    const lastD = dates[dates.length - 1];
    const head = `<tr><th class="ln">라인</th><th class="dp">부서</th><th>${s0.slice(8) === '01' ? '전월까지<br>(실적)' : cumH}</th>${dates.map((d) => {
      const dd = LINES.map((l) => [l, dn(l, d), STOPS.filter(([k]) => sh(k, l, d) > 0).map(([, nm]) => nm)]).filter((z) => z[1] > 0);
      return `<th class="${wd(d) === 0 || wd(d) === 6 ? 'we' : ''}${dd.length ? ' dn' : ''}" title="${esc(dd.map((z) => `${LET[z[0]]} ${z[2].join(' · ')} ${Math.round(z[1] / 6) / 10}시간`).join('\n'))}">${d.slice(8) === '01' ? md(d) : +d.slice(8) + '일'}</th>`; }).join('')}   <!-- 12/16 사용자 '날짜 밑 휴지 글자 삭제(열이 늘어남)': 빨강 칸 + 마우스 올리면 내용 -->
      <th>${+s0.slice(8)}~${lastD.slice(0, 7) === s0.slice(0, 7) ? +lastD.slice(8) + '일' : md(lastD)}<br>계</th><th>${+ym.slice(5)}월<br>총 계</th></tr>`;
    let html = '', lastL = null;
    rows.forEach((r, i) => {
      const nxt = rows[i + 1], endBlk = r.l && (!nxt || nxt.l !== r.l);
      const ce = (k, v) => (k ? ` contenteditable="true" data-k="${esc(k)}"${ED[k] != null ? ' data-ed="1"' : ''}` : '');
      const lnCell = r.kind === 'dp' && r.first ? `<th class="ln" rowspan="3">${LET[r.l]}</th>` : r.kind === 'dp' ? '' : `<th class="ln"></th>`;
      const lab = r.kind === 'dp' ? `<th class="dp">${esc(r.label)}</th>` : `<th class="dp" style="text-align:center">${esc(r.label)}</th>`;
      html += `<tr class="${r.kind}${endBlk ? ' lst' : ''}">${lnCell}${lab}<td class="cum ${cls(r, r.cum)}${r.ekc && ED[r.ekc] != null ? ' ed' : ''}"${ce(r.ekc, r.cum)}>${cellNum(r, r.cum) || (r.kind === 'dp' || r.kind === 'hz' ? '' : '0')}</td>${r.cells.map((v, j) => {
        const k = r.ek ? r.ek(dates[j]) : null; return `<td class="${cls(r, v)}${k && ED[k] != null ? ' ed' : ''}"${ce(k, v)}>${cellNum(r, v)}</td>`; }).join('')}<td class="sum ${cls(r, r.per)}">${r.kind === 'rt' ? sg(r.per) : r.kind === 'hz' ? (r.per ? uv(r.per) + (UNIT === 'd' ? '일' : '시간') : '') : n0(r.per)}</td><td class="${cls(r, r.mon)}">${r.kind === 'rt' ? sg(r.mon) : r.kind === 'hz' ? '' : n0(r.mon)}</td></tr>`;
      lastL = r.l;
    });
    const memo = SS('cgl-capcal-memo') || '';
    const G = M.GRP, gt = (f) => G.reduce((a, g) => a + g[f], 0);
    const pc = (a, b) => (b > 0 ? (Math.round(a / b * 1000) / 10).toFixed(1) + '%' : '-');   // 12/16 사용자 '진도율 % — 계획량 대비 깐 양': 생산량(누계 실적 + 깔린 것) ÷ 계획량
    const ec = (k) => ` contenteditable="true" data-k="${k}"${ED[k] != null ? ' class="ed"' : ''}`;
    $('cl-wrap').innerHTML = `<div class="head"><div class="memo" id="cl-memo" contenteditable="true">${esc(memo)}</div>
      <table class="req"><thead><tr><th>그룹명</th><th>계획량</th><th>생산량</th><th>생산잔여일수</th><th>진도율</th></tr></thead><tbody>${G.map((g) => `<tr><th>${g.nm}</th><td${ec(key('gp', ym, g.c))}>${g.plan ? n0(g.plan) : '-'}</td><td class="n">${n0(g.prod)}</td><td${ec(key('rd', g.c))}>${g.days ? n0(g.days) + '일' : '-'}</td><td><b>${pc(g.prod, g.plan)}</b></td></tr>`).join('')}
        <tr class="t"><th>계</th><td>${n0(gt('plan'))}</td><td class="n">${n0(gt('prod'))}</td><td>${n0(Math.max(0, ...G.map((g) => g.days)))}일</td><td>${pc(gt('prod'), gt('plan'))}</td></tr></tbody></table></div>
      <table class="cal"><thead>${head}</thead><tbody>${html}</tbody></table>
      <p class="foot">하루 = 24시간 − 넣은 휴지 · S/D · Test(라인마다 세 줄, 적은 만큼 덜 깔림 · 하루 통째로는 24시간 = 1일 · '1일' · '8시간'처럼 단위를 붙여 적어도 됨 · 머리 칸 빨강) · 작업 순서 · 전환 휴지는 생산 가능일 계산 그대로 · 누계(실적) = MES 컬러 실적(${+ym.slice(5)}/1부터 시작일 전날까지) · 월차계획은 칸을 눌러 넣거나 엑셀 한 줄을 복사해 첫 칸에 붙여 넣음</p>`;
    fitWrap(); $('cl-wrap').scrollLeft = sx; window.scrollTo(0, sy);
    window.__CAL = M;
  }
  function fitWrap() { const w = $('cl-wrap'); w.style.height = Math.max(240, window.innerHeight - w.getBoundingClientRect().top - 6) + 'px'; }   // 표 칸 안에서 위아래 · 좌우로 움직이게(가로 막대가 늘 화면에)
  window.addEventListener('resize', fitWrap);

  // ───── 고치기
  $('cl-wrap').addEventListener('focusout', (e) => {
    const t = e.target;
    if (t.id === 'cl-memo') { SS('cgl-capcal-memo', t.innerText.trim()); return; }
    const k = t.dataset && t.dataset.k; if (!k) return;
    if (isStop(k)) { const h = parseStop(t.innerText); if (h === null || h === 0) delete ED[k]; else if (h !== undefined) ED[k] = Math.min(24, h); SS('cgl-capcal-edit', ED); render(); return; }
    const s = t.innerText.replace(/[,\s+일t]/g, '').replace(/^△/, '-');
    if (s === '' || s === '-') delete ED[k]; else if (!isNaN(+s)) ED[k] = +s;
    SS('cgl-capcal-edit', ED); render();
  });
  $('cl-wrap').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k) { e.preventDefault(); e.target.blur(); } });
  $('cl-wrap').addEventListener('focusin', (e) => { const t = e.target; if (t.dataset && t.dataset.k) { const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } });
  // 엑셀에서 한 줄(여러 칸)을 복사해 붙여 넣으면 오른쪽 칸으로 이어서 채움(여러 줄이면 아래 고칠 수 있는 줄로) — 월차계획 줄을 엑셀에서 통째로 옮길 때
  $('cl-wrap').addEventListener('paste', (e) => {
    const t = e.target.closest && e.target.closest('td[data-k]'); if (!t) return;
    const txt = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
    const L = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((r) => r.split('\t'));
    if (L.length === 1 && L[0].length === 1) return;   // 한 칸은 보통 붙여 넣기
    e.preventDefault();
    const col = [...t.parentNode.children].indexOf(t);
    let tr = t.parentNode, n = 0;
    L.forEach((vals, ri) => {
      if (ri) { do { tr = tr.nextElementSibling; } while (tr && !(tr.children[col] && tr.children[col].dataset.k)); }
      if (!tr) return;
      vals.forEach((v, ci) => { const c = tr.children[col + ci]; const k = c && c.dataset.k; if (!k) return; if (isStop(k)) { const h = parseStop(v); if (!h) delete ED[k]; else { ED[k] = Math.min(24, h); n++; } return; }
        const x = String(v).replace(/[,\s+]/g, '').replace(/^△/, '-');
        if (x === '' || x === '-') delete ED[k]; else if (!isNaN(+x)) { ED[k] = +x; n++; } });
    });
    SS('cgl-capcal-edit', ED); render(); $('cl-meta').textContent = `붙여 넣음 ${n}칸`;
  });
  { const u = $('cl-unit'); u.value = UNIT; u.addEventListener('change', () => { UNIT = u.value; LS('cgl-capcal-unit', UNIT); render(); }); }
  $('cl-start').addEventListener('change', (e) => { START = e.target.value || kstToday(); SS('cgl-capcal-start', START); render(); });
  $('cl-ends').addEventListener('change', (e) => { const l = e.target.dataset.ls; if (!l) return; if (e.target.value) LST[l] = e.target.value; else delete LST[l]; SS('cgl-capcal-lstart', LST); render(); });
  $('cl-reset').addEventListener('click', () => {   // 초기화 = 고친 숫자 · 메모 · 라인별 시작일 · 불러온 저장을 비우고 기본 틀만 남김(시작일은 오늘)
    if (!confirm('고친 숫자 · 메모 · 라인별 시작일을 모두 비우고 기본 틀만 남길까요?')) return;
    ED = {}; LST = {}; START = kstToday(); CURC = ''; SS('cgl-capcal-edit', ED); SS('cgl-capcal-lstart', LST); SS('cgl-capcal-memo', ''); SS('cgl-capcal-start', START);
    $('cl-start').value = START; $('cl-name').value = ''; $('cl-smsg').textContent = '초기화함(기본 틀만 남김)'; drawSaves(); render();
  });

  // ───── 받기: 생산 가능일 계산 창이 계산할 때마다
  // 받는 순서: ① 연 창(생산 가능일 계산)의 지금 값 ② 방송으로 요청 ③ 저장소(마지막 값). 계산할 때마다 방송으로 다시 받음
  try { const o = window.opener && window.opener.__capcal && window.opener.__capcal(); if (o) D = o; } catch (e) { /* 다른 창 */ }
  try { const bc = new BroadcastChannel('cgl-capcal'); bc.onmessage = (e) => { if (!e.data || e.data.req) return; D = e.data; CURC = ''; render(); }; bc.postMessage({ req: 1 }); } catch (e) { /* 방송 안 되면 저장소 이벤트로 */ }
  window.addEventListener('storage', (e) => { if (e.key === 'cgl-capcal-data') { D = LS('cgl-capcal-data'); render(); } });

  // ───── 엑셀(화면 그대로: 칸 · 색 · 숫자 서식)
  let xlsP = null;
  const needXls = () => xlsP || (xlsP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js?v=2611120206'; s.onload = () => ok(window.ExcelJS); s.onerror = no; document.head.appendChild(s); }));
  $('cl-xls').addEventListener('click', async () => {
    const M = window.__CAL; if (!M) return;
    const X = await needXls(), wb = new X.Workbook(), ws = wb.addWorksheet('부서별 생산량', { views: [{ state: 'frozen', xSplit: 3, ySplit: 9 }] });
    const { dates, ym, s0, rows } = M, nC = 3 + dates.length + 2;
    const fill = (c, argb) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }; };
    const bd = { top: { style: 'thin', color: { argb: 'FFB9C0CC' } }, left: { style: 'thin', color: { argb: 'FFB9C0CC' } }, bottom: { style: 'thin', color: { argb: 'FFB9C0CC' } }, right: { style: 'thin', color: { argb: 'FFB9C0CC' } } };
    // 머리 위: 부족 메모(노랑) · 부서별 생산 잔여일수 · 요청량
    ws.mergeCells(1, 2, 4, 3); const mc = ws.getCell(1, 2); mc.value = '부족\n' + (SS('cgl-capcal-memo') || ''); mc.alignment = { wrapText: true, vertical: 'top', horizontal: 'center' }; fill(mc, 'FFFFFF00');
    const rc = nC - 4;
    ['그룹명', '계획량', '생산량', '생산잔여일수', '진도율'].forEach((h, i) => { const c = ws.getCell(1, rc + i); c.value = h; c.font = { bold: true }; c.alignment = { horizontal: 'center', shrinkToFit: true }; c.border = bd; });
    M.GRP.concat([{ nm: '계', plan: M.GRP.reduce((a, g) => a + g.plan, 0), prod: M.GRP.reduce((a, g) => a + g.prod, 0), days: Math.max(0, ...M.GRP.map((g) => g.days)) }]).forEach((g, i) => {
      [g.nm, Math.round(g.plan), Math.round(g.prod), g.days, g.plan > 0 ? g.prod / g.plan : null].forEach((v, j) => { const c = ws.getCell(2 + i, rc + j); c.value = v; c.border = bd; c.alignment = { horizontal: 'center', shrinkToFit: true }; if (j === 1 || j === 2) c.numFmt = '#,##0'; if (j === 3) c.numFmt = '0"일"'; if (j === 4) { c.numFmt = '0.0%'; c.font = { bold: true }; } if (j === 2) fill(c, 'FF9BD27A'); if (i === 3) c.font = { bold: true }; });
    });
    ws.getCell(7, 4).value = `${+s0.slice(8)}일 잔여`;
    // 표 머리(9행)
    const H = ['라인', '부서', s0.slice(8) === '01' ? '전월까지\n(실적)' : `${+addD(s0, -1).slice(8)}일 누계\n(실적)`, ...dates.map((d) => (d.slice(8) === '01' ? md(d) : `${+d.slice(8)}일`)), `${+s0.slice(8)}~${+dates[dates.length - 1].slice(8)}일\n계`, `${+ym.slice(5)}월\n총 계`];
    const hr = ws.getRow(9); H.forEach((h, i) => { const c = hr.getCell(i + 1); c.value = h; c.font = { bold: true }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = bd; });
    hr.height = 30;
    let rn = 10, blk = null;
    rows.filter((r) => r.kind !== 'hz').forEach((r) => {
      const row = ws.getRow(rn), isRt = r.kind === 'rt';
      const vals = [r.kind === 'dp' && r.first ? LET[r.l] : '', r.label, r.cum, ...r.cells, r.per, r.mon];
      vals.forEach((v, i) => {
        const c = row.getCell(i + 1); c.value = i >= 2 ? (r.kind === 'dp' && !v && i < 3 + dates.length ? null : Math.round(v)) : v;   // 부서 줄 빈 날 · 빈 누계는 빈칸(사진 그대로)
        c.border = bd; c.alignment = { horizontal: i === 1 && r.kind === 'dp' ? 'left' : 'center', vertical: 'middle' };
        if (i >= 2) c.numFmt = isRt ? '[Blue]+#,##0;[Red]"△"#,##0;0' : '#,##0';
        if (i === 0 && r.kind !== 'tot') { /* 라인 칸(사진: 요약 · 월차 · 계획비 줄은 비어 있음) */ } else if (r.kind === 'sm') { fill(c, 'FFFFFBD0'); c.font = { bold: true }; }
        else if (r.kind === 'pl') { fill(c, i === 2 || i >= 3 + dates.length ? 'FFFFFBD0' : 'FFFFFF00'); c.font = { bold: true }; }
        else if (r.kind === 'tot') { fill(c, 'FFF8D2C0'); c.font = { bold: true }; }
        if (i === 0 && r.kind === 'tot') fill(c, 'FFF8D2C0');
        else if (isRt) c.font = { bold: true };   // 계획비: 글자 검정 · 숫자 + 파랑 / △ 빨강(숫자 서식)
        if ((i === 2 || i === 3 + dates.length) && (r.kind === 'dp')) fill(c, 'FFE6E6E6');
      });
      if (r.kind === 'dp' && r.first) blk = rn;
      if (r.kind === 'dp' && !r.first && blk && rn === blk + 2) { ws.mergeCells(blk, 1, rn, 1); ws.getCell(blk, 1).alignment = { horizontal: 'center', vertical: 'middle' }; }
      rn++;
    });
    ws.getColumn(1).width = 6; ws.getColumn(2).width = 14; ws.getColumn(3).width = 11;
    for (let i = 4; i <= nC; i++) ws.getColumn(i).width = i > 3 + dates.length ? 11 : 7;
    ws.eachRow({ includeEmpty: true }, (row) => { row.eachCell({ includeEmpty: true }, (c) => { c.font = Object.assign({}, c.font || {}, { name: '맑은 고딕', size: 10 }); }); });
    ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } };   // A4 가로 · 폭 한 장
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `부서별_생산량_캘린더_${s0}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  // ───── 저장(공유 저장소 cgl_capcalc, 분석 암호로 잠금 — 생산 가능일 계산 저장과 같은 곳, 키 앞머리 cal: 로 구분)
  const API = (window.GP && GP.SUPABASE_URL || 'https://gatcqxrzaonjsixajrwd.supabase.co') + '/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  const PW = (() => { try { return localStorage.getItem('cgl-analysis-pw') || ''; } catch (e) { return ''; } })();
  const who = () => { try { return localStorage.getItem('cgl-who') || ''; } catch (e) { return ''; } };
  let CSAVES = [], CURC = '';
  async function put(key, state, obj) {
    const env = await GP.encryptJSON(obj, PW, '부서별 생산량 캘린더');
    const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: who().slice(0, 40), skey: key, state, payload: JSON.stringify(env) }) });
    if (!r.ok) throw new Error(await r.text());
  }
  async function loadAll() {
    if (!PW || !window.GP) { $('cl-smsg').textContent = '분석 암호가 없어 저장을 못 씁니다 — 생산 가능일 계산 화면에서 먼저 여세요'; return; }
    try {
      const r = await fetch(`${API}?select=id,at,who,skey,state,payload&skey=like.cal*&order=id.desc&limit=300`, { headers: HD });
      const L = await r.json(), seen = new Set(), out = []; let base = null;
      for (const x of L) {
        if (seen.has(x.skey)) continue; seen.add(x.skey);
        if (x.state === 'delete') continue;
        let p; try { p = await GP.decryptJSON(JSON.parse(x.payload), PW); } catch (e) { continue; }
        if (x.skey === 'calbase') base = Object.assign({ at: x.at, who: x.who }, p); else out.push(Object.assign({ key: x.skey, at: x.at, who: x.who }, p));
      }
      CSAVES = out; BASE = (base && base.cells) || {};
      $('cl-base').title = base ? `기본 틀: ${Object.keys(BASE).length}칸 · ${new Date(new Date(base.at).getTime() + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')} 저장` : '기본 틀 없음';
      drawSaves(); render();
    } catch (e) { $('cl-smsg').textContent = '저장 목록을 못 불러왔습니다(네트워크)'; }
  }
  function drawSaves() {
    const sel = $('cl-load');
    sel.innerHTML = `<option value="">저장한 캘린더 ${CSAVES.length}개</option>` + CSAVES.map((x) => `<option value="${esc(x.key)}"${x.key === CURC ? ' selected' : ''}>${esc(x.name)} · ${new Date(new Date(x.at).getTime() + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')}${x.who ? ' · ' + esc(x.who) : ''}</option>`).join('');
    $('cl-del').disabled = !CURC;
  }
  $('cl-save').addEventListener('click', async () => {
    if (!D || !D.lines) { $('cl-smsg').textContent = '깔린 것이 없습니다'; return; }
    const cur = CSAVES.find((x) => x.key === CURC);
    const name = ($('cl-name').value || '').trim() || (cur && cur.name) || `캘린더 ${START}`;
    const key = cur && cur.name === name ? CURC : 'cal' + Date.now().toString(36);
    try {
      await put(key, 'save', { name, D, ED, START, LST, UNIT, memo: SS('cgl-capcal-memo') || '' });
      CURC = key; $('cl-name').value = name; $('cl-smsg').textContent = `저장함: ${name}${key === (cur && cur.key) ? '(덮어씀)' : ''}`; await loadAll();
    } catch (e) { $('cl-smsg').textContent = '저장 실패: ' + String(e.message || e).slice(0, 80); }
  });
  $('cl-load').addEventListener('change', () => {
    const x = CSAVES.find((z) => z.key === $('cl-load').value); if (!x) { CURC = ''; drawSaves(); return; }
    CURC = x.key; D = x.D; ED = x.ED || {}; START = x.START || START; LST = x.LST || {}; UNIT = x.UNIT || UNIT;
    SS('cgl-capcal-edit', ED); SS('cgl-capcal-start', START); SS('cgl-capcal-lstart', LST); LS('cgl-capcal-unit', UNIT); SS('cgl-capcal-memo', x.memo || '');
    $('cl-start').value = START; $('cl-unit').value = UNIT; $('cl-name').value = x.name;
    $('cl-smsg').textContent = `불러옴: ${x.name} — 생산 가능일 계산에서 다시 계산하면 그 결과로 바뀜`; drawSaves(); render();
  });
  $('cl-del').addEventListener('click', async () => {
    const x = CSAVES.find((z) => z.key === CURC); if (!x || !confirm(`'${x.name}' 캘린더 저장을 삭제할까요?`)) return;
    try { await put(x.key, 'delete', { name: x.name }); CURC = ''; $('cl-smsg').textContent = `삭제함: ${x.name}`; await loadAll(); } catch (e) { $('cl-smsg').textContent = '삭제 실패'; }
  });
  $('cl-base').addEventListener('click', async () => {
    const cells = {}; Object.assign(cells, BASE); Object.keys(ED).forEach((k) => { if (BASE_RE.test(k)) cells[k] = ED[k]; });
    Object.keys(cells).forEach((k) => { if (cells[k] == null || cells[k] === 0) delete cells[k]; });
    if (!confirm(`지금 월차계획 · 월차 누계 · 그룹 계획량 · 휴지 · S/D · Test ${Object.keys(cells).length}칸을 기본 틀로 저장할까요?\n(새로 열 때마다 이 값이 먼저 들어가고, 모든 사람에게 같이 보임)`)) return;
    try {
      await put('calbase', 'save', { cells });
      Object.keys(ED).forEach((k) => { if (BASE_RE.test(k)) delete ED[k]; }); SS('cgl-capcal-edit', ED);
      $('cl-smsg').textContent = `기본 틀 저장함 ${Object.keys(cells).length}칸`; await loadAll();
    } catch (e) { $('cl-smsg').textContent = '기본 틀 저장 실패: ' + String(e.message || e).slice(0, 80); }
  });

  render(); loadAll();
})();
