// Runs the built bookmarklet on the real x.com as a logged-out visitor. X returns only a few replies there.
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from './cdp.mjs';
const code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice('javascript:'.length));
const c = await launch({ args: ['--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'] });
c.on((m, p) => { if (m === 'Runtime.exceptionThrown') console.log('page error:', (p.exceptionDetails.exception?.description || '').slice(0, 200)); });
try {
  await c.send('Page.navigate', { url: process.argv.find(a => a.startsWith('https://')) || 'https://x.com/jack/status/20' });
  for (let i = 0; i < 40 && !await c.evaluate(`performance.getEntriesByType('resource').some(e => /TweetDetail/.test(e.name) && e.responseEnd)`); i++) await c.sleep(300);
  // The page's list of requests can be empty or full, so the bookmarklet must work without it.
  if (process.argv.includes('--no-list')) await c.evaluate('performance.clearResourceTimings()');
  await c.evaluate(code);
  let s; for (let i = 0; i < 50; i++) { s = await c.evaluate('window.__tweetGraph.state()'); if (s.finished || !s.running) break; await c.sleep(500); }
  await c.sleep(1000);
  writeFileSync(new URL('../dist/live.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
  console.log(s.status, '| finished:', s.finished, '| cards:', s.cards.length);
} finally { c.close(); }
