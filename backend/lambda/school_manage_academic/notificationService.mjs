/**
 * File: backend/common/notificationService.mjs
 * Description: Common multi-tenant Notification and FCM Push Notification Service.
 *
 * Responsibilities:
 * - Store notifications into school.notification_master table.
 * - Manage and fetch FCM device tokens from school.device_tokens.
 * - Send push notifications via FCM / Expo push service.
 * - Invalidate expired / invalid device tokens automatically.
 * - Automate three core notification scenarios:
 *   1. Student Absent Notification -> All linked parents.
 *   2. Teacher Leave Approved/Rejected -> Teacher.
 *   3. Marks Entry/Publishing -> Respective parents with marks summary.
 *
 * Multi-Tenancy:
 * - org_id is strictly required on every database query and notification record.
 */

import https from 'https';
import crypto from 'crypto';

let cachedFcmAuth = { accessToken: null, expiresAt: 0, clientEmail: null };

/**
 * Low-level HTTPS POST helper with timeout for push/OAuth endpoints.
 */
function sendHttpPost(urlStr, body, headers = {}) {
    return new Promise((resolve) => {
        try {
            const url = new URL(urlStr);
            const payloadStr = typeof body === 'string' ? body : JSON.stringify(body);
            const req = https.request(
                {
                    hostname: url.hostname,
                    port: url.port || 443,
                    path: url.pathname + url.search,
                    method: 'POST',
                    headers: {
                        'Content-Length': Buffer.byteLength(payloadStr),
                        Accept: 'application/json',
                        ...headers
                    },
                    timeout: 8000
                },
                (res) => {
                    let responseBody = '';
                    res.on('data', (chunk) => {
                        responseBody += chunk;
                    });
                    res.on('end', () => {
                        try {
                            const parsed = JSON.parse(responseBody);
                            resolve({ status: res.statusCode, data: parsed });
                        } catch {
                            resolve({ status: res.statusCode, raw: responseBody });
                        }
                    });
                }
            );

            req.on('error', (err) => {
                console.warn('[NotificationService] Push delivery network warning:', err.message);
                resolve({ status: 500, error: err.message });
            });

            req.on('timeout', () => {
                req.destroy();
                console.warn('[NotificationService] Push delivery timed out after 8000ms');
                resolve({ status: 504, error: 'Push timeout' });
            });

            req.write(payloadStr);
            req.end();
        } catch (err) {
            console.warn('[NotificationService] Push delivery exception:', err.message);
            resolve({ status: 500, error: err.message });
        }
    });
}

/**
 * Standard JSON HTTP POST helper for external push dispatch (Expo / FCM).
 */
function sendJsonPost(urlStr, payload, extraHeaders = {}) {
    return sendHttpPost(urlStr, payload, {
        'Content-Type': 'application/json',
        ...extraHeaders
    });
}

