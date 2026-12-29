import { readFileSync, writeFileSync } from 'node:fs'; import { tokens } from './tokens.mjs'; import { look } from '../hand-net.js';
const P = new URL('../../.codinger/net/', import.meta.url), T = JSON.parse(readFileSync(new URL('extra.json', P))), x = new Uint8Array(T.length * 31), t = [];
T.forEach((s, i) => { t.push(tokens(s).join(' ')); x.set(look(s).x, i * 31); }); writeFileSync(new URL('extra-tokens.txt', P), t.join('\n')); writeFileSync(new URL('extra-x.bin', P), x); console.log(T.length);
