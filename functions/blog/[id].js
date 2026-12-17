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
      "SELECT id, type, title, content, created_at FROM posts WHERE id = ? AND (status IS NULL OR status != 'deleted') LIMIT 1"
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

  const rewritten = applyMetaRewriter(shellResponse, {
    pageTitle,
    ogTitle: cleanTitle,
    description,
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
        if (meta.includeJsonLd) {
          const safeJson = buildSafeArticleJsonLd(meta);
          el.append(`\n  <script type="application/ld+json">${safeJson}</script>\n`, { html: true });
        }
      }
    })
    .transform(response);
}
