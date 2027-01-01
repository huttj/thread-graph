// Writes ../kinds-net.js (for Chrome): the named neurons and the votes of the words, with eleven kinds and nine feelings. net/image.mjs makes the same net for Firefox.
import { readFileSync, writeFileSync } from 'node:fs'; import { pack, without } from './pack.mjs';
const WHAT = process.argv[2] || 'full', P = new URL('../../.codinger/net/', import.meta.url), T = without(JSON.parse(readFileSync(new URL(`kinds-${WHAT}.json`, P)))), J = JSON.parse(readFileSync(new URL('fancy.json', P))), read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const L = JSON.parse(readFileSync(new URL('kinds-limits.json', P))); L.shift[T.acts.indexOf('link')] = -99; // The graph finds links with a pattern. The net still sees that a post has a link, which helps with the rest, but it never answers "link".
T.W2.forEach((w, i) => { w[w.length - 1] += L.shift[i]; }); // Helps the answers that are rare in the training texts.
const look = read('../hand-net.js').split('// Each hidden neuron:')[0].replace(/^\/\/.*\n/gm, ''), tok = read('tokens.mjs'), cutter = read('pieces.mjs'), n = T.dim, wide = Math.ceil(n / 2);
const { list, bytes } = pack(T.words, T.q, n), ends = T.ends && pack(T.ends, T.endq, 20);
const r = x => x.map(v => Array.isArray(v) ? r(v) : +v.toFixed(2)), s4 = x => x.map(v => +v.toPrecision(4)), file = WHAT === 'full' ? '../kinds-net.js' : '../kinds-net-small.js';
writeFileSync(new URL(file, import.meta.url), `// The net with named neurons, in which each word also votes for the answers. Made by net/kinds-export.mjs: do not edit it by hand.
${look}
${tok}
${WHAT === 'full' ? cutter : ''}${ends ? read('last.mjs').replace(/^import .*\n/, '').replace(/export function lastWords.*\n/, '') : ''}
export const HIDDEN = ${JSON.stringify(J.hidden)}, ACTS = ${JSON.stringify(T.acts)}, TONES = ${JSON.stringify(T.tones)}, OUTPUTS = [...ACTS, ...TONES];
export const W1 = ${JSON.stringify(r(T.W1))}, W2 = ${JSON.stringify(r(T.W2))};
export const NUMBERS = [...W1.flat(), ...W2.flat()].filter(Boolean).length;
const STEP = ${JSON.stringify(s4(T.step.map(v => T.mix ? v : v * T.scale)))}, MIX = ${JSON.stringify(T.mix && T.mix.map(s4))};
// In the small net, a word holds a few numbers, and MIX turns them into votes.
const spread = v => MIX ? OUTPUTS.map((_, o) => v.reduce((s, x, d) => s + x * MIX[d][o], 0)) : v;
const UNKNOWN = spread(${JSON.stringify(T.unknown)}.map((v, d) => v * STEP[d])), VOTES = new Map();
{ const b = atob(${JSON.stringify(Buffer.from(bytes).toString('base64url'))}.replace(/-/g, '+').replace(/_/g, '/')); let last = '';
  ${JSON.stringify(list)}.split('~').forEach((l, j) => { last = last.slice(0, parseInt(l[0], 36)) + l.slice(1); VOTES.set(last, spread(STEP.map((s, d) => ((b.charCodeAt(j * ${wide} + (d >> 1)) >> (d % 2 * 4) & 15) - 7) * s))); }); }
${ends ? `// The words of the last sentence vote once more, with votes of their own. So the net sees a little of the order.
const LAST_STEP = ${JSON.stringify(s4(T.endstep.map(v => v * T.scale)))}, LAST_UNKNOWN = ${JSON.stringify(T.endunknown)}.map((v, d) => v * LAST_STEP[d]), LAST = new Map();
{ const b = atob(${JSON.stringify(Buffer.from(ends.bytes).toString('base64url'))}.replace(/-/g, '+').replace(/_/g, '/')); let last = '';
  ${JSON.stringify(ends.list)}.split('~').forEach((l, j) => { last = last.slice(0, parseInt(l[0], 36)) + l.slice(1); LAST.set(last, LAST_STEP.map((s, d) => ((b.charCodeAt(j * 10 + (d >> 1)) >> (d % 2 * 4) & 15) - 7) * s)); }); }
` : ''}export const WORD_COUNT = VOTES.size${ends ? ', LAST_COUNT = LAST.size' : ''};
const layer = (W, x) => W.map(r => r.slice(0, -1).reduce((s, w, i) => s + w * x[i], r.at(-1)));
const share = v => { const top = Math.max(...v), e = v.map(x => Math.exp(x - top)), sum = e.reduce((a, b) => a + b, 0); return e.map(x => x / sum); };
export function votes(text) {
  const t = tokens(text, 1000), all = [...t.map((w, i) => ({ at: [i], v: VOTES.get(w) || UNKNOWN })), ...t.slice(1).map((w, i) => ({ at: [i, i + 1], v: VOTES.get(t[i] + '_' + w) })).filter(x => x.v)];
  if (!all.length) all.push({ at: [], v: UNKNOWN });
  const k = 1 / Math.sqrt(all.length); ${ends ? 'const e = lastAt(t), c = 1 / Math.sqrt(e.length || 1); ' : ''}return { tokens: t, all: [...all.map(x => ({ at: x.at, v: x.v.map(a => a * k) }))${ends ? ', ...e.map(i => ({ at: [i], last: t[i], v: (LAST.get(t[i]) || LAST_UNKNOWN).map(a => a * c) }))' : ''}] };
}
// How sure the net must be before it names a kind or a feeling (tested on threads that it had not seen).
export const NEEDS = ${JSON.stringify(L.limits)}, SECOND = 0.2;
export function readSentence(text) {
  const { x, spans } = look(text), hidden = layer(W1, x).map(v => Math.max(0, v)), vote = votes(text), sum = OUTPUTS.map((_, d) => vote.all.reduce((s, a) => s + a.v[d], 0));
  const output = layer(W2, hidden).map((v, d) => v + sum[d]), does = share(output.slice(0, ACTS.length)), sounds = share(output.slice(ACTS.length)), by = v => v.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]);
  const [a, b] = by(does), [c] = by(sounds), act = ACTS[a[1]], tone = TONES[c[1]], known = a[0] >= (NEEDS[act] ?? 2), felt = c[0] >= (NEEDS[tone] ?? 2); // "remark" and "neutral" never show.
  const second = known && b[0] >= SECOND && ACTS[b[1]] !== 'remark' ? ACTS[b[1]] : null, blend = \`\${known ? act[0].toUpperCase() + act.slice(1) : \`Not sure (\${act})\`}\${second ? \`, maybe \${second}\` : ''}\${felt ? \` · \${tone}\` : ''}\`;
  return { blend, kind: act, sure: a[0], text, input: x, spans, hidden, output, vote, voteSum: sum, does, sounds, act, tone, actSure: a[0], toneSure: c[0], known, felt, second, secondSure: b[0] };
}
export function handNet(text) { const r = readSentence(text); return { ...r, parts: text.trim() ? [r] : [] }; }
`);
const soft = (p, sh) => { const e = p.map((v, i) => v * Math.exp(sh[i])), q = e.reduce((a, b) => a + b); return e.map(v => v / q); }; for (const c of T.parity) c[1] = [...soft(c[1].slice(0, 11), L.shift.slice(0, 11)), ...soft(c[1].slice(11), L.shift.slice(11))];
const N = await import(file + '?' + Date.now()); let same = 0, worst = 0;
for (const [t, p] of T.parity) { const o = N.handNet(t), d = Math.max(...[...o.does, ...o.sounds].map((v, i) => Math.abs(v - p[i]))); worst = Math.max(worst, d); same += d < 0.05; }
const js = readFileSync(new URL(file, import.meta.url), 'utf8'); console.log(`${file.slice(3)}: ${(js.length / 1024).toFixed(0)} KB, in a URL ${(encodeURIComponent(js).length / 1024).toFixed(0)} KB; ${N.NUMBERS} numbers, ${N.WORD_COUNT} words and pairs; same as the training code: ${same} of ${T.parity.length}, largest difference ${worst.toFixed(3)}`);
if (WHAT === 'full') for (const t of ['So good!!!', 'lol', 'not bad at all', 'The bridge was built in 1932', 'You should back up your files today, or you will lose them.', 'Is that really true? I have never seen one.', 'I lost my keys last week and I am so sad', 'Oh great, another subscription']) { const o = N.handNet(t); console.log(`${(o.known ? o.act : '(' + o.act + ')').padEnd(11)} ${Math.round(o.actSure * 100)}% ${(o.second ? '+ ' + o.second : '').padEnd(12)} ${(o.felt ? o.tone : '(' + o.tone + ')').padEnd(11)} ${Math.round(o.toneSure * 100)}%  ${t.slice(0, 90)}`); }
