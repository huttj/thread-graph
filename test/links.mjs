// The preview of a link and the translation of a post, as X sends them. Writes dist/test-links-card.png. Run with N=1.
import { readFileSync, writeFileSync } from 'node:fs'; import assert from 'node:assert/strict'; import { launch } from './cdp.mjs'; import { server, posts, addReply } from './mock.mjs'; if (!process.env.N) throw new Error('Run with N=1');
const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="386" height="202"><rect width="386" height="202" fill="#3b7"/><circle cx="190" cy="100" r="60" fill="#fd5"/></svg>');
Object.assign(posts[0], { text: 'My notes about a month with paper https://t.co/abc123', card: { title: 'A month with paper &amp; ink', card_url: 'https://t.co/abc123', vanity_url: 'example.com', photo_image_full_size_small: PIC } });
const ja = Object.assign(addReply('1000'), { text: 'とても素晴らしい、ありがとう！', translation: 'This is wonderful, thank you so much! I love it &lt;3' }).id;
const tube = Object.assign(addReply('1000'), { text: 'Reminds me of this one: https://t.co/tube1', card: { title: 'A funny video', card_url: 'https://t.co/tube1', vanity_url: 'youtube.com', player_image_large: PIC } }).id;
const only = Object.assign(addReply('1000'), { text: 'https://t.co/quote1', shows: 'photo' }).id, film = Object.assign(addReply('1000'), { text: 'Look at this https://t.co/quote1', shows: 'video' }).id;
await new Promise(r => server.listen(0, '127.0.0.1', r)); const c = await launch({ width: 1100, height: 800 }), code = decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice(11)).replace(/NEWS_POST\s*=\s*["']\d*["']/, "NEWS_POST=''");
const card = id => `[...s.querySelectorAll('.card')].find(x => x.querySelector('.time a')?.href.endsWith('/${id}'))`, inside = js => c.evaluate(`(() => { const s = [...document.body.children].find(e => e.shadowRoot).shadowRoot; ${js} })()`), ready = async () => { for (let i = 0; i < 300 && !(await c.evaluate('window.__tweetGraph.state().finished')); i++) await c.sleep(40); await c.sleep(300); };
try {
  await c.send('Page.navigate', { url: `http://localhost:${server.address().port}/old/status/1000` }); await c.sleep(500); await c.evaluate(`document.body.style.background = '#000'; 0`); await c.evaluate(code); await ready();
  for (const again of [false, true]) {
    if (again) { await c.evaluate('window.__tweetGraph.close()'); await c.sleep(400); await c.evaluate(code); await ready(); }
    const link = JSON.parse(await inside(`const k = ${card('1000')}, l = k.querySelector('.preview-link'); return JSON.stringify([k.querySelector('.text').textContent, l.href, l.querySelector('b').textContent, l.querySelector('span').textContent, l.querySelector('img').naturalWidth || l.querySelector('img').complete])`));
    assert.deepEqual(link.slice(0, 4), ['My notes about a month with paper', 'https://t.co/abc123', 'A month with paper & ink', 'example.com']);
    const text = () => inside(`return (${card(ja)}).querySelector('.text').textContent`), line = () => inside(`return (${card(ja)}).querySelector('.from').textContent`); assert.equal(await text(), 'This is wonderful, thank you so much! I love it <3'); assert.equal(await line(), 'Translated from Japanese · Show original');
    assert.match(await inside(`return (${card(ja)}).querySelector('.does').getAttribute('aria-label')`), /warm/, 'the net reads the translation'); if (!again) writeFileSync(new URL('../dist/test-links-card.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
    await inside(`(${card(ja)}).querySelector('.from button').click()`); await c.sleep(200); assert.equal(await text(), 'とても素晴らしい、ありがとう！'); assert.equal(await line(), 'Show the translation');
  }
  assert.equal(await inside(`return (${card(tube)}).querySelector('.preview-link img')?.src.slice(0, 15)`), 'data:image/svg+', 'a card of a video site has its picture too');
  // A quoted post with only a picture or a video shows it at once, and the link to the quoted post is gone.
  for (const [id, want, label] of [[only, '', 'Show the photo'], [film, 'Look at this', 'Play the video']]) { const q = JSON.parse(await inside(`const k = ${card(id)}, m = k.querySelector('.quote .media'); return JSON.stringify([k.querySelector('.text')?.textContent || '', m.hidden, m.offsetHeight > 60, m.querySelector('button').getAttribute('aria-label'), k.querySelector('.quote').classList.contains('long')])`)); assert.deepEqual(q, [want, false, true, label, false]); }
  writeFileSync(new URL('../dist/test-quote-pictures.png', import.meta.url), Buffer.from((await c.send('Page.captureScreenshot')).data, 'base64'));
  console.log('ok: links');
} finally { c.close(); server.close(); server.closeAllConnections(); }
