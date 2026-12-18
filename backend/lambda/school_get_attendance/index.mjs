/**
 * File: backend/lambda/school_get_attendance/index.mjs
 * Lambda: school_get_attendance
 * Runtime: Node.js 22.x — ES Modules
 * Description: AWS Lambda handler for all Attendance & Holiday read actions (GET_DAILY_SHEET, GET_HISTORY, GET_CLASS_REPORT, etc.).
 */

import { dbQuery, dbExecute } from './db.mjs';
import {
    validateOrg,
    extractOrgId,
    extractParentContext,
    validateParentStudentAccess,
    getActiveAcademicYear,
    validateTeacherClassAssignment
} from './orgValidator.mjs';

const CORS_HEADERS = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, org_id, Org_Id, ORG_ID, x-org-id, x-user-id, X-User-Id, x-user-type, X-User-Type, parent_id, Parent_Id, user_type, Accept, Origin, X-Requested-With'
};

const MAX_ATTENDANCE_RANGE_DAYS = 30;

function toIsoDate(val) {
    if (!val) return null;
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
        const y = val.getFullYear();
        const m = String(val.getMonth() + 1).padStart(2, '0');
        const d = String(val.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
        return str.substring(0, 10);
    }
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return null;
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function addCalendarDays(isoDate, deltaDays) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return dt.toISOString().substring(0, 10);
}

function diffCalendarDaysInclusive(startIso, endIso) {
    const [sy, sm, sd] = startIso.split('-').map(Number);
    const [ey, em, ed] = endIso.split('-').map(Number);
    const startUtc = Date.UTC(sy, sm - 1, sd);
    const endUtc = Date.UTC(ey, em - 1, ed);
    return Math.floor((endUtc - startUtc) / 86400000) + 1;
}

function clampToMaxThirtyDays(rawStart, rawEnd, fallbackEnd) {
    let endDate = toIsoDate(rawEnd) || fallbackEnd;
    let startDate = toIsoDate(rawStart);
    if (!startDate) {
        startDate = addCalendarDays(endDate, -(MAX_ATTENDANCE_RANGE_DAYS - 1));
    }
    if (startDate > endDate) {
        startDate = endDate;
    }
    const minAllowedStart = addCalendarDays(endDate, -(MAX_ATTENDANCE_RANGE_DAYS - 1));
    if (startDate < minAllowedStart) {
        startDate = minAllowedStart;
    }
    return { startDate, endDate };
}

function computeExceptionAttendanceSummary(startIso, endIso, absentDatesSet, holidayDatesSet) {
    if (!startIso || !endIso || startIso > endIso) {
        return {
            start_date: startIso || endIso,
            end_date: endIso || startIso,
            total_working_days: 0,
            present_days: 0,
            absent_days: 0,
            attendance_percentage: 100.0
        };
    }

    const [sy, sm, sd] = startIso.split('-').map(Number);
    const [ey, em, ed] = endIso.split('-').map(Number);
    const cur = new Date(Date.UTC(sy, sm - 1, sd));
    const end = new Date(Date.UTC(ey, em - 1, ed));

    let totalWorkingDays = 0;
    let presentDays = 0;
    let absentDays = 0;

    while (cur <= end) {
        const iso = cur.toISOString().substring(0, 10);
        const dayOfWeek = cur.getUTCDay();
        if (dayOfWeek !== 0 && !holidayDatesSet.has(iso)) {
            totalWorkingDays += 1;
            if (absentDatesSet.has(iso)) {
                absentDays += 1;
            } else {
                presentDays += 1;
            }
        }
        cur.setUTCDate(cur.getUTCDate() + 1);
    }

    const attendancePercentage =
        totalWorkingDays > 0 ? Number(((presentDays / totalWorkingDays) * 100).toFixed(1)) : 100.0;

    return {
        start_date: startIso,
        end_date: endIso,
        total_working_days: totalWorkingDays,
        present_days: presentDays,
        absent_days: absentDays,
        attendance_percentage: attendancePercentage
    };
}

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

