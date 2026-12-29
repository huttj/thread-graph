// Reads threads that were copied with "Copy with labels" and writes one row for each post, with the post that it answers.
// Usage: node net/read-copy.mjs <output folder> <text file> ...
import { readFileSync, writeFileSync } from 'node:fs';
const [out, ...files] = process.argv.slice(2), rows = [], seen = new Set();
for (const f of files) for (const thread of readFileSync(f, 'utf8').split(/(?=^Thread on X: )/m).filter(t => t.startsWith('Thread on X: '))) {
  const root = thread.match(/status\/(\d+)/)[1], posts = new Map();
  for (const b of thread.split(/(?=^\[\d+\] .+ \(@\w+\).* · id \d+$)/m).slice(1)) {
    const lines = b.trimEnd().split('\n'), h = lines[0].match(/^\[(\d+)\] .+ \(@(\w+)\)(?:, (?:replies to|quotes) (?:\[(\d+)\]|.*?))? · .* · id (\d+)$/); if (!h) throw new Error('not a head: ' + lines[0]);
    let i = 1, label = ''; if (/^Label: /.test(lines[i] || '')) label = lines[i++].slice(7);
    const body = lines.slice(i), media = body.some(l => /^(\[(photo|video|GIF)\] ?)+$/.test(l)), quoted = body.findLast(l => /^Quotes @\w+: /.test(l)) || '';
    const chosen = label.match(/^(\w+), (\w+) \(chosen by a person/);
    posts.set(h[1], { id: h[4], thread: root, up: h[3] || null, who: h[2], text: body.filter(l => l !== quoted && !/^(\[(photo|video|GIF)\] ?)+$/.test(l)).join('\n').trim(), media, quoted, net: label, chosen: chosen ? [chosen[1], chosen[2]] : null });
  }
  for (const p of posts.values()) { if (seen.has(p.id)) continue; seen.add(p.id); const u = p.up && posts.get(p.up); rows.push({ ...p, who: undefined, up: undefined, parent: u ? u.text : null, self: !!u && u.who === p.who }); }
}
writeFileSync(`${out}/rows.json`, JSON.stringify(rows)); const T = Object.groupBy(rows, r => r.thread); console.log(rows.length, 'posts;', Object.entries(T).map(([t, r]) => `${t}: ${r.length}`).join(', '), '| with text', rows.filter(r => r.text).length, '| chosen by a person', rows.filter(r => r.chosen).length);