function parseFirebaseServiceAccount() {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FCM_SERVICE_ACCOUNT_JSON;
    if (rawJson) {
        try {
            const decoded = rawJson.trim().startsWith('{')
                ? rawJson
                : Buffer.from(rawJson, 'base64').toString('utf8');
            const parsed = JSON.parse(decoded);
            if (parsed?.project_id && parsed?.client_email && parsed?.private_key) {
                return {
                    ...parsed,
                    private_key: String(parsed.private_key).replace(/\\n/g, '\n')
                };
            }
        } catch (err) {
            console.warn('[NotificationService] Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err.message);
        }
    }

    if (process.env.FCM_PROJECT_ID && process.env.FCM_CLIENT_EMAIL && process.env.FCM_PRIVATE_KEY) {
        return {
            project_id: process.env.FCM_PROJECT_ID,
            client_email: process.env.FCM_CLIENT_EMAIL,
            private_key: String(process.env.FCM_PRIVATE_KEY).replace(/\\n/g, '\n')
        };
    }

    return null;
}

function toBase64Url(input) {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

async function getFirebaseAccessToken(serviceAccount) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (
        cachedFcmAuth.accessToken &&
        cachedFcmAuth.clientEmail === serviceAccount.client_email &&
        cachedFcmAuth.expiresAt - 60 > nowSec
    ) {
        return cachedFcmAuth.accessToken;
    }

    const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = toBase64Url(
        JSON.stringify({
            iss: serviceAccount.client_email,
            scope: 'https://www.googleapis.com/auth/firebase.messaging',
            aud: 'https://oauth2.googleapis.com/token',
            iat: nowSec,
            exp: nowSec + 3600
        })
    );
    const unsignedJwt = `${header}.${claims}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsignedJwt);
    const signature = toBase64Url(signer.sign(serviceAccount.private_key));
    const assertion = `${unsignedJwt}.${signature}`;

    const formBody = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion
    }).toString();

    const tokenResp = await sendHttpPost('https://oauth2.googleapis.com/token', formBody, {
        'Content-Type': 'application/x-www-form-urlencoded'
    });

    if (tokenResp?.data?.access_token) {
        cachedFcmAuth = {
            accessToken: tokenResp.data.access_token,
            expiresAt: nowSec + Number(tokenResp.data.expires_in || 3600),
            clientEmail: serviceAccount.client_email
        };
        return cachedFcmAuth.accessToken;
    }

    console.error('[NotificationService] Failed to exchange Firebase OAuth token:', JSON.stringify(tokenResp));
    return null;
}

async function sendDirectFcmNotifications({ fcmTokens, title, message, pushData, invalidTokens, org_id, user_id }) {
    if (!fcmTokens || fcmTokens.length === 0) return 0;

    const serviceAccount = parseFirebaseServiceAccount();
    if (serviceAccount) {
        const accessToken = await getFirebaseAccessToken(serviceAccount);
        if (!accessToken) return 0;

        const fcmEndpoint = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;
        const stringData = Object.fromEntries(
            Object.entries(pushData || {}).map(([k, v]) => [k, v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v)])
        );

        let sentCount = 0;
        for (const token of fcmTokens) {
            const payload = {
                message: {
                    token,
                    notification: { title, body: message },
                    data: stringData,
                    android: {
                        priority: 'HIGH',
                        notification: {
                            channel_id: 'default',
                            sound: 'default'
                        }
                    }
                }
            };
            const resp = await sendJsonPost(fcmEndpoint, payload, {
                Authorization: `Bearer ${accessToken}`
            });
            if (resp.status >= 200 && resp.status < 300 && resp.data?.name) {
                sentCount += 1;
            } else {
                const fcmErrCode = resp?.data?.error?.details?.[0]?.errorCode || resp?.data?.error?.status || '';
                console.error(`[sendPushNotification] FCM v1 error for org ${org_id}, user ${user_id}:`, JSON.stringify(resp));
                if (resp.status === 404 || fcmErrCode === 'UNREGISTERED' || fcmErrCode === 'INVALID_ARGUMENT') {
                    invalidTokens.push(token);
                }
            }
        }
        return sentCount;
    }

    const legacyServerKey = process.env.FCM_SERVER_KEY;
    if (legacyServerKey) {
        const payload = {
            registration_ids: fcmTokens,
            priority: 'high',
            notification: {
                title,
                body: message,
                sound: 'default',
                android_channel_id: 'default'
            },
            data: pushData
        };
        const resp = await sendJsonPost('https://fcm.googleapis.com/fcm/send', payload, {
            Authorization: `key=${legacyServerKey}`
        });
        console.log('[sendPushNotification] Legacy FCM response:', JSON.stringify(resp));
        let sentCount = 0;
        if (Array.isArray(resp?.data?.results)) {
            resp.data.results.forEach((result, idx) => {
                if (result.message_id) {
                    sentCount += 1;
                } else if (result.error === 'NotRegistered' || result.error === 'InvalidRegistration') {
                    invalidTokens.push(fcmTokens[idx]);
                }
            });
        }
        return sentCount;
    }

    console.warn(
        `[sendPushNotification] ${fcmTokens.length} native FCM token(s) present for org ${org_id}, user ${user_id}, ` +
            'but FIREBASE_SERVICE_ACCOUNT_JSON / FCM_SERVER_KEY is not configured in Lambda environment; leaving native tokens active.'
    );
    return 0;
}

/**
 * Stores a notification into school.notification_master table.
 */
export async function storeNotification(
    {
        org_id,
        user_id,
        role_type,
        title,
        message,
        notification_type,
        reference_id = null,
        created_by = 0,
        metadata = {}
    },
    dbExecute
) {
    if (!org_id || !user_id || !title || !message) {
        console.warn('[storeNotification] Missing mandatory fields:', { org_id, user_id, title });
        return null;
    }

    const query = `
        INSERT INTO school.notification_master (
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
        ) VALUES (
            $1::BIGINT,
            $2::BIGINT,
            $3::VARCHAR,
            $4::VARCHAR,
            $5::TEXT,
            $6::VARCHAR,
            $7::VARCHAR,
            FALSE,
            CURRENT_TIMESTAMP,
            $8::BIGINT,
            $9::JSONB
        )
        RETURNING notification_id, created_on;
    `;

    const values = [
        Number(org_id),
        Number(user_id),
        String(role_type || 'GENERAL').toUpperCase(),
        String(title).trim(),
        String(message).trim(),
        String(notification_type || 'GENERAL').toUpperCase(),
        reference_id ? String(reference_id) : null,
        Number(created_by || 0),
        JSON.stringify(metadata || {})
    ];

    try {
        const rows = await dbExecute(query, values, org_id);
        const record = Array.isArray(rows) ? rows[0] : rows;
        return record;
    } catch (err) {
        console.error('[storeNotification] Failed to insert notification:', err.message);
        return null;
    }
}

/**
 * Retrieves active device tokens for a user within an organization.
 */
export async function getActiveDeviceTokens(org_id, user_id, dbQueryRaw) {
    if (!org_id || !user_id) return [];

    const query = `
        SELECT device_token_id, fcm_token, device_type
        FROM school.device_tokens
        WHERE org_id = $1::BIGINT
          AND user_id = $2::BIGINT
          AND token_status = 'ACTIVE';
    `;

    try {
        const rows = await dbQueryRaw(query, [Number(org_id), Number(user_id)]);
        return rows || [];
    } catch (err) {
        console.error('[getActiveDeviceTokens] Error querying device tokens:', err.message);
        return [];
    }
}

/**
 * Updates token status (e.g. INVALID, EXPIRED) when push gateway reports dead token.
 */
export async function markTokensStatus(org_id, invalidTokens, status, dbExecute) {
    if (!org_id || !Array.isArray(invalidTokens) || invalidTokens.length === 0) return;

    const query = `
        UPDATE school.device_tokens
        SET token_status = $1::VARCHAR,
            updated_on = CURRENT_TIMESTAMP
        WHERE org_id = $2::BIGINT
          AND fcm_token = ANY($3::TEXT[]);
    `;

    try {
        await dbExecute(query, [status, Number(org_id), invalidTokens], org_id);
    } catch (err) {
        console.warn('[markTokensStatus] Error updating token status:', err.message);
    }
}

/**
 * Dispatches Push Notification to devices.
 * Supports both Expo push tokens and FCM native tokens.
 */
export async function sendPushNotification(
    {
        org_id,
        user_id,
        role_type,
        tokens = [],
        title,
        message,
        notification_type,
        reference_id = null,
        data = {}
    },
    dbExecute,
    dbQueryRaw
) {
    let targetTokens = [...tokens];

    // If tokens not supplied directly, fetch from database
    if (targetTokens.length === 0 && user_id && dbQueryRaw) {
        const fetched = await getActiveDeviceTokens(org_id, user_id, dbQueryRaw);
        targetTokens = fetched.map((item) => item.fcm_token).filter(Boolean);
    }

    if (targetTokens.length === 0) {
        return { success: true, count: 0, message: 'No active device tokens found for user.' };
    }

    const uniqueTokens = Array.from(new Set(targetTokens.map((t) => String(t).trim()).filter(Boolean)));
    const devPlaceholderTokens = uniqueTokens.filter((t) => t.includes('[dev_'));
    const validTokens = uniqueTokens.filter((t) => !t.includes('[dev_'));

    const expoTokens = validTokens.filter((t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['));
    const fcmTokens = validTokens.filter((t) => !t.startsWith('ExponentPushToken[') && !t.startsWith('ExpoPushToken['));

    const pushData = {
        title,
        body: message,
        notification_type,
        reference_id,
        org_id: String(org_id),
        ...data
    };

    const invalidTokens = [...devPlaceholderTokens];
    let sentCount = 0;

    // 1. Send via Expo Push Service if any Expo tokens exist
    if (expoTokens.length > 0) {
        const expoMessages = expoTokens.map((token) => ({
            to: token,
            sound: 'default',
            title,
            body: message,
            data: pushData,
            priority: 'high',
            channelId: 'default',
            _displayInForeground: true
        }));

        console.log(`[sendPushNotification] Dispatching ${expoMessages.length} push messages to Expo for org ${org_id}, user ${user_id}`);
        const expoResponse = await sendJsonPost('https://exp.host/--/api/v2/push/send', expoMessages);
        console.log(`[sendPushNotification] Expo push response:`, JSON.stringify(expoResponse));
        if (expoResponse?.data?.data && Array.isArray(expoResponse.data.data)) {
            expoResponse.data.data.forEach((ticket, idx) => {
                if (ticket.status === 'ok') {
                    sentCount += 1;
                } else if (ticket.status === 'error') {
                    console.error(`[sendPushNotification] Expo ticket error for org ${org_id}, user ${user_id}:`, JSON.stringify(ticket));
                    if (ticket.details?.error === 'DeviceNotRegistered' || ticket.message?.includes('not registered')) {
                        invalidTokens.push(expoTokens[idx]);
                    }
                }
            });
        }
    }

    // 2. Send native FCM tokens directly via Firebase Cloud Messaging HTTP v1 (never wrap as ExponentPushToken)
    if (fcmTokens.length > 0) {
        sentCount += await sendDirectFcmNotifications({
            fcmTokens,
            title,
            message,
            pushData,
            invalidTokens,
            org_id,
            user_id
        });
    }

    // Handle invalid/expired tokens by deactivating them in database
    if (invalidTokens.length > 0 && dbExecute) {
        await markTokensStatus(org_id, invalidTokens, 'EXPIRED', dbExecute);
    }

    return {
        success: true,
        sent: sentCount,
        invalidCount: invalidTokens.length
    };
}

// =============================================================================
// SCENARIO 1: STUDENT ABSENT NOTIFICATION
// Identifies all parents associated with the absent student and dispatches alerts.
// =============================================================================
export async function notifyStudentAbsent(
    { org_id, student_id, attendance_date, session = 'Daily', teacher_id = null },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id || !student_id) return { success: false, message: 'Missing org_id or student_id' };

    try {
        // 1. Fetch student info
        const studentRows = await dbQueryRaw(
            `SELECT
                sm.student_id,
                sm.student_code,
                sm.registration_no,
                sm.class_id,
                sm.section_id,
                COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                    sm.student_code
                ) AS student_name,
                COALESCE(cm.class_name, 'Class ' || sm.class_id) AS class_name,
                COALESCE(cs.section_name, sm.section_id, '') AS section_name
            FROM school.student_master sm
            LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
            LEFT JOIN school.class_master cm
              ON cm.org_id = sm.org_id
             AND cm.is_deleted = FALSE
             AND (cm.class_id::TEXT = sm.class_id::TEXT OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT)))
            LEFT JOIN school.class_section cs
              ON cs.org_id = sm.org_id
             AND cs.is_deleted = FALSE
             AND (cs.class_section_id::TEXT = sm.section_id::TEXT OR LOWER(TRIM(cs.section_name)) = LOWER(TRIM(sm.section_id::TEXT)))
            WHERE sm.student_id = $1::BIGINT
              AND sm.org_id = $2::BIGINT
              AND sm.is_deleted = FALSE
            LIMIT 1;`,
            [Number(student_id), Number(org_id)]
        );

        const rawStudent = studentRows?.[0];
        const fallbackClass = rawStudent?.class_id
            ? (/^\d+$/.test(String(rawStudent.class_id).trim()) ? `Class ${rawStudent.class_id}` : String(rawStudent.class_id))
            : 'Class';
        const student = rawStudent
            ? {
                  ...rawStudent,
                  class_name: rawStudent.class_name && !String(rawStudent.class_name).startsWith('Class Class ')
                      ? rawStudent.class_name
                      : fallbackClass
              }
            : {
                  student_id,
                  student_name: `Student #${student_id}`,
                  class_name: 'Class',
                  section_name: ''
              };

        // 2. Identify ALL linked parents for this student within the organization
        const parentIds = await findParentUserIdsForStudent(org_id, student_id, dbQueryRaw);

        if (!parentIds || parentIds.length === 0) {
            console.log(`[notifyStudentAbsent] No registered parent accounts found for student ${student_id} in org ${org_id}`);
            return { success: true, notifiedCount: 0 };
        }

        const dateStr = attendance_date ? String(attendance_date).substring(0, 10) : new Date().toISOString().substring(0, 10);
        const sessionLabel = session && session !== 'BOTH' ? `${session} session` : 'all sessions';
        const title = `Attendance Alert: ${student.student_name} Absent`;
        const message = `Dear Parent, ${student.student_name} (${student.class_name} ${student.section_name}) was marked Absent on ${dateStr} for ${sessionLabel}.`;

        let notifiedCount = 0;

        for (const parentUserId of parentIds) {
            if (!parentUserId || isNaN(parentUserId) || parentUserId <= 0) continue;

            // Guard against concurrent/duplicate notifications within a short window for the same date & session
            const recentDup = await dbQueryRaw(
                `SELECT 1
                 FROM school.notification_master
                 WHERE org_id = $1::BIGINT
                   AND user_id = $2::BIGINT
                   AND notification_type = 'STUDENT_ABSENT'
                   AND reference_id = $3::VARCHAR
                   AND COALESCE(metadata->>'attendance_date', '') = $4::TEXT
                   AND COALESCE(metadata->>'session', '') = $5::TEXT
                   AND created_on >= (CURRENT_TIMESTAMP - INTERVAL '2 minutes')
                 LIMIT 1;`,
                [Number(org_id), parentUserId, String(student_id), dateStr, String(session || 'Daily')]
            );
            if (recentDup && recentDup.length > 0) {
                continue;
            }

            console.log(`[notifyStudentAbsent] Storing notification and sending push to parent ${parentUserId} for absent student ${student_id} in org ${org_id}`);

            // Store notification in table first
            await storeNotification(
                {
                    org_id,
                    user_id: parentUserId,
                    role_type: 'PARENT',
                    title,
                    message,
                    notification_type: 'STUDENT_ABSENT',
                    reference_id: String(student_id),
                    created_by: teacher_id || 0,
                    metadata: {
                        student_id: Number(student_id),
                        student_name: student.student_name,
                        class_name: student.class_name,
                        section_name: student.section_name,
                        attendance_date: dateStr,
                        session,
                        screen: 'ParentAttendance',
                        type: 'attendance'
                    }
                },
                dbExecute
            );

            // Send push notification to all linked parent devices
            await sendPushNotification(
                {
                    org_id,
                    user_id: parentUserId,
                    role_type: 'PARENT',
                    title,
                    message,
                    notification_type: 'STUDENT_ABSENT',
                    reference_id: String(student_id),
                    data: {
                        student_id: String(student_id),
                        attendance_date: dateStr,
                        screen: 'ParentAttendance',
                        notification_type: 'STUDENT_ABSENT'
                    }
                },
                dbExecute,
                dbQueryRaw
            );

            notifiedCount++;
        }

        return { success: true, notifiedCount };
    } catch (err) {
        console.error('[notifyStudentAbsent] Exception:', err);
        return { success: false, error: err.message };
    }
}

