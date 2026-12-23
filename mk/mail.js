/* 대상재 선정 요청 메일 초안(12/22 사용자 '사이트에서 바로 메일 초안' · 관리자만).
   12/23 사용자 '2 · 3번을 합쳐서 메인으로, 1번은 서브로, 사이트 사용법 설명도, 가로로 늘리자' → 폭 1200:
   인사 · 기한 · 사이트 → 1. 1주차 생산대상재(전 라인 합계 띠 + 라인별 표 나란히) → 2. 사이트 사용법(그림 5칸) → 참고. 그룹별 생산 진도율(도넛 + 표 나란히).
   아웃룩이 SVG 를 못 보여 줘서 그림은 PNG(imgs = cid:att0, cid:att1). cp = 컬러진도율 {upto, rows:[{k, adj, act}]}(관리자 자료에만 있음), w = 대상재 자료 */
(function () {
  'use strict';
  const LN = ['1CCL', '2CCL', '3CCL', '4CCL'], BL = '#1d4ed8', GR = '#00796b', INK = '#1b2130', RED = '#d42a1c', MU = '#5b6475', WD = 1200;
  const n = (v) => Math.round(v).toLocaleString('ko-KR'), esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FF = "font-family:'Malgun Gothic',sans-serif", sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  const G = (x) => (x === '수출건재' ? '컬러수출(건재)' : x.startsWith('수출가전') ? '컬러수출(가전)' : x === '신수요개발' ? '수요개발' : x);
  const tb = (rows, w, s, pad) => `<table border="1" cellspacing="0" cellpadding="${pad || 6}" width="${w || '100%'}" bordercolor="#d3d9e3" style="border-collapse:collapse;${FF};font-size:${s || 14}px;color:${INK}">${rows}</table>`;
  const tr = (cells, bg) => `<tr align="center"${bg ? ` bgcolor="${bg}"` : ''}>${cells}</tr>`, td = (t, a) => `<td align="center" valign="middle"${a ? ' ' + a : ''}>${t}</td>`, B = (t) => `<b>${t}</b>`, R = (t) => `<font color="${RED}">${t}</font>`;
  const side = (a, gap) => `<table border="0" cellspacing="0" cellpadding="0" width="${WD}"><tr valign="top">${a.map(([w, h], i) => `<td width="${w}" valign="top">${h}</td>${i < a.length - 1 ? `<td width="${gap}">&nbsp;</td>` : ''}`).join('')}</tr></table>`;
  function cv(w, h) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w * 2; c.height = h * 2; x.scale(2, 2); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle';
    const o = { x, url: () => c.toDataURL('image/png'),
      box: (X, Y, W, H, r, f, st) => { x.beginPath(); x.roundRect(X, Y, W, H, r); if (f) { x.fillStyle = f; x.fill(); } if (st) { x.strokeStyle = st; x.lineWidth = 1.5; x.stroke(); } },
      txt: (t, X, Y, s, w8, c8, al) => { x.font = `${w8 || 400} ${s}px 'Pretendard Variable','Malgun Gothic',sans-serif`; x.fillStyle = c8 || INK; x.textAlign = al || 'left'; x.fillText(t, X, Y); },
      ring: (X, Y, r, lw, v, col) => { const A = -Math.PI / 2; x.lineWidth = lw; x.strokeStyle = '#dfe4ec'; x.beginPath(); x.arc(X, Y, r, 0, 7); x.stroke(); if (v > 0) { x.strokeStyle = col; x.beginPath(); x.arc(X, Y, r, A, A + Math.min(1, v) * 2 * Math.PI); x.stroke(); } } }; return o; }
  // 사용법 그림: 실제 화면을 줄여 그린 다섯 칸(주문 · 고객사 이름 없이)
  function steps() {
    const c = cv(WD, 150), W = 228, X = (i) => i * 243, { x, box, txt, ring } = c, ck = (a, b, on) => { box(a, b, 15, 15, 4, on ? BL : '#fff', on ? BL : '#aeb7c5'); if (on) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(a + 3.5, b + 7.5); x.lineTo(a + 6.5, b + 10.5); x.lineTo(a + 11.5, b + 4.5); x.stroke(); } };
    for (let i = 0; i < 5; i++) { box(X(i), 0, W, 150, 14, '#eef1f6'); if (i < 4) txt('›', X(i) + W + 7.5, 74, 22, 700, '#8a92a1', 'center'); }
    let a = X(0); box(a + 34, 14, 160, 122, 10, '#fff'); txt('이름', a + 48, 31, 11, 400, MU); box(a + 48, 40, 132, 22, 5, '#f3f5f9'); txt('홍길동', a + 56, 52, 12, 600); txt('암호', a + 48, 73, 11, 400, MU); box(a + 48, 81, 132, 22, 5, '#f3f5f9'); txt('••••••', a + 56, 93, 12, 600); box(a + 48, 109, 132, 21, 5, BL); txt('들어가기', a + 114, 120, 11.5, 700, '#fff', 'center');
    a = X(1); box(a + 14, 20, 200, 34, 9, '#dfe4ec'); box(a + 66, 23, 49, 28, 7, '#fff'); ['1CCL', '2CCL', '3CCL', '4CCL'].forEach((t, i) => txt(t, a + 41 + i * 49.5, 38, 12, 700, i === 1 ? INK : MU, 'center')); [0, 1, 2].forEach((i) => { box(a + 14 + i * 68, 68, 64, 64, 9, '#fff', i ? '' : BL); ring(a + 46 + i * 68, 92, 14, 5, i ? 0 : 0.4, GR); txt(`${i + 1}주차`, a + 46 + i * 68, 120, 11, 700, INK, 'center'); });
    a = X(2); [0, 1, 2, 3].forEach((i) => { const on = i === 1 || i === 2; box(a + 14, 18 + i * 29, 200, 26, 6, on ? '#dbe5ff' : '#fff'); ck(a + 22, 23.5 + i * 29, on); box(a + 50, 27 + i * 29, 84, 8, 4, on ? '#8fabf2' : '#d5dae3'); txt(['20', '35', '15', '50'][i], a + 202, 31.5 + i * 29, 12, 700, INK, 'right'); });
    a = X(3); box(a + 114 - 42, 14, 84, 62, 10, '#fff', BL); ring(a + 114, 36, 14, 5, 0.65, GR); txt('1주차', a + 114, 64, 11, 700, INK, 'center'); x.strokeStyle = BL; x.lineWidth = 2; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(a + 58, 100); x.quadraticCurveTo(a + 62, 74, a + 84, 58); x.stroke(); x.setLineDash([]); box(a + 14, 100, 200, 36, 10, INK); txt('체크 2건', a + 26, 118, 12, 600, '#fff'); box(a + 98, 105, 108, 26, 7, BL); txt('1주차에 넣기', a + 152, 118, 12, 700, '#fff', 'center');
    a = X(4); box(a + 14, 28, 200, 40, 10, '#fff'); txt('저장 안 한 변경 2건', a + 26, 48, 12, 500, RED); box(a + 156, 34, 50, 28, 7, BL); txt('저장', a + 181, 48, 12, 700, '#fff', 'center'); box(a + 14, 82, 200, 40, 10, '#fff'); txt('마지막 저장 12/23 09:10', a + 26, 102, 12, 500, MU); txt('✓', a + 194, 102, 15, 700, '#0a7d70', 'center');
    return c.url();
  }
  function donuts(L, el) {                                              // 전체 크게 + 그룹 넷(560×232)
    const c = cv(560, 232), { x, box, txt, ring } = c, an = -Math.PI / 2 + el * 2 * Math.PI, one = (d, X, Y, r, lw, fs) => { const v = d.p > 0 ? d.a / d.p : 0; ring(X, Y, r, lw, v, d.c); x.strokeStyle = INK; x.lineWidth = 2; x.beginPath(); x.moveTo(X + (r - lw) * Math.cos(an), Y + (r - lw) * Math.sin(an)); x.lineTo(X + (r + lw * 0.8) * Math.cos(an), Y + (r + lw * 0.8) * Math.sin(an)); x.stroke(); txt(Math.round(v * 100) + '%', X, Y + 1, fs, 700, v < el - 0.05 ? RED : INK, 'center'); };
    box(0, 0, 168, 232, 14, '#f5f7fa'); one(L[0], 84, 98, 54, 16, 28); txt('전체', 84, 196, 16, 700, INK, 'center');
    L.slice(1).forEach((d, i) => { const X = 178 + (i % 2) * 194, Y = (i >> 1) * 121; box(X, Y, 188, 111, 14, '#f5f7fa'); one(d, X + 46, Y + 55, 30, 10, 16); txt(d.n.split('(')[0], X + 92, Y + (d.n.includes('(') ? 38 : 46), 13.5, 700); if (d.n.includes('(')) txt('(' + d.n.split('(')[1], X + 92, Y + 56, 13.5, 700); txt(d.s, X + 92, Y + (d.n.includes('(') ? 76 : 66), 12.5, 400, MU); });
    return c.url();
  }
  // 고칠 수 있는 문구 세 곳. {주차} · {기한} 은 만들 때 값으로 바뀜 → 저장한 문구를 다음 주에도 그대로 씀
  const li = (h, t) => `<td width="243" valign="top" align="left" style="padding:0 6px 0 4px;word-break:keep-all"><b>${h}</b><br><span style="font-size:13px;color:${MU}">${t}</span></td>`;
  const TXT = {
    intro: '<p style="margin:0 0 8px">안녕하십니까, 수주섹션입니다.</p><p style="margin:0">1주차({주차}) 컬러 생산대상재 선정을 요청드립니다. 아래 사이트에서 담당 주문의 생산 주차를 <b>{기한}까지</b> 입력해 주시기 바랍니다.</p>',
    use: `<table border="0" cellspacing="0" cellpadding="0" width="${WD}" style="${FF};font-size:14px;color:${INK}"><tr>${li('① 들어가기', '본인 이름과 암호를 넣으면 담당 주문만 먼저 나옵니다.')}${li('② 라인 · 주차 선택', '라인을 고르고 넣을 주차를 누릅니다. 가동계획 톤과 부족 톤이 보입니다.')}${li('③ 주문 체크', '생산할 주문 줄을 눌러 체크합니다. 요청량은 직접 고칠 수 있습니다.')}${li('④ 주차에 넣기', '[1주차에 넣기]를 누르거나 주문을 주차로 끌어다 놓습니다.')}${li('⑤ 저장', '[저장]을 눌러야 반영됩니다.<br>저장한 뒤에도 고칠 수 있습니다.')}</tr></table><p style="margin:10px 0 0;font-size:13px;color:${MU}">잘못 넣었을 때: 주문을 체크하고 [주차 해제]. 저장 전이면 [초기화], 방금 저장했으면 [저장 취소], 그 전에 저장한 것은 [조정 이력]에서 되돌리기. 마감된 주차는 바꿀 수 없습니다.</p>`,
    end: '<p>사이트 암호는 별도로 안내드리겠습니다.</p><p>감사합니다.</p>',
  };
  window.MKMail = function ({ cp, w, due, url, txt }) {
    const m = +cp.upto.slice(5, 7), d = +cp.upto.slice(8, 10), el = d / new Date(+cp.upto.slice(0, 4), m, 0).getDate();
    const K = Object.fromEntries(cp.rows.map((r) => [r.k, r])), P = (...k) => k.map((i) => K[i]).filter(Boolean);
    const wk = w.weeks[0].lab, X = (k) => `<div data-x="${k}">${((txt && txt[k]) || TXT[k]).split('{주차}').join(wk).split('{기한}').join(esc(due))}</div>`, H = (t, s, big) => `<p style="margin:${big ? 22 : 26}px 0 8px;font-size:${big ? 19 : 16}px"><b>${t}</b> &nbsp;<span style="font-size:13px;color:${MU}">${s}</span></p>`;
    // 1. 1주차 생산대상재 = 전 라인 합계 띠 + 라인별 표 나란히
    const T = w.targets.filter((t) => t.w[0] > 0.05).map((t) => ({ l: t.l, g: G(t.g), s: t.g.startsWith('수출가전') ? t.g.replace('수출가전', '').trim() : '', p: t.p, v: t.w[0] }));
    const gs = ['컬러건재', '컬러수출(건재)', '컬러수출(가전)', '수요개발'].filter((g) => T.some((t) => t.g === g)), S = (l, g) => sum(T.filter((t) => (!l || t.l === l) && (!g || t.g === g)), (t) => t.v), on = LN.filter((l) => S(l) > 0.05), pc = Math.floor(100 / (gs.length + 1));
    const t2 = tb(tr([td(B('전 라인 합계'), `width="${pc}%" bgcolor="#1b2130" style="color:#ffffff"`), ...gs.map((g) => td(B(g), `width="${pc}%"`))].join(''), '#eef1f6') + tr([td(`<span style="font-size:22px"><b>${n(S())}톤</b></span>`, 'bgcolor="#e9efff"'), ...gs.map((g) => td(`<span style="font-size:18px"><b>${n(S('', g))}</b></span>`))].join('')), WD);
    const lt = (l) => { const o3 = { 내수: 0, 창원: 1, 해외: 2 }, q = T.filter((t) => t.l === l).sort((a, b) => gs.indexOf(a.g) - gs.indexOf(b.g) || (o3[a.s] || 0) - (o3[b.s] || 0) || b.v - a.v), key = (t) => t.g + t.s;
      const hd = tr(td(`<font color="#ffffff" style="font-size:15px"><b>${l} &nbsp;${n(S(l))}톤</b></font>`, 'colspan="3"'), '#33405c'); if (!q.length) return tb(tr(td(`<font color="#ffffff" style="font-size:15px"><b>${l}</b></font>`), '#33405c') + tr(td(`<font color="${MU}">1주차 생산 없음</font>`, 'height="60"')), '100%', 13.5, 5);
      let h = hd + tr(['그룹', '품명', '톤'].map((x) => td(B(x))).join(''), '#eef1f6');
      q.forEach((t, i) => { const g = q.filter((x) => key(x) === key(t)); h += tr((!i || key(q[i - 1]) !== key(t) ? td(`<b>${t.g}${t.s ? ' ' + t.s : ''}</b><br>${n(sum(g, (x) => x.v))}톤`, `rowspan="${g.length}"`) : '') + td(esc(t.p)) + td(B(n(t.v)))); });
      return tb(h, '100%', 13.5, 5); };
    const gap = 14, no = LN.length - on.length, w0 = 150, w1 = Math.floor((WD - gap * 3 - no * w0) / Math.max(1, on.length)), t3 = side(LN.map((l) => [on.includes(l) ? w1 : w0, lt(l)]), gap);
    // 참고. 그룹별 생산 진도율
    const pr = (nm, rs, bg, dom, span) => { const p = sum(rs, (r) => r.adj), a = sum(rs, (r) => r.act), g = a - p, x = p > 0 ? a / p : 0;
      return tr((dom != null ? td(B(dom), span ? `rowspan="${span}"` : '') : '') + td(nm) + td(n(p)) + td(B(n(a))) + td(g < -0.5 ? R('-' + n(-g)) : '+' + n(g)) + td(B(x < el - 0.05 ? R(Math.round(x * 100) + '%') : Math.round(x * 100) + '%')), bg); };
    const t1 = tb(tr(['향선', '그룹', `${m}월 계획`, `실적(~${m}/${d})`, '계획 대비', '진도율'].map((x) => td(B(x))).join(''), '#eef1f6')
      + pr('컬러건재', P('건재'), '', '내수', 2) + pr('컬러수출(가전)', P('가전내수')) + pr('컬러수출(건재)', P('수출건재'), '', '수출', 3) + pr('컬러수출(가전)', P('가전수출')) + pr('수요개발', P('수요개발')) + pr('1급외', P('주문외'), '', '-') + pr(B('계'), cp.rows, '#eaeffa', ''), '100%', 13, 4);
    const pa = (nm, rs, c, s) => ({ n: nm, s, c, p: sum(rs, (r) => r.adj), a: sum(rs, (r) => r.act) });
    const imgs = [steps(), donuts([pa('전체', cp.rows, INK), pa('컬러건재', P('건재'), BL, '내수'), pa('컬러수출(가전)', P('가전내수'), GR, '내수'), pa('컬러수출(건재)', P('수출건재'), GR, '수출'), pa('컬러수출(가전)', P('가전수출'), GR, '수출')], el)];
    const html = `<div style="${FF};font-size:15px;line-height:1.55;color:${INK};width:${WD}px">${X('intro')}`
      + `<table border="0" cellspacing="0" cellpadding="12" width="${WD}" bgcolor="#e9efff" style="${FF};font-size:15px;margin:12px 0 0"><tr><td><b>주차별 대상재 선정 사이트</b> &nbsp; <a href="${url}" style="font-size:17px"><b>${url}</b></a></td><td align="right">입력 기한 &nbsp;<b><font color="${RED}" style="font-size:17px">${esc(due)}</font></b></td></tr></table>`
      + H(`1. 1주차(${wk}) 생산대상재`, '가동계획 기준, 단위 톤. 이 톤수에 맞춰 대상 주문을 넣어 주시기 바랍니다.', 1) + t2 + `<div style="height:12px;font-size:1px;line-height:12px">&nbsp;</div>` + t3
      + H('2. 사이트 사용법', '', 1) + `<p style="margin:0 0 8px"><img src="cid:att0" width="${WD}" height="150" alt="들어가기, 라인과 주차 선택, 주문 체크, 주차에 넣기, 저장"></p>` + X('use')
      + H('참고. 그룹별 생산 진도율', `${m}/${d}까지, 경과율 ${Math.round(el * 100)}%(도넛의 검은 눈금), 단위 톤`) + side([[560, '<img src="cid:att1" width="560" height="232" alt="그룹별 생산 진도율">'], [WD - 560 - 16, t1]], 16) + X('end') + '</div>';
    return { wk, subject: `[요청] 컬러 1주차(${wk}) 생산대상재 선정: ${due}까지`, html, imgs };
  };
})();
