/* Four demo songs, written in code. No samples and no downloads.
   Each song is a list of sections. Every section says which layers play. */
(function (G) {
'use strict';
const SR = 44100, TAU = Math.PI * 2, hz = m => 440 * Math.pow(2, (m - 69) / 12);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
const buf = s => new Float32Array(Math.max(1, Math.ceil(s * SR)));
const lowpass = () => { let a = 0, b = 0; return (x, f, q) => { const g = 2 * Math.sin(Math.PI * Math.min(f, 9000) / SR); a += g * b; const h = x - a - q * b; b += g * h; return a; }; };
const highpass = f => { let y = 0, p = 0; const k = Math.exp(-TAU * f / SR); return x => { y = k * (y + x - p); p = x; return y; }; };

/* ---------- drums ---------- */
function kick(o) { const b = buf(.42); let ph = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; ph += TAU * (o.lo + (o.hi - o.lo) * Math.exp(-t * o.drop)) / SR; b[i] = Math.tanh(Math.sin(ph) * 1.7) * Math.exp(-t * o.dec) * Math.min(1, (.42 - t) * 40) + (t < .006 ? rnd() * .35 * (1 - t / .006) : 0); } return b; }
function noiseHit(len, dec, hpf, amp) { const b = buf(len), h = highpass(hpf), h2 = highpass(hpf); for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] = h2(h(rnd())) * Math.exp(-t * dec) * amp * Math.min(1, (len - t) * 60); } return b; }
function clap() { const b = buf(.28), h = highpass(700), l = lowpass(); for (let i = 0; i < b.length; i++) { const t = i / SR; let e = Math.exp(-t * 17) * .7; for (const o of [0, .011, .022]) if (t >= o) e += Math.exp(-(t - o) * 190) * .8; b[i] = l(h(rnd()), 5200, .8) * e * .7; } return b; }
function snare() { const b = buf(.3), h = highpass(900); let p = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; p += TAU * (178 + 90 * Math.exp(-t * 60)) / SR; b[i] = Math.sin(p) * Math.exp(-t * 19) * .55 + h(rnd()) * Math.exp(-t * 15) * .5; } return b; }
function shaker() { const b = buf(.09), h = highpass(5200); for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] = h(rnd()) * Math.min(1, t * 60) * Math.exp(-t * 38) * .45; } return b; }
function tone(f1, f2, dec, amp) { const b = buf(.22); let p = 0, q = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; p += TAU * f1 / SR; q += TAU * f2 / SR; b[i] = (Math.sin(p) + .6 * Math.sin(q)) * Math.exp(-t * dec) * amp; } return b; }

/* ---------- notes ---------- */
const env = (t, len, a, r) => Math.min(1, t / a) * Math.min(1, Math.max(0, (len - t) / r));
function bassNote(m, len, o) { const b = buf(len), f = hz(m), l = lowpass(); let p = 0, s = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; p = (p + f / SR) % 1; s += TAU * f / SR; const w = o.sq ? (p < .5 ? .8 : -.8) : 2 * p - 1; b[i] = Math.tanh((l(w, o.cut + o.env * Math.exp(-t * o.dec), o.q) * .75 + Math.sin(s) * .75) * 1.2) * env(t, len, .004, .02) * .62; } return b; }
function keys(m, len) { const b = buf(len), f = hz(m); let p = 0, q = 0, r = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; p += TAU * f / SR; q += TAU * f * 1.001 / SR; r += TAU * f * 14 / SR; b[i] = Math.sin(p + Math.sin(q) * 1.1 * Math.exp(-t * 3) + Math.sin(r) * .16 * Math.exp(-t * 26)) * Math.exp(-t * 1.7) * env(t, len, .003, .05) * .3; } return b; }
function saws(m, len, o) { const b = buf(len), f = hz(m), l = lowpass(), ph = [0, .37, .71], dt = [1, 1.0055, .9948]; for (let i = 0; i < b.length; i++) { const t = i / SR; let x = 0; for (let k = 0; k < 3; k++) { ph[k] = (ph[k] + f * dt[k] / SR) % 1; x += 2 * ph[k] - 1; } b[i] = l(x / 3, o.cut + o.env * Math.exp(-t * o.dec), o.q) * env(t, len, o.a, o.r) * .4; } return b; }
function pluck(m, len, o) { const b = buf(len), f = hz(m), l = lowpass(); let p = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; p = (p + f / SR) % 1; b[i] = l((p < .3 ? 1 : -.55), o.cut + o.env * Math.exp(-t * o.dec), o.q) * Math.exp(-t * o.fall) * env(t, len, .002, .03) * .34; } return b; }

