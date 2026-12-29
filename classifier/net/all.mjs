// All texts with their tokens, hand-made inputs and labels, for the teacher and the student.
import { readFileSync, writeFileSync } from 'node:fs';
import { tokens } from './tokens.mjs'; import { look } from '../hand-net.js';
const P = new URL('../../.codinger/', import.meta.url), rd = f => JSON.parse(readFileSync(new URL(f, P))), J = rd('net/fancy.json'), T = rd('net/texts.json'), L = {};
for (const k of [1, 2, 3]) for (const l of readFileSync(new URL(`acts/labels${k}.txt`, P), 'utf8').trim().split('\n')) { const [i, a, t] = l.split('\t'); L[i] = [a.trim().split('/').map(x => J.acts.indexOf(x)), t.trim().split('/').map(x => J.tones.indexOf(x))]; }
const texts = [...T, ...['third', 'fourth'].flatMap(d => rd(`${d}/rows.json`).map(r => r.text))]; if (texts.length !== J.rows.length) throw new Error('length');
writeFileSync(new URL('net/all.json', P), JSON.stringify(J.rows.map((r, i) => ({ set: r.set, y: r.y, g: r.g, at: r.at || L[i], text: texts[i], t: tokens(texts[i]), x: look(texts[i]).x }))));
console.log(texts.length, 'texts');
