/* Heavy work happens here so the screen never freezes: making and listening to songs, silent tests, sound checks. */
importScripts('engine.js', 'songs.js', 'analyze.js', 'brain.js', 'checks.js');
const cache = {}, reply = t => { cache[t.id] = t; const c = Object.assign({}, t, { L: t.L.slice(), R: t.R.slice() }); postMessage({ t: c }, [c.L.buffer, c.R.buffer]); };
onmessage = async e => {
  const m = e.data, id = m.id;
  try {
    if (m.render) reply(DJ.render(m.render, p => postMessage({ p, id: m.render })));
    if (m.track) reply(DJ.toTrack(id, m.L, m.R, m.info));
    if (m.listen) { const r = DJ.finish(DJ.analyze(m.L, m.R, p => postMessage({ p, id }))); postMessage({ heard: r, id }); }
    if (m.grid && cache[id]) Object.assign(cache[id], m.grid);
    if (m.keep) for (const k in cache) if (!m.keep.includes(k)) delete cache[k];
    if (m.test) { const A = m.A, B = m.B, a = cache[A.id], b = cache[B.id]; postMessage({ tested: a && b ? DJ.pickClean(m.list, m.k, p => DJ.audition(a, b, A, B, p, m.live)) : null, id }); }
    if (m.checks) { const T = {}; for (const s of DJ.SONGS) T[s.id] = DJ.render(s.id); await DJ.runChecks(T, r => postMessage({ r })); postMessage({ done: 1 }); }
  } catch (x) { postMessage({ err: String(x && x.message || x), id: id || m.render, done: m.checks ? 1 : 0, tested: null }); }
};
