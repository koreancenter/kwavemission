import { requireAdminAuth } from '../../_admin-auth.js';
import { errorMessage, jsonError, missingBinding } from '../../_api-utils.js';
import { streamOfficialAttachment } from '../../_official-utils.js';

export async function onRequestGet(context) {
  try {
    const { env, params } = context;
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }

    const id = String(params?.id || '').trim();
    if (!/^\d+$/.test(id)) {
      return jsonError('유효한 공문 ID가 필요합니다.', 400);
    }

    const letter = await env.DB.prepare(
      `SELECT id, doc_no, attachment_url, attachment_name, secret_token
       FROM official_letters
       WHERE id = ?`
    ).bind(id).first();

    if (!letter) {
      return jsonError('공문을 찾을 수 없습니다.', 404);
    }

    return await streamOfficialAttachment(env, letter);
  } catch (err) {
    return jsonError(errorMessage(err, '첨부파일 다운로드 중 오류가 발생했습니다.'), 500);
  }
}
