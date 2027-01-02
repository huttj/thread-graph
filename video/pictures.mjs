// Makes the pictures of the features on the main page, from the real graph with an invented thread, in light and dark: node video/pictures.mjs
import { readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { launch } from '../test/cdp.mjs'; import { serve, idOf } from './thread.mjs';
const R = fileURLToPath(new URL('../', import.meta.url)), site = await serve(), W = 1232, H = 720;
const code = decodeURIComponent(readFileSync(R + 'dist/bookmarklet.txt', 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''").replace(/window\.__tweetGraph\s*=\s*\{/, 'window.__fresh = ids => { for (const id of ids) nodes.get(id).fresh = true; paintNew(); }; window.__tweetGraph={');
const paper = idOf('Paper works'), lev = idOf('Beautiful and a little');
async function make(mode) {
  const c = await launch({ width: W, height: H, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--hide-scrollbars'] }), { sleep } = c;
  const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot, card = id => [...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/' + id)); ${js} })()`);
  const box = async js => JSON.parse(await inside(`const r = (() => { ${js} })().getBoundingClientRect(); return JSON.stringify([r.left, r.top, r.width, r.height])`));
  const mouse = (type, x, y, more = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, ...more }), left = { button: 'left', clickCount: 1 };
  const click = async (js, n = 1) => { const [x, y, w, h] = await box(js); for (let clickCount = 1; clickCount <= n; clickCount++) for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, x + w / 2, y + h / 2, { ...left, clickCount }); await sleep(700); };
  const near = async id => { await inside(`s.querySelector('[aria-label="Show the whole thread"]').click()`); await sleep(400); await click(`return card('${id}').querySelector('.text')`, 2); };
  const away = async () => { await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' }); await sleep(300); };
  const shot = async (name, x, y, width = 640, height = 400) => { await mouse('mouseMoved', 2, H - 2); await sleep(700); x = Math.max(0, Math.min(x, W - width)); y = Math.max(0, Math.min(y, H - height));
    writeFileSync(`${R}site/media/${name}${mode === 'dark' ? '-dark' : ''}.webp`, Buffer.from((await c.send('Page.captureScreenshot', { format: 'webp', quality: 82, clip: { x, y, width, height, scale: 1 } })).data, 'base64')); };
  try {
    await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false }); await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: mode }] });
    await c.send('Page.navigate', { url: site.at + '/old/status/1000' }); await sleep(700); await c.evaluate(`document.body.style.background = '${mode === 'dark' ? '#000' : '#fff'}'; 0`); await c.evaluate(code);
    for (let i = 0; i < 400 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await sleep(40);
    await sleep(300); await inside(`s.querySelector('[aria-label="Show the whole thread"]').click()`); await sleep(500);
    const less = () => click(`return s.querySelector('[aria-label="Zoom out"]')`); // One step further away.
    await near(paper); await less(); { const [x, y, w] = await box(`return card('${paper}')`); await shot('labels', x + w / 2 - 320, y - 20); }
    // Only the picture of the labels has the colors of the feelings. Without them, the other parts stand out.
    await inside(`s.querySelector('.paint').click(); s.querySelector('.colors .seg button').click(); s.querySelector('.paint').click()`); await sleep(500);
    await click(`return card('${lev}').querySelector('.does')`); { const [x, y, w, h] = await box(`return s.querySelector('.why')`); await shot('why', x + w / 2 - 320, y - 10); } await away();
    await near(paper); { const [a, y, b] = JSON.parse(await inside(`const t = [...(function* () { const k = document.createTreeWalker(card('${paper}').querySelector('.text'), 4); let t; while ((t = k.nextNode())) yield t; })()].find(t => t.data.includes('it is slow')), i = t.data.indexOf('it is slow'), r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 10); const q = r.getBoundingClientRect(); return JSON.stringify([q.left + 1, q.top + q.height / 2, q.right - 1])`));
      await mouse('mousePressed', a, y, left); await mouse('mouseMoved', b, y, { button: 'left', buttons: 1 }); await mouse('mouseReleased', b, y, left); await sleep(300); await c.send('Input.insertText', { text: 'Slow to write, but fast to remember.' }); await sleep(300);
      const [x, t] = await box(`return card('${paper}')`); await shot('reply', x - 14, t - 90, 672, 420); await away(); }
    await inside(`s.querySelector('[aria-label="Show the whole thread"]').click()`); await click(`return s.querySelector('[aria-label="Filters"]')`); await shot('filters', 0, 0);  await away();
    await c.evaluate(`window.__fresh(['${idOf('buy a pen')}', '${idOf('Starting tomorrow')}', '${idOf('Half of my bugs')}'])`); await near(idOf('Please try it')); await less(); { const [x, y, w] = await box(`return card('${idOf('Please try it')}')`); await shot('new', x + w / 2 - 320, y - 60); }
    console.log(mode, 'done');
  } finally { c.close(); }
}
try { await Promise.all(['light', 'dark'].map(make)); } finally { site.stop(); }
