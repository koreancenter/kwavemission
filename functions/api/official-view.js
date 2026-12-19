import { errorMessage, jsonError, jsonResponse, missingBinding } from './_api-utils.js';
import {
  decorateOfficialForView,
  getOfficialSecurityHeaders,
  streamOfficialAttachment
} from './_official-utils.js';

export async function onRequestGet(context) {
  try {
    const { env, request, params } = context;
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const url = new URL(request.url);
    const securityHeaders = getOfficialSecurityHeaders();

    // Extract token from params.token, params.path, or query string
    let rawSegments = [];
    if (Array.isArray(params?.token)) {
      rawSegments = params.token;
    } else if (typeof params?.token === 'string' && params.token) {
      rawSegments = params.token.split('/').filter(Boolean);
    } else if (Array.isArray(params?.path)) {
      rawSegments = params.path;
    } else if (typeof params?.path === 'string' && params.path) {
      rawSegments = params.path.split('/').filter(Boolean);
    }

    let token = rawSegments[0] || url.searchParams.get('token') || '';
    const isAttachmentSubroute = rawSegments.length === 2 && rawSegments[1] === 'attachment';

    if (!token) {
      const match = url.pathname.match(/\/api\/official\/view\/([^/?#]+)/i);
      if (match) {
        token = decodeURIComponent(match[1]);
      }
    }

    token = String(token).trim();

    if (!token) {
      return jsonError('공문 열람을 위한 보안 토큰이 필요합니다.', 400);
    }

    // Query single official letter strictly by secret_token
    const letter = await env.DB.prepare(
      `SELECT id, doc_no, receiver, sender, title, content, attachment_url, attachment_name,
              secret_token, created_at, updated_at, revision, issue_date, show_seal
       FROM official_letters
       WHERE secret_token = ?`
    ).bind(token).first();

    if (!letter) {
      return jsonError('유효하지 않거나 만료된 비공개 공문 링크입니다.', 404);
    }

    if (isAttachmentSubroute) {
      return await streamOfficialAttachment(env, letter);
    }

    return jsonResponse({
      success: true,
      data: decorateOfficialForView(letter)
    }, 200, securityHeaders);

  } catch (err) {
    return jsonError(errorMessage(err, '공문 열람 처리 중 오류가 발생했습니다.'), 500);
  }
}
