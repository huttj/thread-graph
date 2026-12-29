// Makes the light and the dark picture of the install page, with an invented thread: N=1 node test/example-pictures.mjs
import { readFileSync, writeFileSync } from 'node:fs'; import { homedir } from 'node:os'; import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('../', import.meta.url)), { server, posts, addReply, people } = await import('./mock.mjs'), { launch } = await import('./cdp.mjs'); people.splice(0, 9, 'Mira', 'Theo', 'June', 'Sol', 'Ines', 'Kai', 'Noor', 'Lev');
const say = (up, who, text) => Object.assign(addReply(up), { who, text }).id;
posts[0].text = 'I moved my whole life to paper notebooks for a month. Here is what happened.'; const o = '1000';
const q = say(o, 1, 'Which notebook did you use? And how do you search in it?'); say(q, 0, 'A cheap one with dots. I number the pages and keep an index at the back.');
const ar = say(o, 2, 'Paper works because it is slow. When writing costs something, you only keep what matters, and that is a kind of thinking.'); say(ar, 3, 'I disagree. Slow tools just hide how much you lose. There is no evidence that it makes you think better.'); say(ar, 4, 'Thank you, this is beautiful and I needed it today');
say(o, 5, 'I tried this last year and lost my notebook on a train'); say(o, 6, 'lol my handwriting is basically encryption 😂'); say(o, 7, 'You should try pencil. It never dries out.');
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1240, height: 760 });
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), shot = async () => (await c.send('Page.captureScreenshot')).data;
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1240, height: 760, deviceScaleFactor: 2, mobile: false });
  for (const mode of ['light', 'dark']) {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`document.body.style.background = '${mode === 'dark' ? '#000' : '#fff'}'; { const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`); await c.evaluate(decodeURIComponent(readFileSync(R + 'dist/bookmarklet.txt', 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''"));
  for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(30);
  await c.evaluate(`window.__tweetGraph.select('${ar}')`); await c.sleep(500);
  console.log(await inside(`return [...s.querySelectorAll('.card')].map(x => (x.querySelector('.does')?.getAttribute('aria-label') || '-') + ' | ' + x.querySelector('.text').textContent.slice(0, 60)).join('\\n')`));
  await inside(`s.querySelector('.view').dispatchEvent(new WheelEvent('wheel', { deltaX: 75, deltaY: 60, bubbles: true, composed: true, cancelable: true }))`); await c.sleep(300);
  await inside(`s.querySelector('.card.on .does')?.click()`); await c.sleep(300); writeFileSync(`${homedir()}/.codinger/artifacts/thread-graph-bookmarklet/data/example${mode === 'dark' ? '-dark' : ''}.png`, Buffer.from(await shot(), 'base64'));
  }
} finally { c.close(); server.close(); server.closeAllConnections(); }
