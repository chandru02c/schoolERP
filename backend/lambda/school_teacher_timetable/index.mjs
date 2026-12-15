/**
 * File: index.mjs
 * Lambda: school_teacher_timetable
 * Runtime: Node.js 22.x — ES Modules
 * Description: Teacher Timetable & Today Schedule API for School ERP Mobile.
 *
 * Requirements:
 * - Fetch timetable based on: org_id, academy_id, teacher_id, selected class (if applicable)
 * - Returns timetable periods accurately formatted for the mobile timetable and home schedule.
 */

import { dbExecute } from './db.mjs';
import {
    validateOrg,
    extractOrgId,
    extractParentContext,
    validateParentStudentAccess,
    getActiveAcademicYear,
    validateTeacherClassAssignment,
    createStandardErrorResponse
} from './orgValidator.mjs';

const CORS_HEADERS = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, org_id, Org_Id, ORG_ID, x-user-id, X-User-Id, Accept, Origin, X-Requested-With'
};

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DEFAULT_SLOTS = [
    { periodNumber: 1, time: '09:00 AM - 09:45 AM', color: '#FF6B35' },
    { periodNumber: 2, time: '09:50 AM - 10:35 AM', color: '#3B82F6' },
    { periodNumber: 3, time: '10:50 AM - 11:35 AM', color: '#10B981' },
    { periodNumber: 4, time: '11:40 AM - 12:25 PM', color: '#8B5CF6' },
    { periodNumber: 5, time: '01:15 PM - 02:00 PM', color: '#F59E0B' },
    { periodNumber: 6, time: '02:05 PM - 02:50 PM', color: '#EC4899' },
];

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

