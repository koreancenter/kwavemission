import { requireAdminAuth } from './_admin-auth.js';
import { errorMessage, jsonError, jsonSuccess, missingBinding } from './_api-utils.js';
import {
  DEFAULT_OFFICIAL_SENDER,
  decorateOfficialForAdmin,
  deleteR2ObjectBestEffort,
  generateNextDocNo,
  generateSecretToken,
  normalizeIssueDate,
  normalizeShowSeal,
  sanitizeOfficialHtml,
  validateAttachment
} from './_official-utils.js';

function isUniqueConstraintError(err) {
  const msg = String(err?.message || err || '');
  return /UNIQUE constraint failed/i.test(msg);
}

async function parseRequestBody(request) {
  const contentType = request.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await request.json();
    } catch {
      return {};
    }
  } else if (contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')) {
    try {
      const formData = await request.formData();
      const obj = {};
      for (const [key, value] of formData.entries()) {
        obj[key] = value;
      }
      return obj;
    } catch {
      return {};
    }
  }
  return {};
}

// 1. GET /api/official or /api/official?id=:id : 관리자용 발송 공문 목록(경량) 및 단일 공문 조회
export async function onRequestGet(context) {
  try {
    const { env, request, params } = context;
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }

    const url = new URL(request.url);
    const targetId = params?.id || url.searchParams.get('id');

    if (targetId) {
      const letter = await env.DB.prepare(
        `SELECT id, doc_no, receiver, sender, title, content, attachment_url, attachment_name,
                secret_token, created_at, updated_at, revision, issue_date, show_seal
         FROM official_letters
         WHERE id = ?`
      ).bind(targetId).first();

      if (!letter) {
        return jsonError('공문을 찾을 수 없습니다.', 404);
      }
      return jsonSuccess({ data: decorateOfficialForAdmin(letter) });
    }

    // Lightweight list projection (omit heavy content blob) with optional pagination & search
    const q = String(url.searchParams.get('q') || '').trim();
    const rawPage = Number(url.searchParams.get('page') || 1);
    const rawLimit = Number(url.searchParams.get('limit') || 50);
    const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 200 ? rawLimit : 50;
    const offset = (page - 1) * limit;

    let whereSql = '';
    const filterBindings = [];
    if (q) {
      whereSql = 'WHERE doc_no LIKE ? OR receiver LIKE ? OR sender LIKE ? OR title LIKE ?';
      const pattern = `%${q}%`;
      filterBindings.push(pattern, pattern, pattern, pattern);
    }

    const countRow = await env.DB.prepare(
      `SELECT COUNT(*) AS total FROM official_letters ${whereSql}`
    ).bind(...filterBindings).first();
    const total = Number(countRow?.total || 0);

    const { results } = await env.DB.prepare(
      `SELECT id, doc_no, receiver, sender, title, attachment_url, attachment_name,
              secret_token, created_at, updated_at, revision, issue_date, show_seal
       FROM official_letters
       ${whereSql}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`
    ).bind(...filterBindings, limit, offset).all();

    return jsonSuccess({
      data: (results || []).map(decorateOfficialForAdmin),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    return jsonError(errorMessage(err, '공문 목록 조회 중 오류가 발생했습니다.'), 500);
  }
}

// 2. POST /api/official : 관리자용 공문 작성 및 난수 보안 토큰 자동 생성
export async function onRequestPost(context) {
  try {
    const { env, request } = context;

    // Enforce authentication BEFORE parsing multipart form data
    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }

    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const formData = await request.formData();

    const manualDocNo = String(formData.get('doc_no') || '').trim();
    const receiver = String(formData.get('receiver') || '').trim();
    const sender = String(formData.get('sender') || DEFAULT_OFFICIAL_SENDER).trim() || DEFAULT_OFFICIAL_SENDER;
    const title = String(formData.get('title') || '').trim();
    const rawContent = String(formData.get('content') || '').trim();
    const content = sanitizeOfficialHtml(rawContent);
    const showSeal = normalizeShowSeal(formData.get('show_seal'), 1);
    const issueDateCheck = normalizeIssueDate(formData.get('issue_date'));
    const attachmentFile = formData.get('attachment');

    if (!issueDateCheck.ok) {
      return jsonError(issueDateCheck.error, 400);
    }
    const issueDate = issueDateCheck.value || new Date().toISOString().slice(0, 10);

    if (!receiver) {
      return jsonError('수신처를 입력해 주세요. (예: OO교회 담임목사 및 선교담당자 귀하)', 400);
    }
    if (!title) {
      return jsonError('공문 제목을 입력해 주세요.', 400);
    }
    if (!content) {
      return jsonError('공문 본문 내용을 입력해 주세요.', 400);
    }

    // 중복 문서번호 사전 검사 (수동 입력 시)
    if (manualDocNo) {
      const existing = await env.DB.prepare(
        'SELECT id FROM official_letters WHERE doc_no = ?'
      ).bind(manualDocNo).first();

      if (existing) {
        return jsonError(`이미 존재하는 문서번호입니다: ${manualDocNo}`, 409);
      }
    }

    // 파일 첨부 검증 및 업로드
    const attachCheck = validateAttachment(attachmentFile);
    if (!attachCheck.valid) {
      return jsonError(attachCheck.error, 400);
    }

    let attachmentUrl = null;
    let attachmentName = null;

    if (attachCheck.hasUpload) {
      if (!env.BUCKET) {
        return missingBinding('BUCKET', 'R2');
      }

      const fileExtension = attachCheck.extension;
      const fileKey = `attachments/${Date.now()}-${crypto.randomUUID()}.${fileExtension}`;
      const fileBody = await attachmentFile.arrayBuffer();

      await env.BUCKET.put(fileKey, fileBody, {
        httpMetadata: { contentType: attachmentFile.type || 'application/octet-stream' }
      });

      attachmentUrl = fileKey;
      attachmentName = attachmentFile.name || fileKey.split('/').pop();
    }

    const secretToken = generateSecretToken();
    const isAutoDocNo = !manualDocNo;
    let finalDocNo = manualDocNo;
    let insertResult = null;
    const maxAttempts = isAutoDocNo ? 3 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      if (isAutoDocNo) {
        const year = issueDate.slice(0, 4);
        const generated = await generateNextDocNo(env.DB, year);
        finalDocNo = generated.doc_no;
      }

      try {
        insertResult = await env.DB.prepare(
          `INSERT INTO official_letters
             (doc_no, receiver, sender, title, content, attachment_url, attachment_name, secret_token, revision, issue_date, show_seal, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, CURRENT_TIMESTAMP)`
        ).bind(finalDocNo, receiver, sender, title, content, attachmentUrl, attachmentName, secretToken, issueDate, showSeal).run();
        break;
      } catch (insertErr) {
        if (isUniqueConstraintError(insertErr)) {
          if (isAutoDocNo && attempt < maxAttempts) {
            continue;
          }
          // Roll back newly uploaded R2 object on duplicate conflict
          if (attachmentUrl) {
            await deleteR2ObjectBestEffort(env.BUCKET, attachmentUrl);
          }
          return jsonError(`이미 존재하는 문서번호입니다: ${finalDocNo}`, 409);
        }
        if (attachmentUrl) {
          await deleteR2ObjectBestEffort(env.BUCKET, attachmentUrl);
        }
        throw insertErr;
      }
    }

    const newLetter = await env.DB.prepare(
      `SELECT id, doc_no, receiver, sender, title, content, attachment_url, attachment_name,
              secret_token, created_at, updated_at, revision, issue_date, show_seal
       FROM official_letters
       WHERE secret_token = ?`
    ).bind(secretToken).first();

    return jsonSuccess({
      message: '공문이 성공적으로 등록되었습니다.',
      data: decorateOfficialForAdmin(newLetter),
      token: secretToken,
      meta: insertResult
    }, 201);

  } catch (err) {
    return jsonError(errorMessage(err, '공문 등록 처리 중 오류가 발생했습니다.'), 500);
  }
}

