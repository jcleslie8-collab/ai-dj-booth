/* Song search. Talks to Audius, a free streaming service that lets other sites play its songs.
   Songs stay in memory for this visit only. We remember which ones you picked, never the audio. */
(function (G) {
'use strict';
const API = 'https://api.audius.co/v1', APP = 'app_name=AIDJBooth';
const N = { 'C': 0, 'B SHARP': 0, 'D FLAT': 1, 'C SHARP': 1, 'D': 2, 'E FLAT': 3, 'D SHARP': 3, 'E': 4, 'F FLAT': 4, 'F': 5, 'E SHARP': 5, 'G FLAT': 6, 'F SHARP': 6, 'G': 7, 'A FLAT': 8, 'G SHARP': 8, 'A': 9, 'B FLAT': 10, 'A SHARP': 10, 'B': 11, 'C FLAT': 11 }, MAJ = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1], MIN = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];
const camelot = k => { const m = /^([A-G](?: flat| sharp)?) (major|minor)$/i.exec(k || ''); if (!m) return ''; const n = N[m[1].toUpperCase()]; return n === undefined ? '' : m[2].toLowerCase() === 'major' ? MAJ[n] + 'B' : MIN[n] + 'A'; };
const tidy = t => ({ id: 'a' + t.id, aid: t.id, title: String(t.title || 'Untitled').trim(), artist: String(t.user && t.user.name || '').trim(), bpm: +t.bpm || 0, key: camelot(t.musical_key), dur: +t.duration || 0, plays: +t.play_count || 0, link: /^\/[^/]/.test(t.permalink || '') ? 'https://audius.co' + t.permalink : 'https://audius.co' });
const ok = t => t && /^[A-Za-z0-9]+$/.test(t.id) && t.is_streamable !== false && !t.is_stream_gated && !t.is_delete && !(t.access && t.access.stream === false) && t.duration >= 60 && t.duration <= 720;
async function get(path, ms = 12000) { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}${APP}`, { signal: c.signal }); if (!r.ok) throw new Error(r.status === 429 ? 'busy' : 'down'); return (await r.json()).data; } finally { clearTimeout(k); } }
const list = d => { const seen = new Set(); return (Array.isArray(d) ? d : []).filter(ok).map(tidy).filter(t => { const k = (t.artist + t.title).toLowerCase(); return !seen.has(k) && seen.add(k); }); };
const search = (q, n = 40) => get(`/tracks/search?query=${encodeURIComponent(q)}&limit=${n}`).then(list);
const trending = (genre, time = 'month') => get(`/tracks/trending?limit=100&time=${time}${genre ? `&genre=${encodeURIComponent(genre)}` : ''}`).then(list);
const tracks = ids => Promise.all(ids.map(i => get(`/tracks/${encodeURIComponent(i)}`).then(t => list([t])[0]).catch(() => null))).then(x => x.filter(Boolean));
/* the whole song as one file, with progress */
async function download(aid, say) { const r = await fetch(`${API}/tracks/${encodeURIComponent(aid)}/stream?${APP}`); if (!r.ok) throw new Error('down'); const all = +r.headers.get('content-length') || 0; if (!r.body || !r.body.getReader) return r.blob(); const rd = r.body.getReader(), out = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; if (say) say(all ? n / all : 0, n); } if (n < 100000) throw new Error('down'); return new Blob(out, { type: 'audio/mpeg' }); }
/* does this one blend with that one? */
const fits = (a, b) => !!(a && b && a.bpm && b.bpm && a.key && b.key) && Math.abs(G.DJ.tempoGap(a.bpm, b.bpm).pct) <= 6 && G.DJ.keyMatch(a.key, b.key).ok > 0;
/* pick a handful that sit close in speed, so the AI can really blend them */
function crew(songs, n = 6) {
  const c = songs.filter(s => s.bpm > 60 && s.key && s.dur >= 100 && s.dur <= 420); let best = [], bs = -1;
  for (const a of c) { const near = c.filter(s => Math.abs(G.DJ.tempoGap(s.bpm, a.bpm).pct) < 3.5); if (near.length < 2) continue; const got = [a], by = new Set([a.artist]); let sc = 0; while (got.length < n) { const l = got[got.length - 1]; let p = null, ps = -1; for (const s of near) { if (got.includes(s) || by.has(s.artist)) continue; const v = G.DJ.keyMatch(l.key, s.key).ok * 1.5 + Math.log10(10 + s.plays) * .5 + Math.random() * .8; if (v > ps) { ps = v; p = s; } } if (!p) break; got.push(p); by.add(p.artist); sc += ps; } const v = sc + got.length * 4; if (v > bs) { bs = v; best = got; } }
  return best.length > 2 ? best : songs.filter(s => s.dur >= 90 && s.dur <= 420).slice(0, n);
}
const works = () => get('/tracks/search?query=house&limit=1', 7000).then(d => Array.isArray(d)).catch(() => false);
G.DJ.audius = { search, trending, tracks, download, fits, crew, works, camelot, GENRES: [['House', 'House'], ['Tech house', 'Tech House'], ['Hip-hop', 'Hip-Hop/Rap'], ['R&B', 'R&B/Soul'], ['Pop', 'Pop'], ['Disco', 'Disco'], ['Drum & bass', 'Drum & Bass'], ['Techno', 'Techno']] };
})(globalThis);
