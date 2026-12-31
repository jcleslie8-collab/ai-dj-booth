/* Listens to a song and works out its speed, beats, key, energy and sections.
   Plain math, no downloads. Whenever it isn't sure, it says so. */
(function (G) {
'use strict';
const HOP = 512, N = 2048, SR = 44100, FPS = SR / HOP;
const KEYS = ['C', 'D flat', 'D', 'E flat', 'E', 'F', 'F sharp', 'G', 'A flat', 'A', 'B flat', 'B'];
const CAM_MAJ = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1], CAM_MIN = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];
function fft(n) {
  const c = new Float32Array(n / 2), s = new Float32Array(n / 2), rv = new Uint32Array(n); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); }
  const b = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < b; j++) if (i >> j & 1) r |= 1 << (b - 1 - j); rv[i] = r; }
  return (re, im) => { for (let i = 0; i < n; i++) { const j = rv[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } } for (let L = 2; L <= n; L *= 2) { const h = L / 2, st = n / L; for (let i = 0; i < n; i += L) for (let k = 0, w = 0; k < h; k++, w += st) { const u = i + k, v = u + h, r = re[v] * c[w] - im[v] * s[w], m = re[v] * s[w] + im[v] * c[w]; re[v] = re[u] - r; im[v] = im[u] - m; re[u] += r; im[u] += m; } } };
}
/* one pass over the song: how hard each frame hits, and how much low, mid and high is in it */
function features(L, R, say) {
  const n = Math.max(1, Math.floor((L.length - N) / HOP)), F = fft(N), w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N);
  const edges = [0, 2, 4, 6, 9, 13, 18, 25, 34, 46, 62, 84, 113, 152, 205, 276, 372, 500, 680], B = edges.length - 1, prev = new Float32Array(B), prev2 = new Float32Array(B);
  const hit = new Float32Array(n), kick = new Float32Array(n), snare = new Float32Array(n), lo = new Float32Array(n), mi = new Float32Array(n), hi = new Float32Array(n), re = new Float32Array(N), im = new Float32Array(N), tone = new Float32Array(n);
  const chroma = [], cN = 8192, CF = fft(cN), cw = new Float32Array(cN), cr = new Float32Array(cN), ci = new Float32Array(cN), cEvery = 8; for (let i = 0; i < cN; i++) cw[i] = .5 - .5 * Math.cos(2 * Math.PI * i / cN);
  const ck = [], cs = SR / 4; for (let k = 8; k < cN / 2; k++) { const f = k * cs / cN; if (f > 60 && f < 2100) ck.push([k, 69 + 12 * Math.log2(f / 440), f]); }
  /* quarter-rate mono copy for the key */
  const q = new Float32Array(Math.floor(L.length / 4)); { let a = 0, b = 0, c = 0; for (let i = 0; i < q.length * 4; i++) { const x = (L[i] + R[i]) / 2; a += .32 * (x - a); b += .32 * (a - b); c += .4 * (b - c); if (i % 4 === 3) q[i >> 2] = c; } }
  for (let t = 0; t < n; t++) {
    const o = t * HOP; for (let i = 0; i < N; i++) { re[i] = L[o + i] * w[i]; im[i] = R[o + i] * w[i]; } F(re, im);
    let l = 0, m = 0, h = 0, fl = 0, geo = 0, ari = 0, cnt = 0;
    for (let b = 0; b < B; b++) { let e = 0; for (let k = edges[b]; k < edges[b + 1]; k++) { const j = (N - k) % N, p = (re[k] * re[k] + im[k] * im[k] + re[j] * re[j] + im[j] * im[j]) / 2; e += p; if (k > 9 && k < 200) { geo += Math.log(p + 1e-9); ari += p; cnt++; } } const mid = (edges[b] + edges[b + 1]) / 2 * SR / N; if (mid < 170) l += e; else if (mid < 2800) m += e; else h += e;
      const v = Math.log1p(e * 30), d = v - Math.max(prev[b], prev2[b] * .98); prev2[b] = prev[b]; prev[b] = v; if (d > 0) { fl += d; if (b < 3) kick[t] += d; if (b > 6 && b < 14) snare[t] += d; } }
    hit[t] = fl; lo[t] = l; mi[t] = m; hi[t] = h; tone[t] = 1 - Math.exp(geo / cnt) / (ari / cnt + 1e-9);
    if (t % cEvery === 0) { const c = new Float32Array(36), p0 = (o >> 2) - cN / 2; let any = 0; for (let i = 0; i < cN; i++) { const x = q[p0 + i] || 0; cr[i] = x * cw[i]; ci[i] = 0; any += Math.abs(x); }
      if (any > .5) { CF(cr, ci); let pm = 0, m1 = 0, m2 = 0; const mag = k => Math.hypot(cr[k], ci[k]); for (const [k, note, f] of ck) { const v = mag(k); if (v > mag(k - 1) && v >= mag(k + 1)) { const g = Math.pow(v, .7) * (f < 130 ? .7 : 1) * Math.exp(-((Math.log2(f / 350)) ** 2) / 3.2); c[((Math.round(note * 3) % 36) + 36) % 36] += g; } } } chroma.push(c); }
    if (say && t % 2000 === 0) say(t / n);
  }
  return { n, hit, kick, snare, lo, mi, hi, tone, chroma, cEvery };
}
const smoothEnv = x => { const n = x.length, o = new Float32Array(n), W = 20; let s = 0; for (let i = 0; i < W; i++) s += x[i] || 0; for (let i = 0; i < n; i++) { s += (x[i + W] || 0) - (x[i - W - 1] || 0); o[i] = Math.max(0, x[i] - s / (2 * W + 1)); } return o; };
/* how strongly the hits repeat at a given speed, and where they fall */
function pulse(e, f) { let a = 0, b = 0, w = 2 * Math.PI * f / FPS, c = Math.cos(w), s = Math.sin(w), x = 1, y = 0; for (let i = 0; i < e.length; i++) { a += e[i] * x; b -= e[i] * y; const t = x * c - y * s; y = x * s + y * c; x = t; if (!(i & 1023)) { const r = 1 / Math.hypot(x, y); x *= r; y *= r; } } return [Math.hypot(a, b), Math.atan2(b, a)]; }
function tempo(F) {
  const e = smoothEnv(F.hit), kk = smoothEnv(F.kick), n = e.length; let en = 0; for (const v of e) en += v; en = en || 1;
  const M = Math.min(n, Math.round(FPS * 240)), ac = new Float32Array(Math.ceil(FPS * 2.4)); for (let l = 10; l < ac.length; l++) { let s = 0; for (let i = l; i < M; i++) s += e[i] * e[i - l]; ac[l] = s / (M - l); } let a0 = 0; for (let i = 0; i < M; i++) a0 += e[i] * e[i] / M;
  const at = l => { const i = Math.floor(l), f = l - i; return i + 1 < ac.length ? ac[i] * (1 - f) + ac[i + 1] * f : 0; }, peak = l => Math.max(at(l - 1), at(l), at(l + 1));
  const list = []; for (let bpm = 62; bpm < 200; bpm *= 1.004) { const l = 60 * FPS / bpm; let v = peak(l) + .5 * peak(l * 2) + .35 * peak(l * 4 > ac.length ? l * 2 : l * 4) + .25 * peak(l / 2) - .25 * Math.max(0, peak(l * 1.5) - peak(l)); v *= Math.exp(-((Math.log2(bpm / 122)) ** 2) / (2 * .62 * .62)); list.push([v / (a0 || 1), bpm]); }
  list.sort((a, b) => b[0] - a[0]); const top = []; for (const c of list) { if (top.every(t => Math.abs(Math.log2(t[1] / c[1])) > .05)) top.push(c); if (top.length > 5) break; }
  /* fine tune: over a whole song the pulse only stays sharp at exactly the right speed */
  const D = n / FPS, fine = b0 => { let best = 0, bb = b0; const go = (span, st) => { const c = bb; for (let b = c - span; b <= c + span; b += st) { const v = pulse(e, b / 60)[0] + .7 * pulse(e, b / 30)[0] + .4 * pulse(e, b / 15)[0]; if (v > best) { best = v; bb = b; } } }; const res = 60 / D / 4; go(b0 * .012, res); best = 0; go(res, res / 8); return [bb, best / en]; };
  const c = top.slice(0, 3).map(t => { const [b, s] = fine(t[1]); return { bpm: b, sharp: s, score: t[0] * (.5 + s) }; }).sort((x, y) => y.score - x.score); let bpm = c[0].bpm;
  for (const st of [1, .5]) { const r = Math.round(bpm / st) * st; if (Math.abs(r - bpm) < (st === 1 ? .06 : .03) + 1.2 / D) { bpm = r; break; } }
  /* where the beat falls: comb the hits, kicks count double */
  const per = 60 * FPS / bpm, comb = (x, off, a = 0, z = n) => { let s = 0; for (let i = off; i < z; i += per) { if (i < a) continue; const j = Math.floor(i), f = i - j; s += (x[j] || 0) * (1 - f) + (x[j + 1] || 0) * f; } return s; };
  const find = (a, z) => { let b = -1, bo = 0; const st = per / Math.round(per * 4); for (let o = 0; o < per; o += st) { const s = comb(e, a + o, a, z) + comb(kk, a + o, a, z) ; if (s > b) { b = s; bo = o; } } return [bo, b]; };
  let [off] = find(0, n); { const h = (off + per / 2) % per, ss = smoothEnv(F.snare), w = (x, o) => { let m = 0; for (const d of [-1, 0, 1]) m = Math.max(m, comb(x, o + d + per)); return m; }, a = w(e, off) * .8 + w(kk, off) + w(ss, off), b = w(e, h) * .8 + w(kk, h) + w(ss, h); if (b > a * 1.04) off = h; }
  /* does the speed hold all the way through? in each stretch, let the grid bend a little and see if that fits much better */
  const segs = Math.max(4, Math.round(D / 14)), d = []; for (let q = 0; q < segs; q++) { const a = Math.floor(n * q / segs), z = Math.floor(n * (q + 1) / segs), mid = (a + z) / 2, k0 = Math.round((mid - off) / per), c0 = off + k0 * per; let sum = 0; for (let i = a; i < z; i++) sum += e[i]; if (sum < en / segs * .35) continue; const K = Math.floor((z - a) / per / 2), fit = (o, m) => { let s = 0; for (let k = -K; k <= K; k++) { const x = c0 + (k * m + o) * per, j = Math.floor(x), f = x - j; if (j < 1 || j > n - 2) continue; s += (e[j] + kk[j]) * (1 - f) + (e[j + 1] + kk[j + 1]) * f; } return s; };
    let at0 = 0, bs = 0; for (const o of [-.03, 0, .03]) at0 = Math.max(at0, fit(o, 1)); for (let m = .976; m <= 1.0241; m += .003) for (let o = -.36; o <= .361; o += .03) bs = Math.max(bs, fit(o, m)); d.push(1 - at0 / bs); }
  d.sort((a, b) => a - b); const drift = d.length > 2 ? d[Math.floor(d.length * .65)] : 1, sharp = c[0].sharp;
  return { bpm, off: off * HOP + N / 2 - 420, per, drift, sharp, steady: drift < .3 && sharp > .3, alts: top.map(t => t[1]) };
}
/* pin the beat down to a few milliseconds: average the sound around every beat and find where it jumps */
function pin(L, R, bpm, off) {
  const spb = 60 / bpm * SR, H = 64, W = Math.round(.09 * SR / H), lo = new Float32Array(W * 2), fu = new Float32Array(W * 2); let c = 0;
  for (let b = off; b < L.length - SR; b += spb) { const s = Math.round(b) - W * H; if (s < 3000) continue; let a1 = 0, a2 = 0; for (let i = s - 1500; i < s; i++) { const x = L[i] + R[i]; a1 += .025 * (x - a1); a2 += .025 * (a1 - a2); } for (let j = 0; j < W * 2; j++) { let p = 0, q = 0; for (let i = s + j * H, z = i + H; i < z; i++) { const x = L[i] + R[i]; a1 += .025 * (x - a1); a2 += .025 * (a1 - a2); p += a2 * a2; q += x * x; } lo[j] += Math.sqrt(p); fu[j] += Math.sqrt(q); } c++; }
  const edge = x => { let best = 0, bi = -1; for (let j = 6; j < W * 2 - 6; j++) { const u = x[j] + x[j + 1] + x[j + 2] + x[j + 3], d = x[j - 1] + x[j - 2] + x[j - 3] + x[j - 4], v = (u - d) * (1 - .3 * Math.abs(j - W) / W); if (v > best) { best = v; bi = j; } } let m = 0; for (const v of x) m += v; return [bi, best / (m / x.length + 1e-9)]; };
  const [f, fs] = edge(fu), [l, ls] = edge(lo), i = fs > .8 ? f : ls > .8 ? l - 3 : -1; return i < 0 ? off : off + (i - W) * H;
}
function keyOf(F) {
  const P = { maj: [1, .1, .42, .08, .53, .37, .08, .78, .1, .38, .1, .4], min: [1, .1, .36, .54, .1, .38, .08, .75, .34, .12, .42, .16] }, C = new Float32Array(36); for (const c of F.chroma) { let s = 0; for (const v of c) s += v; if (s > 0) for (let i = 0; i < 36; i++) C[i] += c[i] / s; }
  let tb = 0, tv = -1; for (let t = 0; t < 3; t++) { let s = 0; for (let i = t; i < 36; i += 3) s += C[i] ** 2; if (s > tv) { tv = s; tb = t; } } const v = new Float32Array(12); for (let i = 0; i < 12; i++) v[i] = C[(i * 3 + tb) % 36] + .5 * (C[(i * 3 + tb + 1) % 36] + C[(i * 3 + tb + 35) % 36]); if (tb === 2) { const q = Array.from(v); for (let i = 0; i < 12; i++) v[(i + 1) % 12] = q[i]; }
  const cor = (a, b) => { const n = 12, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n; let xy = 0, xx = 0, yy = 0; for (let i = 0; i < n; i++) { xy += (a[i] - ma) * (b[i] - mb); xx += (a[i] - ma) ** 2; yy += (b[i] - mb) ** 2; } return xy / Math.sqrt(xx * yy + 1e-12); };
  const out = []; for (let k = 0; k < 12; k++) for (const m of ['maj', 'min']) out.push({ k, m, s: cor(Array.from({ length: 12 }, (_, i) => v[(i + k) % 12]), P[m]) }); out.sort((a, b) => b.s - a.s); const b = out[0], rel = x => camelot(x), nx = out.find(x => { const p = rel(x), q = rel(b); return p.slice(0, -1) !== q.slice(0, -1); });
  return { key: camelot(b), keyName: `${KEYS[b.k]} ${b.m === 'maj' ? 'major' : 'minor'}`, sure: b.s > .55 && b.s - nx.s > .04 };
}
const camelot = x => (x.m === 'maj' ? CAM_MAJ[x.k] + 'B' : CAM_MIN[x.k] + 'A');

