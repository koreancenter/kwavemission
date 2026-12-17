import { requireAdminAuth } from './_admin-auth.js';
import {
  errorMessage,
  jsonError,
  jsonSuccess,
  missingBinding,
  normalizeOptionalCreatedAt,
  sanitizeThumbnailUrl,
  validateAndUploadImage
} from './_api-utils.js';

const VALID_POST_TYPES = new Set(['news', 'report', 'notice']);

export async function onRequestPost(context) {
  try {
    const { env, request } = context;
    const formData = await request.formData();

    const authContext = await requireAdminAuth(context, formData);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const rawType = String(formData.get('type') || 'news').trim().toLowerCase();
    if (!VALID_POST_TYPES.has(rawType)) {
      return jsonError('유효하지 않은 게시글 분류입니다. (news, report, notice 중 선택)', 400);
    }

    const title = String(formData.get('title') || '').trim();
    const content = String(formData.get('content') || '').trim();
    const imageFile = formData.get('image');
    const thumbnailUrl = formData.get('thumbnail_url');
    const parsedDate = normalizeOptionalCreatedAt(formData.get('created_at'));

    if (!parsedDate.ok) {
      return jsonError(parsedDate.error, 400);
    }
    if (!title || !content) {
      return jsonError('제목과 본문은 필수 입력 항목입니다.', 400);
    }

    let imageUrl = null;
    const hasUpload = imageFile
      && typeof imageFile.arrayBuffer === 'function'
      && Number(imageFile.size || 0) > 0;

    if (hasUpload) {
      if (!env.BUCKET) {
        return missingBinding('BUCKET', 'R2');
      }

      const uploadResult = await validateAndUploadImage(env.BUCKET, imageFile);
      if (!uploadResult.ok) {
        return jsonError(uploadResult.error, uploadResult.status || 400);
      }
      imageUrl = uploadResult.url;
    } else if (typeof thumbnailUrl === 'string' && thumbnailUrl.trim()) {
      imageUrl = sanitizeThumbnailUrl(thumbnailUrl);
      if (!imageUrl) {
        return jsonError('유효하지 않은 썸네일 URL입니다.', 400);
      }
    }

    const info = parsedDate.value
      ? await env.DB.prepare(
          'INSERT INTO posts (type, title, content, thumbnail_url, created_at) VALUES (?, ?, ?, ?, ?)'
        ).bind(rawType, title, content, imageUrl, parsedDate.value).run()
      : await env.DB.prepare(
          'INSERT INTO posts (type, title, content, thumbnail_url) VALUES (?, ?, ?, ?)'
        ).bind(rawType, title, content, imageUrl).run();

    return jsonSuccess({ url: imageUrl, info });
  } catch (err) {
    return jsonError(errorMessage(err, '게시글 저장 중 오류가 발생했습니다.'), 500);
  }
}