/* ---------- mixing ---------- */
function put(L, R, v, at, g, pan) { const a = g * Math.cos((pan + 1) * Math.PI / 4) * 1.414, b = g * Math.sin((pan + 1) * Math.PI / 4) * 1.414, e = Math.min(v.length, L.length - at); for (let i = at < 0 ? -at : 0; i < e; i++) { L[at + i] += v[i] * a; R[at + i] += v[i] * b; } }
function reverb(S, L, R, wet) {
  const C = [[1557, 1617, 1491, 1422], [1580, 1640, 1514, 1445]], A = [225, 556];
  [L, R].forEach((O, c) => {
    const cb = C[c].map(n => ({ b: new Float32Array(n), i: 0, z: 0 })), ap = A.map(n => ({ b: new Float32Array(n + c * 23), i: 0 })), h = highpass(260);
    for (let i = 0; i < S.length; i++) {
      let y = 0; for (const k of cb) { const v = k.b[k.i]; k.z = v * .65 + k.z * .35; k.b[k.i] = S[i] + k.z * .82 + 1e-18; if (++k.i >= k.b.length) k.i = 0; y += v; }
      for (const k of ap) { const v = k.b[k.i], x = y + v * .5; k.b[k.i] = x; y = v - x * .5; if (++k.i >= k.b.length) k.i = 0; }
      O[i] += h(y) * wet * .25;
    }
  });
}

