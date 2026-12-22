/* 대상재 선정 요청 메일 초안(12/22 사용자 '사이트에서 바로 메일 초안' · 관리자만).
   순서 = 그룹별 생산 진도율(도넛 그림 + 표) → 1주차 전 라인 합계 → 라인별 → 사이트 주소. 아웃룩이 SVG 를 못 보여 줘서 도넛은 PNG 한 장.
   cp = 컬러진도율 {upto, rows:[{k, adj, act}]}(관리자 자료에만 있음), w = 대상재 자료(weeks · targets · orders) */
(function () {
  'use strict';
  const LN = ['1CCL', '2CCL', '3CCL', '4CCL'], BL = '#2a5be8', GR = '#0fae9c', INK = '#1b2130', RED = '#d42a1c';
  const n = (v) => Math.round(v).toLocaleString('ko-KR'), esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FF = "font-family:'Malgun Gothic',sans-serif", sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  const G = (x) => (x === '수출건재' ? '컬러수출(건재)' : x.startsWith('수출가전') ? '컬러수출(가전)' : x === '신수요개발' ? '수요개발' : x);
  const gk = (g) => (g === '컬러건재' ? '건재' : g.includes('수요') ? '수요' : '수출');
  const tb = (rows, w, s) => `<table border="1" cellspacing="0" cellpadding="6" width="${w || '100%'}" bordercolor="#d3d9e3" style="border-collapse:collapse;${FF};font-size:${s || 14}px;color:${INK}">${rows}</table>`;
  const tr = (cells, bg, x) => `<tr align="center"${bg ? ` bgcolor="${bg}"` : ''}${x || ''}>${cells}</tr>`, td = (t, a) => `<td align="center" valign="middle"${a ? ' ' + a : ''}>${t}</td>`, B = (t) => `<b>${t}</b>`, R = (t) => `<font color="${RED}">${t}</font>`;
  function donuts(L, el) {                                              // 도넛 다섯 개를 그림 한 장(900×190, 두 배 크기로)
    const c = document.createElement('canvas'), k = 2; c.width = 900 * k; c.height = 190 * k; const x = c.getContext('2d'); x.scale(k, k); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 190); x.textAlign = 'center';
    const F = (w, s) => `${w} ${s}px 'Pretendard Variable','Malgun Gothic',sans-serif`;
    L.forEach((d, i) => {
      const X = i * 181.5, m = X + 87, r = d.p > 0 ? d.a / d.p : 0, A = -Math.PI / 2, an = A + el * 2 * Math.PI;
      x.fillStyle = '#f5f7fa'; x.beginPath(); x.roundRect(X, 0, 174, 190, 14); x.fill();
      x.lineWidth = 14; x.strokeStyle = '#dfe4ec'; x.beginPath(); x.arc(m, 68, 44, 0, 7); x.stroke();
      x.strokeStyle = d.c; x.beginPath(); x.arc(m, 68, 44, A, A + Math.min(1, r) * 2 * Math.PI); x.stroke();
      x.lineWidth = 2.5; x.strokeStyle = INK; x.beginPath(); x.moveTo(m + 34 * Math.cos(an), 68 + 34 * Math.sin(an)); x.lineTo(m + 54 * Math.cos(an), 68 + 54 * Math.sin(an)); x.stroke();
      x.fillStyle = r < el - 0.05 ? RED : INK; x.font = F(700, 24); x.fillText(Math.round(r * 100) + '%', m, 77);
      x.fillStyle = INK; x.font = F(700, 15); x.fillText(d.n, m, 151); x.fillStyle = '#5b6475'; x.font = F(400, 13); x.fillText(d.s || '', m, 171);
    });
    return c.toDataURL('image/png');
  }
  // 고칠 수 있는 문구 세 곳. {주차} · {기한} 은 만들 때 값으로 바뀜 → 저장한 문구를 다음 주에도 그대로 씀
  const TXT = {
    intro: '<p>안녕하십니까, 수주섹션입니다.</p><p>1주차({주차}) 컬러 생산대상재 선정을 요청드립니다.<br>맨 아래 사이트에서 담당 주문의 생산 주차를 <b>{기한}까지</b> 입력해 주시기 바랍니다.</p>',
    note: '<p style="font-size:13px;color:#5b6475">주문 부족 = 가동계획 톤수에서 작업지시 전 주문 톤수를 뺀 것. 부족한 품명은 추가 주문이 있으면 회신 부탁드립니다.</p>',
    end: '<p>사이트 암호는 별도로 안내드리겠습니다.</p><p>감사합니다.</p>',
  };
  window.MKMail = function ({ cp, w, due, url, txt }) {
    const m = +cp.upto.slice(5, 7), d = +cp.upto.slice(8, 10), el = d / new Date(+cp.upto.slice(0, 4), m, 0).getDate();
    const K = Object.fromEntries(cp.rows.map((r) => [r.k, r])), P = (...k) => k.map((i) => K[i]).filter(Boolean);
    const wk = w.weeks[0].lab, X = (k) => `<div data-x="${k}">${((txt && txt[k]) || TXT[k]).split('{주차}').join(wk).split('{기한}').join(esc(due))}</div>`, H = (t, s) => `<p style="margin:28px 0 8px;font-size:17px"><b>${t}</b> &nbsp;<span style="font-size:13px;color:#5b6475">${s}</span></p>`;
    // 1. 그룹별 생산 진도율
    const pr = (nm, rs, bg, dom, span) => { const p = sum(rs, (r) => r.adj), a = sum(rs, (r) => r.act), g = a - p, x = p > 0 ? a / p : 0;
      return tr((dom != null ? td(B(dom), span ? `rowspan="${span}"` : '') : '') + td(B(nm)) + td(n(p)) + td(B(n(a)), bg ? '' : 'bgcolor="#e9efff"') + td(g < -0.5 ? R('-' + n(-g)) : '+' + n(g)) + td(B(x < el - 0.05 ? R(Math.round(x * 100) + '%') : Math.round(x * 100) + '%')), bg); };
    const t1 = tb(tr(['향선', '그룹', `${m}월 계획`, `실적(${m}/1~${m}/${d})`, '계획 대비', '진도율'].map((x) => td(B(x))).join(''), '#eef1f6')
      + pr('컬러건재', P('건재'), '', '내수', 2) + pr('컬러수출(가전)', P('가전내수')) + pr('컬러수출(건재)', P('수출건재'), '', '수출', 3) + pr('컬러수출(가전)', P('가전수출')) + pr('수요개발', P('수요개발')) + pr('1급외', P('주문외'), '', '-')
      + pr('컬러수출 계', P('수출건재', '가전내수', '가전수출'), '#f5f6f8', '건재+가전') + pr('계', cp.rows, '#dde4f0', ''));
    const pa = (nm, rs, c, s) => ({ n: nm, s, c, p: sum(rs, (r) => r.adj), a: sum(rs, (r) => r.act) });
    const png = donuts([pa('전체', cp.rows, INK), pa('컬러건재', P('건재'), BL, '내수'), pa('컬러수출(가전)', P('가전내수'), GR, '내수'), pa('컬러수출(건재)', P('수출건재'), GR, '수출'), pa('컬러수출(가전)', P('가전수출'), GR, '수출')], el);
    // 2. 전 라인 합계 · 3. 라인별
    const T = w.targets.filter((t) => t.w[0] > 0.05).map((t) => ({ l: t.l, g: G(t.g), s: t.g.startsWith('수출가전') ? t.g.replace('수출가전', '').trim() : '', p: t.p, pk: t.pk, v: t.w[0], k: t.l + gk(t.g) + t.pk }));
    const gs = ['컬러건재', '컬러수출(건재)', '컬러수출(가전)', '수요개발'].filter((g) => T.some((t) => t.g === g)), S = (l, g) => sum(T.filter((t) => (!l || t.l === l) && (!g || t.g === g)), (t) => t.v), on = LN.filter((l) => S(l) > 0.05);
    const t2 = tb(tr(['라인', ...gs, '계'].map((x) => td(B(x), `width="${Math.floor(100 / (gs.length + 2))}%"`)).join(''), '#eef1f6') + LN.map((l) => tr(on.includes(l) ? td(B(l)) + gs.map((g) => td(S(l, g) > 0.05 ? n(S(l, g)) : '-')).join('') + td(B(n(S(l)))) : td(B(l)) + td('생산 없음', `colspan="${gs.length}"`) + td(B('0')))).join('') + tr([td(B('전 라인 합계')), ...gs.map((g) => td(B(n(S('', g))))), td(B(n(S())))].join(''), '#dde4f0'));
    const AV = {}; w.orders.forEach((o) => { const k = o.l + gk(o.grp) + o.pk; AV[k] = (AV[k] || 0) + (o.tgt != null ? o.tgt : o.rem); });
    const lt = (l) => { const o3 = { 내수: 0, 창원: 1, 해외: 2 }, q = T.filter((t) => t.l === l).sort((a, b) => gs.indexOf(a.g) - gs.indexOf(b.g) || (o3[a.s] || 0) - (o3[b.s] || 0) || b.v - a.v), lab = (t) => t.g.replace('(', '<br>(') + (t.s ? ' ' + t.s : ''), seen = new Set();
      let h = tr(td(`<font color="#ffffff"><b>${l} &nbsp;${n(S(l))}톤</b></font>`, 'colspan="4"'), INK) + tr(['그룹', '품명', '톤', '주문<br>부족'].map((x) => td(B(x))).join(''), '#eef1f6');
      q.forEach((t, i) => { const f = !i || lab(q[i - 1]) !== lab(t), sh = sum(T.filter((x) => x.k === t.k), (x) => x.v) - (AV[t.k] || 0), s = sh < 1 ? '-' : seen.has(t.k) ? '<font color="#8a92a1">위와 합산</font>' : R(B(n(sh))); seen.add(t.k);
        h += tr((f ? td(B(lab(t)), `rowspan="${q.filter((x) => lab(x) === lab(t)).length}"`) : '') + td(esc(t.p)) + td(B(n(t.v))) + td(s)); });
      return tb(h, '', 13); };
    const cw = Math.floor(900 / Math.max(1, on.length)), off = LN.filter((l) => !on.includes(l));
    const t3 = `<table border="0" cellspacing="0" cellpadding="0" width="900"><tr valign="top">${on.map((l, i) => `<td width="${cw}"${i < on.length - 1 ? ' style="padding-right:12px"' : ''}>${lt(l)}</td>`).join('')}</tr></table>`;
    const html = `<div style="${FF};font-size:15px;line-height:1.6;color:${INK};width:900px">${X('intro')}`
      + H('1. 그룹별 생산 진도율', `${m}/${d}까지, 경과율 ${Math.round(el * 100)}%(도넛의 검은 눈금), 단위 톤`) + `<p style="margin:0 0 8px"><img src="cid:att0" width="900" height="190" alt="그룹별 생산 진도율"></p>` + t1
      + H('2. 1주차 생산대상재: 전 라인 합계', `${wk}, 가동계획 기준, 단위 톤`) + t2 + H('3. 1주차 생산대상재: 라인별', off.map((l) => `${l}은 1주차 생산 없음`).join(', ')) + t3
      + X('note')
      + H('4. 대상재 입력', '가동계획 톤수에 맞춰 대상 주문을 넣어 주시기 바랍니다.') + `<table border="0" cellspacing="0" cellpadding="16" width="900" bgcolor="#e9efff" style="${FF};font-size:15px"><tr><td><b>주차별 대상재 선정 사이트</b><br><a href="${url}" style="font-size:18px"><b>${url}</b></a><br>이름과 암호 입력 → 라인 선택 → 주문 체크 → [1주차에 넣기] 또는 끌어다 놓기 → [저장]</td></tr></table>`
      + X('end') + '</div>';
    return { wk, subject: `[요청] 컬러 1주차(${wk}) 생산대상재 선정: ${due}까지`, html, png };
  };
})();
