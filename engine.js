/* The sound engine. Plain JS, no libraries. The same code runs in the browser's
   audio thread, in the sound checks and in tests.
   Every control has two layers: what the AI wants (ai) and what you set (usr).
   own[] says who is in charge of each one. */
(function (G) {
'use strict';
const NAMES = ['gain', 'hi', 'mid', 'low', 'filt', 'vol', 'echo', 'tempo', 'rev', 'flg'];
const ST = 10, XF = 20, MASTER = 21, RISER = 22, NP = 23, isTempo = i => i < XF && i % ST === 7;
const DEF = [.5, .5, .5, .5, 0, .8, 0, 0, 0, 0, .5, .5, .5, .5, 0, .8, 0, 0, 0, 0, -1, .8, 0];
const pid = (d, n) => d * ST + NAMES.indexOf(n);
const BLK = 128, FADE = 240, H = 1024;
const WIN = new Float32Array(H);
for (let i = 0; i < H; i++) WIN[i] = .5 - .5 * Math.cos(Math.PI * i / H);
const eqGain = v => v < .5 ? (v * 2) * (v * 2) : 1 + (v - .5) * 2;          // 0 = fully killed, .5 = untouched, 1 = +6 dB
const volGain = v => (v / .8) * (v / .8);
const trim = v => Math.pow(10, (v - .5) * 24 / 20);

/* second-order filter with stereo state */
class Bq {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.s = new Float64Array(4); }
  set(type, f, q, sr) {
    const w = 2 * Math.PI * Math.min(f, sr * .47) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === 'lp') { this.b1 = (1 - c) / a0; this.b0 = this.b2 = this.b1 / 2; }
    else if (type === 'hp') { this.b1 = -(1 + c) / a0; this.b0 = this.b2 = -this.b1 / 2; }
    else { this.b0 = (1 - al) / a0; this.b1 = -2 * c / a0; this.b2 = 1; }  // allpass
    this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0; return this;
  }
  run(x, ch) {
    const s = this.s, k = ch * 2, y = this.b0 * x + s[k];
    s[k] = this.b1 * x - this.a1 * y + s[k + 1]; s[k + 1] = this.b2 * x - this.a2 * y; return y;
  }
}

/* a filter that can be swept fast without clicking, for the big Filter knob */
class Svf {
  constructor() { this.z = new Float64Array(4); this.hp = false; }
  set(type, f, q, sr) { const g = Math.tan(Math.PI * Math.min(f, sr * .45) / sr), k = 1 / q; this.hp = type === 'hp'; this.k = k; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; return this; }
  run(x, ch) { const z = this.z, i = ch * 2, v3 = x - z[i + 1], v1 = this.a1 * z[i] + this.a2 * v3, v2 = z[i + 1] + this.a2 * z[i] + this.a3 * v3; z[i] = 2 * v1 - z[i]; z[i + 1] = 2 * v2 - z[i + 1]; return this.hp ? x - this.k * v1 - v2 : v2; }
  band(x, ch) { const z = this.z, i = ch * 2, v3 = x - z[i + 1], v1 = this.a1 * z[i] + this.a2 * v3, v2 = z[i + 1] + this.a2 * z[i] + this.a3 * v3; z[i] = 2 * v1 - z[i]; z[i + 1] = 2 * v2 - z[i + 1]; return v1 * this.k; }
}

