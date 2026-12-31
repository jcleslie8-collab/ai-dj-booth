/* The screen. It draws what the engine reports and sends commands back. It holds no sound state of its own. */
{
const { pid, ST, XF, MASTER, RISER, SONGS, LIB, VIBES, AutoDJ, song, NAMES, DEF, shelf, audius } = DJ, $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const el = (id) => document.getElementById(id), L2 = ['A', 'B'], fmt = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/* ---------- build the decks and the mixer ---------- */
const knob = (i, name, tip, reset = .5) => `<div class="k"><div class="kn" role="slider" tabindex="0" data-i="${i}" data-reset="${reset}" aria-label="${name}, ${i < XF ? 'deck ' + L2[i / ST | 0] : 'main'}" data-tip="${tip}"><i></i></div><span class="lab">${name}</span>`;
const kill = i => `<button class="kill" data-kill="${i}" data-tip="Cuts this part of the sound completely. Tap again to bring it back.">Kill</button>`;
const deck = d => `<section class="deck ${L2[d]}" data-d="${d}" aria-label="Deck ${L2[d]}">
  <div><span class="lab" style="color:var(--c)">Deck ${L2[d]}</span><h3 id="ti${d}">Empty</h3></div>
  <div class="nums"><div data-tip="Beats per minute. How fast the song is going right now."><b id="bp${d}">–</b><span class="lab">BPM</span></div><div data-tip="The song’s key in DJ code. Neighbors on the wheel, like 8A and 9A, sound good together."><b id="ke${d}">–</b><span class="lab">Key</span></div><div><b id="se${d}">–</b><span class="lab">Section</span></div><div><b id="le${d}">–</b><span class="lab">Left</span></div></div>
  <div class="row"><button data-act="cue" data-tip="Stops the song and goes back to its starting spot.">Cue</button><button class="play" data-act="play" data-tip="Plays or pauses this deck.">Play</button><button data-act="sync" data-tip="Matches this song’s speed and beats to the other deck.">Sync</button><button data-act="key" data-tip="Key lock. Keeps voices and notes at the same pitch when the speed changes.">Key lock</button></div>
  <div><div style="display:flex;justify-content:space-between"><span class="lab">Tempo</span><span class="lab" id="te${d}">0.0%</span></div><div class="tp" role="slider" tabindex="0" data-i="${pid(d, 'tempo')}" data-min="-8" data-max="8" data-reset="0" data-axis="x" aria-label="Tempo, deck ${L2[d]}" data-tip="Speeds the song up or slows it down. Double tap to go back to normal."><span class="cap"></span></div></div>
  <div class="fx">${knob(pid(d, 'echo'), 'Echo', 'Repeats the sound in time with the beat. It keeps ringing after you cut the song.', 0)}</div>${knob(pid(d, 'rev'), 'Reverb', 'Makes the song sound like it’s in a big room.', 0)}</div>${knob(pid(d, 'flg'), 'Flanger', 'A slow whoosh that sweeps through the song, like a jet passing.', 0)}</div><button data-brake="${d}" data-tip="Hold it and the song slows to a stop. Let go and it’s right where it would have been.">Brake</button></div>
  <div><span class="lab">Hot cues</span><div class="pads" id="hc${d}"></div></div>
  <div><span class="lab">Loop, in beats</span><div class="row">${[.5, 1, 2, 4, 8, 16].map(b => `<button data-loop="${b}" data-tip="Repeats ${b === .5 ? 'half a beat' : b + (b > 1 ? ' beats' : ' beat')} over and over. Tap again to leave the loop.">${b === .5 ? '½' : b}</button>`).join('')}</div>
  <div class="row" style="margin-top:5px"><button data-act="half" data-tip="Makes the loop half as long.">Halve</button><button data-act="dbl" data-tip="Makes the loop twice as long.">Double</button><button data-act="exit" data-tip="Leaves the loop. The song carries on from here.">Exit</button></div></div>
  <div><span class="lab">Loop roll, hold it</span><div class="row">${[[.5, '½'], [.25, '¼'], [.125, '⅛'], [.0625, '1⁄16']].map(([b, t]) => `<button data-roll="${b}" data-tip="Hold for a stutter. When you let go, the song is right where it would have been.">${t}</button>`).join('')}</div></div>
  <div><span class="lab">Jump, in beats</span><div class="row">${[-32, -16, -4, 4, 16, 32].map(n => `<button data-jump="${n}" data-tip="Jumps ${Math.abs(n)} beats ${n < 0 ? 'back' : 'forward'} without losing the beat.">${n < 0 ? '−' + -n : '+' + n}</button>`).join('')}</div></div>
</section>`;
const chan = d => `<div class="ch ${L2[d]}"><div class="kcol">
  ${knob(pid(d, 'gain'), 'Gain', 'Sets how loud the song is before anything else touches it.')}</div>
  ${knob(pid(d, 'hi'), 'High', 'Hi-hats, cymbals and the crisp part of the sound.')}${kill(pid(d, 'hi'))}</div>
  ${knob(pid(d, 'mid'), 'Mid', 'Voices, chords and melodies.')}${kill(pid(d, 'mid'))}</div>
  ${knob(pid(d, 'low'), 'Bass', 'Kick and bass. Only one deck should have this up at a time.')}${kill(pid(d, 'low'))}</div>
  ${knob(pid(d, 'filt'), 'Filter', 'Turn right to thin the song out. Turn left to make it sound underwater. Middle is off.')}</div>
  <div class="k"><button class="kill" data-eb="${d}" data-tip="How far apart the echoes are, in beats.">1 beat</button><span class="lab">Echo time</span></div>
  </div><div class="fcol"><div class="fd" role="slider" tabindex="0" data-i="${pid(d, 'vol')}" data-reset=".8" data-axis="y" aria-label="Volume, deck ${L2[d]}" data-tip="The volume of this deck."><span class="cap"></span></div><div class="mt"><i id="m${d}"></i></div><span class="lab">Volume</span></div></div>`;
el('gear').innerHTML = deck(0) + `<section class="mix" aria-label="Mixer">${chan(0)}<div class="mid">${knob(MASTER, 'Master', 'The volume of everything.', .8)}</div><div class="mt"><i id="m2"></i></div><span class="lim" id="lim" data-tip="Lights up when the safety limiter is holding back a loud moment.">Limiter</span>${knob(RISER, 'Riser', 'A rush of noise that climbs as you turn it up. Drop it back to zero right when the beat hits.', 0)}</div></div>${chan(1)}
  <div class="xrow"><span style="color:var(--a)">A</span><div class="xf" role="slider" tabindex="0" data-i="${XF}" data-min="-1" data-max="1" data-reset="0" data-axis="x" aria-label="Crossfader" data-tip="Slides between the two songs. Left is deck A, right is deck B, middle is both."><span class="cap"></span></div><span style="color:var(--b)">B</span></div></section>` + deck(1);

/* the simple view: three knobs a side and the crossfader */
const ez = d => `${knob(pid(d, 'low'), 'Bass', 'The kick and bass of this song. Only one song should have this up at a time.')}</div>${knob(pid(d, 'filt'), 'Filter', 'Turn right to thin the song out. Turn left to make it sound underwater. Middle is off.')}</div>${knob(pid(d, 'echo'), 'Echo', 'Repeats the sound in time with the beat.', 0)}</div>`;
const inf = d => `<div class="inf ${L2[d]}"><span class="lab" style="color:var(--c)">Deck ${L2[d]}</span><h3 id="et${d}">Empty</h3><p id="es${d}"></p></div>`;
el('easy').innerHTML = `${inf(0)}<div class="ezm"><div class="ezk"><div class="A" style="display:contents">${ez(0)}</div><i></i><div class="B" style="display:contents">${ez(1)}</div></div>${$('.xrow').outerHTML}</div>${inf(1)}`;
if (innerWidth <= 900) { const m = $('.ezm'); m.parentNode.append(m); }

/* ---------- songs: made or read in a worker, handed to the audio thread ---------- */
for (const s of SONGS) Object.assign(s, { o: 0, len: s.beats * s.spb, artist: 'Demo song' });
const waves = {}, ready = {}, prog = {}, busy = {}, blobs = {}, mineIds = () => Object.keys(LIB).filter(k => !LIB[k].demo); let toEngine = null, stash = [], ver = 0, loads = [], audioLoads = {};
const post = (m, tr) => maker && maker.postMessage(m, tr || []);
const got = t => {
  waves[t.id] = t.wave; const m = { c: 'lib', t: { id: t.id, L: t.L, R: t.R, n: t.n, end: t.end, bpm: t.bpm, spb: t.spb, off: t.off || 0, beats: t.beats } }; ready[t.id] = true;
  if (toEngine) toEngine(m, [t.L.buffer, t.R.buffer]); else { stash = stash.filter(x => x.t.id !== t.id).concat(m); preview(); } const w = audioLoads[t.id]; delete audioLoads[t.id]; if (w) w.ok(); dirty = true;
};
/* before you press Start, show the first two songs on the decks */
const preview = () => { if (toEngine) return; [0, 1].forEach(d => { const m = stash.find(x => x.t.id === dj.queue[d]); if (m && (!pre.d[d].t || pre.d[d].t.id !== m.t.id)) pre.cmd({ c: 'load', d, t: m.t }); else if (!m && pre.d[d].t) pre.cmd({ c: 'load', d, t: null }); }); onState(pre.state()); };
let maker = null, ears = null, alive = false, tests = {}, tn = 0, hearing = {};
const hook = w => { w.onmessage = e => { const m = e.data; alive = true; if (m.t) got(m.t); else if ('tested' in m && tests[m.id]) { tests[m.id](m.tested); delete tests[m.id]; } else if (m.heard) { hearing[m.id] && hearing[m.id].ok(m.heard); } else if (m.err) { const w = audioLoads[m.id] || hearing[m.id]; delete audioLoads[m.id]; if (w) w.no(new Error(m.err)); } else if (m.p !== undefined) { prog[m.id] = m.p; const x = busy[m.id] && busy[m.id].el; if (x) x.textContent = `Listening, ${Math.round(m.p * 100)}%`; } }; };
try { maker = new Worker('worker.js'); hook(maker); ears = new Worker('worker.js'); hook(ears); } catch (e) { maker = ears = null; }
const local = async id => { await new Promise(r => setTimeout(r, 30)); if (!ready[id]) got(DJ.render(id)); };
const noWorker = () => { maker = ears = null; Object.keys(audioLoads).forEach(id => LIB[id].demo ? local(id) : audioLoads[id].retry && audioLoads[id].retry()); };
if (maker) { maker.onerror = ev => { ev.preventDefault && ev.preventDefault(); if (!alive) noWorker(); }; setTimeout(() => { if (maker && !alive && Object.keys(audioLoads).length) noWorker(); }, 9000); }
const loading = {};
function need(id) {
  if (ready[id]) return Promise.resolve(); if (loading[id]) return loading[id]; const s = LIB[id];
  const p = new Promise((ok, no) => { const go = async () => { try { if (s.demo) { maker ? post({ render: id }) : local(id); return; } const a = await shelf.decode(blobs[id]); if (maker) post({ track: 1, id, L: a.L, R: a.R, info: slim(s) }, [a.L.buffer, a.R.buffer]); else got(DJ.toTrack(id, a.L, a.R, s)); } catch (e) { delete audioLoads[id]; no(e); } }; audioLoads[id] = { ok, no, retry: go }; go(); });
  return loading[id] = p.finally(() => delete loading[id]);
}
const slim = s => { const c = Object.assign({}, s); delete c.pack; return c; };
/* whole songs are big, so only keep the ones on the decks and the next in line */
function tidy() { const keep = new Set([...(S ? S.d.map(d => d.id) : []), dj.queue[0], dj.queue[1]].filter(Boolean)); if (!mineIds().length) SONGS.forEach(s => keep.add(s.id)); for (const id in ready) if (ready[id] && !keep.has(id)) { ready[id] = false; if (toEngine) toEngine({ c: 'unlib', id }); stash = stash.filter(m => m.t.id !== id); } post({ keep: [...keep] }); }
function prefetch() { dj.queue.slice(0, toEngine ? 1 : 2).forEach(id => need(id).then(preview).catch(() => { })); }

/* ---------- audio ---------- */
let ctx = null, S = null, booting = null; const disp = [0, 0];
/* before the first tap there's no audio yet, so a silent copy of the engine keeps the screen live */
const pre = new DJ.Engine(44100), send = (...c) => { c = c.flat(); if (toEngine) toEngine(c); else { c.forEach(x => pre.cmd(x)); pre.cur.set(pre.usr.map((v, i) => pre.own[i] ? v : pre.ai[i])); onState(pre.state()); } };
async function boot() {
  const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC({ sampleRate: 44100, latencyHint: 'balanced' }); try { navigator.audioSession.type = 'playback'; } catch (e) { }
  ctx.resume(); let te;
  try {
    if (!ctx.audioWorklet) throw 0; await ctx.audioWorklet.addModule('engine.js');
    const n = new AudioWorkletNode(ctx, 'dj-engine', { numberOfInputs: 0, outputChannelCount: [2] }); n.port.onmessage = e => onState(e.data); te = (c, tr) => n.port.postMessage(c, tr || []); n.connect(ctx.destination);
  } catch (e) {   // older browsers: same engine, on the page's own thread
    const en = new DJ.Engine(ctx.sampleRate), n = ctx.createScriptProcessor(4096, 0, 2); te = c => [].concat(c).forEach(x => en.cmd(x)); n.onaudioprocess = v => { en.process(v.outputBuffer.getChannelData(0), v.outputBuffer.getChannelData(1), 4096); onState(en.state()); }; n.connect(ctx.destination); window._keep = n;
  }
  toEngine = te; const on = pre.d.map(k => k.t && [k.t.id, k.beat()]); for (const m of stash) te(m, [m.t.L.buffer, m.t.R.buffer]); stash = [];
  on.forEach((k, d) => k && send({ c: 'load', d, id: k[0] }, { c: 'seek', d, beat: k[1] })); pre.own.forEach((o, i) => o && send({ c: 'grab', i, v: pre.usr[i] }));
}
const host = { send,
  load: async (d, id) => { if (!ready[id]) dj.say(`Getting ${song(id).title} ready`, 'This takes a few seconds.'); await need(id); send({ c: 'load', d, id }); await new Promise((r, x) => { let n = 0; const t = setInterval(() => { if (S && S.d[d].id === id && !S.d[d].play) { clearInterval(t); r(); } else if (++n > 200) { clearInterval(t); x(new Error('slow')); } }, 25); }); tidy(); },
  test: (b, a, list, k, live) => maker ? new Promise(r => { const id = 't' + ++tn; tests[id] = r; post({ test: 1, id, A: slim(song(a)), B: slim(song(b)), list, k, live }); }) : Promise.resolve(null) };
const dj = new AutoDJ(host); window.djDebug = { dj, need, get S() { return S; }, get ctx() { return ctx; } };
let dirty = true;
function onState(s) { s.t = performance.now(); if (S) { s.hold = [0, 1, 2].map(i => Math.max((i < 2 ? s.d[i].peak : s.pk), (S.hold ? S.hold[i] : 0) * .88)); s.hot = s.red < .98 ? s.t : S.hot || 0; } S = s; dj.tick(s); dirty = true; }

/* ---------- controls ---------- */
const range = e => [+(e.dataset.min || (e.dataset.i % ST === 4 && e.dataset.i < XF ? -1 : 0)), +(e.dataset.max || 1)];
const ctl = $$('.kn,.fd,.xf,.tp'), val = i => S ? S.v[i] : DEF[i];
const frac = (e, v) => { const [a, b] = range(e); return Math.max(0, Math.min(1, (v - a) / (b - a))); };
let hold = null; const pend = {}; const manual = {};
function grab(e, v) { const i = +e.dataset.i, [a, b] = range(e); v = Math.max(a, Math.min(b, v)); if (!S) { manual[i] = v; paint(e, v); } send({ c: 'grab', i, v }); pend[i] = [v, performance.now()]; paint(e, v); }
function paint(e, v) { const f = frac(e, v); if (e._f !== f) { e._f = f; e.style.setProperty('--f', f.toFixed(4)); e.setAttribute('aria-valuenow', Math.round(f * 100)); } }
for (const e of ctl) {
  e.setAttribute('aria-valuemin', 0); e.setAttribute('aria-valuemax', 100); paint(e, DEF[+e.dataset.i]); let last = 0;
  e.addEventListener('pointerdown', v => {
    if (learning) return; v.preventDefault(); e.focus({ preventScroll: true }); e.setPointerCapture(v.pointerId); const now = performance.now(), i = +e.dataset.i;
    if (now - last < 300) { last = 0; hold = null; grab(e, +e.dataset.reset); return; } last = now; const r = e.getBoundingClientRect(), ax = e.dataset.axis;
    hold = { e, x: v.clientX, y: v.clientY, f: frac(e, val(i)), len: ax === 'x' ? r.width - 34 : ax === 'y' ? r.height - 30 : 170, ax }; grab(e, val(i));
  });
  e.addEventListener('pointermove', v => { if (!hold || hold.e !== e) return; const [a, b] = range(e), dx = (v.clientX - hold.x) / hold.len, dy = (hold.y - v.clientY) / hold.len, f = hold.f + (hold.ax === 'x' ? dx : hold.ax === 'y' ? dy : dy + dx * .6); let q = a + (b - a) * Math.max(0, Math.min(1, f)); const mid = +e.dataset.reset; if (!hold.ax && Math.abs(q - mid) < (b - a) * .018) q = mid; grab(e, q); });
  for (const t of ['pointerup', 'pointercancel']) e.addEventListener(t, () => hold = null);
  e.addEventListener('keydown', v => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[v.key]; if (s) { v.preventDefault(); const [a, b] = range(e); grab(e, val(+e.dataset.i) + s * (b - a) * .04); } if (v.key === 'Home') grab(e, +e.dataset.reset); });
}
const ensure = async () => { if (!booting) booting = boot(); await booting; if (ctx.state !== 'running') ctx.resume(); };
document.addEventListener('click', async v => {
  const b = v.target.closest('button'); if (!b || learning) return; const box = b.closest('.deck'), d = box ? +box.dataset.d : 0, D = S && S.d[d], q = b.dataset;
  if (q.kill) { const i = +q.kill, e = $(`[data-i="${i}"]`); grab(e, val(i) < .02 ? .5 : 0); }
  if (q.eb) { const o = [.5, 1, 2], c = S ? S.d[q.eb].eb : 1, n = o[(o.indexOf(c) + 1) % 3]; send({ c: 'ebeats', d: +q.eb, beats: n }); }
  if (q.give) send(q.give === 'all' ? { c: 'give' } : { c: 'give', i: +q.give });
  if (!box) return; if (!D || !D.id) { if (!dj.on) { dj.say('That deck is empty', 'Load a song from the list below, or press Start.'); dirty = true; } return; }
  if (q.act === 'play') { await ensure(); send({ c: D.play ? 'pause' : 'play', d, align: false }); }
  if (q.act === 'cue') send({ c: 'cue', d }); if (q.act === 'key') send({ c: 'key', d, on: !D.key });
  if (q.act === 'sync') { const o = S.d[1 - d]; if (o.id) send({ c: 'sync', d, on: !D.sync, fold: DJ.tempoGap(song(o.id).bpm * o.rate, song(D.id).bpm).fold }); }
  if (q.act === 'half') send({ c: 'loopsize', d, x: .5 }); if (q.act === 'dbl') send({ c: 'loopsize', d, x: 2 }); if (q.act === 'exit') send({ c: 'unloop', d });
  if (q.loop) send(D.loop && D.loop.beats === +q.loop ? { c: 'unloop', d } : { c: 'loop', d, beats: +q.loop }); if (q.jump) send({ c: 'beatjump', d, n: +q.jump }); if (q.hot) send({ c: 'seek', d, beat: +q.hot, q: 1 });
});
for (const b of $$('[data-brake]')) { const d = +b.dataset.brake, on = v => { b.classList.toggle('on', v); send({ c: 'brake', d, on: v }); }; b.addEventListener('pointerdown', v => { if (learning) return; b.setPointerCapture(v.pointerId); on(true); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => learning || on(false)); b.addEventListener('contextmenu', v => v.preventDefault()); }
for (const b of $$('[data-roll]')) { const d = +b.closest('.deck').dataset.d; b.style.touchAction = 'none'; b.addEventListener('pointerdown', v => { if (learning) return; b.setPointerCapture(v.pointerId); b.classList.add('on'); send({ c: 'roll', d, beats: +b.dataset.roll }); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { b.classList.remove('on'); send({ c: 'unroll', d }); }); b.addEventListener('contextmenu', v => v.preventDefault()); }
[0, 1].forEach(d => el('s' + d).addEventListener('click', v => { if (learning || !S || !S.d[d].id) return; const r = v.target.getBoundingClientRect(), s = song(S.d[d].id); send({ c: 'seek', d, beat: Math.floor(((v.clientX - r.left) / r.width * s.len - s.o) / s.spb), q: 1 }); }));

let paused = false;
el('go').onclick = async () => {
  if (learning) return;
  if (dj.on && dj.phase !== 'done') { paused = !paused; if (paused) await ctx.suspend(); else await ctx.resume(); dirty = true; return; }
  paused = false; const p = ensure(); dj.say('Warming up'); dirty = true; await p; send({ c: 'give' }); send([0, 1].map(d => ({ c: 'pause', d }))); send(DEF.map((v, i) => ({ c: 'ai', i, v }))); metro(false); await dj.start(); dirty = true;
};
el('now').onclick = () => learning || dj.mixNow(); el('another').onclick = () => learning || dj.another(); el('skip').onclick = () => learning || dj.skip();
$$('#len button').forEach(b => b.onclick = () => { if (learning) return; $$('#len button').forEach(x => x.classList.toggle('on', x === b)); dj.setOpt({ len: +b.dataset.v }); });
el('bold').oninput = e => dj.setOpt({ bold: +e.target.value });
const setVibe = v => { dj.setVibe(v); $$('#vibe button').forEach(x => x.classList.toggle('on', x.dataset.v === v)); $$('#len button').forEach(x => x.classList.toggle('on', +x.dataset.v === dj.opt.len)); el('bold').value = dj.opt.bold; ver++; dirty = true; prefetch(); };
$$('#vibe button').forEach(b => b.onclick = () => learning || setVibe(b.dataset.v));
const setView = v => { document.body.classList.toggle('simple', v === 'simple'); document.body.classList.toggle('full', v === 'full'); $$('#view button').forEach(x => x.classList.toggle('on', x.dataset.v === v)); try { localStorage.setItem('djview', v); } catch (e) { } ver++; dirty = true; };
$$('#view button').forEach(b => b.onclick = () => learning || setView(b.dataset.v)); try { if (localStorage.getItem('djview') === 'full') setView('full'); } catch (e) { }

/* ---------- learn mode ---------- */
let learning = false; el('learn').onclick = () => { learning = !learning; el('learn').classList.toggle('on', learning); el('learn').setAttribute('aria-pressed', learning); document.body.classList.toggle('learn', learning); tip(learning ? 'Tap any control and I’ll tell you what it does. Nothing will change while this is on.' : ''); };
const tip = t => { el('tip').hidden = !t; el('tip').textContent = t; };
document.addEventListener('pointerdown', e => { if (!learning) return; const t = e.target.closest('[data-tip]'); if (t) { e.preventDefault(); tip(t.dataset.tip); } }, true);
document.addEventListener('focusin', e => { if (learning && e.target.dataset.tip) tip(e.target.dataset.tip); });

/* ---------- song list ---------- */
let crateKey = '', fixing = null, dragging = null, clickOn = false; const node = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const btn = (t, f, off, lab, tip) => { const b = node('button', '', t); b.disabled = !!off; if (lab) b.setAttribute('aria-label', lab); if (tip) b.dataset.tip = tip; b.onclick = () => { if (!learning) { f(b); ver++; crate(); } }; return b; };
const KEYS = Object.fromEntries([...'123456789'].concat('10', '11', '12').flatMap((n, i) => [[n + 'A', ['A flat minor', 'E flat minor', 'B flat minor', 'F minor', 'C minor', 'G minor', 'D minor', 'A minor', 'E minor', 'B minor', 'F sharp minor', 'D flat minor'][i]], [n + 'B', ['B major', 'F sharp major', 'D flat major', 'A flat major', 'E flat major', 'B flat major', 'F major', 'C major', 'G major', 'D major', 'A major', 'E major'][i]]]));
function crate() {
  if (dragging) return; const live = S && dj.on ? S.d[dj.live].id : null, mixing = dj.phase === 'mixing', full = document.body.classList.contains('full'), mine = mineIds(), key = [dj.queue, live, dj.on, mixing, full, ver, fixing, S && S.d.map(x => x.play)].join('|'); if (key === crateKey) return; crateKey = key;
  const line = (live ? [live] : []).concat(dj.queue), rest = Object.keys(LIB).filter(x => !line.includes(x)), left = rest.filter(x => !LIB[x].demo), demos = rest.filter(x => LIB[x].demo), out = [];
  const row = id => {
    const s = LIB[id], i = dj.queue.indexOf(id), r = node('div', 'sg'), w = node('div', 'rw'), tx = node('div'), bt = node('div', 'bt'), lock = mixing && i === 0; r.dataset.id = id;
    if (i >= 0) { const g = node('button', 'gr'); g.setAttribute('aria-label', `Move ${s.title}. Use the arrow keys or drag.`); g.disabled = lock; g.dataset.tip = 'Drag to change the order.'; g.onpointerdown = v => dragStart(v, r, g); g.onkeydown = v => { const d = { ArrowUp: -1, ArrowDown: 1 }[v.key], q = dj.queue.slice(), j = i + d; if (!d || j < (mixing ? 1 : 0) || j >= q.length) return; v.preventDefault(); [q[i], q[j]] = [q[j], q[i]]; dj.setQueue(q); ver++; crate(); const n = $(`.sg[data-id="${CSS.escape(id)}"] .gr`); if (n) n.focus(); }; w.append(g); } else w.append(node('i'));
    tx.append(node('b', '', s.title)); const st = id === live ? 'Playing now' : i === 0 && dj.on ? 'Up next' : ''; const sub = node('span', 's', [s.artist, s.bpm ? `${(+s.bpm.toFixed(1))} BPM` : '', full ? s.key : '', full && s.dur ? fmt(s.dur) : '', st].filter(Boolean).join(', ')); tx.append(sub); if (s.link) { const a = node('a', '', 'Audius'); a.href = s.link; a.target = '_blank'; a.rel = 'noopener'; sub.append(', ', a); }
    const w2 = !s.demo && !s.steady ? 'Its speed drifts, so I’ll cut or echo instead of blending.' : !s.demo && s.sharp < .5 ? 'I’m not sure about this BPM.' : full && !s.demo && !s.keySure ? 'I’m not sure about this key.' : ''; if (w2) tx.append(node('span', 's warn', w2)); w.append(tx, bt);
    if (full) { if (!s.demo) bt.append(btn(fixing === id ? 'Close' : 'Fix', () => { fixing = fixing === id ? null : id; if (!fixing) metro(false); }, 0, `Fix ${s.title}`, 'Correct the BPM, beats or key if I got them wrong.')); if (dj.on && id !== live && i !== 0) bt.append(btn('Play next', () => { dj.playNext(id); }, mixing)); if (!dj.on) for (const d of [0, 1]) bt.append(btn('Deck ' + L2[d], () => toDeck(d, id), S && S.d[d].play)); }
    if (i >= 0) bt.append(btn(full ? 'Remove' : '×', () => { dj.drop(id); prefetch(); }, lock, `Take ${s.title} out of line`)); else if (id !== live) { bt.append(btn('Add', () => { dj.add([id]); prefetch(); })); if (!s.demo) bt.append(btn('Delete', () => { delete LIB[id]; delete blobs[id]; if (!s.aid) shelf.del(id); picks(); }, S && S.d.some(d => d.id === id), `Delete ${s.title} from this browser`)); }
    r.append(w); if (fixing === id && full) r.append(fixer(s)); return r;
  };
  for (const id in busy) { const r = node('div', 'sg'), w = node('div', 'rw'), t = node('div'); w.append(node('i'), t); t.append(node('b', '', busy[id].title), node('span', 's' + (busy[id].err ? ' warn' : ''), busy[id].err || (prog[id] ? `Listening, ${Math.round(prog[id] * 100)}%` : busy[id].aid ? 'Waiting to download' : 'Waiting to listen'))); if (!busy[id].err) busy[id].el = t.lastChild; if (busy[id].err) w.append(btn('Dismiss', () => { delete busy[id]; })); r.append(w); out.push(r); }
  out.push(...line.map(row)); if (!line.length && !Object.keys(busy).length) out.push(node('p', 'note', 'Nothing in line. Add songs to start a set.'));
  if (left.length) out.push(node('h3', '', 'Not in line'), ...left.map(row)); if (demos.length && (full || !mine.length)) out.push(node('h3', '', 'Demo songs'), ...demos.map(row)); el('crate').replaceChildren(...out);
}
async function toDeck(d, id) { await ensure(); dj.say(`Loading ${song(id).title}`); dirty = true; try { await host.load(d, id); dj.say(`${song(id).title} is on deck ${L2[d]}`, 'Press Play on the deck, or Start to let me mix.'); } catch (e) { dj.say(`I couldn’t load ${song(id).title}`); } dirty = true; }
/* drag to reorder */
function dragStart(v, r, g) {
  if (learning || g.disabled) return; v.preventDefault(); g.setPointerCapture(v.pointerId); dragging = r; r.classList.add('drag'); const rows = () => $$('.sg', el('crate')).filter(x => dj.queue.includes(x.dataset.id) && !$('.gr', x).disabled);
  g.onpointermove = e => { const l = rows(), me = l.indexOf(r); for (const x of [l[me - 1], l[me + 1]]) { if (!x) continue; const b = x.getBoundingClientRect(), m = b.top + b.height / 2, before = r.compareDocumentPosition(x) & 4; if (before && e.clientY > m) r.before(x); else if (!before && e.clientY < m) r.after(x); } };   // move the neighbor, not the row you're holding, or the drag gets dropped
  const end = () => { g.onpointermove = null; dragging = null; r.classList.remove('drag'); const q = $$('.sg', el('crate')).map(x => x.dataset.id).filter(x => dj.queue.includes(x)); if (q.join() !== dj.queue.join()) { dj.setQueue(q); prefetch(); } ver++; crate(); }; g.onpointerup = end; g.onpointercancel = end;
}

/* ---------- fix a song I got wrong ---------- */
const metro = on => { clickOn = on; send({ c: 'click', on }); }; let taps = [];
function regrid(s, bpm, off, keep) {
  const spb = 60 / bpm; off = ((off % (4 * spb)) + 4 * spb) % (4 * spb); const n = DJ.finish(DJ.structure(s.pack, bpm, off, s.dur0, keep ? { ph: s.ph } : null)); Object.assign(s, n, { sharp: 1, steady: s.steady }); own(s); save(s);
  const g = { bpm: s.bpm, spb: s.spb, off: s.o, beats: s.beats }; send(Object.assign({ c: 'grid', id: s.id }, g)); post({ grid: g, id: s.id }); shown.fill(null); dj.replan = true; ver++; dirty = true;
}
function fixer(s) {
  const f = node('div', 'fix'), num = node('input'); num.type = 'number'; num.id = 'fixbpm'; num.step = '.1'; num.min = 50; num.max = 220; num.value = +s.bpm.toFixed(2); num.setAttribute('aria-label', 'BPM'); num.onchange = () => { const v = +num.value; if (v >= 50 && v <= 220) regrid(s, v, s.off); crate(); };
  const sel = node('select'); sel.id = 'fixkey'; sel.setAttribute('aria-label', 'Key'); for (const k in KEYS) { const o = node('option', '', `${k}, ${KEYS[k]}`); o.value = k; o.selected = k === s.key; sel.append(o); } sel.onchange = () => { s.key = sel.value; s.keyName = KEYS[s.key]; s.keySure = true; save(s); dj.replan = true; ver++; crate(); };
  f.append(node('p', '', 'Play it with the click on. If the ticks don’t land on the beat, fix it here.'), btn(clickOn ? 'Click off' : 'Hear it with a click', async () => { metro(!clickOn); if (clickOn && !dj.on) { const d = S && S.d[0].play ? 1 : 0; if (!S || !S.d.some(x => x.id === s.id)) await toDeck(d, s.id); await ensure(); const k = S.d.findIndex(x => x.id === s.id); if (k >= 0) send({ c: 'grab', i: XF, v: k ? 1 : -1 }, { c: 'seek', d: k, beat: s.drop }, { c: 'play', d: k }); } }),
    node('span', 'lab', 'BPM'), num, btn('Half', () => s.bpm / 2 >= 50 && regrid(s, s.bpm / 2, s.off)), btn('Double', () => s.bpm * 2 <= 220 && regrid(s, s.bpm * 2, s.off)), btn('Tap the beat', b => { const t = performance.now(); if (taps.length && t - taps[taps.length - 1] > 2000) taps = []; taps.push(t); if (taps.length >= 6) { const m = 60000 * (taps.length - 1) / (t - taps[0]), h = [m, m / 2, m * 2].find(x => Math.abs(x / s.bpm - 1) < .04); regrid(s, Math.max(50, Math.min(220, h ? s.bpm : Math.round(m * 2) / 2)), s.off); } }, 0, '', 'Tap along at least 6 times.'),
    btn('Beat earlier', () => regrid(s, s.bpm, s.off - .01, 1)), btn('Beat later', () => regrid(s, s.bpm, s.off + .01, 1)), btn('Move the 1', () => regrid(s, s.bpm, s.off + 60 / s.bpm, 1), 0, '', 'The loud tick should be the first beat of every bar. This moves it over by one.'), node('span', 'lab', 'Key'), sel); return f;
}

/* ---------- adding songs ---------- */
const own = s => Object.assign(s, { spb: 60 / s.bpm * 44100, o: Math.round(s.off * 44100), len: Math.round(s.dur0 * 44100) }), save = s => s.aid ? null : shelf.put(Object.assign({}, s, { blob: blobs[s.id] }));
const queue1 = []; let working = false;
async function addFiles(files) { files = [...files].filter(f => /^audio\/|^video\/mp4/.test(f.type) || /\.(mp3|wav|m4a|flac|ogg|aac|aif|aiff)$/i.test(f.name)); if (!files.length) return; for (const f of files) { const id = 'u' + f.name + '|' + f.size; if (LIB[id]) { dj.add([id]); continue; } if (busy[id] && !busy[id].err) continue; busy[id] = await shelf.describe(f); queue1.push([id, async () => f]); } ver++; dirty = true; crate(); if (!working) work(); }
async function work() {
  working = true; while (queue1.length) {
    const it = queue1.shift(), id = it[0], go = i => i[2] || (i[2] = i[1](), i[2].catch(() => { }), i[2]); if (!busy[id]) continue; try {
      const p = go(it); if (queue1[0]) go(queue1[0]); const f = await p;   // fetch the next one while this one gets a listen
      const a = await shelf.decode(f); if (a.dur < 20) throw new Error('short'); if (a.dur > 1200) throw new Error('long'); const dur0 = a.L.length / 44100; let h; if (ears) h = await new Promise((ok, no) => { hearing[id] = { ok, no }; ears.postMessage({ listen: 1, id, L: a.L, R: a.R }, [a.L.buffer, a.R.buffer]); }); else h = DJ.finish(DJ.analyze(a.L, a.R)); delete hearing[id];
      const s = own(Object.assign(h, { title: busy[id].title, artist: busy[id].artist, id, dur0 }, busy[id].aid ? { aid: busy[id].aid, link: busy[id].link } : {})); if (busy[id].aid && busy[id].bpm && Math.min(...[1, .5, 2].map(x => Math.abs(h.bpm * x / busy[id].bpm - 1))) > .03) s.sharp = Math.min(s.sharp, .4); LIB[id] = s; blobs[id] = f; delete busy[id]; save(s); const first = mineIds().length === 1; if (first && !dj.on) dj.queue = dj.queue.filter(x => !LIB[x].demo); dj.add([id]); if (dj.on && first) dj.setQueue(dj.queue.filter((x, i) => !LIB[x].demo || i === 0 && dj.phase === 'mixing')), dj.manual = false; prefetch(); if (!dj.on) dj.line = ''; if (s.aid) picks(); results();
    } catch (e) { delete hearing[id]; if (!busy[id]) continue; busy[id].err = busy[id].aid && !['short', 'long'].includes(e.message) ? 'This one wouldn’t download. Try another version.' : e.message === 'short' ? 'Too short to mix. I need at least 20 seconds.' : e.message === 'long' ? 'Too long. I can take songs up to 20 minutes.' : 'I couldn’t read this file. It may be protected or a type this browser can’t play.'; }
    ver++; dirty = true;
  } working = false;
}
el('add').onclick = () => learning || el('files').click(); el('files').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
let dn = 0; addEventListener('dragenter', e => { if ([...(e.dataTransfer || {}).types || []].includes('Files')) { dn++; el('dropz').hidden = false; } }); addEventListener('dragleave', () => { if (--dn <= 0) { dn = 0; el('dropz').hidden = true; } }); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); dn = 0; el('dropz').hidden = true; if (e.dataTransfer) addFiles(e.dataTransfer.files); });
/* ---------- song search ---------- */
let found = [], lookup = 0; const gen = {};
const picks = () => { try { localStorage.setItem('djpicks', JSON.stringify(mineIds().filter(i => LIB[i].aid).map(i => LIB[i].aid).slice(-40))); } catch (e) { } };
function addSong(t) { if (LIB[t.id]) { dj.add([t.id]); prefetch(); } else if (!busy[t.id] || busy[t.id].err) { busy[t.id] = Object.assign({}, t); prog[t.id] = 0; queue1.push([t.id, () => audius.download(t.aid, (p, n) => { const x = busy[t.id] && busy[t.id].el; if (x) x.textContent = p ? `Downloading, ${Math.round(p * 100)}%` : `Downloading, ${(n / 1e6).toFixed(1)} MB`; })]); if (!working) work(); } ver++; dirty = true; crate(); results(); }
/* what the next song has to blend with: the last one in line, or whatever's playing */
const anchor = () => { const q = dj.queue.filter(i => !LIB[i].demo), id = q[q.length - 1] || (S && dj.on ? S.d[dj.live].id : null); return id && !(LIB[id].demo && mineIds().length) ? LIB[id] : null; };
function results() {
  if (el('res').hidden) return; const a = anchor(), only = el('gm').checked && a; el('gmw').hidden = !a; const l = found.filter(t => !only || audius.fits(a, t)), out = l.map(t => { const r = node('div', 'sg'), w = node('div', 'rw'), x = node('div'), s = node('span', 's', [t.artist, t.bpm ? `${Math.round(t.bpm)} BPM` : '', fmt(t.dur)].filter(Boolean).join(', ')), inn = dj.queue.includes(t.id) || busy[t.id] && !busy[t.id].err || S && dj.on && S.d[dj.live].id === t.id; x.append(node('b', '', t.title), s); if (!inn && a && audius.fits(a, t)) s.append(', ', node('span', 'fit', 'good match')); w.append(x, btn(inn ? 'Added' : 'Add', () => addSong(t), inn, `Add ${t.title} by ${t.artist}`)); r.append(w); return r; });
  if (!l.length) out.push(node('p', 'note', found.length ? 'None of these are close enough to blend. Untick the box to see them all.' : 'Nothing came up. Try fewer words, or just the artist.')); el('rl').replaceChildren(...out);
}
const oops = e => { el('rl').replaceChildren(node('p', 'note', e && e.message === 'busy' ? 'Audius is getting too many searches. Wait a few seconds and try again.' : 'I couldn’t reach Audius. Check your connection and try again.')); };
el('sf').onsubmit = async e => { e.preventDefault(); const q = el('sq').value.trim(); if (learning || !q) return; const n = ++lookup; el('sq').blur(); el('res').hidden = false; el('rt').textContent = `Searching for ${q}`; el('rl').replaceChildren(); found = []; try { const f = await audius.search(q); if (n !== lookup) return; found = f; el('rt').textContent = q; results(); } catch (x) { if (n === lookup) oops(x); } };
el('rx').onclick = () => { if (!learning) { el('res').hidden = true; lookup++; } }; el('gm').onchange = results;
async function fill(name, g, b) { if (b.disabled) return; const t = b.textContent; b.disabled = true; b.textContent = 'Picking'; try { let l = gen[g] || (gen[g] = await audius.trending(g)); if (l.length < 25) l = gen[g] = l.concat((await audius.trending(g, 'allTime')).filter(x => !l.some(y => y.id === x.id))); const c = audius.crew(l.filter(x => !LIB[x.id] && !busy[x.id])); if (!c.length) throw new Error('down'); c.forEach(addSong); dj.say(`Getting ${c.length} ${name.toLowerCase()} songs`, 'You can press Start as soon as the first ones land.'); } catch (e) { dj.say('I couldn’t get songs from Audius', 'Check your connection and try again.'); } b.disabled = false; b.textContent = t; dirty = true; }
/* search only shows where the page is allowed to reach Audius */
async function openSearch() {
  if (!await audius.works()) return; el('find').hidden = false; el('n1').hidden = true; el('n2').hidden = false; el('paste').classList.add('both'); el('add').textContent = 'Add files'; el('add').classList.remove('addb'); const box = el('gens'); let old = []; try { old = JSON.parse(localStorage.getItem('djpicks') || '[]').filter(x => /^[A-Za-z0-9]+$/.test(x)); } catch (e) { }
  audius.GENRES.forEach(([n, g]) => { const b = node('button', '', n); b.onclick = () => learning || fill(n, g, b); b.dataset.tip = `Adds 6 popular ${n.toLowerCase()} songs that are close in speed.`; box.append(b); });
  if (old.length) { const b = node('button', 'addb', `Bring back my last ${old.length === 1 ? 'song' : old.length + ' songs'}`); b.onclick = async () => { if (learning) return; b.disabled = true; b.textContent = 'Finding them'; (await audius.tracks(old)).forEach(addSong); b.remove(); }; box.prepend(b); }
}
openSearch();

