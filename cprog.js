/* 컬러 진도율: published/color_progress.enc.json (계산 저장소 tools/color_progress.py --site, 2시간 갱신)
   12/14 사용자 '컬러진도율 엑셀 요약 화면을 가동포털에 — 부서 구분을 잘해야'. 엑셀 '그룹별 생산진도율' 시트와 같은 줄 순서 · 같은 식(실적 ~어제, 재처리 · 등급 6 · 7 제외, 등급 1 아님 = 주문외).
   컬러수출그룹은 담당자로 컬러수출(건재) · 컬러수출(가전) 구분(화면에 이름은 싣지 않음). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));   // 12/22 사용자 '사사오입하지 말고 250.380 이면 250.4': 톤은 소수 한 자리(계획은 정수 그대로)
  const sg = (v) => (v == null || isNaN(v) ? '-' : (v > 0.05 ? '+' : '') + n1(v));
  const md = (s) => { const p = String(s || '').slice(5, 10).split('-'); return p.length > 1 ? `${+p[0]}/${+p[1]}` : '-'; };
  const card = (id, title, sm, body) => `<section class="card" id="${id}"><h2>${esc(title)} ${sm ? `<small>${sm}</small>` : ''}<span class="unit">단위: 톤</span></h2>${body}</section>`;
  let O = null, ELP = 0, PK = 'adj', PL = '월차(조정)', UP = null;   // 1/1 지휘 방 '1월로 전면개편': 월차(조정)가 없는 달(1월 — 컬러진도율 엑셀 미수신)은 판생(가동계획)을 계획으로 · 실적이 아직 없는 달 첫날은 UP = null

  const rate = (a, p) => (p > 0 ? a / p : null);
  // 12/15 사용자 '월차(조정) 하나만 · 표 서식 디벨롭': 진도율 = 막대 + 숫자 한 칸, 막대 세로선 = 경과율
  const pcell = (a, p) => { const r = rate(a, p); if (r == null) return '<td class="pr">-</td>';
    const lo = r < ELP - 0.05, w = Math.min(100, r * 100);
    return `<td class="pr"><div class="cp-pr"><div class="cp-bar" title="세로선 = 경과 ${(ELP * 100).toFixed(0)}%"><i class="${lo ? 'lo' : ''}" style="width:${w}%"></i><b style="left:${Math.min(100, ELP * 100)}%"></b></div><span class="${lo ? 'lo' : ''}">${(r * 100).toFixed(1)}%</span></div></td>`; };
  const gap = (v) => (v == null || isNaN(v) ? '-' : v < -0.05 ? `<span class="neg">△${n1(-v)}</span>` : v > 0.05 ? `+${n1(v)}` : '0');

  function sumRows(L, nm, dom, cls) {
    const S = (k) => L.reduce((q, r) => q + (+r[k] || 0), 0), st = [0, 1, 2].map((i) => L.reduce((q, r) => q + (+(r.stock || [])[i] || 0), 0));
    return { nm, dom, cls, plan: S('plan'), adj: S('adj'), pan: S('pan'), act: S('act'), stock: st, ks: L.flatMap((r) => r.ks || [r.k]) };
  }
  const LN4 = ['1CCL', '2CCL', '3CCL', '4CCL'];
  function row(r, domCell) {
    const st = r.stock || [0, 0, 0], has = st[0] > 0.5;
    return `<tr class="${r.cls || ''}">${domCell == null ? `<td class="dom">${esc(r.dom || '')}</td>` : domCell}<td class="nm">${esc(r.nm)}</td>`
      + `<td class="s1">${(PK === 'pan' ? n1 : n0)(r[PK])}</td><td class="act">${n1(r.act)}</td><td>${r[PK] == null ? '-' : gap(r.act - (r[PK] || 0))}</td>${pcell(r.act, r[PK])}`
      + `<td class="s2 b">${has ? n1(st[0]) : '-'}</td><td class="mu">${has ? n1(st[0] - st[1]) : '-'}</td><td class="fr">${has ? n1(st[1]) : '-'}</td><td class="mu">${has ? n1(st[2]) : '-'}</td></tr>`;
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
    if (by('미분류')) body += row({ ...by('미분류'), dom: '', plan: null, adj: null, pan: null, stock: [0, 0, 0] });
    body += row(sumRows([by('가전내수'), by('가전수출')], '컬러수출(가전) 계', '내수+수출', 'sub gs'))
      + row(sumRows([by('수출건재'), by('가전내수'), by('가전수출')], '컬러수출 계', '건재+가전', 'sub'))
      + row(sumRows(R, '계', '', 'sum'));
    const at = O.stockAt ? `${md(O.stockAt.slice(0, 10))} ${O.stockAt.slice(11, 16)} 기준` : '';
    return card('cp-main', '그룹별 생산진도율', `실적 ${UP ? md(O.ym + '-01') + '~' + md(UP) : '아직 없음'} · 계획 = ${PL} · 막대 세로선 = 경과 ${(ELP * 100).toFixed(0)}%, 그보다 5%p 낮으면 빨강`,
      `<div class="scroll"><table class="cp-x"><colgroup><col class="c-dom"><col class="c-nm"><col span="3"><col class="c-pr"><col span="4"></colgroup><thead>`
      + `<tr class="cpg"><th rowspan="2" class="dom">향선</th><th rowspan="2">그룹</th><th colspan="4" class="cph cpg1">생산</th><th colspan="4" class="cph cpg2 s2">소재 재고 <small>${at}</small></th></tr>`
      + `<tr><th>${PL} 계획</th><th>실적 <small>${UP ? '~' + md(UP) : '아직 없음'}</small></th><th>계획 대비</th><th>진도율 <small>경과 ${(ELP * 100).toFixed(0)}%</small></th>`
      + `<th class="s2">재고</th><th>매치 완료 <small>주문 정해짐</small></th><th>미매치 <small>가능중량</small></th><th>장기 <small>90일 이상</small></th></tr></thead><tbody>${body}</tbody></table></div>`
      + `<p class="small">컬러수출그룹 = 담당자로 건재 · 가전 구분, 1급외 = 등급 1 아닌 제품(재처리 · 등급 6 · 7 제외). 소재 재고 = 소재재고List(CC) 가용소재(사용가능 · 작업지시대기 · 가공대기 · 가공대상) + 가공대상(도금 자가재 ${n1(O.stockProc)}t), 재고 = 매치 완료(소재 매치 · 작업지시로 쓸 주문이 정해진 코일) + 미매치(새 주문에 쓸 수 있는 코일)${O.stockUnk > 0.5 ? ` · 담당자 미지정 ${n1(O.stockUnk)}t 제외` : ''}</p>`);
  }
  // 12/22 사용자 '라인별실적 · 일별실적을 하나의 표로 — 라인 - 그룹별로 해서 날짜별로': 줄 = 라인 → 그룹(그 라인에서 만든 그룹만) + 라인 계, 칸 = 날짜 + 계
  function lineDayCard() {
    const R = O.rows, D = O.days || [], LD = O.lineDaily || {}, dw = (d) => '일월화수목금토'[new Date(d + 'T00:00:00').getDay()];
    const cell = (v, c) => `<td class="${c || ''}${v > 0.05 ? '' : ' z'}">${v > 0.05 ? n1(v) : '-'}</td>`, sum = (a) => a.reduce((x, y) => x + y, 0);
    let body = ''; const tot = D.map(() => 0);
    LN4.forEach((l) => { const G = R.filter((r) => sum((LD[l] || {})[r.k] || []) > 0.05), lt = D.map((_, i) => R.reduce((q, r) => q + (((LD[l] || {})[r.k] || [])[i] || 0), 0));
      lt.forEach((v, i) => { tot[i] += v; });
      G.forEach((r, gi) => { const a = LD[l][r.k]; body += `<tr class="${gi === 0 ? 'gs' : ''}">${gi === 0 ? `<td class="ln" rowspan="${G.length + 1}">${l}</td>` : ''}<td class="nm">${esc(r.nm)}${r.dom && r.k !== '주문외' ? ` <small>${esc(r.dom)}</small>` : ''}</td>${a.map((v) => cell(v)).join('')}${cell(sum(a), 'b tt')}</tr>`; });
      body += `<tr class="sub${G.length ? '' : ' gs'}">${G.length ? '' : `<td class="ln">${l}</td>`}<td class="nm">${l} 계</td>${lt.map((v) => cell(v)).join('')}${cell(sum(lt), 'b tt')}</tr>`; });
    body += `<tr class="sum"><td colspan="2">계</td>${tot.map((v) => `<td>${n1(v)}</td>`).join('')}<td class="tt">${n1(sum(tot))}</td></tr>`;
    return card('cp-ld', '라인별 · 일별 실적', `라인 → 그룹 × 생산일 · ${UP ? md(O.ym + '-01') + '~' + md(UP) : '실적 아직 없음'}`,
      `<div class="scroll"><table class="cp-x cp-d cp-ld"><thead><tr><th>라인</th><th>그룹</th>${D.map((d) => `<th class="${/[토일]/.test(dw(d)) ? 'we' : ''}">${+d.slice(8)}<br><small>${dw(d)}</small></th>`).join('')}<th>계</th></tr></thead><tbody>${body}</tbody></table></div>`);
  }
  function kpis() {
    const S = (k) => O.rows.reduce((q, r) => q + (+r[k] || 0), 0), act = S('act'), plan = O.plans[PK], r = rate(act, plan) || 0;
    const k = (l, v, u, b, tone) => `<div class="kpi${tone ? ' tone-' + tone : ''}"><div class="l">${l}</div><div class="v">${v}<small>${u}</small></div><div class="b">${b}</div></div>`;
    return `<div class="kpis cp-k">${k('진도율', (r * 100).toFixed(1), '%', `경과 ${(ELP * 100).toFixed(0)}%(${UP ? +UP.slice(8) : 0}일 / ${new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate()}일) 대비 ${((r - ELP) * 100 >= 0 ? '+' : '') + ((r - ELP) * 100).toFixed(1)}%p`, r < ELP - 0.05 ? 'bad' : '')}`
      + k('실적', n1(act), 't', `${UP ? md(O.ym + '-01') + '~' + md(UP) : '아직 없음'} · 1급외 포함`)
      + k(`${PL} 계획`, (PK === 'pan' ? n1 : n0)(plan), 't', `${md(O.ym + '-01').split('/')[0]}월 그룹 합계`)
      + k('남은 생산', n1(Math.max(0, plan - act)), 't', plan - act < 0 ? `${PL} 대비 초과 ${n1(act - plan)}t` : `${PL} 기준 · 남은 날 하루 ${n1((plan - act) / Math.max(1, new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate() - (UP ? +UP.slice(8) : 0)))}t`) + '</div>';
  }
  function render() {
    const dim = new Date(+O.ym.slice(0, 4), +O.ym.slice(5), 0).getDate();
    PK = O.plans && O.plans.adj ? 'adj' : 'pan'; PL = PK === 'adj' ? '월차(조정)' : '판생(가동계획)'; UP = O.upto && O.upto >= O.ym + '-01' ? O.upto : null;
    ELP = (UP ? +UP.slice(8) : 0) / dim;
    $('ca-meta').innerHTML = `실적 <b>${UP ? '~' + md(UP) : '아직 없음'}</b> MES 컬러 생산 · 계산 ${esc(String(O.built || '').replace('T', ' '))} · 계획 = ${PK === 'adj' ? '컬러진도율 엑셀 값' : esc(O.src || '가동계획 파일')}`;
    O.rows.forEach((r) => { if (r.k === '주문외') r.nm = '1급외'; });   // 12/22 사용자 '1급외로 넣어'
    $('ca-main').innerHTML = kpis() + mainCard() + lineDayCard();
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
