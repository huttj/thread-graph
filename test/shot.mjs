// Saves pictures of the graph of the invented thread: dist/shot-fit.png and dist/shot-near.png. Set N and FLAT to change the thread.
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from './cdp.mjs';
import { server } from './mock.mjs';
await new Promise(r => server.listen(0, '127.0.0.1', r));
const code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice('javascript:'.length));
const c = await launch({ width: 1600, height: 1000 });
const shot = async name => writeFileSync(new URL(`../dist/${name}.png`, import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500);
  await c.evaluate(`{ const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`);
  // The graph pauses after about 150 posts. This presses Continue.
  await c.evaluate(`setInterval(() => { const g = window.__tweetGraph; if (g?.state().paused) { window.pauses = (window.pauses || 0) + 1; g.more(); } }, 5); 0`);
  await c.evaluate(code);
  for (let i = 0; i < 600 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(50);
  await c.sleep(400); await shot('shot-near');
  await c.evaluate(`[...[...document.body.children].find(e => e.shadowRoot).shadowRoot.querySelectorAll('.bar button')].find(b => b.getAttribute('aria-label') === 'Show the whole thread').click()`);
  await c.sleep(400); await shot('shot-fit');
} finally { c.close(); server.close(); }
