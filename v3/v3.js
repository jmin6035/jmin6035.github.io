/* 가동포털 3판 공통 틀(v3/v3.css 와 짝) — 메뉴 · 위 띠 · 막대 · 숫자 형식
   화면 파일 순서: <base href="../"> → ui/shell.js(UI: 기준일 · 생산 진도 계산) → engine/crypto.js → ui/ct.js(암호 · 복호화 CT.boot) → v3/v3.js → 화면 js
   V3.frame({ page, title }) : 틀을 그리고 { top, body } 반환. body 의 id = 'ct-main'(CT.boot 가 그 안에 그림)
   V3.top(html) · V3.seg(이름들, 켠 번호, 키) · V3.tabs(…) · V3.bar(opt) · V3.n0 · V3.sg · V3.pc */
(function () {
  'use strict';
  /* ui/shell.js 는 기준일(UI.today · UI.basis) · 진도 계산(UI.prodMon · UI.grpMon)을 위해 싣는다. 옛 양식(ui/v2.css · ui/v3.css)은 이 틀과 겹치므로 뗀다 */
  document.documentElement.classList.remove('v2', 'v2-one');
  /* 12/15 사용자 '각 대표 탭에 니가 만든 거 넣어라': 포털 대표 탭(ui/v3emb.js) 안에 들어가면 왼쪽 메뉴 없이 내용만, 링크는 포털 창에서 열림 */
  const EMB = window.self !== window.top || /[?&]embed=1\b/.test(location.search);
  /* 12/15 사용자 '대표 탭에 마우스 올리면 옆에 세부 탭이 눌러져야 하는데 사라진다': 새 화면 주소(v3/…)를 바로 열면 따로 만든 틀(왼쪽 메뉴 · 마우스 올림 목록)이 떴음
     → 바로 열면 포털 대표 탭으로 보냄(포털 왼쪽 메뉴 · 세부 탭이 그대로 눌리는 곳) */
  if (!EMB) {
    const TO = { 'hy.html': 'hy.html', 'plan.html': 'gyehoek.html', 'sales.html': 'gyehoek.html', 'mat.html': 'cbstock.html', 'procure.html': 'cbstock.html', 'stock.html': 'cbstock.html', 'act.html': 'plating_actual.html', 'admin.html': 'rules.html' };
    const f = location.pathname.split('/').pop();
    if (TO[f]) { location.replace('../' + TO[f] + (TO[f] === 'gyehoek.html' ? '' : '?new')); return; }
  }
  if (EMB) { document.documentElement.classList.add('emb'); const bs = document.querySelector('base'); if (bs) bs.target = '_top'; }
  document.querySelectorAll('link[href*="ui/v2.css"], link[href*="ui/v3.css"]').forEach((l) => l.remove());

  const MENU = [
    ['plan', '01', '계획', 'v3/plan.html'],
    ['hy', '02', '현황', 'v3/hy.html'],
    ['wk', '03', '편성', 'wk.html'],
    ['mat', '04', '소재·재고', 'v3/mat.html'],
    ['act', '05', '실적', 'v3/act.html'],
  ];
  const ADMIN = ['admin', '관리', 'v3/admin.html'];
  /* 12/15 사용자 '새 화면은 각 탭의 대표 화면 — 다른 화면 다 지우면 안 된다': 메뉴에 올리면(누르면 대표 화면) 그 탭의 세부 화면 전체(ui/shell.js 메뉴와 같은 목록)가 펼쳐짐 */
  const SUB = {
    plan: [['일별 가동계획', 'gyehoek.html'], ['그룹별 가동계획', 'grp_plan.html'], ['세부판매계획', 'sale.html'], ['소재', 'gyehoek.html#mat'], ['라인 부하', 'ct_plan.html#load']],
    hy: [['현황(옛 화면)', 'hy.html'], ['그룹별', 'suju.html#dash'], ['제품 재고/출하', 'integrated.html']],
    wk: [['주간 관제', 'wk.html'], ['주간 편성', 'pyeonseong.html'], ['생산 대상재 편성', 'seq_chg.html'], ['작업 순서', 'week_seq.html'], ['작업 순서 조회', 'seq_view.html'], ['미편성 넣기', 'ct_plan.html?ins#cg']],
    mat: [['부족·발주', 'matcal.html'], ['발주', 'procure.html'], ['계획재', 'planstock.html'], ['컬러건재 재고', 'cbstock.html'], ['제품 재고/출하', 'integrated.html']],
    act: [['도금 실적', 'plating_actual.html'], ['컬러 실적', 'color_actual.html'], ['가동·휴지', 'ct_prod.html#run']],
    admin: [['계획 규칙', 'rules.html'], ['계획 계산', 'plan_calc.html'], ['조건 분석', 'analysis.html'], ['도금 다시 계산', 'rolling.html'], ['컬러 다시 계산', 'color_calc.html'], ['컬러 가동 현황', 'color_status.html'],
      ['리드타임 기준', 'leadtime.html'], ['자료 상태', 'health.html'], ['결정 기록', 'decisions.html'], ['업무 캘린더', 'cg_tasks.html'], ['문서', 'docs.html'], ['주간 보고', 'report.html'], ['월 실적 마감', 'suju.html#close'], ['이슈 현황', 'ct_issue.html#now']],
  };
  const fly = (k, nm) => (SUB[k] ? `<div class="fly" role="menu"><b>${nm} 세부 화면</b>${SUB[k].map(([t, u]) => `<a role="menuitem" href="${u}">${t}</a>`).join('')}</div>` : '');
  const NF = new Intl.NumberFormat('ko-KR');
  const n0 = (v) => (v == null || isNaN(v) ? '–' : NF.format(Math.round(v)).replace(/^-/, '−'));
  const sg = (x) => (x > 0 ? '+' : x < 0 ? '−' : '±') + NF.format(Math.abs(Math.round(x)));
  const pc = (a, b) => (a != null && b ? Math.round(a / b * 100) : null);
  const W = (x) => `${Math.max(0, Math.min(100, +x || 0)).toFixed(1)}%`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function frame(o) {
    const nav = MENU.map(([k, no, nm, u]) => `<div class="grp"><a class="mn${k === o.page ? ' on' : ''}" href="${u}"${k === o.page ? ' aria-current="page"' : ''}><b>${no}</b>${nm}</a>${fly(k, nm)}</div>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `<div class="app"><nav class="rail" aria-label="메뉴"><a class="br" href="index.html">가동포털<small>도금 · 컬러</small></a>${nav}
<div class="sp"></div><div class="ad grp"><a class="mn${o.page === ADMIN[0] ? ' on' : ''}" href="${ADMIN[2]}">${ADMIN[1]}</a>${fly('admin', ADMIN[1])}</div><div class="at" id="v3-at"></div></nav>
<div class="main"><header class="top" id="v3-top"><h1>${esc(o.title || '')}</h1></header><div class="body" id="ct-main"></div></div></div>`);
    stamp();
    return { top: document.getElementById('v3-top'), body: document.getElementById('ct-main') };
  }
  /* 메뉴 아래 시각 = 모든 화면 공통 기준(UI.basis: 실적 = 마지막 생산 실적일, 자료 = 사내 PC 마지막 실행 시각) */
  async function stamp() {
    const el = document.getElementById('v3-at'); if (!el || !window.UI || !UI.statusP) return;
    try { await UI.statusP; } catch (e) { /* 무시 */ }
    const B = UI.basis && UI.basis(); if (!B) return;
    const md = (s) => `${+String(s).slice(5, 7)}/${+String(s).slice(8, 10)}`;
    el.innerHTML = `실적 ${md(B.act)} <br>자료 ${esc(String(B.at).split(' ')[1] || B.at)}`;
    el.title = `자료 ${B.at}`;
  }
  const top = (html) => { const t = document.getElementById('v3-top'); if (t) t.innerHTML = html; };
  // 전환 단추: key = 누르면 V3.on(key, 번호) 로 알림
  const seg = (names, on, key, cls = 'seg') => `<div class="${cls}" role="group">${names.map((n, i) => `<button type="button" data-k="${key}" data-i="${i}" class="${i === on ? 'on' : ''}" aria-pressed="${i === on}">${esc(n)}</button>`).join('')}</div>`;
  const tabs = (names, on, key) => seg(names, on, key, 'tabs');
  const subs = {};
  const on = (key, fn) => { subs[key] = fn; };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button[data-k]'); if (b && subs[b.dataset.k]) subs[b.dataset.k](+b.dataset.i); });

  /* 움직임(숫자 이어 바뀜 · 막대 · 그래프 · 단추 배경 미끄러짐)은 사이트 공통 ui/motion.js(ui/shell.js 가 붙임) */

  /* 막대 하나: opt = { p:'dg'|'cc', size:''|'sm'|'md', fill:%, ext:% (옅은 예상), over:[시작%, 끝%](빨강), red:true(칸 전체 빨강),
     tk:%(점선 = 오늘까지 목표), pl:%|[%…](실선 = 계획 · 상한 · 기준), dm:%(◇ 월말), o:%(○ 월초), cls } — 값은 모두 막대 폭 대비 % */
  function bar(o) {
    const pls = o.pl == null ? [] : [].concat(o.pl);
    const fr = o.over ? `border-radius:8px 0 0 8px;` : '';
    return `<div class="bar ${o.p}${o.size ? ' ' + o.size : ''}${o.cls ? ' ' + o.cls : ''}">`
      + (o.ext != null ? `<i class="e" style="width:${W(o.ext)}"></i>` : '')
      + (o.fill != null ? `<i class="${o.red ? 'x' : 'f'}" style="width:${W(o.fill)};${fr}"></i>` : '')
      + (o.over ? `<i class="x" style="left:${W(o.over[0])};width:${W(o.over[1] - o.over[0])};border-radius:0 8px 8px 0"></i>` : '')
      + (o.tk != null ? `<span class="tk" style="left:${W(o.tk)}"></span>` : '')
      + pls.map((x) => `<span class="pl" style="left:${W(x)}"></span>`).join('')
      + (o.dm != null ? `<span class="dm" style="left:${W(o.dm)}"></span>` : '')
      + (o.o != null ? `<span class="o" style="left:${W(o.o)}"></span>` : '')
      + '</div>';
  }
  const lgd = (items) => `<div class="lgd">${items.map(([k, t, st]) => `<span><i class="k-${k}"${st ? ` style="${st}"` : ''}></i>${t}</span>`).join('')}</div>`;

  /* 12/19 '확인할 것' 띠(첫 화면 가동 관제와 같은 양식): 규칙에 걸린 것만 — [급(1 빨강 · 2 주황 · 3 노랑), 이름, 실적 / 기준, 차이, 갈 곳(#id 면 이 화면 안 · 아니면 주소), 갈 곳 이름] */
  const chk = (C) => (C.length ? `<div class="chk"><b class="chk-h">확인할 것 ${C.length}</b><div class="chk-cs">${C.map(([lv, t, d1, d2, go, gl]) => `<a class="ck l${lv}" href="${go && go[0] === '#' ? 'javascript:void 0' : go || 'javascript:void 0'}"${go && go[0] === '#' ? ` data-go="${go.slice(1)}"` : ''}><span class="t">${t}</span><span class="d1">${d1}</span><span class="rw"><b>${d2}</b>${gl ? `<span class="go">${gl} →</span>` : ''}</span></a>`).join('')}</div></div>` : '');
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-go]'); if (!a) return; e.preventDefault(); const t = document.getElementById(a.dataset.go); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  window.V3 = { frame, top, seg, tabs, on, bar, lgd, chk, n0, sg, pc, W, esc, MENU };
})();