const GET_ATTENDANCE_SQL = 'SELECT school.fn_get_attendance($1::VARCHAR, $2::BIGINT, $3::JSONB) AS result;';

export const handler = async (event) => {
    const method = (
        event.httpMethod ||
        event.requestContext?.http?.method ||
        'GET'
    ).toUpperCase();

    if (method === 'OPTIONS') {
        return respond(200, true, 'CORS preflight approved.');
    }

    const headers = event.headers || {};
    const queryParams = event.queryStringParameters || {};
    let body = {};

    if (event.body) {
        try {
            body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
        } catch {}
    }

    const orgId = extractOrgId(event, body);
    const orgValidation = await validateOrg(dbExecute, orgId);
    if (!orgValidation.valid) {
        return orgValidation.response;
    }

    let action = (queryParams.action || body.action || 'GET_DAILY_SHEET').toUpperCase();
    if (action === 'GET_HOLIDAY_LIST') {
        action = 'GET_HOLIDAYS';
    }
    const teacherId = Number(queryParams.teacher_id || body.teacher_id || headers['x-user-id'] || headers['X-User-Id'] || 0);
    const classId = queryParams.class_id || body.class_id || null;
    const requestedStudentId = queryParams.student_id || queryParams.studentId || body.student_id || null;
    const { isParent, parentId } = extractParentContext(event, body);

    if (isParent) {
        if (!parentId || parentId <= 0) {
            return respond(403, false, 'Unauthorized: Parent identity is required.');
        }
        if (action === 'GET_STUDENT_REPORT' || requestedStudentId) {
            if (!requestedStudentId || Number(requestedStudentId) <= 0) {
                return respond(400, false, 'student_id is required.');
            }
            const allowed = await validateParentStudentAccess(dbExecute, orgId, parentId, Number(requestedStudentId));
            if (!allowed) {
                return respond(403, false, 'Unauthorized: Requested student is not assigned to this parent.');
            }
        }
    }

    let assignment = null;
    let activeYear = null;

    // Validate active academic year and teacher assignment for class attendance
    if (action === 'GET_DAILY_SHEET') {
        activeYear = await getActiveAcademicYear(dbExecute, orgId);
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

        if (teacherId && classId) {
            assignment = await validateTeacherClassAssignment(dbExecute, orgId, activeYear.academic_year_id, teacherId, classId);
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
        }
    }

    const todayIso = toIsoDate(new Date());
    const requestedRange =
        action === 'GET_STUDENT_REPORT' || action === 'GET_HISTORY'
            ? clampToMaxThirtyDays(
                  queryParams.start_date || body.start_date,
                  queryParams.end_date || body.end_date,
                  todayIso
              )
            : null;

    const params = {
        ...queryParams,
        ...body,
        org_id: orgId,
        ...(requestedRange && {
            start_date: requestedRange.startDate,
            end_date: requestedRange.endDate
        }),
        ...(activeYear && { academic_year_id: activeYear.academic_year_id }),
        ...(assignment && {
            class_id: assignment.class_id,
            section_id: queryParams.section_id || queryParams.section || assignment.section,
            section: queryParams.section || assignment.section,
            academic_set_id: assignment.academic_set_id
        })
    };

    try {
        const result = await dbQuery(GET_ATTENDANCE_SQL, [action, orgId, JSON.stringify(params)]);
        if (!result) {
            return respond(404, false, 'No data found.');
        }

        // Enrich students with photos from school.admission_document if available
        if (result?.students && Array.isArray(result.students) && result.students.length > 0) {
            try {
                const sIds = result.students.map(s => Number(s.student_id)).filter(id => !isNaN(id) && id > 0);
                if (sIds.length > 0) {
                    const photoRows = await dbExecute(
                        `SELECT sm.student_id, doc.s3_key, adm.student_photo
                         FROM school.student_master sm
                         LEFT JOIN school.admission_application adm ON sm.admission_id = adm.id AND sm.org_id = adm.org_id
                         LEFT JOIN school.admission_document doc ON doc.admission_id = sm.admission_id AND doc.org_id = sm.org_id AND doc.document_type = 'Student Photo'
                         WHERE sm.org_id = $1 AND sm.student_id = ANY($2::BIGINT[])
                         ORDER BY doc.created_at DESC;`,
                        [orgId, sIds]
                    );
                    const photoList = Array.isArray(photoRows) ? photoRows : [];
                    if (photoList.length > 0) {
                        const photoMap = new Map();
                        photoList.forEach(p => {
                            if (!photoMap.has(Number(p.student_id))) {
                                let url = p.s3_key ? `https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/${p.s3_key}` : (p.student_photo || '');
                                if (url && !url.startsWith('http')) {
                                    url = `https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/${url}`;
                                }
                                if (url) photoMap.set(Number(p.student_id), url);
                            }
                        });
                        result.students = result.students.map(st => {
                            const photo = photoMap.get(Number(st.student_id));
                            return photo ? { ...st, student_photo: photo, avatar: photo } : st;
                        });
                    }
                }
            } catch (pErr) {
                console.warn('[school_get_attendance] Photo enrichment warning:', pErr.message);
            }
        }

        // Enrich student report with active academic year, holidays, 30-day window absent exceptions, and full-year summary
        if (action === 'GET_STUDENT_REPORT') {
            try {
                if (!activeYear) {
                    activeYear = await getActiveAcademicYear(dbExecute, orgId);
                }
                if (activeYear) {
                    result.academic_year = activeYear;
                }

                const defaultYearStart =
                    new Date().getMonth() >= 5
                        ? `${new Date().getFullYear()}-06-01`
                        : `${new Date().getFullYear() - 1}-06-01`;
                let academicStartDate = toIsoDate(activeYear?.start_date) || defaultYearStart;
                if (academicStartDate > todayIso) {
                    academicStartDate = todayIso;
                }

                let rangeEnd = requestedRange?.endDate || todayIso;
                if (rangeEnd > todayIso) {
                    rangeEnd = todayIso;
                }
                let rangeStart = requestedRange?.startDate || addCalendarDays(rangeEnd, -(MAX_ATTENDANCE_RANGE_DAYS - 1));
                if (rangeStart < academicStartDate) {
                    rangeStart = academicStartDate;
                }
                if (rangeStart > rangeEnd) {
                    rangeStart = rangeEnd;
                }

                const holidayRows = await dbExecute(
                    `SELECT id, holiday_name, holiday_type, TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date, description
                     FROM school.holiday_master
                     WHERE org_id = $1 AND is_deleted = FALSE
                     ORDER BY holiday_date ASC;`,
                    [orgId]
                );
                const allHolidays = Array.isArray(holidayRows) ? holidayRows : [];
                result.holidays = allHolidays.filter(
                    (h) => h.holiday_date >= rangeStart && h.holiday_date <= rangeEnd
                );

                const studentId = params.student_id
                    ? Number(params.student_id)
                    : (result?.students?.[0]?.student_id ? Number(result.students[0].student_id) : null);

                if (studentId) {
                    const targetYearId = params.academic_year_id || params.academic_id || activeYear?.academic_year_id || null;

                    // 1. Fetch only absent records within the requested <= 30-day window
                    const absentRows = await dbExecute(
                        `SELECT 
                            TO_CHAR(ah.attendance_date, 'YYYY-MM-DD') AS attendance_date,
                            COALESCE(ad.morning_status, 'ABSENT') AS morning_status,
                            COALESCE(ad.afternoon_status, 'ABSENT') AS afternoon_status,
                            'ABSENT' AS status,
                            COALESCE(ad.remarks, ad.morning_remarks, ad.afternoon_remarks, 'Absent') AS remarks
                         FROM school.attendance_details ad
                         JOIN school.attendance_header ah ON ah.id = ad.attendance_header_id AND ah.org_id = ad.org_id
                         WHERE ad.org_id = $1 
                           AND ad.student_id = $2::BIGINT
                           AND ($3::BIGINT IS NULL OR ah.academic_id IS NULL OR ah.academic_id = $3::BIGINT)
                           AND ah.attendance_date >= $4::DATE
                           AND ah.attendance_date <= $5::DATE
                           AND (ad.status_id = 2 OR ad.morning_status = 'ABSENT' OR ad.afternoon_status = 'ABSENT')
                           AND ad.is_deleted = FALSE
                           AND ah.is_deleted = FALSE
                         ORDER BY ah.attendance_date DESC;`,
                        [orgId, studentId, targetYearId ? Number(targetYearId) : null, rangeStart, rangeEnd]
                    );
                    const validAbsentList = Array.isArray(absentRows) ? absentRows : [];
                    result.absent_records = validAbsentList;

                    // 2. Compute full-year summary metrics (start_date -> today) without returning all historical rows
                    const summaryAbsentRows = await dbExecute(
                        `SELECT DISTINCT TO_CHAR(ah.attendance_date, 'YYYY-MM-DD') AS attendance_date
                         FROM school.attendance_details ad
                         JOIN school.attendance_header ah ON ah.id = ad.attendance_header_id AND ah.org_id = ad.org_id
                         WHERE ad.org_id = $1
                           AND ad.student_id = $2::BIGINT
                           AND ($3::BIGINT IS NULL OR ah.academic_id IS NULL OR ah.academic_id = $3::BIGINT)
                           AND ah.attendance_date >= $4::DATE
                           AND ah.attendance_date <= $5::DATE
                           AND (ad.status_id = 2 OR ad.morning_status = 'ABSENT' OR ad.afternoon_status = 'ABSENT')
                           AND ad.is_deleted = FALSE
                           AND ah.is_deleted = FALSE;`,
                        [orgId, studentId, targetYearId ? Number(targetYearId) : null, academicStartDate, todayIso]
                    );
                    const absentDateSet = new Set(
                        (Array.isArray(summaryAbsentRows) ? summaryAbsentRows : [])
                            .map((r) => r.attendance_date)
                            .filter(Boolean)
                    );
                    const holidayDateSet = new Set(allHolidays.map((h) => h.holiday_date).filter(Boolean));
                    result.summary = computeExceptionAttendanceSummary(
                        academicStartDate,
                        todayIso,
                        absentDateSet,
                        holidayDateSet
                    );

                    if (result.students && Array.isArray(result.students) && result.students.length > 0) {
                        result.students = result.students.map(st => {
                            if (Number(st.student_id) === studentId) {
                                return {
                                    ...st,
                                    absent_records: validAbsentList
                                };
                            }
                            return st;
                        });
                    }
                }

                const hasMore = rangeStart > academicStartDate;
                result.pagination = {
                    start_date: rangeStart,
                    end_date: rangeEnd,
                    earliest_date: academicStartDate,
                    days_count: diffCalendarDaysInclusive(rangeStart, rangeEnd),
                    max_days: MAX_ATTENDANCE_RANGE_DAYS,
                    has_more: hasMore,
                    next_end_date: hasMore ? addCalendarDays(rangeStart, -1) : null
                };
            } catch (extraErr) {
                console.warn('[school_get_attendance] Extra metadata warning:', extraErr.message);
            }
        }

        const isSuccess = result.success !== false;
        return respond(isSuccess ? 200 : 400, isSuccess, result.message || 'Data retrieved successfully.', result);
    } catch (err) {
        console.error('[school_get_attendance] Error:', err);
        return respond(500, false, 'Internal database query error.', null, { details: err.message });
    }
};
