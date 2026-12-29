import { readFileSync, writeFileSync } from 'node:fs'; import { tokens } from './tokens.mjs'; import { look } from '../hand-net.js'; import { pieces } from './pieces.mjs';
const P = new URL('../../.codinger/net/', import.meta.url), D = JSON.parse(readFileSync(new URL('all.json', P))), out = {};
D.forEach((r, i) => { if (r.set === 'real') out[i] = pieces(r.text).map(p => { const s = r.text.slice(p.from, p.to); return { t: tokens(s), x: look(s).x, w: p.words }; }); });
writeFileSync(new URL('pieces.json', P), JSON.stringify(out)); const n = Object.values(out).map(x => x.length); console.log(n.length, 'posts; with more than one part:', n.filter(x => x > 1).length, 'more than three:', n.filter(x => x > 3).length);
