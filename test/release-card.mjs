// Makes the preview image of a release from the real graph with an invented thread: N=1 node test/release-card.mjs. Change the version and the three points in the page below.
import { readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('../', import.meta.url)), { server, posts, addReply, people } = await import('./mock.mjs'), { launch } = await import('./cdp.mjs'); people.splice(0, 9, 'Mira', 'Theo', 'June', 'Sol', 'Ines', 'Kai', 'Noor', 'Lev');
const say = (up, who, text) => Object.assign(addReply(up), { who, text }).id;
posts[0].text = 'I moved my whole life to paper notebooks for a month. Here is what happened.'; const o = '1000';
const q = say(o, 1, 'Which notebook did you use? And how do you search in it?'); say(q, 0, 'A cheap one with dots. I number the pages and keep an index at the back.');
const ar = say(o, 2, 'Paper works because it is slow. When writing costs something, you only keep what matters, and that is a kind of thinking.'); say(ar, 3, 'I disagree. Slow tools just hide how much you lose. There is no evidence that it makes you think better.'); const fresh = say(ar, 4, 'Thank you, this is beautiful and I needed it today');
say(o, 5, 'I tried this last year and lost my notebook on a train'); say(o, 6, 'lol my handwriting is basically encryption 😂'); say(o, 7, 'You should try pencil. It never dries out.');
[2140, 96, 31, 412, 58, 7, 24, 183, 12].forEach((k, i) => { posts[i ? posts.length - 9 + i : 0].likes = k; });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1180, height: 900 });
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), shot = async () => (await c.send('Page.captureScreenshot')).data;
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 900, deviceScaleFactor: 2, mobile: false });
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`document.body.style.background = '#000'; { const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`); await c.evaluate(decodeURIComponent(readFileSync(R + 'dist/bookmarklet.txt', 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''").replace(/window\.__tweetGraph\s*=\s*\{/, 'window.__fresh = ids => { for (const id of ids) nodes.get(id).fresh = true; paintNew(); }; window.__busy = id => showBusy(nodes.get(id), true); window.__tweetGraph={'));
  for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(30);
  await c.evaluate(`window.__tweetGraph.select('${ar}')`); await c.sleep(500);
  console.log(await inside(`return [...s.querySelectorAll('.card')].map(x => (x.querySelector('.does')?.getAttribute('aria-label') || '-') + ' | ' + x.querySelector('.text').textContent.slice(0, 60)).join('\\n')`));
  // New replies, the filters, and the light around a loading post.
  await inside(`s.querySelector('.view').dispatchEvent(new WheelEvent('wheel', { deltaX: -70, deltaY: 0, bubbles: true, composed: true, cancelable: true }))`); await c.sleep(200);
  await inside(`s.querySelector('[aria-label="Filters"]').click()`); await c.sleep(200);
  await c.evaluate(`window.__fresh(['${fresh}', '${q}']); window.__busy('1000')`); await inside(`for (const a of s.querySelector('.flare').getAnimations({ subtree: true })) { a.pause(); a.currentTime = 0.2 * 3200; }`);
  await c.sleep(200); writeFileSync('/tmp/thread-graph-card.png', Buffer.from(await shot(), 'base64'));
  const page = `<!doctype html><meta charset="utf-8"><style>body{margin:0;width:1600px;height:900px;overflow:hidden;background:#101216;color:#ececf0;font:26px/1.45 -apple-system,sans-serif;display:flex}
.t{width:470px;flex:none;padding:84px 0 0 60px;box-sizing:border-box}h1{font-size:54px;line-height:1.1;margin:0 0 6px}.v{color:#4aa3ef;font-weight:600;margin:0 0 44px}p{margin:0 0 26px;padding-right:44px}b{display:block;font-size:28px}
.g{flex:1;margin:60px 0 0 0;border-radius:10px 0 0 0;overflow:hidden;box-shadow:0 0 0 1px #3d4048,0 20px 80px #000}.g img{display:block;width:1130px}</style><div class="t"><h1>Thread Graph</h1><div class="v">Version 16</div><p><b>Filters</b>Set a range of likes, or keep only the threads.</p><p><b>What is new</b>See the replies since your last visit.</p><p><b>Send to a chat</b>Share a post without leaving the graph.</p></div><div class="g"><img src="data:image/png;base64,${readFileSync('/tmp/thread-graph-card.png').toString('base64')}"></div>`;
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }); const { frameTree } = await c.send('Page.getFrameTree'); await c.send('Page.navigate', { url: 'about:blank' }); await c.sleep(200); await c.send('Page.setDocumentContent', { frameId: (await c.send('Page.getFrameTree')).frameTree.frame.id, html: page }); await c.sleep(600);
  writeFileSync(R + 'dist/release/thread-graph-16.png', Buffer.from(await shot(), 'base64'));
} finally { c.close(); server.close(); server.closeAllConnections(); }
