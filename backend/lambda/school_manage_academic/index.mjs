/**
 * File: index.mjs
 * Lambda: school_manage_academic
 * Runtime: Node.js 22.x — ES Modules
 * Description: Unified AWS Lambda handler for all Academic Management write actions.
 */

import { dbExecute, dbQueryRaw, dbTransaction } from './db.mjs';
import { validateOrg, extractOrgId } from './orgValidator.mjs';
import { notifyExamPublished, notifyReportCardPublished } from './notificationService.mjs';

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

const MANAGE_ACADEMIC_SQL = `
    CALL school.sp_manage_academic(
        $1::VARCHAR,
        $2::BIGINT,
        $3::JSONB,
        $4::BIGINT,
        NULL
    );
`;

function computeMarksGrade(scoredMarks, maxMarks, isAbsent) {
    if (isAbsent) return 'AB';
    const pct = maxMarks > 0 ? (scoredMarks / maxMarks) * 100 : 0;
    if (pct >= 90) return 'A+';
    if (pct >= 80) return 'A';
    if (pct >= 70) return 'B+';
    if (pct >= 60) return 'B';
    if (pct >= 50) return 'C';
    if (pct >= 35) return 'D';
    return 'F';
}

/**
 * Fallback marks-entry handler aligned with school.subject_teacher_assignment
 * when a legacy database procedure still references academic_subject_teacher.
 */
async function saveStudentMarksUsingSubjectAssignment(orgId, body, userId) {
    const examId = Number(body.exam_id);
    if (!examId || examId <= 0) {
        return { success: false, error_code: 'ERR_EXAM_ID_REQUIRED', message: 'exam_id is required for marks entry.' };
    }

    const reqTeacherId = Number(body.teacher_id || body.user_id || 0);

    return dbTransaction(orgId, async (client) => {
        const examRes = await client.query(
            `SELECT ex.max_marks, ex.teacher_id, ex.academic_set_id, ex.subject_name, s.class_teacher_id
             FROM school.academic_exam ex
             JOIN school.academic_set s ON s.academic_set_id = ex.academic_set_id AND s.org_id = ex.org_id
             WHERE ex.exam_id = $1::BIGINT AND ex.org_id = $2::BIGINT AND ex.is_deleted = FALSE
             LIMIT 1;`,
            [examId, orgId]
        );

        if (!examRes.rows || examRes.rows.length === 0) {
            return { success: false, error_code: 'ERR_EXAM_NOT_FOUND', message: 'Exam not found for this organization.' };
        }

        const exam = examRes.rows[0];
        if (reqTeacherId > 0) {
            const isExamTeacher = Number(exam.teacher_id || 0) === reqTeacherId;
            const isClassTeacher = Number(exam.class_teacher_id || 0) === reqTeacherId;

            if (!isExamTeacher && !isClassTeacher) {
                const assignRes = await client.query(
                    `SELECT 1 FROM school.subject_teacher_assignment sta
                     WHERE sta.org_id = $1::BIGINT
                       AND sta.academic_set_id = $2::BIGINT
                       AND sta.teacher_id = $3::BIGINT
                       AND LOWER(TRIM(sta.subject_name)) = LOWER(TRIM($4::VARCHAR))
                       AND sta.is_deleted = FALSE
                       AND COALESCE(UPPER(sta.status), 'ACTIVE') = 'ACTIVE'
                     LIMIT 1;`,
                    [orgId, exam.academic_set_id, reqTeacherId, exam.subject_name]
                );

                if (!assignRes.rows || assignRes.rows.length === 0) {
                    return {
                        success: false,
                        error_code: 'ERR_UNAUTHORIZED',
                        message: 'Unauthorized: You are only allowed to enter marks for subjects assigned to you.'
                    };
                }
            }
        }

        const maxMarks = Number(exam.max_marks || 100);
        const marksItems = Array.isArray(body.marks) ? body.marks : [];
        let savedCount = 0;

        for (const item of marksItems) {
            const studentId = Number(item.student_id);
            if (!studentId) continue;

            const isAbsent = Boolean(item.is_absent);
            const scoredMarks = isAbsent ? 0 : Number(item.scored_marks ?? 0);
            const grade = (item.grade && String(item.grade).trim()) || computeMarksGrade(scoredMarks, maxMarks, isAbsent);
            const remarks = item.remarks ?? null;

            await client.query(
                `INSERT INTO school.student_exam_marks (
                    org_id, exam_id, student_id, scored_marks, is_absent, grade, remarks, created_by, updated_by
                 ) VALUES (
                    $1::BIGINT, $2::BIGINT, $3::BIGINT, $4::NUMERIC, $5::BOOLEAN, $6::VARCHAR, $7::TEXT, $8::BIGINT, $8::BIGINT
                 )
                 ON CONFLICT (org_id, exam_id, student_id)
                 DO UPDATE SET
                    scored_marks = EXCLUDED.scored_marks,
                    is_absent = EXCLUDED.is_absent,
                    grade = EXCLUDED.grade,
                    remarks = EXCLUDED.remarks,
                    is_deleted = FALSE,
                    updated_at = CURRENT_TIMESTAMP,
                    updated_by = $8::BIGINT;`,
                [orgId, examId, studentId, scoredMarks, isAbsent, grade, remarks, userId]
            );
            savedCount++;
        }

        await client.query(
            `UPDATE school.academic_exam
             SET status = 'EVALUATED', updated_at = CURRENT_TIMESTAMP, updated_by = $3::BIGINT
             WHERE exam_id = $1::BIGINT AND org_id = $2::BIGINT;`,
            [examId, orgId, userId]
        );

        return {
            success: true,
            message: `Marks saved for ${savedCount} student(s).`,
            data: { exam_id: examId, saved_count: savedCount }
        };
    });
}