/* small, storable summary of the song: 43 slices a second, one byte each */
function pack(F) { const q = (x, g) => { const o = new Uint8Array(F.n >> 1); for (let i = 0; i < o.length; i++) o[i] = Math.min(255, Math.max(0, g((x[i * 2] + x[i * 2 + 1]) / 2))); return o; }, lg = v => (10 * Math.log10(v + 1e-6) + 30) * 3.2; return { lo: q(F.lo, lg), mi: q(F.mi, lg), hi: q(F.hi, lg), kick: q(F.kick, v => v * 34), snare: q(F.snare, v => v * 18), hit: q(F.hit, v => v * 8), tone: q(F.tone, v => v * 255), fps: FPS / 2 }; }

/* find the 1, the phrases and the sections. Fast, so it can rerun when you fix the grid */
function structure(P, bpm, off, dur, keep) {
  const spb = 60 / bpm, T = b => Math.round((off + b * spb) * P.fps), avg = (x, a, z) => { let s = 0, n = 0; for (let i = Math.max(0, a); i < Math.min(x.length, z); i++) { s += x[i]; n++; } return n ? s / n : 0; }, top = (x, a, z) => { let m = 0; for (let i = Math.max(0, a); i < Math.min(x.length, z); i++) if (x[i] > m) m = x[i]; return m; };
  let beats = Math.floor((dur - off) / spb); const vec = b => [avg(P.lo, T(b), T(b + 1)), avg(P.mi, T(b), T(b + 1)), avg(P.hi, T(b), T(b + 1)), avg(P.tone, T(b), T(b + 1)) * .5];
  const V = []; for (let b = 0; b < beats; b++) V.push(vec(b)); const k = V.map((_, b) => top(P.kick, T(b) - 1, T(b) + 3)), s = V.map((_, b) => top(P.snare, T(b) - 1, T(b) + 3));
  const pre = V[0] ? V[0].map(() => [0]) : []; V.forEach(v => v.forEach((x, i) => pre[i].push(pre[i][pre[i].length - 1] + x))); const mean = (i, a, z) => { a = Math.max(0, a); z = Math.min(beats, z); return z > a ? (pre[i][z] - pre[i][a]) / (z - a) : 0; };
  const nov = V.map((_, b) => b < 8 || b > beats - 8 ? 0 : [0, 1, 2, 3].reduce((q, i) => q + Math.abs(mean(i, b, b + 16) - mean(i, b - 16, b)) + .6 * Math.abs(mean(i, b, b + 4) - mean(i, b - 4, b)), 0));
  let one = 0, ph = 0;
  if (keep) ph = keep.ph; else {
    const sc = [0, 1, 2, 3].map(o => { let nk = 0, ns = 0, nn = 0, c = 0; for (let b = o; b + 3 < beats; b += 4) { nk += k[b] + .4 * k[b + 2] - .5 * k[b + 1] - .5 * k[b + 3]; ns += s[b + 1] + s[b + 3] - s[b] - s[b + 2]; nn += nov[b]; c++; } return { nk: nk / c, ns: ns / c, nn: nn / c }; }), nm = sc.reduce((q, x) => q + x.nn, 0) / 4 || 1;
    const big = [...nov].sort((a, b) => b - a)[Math.min(11, nov.length - 1)] || 1, peaks = [0, 0, 0, 0]; nov.forEach((v, b) => { if (v >= big && v >= (nov[b - 1] || 0) && v >= (nov[b + 1] || 0)) peaks[b % 4] += v / big; });
    let best = -1e9; sc.forEach((x, i) => { const v = x.nk / 60 + x.ns / 90 + 1.5 * (x.nn / nm - 1) + .22 * peaks[i]; if (v > best) { best = v; one = i; } });
    off += one * spb; nov.splice(0, one); V.splice(0, one); k.splice(0, one); beats -= one; if (off - 4 * spb > -.02) { while (off - 4 * spb > -.02) { off -= 4 * spb; beats += 4; for (let i = 0; i < 4; i++) { nov.unshift(0); } } off = Math.max(0, off); return structure(P, bpm, off, dur, { ph: phrase(nov, beats) }); }
    ph = phrase(nov, beats);
  }
  /* bars, then 8-bar blocks */
  const nb = Math.floor(beats / 4), bar = i => ({ lo: mean(0, i * 4, i * 4 + 4), mi: mean(1, i * 4, i * 4 + 4), hi: mean(2, i * 4, i * 4 + 4), kick: [0, 1, 2, 3].reduce((q, j) => q + (k[i * 4 + j] || 0), 0) / 4 }), raw = Array.from({ length: nb }, (_, i) => bar(i)), pct = (f, p) => { const a = raw.map(f).sort((x, y) => x - y); return a[Math.floor((a.length - 1) * p)] || 0; };
  const loH = pct(b => b.lo, .8), miH = pct(b => b.mi, .8), kH = pct(b => b.kick, .75), lvl = b => .45 * b.lo + .35 * b.mi + .2 * b.hi, all = raw.map(lvl), hiL = pct(lvl, .85), loL = pct(lvl, .03), map = raw.map((b, i) => ({ drums: b.kick > kH * .5, bass: b.lo > loH - 26, mel: b.mi > miH - 22, energy: Math.max(0, Math.min(1, (all[i] - loL) / (hiL - loL + 6))) }));
  const edges = [0]; for (let b = ph; b < beats - 8; b += 32) if (b > 0) edges.push(b); const blk = edges.map((a, i) => { const z = i + 1 < edges.length ? edges[i + 1] : beats, m = map.slice(a / 4, Math.max(a / 4 + 1, Math.floor(z / 4))), f = g => m.reduce((q, x) => q + g(x), 0) / (m.length || 1); return { at: a, beats: z - a, e: f(x => x.energy), dr: f(x => +x.drums), ba: f(x => +x.bass), me: f(x => +x.mel) }; });
  const eH = Math.max(...blk.map(b => b.e)); blk.forEach((b, i) => { const p = blk[i - 1], n = blk[i + 1]; b.name = b.e > eH - .12 && (i > 0) ? 'Drop' : b.dr < .4 && i > 0 && i < blk.length - 1 ? 'Breakdown' : 'Groove'; });
  blk.forEach((b, i) => { const n = blk[i + 1], p = blk[i - 1]; if (b.name === 'Drop' && p && p.name !== 'Drop' && p.e > b.e - .1) b.name = 'Groove'; if (n && b.name !== 'Drop' && n.e > b.e + .13 && n.name === 'Drop' && i > 0) b.name = 'Build'; });
  if (!blk.some(b => b.name === 'Drop')) { const m = blk.reduce((q, b) => b.e > q.e ? b : q, blk[Math.min(1, blk.length - 1)]); m.name = 'Drop'; }
  for (let i = 0; i < blk.length - 1 && blk[i].e < eH - .22 && blk[i].at < beats * .3; i++) blk[i].name = 'Intro'; for (let i = blk.length - 1; i > 1 && blk[i].e < eH - .15 && blk[i].at > beats * .7; i--) blk[i].name = 'Outro';
  const sections = []; for (const b of blk) { const l = sections[sections.length - 1]; if (l && l.name === b.name) { l.beats += b.beats; } else sections.push({ name: b.name, at: b.at, beats: b.beats }); } sections.forEach(x => { x.bars = Math.round(x.beats / 4); const m = map.slice(x.at / 4, (x.at + x.beats) / 4); x.energy = m.reduce((q, y) => q + y.energy, 0) / (m.length || 1); });
  const hits = P.hit.reduce((q, v) => q + v, 0) / P.hit.length, energy = Math.max(1, Math.min(10, (hits - 14) / 7 + (Math.min(bpm, 180) - 80) / 17 + (avg(P.hi, 0, 1e9) - 90) / 45 + 1.4));
  return { off, bpm, eh: hits, eH: avg(P.hi, 0, 1e9), beats: nb * 4, bars: nb, ph, map, sections, energy: Math.round(energy * 10) / 10 };
}
/* which bar do big changes line up on, out of 8 */
function phrase(nov, beats) { let best = -1, ph = 0; for (let o = 0; o < 32; o += 4) { let s = 0, c = 0; for (let b = o; b < beats; b += 32) { s += (nov[b] || 0) ** 1.3; c++; } s /= c || 1; if (s > best * (best > 0 ? 1.04 : 1)) { best = s; ph = o; } } return ph; }
/* fill in the shortcuts the AI uses: where to get in, where to get out */
function finish(s) {
  const f = (n, last) => { const l = s.sections.filter(x => n.includes(x.name)); return l.length ? l[last ? l.length - 1 : 0] : null; }, first = b => b >= 0 ? b : 0;
  const dr = f(['Drop', 'Hook']), gr = f(['Groove', 'Verse']) || dr, br = f(['Breakdown', 'Build']), ou = f(['Outro'], true), P = b => s.ph + Math.round((b - s.ph) / 32) * 32;
  s.drop = dr ? dr.at : first(s.ph); s.groove = gr && gr.at <= s.drop + 64 ? gr.at : s.drop; if (s.sections[0].name !== 'Intro' && s.groove > s.drop) s.groove = s.drop; s.brk = br ? br.at : s.drop; const lastD = f(['Drop', 'Hook'], true);
  s.outro = ou && ou.at >= s.beats * .6 ? ou.at : Math.max(first(P(s.beats - 64)), 32); while (s.outro > s.beats - 16) s.outro -= 32; s.start = first(s.ph > 0 && s.ph < 32 && !s.map[0].drums ? 0 : 0); s.dur = s.beats * 60 / s.bpm;
  const cues = [['Start', 0], ['Groove', s.groove], ['Break', s.brk], ['Drop', s.drop], ['Drop +8', s.drop + 32], ['Last drop', lastD ? lastD.at : s.drop], ['Outro', s.outro], ['Outro +4', s.outro + 16], ['Middle', P(s.beats / 2)]], seen = new Set(); s.cues = cues.filter(([, b]) => b < s.beats && !seen.has(b) && seen.add(b)).slice(0, 8).map(([name, beat]) => ({ name, beat })).sort((a, b) => a.beat - b.beat); return s;
}
function analyze(L, R, say) { const F = features(L, R, say), t = tempo(F), k = keyOf(F), P = pack(F), dur = L.length / SR; let o2 = pin(L, R, t.bpm, t.off), sp = 60 / t.bpm * SR, off = (((o2 % sp) + sp) % sp) / SR; const s = structure(P, t.bpm, off, dur); return Object.assign({ pack: P, steady: t.steady, sharp: t.sharp, drift: t.drift, alts: t.alts, key: k.key, keyName: k.keyName, keySure: k.sure }, s, { off: s.off, dur }); }
/* turn decoded audio into what the engine plays: loudness matched, packed small, trailing silence cut */
function toTrack(id, L, R, g) {
  const { loud, wave } = G.DJ, spb = 60 / g.bpm * SR, off = Math.round(g.off * SR); let n = L.length; while (n > SR && Math.abs(L[n - 1]) < .0012 && Math.abs(R[n - 1]) < .0012) n--; n = Math.min(L.length, Math.max(n, Math.round(off + g.beats * spb) + 64));
  const w = Math.round(12 * SR); let best = -90; for (let a = Math.round(n * .1); a + w < n; a += w) best = Math.max(best, loud(L, R, a, a + w)); let k = Math.min(2.2, Math.pow(10, (-15.2 - best) / 20)); if (best < -80) k = 1;
  const l = new Int16Array(n), r = new Int16Array(n), sq = x => x > .75 ? .75 + .2 * Math.tanh((x - .75) / .2) : x < -.75 ? -.75 + .2 * Math.tanh((x + .75) / .2) : x; for (let i = 0; i < n; i++) { l[i] = sq(L[i] * k) * 32700; r[i] = sq(R[i] * k) * 32700; }
  return { id, L: l, R: r, n, end: n, bpm: g.bpm, spb, off, beats: g.beats, wave: wave(l, r) };
}
G.DJ = Object.assign(G.DJ || {}, { analyze, toTrack, structure, finish, features, tempo, keyOf });
})(globalThis);
