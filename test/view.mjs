// The view: a filter keeps the first post in its place, the last Escape shows the whole graph, keys on X's page come to the graph, and GIFs play only near enough to see them.
import { readFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { launch } from './cdp.mjs'; import { server } from './mock.mjs';
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1200, height: 800 }), code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''");
const inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), state = () => c.evaluate('window.__tweetGraph.state()'), esc = async () => { await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' }); await c.sleep(600); };
const card = id => `[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${id}'))`, place = id => inside(`const r = (${card(id)}).getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join()`), press = label => inside(`s.querySelector('[aria-label="${label}"]').click()`);
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`window.pageKeys = 0; addEventListener('keydown', () => pageKeys++); 0`); await c.evaluate(code);
  for (let i = 0; i < 600; i++) { const g = await state(); if (g.finished) break; if (g.paused && !g.running) await c.evaluate('window.__tweetGraph.more(); 0'); await c.sleep(50); } await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(600);
  const at = await place('1000'), all = (await state()).cards.length;
  const kinds = await inside(`return [...s.querySelectorAll('.legend button[data-kind]:not(.paint)')].map(b => b.dataset.kind).join()`); assert.ok(kinds);
  for (const k of kinds.split(',')) { await inside(`s.querySelector('[data-kind="${k}"]').click()`); await c.sleep(450); assert.equal(await place('1000'), at, `the first post stays in its place with "${k}"`); }
  assert.ok((await state()).cards.length < all); await esc(); assert.equal((await state()).cards.length, all); assert.equal(await place('1000'), at, 'and when the filter goes away');
  // A search too.
  await inside(`const i = s.querySelector('input[type=search]'); i.value = 'branches'; i.dispatchEvent(new Event('input'))`); await c.sleep(800); assert.equal(await place('1000'), at, 'a search keeps it too');
  await inside(`s.querySelector('.pane').focus()`); await esc(); assert.equal(await place('1000'), at);
  // Then Escape takes away the mark of an author and the selected post, and the graph stands as with the first post selected.
  const layout = async () => JSON.stringify((await state()).cards.map(x => [x.id, Math.round(x.x), Math.round(x.y)]).sort()), plain = await layout(), deep = (await state()).cards.filter(x => x.parent !== '1000' && x.parent && !x.missing).at(-1).id;
  await c.evaluate(`window.__tweetGraph.select('${deep}')`); await c.sleep(500); await inside(`(${card(deep)}).querySelector('.name').click()`); await c.sleep(200); assert.ok(await inside(`return s.querySelectorAll('.card.by').length`) > 0); assert.notEqual(await layout(), plain, 'the selected post has moved the others');
  await esc(); assert.equal(await inside(`return s.querySelectorAll('.card.by, .card.on').length`), 0, 'no name and no post is selected'); assert.equal(await layout(), plain, 'the graph stands as at the start');
  // Nothing is left to take away: Escape shows the whole graph.
  await esc(); const l = await inside(`const v = s.querySelector('.view').getBoundingClientRect(); return [...s.querySelectorAll('.card')].every(x => { const r = x.getBoundingClientRect(); return r.left >= v.left - 1 && r.right <= v.right + 1 && r.bottom <= v.bottom + 1; })`); assert.equal(l, true, 'the last Escape shows the whole graph');
  // The corner shows the version and the number of the build.
  { const { number } = JSON.parse(readFileSync(new URL('../build.json', import.meta.url), 'utf8')); assert.match(await inside(`return s.querySelector('.made').textContent`), new RegExp(`^v\\d+ · build ${number}$`)); }
  // While the cards slide to new places, each card that shows is where the graph has it, also one that comes from outside the view.
  const wrong = await c.evaluate(`(async () => { const g = window.__tweetGraph, s = [...document.body.children].find(e => e.shadowRoot).shadowRoot, bad = new Set(); let frames = 0;
    const byId = new Map([...s.querySelectorAll('.card')].map(x => [x.querySelector('.time a')?.href.split('/').pop(), x])), ids = g.state().cards.filter(x => byId.has(x.id)).map(x => x.id);
    const check = () => { for (const x of g.state().cards) { const e = byId.get(x.id); if (!e || e.style.visibility === 'hidden') continue; const l = parseFloat(e.style.left), t = parseFloat(e.style.top); if (Math.hypot(l - x.x, t - x.y) > 1) bad.add(x.id); } };
    for (const id of ids.slice(0, 12)) { g.select(ids.at(-1)); await new Promise(r => setTimeout(r, 60)); byId.get(id).querySelector('.text')?.click(); for (const t0 = performance.now(); performance.now() - t0 < 300;) { check(); frames++; await new Promise(requestAnimationFrame); } }
    return { frames, bad: [...bad] }; })()`); assert.ok(wrong.frames > 50); assert.deepEqual(wrong.bad, [], 'no card shows in a wrong place during a slide');
  // The focus is on X's page.
  await inside(`s.activeElement?.blur()`); await c.evaluate('document.activeElement?.blur(); pageKeys = 0; 0'); await c.evaluate(`window.__tweetGraph.select('1000')`); await c.sleep(300); await inside(`s.activeElement?.blur()`); await esc();
  assert.equal(await c.evaluate('pageKeys'), 0, 'X gets no key'); assert.equal(await c.evaluate('!!window.__tweetGraph'), true); assert.notEqual(await place('1000'), at, 'the graph gets the key'); assert.equal(await inside(`return !!s.activeElement`), true);
  // GIFs.
  const gif = () => inside(`return (${card('1011')}).querySelector('.gif').firstChild.tagName`); assert.equal(await gif(), 'IMG', 'far away, a GIF is a picture'); await c.evaluate(`window.__tweetGraph.select('1011')`); await c.sleep(700); assert.equal(await gif(), 'VIDEO', 'near, it plays');
  // A double click zooms to the post, also on its text, and starts no note.
  await inside(`s.querySelector('[aria-label="Show the whole thread"]').click()`); await c.sleep(300); for (let i = 0; i < 2; i++) { const id = i ? '1002' : '1003', p = JSON.parse(await inside(`const r = (${card(id)}).querySelector('.text').getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + Math.min(8, r.height / 2)])`)); 
    for (const clickCount of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount }); await c.sleep(700);
    const [x, y, w, h] = JSON.parse(await inside(`const r = (${card(id)}).getBoundingClientRect(), v = s.querySelector('.view').getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2 - v.width / 2, r.top + r.height / 2 - v.top - v.height / 2, r.width, r.height])`)); assert.ok(Math.abs(x) < 3 && Math.abs(y) < 3 && w > 270, `the post is large and in the middle (${[x, y, w, h].map(Math.round)})`);
    assert.equal(await inside(`return s.querySelectorAll('.jot').length`), 0, 'no note'); if (!i) await inside(`s.querySelector('[aria-label="Zoom out"]').click()`); }
  console.log('ok: view');
} finally { c.close(); server.close(); server.closeAllConnections(); }