class Deck {
  constructor(sr) {
    this.sr = sr; this.t = null; this.pos = 0; this.play = false; this.amp = 0; this.rate = 1; this.key = true;
    this.sync = false; this.fold = 1; this.loop = null; this.ghost = -1; this.jumps = 0; this.ended = false; this.safety = false;
    this.cue = 0; this.old = null; this.fresh = 0; this.bk = 1; this.brk = 0; this.fl = [new Float32Array(1024), new Float32Array(1024)]; this.fw = 0; this.fp = 0; this.st = null; this.preL = new Float32Array(BLK); this.preR = new Float32Array(BLK);
    const F1 = 210, F2 = 2600, Q = Math.SQRT1_2, b = (t, f) => new Bq().set(t, f, Q, sr);
    this.f = { l1: b('lp', F1), l2: b('lp', F1), r1: b('hp', F1), r2: b('hp', F1), m1: b('lp', F2), m2: b('lp', F2), h1: b('hp', F2), h2: b('hp', F2), ap: b('ap', F2) };
    this.hp = [new Svf(), new Svf()]; this.lp = [new Svf(), new Svf()]; this.filtLast = 9;
    this.g = { lo: 1, mi: 1, hi: 1, out: 0, wet: 0, send: 0, fb: 0 };
    this.eN = Math.ceil(sr * 4); this.eL = new Float32Array(this.eN); this.eR = new Float32Array(this.eN); this.eW = 0; this.eD = sr / 2;
    this.eBeats = 1; this.eBpm = 0; this.eh = new Bq().set('hp', 230, .7, sr); this.el = new Bq().set('lp', 5200, .7, sr);
    this.peak = 0; this.lowPow = 0;
  }
  get spb() { return this.t.spb; }
  beat() { return this.t ? (this.pos - this.t.off) / this.t.spb : 0; }
  at(b) { return b * this.t.spb + this.t.off; }
  load(t) { this.t = t; if (t && !t.off) t.off = 0; this.bk = 1; this.brk = 0; this.pos = 0; this.cue = 0; this.play = false; this.amp = 0; this.loop = null; this.ghost = -1; this.st = null; this.old = null; this.ended = false; this.safety = false; this.sync = false; this.jumps++; }
  /* move the playhead without a click: the old spot fades out while the new one fades in */
  jump(p) {
    if (this.play || this.amp > 0) { this.old = { pos: Math.round(this.pos), k: 0 }; this.fresh = 0; }
    this.pos = Math.max(0, Math.min(p, this.t.n - 1)); this.st = null; this.ended = false;
  }
  rd(b, i) {
    const lp = this.loop;
    if (lp && i < lp.out + H * 3) {
      while (i >= lp.out) i -= lp.len;
      const e = lp.out - FADE;
      if (i >= e) { const k = (i - e) / FADE, j = i - lp.len; return (b[i] * (1 - k) + (j >= 0 ? b[j] : 0) * k) / 32768; }
    }
    return i >= 0 && i < b.length ? b[i] / 32768 : 0;
  }
  /* key lock: rebuild the sound from short overlapping grains, choosing the best fit each time.
     Close to a beat the search gets very narrow so kicks stay exactly on time. */
  grain() {
    const t = this.t, p = this.pos, r = this.rate, nom = Math.round(p + H * r - H);
    let s = nom;
    if (this.st) {
      const nat = this.st.s + H, spb = t.spb, c = p + H * r, near = Math.abs(c - Math.round(c / spb) * spb) < H * 1.4;
      const S = near ? 40 : 420; let best = -1e9;
      const L = t.L, R = t.R, score = (d, st) => {
        let xy = 0, yy = 1;
        for (let i = 0; i < H; i += st) { const a = nat + i, b = nom + d + i; if (b < 0 || b >= t.n || a < 0 || a >= t.n) continue; const x = L[a] + R[a], y = L[b] + R[b]; xy += x * y; yy += y * y; }
        return xy / Math.sqrt(yy);
      };
      let bd = 0;
      for (let d = -S; d <= S; d += 8) { const v = score(d, 6); if (v > best) { best = v; bd = d; } }
      best = -1e9; const c0 = bd;
      for (let d = c0 - 7; d <= c0 + 7; d++) { const v = score(d, 4); if (v > best) { best = v; bd = d; } }
      s = nom + Math.max(-S, Math.min(S, bd));
      this.st = { s, prev: this.st.s, i: 0 };
    } else this.st = { s: Math.round(p), prev: null, i: 0 };
  }
  source(m) {
    const oL = this.preL, oR = this.preR, t = this.t;
    if (!t || (!this.play && this.amp <= 0 && !this.old)) { oL.fill(0, 0, m); oR.fill(0, 0, m); return; }
    const L = t.L, R = t.R, r = this.rate, braking = this.brk > 0 || this.bk < 1, stretch = this.key && !braking && Math.abs(r - 1) > 1e-6, step = 1 / 200;
    if (stretch !== !!this.st) { if (this.play && this.amp > 0) { this.old = { pos: this.st ? this.st.s + this.st.i : Math.round(this.pos), k: 0 }; this.fresh = 0; } this.st = null; }
    for (let i = 0; i < m; i++) {
      let a = 0, b = 0;
      if (stretch) {
        if (!this.st || this.st.i >= H) this.grain();
        const g = this.st, j = g.i++, w = g.prev === null ? 1 : WIN[j];
        a = this.rd(L, g.s + j) * w; b = this.rd(R, g.s + j) * w;
        if (w < 1) { const q = g.prev + H + j; a += this.rd(L, q) * (1 - w); b += this.rd(R, q) * (1 - w); }
      } else {
        const p = Math.floor(this.pos), f = this.pos - p;
        if (f < 1e-6) { a = this.rd(L, p); b = this.rd(R, p); }
        else for (let c = 0; c < 2; c++) {
          const B = c ? R : L, y0 = this.rd(B, p - 1), y1 = this.rd(B, p), y2 = this.rd(B, p + 1), y3 = this.rd(B, p + 2);
          const c1 = (y2 - y0) / 2, c2 = y0 - 2.5 * y1 + 2 * y2 - .5 * y3, c3 = (y3 - y0) / 2 + 1.5 * (y1 - y2), v = ((c3 * f + c2) * f + c1) * f + y1;
          if (c) b = v; else a = v;
        }
      }
      if (this.old) {
        const o = this.old, k = o.k / FADE, g = 1 - k;
        a = a * k + this.rdRaw(L, o.pos + o.k) * g; b = b * k + this.rdRaw(R, o.pos + o.k) * g;
        if (++o.k >= FADE) this.old = null;
      }
      this.amp = this.play ? Math.min(1, this.amp + step) : Math.max(0, this.amp - step);
      if (this.play && this.hard) { this.amp = 1; this.hard = false; }
      let am = this.amp; if (braking) { this.bk = Math.max(0, this.bk - this.brk); am *= Math.min(1, this.bk * 5); }
      oL[i] = a * am; oR[i] = b * am;
      if (this.play || this.amp > 0) {
        this.pos += braking ? r * this.bk : r; if (this.ghost >= 0) this.ghost += r;
        const lp = this.loop;
        if (lp && this.pos >= lp.out) { this.pos -= lp.len; if (this.st) { this.st.s -= lp.len; if (this.st.prev !== null) this.st.prev -= lp.len; } }
        else if (this.safety && !lp && this.pos >= Math.round(this.at(t.beats)) - 2) { const n = Math.round(16 * t.spb), z = Math.round(this.at(t.beats)); this.loop = { in: z - n, out: z, len: n, beats: 16 }; }
        if (this.pos >= t.n) { this.play = false; this.amp = 0; this.ended = true; this.pos = t.n - 1; }
      }
    }
  }
  rdRaw(b, i) { return i >= 0 && i < b.length ? b[i] / 32768 : 0; }
}

