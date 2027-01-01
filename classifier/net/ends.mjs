// The last sentence of each text, as words: net/ends.txt, one line for each text of all3.json and then of extra.json. A text with only one sentence gets an empty line.
import { readFileSync, writeFileSync } from 'node:fs'; import { tokens } from './tokens.mjs'; import { lastWords } from './last.mjs';
const P = new URL('../../.codinger/net/', import.meta.url), rd = f => JSON.parse(readFileSync(new URL(f, P))), all = [...rd('all3.json').map(r => r.text), ...rd('extra.json').slice(0, 150000)], out = all.map(t => lastWords(t).join(' '));
writeFileSync(new URL('ends.txt', P), out.join('\n')); // The training reads the first 80 words, and the nets in the app read the whole post. These are all words of the longer posts, to compare the two nets.
const long = {}; rd('all3.json').forEach((r, i) => { const t = tokens(r.text, 1000); if (t.length > 80) long[i] = t; }); writeFileSync(new URL('long.json', P), JSON.stringify(long));
console.log(out.length, 'texts,', out.filter(Boolean).length, 'with a last sentence');
