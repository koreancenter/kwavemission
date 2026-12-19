import { errorMessage, jsonError, missingBinding } from '../../../_api-utils.js';
import { streamOfficialAttachment } from '../../../_official-utils.js';

export async function onRequestGet(context) {
  try {
    const { env, params } = context;
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const token = String(params?.token || '').trim();
    if (!token) {
      return jsonError('공문 열람을 위한 보안 토큰이 필요합니다.', 400);
    }

    const letter = await env.DB.prepare(
      `SELECT id, doc_no, attachment_url, attachment_name, secret_token
       FROM official_letters
       WHERE secret_token = ?`
    ).bind(token).first();

    if (!letter) {
      return jsonError('유효하지 않거나 만료된 비공개 공문 링크입니다.', 404);
    }

    return await streamOfficialAttachment(env, letter);
  } catch (err) {
    return jsonError(errorMessage(err, '첨부파일 다운로드 중 오류가 발생했습니다.'), 500);
  }
}
