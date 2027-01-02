// Makes the picture that X and other sites show for a link to the website: node video/preview.mjs -> site/media/preview.jpg. All posts and people in it are invented.
import { writeFileSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { launch } from '../test/cdp.mjs'; import { LINES } from '../site/try/thread.js'; import { faceOf } from '../site/try/faces.js';
const R = fileURLToPath(new URL('../', import.meta.url)), W = 1200, H = 630;
// The number of the post in the thread, its place (left, top), its size, and its labels from the net.
const CARDS = [[0, 690, 34, .8, 'tells', ['sad']], [4, 520, 236, .8, 'argues', ['critical']], [1, 910, 236, .8, 'asks', []], [8, 480, 478, .8, 'praises', ['warm']], [5, 866, 462, .8, 'criticizes', ['angry', 'critical']]], LINKS = [[0, 1], [0, 2], [1, 3], [1, 4]];
const c = await launch({ width: W, height: H, args: ['--hide-scrollbars', '--allow-file-access-from-files'] }); c.on((m, p) => { if (m === 'Runtime.exceptionThrown') console.log(p.exceptionDetails.exception?.description); });
function draw(cards, links) { // This runs in film.html, with its parts.
  document.querySelectorAll('#paint, #night, #world, #over').forEach(e => e.remove()); document.body.style.cssText = 'width:1200px;height:630px;position:relative';
  const bg = document.querySelector('#bg'); ['#ffcf96', '#b3d3ff', '#bdeecb', '#ffbfe0'].forEach((tint, i) => { const b = bg.children[i]; b.style.cssText = `width:1400px;height:1000px;margin:0;background:radial-gradient(closest-side, ${tint}, ${tint}b0 35%, ${tint}50 65%, ${tint}00);left:${[-500, 500, -500, 560][i]}px;top:${[-420, -420, 180, 130][i]}px`; });
  const top = document.createElement('div'); top.style.cssText = 'position:absolute;inset:0;overflow:hidden'; document.body.append(top);
  for (const [x, y, r, color] of [[120, 210, 118, '#ffd23f'], [395, 185, 112, '#ff9ac0'], [255, 110, 104, '#a9dcff'], [330, 372, 84, '#a8ecc0']]) splat(top, x, y, r, color, 0)(3);
  const mark = svg(ICONS.logo); mark.style.cssText = 'position:absolute;left:206px;top:56px;width:100px;height:100px;color:#2a1d4f;stroke-width:2.2'; top.append(mark);
  const title = document.createElement('div'); title.className = 'big'; title.style.cssText = 'left:0;width:512px;right:auto;top:160px;font-size:132px;line-height:.92;color:#2a1d4f'; title.innerHTML = 'Thread<br>Graph'; top.append(title);
  const line = document.createElement('div'); line.className = 'tagline'; line.style.cssText = 'left:0;width:512px;right:auto;top:432px;font-size:37px;font-weight:380;color:#4a3f78'; line.textContent = 'See the whole conversation.'; top.append(line);
  const lines = svg('', 1); lines.setAttribute('viewBox', '0 0 1200 630'); lines.style.cssText = 'position:absolute;inset:0;width:1200px;height:630px;color:#8b93a5;stroke-width:3.5'; top.append(lines);
  const made = cards.map(p => { const k = card({ ...p, kids: Array(p.replies) }); k.feelings = p.sounds; top.append(k.e); k.e.style.cssText += `;left:${p.x}px;top:${p.y}px;transform-origin:0 0;transform:scale(${p.size})`; k.h = k.e.offsetHeight * p.size; ink(k); return { ...p, ...k }; });
  lines.innerHTML = links.map(([a, b]) => { const A = made[a], B = made[b], x = A.x + 220 * A.size, y = A.y + A.h, X = B.x + 220 * B.size, d = (B.y - y) * .6; return `<path d="M${x} ${y}C${x} ${y + d} ${X} ${B.y - d} ${X} ${B.y}"/>`; }).join('');
}
try { await c.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false }); await c.send('Page.navigate', { url: pathToFileURL(R + 'video/film.html').href }); await c.sleep(600);
  const cards = CARDS.map(([i, x, y, size, does, sounds]) => ({ x, y, size, does, sounds, who: LINES[i][1], likes: LINES[i][2], text: LINES[i][3], replies: LINES.filter(l => l[0] === i).length })), order = [...new Set(cards.map(p => p.who))];
  await c.evaluate(`Promise.all(['750 90px', 'italic 300 90px'].map(f => document.fonts.load(f + ' Fraunces'))).then(() => { faces = ${JSON.stringify(order.map(w => faceOf(w)))}; (${draw})(${JSON.stringify(cards)}, ${JSON.stringify(LINKS)}); })`); await c.sleep(500);
  writeFileSync(R + 'site/media/preview.jpg', Buffer.from((await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data, 'base64'));
} finally { c.close(); }
