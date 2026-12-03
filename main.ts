// Nonogram solver for make.fun contest nonogram-solver-01-run-20261202.
// Method: exact line DP propagation; simulated annealing over line
// placements (block coordinate descent with noise) for a guide grid;
// conflict-directed backjumping search over guide-ordered cell
// decisions with ICM confidences and probing.  All budgets are
// deterministic work counts (never wall clock), so two executions
// produce byte-identical output.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const U = 0, F = 1, E = 2, INF = 1e9;
const CTR = { n: 0, hits: 0, cs: 0 };
const REG = [];
const CAP = 120000;

// Exact line solver: forward/backward DP over (block, position) in
// boolean and counting forms; min-plus DPs for placement costs.
function makeLine(clue, L) {
  const k = clue.length, W1 = L + 1, W2 = L + 2;
  const fwd = new Uint8Array((k + 1) * W1), bwd = new Uint8Array((k + 1) * W2);
  const cf = new Float64Array((k + 1) * W1), cb = new Float64Array((k + 1) * W2);
  const eb = new Int32Array(L + 1), fb = new Int32Array(L + 1), fm = new Int32Array(L + 1);
  const canE = new Uint8Array(L);
  const mf = new Float64Array((k + 1) * W1), mb = new Float64Array((k + 1) * W2);
  const ch = new Int8Array((k + 1) * W1);
  const cFs = new Float64Array(L), cEs = new Float64Array(L);
  const mcF = new Float64Array(L), mcE = new Float64Array(L);
  const pCF = new Float64Array(L + 1), pCE = new Float64Array(L + 1);
  const placeS = new Int8Array(L);
  const cache = new Map();
  REG.push(cache);

  function analyze(line) {
    const key = String.fromCharCode(...line);
    const hit = cache.get(key);
    if (hit !== undefined) { CTR.hits++; CTR.n += 1; return hit; }
    CTR.n += 8;
    const res = compute(line);
    if (CTR.cs >= CAP) { for (const m of REG) m.clear(); CTR.cs = 0; }
    CTR.cs++;
    cache.set(key, res);
    return res;
  }
  function compute(line) {
    for (let i = 0; i < L; i++) {
      eb[i + 1] = eb[i] + (line[i] === E ? 1 : 0);
      fb[i + 1] = fb[i] + (line[i] === F ? 1 : 0);
    }
    for (let i = 0; i <= L; i++) { fwd[i] = fb[i] === 0 ? 1 : 0; cf[i] = fwd[i]; }
    for (let j = 1; j <= k; j++) {
      const len = clue[j - 1], b = j * W1, pv = (j - 1) * W1;
      fwd[b] = 0; cf[b] = 0;
      for (let i = 1; i <= L; i++) {
        const skip = line[i - 1] !== F;
        let ok = skip && fwd[b + i - 1] === 1, ways = skip ? cf[b + i - 1] : 0;
        const s = i - len;
        if (s >= 0 && eb[i] === eb[s]) {
          if (j === 1) { if (fwd[s] === 1) ok = true; ways += cf[s]; }
          else if (s >= 1 && line[s - 1] !== F) { if (fwd[pv + s - 1] === 1) ok = true; ways += cf[pv + s - 1]; }
        }
        fwd[b + i] = ok ? 1 : 0; cf[b + i] = ways;
      }
    }
    if (fwd[k * W1 + L] !== 1) return null;
    for (let i = 0; i <= L; i++) { bwd[k * W2 + i] = fb[i] === fb[L] ? 1 : 0; cb[k * W2 + i] = bwd[k * W2 + i]; }
    for (let j = k - 1; j >= 0; j--) {
      const len = clue[j], b = j * W2, nx = (j + 1) * W2;
      bwd[b + L] = 0; cb[b + L] = 0;
      for (let i = L - 1; i >= 0; i--) {
        const skip = line[i] !== F;
        let ok = skip && bwd[b + i + 1] === 1, ways = skip ? cb[b + i + 1] : 0;
        const e = i + len;
        if (e <= L && eb[e] === eb[i]) {
          if (j === k - 1) { if (bwd[k * W2 + e] === 1) ok = true; ways += cb[k * W2 + e]; }
          else if (e < L && line[e] !== F) { if (bwd[nx + e + 1] === 1) ok = true; ways += cb[nx + e + 1]; }
        }
        bwd[b + i] = ok ? 1 : 0; cb[b + i] = ways;
      }
    }
    canE.fill(0);
    const eCnt = new Float64Array(L);
    for (let c = 0; c < L; c++) {
      if (line[c] === F) continue;
      let sum = 0;
      for (let j = 0; j <= k; j++) {
        if (fwd[j * W1 + c] === 1 && bwd[j * W2 + c + 1] === 1) canE[c] = 1;
        sum += cf[j * W1 + c] * cb[j * W2 + c + 1];
      }
      eCnt[c] = sum;
    }
    fm.fill(0);
    const fDif = new Float64Array(L + 1), starts = [];
    for (let j = 0; j < k; j++) {
      const len = clue[j], b = j * W1, nx = (j + 1) * W2, js = [];
      for (let s = 0; s + len <= L; s++) {
        const e = s + len;
        if (eb[e] !== eb[s]) continue;
        let lOk, lW;
        if (j === 0) { lOk = fwd[s] === 1; lW = cf[s]; }
        else { lOk = s >= 1 && line[s - 1] !== F && fwd[b + s - 1] === 1; lW = s >= 1 && line[s - 1] !== F ? cf[b + s - 1] : 0; }
        if (!lOk) continue;
        let rOk, rW;
        if (j === k - 1) { rOk = bwd[k * W2 + e] === 1; rW = cb[k * W2 + e]; }
        else { rOk = e < L && line[e] !== F && bwd[nx + e + 1] === 1; rW = e < L && line[e] !== F ? cb[nx + e + 1] : 0; }
        if (!rOk) continue;
        js.push(s); fm[s]++; fm[e]--;
        const w = lW * rW; fDif[s] += w; fDif[e] -= w;
      }
      starts.push(js);
    }
    const out = new Int8Array(L), fCnt = new Float64Array(L);
    let run = 0, fr = 0;
    for (let c = 0; c < L; c++) {
      run += fm[c]; fr += fDif[c]; fCnt[c] = fr;
      const f = run > 0, e = canE[c] === 1;
      if (!f && !e) return null;
      out[c] = f && e ? U : f ? F : E;
    }
    return { o: out, s: starts, f: fCnt, e: eCnt, t: cf[k * W1 + L] };
  }
  function cellCosts(cells, fixed) {
    for (let i = 0; i < L; i++) {
      if (fixed[i] !== 0) { cFs[i] = cells[i] === F ? 0 : INF; cEs[i] = cells[i] === F ? INF : 0; }
      else { cFs[i] = cells[i] === F ? 0 : 1; cEs[i] = cells[i] === F ? 1 : 0; }
    }
    return [cFs, cEs];
  }
  function minPlace(cF, cE) {
    CTR.n += 8;
    for (let i = 0; i < L; i++) { pCF[i + 1] = pCF[i] + cF[i]; pCE[i + 1] = pCE[i] + cE[i]; }
    for (let i = 0; i <= L; i++) mf[i] = pCE[i];
    for (let j = 1; j <= k; j++) {
      const len = clue[j - 1], b = j * W1, pv = (j - 1) * W1;
      mf[b] = INF;
      for (let i = 1; i <= L; i++) {
        let best = mf[b + i - 1] + cE[i - 1], c0 = 0;
        const s = i - len;
        if (s >= 0) {
          const bc = pCF[i] - pCF[s];
          let cand;
          if (j === 1) cand = mf[s] + bc;
          else if (s >= 1) cand = mf[pv + s - 1] + cE[s - 1] + bc;
          else cand = INF;
          if (cand < best) { best = cand; c0 = 1; }
        }
        mf[b + i] = best; ch[b + i] = c0;
      }
    }
    const cost = mf[k * W1 + L];
    if (cost >= INF) return null;
    const place = placeS.fill(E);
    let j = k, i = L;
    while (j > 0) {
      if (ch[j * W1 + i] === 1) {
        const s = i - clue[j - 1];
        for (let p = s; p < i; p++) place[p] = F;
        i = j === 1 ? s : s - 1; j--;
      } else i--;
    }
    return { c: cost, p: place };
  }
  function minCostCells(cF, cE) {
    CTR.n += 8;
    for (let i = 0; i < L; i++) { pCF[i + 1] = pCF[i] + cF[i]; pCE[i + 1] = pCE[i] + cE[i]; }
    for (let i = 0; i <= L; i++) mf[i] = pCE[i];
    for (let j = 1; j <= k; j++) {
      const len = clue[j - 1], b = j * W1, pv = (j - 1) * W1;
      mf[b] = INF;
      for (let i = 1; i <= L; i++) {
        let best = mf[b + i - 1] + cE[i - 1];
        const s = i - len;
        if (s >= 0) {
          const bc = pCF[i] - pCF[s];
          let cand;
          if (j === 1) cand = mf[s] + bc;
          else if (s >= 1) cand = mf[pv + s - 1] + cE[s - 1] + bc;
          else cand = INF;
          if (cand < best) best = cand;
        }
        mf[b + i] = best;
      }
    }
    if (mf[k * W1 + L] >= INF) return null;
    for (let i = 0; i <= L; i++) mb[k * W2 + i] = pCE[L] - pCE[i];
    for (let j = k - 1; j >= 0; j--) {
      const len = clue[j], b = j * W2, nx = (j + 1) * W2;
      mb[b + L] = INF;
      for (let i = L - 1; i >= 0; i--) {
        let best = cE[i] + mb[b + i + 1];
        const e = i + len;
        if (e <= L) {
          const bc = pCF[e] - pCF[i];
          let cand;
          if (j === k - 1) cand = bc + mb[k * W2 + e];
          else if (e < L) cand = bc + cE[e] + mb[nx + e + 1];
          else cand = INF;
          if (cand < best) best = cand;
        }
        mb[b + i] = best;
      }
    }
    for (let c = 0; c < L; c++) {
      let best = INF;
      for (let j = 0; j <= k; j++) {
        const v = mf[j * W1 + c] + cE[c] + mb[j * W2 + c + 1];
        if (v < best) best = v;
      }
      mcE[c] = best;
    }
    mcF.fill(INF);
    for (let j = 0; j < k; j++) {
      const len = clue[j], b = j * W1, nx = (j + 1) * W2;
      for (let s = 0; s + len <= L; s++) {
        const e = s + len;
        let left;
        if (j === 0) left = mf[s];
        else if (s >= 1) left = mf[b + s - 1] + cE[s - 1];
        else continue;
        let right;
        if (j === k - 1) right = mb[k * W2 + e];
        else if (e < L) right = cE[e] + mb[nx + e + 1];
        else continue;
        const v = left + (pCF[e] - pCF[s]) + right;
        for (let c = s; c < e; c++) if (v < mcF[c]) mcF[c] = v;
      }
    }
    return { f: mcF, e: mcE, c: mf[k * W1 + L] };
  }
  return { analyze, cellCosts, minPlace, minCostCells };
}

