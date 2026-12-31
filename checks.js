/* Sound checks. Runs the real AI and the real engine faster than real time,
   records what comes out, and measures it. */
(function (G) {
'use strict';
G.DJ.runChecks = async function (tracks, report) {
  const { Engine, AutoDJ, SONGS, pid, XF, loud, song } = G.DJ, sr = 44100, res = []; const db = x => 20 * Math.log10(x + 1e-9);
  const out = (n, name, ok, note) => { const r = { n, name, ok, note }; res.push(r); report && report(r); };
  const breathe = () => new Promise(r => setTimeout(r, 0));

  /* play the whole set, skipping the middles of songs */
  async function play({ hook, maxMix = 9, force, tapPre } = {}) {
    const e = new Engine(sr), B = 1024, L = new Float32Array(B), R = new Float32Array(B), rec = [], low = [], pre = [[], []], marks = [];
    const host = { instant: true, send: c => c.forEach(x => e.cmd(x)), load: async (d, id) => { e.cmd({ c: 'load', d, t: tracks[id] }); } }, dj = new AutoDJ(host); dj.force = force || null;
    let lw = [0, 0], ln = 0; e.tap = { low: (d, p, m) => { lw[d] += p * m; if (d) { ln += m; if (ln >= 441) { low.push([lw[0] / ln, lw[1] / ln]); lw = [0, 0]; ln = 0; } } }, pre: tapPre ? (d, l, r, m) => { if (dj.phase === 'mixing' || dj.plan && dj.beatsLeft() < 1) pre[d].push(Float32Array.from(l.subarray(0, m))); else if (pre[d].length && pre[d][pre[d].length - 1] !== null) pre[d].push(null); } : null };
    await dj.start(); let k = 0, skipped = null;
    while (dj.on && k < sr * 900 / B) {
      e.process(L, R, B); rec.push(Float32Array.from(L), Float32Array.from(R)); const s = e.state(); for (const t of s.tags) marks.push({ t, k, clock: s.clock }); dj.tick(s); k++;
      const id = s.d[dj.live].id;
      if (dj.phase === 'playing' && dj.plan && skipped !== id && s.d[dj.live].beat > 40 && Math.abs(s.v[pid(dj.live, 'tempo')]) < 1e-6) { skipped = id; const D = s.d[dj.live]; e.cmd({ c: 'seek', d: dj.live, beat: dj.plan.exit - dj.plan.lead - 52, q: 4 }); }
      if (hook) hook(e, dj, s, k); if (dj.phase === 'last' && s.d[dj.live].beat > 48 && !hook) dj.on = false;
      if (dj.log.length > maxMix) break; if (k % 600 === 0) await breathe(); else await null;
    }
    const n = rec.length / 2 * B, oL = new Float32Array(n), oR = new Float32Array(n); for (let i = 0; i < rec.length; i += 2) { oL.set(rec[i], i / 2 * B); oR.set(rec[i + 1], i / 2 * B); }
    return { e, dj, L: oL, R: oR, low, pre, marks, starts: e.starts || [], B };
  }
  const a = await play({ tapPre: true }); await breathe(); const b = await play({ force: ['filter', 'drop', 'cut'] }); await breathe(); const c2 = await play({ force: ['long', 'filter', 'roll'] }); await breathe(); const all = [a, b, c2];

  /* 1. kicks line up. Take each song's own kick as a fingerprint, find it in what each deck
        really played (after key lock and speed changes), and compare the times. */
  {
    const Q = 8, dec = (x, n) => { const o = new Float32Array(Math.floor(n / Q)); let a = 0, b = 0; for (let i = 0; i < o.length * Q; i++) { a += .06 * (x[i] - a); b += .06 * (a - b); if (i % Q === Q - 1) o[i / Q | 0] = b; } return o; };
    const segs = l => { const o = [[]]; for (const x of l) if (x) o[o.length - 1].push(x); else o.push([]); return o.map(c => { const n = c.reduce((q, x) => q + x.length, 0), y = new Float32Array(n); let p = 0; for (const x of c) { y.set(x, p); p += x.length; } return y; }); };
    const find = (sig, id) => { const t = tracks[id], src = Float32Array.from(t.L.subarray(0, 4000), v => v / 32768), k = dec(src, 3200), K = k.length, s = dec(sig, sig.length), hit = []; let ke = 0; for (const v of k) ke += v * v; let best = 0, bi = 0; const lim = .82;
      for (let i = 0; i + K < s.length; i++) { let xy = 0, yy = 1e-6; for (let j = 0; j < K; j += 2) { xy += k[j] * s[i + j]; yy += s[i + j] ** 2; } const c = 2 * xy / Math.sqrt(2 * yy * ke) / 1; if (c > lim && c > best) { best = c; bi = i; } if (best && i > bi + 900) { hit.push(bi * Q); best = 0; } } return hit; };
    const A = segs(a.pre[0]), B = segs(a.pre[1]); let worst = 0, n = 0;
    a.dj.log.forEach((m, i) => { if (m.bars < 2 || !A[i] || !B[i]) return; const d0 = i % 2 ? m.to : m.from, d1 = i % 2 ? m.from : m.to, x = find(A[i], d0), y = find(B[i], d1); for (const t of x) { let d = 1e9; for (const u of y) d = Math.min(d, Math.abs(u - t)); if (d < sr * .12) { n++; worst = Math.max(worst, d / sr * 1000); } } });
    out(1, 'Kicks line up during a blend', n > 60 && worst < 10, `${n} pairs of kicks measured. Worst gap ${worst.toFixed(1)} ms.`);
  }
  /* 2. one bassline at a time */
  { let worst = 0; for (const p of all) { let run = 0; for (const [x, y] of p.low) { run = Math.min(x, y) > 10 ** (-34 / 10) ? run + 1 : Math.max(0, run - 1); worst = Math.max(worst, run); } } const ms = worst * 10; out(2, 'Only one bassline at a time', ms < 476, ms ? `Longest overlap ${ms} ms. One beat is about 480 ms.` : 'The two never overlapped.'); }
  /* 3. phrases */
  { let bad = 0, n = 0; for (const p of all) p.dj.log.forEach(m => { n++; if (m.exit % 32 || m.cue % 32) bad++; }); for (const p of all) for (const s of p.starts) { const f = Math.abs(s.other / 4 - Math.round(s.other / 4)) * 4; if (p.e.d && f > .02 && s.beat === 0) bad++; } out(3, 'Songs change on the 1 of a phrase', !bad && n > 8, `${n - bad} of ${n} changes landed on the 1.`); }
  /* 4. peak */
  { let pk = 0; for (const p of all) for (const x of [p.L, p.R]) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > pk) pk = v; } out(4, 'Never too loud', db(pk) <= -1, `Loudest peak ${db(pk).toFixed(1)} dB. The limit is -1.`); }
  /* 5. silence */
  { let worst = 0; for (const p of all) { let run = 0; const off = p.dj.log.some(m => m.type === 'roll') ? 480 : 0; for (let i = 4410; i + 441 < p.L.length; i += 441) { let s = 0; for (let j = 0; j < 441; j++) s += p.L[i + j] ** 2; run = db(Math.sqrt(s / 441)) < -52 ? run + 10 : 0; worst = Math.max(worst, run > off ? run - off : 0); } } out(5, 'No dead air', worst < 240, `Longest quiet gap ${worst} ms. Half a beat is about 240 ms. The one-beat stop before a drop is on purpose.`); }
  await breathe();
  /* 6. loudness either side of a mix, song against song at the same kind of moment */
  { let worst = 0; for (const p of all) p.dj.log.forEach(m => { const A = tracks[m.from], B = tracks[m.to], sa = song(m.from), sb = song(m.to), q = (t, at) => { const f = x => Float32Array.from(x.subarray(at * t.spb, (at + 32) * t.spb), v => v / 32768); const l = f(t.L), r = f(t.R); return loud(l, r, 0, l.length); }; worst = Math.max(worst, Math.abs(q(A, sa.groove) - q(B, sb.groove))); }); out(6, 'Loudness matches song to song', worst < 2, `Biggest difference ${worst.toFixed(1)} dB between main sections.`); }
  /* 7. a loop that never drifts */
  { const e = new Engine(sr), t = tracks.corner, spb = t.spb, n = 4 * spb; e.cmd({ c: 'load', d: 0, t }); e.cmd({ c: 'seek', d: 0, beat: 64 }); e.cmd({ c: 'play', d: 0 }); e.cmd({ c: 'loop', d: 0, beats: 4, at: 64 }); const L = new Float32Array(n), R = new Float32Array(n); let ref; for (let i = 0; i < 64; i++) { e.process(L, R, n); if (i === 3) ref = Float32Array.from(L); } let df = 0; for (let i = 0; i < n; i++) df = Math.max(df, Math.abs(ref[i] - L[i])); const off = Math.abs(e.d[0].pos - 64 * spb); out(7, 'A 4 beat loop holds for 64 rounds', off < 1 && df < .002, `Off by ${off.toFixed(0)} samples after 64 rounds.`); }
  await breathe();
  /* 8. clicks. A smooth tone makes any click stick out. */
  {
    const n = sr * 20, L = new Int16Array(n); for (let i = 0; i < n; i++) L[i] = Math.round(Math.sin(i * 2 * Math.PI * 180 / sr) * 14000); const spb = 22050, t = { id: 'corner', L, R: L, n, end: n, bpm: 120, spb, beats: 40 };
    const e = new Engine(sr), B = 128, l = new Float32Array(B), r = new Float32Array(B), acts = { 60: () => e.cmd({ c: 'grab', i: 3, v: 0 }), 200: () => e.cmd({ c: 'grab', i: 3, v: .5 }), 340: () => e.cmd({ c: 'grab', i: 5, v: 0 }), 480: () => e.cmd({ c: 'grab', i: 5, v: .8 }), 620: () => e.cmd({ c: 'grab', i: 4, v: .6 }), 700: () => e.cmd({ c: 'grab', i: 4, v: -.5 }), 800: () => e.cmd({ c: 'grab', i: 4, v: 0 }), 900: () => e.cmd({ c: 'loop', d: 0, beats: 1 }), 1500: () => e.cmd({ c: 'unloop', d: 0 }), 1650: () => e.cmd({ c: 'roll', d: 0, beats: .25 }), 1900: () => e.cmd({ c: 'unroll', d: 0 }), 2050: () => e.cmd({ c: 'beatjump', d: 0, n: 3.37 }), 2200: () => e.cmd({ c: 'grab', i: XF, v: 1 }), 2330: () => e.cmd({ c: 'grab', i: XF, v: -1 }) };
    e.cmd({ c: 'load', d: 0, t }); e.cmd({ c: 'play', d: 0 }); let h1 = 0, h2 = 0, base = 0, worst = 0, p1 = 0, p2 = 0, p3 = 0;
    for (let k = 0; k < 2500; k++) { if (acts[k]) acts[k](); e.process(l, r, B); for (let i = 0; i < B; i++) { const x = l[i], d = Math.abs(x - 3 * p1 + 3 * p2 - p3); p3 = p2; p2 = p1; p1 = x; if (k > 20 && k < 58) base = Math.max(base, d); if (k > 58) worst = Math.max(worst, d); } }
    out(8, 'No clicks', db(worst) < -46, `Sharpest edge ${db(worst).toFixed(0)} dB across 14 sudden moves. A real click is above -30.`);
  }
  /* 9. grab the crossfader mid-mix, hold it, let go */
  { let big = 0, prev = null, grabbed = 0, gave = 0, bad = 0; const c = await play({ maxMix: 1, hook: (e, dj, s, k) => { if (dj.phase === 'mixing' && !grabbed && s.v[XF] > -.6) { grabbed = k; e.cmd({ c: 'grab', i: XF, v: s.v[XF] }); e.cmd({ c: 'grab', i: XF, v: -.9 }); } if (grabbed && !gave && k === grabbed + 1500) { gave = k; e.cmd({ c: 'give' }); } if (gave && prev !== null) big = Math.max(big, Math.abs(s.v[XF] - prev)); prev = s.v[XF]; if (s.v.some(x => !isFinite(x))) bad++; if (gave && k > gave + 700) dj.on = false; } }); let gap = 0, run = 0; for (let i = 4410; i + 441 < c.L.length; i += 441) { let q = 0; for (let j = 0; j < 441; j++) q += c.L[i + j] ** 2; run = db(Math.sqrt(q / 441)) < -52 ? run + 10 : 0; gap = Math.max(gap, run); } const fin = c.marks.some(m => m.t === 'done'); out(9, 'You can take over mid-mix', grabbed && gave && fin && !bad && big < .08 && gap < 240, fin ? `Held it for 35 seconds, gave it back, and the mix still finished clean.` : 'The mix never finished.'); }
  return { res, a, b, c: c2 };
};
})(globalThis);