// =============================================================================
// SCENARIO 2: TEACHER LEAVE APPROVE / REJECT NOTIFICATION
// =============================================================================
export async function notifyTeacherLeaveStatus(
    { org_id, leave_id, teacher_id = null, status, admin_remark = null, updated_by = 0 },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id || !leave_id) return { success: false, message: 'Missing org_id or leave_id' };

    try {
        // 1. Fetch leave record if teacher_id not provided
        let targetTeacherId = teacher_id;
        let leaveType = 'Leave';
        let fromDate = '';
        let toDate = '';

        const leaveRows = await dbQueryRaw(
            `SELECT teacher_id, leave_type, from_date, to_date
             FROM school.teacher_leave
             WHERE leave_id = $1::BIGINT AND org_id = $2::BIGINT LIMIT 1;`,
            [Number(leave_id), Number(org_id)]
        );

        if (leaveRows && leaveRows.length > 0) {
            targetTeacherId = targetTeacherId || leaveRows[0].teacher_id;
            leaveType = leaveRows[0].leave_type || 'Leave';
            fromDate = leaveRows[0].from_date ? String(leaveRows[0].from_date).substring(0, 10) : '';
            toDate = leaveRows[0].to_date ? String(leaveRows[0].to_date).substring(0, 10) : '';
        }

        if (!targetTeacherId) {
            console.warn(`[notifyTeacherLeaveStatus] Unable to locate teacher_id for leave_id ${leave_id}`);
            return { success: false, message: 'Teacher ID not found' };
        }

        const isApproved = String(status).toUpperCase().includes('APPROV');
        const notifType = isApproved ? 'TEACHER_LEAVE_APPROVED' : 'TEACHER_LEAVE_REJECTED';
        const title = isApproved ? 'Teacher Leave Approved' : 'Teacher Leave Rejected';
        const dateRangeStr = fromDate && toDate ? ` (${fromDate} to ${toDate})` : '';

        let message = '';
        if (isApproved) {
            message = `Your ${leaveType} application${dateRangeStr} has been approved by the administration.`;
        } else {
            const remarkText = admin_remark ? ` Reason: ${admin_remark}` : '';
            message = `Your ${leaveType} application${dateRangeStr} was not approved.${remarkText}`;
        }

        // Store notification
        await storeNotification(
            {
                org_id,
                user_id: targetTeacherId,
                role_type: 'TEACHER',
                title,
                message,
                notification_type: notifType,
                reference_id: String(leave_id),
                created_by: updated_by || 0,
                metadata: {
                    leave_id: Number(leave_id),
                    leave_type: leaveType,
                    from_date: fromDate,
                    to_date: toDate,
                    status: isApproved ? 'APPROVED' : 'REJECTED',
                    screen: 'TeacherLeave'
                }
            },
            dbExecute
        );

        // Send push notification to teacher's active devices
        await sendPushNotification(
            {
                org_id,
                user_id: targetTeacherId,
                role_type: 'TEACHER',
                title,
                message,
                notification_type: notifType,
                reference_id: String(leave_id),
                data: {
                    leave_id: String(leave_id),
                    screen: 'TeacherLeave'
                }
            },
            dbExecute,
            dbQueryRaw
        );

        return { success: true };
    } catch (err) {
        console.error('[notifyTeacherLeaveStatus] Exception:', err);
        return { success: false, error: err.message };
    }
}

