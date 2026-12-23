/**
 * File: backend/lambda/school_manage_notification/index.mjs
 * Lambda: school_manage_notification
 * Runtime: Node.js 22.x — ES Modules
 *
 * Description:
 *   Handles all Notification API endpoints:
 *   - POST /notifications/device-token  (REGISTER_DEVICE_TOKEN)
 *   - GET  /notifications               (GET_NOTIFICATIONS)
 *   - POST /notifications/read          (MARK_READ)
 *   - POST /notifications/read-all      (MARK_ALL_READ)
 *   - POST /notifications/send          (SEND_NOTIFICATION)
 *
 * Rules:
 *   - Multi-tenant isolation: org_id is strictly required.
 *   - Users can only access notifications belonging to their org_id and user_id.
 *   - Store notification first, then send push notification.
 *   - Invalid / expired device tokens are handled and marked in DB.
 */

import { dbExecute, dbQueryRaw } from './db.mjs';
import { validateOrg, extractOrgId, CORS_HEADERS } from './orgValidator.mjs';
import {
    storeNotification,
    sendPushNotification
} from './notificationService.mjs';

function respond(statusCode, success, message, data = null, error = null) {
    return {
        statusCode,
        headers: CORS_HEADERS,
        body: JSON.stringify({
            success,
            message,
            timestamp: new Date().toISOString(),
            ...(data !== null && { data }),
            ...(error !== null && { error })
        })
    };
}

const MANAGE_NOTIF_SQL = 'CALL school.sp_manage_notification($1::VARCHAR, $2::BIGINT, $3::JSONB, $4::BIGINT, NULL);';

async function validateOrgUserAccess(dbQueryRaw, orgId, userId, userType = '') {
    if (!orgId || orgId <= 0 || !userId || userId <= 0) {
        return false;
    }

    const cleanRole = String(userType || '').trim().toUpperCase();
    if (cleanRole === 'PARENT') {
        const rows = await dbQueryRaw(
            `SELECT 1
             FROM school.mobile_user_credentials
             WHERE id = $1::BIGINT
               AND org_id = $2::BIGINT
               AND UPPER(user_type) = 'PARENT'
               AND UPPER(status) = 'ACTIVE'
             LIMIT 1;`,
            [userId, orgId]
        );
        return Array.isArray(rows) && rows.length > 0;
    }

    if (cleanRole === 'TEACHER') {
        const rows = await dbQueryRaw(
            `SELECT 1
             WHERE EXISTS (
                 SELECT 1
                 FROM school.teacher_details
                 WHERE teacher_id = $1::BIGINT
                   AND org_id = $2::BIGINT
                   AND COALESCE(is_deleted, FALSE) = FALSE
             )
             OR EXISTS (
                 SELECT 1
                 FROM school.mobile_user_credentials
                 WHERE teacher_id = $1::BIGINT
                   AND org_id = $2::BIGINT
                   AND UPPER(user_type) = 'TEACHER'
                   AND UPPER(status) = 'ACTIVE'
             );`,
            [userId, orgId]
        );
        return Array.isArray(rows) && rows.length > 0;
    }

    const rows = await dbQueryRaw(
        `SELECT 1
         WHERE EXISTS (
             SELECT 1
             FROM school.teacher_details
             WHERE teacher_id = $1::BIGINT
               AND org_id = $2::BIGINT
               AND COALESCE(is_deleted, FALSE) = FALSE
         )
         OR EXISTS (
             SELECT 1
             FROM school.mobile_user_credentials
             WHERE org_id = $2::BIGINT
               AND UPPER(status) = 'ACTIVE'
               AND (
                   (UPPER(user_type) = 'PARENT' AND id = $1::BIGINT)
                   OR (UPPER(user_type) = 'TEACHER' AND teacher_id = $1::BIGINT)
               )
         );`,
        [userId, orgId]
    );
    return Array.isArray(rows) && rows.length > 0;
}

