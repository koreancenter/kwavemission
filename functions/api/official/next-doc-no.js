import { requireAdminAuth } from '../_admin-auth.js';
import { errorMessage, jsonError, jsonSuccess, missingBinding } from '../_api-utils.js';
import { generateNextDocNo } from '../_official-utils.js';

export async function onRequestGet(context) {
  try {
    const { env, request } = context;
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }

    const url = new URL(request.url);
    const yearParam = url.searchParams.get('year');
    const result = await generateNextDocNo(env.DB, yearParam);

    return jsonSuccess({ data: result });
  } catch (err) {
    return jsonError(errorMessage(err, '문서번호 채번 중 오류가 발생했습니다.'), 500);
  }
}
