export const DEFAULT_OFFICIAL_SENDER = '케이웨이브 미션 대표선교사';

export const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'hwp', 'hwpx', 'xls', 'xlsx', 'ppt', 'pptx',
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'zip', 'txt'
]);

export const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024; // 25MB

const OFFICIAL_SECURITY_HEADERS = Object.freeze({
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer'
});

export function getOfficialSecurityHeaders() {
  return { ...OFFICIAL_SECURITY_HEADERS };
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Generates a cryptographically strong secret token with 24 random bytes (192 bits).
 * Encoded as base64url with `kwm_` prefix.
 */
export function generateSecretToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `kwm_${bytesToBase64Url(bytes)}`;
}

export function validateAttachment(file) {
  if (!file || typeof file.arrayBuffer !== 'function' || Number(file.size || 0) <= 0) {
    return { valid: true, hasUpload: false };
  }
  if (Number(file.size) > MAX_ATTACHMENT_SIZE) {
    return { valid: false, error: '첨부파일 크기는 최대 25MB까지 가능합니다.' };
  }
  const name = typeof file.name === 'string' ? file.name : '';
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  if (!ext || !ALLOWED_ATTACHMENT_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `지원하지 않는 파일 형식(.${ext || 'unknown'})입니다. PDF, 문서(HWP/DOC/XLS/PPT), 이미지, ZIP 파일만 업로드 가능합니다.`
    };
  }
  return { valid: true, hasUpload: true, extension: ext };
}

/**
 * Extracts a safe R2 object key from either legacy `/api/image/attachments/...`
 * URLs or raw `attachments/...` keys.
 */
export function extractAttachmentKey(attachmentUrl) {
  if (!attachmentUrl || typeof attachmentUrl !== 'string') return null;
  let value = attachmentUrl.trim();
  if (!value) return null;

  if (value.startsWith('/api/image/')) {
    value = value.slice('/api/image/'.length);
  } else if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      if (parsed.pathname.startsWith('/api/image/')) {
        value = parsed.pathname.slice('/api/image/'.length);
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }

  try {
    value = decodeURIComponent(value);
  } catch {
    return null;
  }

  if (
    !value.startsWith('attachments/') ||
    /[\u0000-\u001F\u007F\\]/.test(value) ||
    value.includes('..') ||
    value.includes('//')
  ) {
    return null;
  }

  const segments = value.split('/');
  if (segments.length < 2 || segments.length > 3) return null;
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || !/^[a-zA-Z0-9._-]+$/.test(seg)) {
      return null;
    }
  }

  return segments.join('/');
}

function encodeRFC5987(str) {
  return encodeURIComponent(str)
    .replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

export function buildContentDisposition(attachmentName, key) {
  const rawName = String(attachmentName || '').replace(/[\r\n\u0000-\u001F\u007F"]/g, '_').trim();
  const keyBase = String(key || 'attachment').split('/').pop() || 'attachment';
  const fallbackName = rawName || keyBase;
  const extMatch = fallbackName.match(/\.([a-zA-Z0-9]{1,10})$/);
  const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '';

  const asciiBase = fallbackName
    .replace(/\.[^.]+$/, '')
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  const asciiFilename = `${asciiBase || 'attachment'}${ext}`;
  const encodedUtf8 = encodeRFC5987(fallbackName);
  return `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodedUtf8}`;
}

export async function streamOfficialAttachment(env, letter) {
  if (!letter) {
    return new Response('공문을 찾을 수 없습니다.', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      }
    });
  }

  const key = extractAttachmentKey(letter.attachment_url);
  if (!key) {
    return new Response('첨부파일이 존재하지 않습니다.', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      }
    });
  }

  if (!env.BUCKET) {
    return new Response("R2 바인딩 'BUCKET'이 설정되지 않았습니다.", {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      }
    });
  }

  const object = await env.BUCKET.get(key);
  if (!object) {
    return new Response('저장소에서 첨부파일을 찾을 수 없습니다.', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store'
      }
    });
  }

  const headers = new Headers();
  if (typeof object.writeHttpMetadata === 'function') {
    object.writeHttpMetadata(headers);
  }
  if (!headers.get('Content-Type')) {
    headers.set('Content-Type', 'application/octet-stream');
  }
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Content-Disposition', buildContentDisposition(letter.attachment_name, key));

  return new Response(object.body, { status: 200, headers });
}