export const handler = async (event) => {
    const method = (event.httpMethod || event.requestContext?.http?.method || 'GET').toUpperCase();
    if (method === 'OPTIONS') return respond(200, true, 'CORS preflight approved.');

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

    const { isParent, parentId } = extractParentContext(event, body);
    const requestedStudentId = Number(queryParams.student_id || queryParams.studentId || 0);
    const isStudentView = isParent || Boolean(requestedStudentId) || queryParams.for_student === 'true' || queryParams.role === 'parent';

    const teacherId = isStudentView ? 0 : Number(
        queryParams.teacher_id ||
        queryParams.teacherId ||
        headers['x-user-id'] ||
        headers['X-User-Id'] ||
        0
    );

    let classIdFilter = queryParams.class_id || queryParams.classId || queryParams.academic_set_id || null;
    const requestedDay = queryParams.day || null;
    const isTodayOnly = queryParams.today === 'true' || queryParams.action === 'TODAY_SCHEDULE';

    if (isParent) {
        if (!parentId || parentId <= 0) {
            return respond(403, false, 'Unauthorized: Parent identity is required.');
        }
        if (requestedStudentId > 0) {
            const allowed = await validateParentStudentAccess(dbExecute, orgId, parentId, requestedStudentId);
            if (!allowed) {
                return respond(403, false, 'Unauthorized: Requested student is not assigned to this parent.');
            }
        }
    }

    if (!teacherId && !classIdFilter && !requestedStudentId) {
        return respond(400, false, 'teacher_id, student_id, or class_id/academic_set_id is required.');
    }

    const workingDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const timetableByDay = {};

    try {
        const activeYear = await getActiveAcademicYear(dbExecute, orgId);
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

        const academicYearId = Number(queryParams.academy_id || queryParams.academic_year_id || activeYear.academic_year_id);

        // If student_id was provided, resolve their enrolled academic_set_id for the academic year
        if (requestedStudentId > 0) {
            const setRows = await dbExecute(
                `SELECT se.academic_set_id
                 FROM school.student_enrollment se
                 WHERE se.org_id = $1 AND se.student_id = $2 AND se.academic_year_id = $3 AND se.is_deleted = FALSE
                   AND UPPER(COALESCE(se.status, 'ENROLLED')) IN ('ACTIVE', 'ENROLLED')
                 ORDER BY se.enrollment_date DESC, se.enrollment_id DESC
                 LIMIT 1;`,
                [orgId, requestedStudentId, academicYearId]
            );
            if (setRows && setRows.length > 0 && setRows[0].academic_set_id) {
                classIdFilter = String(setRows[0].academic_set_id);
            }
        }

        let validatedAssignment = null;
        // Verify class assignment if classIdFilter and teacherId are both provided
        if (teacherId && classIdFilter && classIdFilter !== 'all' && classIdFilter !== '') {
            validatedAssignment = await validateTeacherClassAssignment(dbExecute, orgId, academicYearId, teacherId, classIdFilter);
            if (!validatedAssignment) {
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

        // First check if actual timetable is configured in school.timetable_detail
        let ttQuery = `
            SELECT
                td.period_id,
                td.day_of_week,
                td.period_number,
                td.start_time,
                td.end_time,
                td.subject_name,
                td.subject_code,
                td.teacher_id,
                COALESCE(t.full_name, TRIM(CONCAT(t.first_name, ' ', t.last_name)), 'Faculty') AS teacher_name,
                tm.academic_set_id,
                s.class_id,
                s.section,
                COALESCE(td.room_number, s.room_number, 'Room ' || s.class_id) AS room_number,
                COALESCE(cm.class_name, 'Class ' || s.class_id) AS class_name,
                COALESCE(td.color, '#3B82F6') AS color
            FROM school.timetable_detail td
            JOIN school.timetable_master tm ON td.timetable_id = tm.timetable_id AND td.org_id = tm.org_id
            JOIN school.academic_set s ON tm.academic_set_id = s.academic_set_id AND tm.org_id = s.org_id
            LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
            LEFT JOIN school.teacher_details t ON td.teacher_id = t.teacher_id AND td.org_id = t.org_id
            WHERE td.org_id = $1
              AND tm.academic_year_id = $2
              AND tm.is_active = TRUE
              AND tm.is_deleted = FALSE
              AND td.is_deleted = FALSE
        `;
        const ttParams = [orgId, academicYearId];

        if (teacherId > 0 && !queryParams.student_id && queryParams.for_student !== 'true' && queryParams.role !== 'parent') {
            ttQuery += ` AND td.teacher_id = $${ttParams.length + 1}`;
            ttParams.push(teacherId);
        }

        if (validatedAssignment) {
            ttQuery += ` AND (s.academic_set_id = $${ttParams.length + 1} OR s.class_id = $${ttParams.length + 2})`;
            ttParams.push(Number(validatedAssignment.academic_set_id), Number(validatedAssignment.class_id));
        } else if (classIdFilter && classIdFilter !== 'all' && classIdFilter !== '') {
            const cleanClassId = String(classIdFilter).match(/\d+/)?.[0] || String(classIdFilter);
            ttQuery += ` AND (s.class_id::TEXT = $${ttParams.length + 1} OR s.academic_set_id::TEXT = $${ttParams.length + 1} OR s.class_id::TEXT = $${ttParams.length + 2} OR s.academic_set_id::TEXT = $${ttParams.length + 2})`;
            ttParams.push(String(classIdFilter), String(cleanClassId));
        }

        ttQuery += ` ORDER BY td.period_number`;
        const ttRows = await dbExecute(ttQuery, ttParams);

        // const workingDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        // const timetableByDay = {};
        workingDays.forEach(day => { timetableByDay[day] = []; });

        if (ttRows && ttRows.length > 0) {
            ttRows.forEach(r => {
                const day = r.day_of_week;
                if (!timetableByDay[day]) timetableByDay[day] = [];
                timetableByDay[day].push({
                    id: `period-${r.period_id}`,
                    periodId: r.period_id,
                    periodNumber: r.period_number,
                    subject: r.subject_name,
                    subjectCode: r.subject_code,
                    className: `${r.class_name} - ${r.section}`,
                    classId: String(r.class_id),
                    academic_set_id: String(r.academic_set_id),
                    section: r.section,
                    teacherName: r.teacher_name,
                    teacherId: r.teacher_id,
                    room: r.room_number,
                    time: r.start_time && r.end_time ? `${r.start_time} - ${r.end_time}` : `Period ${r.period_number}`,
                    startTime: r.start_time,
                    endTime: r.end_time,
                    color: r.color,
                    day: day
                });
            });

            // Sort each day
            workingDays.forEach(day => {
                timetableByDay[day].sort((a, b) => a.periodNumber - b.periodNumber);
            });

            const todayName = DAYS_OF_WEEK[new Date().getDay()] || 'Monday';
            const effectiveToday = workingDays.includes(todayName) ? todayName : 'Monday';

            if (isTodayOnly) {
                return respond(200, true, "Today's schedule retrieved successfully.", {
                    day: effectiveToday,
                    periods: timetableByDay[effectiveToday] || []
                });
            }

            if (requestedDay && timetableByDay[requestedDay]) {
                return respond(200, true, `${requestedDay} schedule retrieved successfully.`, {
                    day: requestedDay,
                    periods: timetableByDay[requestedDay]
                });
            }

            return respond(200, true, 'Weekly timetable retrieved successfully.', {
                today: effectiveToday,
                todaySchedule: timetableByDay[effectiveToday] || [],
                weeklyTimetable: timetableByDay
            });
        }

        if (isStudentView) {
            return respond(200, true, 'No configured timetable found for this class.', {
                today: DAYS_OF_WEEK[new Date().getDay()] || 'Monday',
                todaySchedule: [],
                weeklyTimetable: timetableByDay
            });
        }

        // Query assignments for teacher or specific class (fallback if no timetable saved yet)
        let query = `
            SELECT
                a.assignment_id,
                a.academic_set_id,
                a.subject_name,
                a.subject_code,
                a.periods_per_week,
                a.teacher_id,
                COALESCE(td.full_name, TRIM(CONCAT(td.first_name, ' ', td.last_name)), 'Faculty') AS teacher_name,
                s.class_id,
                s.section,
                s.room_number,
                COALESCE(cm.class_name, 'Class ' || s.class_id) AS class_name
            FROM school.subject_teacher_assignment a
            JOIN school.academic_set s ON a.academic_set_id = s.academic_set_id AND a.org_id = s.org_id
            LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
            LEFT JOIN school.teacher_details td ON a.teacher_id = td.teacher_id AND a.org_id = td.org_id
            WHERE a.org_id = $1
              AND a.academic_year_id = $2
              AND a.is_deleted = FALSE
              AND a.status = 'ACTIVE'
              AND s.is_deleted = FALSE
              AND s.status = 'ACTIVE'
        `;
        const params = [orgId, academicYearId];

        if (teacherId > 0 && !queryParams.student_id && queryParams.for_student !== 'true' && queryParams.role !== 'parent') {
            query += ` AND a.teacher_id = $${params.length + 1}`;
            params.push(teacherId);
        }

        if (validatedAssignment) {
            query += ` AND (s.academic_set_id = $${params.length + 1} OR s.class_id = $${params.length + 2})`;
            params.push(Number(validatedAssignment.academic_set_id), Number(validatedAssignment.class_id));
        } else if (classIdFilter && classIdFilter !== 'all' && classIdFilter !== '') {
            const cleanClassId = String(classIdFilter).match(/\d+/)?.[0] || String(classIdFilter);
            query += ` AND (s.class_id::TEXT = $${params.length + 1} OR s.academic_set_id::TEXT = $${params.length + 1} OR s.class_id::TEXT = $${params.length + 2} OR s.academic_set_id::TEXT = $${params.length + 2})`;
            params.push(String(classIdFilter), String(cleanClassId));
        }

        const rows = await dbExecute(query, params);

        // Build week timetable
        // const workingDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        // const timetableByDay = {};

        workingDays.forEach((dayName, dayIndex) => {
            const dayPeriods = [];
            if (rows && rows.length > 0) {
                // Distribute assigned subjects across slots
                rows.forEach((r, idx) => {
                    const slot = DEFAULT_SLOTS[(idx + dayIndex) % DEFAULT_SLOTS.length];
                    dayPeriods.push({
                        id: `period-${r.academic_set_id}-${slot.periodNumber}-${dayName}`,
                        periodNumber: slot.periodNumber,
                        subject: r.subject_name,
                        subjectCode: r.subject_code,
                        className: `${r.class_name} - ${r.section}`,
                        classId: String(r.class_id),
                        academic_set_id: String(r.academic_set_id),
                        section: r.section,
                        teacherName: r.teacher_name,
                        room: r.room_number || `Room ${100 + Number(r.class_id || 1)}`,
                        time: slot.time,
                        color: slot.color,
                        day: dayName
                    });
                });
            }

            // Sort periods by periodNumber
            dayPeriods.sort((a, b) => a.periodNumber - b.periodNumber);
            timetableByDay[dayName] = dayPeriods;
        });

        const todayName = DAYS_OF_WEEK[new Date().getDay()] || 'Monday';
        const effectiveToday = workingDays.includes(todayName) ? todayName : 'Monday';

        if (!rows || rows.length === 0) {
            return respond(200, true, 'No Records Found.', {
                today: effectiveToday,
                todaySchedule: [],
                weeklyTimetable: timetableByDay
            });
        }

        if (isTodayOnly) {
            return respond(200, true, "Today's schedule retrieved successfully.", {
                day: effectiveToday,
                periods: timetableByDay[effectiveToday] || []
            });
        }

        if (requestedDay && timetableByDay[requestedDay]) {
            return respond(200, true, `${requestedDay} schedule retrieved successfully.`, {
                day: requestedDay,
                periods: timetableByDay[requestedDay]
            });
        }

        return respond(200, true, 'Weekly timetable retrieved successfully.', {
            today: effectiveToday,
            todaySchedule: timetableByDay[effectiveToday] || [],
            weeklyTimetable: timetableByDay
        });

    } catch (err) {
        console.error('[school_teacher_timetable] Error:', err);
        return respond(500, false, 'Internal server error while fetching timetable.', null, { details: err.message });
    }
};
