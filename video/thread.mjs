// The invented thread of the demo video and of the pictures on the main page. All people and posts are made up.
process.env.N = '1';
import { LINES } from '../site/try/thread.js';
const mock = await import('../test/mock.mjs');
const { server, posts, addReply, people } = mock;
people.splice(0, people.length, 'Mira', 'Theo', 'June', 'Sol', 'Ines', 'Kai', 'Noor', 'Lev', 'Ada', 'Bo', 'Tess', 'Omar', 'Ravi', 'Lena', 'Yuki');
// What each post does and how it sounds, for the film. The pictures use the labels of the real net.
const LABELS = 'tells|sad,worried;asks|;informs|;connects|hopeful;argues|critical;criticizes|angry,critical;plays|amused;tells|sad;praises|warm,amused;connects|sad,warm,hopeful;tells|worried,amused;argues|;plays|amused;asks|worried;informs|;connects|warm;informs|hopeful;objects|critical;argues|critical;urges|hopeful;connects|hopeful;plays|amused;asks|;informs|;praises|warm'.split(';').map(x => x.split('|'));
/** The posts for the film: the number of the post that each one answers, its person, likes, text and labels. */
export const film = LINES.map(([up, who, likes, text], i) => ({ up, who, likes, text, does: LABELS[i][0], sounds: LABELS[i][1].split(',').filter(Boolean) }));
const made = [], start = Date.now() - 9 * 36e5;
for (const [up, who, likes, text] of LINES) {
  const p = up === null ? posts[0] : addReply(made[up].id);
  made.push(Object.assign(p, { who: people.indexOf(who), likes, text, time: start + made.length * 19 * 6e4 }));
}
export const ids = made.map(p => p.id);
/** The ID of the first post of a person that has this text. */
export const idOf = text => made.find(p => p.text.includes(text)).id;

// The thread as one column, in place of the plain page of the tests.
const safe = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const column = `<style>
html { scrollbar-width: none; } body { margin: 0; font: 15px/1.45 -apple-system, sans-serif; color: #18181b; }
article, [data-testid=SideNav_AccountSwitcher_Button] { position: absolute; left: -9999px; }
.col { width: 560px; margin: 0 auto; border: solid #e4e4e7; border-width: 0 1px; }
.p { display: flex; gap: 12px; padding: 14px 16px; border-bottom: 1px solid #e4e4e7; } .p i { flex: none; width: 36px; height: 36px; border-radius: 50%; }
.p small { display: block; color: #62626b; font-size: 13px; } .p b + small { display: inline; margin-left: 6px; }
</style><div class="col">${made.map((p, i) => `<div class="p"><i style="background:hsl(${p.who * 67 % 360} 42% 62%)"></i><div><b>${people[p.who]}</b><small>${i ? `${9 - Math.floor(i * 19 / 60)}h` : '9h'}</small>${i ? `<small>Replying to ${people[made.find(q => q.id === p.parent).who]}</small>` : ''}<div>${safe(p.text)}</div></div></div>`).join('')}</div>`;
const answer = server.listeners('request')[0]; server.removeAllListeners('request');
/** Starts the server. `pages` gives extra pages: path -> HTML. */
export async function serve(pages = {}) {
  server.on('request', (req, res) => {
    const page = pages[new URL(req.url, 'http://x').pathname];
    if (page) { res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end(page); }
    const set = res.setHeader.bind(res), end = res.end.bind(res); // The video shows the page in a frame.
    res.setHeader = (k, v) => k === 'x-frame-options' ? res : set(k, k === 'content-type' && v === 'text/html' ? 'text/html; charset=utf-8' : v);
    res.end = b => end(typeof b === 'string' ? b.replace('<h1>Mock thread page</h1>', () => column).replace('Test Person', 'You').replace('@tester', '@you').replace('-tester', '-you') : b);
    answer(req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { at: `http://localhost:${server.address().port}`, stop: () => { server.close(); server.closeAllConnections(); } };
}
/** The parts that single posts play in the film, by their number in LINES. */
export const cast = {
  order: [4, 10, 1, 15, 6, 19, 24, 11, 8, 17, 22, 5, 13, 2, 21, 16, 9, 14, 7, 23, 3, 18, 12, 20], replies: 214, // The order in the column.
  lost: 15, hero: 4, mark: 'it is slow', answer: 'Slow to write, but fast to remember.', follow: 9, four: [1, 4, 6, 15], say: ['asks', 'argues', 'jokes', 'connects'],
  why: 9, feel: { warm: .62, amused: .1, hopeful: .55, worried: .12, sad: .66, sarcastic: .05, critical: .1, angry: .05 }, wrong: 'Connects · sad', right: 'Connects · hopeful', options: ['warm', 'amused', 'hopeful', 'sad'], pickWrong: 3, pickRight: 2,
};
