import { requireAdminAuth } from '../_admin-auth.js';
import { errorMessage, jsonError, jsonSuccess, missingBinding, validateAndUploadImage } from '../_api-utils.js';

const INLINE_RASTER_MIMES = new Set([
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/avif'
]);

const EXT_TO_MIME = Object.freeze({
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  avif: 'image/avif',
  pdf: 'application/pdf'
});

function sanitizeR2Key(rawPathParam) {
  const rawJoined = Array.isArray(rawPathParam)
    ? rawPathParam.map((p) => String(p ?? '')).join('/')
    : String(rawPathParam ?? '');

  if (!rawJoined) return null;

  let decoded = rawJoined;
  try {
    decoded = decodeURIComponent(rawJoined);
  } catch {
    return null;
  }

  // Block null bytes, control chars, backslashes, leading/trailing slashes, or consecutive slashes
  if (
    /[\u0000-\u001F\u007F\\]/.test(decoded) ||
    decoded.startsWith('/') ||
    decoded.endsWith('/') ||
    decoded.includes('//')
  ) {
    return null;
  }

  const segments = decoded.split('/');
  if (segments.length < 1 || segments.length > 3) {
    return null;
  }

  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.includes('..')) {
      return null;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(seg)) {
      return null;
    }
  }

  if (segments.length >= 2 && segments[0] !== 'images' && segments[0] !== 'attachments') {
    return null;
  }

  return segments.join('/');
}

function inferContentType(key, existingHeader) {
  const normalizedHeader = String(existingHeader || '').split(';')[0].trim().toLowerCase();
  const ext = key.includes('.') ? key.split('.').pop().toLowerCase() : '';
  if (normalizedHeader && normalizedHeader !== 'application/octet-stream') {
    return normalizedHeader;
  }
  return EXT_TO_MIME[ext] || 'application/octet-stream';
}

export async function onRequestGet(context) {
  try {
    const { env, params, request } = context;
    const key = sanitizeR2Key(params?.path);

    if (!key) {
      return textResponse('유효하지 않은 파일 경로입니다.', 400);
    }

    if (key.startsWith('attachments/')) {
      return textResponse('비공개 공문 첨부파일은 직접 접근할 수 없습니다.', 403);
    }

    if (!env.BUCKET) {
      return textResponse("R2 바인딩 'BUCKET'이 설정되지 않았습니다.", 503);
    }

    const object = await env.BUCKET.get(key);
    if (!object) {
      return textResponse('요청하신 파일을 찾을 수 없습니다.', 404);
    }

    const headers = new Headers();
    if (typeof object.writeHttpMetadata === 'function') {
      object.writeHttpMetadata(headers);
    }

    const contentType = inferContentType(key, headers.get('content-type'));
    const isAttachmentObject = key.startsWith('attachments/') || !INLINE_RASTER_MIMES.has(contentType);

    headers.set('Content-Type', contentType);
    headers.set('X-Content-Type-Options', 'nosniff');

    if (object.httpEtag) {
      headers.set('ETag', object.httpEtag);
      const ifNoneMatch = request.headers.get('if-none-match');
      if (ifNoneMatch && ifNoneMatch === object.httpEtag) {
        headers.set(
          'Cache-Control',
          isAttachmentObject ? 'private, max-age=3600' : 'public, max-age=31536000, immutable'
        );
        return new Response(null, { status: 304, headers });
      }
    }

    if (isAttachmentObject) {
      const filename = key.split('/').pop() || 'download';
      headers.set('Content-Disposition', `attachment; filename="${filename}"`);
      headers.set('Cache-Control', 'private, max-age=3600');
    } else {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    }

    return new Response(object.body, { status: 200, headers });
  } catch (err) {
    return textResponse('파일 로드 중 오류가 발생했습니다: ' + errorMessage(err, 'Internal Error'), 500);
  }
}

export async function onRequestPost(context) {
  try {
    const { env, request } = context;

    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }

    if (!env.BUCKET) {
      return missingBinding('BUCKET', 'R2');
    }

    const formData = await request.formData();
    const imageFile = formData.get('image');
    const hasUpload = imageFile && typeof imageFile.arrayBuffer === 'function';
    if (!hasUpload) {
      return jsonError('업로드할 이미지 파일이 없습니다.', 400);
    }

    const uploadResult = await validateAndUploadImage(env.BUCKET, imageFile);
    if (!uploadResult.ok) {
      return jsonError(uploadResult.error, uploadResult.status || 400);
    }

    return jsonSuccess({ url: uploadResult.url, key: uploadResult.key }, 201);
  } catch (err) {
    return jsonError(errorMessage(err, '이미지 업로드 중 오류가 발생했습니다.'), 500);
  }
}

function textResponse(message, status) {
  return new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store'
    }
  });
}
