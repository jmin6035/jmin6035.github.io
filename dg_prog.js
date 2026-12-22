/* 도금 생산 · 주문 진행 — 담당자가 매일 아침 메일로 보내는 '도금공장 생산 계획 및 실적 · 소재 진행 · 과부족' 표를 가동포털에서(12/21 사용자 '판생 사이트에 있는 것을 가동포털로').
   자료 = published/pan_rows.enc.json 의 daily(gadong-plan tools/pan_rows.py): 월차 · 판생 · 실적(MES 코일) · 소재 진행(주문진도 단계) · 과부족. 읽기 전용. */
(() => {
  const $ = (id) => document.getElementById(id), GP = window.GP;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n0 = (v) => (v == null || Math.abs(v) < 0.5 ? '' : Math.round(v).toLocaleString('ko-KR'));
  const sg = (v) => (v == null || Math.abs(v) < 0.5 ? '<td></td>' : `<td class="${v < 0 ? 'dp-neg' : 'dp-pos'}">${v > 0 ? '+' : '−'}${Math.round(Math.abs(v)).toLocaleString('ko-KR')}</td>`);
  const pc = (v, b) => (b && Math.abs(v) >= 0.5 ? `<small>${Math.round(v / b * 100)}%</small>` : '');
  const md = (d) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : ''), PW_KEY = 'cgl-analysis-pw';
  const FN = { ALCOSTA: 'ALCOSTA', MACOSTA: 'MACOSTA', ALZASTA: 'ALZASTA' };
  function draw(D) {
    const all = D.rows.find((r) => r.k === 'all'), act = (r) => (r.a[0] || 0) + (r.a[1] || 0), mo = +D.month.slice(5);
    $('dp-sub').textContent = `${+D.month.slice(0, 4)}년 ${mo}월 · 실적 ${md(D.asOf)}까지`;
    $('dp-upd').innerHTML = `<i></i>주문 · 소재 ${esc(md(D.orderAsOf))} 기준`;
    const fams = D.rows.filter((r) => r.k === 'fam');
    $('dp-kpi').innerHTML = [['합계', all]].concat(fams.map((r) => [FN[r.fam] || r.fam, r])).map(([nm, r]) => { const a = act(r), p = r.p[0] || 0, g = a - p;
      return `<div class="k"><span class="kl">${esc(nm)}</span><b>${n0(a) || 0}<small>t / 월차 ${n0(p)}</small></b><span class="ks">진도율 ${p ? Math.round(a / p * 100) : 0}% · 월차 대비 <em class="${g < 0 ? 'ng' : 'ps'}">${g > 0 ? '+' : '−'}${n0(Math.abs(g)) || 0}</em></span></div>`; }).join('');
    const mN = D.mxNames || ['재공', '제품창고', '진행', '미출강', '미투입'], MX = !!D.mxNames, lab = (r) => (r.k === 'direct' ? '직판재 계' : r.k === 'self' ? '자가재 계' : r.k === 'dummy' ? 'Dummy(생산실)' : r.k === 'fam' ? `${FN[r.fam] || r.fam} 계` : r.k === 'all' ? '합계' : r.k[0] === 's' ? r.nm : `${r.grp} ${r.nm}`);
    const tr = (r) => { const a = act(r), p0 = r.p[0], p1 = r.p[1], tot = ['direct', 'self', 'fam', 'all'].includes(r.k), m = MX ? (r.mx || []) : r.m, ms = MX ? (m[0] || 0) + (m[1] || 0) + (m[3] || 0) + (m[4] || 0) : m.reduce((x, y) => x + (y || 0), 0), g = (MX ? r.gapx : r.gap) || [];
      return `<tr class="dp-${tot ? r.k : 'leaf'}"><th class="dp-n">${esc(lab(r))}${r.note && !tot ? `<small>${esc(r.note)}</small>` : ''}</th><td>${n0(p0)}</td><td>${n0(p1)}</td><td class="dp-a">${a >= 0.05 ? a.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : ''}</td><td class="dp-r">${p0 && a >= 0.05 ? Math.round(a / p0 * 100) + '%' : ''}</td>${sg(p0 != null ? a - (p0 || 0) : null)}${sg(p1 != null ? a - (p1 || 0) : null)}<td class="dp-ms">${n0(ms)}</td>${m.map((v) => `<td>${n0(v)}</td>`).join('')}${[0, 1, 2].map((i) => (g[i] == null || Math.abs(g[i]) < 0.5 ? '<td></td>' : `<td class="${g[i] < 0 ? 'dp-neg' : 'dp-pos'}">${g[i] > 0 ? '+' : '−'}${Math.round(Math.abs(g[i])).toLocaleString('ko-KR')}${pc(g[i], p0)}</td>`)).join('')}</tr>`; };
    let body = '', cur = '';
    D.rows.forEach((r) => { if (r.fam && r.fam !== cur) { cur = r.fam; body += `<tr class="dp-sec"><th colspan="${MX ? 18 : 16}">${esc(FN[r.fam] || r.fam)}</th></tr>`; } body += tr(r); });
    $('dp-tbl').innerHTML = `<div class="dp-top"><b>${mo}월 도금공장 생산 계획 및 실적 · 소재 진행 · 과부족</b><span>단위 톤 · 월차 = ${esc((D.book || {}).plan || '월차')} · 판생 = ${esc(D.panLab || '판생')} · 실적 = MES 생산 코일(${md(D.asOf)}까지)</span></div>
      <div class="dp-wrap"><table class="dp-t" data-v3="off"><thead>
        <tr><th rowspan="2" class="dp-n">강종 · 부서</th><th colspan="2">생산 계획</th><th colspan="2">실적</th><th colspan="2">차이(실적 − 계획)</th><th colspan="${mN.length + 1}">소재 진행</th><th colspan="3">과부족</th></tr>
        <tr><th>월차</th><th>판생</th><th>${mo}/1~${md(D.asOf).split('/')[1]}</th><th>진도율</th><th>월차比</th><th>판생比</th><th>계</th>${mN.map((n) => `<th>${n}</th>`).join('')}<th>실적기준</th><th>진행기준</th><th>투입기준</th></tr>
      </thead><tbody>${body}</tbody></table></div>
      <p class="dp-note">소재 진행은 담당자 메일 표와 같은 기준입니다. 달을 가리지 않은 남은 주문 전체 · 제품창고 = 주문에 붙은 도금 소재 재고 · 재공 = 제품창고 + 작업대 · 진행 = 포스코 단계(SLAB~운송) · 미출강 = 출강대 · 소재 진행 계 = 재공 + 하차장 + 진행 + 미출강. 하차장 · 투입 · 미투입 = ${D.mxManual ? `담당자 메일 표 값(${esc(md(D.mxManual.asOf))} 아침 메일)` : '담당자가 손으로 넣는 칸(메일 값 없음)'}.<br>과부족 % = 월차 대비. 실적기준 = 실적 − 월차 · 진행기준 = 실적 + 재공 + 하차장 + 제품창고 + 진행 − 월차 · 투입기준 = 진행기준 + 미출강 + 투입(메일 표 식 그대로 — 제품창고가 재공에도 들어 있어 두 번 더해집니다).</p>`;
  }
  async function unlock(pw) {
    try { const e = await GP.latest('pan_rows.enc.json'); if (!e) throw new Error('자료 없음'); const P = await GP.decryptJSON(e, pw); if (!P.daily) throw new Error('자료 없음');
      try { localStorage.setItem(PW_KEY, pw); } catch (x) { /* 무시 */ }
      $('dp-lock').hidden = true; $('dp-main').hidden = false; draw(P.daily);
    } catch (e) { $('dp-lock').querySelector('h2').textContent = '분석 암호'; $('dp-form').hidden = false; $('dp-lmsg').textContent = '암호가 맞지 않거나 자료를 못 읽었습니다'; }
  }
  $('dp-form').addEventListener('submit', (e) => { e.preventDefault(); unlock($('dp-pw').value); });
  let pw0 = ''; try { pw0 = localStorage.getItem(PW_KEY) || ''; } catch (e) { /* 무시 */ }
  if (pw0) unlock(pw0); else { $('dp-lock').querySelector('h2').textContent = '분석 암호'; $('dp-form').hidden = false; }
})();
