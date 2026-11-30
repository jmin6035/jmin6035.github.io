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
  let SEQ = null, SCH = null;

  function rows() {
    const R = [], W = (SEQ && SEQ.weeks) || {};
    for (const e of (SEQ && SEQ.events) || []) {
      const [at, kind, , con, f, a, b, line, grp, t, man, dst] = e;
      const lab = { seq: '순서', line: '라인', add: '새로 들어감', del: '빠짐' }[f];
      const d = f === 'seq' ? b - a : 0;
      R.push({ at, kind, con, dst, line, grp, t, man, lab, from: f === 'seq' ? `${a}번째` : a || '-', to: f === 'seq' ? `${b}번째` : b || '-', diff: f === 'seq' ? (d > 0 ? `${d}칸 뒤로` : `${-d}칸 앞당김`) : '', bad: d > 0 || f === 'del' });
    }
    for (const e of (SCH && SCH.events) || []) {
      const [at, kind, con, f, a, b, line, grp, t, man] = e, base = (W[kind] || {}).base || '';
      if (!base || at < base) continue;                               // 확정 기준 뒤의 것만
      const d = f !== 'line' && a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : 0;
      R.push({ at, kind, con, dst: '', line, grp, t, man, lab: { sche: '생산일', woDt: '작업지시일', line: '라인(주문진도)' }[f] || f, from: f === 'line' ? a : dnm(a), to: f === 'line' ? b : dnm(b), diff: d ? (d > 0 ? `${d}일 순연` : `${-d}일 선행`) : '', bad: d > 0 });
    }
    return R;
  }

  function draw() {
    const sc = window.UI && UI.scope ? UI.scope() : 'all', W = (SEQ && SEQ.weeks) || {};
    const R = rows().filter((r) => sc === 'all' || (sc === 'C') === (r.kind === 'cc'));
    const isNew = (r) => String(r.at).slice(0, 10) === today, nNew = R.filter(isNew).length, nBad = R.filter((r) => r.bad).length;
    const bs = ['cg', 'cc'].filter((k) => W[k]).map((k) => `${k === 'cg' ? '도금' : '컬러'} ${dnm(W[k].week)} 주 · 기준 ${when(W[k].base)} 판 · 지금 ${when(W[k].now)} 판`).join(' / ');
    $('sc-head').innerHTML = `<div class="sc-k"><span>오늘 새로 <b class="${nNew ? 'neg' : ''}">${n0(nNew)}</b>건</span><span>확정 뒤 전체 <b>${n0(R.length)}</b>건</span><span>뒤로 · 순연 · 빠짐 <b class="${nBad ? 'neg' : ''}">${n0(nBad)}</b>건</span><span>${n0(R.reduce((q, r) => q + (+r.t || 0), 0))}t</span></div>`
      + `<p class="sc-base">${esc(bs || '확정 기준 자료 없음')} · 확정 기준 = 그 주 첫 03 작업 순서 게시판</p>`;
    if (!R.length) { $('sc-body').innerHTML = '<p class="sc-empty">확정 기준 뒤로 바뀐 것 없음</p>'; return; }
    const G = new Map(); R.forEach((r) => { const g = gname(r.grp); if (!G.has(g)) G.set(g, []); G.get(g).push(r); });
    const HD = '<thead><tr><th>바뀐 때</th><th>공장</th><th>계약번호-행</th><th>목적지</th><th>라인</th><th>구분</th><th>전</th><th>후</th><th>차이</th><th>톤</th><th>담당</th></tr></thead>';
    $('sc-body').innerHTML = [...G.entries()].sort((a, b) => b[1].filter(isNew).length - a[1].filter(isNew).length || b[1].length - a[1].length).map(([g, L]) => {
      L.sort((a, b) => (isNew(b) - isNew(a)) || String(b.at).localeCompare(String(a.at)));
      const nn = L.filter(isNew).length, nb = L.filter((r) => r.bad).length;
      return `<details class="sc-g"${nn ? ' open' : ''}><summary><span class="gn">${esc(g)}</span><span>오늘 새로 <b class="${nn ? 'neg' : ''}">${n0(nn)}</b></span><span>전체 <b>${n0(L.length)}</b>건 · ${n0(L.reduce((q, r) => q + (+r.t || 0), 0))}t</span><span>뒤로 · 순연 · 빠짐 <b class="${nb ? 'neg' : ''}">${n0(nb)}</b></span></summary>`
        + `<div class="sc-tw"><table class="sc-t">${HD}<tbody>${L.map((r) => `<tr class="${isNew(r) ? 'tday' : ''}"><td>${when(r.at)}${isNew(r) ? '<i class="td">오늘</i>' : ''}</td><td>${r.kind === 'cc' ? '컬러' : '도금'}</td><td>${esc(r.con)}</td><td>${esc(r.dst || '-')}</td><td>${esc(r.line || '-')}</td><td>${esc(r.lab)}</td><td>${esc(r.from)}</td><td><b>${esc(r.to)}</b></td><td class="${r.bad ? 'neg' : ''}">${esc(r.diff)}</td><td>${n0(r.t)}</td><td>${esc(r.man || '-')}</td></tr>`).join('')}</tbody></table></div></details>`;
    }).join('');
  }

  async function unlock(pw) {
    try {
      const [a, b] = await Promise.all(['seq_changes.enc.json', 'sche_changes.enc.json'].map((n) => GP.latest(n)));
      if (!a) throw new Error('자료 없음');
      SEQ = await GP.decryptJSON(a, pw); SCH = b ? await GP.decryptJSON(b, pw).catch(() => null) : null;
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
