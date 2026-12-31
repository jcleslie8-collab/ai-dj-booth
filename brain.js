/* The AI DJ. A set of rules, not a guess machine: it lines up every sensible mix,
   scores them, tests the best ones silently, plays the winner and says what it's doing.
   It only ever talks to the engine through commands, the same ones the screen uses. */
(function (G) {
'use strict';
const { pid, XF, RISER, SONGS } = G.DJ, LIB = {};
for (const s of SONGS) { LIB[s.id] = Object.assign(s, { demo: true, ph: 0, steady: true, keySure: true }); }
const song = id => LIB[id], bpmOf = s => Math.round(s.bpm);
/* energy = where the set starts, peaks and lands. len and bold set the sliders. early = don't wait for the outro */
const VIBES = {
  chill: { name: 'Chill', arc: [2, 5, 3], len: 32, bold: 0, early: 0 }, groove: { name: 'Groove', arc: [4, 8, 3], len: 16, bold: .15, early: 0 },
  party: { name: 'Party', arc: [5, 9, 6], len: 16, bold: .5, early: 1 }, peak: { name: 'Peak', arc: [7, 10, 8], len: 8, bold: .85, early: 1 }
};

/* smallest tempo gap, allowing for half and double speed */
function tempoGap(a, b) { return [1, .5, 2].map(f => ({ fold: f, pct: (a * f / b - 1) * 100 })).sort((x, y) => Math.abs(x.pct) - Math.abs(y.pct))[0]; }
function keyMatch(a, b) {
  const n = +a.slice(0, -1), m = +b.slice(0, -1), up = (m - n + 12) % 12, same = a.slice(-1) === b.slice(-1);
  if (up === 0) return { ok: 2, say: 'same key family' };
  if (same && (up === 1 || up === 11)) return { ok: 2, say: 'matching keys' };
  if (same && (up === 2 || up === 7)) return { ok: 1, say: 'keys that lift the energy' };
  return { ok: 0, say: 'keys that clash' };
}
const phraseAt = (s, b) => s.ph + Math.floor((b - s.ph) / 32 + 1e-6) * 32, onPhrase = (s, b) => Math.abs(((b - s.ph) % 32 + 32) % 32) < .01;

/* every way to get from A to B at one exit point */
function plans(A, B, a, b, exit, opt) {
  const gap = tempoGap(A.bpm, B.bpm), key = keyMatch(A.key, B.key), g = Math.abs(gap.pct), out = [], side = b ? 1 : -1, P = (d, n) => pid(d, n), last = opt.last || [], bold = opt.bold;
  const room = Math.floor((A.beats - exit) / 4), nums = `${bpmOf(A)} and ${bpmOf(B)} BPM`, both = A.steady && B.steady, locked = both && g <= 6, real = !A.demo || !B.demo;
  const again = t => last[last.length - 1] === t ? 1 : 0, recent = t => last.slice(-3).includes(t) ? 1 : 0;
  /* bars where both songs have something busy in the middle: voices, chords, melodies */
  const busy = (cue, bars, loopFrom) => { let n = 0; for (let i = 0; i < bars; i++) { let q = exit / 4 + i; if (loopFrom && q >= loopFrom + 4) q = loopFrom + (q - loopFrom) % 4; const x = A.map[Math.floor(q)], y = B.map[Math.floor(cue / 4) + i]; if (x && y && x.mel && y.mel) n++; } return n; };
  const ready = [{ at: -16, i: P(b, 'filt'), to: 0, dur: 2 }, { at: -15, i: P(b, 'hi'), to: .5, dur: 2 }], go = cue => [{ at: 0, op: 'sync', d: b, on: true, fold: gap.fold }, { at: 0, op: 'start', d: b, beat: cue, tag: 'in' }], end = L => ({ at: L, op: 'finish', a, b });
  const swap = (L, cue) => { const h = L / 2; return [...ready, { at: -16, i: P(b, 'low'), to: 0, dur: 2 }, { at: -15, i: P(b, 'mid'), to: .42, dur: 2 }, ...go(cue), { at: 0, i: XF, to: 0, dur: h }, { at: h - 8, i: P(a, 'mid'), to: .34, dur: 8 },
    { at: h, i: P(a, 'low'), to: 0, dur: .05 }, { at: h, i: P(b, 'low'), to: .5, dur: .05 }, { at: h, op: 'tag', tag: 'swap' }, { at: h, i: P(b, 'mid'), to: .5, dur: 4 }, { at: h, i: XF, to: side, dur: h }, { at: h + 2, i: P(a, 'mid'), to: .15, dur: h - 4 }, { at: h + h / 2, i: P(a, 'hi'), to: .18, dur: h / 2 - 1 }, end(L)]; };
  /* 32 bars. Trade the mids, then the bass, then the highs */
  const long = (L, cue) => [...ready, { at: -16, i: P(b, 'low'), to: 0, dur: 2 }, { at: -15, i: P(b, 'mid'), to: .2, dur: 2 }, ...go(cue), { at: 0, i: XF, to: 0, dur: 48 }, { at: 32, i: P(a, 'mid'), to: .2, dur: 32 }, { at: 32, i: P(b, 'mid'), to: .5, dur: 32 },
    { at: 64, i: P(a, 'low'), to: 0, dur: .05 }, { at: 64, i: P(b, 'low'), to: .5, dur: .05 }, { at: 64, op: 'tag', tag: 'swap' }, { at: 64, i: XF, to: side, dur: 64 }, { at: 92, i: P(a, 'hi'), to: .12, dur: 32 }, end(L)];
  const filt = (L, cue) => { const h = L / 2; return [{ at: -15, i: P(b, 'hi'), to: .5, dur: 2 }, { at: -15, i: P(b, 'mid'), to: .5, dur: 2 }, { at: -16, i: P(b, 'low'), to: .5, dur: 2 }, { at: -16, i: P(b, 'filt'), to: .47, dur: 2 }, ...go(cue), { at: 0, i: XF, to: 0, dur: h },
    { at: h, i: P(b, 'filt'), to: 0, dur: .1 }, { at: h, i: P(a, 'filt'), to: .4, dur: .1 }, { at: h, op: 'tag', tag: 'open' }, { at: h + 1, i: P(a, 'filt'), to: .84, dur: h - 3 }, { at: h, i: XF, to: side, dur: h }, end(L)]; };
  /* come in so the new song's main part lands just as the old one leaves */
  const cueFor = L => { const c = phraseAt(B, B.groove - L); return Math.max(B.ph, c); };
  const add = o => out.push(Object.assign({ exit, gap: gap.pct, lead: 0 }, o));
  if (both && g <= 8) for (const bars of [8, 16, 32]) {
    const L = bars * 4, cue = cueFor(L), c = busy(cue, bars); if (g > 6 && (bars > 8 || c)) continue; if (bars > room || cue + L > B.beats - 32 || c && !key.ok) continue;
    const base = -g / 3 - Math.abs(Math.log2(bars / opt.len)) * 1.6 + key.ok * .5 - bold * 1.5 - c * (real ? .22 : .1), why = `${nums}, ${c || key.ok ? key.say : 'and only the drums overlap'}.`;
    if (bars === 32) { if (c < 12 && key.ok) add({ type: 'long', name: 'Long blend', bars, cue, score: 9 + base - again('long') * .8, ev: long(L, cue), why }); }
    else { add({ type: 'swap', name: bars < 16 ? 'Quick bass swap' : 'Bass swap', bars, cue, score: 9 + base - again('swap') * .9, ev: swap(L, cue), why }); add({ type: 'filter', name: bars < 16 ? 'Quick filter fade' : 'Filter fade', bars, cue, score: 8.4 + base + bold * .8 - again('filter') * 2, ev: filt(L, cue), why }); }
  }
  if (locked && exit >= A.outro - .01 && room < opt.len && room >= 4) {
    const bars = Math.max(8, Math.min(16, Math.floor(room / 4) * 4 + 8)), from = exit / 4 + Math.floor(room / 4) * 4 - 4, cue = cueFor(bars * 4), c = busy(cue, bars, from);
    if ((!c || key.ok) && cue + bars * 4 < B.beats - 32) add({ type: 'loop', name: 'Loop out', bars, cue, score: 9.4 - g / 3 - bold - c * (real ? .22 : .1) - (A.map[from] && A.map[from].drums ? 0 : 2.5), ev: swap(bars * 4, cue).concat({ at: from * 4 - exit, op: 'loop', d: a, beat: from * 4, beats: 16, tag: 'loop' }), why: `The ending is only ${room} bars, so it loops 4 of them to make room.` });
  }
  const flat = [{ at: -8, i: P(b, 'low'), to: .5, dur: 1 }, { at: -8, i: P(b, 'mid'), to: .5, dur: 1 }, { at: -8, i: P(b, 'hi'), to: .5, dur: 1 }, { at: -8, i: P(b, 'filt'), to: 0, dur: 1 }], slam = { at: 0, i: XF, to: side, dur: 0 };
  const spots = [['groove', B.groove]]; if (B.drop !== B.groove) spots.push(['drop', B.drop]);
  for (const [w, cue] of spots) {
    const wd = w === 'drop' ? 'big part' : B.kind === 'hop' ? 'verse' : 'main groove', far = Math.abs(A.bpm - B.bpm) > 10, up = w === 'drop' ? bold * 2 - 1 : 0;
    const need = !locked ? 4 : 0, wy = !A.steady || !B.steady ? `${!A.steady ? A.title : B.title} speeds up and slows down, so I won’t overlap them.` : g > 6 ? `${nums} is too far apart to blend.` : key.ok ? 'A quick reset instead of a blend.' : 'The keys clash, so they never play together.';
    add({ type: 'echo', name: 'Echo out', bars: 1, cue, score: 5.2 + need + (key.ok ? 0 : .6) + bold * .8 - again('echo') * 3 + up, why: wy, lead: 2,
      ev: [...flat, { at: -3, op: 'ebpm', d: a, bpm: far ? B.bpm : 0, beats: 1 }, { at: -2, i: P(a, 'echo'), to: .85, dur: .25, tag: 'echo' }, { at: 0, op: 'lead', d: b, free: true }, slam, { at: 4, op: 'start', d: b, beat: cue, tag: 'in' }, { at: .3, op: 'stop', d: a }, { at: 6, i: P(a, 'echo'), to: 0, dur: 2 }, end(8)] });
    add({ type: 'cut', name: w === 'drop' ? 'Cut to the drop' : 'Clean cut', bars: 0, cue, score: 4.4 + need * .85 + bold * 3.4 - again('cut') * 3 + up, why: `One stops, the other hits its ${wd} on the very next beat.`,
      ev: [...flat, { at: 0, op: 'lead', d: b, free: true }, slam, { at: 0, op: 'start', d: b, beat: cue, tag: 'in' }, { at: .15, op: 'stop', d: a }, end(4)] });
  }
  /* a build that ends in one beat of silence, then the new song's drop */
  if (A.steady && B.sections.length > 1) add({ type: 'roll', name: 'Roll into the drop', bars: 4, cue: B.drop, lead: 16, score: 4.1 + need2(locked) + bold * 4 - recent('roll') * 5, why: 'The old song stutters faster and faster, then the new one drops.',
    ev: [...flat.map(e => Object.assign({}, e, { at: e.at - 12 })), { at: -16, i: RISER, to: .85, dur: 14.8, tag: 'build' }, { at: -16, i: P(a, 'filt'), to: .58, dur: 15 }, { at: -8, op: 'roll', d: a, beats: 1 }, { at: -4, op: 'roll', d: a, beats: .5 }, { at: -2, op: 'roll', d: a, beats: .25 },
      { at: -1, op: 'lead', d: a, free: true }, { at: -1, op: 'stop', d: a }, { at: -1, i: RISER, to: 0, dur: .1 }, { at: 0, op: 'lead', d: b, free: true }, slam, { at: 0, op: 'start', d: b, beat: B.drop, tag: 'in' }, end(4)] });
  /* A builds up, but B's drop lands instead. Only where A really has a drop coming */
  const dropHere = A.sections.find(x => x.name === 'Drop' && x.at === exit && x.at >= 32);
  if (locked && dropHere && B.drop - 32 >= 0) add({ type: 'drop', name: 'Drop swap', bars: 8, cue: B.drop - 32, lead: 32, land: B.drop, score: 5 + bold * 5 - g / 3 + (B.energy >= A.energy ? .8 : -1) - recent('drop') * 7, why: `${A.title} builds up, but ${B.title} drops instead.`,
    ev: [...flat.map(e => Object.assign({}, e, { at: e.at - 28 })), { at: -32, op: 'sync', d: b, on: true, fold: gap.fold }, { at: -32, op: 'start', d: b, beat: B.drop - 32, tag: 'under' }, slam, { at: 0, op: 'lead', d: b }, { at: 0, op: 'tag', tag: 'in' }, { at: .15, op: 'stop', d: a }, end(4)] });
  return out;
}
const need2 = locked => locked ? 0 : 2.6;
const isBlend = p => ['swap', 'long', 'filter', 'loop', 'drop'].includes(p.type);

/* ---- song order: warm up, build, peak, cool down. Keeps the 150 best partial orders as it goes ---- */
const arcAt = (v, x) => { const [a, p, z] = VIBES[v].arc, k = .68; return x < k ? a + (p - a) * x / k : p + (z - p) * (x - k) / (1 - k); };
function order(ids, vibe = 'groove', from) {
  let beam = [{ o: [], c: 0, p: from ? song(from) : null }]; const n = ids.length;
  for (let i = 0; i < n; i++) { const nx = []; for (const b of beam) for (const id of ids) { if (b.o.includes(id)) continue; const s = song(id); let c = Math.abs(s.energy - arcAt(vibe, n < 2 ? .5 : i / (n - 1))) * 1.2; if (b.p) c += (b.p.steady && s.steady ? Math.min(7, Math.abs(tempoGap(b.p.bpm, s.bpm).pct) / 2.5) : 4) + (2 - keyMatch(b.p.key, s.key).ok) + Math.max(0, Math.abs(s.energy - b.p.energy) - 3) * .5; nx.push({ o: b.o.concat(id), c: b.c + c, p: s }); } nx.sort((x, y) => x.c - y.c); beam = nx.slice(0, 150); }
  return beam[0].o;
}

/* ---- the silent test. Renders a planned mix and looks for problems ---- */
const REASON = { beats: 'the beats didn’t line up', bass: 'both basslines were playing', gap: 'it left a gap', hole: 'the energy dropped out', busy: 'both songs were too busy at once', loud: 'it got too loud' };
function audition(tA, tB, A, B, p, a) {
  const { Engine } = G.DJ, sr = 44100, e = new Engine(sr), b = 1 - a, pre = 32, L = new Float32Array(1024), R = new Float32Array(1024), T0 = pre; e.cmd({ c: 'load', d: a, t: tA }); e.cmd({ c: 'load', d: b, t: tB });
  e.ai[XF] = e.cur[XF] = a ? 1 : -1; e.lead = a; const from = Math.max(0, p.exit - pre), skip = pre - (p.exit - from); e.clock = skip; e.d[a].pos = e.d[a].at(from); e.d[a].play = true; e.d[a].amp = 1; e.cmd({ c: 'plan', ev: p.ev.map(x => Object.assign({}, x, { at: Math.max(skip + .01, T0 + x.at) })) });
  const low = [[], []], mid = [[], []], env = [[], []], rms = []; let ac = [0, 0, 0, 0], n = 0, lpA = [0, 0], prevE = [0, 0], red = 1, done = 0; const W = 441;
  e.tap = { low: (d, q, m, z) => { ac[d] += q * m; ac[2 + d] += z * m; if (d) { n += m; if (n >= W) { for (const j of [0, 1]) { low[j].push(ac[j] / n); mid[j].push(ac[2 + j] / n); } ac = [0, 0, 0, 0]; n = 0; } } }, pre: (d, l, r, m) => { let s = 0, y = lpA[d]; for (let i = 0; i < m; i++) { y += .03 * (l[i] + r[i] - y); s += y * y; } lpA[d] = y; const v = Math.log(1e-5 + s / m); env[d].push([Math.max(0, v - prevE[d]), m]); prevE[d] = v; } };
  const total = (pre - skip + Math.max(8, (p.type === 'drop' || p.type === 'roll' ? 0 : p.bars) * 4) + 24) * tA.spb; let sq = 0, sn = 0, big = 0;
  while (done < total) { e.process(L, R, 1024); done += 1024; for (let i = 0; i < 1024; i++) { sq += L[i] * L[i] + R[i] * R[i]; if (++sn === W) { rms.push(10 * Math.log10(sq / sn / 2 + 1e-9)); sq = 0; sn = 0; } } if (e.red < .45) big++; e.red = 1; }
  const f = tA.spb / W, i0 = Math.round((T0 - skip) * f), i1 = Math.min(rms.length, i0 + Math.round(p.bars * 4 * f)), mean = (x, s, z) => { let q = 0, c = 0; for (let i = Math.max(0, s); i < Math.min(x.length, z); i++) { q += 10 ** (x[i] / 10); c++; } return 10 * Math.log10(q / (c || 1) + 1e-9); }, fails = [];
  const base = mean(rms, 0, i0); let run = 0, gap = 0; for (let i = i0 - Math.round(2 * f); i < Math.min(rms.length, i1 + 8 * f); i++) { run = rms[i] < Math.max(-54, base - 34) ? run + 1 : 0; gap = Math.max(gap, run); } if (gap > f * (p.type === 'roll' ? 1.35 : p.type === 'echo' ? 1.6 : .8)) fails.push('gap');
  if (isBlend(p) && p.type !== 'drop') {
    const w = Math.round(8 * f), after = mean(rms, i1, i1 + Math.round(16 * f)), ref = Math.min(base, after); let worst = 0; for (let i = i0; i + w <= i1; i += w >> 1) worst = Math.max(worst, ref - mean(rms, i, i + w)); if (worst > 7) fails.push('hole');
    let r2 = 0, m2 = 0, bs = 0; for (let i = i0; i < i1; i++) { r2 = Math.min(low[0][i], low[1][i]) > 10 ** -3.3 ? r2 + 1 : Math.max(0, r2 - 2); m2 = Math.max(m2, r2); const x = Math.min(mid[0][i], mid[1][i]); if (x > 10 ** -2.75) bs++; } if (m2 > f * 1.3) fails.push('bass');
    const ka = A.map.slice(p.exit / 4, p.exit / 4 + p.bars), kb = B.map.slice(p.cue / 4, p.cue / 4 + p.bars), both = ka.filter((x, i) => x.mel && kb[i] && kb[i].mel).length; if (both > 4 && bs / f / 4 > (keyMatch(A.key, B.key).ok > 1 ? 7 : 3)) fails.push('busy');
  }
  if (isBlend(p)) {   // compare when the hits land in each song
    const H = [[], []], hop = 220; for (const d of [0, 1]) { let acc = 0, c = 0; for (const [v, m] of env[d]) { acc += v; c += m; while (c >= hop) { H[d].push(acc); acc = 0; c -= hop; } } } const s0 = Math.round((T0 - skip - (p.type === 'drop' ? 32 : 0)) * tA.spb / hop), s1 = Math.round((T0 - skip + (p.type === 'drop' ? 0 : p.bars * 4)) * tA.spb / hop); let bestL = 0, bv = -1, sum = 0, c0 = 0; const cr = lag => { let s = 0; for (let i = s0 + 60; i < s1 - 60; i++) s += H[0][i] * (H[1][i + lag] || 0); return s; };
    for (const x of H) { let q = 0; for (let i = s0; i < s1; i++) q += x[i] || 0; q /= s1 - s0; for (let i = 0; i < x.length; i++) x[i] -= q; }
    const M = Math.round(tA.spb / hop / 2) + 2, raw = []; for (let l = -M - 1; l <= M + 1; l++) raw.push(cr(l)); for (let l = -M; l <= M; l++) { const i = l + M + 1, v = raw[i] + .6 * (raw[i - 1] + raw[i + 1]); if (Math.abs(l) <= 4 && v > c0) c0 = v; if (v > bv) { bv = v; bestL = l; } } if (Math.abs(bestL) > 5 && bv > 0 && c0 < bv * (Math.abs(bestL) > M / 2 ? .45 : .62)) fails.push('beats');
  }
  if (big > 12) fails.push('loud'); return fails;
}
/* try the best plan, and when it fails, use the reason to choose the next one */
function pickClean(list, start, test) {
  const tries = [], bad = new Set(); let k = start, ban = () => false; const bans = [];
  for (let n = 0; n < 5 && k >= 0; n++) {
    const p = list[k], f = test(p); bad.add(k); if (!f.length) return { k, tries }; tries.push({ name: p.name, why: REASON[f[0]] });
    if (f.includes('beats')) bans.push(isBlend); if (f.includes('busy')) bans.push(q => isBlend(q) && q.type !== 'drop' && q.bars >= p.bars); bans.push(q => q.type === p.type && q.exit === p.exit && q.bars >= p.bars); k = list.findIndex((q, i) => !bad.has(i) && !bans.some(x => x(q)));
  }
  const s = list.findIndex(q => q.type === 'echo'); return { k: s < 0 ? start : s, tries };
}

class AutoDJ {
  constructor(host) { Object.assign(this, { host, vibe: 'groove', queue: order(SONGS.map(s => s.id)), played: [], live: 0, on: false, phase: 'off', plan: null, list: [], pick: 0, exit: null, last: [], opt: { len: 16, bold: .15 }, s: null, line: '', sub: '', log: [], loading: null, jumps: -1, manual: false, gen: 0, force: null }); }
  send(...c) { this.host.send(c); }
  say(line, sub = '') { this.line = line; this.sub = sub; }
  now() { return song(this.s && this.s.d[this.live].id) || null; }
  next() { return this.queue[0] ? song(this.queue[0]) : null; }

  async start() {
    if (!this.queue.length) { this.say('No songs in line', 'Add some songs first.'); return; }
    this.on = true; this.phase = 'starting'; this.live = 0; this.plan = null; this.last = []; this.played = []; const id = this.queue.shift(); this.say(`Loading ${song(id).title}`);
    try { await this.host.load(0, id); } catch (e) { this.on = false; this.phase = 'off'; this.say(`I couldn’t load ${song(id).title}`, 'Remove it and try again.'); return; } if (!this.on) return;
    this.played.push(id); this.send({ c: 'plan', ev: [] }, { c: 'ai', i: XF, v: -1 }, { c: 'lead', d: 0 }, { c: 'play', d: 0 }); this.phase = 'playing'; this.say(`Playing ${song(id).title}`); this.cueNext();
  }
  /* put the next song on the free deck */
  async cueNext() {
    const id = this.queue[0], d = 1 - this.live; if (!id) { this.phase = 'last'; this.plan = null; this.say(`Last song: ${song(this.played[this.played.length - 1]).title}`, 'Nothing left in line. Add more to keep going.'); return; }
    this.loading = id; try { await this.host.load(d, id); } catch (e) { if (this.loading === id) { this.queue = this.queue.filter(x => x !== id); this.loading = null; if (this.on) this.cueNext(); } return; }
    if (this.loading !== id || !this.on) return; this.loading = null; this.exit = null; this.pick = -1; this.replan = true;
  }
  /* called about 40 times a second with a fresh look at the engine */
  tick(s) {
    this.s = s; if (!this.on) return;
    for (const t of s.tags) this.hear(t);
    const D = s.d[this.live], A = this.now(); if (!A) return;
    if (this.phase === 'last' && (D.ended || !D.play && D.beat >= A.beats - 1)) { this.phase = 'done'; this.on = false; this.say('That’s the set', 'Press Start to run it again.'); this.queue = this.played.slice(); return; }
    if (this.phase !== 'playing' || this.loading || !this.queue.length || s.d[1 - this.live].id !== this.queue[0]) return;
    if (this.replan || D.jumps !== this.jumps || !this.plan) this.makePlan();
    if (!D.play) { this.say('Paused', `Press Play on deck ${this.live ? 'B' : 'A'} and I’ll carry on.`); return; }
    const left = this.beatsLeft(); if (this.plan && left !== null) { const p = this.plan, bars = Math.max(0, Math.ceil(left / 4)); this.say(D.loop ? `Holding for you. ${p.name} when you exit the loop` : `${p.name} into ${this.next().title} in ${bars} bar${bars === 1 ? '' : 's'}`, `${p.why}${this.note ? ' ' + this.note : ''}`); }
  }
  /* beats until something happens */
  beatsLeft() { return this.plan && this.s ? this.plan.t0 - this.plan.lead - this.s.clock : null; }
  /* phrase starts worth leaving at, and how good each one is */
  exits(A, cur) {
    const o = new Map(), put = (b, s) => { if (b > cur + 2.5 && b <= A.beats - 4 && !(o.get(b) > s)) o.set(b, s); }, v = VIBES[this.vibe]; put(A.outro, v.early ? -.6 : 0); put(A.outro - 32, -1); put(phraseAt(A, A.beats - 32), -.8);
    if (v.early) for (const x of A.sections) if (x.name === 'Drop' && x.at + x.beats >= 96) put(phraseAt(A, x.at + x.beats), 0);
    if (this.opt.bold > .25 || this.force) for (const x of A.sections) if (x.name === 'Drop' && x.at >= 64 && onPhrase(A, x.at)) put(x.at, v.early ? -.2 : -.6);
    if (!o.size) { const e = phraseAt(A, cur + 34); put(Math.min(e, Math.floor(A.beats / 4) * 4 - 8), 0); } if (!o.size) put(Math.ceil((cur + 4) / 4) * 4, 0); return [...o];
  }
  makePlan() {
    const s = this.s, a = this.live, b = 1 - a, D = s.d[a], A = this.now(), B = this.next(); this.replan = false; this.jumps = D.jumps;
    if (D.loop) { this.send({ c: 'plan', ev: [] }); if (this.plan) this.plan.t0 = s.clock + 1e6; return; }
    const cur = D.beat; if (A.beats - cur < 3) return; if (this.exit !== null && this.exit < cur + 2.5) this.exit = null;
    const opt = Object.assign({ last: this.last }, this.opt), was = this.pick >= 0 && this.plan ? this.plan : null, all = [];
    for (const [E, sc] of this.exit !== null ? [[this.exit, 0]] : this.exits(A, cur)) for (const p of plans(A, B, a, b, E, opt)) if (E - p.lead > cur + .6) { p.score += p.type === 'drop' ? 0 : sc; all.push(p); }
    let list = all.sort((x, y) => y.score - x.score); if (this.force) { const f = list.filter(p => p.type === this.force[this.log.length]); if (f.length) list = f.concat(list.filter(p => !f.includes(p))); } if (!list.length) return;
    this.list = list; let k = was ? list.findIndex(p => p.name === was.name && p.exit === was.exit) : 0; if (k < 0) k = 0; this.use(k); this.note = '';
    if (this.host.test) { const g = ++this.gen; this.testing = true; this.host.test(this.queue[0], this.played[this.played.length - 1], list, k, a).then(r => { if (g !== this.gen) return; this.testing = false; if (!r || !this.on || this.phase !== 'playing' || !this.plan || this.beatsLeft() < 1.5) return; if (r.k !== k && list[r.k].exit - list[r.k].lead > this.s.d[a].beat + 1) this.use(r.k); this.note = r.tries.length ? `I skipped a ${r.tries[0].name.toLowerCase()} because ${r.tries[0].why}.` : 'Tested silently first. No problems.'; this.tried = r.tries; }).catch(() => { this.testing = false; }); }
  }
  use(k) {
    const s = this.s, b = 1 - this.live, cur = s.d[this.live].beat, p = this.plan = this.list[k]; this.pick = k; p.t0 = s.clock + (p.exit - cur);
    this.send({ c: 'setcue', d: b, beat: p.cue }, { c: 'plan', ev: p.ev.map(e => Object.assign({}, e, { at: Math.max(s.clock + .01 + (e.at + 80) * .001, p.t0 + e.at) })) });
  }
  hear(t) {
    const A = this.now(), B = this.next(), p = this.plan;
    if (t === 'echo') { this.phase = 'mixing'; this.say(`Echo on ${A.title}`, 'Its last hit will ring out over the gap.'); }
    if (t === 'build') { this.phase = 'mixing'; this.say('Building up', `${A.title} stutters, then ${B.title} drops.`); }
    if (t === 'under') { this.phase = 'mixing'; this.say(`${B.title} is running silently underneath`, `It takes over right when ${A.title} should drop.`); }
    if (t === 'in' && B) { this.phase = 'mixing'; this.log.push({ type: p.type, name: p.name, bars: p.bars, from: A.id, to: B.id, exit: p.exit, cue: p.land || p.cue, clock: this.s.clock });
      const long = isBlend(p) && p.type !== 'drop'; this.say(long ? `Bringing in ${B.title}` : `${B.title} is in`, long ? p.type === 'filter' ? 'Thin at first, with its bass filtered out.' : 'Its bass stays off for now, so the two don’t fight.' : `${p.name} done.`); }
    if (t === 'swap') this.say('Bass swap. One out, one in', `${A.title} fades from here.`);
    if (t === 'open') this.say('Filters trade places', `${B.title} opens up. ${A.title} thins out.`);
    if (t === 'loop') this.say(`Looping 4 bars of ${A.title}`, 'This buys time to finish the mix.');
    if (t === 'waiting') this.say('You’re holding the old song up', 'Slide the crossfader over when you’re ready, or give it back.');
    if (t === 'done') { this.last.push(p.type); this.live = 1 - this.live; const id = this.queue.shift(); this.played.push(id); this.plan = null; this.exit = null; this.pick = -1; this.gen++; this.phase = 'playing'; const o = song(id), e = Math.abs(this.s.v[pid(this.live, 'tempo')]) > .05; this.say(`${o.title} is on its own`, e ? `Easing it back to its real speed, ${bpmOf(o)} BPM.` : ''); this.jumps = -1; if (this.host.instant) this.cueNext(); else setTimeout(() => this.on && this.cueNext(), 3000); }
  }
  /* ---- buttons ---- */
  mixNow() { if (this.phase !== 'playing' || !this.plan) return; const c = this.s.d[this.live].beat, A = this.now(); let E = phraseAt(A, c + 6 + 31.99); if (E >= A.beats - 4) E = Math.ceil((c + 4) / 4) * 4; if (E >= A.beats) return; this.exit = E; this.pick = -1; this.replan = true; if (this.s.d[this.live].loop) this.send({ c: 'unloop', d: this.live }); }
  another() { if (this.phase !== 'playing' || !this.list.length) return; const c = this.plan, cur = this.s.d[this.live].beat; this.seen = this.seen && this.seenFor === this.queue[0] ? this.seen : new Set(); this.seenFor = this.queue[0]; this.seen.add(c.name); const ok = p => p.exit - p.lead > cur + 1.5; let k = this.list.findIndex(p => ok(p) && !this.seen.has(p.name)); if (k < 0) { this.seen = new Set([c.name]); k = this.list.findIndex(p => ok(p) && p.name !== c.name); } if (k >= 0) { this.gen++; this.use(k); this.note = 'Your pick, so I didn’t test it.'; } }
  /* jump near the next mix, keeping the beat */
  skip() { if (this.phase !== 'playing' || !this.plan) return; const c = this.s.d[this.live].beat, t = this.plan.exit - this.plan.lead - 20; if (t > c + 4) { this.exit = this.plan.exit; this.send({ c: 'seek', d: this.live, beat: t, q: 4 }); } }
  setOpt(o) { Object.assign(this.opt, o); if (this.phase === 'playing' && this.plan && this.beatsLeft() > 17) { this.pick = -1; this.exit = null; this.replan = true; } }
  setVibe(v) { this.vibe = v; if (!this.manual) this.sort(); this.setOpt({ len: VIBES[v].len, bold: VIBES[v].bold }); }
  /* the next song is already on a deck, so only re-cue when it changed */
  changed(top) { if (this.phase === 'last' && this.queue.length) { this.phase = 'playing'; this.jumps = -1; this.plan = null; this.cueNext(); return; } if (this.on && this.queue[0] !== top) { this.plan = null; this.gen++; this.send({ c: 'plan', ev: [] }); this.cueNext(); } }
  sort(hold) { const top = this.queue[0], keep = this.phase === 'mixing' || hold && this.queue.length ? 1 : 0, head = this.queue.slice(0, keep), from = keep ? head[0] : this.on ? this.played[this.played.length - 1] : null; this.manual = false; this.queue = head.concat(order(this.queue.slice(keep), this.vibe, from)); this.changed(top); }
  setQueue(ids) { const top = this.queue[0]; if (this.phase === 'mixing' && ids[0] !== top) return; this.manual = true; this.queue = ids; this.changed(top); }
  playNext(id) { this.setQueue([id].concat(this.queue.filter(x => x !== id))); }
  add(ids) { const top = this.queue[0], hold = this.on && !!top && !song(top).demo; this.queue = this.queue.concat(ids.filter(x => !this.queue.includes(x))); if (!this.manual) this.sort(hold); else this.changed(top); }
  drop(id) { if (this.phase === 'mixing' && this.queue[0] === id) return; const top = this.queue[0]; this.queue = this.queue.filter(x => x !== id); this.changed(top); }
}
Object.assign(G.DJ, { LIB, VIBES, AutoDJ, plans, order, tempoGap, keyMatch, song, audition, pickClean, isBlend });
})(globalThis);