// =============================================================================
// SCENARIO 3: MARKS ENTRY & PUBLISHING NOTIFICATION
// Dispatches notifications to parents with student marks summary.
// =============================================================================
export async function notifyMarksEntry(
    { org_id, exam_id, marks_list = [], is_published = false, teacher_id = 0 },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id || !exam_id) return { success: false, message: 'Missing org_id or exam_id' };

    try {
        // 1. Fetch exam metadata
        const examRows = await dbQueryRaw(
            `SELECT
                exam_id,
                exam_name,
                subject_name,
                COALESCE(max_marks, 100) AS max_marks,
                exam_date
            FROM school.academic_exam
            WHERE exam_id = $1::BIGINT AND org_id = $2::BIGINT
            LIMIT 1;`,
            [Number(exam_id), Number(org_id)]
        );

        const exam = examRows?.[0] || {
            exam_name: 'Examination',
            subject_name: 'Subject',
            max_marks: 100
        };

        // If marks_list is empty, fetch evaluated marks for this exam
        let studentMarks = marks_list;
        if (!studentMarks || studentMarks.length === 0) {
            studentMarks = await dbQueryRaw(
                `SELECT student_id, scored_marks, is_absent, grade, remarks
                 FROM school.student_exam_marks
                 WHERE exam_id = $1::BIGINT AND org_id = $2::BIGINT;`,
                [Number(exam_id), Number(org_id)]
            );
        }

        if (!studentMarks || studentMarks.length === 0) {
            return { success: true, notifiedCount: 0 };
        }

        let totalNotified = 0;

        for (const item of studentMarks) {
            const studentId = Number(item.student_id);
            if (!studentId) continue;

            // Fetch student name
            const studentRows = await dbQueryRaw(
                `SELECT
                    sm.student_id,
                    COALESCE(
                        NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                        sm.student_code
                    ) AS student_name
                 FROM school.student_master sm
                 LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id
                 WHERE sm.student_id = $1::BIGINT AND sm.org_id = $2::BIGINT LIMIT 1;`,
                [studentId, Number(org_id)]
            );

            const studentName = studentRows?.[0]?.student_name || `Student #${studentId}`;
            const isAbsent = Boolean(item.is_absent);
            const scoredMarks = item.scored_marks !== undefined ? item.scored_marks : 0;
            const maxMarks = exam.max_marks;
            const grade = item.grade || (isAbsent ? 'AB' : '');

            const marksSummary = isAbsent
                ? 'Status: Absent'
                : `Scored: ${scoredMarks}/${maxMarks}${grade ? ` (Grade: ${grade})` : ''}`;

            const actionLabel = isPublished ? 'Published' : 'Entered';
            const title = `Marks ${actionLabel}: ${exam.exam_name} (${exam.subject_name})`;
            const message = `Marks summary for ${studentName} in ${exam.subject_name}: ${marksSummary}.`;

            // Identify linked parents for this student
            const parentIds = await findParentUserIdsForStudent(org_id, studentId, dbQueryRaw);

            for (const parentUserId of parentIds) {
                if (!parentUserId || Number.isNaN(parentUserId) || parentUserId <= 0) continue;

                const recentDup = await dbQueryRaw(
                    `SELECT 1
                     FROM school.notification_master
                     WHERE org_id = $1::BIGINT
                       AND user_id = $2::BIGINT
                       AND notification_type = 'MARKS_ENTRY'
                       AND reference_id = $3::VARCHAR
                       AND COALESCE(metadata->>'student_id', '') = $4::TEXT
                       AND created_on >= (CURRENT_TIMESTAMP - INTERVAL '2 minutes')
                     LIMIT 1;`,
                    [Number(org_id), parentUserId, String(exam_id), String(studentId)]
                );
                if (recentDup && recentDup.length > 0) {
                    continue;
                }

                await storeNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title,
                        message,
                        notification_type: 'MARKS_ENTRY',
                        reference_id: String(exam_id),
                        created_by: teacher_id || 0,
                        metadata: {
                            exam_id: Number(exam_id),
                            exam_name: exam.exam_name,
                            subject_name: exam.subject_name,
                            student_id: studentId,
                            student_name: studentName,
                            scored_marks: scoredMarks,
                            max_marks: maxMarks,
                            grade,
                            is_absent: isAbsent,
                            screen: 'ParentResults'
                        }
                    },
                    dbExecute
                );

                await sendPushNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title,
                        message,
                        notification_type: 'MARKS_ENTRY',
                        reference_id: String(exam_id),
                        data: {
                            exam_id: String(exam_id),
                            student_id: String(studentId),
                            screen: 'ParentResults'
                        }
                    },
                    dbExecute,
                    dbQueryRaw
                );

                totalNotified++;
            }
        }

        return { success: true, notifiedCount: totalNotified };
    } catch (err) {
        console.error('[notifyMarksEntry] Exception:', err);
        return { success: false, error: err.message };
    }
}

/**
 * Resolves all active parent user IDs (mobile_user_credentials.id) linked to a given student within an org.
 */
