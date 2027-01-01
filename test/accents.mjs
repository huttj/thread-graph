// The graph with each color that people can choose in X, in light and dark mode. Writes dist/accents.png. Run with N=40.
import { readFileSync, writeFileSync } from 'node:fs'; import { launch } from './cdp.mjs'; import { server, posts } from './mock.mjs';
const say = { 1001: 'Thank you so much, this is wonderful and I love it', 1002: 'Which app is this? How do I get it?', 1003: 'This is awful, disgusting trash and you are an idiot', 1004: 'See https://example.com for the whole list 😂😂 lol' }; for (const p of posts) if (say[p.id]) p.text = say[p.id];
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 700, height: 430 }), code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''");
const COLORS = { Blue: '29, 155, 240', Yellow: '255, 212, 0', Pink: '249, 24, 128', Purple: '120, 86, 255', Orange: '255, 122, 0', Green: '0, 186, 124' }, url = `http://localhost:${server.address().port}/old/status/1000`, pics = [];
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`);
try {
  for (const [name, rgb] of Object.entries(COLORS)) for (const dark of [false, true]) {
    await c.send('Page.navigate', { url }); await c.sleep(350); await c.evaluate(`document.body.style.background = '${dark ? '#000' : '#fff'}'; const a = document.createElement('a'); a.href = '/x'; a.textContent = 'link'; a.style.color = 'rgb(${rgb})'; document.body.append(a); 0`); await c.evaluate(code);
    for (let i = 0; i < 200; i++) { const g = await c.evaluate('window.__tweetGraph.state()'); if (pics.length ? g.cards.length > 30 : g.finished) break; await c.sleep(50); }
    await c.evaluate(`window.__tweetGraph.select('1004')`); await c.sleep(300); await inside(`const f = [...s.querySelectorAll('.card')].filter(x => !x.classList.contains('on')); f.forEach((x, i) => i % 3 || x.classList.add('fresh')); s.querySelector('[data-kind]').classList.add('on')`); await c.sleep(450);
    pics.push([name, dark, (await c.send('Page.captureScreenshot')).data]);
  }
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1560, height: 1540, deviceScaleFactor: 1.5, mobile: false }); await c.send('Page.navigate', { url: 'about:blank' });
  await c.evaluate(`document.body.style.cssText = 'margin:12px;background:#888;display:grid;align-items:start;align-content:start;grid-template-columns:repeat(4,1fr);gap:10px;font:600 15px sans-serif'; for (const [n, d, p] of ${JSON.stringify(pics)}) { const f = document.createElement('div'), i = new Image(); i.src = 'data:image/png;base64,' + p; i.style.cssText = 'width:100%;display:block;margin-top:4px'; f.append(n + (d ? ', dark' : ', light'), i); document.body.append(f); } 0`); await c.sleep(400);
  const h = await c.evaluate('Math.ceil(document.body.lastChild.getBoundingClientRect().bottom) + 12'); writeFileSync(new URL('../dist/accents.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot', { clip: { x: 0, y: 0, width: 1560, height: Math.min(h, 1540), scale: 1 } })).data, 'base64')); console.log('ok: accents');
} finally { c.close(); server.close(); server.closeAllConnections(); }