/* one shared room for the reverb. Both decks send into it after their faders, so tails ring on */
class Room {
  constructor(sr) { const k = sr / 44100, C = [[1557, 1617, 1491, 1422], [1580, 1640, 1514, 1445]], A = [225, 556]; this.c = C.map(r => r.map(n => ({ b: new Float32Array(Math.round(n * k)), i: 0, z: 0 }))); this.a = C.map((_, j) => A.map(n => ({ b: new Float32Array(Math.round((n + j * 23) * k)), i: 0 }))); this.h = 0; this.p = 0; }
  run(x, o) { this.h = .965 * (this.h + x - this.p); this.p = x; for (let j = 0; j < 2; j++) { let y = 0; for (const k of this.c[j]) { const v = k.b[k.i]; k.z = v * .6 + k.z * .4; k.b[k.i] = this.h + k.z * .86 + 1e-18; if (++k.i >= k.b.length) k.i = 0; y += v; } for (const k of this.a[j]) { const v = k.b[k.i], q = y + v * .5; k.b[k.i] = q; y = v - q * .5; if (++k.i >= k.b.length) k.i = 0; } o[j] = y * .22; } }
}

class Engine {
  constructor(sr) {
    this.sr = sr; this.d = [new Deck(sr), new Deck(sr)];
    this.ai = Float64Array.from(DEF); this.usr = Float64Array.from(DEF); this.cur = Float64Array.from(DEF);
    this.own = new Uint8Array(NP); this.rel = new Float64Array(NP).fill(1); this.relFrom = new Float64Array(NP);
    this.ramps = []; this.ev = []; this.clock = 0; this.lead = 0; this.free = false; this.tags = []; this.wait = null;
    this.rv = new Room(sr); this.rz = new Svf(); this.rs = 0; this.click = 0; this.LA = 72; this.dl = new Float32Array(this.LA * 2); this.nd = new Float32Array(this.LA).fill(1); this.lw = 0; this.lg = 1; this.mg = 1.12; this.pk = 0; this.red = 1; this.tap = null;
    this.running = true; this.lib = {};
  }
  bpm(d) { const k = this.d[d]; return k.t ? k.t.bpm * k.rate : 120; }
  clockRate() { const k = this.d[this.lead]; return k.t && (k.play || this.free) ? this.bpm(this.lead) / 60 / this.sr : 0; }