export async function deleteR2ObjectBestEffort(bucket, attachmentUrl) {
  if (!bucket || !attachmentUrl) return;
  const key = extractAttachmentKey(attachmentUrl);
  if (!key) return;
  try {
    await bucket.delete(key);
  } catch (err) {
    console.warn(`[OfficialLetter] Failed to delete orphaned R2 object "${key}":`, err);
  }
}

export function decorateOfficialForView(letter) {
  if (!letter) return letter;
  const hasAttachment = Boolean(extractAttachmentKey(letter.attachment_url));
  const proxyUrl = hasAttachment && letter.secret_token
    ? `/api/official/view/${encodeURIComponent(letter.secret_token)}/attachment`
    : null;
  return {
    ...letter,
    attachment_url: proxyUrl,
    revision: Number(letter.revision || 1),
    show_seal: letter.show_seal === undefined || letter.show_seal === null ? 1 : Number(letter.show_seal) ? 1 : 0,
    issue_date: letter.issue_date || (letter.created_at ? String(letter.created_at).slice(0, 10) : null),
    updated_at: letter.updated_at || letter.created_at || null
  };
}

export function decorateOfficialForAdmin(letter) {
  if (!letter) return letter;
  const hasAttachment = Boolean(extractAttachmentKey(letter.attachment_url));
  const proxyUrl = hasAttachment && letter.id != null
    ? `/api/official/${encodeURIComponent(letter.id)}/attachment`
    : null;
  return {
    ...letter,
    attachment_url: proxyUrl,
    revision: Number(letter.revision || 1),
    show_seal: letter.show_seal === undefined || letter.show_seal === null ? 1 : Number(letter.show_seal) ? 1 : 0,
    issue_date: letter.issue_date || (letter.created_at ? String(letter.created_at).slice(0, 10) : null),
    updated_at: letter.updated_at || letter.created_at || null
  };
}

export function normalizeIssueDate(rawValue) {
  if (rawValue == null) return { ok: true, value: null };
  const trimmed = String(rawValue).trim();
  if (!trimmed) return { ok: true, value: null };
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(trimmed)) {
    return { ok: false, error: '시행일자 형식이 올바르지 않습니다. (YYYY-MM-DD)' };
  }
  return { ok: true, value: trimmed };
}

export function normalizeShowSeal(rawValue, fallback = 1) {
  if (rawValue === undefined || rawValue === null || rawValue === '') return fallback;
  const val = String(rawValue).trim().toLowerCase();
  if (val === '0' || val === 'false' || val === 'off' || val === 'no') return 0;
  return 1;
}

/**
 * Generates the next sequential document number for a given year: KWM-YYYY-0001호
 * Uses the highest existing numeric sequence so deletions never cause collisions.
 */
