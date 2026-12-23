/* 가동 일정 — 엑셀 가동계획(도금가동 · 컬러가동)을 붙여 넣어 라인 · 날짜별 가동시간 · 생산량 · 표시를 한곳에 저장.
   저장 = Supabase cgl_capcalc, skey 'runcal'(암호화). 생산 일정 시뮬레이션이 이 값을 읽어 하루 가동시간으로 쓴다. */
(() => {
  const $ = (id) => document.getElementById(id), GP = window.GP, P = window.RCP;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR'), WD = '일월화수목금토', pad = (n) => String(n).padStart(2, '0');
  const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), PW_KEY = 'cgl-analysis-pw';
  const LINES = ['1CGL', '2CGL', '1CCL', '2CCL', '3CCL', '4CCL'], FAMS = ['AZ', 'AL', 'MAC', 'AL-STS'];
  const RK = (() => { const m = location.search.match(/[?&]rk=([a-z0-9]+)/); return m ? `runcal:${m[1]}` : 'runcal'; })();
  let PW = '', CAL = { d: {}, hist: [] }, DIRTY = 0, MON = '', KIND = 'cg', PREV = null, SAVED = null, CHG = new Set();
  const dim = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const wdOf = (ymd) => new Date(ymd + 'T00:00:00Z').getUTCDay();
  const key = (l, ym, d) => `${l}|${ym}-${pad(d)}`;
  const months = () => [...new Set(Object.keys(CAL.d).map((k) => k.split('|')[1].slice(0, 7)))].sort();
  const linesIn = (ym, kind) => LINES.filter((l) => (kind === 'cg') === /CGL/.test(l) && Object.keys(CAL.d).some((k) => k.startsWith(`${l}|${ym}`)));
  const log = (what) => { CAL.hist.unshift({ at: new Date().toISOString(), who: who(), what }); CAL.hist = CAL.hist.slice(0, 200); DIRTY = 1; };
  const who = () => { try { return localStorage.getItem('cgl-who') || ''; } catch (e) { return ''; } };
  const kst = (iso) => { const d = new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString(); return `${+d.slice(5, 7)}/${+d.slice(8, 10)} ${d.slice(11, 16)}`; };
  const same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

  /* ── 붙여 넣기 → 미리 보기 → 적용 */
  function read() {
    const txt = $('rc-txt').value; if (!txt.trim()) { $('rc-note').innerHTML = '<b>붙여 넣은 내용이 없습니다</b>'; return; }
    const B = P.parse(txt, TODAY);
    if (!B.length) { PREV = null; $('rc-prev').innerHTML = ''; $('rc-note').innerHTML = '<b>읽지 못함</b> · 날짜 줄(1 2 3 … 31)과 가동시간 줄을 찾지 못했습니다. 제목부터 가동시간 줄까지 같이 복사해 주세요'; return; }
    PREV = B; $('rc-note').textContent = `${B.length}개 달을 읽었습니다. 달이 맞는지 보고 적용을 누르세요`; drawPrev();
  }
  function diffOf(b) { let n = 0; Object.entries(b.lines).forEach(([l, D]) => Object.entries(D).forEach(([d, e]) => { if (!same(CAL.d[key(l, b.ym, +d)], e)) n++; })); return n; }
  function drawPrev() {
    if (!PREV) { $('rc-prev').innerHTML = ''; return; }
    const opts = (b) => { const t = new Date(TODAY + 'T00:00:00Z'), o = []; for (let k = -14; k <= 14; k++) { const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + k, 1)), ym = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`; if (dim(ym) === b.n) o.push(ym); } if (b.ym && !o.includes(b.ym)) o.push(b.ym); return o.sort(); };
    $('rc-prev').innerHTML = `<table class="pv" data-v3="off"><thead><tr><th>달</th><th>공장</th><th>라인</th><th>가동시간 계</th><th>정지</th><th>표시</th><th>바뀌는 칸</th><th></th></tr></thead><tbody>${PREV.map((b, i) => { const ls = Object.keys(b.lines), all = ls.flatMap((l) => Object.values(b.lines[l]));
      return `<tr><td><select data-pm="${i}">${opts(b).map((ym) => `<option${ym === b.ym ? ' selected' : ''}>${ym}</option>`).join('')}</select>${b.sure ? '' : `<div class="warn">${b.titleYm ? `제목은 ${b.titleYm} · 요일로 맞춤` : '요일로 맞춤'}</div>`}</td><td>${b.kind === 'cg' ? '도금' : '컬러'}</td><td>${ls.join(' · ')}</td><td>${n0(all.reduce((a, e) => a + (e.h || 0), 0))}</td><td>${all.filter((e) => e.h === 0).length}일</td><td>${all.reduce((a, e) => a + (e.m.length ? 1 : 0), 0)}일</td><td>${b.ym ? diffOf(b) : '-'}</td><td><button type="button" class="btn pri" data-ap="${i}"${b.ym ? '' : ' disabled'}>적용</button></td></tr>`; }).join('')}</tbody></table>`;
  }
  function apply(i) {
    const b = PREV[i]; if (!b || !b.ym) return; let n = 0;
    Object.entries(b.lines).forEach(([l, D]) => { Object.keys(CAL.d).filter((k) => k.startsWith(`${l}|${b.ym}`)).forEach((k) => { if (!D[+k.slice(-2)]) delete CAL.d[k]; });
      Object.entries(D).forEach(([d, e]) => { const k = key(l, b.ym, +d); if (!same(CAL.d[k], e)) { n++; CHG.add(k); } CAL.d[k] = e; }); });
    log(`${b.ym} ${b.kind === 'cg' ? '도금' : '컬러'} 가동계획 붙여 넣기 · ${Object.keys(b.lines).join(' · ')} · 바뀐 칸 ${n}`);
    MON = b.ym; KIND = b.kind; PREV.splice(i, 1); if (!PREV.length) { PREV = null; $('rc-txt').value = ''; $('rc-note').textContent = '적용했습니다. 저장을 눌러야 다른 화면에 반영됩니다'; }
    render();
  }

  /* ── 달력 */
  function cal() {
    const ms = months(), el = $('rc-cal');
    if (!ms.length) { el.innerHTML = '<div class="rc-empty">저장된 가동 일정이 없습니다. 위에 엑셀 가동계획을 붙여 넣으세요</div>'; return; }
    if (!ms.includes(MON)) MON = ms.includes(TODAY.slice(0, 7)) ? TODAY.slice(0, 7) : ms[ms.length - 1];
    if (!linesIn(MON, KIND).length) KIND = KIND === 'cg' ? 'cc' : 'cg';
    const ls = linesIn(MON, KIND), N = dim(MON), ds = [...Array(N)].map((_, i) => i + 1), we = (d) => [0, 6].includes(wdOf(`${MON}-${pad(d)}`));
    const E = (l, d) => CAL.d[key(l, MON, d)] || { h: null, t: 0, f: {}, m: [] };
    const td = (l, d, f, cls, v, tip) => `<td class="x-ed ${cls}${we(d) ? ' x-we' : ''}${CHG.has(key(l, MON, d)) ? ' x-chg' : ''}" data-l="${l}" data-d="${d}" data-f="${f}"${tip || (v && String(v).length > 3) ? ` title="${esc(tip || v)}"` : ''}><span>${esc(v)}</span></td>`;
    const body = ls.map((l) => { const cg = /CGL/.test(l), fams = cg ? FAMS.filter((f) => (l === '1CGL' ? ['AZ', 'AL'] : ['AL', 'MAC']).includes(f) || ds.some((d) => E(l, d).f[f] > 0)) : [], rows = [];
      const isT = (v) => /^test$/i.test(v), short = (v) => v.replace(/\(.*$/, '').replace(/^계획휴지$/, '휴지').replace(/^집중보수기간$/, '보수');
      rows.push(['표시', (d) => { const a2 = E(l, d).m.filter((v) => !isT(v)), m = a2.join(' '); return td(l, d, 'm', m ? (/휴지|보수|수리/.test(m) ? 'x-off' : /M\/C|S\/D/i.test(m) ? 'x-mk' : 'x-mk2') : '', a2.map(short).join(' '), m); }, '']);
      if (!cg || ds.some((d) => E(l, d).m.some(isT))) rows.push(['Test', (d) => { const on = E(l, d).m.some(isT); return td(l, d, 'T', on ? 'x-ts' : '', on ? 'T' : '', on ? 'Test' : ''); }, `${ds.filter((d) => E(l, d).m.some(isT)).length}일`]);
      fams.forEach((f) => rows.push([f === 'MAC' ? 'MACOSTA' : f, (d) => { const v = E(l, d).f[f]; return td(l, d, 'f:' + f, v > 0 ? 'f-' + f : '', ''); }, `${ds.filter((d) => E(l, d).f[f] > 0).length}일`]));
      if (l === '2CGL') rows.push(['AL-STS', (d) => { const v = E(l, d).s || ''; return td(l, d, 's', v ? 'x-sts' : '', v, v ? `AL-STS 생산(${v})` : ''); }, `${ds.filter((d) => E(l, d).s).length}일`]);
      rows.push(['가동시간', (d) => { const h = E(l, d).h; return td(l, d, 'h', h === 0 ? 'x-h0' : h != null && h < 23 ? 'x-hp' : '', h == null ? '' : String(Math.round(h * 10) / 10)); }, n0(ds.reduce((a, d) => a + (E(l, d).h || 0), 0))]);
      return rows.map(([lab, fn, sum], i) => `<tr class="${i === rows.length - 1 ? 'last' : ''}">${i === 0 ? `<th class="ln" rowspan="${rows.length}">${l}</th>` : ''}<th class="lb">${lab}</th>${ds.map(fn).join('')}<td class="x-sum">${sum}</td></tr>`).join(''); }).join('');
    el.innerHTML = `<div class="rc-top"><b>${+MON.slice(0, 4)}년 ${+MON.slice(5, 7)}월 ${KIND === 'cg' ? '도금' : '컬러'}공장 가동 일정</b><span class="sp"></span>
      <span class="rc-seg">${[['cg', '도금'], ['cc', '컬러']].map(([v, t]) => `<button type="button" data-kd="${v}" class="${KIND === v ? 'on' : ''}">${t}</button>`).join('')}</span>
      <span class="rc-seg">${ms.map((m) => `<button type="button" data-mo="${m}" class="${MON === m ? 'on' : ''}">${+m.slice(2, 4)}.${+m.slice(5, 7)}월</button>`).join('')}</span></div>
      ${ls.length ? `<div class="rc-wrap"><table class="rt" data-v3="off"><colgroup><col class="c1"><col class="c2">${'<col>'.repeat(N)}<col class="cs"></colgroup><thead><tr><th colspan="2">라인</th>${ds.map((d) => `<th class="${we(d) ? 'x-we' : ''}">${d}<u>${WD[wdOf(`${MON}-${pad(d)}`)]}</u></th>`).join('')}<th>계</th></tr></thead><tbody>${body}</tbody></table></div>` : `<div class="rc-empty">이 달 ${KIND === 'cg' ? '도금' : '컬러'} 가동 일정이 없습니다</div>`}`;
  }
  function edit(tdEl) {
    if (tdEl.querySelector('input')) return;
    const l = tdEl.dataset.l, d = +tdEl.dataset.d, f = tdEl.dataset.f, k = key(l, MON, d), e = CAL.d[k] || { h: null, t: 0, f: {}, m: [] };
    if (f === 'T') { const e2 = JSON.parse(JSON.stringify(e)), on = !e2.m.some((v) => /^test$/i.test(v)); e2.m = e2.m.filter((v) => !/^test$/i.test(v)).concat(on ? ['Test'] : []); CAL.d[k] = e2; CHG.add(k); log(`${l} ${+MON.slice(5, 7)}/${d} Test ${on ? '넣음' : '뺌'}`); render(); return; }
    if (f.startsWith('f:')) { const fm = f.slice(2), e2 = JSON.parse(JSON.stringify(e)), on = !(e2.f[fm] > 0); if (on) e2.f[fm] = 1; else delete e2.f[fm]; CAL.d[k] = e2; CHG.add(k); log(`${l} ${+MON.slice(5, 7)}/${d} ${fm === 'MAC' ? 'MACOSTA' : fm} ${on ? '넣음' : '뺌'}`); render(); return; }
    const cur = f === 's' ? (e.s || '') : f === 'm' ? e.m.filter((v) => !/^test$/i.test(v)).join(' ') : f === 'h' ? (e.h == null ? '' : e.h) : f === 't' ? (e.t || '') : (e.f[f.slice(2)] || '');
    tdEl.innerHTML = `<input value="${esc(cur)}" aria-label="${l} ${d}일">`; const inp = tdEl.firstChild; inp.focus(); inp.select();
    let done = false; const end = (ok) => { if (done) return; done = true; const v = inp.value.trim();
      if (ok && String(v) !== String(cur)) { const n = parseFloat(v.replace(/,/g, '')), e2 = JSON.parse(JSON.stringify(e));
        if (f === 's') { if (v) e2.s = v; else delete e2.s; }
        else if (f === 'm') e2.m = (v ? [v] : []).concat(e.m.filter((x) => /^test$/i.test(x)));
        else if (f === 'h') { if (v !== '' && !(n >= 0 && n <= 24)) { render(); return; } e2.h = v === '' ? null : n; }
        else if (f === 't') e2.t = n > 0 ? n : 0;
        else { const fm = f.slice(2); if (n > 0) e2.f[fm] = n; else delete e2.f[fm]; e2.t = Object.values(e2.f).reduce((a, b) => a + b, 0); }
        CAL.d[k] = e2; CHG.add(k); log(`${l} ${+MON.slice(5, 7)}/${d} ${{ m: '표시', h: '가동시간', t: '생산량', s: 'AL-STS 생산' }[f] || f.slice(2)} ${cur === '' ? '없음' : cur} → ${v === '' ? '없음' : v}`); }
      render(); };
    inp.onblur = () => end(true); inp.onkeydown = (ev) => { if (ev.key === 'Enter') end(true); else if (ev.key === 'Escape') end(false); };
  }
  function render() {
    const ms = months(), ks = Object.keys(CAL.d);
    $('rc-sub').textContent = ms.length ? `${ms[0] === ms[ms.length - 1] ? ms[0] : ms[0] + ' ~ ' + ms[ms.length - 1]} · ${LINES.filter((l) => ks.some((k) => k.startsWith(l))).join(' · ')}` : '저장된 가동 일정 없음';
    $('rc-upd').innerHTML = SAVED ? `<i></i>저장 ${kst(SAVED.at)}${SAVED.who ? ' · ' + esc(SAVED.who) : ''}` : '';
    $('rc-save').classList.toggle('dirty', !!DIRTY); $('rc-save').textContent = DIRTY ? '저장(바뀐 것 있음)' : '저장';
    const cur = TODAY.slice(0, 7), inM = (l) => ks.filter((k) => k.startsWith(`${l}|${MON || cur}`)).map((k) => CAL.d[k]);
    $('rc-kpi').innerHTML = LINES.map((l) => { const a = inM(l); if (!a.length) return ''; const off = a.filter((e) => e.h === 0).length, part = a.filter((e) => e.h > 0 && e.h < 23).length;
      return `<div class="k"><span class="kl">${l}</span><b>${n0(a.reduce((x, e) => x + (e.h || 0), 0))}<small>시간</small></b><span class="ks">정지 ${off}일 · 단축 ${part}일</span></div>`; }).join('');
    drawPrev(); cal();
    $('rc-hist').innerHTML = `<b>조정 이력</b>${CAL.hist.length ? `<ul>${CAL.hist.slice(0, 60).map((h) => `<li><span>${kst(h.at)}${h.who ? ' · ' + esc(h.who) : ''}</span>${esc(h.what)}</li>`).join('')}</ul>` : '<ul><li>없음</li></ul>'}`;
  }

  /* ── 저장 · 불러오기 */
  const API = (GP.SUPABASE_URL || 'https://gatcqxrzaonjsixajrwd.supabase.co') + '/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
  async function loadCal() {
    const r = await fetch(`${API}?select=id,at,who,payload&skey=eq.${RK}&state=eq.save&order=id.desc&limit=1`, { headers: HD }); if (!r.ok) throw new Error('불러오기 실패');
    const a = await r.json(); if (!a.length) return;
    const p = await GP.decryptJSON(JSON.parse(a[0].payload), PW); CAL = { d: p.d || {}, hist: p.hist || [] }; SAVED = { at: a[0].at, who: a[0].who };
  }
  async function save() {
    const b = $('rc-save'); b.disabled = true;
    try { const env = await GP.encryptJSON(CAL, PW, '가동 일정');
      const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: who().slice(0, 40), skey: RK, state: 'save', payload: JSON.stringify(env) }) });
      if (!r.ok) throw new Error(String(r.status)); DIRTY = 0; CHG = new Set(); SAVED = { at: new Date().toISOString(), who: who() }; $('rc-note').textContent = '저장했습니다. 생산 일정 시뮬레이션에 바로 반영됩니다';
    } catch (e) { $('rc-note').innerHTML = `<b>저장하지 못했습니다(${esc(e.message)})</b>`; }
    b.disabled = false; render();
  }
  function bind() {
    $('rc-read').onclick = read; $('rc-save').onclick = save;
    $('rc-prev').addEventListener('click', (e) => { const a = e.target.closest('[data-ap]'); if (a) apply(+a.dataset.ap); });
    $('rc-prev').addEventListener('change', (e) => { const s = e.target.closest('[data-pm]'); if (s) { PREV[+s.dataset.pm].ym = s.value; PREV[+s.dataset.pm].sure = true; drawPrev(); } });
    $('rc-cal').addEventListener('click', (e) => { const m = e.target.closest('[data-mo]'), k = e.target.closest('[data-kd]'), c = e.target.closest('td.x-ed');
      if (m) { MON = m.dataset.mo; render(); } else if (k) { KIND = k.dataset.kd; render(); } else if (c) edit(c); });
    window.addEventListener('beforeunload', (e) => { if (DIRTY) { e.preventDefault(); e.returnValue = ''; } });
  }
  async function unlock(pw) {
    try { const e1 = await GP.latest('capcalc.enc.json'); if (!e1) throw new Error('자료 없음'); await GP.decryptJSON(e1, pw); PW = pw;
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      $('rc-lock').hidden = true; $('rc-main').hidden = false; bind();
      try { await loadCal(); } catch (e) { $('rc-note').innerHTML = '<b>저장된 가동 일정을 불러오지 못했습니다</b>'; }
      render();
    } catch (e) { $('rc-lock').querySelector('h2').textContent = '분석 암호'; $('rc-form').hidden = false; $('rc-lmsg').textContent = '암호가 맞지 않거나 자료를 못 읽었습니다'; }
  }
  $('rc-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('rc-pw').value); });
  let pw0 = ''; try { pw0 = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (pw0) unlock(pw0); else { $('rc-lock').querySelector('h2').textContent = '분석 암호'; $('rc-form').hidden = false; }
  window.RCT = { get: () => CAL };
})();
