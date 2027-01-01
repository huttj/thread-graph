// The net for Firefox, whose bookmarks have no room for it: dist/net.png holds the numbers and words of the full net, and ../kinds-net-fox.js has the reader of the image, its checksum and the small reserve net.
// The image goes into a post on X: put the address of the picture into ../net-image.txt and run this again. A changed net needs a new post.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { deflateSync, crc32 } from 'node:zlib'; import { createHash } from 'node:crypto'; import { pack, without } from './pack.mjs'; import { makeNet, readNet } from './reader.mjs'; import { ACTS, TONES } from './names.mjs';
const P = new URL('../../.codinger/net/', import.meta.url), json = f => JSON.parse(readFileSync(new URL(f, P))), read = f => readFileSync(new URL(f, import.meta.url), 'utf8'), L = json('kinds-limits.json');
const two = x => x.map(v => Array.isArray(v) ? two(v) : +v.toFixed(2)), four = x => x.map(v => +v.toPrecision(4));
function numbers(T, needs) { // The same rounding as in kinds-export.mjs, so that both nets give the same answers.
  if (T.acts.join() !== ACTS.join() || T.tones.join() !== TONES.join()) throw new Error('names.mjs has other names than the net.');
  const main = pack(T.words, T.q, 20), ends = pack(T.ends || [], T.endq || [], 20), step = four(T.step.map(v => v * T.scale)), lastStep = four((T.endstep || []).map(v => v * T.scale)), names = l => l.map(w => w.replace(' ', '_')).sort((a, b) => a < b ? -1 : 1), list = names(T.words); let at = -1;
  const last = names(T.ends || []).map(w => { const i = list.indexOf(w), gap = i - at; if (i < 0) throw new Error(`${w} is not in the main list.`); at = i; return gap; });
  return { d: { W1: two(T.W1), W2: two(T.W2.map((w, i) => w.map((v, k) => k === w.length - 1 ? v + L.shift[i] : v))), step, lastStep, unknown: T.unknown.map((v, i) => v * step[i]), lastUnknown: (T.endunknown || []).map((v, i) => v * lastStep[i]), needs, words: main.list, last }, b: Buffer.concat([main.bytes, ends.bytes]) };
}
const full = numbers(without(json('kinds-full.json')), L.limits), reserve = numbers(json('kinds-reserve.json'), json('reserve-limits.json'));
// The image: the length of the text and of everything, the text, the votes, and zeros up to a full square. One grey pixel for each byte.
const text = Buffer.from(JSON.stringify(full.d)), head = Buffer.alloc(8), end = 8 + text.length + full.b.length; head.writeUInt32BE(text.length); head.writeUInt32BE(end, 4);
const data = Buffer.concat([head, text, full.b]), side = Math.ceil(Math.sqrt(end)), rows = Buffer.alloc((side + 1) * side); for (let y = 0; y < side; y++) data.copy(rows, y * (side + 1) + 1, y * side, (y + 1) * side);
const part = (name, b) => { const n = Buffer.alloc(4), c = Buffer.alloc(4), x = Buffer.concat([Buffer.from(name), b]); n.writeUInt32BE(b.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([n, x, c]); }, size = Buffer.alloc(13); size.writeUInt32BE(side); size.writeUInt32BE(side, 4); size[8] = 8;
const png = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), part('IHDR', size), part('IDAT', deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]), sum = createHash('sha256').update(data).digest('hex').slice(0, 32);
mkdirSync(new URL('../../dist/', import.meta.url), { recursive: true }); writeFileSync(new URL('../../dist/net.png', import.meta.url), png);
let url = ''; try { url = read('../net-image.txt').trim(); } catch { /* not posted yet */ }
const code = f => read(f).replace(/^import .*\n/gm, '').replace(/^\/\/.*\n/gm, ''), short = { ...reserve.d, step: [], lastStep: [], lastUnknown: [], unknown: four(reserve.d.unknown) };
writeFileSync(new URL('../kinds-net-fox.js', import.meta.url), `// The reader of the net's image, and the reserve net. Made by net/image.mjs: do not edit it by hand.
${read('../hand-net.js').split('// Each hidden neuron:')[0].replace(/^\/\/.*\n/gm, '')}
${code('names.mjs')}${code('tokens.mjs')}${code('last.mjs').replace(/export function lastWords.*\n/, '')}${code('reader.mjs')}
export const IMAGE = ${JSON.stringify(url)}, SUM = '${sum}', RESERVE = ${JSON.stringify(short)};
`);
// The page that opens the image (site/net/) has the same reader, and a copy of the image.
mkdirSync(new URL('../../site/net/', import.meta.url), { recursive: true }); writeFileSync(new URL('../../site/net/net.png', import.meta.url), png);
writeFileSync(new URL('../../site/net/reader.js', import.meta.url), `// The reader of the net's image, the same as in the bookmark for Firefox. Made by classifier/net/image.mjs: do not edit it by hand.
${read('../hand-net.js').split('// Each hidden neuron:')[0].replace(/^\/\/.*\n/gm, '')}
${read('names.mjs')}${[read('tokens.mjs'), read('last.mjs'), read('pieces.mjs'), read('reader.mjs')].map(t => t.replace(/^import .*\n/gm, '')).join('')}
export const HIDDEN = ${JSON.stringify(json('fancy.json').hidden)}, SUM = '${sum}', VERSION = ${read('../../src/graph.js').match(/const BUILD = (\d+)/)[1]};
`);
// The net from the image must give the same answers as the one for Chrome.
const chrome = await import('../kinds-net.js'), fox = await readNet(new Uint8Array(png).buffer, sum), D = json('all3.json').filter(r => r.set === 'real' || r.set === 'feed'); let worst = 0;
for (const r of D) { const a = chrome.handNet(r.text), b = fox(r.text); [...a.does, ...a.sounds].forEach((v, i) => { worst = Math.max(worst, Math.abs(v - [...b.does, ...b.sounds][i])); }); }
console.log(`dist/net.png: ${side} x ${side}, ${png.length} bytes, checksum ${sum}; largest difference from the net for Chrome on ${D.length} texts: ${worst.toFixed(6)}; ${url || 'no address yet'}`); if (worst > 1e-6) process.exitCode = 1;