  /* ---- commands from the screen and the AI ---- */
  cmd(c) {
    const k = c.d !== undefined ? this.d[c.d] : null, spb = k && k.t ? k.t.spb : 1;
    switch (c.c) {
      case 'lib': if (!c.t.off) c.t.off = 0; this.lib[c.t.id] = c.t; break;
      case 'unlib': delete this.lib[c.id]; break;
      case 'grid': for (const t of new Set([this.lib[c.id]].concat(this.d.map(x => x.t && x.t.id === c.id ? x.t : null)))) if (t) { t.spb = c.spb; t.bpm = c.bpm; t.off = c.off; t.beats = c.beats; } for (const x of this.d) if (x.t && x.t.id === c.id) { x.loop = null; x.jumps++; } break;
      case 'click': this.click = c.on ? 1 : 0; break;
      case 'brake': if (c.on) { if (k.play && !k.brk) { if (k.ghost < 0) k.ghost = k.pos; k.old = null; k.brk = 1 / (.95 * this.sr); } } else if (k.brk) { k.brk = 0; k.bk = 1; const g = k.ghost; k.ghost = -1; if (g >= 0) { k.amp = Math.min(k.amp, .01); k.loop = null; k.pos = g; k.st = null; k.old = null; } } break;
      case 'load': k.load(c.t || this.lib[c.id]); break;
      case 'play': if (k.t) { if (k.ended) k.jump(k.cue); k.play = true; if (!this.d[1 - c.d].play) { this.lead = c.d; } else if (!k.sync && this.lead !== c.d && c.align) this.align(c.d); } break;
      case 'pause': k.play = false; k.jumps++; break;
      case 'cue': if (k.t) { k.play = false; k.amp = 0; k.loop = null; k.ghost = -1; k.pos = k.cue; k.st = null; k.jumps++; } break;
      case 'setcue': k.cue = k.at(c.beat); if (!k.play) { k.pos = k.cue; k.st = null; } break;
      case 'seek': if (k.t) { const f = c.q && k.play ? k.beat() % c.q : 0; k.loop = null; k.jump(k.at(c.beat + f)); k.jumps++; } break;
      case 'beatjump': if (k.t) { let b = k.beat() + c.n; if (b < 0) b = ((k.beat() % 4) + 4) % 4; if (b < k.t.beats) { k.loop = null; k.jump(k.at(b)); } k.jumps++; } break;
      case 'loop': if (k.t) this.setLoop(k, c.beats, c.at); break;
      case 'unloop': k.loop = null; k.jumps++; break;
      case 'loopsize': if (k.loop) { const L = k.loop, b = L.beats * c.x; if (b >= .125 && b <= 32) { const n = Math.round(b * spb), inn = L.in; const was = k.pos; k.loop = { in: inn, out: inn + n, len: n, beats: b }; if (was >= inn + n) { const p = inn + (was - inn) % n; const keep = k.loop; k.jump(p); k.loop = keep; } k.jumps++; } } break;
      case 'roll': if (k.t && k.play) { if (k.ghost < 0) k.ghost = k.pos; const q = c.beats, b = Math.floor(k.beat() / q) * q; k.loop = null; this.setLoop(k, q, b, true); } break;
      case 'unroll': if (k.ghost >= 0) { const g = k.ghost; k.ghost = -1; k.loop = null; k.jump(g); } break;
      case 'key': k.key = c.on; break;
      case 'sync': k.sync = c.on; if (c.on) { k.fold = c.fold || 1; if (k.play && this.lead !== c.d) this.align(c.d); } break;
      case 'ebeats': k.eBeats = c.beats; break;
      case 'grab': this.own[c.i] = 1; this.usr[c.i] = c.v; if (isTempo(c.i)) this.d[c.i / ST | 0].sync = false; break;
      case 'give': for (let i = 0; i < NP; i++) if ((c.i === undefined || c.i === i) && this.own[i]) { this.own[i] = 0; this.rel[i] = 0; this.relFrom[i] = this.cur[i]; } break;
      case 'ai': this.ai[c.i] = c.v; break;
      case 'plan': this.ev = c.ev.slice().sort((a, b) => a.at - b.at); break;
      case 'lead': this.lead = c.d; break;
      case 'run': this.running = c.on; break;
    }
  }
  setLoop(k, beats, at, roll) {
    const spb = k.t.spb, n = Math.round(beats * spb), q = beats >= 4 ? 4 : Math.min(1, beats);
    const b = at !== undefined ? at : Math.floor(k.beat() / q + 1e-6) * q, inn = Math.round(k.at(b));
    k.loop = { in: inn, out: inn + n, len: n, beats }; if (!roll && at === undefined) k.jumps++;
    if (k.pos >= inn + n) { const keep = k.loop; k.jump(inn + (k.pos - inn) % n); k.loop = keep; }
  }
  /* line a deck up with the other one: same spot inside the bar */
  align(d) {
    const a = this.d[1 - d], k = this.d[d]; if (!a.t || !k.t || !a.play) return;
    let e = (a.beat() * (k.fold || 1) - k.beat()) % 1; if (e > .5) e -= 1; if (e < -.5) e += 1;
    if (Math.abs(e) > .002) { const lp = k.loop; k.jump(k.pos + e * k.t.spb); k.loop = lp; }
  }

