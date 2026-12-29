// all.json with the replies of the four newer threads at the end: net/all3.json. The kinds (y) of those are not labelled.
import { readFileSync, writeFileSync } from 'node:fs'; import { tokens } from './tokens.mjs'; import { look } from '../hand-net.js';
const P = new URL('../../.codinger/', import.meta.url), rd = f => JSON.parse(readFileSync(new URL(f, P))), D = rd('net/all.json'), C = rd('context/rows.json'), at = rd('context/at.json'), old = rd('net/at2.json');
const second = {}, rows = D.map((r, i) => ({ ...r, at: old[i] })); C.forEach((c, k) => { if (c.i !== null) second[c.i] = at[k]; else rows.push({ set: 'real', y: null, g: c.g, at: at[k], text: c.text, t: tokens(c.text), x: look(c.text).x }); });
writeFileSync(new URL('net/all3.json', P), JSON.stringify(rows)); writeFileSync(new URL('net/second.json', P), JSON.stringify(second)); console.log(rows.length, Object.keys(second).length);
