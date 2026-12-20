import { errorMessage, isMissingColumnError, jsonError, jsonResponse, missingBinding } from './_api-utils.js';

const VALID_TYPES = new Set(['all', 'news', 'report', 'notice']);
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;
const EXCERPT_MAX_LEN = 160;

function decodeHtmlEntities(text) {
  return String(text || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
    });
}

function stripEmojis(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toPlainText(rawContent) {
  const withoutBlocks = String(rawContent || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<\/?(?:p|div|br|li|tr|h[1-6]|blockquote|section|article|hr)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  const decoded = decodeHtmlEntities(withoutBlocks)
    .replace(/^[ \t]*#{1,6}\s+/gm, '')
    .replace(/[`*_~>|]+/g, ' ')
    .replace(/[-=]{3,}/g, ' ');

  return stripEmojis(decoded);
}

function buildExcerpt(plainText, maxLen = EXCERPT_MAX_LEN) {
  if (!plainText) return '';
  if (plainText.length <= maxLen) return plainText;
  return `${plainText.slice(0, maxLen - 1).trimEnd()}…`;
}

function estimateReadMinutes(plainText) {
  const chars = String(plainText || '').replace(/\s+/g, '').length;
  return Math.max(1, Math.round(chars / 450));
}

function isSafeImageUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
  if (trimmed.includes('indonesia-landscape')) return false;
  return /^(https?:\/\/|\/)/i.test(trimmed);
}

const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com'
]);
const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeVideoIdFromUrl(rawUrl) {
  const trimmed = String(rawUrl || '').replace(/[\u0000-\u001F\u007F]+/g, '').trim();
  if (!trimmed) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_ALLOWED_HOSTS.has(host)) return null;

  let videoId = '';
  const pathParts = parsed.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be') {
    videoId = pathParts[0] || '';
  } else if (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live' || pathParts[0] === 'v') {
    videoId = pathParts[1] || '';
  } else {
    videoId = parsed.searchParams.get('v') || '';
  }

  return YOUTUBE_VIDEO_ID_RE.test(videoId) ? videoId : null;
}

function extractYouTubeVideoId(rawContent) {
  const content = String(rawContent || '');
  const iframeRegex = /<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  let match;
  while ((match = iframeRegex.exec(content)) !== null) {
    const candidate = match[1] || match[2] || match[3] || '';
    const videoId = extractYouTubeVideoIdFromUrl(candidate);
    if (videoId) return videoId;
  }
  return null;
}

function extractThumbnail(thumbnailUrl, rawContent) {
  if (isSafeImageUrl(thumbnailUrl)) {
    return String(thumbnailUrl).trim();
  }

  const content = String(rawContent || '');
  const htmlImgMatch = content.match(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  if (htmlImgMatch) {
    const candidate = htmlImgMatch[1] || htmlImgMatch[2] || htmlImgMatch[3] || '';
    if (isSafeImageUrl(candidate)) return candidate.trim();
  }

  const mdImgMatch = content.match(/!\[[^\]]*\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/);
  if (mdImgMatch && isSafeImageUrl(mdImgMatch[1])) {
    return mdImgMatch[1].trim();
  }

  const videoId = extractYouTubeVideoId(content);
  if (videoId) {
    return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  }

  return null;
}

function extractTakeaways(rawContent) {
  const content = String(rawContent || '');
  const items = [];

  const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let match;
  while ((match = liRegex.exec(content)) !== null && items.length < 3) {
    const clean = toPlainText(match[1]);
    if (clean) {
      items.push(clean.length > 90 ? `${clean.slice(0, 89).trimEnd()}…` : clean);
    }
  }
  if (items.length) return items;

  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    if (items.length >= 3) break;
    const trimmed = line.trim();
    if (/^[-*+]\s+/.test(trimmed)) {
      const clean = toPlainText(trimmed.replace(/^[-*+]\s+/, ''));
      if (clean) {
        items.push(clean.length > 90 ? `${clean.slice(0, 89).trimEnd()}…` : clean);
      }
    }
  }
  return items;
}

function escapeLikePattern(term) {
  return term.replace(/[\\%_]/g, '\\$&');
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

export async function onRequestGet(context) {
  try {
    const { env, request } = context;
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const url = new URL(request.url);
    const rawId = url.searchParams.get('id');

    // 1. Single Article Mode (GET /api/get-posts?id=<id>)
    if (rawId !== null && rawId.trim() !== '') {
      const idStr = rawId.trim();
      if (!/^\d+$/.test(idStr)) {
        return jsonError('유효하지 않은 게시글 ID입니다.', 400);
      }

      const post = await env.DB.prepare(
        "SELECT * FROM posts WHERE id = ? AND (status IS NULL OR status != 'deleted') LIMIT 1"
      ).bind(Number(idStr)).first();

      if (!post) {
        return jsonError('요청하신 게시글을 찾을 수 없습니다.', 404);
      }

      return jsonResponse({ success: true, data: post });
    }

    // 2. Paginated Archive List Mode (GET /api/get-posts?page=1&limit=12&type=all&q=)
    const page = parsePositiveInt(url.searchParams.get('page'), 1);
    const requestedLimit = parsePositiveInt(url.searchParams.get('limit'), DEFAULT_LIMIT);
    const limit = Math.min(Math.max(requestedLimit, 1), MAX_LIMIT);

    const rawType = String(url.searchParams.get('type') || 'all').trim().toLowerCase();
    const type = VALID_TYPES.has(rawType) ? rawType : 'all';

    const rawQuery = String(url.searchParams.get('q') || '').trim().slice(0, 120);
    const activeOnly = ['1', 'true'].includes(String(url.searchParams.get('active_only') || '').trim().toLowerCase());
    const pinnedFirst = ['1', 'true'].includes(String(url.searchParams.get('pinned_first') || '').trim().toLowerCase());
    const todayDate = new Date().toISOString().slice(0, 10);

    const baseWhereClauses = ["(status IS NULL OR status != 'deleted')"];
    const baseFilterBindings = [];

    if (type !== 'all') {
      baseWhereClauses.push('type = ?');
      baseFilterBindings.push(type);
    }

    if (rawQuery) {
      const likeTerm = `%${escapeLikePattern(rawQuery)}%`;
      baseWhereClauses.push("(title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\')");
      baseFilterBindings.push(likeTerm, likeTerm);
    }

    const whereClauses = [...baseWhereClauses];
    const filterBindings = [...baseFilterBindings];
    if (activeOnly) {
      whereClauses.push("(expires_at IS NULL OR expires_at = '' OR expires_at >= ?)");
      filterBindings.push(todayDate);
    }

    const orderBySql = pinnedFirst
      ? 'ORDER BY is_pinned DESC, created_at DESC, id DESC'
      : 'ORDER BY created_at DESC, id DESC';

    const offset = (page - 1) * limit;
    let total = 0;
    let results = [];

    try {
      const whereSql = `WHERE ${whereClauses.join(' AND ')}`;
      const countRow = await env.DB.prepare(
        `SELECT COUNT(*) AS total FROM posts ${whereSql}`
      ).bind(...filterBindings).first();
      total = Number(countRow?.total || 0);

      const queryResult = await env.DB.prepare(
        `SELECT id, type, title, content, thumbnail_url, is_pinned, expires_at, created_at
         FROM posts
         ${whereSql}
         ${orderBySql}
         LIMIT ? OFFSET ?`
      ).bind(...filterBindings, limit, offset).all();
      results = queryResult.results || [];
    } catch (queryErr) {
      if (!isMissingColumnError(queryErr)) throw queryErr;
      // Graceful fallback before 003_post_notice_pin_and_expiry.sql is applied
      const fallbackWhereSql = `WHERE ${baseWhereClauses.join(' AND ')}`;
      const countRow = await env.DB.prepare(
        `SELECT COUNT(*) AS total FROM posts ${fallbackWhereSql}`
      ).bind(...baseFilterBindings).first();
      total = Number(countRow?.total || 0);

      const queryResult = await env.DB.prepare(
        `SELECT id, type, title, content, thumbnail_url, created_at
         FROM posts
         ${fallbackWhereSql}
         ORDER BY created_at DESC, id DESC
         LIMIT ? OFFSET ?`
      ).bind(...baseFilterBindings, limit, offset).all();
      results = queryResult.results || [];
    }

    const totalPages = Math.max(1, Math.ceil(total / limit));

    const posts = results.map((row) => {
      const plainText = toPlainText(row.content);
      const normalizedType = VALID_TYPES.has(String(row.type || '').toLowerCase()) && row.type !== 'all'
        ? String(row.type).toLowerCase()
        : 'news';

      const item = {
        id: row.id,
        title: row.title || '',
        type: normalizedType,
        created_at: row.created_at || null,
        thumbnail: extractThumbnail(row.thumbnail_url, row.content),
        is_pinned: Number(row.is_pinned || 0) === 1 ? 1 : 0,
        expires_at: row.expires_at ? String(row.expires_at).slice(0, 10) : null,
        excerpt: buildExcerpt(plainText, EXCERPT_MAX_LEN),
        read_time_min: estimateReadMinutes(plainText)
      };

      if (row.updated_at !== undefined) {
        item.updated_at = row.updated_at;
      }

      if (normalizedType === 'report') {
        item.takeaways = extractTakeaways(row.content);
      }

      return item;
    });

    return jsonResponse({
      success: true,
      posts,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages
      }
    });
  } catch (error) {
    return jsonError(errorMessage(error, '게시글 조회 중 오류가 발생했습니다.'), 500);
  }
}