el('sort').onclick = () => { if (!learning) { dj.sort(); prefetch(); ver++; crate(); } };
el('paste').onclick = () => { if (!learning) { el('pl').hidden = !el('pl').hidden; if (!el('pl').hidden) el('plt').focus(); } };
el('plm').onclick = async () => {
  if (learning) return; const res = shelf.match(el('plt').value, mineIds().map(i => LIB[i])), box = el('plr'), online = !el('find').hidden, plm = el('plm'); box.replaceChildren(); if (!res.length) { box.append(node('p', 'note', 'Paste some song names first.')); return; }
  /* anything you don't have, look for on Audius */
  if (online) { plm.disabled = true; let n = 0; for (const x of res) { plm.textContent = `Looking, ${++n} of ${res.length}`; if (x.song) continue; try { const m = shelf.match(x.line, await audius.search(x.line.replace(/\s[-–—]\s/g, ' '), 25))[0]; if (m && m.song) { x.song = m.song; x.odd = m.odd; x.web = true; } } catch (e) { x.fail = true; } } plm.disabled = false; plm.textContent = 'Find them'; }
  for (const x of res) if (x.song) { const l = node('label'), c = node('input'); c.type = 'checkbox'; c.checked = !x.odd.length; c._s = x.song; c._w = x.web; l.append(c, node('span', '', `${x.song.title}${x.song.artist ? ', ' + x.song.artist : ''}${x.odd.length ? `. This might be a different version (${x.odd.join(', ')})` : ''}`)); box.append(l); }
  const miss = res.filter(x => !x.song); if (miss.length) box.append(node('p', 'note', `${online ? 'Couldn’t find' : 'Not in your songs yet'}: ${miss.map(x => x.line).join('; ')}`)); el('plq').hidden = !res.some(x => x.song);
};
el('plq').onclick = () => { if (learning) return; const c = $$('#plr input:checked'), ids = [...new Set(c.filter(x => !x._w).map(x => x._s.id))], live = S && dj.on ? S.d[dj.live].id : null; if (!c.length) return; if (ids.length) dj.setQueue(ids.filter(x => x !== live)); dj.manual = false; c.filter(x => x._w).forEach(x => addSong(x._s)); el('pl').hidden = true; prefetch(); ver++; crate(); };