export async function findParentUserIdsForStudent(org_id, studentId, dbQueryRaw) {
    const cleanOrgId = Number(org_id);
    const cleanStudentId = Number(studentId);
    if (!cleanOrgId || cleanOrgId <= 0 || !cleanStudentId || cleanStudentId <= 0) {
        return [];
    }

    const parentRows = await dbQueryRaw(
        `WITH student_contacts AS (
             SELECT
                 sm.student_id,
                 LOWER(NULLIF(TRIM(adm.father_email), '')) AS father_email,
                 LOWER(NULLIF(TRIM(adm.mother_email), '')) AS mother_email,
                 REGEXP_REPLACE(COALESCE(adm.father_mobile, ''), '[^0-9]', '', 'g') AS father_phone,
                 REGEXP_REPLACE(COALESCE(adm.mother_mobile, ''), '[^0-9]', '', 'g') AS mother_phone,
                 REGEXP_REPLACE(COALESCE(adm.guardian_mobile, ''), '[^0-9]', '', 'g') AS guardian_phone
             FROM school.student_master sm
             JOIN school.admission_application adm
               ON adm.id = sm.admission_id
              AND adm.org_id = sm.org_id
              AND COALESCE(adm.is_deleted, FALSE) = FALSE
             WHERE sm.student_id = $2::BIGINT
               AND sm.org_id = $1::BIGINT
               AND sm.is_deleted = FALSE
             LIMIT 1
         )
         SELECT DISTINCT parent_user_id
         FROM (
             -- 1. Primary: mobile_user_credentials where mapped_student_ids contains student_id
             SELECT muc.id AS parent_user_id
             FROM school.mobile_user_credentials muc
             WHERE muc.org_id = $1::BIGINT
               AND UPPER(muc.user_type) = 'PARENT'
               AND UPPER(muc.status) = 'ACTIVE'
               AND muc.mapped_student_ids IS NOT NULL
               AND jsonb_typeof(muc.mapped_student_ids) = 'array'
               AND EXISTS (
                   SELECT 1
                   FROM jsonb_array_elements(muc.mapped_student_ids) AS elem
                   WHERE COALESCE(
                       NULLIF(elem->>'student_id', ''),
                       NULLIF(elem->>'id', ''),
                       NULLIF(TRIM(BOTH '"' FROM elem::TEXT), '')
                   ) = $2::TEXT
               )

             UNION

             -- 2. Fallback: match student's admission contact phone/email to active parent credentials in the same org
             SELECT muc.id AS parent_user_id
             FROM student_contacts sc
             JOIN school.mobile_user_credentials muc
               ON muc.org_id = $1::BIGINT
              AND UPPER(muc.user_type) = 'PARENT'
              AND UPPER(muc.status) = 'ACTIVE'
              AND (
                  (
                      LENGTH(REGEXP_REPLACE(COALESCE(muc.phone_number, ''), '[^0-9]', '', 'g')) >= 7
                      AND (
                          (LENGTH(sc.father_phone) >= 7 AND (
                              REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g') = sc.father_phone
                              OR (LENGTH(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g')) >= 10 AND LENGTH(sc.father_phone) >= 10 AND RIGHT(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g'), 10) = RIGHT(sc.father_phone, 10))
                          ))
                          OR (LENGTH(sc.mother_phone) >= 7 AND (
                              REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g') = sc.mother_phone
                              OR (LENGTH(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g')) >= 10 AND LENGTH(sc.mother_phone) >= 10 AND RIGHT(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g'), 10) = RIGHT(sc.mother_phone, 10))
                          ))
                          OR (LENGTH(sc.guardian_phone) >= 7 AND (
                              REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g') = sc.guardian_phone
                              OR (LENGTH(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g')) >= 10 AND LENGTH(sc.guardian_phone) >= 10 AND RIGHT(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g'), 10) = RIGHT(sc.guardian_phone, 10))
                          ))
                      )
                  )
                  OR (
                      NULLIF(TRIM(COALESCE(muc.email, '')), '') IS NOT NULL
                      AND (
                          (sc.father_email IS NOT NULL AND LOWER(TRIM(muc.email)) = sc.father_email)
                          OR (sc.mother_email IS NOT NULL AND LOWER(TRIM(muc.email)) = sc.mother_email)
                      )
                  )
              )
         ) combined;`,
        [cleanOrgId, cleanStudentId]
    );

    const ids = new Set(
        (parentRows || [])
            .map((r) => Number(r.parent_user_id))
            .filter((id) => !Number.isNaN(id) && id > 0)
    );

    // 3. Optional compatibility lookup if legacy parent_student_mapping / mobile_parent_auth tables exist
    try {
        const regCheck = await dbQueryRaw(
            `SELECT
                to_regclass('school.parent_student_mapping') AS psm_tbl,
                to_regclass('school.mobile_parent_auth') AS mpa_tbl;`
        );
        if (regCheck?.[0]?.psm_tbl && regCheck?.[0]?.mpa_tbl) {
            const legacyRows = await dbQueryRaw(
                `SELECT DISTINCT muc.id AS parent_user_id
                 FROM school.parent_student_mapping psm
                 JOIN school.mobile_parent_auth mpa ON mpa.id = psm.parent_id AND mpa.org_id = psm.org_id
                 JOIN school.mobile_user_credentials muc
                   ON muc.org_id = psm.org_id
                  AND UPPER(muc.user_type) = 'PARENT'
                  AND UPPER(muc.status) = 'ACTIVE'
                  AND (
                      (COALESCE(mpa.email, '') <> '' AND LOWER(TRIM(muc.email)) = LOWER(TRIM(mpa.email)))
                      OR (COALESCE(mpa.phone, '') <> '' AND muc.phone_number = mpa.phone)
                  )
                 WHERE psm.org_id = $1::BIGINT
                   AND psm.student_id = $2::BIGINT
                   AND (psm.status IS NULL OR UPPER(psm.status) = 'ACTIVE');`,
                [cleanOrgId, cleanStudentId]
            );
            for (const r of (legacyRows || [])) {
                const pid = Number(r.parent_user_id);
                if (!Number.isNaN(pid) && pid > 0) {
                    ids.add(pid);
                }
            }
        }
    } catch (legacyErr) {
        console.warn('[findParentUserIdsForStudent] Optional legacy mapping check skipped:', legacyErr.message);
    }

    return Array.from(ids);
}

