// A tiny neural net with weights written by hand. No training: each number is a decision.
// It reads one sentence at a time, always with the same weights: inputs -> hidden neurons (ReLU) -> two sets of answers.
// The first set says what the sentence does, and the second says how it sounds. The two winners together give a blend.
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

// In these phrases, the words do not have their usual meaning.
const FIXED = /\b(?:w[io]ns? over|kind of|right now|good morning|used to|as well|at best|great deal|best practices?|no problem|no doubt|not only|of course|like that|last (?:year|week|month|night)|make sure|at all|social cover|common sense|(?:open |closed )?source code|(?:open|closed)[ -]source|just in case|good luck)\b/gi;
export const INPUTS = ['praise', 'insult', 'not', '?', 'asks', 'but', 'oh sure', 'trouble', 'happy sign', 'eye-roll', 'LOUD', 'laugh', 'link', 'short', 'I, my', 'did', 'is, will', 'names, numbers', 'should', 'do this', 'doubt', 'so, because', 'long', 'reports', 'maybe', 'certain', 'danger', 'hope', 'you', 'not → good', 'not → bad'];
// Ways to say "I do not believe you" in a friendly voice.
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

// Each hidden neuron: how strongly each input pushes it (+) or holds it back (-). An input that is not named has no line to it.
const NEURONS = {
  'honest praise':     { praise: 2, insult: -3, 'not → good': -5, '?': -1, but: -2, 'oh sure': -2, trouble: -3, 'happy sign': 2, 'eye-roll': -4, short: 1, doubt: -1, danger: -1, reports: -2, bias: -1 },
  'plain insult':      { insult: 3, praise: -1, 'not → bad': -4, but: -1, trouble: 1, 'happy sign': -1, LOUD: 1, reports: -1, bias: -1 },
  'not + good':        { 'not → good': 2, '?': -1, 'happy sign': -1 },
  'not + bad':         { 'not → bad': 1, '?': -1, 'happy sign': 1, bias: 0 },
  'good BUT bad':      { praise: 2, insult: 2, not: 1, but: 4, trouble: 2, 'eye-roll': -2, should: -1, danger: 1, hope: 1, bias: -5 },
  'friendly + trouble':{ praise: 2, '?': -1, but: -3, 'oh sure': 2, trouble: 2, 'happy sign': -1, 'eye-roll': 3, LOUD: 1, laugh: 1, should: -2, doubt: -2, long: -1, reports: -2, bias: -3 },
  'real question':     { '?': 4, asks: 2, not: -1, insult: -2, 'eye-roll': -2, LOUD: -1, laugh: -1, doubt: -2, bias: -1 },
  'angry question':    { insult: 3, '?': 2, praise: -1, 'oh sure': 1, 'eye-roll': 1, LOUD: 2, bias: -3 },
  'a link':            { link: 4, insult: -1 },
  'states a fact':     { 'is, will': 2, 'names, numbers': 1, long: 2, certain: 1, reports: 2, '?': -2, asks: -1, 'I, my': -2, short: -2, should: -2, 'do this': -2, doubt: -2, bias: -2 },
  'quotes someone':    { reports: 3, 'names, numbers': 1, doubt: 1, 'I, my': -4, '?': -1, bias: -2 },
  'tells a story':     { 'I, my': 2, did: 2, long: 1, '?': -2, asks: -1, short: -2, should: -2, 'do this': -1, doubt: -1, reports: -1, maybe: -1, bias: -3 },
  'gives advice':      { should: 3, 'do this': 3, you: 1, long: 1, '?': -2, asks: -1, 'I, my': -1, did: -1, reports: -4, insult: -1, bias: -2 },
  'doubts it':         { doubt: 3, not: 2, but: 1, 'eye-roll': 1, long: 1, asks: -1, should: -1, reports: -1, bias: -3 },
  'gives a reason':    { 'so, because': 2, long: 2, 'is, will': 1, '?': -1, asks: -1, short: -1, bias: -3 },
  'sees danger':       { danger: 3, trouble: 1, certain: 1, maybe: -1, not: -1, hope: -1, laugh: -2, bias: -2 },
  'sees hope':         { hope: 3, maybe: 1, 'happy sign': 1, not: -3, danger: -1, trouble: -2, insult: -2, '?': -1, bias: -2 },
  'points a finger':   { you: 2, not: 1, insult: 2, trouble: 1, should: 1, certain: 1, LOUD: 1, praise: -3, hope: -2, '?': -1, maybe: -1, bias: -4 },
};
// What the sentence does.
const DOES = {
  question: { 'real question': 3, 'angry question': 1, 'doubts it': -1, 'friendly + trouble': -1 },
  claim:    { 'states a fact': 2, 'quotes someone': 1, 'gives a reason': 1, 'tells a story': -1, 'gives advice': -1, 'doubts it': -1, 'real question': -1, 'a link': -1 },
  pushback: { 'doubts it': 2, 'tells a story': -1, 'gives advice': -1, 'quotes someone': -1, 'a link': -1, 'honest praise': -1 },
  advice:   { 'gives advice': 3, 'states a fact': -1, 'real question': -1, 'doubts it': -1, 'quotes someone': -2 },
  story:    { 'tells a story': 2, 'gives advice': -1, 'doubts it': -1, 'real question': -1, 'a link': -1, 'quotes someone': -1 },
  link:     { 'a link': 2, 'real question': -1, 'honest praise': -1, 'plain insult': -1 },
  remark:   { bias: 2 },
};
// How it sounds.
const SOUNDS = {
  warm:      { 'honest praise': 3, 'not + bad': 2, 'plain insult': -2, 'not + good': -3, 'good BUT bad': -2, 'friendly + trouble': -2, 'angry question': -1, 'points a finger': -1 },
  cold:      { 'plain insult': 2, 'not + good': 2, 'angry question': 2, 'points a finger': 2, 'honest praise': -2, 'not + bad': -1, 'good BUT bad': -1, 'friendly + trouble': -1 },
  sarcastic: { 'friendly + trouble': 3, 'honest praise': -2, 'plain insult': -1, 'good BUT bad': -2, 'doubts it': -1 },
  worried:   { 'sees danger': 2, 'sees hope': -1, 'plain insult': -1, 'honest praise': -1, 'not + bad': -2 },
  hopeful:   { 'sees hope': 2, 'sees danger': -2, 'plain insult': -1, 'honest praise': -1, 'good BUT bad': -1 },
  mixed:     { 'good BUT bad': 4, 'honest praise': -1, 'plain insult': -1, 'friendly + trouble': -1 },
  neutral:   { bias: 1.5 },
};
const dense = (rows, names) => { for (const r of Object.values(rows)) for (const k in r) if (k !== 'bias' && !names.includes(k)) throw new Error('No input ' + k); return Object.values(rows).map(r => [...names.map(n => r[n] || 0), r.bias || 0]); };
export const HIDDEN = Object.keys(NEURONS), ACTS = Object.keys(DOES), TONES = Object.keys(SOUNDS), OUTPUTS = [...ACTS, ...TONES];
export const W1 = dense(NEURONS, INPUTS), W2 = [...dense(DOES, HIDDEN), ...dense(SOUNDS, HIDDEN)];
export const NUMBERS = [...W1.flat(), ...W2.flat()].filter(Boolean).length;
const BLENDS = {
  question: { warm: 'Friendly question', cold: 'Sharp question', sarcastic: 'Sarcastic question', worried: 'Worried question', hopeful: 'Hopeful question', mixed: 'Torn question', neutral: 'Question' },
  claim: { warm: 'Kind claim', cold: 'Harsh claim', sarcastic: 'Sarcastic claim', worried: 'Pessimistic claim', hopeful: 'Optimistic claim', mixed: 'Two-sided claim', neutral: 'Claim' },
  pushback: { warm: 'Friendly pushback', cold: 'Harsh pushback', sarcastic: 'Mocking pushback', worried: 'Worried pushback', hopeful: 'Hopeful pushback', mixed: 'Partial agreement', neutral: 'Pushback' },
  advice: { warm: 'Encouragement', cold: 'Admonition', sarcastic: 'Mock advice', worried: 'Warning', hopeful: 'Encouragement', mixed: 'Careful advice', neutral: 'Advice' },
  story: { warm: 'Happy story', cold: 'Bitter story', sarcastic: 'Ironic story', worried: 'Sad story', hopeful: 'Hopeful story', mixed: 'Bittersweet story', neutral: 'Story' },
  link: { warm: 'Recommended link', cold: 'Link with criticism', sarcastic: 'Link with sarcasm', worried: 'Worrying link', hopeful: 'Hopeful link', mixed: 'Link with mixed feelings', neutral: 'Link' },
  remark: { warm: 'Praise', cold: 'Criticism', sarcastic: 'Sarcasm', worried: 'Worry', hopeful: 'Hope', mixed: 'Mixed feelings', neutral: 'Remark' },
};
const layer = (W, x) => W.map(r => r.slice(0, -1).reduce((s, w, i) => s + w * x[i], r.at(-1)));
const share = v => { const e = v.map(x => Math.exp(Math.min(20, x))), sum = e.reduce((a, b) => a + b, 0); return e.map(x => x / sum); };
const pick = (names, v) => names[v.indexOf(Math.max(...v))];
export function readSentence(text) {
  const { x, spans } = look(text), hidden = layer(W1, x).map(v => Math.max(0, v)), output = layer(W2, hidden), does = share(output.slice(0, ACTS.length)), sounds = share(output.slice(ACTS.length));
  const act = pick(ACTS, does), tone = pick(TONES, sounds);
  return { text, input: x, spans, hidden, output, does, sounds, act, tone, blend: BLENDS[act][tone] };
}
export function sentences(text) { return (text.replace(/https?:\/\/\S+/g, m => m.replace(/[.?!]/g, '\u0001')).match(/[^.!?…\n]+(?:[.!?…]+["”')]*|\n|$)(?:\s*\p{Extended_Pictographic}+)*\s*|\s+/gu) || []).reduce((a, s) => { const t = s; if (a.length && !/[\p{L}\p{N}]/u.test(t)) a[a.length - 1] += t; else a.push(t); return a; }, []).join('\u0002').replace(/\u0001/g, m => '\u0003').split('\u0002'); }
export function handNet(text) {
  // sentences() hides the dots of links. This puts the original text back by position.
  let at = 0; const parts = sentences(text).map(s => { const p = { from: at, ...readSentence(text.slice(at, at + s.length)) }; at += s.length; return p; }).filter(p => p.text.trim());
  // Adds up the sentences. A sentence that does nothing special, or has no tone, counts half.
  const does = ACTS.map(() => 0), sounds = TONES.map(() => 0), T = n => TONES.indexOf(n);
  for (const p of parts) { p.does.forEach((v, i) => { does[i] += v * (p.act === 'remark' ? 0.5 : 1); }); p.sounds.forEach((v, i) => { sounds[i] += v * (p.tone === 'neutral' ? 0.5 : 1); }); }
  // One more hand-made neuron: a kind sentence next to an unkind one makes the whole text mixed.
  sounds[T('mixed')] += 3 * Math.max(0, Math.min(1, sounds[T('warm')]) + Math.min(1, sounds[T('cold')]) - 1);
  const act = parts.length ? pick(ACTS, does) : 'remark', tone = parts.length ? pick(TONES, sounds) : 'neutral';
  return { parts, act, tone, blend: BLENDS[act][tone] };
}
// The six kinds of the trained bird, for a fair comparison.
export function asBird({ act, tone }) { return act === 'question' ? 'question' : act === 'link' ? 'link' : tone === 'mixed' ? 'mixed' : tone === 'sarcastic' ? 'sarcastic' : act === 'pushback' || tone === 'cold' ? 'negative' : tone === 'warm' ? 'positive' : 'other'; }
