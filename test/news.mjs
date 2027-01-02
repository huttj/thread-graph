// The update channel: new versions and messages in the replies below one post, and that thread inside the graph.
process.env.N ||= '12';
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
const { launch } = await import('./cdp.mjs'), { server, addReply } = await import('./mock.mjs');
const channel = Object.assign(addReply(null), { text: 'Thread Graph announces new versions here', who: 0 }), say = (text, who = 0) => Object.assign(addReply(channel.id), { text, who });
say('Thread Graph: An old message'); say('Thread Graph 98: Older news'); const v = say('Thread Graph 99: Faster graphs and <b>notes</b>'); v.photo = true; say('Thread Graph: Hello from the author'); say('Thread Graph 500: I am someone else', 3); say('Thread Graph 3: An old version');
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch(), errors = []; c.on((m, p) => { if (m === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description); });
const src = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)), code = src.replace(/NEWS_POST\s*=\s*["']\d*["']/, `NEWS_POST = '${channel.id}'`); assert.notEqual(code, src);
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), news = () => inside(`const n = s.querySelector('.news'); return n.hidden ? '' : n.textContent`), state = () => c.evaluate('window.__tweetGraph.state()');
const done = async root => { for (let i = 0; i < 400; i++) { const s = await state(); if (s.finished && (!root || s.rootId === root)) break; await c.sleep(20); } await c.sleep(100); };
const start = async () => { await c.evaluate('window.__tweetGraph?.close()'); await c.sleep(150); await c.evaluate(`setInterval(() => { const g = window.__tweetGraph; if (g?.state().paused) { window.pauses = (window.pauses || 0) + 1; g.more(); } }, 5); 0`); await c.evaluate(code); await done(); for (let i = 0; i < 10 && !(await news()); i++) await c.sleep(20); };
const hide = () => inside(`s.querySelector('.news .drop').click()`), press = t => inside(`[...s.querySelectorAll('button')].find(b => b.textContent === '${t}').click()`);
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(600); await c.evaluate(`{ const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); const v = window.setInterval; window.setInterval = (f, ms) => v(f, Math.min(ms, 50)); } 0`);
  await start(); assert.match(await news(), /^Thread Graph 99 is outFaster graphs and <b>notes<\/b>/, 'the newest version shows, as plain text, and a reply by another person does not count'); assert.equal(await inside(`return s.querySelectorAll('.news b').length`), 1);
  assert.match(await inside(`return s.querySelector('.news a').href`), new RegExp(`/${v.id}$`)); writeFileSync(new URL('../dist/test-news.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
  assert.match(await inside(`return s.querySelector('.news .pic img').src`), /none\.jpg\?name=small$/, 'the picture of the reply shows'); await inside(`s.querySelector('.news .pic').click()`); assert.match(await inside(`return s.querySelector('.preview img').src`), /none\.jpg\?name=large$/, 'and opens large'); await inside(`s.querySelector('.preview .x').click()`);
  await start(); assert.match(await news(), /^Thread Graph 99/, 'a message that the user did not hide shows again'); await hide(); assert.match(await news(), /^Message from Thread GraphHello from the author/, 'then the newest message shows, and version 98 does not'); await hide(); await start(); assert.equal(await news(), '', 'hidden news stay hidden, and a new user does not get the old message');
  // News that comes while the graph is open shows without a new start.
  const m2 = say('Thread Graph: What do you think?'); await c.evaluate(`window.__now = Date.now; Date.now = () => window.__now() + 6 * 6e4; 0`); for (let i = 0; i < 200 && !(await news()); i++) await c.sleep(20);
  assert.match(await news(), /What do you think\?/); assert.match(await inside(`return s.querySelector('.news a').href`), new RegExp(`in_reply_to=${m2.id}$`), 'a message has a Reply link');
  // The thread of the channel opens in the same graph, and Back returns to the first thread.
  const before = (await state()).posts; await press('Show in the graph'); await done(channel.id); let g = await state(); assert.equal(g.rootId, channel.id); assert.equal(g.posts, 8, 'the thread of the channel shows'); assert.ok(g.cards.every(x => x.id === channel.id || x.parent === channel.id), 'and no card of the first thread stays');
  assert.match(await inside(`return s.querySelector('.card.on').textContent`), /What do you think/, 'the message is selected'); assert.equal(await news(), '', 'and its box goes away'); writeFileSync(new URL('../dist/test-channel.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
  await press('Back'); await done('1000'); g = await state(); assert.equal(g.rootId, '1000'); assert.equal(g.posts, before); assert.equal(await inside(`return [...s.querySelectorAll('.bar button')].find(b => b.textContent === 'Back').getAttribute('aria-label')`), 'Back to X');
  assert.match(await c.evaluate('location.pathname'), /status\/1000$/, 'the page of X stays');
  assert.deepEqual(errors, []); console.log('ok: news');
} finally { c.close(); server.close(); server.closeAllConnections(); }
