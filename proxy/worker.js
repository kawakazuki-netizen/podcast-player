// 自分専用のRSS中継 ＋ 端末間同期（Cloudflare Workers 用）
//   RSS中継:  GET  https://<名前>.workers.dev/?url=<RSSのURL>
//   同期:     GET/PUT https://<名前>.workers.dev/sync/<同期コード>
// 同期を使うには、Workerの設定で KV ネームスペースを変数名「SYNC」で紐づける。
// 同期コードは端末で作る長いランダム文字列で、知っている端末だけが読み書きできる。
const ALLOWED_ORIGINS = ['https://kawakazuki-netizen.github.io'];

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403, headers: cors });

    const url = new URL(request.url);

    // ---- 同期 ----
    const m = url.pathname.match(/^\/sync\/([A-Za-z0-9_-]{24,64})$/);
    if (m) {
      if (!env.SYNC) return new Response('KV「SYNC」が未設定です', { status: 501, headers: cors });
      const key = 'sync:' + m[1];
      if (request.method === 'GET') {
        const v = await env.SYNC.get(key);
        return new Response(v || '{}', { headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      }
      if (request.method === 'PUT') {
        const body = await request.text();
        if (body.length > 2_000_000) return new Response('Too large', { status: 413, headers: cors });
        try { JSON.parse(body); } catch { return new Response('Bad JSON', { status: 400, headers: cors }); }
        await env.SYNC.put(key, body);
        return new Response('{"ok":true}', { headers: { ...cors, 'Content-Type': 'application/json' } });
      }
      return new Response('Method not allowed', { status: 405, headers: cors });
    }

    // ---- RSS中継 ----
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    const target = url.searchParams.get('url');
    if (!target || !/^https?:\/\//i.test(target)) return new Response('url を指定してください', { status: 400, headers: cors });
    const res = await fetch(target, {
      headers: { 'User-Agent': 'Mozilla/5.0 (PersonalPodcastPlayer)', 'Accept': 'application/rss+xml, application/xml, text/xml, text/html, */*' },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    const headers = new Headers(cors);
    headers.set('Content-Type', res.headers.get('Content-Type') || 'application/xml; charset=utf-8');
    return new Response(res.body, { status: res.status, headers });
  },
};
