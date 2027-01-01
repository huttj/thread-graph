import { look } from '../hand-net.js'; import { tokens } from './tokens.mjs'; import { lastAt } from './last.mjs'; import { ACTS, TONES } from './names.mjs';
// The net from its numbers `d`, and the votes `b`: ten bytes for each word, with two votes of four bits in each byte. Without words, it is the reserve net: only the clues and the named neurons decide.
export function makeNet(d, b) {
  const vote = (p, step) => step.map((s, i) => ((b[p * 10 + (i >> 1)] >> i % 2 * 4 & 15) - 7) * s), words = new Map(), ends = new Map(); let last = '', i = -1;
  const list = d.words ? d.words.split('~').map(l => last = last.slice(0, parseInt(l[0], 36)) + l.slice(1)) : [];
  list.forEach((w, j) => words.set(w, vote(j, d.step))); d.last.forEach((gap, j) => ends.set(list[i += gap], vote(list.length + j, d.lastStep)));
  const layer = (W, x) => W.map(r => r.slice(0, -1).reduce((s, w, k) => s + w * x[k], r.at(-1))), best = v => v.map((s, k) => [s, k]).sort((a, c) => c[0] - a[0]);
  const share = v => { const top = Math.max(...v), e = v.map(x => Math.exp(x - top)), sum = e.reduce((a, c) => a + c, 0); return e.map(x => x / sum); }, scaled = l => l.map(x => ({ at: x.at, v: x.v.map(a => a / Math.sqrt(l.length)) }));
  return text => {
    const t = tokens(text, 1000), pairs = t.slice(1).map((w, k) => ({ at: [k, k + 1], v: words.get(t[k] + '_' + w) })).filter(x => x.v), one = t.map((w, k) => ({ at: [k], v: words.get(w) || d.unknown }));
    const all = [...scaled(t.length ? [...one, ...pairs] : [{ at: [], v: d.unknown }]), ...scaled(ends.size ? lastAt(t).map(k => ({ at: [k], v: ends.get(t[k]) || d.lastUnknown })) : [])];
    const output = layer(d.W2, layer(d.W1, look(text).x).map(v => Math.max(0, v))).map((v, k) => all.reduce((s, a) => s + a.v[k], v)), does = share(output.slice(0, ACTS.length)), sounds = share(output.slice(ACTS.length));
    const [a, c] = best(does), [f] = best(sounds), act = ACTS[a[1]], tone = TONES[f[1]], known = a[0] >= (d.needs[act] ?? 2), felt = f[0] >= (d.needs[tone] ?? 2);
    // The reserve net says nothing when it is not sure: no weak color, and no "maybe".
    return { does, sounds: d.words || felt ? sounds : TONES.map(n => +(n === 'neutral')), act, tone, actSure: d.words || known ? a[0] : 0, toneSure: f[0], known, felt, second: known && c[0] >= 0.2 ? ACTS[c[1]] : null, vote: { tokens: t, all } };
  };
}
// The grey values of a PNG, read without a canvas: a browser with strict privacy settings changes the pixels that a page reads from a canvas.
export async function pixels(file) {
  const u = new Uint8Array(file), v = new DataView(file), zip = []; let p = 8, palette, width, kind;
  while (p < u.length) { const n = v.getUint32(p), name = String.fromCharCode(...u.slice(p + 4, p + 8)), part = u.slice(p + 8, p + 8 + n); if (name === 'IHDR') { width = v.getUint32(p + 8); kind = part[9]; } if (name === 'PLTE') palette = part; if (name === 'IDAT') zip.push(part); p += n + 12; }
  const raw = new Uint8Array(await new Response(new Blob(zip).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), size = [1, , 3, 1, 2, , 4][kind], row = width * size, out = [];
  let up = new Uint8Array(row);
  for (let at = 0; at + row < raw.length; at += row + 1) {
    const line = raw.slice(at + 1, at + 1 + row), how = raw[at];
    for (let i = 0; i < row; i++) { const a = i < size ? 0 : line[i - size], b = up[i], c = i < size ? 0 : up[i - size], e = a + b - c, x = Math.abs(e - a), y = Math.abs(e - b), z = Math.abs(e - c); line[i] += [0, a, b, a + b >> 1, x <= y && x <= z ? a : y <= z ? b : c][how]; }
    for (let i = 0; i < row; i += size) out.push(palette ? palette[line[i] * 3] : line[i]);
    up = line;
  }
  return new Uint8Array(out);
}
// What is in the image: the length of the text, the text (JSON), and the votes. `sum` is the start of the SHA-256 of all of it.
export function unpack(all) { const n = new DataView(all.buffer), text = n.getUint32(0), end = n.getUint32(4); return { d: JSON.parse(new TextDecoder().decode(all.slice(8, 8 + text))), b: all.slice(8 + text, end), at: 8 + text, end }; }
export async function sumOf(all) { const end = new DataView(all.buffer).getUint32(4); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', all.slice(0, end))).slice(0, 16)].map(x => x.toString(16).padStart(2, '0')).join(''); }
// Another image than the one with this checksum is not accepted.
export async function readNet(file, sum) { const all = await pixels(file); if (await sumOf(all) !== sum) throw new Error('This is not the image of the net.'); const { d, b } = unpack(all); return makeNet(d, b); }
