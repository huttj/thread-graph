// Every text as sentences, each with the 31 inputs and its words, for tuning the hand-made net.
import { readFileSync, writeFileSync } from 'node:fs';
import * as H from '../hand-net.js';
const src = readFileSync(new URL('../hand-net.js', import.meta.url), 'utf8');
const { WORDS, FIXED } = new Function(src.split('// Each hidden neuron:')[0].replace(/^export /gm, '') + ';return { WORDS, FIXED }')();
const P = new URL('../../.codinger/', import.meta.url), R = new URL('../', import.meta.url), rd = u => readFileSync(u, 'utf8').trim().split('\n');
const words = s => { // The same words as in look().
  const fixed = [...s.matchAll(FIXED)].map(m => [m.index, m.index + m[0].length]);
  const plain = [...s.matchAll(/https?:\/\/\S+|\bt\.co\/\S+|[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu)].filter(m => !/^(https?:|t\.co)/.test(m[0])).map(m => ({ key: m[0].toLowerCase().replace(/['’]/g, ''), a: m.index, z: m.index + m[0].length }));
  return plain.flatMap((w, i) => fixed.some(f => w.a >= f[0] && w.z <= f[1]) ? [] : [[w.key, +plain.slice(Math.max(0, i - 3), i).some(q => WORDS.not.has(q.key))]]);
};
const parts = t => { let at = 0; return H.sentences(t).map(s => { const x = t.slice(at, at + s.length); at += s.length; return x; }).filter(x => x.trim()).slice(0, 8).map(s => ({ x: H.look(s).x, w: words(s).slice(0, 60) })); };
const texts = [], old = JSON.parse(readFileSync(new URL('net/data.json', P))), K = {};
for (const f of ['agree', 'experience', 'idea', 'joke', 'link', 'object', 'other', 'question']) for (const l of rd(new URL(`data/train/${f}.txt`, R))) texts.push([l, f]);
for (const f of ['judge', 'long1', 'long2', 'mixed1', 'more1', 'more2', 'more3', 'more4', 'real1', 'real2', 'real3', 'words']) for (const l of rd(new URL(`data/train/${f}.tsv`, R))) { const [y, ...t] = l.split('\t'); texts.push([t.join(' '), y]); }
for (const f of ['test', 'test2']) for (const l of rd(new URL(`data/${f}.tsv`, R))) { const [y, ...t] = l.split('\t'); texts.push([t.join(' '), y]); }
for (const f of ['train', 'dev', 'test']) for (const l of rd(new URL(`public-data/goemotions/${f}.tsv`, P))) texts.push([l.split('\t')[0].replace(/\[(NAME|RELIGION)\]/g, 'Name'), '']);
for (const f of ['train', 'val']) rd(new URL(`public-data/tweeteval/${f}_text.txt`, P)).forEach(t => texts.push([t.replace(/@user/g, '@a').replace(/\\u2019/g, "'").replace(/\\u002c/g, ',').replace(/\\""/g, '"'), '']));
JSON.parse(readFileSync(new URL('real-replies.json', P))).filter(x => x.parent && !x.hasReplies).forEach(r => texts.push([r.text, '']));
for (const s of ['replies', 'feed']) for (const l of rd(new URL(`sample/${s}.jsonl`, P))) { const r = JSON.parse(l); if (r.text.trim()) texts.push([r.text, '']); }
if (texts.length !== old.length) throw new Error('the lists do not match');
// The thread that the user gave. Its labels have the act, the tone and the kind.
const A = H.ACTS, T6 = ['question', 'positive', 'negative', 'mixed', 'link', 'other'];
const given = ['third', 'fourth'].flatMap((dir, n) => {
  const tl = new Map(rd(new URL(`${dir}/labels.txt`, P)).map(l => l.split('\t')).map(([i, a, t, k]) => [+i, [a, t, k].map(x => x.trim().split('/'))]));
  return JSON.parse(readFileSync(new URL(`${dir}/rows.json`, P))).map((r, i) => { const [a, t, k] = tl.get(i), y = k.map(x => T6.indexOf(x)); if (y.includes(1) && y.includes(2) && !y.includes(3)) y.push(3); return { set: 'real', y, g: 'C' + (n + 1), kind: '', at: [a.map(x => A.indexOf(x)), t.map(x => H.TONES.indexOf(x))], s: parts(r.text) }; });
});
writeFileSync(new URL('net/texts.json', P), JSON.stringify(texts.map(t => t[0])));
writeFileSync(new URL('net/fancy.json', P), JSON.stringify({ lists: Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, [...v]])), inputs: H.INPUTS, W1: H.W1, W2: H.W2, acts: H.ACTS, tones: H.TONES, hidden: H.HIDDEN,
  rows: [...old.map((o, i) => ({ set: o.set, y: o.y, g: o.g, sure: o.sure, kind: texts[i][1], s: parts(texts[i][0]) })), ...given] }));
