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

/**
 * Standard HTTP POST helper for external push dispatch (Expo / FCM)
 */
function sendJsonPost(urlStr, payload) {
    return new Promise((resolve) => {
        try {
            const url = new URL(urlStr);
            const data = JSON.stringify(payload);
            const req = https.request(
                {
                    hostname: url.hostname,
                    port: url.port || 443,
                    path: url.pathname + url.search,
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Content-Length': Buffer.byteLength(data),
                        Accept: 'application/json'
                    },
                    timeout: 5000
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
                console.warn('[NotificationService] Push delivery timed out after 5000ms');
                resolve({ status: 504, error: 'Push timeout' });
            });

            req.write(data);
            req.end();
        } catch (err) {
            console.warn('[NotificationService] Push delivery exception:', err.message);
            resolve({ status: 500, error: err.message });
        }
    });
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

    const expoTokens = targetTokens.filter((t) => t.startsWith('ExponentPushToken') || t.startsWith('ExpoPushToken'));
    const fcmTokens = targetTokens.filter((t) => !t.startsWith('ExponentPushToken') && !t.startsWith('ExpoPushToken'));

    const pushData = {
        title,
        body: message,
        notification_type,
        reference_id,
        org_id: String(org_id),
        ...data
    };

    const invalidTokens = [];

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
                if (ticket.status === 'error' && (ticket.details?.error === 'DeviceNotRegistered' || ticket.message?.includes('not registered'))) {
                    invalidTokens.push(expoTokens[idx]);
                }
            });
        }
    }

    // 2. Handle native FCM / other tokens
    if (fcmTokens.length > 0) {
        const fcmMessages = fcmTokens.map((token) => ({
            to: token.includes('[') ? token : `ExponentPushToken[${token}]`,
            title,
            body: message,
            data: pushData,
            sound: 'default',
            priority: 'high',
            channelId: 'default',
            _displayInForeground: true
        }));

        console.log(`[sendPushNotification] Dispatching ${fcmMessages.length} FCM push messages for org ${org_id}, user ${user_id}`);
        const fcmResponse = await sendJsonPost('https://exp.host/--/api/v2/push/send', fcmMessages);
        console.log(`[sendPushNotification] FCM push response:`, JSON.stringify(fcmResponse));
        if (fcmResponse?.data?.data && Array.isArray(fcmResponse.data.data)) {
            fcmResponse.data.data.forEach((ticket, idx) => {
                if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
                    invalidTokens.push(fcmTokens[idx]);
                }
            });
        }
    }

    // Handle invalid/expired tokens by deactivating them in database
    if (invalidTokens.length > 0 && dbExecute) {
        await markTokensStatus(org_id, invalidTokens, 'EXPIRED', dbExecute);
    }

    return {
        success: true,
        sent: targetTokens.length - invalidTokens.length,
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
            LEFT JOIN school.admission_application adm ON adm.id = sm.admission_id
            LEFT JOIN school.class_master cm ON cm.class_id::TEXT = sm.class_id::TEXT AND cm.org_id = sm.org_id
            LEFT JOIN school.class_section cs ON cs.class_section_id::TEXT = sm.section_id::TEXT AND cs.org_id = sm.org_id
            WHERE sm.student_id = $1::BIGINT
              AND sm.org_id = $2::BIGINT
              AND sm.is_deleted = FALSE
            LIMIT 1;`,
            [Number(student_id), Number(org_id)]
        );

        const student = studentRows?.[0] || {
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
    const parentRows = await dbQueryRaw(
        `SELECT DISTINCT parent_user_id
         FROM (
             -- 1. From mobile_user_credentials where mapped_student_ids contains student_id
             SELECT id AS parent_user_id
             FROM school.mobile_user_credentials
             WHERE org_id = $1::BIGINT
               AND user_type = 'PARENT'
               AND status = 'ACTIVE'
               AND (
                   mapped_student_ids @> jsonb_build_array($2::BIGINT)
                   OR mapped_student_ids @> jsonb_build_array($2::TEXT)
                   OR mapped_student_ids @> jsonb_build_array($2::INT)
                   OR mapped_student_ids @> jsonb_build_array(jsonb_build_object('student_id', $2::BIGINT))
                   OR mapped_student_ids @> jsonb_build_array(jsonb_build_object('id', $2::BIGINT))
                   OR mapped_student_ids @> jsonb_build_array(jsonb_build_object('student_id', $2::TEXT))
                   OR mapped_student_ids @> jsonb_build_array(jsonb_build_object('id', $2::TEXT))
               )

             UNION

             -- 2. Resolve credential id for parent_student_mapping entries linked via mobile_parent_auth
             SELECT muc.id AS parent_user_id
             FROM school.parent_student_mapping psm
             JOIN school.mobile_parent_auth mpa ON mpa.id = psm.parent_id AND mpa.org_id = psm.org_id
             JOIN school.mobile_user_credentials muc
               ON muc.org_id = psm.org_id
              AND muc.user_type = 'PARENT'
              AND muc.status = 'ACTIVE'
              AND (
                  (COALESCE(mpa.email, '') <> '' AND LOWER(muc.email) = LOWER(mpa.email))
                  OR (COALESCE(mpa.phone, '') <> '' AND muc.phone_number = mpa.phone)
              )
             WHERE psm.org_id = $1::BIGINT
               AND psm.student_id = $2::BIGINT
               AND (psm.status IS NULL OR UPPER(psm.status) = 'ACTIVE')

             UNION

             -- 3. Match student's admission contact phone/email to mobile_user_credentials
             SELECT muc.id AS parent_user_id
             FROM school.student_master sm
             JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
             JOIN school.mobile_user_credentials muc ON muc.org_id = sm.org_id AND muc.user_type = 'PARENT' AND muc.status = 'ACTIVE'
               AND (
                   (muc.phone_number IS NOT NULL AND muc.phone_number <> '' AND (
                       muc.phone_number = adm.father_mobile OR muc.phone_number = adm.mother_mobile OR muc.phone_number = adm.guardian_mobile OR muc.phone_number = adm.primary_contact_number
                   ))
                   OR
                   (muc.email IS NOT NULL AND muc.email <> '' AND (
                       LOWER(muc.email) = LOWER(adm.father_email) OR LOWER(muc.email) = LOWER(adm.mother_email) OR LOWER(muc.email) = LOWER(adm.guardian_email)
                   ))
               )
             WHERE sm.student_id = $2::BIGINT
               AND sm.org_id = $1::BIGINT
         ) combined;`,
        [Number(org_id), Number(studentId)]
    );
    return (parentRows || [])
        .map((r) => Number(r.parent_user_id))
        .filter((id) => !Number.isNaN(id) && id > 0);
}

// =============================================================================
// SCENARIO 4: EXAM PUBLISHED NOTIFICATION
// Dispatches in-app & push notification to parents when an exam is published.
// =============================================================================
export async function notifyExamPublished(
    { org_id, exam_id = null, exam_name = null, academic_set_id = null, teacher_id = 0 },
    dbExecute,
    dbQueryRaw
) {
    if (!org_id) return { success: false, message: 'Missing org_id' };

    try {
        let resolvedExamName = exam_name;
        let resolvedSetId = academic_set_id;
        let resolvedExamId = exam_id;

        if (exam_id) {
            const examRows = await dbQueryRaw(
                `SELECT exam_id, exam_name, academic_set_id, COALESCE(is_published, status = 'PUBLISHED') AS is_published
                 FROM school.academic_exam
                 WHERE exam_id = $1::BIGINT AND org_id = $2::BIGINT AND is_deleted = FALSE
                 LIMIT 1;`,
                [Number(exam_id), Number(org_id)]
            );
            if (examRows?.[0]) {
                resolvedExamName = resolvedExamName || examRows[0].exam_name;
                resolvedSetId = resolvedSetId || examRows[0].academic_set_id;
            }
        }

        if (!resolvedExamName || !resolvedSetId) {
            return { success: false, message: 'Unable to resolve exam details for notification.' };
        }

        // Verify at least one matching exam in this set is actually published
        const publishedExamCheck = await dbQueryRaw(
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
        let studentRows = await dbQueryRaw(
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
            const title = `Exam Results Published: ${resolvedExamName}`;
            const message = `Exam results for ${stu.student_name} (${resolvedExamName}) have been published.`;

            for (const parentUserId of parentIds) {
                const dedupeKey = `${parentUserId}_${studentId}`;
                if (notifiedKeys.has(dedupeKey)) continue;
                notifiedKeys.add(dedupeKey);

                // Prevent duplicate notifications to the same parent for the same student & exam
                const existingNotif = await dbQueryRaw(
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
        const resolvedName = student_name || `Student #${student_id}`;
        const classLabel = [class_name, section].filter(Boolean).join(' ').trim();
        const paidFormatted = Number(paid_amount || 0).toFixed(2);
        const balanceFormatted = Number(balance_amount || 0).toFixed(2);
        const dateStr = payment_date ? String(payment_date).substring(0, 10) : new Date().toISOString().substring(0, 10);

        const parentIds = await findParentUserIdsForStudent(org_id, Number(student_id), dbQueryRaw);
        if (!parentIds || parentIds.length === 0) {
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
