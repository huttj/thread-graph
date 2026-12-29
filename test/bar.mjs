// Checks the loading light and the bar: the light runs on without a restart while a post loads in steps, large counts fit in the card, and Back closes the graph. Writes dist/test-bar.png.
import { readFileSync, writeFileSync } from 'node:fs'; import assert from 'node:assert/strict';
import { launch } from './cdp.mjs'; import { server, posts } from './mock.mjs';
const put = { 3: 'https://t.co/abc123', 4: 'Which notebook did you use? https://t.co/abc124', 5: 'I disagree. There is no evidence for that. https://t.co/abc125' }; for (const k in put) posts[k].text = put[k];
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1200, height: 800 });
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`);
const shot = async name => writeFileSync(new URL(`../dist/${name}.png`, import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500);
  await c.evaluate(`document.body.style.background = '#000'; { const t = window.realTimeout = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`);
  await c.evaluate(decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''").replace(/window\.__tweetGraph\s*=\s*\{/, 'window.__nodes = nodes; window.__busy = on => showBusy(nodes.get("1000"), on); window.__tweetGraph={'));
  // A large thread waits for a press on Continue.
  const wait = async () => { let g; for (let i = 0; i < 600; i++) { g = await c.evaluate('window.__tweetGraph.state()'); if (g.finished || (g.paused && !g.running)) break; await c.sleep(30); } return g; };
  let g = await wait(); assert.equal(g.finished, false); assert.ok(g.posts >= 100 && g.posts < 200, `pauses at ${g.posts} posts`); assert.match(g.status, /^\d+ posts so far$/); await c.sleep(300); await shot('test-paused');
  const asked = g.posts; await c.sleep(1000); assert.equal((await c.evaluate('window.__tweetGraph.state()')).posts, asked, 'nothing loads while it waits');
  while (!g.finished) { assert.equal(await inside(`const b = [...s.querySelectorAll('.bar button')].find(b => b.textContent === 'Continue'); b?.click(); return !!b`), true, 'Continue shows'); g = await wait(); }
  assert.ok(g.posts > asked, 'Continue loads the rest');
  await c.evaluate('window.setTimeout = window.realTimeout; 0'); await c.sleep(4200); assert.equal(await inside(`return s.querySelectorAll('.flare').length`), 0, 'every light goes away after its lap');
  const time = () => inside(`const f = s.querySelectorAll('.flare'); return f.length + ':' + (f[0]?.getAnimations({ subtree: true })[0]?.currentTime ?? '')`);
  await c.evaluate('__busy(true)'); const from = Date.now(); let last = -1;
  for (let i = 0; i < 8; i++) { await c.sleep(250); await c.evaluate('__busy(false)'); await c.sleep(150); await c.evaluate('__busy(true)'); const [n, t] = (await time()).split(':'); assert.equal(n, '1', 'one light'); assert.ok(+t > last + 300, `the light goes on: ${last} -> ${t}`); last = +t; }
  assert.ok(Math.abs(last - (Date.now() - from)) < 400, 'and it never starts again'); await shot('test-bar');
  await c.evaluate('__busy(false)'); await c.sleep(4200); assert.equal((await time()).split(':')[0], '0', 'the light ends after the last lap');
  const wide = await inside(`const n = window.__nodes.get('1000'); Object.assign(n, { replies: 17912, reposts: 88845, likes: 324812, quotes: 48213 }); n.showCounts(); const k = n.el.getBoundingClientRect(), z = k.width / 280; return JSON.stringify({ over: (n.el.querySelector('.foot').lastChild.getBoundingClientRect().right - k.right) / z, text: n.el.querySelector('.foot').textContent })`);
  console.log(wide); await shot('test-counts'); assert.ok(JSON.parse(wide).over <= 0, 'large counts fit');
  const type = v => inside(`const i = s.querySelector('input'); i.value = '${v}'; i.dispatchEvent(new Event('input'))`), at = () => inside(`return s.querySelector('.people, .bar button[aria-label="Kinds of posts"]').getBoundingClientRect().left + ':' + s.querySelector('.bar button[aria-label="Kinds of posts"]').getBoundingClientRect().left`);
  const was = await at(); await type('a'); await c.sleep(400); assert.equal(await at(), was, 'a search does not move the buttons'); {
    const at = JSON.parse(await inside(`const q = x => { const r = s.querySelector(x).getBoundingClientRect(); return [r.left, r.right]; }; return JSON.stringify([q('.hits'), q('.find button'), q('.find'), q('.count'), q('.side')])`)); assert.ok(at[0][1] <= at[1][0] + 1 && at[2][1] - at[1][1] < 6, 'the X of the search is at its right end, after the count'); assert.ok(at[3][1] < at[4][0] && at[4][1] > 1180, 'the tools are at the far right');
    await inside(`s.querySelector('.find button').click()`); await c.sleep(400); assert.equal(await inside(`return s.querySelector('input[type=search]').value + s.querySelector('.find button').hidden`), 'true', 'the X clears the search'); await type('a'); await c.sleep(400); } await shot('test-bar-search');
  assert.match(await inside(`return s.querySelector('.status').textContent`), /^\d+ posts$/, 'the count is short'); assert.match(await inside(`return s.querySelector('.count').getAttribute('data-tip')`), /^X counts 1 more/, 'its tooltip tells about missing posts');
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1170, y: 22 }); await c.sleep(200); await shot('test-bar-tip');
  await inside(`const i = s.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('input')); s.querySelector('.legend [data-kind=link]').click()`);
  const links = JSON.parse(await inside(`return JSON.stringify([...s.querySelectorAll('.card.match')].map(x => x.querySelector('.does').getAttribute('aria-label').split(' ')[0]).sort().concat(s.querySelector('.legend [data-kind=link] b').textContent))`));
  assert.deepEqual(links, ['Link', 'Pushback', 'Question', '3'], 'a post with a link keeps its other kind, and Link finds all three');
  await c.sleep(300); await shot('test-links');
  assert.equal(await inside(`return s.querySelector('.bar').firstChild.getAttribute('aria-label')`), 'Back to X');
  await inside(`s.querySelector('.bar').firstChild.click()`); assert.equal(await c.evaluate('!window.__tweetGraph'), true, 'Back closes the graph'); console.log('ok: bar');
} finally { c.close(); server.close(); server.closeAllConnections(); }
