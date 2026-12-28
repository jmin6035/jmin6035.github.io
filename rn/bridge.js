/* 새 판 ↔ 계산 잇기: 옛 화면을 보이지 않는 틀(iframe)로 띄워 그 화면이 계산해 그린 값을 그대로 읽는다.
   숫자를 다시 계산하지 않으므로 옛 화면과 항상 같은 값이 나온다. 단추(월 · 판 · 탭 · 계산 · 저장)는 옛 화면의 단추를 대신 눌러 준다. */
(function () {
  const RN = window.RN, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const T = RN.T = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
  const PWK = 'cgl-analysis-pw';
  async function settle(doc, root, quiet, max) {       // 숫자 올라가기 · 늦게 뜨는 표가 멈출 때까지
    let last = '', same = 0; const t0 = Date.now();
    while (Date.now() - t0 < (max || 20000)) { const el = typeof root === 'string' ? doc.querySelector(root) : (root || doc.body); const h = el ? el.innerHTML.length + '|' + el.textContent.slice(-400) : ''; if (h && h === last) { if (++same >= (quiet || 3)) return true; } else same = 0; last = h; await sleep(200); }
    return false;
  }
  function lockForm(msg) {
    return new Promise((res) => { let b = document.getElementById('rn-lock'); if (!b) { b = document.createElement('div'); b.id = 'rn-lock'; b.className = 'pal on'; b.innerHTML = '<form class="box" style="padding:22px"><div style="font-size:17px;font-weight:740;margin-bottom:12px">분석 암호</div><input type="password" placeholder="분석 암호" aria-label="분석 암호" style="border:1px solid var(--line);border-radius:10px;height:44px;padding:0 14px"><div class="m" style="color:var(--bad);font-size:13.5px;min-height:20px;margin-top:8px"></div><button class="btn" style="margin-top:6px">열기</button></form>'; document.body.append(b); }
      b.querySelector('.m').textContent = msg || ''; const i = b.querySelector('input'); setTimeout(() => i.focus(), 50);
      b.querySelector('form').onsubmit = (e) => { e.preventDefault(); if (!i.value) return; try { localStorage.setItem(PWK, i.value); } catch (x) {} b.remove(); res(); }; });
  }
  RN.lock = lockForm;   // 옛 화면을 띄우지 않는 새 화면(rn/flow.js)도 같은 암호 창
  /* RN.old('gyehoek.html', { ready: '.gk-wrap table', root: '#main' }) → { doc, win, click(sel), wait(), close() } */
  RN.old = async function (url, o) {
    o = o || {};
    for (let attempt = 0; attempt < 3; attempt++) {
      let pw = null; try { pw = localStorage.getItem(PWK); } catch (e) {}
      if (!pw) await lockForm(attempt ? '암호가 틀렸습니다' : '');
      const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + (o.width || 1500) + 'px;height:900px;border:0;visibility:hidden;pointer-events:none';
      const u = '../' + (url.includes('#') ? url.replace('#', (url.includes('?') ? '&' : '?') + 'ui=nx0#') : url + (url.includes('?') ? '&' : '?') + 'ui=nx0');
      const loaded = new Promise((r) => { f.onload = r; }); f.src = u; document.body.append(f); await Promise.race([loaded, new Promise((_, no) => setTimeout(() => no(new Error('화면을 불러오지 못했습니다')), 40000))]);   // 12/23: 한도 없이 기다리다 멈추면 단추가 계속 무반응이던 것
      const doc = () => f.contentDocument, t0 = Date.now(); let ok = false, locked = false;
      while (Date.now() - t0 < (o.timeout || 30000)) {
        const d = doc(); if (d && o.ready && d.querySelector(o.ready)) { ok = true; break; }
        const lk = d && (d.querySelector('#lock:not([hidden]) input[type=password]') || d.querySelector('.lock:not([hidden]) input[type=password]'));
        if (lk && lk.offsetParent !== null && Date.now() - t0 > 2500) { const m = d.querySelector('#msg'); if (!pw || (m && /틀|다시/.test(m.textContent))) { locked = true; break; } }
        await sleep(200);
      }
      if (locked) { f.remove(); try { localStorage.removeItem(PWK); } catch (e) {} continue; }
      if (!ok) { f.remove(); throw new Error('자료를 받지 못했습니다(' + url + ')'); }
      await settle(doc(), o.root, o.quiet, o.max);
      const api = { get doc() { return doc(); }, get win() { return f.contentWindow; }, frame: f,
        wait: () => settle(doc(), o.root, o.quiet, o.max),
        click: async (sel, root) => { const el = typeof sel === 'string' ? doc().querySelector(sel) : sel; if (!el) return false; el.click(); await sleep(60); await settle(doc(), root || o.root, o.quiet, o.max); return true; },
        /* 옛 화면이 처음 읽은 뒤에 더 그려지면(늦게 오는 자료) 알려 준다 — 새 화면이 다시 읽어 고쳐 그리게(12/23 검수: 현황 값이 열 때마다 달랐음) */
        watch: (cb, sel) => { let tm = 0; const el = doc().querySelector(sel || o.root) || doc().body; const mo = new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(cb, 350); }); mo.observe(el, { childList: true, subtree: true, characterData: true }); return mo; },
        close: () => f.remove() };
      return api;
    }
    throw new Error('암호를 확인하지 못했습니다');
  };
  RN.fail = (el, e) => { el.classList.remove('stale'); freshNote(false); el.innerHTML = '<div class="card rnfail" style="padding:28px;color:var(--bad);font-weight:650">' + RN.esc(e && e.message || e) + '</div>'; };
  /* 다시 열 때 바로 보이기: 마지막으로 그린 화면을 이 브라우저에 두었다가 먼저 보여 주고, 새 자료가 오면 바꾼다(머리 줄에 '새 자료 받는 중'). 저장은 화면이 다 그려져 멈춘 뒤 */
  const CK = 'rnc:' + location.pathname.replace(/^.*\//, ''), CMAX = 900000;
  /* 화면 코드가 바뀌면 옛 화면 저장본은 쓰지 않음(12/28: 없앤 '전체 주문 / 판 편성'이 저장본 때문에 먼저 보임) */
  let CV = null; const cver = () => { if (CV == null) { let h = 5381; const t = [...document.scripts].filter((x) => !x.src).map((x) => x.textContent).join(''); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; CV = (h >>> 0).toString(36); } return CV; };
  const cget = () => { try { const o = JSON.parse(localStorage.getItem(CK) || 'null'); return o && o.h && o.v === cver() && Date.now() - o.t < 36 * 3600 * 1000 ? o : null; } catch (e) { return null; } };
  const cput = (h) => { if (h.length > CMAX) return; const v = JSON.stringify({ t: Date.now(), v: cver(), h }); for (let k = 0; k < 4; k++) { try { localStorage.setItem(CK, v); return; } catch (e) { let old = null, ot = Infinity; for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key && key.indexOf('rnc:') === 0 && key !== CK) { let t = 0; try { t = JSON.parse(localStorage.getItem(key)).t; } catch (x) {} if (t < ot) { ot = t; old = key; } } } if (!old) return; localStorage.removeItem(old); } } };
  RN.stale = false;
  const freshNote = (on) => { const f = document.querySelector('.top .fresh'); if (!f) return; let n = document.getElementById('rn-re'); if (on && !n) { n = document.createElement('span'); n.id = 'rn-re'; n.style.cssText = 'display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:99px;font-size:13.5px;font-weight:600;color:var(--ink2);white-space:nowrap'; n.innerHTML = '<span class="spin"></span>새 자료 받는 중'; f.before(n); spinCss(); } else if (!on && n) n.remove(); };
  const spinCss = () => { if (!document.getElementById('rn-spin')) { const st = document.createElement('style'); st.id = 'rn-spin'; st.textContent = '.spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--g);animation:rnsp .8s linear infinite !important}@keyframes rnsp{to{transform:rotate(360deg)}}.noanim .page *{animation-duration:0s !important;animation-delay:0s !important;transition-duration:0s !important}.page.stale{pointer-events:none}.page.stale a[href]{pointer-events:auto}'; document.head.append(st); } };
  document.addEventListener('DOMContentLoaded', () => { const pg = document.querySelector('.page'); if (!pg) return; let tm = 0;
    new MutationObserver(() => { if (RN.stale && !pg.classList.contains('stale')) { RN.stale = false; freshNote(false); }   /* 새로 그려짐 */
      clearTimeout(tm); tm = setTimeout(() => { if (pg.classList.contains('stale') || pg.querySelector('.spin, .rnfail') || document.getElementById('rn-lock') || pg.children.length < 2) return; const c = pg.cloneNode(true); c.querySelectorAll('input, textarea').forEach((i) => { i.removeAttribute('value'); i.textContent = ''; }); c.querySelectorAll('.hv, .hx').forEach((x) => x.classList.remove('hv', 'hx')); cput(c.innerHTML); }, 2500); }).observe(pg, { childList: true, subtree: true }); });
  RN.loading = (el, t) => { const c = el.classList.contains('page') && !RN.__shown ? cget() : null; RN.__shown = 1; if (c) { spinCss(); document.body.classList.add('noanim'); el.classList.add('stale'); el.innerHTML = c.h; RN.stale = true; freshNote(true); const un = new MutationObserver(() => { if (!el.querySelector(':scope > [data-stale-mark]')) { el.classList.remove('stale'); un.disconnect(); RN.stale = false; freshNote(false); } }); const mk = document.createElement('i'); mk.setAttribute('data-stale-mark', ''); mk.hidden = true; el.append(mk); un.observe(el, { childList: true }); return; } el.innerHTML = '<div class="card en" style="padding:34px 28px;display:flex;align-items:center;gap:12px;color:var(--ink3)"><span class="spin"></span>' + RN.esc(t || '자료 받는 중') + '</div>'; if (!document.getElementById('rn-spin')) { const s = document.createElement('style'); s.id = 'rn-spin'; s.textContent = '.spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--g);animation:rnsp .8s linear infinite}@keyframes rnsp{to{transform:rotate(360deg)}}'; document.head.append(s); } };
  /* 머리 줄 메뉴 · 자료 시각: 옛 틀에서 읽는다 */
  RN.frame = function (doc, fallback) {
    const nav = []; let g = null;
    doc.querySelectorAll('.shell-nav > *').forEach((e) => { if (e.matches('a.nv-m')) { g = { no: T(e.querySelector('.nv-no')), name: T(e.querySelector('span')).replace(/^\d+/, ''), sub: [] }; nav.push(g); } else if (e.matches('.nv-sub') && g) e.querySelectorAll('a').forEach((a) => g.sub.push({ t: T(a), href: a.getAttribute('href') })); });
    const fr = doc.querySelector('#ui-fresh-m span') || doc.querySelector('.fresh span'); const m = fr && T(fr).match(/실적 ?([\d/]+)까지 · 자료 (.+)$/);
    return { nav: nav.length ? nav : fallback.nav, fresh: m ? { act: m[1], data: m[2] } : fallback.fresh };
  };
})();