/* ---------- drawing ---------- */
const shown = [null, null], text = (id, t) => { const e = el(id); if (e._t !== t) { e._t = t; e.textContent = t; } };
const HX = [['#ff6c47', '#ffb49f', '#fff3ee'], ['#669cff', '#a9c6ff', '#eef4ff']];
const fit = c => { const r = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); return [g, c.clientWidth, c.clientHeight]; };
const SEC = { Intro: '#4a4f54', Groove: '#7b8287', Verse: '#7b8287', Breakdown: '#5b6f6d', Build: '#a68a4e', Drop: '#d9dad4', Hook: '#d9dad4', Outro: '#4a4f54' };
function big(d) {
  const [g, w, h] = fit(el('w' + d)), D = S && S.d[d], id = D && D.id, W = waves[id]; g.fillStyle = '#151618'; g.fillRect(0, 0, w, h); const mid = w / 2;
  if (!W) { g.fillStyle = '#8d9296'; g.font = '600 15px "Barlow Semi Condensed",sans-serif'; g.fillText(`Deck ${L2[d]} is empty`, 16, h / 2 + 5); return; }
  const s = song(id), spp = D.rate * 44100 / 74, p = disp[d], C = HX[d], cy = h / 2, st = 2, x0 = mid - (p - s.o) / spp, bw = s.spb / spp;
  if (D.loop) { g.fillStyle = 'rgba(255,255,255,.17)'; const a = x0 + D.loop.a * bw; g.fillRect(a, 0, Math.max(2, (D.loop.b - D.loop.a) * bw), h); }
  for (let b = Math.max(0, Math.floor((p - s.o - mid * spp) / s.spb)); b <= s.beats && x0 + b * bw < w; b++) { const x = x0 + b * bw; g.fillStyle = (b - s.ph) % 32 === 0 ? '#e8e8e2' : b % 4 === 0 ? '#74797d' : '#3a3e41'; g.fillRect(x, b % 4 ? h - 8 : 0, (b - s.ph) % 32 ? 1 : 2, b % 4 ? 8 : h); }
  const lo = new Path2D(), mi = new Path2D(), hi = new Path2D();
  for (let x = 0; x < w; x += st) { const a = Math.floor((p + (x - mid) * spp) / 256), e = Math.floor((p + (x + st - mid) * spp) / 256); if (e < 0) continue; let l = 0, m = 0, t = 0; for (let k = Math.max(0, a); k <= e; k++) { const j = k * 3; if (W[j] > l) l = W[j]; if (W[j + 1] > m) m = W[j + 1]; if (W[j + 2] > t) t = W[j + 2]; } const H = (cy - 8) / 255; lo.rect(x, cy - l * H, st - .4, l * H * 2); mi.rect(x, cy - m * H * .8, st - .4, m * H * 1.6); hi.rect(x, cy - t * H * .5, st - .4, t * H); }
  g.fillStyle = C[0]; g.fill(lo); g.fillStyle = C[1]; g.fill(mi); g.fillStyle = C[2]; g.fill(hi);
  g.font = '600 14px "Barlow Semi Condensed",sans-serif';
  const flag = (beat, t) => { const x = x0 + beat * bw; if (x > w || x < -140) return; const q = g.measureText(t).width + 12; g.fillStyle = '#fff'; g.fillRect(x, 0, 3, h); g.fillRect(x, 0, q, 20); g.fillStyle = '#151618'; g.fillText(t, x + 7, 15); };
  if (dj.on && dj.plan) { if (d === dj.live && dj.phase === 'playing') flag(dj.plan.exit - dj.plan.lead, dj.plan.name + ' starts'); if (d !== dj.live && dj.phase === 'playing' && !D.play) flag(dj.plan.cue, 'Comes in here'); }
  g.fillStyle = '#fff'; g.fillRect(mid - 1, 0, 2, h);
}
function small(d) {
  const [g, w, h] = fit(el('s' + d)), D = S && S.d[d], id = D && D.id, W = waves[id]; g.fillStyle = '#151618'; g.fillRect(0, 0, w, h); if (!W) return; const s = song(id), n = s.len / 256, H = h - 7, bx = b => (s.o + b * s.spb) / s.len * w;
  for (const x of s.sections) { g.fillStyle = SEC[x.name] || '#777'; g.fillRect(bx(x.at), h - 5, bx(x.at + x.beats) - bx(x.at) - 1, 5); }
  g.beginPath(); for (let x = 0; x < w; x += 2) { const a = Math.floor(x / w * n), e = Math.floor((x + 2) / w * n); let m = 0; for (let k = a; k < e; k += 2) m = Math.max(m, W[k * 3], W[k * 3 + 1]); g.rect(x, H - m / 255 * H, 1.5, m / 255 * H); } g.fillStyle = HX[d][0]; g.fill();
  const x = disp[d] / s.len * w; g.fillStyle = 'rgba(21,22,24,.62)'; g.fillRect(0, 0, x, H); g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 3, h);
}
let lastT = performance.now(), mineKey = '';
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(100, now - lastT); lastT = now;
  if (S) for (let d = 0; d < 2; d++) { const D = S.d[d], run = D.play && !!ctx && ctx.state === 'running', est = D.pos + (run ? Math.min(120, now - S.t) * 44.1 * D.rate : 0) - (run ? (ctx.outputLatency || 0) * 44100 : 0); if (run) disp[d] += dt * 44.1 * D.rate; const e = est - disp[d]; disp[d] += Math.abs(e) > 6000 || !run ? e : e * .08; }
  for (let d = 0; d < 2; d++) { big(d); small(d); }
  if (S) for (let i = 0; i < 3; i++) el('m' + i).style.transform = `scaleY(${Math.min(1, Math.pow((S.hold || [0, 0, 0])[i], .7)).toFixed(3)})`;
  if (!dirty) return; dirty = false;
  text('line', paused ? 'Paused' : dj.line || 'Press Start and I’ll do the mixing'); text('sub', paused ? 'Press Resume to pick up right here.' : dj.line ? dj.sub : mineIds().length ? 'Your songs are sorted and ready.' : 'Four demo songs are loaded. Add your own below whenever you like.');
  text('go', dj.on ? paused ? 'Resume' : 'Pause' : dj.phase === 'done' ? 'Start again' : 'Start the mix');
  const can = dj.on && dj.phase === 'playing' && !!dj.plan && !paused, bl = dj.beatsLeft(); el('now').disabled = !can || bl < 12; el('another').disabled = !can || bl < 5; el('skip').disabled = !can || bl < 26; crate(); if (!S) return;
  for (const e of ctl) { const i = +e.dataset.i, p = pend[i]; if (hold && hold.e === e) continue; if (p && now - p[1] < 160) continue; paint(e, S.v[i]); e.classList.toggle('own', !!S.own[i] && dj.on); }
  for (const b of $$('[data-kill]')) b.classList.toggle('on', S.v[b.dataset.kill] < .02);
  for (const b of $$('[data-eb]')) { const t = { .5: '½ beat', 1: '1 beat', 2: '2 beats' }[S.d[b.dataset.eb].eb]; if (b.textContent !== t) b.textContent = t; }
  el('lim').classList.toggle('hot', now - S.hot < 250);
  const own = dj.on ? S.own.map((o, i) => o ? i : -1).filter(i => i >= 0) : [], mk = own.join(); if (mk !== mineKey) { mineKey = mk; el('mine').innerHTML = own.length ? `<span class="lab">You’re in charge of</span>${own.map(i => `<button data-give="${i}" aria-label="Give back">${i === XF ? 'Crossfader' : i === MASTER ? 'Master' : i === RISER ? 'Riser' : ({ gain: 'Gain', hi: 'High', mid: 'Mid', low: 'Bass', filt: 'Filter', vol: 'Volume', echo: 'Echo', tempo: 'Tempo', rev: 'Reverb', flg: 'Flanger' })[NAMES[i % ST]] + ' ' + L2[i / ST | 0]} ×</button>`).join('')}<button data-give="all" class="on">Give it back</button>` : '<span class="lab">The AI has every control. Touch one to take it.</span>'; }
  for (let d = 0; d < 2; d++) {
    const D = S.d[d], s = song(D.id), box = $(`.deck[data-d="${d}"]`); if (shown[d] !== D.id) { shown[d] = D.id; el('hc' + d).innerHTML = s ? s.cues.map(c => `<button data-hot="${c.beat}" data-tip="Jumps straight to ${c.name.toLowerCase()} on the beat.">${c.name}</button>`).join('') : ''; }
    text('ti' + d, s ? s.title : 'Empty'); text('et' + d, s ? s.title : 'Empty'); if (!s) { text('es' + d, 'Add a song to load it'); continue; } const sec = [...s.sections].reverse().find(x => D.beat >= x.at - .01);
    text('bp' + d, (s.bpm * D.rate).toFixed(1)); text('ke' + d, s.key); text('se' + d, sec ? sec.name : '–'); text('es' + d, `${(s.bpm * D.rate).toFixed(0)} BPM, ${sec ? sec.name.toLowerCase() : 'start'}, ${fmt((s.beats - D.beat) * 60 / (s.bpm * D.rate))} left`); text('le' + d, D.loop ? 'Loop' : fmt((s.beats - D.beat) * 60 / (s.bpm * D.rate))); text('te' + d, `${D.rate >= 1 ? '+' : '−'}${Math.abs((D.rate - 1) * 100).toFixed(1)}%`);
    const pb = $('.play', box); if (pb._p !== D.play) { pb._p = D.play; pb.textContent = D.play ? 'Pause' : 'Play'; pb.classList.toggle('go', D.play); } $('[data-act=sync]', box).classList.toggle('on', D.sync); $('[data-act=key]', box).classList.toggle('on', D.key);
    for (const b of $$('[data-loop]', box)) b.classList.toggle('on', !!D.loop && !D.roll && D.loop.beats === +b.dataset.loop); for (const a of ['half', 'dbl', 'exit']) $(`[data-act=${a}]`, box).disabled = !D.loop;
  }
}

