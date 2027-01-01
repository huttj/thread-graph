// Words and their votes as text: each word keeps only what differs from the word before it, and two votes share one byte.
export function pack(words, q, n) {
  const wide = Math.ceil(n / 2), order = words.map((w, i) => [w.replace(' ', '_'), i]).sort((a, b) => a[0] < b[0] ? -1 : 1), bytes = new Uint8Array(order.length * wide); let list = '', last = '';
  order.forEach(([w, i], j) => { let k = 0; while (k < 35 && k < w.length && w[k] === last[k]) k++; list += (j ? '~' : '') + k.toString(36) + w.slice(k); last = w; for (let d = 0; d < n; d++) bytes[j * wide + (d >> 1)] |= (q[i * n + d] + 7) << (d % 2 * 4); });
  return { list, bytes };
}
// Takes words out of a trained net. net/people.txt keeps the names of groups out of the training, and these were not in it: now they count as unknown words.
const OUT = new Set(['nigga', 'niggas']);
export function without(T) {
  for (const [words, votes, n] of [['words', 'q', T.dim], ['ends', 'endq', 20]]) { if (!T[words]) continue; const keep = T[words].map(w => !w.split(' ').some(x => OUT.has(x))); T[votes] = T[votes].filter((_, i) => keep[Math.floor(i / n)]); T[words] = T[words].filter((_, i) => keep[i]); }
  return T;
}
