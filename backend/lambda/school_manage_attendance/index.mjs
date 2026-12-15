/**
 * File: backend/lambda/school_manage_attendance/index.mjs
 * Lambda: school_manage_attendance
 * Runtime: Node.js 22.x — ES Modules
 * Description: AWS Lambda handler for all Attendance & Holiday write actions (SAVE_ATTENDANCE, CREATE_HOLIDAY, etc.).
 */

import { dbExecute, dbQueryRaw } from './db.mjs';
import {
    validateOrg,
    extractOrgId,
    getActiveAcademicYear,
    validateTeacherClassAssignment
} from './orgValidator.mjs';
import { notifyStudentAbsent } from './notificationService.mjs';

const CORS_HEADERS = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, org_id, Org_Id, ORG_ID, x-user-id, X-User-Id, Accept, Origin, X-Requested-With'
};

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

const MANAGE_ATTENDANCE_SQL = 'CALL school.sp_manage_attendance($1::VARCHAR, $2::BIGINT, $3::JSONB, $4::BIGINT, NULL);';

export const handler = async (event) => {
    const method = (
        event.httpMethod ||
        event.requestContext?.http?.method ||
        'POST'
    ).toUpperCase();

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
    const orgId = extractOrgId(event, body);
    const orgValidation = await validateOrg(dbQueryRaw, orgId);
    if (!orgValidation.valid) {
        return orgValidation.response;
    }

    body.org_id = orgId;

    const userId = Number(
        headers['x-user-id'] ||
        headers['X-User-Id'] ||
        body.user_id ||
        body.teacher_id ||
        event.requestContext?.authorizer?.claims?.['custom:user_id'] ||
        1
    );

    const action = (body.action || event.queryStringParameters?.action || '').toUpperCase();
    if (!action) {
        return respond(400, false, 'action is required in request body or query.');
    }

    // Attendance Submission Validation
    if (action === 'SAVE_ATTENDANCE') {
        const activeYear = await getActiveAcademicYear(dbQueryRaw, orgId);
        if (!activeYear) {
            return {
                statusCode: 404,
                headers: CORS_HEADERS,
                body: JSON.stringify({
                    status: false,
                    success: false,
                    message: 'No Active Academic Year Available.',
                    timestamp: new Date().toISOString()
                })
            };
        }

        const classId = body.class_id;
        const teacherId = Number(body.teacher_id || userId);

        if (teacherId && classId) {
            const assignment = await validateTeacherClassAssignment(dbQueryRaw, orgId, activeYear.academic_year_id, teacherId, classId);
            if (!assignment) {
                return {
                    statusCode: 403,
                    headers: CORS_HEADERS,
                    body: JSON.stringify({
                        status: false,
                        success: false,
                        message: 'Unauthorized Class Access',
                        timestamp: new Date().toISOString()
                    })
                };
            }
            if (assignment.class_id) {
                body.class_id = assignment.class_id;
                body.section_id = body.section_id || body.section || assignment.section;
                body.section = body.section || assignment.section;
                body.academic_set_id = assignment.academic_set_id;
            }
        }
        body.academic_year_id = activeYear.academic_year_id;
    }

    const attendanceDate = body.attendance_date || body.date || new Date().toISOString().substring(0, 10);
    const itemsList = Array.isArray(body.exceptions)
        ? body.exceptions
        : (Array.isArray(body.attendance)
            ? body.attendance
            : (Array.isArray(body.students) ? body.students : []));

    // Snapshot existing absence status before save to avoid duplicate alerts when re-saving unchanged absences
    const prevAbsentMap = new Map();
    if (action === 'SAVE_ATTENDANCE' || action === 'MARK_ATTENDANCE') {
        try {
            const candidateIds = itemsList
                .map((item) => Number(item.student_id || item.id || item.studentId))
                .filter((id) => !Number.isNaN(id) && id > 0);
            if (candidateIds.length > 0) {
                const prevRows = await dbQueryRaw(
                    `SELECT ad.student_id, ad.morning_status, ad.afternoon_status, ad.status_id
                     FROM school.attendance_details ad
                     JOIN school.attendance_header ah ON ah.id = ad.attendance_header_id AND ah.org_id = ad.org_id
                     WHERE ad.org_id = $1::BIGINT
                       AND ah.attendance_date = $2::DATE
                       AND ad.student_id = ANY($3::BIGINT[])
                       AND ad.is_deleted = FALSE
                       AND ah.is_deleted = FALSE;`,
                    [orgId, String(attendanceDate).substring(0, 10), candidateIds]
                );
                for (const r of (prevRows || [])) {
                    const sid = Number(r.student_id);
                    const mAbs = r.morning_status === 'ABSENT' || (r.morning_status == null && Number(r.status_id) === 2);
                    const aAbs = r.afternoon_status === 'ABSENT' || (r.afternoon_status == null && Number(r.status_id) === 2);
                    prevAbsentMap.set(sid, { morningAbsent: Boolean(mAbs), afternoonAbsent: Boolean(aAbs) });
                }
            }
        } catch (snapErr) {
            console.warn('[school_manage_attendance] Previous attendance snapshot warning:', snapErr.message);
        }
    }

    try {
        const result = await dbExecute(MANAGE_ATTENDANCE_SQL, [action, orgId, JSON.stringify(body), userId], orgId);
        const isSuccess = result?.success !== false;

        // Trigger push notification to linked parents only when a student is newly marked absent
        if ((action === 'SAVE_ATTENDANCE' || action === 'MARK_ATTENDANCE') && isSuccess) {
            try {
                const saveSession = String(body.session || body.session_name || 'BOTH').toUpperCase();

                for (const item of itemsList) {
                    const studentId = Number(item.student_id || item.id || item.studentId);
                    if (!studentId || Number.isNaN(studentId) || studentId <= 0) continue;

                    const m = String(item.morning_status || item.morning_status_code || item.status_code || item.status || '').toUpperCase();
                    const a = String(item.afternoon_status || item.afternoon_status_code || item.status_code || item.status || '').toUpperCase();
                    const prev = prevAbsentMap.get(studentId) || { morningAbsent: false, afternoonAbsent: false };

                    const nowMorningAbsent = m === 'ABSENT';
                    const nowAfternoonAbsent = a === 'ABSENT';

                    let notifySession = null;
                    if (saveSession === 'MORNING') {
                        if (nowMorningAbsent && !prev.morningAbsent) {
                            notifySession = 'MORNING';
                        }
                    } else if (saveSession === 'AFTERNOON') {
                        if (nowAfternoonAbsent && !prev.afternoonAbsent) {
                            notifySession = 'AFTERNOON';
                        }
                    } else {
                        const newlyMorning = nowMorningAbsent && !prev.morningAbsent;
                        const newlyAfternoon = nowAfternoonAbsent && !prev.afternoonAbsent;
                        if (newlyMorning && newlyAfternoon) {
                            notifySession = 'BOTH';
                        } else if (newlyMorning) {
                            notifySession = 'MORNING';
                        } else if (newlyAfternoon) {
                            notifySession = 'AFTERNOON';
                        }
                    }

                    if (!notifySession) {
                        continue;
                    }

                    await notifyStudentAbsent(
                        {
                            org_id: orgId,
                            student_id: studentId,
                            attendance_date: attendanceDate,
                            session: item.session || notifySession,
                            teacher_id: body.teacher_id || userId
                        },
                        dbExecute,
                        dbQueryRaw
                    );
                }
            } catch (notifErr) {
                console.warn('[school_manage_attendance] Absent notification dispatch warning:', notifErr.message);
            }
        }

        return respond(isSuccess ? 200 : 400, isSuccess, result?.message || 'Operation processed.', result?.data || result);
    } catch (err) {
        console.error('[school_manage_attendance] Error:', err);
        return respond(500, false, 'Internal database error.', null, { details: err.message });
    }
};
