// A local copy of X's thread API with an invented thread. Replies come in pages, and nested replies are hidden, as on X.
import http from 'node:http'; import { readFileSync } from 'node:fs';
export const N = +process.env.N || 160;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const people = ['Ada', 'Bo', 'Cy', 'Dee', 'Eli', 'Fay'];
const words = 'a graph shows which reply answers which post and long threads split into branches that are hard to follow in one column'.split(' ');
export const posts = [{ id: '1000', parent: null, who: 0 }];
for (let i = 1; i < N; i++) {
  const r = rnd();
  const p = r < +(process.env.FLAT || 0.4) ? posts[0] : posts[Math.floor(rnd() * posts.length)];
  posts.push({ id: String(1000 + i), parent: i < 4 ? posts[i - 1].id : p.id, who: i < 4 ? 0 : Math.floor(rnd() * 6) });
}
for (const p of posts) p.text = Array.from({ length: 6 + Math.floor(rnd() * 45) }, () => words[Math.floor(rnd() * words.length)]).join(' ');
export const GONE = '1010'; // Deleted post: X does not return it, but its replies still name it.
export const HIDDEN = '1020'; // X leaves this reply out of the thread, but X's search shows it.
const visible = posts.filter(p => p.id !== GONE);
const kids = id => visible.filter(p => p.parent === id && p.id !== HIDDEN);
export function removePost(id) { posts.splice(posts.findIndex(p => p.id === id), 1); visible.splice(visible.findIndex(p => p.id === id), 1); }
export const acts = []; // Each like, repost and bookmark request.
export const sent = []; // Each CreateTweet request.
const readBody = req => new Promise(r => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => r(b)); });
const item = p => ({ __typename: 'TimelineTimelineItem', itemContent: { __typename: 'TimelineTweet', tweet_results: { rest_id: p.id, result: { __typename: 'Tweet', rest_id: p.id,
  core: { user_results: { result: { core: { name: people[p.who], screen_name: people[p.who].toLowerCase() } } } }, counts: { favorite_count: p.likes ?? p.id % 90, reply_count: posts.filter(q => q.parent === p.id).length },
  details: { created_at_ms: p.time || 1.79e12, full_text: p.text + (process.env.N === '1' ? '' : ' &amp; more'), display_text_range: [0, 999] }, legacy: {}, url_entities: [], media_entities2: [],
  ...(p.parent ? { reply_to_results: { rest_id: p.parent } } : {}) } } } });
