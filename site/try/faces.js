// Drawn profile pictures for the invented people of the demo. Nobody here is real.
const INK = '#2a2230', wrap = (a, b, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="80" height="80" fill="url(#g)"/>${body}</svg>`;
// Hair behind the head, and hair in front of it.
const HAIR = {
  long: ['M20 42C17 10 63 10 60 42L63 68C54 74 26 74 17 68Z', 'M24 39C23 17 57 17 56 39C52 31 46 27 36 25C32 31 28 34 24 39Z'],
  bob: ['M20 42C17 10 63 10 60 42L60 54C55 59 25 59 20 54Z', 'M24 37C23 16 57 16 56 37C50 29 30 29 24 37Z'],
  bun: ['M40 3a9 9 0 1 1 0 18a9 9 0 0 1 0-18Z', 'M23 39C21 13 59 13 57 39C55 28 48 24 40 24C32 24 25 28 23 39Z'],
  short: ['', 'M23 37C20 11 60 11 57 37C55 29 52 27 50 24C42 28 32 28 27 26C25 29 24 32 23 37Z'],
  side: ['', 'M23 38C17 14 50 6 56 20C60 24 58 32 57 38C55 30 52 28 46 24C38 27 30 27 26 27C24 30 23 34 23 38Z'],
  curly: ['M18 34a9 9 0 0 1 6-14a10 10 0 0 1 16-7a10 10 0 0 1 16 7a9 9 0 0 1 6 14a8 8 0 0 1-2 13H20a8 8 0 0 1-2-13Z', 'M24 35a6 6 0 0 1 5-9a7 7 0 0 1 11-3a7 7 0 0 1 11 3a6 6 0 0 1 5 9C52 30 46 31 40 31C34 31 28 30 24 35Z'],
  none: ['', ''],
};
function person(a, b, { skin, hair, style, cloth, glasses, beard, cap, smile = 3 }) {
  const [back, front] = HAIR[style], shade = `color-mix(in srgb, ${skin} 84%, #7a3b2e)`;
  return wrap(a, b, `<path d="${back}" fill="${hair}"/><path d="M8 84C8 64 24 60 40 60C56 60 72 64 72 84Z" fill="${cloth}"/><path d="M33 48h14v13c0 5-14 5-14 0Z" fill="${shade}"/><ellipse cx="40" cy="39" rx="16" ry="18.5" fill="${skin}"/>${beard ? `<path d="M24 40C24 64 56 64 56 40C53 48 48 47 40 47C32 47 27 48 24 40Z" fill="${hair}"/>` : ''}<path d="${front}" fill="${hair}"/>${cap ? `<path d="M22 32C20 10 60 10 58 32Z" fill="${cap}"/><path d="M22 32C34 27 56 27 68 34C60 35 34 33 22 32Z" fill="${cap}" style="filter:brightness(.82)"/>` : ''}
<g fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"><path d="M${40 - 5} 50q5 ${smile} 10 0"/><path d="M30.5 33.5q3-1.8 6 0M43.5 33.5q3-1.8 6 0" stroke-width="1.5"/>${glasses ? '<circle cx="33.5" cy="39.5" r="5"/><circle cx="46.5" cy="39.5" r="5"/><path d="M38.5 39q1.5-1 3 0"/>' : ''}</g><circle cx="33.5" cy="39.5" r="1.9" fill="${INK}"/><circle cx="46.5" cy="39.5" r="1.9" fill="${INK}"/>`);
}
const DRAWN = {
  Mira: person('#ffd9c2', '#f7a78b', { skin: '#f0c19c', hair: '#5a2e22', style: 'bob', cloth: '#2f6f6a', smile: 4 }),
  Theo: person('#cfe6f7', '#8fbfe6', { skin: '#f3cfb3', hair: '#c07a3a', style: 'short', cloth: '#39486b', glasses: true }),
  June: person('#e9dcf8', '#b99ae6', { skin: '#8d5a3c', hair: '#241a1c', style: 'curly', cloth: '#f2b632', smile: 4 }),
  Sol: person('#4a4f63', '#23263a', { skin: '#e2ae86', hair: '#1f1b22', style: 'side', cloth: '#111319', smile: -2 }),
  Noor: person('#fff0b8', '#ffd05c', { skin: '#c98d62', hair: '#2b1b18', style: 'long', cloth: '#d9486e', glasses: true, smile: 5 }),
  Omar: person('#d5efdf', '#8ccba8', { skin: '#b67a50', hair: '#221a18', style: 'short', cloth: '#f4f1ea', beard: true }),
  Ravi: person('#ffe3d0', '#f0a36a', { skin: '#a0683f', hair: '#1d1718', style: 'none', cloth: '#3b5b8c', cap: '#c8452f' }),
  Lena: person('#d8f1f4', '#7cc7d2', { skin: '#f6d6c0', hair: '#e0b45c', style: 'bun', cloth: '#7a3f8f', smile: 4 }),
  Ines: person('#fbd3e0', '#ee8fb0', { skin: '#d9a27a', hair: '#7a2f25', style: 'long', cloth: '#fff7ef', smile: 5 }),
  // Not everybody shows a face.
  Kai: wrap('#bfe6ff', '#5aa7e0', '<circle cx="57" cy="22" r="9" fill="#fff3c4"/><path d="M-4 58C8 30 34 22 46 36C36 34 32 42 38 48C46 56 62 50 84 54V84H-4Z" fill="#1f5f9e"/><path d="M-4 66C14 54 30 60 44 66C58 72 70 66 84 64V84H-4Z" fill="#2f86cc"/><path d="M2 52C12 34 32 27 43 35" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'),
  Lev: wrap('#ffb37a', '#f2668b', '<circle cx="40" cy="38" r="12" fill="#ffe7b0"/><path d="M-4 66L20 34L34 52L50 30L84 68V84H-4Z" fill="#4b2f63"/><path d="M-4 74C20 62 56 64 84 76V84H-4Z" fill="#2c1c42"/>'),
  Tess: wrap('#f5efe2', '#dccfb4', '<path d="M40 54V24" stroke="#3c6b45" stroke-width="3"/><path d="M40 40C22 42 16 30 16 20C32 20 40 28 40 40ZM40 32C42 16 54 12 64 12C64 26 54 34 40 32ZM40 48C52 50 62 44 64 36C50 34 42 38 40 48Z" fill="#4f9160"/><path d="M26 52H54L50 72H30Z" fill="#c9683f"/><path d="M24 49H56V55H24Z" fill="#dd7d50"/>'),
  Bo: wrap('#d6e4b8', '#a3bf6f', '<path d="M18 84C18 62 28 56 40 56C52 56 62 62 62 84Z" fill="#e8923c"/><path d="M19 16L32 25H48L61 16C64 30 62 40 59 46C54 56 26 56 21 46C18 40 16 30 19 16Z" fill="#f0a04a"/><path d="M30 26l2 8M40 24v10M50 26l-2 8" stroke="#c76f22" stroke-width="3" stroke-linecap="round"/><ellipse cx="31" cy="40" rx="3.2" ry="4" fill="#2a2230"/><ellipse cx="49" cy="40" rx="3.2" ry="4" fill="#2a2230"/><path d="M37.500 46h5l-2.500 3Z" fill="#d9486e"/><path d="M40 49q-3 4-7 2M40 49q3 4 7 2M14 42l11 2M14 50l11-2M66 42l-11 2M66 50l-11-2" fill="none" stroke="#2a2230" stroke-width="1.300" stroke-linecap="round"/>'),
  Yuki: wrap('#1d2145', '#3a2a6b', `<g shape-rendering="crispEdges">${['..hhhhhh..', '.hhhhhhhh.', '.hhsssshh.', '.hsssssshh', '.hsesseshh', '.ssssssss.', '..ssmmss..', '...ssss...', '.cccccccc.', 'cccccccccc'].flatMap((row, y) => [...row].map((c, x) => c === '.' ? '' : `<rect x="${10 + x * 6}" y="${16 + y * 6.4}" width="6.100" height="6.500" fill="${{ h: '#62e0c9', s: '#f3cdb0', e: '#2a2230', m: '#d9486e', c: '#ffcf4d' }[c]}"/>`)).join('')}</g>`),
  You: wrap('#dfe3ea', '#b9c0cc', '<circle cx="40" cy="31" r="13" fill="#fff"/><path d="M14 82C14 58 26 50 40 50C54 50 66 58 66 82Z" fill="#fff"/>'),
};
export const faceOf = who => `data:image/svg+xml,${encodeURIComponent(DRAWN[who] || DRAWN.You)}`;
