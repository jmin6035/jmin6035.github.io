/* 대상재 선정 요청 메일 초안(12/22 사용자 '사이트에서 바로 메일 초안' · 관리자만).
   12/23 사용자 '2 · 3번을 합쳐서 메인으로, 1번은 서브로, 사이트 사용법 설명도, 가로로 늘리자' → 폭 1200:
   인사 · 기한 · 사이트 → 1. 1주차 생산대상재 2. 안내사항 3. 사용법(12/23 사용자 '3번을 1번으로'), 첫 안내와 매주는 인사말 · 제목만 다름 → 참고. 그룹별 생산 실적(12/23 사용자 '진도율 · 경과율 빼라').
   아웃룩이 SVG 를 못 보여 줘서 그림은 PNG(imgs = cid:att0 사용법 · att1 사용법). cp = 컬러진도율 {upto, rows:[{k, adj, act}]}(관리자 자료에만 있음), w = 대상재 자료 */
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
  // 사용법 그림: 실제 화면을 옮겨 그린 여섯 칸(세 칸씩 두 장, 주문 · 고객사는 만든 값). 파란 동그라미 번호 = 아래 설명의 번호
  const CW = 390, CH = 222;
  function steps(part, wn, lab, wn2, lab2) { wn = wn || '1주차';
    const c = cv(WD, CH), { x, box, txt, ring } = c, X = (i) => i * 405, W5 = '#eceff4';
    const no = (t, a, b) => { x.fillStyle = '#e03131'; x.beginPath(); x.arc(a, b, 10, 0, 7); x.fill(); txt(t, a, b + 0.5, 12, 700, '#fff', 'center'); };
    const ck = (a, b, on) => { box(a, b, 14, 14, 4, on ? BL : '#fff', on ? BL : '#aeb7c5'); if (on) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.moveTo(a + 3.2, b + 7); x.lineTo(a + 6, b + 9.8); x.lineTo(a + 10.8, b + 4.2); x.stroke(); } };
    const btn = (t, a, b, w, h, f, col, st) => { box(a, b, w, h, 7, f, st); txt(t, a + w / 2, b + h / 2 + 0.5, 12, 700, col || '#fff', 'center'); };
    const row = (a, b, on, wk, q, con, p) => { box(a, b, 358, 27, 0, on ? '#e6edff' : '#fff', '#e1e5ec'); ck(a + 9, b + 6.5, on); btn(wk || '미정', a + 32, b + 5, 46, 17, wk ? BL : '#f3f5f9', wk ? '#fff' : MU); box(a + 90, b + 5, 42, 17, 5, '#f3f5f9'); txt(q, a + 111, b + 14, 12, 400, INK, 'center'); txt(con, a + 146, b + 14, 12, 700); txt(p, a + 262, b + 14, 12, 700); txt('고객사', a + 346, b + 14, 12, 400, MU, 'right'); };
    for (let i = 0; i < 3; i++) box(X(i), 0, CW, CH, 14, W5);
    if (part === 1) {
      let a = X(0); box(a + 85, 14, 220, 194, 14, '#fff'); txt('주차별 대상재 선정', a + 105, 36, 15, 700); box(a + 105, 50, 180, 26, 8, W5); box(a + 107, 52, 88, 22, 6, '#fff'); txt('담당자', a + 151, 63.5, 12, 700, INK, 'center'); txt('관리자', a + 240, 63.5, 12, 400, MU, 'center'); txt('이름', a + 105, 89, 11, 400, MU); box(a + 105, 97, 180, 25, 6, '#f3f5f9'); txt('홍길동', a + 114, 110, 12.5, 600); txt('암호', a + 105, 134, 11, 400, MU); box(a + 105, 142, 180, 25, 6, '#f3f5f9'); txt('••••••', a + 114, 155, 12.5, 600); btn('들어가기', a + 105, 175, 180, 25, BL); no('1', a + 85, 63); no('2', a + 85, 110); no('3', a + 85, 155);
      a = X(1); box(a + 16, 16, 300, 32, 9, '#dfe4ec'); box(a + 19, 19, 70, 26, 7, '#fff'); LN.forEach((l, i) => txt(l, a + 54 + i * 74, 32.5, 13, 700, i ? MU : INK, 'center'));
      [[wn, lab || '12/31~1/6', 0.6, '840', '1,400톤', '부족 560'], [wn2 || '다음 주차', lab2 || '', 0, '0', '1,957톤', '부족 1,957']].forEach(([n1, d, v, p, q, l], i) => { const b = a + 16 + i * 182; box(b, 60, 176, 76, 12, '#fff', i ? '' : BL); ring(b + 32, 98, 20, 7, v, GR); txt(Math.round(v * 100) + '%', b + 32, 98.5, 10, 700, INK, 'center'); txt(n1, b + 62, 78, 13, 700); txt(d, b + 99, 78, 11, 400, MU); txt(p, b + 62, 98, 14, 700); txt('/ ' + q, b + 62 + (i ? 14 : 30), 98, 12.5, 600); txt(l, b + 62, 118, 12, 700, RED); });
      [['PVS2', '840 / 1,400', 0.6], ['PGS', '0 / 320', 0]].forEach(([p, q, v], i) => { const b = a + 16 + i * 182; box(b, 148, 176, 50, 11, '#fff'); if (v) box(b, 148, 176 * v, 50, 11, '#bfe0dc'); txt(p, b + 12, 164, 13.5, 700); txt('컬러수출', b + 54, 164, 11.5, 700, GR); txt(q, b + 12, 183, 12.5, 600); }); no('1', a + 11, 32); no('2', a + 11, 72); no('3', a + 11, 160);
      a = X(2); ['고객사 전체', '최종고객사 전체', '품명 전체'].forEach((t, i) => { box(a + 16 + i * 121, 14, 116, 26, 7, '#fff'); txt(t, a + 25 + i * 121, 27.5, 11.5, 500); txt('⌄', a + 122 + i * 121, 25, 11, 700, MU, 'center'); }); box(a + 16, 50, 358, 24, 0, '#f6f7fa', '#e1e5ec'); [['주차', 55], ['요청량', 111], ['계약번호', 184], ['품명', 275]].forEach(([t, d]) => txt(t, a + 16 + d, 62.5, 11.5, 700, INK, 'center'));
      row(a + 16, 74, 0, '', '20.0', 'PXCXKC27A101', 'PVS2'); row(a + 16, 101, 1, '', '35.0', 'PXCXKC27A102', 'PVS2'); row(a + 16, 128, 1, '', '15.0', 'PXCXKC27A103', 'PVS2'); row(a + 16, 155, 0, '', '50.0', 'PXCXKC27A104', 'PGS'); no('1', a + 11, 14); no('2', a + 10, 115); no('3', a + 150, 157); txt('체크한 줄은 파랗게 바뀝니다', a + 195, 203, 12, 500, MU, 'center');
    } else {
      let a = X(0); box(a + 200, 14, 174, 66, 12, '#fff', BL); ring(a + 232, 47, 19, 7, 0.65, GR); txt(wn, a + 262, 36, 13, 700); txt('890 / 1,400톤', a + 262, 57, 12, 600); row(a + 16, 98, 1, '', '35.0', 'PXCXKC27A102', 'PVS2'); row(a + 16, 125, 1, '', '15.0', 'PXCXKC27A103', 'PVS2'); x.strokeStyle = '#e03131'; x.lineWidth = 2; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(a + 120, 98); x.quadraticCurveTo(a + 130, 58, a + 192, 48); x.stroke(); x.setLineDash([]); box(a + 16, 166, 358, 42, 12, INK); txt('체크 2건 50.0톤', a + 30, 187.5, 12.5, 700, '#fff'); btn(wn + '에 넣기', a + 134, 173, 92, 28, BL); btn('다른 주차 ⌄', a + 232, 173, 72, 28, '#2b3346'); btn('주차 해제', a + 308, 173, 60, 28, '#2b3346'); no('1', a + 134, 173); no('2', a + 232, 173); no('3', a + 140, 62);
      a = X(1); box(a + 16, 22, 358, 48, 12, '#fff'); txt('저장 안 한 변경 2건', a + 32, 46.5, 13, 600, RED); txt('홍길동', a + 206, 46.5, 12.5, 700); btn('저장', a + 296, 32, 64, 28, BL); txt('↓', a + 195, 90, 18, 700, MU, 'center'); box(a + 16, 110, 358, 48, 12, '#fff'); txt('마지막 저장 12/29 10:20 홍길동', a + 32, 134.5, 12.5, 500, MU); btn('저장 취소', a + 232, 120, 72, 28, '#fff', INK, '#c3cad6'); btn('저장', a + 310, 120, 50, 28, '#e4e8ef', '#8a92a1'); box(a + 16, 170, 358, 36, 10, '#dfe4ec'); txt('수요일 13시 마감 전까지 수정 가능', a + 195, 188.5, 12.5, 700, INK, 'center'); no('3', a + 11, 188); no('1', a + 296, 32); no('2', a + 11, 134);
      a = X(2); [['체크 일괄 해제', '체크만 풀기'], ['주차 해제', '체크한 주문의 주차만 미정으로'], ['초기화', '저장 전 변경을 모두 취소'], ['저장 취소', '방금 저장한 것만 취소'], ['조정 이력', '그 전에 저장한 것 되돌리기']].forEach(([t, d], i) => { box(a + 16, 14 + i * 39, 358, 35, 9, '#fff'); btn(t, a + 24, 19 + i * 39, 104, 25, '#f3f5f9', INK, '#c3cad6'); txt(d, a + 142, 32 + i * 39, 12.5, 500); });
    }
    return c.url();
  }
  // 고칠 수 있는 문구 네 곳. {주차} · {기한} 은 만들 때 값으로 바뀜 → 저장한 문구를 다음 주에도 그대로 씀
  const li = (h, a) => `<td width="383" valign="top" align="left" style="padding:0 18px 0 4px;word-break:keep-all"><b style="font-size:15px">${h}</b>${a.map((t, i) => `<div style="font-size:13.5px;margin-top:3px"><font color="#e03131"><b>${i + 1}</b></font> &nbsp;${t}</div>`).join('')}</td>`, three = (a) => `<table border="0" cellspacing="0" cellpadding="0" width="${WD}" style="table-layout:fixed;${FF};color:${INK}"><tr>${a.join('')}</tr></table>`;
  const nt = (...a) => a.map((t, i) => `<p style="margin:0 0 7px;font-size:15px"><b>${i + 1}.</b> ${t}</p>`).join('');
  const TXT = {
    intro: '<p style="margin:0 0 8px">안녕하십니까, 수주섹션입니다.</p><p style="margin:0 0 8px">수주공정그룹 수주섹션 출범을 통해 앞으로 <b>컬러 주차별 주문마감</b>을 시행하고자 합니다.<br>첫 시행인 만큼 시행착오도 많을 것으로 예상되오나 많은 도움 부탁드리며, 특이사항이나 건의사항이 있으시면 언제든 연락 부탁드립니다.</p><p style="margin:0">이번 1주차({주차})는 아래 사이트에서 담당 주문의 생산 주차를 <b>{기한}까지</b> 입력해 주시기 바랍니다.</p>',
    introw: '<p style="margin:0 0 8px">안녕하십니까, 수주섹션입니다.</p><p style="margin:0">1주차({주차}) 컬러 생산대상재 선정을 요청드립니다. 아래 사이트에서 담당 주문의 생산 주차를 <b>{기한}까지</b> 입력해 주시기 바랍니다.</p>',
    plan: '<p style="margin:0 0 10px">1주차 가동계획에 반영된 라인-그룹-품명별 생산량이며, 표에 없는 품명은 1주차 가동계획에 없는 품명입니다.<br>담당하시는 그룹과 품명의 톤수를 확인하시고, <b>이 톤수에 맞춰 사이트에서 대상 주문의 주차를 신청</b>해 주시기 바랍니다.</p>',
    info: nt(`<b>매주 수요일 13시</b>에 마감하며, <b><font color="${RED}">마감 후에는 해당 주차를 수정할 수 없습니다.</font></b> 이번 1주차({주차})는 {기한}에 마감합니다.`,
      '주차별 확정분은 마감 후 별도로 안내드릴 예정입니다.',
      '주차별 생산 요청은 가동계획에 근거한 <b>라인-그룹-품명별 생산량</b>을 준수해 주시기 바랍니다.',
      '해당 주차가 아니더라도 이후 주차를 미리 신청할 수 있습니다. <b>출하일자가 확정된 주문은 미리 주차를 입력</b>해 주시기 바랍니다.',
      '향후 작업지시 요청은 <b>주문서 등록을 반드시 먼저 완료</b>하시고, <b>사이트에 주차를 신청한 뒤</b> 작업지시 담당자에게 포스톡, 메일, 전화 등으로 부탁드립니다.',
      '주차가 마감된 후 <b>긴급 건</b>이 발생하면 작업지시 담당자에게 연락 부탁드립니다.'),
    use1: three([li('① 들어가기', ['[담당자]를 고릅니다.', '이름은 주문에 등록된 담당자 이름으로 적습니다.', '암호를 넣고 [들어가기]. 본인 그룹의 주문이 나옵니다.']), li('② 라인과 주차 고르기', ['생산할 라인을 고릅니다.', '넣을 주차를 누릅니다. 정한 톤 / 가동계획 톤이 보입니다.', '품명 칸을 누르면 그 품명 주문만 나옵니다.']), li('③ 주문 고르기', ['담당자, 고객사, 품명, 상도코드 등으로 좁힙니다.', '줄을 누르면 체크됩니다. 여러 줄은 Shift를 누른 채 누릅니다.', '요청량을 고칩니다. 주문잔여량을 넘으면 빨간색입니다.'])]),
    use2: three([li('④ 주차에 넣기', ['[1주차에 넣기]를 누르면 체크한 주문이 들어갑니다.', '이후 주차는 [다른 주차]에서 고릅니다.', '주문을 주차 칸으로 끌어다 놓아도 됩니다.']), li('⑤ 저장하기', ['오른쪽 위 [저장]을 눌러야 접수됩니다.', '마지막 저장 시각과 이름이 나오면 접수된 것입니다.', '마감 전까지는 언제든 다시 고칠 수 있습니다.']), `<td width="368" valign="top" align="left" style="padding:0 18px 0 4px;word-break:keep-all"><b style="font-size:15px">⑥ 잘못 넣었을 때</b><div style="font-size:13.5px;margin-top:3px">상황에 맞는 버튼을 누르면 됩니다. [저장 취소]는 저장한 뒤에만 오른쪽 위에 나타납니다.</div><div style="font-size:13.5px;margin-top:3px">마감된 주차는 되돌릴 수 없습니다.</div></td>`]),
    end: '<p>사이트 암호는 별도로 안내드리겠습니다.</p><p>감사합니다.</p>',
  };
  window.MKMail = function ({ cp, w, due, url, txt, first, wi, no: wno, no2 }) {
    wno = wno || '1주차';   // 12/28 사용자 '2주차 메일': 주차 번호를 사이트 주차 표와 같게(전엔 늘 '1주차'). 저장한 문구 속 '1주차'도 이번 번호로
    const m = +cp.upto.slice(5, 7), d = +cp.upto.slice(8, 10);
    const K = Object.fromEntries(cp.rows.map((r) => [r.k, r])), P = (...k) => k.map((i) => K[i]).filter(Boolean);
    wi = wi || 0; const wk = w.weeks[wi].lab, X = (k) => `<div data-x="${k}">${((txt && txt[k]) || TXT[k]).replace(/이번 (?:\{번호\}|\d+주차)\((?:\{주차\}|[^)]*)\)는 [^<.]*?에 마감합니다/g, '이번 {번호}({주차})는 {기한}에 마감합니다').split('{번호}').join(wno).split('1주차').join(wno).split('{주차}').join(wk).split('{기한}').join(esc(due))}</div>`, H = (t, s, big) => `<p style="margin:${big ? 22 : 26}px 0 8px;font-size:${big ? 19 : 16}px"><b>${t}</b> &nbsp;<span style="font-size:14px;color:${INK}"><b>${s}</b></span></p>`;
    // 1. 1주차 생산대상재 = 전 라인 합계 띠 + 라인별 표 나란히
    const T = w.targets.filter((t) => t.w[wi] > 0.05).map((t) => ({ l: t.l, g: G(t.g), s: t.g.startsWith('수출가전') ? t.g.replace('수출가전', '').trim() : '', p: t.p, v: t.w[wi], d: (t.d || [])[wi] || 0 }));
    const gs = ['컬러건재', '컬러수출(건재)', '컬러수출(가전)', '수요개발'].filter((g) => T.some((t) => t.g === g)), S = (l, g) => sum(T.filter((t) => (!l || t.l === l) && (!g || t.g === g)), (t) => t.v), on = LN.filter((l) => S(l) > 0.05), pc = Math.floor(100 / (gs.length + 1));
    const t2 = tb(tr([td(B('전 라인 합계'), `width="${pc}%" bgcolor="#1b2130" style="color:#ffffff"`), ...gs.map((g) => td(B(g), `width="${pc}%"`))].join(''), '#eef1f6') + tr([td(`<span style="font-size:22px"><b>${n(S())}톤</b></span>`, 'bgcolor="#e9efff"'), ...gs.map((g) => td(`<span style="font-size:18px"><b>${n(S('', g))}</b></span>`))].join('')), WD);
    const dy = (a) => { const v = sum(a, (t) => t.d); return v > 0.04 ? ` / ${(Math.round(v * 10 + 1e-6) / 10).toFixed(1)}일` : ''; };   // 생산일수 = 가동 분 ÷ 1,440
    const lt = (l) => { const o3 = { 내수: 0, 창원: 1, 해외: 2 }, q = T.filter((t) => t.l === l).sort((a, b) => gs.indexOf(a.g) - gs.indexOf(b.g) || (o3[a.s] || 0) - (o3[b.s] || 0) || b.v - a.v), key = (t) => t.g + t.s;
      const hd = tr(td(`<font color="#ffffff" style="font-size:15px"><b>${l}</b></font>`, 'colspan="3"'), '#33405c'); if (!q.length) return tb(tr(td(`<font color="#ffffff" style="font-size:15px"><b>${l}</b></font>`), '#33405c') + tr(td(`<font color="${MU}">${wno} 생산 없음</font>`, 'height="60"')), '100%', 13.5, 5);
      let h = hd + tr(['그룹', '품명', '톤 / 생산일수'].map((x) => td(B(x))).join(''), '#eef1f6');
      q.forEach((t, i) => { const g = q.filter((x) => key(x) === key(t)); h += tr((!i || key(q[i - 1]) !== key(t) ? td(`<b>${t.g}${t.s ? ' ' + t.s : ''}</b><br>${n(sum(g, (x) => x.v))}톤${dy(g)}`, `rowspan="${g.length}"`) : '') + td(esc(t.p)) + td(B(n(t.v) + dy([t])))); });
      return tb(h + tr(td(B('계'), 'colspan="2"') + td(`<span style="font-size:15px"><b>${n(S(l))}${dy(q)}</b></span>`), '#e9efff'), '100%', 13.5, 5); };
    const gap = 14, no = LN.length - on.length, w0 = 150, w1 = Math.floor((WD - gap * 3 - no * w0) / Math.max(1, on.length)), t3 = side(LN.map((l) => [on.includes(l) ? w1 : w0, lt(l)]), gap);
    // 참고. 그룹별 생산 실적
    const pr = (nm, rs, bg, dom, span) => { const p = sum(rs, (r) => r.adj), a = sum(rs, (r) => r.act), g = a - p;
      return tr((dom != null ? td(B(dom), span ? `rowspan="${span}"` : '') : '') + td(nm) + td(n(p)) + td(B(n(a))) + td(g < -0.5 ? R('-' + n(-g)) : '+' + n(g)), bg); };
    const t1 = tb(tr(['향선', '그룹', `${m}월 계획`, '실적', '계획 대비'].map((x) => td(B(x))).join(''), '#eef1f6')
      + pr('컬러건재', P('건재'), '', '내수', 2) + pr('컬러수출(가전)', P('가전내수')) + pr('컬러수출(건재)', P('수출건재'), '', '수출', 3) + pr('컬러수출(가전)', P('가전수출')) + pr('수요개발', P('수요개발')) + pr('1급외', P('주문외'), '', '-') + pr(B('계'), cp.rows, '#eaeffa', ''), WD, 14, 6);
    const imgs = [steps(1, wno, w.weeks[wi].lab, no2, (w.weeks[wi + 1] || {}).lab), steps(2, wno)];
    let k = 0; const sn = () => `${++k}. `, img = (i) => `<p style="margin:0 0 6px"><img src="cid:att${i}" width="${WD}" height="${CH}" alt="사용법 그림"></p>`;
    const P1 = () => H(`${sn()}${wno}(${wk}) 생산대상재`, '가동계획 기준, 단위 톤, 생산일수는 24시간 가동 기준(휴지 제외)', 1) + X('plan') + t2 + `<div style="height:12px;font-size:1px;line-height:12px">&nbsp;</div>` + t3, P2 = () => H(`${sn()}안내사항`, '', 1) + X('info'), P3 = () => H(`${sn()}사이트 사용법`, '그림의 빨간 번호와 아래 번호가 같습니다.', 1) + img(0) + X('use1') + `<div style="height:16px;font-size:1px;line-height:16px">&nbsp;</div>` + img(1) + X('use2');
    const html = `<div style="${FF};font-size:15px;line-height:1.55;color:${INK};width:${WD}px">${X(first ? 'intro' : 'introw')}`
      + `<table border="0" cellspacing="0" cellpadding="12" width="${WD}" bgcolor="#e9efff" style="${FF};font-size:15px;margin:12px 0 0"><tr><td><b>주차별 대상재 선정 사이트</b> &nbsp; <a href="${url}" style="font-size:17px"><b>${url}</b></a></td><td align="right">${wno} 입력 마감 &nbsp;<b><font color="${RED}" style="font-size:17px">${esc(due)}</font></b></td></tr></table>`
      + P1() + P2() + P3()
      + H('참고. 그룹별 생산 실적', `~${m}/${d}, 단위 톤`) + t1 + X('end') + '</div>';
    return { wk, no: wno, subject: first ? `[안내] 컬러 주차별 주문마감 시행 및 ${wno}(${wk}) 생산대상재 선정 요청: ${due}까지` : `[요청] 컬러 ${wno}(${wk}) 생산대상재 선정: ${due}까지`, html, imgs };
  };
})();
