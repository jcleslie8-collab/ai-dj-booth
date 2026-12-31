/* Your songs. Reads files, remembers them in this browser, and reads artist and title from the file. */
(function (G) {
'use strict';
const SR = 44100; let db = null;
const open = () => new Promise(r => { try { const q = indexedDB.open('ai-dj-booth', 1); q.onupgradeneeded = () => q.result.createObjectStore('songs', { keyPath: 'id' }); q.onsuccess = () => r(db = q.result); q.onerror = () => r(null); } catch (e) { r(null); } });
const op = (mode, f) => new Promise(r => { if (!db) return r(null); try { const q = f(db.transaction('songs', mode).objectStore('songs')); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch (e) { r(null); } });
async function tags(file) {
  const out = {}; try {
    const h = new Uint8Array(await file.slice(0, 10).arrayBuffer()); if (h[0] !== 73 || h[1] !== 68 || h[2] !== 51) return out; const sz = (h[6] << 21) | (h[7] << 14) | (h[8] << 7) | h[9], v = h[3], b = new Uint8Array(await file.slice(10, 10 + Math.min(sz, 400000)).arrayBuffer());
    let p = 0; while (p + 10 < b.length && b[p]) { const id = String.fromCharCode(...b.slice(p, p + 4)), n = v === 4 ? (b[p + 4] << 21) | (b[p + 5] << 14) | (b[p + 6] << 7) | b[p + 7] : (b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]; if (n <= 0) break; const d = b.slice(p + 10, p + 10 + n); if (id === 'TIT2' || id === 'TPE1') { const t = new TextDecoder(['iso-8859-1', 'utf-16', 'utf-16be', 'utf-8'][d[0]] || 'utf-8').decode(d.slice(1)).replace(/\0/g, ' ').trim(); if (t) out[id === 'TIT2' ? 'title' : 'artist'] = t; } p += 10 + n; }
  } catch (e) { } return out;
}
const clean = n => n.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ').replace(/^\d{1,3}[\s.-]+(?=\D)/, '').replace(/\s*[\[(](official|audio|video|lyrics?|hq|hd|320)[^\])]*[\])]/gi, '').replace(/\s+/g, ' ').trim();
async function describe(file) { const t = await tags(file), n = clean(file.name), m = n.split(/\s[-–—]\s/); return { title: t.title || (m.length > 1 ? m.slice(1).join(' - ') : n) || 'Untitled', artist: t.artist || (m.length > 1 ? m[0] : '') }; }
async function decode(blob) { const O = G.OfflineAudioContext || G.webkitOfflineAudioContext, c = new O(2, 1, SR), a = await blob.arrayBuffer(), d = await new Promise((r, x) => { const p = c.decodeAudioData(a, r, x); if (p && p.catch) p.catch(x); }); const L = d.getChannelData(0).slice(), R = (d.numberOfChannels > 1 ? d.getChannelData(1) : d.getChannelData(0)).slice(); return { L, R, dur: d.duration }; }
/* match a pasted line to your songs by shared words */
const words = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(w => w && !['feat', 'ft', 'the', 'a'].includes(w)), VER = ['remix', 'live', 'cover', 'edit', 'acoustic', 'instrumental', 'slowed', 'sped', 'mix', 'version', 'remaster'];
function match(text, songs) { return text.split('\n').map(l => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean).map(line => { const w = words(line); let best = null, bs = 0; for (const s of songs) { const t = words(s.artist + ' ' + s.title), tt = words(s.title), hit = w.filter(x => t.includes(x)).length, th = tt.filter(x => w.includes(x)).length / (tt.length || 1), sc = hit / Math.max(1, w.length) * .55 + th * .45; if (sc > bs) { bs = sc; best = s; } } if (bs < .62) return { line }; const a = words(best.artist + ' ' + best.title), odd = VER.filter(v => a.includes(v) !== w.includes(v)); return { line, song: best, odd }; }); }
G.DJ.shelf = { open, all: () => op('readonly', s => s.getAll()).then(x => x || []), put: x => op('readwrite', s => s.put(x)), del: id => op('readwrite', s => s.delete(id)), describe, decode, match };
})(globalThis);
