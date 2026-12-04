// Nonogram: line DP + BP marginals + probing + decimation DFS/CBJ.
// Deterministic work budgets; PRNG seeded by puzzle content.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const U = 0, F = 1, E = 2;
function ML(clue, L) {
 const k = clue.length, W1 = L + 1, W2 = L + 2;
 const fw = new Uint8Array((k + 1) * W1), bw = new Uint8Array((k + 1) * W2);
 const cf = new Float64Array((k + 1) * W1), cb = new Float64Array((k + 1) * W2);
 const eb = new Int32Array(L + 1), fb = new Int32Array(L + 1);
 const fm = new Int32Array(L + 1), cE = new Uint8Array(L);
 const wf = new Float64Array(L), we = new Float64Array(L);
 const pre = new Int32Array(k + 1);
 for (let j = 0; j < k; j++) pre[j + 1] = pre[j] + clue[j] + 1;
 const sl = L - (k === 0 ? 0 : pre[k] - 1);
 const eL = new Int32Array(k), eH = new Int32Array(k);
 for (let j = 0; j < k; j++) { eL[j] = pre[j]; eH[j] = pre[j] + sl; }
 const fL = new Int32Array(k + 1), fH = new Int32Array(k + 1);
 for (let j = 0; j <= k; j++) {
  fL[j] = j === 0 ? 0 : pre[j] - 1;
  fH[j] = L - Math.max(0, (k - j) > 0 ? (pre[k] - pre[j] - 1) : 0);
  if (fH[j] > L) fH[j] = L;
 }
 function an(line, out) {
  for (let i = 0; i < L; i++) { eb[i + 1] = eb[i] + (line[i] === E ? 1 : 0); fb[i + 1] = fb[i] + (line[i] === F ? 1 : 0); }
  for (let i = 0; i <= L; i++) fw[i] = fb[i] === 0 ? 1 : 0;
  for (let j = 1; j <= k; j++) {
   const len = clue[j - 1], b = j * W1, pv = (j - 1) * W1;
   fw[b] = 0;
   const i0 = Math.max(1, fL[j]), i1 = fH[j];
   for (let i = 1; i < i0; i++) fw[b + i] = 0;
   for (let i = i0; i <= i1; i++) {
    let ok = line[i - 1] !== F && fw[b + i - 1] === 1;
    if (!ok) {
     const s = i - len;
     if (s >= 0 && eb[i] === eb[s]) {
      if (j === 1) ok = fw[s] === 1;
      else if (s >= 1 && line[s - 1] !== F) ok = fw[pv + s - 1] === 1;
     }
    }
    fw[b + i] = ok ? 1 : 0;
   }
   for (let i = i1 + 1; i <= L; i++) fw[b + i] = 0;
  }
  if (fw[k * W1 + L] !== 1) return false;
  for (let i = 0; i <= L; i++) bw[k * W2 + i] = fb[i] === fb[L] ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
   const len = clue[j], b = j * W2, nx = (j + 1) * W2;
   bw[b + L] = 0;
   for (let i = L - 1; i >= 0; i--) {
    let ok = line[i] !== F && bw[b + i + 1] === 1;
    if (!ok) {
     const e = i + len;
     if (e <= L && eb[e] === eb[i]) {
      if (j === k - 1) ok = bw[k * W2 + e] === 1;
      else if (e < L && line[e] !== F) ok = bw[nx + e + 1] === 1;
     }
    }
    bw[b + i] = ok ? 1 : 0;
   }
  }
  cE.fill(0);
  for (let c = 0; c < L; c++) {
   if (line[c] === F) continue;
   for (let j = 0; j <= k; j++) if (fw[j * W1 + c] === 1 && bw[j * W2 + c + 1] === 1) { cE[c] = 1; break; }
  }
  fm.fill(0);
  for (let j = 0; j < k; j++) {
   const len = clue[j], b = j * W1, nx = (j + 1) * W2;
   for (let s = eL[j]; s <= eH[j]; s++) {
    const e = s + len; if (e > L) break;
    if (eb[e] !== eb[s]) continue;
    const l2 = j === 0 ? fw[s] === 1 : (s >= 1 && line[s - 1] !== F && fw[b + s - 1] === 1);
    if (!l2) continue;
    const ro = j === k - 1 ? bw[k * W2 + e] === 1 : (e < L && line[e] !== F && bw[nx + e + 1] === 1);
    if (!ro) continue;
    fm[s]++; fm[e]--;
   }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
   run += fm[c];
   const f = run > 0, e = cE[c] === 1;
   if (!f && !e) return false;
   out[c] = f && e ? U : f ? F : E;
  }
  return true;
 }
 function mg(line, pr, pF) {
  for (let i = 0; i < L; i++) {
   if (line[i] === F) { wf[i] = 1; we[i] = 0; }
   else if (line[i] === E) { wf[i] = 0; we[i] = 1; }
   else { const d = pr[i]; const s = d >= 0 ? 1 / (1 + Math.exp(-d)) : Math.exp(d) / (1 + Math.exp(d)); wf[i] = s; we[i] = 1 - s; }
  }
  const bws = [];
  for (let j = 0; j < k; j++) {
   const len = clue[j], arr = new Float64Array(eH[j] - eL[j] + 1);
   let prod = 1, zc = 0;
   const s0 = eL[j];
   for (let i = s0; i < s0 + len; i++) { if (wf[i] === 0) zc++; else prod *= wf[i]; }
   arr[0] = zc > 0 ? 0 : prod;
   for (let s = s0 + 1; s <= eH[j]; s++) {
    const oI = s - 1, iI = s + len - 1;
    if (wf[oI] === 0) zc--; else prod /= wf[oI];
    if (wf[iI] === 0) zc++; else prod *= wf[iI];
    arr[s - s0] = zc > 0 ? 0 : prod;
   }
   bws.push(arr);
  }
  const bW = (j, s) => bws[j][s - eL[j]];
  cf[0] = 1;
  for (let i = 1; i <= L; i++) cf[i] = cf[i - 1] * we[i - 1];
  for (let j = 1; j <= k; j++) {
   const len = clue[j - 1], b = j * W1, pv = (j - 1) * W1;
   cf[b] = 0;
   for (let i = 1; i <= L; i++) {
    let w = cf[b + i - 1] * we[i - 1];
    const s = i - len;
    if (s >= eL[j - 1] && s <= eH[j - 1]) {
     const bc = bW(j - 1, s);
     if (bc > 0) w += j === 1 ? cf[s] * bc : (s >= 1 ? cf[pv + s - 1] * we[s - 1] * bc : 0);
    }
    cf[b + i] = w;
   }
  }
  const tot = cf[k * W1 + L];
  if (!(tot > 0)) return 0;
  cb[k * W2 + L] = 1;
  for (let i = L - 1; i >= 0; i--) cb[k * W2 + i] = we[i] * cb[k * W2 + i + 1];
  for (let j = k - 1; j >= 0; j--) {
   const len = clue[j], b = j * W2, nx = (j + 1) * W2;
   cb[b + L] = 0;
   for (let i = L - 1; i >= 0; i--) {
    let w = we[i] * cb[b + i + 1];
    if (i >= eL[j] && i <= eH[j]) {
     const e = i + len;
     if (e <= L) {
      const bc = bW(j, i);
      if (bc > 0) w += j === k - 1 ? bc * cb[k * W2 + e] : (e < L ? bc * we[e] * cb[nx + e + 1] : 0);
     }
    }
    cb[b + i] = w;
   }
  }
  for (let c = 0; c < L; c++) {
   if (line[c] === F) { pF[c] = 1; continue; }
   if (line[c] === E) { pF[c] = 0; continue; }
   let eW = 0;
   for (let j = 0; j <= k; j++) eW += cf[j * W1 + c] * we[c] * cb[j * W2 + c + 1];
   let pf = 1 - eW / tot;
   if (pf < 0) pf = 0; else if (pf > 1) pf = 1;
   pF[c] = pf;
  }
  return tot;
 }
 return { an, mg };
}
function SP(W, H, RC, CC, wb) {
 let cwl = wb, lc = 0, mc = 0, pt = 0, nd = 0;
 const N = W * H;
 const RL = RC.map(c => ML(c, W)), CL = CC.map(c => ML(c, H));
 const RB = new Int8Array(W), RO = new Int8Array(W);
 const CB = new Int8Array(H), CO = new Int8Array(H);
 const pF = new Float64Array(Math.max(W, H)), pr = new Float64Array(Math.max(W, H));
 const wk = () => lc + 3 * mc + pt;
 const ov = () => wk() > cwl;
 let BG = new Int8Array(N), BU = N, SG = null;
 const iR = new Uint8Array(H), iC = new Uint8Array(W);
 const qR = new Int32Array(H), qC = new Int32Array(W);
 function prp(grid, iRows, iCols, chO) {
  let rH = 0, rT = 0, rC = 0, cH = 0, cT = 0, cC = 0;
  iR.fill(0); iC.fill(0);
  const pR = y => { if (!iR[y]) { qR[rT] = y; rT = (rT + 1) % H; rC++; iR[y] = 1; } };
  const pC = x => { if (!iC[x]) { qC[cT] = x; cT = (cT + 1) % W; cC++; iC[x] = 1; } };
  if (iRows === null) { for (let y = 0; y < H; y++) pR(y); } else for (const y of iRows) pR(y);
  if (iCols === null) { for (let x = 0; x < W; x++) pC(x); } else for (const x of iCols) pC(x);
  let nCh = 0;
  while (rC > 0 || cC > 0) {
   while (rC > 0) {
    const y = qR[rH]; rH = (rH + 1) % H; rC--; iR[y] = 0;
    let unk = 0;
    for (let x = 0; x < W; x++) { const v = grid[y * W + x]; RB[x] = v; if (v === U) unk++; }
    if (unk === 0) { if (!cM(RB, RC[y])) return { s: 'x', changed: nCh }; continue; }
    lc++;
    if (!RL[y].an(RB, RO)) return { s: 'x', changed: nCh };
    for (let x = 0; x < W; x++) if (RO[x] !== RB[x] && RO[x] !== U) {
     grid[y * W + x] = RO[x]; nCh++; if (chO) chO.push(y * W + x); pC(x);
    }
   }
   while (cC > 0) {
    const x = qC[cH]; cH = (cH + 1) % W; cC--; iC[x] = 0;
    let unk = 0;
    for (let y = 0; y < H; y++) { const v = grid[y * W + x]; CB[y] = v; if (v === U) unk++; }
    if (unk === 0) { if (!cM(CB, CC[x])) return { s: 'x', changed: nCh }; continue; }
    lc++;
    if (!CL[x].an(CB, CO)) return { s: 'x', changed: nCh };
    for (let y = 0; y < H; y++) if (CO[y] !== CB[y] && CO[y] !== U) {
     grid[y * W + x] = CO[y]; nCh++; if (chO) chO.push(y * W + x); pR(y);
    }
   }
  }
  return { s: 'u', changed: nCh };
 }
 function cM(line, clue) {
  let idx = 0, run = 0;
  for (let i = 0; i < line.length; i++) { if (line[i] === F) run++; else if (run > 0) { if (clue[idx++] !== run) return false; run = 0; } }
  if (run > 0 && clue[idx++] !== run) return false;
  return idx === clue.length;
 }
 function vF(g) {
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) RB[x] = g[y * W + x]; if (!RL[y].an(RB, RO)) return false; for (let x = 0; x < W; x++) if (RO[x] !== RB[x]) return false; }
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) CB[y] = g[y * W + x]; if (!CL[x].an(CB, CO)) return false; for (let y = 0; y < H; y++) if (CO[y] !== CB[y]) return false; }
  return true;
 }
 function nB() { return { rm: new Float64Array(N), cm: new Float64Array(N), lo: new Float64Array(N) }; }
 function cB(bp) { return { rm: bp.rm.slice(), cm: bp.cm.slice(), lo: bp.lo.slice() }; }
 let DA = 0.75;
 function bS(grid, bp) {
  let mD = 0;
  for (let y = 0; y < H; y++) {
   for (let x = 0; x < W; x++) { RB[x] = grid[y * W + x]; pr[x] = bp.cm[y * W + x]; }
   mc++;
   const tot = RL[y].mg(RB, pr, pF);
   if (!(tot > 0)) continue;
   for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (grid[i] !== U) continue;
    const pf = Math.min(1 - 1e-9, Math.max(1e-9, pF[x]));
    const tg = Math.log(pf / (1 - pf)) - bp.cm[i];
    const nv = bp.rm[i] + DA * (tg - bp.rm[i]);
    const d = Math.abs(nv - bp.rm[i]); if (d > mD) mD = d;
    bp.rm[i] = Math.max(-25, Math.min(25, nv));
   }
  }
  for (let x = 0; x < W; x++) {
   for (let y = 0; y < H; y++) { CB[y] = grid[y * W + x]; pr[y] = bp.rm[y * W + x]; }
   mc++;
   const tot = CL[x].mg(CB, pr, pF);
   if (!(tot > 0)) continue;
   for (let y = 0; y < H; y++) {
    const i = y * W + x;
    if (grid[i] !== U) continue;
    const pf = Math.min(1 - 1e-9, Math.max(1e-9, pF[y]));
    const tg = Math.log(pf / (1 - pf)) - bp.rm[i];
    const nv = bp.cm[i] + DA * (tg - bp.cm[i]);
    const d = Math.abs(nv - bp.cm[i]); if (d > mD) mD = d;
    bp.cm[i] = Math.max(-25, Math.min(25, nv));
   }
  }
  for (let i = 0; i < N; i++) bp.lo[i] = bp.rm[i] + bp.cm[i];
  return mD;
 }
 function bR(grid, bp, ms, eps = 0.02) {
  for (let s = 0; s < ms; s++) if (bS(grid, bp) < eps) break;
 }
 const mV = new Int8Array(N), mS = new Int32Array(N);
 let stmp = 0;
 const chF = [], chE = [];
 function pS(grid, cands, unk) {
  const ded = new Map(), imp = new Map();
  let tr = 0;
  for (const cell of cands) {
   if (grid[cell] !== U) continue;
   if ((tr & 63) === 0 && ov()) break;
   const y = (cell / W) | 0, x = cell % W;
   const gF = grid.slice(); gF[cell] = F; chF.length = 0;
   const rF = prp(gF, [y], [x], chF); tr++;
   if (rF.s !== 'x' && unk - 1 - rF.changed === 0) { grid.set(gF); pt += tr; return { s: 'v', impact: imp, deductions: 0, unkDelta: unk }; }
   const gE = grid.slice(); gE[cell] = E; chE.length = 0;
   const rE = prp(gE, [y], [x], chE); tr++;
   if (rE.s !== 'x' && unk - 1 - rE.changed === 0) { grid.set(gE); pt += tr; return { s: 'v', impact: imp, deductions: 0, unkDelta: unk }; }
   imp.set(cell, [rF.s === 'x' ? -1 : rF.changed, rE.s === 'x' ? -1 : rE.changed]);
   if (rF.s === 'x' && rE.s === 'x') { pt += tr; return { s: 'x', impact: imp, deductions: 0, unkDelta: 0 }; }
   if (rF.s === 'x') { ded.set(cell, E); continue; }
   if (rE.s === 'x') { ded.set(cell, F); continue; }
   stmp++;
   for (const c of chE) { mS[c] = stmp; mV[c] = gE[c]; }
   for (const c of chF) {
    if (c === cell) continue;
    if (mS[c] === stmp && mV[c] === gF[c]) ded.set(c, gF[c]);
   }
  }
  pt += tr;
  if (ded.size === 0) return { s: 'u', impact: imp, deductions: 0, unkDelta: 0 };
  const rows = [], cols = []; const sR = new Set(), sC = new Set();
  let ap = 0;
  for (const [c, v] of ded) {
   if (grid[c] === U) {
    grid[c] = v; ap++;
    const y = (c / W) | 0, x = c % W;
    if (!sR.has(y)) { sR.add(y); rows.push(y); }
    if (!sC.has(x)) { sC.add(x); cols.push(x); }
   } else if (grid[c] !== v) return { s: 'x', impact: imp, deductions: 0, unkDelta: 0 };
  }
  const r = prp(grid, rows, cols, null);
  if (r.s === 'x') return { s: 'x', impact: imp, deductions: ap, unkDelta: 0 };
  return { s: 'u', impact: imp, deductions: ap, unkDelta: ap + r.changed };
 }
 function cF(grid, bp, mU, mC) {
  const unc = [], cnf = [];
  for (let i = 0; i < N; i++) {
   if (grid[i] !== U) continue;
   const a = Math.abs(bp.lo[i]);
   unc.push([a, i]); cnf.push([a, i]);
  }
  unc.sort((a, b) => a[0] - b[0]);
  cnf.sort((a, b) => b[0] - a[0]);
  const out = [], seen = new Set();
  for (let i = 0; i < Math.min(mU, unc.length); i++) { out.push(unc[i][1]); seen.add(unc[i][1]); }
  for (let i = 0; i < Math.min(mC, cnf.length); i++) { if (!seen.has(cnf[i][1])) out.push(cnf[i][1]); }
  return out;
 }
 let hS = 2166136261 >>> 0;
 const mix = n => { hS ^= n & 0xff; hS = Math.imul(hS, 16777619); hS ^= (n >> 8) & 0xff; hS = Math.imul(hS, 16777619); };
 mix(W); mix(H);
 for (const c of RC) { for (const n of c) mix(n); mix(251); }
 for (const c of CC) { for (const n of c) mix(n); mix(241); }
 function mR(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
 const CT = 5.0, BA = 24;
 function df(grid, bp, unk, dep, nL, rnd) {
  if (SG) return true;
  if (ov()) return false;
  nd++;
  if (nd > nL) return false;
  if (unk === 0) { if (vF(grid)) { SG = grid.slice(); return true; } return false; }
  if (unk < BU) { BU = unk; BG = grid.slice(); }
  let imp = null;
  for (let it = 0; it < 4; it++) {
   bR(grid, bp, it === 0 ? 8 : 3);
   const cands = unk <= 400 ? aU(grid) : cF(grid, bp, 160, 40);
   const r = pS(grid, cands, unk);
   if (r.s === 'v') { if (vF(grid)) { SG = grid.slice(); return true; } return false; }
   if (r.s === 'x') return false;
   imp = r.impact;
   unk -= r.unkDelta;
   if (unk < BU) { BU = unk; BG = grid.slice(); }
   if (unk === 0) { if (vF(grid)) { SG = grid.slice(); return true; } return false; }
   if (r.deductions === 0) break;
   if (ov()) return false;
  }
  const LO = bp.lo;
  let mA = -1, cC = -1;
  for (let i = 0; i < N; i++) if (grid[i] === U) { const a = Math.abs(LO[i]); if (a > mA) { mA = a; cC = i; } }
  if (mA >= CT) {
   const gd = [];
   for (let i = 0; i < N; i++) if (grid[i] === U && Math.abs(LO[i]) >= CT) gd.push(i);
   gd.sort((a, b) => Math.abs(LO[b]) - Math.abs(LO[a]));
   return de(grid, bp, unk, gd, gd.map(c => LO[c] >= 0 ? F : E), 0, BA, dep, nL, rnd);
  }
  let cell = -1, pref = F;
  if (imp && imp.size) {
   let bs = -1;
   for (const [c, [a, b]] of imp) {
    if (grid[c] !== U) continue;
    const ia = a < 0 ? 10000 : a, ib = b < 0 ? 10000 : b;
    const sc = (ia + 1) * (ib + 1) + Math.min(ia, ib) * 8 - Math.abs(LO[c]);
    if (sc > bs) { bs = sc; cell = c; }
   }
   if (cell >= 0) pref = LO[cell] >= 0 ? F : E;
  }
  if (cell < 0) { cell = cC; pref = LO[cell] >= 0 ? F : E; }
  if (rnd && rnd() < 0.05) pref = pref === F ? E : F;
  const y = (cell / W) | 0, x = cell % W;
  for (const v of [pref, pref === F ? E : F]) {
   const ch = grid.slice();
   ch[cell] = v;
   const r = prp(ch, [y], [x], null);
   if (r.s === 'x') continue;
   const cU = unk - 1 - r.changed;
   if (cU === 0) { if (vF(ch)) { SG = ch; return true; } continue; }
   if (df(ch, cB(bp), cU, dep + 1, nL, rnd)) return true;
   if (ov()) return false;
  }
  return false;
 }
 function de(grid, bp, unk, gd, pf, gp, left, dep, nL, rnd) {
  if (SG) return true;
  if (ov()) return false;
  nd++;
  if (nd > nL) return false;
  if (unk === 0) { if (vF(grid)) { SG = grid.slice(); return true; } return false; }
  if (unk < BU) { BU = unk; BG = grid.slice(); }
  while (gp < gd.length && grid[gd[gp]] !== U) gp++;
  if (left <= 0 || gp >= gd.length) return df(grid, cB(bp), unk, dep, nL, rnd);
  const cell = gd[gp];
  let pref = pf[gp];
  if (rnd && rnd() < 0.03) pref = pref === F ? E : F;
  const y = (cell / W) | 0, x = cell % W;
  for (const v of [pref, pref === F ? E : F]) {
   const ch = grid.slice();
   ch[cell] = v;
   const r = prp(ch, [y], [x], null);
   if (r.s === 'x') continue;
   const cU = unk - 1 - r.changed;
   if (cU === 0) { if (vF(ch)) { SG = ch; return true; } continue; }
   if (de(ch, bp, cU, gd, pf, gp + 1, left - 1, dep + 1, nL, rnd)) return true;
   if (ov()) return false;
  }
  return false;
 }
 const rOf = new Array(N).fill(null), rSet = new Uint8Array(N), act = new Float64Array(N);
 function pR(grid, iRows, iCols, store, chO) {
  store = store || rOf;
  let rH = 0, rT = 0, rC = 0, cH = 0, cT = 0, cC = 0;
  iR.fill(0); iC.fill(0);
  const puR = y => { if (!iR[y]) { qR[rT] = y; rT = (rT + 1) % H; rC++; iR[y] = 1; } };
  const puC = x => { if (!iC[x]) { qC[cT] = x; cT = (cT + 1) % W; cC++; iC[x] = 1; } };
  if (iRows === null) { for (let y = 0; y < H; y++) puR(y); } else for (const y of iRows) puR(y);
  if (iCols === null) { for (let x = 0; x < W; x++) puC(x); } else for (const x of iCols) puC(x);
  let nCh = 0;
  while (rC > 0 || cC > 0) {
   while (rC > 0) {
    const y = qR[rH]; rH = (rH + 1) % H; rC--; iR[y] = 0;
    let unk = 0;
    for (let x = 0; x < W; x++) { const v = grid[y * W + x]; RB[x] = v; if (v === U) unk++; }
    if (unk === 0) {
     if (!cM(RB, RC[y])) { const cc = []; for (let x = 0; x < W; x++) cc.push(y * W + x); return { s: 'x', changed: nCh, cc }; }
     continue;
    }
    lc++;
    if (!RL[y].an(RB, RO)) { const cc = []; for (let x = 0; x < W; x++) if (RB[x] !== U) cc.push(y * W + x); return { s: 'x', changed: nCh, cc }; }
    let ant = null;
    for (let x = 0; x < W; x++) if (RO[x] !== RB[x] && RO[x] !== U) {
     if (!ant) { ant = []; for (let x2 = 0; x2 < W; x2++) if (RB[x2] !== U) ant.push(y * W + x2); }
     grid[y * W + x] = RO[x]; store[y * W + x] = ant; nCh++; if (chO) chO.push(y * W + x); puC(x);
    }
   }
   while (cC > 0) {
    const x = qC[cH]; cH = (cH + 1) % W; cC--; iC[x] = 0;
    let unk = 0;
    for (let y = 0; y < H; y++) { const v = grid[y * W + x]; CB[y] = v; if (v === U) unk++; }
    if (unk === 0) {
     if (!cM(CB, CC[x])) { const cc = []; for (let y = 0; y < H; y++) cc.push(y * W + x); return { s: 'x', changed: nCh, cc }; }
     continue;
    }
    lc++;
    if (!CL[x].an(CB, CO)) { const cc = []; for (let y = 0; y < H; y++) if (CB[y] !== U) cc.push(y * W + x); return { s: 'x', changed: nCh, cc }; }
    let ant = null;
    for (let y = 0; y < H; y++) if (CO[y] !== CB[y] && CO[y] !== U) {
     if (!ant) { ant = []; for (let y2 = 0; y2 < H; y2++) if (CB[y2] !== U) ant.push(y2 * W + x); }
     grid[y * W + x] = CO[y]; store[y * W + x] = ant; nCh++; if (chO) chO.push(y * W + x); puR(y);
    }
   }
  }
  return { s: 'u', changed: nCh, cc: null };
 }
 function ex(cc, dS, tR, leaf) {
  const res = new Set(), seen = new Set(), stk = cc.slice();
  let pops = 0;
  while (stk.length) {
   const c = stk.pop();
   if (++pops > 25000) { const all = new Set(dS); all.delete(leaf); return all; }
   if (seen.has(c)) continue;
   seen.add(c);
   if (c === leaf) continue;
   if (dS.has(c)) { res.add(c); continue; }
   if (rSet[c]) continue;
   const r = (tR && tR[c]) || rOf[c];
   if (r) for (const a of r) stk.push(a);
  }
  return res;
 }
 const sF = new Array(N).fill(null), sE = new Array(N).fill(null);
 const uF = [], uE = [];
 function cS(store, tch) { for (const c of tch) store[c] = null; tch.length = 0; }
 function pC(grid, cands, unk, dS) {
  const ded = [], imp = new Map();
  let tr = 0;
  for (const cell of cands) {
   if (grid[cell] !== U) continue;
   if ((tr & 63) === 0 && ov()) break;
   const y = (cell / W) | 0, x = cell % W;
   cS(sF, uF); cS(sE, uE);
   const gF = grid.slice(); gF[cell] = F; chF.length = 0;
   const rF = pR(gF, [y], [x], sF, chF); tr++;
   if (rF.s !== 'x' && unk - 1 - rF.changed === 0) { grid.set(gF); pt += tr; return { s: 'v', impact: imp, unkDelta: unk, conflictSet: null }; }
   const gE = grid.slice(); gE[cell] = E; chE.length = 0;
   const rE = pR(gE, [y], [x], sE, chE); tr++;
   if (rE.s !== 'x' && unk - 1 - rE.changed === 0) { grid.set(gE); pt += tr; return { s: 'v', impact: imp, unkDelta: unk, conflictSet: null }; }
   imp.set(cell, [rF.s === 'x' ? -1 : rF.changed, rE.s === 'x' ? -1 : rE.changed]);
   if (rF.s === 'x' && rE.s === 'x') {
    const cs = new Set([...ex(rF.cc || [], dS, sF, cell), ...ex(rE.cc || [], dS, sE, cell)]);
    pt += tr;
    return { s: 'x', impact: imp, unkDelta: 0, conflictSet: cs };
   }
   if (rF.s === 'x') { ded.push({ cell, value: E, reason: [...ex(rF.cc || [], dS, sF, cell)] }); continue; }
   if (rE.s === 'x') { ded.push({ cell, value: F, reason: [...ex(rE.cc || [], dS, sE, cell)] }); continue; }
   stmp++;
   for (const c of chE) { mS[c] = stmp; mV[c] = gE[c]; }
   const cons = [];
   for (const c of chF) {
    if (c === cell) continue;
    if (mS[c] === stmp && mV[c] === gF[c]) cons.push(c);
   }
   if (cons.length) {
    const reason = [...new Set([...ex(cons, dS, sF, cell), ...ex(cons, dS, sE, cell)])];
    for (const c of cons) ded.push({ cell: c, value: gF[c], reason });
   }
  }
  pt += tr;
  if (ded.length === 0) return { s: 'u', impact: imp, unkDelta: 0, conflictSet: null };
  const rows = [], cols = []; const sR = new Set(), sC = new Set();
  let ap = 0;
  const sD = new Map();
  for (const d of ded) {
   if (sD.has(d.cell) && sD.get(d.cell) !== d.value) return { s: 'x', impact: imp, unkDelta: 0, conflictSet: new Set(d.reason) };
   sD.set(d.cell, d.value);
  }
  for (const d of ded) {
   if (grid[d.cell] === U) {
    grid[d.cell] = d.value; rOf[d.cell] = d.reason; ap++;
    const y = (d.cell / W) | 0, x = d.cell % W;
    if (!sR.has(y)) { sR.add(y); rows.push(y); }
    if (!sC.has(x)) { sC.add(x); cols.push(x); }
   } else if (grid[d.cell] !== d.value) {
    return { s: 'x', impact: imp, unkDelta: 0, conflictSet: new Set(d.reason) };
   }
  }
  const r = pR(grid, rows, cols);
  if (r.s === 'x') return { s: 'x', impact: imp, unkDelta: 0, conflictSet: ex(r.cc || [], dS, null, -1) };
  return { s: 'u', impact: imp, unkDelta: ap + r.changed, conflictSet: null };
 }
 const EG = 350;
 function sC(rG, rU, cfg) {
  DA = cfg.damp;
  cwl = cfg.localLimit;
  const lL = cfg.localLimit;
  let grid = rG.slice(), unk = rU, bp = nB();
  if (cfg.noise) { const r0 = mR(cfg.seed); for (let i = 0; i < N; i++) bp.rm[i] = (r0() - 0.5) * cfg.noise; }
  const rnd = cfg.rand, dS = new Set();
  let fr = [], bjs = 0;
  const bjL = cfg.bjLimit;
  let gd = null, pf = null, gp = 0, gU = -1, lI = null;
  function nBst() { if (unk < BU) { BU = unk; BG = grid.slice(); } }
  function hC(csIn) {
   let cs = csIn;
   for (const c of cs) act[c] += 1;
   while (true) {
    bjs++;
    if (bjs > bjL) return 'r';
    let fi = -1;
    for (let i = fr.length - 1; i >= 0; i--) if (cs.has(fr[i].cell)) { fi = i; break; }
    if (fi < 0) return 'x';
    while (fr.length - 1 > fi) dS.delete(fr.pop().cell);
    const f = fr[fi];
    if (!f.flipped) {
     f.flipped = true;
     f.conflictSet = cs;
     grid = f.before.slice();
     bp = cB(f.bpBefore);
     unk = f.unkBefore;
     f.value = f.value === F ? E : F;
     grid[f.cell] = f.value; unk--;
     rOf[f.cell] = null;
     const r = pR(grid, [(f.cell / W) | 0], [f.cell % W]);
     unk -= r.changed;
     if (r.s !== 'x' && unk === 0) { if (vF(grid)) { SG = grid.slice(); return 'v'; } }
     if (r.s === 'x') { cs = ex(r.cc || [], dS, null, -1); for (const c of cs) act[c] += 1; continue; }
     nBst();
     gd = f.guide; pf = f.prefs; gp = f.gpos + 1; gU = f.guideUnk;
     return 'o';
    }
    for (const c of f.conflictSet) cs.add(c);
    cs.delete(f.cell);
    dS.delete(f.cell);
    fr.pop();
   }
  }
  function rf() {
   for (let it = 0; it < 4; it++) {
    bR(grid, bp, it === 0 ? 7 : 3, 0.04);
    let cands;
    if (unk <= EG) { cands = []; for (let i = 0; i < N; i++) if (grid[i] === U) cands.push(i); }
    else cands = cF(grid, bp, 160, 40);
    const r = pC(grid, cands, unk, dS);
    if (r.s === 'v') { if (vF(grid)) { SG = grid.slice(); return 'v'; } return 'x'; }
    if (r.s === 'x') {
     const h = hC(r.conflictSet || new Set());
     if (h !== 'o') return h;
     gd = null;
     return rf();
    }
    lI = r.impact;
    unk -= r.unkDelta;
    nBst();
    if (unk === 0) { if (vF(grid)) { SG = grid.slice(); return 'v'; } return 'x'; }
    if (r.unkDelta === 0) break;
    if (ov()) return 'r';
   }
   const LO = bp.lo;
   let mA = -1;
   for (let i = 0; i < N; i++) if (grid[i] === U) { const a = Math.abs(LO[i]); if (a > mA) mA = a; }
   if (mA >= CT || cfg.phaseGrid) {
    gd = [];
    for (let i = 0; i < N; i++) if (grid[i] === U && (Math.abs(LO[i]) >= CT || (cfg.phaseGrid && cfg.phaseGrid[i] !== U))) gd.push(i);
    if (rnd) gd.sort((a, b) => (Math.abs(LO[b]) + rnd() * 1.5) - (Math.abs(LO[a]) + rnd() * 1.5));
    else gd.sort((a, b) => Math.abs(LO[b]) - Math.abs(LO[a]));
    if (unk > EG) gd = gd.slice(0, 32);
    pf = gd.map(c => cfg.phaseGrid && cfg.phaseGrid[c] !== U ? cfg.phaseGrid[c] : (LO[c] >= 0 ? F : E));
   } else {
    let cell = -1, bs = -1;
    if (lI) for (const [c, [a, b]] of lI) {
     if (grid[c] !== U) continue;
     const ia = a < 0 ? 10000 : a, ib = b < 0 ? 10000 : b;
     const sc = (ia + 1) * (ib + 1) + Math.min(ia, ib) * 8 + act[c] * 4 - Math.abs(LO[c]);
     if (sc > bs) { bs = sc; cell = c; }
    }
    if (cell < 0) { let ba = 1e18; for (let i = 0; i < N; i++) if (grid[i] === U && Math.abs(LO[i]) < ba) { ba = Math.abs(LO[i]); cell = i; } }
    gd = [cell];
    pf = [cfg.phaseGrid && cfg.phaseGrid[cell] !== U ? cfg.phaseGrid[cell] : (LO[cell] >= 0 ? F : E)];
   }
   gp = 0; gU = unk;
   return 'o';
  }
  let h = rf();
  if (h !== 'o') return h;
  while (true) {
   if (SG) return 'v';
   if (wk() > lL) return 'r';
   if (unk === 0) { if (vF(grid)) { SG = grid.slice(); return 'v'; } return 'x'; }
   if (!gd || gp >= gd.length || (gU - unk > 220)) {
    h = rf();
    if (h !== 'o') return h;
    continue;
   }
   while (gp < gd.length && grid[gd[gp]] !== U) gp++;
   if (gp >= gd.length) { h = rf(); if (h !== 'o') return h; continue; }
   const cell = gd[gp];
   let pref = pf[gp];
   if (rnd && rnd() < 0.03) pref = pref === F ? E : F;
   const frame = { cell, value: pref, before: grid.slice(), bpBefore: cB(bp), unkBefore: unk, flipped: false, conflictSet: null, guide: gd, prefs: pf, gpos: gp, guideUnk: gU };
   fr.push(frame);
   dS.add(cell);
   nd++;
   grid[cell] = pref; unk--;
   rOf[cell] = null;
   const r = pR(grid, [(cell / W) | 0], [cell % W]);
   unk -= r.changed;
   if (r.s !== 'x' && unk === 0) { if (vF(grid)) { SG = grid.slice(); return 'v'; } }
   if (r.s === 'x') {
    h = hC(ex(r.cc || [], dS, null, -1));
    if (h !== 'o') return h;
    continue;
   }
   nBst();
   gp++;
  }
 }
 function aU(grid) { const a = []; for (let i = 0; i < N; i++) if (grid[i] === U) a.push(i); return a; }
 let eN = 0;
 function eC(sG, sU, nB2) {
  function dE(grid, unk) {
   if (SG) return true;
   if (ov()) return false;
   eN++; nd++;
   if (eN > nB2) return false;
   if (unk === 0) { if (vF(grid)) { SG = grid.slice(); return true; } return false; }
   let imp = null;
   for (let it = 0; it < 6; it++) {
    const r = pS(grid, aU(grid), unk);
    if (r.s === 'v') { if (vF(grid)) { SG = grid.slice(); return true; } return false; }
    if (r.s === 'x') return false;
    imp = r.impact;
    unk -= r.unkDelta;
    if (unk === 0) { if (vF(grid)) { SG = grid.slice(); return true; } return false; }
    if (r.unkDelta === 0) break;
   }
   if (unk < BU) { BU = unk; BG = grid.slice(); }
   let cell = -1, bs = -1, pref = F;
   if (imp) for (const [c, [a, b]] of imp) {
    if (grid[c] !== U) continue;
    const ia = a < 0 ? 10000 : a, ib = b < 0 ? 10000 : b;
    const sc = (ia + 1) * (ib + 1) + Math.min(ia, ib) * 8;
    if (sc > bs) { bs = sc; cell = c; pref = ia >= ib ? F : E; }
   }
   if (cell < 0) { for (let i = 0; i < N; i++) if (grid[i] === U) { cell = i; break; } }
   if (cell < 0) return false;
   const y = (cell / W) | 0, x = cell % W;
   for (const v of [pref, pref === F ? E : F]) {
    const ch = grid.slice();
    ch[cell] = v;
    const r = prp(ch, [y], [x], null);
    if (r.s === 'x') continue;
    if (dE(ch, unk - 1 - r.changed)) return true;
    if (ov()) return false;
   }
   return false;
  }
  eN = 0;
  return dE(sG.slice(), sU);
 }
 function tE(frac) {
  if (SG || BU > 250 || wk() >= wb) return;
  cwl = Math.min(wb, wk() + Math.max(150000, Math.floor((wb - wk()) * frac)));
  eC(BG, BU, 40000);
  cwl = wb;
 }
 const root = new Int8Array(N);
 const r0 = pR(root, null, null);
 let rU = N - r0.changed;
 if (r0.s === 'x') return { grid: root, solved: false, w: wk() };
 for (let i = 0; i < N; i++) if (root[i] !== U) rSet[i] = 1;
 if (rU === 0) return { grid: root, solved: vF(root), w: wk() };
 BG = root.slice(); BU = rU;
 cwl = wb;
 const dA = [0.75, 0.9, 1.0, 0.9, 0.85], nA = [400, 1200, 6000, 20000, 40000], cA = [0.55, 0.65, 0.73, 0.80, 0.86];
 for (let si = 0; si < dA.length; si++) {
  if (wk() >= wb || SG) break;
  DA = dA[si];
  cwl = Math.min(wb, Math.max(wk() + 30000, Math.floor(wb * cA[si])));
  const rnd = si === 0 ? null : mR((hS ^ Math.imul(si + 1, 2654435761)) >>> 0);
  df(root.slice(), nB(), rU, 0, nd + nA[si], rnd);
  cwl = wb;
  tE(0.3);
 }
 if (!SG && BU > 1500 && wk() < wb) {
  DA = 0.9;
  cwl = Math.min(wb, wk() + Math.max(120000, Math.floor((wb - wk()) * 0.35)));
  df(root.slice(), nB(), rU, 0, nd + 80000, mR((hS ^ 0x2b7e) >>> 0));
  cwl = wb;
  tE(0.3);
 }
 if (!SG && BU <= 1500 && wk() < wb) {
  const lL = Math.min(wb, wk() + Math.max(150000, Math.floor((wb - wk()) * 0.5)));
  sC(root, rU, { damp: 0.9, bjLimit: 8000, rand: mR((hS ^ 0x51ab) >>> 0), noise: 0.3, seed: (hS ^ 0x77c3) >>> 0, localLimit: lL, phaseGrid: BG.slice() });
  tE(0.35);
 }
 if (!SG && wk() < wb) {
  const dB = [0.9, 1.0, 0.6, 0.85, 0.7, 1.0], bjL = [300, 900, 2500, 7000, 20000, 60000], fr2 = [0.25, 0.33, 0.5, 0.6, 0.75, 1.0];
  for (let si = 0; si < dB.length; si++) {
   if (wk() > wb || SG) break;
   const lL = Math.min(wb, wk() + Math.max(170000, Math.floor((wb - wk()) * fr2[si])));
   const h = sC(root, rU, { damp: dB[si], bjLimit: bjL[si], rand: mR((hS ^ Math.imul(si + 11, 2654435761)) >>> 0), noise: 0.6, seed: (hS ^ Math.imul(si + 13, 40503)) >>> 0, localLimit: lL });
   if (h === 'x') break;
   tE(0.35);
  }
 }
 if (!SG && BU <= 400 && wk() < wb) {
  cwl = wb;
  eC(BG, BU, 200000);
 }
 if (SG) return { grid: SG, solved: true, w: wk() };
 return { grid: BG, solved: false, w: wk() };
}
function rP(text) {
 const L = text.trim().split('\n');
 const [W, H] = L[0].trim().split(/\s+/).map(Number);
 const cl = l => { const t = l.trim(); return t === '0' || t === '' ? [] : t.split(/\s+/).map(Number); };
 return { W, H, rows: L.slice(1, 1 + H).map(cl), cols: L.slice(1 + H, 1 + H + W).map(cl) };
}
function gT(g, W, H) {
 const ls = [];
 for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) s += g[y * W + x] === F ? '#' : '.'; ls.push(s); }
 return ls.join('\n') + '\n';
}
function main() {
 const I = process.env.MAKEFUN_INPUT_DIR || '/input';
 const O = process.env.MAKEFUN_OUTPUT_DIR || '/output';
 let ids;
 try { ids = readdirSync(I).sort(); } catch (e) { return; }
 const jobs = [];
 for (const id of ids) {
  let p = null;
  try { p = rP(readFileSync(I + '/' + id + '/puzzle.txt', 'utf8')); } catch (e) { }
  if (p && p.W > 0 && p.H > 0) jobs.push({ id, W: p.W, H: p.H, rows: p.rows, cols: p.cols, area: p.W * p.H, solved: false, grid: new Int8Array(p.W * p.H) });
  else jobs.push({ id, W: 0, H: 0, rows: [], cols: [], area: 0, solved: false, grid: null });
 }
 jobs.sort((a, b) => a.area - b.area || (a.id < b.id ? -1 : 1));
 let pool = 1600000;
 const wJ = job => {
  try {
   mkdirSync(O + '/' + job.id, { recursive: true });
   writeFileSync(O + '/' + job.id + '/solution.txt', gT(job.grid, job.W, job.H));
  } catch (e) { }
 };
 for (const job of jobs) {
  if (!job.W) continue;
  const budget = Math.max(0, Math.min(380000, pool));
  try {
   const r = SP(job.W, job.H, job.rows, job.cols, budget);
   pool -= r.w;
   job.solved = r.solved;
   job.grid = r.grid;
  } catch (e) { }
  wJ(job);
 }
 const uns = jobs.filter(j => j.W && !j.solved);
 for (let i = 0; i < uns.length; i++) {
  const job = uns[i];
  const budget = Math.max(0, Math.min(600000, Math.floor(pool / (uns.length - i))));
  if (budget <= 0) break;
  try {
   const r = SP(job.W, job.H, job.rows, job.cols, budget);
   pool -= r.w;
   if (r.solved) { job.solved = true; job.grid = r.grid; wJ(job); }
  } catch (e) { }
 }
}
main();