function makeSolver(W, H, RC, CC) {
  CTR.n = 0; CTR.hits = 0; CTR.cs = 0; REG.length = 0;
  const rowL = RC.map(c => makeLine(c, W));
  const colL = CC.map(c => makeLine(c, H));
  const rowBuf = new Int8Array(W), colBuf = new Int8Array(H);
  function clueMatches(line, clue) {
    let idx = 0, run = 0;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === F) run++;
      else if (run > 0) { if (clue[idx++] !== run) return false; run = 0; }
    }
    if (run > 0 && clue[idx++] !== run) return false;
    return idx === clue.length;
  }
  function rowCells(g, y) { for (let x = 0; x < W; x++) rowBuf[x] = g[y * W + x]; return rowBuf; }
  function colCells(g, x) { for (let y = 0; y < H; y++) colBuf[y] = g[y * W + x]; return colBuf; }
  function countU(g) { let n = 0; for (let i = 0; i < g.length; i++) if (g[i] === U) n++; return n; }

  function lineSolve(grid, budget, dr0, dc0, reasonOf) {
    const rd = dr0 || new Uint8Array(H).fill(1);
    const cd = dc0 || new Uint8Array(W).fill(1);
    let setCount = 0, more = true;
    while (more) {
      more = false;
      for (let y = 0; y < H; y++) {
        if (!rd[y]) continue;
        rd[y] = 0;
        let unk = 0;
        for (let x = 0; x < W; x++) { const v = grid[y * W + x]; rowBuf[x] = v; if (v === U) unk++; }
        if (unk === 0) {
          if (!clueMatches(rowBuf, RC[y])) {
            const cc = [];
            if (reasonOf) for (let x = 0; x < W; x++) cc.push(y * W + x);
            return { s: 'x', cc };
          }
          continue;
        }
        const res = rowL[y].analyze(rowBuf);
        if (!res) {
          const cc = [];
          if (reasonOf) for (let x = 0; x < W; x++) if (rowBuf[x] !== U) cc.push(y * W + x);
          return { s: 'x', cc };
        }
        if (CTR.n > budget) return { s: 'u' };
        let ant = null;
        if (reasonOf) { ant = []; for (let x = 0; x < W; x++) if (rowBuf[x] !== U) ant.push(y * W + x); }
        for (let x = 0; x < W; x++) {
          if (res.o[x] !== rowBuf[x]) {
            grid[y * W + x] = res.o[x];
            if (reasonOf) reasonOf[y * W + x] = ant;
            cd[x] = 1; more = true; setCount++;
          }
        }
      }
      for (let x = 0; x < W; x++) {
        if (!cd[x]) continue;
        cd[x] = 0;
        let unk = 0;
        for (let y = 0; y < H; y++) { const v = grid[y * W + x]; colBuf[y] = v; if (v === U) unk++; }
        if (unk === 0) {
          if (!clueMatches(colBuf, CC[x])) {
            const cc = [];
            if (reasonOf) for (let y = 0; y < H; y++) cc.push(y * W + x);
            return { s: 'x', cc };
          }
          continue;
        }
        const res = colL[x].analyze(colBuf);
        if (!res) {
          const cc = [];
          if (reasonOf) for (let y = 0; y < H; y++) if (colBuf[y] !== U) cc.push(y * W + x);
          return { s: 'x', cc };
        }
        if (CTR.n > budget) return { s: 'u' };
        let ant = null;
        if (reasonOf) { ant = []; for (let y = 0; y < H; y++) if (colBuf[y] !== U) ant.push(y * W + x); }
        for (let y = 0; y < H; y++) {
          if (res.o[y] !== colBuf[y]) {
            grid[y * W + x] = res.o[y];
            if (reasonOf) reasonOf[y * W + x] = ant;
            rd[y] = 1; more = true; setCount++;
          }
        }
      }
    }
    for (let i = 0; i < grid.length; i++) if (grid[i] === U) return { s: 'u' };
    return { s: 'v' };
  }

  function seed0() {
    let h = 2166136261 >>> 0;
    const mix = n => { h ^= n & 0xff; h = Math.imul(h, 16777619); h ^= (n >> 8) & 0xff; h = Math.imul(h, 16777619); };
    mix(W); mix(H);
    for (const c of RC) { for (const n of c) mix(n); mix(251); }
    for (const c of CC) { for (const n of c) mix(n); mix(241); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Count-likelihood log-odds per cell under the root-fixed grid.
  function logOdds(fixed) {
    const lo = new Float64Array(W * H);
    for (let y = 0; y < H; y++) {
      const r = rowL[y].analyze(rowCells(fixed, y));
      if (!r || r.t === 0) continue;
      for (let x = 0; x < W; x++) lo[y * W + x] += Math.log((r.f[x] + 0.5) / (r.e[x] + 0.5));
    }
    for (let x = 0; x < W; x++) {
      const r = colL[x].analyze(colCells(fixed, x));
      if (!r || r.t === 0) continue;
      for (let y = 0; y < H; y++) lo[y * W + x] += Math.log((r.f[y] + 0.5) / (r.e[y] + 0.5));
    }
    return lo;
  }
  function fixedMasks(fixed) {
    const rF = [], cF = [];
    for (let y = 0; y < H; y++) { const a = new Uint8Array(W); for (let x = 0; x < W; x++) a[x] = fixed[y * W + x] !== U ? 1 : 0; rF.push(a); }
    for (let x = 0; x < W; x++) { const a = new Uint8Array(H); for (let y = 0; y < H; y++) a[y] = fixed[y * W + x] !== U ? 1 : 0; cF.push(a); }
    return [rF, cF];
  }
  // Shared ICM machinery: guide grid + cached min-cost tables.
  function makeICM(fixed, guideIn, rand) {
    const [rF, cF] = fixedMasks(fixed);
    const guide = guideIn ? guideIn.slice() : new Int8Array(W * H);
    if (guideIn) { for (let i = 0; i < guide.length; i++) if (fixed[i] !== U) guide[i] = fixed[i]; }
    const rMC = new Array(H).fill(null), cMC = new Array(W).fill(null);
    const rD = new Uint8Array(H).fill(1), cD = new Uint8Array(W).fill(1);
    const tF = new Float64Array(Math.max(W, H)), tE = new Float64Array(Math.max(W, H));
    function refR(y) { const [a, b] = rowL[y].cellCosts(rowCells(guide, y), rF[y]); rMC[y] = rowL[y].minCostCells(a, b); rD[y] = 0; }
    function refC(x) { const [a, b] = colL[x].cellCosts(colCells(guide, x), cF[x]); cMC[x] = colL[x].minCostCells(a, b); cD[x] = 0; }
    function total() {
      let t = 0;
      for (let y = 0; y < H; y++) { if (rD[y]) refR(y); t += rMC[y] ? rMC[y].c : INF; }
      for (let x = 0; x < W; x++) { if (cD[x]) refC(x); t += cMC[x] ? cMC[x].c : INF; }
      return t;
    }
    function repair(isRow, idx, T) {
      const pc = isRow ? W : H;
      const own = (isRow ? rowCells(guide, idx) : colCells(guide, idx)).slice();
      const ownF = isRow ? rF[idx] : cF[idx];
      for (let pi = 0; pi < pc; pi++) {
        if (isRow) { if (cD[pi]) refC(pi); } else if (rD[pi]) refR(pi);
        const mc = isRow ? cMC[pi] : rMC[pi];
        const g = own[pi];
        let sF, sE;
        if (!mc) { sF = INF; sE = INF; }
        else if (g === E) { sF = Math.min(mc.f[idx] - 1, mc.e[idx] + 1); sE = Math.min(mc.f[idx], mc.e[idx]); }
        else { sF = Math.min(mc.f[idx], mc.e[idx]); sE = Math.min(mc.f[idx] + 1, mc.e[idx] - 1); }
        tF[pi] = sF + (T ? (rand() * 2 - 1) * T : 0);
        tE[pi] = sE + (T ? (rand() * 2 - 1) * T : 0);
        if (ownF[pi]) { if (g === F) tE[pi] = INF; else tF[pi] = INF; }
      }
      const mp = (isRow ? rowL[idx] : colL[idx]).minPlace(tF.subarray(0, pc), tE.subarray(0, pc));
      if (!mp) return false;
      let changed = false;
      for (let pi = 0; pi < pc; pi++) {
        const gi = isRow ? idx * W + pi : pi * W + idx;
        if (guide[gi] !== mp.p[pi]) {
          guide[gi] = mp.p[pi]; changed = true;
          if (isRow) cD[pi] = 1; else rD[pi] = 1;
        }
      }
      if (changed) { if (isRow) rD[idx] = 1; else cD[idx] = 1; }
      return changed;
    }
    function sweep(T) {
      const order = [];
      for (let y = 0; y < H; y++) order.push(y);
      for (let x = 0; x < W; x++) order.push(H + x);
      for (let i = order.length - 1; i > 0; i--) {
        const j = (rand() * (i + 1)) | 0;
        const t = order[i]; order[i] = order[j]; order[j] = t;
      }
      let changed = false;
      for (const o of order) {
        if (o < H) { if (repair(true, o, T)) changed = true; }
        else if (repair(false, o - H, T)) changed = true;
      }
      return changed;
    }
    function conf() {
      const cf = new Float64Array(W * H);
      const fd = (mc, pos, g) => {
        if (!mc) return 0;
        const nv = g === F ? Math.min(mc.e[pos] - 1, mc.f[pos] + 1) : Math.min(mc.f[pos] - 1, mc.e[pos] + 1);
        return nv - mc.c;
      };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (fixed[i] !== U) continue;
        cf[i] = fd(rMC[y], x, guide[i]) + fd(cMC[x], y, guide[i]);
      }
      return cf;
    }
    return { guide, total, sweep, conf, setGuide(g) { guide.set(g); rD.fill(1); cD.fill(1); } };
  }

  // Simulated annealing over line placements.
  function anneal(fixed, budget, salt) {
    const lo = logOdds(fixed);
    const rand = rng((seed0() ^ Math.imul(salt + 1, 2654435761) ^ 0x9e3779b9) >>> 0);
    const init = new Int8Array(W * H);
    for (let i = 0; i < init.length; i++) init[i] = fixed[i] !== U ? fixed[i] : (lo[i] + (rand() - 0.5) > 0 ? F : E);
    const icm = makeICM(fixed, init, rand);
    const work0 = CTR.n, span = Math.max(1, budget - work0);
    let total = icm.total(), best = total, bestG = icm.guide.slice();
    let sinceBest = 0, reheats = 0, reheatLeft = 0;
    while (total > 0 && CTR.n <= budget) {
      const frac = (CTR.n - work0) / span;
      let T = 4 * Math.pow(0.02, frac);
      if (reheatLeft > 0) { T = Math.max(T, 2.4 * Math.pow(0.95, 60 - reheatLeft)); reheatLeft--; }
      if (sinceBest > 60) {
        reheats++;
        icm.setGuide(bestG);
        total = icm.total();
        sinceBest = 0; reheatLeft = 60;
      }
      icm.sweep(T);
      total = icm.total();
      sinceBest++;
      if (total < best) { best = total; bestG = icm.guide.slice(); sinceBest = 0; }
    }
    return { grid: bestG, solved: best === 0, cost: best };
  }

  // CBJ search with ICM ordering and probing.
  function cbj(startGrid, budget, initGuide, salt) {
    const reasonOf = new Array(W * H).fill(null);
    const rootGrid = new Int8Array(W * H);
    const r0 = lineSolve(rootGrid, budget, null, null, reasonOf);
    if (r0.s === 'v') return { grid: rootGrid, solved: true };
    if (r0.s === 'x') return { grid: rootGrid, solved: false };
    const rootSet = new Uint8Array(W * H);
    for (let i = 0; i < rootGrid.length; i++) if (rootGrid[i] !== U) rootSet[i] = 1;
    const activity = new Float64Array(W * H);
    const dSet = new Set();
    let frames = [], grid = rootGrid.slice(), guide = initGuide || null;
    let order = [], orderPos = 0, sinceICM = 999, nodes = 0;
    let bj = 0, rl = 800, restarts = 0;
    let best = rootGrid.slice(), bestU = countU(rootGrid);

    function expand(cc, trialReasons) {
      const res = new Set(), seen = new Set(), work = cc.slice();
      while (work.length) {
        const c = work.pop();
        if (seen.has(c)) continue;
        seen.add(c);
        if (dSet.has(c)) { res.add(c); continue; }
        if (rootSet[c]) continue;
        const r = (trialReasons && trialReasons[c]) || reasonOf[c];
        if (r) for (const a of r) work.push(a);
      }
      return res;
    }
    function propagate(cell) {
      const dr = new Uint8Array(H), dc = new Uint8Array(W);
      dr[(cell / W) | 0] = 1; dc[cell % W] = 1;
      return lineSolve(grid, budget, dr, dc, reasonOf);
    }
    function handleConflict(cc) {
      let cs = expand(cc, null);
      for (const c of cs) activity[c] += 1;
      while (true) {
        bj++;
        if (bj > rl) {
          restarts++;
          rl = Math.floor(rl * 1.6) + 50;
          bj = 0;
          frames = []; dSet.clear();
          grid = rootGrid.slice();
          order = []; orderPos = 0; sinceICM = 999;
          return 'r';
        }
        let fi = -1;
        for (let i = frames.length - 1; i >= 0; i--) if (cs.has(frames[i].cell)) { fi = i; break; }
        if (fi < 0) return 'x';
        while (frames.length - 1 > fi) dSet.delete(frames.pop().cell);
        const f = frames[fi];
        if (!f.flipped) {
          f.flipped = true;
          f.cs = cs;
          grid = f.before.slice();
          f.value = f.value === F ? E : F;
          grid[f.cell] = f.value;
          reasonOf[f.cell] = null;
          const r = propagate(f.cell);
          if (r.s === 'v') return 'v';
          if (r.s === 'x') {
            cs = expand(r.cc || [], null);
            for (const c of cs) activity[c] += 1;
            continue;
          }
          return 'o';
        }
        for (const c of f.cs) cs.add(c);
        cs.delete(f.cell);
        dSet.delete(f.cell);
        frames.pop();
      }
    }
    function probeRound(cands) {
      const tR = new Array(W * H).fill(null);
      for (const cell of cands) {
        if (grid[cell] !== U) continue;
        if (CTR.n > budget) return 'o';
        const maj = guide[cell], min = maj === F ? E : F;
        let fv = -1, fr = null;
        for (const v of [min, maj]) {
          const trial = grid.slice();
          trial[cell] = v;
          tR.fill(null);
          const dr = new Uint8Array(H), dc = new Uint8Array(W);
          dr[(cell / W) | 0] = 1; dc[cell % W] = 1;
          const r = lineSolve(trial, budget, dr, dc, tR);
          if (r.s === 'v') { grid = trial; return 'v'; }
          if (r.s === 'x') { fv = v === F ? E : F; fr = [...expand(r.cc || [], tR)]; break; }
        }
        if (fv >= 0) {
          grid[cell] = fv;
          reasonOf[cell] = fr;
          const r = propagate(cell);
          if (r.s === 'v') return 'v';
          if (r.s === 'x') return handleConflict(r.cc || []);
        }
      }
      return 'o';
    }
    while (CTR.n <= budget) {
      if (countU(grid) === 0) return { grid, solved: true };
      if (orderPos >= order.length || sinceICM >= 40) {
        nodes++;
        const rand = rng((seed0() ^ Math.imul(nodes + 7 + salt * 131, 2654435761)) >>> 0);
        const icm = makeICM(grid, guide, rand);
        if (!guide) {
          const lo = logOdds(grid);
          for (let i = 0; i < icm.guide.length; i++) if (grid[i] === U) icm.guide[i] = lo[i] > 0 ? F : E;
        }
        const slice = guide ? 250000 : 1500000;
        const w0 = CTR.n;
        let tot = icm.total(), last = INF;
        while (tot > 0 && CTR.n - w0 <= slice && CTR.n <= budget) {
          const changed = icm.sweep(0);
          tot = icm.total();
          if (!changed || last - tot < 2) break;
          last = tot;
        }
        guide = icm.guide;
        if (tot === 0) {
          const g = guide.slice();
          for (let i = 0; i < g.length; i++) if (grid[i] !== U) g[i] = grid[i];
          return { grid: g, solved: true };
        }
        const cf = icm.conf();
        order = [];
        for (let i = 0; i < grid.length; i++) if (grid[i] === U) order.push(i);
        order.sort((a, b) => (cf[b] + activity[b]) - (cf[a] + activity[a]) || a - b);
        orderPos = 0; sinceICM = 0;
        const unk = countU(grid);
        if (unk < bestU) { bestU = unk; best = grid.slice(); }
        if (order.length === 0) continue;
        let ph = 'o';
        if (unk < 1200) {
          for (let pass = 0; pass < 3 && ph === 'o'; pass++) {
            const before = countU(grid);
            ph = probeRound(order);
            if (ph !== 'o') break;
            if (countU(grid) === before) break;
          }
        } else ph = probeRound(order.slice(0, 12));
        if (ph === 'v') return { grid, solved: true };
        if (ph === 'x') break;
        if (ph === 'r') continue;
      }
      let cell = -1;
      while (orderPos < order.length) {
        const c = order[orderPos++];
        if (grid[c] === U) { cell = c; break; }
      }
      if (cell < 0) { sinceICM = 999; continue; }
      const frame = { cell, value: guide[cell], before: grid.slice(), flipped: false, cs: null };
      frames.push(frame);
      dSet.add(cell);
      reasonOf[cell] = null;
      grid[cell] = frame.value;
      sinceICM++;
      const r = propagate(cell);
      if (r.s === 'v') return { grid, solved: true };
      if (r.s === 'x') {
        const h = handleConflict(r.cc || []);
        if (h === 'v') return { grid, solved: true };
        if (h === 'x') break;
      }
    }
    return { grid: best, solved: false };
  }

  function verify(g) {
    for (let y = 0; y < H; y++) if (!clueMatches(rowCells(g, y), RC[y])) return false;
    for (let x = 0; x < W; x++) if (!clueMatches(colCells(g, x), CC[x])) return false;
    return true;
  }
  function search(budget) {
    const root = new Int8Array(W * H);
    const r0 = lineSolve(root, budget, null, null, null);
    if (r0.s === 'v') return { grid: root, solved: true };
    if (r0.s === 'x') return { grid: root, solved: false };
    let fallback = root;
    for (let round = 0; round < 2 && CTR.n <= budget; round++) {
      const saB = Math.min(budget, CTR.n + Math.floor((budget - CTR.n) * (round === 0 ? 0.35 : 0.4)));
      const sa = anneal(root, saB, round);
      if (sa.solved && verify(sa.grid)) return { grid: sa.grid, solved: true };
      fallback = sa.grid;
      const cbjB = Math.min(budget, CTR.n + Math.floor((budget - CTR.n) * (round === 0 ? 0.55 : 1)));
      const dec = cbj(root, cbjB, sa.grid, round);
      if (dec.solved && verify(dec.grid)) return { grid: dec.grid, solved: true };
      if (countU(dec.grid) < countU(fallback)) fallback = dec.grid;
    }
    return { grid: fallback, solved: false };
  }
  return { search, work: () => CTR.n };
}