export const handler = async (event) => {
    const method = (
        event.httpMethod ||
        event.requestContext?.http?.method ||
        'POST'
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
    const orgId = extractOrgId(event, body);
    const orgValidation = await validateOrg(dbQueryRaw, orgId);
    if (!orgValidation.valid) {
        return orgValidation.response;
    }

    // Ensure body contains org_id
    body.org_id = orgId;

    const rawUserId =
        headers['x-user-id'] ||
        headers['X-User-Id'] ||
        headers['teacher_id'] ||
        body.user_id ||
        body.teacher_id ||
        event.requestContext?.authorizer?.claims?.['custom:user_id'] ||
        0;
    const parsedUserId = Number(rawUserId);
    const userId = !Number.isNaN(parsedUserId) && parsedUserId > 0 ? parsedUserId : 0;

    const action = (body.action || event.queryStringParameters?.action || '').toUpperCase();
    if (!action) {
        return respond(400, false, 'action is required');
    }

    // ==================== REQUIRED FIELD VALIDATION ====================
    if (action === 'CREATE_YEAR') {
        if (!body.year_name && !body.academic_year_name) {
            return respond(400, false, 'academic_year_name is required');
        }
    } else if (action === 'UPDATE_YEAR') {
        if (!body.academic_year_id) {
            return respond(400, false, 'academic_year_id is required');
        }
    } else if (action === 'ACTIVATE_YEAR' || action === 'CLOSE_YEAR' || action === 'DELETE_YEAR') {
        if (!body.academic_year_id) {
            return respond(400, false, 'academic_year_id is required');
        }
    } else if (action === 'CREATE_SET') {
        if (!body.academic_year_id) {
            return respond(400, false, 'academic_year_id is required');
        }
        if (!body.class_id) {
            return respond(400, false, 'class_id is required');
        }
        if (!body.section && !body.academic_set_name) {
            return respond(400, false, 'section is required');
        }
    } else if (action === 'UPDATE_SET' || action === 'DELETE_SET') {
        if (!body.academic_set_id) {
            return respond(400, false, 'academic_set_id is required');
        }
    } else if (action === 'ASSIGN_CLASS_TEACHER') {
        if (!body.academic_set_id) {
            return respond(400, false, 'academic_set_id is required');
        }
        if (body.class_teacher_id === undefined && body.teacher_id === undefined) {
            return respond(400, false, 'class_teacher_id is mandatory');
        }
        if (!body.subject_name && !body.class_teacher_subject_name) {
            return respond(400, false, 'subject_name is mandatory for Class Teacher assignment');
        }
        if (body.periods_per_week === undefined && body.class_teacher_periods_per_week === undefined) {
            return respond(400, false, 'periods_per_week is mandatory');
        }
    } else if (action === 'ASSIGN_SUBJECT_TEACHER') {
        if (!body.academic_set_id) {
            return respond(400, false, 'academic_set_id is required');
        }
        if (!body.teacher_id) {
            return respond(400, false, 'teacher_id is required');
        }
        if (!body.subject_name && !body.subject_id) {
            return respond(400, false, 'subject_name is required');
        }
        if (body.periods_per_week === undefined) {
            return respond(400, false, 'periods_per_week is required');
        }
    } else if (action === 'REMOVE_SUBJECT_TEACHER') {
        if (!body.assignment_id) {
            return respond(400, false, 'assignment_id is required');
        }
    } else if (action === 'ENROLL_STUDENT') {
        if (!body.student_id) {
            return respond(400, false, 'student_id is required');
        }
        if (!body.academic_set_id) {
            return respond(400, false, 'academic_set_id is required');
        }
    } else if (action === 'BULK_ENROLL_STUDENTS') {
        if (!body.academic_set_id) {
            return respond(400, false, 'academic_set_id is required');
        }
        if (!body.students || !Array.isArray(body.students) || body.students.length === 0) {
            return respond(400, false, 'students is required');
        }
    } else if (action === 'PROMOTE_STUDENTS') {
        if (!body.from_set_id) {
            return respond(400, false, 'from_set_id is required');
        }
        if (!body.to_set_id) {
            return respond(400, false, 'to_set_id is required');
        }
        if (!body.target_academic_year_id) {
            return respond(400, false, 'target_academic_year_id is required');
        }
        if (!body.students || !Array.isArray(body.students) || body.students.length === 0) {
            return respond(400, false, 'students is required');
        }
    } else if (action === 'CREATE_CALENDAR_EVENT') {
        if (!body.academic_year_id) {
            return respond(400, false, 'academic_year_id is required');
        }
        if (!body.title) {
            return respond(400, false, 'title is required');
        }
    } else if (action === 'CREATE_EXAM') {
        if (!body.exam_name) {
            return respond(400, false, 'exam_name is required');
        }
        if (!body.academic_set_id && !body.class_id) {
            return respond(400, false, 'academic_set_id or class_id is required');
        }
        if (!body.subjects && !body.subject_name && !body.subject_id) {
            return respond(400, false, 'subject_name or subjects array is required');
        }
    } else if (action === 'SAVE_STUDENT_MARKS') {
        if (!body.exam_id) {
            return respond(400, false, 'exam_id is required');
        }
        if (!body.marks || !Array.isArray(body.marks)) {
            return respond(400, false, 'marks is required');
        }
        const parsedTeacherId = Number(body.teacher_id);
        if (!Number.isNaN(parsedTeacherId) && parsedTeacherId > 0) {
            body.teacher_id = parsedTeacherId;
        } else if (userId > 0) {
            body.teacher_id = userId;
        } else {
            delete body.teacher_id;
        }
    } else if (action === 'PUBLISH_EXAM_MARKS' || action === 'SUBMIT_EXAM_MARKS' || action === 'PUBLISH_EXAM') {
        if (!body.exam_id && !(body.academic_set_id && body.exam_name)) {
            return respond(400, false, 'exam_id (or academic_set_id and exam_name) is required');
        }
    } else if (action === 'CREATE_TERM') {
        if (!body.academic_year_id) {
            return respond(400, false, 'academic_year_id is required');
        }
        if (!body.term_name) {
            return respond(400, false, 'term_name is required');
        }
    } else if (action === 'UPDATE_TERM' || action === 'TOGGLE_TERM_STATUS' || action === 'DELETE_TERM') {
        if (!body.term_id) {
            return respond(400, false, 'term_id is required');
        }
    } else if (action === 'GENERATE_REPORT_CARDS' || action === 'PUBLISH_REPORT_CARDS') {
        if (!body.academic_year_id || !body.academic_set_id || !body.term_id) {
            return respond(400, false, 'academic_year_id, academic_set_id, and term_id are required');
        }
    } else if (action === 'UPDATE_ORGANIZATION_DETAILS') {
        if (!orgId) {
            return respond(400, false, 'org_id is required');
        }
    } else if (action === 'SAVE_TIMETABLE') {
        if (!body.academic_set_id) {
            return respond(400, false, 'academic_set_id is required');
        }
        if (!body.periods || !Array.isArray(body.periods)) {
            return respond(400, false, 'periods array is required');
        }
    } else if (action === 'COPY_TIMETABLE') {
        if (!body.source_academic_set_id && !body.source_set_id) {
            return respond(400, false, 'source_academic_set_id is required');
        }
        if (!body.target_academic_set_id && !body.target_set_id) {
            return respond(400, false, 'target_academic_set_id is required');
        }
    } else if (action === 'DELETE_TIMETABLE') {
        if (!body.timetable_id && !body.academic_set_id) {
            return respond(400, false, 'timetable_id or academic_set_id is required');
        }
    }

    try {
        const values = [
            action,
            orgId,
            JSON.stringify(body),
            userId
        ];

        let result = await dbExecute(MANAGE_ACADEMIC_SQL, values, orgId);

        if (
            action === 'SAVE_STUDENT_MARKS' &&
            !result?.success &&
            String(result?.message || '').includes('academic_subject_teacher')
        ) {
            console.warn('[school_manage_academic] Falling back to subject_teacher_assignment marks save due to legacy SP reference.');
            result = await saveStudentMarksUsingSubjectAssignment(orgId, body, userId);
        }

        if (!result?.success) {
            return respond(400, false,
                result?.message || 'Failed to process academic request.',
                null,
                { code: result?.error_code || 'ERR_OPERATION_FAILED' }
            );
        }

        // Trigger Exam Published Notification to Parents (only when published, not draft marks save)
        if (action === 'PUBLISH_EXAM_MARKS' || action === 'SUBMIT_EXAM_MARKS' || action === 'PUBLISH_EXAM') {
            try {
                await notifyExamPublished(
                    {
                        org_id: orgId,
                        exam_id: body.exam_id || result?.data?.exam_id,
                        exam_name: body.exam_name || result?.data?.exam_name,
                        academic_set_id: body.academic_set_id || result?.data?.academic_set_id,
                        publish_all_subjects: Boolean(body.publish_all_subjects ?? result?.data?.publish_all_subjects),
                        teacher_id: userId
                    },
                    dbExecute,
                    dbQueryRaw
                );
            } catch (notifErr) {
                console.warn('[school_manage_academic] Exam published notification dispatch warning:', notifErr.message);
            }
        }

        // Trigger Report Card Published Notification to Parents
        if (action === 'PUBLISH_REPORT_CARDS') {
            try {
                await notifyReportCardPublished(
                    {
                        org_id: orgId,
                        academic_year_id: body.academic_year_id,
                        academic_set_id: body.academic_set_id,
                        term_id: body.term_id,
                        term_name: result?.data?.term_name || body.term_name || 'Term',
                        published_by: userId
                    },
                    dbExecute,
                    dbQueryRaw
                );
            } catch (notifErr) {
                console.warn('[school_manage_academic] Report card notification dispatch warning:', notifErr.message);
            }
        }

        return respond(200, true, result.message, result.data || null);

    } catch (err) {
        console.error('[school_manage_academic] Error:', err);
        return respond(500, false, 'Internal server error processing academic action.', null, { details: err.message });
    }
};
