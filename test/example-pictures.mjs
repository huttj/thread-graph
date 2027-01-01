// Makes the light and the dark picture of the README (docs/) and of the install page, with an invented thread: N=1 node test/example-pictures.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { homedir } from 'node:os'; import { fileURLToPath } from 'node:url';
const R = fileURLToPath(new URL('../', import.meta.url)), { server, posts, addReply, people } = await import('./mock.mjs'), { launch } = await import('./cdp.mjs'); people.splice(0, 9, 'Mira', 'Theo', 'June', 'Sol', 'Ines', 'Kai', 'Noor', 'Lev');
const say = (up, who, text) => Object.assign(addReply(up), { who, text }).id;
posts[0].text = 'I moved my whole life to paper notebooks for a month. Here is what happened.'; const o = '1000';
const q = say(o, 1, 'Which notebook did you use? And how do you search in it?'); say(q, 0, 'A cheap one with dots. I number the pages and keep an index at the back.');
const ar = say(o, 2, 'Paper works because it is slow. When writing costs something, you only keep what matters, and that is a kind of thinking.');
const no = say(ar, 3, 'This is awful advice. You are ruining your work with stupid slow tools, and I hate it.'), fresh = say(ar, 4, 'Thank you, this is beautiful and I needed it today. I love it, and it is so funny 😂');
say(no, 6, 'lol my handwriting is basically encryption 😂'); say(no, 5, 'I lost my notebook on a train last year. So sad, I still miss it.'); const lev = say(fresh, 7, 'Beautiful and a little sad. I hope that you find your way back to paper!');
[2140, 96, 31, 412, 58, 7, 24, 183, 12].forEach((k, i) => { posts[i ? posts.length - 9 + i : 0].likes = k; });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1240, height: 760, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), shot = async () => (await c.send('Page.captureScreenshot')).data;
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1240, height: 760, deviceScaleFactor: 2, mobile: false });
  for (const mode of ['light', 'dark']) {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`document.body.style.background = '${mode === 'dark' ? '#000' : '#fff'}'; { const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`); await c.evaluate(decodeURIComponent(readFileSync(R + 'dist/bookmarklet.txt', 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''"));
  for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(30);
  await c.evaluate(`window.__tweetGraph.select('${ar}')`); await c.sleep(500);
  console.log(await inside(`return [...s.querySelectorAll('.card')].map(x => (x.querySelector('.does')?.getAttribute('aria-label') || '-') + ' | ' + x.querySelector('.text').textContent.slice(0, 60)).join('\\n')`));
  await inside(`s.querySelector('.view').dispatchEvent(new WheelEvent('wheel', { deltaX: 75, deltaY: 60, bubbles: true, composed: true, cancelable: true }))`); await c.sleep(300);
  await inside(`[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${fresh}')).querySelector('.does').click()`); await c.sleep(300); const name = `example${mode === 'dark' ? '-dark' : ''}.png`, picture = Buffer.from(await shot(), 'base64'), page = `${homedir()}/.codinger/artifacts/thread-graph-bookmarklet/data/`; writeFileSync(`${R}docs/${name}`, picture); if (existsSync(page)) writeFileSync(page + name, picture);
  }
} finally { c.close(); server.close(); server.closeAllConnections(); }
