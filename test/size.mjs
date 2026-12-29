import { readFileSync } from 'node:fs'; import { gzipSync, brotliCompressSync, deflateRawSync } from 'node:zlib'; import * as es from 'esbuild'; import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('../', import.meta.url));
const min = c => es.transformSync(c, { minify: true, target: 'es2022', charset: 'utf8' }).code.trim(), url = c => encodeURIComponent(c).length;
const all = decodeURIComponent(readFileSync(R + 'dist/bookmarklet.txt', 'utf8').slice(11)), graph = readFileSync(R + 'src/graph.js', 'utf8'), net = readFileSync(R + 'classifier/vote-net.js', 'utf8').replace(/^export /gm, '');
const show = (n, c) => { const m = min(c), z = deflateRawSync(m, { level: 9 }).length; console.log(n.padEnd(22), `now ${url(c)} | minified ${url(m)} | minified, compressed, base64 ${Math.ceil(z * 4 / 3)}`); };
show('everything', all); show('graph without the net', graph); show('net', net);
