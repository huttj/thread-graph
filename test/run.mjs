// Runs the built bookmarklet in headless Chrome against the mock API, and checks the graph.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from './cdp.mjs';
import { server, posts, GONE, requests, scriptRequests } from './mock.mjs';
import * as mock from './mock.mjs';
const { addReply } = mock;
posts.find(p => p.id === '1008').text = 'Thank you so much, this is wonderful and I love it';
posts.find(p => p.id === '1013').text = 'Which app is this? How do I get it?';
posts.find(p => p.id === '1015').text = 'This is awful, disgusting trash and you are an idiot';
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;
const code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice('javascript:'.length)).replace(/NEWS_POST\s*=\s*["']\d*["']/, m => process.argv.includes('--stale') ? m : "NEWS_POST = ''");
const c = await launch();
const errors = [], started = Date.now();
c.on((m, p) => { if (m === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text); });
const state = () => c.evaluate('window.__tweetGraph.state()');
const shot = async name => writeFileSync(new URL(`../dist/${name}.png`, import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`);
const overlapping = l => { let n = 0; for (const a of l) for (const b of l) if (a.id < b.id && a.x < b.x + 280 && b.x < a.x + 280 && a.y < b.y + b.h && b.y < a.y + a.h) n++; return n; };
const mouse = (type, x, y, o = {}) => c.send('Input.dispatchMouseEvent', { type, x, y, ...o });
try {
  await c.send('Page.navigate', { url: `${base}/${process.argv.includes('--logged-in') ? 'old' : 'ada'}/status/1003${process.argv.includes('--no-script') ? '?no-script' : ''}` }); await c.sleep(800); // Opens a reply, not the first post.
  // Shortens the pauses between requests, so that the test is fast.
  await c.evaluate(`{ const t = window.setTimeout; window.setTimeout = (f, ms) => t(f, Math.min(ms, 5)); } 0`);
  if (process.argv.includes('--no-list')) await c.evaluate('performance.clearResourceTimings()');
  // A saved request from an older version of X must not stop the graph.
  if (process.argv.includes('--stale')) await c.evaluate(`performance.clearResourceTimings(); localStorage.setItem('tweet-graph-template-in', JSON.stringify({ url: location.origin + '/graphql/OLD/TweetDetail?variables=%7B%22focalTweetId%22%3A%221%22%7D', method: 'GET' }))`);
  await c.evaluate(`{ window.moves = 0; const p = history.pushState; history.pushState = function (a, b, u) { if (/status/.test(u) && !location.href.endsWith(u)) window.moves++; return p.apply(this, arguments); }; } 0`);
  // The graph pauses after about 150 posts. This presses Continue.
  await c.evaluate(`setInterval(() => { const g = window.__tweetGraph; if (g?.state().paused) { window.pauses = (window.pauses || 0) + 1; g.more(); } }, 5); 0`);
  await c.evaluate(code);
  await c.evaluate(`window.counts = new Set(); setInterval(() => { const g = window.__tweetGraph; if (g) { counts.add(g.state().cards.length); window.sawBusy ||= !![...document.body.children].find(e => e.shadowRoot).shadowRoot.querySelector('.card.busy'); } }, 4); 0`);
  let s; for (let i = 0; i < 1500; i++) { s = await state(); if (s.finished) break; await c.sleep(20); }
  assert.ok(await c.evaluate('counts.size') > 3, 'the graph grows while the thread loads');
  assert.equal(await c.evaluate('window.sawBusy'), true, 'a post shows that its replies are loading');
  assert.equal(await inside(`return s.querySelectorAll('.card.busy').length`), 0, 'no loading sign stays');
  assert.equal(s.finished, true, s.status);
  assert.ok(await c.evaluate('window.pauses') >= 1, 'a large thread pauses');
  assert.match(await c.evaluate('location.pathname + window.at'), /status\/10031003$/, 'the page shows the first post again');
  assert.equal(s.rootId, '1000');
  if (process.argv.includes('--logged-in')) {
    const script = !process.argv.includes('--no-script');
    assert.equal(scriptRequests > 5, script, `requests built from the main script: ${scriptRequests} of ${requests}`);
    assert.equal(await c.evaluate('window.moves > 0'), !script, 'the page moves to another post only without the main script');
  }
  assert.equal(s.posts, posts.length - 1, 'all posts are loaded, except the deleted one');
  assert.equal(s.cards.filter(x => x.missing).length, posts.some(p => p.parent === GONE) ? 1 : 0);
  let overlaps = 0;
  for (const a of s.cards) for (const b of s.cards) if (a.id < b.id && a.x < b.x + 280 && b.x < a.x + 280 && a.y < b.y + b.h && b.y < a.y + a.h) overlaps++;
  assert.equal(overlaps, 0, 'no card covers another');
  const at = new Map(s.cards.map(x => [x.id, x]));
  for (const x of s.cards) if (x.parent && at.has(x.parent) && !(x.parent === '1000' && x.y < 0)) assert.ok(x.y >= at.get(x.parent).y + at.get(x.parent).h, 'a reply is below its parent');
  const depthOf = id => 1 + Math.max(0, ...s.cards.filter(x => x.parent === id).map(x => depthOf(x.id)));
  const branches = s.cards.filter(x => x.parent === '1000').map(x => [x.x, depthOf(x.id)]).filter(x => x[1] > 1).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  assert.deepEqual(branches, [...branches].sort((a, b) => b - a), 'deeper conversations are on the left');
  assert.equal(mock.searches, 1, 'one run searches once');
  // Kinds: an icon for what a post does, a color for how it sounds, and a legend that dims the others.
  {
    const card = id => `[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${id}'))`;
    const kind = id => inside(`const e = ${card(id)}; return (e.querySelector('.does')?.getAttribute('aria-label') || '-') + '|' + (e.matches('.tone') ? e.style.getPropertyValue('--tone') : '-')`);
    assert.match(await kind('1008'), /\|var\(--warm\)$/, 'thanks are warm'); assert.match(await kind('1013'), /^Asks/, 'a question has its icon'); assert.match(await kind('1015'), /\|var\(--angry\)$/, 'an insult is angry');
    // A click on the icon gives the reason, and a way to correct and report the label.
    // A post without a clear move has an icon too, with the same panel. The tooltip stands outside the card.
    { const none = await inside(`const x = s.querySelector('.card:not(.draft) .none'); if (!x) return ''; x.id = 'none1'; return x.getAttribute('aria-label')`); assert.match(none, /^(No clear move|Maybe)/); const id = await inside(`return s.querySelector('#none1').closest('.card').querySelector('.time a').href.split('/').pop()`); await c.evaluate(`window.__tweetGraph.select('${id}')`); await c.sleep(400);
      const r = JSON.parse(await inside(`const r = s.querySelector('#none1').getBoundingClientRect(); return JSON.stringify([r.left + 8, r.top + 8])`)); await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r[0], y: r[1] }); await c.sleep(100); assert.match(await inside(`const t = s.querySelector('.tip'); return t.hidden ? '' : t.textContent`), /^(No clear move|Maybe)/); await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 3, y: 300 }); await c.sleep(100); assert.equal(await inside(`return s.querySelector('.tip').hidden`), true);
      await inside(`s.querySelector('#none1').click()`); assert.match(await inside(`return s.querySelector('.menu.why').textContent`), /^(Not sure|Maybe).*Warm.*Choose what fits/); assert.equal(await inside(`return s.querySelectorAll('.why .radar').length`), 1); await inside(`s.querySelector('.pane').focus()`); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); }
    await c.evaluate(`window.__tweetGraph.select('1013')`); await c.sleep(400);
    await inside(`(${card('1013')}).querySelector('.does').click()`); assert.match(await inside(`return s.querySelector('.menu.why').textContent`), /^Asks.*It wants an answer\..*“Asks” because of: .*Wrong\?/);
    const chip = t => inside(`[...s.querySelectorAll('.why .chips button')].find(b => b.textContent === '${t}').click()`); await shot('test-label'); await chip('argues'); await chip('worried'); assert.equal(await kind('1013'), 'Argues · worried|var(--worried)', 'the correction shows at once');
    assert.match(decodeURIComponent(await inside(`return s.querySelector('.why .go').href`)), /in_reply_to=2137814957211505038&text=Label report \d+: I read this post as argues, worried\. The net read it as asks, \w+\.\n\S+\/status\/1013$/); await inside(`[...s.querySelectorAll('.why button')].find(b => b.textContent === 'Undo').click()`); assert.match(await kind('1013'), /^Asks/); assert.equal(await inside(`return s.querySelectorAll('.menu').length`), 0);
    await c.evaluate(`window.__tweetGraph.select('1003')`); await c.sleep(400);
    const press = k => inside(`s.querySelector('.legend [data-kind=${k}]').click()`), sum = () => inside(`return s.querySelectorAll('.card.match').length + '/' + s.querySelector('.legend [data-kind=warm] b').textContent`);
    await press('warm'); const [a, b] = (await sum()).split('/'); assert.ok(+a > 0 && a === b, `the legend counts the warm posts (${a} of ${b})`); assert.ok(+(await inside(`return getComputedStyle(${card('1015')}).opacity`)) < 0.5, 'the other posts are dim');
    await press('warm'); assert.equal(await inside(`return s.querySelectorAll('.world.only').length`), 0); await c.sleep(500); // The view goes back.
    const back = id => inside(`return getComputedStyle(${card(id)}).backgroundColor`), paint = i => inside(`s.querySelector('.legend .paint').click(); s.querySelectorAll('.colors .seg button')[${i}].click(); s.querySelector('.legend .paint').click()`), plain = await back('1000');
    assert.equal(await back('1015'), plain, 'the cards have no color at the start'); const ink = async () => { await c.sleep(600); return inside(`return [...s.querySelectorAll('.card')].filter(x => x.style.getPropertyValue('--ink')).length`); }; assert.ok(await ink() > 0, 'color at the start'); await paint(0); assert.equal(await ink(), 0); await paint(1); assert.ok(await ink() > 0, 'the option colors the cards'); await paint(0); assert.equal(await ink(), 0);
    const kinds = () => inside(`[...s.querySelectorAll('.bar button')].find(b => b.getAttribute('aria-label') === 'Kinds of posts').click()`);
    await kinds(); assert.equal(await inside(`return s.querySelectorAll('.card.tone, .does, .legend:not([hidden])').length`), 0, 'the button turns the kinds off'); await kinds(); assert.match(await kind('1008'), /warm/, 'and on again');
  }
  await shot('test-start');
  const pos = () => inside(`return s.querySelector('.world').style.transform`);
  const before = await pos();
  await mouse('mousePressed', 700, 500, { button: 'left', clickCount: 1 }); await mouse('mouseMoved', 600, 420, { button: 'left', buttons: 1 }); await mouse('mouseReleased', 600, 420, { button: 'left', clickCount: 1 });
  await c.sleep(100); const dragged = await pos(); assert.notEqual(dragged, before, 'a drag moves the graph');
  await mouse('mouseWheel', 700, 500, { deltaX: 0, deltaY: -60, modifiers: 2 }); await c.sleep(100);
  assert.notEqual((await pos()).split('scale')[1], dragged.split('scale')[1], 'Ctrl and scroll zooms');
  // A drag that ends outside the graph must not block the next click on Reply.
  await mouse('mousePressed', 700, 700, { button: 'left', clickCount: 1 }); await mouse('mouseMoved', 650, 400, { button: 'left', buttons: 1 }); await mouse('mouseMoved', 650, 5, { button: 'left', buttons: 1 }); await mouse('mouseReleased', 650, 5, { button: 'left', clickCount: 1 });
  await c.sleep(100);
  const scale = p => p.split('scale')[1];
  const wheel = async (deltaY, wheelDeltaY) => { await c.sleep(300); await inside(`s.querySelector('.view').dispatchEvent(new WheelEvent('wheel', { deltaY: ${deltaY}, wheelDeltaY: ${wheelDeltaY}, clientX: 700, clientY: 500, bubbles: true, composed: true, cancelable: true }))`); await c.sleep(80); return pos(); };
  const a0 = await pos(), a = await wheel(40, -120);
  assert.notEqual(a, a0, 'two fingers pan'); assert.equal(scale(a), scale(a0), 'two fingers do not zoom');
  const b = await wheel(4.000244140625, -120); assert.notEqual(b, a, 'a mouse wheel pans'); assert.equal(scale(b), scale(a), 'a mouse wheel does not zoom');
  await inside(`s.querySelector('.pane').focus()`);
  for (const [key, larger] of [['=', true], ['-', false]]) {
    const z0 = +scale(await pos()).slice(1, -1), stopped = await c.evaluate(`!document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', metaKey: true, bubbles: true, cancelable: true }))`);
    await c.sleep(60); const z1 = +scale(await pos()).slice(1, -1);
    assert.ok(stopped && (larger ? z1 > z0 : z1 < z0), `Cmd and ${key} zooms the graph and not the page`);
  }
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  const d = await wheel(40, -120); assert.notEqual(scale(d), scale(b), 'Space and two fingers zoom');
  const [bx, by] = JSON.parse(await inside(`const r = [...s.querySelectorAll('.foot .comment')].map(x => x.getBoundingClientRect()).find(r => r.left > 100 && r.right < 1300 && r.top > 120 && r.bottom < 700); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2])`));
  await mouse('mousePressed', bx, by, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', bx, by, { button: 'left', clickCount: 1 });
  await mouse('mousePressed', bx, by, { button: 'left', clickCount: 1 }); await mouse('mouseMoved', bx + 60, by + 40, { button: 'left', buttons: 1 }); await mouse('mouseReleased', bx + 60, by + 40, { button: 'left', clickCount: 1 });
  await c.sleep(100); assert.notEqual(await pos(), d, 'Space and drag pans, also from a button');
  assert.equal(await inside(`return s.querySelectorAll('.card.draft').length`), 0, 'Space and a press does not open a reply');
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  // Notes: a drag over the text of the selected post marks a passage. Reply and Quote start with the passages and notes.
  {
    const card = `[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/1008'))`;
    await c.evaluate(`window.__tweetGraph.select('1008')`); await c.sleep(400);
    const spot = async words => JSON.parse(await inside(`const t = ${card}.querySelector('.text').firstChild, i = t.data.indexOf(${JSON.stringify(words)}), r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + ${words.length}); const b = r.getClientRects(), a = b[0], z = b[b.length - 1]; return JSON.stringify([a.left + 1, a.top + a.height / 2, z.right - 1, z.top + z.height / 2])`));
    const mark = async words => { const p = await spot(words); await mouse('mousePressed', p[0], p[1], { button: 'left', clickCount: 1 }); await mouse('mouseMoved', (p[0] + p[2]) / 2, p[3], { button: 'left', buttons: 1 }); await mouse('mouseMoved', p[2], p[3], { button: 'left', buttons: 1 }); await mouse('mouseReleased', p[2], p[3], { button: 'left', clickCount: 1 }); await c.sleep(80); };
    const open = () => inside(`return s.querySelectorAll('.jot').length`), key = k => c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k }), press = sel => inside(`s.querySelector('${sel}').click()`);
    const saved = () => c.evaluate(`new Promise(ok => { const r = indexedDB.open('tweet-graph'); r.onsuccess = () => { const q = r.result.transaction('drafts').objectStore('drafts').get('note-1008'); q.onsuccess = () => { ok(JSON.stringify((q.result?.notes || []).map(x => [x.text, x.note, x.images.length]))); r.result.close(); }; }; })`);
    const at = async (words, type) => { const p = await spot(words); await mouse(type, p[0] + 9, p[1], type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }); await c.sleep(40); };
    await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(300); await c.evaluate(`window.__tweetGraph.select('1008')`); await c.sleep(300); await inside(`const v = s.querySelector('.view'); v.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }))`);
    assert.equal(await inside(`return s.querySelectorAll('.card.on').length`), 0);
    const cam = await pos(); await mark('so much'); assert.equal(await pos(), cam, 'a drag over the text does not move the graph'); assert.equal(await open(), 1, 'the note opens, also on a post that is not selected'); assert.equal(await inside(`return s.querySelectorAll('.card.on').length`), 0, 'and does not select it');
    assert.equal(await inside(`return s.querySelectorAll('.jot .faces button').length + ' ' + [...s.querySelectorAll('.jot .tools button')].map(b => b.getAttribute('aria-label')).join()`), '9 Add a picture,Remove the mark and the comment'); assert.equal(await inside(`return s.activeElement.placeholder`), 'Comment');
    assert.equal(await inside(`const j = s.querySelector('.jot').getBoundingClientRect(), k = ${card}.getBoundingClientRect(); return j.left >= k.right || j.right <= k.left`), true, 'the note stands beside the post');
    await key('Escape'); assert.equal(await open(), 0); assert.equal(await c.evaluate('!!window.__tweetGraph'), true, 'Escape closes only the note'); await c.sleep(60); assert.equal(await saved(), '[["so much","",0]]', 'a passage without a comment stays marked');
    await at('so much', 'mousePressed'); await at('so much', 'mouseReleased'); await c.sleep(60); await press('.jot .drop'); await c.sleep(60); assert.equal(await open() + (await saved()), '0[]', 'the X removes an empty mark at once');
    // Emoji stand at the start of the comment. A second press takes one away.
    await mark('so much'); await c.send('Input.insertText', { text: 'nice' }); const say = () => inside(`return s.querySelector('.jot textarea').value`), face = i => inside(`s.querySelectorAll('.jot .faces button')[${i}].click()`);
    await face(0); await face(5); assert.equal(await say(), '👍🏼❤️ nice'); assert.equal(await inside(`return s.querySelectorAll('.jot .faces .on').length`), 2); await face(0); assert.equal(await say(), '❤️ nice');
    await press('.jot .more'); assert.ok(await inside(`return s.querySelectorAll('.jot .faces button').length`) > 50, 'the plus shows more emoji'); await shot('test-comment'); await inside(`const x = s.querySelector('.jot .drop'); x.click(); x.click()`); await c.sleep(60); assert.equal(await saved(), '[]');
    await mark('wonderful'); await c.send('Input.insertText', { text: 'I agree' });
    await inside(`const d = new DataTransfer(); d.items.add(new File([new Uint8Array(40)], 'a.png', { type: 'image/png' })); s.querySelector('.jot textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))`); await c.sleep(80);
    assert.equal(await inside(`return s.querySelectorAll('.jot .pics img').length`), 1, 'a pasted picture shows'); assert.equal(await saved(), '[["wonderful","I agree",1]]', 'the note and its picture are saved');
    await mark('Thank you'); await c.send('Input.insertText', { text: 'You are welcome' }); assert.equal(await c.evaluate(`[...CSS.highlights.get('tweet-graph-note')].map(String).sort().join()`), 'Thank you,wonderful', 'both passages are marked'); await key('Escape'); await inside(`s.querySelector('.pane').focus()`);
    // A pointer over a passage shows its note. It goes away with the pointer, and a click keeps it.
    await at('wonderful', 'mouseMoved'); assert.equal(await inside(`return s.querySelector('.jot textarea')?.value`), 'I agree', 'the note shows under the pointer'); await shot('test-notes');
    const j = JSON.parse(await inside(`const j = s.querySelector('.jot').getBoundingClientRect(); return JSON.stringify([j.left + j.width / 2, j.top + 20])`)), w = await spot('wonderful');
    await mouse('mouseMoved', (w[0] + j[0]) / 2, (w[1] + j[1]) / 2); await mouse('mouseMoved', ...j); await c.sleep(40); assert.equal(await open(), 1, 'the pointer can go to the note'); await mouse('mouseMoved', 700, 780); await c.sleep(40); assert.equal(await open(), 0, 'and it goes away with the pointer');
    await at('wonderful', 'mouseMoved'); await at('wonderful', 'mousePressed'); await at('wonderful', 'mouseReleased'); await c.sleep(60); await mouse('mouseMoved', 700, 780); await c.sleep(40); assert.equal(await open(), 1, 'a click keeps it');
    await press('.jot .drop'); assert.equal(await open(), 1, 'the X asks before it removes a text'); await key('Escape');
    const text = () => inside(`return s.querySelector('.card.draft .write').value`), drop = async () => { await inside(`const d = [...s.querySelectorAll('.card.draft .row button')].find(b => b.textContent === 'Discard'); d.click(); d.click()`); await c.sleep(300); };
    await inside(`${card}.querySelector('.comment').click()`); await c.sleep(300);
    assert.equal(await text(), '> Thank you\n\nYou are welcome\n\n> wonderful\n\nI agree', 'the reply starts with both passages, in the order of the text'); assert.equal(await inside(`return s.querySelectorAll('.card.draft .pics img').length`), 1, 'and with the picture');
    // The notes stay on the post, and they and the draft stay the same.
    const both = async () => JSON.parse(await saved()).map(x => x.slice(0, 2).join(':')).sort().join('|'), type = async v => { await inside(`const x = s.querySelector('.card.draft .write'); x.value = ${JSON.stringify(v)}; x.dispatchEvent(new Event('input'))`); await c.sleep(80); };
    const wait = async () => { await c.sleep(80); return both(); }, look = async () => { await c.evaluate(`window.__tweetGraph.select('1008')`); await c.sleep(300); }, comment = async (words, v) => { await look(); await at(words, 'mousePressed'); await at(words, 'mouseReleased'); await c.sleep(60); await inside(`const x = s.querySelector('.jot textarea'); x.value = ${JSON.stringify(v)}; x.dispatchEvent(new Event('input'))`); await c.sleep(60); await key('Escape'); };
    assert.equal(await both(), 'Thank you:You are welcome|wonderful:I agree', 'the notes stay on the post');
    const quoted = () => c.evaluate(`[...(CSS.highlights.get('tweet-graph-quote') || [])].map(String).sort().join('|')`), noted = () => c.evaluate(`[...(CSS.highlights.get('tweet-graph-note') || [])].map(String).sort().join('|')`);
    assert.equal(await noted(), 'Thank you|wonderful'); assert.equal(await quoted(), '', 'a passage has one mark, not two'); await shot('test-quoted');
    await type('Hello!\n\n> Thank you\n\nYou are very welcome\n\n> wonderful\n\nI agree\n\nAnd something else.'); assert.equal(await wait(), 'Thank you:You are very welcome|wonderful:I agree', 'a change in the draft changes the note, and other text does not');
    await comment('wonderful', 'I agree a lot'); assert.equal(await text(), 'Hello!\n\n> Thank you\n\nYou are very welcome\n\n> wonderful\n\nI agree a lot\n\nAnd something else.', 'a change in the note changes the draft, and keeps the other text');
    await comment('Thank you', ''); assert.equal(await text(), 'Hello!\n\n> Thank you\n\n> wonderful\n\nI agree a lot\n\nAnd something else.'); await comment('Thank you', 'Any time\n\nReally'); assert.equal(await text(), 'Hello!\n\n> Thank you\n\nAny time\n\nReally\n\n> wonderful\n\nI agree a lot\n\nAnd something else.');
    await type((await text()).replace('Really', 'Really so')); assert.equal(await wait(), 'Thank you:Any time\n\nReally so|wonderful:I agree a lot', 'a note can have two paragraphs');
    await look(); await mark('so much'); await c.send('Input.insertText', { text: 'wow' }); await key('Escape'); assert.equal(await text(), 'Hello!\n\n> Thank you\n\nAny time\n\nReally so\n\n> so much\n\nwow\n\n> wonderful\n\nI agree a lot\n\nAnd something else.', 'a new passage goes into the draft, in the order of the post');
    await look(); await at('so much', 'mousePressed'); await at('so much', 'mouseReleased'); await c.sleep(60); await inside(`const x = s.querySelector('.jot .drop'); x.click(); x.click()`); await c.sleep(60); assert.equal(await text(), 'Hello!\n\n> Thank you\n\nAny time\n\nReally so\n\n> wonderful\n\nI agree a lot\n\nAnd something else.', 'a removed note leaves the draft');
    const all = await text(); await type(''); assert.equal(await wait(), 'Thank you:Any time\n\nReally so|wonderful:I agree a lot', 'an empty draft does not empty the notes'); await type(all);
    await inside(`s.querySelector('.card.draft .pics [aria-label="Remove picture 1"]').click()`); await c.sleep(80); assert.ok(!/,1\]/.test(await saved()), 'a picture goes away in both places');
    await drop(); assert.equal(await both(), 'Thank you:Any time\n\nReally so|wonderful:I agree a lot', 'the notes stay when the draft goes'); assert.equal(await noted(), 'Thank you|wonderful');
    await inside(`${card}.querySelector('.comment').click()`); await c.sleep(300); assert.equal(await text(), '> Thank you\n\nAny time\n\nReally so\n\n> wonderful\n\nI agree a lot', 'and the next draft takes them again');
    // A sent draft takes away the notes that it has, and no others.
    if (process.argv.includes('--logged-in')) {
      const n0 = mock.sent.length; await type('> wonderful\n\nI agree a lot'); await inside(`[...s.querySelectorAll('.card.draft .row button')].find(b => b.textContent === 'Post').click()`); for (let i = 0; i < 400 && await inside(`return s.querySelectorAll('.card.draft').length`); i++) await c.sleep(20);
      assert.equal(mock.sent.length, n0 + 1, 'the reply is sent'); assert.equal(await wait(), 'Thank you:Any time\n\nReally so', 'only the notes in the sent text go away'); mock.sent.length = n0;
    } else await drop();
    for (const w of (await noted()).split('|')) { await look(); await at(w, 'mousePressed'); await at(w, 'mouseReleased'); await c.sleep(60); await inside(`const x = s.querySelector('.jot .drop'); x.click(); x.click()`); await c.sleep(60); }
    assert.equal(await wait(), '');
    await inside(`${card}.querySelector('.comment').click()`); await c.sleep(300); await type('You say “THANK  you … so much” and "nothing like this"'); assert.equal(await quoted(), 'Thank you|so much', 'words between quotation marks count when they are in the post'); await drop(); assert.equal(await quoted(), '', 'the marks go with the draft');
    await look(); await mark('I love it'); const f = JSON.parse(await inside(`const r = ${card}.querySelector('.comment').getBoundingClientRect(); return JSON.stringify([r.left + 6, r.top + 6])`)); await mouse('mousePressed', ...f, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', ...f, { button: 'left', clickCount: 1 });
    await c.sleep(300); assert.equal(await text(), '> I love it\n\n', 'Reply also takes a passage without a note'); await type('> I love it\n\nMe too'); assert.equal(await wait(), 'I love it:Me too', 'a comment below the passage in the draft becomes the note'); await drop();
    await look(); await at('I love it', 'mousePressed'); await at('I love it', 'mouseReleased'); await c.sleep(60); await inside(`const x = s.querySelector('.jot .drop'); x.click(); x.click()`); await c.sleep(60);
    await c.evaluate(`window.__tweetGraph.select('1008')`); await c.sleep(400);
    await mark('Thank you'); await c.send('Input.insertText', { text: 'gone' }); await inside(`const x = s.querySelector('.jot .drop'); x.click(); x.click()`); await c.sleep(60); assert.equal(await open() + (await saved()), '0[]', 'the second press removes the note');
  }
  // Copies the thread as text: each post has a number, and names the post that it answers.
  {
    await c.evaluate(`Object.defineProperty(navigator, 'clipboard', { value: { writeText: async v => { window.copied = v; } }, configurable: true })`);
    const copy = async i => { await inside(`[...s.querySelectorAll('.bar button')].find(b => b.getAttribute('aria-label') === 'Copy the posts as text').click()`); if (!i) await shot('test-copy'); await inside(`s.querySelectorAll('.menu.copy button')[${i}].click()`); await c.sleep(60); await c.sleep(20); return c.evaluate('window.copied'); };
    const plain = await copy(0), real = (await state()).cards.filter(x => !x.missing && !x.id.startsWith('draft')), heads = [...plain.matchAll(/^\[(\d+)\] (\w+) \(@\w+\)(?:, (?:replies to|quotes) (?:\[(\d+)\]|a post that is not available))? · /gm)];
    assert.equal(heads.length, real.length, 'the copy has all posts'); assert.ok(heads.every((h, i) => +h[1] === i + 1 && (!h[3] || +h[3] < +h[1])), 'a post stands before its replies'); assert.ok(!plain.includes('Label:'));
    const labelled = await copy(1), at = id => +labelled.match(new RegExp(`^\\[(\\d+)\\].* id ${id}$`, 'm'))[1], up = real.find(x => x.id === '1008').parent; assert.match(labelled, new RegExp(`^\\[${at('1008')}\\].*replies to \\[${at(up)}\\].*\\nLabel: \\w+ \\d+%.*warm \\d+%`, 'm'), 'the labels and the right parent are in the copy');
    for (const id of ['1008', '1013']) await inside(`[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${id}')).querySelector('.text').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, shiftKey: true }))`);
    const two = await copy(0); assert.match(two, /\n2 selected posts\./); assert.match(two, /not in this list/); await inside(`s.querySelector('.pane').focus()`); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); assert.equal(await inside(`return s.querySelectorAll('.card.picked').length`), 0);
  }
  // People: signed in, the menu shows the posts by follows, followers, mutuals or any of them.
  if (process.argv.includes('--logged-in')) {
    const button = async () => JSON.parse(await inside(`const r = s.querySelector('.people').getBoundingClientRect(); return JSON.stringify([r.left + 12, r.top + 10])`)), who = () => inside(`return [...new Set([...s.querySelectorAll('.world.only .card.match')].map(x => x.querySelector('.name').dataset.handle))].sort().join()`);
    const entry = async t => JSON.parse(await inside(`const r = [...s.querySelectorAll('.ppl button')].find(b => b.textContent.startsWith('${t}')).getBoundingClientRect(); return JSON.stringify([r.left + 30, r.top + 10])`));
    assert.equal(await inside(`const b = s.querySelector('.bar .people'); return b.textContent + b.querySelectorAll('.icon').length`), '1', 'the bar shows only an icon while everyone shows');
    const at = await button(); await mouse('mousePressed', ...at, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', ...at, { button: 'left', clickCount: 1 }); await c.sleep(60); await shot('test-people'); assert.equal(await inside(`return [...s.querySelectorAll('.ppl button')].map(b => b.textContent).join('|')`), 'Everyone|People I follow2|People who follow me2|Mutuals1|Any of these3', 'a click keeps the menu open');
    const m = await entry('Mutuals'); await mouse('mousePressed', ...m, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', ...m, { button: 'left', clickCount: 1 }); await c.sleep(60); assert.equal(await who(), '@cy'); assert.match(await inside(`return s.querySelector('.people').textContent`), /^Mutuals$/); await shot('test-people-on');
    // Press, drag and release, as in a native menu.
    for (const [t, want] of [['People I follow', '@bo,@cy'], ['People who follow me', '@cy,@dee'], ['Any of these', '@bo,@cy,@dee']]) { const a = await button(); await mouse('mousePressed', ...a, { button: 'left', clickCount: 1 }); await c.sleep(40); const b = await entry(t); await mouse('mouseMoved', ...b, { button: 'left', buttons: 1 }); await mouse('mouseReleased', ...b, { button: 'left', clickCount: 1 }); await c.sleep(60); assert.equal(await who(), want, t); assert.equal(await inside(`return s.querySelectorAll('.menu').length`), 0); }
    await inside(`s.querySelector('.pane').focus()`); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); assert.equal(await who(), ''); assert.equal(await c.evaluate('!!window.__tweetGraph'), true); assert.equal(await inside(`return s.querySelector('.people').textContent`), '');
  }
  // Drafts are cards of their own. X's form sends them behind the graph.
  const target = '1005', home = await c.evaluate('location.href');
  const D = `const D = [...s.querySelectorAll('.card.draft')], press = (d, t) => [...d.querySelectorAll('.row button')].find(b => b.textContent.startsWith(t)).click();`;
  const draft = js => inside(`${D} ${js}`);
  const addDraft = async () => { await c.evaluate(`window.__tweetGraph.select('${target}')`); await c.sleep(100); await inside(`s.querySelector('.card.on .foot .comment').click()`); await c.sleep(60); };
  const type = (i, text) => draft(`const t = D[${i}].querySelector('.write'); t.value = ${JSON.stringify(text)}; t.dispatchEvent(new Event('input'))`);
  const idle = async () => { await c.sleep(30); for (let i = 0; i < 600; i++) { if (await draft(`return !D.some(d => d.querySelector('.write').disabled)`)) break; await c.sleep(20); } };
  const write = async text => { await type(0, text); await draft(`press(D[0], 'Post')`); await idle(); };
  await addDraft();
  assert.equal(await inside(`return s.activeElement?.getAttribute('role')`), 'textbox', 'the new draft has the focus');
  await type(0, 'line\n'.repeat(30)); await c.sleep(80); assert.ok(await draft(`const t = D[0].querySelector('.write'); return t.offsetHeight > 500 && t.scrollHeight <= t.offsetHeight + 2`), 'the draft grows with its text');
  await type(0, '> Which app is this?\nThank you so much, this is wonderful and I love it'); await c.sleep(80); assert.match(await draft(`return D[0].querySelector('.does')?.getAttribute('aria-label')`), /warm$/, 'a draft has a label, from the own words only'); await c.sleep(300); assert.ok(await draft(`const r = D[0].getBoundingClientRect(), v = s.querySelector('.view').getBoundingClientRect(); return r.top >= v.top && r.bottom <= v.bottom`), 'a draft that gets short stays in the view'); await shot('test-draft'); await draft(`D[0].querySelector('.does').click()`); assert.match(await inside(`return s.querySelector('.menu.why').textContent`), /The label is not posted\.$/); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); await type(0, ''); await c.sleep(80); assert.equal(await draft(`return D[0].querySelectorAll('.does').length`), 0); await draft(`D[0].querySelector('.write').focus()`);
  await c.send('Input.insertText', { text: 'typed n / + 0' });
  assert.equal(await draft(`return D[0].querySelector('.write').value`), 'typed n / + 0', 'keys go to the draft');
  const note = () => draft(`return D[0].querySelector('.note').textContent`);
  await c.evaluate('window.__tweetGraphNoSend = true'); await write('A test\nwith two lines'); assert.match(await note(), /ready to send/); assert.equal(mock.sent.length, 0);
  await c.evaluate('delete window.__tweetGraphNoSend');
  await write('REFUSE this'); assert.match(await note(), /Test refusal/); assert.equal(await draft(`return D[0].querySelector('.write').value`), 'REFUSE this', 'a refused text stays'); assert.equal(mock.sent.length, 1);
  await write('WRONG post'); assert.match(await note(), /Nothing was posted.*another post/); assert.equal(mock.sent.length, 1, 'a request for another post never leaves the page');
  await write('REFUSE and AGAIN'); assert.match(await note(), /Test refusal/, 'the reason from X shows, also when X tries again'); assert.equal(mock.sent.length, 2, 'a second try by X does not leave the page'); mock.sent.length = 1;
  await write('X ASKS first'); assert.match(await note(), /asks a question/); await c.sleep(100); assert.equal(mock.sent.length, 1, 'nothing leaves after the graph gives up');
  await write('long '.repeat(80)); assert.match(await note(), /too long/); assert.equal(mock.sent.length, 1);
  // A failed reply offers a report. It describes X's page, without the text, the people or the IDs.
  {
    // X's form opens, but not as a dialog.
    await c.evaluate(`window.oldSet = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { return window.oldSet.call(this, k, v === 'dialog' && !this.getRootNode().host && this.tagName === 'DIV' && !this.className ? 'main' : v); }; 0`);
    await c.evaluate(`{ const now = Date.now; window.realNow = now; const at = now(); Date.now = () => at + (now() - at) * 20; } 0`); // The waits of 8 seconds pass faster.
    await write('a private text'); assert.match(await note(), /did not open its reply form.*Report$/);
    await c.evaluate('Element.prototype.setAttribute = window.oldSet; Date.now = window.realNow; document.querySelectorAll("[role=main]").forEach(e => e.remove()); 0');
    await draft(`D[0].querySelector('.note button').click()`); await c.sleep(60); const report = await inside(`return s.querySelector('.report pre').textContent`); await shot('test-report');
    assert.match(report, /^Thread Graph \d+, build \d+\nProblem: X did not open/); assert.match(report, /Browser: Mozilla.*\n/); assert.match(report, /Text fields: tweetTextarea_0 \(not in a dialog\)/); assert.match(report, /no text field in a dialog\n.*stop$/);
    assert.ok(!/private|tester|@|100\d|status\/\d/.test(report.replace(/Window:.*/, '')), 'the report has no text, person or ID');
    await c.evaluate(`Object.defineProperty(navigator, 'clipboard', { value: { writeText: async v => { window.copied = v; } }, configurable: true })`);
    await inside(`s.querySelector('.report .row button').click()`); await c.sleep(40); assert.equal(await c.evaluate('window.copied'), report); 
    const link = new URL(await inside(`return s.querySelector('.report a').href`)), short = link.searchParams.get('text'); assert.equal(link.origin + link.pathname + link.searchParams.get('in_reply_to'), 'https://x.com/intent/post2139223947514454106');
    assert.ok(short.length <= 280, 'the short report fits in a post'); assert.match(short, /^Bug report, v\d+ build \d+\nX did not open its reply form\.\nChrome\/\d+ Mac, \d+x\d+\nLast step: .*no text field in a dialog\nState: this post\. Dialogs: 0\nFields: tweetTextarea_0 \(not in a dialog\)$/); assert.ok(!/private|tester|@|100\d/.test(short.replace(/Chrome.*/, '')));
    await draft(`D[0].querySelector('.note button').click()`); assert.equal(await inside(`return s.querySelectorAll('.report').length`), 0, 'a second press closes it');
  }
  assert.equal(await c.evaluate('location.href'), home, 'the page is back on the first post');
  // X can reload the tab or go back twice after a reply. The graph must survive both.
  await c.evaluate('window.sameTab = true');
  for (const word of ['RELOAD', 'TWICE']) {
    if (!await draft('return D.length')) await addDraft();
    await write(word); await c.sleep(400);
    assert.equal(await c.evaluate('window.sameTab && !!window.__tweetGraph && location.href'), home, `the tab stays after ${word}`);
    assert.equal(await draft('return D.length'), 0, 'a posted draft becomes a post');
  }
  // Likes, reposts and bookmarks: X's own buttons do them, on the post's page behind the graph.
  if (process.argv.includes('--logged-in')) {
    const on = async (id, js) => { await c.evaluate(`window.__tweetGraph.select('${id}')`); await c.sleep(60); return inside(`const card = s.querySelector('.card.on'); ${js}`); };
    const settle = async n => { for (let i = 0; i < 300 && mock.acts.length < n; i++) await c.sleep(20); await c.sleep(150); };
    assert.equal(await on('1006', `return card.querySelector('.heart').classList.contains('done')`), true, 'my like shows');
    await on('1006', `card.querySelector('.heart').click()`); assert.equal(await on('1006', `return card.querySelector('.heart').classList.contains('done')`), false, 'the change shows at once');
    await settle(1);
    await on('1008', `card.querySelector('.repost').click()`); await inside(`s.querySelector('.menu button').click()`); await settle(2);
    await on('1008', `card.querySelector('.repost').click()`); assert.equal(await inside(`return s.querySelector('.menu button').textContent`), 'Undo repost'); await inside(`s.querySelector('.menu button').click()`); await settle(3);
    await on('1009', `card.querySelector('.bookmark').click()`); await settle(4);
    await on('1007', `card.querySelector('.heart').click()`); await settle(5); await c.sleep(300);
    assert.deepEqual(mock.acts, ['UnfavoriteTweet 1006', 'CreateRetweet 1008', 'DeleteRetweet 1008', 'CreateBookmark 1009', 'FavoriteTweet 1007']);
    // Shift and a click selects posts, and a right click copies them.
    {
      const byId = id => `[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${id}'))`;
      const click = (id, sel, shift) => inside(`(${byId(id)}).querySelector('${sel}').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, shiftKey: ${!!shift} }))`);
      const picks = () => inside(`return [...s.querySelectorAll('.card.picked')].map(x => x.querySelector('.time a').href.split('/').pop()).sort().join()`);
      const right = () => inside(`return !s.querySelector('.view').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: 1400, clientY: 860 }))`);
      const items = () => inside(`return [...s.querySelectorAll('.menu.all button')].map(b => b.textContent).join('|')`);
      const choose = t => inside(`[...s.querySelectorAll('.menu.all button')].find(b => b.textContent.startsWith('${t}')).click()`);
      assert.equal(await right(), false, 'without a selection, the browser menu opens');
      await click('1008', '.text'); await c.sleep(300); await click('1009', '.text', true); assert.equal(await picks(), '1008,1009', 'the clicked post is part of the selection');
      const drafts0 = await inside(`return s.querySelectorAll('.card.draft').length`);
      await click('1013', '.comment', true); await click('1012', '.name', true); assert.equal(await picks(), '1008,1009,1012,1013'); assert.equal(await inside(`return s.querySelectorAll('.card.draft').length`), drafts0, 'Shift and a click on a button only selects'); await click('1012', '.text', true); assert.equal(await picks(), '1008,1009,1013', 'a second Shift and click removes a post');
      assert.equal(await right(), true); assert.equal(await items(), 'Copy 3 selected posts|Copy 3 selected posts with labels|Clear the selection');
      assert.ok(await inside(`const m = s.querySelector('.menu.all').getBoundingClientRect(), p = s.querySelector('.pane').getBoundingClientRect(); return m.right <= p.right && m.bottom <= p.bottom`), 'the menu is inside the window');
      const n0 = mock.acts.length; await c.evaluate(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.copied = t; } } }); 0`); await choose('Copy'); await c.sleep(150);
      assert.equal((await c.evaluate('window.copied')).match(/^\[\d+\] /gm).length, 3, 'only the selected posts are copied'); assert.equal(mock.acts.length, n0, 'and X gets nothing');
      await inside(`s.querySelector('.pane').focus()`); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); assert.equal(await picks(), '', 'Escape clears the selection first'); assert.equal(await c.evaluate('!!window.__tweetGraph'), true);
      for (const id of ['1007', '1008', '1013', '1015']) await click(id, '.text', true);
      await click('1008', '.text'); assert.equal(await picks(), '', 'a plain click ends the selection');
      // Shift and a drag selects each post that the box touches, and does not move the graph.
      const rect = async id => JSON.parse(await inside(`const r = (${byId(id)}).getBoundingClientRect(); return JSON.stringify([r.left, r.top, r.right, r.bottom])`));
      await c.evaluate(`window.__tweetGraph.select('1009')`); await c.sleep(400);
      for (let i = 0; i < 4; i++) await inside(`s.querySelector('[aria-label="Zoom out"]').click()`);
      await c.sleep(100);
      const cam = await pos(), r9 = await rect('1009'), from = [r9[0] - 12, r9[1] - 12], to = [r9[2] - 40, r9[3] - 20];
      const touched = JSON.parse(await inside(`return JSON.stringify([...s.querySelectorAll('.card:not(.draft):not(.gone)')].filter(x => { const r = x.getBoundingClientRect(); return r.left < ${to[0]} && r.right > ${from[0]} && r.top < ${to[1]} && r.bottom > ${from[1]}; }).map(x => x.querySelector('.time a').href.split('/').pop()).sort())`)).join();
      const S = { button: 'left', modifiers: 8 };
      await mouse('mousePressed', ...from, { ...S, clickCount: 1 }); await mouse('mouseMoved', ...to, { ...S, buttons: 1 });
      assert.equal(await inside(`return !!s.querySelector('.marquee')`), true, 'the box shows');
      await shot('test-box');
      await mouse('mouseReleased', ...to, { ...S, clickCount: 1 }); await c.sleep(60);
      assert.ok(touched.includes('1009')); assert.equal(await picks(), touched, 'the box selects the posts that it touches'); assert.equal(await pos(), cam, 'the graph does not move');
      assert.equal(await inside(`return !!s.querySelector('.marquee') + String(getSelection())`), 'false', 'no box and no marked text stay');
      // Start on a card, then Escape: the old selection comes back and the graph stays open.
      const other = await inside(`const v = s.querySelector('.view').getBoundingClientRect(); return [...s.querySelectorAll('.card:not(.draft):not(.gone):not(.picked)')].find(x => { const r = x.getBoundingClientRect(); return r.left > v.left && r.right < v.right && r.top > v.top && r.bottom < v.bottom; }).querySelector('.time a').href.split('/').pop()`);
      const r5 = await rect(other); await mouse('mousePressed', r5[0] + 30, r5[1] + 40, { ...S, clickCount: 1 }); await mouse('mouseMoved', r5[0] + 90, r5[1] + 60, { ...S, buttons: 1 });
      assert.ok((await picks()).includes(other)); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); assert.equal(await picks(), touched, 'Escape takes the box back');
      await mouse('mouseReleased', r5[0] + 90, r5[1] + 60, { ...S, clickCount: 1 }); await c.sleep(60); assert.equal(await picks(), touched); assert.equal(await c.evaluate('!!window.__tweetGraph'), true);
      await inside(`s.querySelector('.pane').focus()`); await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); assert.equal(await picks(), '');
      // A click on the background ends the selection and moves nothing. A drag there keeps the selection.
      await click('1009', '.text'); await click('1008', '.text', true); await c.sleep(400);
      const free = JSON.parse(await inside(`const v = s.querySelector('.view').getBoundingClientRect(), rs = [...s.querySelectorAll('.card')].map(x => x.getBoundingClientRect()); for (let y = v.bottom - 20; y > v.top + 20; y -= 15) for (let x = v.left + 20; x < v.right - 80; x += 15) if (!rs.some(r => x > r.left - 50 && x < r.right + 5 && y > r.top - 5 && y < r.bottom + 5)) return JSON.stringify([x, y])`));
      const L = { button: 'left' }, xs = async () => JSON.stringify((await state()).cards.map(x => [x.id, x.x, x.y])), before2 = await xs();
      await mouse('mousePressed', ...free, { ...L, clickCount: 1 }); await mouse('mouseMoved', free[0] + 30, free[1], { ...L, buttons: 1 }); await mouse('mouseReleased', free[0] + 30, free[1], { ...L, clickCount: 1 }); await c.sleep(60);
      assert.equal(await picks(), '1008,1009', 'a drag on the background keeps the selection');
      await mouse('mousePressed', free[0] + 30, free[1], { ...L, clickCount: 1 }); await mouse('mouseReleased', free[0] + 30, free[1], { ...L, clickCount: 1 }); await c.sleep(300);
      assert.equal(await picks(), '', 'a click on the background ends the selection'); assert.equal(await inside(`return s.querySelectorAll('.card.on').length`), 0); assert.equal(await xs(), before2, 'and no card moves');
      // A click or a new draft does not change the order of the replies in a row.
      const order = async up => (await state()).cards.filter(x => x.parent === up && !x.id.startsWith('draft')).sort((a, b) => a.x - b.x).map(x => x.id).join();
      const cards = (await state()).cards, isLeaf = x => !x.missing && !cards.some(y => y.parent === x.id);
      const rows = [...new Set(cards.map(x => x.parent))].map(up => [up, cards.filter(x => x.parent === up && isLeaf(x))]).filter(([, l]) => l.length > 1 && l.length < 6).slice(0, 4);
      assert.ok(rows.length > 1, 'the thread has rows of single replies');
      for (const [up, l] of rows) {
        await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(300); const first = await order(up);
        for (const x of l) { await click(x.id, '.text'); await c.sleep(300); assert.equal(await order(up), first, `a click on ${x.id} keeps the order`); }
        await click(l.at(-1).id, '.comment'); await c.sleep(300); assert.equal(await order(up), first, 'a draft keeps the order');
        assert.equal(overlapping((await state()).cards), 0); await draft(`press(D.at(-1), 'Discard')`); await c.sleep(300);
      }
      // A click on a name marks all posts of that author.
      await click('1008', '.name'); const handle = await inside(`return (${byId('1008')}).querySelector('.name').dataset.handle`);
      const marked = JSON.parse(await inside(`const cards = [...s.querySelectorAll('.card:not(.draft):not(.gone)')]; return JSON.stringify([cards.filter(x => x.matches('.by')).length, cards.filter(x => x.querySelector('.name').dataset.handle === '${handle}').length, cards.filter(x => x.matches('.by') && x.querySelector('.name').dataset.handle !== '${handle}').length])`));
      assert.ok(marked[0] > 1 && marked[0] === marked[1] && marked[2] === 0, `all posts of ${handle} are marked (${marked})`);
      await click('1009', '.text', true); await click('1013', '.text', true); await inside(`[...s.querySelectorAll('.bar button')].find(b => b.getAttribute('aria-label') === 'Show the whole thread').click()`); await c.sleep(300); await shot('test-marks-fit');
      await c.evaluate(`window.__tweetGraph.select('1009')`); await c.sleep(300); await right(); await shot('test-marks'); await choose('Clear');
      await click('1008', '.name'); assert.equal(await inside(`return s.querySelectorAll('.card.by').length`), 0, 'a second click removes the mark');
      assert.equal(await c.evaluate('location.href'), home); mock.acts.length = 5;
    }
    await on('1005', `card.querySelector('.repost').click()`); await inside(`[...s.querySelectorAll('.menu button')].find(b => b.textContent === 'Quote').click()`); await c.sleep(60);
    assert.match(await draft(`return D[0].querySelector('.quote').textContent`), /Dee/, 'a quote draft shows the quoted post');
    mock.sent.length = 0; await write('my comment'); assert.equal(await draft('return D.length'), 0, 'the quote is posted');
    assert.deepEqual(mock.sent, [{ tweet_text: 'my comment', attachment_url: 'https://x.com/dee/status/1005', media: { media_entities: [] } }]);
    assert.equal((await state()).cards.find(x => x.id === '8800')?.parent, '1005', 'the quote shows below the quoted post');
    assert.equal(await on('1007', `return card.querySelector('.heart').classList.contains('done')`), false, 'a refused like goes back');
    assert.match((await state()).status, /Test limit/);
    assert.equal(await c.evaluate('location.href'), home);
    // A GIF plays at full size from the start, and a press pauses it.
    const gif = js => on('1011', `const v = card.querySelector('.gif video'); ${js}`);
    await gif(`HTMLMediaElement.prototype.play = async function () { this.went = 'play'; }; HTMLMediaElement.prototype.pause = function () { this.went = 'pause'; }; return 0`);
    assert.ok(await gif(`return v.offsetHeight`) > 180, 'a GIF has its full height'); assert.equal(await gif(`return v.loop && v.muted`), true);
    await gif(`card.querySelector('.gif').click()`); assert.equal(await gif(`return v.went`), 'pause', 'a press pauses the GIF');
    await gif(`card.querySelector('.gif').click()`); assert.equal(await gif(`return v.went`), 'play', 'a second press plays it');
    await on('1000', `return 0`); await c.sleep(100);
    await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(150);
    // A photo covers the whole window, also the bar.
    await on('1005', `card.querySelector('.media button').click()`); assert.equal(await inside(`const r = s.querySelector('.preview .x').getBoundingClientRect(); return !!s.elementFromPoint(r.left + 8, r.top + 8).closest('.preview .x')`), true, 'the X of the photo is on top'); await inside(`s.querySelector('.preview .x').click()`);
    // Photos and videos grow in the card.
    const h = () => inside(`return s.querySelector('.card.on').offsetHeight`);
    await on('1005', `card.querySelector('.media button').click()`); assert.match(await inside(`return s.querySelector('.preview img').src`), /none\.jpg\?name=large$/, 'a photo opens large');
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); assert.equal(await inside(`return !!s.querySelector('.preview')`), false, 'Escape closes only the photo');
    await on('1006', `return 0`); const h0 = await h();
    assert.equal(await on('1006', `card.querySelector('.media button').click(); return card.querySelector('video').getAttribute('src')`), 'https://video.twimg.com/small.mp4', 'a video plays in the card');
    assert.ok(await h() > h0 + 20, 'the card grows to fit the video');
    await c.evaluate(`Object.defineProperty(navigator, 'clipboard', { value: { writeText: async v => { window.copied = v; } }, configurable: true })`);
    assert.equal(await on('1006', `card.querySelector('.share').click(); return [...s.querySelectorAll('.menu.out button')].map(b => b.textContent).join('|').replace('|Share via …', '')`), 'Send via Chat|Copy link', 'the share menu');
    assert.equal(await inside(`const card = s.querySelector('.card.on'); [...s.querySelectorAll('.menu.out button')].find(b => b.textContent === 'Copy link').click(); return Promise.resolve().then(() => {}).then(() => {}).then(() => card.querySelector('.told')?.textContent)`), 'Link copied', 'the message shows at the button');
    // Send via Chat opens X's own window over the graph, and nothing is sent by the graph.
    { const home = await c.evaluate('location.pathname'), n = mock.acts.length + mock.sent.length, chats = () => c.evaluate(`document.querySelector('#layers [role=dialog]')?.dataset.id || ''`), z = () => c.evaluate(`[...document.body.children, ...document.documentElement.children].find(e => e.shadowRoot).style.zIndex`);
      assert.equal(await on('1007', `card.querySelector('.share').click(); s.querySelector('.menu.out button').click(); return s.querySelectorAll('.menu.out .wait').length + ' ' + card.querySelectorAll('.told').length`), '1 0', 'the menu shows that it waits'); for (let i = 0; i < 300 && !(await chats()); i++) await c.sleep(20); await c.sleep(150);
      assert.equal(await chats(), '1007', 'the window is for this post'); assert.equal(await z(), '-1'); assert.equal(await inside(`return s.querySelectorAll('.menu.out').length`), 0, 'and then goes away'); assert.equal(await c.evaluate(`document.elementFromPoint(innerWidth / 2, innerHeight / 2).textContent`), 'Chats of X', 'the window is above the graph'); await shot('test-chats');
      await c.sleep(600); assert.equal(await chats(), '1007', 'it waits for the user'); await c.evaluate('closeChats()'); for (let i = 0; i < 300 && (await z() || await c.evaluate('location.pathname') !== home); i++) await c.sleep(20);
      assert.equal(await z(), ''); assert.equal(await c.evaluate('location.pathname'), home, 'the page goes back'); assert.equal(await c.evaluate(`getComputedStyle(document.querySelector('h1')).visibility`), 'visible'); assert.equal(mock.acts.length + mock.sent.length, n, 'the graph sent nothing'); }
    assert.match(await c.evaluate('window.copied'), /status\/1006$/);
    const all = (await state()).cards; let over = 0; for (const a of all) for (const b of all) if (a.id < b.id && a.x < b.x + 280 && b.x < a.x + 280 && a.y < b.y + b.h && b.y < a.y + a.h) over++; assert.equal(over, 0, 'larger cards cover no other card');
    // A click on a post puts all its ancestors in one column, and the post stays in its place on the screen.
    const deep = all.filter(x => !x.missing).map(x => { const up = []; for (let y = x; y; y = all.find(z => z.id === y.parent)) up.push(y.id); return up; }).sort((a, b) => b.length - a.length)[0];
    await c.evaluate(`window.__tweetGraph.select('${deep[0]}')`); await c.sleep(400);
    await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(400); await c.evaluate(`window.__tweetGraph.select('${deep[0]}')`); await c.sleep(400);
    await c.evaluate(`window.__tweetGraph.select('1006', false)`); await c.sleep(400); const spot = await inside(`return s.querySelector('.card.on').getBoundingClientRect().left`);
    await c.evaluate(`window.__tweetGraph.select('1006', false)`); await c.sleep(400); assert.ok(Math.abs(await inside(`return s.querySelector('.card.on').getBoundingClientRect().left`) - spot) < 1);
    await c.evaluate(`window.__tweetGraph.select('${deep[0]}', false)`); await c.sleep(400);
    await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(400);
    const place = async id => { const g = JSON.parse(await inside(`const g = window.__tweetGraph.state(); return JSON.stringify([s.querySelector('.world').style.transform, g.cards.find(x => x.id === '${id}')])`)); const m = g[0].match(/-?[\d.]+/g).map(Number).slice(1); return [m[0] + g[1].x * m[3], m[1] + g[1].y * m[3]]; };
    const was = await place(deep[0]);
    // Looks at each frame, because a move that ends in the right place can still show.
    const drift = await inside(`return new Promise(done => {
      window.__tweetGraph.select('${deep[0]}', false);
      const card = s.querySelector('.card.on'), xs = [], ys = [], t0 = performance.now();
      const look = () => { const r = card.getBoundingClientRect(); xs.push(r.left); ys.push(r.top); if (performance.now() - t0 < 400) requestAnimationFrame(look); else done(JSON.stringify([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), xs.length])); };
      look(); })`);
    const [dx, dy, frames] = JSON.parse(drift); assert.ok(dx < 1 && dy < 1 && frames > 8, `the clicked post stays in its place in each frame (${drift})`);
    await c.sleep(400); const now = await place(deep[0]); assert.ok(Math.hypot(now[0] - was[0], now[1] - was[1]) < 1.5, `the clicked post does not move on the screen (${was} to ${now})`);
    const lined = (await state()).cards.filter(x => deep.includes(x.id)); assert.ok(deep.length > 3 && Math.max(...lined.map(x => x.x)) - Math.min(...lined.map(x => x.x)) < 1, `the ${deep.length} ancestors stand in one column`);
    await on('1006', `return 0`); await c.sleep(300); await shot('test-row');
  }
  // Quotes load only after a press, and stay a group of their own.
  if (process.argv.includes('--logged-in')) {
    const n0 = (await state()).cards.length;
    await c.evaluate(`window.__tweetGraph.select('${target}')`); await c.sleep(100);
    assert.equal(await inside(`return s.querySelector('.card.on .foot .quote').textContent`), '10');
    assert.equal(await inside(`return new Set([...s.querySelectorAll('.card.on .foot .icon')].map(i => Math.round(i.getBoundingClientRect().top))).size`), 1, 'all icons of the row are on one line');
    await inside(`s.querySelector('.card.on .foot .quote').click()`); assert.equal(await inside(`return [...s.querySelectorAll('.card.on .menu button')].map(b => b.textContent).join('|')`), 'Show the 10 quotes|Repost|Quote', 'the button opens a menu, and loads nothing yet'); assert.equal(await inside(`return s.querySelectorAll('.foot .quote:disabled').length`), 0);
    await inside(`s.querySelector('.card.on .menu button').click()`);
    for (let i = 0; i < 300 && await inside(`return !!s.querySelector('.foot .quote:disabled')`); i++) await c.sleep(20);
    const q = (await state()).cards; assert.equal(q.length, n0 + 8, 'the quotes from both pages show'); assert.equal(q.filter(x => x.id.startsWith('90') && x.parent === target).length, 8);
    await c.evaluate(`window.__tweetGraph.select('9003')`); await c.sleep(100); await shot('test-quotes');
    assert.equal(await c.evaluate('location.href'), home);
  }
  // Reply does not move the post on the screen. The view moves only when the draft would be outside.
  await c.evaluate(`window.__tweetGraph.select('${target}')`); await c.sleep(400);
  const spot = () => inside(`const r = [...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${target}')).getBoundingClientRect(); return r.left + ',' + r.top`);
  for (let i = 0; i < 4; i++) await inside(`s.querySelector('[aria-label="Zoom out"]').click()`);
  await c.sleep(100);
  const s0 = (await spot()).split(',').map(Number);
  await inside(`[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${target}')).querySelector('.comment').click()`); await c.sleep(350);
  const s1 = (await spot()).split(',').map(Number), dr = JSON.parse(await draft(`const r = D.at(-1).getBoundingClientRect(), v = s.querySelector('.view').getBoundingClientRect(); return JSON.stringify([r.top - v.top, v.bottom - r.bottom, r.left])`));
  assert.ok(Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) < 1, `the post stays in its place (${s0} to ${s1}; draft ${dr})`);
  assert.ok(dr[0] > 0 && dr[1] > 0 && Math.abs(dr[2] - s1[0]) < 1, 'the draft is directly below the post, inside the view');
  await draft(`press(D.at(-1), 'Discard')`); await c.sleep(60); assert.equal(await draft('return D.length'), 0);
  const s2 = (await spot()).split(',').map(Number); assert.ok(Math.hypot(s2[0] - s0[0], s2[1] - s0[1]) < 1, 'and also after Discard');
  // Also when a reply below is selected: the draft takes the place below the post, and the other replies move aside.
  const below = (await state()).cards.find(x => x.parent === target && !x.id.startsWith('draft')).id;
  await c.evaluate(`window.__tweetGraph.select('${below}', false)`); await c.sleep(400);
  await inside(`const v = s.querySelector('.view').getBoundingClientRect(), r = [...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${target}')).getBoundingClientRect(); s.querySelector('.view').dispatchEvent(new WheelEvent('wheel', { deltaY: r.top - v.top - 20, bubbles: true, composed: true, cancelable: true }))`); await c.sleep(80);
  const watch = JSON.parse(await inside(`return new Promise(done => {
    const card = [...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${target}')), xs = [], ys = [], ds = [], t0 = performance.now();
    const first = card.getBoundingClientRect(); xs.push(first.left); ys.push(first.top);
    card.querySelector('.comment').click();
    const look = () => { const r = card.getBoundingClientRect(), d = s.querySelector('.card.draft').getBoundingClientRect(); xs.push(r.left); ys.push(r.top); ds.push(Math.abs(d.left - r.left)); if (performance.now() - t0 < 400) requestAnimationFrame(look); else done(JSON.stringify([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Math.max(...ds), xs.length])); };
    look(); })`));
  assert.ok(watch[0] < 1 && watch[1] < 1, `the post stays still in each frame (${watch})`); assert.ok(watch[2] < 1, `the draft is directly below it in each frame (${watch})`);
  assert.ok(overlapping((await state()).cards) === 0, 'the other replies make room');
  await draft(`press(D.at(-1), 'Discard')`); await c.sleep(400);
  await c.evaluate(`window.__tweetGraph.select('${target}')`); await c.sleep(300);
  // Without room below, the view moves up only as far as the draft needs.
  await inside(`s.querySelector('.view').dispatchEvent(new WheelEvent('wheel', { deltaY: -300, bubbles: true, composed: true, cancelable: true }))`); await c.sleep(100);
  await inside(`[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${target}')).querySelector('.comment').click()`); await c.sleep(400);
  const room = await draft(`return s.querySelector('.view').getBoundingClientRect().bottom - D.at(-1).getBoundingClientRect().bottom`);
  assert.ok(Math.abs(room - 16) < 2, `the draft is just inside the view (${room})`);
  await draft(`press(D.at(-1), 'Discard')`); await c.sleep(60);
  for (let i = 0; i < 4; i++) await inside(`s.querySelector('[aria-label="Zoom in"]').click()`);
  // Two drafts for one post, and a chain of two below the first, with a picture.
  mock.sent.length = 0;
  await addDraft(); await type(0, 'Line one 🙂\n\nhttps://x.com/a?b=1&c=2');
  await draft(`press(D[0], 'Add')`); await c.sleep(60); await type(1, 'second');
  await draft(`const d = new DataTransfer(); d.items.add(new File([new Uint8Array(40)], 'a.png', { type: 'image/png' })); D[1].querySelector('.write').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))`);
  await addDraft(); await type(2, 'another draft'); await c.sleep(100);
  assert.match(await draft(`return D[0].querySelector('.who').textContent`), /^Test Person.*Draft$/, 'a draft shows the name of the user');
  assert.equal(await draft('return D.length'), 3); assert.equal(await draft(`return D[1].querySelectorAll('.pics img').length`), 1, 'a pasted picture shows');
  await draft(`D[1].querySelector('.pics .look').click()`); assert.match(await inside(`return s.querySelector('.preview img').src`), /^blob:/, 'a picture in a draft opens large'); await inside(`s.querySelector('.preview').click()`);
  await c.evaluate(`window.__tweetGraph.select([...window.__tweetGraph.state().cards].find(x => x.id.startsWith('draft')).id)`); await c.sleep(150); await shot('test-reply');
  await draft(`press(D[0], 'Post all 2')`); await idle(); await c.sleep(100);
  assert.deepEqual(mock.sent.map(v => [v.tweet_text, v.media.media_entities.length]), [['Line one 🙂\n\nhttps://x.com/a?b=1&c=2', 0], ['second', 1]], 'the chain posts in order');
  assert.equal(mock.sent[0].reply.in_reply_to_tweet_id, target);
  assert.equal(mock.sent[1].reply.in_reply_to_tweet_id, posts.at(-2).id, 'the second post answers the first one');
  assert.equal(await draft('return D.length'), 1, 'the other draft stays');
  s = await state(); assert.ok(s.cards.some(x => x.parent === posts.at(-2).id && x.id === posts.at(-1).id), 'the posted chain shows in the graph');
  assert.equal(await c.evaluate(`location.href + !!document.querySelector('[role=dialog]') + !!window.savedDraft`), home + 'falsefalse', 'X keeps no open form and no draft');
  await inside(`const i = s.querySelector('input'); i.value = 'branches'; i.dispatchEvent(new Event('input'))`); await c.sleep(150);
  assert.ok(await inside(`return s.querySelectorAll('.card.hit').length`) > 0, 'search finds posts');
  // The view shows all results, and goes back when the search is empty. Enter goes to one result.
  const field = v => inside(`const i = s.querySelector('input[type=search]'); i.value = '${v}'; i.dispatchEvent(new Event('input'))`), seen = () => inside(`const v = s.querySelector('.view').getBoundingClientRect(); return [...s.querySelectorAll('.card.hit')].filter(x => { const r = x.getBoundingClientRect(); return r.left < v.left - 1 || r.right > v.right + 1 || r.top < v.top - 1 || r.bottom > v.bottom + 1; }).length`);
  await c.sleep(600); assert.equal(await seen(), 0, 'all results are in the view'); await shot('test-search');
  await field(''); await c.sleep(600); const calmAt = await pos(); await field('branches'); await c.sleep(600); await field(''); await c.sleep(600); assert.equal(await pos(), calmAt, 'the view goes back after the search'); await field('branches'); await c.sleep(600);
  await field(''); await c.sleep(600);
  await inside(`[...s.querySelectorAll('.bar button')].find(b => b.getAttribute('aria-label') === 'Show the whole thread').click()`); await c.sleep(150);
  await shot('test-fit');
  await mouse('mousePressed', 8, 400, { button: 'left', clickCount: 1 }); await mouse('mouseReleased', 8, 400, { button: 'left', clickCount: 1 });
  assert.equal(await c.evaluate('!!window.__tweetGraph'), true, 'a click on the backdrop does not close the graph');
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' });
  assert.equal(await c.evaluate('!window.__tweetGraph'), false, 'Escape does not close the graph'); await inside(`s.querySelector('.bar').firstChild.click()`); assert.equal(await c.evaluate('!window.__tweetGraph'), true, 'Back does');
  assert.equal(await c.evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '=', metaKey: true, bubbles: true, cancelable: true }))`), true, 'after that, Cmd and = zooms the page again');
  // A deleted reply leaves the saved posts.
  const doomed = mock.sent.length && s.cards.find(x => x.id === posts.at(-1).id);
  mock.removePost(doomed.id);
  // The second time, the saved posts show at once, and only a few requests look for new ones.
  await c.sleep(200);
  const extra = process.argv.includes('--logged-in') ? 8 : 0, total = posts.length - 1 + extra, firstCost = mock.requests, leaf = s.cards.find(x => x.parent === '1000' && !x.missing && x.id !== mock.HIDDEN && !s.cards.some(y => y.parent === x.id)).id;
  const added = [addReply('1000'), addReply(leaf)];
  await c.evaluate(code);
  let early = 0; for (let i = 0; i < 50 && !early; i++) { early = (await state()).posts; if (!early) await c.sleep(2); }
  assert.ok(early > total, `saved posts show at once (${early} of ${total})`);
  const finish = async () => { let t; for (let i = 0; i < 1500; i++) { t = await state(); if (t.finished) break; await c.sleep(20); } return t; };
  let t = await finish();
  assert.equal(await inside(`return s.querySelectorAll('.card.draft').length`), 1, 'an open draft is there again');
  assert.equal(t.posts, total + 2, `the new posts are added; missing: ${t.posts} of ${total + 2}; ${posts.filter(p => p.id !== GONE && !t.cards.some(x => x.id === p.id)).map(p => `${p.id} below ${p.parent}`)}`);
  for (const p of added) assert.ok(t.cards.some(x => x.id === p.id), 'a new reply shows');
  const secondCost = mock.requests - firstCost;
  assert.ok(secondCost < firstCost, `the second run needs fewer requests (${firstCost}, then ${secondCost})`);
  await inside(`[...s.querySelectorAll('.bar button')].find(b => b.getAttribute('aria-label') === 'Reload all').click()`); await c.sleep(50);
  t = await finish(); assert.equal(t.posts, total + 2 - extra, 'Reload all loads the thread again');
  // Closing during a load keeps the posts that are there.
  await inside(`[...s.querySelectorAll('.bar button')].find(b => b.getAttribute('aria-label') === 'Reload all').click()`);
  for (let i = 0; i < 400 && (await state()).posts > 25; i++) await c.sleep(2);
  for (let i = 0; i < 400 && (await state()).posts < 25; i++) await c.sleep(4);
  const partial = (await state()).posts; await c.evaluate('window.__tweetGraph.close()'); await c.sleep(300);
  const r0 = mock.requests; await c.evaluate(code); early = 0;
  // The open post can be missing in the saved part. Then the first answers lead to the saved thread.
  let used = 0; for (let i = 0; i < 400 && early < partial; i++) { early = (await state()).posts; used = mock.requests - r0; await c.sleep(2); }
  assert.ok(early >= partial && used <= 5, `posts of a stopped load are saved (${early} of ${partial}, ${used} requests)`);
  t = await finish(); assert.equal(t.posts, total + 2 - extra, 'the next run completes the thread');
  assert.deepEqual(errors, []);
  console.log(`ok in ${((Date.now() - started) / 1000).toFixed(0)}s: requests ${firstCost}, then ${secondCost}; ${s.posts} posts, ${s.cards.length} cards, no overlap; pan, zoom, reply, search and close work`);
} finally { c.close(); server.close(); server.closeAllConnections(); }
