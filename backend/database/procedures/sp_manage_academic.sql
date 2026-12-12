-- =============================================================================
-- File: backend/database/procedures/sp_manage_academic.sql
-- Description: Centralized stored procedure for Academic Management Module
--              handling mutations for Academic Years, Sets, Teacher Assignments,
--              Student Enrollments, Promotions, Academic Calendar, Exams & Marks.
-- Schema: school
-- Actions:
--   - CREATE_YEAR, UPDATE_YEAR, ACTIVATE_YEAR, CLOSE_YEAR, DELETE_YEAR
--   - CREATE_SET, UPDATE_SET, DELETE_SET, ASSIGN_CLASS_TEACHER
--   - ASSIGN_SUBJECT_TEACHER, REMOVE_SUBJECT_TEACHER
--   - ENROLL_STUDENT, BULK_ENROLL_STUDENTS, UPDATE_STUDENT_ENROLLMENT, REMOVE_STUDENT_ENROLLMENT
--   - PROMOTE_STUDENTS
--   - CREATE_CALENDAR_EVENT, UPDATE_CALENDAR_EVENT, DELETE_CALENDAR_EVENT
--   - CREATE_EXAM, UPDATE_EXAM, DELETE_EXAM, SAVE_STUDENT_MARKS
-- Multi-Tenancy: Strictly isolated by org_id.
-- =============================================================================

CREATE OR REPLACE PROCEDURE school.sp_manage_academic(
    IN p_action VARCHAR,
    IN p_org_id BIGINT,
    IN p_data JSONB,
    IN p_user_id BIGINT,
    OUT p_response JSONB
)
LANGUAGE plpgsql
AS $BODY$
DECLARE
    -- Year variables
    v_year_id BIGINT;
    v_year_name VARCHAR(50);
    v_start_date DATE;
    v_end_date DATE;
    v_year_status VARCHAR(30);
    v_is_active BOOLEAN;
    v_year_desc TEXT;

    -- Set variables
    v_set_id BIGINT;
    v_class_id BIGINT;
    v_section VARCHAR(50);
    v_class_teacher_id BIGINT;
    v_room_number VARCHAR(50);
    v_capacity INT;
    v_set_status VARCHAR(30);

    -- Subject teacher assignment variables
    v_assignment_id BIGINT;
    v_subject_name VARCHAR(100);
    v_subject_code VARCHAR(50);
    v_teacher_id BIGINT;
    v_periods_per_week INT;

    -- Enrollment & Promotion variables
    v_enrollment_id BIGINT;
    v_student_id BIGINT;
    v_target_year_id BIGINT;
    v_from_set_id BIGINT;
    v_to_set_id BIGINT;
    v_roll_number VARCHAR(30);
    v_student_item JSONB;
    v_promotion_count INT := 0;

    -- Calendar variables
    v_calendar_id BIGINT;
    v_title VARCHAR(200);
    v_event_type VARCHAR(50);
    v_cal_start_date DATE;
    v_cal_end_date DATE;
    v_cal_desc TEXT;
    v_is_holiday BOOLEAN;
    v_target_audience VARCHAR(50);

    -- Exam & Marks variables
    v_exam_id BIGINT;
    v_exam_name VARCHAR(150);

    -- Timetable variables
    v_timetable_id BIGINT;
    v_periods JSONB;
    v_period_item JSONB;
    v_source_set_id BIGINT;
    v_conflict_rec RECORD;
    v_exam_type VARCHAR(50);
    v_exam_date DATE;
    v_max_marks NUMERIC(5,2);
    v_passing_marks NUMERIC(5,2);
    v_exam_status VARCHAR(30);
    v_exam_master_id BIGINT;
    v_subj_item JSONB;
    v_target_set_id BIGINT;
    v_loop_set_id BIGINT;
    v_exam_count INT := 0;
    v_mark_item JSONB;
    v_marks_saved_count INT := 0;
    v_scored_marks NUMERIC(5,2);
    v_is_absent BOOLEAN;
    v_grade VARCHAR(10);
    v_remarks TEXT;
    v_percentage NUMERIC(5,2);
    v_req_teacher_id BIGINT;
    v_exam_teacher_id BIGINT;
    v_exam_set_id BIGINT;
    v_exam_subject_name VARCHAR(150);
    v_set_class_teacher_id BIGINT;

    -- Term, Grading, Subject Type, Organization & Report Card variables
    v_term_id BIGINT;
    v_term_name VARCHAR(100);
    v_term_code VARCHAR(50);
    v_display_order INT;
    v_subject_type VARCHAR(30);
    v_enable_grading BOOLEAN;
    v_grading_scale JSONB;
    v_grade_item JSONB;
    v_publish_all BOOLEAN;
    v_org_rec RECORD;
    v_set_rec RECORD;
    v_term_rec RECORD;
    v_year_rec RECORD;
    v_stu_rec RECORD;
    v_exams_list JSONB;
    v_scholastic_subjects JSONB;
    v_co_scholastic_subjects JSONB;
    v_extra_co_curriculum JSONB;
    v_grading_legend JSONB;
    v_total_max NUMERIC(10,2);
    v_total_obtained NUMERIC(10,2);
    v_overall_pct NUMERIC(5,2);
    v_overall_grade VARCHAR(20);
    v_total_working_days INT;
    v_absent_days NUMERIC(6,1);
    v_present_days NUMERIC(6,1);
    v_att_pct NUMERIC(5,2);
    v_report_data JSONB;
    v_report_card_id BIGINT;
    v_rc_count INT := 0;
    v_pub_count INT := 0;
    v_att_start DATE;
    v_att_end DATE;
    v_rank_rec RECORD;
    v_rank_num INT := 0;
    v_prev_pct NUMERIC(10,2) := -1;
    v_stu_idx INT := 0;

BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Tenant validation
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (org_id) is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- 1. ACADEMIC YEAR ACTIONS
    -- =========================================================================

    -- CREATE_YEAR
    IF p_action = 'CREATE_YEAR' THEN
        v_year_name := TRIM(COALESCE(p_data->>'year_name', ''));
        v_start_date := (p_data->>'start_date')::DATE;
        v_end_date := (p_data->>'end_date')::DATE;
        v_year_status := UPPER(TRIM(COALESCE(p_data->>'status', 'INACTIVE')));
        v_is_active := COALESCE((p_data->>'is_active')::BOOLEAN, v_year_status = 'ACTIVE');
        v_year_desc := p_data->>'description';

        IF v_year_name = '' OR v_start_date IS NULL OR v_end_date IS NULL THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_VALIDATION',
                'message', 'Year name, start date, and end date are required.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF v_end_date <= v_start_date THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_INVALID_DATE_RANGE',
                'message', 'End date must be after start date.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- If activating, set existing active years to INACTIVE
        IF v_is_active OR v_year_status = 'ACTIVE' THEN
            UPDATE school.academic_year
            SET status = 'INACTIVE', is_active = FALSE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
            WHERE org_id = p_org_id AND is_deleted = FALSE;
            v_year_status := 'ACTIVE';
            v_is_active := TRUE;
        END IF;

        INSERT INTO school.academic_year (
            org_id, year_name, start_date, end_date, status, is_active, description, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_name, v_start_date, v_end_date, v_year_status, v_is_active, v_year_desc, p_user_id, p_user_id
        ) RETURNING academic_year_id INTO v_year_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Year created successfully.',
            'data', jsonb_build_object(
                'academic_year_id', v_year_id,
                'year_name', v_year_name,
                'start_date', v_start_date,
                'end_date', v_end_date,
                'status', v_year_status,
                'is_active', v_is_active
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- UPDATE_YEAR
    ELSIF p_action = 'UPDATE_YEAR' THEN
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        IF v_year_id IS NULL OR v_year_id <= 0 THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_YEAR_ID_REQUIRED',
                'message', 'academic_year_id is required for update.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        v_year_name := NULLIF(TRIM(p_data->>'year_name'), '');
        v_start_date := (p_data->>'start_date')::DATE;
        v_end_date := (p_data->>'end_date')::DATE;
        v_year_status := UPPER(NULLIF(TRIM(p_data->>'status'), ''));
        v_is_active := (p_data->>'is_active')::BOOLEAN;
        v_year_desc := p_data->>'description';

        IF (v_is_active = TRUE) OR (v_year_status = 'ACTIVE') THEN
            UPDATE school.academic_year
            SET status = 'INACTIVE', is_active = FALSE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
            WHERE org_id = p_org_id AND academic_year_id <> v_year_id AND is_deleted = FALSE;
            v_year_status := 'ACTIVE';
            v_is_active := TRUE;
        END IF;

        UPDATE school.academic_year
        SET
            year_name = COALESCE(v_year_name, year_name),
            start_date = COALESCE(v_start_date, start_date),
            end_date = COALESCE(v_end_date, end_date),
            status = COALESCE(v_year_status, status),
            is_active = COALESCE(v_is_active, is_active),
            description = COALESCE(v_year_desc, description),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE academic_year_id = v_year_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Year updated successfully.',
            'data', jsonb_build_object('academic_year_id', v_year_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- ACTIVATE_YEAR
    ELSIF p_action = 'ACTIVATE_YEAR' THEN
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        IF v_year_id IS NULL OR v_year_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_YEAR_ID_REQUIRED', 'message', 'academic_year_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Set all other years to INACTIVE
        UPDATE school.academic_year
        SET status = 'INACTIVE', is_active = FALSE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE org_id = p_org_id AND academic_year_id <> v_year_id AND is_deleted = FALSE;

        -- Activate target year
        UPDATE school.academic_year
        SET status = 'ACTIVE', is_active = TRUE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE org_id = p_org_id AND academic_year_id = v_year_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Year activated successfully.',
            'data', jsonb_build_object('academic_year_id', v_year_id, 'status', 'ACTIVE', 'is_active', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- CLOSE_YEAR
    ELSIF p_action = 'CLOSE_YEAR' THEN
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        UPDATE school.academic_year
        SET status = 'CLOSED', is_active = FALSE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE org_id = p_org_id AND academic_year_id = v_year_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Year closed successfully.',
            'data', jsonb_build_object('academic_year_id', v_year_id, 'status', 'CLOSED', 'is_active', FALSE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- DELETE_YEAR
    ELSIF p_action = 'DELETE_YEAR' THEN
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        UPDATE school.academic_year
        SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE org_id = p_org_id AND academic_year_id = v_year_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Year deleted successfully.',
            'data', jsonb_build_object('academic_year_id', v_year_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 2. ACADEMIC SET ACTIONS
    -- =========================================================================

    -- CREATE_SET
    ELSIF p_action = 'CREATE_SET' THEN
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        v_class_id := (p_data->>'class_id')::BIGINT;
        v_section := TRIM(COALESCE(p_data->>'section', ''));
        v_class_teacher_id := (p_data->>'class_teacher_id')::BIGINT;
        v_room_number := p_data->>'room_number';
        v_capacity := COALESCE((p_data->>'capacity')::INT, 40);
        v_set_status := UPPER(TRIM(COALESCE(p_data->>'status', 'ACTIVE')));

        IF v_year_id IS NULL OR v_class_id IS NULL OR v_section = '' THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_VALIDATION',
                'message', 'academic_year_id, class_id, and section are required.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Validate single Class Teacher per Academic Set rule
        IF v_class_teacher_id IS NOT NULL AND v_class_teacher_id > 0 THEN
            IF EXISTS (
                SELECT 1 FROM school.academic_set
                WHERE org_id = p_org_id
                  AND academic_year_id = v_year_id
                  AND class_teacher_id = v_class_teacher_id
                  AND is_deleted = FALSE
            ) THEN
                p_response := jsonb_build_object(
                    'success', FALSE,
                    'error_code', 'ERR_TEACHER_ALREADY_ASSIGNED',
                    'message', 'Teacher is already assigned as Class Teacher for another Academic Set in this session.',
                    'timestamp', CURRENT_TIMESTAMP
                );
                RETURN;
            END IF;
        END IF;

        INSERT INTO school.academic_set (
            org_id, academic_year_id, class_id, section, class_teacher_id, room_number, capacity, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_class_id, v_section, v_class_teacher_id, v_room_number, v_capacity, v_set_status, p_user_id, p_user_id
        ) RETURNING academic_set_id INTO v_set_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Set created successfully.',
            'data', jsonb_build_object('academic_set_id', v_set_id, 'class_id', v_class_id, 'section', v_section),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- UPDATE_SET
    ELSIF p_action = 'UPDATE_SET' THEN
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        IF v_set_id IS NULL OR v_set_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_SET_ID_REQUIRED', 'message', 'academic_set_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        v_class_id := (p_data->>'class_id')::BIGINT;
        v_section := NULLIF(TRIM(p_data->>'section'), '');
        v_class_teacher_id := (p_data->>'class_teacher_id')::BIGINT;
        v_room_number := p_data->>'room_number';
        v_capacity := (p_data->>'capacity')::INT;
        v_set_status := UPPER(NULLIF(TRIM(p_data->>'status'), ''));

        SELECT academic_year_id INTO v_year_id FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;

        -- Validate single Class Teacher per Academic Set rule
        IF v_class_teacher_id IS NOT NULL AND v_class_teacher_id > 0 THEN
            IF EXISTS (
                SELECT 1 FROM school.academic_set
                WHERE org_id = p_org_id
                  AND academic_year_id = v_year_id
                  AND class_teacher_id = v_class_teacher_id
                  AND academic_set_id <> v_set_id
                  AND is_deleted = FALSE
            ) THEN
                p_response := jsonb_build_object(
                    'success', FALSE,
                    'error_code', 'ERR_TEACHER_ALREADY_ASSIGNED',
                    'message', 'Teacher is already assigned as Class Teacher for another Academic Set in this session.',
                    'timestamp', CURRENT_TIMESTAMP
                );
                RETURN;
            END IF;
        END IF;

        UPDATE school.academic_set
        SET
            class_id = COALESCE(v_class_id, class_id),
            section = COALESCE(v_section, section),
            class_teacher_id = CASE WHEN p_data ? 'class_teacher_id' THEN v_class_teacher_id ELSE class_teacher_id END,
            room_number = COALESCE(v_room_number, room_number),
            capacity = COALESCE(v_capacity, capacity),
            status = COALESCE(v_set_status, status),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE academic_set_id = v_set_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Set updated successfully.',
            'data', jsonb_build_object('academic_set_id', v_set_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- DELETE_SET
    ELSIF p_action = 'DELETE_SET' THEN
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        UPDATE school.academic_set
        SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE academic_set_id = v_set_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Set deleted successfully.',
            'data', jsonb_build_object('academic_set_id', v_set_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- ASSIGN_CLASS_TEACHER
    ELSIF p_action = 'ASSIGN_CLASS_TEACHER' THEN
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        v_class_teacher_id := COALESCE((p_data->>'class_teacher_id')::BIGINT, (p_data->>'teacher_id')::BIGINT);
        v_subject_name := TRIM(COALESCE(p_data->>'subject_name', p_data->>'class_teacher_subject_name', ''));
        v_subject_code := TRIM(COALESCE(p_data->>'subject_code', p_data->>'class_teacher_subject_code', ''));
        v_subject_type := UPPER(TRIM(COALESCE(p_data->>'subject_type', 'MAIN')));
        IF v_subject_type NOT IN ('MAIN', 'CO_SCHOLASTIC') THEN v_subject_type := 'MAIN'; END IF;
        v_periods_per_week := COALESCE((p_data->>'periods_per_week')::INT, 5);

        IF v_set_id IS NULL OR v_set_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_SET_ID_REQUIRED', 'message', 'academic_set_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        IF v_class_teacher_id IS NULL OR v_class_teacher_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_CLASS_TEACHER_REQUIRED', 'message', 'Class Teacher is mandatory.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        IF v_subject_name = '' THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_SUBJECT_NAME_REQUIRED', 'message', 'Subject Name is mandatory for Class Teacher assignment.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        IF v_periods_per_week IS NULL OR v_periods_per_week <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_PERIODS_REQUIRED', 'message', 'Periods per week is mandatory.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        SELECT academic_year_id, class_id INTO v_year_id, v_class_id 
        FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;

        -- Validate single Class Teacher per Academic Set rule
        IF EXISTS (
            SELECT 1 FROM school.academic_set
            WHERE org_id = p_org_id
              AND academic_year_id = v_year_id
              AND class_teacher_id = v_class_teacher_id
              AND academic_set_id <> v_set_id
              AND is_deleted = FALSE
        ) THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_TEACHER_ALREADY_ASSIGNED',
                'message', 'Teacher is already assigned as Class Teacher for another Academic Set in this session.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Prevent duplicate subjects within the same class/set
        IF EXISTS (
            SELECT 1 FROM school.subject_teacher_assignment
            WHERE org_id = p_org_id
              AND academic_set_id = v_set_id
              AND LOWER(TRIM(subject_name)) = LOWER(TRIM(v_subject_name))
              AND teacher_id <> v_class_teacher_id
              AND is_deleted = FALSE
              AND status = 'ACTIVE'
        ) THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_DUPLICATE_SUBJECT',
                'message', format('Subject "%s" is already assigned to another teacher in this class.', v_subject_name),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Update school.academic_set
        UPDATE school.academic_set
        SET class_teacher_id = v_class_teacher_id, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE academic_set_id = v_set_id AND org_id = p_org_id AND is_deleted = FALSE;

        -- Maintain unified class_subject catalog
        INSERT INTO school.class_subject (
            org_id, class_id, subject_name, subject_code, subject_type, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_class_id, v_subject_name, NULLIF(v_subject_code, ''), v_subject_type, 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, class_id, subject_name)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.class_subject.subject_code),
            subject_type = COALESCE(EXCLUDED.subject_type, school.class_subject.subject_type),
            status = 'ACTIVE',
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id;

        -- Maintain subject_teacher_assignment
        INSERT INTO school.subject_teacher_assignment (
            org_id, academic_year_id, academic_set_id, subject_name, subject_code, subject_type, teacher_id, periods_per_week, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_set_id, v_subject_name, NULLIF(v_subject_code, ''), v_subject_type, v_class_teacher_id, v_periods_per_week, 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_set_id, subject_name, teacher_id)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.subject_teacher_assignment.subject_code),
            subject_type = COALESCE(EXCLUDED.subject_type, school.subject_teacher_assignment.subject_type),
            periods_per_week = EXCLUDED.periods_per_week,
            status = 'ACTIVE',
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        RETURNING assignment_id INTO v_assignment_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Class Teacher and subject assigned successfully.',
            'data', jsonb_build_object(
                'academic_set_id', v_set_id,
                'class_teacher_id', v_class_teacher_id,
                'subject_name', v_subject_name,
                'subject_code', v_subject_code,
                'periods_per_week', v_periods_per_week,
                'assignment_id', v_assignment_id
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 3. SUBJECT TEACHER ASSIGNMENT ACTIONS
    -- =========================================================================

    -- ASSIGN_SUBJECT_TEACHER
    ELSIF p_action = 'ASSIGN_SUBJECT_TEACHER' THEN
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        v_teacher_id := (p_data->>'teacher_id')::BIGINT;
        v_subject_name := TRIM(COALESCE(p_data->>'subject_name', ''));
        v_subject_code := TRIM(COALESCE(p_data->>'subject_code', ''));
        v_subject_type := UPPER(TRIM(COALESCE(p_data->>'subject_type', 'MAIN')));
        IF v_subject_type NOT IN ('MAIN', 'CO_SCHOLASTIC') THEN v_subject_type := 'MAIN'; END IF;
        v_periods_per_week := COALESCE((p_data->>'periods_per_week')::INT, 5);

        IF v_year_id IS NULL OR v_class_id IS NULL THEN
            SELECT academic_year_id, class_id INTO v_year_id, v_class_id 
            FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;
        END IF;

        IF v_set_id IS NULL OR v_teacher_id IS NULL OR v_subject_name = '' THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_VALIDATION', 'message', 'academic_set_id, teacher_id, and subject_name are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        IF v_periods_per_week IS NULL OR v_periods_per_week <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_PERIODS_REQUIRED', 'message', 'periods_per_week is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Prevent duplicate subjects within the same class/set
        IF EXISTS (
            SELECT 1 FROM school.subject_teacher_assignment
            WHERE org_id = p_org_id
              AND academic_set_id = v_set_id
              AND LOWER(TRIM(subject_name)) = LOWER(TRIM(v_subject_name))
              AND teacher_id <> v_teacher_id
              AND is_deleted = FALSE
              AND status = 'ACTIVE'
        ) THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_DUPLICATE_SUBJECT',
                'message', format('Subject "%s" is already assigned to another teacher in this class.', v_subject_name),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Maintain unified class_subject catalog
        INSERT INTO school.class_subject (
            org_id, class_id, subject_name, subject_code, subject_type, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_class_id, v_subject_name, NULLIF(v_subject_code, ''), v_subject_type, 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, class_id, subject_name)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.class_subject.subject_code),
            subject_type = COALESCE(EXCLUDED.subject_type, school.class_subject.subject_type),
            status = 'ACTIVE',
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id;

        -- Upsert subject teacher assignment
        INSERT INTO school.subject_teacher_assignment (
            org_id, academic_year_id, academic_set_id, subject_name, subject_code, subject_type, teacher_id, periods_per_week, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_set_id, v_subject_name, NULLIF(v_subject_code, ''), v_subject_type, v_teacher_id, v_periods_per_week, 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_set_id, subject_name, teacher_id)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.subject_teacher_assignment.subject_code),
            subject_type = COALESCE(EXCLUDED.subject_type, school.subject_teacher_assignment.subject_type),
            periods_per_week = EXCLUDED.periods_per_week,
            status = 'ACTIVE',
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        RETURNING assignment_id INTO v_assignment_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Subject Teacher assigned successfully.',
            'data', jsonb_build_object('assignment_id', v_assignment_id, 'academic_set_id', v_set_id, 'subject_name', v_subject_name, 'teacher_id', v_teacher_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- REMOVE_SUBJECT_TEACHER
    ELSIF p_action = 'REMOVE_SUBJECT_TEACHER' THEN
        v_assignment_id := (p_data->>'assignment_id')::BIGINT;
        UPDATE school.subject_teacher_assignment
        SET is_deleted = TRUE, status = 'INACTIVE', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE assignment_id = v_assignment_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Subject Teacher assignment removed.',
            'data', jsonb_build_object('assignment_id', v_assignment_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 4. STUDENT ENROLLMENT ACTIONS
    -- =========================================================================

    -- ENROLL_STUDENT
    ELSIF p_action = 'ENROLL_STUDENT' THEN
        v_student_id := (p_data->>'student_id')::BIGINT;
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        v_roll_number := p_data->>'roll_number';

        IF v_year_id IS NULL THEN
            SELECT academic_year_id INTO v_year_id FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;
        END IF;

        IF v_student_id IS NULL OR v_set_id IS NULL OR v_year_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_VALIDATION', 'message', 'student_id, academic_set_id, and academic_year_id are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        INSERT INTO school.student_enrollment (
            org_id, student_id, academic_year_id, academic_set_id, roll_number, enrollment_date, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_student_id, v_year_id, v_set_id, v_roll_number, CURRENT_DATE, 'ENROLLED', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_year_id, student_id)
        DO UPDATE SET
            academic_set_id = EXCLUDED.academic_set_id,
            roll_number = COALESCE(EXCLUDED.roll_number, school.student_enrollment.roll_number),
            status = 'ENROLLED',
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        RETURNING enrollment_id INTO v_enrollment_id;

        -- Sync student_master class/section/year if enrolling into the active academic year
        UPDATE school.student_master sm
        SET
            class_id = aset.class_id::VARCHAR,
            section_id = aset.section,
            academic_year = ay.year_name,
            roll_no = COALESCE(NULLIF(TRIM(v_roll_number), ''), sm.roll_no),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        FROM school.academic_set aset
        JOIN school.academic_year ay ON ay.academic_year_id = aset.academic_year_id AND ay.org_id = aset.org_id
        WHERE sm.student_id = v_student_id
          AND sm.org_id = p_org_id
          AND aset.academic_set_id = v_set_id
          AND aset.org_id = p_org_id
          AND (ay.is_active = TRUE OR UPPER(ay.status) = 'ACTIVE');

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Student enrolled successfully.',
            'data', jsonb_build_object('enrollment_id', v_enrollment_id, 'student_id', v_student_id, 'academic_set_id', v_set_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- BULK_ENROLL_STUDENTS
    ELSIF p_action = 'BULK_ENROLL_STUDENTS' THEN
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        v_year_id := (p_data->>'academic_year_id')::BIGINT;

        IF v_year_id IS NULL THEN
            SELECT academic_year_id INTO v_year_id FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;
        END IF;

        FOR v_student_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data->'students', '[]'::jsonb))
        LOOP
            v_student_id := (v_student_item->>'student_id')::BIGINT;
            v_roll_number := v_student_item->>'roll_number';

            IF v_student_id IS NOT NULL THEN
                INSERT INTO school.student_enrollment (
                    org_id, student_id, academic_year_id, academic_set_id, roll_number, enrollment_date, status, created_by, updated_by
                ) VALUES (
                    p_org_id, v_student_id, v_year_id, v_set_id, v_roll_number, CURRENT_DATE, 'ENROLLED', p_user_id, p_user_id
                )
                ON CONFLICT (org_id, academic_year_id, student_id)
                DO UPDATE SET
                    academic_set_id = EXCLUDED.academic_set_id,
                    roll_number = COALESCE(EXCLUDED.roll_number, school.student_enrollment.roll_number),
                    status = 'ENROLLED',
                    is_deleted = FALSE,
                    updated_at = CURRENT_TIMESTAMP,
                    updated_by = p_user_id;

                UPDATE school.student_master sm
                SET
                    class_id = aset.class_id::VARCHAR,
                    section_id = aset.section,
                    academic_year = ay.year_name,
                    roll_no = COALESCE(NULLIF(TRIM(v_roll_number), ''), sm.roll_no),
                    updated_at = CURRENT_TIMESTAMP,
                    updated_by = p_user_id
                FROM school.academic_set aset
                JOIN school.academic_year ay ON ay.academic_year_id = aset.academic_year_id AND ay.org_id = aset.org_id
                WHERE sm.student_id = v_student_id
                  AND sm.org_id = p_org_id
                  AND aset.academic_set_id = v_set_id
                  AND aset.org_id = p_org_id
                  AND (ay.is_active = TRUE OR UPPER(ay.status) = 'ACTIVE');

                v_promotion_count := v_promotion_count + 1;
            END IF;
        END LOOP;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('%s student(s) enrolled successfully.', v_promotion_count),
            'data', jsonb_build_object('enrolled_count', v_promotion_count, 'academic_set_id', v_set_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- UPDATE_STUDENT_ENROLLMENT
    ELSIF p_action = 'UPDATE_STUDENT_ENROLLMENT' THEN
        v_enrollment_id := (p_data->>'enrollment_id')::BIGINT;
        v_roll_number := p_data->>'roll_number';
        v_set_status := UPPER(NULLIF(TRIM(p_data->>'status'), ''));
        v_set_id := (p_data->>'academic_set_id')::BIGINT;

        UPDATE school.student_enrollment
        SET
            roll_number = COALESCE(v_roll_number, roll_number),
            status = COALESCE(v_set_status, status),
            academic_set_id = COALESCE(v_set_id, academic_set_id),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE enrollment_id = v_enrollment_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Enrollment updated successfully.',
            'data', jsonb_build_object('enrollment_id', v_enrollment_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- REMOVE_STUDENT_ENROLLMENT
    ELSIF p_action = 'REMOVE_STUDENT_ENROLLMENT' THEN
        v_enrollment_id := (p_data->>'enrollment_id')::BIGINT;
        UPDATE school.student_enrollment
        SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE enrollment_id = v_enrollment_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Student enrollment removed.',
            'data', jsonb_build_object('enrollment_id', v_enrollment_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 5. STUDENT PROMOTION WORKFLOW
    -- =========================================================================

    -- PROMOTE_STUDENTS
    ELSIF p_action = 'PROMOTE_STUDENTS' THEN
        v_from_set_id := (p_data->>'from_set_id')::BIGINT;
        v_to_set_id := (p_data->>'to_set_id')::BIGINT;
        v_target_year_id := (p_data->>'target_academic_year_id')::BIGINT;

        IF v_from_set_id IS NULL OR v_to_set_id IS NULL OR v_target_year_id IS NULL THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_VALIDATION',
                'message', 'from_set_id, to_set_id, and target_academic_year_id are required.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        FOR v_student_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data->'students', '[]'::jsonb))
        LOOP
            v_student_id := (v_student_item->>'student_id')::BIGINT;
            v_roll_number := v_student_item->>'roll_number';
            v_set_status := UPPER(TRIM(COALESCE(v_student_item->>'action', 'PROMOTE')));

            IF v_student_id IS NOT NULL THEN
                IF v_set_status = 'PROMOTE' THEN
                    -- Mark past enrollment as PROMOTED
                    UPDATE school.student_enrollment
                    SET status = 'PROMOTED', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
                    WHERE org_id = p_org_id AND academic_set_id = v_from_set_id AND student_id = v_student_id AND is_deleted = FALSE;

                    -- Insert new enrollment in target year and target set
                    INSERT INTO school.student_enrollment (
                        org_id, student_id, academic_year_id, academic_set_id, roll_number, enrollment_date, status, promoted_from_set_id, created_by, updated_by
                    ) VALUES (
                        p_org_id, v_student_id, v_target_year_id, v_to_set_id, v_roll_number, CURRENT_DATE, 'ENROLLED', v_from_set_id, p_user_id, p_user_id
                    )
                    ON CONFLICT (org_id, academic_year_id, student_id)
                    DO UPDATE SET
                        academic_set_id = EXCLUDED.academic_set_id,
                        roll_number = COALESCE(EXCLUDED.roll_number, school.student_enrollment.roll_number),
                        status = 'ENROLLED',
                        promoted_from_set_id = EXCLUDED.promoted_from_set_id,
                        is_deleted = FALSE,
                        updated_at = CURRENT_TIMESTAMP,
                        updated_by = p_user_id;

                    -- Automatically update student_master to the new promoted class, section, and year
                    -- so the new class fees structure applies immediately.
                    UPDATE school.student_master sm
                    SET
                        class_id = aset.class_id::VARCHAR,
                        section_id = aset.section,
                        academic_year = ay.year_name,
                        roll_no = COALESCE(NULLIF(TRIM(v_roll_number), ''), sm.roll_no),
                        updated_at = CURRENT_TIMESTAMP,
                        updated_by = p_user_id
                    FROM school.academic_set aset
                    JOIN school.academic_year ay ON ay.academic_year_id = v_target_year_id AND ay.org_id = p_org_id
                    WHERE sm.student_id = v_student_id
                      AND sm.org_id = p_org_id
                      AND aset.academic_set_id = v_to_set_id
                      AND aset.org_id = p_org_id;

                    v_promotion_count := v_promotion_count + 1;

                ELSIF v_set_status = 'DETAIN' THEN
                    -- Mark past enrollment as DETAINED
                    UPDATE school.student_enrollment
                    SET status = 'DETAINED', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
                    WHERE org_id = p_org_id AND academic_set_id = v_from_set_id AND student_id = v_student_id AND is_deleted = FALSE;

                    -- Re-enroll in current set for the new academic year
                    INSERT INTO school.student_enrollment (
                        org_id, student_id, academic_year_id, academic_set_id, roll_number, enrollment_date, status, promoted_from_set_id, created_by, updated_by
                    ) VALUES (
                        p_org_id, v_student_id, v_target_year_id, v_from_set_id, v_roll_number, CURRENT_DATE, 'ENROLLED', v_from_set_id, p_user_id, p_user_id
                    )
                    ON CONFLICT (org_id, academic_year_id, student_id)
                    DO UPDATE SET
                        academic_set_id = EXCLUDED.academic_set_id,
                        roll_number = COALESCE(EXCLUDED.roll_number, school.student_enrollment.roll_number),
                        status = 'ENROLLED',
                        is_deleted = FALSE,
                        updated_at = CURRENT_TIMESTAMP,
                        updated_by = p_user_id;

                    v_promotion_count := v_promotion_count + 1;
                END IF;
            END IF;
        END LOOP;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('Successfully processed %s student promotion/detention records.', v_promotion_count),
            'data', jsonb_build_object('processed_count', v_promotion_count, 'target_academic_year_id', v_target_year_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 6. ACADEMIC CALENDAR ACTIONS
    -- =========================================================================

    -- CREATE_CALENDAR_EVENT
    ELSIF p_action = 'CREATE_CALENDAR_EVENT' THEN
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        v_title := TRIM(COALESCE(p_data->>'title', ''));
        v_event_type := UPPER(TRIM(COALESCE(p_data->>'event_type', 'EVENT')));
        v_cal_start_date := (p_data->>'start_date')::DATE;
        v_cal_end_date := COALESCE((p_data->>'end_date')::DATE, v_cal_start_date);
        v_cal_desc := p_data->>'description';
        v_is_holiday := COALESCE((p_data->>'is_holiday')::BOOLEAN, v_event_type = 'HOLIDAY');
        v_target_audience := COALESCE(p_data->>'target_audience', 'ALL');

        IF v_year_id IS NULL OR v_title = '' OR v_cal_start_date IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_VALIDATION', 'message', 'academic_year_id, title, and start_date are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        INSERT INTO school.academic_calendar (
            org_id, academic_year_id, title, event_type, start_date, end_date, description, is_holiday, target_audience, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_title, v_event_type, v_cal_start_date, v_cal_end_date, v_cal_desc, v_is_holiday, v_target_audience, p_user_id, p_user_id
        ) RETURNING calendar_id INTO v_calendar_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Calendar event created.',
            'data', jsonb_build_object('calendar_id', v_calendar_id, 'title', v_title),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- UPDATE_CALENDAR_EVENT
    ELSIF p_action = 'UPDATE_CALENDAR_EVENT' THEN
        v_calendar_id := (p_data->>'calendar_id')::BIGINT;
        IF v_calendar_id IS NULL OR v_calendar_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_CALENDAR_ID_REQUIRED', 'message', 'calendar_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        UPDATE school.academic_calendar
        SET
            title = COALESCE(NULLIF(TRIM(p_data->>'title'), ''), title),
            event_type = COALESCE(UPPER(NULLIF(TRIM(p_data->>'event_type'), '')), event_type),
            start_date = COALESCE((p_data->>'start_date')::DATE, start_date),
            end_date = COALESCE((p_data->>'end_date')::DATE, end_date),
            description = COALESCE(p_data->>'description', description),
            is_holiday = COALESCE((p_data->>'is_holiday')::BOOLEAN, is_holiday),
            target_audience = COALESCE(p_data->>'target_audience', target_audience),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE calendar_id = v_calendar_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Calendar event updated.',
            'data', jsonb_build_object('calendar_id', v_calendar_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- DELETE_CALENDAR_EVENT
    ELSIF p_action = 'DELETE_CALENDAR_EVENT' THEN
        v_calendar_id := (p_data->>'calendar_id')::BIGINT;
        UPDATE school.academic_calendar
        SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE calendar_id = v_calendar_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Academic Calendar event deleted.',
            'data', jsonb_build_object('calendar_id', v_calendar_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 7. EXAMS & MARKS ACTIONS
    -- =========================================================================

    -- CREATE_EXAM
    ELSIF p_action = 'CREATE_EXAM' THEN
        v_term_id := NULLIF(p_data->>'term_id', '')::BIGINT;
        v_enable_grading := COALESCE((p_data->>'enable_grading')::BOOLEAN, FALSE);
        v_grading_scale := CASE
            WHEN p_data ? 'grading_scale' AND jsonb_typeof(p_data->'grading_scale') = 'array' THEN p_data->'grading_scale'
            ELSE NULL
        END;

        -- Check if bulk subjects array is provided (New Exam Management Module)
        IF p_data ? 'subjects' AND jsonb_array_length(COALESCE(p_data->'subjects', '[]'::jsonb)) > 0 THEN
            v_exam_name := TRIM(COALESCE(p_data->>'exam_name', ''));
            v_exam_type := UPPER(TRIM(COALESCE(p_data->>'exam_type', 'UNIT_TEST')));
            v_year_id := (p_data->>'academic_year_id')::BIGINT;
            v_class_id := (p_data->>'class_id')::BIGINT;
            v_set_id := (p_data->>'academic_set_id')::BIGINT;
            v_exam_count := 0;

            IF v_set_id IS NOT NULL AND v_year_id IS NULL THEN
                SELECT academic_year_id, class_id INTO v_year_id, v_class_id 
                FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;
            END IF;

            IF v_class_id IS NULL AND v_set_id IS NOT NULL THEN
                SELECT class_id INTO v_class_id FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;
            END IF;

            IF v_exam_name = '' OR v_year_id IS NULL OR v_class_id IS NULL THEN
                p_response := jsonb_build_object(
                    'success', FALSE,
                    'error_code', 'ERR_VALIDATION',
                    'message', 'exam_name, academic_year_id, and class_id are required.',
                    'timestamp', CURRENT_TIMESTAMP
                );
                RETURN;
            END IF;

            -- 1. Create or update Exam Master
            INSERT INTO school.exam_master (
                org_id, academic_year_id, term_id, class_id, exam_name, exam_type, enable_grading, grading_scale, status, is_published, created_by, updated_by
            ) VALUES (
                p_org_id, v_year_id, v_term_id, v_class_id, v_exam_name, v_exam_type, v_enable_grading, v_grading_scale, 'SCHEDULED', FALSE, p_user_id, p_user_id
            )
            ON CONFLICT (org_id, academic_year_id, class_id, exam_name)
            DO UPDATE SET
                exam_type = EXCLUDED.exam_type,
                term_id = COALESCE(EXCLUDED.term_id, school.exam_master.term_id),
                enable_grading = EXCLUDED.enable_grading,
                grading_scale = COALESCE(EXCLUDED.grading_scale, school.exam_master.grading_scale),
                updated_at = CURRENT_TIMESTAMP,
                updated_by = p_user_id
            RETURNING exam_master_id INTO v_exam_master_id;

            -- 2. Configure each subject
            FOR v_subj_item IN SELECT * FROM jsonb_array_elements(p_data->'subjects')
            LOOP
                v_subject_name := TRIM(COALESCE(v_subj_item->>'subject_name', ''));
                v_subject_code := TRIM(COALESCE(v_subj_item->>'subject_code', ''));
                v_subject_type := UPPER(TRIM(COALESCE(v_subj_item->>'subject_type', 'MAIN')));
                IF v_subject_type NOT IN ('MAIN', 'CO_SCHOLASTIC') THEN v_subject_type := 'MAIN'; END IF;
                v_teacher_id := (v_subj_item->>'teacher_id')::BIGINT;
                v_max_marks := COALESCE((v_subj_item->>'max_marks')::NUMERIC, 100);
                v_passing_marks := COALESCE((v_subj_item->>'passing_marks')::NUMERIC, 35);
                v_exam_date := COALESCE((v_subj_item->>'exam_date')::DATE, CURRENT_DATE);
                v_target_set_id := (v_subj_item->>'academic_set_id')::BIGINT;

                IF v_target_set_id IS NULL THEN
                    v_target_set_id := v_set_id;
                END IF;

                -- If specific set not given, apply to all active sets of this class
                FOR v_loop_set_id IN 
                    SELECT academic_set_id FROM school.academic_set 
                    WHERE org_id = p_org_id AND academic_year_id = v_year_id AND class_id = v_class_id 
                      AND (v_target_set_id IS NULL OR academic_set_id = v_target_set_id)
                      AND is_deleted = FALSE
                LOOP
                    -- Resolve teacher if not provided
                    IF v_teacher_id IS NULL OR v_teacher_id <= 0 THEN
                        SELECT teacher_id INTO v_teacher_id FROM school.subject_teacher_assignment 
                        WHERE academic_set_id = v_loop_set_id AND LOWER(TRIM(subject_name)) = LOWER(TRIM(v_subject_name)) AND org_id = p_org_id AND is_deleted = FALSE LIMIT 1;
                    END IF;
                    IF v_teacher_id IS NULL OR v_teacher_id <= 0 THEN
                        SELECT class_teacher_id INTO v_teacher_id FROM school.academic_set WHERE academic_set_id = v_loop_set_id AND org_id = p_org_id;
                    END IF;

                    -- Insert/update exam_subject_config
                    INSERT INTO school.exam_subject_config (
                        org_id, exam_master_id, term_id, academic_year_id, academic_set_id, subject_name, subject_code, subject_type, teacher_id, exam_date, max_marks, passing_marks, enable_grading, grading_scale, status, created_by, updated_by
                    ) VALUES (
                        p_org_id, v_exam_master_id, v_term_id, v_year_id, v_loop_set_id, v_subject_name, NULLIF(v_subject_code, ''), v_subject_type, COALESCE(v_teacher_id, p_user_id), v_exam_date, v_max_marks, v_passing_marks, v_enable_grading, v_grading_scale, 'SCHEDULED', p_user_id, p_user_id
                    )
                    ON CONFLICT (org_id, exam_master_id, academic_set_id, subject_name)
                    DO UPDATE SET
                        term_id = COALESCE(EXCLUDED.term_id, school.exam_subject_config.term_id),
                        subject_type = EXCLUDED.subject_type,
                        teacher_id = COALESCE(EXCLUDED.teacher_id, school.exam_subject_config.teacher_id),
                        exam_date = EXCLUDED.exam_date,
                        max_marks = EXCLUDED.max_marks,
                        passing_marks = EXCLUDED.passing_marks,
                        enable_grading = EXCLUDED.enable_grading,
                        grading_scale = COALESCE(EXCLUDED.grading_scale, school.exam_subject_config.grading_scale),
                        updated_at = CURRENT_TIMESTAMP,
                        updated_by = p_user_id;

                    -- Insert into school.academic_exam for full backward compatibility
                    INSERT INTO school.academic_exam (
                        org_id, academic_year_id, term_id, exam_master_id, academic_set_id, subject_name, subject_type, teacher_id, exam_name, exam_type, exam_date, max_marks, passing_marks, enable_grading, grading_scale, status, is_published, created_by, updated_by
                    ) VALUES (
                        p_org_id, v_year_id, v_term_id, v_exam_master_id, v_loop_set_id, v_subject_name, v_subject_type, COALESCE(v_teacher_id, p_user_id), v_exam_name, 
                        CASE 
                            WHEN v_exam_type IN ('OFFLINE', 'ONLINE', 'PRACTICAL', 'ORAL', 'ASSIGNMENT') THEN v_exam_type
                            ELSE 'OFFLINE'
                        END, 
                        v_exam_date, v_max_marks, v_passing_marks, v_enable_grading, v_grading_scale, 'SCHEDULED', FALSE, p_user_id, p_user_id
                    )
                    RETURNING exam_id INTO v_exam_id;

                    v_exam_count := v_exam_count + 1;
                END LOOP;
            END LOOP;

            p_response := jsonb_build_object(
                'success', TRUE,
                'message', format('Exam "%s" created successfully with %s subject configuration(s).', v_exam_name, v_exam_count),
                'data', jsonb_build_object('exam_master_id', v_exam_master_id, 'exam_name', v_exam_name, 'term_id', v_term_id, 'enable_grading', v_enable_grading, 'configured_count', v_exam_count),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Legacy / Single Subject Exam Creation
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        v_subject_name := TRIM(COALESCE(p_data->>'subject_name', ''));
        v_subject_type := UPPER(TRIM(COALESCE(p_data->>'subject_type', 'MAIN')));
        IF v_subject_type NOT IN ('MAIN', 'CO_SCHOLASTIC') THEN v_subject_type := 'MAIN'; END IF;
        v_teacher_id := (p_data->>'teacher_id')::BIGINT;
        v_exam_name := TRIM(COALESCE(p_data->>'exam_name', ''));
        v_exam_type := UPPER(TRIM(COALESCE(p_data->>'exam_type', 'OFFLINE')));
        v_exam_date := (p_data->>'exam_date')::DATE;
        v_max_marks := COALESCE((p_data->>'max_marks')::NUMERIC, 100);
        v_passing_marks := COALESCE((p_data->>'passing_marks')::NUMERIC, 35);
        v_exam_status := UPPER(TRIM(COALESCE(p_data->>'status', 'SCHEDULED')));

        IF v_year_id IS NULL THEN
            SELECT academic_year_id INTO v_year_id FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;
        END IF;

        IF v_teacher_id IS NULL THEN
            SELECT class_teacher_id INTO v_teacher_id FROM school.academic_set WHERE academic_set_id = v_set_id AND org_id = p_org_id;
        END IF;

        IF v_set_id IS NULL OR v_subject_name = '' OR v_exam_name = '' OR v_exam_date IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_VALIDATION', 'message', 'academic_set_id, subject_name, exam_name, and exam_date are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        INSERT INTO school.academic_exam (
            org_id, academic_year_id, term_id, academic_set_id, subject_name, subject_type, teacher_id, exam_name, exam_type, exam_date, max_marks, passing_marks, enable_grading, grading_scale, status, is_published, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_term_id, v_set_id, v_subject_name, v_subject_type, COALESCE(v_teacher_id, p_user_id), v_exam_name, 
            CASE 
                WHEN v_exam_type IN ('OFFLINE', 'ONLINE', 'PRACTICAL', 'ORAL', 'ASSIGNMENT') THEN v_exam_type
                ELSE 'OFFLINE'
            END, 
            v_exam_date, v_max_marks, v_passing_marks, v_enable_grading, v_grading_scale, v_exam_status, (v_exam_status = 'PUBLISHED'), p_user_id, p_user_id
        ) RETURNING exam_id INTO v_exam_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Exam scheduled successfully.',
            'data', jsonb_build_object('exam_id', v_exam_id, 'exam_name', v_exam_name, 'subject_name', v_subject_name, 'term_id', v_term_id, 'enable_grading', v_enable_grading),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- UPDATE_EXAM
    ELSIF p_action = 'UPDATE_EXAM' THEN
        v_exam_id := (p_data->>'exam_id')::BIGINT;
        IF v_exam_id IS NULL OR v_exam_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_EXAM_ID_REQUIRED', 'message', 'exam_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        v_term_id := NULLIF(p_data->>'term_id', '')::BIGINT;
        v_subject_type := UPPER(NULLIF(TRIM(p_data->>'subject_type'), ''));
        IF v_subject_type IS NOT NULL AND v_subject_type NOT IN ('MAIN', 'CO_SCHOLASTIC') THEN v_subject_type := NULL; END IF;

        UPDATE school.academic_exam
        SET
            exam_name = COALESCE(NULLIF(TRIM(p_data->>'exam_name'), ''), exam_name),
            subject_name = COALESCE(NULLIF(TRIM(p_data->>'subject_name'), ''), subject_name),
            subject_type = COALESCE(v_subject_type, subject_type),
            term_id = COALESCE(v_term_id, term_id),
            enable_grading = COALESCE((p_data->>'enable_grading')::BOOLEAN, enable_grading),
            grading_scale = CASE
                WHEN p_data ? 'grading_scale' AND jsonb_typeof(p_data->'grading_scale') = 'array' THEN p_data->'grading_scale'
                ELSE grading_scale
            END,
            exam_type = COALESCE(
                CASE 
                    WHEN UPPER(NULLIF(TRIM(p_data->>'exam_type'), '')) IN ('OFFLINE', 'ONLINE', 'PRACTICAL', 'ORAL', 'ASSIGNMENT') THEN UPPER(TRIM(p_data->>'exam_type'))
                    ELSE NULL
                END,
                exam_type
            ),
            exam_date = COALESCE((p_data->>'exam_date')::DATE, exam_date),
            max_marks = COALESCE((p_data->>'max_marks')::NUMERIC, max_marks),
            passing_marks = COALESCE((p_data->>'passing_marks')::NUMERIC, passing_marks),
            status = COALESCE(UPPER(NULLIF(TRIM(p_data->>'status'), '')), status),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE exam_id = v_exam_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Exam updated successfully.',
            'data', jsonb_build_object('exam_id', v_exam_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- DELETE_EXAM
    ELSIF p_action = 'DELETE_EXAM' THEN
        v_exam_id := (p_data->>'exam_id')::BIGINT;
        UPDATE school.academic_exam
        SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE exam_id = v_exam_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Exam deleted successfully.',
            'data', jsonb_build_object('exam_id', v_exam_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- SAVE_STUDENT_MARKS
    ELSIF p_action = 'SAVE_STUDENT_MARKS' THEN
        v_exam_id := (p_data->>'exam_id')::BIGINT;
        IF v_exam_id IS NULL OR v_exam_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_EXAM_ID_REQUIRED', 'message', 'exam_id is required for marks entry.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        v_req_teacher_id := COALESCE(NULLIF(p_data->>'teacher_id', '')::BIGINT, NULLIF(p_data->>'user_id', '')::BIGINT);

        SELECT ex.max_marks, ex.teacher_id, ex.academic_set_id, ex.subject_name, s.class_teacher_id, COALESCE(ex.enable_grading, FALSE), ex.grading_scale
        INTO v_max_marks, v_exam_teacher_id, v_exam_set_id, v_exam_subject_name, v_set_class_teacher_id, v_enable_grading, v_grading_scale
        FROM school.academic_exam ex
        JOIN school.academic_set s ON s.academic_set_id = ex.academic_set_id AND s.org_id = ex.org_id
        WHERE ex.exam_id = v_exam_id AND ex.org_id = p_org_id AND ex.is_deleted = FALSE;

        IF NOT FOUND THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_EXAM_NOT_FOUND',
                'message', 'Exam not found for this organization.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Teacher subject assignment validation
        IF v_req_teacher_id IS NOT NULL AND v_req_teacher_id > 0 THEN
            IF COALESCE(v_exam_teacher_id, 0) <> v_req_teacher_id
               AND COALESCE(v_set_class_teacher_id, 0) <> v_req_teacher_id
               AND NOT EXISTS (
                   SELECT 1 FROM school.subject_teacher_assignment sta
                   WHERE sta.org_id = p_org_id
                     AND sta.academic_set_id = v_exam_set_id
                     AND sta.teacher_id = v_req_teacher_id
                     AND LOWER(TRIM(sta.subject_name)) = LOWER(TRIM(v_exam_subject_name))
                     AND sta.is_deleted = FALSE
                     AND COALESCE(UPPER(sta.status), 'ACTIVE') = 'ACTIVE'
               ) THEN
                p_response := jsonb_build_object(
                    'success', FALSE,
                    'error_code', 'ERR_UNAUTHORIZED',
                    'message', 'Unauthorized: You are only allowed to enter marks for subjects assigned to you.',
                    'timestamp', CURRENT_TIMESTAMP
                );
                RETURN;
            END IF;
        END IF;

        v_max_marks := COALESCE(v_max_marks, 100);

        FOR v_mark_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_data->'marks', '[]'::jsonb))
        LOOP
            v_student_id := (v_mark_item->>'student_id')::BIGINT;
            v_is_absent := COALESCE((v_mark_item->>'is_absent')::BOOLEAN, FALSE);
            v_scored_marks := CASE WHEN v_is_absent THEN 0 ELSE COALESCE((v_mark_item->>'scored_marks')::NUMERIC, 0) END;
            v_remarks := v_mark_item->>'remarks';
            v_grade := v_mark_item->>'grade';

            -- Calculate grade if not provided
            IF v_grade IS NULL OR TRIM(v_grade) = '' THEN
                IF v_is_absent THEN
                    v_grade := 'AB';
                ELSE
                    v_percentage := (v_scored_marks / NULLIF(v_max_marks, 0)) * 100;
                    IF v_enable_grading AND v_grading_scale IS NOT NULL AND jsonb_typeof(v_grading_scale) = 'array' AND jsonb_array_length(v_grading_scale) > 0 THEN
                        v_grade := NULL;
                        FOR v_grade_item IN
                            SELECT * FROM jsonb_array_elements(v_grading_scale)
                            ORDER BY COALESCE((value->>'min_percentage')::NUMERIC, 0) DESC
                        LOOP
                            IF v_percentage >= COALESCE((v_grade_item->>'min_percentage')::NUMERIC, 0) THEN
                                v_grade := v_grade_item->>'grade';
                                EXIT;
                            END IF;
                        END LOOP;
                    END IF;

                    IF v_grade IS NULL OR TRIM(v_grade) = '' THEN
                        IF v_percentage >= 90 THEN v_grade := 'A+';
                        ELSIF v_percentage >= 80 THEN v_grade := 'A';
                        ELSIF v_percentage >= 70 THEN v_grade := 'B+';
                        ELSIF v_percentage >= 60 THEN v_grade := 'B';
                        ELSIF v_percentage >= 50 THEN v_grade := 'C';
                        ELSIF v_percentage >= 35 THEN v_grade := 'D';
                        ELSE v_grade := 'F';
                        END IF;
                    END IF;
                END IF;
            END IF;

            IF v_student_id IS NOT NULL THEN
                INSERT INTO school.student_exam_marks (
                    org_id, exam_id, student_id, scored_marks, is_absent, grade, remarks, created_by, updated_by
                ) VALUES (
                    p_org_id, v_exam_id, v_student_id, v_scored_marks, v_is_absent, v_grade, v_remarks, p_user_id, p_user_id
                )
                ON CONFLICT (org_id, exam_id, student_id)
                DO UPDATE SET
                    scored_marks = EXCLUDED.scored_marks,
                    is_absent = EXCLUDED.is_absent,
                    grade = EXCLUDED.grade,
                    remarks = EXCLUDED.remarks,
                    is_deleted = FALSE,
                    updated_at = CURRENT_TIMESTAMP,
                    updated_by = p_user_id;

                v_marks_saved_count := v_marks_saved_count + 1;
            END IF;
        END LOOP;

        -- Update exam status to EVALUATED
        UPDATE school.academic_exam
        SET status = 'EVALUATED', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE exam_id = v_exam_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('Marks saved for %s student(s).', v_marks_saved_count),
            'data', jsonb_build_object('exam_id', v_exam_id, 'saved_count', v_marks_saved_count),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- PUBLISH_EXAM_MARKS / SUBMIT_EXAM_MARKS / PUBLISH_EXAM
    ELSIF p_action IN ('PUBLISH_EXAM_MARKS', 'SUBMIT_EXAM_MARKS', 'PUBLISH_EXAM') THEN
        v_exam_id := NULLIF(p_data->>'exam_id', '')::BIGINT;
        v_publish_all := COALESCE((p_data->>'publish_all_subjects')::BOOLEAN, FALSE);
        v_set_id := NULLIF(p_data->>'academic_set_id', '')::BIGINT;
        v_exam_name := NULLIF(TRIM(COALESCE(p_data->>'exam_name', '')), '');

        IF (v_exam_id IS NULL OR v_exam_id <= 0) AND (v_set_id IS NULL OR v_exam_name IS NULL) THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_EXAM_ID_REQUIRED', 'message', 'exam_id (or academic_set_id and exam_name) is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        IF v_exam_id IS NOT NULL AND v_exam_id > 0 THEN
            SELECT academic_set_id, exam_name, exam_master_id
            INTO v_exam_set_id, v_exam_name, v_exam_master_id
            FROM school.academic_exam
            WHERE exam_id = v_exam_id AND org_id = p_org_id AND is_deleted = FALSE;
        ELSE
            v_exam_set_id := v_set_id;
        END IF;

        IF v_publish_all OR v_exam_id IS NULL THEN
            UPDATE school.academic_exam
            SET status = 'PUBLISHED', is_published = TRUE, published_at = CURRENT_TIMESTAMP, published_by = p_user_id, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
            WHERE org_id = p_org_id
              AND academic_set_id = v_exam_set_id
              AND exam_name = v_exam_name
              AND is_deleted = FALSE;

            IF v_exam_master_id IS NOT NULL THEN
                UPDATE school.exam_master
                SET status = 'PUBLISHED', is_published = TRUE, published_at = CURRENT_TIMESTAMP, published_by = p_user_id, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
                WHERE exam_master_id = v_exam_master_id AND org_id = p_org_id;

                UPDATE school.exam_subject_config
                SET status = 'PUBLISHED', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
                WHERE exam_master_id = v_exam_master_id AND academic_set_id = v_exam_set_id AND org_id = p_org_id;
            END IF;
        ELSE
            UPDATE school.academic_exam
            SET status = 'PUBLISHED', is_published = TRUE, published_at = CURRENT_TIMESTAMP, published_by = p_user_id, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
            WHERE exam_id = v_exam_id AND org_id = p_org_id;

            IF v_exam_master_id IS NOT NULL THEN
                UPDATE school.exam_master
                SET status = 'PUBLISHED', is_published = TRUE, published_at = CURRENT_TIMESTAMP, published_by = p_user_id, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
                WHERE exam_master_id = v_exam_master_id AND org_id = p_org_id
                  AND NOT EXISTS (
                      SELECT 1 FROM school.academic_exam ax
                      WHERE ax.exam_master_id = v_exam_master_id AND ax.org_id = p_org_id AND ax.is_deleted = FALSE AND COALESCE(ax.is_published, FALSE) = FALSE
                  );
            END IF;
        END IF;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('Exam results for %s have been published.', COALESCE(v_exam_name, 'Exam')),
            'data', jsonb_build_object(
                'exam_id', v_exam_id,
                'exam_name', v_exam_name,
                'academic_set_id', v_exam_set_id,
                'publish_all_subjects', v_publish_all,
                'status', 'PUBLISHED',
                'is_published', TRUE
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- TIMETABLE ACTIONS
    -- =========================================================================

    -- SAVE_TIMETABLE (Create or update weekly class timetable with teacher conflict validation)
    ELSIF p_action = 'SAVE_TIMETABLE' THEN
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        IF v_set_id IS NULL OR v_set_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_SET_ID_REQUIRED', 'message', 'academic_set_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Resolve academic_year_id, class_id, section
        v_target_year_id := (p_data->>'academic_year_id')::BIGINT;
        SELECT academic_year_id, class_id, section
        INTO v_year_id, v_class_id, v_section
        FROM school.academic_set
        WHERE academic_set_id = v_set_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF v_class_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_SET_NOT_FOUND', 'message', 'Academic Set not found.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        IF v_target_year_id IS NULL OR v_target_year_id <= 0 THEN
            v_target_year_id := v_year_id;
        END IF;

        v_periods := COALESCE(p_data->'periods', '[]'::jsonb);

        -- ==================== CONFLICT VALIDATION ====================
        -- Check if any assigned teacher is double-booked on the same day and period in another class
        FOR v_period_item IN SELECT * FROM jsonb_array_elements(v_periods) LOOP
            v_teacher_id := NULLIF((v_period_item->>'teacher_id')::BIGINT, 0);

            IF v_teacher_id IS NOT NULL AND v_teacher_id > 0 THEN
                SELECT
                    td.timetable_id,
                    s.academic_set_id,
                    COALESCE(cm.class_name, 'Class ' || s.class_id) AS class_name,
                    s.section,
                    COALESCE(t_detail.full_name, TRIM(CONCAT(t_detail.first_name, ' ', t_detail.last_name))) AS teacher_name
                INTO v_conflict_rec
                FROM school.timetable_detail td
                JOIN school.timetable_master tm ON td.timetable_id = tm.timetable_id AND td.org_id = tm.org_id
                JOIN school.academic_set s ON tm.academic_set_id = s.academic_set_id AND tm.org_id = s.org_id
                LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
                LEFT JOIN school.teacher_details t_detail ON td.teacher_id = t_detail.teacher_id AND td.org_id = t_detail.org_id
                WHERE td.org_id = p_org_id
                  AND tm.academic_year_id = v_target_year_id
                  AND tm.academic_set_id <> v_set_id
                  AND tm.is_deleted = FALSE
                  AND td.is_deleted = FALSE
                  AND td.teacher_id = v_teacher_id
                  AND td.day_of_week = v_period_item->>'day_of_week'
                  AND td.period_number = (v_period_item->>'period_number')::INT
                LIMIT 1;

                IF v_conflict_rec.academic_set_id IS NOT NULL THEN
                    p_response := jsonb_build_object(
                        'success', FALSE,
                        'error_code', 'ERR_TEACHER_CONFLICT',
                        'message', format('Teacher %s is already scheduled for %s - %s on %s at Period %s (%s - %s).',
                            COALESCE(v_conflict_rec.teacher_name, 'Selected Faculty'),
                            v_conflict_rec.class_name,
                            v_conflict_rec.section,
                            v_period_item->>'day_of_week',
                            v_period_item->>'period_number',
                            v_period_item->>'start_time',
                            v_period_item->>'end_time'
                        ),
                        'timestamp', CURRENT_TIMESTAMP
                    );
                    RETURN;
                END IF;
            END IF;
        END LOOP;

        -- Upsert Timetable Master
        INSERT INTO school.timetable_master (
            org_id, academic_year_id, academic_set_id, class_id, section, timetable_name,
            description, status, is_active, updated_by, created_by
        ) VALUES (
            p_org_id, v_target_year_id, v_set_id, v_class_id, v_section,
            COALESCE(p_data->>'timetable_name', 'Weekly Class Timetable'),
            p_data->>'description', 'ACTIVE', TRUE, p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_year_id, academic_set_id)
        DO UPDATE SET
            class_id = EXCLUDED.class_id,
            section = EXCLUDED.section,
            timetable_name = EXCLUDED.timetable_name,
            description = EXCLUDED.description,
            status = 'ACTIVE',
            is_active = TRUE,
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        RETURNING timetable_id INTO v_timetable_id;

        -- Replace periods
        DELETE FROM school.timetable_detail WHERE timetable_id = v_timetable_id AND org_id = p_org_id;

        FOR v_period_item IN SELECT * FROM jsonb_array_elements(v_periods) LOOP
            INSERT INTO school.timetable_detail (
                timetable_id, org_id, day_of_week, period_number, start_time, end_time,
                subject_name, subject_code, teacher_id, room_number, color
            ) VALUES (
                v_timetable_id,
                p_org_id,
                v_period_item->>'day_of_week',
                (v_period_item->>'period_number')::INT,
                v_period_item->>'start_time',
                v_period_item->>'end_time',
                COALESCE(v_period_item->>'subject_name', 'Subject'),
                v_period_item->>'subject_code',
                NULLIF((v_period_item->>'teacher_id')::BIGINT, 0),
                v_period_item->>'room_number',
                COALESCE(v_period_item->>'color', '#3B82F6')
            );
        END LOOP;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Class timetable saved successfully.',
            'data', jsonb_build_object('timetable_id', v_timetable_id, 'academic_set_id', v_set_id, 'period_count', jsonb_array_length(v_periods)),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- COPY_TIMETABLE (Copy entire weekly timetable from source set to target set)
    ELSIF p_action = 'COPY_TIMETABLE' THEN
        v_source_set_id := (p_data->>'source_set_id')::BIGINT;
        v_set_id := (p_data->>'target_set_id')::BIGINT;

        IF v_source_set_id IS NULL OR v_set_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_MISSING_SETS', 'message', 'source_set_id and target_set_id are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Find source timetable
        SELECT timetable_id INTO v_timetable_id
        FROM school.timetable_master
        WHERE academic_set_id = v_source_set_id AND org_id = p_org_id AND is_deleted = FALSE
        LIMIT 1;

        IF v_timetable_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_SOURCE_TIMETABLE_NOT_FOUND', 'message', 'Source timetable does not exist.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Find target set info
        SELECT academic_year_id, class_id, section
        INTO v_target_year_id, v_class_id, v_section
        FROM school.academic_set
        WHERE academic_set_id = v_set_id AND org_id = p_org_id AND is_deleted = FALSE;

        -- Upsert target timetable
        INSERT INTO school.timetable_master (
            org_id, academic_year_id, academic_set_id, class_id, section, timetable_name, updated_by, created_by
        ) VALUES (
            p_org_id, v_target_year_id, v_set_id, v_class_id, v_section, 'Weekly Class Timetable (Copied)', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_year_id, academic_set_id)
        DO UPDATE SET
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        RETURNING timetable_id INTO v_enrollment_id; -- reuse variable for target timetable_id

        DELETE FROM school.timetable_detail WHERE timetable_id = v_enrollment_id AND org_id = p_org_id;

        -- Copy periods
        INSERT INTO school.timetable_detail (
            timetable_id, org_id, day_of_week, period_number, start_time, end_time,
            subject_name, subject_code, teacher_id, room_number, color
        )
        SELECT
            v_enrollment_id, p_org_id, day_of_week, period_number, start_time, end_time,
            subject_name, subject_code, teacher_id, room_number, color
        FROM school.timetable_detail
        WHERE timetable_id = v_timetable_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Timetable copied successfully to target class.',
            'data', jsonb_build_object('target_timetable_id', v_enrollment_id, 'target_set_id', v_set_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- DELETE_TIMETABLE
    ELSIF p_action = 'DELETE_TIMETABLE' THEN
        v_timetable_id := (p_data->>'timetable_id')::BIGINT;
        IF v_timetable_id IS NULL THEN
            v_set_id := (p_data->>'academic_set_id')::BIGINT;
            SELECT timetable_id INTO v_timetable_id
            FROM school.timetable_master
            WHERE academic_set_id = v_set_id AND org_id = p_org_id AND is_deleted = FALSE;
        END IF;

        IF v_timetable_id IS NOT NULL THEN
            UPDATE school.timetable_master SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
            WHERE timetable_id = v_timetable_id AND org_id = p_org_id;

            UPDATE school.timetable_detail SET is_deleted = TRUE, updated_at = CURRENT_TIMESTAMP
            WHERE timetable_id = v_timetable_id AND org_id = p_org_id;
        END IF;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Timetable deleted successfully.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 8. ORGANIZATION DETAILS UPDATE ACTION
    -- =========================================================================
    ELSIF p_action = 'UPDATE_ORGANIZATION_DETAILS' THEN
        UPDATE school.organization
        SET
            organization_name = COALESCE(NULLIF(TRIM(p_data->>'organization_name'), ''), organization_name),
            organization_logo_url = CASE
                WHEN p_data ? 'organization_logo_url' THEN NULLIF(TRIM(p_data->>'organization_logo_url'), '')
                ELSE organization_logo_url
            END,
            logo_url = CASE
                WHEN p_data ? 'organization_logo_url' THEN COALESCE(NULLIF(TRIM(p_data->>'organization_logo_url'), ''), logo_url)
                WHEN p_data ? 'logo_url' THEN NULLIF(TRIM(p_data->>'logo_url'), '')
                ELSE logo_url
            END,
            school_image_url = CASE
                WHEN p_data ? 'school_image_url' THEN NULLIF(TRIM(p_data->>'school_image_url'), '')
                ELSE school_image_url
            END,
            affiliation_name = CASE
                WHEN p_data ? 'affiliation_name' THEN NULLIF(TRIM(p_data->>'affiliation_name'), '')
                ELSE affiliation_name
            END,
            affiliation_number = CASE
                WHEN p_data ? 'affiliation_number' THEN NULLIF(TRIM(p_data->>'affiliation_number'), '')
                ELSE affiliation_number
            END,
            address_line_1 = COALESCE(NULLIF(TRIM(p_data->>'address_line_1'), ''), address_line_1),
            address_line_2 = COALESCE(NULLIF(TRIM(p_data->>'address_line_2'), ''), address_line_2),
            city = COALESCE(NULLIF(TRIM(p_data->>'city'), ''), city),
            state = COALESCE(NULLIF(TRIM(p_data->>'state'), ''), state),
            country = COALESCE(NULLIF(TRIM(p_data->>'country'), ''), country),
            postal_code = COALESCE(NULLIF(TRIM(p_data->>'postal_code'), ''), postal_code),
            phone_number = COALESCE(NULLIF(TRIM(p_data->>'phone_number'), ''), phone_number),
            email = COALESCE(NULLIF(TRIM(p_data->>'email'), ''), email),
            website = COALESCE(NULLIF(TRIM(p_data->>'website'), ''), website),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE org_id = p_org_id AND is_deleted = FALSE;

        SELECT jsonb_build_object(
            'org_id', o.org_id,
            'org_code', o.org_code,
            'organization_name', o.organization_name,
            'logo_url', COALESCE(NULLIF(o.organization_logo_url, ''), o.logo_url),
            'organization_logo_url', COALESCE(NULLIF(o.organization_logo_url, ''), o.logo_url),
            'school_image_url', o.school_image_url,
            'affiliation_name', o.affiliation_name,
            'affiliation_number', o.affiliation_number,
            'address_line_1', o.address_line_1,
            'address_line_2', o.address_line_2,
            'city', o.city,
            'state', o.state,
            'country', o.country,
            'postal_code', o.postal_code,
            'phone_number', o.phone_number,
            'email', o.email,
            'website', o.website
        )
        INTO p_response
        FROM school.organization o
        WHERE o.org_id = p_org_id AND o.is_deleted = FALSE
        LIMIT 1;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Organization details updated successfully.',
            'data', p_response,
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 9. TERM MANAGEMENT ACTIONS (CREATE_TERM, UPDATE_TERM, TOGGLE_TERM_STATUS, DELETE_TERM)
    -- =========================================================================
    ELSIF p_action = 'CREATE_TERM' THEN
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        v_term_name := TRIM(COALESCE(p_data->>'term_name', ''));
        v_term_code := NULLIF(TRIM(COALESCE(p_data->>'term_code', '')), '');
        v_display_order := COALESCE(NULLIF(p_data->>'display_order', '')::INT, 1);
        v_start_date := NULLIF(p_data->>'start_date', '')::DATE;
        v_end_date := NULLIF(p_data->>'end_date', '')::DATE;
        v_year_desc := p_data->>'description';
        v_is_active := COALESCE((p_data->>'is_active')::BOOLEAN, TRUE);
        v_year_status := CASE WHEN v_is_active THEN 'ACTIVE' ELSE 'INACTIVE' END;

        IF v_year_id IS NULL OR v_term_name = '' THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_VALIDATION', 'message', 'academic_year_id and term_name are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        IF v_start_date IS NOT NULL AND v_end_date IS NOT NULL AND v_end_date < v_start_date THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_INVALID_DATE_RANGE', 'message', 'Term end date must be on or after start date.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        INSERT INTO school.academic_term (
            org_id, academic_year_id, term_name, term_code, display_order, start_date, end_date, description, status, is_active, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_term_name, v_term_code, v_display_order, v_start_date, v_end_date, v_year_desc, v_year_status, v_is_active, p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_year_id, term_name)
        DO UPDATE SET
            term_code = COALESCE(EXCLUDED.term_code, school.academic_term.term_code),
            display_order = EXCLUDED.display_order,
            start_date = COALESCE(EXCLUDED.start_date, school.academic_term.start_date),
            end_date = COALESCE(EXCLUDED.end_date, school.academic_term.end_date),
            description = COALESCE(EXCLUDED.description, school.academic_term.description),
            status = EXCLUDED.status,
            is_active = EXCLUDED.is_active,
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        RETURNING term_id INTO v_term_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('Term "%s" created successfully.', v_term_name),
            'data', jsonb_build_object('term_id', v_term_id, 'term_name', v_term_name, 'academic_year_id', v_year_id, 'status', v_year_status, 'is_active', v_is_active),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    ELSIF p_action = 'UPDATE_TERM' THEN
        v_term_id := NULLIF(p_data->>'term_id', '')::BIGINT;
        IF v_term_id IS NULL OR v_term_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_TERM_ID_REQUIRED', 'message', 'term_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        v_is_active := (p_data->>'is_active')::BOOLEAN;
        v_year_status := UPPER(NULLIF(TRIM(p_data->>'status'), ''));
        IF v_is_active IS NOT NULL AND v_year_status IS NULL THEN
            v_year_status := CASE WHEN v_is_active THEN 'ACTIVE' ELSE 'INACTIVE' END;
        ELSIF v_year_status IN ('ACTIVE', 'INACTIVE') AND v_is_active IS NULL THEN
            v_is_active := (v_year_status = 'ACTIVE');
        END IF;

        UPDATE school.academic_term
        SET
            term_name = COALESCE(NULLIF(TRIM(p_data->>'term_name'), ''), term_name),
            term_code = COALESCE(NULLIF(TRIM(p_data->>'term_code'), ''), term_code),
            display_order = COALESCE(NULLIF(p_data->>'display_order', '')::INT, display_order),
            start_date = COALESCE(NULLIF(p_data->>'start_date', '')::DATE, start_date),
            end_date = COALESCE(NULLIF(p_data->>'end_date', '')::DATE, end_date),
            description = COALESCE(p_data->>'description', description),
            status = COALESCE(v_year_status, status),
            is_active = COALESCE(v_is_active, is_active),
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE term_id = v_term_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Term updated successfully.',
            'data', jsonb_build_object('term_id', v_term_id),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    ELSIF p_action = 'TOGGLE_TERM_STATUS' THEN
        v_term_id := NULLIF(p_data->>'term_id', '')::BIGINT;
        IF v_term_id IS NULL OR v_term_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_TERM_ID_REQUIRED', 'message', 'term_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        UPDATE school.academic_term
        SET
            is_active = COALESCE((p_data->>'is_active')::BOOLEAN, NOT is_active),
            status = CASE WHEN COALESCE((p_data->>'is_active')::BOOLEAN, NOT is_active) THEN 'ACTIVE' ELSE 'INACTIVE' END,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE term_id = v_term_id AND org_id = p_org_id AND is_deleted = FALSE
        RETURNING is_active, status INTO v_is_active, v_year_status;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('Term marked as %s.', v_year_status),
            'data', jsonb_build_object('term_id', v_term_id, 'is_active', v_is_active, 'status', v_year_status),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    ELSIF p_action = 'DELETE_TERM' THEN
        v_term_id := NULLIF(p_data->>'term_id', '')::BIGINT;
        UPDATE school.academic_term
        SET is_deleted = TRUE, is_active = FALSE, status = 'INACTIVE', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE term_id = v_term_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Term deleted successfully.',
            'data', jsonb_build_object('term_id', v_term_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- 10. REPORT CARD GENERATION & PUBLISHING ACTIONS
    -- =========================================================================
    ELSIF p_action = 'GENERATE_REPORT_CARDS' THEN
        v_year_id := NULLIF(p_data->>'academic_year_id', '')::BIGINT;
        v_set_id := NULLIF(p_data->>'academic_set_id', '')::BIGINT;
        v_term_id := NULLIF(p_data->>'term_id', '')::BIGINT;

        IF v_year_id IS NULL OR v_set_id IS NULL OR v_term_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_VALIDATION', 'message', 'academic_year_id, academic_set_id, and term_id are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Load Organization
        SELECT
            o.org_id, o.org_code, o.organization_name,
            COALESCE(NULLIF(o.organization_logo_url, ''), o.logo_url) AS logo_url,
            o.school_image_url, o.affiliation_name, o.affiliation_number,
            o.address_line_1, o.address_line_2, o.city, o.state, o.country, o.postal_code,
            o.phone_number, o.email, o.website
        INTO v_org_rec
        FROM school.organization o
        WHERE o.org_id = p_org_id AND o.is_deleted = FALSE
        LIMIT 1;

        -- Load Academic Year
        SELECT academic_year_id, year_name, start_date, end_date
        INTO v_year_rec
        FROM school.academic_year
        WHERE academic_year_id = v_year_id AND org_id = p_org_id AND is_deleted = FALSE;

        -- Load Term
        SELECT term_id, term_name, term_code, start_date, end_date
        INTO v_term_rec
        FROM school.academic_term
        WHERE term_id = v_term_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF v_term_rec.term_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_TERM_NOT_FOUND', 'message', 'Selected term not found.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Load Academic Set & Class
        SELECT s.academic_set_id, s.class_id, COALESCE(cm.class_name, 'Class ' || s.class_id) AS class_name, s.section,
               COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))) AS class_teacher_name
        INTO v_set_rec
        FROM school.academic_set s
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        LEFT JOIN school.teacher_details td ON s.class_teacher_id = td.teacher_id AND s.org_id = td.org_id
        WHERE s.academic_set_id = v_set_id AND s.org_id = p_org_id AND s.is_deleted = FALSE;

        IF v_set_rec.academic_set_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_SET_NOT_FOUND', 'message', 'Academic set not found.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        -- Distinct published scholastic exams in this term + set
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'exam_name', ex_summary.exam_name,
                'exam_type', ex_summary.exam_type,
                'exam_date', ex_summary.exam_date,
                'max_marks', ex_summary.max_marks
            ) ORDER BY ex_summary.exam_date ASC NULLS LAST, ex_summary.exam_name ASC
        ), '[]'::jsonb)
        INTO v_exams_list
        FROM (
            SELECT
                ex.exam_name,
                MAX(ex.exam_type) AS exam_type,
                MIN(ex.exam_date) AS exam_date,
                MAX(ex.max_marks) AS max_marks
            FROM school.academic_exam ex
            WHERE ex.org_id = p_org_id
              AND ex.academic_year_id = v_year_id
              AND ex.academic_set_id = v_set_id
              AND ex.term_id = v_term_id
              AND ex.is_deleted = FALSE
              AND (COALESCE(ex.is_published, FALSE) = TRUE OR ex.status = 'PUBLISHED')
              AND COALESCE(ex.subject_type, 'MAIN') = 'MAIN'
            GROUP BY ex.exam_name
        ) ex_summary;

        -- Resolve grading legend from published exams in this term or default
        SELECT (ARRAY_AGG(ex.grading_scale) FILTER (WHERE ex.grading_scale IS NOT NULL AND jsonb_typeof(ex.grading_scale) = 'array'))[1]
        INTO v_grading_legend
        FROM school.academic_exam ex
        WHERE ex.org_id = p_org_id
          AND ex.academic_year_id = v_year_id
          AND ex.academic_set_id = v_set_id
          AND ex.term_id = v_term_id
          AND ex.is_deleted = FALSE
          AND (COALESCE(ex.is_published, FALSE) = TRUE OR ex.status = 'PUBLISHED');

        IF v_grading_legend IS NULL THEN
            v_grading_legend := '[
                {"grade":"A+","min_percentage":90,"max_percentage":100},
                {"grade":"A","min_percentage":80,"max_percentage":89},
                {"grade":"B+","min_percentage":70,"max_percentage":79},
                {"grade":"B","min_percentage":60,"max_percentage":69},
                {"grade":"C","min_percentage":50,"max_percentage":59},
                {"grade":"D","min_percentage":35,"max_percentage":49},
                {"grade":"F","min_percentage":0,"max_percentage":34}
            ]'::jsonb;
        END IF;

        v_att_start := COALESCE(v_term_rec.start_date, v_year_rec.start_date, CURRENT_DATE - INTERVAL '180 days');
        v_att_end := COALESCE(v_term_rec.end_date, v_year_rec.end_date, CURRENT_DATE);

        -- Working days count from attendance_header for this class/section in date range
        SELECT COUNT(DISTINCT h.attendance_date)::INT
        INTO v_total_working_days
        FROM school.attendance_header h
        LEFT JOIN school.class_section sec ON sec.class_section_id = h.section_id AND sec.org_id = h.org_id
        WHERE h.org_id = p_org_id
          AND h.class_id = v_set_rec.class_id
          AND (h.section_id = 0 OR LOWER(COALESCE(sec.section_name, '')) = LOWER(v_set_rec.section) OR h.section_id::TEXT = v_set_id::TEXT)
          AND h.attendance_date BETWEEN v_att_start AND v_att_end
          AND h.is_deleted = FALSE;

        v_rc_count := 0;

        -- Loop through enrolled students in this academic set
        FOR v_stu_rec IN
            SELECT
                e.student_id,
                COALESCE(e.roll_number, sm.roll_no) AS roll_number,
                sm.student_code,
                sm.registration_no,
                adm.application_no,
                TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)) AS student_name,
                adm.father_name,
                adm.mother_name,
                adm.guardian_name,
                COALESCE(adm.father_mobile, adm.mother_mobile, adm.guardian_mobile) AS parent_phone,
                adm.dob,
                adm.gender,
                adm.student_photo
            FROM school.student_enrollment e
            JOIN school.student_master sm ON e.student_id = sm.student_id AND e.org_id = sm.org_id
            LEFT JOIN school.admission_application adm ON sm.admission_id = adm.id AND sm.org_id = adm.org_id
            WHERE e.org_id = p_org_id
              AND e.academic_year_id = v_year_id
              AND e.academic_set_id = v_set_id
              AND e.is_deleted = FALSE
            ORDER BY COALESCE(e.roll_number, sm.roll_no) ASC, adm.student_first_name ASC
        LOOP
            -- Scholastic (MAIN) subjects performance across published exams in this term
            WITH main_rows AS (
                SELECT
                    ex.subject_name,
                    jsonb_agg(
                        jsonb_build_object(
                            'exam_id', ex.exam_id,
                            'exam_name', ex.exam_name,
                            'exam_date', ex.exam_date,
                            'max_marks', ex.max_marks,
                            'passing_marks', ex.passing_marks,
                            'scored_marks', COALESCE(m.scored_marks, 0),
                            'is_absent', COALESCE(m.is_absent, FALSE),
                            'grade', COALESCE(m.grade, '')
                        ) ORDER BY ex.exam_date ASC, ex.exam_id ASC
                    ) AS exams,
                    SUM(ex.max_marks) AS subject_max,
                    SUM(CASE WHEN COALESCE(m.is_absent, FALSE) THEN 0 ELSE COALESCE(m.scored_marks, 0) END) AS subject_obtained
                FROM school.academic_exam ex
                LEFT JOIN school.student_exam_marks m
                    ON m.exam_id = ex.exam_id AND m.student_id = v_stu_rec.student_id AND m.org_id = ex.org_id AND m.is_deleted = FALSE
                WHERE ex.org_id = p_org_id
                  AND ex.academic_year_id = v_year_id
                  AND ex.academic_set_id = v_set_id
                  AND ex.term_id = v_term_id
                  AND ex.is_deleted = FALSE
                  AND (COALESCE(ex.is_published, FALSE) = TRUE OR ex.status = 'PUBLISHED')
                  AND COALESCE(ex.subject_type, 'MAIN') = 'MAIN'
                GROUP BY ex.subject_name
            )
            SELECT
                COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'subject_name', mr.subject_name,
                        'exams', mr.exams,
                        'max_marks', mr.subject_max,
                        'obtained_marks', mr.subject_obtained,
                        'percentage', CASE WHEN mr.subject_max > 0 THEN ROUND((mr.subject_obtained / mr.subject_max) * 100, 1) ELSE 0 END,
                        'grade', CASE
                            WHEN mr.subject_max <= 0 THEN '—'
                            WHEN (mr.subject_obtained / mr.subject_max) * 100 >= 90 THEN 'A+'
                            WHEN (mr.subject_obtained / mr.subject_max) * 100 >= 80 THEN 'A'
                            WHEN (mr.subject_obtained / mr.subject_max) * 100 >= 70 THEN 'B+'
                            WHEN (mr.subject_obtained / mr.subject_max) * 100 >= 60 THEN 'B'
                            WHEN (mr.subject_obtained / mr.subject_max) * 100 >= 50 THEN 'C'
                            WHEN (mr.subject_obtained / mr.subject_max) * 100 >= 35 THEN 'D'
                            ELSE 'F'
                        END
                    ) ORDER BY mr.subject_name ASC
                ), '[]'::jsonb),
                COALESCE(SUM(mr.subject_max), 0),
                COALESCE(SUM(mr.subject_obtained), 0)
            INTO v_scholastic_subjects, v_total_max, v_total_obtained
            FROM main_rows mr;

            -- Co-Scholastic subjects performance
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'subject_name', cs.subject_name,
                    'exam_name', cs.exam_name,
                    'max_marks', cs.max_marks,
                    'scored_marks', cs.scored_marks,
                    'grade', cs.grade,
                    'remarks', cs.remarks
                ) ORDER BY cs.subject_name ASC
            ), '[]'::jsonb)
            INTO v_co_scholastic_subjects
            FROM (
                SELECT DISTINCT ON (ex.subject_name)
                    ex.subject_name,
                    ex.exam_name,
                    ex.max_marks,
                    COALESCE(m.scored_marks, 0) AS scored_marks,
                    COALESCE(NULLIF(TRIM(m.grade), ''), CASE
                        WHEN COALESCE(m.is_absent, FALSE) THEN 'AB'
                        WHEN ex.max_marks > 0 AND (COALESCE(m.scored_marks, 0) / ex.max_marks) * 100 >= 90 THEN 'A+'
                        WHEN ex.max_marks > 0 AND (COALESCE(m.scored_marks, 0) / ex.max_marks) * 100 >= 80 THEN 'A'
                        WHEN ex.max_marks > 0 AND (COALESCE(m.scored_marks, 0) / ex.max_marks) * 100 >= 70 THEN 'B+'
                        WHEN ex.max_marks > 0 AND (COALESCE(m.scored_marks, 0) / ex.max_marks) * 100 >= 60 THEN 'B'
                        WHEN ex.max_marks > 0 AND (COALESCE(m.scored_marks, 0) / ex.max_marks) * 100 >= 50 THEN 'C'
                        ELSE 'A'
                    END) AS grade,
                    COALESCE(m.remarks, '') AS remarks
                FROM school.academic_exam ex
                LEFT JOIN school.student_exam_marks m
                    ON m.exam_id = ex.exam_id AND m.student_id = v_stu_rec.student_id AND m.org_id = ex.org_id AND m.is_deleted = FALSE
                WHERE ex.org_id = p_org_id
                  AND ex.academic_year_id = v_year_id
                  AND ex.academic_set_id = v_set_id
                  AND ex.term_id = v_term_id
                  AND ex.is_deleted = FALSE
                  AND (COALESCE(ex.is_published, FALSE) = TRUE OR ex.status = 'PUBLISHED')
                  AND ex.subject_type = 'CO_SCHOLASTIC'
                ORDER BY ex.subject_name ASC, ex.exam_date DESC
            ) cs;

            -- Extra Co-Curriculum activities (Co-Scholastic subjects assigned to set without graded exams)
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'activity_name', sta.subject_name,
                    'status', '✓'
                ) ORDER BY sta.subject_name ASC
            ), '[]'::jsonb)
            INTO v_extra_co_curriculum
            FROM school.subject_teacher_assignment sta
            WHERE sta.org_id = p_org_id
              AND sta.academic_set_id = v_set_id
              AND sta.is_deleted = FALSE
              AND sta.status = 'ACTIVE'
              AND UPPER(COALESCE(sta.subject_type, 'MAIN')) = 'CO_SCHOLASTIC'
              AND NOT EXISTS (
                  SELECT 1
                  FROM school.academic_exam ex
                  WHERE ex.org_id = p_org_id
                    AND ex.academic_year_id = v_year_id
                    AND ex.academic_set_id = v_set_id
                    AND ex.term_id = v_term_id
                    AND ex.is_deleted = FALSE
                    AND (COALESCE(ex.is_published, FALSE) = TRUE OR ex.status = 'PUBLISHED')
                    AND LOWER(TRIM(ex.subject_name)) = LOWER(TRIM(sta.subject_name))
              );

            -- Overall percentage & grade
            v_overall_pct := CASE WHEN v_total_max > 0 THEN ROUND((v_total_obtained / v_total_max) * 100, 2) ELSE 0 END;
            v_overall_grade := NULL;
            IF v_total_max > 0 THEN
                FOR v_grade_item IN
                    SELECT * FROM jsonb_array_elements(v_grading_legend)
                    ORDER BY COALESCE((value->>'min_percentage')::NUMERIC, 0) DESC
                LOOP
                    IF v_overall_pct >= COALESCE((v_grade_item->>'min_percentage')::NUMERIC, 0) THEN
                        v_overall_grade := v_grade_item->>'grade';
                        EXIT;
                    END IF;
                END LOOP;
            END IF;
            IF v_overall_grade IS NULL THEN
                v_overall_grade := CASE
                    WHEN v_total_max <= 0 THEN '—'
                    WHEN v_overall_pct >= 90 THEN 'A+'
                    WHEN v_overall_pct >= 80 THEN 'A'
                    WHEN v_overall_pct >= 70 THEN 'B+'
                    WHEN v_overall_pct >= 60 THEN 'B'
                    WHEN v_overall_pct >= 50 THEN 'C'
                    WHEN v_overall_pct >= 35 THEN 'D'
                    ELSE 'F'
                END;
            END IF;

            -- Student attendance summary
            SELECT COALESCE(SUM(
                CASE
                    WHEN d.morning_status = 'ABSENT' AND d.afternoon_status = 'ABSENT' THEN 1.0
                    WHEN d.morning_status = 'ABSENT' OR d.afternoon_status = 'ABSENT' THEN 0.5
                    WHEN d.status_id = 2 THEN 1.0
                    ELSE 0.0
                END
            ), 0)
            INTO v_absent_days
            FROM school.attendance_details d
            JOIN school.attendance_header h ON h.id = d.attendance_header_id AND h.org_id = d.org_id
            WHERE d.org_id = p_org_id
              AND d.student_id = v_stu_rec.student_id
              AND d.is_deleted = FALSE
              AND h.is_deleted = FALSE
              AND h.attendance_date BETWEEN v_att_start AND v_att_end;

            v_present_days := GREATEST(0, COALESCE(v_total_working_days, 0) - COALESCE(v_absent_days, 0));
            v_att_pct := CASE WHEN COALESCE(v_total_working_days, 0) > 0 THEN ROUND((v_present_days / v_total_working_days) * 100, 1) ELSE 0 END;

            v_report_data := jsonb_build_object(
                'organization', jsonb_build_object(
                    'org_id', v_org_rec.org_id,
                    'organization_name', v_org_rec.organization_name,
                    'organization_logo_url', v_org_rec.logo_url,
                    'school_image_url', v_org_rec.school_image_url,
                    'affiliation_name', v_org_rec.affiliation_name,
                    'affiliation_number', v_org_rec.affiliation_number,
                    'address_line_1', v_org_rec.address_line_1,
                    'address_line_2', v_org_rec.address_line_2,
                    'city', v_org_rec.city,
                    'state', v_org_rec.state,
                    'country', v_org_rec.country,
                    'postal_code', v_org_rec.postal_code,
                    'phone_number', v_org_rec.phone_number,
                    'email', v_org_rec.email,
                    'website', v_org_rec.website
                ),
                'student', jsonb_build_object(
                    'student_id', v_stu_rec.student_id,
                    'student_name', v_stu_rec.student_name,
                    'admission_number', COALESCE(v_stu_rec.registration_no, v_stu_rec.application_no, v_stu_rec.student_code),
                    'student_code', v_stu_rec.student_code,
                    'roll_number', v_stu_rec.roll_number,
                    'class_id', v_set_rec.class_id,
                    'class_name', v_set_rec.class_name,
                    'section', v_set_rec.section,
                    'academic_year', v_year_rec.year_name,
                    'father_name', v_stu_rec.father_name,
                    'mother_name', v_stu_rec.mother_name,
                    'guardian_name', v_stu_rec.guardian_name,
                    'parent_phone', v_stu_rec.parent_phone,
                    'class_teacher_name', v_set_rec.class_teacher_name
                ),
                'term', jsonb_build_object(
                    'term_id', v_term_rec.term_id,
                    'term_name', v_term_rec.term_name,
                    'term_code', v_term_rec.term_code
                ),
                'exams_list', v_exams_list,
                'scholastic_subjects', v_scholastic_subjects,
                'co_scholastic_subjects', v_co_scholastic_subjects,
                'extra_co_curriculum', COALESCE(v_extra_co_curriculum, '[]'::jsonb),
                'attendance_summary', jsonb_build_object(
                    'total_working_days', COALESCE(v_total_working_days, 0),
                    'present_days', v_present_days,
                    'absent_days', COALESCE(v_absent_days, 0),
                    'attendance_percentage', v_att_pct
                ),
                'grading_scale', v_grading_legend,
                'overall_result', jsonb_build_object(
                    'total_max_marks', v_total_max,
                    'total_obtained_marks', v_total_obtained,
                    'percentage', v_overall_pct,
                    'overall_grade', v_overall_grade
                )
            );

            INSERT INTO school.student_report_card (
                org_id, academic_year_id, term_id, academic_set_id, class_id, section, student_id,
                total_max_marks, total_obtained_marks, percentage, overall_grade,
                total_working_days, present_days, absent_days, attendance_percentage,
                report_data, status, is_published, generated_at, generated_by
            ) VALUES (
                p_org_id, v_year_id, v_term_id, v_set_id, v_set_rec.class_id, v_set_rec.section, v_stu_rec.student_id,
                v_total_max, v_total_obtained, v_overall_pct, v_overall_grade,
                COALESCE(v_total_working_days, 0), v_present_days, COALESCE(v_absent_days, 0), v_att_pct,
                v_report_data, 'GENERATED', FALSE, CURRENT_TIMESTAMP, p_user_id
            )
            ON CONFLICT (org_id, academic_year_id, term_id, student_id)
            DO UPDATE SET
                academic_set_id = EXCLUDED.academic_set_id,
                class_id = EXCLUDED.class_id,
                section = EXCLUDED.section,
                total_max_marks = EXCLUDED.total_max_marks,
                total_obtained_marks = EXCLUDED.total_obtained_marks,
                percentage = EXCLUDED.percentage,
                overall_grade = EXCLUDED.overall_grade,
                total_working_days = EXCLUDED.total_working_days,
                present_days = EXCLUDED.present_days,
                absent_days = EXCLUDED.absent_days,
                attendance_percentage = EXCLUDED.attendance_percentage,
                report_data = EXCLUDED.report_data,
                status = 'GENERATED',
                is_published = FALSE,
                generated_at = CURRENT_TIMESTAMP,
                generated_by = p_user_id,
                is_deleted = FALSE,
                updated_at = CURRENT_TIMESTAMP
            RETURNING report_card_id INTO v_report_card_id;

            v_rc_count := v_rc_count + 1;
        END LOOP;

        -- Compute Class Rank for generated report cards in this set & term
        v_rank_num := 0;
        v_stu_idx := 0;
        v_prev_pct := -1;
        FOR v_rank_rec IN
            SELECT report_card_id, percentage, total_obtained_marks
            FROM school.student_report_card
            WHERE org_id = p_org_id
              AND academic_year_id = v_year_id
              AND academic_set_id = v_set_id
              AND term_id = v_term_id
              AND is_deleted = FALSE
            ORDER BY percentage DESC, total_obtained_marks DESC, student_id ASC
        LOOP
            v_stu_idx := v_stu_idx + 1;
            IF v_rank_rec.percentage <> v_prev_pct THEN
                v_rank_num := v_stu_idx;
                v_prev_pct := v_rank_rec.percentage;
            END IF;

            UPDATE school.student_report_card
            SET
                class_rank = v_rank_num,
                report_data = jsonb_set(report_data, '{overall_result,rank}', to_jsonb(v_rank_num), TRUE)
            WHERE report_card_id = v_rank_rec.report_card_id AND org_id = p_org_id;
        END LOOP;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('Generated %s report card(s) for %s (%s - %s).', v_rc_count, v_term_rec.term_name, v_set_rec.class_name, v_set_rec.section),
            'data', jsonb_build_object(
                'generated_count', v_rc_count,
                'academic_year_id', v_year_id,
                'academic_set_id', v_set_id,
                'term_id', v_term_id,
                'term_name', v_term_rec.term_name
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    ELSIF p_action = 'PUBLISH_REPORT_CARDS' THEN
        v_year_id := NULLIF(p_data->>'academic_year_id', '')::BIGINT;
        v_set_id := NULLIF(p_data->>'academic_set_id', '')::BIGINT;
        v_term_id := NULLIF(p_data->>'term_id', '')::BIGINT;

        IF v_year_id IS NULL OR v_set_id IS NULL OR v_term_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_VALIDATION', 'message', 'academic_year_id, academic_set_id, and term_id are required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        SELECT term_name INTO v_term_name
        FROM school.academic_term
        WHERE term_id = v_term_id AND org_id = p_org_id AND is_deleted = FALSE;

        UPDATE school.student_report_card
        SET
            status = 'PUBLISHED',
            is_published = TRUE,
            published_at = CURRENT_TIMESTAMP,
            published_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE org_id = p_org_id
          AND academic_year_id = v_year_id
          AND academic_set_id = v_set_id
          AND term_id = v_term_id
          AND is_deleted = FALSE;

        GET DIAGNOSTICS v_pub_count = ROW_COUNT;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', format('Published %s report card(s) for %s.', v_pub_count, COALESCE(v_term_name, 'Term')),
            'data', jsonb_build_object(
                'published_count', v_pub_count,
                'academic_year_id', v_year_id,
                'academic_set_id', v_set_id,
                'term_id', v_term_id,
                'term_name', COALESCE(v_term_name, 'Term')
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    ELSE
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'message', format('Unsupported action: %s', p_action),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

EXCEPTION
    WHEN unique_violation THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DUPLICATE_KEY',
            'message', 'A record with duplicate unique fields already exists: ' || SQLERRM,
            'timestamp', CURRENT_TIMESTAMP
        );
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DB',
            'message', 'Database error: ' || SQLERRM,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$BODY$;

COMMENT ON PROCEDURE school.sp_manage_academic(VARCHAR, BIGINT, JSONB, BIGINT, OUT JSONB) IS
'Unified stored procedure for all Academic Management module write/mutation actions.';