/* ---------- the four songs ---------- */
/* layers: k kick, h hats, c clap or snare, p percussion, b bass, m chords, l lead, w pad, r riser. mel = how open the chords are */
const S = (name, bars, layers, open, energy) => ({ name, bars, layers, open, energy });
const SONGS = [
  { id: 'corner', title: 'Corner Store', style: 'Warm house', bpm: 120, key: '8A', keyName: 'A minor', energy: 4, kind: 'house',
    chords: [[57, 60, 64, 67, 71], [53, 60, 64, 67, 69], [50, 57, 60, 65, 69], [52, 59, 62, 67, 71]], roots: [33, 29, 38, 28],
    bass: [[0, 0, 1.4], [2.5, 0, .4], [3, 12, .7], [6, 0, .9], [7.5, 7, .4], [10, 0, 1.2], [11.5, 12, .4], [14, 7, .8], [15, 10, .6]], bs: { cut: 260, env: 700, dec: 14, q: .9 },
    comp: [[3, .9], [6, 1.6], [11, .8], [14, 1.2]], voice: 'keys', lead: [[0, 76], [3, 74], [6, 72], [8, 71], [11, 72], [14, 67], [16, 69], [22, 72], [24, 76], [27, 79], [30, 74]],
    kick: { lo: 47, hi: 190, drop: 34, dec: 7.5 }, secs: [S('Intro', 8, 'kh', .3, .3), S('Intro', 8, 'khcp', .3, .4), S('Groove', 16, 'khcpbm', .5, .6), S('Breakdown', 8, 'mwl', .7, .35), S('Build', 8, 'cmwlr', .9, .6), S('Drop', 16, 'khcpbml', 1, .85), S('Outro', 8, 'khcpb', .3, .5), S('Outro', 8, 'khp', .3, .3)] },
  { id: 'late', title: 'Late Checkout', style: 'Disco house', bpm: 124, key: '9A', keyName: 'E minor', energy: 6, kind: 'house',
    chords: [[64, 67, 71, 74], [60, 64, 67, 71], [57, 60, 64, 67], [59, 62, 66, 69]], roots: [28, 36, 33, 35],
    bass: [[0, 0, .8], [2, 12, .7], [4, 0, .8], [6, 12, .7], [8, 0, .8], [10, 12, .7], [11, 10, .5], [12, 0, .8], [14, 12, .7], [15, 7, .5]], bs: { cut: 420, env: 1500, dec: 18, q: .7 },
    comp: [[0, .7], [3, .7], [6, .9], [10, .7], [13, .8]], voice: 'saws', lead: [[0, 83], [2, 79], [4, 76], [7, 79], [10, 78], [12, 74], [16, 76], [19, 79], [22, 83], [24, 86], [27, 83], [30, 81]],
    kick: { lo: 50, hi: 230, drop: 40, dec: 8.5 }, secs: [S('Intro', 8, 'kh', .3, .4), S('Intro', 8, 'khcp', .3, .5), S('Groove', 16, 'khcpbm', .5, .7), S('Breakdown', 8, 'mwl', .6, .4), S('Build', 8, 'cmwlr', .9, .7), S('Drop', 16, 'khcpbml', 1, .95), S('Outro', 8, 'khcp', .3, .5)] },
  { id: 'static', title: 'Rooftop Static', style: 'Driving house', bpm: 126, key: '2A', keyName: 'E flat minor', energy: 8, kind: 'house',
    chords: [[63, 66, 70, 75], [63, 66, 70, 73], [59, 63, 66, 70], [61, 65, 68, 73]], roots: [27, 27, 35, 25],
    bass: [[2, 0, .8], [3, 0, .7], [6, 0, .8], [7, 12, .6], [10, 0, .8], [11, 0, .7], [14, 0, .8], [15, 3, .6]], bs: { cut: 330, env: 1900, dec: 22, q: .45, sq: 1 },
    comp: [[2, .5], [5, .5], [8, .5], [11, .5], [14, .6]], voice: 'saws', lead: [[0, 75], [1, 78], [3, 82], [4, 75], [6, 78], [8, 75], [9, 80], [11, 82], [12, 75], [14, 73], [16, 75], [17, 78], [19, 82], [20, 87], [22, 82], [24, 80], [27, 78], [30, 73]],
    kick: { lo: 48, hi: 260, drop: 44, dec: 7.8 }, secs: [S('Intro', 8, 'kh', .3, .5), S('Intro', 8, 'khcp', .3, .6), S('Groove', 16, 'khcpbm', .5, .8), S('Breakdown', 8, 'mwl', .6, .45), S('Build', 8, 'cmwlr', .9, .8), S('Drop', 16, 'khcpbml', 1, 1), S('Outro', 8, 'khcpb', .3, .6), S('Outro', 8, 'khp', .3, .45)] },
  { id: 'slow', title: 'Slow Dollar', style: 'Hip-hop', bpm: 92, key: '4A', keyName: 'F minor', energy: 3, kind: 'hop',
    chords: [[53, 60, 63, 68, 72], [49, 56, 60, 65, 68], [58, 61, 65, 68], [48, 55, 58, 64, 70]], roots: [29, 25, 34, 24],
    bass: [[0, 0, 2.6], [3, 0, .8], [7, 0, 1.4], [10, 0, 2.4], [14, 12, .8]], bs: { cut: 210, env: 380, dec: 9, q: 1 },
    comp: [[0, 5], [6, 1.6], [8, 5], [14, 1.6]], voice: 'keys', lead: [[2, 77], [5, 80], [8, 79], [11, 77], [14, 72], [18, 75], [21, 77], [24, 80], [28, 84]],
    kick: { lo: 44, hi: 160, drop: 30, dec: 6.5 }, secs: [S('Intro', 8, 'mhp', .4, .3), S('Verse', 16, 'khcpbm', .55, .6), S('Hook', 8, 'khcpbml', 1, .8), S('Breakdown', 8, 'mwl', .6, .35), S('Hook', 16, 'khcpbml', 1, .85), S('Outro', 8, 'khcp', .4, .4)] }
];
for (const s of SONGS) {
  s.spb = Math.round(60 * SR / s.bpm); s.bars = s.secs.reduce((a, x) => a + x.bars, 0); s.beats = s.bars * 4; s.map = []; let at = 0;
  s.sections = []; for (const x of s.secs) { const has = c => x.layers.includes(c); for (let i = 0; i < x.bars; i++) s.map.push({ drums: has('k'), bass: has('b'), mel: has('m') || has('l') || has('w'), energy: x.energy, name: x.name }); const p = s.sections[s.sections.length - 1]; if (p && p.name === x.name) p.bars += x.bars; else s.sections.push({ name: x.name, at: at * 4, bars: x.bars, energy: x.energy }); at += x.bars; }
  s.sections.forEach(x => x.beats = x.bars * 4);
  const f = n => { const q = s.sections.find(x => n.includes(x.name)); return q ? q.at : 0; };
  s.outro = s.sections[s.sections.length - 1].at; s.groove = f(['Groove', 'Verse']); s.drop = f(['Drop', 'Hook']); s.brk = f(['Breakdown']);
  s.dur = s.beats * s.spb / SR;
  s.cues = [['Start', 0], [s.kind === 'hop' ? 'Verse' : 'Groove', s.groove], ['Break', s.brk], ['Drop', s.drop], ['Drop +8', (s.kind === 'hop' ? s.sections.filter(x => x.name === 'Hook').pop().at : s.drop) + 32], ['Outro', s.outro], ['Outro +4', s.outro + 16], ['Mid', Math.round(s.beats / 64) * 32]].map(([name, beat]) => ({ name, beat })).sort((a, b) => a.beat - b.beat);
}

