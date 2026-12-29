// Shows the newest notice on the real X, signed out, as someone with the version before: node test/notice.mjs. Writes dist/live-notice.png.
import { readFileSync, writeFileSync } from 'node:fs'; import { launch } from './cdp.mjs';
const code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)), now = +code.match(/BUILD\s*=\s*(\d+)/)[1], old = code.replace(/BUILD\s*=\s*\d+/, `BUILD=${now - 1}`);
const c = await launch({ width: 1200, height: 800, args: ['--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'] });
try {
  await c.send('Page.navigate', { url: 'https://x.com/jack/status/20' }); for (let i = 0; i < 60 && !await c.evaluate(`location.host === 'x.com' && performance.getEntriesByType('resource').some(e => /TweetDetail/.test(e.name) && e.responseEnd)`).catch(() => false); i++) await c.sleep(400);
  console.log(await c.evaluate('location.href')); await c.evaluate(old);
  let r = ''; for (let i = 0; i < 60 && !r; i++) { await c.sleep(500); r = await c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot)?.shadowRoot, n = s?.querySelector('.news'); return n && !n.hidden && n.textContent ? JSON.stringify({ text: n.textContent, links: [...n.querySelectorAll('a')].map(a => a.textContent + ' ' + a.href), picture: n.querySelector('img')?.naturalWidth }) : ''; })()`); }
  await c.sleep(2500); writeFileSync(new URL('../dist/live-notice.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64')); console.log(`as version ${now - 1}:`, r || 'no notice', await c.evaluate('window.__tweetGraph?.state().status'));
} finally { c.close(); }
