(function openGraph() {
  'use strict';
  if (window.__tweetGraph) { window.__tweetGraph.close(); return; }

  // ---------- X data ----------
  // X's web client uses this public token for all visitors. It does not identify the user.
  const BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const cookie = name => (document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)')) || [])[1];
  // Logged-in and logged-out visitors get different X clients, so each has its own saved request.
  // Small values in localStorage, each under "tweet-graph-" and a name. `stored` keeps a text (null removes it), and `kept` keeps any value as JSON. Without a value, both read. The storage can be blocked.
  const stored = (name, v) => {
    const key = `tweet-graph-${name}`;
    try { if (v === undefined) return localStorage.getItem(key); if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v); } catch { /* storage is blocked */ }
    return null;
  };
  const kept = (name, v) => { if (v !== undefined) return stored(name, JSON.stringify(v)); try { return JSON.parse(stored(name)); } catch { return null; } };
  const TEMPLATE_KEY = 'template' + (cookie('ct0') ? '-in' : '-out');

  // A template is one thread request that X's own code made: its URL, method and body, and sometimes its headers.
  // It holds the query ID and flags of the current X version, so this code does not need to know them.
  const isThreadUrl = u => /\/graphql\//.test(u) && /focalTweetId/.test(u);
  function savedTemplate() {
    const seen = performance.getEntriesByType('resource').filter(e => isThreadUrl(e.name)).pop();
    if (seen) return { url: seen.name, method: 'GET' };
    const t = kept(TEMPLATE_KEY); return t?.url ? t : null;
  }
  // Does not save the headers, because they contain session tokens.
  const saveTemplate = ({ url, method, body }) => kept(TEMPLATE_KEY, { url, method, body });

  // X's older client, which logged-in visitors get, names the query ID and flags of each request in its main script.
  async function scriptTemplate() {
    for (const { src } of document.scripts) {
      if (!/\/client-web\/main\.[^/]*\.js/.test(src)) continue;
      try {
        const code = await (await fetch(src)).text();
        const [, id, meta] = code.match(/queryId:"([\w-]+)",operationName:"TweetDetail",operationType:"query",metadata:\{([^}]*)\}/) || [];
        if (!id) continue;
        const flags = (name, value) => JSON.stringify(Object.fromEntries(
          [...(meta.match(new RegExp(name + ':\\[([^\\]]*)\\]'))?.[1] || '').matchAll(/"(\w+)"/g)].map(m => [m[1], value])));
        const url = new URL(`/i/api/graphql/${id}/TweetDetail`, location.origin);
        url.searchParams.set('variables', JSON.stringify({ focalTweetId: '', referrer: 'tweet', with_rux_injections: false, rankingMode: 'Relevance',
          includePromotedContent: true, withCommunity: true, withQuickPromoteEligibilityTweetFields: true, withBirdwatchNotes: true, withVoice: true }));
        url.searchParams.set('features', flags('featureSwitches', true));
        url.searchParams.set('fieldToggles', flags('fieldToggles', false));
        return { url: url.href, method: 'GET' };
      } catch { /* the next way can work */ }
    }
    return null;
  }

  // Makes X's own app open another post behind the pane, records the thread request, and goes back.
  // This is the last way. It finds nothing if X still has both posts in memory, because X then sends no request.
  const operations = new Set();
  async function captureTemplate() {
    let found = null;
    const note = (url, method, body, list) => {
      url = new URL(url, location.href).href;
      const name = url.match(/\/graphql\/[^/]+\/(\w+)/)?.[1];
      if (!name) return;
      operations.add(name);
      if (found || !(isThreadUrl(url) || (typeof body === 'string' && body.includes('focalTweetId')))) return;
      found = { url, method: method.toUpperCase(), body: typeof body === 'string' ? body : undefined, headers: Object.fromEntries(new Headers(list)) };
    };
    const realFetch = window.fetch, xhr = XMLHttpRequest.prototype, { open, send, setRequestHeader } = xhr, calls = new WeakMap();
    window.fetch = function (input, init) {
      try { note(String(input?.url || input), init?.method || input?.method || 'GET', init?.body, init?.headers || input?.headers); } catch { /* X's request continues */ }
      return realFetch.apply(this, arguments);
    };
    xhr.open = function (method, url) { calls.set(this, { method, url: String(url), list: [] }); return open.apply(this, arguments); };
    xhr.setRequestHeader = function (k, v) { calls.get(this)?.list.push([k, v]); return setRequestHeader.apply(this, arguments); };
    xhr.send = function (body) { try { const c = calls.get(this); note(c.url, c.method, body, c.list); } catch { /* X's request continues */ } return send.apply(this, arguments); };

    const home = location.href, scroll = scrollY;
    try {
      // X does not request a post again if it was open before, so there is a second one to try.
      for (const path of ['/jack/status/20', '/derbederdusler/status/1770888775830262034']) {
        if (found || closed) break;
        if (home.includes(path)) continue;
        history.pushState({ ...history.state, key: Math.random().toString(36).slice(2, 8) }, '', path);
        dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
        await until(() => found || closed, 6000);
        history.back();
        await until(() => location.href === home, 3000);
        await sleep(300);
      }
      scrollTo(0, scroll);
    } finally { window.fetch = realFetch; Object.assign(xhr, { open, send, setRequestHeader }); }
    if (found) saveTemplate(found);
    return found;
  }

  function threadRequest(focal, cursor, signed, newest) {
    const url = new URL(template.url);
    const body = template.body ? JSON.parse(template.body) : null;
    const inBody = body?.variables != null;
    const raw = inBody ? body.variables : url.searchParams.get('variables');
    const v = typeof raw === 'string' ? JSON.parse(raw) : { ...raw };
    v.focalTweetId = focal;
    if (newest && 'rankingMode' in v) v.rankingMode = 'Recency';
    if ('withFocalTweet' in v) { v.withFocalTweet = !cursor; v.cursor = cursor || null; v.controllerData = null; }
    else if (cursor) v.cursor = cursor; else delete v.cursor;
    if (inBody) body.variables = typeof raw === 'string' ? JSON.stringify(v) : v;
    else url.searchParams.set('variables', JSON.stringify(v));
    const h = { ...headers(), ...template.headers };
    if (cookie('ct0')) h['x-csrf-token'] = cookie('ct0'); // X can change this value.
    if (!signed) delete h['x-client-transaction-id'];
    return [url, { method: template.method, headers: h, credentials: 'include', body: body ? JSON.stringify(body) : undefined }];
  }

  function headers() {
    const h = { authorization: BEARER, 'content-type': 'application/json', 'x-twitter-active-user': 'yes' };
    const csrf = cookie('ct0'), guest = cookie('gt');
    if (csrf) { h['x-csrf-token'] = csrf; h['x-twitter-auth-type'] = 'OAuth2Session'; }
    else if (guest) h['x-guest-token'] = guest;
    return h;
  }

  const unescapeHtml = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);

  // The best MP4 file that is not very large.
  function bestVideo(m) {
    const files = (m.video_info?.variants || []).filter(v => v.content_type === 'video/mp4' && /^https:\/\/video\.twimg\.com\//.test(v.url)).sort((a, b) => (a.bitrate || 0) - (b.bitrate || 0));
    return (files.filter(v => (v.bitrate || 0) <= 2500000).pop() || files[0])?.url || '';
  }

  // The preview of a link, as X shows it: its title, site and picture.
  function readCard(card, links) {
    const v = {}; for (const { key, value } of card?.legacy?.binding_values || []) v[key] = value.string_value || value.image_value?.url; if (!v.title || !v.card_url) return undefined;
    return { url: v.card_url, to: links.find(l => l.url === v.card_url)?.expanded_url, title: unescapeHtml(v.title), site: v.vanity_url || v.domain || '', src: v.photo_image_full_size_small || v.player_image || v.summary_photo_image_small || v.thumbnail_image || v[Object.keys(v).find(k => /image/.test(k) && v[k])] }; // A video site has a player card.
  }
  // Bold and italic of long posts. X gives places in the text, which change when links go, so signs in the text keep them until the end.
  // `marks`: [from, to, bold, italic].
  function markRich(text, tags) {
    const c = Array.from(text);
    for (const { from_index: a, to_index: z, richtext_types: t = [] } of tags) if (c[a] && z > a && z <= c.length) for (const [name, on, off] of [['Bold', '\ue000', '\ue001'], ['Italic', '\ue002', '\ue003']]) if (t.includes(name)) { c[a] = on + c[a]; c[z - 1] += off; }
    return c.join('');
  }
  function readRich(text) {
    const marks = []; let out = '', bold = false, italic = false;
    for (const part of text.split(/([\ue000-\ue003])/)) {
      const k = '\ue000\ue001\ue002\ue003'.indexOf(part); if (part && k >= 0) { if (k < 2) bold = !k; else italic = k === 2; continue; }
      if (part && (bold || italic)) marks.push([out.length, out.length + part.length, bold, italic]); out += part;
    }
    return [out, marks.length ? marks : undefined];
  }
  // Reads a post in the format of the current X client (snake_case, `details`) or of the older one (`legacy`).
  function readPost(result, withQuote = true) {
    const t = result && (result.tweet || result);
    if (!t || !t.rest_id || !(t.details || (t.legacy && t.legacy.full_text != null))) return null;
    const old = t.legacy || {}, d = t.details || old, c = t.counts || old;
    const user = t.core?.user_results?.result || {}, ties = user.relationship_perspectives || {}; // Who follows whom, for the signed-in user.
    const note = t.note_tweet?.note_tweet_results?.result;
    const oldMedia = (old.extended_entities || old.entities || {}).media || [];
    const media = t.media_entities2?.length ? t.media_entities2 : oldMedia;
    let text = d.full_text || '';
    const range = d.display_text_range;
    if (note?.text) text = note.text;
    if (note?.text) text = markRich(text, note.richtext?.richtext_tags || []);
    else if (range) text = Array.from(text).slice(range[0], range[1]).join('');
    const links = (note?.entity_set?.urls || t.url_entities || old.entities?.urls || []).filter(u => u.url);
    for (const m of media) if (m.url) text = text.replace(m.url, '');
    if (!t.url_entities || media.length) text = text.replace(/\s*https:\/\/t\.co\/\w+$/, m => links.some(u => m.includes(u.url)) ? m : '');
    const quoted = withQuote && readPost((t.quoted_tweet_results || t.quoted_status_result)?.result, false);
    const card = readCard(t.card, links), other = t.grok_translated_post_with_availability?.data; if (card && text.trim() !== card.url) text = text.trim().replace(new RegExp(`\\s*${card.url}$`), ''); // The preview has the link.
    // The card of the quoted post says the same as its link at the end of the text.
    const quotedId = (t.quoted_tweet_results || t.quoted_status_result?.result)?.rest_id || old.quoted_status_id_str || null; for (const l of links) if (quoted && l.expanded_url?.includes(quotedId) && text.trim().endsWith(l.url)) text = text.trim().slice(0, -l.url.length);
    text = unescapeHtml(text.trim()); let marks;
    [text, marks] = readRich(text);
    return {
      id: t.rest_id,
      parent: t.reply_to_results?.rest_id || old.in_reply_to_status_id_str || null,
      name: user.core?.name || user.legacy?.name || 'Unknown',
      handle: user.core?.screen_name || user.legacy?.screen_name || 'i',
      avatar: user.avatar?.image_url || user.legacy?.profile_image_url_https || '',
      text, marks, card, translated: other?.translation ? { text: unescapeHtml(other.translation.replace(/\s*https:\/\/t\.co\/\w+$/, '')), from: other.source_language } : undefined, links, quoted, quotedId,
      media: media.filter(m => m.media_url_https).map(m => ({ src: m.media_url_https, video: m.type !== 'photo', gif: m.type === 'animated_gif', play: bestVideo(m), w: m.original_info?.width || 16, h: m.original_info?.height || 9 })),
      time: d.created_at_ms ? +d.created_at_ms : Date.parse(old.created_at),
      likes: c.favorite_count || 0, replies: c.reply_count || 0, quotes: c.quote_count || 0, reposts: c.retweet_count || 0, bookmarks: c.bookmark_count || 0,
      follows: ties.following, followsMe: ties.followed_by, liked: !!old.favorited, reposted: !!old.retweeted, bookmarked: !!old.bookmarked,
    };
  }

  function readResponse(json) {
    const conversation = json?.data?.threaded_conversation_with_injections_v2;
    if (!conversation) throw Object.assign(new Error(json?.errors?.[0]?.message || 'X sent a response without a thread.'), { notFound: /no status found|not found/i.test(json?.errors?.[0]?.message || '') });
    return readInstructions(conversation.instructions);
  }
  function readInstructions(instructions) {
    const posts = [], cursors = [], gone = [];
    const item = content => {
      if (!content) return;
      const type = content.cursor_type || content.cursorType;
      if (type) { if (type !== 'Top') cursors.push({ type, value: content.value }); return; }
      if (content.promoted_metadata || content.promotedMetadata) return;
      const post = readPost(content.tweet_results?.result);
      if (post) posts.push(post);
    };
    const entry = e => {
      // For a post that does not exist, X sends its entry with no post in it.
      const lost = (e.entryId || e.entry_id || '').match(/^tweet-(\d+)$/), result = (e.content?.itemContent || e.content?.content)?.tweet_results;
      if (lost && result && !result.result) gone.push(lost[1]);
      const c = e.content || {};
      item(c); item(c.itemContent || c.content);
      for (const i of c.items || []) item(i.item?.itemContent || i.item?.content);
    };
    for (const ins of instructions || []) {
      for (const e of ins.entries || []) entry(e);
      if (ins.entry) entry(ins.entry);
      for (const i of ins.moduleItems || ins.module_items || []) item(i.item?.itemContent || i.item?.content);
    }
    return { posts, cursors, gone };
  }

  // ---------- Thread model and loader ----------
  const nodes = new Map();
  // What the graph adds to each post: the posts below it, its card, and the height and the place of the card.
  const newNode = () => ({ children: [], el: null, h: 0, x: 0, y: 0 });
  // A card without a post of X: a draft, or a post that is not available.
  const emptyNode = (id, parent, more) => ({ id, parent, name: '', handle: '', text: '', links: [], media: [], likes: 0, replies: 0, ...newNode(), ...more });
  let rootId = null, closed = false, running = false, stopped = false, finished = false, paused = false;
  const BATCH = 150, ASKS = 40; // After about this many posts or requests, the graph waits until the user presses Continue. So nobody loads a whole huge thread from X by accident.
  let status = 'Loading…', template = null;
  const queue = [], seenCursors = new Set(), expanded = new Set();

  // ---------- Saved posts ----------
  // IndexedDB keeps the posts in this browser, under x.com. Without it the graph works, but loads everything each time.
  const KEEP_DAYS = 60;
  const asPromise = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  let database = null;
  function db() {
    return database ||= new Promise((ok, no) => {
      const r = indexedDB.open('tweet-graph', 2);
      r.onupgradeneeded = e => {
        if (e.oldVersion < 1) { const s = r.result.createObjectStore('posts', { keyPath: 'id' }); s.createIndex('root', 'root'); s.createIndex('saved', 'saved'); }
        r.result.createObjectStore('drafts', { keyPath: 'id' }).createIndex('root', 'root');
      };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = r.onblocked = () => no(r.error);
    });
  }
  const store = async (mode, name = 'posts') => (await db()).transaction(name, mode).objectStore(name);
  async function savePosts() {
    try {
      const s = await store('readwrite'), saved = Date.now();
      for (const n of nodes.values()) {
        if (!isPost(n) || !inTree(n)) continue;
        // Writes a post only when something on it has changed since the last save in this session.
        const now = JSON.stringify([rootId, n.parent, n.replies, n.checked, n.searched, n.mine, n.quote, n.time, n.fresh, n.id === rootId && opened, LIVE.map(k => n[k]), n.media.map(m => m.play)]);
        if (n.savedAs === now) continue;
        n.savedAs = now;
        const { id, parent, name, handle, avatar, text, marks, card, translated, links, quoted, quotedId, media, time, likes, replies, checked, searched, mine, quote, fresh } = n;
        s.put({ id, parent, name, handle, avatar, text, marks, card, translated, links: links.map(({ url, expanded_url, display_url }) => ({ url, expanded_url, display_url })), quoted, quotedId, media, time, likes, replies, checked, searched, mine, quote, fresh, ...(id === rootId ? { opened } : {}), ...Object.fromEntries(LIVE.map(k => [k, n[k]])), root: rootId, saved });
      }
      s.index('saved').openKeyCursor(IDBKeyRange.upperBound(saved - KEEP_DAYS * 864e5)).onsuccess = e => { const c = e.target.result; if (c) { s.delete(c.primaryKey); c.continue(); } };
    } catch { /* the graph continues without saved posts */ }
  }
  // A reply is new when it is not saved and was written after the thread was last opened. It stays new until the user selects it.
  const opened = Date.now(); let lastOpened = 0;
  const isFresh = p => lastOpened > 0 && p.time > lastOpened && !!p.parent && !p.quote && !p.mine && p.handle !== myself()?.handle;
  // Adds the saved posts of the thread that contains this post. Returns the ID of its first post.
  async function restorePosts(id) {
    try {
      const s = await store('readonly'), one = await asPromise(s.get(id));
      if (!one) return null;
      const all = await asPromise(s.index('root').getAll(one.root));
      if (!all.some(p => p.id === one.root)) return null;
      // An earlier version saved other posts of a conversation as quotes. This leaves them out.
      const isWrong = p => p.quote && !p.mine && (p.quotedId || p.quoted?.id) !== p.parent;
      const first = all.find(p => p.id === one.root), had = new Set(all.map(p => p.id)); lastOpened = first.opened || first.saved;
      for (const n of nodes.values()) if (!had.has(n.id)) n.fresh = isFresh(n);
      for (const p of all) if (!nodes.has(p.id) && !isWrong(p)) nodes.set(p.id, { ...p, ...newNode() });
      return one.root;
    } catch { return null; }
  }
  async function forgetPosts(root) {
    try { const s = await store('readwrite'); for (const key of await asPromise(s.index('root').getAllKeys(root))) s.delete(key); } catch { /* nothing is saved */ }
  }

  const LIVE = ['replies', 'likes', 'quotes', 'reposts', 'bookmarks', 'liked', 'reposted', 'bookmarked', 'follows', 'followsMe']; // These change after a post is saved.
  const isPost = n => !n.missing && !n.draft;
  const isReply = n => isPost(n) && !n.quote; // A quote is below the post that it quotes, but X does not count it as a reply.
  // Returns the number of posts that X had not yet sent since the graph opened. Saved posts count here too.
  const received = new Set();
  function addPosts(posts) {
    known.clear();
    let fresh = 0;
    for (const p of posts) {
      if (!received.has(p.id)) { received.add(p.id); fresh++; }
      const old = nodes.get(p.id);
      if (old && !old.missing) {
        for (const k of LIVE) old[k] = p[k];
        // A post that an earlier version saved, or that X has translated since then: its card is made again.
        const more = ['marks', 'card', 'translated'].filter(k => p[k] && !old[k]); if (more.length) { for (const k of ['text', ...more]) old[k] = p[k]; old.kind = null; if (old.el) { noInk(old); old.el.remove(); old.el = null; } }
        if (p.media.length === old.media.length) { old.media.forEach((m, i) => Object.assign(m, p.media[i])); old.drawMedia?.(); }
        continue;
      }
      nodes.set(p.id, { ...p, fresh: isFresh(p), ...newNode() });
      if (old?.el) old.el.remove();
    }
    return fresh;
  }

  const dropNode = id => { known.clear(); return nodes.delete(id); };
  function link() {
    known.clear();
    for (const n of nodes.values()) n.children = [];
    for (const n of [...nodes.values()]) {
      if (n.id === rootId || !n.parent) continue;
      let p = nodes.get(n.parent);
      if (!p) {
        // The parent was deleted, or X does not show it. Keep its replies in the graph.
        p = emptyNode(n.parent, rootId, { missing: true });
        nodes.set(p.id, p);
        nodes.get(rootId)?.children.push(p);
      }
      p.children.push(n);
    }
  }

  async function load(focal, cursor, newest) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(...threadRequest(focal, cursor, attempt > 0, newest));
      const left = res.headers.get('x-rate-limit-remaining'), limit = +res.headers.get('x-rate-limit-limit');
      const reset = +res.headers.get('x-rate-limit-reset') * 1000;
      const reserve = Math.max(5, limit * 0.15); // Leaves requests for normal use of X.
      if (res.status === 429 || (left != null && +left < reserve)) load.waitUntil = reset || Date.now() + 60000;
      if (res.ok) return readResponse(await res.json());
      if (res.status === 429) { await waitForLimit(); if (closed || stopped) throw new Error('Stopped'); continue; }
      if (attempt >= 1) throw Object.assign(new Error(`X answered with error ${res.status}.`), { status: res.status });
      await sleep(1500);
    }
  }

  // ---------- News ----------
  // The author of this tool announces new versions as replies below one post on X. Only replies by the account that wrote that post count.
  // "Thread Graph 12: text" announces version 12, and "Thread Graph: text" is a message. The graph shows the text and a link, and never runs anything from a post.
  // The browser remembers the ID of each reply that the user has hidden, so each one shows until then, and never again.
  const MADE = 0; /*NUMBER*/ // build.mjs puts the number of the build here. It goes up with each change of the code, also when the version (BUILD) stays.
  const BUILD = 19, NEWS_POST = '2137796896324505913', REPORT_POST = '2137814957211505038', BUG_POST = '2139223947514454106', NEWS_EVERY = 5 * 6e4;
  const answerTo = id => `https://x.com/intent/post?in_reply_to=${id}`;
  let newsAt = 0, newsList = [];
  async function checkNews() {
    // The tests turn the news off with an empty NEWS_POST.
    if (!NEWS_POST || closed || document.hidden || load.waitUntil > Date.now() || Date.now() - newsAt < NEWS_EVERY) return;
    newsAt = Date.now();
    try {
      // The newest replies come first. Feedback by other people can stand between the news, so this reads up to three pages.
      const own = []; let cursor, author;
      for (let page = 0; page < 3; page++) {
        const { posts, cursors } = await load(NEWS_POST, cursor, true);
        author ||= posts.find(p => p.id === NEWS_POST)?.handle; if (!author || closed) return;
        own.push(...posts.filter(p => p.handle === author && p.parent && p.id !== NEWS_POST));
        cursor = cursors.find(c => c.type === 'Bottom')?.value; if (!cursor) break;
      }
      const list = [...new Map(own.map(p => [p.id, p])).values()].map(p => {
        const m = p.text.match(/^Thread Graph(?: (\d+))?:\s*([^]+)/); // A link in the text becomes the target of the notice.
        return m && { id: p.id, img: p.media[0]?.src, version: +m[1] || 0, text: m[2].replace(/https:\/\/t\.co\/\w+/g, '').replace(/\s+/g, ' ').trim().slice(0, 240), url: p.links.map(l => l.expanded_url).find(u => /^https:\/\//.test(u || '')) || `https://x.com/i/status/${p.id}` };
      }).filter(Boolean).sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? 1 : -1));
      // A new user gets only the newest message, not all old ones.
      if (!kept('news-seen')) kept('news-seen', list.filter(x => !x.version).slice(1).map(x => x.id));
      newsList = list;
    } catch { return; } // The next check tries again.
    showNews();
  }
  function showNews() {
    if (closed) return;
    const seen = kept('news-seen') || [], open = newsList.filter(x => !seen.includes(x.id) && (!x.version || x.version > BUILD)), update = open.filter(x => x.version).sort((a, b) => b.version - a.version)[0];
    const now = update || open[0]; newsEl.hidden = !now; if (!now) return;
    const same = newsList.filter(x => x.id === now.id || (now.version && x.version && x.version <= now.version)).map(x => x.id); // An update also hides the older ones.
    newsEl.replaceChildren(el('b', {}, now.version ? `Thread Graph ${now.version} is out` : 'Message from Thread Graph'), ...!now.img ? [] : [el('button', { className: 'pic', 'aria-label': 'Show the picture', onclick: () => { const all = [{ src: now.img }]; openPreview(all, all[0]); } }, el('img', { src: `${now.img}?name=small`, alt: '' }))], el('div', {}, now.text),
      el('div', { className: 'row' }, now.version ? away(now.url, { className: 'go' }, 'Get it') : away(answerTo(now.id), { className: 'go' }, 'Reply'), el('button', { onclick: () => { if (!now.version) newsEl.querySelector('.drop').click(); openThread(NEWS_POST, now.id); } }, 'Show in the graph')),
      el('button', { className: 'drop', 'aria-label': 'Hide this message', onclick: () => { kept('news-seen', [...seen, ...same].slice(-200)); showNews(); } }, icon('x')));
  }

  async function waitForLimit() {
    while (!closed && !stopped && load.waitUntil > Date.now()) {
      const s = Math.ceil((load.waitUntil - Date.now()) / 1000);
      setStatus(`${count()} posts. X's request limit is near. Continues in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
      await sleep(1000);
    }
    load.waitUntil = 0;
  }

  const count = () => { let n = 0; for (const x of nodes.values()) if (isPost(x) && inTree(x)) n++; return n; };
  // A post and all posts above it, up to the first post.
  const upFrom = n => { const way = []; while (n && way.length < 5000) { way.push(n); n = n.id === rootId ? null : nodes.get(n.parent); } return way; };
  // Remembers the answers for the posts on the way up, until the thread changes.
  let known = new Map(), knownRoot = null;
  function inTree(n) {
    if (knownRoot !== rootId) { known.clear(); knownRoot = rootId; }
    const way = []; let yes = false;
    for (let i = 0; n && i < 5000; i++) {
      if (n.id === rootId) { yes = true; break; }
      if (known.has(n.id)) { yes = known.get(n.id); break; }
      way.push(n.id); n = nodes.get(n.parent);
    }
    for (const id of way) known.set(id, yes);
    return yes;
  }

  async function step(focal, cursor) {
    // A light around the post shows that its replies are loading.
    const busy = on => showBusy(nodes.get(focal), on);
    busy(true);
    let answer; try { answer = await load(focal, cursor); } finally { busy(false); }
    const { posts, cursors, gone } = answer;
    for (const id of gone) goneIds.add(id);
    const added = addPosts(posts);
    for (const c of cursors) {
      if (seenCursors.has(c.value) || (c.type === 'Bottom' && !added)) continue;
      seenCursors.add(c.value);
      queue.push({ focal, cursor: c.value });
    }
    return added;
  }

  function missingCount() {
    let sum = 0;
    for (const n of nodes.values()) if (isReply(n) && inTree(n)) sum += Math.max(0, n.replies - n.children.filter(isReply).length);
    return sum;
  }
  // A saved post is doubtful if X now counts fewer replies than the graph shows, or if the user sent it from the graph.
  const verified = new Set(), goneIds = new Set();
  function findDoubtful(part) {
    for (const n of nodes.values()) {
      if (!isPost(n) || (n.quote && !n.mine) || n.id === rootId || received.has(n.id) || verified.has(n.id) || (part && !isBelow(n, fromId))) continue;
      const p = nodes.get(n.parent);
      if (n.mine || (p && received.has(p.id) && p.replies < p.children.filter(isReply).length)) return n;
    }
    return null;
  }
  // Asks X for the post itself. Only a clear answer without the post removes it, not a failed request.
  async function checkRemoved(n) {
    verified.add(n.id);
    try { await step(n.id); } catch (e) { if (!e.notFound) return; goneIds.add(n.id); }
    if (received.has(n.id) || !goneIds.has(n.id)) return;
    n.el?.remove();
    if (n.children.length) nodes.set(n.id, emptyNode(n.id, n.parent, { missing: true }));
    else dropNode(n.id);
    try { (await store('readwrite')).delete(n.id); } catch { /* nothing is saved */ }
    refresh();
  }
  let startId = null, connected = false, savedCount = 0, had = 0, asks = 0;
  const full = () => received.size - had >= BATCH || asks >= ASKS;
  // The next request: first the thread below `fromId` (the post that the user opened, or chose in the menu), from the top down. Then the same for the post above it, and so on, up to the first post.
  // `part` limits this to the thread below that post.
  let fromId = null;
  const isBelow = (n, id) => upFrom(n).some(x => x.id === id);
  function nextJob(part, from = fromId || startId) {
    const line = new Map(), ranks = new Map(); let best = null, low = Infinity, most = 0;
    for (const n of upFrom(nodes.get(from))) line.set(n.id, line.size);
    if (!line.has(rootId)) line.set(rootId, line.size);
    const rank = id => { let n = nodes.get(id), deep = 0; while (n && !line.has(n.id) && deep < 5000) { n = nodes.get(n.parent); deep++; } return n ? line.get(n.id) * 1e4 + deep : 1e9; };
    const look = (job, gap) => {
      if (!ranks.has(job.focal)) ranks.set(job.focal, rank(job.focal));
      const at = ranks.get(job.focal); if (at < low && (!part || at < 1e4) || (at === low && gap > most)) { best = job; low = at; most = gap; }
    };
    for (const job of queue) look(job, Infinity);
    // A post that has more replies than the graph shows.
    for (const n of nodes.values()) {
      const gap = n.replies - n.children.filter(c => !c.draft && !c.quote).length;
      if (gap > 0 && isReply(n) && !expanded.has(n.id) && n.replies !== n.checked && inTree(n)) look({ focal: n.id }, gap);
    }
    return best;
  }
  // Starts at once to load the thread below this post, before all others. After that thread, the graph waits, or goes on if it was loading before.
  // `again` asks for each post of the thread that has replies, as if X had not sent it yet. X counts only the direct replies of a post, so one request cannot show what is new further down.
  function loadFrom(n, again) {
    fromId = n.id;
    if (again) {
      seenCursors.clear();
      for (const x of nodes.values()) if (isPost(x) && isBelow(x, n.id)) { received.delete(x.id); verified.delete(x.id); if (x.replies || x.children.some(isReply)) queue.push({ focal: x.id }); }
    }
    had = received.size; asks = 0;
    run(true);
  }
  async function run(part) {
    if (running) return;
    running = true; stopped = finished = paused = false; updateButtons();
    had = received.size; asks = 0;
    let failures = 0, searched = false;
    try {
      if (!connected) {
        if (!rootId && (rootId = await restorePosts(startId))) {
          savedCount = nodes.size;
          refresh(); select(startId); restoreDrafts();
          setStatus(`${count()} saved posts, looking for new ones…`);
        }
        if (closed) return;
        // The saved request can be from an older version of X, so a failure continues with the next way.
        const focal = startId;
        let failure = null, loaded = false;
        for (const find of [savedTemplate, scriptTemplate, () => withPage(captureTemplate)]) {
          const next = await find();
          if (closed) return;
          if (!next) continue;
          template = next;
          try { await step(focal); loaded = true; break; } catch (e) { if (closed) return; if (stopped) throw e; failure = e; }
        }
        if (!loaded) throw failure || new Error(`The graph did not find X's request for this thread. Requests seen: ${[...operations].join(', ') || 'none'}.`);
        saveTemplate(template);
        if (!nodes.has(focal)) throw new Error('X did not return this post.');
        expanded.add(focal);
        if (!savedCount) {
          // Go up from the open post to the first post of the thread.
          for (;;) {
            // Shows the posts at once, below the highest post so far. Posts above it come in with the next answer.
            let top = nodes.get(rootId || startId);
            while (top.parent && nodes.has(top.parent) && !nodes.get(top.parent).missing) top = nodes.get(top.parent);
            const first = !rootId;
            rootId = top.id;
            refresh();
            if (first) select(startId);
            setStatus(`${count()} posts, loading more…`);
            if (!top.parent) break;
            const parent = top.parent;
            await step(parent);
            if (closed) return;
            if (!nodes.has(parent)) break;
          }
          // The open post can be new in a thread that is already saved.
          if (await restorePosts(rootId)) savedCount = nodes.size;
        } else if (rootId !== focal) { queue.push({ focal: rootId }); expanded.add(rootId); } // New replies to the first post come after the thread that the user opened.
        connected = true; checkNews(); newsTimer ||= setInterval(checkNews, 6e4);
        restoreDrafts();
      }
      while (!closed && !stopped) {
        await waitForLimit();
        // All pages of these posts are loaded. They need another look only when X's count changes.
        for (const id of expanded) { const n = nodes.get(id); if (n && !queue.some(j => j.focal === id)) n.checked = n.replies; }
        const job = nextJob(part);
        if (!queue.length || (part && !job)) {
          savePosts();
          const doubtful = findDoubtful(part);
          if (doubtful && full()) { paused = true; break; }
          if (doubtful) { asks++; await checkRemoved(doubtful); await sleep(350); continue; }
        }
        if (!job && part && nextJob()) { paused = true; break; }
        if (!job) {
          // Searches once, and again only when the number of missing replies changes.
          const root = nodes.get(rootId), missing = missingCount();
          if (missing && cookie('ct0') && root.searched !== missing && !searched) {
            if (full()) { paused = true; break; }
            searched = true;
            setStatus(`${count()} posts, searching X for missing replies…`);
            const posts = (await searchMissing()).filter(p => p.parent && !nodes.has(p.id));
            if (closed || stopped) break;
            addPosts(posts);
            // A post from the search can answer a post that is missing too.
            const parents = new Set(posts.map(p => p.parent).filter(id => !nodes.has(id) || nodes.get(id).missing));
            for (const id of parents) queue.push({ focal: id });
            refreshSoon();
            if (posts.length) continue;
          }
          if (searched) root.searched = missingCount();
          finished = true; break;
        }
        if (full()) { paused = true; break; }
        if (queue.includes(job)) queue.splice(queue.indexOf(job), 1);
        expanded.add(job.focal); asks++;
        try { if (await step(job.focal, job.cursor)) refreshSoon(); failures = 0; }
        catch (e) { if (stopped || closed) break; if (++failures >= 3) throw e; }
        if (!load.waitUntil) setStatus(`${count()} posts, ${savedCount ? 'looking for new ones' : 'loading more'}…`);
        await sleep(350);
      }
      if (closed) return;
      refresh();
      const hidden = missingCount();
      setStatus(`${count()} posts${finished ? '' : paused ? ' so far' : ', stopped'}`, paused ? full() ? `The graph pauses after about ${BATCH} posts, so that you do not ask X for too much at once. Press Continue to load more.` : 'Press Continue to load more.' : finished && hidden ? `X counts ${hidden.toLocaleString()} more, but does not show ${hidden === 1 ? 'it' : 'them'}. Possible reasons: a private or suspended account, a deleted post, or a reply that X hides as spam.` : '');
    } catch (e) {
      if (closed) return;
      if (nodes.size && rootId) setStatus(`${count()} posts. ${e.message}`);
      else {
        stored(TEMPLATE_KEY, null);
        showMessage(`${e.message} Reload the page, then click the bookmarklet again.`, true);
      }
    } finally { running = false; if (rootId && connected) savePosts(); if (!closed) updateButtons(); }
  }

  // ---------- Kinds ----------
  // A small neural net reads each post: what it does (an icon) and how it sounds (a color). build.mjs puts it here.
  const handNet = null, KINDS = [], FEELINGS = []; /*NET*/
  // What a post does: its move in the conversation.
  const DOES = { asks: 'help', informs: 'info', argues: 'scale', objects: 'hand', urges: 'claim', tells: 'book', plays: 'laugh', praises: 'up', criticizes: 'down', connects: 'shake', reflects: 'bulb', link: 'link' }, SOUNDS = ['warm', 'amused', 'hopeful', 'critical', 'angry', 'sarcastic', 'worried', 'sad'];
  const signOf = k => DOES[k.does || k.maybe || (k.link && 'link')] || 'dashed'; // A post without a clear move has an icon too: it opens the panel.
  let kindsOn = true, tint = 'water', bold = 40, only = null; // `tint`: the look of the colors on the cards: ink (splotches), water or blend.
  // `only` is the set of kinds and feelings that the user chose in the legend. A post fits with one of the kinds and one of the feelings.
  try { kindsOn = localStorage.getItem('tweet-graph-kinds') !== 'off'; tint = { on: 'ink', ink: 'ink', blend: 'blend', off: false }[localStorage.getItem('tweet-graph-tint')] ?? 'water'; bold = +localStorage.getItem('tweet-graph-bold') || bold; } catch { /* storage is blocked */ }
  // A link is not a kind from the net: a pattern finds it, and the post keeps its other kind too. The net has a limit for each kind. On threads that it had not seen, 78% of the icons and 70% of the colors were right with these limits.
  const MEANS = { asks: 'It wants an answer.', informs: 'It gives facts, news or a source.', argues: 'It gives a view with a reason.', objects: 'It doubts or corrects what somebody said.', urges: 'It wants somebody to do something.', tells: 'It tells about the life of the writer.', plays: 'It jokes or plays along.', praises: 'It judges something as good.', criticizes: 'It judges something as bad.', connects: 'It cares for the bond: thanks, wishes, sympathy.', reflects: 'It thinks about something, without a fixed answer.', link: 'It points to a page or a post.' };
  let labels = {}; try { labels = JSON.parse(localStorage.getItem('tweet-graph-labels') || '{}'); for (const l of Object.values(labels)) l[0] = { question: 'asks', claim: 'informs', argument: 'argues', pushback: 'objects', advice: 'urges', story: 'tells', joke: 'plays' }[l[0]] || l[0]; } catch { /* storage is blocked */ } // Corrections by the user: post ID -> [kind, feeling].
  // The words that push an answer up: without them, its share falls.
  function because(text, group, at) {
    const all = text.split(/(\s+)/), full = handNet(text)[group][at];
    return all.slice(0, 200).map((w, i) => w.trim() ? [full - handNet(all.filter((_, j) => j !== i).join(''))[group][at], w.replace(/^[^\p{L}\p{N}\p{Extended_Pictographic}?!]+|[.,;:)"”]+$/gu, '')] : [0]).filter(x => x[0] > 0.012 && x[1]).sort((a, b) => b[0] - a[0]).map(x => x[1]).filter((w, i, l) => l.indexOf(w) === i).slice(0, 4);
  }
  function openLabel(n, button) {
    closeMenu();
    const linked = !n.draft && kindOf(n).link, said = wordsOf(n), r = handNet(said), cap = t => t[0].toUpperCase() + t.slice(1), maybe = guess(r).maybe, now = labels[n.id] || [r.known || maybe ? r.act : '', r.felt ? r.tone : 'neutral'], pick = [...now];
    const why = (name, group, at) => { const w = because(said, group, at); return el('div', {}, w.length ? `“${cap(name)}” because of: ${w.join(', ')}` : `“${cap(name)}” because of the post as a whole.`); };
    const chips = (list, k) => el('div', { className: 'chips' }, ...list.map(x => el('button', { className: x === pick[k] ? 'on' : '', 'aria-pressed': x === pick[k], onclick: e => {
      pick[k] = x; for (const b of e.target.parentNode.children) { b.classList.toggle('on', b === e.target); b.setAttribute('aria-pressed', b === e.target); }
      labels[n.id] = [...pick]; try { localStorage.setItem('tweet-graph-labels', JSON.stringify(labels)); } catch { /* storage is blocked */ }
      n.kind = null; paintKinds(); send.hidden = undo.hidden = false;
      send.href = `${answerTo(REPORT_POST)}&text=${encodeURIComponent(`Label report ${BUILD}: I read this post as ${pick.join(', ')}. The net read it as ${r.act}, ${r.tone}.\n${postUrl(n)}`)}`;
    } }, x)));
    const undo = el('button', { hidden: !labels[n.id], onclick: () => { delete labels[n.id]; try { localStorage.setItem('tweet-graph-labels', JSON.stringify(labels)); } catch { /* storage is blocked */ } n.kind = null; paintKinds(); closeMenu(); } }, 'Undo'), send = away('', { className: 'go', hidden: true }, 'Report on X');
    menu = el('div', { className: 'menu why', role: 'dialog', 'aria-label': 'About this label' }, el('b', {}, labels[n.id] ? 'Your label' : [now[0] ? maybe ? `Maybe ${now[0]}` : cap(now[0]) : linked ? 'Link' : 'Not sure', now[1] !== 'neutral' && now[1]].filter(Boolean).join(' · ')), !labels[n.id] && el('div', {}, MEANS[now[0] || (linked && 'link')] || ''), radar(blendOf(FEELINGS, r.sounds)),
      !labels[n.id] && now[0] && why(r.act, 'does', KINDS.indexOf(r.act)), !labels[n.id] && r.felt && why(r.tone, 'sounds', FEELINGS.indexOf(r.tone)), !labels[n.id] && r.second && el('div', {}, `It could also be: ${r.second}.`),
      ...(n.draft ? [el('p', {}, 'This is how your draft reads to the net. The label is not posted.')] : [el('p', {}, 'Wrong? Choose what fits.'), chips(KINDS.filter(k => k !== 'link'), 0), chips(FEELINGS, 1), el('div', { className: 'row' }, undo, send)]));
    pane.append(menu); const p = pane.getBoundingClientRect(), b = button.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(b.right - p.left + 8, p.width - menu.offsetWidth - 8))}px`; menu.style.top = `${Math.max(view.offsetTop + 8, Math.min(b.top - p.top - 8, p.height - menu.offsetHeight - 8))}px`;
  }
  const plainFont = t => letters(t).replace(/[\u0336\u0332]/g, ''); // Letters in another font, as normal letters.
  // The net reads only the writer's own words, not the lines that quote somebody.
  const wordsOf = n => { const t = n.draft ? n.draft.text : n.translated?.text || n.text; // The net knows little but English.
    const own = t.replace(/^>.*$/gm, '').trim() || t; return plainFont(n.draft ? plainText(readMarkdown(own)) : own); };
  // A link in the text, but not the one that X adds for a quoted post.
  const hasLink = n => !!n.card || (n.text.match(/https?:\/\/\S+/g) || []).some(u => { const to = n.links.find(l => u.startsWith(l.url))?.expanded_url || ''; return !(n.quotedId && to.includes(n.quotedId)); });
  // `maybe`: a fair guess of the net that it is not sure of. On posts that it had not seen, about half of these are right.
  const guess = r => ({ does: r.known ? r.act : null, maybe: !r.known && r.actSure >= 0.3 ? r.act : null, sounds: r.felt ? r.tone : null });
  // The feelings that the card shows. The legend counts and finds the same ones.
  const feelsOf = k => k ? [...new Set([...calmer(k.blend || []).flatMap((x, i) => x >= 0.02 ? [FEEL[i][0]] : []), k.sounds])].filter(Boolean) : [];
  function kindOf(n) {
    if (n.kind && n.kind.text === n.text) return n.kind;
    n.kind = { text: n.text, does: null, sounds: null, link: hasLink(n) }; const mine = labels[n.id];
    if (mine) { Object.assign(n.kind, { does: mine[0] !== 'link' && DOES[mine[0]] ? mine[0] : null, sounds: SOUNDS.includes(mine[1]) ? mine[1] : null, mine: true }); n.kind.blend = FEEL.map(f => +(f[0] === mine[1]) * 0.7); return n.kind; }
    if (handNet && n.text.trim()) { const r = handNet(wordsOf(n)); Object.assign(n.kind, guess(r)); if (r.known) n.kind.second = r.second; n.kind.votes = r.vote; n.kind.blend = blendOf(FEELINGS, r.sounds).map(x => r.felt ? x : x * 0.4); } // Weak color when the net is not sure of a feeling: angry words can also stand in a calm text.
    return n.kind;
  }

  /*INK*/
  // Color on a card. Each feeling has five drops: a large one at its place in the wheel (warm comes from the top, sad from the bottom), a smaller one and three splashes, with small differences for each post (`seed`). `soft` is the look: 0 for splotches, which use only the first two drops, 2 for watercolor and 3 for a gradient.
  // Their size follows the part of the feeling. Only the feelings that count show: at most three. The graphics card draws it, so it is fast.
  // The order goes around a wheel, so that each color lies between its neighbors in the rainbow. Feelings next to each other are alike, and opposite ones differ. Colors for light and dark mode.
  const FEEL = [['warm', '#f07a00', '#e07b10'], ['amused', '#c99a00', '#b89400'], ['hopeful', '#12a150', '#1fa85a'], ['worried', '#00707f', '#14808f'], ['sad', '#4a6cf0', '#5b7cf5'], ['sarcastic', '#8b46e8', '#8f52f0'], ['critical', '#ec6fc0', '#e97cc4'], ['angry', '#e02a2a', '#d93636']];
  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), DROPS = 5;
  function dropsOf(seed) {
    let s = Number(BigInt(seed) % 2147483646n) + 1; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    return FEEL.flatMap((_, i) => { const a = (i / FEEL.length + r() * 0.12) * 2 * Math.PI - Math.PI / 2, list = [0.5 + Math.cos(a) * 0.56, 0.5 + Math.sin(a) * 0.56, 1]; for (let k = 1; k < DROPS; k++) { const b = a + (r() - 0.5) * 1.9, d = 0.2 + r() * 0.42; list.push(0.5 + Math.cos(b) * d, 0.5 + Math.sin(b) * d, k < 2 ? 0.5 : 0.1 + r() * 0.14); } return list; });
  }
  // For a longer post: the large drop of a feeling goes to the word that adds most to it, and the next two to the words after that. They are smaller than on a short post, so that the place says something. `part`: how much of the card the places of the wheel use, so that they stay when the card grows. `spots`: for each feeling, up to three places on the card, from 0 to 1.
  const dropsAt = (drops, spots, part = 1) => drops.map((x, k) => { if (k % 3 === 1) x *= part; if (!spots) return x; const i = Math.floor(k / 3 / DROPS), j = Math.floor(k / 3) % DROPS, at = spots[i]?.[j]; return k % 3 > 1 ? j < 3 ? [0.66, 0.44, 0.3][j] : x : at ? at[k % 3] : x; });
  let painter;
  function makePainter() {
    const c = document.createElement('canvas'), g = c.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!g) return null;
    const N = FEEL.length, p = g.createProgram(), part = (type, text) => { const s = g.createShader(type); g.shaderSource(s, `#version 300 es\n${text}`); g.compileShader(s); g.attachShader(p, s); };
    part(g.VERTEX_SHADER, 'void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0, 1); }');
    part(g.FRAGMENT_SHADER, `precision highp float; uniform vec3 d[${N * DROPS}], col[${N}]; uniform float v[${N}], tall, time, soft, cover, dpr; uniform vec2 size; out vec4 o;
float spot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) { float a = 0., w = .5; for (int i = 0; i < 4; i++) { vec2 c = floor(p), f = smoothstep(0., 1., p - c); a += w * mix(mix(spot(c), spot(c + vec2(1, 0)), f.x), mix(spot(c + vec2(0, 1)), spot(c + 1.), f.x), f.y); p = p * 2.03 + 7.; w *= .5; } return a / .9375; }
void main() {
  if (soft > 2.) { // A gradient over the whole card: each feeling shines from its place, and there are no edges.
    vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size; vec3 c = vec3(0); float all = 0., strong = 0.;
    for (int i = 0; i < ${N}; i++) { vec2 z = p - d[i * ${DROPS}].xy; float w = v[i] * exp(-dot(z, z) * 2.2); c += w * col[i]; all += w; strong += v[i]; }
    o = all == 0. ? vec4(0) : vec4(c / all, 1) * cover * min(1., strong * 1.5) * mix(.45, 1., min(1., all / strong)); return; }
  vec2 q = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  if (soft < 1.) { // Paint: for each feeling a large splash and a small one, with waves and long points at the edge, and loose round drops around them. The colors are flat, and the next one lies on top.
    vec3 c = vec3(0); float all = 0.;
    for (int i = 0; i < ${N}; i++) { if (v[i] < .02) continue; for (int k = 0; k < 2; k++) {
      vec3 e = d[i * ${DROPS} + k]; float R = sqrt(size.x * tall * dpr * v[i]) * .5 * e.z, t = e.x * 40. + float(i); vec2 z = q - mix(vec2(.5), e.xy, .88) * size; float l = length(z), g = atan(z.y, z.x);
      float far = R * (1. + .07 * sin(3. * g + t) + .05 * sin(5. * g - 2. * t) + .03 * sin(9. * g + t) + .24 * pow(max(0., sin(7. * g + 3. * t)), 9.) + .16 * pow(max(0., sin(4. * g - t)), 14.)), m = l - far;
      for (int j = 0; j < 9; j++) { float n = float(j) + t, h = spot(vec2(n, 3.)) * 6.283; m = min(m, length(z - vec2(cos(h), sin(h)) * R * (1.2 + .8 * spot(vec2(n, 5.)))) - R * (.035 + .1 * spot(vec2(n, 7.)))); }
      float on = 1. - smoothstep(-.7, .7, m); c = mix(c, col[i], on); all = max(all, on); } }
    o = vec4(c, 1) * all * cover; return; }
  float s = sqrt(size.x * tall * dpr) * .62, a = 0., sum = 0.; vec3 mixed = vec3(0);
  for (int i = 0; i < ${N}; i++) { if (v[i] < .02) continue; float f = 0.; for (int k = 0; k < ${DROPS}; k++) { vec3 e = d[i * ${DROPS} + k]; float n = float(k), m = float(i); vec2 z = q - (e.xy + vec2(sin(time * 1.3 + n * 2. + m) * .012, cos(time + n * 1.7 + m) * .02)) * size; f += s * s * e.z * e.z * v[i] / (dpr * dpr + z.x * z.x + z.y * z.y); }
    sum += f; mixed += f * col[i]; a = max(a, f); }
  if (sum == 0.) { o = vec4(0); return; }
  // Watercolor: uneven edges, more pigment at the edge, and grains of the paper. The colors run into each other.
  vec2 u = q / dpr; float n = cloud(u / 38. + d[0].x * 90.), k = cloud(u / 9.), e = 1. / sqrt(a) - 1. + (n - .5) * .75 + (k - .5) * .16, wet = 1. - smoothstep(-.1, .06, e), edge = smoothstep(-.3, -.03, e) * wet;
  o = vec4(mixed / sum, 1) * min(1., wet * (.5 + .5 * n + .16 * (k - .5)) + edge * .4) * cover; }`);
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
    g.useProgram(p); const at = n => g.getUniformLocation(p, n);
    return (canvas, w, h, dot, values, drops, dark, { soft = 2, cover = dark ? 0.34 : 0.26, time = 0, tall = Math.min(260, h) } = {}) => {
      const W = Math.max(1, Math.round(w * dot)), H = Math.max(1, Math.round(h * dot)); if (c.width < W || c.height < H) { c.width = Math.max(c.width, W); c.height = Math.max(c.height, H); }
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      g.viewport(0, 0, W, H); g.uniform3fv(at('d'), drops); g.uniform3fv(at('col'), FEEL.flatMap(f => rgbOf(f[dark ? 2 : 1]))); g.uniform1fv(at('v'), calmer(values)); g.uniform2f(at('size'), W, H);
      for (const [k, x] of Object.entries({ time, tall, soft, cover, dpr: dot })) g.uniform1f(at(k), x);
      g.drawArrays(g.TRIANGLES, 0, 3); const to = canvas.getContext('2d'); to.clearRect(0, 0, W, H); to.drawImage(c, 0, c.height - H, W, H, 0, 0, W, H);
    };
  }
  const paintInk = (...a) => (painter === undefined ? painter = makePainter() : painter)?.(...a);
  // The parts of a blend from the shares of the net. "Neutral" makes all of them smaller, and "mixed" shows by itself.
  function blendOf(names, shares) { const v = FEEL.map(f => shares[names.indexOf(f[0])] || 0), all = v.reduce((a, b) => a + b, 0) || 1, strong = 1 - (shares[names.indexOf('neutral')] || 0); return v.map(x => x / all * strong); }
  // The feelings that show: at most three. Each has at least half of the strongest one, or 12%. So a post with a weak mix of feelings has color too, in small drops.
  const calmer = v => { const l = [...v].sort((a, b) => b - a), least = Math.max(0.03, l[2], Math.min(0.12, l[0] / 2)); return v.map(x => x >= least ? x : 0); };
  // The radar graph: a smooth line through the parts. The root of a part is its distance, so that small parts show.
  function radarLine(v, mid, far) {
    const n = v.length, p = v.map((x, i) => { const a = i / n * 2 * Math.PI - Math.PI / 2, r = 4 + (far - 4) * Math.sqrt(Math.min(1, x)); return [mid + Math.cos(a) * r, mid + Math.sin(a) * r]; }), t = 0.17, f = x => x.toFixed(1);
    return `${p.map((a, i) => { const z = p[(i + n - 1) % n], b = p[(i + 1) % n], c = p[(i + 2) % n]; return `${i ? '' : `M${f(a[0])} ${f(a[1])}`}C${[a[0] + (b[0] - z[0]) * t, a[1] + (b[1] - z[1]) * t, b[0] - (c[0] - a[0]) * t, b[1] - (c[1] - a[1]) * t, ...b].map(f).join(' ')}`; }).join('')}Z`;
  }
  /*INK END*/
  // The colors on the cards in the view ("Color the cards"): ink or watercolor. Each card has them as a background picture. A canvas in each card would be a layer of its own, and then Chrome needs much longer until the text is sharp after a zoom.
  // The places of the words that add most to each feeling. Short posts keep the places of the wheel.
  function spotsOf(n) {
    const box = textOf(n), votes = n.kind.votes; if (!votes || !box || n.original || box.scrollHeight < 90) return null;
    const text = plainFont(box.textContent).toLowerCase(), all = [], card = n.el.getBoundingClientRect(); if (text.length !== box.textContent.length) return null; let pos = 0; // Other letters have other places.
    for (const w of votes.tokens) { const i = text.indexOf(w, pos); all.push(i < 0 || !/\p{L}|\p{Extended_Pictographic}/u.test(w) ? null : [i, i + w.length]); if (i >= 0) pos = i + w.length; }
    return FEEL.map(([name]) => {
      const at = KINDS.length + FEELINGS.indexOf(name), score = votes.tokens.map(() => 0); for (const x of votes.all) { const mean = x.v.slice(KINDS.length).reduce((a, b) => a + b, 0) / FEELINGS.length; for (const i of x.at) score[i] += (x.v[at] - mean) / x.at.length; }
      return score.map((q, i) => [q, all[i]]).filter(x => x[0] > 0 && x[1]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => { const r = rangeOf(box, ...x[1])?.getBoundingClientRect(); return r && [(r.left + r.width / 2 - card.left) / card.width, (r.top + r.height / 2 - card.top) / card.height]; });
    });
  }
  let inking = 0, inkOn = null, page = null; // `inkOn`: the canvas that draws one card after the other. `page`: a canvas that collects many small pictures.
  // Each card has a small picture, which it always keeps, and a sharp one while it is near (`n.ink`: [small, sharp]). Many small ones share one file, because a file for each card made a long thread slow.
  const inkSoon = () => { inking ||= requestAnimationFrame(inkCards); }, letGo = f => { if (f && !--f.n) URL.revokeObjectURL(f.url); };
  const wear = n => n.el.style.setProperty('--ink', n.ink[1]?.css || n.ink[0]?.css || ''), noInk = (n, from = 0) => { if (n.ink?.length > from) { for (const p of n.ink.splice(from)) letGo(p?.f); wear(n); } };
  // A picture goes on its cards when the browser has decoded it, so that no card is without color for a moment. `list`: the cards, with the place of each in the picture.
  const putInk = (canvas, k, dot, list) => { const size = `${canvas.width / dot}px ${canvas.height / dot}px`; canvas.toBlob(async b => {
    if (!b) return; const f = { url: URL.createObjectURL(b), n: 1 }, i = new Image(); i.src = f.url; await i.decode().catch(() => {});
    for (const [n, p, key, x, y] of list) if (!closed && n.ink[k] === p && p.key === key) { letGo(p.f); p.f = f; f.n++; p.css = `url(${f.url}) ${-x / dot}px ${-y / dot}px / ${size} no-repeat`; wear(n); }
    letGo(f);
  }); };
  const putPage = () => { const c = el('canvas', { width: page.x + 86, height: page.h }); c.getContext('2d').drawImage(page.c, 0, 0); putInk(c, 0, 0.3, page.list); page = null; };
  // It paints only while the view stands still, for a few milliseconds in each frame: first the sharp pictures in the view, then the small ones of all cards, also outside the view.
  function inkCards() {
    inking = 0; const on = tint && kindsOn && !!handNet, end = performance.now() + 5; inkOn ||= el('canvas');
    if (gifs) return;
    // Returns true when the time of this frame is over.
    const paint = (n, out, w, h, k) => {
      const v = on && n.el && n.text.trim() && kindOf(n).blend; if (!v) return noInk(n);
      if (k && out) noInk(n, 1);
      const key = `${h} ${tint} ${bold} ${v[0]} ${v[4]} ${!!n.original} ${pageDark}`; if (k && (out || camera.s < 0.35) || n.ink?.[k]?.key === key) return; if (performance.now() > end) { inkSoon(); return true; }
      const base = n.base = Math.min(n.base || h, h), dot = k || 0.3, p = (n.ink ||= [])[k] ||= {}; p.key = key; // The color keeps its place and size when the card grows, for example when a quote opens.
      paintInk(inkOn, w, h, dot, v, dropsAt(n.drops ||= dropsOf(n.id || 1), spotsOf(n), base / h), pageDark, { tall: Math.min(260, base), soft: { ink: 0, water: 2, blend: 3 }[tint], cover: bold / 100 });
      if (k) return putInk(inkOn, 1, 1, [[n, p, key, 0, 0]]);
      const H = inkOn.height + 2; if (page?.y + H > page?.c.height) { page.x += 86; page.y = 0; if (page.x > 930 || H > page.c.height) putPage(); }
      page ||= { c: el('canvas', { width: 1024, height: Math.max(1024, H) }), list: [], x: 0, y: 0, h: 0 };
      page.c.getContext('2d').drawImage(inkOn, page.x, page.y); page.list.push([n, p, key, page.x, page.y]); page.h = Math.max(page.h, page.y += H);
    };
    for (const k of [1, 0]) for (const n of shown) if ((isPost(n) && paint(n, n.out, W, n.h, k)) || (n.qv && paint(n.qv, n.out, W - 22, n.out && n.qv.tall || (n.qv.tall = n.qv.el.offsetHeight), k))) return;
    if (page) putPage();
  }
  function openColors(button) {
    if (shutMenu(button)) return;
    const save = () => { stored('tint', tint || 'off'); stored('bold', bold); paintKinds(); };
    const looks = [[false, 'None'], ['ink', 'Splotches'], ['water', 'Watercolor'], ['blend', 'Gradient']].map(([x, name]) => el('button', { 'aria-pressed': tint === x, onclick: e => { tint = x; for (const b of e.target.parentNode.children) b.setAttribute('aria-pressed', b === e.target); slide.disabled = !x; save(); } }, name));
    const slide = el('input', { type: 'range', min: 8, max: 80, value: bold, disabled: !tint, 'aria-label': 'Boldness', oninput: () => { bold = +slide.value; save(); } });
    menu = el('div', { className: 'menu colors', role: 'dialog', 'aria-label': 'Color the cards' }, el('div', { className: 'seg', role: 'group' }, ...looks), el('label', {}, 'Boldness', slide)); menu.from = button; pane.append(menu);
    const p = pane.getBoundingClientRect(), b = button.getBoundingClientRect(); menu.style.right = `${p.right - b.right}px`; menu.style.top = `${b.bottom - p.top + 5}px`;
  }
  function radar(v) {
    const svg = document.createElementNS(SVG, 'svg'), add = (tag, o, text) => { const e = document.createElementNS(SVG, tag); for (const k in o) e.setAttribute(k, o[k]); if (text) e.textContent = text; svg.append(e); }, fill = el('div'), line = radarLine(v, 80, 74), hue = i => FEEL[i % 8][pageDark ? 2 : 1];
    for (const x of [0.1, 0.4, 1]) add('circle', { cx: 145, cy: 98, r: 4 + 70 * Math.sqrt(x), class: 'ring' });
    FEEL.forEach(([name], i) => { const a = i / 8 * 2 * Math.PI - Math.PI / 2, x = Math.cos(a), y = Math.sin(a); add('path', { d: `M145 98L${145 + x * 74} ${98 + y * 74}`, class: 'ring' }); add('circle', { cx: 145 + x * 74, cy: 98 + y * 74, r: 3.5, fill: hue(i) }); add('text', { x: 145 + x * 84, y: 102 + y * 85, 'text-anchor': Math.abs(x) < 0.1 ? 'middle' : x > 0 ? 'start' : 'end' }, name[0].toUpperCase() + name.slice(1)); });
    add('path', { d: line, class: 'rim', transform: 'translate(65 18)' }); fill.style.background = `conic-gradient(in oklab, ${[...FEEL.keys(), 8].map(i => `${hue(i)} ${i * 12.5}%`).join()})`; fill.style.clipPath = `path('${line}')`; svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', FEEL.map(([name], i) => `${name} ${Math.round(v[i] * 100)}%`).join(', '));
    return el('div', { className: 'radar' }, fill, svg);
  }

  // ---------- Elements ----------
  // X's security policy can block markup strings, so the code makes each element directly.
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'style' ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.filter(k => k != null && k !== false));
    return e;
  }
  const focusOn = e => e?.focus({ preventScroll: true }), toGraph = () => focusOn(pane); // Without a scroll of X's page.
  const away = (href, props, ...kids) => el('a', { href, target: '_blank', rel: 'noopener', ...props }, ...kids);
  const SVG = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attributes, ...kids) => { const e = document.createElementNS(SVG, tag); for (const k in attributes) e.setAttribute(k, attributes[k]); e.append(...kids); return e; };
  const ICONS = { // Lucide, https://lucide.dev (ISC license)
    x: ['M18 6 6 18', 'm6 6 12 12'], check: ['M20 6 9 17l-5-5'], plus: ['M5 12h14', 'M12 5v14'], minus: ['M5 12h14'],
    search: ['m21 21-4.34-4.34', 'M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0'],
    reply: ['M20 18v-2a4 4 0 0 0-4-4H4', 'm9 17-5-5 5-5'],
    heart: ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'],
    comment: ['M7.9 20A9 9 0 1 0 4 16.1L2 22Z'],
    repost: ['m2 9 3-3 3 3', 'M13 18H7a2 2 0 0 1-2-2V6', 'm22 15-3 3-3-3', 'M11 6h6a2 2 0 0 1 2 2v10'],
    type: ['M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2', 'M9 20h6', 'M12 4v16'],
    bookmark: ['m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'],
    wait: ['M21 12a9 9 0 1 1-6.219-8.56'],
    chat: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
    below: ['M12 3v18', 'm19 14-7 7-7-7'],
    share: ['M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8', 'm16 6-4-4-4 4', 'M12 2v13'],
    quote: ['M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z', 'M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z'],
    play: ['m6 3 14 9-14 9V3z'], pause: ['M8 4v16', 'M16 4v16'], left: ['m15 18-6-6 6-6'], right: ['m9 18 6-6-6-6'],
    open: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
    bulb: ['M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5', 'M9 18h6', 'M10 22h4'],
    help: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', 'M12 17h.01'],
    claim: ['m3 11 18-5v12L3 14v-3z', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'],
    hand: ['M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2', 'M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2', 'M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8', 'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'],
    dashed: ['M10.1 2.182a10 10 0 0 1 3.8 0', 'M13.9 21.818a10 10 0 0 1-3.8 0', 'M17.609 3.721a10 10 0 0 1 2.69 2.7', 'M2.182 13.9a10 10 0 0 1 0-3.8', 'M20.279 17.609a10 10 0 0 1-2.7 2.69', 'M21.818 10.1a10 10 0 0 1 0 3.8', 'M3.721 6.391a10 10 0 0 1 2.7-2.69', 'M6.391 20.279a10 10 0 0 1-2.69-2.7'],
    info: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'M12 16v-4', 'M12 8h.01'], up: ['M7 10v12', 'M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z'],
    down: ['M17 14V2', 'M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z'],
    shake: ['m11 17 2 2a1 1 0 1 0 3-3', 'm14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4', 'm21 3 1 11h-2', 'M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3', 'M3 4h8'],
    book: ['M12 7v14', 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z'],
    link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
    scale: ['m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z', 'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z', 'M7 21h10', 'M12 3v18', 'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2'],
    laugh: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'M18 13a6 6 0 0 1-6 5 6 6 0 0 1-6-5h12Z', 'M9 9h.01', 'M15 9h.01'],
    sliders: ['M21 4L14 4M10 4L3 4M21 12L12 12M8 12L3 12M21 20L16 20M12 20L3 20M14 2L14 6M8 10L8 14M16 18L16 22'],
    user: ['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8'],
    copy: ['M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2', 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'],
    shapes: ['M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z', 'M4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1', 'M17.5 14a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7'],
    image: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2', 'M9 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4', 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'],
    fit: ['M3 7V5a2 2 0 0 1 2-2h2', 'M17 3h2a2 2 0 0 1 2 2v2', 'M21 17v2a2 2 0 0 1-2 2h-2', 'M7 21H5a2 2 0 0 1-2-2v-2', 'M8 8h8a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1'], reload: ['M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8', 'M21 3v5h-5'], stop: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2'],
  };
  const icon = (name, more = '') => svgEl('svg', { viewBox: '0 0 24 24', class: `icon ${more}`.trim(), 'aria-hidden': 'true' }, ...ICONS[name].map(d => svgEl('path', { d })));

  // The light: a dot with a cloud around it, like a small ghost. It goes around the card in two pushes for each lap, and rests at two corners.
  // The cloud is a stack of round lines from wide to thin. At rest they all lie around the dot. In motion each line reaches back, the thin ones the farthest, so the tail has a
  // sharp tip. The light always goes on to a corner: a post with many pages of replies loads in several steps, and a new light for each step would jump.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LAP = 3200, LINES = 26, moves = {}, ending = new Map();
  // The movement of each line, for cards of about the same size. `around` is the length of the border in pixels.
  function lightMoves(around) {
    const size = Math.max(1, Math.round(around / 200)) * 200; if (moves[size]) return moves[size];
    const F = 128, ease = x => { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (1.8 * m * (1 - m) ** 2 + 1.2 * m * m * (1 - m) + m ** 3 < x) a = m; else b = m; } return 3 * a * a * (1 - a) + a ** 3; };
    const at = t => { const h = t * 2, n = Math.floor(h); return (n + ease(h - n)) * 50; }, place = [], speed = []; // Places are in percent of the border.
    for (let f = 0; f <= F; f++) { place.push(at(f / F)); speed.push(place[f] - at(f / F - 200 / LAP)); }
    const top = Math.max(...speed), tail = Math.min(15, 15000 / size);
    return moves[size] = Array.from({ length: LINES + 1 }, (_, i) => { const k = i / LINES, dot = i === LINES; return place.map((p, f) => {
      const v = speed[f] / top, w = dot ? 8 : Math.max(0.6, 17 * k ** 1.5 * (1 + 0.07 * Math.sin(2 * Math.PI * (5 * f / F + k * 1.3)))), len = dot ? 0.05 : Math.max(0.05, tail * v * (1 - k)), back = dot ? 0 : Math.max(0, w - 8) / 2 / size * 100 * v;
      return { strokeDasharray: `${len}px ${100 - len}px`, strokeDashoffset: `${len - p + back}px`, strokeWidth: `${w}px` };
    }); });
  }
  // The light runs along the line from the post above to a post whose replies start to load. Returns how long it needs, and at which part of a lap it meets the card.
  let trip = null; // { p, n, path lines }: drawEdges() moves the lines when the cards move.
  function travel(n) {
    const p = nodes.get(n.parent), w = n.el.offsetWidth, h = n.el.offsetHeight; if (calm || !p?.el || p.off || n.off || n.id === rootId || camera.s < 0.22) return [0, 0];
    trip?.end();
    const d = edge(p, n), lines = Array.from({ length: 12 }, () => svgEl('path', { d })), g = svgEl('g', { class: 'comet' }, ...lines); edges.append(g);
    const long = lines[0].getTotalLength(), ms = Math.max(320, Math.min(750, long * 1.4)), tail = Math.min(170, long * 0.7);
    lines.forEach((q, i) => { const k = i / 11, dot = i === 11, len = dot ? 0.1 : tail * (1 - k); q.style.strokeWidth = `${dot ? 8 : Math.max(0.8, 16 * k ** 1.5)}px`; if (dot) q.classList.add('hot'); q.animate({ strokeDasharray: [`0.1px ${long * 3}px`, `${len}px ${long * 3}px`, `${len}px ${long * 3}px`], strokeDashoffset: ['0px', `${len - long / 2}px`, `${len - long}px`] }, { duration: ms, easing: 'cubic-bezier(.5, 0, .8, .9)', fill: 'forwards' }); });
    const t = trip = { p, n, lines, end: () => { clearTimeout(t.timer); for (const q of lines) { for (const a of q.getAnimations()) a.cancel(); } g.remove(); if (trip === t) trip = null; } };
    t.timer = setTimeout(t.end, ms);
    // The line meets the middle of the upper edge, or of the lower edge for a post above its parent.
    const all = 2 * (w + h), at = (n.y < p.y ? w + h + w / 2 : w / 2) / all * 100, places = lightMoves(all).at(-1), f = places.findIndex(x => 0.05 - parseFloat(x.strokeDashoffset) >= at);
    return [ms, Math.max(0, f) / places.length];
  }
  function showBusy(n, on) {
    if (!n?.el) return;
    const old = n.el.querySelector(':scope > .flare'); n.el.classList.toggle('busy', on);
    if (old) {
      clearTimeout(old.end); ending.delete(old); if (on) return;
      // It ends at the next corner where it rests. Near that corner, the next page can still come: then it goes on to the other one. At most three lights are on their last way.
      // Without `cancel`, the browser keeps the animations of a removed light running.
      const way = LAP / 2, rest = way - (performance.now() - old.from) % way, end = () => { clearTimeout(old.end); ending.delete(old); for (const a of old.getAnimations({ subtree: true })) a.cancel(); old.remove(); }; old.end = setTimeout(end, rest < 700 ? rest + way : rest);
      ending.set(old, end); if (ending.size > 3) ending.values().next().value(); return;
    }
    if (!on) return;
    let wait = 0, from = 0; // The light first comes along the line, and then goes on around the card from that place.
    [wait, from] = travel(n);
    const s = svgEl('svg', { class: 'flare', 'aria-hidden': 'true' });
    lightMoves(2 * (n.el.offsetWidth + n.el.offsetHeight)).forEach(m => { const q = svgEl('rect', { width: '100%', height: '100%', rx: 4, pathLength: 100 }); s.append(q); q.animate(m, { duration: LAP, iterations: Infinity, iterationStart: from, delay: wait }); });
    if (wait) s.animate({ opacity: [0, 0] }, wait);
    s.from = performance.now() + wait - from * LAP; n.el.append(s);
  }

  const CSS = `
:host { all: initial; position: fixed; inset: 0; z-index: 2147483647; }
* { box-sizing: border-box; }
.back { color-scheme: light; --go: #1a66b3; --bg: #f4f4f5; --card: #fff; --text: #18181b; --dim: #62626b; --line: #d4d4d8; --edge: #a1a1aa; --accent: #4db2ff; --link: #1a66b3; --mark: #fff1b8; --like: #d01865; --repost: #0b7a4b;
  --new: #2f7d5b; --flare: var(--accent); --hot: #fff; --warm: #a86200; --amused: #857000; --critical: #b83a8c; --angry: #c42f2f; --sarcastic: #8543cf; --worried: #00707f; --sad: #3f62b8; --hopeful: #1b7f47;
  position: absolute; inset: 0; background: rgb(0 0 0 / .45); font: 13px/1.42 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: var(--text); }
.back.dark { color-scheme: dark; --bg: #17181c; --card: #24262b; --text: #ececf0; --dim: #a5a7b0; --line: #3d4048; --edge: #656975; --accent: #4aa3ef; --link: var(--accent); --mark: #57490f; --like: #ff5c9e; --repost: #35c287;
  --new: #68b692; --warm: #f0ae48; --amused: #e0d055; --critical: #f08ac8; --angry: #ff6b6b; --sarcastic: #bb95ff; --worried: #55c3d1; --sad: #86a8ff; --hopeful: #5acb8c; }
.pane { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--bg); overflow: hidden; outline: none; }
.bar [data-tip] { position: relative; }
.bar [data-tip]:hover::after { content: attr(data-tip); position: absolute; left: 0; top: calc(100% + 6px); z-index: 6; padding: 1px 6px; border-radius: 4px; white-space: nowrap; font-size: 12px; line-height: 1.42; color: var(--card); background: var(--text); pointer-events: none; }
.bar { position: relative; z-index: 6; display: flex; align-items: center; gap: 6px; padding: 8px 10px; background: var(--card); border-bottom: 1px solid var(--line); }
.find { position: relative; } .hits { position: absolute; right: 28px; top: 5px; color: var(--dim); font-size: 12px; pointer-events: none; font-variant-numeric: tabular-nums; } .find input { padding-right: 28px; } .find:has(.hits:not([hidden])) input { padding-right: 94px; } input::-webkit-search-cancel-button { display: none; }
.find button { position: absolute; right: 3px; top: 3px; height: 22px; padding: 0 4px; border-color: transparent; background: none; color: var(--dim); } .find button:hover { color: var(--text); }
.side { display: flex; gap: 6px; } .bar .side [data-tip]:hover::after { left: auto; right: 0; }
.bar .count { margin-left: auto; min-width: 0; display: flex; } .bar .count[data-tip]:hover::after { left: auto; right: 0; width: 270px; padding: 4px 8px; white-space: normal; }
.status { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dim); font-variant-numeric: tabular-nums; }
.news { position: absolute; left: 16px; bottom: 16px; z-index: 4; width: 320px; max-width: calc(100% - 32px); padding: 10px 12px; background: var(--card); border: 1px solid var(--accent); border-radius: 4px; box-shadow: 0 6px 24px rgb(0 0 0 / .3); overflow-wrap: anywhere; }
.made { position: absolute; right: 8px; bottom: 5px; font-size: 11px; color: var(--dim); opacity: .6; pointer-events: none; }
.news b { display: block; margin: 0 26px 3px 0; } .news .row { display: flex; flex-direction: row-reverse; gap: 6px; margin-top: 8px; }
.news .pic { display: block; width: 100%; height: auto; margin: 6px 0; padding: 0; border: none; } .news .pic img { display: block; width: 100%; max-height: 220px; object-fit: cover; border-radius: 4px; }
.news .go, .why .go { display: inline-flex; align-items: center; height: 28px; padding: 0 10px; border-radius: 4px; background: var(--go); color: #fff; font-weight: 600; } .news .go:hover { background: color-mix(in srgb, var(--go) 85%, #000); text-decoration: none; }
.news .drop { position: absolute; right: 5px; top: 6px; height: 24px; padding: 0 5px; border-color: transparent; }
@media (prefers-reduced-motion: no-preference) { .news { animation: rise .25s ease-out; } @keyframes rise { from { opacity: 0; transform: translateY(12px); } } }
button, input { font: inherit; color: inherit; background: var(--card); border: 1px solid var(--line); border-radius: 4px; height: 28px; }
button { display: inline-flex; align-items: center; gap: 5px; padding: 0 8px; cursor: pointer; white-space: nowrap; }
button:hover, .legend button:hover { background: color-mix(in srgb, var(--card) 88%, rgb(127,127,127)); }
button:focus-visible, input:focus-visible, a:focus-visible { outline: 2px solid var(--link); outline-offset: 1px; }
input { width: 200px; padding: 0 8px; }
input::placeholder { color: var(--dim); opacity: 1; }
[hidden] { display: none !important; }
.icon { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.view { background: var(--bg); user-select: none; -webkit-user-select: none; position: relative; flex: 1; overflow: hidden; cursor: grab; touch-action: none; }
.view.space, .view.space * { cursor: grab !important; }
.view.drag, .view.drag * { cursor: grabbing !important; }
.view.boxing, .view.boxing * { cursor: crosshair !important; }
.marquee { position: absolute; z-index: 2; border: 1px solid var(--accent); background: color-mix(in srgb, transparent 86%, var(--accent)); pointer-events: none; }
.world { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.edges { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: visible; fill: none; stroke: var(--edge); stroke-width: 1.5; }
.edges path { vector-effect: non-scaling-stroke; }
.edges .quotes { opacity: .5; }
.edges .faded { opacity: .22; }
.edges .path { stroke: var(--accent); stroke-width: 3; }
.card { position: absolute; left: 0; top: 0; width: 280px; padding: 8px 10px 6px; background: var(--card); border: 1px solid var(--line); border-radius: 4px; overflow-wrap: anywhere; }
@media (prefers-reduced-motion: no-preference) { .card.new { animation: in .3s ease-out; } @keyframes in { from { opacity: 0; } } }
.card.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.world.tint:not(.marks) .card:not(.hit) { background: var(--ink, none) border-box; background-color: var(--card); } .world.tint:not(.marks) .card:not(.on, .picked, .fresh, .draft, .gone) { border-color: rgb(0 0 0 / .13); } /* On color, the date and the icons are dark (or light), so that they stay clear. */ .world.tint:not(.marks) .card { --dim: color-mix(in srgb, var(--text) 86%, transparent); } .world.tint:not(.marks) .card button.does { color: var(--text); }
.dark .world.tint:not(.marks) .card:not(.on, .picked, .fresh, .draft, .gone) { border-color: rgb(255 255 255 / .17); }
.world.only .card:not(.match, .draft, .on, .picked) { opacity: .22; }
button.does, button.does:hover { position: relative; top: -1px; display: flex; flex: none; height: 16px; padding: 0; border: none; background: none; color: var(--dim); }
.menu.why { bottom: auto; z-index: 5; width: 316px; padding: 10px 12px; gap: 4px; overflow-wrap: anywhere; }
.why p { margin: 6px 0 2px; color: var(--dim); } .why .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 4px; }
.menu.why .chips button { height: 24px; padding: 0 6px; font-size: 12px; border: 1px solid var(--line); } .menu.why .chips .on { border-color: var(--accent); background: color-mix(in srgb, var(--card) 80%, var(--accent)); }
.why .row { display: flex; justify-content: flex-end; gap: 6px; } .menu.why .row button { border: 1px solid var(--line); }
.card.tone button.does { color: var(--tone); }
.does .icon { width: 16px; height: 16px; } .card button.none { color: var(--dim); opacity: .6; } .card button.none:hover { opacity: 1; }
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 4px; min-height: 35px; padding: 4px 8px; background: var(--card); border-bottom: 1px solid var(--line); }
.legend button { height: 26px; padding: 0 7px; border-color: transparent; background: none; font-variant-numeric: tabular-nums; }
.legend button.on, .bar button.on, .bar button.go { border-color: var(--accent); background: color-mix(in srgb, var(--card) 86%, var(--accent)); }
.legend b { font-weight: 400; color: var(--dim); }
.legend .gap { width: 14px; }
.legend .paint { margin-left: auto; }
.ppl .no { visibility: hidden; } .ppl i { margin-left: auto; padding-left: 14px; font-style: normal; color: var(--dim); }
.swatch { width: 12px; height: 12px; border-radius: 3px; background: var(--tone); }
.card.fresh, .bar .fresh { border-color: var(--new); } .bar .fresh, .card.fresh::after { color: var(--new); font-weight: 600; } .card.fresh { box-shadow: 0 0 0 1px var(--new); } .card.fresh::after { content: 'New'; position: absolute; left: -2px; bottom: calc(100% + 3px); padding: 0 4px; border-radius: 4px; background: var(--bg); font-size: 12px; line-height: 16px; }
.card.by { background: color-mix(in oklab, var(--card) 84%, var(--who)); border-color: color-mix(in oklab, var(--card) 35%, var(--who)); }
.card.hit { background: var(--mark); }
.card.picked { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
.card.picked::before { content: ""; position: absolute; left: -10px; top: -10px; z-index: 1; width: 20px; height: 20px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 2px var(--bg); pointer-events: none; }
.card .check { position: absolute; left: -6px; top: -6px; z-index: 2; width: 12px; height: 12px; stroke: var(--card); stroke-width: 3.5; pointer-events: none; }
.card:not(.picked) .check { display: none; }
.card.gone { color: var(--dim); border-style: dashed; padding-bottom: 8px; }
.who { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; }
.who img { width: 20px; height: 20px; border-radius: 50%; flex: none; }
.tag { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 5px; border-radius: 4px; font-weight: 600; color: #fff; background: #5d5d66; }
.time { margin-left: auto; flex: none; color: var(--dim); font-size: 12px; }
.text { white-space: pre-wrap; }
.view:not(.far) .card > .text { user-select: text; -webkit-user-select: text; cursor: text; }
textarea { user-select: text; -webkit-user-select: text; }
.text::selection, .text ::selection { background: color-mix(in srgb, transparent 65%, var(--accent)); }
::highlight(tweet-graph-note), ::highlight(tweet-graph-quote) { background-color: rgb(255 196 0 / .38); }
::highlight(tweet-graph-note-open) { background-color: rgb(255 170 0 / .62); }
.jot { position: absolute; z-index: 4; width: 268px; padding: 6px 8px 5px; background: var(--card); border: 1px solid var(--line); border-left: 3px solid #f0b400; border-radius: 0 8px 8px 0; box-shadow: 0 4px 16px rgb(0 0 0 / .25); font-size: 14px; }
.jot textarea { display: block; width: calc(100% - 44px); height: 24px; max-height: 220px; padding: 2px 4px; font: inherit; line-height: 20px; color: inherit; background: none; border: none; outline: none; resize: none; }
.jot textarea:focus-visible { outline: none; }
.jot textarea::placeholder { color: var(--dim); opacity: 1; }
.jot .tools { position: absolute; right: 6px; top: 7px; display: flex; gap: 1px; }
.jot .tools button { height: 22px; min-width: 21px; padding: 0 3px; justify-content: center; color: var(--dim); border-color: transparent; background: none; }
.jot .tools button:hover { color: var(--text); background: rgb(127 127 127 / .15); } .jot .tools .sure, .jot .tools .sure:hover { color: #fff; background: #b3261e; }
.jot .faces { display: flex; flex-wrap: wrap; margin: 4px -4px 0 0; }
.jot .faces button { flex: 0 0 11.11%; height: 28px; padding: 0; justify-content: center; font-size: 19px; line-height: 1; border: none; border-radius: 6px; background: none; }
.jot .faces button:hover { background: rgb(127 127 127 / .15); } .jot .faces .on { background: rgb(240 180 0 / .2); box-shadow: inset 0 0 0 1.5px #d99a00; } .jot .faces .more { color: var(--dim); }
.jot .faces + .faces { max-height: 140px; overflow-y: auto; border-top: 1px solid var(--line); padding-top: 4px; }
.jot .pics div { height: 56px; max-width: 72px; } .jot p { margin: 5px 4px 0; color: var(--dim); font-size: 12px; }
a { color: var(--link); text-decoration: none; } a:hover { text-decoration: underline; }
.media { display: flex; gap: 4px; margin-top: 6px; }
.media a, .media button { flex: 1; min-width: 0; height: 110px; padding: 0; border: none; position: relative; }
.media.big { flex-direction: column; }
.media.big a, .media.big button { flex: none; width: 100%; height: auto; }
.media video { display: block; width: 100%; border-radius: 4px; background: #000; }
.media .gif { cursor: pointer; }
.media span .icon { width: 11px; height: 11px; fill: currentColor; }
.preview { position: absolute; inset: 0; z-index: 9; display: flex; align-items: center; justify-content: center; padding: 24px 60px; background: rgb(12 12 14 / .92); cursor: zoom-out; }
.preview img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 4px; cursor: default; }
.preview button { position: absolute; width: 36px; height: 36px; padding: 0; justify-content: center; color: #fff; background: rgb(60 60 66 / .9); border-color: transparent; }
.preview button:hover { background: rgb(90 90 98); }
.preview .x { right: 12px; top: 12px; } .preview .left { left: 12px; top: calc(50% - 18px); } .preview .right { right: 12px; top: calc(50% - 18px); }
.preview .where { position: absolute; bottom: 8px; color: #ddd; font-size: 12px; }
.media img, .pics img { width: 100%; height: 100%; object-fit: cover; border-radius: 4px; display: block; }
.media span { display: inline-flex; align-items: center; gap: 4px; position: absolute; left: 4px; bottom: 4px; padding: 0 5px; border-radius: 4px; color: #fff; background: rgb(0 0 0 / .7); font-size: 12px; }
.quote { margin-top: 6px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 4px; --ink: none; } .quote button.does { color: var(--tone); } .world.tint:not(.marks) .quote { background: var(--ink) border-box; background-color: var(--card); }
.from { margin-bottom: 2px; color: var(--dim); font-size: 12px; } .from button { height: auto; padding: 0; border: none; background: none; color: var(--link); }
.preview-link { display: block; margin-top: 6px; padding-bottom: 5px; overflow: hidden; color: var(--text); background: var(--card); border: 1px solid var(--line); border-radius: 4px; } .preview-link:hover { text-decoration: none; border-color: var(--edge); } .preview-link img { display: block; width: 100%; height: 120px; object-fit: cover; } .preview-link span { display: block; padding: 5px 8px 0; font-size: 12px; color: var(--dim); } .preview-link b { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; margin: 0 8px; font-weight: 600; }
.quote .who { margin-bottom: 3px; font-size: 12px; }
.quote .who img { width: 16px; height: 16px; }
.said { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; white-space: pre-wrap; } .quote.open .said { -webkit-line-clamp: none; }
.quote.long { cursor: pointer; } .quote.long:hover { border-color: var(--edge); }
.who .name { position: relative; display: flex; min-width: 0; height: auto; padding: 0; gap: 6px; border: none; background: none; text-align: left; }
.tip { position: absolute; z-index: 8; padding: 1px 6px; border-radius: 4px; white-space: nowrap; font-size: 12px; color: var(--card); background: var(--text); pointer-events: none; }
/* A small light runs around the border of a post while its replies load. */
.card:has(> .flare):not(.on) { border-color: color-mix(in srgb, var(--line) 55%, var(--flare)); }
.flare { position: absolute; left: -1px; top: -1px; width: calc(100% + 2px); height: calc(100% + 2px); overflow: visible; pointer-events: none; fill: none; }
.flare rect { opacity: .2; stroke-dasharray: 0 100; } .flare rect:last-child { opacity: 1; stroke: var(--hot); }
.tiny .flare, .tiny .comet { display: none; }
.flare, .comet { stroke: var(--flare); stroke-linecap: round; filter: drop-shadow(0 0 5px var(--flare)); } .edges .comet path { vector-effect: none; } .comet .hot { stroke: var(--hot); }
@media (prefers-reduced-motion: reduce) { .flare { display: none; } }
.foot { display: flex; align-items: center; justify-content: space-between; margin: 5px -5px 0; color: var(--dim); font-size: 12px; }
.foot .icon { width: 15px; height: 15px; }
.foot button { margin: 0; height: 26px; padding: 0 5px; gap: 4px; color: inherit; border-color: transparent; background: none; font-variant-numeric: tabular-nums; }
.foot.full button { padding: 0 1px; gap: 3px; }
.foot button:hover { color: var(--link); background: color-mix(in srgb, var(--card) 88%, var(--accent)); }
.foot .heart:hover, .foot .heart.done { color: var(--like); } .foot .repost:hover, .foot .repost.done { color: var(--repost); } .foot .bookmark.done { color: var(--link); }
.foot .heart.done .icon, .foot .bookmark.done .icon { fill: currentColor; }
.foot button > span:empty { display: none; }
.tiny .foot, .tiny .time, .tiny .does { visibility: hidden; } .tiny .card, .tiny .card * { border-radius: 0; } /* Round corners and icons need most of the time of a frame, and are too small to see here. */
.foot button:disabled { opacity: .5; cursor: default; }
.told { position: absolute; right: 8px; bottom: 38px; z-index: 3; padding: 3px 8px; border-radius: 4px; color: var(--card); background: var(--text); font-size: 12px; pointer-events: none; }
.menu { position: absolute; bottom: 38px; z-index: 3; display: flex; flex-direction: column; padding: 3px; background: var(--card); border: 1px solid var(--line); border-radius: 4px; box-shadow: 0 4px 16px rgb(0 0 0 / .2); }
.menu button { border: none; justify-content: flex-start; }
.menu button:focus-visible { outline-offset: -2px; }
.menu.all { bottom: auto; z-index: 4; }
.menu.filters { width: 288px; padding: 10px 12px; gap: 6px; } .filters .head { display: flex; justify-content: space-between; } .filters .head b { font-weight: 400; color: var(--dim); font-variant-numeric: tabular-nums; }
.filters label { white-space: nowrap; display: flex; align-items: center; gap: 7px; margin-top: 4px; cursor: pointer; } .filters label input { appearance: none; position: relative; flex: none; width: 28px; height: 16px; margin: 0; padding: 0; border: none; border-radius: 8px; background: var(--edge); cursor: pointer; transition: background .12s; } .filters label input::before { content: ''; position: absolute; left: 2px; top: 2px; width: 12px; height: 12px; border-radius: 50%; background: #fff; transition: transform .12s; } .filters label input:checked { background: var(--accent); } .filters label input:checked::before { transform: translateX(12px); } .filters label i { margin-left: auto; font-style: normal; color: var(--dim); font-size: 12px; }
.range { padding: 0 7px; touch-action: none; cursor: pointer; user-select: none; -webkit-user-select: none; } .bars { display: flex; align-items: flex-end; gap: 1px; height: 40px; margin-bottom: -4px; } .bars i { flex: 1; border-radius: 1px 1px 0 0; background: var(--edge); opacity: .45; } .bars .in { background: var(--accent); opacity: .85; } .bars { position: relative; } .bars .late { background: linear-gradient(var(--new) var(--part), var(--edge) var(--part)); } .bars .late.in { background: linear-gradient(var(--new) var(--part), var(--accent) var(--part)); } .visit { position: absolute; top: 0; bottom: 4px; padding: 0 5px; border-left: 1px solid var(--new); color: var(--new); font-size: 11px; line-height: 12px; white-space: nowrap; } .visit.before { transform: translateX(-100%); border-left: 0; border-right: 1px solid var(--new); }
.filters .range + .head { margin-top: 4px; }
.track { position: relative; height: 24px; } .track::before { content: ''; position: absolute; left: 0; right: 0; top: 10px; height: 4px; border-radius: 2px; background: var(--line); }
.track i { position: absolute; top: 6px; width: 1px; height: 12px; margin-left: -.5px; background: var(--dim); opacity: .6; } .fill { position: absolute; top: 10px; height: 4px; border-radius: 2px; background: var(--accent); cursor: grab; }
.knob { position: absolute; top: 5px; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; background: var(--accent); border: 2px solid var(--card); box-shadow: 0 0 0 1px var(--accent); }
.knob:focus, .fill:focus { outline: none; } .knob:focus { box-shadow: 0 0 0 1px var(--accent), 0 0 0 4px color-mix(in srgb, var(--accent) 45%, transparent); } .fill:focus { box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 45%, transparent); }
.ticks { position: relative; height: 15px; font-size: 11px; line-height: 15px; color: var(--dim); font-variant-numeric: tabular-nums; } .ticks span { position: absolute; transform: translateX(-50%); }
.menu.fonts { bottom: auto; z-index: 7; } .fonts button { justify-content: space-between; gap: 18px; font-size: 14px; } .fonts i { font-style: normal; font-size: 12px; color: var(--dim); } .fonts code { font-family: ui-monospace, Menlo, monospace; }
.write { position: relative; min-height: 62px; padding: 6px 8px; white-space: pre-wrap; overflow-wrap: anywhere; background: var(--bg); border: 1px solid var(--line); border-radius: 4px; cursor: text; user-select: text; -webkit-user-select: text; } .write:focus { outline: 2px solid var(--link); } .write.empty::before { content: attr(data-hint); position: absolute; color: var(--dim); pointer-events: none; }
.sign { font-style: normal; font-weight: 400; color: var(--dim); text-decoration: none; display: inline-block; } .md:not(.open) > .sign { display: none; } .bold { font-weight: 700; } .italic { font-style: italic; } .underline { text-decoration: underline; } .strikethrough { text-decoration: line-through; } .underline .strikethrough, .strikethrough .underline { text-decoration: underline line-through; } .typewriter { font-family: ui-monospace, Menlo, monospace; font-size: 12px; }
.menu.colors { bottom: auto; z-index: 7; padding: 10px 12px; gap: 10px; } .colors label { display: flex; align-items: center; justify-content: space-between; gap: 12px; } .colors input { width: 150px; height: 18px; padding: 0; accent-color: var(--link); }
.seg { display: flex; gap: 1px; padding: 1px; background: var(--line); border-radius: 4px; overflow: hidden; } .menu .seg button { position: relative; flex: 1; justify-content: center; border-radius: 0; } .menu .seg button:first-child { border-radius: 3px 0 0 3px; } .menu .seg button:last-child { border-radius: 0 3px 3px 0; } .menu .seg [aria-pressed=true] { z-index: 1; color: #fff; background: var(--go); box-shadow: 0 0 0 1px var(--go); }
.stack { position: absolute; left: 0; right: 0; top: calc(100% + 1px); height: 0; } .on > .stack { top: calc(100% + 2px); } .picked > .stack { top: calc(100% + 3px); } .stack i { position: absolute; height: 6px; background: var(--card); border: 1px solid var(--line); border-top: none; border-radius: 0 0 4px 4px; } .stack button { position: absolute; left: 50%; transform: translateX(-50%); height: 20px; padding: 0 6px; font-size: 12px; font-weight: 600; color: var(--dim); } .who { cursor: default; }
.radar { position: relative; width: 290px; height: 196px; } .radar svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; } .radar div { position: absolute; left: 65px; top: 18px; width: 160px; height: 160px; } .radar text { font-size: 12px; fill: var(--text); } .radar .ring { fill: none; stroke: var(--line); } .radar .rim { fill: none; stroke: var(--text); stroke-opacity: .55; stroke-width: 1.5; }
.menu.out { right: 6px; } .wait .icon { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(1turn); } } .menu.copy { z-index: 7; }
.box { margin-top: 0; cursor: default; }
textarea:focus-visible { outline: 2px solid var(--link); outline-offset: 0; }
.box .note { margin-top: 6px; } .box .note button { height: 22px; padding: 0 6px; }
.menu.report { width: 400px; z-index: 7; } .report pre { margin: 4px 0 6px; max-height: 260px; overflow: auto; overscroll-behavior: contain; white-space: pre-wrap; user-select: text; font: 12px/1.45 ui-monospace, Menlo, monospace; }
.box .row { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin: 6px 0 2px; }
.box .go { background: var(--go); border-color: var(--go); color: #fff; font-weight: 600; }
.box .go:hover { background: color-mix(in srgb, var(--go) 85%, #000); }
.box .row button { padding: 0 7px; }
.box button:disabled { opacity: .55; cursor: default; }
.card.draft, .card.draft.on { border: 2px dotted var(--accent); box-shadow: none; }
.box .row > :first-child { margin-right: auto; }
.pics { display: flex; gap: 4px; margin-top: 6px; }
.pics div { position: relative; flex: 1; min-width: 0; max-width: 128px; height: 80px; }
.pics .look { width: 100%; height: 100%; padding: 0; border: none; cursor: zoom-in; }
.pics button:not(.look) { position: absolute; right: 3px; top: 3px; width: 22px; height: 22px; padding: 0; justify-content: center; }
.time a { color: inherit; }
.msg { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); max-width: 380px; padding: 16px; background: var(--card); border: 1px solid var(--line); border-radius: 4px; cursor: default; }
.msg button { margin-top: 10px; }
@media (max-width: 640px) { input { width: 110px; } }`;

  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); shadow.adoptedStyleSheets = [sheet];

  // Buttons with only an icon. `named` gives a button its name for screen readers, and the same text as a tooltip.
  const ib = (name, label, fn) => el('button', { 'aria-label': label, onclick: fn }, icon(name));
  const named = (b, text) => { b.setAttribute('aria-label', text); b.setAttribute('data-tip', text); return b; }, tipped = b => named(b, b.getAttribute('aria-label'));
  const statusEl = el('div', { className: 'status', role: 'status' }, status), countEl = el('div', { className: 'count' }, statusEl);
  const search = el('input', { type: 'search', placeholder: 'Search posts', 'aria-label': 'Search posts', oninput: runSearch, onkeydown: e => { if (e.key === 'Enter') nextHit(e.shiftKey ? -1 : 1); } });
  const hitEl = el('span', { className: 'hits', hidden: true }), emptyBtn = el('button', { 'aria-label': 'Clear the search', hidden: true, onclick: () => { clearFilters(['search']); focusOn(search); } }, icon('x')), find = el('div', { className: 'find' }, search, hitEl, emptyBtn);
  let newsTimer = 0; // Looks each minute if five minutes have passed, and only while the tab is visible.
  const elsewhere = () => !!homeId && startId !== homeId; // Another thread shows, for example the updates.
  const backBtn = el('button', { onclick: e => { if (e.detail > 1) return; if (elsewhere()) openThread(homeId); else close(); } }, icon('left'), 'Back');
  const nameBack = () => { const t = elsewhere() ? 'Back to the first thread' : 'Back to X'; named(backBtn, t); };
  const newsEl = el('div', { className: 'news', hidden: true, role: 'status' });
  const byBtn = el('button', { hidden: true, onclick: () => showAuthor(null) }), pickBtn = el('button', { hidden: true, onclick: () => clearPicked() }), clearBtn = el('button', { hidden: true, 'data-tip': 'Escape twice does this too', onclick: () => { clearFilters(Object.keys(CLEAR)); toGraph(); } }, ' ', icon('x'));
  const stopBtn = el('button', { onclick: () => { if (running) stopped = true; else if (finished || paused) reloadAll(); else run(); } }, icon('stop')), moreBtn = el('button', { className: 'go', hidden: true, onclick: () => run() }, icon('play'), 'Continue');
  const allEdges = svgEl('path'), pathEdges = svgEl('path', { class: 'path' }), fadedEdges = svgEl('path', { class: 'faded' }), quoteEdges = svgEl('path', { class: 'quotes' }); // No dashes: many long lines with dashes stopped a zoom for half a second.
  const edges = svgEl('svg', { class: 'edges' }, fadedEdges, allEdges, quoteEdges, pathEdges);
  const legend = el('div', { className: 'legend', hidden: true, role: 'group', 'aria-label': 'Kinds of posts' });
  const kindsBtn = tipped(ib('shapes', 'Kinds of posts', () => { kindsOn = !kindsOn; only = null; stored('kinds', kindsOn ? 'on' : 'off'); refilter(); }));
  const peopleBtn = el('button', { className: 'people', hidden: true, 'aria-haspopup': 'menu', onpointerdown: e => { if (e.button) return; e.preventDefault(); const again = menu?.classList.contains('ppl'); closeMenu(); if (!again) openPeople(); }, onclick: e => { if (!e.detail && !menu) openPeople(); } });
  const filterBtn = el('button', { 'aria-label': 'Filters', 'data-tip': 'Filter by likes, time and threads', 'aria-haspopup': 'dialog', onclick: () => { const again = menu?.classList.contains('filters'); closeMenu(); if (!again && rootId) openFilters(); } }, icon('sliders'));
  const copyBtn = tipped(ib('copy', 'Copy the posts as text', () => openCopy()));
  const world = el('div', { className: 'world' }, edges);
  const view = el('div', { className: 'view' }, el('div', { className: 'made' }, `v${BUILD} · build ${MADE}`), world); // The label stands behind the cards.
  const newBtn = el('button', { className: 'fresh', hidden: true, onclick: () => showNew(!newOnly) }, 'new'), seenBtn = tipped(ib('check', 'Mark all as seen', () => { for (const n of nodes.values()) n.fresh = false; showNew(false); })); newBtn.setAttribute('data-tip', 'Replies since you last opened this thread');
  const pane = el('div', { className: 'pane', tabIndex: -1, role: 'dialog', 'aria-label': 'Thread graph' },
    el('div', { className: 'bar' }, backBtn, find, filterBtn, peopleBtn, kindsBtn, newBtn, seenBtn, clearBtn, byBtn, pickBtn, countEl, moreBtn,
      el('div', { className: 'side' }, copyBtn, stopBtn, tipped(ib('fit', 'Show the whole thread', () => fit())), ib('minus', 'Zoom out', () => zoom(1 / 1.3)), ib('plus', 'Zoom in', () => zoom(1.3)))), legend, view, newsEl);
  const back = el('div', { className: 'back', onpointerdown: e => { if (e.target === back) { e.preventDefault(); toGraph(); } } }, pane);
  const bg = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
  let pageDark = bg.length >= 3 && bg[3] !== 0 ? bg[0] + bg[1] + bg[2] < 384 : /dark/.test(getComputedStyle(document.documentElement).colorScheme);
  // The color that the user chose in X, from a link on X's page. X's blue keeps the blue of the graph. For each other color: the border and the text in light mode, then in dark mode.
  // The shades are X's color where it shows well (at least 2.2 to 1 for borders), and darker or lighter ones for text (4.6 to 1).
  const TINTS = { '255, 212, 0': ['#ceab00', '#826c00', '#ffd400', '#ffd400'], '249, 24, 128': ['#f91880', '#cf146b', '#f91880', '#fa4f9e'], '120, 86, 255': ['#7856ff', '#7151f0', '#7856ff', '#987fff'], '255, 122, 0': ['#ff7a00', '#ac5200', '#ff7a00', '#ff7a00'], '0, 186, 124': ['#00ba7c', '#007d53', '#00ba7c', '#00ba7c'] };
  let chosen; for (const a of document.links) if (chosen = TINTS[getComputedStyle(a).color.slice(4, -1)]) break;
  const putTheme = () => {
    back.classList.toggle('dark', pageDark); if (!chosen) return;
    const put = (k, v) => back.style.setProperty(k, v); put('--accent', chosen[pageDark * 2]); put('--link', chosen[pageDark * 2 + 1]); put('--go', chosen[1]);
    if (chosen[1] === '#007d53') put('--new', pageDark ? '#4aa3ef' : '#1a66b3'); // New replies are green, so next to a green accent they are blue.
  };
  putTheme();
  // When the system changes between light and dark, the graph changes too. But if X did not have the mode of the system when the graph opened, the user chose a fixed mode in X, and the graph keeps it.
  const system = matchMedia('(prefers-color-scheme: dark)'), follows = system.matches === pageDark;
  const onSystem = () => { if (follows) { pageDark = system.matches; putTheme(); paintMarks(); inkSoon(); } };
  system.addEventListener('change', onSystem);
  shadow.append(back);

  function setStatus(s, tip = '') { status = s; statusEl.textContent = s; if (tip) countEl.setAttribute('data-tip', tip); else countEl.removeAttribute('data-tip'); }
  function updateButtons() {
    const [sign, text] = running ? ['stop', 'Stop loading'] : finished || paused ? ['reload', 'Reload all'] : ['play', 'Continue loading'];
    stopBtn.replaceChildren(icon(sign)); named(stopBtn, text); moreBtn.hidden = !paused;
  }
  // The thread as plain text, for a chat with an AI or for notes. Each post has a number and names the post that it answers.
  // Each conversation stands together: a post, then the replies below it, oldest first.
  // `single` is one post: its text has no number and no introduction.
  function threadText(withLabels, single) {
    const some = pickedPosts().length > 0, order = single ? [single] : [], stack = single ? [] : [nodes.get(rootId)];
    while (stack.length) { const n = stack.pop(); if (!n) continue; if (isPost(n) && (!some || picked.has(n.id))) order.push(n); stack.push(...n.children.filter(c => !c.draft).sort((a, b) => b.time - a.time)); }
    const number = new Map(order.map((n, i) => [n.id, i + 1])), day = n => n.time ? new Date(n.time).toISOString().slice(0, 16).replace('T', ' ') : '', links = n => n.links.reduce((t, u) => t.replace(u.url, u.expanded_url || u.url), n.text), pc = v => `${Math.round(v * 100)}%`;
    const label = n => {
      const mine = labels[n.id]; if (!handNet || !n.text.trim()) return '';
      const r = handNet(wordsOf(n)), net = `${r.act} ${pc(r.actSure)}${r.known ? '' : ' (not sure)'}, ${r.tone} ${pc(r.toneSure)}${r.felt ? '' : ' (not sure)'}`;
      return `\nLabel: ${mine ? `${mine.join(', ')} (chosen by a person; the net said ${net})` : net}`;
    };
    const one = n => {
      const up = nodes.get(n.parent), to = n.id === rootId || !up ? '' : `, ${n.quote ? 'quotes' : 'replies to'} ${number.has(up.id) ? `[${number.get(up.id)}]` : up.missing ? 'a post that is not available' : `@${up.handle}${single ? '' : ' (not in this list)'}`}`;
      const media = n.media.map(m => m.gif ? '[GIF]' : m.video ? '[video]' : '[photo]').join(' '), quoted = n.quoted ? `\nQuotes @${n.quoted.handle}: ${n.quoted.text.replace(/\s+/g, ' ')}` : '';
      return `${single ? '' : `[${number.get(n.id)}] `}${n.name} (@${n.handle})${to} · ${day(n)} UTC · ${n.likes || 0} likes${withLabels ? ` · id ${n.id}` : ''}${withLabels ? label(n) : ''}\n${[links(n), media].filter(Boolean).join('\n')}${quoted}`;
    };
    return { count: order.length, text: single ? `${one(single)}\n${postUrl(single)}\n` : `Thread on X: ${postUrl(nodes.get(rootId))}\n${some ? `${order.length} selected posts` : `${order.length} posts`}. Each post has a number in brackets, its author, the post that it answers, the time and the likes.${withLabels ? ' "Label" is the guess of a small neural net: what the post does and how it sounds.' : ''}\n\n${order.map(one).join('\n\n')}\n` };
  }
  // One post, the selected posts, or the whole thread.
  function copyItems(n) {
    const many = pickedPosts().length, what = n ? 'post' : many ? nPosts(many).replace('post', 'selected post') : 'the thread';
    const item = (text, withLabels) => menuItem('copy', text, async () => {
      closeMenu(); const t = threadText(withLabels, n), say = s => { copyBtn.replaceChildren(icon('check'), s); setTimeout(() => copyBtn.replaceChildren(icon('copy')), 1800); };
      try { await navigator.clipboard.writeText(t.text); say(`Copied ${nPosts(t.count)}`); } catch { say('Not allowed'); }
      if (!closed) toGraph();
    });
    return [item(`Copy ${what}`, false), handNet && item(`Copy ${what} with labels`, true)].filter(Boolean);
  }
  function openCopy() {
    if (shutMenu(copyBtn) || !rootId) return;
    menu = el('div', { className: 'menu all copy', role: 'menu' }, ...copyItems()); menu.from = copyBtn; hang(copyBtn); focusOn(menu.firstChild);
  }
  // Shows another thread in the same graph. The button at the left goes back to the first one.
  let homeId = null, moving = false; nameBack();
  async function openThread(id, focus) {
    if (moving || closed || sending) return;
    moving = true; stopped = true;
    try {
      await until(() => !running, 15000); if (closed || running) return;
      if (rootId && connected) await savePosts();
      homeId ||= rootId; threadsOnly = false; byHandle = only = people = newOnly = likes = times = lineEnd = selected = clicked = null; search.value = ''; runSearch(null); order = []; clearBtn.hidden = true;
      emptyGraph(id); nameBack(); stopBtn.hidden = false;
      run().then(() => { if (focus && nodes.has(focus) && !closed) select(focus); });
    } finally { moving = false; }
  }
  async function reloadAll() {
    await forgetPosts(rootId);
    if (closed) return;
    emptyGraph(rootId); run();
  }
  function emptyGraph(id) {
    for (const n of nodes.values()) n.el?.remove();
    nodes.clear(); received.clear(); verified.clear(); goneIds.clear(); expanded.clear(); seenCursors.clear(); queue.length = 0; shown = []; closeJot(); clearPicked(); folded.clear();
    startId = id; rootId = fromId = null; connected = paused = false; savedCount = lastOpened = 0; camera.set = false; drafts.clear(); notes.clear(); drawEdges(); paintKinds();
  }
  function showMessage(text, reload) {
    setStatus('');
    stopBtn.hidden = true;
    view.append(el('div', { className: 'msg' }, text, reload && el('div', {}, el('button', { onclick: () => location.reload() }, 'Reload the page'))));
  }

  // Each new author gets a hue far from the authors before, and one of three brightness levels. So people next to each other look different.
  const colors = new Map();
  function color(handle) {
    if (!colors.has(handle)) { const i = colors.size; colors.set(handle, `oklch(${[0.47, 0.38, 0.53][i % 3]} ${[0.13, 0.11, 0.14][i % 3]} ${(250 + i * 137.5) % 360})`); }
    return colors.get(handle);
  }
  const short = n => { const [d, u] = n >= 999500 ? [1e6, 'M'] : n >= 1e3 ? [1e3, 'K'] : [1, '']; return u ? (n / d).toFixed(n / d < 99.95 ? 1 : 0) + u : String(n); };
  // The month and the day say enough for the last 364 days. An older post has a short date with the year.
  const dayOf = [{ month: 'short', day: 'numeric' }, { dateStyle: 'short' }].map(o => new Intl.DateTimeFormat(undefined, o));
  const when = ms => ms ? dayOf[+(Date.now() - ms > 364 * 864e5)].format(ms) : '';
  const postUrl = n => `${location.origin}/${n.handle || 'i'}/status/${n.id}`;

  function richText(n) {
    const out = []; let rest = n.text;
    const urls = new Map(n.links.map(u => [u.url, u]));
    for (const part of rest.split(/(https:\/\/t\.co\/\w+)/)) {
      const u = urls.get(part);
      const target = u && /^https?:/.test(u.expanded_url || '') ? u.expanded_url : part;
      out.push(/^https:\/\/t\.co\//.test(part) ? away(target, {}, u?.display_url || part) : part);
    }
    if (n.marks) { let at = 0; return out.flatMap((x, i) => {
      if (typeof x !== 'string') { at += rest.split(/(https:\/\/t\.co\/\w+)/)[i].length; return x; }
      const from = at, end = at += x.length, list = []; let done = from;
      for (const [a, z, bold, italic] of n.marks) { const l = Math.max(a, from), r = Math.min(z, end); if (l >= r) continue; const said = n.text.slice(l, r); list.push(n.text.slice(done, l), bold ? el('b', {}, italic ? el('i', {}, said) : said) : el('i', {}, said)); done = r; }
      return [...list, n.text.slice(done, end)];
    }); }
    return out;
  }

  // The picture and name of an author. The handle shows on hover. A press marks all posts of the author.
  function author(n) {
    const tag = el('span', { className: 'tag' }, n.name);
    tag.style.background = color(n.handle);
    return [el('button', { className: 'name', 'data-handle': `@${n.handle}`, 'aria-label': `${n.name}, show all posts by this author`, onclick: e => { if (e.detail > 1) { if (e.detail === 2) showAuthor(byBefore); return; } byBefore = byHandle; showAuthor(n.handle === byHandle ? null : n.handle); } },
      n.avatar && el('img', { src: n.avatar, alt: '', draggable: false }), tag)];
  }

  // ---------- Marked posts ----------
  // `byHandle` is the author whose posts have a tint. `picked` holds the posts that the user chose with Shift and a click.
  let byHandle = null, clicked = null;
  const picked = new Set();
  const pickedPosts = () => shown.filter(n => picked.has(n.id) && isPost(n));
  const nPosts = k => `${k} ${k === 1 ? 'post' : 'posts'}`;
  let byBefore = null; // A double click on a name closes the branch, so its second click takes back the first one.
  function showAuthor(handle) { byHandle = handle; paintMarks(); }
  // Shows the kinds on the cards, and counts them in the legend. A press on a kind in the legend dims all other posts.
  let legendNow = '';
  function labelIcon(n, k) { const does = k.does || (k.maybe ? `maybe ${k.maybe}` : k.link ? 'link' : 'no clear move'), tip = [does[0].toUpperCase() + does.slice(1), k.sounds].filter(Boolean).join(' · '), b = el('button', { className: `does${does.includes(' ') ? ' none' : ''}`, 'aria-label': tip, 'data-tip': tip, onclick: () => openLabel(n, b) }, icon(signOf(k))); return b; }
  // People: the posts by the people that the user follows, by followers, or by both.
  const PEOPLE = { follows: ['People I follow', n => n.follows], followers: ['People who follow me', n => n.followsMe], mutuals: ['Mutuals', n => n.follows && n.followsMe], any: ['Any of these', n => n.follows || n.followsMe] };
  let people = null;
  function openPeople() {
    const count = k => new Set(whole.filter(n => isPost(n) && PEOPLE[k][1](n)).map(n => n.handle)).size, choose = k => { closeMenu(); people = k; refilter(); toGraph(); };
    menu = el('div', { className: 'menu all copy ppl', role: 'menu' }, ...[null, ...Object.keys(PEOPLE)].map(k => { const b = el('button', { role: 'menuitemradio', 'aria-checked': people === k, className: people === k ? 'on' : '', onclick: () => choose(k) }, icon('check', people === k ? '' : 'no'), k ? PEOPLE[k][0] : 'Everyone', k && el('i', {}, count(k))); b.choose = () => choose(k); return b; }));
    hang(peopleBtn); focusOn(menu.querySelector('.on'));
    // As in a native menu: press, drag to an entry, release. A release on the button keeps the menu open.
    const mine = menu, up = e => { const at = shadow.elementFromPoint(e.clientX, e.clientY)?.closest?.('.ppl button'); if (menu !== mine) return; if (at) at.choose(); else if (!peopleBtn.contains(shadow.elementFromPoint(e.clientX, e.clientY))) closeMenu(); };
    window.addEventListener('pointerup', up, { once: true });
  }
  // Filters: a range of likes dims the other posts, and "Threads only" takes the replies without an answer out of the graph.
  let likes = null, times = null, threadsOnly = false; // `likes` and `times`: from, and up to but without.
  const isSingle = c => isReply(c) && !c.mine && !c.children.length && (finished || !c.replies); // While the thread loads, a reply with answers stays.
  // The steps between the bars. For the likes, they get larger to the right; for the time, each bar is the same round length.
  const likeSteps = top => { const out = [0], end = top + 1, long = Math.log1p(end / 2); while (out.at(-1) < end) out.push(Math.min(end, Math.max(out.at(-1) + 1, Math.round(2 * Math.expm1(Math.log1p(out.at(-1) / 2) + long / 32))))); return out; };
  const timeSteps = (a, z) => { const part = [5, 10, 15, 20, 30, 60, 120, 360, 1440, 10080].map(m => m * 6e4).find(m => (z - a) / m <= 34) || (z - a) / 30, out = [Math.floor(a / part) * part]; while (out.at(-1) <= z) out.push(out.at(-1) + part); return out; };
  function openFilters() {
    const list = whole.filter(n => isPost(n) && n.id !== rootId), heads = [], tell = () => heads.forEach(f => f()); let next = 0;
    const paint = () => { tell(); next ||= requestAnimationFrame(() => { next = 0; if (!closed) { refilter(); tell(); } }); };
    const part = (name, get, steps, ticks, say, now, put, visit) => {
      const value = el('b', {}), end = steps.length - 1, fill = l => steps.slice(0, -1).map((a, i) => l.filter(n => get(n) >= a && get(n) < steps[i + 1]).length), at = (v, other) => { const i = steps.findIndex(x => x >= v); return i < 0 ? other : i; }; let range = now;
      heads.push(() => { value.textContent = range ? `${say(range)} · ${nPosts(whole.filter(n => isPost(n) && fits(n)).length)}` : 'Any'; });
      // The line of the last visit, and the part of each bar that is new.
      const k = visit ? steps.findLastIndex(x => x <= visit) : -1, mark = k >= 0 && k < end ? k + (visit - steps[k]) / (steps[k + 1] - steps[k]) : null;
      return [el('div', { className: 'head' }, name, value), rangeSlider(fill(list), steps, ticks, range ? [at(range[0], 0), at(range[1], end)] : [0, end], name, (lo, hi) => { put(range = !lo && hi === end ? null : [lo ? steps[lo] : -Infinity, hi === end ? Infinity : steps[hi]]); paint(); }, visit ? fill(list.filter(n => n.fresh)) : [], mark)];
    };
    const top = Math.max(1, ...list.map(n => n.likes || 0)), likeEnds = likeSteps(top), all = list.map(n => n.time).filter(Boolean), a = Math.min(...all), z = Math.max(...all), ends = all.length ? timeSteps(a, z) : [], long = z - a > 1728e5, each = Math.max(1, Math.ceil((ends.length - 1) / 5));
    const clock = t => new Intl.DateTimeFormat(undefined, long ? { month: 'short', day: 'numeric' } : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t), toggle = (label, hint, on, run) => el('label', {}, el('input', { type: 'checkbox', role: 'switch', checked: on, onchange: e => { run(e.target.checked); refilter(); tell(); } }), label, el('i', {}, hint));
    menu = el('div', { className: 'menu all copy filters', role: 'dialog', 'aria-label': 'Filters' },
      ...part('Likes', n => n.likes || 0, likeEnds, [...[0, 10, 100, 1e3, 1e4, 1e5].filter(t => t < top * 0.7).map(t => [likeEnds.findLastIndex(x => x <= t), short(t)]), [likeEnds.length - 1, short(top)]], ([lo, hi]) => { const l = Math.max(0, lo), h = Math.min(hi - 1, top); return l === h ? short(l) : `${short(l)}–${short(h)}`; }, likes, v => { likes = v; }),
      ...(ends.length > 4 ? part('Time', n => n.time || 0, ends, ends.map((t, i) => [i, clock(t)]).filter(([i]) => i % each === 0 && i < ends.length - each / 2), ([lo, hi]) => `${clock(Math.max(lo, ends[0]))}–${clock(Math.min(hi, ends.at(-1)))}`, times, v => { times = v; }, lastOpened) : []),
      toggle('Threads only', 'hides single replies', threadsOnly, v => { threadsOnly = v; }),
      toggle('Fade the others', 'instead of hiding', fade, v => { fade = v; stored('fade', v ? 'on' : 'off'); }));
    tell(); hang(filterBtn); focusOn(menu.querySelector('.fill'));
  }
  // A slider with two ends over bars. An end always stands between two bars. `a` and `w` are the free place and width of the window: past an edge it gets shorter, and it grows again on the way back. `news`: how many posts of each bar are new.
  function rangeSlider(counts, steps, ticks, [lo, hi], name, change, news, mark) {
    const last = counts.length, fit = v => Math.max(0, Math.min(last, v)), pc = v => `${v / last * 100}%`, top = Math.sqrt(Math.max(1, ...counts)), at = (e, v) => { e.style.left = pc(v); return e; }; let a = lo, w = hi - lo;
    const knob = label => el('span', { className: 'knob', role: 'slider', tabIndex: 0, 'aria-label': `${name}, ${label}` }), low = knob('from'), high = knob('to'), fill = el('span', { className: 'fill', role: 'group', tabIndex: 0, 'aria-label': `${name}. The arrow keys move the range.` });
    const bars = counts.map((k, i) => { const b = el('i', {}); b.style.height = `${k ? Math.max(6, Math.sqrt(k) / top * 100) : 0}%`; if (news[i]) { b.className = 'late'; b.style.setProperty('--part', `${news[i] / k * 100}%`); } return b; }); // The height is a square root, so that one post still shows next to many.
    const show = () => { lo = Math.min(last - 1, Math.round(fit(a))); hi = Math.max(lo + 1, Math.round(fit(a + w))); bars.forEach((b, i) => b.classList.toggle('in', i >= lo && i < hi)); at(low, lo); at(fill, lo); at(high, hi); fill.style.width = pc(hi - lo); low.setAttribute('aria-valuenow', steps[lo]); high.setAttribute('aria-valuenow', steps[hi] - 1); };
    const set = (x, y) => { const was = `${lo} ${hi}`; a = x; w = y; show(); if (was !== `${lo} ${hi}`) change(lo, hi); }, setLow = v => { const z = fit(a + w), x = Math.min(fit(v), z); set(x, z - x); }, setHigh = v => { const x = fit(a); set(x, Math.max(fit(v), x) - x); };
    const box = el('div', { className: 'range', ondblclick: () => { set(0, last); focusOn(fill); }, onkeydown: e => {
      const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key] * (e.shiftKey ? 5 : 1); if (!d) return; e.preventDefault(); e.stopPropagation();
      const x = Math.max(0, Math.min(hi - 1, lo + d)); if (e.target === low) set(x, hi - x); else if (e.target === high) set(lo, Math.max(1, Math.min(last - lo, hi + d - lo))); else set(Math.max(0, Math.min(last - (hi - lo), lo + d)), hi - lo);
    }, onpointerdown: e => {
      if (e.button) return; e.preventDefault(); const r = track.getBoundingClientRect(), pos = v => (v.clientX - r.left) / r.width * last, u = pos(e), near = v => Math.abs(v - u) / last * r.width <= 9, a0 = a, w0 = w, part = near(lo) && near(hi) ? fill : near(lo) ? low : near(hi) ? high : u > lo && u < hi ? fill : u < lo ? low : high;
      const move = v => part === fill ? set(Math.max(-w0, Math.min(last, a0 + pos(v) - u)), w0) : (part === low ? setLow : setHigh)(pos(v)); box.setPointerCapture(e.pointerId); focusOn(part); if (part !== fill) move(e);
      box.onpointermove = move; box.onpointerup = box.onpointercancel = box.onlostpointercapture = () => { box.onpointermove = null; };
    } }), track = el('div', { className: 'track' }, ...ticks.filter(([i]) => i > 0 && i < last).map(([i]) => at(el('i', {}), i)), fill, low, high);
    box.append(el('div', { className: 'bars', 'aria-hidden': 'true' }, ...bars, mark !== null && mark !== undefined && at(el('span', { className: mark > last / 2 ? 'visit before' : 'visit' }, 'last visit'), mark)), track, el('div', { className: 'ticks' }, ...ticks.map(([i, text]) => at(el('span', {}, text), i)))); show(); return box;
  }
  // Hides the posts that the filters leave out, or fades them (`fade`). A post stays, faded, when a post that fits is below it.
  let fade = stored('fade') === 'on', whole = [];
  // `whole` holds the posts before the filters: the counts, the menus and the slider are about these.
  let query = '', order = [], lastEscape = 0; // `order` holds the filters that are on, the newest last.
  const CLEAR = { search: () => { search.value = query = ''; }, kind: () => { only = null; }, people: () => { people = null; }, fresh: () => { newOnly = null; }, likes: () => { likes = null; }, time: () => { times = null; }, threads: () => { threadsOnly = false; } };
  const filtering = () => !!(query || only || people || newOnly || likes || times || threadsOnly);
  function clearFilters(names) { for (const k of names) CLEAR[k](); refilter(); runSearch(null); }
  const chose = (group, has) => { const l = [...only].filter(group); return !l.length || l.some(x => has.includes(x)); };
  function fits(n) {
    const k = only && kindsOn && handNet ? kindOf(n) : null;
    return (!query || `${n.name} @${n.handle} ${n.text + plainFont(' ' + n.text)} ${n.translated?.text || ''} ${n.card?.title || ''}`.toLowerCase().includes(query)) && !(threadsOnly && n.parent === rootId && isSingle(n)) && (!only || (chose(x => DOES[x], [k?.does, k?.maybe, k?.link && 'link']) && chose(x => !DOES[x], feelsOf(k)))) && (!people || !!PEOPLE[people][1](n)) && (!newOnly || newOnly.has(n) || !!n.fresh) && (!likes || n.id === rootId || ((n.likes || 0) >= likes[0] && (n.likes || 0) < likes[1])) && (!times || n.id === rootId || (n.time >= times[0] && n.time < times[1]));
  }
  // After a change of a filter. The view moves only when neither the first post nor a post that fits is in it, and it goes back when the filters are off again, unless the user moved it.
  let home = null; // { from, to }: the view before the filters, and the view that they led to.
  // For a search (`all`), it moves until all results show.
  function refilter(all) {
    const on = { search: query, kind: only, people, fresh: newOnly, likes, time: times, threads: threadsOnly }; order = order.filter(k => on[k]); for (const k in on) if (on[k] && !order.includes(k)) order.push(k);
    clearBtn.hidden = !order.length; clearBtn.firstChild.data = order.length > 1 ? `Clear ${order.length} filters` : 'Clear the filter';
    if (!rootId) { paintKinds(); return; }
    const now = { ...camera }, near = (a, b) => a && b && Math.abs(a.s - b.s) < 1e-3 && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2, same = !!home && (near(aim, home.to) || near(now, home.to));
    cancelAnimationFrame(flight); aim = null; refresh(nodes.get(rootId)); // The first post keeps its place on the screen.
    if (!filtering()) { if (same && home.from) flyTo(home.from); home = null; return; }
    home = { from: !home ? now : same ? home.from : null, to: { ...camera } };
    const v = viewBox(0), list = shown.filter(n => isPost(n) && n.id !== rootId && fits(n)); if (list.length && isOut(nodes.get(rootId), v) && (all || list.every(n => isOut(n, v))) && showAll(list)) home.to = aim || { ...camera };
  }
  function paintKinds() {
    const count = {}, on = kindsOn && !!handNet, tied = whole.some(n => isPost(n) && n.follows !== undefined);
    for (const n of whole) {
      n.qv?.showKind(on);
      if (!isPost(n)) { if (n.el) n.showLabel?.(); continue; }
      const k = on ? kindOf(n) : null, does = k?.does || null, sounds = k?.sounds || null, link = k?.link ? 'link' : null;
      for (const x of [does || k?.maybe, link, ...feelsOf(k)]) if (x) count[x] = (count[x] || 0) + 1;
      if (!n.el) continue;
      n.el.classList.toggle('match', fits(n));
      const key = `${on} ${does} ${k?.maybe} ${sounds} ${k?.second} ${link}`;
      if (n.kindShown === key && n.kindEl === n.el) continue;
      n.kindShown = key; n.kindEl = n.el;
      n.el.classList.toggle('tone', !!sounds);
      if (sounds) n.el.style.setProperty('--tone', `var(--${sounds})`);
      const who = n.el.querySelector(':scope > .who'); who.querySelector('.does')?.remove();
      if (on && n.text.trim()) who.append(labelIcon(n, k));
    }
    world.classList.toggle('only', filtering()); filterBtn.classList.toggle('on', !!(likes || times || threadsOnly)); kindsBtn.hidden = !handNet; kindsBtn.classList.toggle('on', on); kindsBtn.setAttribute('aria-pressed', on); legend.hidden = !on;
    peopleBtn.hidden = !tied; peopleBtn.classList.toggle('on', !!people); peopleBtn.setAttribute('aria-label', `Show posts by: ${people ? PEOPLE[people][0] : 'Everyone'}`); if (peopleBtn.lastChild?.data !== (people ? PEOPLE[people][0] : undefined) || !peopleBtn.firstChild) peopleBtn.replaceChildren(icon('user'), ...(people ? [PEOPLE[people][0]] : []));
    world.classList.toggle('tint', on && tint); inkSoon();
    const now = JSON.stringify([count, [...only || []], tint]); if (now === legendNow) return;
    legendNow = now;
    const focus = legend.contains(shadow.activeElement) && shadow.activeElement.dataset.kind;
    // A click chooses one kind. With Shift, Cmd or Ctrl, a click adds a kind or takes it away.
    const item = (x, sign) => { const is = !!only?.has(x), b = el('button', { className: is ? 'on' : '', 'data-kind': x, 'aria-pressed': is, onclick: e => {
      const l = new Set(only); if (!(e.shiftKey || e.metaKey || e.ctrlKey)) { const alone = is && l.size === 1; l.clear(); if (!alone) l.add(x); } else if (!l.delete(x)) l.add(x);
      only = l.size ? l : null; refilter();
    } }, sign, x[0].toUpperCase() + x.slice(1), el('b', {}, count[x])); b.style.setProperty('--tone', `var(--${x})`); return b; };
    const most = list => list.filter(x => count[x] || only?.has(x)).sort((a, b) => (count[b] || 0) - (count[a] || 0));
    legend.replaceChildren(...most(Object.keys(DOES).filter(x => x !== 'link')).map(x => item(x, icon(DOES[x]))), ...most(['link']).map(x => item(x, icon('link'))), el('span', { className: 'gap' }), ...most(SOUNDS).map(x => item(x, el('span', { className: 'swatch' }))), 
      el('button', { className: `paint${tint ? ' on' : ''}`, 'data-kind': 'paint', 'aria-haspopup': 'dialog', onclick: e => openColors(e.currentTarget) }, 'Color the cards'));
    if (menu?.classList.contains('colors')) menu.from = legend.querySelector('.paint');
    if (focus) focusOn(legend.querySelector(`[data-kind=${focus}]`));
  }
  function clearPicked() { picked.clear(); paintMarks(); }
  // The post that the user clicked before is the first one of the selection, as in a list of files.
  const firstPick = () => clicked && clicked === selected && nodes.has(clicked) && isPost(nodes.get(clicked)) ? clicked : null;
  function pick(n) {
    const first = !picked.size && firstPick();
    if (first && first !== n.id) picked.add(first);
    if (!picked.delete(n.id)) picked.add(n.id);
    clicked = null;
    paintMarks();
  }
  function paintMarks() {
    let by = 0;
    for (const n of shown) {
      const mine = !!byHandle && isPost(n) && n.handle === byHandle, on = picked.has(n.id);
      if (mine) by++;
      n.el.classList.toggle('by', mine);
      if (mine) n.el.style.setProperty('--who', pageDark ? color(n.handle).replace(/[\d.]+/, '0.75') : color(n.handle));
      if (on && !n.el.querySelector(':scope > .check')) n.el.append(icon('check', 'check'));
      n.el.classList.toggle('picked', on);
    }
    world.classList.toggle('marks', !!byHandle);
    byBtn.hidden = !byHandle;
    if (byHandle) { byBtn.replaceChildren(`@${byHandle} · ${nPosts(by)}`, icon('x')); byBtn.setAttribute('aria-label', `@${byHandle}, ${nPosts(by)}. Remove the mark`); }
    const count = pickedPosts().length;
    pickBtn.hidden = !count;
    pickBtn.replaceChildren(`${count} selected`, icon('x')); pickBtn.setAttribute('aria-label', `${count} selected. Clear the selection`);
  }
  function openPointMenu(e, n) {
    closeMenu();
    const item = (sign, label, run) => menuItem(sign, label, () => { closeMenu(); toGraph(); run(); });
    menu = el('div', { className: 'menu all', role: 'menu' }, ...n ? [n.replies > 0 && (nextJob(true, n.id) ? item('below', 'Load thread', () => loadFrom(n)) : item('reload', 'Refresh thread', () => loadFrom(n, true))), ...copyItems(n)] : [...copyItems(), item('x', 'Clear the selection', clearPicked)]);
    pane.append(menu);
    const box = pane.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(e.clientX - box.left, box.width - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(e.clientY - box.top, box.height - menu.offsetHeight - 4))}px`;
    focusOn(menu.firstChild);
  }
  // A press on a photo opens it large. A press on a video plays it in the card, which grows to fit it.
  // A GIF plays at full size from the start, and a press pauses it. Only the GIFs inside the view play.
  function gifBox(m) {
    const film = el('video', { src: m.play, poster: m.src + '?name=small', loop: true, muted: true, playsInline: true, preload: 'none' }), still = el('img', { src: film.poster, alt: 'GIF in the post', draggable: false });
    film.style.aspectRatio = still.style.aspectRatio = `${m.w} / ${m.h}`; // A paused video still costs time in each frame, so a GIF that is far away is a picture.
    const sign = el('span', {}), b = el('button', { className: 'gif', onclick: () => { m.paused = !(m.paused ?? calm); b.sync(true); } }, still, sign);
    b.sync = inView => {
      const stop = m.paused ?? calm;
      const now = inView ? film : still; if (b.firstChild !== now) b.firstChild.replaceWith(now);
      if (stop || !inView) film.pause(); else film.play().catch(() => {});
      sign.replaceChildren(icon(stop ? 'play' : 'pause'), 'GIF'); b.setAttribute('aria-label', stop ? 'Play the GIF' : 'Pause the GIF');
    };
    b.sync(false);
    return b;
  }
  function mediaBox(n, owner = n) { // `owner` is the post whose card holds the box.
    const box = el('div', { className: 'media' });
    const play = async (m, i) => {
      // A post that was saved by an earlier version has no address for its video. This asks X for the post again.
      if (!m.play && owner === n) { try { await step(n.id); } catch { /* the link below still works */ } }
      if (!m.play) { window.open(postUrl(n), '_blank', 'noopener'); return; }
      n.big = !m.gif; draw(); remeasure(owner);
      if (m.gif) box.children[i].sync(true); else box.children[i].play?.().catch(() => {});
    };
    const draw = () => {
      const big = n.big || n.media.some(m => m.gif && m.play);
      box.classList.toggle('big', !!big);
      box.replaceChildren(...n.media.slice(0, 4).map((m, i) => {
        const shape = e => { if (big) e.style.aspectRatio = `${m.w} / ${m.h}`; return e; };
        if (m.gif && m.play) return gifBox(m);
        const still = shape(el('img', { src: `${m.src}?name=small`, alt: m.video ? 'Video in the post' : 'Photo in the post', draggable: false }));
        if (m.video && n.big) return shape(el('video', { src: m.play, poster: m.src + '?name=small', controls: true, playsInline: true }));
        return el('button', { 'aria-label': m.video ? 'Play the video' : 'Show the photo', onclick: () => {
          if (!m.video) { openPreview(n.media.filter(x => !x.video), m); return; }
          play(m, i);
        } }, still, m.video && el('span', {}, icon('play'), m.gif ? 'GIF' : 'Play'));
      }));
    };
    draw();
    let drawn = n.media.map(m => m.play).join();
    n.drawMedia = () => { const now = n.media.map(m => m.play).join(); if (now !== drawn && !n.big) { drawn = now; draw(); owner.h = measure(owner); } };
    return box;
  }
  let preview = null;
  function openPreview(photos, first) {
    let at = photos.indexOf(first);
    const back0 = shadow.activeElement, img = el('img', { alt: '' }), where = el('span', { className: 'where' });
    const show = d => { at = (at + d + photos.length) % photos.length; img.src = photos[at].blob ? photos[at].src : `${photos[at].src}?name=large`; img.alt = `Photo ${at + 1} of ${photos.length}`; where.textContent = `${at + 1} of ${photos.length}`; };
    const end = () => { preview.box.remove(); preview = null; focusOn(back0?.isConnected ? back0 : pane); };
    const button = (name, label, run) => el('button', { className: name, 'aria-label': label, onclick: e => { e.stopPropagation(); run(); } }, icon(name));
    const box = el('div', { className: 'preview', role: 'dialog', 'aria-label': 'Photo', onclick: end }, img, button('x', 'Close the photo', end));
    if (photos.length > 1) box.append(button('left', 'Previous photo', () => show(-1)), button('right', 'Next photo', () => show(1)), where);
    preview = { box, show, end };
    show(0); pane.append(box); focusOn(box.querySelector('.x'));
  }
  function previewKey(e) {
    if (e.key === 'Escape') preview.end();
    else if (e.key === 'ArrowLeft') preview.show(-1);
    else if (e.key === 'ArrowRight') preview.show(1);
    else return;
    e.preventDefault();
  }

  // The post that `n` quotes: four lines of it. When there is more, a click shows the rest and the pictures, and another click hides them.
  // The text of a post. If X has translated it, the translation shows, with a line that brings back the original. `owner` is the post whose card holds the text.
  function textBox(n, cls, owner = n) {
    const box = el('div', { className: cls }), t = n.translated, fill = () => box.replaceChildren(...richText({ links: [], ...n, ...(t && !n.original ? { text: t.text, marks: null } : {}) })); fill(); if (!t) return [box];
    let from = t.from; try { from = new Intl.DisplayNames(['en'], { type: 'language' }).of(t.from); } catch { /* not a code */ }
    const b = el('button', { onclick: e => { e.stopPropagation(); n.original = !n.original; fill(); say(); remeasure(owner); } }), line = el('div', { className: 'from' }), say = () => { line.replaceChildren(n.original ? '' : `Translated from ${from} · `, b); b.textContent = n.original ? 'Show the translation' : 'Show original'; }; say(); return [line, box];
  }
  const linkCard = c => away(c.to || c.url, { className: 'preview-link' }, c.src && el('img', { src: c.src, alt: '', draggable: false }), el('span', {}, c.site), el('b', {}, c.title));
  // The quoted post has its own icon and color. `n.qv` is its copy for this card: the saved post must hold no elements.
  function quoteCard(post, n) {
    const q = n.qv = { links: [], ...post };
    const [said, line] = textBox(q, 'said', n).reverse(), media = q.media?.length > 0 && mediaBox({ ...q }, n); if (media) media.hidden = !!q.text; // Without a text, the picture or the video shows at once.
    const toggle = () => { const old = places(), open = card.classList.toggle('open'); card.setAttribute('aria-expanded', open); if (media) media.hidden = !open; remeasure(n); slide(old, n); };
    const card = el('div', { className: 'quote', onclick: e => { if (e.shiftKey || moved || !card.classList.contains('long') || e.target.closest('a,button,video')) return; e.stopPropagation(); toggle(); },
      onkeydown: e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); toggle(); } } },
    el('div', { className: 'who' }, ...author(q), q.id && el('span', { className: 'time' }, away(postUrl(q), { 'aria-label': `Open the quoted post on X, ${when(q.time)}` }, when(q.time) || 'Open'))), line, q.text && said, q.card && linkCard(q.card), media);
    q.el = card; q.showKind = on => {
      const k = on && q.text.trim() ? kindOf(q) : null, key = k && `${k.does} ${k.maybe} ${k.sounds} ${k.link}`; if (q.kindShown === key) return; q.kindShown = key;
      const who = card.firstChild; who.querySelector('.does')?.remove(); if (k) who.append(labelIcon(q, k)); card.style.setProperty('--tone', k?.sounds ? `var(--${k.sounds})` : 'var(--dim)');
    };
    new ResizeObserver(() => {
      if (card.classList.contains('open')) return;
      const long = !!(media && q.text) || said.scrollHeight > said.clientHeight + 1; card.classList.toggle('long', long);
      if (long) { card.tabIndex = 0; card.setAttribute('role', 'button'); card.setAttribute('aria-expanded', 'false'); }
    }).observe(said);
    return card;
  }

  // The row below a post, in the order that X uses.
  function makeFoot(n) {
    const item = (name, label, run) => el('button', { className: name, 'aria-label': label, onclick: run }, icon(name), el('span', {}));
    const comment = item('comment', 'Reply', () => reply(n));
    const repost = item('repost', 'Repost or quote', () => openMenu(n, repost));
    const quotes = item('quote', 'Quotes', () => openMenu(n, quotes, true));
    const heart = item('heart', 'Like', () => act(n, 'like'));
    const bookmark = item('bookmark', 'Bookmark', () => act(n, 'bookmark'));
    const share = item('share', 'Share', () => openShare(n, share)); share.setAttribute('aria-haspopup', 'menu');
    let before = '';
    n.showCounts = () => {
      const now = [n.replies, n.reposts, n.likes, n.quotes, n.quoting, n.liked, n.reposted, n.bookmarked].join(); if (now === before) return;
      before = now;
      const put = (b, v) => { b.lastChild.textContent = v ? short(v) : ''; };
      put(comment, n.replies); put(repost, n.reposts); put(heart, n.likes); put(quotes, n.quotes); heart.parentNode?.classList.toggle('full', heart.parentNode.textContent.length > 12);
      quotes.hidden = !n.quotes; quotes.disabled = !!n.quoting;
      for (const [b, on] of [[heart, n.liked], [repost, n.reposted], [bookmark, n.bookmarked]]) { b.classList.toggle('done', !!on); b.setAttribute('aria-pressed', !!on); }
    };
    return el('div', { className: 'foot' }, comment, repost, quotes, heart, bookmark, share);
  }
  // A short message above a button.
  function tell(button, text) {
    const note = el('div', { className: 'told', role: 'status' }, text), card = button.closest('.card');
    card.querySelector('.told')?.remove(); card.append(note);
    setTimeout(() => note.remove(), 1800);
  }
  let menu = null;
  function closeMenu() { menu?.remove(); menu = null; }
  // Closes the open menu. Returns true when it was the menu of this button, because a second press only closes it.
  function shutMenu(button) { const again = menu?.from === button; closeMenu(); return again; }
  // Puts the menu below a button of the bar, inside the window.
  function hang(button) {
    pane.append(menu); const p = pane.getBoundingClientRect(), b = button.getBoundingClientRect();
    menu.style.top = `${b.bottom - p.top + 4}px`; menu.style.left = `${Math.max(4, Math.min(b.left - p.left, p.width - menu.offsetWidth - 4))}px`;
  }
  const menuItem = (sign, label, run) => el('button', { role: 'menuitem', onclick: run }, sign && icon(sign), label);
  function openMenu(n, button, withQuotes) {
    if (shutMenu(button)) return;
    const pick = (label, run) => menuItem(null, label, () => { closeMenu(); run(); });
    menu = el('div', { className: 'menu', role: 'menu' }, withQuotes && pick(n.quotes === 1 ? 'Show the quote' : `Show the ${short(n.quotes)} quotes`, () => loadQuotes(n)), pick(n.reposted ? 'Undo repost' : 'Repost', () => act(n, 'repost')), pick('Quote', () => reply(n, true)));
    menu.from = button; menu.style.left = `${button.offsetLeft}px`;
    n.el.append(menu); focusOn(menu.firstChild);
  }

  function openShare(n, button) {
    const again = menu?.parentNode === n.el && menu.classList.contains('out');
    closeMenu(); if (again) return;
    const mine = () => menu === box && closeMenu();
    // The menu stays until X's window is there. Chrome puts the share sheet of the system at the pointer.
    const box = menu = el('div', { className: 'menu out', role: 'menu' }, cookie('ct0') && menuItem('chat', 'Send via Chat', async e => { const b = e.currentTarget; if (b.classList.contains('wait')) return; b.classList.add('wait'); b.setAttribute('aria-busy', 'true'); b.firstChild.replaceWith(icon('wait')); await sendInChat(n, button, mine); mine(); }),
      menuItem('link', 'Copy link', async () => { closeMenu(); try { await navigator.clipboard.writeText(postUrl(n)); tell(button, 'Link copied'); } catch { tell(button, 'The browser did not allow the copy'); } }),
      navigator.share && menuItem('share', 'Share via …', () => { closeMenu(); navigator.share({ url: postUrl(n) }).catch(() => {}); }));
    n.el.append(menu); focusOn(menu.firstChild);
  }
  // X's own window for chats opens over the graph. The user chooses the chat and sends there; the graph sends nothing.
  async function sendInChat(n, button, shown) {
    if (sending) return;
    replyWaits = true;
    try {
      await withPage(async () => {
        replyWaits = false;
        const post = () => onPage(n.id)[0], more = () => [...post()?.querySelectorAll('[role=group] button[aria-haspopup=menu]:not([data-testid])') || []].at(-1);
        if (!post()) openInPage(`/${n.handle}/status/${n.id}`);
        if (!await until(more, 8000)) throw new Error('X did not show this post.');
        more().click();
        const list = await until(() => { const l = [...document.querySelectorAll('[role=menu] [role=menuitem]')]; return l.length && l; }, 3000), chat = list && (list.find(x => /chat|message/i.test(x.textContent)) || list[0]);
        if (!chat) throw new Error('X did not show its share menu.');
        chat.click();
        const open = () => location.pathname.startsWith('/messages/compose') || document.querySelector('#layers [role=dialog][aria-modal=true]');
        if (!await until(open, 4000)) throw new Error('X did not open its chats.');
        shown();
        // The graph goes below X's layer with the window, and the rest of X's page is hidden.
        const hid = []; for (let x = document.querySelector('#layers'); x && x !== document.body; x = x.parentElement) for (const y of x.parentElement.children) if (y !== x && y !== host && y.style) { hid.push([y, y.style.visibility]); y.style.visibility = 'hidden'; }
        host.style.zIndex = hid.length ? -1 : ''; host.style.display = hid.length ? '' : 'none'; host.inert = true;
        try { let gone = 0; while (!closed && gone < 3) { await sleep(150); gone = open() ? 0 : gone + 1; } } finally { host.inert = false; host.style.zIndex = host.style.display = ''; for (const [y, v] of hid) y.style.visibility = v; }
      });
      if (!closed) toGraph();
    } catch (e) { if (!closed) tell(button, `${e.message} Copy the link instead.`); }
  }

  // Shows the change at once, and takes it back if X does not accept it.
  const ACTS = { like: ['liked', 'likes'], repost: ['reposted', 'reposts'], bookmark: ['bookmarked', 'bookmarks'] };
  async function act(n, kind) {
    if (!cookie('ct0')) { setStatus('Sign in to X first.'); return; }
    const [flag, number] = ACTS[kind], busy = n.acting ||= new Set();
    const set = v => { if (!!n[flag] === v) return; n[flag] = v; n[number] = Math.max(0, (n[number] || 0) + (v ? 1 : -1)); n.showCounts(); };
    let done = !!n[flag];
    set(!done);
    if (busy.has(kind)) return; // The loop below sees the new state when the first change is finished.
    busy.add(kind);
    try {
      while (!!n[flag] !== done) { const on = !done; await actOnX(n, kind, on); done = on; }
      savePosts();
    } catch (e) { set(done); setStatus(e.message); return e; } finally { busy.delete(kind); }
  }
  function makeCard(n) {
    if (n.draft) return makeDraft(n);
    if (n.missing) return el('div', { className: 'card gone' }, 'This post is not available.');
    return el('div', { className: 'card' },
      el('div', { className: 'who' }, ...author(n), el('span', { className: 'time' }, n.quote && 'Quote · ', away(postUrl(n), { 'aria-label': `Open the post on X, ${when(n.time)}` }, when(n.time) || 'Open'))),
      ...(n.text ? textBox(n, 'text') : []), n.card && linkCard(n.card),
      n.media.length > 0 && mediaBox(n),
      n.quoted && quoteCard(n.quoted, n),
      makeFoot(n));
  }

  // ---------- Notes ----------
  // A small version of Marginer: the user selects a passage in a post and writes a note, also with pictures. Reply and Quote then start
  // with each passage as "> passage" and its note below. The note stays on the post, and the two stay the same: a change of one changes the other.
  // Nothing but the text connects them: the paragraph below "> passage" in a draft is the note. The notes go away when their draft is sent.
  const notes = new Map(); // Post ID -> [{ from, to, text, note, images }]. The numbers are places in the text of the card.
  const isEmpty = x => !x.note.trim() && !x.images.length;
  const saveNotes = id => { const l = notes.get(id) || []; return saveDraft({ id: `note-${id}`, notes: l }, !l.length); }; // They are in the store of the drafts, which can hold pictures.
  const textOf = n => n?.el?.querySelector(':scope > .text, :scope > .said');
  let jot = null; // The open note: { n, item, box, input }.
  // The text nodes of an element, each with the place of its start and of its end in the whole text.
  function* textNodes(box) { const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); let at = 0; for (let t; t = walk.nextNode();) yield [t, at, at += t.length]; }
  // The place in the text of `box` of a point that the browser gives as a node and a number.
  const placeIn = (box, node, k) => { const r = document.createRange(); r.setStart(box, 0); r.setEnd(node, k); return r.toString().length; };
  function rangeOf(box, from, to) {
    const r = document.createRange(); let started = false;
    for (const [t, at, end] of textNodes(box)) {
      if (!started && from < end) { r.setStart(t, from - at); started = true; }
      if (started && to <= end) { r.setEnd(t, to - at); return r; }
    }
    return null;
  }
  // The browser paints marks on ranges of text, without elements. `CSS` is the style text here, so this needs `window.CSS`.
  const putMarks = (name, ranges = []) => { const marks = window.CSS?.highlights; if (marks) ranges.length ? marks.set(`tweet-graph-${name}`, new Highlight(...ranges)) : marks.delete(`tweet-graph-${name}`); };
  function paintNotes() {
    const ranges = [];
    for (const [id, list] of notes) { const box = textOf(nodes.get(id)); if (box) for (const x of list) { if (box.textContent.slice(x.from, x.to) !== x.text) continue; const r = rangeOf(box, x.from, x.to); if (r) ranges.push(r); } }
    putMarks('note', ranges); const now = jot && rangeOf(textOf(jot.n), jot.item.from, jot.item.to); putMarks('note-open', now ? [now] : []);
  }
  // The passages that a text quotes: lines that start with ">", and words between quotation marks. An ellipsis splits a passage.
  function quotesIn(text) {
    const lines = (text.match(/^>.*(?:\n>.*)*/gm) || []).map(q => q.replace(/^>[ \t]?/gm, '')), marks = [...text.replace(/^>.*$/gm, '').matchAll(/“([^”]+)”|"([^"]+)"|«([^»]+)»/g)].map(m => m[1] || m[2] || m[3]);
    return [...lines, ...marks].flatMap(q => q.split(/…|\.{3,}/)).map(q => plain(q).text.trim()).filter(q => q.length > 3);
  }
  // Lower case, straight quotation marks and single spaces, with the place of each character in the original text.
  function plain(t) {
    let text = ''; const at = [];
    for (let i = 0; i < t.length; i++) { const c = /\s/.test(t[i]) ? ' ' : /[‘’]/.test(t[i]) ? "'" : /[“”]/.test(t[i]) ? '"' : t[i].toLowerCase()[0]; if (c !== ' ' || !text.endsWith(' ')) { text += c; at.push(i); } }
    return { text, at };
  }
  // Marks in a post what its drafts quote, and what the selected reply quotes. Quotes of all replies at once would be too much.
  function paintQuotes() {
    const ranges = [], letter = /[\p{L}\p{N}]/u;
    for (const n of new Set([...drafts.keys(), selected].map(id => nodes.get(id)))) {
      const p = n && postOf(n);
      const box = textOf(p), list = box && !p.draft ? quotesIn(n.draft ? n.draft.text : n.text) : []; if (!list.length) continue;
      const { text, at } = plain(box.textContent);
      for (const q of list) for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) {
        const z = i + q.length; if ((letter.test(q[0]) && letter.test(text[i - 1] || '')) || (letter.test(q.at(-1)) && letter.test(text[z] || ''))) continue; // Only whole words.
        const from = at[i], to = at[z - 1] + 1, x = rangeOf(box, from, to); if (x && !notes.get(p.id)?.some(y => y.from < to && y.to > from)) ranges.push(x); break; // A note already has its mark.
      }
    }
    putMarks('quote', ranges);
  }
  function removeNote(n, item) {
    draftPictures(n, item, l => item.images.forEach(f => dropPicture(l, f)));
    for (const d of draftsOf(n)) { const t = d.draft.text, f = findNote(t, item); if (f) setDraft(d, t.slice(0, f.a) + t.slice(f.e).trimStart()); }
    const l = (notes.get(n.id) || []).filter(x => x !== item); if (l.length) notes.set(n.id, l); else notes.delete(n.id); }
  const asQuote = x => x.text.split('\n').map(l => `> ${l}`.trimEnd()).join('\n');
  // Finds the passage of a note in the text of a draft: the passage is from `a` to `m`, and the note from `c` to `e`.
  function findNote(t, x) {
    const h = asQuote(x); let a = -1; do a = t.indexOf(h, a + 1); while (a >= 0 && ((a && t[a - 1] !== '\n') || !/^(\n|$)/.test(t.slice(a + h.length))));
    if (a < 0) return null;
    const m = a + h.length, body = t.slice(m).replace(/^\s+/, ''), c = t.length - body.length;
    if (!body) return { a, m, c, e: c };
    if (body[0] === '>') return { a, m, c: m, e: m };
    // A note can have several paragraphs. The draft then has as many.
    let end = body.search(/\n\s*>|\s*$/), k = x.note.trim().split(/\n\s*\n/).length;
    for (const b of body.matchAll(/\n\s*\n/g)) if (!--k) { end = Math.min(end, b.index); break; }
    return { a, m, c, e: c + end };
  }
  const postOf = n => { let p = nodes.get(n.parent); while (p?.draft) p = nodes.get(p.parent); return p; }; // A later draft of a chain answers the same post.
  const draftsOf = n => [...drafts.keys()].map(id => nodes.get(id)).filter(d => d && postOf(d) === n);
  function setDraft(n, text) { const d = n.draft; if (d.text === text) return; d.text = text; saveDraft(d); if (n.box) { n.box.input.value = text; n.resize(); n.showLabel(); } }
  // Changes a note, and the drafts that have its passage.
  function setNote(n, x, note) {
    const at = draftsOf(n).map(d => [d, findNote(d.draft.text, x)]); x.note = note; note = note.trim();
    for (const [d, f] of at) if (f) { const t = d.draft.text; setDraft(d, t.slice(0, f.m) + (note && `\n\n${note}`) + t.slice(f.e)); }
  }
  // A new passage goes into the draft that already has passages of this post, or into an empty one, in the order of the post.
  function addToDraft(n, x) {
    const others = notes.get(n.id).filter(y => y !== x), d = draftsOf(n).findLast(d => !d.draft.text.trim() || others.some(y => findNote(d.draft.text, y))); if (!d) return;
    const t = d.draft.text, near = others.map(y => [y, findNote(t, y)]).filter(y => y[1]).sort((a, b) => a[1].a - b[1].a), next = near.find(y => y[0].from > x.from)?.[1], last = near.at(-1)?.[1];
    setDraft(d, next ? `${t.slice(0, next.a)}${asQuote(x)}\n\n${t.slice(next.a)}` : last ? `${t.slice(0, last.e).trimEnd()}\n\n${asQuote(x)}${t.slice(last.e) || '\n\n'}` : `${asQuote(x)}\n\n`);
  }
  // The user wrote in the draft.
  function readDraft(n) {
    const p = postOf(n); let changed = false;
    for (const x of notes.get(p?.id) || []) { const f = findNote(n.draft.text, x), t = f && n.draft.text.slice(f.c, f.e); if (f && t !== x.note.trim()) { x.note = t; changed = true; if (jot?.item === x) jot.input.value = t; } }
    if (changed) saveNotes(p.id);
  }
  const samePicture = (a, b) => a === b || (a.size === b.size && a.type === b.type && a.lastModified === b.lastModified); // The browser gives new objects after a reload.
  function dropPicture(list, file) { const i = list.findIndex(f => samePicture(f, file)); if (i >= 0) list.splice(i, 1); return i >= 0; }
  function draftPictures(n, x, change) { for (const d of draftsOf(n)) if (findNote(d.draft.text, x)) { change(d.draft.images); saveDraft(d.draft); d.box?.showPics(); if (d.el) remeasure(d); } }
  // A passage that a draft quotes gets its note back: for a draft from an older version, or a passage that the user typed.
  function notesFromDraft(n) {
    const p = postOf(n), box = !p?.draft && textOf(p); if (!box) return;
    const t = n.draft.text, all = box.textContent; let fresh = false;
    for (const m of t.matchAll(/^>.*(?:\n>.*)*/gm)) {
      const said = m[0].replace(/^>[ \t]?/gm, '').trim(), from = said ? all.indexOf(said) : -1, to = from + said.length, list = notes.get(p.id) || [];
      if (from < 0 || list.some(x => x.from < to && x.to > from)) continue;
      const x = { from, to, text: said, note: '', images: [] }, f = findNote(t, x); if (!f) continue;
      const end = t.slice(f.c).search(/\n\s*>|\s*$/); x.note = f.e > f.c ? t.slice(f.c, f.c + end) : ''; // All paragraphs up to the next passage.
      notes.set(p.id, [...list, x]); fresh = true;
    }
    if (fresh) { saveNotes(p.id); paintNotes(); paintQuotes(); }
  }
  // The start of a draft: the notes that no other draft has.
  function takeNotes(n) {
    closeJot();
    const list = (notes.get(n.id) || []).filter(x => !draftsOf(n).some(d => findNote(d.draft.text, x))).sort((a, b) => a.from - b.from);
    const text = list.map(x => `${asQuote(x)}${x.note.trim() ? `\n\n${x.note.trim()}` : ''}`).join('\n\n') + (list.length && !list.at(-1).note.trim() ? '\n\n' : '');
    return { text, images: list.flatMap(x => x.images).slice(0, 4) };
  }
  // The pasted pictures of a note or a draft, each with a button that removes it.
  const freePics = box => { for (const i of box.querySelectorAll('img')) URL.revokeObjectURL(i.src); };
  function fillPics(box, images, remove) {
    freePics(box);
    box.replaceChildren(...images.map((file, i) => el('div', {},
      el('button', { className: 'look', 'aria-label': `Show picture ${i + 1}`, onclick: () => { const all = [...box.querySelectorAll('img')].map(x => ({ src: x.src, blob: true })); openPreview(all, all[i]); } }, el('img', { src: URL.createObjectURL(file), alt: `Picture ${i + 1}`, draggable: false })),
      el('button', { 'aria-label': `Remove picture ${i + 1}`, onclick: () => remove(file, i) }, icon('x')))));
    box.hidden = !images.length;
  }
  function closeJot() {
    if (!jot) return;
    const { n, item, box } = jot; jot = null; box.remove();
    freePics(box);
    saveNotes(n.id); paintNotes();
  }
  // The note stands beside the post, so that the text and the buttons of the post stay free.
  function placeJot() {
    const r = jot && rangeOf(textOf(jot.n), jot.item.from, jot.item.to); if (!r) return;
    const at = r.getBoundingClientRect(), p = pane.getBoundingClientRect(), v = view.getBoundingClientRect(), k = jot.n.el.getBoundingClientRect(), b = jot.box, w = b.offsetWidth, h = b.offsetHeight;
    const right = k.right + 8 + w <= p.right - 8, left = k.left - 8 - w >= p.left + 8, clamp = (x, a, z) => Math.max(a, Math.min(x, z));
    const x = right ? k.right + 8 : left ? k.left - 8 - w : clamp(at.left, p.left + 8, p.right - w - 8), y = right || left ? at.top - 8 : at.bottom + 8 + h > p.bottom - 8 ? at.top - h - 8 : at.bottom + 8;
    b.style.left = `${x - p.left}px`; b.style.top = `${clamp(y, v.top + 4, p.bottom - h - 8) - p.top}px`;
  }
  // The emoji at the start of a note are its reactions, as in Marginer. The row shows the ones that the user takes most.
  const FACES = '👍🏼 🤔 🙏🏼 👌🏼 😲 ❤️ 😅 💪🏼'.split(' '), MORE = '😂 🤣 🥹 😍 🥰 😊 😎 🤩 🥳 🫨 🤯 😮 🙃 😬 😕 😢 😭 😡 🤨 🙄 😴 🤓 🫡 🤝 👏🏼 🙌🏼 👎🏼 ✌🏼 🤞🏼 👀 🧠 💡 🔥 ✨ 🎉 💯 ✅ ❌ ❓ ❗ ⭐ 🚀 🎯 📌 🌱 ☀️ 🌈 🍿 ☕ 💀 🤖 👑'.split(' ');
  const faceUse = kept('emoji') || {};
  const START = /^(?:\p{Extended_Pictographic}(?:[\ufe0f\u{1f3fb}-\u{1f3ff}]|\u200d\p{Extended_Pictographic})*\s*)+/u;
  const cut = t => { const m = t.match(START)?.[0] || ''; return [m.match(/\p{Extended_Pictographic}(?:[\ufe0f\u{1f3fb}-\u{1f3ff}]|\u200d\p{Extended_Pictographic})*/gu) || [], t.slice(m.length)]; };
  // `peek` is for a pointer over a passage: the note shows, and goes away with the pointer. A click keeps it.
  function openJot(n, item, peek = false) {
    closeJot();
    const grow = () => { input.style.height = '24px'; input.style.height = `${Math.min(220, input.scrollHeight)}px`; placeJot(); };
    const changed = () => { setNote(n, item, input.value); saveNotes(n.id); grow(); showFaces(); };
    const addPictures = files => {
      const room = 4 - notes.get(n.id).reduce((q, x) => q + x.images.length, 0);
      const fresh = files.slice(0, room); item.images.push(...fresh); draftPictures(n, item, l => l.push(...fresh.slice(0, 4 - l.length))); say.textContent = files.length > room ? 'A post can have 4 pictures.' : ''; say.hidden = !say.textContent;
      saveNotes(n.id); showPics();
    };
    const input = el('textarea', { placeholder: 'Comment', 'aria-label': 'Your comment', value: item.note, rows: 1, oninput: changed,
      onkeydown: e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); reply(n); } },
      oncopy: e => { if (input.selectionStart === input.selectionEnd) { e.preventDefault(); e.clipboardData.setData('text/plain', item.text); } }, // Copy still copies the passage.
      onpaste: e => { const files = pastedPictures(e); if (files.length) { e.preventDefault(); addPictures(files); } } });
    const say = el('p', { hidden: true, role: 'status' }), pics = el('div', { className: 'pics' }), faces = el('div', { className: 'faces' }), more = el('div', { className: 'faces', hidden: true });
    const showPics = () => {
      fillPics(pics, item.images, (file, i) => { item.images.splice(i, 1); draftPictures(n, item, l => dropPicture(l, file)); saveNotes(n.id); showPics(); focusOn(input); });
      placeJot();
    };
    const top = [...new Set([...Object.keys(faceUse).sort((a, b) => faceUse[b] - faceUse[a]), ...FACES])].slice(0, 8);
    const face = f => { const on = cut(input.value)[0].includes(f); return el('button', { className: on ? 'on' : '', 'aria-label': f, 'aria-pressed': on, onclick: () => {
      const [list, rest] = cut(input.value), next = on ? list.filter(x => x !== f) : [...list, f];
      if (!on) { faceUse[f] = (faceUse[f] || 0) + 1; kept('emoji', faceUse); }
      input.value = next.join('') + (next.length && rest ? ' ' : '') + rest; changed(); focusOn(input);
    } }, f); };
    const showFaces = () => {
      const used = cut(input.value)[0].filter(f => !top.includes(f)); // An emoji from the full list stands in the row while it is on.
      faces.replaceChildren(...[...used, ...top].slice(0, 8).map(face), el('button', { className: 'more', 'aria-label': 'More emoji', 'aria-expanded': !more.hidden, onclick: () => { more.hidden = !more.hidden; showFaces(); placeJot(); } }, icon(more.hidden ? 'plus' : 'minus')));
      if (!more.hidden) { const at = more.scrollTop; more.replaceChildren(...MORE.filter(f => !top.includes(f)).map(face)); more.scrollTop = at; }
    };
    const file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp', multiple: true, hidden: true, onchange: () => { addPictures([...file.files]); file.value = ''; focusOn(input); } });
    // A second press confirms, so that one wrong press does not lose a comment.
    const drop = el('button', { className: 'drop', 'aria-label': 'Remove the mark and the comment', onclick: () => {
      if (!isEmpty(item) && !drop.classList.contains('sure')) { drop.classList.add('sure'); drop.textContent = 'Remove?'; setTimeout(() => { drop.classList.remove('sure'); drop.replaceChildren(icon('x')); }, 4000); return; }
      removeNote(n, item); closeJot(); toGraph();
    } }, icon('x'));
    const box = el('div', { className: 'jot', role: 'dialog', 'aria-label': 'Comment on the text', onpointerdown: () => { if (jot) jot.peek = false; } }, input, el('div', { className: 'tools' }, el('button', { 'aria-label': 'Add a picture', onclick: () => file.click() }, icon('image')), drop), file, pics, say, faces, more);
    jot = { n, item, box, input, peek }; pane.append(box); showFaces(); showPics(); grow(); paintNotes(); if (!peek) { focusOn(input); input.setSelectionRange(input.value.length, input.value.length); }
  }
  const selection = () => shadow.getSelection ? shadow.getSelection() : getSelection();
  // Looks for a new selection after the pointer goes up.
  function readSelection(n) {
    const box = textOf(n), sel = selection(); if (!box || !sel?.rangeCount || sel.isCollapsed) return;
    const r = sel.getRangeAt(0), all = box.textContent;
    const inside = [r.startContainer, r.endContainer].map(x => box.contains(x)); if (!inside[0] && !inside[1]) return;
    let from = inside[0] ? placeIn(box, r.startContainer, r.startOffset) : 0, to = inside[1] ? placeIn(box, r.endContainer, r.endOffset) : all.length;
    while (from < to && /\s/.test(all[from])) from++; while (to > from && /\s/.test(all[to - 1])) to--;
    if (from >= to) return;
    sel.removeAllRanges();
    const list = notes.get(n.id) || [], same = list.find(x => x.from === from && x.to === to), item = same || { from, to, text: all.slice(from, to), note: '', images: [] };
    if (!same) { notes.set(n.id, [...list, item]); addToDraft(n, item); }
    openJot(n, item);
  }
  // Shows the note of the passage under the pointer. The way from the passage to its note counts as part of it.
  function peekAt(e) {
    if (e.buttons || (!notes.size && !jot) || (jot && !jot.peek)) return;
    const n = notes.size && postAt(e.target), x = n && noteAt(n, e);
    if (x) { if (jot?.item !== x) openJot(n, x, true); return; }
    if (!jot) return;
    const a = jot.box.getBoundingClientRect(), b = rangeOf(textOf(jot.n), jot.item.from, jot.item.to)?.getBoundingClientRect() || a;
    if (e.clientX < Math.min(a.left, b.left) - 2 || e.clientX > Math.max(a.right, b.right) + 2 || e.clientY < Math.min(a.top, b.top) - 2 || e.clientY > Math.max(a.bottom, b.bottom) + 2) closeJot();
  }
  // A click on a marked passage opens its note to write.
  function noteAt(n, e) {
    const box = textOf(n); if (!box) return null;
    return (notes.get(n.id) || []).find(x => [...rangeOf(box, x.from, x.to)?.getClientRects() || []].some(r => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom));
  }

  // ---------- Reply ----------
  // Each draft is its own card below the post that it answers. A post can have several drafts, and a draft can answer a draft.
  // The browser saves drafts with the posts, so that a text is not lost when the graph closes or the tab reloads.
  const drafts = new Map();
  const pastedPictures = e => [...e.clipboardData.files].filter(f => /^image\/(png|jpeg|gif|webp)$/.test(f.type));
  let sending = false;
  async function restoreDrafts() {
    /*NOT FIREFOX*/
    try { // Version 8 kept the notes in localStorage. This moves them. There was no version 8 for Firefox.
      const old = JSON.parse(localStorage.getItem('tweet-graph-notes') || '{}');
      for (const id of Object.keys(old)) if (nodes.has(id)) { notes.set(id, old[id].map(x => ({ images: [], ...x }))); await saveNotes(id); delete old[id]; }
      if (Object.keys(old).length) localStorage.setItem('tweet-graph-notes', JSON.stringify(old)); else localStorage.removeItem('tweet-graph-notes');
    } catch { /* storage is blocked */ }
    /*END*/
    try { for (const d of await asPromise((await store('readonly', 'drafts')).index('root').getAll(rootId))) { if (d.notes) { const id = d.id.slice(5); if (!notes.has(id)) notes.set(id, d.notes); } else if (!drafts.has(d.id)) drafts.set(d.id, d); } } catch { /* nothing is saved */ }
    refresh();
  }
  async function saveDraft(d, remove) {
    try { const s = await store('readwrite', 'drafts'); if (remove) s.delete(d.id); else s.put({ ...d, root: rootId }); } catch { /* the draft stays in this page */ }
  }
  function attachDrafts() {
    for (const d of [...drafts.values()].sort((a, b) => a.made - b.made)) {
      if (!nodes.has(d.id) && nodes.has(d.parent)) nodes.set(d.id, emptyNode(d.id, d.parent, { draft: d, quote: !!d.quote }));
    }
  }
  const draftsBelow = n => n.children.filter(c => c.draft).flatMap(c => [c, ...draftsBelow(c)]);

  function reply(n, quote = false) {
    if (!cookie('ct0')) { setStatus('Sign in to X to reply.'); return; }
    const d = { id: `draft-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, parent: n.id, quote, ...takeNotes(n), made: Date.now() };
    drafts.set(d.id, d); saveDraft(d);
    newDraft = d.id;
    const old = places();
    refresh(n); // The post stays in its place on the screen, and the draft opens below it.
    const draft = nodes.get(d.id);
    reveal(draft);
    const [px, py] = old.get(n) || [n.x, n.y];
    old.set(draft, [px, py + draft.y - n.y]);
    slide(old, n); focusOn(draft.box.input); draft.box.input.setSelectionRange(d.text.length, d.text.length);
  }
  function removeDraft(n) {
    for (const c of n.children) if (c.draft) { c.parent = c.draft.parent = n.parent; saveDraft(c.draft); }
    drafts.delete(n.id); saveDraft(n.draft, true);
    dropNode(n.id); n.el.remove();
  }

  // The account button in X's left menu shows who is signed in.
  function myself() {
    const b = document.querySelector('[data-testid=SideNav_AccountSwitcher_Button]');
    const handle = b?.querySelector('[data-testid^=UserAvatar-Container-]')?.dataset.testid.slice('UserAvatar-Container-'.length) || document.querySelector('[data-testid=AppTabBar_Profile_Link]')?.getAttribute('href')?.slice(1);
    if (!handle) return null;
    const known = [...nodes.values()].find(n => isPost(n) && n.handle.toLowerCase() === handle.toLowerCase());
    // In a narrow window the button has no name, so the graph keeps the last one that it saw.
    const key = `name-${handle}`;
    let name = known?.name || b?.innerText.split('\n').map(t => t.trim()).find(t => t && !t.startsWith('@'));
    if (name) stored(key, name); else name = stored(key);
    return { name: name || `@${handle}`, handle, avatar: known?.avatar || b?.querySelector('img')?.src || '' };
  }
  // Fonts. Markdown makes the first ones: X shows its own bold and italic (Premium), and the others are sent as letters that look like another font.
  // Those are letters of their own in Unicode, so they show in every app. For each font: the first capital, the first small letter and the first digit. A line through or below the text is a sign after each letter.
  const FONTS = { Bold: [0x1d5d4, 0x1d5ee, 0x1d7ec], Italic: [0x1d608, 0x1d622], 'Bold italic': [0x1d63c, 0x1d656, 0x1d7ec], Underline: '\u0332', Strikethrough: '\u0336', Typewriter: [0x1d670, 0x1d68a, 0x1d7f6], 'Serif bold': [0x1d400, 0x1d41a, 0x1d7ce], 'Serif italic': [0x1d434, 0x1d44e], Script: [0x1d4d0, 0x1d4ea], Gothic: [0x1d56c, 0x1d586], Outline: [0x1d538, 0x1d552, 0x1d7d8], Circles: [0x24b6, 0x24d0] };
  const HOLES = { 0x1d455: 'ℎ', 0x1d53a: 'ℂ', 0x1d53f: 'ℍ', 0x1d545: 'ℕ', 0x1d547: 'ℙ', 0x1d548: 'ℚ', 0x1d549: 'ℝ', 0x1d551: 'ℤ' }; // Unicode had these letters before the others.
  const letters = t => t.replace(/[\u{1d400}-\u{1d7ff}ℎℂℍℕℙℚℝℤⒶ-ⓩ]/gu, c => c.normalize('NFKC'));
  // A name, a tag or a link stays as it is, because X would not know it any more.
  const dress = (text, name) => text.split(/((?:^|(?<=\s))[@#]\w+|https?:\/\/\S+)/).map((part, i) => {
    if (i % 2) return part; const f = FONTS[name];
    if (typeof f === 'string') return part.replaceAll(f, '').replace(/[^\n\u0336\u0332\ufe0f\u200d]/gu, c => c + f);
    return letters(part).replace(/[A-Za-z0-9]/g, c => { const k = c < 'A' ? 2 : c < 'a' ? 0 : 1; if (!f[k]) return c; const at = f[k] + c.charCodeAt() - [65, 97, 48][k]; return HOLES[at] || String.fromCodePoint(at); });
  }).join('');
  // Markdown: a pattern, its name, and the length of the sign at each end. A sign opens only at the edge of a word, so snake_case stays as it is. Spans can be in each other.
  const MARKDOWN = [[/`[^`\n]+`/y, 'Typewriter', 1], [/\*\*(?=\S)[^*\n]+?(?<=\S)\*\*/y, 'Bold', 2], [/~~(?=\S)[^~\n]+?(?<=\S)~~/y, 'Strikethrough', 2], [/__(?=\S)(?:[^_\n]|_[^_\n]+_)+?(?<=\S)__(?!\w)/y, 'Underline', 2], [/_(?=[^\s_])[^_\n]*?(?<=\S)_(?!\w)/y, 'Italic', 1], [/\*(?=[^\s*])[^*\n]*?(?<=\S)\*(?!\*)/y, 'Italic', 1]];
  const SIGNS = { Bold: '**', Italic: '_', Underline: '__', Strikethrough: '~~', Typewriter: '`' };
  // Cuts a text into strings and spans: { name, from, to, a, kids }. A line that quotes the post stays as it is.
  function readMarkdown(text, at = 0, inside = false) {
    const out = []; let plain = '', i = 0;
    while (i < text.length) {
      const start = !inside && (!i || text[i - 1] === '\n'); let hit = null;
      if (start && text[i] === '>') { const z = text.indexOf('\n', i), line = text.slice(i, z < 0 ? undefined : z); plain += line; i += line.length; continue; }
      const url = /https?:\/\/\S+|[@#]\w+/y; url.lastIndex = i; const whole = (!i || !/\w/.test(text[i - 1])) && url.exec(text)?.[0]; if (whole) { plain += whole; i += whole.length; continue; }
      if (!i || !/\w/.test(text[i - 1])) for (const [re, name, a] of MARKDOWN) { re.lastIndex = i; const s = re.exec(text)?.[0]; if (!s) continue; const body = s.slice(a, -a); hit = { name, from: at + i, to: at + i + s.length, a, kids: name === 'Typewriter' ? [body] : readMarkdown(body, at + i + a, true) }; i += s.length; break; }
      if (hit) { if (plain) out.push(plain); plain = ''; out.push(hit); } else plain += text[i++];
    }
    if (plain) out.push(plain); return out;
  }
  // The text without the signs, or with letters in place of them (`dressed`), as it goes to X. pasteRich() makes X's own bold and italic of those letters.
  const plainText = (parts, dressed, on = []) => parts.map(p => {
    if (typeof p !== 'string') return plainText(p.kids, dressed, [...on, p.name]); if (!dressed) return p;
    const font = on.includes('Typewriter') ? 'Typewriter' : on.includes('Bold') ? on.includes('Italic') ? 'Bold italic' : 'Bold' : on.includes('Italic') ? 'Italic' : '';
    return ['Underline', 'Strikethrough'].filter(x => on.includes(x)).reduce(dress, font ? dress(p, font) : p);
  }).join('');
  const forX = text => plainText(readMarkdown(text), true);

  // A text field that draws its Markdown. It holds every character of the text, and hides the signs of a span while the caret is not in it or next to it. So a place in the text is one number.
  // It has the names of a <textarea> that the graph uses: value, selectionStart, selectionEnd, setSelectionRange, placeholder, disabled, and the events input and change.
  function richField(value, label) {
    const box = el('div', { className: 'write', role: 'textbox', tabIndex: 0, 'aria-multiline': 'true', 'aria-label': label, spellcheck: true });
    let text = '', spans = [], sel = [0, 0], composing = false, held = false, off = false, past = [], next = [], before = '';
    const get = () => { const s = selection(); if (!s?.rangeCount || !box.contains(s.anchorNode) || !box.contains(s.focusNode)) return null; const r = s.getRangeAt(0), at = (n, k) => Math.min(text.length, placeIn(box, n, k)); return [at(r.startContainer, r.startOffset), at(r.endContainer, r.endOffset)]; };
    // The length of the letter before or after this place. An emoji can be many characters long.
    const letterAt = (at, back) => [...new Intl.Segmenter().segment(back ? text.slice(Math.max(0, at - 40), at) : text.slice(at, at + 40))].at(back ? -1 : 0)?.segment.length || 0;
    const spot = at => { let last = null; for (const [t, from, end] of textNodes(box)) { if (at <= end && !(at === end && t.data === '\n')) return [t, at - from]; last = t; } return last && !text.endsWith('\n') ? [last, last.length] : [box, last ? box.childNodes.length - 1 : 0]; };
    const reveal = () => { for (const s of spans) s.node.classList.toggle('open', shadow.activeElement === box && sel.some(x => x >= s.from && x <= s.to)); };
    const choose = (a, z = a) => { sel = [a, z]; reveal(); if (shadow.activeElement === box) selection().setBaseAndExtent(...spot(a), ...spot(z)); }; // First the signs, and then the caret: the browser moves a caret out of text that does not show.
    const draw = () => {
      spans = []; const lines = t => t.split(/(\n)/).filter(Boolean);
      const make = parts => parts.flatMap(p => { if (typeof p === 'string') return lines(p); const sign = SIGNS[p.name], from = text.slice(p.from, p.from + p.a), node = el('span', { className: `md ${p.name.toLowerCase()}` }, el('i', { className: 'sign' }, from), ...make(p.kids), el('i', { className: 'sign' }, text.slice(p.to - p.a, p.to))); spans.push({ ...p, sign, node }); return node; });
      box.replaceChildren(...make(readMarkdown(text)), ...(text.endsWith('\n') ? [el('br')] : [])); box.classList.toggle('empty', !text);
    };
    const tell = () => box.dispatchEvent(new Event('input'));
    // `kind`: letters that are typed in a short time are one step of the undo, up to a space.
    const put = (t, a, z = a, kind = '') => {
      const top = past.at(-1), now = performance.now(), same = t === text;
      if (!same) { if (kind && top?.kind === kind && now - top.at < 700 && !/\s/.test(t[a - 1] || '')) top.at = now; else { past.push({ text, sel, kind, at: now }); if (past.length > 200) past.shift(); } next = []; }
      text = t; draw(); choose(a, z); if (!same) tell();
    };
    const travel = (from, to) => { const x = from.pop(); if (!x) return; to.push({ text, sel, at: 0 }); text = x.text; draw(); choose(...x.sel); tell(); };
    const write = (x, kind, [a, z] = sel) => put(text.slice(0, a) + x + text.slice(z), a + x.length, undefined, kind);
    const read = () => { const s = get() || sel, t = box.textContent; if (composing) { if (t !== text) { text = t; box.classList.toggle('empty', !t); tell(); } } else put(t, ...s); };
    box.addEventListener('beforeinput', e => {
      if (off) { e.preventDefault(); return; } if (composing || e.isComposing || !e.cancelable) return; // The event "input" then reads what the browser did.
      const type = e.inputType; sel = get() || sel; const [a, z] = sel; e.preventDefault();
      if (type === 'insertText') write(e.data || '', 'type');
      else if (type === 'insertReplacementText' || type === 'insertFromPaste' || type === 'insertFromDrop') { const r = type === 'insertReplacementText' && e.getTargetRanges()[0]; if (r) { selection().setBaseAndExtent(r.startContainer, r.startOffset, r.endContainer, r.endOffset); sel = get() || sel; } write((e.data ?? e.dataTransfer?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n')); }
      else if (type === 'insertParagraph' || type === 'insertLineBreak') write('\n');
      else if (type === 'historyUndo') travel(past, next); else if (type === 'historyRedo') travel(next, past);
      else if (/^delete/.test(type)) {
        const back = /Backward/.test(type); let from = a, to = z;
        if (a === z && /^deleteContent/.test(type)) { const l = letterAt(a, back); if (back) from -= l; else to += l; }
        else if (a === z) { selection().modify('extend', back ? 'backward' : 'forward', /Word/.test(type) ? 'word' : 'lineboundary'); [from, to] = get() || sel; }
        put(text.slice(0, from) + text.slice(to), from, from, 'delete');
      }
    });
    box.addEventListener('input', e => { if (e.isTrusted) { e.stopImmediatePropagation(); read(); } }); box.addEventListener('compositionstart', () => { composing = true; }); box.addEventListener('compositionend', () => { composing = false; read(); });
    for (const type of ['copy', 'cut']) box.addEventListener(type, e => { const [a, z] = get() || sel; if (a === z) return; e.preventDefault(); e.clipboardData.setData('text/plain', text.slice(a, z)); if (type === 'cut' && !off) put(text.slice(0, a) + text.slice(z), a); });
    box.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      // The browser's arrows go over hidden signs, so left and right count on the text.
      if (!composing && /^arrow(left|right)$/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const s = selection(), g = get(); if (!g) return; sel = g; const back = k === 'arrowleft'; if (!e.shiftKey && g[0] !== g[1]) return;
        const at = Math.min(text.length, placeIn(box, s.focusNode, s.focusOffset)), l = letterAt(at, back), to = back ? at - l : at + l;
        e.preventDefault(); if (e.shiftKey) s.extend(...spot(to)); else choose(to); return;
      }
      if (composing || !(e.metaKey || e.ctrlKey) || e.altKey || off) return; const f = { b: 'Bold', i: 'Italic', u: 'Underline', e: 'Typewriter', x: e.shiftKey && 'Strikethrough' }[k];
      if (k === 'z' || k === 'y') { e.preventDefault(); if (k === 'y' || e.shiftKey) travel(next, past); else travel(past, next); } else if (k === 'a') { e.preventDefault(); choose(0, text.length); } else if (f) { e.preventDefault(); box.setFont(f); }
    });
    // During a press, the signs wait for the release. The words would move under the pointer.
    const follow = () => { if (!box.isConnected) { document.removeEventListener('selectionchange', follow); return; } const s = !composing && shadow.activeElement === box && get(); if (!s || (s[0] === sel[0] && s[1] === sel[1])) return; sel = s; if (!held) reveal(); };
    box.addEventListener('pointerdown', () => { held = true; window.addEventListener('pointerup', () => setTimeout(() => { held = false; const s = get(); if (s) { sel = s; reveal(); } }), { once: true }); });
    box.addEventListener('focus', () => { before = text; document.addEventListener('selectionchange', follow); setTimeout(() => { const s = get(); if (s && !held) sel = s; if (!held) reveal(); }); });
    box.addEventListener('blur', () => { document.removeEventListener('selectionchange', follow); reveal(); if (before !== text) box.dispatchEvent(new Event('change')); });
    // Works on the marked text, or on the word at the caret. The same font a second time takes it away, and Regular takes all fonts away.
    box.setFont = name => {
      focusOn(box); let [a, z] = sel; const word = c => /[^\s]/.test(c || ''); const list = name === 'Bold italic' ? ['Bold', 'Italic'] : [name];
      if (a === z && SIGNS[list[0]]) {
        const s = spans.filter(s => list.includes(s.name) && a >= s.from && a <= s.to), sign = list.map(x => SIGNS[x]).join(''), end = [...sign].reverse().join('');
        if (!s.length && text.slice(a - sign.length, a) === sign && text.startsWith(end, a)) { put(text.slice(0, a - sign.length) + text.slice(a + end.length), a - sign.length); return; }
        if (s.length && a === s[0].to - s[0].a) { choose(s[0].to); return; } // At the end of the words: go out of the span.
        if (!s.length && !word(text[a - 1]) && !word(text[a])) { put(text.slice(0, a) + sign + end + text.slice(a), a + sign.length); return; }
      }
      if (a === z) { while (word(text[a - 1])) a--; while (word(text[z])) z++; } while (a < z && !word(text[a])) a++; while (z > a && !word(text[z - 1])) z--; if (a === z) return;
      if (name === 'Regular') { for (const s of spans) if (s.from < z && s.to > a) { a = Math.min(a, s.from); z = Math.max(z, s.to); } const t = letters(plainText(readMarkdown(text.slice(a, z), 0, true))).replace(/[\u0336\u0332]/g, ''); put(text.slice(0, a) + t + text.slice(z), a, a + t.length); return; }
      if (!SIGNS[list[0]]) { const said = text.slice(a, z), now = dress(said, name), t = now === said ? letters(said) : now; put(text.slice(0, a) + t + text.slice(z), a, a + t.length); return; }
      const around = x => spans.find(s => s.name === x && s.from <= a && s.to >= z), off = list.every(around);
      for (const x of list) {
        const m = SIGNS[x], k = m.length, on = off && around(x);
        if (on) { const s = on; put(text.slice(0, s.from) + text.slice(s.from + s.a, s.to - s.a) + text.slice(s.to), Math.max(s.from, a - s.a), Math.min(s.to - 2 * s.a, Math.max(s.from, z - s.a))); [a, z] = sel; continue; }
        if (around(x)) continue;
        // Each line gets its own signs, and a quoted line gets none.
        let out = '', from = null, at = a; for (const line of text.slice(a, z).split(/(\n)/)) { const quoted = text[text.lastIndexOf('\n', at - 1) + 1] === '>', body = line.trim(), i = line.indexOf(body); at += line.length; if (!body || quoted) { out += line; continue; } out += line.slice(0, i) + m; from ??= a + out.length; out += body + m + line.slice(i + body.length); }
        if (from === null) return; const end = a + out.length - (out.endsWith(m) ? k : 0); put(text.slice(0, a) + out + text.slice(z), from, end); [a, z] = sel;
      }
    };
    Object.defineProperties(box, {
      value: { get: () => text, set: t => { if (t === text) return; text = t; past = []; next = []; draw(); sel = sel.map(x => Math.min(x, t.length)); if (shadow.activeElement === box) choose(...sel); } },
      selectionStart: { get: () => (get() || sel)[0] }, selectionEnd: { get: () => (get() || sel)[1] },
      placeholder: { get: () => box.dataset.hint, set: t => { box.dataset.hint = t; } }, disabled: { get: () => off, set: x => { off = x; box.contentEditable = x ? 'false' : 'plaintext-only'; } },
    });
    box.setSelectionRange = choose; box.disabled = false; text = value; draw(); return box;
  }
  function openFonts(input, button) {
    if (shutMenu(button)) return;
    const keys = { Bold: '⌘B', Italic: '⌘I', Underline: '⌘U', Strikethrough: '⌘⇧X', Typewriter: '⌘E' }, look = { Regular: 'Regular', Bold: el('b', {}, 'Bold'), Italic: el('em', {}, 'Italic'), 'Bold italic': el('b', {}, el('em', {}, 'Bold italic')), Underline: el('u', {}, 'Underline'), Strikethrough: el('s', {}, 'Strikethrough'), Typewriter: el('code', {}, 'Typewriter') };
    menu = el('div', { className: 'menu fonts', role: 'menu', 'aria-label': 'Font', onpointerdown: e => e.preventDefault() }, ...['Regular', ...Object.keys(FONTS)].map(name => el('button', { role: 'menuitem', 'aria-label': name, onclick: () => { closeMenu(); input.setFont(name); } }, look[name] || dress(name, name), keys[name] && el('i', {}, keys[name]))));
    menu.from = button; pane.append(menu); const p = pane.getBoundingClientRect(), b = button.closest('.card').getBoundingClientRect(), right = b.right - p.left + 8, left = b.left - p.left - menu.offsetWidth - 8; // Beside the card, so that the text stays free.
    menu.style.left = `${right + menu.offsetWidth < p.width - 8 || left < 8 ? Math.min(right, p.width - menu.offsetWidth - 8) : left}px`; menu.style.top = `${Math.max(view.offsetTop + 8, Math.min(b.top - p.top, p.height - menu.offsetHeight - 8))}px`;
  }
  // The report shows before the user copies it. Nothing leaves the browser by itself.
  function openReport([text, short], button) {
    if (shutMenu(button)) return;
    const copy = el('button', { onclick: async () => { try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch { getSelection().selectAllChildren(pre); copy.textContent = 'Not allowed'; } } }, 'Copy'), pre = el('pre', { tabIndex: 0 }, text);
    menu = el('div', { className: 'menu why report', role: 'dialog', 'aria-label': 'Problem report' }, el('b', {}, 'Problem report'), el('p', {}, 'It does not contain your text, your name or the post. Report on X opens a public reply with a short version, which you can change before you post it.'), pre,
      el('div', { className: 'row' }, copy, away(`${answerTo(BUG_POST)}&text=${encodeURIComponent(short)}`, { className: 'go' }, 'Report on X')));
    menu.from = button; pane.append(menu); const p = pane.getBoundingClientRect(), b = button.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(b.right - p.left + 8, p.width - menu.offsetWidth - 8))}px`; menu.style.top = `${Math.max(view.offsetTop + 8, Math.min(b.top - p.top, p.height - menu.offsetHeight - 8))}px`;
  }
  function makeDraft(n) {
    const d = n.draft;
    const input = richField(d.text, 'Your reply');
    const pics = el('div', { className: 'pics' }), note = el('div', { className: 'note', role: 'status', hidden: true });
    const go = el('button', { className: 'go', onclick: () => post(false) }, 'Post');
    const all = el('button', { onclick: () => post(true) });
    const more = el('button', { onclick: () => reply(n) }, icon('plus'), 'Add');
    const font = el('button', { className: 'aa', 'aria-label': 'Font', 'aria-haspopup': 'menu', onpointerdown: e => e.preventDefault(), onclick: () => openFonts(input, font) }, icon('type'));
    const discard = el('button', { onclick: () => {
      // A second press confirms, so that one wrong press does not lose a text.
      if ((d.text.trim() || d.images.length) && discard.textContent === 'Discard') { discard.textContent = 'Discard it?'; setTimeout(() => { discard.textContent = 'Discard'; }, 4000); return; }
      const up = nodes.get(n.parent), old = places(); removeDraft(n); refresh(up); slide(old, up); toGraph();
    } }, 'Discard');
    const me = myself();
    const title = me ? [...author(me), el('span', { className: 'time' }, d.quote ? 'Quote draft' : 'Draft')] : [el('span', { className: 'tag' }, 'Draft')];
    const quoted = d.quote && nodes.get(n.parent);
    const box = el('div', { className: 'box' }, input, pics, quoted && quoteCard(quoted, n), note, el('div', { className: 'row' }, more, font, discard, all, go));
    box.input = input;
    n.box = box;
    n.buttons = () => {
      const below = draftsBelow(n).length, up = nodes.get(n.parent);
      go.hidden = !!up?.draft; go.disabled = sending || !(d.text.trim() || d.images.length);
      all.hidden = !below || !!up?.draft; all.textContent = `Post all ${below + 1}`; all.disabled = go.disabled;
      discard.disabled = more.disabled = input.disabled = sending;
      input.placeholder = d.quote ? 'Add a comment' : up?.draft ? 'Continue your reply' : `Reply to @${up?.handle || ''}`;
    };
    n.say = (text, report) => {
      const b = report && el('button', { 'aria-haspopup': 'dialog', onclick: () => openReport(report, b) }, 'Report');
      note.replaceChildren(text, ...(b ? [' ', b] : [])); note.hidden = !text; remeasure(n);
    };
    const resize = () => { input.style.height = 'auto'; input.style.height = `${input.scrollHeight + 2}px`; remeasure(n);
      // Keeps the end of the text in the view while the user writes there.
      const low = camera.y + (n.y + n.h) * camera.s + 12 - view.clientHeight; if (low > 0 && input.selectionEnd === input.value.length && shadow.activeElement === input) { camera.y -= low; applyCamera(); } else if (shadow.activeElement === input && camera.y + (n.y + n.h) * camera.s < 60) reveal(n); };
    const showPics = () => fillPics(pics, d.images, (file, i) => {
      if (sending) return;
      d.images.splice(i, 1); const p = postOf(n); for (const x of notes.get(p?.id) || []) if (findNote(d.text, x) && dropPicture(x.images, file)) saveNotes(p.id);
      saveDraft(d); showPics(); remeasure(n);
    });
    // The label of the draft changes while the user writes.
    n.showLabel = () => {
      n.el?.querySelector(':scope > .who > .does')?.remove(); if (!n.el || !kindsOn || !handNet || !d.text.trim()) { n.el?.classList.remove('tone'); return; }
      const r = handNet(wordsOf(n)), k = guess(r); n.el.classList.toggle('tone', !!k.sounds); if (k.sounds) n.el.style.setProperty('--tone', `var(--${k.sounds})`);
      n.el.querySelector(':scope > .who').append(labelIcon(n, k));
    };
    let timer = 0;
    input.addEventListener('input', () => { d.text = input.value; readDraft(n); paintQuotes(); clearTimeout(timer); timer = setTimeout(() => drafts.has(d.id) && saveDraft(d), 300); resize(); clearTimeout(reading); reading = setTimeout(n.showLabel, 250); });
    let reading = 0;
    input.addEventListener('change', () => notesFromDraft(n)); // The user left the draft.
    input.addEventListener('paste', e => {
      const files = pastedPictures(e);
      if (!files.length) return;
      e.preventDefault();
      const room = 4 - d.images.length;
      d.images.push(...files.slice(0, room)); saveDraft(d); showPics();
      n.say(files.length > room ? 'A post can have 4 pictures.' : '');
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !go.hidden) { e.preventDefault(); post(false); }
      if (e.key === 'Escape' && menu) { e.stopPropagation(); closeMenu(); return; }
      if (e.key === 'Escape') { e.stopPropagation(); toGraph(); }
    });
    showPics(); box.showPics = showPics;
    n.resize = resize;
    return el('div', { className: 'card draft' }, el('div', { className: 'who' }, ...title), box);

    async function post(chain) {
      if (sending || go.disabled) return;
      const list = chain ? [n, ...draftsBelow(n)] : [n];
      const empty = list.find(x => !x.draft.text.trim() && !x.draft.images.length);
      if (empty) { empty.say('This draft is empty.'); select(empty.id); return; }
      const from = postOf(n); closeJot(); sending = true; refresh();
      for (const [i, x] of list.entries()) {
        x.say(list.length > 1 ? `Posting ${i + 1} of ${list.length}…` : 'Posting…');
        let sent = null, problem = '', report = '';
        try { sent = await sendReply(x.parent, forX(x.draft.text.trim()), x.draft.images, x.draft.quote ? nodes.get(x.parent)?.handle || '?' : null); } catch (e) { problem = e.message; report = e.report; }
        // Stops at the first problem. The later drafts stay as they are.
        if (!sent) { sending = false; refresh(); x.say(problem, report); if (!closed) focusOn(x.box.input); return; }
        const up = nodes.get(x.parent);
        addPosts([{ ...sent, parent: x.parent, mine: true, quote: !!x.draft.quote }]);
        if (up && x.draft.quote) up.quotes = (up.quotes || 0) + 1;
        else if (up) { up.replies++; up.checked = up.replies; }
        for (const c of x.children) if (c.draft) { c.parent = c.draft.parent = sent.id; saveDraft(c.draft); }
        drafts.delete(x.id); saveDraft(x.draft, true); dropNode(x.id); x.el.remove();
        const left = notes.get(from?.id), rest = left?.filter(y => !findNote(x.draft.text, y)); // The notes in the sent text are done.
        if (left && rest.length < left.length) { if (rest.length) notes.set(from.id, rest); else notes.delete(from.id); saveNotes(from.id); }
        refresh(up); savePosts();
      }
      sending = false; refresh();
    }
  }
  function remeasure(n) { if (n.el) n.h = measure(n); refresh(n); } // The post stays in its place on the screen.

  // Only one task at a time can move X's page behind the graph. Each one returns the page to the first post.
  let working = 0, pageQueue = Promise.resolve(), replyWaits = false;
  const until = async (test, ms) => { const end = Date.now() + ms; let v; while (!(v = test()) && Date.now() < end) await sleep(20); return v; };
  function withPage(task) {
    const result = pageQueue.then(async () => {
      working++;
      const home = location.href, scroll = scrollY, focus = shadow.activeElement;
      const entry = window.navigation?.currentEntry?.key;
      const atHome = () => location.href === home && (!entry || window.navigation.currentEntry.key === entry);
      stayUntil = Infinity;
      // A spare entry with the same address. If X goes back twice, the page is still on this thread and does not load again.
      history.pushState(history.state, '', home);
      try { return await task(home); } finally {
        // X can go back by itself. This waits for that first, and then goes to one exact entry. A second step back could leave the page.
        await until(() => location.href === home, 400);
        await sleep(100);
        if (!atHome()) {
          if (entry) window.navigation.traverseTo(entry).finished?.catch(() => {}); else history.back();
          await until(atHome, 3000);
        }
        await sleep(300);
        scrollTo(0, scroll);
        stayUntil = Date.now() + 5000; working--;
        if (!closed && !shadow.activeElement) focusOn(focus?.isConnected && !focus.disabled ? focus : pane);
      }
    });
    pageQueue = result.catch(() => {});
    return result;
  }
  // While the page works behind the graph, and 5 seconds longer, X may not reload the tab or leave it.
  let stayUntil = 0;
  const onNavigate = e => {
    if (Date.now() > stayUntil || !e.cancelable || e.userInitiated || (e.navigationType !== 'reload' && new URL(e.destination.url).origin === location.origin && e.destination.sameDocument)) return;
    if (e.canIntercept && e.navigationType === 'push' && e.hashChange) return;
    e.preventDefault();
    stored('stopped', `${new Date().toISOString()} ${e.navigationType}`);
  };
  window.navigation?.addEventListener('navigate', onNavigate);
  function openInPage(path, state = {}) {
    history.pushState({ key: Math.random().toString(36).slice(2, 8), state }, '', path);
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  }
  // The posts with this ID on X's own page.
  const onPage = id => [...document.querySelectorAll('article[data-testid=tweet]')].filter(a => a.querySelector(`a[href$="/status/${id}"] time`));
  // Calls onSend before each of X's own requests, and onDone with the answer. The request stops if onSend returns false.
  function watchRequests(onSend, onDone) {
    const xhr = XMLHttpRequest.prototype, { open, send } = xhr, urls = new WeakMap();
    xhr.open = function (method, url) { urls.set(this, String(url)); return open.apply(this, arguments); };
    xhr.send = function (body) {
      const url = urls.get(this) || '';
      if (onSend(url, body) === false) { this.abort(); return; }
      this.addEventListener('load', () => { let json = null; try { json = typeof this.response === 'string' ? JSON.parse(this.response) : this.response; } catch { /* not JSON */ } onDone(url, json); });
      this.addEventListener('error', () => onDone(url, null));
      return send.apply(this, arguments);
    };
    return () => Object.assign(xhr, { open, send });
  }

  // X's own button does the work, on the post's page behind the graph. The request stops if it is for another post.
  async function actOnX(n, kind, on) {
    const ids = { like: ['like', 'unlike'], repost: ['retweet', 'unretweet'], bookmark: ['bookmark', 'removeBookmark'] }[kind];
    const [want, opposite] = on ? ids : [ids[1], ids[0]];
    const names = /\/(?:FavoriteTweet|UnfavoriteTweet|CreateRetweet|DeleteRetweet|CreateBookmark|DeleteBookmark)\b/;
    replyWaits = true;
    return withPage(async () => {
      replyWaits = false;
      let answer, requests = 0, wrong = false, over = false;
      const post = () => { const all = onPage(n.id); return all.length === 1 ? all[0] : null; };
      const button = id => post()?.querySelector(`[data-testid=${id}]`);
      const unwatch = watchRequests((url, body) => {
        if (!names.test(url)) return true;
        let target; try { const v = JSON.parse(body).variables; target = v.tweet_id || v.source_tweet_id; } catch { /* not readable */ }
        requests++;
        if (!over && requests === 1 && target === n.id) return true;
        wrong = true; return false;
      }, (url, json) => { if (names.test(url)) answer = json || {}; });
      try {
        if (!post()) openInPage(`/${n.handle}/status/${n.id}`);
        await until(() => button(want) || button(opposite), 8000);
        const b = button(want);
        if (!b && button(opposite)) return; // X already has this state.
        if (!b) throw Object.assign(new Error('X did not show this post. Nothing changed.'), { next: true });
        if (window.__tweetGraphNoSend) throw new Error('Test: ready to press. Nothing changed.');
        b.click();
        if (kind === 'repost') {
          const confirm = await until(() => document.querySelector(`[data-testid=${on ? 'retweetConfirm' : 'unretweetConfirm'}]`), 3000);
          if (!confirm) throw new Error('X did not show its repost menu. Nothing changed.');
          confirm.click();
        }
        await until(() => answer || wrong, 10000);
        if (wrong) throw new Error('X used a different post, so the graph stopped it.');
        if (!answer) throw new Error('X did not answer. Check the post on X.');
        if (answer.errors?.length || !answer.data) throw new Error(`X refused: ${answer.errors?.[0]?.message || 'no reason given'}`);
      } finally { over = true; unwatch(); }
    });
  }

  // X's own composer sends the reply, behind the graph. So X's code applies its own checks and limits.
  // One call presses X's Reply button at most once, and never tries again.
  // For a quote, `quoteOf` is the handle of the quoted author.
  // The letters of Bold and Italic become X's own bold and italic, which X offers with Premium. X takes no formatting from a paste, only from its own keys.
  // Returns false when X does not take them. Then the text stands in the form with the letters, which look the same.
  async function pasteRich(box, text, paste, took) {
    const lines = text.split('\n').map(line => {
      let out = ''; const runs = [];
      for (const c of line) {
        const p = c.codePointAt(), b = (p >= 0x1d5d4 && p < 0x1d608) || (p >= 0x1d63c && p < 0x1d670) || (p >= 0x1d7ec && p < 0x1d7f6), i = p >= 0x1d608 && p < 0x1d670, last = runs.at(-1), from = out.length; out += b || i ? c.normalize('NFKC') : c; if (!b && !i) continue;
        // One run also goes over the spaces and signs between two words of the same kind.
        if (last && last.b === b && last.i === i && !/[\p{L}\p{N}]/u.test(out.slice(last.z, from))) last.z = out.length; else runs.push({ a: from, z: out.length, b, i });
      }
      return { out, runs };
    });
    if (!lines.some(l => l.runs.length)) return false;
    const plain = lines.map(l => l.out).join('\n'), tell = async () => { document.dispatchEvent(new Event('selectionchange')); box.dispatchEvent(new Event('select', { bubbles: true })); await sleep(60); };
    const blocks = () => [...box.querySelectorAll('[data-block=true]')], isRich = (block, r) => {
      for (const [t, at, end] of textNodes(block)) { if (end <= r.a || at >= r.z) continue; const css = getComputedStyle(t.parentElement); if ((css.fontWeight >= 600) !== r.b || (css.fontStyle === 'italic') !== r.i) return false; }
      return true;
    };
    paste(data => data.setData('text/plain', plain));
    if (await took(plain)) {
      let good = true;
      for (const [k, l] of lines.entries()) for (const r of l.runs) for (const key of [r.b && 'b', r.i && 'i'].filter(Boolean)) {
        const range = good && blocks()[k] && rangeOf(blocks()[k], r.a, r.z); if (!range) { good = false; continue; }
        focusOn(box); getSelection().setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, range.endOffset); await tell();
        const code = key.toUpperCase().charCodeAt(), mac = /Mac/.test(navigator.platform); box.dispatchEvent(new KeyboardEvent('keydown', { key, code: `Key${key.toUpperCase()}`, keyCode: code, which: code, metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true })); await sleep(80);
      }
      if (good && await took(plain) && lines.every((l, k) => l.runs.every(r => isRich(blocks()[k], r)))) return true;
    }
    focusOn(box); getSelection().selectAllChildren(box); await tell(); paste(data => data.setData('text/plain', text));
    return took(text);
  }
  // Describes X's page after a failed reply. It has no text, name or ID of a post or a person: X's names of elements can contain them, so only plain names pass.
  function reportOf(problem, id, quote, size, steps, requests) {
    const all = (q, e = document) => [...e.querySelectorAll(q)], names = l => [...new Set(l.map(e => e.dataset.testid || '').filter(t => /^(app-bar-)?[a-z]+(_[a-z\d]{1,12})*$/i.test(t) && !/\d{5}/.test(t)))].slice(0, 40).join(', ') || 'none';
    const dialogs = all('[role=dialog]'), state = history.state?.state, to = state?.[quote ? 'quotedStatusId' : 'inReplyToStatusId'], nav = navigator;
    const fields = all('[contenteditable=true],[role=textbox]').map(e => `${names([e])} (${e.closest('[role=dialog]') ? 'in a dialog' : 'not in a dialog'})`).join(', ') || 'none', aim = to === id ? 'this post' : to ? 'another post' : 'no post';
    const full = [`Thread Graph ${BUILD}, build ${MADE}`, `Problem: ${problem}`, `Draft: ${quote ? 'quote' : 'reply'}, ${size}`, `Browser: ${nav.userAgent}`, nav.userAgentData && `Brands: ${nav.userAgentData.brands.map(b => `${b.brand} ${b.version}`).join(', ')}`,
      `Window: ${innerWidth}x${innerHeight}, scale ${devicePixelRatio}, ${document.visibilityState}, ${nav.onLine ? 'online' : 'offline'}, touch points ${nav.maxTouchPoints}`, `Language: browser ${nav.language}, X ${document.documentElement.lang || 'unknown'}`,
      `X: ${location.hostname}, ${cookie('twid') ? 'signed in' : 'not signed in'}, code ${[...document.scripts].map(x => x.src.match(/\/([\w-]+\/[\w-]+)\/main\./)?.[1]).find(Boolean) || 'unknown'}`,
      `Address: ${location.pathname === '/compose/post' ? '/compose/post' : /\/status\/\d+$/.test(location.pathname) ? 'a post' : 'another page'}, state for ${aim}`,
      `Dialogs: ${dialogs.length}, with ${names(dialogs.flatMap(d => all('[data-testid]', d)))}`, `Text fields: ${fields}`, `Page: ${names(all('[data-testid]').filter(e => !e.closest('[role=dialog]')))}`,
      `Requests by X: ${[...requests].join(', ') || 'none'}`, 'Steps:', ...steps].filter(Boolean).join('\n');
    // X takes 280 characters without Premium. The most useful facts come first.
    const browser = nav.userAgent.match(/(?:Firefox|Edg|OPR|Chrome|Version)\/\d+/g)?.at(-1).replace('Version', 'Safari') || 'unknown browser', system = nav.userAgent.match(/Windows|Android|iPhone|iPad|Mac|Linux/)?.[0] || '';
    return [full, [`Bug report, v${BUILD} build ${MADE}`, problem.replace(' Nothing was sent.', ''), `${browser} ${system}, ${innerWidth}x${innerHeight}`, `Last step: ${steps.at(-2) || 'none'}`, `State: ${aim}. Dialogs: ${dialogs.length}`, `Fields: ${fields}`].join('\n').slice(0, 280)];
  }
  async function sendReply(id, text, images = [], quoteOf = null) {
    replyWaits = true;
    return withPage(async start => {
      let home = start; // The page to which X's form returns.
      replyWaits = false;
      const find = name => document.querySelector(`[role=dialog] [data-testid=${name}]`);
      const isSend = url => /\/graphql\/[^/]+\/Create(?:Note)?Tweet\b/.test(url);
      let answer, requests = 0, wrong = '', over = false;
      const began = Date.now(), steps = [], seen = new Set(), step = t => steps.push(`${((Date.now() - began) / 1000).toFixed(1)} s: ${t}`);
      const unwatch = watchRequests((url, body) => {
        const name = url.match(/\/graphql\/[^/]+\/(\w+)/)?.[1]; if (name) seen.add(name);
        if (!isSend(url)) return true;
        if (over) return false; // The graph has already reported a problem, so a late request must not post.
        requests++;
        if (requests > 1) return false; // X tries again by itself. The first request decides, so that nothing posts twice.
        let v = null; try { v = JSON.parse(body).variables; } catch { /* not readable */ }
        const target = quoteOf ? v?.attachment_url?.match(/\/status\/(\d+)/)?.[1] : v?.reply?.in_reply_to_tweet_id, pictures = v?.media?.media_entities?.length || 0;
        wrong = !v ? 'the request was not readable' : !target ? `it was not a ${quoteOf ? 'quote' : 'reply'}` : target !== id ? 'it was for another post'
          : quoteOf && v.reply ? 'it was also a reply' : !quoteOf && v.attachment_url ? 'it also quoted a post' : pictures !== images.length ? `it had ${pictures} pictures, not ${images.length}` : '';
        return !wrong;
      }, (url, json) => { if (isSend(url)) answer = json || {}; });
      const dismiss = async () => {
        if (location.href === home) { await until(() => !find('tweetTextarea_0'), 1500); return; } // X closes it already.
        find('app-bar-close')?.click();
        const discard = () => document.querySelector('[data-testid=confirmationSheetDialog] [data-testid=confirmationSheetCancel]');
        await until(() => discard() || location.href === home, 1500);
        discard()?.click();
        await until(() => location.href === home && !find('tweetTextarea_0'), 2000);
      };
      try {
        const from = { fromApp: true, previousPath: new URL(home).pathname };
        step('open the form');
        openInPage('/compose/post', quoteOf ? { quotedStatusId: id, ...from } : { inReplyToStatusId: id, isSelfThreadReply: false, ...from });
        // X can only answer a post that its own page has loaded. The graph also shows saved posts, which X does not know yet.
        // Then X's form shows no post above the text, and would send a normal post. So this opens the post in X first.
        const handle = nodes.get(id)?.handle?.toLowerCase();
        const answers = () => [...document.querySelectorAll('[role=dialog] [data-testid=tweet]')].some(t => handle && t.textContent.toLowerCase().includes(`@${handle}`));
        if (!quoteOf && await until(() => find('tweetTextarea_0'), 8000) && !await until(answers, 1500)) {
          step('the form does not show the post, so open the post'); await dismiss();
          openInPage(`/${handle}/status/${id}`);
          const loaded = () => onPage(id).length;
          if (!await until(loaded, 8000)) throw new Error('X did not show the post that you answer. Nothing was sent.');
          home = location.href; step('X shows the post, so open the form again');
          openInPage('/compose/post', { inReplyToStatusId: id, isSelfThreadReply: false, fromApp: true, previousPath: location.pathname });
          await until(() => find('tweetTextarea_0'), 8000);
          if (!await until(answers, 5000)) throw new Error('X opened its form without the post that you answer. Nothing was sent.');
        }
        const box = await until(() => find('tweetTextarea_0'), 8000); step(box ? 'the form is open' : 'no text field in a dialog');
        if (!box || history.state?.state?.[quoteOf ? 'quotedStatusId' : 'inReplyToStatusId'] !== id) throw new Error('X did not open its reply form. Nothing was sent.');
        const written = () => [...box.querySelectorAll('[data-block=true]')].map(b => b.textContent).join('\n').replace(/\u00a0/g, ' ').trim();
        if (written()) throw new Error('X already has a text in its reply form. Nothing was sent.');
        const pictures = () => document.querySelectorAll('[role=dialog] [data-testid=attachments] img').length;
        if (quoteOf) {
          const names = () => document.querySelector('[role=dialog] [data-testid=attachments] [data-testid=User-Name]')?.textContent.toLowerCase().includes(`@${quoteOf.toLowerCase()}`);
          if (!await until(names, 8000)) throw new Error('X did not show the quoted post in its form. Nothing was sent.');
          await sleep(200);
        }
        step('paste the text');
        const paste = fill => { const data = new DataTransfer(); fill(data); focusOn(box); box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); return data; };
        const took = t => until(() => written() === t.replace(/\u00a0/g, ' '), 3000); let same = false;
        same = await pasteRich(box, text, paste, took);
        if (!same) { if (text) paste(data => data.setData('text/plain', text)); same = await took(text); }
        if (!same) throw new Error('X did not take the text correctly. Nothing was sent.');
        if (images.length) {
          const before = pictures(), files = new DataTransfer(); images.forEach((f, i) => files.items.add(new File([f], f.name || `picture-${i + 1}.${f.type.split('/')[1]}`, { type: f.type })));
          const picker = find('fileInput');
          if (!picker) throw new Error('X did not take the pictures. Nothing was sent.');
          picker.files = files.files; picker.dispatchEvent(new Event('change', { bubbles: true }));
          if (!await until(() => pictures() >= before + images.length, 20000)) throw new Error('X did not take the pictures. Nothing was sent.');
        }
        const ready = () => { const b = find('tweetButton'); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b; };
        const button = await until(ready, images.length ? 60000 : 3000);
        if (!button) throw new Error('X does not accept this text. It can be too long. Nothing was sent.');
        // X's form can be a normal post for a moment, so this looks once more directly before the press.
        if (!quoteOf && !answers()) throw new Error('X\'s form lost the post that you answer. Nothing was sent.');
        if (window.__tweetGraphNoSend) throw new Error('Test: the reply was ready to send. Nothing was sent.');
        step('press the button'); button.click();
        const asks = () => !requests && document.querySelector('[data-testid=confirmationSheetDialog]');
        await until(() => answer || wrong || asks(), images.length ? 90000 : 25000);
        over = true;
        if (asks()) throw new Error('X asks a question before it posts, for example for a description of the picture. Nothing was sent. Post this one on X.');
        if (!answer && !requests) throw new Error('X did not start to post. Nothing was sent.');
        if (wrong) throw new Error(`Nothing was posted. X prepared a different post, so the graph stopped it: ${wrong}.`);
        if (!answer) throw new Error('X did not answer. Check the thread on X before you send this again.');
        const made = answer.data?.create_tweet || answer.data?.notetweet_create;
        const post = readPost(made?.tweet_results?.result);
        if (post) { await until(() => location.href === home, 3000); return post; }
        if (answer.errors?.length) throw new Error(`X refused the reply: ${answer.errors[0].message}`);
        throw new Error('X sent an answer that the graph cannot read. Check the thread on X before you send this again.');
      } catch (e) {
        step('stop'); // The form is still open here, so the report can describe it.
        try { e.report = reportOf(e.message, id, quoteOf, `${text.length} characters, ${images.length} pictures`, steps, seen); } catch { /* The problem itself must still show. */ }
        throw e;
      } finally {
        over = true;
        if (find('tweetTextarea_0')) await dismiss();
        unwatch();
      }
    });
  }

  // X's thread request leaves out some replies that X's search shows. Only X's own search page can ask for them.
  const searchMissing = () => searchX(searchPath(`conversation_id:${rootId}`), () => closed || stopped || replyWaits);
  const searchPath = query => `/search?q=${encodeURIComponent(query)}&src=typed_query&f=live`;
  async function searchX(path, ended) {
    const found = [];
    await withPage(async () => {
      let pages = 0, last = 1;
      const unwatch = watchRequests(() => true, (url, json) => {
        if (!/\/SearchTimeline\b/.test(url)) return;
        const { posts } = readInstructions(json?.data?.search_by_raw_query?.search_timeline?.timeline?.instructions);
        found.push(...posts); last = posts.length; pages++;
      });
      // X's page can take the focus when it changes. This returns it, so that typing in a reply continues.
      const keepFocus = () => { const f = shadow.activeElement; if (f) lastFocus = f; else if (!closed) focusOn(lastFocus); };
      let lastFocus = shadow.activeElement || pane;
      const guard = setInterval(keepFocus, 15);
      try {
        openInPage(path);
        await until(() => pages || ended(), 8000);
        while (pages && last && pages < 8 && !ended()) {
          const before = pages;
          await until(() => { scrollTo(0, document.documentElement.scrollHeight); return pages > before || ended(); }, 3000);
          if (pages === before) break;
        }
      } finally { clearInterval(guard); unwatch(); }
    });
    return found;
  }

  async function loadQuotes(n) {
    if (!cookie('ct0')) { setStatus('Sign in to X to load quotes.'); return; }
    if (n.quoting) return;
    n.quoting = true; showBusy(n, true); refresh();
    try {
      // X's search and its Quotes page each return only some of the quotes, so this reads both.
      for (const path of [searchPath(`quoted_tweet_id:${n.id}`), `/${n.handle}/status/${n.id}/quotes`]) {
        const posts = (await searchX(path, () => closed || replyWaits)).filter(p => p.id !== n.id);
        if (closed) return;
        // The answer can also contain a reply of this thread, which stays in its place, and posts around a quote, which are no quotes.
        addPosts(posts.filter(p => !nodes.has(p.id) && p.quotedId === n.id).map(p => ({ ...p, parent: n.id, quote: true })));
        refresh();
      }
      const shown = n.children.filter(c => c.quote).length;
      setStatus(shown ? `Loaded ${shown} quotes. X counts ${n.quotes}.` : 'X did not return quotes of this post.');
      savePosts();
    } finally { n.quoting = false; showBusy(n, false); refresh(); }
  }

  // ---------- Layout ----------
  const W = 280, GAP_X = 28, GAP_Y = 46, FAN_GAP = 46, BIN = 40;

  // The selected post and its ancestors.
  // `lineEnd` stays when a click on the background removes the outline, so that no card moves then.
  let line = new Set(), newDraft = null, lineEnd = null;
  const findLine = () => new Set(upFrom(nodes.get(lineEnd)));
  let glide = 0;
  // Moves the cards from their old places to the new ones. The anchor card stays in its place on the screen.
  function glideFrom(old, anchor) {
    const to = shown.map(n => [n, n.x, n.y, old.get(n) || [n.x, n.y]]), t0 = performance.now(), ms = 240;
    const put = k => {
      const ax = anchor.x, ay = anchor.y;
      for (const [n, x, y, [ox, oy]] of to) { n.x = ox + (x - ox) * k; n.y = oy + (y - oy) * k; }
      camera.x -= (anchor.x - ax) * camera.s; camera.y -= (anchor.y - ay) * camera.s;
      recheck = true;
      for (const n of shown) if (k === 1 || n === anchor || !n.out) setPlace(n); // A hidden card gets its place when it comes near the view.
      paintCamera(); // In the same frame as the cards, so that the anchor card does not move on the screen.
      drawEdges(); applyCamera();
    };
    const frame = () => { const k = Math.min(1, (performance.now() - t0) / ms); put(1 - (1 - k) ** 3); if (k < 1) glide = requestAnimationFrame(frame); else endGlide = null; };
    endGlide = () => { cancelAnimationFrame(glide); put(1); endGlide = null; };
    put(0); glide = requestAnimationFrame(frame);
  }
  let endGlide = null;
  const places = () => { endGlide?.(); return new Map(shown.map(x => [x, [x.x, x.y]])); };
  const slide = (old, anchor) => { if (shown.length < 1500 && !calm && anchor?.el) glideFrom(old, anchor); };

  // While the thread loads, a slow update of a large graph waits, so that updates take at most about a tenth of the time.
  let nextRefresh = 0, soon = 0;
  function refreshSoon() {
    const wait = nextRefresh - performance.now();
    if (wait > 0) { attachDrafts(); link(); soon ||= setTimeout(() => { soon = 0; if (!closed) refreshSoon(); }, wait); return; }
    const t = performance.now(); refresh(); view.offsetHeight; // Reads the size, so that the time includes the browser's layout.
    nextRefresh = performance.now() + Math.min(1000, (performance.now() - t) * 9);
  }
  // Writes only to a card that has moved. Not with `transform`: Chrome sorts all transforms, clips and icons in the view into layers again in each frame of a move.
  const setPlace = n => { const t = `${n.x} ${n.y}`; if (n.placed !== t) { n.placed = t; n.el.style.left = `${n.x}px`; n.el.style.top = `${n.y}px`; } };
  const measure = n => { if (n.el.hidden) return n.h; n.el.style.contentVisibility = ''; n.out = undefined; recheck = true; return n.el.offsetHeight; }; // A card outside the view has no layout of its own.
  function refresh(keep) {
    clearTimeout(soon); soon = 0;
    endGlide?.();
    line = findLine();
    if (!rootId || closed) return;
    attachDrafts();
    link();
    const root = nodes.get(rootId), children = new Map(); whole = [root];
    for (let i = 0; i < whole.length; i++) whole.push(...whole[i].children);
    const stay = new Set(whole); // The layout sees only the posts that stay. The loader needs all of them, so their lists come back below.
    if (filtering() && !fade) for (let i = whole.length - 1; i > 0; i--) { const n = whole[i]; if (!(n.draft || n.mine || (isPost(n) && fits(n)) || n.children.some(c => stay.has(c)))) stay.delete(n); }
    // A closed branch: only the drafts of its first post stay. A filter also looks into closed branches.
    if (!filtering()) for (const n of whole) if (folded.has(n.id) || !stay.has(n)) for (const c of n.children) if (!c.draft || !stay.has(n)) stay.delete(c);
    for (const n of nodes.values()) { n.off = !stay.has(n); if (n.el) n.el.hidden = n.off; if (n.children.some(c => !stay.has(c))) { children.set(n, n.children); n.children = n.children.filter(c => stay.has(c)); } }
    const anchor = keep?.el ? keep : anchorNode(), ax = anchor?.x, ay = anchor?.y;
    const fresh = [];
    const visit = [root], live = new Set();
    while (visit.length) {
      const n = visit.pop();
      if (live.has(n)) continue;
      live.add(n);
      if (!n.el) {
        n.el = makeCard(n);
        n.el.addEventListener('click', e => { if (!moved && !e.target.closest('a,button,video,.box') && selection()?.isCollapsed !== false) { clearPicked(); select(n.id, false); clicked = n.id; const x = !jot && noteAt(n, e); if (x) openJot(n, x); } });
        // Shift and a click selects the post, also when the click is on a button or a photo.
        n.el.addEventListener('click', e => { if (!e.shiftKey || moved || !isPost(n) || e.target.closest('a,video[controls],.menu')) return; e.preventDefault(); e.stopImmediatePropagation(); pick(n); }, true);
        world.append(n.el); fresh.push(n);
      }
      n.showCounts?.();
      visit.push(...n.children);
    }
    for (const n of live) if (n.buttons) n.buttons();
    // First reads all heights and then changes the cards. Together, each card would make the browser compute the layout again.
    for (const n of fresh) if (n.box) n.box.input.style.height = `${n.box.input.scrollHeight + 2}px`;
    for (const n of fresh) n.h = n.el.offsetHeight;
    if (fresh.length < 300) for (const n of fresh) n.el.classList.add('new');
    // The deepest conversation is on the left, and single replies are on the right. Equal depths keep X's order.
    const depth = new Map();
    for (const n of [...live].reverse()) depth.set(n, isShut(n) ? n.deep || 2 : n.deep = 1 + Math.max(0, ...n.children.map(c => c.draft ? 0 : depth.get(c) || 0))); // A draft does not change the order.
    for (const n of live) n.children.sort((a, b) => !!a.quote - !!b.quote || depth.get(b) - depth.get(a));
    place(root);
    for (const [n, all] of children) n.children = [...n.children, ...all.filter(c => c.off)];
    for (const n of live) paintStack(n);
    shown = [...live];
    if (!camera.set) { camera.s = 1; camera.x = view.clientWidth / 2 - root.x - W / 2; camera.y = 30; camera.set = true; }
    else if (anchor && live.has(anchor)) { camera.x -= (anchor.x - ax) * camera.s; camera.y -= (anchor.y - ay) * camera.s; }
    for (const n of live) setPlace(n);
    recheck = true;
    paintCamera();
    for (const n of live) if (n.draft && !n.read && textOf(postOf(n))) { n.read = true; notesFromDraft(n); }
    paintKinds(); drawEdges(); paintMarks(); paintNotes(); paintQuotes(); paintNew(); if (search.value) runSearch(null); applyCamera();
  }

  // ---------- Closed branches ----------
  // A double click on the head of a post hides the replies below it, or shows them again. Edges of cards below the post show how many: 1 for up to 3 posts, 2 for up to 10, then 50 and 200.
  const folded = new Set(), isShut = n => folded.has(n.id) && !filtering() && n.children.some(c => !c.draft);
  const below = n => n.children.reduce((k, c) => c.draft ? k : k + isPost(c) + below(c), 0);
  function fold(n) {
    if (!n.children.some(c => !c.draft)) return false;
    if (!folded.delete(n.id)) folded.add(n.id); const old = places(); refresh(n); for (const x of shown) if (!old.has(x)) old.set(x, [n.x, n.y]); slide(old, n); return true;
  }
  function paintStack(n) {
    const k = isShut(n) ? below(n) : 0, deep = k ? 1 + [3, 10, 50, 200].filter(x => k > x).length : 0; if (n.stacked === k && (!k || n.el.contains(n.stack))) return;
    n.stacked = k; n.stack?.remove(); n.stack = null; if (!k) return;
    n.stack = el('div', { className: 'stack' }, ...Array.from({ length: deep }, (_, i) => { const e = el('i'); e.style.cssText = `top: ${i * 5}px; left: ${(i + 1) * 4}px; right: ${(i + 1) * 4}px; z-index: ${-1 - i}`; return e; }), el('button', { 'aria-label': `Show the ${k} replies`, onclick: () => fold(n) }, `+${k.toLocaleString()}`)); n.stack.lastChild.style.top = `${deep * 5 + 4}px`; n.el.append(n.stack);
  }

  // Spreads many single replies in arcs below their post. One row of 50 replies would be 15,000px wide.
  // Each row has one card more than the row above, so the line to a card comes through a gap in that row.
  function units(n) {
    const single = c => !c.draft && !c.mine && !isShut(c) && c.children.every(d => d.draft); // Drafts and the user's own replies stay next to their post.
    const own = n.children.filter(c => !single(c)).map(node => ({ node }));
    // A few single replies stand in a row, and a click or a draft does not change their order.
    // With more, the selected one and those with a draft leave the arcs, because their lines need the space below the post.
    const group = all => {
      if (all.length <= 5) return all.map(node => ({ node }));
      const out = c => line.has(c) || c.children.length;
      own.push(...all.filter(out).map(node => ({ node })));
      return spread(all.filter(c => !out(c)));
    };
    const singles = n.children.filter(single), quotes = group(singles.filter(c => c.quote)), units = group(singles.filter(c => !c.quote));
    own.push(...quotes); // Quotes are a group of their own.
    // The first post's single replies fan out above it, so their lines do not cross the conversations.
    if (n.id === rootId && units[0]?.fan) { n.above = units[0]; return own; }
    return [...own, ...units];
  }
  function spread(leaves) {
    if (leaves.length < 3) return leaves.map(node => ({ node }));
    const rows = Math.ceil(Math.sqrt(leaves.length / 3.2)), first = Math.max(2, Math.ceil(leaves.length / rows - (rows - 1) / 2));
    const fan = [];
    for (let i = 0, k = first; i < leaves.length; i += k++) fan.push(leaves.slice(i, i + k));
    return [{ fan }];
  }
  function placeFan(u, top) {
    const pitch = W + FAN_GAP, half = Math.max(...u.fan.map(row => row.length)) * pitch / 2;
    const arc = Math.min(260, half * 0.16), slack = 2 * arc * pitch / half;
    u.cards = [];
    for (const row of u.fan) {
      row.forEach((c, i) => {
        c.dx = (i - (row.length - 1) / 2) * pitch;
        c.y = top + arc * (1 - (c.dx / half) ** 2); c.units = []; u.cards.push(c);
      });
      top += Math.max(...row.map(c => c.h)) + GAP_Y / 2 + slack;
    }
  }

  // Places each subtree as near to its left neighbour as the outlines allow. Outlines are stored per 40px of height.
  function place(root) {
    const order = [[root, 0]];
    for (let i = 0; i < order.length; i++) {
      const [n, y] = order[i];
      n.y = y; n.above = null; n.units = units(n);
      for (const u of n.units) {
        const top = y + n.h + GAP_Y;
        if (u.node) order.push([u.node, top]);
        else placeFan(u, top);
      }
    }
    const fanOutline = u => {
      const L = new Map(), R = new Map();
      for (const c of u.cards) for (let b = Math.floor(c.y / BIN); b <= Math.floor((c.y + c.h) / BIN); b++) {
        L.set(b, Math.min(L.get(b) ?? Infinity, c.dx)); R.set(b, Math.max(R.get(b) ?? -Infinity, c.dx + W));
      }
      return { L, R, off: 0 };
    };
    // The reverse order handles children before their parents. `off` moves a whole outline without a rewrite.
    for (let i = order.length - 1; i >= 0; i--) {
      const n = order[i][0];
      let acc = null;
      for (const u of n.units) {
        const o = u.node ? u.node.outline : fanOutline(u);
        u.dx = 0;
        if (!acc) { acc = o; shiftAll(acc, acc.off); acc.off = 0; continue; }
        let dx = -Infinity;
        const small = o.L.size < acc.R.size ? o.L : acc.R;
        for (const b of small.keys()) if (o.L.has(b) && acc.R.has(b)) dx = Math.max(dx, acc.R.get(b) + GAP_X - o.L.get(b) - o.off);
        u.dx = dx;
        for (const [b, r] of o.R) { acc.R.set(b, r + o.off + dx); if (!acc.L.has(b)) acc.L.set(b, o.L.get(b) + o.off + dx); }
      }
      if (acc) {
        // The selected post and all posts above it stand in one column. A new draft takes that place below its post.
        const inLine = n.units.find(u => u.node && u.node.id === newDraft) || n.units.find(u => u.node && line.has(u.node)) || n.units.findLast(u => u.node?.draft);
        const mid = inLine ? inLine.dx : (n.units[0].dx + n.units[n.units.length - 1].dx) / 2;
        for (const u of n.units) u.dx -= mid;
        acc.off -= mid;
      } else acc = { L: new Map(), R: new Map(), off: 0 };
      for (let b = Math.floor(n.y / BIN); b <= Math.floor((n.y + n.h + GAP_Y - 1) / BIN); b++) {
        const l = acc.L.get(b), r = acc.R.get(b);
        acc.L.set(b, Math.min(l ?? Infinity, -acc.off)); acc.R.set(b, Math.max(r ?? -Infinity, W - acc.off));
      }
      n.outline = acc;
    }
    root.x = 0;
    for (const [n] of order) {
      for (const u of n.units) {
        if (u.node) u.node.x = n.x + u.dx;
        else { u.x = n.x + u.dx; for (const c of u.cards) c.x = u.x + c.dx; }
      }
      n.outline = null;
    }
    if (root.above) {
      placeFan(root.above, GAP_Y * 1.5);
      for (const c of root.above.cards) { c.x = c.dx; c.y = -c.y - c.h; }
    }
  }
  function shiftAll(o, d) { if (d) for (const m of [o.L, o.R]) for (const [k, v] of m) m.set(k, v + d); }

  const curve = (x1, y1, x2, y2) => { const m = (y1 + y2) / 2; return `M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2}`; };
  const edge = (n, c) => c.y < n.y ? curve(n.x + W / 2, n.y, c.x + W / 2, c.y + c.h) : curve(n.x + W / 2, n.y + n.h, c.x + W / 2, c.y);
  function drawEdges() {
    let d = '', q = '', f = ''; const some = filtering();
    for (const n of shown) for (const c of n.children) if (!c.el || c.off) continue; else if (some && isPost(c) && !fits(c)) f += edge(n, c); else if (c.quote) q += edge(n, c); else d += edge(n, c);
    if (trip) for (const x of trip.lines) x.setAttribute('d', edge(trip.p, trip.n));
    allEdges.setAttribute('d', d); fadedEdges.setAttribute('d', f); quoteEdges.setAttribute('d', q);
    drawPath();
  }
  function drawPath() {
    pathEdges.setAttribute('d', upFrom(nodes.get(selected)).slice(0, -1).map(n => edge(nodes.get(n.parent), n)).join(''));
  }

  // ---------- Camera and input ----------
  const camera = { x: 0, y: 0, s: 1, set: false };
  let shown = [], selected = null, moved = false, frame = 0;

  // The graph has one fixed layer of its own (.world). A switch of layers during a move made the page below flash for one frame.
  let drawnAt = '';
  const paintCamera = () => {
    const now = `${camera.x} ${camera.y} ${camera.s}`; if (now === drawnAt) return;
    drawnAt = now;
    view.classList.toggle('tiny', camera.s < 0.3); view.classList.toggle('far', camera.s < 0.5); world.style.transform = `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.s})`; }; // In 3D, the graph is a picture that the graphics card moves. `will-change` would do that too, but it makes small text rough.
  const MARGIN = 500, checked = { x: 1e9, y: 0, s: 1 }; let recheck = true;
  const viewBox = m => ({ l: (-m - camera.x) / camera.s, t: (-m - camera.y) / camera.s, r: (view.clientWidth + m - camera.x) / camera.s, b: (view.clientHeight + m - camera.y) / camera.s });
  const isOut = (n, v) => n.x > v.r || n.x + W < v.l || n.y > v.b || n.y + n.h < v.t;
  // GIFs play only near enough to see them and inside the view, and new ones start when the view stands still. Sixteen small ones at once halved the frame rate.
  let gifs = 0;
  function playGifs() { gifs = 0; inkSoon(); const v = viewBox(0); for (const n of shown) if (n.media.some(m => m.gif)) for (const g of n.el.querySelectorAll('.gif')) g.sync(camera.s >= 0.5 && !isOut(n, v)); }
  function applyCamera() {
    clearTimeout(gifs); gifs = setTimeout(() => closed || playGifs(), 150);
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      paintCamera(); placeJot();
      // Hides the cards far outside the view, so that a thread with thousands of posts stays fast. The margin lets the picture move
      // for some frames without a change to any card, so that only the GPU has work.
      const far = Math.max(Math.abs(camera.x - checked.x), Math.abs(camera.y - checked.y)) > MARGIN * 0.6 || Math.abs(Math.log(camera.s / checked.s)) > 0.3;
      if (!far && !recheck) return;
      recheck = false; Object.assign(checked, camera); const v = viewBox(MARGIN);
      for (const n of shown) {
        const out = !n.box && isOut(n, v);
        if (out !== n.out) { n.out = out; if (!out) setPlace(n); n.el.style.visibility = out ? 'hidden' : ''; n.el.style.contentVisibility = out ? 'hidden' : ''; }
      }
    });
  }
  // The post whose card holds this element.
  const postAt = e => { const card = e.closest?.('.card'); return card && shown.find(n => n.el === card); };
  function anchorNode() {
    if (!camera.set) return null;
    const typing = shown.find(n => n.box && shadow.activeElement === n.box.input);
    if (typing) return typing; // The card with the open text box stays in its place.
    const cx = (view.clientWidth / 2 - camera.x) / camera.s, cy = (view.clientHeight / 2 - camera.y) / camera.s;
    let best = null, dist = Infinity;
    for (const n of shown) { const d = Math.hypot(n.x + W / 2 - cx, n.y + n.h / 2 - cy); if (d < dist) { dist = d; best = n; } }
    return best;
  }
  function zoom(f, px = view.clientWidth / 2, py = view.clientHeight / 2) {
    const s = Math.min(2.5, Math.max(0.03, camera.s * f)), k = s / camera.s;
    camera.x = px - (px - camera.x) * k; camera.y = py - (py - camera.y) * k; camera.s = s; applyCamera();
  }
  // The view that shows all these posts in its middle, with `gap` pixels free, and the outline of the posts.
  function viewOf(list, gap) {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const n of list) { l = Math.min(l, n.x); r = Math.max(r, n.x + W); t = Math.min(t, n.y); b = Math.max(b, n.y + n.h); }
    const w = view.clientWidth, h = view.clientHeight, s = Math.max(0.03, Math.min(1, (w - gap) / (r - l), (h - gap) / (b - t)));
    return { to: { s, x: (w - (l + r) * s) / 2, y: (h - (t + b) * s) / 2 }, l, r, t, b };
  }
  // The view with this post in its middle. Of a long post, the top 300px count.
  const viewOn = (n, s = Math.max(camera.s, 0.8), h = Math.min(n.h, 300)) => ({ s, x: view.clientWidth / 2 - (n.x + W / 2) * s, y: view.clientHeight / 2 - (n.y + h / 2) * s });
  function fit(smooth) {
    if (!shown.length) return;
    const { to, t } = viewOf(shown, 60); to.y = 30 - t * to.s;
    if (smooth) flyTo(to); else { Object.assign(camera, to); applyCamera(); }
  }
  // Moves the view only as far as needed to show the whole card.
  function reveal(n) {
    const edge = 16, s = camera.s, l = camera.x + n.x * s, t = camera.y + n.y * s, r = l + W * s, b = t + n.h * s;
    const dx = l < edge ? edge - l : Math.min(0, view.clientWidth - edge - r), dy = b > view.clientHeight - edge ? Math.max(view.clientHeight - edge - b, edge - t) : Math.max(0, edge - t);
    if (!dx && !dy) return;
    const t0 = performance.now(); let done = 0;
    const move = () => { const k = calm ? 1 : Math.min(1, (performance.now() - t0) / 200), e = 1 - (1 - k) ** 3; camera.x += dx * (e - done); camera.y += dy * (e - done); done = e; applyCamera(); if (k < 1 && !closed) requestAnimationFrame(move); };
    move();
  }
  function select(id, move = true) {
    nodes.get(selected)?.el?.classList.remove('on');
    selected = lineEnd = id;
    const n = nodes.get(id); let opened = false; for (const p of upFrom(n && nodes.get(n.parent))) opened = folded.delete(p.id) || opened; if (opened) refresh(); // A step to a post in a closed branch opens it.
    n?.el?.classList.add('on'); if (n?.fresh) { n.fresh = false; paintNew(); }
    const next = findLine();
    if (n?.el && shown.includes(n) && (next.size !== line.size || [...next].some(x => !line.has(x)))) {
      const old = places();
      if (!n.draft) newDraft = null;
      refresh(n);
      if (!move) slide(old, n);
    }
    drawPath(); paintQuotes();
    if (n && move) { Object.assign(camera, viewOn(n)); applyCamera(); }
  }

  // Nothing is selected, and the posts stand as if the first post was. The first post stays in its place, or the last selected one when the first is outside the view.
  function unselect(smooth) {
    const root = nodes.get(rootId), n = nodes.get(selected), old = places(); if (!root) return; n?.el?.classList.remove('on'); selected = clicked = newDraft = null; if (byHandle) showAuthor(null);
    const at = n && !n.off && isOut(root, viewBox(0)) ? n : root; lineEnd = rootId; refresh(at); if (smooth) slide(old, at);
  }

  // The new replies: the word New and a green border on each card, and a button that dims all other posts. While it is on, a reply that the user selects stays bright.
  let newOnly = null;
  function paintNew() {
    const list = whole.filter(n => n.fresh), count = newOnly ? newOnly.size : list.length;
    for (const n of shown) n.el?.classList.toggle('fresh', !!n.fresh);
    if (newOnly) for (const n of list) if (!newOnly.has(n)) { newOnly.add(n); n.el?.classList.add('match'); }
    newBtn.hidden = seenBtn.hidden = !count; newBtn.textContent = `${count} new`; newBtn.classList.toggle('on', !!newOnly); newBtn.setAttribute('aria-pressed', !!newOnly);
  }
  function showNew(on) {
    newOnly = on ? new Set(whole.filter(n => n.fresh)) : null; refilter();
  }
  function goTo(n) { if (home) home.from = null; select(n.id, false); flyTo(viewOn(n)); }

  let hits = [], hitAt = -1;
  function runSearch(e) {
    const current = hits[hitAt]; query = search.value.trim().toLowerCase();
    hits = query ? whole.filter(n => isPost(n) && fits(n)) : [];
    const found = new Set(hits); for (const n of whole) n.el?.classList.toggle('hit', found.has(n));
    hitAt = e ? -1 : hits.indexOf(current);
    hitEl.hidden = !query; emptyBtn.hidden = !search.value; hitEl.textContent = `${hits.length} found`;
    clearTimeout(seek); if (e) seek = setTimeout(() => { if (!closed) refilter(true); }, 220);
  }
  let seek = 0;
  // Moves the view so that these posts show, unless they do already.
  function showAll(list) {
    const { to, l, r, t, b } = viewOf(list, 80), v = viewBox(0);
    if (camera.s >= 0.4 && l >= v.l && r <= v.r && t >= v.t && b <= v.b) return false;
    flyTo(to); return true;
  }
  // Moves the camera in a short, smooth way. A scroll or a press stops it.
  let flight = 0, aim = null; // `aim` is where it goes, until it is there.
  function flyTo(to) {
    cancelAnimationFrame(flight); aim = to; endGlide?.(); const a = { ...camera }, w = view.clientWidth / 2, h = view.clientHeight / 2, mid = c => [(w - c.x) / c.s, (h - c.y) / c.s], [ax, ay] = mid(a), [bx, by] = mid(to), t0 = performance.now();
    const move = () => { const k = calm ? 1 : Math.min(1, (performance.now() - t0) / 320), e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; camera.s = a.s * (to.s / a.s) ** e; camera.x = w - (ax + (bx - ax) * e) * camera.s; camera.y = h - (ay + (by - ay) * e) * camera.s; applyCamera(); if (k < 1 && !closed) flight = requestAnimationFrame(move); else aim = null; };
    move();
  }
  function nextHit(d) {
    if (!hits.length) return;
    const now = hits[hitAt]; hits.sort((a, b) => a.y - b.y || a.x - b.x); hitAt = now ? hits.indexOf(now) : -1; // From the top to the bottom.
    hitAt = (hitAt + d + hits.length) % hits.length;
    hitEl.textContent = `${hitAt + 1} of ${hits.length}`;
    goTo(hits[hitAt]);
  }

  // Shift and a drag draws a box, and each post that it touches joins the selection.
  // The first corner is a place in the graph, so that a scroll during the drag makes the box larger.
  let marquee = null;
  const worldAt = e => { const v = view.getBoundingClientRect(); return [(e.clientX - v.left - camera.x) / camera.s, (e.clientY - v.top - camera.y) / camera.s]; };
  function drawMarquee() {
    const m = marquee, [x, y] = worldAt(m.at), l = Math.min(x, m.x), r = Math.max(x, m.x), t = Math.min(y, m.y), b = Math.max(y, m.y);
    if (!m.box) { m.box = el('div', { className: 'marquee' }); view.append(m.box); view.classList.add('boxing'); if (!m.before.size) { const c = firstPick(); if (c) m.before.add(c); } }
    Object.assign(m.box.style, { left: `${camera.x + l * camera.s}px`, top: `${camera.y + t * camera.s}px`, width: `${(r - l) * camera.s}px`, height: `${(b - t) * camera.s}px` });
    picked.clear();
    for (const id of m.before) picked.add(id);
    for (const n of shown) if (isPost(n) && n.x < r && n.x + W > l && n.y < b && n.y + n.h > t) picked.add(n.id);
    paintMarks();
  }
  function endMarquee(cancel) {
    const m = marquee; marquee = null;
    view.classList.remove('boxing'); m.box?.remove();
    if (!m.box) return;
    if (cancel) { picked.clear(); for (const id of m.before) picked.add(id); }
    clicked = null; paintMarks();
  }
  // Without this, Shift and a press would mark the text between two posts.
  view.addEventListener('mousedown', e => { if (e.shiftKey && !e.target.closest('.box,video[controls],.msg')) e.preventDefault(); });
  const pointers = new Map(); let start = null, pinch = 0, movedReset = 0;
  view.addEventListener('pointerdown', e => {
    if (e.button || (!space && e.target.closest('video[controls],.msg,.box,.menu'))) return; // A drag can start on a button or a photo.
    // A drag over the text of a post selects the text. From far away, and with a finger, it moves the graph.
    const words = !space && !e.shiftKey && e.pointerType !== 'touch' && camera.s >= 0.5 && !e.target.closest('a') && e.target.closest('.card > .text');
    if (words) { const n = postAt(words); clearTimeout(movedReset); moved = false; window.addEventListener('pointerup', () => setTimeout(() => { if (!closed && n) readSelection(n); }), { once: true }); return; }
    pointers.set(e.pointerId, e); start = { x: e.clientX, y: e.clientY }; pinch = 0;
    clearTimeout(movedReset);
    if (e.shiftKey && !space) {
      const [x, y] = worldAt(e); e.preventDefault(); moved = false;
      marquee = { x, y, at: e, before: new Set(picked), box: null };
      toGraph();
      return;
    }
    moved = space; // With Space held, a press never clicks a card or a button.
    toGraph();
    if (space || !e.target.closest('a')) e.preventDefault();
  });
  back.addEventListener('pointerdown', e => { if (jot && !e.composedPath().includes(jot.box)) closeJot(); }, true);
  back.addEventListener('pointerdown', e => { if (menu && !e.composedPath().includes(menu) && !e.target.closest('.repost,.share,.foot .quote,.aa,.paint') && !e.composedPath().includes(copyBtn) && !e.composedPath().includes(peopleBtn) && !e.composedPath().includes(filterBtn)) closeMenu(); }, true);
  // With a selection, a right click anywhere in the graph opens its menu. Without one, a right click on a post opens a menu that loads its thread and copies the post.
  // The browser's own menu opens for a link, a picture and marked text. Chrome on a Mac marks a word before this event, so the graph looks for marked text when the button goes down.
  let marked = false; view.addEventListener('pointerdown', () => { marked = !!String(selection() || ''); }, true);
  view.addEventListener('contextmenu', e => {
    if (e.target.closest('.box,.menu')) return;
    const n = !pickedPosts().length && !marked && !e.target.closest('a,img,video') && postAt(e.target);
    if (!(n && isPost(n)) && !pickedPosts().length) return;
    e.preventDefault(); if (n) selection()?.removeAllRanges(); openPointMenu(e, n);
  });
  // The tooltip of a name or an icon stands above the graph, not in the card: so nothing in the card can move.
  const tipEl = el('div', { className: 'tip', hidden: true }); pane.append(tipEl);
  view.addEventListener('pointerover', e => {
    const b = !e.buttons && e.pointerType !== 'touch' && e.target.closest('.does, .name'); tipEl.hidden = !b; if (!b) return;
    tipEl.textContent = b.dataset.tip || b.dataset.handle; const r = b.getBoundingClientRect(), p = pane.getBoundingClientRect(); tipEl.style.left = `${Math.max(4, b.dataset.tip ? r.right - p.left - tipEl.offsetWidth : r.left - p.left)}px`; tipEl.style.top = `${r.top - p.top - tipEl.offsetHeight - 6}px`;
  });
  for (const type of ['pointerleave', 'pointerdown', 'wheel']) view.addEventListener(type, () => { tipEl.hidden = true; }, { capture: true, passive: true });
  view.addEventListener('dragstart', e => e.preventDefault());
  // A double click zooms to the post. The browser has marked a word then, and no note may start with it.
  view.addEventListener('dblclick', e => {
    const n = !e.shiftKey && !e.target.closest('a,button:not(.name),video,.box,.menu') && postAt(e.target); if (!n) return;
    selection()?.removeAllRanges(); closeJot(); if (e.target.closest('.card > .who') && fold(n)) return;
    if (home) home.from = null; endGlide?.();
    flyTo(viewOn(n, Math.max(0.5, Math.min(1.25, (view.clientHeight - 80) / n.h, (view.clientWidth - 40) / W)), n.h));
  });
  const onMove = e => {
    const last = pointers.get(e.pointerId); if (!last) return;
    pointers.set(e.pointerId, e);
    if (marquee) {
      marquee.at = e;
      if (marquee.box || Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 4) { moved = true; drawMarquee(); }
      return;
    }
    if (!view.classList.contains('drag') && pointers.size < 2 && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) { pointers.set(e.pointerId, last); return; }
    moved = true; view.classList.add('drag');
    camera.x += (e.clientX - last.clientX) / pointers.size; camera.y += (e.clientY - last.clientY) / pointers.size;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), box = view.getBoundingClientRect();
      if (pinch) zoom(d / pinch, (a.clientX + b.clientX) / 2 - box.left, (a.clientY + b.clientY) / 2 - box.top);
      pinch = d;
    }
    applyCamera();
  };
  const onUp = e => { pointers.delete(e.pointerId); pinch = 0; if (pointers.size) return;
    if (marquee) endMarquee(e.type === 'pointercancel');
    view.classList.remove('drag');
    movedReset = setTimeout(() => { moved = false; }); // After the click of this drag, also when the drag ends outside the graph.
  };
  window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
  // A click on the background, not a drag, ends the selection.
  view.addEventListener('click', e => {
    if (e.shiftKey || ![view, world].includes(e.composedPath()[0])) return; // A pressed button can already be outside its card here.
    nodes.get(selected)?.el?.classList.remove('on');
    selected = clicked = null; clearPicked(); drawPath(); paintQuotes();
  });
  // A drag that ends on a link must not open the link.
  view.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  for (const type of ['pointerdown', 'wheel']) view.addEventListener(type, () => { cancelAnimationFrame(flight); aim = null; }, { capture: true, passive: true });
  back.addEventListener('wheel', e => {
    e.preventDefault();
    if (!e.composedPath().includes(view)) return;
    if (menu?.parentNode === pane) closeMenu();
    const unit = e.deltaMode === 1 ? 16 : 1, box = view.getBoundingClientRect();
    // A pinch on a trackpad arrives as Ctrl and scroll, with small steps.
    const rate = e.ctrlKey ? 0.01 : 0.0025, dy = Math.max(-120, Math.min(120, e.deltaY * unit));
    if (e.ctrlKey || e.metaKey || space) zoom(Math.exp(-dy * rate), e.clientX - box.left, e.clientY - box.top);
    else { camera.x -= e.deltaX * unit; camera.y -= e.deltaY * unit; applyCamera(); }
    if (marquee?.box) drawMarquee();
  }, { passive: false });
  // Cmd or Ctrl with =, - and 0 zooms the graph, not the page. Some mice send these keys when the wheel turns.
  // The listener is on the window, so that it also works when the focus is not in the graph.
  let pointer = null;
  back.addEventListener('pointermove', e => { pointer = e; peekAt(e); });
  back.addEventListener('pointerleave', () => { if (jot?.peek) closeJot(); });
  const onZoomKey = e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || !['=', '+', '-', '_', '0'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    if (preview) return;
    if (e.key === '0') { fit(); return; }
    const box = view.getBoundingClientRect(), x = pointer && pointer.clientX - box.left, y = pointer && pointer.clientY - box.top;
    const inside = pointer && x >= 0 && y >= 0 && x <= box.width && y <= box.height;
    zoom(e.key === '=' || e.key === '+' ? 1.15 : 1 / 1.15, ...(inside ? [x, y] : []));
  };
  window.addEventListener('keydown', onZoomKey, true);
  let space = false;
  const holdSpace = on => { space = on; view.classList.toggle('space', on); };
  const onBlur = () => holdSpace(false);
  window.addEventListener('blur', onBlur);
  back.addEventListener('keyup', e => { if (e.key === ' ') holdSpace(false); });
  // After a mouse click on the bar, the keys go to the graph again. Otherwise Space would press the same button.
  back.addEventListener('click', e => { if (e.detail && e.target.closest('.bar button')) toGraph(); });
  back.addEventListener('keydown', e => {
    const typing = e.composedPath()[0].matches('input,textarea,.write');
    if (e.key === ' ' && !typing && !e.composedPath()[0].closest('button,video')) { e.preventDefault(); holdSpace(true); return; }
    if (preview) { previewKey(e); return; }
    if (e.key === 'Escape' && marquee) { endMarquee(true); moved = true; pointers.clear(); view.classList.remove('drag'); return; }
    if (e.key === 'Escape' && jot) { closeJot(); toGraph(); }
    else if (e.key === 'Escape' && menu) { closeMenu(); toGraph(); }
    else if (e.key === 'Escape') { // Escape takes away the newest filter, and a fast second one all of them. Then it takes away the mark of an author and the selected post, and at last it shows the whole graph. It never closes the graph.
      const fast = performance.now() - lastEscape < 350; lastEscape = 0;
      if (picked.size) clearPicked();
      else if (search.value || order.length) { lastEscape = performance.now(); clearFilters(fast ? Object.keys(CLEAR) : typing && search.value || !order.length ? ['search'] : order.slice(-1)); }
      else { const any = byHandle || selected; unselect(any); if (!any) fit(true); }
    }
    else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const pan = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
      if (pan) { camera.x += pan[0]; camera.y += pan[1]; applyCamera(); e.preventDefault(); }
      else if (e.key === '/') { search.focus(); e.preventDefault(); }
      else if (e.key === '+' || e.key === '=') zoom(1.3);
      else if (e.key === '-') zoom(1 / 1.3);
      else if (e.key === '0') fit();
    }
  });
  // The focus can be on X's page, for example after a button has gone. Then X would get the keys, and Escape could leave the thread.
  const onPageKey = e => {
    if (host.inert || e.metaKey || e.ctrlKey || e.composedPath().includes(host)) return; // X's window for chats needs its keys.
    e.preventDefault(); e.stopImmediatePropagation(); toGraph(); if (e.type === 'keydown') pane.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, shiftKey: e.shiftKey, altKey: e.altKey, bubbles: true, composed: true }));
  };
  const KEYS = ['keydown', 'keypress', 'keyup'];
  // X has one-key shortcuts, for example N for a new post. They must not start while the graph is open.
  for (const type of KEYS) { window.addEventListener(type, onPageKey, true); host.addEventListener(type, e => e.stopPropagation()); }

  const pageOverflow = document.documentElement.style.overflow;
  function close() {
    if (sending) { setStatus('Sending the reply. The graph can close after that.'); return; }
    closeJot(); putMarks('quote'); putMarks('note'); putMarks('note-open');
    closed = true; clearInterval(newsTimer); system.removeEventListener('change', onSystem);
    // Saves what is loaded so far. The browser finishes the save before it closes the database.
    (rootId && connected ? savePosts() : Promise.resolve()).then(() => database?.then(d => d.close(), () => {}));
    window.removeEventListener('blur', onBlur); window.removeEventListener('keydown', onZoomKey, true); for (const type of KEYS) window.removeEventListener(type, onPageKey, true); setTimeout(() => window.navigation?.removeEventListener('navigate', onNavigate), 5000); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
    document.documentElement.style.overflow = pageOverflow;
    host.remove(); delete window.__tweetGraph;
    for (const n of nodes.values()) for (const x of [n, n.qv]) if (x) noInk(x);
    pageQueue.then(() => { if (!window.__tweetGraph && history.state?.tweetGraph) history.back(); });
  }
  // The graph has its own entry in the history of the tab: the browser's Back closes it, and Forward opens it again.
  // The entry has the address of the page, so X shows nothing else. While the graph works with X's page, the entries are not for this.
  function onHistory() {
    if (working || sending) return;
    if (history.state?.tweetGraph) return;
    if (preview) { preview.end(); history.forward(); } else close();
  }

  if (!window.__tweetGraphHistory) window.addEventListener('popstate', window.__tweetGraphHistory = () => { if (window.__tweetGraph) window.__tweetGraph.onHistory(); else if (history.state?.tweetGraph) openGraph(); });
  window.__tweetGraph = { close, select, onHistory, more: run, state: () => ({ status, running, finished, paused, posts: rootId ? count() : 0, rootId, cards: shown.map(n => ({ id: n.id, parent: n.parent, x: n.x, y: n.y, h: n.h, missing: !!n.missing })) }) };
  document.documentElement.style.overflow = 'hidden';
  document.body.append(host);
  toGraph();

  const open = location.pathname.match(/\/status(?:es)?\/(\d+)/);
  template = savedTemplate();
  if (!open) showMessage('Open a post on X first, then click the bookmarklet.');
  else { if (!history.state?.tweetGraph) history.pushState({ ...history.state, tweetGraph: true }, '', location.href); startId = open[1]; run(); }
})();
