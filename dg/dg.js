/* 도금 차수별 대상재 선정(12/28 사용자 '도금부터 사이트 만들어서 · 컬러랑 동일하게 담당자, 관리자로')
   자료 = published/dgsel.enc.json(tools/dgsel_data.py). 저장 = Supabase cgl_capcalc skey 'dgsel'(암호화, 바뀐 주문만 한 줄씩 — 컬러 대상재 사이트 mk/ 와 같은 방식). ?test=1 = 시험 저장 칸 */
(function () {
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K', HD = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const SK = /[?&]test=1/.test(location.search) ? 'dgsel_test' : 'dgsel', $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const kst = (t) => new Date(new Date(t).getTime() + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ').replace('-', '/');
  let PW = '', LKEY = null, LAST = 0, X = null; const SEEN = new Set();
  const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const lkey = () => LKEY || (LKEY = crypto.subtle.importKey('raw', new TextEncoder().encode(PW), 'PBKDF2', false, ['deriveKey']).then((k) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('dg-sel-log-v1'), iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])));
  const seal = async (o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return JSON.stringify({ iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lkey(), new TextEncoder().encode(JSON.stringify(o)))) }); };
  const unseal = async (t) => { const e = JSON.parse(t); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(e.iv) }, await lkey(), un64(e.ct)))); };
  // 새 저장 줄만 받아 얹음 → 바뀐 주문 [id, 누가]
  async function logs() { const ch = [];
    for (;;) { const r = await fetch(`${API}?select=id,at,payload&skey=eq.${SK}&state=eq.log&id=gt.${LAST}&order=id.asc&limit=1000&apikey=${KEY}`, { cache: 'no-store' }); if (!r.ok) throw new Error('저장된 값 불러오기 실패'); const a = await r.json();
      for (const x of a) { LAST = Math.max(LAST, x.id); if (SEEN.has(x.id)) continue; SEEN.add(x.id); let d; try { d = await unseal(x.payload); } catch (e) { continue; }
        X.log.push({ at: kst(x.at), who: d.who, ch: d.ch }); X.saved = `${kst(x.at)} ${d.who}`; for (const [id, , to] of d.ch) { if (to) X.base[id] = to; else delete X.base[id]; ch.push([id, d.who]); } }
      if (a.length < 1000) break; }
    return ch; }
  async function open(pw, name, r) {
    const err = (t) => { if ($('#dg-err')) $('#dg-err').textContent = t; };
    if (r !== 'a' && !name) { err('이름을 적어 주세요'); $('#dg-name').focus(); return; }
    if (!pw) { err('암호를 적어 주세요'); $('#dg-pw').focus(); return; }
    err('여는 중'); $('#dg-go').disabled = true;
    try {
      let adm = false;
      if (r === 'a') { const e = await fetch('../published/wsel_admin.enc.json?t=' + Date.now(), { cache: 'no-store' }); if (!e.ok) throw new Error('관리자 자료가 없습니다'); PW = (await GP.decryptJSON(await e.json(), pw)).k; adm = true; } else PW = pw;
      const D = await GP.decryptJSON(await (await fetch('../published/dgsel.enc.json?t=' + Date.now(), { cache: 'no-store' })).json(), PW);
      const grp = ['전체'];   // 12/28 사용자 '일단 도금은 아무나 적고 비밀번호만 입력하면 되게, 이력 관리는 당연히': 이름은 명단과 대조하지 않고 조정 이력에만 남김 · 주문은 전부 보임
      LKEY = null; LAST = 0; SEEN.clear(); X = { me: adm ? '관리자' : name, adm, grp, base: {}, log: [], saved: '' };
      await logs();
      X.sync = async (ids) => { const s = new Set(ids), ch = await logs(), cf = ch.filter(([id, w]) => s.has(id) && w !== X.me); X.apply(ch.map((c) => c[0])); return cf; };
      X.save = async (ch) => { const r2 = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: 'dg', skey: SK, state: 'log', payload: await seal({ who: X.me, ch }) }) }); if (!r2.ok) throw new Error('저장 실패 ' + r2.status); await logs(); };
      // 12/30 사용자 '1/7 도금 마감. 1차수는 마감해': 차수 마감 = 정해 둔 마감 시각(DEAD) + 관리자가 손으로 마감 · 다시 열기(skey dgsel_close, 컬러 mk 의 wsel_close 와 같은 방식)
      X.cl = async () => { const r = await fetch(`${API}?select=id,at,payload&skey=eq.${SK}_close&state=eq.save&order=id.desc&limit=1&apikey=${KEY}`, { cache: 'no-store' }); const a = r.ok ? await r.json() : []; let d = { weeks: [], open: [] }; if (a[0]) { try { d = Object.assign(d, await unseal(a[0].payload)); } catch (e) { /* 못 풀면 정해 둔 마감만 */ } } return d; };
      X.clSave = async (d) => { const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify({ who: 'dg', skey: SK + '_close', state: 'save', payload: await seal(Object.assign({ who: X.me }, d)) }) }); if (!r.ok) throw new Error('마감 저장 실패 ' + r.status); };
      X.close = await X.cl();
      X.out = () => { localStorage.removeItem('dg-pw'); sessionStorage.removeItem('dg-apw'); location.reload(); };
      if (adm) sessionStorage.setItem('dg-apw', pw); else { localStorage.setItem('dg-pw', pw); localStorage.setItem('dg-who', name); }
      document.getElementById('dg-app').innerHTML = '<div class="dg" id="app"></div><input type="date" id="dp" tabindex="-1" aria-hidden="true">';
      start(D, X);
      let at = Date.now(); const again = async () => { if (document.hidden || Date.now() - at < 60e3) return; at = Date.now(); try { const ch = await logs(); if (ch.length) X.apply(ch.map((c) => c[0])); } catch (e) { /* 다음에 다시 */ } };
      window.addEventListener('focus', again); setInterval(again, 5 * 60e3);
    } catch (x) { if (r === 'a') sessionStorage.removeItem('dg-apw'); else localStorage.removeItem('dg-pw'); err(/decrypt|암호|operation/i.test(String(x && x.message)) || (x && x.name === 'OperationError') ? '암호가 맞지 않습니다' : (x.message || '열 수 없습니다')); $('#dg-go').disabled = false; }
  }
  let role = 'm';
  const setRole = (r) => { role = r; $$('.lgt button').forEach((b) => b.classList.toggle('on', b.dataset.r === r)); $('#dg-nl').hidden = r === 'a'; $('#dg-err').textContent = ''; $(r === 'a' || $('#dg-name').value ? '#dg-pw' : '#dg-name').focus(); };
  const enter = () => open($('#dg-pw').value.trim(), $('#dg-name').value.trim(), role);
  $('#dg-name').value = (localStorage.getItem('dg-who') || localStorage.getItem('mk-who') || '').trim(); $$('.lgt button').forEach((b) => b.addEventListener('click', () => setRole(b.dataset.r)));
  $('#dg-go').addEventListener('click', enter); $$('.dg-login input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); }));
  const ap = sessionStorage.getItem('dg-apw'), sv = localStorage.getItem('dg-pw'), wh = (localStorage.getItem('dg-who') || '').trim(); if (ap) open(ap, '', 'a'); else if (sv && wh) open(sv, wh, 'm');

  function start(D, X) {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR'), n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1 }), esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LN = ['1CGL', '2CGL'], fam = (f) => (f === 'AL-STS' ? 'AL' : f), WK = Object.fromEntries(D.weeks.map((w) => [w.k, w])), ALL = D.orders, OD = Object.fromEntries(ALL.map((o) => [o.id, o])), SEE = X.adm || X.grp.includes('전체') ? null : new Set(X.grp); D.orders = ALL.filter((o) => !SEE || SEE.has(o.grp) || o.man === X.me);
  // 상태: 신청 차수 · 입항일/출하일 · 요청량. 날짜는 수출 주문의 배선 입항일을 먼저 채움(BASE = 처음 값, 고친 것만 저장 대상)
  const SEL = {}, DT = {}, REQ = {}, B = X.base, dflt = (o) => (o && o.arr) || '';   // 12/31 사용자 '입항일 기준으로 하자, 입항일로 적혀 있으니까'(앞서 '계약번호-행번이랑 똑같이 · 틀리면 큰일난다'): 기본값 = MES 배선 입항일(배선지시 → 배선 이력 ARR_PORT_DAT, 계약번호-행번 그대로 · 자료 tools/dgsel_data.ship_dept · 검사 dgsel_audit P). 고친 줄은 고친 값
  const bv = (id) => { const b = B[id], o = OD[id]; return { w: b && WK[b.w] ? b.w : '', d: b && b.d != null ? b.d : dflt(o), q: b && b.q != null ? b.q : null }; }, cv = (id) => ({ w: SEL[id] || '', d: DT[id] || '', q: REQ[id] != null ? REQ[id] : null }), eq = (a, b) => a.w === b.w && a.d === b.d && (a.q == null ? -1 : a.q) === (b.q == null ? -1 : b.q);
  const put1 = (id) => { const v = bv(id); if (v.w) SEL[id] = v.w; else delete SEL[id]; if (v.d) DT[id] = v.d; else delete DT[id]; if (v.q != null) REQ[id] = v.q; else delete REQ[id]; };
  ALL.forEach((o) => put1(o.id)); const dirtyIds = () => D.orders.map((o) => o.id).filter((id) => !eq(cv(id), bv(id)));
  X.apply = (ids) => { const dz = new Set(dirtyIds()); let n = 0; ids.forEach((id) => { if (OD[id] && !dz.has(id)) { put1(id); n++; } }); if (n && !document.querySelector('dialog[open]') && !(document.activeElement && document.activeElement.matches('input:not([type=checkbox])'))) draw(true); };
  let dirty = 0; let line = (() => { const c = {}; D.orders.forEach((o) => { if (o.l !== '공용') c[o.l] = (c[o.l] || 0) + (o.man === X.me ? 1000 : 1); }); return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || '1CGL'; })(), wk = (D.weeks.find((w) => w.l === line && !w.now) || D.weeks.find((w) => w.l === line)).k, ck = new Set(), F = { grp: '', man: '', dst: '', q: '', view: 'all' }, last = null;
  let cur = null, UNDO = [];   // 12/30 사용자 '도금도 체크를 스페이스로 · Shift 다중 선택 등 편의성 기능'(컬러 mk 와 같은 키): 지금 줄 · 되돌리기 기록
  const req = (o) => (REQ[o.id] != null ? REQ[o.id] : o.tgt), inLine = (o) => o.l === line || o.l === '공용';
  // 차수 마감: 1/1 시작 차수(1CGL AZ · 2CGL AL 1월 1차)는 지금, 그다음(1CGL AL 1/12 · 2CGL MAC 1/13 시작)은 1/7 13시(컬러와 같은 13시 — 사용자 시각 미정). 끝난 차수도 마감. 관리자는 마감된 차수도 고침
  const DEAD = { '1CGL|2027-01|AZ|1': 'now', '2CGL|2027-01|AL|1': 'now', '1CGL|2027-01|AL|1': '2027-01-07T13:00:00+09:00', '2CGL|2027-01|MAC|1': '2027-01-07T13:00:00+09:00' };   // 차수 열쇠로(검수 16:02 — 가동 일정이 바뀌면 시작일이 움직임)
  let CLOSED = new Set();
  const shut = () => { const c = X.close || { weeks: [], open: [] }; CLOSED = new Set(D.weeks.filter((w) => ((DEAD[w.k] === 'now' || (DEAD[w.k] && Date.now() >= Date.parse(DEAD[w.k])) || w.b < D.today) || (c.weeks || []).includes(w.k)) && !(c.open || []).includes(w.k)).map((w) => w.k)); };
  shut();
  if (CLOSED.has(wk)) { const w2 = D.weeks.find((w) => w.l === line && !CLOSED.has(w.k)); if (w2) wk = w2.k; }   // 처음 열 때는 받는 중인 차수부터
  const LK = (k) => !X.adm && !!k && CLOSED.has(k);
  const guard = (ids, k) => { const ok = ids.filter((i) => !LK(SEL[i]) && !(k && LK(k))); if (ok.length < ids.length) say(`마감된 차수라 ${ids.length - ok.length}건은 고치지 않았습니다`); return ok; };
  const dl = (w) => { const v = DEAD[w.k]; if (!v || v === 'now') return ''; const t = new Date(Date.parse(v) + 9 * 3600e3); return `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')} 신청 마감`; };
  const say = (t) => { $$('.d-toast').forEach((x) => x.remove()); const e = document.createElement('div'); e.className = 'd-toast'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 2200); };
  const ask = (h, p, yes) => new Promise((ok) => { const g = document.createElement('dialog'); g.className = 'd-dlg'; g.innerHTML = `<h3>${h}</h3><p>${p}</p><div><button class="d-btn" value="0">취소</button><button class="d-btn pri" value="1">${yes}</button></div>`; document.body.appendChild(g); g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { g.close(); g.remove(); ok(b.value === '1'); } }); g.addEventListener('cancel', () => { g.remove(); ok(false); }); g.showModal(); });
  // 줄 순서 · 목록은 차수 · 걸러 보기를 바꿀 때만 다시 만든다 — 날짜나 차수를 넣는 도중에 줄이 튀지 않게(12/28)
  let CACHE = null;
  function rows() { if (CACHE) return CACHE.map((i) => OD[i]); const w = WK[wk], q = F.q.trim().toUpperCase();
    const L = D.orders.filter((o) => inLine(o) && fam(o.f) === w.f && (!F.grp || o.grp === F.grp) && (!F.man || o.man === F.man) && (!F.dst || o.dst === F.dst) && (!q || (o.id + ' ' + o.cus + ' ' + o.lc).toUpperCase().includes(q))
      && (F.view === 'all' || (F.view === 'sel' ? SEL[o.id] === wk : F.view === 'none' ? !SEL[o.id] : !DT[o.id]))).sort((a, b) => (SEL[a.id] === wk ? 0 : SEL[a.id] ? 2 : 1) - (SEL[b.id] === wk ? 0 : SEL[b.id] ? 2 : 1) || (DT[a.id] || '9').localeCompare(DT[b.id] || '9') || a.id.localeCompare(b.id)); CACHE = L.map((o) => o.id); return L; }
  const SD = Object.fromEntries(((D.scr && D.scr.diff) || []).map((x) => [x.id, x]));   // 12/29 MES 화면 대조가 다른 계약은 소재 입고 칸에 MES 화면 톤을 같이 적음
  function stm(o, st) { let h = st(o); const d = SD[o.id.split(' (')[0]]; return d ? h.replace(/<\/td>\s*$/, `<i class="sm" title="MES 작업지시 대상 선정 화면(${esc(D.scr.at)})에 걸린 소재 코일 합 — 사이트(입고 − 생산 − 지시) ${n1(d.site)}톤과 다름">MES 화면 소재 ${n1(d.scr)}톤</i></td>`) : h; }
  function elsewhere() { const q = F.q.trim().toUpperCase(); if (!q) return ''; const m = {}; D.orders.forEach((o) => { if ((o.id + ' ' + o.cus + ' ' + o.lc).toUpperCase().includes(q) && !(inLine(o) && fam(o.f) === WK[wk].f)) { const k = `${o.l === '공용' ? '공용' : o.l} ${fam(o.f)}`; m[k] = (m[k] || 0) + 1; } }); const v = Object.entries(m); return v.length ? ` — 다른 라인 · 강종에 있음: ${v.map(([k, n]) => `${esc(k)} ${n}건`).join(', ')}` : ''; }
  // 12/30 사용자 '도금 대상재 사이트에 그룹별 생산량 표시 · 컬러는 애니메이션 기능 넣어서 좋아 보이는데 도금은 왜 없노'(지휘 방 15:15 넘김):
  //   ① 그룹 띠 = 고른 차수의 그룹별 신청 톤 + 그 강종 그 달 신청 누계 ÷ 선행관리 월 생산 계획(D.tg — 가동포털 차수별 대상재 · 도금과 같은 셈 · 같은 그룹 묶음)
  //   ② 움직임 = 숫자 올라감 · 진도 막대 · 차수 링, 넣으면 체크한 줄이 차수 카드로 날아감, 줄을 끌어다 차수 카드에 놓기. 움직임 줄이기 설정이면 끔
  const GM = { 도금수출그룹: '도금수출', 도금판매그룹: '도금판매', 자동차부품개발그룹: '자동차', 컬러수출그룹: '자가', 컬러건재판매그룹: '자가', 수요개발그룹: '수요개발' }, GRP = (o) => GM[o.grp] || String(o.grp || '').replace(/그룹$/, '');
  const GCL = { 도금판매: '#1d4ed8', 자동차: '#7a4bd1', 수요개발: '#c26a00', 'RM섹션 · 임가공': '#4b5b70', 도금수출: '#00796b', 자가: '#8a5a2b' }, ymK = (k) => String(k).split('|')[1] || '';
  function gband(w) {
    const ym = ymK(w.k), mo = +ym.slice(5), T = ((D.tg || {})[ym] || {})[w.f] || [], vis = (o) => !SEE || SEE.has(o.grp) || o.man === X.me;
    const inW = ALL.filter((o) => SEL[o.id] === w.k && vis(o)), inM = ALL.filter((o) => { const x = WK[SEL[o.id]]; return x && x.f === w.f && ymK(x.k) === ym && vis(o); });
    const tg = Object.fromEntries(T), names = [...T.map((g) => g[0]), ...new Set([...inW, ...inM].map(GRP))].filter((g, i, a) => a.indexOf(g) === i)
      .filter((g) => (tg[g] || 0) > 0.5 || inM.some((o) => GRP(o) === g)).filter((g) => !SEE || [...inM, ...D.orders].some((o) => GRP(o) === g));
    if (!names.length) return '';
    const GO = ['도금수출', '도금판매', '자동차', '자가', 'RM섹션 · 임가공'], gi = (g) => (GO.indexOf(g) < 0 ? 99 : GO.indexOf(g)); names.sort((a, b) => gi(a) - gi(b));   // 12/30 사용자 순서
    const cw = (g) => sum(inW.filter((o) => GRP(o) === g), req), cm = (g) => sum(inM.filter((o) => GRP(o) === g), req);
    return `<div class="d-gp" title="목표 = 선행관리 ${mo}월 ${w.f} 생산 계획(강종 · 그룹). 누계 = ${mo}월 ${w.f} 모든 차수(두 라인) 신청 톤"><div class="gh"><b>${mo}월 그룹별 생산량</b></div>${names.map((g) => { const t = tg[g] || 0, m = cm(g), pc = t > 0.5 ? Math.round(m / t * 100) : null;
      return `<div class="gi" style="--g:${GCL[g] || '#5b6b80'}"><span class="gn"><i></i>${esc(g)}</span><b><span data-k="g${esc(w.k + g)}" data-v="${cw(g)}">${n0(cw(g))}</span><small>톤</small></b><span class="gb"><u data-b="${esc(w.k + g)}" data-p="${pc == null ? 0 : Math.min(100, pc) / 100}" style="transform:scaleX(${pc == null ? 0 : Math.min(100, pc) / 100})"></u></span><span class="gm">${mo}월 ${n0(m)} / ${t > 0.5 ? n0(t) : '목표 없음'}${pc == null ? '' : ` <em>${pc}%</em>`}</span></div>`; }).join('')}</div>`;
  }
  // 12/30 사용자 '시안대로 올리기': 움직임 · 끌어다 놓기 켬(움직임 줄이기 설정이면 끔)
  const FX = true, RM = matchMedia('(prefers-reduced-motion: reduce)').matches, PV = {}, ease = (t) => 1 - Math.pow(1 - t, 3.2); let FLY = null, fxFirst = true;
  const tween = (ms, f) => { if (RM || document.hidden) return f(1); const t0 = performance.now(), st = (t) => { const q = Math.min(1, (t - t0) / ms); f(ease(q)); if (q < 1) requestAnimationFrame(st); }; f(0); requestAnimationFrame(st); };
  function flyPre(ids, k) { if (RM) return; const b = $('.d-wrap') && $('.d-wrap').getBoundingClientRect(); if (!b) return; FLY = { k, r: ids.map((i) => document.querySelector(`.d-t tbody tr[data-id="${CSS.escape(i)}"]`)).filter(Boolean).map((t) => t.getBoundingClientRect()).filter((r) => r.top > b.top - 10 && r.bottom < b.bottom + 20).slice(0, 10) }; }
  function fx() {
    const ns = $$('#app [data-k][data-v]'), bs = $$('#app [data-b][data-p]'), rs = $$('#app .ring[data-r]'), from = {}, to = {};
    ns.forEach((e) => { const k = 'n' + e.dataset.k; from[k] = k in PV ? PV[k] : 0; to[k] = +e.dataset.v; }); bs.forEach((e) => { const k = 'b' + e.dataset.b; from[k] = k in PV ? PV[k] : 0; to[k] = +e.dataset.p; }); rs.forEach((e) => { const k = 'r' + e.dataset.r; from[k] = k in PV ? PV[k] : 0; to[k] = +e.dataset.p; });
    const ch = Object.keys(to).some((k) => Math.abs(to[k] - from[k]) > 1e-6); Object.assign(PV, to); if (!ch) return;
    const paint = (q) => { ns.forEach((e) => { const k = 'n' + e.dataset.k; e.textContent = n0(from[k] + (to[k] - from[k]) * q); }); bs.forEach((e) => { const k = 'b' + e.dataset.b; e.style.transform = `scaleX(${from[k] + (to[k] - from[k]) * q})`; }); rs.forEach((e) => { const k = 'r' + e.dataset.r, v = from[k] + (to[k] - from[k]) * q; e.style.setProperty('--p', v); }); };
    const fl = FLY; FLY = null; let wait = 0;
    if (fl && fl.r.length) { const card = document.querySelector(`.d-wk[data-w="${CSS.escape(fl.k)}"]`); if (card) { const c = card.getBoundingClientRect(); wait = 380;
      fl.r.forEach((r, i) => { const d = document.createElement('div'); d.className = 'd-fly'; Object.assign(d.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); document.body.appendChild(d);
        d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 0.9 }, { transform: `translate(${c.left + c.width / 2 - r.left - r.width / 2}px,${c.top + c.height / 2 - r.top - r.height / 2}px) scale(${Math.max(0.04, 60 / r.width)},0.4)`, opacity: 0.15 }], { duration: 420, delay: i * 25, easing: 'cubic-bezier(.5,0,.2,1)' }).onfinish = () => d.remove(); });
      card.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 300, delay: 360 }); } }
    paint(0); setTimeout(() => tween(fxFirst ? 900 : 620, paint), wait); fxFirst = false;
  }
  // 끌어다 놓기: 줄(체크돼 있으면 체크한 줄 전부)을 차수 카드에 놓으면 그 차수에 넣음. 입력 칸을 누를 때는 끌지 않음(글자 고르기가 되게)
  let DRAG = null;
  if (FX) $('#app').addEventListener('mousedown', (e) => { const tr = e.target.closest('.d-t tbody tr[data-id]'); if (tr) tr.draggable = !e.target.closest('input,select,button,textarea,label'); });
  $('#app').addEventListener('dragstart', (e) => { const tr = e.target.closest && e.target.closest('.d-t tbody tr[data-id]'); if (!tr) return; const id = tr.dataset.id; DRAG = ck.has(id) ? [...ck] : [id]; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', DRAG.length + '건'); document.body.classList.add('d-drag'); });
  $('#app').addEventListener('dragend', () => { DRAG = null; document.body.classList.remove('d-drag'); $$('.d-wk.drop').forEach((b) => b.classList.remove('drop')); });
  $('#app').addEventListener('dragover', (e) => { const b = DRAG && e.target.closest('.d-wk'); if (!b) return; e.preventDefault(); $$('.d-wk.drop').forEach((x) => x !== b && x.classList.remove('drop')); b.classList.add('drop'); });
  $('#app').addEventListener('drop', (e) => { const b = DRAG && e.target.closest('.d-wk'); if (!b) return; e.preventDefault(); const k = b.dataset.w, ids = DRAG; DRAG = null; b.classList.remove('drop');
    if (LK(k)) { say(`${WK[k].f} ${WK[k].n}는 마감된 차수입니다`); return; } if (fam(OD[ids[0]] && OD[ids[0]].f) !== WK[k].f) { say(`${WK[k].f} 차수에는 ${WK[k].f} 주문만 넣을 수 있습니다`); return; }
    flyPre(ids, k); const n = setW(ids.filter((i) => fam(OD[i].f) === WK[k].f), k); ck = new Set(); if (n) say(`${n}건을 ${WK[k].f} ${WK[k].n}에 넣었습니다`); draw(true); });
  function draw(keep) {
    dirty = dirtyIds().length;
    const sc = keep && $('.d-wrap') ? $('.d-wrap').scrollTop : 0, ws = D.weeks.filter((w) => w.l === line), w = WK[wk], pool = D.orders.filter((o) => inLine(o) && fam(o.f) === w.f), list = rows(), vis = new Set(list.map((o) => o.id)); ck = new Set([...ck].filter((i) => vis.has(i)));
    const opt = (k, all) => `<select data-f="${k}"><option value="">${all}</option>${[...new Set(pool.map((o) => o[k]).filter(Boolean))].sort().map((v) => `<option${F[k] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    // 소재 입고 칸(12/28 사용자 '포스코 진행 12/20 이건 뭐야' · '예상 입고 → 인도납기, 미입고 지우고 어떤 상태인지, 열연이면 열연 냉연이면 냉연'): 입고량 / 발주량, 안 들어온 것은 포스코 공정(가장 뒤처진 공정) + 인도납기(지났으면 빨강)
    const md2 = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8));
    const stage = (o) => o.stg || `${(o.sup || '발주').replace(/\(주\)|주식회사/g, '').trim()} 미입고`, st = (o) => { const late = o.dle && o.dle < D.today, dl = o.dle ? `인도납기 ${md2(o.dle)}${late ? ' 지남' : ''}` : '인도납기 없음';
      // 12/28 사용자 '연산강철 하나만 적혀 있으면 어쩌라는 건데 · 생산 중은 뭐가 생산인데': 이 칸은 소재 입고만 — 발주 없음 = 미발주, 다 들어옴 = 입고 완료, 일부 = 입고량 / 발주량, 안 들어옴 = 공정(없으면 업체명 미입고) / 인도납기
      if (!(o.pur > 0.05)) return `<td class="gs late" colspan="4" title="MES 주문 줄 · 소재 발주 표에 이 계약의 소재 발주번호가 없음">소재 발주번호 없음</td>`;
      const m = o.mp || {}, d8 = (d) => (+d.slice(4, 6)) + '/' + (+d.slice(6, 8)), done = o.ent > 0.05 && !(o.ri > 0.05), ing = done ? 0 : o.pu ? (o.ri || 0) : Math.max(0, o.pur - o.ent), ed = (m.ed || []).slice(-2);
      return `<td class="gs mc">${o.pu ? '-' : `<b>${n1(o.pur)}</b>`}${m.od ? `<small>${d8(m.od)} 발주</small>` : ''}</td>`
        + `<td class="mc${ing > 0.05 ? ' ing' : ' mu'}">${ing > 0.05 ? `<b>${n1(ing)}</b>${o.stg ? `<small>${esc(o.stg)}</small>` : ''}` : '-'}</td>`
        + `<td class="mc${late && !done ? ' late' : ''}">${o.dle ? md2(o.dle) + (late && !done ? '<small>지남</small>' : '') : '-'}</td>`
        + `<td class="mc${done ? ' ok' : ''}" title="입고 ${n1(o.ent)}톤 · 생산 ${n1(o.prod)}톤 · 지시 ${n1(o.wo)}톤 · 주문잔량 ${n1(o.tgt)}톤">${o.ent > 0.05 ? `<b>${n1(o.ent)}</b>${done ? '<em>완료</em>' : ''}${(o.prod || 0) + (o.wo || 0) > 0.05 ? `<small class="${o.ent - (o.prod || 0) - (o.wo || 0) < 0.05 ? 'rm0' : ''}">남은 소재 ${n1(Math.max(0, o.ent - (o.prod || 0) - (o.wo || 0)))}</small>` : ''}${ed.map(([d, v]) => `<small>${d8(d)} ${n1(v)}</small>`).join('')}` : '<span class="mu">-</span>'}</td>`; };
    const cT = sum(list.filter((o) => ck.has(o.id)), req), nSel = pool.filter((o) => SEL[o.id]).length, nDt = pool.filter((o) => DT[o.id]).length;
    const dgAt = () => String((D.s6 && D.s6.at) || D.at.orders || ''), dgOld = () => { const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/.exec(dgAt()); return m ? Math.floor((Date.now() - Date.UTC(+m[1], m[2] - 1, +m[3], m[4] - 9, +m[5])) / 3600e3) : 0; };   // 12/30 사용자 '컬러 대상재 사이트랑 비슷하게': 머리 = MES 기준 시각 · 화면 값
    $('#app').innerHTML = `<div class="d-top"><h1>도금 차수별 대상재 선정</h1><p class="d-asof${dgOld() >= 5 ? ' old' : ''}" title="MES 에서 받은 시각(주문진도 화면). 그 뒤에 바뀐 주문 · 작업지시 · 생산은 다음 자료부터 보입니다. 가동 일정 ${D.weeks.length ? md2(D.weeks.map((x) => x.a).sort()[0]) + '~' + md2(D.weeks.map((x) => x.b).sort().pop()) : '-'}">MES <b>${dgAt().slice(5).replace('-', '/')}</b> 기준${dgOld() >= 5 ? ` <i>${dgOld() >= 48 ? Math.floor(dgOld() / 24) + '일' : dgOld() + '시간'} 전 자료</i>` : ''}${D.s6 && D.s6.at ? '<em class="sv">화면 값</em>' : '<em class="sv no" title="MES 주문진도 화면을 아직 못 읽어 주문 · 생산 자료로 계산한 값입니다. MES 와 다를 수 있습니다.">계산값 · 화면 대조 전</em>'}</p><span class="sp"></span><span class="d-me">${X.saved ? `<i>마지막 저장 ${esc(X.saved)}</i>` : ''}<b>${esc(X.me)}</b>${SEE ? `<i>${[...SEE].map((g) => esc(g.replace('그룹', ''))).join(' · ')}</i>` : ''}<button class="d-link" id="out">나가기</button></span>${X.adm ? '<button class="d-btn" id="stat">입력 현황</button>' : ''}${X.adm ? '<button class="d-btn" id="cls">차수 마감</button>' : ''}<button class="d-btn" id="hist">조정 이력</button><button class="d-btn" id="xls">엑셀 받기</button><button class="d-btn pri" id="save"${dirty ? '' : ' disabled'}>저장${dirty ? ` ${dirty}건` : ''}</button></div>
      <div class="d-seg">${LN.map((l) => `<button data-l="${l}" aria-pressed="${l === line}">${l}<small>미정 ${D.orders.filter((o) => (o.l === l || o.l === '공용') && !SEL[o.id]).length}건</small></button>`).join('')}</div>
      <div class="d-wks" style="--n:${ws.length}">${ws.map((x) => { const s = ALL.filter((o) => SEL[o.id] === x.k), t = sum(s, req), p = x.cap ? Math.round(t / x.cap * 100) : 0;
        return `<button class="d-wk ${x.f}" data-w="${x.k}" aria-pressed="${x.k === wk}"><span class="ring" data-r="${esc(x.k)}" data-p="${Math.min(100, p)}" style="--p:${Math.min(100, p)}"><b>${p}%</b></span><span><h3><i>${x.f}</i>${x.n}${CLOSED.has(x.k) ? '<em class="clo">신청 마감</em>' : x.now ? '<em class="nowt">진행 중</em>' : dl(x) ? `<em class="dl">${dl(x)}</em>` : ''}</h3><p>${x.lab} · 가동 ${x.days}일 ${n0(x.h)}시간</p><div class="v"><span data-k="w${esc(x.k)}" data-v="${t}">${n0(t)}</span> <small>/ 가능 ${n0(x.cap)}톤</small>${t > x.cap ? `<em class="ov">초과 ${n0(t - x.cap)}</em>` : `<em>여유 ${n0(x.cap - t)}</em>`}</div><p>신청 ${s.length}건</p></span></button>`; }).join('')}</div>
      ${gband(w)}
      <div class="d-fl">${opt('grp', '그룹 전체')}${opt('man', '담당자 전체')}${opt('dst', '목적지 전체')}<input type="search" id="q" placeholder="계약번호 · 고객사" size="18" value="${esc(F.q)}">
        <div class="d-tg">${[['all', '전체'], ['sel', '이 차수 신청분'], ['none', '차수 미정'], ['nodt', '날짜 미입력']].map(([k, t]) => `<button data-v="${k}" aria-pressed="${F.view === k}">${t}</button>`).join('')}</div>
        <span class="sp"></span><span class="cnt">${w.f} ${list.length}건 · 주문잔량 ${n0(sum(list, (o) => o.tgt))}톤</span><button class="d-btn warn" id="clrW"${nSel ? '' : ' disabled'}>전체 차수 해제</button><button class="d-btn warn" id="clrD"${nDt ? '' : ' disabled'}>전체 날짜 해제</button></div>
      <section class="card" style="overflow:clip"><div class="d-wrap"><table class="d-t"><thead><tr><th rowspan="2"><input type="checkbox" id="all" ${list.length && list.every((o) => ck.has(o.id)) ? 'checked' : ''} title="보이는 주문 전부"></th><th rowspan="2">신청 차수</th><th rowspan="2">입항일 · 출하일<br><small>(컬러 출하일 포함)</small></th><th rowspan="2">요청량<small>톤</small></th><th rowspan="2" class="gs">계약번호-행번</th><th rowspan="2">그룹</th><th rowspan="2">담당자</th><th rowspan="2">강종</th><th rowspan="2">품명</th><th rowspan="2">두께×폭</th><th rowspan="2">도금량</th><th rowspan="2">후처리</th><th rowspan="2">도유</th><th rowspan="2" class="elc">고객사</th><th rowspan="2" class="ell">최종고객사</th><th rowspan="2" class="eld">목적지</th><th rowspan="2" class="gs">주문량</th><th rowspan="2">주문잔량</th><th class="gs mh" colspan="4">소재 입고</th></tr><tr class="h2"><th class="gs">발주</th><th>진행 중</th><th>인도납기</th><th>입고</th></tr></thead><tbody>
      ${list.map((o) => { const s = SEL[o.id]; return `<tr data-id="${esc(o.id)}" class="${ck.has(o.id) ? 'ck' : ''}${o.id === cur ? ' cur' : ''}"><td><input type="checkbox" class="c" ${ck.has(o.id) ? 'checked' : ''}></td><td>${s ? `<span class="pk ${s === wk ? 'on' : 'ot'}">${WK[s].l !== line ? WK[s].l + ' ' : ''}${WK[s].n}</span>` : '<span class="pk">미정</span>'}</td><td class="dt"><input type="text" class="d${DT[o.id] ? (DT[o.id] < D.today ? ' pa' : '') + (DT[o.id] === o.arr ? ' ms' : '') : ' no'}" title="${DT[o.id] && DT[o.id] === o.arr ? 'MES 입항일' + (o.dept ? ' · 출항일 ' + o.dept : '') + (DT[o.id] < D.today ? ' · 지난 날짜' : '') : [DT[o.id] && DT[o.id] < D.today ? '지난 날짜' : '', o.arr ? 'MES 입항일 ' + o.arr : ''].filter(Boolean).join(' · ')}" value="${DT[o.id] || ''}" placeholder="연-월-일" maxlength="10" inputmode="numeric" autocomplete="off"${LK(s) ? ' disabled' : ''}><button class="cal" tabindex="-1" title="달력에서 고르기"${LK(s) ? ' disabled' : ''}>▾</button></td><td><input class="q${req(o) > o.tgt + 0.05 ? ' ov' : ''}" value="${n1(req(o))}" inputmode="decimal"${req(o) > o.tgt + 0.05 ? ' title="주문잔량보다 많음"' : ''}${LK(s) ? ' disabled title="마감된 차수"' : ''}></td><td class="id gs">${esc(o.id)}</td><td>${esc(o.grp.replace('그룹', ''))}</td><td>${esc(o.man || '-')}</td><td><span class="chip ${fam(o.f)}">${o.f}</span></td><td>${esc(o.p || '-')}${o.pc ? `<i class="pc" title="MES 주문 품명 ${esc(o.pc)} — 컬러 제품 주문의 도금 공정">${esc(o.pc)}</i>` : ''}</td><td>${o.thk}×${n0(o.wdt)}</td><td title="주문 도금량 코드 ${esc(o.cot || '-')}">${esc(o.cotn || o.cot || '-')}</td><td>${esc(o.aft || '-')}</td><td>${esc(o.oil || '-')}</td><td class="el" title="${esc(o.cus || o.lc)}">${esc(o.cus || o.lc || '-')}</td><td class="el" title="${esc(o.lc)}">${esc(o.lc || '-')}</td><td class="el" title="${esc(o.dst)}">${esc(o.dst || '-')}</td><td class="gs">${n1(o.ord)}</td><td class="b" title="${o.scradd ? `주문량 ${n1(o.ord)} · 생산량 ${n1(o.prod)}으로 주문은 다 만들었고, MES 작업지시 대상 화면에 남은 소재 ${n1(o.tgt)}톤이 걸려 있음` : `주문량 ${n1(o.ord)} − 지시량 ${n1(o.wo)} − 생산량 ${n1(o.prod)}`}">${n1(o.scradd ? o.tgt : Math.max(0, o.ord - o.wo - o.prod))}${o.scradd ? '<small style="display:block;font-weight:500;color:var(--ink3)">남은 소재</small>' : ''}</td>${stm(o, st)}</tr>`; }).join('') || `<tr><td colspan="22" style="height:120px;color:var(--ink3)">조건에 맞는 주문이 없습니다${elsewhere()}</td></tr>`}</tbody></table></div></section>
      <p class="d-note">입항일 · 출하일(컬러 출하일 포함): 수출은 입항일, 내수는 출하일, 컬러로 가는 자가재는 컬러 출하일. 수출 주문은 MES 배선 입항일이 먼저 들어가 있음(파란 글자, 고치면 고친 값). 날짜는 연-월-일로 보이고 키보드로 칩니다(0120 · 1/20 · 20270120 모두 됨, Enter 는 아래 줄로). 줄을 누르면 체크, Shift 를 누른 채 누르면 사이 줄까지 체크됩니다. 키: Space 체크 · ↑↓ 줄 이동 · Shift+↑↓ 지나가며 체크 · Enter 고른 차수에 넣기 · Ctrl+Z 입력 취소 · Esc 체크 풀기.</p>
      ${ck.size ? `<div class="d-bar">체크 ${ck.size}건 ${n1(cT)}톤<button class="pri" id="put">${w.f} ${w.n}에 넣기</button><button id="oth">다른 차수 ⌄</button><button id="unw">차수 해제</button><i></i><label>${list.filter((o) => ck.has(o.id)).every((o) => o.exp) ? '입항일' : list.filter((o) => ck.has(o.id)).every((o) => !o.exp) ? '출하일' : '입항일 · 출하일'}</label><input type="text" id="bd" placeholder="연-월-일" maxlength="10" inputmode="numeric" autocomplete="off"><button class="cal" id="bcal" title="달력에서 고르기">▾</button><button id="setd">날짜 넣기</button><button id="und">날짜 해제</button><i></i><button id="unck">체크 풀기</button></div>` : ''}`;
    if (keep && $('.d-wrap')) $('.d-wrap').scrollTop = sc;
    fx();
  }
  const wide = (h, body) => { const g = document.createElement('dialog'); g.className = 'd-dlg d-wide'; g.innerHTML = `<div class="d-wh"><h3>${h}</h3><button class="d-btn" value="x">닫기</button></div><div class="d-wb">${body}</div>`; document.body.appendChild(g); g.addEventListener('click', (e) => { if (e.target.closest('button[value=x]') || e.target === g) { g.close(); g.remove(); } }); g.addEventListener('cancel', () => g.remove()); g.showModal(); return g; };
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0), touch = () => {}; let NEXT = null;
  // 날짜 읽기: 2027-01-20 · 20270120 · 270120 · 0120 · 1/20 · 1.20 · 27-1-20 → 연-월-일. 해를 안 쓰면 오늘 기준 두 달 전보다 이른 날은 다음 해로
  function norm(v) { v = String(v || '').trim(); if (!v) return ''; let y, m, d; const p = v.split(/[^0-9]+/).filter(Boolean);
    if (p.length === 1) { const s2 = p[0]; if (s2.length === 8) [y, m, d] = [+s2.slice(0, 4), +s2.slice(4, 6), +s2.slice(6)]; else if (s2.length === 6) [y, m, d] = [2000 + +s2.slice(0, 2), +s2.slice(2, 4), +s2.slice(4)]; else if (s2.length === 4 || s2.length === 3) [m, d] = [+s2.slice(0, s2.length - 2), +s2.slice(-2)]; else return ''; }
    else if (p.length === 2) [m, d] = [+p[0], +p[1]]; else if (p.length === 3) [y, m, d] = [+p[0] < 100 ? 2000 + +p[0] : +p[0], +p[1], +p[2]]; else return '';
    if (y == null) { const t0 = new Date(D.today + 'T00:00:00Z'); y = t0.getUTCFullYear(); if (Date.UTC(y, m - 1, d) < t0.getTime() - 60 * 864e5) y += 1; }
    const dt = new Date(Date.UTC(y, m - 1, d)); if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31) || dt.getUTCMonth() !== m - 1 || y < 2024 || y > 2035) return ''; return dt.toISOString().slice(0, 10); }
  const mark = (ids) => { if (ids.length) { UNDO.push(ids.map((i) => [i, SEL[i], DT[i], REQ[i]])); if (UNDO.length > 200) UNDO.shift(); } };
  const setW = (ids, k) => { ids = guard(ids, k); mark(ids); ids.forEach((i) => { if (k) SEL[i] = k; else delete SEL[i]; }); touch(ids.length); return ids.length; }, setD = (ids, d) => { ids = guard(ids); mark(ids); ids.forEach((i) => { if (d) DT[i] = d; else delete DT[i]; }); touch(ids.length); return ids.length; };
  document.addEventListener('click', async (e) => { const t = e.target; $$('.d-pop').forEach((x) => { if (!x.contains(t) && t.id !== 'oth') x.remove(); });
    const l = t.closest('.d-seg button'); if (l) { CACHE = null; line = l.dataset.l; wk = (D.weeks.find((w) => w.l === line && !CLOSED.has(w.k)) || D.weeks.find((w) => w.l === line && !w.now) || D.weeks.find((w) => w.l === line)).k; ck = new Set(); F = { grp: '', man: '', dst: '', q: '', view: 'all' }; return draw(); }
    const b = t.closest('.d-wk'); if (b) { CACHE = null; const f0 = WK[wk].f; wk = b.dataset.w; if (WK[wk].f !== f0) { ck = new Set(); F.grp = F.man = F.dst = ''; } return draw(); }
    const v = t.closest('.d-tg button'); if (v) { CACHE = null; F.view = v.dataset.v; return draw(); }
    const ids = [...ck];
    if (t.id === 'put') { if (LK(wk)) { say(`${WK[wk].f} ${WK[wk].n}는 마감된 차수입니다`); return; } flyPre(ids, wk); const n = setW(ids, wk); ck = new Set(); if (n) say(`${n}건을 ${WK[wk].f} ${WK[wk].n}에 넣었습니다`); return draw(true); }
    if (t.id === 'unw') { const n = setW(ids, ''); ck = new Set(); if (n) say(`${n}건 차수 해제`); return draw(true); }
    if (t.id === 'und') { const n = setD(ids, ''); if (n) say(`${n}건 날짜 해제`); return draw(true); }
    if (t.id === 'setd') { const d = norm($('#bd').value); if (!d) return say('날짜를 연-월-일로 넣으세요(예: 2027-01-20 또는 0120)'); const n = setD(ids, d); if (n) say(`${n}건에 ${+d.slice(5, 7)}/${+d.slice(8)} 넣음`); return draw(true); }
    if (t.id === 'unck') { ck = new Set(); return draw(true); }
    if (t.id === 'oth') { const r = t.getBoundingClientRect(), p = document.createElement('div'); p.className = 'd-pop'; p.innerHTML = D.weeks.filter((w) => w.f === WK[wk].f && (w.l === line || ids.every((i) => OD[i].l === '공용')) && w.k !== wk).map((w) => `<button data-pw="${w.k}">${w.l} ${w.f} ${w.n} · ${w.lab}</button>`).join('') || '<button disabled>같은 강종의 다른 차수 없음</button>'; document.body.appendChild(p); p.style.left = r.left + 'px'; p.style.top = (r.top - p.offsetHeight - 8) + 'px'; return; }
    const pw = t.closest('[data-pw]'); if (pw) { const n_ = setW(ids, pw.dataset.pw); ck = new Set(); $$('.d-pop').forEach((x) => x.remove()); if (n_) say(`${n_}건을 ${WK[pw.dataset.pw].n}에 넣었습니다`); return draw(true); }
    if (t.id === 'clrW') { const a = D.orders.filter((o) => inLine(o) && fam(o.f) === WK[wk].f && SEL[o.id]).map((o) => o.id); if (await ask('전체 차수 해제', `${line} ${WK[wk].f} 주문 ${a.length}건의 신청 차수를 모두 풉니다. 저장을 누르기 전에는 되돌릴 수 있습니다.`, '해제')) { setW(a, ''); ck = new Set(); say(`${a.length}건 차수 해제`); draw(true); } return; }
    if (t.id === 'clrD') { const a = D.orders.filter((o) => inLine(o) && fam(o.f) === WK[wk].f && DT[o.id]).map((o) => o.id); if (await ask('전체 날짜 해제', `${line} ${WK[wk].f} 주문 ${a.length}건의 입항일 · 출하일을 모두 비웁니다. 미리 채워 둔 입항일도 지워집니다.`, '해제')) { setD(a, ''); say(`${a.length}건 날짜 해제`); draw(true); } return; }
    if (t.id === 'all') { const list = rows(); if (t.checked) list.forEach((o) => ck.add(o.id)); else ck = new Set(); return draw(true); }
    if (t.id === 'save') { const ids = dirtyIds(); if (!ids.length || t.disabled) return; t.disabled = true; t.textContent = '저장 중';
      try { const cf = await X.sync(ids); if (cf.length && !(await ask(`그사이 다른 사람이 바꾼 주문 ${cf.length}건`, cf.slice(0, 8).map(([id, w]) => `${esc(id)} · ${esc(w)}`).join('<br>') + '<br>내 값으로 덮어씁니다.', '내 값으로 저장'))) return draw(true);
        const ch = dirtyIds().map((id) => { const c = cv(id), z = !c.w && c.d === dflt(OD[id]) && c.q == null; return [id, B[id] || null, z ? null : c]; }); await X.save(ch); say(`${ch.length}건 저장했습니다`); } catch (x) { alert(x.message || '저장 실패'); }
      return draw(true); }
    if (t.id === 'out') { if (dirtyIds().length && !(await ask('나가기', `저장 안 한 변경 ${dirtyIds().length}건이 있습니다.`, '나가기'))) return; return X.out(); }
    if (t.id === 'hist') { const vt = (v) => (v ? [v.w && WK[v.w] ? `${WK[v.w].l} ${WK[v.w].f} ${WK[v.w].n}` : v.w ? '지난 차수' : '차수 미정', v.d || '', v.q != null ? n1(v.q) + '톤' : ''].filter(Boolean).join(' · ') : '미정'), rs = []; for (const r of [...X.log].reverse()) for (const [id, fr, to] of r.ch) { if (!OD[id] || (SEE && !D.orders.includes(OD[id]))) continue; rs.push(`<tr><td>${esc(r.at)}</td><td>${esc(r.who)}</td><td class="id">${esc(id)}</td><td>${esc(OD[id].man || '-')}</td><td>${esc(vt(fr))}</td><td>${esc(vt(to))}</td></tr>`); if (rs.length >= 400) break; }
      return wide('조정 이력', rs.length ? `<table class="d-t"><thead><tr><th>시각</th><th>저장한 사람</th><th>계약번호-행번</th><th>담당자</th><th>전</th><th>후</th></tr></thead><tbody>${rs.join('')}</tbody></table>` : '<p class="d-note">저장된 변경이 없습니다</p>'); }
    if (t.id === 'scr') { const K = { only: 'MES 화면에만 있음', ton: '소재 톤 다름', more: 'MES 화면에 소재 없음', end: '종결 주문에 걸린 소재' }, rs = D.scr.diff.slice().sort((a, b) => Object.keys(K).indexOf(a.k) - Object.keys(K).indexOf(b.k) || Math.abs(b.scr - b.site) - Math.abs(a.scr - a.site));
      return wide(`MES 화면 대조 ${esc(D.scr.at.slice(5).replace('-', '/'))} · 계약 ${n0(D.scr.n)} · 같음 ${n0(D.scr.same)} · 다름 ${n0(rs.length)}`, `<p class="d-note">MES 화면 = 도금 작업지시 대상 선정에 걸린 소재 코일 중량 합 · 사이트 = 입고 − 생산 − 지시${D.scr.add && D.scr.add.length ? ` · 사이트에 MES 화면 기준으로 넣은 주문 ${D.scr.add.map(esc).join(', ')}` : ''}</p>${rs.length ? `<table class="d-t"><thead><tr><th>구분</th><th>계약번호-행번</th><th>라인</th><th>MES 화면 소재(톤)</th><th>사이트 입고 남음(톤)</th><th>차이(톤)</th></tr></thead><tbody>${rs.map((r, i) => `<tr><td${i && rs[i - 1].k === r.k ? ' style="color:var(--ink3)"' : ' class="b"'}>${K[r.k]}</td><td class="id">${esc(r.id)}</td><td>${esc(r.l || '-')}</td><td>${n1(r.scr)}</td><td>${n1(r.site)}</td><td class="late">${n1(r.scr - r.site)}</td></tr>`).join('')}</tbody></table>` : '<p class="d-note">다른 계약이 없습니다</p>'}`); }
    if (t.id === 's6') { const gN = {}; (D.s6.drop || []).forEach((r) => { gN[r[1]] = (gN[r[1]] || 0) + 1; }); const nx = (D.s6.drop || []).slice().sort((a, b) => gN[b[1]] - gN[a[1]] || a[1].localeCompare(b[1]) || b[5] - a[5]), fx = (D.s6.fix || []).slice().sort((a, b) => Math.abs(b[3] - b[2]) - Math.abs(a[3] - a[2])), on = ALL.filter((o) => o.s6add).map((o) => [o.id, o.l, o.ord, o.prod, o.wo]);
      const tb = (h, rs) => `<table class="d-t"><thead><tr>${h.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rs.join('')}</tbody></table>`;
      return wide(`MES 주문진도 대조 ${esc(D.s6.at.slice(5).replace('-', '/'))}`, `<p class="d-note">MES 주문진도(미종결)와 계약마다 맞댐. 화면 값으로(정수 톤이라 1톤 안이면 원자료 값), 주문진도 미종결에 없는 주문은 대상에서 뺌</p>
        <h4>MES 주문진도에 없어 뺀 주문 ${n0(nx.length)}건 · ${n0(nx.reduce((a, r) => a + r[5], 0))}톤</h4>${nx.length ? tb(['까닭', '계약번호-행번', '그룹', '담당자', '납기', '주문잔량'], nx.map((r, i) => `<tr><td${i && nx[i - 1][1] === r[1] ? ' style="color:var(--ink3)"' : ' class="b"'}>${esc(r[1])}${i && nx[i - 1][1] === r[1] ? '' : ` ${gN[r[1]]}건 · ${n0(nx.filter((x) => x[1] === r[1]).reduce((a, x) => a + x[5], 0))}톤`}</td><td class="id">${esc(r[0])}</td><td>${esc(String(r[2]).replace('그룹', '') || '-')}</td><td>${esc(r[3] || '-')}</td><td>${esc(r[4] || '-')}</td><td>${n1(r[5])}</td></tr>`)) : '<p class="d-note">없습니다</p>'}
        <h4>화면 값으로 고친 수치 ${n0(fx.length)}건</h4>${fx.length ? tb(['계약번호-행번', '항목', '원자료(톤)', 'MES 주문진도(톤)', '차이(톤)'], fx.map((r) => `<tr><td class="id">${esc(r[0])}</td><td>${esc(r[1])}</td><td>${n1(r[2])}</td><td>${n1(r[3])}</td><td class="late">${n1(r[3] - r[2])}</td></tr>`)) : '<p class="d-note">없습니다</p>'}
        <h4>도금 주문진도 표에 없어 MES 주문진도 값으로 넣은 주문 ${n0(ALL.filter((o) => o.s6add).length)}건</h4>${on.length ? tb(['계약번호-행번', '라인', '주문량', '생산량', '지시량', '남은 양'], on.map((r) => `<tr><td class="id">${esc(r[0])}</td><td>${esc(r[1] || '-')}</td><td>${n1(r[2])}</td><td>${n1(r[3])}</td><td>${n1(r[4])}</td><td class="b">${n1(r[2] - r[3] - r[4])}</td></tr>`)) : '<p class="d-note">없습니다</p>'}`); }
    if (t.id === 'cls' && X.adm) { const c = X.close || { weeks: [], open: [] }, why = (w) => (DEAD[w.k] === 'now' ? '정해 둔 마감(지금)' : DEAD[w.k] ? dl(w) : w.b < D.today ? '끝난 차수' : '');
      const g = wide('차수 마감', `<p class="d-note">마감된 차수는 담당자가 신청 · 날짜 · 요청량을 고칠 수 없습니다(관리자는 고칠 수 있음). 정해 둔 마감: 1CGL AZ 1월 1차 · 2CGL AL 1월 1차 지금 · 1CGL AL 1월 1차 · 2CGL MAC 1월 1차 1/7 13시</p><table class="d-t"><thead><tr><th>라인</th><th>차수</th><th>기간</th><th>상태</th><th>까닭</th><th></th></tr></thead><tbody>${D.weeks.map((w) => `<tr><td>${esc(w.l)}</td><td>${esc(w.f)} ${esc(w.n)}</td><td>${esc(w.lab)}</td><td class="${CLOSED.has(w.k) ? 'late' : ''}">${CLOSED.has(w.k) ? '마감' : '받는 중'}</td><td>${esc((c.open || []).includes(w.k) ? '관리자가 다시 엶' : (c.weeks || []).includes(w.k) ? '관리자가 마감' : why(w))}</td><td><button class="d-btn" data-cw="${esc(w.k)}">${CLOSED.has(w.k) ? '다시 열기' : '마감'}</button></td></tr>`).join('')}</tbody></table>`);
      g.addEventListener('click', async (e2) => { const b = e2.target.closest('[data-cw]'); if (!b) return; const k = b.dataset.cw, on = !CLOSED.has(k), cw = new Set(c.weeks || []), co = new Set(c.open || []); if (on) { cw.add(k); co.delete(k); } else { co.add(k); cw.delete(k); }
        b.disabled = true; try { X.close = { weeks: [...cw], open: [...co] }; await X.clSave(X.close); shut(); g.close(); g.remove(); say(`${WK[k].l} ${WK[k].f} ${WK[k].n} ${on ? '마감' : '다시 엶'}`); draw(true); } catch (x) { b.disabled = false; say(x.message); } }); return; }
    if (t.id === 'stat') { const m = {}; ALL.forEach((o) => { const k = o.grp + '|' + (o.man || '-'), r = m[k] || (m[k] = { g: o.grp, m: o.man || '-', n: 0, t: 0, s: 0, st: 0, d: 0 }); r.n++; r.t += o.tgt; if (SEL[o.id]) { r.s++; r.st += req(o); } if (DT[o.id]) r.d++; }); const rs = Object.values(m).sort((a, b) => a.g.localeCompare(b.g) || b.t - a.t);
      return wide('입력 현황', `<table class="d-t"><thead><tr><th>그룹</th><th>담당자</th><th>주문</th><th>주문잔량</th><th>차수 정함</th><th>신청량</th><th>차수 미정</th><th>날짜 입력</th></tr></thead><tbody>${rs.map((r, i) => `<tr><td${i && rs[i - 1].g === r.g ? ' style="color:var(--ink3)"' : ' class="b"'}>${esc(r.g.replace('그룹', ''))}</td><td>${esc(r.m)}</td><td>${r.n}</td><td>${n0(r.t)}</td><td class="b">${r.s}</td><td>${n0(r.st)}</td><td${r.n - r.s ? ' class="late"' : ''}>${r.n - r.s}</td><td>${r.d}</td></tr>`).join('')}</tbody></table>`); }
    if (t.id === 'xls') { const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', hd = ['라인', '신청 차수', '차수 기간', '입항일·출하일(컬러 출하일 포함)', '요청량', '계약번호-행번', '그룹', '담당자', '강종', '품명', '두께', '폭', '도금량', '후처리', '도유', '고객사', '최종고객사', '목적지', '주문량', '생산량', '주문잔량'];
      const L = rows().map((o) => { const w = WK[SEL[o.id]]; return [o.l, w ? `${w.l} ${w.f} ${w.n}` : '미정', w ? w.lab : '', DT[o.id] || '', req(o), o.id, o.grp, o.man, o.f, o.pc ? `${o.p} (주문 ${o.pc})` : o.p, o.thk, o.wdt, o.cotn || o.cot, o.aft, o.oil, o.cus || o.lc, o.lc, o.dst, o.ord, o.prod, o.tgt].map(q).join(','); });
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + hd.map(q).join(',') + '\n' + L.join('\n')], { type: 'text/csv' })); a.download = `도금_대상재_${WK[wk].l}_${WK[wk].f}_${WK[wk].n.replace(' ', '')}_${D.today}.csv`; say(`지금 보이는 ${L.length}줄을 받습니다`); document.body.appendChild(a); a.click(); a.remove(); return; }
    const cb = t.closest('button.cal'); if (cb) { const inp = cb.previousElementSibling, dp = $('#dp'), r = cb.getBoundingClientRect(); dp.style.left = r.left + 'px'; dp.style.top = r.bottom + 'px'; dp.value = norm(inp.value) || ''; dp.onchange = () => { inp.value = dp.value; inp.dispatchEvent(new Event('change', { bubbles: true })); }; try { dp.showPicker(); } catch (x) { dp.focus(); } return; }
    if (t.closest('input.q, input.d')) return;
    const tr = t.closest('.d-t tbody tr[data-id]'); if (tr) { const id = tr.dataset.id, list = rows().map((o) => o.id); if (e.shiftKey && last && list.includes(last)) { const a = list.indexOf(last), z = list.indexOf(id), on = !ck.has(id) || t.classList.contains('c'); list.slice(Math.min(a, z), Math.max(a, z) + 1).forEach((i) => (ck.has(last) ? ck.add(i) : ck.delete(i))); } else if (ck.has(id)) ck.delete(id); else ck.add(id); last = id; cur = id; return draw(true); }
  });
  document.addEventListener('change', (e) => { const t = e.target; if (t.dataset.f) { CACHE = null; F[t.dataset.f] = t.value; return draw(); }
    const tr = t.closest('tr[data-id]'); if (!tr) return; const id = tr.dataset.id;
    if (t.classList.contains('d')) { const d = t.value.trim() ? norm(t.value) : ''; if (t.value.trim() && !d) { say('날짜를 연-월-일로 넣으세요(예: 2027-01-20 또는 0120)'); t.value = DT[id] || ''; return; } if ((DT[id] || '') !== d) setD([id], d); const nx = NEXT; NEXT = null; draw(true); if (nx) { const e2 = $(`tr[data-id="${CSS.escape(nx)}"] input.d`); if (e2) { e2.focus(); e2.select(); } } return; }
    if (t.classList.contains('q') && LK(SEL[id])) { say('마감된 차수는 고칠 수 없습니다'); return draw(true); }
    if (t.classList.contains('q')) { const v = parseFloat(t.value.replace(/,/g, '')); if (v > 0) { mark([id]); REQ[id] = Math.round(v * 10) / 10; touch(1); } else say('요청량은 0보다 큰 숫자로 넣으세요. 빼려면 차수 해제를 누르세요'); return draw(true); } });
  document.addEventListener('input', (e) => { if (e.target.id === 'q') { CACHE = null; F.q = e.target.value; const p = e.target.selectionStart; draw(); const q = $('#q'); q.focus(); q.setSelectionRange(p, p); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'bd' && e.target.value.trim()) { const d = norm(e.target.value); if (d) e.target.value = d; } });
  // 날짜 칸: Enter · ↓ = 아래 줄 날짜 칸, ↑ = 위 줄(12/28 사용자 '키보드로도 치게')
  document.addEventListener('keydown', (e) => { const t = e.target; if (t.id === 'bd' && e.key === 'Enter') { e.preventDefault(); t.dispatchEvent(new Event('change', { bubbles: true })); $('#setd').click(); return; }
    if (t.classList && t.classList.contains('d') && (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const tr = t.closest('tr'), to = e.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling; NEXT = to && to.dataset.id; if ((DT[tr.dataset.id] || '') !== t.value.trim()) t.dispatchEvent(new Event('change', { bubbles: true })); else { NEXT = null; const e2 = to && $('input.d', to); if (e2) { e2.focus(); e2.select(); } } } }, true);
  // 컬러(mk.js)와 같은 키: Space = 지금 줄 체크(줄은 안 옮김), ↑↓ = 줄 이동, Shift+↑↓ = 지나가며 체크, Enter = 체크한 줄을 고른 차수에 넣기, Ctrl+Z = 저장 전 입력을 한 번씩 거꾸로
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== 'KeyZ' || document.querySelector('dialog[open]')) return;
    const a = document.activeElement; if (a && a.matches('input:not([type=checkbox])') && (a.id === 'q' || a.value !== a.defaultValue)) return;   // 글자를 치는 중이면 그 칸의 글자 취소(브라우저)에 맡김
    e.preventDefault(); if (e.repeat) return; const u = UNDO.pop(); if (!u) return say('취소할 입력이 없습니다');
    u.forEach(([i, w, d, q]) => { if (w) SEL[i] = w; else delete SEL[i]; if (d) DT[i] = d; else delete DT[i]; if (q != null) REQ[i] = q; else delete REQ[i]; }); CACHE = null; touch(0); say(`${u.length}건 입력 취소`); draw(true); });
  document.addEventListener('keydown', (e) => {
    const a = document.activeElement, typing = a && (a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox'));
    if (document.querySelector('dialog[open]') || typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const R = rows(); if (!R.length) return; let i = R.findIndex((o) => o.id === cur);
    const lk = (o) => LK(SEL[o.id]), tog = (o) => { if (lk(o)) return say('마감된 차수의 줄입니다'); if (ck.has(o.id)) ck.delete(o.id); else ck.add(o.id); };
    const show = () => { draw(true); const r = document.querySelector(`tr[data-id="${CSS.escape(cur)}"]`); if (r) r.scrollIntoView({ block: 'nearest' }); };
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); if (e.repeat) return; if (i < 0) i = 0; tog(R[i]); cur = R[i].id; last = cur; return show(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const dd = e.key === 'ArrowDown' ? 1 : -1;
      if (i < 0) { cur = R[0].id; return show(); }
      if (e.shiftKey && !lk(R[i])) ck.add(R[i].id);
      i = Math.max(0, Math.min(R.length - 1, i + dd)); cur = R[i].id; last = cur;
      if (e.shiftKey && !lk(R[i])) ck.add(R[i].id);
      return show(); }
    if (e.key === 'Enter' && ck.size) { e.preventDefault(); const b = document.getElementById('put'); if (b) b.click(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $$('.d-pop').forEach((x) => x.remove()); if (ck.size && !document.querySelector('dialog[open]')) { ck = new Set(); draw(true); } } });
  window.addEventListener('beforeunload', (e) => { if (dirtyIds().length) { e.preventDefault(); e.returnValue = ''; } });
  window.DG = { SEL, DT, REQ, get ck() { return ck; }, rows, dirtyIds }; draw();
}
})();
