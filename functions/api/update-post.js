import { requireAdminAuth } from './_admin-auth.js';
import {
  errorMessage,
  isMissingColumnError,
  jsonError,
  jsonSuccess,
  missingBinding,
  normalizeOptionalCreatedAt,
  normalizeOptionalExpiresAt,
  normalizePinnedFlag,
  sanitizeThumbnailUrl,
  validateAndUploadImage
} from './_api-utils.js';

const VALID_POST_TYPES = new Set(['news', 'report', 'notice']);

export async function onRequestPost(context) {
  try {
    const { env, request } = context;

    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const formData = await request.formData();

    const rawId = String(formData.get('id') || '').trim();
    if (!/^\d+$/.test(rawId)) {
      return jsonError('수정할 유효한 글 ID가 없습니다.', 400);
    }
    const postId = Number(rawId);

    const rawType = String(formData.get('type') || 'news').trim().toLowerCase();
    if (!VALID_POST_TYPES.has(rawType)) {
      return jsonError('유효하지 않은 게시글 분류입니다. (news, report, notice 중 선택)', 400);
    }

    const title = String(formData.get('title') || '').trim();
    const content = String(formData.get('content') || '').trim();
    const imageFile = formData.get('image');
    const thumbnailUrl = formData.get('thumbnail_url');
    const parsedDate = normalizeOptionalCreatedAt(formData.get('created_at'));
    const parsedExpires = normalizeOptionalExpiresAt(formData.get('expires_at'));
    const isPinned = rawType === 'notice' ? normalizePinnedFlag(formData.get('is_pinned')) : 0;

    if (!parsedDate.ok) {
      return jsonError(parsedDate.error, 400);
    }
    if (!parsedExpires.ok) {
      return jsonError(parsedExpires.error, 400);
    }
    const expiresAt = rawType === 'notice' ? parsedExpires.value : null;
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

    let nextCreatedAt = null;
    if (parsedDate.value) {
      const existing = await env.DB.prepare(
        'SELECT created_at FROM posts WHERE id = ? LIMIT 1'
      ).bind(postId).first();
      const existingDateOnly = String(existing?.created_at || '').slice(0, 10);
      if (existingDateOnly !== parsedDate.dateOnly) {
        nextCreatedAt = parsedDate.value;
      }
    }

    try {
      const setClauses = ['type = ?', 'title = ?', 'content = ?', 'is_pinned = ?', 'expires_at = ?'];
      const bindings = [rawType, title, content, isPinned, expiresAt];
      if (imageUrl) {
        setClauses.push('thumbnail_url = ?');
        bindings.push(imageUrl);
      }
      if (nextCreatedAt) {
        setClauses.push('created_at = ?');
        bindings.push(nextCreatedAt);
      }
      bindings.push(postId);
      await env.DB.prepare(
        `UPDATE posts SET ${setClauses.join(', ')} WHERE id = ?`
      ).bind(...bindings).run();
    } catch (updateErr) {
      if (!isMissingColumnError(updateErr)) throw updateErr;
      if (imageUrl && nextCreatedAt) {
        await env.DB.prepare(
          'UPDATE posts SET type = ?, title = ?, content = ?, thumbnail_url = ?, created_at = ? WHERE id = ?'
        ).bind(rawType, title, content, imageUrl, nextCreatedAt, postId).run();
      } else if (imageUrl) {
        await env.DB.prepare(
          'UPDATE posts SET type = ?, title = ?, content = ?, thumbnail_url = ? WHERE id = ?'
        ).bind(rawType, title, content, imageUrl, postId).run();
      } else if (nextCreatedAt) {
        await env.DB.prepare(
          'UPDATE posts SET type = ?, title = ?, content = ?, created_at = ? WHERE id = ?'
        ).bind(rawType, title, content, nextCreatedAt, postId).run();
      } else {
        await env.DB.prepare(
          'UPDATE posts SET type = ?, title = ?, content = ? WHERE id = ?'
        ).bind(rawType, title, content, postId).run();
      }
    }

    return jsonSuccess({ url: imageUrl });
  } catch (err) {
    return jsonError(errorMessage(err, '게시글 수정 중 오류가 발생했습니다.'), 500);
  }
}
