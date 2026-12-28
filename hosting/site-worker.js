// amovatravel.com: runs only for video files and for addresses that are not a file.
// Everything else (pages, scripts, images) is served straight from the static files.
const RANGE = /^bytes=(\d*)-(\d*)$/;

async function video(request, env) {
  const headers = new Headers(request.headers), asked = headers.get('Range') || '';
  headers.delete('Range');
  const full = await env.ASSETS.fetch(new Request(request, { headers }));
  if (full.status !== 200) return full;
  const out = new Headers(full.headers); out.set('Accept-Ranges', 'bytes');
  const m = RANGE.exec(asked);
  if (!m || (!m[1] && !m[2]) || request.method !== 'GET') return new Response(full.body, { status: 200, headers: out });
  const body = await full.arrayBuffer(), size = body.byteLength;
  let start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  out.set('Content-Range', `bytes ${start}-${end}/${size}`); out.set('Content-Length', String(end - start + 1));
  return new Response(body.slice(start, end + 1), { status: 206, headers: out });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), at = p => { const u = new URL(url); u.pathname = p; return u; };
    if (url.pathname.endsWith('.mp4')) return video(request, env);
    if (request.method === 'GET' || request.method === 'HEAD') {
      const last = url.pathname.split('/').pop();
      if (url.pathname.endsWith('/')) {                       // folder: its index page
        const r = await env.ASSETS.fetch(new Request(at(url.pathname + 'index.html'), request)); if (r.status !== 404) return r;
      } else if (!last.includes('.')) {                       // /about → about.html, /fa → /fa/ (as GitHub Pages did)
        const page = await env.ASSETS.fetch(new Request(at(url.pathname + '.html'), request)); if (page.status !== 404) return page;
        const dir = await env.ASSETS.fetch(new Request(at(url.pathname + '/index.html'), { method: 'HEAD' }));
        if (dir.status !== 404) return Response.redirect(at(url.pathname + '/'), 301);
      }
    }
    const miss = await env.ASSETS.fetch(at('/404.html'));
    return new Response(request.method === 'HEAD' ? null : miss.body, { status: 404, headers: miss.headers });
  },
};
