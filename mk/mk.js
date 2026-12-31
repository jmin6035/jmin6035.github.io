/* 주차별 대상재 선정(마케팅 배포 사이트) — 12/22 사용자
   '가동을 기준으로 주차별 대상재 선정 · 라인-그룹-품명별 이번 주 몇 톤 · 작업지시대상선정(SSCHC1010)을 라인별로 전부 · 마케팅이 주차 선택(1주차 2주차 …)
    · 일괄 선택 · 여러 개 한 번에 주차 선택 · 그룹 · 목적지 · 담당자 검색 및 필터 · 요청량 = 주문량 기본, 수정 가능 · 주 = 목~수(12/23 사용자, 전엔 수~화) · 맨 위에 몇 시 기준 자료인지'
   누가 여나 = 마케팅 담당자. 맨 처음 알고 싶은 것 = '이 라인 · 품명은 이번 주에 몇 톤 해야 하고, 내 주문 중 무엇을 몇 주차에 넣을까'.
   위 = 주차별 도넛 | 고른 주의 품명 칸(선택 / 가동계획 / 부족) — 품명 칸을 누르면 아래 목록이 그 품명으로 걸러짐. 아래 = 그 라인의 작업지시대상 주문 목록(주차 · 요청량 고침).
   자료 = published/wsel.enc.json(tools/wsel_data.py). 저장 = Supabase cgl_capcalc skey 'wsel'(암호화, 전원이 한 판, 바뀐 주문만 한 줄씩 기록 — 조정 이력에서 되돌림). 마감된 주(skey 'wsel_close')는 잠김.
   들어가기 = 이름 + 암호(이름이 담당자면 내 주문부터), 관리자 = 다른 암호(published/wsel_admin.enc.json 을 풀어야 열림): 입력 현황 · 주차 마감 · 메일 초안(mail.js) */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR');
  const cn = (s) => String(s || '').replace(/\(주\)|㈜|주식회사|\(유\)/g, '').trim();   // 표 안 회사 이름은 (주) 빼고 — 전체 이름은 마우스 올리면
  const md = (s) => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}${s.length > 10 ? ' ' + s.slice(11, 16) : ''}` : '-');
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const HD = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
  const LINES = ['1CCL', '2CCL', '3CCL', '4CCL'];
  const SK = /[?&]test=1/.test(location.search) ? 'wsel_test' : 'wsel';   // ?test=1 = 시험 저장 칸(실제 선택을 건드리지 않음)
  let PW = '', D = null, SEL = {}, DIRTY = new Set(), CLOSED = new Set(), SAVED = null;
  let line = '1CCL', pick = null, checked = new Set();
  const F = { grp: '', man: '', cus: '', lc: '', dst: '', p: '', tw: '', top: '', q: '', none: false };
  const F0 = () => Object.assign(F, { grp: '', man: '', cus: '', lc: '', dst: '', p: '', tw: '', top: '', q: '', none: false });

  // ---------- 자료 · 저장 ----------
  // 저장 = 전원이 한 판(12/22 사용자 '몇십 명이라 하나하나 저장본을 만들면 너무 많다'): 한 번 저장 = 바뀐 주문만 한 줄(state 'log': 누가 · 전 → 후, 전부 암호화). 화면 = 옛 저장본(state 'save') 위에 log 를 차례로 얹은 값
  let ME = '', ADM = null, BASE = {}, LOG = [], LAST = 0, SEEN = new Set(), RID = {}, CONF = new Map(), OKMAN = new Set(), LKEY = null;
  const kst = (t) => new Date(new Date(t).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  // 읽기 = 열쇠를 주소에 붙임(헤더로 보내면 브라우저가 받을 때마다 확인 요청을 한 번 더 함). 처음 열 때는 저장값 · 마감 · 이력을 한꺼번에 미리 받아 둠(PRE, 한 번만 씀) — 12/23 사용자 '로딩이 너무 오래 걸린다'
  const PRE = new Map(), get0 = async (q) => { const r = await fetch(`${API}?${q}&apikey=${KEY}`, { cache: 'no-store' }); if (!r.ok) throw new Error('저장된 값 불러오기 실패'); return r.json(); };
  const get = (q) => { const p = PRE.get(q); if (p) { PRE.delete(q); return p; } return get0(q); };
  const saveQ = (k) => `select=id,at,who,payload&skey=eq.${k}&state=eq.save&order=id.desc&limit=1`, logQ = (id) => `select=id,at,payload&skey=eq.${SK}&state=eq.log&id=gt.${id}&at=gte.${new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)}&order=id.asc&limit=1000`;
  const prefetch = () => { PRE.clear(); [saveQ(SK), saveQ(SK + '_close'), logQ(0)].forEach((q) => { const p = get0(q); p.catch(() => {}); PRE.set(q, p); }); };
  const post = async (o) => { const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal' }, HD), body: JSON.stringify(o) }); if (!r.ok) throw new Error('저장 실패 ' + r.status); };
  async function pull(skey) {
    const a = await get(saveQ(skey)); if (!a.length) return null;
    return { at: a[0].at, who: a[0].who || '', d: await GP.decryptJSON(JSON.parse(a[0].payload), PW) };
  }
  // log 는 줄이 많아 열쇠를 한 번만 만들어 씀(줄마다 60만 회를 돌리면 수십 초)
  const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const lkey = () => LKEY || (LKEY = crypto.subtle.importKey('raw', new TextEncoder().encode(PW), 'PBKDF2', false, ['deriveKey']).then((k) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('mk-wsel-log-v1'), iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])));
  const seal = async (o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return JSON.stringify({ iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lkey(), new TextEncoder().encode(JSON.stringify(o)))) }); };
  const unseal = async (t) => { const e = JSON.parse(t); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(e.iv) }, await lkey(), un64(e.ct)))); };
  const same = (a, b) => ((a && a.w) || '') === ((b && b.w) || '') && ((a && a.q) == null ? -1 : a.q) === ((b && b.q) == null ? -1 : b.q) && ((a && a.d) || '') === ((b && b.d) || '');
  async function logs(back) {                                           // 새 log 만 받아 얹음. 내가 고치는 중인 주문은 화면 값을 두고 CONF 에 적음 → 새로 받은 줄 수
    let n = 0;
    for (;;) {
      const a = await get(logQ(Math.max(0, LAST - (back || 0))));
      for (const r of a) {
        LAST = Math.max(LAST, r.id); if (SEEN.has(r.id)) continue; SEEN.add(r.id);
        let d; try { d = await unseal(r.payload); } catch (e) { continue; }
        n++; LOG.push({ id: r.id, at: r.at, who: d.who, ch: d.ch, rv: d.rv });
        for (const [id, , to] of d.ch) { if ((RID[id] || 0) > r.id) continue; RID[id] = r.id; if (to) BASE[id] = to; else delete BASE[id]; if (DIRTY.has(id)) { if (d.who !== ME) CONF.set(id, d.who); } else if (to) SEL[id] = { ...to }; else delete SEL[id]; }
      }
      if (a.length < 1000) break; back = 0;
    }
    LOG.sort((a, b) => a.id - b.id); if (LOG.length) { const e = LOG[LOG.length - 1]; SAVED = { at: e.at, who: e.who }; }
    return n;
  }
  // 켜 둔 화면도 새 자료로(12/23 사용자 '왜 어제 21:19가 끝이냐'): 5분마다 · 창으로 돌아올 때 주문 파일을 보고 바뀌었을 때만 다시 그림. 저장 안 한 변경은 그대로 둠
  let DSTAMP = '', dAt = 0, dBusy = false;
  const idle = () => { const a = document.activeElement; return !busy && !drag && !$('dialog[open]') && !checked.size && !(a && a.matches('input:not([type=checkbox]),select')); };
  async function fresh() {
    if (!D || dBusy || document.hidden || Date.now() - dAt < 5 * 60e3 || !idle()) return; dBusy = true; dAt = Date.now();
    try {
      const e = await (await fetch('../published/wsel.enc.json?t=' + Date.now(), { cache: 'no-store' })).json(); if ((e.created || e.ct) === DSTAMP) return;
      const d = addPast(await GP.decryptJSON(e, PW)), ap = sessionStorage.getItem('mk-apw'); let adm = null;
      if (ADM && ap) try { adm = await GP.decryptJSON(await (await fetch('../published/wsel_admin.enc.json?t=' + Date.now(), { cache: 'no-store' })).json(), ap); } catch (x) { /* 있던 것으로 */ }
      if (!idle()) { dAt = 0; return; }                                 // 받는 사이 누르기 시작했으면 다음 번에
      const wk0 = D.weeks[week] && D.weeks[week].k; d.ord = Object.fromEntries(d.orders.map((o) => [o.id, o])); D = d; DSTAMP = e.created || e.ct; if (adm) ADM = adm;
      week = Math.max(0, D.weeks.findIndex((w) => w.k === wk0)); if (!D.ord[cur]) cur = ''; draw(true);
    } catch (x) { /* 다음 번에 */ } finally { dBusy = false; }
  }
  setInterval(fresh, 60e3); document.addEventListener('visibilitychange', fresh);
  const CK = SK + '_close', closes = async () => { const c = await pull(CK); HAND = { weeks: (c && c.d && c.d.weeks) || [], open: (c && c.d && c.d.open) || [] }; shut(); };
  // 마감(12/23 사용자 '매주 수요일 13시에 마감하고, 이후 해당 주차는 수정 불가'): 주차 시작(목) 전날 13시가 지나면 저절로 잠김. 관리자가 미리 마감(weeks)하거나 다시 열 수 있음(open)
  let HAND = { weeks: [], open: [] };
  const due13 = (w) => new Date(w.k + 'T00:00:00+09:00').getTime() - 11 * 3600e3, past = (w) => Date.now() >= due13(w);
  function shut() { const c = new Set(D.weeks.filter((w) => (past(w) || HAND.weeks.includes(w.k)) && !HAND.open.includes(w.k)).map((w) => w.k)), ch = c.size !== CLOSED.size || [...c].some((k) => !CLOSED.has(k)); CLOSED = c; return ch; }
  const LK = (k) => !ADM && CLOSED.has(k);   // 12/29 사용자: 관리자는 마감된 주차도 넣기 · 해제 · 다른 주차로 옮기기 가능(담당자는 그대로 잠김)
  const nc = () => { let i = 0; while (i < D.weeks.length - 1 && past(D.weeks[i])) i++; return i; }, wM = (i) => new Date(new Date(D.weeks[i].a + 'T00:00:00Z').getTime() + 3 * 864e5).getUTCMonth() + 1, NP = (i) => !!(D.weeks[i] && D.weeks[i].np), wq = (i) => `${NP(i) ? wM(i) + '월 ' : ''}${Math.floor((new Date(new Date(D.weeks[i].a + 'T00:00:00Z').getTime() + 3 * 864e5).getUTCDate() - 1) / 7) + 1}주차`, wn = (i) => (i < nc() ? '확정' : wq(i));   // 12/28 검수 틀림: 번호 = 그 주가 든 달의 몇째 주(12/31~1/6 = 1주차, 1/7~1/13 = 2주차). 전엔 마감이 지나면 다음 주가 다시 1주차가 돼 메일의 '2주차'와 어긋남
  // 12/29 사용자 '관리자 사이트에서는 이미 지난 주차도 보이게': 관리자일 때만 지난 주차(D.past)를 주차 목록 앞에 붙임 — 주차별 가동계획 톤 · 일수도 같이
  function addPast(d) { const P = d.past; if (!ADM || !P || !P.weeks || !P.weeks.length || d.weeks.some((w) => w.k === P.weeks[0].k)) return d; const n = P.weeks.length, m = d.weeks.length, key = (t) => t.l + '|' + t.g + '|' + t.pk, M = new Map((P.targets || []).map((t) => [key(t), t])), z = (k) => Array(k).fill(0);
    d.targets.forEach((t) => { const q = M.get(key(t)); t.w = (q ? q.w : z(n)).concat(t.w); t.d = (q ? q.d : z(n)).concat(t.d || z(m)); M.delete(key(t)); }); M.forEach((q) => d.targets.push(Object.assign({}, q, { w: q.w.concat(z(m)), d: q.d.concat(z(m)) }))); d.weeks = P.weeks.concat(d.weeks); return d; }
  async function load() {
    const e = await (await fetch('../published/wsel.enc.json?t=' + Date.now(), { cache: 'no-store' })).json();
    DSTAMP = e.created || e.ct; D = addPast(await GP.decryptJSON(e, PW)); D.ord = Object.fromEntries(D.orders.map((o) => [o.id, o]));
    const [s] = await Promise.all([pull(SK), closes()]); BASE = (s && s.d && s.d.sel) || {}; SEL = JSON.parse(JSON.stringify(BASE)); SAVED = s ? { at: s.at, who: s.who } : null;
    await logs(); PRE.clear(); week = nc(); while (week < D.weeks.length - 1 && CLOSED.has(D.weeks[week].k)) week++;   // 12/28: 손으로 마감한 주는 건너뛰고 입력 중인 첫 주를 골라 둠
  }
  const who = () => (localStorage.getItem('mk-who') || '').trim();
  const wkN = (k) => { if (!k) return '미정'; const i = D.weeks.findIndex((w) => w.k === k); return i >= 0 ? `${wn(i)}` : `${md(k)} 주`; };
  const dT = (t) => { const x = new Date(t + 9 * 3600e3); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}(${'일월화수목금토'[x.getUTCDay()]}) ${x.getUTCHours()}시`; };
  const vT = (v) => (v ? wkN(v.w) + (v.q != null ? ` ${n1(v.q)}톤` : '') + (v.d ? ` 입항 ${md(v.d)}` : '') : '미정');
  // 묻는 창(고르면 그 값) · 넓은 창
  function ask(html, btn) { return new Promise((ok) => { const g = document.createElement('dialog'); g.className = 'dq'; g.innerHTML = `<div>${html}</div><p>${btn.map((b, i) => `<button data-v="${i}"${i ? '' : ' class="mk-pri"'}>${b}</button>`).join('')}</p>`; g.addEventListener('click', (e) => { if (e.target.dataset.v != null) g.close(e.target.dataset.v); }); g.addEventListener('close', () => { g.remove(); ok(g.returnValue === '' ? -1 : +g.returnValue); }); document.body.appendChild(g); g.showModal(); }); }
  const oT = (id) => { const o = D.ord[id]; return `<b>${esc(id)}</b> ${o ? esc(o.p) + ' ' + esc(cn(o.cus)) : ''}`; };
  let busy = false;
  async function save() {
    if (busy || !DIRTY.size) return; busy = true; const b = $('#mk-save'); b.disabled = true; b.textContent = '저장 중';
    try {
      await Promise.all([logs(10), closes()]);
      const cf = [...CONF].filter(([id]) => DIRTY.has(id) && !same(SEL[id], BASE[id]));
      if (cf.length) {
        const v = await ask(`<h3>그사이 다른 사람이 바꾼 주문 ${cf.length}건</h3><ul>${cf.slice(0, 12).map(([id, w]) => `<li>${oT(id)}<br>${esc(w)} 저장: ${vT(BASE[id])}, 내 값: ${vT(SEL[id])}</li>`).join('')}</ul>`, ['내 값으로 저장', '저장된 값 유지', '취소']);
        if (v < 0 || v === 2) { busy = false; return draw(true); }
        if (v === 1) cf.forEach(([id]) => { DIRTY.delete(id); if (BASE[id]) SEL[id] = { ...BASE[id] }; else delete SEL[id]; });
      }
      const lk = [...DIRTY].filter((id) => !same(SEL[id], BASE[id]) && [SEL[id], BASE[id]].some((x) => x && LK(x.w)));   // 고치는 사이 마감된 주
      lk.forEach((id) => { DIRTY.delete(id); if (BASE[id]) SEL[id] = { ...BASE[id] }; else delete SEL[id]; });
      const ch = [...DIRTY].filter((id) => !same(SEL[id], BASE[id])).map((id) => [id, BASE[id] || null, SEL[id] || null]);
      if (ch.length) await post({ who: 'mk', skey: SK, state: 'log', payload: await seal({ who: ME, ch }) });
      DIRTY = new Set(); CONF = new Map(); UNDO = []; await logs(10);
      if (lk.length) await ask(`<h3>마감된 주차라 저장하지 않은 주문 ${lk.length}건</h3><ul>${lk.slice(0, 12).map((id) => `<li>${oT(id)}</li>`).join('')}</ul>`, ['확인']);
    } catch (x) { alert(x.message || '저장 실패'); }
    busy = false; draw(true);
  }
  // 12/23 사용자 '이미 저장된 건 어쩔 수 없고 방금 저장한 걸 취소 · 체크해 놓은 것도 해제': 초기화 = 체크 + 저장 안 한 변경만 마지막 저장 상태로 / 저장 취소 = 내가 마지막으로 저장한 것만 저장 전으로
  async function reset() { const n = DIRTY.size; if (n && (await ask(`<h3>저장 안 한 변경 ${n}건을 취소할까요?</h3><p class="dt">${checked.size ? `체크 ${checked.size}건도 풀리고, ` : ''}마지막으로 저장한 상태로 돌아갑니다. 이미 저장한 것은 그대로입니다.</p>`, ['초기화', '닫기'])) !== 0) return; DIRTY.forEach((id) => { if (BASE[id]) SEL[id] = { ...BASE[id] }; else delete SEL[id]; }); DIRTY = new Set(); CONF = new Map(); UNDO = []; checked = new Set(); draw(true); }
  const stop = (c) => { const now = BASE[c[0]]; return !D.ord[c[0]] ? '주문 종결' : !same(now, c[2]) ? '이후 변경' : [c[1], c[2]].some((x) => x && LK(x.w)) ? '마감' : DIRTY.has(c[0]) ? '수정 중' : ''; };   // 되돌릴 수 없는 까닭
  const undo = async (ent, cs) => { await logs(10); const ok = cs.filter((c) => !stop(c)); if (ok.length) await post({ who: 'mk', skey: SK, state: 'log', payload: await seal({ who: ME, rv: ent.id, ch: ok.map((c) => [c[0], c[2], c[1]]) }) }); await logs(10); };
  const lastMine = () => { for (let i = LOG.length - 1; i >= 0; i--) if (LOG[i].who === ME && !LOG[i].rv) { const e = LOG[i]; return Date.now() - new Date(e.at) < 12 * 3600e3 && e.ch.some((c) => !stop(c)) ? e : null; } return null; };
  async function unsave() {
    const e = lastMine(); if (!e || busy) return; const cs = e.ch.filter((c) => !stop(c)), x = e.ch.length - cs.length;
    const v = await ask(`<h3>방금 저장한 ${cs.length}건을 취소할까요?</h3><p class="dt">${kst(e.at).slice(11)}에 저장한 것만 저장 전으로 돌아갑니다. 그 전에 저장한 것은 그대로입니다.${x ? ` 이후에 바뀌었거나 마감된 ${x}건은 그대로 둡니다.` : ''}</p><ul>${cs.slice(0, 8).map((c) => `<li>${oT(c[0])}<br>${vT(c[2])} → ${vT(c[1])}</li>`).join('')}${cs.length > 8 ? `<li>외 ${cs.length - 8}건</li>` : ''}</ul>`, ['저장 취소', '닫기']); if (v !== 0) return;
    busy = true; try { await undo(e, cs); } catch (y) { alert(y.message); } busy = false; draw(true);
  }
  // 1분마다 다른 사람이 저장한 것만 받아 옴(창이 보이고, 입력 · 끌기 · 창 열림이 아닐 때만 다시 그림)
  setInterval(async () => { if (!D || busy || document.hidden) return; try { const c_ = shut(); if ((await logs()) || c_) { const a = document.activeElement; if (!drag && !$('dialog[open]') && !(a && a.matches('input:not([type=checkbox]),select'))) draw(true); else late = true; } } catch (e) { /* 다음 번에 */ } }, 60000);
  let late = false; document.addEventListener('focusout', () => { if (late) setTimeout(() => { if (late && !$('dialog[open]') && !drag && !$('input:focus,select:focus')) { late = false; draw(true); } }, 200); });

  // ---------- 계산 ----------
  const tg = (o) => (o.tgt != null ? o.tgt : Math.max(0, o.rem));                 // 미지시량 = 아직 작업지시가 안 내려간 양(12/22 사용자 '작업지시 내려간 것은 빼야')
  // 지금 주차 목록에 없는 주(지나간 주 · 12/23 수~화 → 목~수로 바뀌기 전 주)로 저장된 값은 미정으로 봄
  const live = (s) => !!s && (!s.w || D.weeks.some((w) => w.k === s.w));
  const dOf = (o) => (live(SEL[o.id]) && SEL[o.id].d) || '';
  const req = (o) => { const s = SEL[o.id]; return !live(s) || s.q == null ? tg(o) : o.wo > 0 || (s.b != null && s.q <= s.b + 0.05) ? Math.min(s.q, tg(o)) : s.q; };   // b = 요청량을 고칠 때 지시할 수 있던 양. 그 뒤 작업지시가 내려가 줄면 요청량도 그 아래로(12/23 사용자 '작업지시 내려간 거는 계속 빼야')      // 요청량 기본 = 주문잔량(12/22 사용자 '잔여량 기준으로 무조건')
  const wOf = (o) => (live(SEL[o.id]) && SEL[o.id].w) || '';
  const gkT = (g) => (g === '컬러건재' ? '건재' : g === '신수요개발' ? '수요' : '수출');   // 가동계획 그룹 → 주문을 붙이는 열쇠(같은 품명이라도 건재 주문과 수출 주문은 따로)
  // 조회 권한(12/23 사용자 명단): D.acl = {이름: [그룹 …] | ['전체']}(암호화 자료 안에만). 볼 수 있는 주문 = 내 그룹 전부 + 내 담당 주문. 화면에서 가리는 것이지 자료를 나눈 것은 아님
  const MY = () => (ADM || !D.acl ? ['전체'] : [].concat(D.acl[ME] || []));
  const all_ = () => MY().includes('전체');
  const see = (o) => { const g = MY(); return g.includes('전체') || g.includes(o.grp) || o.man === ME; };
  const seeG = () => (all_() ? null : new Set(D.orders.filter(see).map(gkO).concat(MY().map((g) => gkO({ grp: g })))));   // 품명 칸 · 주차 톤에 넣을 그룹(내 담당 주문이 다른 그룹이면 그 그룹도)
  const gkO = (o) => (o.grp === '컬러건재' ? '건재' : o.grp === '수요개발' ? '수요' : '수출');
  function chosen(l, gk, pk) {                                          // 라인 · 그룹 · 품명 → 주차별 선택 톤
    const a = D.weeks.map(() => 0);
    for (const o of D.orders) if (o.l === l && o.pk === pk && gkO(o) === gk) { const i = D.weeks.findIndex((w) => w.k === wOf(o)); if (i >= 0) a[i] += req(o); }
    return a;
  }
  function setSel(id, patch) {
    const o = D.ord[id], cur = Object.assign({}, live(SEL[id]) ? SEL[id] : {});
    Object.assign(cur, patch);
    if (patch.q != null) cur.b = tg(o);
    if (cur.q != null && Math.abs(cur.q - tg(o)) < 0.05) { delete cur.q; delete cur.b; }
    if (!cur.d) delete cur.d;
    if (!cur.w && cur.q == null && !cur.d) delete SEL[id]; else SEL[id] = cur;
    DIRTY.add(id);
  }
  const locked = (o) => LK(wOf(o));
  // Ctrl+Z(12/23 사용자 '입력 후 컨트롤 z') = 저장 전 입력을 한 번씩 거꾸로. 여러 건을 한꺼번에 넣은 것은 한 번에. 저장 · 초기화하면 비움(저장한 것은 '저장 취소')
  let UNDO = [];
  const mark = (ids) => { UNDO.push(ids.map((id) => [id, DIRTY.has(id), SEL[id] ? { ...SEL[id] } : null])); if (UNDO.length > 200) UNDO.shift(); };
  function undoKey() {
    const u = UNDO.pop(); if (!u) return toast('취소할 입력이 없습니다');
    const ok = u.filter(([id]) => D.ord[id]);
    ok.forEach(([id, d, v]) => { const x = d ? v : BASE[id]; if (x) SEL[id] = { ...x }; else delete SEL[id]; if (!d) { DIRTY.delete(id); CONF.delete(id); } });   // 고치기 전이 저장된 상태였으면 지금 저장돼 있는 값으로
    draw(true); toast(ok.length === 1 ? `입력 취소: ${ok[0][0]} → ${vT(SEL[ok[0][0]])}` : `입력 취소: ${ok.length}건`);
  }
  function toast(t) { $$('.mk-toast').forEach((x) => x.remove()); const e = document.createElement('div'); e.className = 'mk-toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 2200); }

  // ---------- 화면 ----------
  //   머리(자료 기준 시각 · 저장) → 라인 → 주차 도넛 6개(고른 톤 / 가동계획) → 고른 주의 품명 칸(누르면 그 품명만) → 주문 목록. 체크하면 아래에 버튼 띠
  //   12/22 사용자 'AI 티 · 딱딱하다 · 애니메이션 · 도넛' — taste-skill · impeccable · unslop 기준(색은 그룹에만, 움직임은 고른 톤이 바뀔 때만, 움직임 줄이기 설정이면 멈춤)
  let week = 0, cur = '';                                             // cur = 자판으로 움직이는 줄(12/22 사용자 '일일이 체크해야 하잖아 — 스페이스바로 체크')
  const GN = { 건재: '컬러건재', 수출: '컬러수출', 수요: '수요개발' };
  function rowsT() {                                                    // 이 라인의 목표 줄(같은 그룹 열쇠 · 같은 품명은 한 줄) + 주문만 있고 목표가 없는 품명은 뺌
    const W = D.weeks, M = new Map();
    const sg = seeG(), okG = (g) => !sg || sg.has(g);
    for (const t of D.targets) if (t.l === line && okG(gkT(t.g))) { const k = gkT(t.g) + '|' + t.pk, m = M.get(k) || { gk: gkT(t.g), gs: [], p: t.p, pk: t.pk, w: W.map(() => 0), dy: W.map(() => 0) }; if (!m.gs.includes(t.g)) m.gs.push(t.g); t.w.forEach((v, i) => (m.w[i] += v)); (t.d || []).forEach((v, i) => (m.dy[i] += v)); M.set(k, m); }
    for (const o of D.orders) if (o.l === line && wOf(o) && okG(gkO(o))) { const k = gkO(o) + '|' + o.pk; if (!M.has(k)) M.set(k, { gk: gkO(o), gs: [], p: o.p || '품명 없음', pk: o.pk, w: W.map(() => 0), dy: W.map(() => 0), ex: true }); }
    return [...M.values()].map((m) => Object.assign(m, { ch: chosen(line, m.gk, m.pk), sub: m.gk === '수출' ? [m.gs.includes('수출건재') ? '건재' : '', m.gs.some((g) => g.startsWith('수출가전')) ? '가전 ' + m.gs.filter((g) => g.startsWith('수출가전')).map((g) => g.replace('수출가전 ', '')).join('·') : ''].filter(Boolean).join(' · ') : '' }));
  }
  const pct = (v, c) => (v > 0.5 ? Math.round(c / v * 100) + '%' : c > 0.05 ? '계획 외' : '0%');
  // 12/28 사용자 '또 mes랑 안 맞는데': 사내 PC 가 멈춰 나흘 묵은 자료였는데 머리 시각만으로는 눈에 안 띔 → 5시간 넘으면 빨갛게 몇 시간 전인지
  const oldH = () => Math.floor((Date.now() - Date.parse(D.at.orders.replace(' ', 'T') + ':00+09:00')) / 36e5);
  function top() {
    const st = DIRTY.size ? `<span class="mk-state d">저장 안 한 변경 ${DIRTY.size}건</span>` : `<span class="mk-state">${SAVED ? `마지막 저장 ${md(kst(SAVED.at))} ${esc(SAVED.who)}` : '저장된 선택 없음'}</span>`;
    return `<header class="mk-top"><h1>주차별 대상재 선정</h1>
      <p class="mk-asof${oldH() >= 5 ? ' old' : ''}" title="MES 에서 받은 시각. 그 뒤에 바뀐 주문 · 작업지시 · 생산은 다음 자료부터 보입니다. 가동계획 ${md(D.at.plan)} 반영, ${esc(D.at.planSrc || '')}">MES <b>${md(D.at.orders)}</b> 기준${oldH() >= 5 ? ` <i>${oldH() >= 48 ? Math.floor(oldH() / 24) + '일' : oldH() + '시간'} 전 자료</i>` : ''}${D.at.src === 'screen' ? '<em class="sv">화면 값</em>' : '<em class="sv no" title="MES 작업지시 대상 선정 화면을 아직 못 읽어 작업지시 · 생산 자료로 계산한 값입니다. MES 와 다를 수 있습니다.">계산값 · 화면 대조 전</em>'}</p>
      <span class="mk-sp"></span>${st}
      <span class="mk-me"><b>${esc(ME)}</b>${ADM || !D.acl ? '' : `<span class="gp">${all_() ? '전 그룹' : MY().join(' · ')}</span>`}<button id="mk-out" class="mk-link">나가기</button></span>
      ${ADM ? '<button id="mk-adm" class="ht">관리</button>' : ''}<button id="mk-his" class="ht">조정 이력</button>${(D.wdone || []).some(see) ? `<button id="mk-wo" class="ht" title="확정된 작업지시가 내려간 주문(MES 기준). 미지시량이 남은 주문은 주문 목록에도 있음">지시 내려간 주문 ${(D.wdone || []).filter(see).length}건</button>` : ''}<button id="mk-xl" class="ht" title="고른 주문을 네 라인 전부 한 파일로">전 라인 엑셀</button>
      ${lastMine() ? '<button id="mk-uns" class="ht" title="내가 방금 저장한 것만 저장 전으로">저장 취소</button>' : ''}<button id="mk-save" class="mk-pri"${DIRTY.size ? '' : ' disabled'}>저장</button></header>`;
  }
  const SK_ = { w: (o) => wOf(o) || '9', q: (o) => req(o), cn: (o) => o.id, sq: (o) => +o.id.slice(o.id.lastIndexOf('-') + 1) || 0, man: (o) => o.man, tw: (o) => (o.thk || 0) * 1e7 + (o.wdt || 0), top: (o) => o.top || '', p: (o) => o.p || '',
    cus: (o) => o.cus || '', lc: (o) => o.lc || '', dst: (o) => o.dst || '', due: (o) => o.due || '9', ord: (o) => o.ord, wo: (o) => o.wo || 0, prod: (o) => o.prod || 0, rem: (o) => o.rem, mch: (o) => Math.min(o.mch, o.rem) };
  const TIP = { q: '기본값 = 주문잔량 − 지시량. 이보다 많으면 빨강', rem: '주문량 − 생산량(MES 1010 과 같음)', mch: '주문잔량 중 소재가 매치된 양', arr: '수출 = 입항일 · 내수 = 출하일(담당자가 입력)' };
  let sort = null;                                                      // {k, d: 1 오름 | -1 내림}
  const twT = (o) => `${o.thk || '-'}×${o.wdt || '-'}`;
  // 고른 주차에 선정된 주문이 맨 위(12/23 사용자). 라인 · 주차를 바꿀 때만 다시 잡음 — 입력할 때마다 줄이 튀지 않게
  let TOP = new Set(), topK = '';
  const topSet = () => { const w = D.weeks[week].k, k = line + w; if (k === topK) return; topK = k; TOP = new Set(D.orders.filter((o) => o.l === line && wOf(o) === w).map((o) => o.id)); };
  const topFirst = (R) => (TOP.size ? R.filter((o) => TOP.has(o.id)).concat(R.filter((o) => !TOP.has(o.id))) : R);
  function rowsNow() {
    const q = F.q.trim().toUpperCase();
    const R_ = D.orders.filter((o) => o.l === line && see(o)
      && (!pick || (o.pk === pick.pk && gkO(o) === pick.gk))
      && (!F.grp || o.grp === F.grp) && (!F.man || o.man === F.man) && (!F.dst || o.dst === F.dst) && (!F.p || o.p === F.p) && (!F.cus || o.cus === F.cus) && (!F.lc || o.lc === F.lc) && (!F.top || o.top === F.top) && (!F.tw || twT(o) === F.tw)
      && (!F.none || !wOf(o))
      && (!q || [o.id, o.cus, o.lc, o.man, o.dst, o.p, o.top, twT(o)].some((x) => String(x || '').toUpperCase().includes(q))));
    if (!sort) return topFirst(R_);
    const f = SK_[sort.k], d = sort.d;
    return topFirst(R_.map((o, i) => [f(o), i, o]).sort((x, y) => { const a = x[0], b = y[0], c = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'ko', { numeric: true }); return c ? c * d : x[1] - y[1]; }).map((x) => x[2]));
  }
  function bulkH(R) {
    const W = D.weeks, wkK = W[week].k, ck = R.filter((o) => checked.has(o.id)), ckT = ck.reduce((a, o) => a + req(o), 0);
    return `<div class="mk-bulk${ck.length ? ' on' : ''}"><b>${ck.length ? `체크 ${n0(ck.length)}건 ${n1(ckT)}톤` : '체크한 주문 없음'}</b>
      <button id="mk-apply" class="mk-pri" data-w="${wkK}"${ck.length && !LK(wkK) ? '' : ' disabled'}>${LK(wkK) ? '마감된 주차' : wn(week) + '에 넣기'}</button>
      <select id="mk-bw"${ck.length ? '' : ' disabled'}><option value="">다른 주차</option>${W.map((w, i) => (i === week ? '' : `<option value="${w.k}"${LK(w.k) ? ' disabled' : ''}>${wn(i)} ${w.lab}</option>`)).join('')}</select>
      <button id="mk-unw"${ck.some((o) => wOf(o) && !locked(o)) ? '' : ' disabled'} title="체크한 주문의 주차를 미정으로">주차 해제</button><i class="mk-bsep"></i><label for="mk-bd">입항일 · 출하일</label><input type="date" id="mk-bd" value="${BD}"${ck.length ? '' : ' disabled'}><button id="mk-setd"${ck.some((o) => !locked(o)) ? '' : ' disabled'} title="체크한 주문에 이 날짜를 한 번에">날짜 넣기</button><button id="mk-und"${ck.some((o) => dOf(o) && !locked(o)) ? '' : ' disabled'} title="체크한 주문의 날짜를 비움">날짜 해제</button><span class="mk-sp"></span>
      <span class="mk-cnt">조회 <b>${n0(R.length)}</b>건 <b>${n1(R.reduce((a, o) => a + req(o), 0))}</b>톤</span></div>`;
  }
  const footT = (R) => { const ck = R.filter((o) => checked.has(o.id)); return ck.length ? `체크 ${n0(ck.length)}건: 요청량 ${n1(ck.reduce((x, o) => x + req(o), 0))}, 주문량 ${n1(ck.reduce((x, o) => x + o.ord, 0))}, 주문잔량 ${n1(ck.reduce((x, o) => x + Math.max(0, o.rem), 0))}` : ''; };
  function touch() {                                                    // 체크 · 줄 이동 = 표를 다시 그리지 않고 바뀐 것만(12/22 사용자 '렉이 왜 이렇게 걸리노' — 누를 때마다 수백 줄을 통째로 다시 그렸음)
    const R = rowsNow(), b = $('.mk-scroll');
    for (const tr of $$('.mk-o tbody tr')) { const id = tr.dataset.id, on = checked.has(id); if (tr.classList.contains('sel') !== on) { tr.classList.toggle('sel', on); tr.firstElementChild.firstElementChild.checked = on; } const c = id === cur; if (tr.classList.contains('cur') !== c) tr.classList.toggle('cur', c); }
    const bk = $('.mk-bulk'); if (bk) { const a = bk.classList.contains('on'); bk.outerHTML = bulkH(R); const nb = $('.mk-bulk'); if (!a && nb.classList.contains('on')) nb.classList.add('in'); }
    const of = $('#mk-off'); if (of) of.disabled = !checked.size; const rs = $('#mk-rst'); if (rs) rs.disabled = !checked.size && !DIRTY.size;
    const ft = $('.mk-o tfoot td.ft'); if (ft) ft.textContent = footT(R);
    const cr = cur && $('.mk-o tr.cur'); if (cr && b) { const hd = 30, t = cr.offsetTop, bt = t + cr.offsetHeight + 30; if (t - hd < b.scrollTop) b.scrollTop = t - hd; else if (bt > b.scrollTop + b.clientHeight) b.scrollTop = bt - b.clientHeight; }
  }
  // 소재 입고 네 열(12/30): 구매 소재 = 소재 발주 기준 · 자가재 = 이어진 도금 계약 기준(발주 = 도금 주문량 · 진행 중 = 도금 미생산 · 인도납기 = 도금 생산 예정 · 입고 = 도금 생산)
  const d8 = (d) => (d && d.length >= 8 ? (+d.slice(4, 6)) + '/' + (+d.slice(6, 8)) : '-'), T8 = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
  const edT = (ed) => (ed.length <= 2 ? ed.map(([d, v]) => `<small>${d8(d)} ${n1(v)}</small>`).join('') : `<small>${d8(ed[0][0])}~${d8(ed[ed.length - 1][0])}</small><small>${ed.length}회 입고</small>`);
  function mpT(o) {
    const m = o.mp;
    if (!m) return '<td class="mc late" colspan="4">소재 발주번호 없음</td>';
    if (m.x) return `<td class="mc late" colspan="4">${m.sf ? '<em class="sf">자가재</em>' + esc(m.sf) + (m.x === 2 ? ' 도금 주문량 미등록' : ' 도금 주문 원장에 없음') : '발주번호 ' + esc(m.po) + ' 발주 내역 없음'}</td>`;
    const ing = m.sf ? (m.ig || 0) : m.dn ? 0 : Math.max(0, m.pu - m.en), late = !m.dn && m.dl && m.dl < T8;
    return `<td class="mc"${m.sf ? ` title="도금 계약 ${esc(m.sf)}"` : ''}>${m.sf || m.a1 ? '<em class="sf">자가재</em>' : ''}<b>${n1(m.pu)}</b>${m.sf ? '' : `<small>${m.od ? d8(m.od) + ' 발주' : ''}</small>`}</td>`
      + `<td class="mc${ing > 0.05 ? ' ing' : ' mu'}">${ing > 0.05 ? `<b>${n1(ing)}</b>${m.sf ? `<small>도금 미생산</small>${m.sg ? `<small class="wr" title="${esc(m.sg)}">${esc(m.sg.replace(/^도금 /, '').replace(/ [\d.,]+ \/ [\d.,]+$/, ''))}</small>` : ''}` : ''}` : '-'}</td>`
      + `<td class="mc${late ? ' late' : ''}">${m.dl ? d8(m.dl) + (late ? '<small>지남</small>' : m.dn_ ? `<small>${esc(m.dn_)}</small>` : '') : m.dw ? `${esc(m.dw)}<small>${esc(m.dn_ || '')}</small>` : '-'}</td>`
      + `<td class="mc${m.dn ? ' ok' : ''}">${m.en > 0.05 ? `<b>${n1(m.en)}</b>${m.dn ? `<em>${m.sf ? '도금 완료' : '완료'}</em>` : ''}${edT(m.ed || [])}` : '<span class="mu">-</span>'}</td>`;
  }
  function list() {
    topSet(); const R = rowsNow(), W = D.weeks, wkK = W[week].k;
    const opt = (k, lab) => {                                            // 고를 값 = 다른 필터까지 적용했을 때 남는 주문의 값만
      const keep_ = F[k]; F[k] = ''; const vs = k === 'tw' ? [...new Set(rowsNow().sort((a, b) => SK_.tw(b) - SK_.tw(a)).map(twT))] : [...new Set(rowsNow().map((o) => o[k]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ko')); F[k] = keep_; if (keep_ && !vs.includes(keep_)) vs.unshift(keep_);
      return `<select data-f="${k}" aria-label="${lab}" class="${F[k] ? 'on' : ''}"><option value="">${lab}</option>${vs.map((v) => `<option${F[k] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`; };
    // 12/30 사용자 '그냥 1주차로 바꾸고 색깔을 다르게 해서 구분되게': 확정 주차도 날짜 대신 n주차, 고른 주차마다 색(wc0~9, 검수 1342 '여섯 가지라 같은 색' → 열 가지), 달이 붙은 이름은 칸을 넓힘(lg). 이름이 겹치면(다른 달 같은 번호) 달을 앞에
    const wqU = (i) => (W.some((w, j) => j !== i && wq(j) === wq(i)) && !NP(i) ? wM(i) + '월 ' : '') + wq(i), wci = (o) => W.findIndex((w) => w.k === wOf(o));
    const wsel = (o) => `<select data-id="${esc(o.id)}" class="w${wOf(o) ? ' set wc' + (Math.max(0, wci(o)) % 10) + (/월/.test(wqU(Math.max(0, wci(o)))) ? ' lg' : '') : ''}"${locked(o) ? ' disabled' : ''}><option value="">미정</option>${W.map((w, i) => `<option value="${w.k}"${wOf(o) === w.k ? ' selected' : ''}${LK(w.k) && wOf(o) !== w.k ? ' disabled' : ''}>${wqU(i)}</option>`).join('')}</select>`;
    const any = pick || F.none || F.q || ['grp', 'man', 'cus', 'lc', 'dst', 'p', 'tw', 'top'].some((k) => F[k]);
    let h = `<div class="mk-f">${opt('grp', '그룹')}${opt('man', '담당자')}${opt('cus', '고객사')}${opt('lc', '최종고객사')}${opt('dst', '목적지')}${pick ? `<button id="mk-unpick" class="on" title="품명 필터 풀기">${esc(pick.p)} ×</button>` : opt('p', '품명')}${opt('tw', '두께×폭')}${opt('top', '상도코드')}
      <input type="text" id="mk-q" placeholder="계약번호, 고객사 찾기" value="${esc(F.q)}">
      <label class="mk-tg"><input type="checkbox" id="mk-none"${F.none ? ' checked' : ''}>주차 미정만</label>
      ${any ? '<button id="mk-f0" class="mk-link">필터 초기화</button>' : ''}<span class="mk-sp"></span><button id="mk-off"${checked.size ? '' : ' disabled'} title="체크한 줄을 모두 풀기(정한 주차는 그대로)">체크 일괄 해제</button><button id="mk-rst"${DIRTY.size || checked.size ? '' : ' disabled'} title="체크를 풀고, 저장 안 한 변경을 마지막 저장 상태로">초기화</button></div>`;
    h += bulkH(R);
    if (!R.length) return `<section class="mk-right">${h}<div class="mk-empty">${F.man && !pick && !F.q ? `${line}에는 ${esc(F.man)} 담당 주문이 없습니다. 다른 라인을 고르거나 필터를 초기화해 주세요.` : '조건에 맞는 주문이 없습니다.'}</div></section>`;
    h += `<div class="mk-scroll"><table class="mk-t mk-o"><thead><tr><th rowspan="2"></th>${[['w', '주차'], ['arr', '입항일 · 출하일'], ['q', '요청량'], ['cn', '계약번호'], ['sq', '행번'], ['man', '담당자'], ['tw', '두께×폭'], ['top', '상도코드'], ['p', '품명'], ['cus', '고객사'], ['lc', '최종고객사'], ['dst', '목적지'], ['ord', '주문량'], ['rem', '주문잔량']].map(([k, n]) => `<th rowspan="2" class="so${sort && sort.k === k ? ' on' : ''}" data-so="${k}" title="${TIP[k] || '누르면 정렬'}">${n}<i>${sort && sort.k === k ? (sort.d > 0 ? '▲' : '▼') : ''}</i></th>`).join('')}<th colspan="5" class="mh">소재 입고</th></tr><tr class="h2"><th>발주</th><th>진행 중</th><th>인도납기</th><th>입고</th><th class="so${sort && sort.k === 'mch' ? ' on' : ''}" data-so="mch" title="${TIP.mch}">매치<i>${sort && sort.k === 'mch' ? (sort.d > 0 ? '▲' : '▼') : ''}</i></th></tr></thead><tbody>`;
    const nTop = R.filter((o) => TOP.has(o.id)).length, last = nTop && nTop < R.length ? R[nTop - 1].id : '';
    for (const o of R) {
      const q = req(o), ov = q > tg(o) + 0.05, m = o.mch >= o.rem - 0.05;
      h += `<tr data-id="${esc(o.id)}" class="${checked.has(o.id) ? 'sel' : ''}${locked(o) ? ' lock' : ''}${cur === o.id ? ' cur' : ''}${o.id === last ? ' te' : ''}"><td><input type="checkbox" class="ck" data-id="${esc(o.id)}"${checked.has(o.id) ? ' checked' : ''}${locked(o) ? ' disabled' : ''}></td>
        <td>${wsel(o)}</td><td><input type="date" class="dt${dOf(o) ? ' set' : ''}" data-id="${esc(o.id)}" value="${dOf(o)}"${locked(o) ? ' disabled' : ''} title="납기 ${md(o.due)} · 수출 = 입항일 · 내수 = 출하일"></td><td><input class="q${ov ? ' ov' : ''}" data-id="${esc(o.id)}" value="${Math.round(q * 10) / 10}"${locked(o) ? ' disabled' : ''} title="${ov ? '주문잔량 − 지시량보다 많음' : ''}"></td>
        <td class="cn">${esc(o.id.slice(0, o.id.lastIndexOf('-')))}</td><td class="cn">${esc(o.id.slice(o.id.lastIndexOf('-') + 1))}</td><td>${esc(o.man)}</td><td>${twT(o)}</td><td>${esc(o.top || '-')}</td><td><b>${esc(o.p)}</b></td><td class="tx" title="${esc(o.cus)}">${esc(cn(o.cus))}</td><td class="tx" title="${esc(o.lc)}">${esc(cn(o.lc) || '-')}</td><td class="tx" title="${esc(o.dst)}">${esc(o.dst || '-')}</td>
        <td>${n1(o.ord)}</td><td class="tg" title="지시량 ${n1(o.wo || 0)} · 생산량 ${n1(o.prod || 0)}">${n1(o.rem)}</td>${mpT(o)}<td><span class="mk-m ${m ? 'ok' : o.mch > 0.05 || o.wo > 0.05 ? 'pt' : 'no'}"${o.mch > 0.05 || !(o.wo > 0.05) ? '' : ' title="작업지시 내려감 · 소재는 지시에 붙음"'}>${o.mch > 0.05 ? n1(Math.min(o.mch, o.rem)) : o.wo > 0.05 ? '지시 ' + n1(o.wo) : '미매치'}</span></td></tr>`;
    }
    return `<section class="mk-right">${h}</tbody><tfoot><tr><td colspan="3">합계 ${n0(R.length)}건</td><td>${n1(R.reduce((x, o) => x + req(o), 0))}</td><td colspan="9" class="ft">${esc(footT(R))}</td><td>${n1(R.reduce((x, o) => x + o.ord, 0))}</td><td>${n1(R.reduce((x, o) => x + Math.max(0, o.rem), 0))}</td><td colspan="4"></td><td>${n1(R.reduce((x, o) => x + Math.max(0, Math.min(o.mch, o.rem)), 0))}</td></tr></tfoot></table></div></section>`;
  }
  // ---------- 주차 도넛(12/22 사용자 '도넛 차트' · 9번 승인): 찬 색 = 고른 톤(그룹별), 주문을 끌어다 주차에 놓으면 날아가 들어감 ----------
  const RM = matchMedia('(prefers-reduced-motion:reduce)').matches, GC = { 건재: '#1d4ed8', 수출: '#00796b', 수요: '#c26a00' }   /* 12/23 사용자 '그룹 색 · 주 목표량 숫자 진하게' */;
  let pv = {}, fly = null, lastL = '', drag = null, first = true;
  const dyT = (v) => (v > 0.04 ? `<s class="dy"> / ${(Math.round(v * 10 + 1e-6) / 10).toFixed(1)}일</s>` : '');   // 생산일수 = 가동계획의 가동 분 ÷ 1,440(12/23 사용자 '톤 옆에 생산일수도 슬래쉬해서')
  const wkG = (T) => D.weeks.map((w, i) => { const g = { 건재: 0, 수출: 0, 수요: 0 }; T.forEach((t) => (g[t.gk] += t.ch[i])); return { v: T.reduce((a, t) => a + t.w[i], 0), d: T.reduce((a, t) => a + t.dy[i], 0), g, c: g.건재 + g.수출 + g.수요 }; });
  const TL = 2 * Math.PI * 40;
  function shape(i, z) {
    const arc = (n, g) => `<circle class="${n}" cx="52" cy="52" r="40" stroke="${GC[g]}"/>`;
    return `<svg viewBox="0 0 104 104" class="co" data-i="${i}"><g fill="none" stroke-width="14" transform="rotate(-90 52 52)"><circle cx="52" cy="52" r="40" stroke="#cbd3df"/>${arc('c0', '건재')}${arc('c1', '수출')}${arc('c2', '수요')}</g><text class="pc" x="52" y="59" text-anchor="middle"></text></svg>`;
  }
  const num = (k, v, sg) => `<span data-k="${k}" data-v="${v}" data-s="${sg ? 1 : ''}"></span>`;
  function weeksH(T) {
    const G = wkG(T), R = T.filter((t) => t.w[week] > 0.05 || t.ch[week] > 0.05).sort((a, b) => (a.w[week] < 0.05) - (b.w[week] < 0.05) || (a.gk === b.gk ? b.w[week] - a.w[week] || b.ch[week] - a.ch[week] : a.gk < b.gk ? -1 : 1));   // 계획에 있는 품명 먼저, 계획 외는 맨 뒤
    const gsU = ['건재', '수출', '수요'].filter((g) => T.some((t) => t.gk === g));
    return `
    <section class="cs"><div class="cs-h"><nav class="ln"><i class="ln-p"></i>${LINES.map((l) => `<button data-l="${l}" class="${l === line ? 'on' : ''}">${l}</button>`).join('')}</nav><div class="gt"><em>${wn(week)} ${NP(week) ? '신청' : '충당량'}</em>${gsU.map((g) => { const v = T.reduce((a, t) => a + (t.gk === g ? t.w[week] : 0), 0), c = G[week].g[g]; return `<span title="${GN[g]}: 정한 톤 / 가동계획 톤 / 가동계획 생산일수(가동시간 ÷ 24시간, 휴지 제외)"><i style="background:${GC[g]}"></i><u style="color:${GC[g]}">${GN[g]}</u><b>${n0(c)}</b>${NP(week) ? '톤' : ' / ' + n0(v) + '톤'}${dyT(T.reduce((a, t) => a + (t.gk === g ? t.dy[week] : 0), 0))}${v > 0.5 ? `<small class="${c - v < -0.5 ? 'lo' : ''}">${Math.round(c / v * 100)}%</small>` : ''}</span>`; }).join('')}</div></div>
      ${D.weeks.some((_, i) => NP(i)) ? `<div class="mo">${[...new Set(D.weeks.map((_, i) => wM(i)))].map((m) => `<button data-mon="${m}" class="${m === wM(week) ? 'on' : ''}">${m}월${D.weeks.some((_, i) => wM(i) === m && NP(i)) ? '<small>가동계획 미정 · 신청만</small>' : ''}</button>`).join('')}</div>` : ''}
      <div class="cw" style="grid-template-columns:repeat(${G.filter((_, i) => wM(i) === wM(week)).length},1fr)">${G.map((z, i) => wM(i) !== wM(week) ? '' : NP(i) ? `<button data-wi="${i}" data-drop="${D.weeks[i].k}" class="cb np${i === week ? ' on' : ''}" title="입력 마감 ${dT(due13(D.weeks[i]))}"><span class="cx"><span class="ct"><b>${wn(i)}</b><em>${D.weeks[i].lab}</em>${CLOSED.has(D.weeks[i].k) ? '<i class="cl">마감</i>' : ''}</span><span class="cq"><b>${num(`${line}w${i}`, z.c)}</b>톤 신청</span><span class="cg">가동계획 미정</span></span></button>` : `<button data-wi="${i}" data-drop="${D.weeks[i].k}" class="cb${i === week ? ' on' : ''}" title="입력 마감 ${dT(due13(D.weeks[i]))}">${shape(i, z)}<span class="cx"><span class="ct"><b>${wq(i)}</b><em>${D.weeks[i].lab}</em>${i < nc() ? '<i class="cl">확정</i>' : CLOSED.has(D.weeks[i].k) ? '<i class="cl">마감</i>' : ''}</span><span class="cq"><b>${num(`${line}w${i}`, z.c)}</b> / ${n0(z.v)}톤${dyT(z.d)}</span><span class="cg ${z.c - z.v < -0.5 ? 'lo' : 'ok'}">${z.v < 0.5 && z.c < 0.5 ? '&nbsp;' : z.c - z.v < -0.5 ? `부족 ${num(`${line}g${i}`, z.v - z.c)}` : z.c - z.v > 0.5 ? `계획 초과 ${num(`${line}g${i}`, z.c - z.v)}` : '계획 충족'}</span></span></button>`).join('')}</div></section>
    <section class="tl"${R.length ? ` style="max-width:${R.length * 370}px"` : ''}>${R.map((t) => { const on = pick && pick.pk === t.pk && pick.gk === t.gk, p = t.w[week] > 0.05 ? Math.min(1, t.ch[week] / t.w[week]) : 1, d = t.ch[week] - t.w[week]; return `<button class="mk-row tb${on ? ' on' : ''}" data-pk="${esc(t.pk)}" data-gk="${t.gk}" style="--g:${GC[t.gk]}"><i data-w="${line}${week}${t.gk}${esc(t.pk)}" data-p="${p}"></i><b class="nm">${esc(t.p)}</b><span>${GN[t.gk]}</span><strong>${num(`${line}${week}t${t.gk}${esc(t.pk)}`, t.ch[week])}<small>${t.w[week] < 0.05 ? '톤' : ' / ' + n0(t.w[week]) + dyT(t.dy[week])}</small></strong><em class="${d < -0.5 ? 'lo' : t.w[week] < 0.05 ? 'ex' : ''}">${NP(week) ? '신청' : t.w[week] < 0.05 ? '계획 외' : d < -0.5 ? `부족 ${n0(-d)}` : d > 0.5 ? `초과 ${n0(d)}` : '충족'}</em></button>`; }).join('') || (NP(week) ? `<p class="nt">${wn(week)}(${D.weeks[week].lab})은 가동계획이 아직 없습니다. 아래 주문에서 골라 신청만 할 수 있습니다.</p>` : `<p class="nt">${wn(week)}에는 ${line} 생산 계획이 없습니다.</p>`)}</section>`;
  }
  const ease = (t) => 1 - Math.pow(1 - t, 3.2);
  function tween(ms, f) { if (RM || document.hidden) return f(1); const t0 = performance.now(), s = (t) => { const p = Math.min(1, (t - t0) / ms); f(ease(p)); if (p < 1) requestAnimationFrame(s); }; f(0); requestAnimationFrame(s); }
  function fxPre(w) {                                                    // 넣기 직전: 날아갈 줄의 자리를 적어 둠
    if (w === '-') return; const b = $('.mk-scroll').getBoundingClientRect();
    fly = { w, r: $$('.mk-o tbody tr.sel').map((t) => ({ r: t.getBoundingClientRect(), id: t.dataset.id })).filter((x) => x.r.top > b.top - 10 && x.r.bottom < b.bottom + 20).slice(0, 10) };
  }
  function fxPost(T) {
    const L0 = line;                                                       // 움직이는 도중 라인을 바꿔도 이 그림은 제 라인 값으로 끝까지
    const G = wkG(T), np = {}, ns = $$('[data-k]'), bars = $$('.tb i[data-w]'), cs = $$('.co[data-i]'), wait = fly && !RM ? 380 : 0;
    const from = {}; ns.forEach((e) => { const k = e.dataset.k; from[k] = k in pv ? pv[k] : 0; np[k] = +e.dataset.v; }); bars.forEach((e) => { const k = 'b' + e.dataset.w; from[k] = k in pv ? pv[k] : 0; np[k] = +e.dataset.p; });
    cs.forEach((e) => { const i = +e.dataset.i, k = L0 + 'c' + i, z = G[i], s = Math.max(z.v, 1); from[k] = pv[k] || [0, 0, 0]; np[k] = [z.g.건재 / s, z.g.수출 / s, z.g.수요 / s]; });
    const paint = (p) => { ns.forEach((e) => { const k = e.dataset.k, a = from[k]; e.textContent = n0(a + (np[k] - a) * p); }); bars.forEach((e) => { const k = 'b' + e.dataset.w, a = from[k]; e.style.transform = `scaleX(${a + (np[k] - a) * p})`; });
      cs.forEach((e) => { const k = L0 + 'c' + e.dataset.i, z = G[+e.dataset.i], q = np[k].map((v, j) => from[k][j] + (v - from[k][j]) * p), tot = q[0] + q[1] + q[2], f = tot > 1 ? 1 / tot : 1; let at = 0;
        ['.c0', '.c1', '.c2'].forEach((n, j) => { const el = $(n, e), L = q[j] * f; const g = L > 0.02 && L < 0.98 ? 2 : 0; el.style.visibility = L > 0.002 ? 'visible' : 'hidden'; el.style.strokeDasharray = `${Math.max(0, L * TL - g)} ${TL}`; el.style.strokeDashoffset = -at * TL; at += L; });
        $('.pc', e.parentNode).textContent = z.v < 0.5 && z.c < 0.5 ? '-' : z.v < 0.5 ? '외' : Math.round(tot * 100) + '%'; }); };
    paint(0); setTimeout(() => tween(first ? 900 : 620, paint), wait); pv = Object.assign(pv, np); first = false;
    const on = $('.ln .on'), pl = $('.ln-p'); if (on) { const x = on.offsetLeft, w = on.offsetWidth; pl.style.width = w + 'px'; if (pv.ln != null && !RM) pl.animate([{ transform: `translateX(${pv.ln}px)` }, { transform: `translateX(${x}px)` }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }); pl.style.transform = `translateX(${x}px)`; pv.ln = x; }
    if (lastL !== line + JSON.stringify(pick)) { lastL = line + JSON.stringify(pick); if (!RM) $$('.mk-o tbody tr').slice(0, 14).forEach((t, i) => t.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: i * 18, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })); }
    if (fly && !RM) { const cb = $(`.cb[data-drop="${fly.w}"]`), c = cb.querySelector('.co').getBoundingClientRect(), tx = c.left + c.width / 2, ty = c.top + c.height / 2;
      fly.r.forEach((x, n) => { const o = D.ord[x.id], e = document.createElement('div'); e.className = 'fl'; e.style.cssText = `left:${Math.min(x.r.left + 260, innerWidth - 200)}px;top:${x.r.top}px;background:${GC[gkO(o)]}`; e.textContent = `${o.p} ${n1(req(o))}톤`; document.body.appendChild(e); const b = e.getBoundingClientRect(), dx = tx - b.left - b.width / 2, dy = ty - b.top - b.height / 2;
        e.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * 0.45}px,${dy * 0.75 - 46}px) scale(1.04)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(.18)`, opacity: 0.35 }], { duration: 520, delay: n * 38, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' }).onfinish = () => e.remove(); });
      cb.querySelector('.co').animate([{ transform: 'none' }, { transform: 'scale(1.09)' }, { transform: 'none' }], { duration: 320, delay: 470, easing: 'ease-out' }); }
    fly = null;
    $$('.mk-o tbody tr').forEach((t) => { if (!t.classList.contains('lock')) t.draggable = true; });
  }
  document.addEventListener('dragstart', (e) => { const t = e.target.closest && e.target.closest('.mk-o tbody tr'); if (!t) return; const id = t.dataset.id; if (!checked.has(id)) checked.add(id); cur = id; touch(); drag = true; const R = rowsNow().filter((o) => checked.has(o.id)), g = document.createElement('div'); g.className = 'fl gh'; g.textContent = `${R.length}건 ${n1(R.reduce((a, o) => a + req(o), 0))}톤`; document.body.appendChild(g); e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setDragImage(g, 40, 20); setTimeout(() => g.remove(), 0); document.body.classList.add('dg'); });
  document.addEventListener('dragover', (e) => { if (!drag) return; const c = e.target.closest('.cb'); $$('.cb.ov').forEach((x) => x !== c && x.classList.remove('ov')); if (c && !LK(c.dataset.drop)) { e.preventDefault(); c.classList.add('ov'); } });
  document.addEventListener('drop', (e) => { const c = drag && e.target.closest('.cb'); if (!c) return; e.preventDefault(); week = +c.dataset.wi; applyW(c.dataset.drop); });
  document.addEventListener('dragend', () => { drag = null; document.body.classList.remove('dg'); $$('.cb.ov').forEach((x) => x.classList.remove('ov')); });
  // 요청량 · 주차 칸을 누를 때는 끌기가 끼어들지 않게
  document.addEventListener('mousedown', (e) => { const t = e.target.closest && e.target.closest('.mk-o tbody tr'); if (t && !t.classList.contains('lock')) t.draggable = !e.target.closest('input.q, input.dt, select'); });
  function draw(keep) {
    const sc = keep && $('.mk-scroll') ? $('.mk-scroll').scrollTop : 0, y = window.scrollY, foc = keep && document.activeElement && document.activeElement.id === 'mk-q';
    if (week >= D.weeks.length) week = 0;
    const T = rowsT();
    $('#mk-app').innerHTML = top() + `<main class="mk-wrap">${weeksH(T)}${list()}</main>`; fxPost(T);
    if (keep) { if ($('.mk-scroll')) $('.mk-scroll').scrollTop = sc; const cr = cur && $('.mk-o tr.cur'); if (cr) { const b = $('.mk-scroll'), hd = 30, t = cr.offsetTop, bt = t + cr.offsetHeight; if (t - hd < b.scrollTop) b.scrollTop = t - hd; else if (bt > b.scrollTop + b.clientHeight) b.scrollTop = bt - b.clientHeight; } window.scrollTo(0, y); if (foc) { const i = $('#mk-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  }

  // ---------- 엑셀: 네 라인 전부 한 파일(시트 1 = 주차를 고른 주문, 시트 2 = 전체). 머리행 = 주문 표 머리 그대로 + 맨 앞에 라인 ----------
  const lazy = (src) => new Promise((ok, no) => { if (window.ExcelJS) return ok(); const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => no(new Error('엑셀 도구를 불러오지 못했습니다')); document.head.appendChild(e); });
  async function excel() {
    const b = $('#mk-xl'); b.disabled = true; b.textContent = '만드는 중';
    try {
      await lazy('../vendor/exceljs.min.js');
      const W = D.weeks, wb = new ExcelJS.Workbook();
      const HEAD = ['라인', '주차', '주차 기간', '요청량', '계약번호', '행번', '담당자', '두께', '폭', '상도코드', '품명', '고객사', '최종고객사', '목적지', '납기', '주문량', '지시량', '생산량', '주문잔량', '소재 매치량', '그룹'];
      const row = (o) => { const i = W.findIndex((w) => w.k === wOf(o)), k = o.id.lastIndexOf('-'); return [o.l, i >= 0 ? `${wn(i)}` : '', i >= 0 ? W[i].lab : '', req(o), o.id.slice(0, k), o.id.slice(k + 1), o.man, o.thk, o.wdt, o.top || '', o.p, o.cus, o.lc || '', o.dst || '', o.due || '', o.ord, o.wo || 0, o.prod || 0, o.rem, Math.min(o.mch, o.rem), o.grp]; };
      const sheet = (name, rows) => {
        const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 2, xSplit: 6 }] });
        ws.addRow([`주차별 대상재 선정 · 주문 자료 ${D.at.orders} 기준 · 가동계획 ${D.at.plan} 반영 · ${SAVED ? `마지막 저장 ${kst(SAVED.at)} ${SAVED.who}` : '저장된 선택 없음'}${DIRTY.size ? ` · 저장 안 한 변경 ${DIRTY.size}건 포함` : ''}`]);
        ws.addRow(HEAD); rows.forEach((o) => ws.addRow(row(o)));
        const n = ws.rowCount + 1; ws.addRow(['합계', '', '', { formula: `SUM(D3:D${n - 1})` }, ...Array(11).fill(''), ...['P', 'Q', 'R', 'S', 'T'].map((c) => ({ formula: `SUM(${c}3:${c}${n - 1})` })), '']);
        ws.getRow(2).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF172A45' } }; c.alignment = { horizontal: 'center' }; });
        ws.getRow(n).font = { bold: true }; ws.getRow(1).font = { bold: true };
        [7, 8, 14, 9, 16, 6, 9, 7, 7, 11, 10, 24, 24, 16, 11, 9, 9, 9, 11, 11, 10].forEach((w, i) => (ws.getColumn(i + 1).width = w));
        [4, 16, 17, 18, 19, 20].forEach((c) => (ws.getColumn(c).numFmt = '#,##0.0'));
        ws.eachRow((r, i) => { if (i > 1) r.eachCell({ includeEmpty: true }, (c, j) => { if (j <= HEAD.length) { c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } }; if (i > 2 && !c.alignment) c.alignment = { horizontal: 'center' }; } }); });
        ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: HEAD.length } };
      };
      const ord = (a, b) => (a.l === b.l ? (wOf(a) || 'z').localeCompare(wOf(b) || 'z') || String(a.p).localeCompare(String(b.p)) || a.id.localeCompare(b.id) : a.l < b.l ? -1 : 1);
      sheet('주차 고른 주문', D.orders.filter((o) => wOf(o) && see(o)).sort(ord));
      sheet('전체 주문', D.orders.filter(see).sort(ord));
      const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `주차별_대상재_선정_${D.at.orders.slice(5, 10).replace('-', '')}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (x) { alert(x.message || '엑셀을 만들지 못했습니다'); }
    b.disabled = false; b.textContent = '전 라인 엑셀';
  }

  // ---------- 누르기 ----------
  async function mine(os) {                                            // 다른 담당자 주문을 처음 고칠 때 한 번 물음(담당자로 들어온 사람만)
    if (ADM || !D.orders.some((o) => o.man === ME)) return true;
    const m = [...new Set(os.map((o) => o.man).filter((x) => x && x !== ME && !OKMAN.has(x)))]; if (!m.length) return true;
    const v = await ask(`<h3>다른 담당자의 주문입니다</h3><p class="dt">${m.map(esc).join(', ')} 담당 주문을 바꿀까요?</p>`, ['바꾸기', '취소']); if (v === 0) m.forEach((x) => OKMAN.add(x)); return v === 0;
  }
  let BD = ''; const applyD = async (d) => { const os = rowsNow().filter((o) => checked.has(o.id) && !locked(o)); if (!os.length || !(await mine(os))) return; mark(os.map((o) => o.id)); os.forEach((o) => setSel(o.id, { d })); draw(true); };
  const applyW = async (w) => { const os = rowsNow().filter((o) => checked.has(o.id) && !locked(o)); if (!(await mine(os))) return; fxPre(w); mark(os.map((o) => o.id)); os.forEach((o) => setSel(o.id, { w: w === '-' ? '' : w })); checked = new Set(); draw(true); };
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.id === 'mk-save') return save();
    if (t.id === 'mk-xl') return excel();
    if (t.id === 'mk-his') return history_();
    if (t.id === 'mk-wo') return wdone_();
    if (t.id === 'mk-rst') return reset();
    if (t.id === 'mk-uns') return unsave();
    if (t.id === 'mk-adm') return admin();
    if (t.id === 'mk-out') { if (DIRTY.size && !confirm(`저장 안 한 변경 ${DIRTY.size}건이 있습니다. 나갈까요?`)) return; DIRTY = new Set(); localStorage.removeItem('mk-pw'); sessionStorage.removeItem('mk-apw'); return location.reload(); }
    if (!D || t.closest('dialog')) return;
    const so = t.closest('th.so'); if (so) { const k = so.dataset.so; sort = !sort || sort.k !== k ? { k, d: 1 } : sort.d > 0 ? { k, d: -1 } : null; return draw(true); }
    const lb = t.closest('.ln button'); if (lb) { const m = F.man; line = lb.dataset.l; pick = null; checked = new Set(); F0(); F.man = m; return draw(); }
    const mb = t.closest('[data-mon]'); if (mb) { const m = +mb.dataset.mon; let i = D.weeks.findIndex((_, k) => wM(k) === m && !CLOSED.has(D.weeks[k].k)); if (i < 0) i = D.weeks.findIndex((_, k) => wM(k) === m); week = i; checked = new Set(); draw(true); return; }
    const wb = t.closest('.cb'); if (wb) { week = +wb.dataset.wi; checked = new Set(); draw(true); const b = $('.mk-scroll'); if (b) b.scrollTop = 0; return; }
    const c = t.closest('.mk-row'); if (c) { const p = $('.nm', c).textContent; pick = pick && pick.pk === c.dataset.pk && pick.gk === c.dataset.gk ? null : { pk: c.dataset.pk, gk: c.dataset.gk, p }; F.p = ''; checked = new Set(); return draw(true); }
    if (t.id === 'mk-unpick') { pick = null; checked = new Set(); return draw(true); }
    if (t.id === 'mk-off') { checked = new Set(); return touch(); }          // 12/22 사용자 '체크된 거 일괄 해제'
    if (t.id === 'mk-f0') { F0(); pick = null; checked = new Set(); return draw(true); }
    if (t.id === 'mk-apply') return applyW(t.dataset.w);
    if (t.id === 'mk-unw') return applyW('-');
    if (t.id === 'mk-setd') { const v = $('#mk-bd').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { $('#mk-bd').focus(); return; } BD = v; return applyD(v); }
    if (t.id === 'mk-und') return applyD('');
    const tr = t.closest('.mk-o tbody tr');                              // 줄 아무 곳이나 누르면 체크(주차 · 요청량 칸은 빼고), Shift+클릭 = 앞서 누른 줄부터 여기까지
    if (tr && !t.closest('select, input.q, input.dt')) {
      if (String(window.getSelection && window.getSelection()).trim()) return;   // 글자를 끌어 고르는 중이면 체크를 바꾸지 않음(12/22 사용자 '계약번호 등 드래그해서 복사하게')
      const id = tr.dataset.id, R = rowsNow();
      if (e.shiftKey && cur) { const a = R.findIndex((o) => o.id === cur), b = R.findIndex((o) => o.id === id); if (a >= 0 && b >= 0) R.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((o) => { if (!locked(o)) checked.add(o.id); }); }
      else if (!t.classList.contains('ck') && !locked(D.ord[id])) { if (checked.has(id)) checked.delete(id); else checked.add(id); }
      else if (t.classList.contains('ck')) { if (t.checked) checked.add(id); else checked.delete(id); }
      cur = id; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      return touch();
    }
  });
  document.addEventListener('keydown', (e) => {                         // 글자를 치는 중이면 그 칸의 글자 취소(브라우저)에 맡김
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== 'KeyZ' || !D || busy || $('dialog[open]')) return;
    const a = document.activeElement; if (a && a.matches('input:not([type=checkbox])') && (a.id === 'mk-q' || a.value !== a.defaultValue)) return;
    e.preventDefault(); if (!e.repeat) undoKey();
  });
  document.addEventListener('keydown', (e) => {                         // Space = 지금 줄 체크만(12/22 사용자 '체크되고 다음 칸으로 넘어가더라' — 줄은 안 옮김), ↑↓ = 이동, Shift+↑↓ = 지나가며 체크, Enter = 고른 줄에 이 주차 넣기, Esc = 고른 것 풀기
    const a = document.activeElement, typing = a && (a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox'));
    if (!D || $('dialog[open]') || typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const R = rowsNow(); if (!R.length) return;
    let i = R.findIndex((o) => o.id === cur);
    const tog = (o) => { if (locked(o)) return; if (checked.has(o.id)) checked.delete(o.id); else checked.add(o.id); };
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); if (e.repeat) return; if (i < 0) i = 0; tog(R[i]); cur = R[i].id; return touch(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1;
      if (i < 0) { cur = R[0].id; return touch(); }
      if (e.shiftKey && !locked(R[i])) checked.add(R[i].id);
      i = Math.max(0, Math.min(R.length - 1, i + d)); cur = R[i].id;
      if (e.shiftKey && !locked(R[i])) checked.add(R[i].id);
      return touch();
    }
    if (e.key === 'Enter' && checked.size && !LK(D.weeks[week].k)) { e.preventDefault(); return applyW(D.weeks[week].k); }
    if (e.key === 'Escape' && checked.size) { checked = new Set(); return touch(); }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!D || t.closest('dialog')) return;
    if (t.id === 'mk-bw') { if (t.value) applyW(t.value); return; }
    if (t.id === 'mk-bd') { BD = t.value; return; }
    if (t.dataset.f) { F[t.dataset.f] = t.value; checked = new Set(); return draw(true); }
    if (t.id === 'mk-none') { F.none = t.checked; checked = new Set(); return draw(true); }
    if (t.classList.contains('w')) { if (await mine([D.ord[t.dataset.id]])) { mark([t.dataset.id]); setSel(t.dataset.id, { w: t.value }); } return draw(true); }
    if (t.classList.contains('dt')) { const o = D.ord[t.dataset.id]; if (await mine([o])) mark([o.id]), setSel(o.id, { d: /^\d{4}-\d{2}-\d{2}$/.test(t.value) ? t.value : '' }); return draw(true); }
    if (t.classList.contains('q')) { const v = parseFloat(String(t.value).replace(/,/g, '')); const o = D.ord[t.dataset.id]; if (await mine([o])) mark([o.id]), setSel(o.id, { q: isNaN(v) || v < 0 ? tg(o) : Math.round(v * 10) / 10 }); return draw(true); }
  });
  let qt = 0;
  document.addEventListener('input', (e) => { if (e.target.id === 'mk-q') { F.q = e.target.value; clearTimeout(qt); qt = setTimeout(() => draw(true), 250); } });
  window.addEventListener('beforeunload', (e) => { if (DIRTY.size) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- 조정 이력(누가 · 언제 · 전 → 후, 한 줄 또는 저장 한 번 단위로 되돌림. 관리자가 아니면 내 저장만) ----------
  function win(title, body, cls) { const g = document.createElement('dialog'); g.className = 'dw ' + (cls || ''); g.innerHTML = `<header><h2>${title}</h2><button class="x" aria-label="닫기">닫기</button></header><div class="db">${body}</div>`; g.addEventListener('close', () => { g.remove(); draw(true); }); $('.x', g).onclick = () => g.close(); document.body.appendChild(g); g.showModal(); return g; }
  /* 12/28 사용자 승인: 작업지시가 다 내려가 주문 목록에 없는 주문 — '주문이 조회가 안 된다'는 문의에 답하는 창. 내 그룹 · 내 담당 주문만(see) */
  function wdone_() { const TD_ = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10), L4 = ['1CCL', '2CCL', '3CCL', '4CCL'], a = (D.wdone || []).filter(see).sort((x, y) => L4.indexOf(x.l) - L4.indexOf(y.l) || (x.sd || '9').localeCompare(y.sd || '9') || x.id.localeCompare(y.id));
    const hd = ['라인', '계약번호-행번', '품명', '두께×폭', '담당자', '납기', '주문잔량<small>톤</small>', '지시량<small>톤</small>', '미지시량<small>톤</small>', '작업 예정일'];
    win(`작업지시 내려간 주문 ${a.length}건`, `<p class="as">확정된 작업지시가 내려간 주문(MES 기준)입니다. 미지시량이 남은 ${a.filter((o) => o.left >= 0.05).length}건은 주문 목록에도 있습니다<span>주문 자료 ${md(D.at.orders)} 기준 · 주문잔량 ${n1(a.reduce((x, o) => x + Math.max(0, o.rem), 0))}톤${a.some((o) => o.sd && o.sd < TD_) ? ` · <b class="ps">작업 예정일 지남 ${a.filter((o) => o.sd && o.sd < TD_).length}건</b>` : ''}</span></p><div class="ws"><table class="mk-t dt_"><thead><tr>${hd.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${a.map((o) => `<tr><td>${o.l}</td><td><b>${esc(o.id)}</b></td><td>${esc(o.p || '-')}</td><td>${o.thk}×${o.wdt}</td><td>${esc(o.man || '-')}</td><td>${md(o.due)}</td><td>${n1(o.rem)}</td><td>${n1(o.wo)}</td><td${o.left >= 0.05 ? ' class="lf"' : ''}>${o.left >= 0.05 ? n1(o.left) : '-'}</td><td${o.sd && o.sd < TD_ ? ' class="ps" title="작업 예정일이 지났습니다"' : ''}>${md(o.sd)}${o.sd && o.sd < TD_ ? ' 지남' : ''}</td></tr>`).join('')}</tbody></table></div>`, 'wo'); }
  async function history_() {
    const b = $('#mk-his'); b.disabled = true; try { await logs(10); } catch (e) { /* 가진 것으로 */ }
    const f = { who: '', w: '', q: '' }, g = win('조정 이력', '');
    const can = (e) => ADM || e.who === ME;
    const paint = () => {
      const q = f.q.trim().toUpperCase(), E = [...LOG].reverse().filter((e) => !f.who || e.who === f.who).map((e) => ({ e, c: e.ch.filter((c) => (ADM || e.who === ME || (D.ord[c[0]] ? see(D.ord[c[0]]) : all_())) && (!f.w || (c[1] && c[1].w === f.w) || (c[2] && c[2].w === f.w)) && (!q || [c[0], (D.ord[c[0]] || {}).cus, (D.ord[c[0]] || {}).lc, (D.ord[c[0]] || {}).p].some((x) => String(x || '').toUpperCase().includes(q)))) })).filter((x) => x.c.length);
      let n = 0, h = '';
      for (const { e, c } of E) { if (n > 400) break; c.forEach((x, i) => { n++; const o = D.ord[x[0]] || {}, s = stop(x); h += `<tr${i ? '' : ' class="g"'}>${i ? '' : `<td rowspan="${c.length}">${md(kst(e.at))}</td><td rowspan="${c.length}"><b>${esc(e.who)}</b>${e.rv ? '<br>되돌리기' : ''}</td><td rowspan="${c.length}">${c.length}건${can(e) && c.length > 1 ? `<br><button data-all="${e.id}"${c.some((y) => !stop(y)) ? '' : ' disabled'}>모두 되돌리기</button>` : ''}</td>`}<td class="cn">${esc(x[0])}</td><td>${esc(o.man || '-')}</td><td>${esc(o.p || '-')}</td><td title="${esc(o.cus)}">${esc(cn(o.cus) || '-')}</td><td>${vT(x[1])}</td><td class="to">${vT(x[2])}</td><td>${s || (can(e) ? `<button data-one="${e.id}|${esc(x[0])}">되돌리기</button>` : '-')}</td></tr>`; }); }
      $('.ht_', g).innerHTML = h ? `<table class="mk-t dt_"><thead><tr>${['시각', '저장한 사람', '저장', '계약번호-행번', '담당자', '품명', '고객사', '전', '후', '되돌리기'].map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${h}</tbody></table>${n > 400 ? '<p class="dt">최근 400줄만 보입니다. 사람이나 계약번호로 찾아 주세요.</p>' : ''}` : `<div class="mk-empty">${LOG.length ? '조건에 맞는 이력이 없습니다.' : '아직 저장한 이력이 없습니다.'}</div>`;
    };
    const wh = [...new Set(LOG.filter((e) => e.who === ME || e.ch.some((c) => (D.ord[c[0]] ? see(D.ord[c[0]]) : all_()))).map((e) => e.who))].sort((a, c) => a.localeCompare(c, 'ko'));
    $('.db', g).innerHTML = `<div class="df"><select data-h="who"><option value="">저장한 사람 전체</option>${wh.map((x) => `<option>${esc(x)}</option>`).join('')}</select><select data-h="w"><option value="">주차 전체</option>${D.weeks.map((w, i) => `<option value="${w.k}">${wn(i)} ${w.lab}</option>`).join('')}</select><input type="text" data-h="q" placeholder="계약번호, 고객사, 품명 찾기"></div><div class="ht_"></div>`;
    g.addEventListener('input', (e) => { if (e.target.dataset.h) { f[e.target.dataset.h] = e.target.value; paint(); } });
    g.addEventListener('click', async (e) => {
      const a = e.target.dataset.all, o = e.target.dataset.one; if (!a && !o) return;
      const ent = LOG.find((x) => x.id === +(a || o.split('|')[0])), cs = ent.ch.filter((c) => (a || c[0] === o.slice(o.indexOf('|') + 1)) && !stop(c)); if (!cs.length) return;
      if (a && (await ask(`<h3>${cs.length}건을 되돌릴까요?</h3>${cs.length < ent.ch.length ? `<p class="dt">이후에 바뀌었거나 마감된 ${ent.ch.length - cs.length}건은 그대로 둡니다.</p>` : ''}`, ['되돌리기', '취소'])) !== 0) return;
      e.target.disabled = true;
      try { await undo(ent, cs); } catch (x) { alert(x.message); }
      paint();
    });
    paint();
  }

  // ---------- 관리(관리자 암호로 들어왔을 때만): 입력 현황 · 주차 마감 · 메일 초안 ----------
  function admin(tab) {
    const g = win('관리', '<nav class="at"><button data-t="s">입력 현황</button><button data-t="c">주차 마감</button><button data-t="m">메일 초안</button></nav><div class="ab"></div>', 'ad');
    const go = (t) => { $$('.at button', g).forEach((b) => b.classList.toggle('on', b.dataset.t === t)); ({ s: stat, c: close_, m: mail })[t]($('.ab', g), g); };
    $('.at', g).onclick = (e) => { if (e.target.dataset.t) go(e.target.dataset.t); }; go(tab || 's');
  }
  function stat(el, g) {
    const M = new Map(), w0 = D.weeks[nc()].k;
    for (const o of D.orders) { const k = o.man || '담당자 없음', m = M.get(k) || { k, n: 0, t: 0, s: 0, w: 0, ls: new Set() }; m.n++; m.t += o.rem; m.ls.add(o.l); if (wOf(o)) m.s++; if (wOf(o) === w0) m.w += req(o); M.set(k, m); }
    const last = {}; LOG.forEach((e) => (last[e.who] = e.at)); const R = [...M.values()].sort((a, b) => (b.n - b.s) - (a.n - a.s) || b.t - a.t), S = (f) => R.reduce((a, r) => a + f(r), 0), mn = R.filter((r) => r.k !== '담당자 없음'), dn = mn.filter((r) => last[r.k]).length;
    el.innerHTML = `<p class="as">저장한 담당자 <b>${dn}</b> / ${mn.length}명<span>주차 정한 주문 <b>${n0(S((r) => r.s))}</b> / ${n0(D.orders.length)}건</span></p><table class="mk-t dt_"><thead><tr>${['담당자', '라인', '주문', '주문잔량', '주차 정함', '미정', '진행', `${wn(nc())} 요청량`, '마지막 저장'].map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${R.map((r) => { const p = Math.round(r.s / r.n * 100); return `<tr data-m="${esc(r.k)}"><td><b>${esc(r.k)}</b></td><td>${[...r.ls].sort().join(', ')}</td><td>${r.n}건</td><td>${n0(r.t)}톤</td><td>${r.s}건</td><td><b>${r.n - r.s}건</b></td><td><span class="pb"><i style="width:${p}%"></i></span>${p}%</td><td>${n0(r.w)}톤</td><td class="${last[r.k] ? '' : 'sh'}">${last[r.k] ? md(kst(last[r.k])) : '없음'}</td></tr>`; }).join('')}</tbody><tfoot><tr><td colspan="2">합계</td><td>${n0(S((r) => r.n))}건</td><td>${n0(S((r) => r.t))}톤</td><td>${n0(S((r) => r.s))}건</td><td>${n0(S((r) => r.n - r.s))}건</td><td>${Math.round(S((r) => r.s) / Math.max(1, S((r) => r.n)) * 100)}%</td><td>${n0(S((r) => r.w))}톤</td><td></td></tr></tfoot></table>`;
    el.onclick = (e) => { const t = e.target.closest('tbody tr'); if (!t || t.dataset.m === '담당자 없음') return; F0(); pick = null; F.man = t.dataset.m; const c = {}; D.orders.forEach((o) => { if (o.man === F.man) c[o.l] = (c[o.l] || 0) + 1; }); line = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || line; g.close(); };
  }
  function close_(el) {
    el.innerHTML = `<table class="mk-t dt_"><thead><tr>${['주차', '기간', '자동 마감', '가동계획', '요청량', '주문', '상태', ''].map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${D.weeks.map((w, i) => { const os = D.orders.filter((o) => wOf(o) === w.k), c = CLOSED.has(w.k); return `<tr><td><b>${wn(i)}</b></td><td>${w.lab}</td><td>${dT(due13(w))}</td><td>${n0(D.targets.reduce((a, t) => a + t.w[i], 0))}톤</td><td>${n0(os.reduce((a, o) => a + req(o), 0))}톤</td><td>${os.length}건</td><td class="${c ? 'to' : ''}">${c ? '마감' : '입력 중'}</td><td><button data-c="${w.k}">${c ? '마감 해제' : '마감'}</button></td></tr>`; }).join('')}</tbody></table><p class="dt">주차 시작 전날 수요일 13시가 되면 저절로 마감되고, 마감된 주차는 아무도 바꿀 수 없습니다. 급히 바꿀 때만 마감 해제를 누르세요.</p>`;
    el.onclick = async (e) => { const k = e.target.dataset.c; if (!k) return; e.target.disabled = true;
      try { await closes(); const h = { weeks: HAND.weeks.filter((x) => x !== k), open: HAND.open.filter((x) => x !== k) }; (CLOSED.has(k) ? h.open : h.weeks).push(k); await post({ who: 'mk', skey: CK, state: 'save', payload: JSON.stringify(await GP.encryptJSON(h, PW, '주차 마감')) }); HAND = h; shut(); } catch (x) { alert(x.message); } close_(el); };
  }
  async function mail(el) {
    el.onclick = null; if (!ADM.cp) { el.innerHTML = '<div class="mk-empty">컬러진도율 자료가 없어 메일을 만들 수 없습니다.</div>'; return; }
    if (!window.MKMail) await new Promise((ok, no) => { const e = document.createElement('script'); e.src = 'mail.js?v=51'; e.onload = ok; e.onerror = no; document.head.appendChild(e); });
    await document.fonts.load("700 24px 'Pretendard Variable'", '가0').catch(() => 0);
    const wi = (() => { let i = nc(); while (i < D.weeks.length - 1 && CLOSED.has(D.weeks[i].k)) i++; return i; })(), d0 = new Date(new Date(D.weeks[wi].k + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10), dow = '일월화수목금토'[new Date(d0 + 'T00:00:00Z').getUTCDay()], MK = SK + '_mail'; let M, txt = {};
    try { const t = await pull(MK); txt = (t && t.d) || {}; } catch (e) { /* 기본 문구로 */ }
    el.innerHTML = `<div class="df"><label>입력 기한<input type="text" id="ml-d" value="${md(d0)}(${dow}) 13시"></label><label>양식<select id="ml-k"><option value="1">첫 안내(안내사항 · 사용법 먼저)</option><option value="">매주(생산대상재 먼저)</option></select></label><label class="gr">제목<input type="text" id="ml-s"></label></div>
      <div class="df"><button data-x="bold"><b>굵게</b></button><button data-x="underline"><u>밑줄</u></button><button data-x="red" style="color:var(--bad)">빨간 글씨</button><button data-x="undo">실행 취소</button><button id="ml-0">처음 문구로</button><button id="ml-w">문구 저장</button><span class="mk-sp"></span><button id="ml-f">아웃룩 파일 받기</button><button id="ml-c" class="mk-pri">메일 내용 복사</button></div>
      <p class="dt" id="ml-m">아래 메일을 눌러 바로 고치거나 더 적으세요. 문구 저장을 누르면 다음 주 메일에도 같은 문구가 들어갑니다.</p><iframe id="ml-v" title="메일 본문" sandbox="allow-same-origin"></iframe>`;
    const say = (t) => ($('#ml-m').textContent = t), doc = () => $('#ml-v').contentDocument, due = () => $('#ml-d').value.trim(); let dd = due();
    const withI = (h) => h.replace(/cid:att(\d)/g, (a, i) => M.imgs[+i]);
    const html = () => [...doc().body.children].map((x) => x.outerHTML).join('').replace(/src="(data:image[^"]+)"/g, (a, u) => { const i = M.imgs.indexOf(u); return i >= 0 ? `src="cid:att${i}"` : a; }).replace(/ data-x="\w+"/g, '');
    const grab = () => { const o = {}; doc().querySelectorAll('[data-x]').forEach((x) => (o[x.dataset.x] = x.innerHTML.split(M.no).join('{번호}').split(M.wk).join('{주차}').split(dd).join('{기한}'))); return o; };   // 고친 문구(주차 · 기한은 자리표로)
    const make = () => new Promise((ok) => { M = window.MKMail({ first: !!$('#ml-k').value, wi, no: wn(wi), no2: wi + 1 < D.weeks.length ? wn(wi + 1) : '', cp: ADM.cp, w: D, due: due(), url: 'https://jmin6035.github.io/mk/', txt }); dd = due(); $('#ml-s').value = M.subject; const v = $('#ml-v'); v.onload = () => { doc().body.contentEditable = 'true'; ok(); }; v.srcdoc = `<style>body{margin:20px 24px;outline:0}[data-x]{border-radius:6px;outline:1px dashed #b9c6de;outline-offset:6px}</style>${withI(M.html)}`; });
    $('#ml-k').value = D.weeks[wi].k <= '2026-12-31' ? '1' : ''; await make(); $('#ml-k').onchange = () => { txt = Object.assign(txt, grab()); make(); };
    $('#ml-d').onchange = () => { txt = Object.assign(txt, grab()); make(); };
    $$('.df button[data-x]', el).forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => (b.dataset.x === 'red' ? doc().execCommand('foreColor', false, '#d42a1c') : doc().execCommand(b.dataset.x)); });
    $('#ml-0').onclick = async () => { if ((await ask('<h3>처음 문구로 되돌릴까요?</h3><p class="dt">고친 내용이 지워집니다.</p>', ['되돌리기', '취소'])) === 0) { txt = {}; await make(); } };
    $('#ml-w').onclick = async () => { try { txt = Object.assign(txt, grab()); await post({ who: 'mk', skey: MK, state: 'save', payload: JSON.stringify(await GP.encryptJSON(txt, PW, '메일 문구')) }); say('문구를 저장했습니다. 표 안을 고친 것은 이번 메일에만 들어갑니다.'); } catch (x) { alert(x.message); } };
    $('#ml-c').onclick = async () => { const h = withI(html()); try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([h], { type: 'text/html' }), 'text/plain': new Blob([doc().body.innerText], { type: 'text/plain' }) })]); say('복사했습니다. 새 메일 본문에 붙여 넣으세요. 제목은 위 칸에서 따로 복사해 주세요.'); } catch (e) { say('복사하지 못했습니다. 아웃룩 파일을 받아 주세요.'); } };
    $('#ml-f').onclick = () => { const u8 = (t) => new TextEncoder().encode(t), w76 = (t) => t.replace(/.{76}/g, '$&\r\n'), B = 'mk-' + Date.now(); let sub = '', buf = ''; const enc = (t) => `=?UTF-8?B?${b64(u8(t))}?=`; for (const c of $('#ml-s').value) { if (u8(buf + c).length > 42) { sub += enc(buf) + '\r\n '; buf = ''; } buf += c; } sub += enc(buf);
      const bin = u8(`<html><head><meta charset="utf-8"></head><body>${html()}</body></html>`); let hb = ''; for (let i = 0; i < bin.length; i += 0x8000) hb += String.fromCharCode(...bin.subarray(i, i + 0x8000));
      const eml = `Subject: ${sub}\r\nX-Unsent: 1\r\nMIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="${B}"; type="text/html"\r\n\r\n--${B}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${w76(btoa(hb))}${M.imgs.map((u, i) => `\r\n--${B}\r\nContent-Type: image/png; name="image${i + 1}.png"\r\nContent-Transfer-Encoding: base64\r\nContent-ID: <att${i}>\r\nContent-Disposition: inline; filename="image${i + 1}.png"\r\n\r\n${w76(u.split(',')[1])}`).join('')}\r\n--${B}--\r\n`;
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([eml], { type: 'message/rfc822' })); a.download = `대상재_선정_요청_${D.weeks[wi].k.slice(5).replace('-', '')}.eml`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  }

  // ---------- 들어가기: 담당자 = 이름 + 암호, 관리자 = 관리자 암호 ----------
  let role = 'm';
  const setRole = (r) => { role = r; $$('.lgt button').forEach((b) => b.classList.toggle('on', b.dataset.r === r)); $('#mk-nl').hidden = r === 'a'; $('#mk-err').textContent = ''; $(r === 'a' || $('#mk-name').value ? '#mk-pw' : '#mk-name').focus(); };
  async function open(pw, name, r) {
    const err = (t) => { if ($('#mk-err')) $('#mk-err').textContent = t; };
    if (r !== 'a' && !name) { err('이름을 적어 주세요'); $('#mk-name').focus(); return; }
    if (!pw) { err('암호를 적어 주세요'); $('#mk-pw').focus(); return; }
    err('여는 중'); $('#mk-go').disabled = true; prefetch();
    try {
      if (r === 'a') { const e = await fetch('../published/wsel_admin.enc.json?t=' + Date.now(), { cache: 'no-store' }); if (!e.ok) throw new Error('관리자 자료가 없습니다'); ADM = await GP.decryptJSON(await e.json(), pw); PW = ADM.k; ME = '관리자'; }
      else { ADM = null; PW = pw; ME = name; }
      LKEY = null; LOG = []; LAST = 0; SEEN = new Set(); RID = {}; lkey().catch(() => {}); await load();
      if (r === 'a') sessionStorage.setItem('mk-apw', pw);
      else {
        if (!MY().length) { D = null; localStorage.removeItem('mk-pw'); $('#mk-go').disabled = false; err(`'${name}' 이름은 조회 권한 명단에 없습니다. 수주섹션에 연락 부탁드립니다.`); return; }
        localStorage.setItem('mk-pw', pw); localStorage.setItem('mk-who', name);
        const v = D.orders.filter(see), my = v.filter((o) => o.man === name), c = {}; (my.length ? my : v).forEach((o) => (c[o.l] = (c[o.l] || 0) + 1)); line = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || line;   // 첫 라인 = 내 담당이 가장 많은 라인, 목록은 그룹 전체
      }
      draw();
    } catch (x) { D = null; if (r === 'a') sessionStorage.removeItem('mk-apw'); else localStorage.removeItem('mk-pw'); err(x.message || '열 수 없습니다'); $('#mk-go').disabled = false; }
  }
  const enter = () => open($('#mk-pw').value.trim(), $('#mk-name').value.trim(), role);
  $('#mk-name').value = who(); $$('.lgt button').forEach((b) => b.addEventListener('click', () => setRole(b.dataset.r)));
  $('#mk-go').addEventListener('click', enter); $$('.mk-login input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); }));
  const ap = sessionStorage.getItem('mk-apw'), sv = localStorage.getItem('mk-pw'); if (ap) open(ap, '', 'a'); else if (sv && who()) open(sv, who(), 'm');
})();