// 3. PUT /api/official or /api/official/:id : 관리자용 기존 공문 수정 (동일 링크 유지 + 개정 버전 증가)
export async function onRequestPut(context) {
  try {
    const { env, request, params } = context;

    // Enforce authentication BEFORE parsing multipart form data
    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }

    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const formData = await request.formData();
    const url = new URL(request.url);
    const id = params?.id || url.searchParams.get('id') || formData.get('id');

    if (!id) {
      return jsonError('수정할 공문 ID가 지정되지 않았습니다.', 400);
    }

    const currentLetter = await env.DB.prepare(
      `SELECT id, doc_no, attachment_url, attachment_name, secret_token, revision, issue_date, show_seal
       FROM official_letters
       WHERE id = ?`
    ).bind(id).first();

    if (!currentLetter) {
      return jsonError('수정할 공문을 찾을 수 없습니다.', 404);
    }

    const docNo = String(formData.get('doc_no') || '').trim();
    const receiver = String(formData.get('receiver') || '').trim();
    const sender = String(formData.get('sender') || DEFAULT_OFFICIAL_SENDER).trim() || DEFAULT_OFFICIAL_SENDER;
    const title = String(formData.get('title') || '').trim();
    const rawContent = String(formData.get('content') || '').trim();
    const content = sanitizeOfficialHtml(rawContent);
    const attachmentFile = formData.get('attachment');
    const keepAttachment = formData.get('keep_attachment') === 'true';
    const showSeal = normalizeShowSeal(formData.get('show_seal'), currentLetter.show_seal ?? 1);
    const issueDateCheck = normalizeIssueDate(formData.get('issue_date'));

    if (!issueDateCheck.ok) {
      return jsonError(issueDateCheck.error, 400);
    }
    const issueDate = issueDateCheck.value || currentLetter.issue_date || null;

    if (!docNo) {
      return jsonError('문서번호를 입력해 주세요.', 400);
    }
    if (!receiver) {
      return jsonError('수신처를 입력해 주세요.', 400);
    }
    if (!title) {
      return jsonError('공문 제목을 입력해 주세요.', 400);
    }
    if (!content) {
      return jsonError('공문 본문 내용을 입력해 주세요.', 400);
    }

    // 중복 문서번호 검사 (본인 제외)
    const duplicate = await env.DB.prepare(
      'SELECT id FROM official_letters WHERE doc_no = ? AND id != ?'
    ).bind(docNo, id).first();

    if (duplicate) {
      return jsonError(`이미 존재하는 다른 공문의 문서번호입니다: ${docNo}`, 409);
    }

    // 파일 첨부 검증 및 업로드
    const attachCheck = validateAttachment(attachmentFile);
    if (!attachCheck.valid) {
      return jsonError(attachCheck.error, 400);
    }

    let attachmentUrlQuery = '';
    let attachmentParams = [];
    let newUploadedKey = null;
    let shouldDeleteOldAttachment = false;

    if (attachCheck.hasUpload) {
      if (!env.BUCKET) {
        return missingBinding('BUCKET', 'R2');
      }

      const fileExtension = attachCheck.extension;
      newUploadedKey = `attachments/${Date.now()}-${crypto.randomUUID()}.${fileExtension}`;
      const fileBody = await attachmentFile.arrayBuffer();

      await env.BUCKET.put(newUploadedKey, fileBody, {
        httpMetadata: { contentType: attachmentFile.type || 'application/octet-stream' }
      });

      const attachmentName = attachmentFile.name || newUploadedKey.split('/').pop();
      attachmentUrlQuery = ', attachment_url = ?, attachment_name = ?';
      attachmentParams = [newUploadedKey, attachmentName];
      shouldDeleteOldAttachment = Boolean(currentLetter.attachment_url);
    } else if (!keepAttachment) {
      attachmentUrlQuery = ', attachment_url = NULL, attachment_name = NULL';
      shouldDeleteOldAttachment = Boolean(currentLetter.attachment_url);
    }

    let updateResult;
    try {
      updateResult = await env.DB.prepare(
        `UPDATE official_letters
         SET doc_no = ?, receiver = ?, sender = ?, title = ?, content = ?,
             issue_date = ?, show_seal = ?,
             revision = COALESCE(revision, 1) + 1,
             updated_at = CURRENT_TIMESTAMP
             ${attachmentUrlQuery}
         WHERE id = ?`
      ).bind(docNo, receiver, sender, title, content, issueDate, showSeal, ...attachmentParams, id).run();
    } catch (updateErr) {
      if (newUploadedKey) {
        await deleteR2ObjectBestEffort(env.BUCKET, newUploadedKey);
      }
      if (isUniqueConstraintError(updateErr)) {
        return jsonError(`이미 존재하는 다른 공문의 문서번호입니다: ${docNo}`, 409);
      }
      throw updateErr;
    }

    // Best-effort cleanup of orphaned R2 attachment after DB update succeeds
    if (shouldDeleteOldAttachment && currentLetter.attachment_url && currentLetter.attachment_url !== newUploadedKey) {
      await deleteR2ObjectBestEffort(env.BUCKET, currentLetter.attachment_url);
    }

    const updatedLetter = await env.DB.prepare(
      `SELECT id, doc_no, receiver, sender, title, content, attachment_url, attachment_name,
              secret_token, created_at, updated_at, revision, issue_date, show_seal
       FROM official_letters
       WHERE id = ?`
    ).bind(id).first();

    return jsonSuccess({
      message: '공문이 성공적으로 수정되었습니다.',
      data: decorateOfficialForAdmin(updatedLetter),
      token: updatedLetter.secret_token,
      meta: updateResult
    });

  } catch (err) {
    return jsonError(errorMessage(err, '공문 수정 처리 중 오류가 발생했습니다.'), 500);
  }
}

