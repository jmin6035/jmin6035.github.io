/* 확정 뒤 바뀐 것(11/30 사용자 메일 — 업무분장 12.13 '확정 뒤 바뀐 순서 · 날짜 공유': 가동포털 03 '바뀐 것' 목록을 하루 한 번 확인).
   자료 ① published/seq_changes(tools/seq_changes.py): 그 주 첫 게시 03 작업 순서(확정 기준) 대비 지금 — 순서 · 라인 · 새로 들어감 · 빠짐
        ② published/sche_changes(tools/sche_changes.py): 주문진도 생산 예정일 · 작업지시일 · 라인 바뀜 중 확정 기준 시각 뒤의 것.
   판매그룹으로 먼저 묶고, 오늘 새로 바뀐 것이 있는 묶음은 펼쳐 둠. 사유는 공유 저장소가 풀린 뒤(지금 402). */
(() => {
  const $ = (id) => document.getElementById(id), PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const WD = ['일', '월', '화', '수', '목', '금', '토'], md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : '');
  const dnm = (d) => (d ? `${md(d)}(${WD[new Date(d.slice(0, 10) + 'T00:00:00Z').getUTCDay()]})` : '-');
  const when = (a) => (a ? `${md(a.slice(0, 10))} ${a.slice(11, 16)}` : '-');
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const GN = { 도금판매: '도금국내', 자동차강판판매: '자동차', 컬러건재판매: '컬러건재' }, gname = (g) => GN[g] || g || '그룹 미상';
  let SEQ = null, SCH = null, CF = {};   // CF[공장] = 저장소 확정본 기준 비교(있을 때만)
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_week_seq', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K', H = { apikey: KEY, Authorization: 'Bearer ' + KEY };   // week_seq.js 와 같은 공개용 키(읽기)
  /* 11/30 사용자 '추가 안 하나': 공유 저장소(cgl_week_seq)에 그 주 '확정'이 있으면 그 확정본을 기준으로, 확정 뒤 마지막 저장본(없으면 게시 초안)과 비교 — 도구(seq_changes)와 같은 셈 */
  const ranks = (lines) => { const o = {}; for (const [l, L] of Object.entries(lines || {})) { let k = 0; for (const e of L || []) if (e.k !== 'g' && e.id) o[e.id] = { line: l, rank: ++k }; } return o; };
  function compare(b, c) {
    const ev = [], both = Object.keys(c).filter((i) => b[i]);
    const lines = [...new Set(both.map((i) => c[i].line))];
    for (const ln of lines) { const b0 = both.filter((i) => b[i].line === ln && c[i].line === ln).sort((x, y) => b[x].rank - b[y].rank), c0 = b0.slice().sort((x, y) => c[x].rank - c[y].rank);
      const pb = {}, pc = {}; b0.forEach((i, n) => { pb[i] = n + 1; }); c0.forEach((i, n) => { pc[i] = n + 1; }); b0.forEach((i) => { if (pb[i] !== pc[i]) ev.push([i, 'seq', pb[i], pc[i]]); }); }
    both.forEach((i) => { if (b[i].line !== c[i].line) ev.push([i, 'line', b[i].line, c[i].line]); });
    Object.keys(c).filter((i) => !b[i]).forEach((i) => ev.push([i, 'add', '', `${c[i].line} ${c[i].rank}번째`]));
    Object.keys(b).filter((i) => !c[i]).forEach((i) => ev.push([i, 'del', `${b[i].line} ${b[i].rank}번째`, '']));
    return ev;
  }
  async function confirmed(kind, pw) {
    try {
      const env = await GP.latest(`week_seq_${kind}.enc.json`); if (!env) return null;
      const D = await GP.decryptJSON(env, pw), J = {}; D.jobs.forEach((j) => { J[j.id] = j; });
      const r = await fetch(`${API}?select=id,at,who,state,payload&plant=eq.${kind}&week=eq.${D.week}&order=id.asc&limit=200`, { headers: H }); if (!r.ok) return null;
      const V = []; for (const x of await r.json()) { try { V.push({ at: x.at, who: x.who, state: x.state, p: await GP.decryptJSON(JSON.parse(x.payload), pw) }); } catch (e) { /* 암호 다른 줄 */ } }
      let ci = -1; V.forEach((v, i) => { if (v.state === 'confirm') ci = i; }); if (ci < 0) return null;
      const C = V[ci], after = V.slice(ci + 1).filter((v) => v.state === 'save').pop();
      const draft = {}; { const k = {}; D.jobs.forEach((j) => { k[j.line] = (k[j.line] || 0) + 1; draft[j.id] = { line: j.line, rank: k[j.line] }; }); }
      const cur = after ? ranks(after.p.lines) : draft, at = String((after || C).at || '').replace(' ', 'T').slice(0, 16);
      return { week: D.week, base: String(C.at).slice(0, 16), who: C.who, now: after ? `${when(at)} 저장본` : `${when(String(D.built || '').replace(' ', 'T'))} 게시 초안`,
        ev: compare(ranks(C.p.lines), cur).map(([i, f, a, b]) => { const j = J[i] || {}; return [at, kind, i, j.con || '', f, a, b, (cur[i] || {}).line || j.line || '', String(j.grp || '').replace('그룹', ''), j.t || 0, j.man || '', j.dst || '']; }) };
    } catch (e) { return null; }
  }

  function rows() {
    const R = [], W = (SEQ && SEQ.weeks) || {};
    const EV = ((SEQ && SEQ.events) || []).filter((e) => !CF[e[1]]).concat(...Object.values(CF).map((c) => c.ev));
    for (const e of EV) {
      const [at, kind, , con, f, a, b, line, grp, t, man, dst] = e;
      const lab = { seq: '순서', line: '라인', add: '새로 들어감', del: '빠짐' }[f];
      const d = f === 'seq' ? b - a : 0;
      R.push({ at, kind, con, dst, line, grp, t, man, lab, from: f === 'seq' ? `${a}번째` : a || '-', to: f === 'seq' ? `${b}번째` : b || '-', diff: f === 'seq' ? (d > 0 ? `${d}칸 뒤로` : `${-d}칸 앞당김`) : '', bad: d > 0 || f === 'del' });
    }
    for (const e of (SCH && SCH.events) || []) {
      const [at, kind, con, f, a, b, line, grp, t, man] = e, base = (W[kind] || {}).base || '';
      const b9 = CF[kind] ? CF[kind].base : base; if (!b9 || at < b9) continue;   // 확정 기준 뒤의 것만
      const d = f !== 'line' && a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : 0;
      R.push({ at, kind, con, dst: '', line, grp, t, man, lab: { sche: '생산일', woDt: '작업지시일', line: '라인(주문진도)' }[f] || f, from: f === 'line' ? a : dnm(a), to: f === 'line' ? b : dnm(b), diff: d ? (d > 0 ? `${d}일 순연` : `${-d}일 선행`) : '', bad: d > 0 });
    }
    return R;
  }

  function draw() {
    const sc = window.UI && UI.scope ? UI.scope() : 'all', W = (SEQ && SEQ.weeks) || {};
    const R = rows().filter((r) => sc === 'all' || (sc === 'C') === (r.kind === 'cc'));
    const isNew = (r) => String(r.at).slice(0, 10) === today, nNew = R.filter(isNew).length, nBad = R.filter((r) => r.bad).length;
    const bs = ['cg', 'cc'].filter((k) => W[k] || CF[k]).map((k) => (CF[k] ? `${k === 'cg' ? '도금' : '컬러'} ${dnm(CF[k].week)} 주 · 기준 확정본 ${when(CF[k].base)}(${esc(CF[k].who || '')}) · 지금 ${esc(CF[k].now)}` : `${k === 'cg' ? '도금' : '컬러'} ${dnm(W[k].week)} 주 · 기준 ${when(W[k].base)} 첫 게시판(확정본 없음) · 지금 ${when(W[k].now)} 판`)).join(' / ');
    $('sc-head').innerHTML = `<div class="sc-k"><span>오늘 새로 <b class="${nNew ? 'neg' : ''}">${n0(nNew)}</b>건</span><span>확정 뒤 전체 <b>${n0(R.length)}</b>건</span><span>뒤로 · 순연 · 빠짐 <b class="${nBad ? 'neg' : ''}">${n0(nBad)}</b>건</span><span>${n0(R.reduce((q, r) => q + (+r.t || 0), 0))}t</span></div>`
      + `<p class="sc-base">${esc(bs || '확정 기준 자료 없음')} · 확정본(작업 순서 화면 '확정')이 있으면 그것, 없으면 그 주 첫 게시판이 기준</p>`;
    if (!R.length) { $('sc-body').innerHTML = '<p class="sc-empty">확정 기준 뒤로 바뀐 것 없음</p>'; return; }
    const G = new Map(); R.forEach((r) => { const g = gname(r.grp); if (!G.has(g)) G.set(g, []); G.get(g).push(r); });
    const HD = '<thead><tr><th>바뀐 때</th><th>공장</th><th>계약번호-행</th><th>목적지</th><th>라인</th><th>구분</th><th>전</th><th>후</th><th>차이</th><th>톤</th><th>담당</th></tr></thead>';
    $('sc-body').innerHTML = [...G.entries()].sort((a, b) => b[1].filter(isNew).length - a[1].filter(isNew).length || b[1].length - a[1].length).map(([g, L]) => {
      L.sort((a, b) => (isNew(b) - isNew(a)) || String(b.at).localeCompare(String(a.at)));
      const nn = L.filter(isNew).length, nb = L.filter((r) => r.bad).length;
      return `<details class="sc-g"${nn || R.length <= 60 ? ' open' : ''}><summary><span class="gn">${esc(g)}</span><span>오늘 새로 <b class="${nn ? 'neg' : ''}">${n0(nn)}</b></span><span>전체 <b>${n0(L.length)}</b>건 · ${n0(L.reduce((q, r) => q + (+r.t || 0), 0))}t</span><span>뒤로 · 순연 · 빠짐 <b class="${nb ? 'neg' : ''}">${n0(nb)}</b></span></summary>`
        + `<div class="sc-tw"><table class="sc-t">${HD}<tbody>${L.map((r) => `<tr class="${isNew(r) ? 'tday' : ''}"><td>${when(r.at)}${isNew(r) ? '<i class="td">오늘</i>' : ''}</td><td>${r.kind === 'cc' ? '컬러' : '도금'}</td><td>${esc(r.con)}</td><td>${esc(r.dst || '-')}</td><td>${esc(r.line || '-')}</td><td>${esc(r.lab)}</td><td>${esc(r.from)}</td><td><b>${esc(r.to)}</b></td><td class="${r.bad ? 'neg' : ''}">${esc(r.diff)}</td><td>${n0(r.t)}</td><td>${esc(r.man || '-')}</td></tr>`).join('')}</tbody></table></div></details>`;
    }).join('');
  }

  async function unlock(pw) {
    try {
      const [a, b] = await Promise.all(['seq_changes.enc.json', 'sche_changes.enc.json'].map((n) => GP.latest(n)));
      if (!a) throw new Error('자료 없음');
      SEQ = await GP.decryptJSON(a, pw); SCH = b ? await GP.decryptJSON(b, pw).catch(() => null) : null;
      CF = {}; (await Promise.all(['cg', 'cc'].map((k) => confirmed(k, pw)))).forEach((c, i) => { if (c) CF[['cg', 'cc'][i]] = c; });
      try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ }
      $('sc-lock').hidden = true; $('sc-main').hidden = false; draw();
    } catch (e) {
      $('sc-main').hidden = true; $('sc-lock').hidden = false; $('sc-form').hidden = false;
      $('sc-msg').textContent = pw ? (/자료 없음/.test(e.message) ? '게시 자료가 없습니다(다음 포털 갱신 때 생성)' : '암호가 맞지 않습니다') : '';
      document.querySelector('#sc-lock h2').textContent = '분석 암호';
    }
  }
  if (window.UI && UI.onScope) UI.onScope(() => { if (SEQ) draw(); });
  $('sc-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('sc-pw').value); });
  let s = ''; try { s = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (s) unlock(s); else { $('sc-form').hidden = false; document.querySelector('#sc-lock h2').textContent = '분석 암호'; }
})();