  /* ---- timed events written by the AI ---- */
  fire(e) {
    if (e.i !== undefined) {
      if (isTempo(e.i)) this.d[e.i / ST | 0].sync = false;
      this.ramps = this.ramps.filter(r => r.i !== e.i);
      if (!e.dur) this.ai[e.i] = e.to; else this.ramps.push({ i: e.i, t0: e.at, dur: e.dur, from: this.ai[e.i], to: e.to });
      return;
    }
    const k = e.d !== undefined ? this.d[e.d] : null;
    switch (e.op) {
      case 'start': k.loop = null; k.pos = k.at(e.beat); k.brk = 0; k.bk = 1; k.ghost = -1; k.st = null; k.old = null; k.play = true; k.hard = true; k.ended = false; this.starts = (this.starts || []); this.starts.push({ d: e.d, beat: e.beat, other: this.d[1 - e.d].beat() }); break;
      case 'stop': k.play = false; break;
      case 'sync': k.sync = e.on; k.fold = e.fold || 1; break;
      case 'lead': this.lead = e.d; this.free = !!e.free; break;
      case 'loop': this.setLoop(k, e.beats, e.beat); break;
      case 'roll': this.cmd({ c: 'roll', d: e.d, beats: e.beats }); break;
      case 'unroll': this.cmd({ c: 'unroll', d: e.d }); break;
      case 'ebpm': k.eBpm = e.bpm; k.eBeats = e.beats || 1; break;
      case 'finish': this.wait = e; break;
    }
    if (e.tag) this.tags.push(e.tag);
  }
  /* end of a transition. If you're holding the old song up yourself, wait for you. */
  tryFinish() {
    const { a, b } = this.wait, A = this.d[a], B = this.d[b], g = this.level(a), gb = this.level(b), mine = this.own[XF] || this.own[pid(a, 'vol')] || this.own[pid(b, 'vol')];
    if (A.play && (mine || this.rel[XF] < 1) && (g > .12 || gb < .2)) { if (!A.safety) { A.safety = true; this.tags.push('waiting'); } return; }
    this.wait = null; A.play = false; A.safety = false; A.eBpm = 0; this.lead = b; this.free = false; B.sync = false;
    const T = this.clock, i = pid(b, 'tempo'); this.ai[i] = (B.rate - 1) * 100;
    const go = (i, to, dur) => { this.ramps = this.ramps.filter(r => r.i !== i); this.ramps.push({ i, t0: T, dur, from: this.ai[i], to }); };
    if (Math.abs(this.ai[i]) > 1e-6) go(i, 0, 64);
    for (const n of ['hi', 'mid', 'low']) { go(pid(a, n), .5, 4); go(pid(b, n), .5, 4); }
    for (const n of ['filt', 'rev', 'flg']) go(pid(a, n), 0, 4); go(pid(b, 'filt'), 0, 4); go(pid(a, 'echo'), 0, 2); go(RISER, 0, 1); go(pid(a, 'tempo'), 0, 4);
    this.tags.push('done');
  }
  level(d) { const x = this.cur[XF], s = d ? -x : x; return volGain(this.cur[pid(d, 'vol')]) * (s <= 0 ? 1 : Math.cos(Math.min(1, s) * Math.PI / 2)); }

