// The extension: loads dist/extension in headless Chrome, clicks its toolbar icon, and checks the graph.
process.env.N ||= '12';
import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const { server } = await import('./mock.mjs'), dist = new URL('../dist/extension/', import.meta.url), read = f => readFileSync(new URL(f, dist), 'utf8');
const manifest = JSON.parse(read('manifest.json')); assert.deepEqual(manifest.permissions, ['activeTab', 'scripting']); for (const k of ['host_permissions', 'content_scripts', 'optional_permissions']) assert.equal(manifest[k], undefined, `no ${k}`);
assert.equal(read('graph.js').trim(), decodeURIComponent(readFileSync(new URL('../dist/bookmarklet.txt', import.meta.url), 'utf8').slice('javascript:'.length)), 'the extension and the bookmark have the same code');
// The addresses on which the graph may start.
const line = /const ON_X = (\/.*\/);/, onX = new RegExp(read('background.js').match(line)[1].slice(1, -1));
for (const u of ['https://x.com/ada/status/1', 'https://x.com/home', 'https://twitter.com/ada/status/1', 'https://mobile.x.com/ada/status/1']) assert.ok(onX.test(u), u);
for (const u of ['', 'http://x.com/ada/status/1', 'https://x.com.evil.test/ada/status/1', 'https://notx.com/ada/status/1', 'https://evil.test/https://x.com/ada/status/1', 'https://x.com@evil.test/']) assert.ok(!onX.test(u), u);

// The test page is on localhost, so the copy for the test also starts there.
const copy = join(mkdtempSync(join(tmpdir(), 'tgv-ext-')), 'extension'); cpSync(fileURLToPath(dist), copy, { recursive: true });
writeFileSync(join(copy, 'background.js'), read('background.js').replace(line, `const ON_X = /^http:\\/\\/localhost:/;`));
// Chrome loads an extension for a test only through a pipe, not through a port.
const proc = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tgv-chrome-'))}`, '--window-size=1440,900', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let id = 0, buf = ''; const pending = new Map(), sleep = ms => new Promise(r => setTimeout(r, ms));
proc.stdio[4].setEncoding('utf8').on('data', d => { const parts = (buf + d).split('\0'); buf = parts.pop(); for (const t of parts) { const m = JSON.parse(t), p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } } });
proc.on('exit', () => { for (const p of pending.values()) p.reject(new Error('Chrome exited')); });
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { pending.set(++id, { resolve, reject }); proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
try {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://localhost:${server.address().port}`, ext = (await send('Extensions.loadUnpacked', { path: copy })).id;
  const targets = async f => (await send('Target.getTargets', f ? { filter: f } : {})).targetInfos, evalIn = async (sessionId, expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const { targetId: page } = await send('Target.createTarget', { url: 'about:blank', newWindow: true }), { sessionId: tab } = await send('Target.attachToTarget', { targetId: page, flatten: true });
  const go = async url => { await send('Page.navigate', { url }, tab); await sleep(800); };
  const click = async () => { await send('Extensions.triggerAction', { id: ext, targetId: (await targets([{ type: 'tab' }])).find(t => t.url.startsWith('http')).targetId }); await sleep(500); };
  const badge = async () => { const w = (await targets()).find(t => t.type === 'service_worker' && t.url.includes(ext)), { sessionId } = await send('Target.attachToTarget', { targetId: w.targetId, flatten: true }); return evalIn(sessionId, `chrome.tabs.query({}).then(l => chrome.action.getBadgeText({ tabId: l.at(-1).id }))`); };
  const has = () => evalIn(tab, '!!window.__tweetGraph');

  await go(`${base}/ada/status/1000`); assert.equal(await has(), false, 'nothing runs before the click');
  await click(); assert.equal(await has(), true, 'a click opens the graph');
  let s; for (let i = 0; i < 500; i++) { s = await evalIn(tab, 'window.__tweetGraph.state()'); if (s.finished) break; await sleep(50); }
  assert.ok(s.finished && s.posts > 5, `the thread loads: ${s.status}`); assert.equal(await badge(), '');
  writeFileSync(new URL('../dist/test-extension.png', import.meta.url), Buffer.from((await send('Page.captureScreenshot', {}, tab)).data, 'base64'));
  await click(); assert.equal(await has(), false, 'a second click closes it');
  await go(base.replace('localhost', '127.0.0.1') + '/ada/status/1000'); await click(); assert.equal(await has(), false, 'on another site it does not run'); assert.equal(await badge(), '!', 'and the icon shows a sign');
  await go(`${base}/ada/status/1000`); assert.equal(await badge(), '', 'the sign goes away on the next page');
  console.log('ok: extension');
} finally { proc.kill('SIGKILL'); server.close(); server.closeAllConnections(); }