// =============================================================================
// SCENARIO 4: EXAM PUBLISHED NOTIFICATION
// Dispatches in-app & push notification to parents when an exam is published.
// =============================================================================
export async function notifyExamPublished(
    { org_id, exam_id = null, exam_name = null, academic_set_id = null, publish_all_subjects = true, teacher_id = 0 },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id) return { success: false, message: 'Missing org_id' };

    try {
        let resolvedExamName = exam_name;
        let resolvedSetId = academic_set_id;
        let resolvedExamId = exam_id;
        let resolvedSubjectName = null;
        let resolvedMaxMarks = 100;

        if (exam_id) {
            const examRows = await dbQueryRaw(
                `SELECT exam_id, exam_name, subject_name, COALESCE(max_marks, 100) AS max_marks, academic_set_id, COALESCE(is_published, status = 'PUBLISHED') AS is_published
                 FROM school.academic_exam
                 WHERE exam_id = $1::BIGINT AND org_id = $2::BIGINT AND is_deleted = FALSE
                 LIMIT 1;`,
                [Number(exam_id), Number(org_id)]
            );
            if (examRows?.[0]) {
                resolvedExamName = resolvedExamName || examRows[0].exam_name;
                resolvedSetId = resolvedSetId || examRows[0].academic_set_id;
                resolvedSubjectName = examRows[0].subject_name || null;
                resolvedMaxMarks = Number(examRows[0].max_marks || 100);
            }
        }

        if (!resolvedExamName || !resolvedSetId) {
            return { success: false, message: 'Unable to resolve exam details for notification.' };
        }

        const isSingleSubject = !publish_all_subjects && Boolean(resolvedExamId);

        // Verify at least one matching exam in this set is actually published
        const publishedExamCheck = isSingleSubject
            ? await dbQueryRaw(
                  `SELECT exam_id
                   FROM school.academic_exam
                   WHERE org_id = $1::BIGINT
                     AND exam_id = $2::BIGINT
                     AND is_deleted = FALSE
                     AND (COALESCE(is_published, FALSE) = TRUE OR status = 'PUBLISHED')
                   LIMIT 1;`,
                  [Number(org_id), Number(resolvedExamId)]
              )
            : await dbQueryRaw(
                  `SELECT exam_id
                   FROM school.academic_exam
                   WHERE org_id = $1::BIGINT
                     AND academic_set_id = $2::BIGINT
                     AND exam_name = $3::VARCHAR
                     AND is_deleted = FALSE
                     AND (COALESCE(is_published, FALSE) = TRUE OR status = 'PUBLISHED')
                   LIMIT 1;`,
                  [Number(org_id), Number(resolvedSetId), String(resolvedExamName)]
              );
        if (!publishedExamCheck || publishedExamCheck.length === 0) {
            return { success: true, notifiedCount: 0, message: 'Exam is not published yet.' };
        }

        // Identify students in this academic set whose published marks exist (fallback to active enrolled students)
        let studentRows = isSingleSubject
            ? await dbQueryRaw(
                  `SELECT DISTINCT
                      m.student_id,
                      m.scored_marks,
                      m.is_absent,
                      m.grade,
                      COALESCE(
                          NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                          sm.student_code
                      ) AS student_name
                   FROM school.student_exam_marks m
                   JOIN school.academic_exam ex ON ex.exam_id = m.exam_id AND ex.org_id = m.org_id
                   JOIN school.student_master sm ON sm.student_id = m.student_id AND sm.org_id = m.org_id
                   LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
                   WHERE m.org_id = $1::BIGINT
                     AND m.exam_id = $2::BIGINT
                     AND ex.is_deleted = FALSE
                     AND m.is_deleted = FALSE
                     AND sm.is_deleted = FALSE
                     AND (COALESCE(ex.is_published, FALSE) = TRUE OR ex.status = 'PUBLISHED');`,
                  [Number(org_id), Number(resolvedExamId)]
              )
            : await dbQueryRaw(
                  `SELECT DISTINCT
                      m.student_id,
                      COALESCE(
                          NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                          sm.student_code
                      ) AS student_name
                   FROM school.student_exam_marks m
                   JOIN school.academic_exam ex ON ex.exam_id = m.exam_id AND ex.org_id = m.org_id
                   JOIN school.student_master sm ON sm.student_id = m.student_id AND sm.org_id = m.org_id
                   LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
                   WHERE m.org_id = $1::BIGINT
                     AND ex.academic_set_id = $2::BIGINT
                     AND ex.exam_name = $3::VARCHAR
                     AND ex.is_deleted = FALSE
                     AND m.is_deleted = FALSE
                     AND sm.is_deleted = FALSE
                     AND (COALESCE(ex.is_published, FALSE) = TRUE OR ex.status = 'PUBLISHED');`,
                  [Number(org_id), Number(resolvedSetId), String(resolvedExamName)]
              );

        if (!studentRows || studentRows.length === 0) {
            studentRows = await dbQueryRaw(
                `SELECT DISTINCT
                    e.student_id,
                    COALESCE(
                        NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                        sm.student_code
                    ) AS student_name
                 FROM school.student_enrollment e
                 JOIN school.student_master sm ON sm.student_id = e.student_id AND sm.org_id = e.org_id
                 LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
                 WHERE e.org_id = $1::BIGINT
                   AND e.academic_set_id = $2::BIGINT
                   AND e.is_deleted = FALSE
                   AND sm.is_deleted = FALSE;`,
                [Number(org_id), Number(resolvedSetId)]
            );
        }

        let notifiedCount = 0;
        const notifiedKeys = new Set();
        const refId = String(resolvedExamId || `${resolvedSetId}_${resolvedExamName}`);

        for (const stu of (studentRows || [])) {
            const studentId = Number(stu.student_id);
            if (!studentId) continue;

            const parentIds = await findParentUserIdsForStudent(org_id, studentId, dbQueryRaw);
            const title = isSingleSubject && resolvedSubjectName
                ? `Exam Results Published: ${resolvedExamName} (${resolvedSubjectName})`
                : `Exam Results Published: ${resolvedExamName}`;

            let message = `Exam results for ${stu.student_name} (${resolvedExamName}) have been published.`;
            if (isSingleSubject && resolvedSubjectName) {
                if (stu.scored_marks !== undefined && stu.scored_marks !== null) {
                    const marksText = stu.is_absent
                        ? 'Absent'
                        : `${stu.scored_marks}/${resolvedMaxMarks}${stu.grade ? ` (Grade: ${stu.grade})` : ''}`;
                    message = `Results published for ${stu.student_name} in ${resolvedExamName} - ${resolvedSubjectName}: ${marksText}.`;
                } else {
                    message = `Exam results for ${stu.student_name} (${resolvedExamName} - ${resolvedSubjectName}) have been published.`;
                }
            }

            for (const parentUserId of parentIds) {
                if (!parentUserId || Number.isNaN(parentUserId) || parentUserId <= 0) continue;

                const dedupeKey = `${parentUserId}_${studentId}`;
                if (notifiedKeys.has(dedupeKey)) continue;
                notifiedKeys.add(dedupeKey);

                // Prevent duplicate notifications to the same parent for the same student & exam
                const existingNotif = isSingleSubject
                    ? await dbQueryRaw(
                          `SELECT 1
                           FROM school.notification_master
                           WHERE org_id = $1::BIGINT
                             AND user_id = $2::BIGINT
                             AND notification_type = 'EXAM_PUBLISHED'
                             AND COALESCE(metadata->>'student_id', '') = $3::TEXT
                             AND (
                                 COALESCE(metadata->>'exam_id', '') = $4::TEXT
                                 OR (COALESCE(metadata->>'academic_set_id', '') = $5::TEXT AND COALESCE(metadata->>'exam_name', '') = $6::TEXT AND COALESCE(metadata->>'publish_all_subjects', 'false') = 'true')
                             )
                           LIMIT 1;`,
                          [Number(org_id), parentUserId, String(studentId), String(resolvedExamId), String(resolvedSetId), String(resolvedExamName)]
                      )
                    : await dbQueryRaw(
                          `SELECT 1
                           FROM school.notification_master
                           WHERE org_id = $1::BIGINT
                             AND user_id = $2::BIGINT
                             AND notification_type = 'EXAM_PUBLISHED'
                             AND COALESCE(metadata->>'student_id', '') = $3::TEXT
                             AND COALESCE(metadata->>'academic_set_id', '') = $4::TEXT
                             AND COALESCE(metadata->>'exam_name', '') = $5::TEXT
                           LIMIT 1;`,
                          [Number(org_id), parentUserId, String(studentId), String(resolvedSetId), String(resolvedExamName)]
                      );
                if (existingNotif && existingNotif.length > 0) {
                    continue;
                }

                await storeNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title,
                        message,
                        notification_type: 'EXAM_PUBLISHED',
                        reference_id: refId,
                        created_by: teacher_id || 0,
                        metadata: {
                            exam_id: resolvedExamId ? Number(resolvedExamId) : null,
                            exam_name: resolvedExamName,
                            subject_name: isSingleSubject ? resolvedSubjectName : null,
                            publish_all_subjects: Boolean(publish_all_subjects),
                            academic_set_id: Number(resolvedSetId),
                            student_id: studentId,
                            student_name: stu.student_name,
                            screen: 'ParentResults',
                            type: 'result'
                        }
                    },
                    dbExecute
                );

                await sendPushNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title,
                        message,
                        notification_type: 'EXAM_PUBLISHED',
                        reference_id: refId,
                        data: {
                            exam_id: resolvedExamId ? String(resolvedExamId) : '',
                            exam_name: resolvedExamName,
                            student_id: String(studentId),
                            screen: 'ParentResults',
                            notification_type: 'EXAM_PUBLISHED'
                        }
                    },
                    dbExecute,
                    dbQueryRaw
                );

                notifiedCount++;
            }
        }

        return { success: true, notifiedCount };
    } catch (err) {
        console.error('[notifyExamPublished] Exception:', err);
        return { success: false, error: err.message };
    }
}

