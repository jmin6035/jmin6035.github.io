/* 판생 엑셀 시트 수식 그대로 계산(12/7 사용자 '숫자를 바꾸면 엑셀처럼 수식이 전부 자동으로 · 니 수식이 틀릴 수도 있으니까').
   자료 = published/pan_xlf.enc.json(gadong-plan/tools/pan_xlf.py): 시트마다 입력값 v · 엑셀 수식을 옮긴 식 f · 다른 시트 저장값 x · 엑셀 저장값 c(대조용).
   XLF.make(B, '회의', 고친 칸) → val('E9') 가 엑셀과 같은 계산(SUM · ROUND · CONCATENATE · IFERROR · SUMPRODUCT, 빈칸 = 0, 0으로 나누기 = 오류). */
(() => {
  const ERR = { xl: 1 }, BUSY = { busy: 1 }, EV = { e: '#ERR' };
  let cur = null;
  const ci = (s) => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
  const cl = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const sp = (a) => { const m = /^([A-Z]+)(\d+)$/.exec(a); return [ci(m[1]), +m[2]]; };
  const N = (x) => { if (x == null || x === '') return 0; if (typeof x === 'number') return x; if (typeof x === 'boolean') return x ? 1 : 0; const t = String(x).trim(); if (t !== '' && !isNaN(+t)) return +t; throw ERR; };
  const T = (x) => (x == null ? '' : typeof x === 'number' ? String(Math.round(x * 1e10) / 1e10) : String(x));
  const D = (a, b) => { const y = N(b); if (y === 0) throw ERR; return N(a) / y; };
  const C = (a, b, op) => { const x = a == null ? 0 : a, y = b == null ? 0 : b; switch (op) { case '=': return x === y; case '<>': return x !== y; case '<': return x < y; case '>': return x > y; case '<=': return x <= y; default: return x >= y; } };
  const E = (f, g) => { try { return f(); } catch (e) { if (e === ERR) return g(); throw e; } };
  const X = () => { throw ERR; };
  const flat = (a) => (Array.isArray(a) ? a : [a]);
  const F = {
    SUM: (...a) => a.reduce((q, x) => (Array.isArray(x) ? q + x.reduce((p, y) => p + (typeof y === 'number' ? y : 0), 0) : q + N(x)), 0),
    ROUND: (x, n) => { const v = N(x), d = Math.pow(10, N(n)), r = Math.round(Math.abs(v) * d * (1 + 1e-15)) / d; return v < 0 ? -r : r; },
    CONCATENATE: (...a) => a.map(T).join(''),
    SUMPRODUCT: (...a) => { const A = a.map(flat), n = A[0].length; let s = 0; for (let i = 0; i < n; i++) { let p = 1; for (const z of A) { const y = z[i]; p *= typeof y === 'number' ? y : 0; } s += p; } return s; },
    IF: (c, a, b) => (c && c !== 0 ? a : b === undefined ? false : b),
    MAX: (...a) => Math.max(...a.flatMap(flat).filter((y) => typeof y === 'number')), MIN: (...a) => Math.min(...a.flatMap(flat).filter((y) => typeof y === 'number')),
    ABS: (x) => Math.abs(N(x)), AVERAGE: (...a) => { const z = a.flatMap(flat).filter((y) => typeof y === 'number'); if (!z.length) throw ERR; return z.reduce((p, y) => p + y, 0) / z.length; },
  };
  const G = (sh, a) => cur.get(sh, a), R = (sh, a, b) => { const [c1, r1] = sp(a), [c2, r2] = sp(b), out = []; for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) out.push(cur.get(sh, cl(c) + r)); return out; };
  const FN = new Map();   /* 시트마다 한 번에 옮긴 식 묶음 */
  const fnsOf = (B, key) => { const k = B.book + '|' + key; if (FN.has(k)) return FN.get(k); const S = B.sheets[key], src = 'return {' + Object.entries(S.f).map(([a, js]) => `${JSON.stringify(a)}:()=>(${js})`).join(',') + '};';
    const o = new Function('G', 'R', 'N', 'T', 'D', 'C', 'E', 'F', 'X', src)(G, R, N, T, D, C, E, F, X); FN.set(k, o); return o; };
  function make(B, key, edits) {
    const S = B.sheets[key], own = S.name, ED = edits || {}, memo = new Map(), fns = fnsOf(B, key);
    const self = {
      val(a) { if (a in ED) return ED[a]; if (a in fns) { if (memo.has(a)) { const m = memo.get(a); if (m === BUSY) return EV; return m; } memo.set(a, BUSY); const was = cur; cur = self; let v; try { v = fns[a](); if (v == null) v = 0; if (typeof v === 'boolean') v = v ? 1 : 0; if (typeof v === 'number' && !isFinite(v)) v = EV; } catch (e) { if (e !== ERR) throw e; v = EV; } finally { cur = was; } memo.set(a, v); return v; }
        return a in S.v ? S.v[a] : null; },
      get(sh, a) { if (sh && sh !== own) { const v = (S.x[sh] || {})[a]; return v === undefined ? null : v; } const v = self.val(a); if (v === EV) throw ERR; return v; },
      isF: (a) => a in fns, has: (a) => a in fns || a in S.v, orig: (a) => (a in S.c ? S.c[a] : a in S.v ? S.v[a] : null),
      clear() { memo.clear(); },
    };
    return self;
  }
  const api = { make, EV, cl, ci };
  if (typeof window !== 'undefined') window.XLF = api; if (typeof global !== 'undefined') global.XLF = api;
})();
