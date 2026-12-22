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
  // 12/15 사용자 '월차(조정) 하나만 · 표 서식 디벨롭': 진도율 = 막대 + 숫자 한 칸, 막대 세로선 = 경과율
  const pcell = (a, p) => { const r = rate(a, p); if (r == null) return '<td class="pr">-</td>';
    const lo = r < ELP - 0.05, w = Math.min(100, r * 100);
    return `<td class="pr"><div class="cp-pr"><div class="cp-bar" title="세로선 = 경과 ${(ELP * 100).toFixed(0)}%"><i class="${lo ? 'lo' : ''}" style="width:${w}%"></i><b style="left:${Math.min(100, ELP * 100)}%"></b></div><span class="${lo ? 'lo' : ''}">${(r * 100).toFixed(1)}%</span></div></td>`; };
  const gap = (v) => (v == null || isNaN(v) ? '-' : v < -0.5 ? `<span class="neg">△${n0(-v)}</span>` : v > 0.5 ? `+${n0(v)}` : '0');

  function sumRows(L, nm, dom, cls) {
    const S = (k) => L.reduce((q, r) => q + (+r[k] || 0), 0), st = [0, 1, 2].map((i) => L.reduce((q, r) => q + (+(r.stock || [])[i] || 0), 0));
    return { nm, dom, cls, plan: S('plan'), adj: S('adj'), act: S('act'), stock: st, ks: L.flatMap((r) => r.ks || [r.k]) };
  }
  // 12/22 사용자 '판매 빼고 일일실적(하루치) 넣고': 마지막 날 하루 실적을 라인별로(O.last, color_progress.py) — 생산 묶음과 소재 재고 사이
  const LN4 = ['1CCL', '2CCL', '3CCL', '4CCL'];
  function dayCells(r) { const LL = (O.last || {}).line; if (!LL) return ''; const ks = r.ks || [r.k], v = LN4.map((l) => ks.reduce((q, k) => q + (((LL[k] || {})[l]) || 0), 0)), t = v.reduce((a, b) => a + b, 0);
    return v.map((x, i) => `<td class="${i === 0 ? 's3 ' : ''}${x > 0.05 ? 'dl' : 'z'}">${x > 0.05 ? n0(x) : '-'}</td>`).join('') + `<td class="b dl2">${t > 0.05 ? n0(t) : '-'}</td>`; }
  function row(r, domCell) {
    const st = r.stock || [0, 0, 0], has = st[0] > 0.5;
    return `<tr class="${r.cls || ''}">${domCell == null ? `<td class="dom">${esc(r.dom || '')}</td>` : domCell}<td class="nm">${esc(r.nm)}</td>`
      + `<td class="s1">${n0(r.plan)}</td><td>${n0(r.adj)}</td><td class="act">${n0(r.act)}</td><td>${r.plan == null ? '-' : gap(r.act - (r.plan || 0))}</td><td>${r.adj == null ? '-' : gap(r.act - (r.adj || 0))}</td>${pcell(r.act, r.adj)}<td class="${rate(r.act, r.adj) != null && rate(r.act, r.adj) < ELP - 0.05 ? 'neg b' : ''}">${rate(r.act, r.adj) == null ? '-' : ((rate(r.act, r.adj) - ELP) * 100 > 0 ? '+' : '') + ((rate(r.act, r.adj) - ELP) * 100).toFixed(1)}</td>`
      + dayCells(r)
      + `<td class="s2 b">${has ? n0(st[0]) : '-'}</td><td class="mu">${has ? n0(st[0] - st[1]) : '-'}</td><td class="fr">${has ? n0(st[1]) : '-'}</td><td class="mu">${has ? n0(st[2]) : '-'}</td></tr>`;
  }
  function mainCard() {
    const R = O.rows, by = (k) => R.find((r) => r.k === k);
    const L = ['건재', '가전내수', '주문외', '수출건재', '가전수출', '수요개발'].map(by).filter(Boolean);
    const LD = L.map((r) => ({ ...r, dom: r.k === '주문외' ? '' : r.dom }));
    let body = LD.map((r, i) => {                                       // 향선(내수 · 수출)은 한 칸으로 묶고 묶음이 바뀌는 줄에 선
      if (i > 0 && LD[i - 1].dom === r.dom && r.dom) return row(r, '');
      let n = 1; while (r.dom && LD[i + n] && LD[i + n].dom === r.dom) n++;
      const html = row(r, `<td class="dom"${n > 1 ? ` rowspan="${n}"` : ''}>${esc(r.dom || '')}</td>`);
      return i > 0 ? html.replace('<tr class="', '<tr class="gs ') : html;
    }).join('');
    if (by('미분류')) body += row({ ...by('미분류'), dom: '', plan: null, adj: null, stock: [0, 0, 0] });
    body += row(sumRows([by('가전내수'), by('가전수출')], '컬러수출(가전) 계', '내수+수출', 'sub gs'))
      + row(sumRows([by('수출건재'), by('가전내수'), by('가전수출')], '컬러수출 계', '건재+가전', 'sub'))
      + row(sumRows(R, '계', '', 'sum'));
    const HL = !!((O.last || {}).line && O.last.d);
    const at = O.stockAt ? `${md(O.stockAt.slice(0, 10))} ${O.stockAt.slice(11, 16)} 기준` : '';
    return card('cp-main', '그룹별 생산진도율', `실적 ${md(O.ym + '-01')}~${md(O.upto)} · 진도율 = 실적 ÷ 월차(조정) · 막대 세로선 = 경과 ${(ELP * 100).toFixed(0)}%, 그보다 5%p 낮으면 빨강`,
      `<div class="scroll"><table class="cp-x"><colgroup><col class="c-dom"><col class="c-nm"><col span="5"><col class="c-pr"><col>${HL ? '<col span="5" class="c-dl">' : ''}<col span="4"></colgroup><thead>`
      + `<tr class="cpg"><th rowspan="2" class="dom">향선</th><th rowspan="2">그룹</th><th colspan="7" class="cph cpg1">생산</th>${HL ? `<th colspan="5" class="cph cpg3 s3">일일 실적 <small>${md(O.last.d)} 하루</small></th>` : ''}<th colspan="4" class="cph cpg2 s2">소재 재고 <small>${at}</small></th></tr>`
      + `<tr><th>월차</th><th>월차(조정)</th><th>실적 <small>~${md(O.upto)}</small></th><th>월차比</th><th>조정比</th><th>진도율 <small>경과 ${(ELP * 100).toFixed(0)}%</small></th><th>경과일比 <small>%p</small></th>${HL ? LN4.map((l, i) => `<th class="${i === 0 ? 's3' : ''}">${l}</th>`).join('') + '<th>계</th>' : ''}`
      + `<th class="s2">재고</th><th>매치 완료 <small>주문 정해짐</small></th><th>미매치 <small>가능중량</small></th><th>장기 <small>90일 이상</small></th></tr></thead><tbody>${body}</tbody></table></div>`
      + `<p class="small">컬러수출그룹 = 담당자로 건재 · 가전 구분, 주문외 = 등급 1 아닌 제품(재처리 · 등급 6 · 7 제외). 소재 재고 = 소재재고List(CC) 가용소재(사용가능 · 작업지시대기 · 가공대기 · 가공대상) + 가공대상(도금 자가재 ${n0(O.stockProc)}t), 재고 = 매치 완료(소재 매치 · 작업지시로 쓸 주문이 정해진 코일) + 미매치(새 주문에 쓸 수 있는 코일)${O.stockUnk > 0.5 ? ` · 담당자 미지정 ${n0(O.stockUnk)}t 제외` : ''}</p>`);
  }
  function lineCard() {
    const R = O.rows, LN = ['1CCL', '2CCL', '3CCL', '4CCL'], T = LN.map((l) => R.reduce((q, r) => q + (r.line[l] || 0), 0));
    const tr = (r) => `<tr><td class="nm">${esc(r.nm)}${r.dom && r.k !== '주문외' ? ` <small>${esc(r.dom)}</small>` : ''}</td>${LN.map((l) => `<td class="${r.line[l] > 0.05 ? '' : 'z'}">${n0(r.line[l])}</td>`).join('')}<td class="b">${n0(r.act)}</td></tr>`;
    return card('cp-line', '라인별 실적', `${md(O.ym + '-01')}~${md(O.upto)}`,
      `<div class="scroll"><table class="cp-x cp-d"><thead><tr><th>그룹</th>${LN.map((l) => `<th>${l}</th>`).join('')}<th>계</th></tr></thead><tbody>${R.map(tr).join('')}<tr class="sum"><td>계</td>${T.map((v) => `<td>${n0(v)}</td>`).join('')}<td>${n0(T.reduce((a, b) => a + b, 0))}</td></tr></tbody></table></div>`);
  }
  function dayCard() {
    const R = O.rows, D = O.days || [], dw = (d) => '일월화수목금토'[new Date(d + 'T00:00:00').getDay()];
    const tot = D.map((_, i) => R.reduce((q, r) => q + ((O.daily[r.k] || [])[i] || 0), 0));
    const tr = (r) => `<tr><td class="nm">${esc(r.nm)}${r.dom && r.k !== '주문외' ? ` <small>${esc(r.dom)}</small>` : ''}</td>${(O.daily[r.k] || []).map((v) => `<td class="${v > 0.05 ? '' : 'z'}">${v > 0.05 ? n0(v) : '-'}</td>`).join('')}</tr>`;
    return card('cp-day', '일별 실적', '그룹 × 생산일',
      `<div class="scroll"><table class="cp-x cp-d"><thead><tr><th>그룹</th>${D.map((d) => `<th class="${/[토일]/.test(dw(d)) ? 'we' : ''}${d === O.upto ? ' ld' : ''}">${+d.slice(8)}<br><small>${dw(d)}</small></th>`).join('')}</tr></thead><tbody>${R.map(tr).join('')}<tr class="sum"><td>계</td>${tot.map((v) => `<td>${n0(v)}</td>`).join('')}</tr></tbody></table></div>`);
  }
  function kpis() {
    const S = (k) => O.rows.reduce((q, r) => q + (+r[k] || 0), 0), act = S('act'), plan = O.plans.adj, r = rate(act, plan);
    const k = (l, v, u, b, tone) => `<div class="kpi${tone ? ' tone-' + tone : ''}"><div class="l">${l}</div><div class="v">${v}<small>${u}</small></div><div class="b">${b}</div></div>`;
    return `<div class="kpis cp-k">${k('진도율', (r * 100).toFixed(1), '%', `경과 ${(ELP * 100).toFixed(0)}%(${+O.upto.slice(8)}일 / ${new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate()}일) 대비 ${((r - ELP) * 100 >= 0 ? '+' : '') + ((r - ELP) * 100).toFixed(1)}%p`, r < ELP - 0.05 ? 'bad' : '')}`
      + k('실적', n0(act), 't', `${md(O.ym + '-01')}~${md(O.upto)} · 주문외 포함`)
      + k('월차(조정) 계획', n0(plan), 't', `${md(O.ym + '-01').split('/')[0]}월 그룹 합계`)
      + k('남은 생산', n0(plan - act), 't', `월차(조정) 기준 · 남은 날 하루 ${n0((plan - act) / Math.max(1, new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate() - +O.upto.slice(8)))}t`) + '</div>';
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
