// Words, emoji and signs of a text, in lower case. A link and an @name become one token each.
export function tokens(text, most = 80) {
  const s = String(text || '').replace(/https?:\/\/\S+|\bhttps?\b|\b(?:t\.co|pic\.twitter\.com)\/\S+/gi, ' \u0001 ').replace(/@\w+/g, ' \u0002 ').toLowerCase()
    .replace(/[\u2018\u2019]/g, "'").replace(/[\ufe0f\u200d\u{1f3fb}-\u{1f3ff}]/gu, '').replace(/\d+/g, '0').replace(/(.)\1{2,}/gu, '$1$1$1');
  return (s.match(/[\p{L}\p{M}\p{N}'\u0001\u0002]+|\.{2,}|[?!.,…:;"()*#$%]|\p{Extended_Pictographic}/gu) || []).slice(0, most);
}
