// Adds the invented posts in data/train/turns.tsv (kinds, feelings, text) to the end of all3.json, and their kinds to moves.json. After a change of turns.tsv, start from a copy of these two files without the posts.
import { readFileSync, writeFileSync } from 'node:fs'; import { tokens } from './tokens.mjs'; import { look } from '../hand-net.js';
const P = new URL('../../.codinger/net/', import.meta.url), rd = f => JSON.parse(readFileSync(new URL(f, P))), D = rd('all3.json'), M = rd('moves.json');
const ACTS = 'asks informs argues objects urges tells plays praises criticizes connects reflects'.split(' '), TONES = 'warm amused hopeful critical angry sarcastic worried sad mixed neutral'.split(' ');
if (D.some(r => r.g === 'turns')) { console.log('The posts are already in all3.json.'); process.exit(); }
const at = (names, list) => list.split(',').map(x => { const i = names.indexOf(x); if (i < 0) throw new Error(`Unknown label: ${x}`); return i; }), count = {};
for (const l of readFileSync(new URL('../data/train/turns.tsv', import.meta.url), 'utf8').trim().split('\n')) {
  const [a, s, text] = l.split('\t'), does = at(ACTS, a), sounds = at(TONES, s); M[D.length] = [does]; count[TONES[sounds[0]]] = (count[TONES[sounds[0]]] || 0) + 1;
  D.push({ set: 'own', g: 'turns', y: null, at: [does, sounds], text, t: tokens(text), x: look(text).x });
}
writeFileSync(new URL('all3.json', P), JSON.stringify(D)); writeFileSync(new URL('moves.json', P), JSON.stringify(M)); console.log(D.length, count);