function readPuzzle(text) {
  const lines = text.trim().split('\n');
  const [W, H] = lines[0].split(' ').map(Number);
  const clue = l => {
    const t = l.trim();
    return t === '0' || t === '' ? [] : t.split(/\s+/).map(Number).filter(x => x > 0);
  };
  return { W, H, rows: lines.slice(1, 1 + H).map(clue), cols: lines.slice(1 + H, 1 + H + W).map(clue) };
}
function gridText(W, H, grid) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let s = '';
    for (let x = 0; x < W; x++) s += grid[y * W + x] === F ? '#' : '.';
    rows.push(s);
  }
  return rows.join('\n') + '\n';
}
function main() {
  const I = process.env.MAKEFUN_INPUT_DIR || '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  let ids = [];
  try { ids = readdirSync(I).sort(); } catch (e) { return; }
  const jobs = [];
  for (const id of ids) {
    let puzzle = null;
    try { puzzle = readPuzzle(readFileSync(I + '/' + id + '/puzzle.txt', 'utf8')); } catch (e) { /* handled below */ }
    jobs.push({ id, puzzle, area: puzzle ? puzzle.W * puzzle.H : 0 });
  }
  jobs.sort((a, b) => a.area - b.area || (a.id < b.id ? -1 : 1));
  let budgetLeft = 2600000;
  let remArea = 0;
  for (const j of jobs) remArea += Math.max(j.area, 1);
  for (const job of jobs) {
    const { id, puzzle } = job;
    let out;
    if (!puzzle || !(puzzle.W > 0) || !(puzzle.H > 0)) {
      out = '.\n';
    } else {
      const share = remArea > 0 ? Math.floor(budgetLeft * Math.max(job.area, 1) / remArea) : budgetLeft;
      const cap = Math.max(150000, share);
      remArea -= Math.max(job.area, 1);
      let result = null;
      try {
        const solver = makeSolver(puzzle.W, puzzle.H, puzzle.rows, puzzle.cols);
        result = solver.search(cap);
        budgetLeft -= solver.work();
      } catch (e) { result = null; }
      const grid = result ? result.grid : new Int8Array(puzzle.W * puzzle.H);
      out = gridText(puzzle.W, puzzle.H, grid);
    }
    try {
      mkdirSync(O + '/' + id, { recursive: true });
      writeFileSync(O + '/' + id + '/solution.txt', out);
    } catch (e) { /* nothing more we can do for this instance */ }
  }
}
main();
