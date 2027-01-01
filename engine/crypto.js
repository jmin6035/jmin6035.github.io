/* 결과 게시용 암호화: 결과 JSON → (gzip) → AES-GCM 256, 키 = PBKDF2-SHA256(암호, 60만 회).
   암호화·복호화 모두 브라우저 안에서만 한다(WebCrypto). 게시 파일은 암호 없이는 읽을 수 없다. */
(function (root) {
  const GP = root.GP || (root.GP = {});
  const ITER = 600000;
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function pipe(u8, Stream, mode) {
    const s = new Blob([u8]).stream().pipeThrough(new Stream(mode));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function derive(pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  /* 푼 키는 이 화면이 떠 있는 동안 메모리에만 둠(같은 파일을 화면·관제 띠가 두 번 풀 때 PBKDF2 60만 회를 다시 하지 않게).
     꺼낼 수 없는 키(extractable = false)이고 localStorage·sessionStorage 에는 쓰지 않음 — 화면을 닫으면 사라짐 */
  const KEYS = new Map();
  /* 12/23 사용자 '로딩이 너무 오래 걸린다': 화면 하나가 게시 파일 6~10개를 읽는데 파일마다 PBKDF2 60만 회를 새로 해서 화면을 열 때마다 몇 초씩 걸렸음.
     푼 키를 이 브라우저의 IndexedDB 에 둠 → 같은 파일은 다음 화면부터 바로 풂. 꺼낼 수 없는 키(extractable = false) 그대로 넣고, 이름에는 암호 대신 암호의 SHA-256 을 씀. 3일 지난 것은 지움 */
  const KDB = (() => {
    let dbp = null; const DAY3 = 3 * 864e5;
    const open = () => dbp || (dbp = new Promise((ok) => { try { const r = indexedDB.open('gp-keys', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch (e) { ok(null); } }));
    const run = async (mode, f) => { const db = await open(); if (!db) return null; return new Promise((ok) => { try { const t = db.transaction('k', mode), q = f(t.objectStore('k')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } }); };
    return { get: async (id) => { const v = await run('readonly', (s) => s.get(id)); return v && v.k && Date.now() - v.t < DAY3 ? v.k : null; },
      put: (id, k) => run('readwrite', (s) => { s.put({ k, t: Date.now() }, id); if (Math.random() < 0.03) s.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { if (Date.now() - c.value.t > DAY3) c.delete(); c.continue(); } }; return null; }) };
  })();
  const pwId = async (pw) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gp-key|' + pw))));
  function key(pw, salt, iter) {
    const id = iter + '|' + b64(salt) + '|' + pw;
    if (!KEYS.has(id)) {
      const p = (async () => { let did = null; try { if (typeof indexedDB !== 'undefined') { did = iter + '|' + b64(salt) + '|' + await pwId(pw); const k = await KDB.get(did); if (k) return k; } } catch (e) { did = null; }
        const k = await derive(pw, salt, iter); if (did) KDB.put(did, k).catch(() => {}); return k; })();
      KEYS.set(id, p); p.catch(() => KEYS.delete(id));
    }
    return KEYS.get(id);
  }
  GP.encryptJSON = async function (obj, pw, label) {
    let data = new TextEncoder().encode(JSON.stringify(obj));
    const gz = typeof CompressionStream !== 'undefined';
    if (gz) data = await pipe(data, CompressionStream, 'gzip');
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pw, salt, ITER), data));
    return { app: 'cgl-plan-enc', v: 1, label: label || '', created: new Date().toISOString(), kdf: 'PBKDF2-SHA256', iter: ITER, gzip: gz, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  };
  GP.decryptJSON = async function (env, pw) {
    if (!env || env.app !== 'cgl-plan-enc') throw new Error('게시 파일 형식이 아닙니다');
    let data;
    try { data = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, await key(pw, unb64(env.salt), env.iter), unb64(env.ct))); }
    catch (e) { throw new Error('암호가 틀렸습니다'); }
    if (env.gzip) data = await pipe(data, DecompressionStream, 'gzip');
    const obj = JSON.parse(new TextDecoder().decode(data));
    /* 11/23 사용자(메일 '마생산 주문량 확인' 1·2, 판매생산프로세스혁신 TF): 가공 주문서·재고기반 제품 주문은 미생산 주문·소재 매치 전 주문이 아님 → 주문 자료에서 뺌(가동포털·판생 모든 화면이 이 자리를 지나감) */
    if (obj && env.__nm && GP.ORDER_FILES.has(env.__nm)) {
      if (Array.isArray(obj.rows)) obj.rows = obj.rows.filter((r) => !GP.notOrder(r && (r.con || r.id)));
      if (Array.isArray(obj.orders)) obj.orders = obj.orders.filter((r) => !GP.notOrder(Array.isArray(r) ? r[0] : r && (r.con || r.id)));
    }
    return obj;
  };
  /* 주문에서 빼는 계약번호(사용자 11/23 규칙, docs/32): 계약번호 2·3·4번째 = 통과공정 도금·컬러·가공.
     ① 가공 자리가 K(SKELP)·L(SLIT+SHEET)·S(SHEET) = 가공 주문서 ② 도금·컬러 자리가 둘 다 X = 재고기반 제품 주문(목전·충당) */
  GP.notOrder = (c) => { const s = String(c || ''); return s.length >= 5 && s[0] === 'P' && ('KLS'.includes(s[3]) || (s[1] === 'X' && s[2] === 'X')); };
  GP.ORDER_FILES = new Set(['cg_order_progress.enc.json', 'cc_order_progress.enc.json', 'ps_base.enc.json']);
  // 게시 파일 위치(사이트 기준 상대경로). 사내 서버로 옮기면 여기만 바꾸거나 ?src= 로 지정
  GP.PUBLISH_PATH = 'published/latest.plan.enc.json';
  // 게시본 위치: 사내 PC 자동 실행기(Supabase) + 계획 화면 수동 게시(GitHub). 둘 다 읽어 더 최근 것을 보여줌
  GP.SUPABASE_URL = 'https://gatcqxrzaonjsixajrwd.supabase.co';
  GP.PUBLISH_SOURCES = [GP.SUPABASE_URL + '/storage/v1/object/public/published/latest.plan.enc.json', GP.PUBLISH_PATH];
  /* 원격(Supabase)에 없는 파일은 한 번 확인하면 이 브라우저에서 30분 동안 다시 묻지 않음(화면마다 2~8건씩 400 이 나던 것 — 대부분의 게시 파일은 사이트 쪽에만 있음).
     없는 파일 주소와 시각만 localStorage 에 적음(내용·암호 아님). 사내 PC 가 새로 올리면 30분 안에 다시 확인 */
  const MISS_KEY = 'gp-remote-miss', MISS_MS = 30 * 60 * 1000;
  const missGet = () => { try { return JSON.parse(localStorage.getItem(MISS_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const missSet = (u) => { try { const m = missGet(), now = Date.now(); for (const k of Object.keys(m)) if (now - m[k] > MISS_MS) delete m[k]; m[u] = now; localStorage.setItem(MISS_KEY, JSON.stringify(m)); } catch (e) { /* 무시 */ } };
  GP.fetchPublished = async function (sources = GP.PUBLISH_SOURCES) {
    const miss = missGet(), now = Date.now();
    const got = await Promise.all(sources.map(async (u) => {
      const remote = /^https?:/.test(u);
      if (remote && miss[u] && now - miss[u] < MISS_MS) return null;
      try {
        const r = await fetch(u + (remote ? `?v=${Date.now()}` : ''), { cache: 'no-store' });   // CDN 캐시 우회
        if (!r.ok && remote && (r.status === 400 || r.status === 404)) missSet(u);   // Supabase 공개 저장소는 없는 파일에 400 을 줌
        return r.ok ? await r.json() : null;
      } catch (e) { return null; }
    }));
    const stamp = (e) => (e && (e.created || e.savedAt)) || '';
    return got.filter(Boolean).sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1))[0] || null;
  };
  // 화면 자료: 사내 PC 자동 실행기(Supabase)와 GitHub 게시본 중 더 최근 것. 같은 화면에서 같은 파일을 여러 곳이 찾으면(화면·관제 띠) 한 번만 받음(20초)
  /* 11/21 수정 방(검수 다듬기 'Supabase 400 콘솔 오류'): 사내 PC 가 원격(Supabase)에 올리는 파일만 원격에 물음 — 목록 = cglplan/auto.py(latest.plan·analysis·mesdata·extradata)·pages.py(게시 화면 자료 7종) + color_calc_mes.
     사내 PC 가 새 파일을 원격에 올리게 되면 이 목록에 이름을 더할 것(없으면 사이트 게시본만 읽음) */
  GP.REMOTE = new Set(['latest.plan.enc.json', 'analysis.enc.json', 'mesdata.enc.json', 'extradata.enc.json', 'color_actual.enc.json', 'plating_actual.enc.json', 'procure.enc.json', 'portal.enc.json', 'planstock.enc.json', 'color_cond.enc.json', 'act_detail.enc.json', 'color_calc_mes.enc.json']);
  const LATEST = new Map();
  /* 11/25 장치 방 넘김(Supabase 전송량 한도): 원격 파일은 사이트 사본을 먼저 받고, 원격 status.json 저장 시각(runAt)이 사이트 사본보다 새로울 때만 원격에서도 받음
     (사내 PC 가 방금 올린 더 새 자료가 있으면 지금처럼 그쪽을 보여 줌). status.json 은 공통 머리(UI.statusP)가 받은 것을 같이 씀, 없으면 여기서 한 번만 */
  let RS = null, RST = 0; const T0 = Date.now();
  const remoteStatus = () => {   // 화면을 연 뒤 5분 안 = 공통 머리가 받은 값, 그 뒤(상시 화면 자동 새로 고침)는 5분마다 한 번 다시 받음
    if (Date.now() - T0 < 3e5 && typeof UI !== 'undefined' && UI && UI.statusP) return UI.statusP.then(() => UI.statusRemote || null).catch(() => null);
    if (!RS || Date.now() - RST > 3e5) { RST = Date.now(); RS = fetch(GP.SUPABASE_URL + '/storage/v1/object/public/published/status.json?v=' + Date.now(), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null); }
    return RS;
  };
  const tms = (s) => { const t = Date.parse(String(s || '').replace(/\+00:00$/, 'Z')); return isNaN(t) ? 0 : t; };
  /* 11/30 사용자 '막아'(Supabase 무료 한도 — 사람이 연 화면이 새 자료 틈에 큰 파일을 Supabase 에서 받는 몫 0 으로): 화면은 사이트 사본만 읽음. 아래 원격 비교는 쓰지 않음(되돌릴 때 REMOTE_OFF=false) */
  const REMOTE_OFF = true;
  const remoteLatest = async (name) => {
    if (REMOTE_OFF) return GP.fetchPublished(['published/' + name]);
    const site = await GP.fetchPublished(['published/' + name]), st = await remoteStatus();
    if (!st || !st.runAt) return site;                                                   // 원격 상태를 못 받음(402 등) = 사이트 사본만
    if (site && tms(st.runAt) <= tms(site.created || site.savedAt)) return site;          // 사이트 사본이 같거나 더 새로움
    const rem = await GP.fetchPublished([GP.SUPABASE_URL + '/storage/v1/object/public/published/' + name]);
    const stamp = (e) => (e && (e.created || e.savedAt)) || '';
    if (rem) rem.__src = 'remote';   // 자료 상태 화면이 '자동 갱신 · 수동 게시' 출처를 보임
    return [rem, site].filter(Boolean).sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1))[0] || null;
  };
  /* 1/1 지휘 방 · 사용자 '12월 실적은 따로 챙기고, 1월로 전면개편': 주소에 ?arc=2026-12 → 이 탭(틀 안 옛 화면 포함, sessionStorage)에서는 보관 자료(published/archive_2026-12/)를 먼저 읽음.
     보관에 없는 파일은 지금 자료. ?arc= (빈 값) 이면 지금 자료로 돌아감 */
  GP.ARC = (() => { try { const q = new URLSearchParams(location.search).get('arc'); if (q !== null) { if (/^\d{4}-\d{2}$/.test(q)) sessionStorage.setItem('gp-arc', q); else sessionStorage.removeItem('gp-arc'); } return sessionStorage.getItem('gp-arc') || ''; } catch (e) { return ''; } })();
  GP.latest = (name) => {
    const c = LATEST.get(name); if (c && Date.now() - c.t < 20000) return c.p;
    const pN = () => (GP.REMOTE.has(name.replace(/^test\./, '')) ? remoteLatest(name) : GP.fetchPublished(['published/' + name]));
    const p0 = GP.ARC ? GP.fetchPublished(['published/archive_' + GP.ARC + '/' + name]).then((e) => e || pN()) : pN();
    const p = p0.then((e) => { if (e && typeof e === 'object') e.__nm = name; return e; });   // 파일 이름 표시(주문 자료 거르기용)
    LATEST.set(name, { t: Date.now(), p }); return p;
  };
  GP.PUBLISH_REPO = { owner: 'jmin6035', repo: 'jmin6035.github.io', branch: 'main' };

  /* GitHub에 바로 게시(관리자용). token: 이 저장소 Contents 쓰기 권한만 준 fine-grained 토큰. 브라우저 → GitHub API 직접 호출 */
  GP.publishToGitHub = async function (env, token, path = GP.PUBLISH_PATH) {
    const { owner, repo, branch } = GP.PUBLISH_REPO;
    const api = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
    const h = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
    let sha;
    const cur = await fetch(`${api}?ref=${branch}`, { headers: h });
    if (cur.ok) sha = (await cur.json()).sha;
    else if (cur.status !== 404) throw new Error(`GitHub 확인 실패 HTTP ${cur.status} (토큰 권한 확인)`);
    const body = { message: `계획 결과 게시 ${env.label || ''}`.trim(), content: btoa(unescape(encodeURIComponent(JSON.stringify(env)))), branch };
    if (sha) body.sha = sha;
    const r = await fetch(api, { method: 'PUT', headers: h, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`게시 실패 HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return true;
  };
  if (typeof module !== 'undefined') module.exports = GP;
})(typeof self !== 'undefined' ? self : globalThis);

/* 11/23 수정 방: 게시 자료(Python 이 만든 글)의 긴 줄표 ' — ' 를 화면 글자에서만 ': ' 로(AI스러운 글 U16, 화면 코드 문구는 원본에서 바꿈).
   본 화면만(판생 pan/ 은 판생 관문 대상이라 제외). 공통으로 읽히는 파일이 이것뿐이라 여기 둠(ui/shell.js 는 작업 방이 고치는 중) */
(function () {
  if (typeof document === 'undefined' || typeof location === 'undefined' || /\/pan\//.test(location.pathname)) return;
  /* 11/24: 자료 글의 단위 'h'(669h → 669시간) · 앞에 붙은 물결(실적 ~11/21 → 실적 11/21까지)도 같이(검수 U7). 기간 'A~B' 는 그대로 */
  const HT = /\d(\.\d+)?h(?![A-Za-z])/, TL = /(^|[\s(])~(\d{1,2}\/\d{1,2})/;
  const fx = (v) => v.replace(/남은 날/g, '잔여일').replace(DASH, ': ').replace(/(\d(?:\.\d+)?)h(?![A-Za-z])/g, '$1시간').replace(/(^|[\s(])~(\d{1,2}\/\d{1,2})/g, '$1$2까지');
  const DASH = / \u2014 /g, dashFix = (root) => {
    if (!root) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let nd;
    while ((nd = tw.nextNode())) { const v = nd.nodeValue; if ((v.indexOf(' \u2014 ') >= 0 || v.indexOf('남은 날') >= 0 || HT.test(v) || TL.test(v)) && !(nd.parentElement && nd.parentElement.closest('script,style,textarea,code,pre,input'))) nd.nodeValue = fx(v); }
    root.querySelectorAll('[title]').forEach((e) => { const v = e.title; if (v.indexOf(' \u2014 ') >= 0 || HT.test(v) || TL.test(v)) { const w = fx(v); if (w !== v) e.title = w; } });
  };
  let t = null; const go = () => { dashFix(document.body); new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => dashFix(document.body), 120); }).observe(document.body, { childList: true, subtree: true, characterData: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
