// The reader of the net's image, the same as in the bookmark for Firefox. Made by classifier/net/image.mjs: do not edit it by hand.
const list = s => new Set(s.split(/\s+/));
const WORDS = {
  praise: list(`love loved loving lovely great good nice beautiful gorgeous amazing awesome cool best perfect perfectly fantastic excellent thanks thank thankful congrats congratulations handy useful brilliant wonderful impressive impressed incredible helpful glad happy fun elegant clever favorite favourite wow respect bravo legend gem masterpiece stunning smart underrated solid neat sweet superb outstanding delightful charming enjoyed enjoy adore adorable obsessed goat kudos thx ty cheers appreciate grateful inspiring talented yay hero crisp proud deserved deserves nailed finally insightful goosebumps chills hats yep yes agree agreed omg cute comfy genial bueno buenísimo gracias danke toll merci parfait génial perfekt schön increíble excelente fantastisch belo linda lindo maravilha bravissimo bellissimo grazie obrigado endlich`),
  insult: list(`bad terrible awful horrible trash garbage worst worse stupid useless hate hated broken ugly boring sucks suck shit shitty bullshit fuck fucking fucked crap ridiculous overrated disappointing disappointed pointless annoying dumb idiot idiots morons moron pathetic lazy confusing misleading fake scam worthless nonsense lame disgusting embarrassing nope nah ruined ruins ruin weird cringe mess clown clowns ashamed shame gross ripoff greedy corrupt liar liars lies lying flawed meh unusable unreadable unwatchable insulting offensive rude arrogant ignorant exhausting nightmare disaster failure waste wasted dreadful tasteless bland clueless hypocrite censorship propaganda mediocre dull tacky unfair slop jarring irritating irrelevant evil peor malo schlecht mierda basura furchtbar onzin nul ass asshole assholes racist misogynistic pedo pedos`),
  not: list(`not no never dont isnt arent cant wont didnt doesnt wasnt werent havent hasnt couldnt wouldnt shouldnt nobody nothing without neither nor hardly barely none least nicht kein keine nunca pas`),
  asks: list(`shouldnt couldnt wouldnt isnt arent dont doesnt didnt what whats why how hows when where wheres who whos which is are does do did can could will would has have anyone anybody any was were may whether wonder wondering curious wie warum wo wann gibt como donde cuando qué por pourquoi`),
  but: list(`but though however although except yet tho otherwise aber pero mais doch`),
  oh: list(`oh another again sure totally clearly obviously yeah genius imagine surely definitely course literally shocking wonders groundbreaking revolutionary apparently`),
  trouble: list(`crash crashes crashed bug bugs buggy ads fee fees delay delayed meeting monday ban banned error errors tax queue waiting deleted deletes delete password popup subscription login paywall bill missing removed fails failed break breaks broke problem problems issue issues freezes lag lags laggy expensive overpriced unanswered closed cancelled canceled refund spam watermark noise blurry silence locked suspended ram battery privacy`),
  i: list(`i im ive id ill my me mine we our us weve were myself ich mein yo mi je`),
  did: list(`did had got took went tried used worked learned grew wore quit slept lost spent moved switched turned built made found ran sat played lived remember remembered bought sold fixed broke watched started stopped finished gave told asked called saw heard left came felt thought wrote read yesterday ago once years weeks months hours days last since when switched`),
  is: list(`is are was were be been will would has have means mean shows show proves causes cause made makes make claims claim says said seems became becomes happens leads caused shaped driven influenced provides treats exists contains costs works runs always every all most mostly ist sind son es est`),
  should: list(`should shouldnt must ought better consider recommend suggest advice lesson avoid instead könnte sollte deberías`),
  asked: list(`do dont keep go focus remember please pls add let make put give allow bring fix use try stop consider change turn get keep remove read check look watch bitte haz mach`),
  doubt: list(`false untrue incorrect wrong inaccurate disagree disputed doubt doubtful unlikely plausible plausibly implausible actually opposite evidence proof source citation debunked myth unaware aware skeptical unclear questionable supposedly rather contrary misunderstanding misread hardly exaggerated overstated`),
  reports: list(`says said say told according reportedly reports reported claims claimed argues argued critics experts officials sources questioned announced warned admitted denied studies study researchers journalists poll survey`),
  maybe: list(`maybe perhaps might could may probably possibly seems seem seemed guess suppose apparently somewhat likely unsure plausibly plausible`),
  certain: list(`always never every everyone nobody all none must obviously clearly definitely certainly undeniably fact truth period only`),
  danger: list(`risk risks risky danger dangers dangerous doom doomed threat threatens threatening crisis collapse catastrophe catastrophic disaster war die dies died dying death dead kill kills fear afraid scary scared worried worry worries anxious lose losing loses lost harm harms harmful hurt suffer suffering decline declining ruin destroy destroys destroyed extinct extinction emergency hopeless inevitable irreversible worse worst late sadly unfortunately poverty hunger fragile`),
  hope: list(`hope hopeful hopefully future better improve improves improving improved grow grows growing growth opportunity solve solves solved progress promising optimistic possible achieve succeed success stronger healthier cheaper easier safer cure recover recovery realize dream dreams bright excited thrive flourish forward`),
  you: list(`you your youre yourself youve youll yours du dein tu tus vous ihr`),
  so: list(`because so therefore thus hence if then since cause reason means lesson point which result unless until weil porque`),
};
const ROLL = /🙄|😒|(?:^|\s)\/s\b|["“][\p{L}]{2,}(?: [\p{L}]+)?["”](?!\S)|…$|\.\.\.$/gu, HAPPY = /[❤♥🔥👏😍🎉🙌💯🥰😊👍✨]/gu, LAUGH = /😂|🤣|💀|\b(?:lol|lmao|lmfao|(?:ha){2,}h?)\b/gi;