export async function generateNextDocNo(db, requestedYear) {
  const yearNum = Number(requestedYear);
  const year = Number.isInteger(yearNum) && yearNum >= 2000 && yearNum <= 2100
    ? String(yearNum)
    : String(new Date().getFullYear());

  const prefix = `KWM-${year}-`;
  const { results } = await db.prepare(
    'SELECT doc_no FROM official_letters WHERE doc_no LIKE ?'
  ).bind(`${prefix}%`).all();

  const pattern = new RegExp(`^KWM-${year}-(\\d{4})호$`);
  let maxSeq = 0;

  for (const row of results || []) {
    const docNo = String(row?.doc_no || '').trim();
    const match = docNo.match(pattern);
    if (match) {
      const seq = Number(match[1]);
      if (Number.isInteger(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  const nextSeq = maxSeq + 1;
  return {
    year,
    seq: nextSeq,
    doc_no: `${prefix}${String(nextSeq).padStart(4, '0')}호`
  };
}

/**
 * Server-side allowlist HTML sanitizer for official letter content.
 * Strips dangerous tags (<script>, <iframe>, <svg>, <object>, etc.),
 * event handlers (on*), and unsafe URL schemes (javascript:, vbscript:, data:text/html).
 */
const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'div', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'small', 'sub', 'sup',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'blockquote', 'pre', 'code',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'a', 'img', 'figure', 'figcaption'
]);

const VOID_TAGS = new Set(['br', 'hr', 'img', 'col']);

const STRIP_WITH_CONTENT_TAGS = [
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript', 'template', 'head', 'title', 'textarea'
];

const GLOBAL_ALLOWED_ATTRS = new Set(['class', 'align', 'dir', 'style']);

const TAG_ALLOWED_ATTRS = Object.freeze({
  a: new Set(['href', 'title', 'target', 'rel']),
  img: new Set(['src', 'alt', 'title', 'width', 'height']),
  td: new Set(['colspan', 'rowspan', 'align', 'valign']),
  th: new Set(['colspan', 'rowspan', 'align', 'valign', 'scope']),
  col: new Set(['span', 'width']),
  colgroup: new Set(['span']),
  ol: new Set(['start', 'type'])
});

function isSafeUrl(rawUrl, allowDataImage = false) {
  const cleaned = String(rawUrl || '')
    .replace(/[\u0000-\u0020\u007F]+/g, '')
    .toLowerCase();
  if (!cleaned) return false;
  if (cleaned.startsWith('javascript:') || cleaned.startsWith('vbscript:')) return false;
  if (cleaned.startsWith('data:')) {
    return allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cleaned);
  }
  if (cleaned.startsWith('#') || cleaned.startsWith('/') || cleaned.startsWith('./') || cleaned.startsWith('../')) {
    return !cleaned.startsWith('//');
  }
  return /^(https?:|mailto:|tel:)/i.test(cleaned);
}

function sanitizeStyleValue(rawStyle) {
  const value = String(rawStyle || '');
  if (!value) return '';
  if (/expression\s*\(|javascript:|vbscript:|url\s*\(|@import|behavior\s*:/i.test(value)) {
    return '';
  }
  const safeProps = new Set([
    'color', 'background-color', 'font-weight', 'font-style', 'font-size',
    'text-align', 'text-decoration', 'line-height',
    'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'border', 'border-top', 'border-right', 'border-bottom', 'border-left',
    'border-collapse', 'border-color', 'border-width', 'border-style',
    'width', 'max-width', 'height', 'vertical-align'
  ]);
  const kept = [];
  for (const decl of value.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (safeProps.has(prop) && val && !/[<>]/.test(val)) {
      kept.push(`${prop}: ${val}`);
    }
  }
  return kept.join('; ');
}

function escapeAttrValue(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function sanitizeOfficialHtml(dirtyHtml) {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';

  let html = dirtyHtml;

  // Remove HTML comments
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  // Strip dangerous tags together with their inner contents
  for (const tag of STRIP_WITH_CONTENT_TAGS) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const selfRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    html = html.replace(pairRegex, '').replace(selfRegex, '');
  }

  // Filter remaining tags and attributes against strict allowlist
  html = html.replace(/<\/?([a-zA-Z][a-zA-Z0-9:-]*)\b([^>]*)>/g, (fullMatch, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    const isClosing = fullMatch.startsWith('</');

    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (isClosing) {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }

    const tagAllowed = TAG_ALLOWED_ATTRS[tag];
    const safeAttrs = [];
    const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let match;
    let hasTargetBlank = false;

    while ((match = attrRegex.exec(rawAttrs || '')) !== null) {
      const attrName = match[1].toLowerCase();
      const attrVal = match[2] ?? match[3] ?? match[4] ?? '';

      if (attrName.startsWith('on')) continue;
      if (!GLOBAL_ALLOWED_ATTRS.has(attrName) && !(tagAllowed && tagAllowed.has(attrName))) {
        continue;
      }

      if (attrName === 'href') {
        if (!isSafeUrl(attrVal, false)) continue;
        safeAttrs.push(`href="${escapeAttrValue(attrVal)}"`);
      } else if (attrName === 'src') {
        if (!isSafeUrl(attrVal, true)) continue;
        safeAttrs.push(`src="${escapeAttrValue(attrVal)}"`);
      } else if (attrName === 'style') {
        const cleanStyle = sanitizeStyleValue(attrVal);
        if (cleanStyle) safeAttrs.push(`style="${escapeAttrValue(cleanStyle)}"`);
      } else if (attrName === 'target') {
        if (attrVal === '_blank') {
          hasTargetBlank = true;
          safeAttrs.push('target="_blank"');
        }
      } else if (attrName === 'rel') {
        // Handled cleanly below when target="_blank"
        continue;
      } else {
        safeAttrs.push(`${attrName}="${escapeAttrValue(attrVal)}"`);
      }
    }

    if (tag === 'a' && hasTargetBlank) {
      safeAttrs.push('rel="noopener noreferrer"');
    }

    const attrStr = safeAttrs.length ? ` ${safeAttrs.join(' ')}` : '';
    return VOID_TAGS.has(tag) ? `<${tag}${attrStr}>` : `<${tag}${attrStr}>`;
  });

  return html.trim();
}