  process(L, R, n) {
    let o = 0;
    if (!this.running) { L.fill(0, 0, n); R.fill(0, 0, n); return; }
    while (o < n) {
      let m = Math.min(BLK, n - o); const cr = this.clockRate();
      if (this.ev.length && cr > 0) {
        const dt = (this.ev[0].at - this.clock) / cr;
        if (dt <= .5) { this.fire(this.ev.shift()); continue; }
        m = Math.max(1, Math.min(m, Math.round(dt)));
      }
      this.block(L, R, o, m, cr); o += m;
    }
  }
  block(L, R, o, m, cr) {
    const sr = this.sr, T = this.clock + m * cr, cur = this.cur, k1 = 1 - Math.exp(-m / (.004 * sr)), k2 = 1 - Math.exp(-m / (.022 * sr));
    if (this.wait) this.tryFinish();
    if (this.ramps.length) this.ramps = this.ramps.filter(r => {
      const x = Math.max(0, Math.min(1, (T - r.t0) / r.dur)); this.ai[r.i] = r.from + (r.to - r.from) * x; return x < 1;
    });
    for (let i = 0; i < NP; i++) {
      let t = this.own[i] ? this.usr[i] : this.ai[i];
      if (!this.own[i] && this.rel[i] < 1) { const x = this.rel[i] = Math.min(1, this.rel[i] + m / (1.5 * sr)); t = this.relFrom[i] + (t - this.relFrom[i]) * x * x * (3 - 2 * x); }
      if (isTempo(i) && !this.own[i] && this.rel[i] >= 1) cur[i] = t; else { cur[i] += (t - cur[i]) * (i % ST === 4 && i < XF ? k2 : k1); if (Math.abs(t - cur[i]) < 1e-7) cur[i] = t; }
    }
    /* speed: the lead deck sets the pace, a synced deck follows it exactly */
    const ld = this.d[this.lead], fd = this.d[1 - this.lead], li = this.lead * ST + 7, fi = (1 - this.lead) * ST + 7;
    ld.rate = 1 + cur[li] / 100;
    if (fd.sync && fd.t && ld.t) {
      let r = ld.t.bpm * ld.rate * fd.fold / fd.t.bpm; this.ai[fi] = cur[fi] = (r - 1) * 100; this.rel[fi] = 1;
      if (Math.abs(r - 1) < 1e-6) r = 1; fd.rate = r;
    } else fd.rate = 1 + cur[fi] / 100;
    const mg = volGain(cur[MASTER]) * 1.12, dm = (mg - this.mg) / m;
    const mixL = this.mL || (this.mL = new Float32Array(BLK)), mixR = this.mR || (this.mR = new Float32Array(BLK)); mixL.fill(0, 0, m); mixR.fill(0, 0, m); const send = this.sB || (this.sB = new Float32Array(BLK)); send.fill(0, 0, m);
    const beat0 = this.click ? this.d.map(k => k.t ? k.beat() : 0) : null;
    for (let d = 0; d < 2; d++) this.strip(d, m, mixL, mixR, send);
    /* riser: noise that climbs as the knob goes up */
    const rz = cur[RISER], dr = (Math.pow(rz, 1.3) * .2 - this.rs) / m; if (rz > .002 || this.rs > 1e-5) { this.rz.set('bp', 260 * Math.pow(36, rz), 1.1, sr); for (let i = 0; i < m; i++) { this.rs += dr; this.seed = ((this.seed || 9) * 16807) % 2147483647; const x = this.rz.band((this.seed / 1073741823.5 - 1), 0) * this.rs; mixL[i] += x; mixR[i] += x * .92; send[i] += x * .5; } }
    const w = this.w2 || (this.w2 = [0, 0]); for (let i = 0; i < m; i++) { this.rv.run(send[i], w); mixL[i] += w[0]; mixR[i] += w[1]; }
    /* a tick on every beat, for checking a song's grid by ear */
    if (beat0) for (let d = 0; d < 2; d++) { const k = this.d[d]; if (!k.t || !k.play) continue; const a = beat0[d], z = k.beat(), n = Math.floor(z); if (n > Math.floor(a) && z - a < 1) { this.ck = { i: 0, hi: ((n % 4) + 4) % 4 === 0 }; } } if (this.ck) for (let i = 0; i < m; i++) { const q = this.ck.i++ / sr, x = Math.sin(2 * Math.PI * (this.ck.hi ? 1900 : 1300) * q) * Math.exp(-q * 70) * .4; mixL[i] += x; mixR[i] += x; if (q > .08) { this.ck = null; break; } }
    for (let i = 0; i < m; i++) { this.mg += dm; this.limit(mixL[i] * this.mg, mixR[i] * this.mg, L, R, o + i); }
    this.clock = T;
  }
  strip(d, m, mL, mR, send) {
    const k = this.d[d], c = this.cur, b = d * ST, g = k.g, f = k.f, sr = this.sr;
    k.source(m); const pL = k.preL, pR = k.preR;
    if (this.tap && this.tap.pre) this.tap.pre(d, pL, pR, m);
    const tl = eqGain(c[b + 3]), tm = eqGain(c[b + 2]), th = eqGain(c[b + 1]), to = trim(c[b]) * this.level(d);
    const am = c[b + 6], ts = am > .001 ? Math.min(1, am * 1.1) : 0, tf = am > .001 ? .2 + .6 * am : .2;
    const s = 1 / m, dl = (tl - g.lo) * s, dmi = (tm - g.mi) * s, dh = (th - g.hi) * s, dout = (to - g.out) * s, ds = (ts - g.send) * s, df = (tf - g.fb) * s;
    const fv = c[b + 4], fa = Math.abs(fv), wet = Math.min(1, fa / .06), dw = (wet - g.wet) * s;
    /* one knob, two filters: right cuts the lows, left cuts the highs. Both always run so nothing jumps when it wakes up. */
    const f0 = k.filtLast > 2 ? fv : k.filtLast, tune = v => {
      const hz1 = v > 0 ? 25 * Math.pow(280, v) : 12, hz2 = v < 0 ? 19000 * Math.pow(.006, -v) : 19000;
      k.hp[0].set('hp', hz1, .6, sr); k.hp[1].set('hp', hz1, 1.1, sr); k.lp[0].set('lp', hz2, .6, sr); k.lp[1].set('lp', hz2, v < 0 ? 1.1 : .7, sr);
    };
    const moving = Math.abs(fv - f0) > 1e-6; if (!moving && k.filtLast > 2) tune(fv); k.filtLast = fv;
    const rvA = c[b + 8] * c[b + 8] * .9, flA = c[b + 9], fl = flA > .002 || k.flOn; k.flOn = flA > .002; k.fa = k.fa || 0; const dfa = (flA - k.fa) * s; k.ra = k.ra || 0; const dra = (rvA - k.ra) * s;
    const eT = Math.min(k.eN - 4, k.eBeats * 60 / (k.eBpm || this.bpm(d)) * sr); let pk = 0, lowp = 0, midp = 0;
    for (let i = 0; i < m; i++) {
      if (moving && !(i & 15)) tune(f0 + (fv - f0) * Math.min(1, (i + 16) / m));
      g.lo += dl; g.mi += dmi; g.hi += dh; g.out += dout; g.send += ds; g.fb += df; g.wet += dw;
      k.fa += dfa; k.ra += dra; let fd = 0; if (fl) { k.fp += 1 / (sr * 5.2); if (k.fp > 1) k.fp -= 1; fd = 30 + 210 * (.5 - .5 * Math.cos(2 * Math.PI * k.fp)); }
      k.eD += (eT - k.eD) * .0006;
      let rp = k.eW - k.eD; if (rp < 0) rp += k.eN; const r0 = Math.floor(rp), rf = rp - r0, r1 = r0 + 1 >= k.eN ? 0 : r0 + 1;
      for (let ch = 0; ch < 2; ch++) {
        const x = (ch ? pR : pL)[i];
        const lo = f.ap.run(f.l2.run(f.l1.run(x, ch), ch), ch), up = f.r2.run(f.r1.run(x, ch), ch);
        const mi = f.m2.run(f.m1.run(up, ch), ch), hi = f.h2.run(f.h1.run(up, ch), ch), lg = lo * g.lo;
        let y = lg + mi * g.mi + hi * g.hi;
        const z = k.lp[1].run(k.lp[0].run(k.hp[1].run(k.hp[0].run(y, ch), ch), ch), ch); y += (z - y) * g.wet;
        if (fl) { const F = k.fl[ch], p = k.fw - fd + 1024, p0 = Math.floor(p), q = p - p0, v = F[p0 & 1023] * (1 - q) + F[(p0 + 1) & 1023] * q; F[k.fw] = y + v * .55 * k.fa; y = y * (1 - .25 * k.fa) + v * .75 * k.fa; } else k.fl[ch][k.fw] = y;
        y *= g.out; send[i] += y * k.ra * .5; if (this.tap && !ch) midp += (mi * g.mi * g.out) ** 2; if (this.tap && !ch) { const q = k.tl || (k.tl = [new Svf().set('lp', 130, .6, sr), new Svf().set('lp', 130, .8, sr)]), z = q[1].run(q[0].run(y, 0), 0); lowp += z * z; }
        const E = ch ? k.eR : k.eL, e = E[r0] + (E[r1] - E[r0]) * rf;           // echo sits after the fader, so its tail survives a cut
        E[k.eW] = k.el.run(k.eh.run(y * g.send + e * g.fb, ch), ch) + 1e-20;
        const out = y + e * 1.15; (ch ? mR : mL)[i] += out; const a = Math.abs(out); if (a > pk) pk = a;
      }
      if (++k.eW >= k.eN) k.eW = 0; k.fw = (k.fw + 1) & 1023;
    }
    if (pk > k.peak) k.peak = pk;
    if (this.tap && this.tap.low) this.tap.low(d, lowp / m, m, midp / m);
  }
  limit(l, r, L, R, i) {
    const C = .87, LA = this.LA, w = this.lw, p = Math.max(Math.abs(l), Math.abs(r)), nd = this.nd; nd[w] = p > C ? C / p : 1;
    let t = 1; for (let j = 0; j < LA; j++) if (nd[j] < t) t = nd[j];
    this.lg += (t - this.lg) * (t < this.lg ? .09 : .00025);
    const x = this.dl[w * 2] * this.lg, y = this.dl[w * 2 + 1] * this.lg; this.dl[w * 2] = l; this.dl[w * 2 + 1] = r; this.lw = (w + 1) % LA;
    L[i] = x > C ? C : x < -C ? -C : x; R[i] = y > C ? C : y < -C ? -C : y;
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > this.pk) this.pk = a; if (this.lg < this.red) this.red = this.lg;
  }
  /* a snapshot for the screen and the AI */
  state() {
    const s = {
      v: Array.from(this.cur), own: Array.from(this.own), clock: this.clock, lead: this.lead, tags: this.tags, pk: this.pk, red: this.red,
      d: this.d.map(k => ({ id: k.t ? k.t.id : null, pos: k.pos, beat: k.beat(), rate: k.rate, play: k.play, ended: k.ended, key: k.key, sync: k.sync, jumps: k.jumps, roll: k.ghost >= 0 && !k.brk, brk: k.brk > 0, peak: k.peak, eb: k.eBeats, loop: k.loop ? { a: (k.loop.in - k.t.off) / k.t.spb, b: (k.loop.out - k.t.off) / k.t.spb, beats: k.loop.beats } : null }))
    };
    this.tags = []; this.pk = 0; this.red = 1; for (const k of this.d) k.peak = 0; return s;
  }
}
G.DJ = Object.assign(G.DJ || {}, { Engine, NAMES, ST, XF, MASTER, RISER, NP, DEF, pid });

if (typeof AudioWorkletProcessor !== 'undefined') registerProcessor('dj-engine', class extends AudioWorkletProcessor {
  constructor() { super(); this.e = new Engine(sampleRate); this.n = 0; this.port.onmessage = m => { for (const c of [].concat(m.data)) this.e.cmd(c); }; }
  process(_, out) {
    const o = out[0], n = o[0].length; this.e.process(o[0], o[1] || o[0], n);
    if ((this.n += n) >= 1024) { this.n = 0; this.port.postMessage(this.e.state()); } return true;
  }
});
})(globalThis);
