// A quoted post inside a card: its date is a link, and a click shows all of it. Writes dist/test-quoted-card.png.
import { readFileSync, writeFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { launch } from './cdp.mjs'; import { server } from './mock.mjs';
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1200, height: 800 });
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot, k = s.querySelector('.card.on'), q = k.querySelector('.quote'); ${js} })()`), shot = async n => writeFileSync(new URL(`../dist/${n}.png`, import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''"));
  for (let i = 0; i < 600; i++) { const g = await c.evaluate('window.__tweetGraph.state()'); if (g.finished) break; if (g.paused && !g.running) await c.evaluate('window.__tweetGraph.more(); 0'); await c.sleep(50); }
  await c.evaluate(`window.__tweetGraph.select('1005')`); await c.sleep(700);
  const look = async () => JSON.parse(await inside(`return JSON.stringify({ h: k.offsetHeight, cut: q.querySelector('.said').scrollHeight > q.querySelector('.said').clientHeight + 1, more: q.classList.contains('long') })`)), overlap = () => c.evaluate(`{ const g = window.__tweetGraph.state().cards; g.filter(a => g.some(b => a.id < b.id && a.x < b.x + 280 && b.x < a.x + 280 && a.y < b.y + b.h && b.y < a.y + a.h)).length }`);
  assert.match(await inside(`return q.querySelector('.time a').href + ' ' + q.querySelector('.time a').textContent`), /\/quoted\/status\/77 Dec 28$/); const a = await look(); assert.equal(a.cut, true); assert.equal(a.more, true); await shot('test-quoted-card');
  await inside(`q.querySelector('.said').click()`); await c.sleep(500); const b = await look(); assert.equal(b.cut, false, 'the whole text shows'); assert.ok(b.h > a.h + 40, 'the card grows'); assert.equal(await overlap(), 0, 'and the other posts make room'); await shot('test-quoted-open');
  await inside(`q.querySelector('.said').click()`); await c.sleep(500); assert.equal((await look()).h, a.h, 'and it closes again'); console.log('ok: quoted');
} finally { c.close(); server.close(); server.closeAllConnections(); }
