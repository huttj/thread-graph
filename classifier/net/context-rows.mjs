// All real replies with the post that they answer: the older ones (rows of all.json) and the threads that the user copied.
import { readFileSync, writeFileSync } from 'node:fs';
const P = new URL('../../.codinger/', import.meta.url), rd = f => JSON.parse(readFileSync(new URL(f, P))), jl = f => readFileSync(new URL(f, P), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const D = rd('net/all.json'), real = D.map((r, i) => [r, i]).filter(([r]) => r.set === 'real'), old = rd('real-replies.json'), byId = new Map(old.map(r => [r.id, r]));
const root = f => { const j = JSON.parse(readFileSync(new URL('../' + f, P))); return j.tweets[j.source.rootTweetId].text; };
const parents = [...old.filter(x => x.parent && !x.hasReplies).map(r => [r.text, byId.get(r.parent)?.text]), ...jl('sample/replies.jsonl').filter(r => r.text.trim()).map(r => [r.text, r.parentText]),
  ...rd('third/rows.json').map(r => [r.text, root('x-thread-2137667614960943388.json')]), ...rd('fourth/rows.json').map(r => [r.text, root('x-thread-2137254632057348373.json')])];
if (parents.length !== real.length || real.some(([r], k) => r.text !== parents[k][0])) throw new Error('the lists do not match');
const rows = [...real.map(([r, i], k) => ({ i, g: r.g, text: r.text, parent: parents[k][1] || null })), ...rd('fifth/rows.json').filter(r => r.text).map(r => ({ i: null, id: r.id, g: 'D' + r.thread, text: r.text, parent: r.parent, self: r.self, quoted: r.quoted, chosen: r.chosen }))];
writeFileSync(new URL('context/rows.json', P), JSON.stringify(rows)); console.log(rows.length, 'with a parent:', rows.filter(r => r.parent).length);
const one = t => t.replace(/\s+/g, ' '); let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, o = rows.map((_, k) => k); for (let k = o.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [o[k], o[j]] = [o[j], o[k]]; }
const n = Math.ceil(o.length / 4); for (let p = 0; p < 4; p++) writeFileSync(new URL(`context/part${p + 1}.txt`, P), o.slice(p * n, p * n + n).map(k => `${k}\t[answers: ${rows[k].parent ? one(rows[k].parent).slice(0, 400) : '-'}]\t${one(rows[k].text).slice(0, 1100)}`).join('\n') + '\n'); console.log(n, 'in each part');
