// The texts of all3.json and extra.json without their links: tokens and hand-made inputs for student4.py link=0.
import { readFileSync, writeFileSync } from 'node:fs'; import { tokens } from './tokens.mjs'; import { look } from '../hand-net.js';
export const noLinks = s => String(s || '').replace(/https?:\/\/\S+|\bhttps?\b|\b(?:t\.co|pic\.twitter\.com)\/\S+/gi, ' ').replace(/ {2,}/g, ' ').trim();
const P = new URL('../../.codinger/net/', import.meta.url), D = JSON.parse(readFileSync(new URL('all3.json', P))), T = JSON.parse(readFileSync(new URL('extra.json', P))).slice(0, 150000);
const x = new Uint8Array(T.length * 31), t = []; let n = 0; T.forEach((s, i) => { s = noLinks(s); t.push(tokens(s).join(' ')); x.set(look(s).x, i * 31); });
writeFileSync(new URL('nolink-tokens.txt', P), t.join('\n')); writeFileSync(new URL('nolink-x.bin', P), x);
writeFileSync(new URL('nolink.json', P), JSON.stringify(D.map(r => { const s = noLinks(r.text); if (s === r.text.trim()) return null; n++; return { t: tokens(s), x: look(s).x }; }))); console.log(n, 'of', D.length, 'texts had a link');
