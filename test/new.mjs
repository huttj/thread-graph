// Replies that came after the thread was last opened are new until the user selects them. Writes dist/test-new.png. Run with N=1.
import { readFileSync, writeFileSync } from 'node:fs'; import assert from 'node:assert/strict'; if (!process.env.N) throw new Error('Run with N=1');
import { launch } from './cdp.mjs'; import { server, posts, addReply } from './mock.mjs';
posts[0].text = 'I moved my whole life to paper notebooks for a month. Here is what happened.'; const say = (up, text, ago) => { const p = addReply(up); Object.assign(p, { text }); if (ago !== undefined) p.time = Date.now() - ago; return p.id; };
const a = say('1000', 'Which notebook did you use?'), b = say('1000', 'Paper works because it is slow.');
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1200, height: 800 });
const code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''");
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), shot = async name => writeFileSync(new URL(`../dist/${name}.png`, import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
const start = async () => { await c.evaluate('window.__tweetGraph?.close()'); await c.sleep(300); await c.evaluate(code); for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(30); await c.sleep(300); };
const chip = () => inside(`const b = [...s.querySelectorAll('.bar button')].find(b => /^\\d+ new$/.test(b.textContent)); return b && !b.hidden ? b.textContent : ''`), dots = () => inside(`return [...s.querySelectorAll('.card.fresh .text')].map(x => x.textContent).sort().join('|')`);
const press = () => inside(`[...s.querySelectorAll('.bar button')].find(b => /^\\d+ new$/.test(b.textContent)).click()`);
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`document.body.style.background = '#000'; 0`);
  await start(); assert.equal(await chip(), '', 'nothing is new the first time'); await start(); assert.equal(await chip(), '', 'and nothing without new replies'); await c.sleep(50);
  say(a, 'A cheap one with dots, I guess?', -2000); say('1000', 'You should try pencil.', -4000); say(b, 'An old reply that X did not show before.', 864e5);
  await start(); assert.equal(await chip(), '2 new'); assert.equal(await dots(), 'A cheap one with dots, I guess?|You should try pencil.', 'an older reply is not new'); await shot('test-new');
  // The button dims all other posts, and does not move the view when a new reply is in it.
  const bright = () => inside(`return s.querySelector('.world').classList.contains('only') ? [...s.querySelectorAll('.card.match .text')].map(x => x.textContent).sort().join('|') : 'all'`), place = () => inside(`return s.querySelector('.world').style.transform`), pick = w => inside(`const x = [...s.querySelectorAll('.card')].find(x => x.querySelector('.text').textContent.startsWith('${w}')); x.querySelector('.text').click(); return 1`);
  const both = 'A cheap one with dots, I guess?|You should try pencil.', cam = await place(); await press(); await c.sleep(500); assert.equal(await bright(), both); assert.equal(await place(), cam, 'the view stays'); await shot('test-new-only');
  await pick('You should'); await c.sleep(300); assert.equal(await dots(), 'A cheap one with dots, I guess?', 'a selected reply is not new any more'); assert.equal(await bright(), both, 'but it stays bright while the button is on');
  await press(); assert.equal(await bright(), 'all'); assert.equal(await chip(), '1 new'); await start(); assert.equal(await chip(), '1 new', 'a reply stays new until it is selected'); await pick('A cheap'); await c.sleep(300); assert.equal(await chip(), '');
  say('1000', 'One more', -3e4); say('1000', 'And another', -3e4); await start(); assert.equal(await chip(), '2 new'); await inside(`s.querySelector('[aria-label="Mark all as seen"]').click()`); assert.equal(await chip() + await dots(), ''); await start(); assert.equal(await chip(), '', 'the browser remembers it'); console.log('ok: new');
} finally { c.close(); server.close(); server.closeAllConnections(); }
