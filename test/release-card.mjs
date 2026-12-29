// Makes the preview image of a release from the real graph with an invented thread: N=1 node test/release-card.mjs. Change the version and the three points in the page below.
import { readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('../', import.meta.url)), { server, posts, addReply, people } = await import('./mock.mjs'), { launch } = await import('./cdp.mjs'); people.splice(0, 9, 'Mira', 'Theo', 'June', 'Sol', 'Ines', 'Kai', 'Noor', 'Lev');
const say = (up, who, text) => Object.assign(addReply(up), { who, text }).id;
posts[0].text = 'I moved my whole life to paper notebooks for a month. Here is what happened.'; const o = '1000';
const q = say(o, 1, 'Which notebook did you use? And how do you search in it?'); say(q, 0, 'A cheap one with dots. I number the pages and keep an index at the back.');
const ar = say(o, 2, 'Paper works because it is slow. When writing costs something, you only keep what matters, and that is a kind of thinking.'); say(ar, 3, 'I disagree. Slow tools just hide how much you lose. There is no evidence that it makes you think better.'); say(ar, 4, 'Thank you, this is beautiful and I needed it today');
say(o, 5, 'I tried this last year and lost my notebook on a train'); say(o, 6, 'lol my handwriting is basically encryption 😂'); say(o, 7, 'You should try pencil. It never dries out.');
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1180, height: 900 });
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), shot = async () => (await c.send('Page.captureScreenshot')).data;
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 900, deviceScaleFactor: 2, mobile: false });
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`document.body.style.background = '#000'; { const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`); await c.evaluate(decodeURIComponent(readFileSync(R + 'dist/bookmarklet.txt', 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''").replace(/window\.__tweetGraph\s*=\s*\{/, 'window.__busy = id => showBusy(nodes.get(id), true); window.__tweetGraph={'));
  for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(30);
  await c.evaluate(`window.__tweetGraph.select('${ar}')`); await c.sleep(500);
  console.log(await inside(`return [...s.querySelectorAll('.card')].map(x => (x.querySelector('.does')?.getAttribute('aria-label') || '-') + ' | ' + x.querySelector('.text').textContent.slice(0, 60)).join('\\n')`));
  // Two passages with comments, their draft below, and the light around a loading post.
  const spot = async w => JSON.parse(await inside(`const t = s.querySelector('.card.on .text').firstChild, i = t.data.indexOf('${w}'), r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + ${w.length}); const b = r.getClientRects(), a = b[0], z = b[b.length - 1]; return JSON.stringify([a.left + 1, a.top + 8, z.right - 1, z.top + 8])`));
  const mouse = (type, x, y, more = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, ...more }), left = { button: 'left', clickCount: 1 };
  const mark = async (w, note) => { const p = await spot(w); await mouse('mousePressed', p[0], p[1], left); await mouse('mouseMoved', p[2], p[3], { button: 'left', buttons: 1 }); await mouse('mouseReleased', p[2], p[3], left); await c.sleep(200); await c.send('Input.insertText', { text: note }); await c.sleep(200); };
  await mark('it is slow', 'This is why I love it.'); await inside(`s.querySelector('.card.on .comment').click()`); await c.sleep(500); await c.evaluate(`window.__tweetGraph.select('${ar}')`); await c.sleep(500);
  await inside(`s.querySelector('.view').dispatchEvent(new WheelEvent('wheel', { deltaX: 60, deltaY: 40, bubbles: true, composed: true, cancelable: true }))`); await c.sleep(300);
  await inside(`s.querySelector('.card.draft .tag').textContent = 'You'`);
  await mark('you only keep what matters', 'So true! It made me buy a notebook today.'); await c.evaluate(`window.__busy('1000')`); await inside(`for (const a of s.querySelector('.flare').getAnimations({ subtree: true })) { a.pause(); a.currentTime = 0.44 * 2200; }`);
  await c.sleep(200); writeFileSync('/tmp/thread-graph-card.png', Buffer.from(await shot(), 'base64'));
  const page = `<!doctype html><meta charset="utf-8"><style>body{margin:0;width:1600px;height:900px;overflow:hidden;background:#101216;color:#ececf0;font:26px/1.45 -apple-system,sans-serif;display:flex}
.t{width:470px;flex:none;padding:84px 0 0 60px;box-sizing:border-box}h1{font-size:54px;line-height:1.1;margin:0 0 6px}.v{color:#4aa3ef;font-weight:600;margin:0 0 44px}p{margin:0 0 26px;padding-right:44px}b{display:block;font-size:28px}
.g{flex:1;margin:60px 0 0 0;border-radius:10px 0 0 0;overflow:hidden;box-shadow:0 0 0 1px #3d4048,0 20px 80px #000}.g img{display:block;width:1130px}</style><div class="t"><h1>Thread Graph</h1><div class="v">Version 15</div><p><b>Drafts stay in sync</b>Highlight a passage and comment. Your draft changes as you type.</p><p><b>Highlights stay</b>They go away when you send, not before.</p><p><b>Big threads pause</b>After about 150 posts, you choose if it loads more.</p></div><div class="g"><img src="data:image/png;base64,${readFileSync('/tmp/thread-graph-card.png').toString('base64')}"></div>`;
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }); const { frameTree } = await c.send('Page.getFrameTree'); await c.send('Page.navigate', { url: 'about:blank' }); await c.sleep(200); await c.send('Page.setDocumentContent', { frameId: (await c.send('Page.getFrameTree')).frameTree.frame.id, html: page }); await c.sleep(600);
  writeFileSync(R + 'dist/release/thread-graph-15.png', Buffer.from(await shot(), 'base64'));
} finally { c.close(); server.close(); server.closeAllConnections(); }
