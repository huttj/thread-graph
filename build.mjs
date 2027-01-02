// Makes dist/bookmarklet.txt, dist/install.html and dist/extension from src/graph.js.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { crc32, deflateRawSync } from 'node:zlib';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as esbuild from 'esbuild';
const net = readFileSync(new URL('classifier/kinds-net.js', import.meta.url), 'utf8').replace(/^export /gm, '').replace(/^\s*\/\/.*\n/gm, '');
const mark = 'const handNet = null, KINDS = [], FEELINGS = []; /*NET*/', foxNet = readFileSync(new URL('classifier/kinds-net-fox.js', import.meta.url), 'utf8'), source = readFileSync(new URL('src/graph.js', import.meta.url), 'utf8');
// The number of the build goes up when the code is different from the last build. So the same code always gives the same files. build.json keeps the number.
const made = new URL('build.json', import.meta.url), last = JSON.parse(readFileSync(made, 'utf8')), code = createHash('sha256').update([source, net, foxNet].join('\0')).digest('hex').slice(0, 16);
const number = last.number + (last.code !== code); if (last.code !== code) writeFileSync(made, JSON.stringify({ number, code }) + '\n');
if (!source.includes('const MADE = 0; /*NUMBER*/')) throw new Error('no place for the number of the build');
const graph = source.replace('const MADE = 0; /*NUMBER*/', `const MADE = ${number};`);
if (!graph.includes(mark)) throw new Error('no place for the net');
const src = graph.replace(mark, () => `const { handNet, ACTS: KINDS, TONES: FEELINGS } = (() => {\n${net}\nreturn { handNet, ACTS, TONES }; })();`);
new Function(src); // Stops the build on a syntax error.
// The bookmark holds the code without comments and indents. The names stay, so that the code can still be read.
const lean = esbuild.transformSync(src, { minifyWhitespace: true, legalComments: 'none', charset: 'utf8' }).code;
const link = 'javascript:' + encodeURIComponent(lean.trim());
const attr = link.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('dist/bookmarklet.txt', import.meta.url), link);
writeFileSync(new URL('dist/install.html', import.meta.url), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Thread graph bookmarklet</title>
<style>:root{color-scheme:light dark}body{font:15px/1.5 -apple-system,"Segoe UI",sans-serif;max-width:560px;margin:60px auto;padding:0 20px}
a.b{display:inline-block;padding:6px 12px;border-radius:4px;background:#1a73c7;color:#fff;text-decoration:none;font-weight:600;cursor:grab}</style>
<h1>Thread graph</h1><ol><li>Show the bookmarks bar (Cmd+Shift+B in Chrome).</li><li>Drag this button to the bar: <a class="b" href="${attr}">Thread graph</a></li>
<li>Open a post on x.com, then click the bookmark.</li></ol>
<p>Drag or scroll to move. Pinch, or hold Space and scroll, to zoom. Press / to search. Escape takes away the newest filter, and Back closes the graph. Double click a post to zoom to it, or its first row to close its branch. Click a name to mark all posts by that author. Shift+click or Shift+drag selects posts, and a right click copies the selected ones. Without a selection, a right click on a post loads or refreshes its thread, or copies the post. An icon shows what a post does, and a color shows how it sounds: a small neural net guesses both. Color the cards paints the feelings on them. Press a kind in the legend to find its posts. Drag over the text of a post to write a note, also with pasted pictures: Reply and Quote start with the passage and your note.</p></html>`);
// The extension for Chromium browsers holds the same code as the bookmark. Its version is BUILD and the number of the build.
{
  const from = new URL('extension/', import.meta.url), to = new URL('dist/extension/', import.meta.url), version = `${source.match(/const BUILD = (\d+)/)[1]}.${number}`;
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from)) if (f !== 'manifest.json') copyFileSync(new URL(f, from), new URL(f, to));
  writeFileSync(new URL('manifest.json', to), JSON.stringify({ ...JSON.parse(readFileSync(new URL('manifest.json', from), 'utf8')), version }, null, 2) + '\n');
  writeFileSync(new URL('graph.js', to), lean);
  // The website has the extension as a zip file, with one folder in it. All files have the same date, so the same code gives the same file.
  const parts = [], list = [], folder = 'thread-graph-extension/'; let at = 0;
  for (const f of readdirSync(from).concat('graph.js').sort()) {
    const name = Buffer.from(folder + f), raw = readFileSync(new URL(f, to)), data = deflateRawSync(raw, { level: 9 }), head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); head.writeUInt16LE(8, 4); head.writeUInt16LE(0x21, 8); // Version 2.0, deflate, 1980-01-01.
    head.writeUInt32LE(crc32(raw), 10); head.writeUInt32LE(data.length, 14); head.writeUInt32LE(raw.length, 18); head.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14); place.writeUInt32LE(at, 10); parts.push(Buffer.from('PK\x03\x04'), head, name, data); list.push(Buffer.from('PK\x01\x02\x14\0'), head, place, name); at += 30 + name.length + data.length;
  }
  const index = Buffer.concat(list), end = Buffer.alloc(22), count = list.length / 4; end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(index.length, 12); end.writeUInt32LE(at, 16);
  writeFileSync(new URL('site/thread-graph-extension.zip', import.meta.url), Buffer.concat([...parts, index, end]));
}
console.log(`build ${number}`);
console.log(`dist/bookmarklet.txt: ${(link.length / 1024).toFixed(1)} KB`);

// The artifact that Codinger shows reads its own copy of the bookmarklet.
const artifact = join(homedir(), '.codinger/artifacts/thread-graph-bookmarklet/data');
if (existsSync(artifact)) writeFileSync(join(artifact, 'bookmarklet.txt'), link);

// Firefox takes at most 65,536 characters for a bookmark. Its net is in an image on X, and its code is minified and compressed.
// Firefox blocks eval on X, so the code runs as a script element with the page's own nonce.
// terser makes shorter code than esbuild here. It is in package.json: npm install.
{
  const { minify } = await import('terser');
  // The bookmark has the reader of the net's image and a small reserve net (classifier/net/image.mjs). The labels show when the image is there. `NET_IMAGE` is another address of it, for the tests.
  const cuts = [[/^export const INPUTS = .*\n/m, ''], [/, spans: r\.map\([^)]*\)/, ''], [/^const IMAGE = "([^"]*)"/m, (_, url) => `const IMAGE = ${JSON.stringify(process.env.NET_IMAGE || url)}`]];
  const fox = cuts.reduce((t, [find, to], i) => { if (i === 1) t = t.replace(/^export (?:async )?(?=function|const)/gm, x => x.replace('export ', '')); if (t.search(find) < 0) throw new Error(`The net for Firefox has changed: ${find}`); return t.replace(find, to); }, foxNet.trim());
  const shortCss = (_, a, css, z) => a + css.replace(/\/\*[^]*?\*\//g, '').replace(/\s*\n\s*/g, '').replace(/\s*([{};,>])\s*/g, '$1').replace(/: /g, ':').replace(/;}/g, '}') + z;
  // The program for the graphics card, without comments and spaces.
  const shortGl = t => t.replace(/\/\/.*$/gm, '').replace(/\s+/g, ' ').replace(/ ?([-+*\/=<>?:;,(){}!&|]) ?/g, '$1');
  const whole = graph.replace(/\/\*NOT FIREFOX\*\/[^]*?\/\*END\*\//g, '').replace(/(const CSS = `)([^]*?)(`;)/, shortCss).replace(/`(precision highp float;[^]*?)`\);/, (_, t) => `\`${shortGl(t)}\`);`).replace(mark, () => `let handNet = null; const [KINDS, FEELINGS, netReady] = (() => {\n${fox}\nreturn [ACTS, TONES, fetch(IMAGE).then(r => r.arrayBuffer()).then(b => readNet(b, SUM)).catch(() => makeNet(RESERVE))]; })();
  netReady.then(net => { handNet = net; if (closed) return; for (const n of nodes.values()) n.kind = null; paintKinds(); });`);
  const { code } = await minify(whole, { ecma: 2020, toplevel: true, compress: { passes: 3, hoist_funs: true, sequences: false, unsafe_arrows: true, unsafe_methods: true } });
  // `model` guesses each bit of the code from the bytes before it, and learns from each bit. The same function packs here and unpacks in the browser: `next` gets
  // the chance of a 1 (of 65536) and returns the bit. A good guess costs little room, so this needs about 16% less than zopfli. It uses only arithmetic that is
  // exact in each browser: Math.exp and Math.log could differ in the last digit, and one different bit would spoil all bits after it.
  const model = (size, next) => {
    const SEEN = [0, 1, 2, 3, 5, 7, 15, 63, 255], N = 10, K = 789269575, out = new Uint8Array(size), guess = new Float32Array(N << 21), times = new Uint8Array(N << 21), weight = new Float64Array(N << 10).fill(.07), log = [], hash = [], x = [], at = [];
    let i, j, k, q, c, p, sum, bit, word = 0; // SEEN: which of the bytes before count, as bits. The last guess comes from the letters of the word so far.
    for (i = 0; i < 4096; i++) { q = (i + .5) / (4095.5 - i); for (k = 20; k--;) q = Math.sqrt(q); log[i] = (q - 1) * 1048576; }
    for (i = 0; i < size; i++) {
      for (j = 0; j < N; j++) { q = 0; if (j > 8) q = word; else for (k = 0; SEEN[j] >> k; k++) if (SEEN[j] >> k & 1) q = Math.imul(q + (out[i - 1 - k] | 0) + 1, K); hash[j] = q ^ q >>> 15; }
      for (c = 1; c < 256; c += c + bit) {
        const a = (out[i - 1] | 0) * N, b = (c + 256) * N, d = ((out[i - 2] | 0) + 512) * N; sum = 0; // Three sets of weights: for the last byte, for the bits of this byte so far, and for the byte before the last.
        for (j = 0; j < N; j++) { k = at[j] = (Math.imul(hash[j] + c, 2654435761) >>> 11) + (j << 21); sum += (weight[a + j] + weight[b + j] + weight[d + j]) * (x[j] = log[(guess[k] + .5) * 4095 + .5 | 0]); }
        q = 1 - Math.max(-20, Math.min(20, sum)) / 1024; for (k = 10; k--;) q *= q;
        p = 65535 / (1 + q) | 0 || 1; bit = next(p);
        for (j = 0; j < N; j++) { q = (bit - p / 65536) * .0015 * x[j]; weight[a + j] += q; weight[b + j] += q; weight[d + j] += q; k = at[j]; guess[k] += (bit - .5 - guess[k]) / (times[k] + 1.1); if (times[k] < 6) times[k]++; }
      }
      out[i] = c; word = /[$0-9A-Z_a-z]/.test(String.fromCharCode(out[i])) ? Math.imul(word + out[i] + 1, K) : 0;
    }
    return out;
  };
  // The bits become one long number, written with the 87 signs that a URL keeps as they are. The packing goes from the last bit to the first (rANS).
  const SIGNS = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter(c => !'%#\'\\`<>'.includes(c)).join(''), raw = Buffer.from(code), bits = [];
  let n = 0; model(raw.length, p => { const bit = raw[n >> 3] >> 7 - (n++ & 7) & 1; bits.push([bit, p]); return bit; });
  let s = 2 ** 34, t = '';
  const digit = () => { t = SIGNS[s % 87] + t; s = Math.floor(s / 87); };
  for (const [bit, p] of bits.reverse()) { const f = bit ? p : 65536 - p; while (s >= 2 ** 18 * 87 * f) digit(); s = Math.floor(s / f) * 65536 + s % f + (bit ? 0 : p); }
  while (s) digit();
  const unpack = (z, a, size, model) => {
    let s = 0, i = 0; const e = document.createElement('script'); e.nonce = document.querySelector('script[nonce]')?.nonce || '';
    e.textContent = new TextDecoder().decode(model(size, p => { while (s < 2 ** 34) s = s * 87 + a.indexOf(z[i++]); const r = s & 65535, q = (s - r) / 65536; if (r < p) { s = q * p + r; return 1; } s = q * (65536 - p) + r - p; return 0; }));
    document.head.append(e); e.remove();
  };
  const run = (await minify(`(${unpack})('DATA','${SIGNS}',${raw.length},${model})`, { ecma: 2020, compress: { passes: 3 }, format: { quote_style: 1 } })).code.replace(/;$/, '');
  if (/[%#"\\]/.test(run.replace(SIGNS, ''))) throw new Error('A sign in the unpacker does not fit in a URL.'); // A URL decodes the % sign.
  const out = `javascript:${run.replace('DATA', () => t)};void 0`.replace(/ /g, '%20');
  writeFileSync(new URL('dist/bookmarklet-firefox.txt', import.meta.url), out); console.log(`dist/bookmarklet-firefox.txt: ${out.length} characters of 65536`);
  if (out.replace(/[<>]/g, '%3C').length > 65500) throw new Error('The Firefox version is too long.'); // Firefox saves < and > as three characters.
  if (existsSync(artifact)) writeFileSync(join(artifact, 'bookmarklet-firefox.txt'), out);
  // The main page of the website paints with the same colors as the cards.
  { const part = code => code.slice(code.indexOf('/*INK*/'), code.indexOf('/*INK END*/')); writeFileSync(new URL('site/ink.js', import.meta.url), `// Made by build.mjs from src/graph.js.\n${part(readFileSync(new URL('src/graph.js', import.meta.url), 'utf8'))}\nexport { FEEL, dropsOf, paintInk };\n`); }
  // The website has both bookmarklets too.
  for (const f of ['bookmarklet.txt', 'bookmarklet-firefox.txt']) copyFileSync(new URL(`dist/${f}`, import.meta.url), new URL(`site/${f}`, import.meta.url));
}
