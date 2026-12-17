const SITE_ORIGIN = 'https://kwavemission.org';

const STATIC_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about/', changefreq: 'monthly', priority: '0.8' },
  { path: '/ministry/', changefreq: 'monthly', priority: '0.8' },
  { path: '/blog/', changefreq: 'daily', priority: '0.9' },
  { path: '/programs/', changefreq: 'weekly', priority: '0.8' },
  { path: '/k-alliance.html', changefreq: 'monthly', priority: '0.8' },
  { path: '/partner/', changefreq: 'monthly', priority: '0.7' },
  { path: '/contact/', changefreq: 'monthly', priority: '0.6' },
  { path: '/en/', changefreq: 'monthly', priority: '0.8' }
];

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T') + 'Z');
  if (Number.isNaN(parsed.getTime())) {
    const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  }
  return parsed.toISOString();
}

export async function onRequestGet(context) {
  const { env } = context;
  let postRows = [];

  if (env && env.DB) {
    try {
      const { results } = await env.DB.prepare(
        "SELECT id, created_at FROM posts WHERE (status IS NULL OR status != 'deleted') ORDER BY created_at DESC LIMIT 1000"
      ).all();
      if (Array.isArray(results)) {
        postRows = results;
      }
    } catch (err) {
      console.error('[sitemap.xml] D1 query failed, serving static routes:', err);
    }
  }

  const staticEntries = STATIC_ROUTES.map((route) => {
    const loc = `${SITE_ORIGIN}${route.path}`;
    return [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      `    <changefreq>${route.changefreq}</changefreq>`,
      `    <priority>${route.priority}</priority>`,
      '  </url>'
    ].join('\n');
  });

  const postEntries = postRows
    .filter((row) => row && row.id != null)
    .map((row) => {
      const loc = `${SITE_ORIGIN}/blog/${encodeURIComponent(String(row.id))}`;
      const lastmod = toIsoDate(row.created_at);
      const lines = ['  <url>', `    <loc>${escapeXml(loc)}</loc>`];
      if (lastmod) {
        lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`);
      }
      lines.push('    <changefreq>monthly</changefreq>');
      lines.push('    <priority>0.7</priority>');
      lines.push('  </url>');
      return lines.join('\n');
    });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...staticEntries,
    ...postEntries,
    '</urlset>',
    ''
  ].join('\n');

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