// =============================================================================
// SCENARIO 5: REPORT CARD PUBLISHED NOTIFICATION
// Dispatches in-app & push notification to parents when report cards are published.
// =============================================================================
export async function notifyReportCardPublished(
    { org_id, academic_year_id, academic_set_id, term_id, term_name = 'Term', published_by = 0 },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id || !academic_year_id || !academic_set_id || !term_id) {
        return { success: false, message: 'Missing required report card parameters.' };
    }

    try {
        const rcRows = await dbQueryRaw(
            `SELECT
                rc.report_card_id,
                rc.student_id,
                rc.generated_at,
                rc.created_at,
                t.term_name,
                COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                    sm.student_code
                ) AS student_name
             FROM school.student_report_card rc
             JOIN school.academic_term t ON t.term_id = rc.term_id AND t.org_id = rc.org_id
             JOIN school.student_master sm ON sm.student_id = rc.student_id AND sm.org_id = rc.org_id
             LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
             WHERE rc.org_id = $1::BIGINT
               AND rc.academic_year_id = $2::BIGINT
               AND rc.academic_set_id = $3::BIGINT
               AND rc.term_id = $4::BIGINT
               AND rc.is_published = TRUE
               AND rc.is_deleted = FALSE;`,
            [Number(org_id), Number(academic_year_id), Number(academic_set_id), Number(term_id)]
        );

        let notifiedCount = 0;

        for (const rc of (rcRows || [])) {
            const studentId = Number(rc.student_id);
            const resolvedTermName = rc.term_name || term_name || 'Term';
            const parentIds = await findParentUserIdsForStudent(org_id, studentId, dbQueryRaw);
            const title = `${resolvedTermName} Report Card Available`;
            const message = `${rc.student_name}'s ${resolvedTermName} report card is now available to view and download.`;

            for (const parentUserId of parentIds) {
                if (!parentUserId || Number.isNaN(parentUserId) || parentUserId <= 0) continue;

                // Prevent duplicate notifications unless the report card was regenerated since last notification
                const existingNotif = await dbQueryRaw(
                    `SELECT 1
                     FROM school.notification_master
                     WHERE org_id = $1::BIGINT
                       AND user_id = $2::BIGINT
                       AND notification_type = 'REPORT_CARD_PUBLISHED'
                       AND reference_id = $3::VARCHAR
                       AND created_on >= COALESCE($4::TIMESTAMPTZ, created_on)
                     LIMIT 1;`,
                    [Number(org_id), parentUserId, String(rc.report_card_id), rc.generated_at || rc.created_at || null]
                );
                if (existingNotif && existingNotif.length > 0) {
                    continue;
                }

                await storeNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title,
                        message,
                        notification_type: 'REPORT_CARD_PUBLISHED',
                        reference_id: String(rc.report_card_id),
                        created_by: published_by || 0,
                        metadata: {
                            report_card_id: Number(rc.report_card_id),
                            academic_year_id: Number(academic_year_id),
                            academic_set_id: Number(academic_set_id),
                            term_id: Number(term_id),
                            term_name: resolvedTermName,
                            student_id: studentId,
                            student_name: rc.student_name,
                            screen: 'ParentReportCards',
                            type: 'report_card'
                        }
                    },
                    dbExecute
                );

                await sendPushNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title,
                        message,
                        notification_type: 'REPORT_CARD_PUBLISHED',
                        reference_id: String(rc.report_card_id),
                        data: {
                            report_card_id: String(rc.report_card_id),
                            term_id: String(term_id),
                            term_name: resolvedTermName,
                            student_id: String(studentId),
                            screen: 'ParentReportCards',
                            notification_type: 'REPORT_CARD_PUBLISHED'
                        }
                    },
                    dbExecute,
                    dbQueryRaw
                );

                notifiedCount++;
            }
        }

        return { success: true, notifiedCount };
    } catch (err) {
        console.error('[notifyReportCardPublished] Exception:', err);
        return { success: false, error: err.message };
    }
}

// =============================================================================
// SCENARIO 6: FEE PAYMENT COLLECTED CONFIRMATION NOTIFICATION
// Identifies all linked parents for the student and sends payment confirmation.
// =============================================================================
export async function notifyFeePaymentCollected(
    {
        org_id,
        payment_id,
        receipt_no = '',
        student_id,
        student_name = '',
        class_name = '',
        section = '',
        paid_amount = 0,
        balance_amount = 0,
        payment_date = null,
        payment_mode = 'CASH',
        particulars = '',
        created_by = 0
    },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id || !student_id || !payment_id) {
        return { success: false, message: 'Missing org_id, student_id, or payment_id' };
    }

    try {
        let resolvedName = student_name ? String(student_name).trim() : '';
        if (!resolvedName) {
            const stuRows = await dbQueryRaw(
                `SELECT COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                    sm.student_code
                ) AS student_name
                 FROM school.student_master sm
                 LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
                 WHERE sm.student_id = $1::BIGINT AND sm.org_id = $2::BIGINT AND sm.is_deleted = FALSE
                 LIMIT 1;`,
                [Number(student_id), Number(org_id)]
            );
            resolvedName = stuRows?.[0]?.student_name || `Student #${student_id}`;
        }
        const classLabel = [class_name, section].filter(Boolean).join(' ').trim();
        const paidFormatted = Number(paid_amount || 0).toFixed(2);
        const balanceFormatted = Number(balance_amount || 0).toFixed(2);
        const dateStr = payment_date ? String(payment_date).substring(0, 10) : new Date().toISOString().substring(0, 10);

        const parentIds = await findParentUserIdsForStudent(org_id, Number(student_id), dbQueryRaw);
        if (!parentIds || parentIds.length === 0) {
            console.log(`[notifyFeePaymentCollected] No registered parent accounts found for student ${student_id} in org ${org_id}`);
            return { success: true, notifiedCount: 0 };
        }

        const title = `Fee Payment Confirmed: ${resolvedName}`;
        const classPart = classLabel ? ` (${classLabel})` : '';
        const receiptPart = receipt_no ? ` Receipt #${receipt_no}.` : '';
        const modePart = payment_mode ? ` Mode: ${payment_mode}.` : '';
        const balancePart = Number(balance_amount || 0) > 0 ? ` Remaining balance: INR ${balanceFormatted}.` : ' Full fee paid.';
        const message = `Payment of INR ${paidFormatted} received for ${resolvedName}${classPart} on ${dateStr}.${receiptPart}${modePart}${balancePart}`;

        let notifiedCount = 0;

        for (const parentUserId of parentIds) {
            if (!parentUserId || Number.isNaN(parentUserId) || parentUserId <= 0) continue;

            const existingNotif = await dbQueryRaw(
                `SELECT 1
                 FROM school.notification_master
                 WHERE org_id = $1::BIGINT
                   AND user_id = $2::BIGINT
                   AND notification_type = 'FEE_PAYMENT'
                   AND reference_id = $3::VARCHAR
                 LIMIT 1;`,
                [Number(org_id), parentUserId, String(payment_id)]
            );
            if (existingNotif && existingNotif.length > 0) {
                continue;
            }

            await storeNotification(
                {
                    org_id,
                    user_id: parentUserId,
                    role_type: 'PARENT',
                    title,
                    message,
                    notification_type: 'FEE_PAYMENT',
                    reference_id: String(payment_id),
                    created_by: created_by || 0,
                    metadata: {
                        payment_id: Number(payment_id),
                        receipt_no,
                        student_id: Number(student_id),
                        student_name: resolvedName,
                        class_name,
                        section,
                        paid_amount: Number(paid_amount || 0),
                        balance_amount: Number(balance_amount || 0),
                        payment_date: dateStr,
                        payment_mode,
                        particulars,
                        screen: 'ParentFees',
                        type: 'fee'
                    }
                },
                dbExecute
            );

            await sendPushNotification(
                {
                    org_id,
                    user_id: parentUserId,
                    role_type: 'PARENT',
                    title,
                    message,
                    notification_type: 'FEE_PAYMENT',
                    reference_id: String(payment_id),
                    data: {
                        payment_id: String(payment_id),
                        receipt_no: String(receipt_no || ''),
                        student_id: String(student_id),
                        screen: 'ParentFees',
                        notification_type: 'FEE_PAYMENT'
                    }
                },
                dbExecute,
                dbQueryRaw
            );

            notifiedCount++;
        }

        return { success: true, notifiedCount };
    } catch (err) {
        console.error('[notifyFeePaymentCollected] Exception:', err);
        return { success: false, error: err.message };
    }
}

