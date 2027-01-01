/* 도금 생산 캘린더(오늘 ~ 오늘+13일이 속한 달 말일, 10/30 사용자 '11월 상세'): published/cg_calendar.enc.json (tools/cg_calendar.py)
   10/28 사용자 '전부 진행': 주문진도 ↔ MES ↔ 작업지시 순서를 계약번호-행번 하나로: 라인 × 14일, 칸 = 확정(현장 작업지시) · 편성(소재 있음) · 예상(입고 예정)
   수요일 오전 = 다음 주(수~화, 생산주) 확정 저장(암호화 → Supabase cgl_week_confirm) → 다음 날부터 준수율 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PW_KEY = 'cgl-analysis-pw', WHO_KEY = 'cgl-who', RK_KEY = 'cgl-cal-risk';
  const SB = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_week_confirm';
  const KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';      // 공개용 키(이 표 권한 = 읽기·추가만). 비밀 키는 넣지 말 것
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n1 = (v) => (v == null || isNaN(v) ? '-' : (+v).toLocaleString('ko-KR', { maximumFractionDigits: 1 }));   // 250.0 → 250
  const n0 = (v) => (v == null || isNaN(v) ? '-' : Math.round(v).toLocaleString('ko-KR'));
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const dt = (s) => new Date(s + 'T00:00:00');
  const md = (s) => (s ? `${+String(s).slice(5, 7)}/${+String(s).slice(8, 10)}` : '');
  const mdw = (s) => `${md(s)}(${DOW[dt(s).getDay()]})`;
  const LINES = ['1CGL', '2CGL'];
  let O = null, PW = '', rk = 'win', MOVES = [], SWAP = true, NRM = null;
  // 날이 넘치면 항상 필요일 늦은 주문을 빼서 아래 목록으로(10/28 사용자 '넣다 뺐다' · 「밀기」 선택은 고르기 전엔 바뀌는 게 없어 헷갈림 → 뺌)
  const MV_KEY = () => 'cgl-cal-moves|' + O.asOf;               // 옮기기 임시본(이 브라우저): '다음 주 확정'을 눌러야 저장
  const compat = (df, f) => !!f && (f === df || String(f).split('-')[0] === df || (f === 'AZ·MAC' && (df === 'AZ' || df === 'MAC')));
  const KD = { 확정: '작업지시', 편성: '소재 있음', 예상: '입고 예정' };   // 화면에 보이는 이름(10/28 사용자 '편성·예상이 뭐야')
  const cellOf = (ln, d) => O.lines[ln][O.days.indexOf(d)];
  const r1 = (v) => Math.round(v * 10) / 10;
  /* 날짜 안 순서(10/28 재질 규칙 반영): 작업지시는 MES 순서 그대로, 나머지는 재질(등급)끼리 묶고 → 넓은 폭 → 좁은 폭, 같은 폭은 얇은 것 먼저.
     등급 차례는 바로 못 잇는 짝이 붙지 않게(10/29 공정출하 회신 반영): AZ·AL = EDDQ → DDQ → DQ → LFQ → CQ → Gr.E 극저 → Gr.B → Gr.E 저탄 → Gr.C → Gr.D,
     PosMAC = EDDQ → DDQ → DQ → LFQ → CQ → Gr.C → Gr.B → Gr.D → Gr.E 극저 → Gr.E 저탄 (CQ와 Gr.E 저탄 사이엔 Gr.E 극저) */
  const GRANK = { AZ: { EDDQ: 0, DDQ: 1, DQ: 2, LFQ: 2.5, CQ: 3, GRE: 4, GRB: 5, GREL: 6, GRC: 7, GRD: 8 }, MAC: { EDDQ: 0, DDQ: 1, DQ: 2, LFQ: 2.5, CQ: 3, GRC: 4, GRB: 5, GRD: 6, GRE: 7, GREL: 8 } };
  const gRank = (fam, g) => { const R = GRANK[String(fam || '').startsWith('MAC') ? 'MAC' : 'AZ']; return g && R[g] != null ? R[g] : 4.5; };
  const rk3 = (x) => (x.kind === '확정' ? 0 : x.w10 ? 1 : 2);   // 1030 작업지시 → 1010 순서안(작업지시 순서 화면 제안 순서) → 나머지
  const sortDay = (a, fam) => a.sort((x, y) => rk3(x) - rk3(y) || (x.kind === '확정' ? (x.seq || 0) - (y.seq || 0) : x.w10 ? x.w10 - y.w10 : gRank(fam, x.grade) - gRank(fam, y.grade) || (y.wdt || 0) - (x.wdt || 0) || (x.thk || 9) - (y.thk || 9)));
  /* 24시간 연속 가동 = 라인마다 한 줄로 이어진 생산 순서(10/28 사용자 '도금은 24시간이라 옮기면 캐파 초과·규칙 못 지키는 날도 있다').
     순서를 날짜별 능력으로 잘라 칸에 담음. 옮기기 = 고른 날 맨 앞에 끼워 넣기 → 뒤 주문이 순서대로 밀림(능력 초과 없음).
     못 들어가는 칸: 강종 다름(M/C 전후) · 입고 전 소재 · 라인 정지 → 그 조각은 다음 맞는 날로 */
  const END = () => md(O.days[O.days.length - 1]);           // 창 끝(월말)
  const lnOf = (i, def) => (i.pline === '공용' || i.xline ? LINES : [def]);   // 옮길 수 있는 라인: 공용·라인 간 이동(AL) 주문은 두 라인
  const fits = (p, c, d) => c.cap >= 1 && compat(c.fam, p.fam) && !(p.sts && !c.sts) && !(p.kind === '예상' && p.avail && p.avail > d) && !(p.pin && p.pin > d);
  function slice(ln, fixed, seq) {
    const cells = fixed[ln].map((c) => Object.assign({}, c, { items: c.items.slice() }));
    let rest = seq.map((p) => Object.assign({}, p));
    const out = [];
    let carry = [];                                           // 고정(작업지시·순서안)도 시간 넘치면 뒤쪽부터 다음 날 앞으로(11/12 사용자)
    cells.forEach((c, di) => {
      const d = O.days[di], keep = [];
      if (carry.length) c.items = carry.map((x) => Object.assign({}, x, { day: d, carried: 1 })).concat(c.items);
      carry = [];
      { const tq = (p) => tphOf(ln, p), HH = c.hAvail != null ? c.hAvail : (c.cap >= 1 ? 24 : 0);
        let h = c.items.reduce((a, i) => a + i.t / tq(i), 0);
        while (h > HH + 0.05 && c.items.length) {
          const it = c.items[c.items.length - 1], over = (h - HH) * tq(it);
          if (over < it.t - 0.05) { carry.unshift(Object.assign({}, it, { t: r1(over) })); it.t = r1(it.t - over); h = HH; }
          else { carry.unshift(c.items.pop()); h -= it.t / tq(it); }
        } }
      /* 11/12 사용자 '넘치면 다음 날로 넘겨야지': 하루 채우기 = 시간 기준(주문마다 실적 T/Hr, 같은 두께·폭). 가동 가능 시간 다 차면 나머지는 다음 날로 */
      const tp = (p) => tphOf(ln, p), H = c.hAvail != null ? c.hAvail : (c.cap >= 1 ? 24 : 0);
      let leftH = H - c.items.reduce((a, i) => a + i.t / tp(i), 0);
      for (const p of rest) {
        if (leftH * tp(p) < 0.5 || !fits(p, c, d)) { keep.push(p); continue; }
        const t = Math.min(leftH * tp(p), p.t);
        if (t < p.t - 0.05) keep.push(Object.assign({}, p, { t: r1(p.t - t) }));
        const x = Object.assign({}, p, { t: r1(t), day: d });
        c.items.push(x); out.push(x); leftH -= t / tp(p);
      }
      rest = keep;
    });
    carry.concat(rest).forEach((p) => out.push(Object.assign(p, { day: null })));
    return { cells, seq: out, out: rest };
  }
  function simulate(moves) {
    const fixed = {}, seqs = {}, res = {};
    LINES.forEach((ln) => {
      // 고정 = 1030 작업지시 + 1010 순서안(작업지시 순서 화면 제안: 현장 순서라 강종이 그날 계획과 달라도 그 자리, 10/29: M/C 날 앞 강종 코일이 뒤 날로 밀려 하루씩 어긋나던 것 고침)
      fixed[ln] = O.base[ln].map((c) => Object.assign({}, c, { items: c.items.filter((i) => i.kind === '확정' || i.w10) }));
      seqs[ln] = [];
      O.base[ln].forEach((c, di) => {                         // 처음 순서 = 날짜 순, 같은 날은 필요일 빠른 것 먼저(밀릴 때 덜 급한 것이 밀림)
        const non = c.items.filter((i) => i.kind !== '확정' && !i.w10).map((i) => Object.assign({}, i, { day: O.days[di], d0: O.days[di] }));
        non.sort((a, b) => String(a.need || '9').localeCompare(String(b.need || '9')));
        seqs[ln].push(...non);
      });
      res[ln] = slice(ln, fixed, seqs[ln]); seqs[ln] = res[ln].seq;
    });
    const posOf = (q, f) => { const i = q.findIndex(f); return i < 0 ? q.length : i; };
    const nextDay = (d) => O.days[O.days.indexOf(d) + 1] || '9999';
    const removed = [];                                      // 뺀 주문(달력에서 빠져 아래 목록으로): 넣다 뺐다(10/28 사용자)
    const displace = (ln, d, need, why, except) => {        // 그 날이 넘치는 만큼 필요일 늦은 주문부터 빼서 목록으로(작업지시·직접 놓은 주문은 안 뺌)
      const c = res[ln] && res[ln].cells[O.days.indexOf(d)];
      if (!c) return;
      let rem = need - Math.max(0, c.cap - c.items.reduce((a, i) => a + i.t, 0));
      c.items.filter((i) => i.kind !== '확정' && i.con !== except && !i.pin).sort((a, b) => String(b.need || '9').localeCompare(String(a.need || '9'))).forEach((it) => {
        if (rem < 0.5) return;
        const q = seqs[ln], k = q.findIndex((p) => p.con === it.con && p.kind === it.kind && p.day === d);
        if (k < 0) return;
        const p = q[k], t = Math.min(rem, p.t);
        if (t < p.t - 0.05) p.t = r1(p.t - t); else q.splice(k, 1);
        removed.push(Object.assign({}, p, { t: r1(t), day: null, pin: null, moved: null, why, fromD: d, fromL: ln }));
        rem -= t;
      });
    };
    const swapOn = (m) => m.swap !== false;                 // 기본 = 빼서 목록으로(옛 저장본은 swap 칸이 없음 → 빼기)
    (moves || []).forEach((m) => {
      if (m.op === 'add') {                                  // 칸에 못 들어간 주문을 고른 날 맨 앞에 넣기
        const tq = seqs[m.tl];
        if (!tq || !m.item) { m.bad = true; return; }
        m.bad = false;
        if (swapOn(m)) displace(m.tl, m.td, m.t, `뺌: ${m.con} ${n0(m.t)}t 넣느라`, m.con);
        tq.splice(posOf(tq, (x) => x.day === null || x.day >= m.td), 0, Object.assign({}, m.item, { t: m.t, added: true, pin: m.td }));
        res[m.tl] = slice(m.tl, fixed, tq); seqs[m.tl] = res[m.tl].seq;
        return;
      }
      if (m.op === 'remove') {                               // 직접 빼기 → 목록으로
        const q = seqs[m.fl] || [], k = q.findIndex((p) => p.con === m.con && p.kind === m.kind && p.day === m.fd);
        if (k < 0) { m.bad = true; return; }
        m.bad = false;
        const p = q[k], t = Math.min(m.t, p.t);
        if (t < p.t - 0.05) p.t = r1(p.t - t); else q.splice(k, 1);
        removed.push(Object.assign({}, p, { t: r1(t), day: null, pin: null, moved: null, why: '직접 뺌', fromD: m.fd, fromL: m.fl }));
        res[m.fl] = slice(m.fl, fixed, q); seqs[m.fl] = res[m.fl].seq;
        return;
      }
      if (m.op === 'set') {                                  // 이 날 이 주문 톤 바꾸기: 줄이면 나머지는 다음 날부터, 늘리면 같은 주문의 뒤쪽 물량을 당겨 옴
        const q = seqs[m.fl] || [], k = q.findIndex((p) => p.con === m.con && p.kind === m.kind && p.day === m.fd);
        if (k < 0) { m.bad = true; return; }
        m.bad = false;
        const p = q.splice(k, 1)[0], old = p.t;
        let rest = null;
        if (m.t < old - 0.05) { rest = Object.assign({}, p, { t: r1(old - m.t), pin: nextDay(m.fd) }); p.t = m.t; }
        else if (m.t > old + 0.05) {
          let need = m.t - old;
          q.filter((x) => x.con === m.con && x.kind === m.kind).sort((x, y) => String(y.day || '9').localeCompare(String(x.day || '9'))).forEach((x) => {
            if (need < 0.05) return;
            const take = Math.min(need, x.t); x.t = r1(x.t - take); need -= take;
          });
          for (let i = q.length - 1; i >= 0; i--) if (q[i].t < 0.05) q.splice(i, 1);
          p.t = r1(m.t - need); m.short = need >= 0.05 ? r1(need) : 0;
          if (swapOn(m)) displace(m.fl, m.fd, p.t - old, `뺌: ${m.con} 톤 늘리느라`, m.con);
        }
        Object.assign(p, { edited: { from: old }, pin: m.fd });
        q.splice(posOf(q, (x) => x.day === null || x.day >= m.fd), 0, p);
        if (rest) q.splice(posOf(q, (x) => x.day === null || x.day > m.fd), 0, rest);
        res[m.fl] = slice(m.fl, fixed, q); seqs[m.fl] = res[m.fl].seq;
        return;
      }
      const q = seqs[m.fl] || [], k = q.findIndex((p) => p.con === m.con && p.kind === m.kind && p.day === m.fd);
      if (k < 0 || !seqs[m.tl]) { m.bad = true; return; }
      m.bad = false;
      const p = q[k];
      let mv;
      if (m.t < p.t - 0.05) { p.t = r1(p.t - m.t); mv = Object.assign({}, p, { t: m.t }); } else { mv = p; q.splice(k, 1); }
      Object.assign(mv, { moved: { fd: m.fd, fl: m.fl }, pin: m.td });
      if (swapOn(m)) displace(m.tl, m.td, mv.t, `뺌: ${m.con} ${n0(mv.t)}t 옮겨 오느라`, m.con);
      const tq = seqs[m.tl];
      let at = tq.findIndex((x) => x.day === null || x.day >= m.td);
      if (at < 0) at = tq.length;
      tq.splice(at, 0, mv);
      [...new Set([m.fl, m.tl])].forEach((ln) => { res[ln] = slice(ln, fixed, seqs[ln]); seqs[ln] = res[ln].seq; });
    });
    res._removed = removed;
    return res;
  }
  function lastDay(res) {                                    // 계약번호-행번 → 마지막 생산일(2주 밖이면 '9')
    const m = {};
    LINES.forEach((ln) => res[ln].seq.forEach((p) => { const d = p.day || '9'; if (!m[p.con] || d > m[p.con]) m[p.con] = d; }));
    return m;
  }
  const tphOf = (ln, i) => {                                  // cg_wo_sequence.speed 와 같은 표(라인|두께 0.1|폭 100 → t/hr)
    const S = O.speed || {}, th = +i.thk || 0.6, wd = +i.wdt || 1200;
    return Math.max(5, S[`${ln}|${(Math.trunc(th * 10) / 10).toFixed(1)}|${Math.floor(wd / 100) * 100}`] || S[ln] || 30);
  };
  function recalc(c) {
    const s2 = { 확정: 0, 편성: 0, 예상: 0 }, g = {};
    c.items.forEach((i) => { s2[i.kind] += i.t; g[i.grp || '?'] = (g[i.grp || '?'] || 0) + i.t; });
    c.conf = s2.확정; c.plan = s2.편성; c.fcst = s2.예상;
    const fill = s2.확정 + s2.편성 + s2.예상;
    c.gap = c.cap - fill >= 0.5 ? r1(c.cap - fill) : 0;
    c.grp = Object.fromEntries(Object.entries(g).sort((a, b) => b[1] - a[1]));
    c.late = c.items.filter((i) => i.late).length;
    c.lateE = c.items.filter((i) => i.late && i.exp && (i.dept || i.arr)).length;   // 출항일 넘김(필요 생산일 = 출항 − 1일, 10/29)
    c.hrs = r1(c.items.reduce((s, i) => s + i.t / tphOf(c.line, i), 0));   // 이 칸 주문을 T/Hr(같은 두께·폭 2026년 실적)로 돌리는 시간
    if (c.hAvail != null) { const lh = c.hAvail - c.hrs; c.gap = lh >= 0.5 && fill > 0 ? r1(lh * fill / Math.max(0.1, c.hrs)) : lh >= 0.5 ? r1(c.cap - fill) : 0; }   // 빈칸 = 남은 가동 시간 × 그날 평균 속도(시간 기준 채우기와 맞춤)
    c.mvIn = c.items.filter((i) => i.moved).length;
    c.flag = c.flag0; c.flagS = c.flagS0; c.why = c.why0;
    const seq = c.items.filter((i) => i.kind !== '확정' && i.grade);   // 날짜 안 순서(재질 차례)대로 이었을 때 바로 못 잇는 짝이 남으면 = 사이에 다른 재질이 필요
    for (let k = 1; k < seq.length; k++) {
      const h = hard(c.line || '', seq[k - 1], seq[k], c.fam);
      if (h.startsWith('재질') && !c.flag) {
        const br = bridge(seq[k - 1].grade, seq[k].grade);
        c.flag = `${h}: 사이에 ${br} 필요(그날 없음) · ${br} 주문을 이 날로 당기기`; c.flagS = h.replace(' 연속 불가', ` 사이 ${br} 필요`);
        break;
      }
    }
    if (c.mvOut && c.gap) c.why = '옮긴 뒤 이 강종으로 채울 주문이 없음';
  }
  function applyMoves() {
    const res = simulate(MOVES), L0 = lastDay(simulate([])), L1 = lastDay(res);
    O.lines = {}; O.out = {};
    LINES.forEach((ln) => {
      O.lines[ln] = res[ln].cells.map((c, di) => {
        const d = O.days[di];
        c.flag0 = O.base[ln][di].flag; c.flagS0 = O.base[ln][di].flagS; c.why0 = O.base[ln][di].why;
        c.items.forEach((i) => {
          if (i.kind === '확정') return;
          i.late = !!(i.need && i.need >= O.asOf && i.need < d);
          i.shift = !i.moved && L1[i.con] !== L0[i.con] ? (L1[i.con] > L0[i.con] ? '뒤로 순연' : '앞당겨짐') : '';
        });
        c.mvOut = MOVES.filter((m) => !m.bad && m.fl === ln && m.fd === d).length;
        c.line = ln; sortDay(c.items, c.fam); recalc(c);
        return c;
      });
      O.out[ln] = res[ln].out.filter((p) => p.t >= 0.5);
    });
    O.removed = res._removed || [];
    const nrm = O.removed.length + LINES.reduce((s, l) => s + O.out[l].length, 0);   // 새로 빠진 주문이 생기면 아래 목록을 「제외 주문」 탭으로
    if (NRM != null && nrm > NRM) rk = 'rm';
    NRM = nrm;
    O.byCon = {};                                            // 계약번호-행번 → 2주 안 날짜별 톤 + 2주 밖(한 계약의 코일 전체량을 날짜별로 나눠 봄)
    LINES.forEach((ln) => {
      O.lines[ln].forEach((c) => c.items.forEach((i) => { const m = (O.byCon[i.con] = O.byCon[i.con] || { days: [], out: 0 }); m.days.push([ln, c.d, i.t]); }));
      O.out[ln].forEach((p) => { const m = (O.byCon[p.con] = O.byCon[p.con] || { days: [], out: 0 }); m.out += p.t; });
    });
  }
  /* 작업 규칙(docs/13, cg_wo_sequence 관문과 같은 값): 앞뒤 두께 차 0.3mm(2CGL 0.4t 미만 0.2) · 두께비 1.3배 · 2CGL 후처리 같은 층 다른 약액 바로 이음 금지.
     폭은 넓은 폭 → 좁은 폭, 넓힘 한도(모든 강종 300mm) 넘으면 새 단위(허용). 계약 단위 근사: 코일 단위 최종 확인은 작업지시 순서 화면 */
  const TRT_NO = { '2CGL': [['KX', 'IX'], ['TX', 'SX', 'RX', 'QX', 'MX', 'GX', 'DP', 'DA', 'BX', 'BP'], ['LX', 'NX']] };
  const tg = (l, c) => (TRT_NO[l] || []).findIndex((g) => g.includes(c));
  // 바로 못 잇는 재질 짝(10/29 공정출하 회신, cg_wo_sequence.MAT_NO_DIRECT 와 같은 값). GREL = Gr.E 저탄(소재강종 CSP1-FL), GRE = Gr.E 극저(CSP570-HG)
  const GRE_DQ = ['GRE', 'GREL'].flatMap((e) => ['DQ', 'DDQ', 'EDDQ'].map((q) => [e, q]));
  const MAT_NO = { AZ: [['CQ', 'EDDQ'], ['CQ', 'GREL'], ['GRC', 'EDDQ'], ['GRD', 'EDDQ'], ['GRE', 'LFQ'], ['GREL', 'LFQ'], ...GRE_DQ],
    MAC: [['GRC', 'LFQ'], ['GRC', 'DQ'], ['GRC', 'DDQ'], ['GRC', 'EDDQ'], ['CQ', 'DDQ'], ['CQ', 'EDDQ'], ['CQ', 'GREL'], ...GRE_DQ] };
  const bridge = (a, b) => { const s = [a, b].sort().join('|'); return { 'CQ|GREL': 'Gr.E 극저', 'CQ|EDDQ': 'DQ·DDQ', 'CQ|DDQ': 'DQ' }[s] || '다른 재질'; };
  const GRN = { CQ: 'CQ', DQ: 'DQ', DDQ: 'DDQ', EDDQ: 'EDDQ', LFQ: 'LFQ', GRC: 'Gr.C', GRD: 'Gr.D', GRE: 'Gr.E 극저', GREL: 'Gr.E 저탄', GRB: 'Gr.B' };
  function hard(l, a, b, fam) {
    if (a.grade && b.grade && a.grade !== b.grade && fam) {   // 재질 온도: 바로 못 잇는 짝(올리든 내리든)
      const f = String(fam).startsWith('MAC') ? 'MAC' : fam === 'AZ' ? 'AZ' : '';
      if ((MAT_NO[f] || []).some(([p, q]) => (a.grade === p && b.grade === q) || (a.grade === q && b.grade === p))) return `재질 ${GRN[a.grade] || a.grade}↔${GRN[b.grade] || b.grade} 연속 불가`;
    }
    if (!a.thk || !b.thk) return '';
    const lim = l === '2CGL' && Math.min(a.thk, b.thk) < 0.4 ? 0.2 : 0.3, d2 = Math.abs(a.thk - b.thk), r = Math.max(a.thk, b.thk) / Math.min(a.thk, b.thk);
    if (d2 > lim + 1e-6) return `두께 ${a.thk.toFixed(2)}↔${b.thk.toFixed(2)}(차 ${d2.toFixed(2)}mm > ${lim})`;
    if (r > 1.3 + 1e-6) return `두께 ${a.thk.toFixed(2)}↔${b.thk.toFixed(2)}(${r.toFixed(2)}배 > 1.3)`;
    const g = tg(l, a.aft);
    if (g >= 0 && a.aft !== b.aft && g === tg(l, b.aft)) return `후처리 ${a.aft}→${b.aft} 같은 층`;
    return '';
  }
  function daySeq(l, items, fam) {                          // 현장 방식 순서(넓은 폭부터, 규칙 지키는 것 중 가장 가까운 폭, 없으면 새 단위)
    const rest = items.filter((i) => i.thk && i.wdt).map((i) => ({ thk: +i.thk, wdt: +i.wdt, aft: i.aft, fam: i.fam, grade: i.grade }));
    if (!rest.length) return [];
    rest.sort((a, b) => b.wdt - a.wdt);
    const out = [rest.shift()];
    while (rest.length) {
      const cur = out[out.length - 1], okAll = rest.filter((x) => !hard(l, cur, x, fam)), same = okAll.filter((x) => (x.grade || '') === (cur.grade || ''));
      const ok = same.length ? same : okAll, lim = 300;   // 폭 넓힘 한도 전 강종 300mm(10/29) · 같은 재질 먼저(폭보다 재질), 없으면 규칙 지키는 것
      const nx = ok.filter((x) => x.wdt <= cur.wdt + lim).sort((a, b) => b.wdt - a.wdt)[0] || ok.sort((a, b) => b.wdt - a.wdt)[0]
        || rest.slice().sort((a, b) => Math.abs(a.thk - cur.thk) - Math.abs(b.thk - cur.thk))[0];
      rest.splice(rest.indexOf(nx), 1); out.push(nx);
    }
    return out;
  }
  function ruleOk(it, l, d) {                                // 그날 순서 어딘가에 앞뒤 규칙을 지키며 끼울 자리가 있나
    if (!it.thk) return '';
    const c0 = cellOf(l, d), sq = daySeq(l, c0.items.filter((i) => i.con !== it.con), c0.fam), x = { thk: +it.thk, wdt: +it.wdt, aft: it.aft, grade: it.grade };
    if (!sq.length) return '';
    for (let k = 0; k <= sq.length; k++) if ((!sq[k - 1] || !hard(l, sq[k - 1], x, c0.fam)) && (!sq[k] || !hard(l, x, sq[k], c0.fam))) return '';
    const mat = sq.map((q) => hard(l, q, x, c0.fam)).find((h) => h.startsWith('재질'));
    if (mat && sq.every((q) => hard(l, q, x, c0.fam))) return `${mat}(그날 ${[...new Set(sq.map((q) => GRN[q.grade] || q.grade || '?'))].join('·')})`;
    const th = sq.map((q) => q.thk), lim = l === '2CGL' && x.thk < 0.4 ? 0.2 : 0.3;
    const lo = Math.max(x.thk / 1.3, x.thk - lim), hi = Math.min(x.thk * 1.3, x.thk + lim);
    const nearAft = sq.some((q) => !hard(l, q, Object.assign({}, x, { aft: q.aft })));
    return nearAft ? `후처리 ${x.aft}와 같은 층 다른 약액이 앞뒤에 옴` : `그날 두께 ${Math.min(...th).toFixed(2)}~${Math.max(...th).toFixed(2)}t: ${x.thk.toFixed(2)}t 앞뒤에 올 ${lo.toFixed(2)}~${hi.toFixed(2)}t 없음(두께 차 ${lim}mm·1.3배)`;
  }
  function check(it, ln, tl, td) {                           // 옮길 수 있나 + 안 되면 가장 가까운 가능한 날(강종·소재·라인·작업 규칙 모두)
    const c = cellOf(tl, td), why = [];
    if (c.cap < 1) why.push('라인 정지');
    else if (c.cap - (c.conf || 0) < 0.5) why.push('이 날은 MES 작업지시 코일로 능력 소진');
    else if (!compat(c.fam, it.fam)) why.push(`${c.fam} 가동일(${it.fam} 주문은 M/C 없이 불가)`);
    else if (it.sts && !c.sts) why.push('AL-STS 생산일 아님(재계획 AL-STS 날에만)');
    if (it.kind === '예상' && it.avail && it.avail > td) why.push(`소재 투입 ${md(it.avail)}부터`);
    if (!why.length) { const r = ruleOk(it, tl, td); if (r) why.push(`작업 규칙: ${r}`); }
    if (!why.length) return { ok: true };
    const lines = lnOf(it, tl);
    const cand = [];
    lines.forEach((l) => O.days.forEach((d) => { const cc = cellOf(l, d); if (fits(Object.assign({}, it, { pin: null }), cc, d) && cc.cap - (cc.conf || 0) >= 0.5 && !(l === ln && d === it.day0) && !ruleOk(it, l, d)) cand.push([Math.abs(dt(d) - dt(td)), d < td ? 0 : 1, l, d]); }));
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const bef = cand.find((x) => x[3] < td), aft = cand.find((x) => x[3] > td);
    return { ok: false, why: why.join(' · '), alt: [bef, aft].filter(Boolean).map((x) => [x[2], x[3]]) };
  }
  function preview(op) {                                     // 바꾸면 무엇이 달라지나: 생산될 날 · 밀리는/당겨지는 주문 · 신규 지연 주문 · 2주 밖으로 밀림
    const cur = simulate(MOVES), nxt = simulate([...MOVES.map((m) => Object.assign({}, m)), Object.assign({}, op)]);
    const a = lastDay(cur), b = lastDay(nxt), late = (res) => { const m = {}; LINES.forEach((l) => res[l].seq.forEach((p) => { if (p.need && p.need >= O.asOf && (p.day === null || p.need < p.day)) m[p.con] = p; })); return m; };
    const la = late(cur), lb = late(nxt);
    const pushed = Object.keys(b).filter((k) => k !== op.con && b[k] > (a[k] || '0')), pulled = Object.keys(b).filter((k) => k !== op.con && a[k] && b[k] < a[k]);
    const newLate = Object.keys(lb).filter((k) => !la[k] && k !== op.con).map((k) => lb[k]);
    const outT = (res) => LINES.reduce((s2, l) => s2 + res[l].out.reduce((x, p) => x + p.t, 0), 0);
    const td = op.op === 'set' ? op.fd : op.td;
    const land = LINES.flatMap((l) => nxt[l].seq.filter((p) => p.con === op.con && p.pin === td && (p.moved || p.added || p.edited)).map((p) => [p.day, p.t]));
    const rk2 = (r) => r.con + '|' + r.why + '|' + r.fromD, had = new Set((cur._removed || []).map(rk2));
    const disp = (nxt._removed || []).filter((r) => !had.has(rk2(r)));
    disp.forEach((r) => { if (r.need && !newLate.some((x) => x.con === r.con)) newLate.push(r); });   // 빠지면 2주 안에 못 만듦 → 필요일 넘김
    return { pushed: pushed.length, pulled: pulled.length, newLate, outDiff: outT(nxt) - outT(cur), land: land[0] && land[0][0], landT: land[0] && land[0][1], disp };
  }
  function dispTxt(L) {                                      // 빠지는 주문을 주문서(계약번호)로 묶어 한 줄로
    const m = new Map();
    L.forEach((r) => { const no = r.con.split('-').slice(0, -1).join('-') || r.con, o = m.get(no) || { no, n: new Set(), t: 0, need: r.need }; o.n.add(r.con); o.t += r.t; if (r.need && (!o.need || r.need < o.need)) o.need = r.need; m.set(no, o); });
    return [...m.values()].map((o) => `<b>${esc(o.no)}</b>${o.n.size > 1 ? ` 행 ${o.n.size}개` : `-${esc([...o.n][0].split('-').pop())}`} ${n0(o.t)}t <span class="sub">필요 ${md(o.need) || '-'}</span>`).join(' · ');
  }
  const pvText = (P) => `${P.land ? `${mdw(P.land)} 생산${P.landT ? ` ${n0(P.landT)}t` : ''}` : END() + '까지 미편성'}`
    + (P.disp && P.disp.length ? `<div class="dsp">⚠ 이 날에서 빠지는 주문 ${n0(P.disp.reduce((a, r) => a + r.t, 0))}t(아래 목록으로): ${dispTxt(P.disp)}</div>` : '')
    + `${''}${P.pushed ? ` · 뒤 주문 ${P.pushed}건 순연` : ''}${P.pulled ? ` · ${P.pulled}건 앞당겨짐` : ''}${!P.pushed && !P.pulled ? ' · 다른 주문 날짜 변화 없음' : ''}`
    + (P.newLate.length ? ` · <span class="no">신규 지연 주문 ${P.newLate.length}건: ${P.newLate.slice(0, 4).map((p) => `${esc(p.con)}(필요 ${md(p.need)})`).join(', ')}${P.newLate.length > 4 ? ' …' : ''}</span>` : ' · 신규 지연 주문 없음')
    + (P.outDiff >= 1 ? ` · <span class="no">${END()} 뒤로 ${n0(P.outDiff)}t 순연</span>` : '');
  let CONF = null, SAVED = null;                             // 이번 확정본(다음 주) · 저장된 수정 내역(바뀐 게 있는지 비교)
  const cleanMoves = () => MOVES.filter((m) => !m.bad).map((m) => { const x = Object.assign({}, m); delete x.bad; delete x.short; return x; });
  const dirty = () => SAVED === null ? MOVES.length > 0 : JSON.stringify(cleanMoves()) !== SAVED;
  async function loadConfirm() {
    try {
      const nw = nextWeek(), r = await fetch(`${SB}?select=id,at,who,week,payload&week=eq.${nw[0]}&order=id.desc&limit=20`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
      const rows = r.ok ? await r.json() : [];
      for (const x of rows) {                                 // 11/11: 컬러 확정(작업 순서 화면, 본문 plant 'cc')도 같은 표: 도금 것만(plant 없음 = 도금)
        let p2; try { p2 = await GP.decryptJSON(JSON.parse(x.payload), PW); } catch (e) { continue; }
        if ((p2.plant || 'cg') !== 'cg') continue;
        return { at: x.at, who: x.who, asOf: p2.asOf, moves: p2.moves || [] };
      }
      return null;
    } catch (e) { return null; }
  }
  const saveMoves = () => { try { localStorage.setItem(MV_KEY(), JSON.stringify(MOVES)); } catch (e) { /* 무시 */ } };
  try { rk = localStorage.getItem(RK_KEY) || 'win'; } catch (e) { /* 무시 */ }

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const wedOf = (s) => { const x = dt(s); x.setDate(x.getDate() - ((x.getDay() + 4) % 7)); return iso(x); };   // 그 날이 속한 생산주(수~화)의 수요일
  function nextWeek() {                                     // 다음 생산주 수~화(11/11 회의 '월 → 수요일로 바꿔야지': 작업 순서 화면과 같은 주, 수요일이면 다음 수요일부터)
    const m = dt(wedOf(O.asOf)); m.setDate(m.getDate() + 7);
    return Array.from({ length: 7 }, (_, i) => { const d = new Date(m); d.setDate(m.getDate() + i); return iso(d); });
  }
  function weeks() {                                        // 창(오늘~월말)을 생산주(수~화)로 나눔: [주 수요일, 그 주 날짜들]
    const W = [];
    O.days.forEach((d) => { const w = wedOf(d); if (!W.length || W[W.length - 1][0] !== w) W.push([w, []]); W[W.length - 1][1].push(d); });
    return W;
  }
  const GACT = { 도금수출: '수출', 도금국내: '국내', 자동차내수: '자동차', 자동차수출: '자동차' };   // 실적 그룹 이름 → 칸 이름(앞날 칸과 같게)
  const top = (o, min) => Object.entries(o || {}).filter(([, v]) => v >= min).sort((a, b) => b[1] - a[1]);
  function pastCell(a, ln, d) {                              // 지난 날 칸 = 앞날 칸과 같은 양식(강종 칩 + 톤 · 막대 = 실적 · 판매그룹 톤): 누르지 않음
    if (!a) return `<button type="button" class="cell sc pcell" tabindex="-1" title="${mdw(d)} ${ln} 실적 자료 없음(다음 날 아침 들어옴)"><div class="sc-r1"><span class="tv">–</span></div></button>`;
    const F = top(a.fam, 0.5), G = top(a.grp, 0.5);
    return `<button type="button" class="cell sc pcell" tabindex="-1" title="${mdw(d)} ${ln} 생산 실적(MES, 더미 제외) ${n0(a.t)}t · ${F.map(([f, v]) => `${f} ${n0(v)}`).join(' · ')} · ${G.map(([g, v]) => `${g} ${n0(v)}`).join(' · ')}">`
      + `<div class="sc-r1"><span class="sc-ch">${F.slice(0, 2).map(([f]) => famCh(f)).join('')}</span><span class="tv">${n0(a.t)}<small>t</small></span></div>`
      + '<div class="sc-bar"><i class="sk0" style="width:100%"></i></div><div class="sc-h"><b>실적</b></div>'
      + `<div class="gl">${G.slice(0, 3).map(([g, v]) => `<span>${esc(g)} ${n0(v)}</span>`).join('')}</div></button>`;
  }
  const famCh = (f) => (f ? `<span class="fam fam-${f === 'AL-STS' ? 'STS' : esc(String(f).split('-')[0].replace(/[^A-Z]/g, ''))}">${esc(f)}</span>` : '');
  // AL-STS(11/13 사용자): 재계획에 그날 AL-STS 가 있으면 청록 칩 + 예약(판매계획 물량: 주문은 D-3 확정) 톤 한 줄
  const stsOf = (ln, d) => { const x = (O.sts || {})[`${ln}|${d}`]; return x && x.t >= 0.5 ? x : null; };
  const stsCh = (ln, d, fam) => { const x = stsOf(ln, d); return x && fam !== 'AL-STS' ? `<span class="fam fam-STS" title="${esc(`AL-STS ${n0(x.t)}t`)}">AL-STS</span>` : ''; };
  const stsLn = (ln, d) => { const x = stsOf(ln, d); return x && x.res >= 0.5 ? `<div class="sts"><span>AL-STS 예약</span> <span>${n0(Math.min(x.res, x.t))}t</span> <span>(D-3 확정)</span></div>` : ''; };
  const stsTip = (ln, d) => { const x = stsOf(ln, d); if (!x) return ''; const r = Math.min(x.res || 0, x.t); return ` · AL-STS ${n0(x.t)}t${r >= 0.5 ? ` (예약 ${n0(r)}${x.t - r >= 0.5 ? ` · 주문 ${n0(x.t - r)}` : ''}: 주문 D-3 확정)` : ' (주문)'}`; };

  function summary() {
    const S = O.summary, tot = (k) => LINES.reduce((s, l) => s + (S[l][k] || 0), 0);
    const win = O.risk.filter((r) => !r.od);
    // 재계획 강종 vs MES 작업지시 코일(예상 시각)이 다른 날
    const dset = new Set(), parts = [];
    LINES.forEach((l) => {
      const A = S[l].mis || [];
      if (!A.length) return;
      A.forEach((d) => dset.add(l + d));
      const c0 = O.lines[l][O.days.indexOf(A[0])], ut = (c0.flag || '').match(/\(([^)]*까지)\)/);
      parts.push(`<b>${l}</b> 재계획 ${A.map(md).join('·')} ${c0.event || c0.fam} · MES 작업지시는 ${(c0.fieldFam || []).join('·')}${ut ? ' ' + ut[1] : ''}`);
    });
    const fl = dset.size, misTxt = parts.join('\n').replace(/<[^>]+>/g, '');
    const jgMin = Math.min(...O.jg.map((j) => j.cumSched - j.cumPlan));
    /* 결론(11/11 생산 화면 통합: 생산 일정 화면 맨 위 PS.sum): 확정 여부 · 필요일 경과 · 강종 불일치 · 자가재 진도 + 이번 주(오늘부터 7일) 라인별 편성·부하·넘침 */
    const kst = (t) => { const x = new Date(new Date(t).getTime() + 9 * 36e5).toISOString(); return `${+x.slice(5, 7)}/${+x.slice(8, 10)} ${x.slice(11, 16)}`; };
    const nw = nextWeek(), st = CONF ? `<span class="ct-b ok" title="다음 주 ${md(nw[0])}~${md(nw[6])}(수~화) 확정본">다음 주 확정됨 ${kst(CONF.at)}${dirty() ? ' · 미저장 수정 있음' : ''}</span>` : `<button type="button" class="ct-b warn ps-go" data-go="cg-conf" title="매주 수요일 오전 · ${md(nw[0])}~${md(nw[6])}(수~화): 누르면 확정 칸으로">다음 주 미확정</button>`;
    const d7 = O.days.slice(0, 7), I = (d) => O.days.indexOf(d);
    const rows = LINES.map((ln) => {
      const X = d7.map((d) => O.lines[ln][I(d)]), f = X.reduce((s, c) => s + c.conf + c.plan + c.fcst, 0), cp = X.reduce((s, c) => s + c.cap, 0);
      const hr = X.reduce((s, c) => s + (c.hrs || 0), 0), ha = X.reduce((s, c) => s + (c.hAvail || 0), 0), r = ha >= 1 ? hr / ha : null;
      const nf = X.filter((c) => c.flag).length, lt = X.reduce((s, c) => s + (c.late || 0), 0), ov = over(ln, O.days);
      return `<tr><td class="l"><b>${ln}</b></td><td class="r"><b>${n0(f)}</b> / ${n0(cp)}t</td><td class="r" title="편성 주문을 t/시간(같은 두께·폭 2026년 실적)로 돌리는 시간 ${n0(hr)}시간 ÷ 가동 가능 시간 ${n0(ha)}시간">${r == null ? '<span class="sub">정지</span>' : `<b class="${r > 1.005 ? 'bad' : r < 0.9 ? 'warn' : ''}">${Math.round(r * 100)}%</b>`}</td>`
        + `<td class="r">${nf ? `<b class="bad">${nf}일</b>` : '<span class="sub">0</span>'}</td><td class="r">${lt ? `<b class="bad">${lt}건</b>` : '<span class="sub">0</span>'}</td>`
        + `<td class="r" title="${END()}까지 주문을 t/시간로 24시간 이어서 돌릴 때 ${md(O.days[O.days.length - 1])} 뒤로 넘어가는 양">${ov ? `<b class="bad">${n0(ov.t)}t</b>` : '<span class="sub">0</span>'}</td></tr>`;
    }).join('');
    return `<div class="ps-st">${st}${O.odT > 0 ? `<span class="ct-b bad" title="필요 생산일 지났는데 생산 전${(O.shipMiss || []).length ? ` · 그중 출항 지난 수출 ${O.shipMiss.length}건(배선 확인)` : ''}">필요일 경과 ${n0(O.odT)}t · ${O.nOd}건</span>` : ''}`
      + `${fl ? `<span class="ct-b bad" title="${esc(misTxt)}">재계획과 현장 강종 다름 ${fl}일</span>` : ''}<span class="ct-b ${jgMin >= 0 ? 'ok' : 'bad'}" title="컬러 계획(투입 일정) 대비 도금 자가재 생산 누계, 최대 부족일">자가재 진도 ${jgMin >= 0 ? '충분' : `${n0(-jgMin)}t 부족`}</span>`
      + `<span class="ps-k" title="${END()}까지 재계획 톤(재계획 하루 톤 합: 라인 부하 화면의 '가용 능력'(속도 × 가용 시간)과 다른 값) = 작업지시 + 소재 있음 + 입고 예정 + 빈칸">${END()}까지 재계획 ${n0(tot('cap'))}t = 작업지시(지시중량) ${n0(tot('conf'))} · 소재 있음 ${n0(tot('plan'))} · 입고 예정 ${n0(tot('fcst'))}${tot('gap') >= 1 ? ` · 빈칸 ${n0(tot('gap'))}` : ''}</span></div>`
      + `<div class="ct-wrap"><table class="ct-t ps-t"><thead><tr><th class="l">라인</th><th class="r" title="편성(작업지시 + 소재 있음 + 입고 예정) / 재계획(재계획 하루 톤 합)">편성 / 재계획</th><th class="r" title="편성 주문을 실적 t/시간 로 돌리는 시간 ÷ 가동 가능 시간(24시간 × 제원치 가동률)">시간 부하</th><th class="r" title="현장 강종 ≠ 재계획 · 재질 순서 등 확인할 날 수">확인 필요 날</th><th class="r" title="그날 생산하면 출항일(수출)·납기(내수)를 넘기는 주문">납기 초과</th><th class="r">${END()}까지 넘침</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function over(ln, days) {                                   // days 전체를 24시간 이어 돌렸을 때 가동 가능 시간을 넘는 시간·톤(T/Hr 기준)
    const C = days.map((d) => O.lines[ln][O.days.indexOf(d)]), h = C.reduce((s, c) => s + (c.hrs || 0), 0), a = C.reduce((s, c) => s + (c.hAvail || 0), 0), t = C.reduce((s, c) => s + c.conf + c.plan + c.fcst, 0);
    return h - a >= 1 ? { h: h - a, t: (h - a) * t / h } : null;
  }
  function spec() {                                           // 기준·사양(생산 일정 맨 아래 접기): 채우는 순서 · 라인 속도 t/hr 표
    const S = O.speed || {}, tb = LINES.map((ln) => {
      const K = Object.keys(S).filter((k) => k.startsWith(ln + '|')).map((k) => k.split('|'));
      const th = [...new Set(K.map((k) => k[1]))].sort((a, b) => a - b), wd = [...new Set(K.map((k) => k[2]))].sort((a, b) => a - b);
      if (!th.length) return '';
      return `<div><h4>${ln} 시간당 생산량 <small>t/시간 · 두께(행) × 폭(열) · 없으면 라인 평균 ${n1(S[ln])}</small></h4><div class="ct-wrap"><table class="ct-t ps-sp"><thead><tr><th class="l">두께＼폭</th>${wd.map((w) => `<th class="r">${n0(w)}</th>`).join('')}</tr></thead><tbody>`
        + th.map((t) => `<tr><td class="l"><b>${t}</b></td>${wd.map((w) => { const v = S[`${ln}|${t}|${w}`]; return `<td class="r">${v == null ? '<span class="sub">-</span>' : n1(v)}</td>`; }).join('')}</tr>`).join('') + '</tbody></table></div></div>';
    }).join('');
    return `<h4>도금 캘린더</h4><ul class="ps-ul"><li>하루 능력 = 재계획 하루 톤(속도 = 2026.1월~ 실적 하루 생산량) · 강종 = 최신 재계획</li><li>채우는 순서 = MES 작업지시 → 1010 순서안 → 필요 생산일 빠른 순(수출 출항 − 1일 · 내수 납기 − 1일)</li><li><b>작업지시</b> = MES 작업지시 확정(1030): 현장에 내려간 코일(컬러 캘린더 '작업대기'와 같은 뜻) · <b>소재 있음</b> = 소재가 들어온 주문 · <b>입고 예정</b> = 소재 입고 예정: 입고 다음 날부터 생산</li><li><b>넘침</b> = 칸 주문을 아래 t/시간 로 24시간 이어 돌릴 때 가동 가능 시간(24시간 × 제원치 가동률)을 넘는 양</li><li>주 = 생산주 수~화(작업 순서 화면과 같음) · 다음 주 확정 = 매주 수요일 오전 다음 생산주(수~화) 저장 → 다음 날부터 준수율</li><li>자료 ${esc(O.asOf)} · ${O.planT0 ? `재계획(실적 ${md(O.planT0)}까지)` : esc(O.planSrc || '')} · 계산 ${esc(O.built || '')}</li><li>시간당 생산량 = 같은 두께(0.1mm)·폭(100mm) 최근 2026년 실적</li></ul><div class="ps-spw">${tb}</div>`;
  }

  /* 칸 한 양식(11/13 사용자 '도금이랑 컬러 양식 똑같이 · S/D·청소 같이 넣어 · 시간/뭐 생산하는지 구분'): 컬러 캘린더와 같은 구조
     ① 강종 칩 + 그날 톤(크게) ② 시간 막대(하루 24시간 = 작업지시·소재 있음·입고 예정 · 노랑 = 정지(M/C 등) · 빗금 회색 = 오늘 지난 시간 · 흰 = 빈 시간) + '가동 / 가용 시간' + 정지 칩
     ③ 판매그룹 톤 ④ 경고. 시간 = 주문 톤 ÷ 실적 t/시간 ÷ 가동률(제원치 평균 손실) → 하루를 다 채우면 가동 = 가용 = 24시간 − 정지 */
  const effOf = (c) => c.eff || 0.955;
  const stopsOf = (c) => (c.stops || []).map(([k, h]) => [k === 'M/C' && c.event ? c.event : k, h]);
  function cell(c, ln) {
    const cap = c.cap || 0, fill = c.conf + c.plan + c.fcst, e = effOf(c), dl = c.dayLeft != null ? c.dayLeft : 1;
    const ST = stopsOf(c), stopH = ST.reduce((a, x) => a + x[1], 0), big = ST.some(([k]) => /M\/C|S\/D/.test(k));
    if (cap < 1) return `<button type="button" class="cell sc stp" data-ln="${ln}" data-d="${c.d}" title="${ln} ${mdw(c.d)} ${esc(c.event || '정지')}: 하루 종일"><div class="sc-r1"><span class="sc-off">${esc(c.event || '정지')}</span></div><div class="sc-h">정지 24시간</div></button>`;
    const kh = { 확정: 0, 편성: 0, 예상: 0 };
    c.items.forEach((i) => { kh[i.kind] += i.t / tphOf(ln, i) / e; });
    const run = kh.확정 + kh.편성 + kh.예상, avail = (c.hAvail || 0) / e, past = Math.max(0, 24 * (1 - dl)), empty = avail - run;
    const w = (v) => `${Math.max(0, 100 * v / 24).toFixed(2)}%`;
    const gs = Object.entries(c.grp || {}).filter(([, v]) => v >= 1).slice(0, 3).map(([g, v]) => `<span>${esc(g)} ${n0(v)}</span>`).join('');
    const tip = `${ln} ${mdw(c.d)}${stsTip(ln, c.d)} · 생산 ${n0(fill)}t(작업지시 ${n0(c.conf)} · 소재 있음 ${n0(c.plan)} · 입고 예정 ${n0(c.fcst)}) · 가동 ${n1(run)}시간 / 가용 ${n1(avail)}시간${ST.length ? ` · 정지 ${ST.map(([k, h]) => `${k} ${n1(h)}시간`).join(' · ')}` : ''}${past >= 0.05 ? ` · 오늘 지난 ${n1(past)}시간` : ''} · 시간 = 톤 ÷ 실적 t/시간(같은 두께·폭) ÷ 가동률 ${Math.round(e * 100)}%`;
    return `<button type="button" class="cell sc${big ? ' mc' : ''}${c.flag ? ' fl' : ''}" data-ln="${ln}" data-d="${c.d}" title="${esc(tip)}">`
      + `<div class="sc-r1"><span class="sc-ch">${famCh(c.fam)}${stsCh(ln, c.d, c.fam)}</span><span class="tv">${n0(fill)}<small>t</small></span></div>`
      + `<div class="sc-bar">${past >= 0.05 ? `<i class="spa" style="width:${w(past)}"></i>` : ''}${ST.map(([, h]) => `<i class="sst" style="width:${w(h * dl)}"></i>`).join('')}<i class="sk1" style="width:${w(kh.확정)}"></i><i class="sk2" style="width:${w(kh.편성)}"></i><i class="sk3" style="width:${w(kh.예상)}"></i></div>`
      + `<div class="sc-h"><b>${n1(run)}</b> / ${n1(avail)}시간${ST.map(([k, h]) => ` <span class="sc-st"><i>${esc(k)}</i> <i>${n1(h)}시간</i></span>`).join('')}</div>`
      + `<div class="gl">${gs}</div>` + stsLn(ln, c.d)
      + (c.flag ? `<div class="fg">⚠ ${esc(c.flagS || c.flag)}</div>` : '')
      + (empty >= 0.5 ? `<div class="sh" title="${esc(c.why || '넣을 주문·소재 없음')}">빈 ${n1(empty)}시간</div>` : '')
      + (c.late ? `<div class="lt" title="이 날 생산 시 출항일(수출) · 납기(내수) 미준수 주문, 필요 생산일 = 출항 − 1일 · 납기 − 1일">${[c.lateE ? `출항일 초과 ${c.lateE}건` : '', c.late - c.lateE ? `납기 초과 ${c.late - c.lateE}건` : ''].filter(Boolean).join(' · ')}</div>` : '')
      + (c.mvIn || c.mvOut ? `<div class="mvc">이동${c.mvIn ? ` 전입 ${c.mvIn}` : ''}${c.mvOut ? ` 전출 ${c.mvOut}` : ''}</div>` : '')
      + '</button>';
  }

  /* 범례: 컬러 캘린더와 같은 모양·같은 색(칸 막대 색 그대로) */
  const UI_LEG = (K, chip) => '<div class="lgx"><div class="lg2">' + K.map(([c, b, t]) => `<span><i class="${c}"></i><b>${b}</b>${t}</span>`).join('')
    + '<span><i style="background:#8ccbc1"></i><b>청록 칩 = AL-STS</b>예약 = 판매계획 물량(주문 D-3 확정)</span><span><i class="sst"></i><b>노랑 = 정지</b>M/C·S/D·청소 등 하루 안 몇 시간</span><span><i class="spa"></i><b>빗금 회색</b>오늘 이미 지난 시간</span><span><i class="sgap"></i><b>흰 칸 = 빈 시간</b>넣을 일 없음</span>'
    + '<span><i style="background:#1f3864"></i><b>남색 칸 = 하루 종일 정지</b>정기수리·휴지</span><span><i style="background:#ffff00;box-shadow:inset 0 0 0 1px #808080"></i><b>노란 칸 = M/C·S/D 날</b></span><span><i class="sk0"></i><b>음영 칸 = 실적</b>지난 날 MES 생산</span><span><i style="background:var(--bad)"></i><b>빨간 줄 = 확인 필요</b></span></div>'
    + `<p class="lgn"><b>칸</b> = ${chip} 칩 · <b>큰 숫자</b> = 그날 톤 · <b>막대·'가동 / 가용 시간'</b> = 하루 24시간 중 가동 시간(가용 = 24시간 − 정지) · <b>아래</b> = 판매그룹별 톤 · <b>주</b> = 수~화 생산주</p></div>`;
  const HOL = new Set(['2026-12-25', '2027-01-01']);   // 공휴일(머리 노랑·빨강: 01 과 같게)
  function weekTable(w0, days, nw) {
    const lead = Math.round((dt(days[0]) - dt(w0)) / 864e5);   // 생산주(수~화) 앞쪽 지난 날 = 빈 칸
    const head = days.map((d) => { const wd = dt(d).getDay(); return `<th class="${wd === 0 || wd === 6 || HOL.has(d) ? 'we' : ''}${nw.includes(d) ? ' nx' : ''}${d === UI.today() ? ' tdy' : ''}">${mdw(d)}${d === UI.today() ? '<small class="tdy">오늘</small>' : ''}</th>`; }).join('');
    const idx = (d) => O.days.indexOf(d);
    const P = (n) => '<td class="pad" aria-hidden="true"></td>'.repeat(Math.max(0, n));
    const pad = P(7 - lead - days.length);   // 월말 뒤는 빈 칸으로 채워 칸 폭을 7칸에 맞춤
    const pds = Array.from({ length: Math.max(0, lead) }, (_, i) => { const x = dt(w0); x.setDate(x.getDate() + i); return iso(x); });   // 이번 주 지난 날(11/12 사용자: 빈 칸 → 실적)
    const av = (ln, d) => (O.act || {})[`${ln}|${d}`];
    const pTh = pds.map((d) => `<th class="pst">${mdw(d)}<small class="tdy" style="background:var(--sub);color:var(--ink-2)">실적</small></th>`).join('');
    const pTd = (ln) => pds.map((d) => `<td class="pst">${pastCell(av(ln, d), ln, d)}</td>`).join('');
    const pSum = pds.map((d) => { const has = LINES.some((l) => av(l, d)), v = LINES.reduce((q, l) => q + Math.round((av(l, d) || {}).t || 0), 0); return `<td class="pst" title="${mdw(d)} 1CGL + 2CGL 생산 실적">${has ? `<b>${n0(v)}</b><small>t</small><div class="sub">${LINES.map((l) => n0((av(l, d) || {}).t || 0)).join(' + ')}</div>` : '–'}</td>`; }).join('');
    const pJg = pds.map((d) => { const has = LINES.some((l) => av(l, d)), v = LINES.reduce((q, l) => q + (((av(l, d) || {}).grp || {}).자가재 || 0), 0); return `<td class="jg pst" title="${mdw(d)} 도금에서 만든 자가재(MES 실적)">${has ? `<div class="jr"><span>도금 실적</span><b>${n0(v)}</b></div>` : '–'}</td>`; }).join('');
    const we = (() => { const x = dt(w0); x.setDate(x.getDate() + 6); return iso(x); })();
    const wl = nw.includes(days[0]) ? ['다음 주', '확정 대상', 'nx'] : days[0] < nw[0] ? ['이번 주', '진행 중', ''] : ['계획', '확정 전', 'pl'];
    const corner = `<th class="wl ${wl[2]}" title="생산주 ${md(w0)}~${md(we)} · ${wl[0] === '다음 주' ? '이번 수요일에 확정해 저장할 주' : wl[0] === '이번 주' ? '지금 작업 중인 생산주(지난 수요일 확정 대상)' : '아직 확정 전: 재계획대로 깐 계획'}">${wl[0]}<small>${md(w0)}~${md(we)}</small><small>${wl[1]}</small></th>`;
    const hrsOf = (ln) => {                                   // 2주 전체를 24시간 이어서 돌렸을 때 마지막 날 뒤로 넘어가는 양(T/Hr 시간 기준): 하루·한 주 넘침은 다음 날로 이어져 생산되므로 안 보여 줌
      if (idx(days[days.length - 1]) !== O.days.length - 1) return null;
      const C = O.lines[ln], h = C.reduce((s, c) => s + (c.hrs || 0), 0), a = C.reduce((s, c) => s + (c.hAvail || 0), 0), t = C.reduce((s, c) => s + c.conf + c.plan + c.fcst, 0);
      return h - a >= 1 ? { h: h - a, t: (h - a) * t / h } : null;
    };
    // 11/13 검토 상3·상4: 주 합 = 보이는 7칸(지난 날 = 실적, 오늘부터 = 계획 톤) 정수 합: 머리 기간(생산주)과 같은 날들 · 재계획 하루 톤 합은 풍선으로
    const lv = (ln, d) => (pds.includes(d) ? Math.round((av(ln, d) || {}).t || 0) : (() => { const c = O.lines[ln][idx(d)]; return (c.cap || 0) < 1 ? 0 : Math.round(c.conf + c.plan + c.fcst); })());
    const wkD = pds.concat(days), wkL = (ln) => wkD.reduce((s, d) => s + lv(ln, d), 0);
    const rows = LINES.map((ln) => { const hr = hrsOf(ln); return `<tr><th>${ln}<small title="${md(wkD[0])}~${md(wkD[wkD.length - 1])} ${ln} 7칸 합(지난 날 = 실적, 오늘부터 = 계획 톤) · 참고: ${md(days[0])}${days[days.length - 1] !== days[0] ? '~' + md(days[days.length - 1]) : ''} 재계획 하루 톤 합 ${n0(days.reduce((s, d) => s + O.lines[ln][idx(d)].cap, 0))}t">주 ${n0(wkL(ln))}t</small>${hr ? `<small class="hs ov" title="${END()}까지 주문을 t/시간(같은 두께·폭 2026년 실적)로 24시간 이어서 돌리면 가동 가능 시간(24시간 × 제원치 가동률)보다 ${n1(hr.h)}시간 초과 → 약 ${n0(hr.t)}t 은 ${md(O.days[O.days.length - 1])} 뒤에 생산">${END()} 뒤 ${n0(hr.t)}t</small>` : ''}</th>${pTd(ln)}${days.map((d) => `<td${d === UI.today() ? ' class="tdy"' : ''}>${cell(O.lines[ln][idx(d)], ln)}</td>`).join('')}${pad}</tr>`; }).join('');
    const jg = pJg + days.map((d) => {
      const j = O.jg[idx(d)], df = j.cumSched - j.cumPlan;
      return `<td class="jg" title="컬러 계획 = 컬러 라인 투입 일정에 맞추려면 이 날까지 도금에서 만들어 둬야 할 자가재 누계(가동계획 기준) · 도금 생산 = 이 캘린더대로 도금에서 만드는 자가재 누계(${md(O.days[0])}부터)"><div class="jr"><span>컬러 계획</span><b>${n0(j.cumPlan)}</b></div><div class="jr"><span>도금 생산</span><b>${n0(j.cumSched)}</b></div><div class="jr ${df < 0 ? 'bad' : 'good'}"><span>${df < 0 ? '부족' : '여유'}</span><b>${n0(Math.abs(df))}</b></div>${j.mark ? `<div class="mk" title="컬러 투입 순(旬) 마감일, 이 날까지 도금에서 끝내야 할 자가재 톤">컬러 마감 ${n0(j.mark)}t</div>` : (O.jg.some((x) => x.mark) ? '<div class="mk" style="visibility:hidden">-</div>' : '')}</td>`;
    }).join('');
    const sumD = (d) => LINES.reduce((s, l) => s + lv(l, d), 0);
    const tot = `<tr class="dsum"><th title="두 라인 하루 생산 톤 합 · 아래 = 1CGL + 2CGL · 주 = ${md(wkD[0])}~${md(wkD[wkD.length - 1])} 7칸 합(지난 날 = 실적)">하루 합<small>주 ${n0(LINES.reduce((s, l) => s + wkL(l), 0))}t</small></th>${pSum}${days.map((d) => `<td title="${mdw(d)} 1CGL + 2CGL 생산 톤"><b>${n0(sumD(d))}</b><small>t</small><div class="sub">${LINES.map((l) => n0(O.lines[l][idx(d)].conf + O.lines[l][idx(d)].plan + O.lines[l][idx(d)].fcst)).join(' + ')}</div></td>`).join('')}${pad}</tr>`;
    return `<table class="cg"><thead><tr>${corner}${pTh}${head}${pad.replace(/td/g, 'th')}</tr></thead><tbody>${rows}${tot}<tr><th title="컬러에 보낼 자가재(도금 → 컬러) 누계, 컬러 계획(필요) vs 도금 생산(이 캘린더)">자가재<small>누계 t</small></th>${jg}${pad}</tr></tbody></table>`;
  }

  function calCard() {
    const nw = nextWeek();
    const ex = O.expNeed && O.expNeed.due ? ` · 배선 없는 수출 ${O.expNeed.due}건은 납기 − 1일` : '';
    return `<section class="card"><h2>라인별 ${END()}까지 <small title="하루 능력 = 재계획 하루 톤(속도 = 2026.1월~ 실적 하루 생산량, 가동 현황·가동 캘린더·주문진도와 같은 값) · 강종 = 최신 재계획 · 채우는 순서 = 작업지시 → 1010 순서안 → 필요 생산일 빠른 순(수출 출항 − 1일 · 내수 납기 − 1일${ex})">칸을 누르면 그날 작업 순서</small></h2>`
      + UI_LEG([['sk1', '작업지시', 'MES 작업지시 확정(1030): 현장에 내려간 코일'], ['sk2', '소재 있음', '소재가 들어와 계획에 넣은 주문'], ['sk3', '입고 예정', '소재 들어올 주문: 입고 다음 날부터']], '강종')
      + moveBar()
      + weeks().map(([w0, ds]) => `<div class="wk">${weekTable(w0, ds, nw)}</div>`).join('') + '</section>';
  }

  function opText(m) {
    const ln2 = (l) => (l ? ` ${l}` : '');
    if (m.op === 'add') return `<b>${esc(m.con)}</b> ${n0(m.t)}t 넣기 → <b>${mdw(m.td)}${ln2(m.tl)}</b>`;
    if (m.op === 'remove') return `<b>${esc(m.con)}</b> ${n0(m.t)}t 빼기 ← ${mdw(m.fd)}${ln2(m.fl)}`;
    if (m.op === 'set') return `<b>${esc(m.con)}</b> ${mdw(m.fd)}${ln2(m.fl)} 톤 ${n0(m.from)} → <b>${n0(m.t)}t</b>${m.short ? ` <span class="sub">(더 당겨 올 물량 없음 ${n0(m.short)}t)</span>` : ''}`;
    return `<b>${esc(m.con)}</b> ${n0(m.t)}t · ${m.fl} ${mdw(m.fd)} → <b>${mdw(m.td)}${m.fl !== m.tl ? ` ${m.tl}` : ''}</b>`;
  }

  function moveBar() {
    if (!MOVES.length) return '';
    const rmT = (O.removed || []).reduce((a, p) => a + p.t, 0);
    const outs = LINES.flatMap((l) => (O.out[l] || []).map((p) => [l, p])), oT = outs.reduce((a, [, p]) => a + p.t, 0);
    return `<div class="mvbar"><b>바꾼 것 ${MOVES.length}건</b>${rmT >= 0.5 ? `<span class="msg">제외 주문 ${(O.removed || []).length}건 ${n0(rmT)}t → 아래 목록 「제외 주문」</span>` : ''}<span class="msg">${dirty() ? '미저장: 아래 「다음 주 생산 확정」에서 저장' : '확정본에 저장됨'}</span><button type="button" class="lnk" id="mv-clear">모두 되돌리기</button><ul>`
      + MOVES.map((m, k) => `<li${m.bad ? ' class="bad"' : ''}>${opText(m)}${m.bad ? ' · 원래 칸에 없음(자료 갱신)' : ''} <button type="button" class="lnk" data-undo="${k}">되돌리기</button></li>`).join('')
      + `</ul>${oT >= 1 ? `<span class="msg" style="color:var(--bad)">${END()} 뒤로 순연된 주문 ${outs.length}조각 ${n0(oT)}t: ${outs.slice(0, 6).map(([l, p]) => `${esc(p.con)} ${n0(p.t)}t`).join(' · ')}${outs.length > 6 ? ' …' : ''}</span>` : ''}</div>`;
  }

  const who = (i) => [[i.cus && esc(i.cus), i.dst && `<span class="nw">→ ${esc(i.dst)}</span>`].filter(Boolean).join(' '), i.man && `<span class="nw">담당 ${esc(i.man)}</span>`].filter(Boolean).join(' · ');   // 11/17: '고객 · → 목적지' 구두점 겹침
  function moveOpts(i, ln, d) {                              // 옮길 날 목록: 안 되는 날은 이유와 함께(고르면 가장 가까운 가능한 날 제시)
    const lines = lnOf(i, i.pline || ln), opt = [];
    lines.forEach((l) => O.days.forEach((dd) => {
      if (l === ln && dd === d) return;
      const ck = check(Object.assign({}, i, { day0: d }), ln, l, dd);
      opt.push(`<option value="${l}|${dd}">${mdw(dd)}${l !== ln ? ' ' + l : ''}${ck.ok ? '' : ': 불가'}</option>`);
    }));
    return opt.join('');
  }
  function maxT(i, ln) {                                    // 이 날 늘릴 수 있는 최대 = 같은 주문(같은 라인·같은 구분)의 2주 안 다른 날 + 2주 밖
    let t = 0;
    O.lines[ln].forEach((c) => c.items.forEach((x) => { if (x.con === i.con && x.kind === i.kind) t += x.t; }));
    (O.out[ln] || []).forEach((x) => { if (x.con === i.con && x.kind === i.kind) t += x.t; });
    return r1(Math.max(t, i.t));
  }
  function conTxt(i, ln, d) {                               // 이 계약 전체: 주문량 · 이미 생산 · 다른 날 · 2주 밖
    const m = O.byCon[i.con] || { days: [], out: 0 }, oth = m.days.filter(([l, dd]) => !(l === ln && dd === d));
    const rest = (i.ordT || 0) - (i.prodT || 0) - m.days.reduce((a, x) => a + x[2], 0);   // 주문량 − 생산 − 2주 캘린더 = 그 뒤(2주 밖·허용차)
    const parts = [i.ordT ? `계약 ${n0(i.ordT)}` : '', i.prodT >= 0.5 ? `생산 ${n0(i.prodT)}` : '', oth.length ? `다른 날 ${oth.slice(0, 2).map(([l, dd, t]) => `${md(dd)}${l !== ln ? ' ' + l : ''} ${n0(t)}`).join('·')}${oth.length > 2 ? '…' : ''}` : '', rest >= 5 ? `${END()} 뒤 ${n0(rest)}` : ''].filter(Boolean);
    return parts.length ? `<div class="sub xs" title="${esc(parts.join(' · '))}">${parts.join(' · ')}</div>` : '';
  }
  function itemRows(L0, ln, d) {
    let n = 0;
    const L = [], at = {};                                    // 같은 주문의 편성·예상 조각은 한 줄로(옮기기는 앞 조각 기준)
    L0.forEach((i, k) => {
      if (i.kind !== '확정' && at[i.con] != null) {
        const a = L[at[i.con]];
        if (a.kind === '예상' && i.kind === '편성') { const tt = a.tt + i.t; Object.assign(a, i, { k, tt, extra: tt - i.t, xk: '예상' }); return; }   // 편성 조각을 기준으로
        a.tt += i.t; a.extra = (a.extra || 0) + i.t; a.xk = i.kind; return;
      }
      if (i.kind !== '확정') at[i.con] = L.length;
      L.push(Object.assign({}, i, { k, tt: i.t }));
    });
    return L.map((i) => {
      const k = i.k;
      const sd = i.dept || i.arr, ea = i.exp && sd, dl = ea ? `${i.dept ? '출항' : '입항'} ${md(sd)}` : `납기 ${md(i.due)}`;
      const need = i.od ? `<span class="bd od" title="필요 생산일(${ea ? '출항' : '납기'} − 1일)이 이미 지남">${dl} 지남</span>` : i.late ? `<span class="bd late" title="이 날 생산 시 ${ea ? '출항일' : '납기'} 미준수">${ea ? '출항일' : '납기'} 초과</span>` : i.need ? `필요 <b>${md(i.need)}</b>` : '';
      const tags = [i.moved ? `<span class="bd mv">옮김 ← ${md(i.moved.fd)}${i.moved.fl !== ln ? ' ' + i.moved.fl : ''}</span>` : i.shift ? `<span class="bd ${i.shift === '뒤로 순연' ? 'late' : 'mv'}" title="다른 주문을 옮기거나 넣어서 날짜가 바뀜">${i.shift}</span>` : i.locked ? '<span class="bd mv">확정본</span>' : i.matMove ? `<span class="bd mv" title="같은 재질끼리 묶느라 같은 강종 날끼리 맞바꿈, 필요 생산일 이내">재질 묶기 ← ${md(i.matMove)}</span>` : '',
        i.xline ? `<span class="bd mv" title="${i.xline} 예정 주문: ${i.xline}에 넣을 자리가 없어 이 라인 실적 두께·폭 범위(최근 3개월) 안에서 옮겨 넣음">${i.xline}에서 이동</span>` : '',
        i.w10 ? `<span class="bd mv" title="1010(소재 들어온 작업 목록)을 「작업지시 순서」 화면이 짠 순서, 1030 지시 코일 바로 뒤">1010 순서 ${i.w10}번</span>` : '', i.matLate ? `<span class="bd od">소재 ${md(i.avail)}부터</span>` : '', i.shipMiss && !i.od ? '<span class="bd od" title="출항일 경과 · 미생산, 배선 변경 확인">출항 지남</span>' : ''].filter(Boolean).join(' ');
      const seq = i.kind === '확정' ? (i.seq || k + 1) : ++n;
      return `<tr class="r${i.kind}"><td class="sq"><span class="kd k${i.kind}">${KD[i.kind]}</span> ${seq}</td>`
        + `<td><div class="con">${esc(i.con)}</div><div class="sub one">${who(i)}</div></td>`
        + `<td><span class="chs1">${famCh(i.fam)}${i.grade ? `<span class="ch gr">${esc(GRN[i.grade] || i.grade)}</span>` : ''}${i.exp ? '<span class="ch exp">수출</span>' : '<span class="ch">내수</span>'}${i.cot ? `<span class="ch">${esc(i.cot)}</span>` : ''}${i.aft ? `<span class="ch">${esc(i.aft)}</span>` : ''}</span></td>`
        + `<td class="sz">${i.thk != null ? `${(+i.thk).toFixed(2)}×${n0(i.wdt)}` : '-'}</td><td class="nw"><b>${esc(i.grp || '')}</b></td>`
        + `<td class="num"><b>${n1(i.tt)}</b>${i.extra ? `<div class="sub xs">${KD[i.xk]} ${n1(i.extra)}</div>` : ''}${conTxt(i, ln, d)}</td>`
        + `<td class="dt2">${[i.od ? '' : (i.dept || i.arr) ? `${i.dept ? '출항' : '입항'} <b>${md(i.dept || i.arr)}</b>` : i.due ? `납기 ${md(i.due)}` : '', need].filter(Boolean).join(' · ')}${tags ? `<div>${tags}</div>` : ''}</td>`
        + `<td class="act">${i.kind === '확정' ? '<span class="sub">MES 지시됨(1030)</span>' : `<button type="button" class="lnk mvb" data-k="${k}">옮기기·톤</button><button type="button" class="lnk rmb" data-k="${k}" title="이 날에서 빼서 아래 「미편성 주문」 목록(노란 줄)으로">빼기</button>`}</td></tr>`
        + (i.kind === '확정' ? '' : `<tr class="mvr" id="mvr-${k}" hidden><td></td><td colspan="7"><div class="mvw"><b>${esc(i.con)}</b><input type="number" class="mvt" value="${n1(i.t)}" min="0.1" max="${i.t}" step="0.1" aria-label="옮길 톤">t 를`
          + `<select class="mv" data-k="${k}" aria-label="옮길 날짜"><option value="">날짜 고르기…</option>${moveOpts(i, ln, d)}</select>(으)로 <button type="button" class="go2" data-k="${k}" disabled>옮기기</button></div><div class="pv" id="pv-${k}"></div>`
          + `<div class="mvw" style="margin-top:8px"><b>이 날 톤</b><input type="number" class="mvs" data-k="${k}" value="${+(+i.t).toFixed(1)}" min="0" max="${maxT(i, ln)}" step="0.1" aria-label="이 날 톤">t 로 <button type="button" class="go3" data-k="${k}" disabled>톤 바꾸기</button><span class="sub">최대 ${n0(maxT(i, ln))}t(이 계약 남은 양)</span></div><div class="pv" id="pv3-${k}"></div></td></tr>`);
    }).join('');
  }
  function csv(rows, name) {
    const H = ['순서', '상태', '계약번호-행번', '그룹', '고객사', '목적지', '강종', '두께', '폭', '도금량', '후처리', '톤', '납기', '필요 생산일'];
    const q = (v) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const body = rows.map((i, k) => [i.seq || k + 1, KD[i.kind] || i.kind, i.con, i.grp, i.cus, i.dst, i.fam, i.thk, i.wdt, i.cot, i.aft, (+i.t).toFixed(1), i.due, i.need].map(q).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [H.join(','), ...body].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function openDay(ln, d) {
    const c = O.lines[ln][O.days.indexOf(d)], dlg = $('cc-dlg');
    const pg = Object.entries(c.planGrp || {}).filter(([, v]) => v >= 1).map(([g, v]) => `${g} ${n0(v)}`).join(' · ');
    let body = c.flag ? `<div class="fgl">⚠ ${esc(c.flag)}${c.flag.startsWith('재질') ? '' : ': '}${c.flag.startsWith('재질') ? '' : c.flag.startsWith('계획') ? '현장 순서가 우선. M/C·강종 날짜를 재계획에 반영할지 확인' : c.flag.startsWith('옮긴') || c.flag.startsWith('확정본에') ? 'M/C 없이는 이날 생산 불가: 다른 날로 옮기기' : '능력보다 많음: 일부를 다른 날로 옮기기'}</div>` : '';
    if (c.why) body += `<div class="fgl" style="background:var(--warn-bg);color:var(--warn)">빈칸 ${n0(c.gap)}t: ${esc(c.why)}</div>`;
    body += c.items.length ? `<table class="it cmp"><colgroup><col style="width:10%"><col style="width:19%"><col style="width:17%"><col style="width:9%"><col style="width:6%"><col style="width:11%"><col style="width:17%"><col style="width:11%"></colgroup>`
      + `<thead><tr><th>상태 · 순서</th><th>계약번호-행번 · 고객사 → 목적지</th><th>강종 · 재질 · 수출 · 도금량 · 후처리</th><th>두께×폭</th><th>그룹</th><th class="num">이 날 톤 · 계약 전체</th><th>출항(납기) · 필요 생산일</th><th></th></tr></thead><tbody>${itemRows(c.items, ln, d)}</tbody></table>`
      : `<p class="msg">${c.cap < 1 ? '라인 정지(정기수리·휴지)' : '배정된 주문 없음'}</p>`;
    dlg.innerHTML = `<div class="dh"><b>${ln} ${mdw(d)}</b><span>${famCh(c.fam)}${c.event ? ' · ' + esc(c.event) : ''}</span><span>능력 <b>${n0(c.cap)}t</b> = ${[['작업지시', c.conf], ['소재 있음', c.plan], ['입고 예정', c.fcst], ['빈칸', c.gap]].filter(([, v]) => v >= 0.5).map(([k, v]) => `${k} ${n0(v)}`).join(' + ')}</span>`
      + `${pg ? `<span>재계획: ${pg}</span>` : ''}<span class="x"><button type="button" id="cc-csv">CSV</button><button type="button" id="cc-x" aria-label="닫기">닫기 ×</button></span></div><div class="db">${body}</div>`;
    $('cc-x').onclick = () => dlg.close();
    $('cc-csv').onclick = () => csv(c.items, `도금_${ln}_${d}.csv`);
    dlg.querySelectorAll('button.mvb').forEach((b) => b.onclick = () => { const r = $('mvr-' + b.dataset.k); r.hidden = !r.hidden; });
    const tOf = (r, it) => { const v = +r.querySelector('.mvt').value; return Math.min(it.t, v > 0 ? r1(v) : it.t); };
    const show = (k) => {                                    // 날짜를 고르면: 불가 이유 + 가까운 가능한 날 / 가능하면 영향(밀림·새로 늦음·2주 밖)
      const r = $('mvr-' + k), it = c.items[+k], sel = r.querySelector('select.mv'), go = r.querySelector('button.go2'), pv = $('pv-' + k);
      if (!sel.value) { pv.innerHTML = ''; go.disabled = true; return; }
      const [tl, td] = sel.value.split('|'), ck = check(Object.assign({}, it, { day0: d }), ln, tl, td);
      if (!ck.ok) {
        go.disabled = true;
        pv.innerHTML = `<span class="no">불가: ${mdw(td)} ${tl}: ${esc(ck.why)}</span>${ck.alt.length ? ` · 가능한 가장 가까운 날 ${ck.alt.map(([l, dd]) => `<button type="button" class="lnk alt" data-v="${l}|${dd}">${mdw(dd)}${l !== tl ? ' ' + l : ''}</button>`).join(' ')}` : ' · ' + END() + '까지 가능한 날 없음'}`;
        pv.querySelectorAll('button.alt').forEach((x) => x.onclick = () => { sel.value = x.dataset.v; show(k); });
        return;
      }
      const P = preview({ con: it.con, kind: it.kind, t: tOf(r, it), fl: ln, fd: d, tl, td, swap: SWAP });
      go.disabled = false;
      pv.innerHTML = `<span class="ok">가능</span> · ${pvText(P)}`;
    };
    const setOp = (k) => { const it = c.items[+k], v = +$('mvr-' + k).querySelector('.mvs').value, mx = maxT(it, ln); return { op: 'set', con: it.con, kind: it.kind, fl: ln, fd: d, from: it.t, t: Math.min(mx, Math.max(0, r1(v))), swap: SWAP }; };
    const show3 = (k) => {                                   // 톤을 바꾸면: 이 날 실제 들어가는 톤 · 밀림/당겨짐 · 새로 늦어짐
      const op = setOp(k), go = $('mvr-' + k).querySelector('button.go3'), pv = $('pv3-' + k);
      if (Math.abs(op.t - op.from) < 0.05) { pv.innerHTML = ''; go.disabled = true; return; }
      go.disabled = false;
      pv.innerHTML = `<span class="ok">${op.t < op.from ? `줄임: 나머지 ${n0(op.from - op.t)}t는 다음 날부터` : `늘림: 같은 주문의 뒤쪽 물량 ${n0(op.t - op.from)}t를 당겨 옴`}</span> · ${pvText(preview(op))}`;
    };
    dlg.querySelectorAll('button.rmb').forEach((b) => b.onclick = () => {
      const it = c.items[+b.dataset.k];
      MOVES.push({ op: 'remove', con: it.con, kind: it.kind, t: it.t, fl: ln, fd: d });
      saveMoves(); applyMoves(); render();
      if (window.UI && UI.toast) UI.toast(`${it.con} ${n0(it.t)}t 뺌 → 아래 목록`);
      openDay(ln, d);
    });
    dlg.querySelectorAll('input.mvs').forEach((x) => x.oninput = () => show3(x.dataset.k));
    dlg.querySelectorAll('button.go3').forEach((b) => b.onclick = () => {
      const op = setOp(b.dataset.k); MOVES.push(op);
      saveMoves(); applyMoves(); render();
      if (window.UI && UI.toast) UI.toast(`${op.con} ${mdw(d)} ${n0(op.from)} → ${n0(op.t)}t`);
      openDay(ln, d);
    });
    dlg.querySelectorAll('select.mv').forEach((x) => x.onchange = () => show(x.dataset.k));
    dlg.querySelectorAll('input.mvt').forEach((x) => x.onchange = () => show(x.closest('tr').id.slice(4)));
    dlg.querySelectorAll('button.go2').forEach((b) => b.onclick = () => {
      const r = $('mvr-' + b.dataset.k), it = c.items[+b.dataset.k], v = r.querySelector('select.mv').value;
      if (!v) { r.querySelector('select.mv').focus(); return; }
      const [tl, td] = v.split('|'), t = tOf(r, it);
      MOVES.push({ con: it.con, kind: it.kind, t, fl: ln, fd: d, tl, td, swap: SWAP });
      saveMoves(); applyMoves(); render();
      if (window.UI && UI.toast) UI.toast(`${it.con} ${n0(t)}t → ${mdw(td)} ${tl}`);
      openDay(ln, d);
    });
    if (!dlg.open) dlg.showModal();
  }

  function byOrder(R) {                                     // 같은 주문서(계약번호)의 행은 한 줄로
    const m = new Map();
    R.forEach((r) => { const no = r.con.split('-').slice(0, -1).join('-') || r.con, o = m.get(no) || { no, rows: [], t: 0, need: r.need }; o.rows.push(r); o.t += r.t; if (r.need < o.need) o.need = r.need; m.set(no, o); });
    return [...m.values()].sort((a, b) => (a.need < b.need ? -1 : a.need > b.need ? 1 : b.t - a.t));
  }
  const addedCons = () => new Set(MOVES.filter((m) => m.op === 'add' && !m.bad).map((m) => m.con));
  function riskCard() {
    const T = {
      rm: ['제외 주문', (r) => r.rm],
      win: [`${END()}까지 만들어야 함`, (r) => !r.od && !r.rm],
      od: ['필요일 경과', (r) => r.od && !r.stale && !r.rm],
      st: ['30일 이상 경과 · 취소/잔량 확인', (r) => r.stale && !r.rm],
    };
    const AD = addedCons();
    const asRow = (p, why) => ({ con: p.con, t: p.t, need: p.need, line: p.pline, fam: p.fam, grp: p.grp, cus: p.cus, man: p.man, dst: p.dst, due: p.due, st: why.startsWith('순연') ? `${END()} 뒤` : `${md(p.fromD)} ${p.fromL}에서`, why, rm: true,
      items: [Object.assign({}, p, { day: null, pin: null, moved: null, edited: null, added: null })] });
    const RM = [...(O.removed || []).map((p) => asRow(p, p.why)), ...LINES.flatMap((l) => (O.out[l] || []).map((p) => asRow(p, `순연 · ${END()} 뒤`)))];
    if (!RM.length && rk === 'rm') rk = 'win';
    const R0 = [...RM, ...O.risk.filter((r) => !AD.has(r.con))];
    const L = R0.filter(T[rk][1]);
    const byG = {};
    L.forEach((r) => { (byG[r.grp || '그룹 없음'] = byG[r.grp || '그룹 없음'] || []).push(r); });
    if (!RM.length) delete T.rm;
    const seg = Object.entries(T).map(([k, [nm, f]]) => `<button type="button" data-rk="${k}" aria-pressed="${k === rk}">${nm} ${R0.filter(f).length}</button>`).join('');
    let oi = 0;
    const grp = Object.entries(byG).sort((a, b) => b[1].reduce((s, r) => s + r.t, 0) - a[1].reduce((s, r) => s + r.t, 0)).map(([g, R]) => {
      const why = {};
      R.forEach((r) => { why[r.why] = (why[r.why] || 0) + r.t; });
      return `<div class="rg"><h3>${esc(g)} <span>${R.length}건 · ${n0(R.reduce((s, r) => s + r.t, 0))}t</span>${Object.entries(why).map(([w, t]) => `<span>${esc(w)} ${n0(t)}t</span>`).join('')}</h3>`
        + `<div style="overflow-x:auto"><table class="it" style="min-width:900px;table-layout:fixed"><colgroup><col style="width:28%"><col style="width:116px"><col style="width:11%"><col style="width:8%"><col style="width:9%"><col><col style="width:84px"></colgroup><thead><tr><th>계약번호 · 고객사 → 목적지</th><th>라인 · 강종</th><th>상태</th><th class="num">미편성 톤</th><th>필요 생산일</th><th>이유</th><th></th></tr></thead><tbody>`
        + byOrder(R).map((o) => {
          const id = 'ra-' + (oi++);
          const pieces = o.rows.flatMap((r) => (r.items || []).map((it) => Object.assign({}, it, { _line: r.line })));
          const edit = pieces.map((it, j) => {
            const lines = lnOf(it, it.pline || it._line);
            const opts = lines.flatMap((l) => O.days.map((dd) => { const ck = check(it, null, l, dd); return `<option value="${l}|${dd}">${mdw(dd)} ${l}${ck.ok ? '' : ': 불가'}</option>`; })).join('');
            return `<div class="mvw" style="margin-top:${j ? 8 : 0}px"><b>${esc(it.con)}</b><span class="kd k${it.kind}">${KD[it.kind]}</span><span class="sz">${it.thk != null ? `${(+it.thk).toFixed(2)}×${n0(it.wdt)}` : ''}</span>`
              + `<input type="number" class="mvt" value="${+(+it.t).toFixed(1)}" min="0.1" max="${it.t}" step="0.1" aria-label="넣을 톤">t 를<select class="ad" aria-label="넣을 날짜"><option value="">날짜 고르기…</option>${opts}</select>에 <button type="button" class="go2 adg" disabled>넣기</button></div><div class="pv"></div>`;
          }).join('');
          RA[id] = pieces;
          return `<tr${o.rows[0].rm ? ' class="rmrow"' : ''}><td><div class="con">${esc(o.no)}${o.rows.length > 6 ? ` <span class="sub">행 ${o.rows.length}개</span>` : o.rows.length > 1 ? ` <span class="sub">행 ${o.rows.map((r) => esc(r.con.split('-').pop())).join('·')}</span>` : `-${esc(o.rows[0].con.split('-').pop())}`}</div><div class="sub wrp">${who(o.rows[0])}</div></td>`
            + `<td class="nw">${esc(o.rows[0].line)} ${famCh(o.rows[0].fam)}</td><td>${[...new Set(o.rows.map((r) => r.st || ''))].map(esc).join(' · ')}</td>`
            + `<td class="num"><b>${n0(o.t)}</b></td><td class="nw">${md(o.need)}${o.rows[0].due ? `<div class="sub">납기 ${md(o.rows[0].due)}</div>` : ''}</td><td class="why">${[...new Set(o.rows.map((r) => String(r.why || '').replace(/\bNone\b/g, '강종 미확인')))].map(esc).join('<br>')}</td>`
            + `<td class="nw">${pieces.length ? `<button type="button" class="lnk rab" data-id="${id}">${o.rows[0].rm ? '다시 넣기' : '넣기'}</button>` : ''}</td></tr>`
            + (pieces.length ? `<tr class="mvr${o.rows[0].rm ? ' rmrow' : ''}" id="${id}" hidden><td colspan="7">${edit}</td></tr>` : '');
        }).join('')
        + '</tbody></table></div></div>';
    }).join('');
    return `<section class="card"><h2>미편성 주문 <small>그룹별 · 「넣기」로 원하는 날에 넣을 수 있음(강종·소재·작업 규칙 확인)</small></h2><div class="seg" id="cc-rk">${seg}</div>${grp || '<p class="msg">없음</p>'}</section>`;
  }
  const RA = {};
  function bindRisk() {
    document.querySelectorAll('button.rab').forEach((b) => b.onclick = () => { const r = $(b.dataset.id); r.hidden = !r.hidden; });
    document.querySelectorAll('tr.mvr[id^="ra-"]').forEach((tr) => {
      const P = RA[tr.id];
      tr.querySelectorAll('.mvw').forEach((w, j) => {
        const it = P[j], sel = w.querySelector('select.ad'), go = w.querySelector('button.adg'), pv = w.nextElementSibling, tIn = w.querySelector('.mvt');
        const op = () => { const [tl, td] = sel.value.split('|'); return { op: 'add', con: it.con, kind: it.kind, t: Math.min(it.t, Math.max(0.1, r1(+tIn.value || it.t))), tl, td, item: it, swap: SWAP }; };
        const show = () => {
          if (!sel.value) { pv.innerHTML = ''; go.disabled = true; return; }
          const o = op(), ck = check(it, null, o.tl, o.td);
          if (!ck.ok) {
            go.disabled = true;
            pv.innerHTML = `<span class="no">불가: ${mdw(o.td)} ${o.tl}: ${esc(ck.why)}</span>${ck.alt.length ? ` · 가능한 가장 가까운 날 ${ck.alt.map(([l, dd]) => `<button type="button" class="lnk alt" data-v="${l}|${dd}">${mdw(dd)} ${l}</button>`).join(' ')}` : ' · ' + END() + '까지 가능한 날 없음'}`;
            pv.querySelectorAll('button.alt').forEach((x) => x.onclick = () => { sel.value = x.dataset.v; show(); });
            return;
          }
          go.disabled = false;
          pv.innerHTML = `<span class="ok">가능</span> · ${pvText(preview(o))}`;
        };
        sel.onchange = show; tIn.onchange = show;
        go.onclick = () => { const o = op(); MOVES.push(o); saveMoves(); applyMoves(); render(); if (window.UI && UI.toast) UI.toast(`${o.con} ${n0(o.t)}t → ${mdw(o.td)} ${o.tl}`); };
      });
    });
  }

  /* 판매그룹별 수치(10/29 사용자 '그룹별로 수치 넣자'): 2주 계획 톤 vs 재계획 목표 · 출항일·납기 초과 · 2주 안에 못 넣음 · 이미 늦음 · 계획 적중률 */
  function grpCard() {
    const G = (O.grpSum || []).filter((g) => g.grp !== '더미' && (g.conf + g.plan + g.fcst + g.target + g.riskT + g.odT) >= 1);
    if (!G.length) return '';
    const acc = {};
    ((O.accuracy || {}).versions || []).forEach((v) => v.rows.forEach((r) => Object.entries(r.grp || {}).forEach(([g, [p, h]]) => { const a = (acc[g] = acc[g] || [0, 0]); a[0] += p; a[1] += h; })));
    const hasAcc = Object.keys(acc).length;
    const row = (g) => { const a = acc[g.grp];
      return `<tr><td><b>${esc(g.grp)}</b></td><td class="gbcell">${barIn(g)}</td><td class="num">${g.lateN ? `${g.lateN}건 · ${n0(g.lateT)}t` : '-'}</td>`
        + `<td class="num">${g.riskN ? `${g.riskN}건 · ${n0(g.riskT)}t` : '-'}</td><td class="num ${g.odN ? 'neg' : ''}">${g.odN ? `${g.odN}건 · ${n0(g.odT)}t` : '-'}</td>`
        + (hasAcc ? `<td class="num">${a && a[0] >= 1 ? Math.round(100 * a[1] / a[0]) + '%' : '-'}</td>` : '') + '</tr>'; };
    const T = G.reduce((s, g) => ({ conf: s.conf + g.conf, plan: s.plan + g.plan, fcst: s.fcst + g.fcst, target: s.target + g.target, lateN: s.lateN + g.lateN, lateT: s.lateT + g.lateT, riskN: s.riskN + g.riskN, riskT: s.riskT + g.riskT, odN: s.odN + g.odN, odT: s.odT + g.odT }), { conf: 0, plan: 0, fcst: 0, target: 0, lateN: 0, lateT: 0, riskN: 0, riskT: 0, odN: 0, odT: 0 });
    // 막대(10/29 사용자 '합계로 그래프 표시'): 그룹마다 2주 생산 계획(소재 있음 진한 칸 + 입고 예정 옅은 칸) vs 재계획 목표(세로 선), 맨 위 합계
    const bars = [{ grp: '합계', ...T }, ...G], mx = Math.max(1, ...bars.map((g) => Math.max(g.conf + g.plan + g.fcst, g.target)));
    const P = (v) => (100 * v / mx).toFixed(2) + '%';
    const bar0 = (g, i) => { const a = g.conf + g.plan, b = g.fcst, p = a + b, d = p - g.target;
      return `<div class="gb${i === 0 ? ' gbt' : ''}" title="${esc(g.grp)} · ${END()}까지 생산 계획 ${n0(p)}t(소재 있음 ${n0(a)} · 입고 예정 ${n0(b)}) · 재계획 목표 ${n0(g.target)}t · 차이 ${d >= 0 ? '+' : ''}${n0(d)}t">`
        + `<span class="gbn">${esc(g.grp)}</span><span class="gbr"><i class="a" style="width:${P(a)}"></i><i class="b" style="width:${P(b)}"></i>${g.target >= 1 ? `<em style="left:${P(g.target)}"></em>` : ''}</span>`
        + `<span class="gbv"><b>${n0(p)}</b> / ${n0(g.target)} <small class="${d < -0.5 ? 'neg' : 'sub'}">${d >= 0 ? '+' : ''}${n0(d)}</small></span></div>`; };
    const barIn = (g) => { const a = g.conf + g.plan, b = g.fcst, p = a + b, d = p - g.target;
      return `<div class="gb" title="${esc(g.grp)} · 소재 있음 ${n0(a)} · 입고 예정 ${n0(b)} · 재계획 목표 ${n0(g.target)}t"><span class="gbr"><i class="a" style="width:${P(a)}"></i><i class="b" style="width:${P(b)}"></i>${g.target >= 1 ? `<em style="left:${P(g.target)}"></em>` : ''}</span>`
        + `<span class="gbv"><b>${n0(p)}</b> / ${n0(g.target)} <small class="${d < -0.5 ? 'neg' : 'sub'}">${d >= 0 ? '+' : ''}${n0(d)}</small> <small class="sub">(소재 ${n0(a)} · 입고 ${n0(b)})</small></span></div>`; };
    const chart = `<div class="gbl"><span><i class="a"></i>소재 있음(작업지시 포함)</span><span><i class="b"></i>입고 예정</span><span><em></em>재계획 목표</span><span class="sub">계획 / 목표 · 차이</span></div>`
      ;   // 막대는 아래 표 둘째 칸으로(11/2 사용자 '그래프 하나 표 하나 말고 하나로')
    return `<section class="card"><h2>판매그룹별 <small>${END()}까지 · 톤</small></h2>` + chart + '<div class="scroll"><table class="it gbt-tbl"><thead><tr><th>그룹</th>'
      + '<th>생산 계획 / 재계획 목표 · 차이</th>'
      + '<th class="num" title="그 날 생산하면 출항일(수출)·납기(내수)를 초과하는 주문">출항일·납기 초과</th><th class="num" title="' + END() + '까지 필요하나 미편성인 주문(소재 없음·능력 부족)">' + END() + '까지 미편성</th><th class="num" title="필요 생산일이 이미 지났는데 생산 전">필요일 경과</th>'
      + (hasAcc ? '<th class="num" title="지난 계획 중 그날 실제로 만든 톤 비율">계획 적중률</th>' : '') + '</tr></thead><tbody>'
      + row({ grp: '합계', ...T }).replace('<tr>', '<tr class="tot">') + G.map(row).join('') + '</tbody></table></div></section>';
  }
  /* 계획 적중률(10/29 사용자 '실제와 정합성이 얼마나 맞나'): 매일 게시한 캘린더의 오늘·내일·모레 계획 ↔ MES 생산 실적(계약번호-행번, 생산일 07~07) */
  function accCard() {
    const V = ((O.accuracy || {}).versions || []).slice(-10).reverse();
    const pc = (a, b) => (b >= 1 ? Math.round(100 * a / b) + '%' : '-');
    const sum = (k) => { const R = V.flatMap((v) => v.rows.filter((r) => r.k === k)); const p = R.reduce((s, r) => s + r.planT, 0); return R.length ? `${['오늘', '내일', '모레'][k]} 계획 ${pc(R.reduce((s, r) => s + r.hit, 0), p)} (±1일 ${pc(R.reduce((s, r) => s + r.hit1, 0), p)})` : ''; };
    const body = V.length ? `<p class="msg" style="margin:0 0 8px"><b>${[0, 1, 2].map(sum).filter(Boolean).join(' · ')}</b></p>`
      + '<table class="it"><thead><tr><th>계획 만든 날</th><th>라인</th><th>생산일</th><th class="num">계획 t</th><th class="num">실제 t</th><th class="num">같은 날 맞음</th><th class="num">±1일</th><th class="num">계약 맞음</th></tr></thead><tbody>'
      + V.flatMap((v) => v.rows.map((r) => `<tr><td class="nw">${md(v.asOf)}</td><td>${r.line}</td><td class="nw">${md(r.d)} <small class="sub">${['당일', '다음날', '모레'][r.k]}</small></td><td class="num">${n0(r.planT)}</td><td class="num">${n0(r.actT)}</td>`
        + `<td class="num"><b>${pc(r.hit, r.planT)}</b></td><td class="num">${pc(r.hit1, r.planT)}</td><td class="num">${r.nHit}/${r.nPlan}</td></tr>`)).join('') + '</tbody></table>'
      : '<p class="msg">10/30 아침부터 표시</p>';
    return `<section class="card"><h2>계획 적중률 <small>계획 ↔ 실제 생산</small></h2>${body}</section>`;
  }
  function confirmCard() {
    const nw = nextWeek(), A = O.adherence || [], C = O.confirms || [];
    let who = ''; try { who = localStorage.getItem(WHO_KEY) || ''; } catch (e) { /* 무시 */ }
    const tot = (ln) => nw.reduce((s, d) => { const c = O.lines[ln][O.days.indexOf(d)]; return s + (c ? c.conf + c.plan + c.fcst : 0); }, 0);
    const kst = (t) => { const x = new Date(new Date(t).getTime() + 9 * 36e5).toISOString(); return `${+x.slice(5, 7)}/${+x.slice(8, 10)} ${x.slice(11, 16)}`; };
    const dt2 = dirty(), n = MOVES.length;
    const stat = CONF ? `<b class="okc">확정됨</b> ${kst(CONF.at)}${CONF.who && CONF.who !== '도금 수주' ? ` · ${esc(CONF.who)}` : ''}${CONF.asOf === O.asOf && CONF.moves.length ? ` · 바꾼 것 ${CONF.moves.length}건 포함` : ''}${dt2 ? ` · <b class="no">미저장 수정 있음</b>` : ''}` : (n ? `<b class="no">미확정</b> · 바꾼 것 ${n}건` : '<b class="no">미확정</b>');
    const btn = !CONF ? '다음 주 확정' : dt2 ? '수정 저장' : '다시 저장';
    const adh = A.length ? '<table class="it"><thead><tr><th>확정 주</th><th>저장</th><th class="num">확정 톤</th><th class="num">그 주 실제 생산</th><th class="num">준수율</th><th>라인별</th></tr></thead><tbody>'
      + A.map((a) => `<tr><td class="nw">${mdw(a.week)}~</td><td class="sub nw">${esc(a.who)} ${esc(String(a.at).slice(5, 16).replace('T', ' '))}</td><td class="num">${n0(a.confT)}</td><td class="num">${n0(a.doneT)}</td>`
        + `<td class="num"><b>${a.rate == null ? '-' : Math.round(a.rate * 100) + '%'}</b></td><td class="nw">${Object.entries(a.lines || {}).map(([l, v]) => `${l} ${v.confT ? Math.round(100 * v.doneT / v.confT) : '-'}%`).join(' · ')}</td></tr>`).join('') + '</tbody></table>'
      : '<p class="msg">확정한 주 없음</p>';
    return `<section class="card" id="cg-conf"><h2>다음 주 생산 확정 <small>매주 수요일 오전 · ${md(nw[0])}~${md(nw[6])}(수~화)</small></h2>`
      + '<p class="msg" style="margin:0 0 10px">다음 생산주(수~화, 파란 머리 칸)를 저장 = 공정출하·마케팅과 약속한 주간 편성 · 저장 뒤에도 고쳐서 「수정 저장」 · 지난 주 준수율은 아래</p>'
      + `<div class="cf"><span class="nw">다음 주 생산 1CGL <b>${n0(tot('1CGL'))}t</b> · 2CGL <b>${n0(tot('2CGL'))}t</b></span>`
      + `<button type="button" class="go" id="cc-save">${btn}</button><span class="msg" id="cc-smsg">${stat}</span>`
      + `<input id="cc-who" placeholder="저장한 사람(선택)" value="${esc(who)}" maxlength="20" aria-label="저장한 사람 이름(선택, 기록용)" title="여러 사람이 저장할 때 누가 했는지 남기는 칸, 비워도 됨"></div>`
      + `${adh}</section>`;
  }

  async function save() {
    const nw = nextWeek(), w = $('cc-who').value.trim() || '도금 수주', b = $('cc-save'), m = $('cc-smsg');   // 이름은 기록용(비우면 '도금 수주')
    try { localStorage.setItem(WHO_KEY, $('cc-who').value.trim()); } catch (e) { /* 무시 */ }
    const lines = {};
    const pack = (c) => c.items.map((i) => [i.con, +(+i.t).toFixed(1), i.kind]);
    LINES.forEach((ln) => { lines[ln] = {}; nw.forEach((d) => { const c = cellOf(ln, d); if (c) lines[ln][d] = pack(c); }); });
    const extra = {};                                         // 다음 주 밖이지만 옮긴 날(이번 주 등)도 같이 고정
    MOVES.filter((m) => !m.bad).forEach((m) => [[m.fl, m.fd], [m.tl, m.td]].forEach(([l, d]) => { if (l && d && O.days.includes(d) && !nw.includes(d)) { extra[l] = extra[l] || {}; extra[l][d] = pack(cellOf(l, d)); } }));
    b.disabled = true; m.textContent = '저장 중…';
    try {
      const env = await GP.encryptJSON({ week: nw[0], asOf: O.asOf, built: O.built, lines, extra, moves: cleanMoves() }, PW, `도금 주간 확정 ${nw[0]}`);
      const r = await fetch(SB, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ who: w, week: nw[0], payload: JSON.stringify(env) }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      CONF = { at: new Date().toISOString(), who: w, asOf: O.asOf, moves: cleanMoves() }; SAVED = JSON.stringify(CONF.moves);
      render();
      if (window.UI && UI.toast) UI.toast('다음 주 생산 확정 저장됨');
      return;
    } catch (e) { m.textContent = '⚠ 저장 실패: ' + e.message; }
    b.disabled = false;
  }

  function render() {
    const stale = Math.round((Date.now() - dt(O.asOf).getTime()) / 864e5);
    $('cc-main').innerHTML = (stale >= 2 ? `<div class="card" style="background:var(--warn-bg);color:var(--warn);font-weight:700">자료 기준 ${md(O.asOf)}: ${stale}일 전 자료</div>` : '')
      + calCard() + confirmCard() + riskCard() + fold(grpCard(), `판매그룹별 계획 · 재계획 목표 <small>${END()}까지 · 톤</small>`) + fold(accCard(), '계획 적중률 <small>계획 ↔ 실제 생산</small>');   // 11/11: 결론(확정·경과·라인 부하)은 맨 위 PS.sum, 세부(그룹별·적중률)는 접기
    $('cc-main').querySelectorAll('button.cell[data-d]').forEach((b) => b.onclick = () => openDay(b.dataset.ln, b.dataset.d));
    $('cc-main').querySelectorAll('#cc-rk button').forEach((b) => b.onclick = () => { rk = b.dataset.rk; try { localStorage.setItem(RK_KEY, rk); } catch (e) { /* 무시 */ } render(); });
    $('cc-save').onclick = save;
    bindRisk();
    if ($('mv-clear')) $('mv-clear').onclick = () => { MOVES = []; saveMoves(); applyMoves(); render(); };
    $('cc-main').querySelectorAll('[data-undo]').forEach((b) => b.onclick = () => { MOVES.splice(+b.dataset.undo, 1); saveMoves(); applyMoves(); render(); });
    if (window.PS) PS.sum('G', summary(), spec(), O.asOf);
    if (window.UI) UI.reveal($('cc-main'));
  }
  const fold = (h, t) => (h ? `<details class="fold ps-fd"><summary>${t}</summary>${h.replace(/^<section class="card">\s*<h2>.*?<\/h2>/, '').replace(/<\/section>$/, '')}</details>` : '');
  if ($('cc-dlg')) $('cc-dlg').addEventListener('click', (e) => { if (e.target === $('cc-dlg')) $('cc-dlg').close(); });
  const envReady = GP.latest('cg_calendar.enc.json'), lpReady = GP.latest('latest.plan.enc.json').catch(() => null);   // 11/9: lp = 재계획 실적 기준일(t0)
  let busy = false, ready = false;
  async function unlock(pw) {
    if (O || busy || !pw) return; busy = true;
    const env = await envReady;
    const msg = (t) => { if ($('cc-msg')) $('cc-msg').textContent = t; };
    if (!env) { msg('게시된 자료가 없습니다.'); busy = false; return; }
    try { O = await GP.decryptJSON(env, pw); PW = pw; }
    catch (e) { msg('⚠ 암호가 맞지 않습니다'); busy = false; return; }
    O.base = JSON.parse(JSON.stringify(O.lines));
    const LPd = await lpReady.then((e) => e && GP.decryptJSON(e, pw)).catch(() => null), LPr = (LPd && LPd.result) || {};
    O.planT0 = (LPr.replan || {}).t0 || null;
    window.CG_PLANEV = {}; for (const c of LPr.cal || []) if (!((+c.cap || 0) >= 1) && c.event) window.CG_PLANEV[`${c.line}|${c.date}`] = String(c.event).replace(/\s*\(.*\)$/, '');   // 11/18 검수: 정지 기간을 캘린더 자료 범위 밖(다음 달)까지 이어 보려고: 계획 전체 날짜의 하루 종일 정지   // 11/9: 재계획 표기 = 실적 기준일
    O.sts = {};   // 11/13 AL-STS 날별 톤·예약(재계획 rows 강종 AL-STS · replan.sts.days 예약): 칩·'예약 ○t(D-3 확정)'
    for (const r of LPr.rows || []) if (r[2] === 'AL-STS' && !(O.planT0 && r[0] <= O.planT0)) { const k = `${r[1]}|${r[0]}`; (O.sts[k] = O.sts[k] || { t: 0, res: 0 }).t += +r[4] || 0; }
    for (const [d, l, , rs] of ((LPr.replan || {}).sts || {}).days || []) if (O.sts[`${l}|${d}`]) O.sts[`${l}|${d}`].res = rs;
    O.act = {};   // 11/12 사용자 '11/11 실적만 써놓지 말고 뭘 생산했는지': 지난 날 = MES 실적(재계획 rows, 실적 기준일까지 · 더미 제외): 라인·날 × 강종 × 판매그룹
    for (const r of LPr.rows || []) {
      if (!O.planT0 || r[0] > O.planT0) continue;
      const a = (O.act[`${r[1]}|${r[0]}`] = O.act[`${r[1]}|${r[0]}`] || { t: 0, fam: {}, grp: {}, x: {} }), t = +r[4] || 0, g = GACT[r[3]] || r[3] || '기타';
      a.t += t; a.fam[r[2]] = (a.fam[r[2]] || 0) + t; a.grp[g] = (a.grp[g] || 0) + t; a.x[`${g}|${r[2]}`] = (a.x[`${g}|${r[2]}`] || 0) + t;   // x = 그룹 × 강종(편성 화면 지난 날 펼침)
    }
    /* 11/23 수정 방: 지난 날 라인 합 = MES 도금 실적(plating_actual.daily: 01 일별 가동계획·홈·수주 관제와 같은 값). 재계획 rows 실적은 수요 배정분이라 수요개발그룹 코일이 빠짐. 강종·그룹 나눔은 rows 비율 */
    try { const PAe = await GP.latest('plating_actual.enc.json'), PA = PAe && await GP.decryptJSON(PAe, pw); if (PA && Array.isArray(PA.daily)) for (const r of PA.daily) { if (!(r.d <= (PA.asOf || ''))) continue;   /* 12/1 사용자 '일주일 생산 1,000톤도 안 되나': 실적 기준일까지는 재계획 시작일(t0, 지금 게시 계획 11/21)과 상관없이 MES 실적 — 전엔 11/22~ 실적이 빠져 주간 편성 지난 날이 '–' */ for (const l of ['1CGL', '2CGL']) { const v = r[l]; if (v == null) continue; const k = `${l}|${r.d}`, a = O.act[k]; if (!a) { O.act[k] = { t: v, fam: {}, grp: {}, x: {} }; continue; }   /* 12/1: 실적 0(정지 · 수리)도 '–' 대신 0 · 정지로 */ const f = a.t > 0 ? v / a.t : 1; for (const o of [a.fam, a.grp, a.x]) for (const q of Object.keys(o)) o[q] *= f; a.t = v; } } } catch (e) { /* 실적 자료 없으면 재계획 실적 그대로 */ }
    CONF = await loadConfirm();
    let draft = null; try { draft = localStorage.getItem(MV_KEY()); } catch (e) { /* 무시 */ }
    const same = CONF && CONF.asOf === O.asOf;               // 같은 자료로 저장한 확정본이면 그 수정 내역을 그대로 불러와 이어서 고침(다음 날부터는 계산에 이미 고정돼 들어옴)
    MOVES = draft !== null ? (() => { try { return JSON.parse(draft); } catch (e) { return []; } })() : (same ? CONF.moves : []);
    SAVED = CONF ? JSON.stringify(same ? CONF.moves : []) : null;
    applyMoves(); ready = true;
    if ($('cc-main')) render();
  }
  /* 생산 일정 화면(ct_plan.html)에 붙어 있음: 암호는 화면 공통 잠금(CT.boot)이 받고, 여기서는 저장된 암호로만 엶(ensure) */
  /* 편성 화면(pyeonseong.js)이 이번 생산주 표를 그대로 씀: load(암호) → week() = 이번 주(수~화) 표 HTML · 칸 = button.cell[data-ln][data-d] */
  /* raw() = 이번 생산주(days) + 다음 생산주(days2, 창 안에 있는 날만) 자료(편성 화면이 2주 칸을 직접 그림: 생산 일정 화면 모양은 그대로) */
  const raw = () => { const WS = O && weeks(), W = WS && WS[0]; if (!W) return null; const [w0, days] = W, days2 = (WS[1] || [null, []])[1], i = (d) => O.days.indexOf(d), last = (days2.length ? days2 : days).slice(-1)[0];
    return { w0, days, days2, cell: (ln, d) => O.lines[ln][i(d)], act: (ln, d) => (O.act || {})[`${ln}|${d}`] || null, sts: (ln, d) => stsOf(ln, d), jg: (d) => O.jg[i(d)], over: (ln) => (i(last) === O.days.length - 1 ? over(ln, O.days) : null), end: END() }; };
  window.CGCAL = { raw, load: async (pw) => { await unlock(pw); return ready; }, week: () => { const W = weeks()[0]; return W ? weekTable(W[0], W[1], nextWeek()) : ''; }, items: (ln, d) => { const c = O && O.lines[ln] && O.lines[ln][O.days.indexOf(d)]; return c ? c.items : []; }, stop: (ln, d) => { const c = O.lines[ln][O.days.indexOf(d)]; return !!c && c.cap < 1; }, END: () => (O ? END() : ''),
    ensure: () => { let s = null; try { s = localStorage.getItem(PW_KEY); } catch (x) { /* 무시 */ } if (ready) render(); else unlock(s); } };
})();