// The format and client that X uses for logged-in visitors (seen 2026-12-28).
const oldItem = p => ({ itemContent: { itemType: 'TimelineTweet', tweet_results: { result: { __typename: 'Tweet', rest_id: p.id,
  core: { user_results: { result: { core: { name: people[p.who], screen_name: people[p.who].toLowerCase() }, relationship_perspectives: { following: [1, 2].includes(p.who), followed_by: [2, 3].includes(p.who) } } } },
  ...(p.id === '1005' ? { quoted_status_result: { result: { rest_id: '77', core: { user_results: { result: { core: { name: 'Quoted Person', screen_name: 'quoted' }, avatar: { image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==' } } } }, legacy: { created_at: 'Mon Dec 28 10:00:00 +0000 2026', full_text: 'The post that is quoted here ' + 'has a long text that goes on and on, '.repeat(12) + 'until its end.' } } } } : {}),
  ...(p.shows ? { quoted_status_result: { result: { rest_id: '78', core: { user_results: { result: { core: { name: 'Picture Person', screen_name: 'pictures' } } } }, legacy: { created_at: 'Mon Dec 28 10:00:00 +0000 2026', full_text: 'https://t.co/pic1', extended_entities: { media: [{ type: p.shows, url: 'https://t.co/pic1', media_url_https: 'https://pbs.twimg.com/media/none.jpg', original_info: { width: 800, height: 600 }, video_info: { variants: [{ content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/small.mp4' }] } }] } } } } } : {}),
  ...(p.card ? { card: { legacy: { binding_values: Object.entries(p.card).map(([key, v]) => ({ key, value: key.includes('image') ? { image_value: { url: v } } : { string_value: v } })) } } } : {}), ...(p.translation ? { grok_translated_post_with_availability: { is_available: true, data: { translation: p.translation, source_language: 'ja', destination_language: 'en' } } } : {}),
  ...(p.rich ? { note_tweet: { note_tweet_results: { result: { text: p.text, richtext: { richtext_tags: p.rich } } } } } : {}),
  legacy: { ...(p.shows ? { entities: { urls: [{ url: 'https://t.co/quote1', expanded_url: 'https://x.com/pictures/status/78', display_url: 'x.com/pictures/…' }] } } : {}), ...(p.quotes ? { quoted_status_id_str: p.quotes } : {}), quote_count: p.id === '1005' ? 9 : 0, retweet_count: p.id % 7,
    ...(p.id === '1011' ? { extended_entities: { media: [{ type: 'animated_gif', media_url_https: 'https://pbs.twimg.com/tweet_video_thumb/none3.jpg', original_info: { width: 400, height: 300 }, video_info: { variants: [{ content_type: 'video/mp4', bitrate: 0, url: 'https://video.twimg.com/tweet_video/a.mp4' }] } }] } } : {}), favorited: p.id === '1006', retweeted: false, bookmarked: false,
    ...(p.id === '1005' || p.photo ? { extended_entities: { media: [{ type: 'photo', media_url_https: 'https://pbs.twimg.com/media/none.jpg', original_info: { width: 800, height: 1200 } }] } } : {}),
    ...(p.id === '1006' ? { extended_entities: { media: [{ type: 'video', media_url_https: 'https://pbs.twimg.com/media/none2.jpg', original_info: { width: 1280, height: 720 }, video_info: { variants: [{ content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/a.m3u8' }, { content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/small.mp4' }, { content_type: 'video/mp4', bitrate: 10368000, url: 'https://video.twimg.com/large.mp4' }] } }] } } : {}), full_text: p.text + (process.env.N === '1' ? '' : ' &amp; more'), display_text_range: [0, 999], created_at: p.time ? new Date(p.time).toString() : 'Mon Dec 28 10:00:00 +0000 2026', favorite_count: p.likes ?? p.id % 90,
    reply_count: posts.filter(q => q.parent === p.id).length, ...(p.parent ? { in_reply_to_status_id_str: p.parent } : {}) } } } } });
const cur = (type, value) => ({ content: { __typename: 'TimelineTimelineCursor', cursor_type: type, value } });
export let searches = 0, requests = 0, scriptRequests = 0;
let made = posts.length; // A removed post does not free its ID.
export function addReply(parent) { const p = { id: String(5000 + made++), parent, who: 1, text: 'a new reply' }; posts.push(p); visible.push(p); return p; }
export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), old = url.pathname.startsWith('/i/api/') || url.pathname.startsWith('/old/');
  // X's main script names the query ID and flags of each request. X's logged-in page has it.
  if (url.pathname.startsWith('/client-web/main.')) {
    res.setHeader('content-type', 'text/javascript');
    return res.end(`void {a(e){e.exports={queryId:"Other",operationName:"Likes",operationType:"query",metadata:{featureSwitches:["no"],fieldToggles:[]}}},b(e){e.exports={queryId:"Scr-1_pt",operationName:"TweetDetail",operationType:"query",metadata:{featureSwitches:["flag_a","flag_b"],fieldToggles:["withC"]}}}}`);
  }
  if (url.pathname === '/net.png') { res.setHeader('content-type', 'image/png'); return process.env.NO_IMAGE ? (res.statusCode = 404, res.end()) : res.end(readFileSync(new URL('../dist/net.png', import.meta.url))); } // The image of the net.
  if (!url.pathname.includes('/graphql/')) {
    res.setHeader('set-cookie', ['ct0=test', 'twid=u']);
    res.setHeader('content-type', 'text/html');
    if (old) res.setHeader('x-frame-options', 'DENY');
    // A small router: it requests a thread the first time that its post opens, as X does.
    return res.end(`<!doctype html><title>Mock</title><body style="background:#fff"><h1>Mock thread page</h1><button data-testid="SideNav_AccountSwitcher_Button"><div data-testid="UserAvatar-Container-tester"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw=="></div><div dir="ltr"><span>Test Person</span></div><div dir="ltr"><span>@tester</span></div></button>${old && !url.searchParams.has('no-script') ? '<script src="/client-web/main.0a1b.js"></script>' : ''}<script>
      const old = ${old}, cache = new Set(), known = new Set(['1006']); // X can only answer posts that its own page has loaded.
      window.direct = 0;
      function own(method, name, body, done) {
        const x = new XMLHttpRequest(); x.open(method, '/i/api/graphql/Q/' + name); x.setRequestHeader('x-csrf-token', 'test'); x.setRequestHeader('x-client-transaction-id', 'x');
        x.onload = () => done(JSON.parse(x.responseText)); x.send(body);
      }
      // X's reply form, with the element names that X uses.
      function compose() {
        const to = history.state.state.inReplyToStatusId, quoted = history.state.state.quotedStatusId, d = document.createElement('div'); d.setAttribute('role', 'dialog');
        d.innerHTML = '<button data-testid="app-bar-close">x</button><div data-testid="tweetTextarea_0" contenteditable="true"></div><button data-testid="tweetButton" disabled>Reply</button><input type="file" multiple data-testid="fileInput"><div data-testid="attachments"></div>';
        document.body.prepend(d);
        if (to && known.has(to)) { const t = document.createElement('div'); t.dataset.testid = 'tweet'; t.textContent = 'Name ' + ['@ada', '@bo', '@cy', '@dee', '@eli', '@fay', '@quoted'].join(' '); d.append(t); }
        const [close, box, send, picker, attachments] = d.children; let text = '', media = [];
        if (quoted) setTimeout(() => { attachments.innerHTML = '<div data-testid="User-Name">Name @dee</div><img>'; send.disabled = false; }, 60);
        picker.addEventListener('change', () => { media = [...picker.files].map(f => ({ name: f.name, size: f.size })); attachments.append(...media.map(() => document.createElement('img'))); send.disabled = false; });
        box.focus();
        box.addEventListener('paste', e => { e.preventDefault(); text = e.clipboardData.getData('text/plain'); box.replaceChildren(...text.split('\\n').map(l => { const b = document.createElement('div'); b.dataset.block = 'true'; b.textContent = l; return b; })); send.disabled = text.length > 280; });
        // With Premium, X's keys for bold and italic work on the marked text.
        box.addEventListener('keydown', e => { const r = getSelection(); if (!window.premium || !(e.metaKey || e.ctrlKey) || !/^[bi]$/.test(e.key) || r.isCollapsed) return; const s = document.createElement('span'); s.style.cssText = e.key === 'b' ? 'font-weight:700' : 'font-style:italic'; s.append(r.getRangeAt(0).extractContents()); r.getRangeAt(0).insertNode(s); });
        const ask = () => { const s = document.createElement('div'); s.dataset.testid = 'confirmationSheetDialog'; s.innerHTML = '<button data-testid="confirmationSheetCancel">Not this time</button>'; s.children[0].onclick = () => send.onclick(); document.body.prepend(s); };
        const again = () => { if (text.includes('AGAIN')) own('POST', 'CreateTweet', JSON.stringify({ variables: { tweet_text: text, ...(window.premium ? { looks: box.innerHTML } : {}), reply: { in_reply_to_tweet_id: to }, media: { media_entities: [] } } }), () => {}); };
        send.addEventListener('click', () => { again(); });
        const leave = () => { d.remove(); document.querySelector('[data-testid=confirmationSheetDialog]')?.remove(); history.back(); };
        close.onclick = () => {
          if (!text && !media.length) return leave();
          const s = document.createElement('div'); s.dataset.testid = 'confirmationSheetDialog'; s.innerHTML = '<button data-testid="confirmationSheetConfirm">Save</button><button data-testid="confirmationSheetCancel">Discard</button>';
          s.children[0].onclick = () => { window.savedDraft = true; }; s.children[1].onclick = leave; document.body.prepend(s);
        };
        send.onclick = () => text.includes('ASKS') && !document.querySelector('[data-testid=confirmationSheetDialog]') ? ask() : own('POST', 'CreateTweet', JSON.stringify({ variables: { tweet_text: text, ...(window.premium ? { looks: box.innerHTML } : {}), ...(quoted ? { attachment_url: 'https://x.com/dee/status/' + quoted } : known.has(to) ? { reply: { in_reply_to_tweet_id: text.includes('WRONG') ? '1' : to } } : {}), media: { media_entities: media } } }), j => { if (j.data) { known.add(j.data.create_tweet.tweet_results.result.rest_id); leave(); if (text.includes('RELOAD')) setTimeout(() => location.reload(), 30); if (text.includes('TWICE')) history.back(); } });
      }
      // The buttons of a post, with X's names for them.
      const state = {};
      function article(id) {
        document.querySelector('article')?.remove();
        const a = document.createElement('article'); a.dataset.testid = 'tweet'; document.body.append(a);
        const st = state[id] ||= { like: id === '1006', retweet: false, bookmark: false };
        const draw = () => {
          a.innerHTML = '<a href="/x/status/' + id + '"><time>now</time></a>';
          const add = (key, on, off, names) => { const b = document.createElement('button'); b.dataset.testid = st[key] ? off : on; a.append(b);
            const go = () => { const was = st[key]; own('POST', names[+was], JSON.stringify({ variables: { [was && key === 'retweet' ? 'source_tweet_id' : 'tweet_id']: id } }), j => { if (j.data) { st[key] = !was; draw(); } }); };
            b.onclick = key !== 'retweet' ? go : () => { const m = document.createElement('button'); m.dataset.testid = st[key] ? 'unretweetConfirm' : 'retweetConfirm'; m.onclick = () => { m.remove(); go(); }; document.body.append(m); }; };
          add('like', 'like', 'unlike', ['FavoriteTweet', 'UnfavoriteTweet']); add('retweet', 'retweet', 'unretweet', ['CreateRetweet', 'DeleteRetweet']); add('bookmark', 'bookmark', 'removeBookmark', ['CreateBookmark', 'DeleteBookmark']);
          // X's share button: a menu, and its window for chats in #layers, with an address of its own.
          const g = document.createElement('div'), sh = document.createElement('button'); g.setAttribute('role', 'group'); sh.setAttribute('aria-haspopup', 'menu'); g.append(sh); a.append(g);
          sh.onclick = () => { const m = document.createElement('div'); m.setAttribute('role', 'menu'); m.innerHTML = '<div role="menuitem">Send via Chat</div><div role="menuitem">Copy link</div>'; document.body.append(m);
            m.firstChild.onclick = () => { m.remove(); let l = document.querySelector('#layers'); if (!l) { l = document.createElement('div'); l.id = 'layers'; l.style.cssText = 'position:absolute;z-index:1;top:0;left:0'; document.body.append(l); } const d = document.createElement('div'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.dataset.id = id; d.style.cssText = 'position:fixed;inset:0;background:rgb(0 0 0 / .4)'; d.innerHTML = '<div style="position:absolute;left:35%;top:25%;width:30%;height:40%;background:#fff;color:#000;padding:16px">Chats of X</div>'; l.append(d);
              history.pushState({}, '', '/messages/compose'); window.closeChats = () => { d.remove(); history.back(); }; }; };
        };
        draw();
      }
      let searchPage = 0;
      const search = () => own('GET', 'SearchTimeline?page=' + searchPage++ + '&q=' + (new URLSearchParams(location.search).get('q') || 'page:' + location.pathname.split('/')[3]), null, () => {});
      addEventListener('scroll', () => { if (/search$|quotes$/.test(location.pathname) && searchPage === 1) search(); });
      function show() {
        const id = location.pathname.split('/').pop(); window.at = id;
        if (id === 'post') return compose();
        if (id === 'search' || id === 'quotes') { document.body.style.height = '5000px'; searchPage = 0; document.activeElement?.blur(); return search(); }
        article(id); known.add(id);
        if (cache.has(id)) return; cache.add(id);
        const v = encodeURIComponent(JSON.stringify(old ? { focalTweetId: id, referrer: 'tweet' } : { focalTweetId: id, cursor: null, withFocalTweet: true }));
        if (old) { const x = new XMLHttpRequest(); x.open('GET', '/i/api/graphql/Q/TweetDetail?variables=' + v + '&features=%7B%7D'); x.setRequestHeader('x-csrf-token', 'test'); x.onloadend = () => performance.clearResourceTimings(); x.send(); }
        else fetch('/graphql/Q/TweetDetail?variables=' + v, { headers: { 'x-csrf-token': 'test' } });
      }
      addEventListener('popstate', show); show();
      if (old) setInterval(() => performance.clearResourceTimings(), 20);</script>`);
  }
  if (req.headers['x-csrf-token'] !== 'test') { res.statusCode = 403; return res.end('{}'); }
  if (url.pathname.includes('/OLD/')) { res.statusCode = 404; return res.end('{}'); }
  if (url.pathname.endsWith('/SearchTimeline')) { if (url.searchParams.get('page') === '0' && /conversation/.test(url.searchParams.get('q'))) searches++; // X refuses a search that its own page did not send.
    res.statusCode = req.headers['x-client-transaction-id'] ? 200 : 404;
    const quoted = url.searchParams.get('q')?.match(/^(?:quoted_tweet_id|page):(\d+)$/)?.[1], shift = url.searchParams.get('q')?.startsWith('page') ? 1 : 0;
    const found = quoted ? (url.searchParams.get('page') === '0' ? Array.from({ length: 7 }, (_, i) => ({ id: String(9000 + i + shift), parent: null, who: i % 6, text: `quote ${i} of ${quoted}`, quotes: quoted })).concat({ id: '9100', parent: null, who: 1, text: 'a post around a quote' }) : []) : url.searchParams.get('page') === '0' ? visible.filter(p => p.id === HIDDEN || p.id === '1005') : [];
    return res.end(JSON.stringify({ data: { search_by_raw_query: { search_timeline: { timeline: { instructions: [{ entries: found.map(p => ({ content: oldItem(p) })) }] } } } } }));
  }
  const change = url.pathname.match(/\/((?:Unf|F)avoriteTweet|(?:Create|Delete)(?:Retweet|Bookmark))$/)?.[1];
  if (change) {
    const { variables: v } = JSON.parse(await readBody(req)), id = v.tweet_id || v.source_tweet_id; acts.push(`${change} ${id}`);
    return res.end(JSON.stringify(id === '1007' ? { errors: [{ message: 'Test limit' }] } : { data: { done: 'Done' } }));
  }
  if (url.pathname.endsWith('/CreateTweet')) {
    const { variables: v } = JSON.parse(await readBody(req)); sent.push(v);
    if (v.tweet_text.includes('REFUSE')) return res.end(JSON.stringify({ errors: [{ message: 'Test refusal' }] }));
    const p = v.reply ? addReply(v.reply.in_reply_to_tweet_id) : { id: '8800', parent: null, who: 1 }; p.text = v.tweet_text;
    return res.end(JSON.stringify({ data: { create_tweet: { tweet_results: oldItem(p).itemContent.tweet_results } } }));
  }
  requests++;
  if (url.pathname.includes('/Scr-1_pt/')) {
    scriptRequests++;
    if (url.searchParams.get('features') !== '{"flag_a":true,"flag_b":true}' || url.searchParams.get('fieldToggles') !== '{"withC":false}') { res.statusCode = 400; return res.end('{}'); }
  }
  const v = JSON.parse(url.searchParams.get('variables')), start = v.cursor ? +v.cursor.split(':')[1] : 0;
  const entries = [], me = visible.find(p => p.id === v.focalTweetId);
  if (!me) entries.push({ entryId: `tweet-${v.focalTweetId}`, content: { itemContent: { itemType: 'TimelineTweet', tweet_results: {} } } });
  if (me && !v.cursor) { const up = []; for (let p = me; p; p = visible.find(q => q.id === p.parent)) up.unshift(p); for (const p of up) entries.push({ content: old ? oldItem(p) : item(p) }); }
  // X still returns the replies to a deleted post, in the list of the post above it.
  const gone = posts.find(p => p.id === GONE);
  const list = [...kids(v.focalTweetId), ...(gone?.parent === v.focalTweetId ? kids(GONE) : [])];
  for (const k of list.slice(start, start + 8)) entries.push({ content: { __typename: 'TimelineTimelineModule', items: [k, ...kids(k.id).slice(0, 1)].map(p => ({ item: old ? oldItem(p) : item(p) })) } });
  if (list.length > start + 8) entries.push(old ? { content: { cursorType: 'Bottom', value: `${v.focalTweetId}:${start + 8}` } } : cur('Bottom', `${v.focalTweetId}:${start + 8}`));
  res.setHeader('content-type', 'application/json'); res.setHeader('x-rate-limit-limit', '500'); res.setHeader('x-rate-limit-remaining', String(500 - requests));
  res.end(JSON.stringify({ data: { threaded_conversation_with_injections_v2: { instructions: [{ entries }] } } }));
});
if (process.argv[1] === new URL(import.meta.url).pathname) server.listen(4870, '127.0.0.1', () => console.log('http://localhost:4870/ada/status/1000'));