const FIXED = /\b(?:w[io]ns? over|kind of|right now|good morning|used to|as well|at best|great deal|best practices?|no problem|no doubt|not only|of course|like that|last (?:year|week|month|night)|make sure|at all|social cover|common sense|(?:open |closed )?source code|(?:open|closed)[ -]source|just in case|good luck)\b/gi;
export const INPUTS = ['praise', 'insult', 'not', '?', 'asks', 'but', 'oh sure', 'trouble', 'happy sign', 'eye-roll', 'LOUD', 'laugh', 'link', 'short', 'I, my', 'did', 'is, will', 'names, numbers', 'should', 'do this', 'doubt', 'so, because', 'long', 'reports', 'maybe', 'certain', 'danger', 'hope', 'you', 'not → good', 'not → bad'];
const REALLY = /\b(?:(?:so |wait,? )*you['’]?re telling me|let me get this straight|you don['’]?t say|what could (?:possibly )?go wrong|just what (?:i|we) needed|exactly what (?:i|we) needed)\b/gi;
export function look(text) {
  const fixed = [...text.matchAll(FIXED)].map(m => [m.index, m.index + m[0].length]);
  const w = [...text.matchAll(/https?:\/\/\S+|\bt\.co\/\S+|[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu)].map(m => ({ raw: m[0], key: m[0].toLowerCase().replace(/['’]/g, ''), at: [m.index, m.index + m[0].length], link: /^(https?:|t\.co)/.test(m[0]) }));
  const plain = w.filter(x => !x.link), free = plain.filter(x => !fixed.some(f => x.at[0] >= f[0] && x.at[1] <= f[1]));
  const have = (name, max) => { const s = (['did', 'is', 'i', 'you', 'not'].includes(name) ? plain : free).filter(x => WORDS[name].has(x.key)).map(x => x.at); return [Math.min(max, s.length), s]; };
  const bare = text.replace(/https?:\/\/\S+/g, m => ' '.repeat(m.length)); // A ? inside a link is no question.
  const rx = r => { const s = [...bare.matchAll(r)].map(m => [m.index, m.index + m[0].length]); return [s.length ? 1 : 0, s]; };
  const first = (name) => plain[0] && WORDS[name].has(plain[0].key) ? [1, [plain[0].at]] : [0, []];
  const loud = plain.filter(x => /^\p{Lu}{3,}$/u.test(x.raw)), names = plain.filter((x, i) => (i > 0 && /^\p{Lu}\p{L}/u.test(x.raw) && !loud.includes(x)) || /^\d/.test(x.raw) || (loud.includes(x) && loud.length < 2));
  // A "not" changes a word only when it stands at most three words before it.
  const near = name => { const s = []; plain.forEach((x, i) => { if (!free.includes(x) || !WORDS[name].has(x.key)) return; const n = plain.slice(Math.max(0, i - 3), i).find(q => WORDS.not.has(q.key)); if (n) s.push(n.at, x.at); }); return [s.length ? 1 : 0, s]; };
  const oh = have('oh', 1), really = rx(REALLY);
  const ends = plain.length ? [[plain[0].at[0], plain.at(-1).at[1]]] : [];
  const r = [have('praise', 2), have('insult', 2), have('not', 1), rx(/\?/g), first('asks'), have('but', 1), [Math.max(oh[0], really[0]), [...really[1], ...oh[1].filter(a => !really[1].some(b => a[0] >= b[0] && a[1] <= b[1]))]], have('trouble', 2), rx(HAPPY), rx(ROLL),
    loud.length > 1 && loud.length > plain.length * 0.3 ? [1, loud.map(x => x.at)] : [0, []], rx(LAUGH), w.some(x => x.link) ? [1, w.filter(x => x.link).map(x => x.at)] : [0, []],
    plain.length && plain.length < 4 ? [1, ends] : [0, []], have('i', 1), have('did', 2), have('is', 1), [Math.min(2, names.length), names.map(x => x.at)], have('should', 1), first('asked'), have('doubt', 2), have('so', 1), plain.length > 7 ? [1, ends] : [0, []],
    have('reports', 2), have('maybe', 1), have('certain', 1), have('danger', 2), have('hope', 2), have('you', 1), near('praise'), near('insult')];
  return { x: r.map(a => a[0]), spans: r.map(a => a[1]) };
}


export const ACTS = ['asks', 'informs', 'argues', 'objects', 'urges', 'tells', 'plays', 'praises', 'criticizes', 'connects', 'reflects'], TONES = ['warm', 'amused', 'hopeful', 'critical', 'angry', 'sarcastic', 'worried', 'sad', 'neutral'];
// Words, emoji and signs of a text, in lower case. A link and an @name become one token each.
export function tokens(text, most = 80) {
  const s = String(text || '').replace(/https?:\/\/\S+|\bhttps?\b|\b(?:t\.co|pic\.twitter\.com)\/\S+/gi, ' \u0001 ').replace(/@\w+/g, ' \u0002 ').toLowerCase()
    .replace(/[\u2018\u2019]/g, "'").replace(/[\ufe0f\u200d\u{1f3fb}-\u{1f3ff}]/gu, '').replace(/\d+/g, '0').replace(/(.)\1{2,}/gu, '$1$1$1');
  return (s.match(/[\p{L}\p{M}\p{N}'\u0001\u0002]+|\.{2,}|[?!.,…:;"()*#$%]|\p{Extended_Pictographic}/gu) || []).slice(0, most);
}
// The places of the words of the last sentence, when there is a sentence before it. A link, a name or a sign at the end does not count as a sentence.
export function lastAt(t) {
  const isWord = w => /[\p{L}\p{N}]/u.test(w); let z = t.length; while (z && !isWord(t[z - 1])) z--;
  let a = z; while (a && !/^(?:[.!?…]|\.{2,})$/.test(t[a - 1])) a--;
  return t.slice(0, a).some(isWord) ? t.map((_, i) => i).slice(a).filter(i => !/[\u0001\u0002]/.test(t[i])).slice(-40) : [];
}
export function lastWords(text) { const t = tokens(text, 1000); return lastAt(t).map(i => t[i]); }
// Breaks a post into parts, for the graph, the page and the tests.
const LINK = /https?:\/\/\S+/g;
export function pieces(text) {
  const masked = text.replace(LINK, m => '\u0003'.repeat(m.length)), out = []; let from = 0; // A dot inside a link is no end.
  const add = to => { const t = text.slice(from, to); if (t.trim()) { const words = (t.replace(LINK, ' link ').match(/[\p{L}\p{N}'’]+/gu) || []).length, last = out.at(-1); if (last && (words < 4 || last.words < 4)) { last.to = to; last.words += words; } else out.push({ from, to, words }); } from = to; };
  for (const m of masked.matchAll(/(?:(?<!\.)[.](?!\.)|[!?]+)["”')\]]*(?:\s*\p{Extended_Pictographic}\ufe0f?)*(?=\s|$)\s*|\s*\n\s*/gu)) { const before = masked.slice(from, m.index); if (/\b(?:mr|mrs|dr|vs|etc|e\.g|i\.e|st|no)$/i.test(before) || /(?:^|\n)\s*\d+$/.test(before)) continue; add(m.index + m[0].length); }
  add(text.length); return out;
}
// The net from its numbers `d`, and the votes `b`: ten bytes for each word, with two votes of four bits in each byte. Without words, it is the reserve net: only the clues and the named neurons decide.
export function makeNet(d, b) {
  const vote = (p, step) => step.map((s, i) => ((b[p * 10 + (i >> 1)] >> i % 2 * 4 & 15) - 7) * s), words = new Map(), ends = new Map(); let last = '', i = -1;
  const list = d.words ? d.words.split('~').map(l => last = last.slice(0, parseInt(l[0], 36)) + l.slice(1)) : [];
  list.forEach((w, j) => words.set(w, vote(j, d.step))); d.last.forEach((gap, j) => ends.set(list[i += gap], vote(list.length + j, d.lastStep)));
  const layer = (W, x) => W.map(r => r.slice(0, -1).reduce((s, w, k) => s + w * x[k], r.at(-1))), best = v => v.map((s, k) => [s, k]).sort((a, c) => c[0] - a[0]);
  const share = v => { const top = Math.max(...v), e = v.map(x => Math.exp(x - top)), sum = e.reduce((a, c) => a + c, 0); return e.map(x => x / sum); }, scaled = l => l.map(x => ({ at: x.at, v: x.v.map(a => a / Math.sqrt(l.length)) }));
  return text => {
    const t = tokens(text, 1000), pairs = t.slice(1).map((w, k) => ({ at: [k, k + 1], v: words.get(t[k] + '_' + w) })).filter(x => x.v), one = t.map((w, k) => ({ at: [k], v: words.get(w) || d.unknown }));
    const all = [...scaled(t.length ? [...one, ...pairs] : [{ at: [], v: d.unknown }]), ...scaled(ends.size ? lastAt(t).map(k => ({ at: [k], v: ends.get(t[k]) || d.lastUnknown })) : [])];
    const output = layer(d.W2, layer(d.W1, look(text).x).map(v => Math.max(0, v))).map((v, k) => all.reduce((s, a) => s + a.v[k], v)), does = share(output.slice(0, ACTS.length)), sounds = share(output.slice(ACTS.length));
    const [a, c] = best(does), [f] = best(sounds), act = ACTS[a[1]], tone = TONES[f[1]], known = a[0] >= (d.needs[act] ?? 2), felt = f[0] >= (d.needs[tone] ?? 2);
    // The reserve net says nothing when it is not sure: no weak color, and no "maybe".
    return { does, sounds: d.words || felt ? sounds : TONES.map(n => +(n === 'neutral')), act, tone, actSure: d.words || known ? a[0] : 0, toneSure: f[0], known, felt, second: known && c[0] >= 0.2 ? ACTS[c[1]] : null, vote: { tokens: t, all } };
  };
}
// The grey values of a PNG, read without a canvas: a browser with strict privacy settings changes the pixels that a page reads from a canvas.
export async function pixels(file) {
  const u = new Uint8Array(file), v = new DataView(file), zip = []; let p = 8, palette, width, kind;
  while (p < u.length) { const n = v.getUint32(p), name = String.fromCharCode(...u.slice(p + 4, p + 8)), part = u.slice(p + 8, p + 8 + n); if (name === 'IHDR') { width = v.getUint32(p + 8); kind = part[9]; } if (name === 'PLTE') palette = part; if (name === 'IDAT') zip.push(part); p += n + 12; }
  const raw = new Uint8Array(await new Response(new Blob(zip).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), size = [1, , 3, 1, 2, , 4][kind], row = width * size, out = [];
  let up = new Uint8Array(row);
  for (let at = 0; at + row < raw.length; at += row + 1) {
    const line = raw.slice(at + 1, at + 1 + row), how = raw[at];
    for (let i = 0; i < row; i++) { const a = i < size ? 0 : line[i - size], b = up[i], c = i < size ? 0 : up[i - size], e = a + b - c, x = Math.abs(e - a), y = Math.abs(e - b), z = Math.abs(e - c); line[i] += [0, a, b, a + b >> 1, x <= y && x <= z ? a : y <= z ? b : c][how]; }
    for (let i = 0; i < row; i += size) out.push(palette ? palette[line[i] * 3] : line[i]);
    up = line;
  }
  return new Uint8Array(out);
}
// What is in the image: the length of the text, the text (JSON), and the votes. `sum` is the start of the SHA-256 of all of it.
export function unpack(all) { const n = new DataView(all.buffer), text = n.getUint32(0), end = n.getUint32(4); return { d: JSON.parse(new TextDecoder().decode(all.slice(8, 8 + text))), b: all.slice(8 + text, end), at: 8 + text, end }; }
export async function sumOf(all) { const end = new DataView(all.buffer).getUint32(4); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', all.slice(0, end))).slice(0, 16)].map(x => x.toString(16).padStart(2, '0')).join(''); }
// Another image than the one with this checksum is not accepted.
export async function readNet(file, sum) { const all = await pixels(file); if (await sumOf(all) !== sum) throw new Error('This is not the image of the net.'); const { d, b } = unpack(all); return makeNet(d, b); }

export const HIDDEN = ["honest praise","plain insult","not + good","not + bad","good BUT bad","friendly + trouble","real question","angry question","a link","states a fact","quotes someone","tells a story","gives advice","doubts it","gives a reason","sees danger","sees hope","points a finger"], SUM = '62c61d2ca7a4e76a98983a687f7dbae6', VERSION = 18;
