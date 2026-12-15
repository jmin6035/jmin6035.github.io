/* 컬러 진도율: published/color_progress.enc.json (계산 저장소 tools/color_progress.py --site, 2시간 갱신)
   12/14 사용자 '컬러진도율 엑셀 요약 화면을 가동포털에 — 부서 구분을 잘해야'. 엑셀 '그룹별 생산진도율' 시트와 같은 줄 순서 · 같은 식(실적 ~어제, 재처리 · 등급 6 · 7 제외, 등급 1 아님 = 주문외).
   컬러수출그룹은 담당자로 컬러수출(건재) · 컬러수출(가전) 구분(화면에 이름은 싣지 않음). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const sg = (v) => (v == null || isNaN(v) ? '-' : (v > 0.5 ? '+' : '') + n0(v));
  const md = (s) => { const p = String(s || '').slice(5, 10).split('-'); return p.length > 1 ? `${+p[0]}/${+p[1]}` : '-'; };
  const card = (id, title, sm, body) => `<section class="card" id="${id}"><h2>${esc(title)} ${sm ? `<small>${sm}</small>` : ''}<span class="unit">단위: 톤</span></h2>${body}</section>`;
  let O = null, ELP = 0;

  const rate = (a, p) => (p > 0 ? a / p : null);
  const rcell = (a, p, cls) => { const r = rate(a, p); if (r == null) return `<td class="${cls || ''}">-</td>`;
    const lo = r < ELP - 0.05;
    return `<td class="${cls || ''}"><span class="${lo ? 'bad' : ''}" style="font-weight:700${lo ? ';color:var(--bad)' : ''}">${(r * 100).toFixed(1)}%</span><div class="cp-bar" title="세로선 = 경과 ${(ELP * 100).toFixed(0)}%"><i class="${lo ? 'lo' : ''}" style="width:${Math.min(100, r * 100)}%"></i><b style="left:${Math.min(100, ELP * 100)}%"></b></div></td>`; };

  function sumRows(L, nm, dom, cls) {
    const S = (k) => L.reduce((q, r) => q + (+r[k] || 0), 0), st = [0, 1, 2].map((i) => L.reduce((q, r) => q + (+(r.stock || [])[i] || 0), 0));
    return { nm, dom, cls, plan: S('plan'), adj: S('adj'), pan: S('pan'), act: S('act'), stock: st };
  }
  function row(r, domCell) {
    const cls = r.cls || '', st = r.stock || [0, 0, 0];
    return `<tr class="${cls}">${domCell == null ? `<td class="dom">${esc(r.dom || '')}</td>` : domCell}<td class="nm">${esc(r.nm)}</td><td class="gap gsep">${n0(r.plan)}</td><td>${n0(r.adj)}</td><td>${n0(r.pan)}</td>`
      + `<td class="gap gsep b">${n0(r.act)}</td><td class="gap gsep ${r.act - r.plan < -0.5 ? '' : 'ok'}">${sg(r.act - (r.plan || 0))}</td><td>${sg(r.act - (r.adj || 0))}</td>`
      + rcell(r.act, r.plan, 'gap gsep') + rcell(r.act, r.adj)
      + `<td class="gap gsep b">${n0(st[0])}</td><td>${n0(st[0] - st[1])}</td><td class="b">${n0(st[1])}</td><td>${n0(st[2])}</td></tr>`;
  }
  function mainCard() {
    const R = O.rows, by = (k) => R.find((r) => r.k === k);
    const L = ['건재', '가전내수', '주문외', '수출건재', '가전수출', '수요개발'].map(by).filter(Boolean);
    const D = (r) => ({ ...r, dom: r.k === '주문외' ? '' : r.dom });
    // 12/15 사용자 '칸 구분을 더': 향선(내수 · 수출)은 한 칸으로 묶고(rowspan) 묶음이 바뀌는 줄에 굵은 선
    const LD = L.map(D);
    let body = LD.map((r, i) => {
      if (i > 0 && LD[i - 1].dom === r.dom && r.dom) return row(r, '');
      let n = 1; while (r.dom && LD[i + n] && LD[i + n].dom === r.dom) n++;
      const html = row(r, `<td class="dom"${n > 1 ? ` rowspan="${n}"` : ''}>${esc(r.dom || '')}</td>`);
      return i > 0 ? html.replace('<tr class="', '<tr class="gs ') : html;
    }).join('');
    if (by('미분류')) body += row({ ...by('미분류'), dom: '', plan: null, adj: null, pan: null, stock: [0, 0, 0] });
    const ex = [by('수출건재'), by('가전내수'), by('가전수출')];
    body += row(sumRows([by('가전내수'), by('가전수출')], '컬러수출(가전) 계', '내수+수출', 'sub gs'))
      + row(sumRows(ex, '컬러수출 계', '건재+가전', 'sub'))
      + row(sumRows(R, '계', '', 'sum'));
    return card('cp-main', '그룹별 생산진도율', `실적 ${md(O.ym + '-01')}~${md(O.upto)} · 진도율 = 실적 ÷ 계획 · 막대 세로선 = 경과 ${(ELP * 100).toFixed(0)}%(그보다 5%p 낮으면 빨강) · 계획 = ${esc(O.src || '')}`,
      `<div class="scroll"><table class="t cp-t"><thead><tr><th rowspan="2">향선</th><th rowspan="2">그룹</th><th class="gap gsep h1" colspan="3">계획</th><th class="gap gsep h2" rowspan="2">실적<br><small>~${md(O.upto)}</small></th><th class="gap gsep h3" colspan="2">계획 대비</th><th class="gap gsep h4" colspan="2">진도율</th><th class="gap gsep h5" colspan="4">소재 재고${O.stockAt ? ` <small>${md(O.stockAt.slice(0, 10))} ${O.stockAt.slice(11, 16)} 기준</small>` : ''}</th></tr>`
      + `<tr><th class="gap gsep h1">월차</th><th class="h1">월차(조정)</th><th class="h1">판생점검</th><th class="gap gsep h3">월차</th><th class="h3">월차(조정)</th><th class="gap gsep h4">월차</th><th class="h4">월차(조정)</th><th class="gap gsep h5">재고</th><th class="h5">매치 완료<br><small>주문 정해짐</small></th><th class="h5">미매치<br><small>가능중량</small></th><th class="h5">장기<br><small>90일 이상</small></th></tr></thead><tbody>${body}</tbody></table></div>`
      + `<p class="small">컬러수출그룹 = 담당자로 건재 · 가전 구분, 주문외 = 등급 1 아닌 제품(재처리 · 등급 6 · 7 제외), 소재 재고 = 소재재고List(CC) + 가공대상(도금 자가재 ${n0(O.stockProc)}t), 재고 = 매치 완료(소재 매치 · 작업지시가 끝나 쓸 주문이 정해진 코일) + 미매치(아직 쓸 주문이 없어 새 주문에 쓸 수 있는 코일)${O.stockUnk > 0.5 ? ` · 담당자 미지정 ${n0(O.stockUnk)}t 제외` : ''}</p>`);
  }
  function lineCard() {
    const R = O.rows, LN = ['1CCL', '2CCL', '3CCL', '4CCL'], T = LN.map((l) => R.reduce((q, r) => q + (r.line[l] || 0), 0));
    const tr = (r) => `<tr><td class="nm">${esc(r.nm)}${r.dom && r.k !== '주문외' ? ` <small>${esc(r.dom)}</small>` : ''}</td>${LN.map((l) => `<td class="${r.line[l] > 0.05 ? '' : 'z'}">${n0(r.line[l])}</td>`).join('')}<td class="b">${n0(r.act)}</td></tr>`;
    return card('cp-line', '라인별 실적', `${md(O.ym + '-01')}~${md(O.upto)}`,
      `<div class="scroll"><table class="t cp-t cp-d"><thead><tr><th>그룹</th>${LN.map((l) => `<th>${l}</th>`).join('')}<th>계</th></tr></thead><tbody>${R.map(tr).join('')}<tr class="sum"><td>계</td>${T.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(T.reduce((a, b) => a + b, 0))}</td></tr></tbody></table></div>`);
  }
  function dayCard() {
    const R = O.rows, D = O.days || [], dw = (d) => '일월화수목금토'[new Date(d + 'T00:00:00').getDay()];
    const tot = D.map((_, i) => R.reduce((q, r) => q + ((O.daily[r.k] || [])[i] || 0), 0));
    const tr = (r) => `<tr><td class="nm">${esc(r.nm)}${r.dom && r.k !== '주문외' ? ` <small>${esc(r.dom)}</small>` : ''}</td>${(O.daily[r.k] || []).map((v) => `<td class="${v > 0.05 ? '' : 'z'}">${v > 0.05 ? n0(v) : '-'}</td>`).join('')}</tr>`;
    return card('cp-day', '일별 실적', '그룹 × 생산일',
      `<div class="scroll"><table class="t cp-t cp-d"><thead><tr><th>그룹</th>${D.map((d) => `<th style="${/[토일]/.test(dw(d)) ? 'color:var(--bad)' : ''}">${+d.slice(8)}<br><small>${dw(d)}</small></th>`).join('')}</tr></thead><tbody>${R.map(tr).join('')}<tr class="sum"><td>계</td>${tot.map((v) => `<td>${n0(v)}</td>`).join('')}</tr></tbody></table></div>`);
  }
  function kpis() {
    const S = (k) => O.rows.reduce((q, r) => q + (+r[k] || 0), 0), act = S('act'), plan = O.plans.plan, adj = O.plans.adj, r = rate(act, plan);
    const k = (l, v, u, b, tone) => `<div class="kpi${tone ? ' tone-' + tone : ''}"><div class="l">${l}</div><div class="v">${v}<small>${u}</small></div><div class="b">${b}</div></div>`;
    return `<div class="kpis cp-k">${k('월차 진도율', (r * 100).toFixed(1), '%', `경과 ${(ELP * 100).toFixed(0)}%(${+O.upto.slice(8)}일 / ${new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate()}일) 대비 ${((r - ELP) * 100 >= 0 ? '+' : '') + ((r - ELP) * 100).toFixed(1)}%p`, r < ELP - 0.05 ? 'bad' : '')}`
      + k('실적', n0(act), 't', `${md(O.ym + '-01')}~${md(O.upto)} · 주문외 포함`)
      + k('월차 계획', n0(plan), 't', `월차(조정) ${n0(adj)}t · 판생점검 ${n0(O.plans.pan)}t`)
      + k('남은 생산', n0(plan - act), 't', `월차 기준 · 남은 날 하루 ${n0((plan - act) / Math.max(1, new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate() - +O.upto.slice(8)))}t`) + '</div>';
  }
  function render() {
    const dim = new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate();
    ELP = +O.upto.slice(8) / dim;
    $('ca-meta').innerHTML = `실적 <b>~${md(O.upto)}</b> MES 컬러 생산 · 계산 ${esc(String(O.built || '').replace('T', ' '))} · 계획 = 컬러진도율 엑셀 값`;
    $('ca-main').innerHTML = kpis() + mainCard() + `<div class="cp-two">${lineCard()}${dayCard()}</div>`;
  }

  let env = null;
  const envReady = GP.latest('color_progress.enc.json');
  async function unlock(pw) {
    if (!env) env = await envReady;
    if (pw) { $('ca-lockbox').hidden = true; $('ca-skel').hidden = false; }
    try { O = await GP.decryptJSON(env, pw); try { localStorage.setItem(PW_KEY, pw); } catch (e) { /* 무시 */ } await UI.ready(); render(); }
    catch (e) { console.error(e); $('ca-lockbox').hidden = false; $('ca-skel').hidden = true; $('ca-form').hidden = false; $('ca-msg').textContent = pw ? '암호가 맞지 않습니다' : ''; }
  }
  $('ca-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('ca-pw').value); });
  envReady.then((e) => { if (!e) throw new Error();
    env = e; let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ }
    if (s) unlock(s); else $('ca-form').hidden = false;
  }).catch(() => { $('ca-msg').textContent = '자료를 찾을 수 없습니다'; });
})();
