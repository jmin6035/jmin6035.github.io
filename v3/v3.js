/* 가동포털 3판 공통 틀(v3/v3.css 와 짝) — 메뉴 · 위 띠 · 막대 · 숫자 형식
   화면 파일 순서: <base href="../"> → ui/shell.js(UI: 기준일 · 생산 진도 계산) → engine/crypto.js → ui/ct.js(암호 · 복호화 CT.boot) → v3/v3.js → 화면 js
   V3.frame({ page, title }) : 틀을 그리고 { top, body } 반환. body 의 id = 'ct-main'(CT.boot 가 그 안에 그림)
   V3.top(html) · V3.seg(이름들, 켠 번호, 키) · V3.tabs(…) · V3.bar(opt) · V3.n0 · V3.sg · V3.pc */
(function () {
  'use strict';
  /* ui/shell.js 는 기준일(UI.today · UI.basis) · 진도 계산(UI.prodMon · UI.grpMon)을 위해 싣는다. 옛 양식(ui/v2.css · ui/v3.css)은 이 틀과 겹치므로 뗀다 */
  document.documentElement.classList.remove('v2', 'v2-one');
  document.querySelectorAll('link[href*="ui/v2.css"], link[href*="ui/v3.css"]').forEach((l) => l.remove());

  const MENU = [
    ['plan', '01', '계획', 'gyehoek.html'],
    ['hy', '02', '현황', 'v3/hy.html'],
    ['wk', '03', '편성', 'wk.html'],
    ['mat', '04', '소재·재고', 'matcal.html'],
    ['act', '05', '실적', 'plating_actual.html'],
  ];
  const ADMIN = ['admin', '관리', 'rules.html'];
  const NF = new Intl.NumberFormat('ko-KR');
  const n0 = (v) => (v == null || isNaN(v) ? '–' : NF.format(Math.round(v)).replace(/^-/, '−'));
  const sg = (x) => (x > 0 ? '+' : x < 0 ? '−' : '±') + NF.format(Math.abs(Math.round(x)));
  const pc = (a, b) => (a != null && b ? Math.round(a / b * 100) : null);
  const W = (x) => `${Math.max(0, Math.min(100, +x || 0)).toFixed(1)}%`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function frame(o) {
    const nav = MENU.map(([k, no, nm, u]) => `<a class="mn${k === o.page ? ' on' : ''}" href="${u}"${k === o.page ? ' aria-current="page"' : ''}><b>${no}</b>${nm}</a>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `<div class="app"><nav class="rail" aria-label="메뉴"><a class="br" href="index.html">가동포털<small>도금 · 컬러</small></a>${nav}
<div class="sp"></div><div class="ad"><a class="mn${o.page === ADMIN[0] ? ' on' : ''}" href="${ADMIN[2]}">${ADMIN[1]}</a></div><div class="at" id="v3-at"></div></nav>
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

  window.V3 = { frame, top, seg, tabs, on, bar, lgd, n0, sg, pc, W, esc, MENU };
})();
