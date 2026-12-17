const SITE_ORIGIN = 'https://kwavemission.org';

const CATEGORY_LABELS = {
  news: '인도네시아 소식',
  report: '주간 리포트',
  notice: '공지사항'
};

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeHtmlEntities(text) {
  return String(text || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function stripDecorations(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/^(\[[^\]]+\]\s*)+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makePlainExcerpt(rawContent, maxLen = 240) {
  const withoutTags = String(rawContent || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, ' ');

  const plain = decodeHtmlEntities(withoutTags)
    .replace(/[#*_`>~-]+/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!plain) return 'K-Wave Mission 인도네시아 현장 소식 및 주간 미션 리포트입니다.';
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen - 1).trimEnd()}…`;
}

function toRfc822Date(raw) {
  if (!raw) return new Date().toUTCString();
  const trimmed = String(raw).trim();
  const normalized = trimmed.includes('T')
    ? trimmed
    : (/^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00Z` : `${trimmed.replace(' ', 'T')}Z`);
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date().toUTCString() : parsed.toUTCString();
}

export async function onRequestGet(context) {
  const { env } = context;
  let posts = [];

  if (env && env.DB) {
    try {
      const { results } = await env.DB.prepare(
        "SELECT id, title, type, created_at, content FROM posts WHERE (status IS NULL OR status != 'deleted') ORDER BY created_at DESC LIMIT 20"
      ).all();
      if (Array.isArray(results)) {
        posts = results;
      }
    } catch (err) {
      console.error('[rss.xml] D1 query failed, serving empty feed:', err);
    }
  }

  const lastBuildDate = posts.length ? toRfc822Date(posts[0].created_at) : new Date().toUTCString();

  const itemsXml = posts
    .filter((post) => post && post.id != null)
    .map((post) => {
      const link = `${SITE_ORIGIN}/blog/${encodeURIComponent(String(post.id))}`;
      const title = stripDecorations(post.title) || '미션 저널';
      const category = CATEGORY_LABELS[String(post.type || '').toLowerCase()] || '미션 저널';
      const description = makePlainExcerpt(post.content, 240);
      const pubDate = toRfc822Date(post.created_at);

      return [
        '    <item>',
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <category>${escapeXml(category)}</category>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <description>${escapeXml(description)}</description>`,
        '    </item>'
      ].join('\n');
    });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>K-WAVE MISSION — 미션 저널</title>',
    `    <link>${SITE_ORIGIN}/blog/</link>`,
    '    <description>인도네시아 현장 소식, 주간 미션 리포트, 공식 공지사항을 기록하는 K-Wave Mission 공식 저널입니다.</description>',
    '    <language>ko</language>',
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    `    <atom:link href="${SITE_ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />`,
    ...itemsXml,
    '  </channel>',
    '</rss>',
    ''
  ].join('\n');

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
