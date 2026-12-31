/* '지금 MES 다시 읽기' 단추(12/31 사용자 '제안도 적용해라' — 지휘 방 10:55 넘김).
   MES 에서 종결 · 매치 · 작업지시를 한 직후 2시간 갱신을 기다리지 않고 사이트에 반영되게.
   누르면 Supabase cgl_capcalc 에 신호 한 줄(skey 'scr_now') → 방 쪽 저장 지켜보기(tools/save_watch.py)가 보고 사내 PC 에 화면 다시 읽기 신호 →
   MES 작업지시 대상 선정(컬러 1010 · 도금 1010) · 도금 주문진도(1060) 화면이 올라오면 대상재를 다시 만들어 게시(보통 5~10분).
   붙는 자리: 컬러 사이트 .mk-asof · 도금 사이트 .d-asof · 가동포털 주차별 대상재 .ph .as · 도금 차수 .hd .at(머리 'MES … 기준' 옆).
   연타 막기: 마지막 요청이 15분 안이면 누구 화면이든 'MES 요청함 HH:MM'으로 꺼 둠. */
(function () {
  'use strict';
  const API = 'https://gatcqxrzaonjsixajrwd.supabase.co/rest/v1/cgl_capcalc', KEY = 'sb_publishable_BlfAhxz_v3yg6iJw_nbRaA_YMFAOS7K';
  const SEL = '.mk-asof, .d-asof, .ph .as, .hd .at', HOLD = 15 * 60e3;
  const who = /\/mk\//.test(location.pathname) ? 'mk' : /\/dg\//.test(location.pathname) ? 'dg' : 'rn';
  const hm = (t) => new Date(t + 9 * 3600e3).toISOString().slice(11, 16);
  let last = 0, asked = false;
  const css = document.createElement('style');
  css.textContent = '.scrnow{display:inline-flex;align-items:center;gap:6px;margin-left:10px;white-space:nowrap;flex:none}'
    + '.scrnow button{font:inherit;font-size:13.5px;font-weight:600;height:30px;padding:0 12px;border-radius:7px;border:1px solid #c9d3df;background:#fff;color:#1d3b5c;cursor:pointer}'
    + '.scrnow button:hover:not(:disabled){background:#eef3f9}.scrnow button:disabled{color:#8a96a3;cursor:default;background:#f4f6f8}'
    + '.scrnow button i{font-style:normal}'
    + '@media (max-width:1440px){.scrnow{margin-left:6px}.scrnow button{padding:0 9px}.scrnow button i{display:none}'
    // 12/31 검수 1148 틀림 1: 도금 사이트 관리자 1366 창에서 이 단추만큼 머리 줄이 넘쳐 '저장' 이 둘째 줄로 밀림 → 컬러 · 도금 사이트는 'MES … 기준' 글 아래 둘째 줄에 작게(머리 줄 폭을 늘리지 않음)
    + '.d-asof .scrnow,.mk-asof .scrnow{display:flex;margin:2px 0 0}.d-asof .scrnow button,.mk-asof .scrnow button{height:22px;font-size:12.5px;padding:0 8px;border-radius:6px}}';
  document.head.appendChild(css);

  async function read() {                                  // 마지막 요청 시각(모든 사람 것)
    try {
      const r = await fetch(`${API}?select=at&skey=eq.scr_now&state=eq.save&order=id.desc&limit=1&apikey=${KEY}`, { cache: 'no-store' });
      const a = r.ok ? await r.json() : [];
      last = a.length ? new Date(a[0].at).getTime() : 0;
    } catch (e) { /* 못 읽으면 단추는 켠 채로 */ }
    paint();
  }
  function paint() {
    const on = Date.now() - last < HOLD;
    document.querySelectorAll('.scrnow').forEach((w) => {
      const b = w.querySelector('button');
      b.disabled = on || asked;
      b.innerHTML = on ? `MES 요청함 ${hm(last)}` : '<i>지금 </i>MES 다시 읽기';   // 상태는 단추 안에(1366 창에서 옆 단추를 밀지 않게)
      b.title = on ? `${hm(last)} 에 MES 다시 읽기를 요청했습니다. 보통 5~10분, 사내 PC 가 정기 실행 중이면 30분쯤 뒤 반영되고, 새로 고침하면 머리의 MES 기준 시각이 바뀝니다. 15분 안에는 다시 누를 수 없습니다.` : 'MES 에서 종결 · 매치 · 작업지시를 했으면 눌러 주세요. 사내 PC 가 MES 화면을 다시 읽어 보통 5~10분(정기 실행 중이면 30분쯤) 뒤 반영합니다.';
    });
  }
  async function ask() {
    if (asked || Date.now() - last < HOLD) return;
    asked = true; paint();
    try {
      await read();
      if (Date.now() - last >= HOLD) {
        const r = await fetch(API, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ who, skey: 'scr_now', state: 'save', payload: JSON.stringify({ page: location.pathname }) }) });
        if (!r.ok) throw new Error('요청 실패 ' + r.status);
        last = Date.now();
      }
    } catch (e) { alert(e.message); }
    asked = false; paint();
  }
  const inner = (el) => el.matches('.d-asof, .mk-asof');   // 컬러 · 도금 사이트: 기준 글 안에(좁은 창에서 둘째 줄로 내려감) · 가동포털: 기준 글 옆
  const has = (el) => inner(el) ? !!el.querySelector(':scope > .scrnow') : !!(el.nextElementSibling && el.nextElementSibling.classList.contains('scrnow'));
  function mount() {
    document.querySelectorAll(SEL).forEach((el) => {
      if (has(el) || !/기준|주문 자료|MES/.test(el.textContent)) return;
      const w = document.createElement('span');
      w.className = 'scrnow';
      w.innerHTML = '<button type="button"></button>';
      w.querySelector('button').onclick = ask;
      if (inner(el)) el.appendChild(w); else el.after(w);
    });
    paint();
  }
  new MutationObserver(() => { if ([...document.querySelectorAll(SEL)].some((el) => !has(el) && /기준|주문 자료|MES/.test(el.textContent))) mount(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  read();
  setInterval(read, 60e3);
})();