// 4. DELETE /api/official or /api/official/:id : 관리자용 공문 삭제 (+ R2 첨부파일 정리)
export async function onRequestDelete(context) {
  try {
    const { env, request, params } = context;
    if (!env.DB) {
      return missingBinding('DB', 'D1');
    }

    const authContext = await requireAdminAuth(context);
    if (!authContext.ok) {
      return jsonError(authContext.error || '관리자 인증이 필요합니다.', authContext.status || 401);
    }

    const url = new URL(request.url);
    let targetId = params?.id || url.searchParams.get('id');

    if (!targetId) {
      const body = await parseRequestBody(request);
      targetId = body.id || body.ids;
    }

    if (!targetId) {
      return jsonError('삭제할 공문 ID가 지정되지 않았습니다.', 400);
    }

    const ids = (Array.isArray(targetId) ? targetId : [targetId])
      .map((val) => String(val || '').trim())
      .filter((val) => /^\d+$/.test(val));

    if (ids.length === 0) {
      return jsonError('유효한 공문 ID가 지정되지 않았습니다.', 400);
    }

    // Fetch existing attachment URLs before deleting DB rows
    const placeholders = ids.map(() => '?').join(', ');
    const { results: existingRows } = await env.DB.prepare(
      `SELECT id, attachment_url FROM official_letters WHERE id IN (${placeholders})`
    ).bind(...ids).all();

    const statements = ids.map((id) =>
      env.DB.prepare('DELETE FROM official_letters WHERE id = ?').bind(id)
    );
    await env.DB.batch(statements);

    // Best-effort cleanup of orphaned R2 objects
    for (const row of existingRows || []) {
      if (row?.attachment_url) {
        await deleteR2ObjectBestEffort(env.BUCKET, row.attachment_url);
      }
    }

    return jsonSuccess({ message: '공문이 성공적으로 삭제되었습니다.', count: ids.length });
  } catch (err) {
    return jsonError(errorMessage(err, '공문 삭제 중 오류가 발생했습니다.'), 500);
  }
}