/* ---------- sound checks ---------- */
el('run').onclick = () => {
  if (learning) return; const list = el('cks'), btn = el('run'); btn.disabled = true; btn.textContent = 'Making the songs'; list.replaceChildren(); let ok = 0, n = 0;
  const row = r => { n++; ok += r.ok; btn.textContent = `Checking, ${n} of 9`; const li = document.createElement('li'), em = document.createElement('em'), dv = document.createElement('div'), b = document.createElement('b'), sp = document.createElement('span'); em.textContent = r.ok ? 'Pass' : 'Fail'; if (!r.ok) em.style.color = 'var(--a)'; b.textContent = r.name; sp.textContent = r.note; dv.append(b, sp); li.append(em, dv); list.append(li); };
  const end = err => { btn.disabled = false; btn.textContent = err ? 'It stopped. Try again' : `${ok} of ${n} passed. Run again`; };
  let w; try { w = new Worker('worker.js'); } catch (e) { end(1); return; } w.onmessage = e => { if (e.data.r) row(e.data.r); if (e.data.done) { end(e.data.err); w.terminate(); } }; w.onerror = () => { end(1); w.terminate(); }; w.postMessage({ checks: 1 });
};
requestAnimationFrame(frame);
(async () => { await shelf.open(); for (const x of await shelf.all()) { const { blob, ...s } = x; if (!blob || !s.pack) continue; blobs[s.id] = blob; LIB[s.id] = own(s); } const m = mineIds(); if (m.length) dj.queue = DJ.order(m, dj.vibe); ver++; crate(); prefetch(); if (!m.length) SONGS.slice(2).forEach(s => need(s.id)); })();
}
