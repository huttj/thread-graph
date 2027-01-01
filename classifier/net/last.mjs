import { tokens } from './tokens.mjs';
// The places of the words of the last sentence, when there is a sentence before it. A link, a name or a sign at the end does not count as a sentence.
export function lastAt(t) {
  const isWord = w => /[\p{L}\p{N}]/u.test(w); let z = t.length; while (z && !isWord(t[z - 1])) z--;
  let a = z; while (a && !/^(?:[.!?…]|\.{2,})$/.test(t[a - 1])) a--;
  return t.slice(0, a).some(isWord) ? t.map((_, i) => i).slice(a).filter(i => !/[\u0001\u0002]/.test(t[i])).slice(-40) : [];
}
export function lastWords(text) { const t = tokens(text, 1000); return lastAt(t).map(i => t[i]); }
