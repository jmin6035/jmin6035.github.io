/* 주차별 대상재 선정(마케팅 배포 사이트) — 12/22 사용자
   '가동을 기준으로 주차별 대상재 선정 · 라인-그룹-품명별 이번 주 몇 톤 · 작업지시대상선정(SSCHC1010)을 라인별로 전부 · 마케팅이 주차 선택(1주차 2주차 …)
    · 일괄 선택 · 여러 개 한 번에 주차 선택 · 그룹 · 목적지 · 담당자 검색 및 필터 · 요청량 = 주문량 기본, 수정 가능 · 주 = 수~화, 12/23 마감부터 · 맨 위에 몇 시 기준 자료인지'
   누가 여나 = 마케팅 담당자. 맨 처음 알고 싶은 것 = '이 라인 · 품명은 이번 주에 몇 톤 해야 하고, 내 주문 중 무엇을 몇 주차에 넣을까'.
   위 = 라인별 목표(그룹 → 품명 × 주차: 목표 / 선택 / 과부족) — 칸을 누르면 아래 목록이 그 품명 · 그 주차로 걸러짐. 아래 = 그 라인의 작업지시대상 주문 목록(주차 · 요청량 고침).
   자료 = published/wsel.enc.json(tools/wsel_data.py). 저장 = Supabase cgl_capcalc skey 'wsel'(암호화, 저장할 때 최신 저장본에 내가 고친 줄만 얹음 — 여럿이 같이 써도 남의 것을 덮지 않음). 마감된 주(skey 'wsel_close')는 잠김. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR');
  const md = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}${s.length > 10 ? ' ' + s.slice(11, 16) : ''}` : '-');
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const LINES = ['1CCL', '2CCL', '3CCL', '4CCL'];
  const SK = /[?&]test=1/.test(location.search) ? 'wsel_test' : 'wsel';   // ?test=1 = 시험 저장 칸(실제 선택을 건드리지 않음)
  let PW = '', D = null, SEL = {}, DIRTY = new Set(), CLOSED = new Set(), SAVED = null;
  let line = '1CCL', pick = null, checked = new Set();
  const F = { grp: '', man: '', dst: '', p: '', q: '', none: false };

  // ---------- 자료 · 저장 ----------
  async function pull(skey) {
    const r = await fetch(`${API}?select=id,at,who,payload&skey=eq.${skey}&state=eq.save&order=id.desc&limit=1`, { headers: HD });
    if (!r.ok) throw new Error('저장된 값 불러오기 실패');
    const a = await r.json(); if (!a.length) return null;
    return { at: a[0].at, who: a[0].who || '', d: await GP.decryptJSON(JSON.parse(a[0].payload), PW) };
  }
  async function load() {
    const e = await (await fetch('../published/wsel.enc.json?t=' + Date.now(), { cache: 'no-store' })).json();
    D = await GP.decryptJSON(e, PW);
    const [s, c] = await Promise.all([pull(SK).catch(() => null), pull('wsel_close').catch(() => null)]);
    SEL = (s && s.d && s.d.sel) || {}; SAVED = s ? { at: s.at, who: s.who } : null;
    CLOSED = new Set((c && c.d && c.d.weeks) || []);
    D.ord = Object.fromEntries(D.orders.map((o) => [o.id, o]));
  }
  const who = () => (localStorage.getItem('mk-who') || '').trim();
  async function save() {
    if (!who()) { alert('오른쪽 위에 이름을 먼저 적어 주세요.'); $('#mk-who').focus(); return; }
    const b = $('#mk-save'); b.disabled = true; b.textContent = '저장 중';
    try {
      const cur = await pull(SK).catch(() => null), base = (cur && cur.d && cur.d.sel) || {};
      for (const id of DIRTY) { if (SEL[id]) base[id] = SEL[id]; else delete base[id]; }   // 최신 저장본에 내가 고친 줄만 얹음
      const env = await GP.encryptJSON({ sel: base }, PW, '주차별 대상재 선정');
      const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: who().slice(0, 40), skey: SK, state: 'save', payload: JSON.stringify(env) }) });
      if (!r.ok) throw new Error('저장 실패 ' + r.status);
      SEL = base; DIRTY = new Set(); SAVED = { at: new Date().toISOString(), who: who() };
      draw();
    } catch (x) { alert(x.message || '저장 실패'); }
    b.disabled = false; b.textContent = '저장';
  }

  // ---------- 계산 ----------
  const wk = (k) => D.weeks.find((w) => w.k === k);
  const wlab = (i) => `${i + 1}주차`;
  const req = (o) => { const s = SEL[o.id]; return s && s.q != null ? s.q : o.ord; };      // 요청량 기본 = 주문량
  const wOf = (o) => (SEL[o.id] && SEL[o.id].w) || '';
  const gkT = (g) => (g === '컬러건재' ? '건재' : g === '신수요개발' ? '수요' : '수출');   // 가동계획 그룹 → 주문을 붙이는 열쇠(같은 품명이라도 건재 주문과 수출 주문은 따로)
  const gkO = (o) => (o.grp === '컬러건재' ? '건재' : o.grp === '수요개발' ? '수요' : '수출');
  function chosen(l, gk, pk) {                                          // 라인 · 그룹 · 품명 → 주차별 선택 톤
    const a = D.weeks.map(() => 0);
    for (const o of D.orders) if (o.l === l && o.pk === pk && gkO(o) === gk) { const i = D.weeks.findIndex((w) => w.k === wOf(o)); if (i >= 0) a[i] += req(o); }
    return a;
  }
  function setSel(id, patch) {
    const o = D.ord[id], cur = Object.assign({}, SEL[id] || {});
    Object.assign(cur, patch);
    if (!cur.w && (cur.q == null || cur.q === o.ord)) delete SEL[id]; else SEL[id] = cur;
    DIRTY.add(id);
  }
  const locked = (o) => CLOSED.has(wOf(o));

  // ---------- 화면 ----------
  function top() {
    const st = DIRTY.size ? `<span class="mk-state d">저장 안 한 변경 ${DIRTY.size}건</span>` : `<span class="mk-state">${SAVED ? `마지막 저장 ${md(new Date(new Date(SAVED.at).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' '))} ${esc(SAVED.who)}` : '저장된 선택 없음'}</span>`;
    return `<div class="mk-top"><h1>주차별 대상재 선정</h1>
      <span class="mk-asof">주문 자료 ${md(D.at.orders)} 기준 <small>작업지시대상선정(MES)</small></span>
      <span class="mk-asof" title="${esc(D.at.planSrc || '')}">가동계획 ${md(D.at.plan)} 반영</span>
      <span class="mk-sp"></span>${st}
      <label class="mk-who">이름 <input id="mk-who" value="${esc(who())}" placeholder="저장할 사람"></label>
      <button id="mk-save" class="mk-pri"${DIRTY.size ? '' : ' disabled'}>저장</button></div>`;
  }
  function target() {
    const W = D.weeks, M = new Map();                                 // 같은 그룹 열쇠 · 같은 품명(수출가전 내수 · 해외 · 창원 등)은 한 줄로
    for (const t of D.targets) if (t.l === line) { const k = gkT(t.g) + '|' + t.pk, m = M.get(k) || { gk: gkT(t.g), gs: [], p: t.p, pk: t.pk, w: W.map(() => 0) }; if (!m.gs.includes(t.g)) m.gs.push(t.g); t.w.forEach((v, i) => (m.w[i] += v)); M.set(k, m); }
    const T = [...M.values()].map((m) => Object.assign(m, { g: m.gs.join(' · ') })).sort((a, b) => (a.gk === b.gk ? b.w.reduce((x, y) => x + y, 0) - a.w.reduce((x, y) => x + y, 0) : a.gk < b.gk ? -1 : 1));
    const tabs = `<div class="mk-tabs">${LINES.map((l) => { const n = D.orders.filter((o) => o.l === l).length; return `<button data-l="${l}" class="${l === line ? 'on' : ''}">${l}<small>주문 ${n0(n)}건</small></button>`; }).join('')}</div>`;
    let h = `<table class="mk-t"><thead><tr><th>그룹</th><th>품명</th>${W.map((w, i) => `<th>${wlab(i)}<small>${w.lab}${CLOSED.has(w.k) ? ' · 마감' : ''}</small></th>`).join('')}<th>계<small>목표 / 선택</small></th></tr></thead><tbody>`;
    const tot = W.map(() => [0, 0]);
    const GN = { 건재: '컬러건재', 수출: '컬러수출', 수요: '수요개발' }, byG = {}; T.forEach((t) => (byG[GN[t.gk]] = byG[GN[t.gk]] || []).push(t));
    for (const [g, rows] of Object.entries(byG)) {
      rows.forEach((t, ri) => {
        const ch = chosen(line, t.gk, t.pk);
        h += `<tr class="${ri === 0 ? 'g' : ''}">${ri === 0 ? `<td class="gl" rowspan="${rows.length}">${esc(g)}</td>` : ''}<td><b>${esc(t.p)}</b>${t.gk === '수출' ? ` <i class="mk-mu">${esc(t.g.replace(/수출/g, ''))}</i>` : ''}</td>`;
        let st = 0, sc = 0;
        t.w.forEach((v, i) => {
          const c = ch[i], on = pick && pick.pk === t.pk && pick.gk === t.gk && pick.w === W[i].k;
          st += v; sc += c; tot[i][0] += v;
          if (v < 0.05 && c < 0.05) { h += '<td class="mk-c z">-</td>'; return; }
          const d = c - v, cls = d < -0.5 ? 'sh' : d > 0.5 ? 'ov' : 'ok';
          h += `<td class="mk-c${on ? ' on' : ''}" data-pk="${esc(t.pk)}" data-gk="${t.gk}" data-w="${W[i].k}" title="목표 ${n1(v)} · 선택 ${n1(c)} — 누르면 아래 목록을 ${esc(t.p)} · ${wlab(i)}로 거름"><b>${n0(v)}</b> <i>/ ${n0(c)}</i> <span class="${cls}">${d < -0.5 ? '△' + n0(-d) : d > 0.5 ? '+' + n0(d) : '○'}</span></td>`;
        });
        h += `<td><b>${n0(st)}</b> <i class="mk-mu">/ ${n0(sc)}</i></td></tr>`;
      });
    }
    D.orders.forEach((o) => { if (o.l === line) { const i = W.findIndex((w) => w.k === wOf(o)); if (i >= 0) tot[i][1] += req(o); } });
    h += `<tr class="sum"><td colspan="2">${line} 계</td>${tot.map((a) => `<td>${n0(a[0])} / ${n0(a[1])}</td>`).join('')}<td>${n0(tot.reduce((x, a) => x + a[0], 0))} / ${n0(tot.reduce((x, a) => x + a[1], 0))}</td></tr></tbody></table>`;
    return `<div class="mk-card">${tabs}<h2>${line} 주차별 목표 <small>칸 = 가동계획 톤 / 선택한 요청량 · △ 부족 · + 초과 · ○ 맞음 · 주 = 수~화 · 단위 톤 · 칸을 누르면 아래 목록이 걸러짐</small></h2>${T.length ? h : '<div class="mk-empty">이 라인은 가동계획에 생산이 없습니다.</div>'}</div>`;
  }
  function rowsNow() {
    const q = F.q.trim().toUpperCase();
    return D.orders.filter((o) => o.l === line
      && (!pick || (o.pk === pick.pk && gkO(o) === pick.gk && (!wOf(o) || wOf(o) === pick.w)))
      && (!F.grp || o.grp === F.grp) && (!F.man || o.man === F.man) && (!F.dst || o.dst === F.dst) && (!F.p || o.p === F.p)
      && (!F.none || !wOf(o))
      && (!q || [o.id, o.cus, o.man, o.dst, o.p].some((x) => String(x || '').toUpperCase().includes(q))));
  }
  function list() {
    const all = D.orders.filter((o) => o.l === line), R = rowsNow(), W = D.weeks;
    const opt = (k, lab) => { const vs = [...new Set(all.map((o) => o[k]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ko')); return `<select data-f="${k}"><option value="">${lab} 전체</option>${vs.map((v) => `<option${F[k] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`; };
    const wsel = (o) => `<select data-id="${esc(o.id)}" class="w"${locked(o) ? ' disabled' : ''}><option value="">-</option>${W.map((w, i) => `<option value="${w.k}"${wOf(o) === w.k ? ' selected' : ''}${CLOSED.has(w.k) && wOf(o) !== w.k ? ' disabled' : ''}>${wlab(i)} ${w.lab}</option>`).join('')}</select>`;
    const ck = R.filter((o) => checked.has(o.id)), ckT = ck.reduce((a, o) => a + req(o), 0);
    let h = `<div class="mk-f">${opt('grp', '그룹')}${opt('man', '담당자')}${opt('dst', '목적지')}${opt('p', '품명')}
      <input type="text" id="mk-q" placeholder="계약번호 · 고객사 검색" value="${esc(F.q)}">
      <label><input type="checkbox" id="mk-none"${F.none ? ' checked' : ''}> 주차 안 고른 것만</label>
      ${pick ? `<button id="mk-unpick">${esc(pick.p)} · ${wlab(W.findIndex((w) => w.k === pick.w))} 거름 풀기</button>` : ''}
      <span class="mk-mu">${n0(R.length)}건 · 요청량 ${n1(R.reduce((a, o) => a + req(o), 0))}t</span></div>`;
    h += `<div class="mk-bulk"><b>선택 ${n0(ck.length)}건 · ${n1(ckT)}t</b><button id="mk-all">보이는 ${n0(R.length)}건 전부 선택</button><button id="mk-clr"${ck.length ? '' : ' disabled'}>선택 풀기</button>
      <select id="mk-bw"><option value="">주차 고르기</option>${W.map((w, i) => `<option value="${w.k}"${CLOSED.has(w.k) ? ' disabled' : ''}${pick && pick.w === w.k ? ' selected' : ''}>${wlab(i)} ${w.lab}</option>`).join('')}<option value="-">주차 지우기</option></select>
      <button id="mk-apply" class="mk-pri"${ck.length ? '' : ' disabled'}>선택한 줄에 넣기</button></div>`;
    if (!R.length) return `<div class="mk-card"><h2>${line} 작업지시대상 주문</h2>${h}<div class="mk-empty">조건에 맞는 주문이 없습니다.</div></div>`;
    h += `<div class="mk-scroll"><table class="mk-t mk-o"><thead><tr><th><input type="checkbox" id="mk-hall"${R.every((o) => checked.has(o.id)) ? ' checked' : ''}></th><th>주차</th><th>요청량<small>기본 = 주문량</small></th><th>주문량</th><th>주문잔여량</th><th>소재 매치</th>
      <th>그룹</th><th>담당자</th><th>고객사</th><th>목적지</th><th>품명</th><th>두께×폭</th><th>납기</th><th>계약번호-행번</th></tr></thead><tbody>`;
    for (const o of R) {
      const q = req(o), ov = q > o.rem + 0.05;
      h += `<tr class="${checked.has(o.id) ? 'sel' : ''}${wOf(o) ? ' set' : ''}${locked(o) ? ' lock' : ''}"><td><input type="checkbox" class="ck" data-id="${esc(o.id)}"${checked.has(o.id) ? ' checked' : ''}></td>
        <td class="w">${wsel(o)}</td><td><input class="q${ov ? ' ov' : ''}" data-id="${esc(o.id)}" value="${q}"${locked(o) ? ' disabled' : ''} title="${ov ? '주문잔여량보다 많음' : ''}"></td>
        <td>${n1(o.ord)}</td><td>${n1(o.rem)}</td><td class="${o.mch >= o.rem - 0.05 ? '' : 'mk-no'}">${o.mch >= o.rem - 0.05 ? '됨' : o.mch > 0.05 ? n1(o.mch) : '안 됨'}</td>
        <td>${esc(o.grp)}</td><td>${esc(o.man)}</td><td>${esc(o.cus)}</td><td>${esc(o.dst || '-')}</td><td><b>${esc(o.p)}</b></td><td>${o.thk || '-'}×${o.wdt || '-'}</td><td>${md(o.due)}</td><td>${esc(o.id)}</td></tr>`;
    }
    return `<div class="mk-card"><h2>${line} 작업지시대상 주문 <small>요청량이 빨강 = 주문잔여량보다 많음 · 초록 칸 = 주차 고름</small></h2>${h}</tbody></table></div></div>`;
  }
  function draw(keep) {
    const sc = keep && $('.mk-scroll') ? $('.mk-scroll').scrollTop : 0, y = window.scrollY, foc = keep && document.activeElement && document.activeElement.id === 'mk-q';
    $('#mk-app').innerHTML = top() + `<div class="mk-wrap">${target()}${list()}</div>`;
    if (keep) { if ($('.mk-scroll')) $('.mk-scroll').scrollTop = sc; window.scrollTo(0, y); if (foc) { const i = $('#mk-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  }

  // ---------- 누르기 ----------
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.id === 'mk-save') return save();
    const lb = t.closest('.mk-tabs button'); if (lb) { line = lb.dataset.l; pick = null; checked = new Set(); Object.assign(F, { grp: '', man: '', dst: '', p: '', q: '', none: false }); return draw(); }
    const c = t.closest('td.mk-c[data-pk]'); if (c) { const p = (D.targets.find((x) => x.l === line && x.pk === c.dataset.pk) || {}).p; pick = pick && pick.pk === c.dataset.pk && pick.gk === c.dataset.gk && pick.w === c.dataset.w ? null : { pk: c.dataset.pk, gk: c.dataset.gk, w: c.dataset.w, p }; checked = new Set(); return draw(true); }
    if (t.id === 'mk-unpick') { pick = null; return draw(true); }
    if (t.id === 'mk-all') { rowsNow().forEach((o) => { if (!locked(o)) checked.add(o.id); }); return draw(true); }
    if (t.id === 'mk-clr') { checked = new Set(); return draw(true); }
    if (t.id === 'mk-apply') {
      const w = $('#mk-bw').value; if (!w) { alert('넣을 주차를 고르세요.'); return; }
      rowsNow().filter((o) => checked.has(o.id) && !locked(o)).forEach((o) => setSel(o.id, { w: w === '-' ? '' : w }));
      checked = new Set(); return draw(true);
    }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'mk-who') { localStorage.setItem('mk-who', t.value.trim()); return; }
    if (t.dataset.f) { F[t.dataset.f] = t.value; checked = new Set(); return draw(true); }
    if (t.id === 'mk-none') { F.none = t.checked; return draw(true); }
    if (t.id === 'mk-hall') { rowsNow().forEach((o) => { if (t.checked && !locked(o)) checked.add(o.id); else checked.delete(o.id); }); return draw(true); }
    if (t.classList.contains('ck')) { if (t.checked) checked.add(t.dataset.id); else checked.delete(t.dataset.id); return draw(true); }
    if (t.classList.contains('w')) { setSel(t.dataset.id, { w: t.value }); return draw(true); }
    if (t.classList.contains('q')) { const v = parseFloat(String(t.value).replace(/,/g, '')); const o = D.ord[t.dataset.id]; setSel(o.id, { q: isNaN(v) || v < 0 ? o.ord : Math.round(v * 10) / 10 }); return draw(true); }
  });
  let qt = 0;
  document.addEventListener('input', (e) => { if (e.target.id === 'mk-q') { F.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => draw(true), 250); } });
  window.addEventListener('beforeunload', (e) => { if (DIRTY.size) { e.preventDefault(); e.returnValue = ''; } });

  async function open(pw) {
    PW = pw; $('#mk-err').textContent = '여는 중';
    try { await load(); localStorage.setItem('mk-pw', pw); draw(); }
    catch (x) { localStorage.removeItem('mk-pw'); if ($('#mk-err')) $('#mk-err').textContent = x.message || '열 수 없습니다'; }
  }
  $('#mk-go').addEventListener('click', () => open($('#mk-pw').value.trim()));
  $('#mk-pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') open($('#mk-pw').value.trim()); });
  const sv = localStorage.getItem('mk-pw'); if (sv) open(sv);
})();