export const handler = async (event) => {
    const method = (
        event.httpMethod ||
        event.requestContext?.http?.method ||
        'GET'
    ).toUpperCase();

    // CORS Preflight
    if (method === 'OPTIONS') {
        return respond(200, true, 'CORS preflight approved.');
    }

    let body = {};
    if (event.body) {
        try {
            body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
        } catch {
            return respond(400, false, 'Invalid JSON in request body.');
        }
    }

    const headers = event.headers || {};
    const queryParams = event.queryStringParameters || {};
    const rawPath = (event.path || event.requestContext?.http?.path || event.rawPath || '').toLowerCase();

    // Multi-tenant Org validation
    const orgId = extractOrgId(event, body);
    const orgValidation = await validateOrg(dbQueryRaw, orgId);
    if (!orgValidation.valid) {
        return orgValidation.response;
    }

    body.org_id = orgId;

    // Extract User Context (from queryParams, body, or claims; headers remain org_id only)
    const userId = Number(
        queryParams.user_id ||
        queryParams.userId ||
        body.user_id ||
        body.userId ||
        headers['user_id'] ||
        headers['x-user-id'] ||
        headers['X-User-Id'] ||
        event.requestContext?.authorizer?.claims?.['custom:user_id'] ||
        0
    );

    // Resolve Action from URL path or body/queryParams
    let action = (body.action || queryParams.action || '').toUpperCase();

    if (!action) {
        if (rawPath.endsWith('/device-token') || rawPath.endsWith('/token')) {
            action = 'REGISTER_DEVICE_TOKEN';
        } else if (rawPath.endsWith('/read-all')) {
            action = 'MARK_ALL_READ';
        } else if (rawPath.endsWith('/read')) {
            action = 'MARK_READ';
        } else if (rawPath.endsWith('/send')) {
            action = 'SEND_NOTIFICATION';
        } else if (method === 'GET' && (rawPath.includes('/notification') || rawPath.endsWith('/notifications'))) {
            action = 'GET_NOTIFICATIONS';
        }
    }

    if (!action) {
        action = method === 'GET' ? 'GET_NOTIFICATIONS' : 'GET_NOTIFICATIONS';
    }

    // Security & User Scoping Check
    const requestUserType = String(
        headers['x-user-type'] ||
        headers['X-User-Type'] ||
        headers['user_type'] ||
        queryParams.user_type ||
        body.role_type ||
        body.user_type ||
        ''
    ).trim().toUpperCase();

    if (action !== 'SEND_NOTIFICATION' && (!userId || userId <= 0)) {
        return respond(400, false, 'user_id is required in header, query parameters, or body.');
    }

    try {
        if (action !== 'SEND_NOTIFICATION') {
            const hasUserAccess = await validateOrgUserAccess(dbQueryRaw, orgId, userId, requestUserType);
            if (!hasUserAccess) {
                return respond(403, false, 'Unauthorized user access for this organization.');
            }
        }

        // ── 1. REGISTER / UPDATE DEVICE TOKEN ─────────────────────────────────
        if (action === 'REGISTER_DEVICE_TOKEN') {
            const fcmToken = String(body.fcm_token || body.token || queryParams.fcm_token || '').trim();
            if (!fcmToken || fcmToken.includes('[dev_') || fcmToken.includes('dev_android_') || fcmToken.startsWith('sim_token_')) {
                return respond(400, false, 'A valid real push token is required.');
            }

            // Expire any legacy dev_android_ / mock tokens previously stored for this user
            await dbExecute(
                `UPDATE school.device_tokens
                 SET token_status = 'EXPIRED',
                     updated_on = CURRENT_TIMESTAMP
                 WHERE org_id = $1::BIGINT
                   AND user_id = $2::BIGINT
                   AND token_status = 'ACTIVE'
                   AND (
                       fcm_token LIKE '%[dev\\_%' ESCAPE '\\'
                       OR fcm_token LIKE '%dev\\_android\\_%' ESCAPE '\\'
                       OR fcm_token LIKE 'sim_token\\_%' ESCAPE '\\'
                   );`,
                [orgId, userId],
                orgId
            );

            const roleType = body.role_type || body.user_type || requestUserType || 'PARENT';
            const payload = {
                user_id: userId,
                role_type: roleType,
                fcm_token: fcmToken,
                device_type: body.device_type || 'ANDROID',
                device_model: body.device_model || '',
                app_version: body.app_version || ''
            };

            const result = await dbExecute(MANAGE_NOTIF_SQL, [action, orgId, JSON.stringify(payload), userId], orgId);
            const isSuccess = result?.success !== false;
            return respond(isSuccess ? 200 : 400, isSuccess, result?.message || 'Token registered successfully.', result?.data || null);
        }

        // ── 2. GET NOTIFICATIONS ──────────────────────────────────────────────
        if (action === 'GET_NOTIFICATIONS') {
            const sinceTimestamp = queryParams.since_timestamp || queryParams.since || body.since_timestamp || null;
            const parsedLimit = Number(queryParams.limit || body.limit || 20);
            const limit = Math.min(
                Math.max(Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.floor(parsedLimit) : 20, 1),
                20
            );
            const parsedPage = Number(queryParams.page || body.page || 0);
            const rawOffset =
                queryParams.offset !== undefined
                    ? Number(queryParams.offset)
                    : body.offset !== undefined
                    ? Number(body.offset)
                    : parsedPage > 0
                    ? (Math.floor(parsedPage) - 1) * limit
                    : 0;
            const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

            const scopedRole = requestUserType === 'TEACHER' || requestUserType === 'PARENT' ? requestUserType : null;

            // Fetch total & unread count for this user in tenant
            const countParams = [orgId, userId];
            let countWhere = `WHERE org_id = $1::BIGINT AND user_id = $2::BIGINT`;
            if (scopedRole) {
                countParams.push(scopedRole);
                countWhere += ` AND (role_type IS NULL OR UPPER(role_type) IN ($${countParams.length}::VARCHAR, 'GENERAL'))`;
            }

            const countRes = await dbQueryRaw(
                `SELECT
                    COUNT(*)::INT AS total_count,
                    COUNT(*) FILTER (WHERE is_read = FALSE)::INT AS unread_count
                 FROM school.notification_master
                 ${countWhere};`,
                countParams
            );
            const totalCount = Number(countRes?.[0]?.total_count || 0);
            const unreadCount = Number(countRes?.[0]?.unread_count || 0);

            // Fetch paginated notifications (max 20 per API call)
            const params = [orgId, userId];
            let query = `
                SELECT
                    notification_id,
                    org_id,
                    user_id,
                    role_type,
                    title,
                    message,
                    notification_type,
                    reference_id,
                    is_read,
                    created_on,
                    created_by,
                    metadata
                FROM school.notification_master
                WHERE org_id = $1::BIGINT
                  AND user_id = $2::BIGINT
            `;

            if (scopedRole) {
                params.push(scopedRole);
                query += ` AND (role_type IS NULL OR UPPER(role_type) IN ($${params.length}::VARCHAR, 'GENERAL'))`;
            }

            if (sinceTimestamp) {
                params.push(sinceTimestamp);
                query += ` AND created_on > $${params.length}::TIMESTAMPTZ`;
            }

            params.push(limit, offset);
            query += ` ORDER BY created_on DESC, notification_id DESC LIMIT $${params.length - 1} OFFSET $${params.length};`;

            const rows = await dbQueryRaw(query, params);
            const fetchedRows = rows || [];

            return respond(200, true, 'Notifications retrieved successfully.', {
                notifications: fetchedRows,
                unread_count: unreadCount,
                total_count: totalCount,
                total_fetched: fetchedRows.length,
                limit,
                offset,
                has_more: offset + fetchedRows.length < totalCount,
                latest_timestamp: fetchedRows[0]?.created_on || null
            });
        }

        // ── 3. MARK SINGLE NOTIFICATION AS READ ───────────────────────────────
        if (action === 'MARK_READ') {
            const notificationId = Number(body.notification_id || queryParams.notification_id || event.pathParameters?.id);
            if (!notificationId) {
                return respond(400, false, 'notification_id is required.');
            }

            const scopedRole = requestUserType === 'TEACHER' || requestUserType === 'PARENT' ? requestUserType : null;
            const markParams = [orgId, userId, notificationId];
            let markSql = `UPDATE school.notification_master
                 SET is_read = TRUE
                 WHERE org_id = $1::BIGINT
                   AND user_id = $2::BIGINT
                   AND notification_id = $3::BIGINT`;
            if (scopedRole) {
                markParams.push(scopedRole);
                markSql += ` AND (role_type IS NULL OR UPPER(role_type) IN ($${markParams.length}::VARCHAR, 'GENERAL'))`;
            }
            markSql += ';';

            await dbExecute(markSql, markParams, orgId);

            return respond(200, true, 'Notification marked as read.', { notification_id: notificationId });
        }

        // ── 4. MARK ALL NOTIFICATIONS AS READ ─────────────────────────────────
        if (action === 'MARK_ALL_READ') {
            const scopedRole = requestUserType === 'TEACHER' || requestUserType === 'PARENT' ? requestUserType : null;
            const markAllParams = [orgId, userId];
            let markAllSql = `UPDATE school.notification_master
                 SET is_read = TRUE
                 WHERE org_id = $1::BIGINT
                   AND user_id = $2::BIGINT
                   AND is_read = FALSE`;
            if (scopedRole) {
                markAllParams.push(scopedRole);
                markAllSql += ` AND (role_type IS NULL OR UPPER(role_type) IN ($${markAllParams.length}::VARCHAR, 'GENERAL'))`;
            }
            markAllSql += ';';

            await dbExecute(markAllSql, markAllParams, orgId);

            return respond(200, true, 'All notifications marked as read.');
        }

        // ── 5. SEND NOTIFICATION (INTERNAL SERVICE / ADMIN DISPATCH) ───────────
        if (action === 'SEND_NOTIFICATION') {
            const targetUserId = Number(body.user_id || body.target_user_id);
            const title = String(body.title || '').trim();
            const message = String(body.message || '').trim();
            const notifType = String(body.notification_type || 'GENERAL').toUpperCase();
            const roleType = String(body.role_type || 'GENERAL').toUpperCase();
            const refId = body.reference_id ? String(body.reference_id) : null;
            const metadata = body.metadata || {};

            if (!targetUserId || !title || !message) {
                return respond(400, false, 'user_id, title, and message are required.');
            }

            // 1. Store notification in database first
            const stored = await storeNotification(
                {
                    org_id: orgId,
                    user_id: targetUserId,
                    role_type: roleType,
                    title,
                    message,
                    notification_type: notifType,
                    reference_id: refId,
                    created_by: userId,
                    metadata
                },
                dbExecute
            );

            // 2. Dispatch push notification to recipient's devices
            const pushResult = await sendPushNotification(
                {
                    org_id: orgId,
                    user_id: targetUserId,
                    role_type: roleType,
                    title,
                    message,
                    notification_type: notifType,
                    reference_id: refId,
                    data: metadata
                },
                dbExecute,
                dbQueryRaw
            );

            return respond(200, true, 'Notification stored and push dispatched.', {
                notification: stored,
                push: pushResult
            });
        }

        return respond(400, false, `Unsupported action: ${action}`);

    } catch (err) {
        console.error('[school_manage_notification] Error:', err);
        return respond(500, false, 'Internal server error processing notification request.', null, { details: err.message });
    }
};
