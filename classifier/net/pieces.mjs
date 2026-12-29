// Breaks a post into parts, for the graph, the page and the tests.
const LINK = /https?:\/\/\S+/g;
export function pieces(text) {
  const masked = text.replace(LINK, m => '\u0003'.repeat(m.length)), out = []; let from = 0; // A dot inside a link is no end.
  const add = to => { const t = text.slice(from, to); if (t.trim()) { const words = (t.replace(LINK, ' link ').match(/[\p{L}\p{N}'’]+/gu) || []).length, last = out.at(-1); if (last && (words < 4 || last.words < 4)) { last.to = to; last.words += words; } else out.push({ from, to, words }); } from = to; };
  for (const m of masked.matchAll(/(?:(?<!\.)[.](?!\.)|[!?]+)["”')\]]*(?:\s*\p{Extended_Pictographic}\ufe0f?)*(?=\s|$)\s*|\s*\n\s*/gu)) { const before = masked.slice(from, m.index); if (/\b(?:mr|mrs|dr|vs|etc|e\.g|i\.e|st|no)$/i.test(before) || /(?:^|\n)\s*\d+$/.test(before)) continue; add(m.index + m[0].length); }
  add(text.length); return out;
}
