// A posted reply marks what it quotes only while it is selected. Writes dist/test-quoted-reply.png.
import { readFileSync, writeFileSync } from 'node:fs'; import assert from 'node:assert/strict';
import { launch } from './cdp.mjs'; import { server, posts, addReply } from './mock.mjs'; const N = process.env.N; if (!N) throw new Error('Run with N=1');
posts[0].text = 'I moved my whole life to paper notebooks for a month.\nIt’s slow, and that is the point.'; const say = t => Object.assign(addReply('1000'), { text: t }).id;
const a = say('> It\'s slow, and that is\n\nSlow is not a virtue.'), b = say('What do you mean by "my whole life"? And "lif" is no word.'), d = say('No quotes here, "really none"');
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1200, height: 800 });
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`document.body.style.background = '#000'; 0`);
  const code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''"); await c.evaluate(code);
  for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(50);
  const marked = async id => { await c.evaluate(`window.__tweetGraph.select('${id}')`); await c.sleep(300); return c.evaluate(`[...(CSS.highlights.get('tweet-graph-quote') || [])].map(String).join('|')`); };
  assert.equal(await marked('1000'), ''); assert.equal(await marked(a), 'It’s slow, and that is'); writeFileSync(new URL('../dist/test-quoted-reply.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
  assert.equal(await marked(b), 'my whole life', 'only whole words'); assert.equal(await marked(d), ''); 
  // A comment and its draft change together. The post stays in its place, and the connection is there after a new start.
  const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), post = `[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/1000'))`;
  const spot = async w => JSON.parse(await inside(`const k = document.createTreeWalker((${post}).querySelector('.text'), 4); let t; while ((t = k.nextNode())) { const i = t.data.indexOf('${w}'); if (i < 0) continue; const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + ${w.length}); const b = r.getBoundingClientRect(); return JSON.stringify([b.left + 1, b.top + b.height / 2, b.right - 1]); }`));
  const mouse = (type, x, y, more = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, ...more }), left = { button: 'left', clickCount: 1 };
  const mark = async w => { const p = await spot(w); await mouse('mousePressed', p[0], p[1], left); await mouse('mouseMoved', p[2], p[1], { button: 'left', buttons: 1 }); await mouse('mouseReleased', p[2], p[1], left); await c.sleep(150); };
  const draft = () => inside(`return s.querySelector('.card.draft .write')?.value`);
  await c.evaluate(`document.cookie = 'ct0=x'; window.__tweetGraph.select('1000')`); await c.sleep(400);
  await mark('paper notebooks'); await c.send('Input.insertText', { text: 'Which ones?' }); await inside(`(${post}).querySelector('.comment').click()`); await c.sleep(500); assert.equal(await draft(), '> paper notebooks\n\nWhich ones?');
  await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(400); await mark('the point'); const p0 = await spot('the point');
  for (const w of ['For', ' whom?', ' I like', ' speed, and I think that many people do, because a day is short.']) { await c.send('Input.insertText', { text: w }); await c.sleep(120); }
  assert.deepEqual(await spot('the point'), p0, 'the post does not move while the user writes the comment'); assert.equal(await draft(), '> paper notebooks\n\nWhich ones?\n\n> the point\n\nFor whom? I like speed, and I think that many people do, because a day is short.');
  writeFileSync(new URL('../dist/test-sync.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
  await c.sleep(400); await c.evaluate('window.__tweetGraph.close()'); assert.equal(await c.evaluate(`CSS.highlights.has('tweet-graph-quote')`), false); await c.sleep(300); await c.evaluate(code); for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(50);
  await inside(`const x = s.querySelector('.card.draft .write'); x.value = x.value.replace('Which ones?', 'Which brand?'); x.dispatchEvent(new Event('input'))`); await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(400);
  const q = await spot('paper notebooks'); await mouse('mousePressed', q[0] + 5, q[1], left); await mouse('mouseReleased', q[0] + 5, q[1], left); await c.sleep(150); assert.equal(await inside(`return s.querySelector('.jot textarea')?.value`), 'Which brand?', 'still connected after a new start');
  // A draft without saved notes, as from an older version: the passages in it get their notes back, with all paragraphs.
  await inside(`const x = s.querySelector('.card.draft .write'); x.value = '> paper notebooks\\n\\nWhich brand?\\n\\nAnd why?\\n\\n> the point'; x.dispatchEvent(new Event('input'))`); await c.sleep(500);
  await c.evaluate('window.__tweetGraph.close()'); await c.sleep(400);
  await c.evaluate(`new Promise(ok => { const r = indexedDB.open('tweet-graph'); r.onsuccess = () => { const t = r.result.transaction('drafts', 'readwrite'); t.objectStore('drafts').delete('note-1000'); t.oncomplete = () => { r.result.close(); ok(0); }; }; })`);
  await c.evaluate(code); for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(50);
  await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(400);
  assert.equal(await c.evaluate(`[...(CSS.highlights.get('tweet-graph-note') || [])].map(String).sort().join('|')`), 'paper notebooks|the point', 'both passages have a note again');
  const w = await spot('paper notebooks'); await mouse('mousePressed', w[0] + 5, w[1], left); await mouse('mouseReleased', w[0] + 5, w[1], left); await c.sleep(150); assert.equal(await inside(`return s.querySelector('.jot textarea')?.value`), 'Which brand?\n\nAnd why?', 'the comment comes from the draft');
  console.log('ok: quotes');
} finally { c.close(); server.close(); server.closeAllConnections(); }
