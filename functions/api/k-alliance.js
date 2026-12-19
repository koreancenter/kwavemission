import { requireAdminAuth } from './_admin-auth.js';
import { errorMessage, jsonError, jsonSuccess, missingBinding } from './_api-utils.js';

const ALLOWED_ROLES = new Set(['기도', '재정', '공동체', '전문성']);
const ALLOWED_PLEDGE_TYPES = new Set(['regular', 'one-time']);
const ALLOWED_STATUSES = new Set(['new', 'contacting', 'completed', 'hold']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Best-effort in-isolate rate limiter (10 submissions per IP per 10 minutes)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const ipHits = new Map();

function checkRateLimit(ip) {
  if (!ip) return true;
  const now = Date.now();
  const history = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (history.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, history);
    return false;
  }
  history.push(now);
  ipHits.set(ip, history);
  // Prevent unbounded growth
  if (ipHits.size > 500) {
    for (const [key, list] of ipHits.entries()) {
      const fresh = list.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (!fresh.length) ipHits.delete(key);
      else ipHits.set(key, fresh);
    }
  }
  return true;
}

function cleanText(value, maxLen = 200) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function parseRolesJson(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    organization: row.organization || '',
    roles: parseRolesJson(row.roles),
    pledge_type: row.pledge_type || null,
    pledge_units: row.pledge_units == null ? null : Number(row.pledge_units),
    message: row.message || '',
    privacy_agreed: Boolean(row.privacy_agreed),
    status: row.status || 'new',
    admin_memo: row.admin_memo || '',
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

// Public: submit a new K-Alliance membership application
export async function onRequestPost(context) {
  try {
    const db = context.env?.DB;
    if (!db) return missingBinding('DB', 'D1 데이터베이스');

    const ip =
      context.request.headers.get('cf-connecting-ip') ||
      context.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      '';

    if (!checkRateLimit(ip)) {
      return jsonError('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.', 429);
    }

    let body;
    try {
      body = await context.request.json();
    } catch {
      return jsonError('올바른 JSON 요청 형식이 아닙니다.', 400);
    }

    // Honeypot check: silently succeed if filled by a bot
    if (String(body?.website ?? '').trim() !== '') {
      return jsonSuccess({ message: '신청이 접수되었습니다.' }, 200);
    }

    const name = cleanText(body?.name, 80);
    const phone = cleanText(body?.phone, 40);
    const email = cleanText(body?.email, 160).toLowerCase();
    const organization = cleanText(body?.organization, 120) || null;
    const message = cleanText(body?.message, 2000) || null;
    const privacyAgreed = body?.privacy_agreed === true || body?.privacy_agreed === 1 || body?.privacy_agreed === 'true';

    const rawRoles = Array.isArray(body?.roles) ? body.roles : [];
    const roles = [...new Set(rawRoles.map((r) => cleanText(r, 20)).filter((r) => ALLOWED_ROLES.has(r)))];

    if (!roles.length) {
      return jsonError('최소 한 가지 이상의 동역 분야를 선택해 주세요.', 400);
    }
    if (!name) {
      return jsonError('성함을 입력해 주세요.', 400);
    }
    if (!phone || phone.replace(/[^0-9]/g, '').length < 8) {
      return jsonError('유효한 연락처를 입력해 주세요.', 400);
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      return jsonError('유효한 이메일 주소를 입력해 주세요.', 400);
    }
    if (!privacyAgreed) {
      return jsonError('개인정보 수집 및 이용에 동의해 주세요.', 400);
    }

    let pledgeType = null;
    let pledgeUnits = null;
    if (roles.includes('재정')) {
      const candidateType = cleanText(body?.pledge_type, 20);
      if (!ALLOWED_PLEDGE_TYPES.has(candidateType)) {
        return jsonError('재정 동역 방식(정기/비정기)을 선택해 주세요.', 400);
      }
      pledgeType = candidateType;
      const parsedUnits = Number(body?.pledge_units);
      if (!Number.isInteger(parsedUnits) || parsedUnits < 1 || parsedUnits > 1000) {
        return jsonError('구좌 수는 1 이상 1000 이하의 정수로 입력해 주세요.', 400);
      }
      pledgeUnits = parsedUnits;
    }

    const result = await db
      .prepare(
        `INSERT INTO k_alliance_applications
         (name, phone, email, organization, roles, pledge_type, pledge_units, message, privacy_agreed, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')`
      )
      .bind(
        name,
        phone,
        email,
        organization,
        JSON.stringify(roles),
        pledgeType,
        pledgeUnits,
        message,
        1
      )
      .run();

    const id = result?.meta?.last_row_id ?? null;

    return jsonSuccess(
      {
        id,
        application: {
          id,
          name,
          roles,
          pledge_type: pledgeType,
          pledge_units: pledgeUnits
        },
        message: 'K-Alliance 동역 신청이 정상적으로 접수되었습니다.'
      },
      201
    );
  } catch (error) {
    return jsonError(errorMessage(error, '동역 신청 처리 중 오류가 발생했습니다.'), 500);
  }
}

// Admin: list applications
export async function onRequestGet(context) {
  try {
    const auth = await requireAdminAuth(context);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const db = context.env?.DB;
    if (!db) return missingBinding('DB', 'D1 데이터베이스');

    const url = new URL(context.request.url);
    const statusFilter = cleanText(url.searchParams.get('status'), 20);
    const search = cleanText(url.searchParams.get('search'), 100).toLowerCase();

    const conditions = [];
    const params = [];

    if (statusFilter && ALLOWED_STATUSES.has(statusFilter)) {
      conditions.push('status = ?');
      params.push(statusFilter);
    }

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        '(LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(phone) LIKE ? OR LOWER(COALESCE(organization, "")) LIKE ? OR LOWER(COALESCE(message, "")) LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT * FROM k_alliance_applications ${whereClause} ORDER BY created_at DESC, id DESC LIMIT 500`;

    const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
    const { results = [] } = await stmt.all();

    return jsonSuccess({
      applications: results.map(normalizeRow)
    });
  } catch (error) {
    return jsonError(errorMessage(error, 'K-Alliance 신청 목록을 불러오지 못했습니다.'), 500);
  }
}

// Admin: update application status and/or memo
export async function onRequestPatch(context) {
  try {
    const auth = await requireAdminAuth(context);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const db = context.env?.DB;
    if (!db) return missingBinding('DB', 'D1 데이터베이스');

    let body;
    try {
      body = await context.request.json();
    } catch {
      return jsonError('올바른 JSON 요청 형식이 아닙니다.', 400);
    }

    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonError('유효한 신청 ID가 필요합니다.', 400);
    }

    const status = body?.status != null ? cleanText(body.status, 20) : null;
    if (status !== null && !ALLOWED_STATUSES.has(status)) {
      return jsonError('유효하지 않은 상태 값입니다.', 400);
    }

    const hasMemo = Object.prototype.hasOwnProperty.call(body || {}, 'admin_memo');
    const adminMemo = hasMemo ? cleanText(body.admin_memo, 2000) : null;

    const updates = [];
    const params = [];

    if (status !== null) {
      updates.push('status = ?');
      params.push(status);
    }
    if (hasMemo) {
      updates.push('admin_memo = ?');
      params.push(adminMemo);
    }
    if (!updates.length) {
      return jsonError('수정할 항목(status 또는 admin_memo)이 없습니다.', 400);
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);

    const result = await db
      .prepare(`UPDATE k_alliance_applications SET ${updates.join(', ')} WHERE id = ?`)
      .bind(...params)
      .run();

    if (!result?.meta?.changes) {
      return jsonError('해당 신청 내역을 찾을 수 없습니다.', 404);
    }

    const updated = await db
      .prepare('SELECT * FROM k_alliance_applications WHERE id = ?')
      .bind(id)
      .first();

    return jsonSuccess({
      application: normalizeRow(updated),
      message: '신청 정보가 업데이트되었습니다.'
    });
  } catch (error) {
    return jsonError(errorMessage(error, '신청 정보 업데이트 중 오류가 발생했습니다.'), 500);
  }
}

// Admin: delete application
export async function onRequestDelete(context) {
  try {
    const auth = await requireAdminAuth(context);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const db = context.env?.DB;
    if (!db) return missingBinding('DB', 'D1 데이터베이스');

    const url = new URL(context.request.url);
    let id = Number(url.searchParams.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      try {
        const body = await context.request.json();
        id = Number(body?.id);
      } catch {
        // ignore parse error and fail below
      }
    }

    if (!Number.isInteger(id) || id <= 0) {
      return jsonError('유효한 신청 ID가 필요합니다.', 400);
    }

    const result = await db
      .prepare('DELETE FROM k_alliance_applications WHERE id = ?')
      .bind(id)
      .run();

    if (!result?.meta?.changes) {
      return jsonError('해당 신청 내역을 찾을 수 없습니다.', 404);
    }

    return jsonSuccess({ id, message: '신청 내역이 삭제되었습니다.' });
  } catch (error) {
    return jsonError(errorMessage(error, '신청 내역 삭제 중 오류가 발생했습니다.'), 500);
  }
}
