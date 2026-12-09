-- =============================================================================
-- File: backend/database/functions/fn_get_academic.sql
-- Description: Unified query function for Academic Management Module.
-- Schema: school
-- Actions:
--   - GET_YEARS
--   - GET_ACTIVE_YEAR
--   - GET_SETS
--   - GET_SET_DETAILS
--   - GET_ENROLLED_STUDENTS
--   - GET_STUDENT_ACADEMIC_HISTORY
--   - GET_TEACHER_ASSIGNMENTS
--   - GET_CALENDAR
--   - GET_EXAMS
--   - GET_EXAM_MARKS
--   - GET_DASHBOARD_STATS
-- Multi-Tenancy: Filtered by org_id.
-- =============================================================================

CREATE OR REPLACE FUNCTION school.fn_get_academic(
    p_action VARCHAR,
    p_org_id BIGINT,
    p_academic_year_id BIGINT DEFAULT NULL,
    p_academic_set_id BIGINT DEFAULT NULL,
    p_teacher_id BIGINT DEFAULT NULL,
    p_student_id BIGINT DEFAULT NULL,
    p_exam_id BIGINT DEFAULT NULL,
    p_params JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
COST 100
VOLATILE PARALLEL UNSAFE
AS $BODY$
DECLARE
    v_action VARCHAR;
    v_active_year RECORD;
    v_data JSONB := '[]'::jsonb;
    v_extra JSONB := NULL;
    v_target_year_id BIGINT;
BEGIN
    v_action := UPPER(TRIM(COALESCE(p_action, 'GET_YEARS')));

    -- Validate Tenant
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (org_id) is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
    END IF;

    -- Helper: resolve active academic year if not provided
    IF p_academic_year_id IS NOT NULL AND p_academic_year_id > 0 THEN
        v_target_year_id := p_academic_year_id;
    ELSE
        SELECT academic_year_id INTO v_target_year_id
        FROM school.academic_year
        WHERE org_id = p_org_id AND status = 'ACTIVE' AND is_deleted = FALSE
        ORDER BY start_date DESC LIMIT 1;
    END IF;

    -- =========================================================================
    -- 1. GET_YEARS
    -- =========================================================================
    IF v_action = 'GET_YEARS' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'academic_year_id', y.academic_year_id,
                'org_id', y.org_id,
                'year_name', y.year_name,
                'start_date', y.start_date,
                'end_date', y.end_date,
                'status', y.status,
                'is_active', y.is_active,
                'description', y.description,
                'sets_count', (SELECT COUNT(*) FROM school.academic_set s WHERE s.academic_year_id = y.academic_year_id AND s.org_id = y.org_id AND s.is_deleted = FALSE),
                'enrolled_students_count', (SELECT COUNT(*) FROM school.student_enrollment e WHERE e.academic_year_id = y.academic_year_id AND e.org_id = y.org_id AND e.is_deleted = FALSE),
                'created_at', y.created_at,
                'updated_at', y.updated_at
            ) ORDER BY y.start_date DESC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.academic_year y
        WHERE y.org_id = p_org_id AND y.is_deleted = FALSE;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 2. GET_ACTIVE_YEAR
    -- =========================================================================
    ELSIF v_action = 'GET_ACTIVE_YEAR' THEN
        SELECT jsonb_build_object(
            'academic_year_id', y.academic_year_id,
            'org_id', y.org_id,
            'year_name', y.year_name,
            'start_date', y.start_date,
            'end_date', y.end_date,
            'status', y.status,
            'is_active', y.is_active,
            'description', y.description,
            'sets_count', (SELECT COUNT(*) FROM school.academic_set s WHERE s.academic_year_id = y.academic_year_id AND s.org_id = y.org_id AND s.is_deleted = FALSE),
            'enrolled_students_count', (SELECT COUNT(*) FROM school.student_enrollment e WHERE e.academic_year_id = y.academic_year_id AND e.org_id = y.org_id AND e.is_deleted = FALSE)
        )
        INTO v_data
        FROM school.academic_year y
        WHERE y.org_id = p_org_id AND y.is_active = TRUE AND y.is_deleted = FALSE
        LIMIT 1;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', COALESCE(v_data, 'null'::jsonb),
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 3. GET_SETS
    -- =========================================================================
    ELSIF v_action = 'GET_SETS' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'academic_set_id', s.academic_set_id,
                'org_id', s.org_id,
                'academic_year_id', s.academic_year_id,
                'year_name', y.year_name,
                'class_id', s.class_id,
                'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                'section', s.section,
                'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
                'class_teacher_id', s.class_teacher_id,
                'class_teacher_name', COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))),
                'class_teacher_code', td.teacher_code,
                'room_number', s.room_number,
                'capacity', s.capacity,
                'status', s.status,
                'enrolled_count', (SELECT COUNT(*) FROM school.student_enrollment e WHERE e.academic_set_id = s.academic_set_id AND e.org_id = s.org_id AND e.is_deleted = FALSE),
                'subject_teachers_count', (SELECT COUNT(*) FROM school.subject_teacher_assignment a WHERE a.academic_set_id = s.academic_set_id AND a.org_id = s.org_id AND a.is_deleted = FALSE),
                'created_at', s.created_at
            ) ORDER BY cm.class_name ASC, s.section ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.academic_set s
        JOIN school.academic_year y ON s.academic_year_id = y.academic_year_id AND s.org_id = y.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.teacher_details td ON s.class_teacher_id = td.teacher_id AND s.org_id = td.org_id
        WHERE s.org_id = p_org_id
          AND s.is_deleted = FALSE
          AND (v_target_year_id IS NULL OR s.academic_year_id = v_target_year_id)
          AND (p_teacher_id IS NULL OR s.class_teacher_id = p_teacher_id OR EXISTS (
              SELECT 1 FROM school.subject_teacher_assignment sta 
              WHERE sta.academic_set_id = s.academic_set_id AND sta.teacher_id = p_teacher_id AND sta.org_id = s.org_id AND sta.is_deleted = FALSE
          ));

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'academic_year_id', v_target_year_id,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 4. GET_SET_DETAILS
    -- =========================================================================
    ELSIF v_action = 'GET_SET_DETAILS' THEN
        IF p_academic_set_id IS NULL OR p_academic_set_id <= 0 THEN
            RETURN jsonb_build_object('success', FALSE, 'error_code', 'ERR_SET_ID_REQUIRED', 'message', 'academic_set_id is required.', 'timestamp', CURRENT_TIMESTAMP);
        END IF;

        SELECT jsonb_build_object(
            'academic_set_id', s.academic_set_id,
            'org_id', s.org_id,
            'academic_year_id', s.academic_year_id,
            'year_name', y.year_name,
            'class_id', s.class_id,
            'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
            'section', s.section,
            'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
            'class_teacher_id', s.class_teacher_id,
            'class_teacher_name', COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))),
            'class_teacher_code', td.teacher_code,
            'room_number', s.room_number,
            'capacity', s.capacity,
            'status', s.status,
            'subject_teachers', (
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'assignment_id', a.assignment_id,
                        'subject_name', a.subject_name,
                        'subject_code', a.subject_code,
                        'teacher_id', a.teacher_id,
                        'teacher_name', COALESCE(t.full_name, TRIM(CONCAT(COALESCE(t.first_name, ''), ' ', COALESCE(t.last_name, '')))),
                        'teacher_code', t.teacher_code,
                        'periods_per_week', a.periods_per_week,
                        'status', a.status
                    ) ORDER BY a.subject_name
                ), '[]'::jsonb)
                FROM school.subject_teacher_assignment a
                LEFT JOIN school.teacher_details t ON a.teacher_id = t.teacher_id AND a.org_id = t.org_id
                WHERE a.academic_set_id = s.academic_set_id AND a.org_id = s.org_id AND a.is_deleted = FALSE
            ),
            'enrolled_students', (
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'enrollment_id', e.enrollment_id,
                        'student_id', e.student_id,
                        'roll_number', e.roll_number,
                        'student_code', sm.student_code,
                        'registration_no', sm.registration_no,
                        'student_name', TRIM(CONCAT(COALESCE(adm.student_first_name, ''), ' ', COALESCE(adm.student_middle_name, ''), ' ', COALESCE(adm.student_last_name, ''))),
                        'gender', adm.gender,
                        'dob', adm.dob,
                        'parent_name', COALESCE(adm.father_name, adm.guardian_name, adm.mother_name),
                        'contact_number', COALESCE(adm.father_mobile, adm.guardian_mobile, adm.mother_mobile),
                        'status', e.status,
                        'enrollment_date', e.enrollment_date
                    ) ORDER BY e.roll_number ASC, adm.student_first_name ASC
                ), '[]'::jsonb)
                FROM school.student_enrollment e
                JOIN school.student_master sm ON e.student_id = sm.student_id AND e.org_id = sm.org_id
                LEFT JOIN school.admission_application adm ON sm.admission_id = adm.id AND sm.org_id = adm.org_id
                WHERE e.academic_set_id = s.academic_set_id AND e.org_id = s.org_id AND e.is_deleted = FALSE
            )
        )
        INTO v_data
        FROM school.academic_set s
        JOIN school.academic_year y ON s.academic_year_id = y.academic_year_id AND s.org_id = y.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.teacher_details td ON s.class_teacher_id = td.teacher_id AND s.org_id = td.org_id
        WHERE s.academic_set_id = p_academic_set_id AND s.org_id = p_org_id AND s.is_deleted = FALSE;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 5. GET_ENROLLED_STUDENTS
    -- =========================================================================
    ELSIF v_action = 'GET_ENROLLED_STUDENTS' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'enrollment_id', e.enrollment_id,
                'org_id', e.org_id,
                'student_id', e.student_id,
                'academic_year_id', e.academic_year_id,
                'year_name', y.year_name,
                'academic_set_id', e.academic_set_id,
                'class_id', s.class_id,
                'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                'section', s.section,
                'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
                'roll_number', e.roll_number,
                'student_code', sm.student_code,
                'registration_no', sm.registration_no,
                'student_name', TRIM(CONCAT(COALESCE(adm.student_first_name, ''), ' ', COALESCE(adm.student_middle_name, ''), ' ', COALESCE(adm.student_last_name, ''))),
                'gender', adm.gender,
                'dob', adm.dob,
                'parent_name', COALESCE(adm.father_name, adm.guardian_name, adm.mother_name),
                'contact_number', COALESCE(adm.father_mobile, adm.guardian_mobile, adm.mother_mobile),
                'status', e.status,
                'enrollment_date', e.enrollment_date
            ) ORDER BY cm.class_name ASC, s.section ASC, e.roll_number ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.student_enrollment e
        JOIN school.academic_year y ON e.academic_year_id = y.academic_year_id AND e.org_id = y.org_id
        JOIN school.academic_set s ON e.academic_set_id = s.academic_set_id AND e.org_id = s.org_id
        JOIN school.student_master sm ON e.student_id = sm.student_id AND e.org_id = sm.org_id
        LEFT JOIN school.admission_application adm ON sm.admission_id = adm.id AND sm.org_id = adm.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        WHERE e.org_id = p_org_id
          AND e.is_deleted = FALSE
          AND (v_target_year_id IS NULL OR e.academic_year_id = v_target_year_id)
          AND (p_academic_set_id IS NULL OR e.academic_set_id = p_academic_set_id)
          AND (p_student_id IS NULL OR e.student_id = p_student_id);

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 6. GET_STUDENT_ACADEMIC_HISTORY
    -- =========================================================================
    ELSIF v_action = 'GET_STUDENT_ACADEMIC_HISTORY' THEN
        IF p_student_id IS NULL OR p_student_id <= 0 THEN
            RETURN jsonb_build_object('success', FALSE, 'error_code', 'ERR_STUDENT_ID_REQUIRED', 'message', 'student_id is required.', 'timestamp', CURRENT_TIMESTAMP);
        END IF;

        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'enrollment_id', e.enrollment_id,
                'academic_year_id', e.academic_year_id,
                'year_name', y.year_name,
                'start_date', y.start_date,
                'end_date', y.end_date,
                'academic_set_id', e.academic_set_id,
                'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                'section', s.section,
                'roll_number', e.roll_number,
                'status', e.status,
                'class_teacher_name', COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))),
                'enrollment_date', e.enrollment_date,
                'exam_marks', (
                    SELECT COALESCE(jsonb_agg(
                        jsonb_build_object(
                            'exam_id', ex.exam_id,
                            'exam_name', ex.exam_name,
                            'subject_name', ex.subject_name,
                            'exam_date', ex.exam_date,
                            'max_marks', ex.max_marks,
                            'scored_marks', m.scored_marks,
                            'is_absent', m.is_absent,
                            'grade', m.grade,
                            'remarks', m.remarks
                        ) ORDER BY ex.exam_date ASC
                    ), '[]'::jsonb)
                    FROM school.student_exam_marks m
                    JOIN school.academic_exam ex ON m.exam_id = ex.exam_id AND m.org_id = ex.org_id
                    WHERE m.student_id = e.student_id AND ex.academic_year_id = e.academic_year_id AND m.org_id = p_org_id AND m.is_deleted = FALSE AND ex.is_deleted = FALSE
                )
            ) ORDER BY y.start_date DESC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.student_enrollment e
        JOIN school.academic_year y ON e.academic_year_id = y.academic_year_id AND e.org_id = y.org_id
        JOIN school.academic_set s ON e.academic_set_id = s.academic_set_id AND e.org_id = s.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.teacher_details td ON s.class_teacher_id = td.teacher_id AND s.org_id = td.org_id
        WHERE e.student_id = p_student_id AND e.org_id = p_org_id AND e.is_deleted = FALSE;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'student_id', p_student_id,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 7. GET_TEACHER_ASSIGNMENTS
    -- =========================================================================
    ELSIF v_action = 'GET_TEACHER_ASSIGNMENTS' THEN
        IF p_teacher_id IS NULL OR p_teacher_id <= 0 THEN
            RETURN jsonb_build_object('success', FALSE, 'error_code', 'ERR_TEACHER_ID_REQUIRED', 'message', 'teacher_id is required.', 'timestamp', CURRENT_TIMESTAMP);
        END IF;

        SELECT jsonb_build_object(
            'teacher_id', p_teacher_id,
            'academic_year_id', v_target_year_id,
            'class_teacher_sets', (
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'academic_set_id', s.academic_set_id,
                        'class_id', s.class_id,
                        'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                        'section', s.section,
                        'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
                        'room_number', s.room_number,
                        'capacity', s.capacity,
                        'enrolled_count', (SELECT COUNT(*) FROM school.student_enrollment e WHERE e.academic_set_id = s.academic_set_id AND e.org_id = s.org_id AND e.is_deleted = FALSE)
                    ) ORDER BY cm.class_name ASC, s.section ASC
                ), '[]'::jsonb)
                FROM school.academic_set s
                LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
                WHERE s.class_teacher_id = p_teacher_id
                  AND s.org_id = p_org_id
                  AND (v_target_year_id IS NULL OR s.academic_year_id = v_target_year_id)
                  AND s.is_deleted = FALSE
            ),
            'subject_teacher_sets', (
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'assignment_id', a.assignment_id,
                        'academic_set_id', a.academic_set_id,
                        'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                        'section', s.section,
                        'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
                        'subject_name', a.subject_name,
                        'subject_code', a.subject_code,
                        'periods_per_week', a.periods_per_week,
                        'room_number', s.room_number,
                        'enrolled_count', (SELECT COUNT(*) FROM school.student_enrollment e WHERE e.academic_set_id = s.academic_set_id AND e.org_id = s.org_id AND e.is_deleted = FALSE)
                    ) ORDER BY cm.class_name ASC, s.section ASC, a.subject_name ASC
                ), '[]'::jsonb)
                FROM school.subject_teacher_assignment a
                JOIN school.academic_set s ON a.academic_set_id = s.academic_set_id AND a.org_id = s.org_id
                LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
                WHERE a.teacher_id = p_teacher_id
                  AND a.org_id = p_org_id
                  AND (v_target_year_id IS NULL OR a.academic_year_id = v_target_year_id)
                  AND a.is_deleted = FALSE
                  AND a.status = 'ACTIVE'
            )
        )
        INTO v_data;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 8. GET_CALENDAR
    -- =========================================================================
    ELSIF v_action = 'GET_CALENDAR' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'calendar_id', c.calendar_id,
                'org_id', c.org_id,
                'academic_year_id', c.academic_year_id,
                'title', c.title,
                'event_type', c.event_type,
                'start_date', c.start_date,
                'end_date', c.end_date,
                'description', c.description,
                'is_holiday', c.is_holiday,
                'target_audience', c.target_audience,
                'created_at', c.created_at
            ) ORDER BY c.start_date ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.academic_calendar c
        WHERE c.org_id = p_org_id
          AND c.is_deleted = FALSE
          AND (v_target_year_id IS NULL OR c.academic_year_id = v_target_year_id);

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'academic_year_id', v_target_year_id,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 9. GET_EXAMS
    -- =========================================================================
    ELSIF v_action = 'GET_EXAMS' THEN
        WITH exam_subjects AS (
            SELECT
                ex.exam_id,
                ex.org_id,
                ex.academic_year_id,
                ex.academic_set_id,
                ex.exam_name,
                ex.exam_type,
                ex.exam_date,
                ex.subject_name,
                ex.teacher_id,
                COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))) AS teacher_name,
                ex.max_marks,
                ex.passing_marks,
                ex.status,
                (SELECT COUNT(*) FROM school.student_exam_marks m WHERE m.exam_id = ex.exam_id AND m.org_id = ex.org_id AND m.is_deleted = FALSE) AS evaluated_count,
                (SELECT COUNT(*) FROM school.student_enrollment e WHERE e.academic_set_id = ex.academic_set_id AND e.org_id = ex.org_id AND e.is_deleted = FALSE) AS total_students_count,
                CASE 
                    WHEN p_teacher_id IS NULL THEN TRUE
                    WHEN ex.teacher_id = p_teacher_id THEN TRUE
                    WHEN s.class_teacher_id = p_teacher_id THEN TRUE
                    WHEN EXISTS (
                        SELECT 1 FROM school.subject_teacher_assignment sta
                        WHERE sta.org_id = ex.org_id
                          AND sta.academic_set_id = ex.academic_set_id
                          AND sta.teacher_id = p_teacher_id
                          AND LOWER(TRIM(sta.subject_name)) = LOWER(TRIM(ex.subject_name))
                          AND sta.is_deleted = FALSE
                          AND COALESCE(UPPER(sta.status), 'ACTIVE') = 'ACTIVE'
                    ) THEN TRUE
                    ELSE FALSE
                END AS is_assigned_to_teacher,
                COALESCE(cm.class_name, 'Class ' || s.class_id) AS class_name,
                s.section,
                CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section) AS set_name,
                ex.created_at
            FROM school.academic_exam ex
            JOIN school.academic_set s ON ex.academic_set_id = s.academic_set_id AND ex.org_id = s.org_id
            LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
            LEFT JOIN school.teacher_details td ON ex.teacher_id = td.teacher_id AND ex.org_id = td.org_id
            WHERE ex.org_id = p_org_id
              AND ex.is_deleted = FALSE
              AND (v_target_year_id IS NULL OR ex.academic_year_id = v_target_year_id)
              AND (p_academic_set_id IS NULL OR ex.academic_set_id = p_academic_set_id)
              AND (
                  p_teacher_id IS NULL 
                  OR ex.teacher_id = p_teacher_id 
                  OR s.class_teacher_id = p_teacher_id
                  OR EXISTS (
                      SELECT 1 FROM school.subject_teacher_assignment sta
                      WHERE sta.org_id = ex.org_id
                        AND sta.academic_set_id = ex.academic_set_id
                        AND sta.teacher_id = p_teacher_id
                        AND LOWER(TRIM(sta.subject_name)) = LOWER(TRIM(ex.subject_name))
                        AND sta.is_deleted = FALSE
                        AND COALESCE(UPPER(sta.status), 'ACTIVE') = 'ACTIVE'
                  )
              )
        ),
        grouped_exams AS (
            SELECT
                MIN(es.exam_id) AS exam_id,
                es.org_id,
                es.academic_year_id,
                es.academic_set_id,
                es.exam_name,
                MIN(es.exam_type) AS exam_type,
                MIN(es.exam_date) AS exam_date,
                es.class_name,
                es.section,
                es.set_name,
                MIN(es.status) AS status,
                MAX(es.created_at) AS created_at,
                MAX(es.total_students_count) AS total_students_count,
                SUM(es.evaluated_count) AS evaluated_count,
                STRING_AGG(DISTINCT es.subject_name, ', ' ORDER BY es.subject_name) AS subject_name,
                jsonb_agg(
                    jsonb_build_object(
                        'exam_id', es.exam_id,
                        'subject_name', es.subject_name,
                        'teacher_id', es.teacher_id,
                        'teacher_name', es.teacher_name,
                        'max_marks', es.max_marks,
                        'passing_marks', es.passing_marks,
                        'exam_date', es.exam_date,
                        'evaluated_count', es.evaluated_count,
                        'total_students_count', es.total_students_count,
                        'status', es.status,
                        'is_assigned_to_teacher', es.is_assigned_to_teacher
                    ) ORDER BY es.subject_name ASC
                ) AS subjects
            FROM exam_subjects es
            GROUP BY es.org_id, es.academic_year_id, es.academic_set_id, es.exam_name, es.class_name, es.section, es.set_name
        )
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'exam_id', ge.exam_id,
                'org_id', ge.org_id,
                'academic_year_id', ge.academic_year_id,
                'academic_set_id', ge.academic_set_id,
                'class_name', ge.class_name,
                'section', ge.section,
                'set_name', ge.set_name,
                'subject_name', ge.subject_name,
                'exam_name', ge.exam_name,
                'exam_type', ge.exam_type,
                'exam_date', ge.exam_date,
                'status', ge.status,
                'evaluated_count', ge.evaluated_count,
                'total_students_count', ge.total_students_count,
                'created_at', ge.created_at,
                'subjects', ge.subjects
            ) ORDER BY ge.exam_date DESC, ge.exam_name ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM grouped_exams ge;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 10. GET_EXAM_MARKS
    -- =========================================================================
    ELSIF v_action = 'GET_EXAM_MARKS' THEN
        IF p_exam_id IS NULL OR p_exam_id <= 0 THEN
            RETURN jsonb_build_object('success', FALSE, 'error_code', 'ERR_EXAM_ID_REQUIRED', 'message', 'exam_id is required.', 'timestamp', CURRENT_TIMESTAMP);
        END IF;

        -- Exam info
        SELECT jsonb_build_object(
            'exam_id', ex.exam_id,
            'exam_name', ex.exam_name,
            'subject_name', ex.subject_name,
            'exam_type', ex.exam_type,
            'exam_date', ex.exam_date,
            'max_marks', ex.max_marks,
            'passing_marks', ex.passing_marks,
            'status', ex.status,
            'academic_set_id', ex.academic_set_id,
            'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
            'section', s.section,
            'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section)
        )
        INTO v_extra
        FROM school.academic_exam ex
        JOIN school.academic_set s ON ex.academic_set_id = s.academic_set_id AND ex.org_id = s.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        WHERE ex.exam_id = p_exam_id AND ex.org_id = p_org_id AND ex.is_deleted = FALSE;

        -- Students list enrolled in set with marks joined
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'student_id', e.student_id,
                'enrollment_id', e.enrollment_id,
                'roll_number', e.roll_number,
                'student_code', sm.student_code,
                'student_name', TRIM(CONCAT(COALESCE(adm.student_first_name, ''), ' ', COALESCE(adm.student_middle_name, ''), ' ', COALESCE(adm.student_last_name, ''))),
                'mark_id', m.mark_id,
                'scored_marks', COALESCE(m.scored_marks, 0),
                'is_absent', COALESCE(m.is_absent, FALSE),
                'grade', m.grade,
                'remarks', m.remarks,
                'has_marks', (m.mark_id IS NOT NULL)
            ) ORDER BY e.roll_number ASC, adm.student_first_name ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.academic_exam ex
        JOIN school.student_enrollment e ON ex.academic_set_id = e.academic_set_id AND ex.org_id = e.org_id AND e.is_deleted = FALSE
        JOIN school.student_master sm ON e.student_id = sm.student_id AND e.org_id = sm.org_id
        LEFT JOIN school.admission_application adm ON sm.admission_id = adm.id AND sm.org_id = adm.org_id
        LEFT JOIN school.student_exam_marks m ON ex.exam_id = m.exam_id AND ex.org_id = m.org_id AND e.student_id = m.student_id AND m.is_deleted = FALSE
        WHERE ex.exam_id = p_exam_id AND ex.org_id = p_org_id AND ex.is_deleted = FALSE;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'exam', v_extra,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 11. GET_CLASS_SUBJECTS (Unified Subject List per Class / Set)
    -- =========================================================================
    ELSIF v_action = 'GET_CLASS_SUBJECTS' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'subject_name', sub.subject_name,
                'subject_code', sub.subject_code,
                'teacher_id', sub.teacher_id,
                'teacher_name', COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))),
                'periods_per_week', sub.periods_per_week,
                'is_class_teacher', (s.class_teacher_id = sub.teacher_id),
                'academic_set_id', sub.academic_set_id,
                'class_id', s.class_id,
                'class_name', cm.class_name,
                'section', s.section
            ) ORDER BY sub.subject_name ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.subject_teacher_assignment sub
        JOIN school.academic_set s ON sub.academic_set_id = s.academic_set_id AND sub.org_id = s.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.teacher_details td ON sub.teacher_id = td.teacher_id AND sub.org_id = td.org_id
        WHERE sub.org_id = p_org_id
          AND sub.is_deleted = FALSE
          AND sub.status = 'ACTIVE'
          AND (v_target_year_id IS NULL OR sub.academic_year_id = v_target_year_id)
          AND (p_params->>'class_id' IS NULL OR s.class_id = (p_params->>'class_id')::BIGINT)
          AND (p_academic_set_id IS NULL OR sub.academic_set_id = p_academic_set_id);

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 12. GET_STUDENT_RESULTS (Parent / Student Exam Results View)
    -- =========================================================================
    ELSIF v_action = 'GET_STUDENT_RESULTS' THEN
        IF p_student_id IS NULL OR p_student_id <= 0 THEN
            RETURN jsonb_build_object('success', FALSE, 'error_code', 'ERR_STUDENT_ID_REQUIRED', 'message', 'student_id is required.', 'timestamp', CURRENT_TIMESTAMP);
        END IF;

        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'exam_id', ex.exam_id,
                'exam_name', ex.exam_name,
                'exam_type', ex.exam_type,
                'exam_date', ex.exam_date,
                'subject_name', ex.subject_name,
                'max_marks', ex.max_marks,
                'passing_marks', ex.passing_marks,
                'scored_marks', m.scored_marks,
                'is_absent', COALESCE(m.is_absent, FALSE),
                'grade', COALESCE(m.grade, CASE WHEN m.scored_marks >= (ex.max_marks * 0.9) THEN 'A+' WHEN m.scored_marks >= (ex.max_marks * 0.75) THEN 'A' WHEN m.scored_marks >= (ex.max_marks * 0.6) THEN 'B' WHEN m.scored_marks >= ex.passing_marks THEN 'C' ELSE 'F' END),
                'result_status', CASE WHEN COALESCE(m.is_absent, FALSE) THEN 'Fail' WHEN m.scored_marks >= ex.passing_marks THEN 'Pass' ELSE 'Fail' END,
                'status', ex.status,
                'remarks', m.remarks
            ) ORDER BY ex.exam_date DESC, ex.exam_name ASC, ex.subject_name ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.student_exam_marks m
        JOIN school.academic_exam ex ON m.exam_id = ex.exam_id AND m.org_id = ex.org_id
        WHERE m.student_id = p_student_id
          AND m.org_id = p_org_id
          AND m.is_deleted = FALSE
          AND ex.is_deleted = FALSE;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'student_id', p_student_id,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 13. GET_DASHBOARD_STATS
    -- =========================================================================
    ELSIF v_action = 'GET_DASHBOARD_STATS' THEN
        SELECT jsonb_build_object(
            'total_academic_years', (SELECT COUNT(*) FROM school.academic_year WHERE org_id = p_org_id AND is_deleted = FALSE),
            'active_year_name', (SELECT year_name FROM school.academic_year WHERE org_id = p_org_id AND is_active = TRUE AND is_deleted = FALSE LIMIT 1),
            'total_academic_sets', (SELECT COUNT(*) FROM school.academic_set WHERE org_id = p_org_id AND is_deleted = FALSE AND (v_target_year_id IS NULL OR academic_year_id = v_target_year_id)),
            'total_enrolled_students', (SELECT COUNT(*) FROM school.student_enrollment WHERE org_id = p_org_id AND is_deleted = FALSE AND (v_target_year_id IS NULL OR academic_year_id = v_target_year_id)),
            'upcoming_exams_count', (SELECT COUNT(*) FROM school.academic_exam WHERE org_id = p_org_id AND is_deleted = FALSE AND exam_date >= CURRENT_DATE AND (v_target_year_id IS NULL OR academic_year_id = v_target_year_id)),
            'upcoming_holidays_count', (SELECT COUNT(*) FROM school.academic_calendar WHERE org_id = p_org_id AND is_deleted = FALSE AND is_holiday = TRUE AND start_date >= CURRENT_DATE AND (v_target_year_id IS NULL OR academic_year_id = v_target_year_id))
        )
        INTO v_data;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 14. GET_TIMETABLES
    -- =========================================================================
    ELSIF v_action = 'GET_TIMETABLES' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'timetable_id', tm.timetable_id,
                'org_id', tm.org_id,
                'academic_year_id', tm.academic_year_id,
                'year_name', ay.year_name,
                'academic_set_id', tm.academic_set_id,
                'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
                'class_id', s.class_id,
                'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                'section', s.section,
                'timetable_name', tm.timetable_name,
                'status', tm.status,
                'periods_count', (SELECT COUNT(*) FROM school.timetable_detail td WHERE td.timetable_id = tm.timetable_id),
                'days_count', (SELECT COUNT(DISTINCT td.day_of_week) FROM school.timetable_detail td WHERE td.timetable_id = tm.timetable_id),
                'created_at', tm.created_at,
                'updated_at', tm.updated_at
            ) ORDER BY s.class_id, s.section
        ), '[]'::jsonb)
        INTO v_data
        FROM school.timetable_master tm
        JOIN school.academic_set s ON tm.academic_set_id = s.academic_set_id AND tm.org_id = s.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.academic_year ay ON tm.academic_year_id = ay.academic_year_id AND tm.org_id = ay.org_id
        WHERE tm.org_id = p_org_id
          AND tm.is_active = TRUE
          AND (v_target_year_id IS NULL OR tm.academic_year_id = v_target_year_id);

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'academic_year_id', v_target_year_id,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 15. GET_CLASS_TIMETABLE
    -- =========================================================================
    ELSIF v_action = 'GET_CLASS_TIMETABLE' THEN
        IF p_academic_set_id IS NULL AND (p_params->>'class_id') IS NOT NULL THEN
            SELECT academic_set_id INTO p_academic_set_id
            FROM school.academic_set
            WHERE org_id = p_org_id
              AND class_id = (p_params->>'class_id')::BIGINT
              AND (v_target_year_id IS NULL OR academic_year_id = v_target_year_id)
              AND is_deleted = FALSE
            LIMIT 1;
        END IF;

        IF p_academic_set_id IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_SET_REQUIRED',
                'message', 'academic_set_id is required to fetch class timetable',
                'timestamp', CURRENT_TIMESTAMP
            );
        END IF;

        SELECT jsonb_build_object(
            'timetable_id', tm.timetable_id,
            'org_id', tm.org_id,
            'academic_year_id', tm.academic_year_id,
            'year_name', ay.year_name,
            'academic_set_id', s.academic_set_id,
            'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
            'class_id', s.class_id,
            'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
            'section', s.section,
            'room_number', s.room_number,
            'timetable_name', tm.timetable_name,
            'status', COALESCE(tm.status, 'DRAFT'),
            'periods', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'period_id', td.period_id,
                        'day_of_week', td.day_of_week,
                        'period_number', td.period_number,
                        'start_time', td.start_time,
                        'end_time', td.end_time,
                        'subject_name', td.subject_name,
                        'subject_code', td.subject_code,
                        'teacher_id', td.teacher_id,
                        'teacher_name', COALESCE(t.full_name, TRIM(CONCAT(t.first_name, ' ', t.last_name)), 'Faculty'),
                        'room_number', td.room_number,
                        'color', td.color
                    ) ORDER BY 
                        CASE td.day_of_week
                            WHEN 'Monday' THEN 1
                            WHEN 'Tuesday' THEN 2
                            WHEN 'Wednesday' THEN 3
                            WHEN 'Thursday' THEN 4
                            WHEN 'Friday' THEN 5
                            WHEN 'Saturday' THEN 6
                            WHEN 'Sunday' THEN 7
                            ELSE 8
                        END,
                        td.period_number
                )
                FROM school.timetable_detail td
                LEFT JOIN school.teacher_details t ON td.teacher_id = t.teacher_id AND td.org_id = t.org_id
                WHERE td.timetable_id = tm.timetable_id
            ), '[]'::jsonb),
            'today_schedule', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'period_id', td.period_id,
                        'day_of_week', td.day_of_week,
                        'period_number', td.period_number,
                        'start_time', td.start_time,
                        'end_time', td.end_time,
                        'subject_name', td.subject_name,
                        'subject_code', td.subject_code,
                        'teacher_id', td.teacher_id,
                        'teacher_name', COALESCE(t.full_name, TRIM(CONCAT(t.first_name, ' ', t.last_name)), 'Faculty'),
                        'room_number', td.room_number,
                        'color', td.color
                    ) ORDER BY td.period_number
                )
                FROM school.timetable_detail td
                LEFT JOIN school.teacher_details t ON td.teacher_id = t.teacher_id AND td.org_id = t.org_id
                WHERE td.timetable_id = tm.timetable_id
                  AND td.day_of_week = TRIM(TO_CHAR(CURRENT_DATE, 'Day'))
            ), '[]'::jsonb)
        )
        INTO v_data
        FROM school.academic_set s
        LEFT JOIN school.timetable_master tm ON s.academic_set_id = tm.academic_set_id AND s.org_id = tm.org_id AND tm.is_active = TRUE
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.academic_year ay ON s.academic_year_id = ay.academic_year_id AND s.org_id = ay.org_id
        WHERE s.academic_set_id = p_academic_set_id
          AND s.org_id = p_org_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 16. GET_TEACHER_TIMETABLE
    -- =========================================================================
    ELSIF v_action = 'GET_TEACHER_TIMETABLE' THEN
        IF p_teacher_id IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_TEACHER_REQUIRED',
                'message', 'teacher_id is required to fetch teacher timetable',
                'timestamp', CURRENT_TIMESTAMP
            );
        END IF;

        SELECT jsonb_build_object(
            'teacher_id', p_teacher_id,
            'teacher_name', (SELECT COALESCE(full_name, TRIM(CONCAT(first_name, ' ', last_name))) FROM school.teacher_details WHERE teacher_id = p_teacher_id AND org_id = p_org_id),
            'academic_year_id', v_target_year_id,
            'today_day', TRIM(TO_CHAR(CURRENT_DATE, 'Day')),
            'today_schedule', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'period_id', td.period_id,
                        'day_of_week', td.day_of_week,
                        'period_number', td.period_number,
                        'start_time', td.start_time,
                        'end_time', td.end_time,
                        'subject_name', td.subject_name,
                        'subject_code', td.subject_code,
                        'academic_set_id', tm.academic_set_id,
                        'class_id', s.class_id,
                        'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                        'section', s.section,
                        'room_number', COALESCE(td.room_number, s.room_number),
                        'color', td.color
                    ) ORDER BY td.period_number
                )
                FROM school.timetable_detail td
                JOIN school.timetable_master tm ON td.timetable_id = tm.timetable_id AND td.org_id = tm.org_id
                JOIN school.academic_set s ON tm.academic_set_id = s.academic_set_id AND tm.org_id = s.org_id
                LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
                WHERE td.org_id = p_org_id
                  AND td.teacher_id = p_teacher_id
                  AND tm.is_active = TRUE
                  AND (v_target_year_id IS NULL OR tm.academic_year_id = v_target_year_id)
                  AND td.day_of_week = TRIM(TO_CHAR(CURRENT_DATE, 'Day'))
            ), '[]'::jsonb),
            'weekly_schedule', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'period_id', td.period_id,
                        'day_of_week', td.day_of_week,
                        'period_number', td.period_number,
                        'start_time', td.start_time,
                        'end_time', td.end_time,
                        'subject_name', td.subject_name,
                        'subject_code', td.subject_code,
                        'academic_set_id', tm.academic_set_id,
                        'class_id', s.class_id,
                        'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
                        'section', s.section,
                        'room_number', COALESCE(td.room_number, s.room_number),
                        'color', td.color
                    ) ORDER BY 
                        CASE td.day_of_week
                            WHEN 'Monday' THEN 1
                            WHEN 'Tuesday' THEN 2
                            WHEN 'Wednesday' THEN 3
                            WHEN 'Thursday' THEN 4
                            WHEN 'Friday' THEN 5
                            WHEN 'Saturday' THEN 6
                            WHEN 'Sunday' THEN 7
                            ELSE 8
                        END,
                        td.period_number
                )
                FROM school.timetable_detail td
                JOIN school.timetable_master tm ON td.timetable_id = tm.timetable_id AND td.org_id = tm.org_id
                JOIN school.academic_set s ON tm.academic_set_id = s.academic_set_id AND tm.org_id = s.org_id
                LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
                WHERE td.org_id = p_org_id
                  AND td.teacher_id = p_teacher_id
                  AND tm.is_active = TRUE
                  AND (v_target_year_id IS NULL OR tm.academic_year_id = v_target_year_id)
            ), '[]'::jsonb)
        )
        INTO v_data;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    -- =========================================================================
    -- 17. GET_STUDENT_TIMETABLE
    -- =========================================================================
    ELSIF v_action = 'GET_STUDENT_TIMETABLE' THEN
        IF p_student_id IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_STUDENT_REQUIRED',
                'message', 'student_id is required to fetch student timetable',
                'timestamp', CURRENT_TIMESTAMP
            );
        END IF;

        -- Find active enrollment set for student
        SELECT se.academic_set_id INTO p_academic_set_id
        FROM school.student_enrollment se
        WHERE se.student_id = p_student_id
          AND se.org_id = p_org_id
          AND se.is_deleted = FALSE
          AND se.status = 'ACTIVE'
          AND (v_target_year_id IS NULL OR se.academic_year_id = v_target_year_id)
        ORDER BY se.enrollment_date DESC
        LIMIT 1;

        -- Fallback: if student is not found in student_enrollment, look up class_id and section_id from student_master
        IF p_academic_set_id IS NULL THEN
            SELECT aset.academic_set_id INTO p_academic_set_id
            FROM school.student_master sm
            JOIN school.academic_set aset ON (aset.class_id::text = sm.class_id::text OR aset.class_id::text = (REGEXP_MATCH(sm.class_id, '[0-9]+'))[1])
              AND (aset.section = sm.section_id OR sm.section_id IS NULL OR sm.section_id = '')
              AND aset.org_id = sm.org_id AND aset.is_deleted = FALSE
            WHERE sm.student_id = p_student_id AND sm.org_id = p_org_id AND sm.is_deleted = FALSE
            ORDER BY aset.academic_set_id DESC
            LIMIT 1;
        END IF;

        IF p_academic_set_id IS NULL THEN
            RETURN jsonb_build_object(
                'success', TRUE,
                'action', v_action,
                'data', jsonb_build_object(
                    'student_id', p_student_id,
                    'message', 'Student is not actively enrolled in any class set for the academic year.',
                    'periods', '[]'::jsonb,
                    'today_schedule', '[]'::jsonb,
                    'weekly_schedule', '[]'::jsonb
                ),
                'timestamp', CURRENT_TIMESTAMP
            );
        END IF;

        SELECT jsonb_build_object(
            'student_id', p_student_id,
            'timetable_id', tm.timetable_id,
            'org_id', tm.org_id,
            'academic_year_id', tm.academic_year_id,
            'year_name', ay.year_name,
            'academic_set_id', s.academic_set_id,
            'set_name', CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' - ', s.section),
            'class_id', s.class_id,
            'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
            'section', s.section,
            'room_number', s.room_number,
            'timetable_name', tm.timetable_name,
            'status', COALESCE(tm.status, 'DRAFT'),
            'today_day', TRIM(TO_CHAR(CURRENT_DATE, 'Day')),
            'today_schedule', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'period_id', td.period_id,
                        'day_of_week', td.day_of_week,
                        'period_number', td.period_number,
                        'start_time', td.start_time,
                        'end_time', td.end_time,
                        'subject_name', td.subject_name,
                        'subject_code', td.subject_code,
                        'teacher_id', td.teacher_id,
                        'teacher_name', COALESCE(t.full_name, TRIM(CONCAT(t.first_name, ' ', t.last_name)), 'Faculty'),
                        'room_number', td.room_number,
                        'color', td.color
                    ) ORDER BY td.period_number
                )
                FROM school.timetable_detail td
                LEFT JOIN school.teacher_details t ON td.teacher_id = t.teacher_id AND td.org_id = t.org_id
                WHERE td.timetable_id = tm.timetable_id
                  AND td.day_of_week = TRIM(TO_CHAR(CURRENT_DATE, 'Day'))
            ), '[]'::jsonb),
            'weekly_schedule', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'period_id', td.period_id,
                        'day_of_week', td.day_of_week,
                        'period_number', td.period_number,
                        'start_time', td.start_time,
                        'end_time', td.end_time,
                        'subject_name', td.subject_name,
                        'subject_code', td.subject_code,
                        'teacher_id', td.teacher_id,
                        'teacher_name', COALESCE(t.full_name, TRIM(CONCAT(t.first_name, ' ', t.last_name)), 'Faculty'),
                        'room_number', td.room_number,
                        'color', td.color
                    ) ORDER BY 
                        CASE td.day_of_week
                            WHEN 'Monday' THEN 1
                            WHEN 'Tuesday' THEN 2
                            WHEN 'Wednesday' THEN 3
                            WHEN 'Thursday' THEN 4
                            WHEN 'Friday' THEN 5
                            WHEN 'Saturday' THEN 6
                            WHEN 'Sunday' THEN 7
                            ELSE 8
                        END,
                        td.period_number
                )
                FROM school.timetable_detail td
                LEFT JOIN school.teacher_details t ON td.teacher_id = t.teacher_id AND td.org_id = t.org_id
                WHERE td.timetable_id = tm.timetable_id
            ), '[]'::jsonb)
        )
        INTO v_data
        FROM school.academic_set s
        LEFT JOIN school.timetable_master tm ON s.academic_set_id = tm.academic_set_id AND s.org_id = tm.org_id AND tm.is_active = TRUE
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.academic_year ay ON s.academic_year_id = ay.academic_year_id AND s.org_id = ay.org_id
        WHERE s.academic_set_id = p_academic_set_id
          AND s.org_id = p_org_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'student_id', p_student_id,
            'data', v_data,
            'timestamp', CURRENT_TIMESTAMP
        );

    ELSE
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'message', format('Unsupported query action: %s', v_action),
            'timestamp', CURRENT_TIMESTAMP
        );
    END IF;

EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DB',
            'message', 'Database error: ' || SQLERRM,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$BODY$;

COMMENT ON FUNCTION school.fn_get_academic(VARCHAR, BIGINT, BIGINT, BIGINT, BIGINT, BIGINT, BIGINT, JSONB) IS
'Unified query function for academic years, sets, enrollments, teacher assignments, calendar, exams, and marks.';
