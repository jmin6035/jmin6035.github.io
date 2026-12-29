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
  const SEL = {}, DT = {}, REQ = {}, B = X.base, dflt = (o) => (o.exp && o.arr ? o.arr : '');
  const bv = (id) => { const b = B[id], o = OD[id]; return { w: b && WK[b.w] ? b.w : '', d: b && b.d != null ? b.d : dflt(o), q: b && b.q != null ? Math.min(b.q, o.tgt) : null }; }, cv = (id) => ({ w: SEL[id] || '', d: DT[id] || '', q: REQ[id] != null ? REQ[id] : null }), eq = (a, b) => a.w === b.w && a.d === b.d && (a.q == null ? -1 : a.q) === (b.q == null ? -1 : b.q);
  const put1 = (id) => { const v = bv(id); if (v.w) SEL[id] = v.w; else delete SEL[id]; if (v.d) DT[id] = v.d; else delete DT[id]; if (v.q != null) REQ[id] = v.q; else delete REQ[id]; };
  ALL.forEach((o) => put1(o.id)); const dirtyIds = () => D.orders.map((o) => o.id).filter((id) => !eq(cv(id), bv(id)));
  X.apply = (ids) => { const dz = new Set(dirtyIds()); let n = 0; ids.forEach((id) => { if (OD[id] && !dz.has(id)) { put1(id); n++; } }); if (n && !document.querySelector('dialog[open]') && !(document.activeElement && document.activeElement.matches('input:not([type=checkbox])'))) draw(true); };
  let dirty = 0; let line = (() => { const c = {}; D.orders.forEach((o) => { if (o.l !== '공용') c[o.l] = (c[o.l] || 0) + (o.man === X.me ? 1000 : 1); }); return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || '1CGL'; })(), wk = (D.weeks.find((w) => w.l === line && !w.now) || D.weeks.find((w) => w.l === line)).k, ck = new Set(), F = { grp: '', man: '', dst: '', q: '', view: 'all' }, last = null;
  const req = (o) => (REQ[o.id] != null ? REQ[o.id] : o.tgt), inLine = (o) => o.l === line || o.l === '공용';
  const say = (t) => { $$('.d-toast').forEach((x) => x.remove()); const e = document.createElement('div'); e.className = 'd-toast'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 2200); };
  const ask = (h, p, yes) => new Promise((ok) => { const g = document.createElement('dialog'); g.className = 'd-dlg'; g.innerHTML = `<h3>${h}</h3><p>${p}</p><div><button class="d-btn" value="0">취소</button><button class="d-btn pri" value="1">${yes}</button></div>`; document.body.appendChild(g); g.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { g.close(); g.remove(); ok(b.value === '1'); } }); g.addEventListener('cancel', () => { g.remove(); ok(false); }); g.showModal(); });
  // 줄 순서 · 목록은 차수 · 걸러 보기를 바꿀 때만 다시 만든다 — 날짜나 차수를 넣는 도중에 줄이 튀지 않게(12/28)
  let CACHE = null;
  function rows() { if (CACHE) return CACHE.map((i) => OD[i]); const w = WK[wk], q = F.q.trim().toUpperCase();
    const L = D.orders.filter((o) => inLine(o) && fam(o.f) === w.f && (!F.grp || o.grp === F.grp) && (!F.man || o.man === F.man) && (!F.dst || o.dst === F.dst) && (!q || (o.id + ' ' + o.cus + ' ' + o.lc).toUpperCase().includes(q))
      && (F.view === 'all' || (F.view === 'sel' ? SEL[o.id] === wk : F.view === 'none' ? !SEL[o.id] : !DT[o.id]))).sort((a, b) => (SEL[a.id] === wk ? 0 : SEL[a.id] ? 2 : 1) - (SEL[b.id] === wk ? 0 : SEL[b.id] ? 2 : 1) || (DT[a.id] || '9').localeCompare(DT[b.id] || '9') || a.id.localeCompare(b.id)); CACHE = L.map((o) => o.id); return L; }
  function elsewhere() { const q = F.q.trim().toUpperCase(); if (!q) return ''; const m = {}; D.orders.forEach((o) => { if ((o.id + ' ' + o.cus + ' ' + o.lc).toUpperCase().includes(q) && !(inLine(o) && fam(o.f) === WK[wk].f)) { const k = `${o.l === '공용' ? '공용' : o.l} ${fam(o.f)}`; m[k] = (m[k] || 0) + 1; } }); const v = Object.entries(m); return v.length ? ` — 다른 라인 · 강종에 있음: ${v.map(([k, n]) => `${esc(k)} ${n}건`).join(', ')}` : ''; }
  function draw(keep) {
    dirty = dirtyIds().length;
    const sc = keep && $('.d-wrap') ? $('.d-wrap').scrollTop : 0, ws = D.weeks.filter((w) => w.l === line), w = WK[wk], pool = D.orders.filter((o) => inLine(o) && fam(o.f) === w.f), list = rows(), vis = new Set(list.map((o) => o.id)); ck = new Set([...ck].filter((i) => vis.has(i)));
    const opt = (k, all) => `<select data-f="${k}"><option value="">${all}</option>${[...new Set(pool.map((o) => o[k]).filter(Boolean))].sort().map((v) => `<option${F[k] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    // 소재 입고 칸(12/28 사용자 '포스코 진행 12/20 이건 뭐야' · '예상 입고 → 인도납기, 미입고 지우고 어떤 상태인지, 열연이면 열연 냉연이면 냉연'): 입고량 / 발주량, 안 들어온 것은 포스코 공정(가장 뒤처진 공정) + 인도납기(지났으면 빨강)
    const md2 = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8));
    const stage = (o) => o.stg || `${(o.sup || '발주').replace(/\(주\)|주식회사/g, '').trim()} 미입고`, st = (o) => { const late = o.dle && o.dle < D.today, dl = o.dle ? `인도납기 ${md2(o.dle)}${late ? ' 지남' : ''}` : '인도납기 없음';
      // 12/28 사용자 '연산강철 하나만 적혀 있으면 어쩌라는 건데 · 생산 중은 뭐가 생산인데': 이 칸은 소재 입고만 — 발주 없음 = 미발주, 다 들어옴 = 입고 완료, 일부 = 입고량 / 발주량, 안 들어옴 = 공정(없으면 업체명 미입고) / 인도납기
      if (!(o.pur > 0.05)) return `<td class="gs late" title="MES 주문 줄 · 소재 발주 표에 이 계약의 소재 발주번호가 없음">소재 발주번호 없음</td>`;   // 12/28 사용자 '소재 발주번호 없음으로 바꿔라 전부, 주문확정은 의미 없다'
      if (o.ent > 0.05 && !o.sh && (o.pu || !(o.ri > 0.05))) return `<td class="gs ok">입고 완료</td>`;
      if (o.ent > 0.05 && o.sh && (o.pu || !(o.ri > 0.05))) return `<td class="gs" title="입고 ${n1(o.ent)}톤 · 생산 ${n1(o.prod)}톤 · 지시 ${n1(o.wo)}톤 · 미지시량 ${n1(o.tgt)}톤${o.pu ? ' · 발주량 자료 없음' : ` · 발주 ${n1(o.pur)}톤`}"><b>입고 ${n1(o.ent)}</b> / 주문 ${n1(o.ordc || o.ord)}톤</td>`;
      if (o.ent > 0.05) return `<td class="gs" title="발주 ${n1(o.pur)}톤 중 ${n1(o.ent)}톤 입고, ${n1(o.ri)}톤 남음 · ${esc(stage(o))} · ${dl}"><b>입고 ${n1(o.ent)}</b> / 발주 ${n1(o.pur)}톤</td>`;
      return `<td class="gs${late ? ' late' : ''}"><b>${esc(stage(o))}</b><small>${dl}</small></td>`; };
    const cT = sum(list.filter((o) => ck.has(o.id)), req), nSel = pool.filter((o) => SEL[o.id]).length, nDt = pool.filter((o) => DT[o.id]).length;
    $('#app').innerHTML = `<div class="d-top"><h1>도금 차수별 대상재 선정</h1><span>주문 자료 ${D.at.orders.slice(5).replace('-', '/')} 기준 · 가동 일정 ${D.weeks.length ? md2(D.weeks.map((x) => x.a).sort()[0]) + '~' + md2(D.weeks.map((x) => x.b).sort().pop()) : '-'}</span>${D.mes ? `<span class="d-mes" title="MES 도금 미종결 주문(생산 · 주문 종결 안 됨) ${n0(D.mes.mes)}줄 = 대상 ${n0(D.mes.show)} + 재고 전환(PXX) ${n0(D.mes.pxx)} + 더미 ${n0(D.mes.dummy)} + 예측 계약 ${n0(D.mes.fcst)} + 생산 완료 ${n0(D.mes.done)} + 지시 완료 ${n0(D.mes.wo)} + 주문량 없음 ${n0(D.mes.blank)} + 강종 없음 ${n0(D.mes.etc)}">대상 <b>${n0(ALL.length)}</b>줄</span>` : ''}<span class="sp"></span><span class="d-me">${X.saved ? `<i>마지막 저장 ${esc(X.saved)}</i>` : ''}<b>${esc(X.me)}</b>${SEE ? `<i>${[...SEE].map((g) => esc(g.replace('그룹', ''))).join(' · ')}</i>` : ''}<button class="d-link" id="out">나가기</button></span>${X.adm ? '<button class="d-btn" id="stat">입력 현황</button>' : ''}<button class="d-btn" id="hist">조정 이력</button><button class="d-btn" id="xls">엑셀 받기</button><button class="d-btn pri" id="save"${dirty ? '' : ' disabled'}>저장${dirty ? ` ${dirty}건` : ''}</button></div>
      <div class="d-seg">${LN.map((l) => `<button data-l="${l}" aria-pressed="${l === line}">${l}<small>미정 ${D.orders.filter((o) => (o.l === l || o.l === '공용') && !SEL[o.id]).length}건</small></button>`).join('')}</div>
      <div class="d-wks" style="--n:${ws.length}">${ws.map((x) => { const s = ALL.filter((o) => SEL[o.id] === x.k), t = sum(s, req), p = x.cap ? Math.round(t / x.cap * 100) : 0;
        return `<button class="d-wk ${x.f}" data-w="${x.k}" aria-pressed="${x.k === wk}"><span class="ring" style="--p:${Math.min(100, p)}"><b>${p}%</b></span><span><h3><i>${x.f}</i>${x.n}${x.now ? '<em class="nowt">진행 중</em>' : ''}</h3><p>${x.lab} · 가동 ${x.days}일 ${n0(x.h)}시간</p><div class="v">${n0(t)} <small>/ ${n0(x.cap)}톤</small>${t > x.cap ? `<em class="ov">초과 ${n0(t - x.cap)}</em>` : `<em>여유 ${n0(x.cap - t)}</em>`}</div><p>신청 ${s.length}건</p></span></button>`; }).join('')}</div>
      <div class="d-fl">${opt('grp', '그룹 전체')}${opt('man', '담당자 전체')}${opt('dst', '목적지 전체')}<input type="search" id="q" placeholder="계약번호 · 고객사" size="18" value="${esc(F.q)}">
        <div class="d-tg">${[['all', '전체'], ['sel', '이 차수 신청분'], ['none', '차수 미정'], ['nodt', '날짜 미입력']].map(([k, t]) => `<button data-v="${k}" aria-pressed="${F.view === k}">${t}</button>`).join('')}</div>
        <span class="sp"></span><span class="cnt">${w.f} ${list.length}건 · 미지시량 ${n0(sum(list, (o) => o.tgt))}톤</span><button class="d-btn warn" id="clrW"${nSel ? '' : ' disabled'}>전체 차수 해제</button><button class="d-btn warn" id="clrD"${nDt ? '' : ' disabled'}>전체 날짜 해제</button></div>
      <section class="card" style="overflow:clip"><div class="d-wrap"><table class="d-t"><thead><tr><th><input type="checkbox" id="all" ${list.length && list.every((o) => ck.has(o.id)) ? 'checked' : ''} title="보이는 주문 전부"></th><th>신청 차수</th><th>입항일 · 출하일</th><th>요청량<small>톤</small></th><th class="gs">계약번호-행번</th><th>그룹</th><th>담당자</th><th>강종</th><th>품명</th><th>두께×폭</th><th>도금량</th><th>후처리</th><th>도유</th><th class="elc">고객사</th><th class="eld">목적지</th><th class="gs nw">주문량</th><th class="nw2">생산량</th><th class="gs">지시량</th><th>미지시량</th><th class="gs">소재 입고</th></tr></thead><tbody>
      ${list.map((o) => { const s = SEL[o.id]; return `<tr data-id="${esc(o.id)}" class="${ck.has(o.id) ? 'ck' : ''}"><td><input type="checkbox" class="c" ${ck.has(o.id) ? 'checked' : ''}></td><td>${s ? `<span class="pk ${s === wk ? 'on' : 'ot'}">${WK[s].l !== line ? WK[s].l + ' ' : ''}${WK[s].n}</span>` : '<span class="pk">미정</span>'}</td><td class="dt"><span>${o.exp ? '입항' : '출하'}</span><input type="text" class="d${DT[o.id] ? (DT[o.id] < D.today ? ' pa' : '') : ' no'}" title="${DT[o.id] && DT[o.id] < D.today ? '지난 날짜' : ''}" value="${DT[o.id] || ''}" placeholder="연-월-일" maxlength="10" inputmode="numeric" autocomplete="off"><button class="cal" tabindex="-1" title="달력에서 고르기">▾</button></td><td><input class="q" value="${n1(req(o))}" inputmode="decimal"></td><td class="id gs">${esc(o.id)}</td><td>${esc(o.grp.replace('그룹', ''))}</td><td>${esc(o.man || '-')}</td><td><span class="chip ${fam(o.f)}">${o.f}</span></td><td>${esc(o.p || '-')}${o.pc ? `<i class="pc" title="MES 주문 품명 ${esc(o.pc)} — 컬러 제품 주문의 도금 공정">${esc(o.pc)}</i>` : ''}</td><td>${o.thk}×${n0(o.wdt)}</td><td title="주문 도금량 코드 ${esc(o.cot || '-')}">${esc(o.cotn || o.cot || '-')}</td><td>${esc(o.aft || '-')}</td><td>${esc(o.oil || '-')}</td><td class="el" title="${esc(o.cus || o.lc)}">${esc(o.cus || o.lc || '-')}</td><td class="el" title="${esc(o.dst)}">${esc(o.dst || '-')}</td><td class="gs nw">${n1(o.ord)}</td><td class="nw2">${n1(o.prod)}</td><td class="gs">${n1(o.wo)}</td><td class="b">${n1(o.tgt)}</td>${st(o)}</tr>`; }).join('') || `<tr><td colspan="20" style="height:120px;color:var(--ink3)">조건에 맞는 주문이 없습니다${elsewhere()}</td></tr>`}</tbody></table></div></section>
      <p class="d-note">입항일 · 출하일: 수출은 입항일, 내수는 출하일. 날짜는 연-월-일로 보이고 키보드로 칩니다(0120 · 1/20 · 20270120 모두 됨, Enter 는 아래 줄로). 줄을 누르면 체크, Shift 를 누른 채 누르면 사이 줄까지 체크됩니다.</p>
      ${ck.size ? `<div class="d-bar">체크 ${ck.size}건 ${n1(cT)}톤<button class="pri" id="put">${w.f} ${w.n}에 넣기</button><button id="oth">다른 차수 ⌄</button><button id="unw">차수 해제</button><i></i><label>${list.filter((o) => ck.has(o.id)).every((o) => o.exp) ? '입항일' : list.filter((o) => ck.has(o.id)).every((o) => !o.exp) ? '출하일' : '입항일 · 출하일'}</label><input type="text" id="bd" placeholder="연-월-일" maxlength="10" inputmode="numeric" autocomplete="off"><button class="cal" id="bcal" title="달력에서 고르기">▾</button><button id="setd">날짜 넣기</button><button id="und">날짜 해제</button><i></i><button id="unck">체크 풀기</button></div>` : ''}`;
    if (keep && $('.d-wrap')) $('.d-wrap').scrollTop = sc;
  }
  const wide = (h, body) => { const g = document.createElement('dialog'); g.className = 'd-dlg d-wide'; g.innerHTML = `<div class="d-wh"><h3>${h}</h3><button class="d-btn" value="x">닫기</button></div><div class="d-wb">${body}</div>`; document.body.appendChild(g); g.addEventListener('click', (e) => { if (e.target.closest('button[value=x]') || e.target === g) { g.close(); g.remove(); } }); g.addEventListener('cancel', () => g.remove()); g.showModal(); };
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0), touch = () => {}; let NEXT = null;
  // 날짜 읽기: 2027-01-20 · 20270120 · 270120 · 0120 · 1/20 · 1.20 · 27-1-20 → 연-월-일. 해를 안 쓰면 오늘 기준 두 달 전보다 이른 날은 다음 해로
  function norm(v) { v = String(v || '').trim(); if (!v) return ''; let y, m, d; const p = v.split(/[^0-9]+/).filter(Boolean);
    if (p.length === 1) { const s2 = p[0]; if (s2.length === 8) [y, m, d] = [+s2.slice(0, 4), +s2.slice(4, 6), +s2.slice(6)]; else if (s2.length === 6) [y, m, d] = [2000 + +s2.slice(0, 2), +s2.slice(2, 4), +s2.slice(4)]; else if (s2.length === 4 || s2.length === 3) [m, d] = [+s2.slice(0, s2.length - 2), +s2.slice(-2)]; else return ''; }
    else if (p.length === 2) [m, d] = [+p[0], +p[1]]; else if (p.length === 3) [y, m, d] = [+p[0] < 100 ? 2000 + +p[0] : +p[0], +p[1], +p[2]]; else return '';
    if (y == null) { const t0 = new Date(D.today + 'T00:00:00Z'); y = t0.getUTCFullYear(); if (Date.UTC(y, m - 1, d) < t0.getTime() - 60 * 864e5) y += 1; }
    const dt = new Date(Date.UTC(y, m - 1, d)); if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31) || dt.getUTCMonth() !== m - 1 || y < 2024 || y > 2035) return ''; return dt.toISOString().slice(0, 10); }
  const setW = (ids, k) => { ids.forEach((i) => { if (k) SEL[i] = k; else delete SEL[i]; }); touch(ids.length); }, setD = (ids, d) => { ids.forEach((i) => { if (d) DT[i] = d; else delete DT[i]; }); touch(ids.length); };
  document.addEventListener('click', async (e) => { const t = e.target; $$('.d-pop').forEach((x) => { if (!x.contains(t) && t.id !== 'oth') x.remove(); });
    const l = t.closest('.d-seg button'); if (l) { CACHE = null; line = l.dataset.l; wk = (D.weeks.find((w) => w.l === line && !w.now) || D.weeks.find((w) => w.l === line)).k; ck = new Set(); F = { grp: '', man: '', dst: '', q: '', view: 'all' }; return draw(); }
    const b = t.closest('.d-wk'); if (b) { CACHE = null; const f0 = WK[wk].f; wk = b.dataset.w; if (WK[wk].f !== f0) { ck = new Set(); F.grp = F.man = F.dst = ''; } return draw(); }
    const v = t.closest('.d-tg button'); if (v) { CACHE = null; F.view = v.dataset.v; return draw(); }
    const ids = [...ck];
    if (t.id === 'put') { setW(ids, wk); ck = new Set(); say(`${ids.length}건을 ${WK[wk].f} ${WK[wk].n}에 넣었습니다`); return draw(true); }
    if (t.id === 'unw') { setW(ids, ''); ck = new Set(); say(`${ids.length}건 차수 해제`); return draw(true); }
    if (t.id === 'und') { setD(ids, ''); say(`${ids.length}건 날짜 해제`); return draw(true); }
    if (t.id === 'setd') { const d = norm($('#bd').value); if (!d) return say('날짜를 연-월-일로 넣으세요(예: 2027-01-20 또는 0120)'); setD(ids, d); say(`${ids.length}건에 ${+d.slice(5, 7)}/${+d.slice(8)} 넣음`); return draw(true); }
    if (t.id === 'unck') { ck = new Set(); return draw(true); }
    if (t.id === 'oth') { const r = t.getBoundingClientRect(), p = document.createElement('div'); p.className = 'd-pop'; p.innerHTML = D.weeks.filter((w) => w.f === WK[wk].f && (w.l === line || ids.every((i) => OD[i].l === '공용')) && w.k !== wk).map((w) => `<button data-pw="${w.k}">${w.l} ${w.f} ${w.n} · ${w.lab}</button>`).join('') || '<button disabled>같은 강종의 다른 차수 없음</button>'; document.body.appendChild(p); p.style.left = r.left + 'px'; p.style.top = (r.top - p.offsetHeight - 8) + 'px'; return; }
    const pw = t.closest('[data-pw]'); if (pw) { setW(ids, pw.dataset.pw); ck = new Set(); $$('.d-pop').forEach((x) => x.remove()); say(`${ids.length}건을 ${WK[pw.dataset.pw].n}에 넣었습니다`); return draw(true); }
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
    if (t.id === 'stat') { const m = {}; ALL.forEach((o) => { const k = o.grp + '|' + (o.man || '-'), r = m[k] || (m[k] = { g: o.grp, m: o.man || '-', n: 0, t: 0, s: 0, st: 0, d: 0 }); r.n++; r.t += o.tgt; if (SEL[o.id]) { r.s++; r.st += req(o); } if (DT[o.id]) r.d++; }); const rs = Object.values(m).sort((a, b) => a.g.localeCompare(b.g) || b.t - a.t);
      return wide('입력 현황', `<table class="d-t"><thead><tr><th>그룹</th><th>담당자</th><th>주문</th><th>미지시량</th><th>차수 정함</th><th>신청량</th><th>차수 미정</th><th>날짜 입력</th></tr></thead><tbody>${rs.map((r, i) => `<tr><td${i && rs[i - 1].g === r.g ? ' style="color:var(--ink3)"' : ' class="b"'}>${esc(r.g.replace('그룹', ''))}</td><td>${esc(r.m)}</td><td>${r.n}</td><td>${n0(r.t)}</td><td class="b">${r.s}</td><td>${n0(r.st)}</td><td${r.n - r.s ? ' class="late"' : ''}>${r.n - r.s}</td><td>${r.d}</td></tr>`).join('')}</tbody></table>`); }
    if (t.id === 'xls') { const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', hd = ['라인', '신청 차수', '차수 기간', '입항일·출하일', '요청량', '계약번호-행번', '그룹', '담당자', '강종', '품명', '두께', '폭', '도금량', '후처리', '도유', '고객사', '목적지', '주문량', '생산량', '지시량', '미지시량'];
      const L = rows().map((o) => { const w = WK[SEL[o.id]]; return [o.l, w ? `${w.l} ${w.f} ${w.n}` : '미정', w ? w.lab : '', DT[o.id] || '', req(o), o.id, o.grp, o.man, o.f, o.pc ? `${o.p} (주문 ${o.pc})` : o.p, o.thk, o.wdt, o.cotn || o.cot, o.aft, o.oil, o.cus || o.lc, o.dst, o.ord, o.prod, o.wo, o.tgt].map(q).join(','); });
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + hd.map(q).join(',') + '\n' + L.join('\n')], { type: 'text/csv' })); a.download = `도금_대상재_${WK[wk].l}_${WK[wk].f}_${WK[wk].n.replace(' ', '')}_${D.today}.csv`; say(`지금 보이는 ${L.length}줄을 받습니다`); document.body.appendChild(a); a.click(); a.remove(); return; }
    const cb = t.closest('button.cal'); if (cb) { const inp = cb.previousElementSibling, dp = $('#dp'), r = cb.getBoundingClientRect(); dp.style.left = r.left + 'px'; dp.style.top = r.bottom + 'px'; dp.value = norm(inp.value) || ''; dp.onchange = () => { inp.value = dp.value; inp.dispatchEvent(new Event('change', { bubbles: true })); }; try { dp.showPicker(); } catch (x) { dp.focus(); } return; }
    if (t.closest('input.q, input.d')) return;
    const tr = t.closest('.d-t tbody tr[data-id]'); if (tr) { const id = tr.dataset.id, list = rows().map((o) => o.id); if (e.shiftKey && last && list.includes(last)) { const a = list.indexOf(last), z = list.indexOf(id), on = !ck.has(id) || t.classList.contains('c'); list.slice(Math.min(a, z), Math.max(a, z) + 1).forEach((i) => (ck.has(last) ? ck.add(i) : ck.delete(i))); } else if (ck.has(id)) ck.delete(id); else ck.add(id); last = id; return draw(true); }
  });
  document.addEventListener('change', (e) => { const t = e.target; if (t.dataset.f) { CACHE = null; F[t.dataset.f] = t.value; return draw(); }
    const tr = t.closest('tr[data-id]'); if (!tr) return; const id = tr.dataset.id;
    if (t.classList.contains('d')) { const d = t.value.trim() ? norm(t.value) : ''; if (t.value.trim() && !d) { say('날짜를 연-월-일로 넣으세요(예: 2027-01-20 또는 0120)'); t.value = DT[id] || ''; return; } if ((DT[id] || '') !== d) setD([id], d); const nx = NEXT; NEXT = null; draw(true); if (nx) { const e2 = $(`tr[data-id="${CSS.escape(nx)}"] input.d`); if (e2) { e2.focus(); e2.select(); } } return; }
    if (t.classList.contains('q')) { const v = parseFloat(t.value.replace(/,/g, '')); if (v > 0) { REQ[id] = Math.min(v, OD[id].tgt); if (v > OD[id].tgt) say('요청량은 미지시량까지입니다'); touch(1); } else say('요청량은 0보다 큰 숫자로 넣으세요. 빼려면 차수 해제를 누르세요'); return draw(true); } });
  document.addEventListener('input', (e) => { if (e.target.id === 'q') { CACHE = null; F.q = e.target.value; const p = e.target.selectionStart; draw(); const q = $('#q'); q.focus(); q.setSelectionRange(p, p); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'bd' && e.target.value.trim()) { const d = norm(e.target.value); if (d) e.target.value = d; } });
  // 날짜 칸: Enter · ↓ = 아래 줄 날짜 칸, ↑ = 위 줄(12/28 사용자 '키보드로도 치게')
  document.addEventListener('keydown', (e) => { const t = e.target; if (t.id === 'bd' && e.key === 'Enter') { e.preventDefault(); t.dispatchEvent(new Event('change', { bubbles: true })); $('#setd').click(); return; }
    if (t.classList && t.classList.contains('d') && (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const tr = t.closest('tr'), to = e.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling; NEXT = to && to.dataset.id; if ((DT[tr.dataset.id] || '') !== t.value.trim()) t.dispatchEvent(new Event('change', { bubbles: true })); else { NEXT = null; const e2 = to && $('input.d', to); if (e2) { e2.focus(); e2.select(); } } } }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $$('.d-pop').forEach((x) => x.remove()); if (ck.size && !document.querySelector('dialog[open]')) { ck = new Set(); draw(true); } } });
  window.addEventListener('beforeunload', (e) => { if (dirtyIds().length) { e.preventDefault(); e.returnValue = ''; } });
  window.DG = { SEL, DT, REQ, get ck() { return ck; }, rows, dirtyIds }; draw();
}
})();
