const CATEGORY_LABELS = {
  news: '인도네시아 소식',
  report: '주간 리포트',
  notice: '공지사항'
};

function stripDecorations(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/^(\[[^\]]+\]\s*)+/, '')
    .replace(/\s+/g, ' ')
    .trim();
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

function makePlainDescription(rawContent, fallbackTitle) {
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

  if (!plain) {
    return `${fallbackTitle} — K-WAVE MISSION 공식 저널`;
  }
  return plain.length > 155 ? `${plain.slice(0, 155).trimEnd()}…` : plain;
}

function toIsoPublishedDate(raw) {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T00:00:00+09:00`;
  const parsed = new Date(trimmed.includes('T') ? trimmed : `${trimmed.replace(' ', 'T')}Z`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

const SITE_ORIGIN = 'https://kwavemission.org';
const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com'
]);
const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toAbsoluteSafeImageUrl(rawUrl) {
  const trimmed = String(rawUrl || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
  if (!trimmed) return null;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return null;
  if (trimmed.includes('indonesia-landscape')) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\/[^/]/.test(trimmed)) return `${SITE_ORIGIN}${trimmed}`;
  return null;
}

function extractYouTubeVideoId(rawContent) {
  const content = String(rawContent || '');
  const iframeRegex = /<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  let match;
  while ((match = iframeRegex.exec(content)) !== null) {
    const candidate = String(match[1] || match[2] || match[3] || '').trim();
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const host = parsed.hostname.toLowerCase();
      if (!YOUTUBE_ALLOWED_HOSTS.has(host)) continue;
      let videoId = '';
      const pathParts = parsed.pathname.split('/').filter(Boolean);
      if (host === 'youtu.be') videoId = pathParts[0] || '';
      else if (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live' || pathParts[0] === 'v') videoId = pathParts[1] || '';
      else videoId = parsed.searchParams.get('v') || '';
      if (YOUTUBE_VIDEO_ID_RE.test(videoId)) return videoId;
    } catch (_) {}
  }
  return null;
}

function extractOgImageUrl(thumbnailUrl, rawContent) {
  const direct = toAbsoluteSafeImageUrl(thumbnailUrl);
  if (direct) return direct;

  const content = String(rawContent || '');
  const htmlImgMatch = content.match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  if (htmlImgMatch) {
    const candidate = toAbsoluteSafeImageUrl(htmlImgMatch[1] || htmlImgMatch[2] || htmlImgMatch[3] || '');
    if (candidate) return candidate;
  }

  const mdImgMatch = content.match(/!\[[^\]]*\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/);
  if (mdImgMatch) {
    const candidate = toAbsoluteSafeImageUrl(mdImgMatch[1]);
    if (candidate) return candidate;
  }

  const videoId = extractYouTubeVideoId(content);
  if (videoId) {
    return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  }

  return null;
}

function buildSafeArticleJsonLd(meta) {
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: meta.ogTitle,
    description: meta.description,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': meta.canonicalUrl
    },
    author: {
      '@type': 'Organization',
      name: 'K-WAVE MISSION',
      url: 'https://kwavemission.org/'
    },
    publisher: {
      '@type': 'Organization',
      name: 'K-WAVE MISSION',
      url: 'https://kwavemission.org/',
      logo: {
        '@type': 'ImageObject',
        url: 'https://kwavemission.org/assets/images/favicon.ico'
      }
    }
  };
  if (meta.datePublished) {
    payload.datePublished = meta.datePublished;
  }
  if (meta.articleSection) {
    payload.articleSection = meta.articleSection;
  }
  if (meta.ogImage) {
    payload.image = meta.ogImage;
  }
  // CRITICAL XSS Guard: escape '<' so '</script>' can never break out of JSON-LD script block
  return JSON.stringify(payload).replace(/</g, '\\u003c');
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const rawId = String(params?.id || '').trim();
  const reqUrl = new URL(request.url);

  // Never hijack static sub-paths like /blog/post or non-numeric filenames; pass through to static assets
  if (rawId === 'post') {
    const queryId = String(reqUrl.searchParams.get('id') || '').trim();
    if (!/^\d+$/.test(queryId)) {
      return env.ASSETS.fetch(request);
    }
    return renderArticleWithRewriter(context, queryId, reqUrl);
  }

  if (!/^\d+$/.test(rawId)) {
    return env.ASSETS.fetch(request);
  }

  return renderArticleWithRewriter(context, rawId, reqUrl);
}

async function renderArticleWithRewriter(context, postId, reqUrl) {
  const { env } = context;
  const shellUrl = new URL('/blog/post/index.html', reqUrl.origin);
  const shellResponse = await env.ASSETS.fetch(new Request(shellUrl.toString(), { method: 'GET' }));

  if (!shellResponse.ok) {
    return shellResponse;
  }

  // Graceful fallback when local wrangler dev has no D1 database bound
  if (!env.DB) {
    return new Response(shellResponse.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=60'
      }
    });
  }

  let post = null;
  try {
    post = await env.DB.prepare(
      "SELECT id, type, title, content, thumbnail_url, created_at FROM posts WHERE id = ? AND (status IS NULL OR status != 'deleted') LIMIT 1"
    ).bind(Number(postId)).first();
  } catch (_) {
    // Graceful fallback if local D1 tables are not yet initialized
    return new Response(shellResponse.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=60'
      }
    });
  }

  const canonicalUrl = `https://kwavemission.org/blog/${encodeURIComponent(postId)}`;

  if (!post) {
    const notFoundTitle = '기사를 찾을 수 없습니다 | K-WAVE MISSION';
    const notFoundDesc = '요청하신 K-Wave Mission 저널 기사를 찾을 수 없습니다.';
    const rewritten404 = applyMetaRewriter(shellResponse, {
      pageTitle: notFoundTitle,
      ogTitle: notFoundTitle,
      description: notFoundDesc,
      canonicalUrl
    });

    return new Response(rewritten404.body, {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      }
    });
  }

  const cleanTitle = stripDecorations(post.title) || '미션 저널';
  const categoryLabel = CATEGORY_LABELS[String(post.type || '').toLowerCase()] || '미션 저널';
  const pageTitle = `${cleanTitle} — ${categoryLabel} | K-WAVE MISSION`;
  const description = makePlainDescription(post.content, cleanTitle);
  const ogImage = extractOgImageUrl(post.thumbnail_url, post.content);

  const rewritten = applyMetaRewriter(shellResponse, {
    pageTitle,
    ogTitle: cleanTitle,
    description,
    ogImage,
    canonicalUrl,
    datePublished: toIsoPublishedDate(post.created_at),
    articleSection: categoryLabel,
    includeJsonLd: true
  });

  return new Response(rewritten.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=300'
    }
  });
}

