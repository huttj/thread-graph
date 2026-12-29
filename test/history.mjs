// The browser's Back closes the graph and Forward opens it again; with a photo open, Back closes only the photo. The tooltip of the count shows only on its text.
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { launch } from './cdp.mjs'; import { server } from './mock.mjs';
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1200, height: 800 }), code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''");
const there = () => c.evaluate('!!window.__tweetGraph'), becomes = async (want, what) => { for (let i = 0; i < 150 && (await there()) !== want; i++) await c.sleep(20); assert.equal(await there(), want, what); }, step = async js => { await c.evaluate(js + '; 0'); await c.sleep(300); };
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), where = () => c.evaluate(`location.pathname + ' ' + !!history.state?.tweetGraph`), ready = async () => { for (let i = 0; i < 400; i++) { const g = await c.evaluate('window.__tweetGraph?.state()'); if (g?.finished || (g?.paused && !g.running)) return; await c.sleep(40); } };
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(code); await ready(); await c.sleep(600);
  await step('history.back()'); await becomes(false, 'Back closes the graph'); assert.equal(await where(), '/old/status/1000 false', 'and the page stays');
  await step('history.forward()'); await becomes(true, 'Forward opens it again'); await ready(); assert.equal((await c.evaluate('window.__tweetGraph.state()')).rootId, '1000');
  await inside(`s.querySelector('.bar').firstChild.click()`); await becomes(false, 'the Back button of the graph closes it too'); await c.sleep(300); assert.equal(await where(), '/old/status/1000 false', 'and leaves no entry of its own behind');
  await step('history.forward()'); await becomes(true, 'Forward works after that too'); await ready();
  await c.evaluate(code); await becomes(false, 'the bookmark closes it'); await c.sleep(300); await c.evaluate(code); await becomes(true, 'and opens it'); await ready(); await c.sleep(500);
  // The count.
  const tip = async (x, y) => { await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await c.sleep(80); return inside(`return getComputedStyle(s.querySelector('.count'), '::after').content`); };
  await inside(`s.querySelector('.count').setAttribute('data-tip', 'X counts more'); return 1`); const r = JSON.parse(await inside(`const r = s.querySelector('.count').getBoundingClientRect(); return JSON.stringify([r.left, r.right])`));
  assert.equal(await tip(r[0] - 60, 22), 'none', 'the empty part of the bar has no tooltip'); assert.match(await tip((r[0] + r[1]) / 2, 22), /X counts more/); assert.ok(r[1] > 900, `the count is at the right, next to the tools (${r[1]})`);
  // A photo.
  if (await inside(`const b = s.querySelector('.media button[aria-label="Show the photo"]'); b?.click(); return !!b`)) { await c.sleep(100); await step('history.back()'); await c.sleep(300); assert.equal(await inside(`return s.querySelectorAll('.preview').length`), 0, 'Back closes the photo'); assert.equal(await there(), true, 'and not the graph'); assert.match(await where(), /true$/); await step('history.back()'); await becomes(false, 'the next Back closes the graph'); } else throw new Error('no photo in the thread');
  console.log('ok: history');
} finally { c.close(); server.close(); server.closeAllConnections(); }
