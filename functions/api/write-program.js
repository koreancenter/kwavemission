import { requireAdminAuth } from './_admin-auth.js';
import { errorMessage, jsonError, jsonSuccess, missingBinding } from './_api-utils.js';

const VALID_PROGRAM_STATUSES = new Set(['recruiting', 'ongoing', 'preparing', 'active']);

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

    const rawId = String(formData.get('id') || '').trim();
    if (rawId && !/^\d+$/.test(rawId)) {
      return jsonError('유효하지 않은 프로그램 ID입니다.', 400);
    }

    const slug = String(formData.get('slug') || '').trim();
    const category = String(formData.get('category') || '').trim();
    const title = String(formData.get('title') || '').trim();
    const description = String(formData.get('description') || '');
    const rawStatus = String(formData.get('status') || 'active').trim().toLowerCase();
    const status = VALID_PROGRAM_STATUSES.has(rawStatus) ? rawStatus : 'active';
    const icon = String(formData.get('icon') || '🎓').trim() || '🎓';
    const parsedOrder = Number.parseInt(String(formData.get('display_order') || '0'), 10);
    const displayOrder = Number.isFinite(parsedOrder) ? parsedOrder : 0;

    if (!slug || !category || !title) {
      return jsonError('슬러그, 카테고리, 제목은 필수 항목입니다.', 400);
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(slug)) {
      return jsonError('슬러그는 영문, 숫자, 하이픈(-), 언더스코어(_)만 사용할 수 있습니다.', 400);
    }

    if (rawId) {
      await env.DB.prepare(
        `UPDATE programs
         SET slug = ?, category = ?, title = ?, description = ?, status = ?, icon = ?, display_order = ?
         WHERE id = ?`
      ).bind(slug, category, title, description, status, icon, displayOrder, Number(rawId)).run();

      return jsonSuccess({ message: '프로그램이 수정되었습니다.' });
    }

    const info = await env.DB.prepare(
      `INSERT INTO programs (slug, category, title, description, status, icon, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(slug, category, title, description, status, icon, displayOrder).run();

    return jsonSuccess({ info });
  } catch (err) {
    return jsonError(errorMessage(err, '프로그램 저장 중 오류가 발생했습니다.'), 500);
  }
}
