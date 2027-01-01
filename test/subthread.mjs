// The order of loading: the thread that the user opened comes first, from the top down, then the rest. The menu of a post loads its thread. Also the dates.
process.env.N = '2'; import { readFileSync, writeFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { launch } from './cdp.mjs';
const { server, posts, addReply, removePost } = await import('./mock.mjs'), DAY = 864e5;
// The first post has 400 single replies. Two of its replies, A and B, have threads below them: 12 replies, each with 3 more, and 2 below the first of those.
const thread = () => { const top = addReply('1000'); top.next = Array.from({ length: 12 }, () => { const b = addReply(top.id); b.next = Array.from({ length: 3 }, () => addReply(b.id)); b.next[0].next = [addReply(b.next[0].id), addReply(b.next[0].id)]; return b; }); return top; };
const B = thread(); for (let i = 0; i < 400; i++) addReply('1000'); const A = thread();
A.time = Date.now() - 363 * DAY; A.next[0].time = Date.now() - 366 * DAY;
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1200, height: 800, args: ['--lang=en-US'] }), base = `http://localhost:${server.address().port}`, code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''");
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), state = () => c.evaluate('window.__tweetGraph.state()');
let asked = []; c.on((m, p) => { const v = m === 'Network.requestWillBeSent' && /TweetDetail/.test(p.request.url) && new URL(p.request.url).searchParams.get('variables'); if (v) asked.push(JSON.parse(v).focalTweetId); });
const ready = async () => { await c.sleep(150); let g; for (let i = 0; i < 600; i++) { g = await state(); if (!g.running) break; await c.sleep(30); } return g; };
const open = async id => { await c.send('Page.navigate', { url: `${base}/old/status/${id}` }); await c.sleep(500); asked = []; await c.evaluate(`{ const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`); await c.evaluate(code); return ready(); };
const has = (g, id) => g.cards.some(x => x.id === id), all = t => [t, ...(t.next || []).flatMap(all)], card = id => `[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${id}'))`;
const level = new Map(); for (const t of [A, B]) { level.set(t.id, 0); for (const b of t.next) { level.set(b.id, 1); for (const d of b.next) level.set(d.id, 2); } }
const inA = new Set(all(A).map(p => p.id)), steps = list => list.filter(id => id !== '1000').map(id => level.get(id)), sorted = l => assert.deepEqual(l, [...l].sort((a, b) => a - b), 'the posts above come before the posts below');
const right = async (id, at = '.text') => { await c.evaluate(`window.__tweetGraph.select('${id}')`); await c.sleep(600); const [x, y] = JSON.parse(await inside(`const r = (${card(id)}).querySelector('${at}').getBoundingClientRect(); return JSON.stringify([r.left + 12, r.top + 8])`));
  for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x, y, button: 'right', clickCount: 1 }); await c.sleep(100); return inside(`return [...s.querySelectorAll('.menu.all button')].map(b => b.textContent).join()`); };
const choose = async (text, loads = true) => { asked = []; await inside(`[...s.querySelectorAll('.menu.all button')].find(b => b.textContent === '${text}').click()`); assert.equal((await state()).running, loads, 'the loading starts at once'); return ready(); };
try {
  let g = await open(A.id); assert.equal(g.rootId, '1000'); assert.equal(g.paused, true);
  for (const p of all(A)) assert.ok(has(g, p.id), 'the whole thread that the user opened is there at the first pause');
  const first = asked.slice(asked.lastIndexOf('1000', 3) + 1), end = first.indexOf('1000'), own = first.slice(0, end < 0 ? undefined : end); // The first requests go up to the first post.
  assert.ok(own.length > 12 && own.every(id => inA.has(id)), `only that thread loads until it is complete: ${own}`); sorted(steps(own));
  // The dates.
  const date = id => inside(`return (${card(id)}).querySelector('.time a').textContent`); assert.match(await date(A.id), /^[A-Z][a-z]{2} \d+$/); assert.match(await date(A.next[0].id), /^\d+\/\d+\/\d\d$/);
  // The menu of a post. B is there after enough pauses.
  for (let i = 0; i < 9 && !has(g, B.id); i++) { await c.evaluate('window.__tweetGraph.more(); 0'); g = await ready(); } assert.ok(has(g, B.id)); assert.ok(!has(g, B.next[9].id), 'the thread of B is not loaded yet');
  assert.equal(await right(B.id), 'Load thread,Copy post,Copy post with labels'); writeFileSync(new URL('../dist/test-subthread.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
  g = await choose('Load thread'); for (const p of all(B)) assert.ok(has(g, p.id)); assert.ok(asked.every(id => level.has(id) && !inA.has(id)), `only the thread of B: ${asked}`); sorted(steps(asked)); assert.equal(g.paused, true, 'after that thread, the graph waits');
  // The thread is complete, so the menu offers to refresh it. That finds new replies at each level, also on a later page, and a deleted one.
  const fresh = [addReply(B.id), addReply(B.next[3].next[2].id), addReply(B.next[0].next[0].next[1].id)], lost = B.next[4].next[1].id; removePost(lost);
  assert.equal(await right(B.id), 'Refresh thread,Copy post,Copy post with labels'); g = await choose('Refresh thread'); for (const p of fresh) assert.ok(has(g, p.id), `a new reply to ${p.parent}`); assert.ok(!has(g, lost), 'the deleted post is gone'); assert.ok(asked.every(id => id === lost || (level.has(id) && !inA.has(id))), `only the thread of B: ${asked}`); assert.equal(await inside(`return s.querySelectorAll('.card.busy').length`), 0);
  assert.equal(await right(B.id), 'Refresh thread,Copy post,Copy post with labels'); await inside(`s.querySelector('.pane').focus()`); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' });
  // A post without replies has only the copy items. The copy holds that one post. A link keeps the browser's own menu.
  await c.evaluate(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.copied = t; } } }); 0`); const leaf = B.next[0].next[1];
  for (const [item, label] of [['Copy post', false], ['Copy post with labels', true]]) { assert.equal(await right(leaf.id), 'Copy post,Copy post with labels'); await choose(item, false); const text = await c.evaluate('window.copied'); assert.match(text, /^Bo \(@bo\), replies to @bo · .* likes/); assert.ok(text.includes('a new reply') && text.endsWith(`/status/${leaf.id}\n`)); assert.equal(text.includes('\nLabel: '), label); assert.equal(text.match(/@bo\)/g).length, 1, 'only that post'); }
  assert.equal(asked.length, 0, 'a copy asks X for nothing'); assert.equal(await right(B.id, '.time a'), '');
  for (let i = 0; i < 40 && !g.finished; i++) { await c.evaluate('window.__tweetGraph.more(); 0'); g = await ready(); } assert.equal(g.posts, posts.length, 'Continue loads the rest');
  // A saved thread, opened at a post in the middle: that post is first, and new replies to the first post still come.
  await c.evaluate('window.__tweetGraph.close()'); await c.sleep(300); const late = addReply(B.next[5].id), top = addReply('1000');
  g = await open(B.id); assert.equal(asked[0], B.id, `the post that the user opened is the first request: ${asked}`); for (let i = 0; i < 40 && !g.finished; i++) { await c.evaluate('window.__tweetGraph.more(); 0'); g = await ready(); }
  assert.ok(has(g, late.id) && has(g, top.id)); assert.ok(asked.indexOf(B.next[5].id) < asked.indexOf('1000'), `the new reply in that thread comes first: ${asked}`);
  console.log('ok: subthread');
} finally { c.close(); server.close(); server.closeAllConnections(); }
