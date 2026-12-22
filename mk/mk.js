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
  //   머리(자료 기준 시각 · 저장) → 라인 단추 → 주차 띠(주마다 목표 대비 선택 막대) → 요약 숫자 4개 → 왼쪽 = 고른 주의 품명별 목표(막대 + 과부족) | 오른쪽 = 주문 목록
  //   왼쪽 품명 줄을 누르면 오른쪽 목록이 그 품명으로 걸러지고, '○주차에 넣기' 한 번으로 고른 줄에 주차가 들어감
  let week = 0, cur = '';                                             // cur = 자판으로 움직이는 줄(12/22 사용자 '일일이 체크해야 하잖아 — 스페이스바로 체크')
  const GN = { 건재: '컬러건재', 수출: '컬러수출', 수요: '수요개발' };
  function rowsT() {                                                    // 이 라인의 목표 줄(같은 그룹 열쇠 · 같은 품명은 한 줄) + 주문만 있고 목표가 없는 품명은 뺌
    const W = D.weeks, M = new Map();
    for (const t of D.targets) if (t.l === line) { const k = gkT(t.g) + '|' + t.pk, m = M.get(k) || { gk: gkT(t.g), gs: [], p: t.p, pk: t.pk, w: W.map(() => 0) }; if (!m.gs.includes(t.g)) m.gs.push(t.g); t.w.forEach((v, i) => (m.w[i] += v)); M.set(k, m); }
    for (const o of D.orders) if (o.l === line && wOf(o)) { const k = gkO(o) + '|' + o.pk; if (!M.has(k)) M.set(k, { gk: gkO(o), gs: [], p: o.p || '품명 없음', pk: o.pk, w: W.map(() => 0), ex: true }); }
    return [...M.values()].map((m) => Object.assign(m, { ch: chosen(line, m.gk, m.pk), sub: m.gk === '수출' ? [m.gs.includes('수출건재') ? '건재' : '', m.gs.some((g) => g.startsWith('수출가전')) ? '가전 ' + m.gs.filter((g) => g.startsWith('수출가전')).map((g) => g.replace('수출가전 ', '')).join('·') : ''].filter(Boolean).join(' · ') : '' }));
  }
  const pct = (v, c) => (v > 0.5 ? Math.round(c / v * 100) + '%' : c > 0.05 ? '계획 외' : '0%');
  const gapChip = (v, c) => { const d = c - v; if (v < 0.05 && c > 0.05) return `<span class="mk-chip ex">계획 외 ${n0(c)}</span>`; return d < -0.5 ? `<span class="mk-chip sh">부족 ${n0(-d)}</span>` : d > 0.5 ? `<span class="mk-chip ov">초과 ${n0(d)}</span>` : '<span class="mk-chip ok">맞음</span>'; };
  const bar = (v, c) => { const mx = Math.max(v, c, 1), cls = v < 0.05 && c > 0.05 ? 'ex' : c - v < -0.5 ? 'sh' : c - v > 0.5 ? 'ov' : 'ok'; return `<div class="mk-bar"><i class="${cls}" style="width:${Math.min(100, c / mx * 100)}%"></i>${v > 0.05 ? `<u style="left:${Math.min(100, v / mx * 100)}%"></u>` : ''}</div>`; };
  function top() {
    const st = DIRTY.size ? `<span class="mk-state d">저장 안 한 변경 ${DIRTY.size}건</span>` : `<span class="mk-state">${SAVED ? `마지막 저장 ${md(new Date(new Date(SAVED.at).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' '))} ${esc(SAVED.who)}` : '저장된 선택 없음'}</span>`;
    return `<header class="mk-top"><div class="mk-brand"><b>주차별 대상재 선정</b><span>컬러 4개 라인</span></div>
      <div class="mk-asof"><span class="dot"></span><b>주문 자료 ${md(D.at.orders)} 기준</b><small>작업지시대상선정</small></div>
      <div class="mk-asof" title="${esc(D.at.planSrc || '')}"><span class="dot b"></span><b>가동계획 ${md(D.at.plan)} 반영</b></div>
      <span class="mk-sp"></span>${st}
      <label class="mk-who">이름<input id="mk-who" value="${esc(who())}" placeholder="저장할 사람"></label>
      <button id="mk-save" class="mk-pri"${DIRTY.size ? '' : ' disabled'}>저장</button></header>`;
  }
  function head(T) {
    const W = D.weeks;
    const lines = `<div class="mk-seg">${LINES.map((l) => `<button data-l="${l}" class="${l === line ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const wt = W.map((w, i) => [T.reduce((a, t) => a + t.w[i], 0), D.orders.reduce((a, o) => a + (o.l === line && wOf(o) === w.k ? req(o) : 0), 0)]);
    const wk = `<div class="mk-weeks">${W.map((w, i) => `<button data-wi="${i}" class="${i === week ? 'on' : ''}${CLOSED.has(w.k) ? ' cl' : ''}"><span class="wn">${i + 1}주차${CLOSED.has(w.k) ? ' · 마감' : ''}</span><span class="wd">${w.lab}</span>${bar(wt[i][0], wt[i][1])}<span class="wv"><b>${n0(wt[i][1])}</b> / ${n0(wt[i][0])} <em>${pct(wt[i][0], wt[i][1])}</em></span></button>`).join('')}</div>`;
    const v = wt[week][0], c = wt[week][1], none = D.orders.filter((o) => o.l === line && !wOf(o)), d = c - v;
    const exT = T.reduce((a, t) => a + (t.w[week] < 0.05 ? t.ch[week] : 0), 0);   // 이 주 가동계획에 없는 품명으로 고른 톤
    const k = (lab, val, unit, sub, cls) => `<div class="mk-kpi ${cls || ''}"><span>${lab}</span><b>${val}<small>${unit}</small></b><em>${sub}</em></div>`;
    const kp = `<div class="mk-kpis">${k('가동계획', n0(v), '톤', `${line} · ${week + 1}주차 ${W[week].lab}`)}${k('선택한 요청량', n0(c), `톤 <i class="pc">${pct(v, c)}</i>`, exT > 0.05 ? `가동계획에 없는 품명 ${n0(exT)}톤 포함` : '가동계획 대비', exT > 0.05 ? 'ex' : '')}${k(d < -0.5 ? '부족' : d > 0.5 ? '초과' : '과부족', n0(Math.abs(d)), '톤', d < -0.5 ? '더 골라야 함' : d > 0.5 ? '가동계획보다 많음' : '맞음', d < -0.5 ? 'sh' : d > 0.5 ? 'ov' : 'ok')}${k('주차 안 고른 주문', n0(none.length), '건', `${n0(none.reduce((a, o) => a + req(o), 0))}톤 · ${line} 전체`)}</div>`;
    return `<section class="mk-head">${lines}${wk}</section>${kp}`;
  }
  function target(T) {
    const rows = T.filter((t) => t.w[week] > 0.05 || t.ch[week] > 0.05).sort((a, b) => (a.gk === b.gk ? (b.w[week] - a.w[week]) || (b.ch[week] - a.ch[week]) : a.gk < b.gk ? -1 : 1));
    let h = '', g0 = null;
    for (const t of rows) {
      if (t.gk !== g0) { g0 = t.gk; const gs = rows.filter((x) => x.gk === g0); h += `<div class="mk-gh"><b>${GN[g0]}</b><span>${n0(gs.reduce((a, x) => a + x.ch[week], 0))} / ${n0(gs.reduce((a, x) => a + x.w[week], 0))}톤 · ${pct(gs.reduce((a, x) => a + x.w[week], 0), gs.reduce((a, x) => a + x.ch[week], 0))}</span></div>`; }
      const on = pick && pick.pk === t.pk && pick.gk === t.gk;
      h += `<button class="mk-row${on ? ' on' : ''}${t.w[week] < 0.05 ? ' ex' : ''}" data-pk="${esc(t.pk)}" data-gk="${t.gk}"><span class="nm"><b>${esc(t.p)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</span>${bar(t.w[week], t.ch[week])}<span class="nv"><b>${n0(t.ch[week])}</b> / ${n0(t.w[week])}<em>${t.w[week] > 0.5 ? pct(t.w[week], t.ch[week]) : ''}</em></span>${gapChip(t.w[week], t.ch[week])}</button>`;
    }
    return `<aside class="mk-card mk-left"><h2>품명별 가동계획 <small>${week + 1}주차 · 선택 / 가동계획 · 톤</small></h2><div class="mk-leg"><i class="ok"></i>맞음<i class="sh"></i>부족<i class="ov"></i>초과<i class="ex"></i>계획 외 품명<u></u>가동계획</div>${rows.length ? h : '<div class="mk-empty">이 주에는 가동계획에 생산이 없습니다.</div>'}</aside>`;
  }
  function rowsNow() {
    const q = F.q.trim().toUpperCase();
    return D.orders.filter((o) => o.l === line
      && (!pick || (o.pk === pick.pk && gkO(o) === pick.gk))
      && (!F.grp || o.grp === F.grp) && (!F.man || o.man === F.man) && (!F.dst || o.dst === F.dst) && (!F.p || o.p === F.p)
      && (!F.none || !wOf(o))
      && (!q || [o.id, o.cus, o.man, o.dst, o.p].some((x) => String(x || '').toUpperCase().includes(q))));
  }
  function bulkH(R) {
    const W = D.weeks, wkK = W[week].k, ck = R.filter((o) => checked.has(o.id)), ckT = ck.reduce((a, o) => a + req(o), 0);
    return `<div class="mk-bulk${ck.length ? ' on' : ''}"><label class="mk-tg"><input type="checkbox" id="mk-hall"${R.length && R.every((o) => checked.has(o.id) || locked(o)) ? ' checked' : ''}><span>보이는 ${n0(R.length)}건 전부</span></label>
      <b>${ck.length ? `${n0(ck.length)}건 · ${n0(ckT)}톤 고름` : '줄을 누르거나 Space 로 고르고 한 번에 주차를 넣습니다'}</b><span class="mk-keys"><kbd>Space</kbd> 체크 <kbd>↑</kbd><kbd>↓</kbd> 이동 <kbd>Shift</kbd>+클릭 · <kbd>Shift</kbd>+<kbd>↓</kbd> 여러 줄 <kbd>Enter</kbd> 넣기</span><span class="mk-sp"></span>
      <button id="mk-apply" class="mk-pri" data-w="${wkK}"${ck.length && !CLOSED.has(wkK) ? '' : ' disabled'}>${week + 1}주차에 넣기</button>
      <select id="mk-bw"${ck.length ? '' : ' disabled'}><option value="">다른 주차</option>${W.map((w, i) => (i === week ? '' : `<option value="${w.k}"${CLOSED.has(w.k) ? ' disabled' : ''}>${i + 1}주차 ${w.lab}</option>`)).join('')}<option value="-">주차 지우기</option></select></div>`;
  }
  const footT = (R) => { const ck = R.filter((o) => checked.has(o.id)); return ck.length ? `고른 ${n0(ck.length)}건 — 요청량 ${n1(ck.reduce((x, o) => x + req(o), 0))} · 주문량 ${n1(ck.reduce((x, o) => x + o.ord, 0))} · 잔여량 ${n1(ck.reduce((x, o) => x + o.rem, 0))}` : '보이는 줄 합계 · MES 작업지시대상선정과 같은 칸'; };
  function touch() {                                                    // 체크 · 줄 이동 = 표를 다시 그리지 않고 바뀐 것만(12/22 사용자 '렉이 왜 이렇게 걸리노' — 누를 때마다 수백 줄을 통째로 다시 그렸음)
    const R = rowsNow(), b = $('.mk-scroll');
    for (const tr of $$('.mk-o tbody tr')) { const id = tr.dataset.id, on = checked.has(id); if (tr.classList.contains('sel') !== on) { tr.classList.toggle('sel', on); tr.firstElementChild.firstElementChild.checked = on; } const c = id === cur; if (tr.classList.contains('cur') !== c) tr.classList.toggle('cur', c); }
    const bk = $('.mk-bulk'); if (bk) bk.outerHTML = bulkH(R);
    const ft = $('.mk-o tfoot td.ft'); if (ft) ft.textContent = footT(R);
    const cr = cur && $('.mk-o tr.cur'); if (cr && b) { const hd = 30, t = cr.offsetTop, bt = t + cr.offsetHeight + 30; if (t - hd < b.scrollTop) b.scrollTop = t - hd; else if (bt > b.scrollTop + b.clientHeight) b.scrollTop = bt - b.clientHeight; }
  }
  function list() {
    const all = D.orders.filter((o) => o.l === line), R = rowsNow(), W = D.weeks, wkK = W[week].k;
    const opt = (k, lab) => { const vs = [...new Set(all.map((o) => o[k]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ko')); return `<select data-f="${k}" class="${F[k] ? 'on' : ''}"><option value="">${lab}</option>${vs.map((v) => `<option${F[k] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`; };
    const wsel = (o) => `<select data-id="${esc(o.id)}" class="w${wOf(o) ? ' set' : ''}"${locked(o) ? ' disabled' : ''}><option value="">미정</option>${W.map((w, i) => `<option value="${w.k}"${wOf(o) === w.k ? ' selected' : ''}${CLOSED.has(w.k) && wOf(o) !== w.k ? ' disabled' : ''}>${i + 1}주차</option>`).join('')}</select>`;
    let h = `<div class="mk-f">${pick ? `<button id="mk-unpick" class="mk-tag">${esc(pick.p)} ✕</button>` : ''}${opt('grp', '그룹')}${opt('man', '담당자')}${opt('dst', '목적지')}${pick ? '' : opt('p', '품명')}
      <input type="text" id="mk-q" placeholder="계약번호 · 고객사" value="${esc(F.q)}">
      <label class="mk-tg"><input type="checkbox" id="mk-none"${F.none ? ' checked' : ''}><span>주차 미정만</span></label>
      <span class="mk-sp"></span><span class="mk-cnt"><b>${n0(R.length)}</b>건 · ${n0(R.reduce((a, o) => a + req(o), 0))}톤</span></div>`;
    h += bulkH(R);
    if (!R.length) return `<section class="mk-card mk-right"><h2>작업지시대상 주문 <small>${line}</small></h2>${h}<div class="mk-empty">조건에 맞는 주문이 없습니다.</div></section>`;
    h += `<div class="mk-scroll"><table class="mk-t mk-o"><thead><tr><th></th><th>주차</th><th>요청량</th><th>계약번호</th><th>행번</th><th>담당자</th><th>두께×폭</th><th>상도코드</th><th>품명</th><th>고객사</th><th>목적지</th><th>납기</th><th>주문량</th><th>기지시량</th><th>생산량</th><th>잔여량</th><th title="잔여량 중 소재가 매치된 톤 — 전량 = 잔여량만큼 다 매치 · 일부 n = n톤만 매치 · 없음 = 매치된 소재 없음">소재</th></tr></thead><tbody>`;
    for (const o of R) {
      const q = req(o), ov = q > o.rem + 0.05, m = o.mch >= o.rem - 0.05;
      h += `<tr data-id="${esc(o.id)}" class="${checked.has(o.id) ? 'sel' : ''}${locked(o) ? ' lock' : ''}${cur === o.id ? ' cur' : ''}"><td><input type="checkbox" class="ck" data-id="${esc(o.id)}"${checked.has(o.id) ? ' checked' : ''}${locked(o) ? ' disabled' : ''}></td>
        <td>${wsel(o)}</td><td><input class="q${ov ? ' ov' : ''}" data-id="${esc(o.id)}" value="${q}"${locked(o) ? ' disabled' : ''} title="${ov ? '잔여량보다 많음' : ''}"></td>
        <td class="cn">${esc(o.id.slice(0, o.id.lastIndexOf('-')))}</td><td class="cn">${esc(o.id.slice(o.id.lastIndexOf('-') + 1))}</td><td>${esc(o.man)}</td><td>${o.thk || '-'}×${o.wdt || '-'}</td><td>${esc(o.top || '-')}</td><td><b>${esc(o.p)}</b></td><td class="tx" title="${esc(o.cus)}">${esc(o.cus)}</td><td class="tx" title="${esc(o.dst)}">${esc(o.dst || '-')}</td><td>${md(o.due)}</td>
        <td>${n1(o.ord)}</td><td class="mu">${n1(o.wo || 0)}</td><td class="mu">${n1(o.prod || 0)}</td><td>${n1(o.rem)}</td><td><span class="mk-m ${m ? 'ok' : o.mch > 0.05 ? 'pt' : 'no'}">${m ? '전량' : o.mch > 0.05 ? '일부 ' + n0(o.mch) : '없음'}</span></td></tr>`;
    }
    return `<section class="mk-card mk-right"><h2>작업지시대상 주문 <small>${line} · 요청량 기본 = 주문량(빨강 = 잔여량보다 많음) · 소재 매치: 전량 = 잔여량만큼 매치 · 일부 n = n톤만 · 없음</small></h2>${h}</tbody><tfoot><tr><td colspan="2">합계 ${n0(R.length)}건</td><td>${n1(R.reduce((x, o) => x + req(o), 0))}</td><td colspan="9" class="ft">${esc(footT(R))}</td><td>${n1(R.reduce((x, o) => x + o.ord, 0))}</td><td>${n1(R.reduce((x, o) => x + (o.wo || 0), 0))}</td><td>${n1(R.reduce((x, o) => x + (o.prod || 0), 0))}</td><td>${n1(R.reduce((x, o) => x + o.rem, 0))}</td><td>${n1(R.reduce((x, o) => x + Math.min(o.mch, o.rem), 0))}</td></tr></tfoot></table></div></section>`;
  }
  function draw(keep) {
    const sc = keep && $('.mk-scroll') ? $('.mk-scroll').scrollTop : 0, sl = keep && $('.mk-left') ? $('.mk-left').scrollTop : 0, y = window.scrollY, foc = keep && document.activeElement && document.activeElement.id === 'mk-q';
    if (week >= D.weeks.length) week = 0;
    const T = rowsT();
    $('#mk-app').innerHTML = top() + `<main class="mk-wrap">${head(T)}<div class="mk-body">${target(T)}${list()}</div></main>`;
    if (keep) { if ($('.mk-scroll')) $('.mk-scroll').scrollTop = sc; const cr = cur && $('.mk-o tr.cur'); if (cr) { const b = $('.mk-scroll'), hd = 30, t = cr.offsetTop, bt = t + cr.offsetHeight; if (t - hd < b.scrollTop) b.scrollTop = t - hd; else if (bt > b.scrollTop + b.clientHeight) b.scrollTop = bt - b.clientHeight; } if ($('.mk-left')) $('.mk-left').scrollTop = sl; window.scrollTo(0, y); if (foc) { const i = $('#mk-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  }

  // ---------- 누르기 ----------
  const applyW = (w) => { rowsNow().filter((o) => checked.has(o.id) && !locked(o)).forEach((o) => setSel(o.id, { w: w === '-' ? '' : w })); checked = new Set(); draw(true); };
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.id === 'mk-save') return save();
    const lb = t.closest('.mk-seg button'); if (lb) { line = lb.dataset.l; pick = null; checked = new Set(); Object.assign(F, { grp: '', man: '', dst: '', p: '', q: '', none: false }); return draw(); }
    const wb = t.closest('.mk-weeks button'); if (wb) { week = +wb.dataset.wi; checked = new Set(); return draw(true); }
    const c = t.closest('.mk-row'); if (c) { const p = $('.nm b', c).textContent; pick = pick && pick.pk === c.dataset.pk && pick.gk === c.dataset.gk ? null : { pk: c.dataset.pk, gk: c.dataset.gk, p }; F.p = ''; checked = new Set(); return draw(true); }
    if (t.id === 'mk-unpick') { pick = null; checked = new Set(); return draw(true); }
    if (t.id === 'mk-apply') return applyW(t.dataset.w);
    const tr = t.closest('.mk-o tbody tr');                              // 줄 아무 곳이나 누르면 체크(주차 · 요청량 칸은 빼고), Shift+클릭 = 앞서 누른 줄부터 여기까지
    if (tr && !t.closest('select, input.q')) {
      const id = tr.dataset.id, R = rowsNow();
      if (e.shiftKey && cur) { const a = R.findIndex((o) => o.id === cur), b = R.findIndex((o) => o.id === id); if (a >= 0 && b >= 0) R.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((o) => { if (!locked(o)) checked.add(o.id); }); }
      else if (!t.classList.contains('ck') && !locked(D.ord[id])) { if (checked.has(id)) checked.delete(id); else checked.add(id); }
      else if (t.classList.contains('ck')) { if (t.checked) checked.add(id); else checked.delete(id); }
      cur = id; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      return touch();
    }
  });
  document.addEventListener('keydown', (e) => {                         // Space = 지금 줄 체크하고 아래로, ↑↓ = 이동, Shift+↑↓ = 지나가며 체크, Enter = 고른 줄에 이 주차 넣기, Esc = 고른 것 풀기
    const a = document.activeElement, typing = a && (a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox'));
    if (!D || typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const R = rowsNow(); if (!R.length) return;
    let i = R.findIndex((o) => o.id === cur);
    const tog = (o) => { if (locked(o)) return; if (checked.has(o.id)) checked.delete(o.id); else checked.add(o.id); };
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); if (i < 0) i = 0; tog(R[i]); cur = R[Math.min(R.length - 1, i + 1)].id; if (i === R.length - 1) cur = R[i].id; return touch(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1;
      if (i < 0) { cur = R[0].id; return touch(); }
      if (e.shiftKey && !locked(R[i])) checked.add(R[i].id);
      i = Math.max(0, Math.min(R.length - 1, i + d)); cur = R[i].id;
      if (e.shiftKey && !locked(R[i])) checked.add(R[i].id);
      return touch();
    }
    if (e.key === 'Enter' && checked.size && !CLOSED.has(D.weeks[week].k)) { e.preventDefault(); return applyW(D.weeks[week].k); }
    if (e.key === 'Escape' && checked.size) { checked = new Set(); return touch(); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'mk-who') { localStorage.setItem('mk-who', t.value.trim()); return; }
    if (t.id === 'mk-bw') { if (t.value) applyW(t.value); return; }
    if (t.dataset.f) { F[t.dataset.f] = t.value; checked = new Set(); return draw(true); }
    if (t.id === 'mk-none') { F.none = t.checked; checked = new Set(); return draw(true); }
    if (t.id === 'mk-hall') { rowsNow().forEach((o) => { if (t.checked && !locked(o)) checked.add(o.id); else checked.delete(o.id); }); return touch(); }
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