function render(id, progress) {
  const s = SONGS.find(x => x.id === id), spb = s.spb, st = spb / 4, n = s.beats * spb, tail = SR, N = n + tail; seed = 7 + s.bpm;
  const dL = new Float32Array(N), dR = new Float32Array(N), mL = new Float32Array(N), mR = new Float32Array(N), bL = new Float32Array(N), bR = new Float32Array(N), sd = new Float32Array(N), nul = new Float32Array(N);
  const hop = s.kind === 'hop', say = p => progress && progress(p), at = (bar, x) => Math.round((bar * 16 + x) * st), kicks = [];
  const D = { k: kick(s.kick), c: hop ? snare() : clap(), h: noiseHit(.05, 85, 7500, .5), H: noiseHit(.3, 14, 6800, .4), s: shaker(), r: tone(1720, 2410, 60, .3), g: tone(610, 915, 26, .28), rd: noiseHit(.22, 20, 8200, .26) };
  const cache = {}, note = (k, f) => cache[k] || (cache[k] = f());
  const swing = hop ? .34 : .12, sw = x => x + (Math.floor(x) % 2 ? swing : 0);
  let bar = 0; const total = s.bars;
  for (const sec of s.secs) {
    const has = c => sec.layers.includes(c), outro = sec.name === 'Outro', intro = sec.name === 'Intro';
    for (let b = 0; b < sec.bars; b++, bar++) {
      const last = b === sec.bars - 1, ph = bar % 8, ci = hop ? bar % 4 : bar % 4, A = (v, x, g, p) => put(dL, dR, v, at(bar, sw(x)), g, p || 0);
      if (has('k')) for (const x of hop ? (bar % 2 ? [0, 7, 10] : [0, 3, 10]) : [0, 4, 8, 12]) { if (last && !outro && !intro && x > 11) continue; A(D.k, x, .92); kicks.push(at(bar, sw(x))); }
      if (has('c')) { if (sec.name === 'Build') { const dens = b < 4 ? 4 : b < 6 ? 2 : 1; for (let x = 0; x < 16; x += dens) if (!(last && x > 11)) A(D.c, x, .18 + .4 * (b * 16 + x) / (sec.bars * 16)); } else for (const x of [4, 12]) A(D.c, x, hop ? .75 : .6); }
      if (has('h')) { if (hop) for (let x = 0; x < 16; x += 2) A(D.h, x, x % 4 ? .8 : 1.15, .15); else for (const x of [2, 6, 10, 14]) A(D.H, x, .62, .1); }
      if (has('p')) {
        if (hop) { A(D.r, 6, .3, -.4); A(D.r, 13, .25, .4); }
        else { for (let x = 0; x < 16; x++) A(D.s, x, x % 4 === 2 ? .5 : .28 + (x % 2) * .08, -.25); for (const x of s.id === 'late' ? [3, 6, 11, 14] : s.id === 'static' ? [1, 7, 9, 15] : [3, 10, 13]) A(s.id === 'late' ? D.g : D.r, x, .34, .45); }
      }
      if (s.id === 'static' && has('l') && has('k')) for (let x = 0; x < 16; x += 2) A(D.rd, x, .5, -.1);
      if (has('k') && last && !outro && !intro) for (const x of [13, 14, 15]) A(D.c, x, .3 + (x - 13) * .1);
      if (has('b')) for (const [x, iv, len] of s.bass) { const m = s.roots[ci] + iv + (hop ? 0 : 0); put(bL, bR, note('b' + m + '_' + len, () => bassNote(m, len * st / SR * (hop ? 1 : 1), s.bs)), at(bar, sw(x)), hop ? 1.0 : .82, 0); }
      const open = sec.open + (sec.name === 'Build' ? .5 * b / sec.bars : 0);
      if (has('m')) { const oq = Math.round(open * 4) / 4; for (const [x, len] of s.comp) for (let i = 0; i < s.chords[ci].length; i++) { const m = s.chords[ci][i], pn = (i / (s.chords[ci].length - 1) - .5) * .9, L = len * st / SR + .06;
          const v = note('m' + m + '_' + len + '_' + oq, () => s.voice === 'keys' ? keys(m, L + .5) : saws(m, L, { cut: 500 + 1700 * oq, env: 2600 * oq, dec: 11, q: .8, a: .004, r: .05 })); const g = (s.voice === 'keys' ? .55 : .5) * (.75 + .35 * sec.open); put(mL, mR, v, at(bar, sw(x)), g, pn); put(sd, nul, v, at(bar, sw(x)), .32 * g, -1); } }
      if (has('w') && bar % 1 === 0) for (const m of s.chords[ci].slice(0, 4)) { const v = note('w' + m, () => saws(m, 16 * st / SR + .35, { cut: 900, env: 0, dec: 1, q: 1.1, a: .35, r: .5 })); put(mL, mR, v, at(bar, 0), .26 * (.6 + open * .5), m % 2 ? .5 : -.5); put(sd, nul, v, at(bar, 0), .16, -1); }
      if (has('l')) for (const [x, m] of s.lead) if (Math.floor(x / 16) === bar % 2) { const v = note('l' + m, () => hop ? pluck(m, .7, { cut: 700, env: 1800, dec: 9, q: .8, fall: 5 }) : pluck(m, .5, { cut: 800, env: 3600, dec: 13, q: .55, fall: 8 })), g = sec.name === 'Breakdown' ? .4 : .5, p = at(bar, sw(x % 16)); [[0, 1, .1], [3, .42, -.55], [6, .22, .55], [9, .1, -.4]].forEach(([d, k, pn]) => put(mL, mR, v, p + Math.round(d * st), g * k, pn)); put(sd, nul, v, p, .24 * g, -1); }
      if (has('r') && b === 0) { const len = sec.bars * 16 * st / SR, v = buf(len), l = lowpass(), h = highpass(400); for (let i = 0; i < v.length; i++) { const x = i / v.length; v[i] = h(l(rnd(), 500 + 7500 * x * x, .35)) * x * x * .34 * (x > .97 ? (1 - x) / .03 : 1); } put(mL, mR, v, at(bar, 0), 1, 0); }
      if (b === 0 && ['Drop', 'Groove', 'Hook'].includes(sec.name)) { const v = noiseHit(2.2, 2.2, 2500, .3); put(mL, mR, v, at(bar, 0), .8, .15); }
      if (bar % 8 === 0) say(.05 + .6 * bar / total);
    }
  }
  /* everything ducks a little under the kick, which is what makes it pump */
  const du = Math.round(.26 * SR), depth = hop ? .3 : .58, duck = new Float32Array(N).fill(1);
  for (const k of kicks) for (let i = 0; i < du && k + i < N; i++) { const v = 1 - depth * Math.pow(1 - i / du, 1.6) * Math.min(1, i / 90 + .2); if (v < duck[k + i]) duck[k + i] = v; }
  say(.72); reverb(sd, mL, mR, hop ? .5 : .6); say(.86);
  for (let i = 0; i < N; i++) { const g = duck[i]; dL[i] += bL[i] * g + mL[i] * g; dR[i] += bR[i] * g + mR[i] * g; }
  /* match loudness: every song's biggest section lands at the same level */
  const a = s.drop * spb, z = a + 32 * spb, g = Math.pow(10, (-15.2 - loud(dL, dR, a, z)) / 20);
  const L = new Int16Array(N), R = new Int16Array(N), sq = x => x > .7 ? .7 + .25 * Math.tanh((x - .7) / .25) : x < -.7 ? -.7 + .25 * Math.tanh((x + .7) / .25) : x;
  const fo = Math.round(.4 * SR);
  for (let i = 0; i < N; i++) { const e = i > N - fo ? (N - i) / fo : 1; L[i] = Math.round(sq(dL[i] * g) * e * 32700); R[i] = Math.round(sq(dR[i] * g) * e * 32700); }
  say(.95);
  return { id, L, R, n: N, end: n, bpm: 60 * SR / spb, spb, beats: s.beats, wave: wave(L, R) };
}
/* loudness the way broadcasters measure it, near enough: tilt the highs up, cut the sub, average */
function loud(L, R, a, z) {
  let sum = 0; const q = (() => { const mk = (b0, b1, b2, a1, a2) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; }; return () => { const s = mk(1.5308412300, -2.6509799952, 1.1690790799, -1.6636551133, .7125954281), h = mk(1, -2, 1, -1.9891696736, .9891990358); return x => h(s(x)); }; })();
  const fl = q(), fr = q(); for (let i = Math.max(0, a - 4000); i < z; i++) { const x = fl(L[i]), y = fr(R[i]); if (i >= a) sum += x * x + y * y; } return -.691 + 10 * Math.log10(sum / (z - a) + 1e-12);
}
/* picture of the song: low, mid and high loudness every 256 samples */
function wave(L, R) {
  const H = 256, n = Math.ceil(L.length / H), w = new Uint8Array(n * 3); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { let lo = 0, mi = 0, hi = 0; for (let j = i * H, e = Math.min(L.length, j + H); j < e; j++) { const x = (L[j] + R[j]) / 65536; a += .026 * (x - a); b += .3 * (x - b); const l = Math.abs(a), m = Math.abs(b - a), h = Math.abs(x - b); if (l > lo) lo = l; if (m > mi) mi = m; if (h > hi) hi = h; } w[i * 3] = Math.min(255, lo * 640); w[i * 3 + 1] = Math.min(255, mi * 520); w[i * 3 + 2] = Math.min(255, hi * 600); }
  return w;
}
G.DJ = Object.assign(G.DJ || {}, { SONGS, render, loud, wave, SR, WAVE_HOP: 256 });
})(globalThis);
