/* 주차별 대상재(가동포털 관리용, 12/22 사용자 '이걸 관리하는 가동포탈에 탭 하나 — 전체 / 주간 / 선택된 주차별 계약번호 모음, 순서 규칙대로 생산 가능일 순 · 가능일수도').
   누가 여나 = 수주섹션 · 처음 알고 싶은 것 = '마케팅이 고른 것으로 이번 주 라인이 며칠 도나, 무엇부터 만드나'.
   자료  wsel.enc.json(주문 · 가동계획 톤) + 마케팅 저장값(Supabase cgl_capcalc skey 'wsel': 옛 저장본 'save' 위에 'log' 를 차례로 얹음 — mk/mk.js 와 같은 규칙) + capcalc.enc.json(t/hr · 전환 휴지) + sched.enc.json(소재 입고)
   열쇠  wsel_key.enc.json(분석 암호로 잠근 마케팅 암호, tools/wsel_data.py admin())
   순서 · 시간 = 생산 가능일 계산(capcalc.js CCE)과 같은 계산. 생산 예정일 = 주차 첫날(지났으면 오늘)부터 하루 용량(실적 보정 뺌)에서 그날 정기 휴지(B.down)를 뺀 시간으로 차례로 채움 */
(function () {
  'use strict';
  const C = window.CCE, $ = (s, r) => (r || document).querySelector(s), PW_KEY = 'cgl-analysis-pw', LINES = ['1CCL', '2CCL', '3CCL', '4CCL'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n0 = (v) => Math.round(v).toLocaleString('ko-KR'), n1 = (v) => (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const cn = (s) => String(s || '').replace(/\(주\)|㈜|주식회사|\(유\)/g, '').trim(), sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  const addD = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '-'), dw = (d) => `${md(d)}(${'일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]})`;
  const kst = (t) => { const s = new Date(new Date(t).getTime() + 9 * 3600e3).toISOString(); return `${md(s.slice(0, 10))} ${s.slice(11, 16)}`; };
  const hm = (m0) => { const m = Math.round(m0); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`; };
  const TODAY = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);          // MES 일자(07시 기준)
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K', HD = { apikey: KEY, Authorization: 'Bearer ' + KEY }, SK = /[?&]test=1/.test(location.search) ? 'wsel_test' : 'wsel';
  let D, B, S, MK, SEL = {}, LAST = 0, SAVED = null, LKEY = null, CLOSED = new Set(), HAND = { weeks: [], open: [] }, tab = 'all', wk = 0, ln = '', CACHE = new Map();

  // ---------- 마케팅 저장값 읽기(쓰지 않음) ----------
  const get = async (q) => { const r = await fetch(`${API}?${q}`, { headers: HD, cache: 'no-store' }); if (!r.ok) throw new Error('저장된 값을 못 읽었습니다'); return r.json(); };
  const un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)), enc = new TextEncoder();
  const lkey = () => LKEY || (LKEY = crypto.subtle.importKey('raw', enc.encode(MK), 'PBKDF2', false, ['deriveKey']).then((k) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('mk-wsel-log-v1'), iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])));
  const pull = async (k) => { const a = await get(`select=at,who,payload&skey=eq.${k}&state=eq.save&order=id.desc&limit=1`); return a.length ? { at: a[0].at, who: a[0].who, d: await GP.decryptJSON(JSON.parse(a[0].payload), MK) } : null; };
  async function logs() {
    let n = 0;
    for (;;) {
      const a = await get(`select=id,at,payload&skey=eq.${SK}&state=eq.log&id=gt.${LAST}&at=gte.${new Date(Date.now() - 60 * 864e5).toISOString()}&order=id.asc&limit=1000`);
      for (const r of a) { LAST = r.id; try { const e = JSON.parse(r.payload), d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(e.iv) }, await lkey(), un64(e.ct)))); for (const [id, , to] of d.ch) { if (to) SEL[id] = to; else delete SEL[id]; } SAVED = { at: r.at, who: d.who }; n++; } catch (e) { /* 다른 암호로 쓴 줄 */ } }
      if (a.length < 1000) return n;
    }
  }

  // ---------- 계산 ----------
  const gkT = (g) => (g === '컬러건재' ? '건재' : g === '신수요개발' ? '수요' : '수출'), gkO = (o) => (o.grp === '컬러건재' ? '건재' : o.grp === '수요개발' ? '수요' : '수출'), GN = { 건재: '컬러건재', 수출: '컬러수출', 수요: '수요개발' };
  /* 12/23 마케팅 사이트(mk/mk.js)와 같은 규칙: ① 지금 주차 목록(목~수, 1주차 12/31~1/6)에 없는 주로 저장된 값은 미정 ② 요청량 = 저장값에 b(고칠 때 지시할 수 있던 양)가 있고 q ≤ b 이면 min(q, 미지시량) — 작업지시가 내려가면 같이 줄어듦 */
  const live = (s) => !!s && (!s.w || D.weeks.some((w) => w.k === s.w)), tg = (o) => (o.tgt != null ? o.tgt : Math.max(0, o.rem || 0));
  const wOf = (o) => (live(SEL[o.id]) && SEL[o.id].w) || '', req = (o) => { const s = SEL[o.id]; return !live(s) || s.q == null ? tg(o) : s.b != null && s.q <= s.b + 0.05 ? Math.min(s.q, tg(o)) : s.q; };
  /* 마감 = mk/mk.js 와 같게(12/23): 그 주 시작(목) 전날 수요일 13시가 지났거나 손으로 닫은 주, 손으로 연 주는 열림. 13시가 지난 앞쪽 주는 '확정', 그다음 주부터 1주차 */
  const due13 = (w) => new Date(w.k + 'T00:00:00+09:00').getTime() - 11 * 3600e3, past = (w) => Date.now() >= due13(w);
  function shut() { const c = new Set(D.weeks.filter((w) => (past(w) || HAND.weeks.includes(w.k)) && !HAND.open.includes(w.k)).map((w) => w.k)), ch = c.size !== CLOSED.size || [...c].some((k) => !CLOSED.has(k)); CLOSED = c; return ch; }
  const nc = () => { let i = 0; while (i < D.weeks.length - 1 && past(D.weeks[i])) i++; return i; }, wn = (i) => (i < nc() ? '확정' : `${i - nc() + 1}주차`);
  const picked = (l, i) => D.orders.filter((o) => o.l === l && wOf(o) === D.weeks[i].k), plan = (l, i) => sum(D.targets.filter((t) => t.l === l), (t) => t.w[i]);
  function mat(o) {                                                     // 소재: 매치 → 입고 예정일(컬러 소재 또는 이어진 도금 계약 소재) → 없음
    if (o.mch >= req(o) - 0.05) return { t: '매치', k: 'ok' };
    const c = S.cx[o.id.replace(/-(?=[^-]*$)/, '|')] || {}, pg = !!c.pg, po = pg ? (S.gx[c.pg] || {}).po || [] : c.po || [], ds = po.map((x) => S.po[x]).filter((p) => p && !p.done).flatMap((p) => p.arr.map((a) => a[0]).filter(Boolean)).sort(), d = ds[ds.length - 1] || '';
    const part = o.mch > 0.05 ? `${n0(o.mch)}톤 매치` : '';
    if (d) return { t: `${pg ? '도금 소재 ' : '입고 '}${md(d)}`, s: part, k: 'pt', d };
    if (part) return { t: part, k: 'pt' };
    if (c.cst === '소재 있음') return { t: '소재 있음', s: '미매치', k: 'pt' };
    if (pg) return { t: '도금 대기', k: 'pt' };
    return { t: c.cst === '입고 대기' ? '입고일 미정' : '소재 없음', k: 'no' };
  }
  const kOf = (l, i) => l + i + JSON.stringify(picked(l, i).filter((o) => req(o) > 0.05).map((o) => [o.id, req(o)]));
  /* 12/23 사용자 '로딩이 너무 오래 걸린다': 전체 표가 뜰 때마다 라인 4 × 주차 5 의 작업 순서를 새로 짜느라 8초쯤 걸렸음 → 가능일수 숫자 두 개만 localStorage 에 적어 둠(선정 주문 · 요청량 · 주문 자료 시각 · 주 시작일이 같으면 그 값). 작업 순서 자체는 주간 · 계약번호 탭을 열 때 계산 */
  const DQK = 'wselm-dq-v1', hsh = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + t.length.toString(36); };
  let DQ = null; const dqAll = () => { if (!DQ) { try { DQ = JSON.parse(localStorage.getItem(DQK) || '{}') || {}; } catch (e) { DQ = {}; } } return DQ; };
  const dqKey = (l, i) => { const w = D.weeks[i], t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); return l + '|' + w.k + '|' + hsh(kOf(l, i) + '|' + ((D.at && D.at.orders) || '') + '|' + (t > w.a ? t : w.a) + '|' + ((S && (S.created || S.savedAt || S.built)) || '')); };
  const dqGet = (l, i) => { const v = dqAll()[dqKey(l, i)]; return v ? { days: v[0], av: v[1] } : null; };
  const dqPut = (l, i, q) => { try { const A = dqAll(), k = dqKey(l, i); if (A[k]) return; A[k] = [Math.round(q.days * 1000) / 1000, Math.round(q.av * 1000) / 1000, Date.now()]; const ks = Object.keys(A); if (ks.length > 400) ks.sort((a, b) => A[a][2] - A[b][2]).slice(0, ks.length - 300).forEach((x) => delete A[x]); localStorage.setItem(DQK, JSON.stringify(A)); } catch (e) { /* 저장 못 해도 계산은 됨 */ } };
  let lt = 0; function later() { if (lt) return; lt = setTimeout(() => { lt = 0; for (const l of LINES) for (let i = 0; i < D.weeks.length; i++) if (!CACHE.has(kOf(l, i)) && !dqGet(l, i)) { dqPut(l, i, seq(l, i)); if (tab === 'all') draw(); return; } }, 20); }
  function seq(l, i) {                                                  // 라인 · 주차의 작업 순서 → 줄마다 생산 예정일 · 누계 일수
    const os = picked(l, i).filter((o) => req(o) > 0.05), key = kOf(l, i); if (CACHE.has(key)) return CACHE.get(key);
    const rows = os.map((o, n) => { const k = o.id.lastIndexOf('-'), r = { con: o.id.slice(0, k), ln: o.id.slice(k + 1), key: o.id, id: n, qv: req(o), qvKg: false, t: req(o), thk: +o.thk, wdt: +o.wdt, top: o.top, pre: [], tline: l, o }; C.fill(r); r.t = req(o); return r; });
    C.assign(rows); rows.forEach((r) => (r.line = l));
    const ok = rows.filter((r) => r.thk > 0 && r.wdt > 0), cap = C.capOf(l), st = ok.length ? C.steps(C.order(ok, l), l) : [], w = D.weeks[i];
    let d = w.a > TODAY ? w.a : TODAY, left = 0, first = true; const dn = (B.down || {})[l] || {}, open = (x) => Math.max(0, cap - (dn[x] || 0));
    const tl = st.map((z) => { let m = z.run + z.dm; if (first) { left = open(d); first = false; } while (left < 1) { d = addD(d, 1); left = open(d); } let s = d; while (m > left) { m -= left; d = addD(d, 1); left = open(d); } left -= m; const mt = mat(z.x.o); return { ...z, d0: s, d1: d, over: d > w.b, mt, late: mt.k === 'no' || (mt.d && mt.d >= s), cd: z.cum / cap }; });
    const run = sum(tl, (z) => z.run), dm = sum(tl, (z) => z.dm), t = sum(tl, (z) => z.x.t), from = w.a > TODAY ? w.a : TODAY; let av = 0; for (let x = from; x <= w.b; x = addD(x, 1)) av += open(x) / cap;
    const r = { tl, run, dm, t, days: (run + dm) / cap, av, miss: rows.length - ok.length, tph: run ? t / (run / 60) : 0 }; CACHE.set(key, r); dqPut(l, i, r); return r;
  }

  // ---------- 화면 ----------
  const df = (v) => (Math.abs(v) < 0.5 ? '<td>0</td>' : `<td class="${v < 0 ? 'lo' : 'hi'}">${v < 0 ? '-' : '+'}${n0(Math.abs(v))}</td>`);
  const seg = (k, a, on) => `<div class="wm-seg">${a.map(([v, t, s]) => `<button data-${k}="${v}" class="${String(v) === String(on) ? 'on' : ''}">${t}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  function draw() {
    const W = D.weeks, y = scrollY;
    $('#wm-main').innerHTML = `<div class="wm-top">${seg('tab', [['all', '전체'], ['wk', '주간'], ['con', '주차별 계약번호']], tab)}<span class="wm-at">주문 <b>${md(D.at.orders)} ${D.at.orders.slice(11, 16)}</b> 기준, 가동계획 <b>${md(D.at.plan)} ${D.at.plan.slice(11, 16)}</b> 반영, 마지막 저장 <b>${SAVED ? kst(SAVED.at) : '없음'}</b></span></div>
      ${tab === 'all' ? '' : seg('wk', W.map((w, i) => [i, wn(i), w.lab + (CLOSED.has(w.k) ? ' 마감' : '')]), wk)}<div class="wm-b">${tab === 'all' ? allH() : tab === 'wk' ? wkH() : conH()}</div>`;
    scrollTo(0, y);
  }
  function allH() {
    const W = D.weeks, HR = (n, f, c, tot) => `<td class="rh">${n}</td>${W.map((w, i) => f(i)).join('')}${tot}`;
    let h = `<section class="card" data-noexport><table class="wm-t"><thead><tr><th>라인</th><th>구분</th>${W.map((w, i) => `<th>${wn(i)}<small>${w.lab}${CLOSED.has(w.k) ? ' 마감' : ''}</small></th>`).join('')}<th>계</th></tr></thead>`;
    const blk = (nm, ls) => { const P = W.map((_, i) => sum(ls, (l) => plan(l, i))), K = W.map((_, i) => sum(ls, (l) => sum(picked(l, i), req))), one = ls.length === 1;
      const KP = W.map((_, i) => sum(ls, (l) => { const T = new Set(D.targets.filter((t) => t.l === l && t.w[i] > 0.05).map((t) => gkT(t.g) + '|' + t.pk)); return sum(picked(l, i).filter((o) => T.has(gkO(o) + '|' + o.pk)), req); }));   // 12/23: 선정 중 가동계획에 있는 그룹 · 품명 몫
      const Q = one ? W.map((_, i) => (CACHE.has(kOf(ls[0], i)) ? seq(ls[0], i) : dqGet(ls[0], i))) : null; if (one && Q.includes(null)) later();
      return `<tbody class="${one ? '' : 'sum'}"><tr><td class="ln" rowspan="${one ? 5 : 4}">${nm}</td><td class="rh">가동계획</td>${P.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(sum(P, (v) => v))}</td></tr>
        <tr class="k"><td class="rh">선정</td>${K.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(sum(K, (v) => v))}</td></tr><tr><td class="rh">계획 품명 선정</td>${KP.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(sum(KP, (v) => v))}</td></tr><tr><td class="rh">과부족</td>${P.map((v, i) => df(K[i] - v)).join('')}${df(sum(K, (v) => v) - sum(P, (v) => v))}</tr>
        ${one ? `<tr><td class="rh">가능일수</td>${Q.map((q) => !q ? '<td class="mu">계산 중</td>' : `<td class="${q.days > q.av + 0.05 ? 'lo' : ''}">${n1(q.days)}<small> / ${n1(q.av)}일</small></td>`).join('')}<td>${Q.includes(null) ? '' : n1(sum(Q, (q) => q.days)) + '<small>일</small>'}</td></tr>` : ''}</tbody>`; };
    h += LINES.map((l) => blk(l, [l])).join('') + blk('전 라인', LINES) + '</table></section>';
    return h + '<p class="wm-n">단위 톤. 가능일수 = 선정한 주문을 작업 순서대로 만들 때 걸리는 일수 / 그 주 가동 가능 일수(정기 휴지 뺌).</p>';
  }
  function wkH() {
    let h = `<section class="card" data-noexport><table class="wm-t"><thead><tr><th>라인</th><th>그룹</th><th>품명</th><th>가동계획</th><th>선정</th><th>과부족</th><th>선정 주문</th><th>주차 미정 주문</th><th>가능일수<small>선정 / 가동 가능</small></th></tr></thead>`;
    for (const l of LINES) {
      const M = new Map(), row = (g, pk, p) => { const k = g + '|' + pk; if (!M.has(k)) M.set(k, { g, pk, p, v: 0, s: 0, n: 0, f: 0 }); return M.get(k); };
      D.targets.forEach((t) => { if (t.l === l && t.w[wk] > 0.05) row(gkT(t.g), t.pk, t.p).v += t.w[wk]; });
      picked(l, wk).forEach((o) => { const r = row(gkO(o), o.pk, o.p); r.s += req(o); r.n++; });
      D.orders.forEach((o) => { const r = o.l === l && !wOf(o) && M.get(gkO(o) + '|' + o.pk); if (r) r.f += tg(o); });
      const R = [...M.values()].sort((a, b) => '건재수출수요'.indexOf(a.g) - '건재수출수요'.indexOf(b.g) || b.v - a.v || b.s - a.s), q = seq(l, wk), byP = {};
      q.tl.forEach((z) => { const k = gkO(z.x.o) + '|' + z.x.o.pk; byP[k] = (byP[k] || 0) + (z.run + z.dm) / C.capOf(l); });
      if (!R.length) { h += `<tbody><tr><td class="ln">${l}</td><td colspan="8" class="mu">가동계획 · 선정 없음</td></tr></tbody>`; continue; }
      h += '<tbody>' + R.map((r, i) => { const n = R.filter((x) => x.g === r.g).length, f = !i || R[i - 1].g !== r.g; return `<tr>${i ? '' : `<td class="ln" rowspan="${R.length + 1}">${l}</td>`}${f ? `<td rowspan="${n}" class="rh">${GN[r.g]}</td>` : ''}<td><b>${esc(r.p)}</b></td><td>${r.v > 0.05 ? n0(r.v) : '계획 외'}</td><td class="kk">${n0(r.s)}</td>${df(r.s - r.v)}<td>${r.n}건</td><td>${r.f > 0.5 ? n0(r.f) : '-'}</td><td>${byP[r.g + '|' + r.pk] ? n1(byP[r.g + '|' + r.pk]) + '일' : '-'}</td></tr>`; }).join('')
        + `<tr class="wsum"><td colspan="2">${l} 계</td><td>${n0(sum(R, (r) => r.v))}</td><td class="kk">${n0(sum(R, (r) => r.s))}</td>${df(sum(R, (r) => r.s - r.v))}<td>${sum(R, (r) => r.n)}건</td><td>${n0(sum(R, (r) => r.f))}</td><td class="${q.days > q.av + 0.05 ? 'lo' : ''}">${n1(q.days)} / ${n1(q.av)}일</td></tr></tbody>`;
    }
    return h + '</table></section><p class="wm-n">단위 톤. 주차 미정 주문 = 같은 라인 · 그룹 · 품명에서 아직 주차를 안 정한 미지시량. 부족하면 여기서 채울 수 있음.</p>';
  }
  const HEAD = ['순서', '생산 예정일', '누계 일수', '계약번호', '행번', '품명', '두께', '폭', '상도코드', '고객사', '최종고객사', '목적지', '담당자', '납기', '주문량', '요청량', 't/시간', '생산 시간', '전환 휴지', '소재', '점검'];
  const chk = (z) => [z.over ? '주차 초과' : '', z.late ? '소재 미확보' : '', z.x.o.due && z.d1 > z.x.o.due ? '납기 경과' : '', z.warn ? '두께 · 폭' : ''].filter(Boolean), CS = { '주차 초과': '초과', '소재 미확보': '소재', '납기 경과': '납기', '두께 · 폭': '규격' };
  const hs = (m) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;
  const dT = (z) => (z.d0 === z.d1 ? dw(z.d0) : `${md(z.d0)}~${md(z.d1)}`);
  function conH() {
    const Ls = LINES.filter((l) => picked(l, wk).length);
    if (!Ls.length) return `<section class="card wm-e">${wn(wk)}에 선정한 주문이 없습니다.</section>`;
    if (!Ls.includes(ln)) ln = Ls[0];
    const q = seq(ln, wk), c = q.tl.map(chk), k = (t) => c.filter((x) => x.includes(t)).length;
    return `<div class="wm-lh">${seg('ln', LINES.map((l) => [l, l, `${picked(l, wk).length}건`]), ln)}<span class="sp"></span><button class="btn" id="wm-cp">계약번호 복사</button><button class="btn" id="wm-xl">엑셀</button></div>
      <div class="wm-k"><div class="m"><b>${n1(q.days)}<small> / ${n1(q.av)}일</small></b><span>가능일수 / 가동 가능 일수</span></div><div><b>${n0(q.t)}<small> / ${n0(plan(ln, wk))}톤</small></b><span>선정 / 가동계획</span></div><div><b>${q.tl.length}<small>건</small></b><span>주문</span></div><div><b>${n1(q.tph)}</b><span>평균 t/시간</span></div><div><b>${hm(q.dm)}</b><span>전환 휴지</span></div><div class="${k('소재 미확보') ? 'lo' : ''}"><b>${k('소재 미확보')}<small>건</small></b><span>소재 미확보</span></div><div class="${k('주차 초과') ? 'lo' : ''}"><b>${k('주차 초과')}<small>건</small></b><span>주차 초과</span></div></div>
      <section class="card" data-noexport><table class="wm-t con"><thead><tr>${HEAD.map((t) => `<th>${t === '두께' ? '두께×폭' : t === '계약번호' ? '계약번호-행번' : t === '고객사' ? '고객사<small>최종고객사</small>' : /시간|휴지/.test(t) ? t + '<small>시:분</small>' : t}</th>`).filter((_, i) => i !== 4 && i !== 7 && i !== 10).join('')}</tr></thead><tbody>${q.tl.map((z, i) => { const o = z.x.o, f = !i || q.tl[i - 1].d0 !== z.d0, ov = z.over && !(i && q.tl[i - 1].over); return `${ov ? `<tr class="ov"><td colspan="18">여기부터 ${wn(wk)}(${D.weeks[wk].lab}) 초과</td></tr>` : ''}<tr class="${f ? 'df' : ''}"><td><b>${i + 1}</b></td><td class="dd">${dT(z)}</td><td>${n1(z.cd)}</td><td class="cn">${esc(o.id)}</td><td><b>${esc(o.p)}</b></td><td>${o.thk}×${o.wdt}</td><td>${esc(o.top || '-')}</td><td class="tx" title="${esc(o.cus)}${o.lc ? ' / 최종 ' + esc(o.lc) : ''}">${esc(cn(o.cus))}${o.lc && cn(o.lc) !== cn(o.cus) ? `<small>${esc(cn(o.lc))}</small>` : ''}</td><td class="tx" title="${esc(o.dst)}">${esc(o.dst || '-')}</td><td>${esc(o.man || '-')}</td><td>${md(o.due)}</td><td>${o.ord != null ? n1(o.ord) : '-'}</td><td class="kk">${n1(z.x.t)}</td><td title="${esc(z.src)}">${n1(z.th)}</td><td>${hs(z.run)}</td><td>${z.dm > 0.5 ? hs(z.dm) : '-'}</td><td class="m-${z.mt.k}">${z.mt.t}${z.mt.s ? `<small>${z.mt.s}</small>` : ''}</td><td class="lo" title="${c[i].join(', ')}">${c[i].map((x) => CS[x]).join('·')}</td></tr>`; }).join('')}</tbody><tfoot><tr><td colspan="11">${q.tl.length}건 계</td><td>${n1(sum(q.tl, (z) => z.x.o.ord || 0))}</td><td>${n1(q.t)}</td><td>${n1(q.tph)}</td><td>${hs(q.run)}</td><td>${hs(q.dm)}</td><td colspan="2"></td></tr></tfoot></table></section>
      <p class="wm-n">순서 · 시간은 생산 가능일 계산과 같은 규칙입니다. 이미 작업지시가 내려간 물량은 넣지 않았습니다.${q.miss ? ` 두께 · 폭을 못 찾은 ${q.miss}건은 뺐습니다.` : ''}</p>`;
  }
  const rowX = (z, i) => { const o = z.x.o, k = o.id.lastIndexOf('-'); return [i + 1, dT(z), Math.round(z.cd * 10) / 10, o.id.slice(0, k), o.id.slice(k + 1), o.p, +o.thk, +o.wdt, o.top, o.cus, o.lc || '', o.dst || '', o.man, o.due, o.ord != null ? Math.round(o.ord * 10) / 10 : '', Math.round(z.x.t * 10) / 10, Math.round(z.th * 10) / 10, Math.round(z.run), Math.round(z.dm), z.mt.t + (z.mt.s ? ' ' + z.mt.s : ''), chk(z).join(', ')]; };
  async function excel() {                                              // 그 주차의 라인별 시트
    if (!window.ExcelJS) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    const wb = new ExcelJS.Workbook(), H = HEAD.map((h) => (/시간|휴지/.test(h) ? h + '(분)' : h === '요청량' || h === '주문량' ? h + '(톤)' : h)), bd = { style: 'thin', color: { argb: 'FFB8C0CC' } };
    LINES.forEach((l) => { const q = seq(l, wk); if (!q.tl.length) return; const ws = wb.addWorksheet(l, { views: [{ state: 'frozen', ySplit: 2, xSplit: 5 }] });
      ws.addRow([`${wn(wk)}(${D.weeks[wk].lab}) ${l} 대상재 작업 순서: ${q.tl.length}건 ${n0(q.t)}톤, 가능일수 ${n1(q.days)}일 / 가동 가능 ${n1(q.av)}일`]).font = { bold: true, size: 13 }; ws.addRow(H); q.tl.forEach((z, i) => ws.addRow(rowX(z, i)));
      const n = ws.rowCount; ws.addRow(H.map((_, i) => (i === 0 ? '계' : i === 14 || i === 15 || i === 17 || i === 18 ? { formula: `SUM(${'ABCDEFGHIJKLMNOPQRSTU'[i]}3:${'ABCDEFGHIJKLMNOPQRSTU'[i]}${n})` } : ''))).font = { bold: true };
      ws.eachRow((r, i) => { if (i > 1) for (let c = 1; c <= H.length; c++) { const x = r.getCell(c); x.alignment = { horizontal: 'center', vertical: 'middle' }; x.border = { top: bd, bottom: bd, left: bd, right: bd }; if (i === 2) { x.font = { bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3F5F' } }; } } });
      [6, 14, 9, 16, 7, 9, 7, 8, 12, 24, 24, 16, 9, 12, 11, 11, 8, 13, 13, 18, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w)); });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()])); a.download = `주차별_대상재_${wn(wk)}_${D.weeks[wk].a.slice(5).replace('-', '')}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !D) return; const s = b.dataset;
    if (s.tab) { tab = s.tab; return draw(); } if (s.wk) { wk = +s.wk; return draw(); } if (s.ln) { ln = s.ln; return draw(); }
    if (b.id === 'wm-xl') { b.disabled = true; try { await excel(); } finally { b.disabled = false; } }
    if (b.id === 'wm-cp') { await navigator.clipboard.writeText(seq(ln, wk).tl.map((z) => z.x.o.id).join('\n')); b.textContent = '복사했습니다'; setTimeout(() => (b.textContent = '계약번호 복사'), 1500); }
  });

  // ---------- 열기 ----------
  async function open(pw) {
    try {
      const f = async (n) => { const e = await GP.latest(n); if (!e) throw new Error('자료 없음: ' + n); return e; };
      const [k, w, c, s] = await Promise.all(['wsel_key.enc.json', 'wsel.enc.json', 'capcalc.enc.json', 'sched.enc.json'].map(f));
      MK = (await GP.decryptJSON(k, pw)).k; [D, B, S] = await Promise.all([GP.decryptJSON(w, MK), GP.decryptJSON(c, pw), GP.decryptJSON(s, pw)]); C.setB(B); C.setChg(true);
      const [b, cl] = await Promise.all([pull(SK), pull(SK + '_close')]); SEL = (b && b.d.sel) || {}; if (b) SAVED = { at: b.at, who: b.who }; HAND = { weeks: (cl && cl.d.weeks) || [], open: (cl && cl.d.open) || [] }; shut(); wk = nc(); await logs();   // 처음 고르는 주 = 마감 안 된 1주차(mk/mk.js 와 같게)
      localStorage.setItem(PW_KEY, pw); $('#wm-lock').hidden = true; $('#wm-main').hidden = false; draw();
      setInterval(async () => { if (!document.hidden) try { const c_ = shut(); if ((await logs()) || c_) draw(); } catch (e) { /* 다음에 */ } }, 60000);
      window.WSELM_PULL = async () => { const k = await logs(); if (k) draw(); return k; };   // 새 판(rn/wselm.html)이 마케팅 저장값을 바로 받을 때 부름
    } catch (e) { $('#wm-lock h2').textContent = '분석 암호'; $('#wm-form').hidden = false; $('#wm-msg').textContent = /암호|자료/.test(e.message) ? e.message : '자료를 못 읽었습니다: ' + e.message; }
  }
  $('#wm-form').addEventListener('submit', (e) => { e.preventDefault(); open($('#wm-pw').value); });
  const p0 = localStorage.getItem(PW_KEY); if (p0) open(p0); else { $('#wm-lock h2').textContent = '분석 암호'; $('#wm-form').hidden = false; }
})();
