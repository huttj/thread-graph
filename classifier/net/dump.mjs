// Turns every text into tokens and the 31 hand-made inputs. Training and the browser use the same functions.
import { readFileSync, writeFileSync } from 'node:fs';
import { look } from '../hand-net.js';
import { tokens } from './tokens.mjs';
const R = new URL('../', import.meta.url), P = new URL('../../.codinger/', import.meta.url), rd = u => readFileSync(u, 'utf8').trim().split('\n');
const K = ['question', 'positive', 'negative', 'mixed', 'link', 'other'], to = { question: 'question', agree: 'positive', object: 'negative', mixed: 'mixed', link: 'link', q: 'question', a: 'positive', o: 'negative', l: 'link' }, k6 = y => K.indexOf(to[y] || 'other');
const out = [], add = (set, text, y, more = {}) => out.push({ set, y, ...more, t: tokens(text), x: look(text).x });
for (const f of ['agree', 'experience', 'idea', 'joke', 'link', 'object', 'other', 'question']) for (const l of rd(new URL(`data/train/${f}.txt`, R))) add('own', l, [k6(f)]);
for (const f of ['judge', 'long1', 'long2', 'mixed1', 'more1', 'more2', 'more3', 'more4', 'real1', 'real2', 'real3', 'words']) for (const l of rd(new URL(`data/train/${f}.tsv`, R))) { const [y, ...t] = l.split('\t'); add('own', t.join(' '), [k6(y)]); }
for (const f of ['test', 'test2']) for (const l of rd(new URL(`data/${f}.tsv`, R))) { const [y, ...t] = l.split('\t'); add('invented-' + f, t.join(' '), [k6(y)]); }
for (const f of ['train', 'dev', 'test']) for (const l of rd(new URL(`public-data/goemotions/${f}.tsv`, P))) { const [t, e] = l.split('\t'); add('go', t.replace(/\[(NAME|RELIGION)\]/g, 'Name'), e.split(',').map(Number)); }
for (const f of ['train', 'val']) { const y = rd(new URL(`public-data/tweeteval/${f}_labels.txt`, P)); rd(new URL(`public-data/tweeteval/${f}_text.txt`, P)).forEach((t, i) => add('te', t.replace(/@user/g, '@a').replace(/\\u2019/g, "'").replace(/\\u002c/g, ',').replace(/\\""/g, '"'), [+y[i]])); }
const lab = rd(new URL('real-labels.txt', P))[0] && readFileSync(new URL('real-labels.txt', P), 'utf8').trim().split(/\s+/);
JSON.parse(readFileSync(new URL('real-replies.json', P))).filter(x => x.parent && !x.hasReplies).forEach((r, i) => { const l = lab[i].split('/'), y = [...new Set(l.map(k6))]; if (y.includes(1) && y.includes(2)) y.push(3); add('real', r.text, y, { g: 'A' + r.thread, media: +!!r.media }); });
const L = new Map(rd(new URL('sample/labels.tsv', P)).slice(1).map(l => l.split('\t')).map(([s, id, k, sure]) => [s + id, [k.split('/').map(x => K.indexOf(x)), +sure]]));
for (const s of ['replies', 'feed']) for (const l of rd(new URL(`sample/${s}.jsonl`, P))) { const r = JSON.parse(l), [y, sure] = L.get(s + r.id), z = [...y]; if (z.includes(1) && z.includes(2) && !z.includes(3)) z.push(3); if (r.text.trim()) add(s === 'feed' ? 'feed' : 'real', r.text, z, { g: 'B' + (r.thread || r.id), sure, media: +!!r.media }); }
writeFileSync(new URL('net/data.json', P), JSON.stringify(out));
console.log(out.reduce((o, x) => (o[x.set] = (o[x.set] || 0) + 1, o), {}));
