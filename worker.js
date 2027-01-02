// Answers only for the film. Safari asks for a video in parts (HTTP ranges), and the file server of Cloudflare always sends the whole file.
export default {
  async fetch(request, env) {
    const whole = await env.ASSETS.fetch(new Request(request.url, { method: request.method })), headers = new Headers(whole.headers); headers.set('accept-ranges', 'bytes');
    const [, a, b] = request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/) || [];
    if (whole.status !== 200 || request.method !== 'GET' || !(a || b)) return new Response(whole.body, { status: whole.status, headers });
    const bytes = await whole.arrayBuffer(), size = bytes.byteLength, start = a ? +a : Math.max(0, size - b), end = a && b ? Math.min(+b, size - 1) : size - 1;
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    headers.set('content-range', `bytes ${start}-${end}/${size}`); headers.set('content-length', String(end - start + 1));
    return new Response(bytes.slice(start, end + 1), { status: 206, headers });
  },
};
