import { spawn } from 'node:child_process'; import http from 'node:http'; import net from 'node:net'; import { readFileSync, writeFileSync } from 'node:fs'; import { deflateRawSync } from 'node:zlib';
// A page with the same kind of script policy as X: a nonce, and no unsafe-eval.
const srv = http.createServer((q, r) => { r.setHeader('content-security-policy', "default-src 'self'; script-src 'self' 'nonce-abc123' 'unsafe-inline' 'wasm-unsafe-eval'; script-src-attr 'none'; img-src 'self' data: blob:; connect-src 'self' data: blob:"); r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>start</title><script nonce="abc123">window.page=1</script><p>page</p>'); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
writeFileSync('/tmp/tgv/ff/profile/user.js', 'user_pref("marionette.port", 28799);user_pref("datareporting.policy.dataSubmissionEnabled", false);user_pref("app.update.enabled", false);user_pref("browser.shell.checkDefaultBrowser", false);');
const ff = spawn('/Applications/Firefox.app/Contents/MacOS/firefox', ['--headless', '--marionette', '--remote-allow-system-access', '--no-remote', '--profile', '/tmp/tgv/ff/profile'], { stdio: 'ignore' });
let s; for (let i = 0; i < 60 && !s; i++) { await new Promise(r => setTimeout(r, 300)); s = await new Promise(r => { const c = net.connect(28799, '127.0.0.1', () => r(c)); c.on('error', () => r(null)); }); }
let buf = Buffer.alloc(0); const wait = new Map(); s.on('data', d => { buf = Buffer.concat([buf, d]); for (;;) { const i = buf.indexOf(58); if (i < 0) return; const n = +buf.subarray(0, i); if (buf.length < i + 1 + n) return; const m = JSON.parse(buf.subarray(i + 1, i + 1 + n)); buf = buf.subarray(i + 1 + n); if (Array.isArray(m)) wait.get(m[1])?.(m); } });
let id = 0; const cmd = (name, p = {}) => new Promise((ok, no) => { const k = ++id, b = Buffer.from(JSON.stringify([0, k, name, p])); wait.set(k, m => m[2] ? no(new Error(m[2].message.slice(0, 300))) : ok(m[3])); s.write(b.length + ':'); s.write(b); });
try {
  const v = await cmd('WebDriver:NewSession', {}); console.log('Firefox', v.capabilities.browserVersion);
  const chrome = async (script, args = []) => { await cmd('Marionette:SetContext', { value: 'chrome' }); return (await cmd('WebDriver:ExecuteAsyncScript', { script, args, scriptTimeout: 20000 })).value; };
  const click = async code => { // As a click on a bookmark: saves it, and opens the saved address.
    await cmd('Marionette:SetContext', { value: 'content' }); await cmd('WebDriver:Navigate', { url: `http://127.0.0.1:${srv.address().port}/` });
    const saved = await chrome(`const done = arguments[arguments.length - 1], [url] = arguments; (async () => { const w = Services.wm.getMostRecentWindow('navigator:browser'); try { const b = await w.PlacesUtils.bookmarks.insert({ parentGuid: w.PlacesUtils.bookmarks.toolbarGuid, title: 't', url }); w.openTrustedLinkIn(b.url.href, 'current', { allowInheritPrincipal: true, allowPopups: false }); done('saved'); } catch (e) { done('not saved: ' + String(e.message).slice(0, 160)); } })();`, [code]);
    await new Promise(r => setTimeout(r, 900)); await cmd('Marionette:SetContext', { value: 'content' }); return `${saved}; title now: ${(await cmd('WebDriver:GetTitle')).value}`;
  };
  console.log('small bookmark:          ', await click("javascript:void(document.title='ran')"));
  for (const n of [60000, 65500, 65600, 120000]) console.log(`${n} characters:`.padEnd(25), await click(`javascript:/*${'a'.repeat(n - 45)}*/void(document.title='ran')`));
  const z = deflateRawSync("document.title='ran from compressed code'").toString('base64'), load = how => `javascript:(async()=>{const b=Uint8Array.from(atob('${z}'),c=>c.charCodeAt(0)),t=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();${how}})().catch(e=>{document.title='error: '+e.message});void 0`;
  console.log('eval:                    ', await click(load('(0,eval)(t)')));
  console.log('script with page nonce:  ', await click(load("const s=document.createElement('script');s.nonce=document.querySelector('script[nonce]').nonce;s.textContent=t;document.head.append(s)")));
} catch (e) { console.log('problem:', e.message); } finally { ff.kill(); srv.close(); s?.destroy(); }
