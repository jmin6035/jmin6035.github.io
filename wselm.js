/* 주차별 대상재(가동포털 관리용, 12/22 사용자 '이걸 관리하는 가동포탈에 탭 하나 — 전체 / 주간 / 선택된 주차별 계약번호 모음, 순서 규칙대로 생산 가능일 순 · 가능일수도').
   누가 여나 = 수주섹션 · 처음 알고 싶은 것 = '마케팅이 고른 것으로 이번 주 라인이 며칠 도나, 무엇부터 만드나'.
   자료  wsel.enc.json(주문 · 가동계획 톤) + 마케팅 저장값(Supabase cgl_capcalc skey 'wsel': 옛 저장본 'save' 위에 'log' 를 차례로 얹음 — mk/mk.js 와 같은 규칙) + capcalc.enc.json(t/hr · 전환 휴지) + sched.enc.json(소재 입고)
   열쇠  wsel_key.enc.json(분석 암호로 잠근 마케팅 암호, tools/wsel_data.py admin())
   순서 · 시간 = 생산 가능일 계산(capcalc.js CCE)과 같은 계산. 생산 예정일 = 주차 첫날(지났으면 오늘)부터 하루 24시간에서 그날 정기 휴지(B.down)를 뺀 시간으로 차례로 채움 */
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
  const lkey = () => LKEY || (LKEY = crypto.subtle.importKey('raw', enc.encode(MK), 'PBKDF2', false, ['deriveKey']).then((k) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('mk-wsel-log-v1'), iterations: 600000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])));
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
  const wOf = (o) => (!NOLOC && ADDL.has(o.id) ? ADDL.get(o.id) : (live(SEL[o.id]) && SEL[o.id].w) || ''), req = (o) => { const s = SEL[o.id]; return !live(s) || s.q == null ? tg(o) : o.wo > 0 || (s.b != null && s.q <= s.b + 0.05) ? Math.min(s.q, tg(o)) : s.q; };
  /* 마감 = mk/mk.js 와 같게(12/23): 그 주 시작(목) 전날 수요일 13시가 지났거나 손으로 닫은 주, 손으로 연 주는 열림. 13시가 지난 앞쪽 주는 '확정', 그다음 주부터 1주차 */
  const due13 = (w) => new Date(w.k + 'T00:00:00+09:00').getTime() - 11 * 3600e3, past = (w) => Date.now() >= due13(w);
  function shut() { const c = new Set(D.weeks.filter((w) => (past(w) || HAND.weeks.includes(w.k)) && !HAND.open.includes(w.k)).map((w) => w.k)), ch = c.size !== CLOSED.size || [...c].some((k) => !CLOSED.has(k)); CLOSED = c; return ch; }
  const nc = () => { let i = 0; while (i < D.weeks.length - 1 && past(D.weeks[i])) i++; return i; }, wn = (i) => (i < nc() ? '확정' : `${Math.floor((new Date(new Date(D.weeks[i].a + 'T00:00:00Z').getTime() + 3 * 864e5).getUTCDate() - 1) / 7) + 1}주차`);
  const picked = (l, i) => D.orders.filter((o) => o.l === l && wOf(o) === D.weeks[i].k && (NOLOC || !PEND.has(o.id))), plan = (l, i) => sum(D.targets.filter((t) => t.l === l), (t) => t.w[i]);
  /* 신청 톤(12/28): 신청한 때의 요청량(wsel_hist.enc.json req, tools/wsel_hist.py) = 지시 내려간 톤 + 남은 톤. 지시가 다 내려가 주문 목록에서 빠진 주문도 셈. 작업 순서 · 가능일수는 남은 톤으로 */
  let REQ = {};
  const full = (o) => { const r = REQ[o.id], v = req(o); return r && r.w === wOf(o) ? Math.max(r.t, v) : v; };
  const items = (l, i) => { const w = D.weeks[i].k, ids = new Set(D.orders.map((o) => o.id)), a = picked(l, i).map((o) => ({ g: gkO(o), pk: o.pk, p: o.p, t: full(o), left: Math.min(full(o), req(o)) }));
    Object.entries(REQ).forEach(([id, r]) => { if (r.w === w && r.l === l && !ids.has(id) && (SEL[id] || {}).w === w) a.push({ g: r.g, pk: r.pk, p: r.p, t: r.t, left: 0 }); }); return a; };
  let DT = {}, CGP = {}, CCPO = {}, CCR = {};   // 도금 주문 생산량 · 컬러 쪽 입고(발주별) — 없으면 예전 판정
  function pgLeft(o, c) {                // 끝난 도금 계약의 코일이 아직 컬러로 안 들어온 것이 남았나
    const need = Math.max(1.5, req(o) * 0.05), prod = CGP[c.pg] != null ? CGP[c.pg] : (S.gprod || {})[c.pg], use = CCPO[c.pg];
    if (!use) return true;
    const ent = Object.values(use).reduce((a, v) => a + v.ent, 0);
    if (prod != null) return prod - ent > need;
    const k = o.id.replace(/-(?=[^-]*$)/, '|'), mine = use[(CCPO.by || {})[k]], x = DT[k] || [], md_ = /^(\d+)\/(\d+)$/.exec(x[4] || '');
    if (x[5] === '생산' && md_) {          // 12/24 검수: 생산 톤 자료가 없을 때 — 도금한 지 45일 안이면 아직 들어오는 중
      const now = new Date(), d_ = new Date(now.getFullYear(), +md_[1] - 1, +md_[2]); if (d_ > now) d_.setFullYear(d_.getFullYear() - 1);
      if ((now - d_) / 864e5 <= 45) return true;
    }
    return !(mine && mine.ent > 0 && mine.stock < need);
  }
  function cgWait(x) {                  // 12/24 검수: 작업지시 전 도금 대기는 모두 같은 글 — 생산 일정 상세의 라인 · 예정일
    const wo = x[7] && (S.gwo || {})[String(x[7]).replace(/-(?=[^-]*$)/, '|')];   // 대신 잡힌 도금 계약에 작업지시가 내려갔으면 그 지시
    if (wo) return { t: `도금 지시 ${md(wo[1])}`, s: wo[2] || '', k: 'pt', d: wo[1] };
    const m = x[5] === '예정' && /^(\dCGL)\s+(\d+\/\d+)$/.exec(x[4] || '');
    return m ? { t: `도금 예정 ${m[2]}`, s: `${m[1]} · 작업지시 전`, k: 'pt' } : { t: '도금 대기', s: '작업지시 전', k: 'pt' };
  }
  function held(o) {                    // 12/28 규칙 19: MES 확보량이 있거나 그 주문 발주의 소재가 컬러에 요청량 이상 있으면 '없음 · 미정'이라 하지 않음
    const r = CCR[o.id.replace(/-(?=[^-]*$)/, '|')];
    return r && (r.mat >= 0.5 || (req(o) > 0.5 && r.stock >= req(o))) ? { t: '소재 있음', s: '미매치', k: 'pt' } : null;
  }
  /* 12/29 사용자 '어제 개선하라고 한 그 버전으로'(12/28 도금 차수별 대상재 소재 입고 칸과 같은 규칙 · 컬러는 매치 안 된 것을 자가재 생산 대기 · 업체 인도납기로, '소재 있음' 같은 판단 금지):
     매치 → MES 매치량 / 자가재(이어진 도금 계약) → 도금 소재가 다 들어왔으면 '자가재 생산 대기'(작은 글 도금 지시 · 예정), 아니면 도금 소재의 입고 상태 /
     컬러 소재 → 발주번호 없음 = '소재 발주번호 없음', 다 들어옴 = '입고 완료', 일부 = '입고 n / 발주 n톤', 안 들어옴 = 포스코 공정(없으면 업체명 미입고) + 인도납기(지났으면 '지남') */
  function poSt(list) {
    const ps = (list || []).map((x) => S.po[x]).filter(Boolean); if (!ps.length) return null;
    const ord = ps.reduce((a, p) => a + (p.ordT || 0), 0), got = ps.reduce((a, p) => a + (p.gotT || 0), 0);
    if (ps.every((p) => p.done)) return { t: '입고 완료', s: '소재 매치 전', k: 'pt', in: 1 };   // 12/29 사용자 '입고완료/소재 매치 전 으로'
    if (got > 0.05) return { t: `입고 ${n1(got)} / 발주 ${n1(ord)}톤`, k: 'pt', got: 1 };
    const p = ps.filter((x) => !x.done).sort((a, b) => String(a.dle || '9').localeCompare(String(b.dle || '9')))[0], a0 = (p.arr || [])[0] || [];
    const stg = p.cls === 'POSCO' && a0[2] ? `포스코 ${a0[2]}` : `${String(p.sup || '발주').replace(/\(주\)|주식회사/g, '').trim()} 미입고`;
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), late = p.dle && p.dle < today, ds = (p.arr || []).map((x) => x[0]).filter(Boolean).sort();
    return { t: stg, s: p.dle ? `인도납기 ${md(p.dle)}${late ? ' 지남' : ''}` : '인도납기 없음', k: late ? 'no' : 'pt', d: ds[ds.length - 1] || p.dle || '' };
  }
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
  function mat(o) {
    if (o.mch >= req(o) - 0.05) return { t: '매치', k: 'ok' };
    const key = o.id.replace(/-(?=[^-]*$)/, '|'), c = S.cx[key] || {}, part = o.mch > 0.05 ? `${n0(o.mch)}톤 매치` : '', w = (r) => (part ? Object.assign({}, r, { s: r.in ? part : part + (r.s ? ' · ' + r.s : '') }) : r);
    // 12/29 사용자 'PGC 맞냐': PGCX 계약은 도금 → 컬러가 같은 계약번호(MES 도금 · 컬러 미결 주문 표 둘 다에 있음) — 자가재 = 같은 계약의 도금 단계, 도금 소재(F/H) 발주는 그 도금 계약에 걸림
    const pgk = c.pg || (/^PG/.test(o.id) && (S.gx[key] || (S.grem || {})[key] != null) ? key : '');
    if (pgk) {
      if ((S.grem || {})[pgk] != null && S.grem[pgk] <= 0.5) {
        if (part || pgLeft(o, Object.assign({}, c, { pg: pgk }))) return { t: '도금 완료', s: part || '입고 대기', k: 'pt' };
        const x = DT[key] || []; return x[7] ? w({ t: '자가재 생산 대기', k: 'pt' }) : { t: '소재 발주번호 없음', k: 'no' };   // 12/29 사용자 '도금 지시 예정일 지워라'
      }
      const st = poSt((S.gx[pgk] || {}).po);
      if (st && !st.in && !st.got) return w(Object.assign({}, st, { t: '도금 소재 ' + st.t }));   // F/H 가 아직 하나도 안 들어옴
      return w({ t: '자가재 생산 대기', s: st && st.got ? 'F/H ' + st.t : '', k: 'pt' });          // 12/29 사용자 'f/h 로 들어왔으면 자가재 생산 대기'
    }
    const st = poSt(c.po);
    if (st) return w(st);
    // 12/29 사용자 'P2ZZ 이건 뭔지 · 진행 중 발주 없음은 뭔지 알 수가 있어야지': 발주번호 · 내부 말을 적지 않음
    if (c.a1) return w({ t: '자가재 생산 대기', k: 'pt' });                                      // 컬러 소재가 자사 도금 제품(A1 발주) — 아직 컬러에 매치 전
    if (c.pno) return w({ t: '입고 완료', s: '소재 매치 전', k: 'pt', in: 1 });                  // 발주가 미결 발주 표에서 빠짐 = 발주 종결(다 들어옴)
    return part ? { t: part, k: 'pt' } : { t: '소재 발주번호 없음', k: 'no' };
  }
  window.WSELM_MATALL = () => D.orders.map((o) => [o.id, o.l, wOf(o) || '', mat(o)]);   // 검사용(읽기만)
  /* ---------- 12/24 사용자 '여기서 순서를 짜 보려 한다 · 삭제 · S/D나 Test 는 그 날짜에 박아 놓고 시간 · 순서 설정' ----------
     ED.ord['라인|주 시작일'] = 손으로 정한 주문 순서(없으면 규칙 순서) · ED.fix[라인][정지 id] = { st 시작(분) · min 길이 · after 이 주문 뒤 · del · add(손으로 넣은 것: d 날짜 · txt) }
     Supabase cgl_capcalc skey 'wsel_seq' 저장본 하나(마케팅 암호로 잠금). 저장 · 삭제는 관리자 암호를 넣은 사람만(wsel_admin.enc.json 이 풀려야 함) */
  let ED = { ord: {}, fix: {}, h7: 1 }, EDB = '{"ord":{},"fix":{},"h7":1}', ADM = false, EDAT = null, BK = {};
  /* 12/24 사용자 '뺀 것 빼고 얼마 나오는지 · 원하는 것 추가 · 다음에 할 것': 저장 전 변경 = 삭제(PEND) + 추가 · 다음 주차로(ADDL: 주문 → 주차 키). NOLOC = 변경 전 값을 셀 때만 켬 */
  const ADDL = new Map(); let NOLOC = false, BASE = {};
  const PEND = new Set();   // 12/24 사용자 '관리자 암호는 순서 편집 · 삭제 후 저장할 때만': 삭제는 저장 전까지 이 화면에서만 빠짐
  const ek = (l, i) => l + '|' + D.weeks[i].k, edTouch = () => { CACHE.clear(); BK = {}; };
  /* 12/24 사용자 '우린 7시를 기준으로 한다 · 12/24 생산은 아침 7시부터': 하루 = 07:00 ~ 다음 날 07:00. 분 위치 0 = 07:00, 1,020 = 다음 날 00:00, 1,440 = 다음 날 07:00 */
  const DAY0 = 420, m2t = (m) => { const v = (Math.max(0, Math.min(1440, Math.round(m))) + DAY0) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; }, t2m = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (Math.min(1439, +m[1] * 60 + +m[2]) + 1440 - DAY0) % 1440 : 0; };
  // 12/24 전에 저장한 정지 시작 분은 00:00 기준 → 07:00 기준으로 옮김(h7 = 옮긴 저장본)
  const ed7 = (d) => { const E = { ord: d.ord || {}, fix: d.fix || {}, h7: 1 }; if (!d.h7) Object.values(E.fix).forEach((F) => Object.values(F).forEach((f) => { if (f && f.st != null) f.st = (+f.st + 1440 - DAY0) % 1440; })); return E; };
  function blocks(l) {                                                  // 그 라인의 정지 줄 = 가동 파일(계산에 쓰는 일별 정지 분과 합이 같게) + 손으로 고친 것
    if (BK[l]) return BK[l];
    const dn = (B.down || {})[l] || {}, by = {}, out = [], F = (ED.fix || {})[l] || {};
    (D.downs || []).forEach((x) => { if (x.l === l) (by[x.d] = by[x.d] || []).push(x); });
    for (const d of Object.keys(dn)) { let rest = dn[d]; (by[d] || []).forEach((x, n) => { const m = Math.min(rest, x.min); if (m >= 1) out.push({ id: `${l}|${d}|${n}`, d, min: m, txt: String(x.txt || '정지').replace('계힉', '계획'), kind: x.kind }); rest -= m; }); if (rest >= 1) out.push({ id: `${l}|${d}|r`, d, min: rest, txt: '단축 가동', kind: 'short' }); }
    const res = out.map((b) => ({ ...b, st: 0, ...(F[b.id] || {}), d: b.d })).filter((b) => !b.del);
    Object.entries(F).forEach(([id, v]) => { if (v.add && !v.del && v.d) res.push({ kind: 'add', txt: '정지', st: 0, min: 60, ...v, id }); });
    return (BK[l] = res.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.st || 0) - (b.st || 0))));
  }
  const dnOf = (l) => { const m = {}; blocks(l).forEach((b) => (m[b.d] = (m[b.d] || 0) + b.min)); return m; };
  const kOf = (l, i) => l + i + JSON.stringify(picked(l, i).filter((o) => req(o) > 0.05).map((o) => [o.id, req(o)])) + JSON.stringify([(ED.ord || {})[ek(l, i)] || 0, (ED.fix || {})[l] || 0]);
  /* 12/23 사용자 '로딩이 너무 오래 걸린다': 전체 표가 뜰 때마다 라인 4 × 주차 5 의 작업 순서를 새로 짜느라 8초쯤 걸렸음 → 가능일수 숫자 두 개만 localStorage 에 적어 둠(선정 주문 · 요청량 · 주문 자료 시각 · 주 시작일이 같으면 그 값). 작업 순서 자체는 주간 · 계약번호 탭을 열 때 계산 */
  const DQK = 'wselm-dq-v3', hsh = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + t.length.toString(36); };
  let DQ = null; const dqAll = () => { if (!DQ) { try { DQ = JSON.parse(localStorage.getItem(DQK) || '{}') || {}; } catch (e) { DQ = {}; } } return DQ; };
  const dqKey = (l, i) => { const w = D.weeks[i], t = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10); return l + '|' + w.k + '|' + hsh(kOf(l, i) + '|' + ((D.at && D.at.orders) || '') + '|' + (t > w.a ? t : w.a) + '|' + ((S && (S.created || S.savedAt || S.built)) || '') + '|' + C.capOf(l) + '|' + (D.downs || []).filter((x) => x.l === l && x.d >= w.a && x.d <= w.b).map((x) => x.d + x.min).join(',')); };   // 12/28 검수 틀림: 하루 용량 · 정지가 바뀌면 저장값을 다시 계산
  const dqGet = (l, i) => { const v = dqAll()[dqKey(l, i)]; return v ? { days: v[0], av: v[1] } : null; };
  const dqPut = (l, i, q) => { try { const A = dqAll(), k = dqKey(l, i); if (A[k]) return; A[k] = [Math.round(q.days * 1000) / 1000, Math.round(q.av * 1000) / 1000, Date.now()]; const ks = Object.keys(A); if (ks.length > 400) ks.sort((a, b) => A[a][2] - A[b][2]).slice(0, ks.length - 300).forEach((x) => delete A[x]); localStorage.setItem(DQK, JSON.stringify(A)); } catch (e) { /* 저장 못 해도 계산은 됨 */ } };
  let lt = 0; function later() { if (lt) return; lt = setTimeout(() => { lt = 0; for (const l of LINES) for (let i = 0; i < D.weeks.length; i++) if (!CACHE.has(kOf(l, i)) && !dqGet(l, i)) { dqPut(l, i, seq(l, i)); if (tab === 'all') draw(); return; } }, 20); }
  function seq(l, i) {                                                  // 라인 · 주차의 작업 순서 → 줄마다 생산 예정일 · 누계 일수
    const os = picked(l, i).filter((o) => req(o) > 0.05), key = kOf(l, i); if (CACHE.has(key)) return CACHE.get(key);
    const rows = os.map((o, n) => { const k = o.id.lastIndexOf('-'), r = { con: o.id.slice(0, k), ln: o.id.slice(k + 1), key: o.id, id: n, qv: req(o), qvKg: false, t: req(o), thk: +o.thk, wdt: +o.wdt, top: o.top, pre: [], tline: l, o }; C.fill(r); r.t = req(o); return r; });
    C.assign(rows); rows.forEach((r) => (r.line = l));
    const ok = rows.filter((r) => r.thk > 0 && r.wdt > 0), cap = C.capOf(l), w = D.weeks[i];
    const man = (ED.ord || {})[ek(l, i)], rule = ok.length ? C.order(ok, l) : [], fresh = new Set();
    let sorted = rule; if (man && man.length) { const pos = new Map(man.map((id, n) => [id, n])), a = rule.filter((r) => pos.has(r.key)).sort((x, y) => pos.get(x.key) - pos.get(y.key)), b = rule.filter((r) => !pos.has(r.key)); b.forEach((r) => fresh.add(r.key)); sorted = a.concat(b); }
    const st = sorted.length ? C.steps(sorted, l) : [];
    /* 하루 = 용량 cap 분. 정지 줄은 그 날짜 안에서 시작 시각(또는 '이 주문 뒤')에 놓고, 주문은 남는 시간을 차례로 채움. 정지 분 합이 예전 B.down 과 같으므로 날짜 · 일수는 고치기 전과 같음 */
    const BL = blocks(l), dnm = dnOf(l), open = (x) => Math.max(0, cap - (dnm[x] || 0)), from = w.a > TODAY ? w.a : TODAY, evs = [], placed = new Set();
    let ap = 0, aw = 0;   // 12/24 검수: 정지 뒤 시각 = 정지 끝(벽시계)부터 남은 용량을 남은 시간에 폄(전체에 1440/cap 를 곱하면 다음 주문 시작이 정지 끝과 어긋남)
    const wallN = (p) => (cap - ap > 1e-6 ? Math.min(1440, aw + (p - ap) * (1440 - aw) / (cap - ap)) : 1440), wall = (p) => m2t(wallN(p)), toPos = (m) => (1440 - aw > 1e-6 ? ap + Math.max(0, m - aw) * (cap - ap) / (1440 - aw) : cap);
    let d = from, pos = 0; const todo = (x) => BL.filter((b) => b.d === x && !placed.has(b.id)), eff = (b) => Math.min(Math.max(0, cap - b.min), toPos(b.st || 0));
    const put = (b) => { const s0 = pos, W0 = wallN(s0), m = Math.min(b.min, Math.max(0, cap - pos)), end = Math.min(1440, W0 + b.min); pos += m; placed.add(b.id); ap = pos; aw = end; evs.push({ k: 'b', b, d, s: s0, e: pos, t0: m2t(W0), t1: m2t(end) }); };   // 정지 줄 끝 시각 = 시작 + 길이(벽시계 분)
    const due = () => todo(d).filter((b) => !b.after || !sorted.some((r) => r.key === b.after)).sort((a, b) => eff(a) - eff(b)).find((b) => eff(b) <= pos + 0.01);
    const nextS = () => { const a = todo(d).filter((b) => !b.after || !sorted.some((r) => r.key === b.after)).map(eff).filter((v) => v > pos + 0.01); return a.length ? Math.min(...a) : cap; };
    const endDay = () => { todo(d).forEach(put); d = addD(d, 1); pos = 0; ap = 0; aw = 0; };
    const tl = st.map((z) => { let m = z.run + z.dm, s = null, sp = 0, t0w = '', guard = 0; const bd = {};
      while (m > 0.0001 && guard++ < 4000) { const b = due(); if (b) { put(b); continue; } if (pos >= cap - 0.0001) { endDay(); continue; } const lim = nextS(), take = Math.min(m, lim - pos); if (take <= 0.0001) { endDay(); continue; } if (s == null) { s = d; sp = pos; t0w = wall(pos); } pos += take; m -= take; bd[d] = (bd[d] || 0) + take; }
      if (s == null) { s = d; sp = pos; t0w = wall(pos); } const e1 = d, ep = pos, mt = mat(z.x.o), row = { ...z, d0: s, d1: e1, t0: t0w, t1: wall(ep), over: e1 > w.b, mt, late: mt.k === 'no' || (mt.d && mt.d >= s), cd: z.cum / cap, fresh: fresh.has(z.x.key), bd };
      evs.push({ k: 'o', z: row, d: s, s: sp });
      BL.filter((b) => b.after === z.x.key && b.d === d && !placed.has(b.id)).forEach(put);                 // '이 주문 뒤'로 둔 정지
      return row; });
    const lastD = d > w.b ? d : w.b; for (let g = 0; d <= lastD && g < 60; g++) { todo(d).sort((a, b) => eff(a) - eff(b)).forEach((b) => { if (eff(b) > pos) pos = eff(b); put(b); }); d = addD(d, 1); pos = 0; ap = 0; aw = 0; }   // 남은 날의 정지도 표에
    evs.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.s - b.s || (a.k === 'b' ? -1 : 1)));
    const run = sum(tl, (z) => z.run), dm = sum(tl, (z) => z.dm), t = sum(tl, (z) => z.x.t); let av = 0; for (let x = from; x <= w.b; x = addD(x, 1)) av += open(x) / cap;
    const r = { tl, rows: evs.filter((e) => e.k === 'o' || (e.d >= from && e.d <= lastD)), manual: !!(man && man.length), nFresh: fresh.size, run, dm, t, days: (run + dm) / cap, av, miss: rows.length - ok.length, tph: run ? t / (run / 60) : 0 }; CACHE.set(key, r); dqPut(l, i, r); return r;
  }

  // ---------- 화면 ----------
  const df = (v) => (Math.abs(v) < 0.5 ? '<td>0</td>' : `<td class="${v < 0 ? 'lo' : 'hi'}">${v < 0 ? '-' : '+'}${n0(Math.abs(v))}</td>`);
  const seg = (k, a, on) => `<div class="wm-seg">${a.map(([v, t, s]) => `<button data-${k}="${v}" class="${String(v) === String(on) ? 'on' : ''}">${t}${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div>`;
  function draw() {
    const W = D.weeks, y = scrollY;
    $('#wm-main').innerHTML = `<div class="wm-top">${seg('tab', [['all', '전체'], ['wk', '주간'], ['con', '주차별 계약번호']], tab)}<span class="wm-at">주문 <b>${md(D.at.orders)} ${D.at.orders.slice(11, 16)}</b> 기준, 가동계획 <b>${md(D.at.plan)} ${D.at.plan.slice(11, 16)}</b> 반영, 마지막 저장 <b>${SAVED ? kst(SAVED.at) : '없음'}</b></span></div>
      ${tab === 'all' ? '' : seg('wk', W.map((w, i) => [i, wn(i), w.lab + (CLOSED.has(w.k) ? ' 마감' : '')]), wk)}<div class="wm-b">${tab === 'all' ? allH() : tab === 'wk' ? wkH(wk) : conH()}</div>`;
    scrollTo(0, y);
  }
  function allH() {
    const W = D.weeks, HR = (n, f, c, tot) => `<td class="rh">${n}</td>${W.map((w, i) => f(i)).join('')}${tot}`;
    let h = `<section class="card" data-noexport><table class="wm-t"><thead><tr><th>라인</th><th>구분</th>${W.map((w, i) => `<th>${wn(i)}<small>${w.lab}${CLOSED.has(w.k) ? ' 마감' : ''}</small></th>`).join('')}<th>계</th></tr></thead>`;
    const blk = (nm, ls) => { const P = W.map((_, i) => sum(ls, (l) => plan(l, i))), IT = W.map((_, i) => ls.flatMap((l) => items(l, i))), K = IT.map((a) => sum(a, (x) => x.t)), G = IT.map((a) => sum(a, (x) => x.t - x.left)), one = ls.length === 1;
      const KP = W.map((_, i) => sum(ls, (l) => { const T = new Set(D.targets.filter((t) => t.l === l && t.w[i] > 0.05).map((t) => gkT(t.g) + '|' + t.pk)); return sum(items(l, i).filter((x) => T.has(x.g + '|' + x.pk)), (x) => x.t); }));   // 12/23: 선정 중 가동계획에 있는 그룹 · 품명 몫
      const Q = one ? W.map((_, i) => (CACHE.has(kOf(ls[0], i)) ? seq(ls[0], i) : dqGet(ls[0], i))) : null; if (one && Q.includes(null)) later();
      return `<tbody class="${one ? '' : 'sum'}"><tr><td class="ln" rowspan="${one ? 6 : 5}">${nm}</td><td class="rh">가동계획</td>${P.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(sum(P, (v) => v))}</td></tr>
        <tr class="k"><td class="rh">선정</td>${K.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(sum(K, (v) => v))}</td></tr><tr><td class="rh">지시</td>${G.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(sum(G, (v) => v))}</td></tr><tr><td class="rh">계획 품명 선정</td>${KP.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(sum(KP, (v) => v))}</td></tr><tr><td class="rh">과부족</td>${P.map((v, i) => df(K[i] - v)).join('')}${df(sum(K, (v) => v) - sum(P, (v) => v))}</tr>
        ${one ? `<tr><td class="rh">가능일수</td>${Q.map((q) => !q ? '<td class="mu">계산 중</td>' : `<td class="${q.days > q.av + 0.05 ? 'lo' : ''}">${n1(q.days)}<small> / ${n1(q.av)}일</small></td>`).join('')}<td>${Q.includes(null) ? '' : n1(sum(Q, (q) => q.days)) + '<small>일</small>'}</td></tr>` : ''}</tbody>`; };
    h += LINES.map((l) => blk(l, [l])).join('') + blk('전 라인', LINES) + '</table></section>';
    return h + '<p class="wm-n">단위 톤. 가능일수 = 선정한 주문을 작업 순서대로 만들 때 걸리는 일수 / 그 주 가동 가능 일수(정기 휴지 뺌).</p>';
  }
  function wkH(wk) {
    let h = `<section class="card" data-noexport><table class="wm-t"><thead><tr><th>라인</th><th>그룹</th><th>품명</th><th>가동계획</th><th>선정</th><th>과부족</th><th>선정 주문</th><th>주차 미정 주문</th><th>가능일수<small>선정 / 가동 가능</small></th><th>지시</th></tr></thead>`;
    for (const l of LINES) {
      const M = new Map(), row = (g, pk, p) => { const k = g + '|' + pk; if (!M.has(k)) M.set(k, { g, pk, p, v: 0, s: 0, n: 0, f: 0, z: 0 }); return M.get(k); };
      D.targets.forEach((t) => { if (t.l === l && t.w[wk] > 0.05) row(gkT(t.g), t.pk, t.p).v += t.w[wk]; });
      items(l, wk).forEach((x) => { const r = row(x.g, x.pk, x.p); r.s += x.t; r.z += x.t - x.left; r.n++; });
      D.orders.forEach((o) => { const r = o.l === l && !wOf(o) && M.get(gkO(o) + '|' + o.pk); if (r) r.f += tg(o); });
      const R = [...M.values()].sort((a, b) => '건재수출수요'.indexOf(a.g) - '건재수출수요'.indexOf(b.g) || b.v - a.v || b.s - a.s), q = seq(l, wk), byP = {};
      q.tl.forEach((z) => { const k = gkO(z.x.o) + '|' + z.x.o.pk; byP[k] = (byP[k] || 0) + (z.run + z.dm) / C.capOf(l); });
      if (!R.length) { h += `<tbody><tr><td class="ln">${l}</td><td colspan="8" class="mu">가동계획 · 선정 없음</td></tr></tbody>`; continue; }
      h += '<tbody>' + R.map((r, i) => { const n = R.filter((x) => x.g === r.g).length, f = !i || R[i - 1].g !== r.g; return `<tr>${i ? '' : `<td class="ln" rowspan="${R.length + 1}">${l}</td>`}${f ? `<td rowspan="${n}" class="rh">${GN[r.g]}</td>` : ''}<td><b>${esc(r.p)}</b></td><td>${r.v > 0.05 ? n0(r.v) : '계획 외'}</td><td class="kk">${n0(r.s)}</td>${df(r.s - r.v)}<td>${r.n}건</td><td>${r.f > 0.5 ? n0(r.f) : '-'}</td><td>${byP[r.g + '|' + r.pk] ? n1(byP[r.g + '|' + r.pk]) + '일' : '-'}</td><td>${n0(r.z)}</td></tr>`; }).join('')
        + `<tr class="wsum"><td colspan="2">${l} 계</td><td>${n0(sum(R, (r) => r.v))}</td><td class="kk">${n0(sum(R, (r) => r.s))}</td>${df(sum(R, (r) => r.s - r.v))}<td>${sum(R, (r) => r.n)}건</td><td>${n0(sum(R, (r) => r.f))}</td><td class="${q.days > q.av + 0.05 ? 'lo' : ''}">${n1(q.days)} / ${n1(q.av)}일</td><td>${n0(sum(R, (r) => r.z))}</td></tr></tbody>`;
    }
    return h + '</table></section><p class="wm-n">단위 톤. 주차 미정 주문 = 같은 라인 · 그룹 · 품명에서 아직 주차를 안 정한 미지시량. 부족하면 여기서 채울 수 있음.</p>';
  }
  /* 지난 주차(12/28 사용자 '누적관리되게 과거는 하단에 접힘으로'): 마감된 주 = 마감 시점 값(wsel_hist.enc.json, tools/wsel_hist.py)을 쌓아 둠. 아직 안 쌓인 주는 지금 값 */
  let HIST = {}, PST = {};   // PST = 마감된 주에 신청된 주문의 지금 생산 상태 {id: [신청 톤, 남은 양, 생산 톤, 상태, 지시 내려감]}(tools/wsel_hist.py prod_state)
  function histH(h) {
    return `<table class="wm-t"><tbody>${LINES.map((l) => { const R = h.rows.filter((r) => r[0] === l).sort((a, b) => '건재수출수요'.indexOf(a[1]) - '건재수출수요'.indexOf(b[1]) || b[3] - a[3] || b[4] - a[4]), S_ = (n) => sum(R, (r) => r[n]);
      if (!R.length) return `<tr><td class="ln">${l}</td><td colspan="8" class="mu">가동계획 · 선정 없음</td></tr>`;
      return R.map((r, i) => `<tr>${i ? '' : `<td class="ln" rowspan="${R.length + 1}">${l}</td>`}${!i || R[i - 1][1] !== r[1] ? `<td rowspan="${R.filter((x) => x[1] === r[1]).length}" class="rh">${GN[r[1]]}</td>` : ''}<td><b>${esc(r[2])}</b></td><td>${r[3] > 0.05 ? n0(r[3]) : '계획 외'}</td><td class="kk">${n0(r[4])}</td>${df(r[4] - r[3])}<td>${r[5]}건</td><td>-</td><td>-</td><td>${n0(r[4] - r[6])}</td></tr>`).join('') + `<tr class="wsum"><td colspan="2">${l} 계</td><td>${n0(S_(3))}</td><td class="kk">${n0(S_(4))}</td>${df(S_(4) - S_(3))}<td>${S_(5)}건</td><td>-</td><td>-</td><td>${n0(S_(4) - S_(6))}</td></tr>`; }).join('')}</tbody></table>`;
  }
  const wkNo = (a) => Math.floor((new Date(new Date(a + 'T00:00:00Z').getTime() + 3 * 864e5).getUTCDate() - 1) / 7) + 1;
  /* 신청 현황 한 장(12/28 사용자 '이걸 그대로 마케팅에 진도율 독려로 스크린샷해서 보낼 건데' · '라인별로 하라고'): 라인 → 그룹 → 품명별 가동계획 · 신청 · 부족. 진도율 = 계획 톤 가운데 신청으로 채운 톤. 그 주 계획보다 더 신청한 톤은 같은 표에 과부족 + 로(12/28 사용자 '주차 다른 게 왜 계획 외냐' · '계획이 뭔지 계획 외가 뭔지 구분이 안 된다'): 계획 = 이 화면 주차들의 가동계획에 그 그룹 · 품명이 있음(다른 주차 · 다른 라인이면 어디인지 pw 에), 계획 외 = 어느 주차에도 없음 */
  const PG = (g) => (g === '컬러건재' ? '컬러건재' : g === '신수요개발' ? '수요개발' : /가전/.test(g) ? '컬러수출(가전)' : '컬러수출(건재)'), PGO = ['컬러건재', '컬러수출(건재)', '컬러수출(가전)', '컬러수출', '수요개발'];
  window.WSELM_SHEET = (i) => { const w = D.weeks[i], M = new Map(), X = new Map(), key = (g, l, pk) => g + '|' + l + '|' + pk;
    D.targets.forEach((t) => { if (!(t.w[i] > 0.05)) return; const n = PG(t.g), k = key(n, t.l, t.pk); if (!M.has(k)) M.set(k, { n, gk: gkT(t.g), l: t.l, p: t.p, pk: t.pk, v: 0, s: 0, f: 0 }); M.get(k).v += t.w[i]; });
    const R = [...M.values()], gn = (gk, l, pk) => { const T = D.targets.filter((t) => gkT(t.g) === gk), t = T.find((y) => y.pk === pk && y.l === l) || T.find((y) => y.pk === pk); return t ? PG(t.g) : GN[gk]; }, ex = (gk, l, p, pk, t) => { const n = gn(gk, l, pk), k = key(n, l, pk); if (!X.has(k)) X.set(k, { n, gk, l, p, pk, v: 0, s: 0, f: 0 }); X.get(k).s += t; };   // 그 주 계획이 없는 품명도 같은 표의 한 줄(계획 –)
    LINES.forEach((l) => items(l, i).forEach((x) => { const c = R.filter((r) => r.gk === x.g && r.l === l && r.pk === x.pk); if (!c.length) return ex(x.g, l, x.p, x.pk, x.t); let t = x.t; c.forEach((r, n) => { const u = n === c.length - 1 ? t : Math.min(t, Math.max(0, r.v - r.s)); r.s += u; t -= u; }); }));
    D.orders.forEach((o) => { if (!wOf(o)) { const r = R.find((y) => y.gk === gkO(o) && y.l === o.l && y.pk === o.pk); if (r) r.f += tg(o); } });
    R.push(...[...X.values()].filter((x) => x.s > 0.5)); R.forEach((r) => { r.v = Math.round(r.v); r.s = Math.round(r.s); r.d = Math.min(r.s, r.v); r.lack = r.v - r.d; r.o = r.s - r.d; });   // 줄마다 반올림한 톤으로 라인 · 전체를 더해 화면 안 합계가 맞게
    const pw = (r) => { const T = D.targets.filter((t) => t.pk === r.pk && gkT(t.g) === r.gk && t.w.some((v) => v > 0.5)), own = T.filter((t) => t.l === r.l), U = own.length ? own : T, B = new Map(); U.forEach((t) => { if (!B.has(t.l)) B.set(t.l, D.weeks.map(() => 0)); t.w.forEach((v, j) => { B.get(t.l)[j] += v; }); });
      return [...B].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([l, W]) => (own.length ? '' : l + ' ') + W.map((v, j) => (v > 0.5 ? wkNo(D.weeks[j].k) : '')).filter(Boolean).join('·') + '주차').join(', '); };
    R.forEach((r) => { r.pw = r.v > 0 ? '' : pw(r); r.x = r.v > 0 || r.pw ? 0 : 1; });
    const G = LINES.map((n) => ({ n, gs: [0, 1].flatMap((x) => PGO.map((g) => ({ n: g, x, rows: R.filter((r) => r.x === x && r.l === n && r.n === g).sort((a, b) => b.lack - a.lack || b.v - a.v || b.s - a.s) }))).filter((g) => g.rows.length) })).filter((l) => l.gs.length), du = new Date(due13(w) + 9 * 3600e3);
    return { no: `${+addD(w.a, 3).slice(5, 7)}월 ${wkNo(w.a)}주차`, a: dw(w.a), b: dw(w.b), due: `${du.getUTCMonth() + 1}/${du.getUTCDate()}(${'일월화수목금토'[du.getUTCDay()]}) 13시`, closed: CLOSED.has(w.k), at: SAVED ? kst(SAVED.at) : '', plan: sum(R, (r) => r.v), done: sum(R, (r) => r.d), lack: Math.round(sum(R, (r) => r.v)) - Math.round(sum(R, (r) => r.d)), G, off: LINES.filter((l) => !G.some((g) => g.n === l)), req: sum(R, (r) => r.s), over: sum(R, (r) => (r.x ? 0 : r.o)), out: sum(R, (r) => (r.x ? r.o : 0)), rng: `${wkNo(D.weeks[0].k)}~${wkNo(D.weeks[D.weeks.length - 1].k)}주차` }; };
  /* 12/30 사용자 '주차가 아니라 한 달치 전체 진도율 — 마감된 건 몇 톤, 지금 주차 얼마 · 누적 관리': 주차 하나의 줄(라인 · 가동계획 그룹 · 품명 · 계획 · 신청).
     마감된 주 = 마감 기록(wsel_hist, 마감 때 신청 · 계획 그대로) · 안 마감된 주 = 지금 신청(WSELM_SHEET 와 같음). 그룹 이름은 품명으로 가동계획 그룹을 찾음(컬러수출(건재) · (가전)) */
  window.WSELM_WK = (i) => { const w = D.weeks[i], h = CLOSED.has(w.k) && HIST[w.k], m = +addD(w.k, 3).slice(5, 7);
    const pgOf = (gk, l, p) => { const T = D.targets.filter((t) => gkT(t.g) === gk), t = T.find((y) => y.p === p && y.l === l) || T.find((y) => y.p === p); return t ? PG(t.g) : GN[gk]; };
    if (h && h.rows) return { m, closed: true, at: h.at || '', rows: h.rows.map((r) => ({ l: r[0], n: pgOf(r[1], r[0], r[2]), p: r[2], v: +r[3] || 0, s: +r[4] || 0 })) };
    const z = window.WSELM_SHEET(i); return { m, closed: CLOSED.has(w.k), at: '', rows: z.G.flatMap((l) => l.gs.flatMap((g) => g.rows.map((r) => ({ l: l.n, n: r.n, p: r.p, v: r.v, s: r.s })))) }; };
  window.WSELM_PAST = () => { const L = Object.values(HIST).filter((h) => !D.weeks.some((w) => w.k === h.a)).map((h) => ({ k: h.a, h })); D.weeks.forEach((w, i) => { if (CLOSED.has(w.k)) L.push({ k: w.k, i }); });
    return L.filter((x) => x.i != null || !D.weeks.some((w) => w.k === x.k) || CLOSED.has(x.k)).sort((a, b) => (a.k < b.k ? 1 : -1)).map((x) => { const i = D.weeks.findIndex((w) => w.k === x.k), t = x.h ? x.h.rows : null, w = x.h || D.weeks[i];
      return { k: x.k, i, y: +x.k.slice(0, 4), m: +addD(x.k, 3).slice(5, 7), n: wkNo(x.k) + '주차', r: w.lab.replace('~', '–'), at: (HIST[x.k] || {}).at || '', d: t ? sum(t, (r) => Math.min(r[3], r[4])) : window.WSELM_SHEET(i).done, z: t ? sum(t, (r) => r[4] - r[6]) : sum(LINES, (l) => sum(items(l, i), (y) => y.t - y.left)), p: t ? sum(t, (r) => r[3]) : sum(LINES, (l) => plan(l, i)), s: t ? sum(t, (r) => r[4]) : sum(LINES, (l) => sum(items(l, i), (y) => y.t)), c: t ? sum(t, (r) => r[5]) : sum(LINES, (l) => items(l, i).length), html: x.h ? histH(x.h) : wkH(i) }; }); };
  const HEAD = ['순서', '생산 예정일', '누계 일수', '계약번호', '행번', '품명', '두께', '폭', '상도코드', '슬리브', '보호필름', '고객사', '최종고객사', '최종목적지', '담당자', '납기', '주문량', '요청량', 't/시간', '생산 시간', '전환 휴지', '소재'];
  const chk = (z) => [z.over ? '주차 초과' : '', z.late ? '소재 미확보' : '', z.x.o.due && z.d1 > z.x.o.due ? '납기 경과' : '', z.warn ? '두께 · 폭' : ''].filter(Boolean), CS = { '주차 초과': '초과', '소재 미확보': '소재', '납기 경과': '납기', '두께 · 폭': '규격' };
  const hs = (m) => `${Math.floor(Math.round(m) / 60)}:${String(Math.round(m) % 60).padStart(2, '0')}`;
  const dT = (z) => (z.d0 === z.d1 ? dw(z.d0) : `${md(z.d0)}~${md(z.d1)}`), tT = (z) => (z.t0 ? `${z.t0}–${z.t1}` : '');
  const slT = (o) => (o.sl == null ? '-' : o.sl === '' || o.sl === '0' ? '없음' : o.sl), pfT = (o) => (!o.pf ? '미확인' : o.pf === '00' ? '없음' : o.pf);   // 슬리브 종류 · 보호필름 종류 코드(00 = 없음, 빈칸 = 자료 없음)
  function conH() {
    const Ls = LINES.filter((l) => picked(l, wk).length);
    if (!Ls.length) return `<section class="card wm-e">${wn(wk)}에 선정한 주문이 없습니다.</section>`;
    if (!Ls.includes(ln)) ln = Ls[0];
    const q = seq(ln, wk), c = q.tl.map(chk), k = (t) => c.filter((x) => x.includes(t)).length;
    /* 12/30 사용자 '이미 지난 주차 계약번호 목록에 열 추가해서 생산 완료 유무': 마감된 주만 맨 끝에 '생산 완료' 열.
       완료 = 주문 원장 생산 종결 · 주문 종결 또는 남은 양 0 / 생산 중 = 신청 톤 중 일부 생산 / 미생산. 목록에서 빠진 주문(작업지시가 다 내려갔거나 종결)은 아래에 따로 */
    const PC = CLOSED.has(D.weeks[wk].k) && Object.keys(PST).length > 0, hk = (HIST[D.weeks[wk].k] || {}).ids || [];
    const pT = (id) => { const p = PST[id]; if (!p) return '<td class="mu">-</td>'; const cl = p[3] === '완료' ? 'p-ok' : p[3] === '생산 중' ? 'p-ing' : 'p-no';
      return `<td class="${cl}"><b>${p[3]}</b>${p[3] === '생산 중' ? `<small>${n1(p[2])} / ${n1(p[0])}톤</small>` : p[3] === '미생산' && p[4] ? '<small>지시 내려감</small>' : ''}</td>`; };
    const shown = new Set(q.tl.map((z) => z.x.o.id).concat(picked(ln, wk).filter((o) => !(req(o) > 0.05)).map((o) => o.id))), WDm = Object.fromEntries((D.wdone || []).map((x) => [x.id, x]));
    const gone = PC ? hk.filter((r) => r[1] === ln && !shown.has(r[0])).sort((a, b) => '완료생산 중미생산'.indexOf((PST[b[0]] || [])[3] || '') - '완료생산 중미생산'.indexOf((PST[a[0]] || [])[3] || '') || b[3] - a[3]) : [];
    const pcN = (st) => hk.filter((r) => r[1] === ln && (PST[r[0]] || [])[3] === st).length, pcT = (st, n) => sum(hk.filter((r) => r[1] === ln && (PST[r[0]] || [])[3] === st), (r) => (PST[r[0]] || [])[n] || 0);
    return `<div class="wm-lh">${seg('ln', LINES.map((l) => [l, l, `${picked(l, wk).length + (CLOSED.has(D.weeks[wk].k) && Object.keys(PST).length ? ((HIST[D.weeks[wk].k] || {}).ids || []).filter((r) => r[1] === l && !picked(l, wk).some((o) => o.id === r[0])).length : 0)}건`]), ln)}<span class="sp"></span><button class="btn" id="wm-cp">계약번호 복사</button><button class="btn" id="wm-xl">엑셀</button></div>
      <div class="wm-k"><div class="m"><b>${n1(q.days)}<small> / ${n1(q.av)}일</small></b><span>가능일수 / 가동 가능 일수</span></div><div><b>${n0(q.t)}<small> / ${n0(plan(ln, wk))}톤</small></b><span>미지시 신청 / 가동계획</span></div><div><b>${q.tl.length}<small>건</small></b><span>주문</span></div><div><b>${n1(q.tph)}</b><span>평균 t/시간</span></div><div><b>${hm(q.dm)}</b><span>전환 휴지</span></div><div class="${k('소재 미확보') ? 'lo' : ''}"><b>${k('소재 미확보')}<small>건</small></b><span>소재 미확보</span></div></div>
      <section class="card" data-noexport><table class="wm-t con" data-adm="${ADM ? 1 : 0}" data-dirty="${JSON.stringify(ED) !== EDB || PEND.size || ADDL.size ? 1 : 0}" data-pend="${PEND.size}" data-add="${[...ADDL.values()].filter((w) => w === D.weeks[wk].k).length}" data-mv="${[...ADDL.values()].filter((w) => w !== D.weeks[wk].k).length}" data-manual="${q.manual ? 1 : 0}" data-fresh="${q.nFresh}" data-edat="${EDAT ? kst(EDAT) : ''}"><thead><tr>${HEAD.map((t) => `<th rowspan="2">${t === '두께' ? '두께×폭' : t === '계약번호' ? '계약번호-행번' : t === '고객사' ? '고객사<small>최종고객사</small>' : t === '생산 예정일' ? '생산 예정일<small>07시 기준</small>' : t !== 't/시간' && /시간|휴지/.test(t) ? t + '<small>시:분</small>' : t}</th>`).filter((_, i) => i !== 4 && i !== 7 && i !== 12).join('').replace('<th rowspan="2">소재</th>', '<th colspan="5" class="mh">소재 입고</th>')}${PC ? '<th rowspan="2">생산 완료<small>지금 기준</small></th>' : ''}</tr><tr class="h2"><th>발주</th><th>진행 중</th><th>인도납기</th><th>입고</th><th>매치</th></tr></thead><tbody>${(() => { let n = 0, prevD = '', ovd = false; const NC = HEAD.length + 1 + (PC ? 1 : 0);
        return q.rows.map((e) => { const f = e.d !== prevD; prevD = e.d;
          if (e.k === 'b') { const b = e.b; return `<tr class="fx${f ? ' df' : ''}" data-k="b" data-id="${esc(b.id)}" data-d="${b.d}" data-st="${m2t(b.st || 0)}" data-min="${Math.round(b.min)}" data-txt="${esc(b.txt)}" data-after="${esc(b.after || '')}" data-add="${b.add ? 1 : 0}"><td>–</td><td class="dd">${dw(b.d)}<small>${e.t0}–${e.t1}</small></td><td colspan="15" class="fxn"><b>${esc(b.txt)}</b></td><td>${hs(b.min)}</td><td colspan="${PC ? 6 : 5}"></td></tr>`; }
          const z = e.z, o = z.x.o, i = n++, ov = z.over && !ovd; if (z.over) ovd = true;
          return `${ov ? `<tr class="ov"><td colspan="${NC}">여기부터 ${wn(wk)}(${D.weeks[wk].lab}) 초과</td></tr>` : ''}<tr class="${f ? 'df' : ''}${z.fresh ? ' nw' : ''}${ADDL.has(o.id) ? ' ad' : ''}" data-k="o" data-id="${esc(o.id)}"><td><b>${i + 1}</b>${ADDL.has(o.id) ? '<small>추가</small>' : z.fresh ? '<small>새 신청</small>' : ''}</td><td class="dd">${dT(z)}<small>${tT(z)}</small></td><td>${n1(z.cd)}</td><td class="cn">${esc(o.id)}</td><td><b>${esc(o.p)}</b></td><td>${o.thk}×${o.wdt}</td><td>${esc(o.top || '-')}</td><td>${esc(slT(o))}</td><td>${esc(pfT(o))}</td><td class="tx" title="${esc(o.cus)}${o.lc ? ' / 최종 ' + esc(o.lc) : ''}">${esc(cn(o.cus))}${o.lc && cn(o.lc) !== cn(o.cus) ? `<small>${esc(cn(o.lc))}</small>` : ''}</td><td class="tx" title="${esc(o.dst)}">${esc(o.dst || '-')}</td><td>${esc(o.man || '-')}</td><td>${md(o.due)}</td><td>${o.ord != null ? n1(o.ord) : '-'}</td><td class="kk">${n1(z.x.t)}</td><td title="${esc(z.src)}">${n1(z.th)}</td><td>${hs(z.run)}</td><td>${z.dm > 0.5 ? hs(z.dm) : '-'}</td>${mpT(o)}<td class="mm${o.mch > 0.05 || o.wo > 0.05 ? '' : ' no'}"${o.mch > 0.05 || !(o.wo > 0.05) ? '' : ' title="작업지시 내려감 · 소재는 지시에 붙음"'}>${o.mch > 0.05 ? n1(Math.min(o.mch, o.rem)) : o.wo > 0.05 ? '지시 ' + n1(o.wo) : '미매치'}</td>${PC ? pT(o.id) : ''}</tr>`; }).join('')
          + (() => { const Z = picked(ln, wk).filter((o) => !(req(o) > 0.05)); if (!Z.length) return '';   // 12/31 사용자 '일단 적용하게 하고 작업지시 담당자가 알아볼 수 있게 빨간색으로 칸 전체를': 요청량 0으로 신청된 주문도 목록에 두고 요청량 칸을 빨갛게
            return `<tr class="ov gn"><td colspan="${NC}">요청량 0으로 신청된 주문 ${Z.length}건 · 주문잔량 ${n1(sum(Z, (o) => Math.max(0, o.rem || 0)))}톤</td></tr>` + Z.map((o) => `<tr class="gn" data-k="g" data-id="${esc(o.id)}"><td>–</td><td>–</td><td>–</td><td class="cn">${esc(o.id)}</td><td><b>${esc(o.p)}</b></td><td>${o.thk}×${o.wdt}</td><td>${esc(o.top || '-')}</td><td>${esc(slT(o))}</td><td>${esc(pfT(o))}</td><td class="tx">${esc(cn(o.cus))}</td><td class="tx">${esc(o.dst || '-')}</td><td>${esc(o.man || '-')}</td><td>${md(o.due)}</td><td>${o.ord != null ? n1(o.ord) : '-'}</td><td class="kk z0" title="요청량 0으로 신청됨 · 주문잔량 ${n1(Math.max(0, o.rem || 0))}톤">0.0</td><td>-</td><td>-</td><td>-</td><td colspan="5">요청량 0 · 주문잔량 ${n1(Math.max(0, o.rem || 0))}톤</td>${PC ? pT(o.id) : ''}</tr>`).join(''); })()
          + (gone.length ? `<tr class="ov gn"><td colspan="${NC}">작업지시가 내려갔거나 종결돼 위 순서에서 빠진 주문 ${gone.length}건 · 신청 ${n0(sum(gone, (r) => r[3]))}톤</td></tr>` + gone.map((r) => { const w = WDm[r[0]] || {}, p = PST[r[0]] || [];
            return `<tr class="gn" data-k="g" data-id="${esc(r[0])}"><td>–</td><td>–</td><td>–</td><td class="cn">${esc(r[0])}</td><td><b>${esc(r[2])}</b></td><td>${w.thk ? w.thk + '×' + w.wdt : '-'}</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>${esc(w.man || '-')}</td><td>${w.due ? md(w.due) : '-'}</td><td>-</td><td class="kk">${n1(r[3])}</td><td>-</td><td>-</td><td>-</td><td colspan="5">${p[4] ? '작업지시 내려감' : p[3] === '완료' ? '종결' : '-'}</td>${pT(r[0])}</tr>`; }).join('') : ''); })()}</tbody><tfoot><tr><td colspan="13">${q.tl.length}건 계</td><td>${n1(sum(q.tl, (z) => z.x.o.ord || 0))}</td><td>${n1(q.t)}</td><td>${n1(q.tph)}</td><td>${hs(q.run)}</td><td>${hs(q.dm)}</td><td colspan="${PC ? 6 : 5}">${PC ? `신청 ${hk.filter((r) => r[1] === ln).length}건 중 완료 ${pcN('완료')} · 생산 중 ${pcN('생산 중')} · 미생산 ${pcN('미생산')}` : ''}</td></tr></tfoot></table></section>
      <p class="wm-n">${q.manual ? '순서는 손으로 정한 순서입니다(새 신청은 맨 뒤). 시간은 생산 가능일 계산과 같은 규칙입니다.' : '순서 · 시간은 생산 가능일 계산과 같은 규칙입니다.'} 하루는 07:00 ~ 익일 07:00입니다. 정지(S/D · Test · 청소 · 수리)는 가동 파일의 그 날짜에 둡니다. 이미 작업지시가 내려간 물량은 넣지 않았습니다.${q.miss ? ` 두께 · 폭을 못 찾은 ${q.miss}건은 뺐습니다.` : ''}</p>`;
  }
  const rowX = (z, i) => { const o = z.x.o, k = o.id.lastIndexOf('-'); return [i + 1, dT(z) + (z.t0 ? ' ' + tT(z) : ''), Math.round(z.cd * 10) / 10, o.id.slice(0, k), o.id.slice(k + 1), o.p, +o.thk, +o.wdt, o.top, slT(o), pfT(o), o.cus, o.lc || '', o.dst || '', o.man, o.due, o.ord != null ? Math.round(o.ord * 10) / 10 : '', Math.round(z.x.t * 10) / 10, Math.round(z.th * 10) / 10, Math.round(z.run), Math.round(z.dm), z.mt.t + (z.mt.s ? ' ' + z.mt.s : '')]; };
  async function excel() {                                              // 그 주차의 라인별 시트
    if (!window.ExcelJS) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/exceljs.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    const wb = new ExcelJS.Workbook(), H = HEAD.map((h) => (h !== 't/시간' && /시간|휴지/.test(h) ? h + '(분)' : h === '요청량' || h === '주문량' ? h + '(톤)' : h)), bd = { style: 'thin', color: { argb: 'FFB8C0CC' } };
    LINES.forEach((l) => { const q = seq(l, wk); if (!q.tl.length) return; const ws = wb.addWorksheet(l, { views: [{ state: 'frozen', ySplit: 2, xSplit: 5 }] });
      ws.addRow([`${wn(wk)}(${D.weeks[wk].lab}) ${l} 대상재 작업 순서: ${q.tl.length}건 ${n0(q.t)}톤, 가능일수 ${n1(q.days)}일 / 가동 가능 ${n1(q.av)}일`]).font = { bold: true, size: 13 }; ws.addRow(H); q.tl.forEach((z, i) => ws.addRow(rowX(z, i)));
      const n = ws.rowCount; ws.addRow(H.map((_, i) => (i === 0 ? '계' : i === 16 || i === 17 || i === 19 || i === 20 ? { formula: `SUM(${'ABCDEFGHIJKLMNOPQRSTUVW'[i]}3:${'ABCDEFGHIJKLMNOPQRSTUVW'[i]}${n})` } : ''))).font = { bold: true };
      ws.eachRow((r, i) => { if (i > 1) for (let c = 1; c <= H.length; c++) { const x = r.getCell(c); x.alignment = { horizontal: 'center', vertical: 'middle' }; x.border = { top: bd, bottom: bd, left: bd, right: bd }; if (i === 2) { x.font = { bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3F5F' } }; } } });
      [6, 14, 9, 16, 7, 9, 7, 8, 12, 9, 10, 24, 24, 16, 9, 12, 11, 11, 8, 13, 13, 18, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w)); });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()])); a.download = `주차별_대상재_${wn(wk)}_${D.weeks[wk].a.slice(5).replace('-', '')}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !D) return; const s = b.dataset;
    if (s.tab) { tab = s.tab; return draw(); } if (s.wk) { wk = +s.wk; return draw(); } if (s.ln) { ln = s.ln; return draw(); }
    if (b.id === 'wm-xl') { b.disabled = true; try { await excel(); } finally { b.disabled = false; } }
    if (b.id === 'wm-cp') { await navigator.clipboard.writeText(seq(ln, wk).tl.map((z) => z.x.o.id).join('\n')); b.textContent = '복사했습니다'; setTimeout(() => (b.textContent = '계약번호 복사'), 1500); }
  });

  // ---------- 순서 편집 API ----------
  const post = async (o) => { const r = await fetch(API, { method: 'POST', headers: Object.assign({ Prefer: 'return=minimal', 'Content-Type': 'application/json' }, HD), body: JSON.stringify(o) }); if (!r.ok) throw new Error('저장 실패 ' + r.status); };
  const b64 = (u8) => { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); };
  const seal = async (o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return JSON.stringify({ iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lkey(), enc.encode(JSON.stringify(o))))) }); };
  const curIds = () => seq(ln, wk).tl.map((z) => z.x.o.id), fixOf = (id) => { const F = (ED.fix[ln] = ED.fix[ln] || {}); return (F[id] = F[id] || {}); }, done = () => { edTouch(); draw(); return true; };
  const idsIn = (text) => { const by = {}; D.orders.forEach((o) => (by[o.id.toUpperCase()] = o)); const out = [];   // 붙여넣은 줄마다 계약번호-행번 → 주문(없으면 null)
    String(text || '').split(/\r?\n/).forEach((r) => { const c = r.split(/[\t,;]| {2,}/).map((x) => x.trim().replace(/^"|"$/g, '')), cand = [];
      c.forEach((x, i) => { if (/^[A-Za-z0-9]{6,}-\d+$/.test(x)) cand.push(x.toUpperCase()); else if (/^[A-Za-z0-9]{6,}$/.test(x) && /^\d+$/.test(c[i + 1] || '')) cand.push(`${x}-${c[i + 1]}`.toUpperCase()); });
      if (cand.length) out.push(cand.map((k) => by[k]).find(Boolean) || null); }); return out; };
  const sumOf = (l, i) => { const q = seq(l, i), by = {}; q.tl.forEach((z) => (by[z.x.o.p || '-'] = (by[z.x.o.p || '-'] || 0) + z.x.t)); return { n: q.tl.length, t: q.t, days: q.days, av: q.av, plan: plan(l, i), late: q.tl.filter((z) => z.x.o.due && z.d1 > z.x.o.due).length, by }; };
  const baseOf = (l, i) => { const k = ek(l, i); if (!PEND.size && !ADDL.size) return (BASE[k] = sumOf(l, i)); if (!BASE[k]) { NOLOC = true; try { BASE[k] = sumOf(l, i); } finally { NOLOC = false; } } return BASE[k]; };
  window.WSELM_ED = {
    info: () => ({ adm: ADM, dirty: JSON.stringify(ED) !== EDB || PEND.size > 0 || ADDL.size > 0, pend: PEND.size, next: D.weeks[wk + 1] ? wn(wk + 1) : '', at: EDAT, line: ln, week: D.weeks[wk].k, manual: !!(ED.ord[ek(ln, wk)] || []).length }),
    unlock: async (pw) => { try { const e = await fetch('published/wsel_admin.enc.json?t=' + Date.now(), { cache: 'no-store' }); if (!e.ok) return false; await GP.decryptJSON(await e.json(), pw); ADM = true; try { sessionStorage.setItem('mk-apw', pw); } catch (x) { /* 이번 화면만 */ } draw(); return true; } catch (x) { return false; } },
    move: (id, beforeId) => { const a = curIds().filter((x) => x !== id), k = beforeId ? a.indexOf(beforeId) : -1; if (!curIds().includes(id)) return false; a.splice(k < 0 ? a.length : k, 0, id); ED.ord[ek(ln, wk)] = a; return done(); },
    step: (id, dir) => { const a = curIds(), k = a.indexOf(id), j = k + dir; if (k < 0 || j < 0 || j >= a.length) return false; [a[k], a[j]] = [a[j], a[k]]; ED.ord[ek(ln, wk)] = a; return done(); },
    rule: () => { delete ED.ord[ek(ln, wk)]; return done(); },
    fixSet: (id, v) => { const f = fixOf(id); if (v.st != null) { f.st = t2m(v.st); delete f.after; } if (v.min != null && +v.min >= 1) f.min = Math.min(1440, Math.round(+v.min)); if (v.txt != null && f.add) f.txt = String(v.txt).slice(0, 20); return done(); },
    fixAfter: (id, orderId) => { const f = fixOf(id); if (orderId) f.after = orderId; else { delete f.after; f.st = 0; } return done(); },
    fixAdd: (v) => { if (!/^\d{4}-\d\d-\d\d$/.test(v.d || '')) return false; const id = `u${Date.now().toString(36)}`; (ED.fix[ln] = ED.fix[ln] || {})[id] = { add: 1, d: v.d, st: t2m(v.st), min: Math.max(1, Math.min(1440, Math.round(+v.min || 60))), txt: String(v.txt || '정지').slice(0, 20) }; return done(); },
    fixDel: (id) => { const f = fixOf(id); f.del = 1; return done(); },
    fixReset: () => { delete ED.fix[ln]; return done(); },
    del: (ids) => { ids.forEach((id) => { if (live(SEL[id])) PEND.add(id); }); return done(); },          // 저장 전까지는 이 화면에서만 뺌
    undel: () => { PEND.clear(); ADDL.clear(); return done(); },
    /* 추가: 그 주차에 넣을 수 있는 주문(이 라인 · 주차 미정) / 붙여넣은 계약번호 맞춤 / 넣기 / 다음 주차로 */
    cands: () => D.orders.filter((o) => o.l === ln && !wOf(o) && tg(o) > 0.05).map((o) => ({ id: o.id, p: o.p || '', thk: +o.thk || 0, wdt: +o.wdt || 0, due: o.due || '', man: o.man || '', dst: o.dst || '', t: tg(o) })),
    addMatch: (text) => { const W = D.weeks[wk].k, hit = new Set(); let same = 0, unk = 0, none = 0; idsIn(text).forEach((o) => { if (!o) { unk++; return; } if (wOf(o) === W && !PEND.has(o.id)) { same++; return; } if (!(tg(o) > 0.05)) { none++; return; } hit.add(o.id); });
      const by = {}; D.orders.forEach((o) => (by[o.id] = o)); const a = [...hit]; return { hit: a, same, unk, none, mv: a.filter((id) => wOf(by[id]) && wOf(by[id]) !== W).length, lines: LINES.map((l) => [l, a.filter((id) => by[id].l === l).length]).filter((x) => x[1]) }; },
    add: (ids) => { const W = D.weeks[wk].k; ids.forEach((id) => { PEND.delete(id); if (((live(SEL[id]) && SEL[id].w) || '') === W) ADDL.delete(id); else ADDL.set(id, W); }); return done(); },
    next: (ids) => { const nx = D.weeks[wk + 1]; if (!nx) return false; ids.forEach((id) => { PEND.delete(id); ADDL.set(id, nx.k); }); return done(); },
    /* 변경 전 → 후(지금 라인 · 주차): 건 · 톤 · 가능일수 · 가동계획 · 납기 경과 · 품명별 톤 */
    diff: () => { const b = baseOf(ln, wk), a = sumOf(ln, wk), ps = [...new Set(Object.keys(b.by).concat(Object.keys(a.by)))].map((p) => [p, b.by[p] || 0, a.by[p] || 0]).filter((x) => Math.abs(x[2] - x[1]) > 0.05).sort((x, y) => Math.abs(y[2] - y[1]) - Math.abs(x[2] - x[1]));
      return { b, a, ps, del: PEND.size, add: [...ADDL.values()].filter((w) => w === D.weeks[wk].k).length, mv: [...ADDL.values()].filter((w) => w !== D.weeks[wk].k).length }; },
    sumAll: (base) => { const o = {}; LINES.forEach((l) => { const v = base ? baseOf(l, wk) : sumOf(l, wk); o[l] = { n: v.n, t: v.t, days: v.days, av: v.av, plan: v.plan, late: v.late }; }); return o; },
    /* 가동 일정 캘린더(지금 라인): 고른 주차가 걸친 달의 날짜마다 품명별 톤 · 정지 · 쓴 시간. 주차마다 따로 깐 순서를 날짜로 모음 */
    cal: () => { const w0 = D.weeks[wk], mon = addD(w0.a, 3).slice(0, 7), cap = C.capOf(ln), days = {}, wks = [];
      const at = (d) => days[d] || (days[d] = { d, it: {}, st: [], used: 0, ov: 0, wk: '' });
      D.weeks.forEach((w, i) => { if (w.b < TODAY || w.a.slice(0, 7) > mon || w.b.slice(0, 7) < mon) return; const q = seq(ln, i); wks.push({ i, n: wn(i), a: w.a, b: w.b, t: q.t, c: q.tl.length, on: i === wk });
        for (let x = w.a; x <= w.b; x = addD(x, 1)) at(x).wk = wn(i);
        q.tl.forEach((z) => { const tot = z.run + z.dm || 1; Object.entries(z.bd || {}).forEach(([d, m]) => { const y = at(d), t = z.x.t * m / tot, k = `${GN[gkO(z.x.o)] || z.x.o.grp || '-'}|${z.x.o.p || '-'}`, e = y.it[k] || (y.it[k] = { t: 0, os: [] }); e.t += t; e.os.push([z.x.o.id, Math.round(t * 10) / 10, wn(i)]); y.used += m; if (d > w.b) y.ov += t; }); }); });
      blocks(ln).forEach((b) => { if (b.d.slice(0, 7) === mon) at(b.d).st.push([b.txt, Math.round(b.min)]); });
      return { mon, line: ln, cap, wks, days: Object.values(days).filter((y) => y.d.slice(0, 7) === mon).map((y) => ({ d: y.d, wk: y.wk, st: y.st, ov: Math.round(y.ov * 10) / 10, pct: Math.round(100 * y.used / cap), it: Object.entries(y.it).map(([k, e]) => [k.split('|')[0], k.split('|')[1], Math.round(e.t * 10) / 10, e.os]).sort((a, b) => b[2] - a[2]) })) }; },   // [부서, 품명, 톤, [[계약번호-행번, 톤, 주차]]]
    /* 안: 지금 변경 내용을 꺼내고 다시 넣기(저장은 새 화면이 이 브라우저에 함) */
    snap: () => ({ wk: D.weeks[wk].k, pend: [...PEND], add: [...ADDL], ord: JSON.parse(JSON.stringify(ED.ord)), fix: JSON.parse(JSON.stringify(ED.fix)) }),
    load: (s) => { const ok = new Set(D.orders.map((o) => o.id)); PEND.clear(); ADDL.clear(); (s.pend || []).forEach((id) => { if (ok.has(id) && live(SEL[id])) PEND.add(id); }); (s.add || []).forEach(([id, w]) => { if (ok.has(id) && D.weeks.some((x) => x.k === w)) ADDL.set(id, w); }); ED.ord = JSON.parse(JSON.stringify(s.ord || {})); ED.fix = JSON.parse(JSON.stringify(s.fix || {})); return done(); },
    match: (text) => {                                                   // 12/24 사용자 '엑셀 양식 그대로 붙여넣으면 그 건들 선택 취소': 붙여넣은 줄에서 계약번호-행번을 찾아 이 주차 선정과 맞춤(읽기만)
      const W = D.weeks[wk].k, by = {}, hit = new Set(); D.orders.forEach((o) => (by[o.id.toUpperCase()] = o)); let other = 0, unk = 0;
      String(text || '').split(/\r?\n/).forEach((r) => { const c = r.split(/[\t,;]| {2,}/).map((x) => x.trim().replace(/^"|"$/g, '')), cand = [];
        c.forEach((x, i) => { if (/^[A-Za-z0-9]{6,}-\d+$/.test(x)) cand.push(x.toUpperCase()); else if (/^[A-Za-z0-9]{6,}$/.test(x) && /^\d+$/.test(c[i + 1] || '')) cand.push(`${x}-${c[i + 1]}`.toUpperCase()); });
        if (!cand.length) return; const o = cand.map((k) => by[k]).find(Boolean); if (!o) { unk++; return; } if (wOf(o) === W) hit.add(o.id); else other++; });
      const ls = LINES.filter((l) => [...hit].some((id) => by[id.toUpperCase()].l === l)), rest = D.orders.filter((o) => ls.includes(o.l) && wOf(o) === W && !hit.has(o.id) && !PEND.has(o.id)).map((o) => o.id);
      return { hit: [...hit], rest, other, unk, lines: ls.map((l) => [l, [...hit].filter((id) => by[id.toUpperCase()].l === l).length, rest.filter((id) => by[id.toUpperCase()].l === l).length]) }; },
    save: async () => {                                                 // 관리자만. 뺀 주문 = 마케팅 사이트와 같은 저장 기록에 주차 해제(그 주문은 마케팅 사이트에서 주차 미정으로) → 순서 · 정지 저장
      if (!ADM) throw new Error('관리자 암호가 필요합니다'); let n = 0;
      if (PEND.size || ADDL.size) { await logs(); const ch = [...PEND].filter((id) => live(SEL[id])).map((id) => [id, SEL[id], null]);
        ADDL.forEach((w, id) => { if (PEND.has(id)) return; const cur = live(SEL[id]) ? SEL[id] : null; if (cur && cur.w === w) return; ch.push([id, cur, Object.assign({}, cur || {}, { w })]); });
        if (ch.length) { await post({ who: 'mk', skey: SK, state: 'log', payload: await seal({ who: '생산관리', ch }) }); ch.forEach(([id, , to]) => { if (to) SEL[id] = to; else { delete SEL[id]; Object.keys(ED.ord).forEach((k) => (ED.ord[k] = ED.ord[k].filter((x) => x !== id))); } }); n = ch.length; }
        PEND.clear(); ADDL.clear(); BASE = {}; await logs(); }
      if (JSON.stringify(ED) !== EDB) { await post({ who: 'mk', skey: SK + '_seq', state: 'save', payload: JSON.stringify(await GP.encryptJSON(ED, MK, '작업 순서')) }); EDB = JSON.stringify(ED); EDAT = new Date().toISOString(); }
      edTouch(); draw(); return n; },
  };

  // ---------- 열기 ----------
  async function open(pw) {
    try {
      const f = async (n) => { const e = await GP.latest(n); if (!e) throw new Error('자료 없음: ' + n); return e; };
      const [k, w, c, s] = await Promise.all(['wsel_key.enc.json', 'wsel.enc.json', 'capcalc.enc.json', 'sched.enc.json'].map(f));
      MK = (await GP.decryptJSON(k, pw)).k; [D, B, S] = await Promise.all([GP.decryptJSON(w, MK), GP.decryptJSON(c, pw), GP.decryptJSON(s, pw)]); D.weeks = D.weeks.filter((x) => !x.np);   /* 12/30: 다음 달 선신청 주(가동계획 미정)는 가동계획이 나온 뒤에 이 화면에 들어옴 */ C.setB(B); C.setChg(true);
      try {
        const opt = async (n) => { try { const e = await GP.fetchPublished(['published/' + n]); return e ? await GP.decryptJSON(e, pw) : null; } catch (x) { return null; } };   // 12/28: 소재 판정은 계약 전체가 필요 — latest 는 주문 자료를 걸러 1,759줄 가운데 1,022줄만 줌
        const [dt, cg, cc] = await Promise.all(['sched_dt.enc.json', 'cg_order_progress.enc.json', 'cc_order_progress.enc.json'].map(opt)), key = (v) => String(v).replace(/-(?=[^-]*$)/, '|');
        DT = (dt && dt.dt) || {}; CGP = {}; CCPO = {}; CCR = {}; const by = {};
        ((cg && cg.rows) || []).forEach((r) => { CGP[key(r.con)] = +r.prodT || 0; });
        ((cc && cc.rows) || []).forEach((r) => { const k = key(r.con), x = S.cx[k], po = r.po; CCR[k] = { mat: +r.matT || 0, stock: po ? +po.stock || 0 : 0 }; if (!x || !x.pg || !po || !po.no) return; (CCPO[x.pg] = CCPO[x.pg] || {})[po.no] = { ent: +po.entT || 0, stock: +po.stock || 0 }; by[k] = po.no; });
        CCPO.by = by;
      } catch (x) { /* 자료 없으면 예전 판정 */ }
      const [b, cl, sq] = await Promise.all([pull(SK), pull(SK + '_close'), pull(SK + '_seq')]); if (sq && sq.d) { ED = ed7(sq.d); EDB = JSON.stringify(ED); EDAT = sq.at; }
      try { const ap = sessionStorage.getItem('mk-apw'); if (ap) { const e = await fetch('published/wsel_admin.enc.json?t=' + Date.now(), { cache: 'no-store' }); if (e.ok) { await GP.decryptJSON(await e.json(), ap); ADM = true; } } } catch (x) { /* 관리자 아님 */ } SEL = (b && b.d.sel) || {}; if (b) SAVED = { at: b.at, who: b.who }; HAND = { weeks: (cl && cl.d.weeks) || [], open: (cl && cl.d.open) || [] }; shut(); wk = D.weeks.findIndex((w) => !CLOSED.has(w.k)); if (wk < 0) wk = D.weeks.length - 1; try { const e = await GP.latest('wsel_hist.enc.json'); if (e) { const h = await GP.decryptJSON(e, pw); HIST = h.weeks || {}; PST = h.prod || {}; REQ = h.req || {}; } } catch (x) { /* 아직 없음 */ } await logs();   // 처음 고르는 주 = 마감 안 된 1주차(mk/mk.js 와 같게)
      localStorage.setItem(PW_KEY, pw); $('#wm-lock').hidden = true; $('#wm-main').hidden = false; draw();
      setInterval(async () => { if (!document.hidden) try { const c_ = shut(); if ((await logs()) || c_) draw(); } catch (e) { /* 다음에 */ } }, 60000);
      window.WSELM_PULL = async () => { const k = await logs(); if (k) draw(); return k; };   // 새 판(rn/wselm.html)이 마케팅 저장값을 바로 받을 때 부름
    } catch (e) { $('#wm-lock h2').textContent = '분석 암호'; $('#wm-form').hidden = false; $('#wm-msg').textContent = /암호|자료/.test(e.message) ? e.message : '자료를 못 읽었습니다: ' + e.message; }
  }
  $('#wm-form').addEventListener('submit', (e) => { e.preventDefault(); open($('#wm-pw').value); });
  const p0 = localStorage.getItem(PW_KEY); if (p0) open(p0); else { $('#wm-lock h2').textContent = '분석 암호'; $('#wm-form').hidden = false; }
})();
