export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

const ALLOWED_IMAGE_MIMES = Object.freeze({
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png'
});

export function jsonResponse(payload, status = 200, additionalHeaders = {}) {
  const headers = new Headers(additionalHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (!headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }

  return new Response(JSON.stringify(payload), {
    status,
    headers
  });
}

export function jsonSuccess(payload = {}, status = 200) {
  return jsonResponse({ success: true, ...payload }, status);
}

export function jsonError(message, status = 500, details) {
  const payload = { success: false, error: message, message };
  if (details) payload.details = details;
  return jsonResponse(payload, status);
}

export function missingBinding(name, resource) {
  return jsonError(
    `${resource} 바인딩 '${name}'가 설정되지 않았습니다.`,
    503,
    `Cloudflare 환경에서 ${name} 바인딩을 구성해 주세요.`
  );
}

export function errorMessage(error, fallback) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function detectImageMagicMime(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) {
    return null;
  }
  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47 &&
    bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A
  ) {
    return 'image/png';
  }
  return null;
}

export async function validateAndUploadImage(bucket, imageFile) {
  const declaredType = String(imageFile?.type || '').trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIMES[declaredType]) {
    return {
      ok: false,
      status: 400,
      error: '지원하지 않는 이미지 형식입니다. WebP, JPEG, PNG 파일만 업로드할 수 있습니다.'
    };
  }

  const declaredSize = Number(imageFile?.size || 0);
  if (declaredSize <= 0) {
    return { ok: false, status: 400, error: '비어 있는 이미지 파일은 업로드할 수 없습니다.' };
  }
  if (declaredSize > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: '이미지 파일 크기는 최대 5MB를 초과할 수 없습니다.' };
  }

  const fileBuffer = await imageFile.arrayBuffer();
  if (!fileBuffer || fileBuffer.byteLength === 0) {
    return { ok: false, status: 400, error: '비어 있는 이미지 파일은 업로드할 수 없습니다.' };
  }
  if (fileBuffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, status: 413, error: '이미지 파일 크기는 최대 5MB를 초과할 수 없습니다.' };
  }

  const magicMime = detectImageMagicMime(new Uint8Array(fileBuffer, 0, Math.min(16, fileBuffer.byteLength)));
  if (!magicMime || !ALLOWED_IMAGE_MIMES[magicMime]) {
    return {
      ok: false,
      status: 400,
      error: '유효한 WebP, JPEG, PNG 이미지 바이너리가 아닙니다.'
    };
  }

  const ext = ALLOWED_IMAGE_MIMES[magicMime];
  const key = `images/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  await bucket.put(key, fileBuffer, {
    httpMetadata: { contentType: magicMime }
  });

  return {
    ok: true,
    key,
    url: `/api/image/${key}`
  };
}

export function sanitizeThumbnailUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.replace(/[\u0000-\u001F\u007F]+/g, '').trim();
  if (!trimmed) return null;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return null;
  if (trimmed.includes('..') || /^\/\//.test(trimmed)) return null;
  if (!/^(https?:\/\/|\/)/i.test(trimmed)) return null;
  return trimmed;
}

export function normalizeOptionalCreatedAt(rawValue) {
  if (rawValue == null) return { ok: true, value: null, dateOnly: null };
  const trimmed = String(rawValue).trim();
  if (!trimmed) return { ok: true, value: null, dateOnly: null };

  const match = trimmed.match(
    /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:[ T]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?)?$/
  );
  if (!match) {
    return { ok: false, error: '발행일 형식이 올바르지 않습니다. (YYYY-MM-DD)' };
  }

  const dateOnly = `${match[1]}-${match[2]}-${match[3]}`;
  const hh = match[4] || '09';
  const mm = match[5] || '00';
  const ss = match[6] || '00';
  return {
    ok: true,
    value: `${dateOnly} ${hh}:${mm}:${ss}`,
    dateOnly
  };
}

export function normalizeOptionalExpiresAt(rawValue) {
  if (rawValue == null) return { ok: true, value: null };
  const trimmed = String(rawValue).trim();
  if (!trimmed) return { ok: true, value: null };

  const match = trimmed.match(/^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);
  if (!match) {
    return { ok: false, error: '게시 종료일 형식이 올바르지 않습니다. (YYYY-MM-DD)' };
  }
  return { ok: true, value: `${match[1]}-${match[2]}-${match[3]}` };
}

export function normalizePinnedFlag(rawValue) {
  const normalized = String(rawValue ?? '').trim().toLowerCase();
  return (normalized === '1' || normalized === 'true' || normalized === 'on' || normalized === 'yes') ? 1 : 0;
}

export function isMissingColumnError(err) {
  return /no such column/i.test(String(err?.message || err || ''));
}