// =============================================================================
// SCENARIO 4: FEE PAYMENT REMINDER NOTIFICATION
// Identifies all linked parents for targeted students (or class) and dispatches
// both stored notification history and mobile push notifications.
// =============================================================================
export async function notifyFeeReminder(
    {
        org_id,
        student_ids = [],
        class_id = null,
        academic_year_id = null,
        due_date = null,
        reminder_date = null,
        title = null,
        message = null,
        created_by = 0
    },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id) return { success: false, message: 'Missing org_id' };

    try {
        // 1. Resolve target students with pending/unpaid fee context
        let targetIds = Array.isArray(student_ids) ? student_ids.map(Number).filter((n) => n > 0) : [];

        const studentQuery = `
            WITH target_year AS (
                SELECT academic_year_id, year_name
                FROM school.academic_year
                WHERE org_id = $1::BIGINT AND is_deleted = FALSE
                  AND ($2::BIGINT IS NULL OR academic_year_id = $2::BIGINT)
                ORDER BY (CASE WHEN is_active = TRUE OR UPPER(status) = 'ACTIVE' THEN 0 ELSE 1 END), start_date DESC
                LIMIT 1
            )
            SELECT
                sm.student_id,
                COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                    sm.student_code
                ) AS student_name,
                cm.class_id,
                COALESCE(cm.class_name, adm.admission_class, sm.class_id) AS class_name,
                COALESCE(aset.section, sm.section_id, '') AS section_name,
                ty.academic_year_id,
                ty.year_name,
                COALESCE(fs.total_fee, 0)::NUMERIC(12,2) AS total_fees,
                COALESCE(pay.paid_amount, 0)::NUMERIC(12,2) AS paid_amount,
                GREATEST(COALESCE(fs.total_fee, 0) - COALESCE(pay.paid_amount, 0), 0)::NUMERIC(12,2) AS balance_amount
            FROM school.student_master sm
            CROSS JOIN target_year ty
            JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
            LEFT JOIN school.student_enrollment se
              ON se.student_id = sm.student_id AND se.org_id = sm.org_id AND se.academic_year_id = ty.academic_year_id AND se.is_deleted = FALSE
            LEFT JOIN school.academic_set aset
              ON aset.academic_set_id = se.academic_set_id AND aset.org_id = sm.org_id AND aset.is_deleted = FALSE
            LEFT JOIN school.class_master cm
              ON cm.org_id = sm.org_id AND cm.is_deleted = FALSE
              AND (
                  (aset.class_id IS NOT NULL AND cm.class_id = aset.class_id)
                  OR (aset.class_id IS NULL AND (cm.class_id::TEXT = sm.class_id::TEXT OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT))))
              )
            LEFT JOIN school.fee_structure fs
              ON fs.org_id = sm.org_id AND fs.academic_year_id = ty.academic_year_id AND fs.class_id = cm.class_id AND fs.is_deleted = FALSE AND fs.is_active = TRUE
            LEFT JOIN (
                SELECT org_id, student_id, academic_year_id, SUM(paid_amount) AS paid_amount
                FROM school.student_fee_payment
                WHERE org_id = $1::BIGINT AND is_deleted = FALSE AND payment_status = 'COMPLETED'
                GROUP BY org_id, student_id, academic_year_id
            ) pay ON pay.org_id = sm.org_id AND pay.student_id = sm.student_id AND pay.academic_year_id = ty.academic_year_id
            WHERE sm.org_id = $1::BIGINT
              AND sm.is_deleted = FALSE
              AND sm.is_active = TRUE
              AND LOWER(TRIM(COALESCE(sm.student_status, 'Active'))) = 'active'
              AND (
                  (CARDINALITY($3::BIGINT[]) > 0 AND sm.student_id = ANY($3::BIGINT[]))
                  OR (CARDINALITY($3::BIGINT[]) = 0 AND ($4::BIGINT IS NULL OR cm.class_id = $4::BIGINT))
              );
        `;

        const students = await dbQueryRaw(studentQuery, [
            Number(org_id),
            academic_year_id ? Number(academic_year_id) : null,
            targetIds,
            class_id ? Number(class_id) : null
        ]);

        if (!students || students.length === 0) {
            return { success: true, notifiedStudentsCount: 0, notifiedParentsCount: 0 };
        }

        const dueStr = due_date ? String(due_date).substring(0, 10) : '';
        let notifiedStudentsCount = 0;
        let notifiedParentsCount = 0;

        for (const st of students) {
            const studentId = Number(st.student_id);
            const balanceNum = Number(st.balance_amount || 0);
            const totalNum = Number(st.total_fees || 0);

            // Find all linked parents
            const parentIds = await findParentUserIdsForStudent(org_id, studentId, dbQueryRaw);

            const notifTitle = (title && String(title).trim()) || `Fee Payment Reminder: ${st.student_name}`;
            const balancePart = totalNum > 0 ? ` Pending balance: INR ${balanceNum.toFixed(2)}.` : '';
            const duePart = dueStr ? ` Due date: ${dueStr}.` : '';
            const notifMessage = (message && String(message).trim())
                ? `${String(message).trim()} (${st.student_name} - ${st.class_name}${balancePart}${duePart})`
                : `Dear Parent, school fee reminder for ${st.student_name} (${st.class_name} ${st.section_name}).${balancePart}${duePart}`;

            let studentHasParentNotif = false;

            for (const parentUserId of parentIds) {
                if (!parentUserId || isNaN(parentUserId) || parentUserId <= 0) continue;

                await storeNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title: notifTitle,
                        message: notifMessage,
                        notification_type: 'FEE_REMINDER',
                        reference_id: String(studentId),
                        created_by: created_by || 0,
                        metadata: {
                            student_id: studentId,
                            student_name: st.student_name,
                            class_id: st.class_id,
                            class_name: st.class_name,
                            section_name: st.section_name,
                            academic_year_id: st.academic_year_id,
                            year_name: st.year_name,
                            total_fees: totalNum,
                            paid_amount: Number(st.paid_amount || 0),
                            balance_amount: balanceNum,
                            due_date: dueStr,
                            reminder_date: reminder_date ? String(reminder_date).substring(0, 10) : null,
                            screen: 'ParentFees',
                            type: 'fee'
                        }
                    },
                    dbExecute
                );

                await sendPushNotification(
                    {
                        org_id,
                        user_id: parentUserId,
                        role_type: 'PARENT',
                        title: notifTitle,
                        message: notifMessage,
                        notification_type: 'FEE_REMINDER',
                        reference_id: String(studentId),
                        data: {
                            student_id: String(studentId),
                            screen: 'ParentFees',
                            notification_type: 'FEE_REMINDER'
                        }
                    },
                    dbExecute,
                    dbQueryRaw
                );

                notifiedParentsCount++;
                studentHasParentNotif = true;
            }

            if (studentHasParentNotif) {
                notifiedStudentsCount++;
            }
        }

        return {
            success: true,
            notifiedStudentsCount,
            notifiedParentsCount
        };
    } catch (err) {
        console.error('[notifyFeeReminder] Exception:', err);
        return { success: false, error: err.message };
    }
}
