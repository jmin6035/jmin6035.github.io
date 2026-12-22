/* 새 판 ↔ 계산 잇기: 옛 화면을 보이지 않는 틀(iframe)로 띄워 그 화면이 계산해 그린 값을 그대로 읽는다.
   숫자를 다시 계산하지 않으므로 옛 화면과 항상 같은 값이 나온다. 단추(월 · 판 · 탭 · 계산 · 저장)는 옛 화면의 단추를 대신 눌러 준다. */
(function () {
  const RN = window.RN, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const T = RN.T = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
  const PWK = 'cgl-analysis-pw';
  async function settle(doc, root, quiet, max) {       // 숫자 올라가기 · 늦게 뜨는 표가 멈출 때까지
    let last = '', same = 0; const t0 = Date.now();
    while (Date.now() - t0 < (max || 20000)) { const el = typeof root === 'string' ? doc.querySelector(root) : (root || doc.body); const h = el ? el.innerHTML.length + '|' + el.textContent.slice(-400) : ''; if (h && h === last) { if (++same >= (quiet || 3)) return true; } else same = 0; last = h; await sleep(300); }
    return false;
  }
  function lockForm(msg) {
    return new Promise((res) => { let b = document.getElementById('rn-lock'); if (!b) { b = document.createElement('div'); b.id = 'rn-lock'; b.className = 'pal on'; b.innerHTML = '<form class="box" style="padding:22px"><div style="font-size:17px;font-weight:740;margin-bottom:12px">분석 암호</div><input type="password" placeholder="분석 암호" aria-label="분석 암호" style="border:1px solid var(--line);border-radius:10px;height:44px;padding:0 14px"><div class="m" style="color:var(--bad);font-size:13.5px;min-height:20px;margin-top:8px"></div><button class="btn" style="margin-top:6px">열기</button></form>'; document.body.append(b); }
      b.querySelector('.m').textContent = msg || ''; const i = b.querySelector('input'); setTimeout(() => i.focus(), 50);
      b.querySelector('form').onsubmit = (e) => { e.preventDefault(); if (!i.value) return; try { localStorage.setItem(PWK, i.value); } catch (x) {} b.remove(); res(); }; });
  }
  /* RN.old('gyehoek.html', { ready: '.gk-wrap table', root: '#main' }) → { doc, win, click(sel), wait(), close() } */
  RN.old = async function (url, o) {
    o = o || {};
    for (let attempt = 0; attempt < 3; attempt++) {
      let pw = null; try { pw = localStorage.getItem(PWK); } catch (e) {}
      if (!pw) await lockForm(attempt ? '암호가 틀렸습니다' : '');
      const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + (o.width || 1500) + 'px;height:900px;border:0;visibility:hidden;pointer-events:none';
      const u = '../' + (url.includes('#') ? url.replace('#', (url.includes('?') ? '&' : '?') + 'ui=nx0#') : url + (url.includes('?') ? '&' : '?') + 'ui=nx0');
      const loaded = new Promise((r) => { f.onload = r; }); f.src = u; document.body.append(f); await loaded;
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
        close: () => f.remove() };
      return api;
    }
    throw new Error('암호를 확인하지 못했습니다');
  };
  RN.fail = (el, e) => { el.innerHTML = '<div class="card" style="padding:28px;color:var(--bad);font-weight:650">' + RN.esc(e && e.message || e) + '</div>'; };
  RN.loading = (el, t) => { el.innerHTML = '<div class="card en" style="padding:34px 28px;display:flex;align-items:center;gap:12px;color:var(--ink3)"><span class="spin"></span>' + RN.esc(t || '자료 받는 중') + '</div>'; if (!document.getElementById('rn-spin')) { const s = document.createElement('style'); s.id = 'rn-spin'; s.textContent = '.spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--g);animation:rnsp .8s linear infinite}@keyframes rnsp{to{transform:rotate(360deg)}}'; document.head.append(s); } };
  /* 머리 줄 메뉴 · 자료 시각: 옛 틀에서 읽는다 */
  RN.frame = function (doc, fallback) {
    const nav = []; let g = null;
    doc.querySelectorAll('.shell-nav > *').forEach((e) => { if (e.matches('a.nv-m')) { g = { no: T(e.querySelector('.nv-no')), name: T(e.querySelector('span')).replace(/^\d+/, ''), sub: [] }; nav.push(g); } else if (e.matches('.nv-sub') && g) e.querySelectorAll('a').forEach((a) => g.sub.push({ t: T(a), href: a.getAttribute('href') })); });
    const fr = doc.querySelector('#ui-fresh-m span') || doc.querySelector('.fresh span'); const m = fr && T(fr).match(/실적 ?([\d/]+)까지 · 자료 (.+)$/);
    return { nav: nav.length ? nav : fallback.nav, fresh: m ? { act: m[1], data: m[2] } : fallback.fresh };
  };
})();