function applyMetaRewriter(response, meta) {
  if (typeof HTMLRewriter === 'undefined') {
    return response;
  }

  return new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(meta.pageTitle);
      }
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', meta.description);
      }
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', meta.ogTitle);
      }
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', meta.description);
      }
    })
    .on('meta[property="og:type"]', {
      element(el) {
        el.setAttribute('content', 'article');
      }
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', meta.canonicalUrl);
      }
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', meta.canonicalUrl);
      }
    })
    .on('head', {
      element(el) {
        const extraTags = [];
        if (meta.ogImage) {
          const safeImg = escapeHtmlAttr(meta.ogImage);
          const safeTitle = escapeHtmlAttr(meta.ogTitle);
          const safeDesc = escapeHtmlAttr(meta.description);
          extraTags.push(`<meta property="og:image" content="${safeImg}">`);
          extraTags.push('<meta name="twitter:card" content="summary_large_image">');
          extraTags.push(`<meta name="twitter:title" content="${safeTitle}">`);
          extraTags.push(`<meta name="twitter:description" content="${safeDesc}">`);
          extraTags.push(`<meta name="twitter:image" content="${safeImg}">`);
        } else if (meta.includeJsonLd) {
          extraTags.push('<meta name="twitter:card" content="summary">');
          extraTags.push(`<meta name="twitter:title" content="${escapeHtmlAttr(meta.ogTitle)}">`);
          extraTags.push(`<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}">`);
        }
        if (meta.includeJsonLd) {
          const safeJson = buildSafeArticleJsonLd(meta);
          extraTags.push(`<script type="application/ld+json">${safeJson}</script>`);
        }
        if (extraTags.length) {
          el.append(`\n  ${extraTags.join('\n  ')}\n`, { html: true });
        }
      }
    })
    .transform(response);
}
