// Makes dist/bookmarklet.txt and dist/install.html from src/graph.js.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as esbuild from 'esbuild';
const net = readFileSync(new URL('classifier/kinds-net.js', import.meta.url), 'utf8').replace(/^export /gm, '').replace(/^\s*\/\/.*\n/gm, '');
const mark = 'const handNet = null, KINDS = [], FEELINGS = []; /*NET*/', graph = readFileSync(new URL('src/graph.js', import.meta.url), 'utf8');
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
<p>Drag or scroll to move. Pinch, or hold Space and scroll, to zoom. Press / to search. Escape takes away the newest filter, and Back closes the graph. Click a name to mark all posts by that author. Shift+click or Shift+drag selects posts, and a right click copies the selected ones. An icon shows what a post does, and a color shows how it sounds: a small neural net guesses both. Press a kind in the legend to find its posts. Drag over the text of a post to write a note, also with pasted pictures: Reply and Quote start with the passage and your note.</p></html>`);
console.log(`dist/bookmarklet.txt: ${(link.length / 1024).toFixed(1)} KB`);

// The artifact that Codinger shows reads its own copy of the bookmarklet.
const artifact = join(homedir(), '.codinger/artifacts/thread-graph-bookmarklet/data');
if (existsSync(artifact)) writeFileSync(join(artifact, 'bookmarklet.txt'), link);

// Firefox takes at most 65,536 characters for a bookmark. This version has the small net, and its code is minified and compressed.
// Firefox blocks eval on X, so the code runs as a script element with the page's own nonce.
// terser makes shorter code than esbuild here, and zopfli packs it tighter in the same format. Both are in package.json: npm install.
{
  const [{ minify }, { default: zopfli }] = await Promise.all([import('terser'), import('@gfx/zopfli')]);
  const small = readFileSync(new URL('classifier/kinds-net-small.js', import.meta.url), 'utf8').replace(/^export /gm, '');
  const shortCss = (_, a, css, z) => a + css.replace(/\s*\n\s*/g, '').replace(/\s*([{};,>])\s*/g, '$1').replace(/: /g, ':').replace(/;}/g, '}') + z;
  const whole = graph.replace(/(const CSS = `)([^]*?)(`;)/, shortCss).replace(mark, () => `const { handNet, ACTS: KINDS, TONES: FEELINGS } = (() => {\n${small}\nreturn { handNet, ACTS, TONES }; })();`);
  const { code } = await minify(whole, { ecma: 2020, toplevel: true, compress: { passes: 3 } });
  // Four bytes become five signs that a URL keeps as they are. Base64 would need 7% more room.
  const SIGNS = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter(c => !'%#"\'\\`<>&'.includes(c)).join(''), z = await zopfli.deflateAsync(Buffer.from(code), { numiterations: 15 }); let t = '';
  for (let i = 0; i < z.length; i += 4) { let n = 0; for (let k = 0; k < 4; k++) n = n * 256 + (z[i + k] || 0); let q = ''; for (let k = 0; k < 5; k++) { q = SIGNS[n % 85] + q; n = Math.floor(n / 85); } t += q; }
  const fox = `javascript:(async()=>{const z='${t}',a=[...Array(94)].map((_,i)=>String.fromCharCode(33+i)).filter(c=>![34,35,37,38,39,60,62,92,96].includes(c.charCodeAt())),m={},b=[];a.forEach((c,i)=>m[c]=i);for(let i=0;i<z.length;i+=5){let n=0;for(let k=0;k<5;k++)n=n*85+m[z[i+k]];b.push(n>>>24,n>>>16&255,n>>>8&255,n&255)}const t=await new Response(new Blob([new Uint8Array(b.slice(0,${z.length}))]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(),s=document.createElement('script');s.nonce=document.querySelector('script[nonce]')?.nonce||'';s.textContent=t;document.head.append(s);s.remove()})();void 0`.replace(/ /g, '%20');
  writeFileSync(new URL('dist/bookmarklet-firefox.txt', import.meta.url), fox); console.log(`dist/bookmarklet-firefox.txt: ${fox.length} characters of 65536`);
  if (fox.length > 65500) throw new Error('The Firefox version is too long.');
  if (existsSync(artifact)) writeFileSync(join(artifact, 'bookmarklet-firefox.txt'), fox);
}
