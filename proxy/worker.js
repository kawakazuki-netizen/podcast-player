// 自分専用のRSS中継（Cloudflare Workers 用）
// 使い方: https://<名前>.workers.dev/?url=<RSSのURL>
// このプレーヤーからの呼び出しだけを受け付ける。
const ALLOWED_ORIGINS = ['https://kawakazuki-netizen.github.io'];

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403, headers: cors });

    const target = new URL(request.url).searchParams.get('url');
    if (!target || !/^https?:\/\//i.test(target)) return new Response('url を指定してください', { status: 400, headers: cors });

    const res = await fetch(target, {
      headers: { 'User-Agent': 'Mozilla/5.0 (PersonalPodcastPlayer)', 'Accept': 'application/rss+xml, application/xml, text/xml, */*' },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    const headers = new Headers(cors);
    headers.set('Content-Type', res.headers.get('Content-Type') || 'application/xml; charset=utf-8');
    return new Response(res.body, { status: res.status, headers });
  },
};
