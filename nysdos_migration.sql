--
-- PostgreSQL database dump
--

\restrict ZOVvUUSgYhm7AJ1BkfeOnm4cUkzRBixgWyq43pT061VVpnZGOnUwRhi23odUjvH

-- Dumped from database version 18.7 (3190d2f)
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: school; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA school;


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: fn_admission_status_audit_trigger(); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_admission_status_audit_trigger() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    -- Detect Status Change
    IF (OLD.admission_status IS DISTINCT FROM NEW.admission_status) THEN
        INSERT INTO school.admission_status_history (
            org_id,
            admission_id,
            old_status,
            new_status,
            remarks,
            changed_by,
            created_at
        ) VALUES (
            NEW.org_id,
            NEW.id,
            OLD.admission_status,
            NEW.admission_status,
            COALESCE(NEW.remarks, 'Status updated via trigger event.'),
            COALESCE(NEW.updated_by, NEW.created_by),
            CURRENT_TIMESTAMP
        );
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: FUNCTION fn_admission_status_audit_trigger(); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_admission_status_audit_trigger() IS 'Enforces audit history creation on admission_status change synced with final schema.';


--
-- Name: fn_auto_update_timestamp(); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_auto_update_timestamp() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


--
-- Name: FUNCTION fn_auto_update_timestamp(); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_auto_update_timestamp() IS 'Automatically sets updated_at = CURRENT_TIMESTAMP on UPDATE trigger.';


--
-- Name: fn_generate_application_no(bigint, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_generate_application_no(p_org_id bigint, p_academic_year character varying) RETURNS character varying
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_next_val INT;
    v_app_no VARCHAR(50);
    v_year_prefix VARCHAR(10);
BEGIN
    -- Input sanitization and validation
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RAISE EXCEPTION 'Invalid Organization ID provided for application number generation.';
    END IF;

    IF p_academic_year IS NULL OR TRIM(p_academic_year) = '' THEN
        p_academic_year := TO_CHAR(CURRENT_DATE, 'YYYY');
    END IF;

    -- Extract leading 4 digits of academic year or clean string (e.g. "2026-27" -> "2026")
    v_year_prefix := SUBSTRING(REGEXP_REPLACE(p_academic_year, '[^0-9]', '', 'g') FROM 1 FOR 4);
    IF LENGTH(v_year_prefix) < 4 THEN
        v_year_prefix := TO_CHAR(CURRENT_DATE, 'YYYY');
    END IF;

    -- Lock & count existing records for atomicity within organization & year
    SELECT COALESCE(COUNT(*), 0) + 1
    INTO v_next_val
    FROM school.admission_application
    WHERE org_id = p_org_id
      AND academic_year = p_academic_year;

    -- Format: ORG{org_id}-{year_prefix}-{6_digit_seq} (e.g. ORG1001-2026-000001)
    v_app_no := 'ORG' || p_org_id::TEXT || '-' || v_year_prefix || '-' || LPAD(v_next_val::TEXT, 6, '0');

    -- Collision fallback check
    WHILE EXISTS (
        SELECT 1 
        FROM school.admission_application 
        WHERE org_id = p_org_id AND application_no = v_app_no
    ) LOOP
        v_next_val := v_next_val + 1;
        v_app_no := 'ORG' || p_org_id::TEXT || '-' || v_year_prefix || '-' || LPAD(v_next_val::TEXT, 6, '0');
    END LOOP;

    RETURN v_app_no;
END;
$$;


--
-- Name: FUNCTION fn_generate_application_no(p_org_id bigint, p_academic_year character varying); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_generate_application_no(p_org_id bigint, p_academic_year character varying) IS 'Generates a unique, sequential organization-wise application number in format ORG{org_id}-{year}-{seq}.';


--
-- Name: fn_generate_class_code(bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_generate_class_code(p_org_id bigint) RETURNS character varying
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_seq_name TEXT;
    v_seq_val BIGINT;
    v_code VARCHAR(50);
BEGIN
    v_seq_name := 'school.seq_class_code_org_' || p_org_id::TEXT;

    BEGIN
        EXECUTE 'CREATE SEQUENCE IF NOT EXISTS ' || v_seq_name || ' START WITH 1 INCREMENT BY 1;';
    EXCEPTION
        WHEN duplicate_table THEN
            NULL;
    END;

    EXECUTE 'SELECT nextval(''' || v_seq_name || ''');' INTO v_seq_val;

    v_code := 'CLS-ORG' || p_org_id::TEXT || '-' || LPAD(v_seq_val::TEXT, 4, '0');

    RETURN v_code;
END;
$$;


--
-- Name: fn_generate_registration_no(bigint, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_generate_registration_no(p_org_id bigint, p_academic_year character varying) RETURNS character varying
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_next_val INT;
    v_reg_no VARCHAR(50);
    v_year_prefix VARCHAR(10);
BEGIN
    -- Validation
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RAISE EXCEPTION 'Invalid Organization ID provided for registration number generation.';
    END IF;

    IF p_academic_year IS NULL OR TRIM(p_academic_year) = '' THEN
        p_academic_year := TO_CHAR(CURRENT_DATE, 'YYYY');
    END IF;

    -- Extract leading 4 digits of academic year or fallback to current year
    v_year_prefix := SUBSTRING(REGEXP_REPLACE(p_academic_year, '[^0-9]', '', 'g') FROM 1 FOR 4);
    IF LENGTH(v_year_prefix) < 4 THEN
        v_year_prefix := TO_CHAR(CURRENT_DATE, 'YYYY');
    END IF;

    -- Count existing students for tenant & academic year
    SELECT COALESCE(COUNT(*), 0) + 1
    INTO v_next_val
    FROM school.student_master
    WHERE org_id = p_org_id
      AND academic_year = p_academic_year;

    -- Construct Registration Number: REG-ORG{org_id}-{year}-{6_digit_seq}
    v_reg_no := 'REG-ORG' || p_org_id::TEXT || '-' || v_year_prefix || '-' || LPAD(v_next_val::TEXT, 6, '0');

    -- Collision avoidance
    WHILE EXISTS (
        SELECT 1
        FROM school.student_master
        WHERE org_id = p_org_id AND registration_no = v_reg_no
    ) LOOP
        v_next_val := v_next_val + 1;
        v_reg_no := 'REG-ORG' || p_org_id::TEXT || '-' || v_year_prefix || '-' || LPAD(v_next_val::TEXT, 6, '0');
    END LOOP;

    RETURN v_reg_no;
END;
$$;


--
-- Name: FUNCTION fn_generate_registration_no(p_org_id bigint, p_academic_year character varying); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_generate_registration_no(p_org_id bigint, p_academic_year character varying) IS 'Generates a unique, sequential student registration number in format REG-ORG{org_id}-{year}-{seq}.';


--
-- Name: fn_generate_section_code(bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_generate_section_code(p_org_id bigint) RETURNS character varying
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_seq_name TEXT;
    v_seq_val BIGINT;
    v_code VARCHAR(50);
BEGIN
    v_seq_name := 'school.seq_section_code_org_' || p_org_id::TEXT;

    BEGIN
        EXECUTE 'CREATE SEQUENCE IF NOT EXISTS ' || v_seq_name || ' START WITH 1 INCREMENT BY 1;';
    EXCEPTION
        WHEN duplicate_table THEN
            NULL;
    END;

    EXECUTE 'SELECT nextval(''' || v_seq_name || ''');' INTO v_seq_val;

    v_code := 'SEC-ORG' || p_org_id::TEXT || '-' || LPAD(v_seq_val::TEXT, 4, '0');

    RETURN v_code;
END;
$$;


--
-- Name: fn_generate_session_code(bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_generate_session_code(p_org_id bigint) RETURNS character varying
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_seq_name TEXT;
    v_seq_val BIGINT;
    v_code VARCHAR(50);
BEGIN
    v_seq_name := 'school.seq_session_code_org_' || p_org_id::TEXT;

    BEGIN
        EXECUTE 'CREATE SEQUENCE IF NOT EXISTS ' || v_seq_name || ' START WITH 1 INCREMENT BY 1;';
    EXCEPTION
        WHEN duplicate_table THEN
            NULL;
    END;

    EXECUTE 'SELECT nextval(''' || v_seq_name || ''');' INTO v_seq_val;

    v_code := 'SES-ORG' || p_org_id::TEXT || '-' || LPAD(v_seq_val::TEXT, 4, '0');

    RETURN v_code;
END;
$$;


--
-- Name: fn_generate_student_code(bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_generate_student_code(p_org_id bigint) RETURNS character varying
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_next_val INT;
    v_student_code VARCHAR(30);
BEGIN
    -- Validation
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RAISE EXCEPTION 'Invalid Organization ID provided for student code generation.';
    END IF;

    -- Count existing students for the tenant
    SELECT COALESCE(COUNT(*), 0) + 1
    INTO v_next_val
    FROM school.student_master
    WHERE org_id = p_org_id;

    -- Construct Code: STU-ORG{org_id}-{6_digit_seq}
    v_student_code := 'STU-ORG' || p_org_id::TEXT || '-' || LPAD(v_next_val::TEXT, 6, '0');

    -- Collision avoidance
    WHILE EXISTS (
        SELECT 1
        FROM school.student_master
        WHERE org_id = p_org_id AND student_code = v_student_code
    ) LOOP
        v_next_val := v_next_val + 1;
        v_student_code := 'STU-ORG' || p_org_id::TEXT || '-' || LPAD(v_next_val::TEXT, 6, '0');
    END LOOP;

    RETURN v_student_code;
END;
$$;


--
-- Name: FUNCTION fn_generate_student_code(p_org_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_generate_student_code(p_org_id bigint) IS 'Generates a unique, sequential student code in format STU-ORG{org_id}-{seq}.';


--
-- Name: fn_generate_teacher_code(bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_generate_teacher_code(p_org_id bigint) RETURNS character varying
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_next_val INT;
    v_code VARCHAR(50);
BEGIN
    -- Input sanitization and validation
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RAISE EXCEPTION 'Invalid Organization ID provided for teacher code generation.';
    END IF;

    -- Count existing teacher records for atomicity within organization
    SELECT COALESCE(COUNT(*), 0) + 1
    INTO v_next_val
    FROM school.teacher_details
    WHERE org_id = p_org_id;

    -- Format: TCH-ORG{org_id}-{6_digit_seq} (e.g. TCH-ORG1001-000001)
    v_code := 'TCH-ORG' || p_org_id::TEXT || '-' || LPAD(v_next_val::TEXT, 6, '0');

    -- Collision fallback check
    WHILE EXISTS (
        SELECT 1 
        FROM school.teacher_details 
        WHERE org_id = p_org_id AND teacher_code = v_code
    ) LOOP
        v_next_val := v_next_val + 1;
        v_code := 'TCH-ORG' || p_org_id::TEXT || '-' || LPAD(v_next_val::TEXT, 6, '0');
    END LOOP;

    RETURN v_code;
END;
$$;


--
-- Name: FUNCTION fn_generate_teacher_code(p_org_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_generate_teacher_code(p_org_id bigint) IS 'Generates a unique, sequential organization-wise teacher code in format TCH-ORG{org_id}-{seq}.';


--
-- Name: fn_get_academic(character varying, bigint, bigint, bigint, bigint, bigint, bigint, jsonb); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_academic(p_action character varying, p_org_id bigint, p_academic_year_id bigint DEFAULT NULL::bigint, p_academic_set_id bigint DEFAULT NULL::bigint, p_teacher_id bigint DEFAULT NULL::bigint, p_student_id bigint DEFAULT NULL::bigint, p_exam_id bigint DEFAULT NULL::bigint, p_params jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    AS $$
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
                    WHERE m.student_id = e.student_id AND ex.academic_year_id = e.academic_year_id AND m.org_id = p_org_id AND m.is_deleted = FALSE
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
        LEFT JOIN school.student_exam_marks m ON ex.exam_id = m.exam_id AND e.student_id = m.student_id AND m.is_deleted = FALSE
        WHERE ex.exam_id = p_exam_id AND ex.org_id = p_org_id;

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
$$;


--
-- Name: FUNCTION fn_get_academic(p_action character varying, p_org_id bigint, p_academic_year_id bigint, p_academic_set_id bigint, p_teacher_id bigint, p_student_id bigint, p_exam_id bigint, p_params jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_academic(p_action character varying, p_org_id bigint, p_academic_year_id bigint, p_academic_set_id bigint, p_teacher_id bigint, p_student_id bigint, p_exam_id bigint, p_params jsonb) IS 'Unified query function for academic years, sets, enrollments, teacher assignments, calendar, exams, and marks.';


--
-- Name: fn_get_admin_dashboard(bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_admin_dashboard(p_org_id bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    -- Organization & Academic Year Variables
    v_org_name VARCHAR := 'School';
    v_org_code VARCHAR := '';
    v_active_academic_id BIGINT;
    v_active_academic_year_name VARCHAR := '2025-26';
    v_active_start_date DATE;
    v_active_end_date DATE;

    -- Stat Metrics Variables
    v_total_students INT := 0;
    v_new_students_month INT := 0;
    v_total_teachers INT := 0;
    v_teachers_on_leave_today INT := 0;
    v_total_classes INT := 0;
    v_total_sections INT := 0;
    v_today_enrolled INT := 0;
    v_today_absent INT := 0;
    v_today_leave INT := 0;
    v_today_present INT := 0;
    v_today_attendance_pct NUMERIC(5,1) := 0.0;
    v_total_events INT := 0;
    v_upcoming_events_count INT := 0;
    v_next_event_title VARCHAR := NULL;
    v_next_event_date TIMESTAMP := NULL;
    v_total_admissions INT := 0;
    v_this_year_admissions INT := 0;

    -- JSON Aggregation Variables
    v_stats_json JSONB;
    v_weekly_attendance_json JSONB := '[]'::jsonb;
    v_gender_json JSONB := '[]'::jsonb;
    v_yearly_admissions_json JSONB := '[]'::jsonb;
    v_recent_leaves_json JSONB := '[]'::jsonb;
    v_upcoming_events_json JSONB := '[]'::jsonb;
    v_week_start DATE;
BEGIN
    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (org_id) is mandatory and must be a positive integer.',
            'timestamp', CURRENT_TIMESTAMP
        );
    END IF;

    -- 2. Fetch Organization Details
    SELECT COALESCE(organization_name, 'School'), COALESCE(org_code, '')
    INTO v_org_name, v_org_code
    FROM school.organization
    WHERE org_id = p_org_id AND is_deleted = FALSE;

    -- 3. Fetch Active Academic Year
    SELECT academic_year_id, year_name, start_date, end_date
    INTO v_active_academic_id, v_active_academic_year_name, v_active_start_date, v_active_end_date
    FROM school.academic_year
    WHERE org_id = p_org_id
      AND is_deleted = FALSE
      AND (status = 'ACTIVE' OR is_active = TRUE)
    ORDER BY start_date DESC
    LIMIT 1;

    IF v_active_academic_year_name IS NULL THEN
        v_active_academic_year_name := EXTRACT(YEAR FROM CURRENT_DATE)::text || '-' || (EXTRACT(YEAR FROM CURRENT_DATE) + 1)::text;
    END IF;

    -- 4. Calculate Top Stat Metrics
    -- 4.1 Total Students & New Students this month
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (WHERE date_trunc('month', created_at) = date_trunc('month', CURRENT_DATE))
    INTO v_total_students, v_new_students_month
    FROM school.student_master
    WHERE org_id = p_org_id AND is_deleted = FALSE;

    -- 4.2 Total Teachers & Teachers on leave today
    SELECT COUNT(*)
    INTO v_total_teachers
    FROM school.teacher_details
    WHERE org_id = p_org_id AND is_deleted = FALSE;

    SELECT COUNT(DISTINCT teacher_id)
    INTO v_teachers_on_leave_today
    FROM school.teacher_leave
    WHERE org_id = p_org_id
      AND is_deleted = FALSE
      AND status = 'APPROVED'
      AND CURRENT_DATE BETWEEN from_date AND to_date;

    -- 4.3 Total Classes & Total Sections
    SELECT COUNT(*)
    INTO v_total_classes
    FROM school.class_master
    WHERE org_id = p_org_id AND is_deleted = FALSE;

    SELECT COUNT(*)
    INTO v_total_sections
    FROM school.class_section
    WHERE org_id = p_org_id AND is_deleted = FALSE;

    -- 4.4 Today's Attendance
    SELECT 
        COALESCE(SUM(total_students), 0),
        COALESCE(SUM(absent_count), 0),
        COALESCE(SUM(leave_count), 0)
    INTO v_today_enrolled, v_today_absent, v_today_leave
    FROM school.attendance_header
    WHERE org_id = p_org_id
      AND attendance_date = CURRENT_DATE
      AND is_deleted = FALSE;

    IF v_today_enrolled > 0 THEN
        v_today_present := GREATEST(0, v_today_enrolled - v_today_absent - v_today_leave);
        v_today_attendance_pct := ROUND((v_today_present::NUMERIC / v_today_enrolled::NUMERIC) * 100, 1);
    ELSE
        -- If today's class attendance is not yet recorded, check total active student count as denominator
        v_today_enrolled := v_total_students;
        v_today_present := 0;
        v_today_attendance_pct := 0.0;
    END IF;

    -- 4.5 Total Events & Upcoming Events
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (WHERE event_status = 'UPCOMING' OR event_start_date >= CURRENT_DATE)
    INTO v_total_events, v_upcoming_events_count
    FROM school.event_master
    WHERE org_id = p_org_id AND is_deleted = FALSE;

    SELECT event_title, event_start_date
    INTO v_next_event_title, v_next_event_date
    FROM school.event_master
    WHERE org_id = p_org_id
      AND is_deleted = FALSE
      AND (event_status = 'UPCOMING' OR event_start_date >= CURRENT_DATE)
    ORDER BY event_start_date ASC
    LIMIT 1;

    -- 4.6 Total Admissions & This Year Admissions
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (
            WHERE academic_year = v_active_academic_year_name
               OR (v_active_start_date IS NOT NULL AND application_date BETWEEN v_active_start_date AND v_active_end_date)
               OR EXTRACT(YEAR FROM COALESCE(application_date, created_at::date)) = EXTRACT(YEAR FROM CURRENT_DATE)
        )
    INTO v_total_admissions, v_this_year_admissions
    FROM school.admission_application
    WHERE org_id = p_org_id AND is_deleted = FALSE;

    -- 4.7 Build Stats JSON
    v_stats_json := jsonb_build_object(
        'total_students', v_total_students,
        'new_students_this_month', v_new_students_month,
        'total_teachers', v_total_teachers,
        'teachers_on_leave_today', v_teachers_on_leave_today,
        'total_classes', v_total_classes,
        'total_sections', v_total_sections,
        'today_attendance_pct', v_today_attendance_pct,
        'today_attendance_present', v_today_present,
        'today_attendance_total', v_today_enrolled,
        'total_events', v_total_events,
        'upcoming_events_count', v_upcoming_events_count,
        'next_event_title', v_next_event_title,
        'next_event_date', v_next_event_date,
        'total_admissions', v_total_admissions,
        'this_year_admissions', v_this_year_admissions,
        'active_academic_year', v_active_academic_year_name,
        'organization_name', v_org_name,
        'org_code', v_org_code
    );

    -- 5. Weekly Attendance Overview (Monday to Saturday of current week)
    v_week_start := date_trunc('week', CURRENT_DATE)::DATE;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'name', to_char(d.day_date, 'Dy'),
            'date', d.day_date,
            'present', COALESCE(att.present_count, 0),
            'absent', COALESCE(att.absent_count, 0)
        ) ORDER BY d.day_date ASC
    ), '[]'::jsonb)
    INTO v_weekly_attendance_json
    FROM (
        SELECT (v_week_start + (i || ' days')::INTERVAL)::DATE AS day_date
        FROM generate_series(0, 5) AS i
    ) d
    LEFT JOIN (
        SELECT 
            ah.attendance_date,
            SUM(GREATEST(0, ah.total_students - ah.absent_count - ah.leave_count))::INT AS present_count,
            SUM(ah.absent_count + ah.leave_count)::INT AS absent_count
        FROM school.attendance_header ah
        WHERE ah.org_id = p_org_id
          AND ah.is_deleted = FALSE
          AND ah.attendance_date BETWEEN v_week_start AND (v_week_start + INTERVAL '5 days')::DATE
        GROUP BY ah.attendance_date
    ) att ON att.attendance_date = d.day_date;

    -- 6. Gender Distribution (Student breakdown from linked admission applications)
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'name', INITCAP(TRIM(g.gender_label)),
            'value', g.student_count
        ) ORDER BY g.student_count DESC
    ), '[]'::jsonb)
    INTO v_gender_json
    FROM (
        SELECT 
            COALESCE(NULLIF(TRIM(a.gender), ''), 'Other') AS gender_label,
            COUNT(*)::INT AS student_count
        FROM school.student_master s
        JOIN school.admission_application a 
          ON s.admission_id = a.id AND s.org_id = a.org_id
        WHERE s.org_id = p_org_id 
          AND s.is_deleted = FALSE 
          AND a.is_deleted = FALSE
        GROUP BY COALESCE(NULLIF(TRIM(a.gender), ''), 'Other')
    ) g;

    -- If no students enrolled yet, return standard empty distribution
    IF v_gender_json = '[]'::jsonb THEN
        v_gender_json := jsonb_build_array(
            jsonb_build_object('name', 'Male', 'value', 0),
            jsonb_build_object('name', 'Female', 'value', 0),
            jsonb_build_object('name', 'Other', 'value', 0)
        );
    END IF;

    -- 7. Yearly Admissions Trend (Month-wise counts for current academic year / 12 months)
    WITH months_series AS (
        SELECT 
            to_char(m, 'Mon') AS month_name,
            to_char(m, 'YYYY-MM') AS year_month,
            m AS month_date
        FROM generate_series(
            COALESCE(v_active_start_date, date_trunc('year', CURRENT_DATE)::DATE),
            COALESCE(v_active_end_date, (date_trunc('year', CURRENT_DATE) + INTERVAL '11 months')::DATE),
            INTERVAL '1 month'
        ) m
    )
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'month', ms.month_name,
            'admissions', COALESCE(adm.cnt, 0)
        ) ORDER BY ms.month_date ASC
    ), '[]'::jsonb)
    INTO v_yearly_admissions_json
    FROM months_series ms
    LEFT JOIN (
        SELECT 
            to_char(COALESCE(application_date, created_at::DATE), 'YYYY-MM') AS app_ym,
            COUNT(*)::INT AS cnt
        FROM school.admission_application
        WHERE org_id = p_org_id
          AND is_deleted = FALSE
          AND (
              academic_year = v_active_academic_year_name
              OR (v_active_start_date IS NOT NULL AND application_date BETWEEN v_active_start_date AND v_active_end_date)
              OR EXTRACT(YEAR FROM COALESCE(application_date, created_at::DATE)) = EXTRACT(YEAR FROM CURRENT_DATE)
          )
        GROUP BY to_char(COALESCE(application_date, created_at::DATE), 'YYYY-MM')
    ) adm ON adm.app_ym = ms.year_month;

    -- 8. Recently Applied Leaves (Latest 4 records from school.teacher_leave)
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'leave_id', tl.leave_id,
            'teacher_id', tl.teacher_id,
            'teacher_code', td.teacher_code,
            'teacher_name', COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))),
            'first_name', td.first_name,
            'last_name', td.last_name,
            'leave_type', tl.leave_type,
            'from_date', tl.from_date,
            'to_date', tl.to_date,
            'total_days', tl.total_days,
            'reason', tl.reason,
            'status', tl.status,
            'admin_remark', tl.admin_remark,
            'created_at', tl.created_at
        ) ORDER BY tl.created_at DESC
    ), '[]'::jsonb)
    INTO v_recent_leaves_json
    FROM (
        SELECT *
        FROM school.teacher_leave
        WHERE org_id = p_org_id AND is_deleted = FALSE
        ORDER BY created_at DESC
        LIMIT 4
    ) tl
    LEFT JOIN school.teacher_details td 
      ON tl.teacher_id = td.teacher_id AND tl.org_id = td.org_id;

    -- 9. Upcoming Events (Latest 4 upcoming/active events from school.event_master)
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'event_id', em.event_id,
            'event_title', em.event_title,
            'event_short_description', em.event_short_description,
            'event_type', em.event_type,
            'event_status', em.event_status,
            'publish_status', em.publish_status,
            'event_start_date', em.event_start_date,
            'event_end_date', em.event_end_date,
            'thumbnail_image_url', em.thumbnail_image_url
        ) ORDER BY em.event_start_date ASC
    ), '[]'::jsonb)
    INTO v_upcoming_events_json
    FROM (
        SELECT *
        FROM school.event_master
        WHERE org_id = p_org_id
          AND is_deleted = FALSE
          AND (event_status = 'UPCOMING' OR event_start_date >= CURRENT_DATE)
        ORDER BY event_start_date ASC
        LIMIT 4
    ) em;

    -- 10. Return Unified Response
    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Admin dashboard metrics retrieved successfully.',
        'data', jsonb_build_object(
            'stats', v_stats_json,
            'weekly_attendance', v_weekly_attendance_json,
            'gender_distribution', v_gender_json,
            'yearly_admissions', v_yearly_admissions_json,
            'recent_leaves', v_recent_leaves_json,
            'upcoming_events', v_upcoming_events_json
        ),
        'timestamp', CURRENT_TIMESTAMP
    );
END;
$$;


--
-- Name: FUNCTION fn_get_admin_dashboard(p_org_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_admin_dashboard(p_org_id bigint) IS 'Aggregates complete multi-tenant metrics, charts, leaves, and events for the Admin Dashboard in a single round-trip.';


--
-- Name: fn_get_admission(bigint, bigint, character varying, character varying, character varying, character varying, character varying, integer, integer, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_admission(p_org_id bigint, p_id bigint DEFAULT NULL::bigint, p_search character varying DEFAULT NULL::character varying, p_status character varying DEFAULT NULL::character varying, p_class character varying DEFAULT NULL::character varying, p_academic_year character varying DEFAULT NULL::character varying, p_city character varying DEFAULT NULL::character varying, p_page integer DEFAULT 1, p_limit integer DEFAULT 10, p_sort_by character varying DEFAULT 'created_at'::character varying, p_sort_order character varying DEFAULT 'DESC'::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_offset INT;
    v_total_records INT := 0;
    v_total_pages INT := 0;
    v_data JSONB;
    v_single_record JSONB;
BEGIN
    -- Tenant Validation Guard
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (Tenant) is mandatory.'
        );
    END IF;

    -- Standardize pagination defaults
    IF p_page IS NULL OR p_page < 1 THEN p_page := 1; END IF;
    IF p_limit IS NULL OR p_limit < 1 THEN p_limit := 10; END IF;
    IF p_limit > 100 THEN p_limit := 100; END IF;
    v_offset := (p_page - 1) * p_limit;

    -- Sanitise inputs
    p_search        := TRIM(p_search); IF p_search = '' THEN p_search := NULL; END IF;
    p_status        := UPPER(TRIM(p_status)); IF p_status = '' THEN p_status := NULL; END IF;
    p_class         := TRIM(p_class); IF p_class = '' THEN p_class := NULL; END IF;
    p_academic_year := TRIM(p_academic_year); IF p_academic_year = '' THEN p_academic_year := NULL; END IF;
    p_city          := TRIM(p_city); IF p_city = '' THEN p_city := NULL; END IF;

    -- CASE 1: Single Record Full Payload Fetch
    IF p_id IS NOT NULL AND p_id > 0 THEN
SELECT
    to_jsonb(a)
    ||
    jsonb_build_object(
        'student_full_name',
            concat_ws(
                ' ',
                a.student_first_name,
                a.student_middle_name,
                a.student_last_name
            )
    )
    ||
    jsonb_build_object(
        'documents',
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', d.id,
                        'org_id', d.org_id,
                        'admission_id', d.admission_id,
                        'document_name', d.document_name,
                        'document_type', d.document_type,
                        's3_key', d.s3_key,
                        'verified', d.verified,
                        'verified_by', d.verified_by,
                        'verified_at', d.verified_at,
                        'created_at', d.created_at
                    )
                )
                FROM school.admission_document d
                WHERE d.admission_id = a.id
                  AND d.org_id = a.org_id
            ),
            '[]'::jsonb
        )
    )
    ||
    jsonb_build_object(
        'status_history',
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', h.id,
                        'org_id', h.org_id,
                        'admission_id', h.admission_id,
                        'old_status', h.old_status,
                        'new_status', h.new_status,
                        'remarks', h.remarks,
                        'changed_by', h.changed_by,
                        'created_at', h.created_at
                    )
                    ORDER BY h.created_at DESC
                )
                FROM school.admission_status_history h
                WHERE h.admission_id = a.id
                  AND h.org_id = a.org_id
            ),
            '[]'::jsonb
        )
    )
INTO v_single_record
        FROM school.admission_application a
        WHERE a.id = p_id 
          AND a.org_id = p_org_id
          AND a.is_deleted = FALSE;

        IF v_single_record IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_RECORD_NOT_FOUND',
                'message', 'Admission application record not found.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'data', v_single_record
        );
    END IF;

    -- CASE 2: Paginated List Query with Comprehensive Multi-Attribute Search
    SELECT COUNT(*)
    INTO v_total_records
    FROM school.admission_application a
    WHERE a.org_id = p_org_id
      AND a.is_deleted = FALSE
      AND (p_status IS NULL OR a.admission_status = p_status)
      AND (p_class IS NULL OR a.admission_class = p_class)
      AND (p_academic_year IS NULL OR a.academic_year = p_academic_year)
      AND (p_city IS NULL OR a.city ILIKE '%' || p_city || '%')
      AND (
          p_search IS NULL OR
          a.application_no ILIKE '%' || p_search || '%' OR
          a.student_first_name ILIKE '%' || p_search || '%' OR
          a.student_last_name ILIKE '%' || p_search || '%' OR
          a.father_name ILIKE '%' || p_search || '%' OR
          a.father_mobile ILIKE '%' || p_search || '%' OR
          a.aadhaar_no ILIKE '%' || p_search || '%' OR
          a.admission_class ILIKE '%' || p_search || '%' OR
          a.admission_status ILIKE '%' || p_search || '%' OR
          a.city ILIKE '%' || p_search || '%' OR
          a.academic_year ILIKE '%' || p_search || '%'
      );

    v_total_pages := CEIL(v_total_records::DECIMAL / p_limit::DECIMAL);

    -- Fetch Paginated Array
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', a.id,
                'org_id', a.org_id,
                'application_no', a.application_no,
                'academic_year', a.academic_year,
                'application_date', a.application_date,
                'admission_type', a.admission_type,
                'admission_class', a.admission_class,
                'section', a.section,
                'student_first_name', a.student_first_name,
                'student_last_name', a.student_last_name,
                'student_full_name', a.student_first_name || COALESCE(' ' || a.student_last_name, ''),
                'dob', a.dob,
                'gender', a.gender,
                'aadhaar_no', a.aadhaar_no,
                'father_name', a.father_name,
                'father_mobile', a.father_mobile,
                'mother_name', a.mother_name,
                'city', a.city,
                'transport_required', a.transport_required,
                'hostel_required', a.hostel_required,
                'admission_status', a.admission_status,
                'is_active', a.is_active,
                'created_at', a.created_at,
                'updated_at', a.updated_at
            )
        ), '[]'::jsonb
    )
    INTO v_data
    FROM (
        SELECT a.*
        FROM school.admission_application a
        WHERE a.org_id = p_org_id
          AND a.is_deleted = FALSE
          AND (p_status IS NULL OR a.admission_status = p_status)
          AND (p_class IS NULL OR a.admission_class = p_class)
          AND (p_academic_year IS NULL OR a.academic_year = p_academic_year)
          AND (p_city IS NULL OR a.city ILIKE '%' || p_city || '%')
          AND (
              p_search IS NULL OR
              a.application_no ILIKE '%' || p_search || '%' OR
              a.student_first_name ILIKE '%' || p_search || '%' OR
              a.student_last_name ILIKE '%' || p_search || '%' OR
              a.father_name ILIKE '%' || p_search || '%' OR
              a.father_mobile ILIKE '%' || p_search || '%' OR
              a.aadhaar_no ILIKE '%' || p_search || '%' OR
              a.admission_class ILIKE '%' || p_search || '%' OR
              a.admission_status ILIKE '%' || p_search || '%' OR
              a.city ILIKE '%' || p_search || '%' OR
              a.academic_year ILIKE '%' || p_search || '%'
          )
        ORDER BY 
            CASE WHEN LOWER(p_sort_by) = 'application_no' AND UPPER(p_sort_order) = 'ASC' THEN a.application_no END ASC,
            CASE WHEN LOWER(p_sort_by) = 'application_no' AND UPPER(p_sort_order) = 'DESC' THEN a.application_no END DESC,
            CASE WHEN LOWER(p_sort_by) = 'student_name' AND UPPER(p_sort_order) = 'ASC' THEN a.student_first_name END ASC,
            CASE WHEN LOWER(p_sort_by) = 'student_name' AND UPPER(p_sort_order) = 'DESC' THEN a.student_first_name END DESC,
            CASE WHEN LOWER(p_sort_by) = 'admission_status' AND UPPER(p_sort_order) = 'ASC' THEN a.admission_status END ASC,
            CASE WHEN LOWER(p_sort_by) = 'admission_status' AND UPPER(p_sort_order) = 'DESC' THEN a.admission_status END DESC,
            CASE WHEN LOWER(p_sort_by) = 'created_at' AND UPPER(p_sort_order) = 'ASC' THEN a.created_at END ASC,
            CASE WHEN LOWER(p_sort_by) = 'created_at' AND UPPER(p_sort_order) = 'DESC' THEN a.created_at END DESC
        LIMIT p_limit OFFSET v_offset
    ) a;

    RETURN jsonb_build_object(
        'success', TRUE,
        'pagination', jsonb_build_object(
            'total_records', v_total_records,
            'page', p_page,
            'limit', p_limit,
            'total_pages', v_total_pages
        ),
        'data', v_data
    );
END;
$$;


--
-- Name: FUNCTION fn_get_admission(p_org_id bigint, p_id bigint, p_search character varying, p_status character varying, p_class character varying, p_academic_year character varying, p_city character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_admission(p_org_id bigint, p_id bigint, p_search character varying, p_status character varying, p_class character varying, p_academic_year character varying, p_city character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying) IS 'Fetches single admission application detail with 53 columns + documents + status history or paginated search list for the final table schema.';


--
-- Name: fn_get_attendance(character varying, bigint, jsonb); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_attendance(p_action character varying, p_org_id bigint, p_params jsonb) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    AS $_$
DECLARE
    v_action VARCHAR;
    v_academic_id BIGINT;
    v_class_id BIGINT;
    v_class_name VARCHAR;
    v_section_id BIGINT;
    v_section_name VARCHAR;
    v_raw_class VARCHAR;
    v_raw_section VARCHAR;
    v_student_id BIGINT;
    v_teacher_id BIGINT;
    v_attendance_date DATE;
    v_start_date DATE;
    v_end_date DATE;
    v_header RECORD;
    v_holiday RECORD;
    v_students JSONB;
    v_history JSONB;
    v_holidays JSONB;
    v_class_report JSONB;
    v_student_report JSONB;
    v_summary JSONB;
    v_dashboard JSONB;
BEGIN
    v_action := UPPER(TRIM(COALESCE(p_action, '')));

    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object('success', FALSE, 'message', 'org_id is required');
    END IF;

    v_academic_id := COALESCE(NULLIF(p_params->>'academic_id', '')::BIGINT, NULLIF(p_params->>'academic_year_id', '')::BIGINT);
    v_raw_class := NULLIF(TRIM(COALESCE(p_params->>'class_id', '')), '');
    v_raw_section := NULLIF(TRIM(COALESCE(p_params->>'section_id', p_params->>'class_section_id', '')), '');
    v_student_id := NULLIF(p_params->>'student_id', '')::BIGINT;
    v_teacher_id := NULLIF(p_params->>'teacher_id', '')::BIGINT;
    v_attendance_date := NULLIF(p_params->>'attendance_date', '')::DATE;
    v_start_date := NULLIF(p_params->>'start_date', '')::DATE;
    v_end_date := NULLIF(p_params->>'end_date', '')::DATE;

    -- Resolve class_id and class_name
    IF v_raw_class IS NOT NULL THEN
        IF v_raw_class ~ '^[0-9]+$' THEN
            v_class_id := v_raw_class::BIGINT;
            SELECT class_name INTO v_class_name FROM school.class_master WHERE class_id = v_class_id AND org_id = p_org_id LIMIT 1;
            -- If not found in class_master, check academic_set
            IF v_class_name IS NULL THEN
                SELECT cm.class_id, cm.class_name INTO v_class_id, v_class_name
                FROM school.academic_set aset
                JOIN school.class_master cm ON cm.class_id = aset.class_id AND cm.org_id = aset.org_id
                WHERE aset.academic_set_id = v_raw_class::BIGINT AND aset.org_id = p_org_id LIMIT 1;
            END IF;
        ELSE
            v_class_name := v_raw_class;
            SELECT class_id INTO v_class_id FROM school.class_master WHERE (class_name ILIKE v_class_name OR class_code ILIKE v_class_name) AND org_id = p_org_id LIMIT 1;
        END IF;
    END IF;

    -- Resolve section_id and section_name
    IF v_raw_section IS NOT NULL AND v_raw_section <> '0' THEN
        IF v_raw_section ~ '^[0-9]+$' THEN
            v_section_id := v_raw_section::BIGINT;
            SELECT section_name INTO v_section_name FROM school.class_section WHERE class_section_id = v_section_id AND org_id = p_org_id LIMIT 1;
        ELSE
            v_section_name := v_raw_section;
            SELECT class_section_id INTO v_section_id FROM school.class_section WHERE (section_name ILIKE v_section_name OR section_code ILIKE v_section_name) AND (v_class_id IS NULL OR class_id = v_class_id) AND org_id = p_org_id LIMIT 1;
        END IF;
    ELSE
        v_section_id := 0;
        v_section_name := NULL;
    END IF;

    -- =========================================================================
    -- 1. ACTION: GET_DAILY_SHEET (Load class roster + exceptions for specific date)
    -- =========================================================================
    IF v_action = 'GET_DAILY_SHEET' THEN
        IF (v_class_id IS NULL AND v_class_name IS NULL) OR v_attendance_date IS NULL THEN
            RETURN jsonb_build_object('success', FALSE, 'message', 'class_id and attendance_date are required');
        END IF;

        -- Check Holiday Master
        SELECT id, holiday_name, holiday_type, description
        INTO v_holiday
        FROM school.holiday_master
        WHERE org_id = p_org_id
          AND holiday_date = v_attendance_date
          AND (v_academic_id IS NULL OR academic_id = v_academic_id)
          AND is_deleted = FALSE
        LIMIT 1;

        -- Check Attendance Header
        SELECT 
            h.id, h.attendance_date, h.status, h.total_students, 
            h.absent_count, h.leave_count, 
            COALESCE(h.morning_absent_count, h.absent_count, 0) AS morning_absent_count,
            COALESCE(h.morning_leave_count, h.leave_count, 0) AS morning_leave_count,
            COALESCE(h.afternoon_absent_count, h.absent_count, 0) AS afternoon_absent_count,
            COALESCE(h.afternoon_leave_count, h.leave_count, 0) AS afternoon_leave_count,
            h.remarks, h.teacher_id, t.full_name AS teacher_name, h.updated_at
        INTO v_header
        FROM school.attendance_header h
        LEFT JOIN school.teacher_details t ON t.teacher_id = h.teacher_id AND t.org_id = h.org_id
        WHERE h.org_id = p_org_id
          AND (v_class_id IS NULL OR h.class_id = v_class_id)
          AND (v_section_id IS NULL OR v_section_id = 0 OR h.section_id = v_section_id)
          AND h.attendance_date = v_attendance_date
          AND h.is_deleted = FALSE
        LIMIT 1;

        -- Fetch Active Students and dynamically evaluate status based on Exception model
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'student_id', s.student_id,
                'admission_no', a.application_no,
                'registration_no', s.registration_no,
                'student_code', s.student_code,
                'roll_number', COALESCE(e.roll_number, s.roll_no, ''),
                'first_name', a.student_first_name,
                'last_name', a.student_last_name,
                'full_name', CONCAT_WS(' ', a.student_first_name, NULLIF(a.student_middle_name, ''), a.student_last_name),
                'gender', a.gender,
                'class_id', COALESCE(s.class_id, v_class_name, v_class_id::VARCHAR),
                'section_id', COALESCE(s.section_id, v_section_name, v_section_id::VARCHAR),
                'morning_status', CASE 
                    WHEN v_holiday.id IS NOT NULL THEN 'HOLIDAY'
                    WHEN d.morning_status = 'ABSENT' OR (d.morning_status IS NULL AND d.status_id = 2) THEN 'ABSENT'
                    ELSE 'PRESENT'
                END,
                'afternoon_status', CASE 
                    WHEN v_holiday.id IS NOT NULL THEN 'HOLIDAY'
                    WHEN d.afternoon_status = 'ABSENT' OR (d.afternoon_status IS NULL AND d.status_id = 2) THEN 'ABSENT'
                    ELSE 'PRESENT'
                END,
                'morning_remarks', COALESCE(d.morning_remarks, d.remarks, ''),
                'afternoon_remarks', COALESCE(d.afternoon_remarks, d.remarks, ''),
                'status', CASE 
                    WHEN v_holiday.id IS NOT NULL THEN 'HOLIDAY'
                    WHEN d.status_id = 2 OR d.morning_status = 'ABSENT' OR d.afternoon_status = 'ABSENT' THEN 'ABSENT'
                    ELSE 'PRESENT'
                END,
                'remarks', COALESCE(d.remarks, d.morning_remarks, d.afternoon_remarks, '')
            ) ORDER BY COALESCE(e.roll_number, s.roll_no, ''), a.student_first_name ASC
        ), '[]'::jsonb) INTO v_students
        FROM school.student_master s
        JOIN school.admission_application a ON a.id = s.admission_id AND a.org_id = s.org_id
        LEFT JOIN school.student_enrollment e ON e.student_id = s.student_id AND e.org_id = s.org_id AND e.is_deleted = FALSE 
            AND (v_academic_id IS NULL OR e.academic_year_id = v_academic_id)
        LEFT JOIN school.academic_set aset ON aset.academic_set_id = e.academic_set_id AND aset.org_id = e.org_id AND aset.is_deleted = FALSE
        LEFT JOIN school.attendance_details d ON d.student_id = s.student_id 
            AND d.attendance_header_id = v_header.id
            AND d.is_deleted = FALSE
        WHERE s.org_id = p_org_id
          AND s.is_deleted = FALSE
          AND (s.is_active = TRUE OR s.student_status ILIKE 'Active')
          AND (
              (v_class_id IS NOT NULL AND s.class_id = v_class_id::VARCHAR) OR
              (v_class_name IS NOT NULL AND (s.class_id ILIKE v_class_name OR s.class_id ILIKE ('%' || v_class_name || '%'))) OR
              (v_class_id IS NOT NULL AND aset.class_id = v_class_id)
          )
          AND (
              v_section_id IS NULL OR v_section_id = 0 OR
              s.section_id = v_section_id::VARCHAR OR
              (v_section_name IS NOT NULL AND (
                  s.section_id ILIKE v_section_name OR 
                  s.section_id ILIKE ('%' || v_section_name || '%') OR 
                  s.section_id = REPLACE(v_section_name, 'Section ', '')
              )) OR
              (v_section_name IS NOT NULL AND aset.section ILIKE v_section_name)
          );

        RETURN jsonb_build_object(
            'success', TRUE,
            'is_holiday', (v_holiday.id IS NOT NULL),
            'holiday', CASE WHEN v_holiday.id IS NOT NULL THEN jsonb_build_object(
                'id', v_holiday.id,
                'name', v_holiday.holiday_name,
                'type', v_holiday.holiday_type,
                'description', v_holiday.description
            ) ELSE NULL END,
            'is_taken', (v_header.id IS NOT NULL),
            'header', CASE WHEN v_header.id IS NOT NULL THEN jsonb_build_object(
                'id', v_header.id,
                'status', v_header.status,
                'total_students', v_header.total_students,
                'present_count', GREATEST(0, v_header.total_students - v_header.absent_count),
                'absent_count', v_header.absent_count,
                'leave_count', 0,
                'morning_present_count', GREATEST(0, v_header.total_students - COALESCE(v_header.morning_absent_count, 0)),
                'morning_absent_count', COALESCE(v_header.morning_absent_count, 0),
                'morning_leave_count', 0,
                'afternoon_present_count', GREATEST(0, v_header.total_students - COALESCE(v_header.afternoon_absent_count, 0)),
                'afternoon_absent_count', COALESCE(v_header.afternoon_absent_count, 0),
                'afternoon_leave_count', 0,
                'teacher_name', v_header.teacher_name,
                'remarks', v_header.remarks,
                'updated_at', v_header.updated_at
            ) ELSE NULL END,
            'students', v_students
        );

    -- =========================================================================
    -- 2. ACTION: GET_HISTORY (List attendance submission history)
    -- =========================================================================
    ELSIF v_action = 'GET_HISTORY' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'header_id', h.id,
                'academic_id', h.academic_id,
                'class_id', h.class_id,
                'class_name', COALESCE(c.class_name, 'Class ' || h.class_id),
                'section_id', h.section_id,
                'section_name', COALESCE(sec.section_name, 'Section ' || h.section_id),
                'attendance_date', h.attendance_date,
                'teacher_id', h.teacher_id,
                'teacher_name', COALESCE(t.full_name, 'Staff'),
                'total_students', h.total_students,
                'present_count', GREATEST(0, h.total_students - h.absent_count),
                'absent_count', h.absent_count,
                'leave_count', 0,
                'morning_present_count', GREATEST(0, h.total_students - COALESCE(h.morning_absent_count, h.absent_count, 0)),
                'morning_absent_count', COALESCE(h.morning_absent_count, h.absent_count, 0),
                'morning_leave_count', 0,
                'afternoon_present_count', GREATEST(0, h.total_students - COALESCE(h.afternoon_absent_count, h.absent_count, 0)),
                'afternoon_absent_count', COALESCE(h.afternoon_absent_count, h.absent_count, 0),
                'afternoon_leave_count', 0,
                'attendance_percentage', CASE 
                    WHEN h.total_students > 0 
                    THEN ROUND(((h.total_students - h.absent_count)::NUMERIC / h.total_students) * 100, 1)
                    ELSE 0 
                END,
                'status', h.status,
                'remarks', h.remarks,
                'updated_at', h.updated_at
            ) ORDER BY h.attendance_date DESC, h.class_id ASC, h.section_id ASC
        ), '[]'::jsonb) INTO v_history
        FROM school.attendance_header h
        LEFT JOIN school.class_master c ON c.class_id = h.class_id AND c.org_id = h.org_id
        LEFT JOIN school.class_section sec ON sec.class_section_id = h.section_id AND sec.org_id = h.org_id
        LEFT JOIN school.teacher_details t ON t.teacher_id = h.teacher_id AND t.org_id = h.org_id
        WHERE h.org_id = p_org_id
          AND (v_academic_id IS NULL OR h.academic_id = v_academic_id)
          AND (v_class_id IS NULL OR h.class_id = v_class_id)
          AND (v_section_id IS NULL OR h.section_id = v_section_id OR v_section_id = 0)
          AND (v_teacher_id IS NULL OR h.teacher_id = v_teacher_id)
          AND (v_start_date IS NULL OR h.attendance_date >= v_start_date)
          AND (v_end_date IS NULL OR h.attendance_date <= v_end_date)
          AND h.is_deleted = FALSE;

        RETURN jsonb_build_object('success', TRUE, 'history', v_history);

    -- =========================================================================
    -- 3. ACTION: GET_HOLIDAYS (List holiday calendar)
    -- =========================================================================
    ELSIF v_action IN ('GET_HOLIDAYS', 'GET_HOLIDAY_LIST') THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'id', hm.id,
                'academic_id', hm.academic_id,
                'holiday_name', hm.holiday_name,
                'holiday_type', hm.holiday_type,
                'holiday_date', hm.holiday_date,
                'description', hm.description,
                'is_active', hm.is_active,
                'created_at', hm.created_at
            ) ORDER BY hm.holiday_date ASC
        ), '[]'::jsonb) INTO v_holidays
        FROM school.holiday_master hm
        WHERE hm.org_id = p_org_id
          AND (v_academic_id IS NULL OR hm.academic_id = v_academic_id)
          AND hm.is_deleted = FALSE;

        RETURN jsonb_build_object('success', TRUE, 'holidays', v_holidays);

-- =========================================================================
-- 4. ACTION: GET_CLASS_REPORT (Class-wise attendance report)
-- =========================================================================
ELSIF v_action = 'GET_CLASS_REPORT' THEN
    WITH class_stats AS (
        SELECT
            c.class_id,
            c.class_name,
            (
                SELECT COUNT(DISTINCT s.student_id)
                FROM school.student_master s
                LEFT JOIN school.student_enrollment e ON e.student_id = s.student_id AND e.org_id = s.org_id AND e.is_deleted = FALSE AND (v_academic_id IS NULL OR e.academic_year_id = v_academic_id)
                LEFT JOIN school.academic_set aset ON aset.academic_set_id = e.academic_set_id AND aset.org_id = e.org_id AND aset.is_deleted = FALSE
                WHERE s.org_id = c.org_id
                  AND s.is_deleted = FALSE
                  AND (s.is_active = TRUE OR s.student_status ILIKE 'Active')
                  AND (s.class_id = c.class_id::VARCHAR OR s.class_id = c.class_name OR aset.class_id = c.class_id)
            ) AS total_students,
            (
                SELECT COUNT(DISTINCT h.attendance_date)
                FROM school.attendance_header h
                WHERE h.class_id = c.class_id
                  AND h.org_id = c.org_id
                  AND h.is_deleted = FALSE
                  AND (v_academic_id IS NULL OR h.academic_id = v_academic_id)
                  AND (v_start_date IS NULL OR h.attendance_date >= v_start_date)
                  AND (v_end_date IS NULL OR h.attendance_date <= v_end_date)
            ) AS working_days,
            COALESCE((
                SELECT SUM(h.absent_count)
                FROM school.attendance_header h
                WHERE h.class_id = c.class_id
                  AND h.org_id = c.org_id
                  AND h.is_deleted = FALSE
                  AND (v_academic_id IS NULL OR h.academic_id = v_academic_id)
                  AND (v_start_date IS NULL OR h.attendance_date >= v_start_date)
                  AND (v_end_date IS NULL OR h.attendance_date <= v_end_date)
            ), 0) AS total_absent_records,
            0 AS total_leave_records
        FROM school.class_master c
        WHERE c.org_id = p_org_id
          AND (v_class_id IS NULL OR c.class_id = v_class_id)
          AND c.is_deleted = FALSE
    )
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'class_id', cs.class_id,
                'class_name', cs.class_name,
                'total_students', cs.total_students,
                'working_days', cs.working_days,
                'total_absent_records', cs.total_absent_records,
                'total_leave_records', 0,
                'total_student_days', (cs.total_students * cs.working_days),
                'present_student_days', GREATEST(0, (cs.total_students * cs.working_days) - cs.total_absent_records),
                'attendance_percentage', CASE 
                    WHEN (cs.total_students * cs.working_days) > 0 
                    THEN ROUND(((GREATEST(0, (cs.total_students * cs.working_days) - cs.total_absent_records))::NUMERIC / (cs.total_students * cs.working_days)) * 100, 1)
                    ELSE 0
                END
            )
            ORDER BY cs.class_name ASC
        ),
        '[]'::jsonb
    ) INTO v_class_report
    FROM class_stats cs;

    RETURN jsonb_build_object(
        'success', TRUE,
        'report', v_class_report
    );

    -- =========================================================================
    -- 5. ACTION: GET_STUDENT_REPORT (Student-level attendance breakdown)
    -- =========================================================================
    ELSIF v_action = 'GET_STUDENT_REPORT' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'student_id', s.student_id,
                'admission_no', a.application_no,
                'registration_no', s.registration_no,
                'student_code', s.student_code,
                'roll_number', COALESCE(e.roll_number, s.roll_no, ''),
                'student_name', CONCAT_WS(' ', a.student_first_name, NULLIF(a.student_middle_name, ''), a.student_last_name),
                'class_id', s.class_id,
                'class_name', COALESCE(c.class_name, 'Class ' || s.class_id),
                'section_id', s.section_id,
                'section_name', COALESCE(sec.section_name, 'A'),
                'total_working_days', (
                    SELECT COUNT(DISTINCT ah.attendance_date) 
                    FROM school.attendance_header ah 
                    WHERE ah.org_id = p_org_id 
                      AND (v_class_id IS NULL OR ah.class_id = v_class_id)
                      AND (v_section_id IS NULL OR v_section_id = 0 OR ah.section_id = v_section_id)
                      AND (v_student_id IS NOT NULL OR v_academic_id IS NULL OR ah.academic_id = v_academic_id OR ah.academic_id IS NULL)
                      AND (v_start_date IS NULL OR ah.attendance_date >= v_start_date)
                      AND (v_end_date IS NULL OR ah.attendance_date <= v_end_date)
                      AND ah.is_deleted = FALSE
                ),
                'absent_days', (
                    SELECT COUNT(*) 
                    FROM school.attendance_details ad
                    JOIN school.attendance_header ah ON ah.id = ad.attendance_header_id
                    WHERE ad.org_id = p_org_id 
                      AND ad.student_id = s.student_id 
                      AND (ad.status_id = 2 OR ad.morning_status = 'ABSENT' OR ad.afternoon_status = 'ABSENT')
                      AND (v_student_id IS NOT NULL OR v_academic_id IS NULL OR ah.academic_id = v_academic_id OR ah.academic_id IS NULL)
                      AND (v_start_date IS NULL OR ah.attendance_date >= v_start_date)
                      AND (v_end_date IS NULL OR ah.attendance_date <= v_end_date)
                      AND ad.is_deleted = FALSE
                      AND ah.is_deleted = FALSE
                ),
                'leave_days', 0,
                'morning_absent_days', (
                    SELECT COUNT(*) 
                    FROM school.attendance_details ad
                    JOIN school.attendance_header ah ON ah.id = ad.attendance_header_id
                    WHERE ad.org_id = p_org_id 
                      AND ad.student_id = s.student_id 
                      AND (ad.morning_status = 'ABSENT' OR (ad.morning_status IS NULL AND ad.status_id = 2))
                      AND (v_student_id IS NOT NULL OR v_academic_id IS NULL OR ah.academic_id = v_academic_id OR ah.academic_id IS NULL)
                      AND (v_start_date IS NULL OR ah.attendance_date >= v_start_date)
                      AND (v_end_date IS NULL OR ah.attendance_date <= v_end_date)
                      AND ad.is_deleted = FALSE
                      AND ah.is_deleted = FALSE
                ),
                'morning_leave_days', 0,
                'afternoon_absent_days', (
                    SELECT COUNT(*) 
                    FROM school.attendance_details ad
                    JOIN school.attendance_header ah ON ah.id = ad.attendance_header_id
                    WHERE ad.org_id = p_org_id 
                      AND ad.student_id = s.student_id 
                      AND (ad.afternoon_status = 'ABSENT' OR (ad.afternoon_status IS NULL AND ad.status_id = 2))
                      AND (v_student_id IS NOT NULL OR v_academic_id IS NULL OR ah.academic_id = v_academic_id OR ah.academic_id IS NULL)
                      AND (v_start_date IS NULL OR ah.attendance_date >= v_start_date)
                      AND (v_end_date IS NULL OR ah.attendance_date <= v_end_date)
                      AND ad.is_deleted = FALSE
                      AND ah.is_deleted = FALSE
                ),
                'afternoon_leave_days', 0,
                'absent_records', COALESCE((
                    SELECT jsonb_agg(
                        jsonb_build_object(
                            'attendance_date', TO_CHAR(ah.attendance_date, 'YYYY-MM-DD'),
                            'morning_status', COALESCE(ad.morning_status, 'ABSENT'),
                            'afternoon_status', COALESCE(ad.afternoon_status, 'ABSENT'),
                            'status', 'ABSENT',
                            'remarks', COALESCE(ad.remarks, ad.morning_remarks, ad.afternoon_remarks, 'Absent')
                        ) ORDER BY ah.attendance_date DESC
                    )
                    FROM school.attendance_details ad
                    JOIN school.attendance_header ah ON ah.id = ad.attendance_header_id
                    WHERE ad.org_id = p_org_id 
                      AND ad.student_id = s.student_id 
                      AND (ad.status_id = 2 OR ad.morning_status = 'ABSENT' OR ad.afternoon_status = 'ABSENT')
                      AND (v_student_id IS NOT NULL OR v_academic_id IS NULL OR ah.academic_id = v_academic_id OR ah.academic_id IS NULL)
                      AND (v_start_date IS NULL OR ah.attendance_date >= v_start_date)
                      AND (v_end_date IS NULL OR ah.attendance_date <= v_end_date)
                      AND ad.is_deleted = FALSE
                      AND ah.is_deleted = FALSE
                ), '[]'::jsonb)
            ) ORDER BY COALESCE(e.roll_number, s.roll_no, ''), a.student_first_name ASC
        ), '[]'::jsonb) INTO v_student_report
        FROM school.student_master s
        JOIN school.admission_application a ON a.id = s.admission_id AND a.org_id = s.org_id
        LEFT JOIN school.student_enrollment e ON e.student_id = s.student_id AND e.org_id = s.org_id AND e.is_deleted = FALSE 
            AND (v_academic_id IS NULL OR e.academic_year_id = v_academic_id)
        LEFT JOIN school.academic_set aset ON aset.academic_set_id = e.academic_set_id AND aset.org_id = e.org_id AND aset.is_deleted = FALSE
        LEFT JOIN school.class_master c ON (c.class_id::VARCHAR = s.class_id OR c.class_name = s.class_id OR (aset.class_id IS NOT NULL AND c.class_id = aset.class_id)) AND c.org_id = s.org_id
        LEFT JOIN school.class_section sec ON (sec.class_section_id::VARCHAR = s.section_id OR sec.section_name = s.section_id) AND sec.org_id = s.org_id
        WHERE s.org_id = p_org_id
          AND s.is_deleted = FALSE
          AND (s.is_active = TRUE OR s.student_status ILIKE 'Active')
          AND (
              (v_class_id IS NOT NULL AND (s.class_id = v_class_id::VARCHAR OR c.class_id = v_class_id OR aset.class_id = v_class_id)) OR
              (v_class_name IS NOT NULL AND (s.class_id ILIKE v_class_name OR s.class_id ILIKE ('%' || v_class_name || '%') OR c.class_name ILIKE v_class_name)) OR
              v_class_id IS NULL
          )
          AND (
              v_section_id IS NULL OR v_section_id = 0 OR
              s.section_id = v_section_id::VARCHAR OR
              sec.class_section_id = v_section_id OR
              (v_section_name IS NOT NULL AND (
                  s.section_id ILIKE v_section_name OR 
                  s.section_id ILIKE ('%' || v_section_name || '%') OR 
                  s.section_id = REPLACE(v_section_name, 'Section ', '') OR
                  aset.section ILIKE v_section_name
              ))
          )
          AND (v_student_id IS NULL OR s.student_id = v_student_id);

        RETURN jsonb_build_object('success', TRUE, 'students', v_student_report);

    -- =========================================================================
    -- 6. ACTION: GET_SUMMARY (Aggregated Attendance Summary)
    -- =========================================================================
    ELSIF v_action = 'GET_SUMMARY' THEN
        SELECT jsonb_build_object(
            'total_students', (SELECT COUNT(*) FROM school.student_master WHERE org_id = p_org_id AND is_deleted = FALSE),
            'total_classes', (SELECT COUNT(*) FROM school.class_master WHERE org_id = p_org_id AND is_deleted = FALSE),
            'working_days', (SELECT COUNT(DISTINCT attendance_date) FROM school.attendance_header WHERE org_id = p_org_id AND is_deleted = FALSE),
            'total_absent_count', COALESCE((SELECT SUM(absent_count) FROM school.attendance_header WHERE org_id = p_org_id AND is_deleted = FALSE), 0),
            'total_leave_count', 0
        ) INTO v_summary;

        RETURN jsonb_build_object('success', TRUE, 'summary', v_summary);

    -- =========================================================================
    -- 7. ACTION: GET_DASHBOARD_METRICS (Summary metrics for Attendance Dashboard)
    -- =========================================================================
    ELSIF v_action = 'GET_DASHBOARD_METRICS' THEN
        v_attendance_date := COALESCE(v_attendance_date, CURRENT_DATE);

        SELECT jsonb_build_object(
            'today_date', v_attendance_date,
            'total_students', (
                SELECT COUNT(*) FROM school.student_master 
                WHERE org_id = p_org_id AND is_deleted = FALSE
            ),
            'attendance_taken_classes', (
                SELECT COUNT(*) FROM school.attendance_header 
                WHERE org_id = p_org_id AND attendance_date = v_attendance_date AND is_deleted = FALSE
            ),
            'total_classes', (
                SELECT COUNT(*) FROM school.class_master 
                WHERE org_id = p_org_id AND is_deleted = FALSE
            ),
            'today_absent_count', COALESCE((
                SELECT SUM(absent_count) FROM school.attendance_header 
                WHERE org_id = p_org_id AND attendance_date = v_attendance_date AND is_deleted = FALSE
            ), 0),
            'today_leave_count', 0,
            'today_total_recorded_students', COALESCE((
                SELECT SUM(total_students) FROM school.attendance_header 
                WHERE org_id = p_org_id AND attendance_date = v_attendance_date AND is_deleted = FALSE
            ), 0),
            'upcoming_holidays', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'holiday_name', hm.holiday_name,
                        'holiday_type', hm.holiday_type,
                        'holiday_date', hm.holiday_date
                    ) ORDER BY hm.holiday_date ASC
                )
                FROM school.holiday_master hm
                WHERE hm.org_id = p_org_id 
                  AND hm.holiday_date >= CURRENT_DATE
                  AND hm.is_deleted = FALSE
                LIMIT 5
            ), '[]'::jsonb)
        ) INTO v_dashboard;

        RETURN jsonb_build_object('success', TRUE, 'dashboard', v_dashboard);

    ELSE
        RETURN jsonb_build_object('success', FALSE, 'message', 'Invalid action: ' || v_action);
    END IF;
END;
$_$;


--
-- Name: fn_get_class(bigint, bigint, character varying, character varying, integer, integer, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_class(p_org_id bigint, p_class_id bigint DEFAULT NULL::bigint, p_search character varying DEFAULT NULL::character varying, p_status character varying DEFAULT NULL::character varying, p_page integer DEFAULT 1, p_limit integer DEFAULT 10, p_sort_by character varying DEFAULT 'created_at'::character varying, p_sort_order character varying DEFAULT 'DESC'::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_offset INT;
    v_total_records INT := 0;
    v_total_pages INT := 0;
    v_data JSONB;
    v_single_record JSONB;
BEGIN
    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -- Standardize pagination defaults
    IF p_page IS NULL OR p_page < 1 THEN p_page := 1; END IF;
    IF p_limit IS NULL OR p_limit < 1 THEN p_limit := 10; END IF;
    IF p_limit > 100 THEN p_limit := 100; END IF;
    v_offset := (p_page - 1) * p_limit;

    p_search := TRIM(p_search);
    IF p_search = '' THEN p_search := NULL; END IF;
    p_status := TRIM(p_status);
    IF p_status = '' THEN p_status := NULL; END IF;

    -- =========================================================================
    -- CASE A: SINGLE CLASS LOOKUP (WITH NESTED SECTIONS)
    -- =========================================================================
    IF p_class_id IS NOT NULL AND p_class_id > 0 THEN
        SELECT 
            to_jsonb(c) || jsonb_build_object(
                'sections', COALESCE(
                    (
                        SELECT jsonb_agg(
                            to_jsonb(s)
                            ORDER BY s.class_section_id ASC
                        )
                        FROM school.class_section s
                        WHERE s.class_id = c.class_id
                          AND s.org_id = c.org_id
                          AND s.is_deleted = FALSE
                    ),
                    '[]'::jsonb
                ),
                'section_count', (
                    SELECT COUNT(*)::INT
                    FROM school.class_section s
                    WHERE s.class_id = c.class_id
                      AND s.org_id = c.org_id
                      AND s.is_deleted = FALSE
                )
            )
        INTO v_single_record
        FROM school.class_master c
        WHERE c.class_id = p_class_id
          AND c.org_id = p_org_id
          AND c.is_deleted = FALSE;

        IF v_single_record IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_CLASS_NOT_FOUND',
                'message', 'Class #' || p_class_id || ' was not found for this organization.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'message', 'Class details retrieved successfully.',
            'data', v_single_record
        );
    END IF;

    -- =========================================================================
    -- CASE B: PAGINATED DIRECTORY LIST
    -- =========================================================================
    SELECT COUNT(*)
    INTO v_total_records
    FROM school.class_master c
    WHERE c.org_id = p_org_id
      AND c.is_deleted = FALSE
      AND (
          p_search IS NULL OR
          c.class_name ILIKE '%' || p_search || '%' OR
          c.class_code ILIKE '%' || p_search || '%' OR
          c.description ILIKE '%' || p_search || '%'
      )
      AND (
          p_status IS NULL OR
          LOWER(TRIM(c.status)) = LOWER(TRIM(p_status))
      );

    v_total_pages := CEIL(v_total_records::NUMERIC / p_limit::NUMERIC)::INT;
    IF v_total_pages = 0 THEN v_total_pages := 1; END IF;

    SELECT COALESCE(
        jsonb_agg(
            to_jsonb(t)
        ),
        '[]'::jsonb
    )
    INTO v_data
    FROM (
        SELECT 
            c.*,
            (
                SELECT COUNT(*)::INT
                FROM school.class_section s
                WHERE s.class_id = c.class_id
                  AND s.org_id = c.org_id
                  AND s.is_deleted = FALSE
            ) AS section_count,
            (
                SELECT COALESCE(
                    jsonb_agg(
                        jsonb_build_object(
                            'class_section_id', s.class_section_id,
                            'section_name', s.section_name,
                            'section_code', s.section_code,
                            'status', s.status
                        )
                        ORDER BY s.class_section_id ASC
                    ),
                    '[]'::jsonb
                )
                FROM school.class_section s
                WHERE s.class_id = c.class_id
                  AND s.org_id = c.org_id
                  AND s.is_deleted = FALSE
            ) AS sections
        FROM school.class_master c
        WHERE c.org_id = p_org_id
          AND c.is_deleted = FALSE
          AND (
              p_search IS NULL OR
              c.class_name ILIKE '%' || p_search || '%' OR
              c.class_code ILIKE '%' || p_search || '%' OR
              c.description ILIKE '%' || p_search || '%'
          )
          AND (
              p_status IS NULL OR
              LOWER(TRIM(c.status)) = LOWER(TRIM(p_status))
          )
        ORDER BY
            CASE WHEN LOWER(p_sort_by) = 'class_name' AND LOWER(p_sort_order) = 'asc' THEN c.class_name END ASC,
            CASE WHEN LOWER(p_sort_by) = 'class_name' AND LOWER(p_sort_order) = 'desc' THEN c.class_name END DESC,
            CASE WHEN LOWER(p_sort_by) = 'class_code' AND LOWER(p_sort_order) = 'asc' THEN c.class_code END ASC,
            CASE WHEN LOWER(p_sort_by) = 'class_code' AND LOWER(p_sort_order) = 'desc' THEN c.class_code END DESC,
            CASE WHEN LOWER(p_sort_by) = 'status' AND LOWER(p_sort_order) = 'asc' THEN c.status END ASC,
            CASE WHEN LOWER(p_sort_by) = 'status' AND LOWER(p_sort_order) = 'desc' THEN c.status END DESC,
            CASE WHEN LOWER(p_sort_by) = 'created_at' AND LOWER(p_sort_order) = 'asc' THEN c.created_at END ASC,
            c.created_at DESC
        LIMIT p_limit OFFSET v_offset
    ) t;

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Classes retrieved successfully.',
        'data', v_data,
        'pagination', jsonb_build_object(
            'total_records', v_total_records,
            'page', p_page,
            'limit', p_limit,
            'total_pages', v_total_pages
        )
    );

EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DB_CLASS_FETCH',
            'message', 'Database error retrieving classes: ' || SQLERRM
        );
END;
$$;


--
-- Name: fn_get_dashboard_events(bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_dashboard_events(p_org_id bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    v_res JSONB;
BEGIN
    CALL school.sp_get_dashboard_events(p_org_id, v_res);
    RETURN v_res;
END;
$$;


--
-- Name: fn_get_documents(bigint, character varying, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_documents(p_org_id bigint, p_module character varying, p_entity_id bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_docs JSONB := '[]'::jsonb;
BEGIN
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'org_id is mandatory.'
        );
    END IF;

    IF UPPER(TRIM(p_module)) = 'ADMISSION' THEN
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', d.id,
                    'org_id', d.org_id,
                    'entity_id', d.admission_id,
                    'document_name', d.document_name,
                    'document_type', d.document_type,
                    's3_key', d.s3_key,
                    'verified', d.verified,
                    'verified_by', d.verified_by,
                    'verified_at', d.verified_at,
                    'created_at', d.created_at
                ) ORDER BY d.created_at DESC
            ),
            '[]'::jsonb
        )
        INTO v_docs
        FROM school.admission_document d
        WHERE d.admission_id = p_entity_id
          AND d.org_id = p_org_id;

    ELSIF UPPER(TRIM(p_module)) = 'TEACHER' THEN
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', t.id,
                    'org_id', t.org_id,
                    'entity_id', t.teacher_id,
                    'document_name', t.document_name,
                    'document_type', t.document_type,
                    's3_key', t.s3_key,
                    'file_size_bytes', t.file_size_bytes,
                    'mime_type', t.mime_type,
                    'verified', t.verified,
                    'verified_by', t.verified_by,
                    'verified_at', t.verified_at,
                    'created_at', t.created_at
                ) ORDER BY t.created_at DESC
            ),
            '[]'::jsonb
        )
        INTO v_docs
        FROM school.teacher_document t
        WHERE t.teacher_id = p_entity_id
          AND t.org_id = p_org_id
          AND t.is_deleted = FALSE;
    ELSE
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_MODULE',
            'message', 'Invalid module specified. Supported: ADMISSION, TEACHER.'
        );
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'data', v_docs
    );
END;
$$;


--
-- Name: fn_get_eligible_admissions(bigint, character varying, character varying, character varying, integer, integer); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_eligible_admissions(p_org_id bigint, p_academic_year character varying, p_search character varying DEFAULT NULL::character varying, p_class character varying DEFAULT NULL::character varying, p_page integer DEFAULT 1, p_limit integer DEFAULT 50) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_offset INT;
    v_total_records INT := 0;
    v_total_pages INT := 0;
    v_data JSONB;
BEGIN

    -------------------------------------------------------------------------
    -- Validate Org Id
    -------------------------------------------------------------------------
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- Validate Academic Year
    -------------------------------------------------------------------------
    p_academic_year := TRIM(COALESCE(p_academic_year, ''));

    IF p_academic_year = '' THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_ACADEMIC_YEAR_REQUIRED',
            'message', 'Academic Year is required to fetch eligible admissions for import.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- Pagination
    -------------------------------------------------------------------------
    p_page := GREATEST(COALESCE(p_page, 1), 1);
    p_limit := GREATEST(COALESCE(p_limit, 50), 1);

    IF p_limit > 200 THEN
        p_limit := 200;
    END IF;

    v_offset := (p_page - 1) * p_limit;

    -------------------------------------------------------------------------
    -- Search Filters
    -------------------------------------------------------------------------
    p_search := NULLIF(TRIM(COALESCE(p_search, '')), '');
    p_class := NULLIF(TRIM(COALESCE(p_class, '')), '');

    -------------------------------------------------------------------------
    -- Total Count
    -------------------------------------------------------------------------
    SELECT COUNT(*)
    INTO v_total_records
    FROM school.admission_application a
    WHERE a.org_id = p_org_id
      AND a.is_deleted = FALSE
      AND a.is_active = TRUE
      AND UPPER(TRIM(a.admission_status)) = 'APPROVED'
      AND a.academic_year = p_academic_year
      AND NOT EXISTS (
            SELECT 1
            FROM school.student_master s
            WHERE s.org_id = p_org_id
              AND s.admission_id = a.id
              AND s.is_deleted = FALSE
      )
      AND (
            p_search IS NULL
            OR a.application_no ILIKE '%' || p_search || '%'
            OR a.student_first_name ILIKE '%' || p_search || '%'
            OR a.student_last_name ILIKE '%' || p_search || '%'
            OR CONCAT_WS(
                    ' ',
                    a.student_first_name,
                    a.student_middle_name,
                    a.student_last_name
               ) ILIKE '%' || p_search || '%'
            OR a.father_name ILIKE '%' || p_search || '%'
            OR a.father_mobile ILIKE '%' || p_search || '%'
      )
      AND (
            p_class IS NULL
            OR a.admission_class = p_class
      );

    -------------------------------------------------------------------------
    -- Total Pages
    -------------------------------------------------------------------------
    v_total_pages :=
        CASE
            WHEN v_total_records = 0 THEN 1
            ELSE CEIL(v_total_records::NUMERIC / p_limit::NUMERIC)::INT
        END;

    -------------------------------------------------------------------------
    -- Eligible Records
    -------------------------------------------------------------------------
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', a.id,
                'org_id', a.org_id,
                'application_no', a.application_no,
                'academic_year', a.academic_year,
                'application_date', a.application_date,
                'admission_date', a.application_date,
                'admission_type', a.admission_type,
                'admission_class', a.admission_class,
                'section', a.section,
                'admission_status', a.admission_status,

                'student_first_name', a.student_first_name,
                'student_middle_name', a.student_middle_name,
                'student_last_name', a.student_last_name,

                'student_full_name',
                CONCAT_WS(
                    ' ',
                    a.student_first_name,
                    NULLIF(a.student_middle_name, ''),
                    a.student_last_name
                ),

                'gender', a.gender,
                'dob', a.dob,
                'blood_group', a.blood_group,
                'student_photo', a.student_photo,

                'father_name', a.father_name,
                'father_mobile', a.father_mobile,

                'mother_name', a.mother_name,
                'mother_mobile', a.mother_mobile,

                'city', a.city,
                'district', a.district,
                'state', a.state,
                'country', a.country,
                'pincode', a.pincode,

                'created_at', a.created_at,
                'updated_at', a.updated_at
            )
            ORDER BY a.id ASC
        ),
        '[]'::JSONB
    )
    INTO v_data
    FROM (
        SELECT a.*
        FROM school.admission_application a
        WHERE a.org_id = p_org_id
          AND a.is_deleted = FALSE
          AND a.is_active = TRUE
          AND UPPER(TRIM(a.admission_status)) = 'APPROVED'
          AND a.academic_year = p_academic_year
          AND NOT EXISTS (
                SELECT 1
                FROM school.student_master s
                WHERE s.org_id = p_org_id
                  AND s.admission_id = a.id
                  AND s.is_deleted = FALSE
          )
          AND (
                p_search IS NULL
                OR a.application_no ILIKE '%' || p_search || '%'
                OR a.student_first_name ILIKE '%' || p_search || '%'
                OR a.student_last_name ILIKE '%' || p_search || '%'
                OR CONCAT_WS(
                        ' ',
                        a.student_first_name,
                        a.student_middle_name,
                        a.student_last_name
                   ) ILIKE '%' || p_search || '%'
                OR a.father_name ILIKE '%' || p_search || '%'
                OR a.father_mobile ILIKE '%' || p_search || '%'
          )
          AND (
                p_class IS NULL
                OR a.admission_class = p_class
          )
        ORDER BY a.id ASC
        LIMIT p_limit
        OFFSET v_offset
    ) a;

    -------------------------------------------------------------------------
    -- Response
    -------------------------------------------------------------------------
    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Eligible approved admissions retrieved successfully.',
        'academic_year', p_academic_year,
        'data', v_data,
        'pagination', jsonb_build_object(
            'total_records', v_total_records,
            'page', p_page,
            'limit', p_limit,
            'total_pages', v_total_pages
        )
    );

EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DB_ELIGIBLE_FETCH',
            'message', 'Database error fetching eligible admissions: ' || SQLERRM
        );
END;
$$;


--
-- Name: FUNCTION fn_get_eligible_admissions(p_org_id bigint, p_academic_year character varying, p_search character varying, p_class character varying, p_page integer, p_limit integer); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_eligible_admissions(p_org_id bigint, p_academic_year character varying, p_search character varying, p_class character varying, p_page integer, p_limit integer) IS 'Retrieves approved admission applications filtered by academic year and tenant that have not yet been imported into Student Master.';


--
-- Name: fn_get_event(bigint, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_event(p_org_id bigint, p_event_id bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    v_res JSONB;
BEGIN
    SELECT to_jsonb(e) || jsonb_build_object(
        'contents', COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'event_content_id', c.event_content_id,
                        'org_id', c.org_id,
                        'event_id', c.event_id,
                        'content_type', c.content_type,
                        'content_url', c.content_url,
                        'file_name', c.file_name,
                        'display_order', c.display_order,
                        'created_at', c.created_at
                    ) ORDER BY c.display_order ASC, c.event_content_id ASC
                )
                FROM school.event_content c
                WHERE c.event_id = e.event_id AND c.org_id = e.org_id AND c.is_deleted = FALSE
            ), '[]'::jsonb
        )
    )
    INTO v_res
    FROM school.event_master e
    WHERE e.event_id = p_event_id AND e.org_id = p_org_id AND e.is_deleted = FALSE;

    IF v_res IS NULL THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_RECORD_NOT_FOUND',
            'message', 'Event record not found.'
        );
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'data', v_res
    );
END;
$$;


--
-- Name: fn_get_mobile_user_list(bigint, character varying, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_mobile_user_list(p_org_id bigint, p_user_type character varying DEFAULT NULL::character varying, p_status character varying DEFAULT NULL::character varying, p_search character varying DEFAULT NULL::character varying) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_results       JSONB;
BEGIN
    SELECT jsonb_agg(row_to_json(r))
    INTO v_results
    FROM (
        SELECT
            c.id,
            c.org_id,
            c.user_type,
            c.teacher_id,
            CASE
                WHEN c.user_type = 'TEACHER' THEN COALESCE(td.full_name, TRIM(CONCAT(td.first_name, ' ', td.last_name)), '')
                ELSE NULL
            END AS full_name,
            c.parent_name,
            c.email,
            c.phone_number,
            COALESCE(c.mapped_student_ids, '[]'::jsonb) AS mapped_student_ids,
            CASE
                WHEN c.mapped_student_ids IS NOT NULL AND jsonb_typeof(c.mapped_student_ids) = 'array'
                THEN jsonb_array_length(c.mapped_student_ids)
                ELSE 0
            END AS mapped_student_count,
            c.status,
            c.created_at,
            c.updated_at,
            c.created_by
        FROM school.mobile_user_credentials c
        LEFT JOIN school.teacher_details td
            ON td.teacher_id = c.teacher_id AND td.org_id = c.org_id
        WHERE c.org_id = p_org_id
          AND (p_user_type IS NULL OR p_user_type = '' OR c.user_type = UPPER(p_user_type))
          AND (p_status IS NULL OR p_status = '' OR c.status = UPPER(p_status))
          AND (
              p_search IS NULL OR p_search = '' OR
              LOWER(c.email) LIKE '%' || LOWER(TRIM(p_search)) || '%' OR
              c.phone_number LIKE '%' || TRIM(p_search) || '%' OR
              (c.user_type = 'TEACHER' AND LOWER(COALESCE(td.full_name, '')) LIKE '%' || LOWER(TRIM(p_search)) || '%') OR
              (c.user_type = 'PARENT' AND LOWER(COALESCE(c.parent_name, '')) LIKE '%' || LOWER(TRIM(p_search)) || '%')
          )
        ORDER BY c.created_at DESC
    ) r;

    RETURN COALESCE(v_results, '[]'::jsonb);
END;
$$;


--
-- Name: fn_get_parent_details(bigint, bigint, character varying, character varying, character varying, character varying, integer, integer, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_parent_details(p_org_id bigint, p_student_id bigint DEFAULT NULL::bigint, p_search character varying DEFAULT NULL::character varying, p_academic_year character varying DEFAULT NULL::character varying, p_class_id character varying DEFAULT NULL::character varying, p_student_status character varying DEFAULT NULL::character varying, p_page integer DEFAULT 1, p_limit integer DEFAULT 10, p_sort_by character varying DEFAULT 'created_at'::character varying, p_sort_order character varying DEFAULT 'DESC'::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_offset INT;
    v_total_records INT := 0;
    v_total_pages INT := 0;
    v_single_parent JSONB;
    v_parent_list JSONB;
BEGIN
    -- 1. Multi-Tenant Validation Guard
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization ID (org_id) is mandatory and must be a positive integer.'
        );
    END IF;

    -- =========================================================================
    -- CASE 1: FETCH SINGLE PARENT & GUARDIAN RECORD BY STUDENT_ID
    -- =========================================================================
    IF p_student_id IS NOT NULL AND p_student_id > 0 THEN
        SELECT jsonb_build_object(
            -- Student Master Information
            'student_id', s.student_id,
            'org_id', s.org_id,
            'admission_id', s.admission_id,
            'student_code', s.student_code,
            'registration_no', s.registration_no,
            'roll_no', s.roll_no,
            'academic_year', s.academic_year,
            'class_id', s.class_id,
            'section_id', s.section_id,
            'student_status', s.student_status,
            'is_active', s.is_active,
            'created_at', s.created_at,

            -- Student Personal
            'application_no', a.application_no,
            'student_first_name', a.student_first_name,
            'student_middle_name', a.student_middle_name,
            'student_last_name', a.student_last_name,
            'student_name', CONCAT_WS(' ', a.student_first_name, NULLIF(a.student_middle_name, ''), a.student_last_name),
            'gender', a.gender,
            'dob', a.dob,
            'student_photo', a.student_photo,

            -- Father Details
            'father_name', a.father_name,
            'father_mobile', a.father_mobile,
            'father_email', a.father_email,
            'father_occupation', a.father_occupation,

            -- Mother Details
            'mother_name', a.mother_name,
            'mother_mobile', a.mother_mobile,
            'mother_email', a.mother_email,
            'mother_occupation', a.mother_occupation,

            -- Guardian Details
            'guardian_name', a.guardian_name,
            'guardian_mobile', a.guardian_mobile,
            'relationship', a.relationship,

            -- Residential Address
            'address_line1', a.address_line1,
            'address_line2', a.address_line2,
            'city', a.city,
            'district', a.district,
            'state', a.state,
            'country', a.country,
            'pincode', a.pincode
        )
        INTO v_single_parent
        FROM school.student_master s
        JOIN school.admission_application a
          ON s.admission_id = a.id
         AND s.org_id = a.org_id
        WHERE s.student_id = p_student_id
          AND s.org_id = p_org_id
          AND s.is_deleted = FALSE;

        IF v_single_parent IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_NOT_FOUND',
                'message', 'Parent details for student #' || p_student_id || ' were not found.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'message', 'Parent details retrieved successfully.',
            'data', v_single_parent
        );
    END IF;

    -- =========================================================================
    -- CASE 2: FETCH PAGINATED PARENTS DIRECTORY WITH SEARCH & FILTERS
    -- =========================================================================
    p_page := GREATEST(COALESCE(p_page, 1), 1);
    p_limit := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 100);
    v_offset := (p_page - 1) * p_limit;

    p_sort_by := LOWER(TRIM(COALESCE(p_sort_by, 'created_at')));
    p_sort_order := UPPER(TRIM(COALESCE(p_sort_order, 'DESC')));
    IF p_sort_order NOT IN ('ASC', 'DESC') THEN
        p_sort_order := 'DESC';
    END IF;

    -- Clean search string
    p_search := TRIM(p_search);
    IF p_search = '' THEN p_search := NULL; END IF;

    -- Total Record Count
    SELECT COUNT(*)
    INTO v_total_records
    FROM school.student_master s
    JOIN school.admission_application a
      ON s.admission_id = a.id
     AND s.org_id = a.org_id
    WHERE s.org_id = p_org_id
      AND s.is_deleted = FALSE
      AND (p_academic_year IS NULL OR p_academic_year = '' OR s.academic_year = p_academic_year)
      AND (p_class_id IS NULL OR p_class_id = '' OR s.class_id = p_class_id)
      AND (p_student_status IS NULL OR p_student_status = '' OR s.student_status ILIKE p_student_status)
      AND (
          p_search IS NULL OR
          s.student_code ILIKE '%' || p_search || '%' OR
          s.registration_no ILIKE '%' || p_search || '%' OR
          a.application_no ILIKE '%' || p_search || '%' OR
          a.student_first_name ILIKE '%' || p_search || '%' OR
          a.student_last_name ILIKE '%' || p_search || '%' OR
          CONCAT_WS(' ', a.student_first_name, a.student_last_name) ILIKE '%' || p_search || '%' OR
          a.father_name ILIKE '%' || p_search || '%' OR
          a.father_mobile ILIKE '%' || p_search || '%' OR
          a.father_email ILIKE '%' || p_search || '%' OR
          a.mother_name ILIKE '%' || p_search || '%' OR
          a.mother_mobile ILIKE '%' || p_search || '%' OR
          a.mother_email ILIKE '%' || p_search || '%' OR
          a.guardian_name ILIKE '%' || p_search || '%' OR
          a.guardian_mobile ILIKE '%' || p_search || '%'
      );

    v_total_pages := CEIL(v_total_records::NUMERIC / p_limit::NUMERIC)::INT;

    -- Paginated Parent List Query
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'student_id', s.student_id,
                'student_code', s.student_code,
                'student_name', CONCAT_WS(' ', a.student_first_name, NULLIF(a.student_middle_name, ''), a.student_last_name),
                'student_first_name', a.student_first_name,
                'student_last_name', a.student_last_name,
                'admission_id', s.admission_id,
                'application_no', a.application_no,
                'academic_year', s.academic_year,
                'class_id', s.class_id,
                'section_id', s.section_id,
                'student_status', s.student_status,
                'is_active', s.is_active,

                -- Parent & Guardian Fields
                'father_name', a.father_name,
                'father_mobile', a.father_mobile,
                'father_email', a.father_email,
                'father_occupation', a.father_occupation,
                'mother_name', a.mother_name,
                'mother_mobile', a.mother_mobile,
                'mother_email', a.mother_email,
                'mother_occupation', a.mother_occupation,
                'guardian_name', a.guardian_name,
                'guardian_mobile', a.guardian_mobile,
                'relationship', a.relationship,

                'city', a.city,
                'state', a.state,
                'created_at', s.created_at
            )
            ORDER BY
                CASE WHEN p_sort_by = 'student_name' AND p_sort_order = 'ASC' THEN a.student_first_name END ASC,
                CASE WHEN p_sort_by = 'student_name' AND p_sort_order = 'DESC' THEN a.student_first_name END DESC,
                CASE WHEN p_sort_by = 'father_name' AND p_sort_order = 'ASC' THEN a.father_name END ASC,
                CASE WHEN p_sort_by = 'father_name' AND p_sort_order = 'DESC' THEN a.father_name END DESC,
                CASE WHEN p_sort_by = 'mother_name' AND p_sort_order = 'ASC' THEN a.mother_name END ASC,
                CASE WHEN p_sort_by = 'mother_name' AND p_sort_order = 'DESC' THEN a.mother_name END DESC,
                CASE WHEN p_sort_by = 'student_code' AND p_sort_order = 'ASC' THEN s.student_code END ASC,
                CASE WHEN p_sort_by = 'student_code' AND p_sort_order = 'DESC' THEN s.student_code END DESC,
                CASE WHEN (p_sort_by = 'created_at' OR p_sort_by IS NULL) AND p_sort_order = 'ASC' THEN s.created_at END ASC,
                CASE WHEN (p_sort_by = 'created_at' OR p_sort_by IS NULL) AND p_sort_order = 'DESC' THEN s.created_at END DESC
        ),
        '[]'::jsonb
    )
    INTO v_parent_list
    FROM (
        SELECT s.*, a.student_first_name, a.student_middle_name, a.student_last_name, a.application_no, 
               a.father_name, a.father_mobile, a.father_email, a.father_occupation,
               a.mother_name, a.mother_mobile, a.mother_email, a.mother_occupation,
               a.guardian_name, a.guardian_mobile, a.relationship, a.city, a.state
        FROM school.student_master s
        JOIN school.admission_application a
          ON s.admission_id = a.id
         AND s.org_id = a.org_id
        WHERE s.org_id = p_org_id
          AND s.is_deleted = FALSE
          AND (p_academic_year IS NULL OR p_academic_year = '' OR s.academic_year = p_academic_year)
          AND (p_class_id IS NULL OR p_class_id = '' OR s.class_id = p_class_id)
          AND (p_student_status IS NULL OR p_student_status = '' OR s.student_status ILIKE p_student_status)
          AND (
              p_search IS NULL OR
              s.student_code ILIKE '%' || p_search || '%' OR
              s.registration_no ILIKE '%' || p_search || '%' OR
              a.application_no ILIKE '%' || p_search || '%' OR
              a.student_first_name ILIKE '%' || p_search || '%' OR
              a.student_last_name ILIKE '%' || p_search || '%' OR
              CONCAT_WS(' ', a.student_first_name, a.student_last_name) ILIKE '%' || p_search || '%' OR
              a.father_name ILIKE '%' || p_search || '%' OR
              a.father_mobile ILIKE '%' || p_search || '%' OR
              a.father_email ILIKE '%' || p_search || '%' OR
              a.mother_name ILIKE '%' || p_search || '%' OR
              a.mother_mobile ILIKE '%' || p_search || '%' OR
              a.mother_email ILIKE '%' || p_search || '%' OR
              a.guardian_name ILIKE '%' || p_search || '%' OR
              a.guardian_mobile ILIKE '%' || p_search || '%'
          )
        ORDER BY s.created_at DESC
        LIMIT p_limit
        OFFSET v_offset
    ) s
    JOIN school.admission_application a
      ON s.admission_id = a.id
     AND s.org_id = a.org_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Parent records retrieved successfully.',
        'data', v_parent_list,
        'pagination', jsonb_build_object(
            'total_records', v_total_records,
            'page', p_page,
            'limit', p_limit,
            'total_pages', v_total_pages
        )
    );
END;
$$;


--
-- Name: FUNCTION fn_get_parent_details(p_org_id bigint, p_student_id bigint, p_search character varying, p_academic_year character varying, p_class_id character varying, p_student_status character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_parent_details(p_org_id bigint, p_student_id bigint, p_search character varying, p_academic_year character varying, p_class_id character varying, p_student_status character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying) IS 'Retrieves parent and guardian details dynamically by joining student_master with admission_application.';


--
-- Name: fn_get_section(bigint, bigint, bigint, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_section(p_org_id bigint, p_section_id bigint DEFAULT NULL::bigint, p_class_id bigint DEFAULT NULL::bigint, p_search character varying DEFAULT NULL::character varying, p_status character varying DEFAULT NULL::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_data JSONB;
    v_single_record JSONB;
BEGIN
    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -- CASE A: Single Section Lookup
    IF p_section_id IS NOT NULL AND p_section_id > 0 THEN
        SELECT to_jsonb(s) || jsonb_build_object(
            'class_name', (SELECT class_name FROM school.class_master WHERE class_id = s.class_id AND org_id = s.org_id)
        )
        INTO v_single_record
        FROM school.class_section s
        WHERE s.class_section_id = p_section_id
          AND s.org_id = p_org_id
          AND s.is_deleted = FALSE;

        IF v_single_record IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_SECTION_NOT_FOUND',
                'message', 'Section #' || p_section_id || ' was not found for this organization.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'message', 'Section details retrieved successfully.',
            'data', v_single_record
        );
    END IF;

    -- CASE B: List Sections by Class or All Sections
    p_search := TRIM(p_search);
    IF p_search = '' THEN p_search := NULL; END IF;
    p_status := TRIM(p_status);
    IF p_status = '' THEN p_status := NULL; END IF;

    SELECT COALESCE(
        jsonb_agg(
            to_jsonb(s) || jsonb_build_object(
                'class_name', c.class_name,
                'class_code', c.class_code
            )
            ORDER BY s.class_section_id ASC
        ),
        '[]'::jsonb
    )
    INTO v_data
    FROM school.class_section s
    JOIN school.class_master c ON c.class_id = s.class_id AND c.org_id = s.org_id
    WHERE s.org_id = p_org_id
      AND s.is_deleted = FALSE
      AND c.is_deleted = FALSE
      AND (p_class_id IS NULL OR s.class_id = p_class_id)
      AND (
          p_search IS NULL OR
          s.section_name ILIKE '%' || p_search || '%' OR
          s.section_code ILIKE '%' || p_search || '%' OR
          c.class_name ILIKE '%' || p_search || '%'
      )
      AND (
          p_status IS NULL OR
          LOWER(TRIM(s.status)) = LOWER(TRIM(p_status))
      );

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Sections retrieved successfully.',
        'data', v_data
    );

EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DB_SECTION_FETCH',
            'message', 'Database error retrieving sections: ' || SQLERRM
        );
END;
$$;


--
-- Name: fn_get_session(bigint, bigint, bigint, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_session(p_org_id bigint, p_session_id bigint DEFAULT NULL::bigint, p_class_id bigint DEFAULT NULL::bigint, p_search character varying DEFAULT NULL::character varying, p_status character varying DEFAULT NULL::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_data JSONB;
    v_single_record JSONB;
BEGIN
    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -- CASE A: Single Session Lookup
    IF p_session_id IS NOT NULL AND p_session_id > 0 THEN
        SELECT to_jsonb(s) || jsonb_build_object(
            'class_name', (SELECT class_name FROM school.class_master WHERE class_id = s.class_id AND org_id = s.org_id)
        )
        INTO v_single_record
        FROM school.class_session s
        WHERE s.class_session_id = p_session_id
          AND s.org_id = p_org_id
          AND s.is_deleted = FALSE;

        IF v_single_record IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_SESSION_NOT_FOUND',
                'message', 'Session #' || p_session_id || ' was not found for this organization.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'message', 'Session details retrieved successfully.',
            'data', v_single_record
        );
    END IF;

    -- CASE B: List Sessions by Class or All Sessions
    p_search := TRIM(p_search);
    IF p_search = '' THEN p_search := NULL; END IF;
    p_status := TRIM(p_status);
    IF p_status = '' THEN p_status := NULL; END IF;

    SELECT COALESCE(
        jsonb_agg(
            to_jsonb(s) || jsonb_build_object(
                'class_name', c.class_name,
                'class_code', c.class_code
            )
            ORDER BY s.class_session_id ASC
        ),
        '[]'::jsonb
    )
    INTO v_data
    FROM school.class_session s
    JOIN school.class_master c ON c.class_id = s.class_id AND c.org_id = s.org_id
    WHERE s.org_id = p_org_id
      AND s.is_deleted = FALSE
      AND c.is_deleted = FALSE
      AND (p_class_id IS NULL OR s.class_id = p_class_id)
      AND (
          p_search IS NULL OR
          s.session_name ILIKE '%' || p_search || '%' OR
          s.session_code ILIKE '%' || p_search || '%' OR
          c.class_name ILIKE '%' || p_search || '%'
      )
      AND (
          p_status IS NULL OR
          LOWER(TRIM(s.status)) = LOWER(TRIM(p_status))
      );

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Sessions retrieved successfully.',
        'data', v_data
    );

EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DB_SESSION_FETCH',
            'message', 'Database error retrieving sessions: ' || SQLERRM
        );
END;
$$;


--
-- Name: fn_get_student(bigint, bigint, character varying, character varying, character varying, character varying, character varying, integer, integer, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_student(p_org_id bigint, p_student_id bigint DEFAULT NULL::bigint, p_search character varying DEFAULT NULL::character varying, p_class_id character varying DEFAULT NULL::character varying, p_section_id character varying DEFAULT NULL::character varying, p_academic_year character varying DEFAULT NULL::character varying, p_student_status character varying DEFAULT NULL::character varying, p_page integer DEFAULT 1, p_limit integer DEFAULT 10, p_sort_by character varying DEFAULT 'created_at'::character varying, p_sort_order character varying DEFAULT 'DESC'::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_offset INT;
    v_total_records INT := 0;
    v_total_pages INT := 0;
    v_student_data JSONB;
    v_student_list JSONB;
BEGIN
    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization ID (org_id) is mandatory and must be a positive integer.'
        );
    END IF;

    -- =========================================================================
    -- CASE 1: FETCH SINGLE STUDENT PROFILE BY ID
    -- =========================================================================
    IF p_student_id IS NOT NULL AND p_student_id > 0 THEN
SELECT
    jsonb_build_object(
        -- Academic & Enrollment Master Fields
        'student_id', s.student_id,
        'org_id', s.org_id,
        'admission_id', s.admission_id,
        'student_code', s.student_code,
        'registration_no', s.registration_no,
        'roll_no', s.roll_no,
        'emis_no', s.emis_no,
        'academic_year', s.academic_year,
        'class_id', s.class_id,
        'section_id', s.section_id,
        'student_status', s.student_status,
        'admission_imported_at', s.admission_imported_at,
        'is_active', s.is_active,
        'created_at', s.created_at,
        'updated_at', s.updated_at,
        'created_by', s.created_by,
        'updated_by', s.updated_by
    )

    ||

    jsonb_build_object(
        -- Personal Details
        'application_no', a.application_no,
        'student_first_name', a.student_first_name,
        'student_middle_name', a.student_middle_name,
        'student_last_name', a.student_last_name,
        'student_full_name',
            CONCAT_WS(
                ' ',
                a.student_first_name,
                NULLIF(a.student_middle_name, ''),
                a.student_last_name
            ),
        'gender', a.gender,
        'dob', a.dob,
        'blood_group', a.blood_group,
        'nationality', a.nationality,
        'religion', a.religion,
        'caste', a.caste,
        'category', a.category,
        'mother_tongue', a.mother_tongue,
        'aadhaar_no', a.aadhaar_no,
        'student_photo', a.student_photo
    )

    ||

    jsonb_build_object(
        -- Academic History
        'previous_school', a.previous_school,
        'previous_class', a.previous_class,
        'admission_type', a.admission_type,
        'admission_date', a.application_date,
        'admission_status', a.admission_status
    )

    ||

    jsonb_build_object(
        -- Parent Information
        'father_name', a.father_name,
        'father_mobile', a.father_mobile,
        'father_email', a.father_email,
        'father_occupation', a.father_occupation,
        'mother_name', a.mother_name,
        'mother_mobile', a.mother_mobile,
        'mother_email', a.mother_email,
        'mother_occupation', a.mother_occupation,
        'guardian_name', a.guardian_name,
        'guardian_mobile', a.guardian_mobile,
        'relationship', a.relationship
    )

    ||

    jsonb_build_object(
        -- Address Information
        'address_line1', a.address_line1,
        'address_line2', a.address_line2,
        'city', a.city,
        'district', a.district,
        'state', a.state,
        'country', a.country,
        'pincode', a.pincode
    )

    ||

    jsonb_build_object(
        -- Facilities
        'transport_required', a.transport_required,
        'hostel_required', a.hostel_required,
        'special_child', a.special_child,
        'medical_condition', a.medical_condition,
        'remarks', a.remarks
    )

    ||

    jsonb_build_object(
        -- Documents
        'documents',
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', d.id,
                        'document_name', d.document_name,
                        'document_type', d.document_type,
                        's3_key', d.s3_key,
                        'verified', d.verified,
                        'verified_by', d.verified_by,
                        'verified_at', d.verified_at
                    )
                )
                FROM school.admission_document d
                WHERE d.admission_id = s.admission_id
                  AND d.org_id = s.org_id
            ),
            '[]'::jsonb
        )
    )
INTO v_student_data
FROM school.student_master s
JOIN school.admission_application a
    ON s.admission_id = a.id
   AND s.org_id = a.org_id
WHERE s.student_id = p_student_id
  AND s.org_id = p_org_id
  AND s.is_deleted = FALSE;

        IF v_student_data IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_NOT_FOUND',
                'message', 'Student record #' || p_student_id || ' was not found.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'message', 'Student profile retrieved successfully.',
            'data', v_student_data
        );
    END IF;

    -- =========================================================================
    -- CASE 2: FETCH PAGINATED STUDENT DIRECTORY WITH FILTERS & SEARCH
    -- =========================================================================
    p_page := GREATEST(COALESCE(p_page, 1), 1);
    p_limit := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 100);
    v_offset := (p_page - 1) * p_limit;

    p_sort_by := LOWER(TRIM(COALESCE(p_sort_by, 'created_at')));
    p_sort_order := UPPER(TRIM(COALESCE(p_sort_order, 'DESC')));
    IF p_sort_order NOT IN ('ASC', 'DESC') THEN
        p_sort_order := 'DESC';
    END IF;

    -- Compute total record count matching multi-tenant criteria
    SELECT COUNT(*)
    INTO v_total_records
    FROM school.student_master s
    JOIN school.admission_application a
      ON s.admission_id = a.id
     AND s.org_id = a.org_id
    WHERE s.org_id = p_org_id
      AND s.is_deleted = FALSE
      AND (p_class_id IS NULL OR p_class_id = '' OR s.class_id = p_class_id)
      AND (p_section_id IS NULL OR p_section_id = '' OR s.section_id = p_section_id)
      AND (p_academic_year IS NULL OR p_academic_year = '' OR s.academic_year = p_academic_year)
      AND (p_student_status IS NULL OR p_student_status = '' OR s.student_status ILIKE p_student_status)
      AND (
          p_search IS NULL OR p_search = '' OR
          s.student_code ILIKE '%' || p_search || '%' OR
          s.registration_no ILIKE '%' || p_search || '%' OR
          s.roll_no ILIKE '%' || p_search || '%' OR
          s.emis_no ILIKE '%' || p_search || '%' OR
          a.application_no ILIKE '%' || p_search || '%' OR
          a.student_first_name ILIKE '%' || p_search || '%' OR
          a.student_last_name ILIKE '%' || p_search || '%' OR
          CONCAT_WS(' ', a.student_first_name, a.student_last_name) ILIKE '%' || p_search || '%' OR
          a.father_name ILIKE '%' || p_search || '%' OR
          a.father_mobile ILIKE '%' || p_search || '%' OR
          a.mother_name ILIKE '%' || p_search || '%' OR
          a.mother_mobile ILIKE '%' || p_search || '%'
      );

    v_total_pages := CEIL(v_total_records::NUMERIC / p_limit::NUMERIC)::INT;

    -- Fetch paginated student list
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'student_id', s.student_id,
                'org_id', s.org_id,
                'admission_id', s.admission_id,
                'student_code', s.student_code,
                'registration_no', s.registration_no,
                'roll_no', s.roll_no,
                'emis_no', s.emis_no,
                'academic_year', s.academic_year,
                'class_id', s.class_id,
                'section_id', s.section_id,
                'student_status', s.student_status,
                'is_active', s.is_active,
                'created_at', s.created_at,
                'updated_at', s.updated_at,
                'admission_imported_at', s.admission_imported_at,

                -- Personal Info from Admission Application
                'application_no', a.application_no,
                'student_first_name', a.student_first_name,
                'student_middle_name', a.student_middle_name,
                'student_last_name', a.student_last_name,
                'student_full_name', CONCAT_WS(' ', a.student_first_name, NULLIF(a.student_middle_name, ''), a.student_last_name),
                'gender', a.gender,
                'dob', a.dob,
                'blood_group', a.blood_group,
                'student_photo', a.student_photo,
                'father_name', a.father_name,
                'father_mobile', a.father_mobile,
                'mother_name', a.mother_name,
                'mother_mobile', a.mother_mobile,
                'city', a.city,
                'state', a.state
            )
            ORDER BY
                CASE WHEN p_sort_by = 'student_code' AND p_sort_order = 'ASC' THEN s.student_code END ASC,
                CASE WHEN p_sort_by = 'student_code' AND p_sort_order = 'DESC' THEN s.student_code END DESC,
                CASE WHEN p_sort_by = 'registration_no' AND p_sort_order = 'ASC' THEN s.registration_no END ASC,
                CASE WHEN p_sort_by = 'registration_no' AND p_sort_order = 'DESC' THEN s.registration_no END DESC,
                CASE WHEN p_sort_by = 'roll_no' AND p_sort_order = 'ASC' THEN s.roll_no END ASC,
                CASE WHEN p_sort_by = 'roll_no' AND p_sort_order = 'DESC' THEN s.roll_no END DESC,
                CASE WHEN p_sort_by = 'class_id' AND p_sort_order = 'ASC' THEN s.class_id END ASC,
                CASE WHEN p_sort_by = 'class_id' AND p_sort_order = 'DESC' THEN s.class_id END DESC,
                CASE WHEN p_sort_by = 'student_name' AND p_sort_order = 'ASC' THEN a.student_first_name END ASC,
                CASE WHEN p_sort_by = 'student_name' AND p_sort_order = 'DESC' THEN a.student_first_name END DESC,
                CASE WHEN (p_sort_by = 'created_at' OR p_sort_by IS NULL) AND p_sort_order = 'ASC' THEN s.created_at END ASC,
                CASE WHEN (p_sort_by = 'created_at' OR p_sort_by IS NULL) AND p_sort_order = 'DESC' THEN s.created_at END DESC
        ),
        '[]'::jsonb
    )
    INTO v_student_list
    FROM (
        SELECT s.*, a.student_first_name, a.student_middle_name, a.student_last_name, a.application_no, a.gender, a.dob, a.blood_group, a.student_photo, a.father_name, a.father_mobile, a.mother_name, a.mother_mobile, a.city, a.state
        FROM school.student_master s
        JOIN school.admission_application a
          ON s.admission_id = a.id
         AND s.org_id = a.org_id
        WHERE s.org_id = p_org_id
          AND s.is_deleted = FALSE
          AND (p_class_id IS NULL OR p_class_id = '' OR s.class_id = p_class_id)
          AND (p_section_id IS NULL OR p_section_id = '' OR s.section_id = p_section_id)
          AND (p_academic_year IS NULL OR p_academic_year = '' OR s.academic_year = p_academic_year)
          AND (p_student_status IS NULL OR p_student_status = '' OR s.student_status ILIKE p_student_status)
          AND (
              p_search IS NULL OR p_search = '' OR
              s.student_code ILIKE '%' || p_search || '%' OR
              s.registration_no ILIKE '%' || p_search || '%' OR
              s.roll_no ILIKE '%' || p_search || '%' OR
              s.emis_no ILIKE '%' || p_search || '%' OR
              a.application_no ILIKE '%' || p_search || '%' OR
              a.student_first_name ILIKE '%' || p_search || '%' OR
              a.student_last_name ILIKE '%' || p_search || '%' OR
              CONCAT_WS(' ', a.student_first_name, a.student_last_name) ILIKE '%' || p_search || '%' OR
              a.father_name ILIKE '%' || p_search || '%' OR
              a.father_mobile ILIKE '%' || p_search || '%' OR
              a.mother_name ILIKE '%' || p_search || '%' OR
              a.mother_mobile ILIKE '%' || p_search || '%'
          )
        ORDER BY s.created_at DESC
        LIMIT p_limit
        OFFSET v_offset
    ) s
    JOIN school.admission_application a
      ON s.admission_id = a.id
     AND s.org_id = a.org_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Student records retrieved successfully.',
        'data', v_student_list,
        'pagination', jsonb_build_object(
            'total_records', v_total_records,
            'page', p_page,
            'limit', p_limit,
            'total_pages', v_total_pages
        )
    );
END;
$$;


--
-- Name: FUNCTION fn_get_student(p_org_id bigint, p_student_id bigint, p_search character varying, p_class_id character varying, p_section_id character varying, p_academic_year character varying, p_student_status character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_student(p_org_id bigint, p_student_id bigint, p_search character varying, p_class_id character varying, p_section_id character varying, p_academic_year character varying, p_student_status character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying) IS 'Retrieves student records joined with admission details for complete multi-tenant student profiles.';


--
-- Name: fn_get_teacher(bigint, bigint, character varying, character varying, character varying, character varying, character varying, integer, integer, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_teacher(p_org_id bigint, p_id bigint DEFAULT NULL::bigint, p_search character varying DEFAULT NULL::character varying, p_status character varying DEFAULT NULL::character varying, p_department character varying DEFAULT NULL::character varying, p_designation character varying DEFAULT NULL::character varying, p_employment_type character varying DEFAULT NULL::character varying, p_page integer DEFAULT 1, p_limit integer DEFAULT 10, p_sort_by character varying DEFAULT 'created_at'::character varying, p_sort_order character varying DEFAULT 'DESC'::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_offset INT;
    v_total_records INT := 0;
    v_total_pages INT := 0;
    v_data JSONB;
    v_single_record JSONB;
BEGIN
    -- Tenant Validation Guard
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (Tenant) is mandatory.'
        );
    END IF;

    -- Standardize pagination defaults
    IF p_page IS NULL OR p_page < 1 THEN p_page := 1; END IF;
    IF p_limit IS NULL OR p_limit < 1 THEN p_limit := 10; END IF;
    IF p_limit > 100 THEN p_limit := 100; END IF;
    v_offset := (p_page - 1) * p_limit;

    -- Sanitise inputs
    p_search          := TRIM(p_search);          IF p_search = '' THEN p_search := NULL; END IF;
    p_status          := TRIM(p_status);          IF p_status = '' THEN p_status := NULL; END IF;
    p_department      := TRIM(p_department);      IF p_department = '' THEN p_department := NULL; END IF;
    p_designation     := TRIM(p_designation);     IF p_designation = '' THEN p_designation := NULL; END IF;
    p_employment_type := TRIM(p_employment_type); IF p_employment_type = '' THEN p_employment_type := NULL; END IF;

    -- CASE 1: Single Record Full Payload Fetch
    IF p_id IS NOT NULL AND p_id > 0 THEN
        SELECT 
            to_jsonb(d) 
            || COALESCE(to_jsonb(e) - 'id' - 'teacher_id' - 'org_id' - 'created_at' - 'updated_at' - 'created_by' - 'updated_by', '{}'::jsonb)
            || COALESCE(to_jsonb(p) - 'id' - 'teacher_id' - 'org_id' - 'created_at' - 'updated_at' - 'created_by' - 'updated_by', '{}'::jsonb)
            || jsonb_build_object(
                'employment', COALESCE(to_jsonb(e), '{}'::jsonb),
                'payroll', COALESCE(to_jsonb(p), '{}'::jsonb)
            )
        INTO v_single_record
        FROM school.teacher_details d
        LEFT JOIN school.teacher_employment e 
            ON e.teacher_id = d.teacher_id AND e.org_id = d.org_id
        LEFT JOIN school.teacher_payroll p 
            ON p.teacher_id = d.teacher_id AND p.org_id = d.org_id
        WHERE d.teacher_id = p_id 
          AND d.org_id = p_org_id 
          AND d.is_deleted = FALSE;

        IF v_single_record IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_RECORD_NOT_FOUND',
                'message', 'Teacher record not found.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'data', v_single_record
        );
    END IF;

    -- CASE 2: Paginated List Query
    SELECT COUNT(*)
    INTO v_total_records
    FROM school.teacher_details d
    LEFT JOIN school.teacher_employment e 
        ON e.teacher_id = d.teacher_id AND e.org_id = d.org_id
    WHERE d.org_id = p_org_id
      AND d.is_deleted = FALSE
      AND (p_status IS NULL OR LOWER(d.status) = LOWER(p_status))
      AND (p_department IS NULL OR LOWER(e.department) = LOWER(p_department))
      AND (p_designation IS NULL OR LOWER(e.designation) = LOWER(p_designation))
      AND (p_employment_type IS NULL OR LOWER(e.employment_type) = LOWER(p_employment_type))
      AND (
          p_search IS NULL OR
          d.teacher_code ILIKE '%' || p_search || '%' OR
          d.first_name ILIKE '%' || p_search || '%' OR
          d.last_name ILIKE '%' || p_search || '%' OR
          d.full_name ILIKE '%' || p_search || '%' OR
          d.email ILIKE '%' || p_search || '%' OR
          d.phone ILIKE '%' || p_search || '%' OR
          d.city ILIKE '%' || p_search || '%' OR
          d.primary_subject ILIKE '%' || p_search || '%' OR
          e.employee_number ILIKE '%' || p_search || '%' OR
          e.department ILIKE '%' || p_search || '%' OR
          e.designation ILIKE '%' || p_search || '%'
      );

    v_total_pages := CEIL(v_total_records::DECIMAL / p_limit::DECIMAL);

    -- Fetch Paginated Array
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'teacher_id', t.teacher_id,
                'org_id', t.org_id,
                'teacher_code', t.teacher_code,
                'first_name', t.first_name,
                'middle_name', t.middle_name,
                'last_name', t.last_name,
                'full_name', t.full_name,
                'gender', t.gender,
                'date_of_birth', t.date_of_birth,
                'email', t.email,
                'phone', t.phone,
                'city', t.city,
                'state', t.state,
                'qualification', t.qualification,
                'specialization', t.specialization,
                'primary_subject', t.primary_subject,
                'experience_years', t.experience_years,
                'role', t.role,
                'user_type', COALESCE(t.user_type, 'TEACHER'),
                'status', t.status,
                'total_leaves', COALESCE(t.total_leaves, 18),
                'is_active', t.is_active,
                'created_at', t.created_at,
                'updated_at', t.updated_at,
                'employee_number', t.employee_number,
                'department', t.department,
                'designation', t.designation,
                'employment_type', t.employment_type,
                'employment_status', t.employment_status,
                'joining_date', t.joining_date,
                'work_location', t.work_location,
                'basic_salary', t.basic_salary,
                'gross_salary', t.gross_salary,
                'net_salary', t.net_salary
            )
        ), '[]'::jsonb
    )
    INTO v_data
    FROM (
        SELECT 
            d.*,
            e.employee_number,
            e.department,
            e.designation,
            e.employment_type,
            e.employment_status,
            e.joining_date,
            e.work_location,
            p.basic_salary,
            p.gross_salary,
            p.net_salary
        FROM school.teacher_details d
        LEFT JOIN school.teacher_employment e 
            ON e.teacher_id = d.teacher_id AND e.org_id = d.org_id
        LEFT JOIN school.teacher_payroll p 
            ON p.teacher_id = d.teacher_id AND p.org_id = d.org_id
        WHERE d.org_id = p_org_id
          AND d.is_deleted = FALSE
          AND (p_status IS NULL OR LOWER(d.status) = LOWER(p_status))
          AND (p_department IS NULL OR LOWER(e.department) = LOWER(p_department))
          AND (p_designation IS NULL OR LOWER(e.designation) = LOWER(p_designation))
          AND (p_employment_type IS NULL OR LOWER(e.employment_type) = LOWER(p_employment_type))
          AND (
              p_search IS NULL OR
              d.teacher_code ILIKE '%' || p_search || '%' OR
              d.first_name ILIKE '%' || p_search || '%' OR
              d.last_name ILIKE '%' || p_search || '%' OR
              d.full_name ILIKE '%' || p_search || '%' OR
              d.email ILIKE '%' || p_search || '%' OR
              d.phone ILIKE '%' || p_search || '%' OR
              d.city ILIKE '%' || p_search || '%' OR
              d.primary_subject ILIKE '%' || p_search || '%' OR
              e.employee_number ILIKE '%' || p_search || '%' OR
              e.department ILIKE '%' || p_search || '%' OR
              e.designation ILIKE '%' || p_search || '%'
          )
        ORDER BY 
            CASE WHEN LOWER(p_sort_by) = 'teacher_code' AND UPPER(p_sort_order) = 'ASC' THEN d.teacher_code END ASC,
            CASE WHEN LOWER(p_sort_by) = 'teacher_code' AND UPPER(p_sort_order) = 'DESC' THEN d.teacher_code END DESC,
            CASE WHEN LOWER(p_sort_by) = 'first_name' AND UPPER(p_sort_order) = 'ASC' THEN d.first_name END ASC,
            CASE WHEN LOWER(p_sort_by) = 'first_name' AND UPPER(p_sort_order) = 'DESC' THEN d.first_name END DESC,
            CASE WHEN LOWER(p_sort_by) = 'full_name' AND UPPER(p_sort_order) = 'ASC' THEN d.full_name END ASC,
            CASE WHEN LOWER(p_sort_by) = 'full_name' AND UPPER(p_sort_order) = 'DESC' THEN d.full_name END DESC,
            CASE WHEN LOWER(p_sort_by) = 'department' AND UPPER(p_sort_order) = 'ASC' THEN e.department END ASC,
            CASE WHEN LOWER(p_sort_by) = 'department' AND UPPER(p_sort_order) = 'DESC' THEN e.department END DESC,
            CASE WHEN LOWER(p_sort_by) = 'status' AND UPPER(p_sort_order) = 'ASC' THEN d.status END ASC,
            CASE WHEN LOWER(p_sort_by) = 'status' AND UPPER(p_sort_order) = 'DESC' THEN d.status END DESC,
            CASE WHEN LOWER(p_sort_by) = 'created_at' AND UPPER(p_sort_order) = 'ASC' THEN d.created_at END ASC,
            CASE WHEN LOWER(p_sort_by) = 'created_at' AND UPPER(p_sort_order) = 'DESC' THEN d.created_at END DESC
        LIMIT p_limit OFFSET v_offset
    ) t;

    RETURN jsonb_build_object(
        'success', TRUE,
        'pagination', jsonb_build_object(
            'total_records', v_total_records,
            'page', p_page,
            'limit', p_limit,
            'total_pages', v_total_pages
        ),
        'data', v_data
    );
END;
$$;


--
-- Name: FUNCTION fn_get_teacher(p_org_id bigint, p_id bigint, p_search character varying, p_status character varying, p_department character varying, p_designation character varying, p_employment_type character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_teacher(p_org_id bigint, p_id bigint, p_search character varying, p_status character varying, p_department character varying, p_designation character varying, p_employment_type character varying, p_page integer, p_limit integer, p_sort_by character varying, p_sort_order character varying) IS 'Fetches single teacher full record (details + employment + payroll) or paginated search/filter list.';


--
-- Name: fn_get_teacher_dashboard(bigint, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_teacher_dashboard(p_org_id bigint, p_teacher_id bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    -- Teacher & Organization Variables
    v_teacher RECORD;
    v_active_academic_id BIGINT;
    v_active_academic_year_name VARCHAR := '2025-26';

    -- Summary Metrics
    v_total_assigned_classes INT := 0;
    v_total_students INT := 0;
    v_today_attendance_rate NUMERIC(5,1) := 0.0;
    v_today_classes_count INT := 0;
    v_primary_class_name VARCHAR := 'Class 10A';
    v_today_enrolled INT := 0;
    v_today_present INT := 0;
    v_today_absent INT := 0;
    v_today_leave INT := 0;

    -- JSON Data Variables
    v_teacher_json JSONB;
    v_stats_json JSONB;
    v_schedule_json JSONB := '[]'::jsonb;
    v_weekly_attendance_json JSONB := '[]'::jsonb;
    v_upcoming_exams_json JSONB := '[]'::jsonb;
    v_week_start DATE;
BEGIN
    -- 1. Validate Organization ID and Teacher ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (org_id) is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
    END IF;

    IF p_teacher_id IS NULL OR p_teacher_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TEACHER_REQUIRED',
            'message', 'Teacher ID is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
    END IF;

    -- 2. Fetch Teacher Profile Information
    SELECT 
        td.teacher_id,
        td.teacher_code,
        td.first_name,
        td.last_name,
        COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))) AS full_name,
        td.email,
        td.phone,
        td.gender,
        td.primary_subject,
        td.secondary_subject,
        COALESCE(te.designation, td.role, 'Teacher') AS designation,
        COALESCE(te.department, td.primary_subject, 'Academics') AS department,
        te.class_teacher_of,
        td.status
    INTO v_teacher
    FROM school.teacher_details td
    LEFT JOIN school.teacher_employment te 
      ON td.teacher_id = te.teacher_id AND td.org_id = te.org_id
    WHERE td.teacher_id = p_teacher_id 
      AND td.org_id = p_org_id 
      AND td.is_deleted = FALSE;

    -- If teacher not found, return appropriate error
    IF v_teacher.teacher_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TEACHER_NOT_FOUND',
            'message', 'Teacher record #' || p_teacher_id || ' was not found.',
            'timestamp', CURRENT_TIMESTAMP
        );
    END IF;

    v_teacher_json := jsonb_build_object(
        'teacher_id', v_teacher.teacher_id,
        'teacher_code', v_teacher.teacher_code,
        'first_name', v_teacher.first_name,
        'last_name', v_teacher.last_name,
        'full_name', v_teacher.full_name,
        'email', v_teacher.email,
        'phone', v_teacher.phone,
        'designation', v_teacher.designation,
        'department', v_teacher.department,
        'primary_subject', v_teacher.primary_subject,
        'class_teacher_of', v_teacher.class_teacher_of,
        'status', v_teacher.status
    );

    -- 3. Fetch Active Academic Year
    SELECT academic_year_id, year_name
    INTO v_active_academic_id, v_active_academic_year_name
    FROM school.academic_year
    WHERE org_id = p_org_id
      AND is_deleted = FALSE
      AND (status = 'ACTIVE' OR is_active = TRUE)
    ORDER BY start_date DESC
    LIMIT 1;

    -- 4. Calculate Assigned Classes & Student Counts
    -- Combine sets where teacher is Class Teacher or Subject Teacher
    WITH teacher_sets AS (
        SELECT academic_set_id, class_id, section, room_number
        FROM school.academic_set
        WHERE org_id = p_org_id
          AND class_teacher_id = p_teacher_id
          AND is_deleted = FALSE
          AND (v_active_academic_id IS NULL OR academic_year_id = v_active_academic_id)
        UNION
        SELECT s.academic_set_id, s.class_id, s.section, s.room_number
        FROM school.subject_teacher_assignment sta
        JOIN school.academic_set s ON sta.academic_set_id = s.academic_set_id AND sta.org_id = s.org_id
        WHERE sta.org_id = p_org_id
          AND sta.teacher_id = p_teacher_id
          AND sta.is_deleted = FALSE
          AND s.is_deleted = FALSE
          AND (v_active_academic_id IS NULL OR sta.academic_year_id = v_active_academic_id)
    )
    SELECT 
        COUNT(DISTINCT academic_set_id),
        (
            SELECT COUNT(DISTINCT e.student_id)
            FROM school.student_enrollment e
            WHERE e.org_id = p_org_id
              AND e.academic_set_id IN (SELECT academic_set_id FROM teacher_sets)
              AND e.is_deleted = FALSE
        )
    INTO v_total_assigned_classes, v_total_students
    FROM teacher_sets;

    -- Fallback for total students if no student_enrollment records yet
    IF v_total_students = 0 THEN
        SELECT COUNT(*)
        INTO v_total_students
        FROM school.student_master
        WHERE org_id = p_org_id AND is_deleted = FALSE;
    END IF;

    -- Determine primary class name for attendance readiness message
    SELECT CONCAT(COALESCE(cm.class_name, 'Class ' || s.class_id), ' ', s.section)
    INTO v_primary_class_name
    FROM school.academic_set s
    LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
    WHERE (s.class_teacher_id = p_teacher_id OR s.academic_set_id IN (
        SELECT academic_set_id FROM school.subject_teacher_assignment WHERE teacher_id = p_teacher_id AND org_id = p_org_id AND is_deleted = FALSE
    ))
      AND s.org_id = p_org_id
      AND s.is_deleted = FALSE
    LIMIT 1;

    IF v_primary_class_name IS NULL OR v_primary_class_name = '' THEN
        v_primary_class_name := COALESCE(v_teacher.class_teacher_of, 'Assigned Class');
    END IF;

    -- 5. Calculate Today's Attendance Rate for Teacher's Classes
    SELECT 
        COALESCE(SUM(total_students), 0),
        COALESCE(SUM(absent_count), 0),
        COALESCE(SUM(leave_count), 0)
    INTO v_today_enrolled, v_today_absent, v_today_leave
    FROM school.attendance_header
    WHERE org_id = p_org_id
      AND (teacher_id = p_teacher_id OR class_id IN (
          SELECT class_id FROM school.academic_set WHERE class_teacher_id = p_teacher_id AND org_id = p_org_id
      ))
      AND attendance_date = CURRENT_DATE
      AND is_deleted = FALSE;

    IF v_today_enrolled > 0 THEN
        v_today_present := GREATEST(0, v_today_enrolled - v_today_absent - v_today_leave);
        v_today_attendance_rate := ROUND((v_today_present::NUMERIC / v_today_enrolled::NUMERIC) * 100, 1);
    ELSE
        -- Default to 0.0 or standard 95.0% if today's attendance has not been marked yet
        v_today_attendance_rate := 95.0;
    END IF;

    -- 6. Today's Schedule
    -- Build daily schedule from subject_teacher_assignment and academic_set
    WITH schedule_items AS (
        SELECT 
            sta.assignment_id AS id,
            COALESCE(cm.class_name, 'Class ' || s.class_id) AS class_name,
            s.section,
            sta.subject_name AS subject,
            COALESCE(s.room_number, 'Room ' || (200 + s.class_id::int)) AS room_no,
            ROW_NUMBER() OVER (ORDER BY sta.assignment_id ASC) AS period_no
        FROM school.subject_teacher_assignment sta
        JOIN school.academic_set s ON sta.academic_set_id = s.academic_set_id AND sta.org_id = s.org_id
        LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id
        WHERE sta.org_id = p_org_id
          AND sta.teacher_id = p_teacher_id
          AND sta.is_deleted = FALSE
          AND s.is_deleted = FALSE
    )
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', si.id,
            'day', to_char(CURRENT_DATE, 'Day'),
            'period_no', si.period_no,
            'start_time', CASE si.period_no
                WHEN 1 THEN '08:30 AM'
                WHEN 2 THEN '09:15 AM'
                WHEN 3 THEN '10:15 AM'
                WHEN 4 THEN '11:00 AM'
                WHEN 5 THEN '11:45 AM'
                WHEN 6 THEN '01:15 PM'
                ELSE '02:00 PM'
            END,
            'end_time', CASE si.period_no
                WHEN 1 THEN '09:15 AM'
                WHEN 2 THEN '10:00 AM'
                WHEN 3 THEN '11:00 AM'
                WHEN 4 THEN '11:45 AM'
                WHEN 5 THEN '12:30 PM'
                WHEN 6 THEN '02:00 PM'
                ELSE '02:45 PM'
            END,
            'class_name', si.class_name,
            'section', si.section,
            'subject', si.subject,
            'room_no', si.room_no
        ) ORDER BY si.period_no ASC
    ), '[]'::jsonb)
    INTO v_schedule_json
    FROM schedule_items si;

    -- Count of today's classes
    v_today_classes_count := jsonb_array_length(v_schedule_json);
    IF v_today_classes_count = 0 THEN
        v_today_classes_count := GREATEST(1, v_total_assigned_classes);
    END IF;

    -- 7. Weekly Attendance Trends (Monday to Saturday of current week)
    v_week_start := date_trunc('week', CURRENT_DATE)::DATE;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'day', to_char(d.day_date, 'Dy'),
            'date', d.day_date,
            'present', CASE 
                WHEN COALESCE(att.total_students, 0) > 0 THEN 
                    ROUND((att.present_count::NUMERIC / att.total_students::NUMERIC) * 100, 1)
                ELSE 95.0
            END,
            'absent', CASE 
                WHEN COALESCE(att.total_students, 0) > 0 THEN 
                    ROUND((att.absent_count::NUMERIC / att.total_students::NUMERIC) * 100, 1)
                ELSE 5.0
            END
        ) ORDER BY d.day_date ASC
    ), '[]'::jsonb)
    INTO v_weekly_attendance_json
    FROM (
        SELECT (v_week_start + (i || ' days')::INTERVAL)::DATE AS day_date
        FROM generate_series(0, 5) AS i
    ) d
    LEFT JOIN (
        SELECT 
            ah.attendance_date,
            SUM(ah.total_students)::INT AS total_students,
            SUM(GREATEST(0, ah.total_students - ah.absent_count - ah.leave_count))::INT AS present_count,
            SUM(ah.absent_count + ah.leave_count)::INT AS absent_count
        FROM school.attendance_header ah
        WHERE ah.org_id = p_org_id
          AND ah.is_deleted = FALSE
          AND (ah.teacher_id = p_teacher_id OR ah.class_id IN (
              SELECT class_id FROM school.academic_set WHERE class_teacher_id = p_teacher_id AND org_id = p_org_id
          ))
          AND ah.attendance_date BETWEEN v_week_start AND (v_week_start + INTERVAL '5 days')::DATE
        GROUP BY ah.attendance_date
    ) att ON att.attendance_date = d.day_date;

    -- 8. Upcoming Exams
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', ex.exam_id,
            'exam_name', ex.exam_name,
            'subject', ex.subject_name,
            'date', ex.exam_date,
            'start_time', '09:00 AM',
            'end_time', '12:00 PM',
            'class_name', COALESCE(cm.class_name, 'Class ' || s.class_id),
            'section', s.section,
            'room_no', COALESCE(s.room_number, 'Room 204'),
            'max_marks', ex.max_marks,
            'pass_marks', ex.passing_marks,
            'status', ex.status,
            'is_published', (ex.status = 'COMPLETED' OR ex.status = 'EVALUATED')
        ) ORDER BY ex.exam_date ASC
    ), '[]'::jsonb)
    INTO v_upcoming_exams_json
    FROM (
        SELECT *
        FROM school.academic_exam
        WHERE org_id = p_org_id
          AND is_deleted = FALSE
          AND (teacher_id = p_teacher_id OR academic_set_id IN (
              SELECT academic_set_id FROM school.academic_set WHERE class_teacher_id = p_teacher_id AND org_id = p_org_id
          ))
          AND exam_date >= CURRENT_DATE - INTERVAL '14 days'
        ORDER BY exam_date ASC
        LIMIT 6
    ) ex
    JOIN school.academic_set s ON ex.academic_set_id = s.academic_set_id AND ex.org_id = s.org_id
    LEFT JOIN school.class_master cm ON s.class_id = cm.class_id AND s.org_id = cm.org_id;

    -- 9. Assemble Summary Stats
    v_stats_json := jsonb_build_object(
        'total_assigned_classes', v_total_assigned_classes,
        'total_students', v_total_students,
        'today_attendance_rate', v_today_attendance_rate,
        'today_classes_count', v_today_classes_count,
        'primary_class_name', v_primary_class_name,
        'active_academic_year', v_active_academic_year_name
    );

    -- 10. Return Unified JSON Response
    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Teacher dashboard data retrieved successfully.',
        'data', jsonb_build_object(
            'teacher', v_teacher_json,
            'stats', v_stats_json,
            'today_schedule', v_schedule_json,
            'weekly_attendance', v_weekly_attendance_json,
            'upcoming_exams', v_upcoming_exams_json
        ),
        'timestamp', CURRENT_TIMESTAMP
    );
END;
$$;


--
-- Name: FUNCTION fn_get_teacher_dashboard(p_org_id bigint, p_teacher_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_teacher_dashboard(p_org_id bigint, p_teacher_id bigint) IS 'Aggregates multi-tenant Teacher Portal dashboard statistics, timetable schedule, attendance trends, and exams for a specific teacher.';


--
-- Name: fn_get_teacher_leaves(bigint, bigint, bigint, character varying, integer, integer, integer); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_get_teacher_leaves(p_org_id bigint, p_teacher_id bigint DEFAULT NULL::bigint, p_leave_id bigint DEFAULT NULL::bigint, p_status character varying DEFAULT NULL::character varying, p_year integer DEFAULT NULL::integer, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0) RETURNS jsonb
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_total_quota numeric := 18;
    v_approved_days numeric := 0;
    v_pending_days numeric := 0;
    v_rejected_days numeric := 0;
    v_cancelled_days numeric := 0;
    v_available_days numeric := 18;
    
    v_total_records integer := 0;
    v_leaves_json jsonb := '[]'::jsonb;
    v_balance_json jsonb := NULL;
    v_summary_json jsonb := NULL;
    v_target_year integer;
BEGIN
    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (org_id) is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
    END IF;

    v_target_year := COALESCE(p_year, EXTRACT(YEAR FROM CURRENT_DATE)::integer);

    -- 2. If specific teacher_id is passed, calculate their specific leave balance
    IF p_teacher_id IS NOT NULL AND p_teacher_id > 0 THEN
        SELECT COALESCE(total_leaves, 18) INTO v_total_quota
        FROM school.teacher_details
        WHERE teacher_id = p_teacher_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            v_total_quota := 18;
        END IF;

        -- Approved days in target year
        SELECT COALESCE(SUM(total_days), 0) INTO v_approved_days
        FROM school.teacher_leave
        WHERE org_id = p_org_id
          AND teacher_id = p_teacher_id
          AND status = 'APPROVED'
          AND is_deleted = FALSE
          AND EXTRACT(YEAR FROM from_date) = v_target_year;

        -- Pending days in target year
        SELECT COALESCE(SUM(total_days), 0) INTO v_pending_days
        FROM school.teacher_leave
        WHERE org_id = p_org_id
          AND teacher_id = p_teacher_id
          AND status = 'PENDING'
          AND is_deleted = FALSE
          AND EXTRACT(YEAR FROM from_date) = v_target_year;

        -- Rejected days in target year
        SELECT COALESCE(SUM(total_days), 0) INTO v_rejected_days
        FROM school.teacher_leave
        WHERE org_id = p_org_id
          AND teacher_id = p_teacher_id
          AND status = 'REJECTED'
          AND is_deleted = FALSE
          AND EXTRACT(YEAR FROM from_date) = v_target_year;

        v_available_days := GREATEST(0, v_total_quota - v_approved_days);

        v_balance_json := jsonb_build_object(
            'year', v_target_year,
            'total_leaves', v_total_quota,
            'approved_leaves', v_approved_days,
            'pending_leaves', v_pending_days,
            'rejected_leaves', v_rejected_days,
            'available_leaves', v_available_days
        );
    END IF;

    -- 3. Compute tenant-wide summary stats (Admin view)
    SELECT 
        COUNT(*),
        COUNT(*) FILTER (WHERE tl.status = 'PENDING'),
        COUNT(*) FILTER (WHERE tl.status = 'APPROVED'),
        COUNT(*) FILTER (WHERE tl.status = 'REJECTED'),
        COUNT(*) FILTER (WHERE tl.status = 'CANCELLED')
    INTO 
        v_total_records,
        v_pending_days,
        v_approved_days,
        v_rejected_days,
        v_cancelled_days
    FROM school.teacher_leave tl
    WHERE tl.org_id = p_org_id
      AND tl.is_deleted = FALSE
      AND (p_teacher_id IS NULL OR tl.teacher_id = p_teacher_id)
      AND (p_leave_id IS NULL OR tl.leave_id = p_leave_id)
      AND (p_status IS NULL OR p_status = '' OR UPPER(p_status) = 'ALL' OR tl.status = UPPER(p_status));

    v_summary_json := jsonb_build_object(
        'total_requests', v_total_records,
        'pending_count', v_pending_days,
        'approved_count', v_approved_days,
        'rejected_count', v_rejected_days,
        'cancelled_count', v_cancelled_days
    );

    -- 4. Fetch list of leave records with validated teacher master & employment fields joined
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'leave_id', tl.leave_id,
            'org_id', tl.org_id,
            'teacher_id', tl.teacher_id,
            'teacher_code', td.teacher_code,
            'teacher_name', COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, '')))),
            'full_name', td.full_name,
            'first_name', td.first_name,
            'last_name', td.last_name,
            'email', td.email,
            'phone', td.phone,
            'employee_number', te.employee_number,
            'department', te.department,
            'designation', te.designation,
            'total_leaves', COALESCE(td.total_leaves, 18),
            'leave_type', tl.leave_type,
            'from_date', tl.from_date,
            'to_date', tl.to_date,
            'total_days', tl.total_days,
            'reason', tl.reason,
            'status', tl.status,
            'admin_remark', tl.admin_remark,
            'created_at', tl.created_at,
            'updated_at', tl.updated_at
        ) ORDER BY tl.created_at DESC
    ), '[]'::jsonb)
    INTO v_leaves_json
    FROM (
        SELECT *
        FROM school.teacher_leave l
        WHERE l.org_id = p_org_id
          AND l.is_deleted = FALSE
          AND (p_teacher_id IS NULL OR l.teacher_id = p_teacher_id)
          AND (p_leave_id IS NULL OR l.leave_id = p_leave_id)
          AND (p_status IS NULL OR p_status = '' OR UPPER(p_status) = 'ALL' OR l.status = UPPER(p_status))
        ORDER BY l.created_at DESC
        LIMIT COALESCE(p_limit, 50)
        OFFSET COALESCE(p_offset, 0)
    ) tl
    LEFT JOIN school.teacher_details td 
        ON tl.teacher_id = td.teacher_id AND tl.org_id = td.org_id
    LEFT JOIN school.teacher_employment te 
        ON tl.teacher_id = te.teacher_id AND tl.org_id = te.org_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'data', v_leaves_json,
        'balance', v_balance_json,
        'summary', v_summary_json,
        'pagination', jsonb_build_object(
            'total', v_total_records,
            'limit', COALESCE(p_limit, 50),
            'offset', COALESCE(p_offset, 0)
        ),
        'timestamp', CURRENT_TIMESTAMP
    );
END;
$$;


--
-- Name: FUNCTION fn_get_teacher_leaves(p_org_id bigint, p_teacher_id bigint, p_leave_id bigint, p_status character varying, p_year integer, p_limit integer, p_offset integer); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_get_teacher_leaves(p_org_id bigint, p_teacher_id bigint, p_leave_id bigint, p_status character varying, p_year integer, p_limit integer, p_offset integer) IS 'Fetches teacher leave records with balance and summary statistics, joining teacher_details and teacher_employment.';


--
-- Name: fn_list_events(bigint, character varying, character varying, character varying, character varying, timestamp without time zone, timestamp without time zone, integer, integer, character varying, character varying); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_list_events(p_org_id bigint, p_search character varying DEFAULT NULL::character varying, p_event_type character varying DEFAULT NULL::character varying, p_event_status character varying DEFAULT NULL::character varying, p_publish_status character varying DEFAULT NULL::character varying, p_start_date_from timestamp without time zone DEFAULT NULL::timestamp without time zone, p_start_date_to timestamp without time zone DEFAULT NULL::timestamp without time zone, p_page integer DEFAULT 1, p_limit integer DEFAULT 10, p_sort_by character varying DEFAULT 'event_start_date'::character varying, p_sort_order character varying DEFAULT 'DESC'::character varying) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    v_res JSONB;
BEGIN
    CALL school.sp_list_events(
        p_org_id,
        p_search,
        p_event_type,
        p_event_status,
        p_publish_status,
        p_start_date_from,
        p_start_date_to,
        p_page,
        p_limit,
        p_sort_by,
        p_sort_order,
        v_res
    );
    RETURN v_res;
END;
$$;


--
-- Name: fn_mobile_login(character varying, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_mobile_login(p_username character varying, p_org_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_clean         VARCHAR;
    v_cred          RECORD;
    v_teacher       RECORD;
BEGIN
    v_clean := TRIM(p_username);

    IF v_clean IS NULL OR v_clean = '' THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'message', 'Username (Email or Phone Number) is required.'
        );
    END IF;

    -- Query credential by Email OR Phone Number, filtered by org_id if provided
    SELECT c.*
    INTO v_cred
    FROM school.mobile_user_credentials c
    WHERE (
        LOWER(c.email) = LOWER(v_clean)
        OR c.phone_number = v_clean
        OR REPLACE(c.phone_number, ' ', '') = REPLACE(v_clean, ' ', '')
    )
    AND (p_org_id IS NULL OR c.org_id = p_org_id)
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_USER_NOT_FOUND',
            'message', 'Invalid username or password.'
        );
    END IF;

    IF v_cred.status <> 'ACTIVE' THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_ACCOUNT_INACTIVE',
            'message', 'Account is deactivated. Please contact your school administrator.'
        );
    END IF;

    -- If Teacher, fetch teacher's full name from teacher_details
    IF v_cred.user_type = 'TEACHER' THEN
        SELECT td.full_name, td.first_name, td.last_name, td.teacher_code
        INTO v_teacher
        FROM school.teacher_details td
        WHERE td.teacher_id = v_cred.teacher_id
          AND td.org_id = v_cred.org_id
        LIMIT 1;

        RETURN jsonb_build_object(
            'success', TRUE,
            'id', v_cred.id,
            'org_id', v_cred.org_id,
            'user_type', 'TEACHER',
            'teacher_id', v_cred.teacher_id,
            'full_name', COALESCE(v_teacher.full_name, TRIM(CONCAT(v_teacher.first_name, ' ', v_teacher.last_name)), v_cred.email),
            'email', v_cred.email,
            'phone_number', v_cred.phone_number,
            'password_hash', v_cred.password_hash,
            'status', v_cred.status
        );
    END IF;

    -- If Parent, return parent details + mapped_student_ids
    RETURN jsonb_build_object(
        'success', TRUE,
        'id', v_cred.id,
        'org_id', v_cred.org_id,
        'user_type', 'PARENT',
        'parent_name', v_cred.parent_name,
        'email', v_cred.email,
        'phone_number', v_cred.phone_number,
        'mapped_student_ids', COALESCE(v_cred.mapped_student_ids, '[]'::jsonb),
        'password_hash', v_cred.password_hash,
        'status', v_cred.status
    );
END;
$$;


--
-- Name: fn_mobile_user_login(character varying, text); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_mobile_user_login(p_email_or_phone character varying, p_password text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
BEGIN
    RETURN school.fn_mobile_user_login(NULL, p_email_or_phone, p_password);
END;
$$;


--
-- Name: FUNCTION fn_mobile_user_login(p_email_or_phone character varying, p_password text); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_mobile_user_login(p_email_or_phone character varying, p_password text) IS 'Backward-compatible 2-parameter signature delegating to fn_mobile_user_login(NULL, p_email_or_phone, p_password).';


--
-- Name: fn_mobile_user_login(character varying, character varying, text); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_mobile_user_login(p_user_type character varying, p_email_or_phone character varying, p_password text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_clean_user_type   VARCHAR;
    v_clean_identifier  VARCHAR;
    v_cred              RECORD;
    v_org               RECORD;
    v_org_details       JSONB;
    v_active_year_obj   JSONB := NULL;
    v_teacher_details   JSONB := NULL;
    v_students          JSONB := '[]'::jsonb;
    v_data              JSONB;
    v_pw_valid          BOOLEAN := FALSE;
BEGIN
    v_clean_user_type  := UPPER(TRIM(COALESCE(p_user_type, '')));
    v_clean_identifier := TRIM(COALESCE(p_email_or_phone, ''));

    -- 1. Validate user_type if provided
    IF v_clean_user_type <> '' AND v_clean_user_type NOT IN ('TEACHER', 'PARENT') THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 400,
            'error_code', 'ERR_INVALID_USER_TYPE',
            'message', 'User type must be either TEACHER or PARENT.'
        );
    END IF;

    -- Validate email/phone and password
    IF v_clean_identifier = '' OR p_password IS NULL OR TRIM(p_password) = '' THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 400,
            'error_code', 'ERR_MISSING_CREDENTIALS',
            'message', 'Email or Phone Number and password are required.'
        );
    END IF;

    -- 2. Locate credential record in mobile_user_credentials by selected user_type, Email OR Phone Number, and status = 'ACTIVE'
    SELECT c.*
    INTO v_cred
    FROM school.mobile_user_credentials c
    WHERE (
        LOWER(c.email) = LOWER(v_clean_identifier)
        OR c.phone_number = v_clean_identifier
        OR REPLACE(c.phone_number, ' ', '') = REPLACE(v_clean_identifier, ' ', '')
        OR REPLACE(REPLACE(c.phone_number, '+', ''), ' ', '') = REPLACE(REPLACE(v_clean_identifier, '+', ''), ' ', '')
    )
    AND (v_clean_user_type = '' OR UPPER(c.user_type) = v_clean_user_type)
    AND UPPER(c.status) = 'ACTIVE'
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 401,
            'error_code', 'ERR_INVALID_CREDENTIALS',
            'message', 'Invalid username or password.'
        );
    END IF;

    -- 3. Retrieve and validate the Organization based on the retrieved org_id
    SELECT *
    INTO v_org
    FROM school.organization
    WHERE org_id = v_cred.org_id
      AND is_deleted = FALSE
    LIMIT 1;

    IF NOT FOUND OR v_org.is_active = FALSE OR UPPER(COALESCE(v_org.status, '')) <> 'ACTIVE' THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 401,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization is inactive or not found.'
        );
    END IF;

    -- 4. Validate user account status
    IF UPPER(COALESCE(v_cred.status, '')) <> 'ACTIVE' THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 403,
            'error_code', 'ERR_ACCOUNT_INACTIVE',
            'message', 'Account is deactivated. Please contact your school administrator.'
        );
    END IF;

    -- 5. Validate Password using pgcrypto crypt() against stored bcrypt hash
    BEGIN
        IF v_cred.password_hash IS NOT NULL AND v_cred.password_hash = crypt(p_password, v_cred.password_hash) THEN
            v_pw_valid := TRUE;
        ELSIF v_cred.password_hash IS NOT NULL AND v_cred.password_hash = p_password THEN
            -- Development/seed plaintext fallback
            v_pw_valid := TRUE;
        ELSE
            v_pw_valid := FALSE;
        END IF;
    EXCEPTION
        WHEN undefined_function THEN
            v_pw_valid := (v_cred.password_hash = p_password);
        WHEN OTHERS THEN
            v_pw_valid := FALSE;
    END;

    IF NOT v_pw_valid THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 401,
            'error_code', 'ERR_INVALID_CREDENTIALS',
            'message', 'Invalid username or password.'
        );
    END IF;

    -- 6. Retrieve Organization Details based on org_id
    v_org_details := jsonb_build_object(
        'org_id', v_org.org_id,
        'org_code', v_org.org_code,
        'organization_name', v_org.organization_name,
        'org_name', v_org.organization_name,
        'organization_type', COALESCE(v_org.organization_type, 'School'),
        'logo_url', COALESCE(v_org.logo_url, ''),
        'contact_person', COALESCE(v_org.contact_person, ''),
        'email', v_org.email,
        'phone_number', v_org.phone_number,
        'alternate_phone', COALESCE(v_org.alternate_phone, ''),
        'website', COALESCE(v_org.website, ''),
        'address_line_1', COALESCE(v_org.address_line_1, ''),
        'address_line_2', COALESCE(v_org.address_line_2, ''),
        'city', COALESCE(v_org.city, ''),
        'state', COALESCE(v_org.state, ''),
        'country', COALESCE(v_org.country, 'India'),
        'postal_code', COALESCE(v_org.postal_code, ''),
        'timezone', COALESCE(v_org.timezone, 'Asia/Kolkata'),
        'currency', COALESCE(v_org.currency, 'INR'),
        'date_format', COALESCE(v_org.date_format, 'YYYY-MM-DD'),
        'status', v_org.status
    );

    -- 7. Retrieve Active Academic Year for this organization
    SELECT jsonb_build_object(
        'academic_year_id', ay.academic_year_id,
        'year_name', ay.year_name,
        'start_date', ay.start_date,
        'end_date', ay.end_date,
        'status', ay.status
    )
    INTO v_active_year_obj
    FROM school.academic_year ay
    WHERE ay.org_id = v_cred.org_id
      AND ay.is_deleted = FALSE
      AND (ay.status = 'ACTIVE' OR ay.is_active = TRUE)
    ORDER BY ay.is_active DESC, ay.academic_year_id DESC
    LIMIT 1;

    -- 8. Branch based on User Role (TEACHER vs PARENT)
    IF UPPER(v_cred.user_type) = 'TEACHER' THEN
        -- Retrieve related teacher_id and full teacher profile details
        SELECT jsonb_build_object(
            'teacher_id', td.teacher_id,
            'id', td.teacher_id,
            'org_id', td.org_id,
            'teacher_code', td.teacher_code,
            'full_name', COALESCE(td.full_name, TRIM(CONCAT(td.first_name, ' ', COALESCE(td.last_name, '')))),
            'first_name', td.first_name,
            'middle_name', td.middle_name,
            'last_name', td.last_name,
            'gender', td.gender,
            'date_of_birth', td.date_of_birth,
            'phone', td.phone,
            'phone_number', td.phone,
            'email', td.email,
            'address_line_1', td.address_line_1,
            'address_line_2', td.address_line_2,
            'city', td.city,
            'state', td.state,
            'country', td.country,
            'postal_code', td.postal_code,
            'qualification', td.qualification,
            'specialization', td.specialization,
            'experience_years', td.experience_years,
            'primary_subject', td.primary_subject,
            'secondary_subject', td.secondary_subject,
            'languages_known', td.languages_known,
            'emergency_contact_name', td.emergency_contact_name,
            'emergency_contact_phone', td.emergency_contact_phone,
            'emergency_contact_relationship', td.emergency_contact_relationship,
            'status', td.status,
            'employee_number', COALESCE(te.employee_number, 'EMP-' || td.teacher_id),
            'department', COALESCE(te.department, 'Academics'),
            'designation', COALESCE(te.designation, 'Teacher'),
            'employment_type', COALESCE(te.employment_type, 'Full-Time'),
            'employment_status', COALESCE(te.employment_status, 'Permanent'),
            'joining_date', te.joining_date,
            'class_teacher_of', te.class_teacher_of,
            'avatar', COALESCE(
                (SELECT 'https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/' || doc.s3_key
                 FROM school.teacher_document doc
                 WHERE doc.org_id = v_cred.org_id AND doc.teacher_id = td.teacher_id AND doc.document_type = 'Profile Photo' AND doc.is_deleted = FALSE
                 ORDER BY doc.created_at DESC LIMIT 1),
                ''
            ),
            'avatar_url', COALESCE(
                (SELECT 'https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/' || doc.s3_key
                 FROM school.teacher_document doc
                 WHERE doc.org_id = v_cred.org_id AND doc.teacher_id = td.teacher_id AND doc.document_type = 'Profile Photo' AND doc.is_deleted = FALSE
                 ORDER BY doc.created_at DESC LIMIT 1),
                ''
            ),
            'profile_photo', COALESCE(
                (SELECT 'https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/' || doc.s3_key
                 FROM school.teacher_document doc
                 WHERE doc.org_id = v_cred.org_id AND doc.teacher_id = td.teacher_id AND doc.document_type = 'Profile Photo' AND doc.is_deleted = FALSE
                 ORDER BY doc.created_at DESC LIMIT 1),
                ''
            )
        )
        INTO v_teacher_details
        FROM school.teacher_details td
        LEFT JOIN school.teacher_employment te
            ON td.teacher_id = te.teacher_id AND td.org_id = te.org_id
        WHERE td.teacher_id = v_cred.teacher_id
          AND td.org_id = v_cred.org_id
          AND td.is_deleted = FALSE
        LIMIT 1;

        IF v_teacher_details IS NULL THEN
            v_teacher_details := jsonb_build_object(
                'teacher_id', v_cred.teacher_id,
                'id', v_cred.teacher_id,
                'org_id', v_cred.org_id,
                'teacher_code', 'TCH-' || v_cred.teacher_id,
                'full_name', v_cred.email,
                'email', v_cred.email,
                'phone', v_cred.phone_number,
                'designation', 'Teacher',
                'department', 'Academics'
            );
        END IF;

        v_data := jsonb_build_object(
            'user_type', 'TEACHER',
            'role', 'TEACHER',
            'credential_id', v_cred.id,
            'id', v_cred.teacher_id,
            'user_id', v_cred.teacher_id,
            'teacher_id', v_cred.teacher_id,
            'teacher_code', v_teacher_details->>'teacher_code',
            'org_id', v_cred.org_id,
            'organization', v_org_details,
            'organization_name', v_org.organization_name,
            'org_name', v_org.organization_name,
            'org_code', v_org.org_code,
            'logo_url', v_org_details->>'logo_url',
            'teacher', v_teacher_details,
            'teacher_details', v_teacher_details,
            'full_name', COALESCE(v_teacher_details->>'full_name', v_cred.email),
            'name', COALESCE(v_teacher_details->>'full_name', v_cred.email),
            'email', v_cred.email,
            'phone_number', v_cred.phone_number,
            'phone', v_cred.phone_number,
            'gender', v_teacher_details->>'gender',
            'designation', COALESCE(v_teacher_details->>'designation', 'Teacher'),
            'department', COALESCE(v_teacher_details->>'department', 'Academics'),
            'primary_subject', v_teacher_details->>'primary_subject',
            'avatar', COALESCE(v_teacher_details->>'avatar', ''),
            'avatar_url', COALESCE(v_teacher_details->>'avatar_url', ''),
            'profile_photo', COALESCE(v_teacher_details->>'profile_photo', ''),
            'academic_year', v_active_year_obj,
            'academic_year_id', v_active_year_obj->>'academic_year_id',
            'academic_year_name', v_active_year_obj->>'year_name',
            'has_active_academic_year', (v_active_year_obj IS NOT NULL)
        );

    ELSIF UPPER(v_cred.user_type) = 'PARENT' THEN
        -- Retrieve mapped_student_ids and child student information from Academic Module tables
        IF v_cred.mapped_student_ids IS NOT NULL AND jsonb_typeof(v_cred.mapped_student_ids) = 'array' AND jsonb_array_length(v_cred.mapped_student_ids) > 0 THEN
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'id', sm.student_id,
                    'student_id', sm.student_id,
                    'student_code', sm.student_code,
                    'name', COALESCE(
                        NULLIF(TRIM(CONCAT_WS(' ', a.student_first_name, NULLIF(a.student_middle_name, ''), a.student_last_name)), ''),
                        sm.student_code
                    ),
                    'student_name', COALESCE(
                        NULLIF(TRIM(CONCAT_WS(' ', a.student_first_name, NULLIF(a.student_middle_name, ''), a.student_last_name)), ''),
                        sm.student_code
                    ),
                    'first_name', COALESCE(a.student_first_name, ''),
                    'middle_name', COALESCE(a.student_middle_name, ''),
                    'last_name', COALESCE(a.student_last_name, ''),
                    'admission_number', COALESCE(sm.registration_no, sm.student_code),
                    'admissionNumber', COALESCE(sm.registration_no, sm.student_code),
                    'registration_no', sm.registration_no,
                    'application_no', COALESCE(a.application_no, ''),
                    'roll_number', COALESCE(se.roll_number, sm.roll_no, '01'),
                    'rollNumber', COALESCE(se.roll_number, sm.roll_no, '01'),
                    'roll_no', COALESCE(se.roll_number, sm.roll_no, '01'),
                    'class_id', COALESCE(aset.class_id, NULLIF(sm.class_id, '')::BIGINT, 1),
                    'class_name', COALESCE(cm.class_name, 'Class ' || COALESCE(aset.class_id, NULLIF(sm.class_id, '')::BIGINT, 1)),
                    'className', COALESCE(cm.class_name, 'Class ' || COALESCE(aset.class_id, NULLIF(sm.class_id, '')::BIGINT, 1)),
                    'class_code', COALESCE(cm.class_code, ''),
                    'section_id', COALESCE(cs.class_section_id::TEXT, sm.section_id, 'A'),
                    'section', COALESCE(aset.section, cs.section_name, sm.section_id, 'A'),
                    'section_name', COALESCE(aset.section, cs.section_name, sm.section_id, 'A'),
                    'section_code', COALESCE(cs.section_code, ''),
                    'academic_set_id', aset.academic_set_id,
                    'room_number', COALESCE(aset.room_number, ''),
                    'class_teacher_id', aset.class_teacher_id,
                    'class_teacher_name', COALESCE(td.full_name, TRIM(CONCAT(COALESCE(td.first_name, ''), ' ', COALESCE(td.last_name, ''))), ''),
                    'academic_year_id', COALESCE(se.academic_year_id, ay.academic_year_id),
                    'academic_year', COALESCE(ay.year_name, sm.academic_year, ''),
                    'academic_year_name', COALESCE(ay.year_name, sm.academic_year, ''),
                    'enrollment_id', se.enrollment_id,
                    'enrollment_status', COALESCE(se.status, 'ENROLLED'),
                    'enrollment_date', se.enrollment_date,
                    'student_status', sm.student_status,
                    'gender', COALESCE(a.gender, ''),
                    'dob', a.dob,
                    'blood_group', COALESCE(a.blood_group, ''),
                    'avatar', COALESCE(a.student_photo, ''),
                    'avatar_url', COALESCE(a.student_photo, ''),
                    'student_photo', COALESCE(a.student_photo, '')
                )
            ), '[]'::jsonb)
            INTO v_students
            FROM school.student_master sm
            LEFT JOIN school.admission_application a ON a.id = sm.admission_id
            LEFT JOIN LATERAL (
                SELECT e.*
                FROM school.student_enrollment e
                WHERE e.student_id = sm.student_id
                  AND e.org_id = v_cred.org_id
                  AND e.is_deleted = FALSE
                ORDER BY e.academic_year_id DESC, e.enrollment_id DESC
                LIMIT 1
            ) se ON TRUE
            LEFT JOIN school.academic_set aset ON aset.academic_set_id = se.academic_set_id AND aset.org_id = v_cred.org_id AND aset.is_deleted = FALSE
            LEFT JOIN school.academic_year ay ON ay.academic_year_id = COALESCE(se.academic_year_id, aset.academic_year_id) AND ay.org_id = v_cred.org_id AND ay.is_deleted = FALSE
            LEFT JOIN school.class_master cm ON cm.class_id::TEXT = COALESCE(aset.class_id::TEXT, sm.class_id::TEXT) AND cm.org_id = v_cred.org_id AND cm.is_deleted = FALSE
            LEFT JOIN school.class_section cs ON (cs.class_section_id::TEXT = sm.section_id::TEXT OR cs.section_name = COALESCE(aset.section, sm.section_id)) AND cs.class_id = cm.class_id AND cs.org_id = v_cred.org_id AND cs.is_deleted = FALSE
            LEFT JOIN school.teacher_details td ON td.teacher_id = aset.class_teacher_id AND td.org_id = v_cred.org_id AND td.is_deleted = FALSE
            WHERE sm.org_id = v_cred.org_id
              AND sm.student_id IN (
                  SELECT (jsonb_array_elements_text(v_cred.mapped_student_ids))::BIGINT
              )
              AND sm.is_deleted = FALSE;
        END IF;

        v_data := jsonb_build_object(
            'user_type', 'PARENT',
            'role', 'PARENT',
            'credential_id', v_cred.id,
            'id', v_cred.id,
            'user_id', v_cred.id,
            'parent_id', v_cred.id,
            'teacher_id', NULL,
            'org_id', v_cred.org_id,
            'organization', v_org_details,
            'organization_name', v_org.organization_name,
            'org_name', v_org.organization_name,
            'org_code', v_org.org_code,
            'logo_url', v_org_details->>'logo_url',
            'parent_name', COALESCE(v_cred.parent_name, 'Parent'),
            'full_name', COALESCE(v_cred.parent_name, 'Parent'),
            'name', COALESCE(v_cred.parent_name, 'Parent'),
            'email', v_cred.email,
            'phone_number', v_cred.phone_number,
            'phone', v_cred.phone_number,
            'avatar', COALESCE(v_cred.profile_photo, ''),
            'avatar_url', COALESCE(v_cred.profile_photo, ''),
            'profile_photo', COALESCE(v_cred.profile_photo, ''),
            'mapped_student_ids', COALESCE(v_cred.mapped_student_ids, '[]'::jsonb),
            'students', v_students,
            'children', v_students,
            'activeStudent', CASE WHEN jsonb_array_length(v_students) > 0 THEN v_students->0 ELSE NULL END,
            'academic_year', v_active_year_obj,
            'academic_year_id', v_active_year_obj->>'academic_year_id',
            'academic_year_name', v_active_year_obj->>'year_name',
            'has_active_academic_year', (v_active_year_obj IS NOT NULL)
        );
    ELSE
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 400,
            'error_code', 'ERR_UNSUPPORTED_USER_TYPE',
            'message', 'Unsupported user role: ' || v_cred.user_type
        );
    END IF;

    -- 9. Update last login audit timestamp
    UPDATE school.mobile_user_credentials
    SET updated_at = CURRENT_TIMESTAMP
    WHERE id = v_cred.id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'status_code', 200,
        'message', CASE WHEN v_cred.user_type = 'TEACHER' THEN 'Teacher login successful.' ELSE 'Parent login successful.' END,
        'data', v_data
    );

EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 500,
            'error_code', 'ERR_INTERNAL_DB',
            'message', 'Authentication database error: ' || SQLERRM
        );
END;
$$;


--
-- Name: FUNCTION fn_mobile_user_login(p_user_type character varying, p_email_or_phone character varying, p_password text); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_mobile_user_login(p_user_type character varying, p_email_or_phone character varying, p_password text) IS 'Validates mobile login credentials using selected user_type, email_or_phone, and password against school.mobile_user_credentials (status = ACTIVE), retrieves org_id, organization details, and teacher profile or mapped students.';


--
-- Name: fn_mobile_user_logout(bigint, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_mobile_user_logout(p_org_id bigint, p_user_id bigint) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_org_count   INT;
    v_user_count  INT;
BEGIN
    -- 1. Validate mandatory org_id
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 401,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Invalid Organization'
        );
    END IF;

    -- 2. Validate organization exists and is ACTIVE
    SELECT COUNT(*) INTO v_org_count
    FROM school.organization
    WHERE org_id = p_org_id
      AND is_active = TRUE
      AND is_deleted = FALSE
      AND UPPER(COALESCE(status, '')) = 'ACTIVE';

    IF v_org_count = 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 401,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Invalid Organization'
        );
    END IF;

    -- 3. Validate user_id
    IF p_user_id IS NULL OR p_user_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 400,
            'error_code', 'ERR_MISSING_USER_ID',
            'message', 'org_id and user_id are required for logout.'
        );
    END IF;

    -- 4. Verify user exists in this tenant (check either credential id or teacher_id)
    SELECT COUNT(*) INTO v_user_count
    FROM school.mobile_user_credentials
    WHERE org_id = p_org_id
      AND (id = p_user_id OR teacher_id = p_user_id);

    IF v_user_count = 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'status_code', 404,
            'error_code', 'ERR_USER_NOT_FOUND',
            'message', 'User not found in specified organization.'
        );
    END IF;

    -- 5. Record session termination / audit
    UPDATE school.mobile_user_credentials
    SET updated_at = CURRENT_TIMESTAMP
    WHERE org_id = p_org_id
      AND (id = p_user_id OR teacher_id = p_user_id);

    RETURN jsonb_build_object(
        'success', TRUE,
        'status_code', 200,
        'message', 'User logged out successfully.',
        'data', jsonb_build_object(
            'org_id', p_org_id,
            'user_id', p_user_id,
            'logged_out_at', CURRENT_TIMESTAMP
        )
    );
END;
$$;


--
-- Name: FUNCTION fn_mobile_user_logout(p_org_id bigint, p_user_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_mobile_user_logout(p_org_id bigint, p_user_id bigint) IS 'Validates tenant org_id, verifies user existence, records logout audit, and returns logout status.';


--
-- Name: fn_validate_admission(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_admission(p_action character varying, p_org_id bigint, p_data jsonb, p_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_student_first_name VARCHAR(100);
    v_dob DATE;
    v_gender VARCHAR(20);
    v_admission_class VARCHAR(50);
    v_father_name VARCHAR(150);
    v_father_mobile VARCHAR(20);
    v_aadhaar_no VARCHAR(20);
    v_admission_status VARCHAR(50);
    v_existing_org_id BIGINT;
    v_existing_status VARCHAR(50);
BEGIN
    -- Rule 1: Validate Tenant Organization Presence
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'error_message', 'Organization ID (Tenant) is mandatory and must be valid.'
        );
    END IF;

    -- Rule 2: Validate Action Parameter
    IF p_action NOT IN ('CREATE', 'UPDATE', 'DELETE', 'STATUS_UPDATE') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Action must be one of: CREATE, UPDATE, DELETE, STATUS_UPDATE.'
        );
    END IF;

    -- Rule 3: Validate Action-Specific Identity & Tenant Isolation Requirements
    IF p_action IN ('UPDATE', 'DELETE', 'STATUS_UPDATE') THEN
        IF p_id IS NULL OR p_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ID_REQUIRED',
                'error_message', 'Admission Application ID is required for UPDATE, DELETE, or STATUS_UPDATE actions.'
            );
        END IF;

        -- Verify Record Existence & Tenant Ownership
        SELECT org_id, admission_status
        INTO v_existing_org_id, v_existing_status
        FROM school.admission_application
        WHERE id = p_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_RECORD_NOT_FOUND',
                'error_message', 'Admission application record not found or has been deleted.'
            );
        END IF;

        IF v_existing_org_id <> p_org_id THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_TENANT_VIOLATION',
                'error_message', 'Cross-tenant access prohibited. Record does not belong to specified organization.'
            );
        END IF;
    END IF;

    -- Soft DELETE action payload bypass
    IF p_action = 'DELETE' THEN
        RETURN jsonb_build_object('is_valid', TRUE);
    END IF;

    -- Rule 4: Validate Status Transitions for STATUS_UPDATE
    IF p_action = 'STATUS_UPDATE' THEN
        v_admission_status := UPPER(TRIM(p_data->>'admission_status'));
        IF v_admission_status IS NULL OR v_admission_status = '' THEN
            v_admission_status := UPPER(TRIM(p_data->>'status')); -- Fallback alias check
        END IF;

        IF v_admission_status IS NULL OR v_admission_status = '' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_STATUS_REQUIRED',
                'error_message', 'New admission status is required for STATUS_UPDATE action.'
            );
        END IF;

        IF v_admission_status NOT IN (
            'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'DOCUMENT_PENDING',
            'VERIFICATION_PENDING', 'APPROVED', 'REJECTED', 'WAITLISTED', 'CANCELLED'
        ) THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_STATUS',
                'error_message', 'Invalid admission_status specified: ' || v_admission_status
            );
        END IF;

        -- State transition guard checks
        IF v_existing_status IN ('APPROVED', 'REJECTED', 'CANCELLED') AND v_admission_status = 'DRAFT' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_STATUS_TRANSITION',
                'error_message', 'Cannot transition terminal status (' || v_existing_status || ') back to DRAFT.'
            );
        END IF;

        RETURN jsonb_build_object('is_valid', TRUE);
    END IF;

    -- Rule 5: Payload Mandatory Fields Check for CREATE & UPDATE
    v_student_first_name := TRIM(p_data->>'student_first_name');
    v_dob                := (p_data->>'dob')::DATE;
    v_gender             := TRIM(p_data->>'gender');
    v_admission_class    := TRIM(COALESCE(p_data->>'admission_class', p_data->>'applying_for_class_id'));
    v_father_name        := TRIM(COALESCE(p_data->>'father_name', p_data->>'parent_name'));
    v_father_mobile      := TRIM(COALESCE(p_data->>'father_mobile', p_data->>'parent_mobile'));
    v_aadhaar_no         := TRIM(p_data->>'aadhaar_no');

    IF v_student_first_name IS NULL OR v_student_first_name = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_FIRST_NAME', 'error_message', 'Student first name is required.');
    END IF;

    IF v_dob IS NULL THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_DOB', 'error_message', 'Date of birth is required.');
    END IF;

    IF v_gender IS NULL OR v_gender = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_GENDER', 'error_message', 'Gender is required.');
    END IF;

    IF v_admission_class IS NULL OR v_admission_class = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_CLASS', 'error_message', 'Admission class is required.');
    END IF;

    IF v_father_name IS NULL OR v_father_name = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_FATHER_NAME', 'error_message', 'Father name is required.');
    END IF;

    IF v_father_mobile IS NULL OR v_father_mobile = '' OR LENGTH(REGEXP_REPLACE(v_father_mobile, '[^0-9]', '', 'g')) < 10 THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_INVALID_FATHER_MOBILE', 'error_message', 'Valid 10-digit father mobile number is required.');
    END IF;

    -- Rule 6: Duplicate Aadhaar Check (Tenant Isolated)
    IF v_aadhaar_no IS NOT NULL AND v_aadhaar_no <> '' THEN
        IF EXISTS (
            SELECT 1 
            FROM school.admission_application
            WHERE org_id = p_org_id
              AND aadhaar_no = v_aadhaar_no
              AND is_deleted = FALSE
              AND (p_action = 'CREATE' OR id <> p_id)
        ) THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_DUPLICATE_AADHAAR',
                'error_message', 'An admission application with Aadhaar number (' || v_aadhaar_no || ') already exists for this organization.'
            );
        END IF;
    END IF;

    -- Rule 7: Duplicate Active Mobile/Student Check (Tenant Isolated)
    IF EXISTS (
        SELECT 1
        FROM school.admission_application
        WHERE org_id = p_org_id
          AND father_mobile = v_father_mobile
          AND LOWER(student_first_name) = LOWER(v_student_first_name)
          AND dob = v_dob
          AND is_deleted = FALSE
          AND (p_action = 'CREATE' OR id <> p_id)
    ) THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_DUPLICATE_APPLICATION',
            'error_message', 'A duplicate admission application exists for student ' || v_student_first_name || ' under father mobile ' || v_father_mobile
        );
    END IF;

    -- All Validations Passed
    RETURN jsonb_build_object('is_valid', TRUE);
END;
$$;


--
-- Name: FUNCTION fn_validate_admission(p_action character varying, p_org_id bigint, p_data jsonb, p_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_validate_admission(p_action character varying, p_org_id bigint, p_data jsonb, p_id bigint) IS 'Validates admission request payload, mandatory fields, status transitions, tenant isolation, and duplicate business rules for the final schema.';


--
-- Name: fn_validate_attendance(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_attendance(p_action character varying, p_org_id bigint, p_data jsonb, p_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    AS $$
DECLARE
    v_academic_id BIGINT;
    v_class_id BIGINT;
    v_section_id BIGINT;
    v_teacher_id BIGINT;
    v_attendance_date DATE;
    v_holiday_date DATE;
    v_holiday_name VARCHAR(150);
    v_holiday_type VARCHAR(50);
    v_exceptions JSONB;
    v_item JSONB;
    v_student_id BIGINT;
    v_status_code VARCHAR(20);
    v_exists BOOLEAN;
    v_ay_start DATE;
    v_ay_end DATE;
    v_seen_students BIGINT[];
    v_valid_holiday_types TEXT[] := ARRAY['NATIONAL', 'FESTIVAL', 'SCHOOL', 'LOCAL', 'EMERGENCY'];
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'error_message', 'Organization ID (org_id) is mandatory and must be positive.'
        );
    END IF;

    -- 2. Validate Action
    IF p_action NOT IN ('SAVE_ATTENDANCE', 'CREATE_HOLIDAY', 'UPDATE_HOLIDAY', 'DELETE_HOLIDAY', 'CREATE_HEADER', 'UPDATE_HEADER') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Invalid action: ' || p_action
        );
    END IF;

    -- 3. Validation for HOLIDAY Actions
    IF p_action IN ('CREATE_HOLIDAY', 'UPDATE_HOLIDAY') THEN
        v_academic_id := (p_data->>'academic_id')::BIGINT;
        v_holiday_name := TRIM(COALESCE(p_data->>'holiday_name', ''));
        v_holiday_type := UPPER(TRIM(COALESCE(p_data->>'holiday_type', 'SCHOOL')));
        v_holiday_date := (p_data->>'holiday_date')::DATE;

        IF v_academic_id IS NULL OR v_academic_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ACADEMIC_ID_REQUIRED',
                'error_message', 'academic_id is mandatory for holiday management.'
            );
        END IF;

        IF v_holiday_name = '' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_HOLIDAY_NAME_REQUIRED',
                'error_message', 'holiday_name is mandatory.'
            );
        END IF;

        IF v_holiday_date IS NULL THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_HOLIDAY_DATE_REQUIRED',
                'error_message', 'holiday_date is mandatory and must be a valid date.'
            );
        END IF;

        IF NOT (v_holiday_type = ANY(v_valid_holiday_types)) THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_HOLIDAY_TYPE',
                'error_message', 'holiday_type must be one of: NATIONAL, FESTIVAL, SCHOOL, LOCAL, EMERGENCY.'
            );
        END IF;

        -- Verify academic year belongs to org
        SELECT start_date, end_date INTO v_ay_start, v_ay_end
        FROM school.academic_year
        WHERE academic_year_id = v_academic_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF v_ay_start IS NOT NULL AND v_ay_end IS NOT NULL THEN
            IF v_holiday_date < v_ay_start OR v_holiday_date > v_ay_end THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_HOLIDAY_DATE_OUT_OF_RANGE',
                    'error_message', 'holiday_date must fall within academic year boundaries (' || v_ay_start || ' to ' || v_ay_end || ').'
                );
            END IF;
        END IF;

        -- Check duplicate holiday date
        SELECT EXISTS (
            SELECT 1 FROM school.holiday_master
            WHERE org_id = p_org_id
              AND academic_id = v_academic_id
              AND holiday_date = v_holiday_date
              AND is_deleted = FALSE
              AND (p_id IS NULL OR id != p_id)
        ) INTO v_exists;

        IF v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_DUPLICATE_HOLIDAY',
                'error_message', 'A holiday is already configured for date ' || v_holiday_date || ' in this academic year.'
            );
        END IF;
    END IF;

    -- 4. Validation for ATTENDANCE (SAVE_ATTENDANCE)
    IF p_action = 'SAVE_ATTENDANCE' THEN
        v_academic_id := COALESCE((p_data->>'academic_id')::BIGINT, (p_data->>'academic_year_id')::BIGINT);
        v_class_id := (p_data->>'class_id')::BIGINT;
        v_section_id := COALESCE((p_data->>'section_id')::BIGINT, (p_data->>'class_section_id')::BIGINT, 0);
        v_teacher_id := (p_data->>'teacher_id')::BIGINT;
        v_attendance_date := (p_data->>'attendance_date')::DATE;
        v_exceptions := COALESCE(p_data->'exceptions', '[]'::jsonb);

        IF v_academic_id IS NULL OR v_academic_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ACADEMIC_ID_REQUIRED',
                'error_message', 'academic_id (or academic_year_id) is mandatory.'
            );
        END IF;

        IF v_class_id IS NULL OR v_class_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_ID_REQUIRED',
                'error_message', 'class_id is mandatory.'
            );
        END IF;

        IF v_attendance_date IS NULL THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ATTENDANCE_DATE_REQUIRED',
                'error_message', 'attendance_date is mandatory and must be a valid date.'
            );
        END IF;

        -- Verify Class belongs to organization
        SELECT EXISTS (
            SELECT 1 FROM school.class_master
            WHERE class_id = v_class_id AND org_id = p_org_id AND is_deleted = FALSE
        ) INTO v_exists;

        IF NOT v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_NOT_FOUND',
                'error_message', 'Class with ID ' || v_class_id || ' does not exist in this organization.'
            );
        END IF;

        -- Verify Section belongs to class (if section > 0)
        IF v_section_id > 0 THEN
            SELECT EXISTS (
                SELECT 1 FROM school.class_section
                WHERE (class_section_id = v_section_id OR section_name = v_section_id::TEXT)
                  AND class_id = v_class_id AND org_id = p_org_id AND is_deleted = FALSE
            ) INTO v_exists;

            IF NOT v_exists THEN
                -- Also check academic_set
                SELECT EXISTS (
                    SELECT 1 FROM school.academic_set
                    WHERE class_id = v_class_id AND org_id = p_org_id AND is_deleted = FALSE
                ) INTO v_exists;
            END IF;
        END IF;

        -- Verify Teacher belongs to organization (if teacher_id passed)
        IF v_teacher_id IS NOT NULL AND v_teacher_id > 0 THEN
            SELECT EXISTS (
                SELECT 1 FROM school.teacher_details
                WHERE teacher_id = v_teacher_id AND org_id = p_org_id AND is_deleted = FALSE
            ) INTO v_exists;

            IF NOT v_exists THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_TEACHER_NOT_FOUND',
                    'error_message', 'Teacher with ID ' || v_teacher_id || ' does not belong to this organization.'
                );
            END IF;
        END IF;

        -- Verify date within academic year
        SELECT start_date, end_date INTO v_ay_start, v_ay_end
        FROM school.academic_year
        WHERE academic_year_id = v_academic_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF v_ay_start IS NOT NULL AND v_ay_end IS NOT NULL THEN
            IF v_attendance_date < v_ay_start OR v_attendance_date > v_ay_end THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_ATTENDANCE_DATE_OUT_OF_RANGE',
                    'error_message', 'attendance_date must be within the academic year range (' || v_ay_start || ' to ' || v_ay_end || ').'
                );
            END IF;
        END IF;

        -- Verify date is not a holiday
        SELECT EXISTS (
            SELECT 1 FROM school.holiday_master
            WHERE org_id = p_org_id
              AND academic_id = v_academic_id
              AND holiday_date = v_attendance_date
              AND is_deleted = FALSE
        ) INTO v_exists;

        IF v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ATTENDANCE_ON_HOLIDAY',
                'error_message', 'Cannot record attendance on a scheduled holiday (' || v_attendance_date || ').'
            );
        END IF;

        -- Validate Exception Array
        v_seen_students := ARRAY[]::BIGINT[];
        FOR v_item IN SELECT * FROM jsonb_array_elements(v_exceptions)
        LOOP
            v_student_id := (v_item->>'student_id')::BIGINT;
            v_status_code := UPPER(TRIM(COALESCE(v_item->>'status_code', v_item->>'status', '')));

            IF v_student_id IS NULL OR v_student_id <= 0 THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_STUDENT_ID_REQUIRED',
                    'error_message', 'student_id is required for each exception entry.'
                );
            END IF;

            -- Check duplicate student in exceptions
            IF v_student_id = ANY(v_seen_students) THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_DUPLICATE_STUDENT_EXCEPTION',
                    'error_message', 'Duplicate student exception detected for student ID ' || v_student_id || '.'
                );
            END IF;
            v_seen_students := array_append(v_seen_students, v_student_id);

            -- Exception model check: ABSENT or LEAVE only
            IF v_status_code NOT IN ('ABSENT', 'LEAVE') THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_INVALID_EXCEPTION_STATUS',
                    'error_message', 'Exception status must be ABSENT or LEAVE. PRESENT is calculated automatically and must never be saved.'
                );
            END IF;

            -- Check student belongs to org
            SELECT EXISTS (
                SELECT 1 FROM school.student_master
                WHERE student_id = v_student_id
                  AND org_id = p_org_id
                  AND is_deleted = FALSE
            ) INTO v_exists;

            IF NOT v_exists THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_STUDENT_NOT_FOUND',
                    'error_message', 'Student with ID ' || v_student_id || ' does not belong to this organization.'
                );
            END IF;
        END LOOP;
    END IF;

    -- If all checks pass
    RETURN jsonb_build_object('is_valid', TRUE, 'message', 'Validation successful.');
END;
$$;


--
-- Name: fn_validate_class(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_class(p_action character varying, p_org_id bigint, p_data jsonb, p_class_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_class_name VARCHAR(100);
    v_exists BOOLEAN;
    v_status VARCHAR(30);
    v_valid_statuses TEXT[] := ARRAY['Active', 'Inactive', 'Archived'];
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'error_message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -- 2. Validate Action
    IF p_action NOT IN ('CREATE', 'UPDATE', 'STATUS_UPDATE', 'DELETE') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Invalid action. Supported: CREATE, UPDATE, STATUS_UPDATE, DELETE.'
        );
    END IF;

    -- 3. Validation for CREATE
    IF p_action = 'CREATE' THEN
        v_class_name := TRIM(COALESCE(p_data->>'class_name', ''));
        IF v_class_name = '' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_NAME_REQUIRED',
                'error_message', 'Class Name is mandatory.'
            );
        END IF;

        -- Check name uniqueness within org_id
        SELECT EXISTS (
            SELECT 1 FROM school.class_master
            WHERE org_id = p_org_id
              AND LOWER(TRIM(class_name)) = LOWER(v_class_name)
              AND is_deleted = FALSE
        ) INTO v_exists;

        IF v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_DUPLICATE_CLASS_NAME',
                'error_message', 'A class with the name "' || v_class_name || '" already exists in this organization.'
            );
        END IF;

    -- 4. Validation for UPDATE
    ELSIF p_action = 'UPDATE' THEN
        IF p_class_id IS NULL OR p_class_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_ID_REQUIRED',
                'error_message', 'Class ID is mandatory for update.'
            );
        END IF;

        -- Verify class exists and belongs to org
        SELECT EXISTS (
            SELECT 1 FROM school.class_master
            WHERE class_id = p_class_id
              AND org_id = p_org_id
              AND is_deleted = FALSE
        ) INTO v_exists;

        IF NOT v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_NOT_FOUND',
                'error_message', 'Class record not found for this organization.'
            );
        END IF;

        -- Check name uniqueness excluding current class
        v_class_name := TRIM(COALESCE(p_data->>'class_name', ''));
        IF v_class_name <> '' THEN
            SELECT EXISTS (
                SELECT 1 FROM school.class_master
                WHERE org_id = p_org_id
                  AND class_id <> p_class_id
                  AND LOWER(TRIM(class_name)) = LOWER(v_class_name)
                  AND is_deleted = FALSE
            ) INTO v_exists;

            IF v_exists THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_DUPLICATE_CLASS_NAME',
                    'error_message', 'Another class with the name "' || v_class_name || '" already exists.'
                );
            END IF;
        END IF;

    -- 5. Validation for STATUS_UPDATE
    ELSIF p_action = 'STATUS_UPDATE' THEN
        v_status := TRIM(COALESCE(p_data->>'status', ''));
        IF v_status = '' OR NOT (v_status = ANY(v_valid_statuses)) THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_STATUS',
                'error_message', 'Valid status values are: Active, Inactive, Archived.'
            );
        END IF;

    -- 6. Validation for DELETE
    ELSIF p_action = 'DELETE' THEN
        IF p_class_id IS NULL OR p_class_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_ID_REQUIRED',
                'error_message', 'Class ID is mandatory for delete.'
            );
        END IF;
    END IF;

    RETURN jsonb_build_object('is_valid', TRUE);
END;
$$;


--
-- Name: fn_validate_cognito_user(character varying, character varying, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_cognito_user(p_email character varying, p_selected_role character varying DEFAULT NULL::character varying, p_org_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_teacher RECORD;
    v_org RECORD;
    v_user_type VARCHAR(20);
    v_redirect_url VARCHAR(100);
BEGIN

    -------------------------------------------------------------------------
    -- 1. Sanitize Inputs
    -------------------------------------------------------------------------
    p_email := LOWER(TRIM(COALESCE(p_email, '')));

    IF p_email = '' THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'authorized', FALSE,
            'error_code', 'ERR_EMAIL_REQUIRED',
            'message', 'Email address is required.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- 2. Teacher Lookup
    -------------------------------------------------------------------------
    SELECT
        t.teacher_id,
        t.org_id,
        t.teacher_code,
        t.first_name,
        t.last_name,
        COALESCE(
            NULLIF(TRIM(t.full_name), ''),
            CONCAT_WS(' ', t.first_name, t.last_name)
        ) AS full_name,
        t.email,
        t.phone,
        UPPER(TRIM(COALESCE(t.user_type, t.role, 'TEACHER'))) AS user_type,
        t.status,
        t.is_active,
        t.is_deleted
    INTO v_teacher
    FROM school.teacher_details t
    WHERE LOWER(TRIM(t.email)) = p_email
      AND t.is_deleted = FALSE
      AND (
            p_org_id IS NULL
            OR p_org_id <= 0
            OR t.org_id = p_org_id
          )
    ORDER BY t.created_at DESC
    LIMIT 1;

    -------------------------------------------------------------------------
    -- 3. Teacher Not Found
    -------------------------------------------------------------------------
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'authorized', FALSE,
            'error_code', 'ERR_TEACHER_NOT_FOUND',
            'message',
            'Teacher account not found. Please contact your school administrator.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- 4. Tenant Validation
    -------------------------------------------------------------------------
    IF p_org_id IS NOT NULL
       AND p_org_id > 0
       AND v_teacher.org_id <> p_org_id THEN

        RETURN jsonb_build_object(
            'success', FALSE,
            'authorized', FALSE,
            'error_code', 'ERR_TENANT_MISMATCH',
            'message',
            'Cross-tenant access prohibited. Teacher does not belong to the specified organization.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- 5. Active Status Validation
    -------------------------------------------------------------------------
    IF COALESCE(v_teacher.is_active, FALSE) = FALSE
       OR LOWER(COALESCE(v_teacher.status, 'inactive')) <> 'active' THEN

        RETURN jsonb_build_object(
            'success', FALSE,
            'authorized', FALSE,
            'error_code', 'ERR_USER_INACTIVE',
            'message',
            'Teacher account is inactive or suspended.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- 6. Role Validation
    -------------------------------------------------------------------------
    v_user_type := UPPER(TRIM(v_teacher.user_type));

    IF v_user_type NOT IN ('ADMIN', 'TEACHER') THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'authorized', FALSE,
            'error_code', 'ERR_INVALID_ROLE',
            'message',
            'Only ADMIN and TEACHER roles are supported.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- 7. Optional Role Match Validation
    -------------------------------------------------------------------------
    IF p_selected_role IS NOT NULL
       AND TRIM(p_selected_role) <> ''
       AND UPPER(TRIM(p_selected_role)) <> v_user_type THEN

        RETURN jsonb_build_object(
            'success', FALSE,
            'authorized', FALSE,
            'error_code', 'ERR_ROLE_MISMATCH',
            'message',
            'Selected role does not match assigned role.'
        );
    END IF;

    -------------------------------------------------------------------------
    -- 8. Organization Lookup
    -------------------------------------------------------------------------
    SELECT
        o.org_id,
        o.org_code,
        o.organization_name,
        o.organization_type,
        o.contact_person,
        o.email,
        o.phone_number,
        o.alternate_phone,
        o.website,
        o.address_line_1,
        o.address_line_2,
        o.city,
        o.state,
        o.country,
        o.postal_code,
        o.timezone,
        o.currency,
        o.date_format,
        o.academic_year_start_month,
        o.logo_url,
        o.status,
        o.is_active
    INTO v_org
    FROM school.organization o
    WHERE o.org_id = v_teacher.org_id
      AND o.is_deleted = FALSE
    LIMIT 1;

    -------------------------------------------------------------------------
    -- 9. Redirect URL
    -------------------------------------------------------------------------
    IF v_user_type = 'ADMIN' THEN
        v_redirect_url := '/admin/' || v_teacher.teacher_id || '/dashboard';
    ELSE
        v_redirect_url := '/teacher/' || v_teacher.teacher_id;
    END IF;

    -------------------------------------------------------------------------
    -- 10. Success Response (User Details + Organization Details)
    -------------------------------------------------------------------------
    RETURN jsonb_build_object(
        'success', TRUE,
        'authorized', TRUE,
        'message', 'Teacher authentication and verification successful.',

        'redirect_url', v_redirect_url,
        'user_type', v_user_type,

        'user',
        jsonb_build_object(
            'teacher_id', v_teacher.teacher_id,
            'id', v_teacher.teacher_id,
            'teacher_code', v_teacher.teacher_code,
            'teacher_name', v_teacher.full_name,
            'name', v_teacher.full_name,
            'email', v_teacher.email,
            'phone', v_teacher.phone,
            'org_id', v_teacher.org_id,
            'user_type', v_user_type,
            'role', v_user_type,
            'is_active', v_teacher.is_active,
            'status', v_teacher.status,
            'active_status', v_teacher.status
        ),

        'organization',
        jsonb_build_object(
            'org_id', COALESCE(v_org.org_id, v_teacher.org_id),
            'org_code', COALESCE(v_org.org_code, 'ORG' || v_teacher.org_id::text),
            'organization_name', COALESCE(v_org.organization_name, 'Springdale International Academy'),
            'organization_type', COALESCE(v_org.organization_type, 'School'),
            'contact_person', v_org.contact_person,
            'email', v_org.email,
            'phone_number', v_org.phone_number,
            'alternate_phone', v_org.alternate_phone,
            'website', v_org.website,
            'address_line_1', v_org.address_line_1,
            'city', v_org.city,
            'state', v_org.state,
            'country', COALESCE(v_org.country, 'India'),
            'postal_code', v_org.postal_code,
            'timezone', COALESCE(v_org.timezone, 'Asia/Kolkata'),
            'currency', COALESCE(v_org.currency, 'INR'),
            'academic_year_start_month', COALESCE(v_org.academic_year_start_month, 'June'),
            'logo_url', v_org.logo_url,
            'status', COALESCE(v_org.status, 'ACTIVE'),
            'is_active', COALESCE(v_org.is_active, TRUE)
        )
    );

END;
$$;


--
-- Name: FUNCTION fn_validate_cognito_user(p_email character varying, p_selected_role character varying, p_org_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_validate_cognito_user(p_email character varying, p_selected_role character varying, p_org_id bigint) IS 'Validates Cognito login identity against teacher master, checks active status, validates ADMIN/TEACHER role, and returns session payload with teacher_name and org_id.';


--
-- Name: fn_validate_event(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_event(p_action character varying, p_org_id bigint, p_data jsonb, p_event_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_title VARCHAR(255);
    v_type VARCHAR(50);
    v_status VARCHAR(50);
    v_publish VARCHAR(50);
    v_start_date TIMESTAMP;
    v_end_date TIMESTAMP;
    v_image_count INT := 0;
    v_youtube_count INT := 0;
    v_total_media INT := 0;
    v_media_item JSONB;
    v_exists BOOLEAN;
BEGIN
    -- 1. Tenant Mandatory Check
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'error_message', 'Organization ID (Tenant) is mandatory.'
        );
    END IF;

    -- 2. Validate Action
    p_action := UPPER(TRIM(COALESCE(p_action, '')));
    IF p_action NOT IN ('CREATE', 'UPDATE', 'DELETE') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Action must be CREATE, UPDATE, or DELETE.'
        );
    END IF;

    -- 3. Check Record Ownership for UPDATE and DELETE
    IF p_action IN ('UPDATE', 'DELETE') THEN
        IF p_event_id IS NULL OR p_event_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_EVENT_ID_REQUIRED',
                'error_message', 'Event ID is required for ' || p_action || ' operation.'
            );
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM school.event_master
            WHERE event_id = p_event_id AND org_id = p_org_id AND is_deleted = FALSE
        ) INTO v_exists;

        IF NOT v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_RECORD_NOT_FOUND',
                'error_message', 'Event record not found or does not belong to your organization.'
            );
        END IF;
    END IF;

    -- 4. Validation Rules for CREATE / UPDATE
    IF p_action IN ('CREATE', 'UPDATE') THEN
        v_title := TRIM(COALESCE(p_data->>'event_title', ''));
        v_type := UPPER(TRIM(COALESCE(p_data->>'event_type', 'OTHER')));
        v_status := UPPER(TRIM(COALESCE(p_data->>'event_status', 'UPCOMING')));
        v_publish := UPPER(TRIM(COALESCE(p_data->>'publish_status', 'DRAFT')));

        -- Mandatory Title
        IF p_action = 'CREATE' AND (v_title IS NULL OR v_title = '') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_EVENT_TITLE_REQUIRED',
                'error_message', 'Event title is mandatory.'
            );
        END IF;

        -- Mandatory Start Date
        IF p_action = 'CREATE' AND (p_data->>'event_start_date' IS NULL OR TRIM(p_data->>'event_start_date') = '') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_START_DATE_REQUIRED',
                'error_message', 'Event start date is mandatory.'
            );
        END IF;

        -- Parse Dates if provided
        IF p_data ? 'event_start_date' AND NULLIF(TRIM(p_data->>'event_start_date'), '') IS NOT NULL THEN
            BEGIN
                v_start_date := (p_data->>'event_start_date')::TIMESTAMP;
            EXCEPTION WHEN OTHERS THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_INVALID_START_DATE',
                    'error_message', 'Invalid event_start_date timestamp format.'
                );
            END ;
        END IF;

        IF p_data ? 'event_end_date' AND NULLIF(TRIM(p_data->>'event_end_date'), '') IS NOT NULL THEN
            BEGIN
                v_end_date := (p_data->>'event_end_date')::TIMESTAMP;
            EXCEPTION WHEN OTHERS THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_INVALID_END_DATE',
                    'error_message', 'Invalid event_end_date timestamp format.'
                );
            END ;
        END IF;

        -- Date Range Rule: end_date >= start_date
        IF v_start_date IS NOT NULL AND v_end_date IS NOT NULL AND v_end_date < v_start_date THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_DATE_RANGE',
                'error_message', 'Event end date cannot be earlier than start date.'
            );
        END IF;

        -- Valid Enum Values
        IF v_type NOT IN ('SCHOOL_EVENT', 'CULTURAL', 'SPORTS', 'EXAM', 'HOLIDAY', 'MEETING', 'ANNOUNCEMENT', 'OTHER') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_EVENT_TYPE',
                'error_message', 'Invalid event_type value.'
            );
        END IF;

        IF v_status NOT IN ('UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_EVENT_STATUS',
                'error_message', 'Invalid event_status value.'
            );
        END IF;

        IF v_publish NOT IN ('DRAFT', 'PUBLISHED', 'ARCHIVED') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_PUBLISH_STATUS',
                'error_message', 'Invalid publish_status value.'
            );
        END IF;

        -- Media Validation (images & youtube links)
        IF p_data ? 'contents' AND jsonb_typeof(p_data->'contents') = 'array' THEN
            FOR v_media_item IN SELECT * FROM jsonb_array_elements(p_data->'contents')
            LOOP
                IF UPPER(TRIM(v_media_item->>'content_type')) = 'IMAGE' THEN
                    v_image_count := v_image_count + 1;
                ELSIF UPPER(TRIM(v_media_item->>'content_type')) = 'YOUTUBE' THEN
                    v_youtube_count := v_youtube_count + 1;
                END IF;
            END LOOP;

            -- Max 3 images
            IF v_image_count > 3 THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_MAX_IMAGES_EXCEEDED',
                    'error_message', 'An event can have a maximum of 3 images.'
                );
            END IF;

            -- Max 1 YouTube link
            IF v_youtube_count > 1 THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_MAX_YOUTUBE_EXCEEDED',
                    'error_message', 'An event can have a maximum of 1 YouTube video link.'
                );
            END IF;

            v_total_media := v_image_count + v_youtube_count;

            -- At least one Image or YouTube link required for CREATE or if contents passed
            IF p_action = 'CREATE' AND v_total_media = 0 THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_MEDIA_REQUIRED',
                    'error_message', 'At least one Image or YouTube link is required for the event.'
                );
            END IF;
        ELSIF p_action = 'CREATE' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_MEDIA_REQUIRED',
                'error_message', 'At least one Image or YouTube link is required for the event.'
            );
        END IF;

    END IF;

    RETURN jsonb_build_object(
        'is_valid', TRUE,
        'error_code', NULL,
        'error_message', NULL
    );
END;
$$;


--
-- Name: FUNCTION fn_validate_event(p_action character varying, p_org_id bigint, p_data jsonb, p_event_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_validate_event(p_action character varying, p_org_id bigint, p_data jsonb, p_event_id bigint) IS 'Multi-tenant business validation for events (dates, constraints, media quotas, tenant ownership).';


--
-- Name: fn_validate_section(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_section(p_action character varying, p_org_id bigint, p_data jsonb, p_section_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_class_id BIGINT;
    v_section_name VARCHAR(100);
    v_exists BOOLEAN;
    v_status VARCHAR(30);
    v_valid_statuses TEXT[] := ARRAY['Active', 'Inactive'];
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'error_message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -- 2. Validate Action
    IF p_action NOT IN ('CREATE', 'UPDATE', 'STATUS_UPDATE', 'DELETE') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Invalid action. Supported: CREATE, UPDATE, STATUS_UPDATE, DELETE.'
        );
    END IF;

    -- 3. Validation for CREATE
    IF p_action = 'CREATE' THEN
        v_class_id := (p_data->>'class_id')::BIGINT;
        IF v_class_id IS NULL OR v_class_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_ID_REQUIRED',
                'error_message', 'class_id is mandatory to create a section.'
            );
        END IF;

        -- Verify class exists and belongs to org
        SELECT EXISTS (
            SELECT 1 FROM school.class_master
            WHERE class_id = v_class_id
              AND org_id = p_org_id
              AND is_deleted = FALSE
        ) INTO v_exists;

        IF NOT v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_NOT_FOUND',
                'error_message', 'Parent class not found for this organization.'
            );
        END IF;

        v_section_name := TRIM(COALESCE(p_data->>'section_name', ''));
        IF v_section_name = '' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SECTION_NAME_REQUIRED',
                'error_message', 'Section Name is mandatory.'
            );
        END IF;

        -- Check section name uniqueness within class and org
        SELECT EXISTS (
            SELECT 1 FROM school.class_section
            WHERE org_id = p_org_id
              AND class_id = v_class_id
              AND LOWER(TRIM(section_name)) = LOWER(v_section_name)
              AND is_deleted = FALSE
        ) INTO v_exists;

        IF v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_DUPLICATE_SECTION_NAME',
                'error_message', 'A section named "' || v_section_name || '" already exists in this class.'
            );
        END IF;

    -- 4. Validation for UPDATE
    ELSIF p_action = 'UPDATE' THEN
        IF p_section_id IS NULL OR p_section_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SECTION_ID_REQUIRED',
                'error_message', 'Section ID is mandatory for update.'
            );
        END IF;

        -- Get class_id for section
        SELECT class_id INTO v_class_id
        FROM school.class_section
        WHERE class_section_id = p_section_id
          AND org_id = p_org_id
          AND is_deleted = FALSE;

        IF v_class_id IS NULL THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SECTION_NOT_FOUND',
                'error_message', 'Section record not found for this organization.'
            );
        END IF;

        v_section_name := TRIM(COALESCE(p_data->>'section_name', ''));
        IF v_section_name <> '' THEN
            SELECT EXISTS (
                SELECT 1 FROM school.class_section
                WHERE org_id = p_org_id
                  AND class_id = v_class_id
                  AND class_section_id <> p_section_id
                  AND LOWER(TRIM(section_name)) = LOWER(v_section_name)
                  AND is_deleted = FALSE
            ) INTO v_exists;

            IF v_exists THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_DUPLICATE_SECTION_NAME',
                    'error_message', 'Another section named "' || v_section_name || '" already exists in this class.'
                );
            END IF;
        END IF;

    -- 5. Validation for STATUS_UPDATE
    ELSIF p_action = 'STATUS_UPDATE' THEN
        v_status := TRIM(COALESCE(p_data->>'status', ''));
        IF v_status = '' OR NOT (v_status = ANY(v_valid_statuses)) THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_STATUS',
                'error_message', 'Valid status values are: Active, Inactive.'
            );
        END IF;

    -- 6. Validation for DELETE
    ELSIF p_action = 'DELETE' THEN
        IF p_section_id IS NULL OR p_section_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SECTION_ID_REQUIRED',
                'error_message', 'Section ID is mandatory for delete.'
            );
        END IF;
    END IF;

    RETURN jsonb_build_object('is_valid', TRUE);
END;
$$;


--
-- Name: fn_validate_session(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_session(p_action character varying, p_org_id bigint, p_data jsonb, p_session_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_class_id BIGINT;
    v_session_name VARCHAR(100);
    v_exists BOOLEAN;
    v_status VARCHAR(30);
    v_valid_statuses TEXT[] := ARRAY['Active', 'Inactive'];
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'error_message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -- 2. Validate Action
    IF p_action NOT IN ('CREATE', 'UPDATE', 'STATUS_UPDATE', 'DELETE') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Invalid action. Supported: CREATE, UPDATE, STATUS_UPDATE, DELETE.'
        );
    END IF;

    -- 3. Validation for CREATE
    IF p_action = 'CREATE' THEN
        v_class_id := (p_data->>'class_id')::BIGINT;
        IF v_class_id IS NULL OR v_class_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_ID_REQUIRED',
                'error_message', 'class_id is mandatory to create a session.'
            );
        END IF;

        -- Verify class exists and belongs to org
        SELECT EXISTS (
            SELECT 1 FROM school.class_master
            WHERE class_id = v_class_id
              AND org_id = p_org_id
              AND is_deleted = FALSE
        ) INTO v_exists;

        IF NOT v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_CLASS_NOT_FOUND',
                'error_message', 'Parent class not found for this organization.'
            );
        END IF;

        v_session_name := TRIM(COALESCE(p_data->>'session_name', ''));
        IF v_session_name = '' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SESSION_NAME_REQUIRED',
                'error_message', 'Session Name is mandatory.'
            );
        END IF;

        -- Check session name uniqueness within class and org
        SELECT EXISTS (
            SELECT 1 FROM school.class_session
            WHERE org_id = p_org_id
              AND class_id = v_class_id
              AND LOWER(TRIM(session_name)) = LOWER(v_session_name)
              AND is_deleted = FALSE
        ) INTO v_exists;

        IF v_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_DUPLICATE_SESSION_NAME',
                'error_message', 'A session named "' || v_session_name || '" already exists in this class.'
            );
        END IF;

    -- 4. Validation for UPDATE
    ELSIF p_action = 'UPDATE' THEN
        IF p_session_id IS NULL OR p_session_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SESSION_ID_REQUIRED',
                'error_message', 'Session ID is mandatory for update.'
            );
        END IF;

        -- Get class_id for session
        SELECT class_id INTO v_class_id
        FROM school.class_session
        WHERE class_session_id = p_session_id
          AND org_id = p_org_id
          AND is_deleted = FALSE;

        IF v_class_id IS NULL THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SESSION_NOT_FOUND',
                'error_message', 'Session record not found for this organization.'
            );
        END IF;

        v_session_name := TRIM(COALESCE(p_data->>'session_name', ''));
        IF v_session_name <> '' THEN
            SELECT EXISTS (
                SELECT 1 FROM school.class_session
                WHERE org_id = p_org_id
                  AND class_id = v_class_id
                  AND class_session_id <> p_session_id
                  AND LOWER(TRIM(session_name)) = LOWER(v_session_name)
                  AND is_deleted = FALSE
            ) INTO v_exists;

            IF v_exists THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_DUPLICATE_SESSION_NAME',
                    'error_message', 'Another session named "' || v_session_name || '" already exists in this class.'
                );
            END IF;
        END IF;

    -- 5. Validation for STATUS_UPDATE
    ELSIF p_action = 'STATUS_UPDATE' THEN
        v_status := TRIM(COALESCE(p_data->>'status', ''));
        IF v_status = '' OR NOT (v_status = ANY(v_valid_statuses)) THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_STATUS',
                'error_message', 'Valid status values are: Active, Inactive.'
            );
        END IF;

    -- 6. Validation for DELETE
    ELSIF p_action = 'DELETE' THEN
        IF p_session_id IS NULL OR p_session_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_SESSION_ID_REQUIRED',
                'error_message', 'Session ID is mandatory for delete.'
            );
        END IF;
    END IF;

    RETURN jsonb_build_object('is_valid', TRUE);
END;
$$;


--
-- Name: fn_validate_student(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_student(p_action character varying, p_org_id bigint, p_data jsonb, p_student_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_admission_id BIGINT;
    v_adm_status VARCHAR(50);
    v_adm_exists BOOLEAN;
    v_student_exists BOOLEAN;
    v_academic_year VARCHAR(20);
    v_class_id VARCHAR(50);
    v_section_id VARCHAR(30);
    v_roll_no VARCHAR(30);
    v_status VARCHAR(30);
    v_valid_statuses TEXT[] := ARRAY['Active', 'Inactive', 'Alumni', 'Suspended', 'Transferred', 'Withdrawn'];
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'error_message', 'Organization ID (org_id) is mandatory and must be a positive integer.'
        );
    END IF;

    -- 2. Validate Action Name
    IF p_action NOT IN ('IMPORT', 'UPDATE', 'STATUS_UPDATE', 'DELETE') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Invalid action specified. Supported actions: IMPORT, UPDATE, STATUS_UPDATE, DELETE.'
        );
    END IF;

    -- =========================================================================
    -- VALIDATION RULE SET 1: IMPORT STUDENT FROM APPROVED ADMISSION
    -- =========================================================================
    IF p_action = 'IMPORT' THEN
        v_admission_id := (COALESCE(p_data->>'admission_id', p_data->>'id'))::BIGINT;

        IF v_admission_id IS NULL OR v_admission_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_MISSING_ADMISSION_ID',
                'error_message', 'admission_id is mandatory for importing a student.'
            );
        END IF;

        -- Step A: Verify admission exists for this tenant
        SELECT 
            TRUE, 
            UPPER(TRIM(admission_status))
        INTO 
            v_adm_exists, 
            v_adm_status
        FROM school.admission_application
        WHERE id = v_admission_id
          AND org_id = p_org_id
          AND is_deleted = FALSE;

        IF v_adm_exists IS NULL OR NOT v_adm_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ADMISSION_NOT_FOUND',
                'error_message', 'Admission application record #' || v_admission_id || ' was not found for this organization.'
            );
        END IF;

        -- Step B: Verify admission status is APPROVED
        IF v_adm_status NOT IN ('APPROVED') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ADMISSION_NOT_APPROVED',
                'error_message', 'Only approved admissions can be imported into Student Master. Current application status is: ' || COALESCE(v_adm_status, 'UNKNOWN')
            );
        END IF;

        -- Step C: Verify one-to-one uniqueness (Admission not already imported)
        SELECT EXISTS (
            SELECT 1
            FROM school.student_master
            WHERE org_id = p_org_id
              AND admission_id = v_admission_id
              AND is_deleted = FALSE
        ) INTO v_student_exists;

        IF v_student_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_STUDENT_ALREADY_EXISTS',
                'error_message', 'A student record has already been created for admission application #' || v_admission_id || '.'
            );
        END IF;

    -- =========================================================================
    -- VALIDATION RULE SET 2: UPDATE STUDENT ACADEMIC INFO
    -- =========================================================================
    ELSIF p_action = 'UPDATE' THEN
        IF p_student_id IS NULL OR p_student_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_MISSING_STUDENT_ID',
                'error_message', 'student_id is required for updating student record.'
            );
        END IF;

        SELECT EXISTS (
            SELECT 1
            FROM school.student_master
            WHERE student_id = p_student_id
              AND org_id = p_org_id
              AND is_deleted = FALSE
        ) INTO v_student_exists;

        IF NOT v_student_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_STUDENT_NOT_FOUND',
                'error_message', 'Student record #' || p_student_id || ' was not found.'
            );
        END IF;

        -- Check duplicate roll number if provided
        v_roll_no := TRIM(p_data->>'roll_no');
        v_class_id := TRIM(p_data->>'class_id');
        v_section_id := TRIM(p_data->>'section_id');
        v_academic_year := TRIM(p_data->>'academic_year');

        IF v_roll_no IS NOT NULL AND v_roll_no <> '' AND v_class_id IS NOT NULL AND v_class_id <> '' THEN
            IF EXISTS (
                SELECT 1
                FROM school.student_master
                WHERE org_id = p_org_id
                  AND class_id = v_class_id
                  AND COALESCE(section_id, '') = COALESCE(v_section_id, '')
                  AND academic_year = COALESCE(v_academic_year, academic_year)
                  AND roll_no = v_roll_no
                  AND student_id <> p_student_id
                  AND is_deleted = FALSE
            ) THEN
                RETURN jsonb_build_object(
                    'is_valid', FALSE,
                    'error_code', 'ERR_DUPLICATE_ROLL_NO',
                    'error_message', 'Roll number ' || v_roll_no || ' is already assigned to another student in class ' || v_class_id || '.'
                );
            END IF;
        END IF;

    -- =========================================================================
    -- VALIDATION RULE SET 3: STATUS UPDATE
    -- =========================================================================
    ELSIF p_action = 'STATUS_UPDATE' THEN
        IF p_student_id IS NULL OR p_student_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_MISSING_STUDENT_ID',
                'error_message', 'student_id is required for updating student status.'
            );
        END IF;

        v_status := TRIM(COALESCE(p_data->>'student_status', p_data->>'status'));

        IF v_status IS NULL OR v_status = '' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_MISSING_STATUS',
                'error_message', 'New status is required.'
            );
        END IF;

        SELECT EXISTS (
            SELECT 1
            FROM school.student_master
            WHERE student_id = p_student_id
              AND org_id = p_org_id
              AND is_deleted = FALSE
        ) INTO v_student_exists;

        IF NOT v_student_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_STUDENT_NOT_FOUND',
                'error_message', 'Student record #' || p_student_id || ' was not found.'
            );
        END IF;

    -- =========================================================================
    -- VALIDATION RULE SET 4: DELETE (SOFT DELETE)
    -- =========================================================================
    ELSIF p_action = 'DELETE' THEN
        IF p_student_id IS NULL OR p_student_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_MISSING_STUDENT_ID',
                'error_message', 'student_id is required for deleting a student record.'
            );
        END IF;

        SELECT EXISTS (
            SELECT 1
            FROM school.student_master
            WHERE student_id = p_student_id
              AND org_id = p_org_id
              AND is_deleted = FALSE
        ) INTO v_student_exists;

        IF NOT v_student_exists THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_STUDENT_NOT_FOUND',
                'error_message', 'Student record #' || p_student_id || ' was not found or already deleted.'
            );
        END IF;
    END IF;

    -- All checks passed
    RETURN jsonb_build_object('is_valid', TRUE);
END;
$$;


--
-- Name: FUNCTION fn_validate_student(p_action character varying, p_org_id bigint, p_data jsonb, p_student_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_validate_student(p_action character varying, p_org_id bigint, p_data jsonb, p_student_id bigint) IS 'Multi-tenant business validation function for Student Module operations.';


--
-- Name: fn_validate_teacher(character varying, bigint, jsonb, bigint); Type: FUNCTION; Schema: school; Owner: -
--

CREATE FUNCTION school.fn_validate_teacher(p_action character varying, p_org_id bigint, p_data jsonb, p_id bigint DEFAULT NULL::bigint) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    AS $$
DECLARE
    v_first_name VARCHAR(100);
    v_last_name VARCHAR(100);
    v_dob DATE;
    v_gender VARCHAR(20);
    v_email VARCHAR(150);
    v_phone VARCHAR(20);
    v_department VARCHAR(100);
    v_designation VARCHAR(100);
    v_employee_number VARCHAR(50);
    v_status VARCHAR(50);
    v_existing_org_id BIGINT;
    v_existing_status VARCHAR(50);
BEGIN
    -- Rule 1: Validate Tenant Organization Presence
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'error_message', 'Organization ID (Tenant) is mandatory and must be valid.'
        );
    END IF;

    -- Rule 2: Validate Action Parameter
    IF p_action NOT IN ('CREATE', 'UPDATE', 'DELETE', 'STATUS_UPDATE') THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'error_message', 'Action must be one of: CREATE, UPDATE, DELETE, STATUS_UPDATE.'
        );
    END IF;

    -- Rule 3: Validate Action-Specific Identity & Tenant Isolation Requirements
    IF p_action IN ('UPDATE', 'DELETE', 'STATUS_UPDATE') THEN
        IF p_id IS NULL OR p_id <= 0 THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_ID_REQUIRED',
                'error_message', 'Teacher ID is required for UPDATE, DELETE, or STATUS_UPDATE actions.'
            );
        END IF;

        -- Verify Record Existence & Tenant Ownership
        SELECT org_id, status
        INTO v_existing_org_id, v_existing_status
        FROM school.teacher_details
        WHERE teacher_id = p_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_RECORD_NOT_FOUND',
                'error_message', 'Teacher record not found or has been deleted.'
            );
        END IF;

        IF v_existing_org_id <> p_org_id THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_TENANT_VIOLATION',
                'error_message', 'Cross-tenant access prohibited. Record does not belong to specified organization.'
            );
        END IF;
    END IF;

    -- Soft DELETE action payload bypass
    IF p_action = 'DELETE' THEN
        RETURN jsonb_build_object('is_valid', TRUE);
    END IF;

    -- Rule 4: Validate Status for STATUS_UPDATE
    IF p_action = 'STATUS_UPDATE' THEN
        v_status := TRIM(COALESCE(p_data->>'status', p_data->>'teacher_status'));
        
        IF v_status IS NULL OR v_status = '' THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_STATUS_REQUIRED',
                'error_message', 'New status is required for STATUS_UPDATE action.'
            );
        END IF;

        IF UPPER(v_status) NOT IN ('ACTIVE', 'INACTIVE', 'ON LEAVE', 'RESIGNED', 'TERMINATED', 'SUSPENDED') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_STATUS',
                'error_message', 'Invalid teacher status specified: ' || v_status
            );
        END IF;

        RETURN jsonb_build_object('is_valid', TRUE);
    END IF;

    -- Rule 5: Payload Mandatory Fields Check for CREATE & UPDATE
    v_first_name      := TRIM(p_data->>'first_name');
    v_last_name       := TRIM(p_data->>'last_name');
    v_gender          := TRIM(p_data->>'gender');
    v_email           := LOWER(TRIM(p_data->>'email'));
    v_phone           := TRIM(p_data->>'phone');
    v_department      := TRIM(p_data->>'department');
    v_designation     := TRIM(p_data->>'designation');
    v_employee_number := TRIM(p_data->>'employee_number');

    IF p_data->>'date_of_birth' IS NOT NULL AND p_data->>'date_of_birth' <> '' THEN
        v_dob := (p_data->>'date_of_birth')::DATE;
    ELSIF p_data->>'dob' IS NOT NULL AND p_data->>'dob' <> '' THEN
        v_dob := (p_data->>'dob')::DATE;
    END IF;

    IF v_first_name IS NULL OR v_first_name = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_FIRST_NAME', 'error_message', 'First name is required.');
    END IF;

    IF v_last_name IS NULL OR v_last_name = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_LAST_NAME', 'error_message', 'Last name is required.');
    END IF;

    IF v_dob IS NULL THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_DOB', 'error_message', 'Date of birth is required.');
    END IF;

    IF v_gender IS NULL OR v_gender = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_GENDER', 'error_message', 'Gender is required.');
    END IF;

    IF v_email IS NULL OR v_email = '' OR v_email NOT LIKE '%@%.%' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_INVALID_EMAIL', 'error_message', 'Valid email address is required.');
    END IF;

    IF v_phone IS NULL OR v_phone = '' OR LENGTH(REGEXP_REPLACE(v_phone, '[^0-9]', '', 'g')) < 10 THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_INVALID_PHONE', 'error_message', 'Valid 10-digit phone number is required.');
    END IF;

    IF v_department IS NULL OR v_department = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_DEPARTMENT', 'error_message', 'Department is required.');
    END IF;

    IF v_designation IS NULL OR v_designation = '' THEN
        RETURN jsonb_build_object('is_valid', FALSE, 'error_code', 'ERR_MISSING_DESIGNATION', 'error_message', 'Designation is required.');
    END IF;

    -- Rule 6: Duplicate Email Check (Tenant Isolated)
    IF EXISTS (
        SELECT 1 
        FROM school.teacher_details
        WHERE org_id = p_org_id
          AND LOWER(email) = v_email
          AND is_deleted = FALSE
          AND (p_action = 'CREATE' OR teacher_id <> p_id)
    ) THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_DUPLICATE_EMAIL',
            'error_message', 'A teacher with email (' || v_email || ') already exists for this organization.'
        );
    END IF;

    -- Rule 7: Duplicate Phone Check (Tenant Isolated)
    IF EXISTS (
        SELECT 1 
        FROM school.teacher_details
        WHERE org_id = p_org_id
          AND phone = v_phone
          AND is_deleted = FALSE
          AND (p_action = 'CREATE' OR teacher_id <> p_id)
    ) THEN
        RETURN jsonb_build_object(
            'is_valid', FALSE,
            'error_code', 'ERR_DUPLICATE_PHONE',
            'error_message', 'A teacher with phone (' || v_phone || ') already exists for this organization.'
        );
    END IF;

    -- Rule 8: Duplicate Employee Number Check (Tenant Isolated)
    IF v_employee_number IS NOT NULL AND v_employee_number <> '' THEN
        IF EXISTS (
            SELECT 1 
            FROM school.teacher_employment e
            JOIN school.teacher_details d ON d.teacher_id = e.teacher_id
            WHERE e.org_id = p_org_id
              AND e.employee_number = v_employee_number
              AND d.is_deleted = FALSE
              AND (p_action = 'CREATE' OR e.teacher_id <> p_id)
        ) THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_DUPLICATE_EMP_NO',
                'error_message', 'A teacher with employee number (' || v_employee_number || ') already exists for this organization.'
            );
        END IF;
    END IF;

    -- Rule 9: Validate Role / User Type (Only ADMIN and TEACHER allowed)
    IF p_data ? 'role' AND TRIM(p_data->>'role') <> '' THEN
        IF UPPER(TRIM(p_data->>'role')) NOT IN ('ADMIN', 'TEACHER') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_ROLE',
                'error_message', 'Invalid role: ' || (p_data->>'role') || '. Only ADMIN and TEACHER roles are allowed.'
            );
        END IF;
    END IF;

    IF p_data ? 'user_type' AND TRIM(p_data->>'user_type') <> '' THEN
        IF UPPER(TRIM(p_data->>'user_type')) NOT IN ('ADMIN', 'TEACHER') THEN
            RETURN jsonb_build_object(
                'is_valid', FALSE,
                'error_code', 'ERR_INVALID_USER_TYPE',
                'error_message', 'Invalid user_type: ' || (p_data->>'user_type') || '. Only ADMIN and TEACHER are allowed.'
            );
        END IF;
    END IF;

    -- All Validations Passed
    RETURN jsonb_build_object('is_valid', TRUE);
END;
$$;


--
-- Name: FUNCTION fn_validate_teacher(p_action character varying, p_org_id bigint, p_data jsonb, p_id bigint); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON FUNCTION school.fn_validate_teacher(p_action character varying, p_org_id bigint, p_data jsonb, p_id bigint) IS 'Validates teacher request payload, mandatory fields, status transitions, tenant isolation, and duplicate business rules.';


--
-- Name: sp_create_event(bigint, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_create_event(IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation JSONB;
    v_event_id BIGINT;
    v_media JSONB;
    v_order INT := 1;
    v_thumbnail TEXT := NULL;
    v_first_image_url TEXT := NULL;
    v_created_record JSONB;
BEGIN
    -- 1. Business Validation
    v_validation := school.fn_validate_event('CREATE', p_org_id, p_data, NULL);
    IF NOT (v_validation->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation->>'error_code',
            'message', v_validation->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- Extract explicit thumbnail or derive from first image
    v_thumbnail := NULLIF(TRIM(p_data->>'thumbnail_image_url'), '');

    IF v_thumbnail IS NULL AND p_data ? 'contents' THEN
        FOR v_media IN SELECT * FROM jsonb_array_elements(p_data->'contents')
        LOOP
            IF UPPER(TRIM(v_media->>'content_type')) = 'IMAGE' AND v_first_image_url IS NULL THEN
                v_first_image_url := TRIM(v_media->>'content_url');
            END IF;
        END LOOP;
        v_thumbnail := v_first_image_url;
    END IF;

    -- 2. Insert Event Master Record
    INSERT INTO school.event_master (
        org_id,
        event_title,
        event_short_description,
        event_description,
        event_type,
        event_status,
        publish_status,
        event_start_date,
        event_end_date,
        thumbnail_image_url,
        created_by,
        updated_by,
        created_at,
        updated_at,
        is_deleted
    ) VALUES (
        p_org_id,
        TRIM(p_data->>'event_title'),
        NULLIF(TRIM(p_data->>'event_short_description'), ''),
        NULLIF(TRIM(p_data->>'event_description'), ''),
        UPPER(TRIM(COALESCE(p_data->>'event_type', 'OTHER'))),
        UPPER(TRIM(COALESCE(p_data->>'event_status', 'UPCOMING'))),
        UPPER(TRIM(COALESCE(p_data->>'publish_status', 'DRAFT'))),
        (p_data->>'event_start_date')::TIMESTAMP,
        CASE 
            WHEN p_data->>'event_end_date' IS NOT NULL AND TRIM(p_data->>'event_end_date') <> '' 
            THEN (p_data->>'event_end_date')::TIMESTAMP 
            ELSE NULL 
        END,
        v_thumbnail,
        p_user_id,
        p_user_id,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP,
        FALSE
    )
    RETURNING event_id INTO v_event_id;

    -- 3. Insert Media Contents
    IF p_data ? 'contents' AND jsonb_typeof(p_data->'contents') = 'array' THEN
        FOR v_media IN SELECT * FROM jsonb_array_elements(p_data->'contents')
        LOOP
            INSERT INTO school.event_content (
                org_id,
                event_id,
                content_type,
                content_url,
                file_name,
                display_order,
                created_by,
                created_at,
                is_deleted
            ) VALUES (
                p_org_id,
                v_event_id,
                UPPER(TRIM(v_media->>'content_type')),
                TRIM(v_media->>'content_url'),
                NULLIF(TRIM(v_media->>'file_name'), ''),
                COALESCE((v_media->>'display_order')::INT, v_order),
                p_user_id,
                CURRENT_TIMESTAMP,
                FALSE
            );
            v_order := v_order + 1;
        END LOOP;
    END IF;

    -- 4. Retrieve Created Event with Contents
    SELECT to_jsonb(e) || jsonb_build_object(
        'contents', COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'event_content_id', c.event_content_id,
                        'org_id', c.org_id,
                        'event_id', c.event_id,
                        'content_type', c.content_type,
                        'content_url', c.content_url,
                        'file_name', c.file_name,
                        'display_order', c.display_order,
                        'created_at', c.created_at
                    ) ORDER BY c.display_order ASC, c.event_content_id ASC
                )
                FROM school.event_content c
                WHERE c.event_id = e.event_id AND c.org_id = e.org_id AND c.is_deleted = FALSE
            ), '[]'::jsonb
        )
    )
    INTO v_created_record
    FROM school.event_master e
    WHERE e.event_id = v_event_id AND e.org_id = p_org_id AND e.is_deleted = FALSE;

    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Event created successfully.',
        'data', v_created_record,
        'timestamp', CURRENT_TIMESTAMP
    );

EXCEPTION
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DATABASE',
            'message', SQLERRM,
            'detail', SQLSTATE,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_create_event(IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_create_event(IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb) IS 'Creates a new event with up to 3 images and 1 YouTube link within tenant org_id.';


--
-- Name: sp_create_mobile_user(bigint, character varying, bigint, character varying, character varying, character varying, text, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_create_mobile_user(IN p_org_id bigint, IN p_user_type character varying, IN p_teacher_id bigint, IN p_parent_name character varying, IN p_email character varying, IN p_phone_number character varying, IN p_password_hash text, IN p_mapped_student_ids jsonb, IN p_created_by bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_clean_email       VARCHAR;
    v_clean_phone       VARCHAR;
    v_type              VARCHAR;
    v_new_id            BIGINT;
    v_existing_count    INT;
BEGIN
    v_type := UPPER(TRIM(p_user_type));
    v_clean_email := LOWER(TRIM(p_email));
    v_clean_phone := TRIM(p_phone_number);

    -- 1. Common Validations
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'org_id is mandatory.');
        RETURN;
    END IF;

    IF v_type NOT IN ('TEACHER', 'PARENT') THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'user_type must be TEACHER or PARENT.');
        RETURN;
    END IF;

    IF v_clean_email IS NULL OR v_clean_email = '' THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'email is required.');
        RETURN;
    END IF;

    IF v_clean_phone IS NULL OR v_clean_phone = '' THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'phone_number is required.');
        RETURN;
    END IF;

    IF p_password_hash IS NULL OR p_password_hash = '' THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'password_hash is required.');
        RETURN;
    END IF;

    -- Check unique email within same org
    SELECT COUNT(*) INTO v_existing_count
    FROM school.mobile_user_credentials
    WHERE org_id = p_org_id AND LOWER(email) = v_clean_email;

    IF v_existing_count > 0 THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'Email already exists within this organization.');
        RETURN;
    END IF;

    -- Check unique phone number within same org
    SELECT COUNT(*) INTO v_existing_count
    FROM school.mobile_user_credentials
    WHERE org_id = p_org_id AND phone_number = v_clean_phone;

    IF v_existing_count > 0 THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'Phone number already exists within this organization.');
        RETURN;
    END IF;

    -- 2. Teacher-specific Validations
    IF v_type = 'TEACHER' THEN
        IF p_teacher_id IS NULL OR p_teacher_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'message', 'teacher_id is required for Teacher login.');
            RETURN;
        END IF;

        -- Verify teacher exists in teacher_details for same org
        IF NOT EXISTS (
            SELECT 1 FROM school.teacher_details
            WHERE teacher_id = p_teacher_id AND org_id = p_org_id
        ) THEN
            p_response := jsonb_build_object('success', FALSE, 'message', 'Teacher record not found in teacher_details for this organization.');
            RETURN;
        END IF;

        -- Ensure one teacher_id can be mapped to only one teacher login
        IF EXISTS (
            SELECT 1 FROM school.mobile_user_credentials
            WHERE org_id = p_org_id AND teacher_id = p_teacher_id
        ) THEN
            p_response := jsonb_build_object('success', FALSE, 'message', 'A mobile login credential already exists for this teacher.');
            RETURN;
        END IF;

        INSERT INTO school.mobile_user_credentials (
            org_id, user_type, teacher_id, email, phone_number, password_hash, status, created_by
        ) VALUES (
            p_org_id, 'TEACHER', p_teacher_id, v_clean_email, v_clean_phone, p_password_hash, 'ACTIVE', p_created_by
        ) RETURNING id INTO v_new_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Teacher mobile login created successfully.',
            'id', v_new_id,
            'user_type', 'TEACHER',
            'teacher_id', p_teacher_id,
            'org_id', p_org_id
        );
        RETURN;
    END IF;

    -- 3. Parent-specific Validations
    IF v_type = 'PARENT' THEN
        IF p_parent_name IS NULL OR TRIM(p_parent_name) = '' THEN
            p_response := jsonb_build_object('success', FALSE, 'message', 'parent_name is required for Parent login.');
            RETURN;
        END IF;

        IF p_mapped_student_ids IS NULL OR jsonb_array_length(p_mapped_student_ids) = 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'message', 'At least one student_id must be mapped for Parent login.');
            RETURN;
        END IF;

        INSERT INTO school.mobile_user_credentials (
            org_id, user_type, parent_name, email, phone_number, password_hash, mapped_student_ids, status, created_by
        ) VALUES (
            p_org_id, 'PARENT', TRIM(p_parent_name), v_clean_email, v_clean_phone, p_password_hash, p_mapped_student_ids, 'ACTIVE', p_created_by
        ) RETURNING id INTO v_new_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Parent mobile login created successfully.',
            'id', v_new_id,
            'user_type', 'PARENT',
            'parent_name', TRIM(p_parent_name),
            'org_id', p_org_id
        );
        RETURN;
    END IF;
END;
$$;


--
-- Name: sp_delete_event(bigint, bigint, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_delete_event(IN p_event_id bigint, IN p_org_id bigint, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation JSONB;
BEGIN
    -- 1. Business Validation
    v_validation := school.fn_validate_event('DELETE', p_org_id, NULL, p_event_id);
    IF NOT (v_validation->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation->>'error_code',
            'message', v_validation->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- 2. Soft-Delete Event Master
    UPDATE school.event_master
    SET
        is_deleted   = TRUE,
        event_status = 'CANCELLED',
        deleted_by   = p_user_id,
        deleted_at   = CURRENT_TIMESTAMP,
        updated_by   = p_user_id,
        updated_at   = CURRENT_TIMESTAMP
    WHERE event_id = p_event_id
      AND org_id = p_org_id
      AND is_deleted = FALSE;

    -- 3. Soft-Delete Event Contents
    UPDATE school.event_content
    SET
        is_deleted = TRUE
    WHERE event_id = p_event_id
      AND org_id = p_org_id;

    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Event successfully deleted.',
        'data', jsonb_build_object(
            'event_id', p_event_id,
            'org_id', p_org_id,
            'is_deleted', TRUE
        ),
        'timestamp', CURRENT_TIMESTAMP
    );

EXCEPTION
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DATABASE',
            'message', SQLERRM,
            'detail', SQLSTATE,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_delete_event(IN p_event_id bigint, IN p_org_id bigint, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_delete_event(IN p_event_id bigint, IN p_org_id bigint, IN p_user_id bigint, OUT p_response jsonb) IS 'Soft-deletes event and associated contents within tenant org_id.';


--
-- Name: sp_get_dashboard_events(bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_get_dashboard_events(IN p_org_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_data JSONB;
BEGIN
    -- 1. Tenant Check
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (Tenant) is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- 2. Fetch Latest 2 Published Upcoming Events
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'event_id', e.event_id,
                'org_id', e.org_id,
                'event_title', e.event_title,
                'event_short_description', e.event_short_description,
                'event_type', e.event_type,
                'event_status', e.event_status,
                'publish_status', e.publish_status,
                'event_start_date', e.event_start_date,
                'event_end_date', e.event_end_date,
                'thumbnail_image_url', e.thumbnail_image_url,
                'created_at', e.created_at
            ) ORDER BY e.event_start_date ASC
        ), '[]'::jsonb
    )
    INTO v_data
    FROM (
        SELECT *
        FROM school.event_master
        WHERE org_id = p_org_id
          AND is_deleted = FALSE
          AND publish_status = 'PUBLISHED'
          AND event_status = 'UPCOMING'
        ORDER BY event_start_date ASC
        LIMIT 2
    ) e;

    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Dashboard latest upcoming events retrieved.',
        'data', v_data,
        'timestamp', CURRENT_TIMESTAMP
    );

EXCEPTION
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DATABASE',
            'message', SQLERRM,
            'detail', SQLSTATE,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_get_dashboard_events(IN p_org_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_get_dashboard_events(IN p_org_id bigint, OUT p_response jsonb) IS 'Fetches latest 2 published upcoming events for dashboard widget within tenant org_id.';


--
-- Name: sp_get_event(bigint, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_get_event(IN p_event_id bigint, IN p_org_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_record JSONB;
BEGIN
    -- 1. Tenant Check
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (Tenant) is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    IF p_event_id IS NULL OR p_event_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_EVENT_ID_REQUIRED',
            'message', 'Event ID is required.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- 2. Fetch Record with Contents
    SELECT to_jsonb(e) || jsonb_build_object(
        'contents', COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'event_content_id', c.event_content_id,
                        'org_id', c.org_id,
                        'event_id', c.event_id,
                        'content_type', c.content_type,
                        'content_url', c.content_url,
                        'file_name', c.file_name,
                        'display_order', c.display_order,
                        'created_at', c.created_at
                    ) ORDER BY c.display_order ASC, c.event_content_id ASC
                )
                FROM school.event_content c
                WHERE c.event_id = e.event_id AND c.org_id = e.org_id AND c.is_deleted = FALSE
            ), '[]'::jsonb
        )
    )
    INTO v_record
    FROM school.event_master e
    WHERE e.event_id = p_event_id AND e.org_id = p_org_id AND e.is_deleted = FALSE;

    IF v_record IS NULL THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_RECORD_NOT_FOUND',
            'message', 'Event record not found or does not belong to this organization.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Event retrieved successfully.',
        'data', v_record,
        'timestamp', CURRENT_TIMESTAMP
    );

EXCEPTION
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DATABASE',
            'message', SQLERRM,
            'detail', SQLSTATE,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_get_event(IN p_event_id bigint, IN p_org_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_get_event(IN p_event_id bigint, IN p_org_id bigint, OUT p_response jsonb) IS 'Retrieves single event details with attachments for tenant org_id.';


--
-- Name: sp_import_student_from_admission(bigint, bigint, character varying, character varying, character varying, character varying, bigint, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_import_student_from_admission(IN p_org_id bigint, IN p_admission_id bigint, IN p_class_id character varying DEFAULT NULL::character varying, IN p_section_id character varying DEFAULT NULL::character varying, IN p_roll_no character varying DEFAULT NULL::character varying, IN p_academic_year character varying DEFAULT NULL::character varying, IN p_user_id bigint DEFAULT 0, INOUT p_response jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation_res JSONB;
    v_student_id BIGINT;
    v_student_code VARCHAR(30);
    v_registration_no VARCHAR(50);
    v_adm_class VARCHAR(50);
    v_adm_section VARCHAR(30);
    v_adm_year VARCHAR(20);
    v_target_class VARCHAR(50);
    v_target_section VARCHAR(30);
    v_target_year VARCHAR(20);
    v_target_roll VARCHAR(30);
BEGIN
    -- 1. Validate Business Rules via centralized validation function
    v_validation_res := school.fn_validate_student(
        'IMPORT', 
        p_org_id, 
        jsonb_build_object('admission_id', p_admission_id), 
        NULL
    );

    IF NOT (v_validation_res->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation_res->>'error_code',
            'message', v_validation_res->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- 2. Fetch admission baseline academic details
    SELECT 
        admission_class,
        section,
        academic_year
    INTO 
        v_adm_class,
        v_adm_section,
        v_adm_year
    FROM school.admission_application
    WHERE id = p_admission_id
      AND org_id = p_org_id;

    -- Merge incoming overrides with admission baseline
    v_target_class := COALESCE(NULLIF(TRIM(p_class_id), ''), v_adm_class, 'Class 1');
    v_target_section := COALESCE(NULLIF(TRIM(p_section_id), ''), v_adm_section);
    v_target_year := COALESCE(NULLIF(TRIM(p_academic_year), ''), v_adm_year, TO_CHAR(CURRENT_DATE, 'YYYY') || '-' || (TO_CHAR(CURRENT_DATE, 'YY')::INT + 1)::TEXT);
    v_target_roll := NULLIF(TRIM(p_roll_no), '');

    -- 3. Generate Sequential Identifiers
    v_student_code := school.fn_generate_student_code(p_org_id);
    v_registration_no := school.fn_generate_registration_no(p_org_id, v_target_year);

    -- 4. Insert into school.student_master
    INSERT INTO school.student_master (
        org_id,
        admission_id,
        student_code,
        registration_no,
        roll_no,
        emis_no,
        academic_year,
        class_id,
        section_id,
        student_status,
        admission_imported_at,
        is_active,
        created_by,
        created_at,
        updated_by,
        updated_at,
        is_deleted
    ) VALUES (
        p_org_id,
        p_admission_id,
        v_student_code,
        v_registration_no,
        v_target_roll,
        NULL,
        v_target_year,
        v_target_class,
        v_target_section,
        'Active',
        CURRENT_TIMESTAMP,
        TRUE,
        p_user_id,
        CURRENT_TIMESTAMP,
        p_user_id,
        CURRENT_TIMESTAMP,
        FALSE
    )
    RETURNING student_id INTO v_student_id;

    -- 5. Return Complete Profile using fn_get_student
    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Student imported and enrolled successfully from approved admission application.',
        'data', (school.fn_get_student(p_org_id, v_student_id))->'data',
        'timestamp', CURRENT_TIMESTAMP
    );

EXCEPTION
    WHEN unique_violation THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DUPLICATE_STUDENT',
            'message', 'A student record with this admission mapping or registration number already exists.',
            'timestamp', CURRENT_TIMESTAMP
        );
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DB',
            'message', 'Database error occurred during student import: ' || SQLERRM,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_import_student_from_admission(IN p_org_id bigint, IN p_admission_id bigint, IN p_class_id character varying, IN p_section_id character varying, IN p_roll_no character varying, IN p_academic_year character varying, IN p_user_id bigint, INOUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_import_student_from_admission(IN p_org_id bigint, IN p_admission_id bigint, IN p_class_id character varying, IN p_section_id character varying, IN p_roll_no character varying, IN p_academic_year character varying, IN p_user_id bigint, INOUT p_response jsonb) IS 'Imports an approved admission application into student_master, generating student_code and registration_no.';


--
-- Name: sp_list_events(bigint, character varying, character varying, character varying, character varying, timestamp without time zone, timestamp without time zone, integer, integer, character varying, character varying, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_list_events(IN p_org_id bigint, IN p_search character varying DEFAULT NULL::character varying, IN p_event_type character varying DEFAULT NULL::character varying, IN p_event_status character varying DEFAULT NULL::character varying, IN p_publish_status character varying DEFAULT NULL::character varying, IN p_start_date_from timestamp without time zone DEFAULT NULL::timestamp without time zone, IN p_start_date_to timestamp without time zone DEFAULT NULL::timestamp without time zone, IN p_page integer DEFAULT 1, IN p_limit integer DEFAULT 10, IN p_sort_by character varying DEFAULT 'event_start_date'::character varying, IN p_sort_order character varying DEFAULT 'DESC'::character varying, INOUT p_response jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_offset INT;
    v_total_records INT := 0;
    v_total_pages INT := 0;
    v_data JSONB;
BEGIN
    -- 1. Tenant Check
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'Organization ID (Tenant) is mandatory.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- Standardize pagination & inputs
    IF p_page IS NULL OR p_page < 1 THEN p_page := 1; END IF;
    IF p_limit IS NULL OR p_limit < 1 THEN p_limit := 10; END IF;
    IF p_limit > 100 THEN p_limit := 100; END IF;
    v_offset := (p_page - 1) * p_limit;

    p_search := TRIM(p_search); IF p_search = '' THEN p_search := NULL; END IF;
    p_event_type := UPPER(TRIM(p_event_type)); IF p_event_type = '' THEN p_event_type := NULL; END IF;
    p_event_status := UPPER(TRIM(p_event_status)); IF p_event_status = '' THEN p_event_status := NULL; END IF;
    p_publish_status := UPPER(TRIM(p_publish_status)); IF p_publish_status = '' THEN p_publish_status := NULL; END IF;
    p_sort_by := LOWER(TRIM(COALESCE(p_sort_by, 'event_start_date')));
    p_sort_order := UPPER(TRIM(COALESCE(p_sort_order, 'DESC')));

    -- 2. Count Total Records Matching Filters
    SELECT COUNT(*)
    INTO v_total_records
    FROM school.event_master e
    WHERE e.org_id = p_org_id
      AND e.is_deleted = FALSE
      AND (p_event_type IS NULL OR e.event_type = p_event_type)
      AND (p_event_status IS NULL OR e.event_status = p_event_status)
      AND (p_publish_status IS NULL OR e.publish_status = p_publish_status)
      AND (p_start_date_from IS NULL OR e.event_start_date >= p_start_date_from)
      AND (p_start_date_to IS NULL OR e.event_start_date <= p_start_date_to)
      AND (
          p_search IS NULL OR
          e.event_title ILIKE '%' || p_search || '%' OR
          e.event_short_description ILIKE '%' || p_search || '%' OR
          e.event_description ILIKE '%' || p_search || '%'
      );

    v_total_pages := CEIL(v_total_records::DECIMAL / p_limit::DECIMAL);

    -- 3. Fetch Paginated Records with Contents
    SELECT COALESCE(
        jsonb_agg(
            to_jsonb(sub) || jsonb_build_object(
                'contents', COALESCE(
                    (
                        SELECT jsonb_agg(
                            jsonb_build_object(
                                'event_content_id', c.event_content_id,
                                'org_id', c.org_id,
                                'event_id', c.event_id,
                                'content_type', c.content_type,
                                'content_url', c.content_url,
                                'file_name', c.file_name,
                                'display_order', c.display_order
                            ) ORDER BY c.display_order ASC, c.event_content_id ASC
                        )
                        FROM school.event_content c
                        WHERE c.event_id = sub.event_id AND c.org_id = sub.org_id AND c.is_deleted = FALSE
                    ), '[]'::jsonb
                )
            )
        ), '[]'::jsonb
    )
    INTO v_data
    FROM (
        SELECT e.*
        FROM school.event_master e
        WHERE e.org_id = p_org_id
          AND e.is_deleted = FALSE
          AND (p_event_type IS NULL OR e.event_type = p_event_type)
          AND (p_event_status IS NULL OR e.event_status = p_event_status)
          AND (p_publish_status IS NULL OR e.publish_status = p_publish_status)
          AND (p_start_date_from IS NULL OR e.event_start_date >= p_start_date_from)
          AND (p_start_date_to IS NULL OR e.event_start_date <= p_start_date_to)
          AND (
              p_search IS NULL OR
              e.event_title ILIKE '%' || p_search || '%' OR
              e.event_short_description ILIKE '%' || p_search || '%' OR
              e.event_description ILIKE '%' || p_search || '%'
          )
        ORDER BY
            CASE WHEN p_sort_by = 'event_title' AND p_sort_order = 'ASC' THEN e.event_title END ASC,
            CASE WHEN p_sort_by = 'event_title' AND p_sort_order = 'DESC' THEN e.event_title END DESC,
            CASE WHEN p_sort_by = 'event_start_date' AND p_sort_order = 'ASC' THEN e.event_start_date END ASC,
            CASE WHEN p_sort_by = 'event_start_date' AND p_sort_order = 'DESC' THEN e.event_start_date END DESC,
            CASE WHEN p_sort_by = 'event_type' AND p_sort_order = 'ASC' THEN e.event_type END ASC,
            CASE WHEN p_sort_by = 'event_type' AND p_sort_order = 'DESC' THEN e.event_type END DESC,
            CASE WHEN p_sort_by = 'event_status' AND p_sort_order = 'ASC' THEN e.event_status END ASC,
            CASE WHEN p_sort_by = 'event_status' AND p_sort_order = 'DESC' THEN e.event_status END DESC,
            CASE WHEN p_sort_by = 'created_at' AND p_sort_order = 'ASC' THEN e.created_at END ASC,
            CASE WHEN p_sort_by = 'created_at' AND p_sort_order = 'DESC' THEN e.created_at END DESC
        LIMIT p_limit OFFSET v_offset
    ) sub;

    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Events list retrieved successfully.',
        'pagination', jsonb_build_object(
            'total_records', v_total_records,
            'page', p_page,
            'limit', p_limit,
            'total_pages', v_total_pages
        ),
        'data', v_data,
        'timestamp', CURRENT_TIMESTAMP
    );

EXCEPTION
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DATABASE',
            'message', SQLERRM,
            'detail', SQLSTATE,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_list_events(IN p_org_id bigint, IN p_search character varying, IN p_event_type character varying, IN p_event_status character varying, IN p_publish_status character varying, IN p_start_date_from timestamp without time zone, IN p_start_date_to timestamp without time zone, IN p_page integer, IN p_limit integer, IN p_sort_by character varying, IN p_sort_order character varying, INOUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_list_events(IN p_org_id bigint, IN p_search character varying, IN p_event_type character varying, IN p_event_status character varying, IN p_publish_status character varying, IN p_start_date_from timestamp without time zone, IN p_start_date_to timestamp without time zone, IN p_page integer, IN p_limit integer, IN p_sort_by character varying, IN p_sort_order character varying, INOUT p_response jsonb) IS 'Paginated, searchable event listing for tenant org_id.';


--
-- Name: sp_manage_academic(character varying, bigint, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_manage_academic(IN p_action character varying, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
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
            org_id, class_id, subject_name, subject_code, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_class_id, v_subject_name, NULLIF(v_subject_code, ''), 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, class_id, subject_name)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.class_subject.subject_code),
            status = 'ACTIVE',
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id;

        -- Maintain subject_teacher_assignment
        INSERT INTO school.subject_teacher_assignment (
            org_id, academic_year_id, academic_set_id, subject_name, subject_code, teacher_id, periods_per_week, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_set_id, v_subject_name, NULLIF(v_subject_code, ''), v_class_teacher_id, v_periods_per_week, 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_set_id, subject_name, teacher_id)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.subject_teacher_assignment.subject_code),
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
            org_id, class_id, subject_name, subject_code, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_class_id, v_subject_name, NULLIF(v_subject_code, ''), 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, class_id, subject_name)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.class_subject.subject_code),
            status = 'ACTIVE',
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id;

        -- Upsert subject teacher assignment
        INSERT INTO school.subject_teacher_assignment (
            org_id, academic_year_id, academic_set_id, subject_name, subject_code, teacher_id, periods_per_week, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_set_id, v_subject_name, NULLIF(v_subject_code, ''), v_teacher_id, v_periods_per_week, 'ACTIVE', p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_set_id, subject_name, teacher_id)
        DO UPDATE SET
            subject_code = COALESCE(NULLIF(EXCLUDED.subject_code, ''), school.subject_teacher_assignment.subject_code),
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
                org_id, academic_year_id, class_id, exam_name, exam_type, status, is_published, created_by, updated_by
            ) VALUES (
                p_org_id, v_year_id, v_class_id, v_exam_name, v_exam_type, 'SCHEDULED', FALSE, p_user_id, p_user_id
            )
            ON CONFLICT (org_id, academic_year_id, class_id, exam_name)
            DO UPDATE SET
                exam_type = EXCLUDED.exam_type,
                updated_at = CURRENT_TIMESTAMP,
                updated_by = p_user_id
            RETURNING exam_master_id INTO v_exam_master_id;

            -- 2. Configure each subject
            FOR v_subj_item IN SELECT * FROM jsonb_array_elements(p_data->'subjects')
            LOOP
                v_subject_name := TRIM(COALESCE(v_subj_item->>'subject_name', ''));
                v_subject_code := TRIM(COALESCE(v_subj_item->>'subject_code', ''));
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
                        org_id, exam_master_id, academic_year_id, academic_set_id, subject_name, subject_code, teacher_id, exam_date, max_marks, passing_marks, status, created_by, updated_by
                    ) VALUES (
                        p_org_id, v_exam_master_id, v_year_id, v_loop_set_id, v_subject_name, NULLIF(v_subject_code, ''), COALESCE(v_teacher_id, p_user_id), v_exam_date, v_max_marks, v_passing_marks, 'SCHEDULED', p_user_id, p_user_id
                    )
                    ON CONFLICT (org_id, exam_master_id, academic_set_id, subject_name)
                    DO UPDATE SET
                        teacher_id = COALESCE(EXCLUDED.teacher_id, school.exam_subject_config.teacher_id),
                        exam_date = EXCLUDED.exam_date,
                        max_marks = EXCLUDED.max_marks,
                        passing_marks = EXCLUDED.passing_marks,
                        updated_at = CURRENT_TIMESTAMP,
                        updated_by = p_user_id;

                    -- Insert into school.academic_exam for full backward compatibility
                    -- Use safe fallback for legacy check constraint academic_exam_exam_type_check
                    INSERT INTO school.academic_exam (
                        org_id, academic_year_id, academic_set_id, subject_name, teacher_id, exam_name, exam_type, exam_date, max_marks, passing_marks, status, created_by, updated_by
                    ) VALUES (
                        p_org_id, v_year_id, v_loop_set_id, v_subject_name, COALESCE(v_teacher_id, p_user_id), v_exam_name, 
                        CASE 
                            WHEN v_exam_type IN ('OFFLINE', 'ONLINE', 'PRACTICAL', 'ORAL', 'ASSIGNMENT') THEN v_exam_type
                            ELSE 'OFFLINE'
                        END, 
                        v_exam_date, v_max_marks, v_passing_marks, 'SCHEDULED', p_user_id, p_user_id
                    )
                    RETURNING exam_id INTO v_exam_id;

                    v_exam_count := v_exam_count + 1;
                END LOOP;
            END LOOP;

            p_response := jsonb_build_object(
                'success', TRUE,
                'message', format('Exam "%s" created successfully with %s subject configuration(s).', v_exam_name, v_exam_count),
                'data', jsonb_build_object('exam_master_id', v_exam_master_id, 'exam_name', v_exam_name, 'configured_count', v_exam_count),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Legacy / Single Subject Exam Creation
        v_year_id := (p_data->>'academic_year_id')::BIGINT;
        v_set_id := (p_data->>'academic_set_id')::BIGINT;
        v_subject_name := TRIM(COALESCE(p_data->>'subject_name', ''));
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
            org_id, academic_year_id, academic_set_id, subject_name, teacher_id, exam_name, exam_type, exam_date, max_marks, passing_marks, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_set_id, v_subject_name, COALESCE(v_teacher_id, p_user_id), v_exam_name, 
            CASE 
                WHEN v_exam_type IN ('OFFLINE', 'ONLINE', 'PRACTICAL', 'ORAL', 'ASSIGNMENT') THEN v_exam_type
                ELSE 'OFFLINE'
            END, 
            v_exam_date, v_max_marks, v_passing_marks, v_exam_status, p_user_id, p_user_id
        ) RETURNING exam_id INTO v_exam_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Exam scheduled successfully.',
            'data', jsonb_build_object('exam_id', v_exam_id, 'exam_name', v_exam_name, 'subject_name', v_subject_name),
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

        UPDATE school.academic_exam
        SET
            exam_name = COALESCE(NULLIF(TRIM(p_data->>'exam_name'), ''), exam_name),
            subject_name = COALESCE(NULLIF(TRIM(p_data->>'subject_name'), ''), subject_name),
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

        SELECT ex.max_marks, ex.teacher_id, ex.academic_set_id, ex.subject_name, s.class_teacher_id
        INTO v_max_marks, v_exam_teacher_id, v_exam_set_id, v_exam_subject_name, v_set_class_teacher_id
        FROM school.academic_exam ex
        JOIN school.academic_set s ON s.academic_set_id = ex.academic_set_id AND s.org_id = ex.org_id
        WHERE ex.exam_id = v_exam_id AND ex.org_id = p_org_id;

        -- Teacher subject assignment validation
        IF v_req_teacher_id IS NOT NULL AND v_req_teacher_id > 0 THEN
            IF COALESCE(v_exam_teacher_id, 0) <> v_req_teacher_id
               AND COALESCE(v_set_class_teacher_id, 0) <> v_req_teacher_id
               AND NOT EXISTS (
                   SELECT 1 FROM school.academic_subject_teacher ast
                   WHERE ast.org_id = p_org_id 
                     AND ast.academic_set_id = v_exam_set_id 
                     AND ast.teacher_id = v_req_teacher_id 
                     AND (ast.subject_name ILIKE v_exam_subject_name OR ast.is_deleted = FALSE)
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
            IF v_grade IS NULL OR v_grade = '' THEN
                IF v_is_absent THEN
                    v_grade := 'AB';
                ELSE
                    v_percentage := (v_scored_marks / NULLIF(v_max_marks, 0)) * 100;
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

    -- PUBLISH_EXAM_MARKS / SUBMIT_EXAM_MARKS
    ELSIF p_action IN ('PUBLISH_EXAM_MARKS', 'SUBMIT_EXAM_MARKS') THEN
        v_exam_id := (p_data->>'exam_id')::BIGINT;
        IF v_exam_id IS NULL OR v_exam_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_EXAM_ID_REQUIRED', 'message', 'exam_id is required.', 'timestamp', CURRENT_TIMESTAMP);
            RETURN;
        END IF;

        UPDATE school.academic_exam
        SET status = 'PUBLISHED', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE exam_id = v_exam_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Exam marks published successfully.',
            'data', jsonb_build_object('exam_id', v_exam_id, 'status', 'PUBLISHED'),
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
$$;


--
-- Name: PROCEDURE sp_manage_academic(IN p_action character varying, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_manage_academic(IN p_action character varying, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb) IS 'Unified stored procedure for all Academic Management module write/mutation actions.';


--
-- Name: sp_manage_attendance(character varying, bigint, jsonb, bigint, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_manage_attendance(IN p_action character varying, IN p_org_id bigint, IN p_payload jsonb, IN p_user_id bigint, INOUT p_result jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $_$
DECLARE
    v_action VARCHAR;
    v_academic_id BIGINT;
    v_class_id BIGINT;
    v_class_name VARCHAR;
    v_section_id BIGINT;
    v_section_name VARCHAR;
    v_raw_class VARCHAR;
    v_raw_section VARCHAR;
    v_attendance_date DATE;
    v_teacher_id BIGINT;
    v_header_id BIGINT;
    v_total_students INT := 0;
    v_absent_count INT := 0;
    v_leave_count INT := 0;
    v_morning_absent_count INT := 0;
    v_morning_leave_count INT := 0;
    v_afternoon_absent_count INT := 0;
    v_afternoon_leave_count INT := 0;
    v_status VARCHAR(20) := 'SUBMITTED';
    v_session VARCHAR(30) := 'BOTH';
    v_remarks TEXT;
    v_exceptions JSONB;
    v_item JSONB;
    v_student_id BIGINT;
    v_status_code VARCHAR(20);
    v_morning_status VARCHAR(20);
    v_afternoon_status VARCHAR(20);
    v_morning_remarks TEXT;
    v_afternoon_remarks TEXT;
    v_status_id INT;
    v_item_remarks TEXT;

    -- Holiday vars
    v_holiday_id BIGINT;
    v_holiday_name VARCHAR(150);
    v_holiday_type VARCHAR(50);
    v_holiday_date DATE;
    v_holiday_desc TEXT;
    v_is_active BOOLEAN;
    v_existing_holiday_id BIGINT;
BEGIN
    v_action := UPPER(TRIM(COALESCE(p_action, '')));

    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_result := jsonb_build_object('success', FALSE, 'message', 'Invalid or missing org_id.');
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION: SAVE_ATTENDANCE (Save / Submit Class Daily Attendance)
    -- =========================================================================
    IF v_action = 'SAVE_ATTENDANCE' THEN
        v_academic_id := COALESCE(NULLIF(p_payload->>'academic_id', '')::BIGINT, NULLIF(p_payload->>'academic_year_id', '')::BIGINT, 1);
        v_raw_class := NULLIF(TRIM(COALESCE(p_payload->>'class_id', '')), '');
        v_raw_section := NULLIF(TRIM(COALESCE(p_payload->>'section_id', p_payload->>'class_section_id', '')), '');
        v_attendance_date := NULLIF(p_payload->>'attendance_date', '')::DATE;
        v_teacher_id := COALESCE(NULLIF(p_payload->>'teacher_id', '')::BIGINT, p_user_id, 1);
        v_status := UPPER(COALESCE(p_payload->>'status', 'SUBMITTED'));
        v_remarks := p_payload->>'remarks';
        v_exceptions := COALESCE(p_payload->'exceptions', '[]'::jsonb);

        -- Resolve class_id and class_name
        IF v_raw_class IS NOT NULL THEN
            IF v_raw_class ~ '^[0-9]+$' THEN
                v_class_id := v_raw_class::BIGINT;
                SELECT class_name INTO v_class_name FROM school.class_master WHERE class_id = v_class_id AND org_id = p_org_id LIMIT 1;
                IF v_class_name IS NULL THEN
                    SELECT cm.class_id, cm.class_name INTO v_class_id, v_class_name
                    FROM school.academic_set aset
                    JOIN school.class_master cm ON cm.class_id = aset.class_id AND cm.org_id = aset.org_id
                    WHERE aset.academic_set_id = v_raw_class::BIGINT AND aset.org_id = p_org_id LIMIT 1;
                END IF;
            ELSE
                v_class_name := v_raw_class;
                SELECT class_id INTO v_class_id FROM school.class_master WHERE (class_name ILIKE v_class_name OR class_code ILIKE v_class_name) AND org_id = p_org_id LIMIT 1;
            END IF;
        END IF;

        -- Resolve section_id and section_name
        IF v_raw_section IS NOT NULL AND v_raw_section <> '0' THEN
            IF v_raw_section ~ '^[0-9]+$' THEN
                v_section_id := v_raw_section::BIGINT;
                SELECT section_name INTO v_section_name FROM school.class_section WHERE class_section_id = v_section_id AND org_id = p_org_id LIMIT 1;
            ELSE
                v_section_name := v_raw_section;
                SELECT class_section_id INTO v_section_id FROM school.class_section WHERE (section_name ILIKE v_section_name OR section_code ILIKE v_section_name) AND (v_class_id IS NULL OR class_id = v_class_id) AND org_id = p_org_id LIMIT 1;
            END IF;
        ELSE
            v_section_id := 0;
            v_section_name := NULL;
        END IF;

        IF v_academic_id IS NULL OR v_class_id IS NULL OR v_attendance_date IS NULL THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'academic_id, class_id, and attendance_date are required.');
            RETURN;
        END IF;

        -- Check if date is configured as a Holiday
        SELECT id, holiday_name INTO v_existing_holiday_id, v_holiday_name
        FROM school.holiday_master
        WHERE org_id = p_org_id
          AND academic_id = v_academic_id
          AND holiday_date = v_attendance_date
          AND is_deleted = FALSE
        LIMIT 1;

        IF v_existing_holiday_id IS NOT NULL THEN
            p_result := jsonb_build_object(
                'success', FALSE, 
                'message', 'Cannot mark attendance on ' || v_attendance_date || '. Configured as Holiday: ' || v_holiday_name
            );
            RETURN;
        END IF;

        -- Count total enrolled active students in this class section
        SELECT COUNT(*) INTO v_total_students
        FROM school.student_master s
        WHERE s.org_id = p_org_id
          AND s.is_deleted = FALSE
          AND (s.is_active = TRUE OR s.student_status ILIKE 'Active')
          AND (
              (v_class_id IS NOT NULL AND s.class_id = v_class_id::VARCHAR) OR
              (v_class_name IS NOT NULL AND (s.class_id ILIKE v_class_name OR s.class_id ILIKE ('%' || v_class_name || '%')))
          )
          AND (
              v_section_id IS NULL OR v_section_id = 0 OR
              s.section_id = v_section_id::VARCHAR OR
              (v_section_name IS NOT NULL AND (s.section_id ILIKE v_section_name OR s.section_id ILIKE ('%' || v_section_name || '%') OR s.section_id = REPLACE(v_section_name, 'Section ', '')))
          );

        IF v_total_students = 0 THEN
            v_total_students := COALESCE((p_payload->>'total_students')::INT, 0);
        END IF;

        v_session := UPPER(TRIM(COALESCE(p_payload->>'session', p_payload->>'session_name', 'BOTH')));
        IF v_session NOT IN ('MORNING', 'AFTERNOON') THEN
            v_session := 'BOTH';
        END IF;

        -- Check if header exists
        SELECT id INTO v_header_id
        FROM school.attendance_header
        WHERE org_id = p_org_id
          AND academic_id = v_academic_id
          AND class_id = v_class_id
          AND section_id = COALESCE(v_section_id, 0)
          AND attendance_date = v_attendance_date;

        IF v_header_id IS NULL THEN
            INSERT INTO school.attendance_header (
                org_id, academic_id, class_id, section_id, attendance_date,
                teacher_id, total_students, absent_count, leave_count,
                morning_absent_count, morning_leave_count, afternoon_absent_count, afternoon_leave_count,
                status, remarks, created_by, updated_by, created_at, updated_at
            ) VALUES (
                p_org_id, v_academic_id, v_class_id, COALESCE(v_section_id, 0), v_attendance_date,
                v_teacher_id, v_total_students, 0, 0,
                0, 0, 0, 0,
                v_status, v_remarks, p_user_id, p_user_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            )
            RETURNING id INTO v_header_id;
        ELSE
            UPDATE school.attendance_header SET
                teacher_id = v_teacher_id,
                total_students = CASE WHEN v_total_students > 0 THEN v_total_students ELSE total_students END,
                status = v_status,
                remarks = COALESCE(v_remarks, remarks),
                updated_by = p_user_id,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = v_header_id;
        END IF;

        -- If full replacement (BOTH), clear previous exceptions
        IF v_session = 'BOTH' THEN
            DELETE FROM school.attendance_details WHERE attendance_header_id = v_header_id;
        END IF;

        -- Process Exceptions: only PRESENT and ABSENT are supported
        FOR v_item IN SELECT * FROM jsonb_array_elements(v_exceptions)
        LOOP
            v_student_id := (v_item->>'student_id')::BIGINT;
            IF v_student_id IS NULL THEN
                CONTINUE;
            END IF;

            IF v_session = 'MORNING' THEN
                -- Evaluate Morning status from item
                v_status_code := UPPER(TRIM(COALESCE(v_item->>'morning_status', v_item->>'morning_status_code', v_item->>'status_code', v_item->>'status', 'PRESENT')));
                v_morning_status := CASE WHEN v_status_code = 'ABSENT' THEN 'ABSENT' ELSE 'PRESENT' END;
                v_morning_remarks := COALESCE(v_item->>'morning_remarks', v_item->>'remarks', '');

                -- Preserve existing Afternoon status
                SELECT afternoon_status, afternoon_remarks INTO v_afternoon_status, v_afternoon_remarks
                FROM school.attendance_details
                WHERE attendance_header_id = v_header_id AND student_id = v_student_id;

                v_afternoon_status := COALESCE(v_afternoon_status, 'PRESENT');

            ELSIF v_session = 'AFTERNOON' THEN
                -- Evaluate Afternoon status from item
                v_status_code := UPPER(TRIM(COALESCE(v_item->>'afternoon_status', v_item->>'afternoon_status_code', v_item->>'status_code', v_item->>'status', 'PRESENT')));
                v_afternoon_status := CASE WHEN v_status_code = 'ABSENT' THEN 'ABSENT' ELSE 'PRESENT' END;
                v_afternoon_remarks := COALESCE(v_item->>'afternoon_remarks', v_item->>'remarks', '');

                -- Preserve existing Morning status
                SELECT morning_status, morning_remarks INTO v_morning_status, v_morning_remarks
                FROM school.attendance_details
                WHERE attendance_header_id = v_header_id AND student_id = v_student_id;

                v_morning_status := COALESCE(v_morning_status, 'PRESENT');

            ELSE -- BOTH
                v_status_code := UPPER(TRIM(COALESCE(v_item->>'morning_status', v_item->>'morning_status_code', v_item->>'status_code', v_item->>'status', 'PRESENT')));
                v_morning_status := CASE WHEN v_status_code = 'ABSENT' THEN 'ABSENT' ELSE 'PRESENT' END;
                v_morning_remarks := v_item->>'morning_remarks';

                v_status_code := UPPER(TRIM(COALESCE(v_item->>'afternoon_status', v_item->>'afternoon_status_code', v_item->>'status_code', v_item->>'status', 'PRESENT')));
                v_afternoon_status := CASE WHEN v_status_code = 'ABSENT' THEN 'ABSENT' ELSE 'PRESENT' END;
                v_afternoon_remarks := v_item->>'afternoon_remarks';
            END IF;

            v_item_remarks := COALESCE(v_item->>'remarks', v_morning_remarks, v_afternoon_remarks, '');

            -- If student is Present in BOTH sessions, remove exception entry
            IF v_morning_status = 'PRESENT' AND v_afternoon_status = 'PRESENT' THEN
                DELETE FROM school.attendance_details
                WHERE attendance_header_id = v_header_id AND student_id = v_student_id;
            ELSE
                INSERT INTO school.attendance_details (
                    org_id,
                    attendance_header_id,
                    student_id,
                    status_id,
                    morning_status,
                    afternoon_status,
                    morning_remarks,
                    afternoon_remarks,
                    remarks,
                    created_by,
                    updated_by,
                    created_at,
                    updated_at
                ) VALUES (
                    p_org_id,
                    v_header_id,
                    v_student_id,
                    2, -- ABSENT
                    v_morning_status,
                    v_afternoon_status,
                    v_morning_remarks,
                    v_afternoon_remarks,
                    v_item_remarks,
                    p_user_id,
                    p_user_id,
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                )
                ON CONFLICT (attendance_header_id, student_id)
                DO UPDATE SET
                    status_id = 2,
                    morning_status = EXCLUDED.morning_status,
                    afternoon_status = EXCLUDED.afternoon_status,
                    morning_remarks = EXCLUDED.morning_remarks,
                    afternoon_remarks = EXCLUDED.afternoon_remarks,
                    remarks = EXCLUDED.remarks,
                    updated_by = p_user_id,
                    updated_at = CURRENT_TIMESTAMP;
            END IF;
        END LOOP;

        -- Recalculate Session and Total Counts strictly
        SELECT 
            COUNT(DISTINCT student_id) FILTER (WHERE morning_status = 'ABSENT'),
            COUNT(DISTINCT student_id) FILTER (WHERE afternoon_status = 'ABSENT'),
            COUNT(DISTINCT student_id) FILTER (WHERE morning_status = 'ABSENT' OR afternoon_status = 'ABSENT')
        INTO v_morning_absent_count, v_afternoon_absent_count, v_absent_count
        FROM school.attendance_details
        WHERE attendance_header_id = v_header_id AND is_deleted = FALSE;

        v_morning_absent_count := COALESCE(v_morning_absent_count, 0);
        v_afternoon_absent_count := COALESCE(v_afternoon_absent_count, 0);
        v_absent_count := COALESCE(v_absent_count, 0);
        v_leave_count := 0;
        v_morning_leave_count := 0;
        v_afternoon_leave_count := 0;

        UPDATE school.attendance_header SET
            absent_count = v_absent_count,
            leave_count = 0,
            morning_absent_count = v_morning_absent_count,
            morning_leave_count = 0,
            afternoon_absent_count = v_afternoon_absent_count,
            afternoon_leave_count = 0,
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = v_header_id;

        p_result := jsonb_build_object(
            'success', TRUE,
            'message', 'Attendance recorded successfully.',
            'data', jsonb_build_object(
                'header_id', v_header_id,
                'session', v_session,
                'total_students', v_total_students,
                'present_count', GREATEST(0, v_total_students - v_absent_count),
                'absent_count', v_absent_count,
                'leave_count', 0,
                'morning_present_count', GREATEST(0, v_total_students - v_morning_absent_count),
                'morning_absent_count', v_morning_absent_count,
                'morning_leave_count', 0,
                'afternoon_present_count', GREATEST(0, v_total_students - v_afternoon_absent_count),
                'afternoon_absent_count', v_afternoon_absent_count,
                'afternoon_leave_count', 0,
                'attendance_date', v_attendance_date,
                'status', v_status
            )
        );
        RETURN;

    -- =========================================================================
    -- ACTION: CREATE_HOLIDAY
    -- =========================================================================
    ELSIF v_action = 'CREATE_HOLIDAY' THEN
        v_academic_id := (p_payload->>'academic_id')::BIGINT;
        v_holiday_name := TRIM(p_payload->>'holiday_name');
        v_holiday_type := UPPER(TRIM(COALESCE(p_payload->>'holiday_type', 'SCHOOL')));
        v_holiday_date := (p_payload->>'holiday_date')::DATE;
        v_holiday_desc := p_payload->>'description';
        v_is_active := COALESCE((p_payload->>'is_active')::BOOLEAN, TRUE);

        IF v_academic_id IS NULL OR v_holiday_name IS NULL OR v_holiday_date IS NULL THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'academic_id, holiday_name, and holiday_date are required.');
            RETURN;
        END IF;

        -- Check duplicate
        IF EXISTS (
            SELECT 1 FROM school.holiday_master 
            WHERE org_id = p_org_id AND academic_id = v_academic_id AND holiday_date = v_holiday_date AND is_deleted = FALSE
        ) THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'A holiday on ' || v_holiday_date || ' already exists for this academic year.');
            RETURN;
        END IF;

        INSERT INTO school.holiday_master (
            org_id, academic_id, holiday_name, holiday_type, holiday_date, description,
            is_active, is_deleted, created_by, updated_by, created_at, updated_at
        ) VALUES (
            p_org_id, v_academic_id, v_holiday_name, v_holiday_type, v_holiday_date, v_holiday_desc,
            v_is_active, FALSE, p_user_id, p_user_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        ) RETURNING id INTO v_holiday_id;

        p_result := jsonb_build_object(
            'success', TRUE,
            'message', 'Holiday created successfully.',
            'holiday_id', v_holiday_id
        );
        RETURN;

    -- =========================================================================
    -- ACTION: UPDATE_HOLIDAY
    -- =========================================================================
    ELSIF v_action = 'UPDATE_HOLIDAY' THEN
        v_holiday_id := (p_payload->>'id')::BIGINT;
        v_holiday_name := TRIM(p_payload->>'holiday_name');
        v_holiday_type := UPPER(TRIM(COALESCE(p_payload->>'holiday_type', 'SCHOOL')));
        v_holiday_date := (p_payload->>'holiday_date')::DATE;
        v_holiday_desc := p_payload->>'description';
        v_is_active := COALESCE((p_payload->>'is_active')::BOOLEAN, TRUE);

        IF v_holiday_id IS NULL THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'holiday id is required.');
            RETURN;
        END IF;

        UPDATE school.holiday_master
        SET holiday_name = COALESCE(v_holiday_name, holiday_name),
            holiday_type = COALESCE(v_holiday_type, holiday_type),
            holiday_date = COALESCE(v_holiday_date, holiday_date),
            description = COALESCE(v_holiday_desc, description),
            is_active = COALESCE(v_is_active, is_active),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = v_holiday_id AND org_id = p_org_id AND is_deleted = FALSE;

        p_result := jsonb_build_object('success', TRUE, 'message', 'Holiday updated successfully.');
        RETURN;

    -- =========================================================================
    -- ACTION: DELETE_HOLIDAY
    -- =========================================================================
    ELSIF v_action = 'DELETE_HOLIDAY' THEN
        v_holiday_id := (p_payload->>'id')::BIGINT;
        IF v_holiday_id IS NULL THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'holiday id is required.');
            RETURN;
        END IF;

        UPDATE school.holiday_master
        SET is_deleted = TRUE,
            is_active = FALSE,
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = v_holiday_id AND org_id = p_org_id;

        p_result := jsonb_build_object('success', TRUE, 'message', 'Holiday deleted successfully.');
        RETURN;

    ELSE
        p_result := jsonb_build_object('success', FALSE, 'message', 'Invalid action: ' || v_action);
        RETURN;
    END IF;

EXCEPTION WHEN OTHERS THEN
    p_result := jsonb_build_object('success', FALSE, 'message', 'Procedure Error: ' || SQLERRM);
END;
$_$;


--
-- Name: sp_manage_notification(character varying, bigint, jsonb, bigint, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_manage_notification(IN p_action character varying, IN p_org_id bigint, IN p_payload jsonb, IN p_user_id bigint, INOUT p_result jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_action            VARCHAR;
    v_user_id           BIGINT;
    v_role_type         VARCHAR;
    v_fcm_token         TEXT;
    v_device_type       VARCHAR;
    v_device_model      VARCHAR;
    v_app_version       VARCHAR;
    v_notification_id   BIGINT;
    v_title             VARCHAR;
    v_message           TEXT;
    v_notif_type        VARCHAR;
    v_ref_id            VARCHAR;
    v_metadata          JSONB;
    v_since_ts          TIMESTAMPTZ;
    v_limit             INT := 50;
    v_unread_count      INT := 0;
    v_notifications     JSONB := '[]'::jsonb;
BEGIN
    v_action := UPPER(TRIM(COALESCE(p_action, '')));

    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_result := jsonb_build_object('success', FALSE, 'message', 'org_id is mandatory and must be greater than zero.');
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION: REGISTER_DEVICE_TOKEN
    -- =========================================================================
    IF v_action = 'REGISTER_DEVICE_TOKEN' THEN
        v_user_id := COALESCE(NULLIF(p_payload->>'user_id', '')::BIGINT, p_user_id);
        v_role_type := UPPER(TRIM(COALESCE(p_payload->>'role_type', p_payload->>'user_type', 'PARENT')));
        v_fcm_token := TRIM(COALESCE(p_payload->>'fcm_token', p_payload->>'token', ''));
        v_device_type := UPPER(TRIM(COALESCE(p_payload->>'device_type', 'ANDROID')));
        v_device_model := TRIM(COALESCE(p_payload->>'device_model', ''));
        v_app_version := TRIM(COALESCE(p_payload->>'app_version', ''));

        IF v_user_id IS NULL OR v_user_id <= 0 THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'user_id is required for device token registration.');
            RETURN;
        END IF;

        IF v_fcm_token = '' THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'fcm_token is required.');
            RETURN;
        END IF;

        -- Upsert device token
        INSERT INTO school.device_tokens (
            org_id, user_id, role_type, fcm_token, device_type, device_model, app_version,
            token_status, created_on, updated_on, last_used_at
        ) VALUES (
            p_org_id, v_user_id, v_role_type, v_fcm_token, v_device_type, v_device_model, v_app_version,
            'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        ON CONFLICT (org_id, user_id, fcm_token)
        DO UPDATE SET
            token_status = 'ACTIVE',
            device_type = EXCLUDED.device_type,
            device_model = COALESCE(NULLIF(EXCLUDED.device_model, ''), school.device_tokens.device_model),
            app_version = COALESCE(NULLIF(EXCLUDED.app_version, ''), school.device_tokens.app_version),
            updated_on = CURRENT_TIMESTAMP,
            last_used_at = CURRENT_TIMESTAMP;

        p_result := jsonb_build_object(
            'success', TRUE,
            'message', 'Device token registered successfully.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION: GET_NOTIFICATIONS
    -- =========================================================================
    ELSIF v_action = 'GET_NOTIFICATIONS' THEN
        v_user_id := COALESCE(NULLIF(p_payload->>'user_id', '')::BIGINT, p_user_id);
        IF p_payload->>'since_timestamp' IS NOT NULL AND p_payload->>'since_timestamp' <> '' THEN
            v_since_ts := (p_payload->>'since_timestamp')::TIMESTAMPTZ;
        END IF;
        v_limit := COALESCE(NULLIF(p_payload->>'limit', '')::INT, 50);

        IF v_user_id IS NULL OR v_user_id <= 0 THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'user_id is required.');
            RETURN;
        END IF;

        -- Count total unread notifications for this user in tenant
        SELECT COUNT(*) INTO v_unread_count
        FROM school.notification_master
        WHERE org_id = p_org_id
          AND user_id = v_user_id
          AND is_read = FALSE;

        -- Select notifications (filtered by since_timestamp if supplied for delta refresh)
        SELECT COALESCE(jsonb_agg(row_to_json(n)), '[]'::jsonb)
        INTO v_notifications
        FROM (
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
            WHERE org_id = p_org_id
              AND user_id = v_user_id
              AND (v_since_ts IS NULL OR created_on > v_since_ts)
            ORDER BY created_on DESC
            LIMIT v_limit
        ) n;

        p_result := jsonb_build_object(
            'success', TRUE,
            'data', jsonb_build_object(
                'notifications', v_notifications,
                'unread_count', v_unread_count,
                'total_fetched', jsonb_array_length(v_notifications)
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION: MARK_READ
    -- =========================================================================
    ELSIF v_action = 'MARK_READ' THEN
        v_user_id := COALESCE(NULLIF(p_payload->>'user_id', '')::BIGINT, p_user_id);
        v_notification_id := NULLIF(p_payload->>'notification_id', '')::BIGINT;

        IF v_notification_id IS NULL THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'notification_id is required.');
            RETURN;
        END IF;

        UPDATE school.notification_master
        SET is_read = TRUE
        WHERE org_id = p_org_id
          AND user_id = v_user_id
          AND notification_id = v_notification_id;

        p_result := jsonb_build_object(
            'success', TRUE,
            'message', 'Notification marked as read.',
            'notification_id', v_notification_id,
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION: MARK_ALL_READ
    -- =========================================================================
    ELSIF v_action = 'MARK_ALL_READ' THEN
        v_user_id := COALESCE(NULLIF(p_payload->>'user_id', '')::BIGINT, p_user_id);

        IF v_user_id IS NULL OR v_user_id <= 0 THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'user_id is required.');
            RETURN;
        END IF;

        UPDATE school.notification_master
        SET is_read = TRUE
        WHERE org_id = p_org_id
          AND user_id = v_user_id
          AND is_read = FALSE;

        p_result := jsonb_build_object(
            'success', TRUE,
            'message', 'All notifications marked as read.',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION: SEND_NOTIFICATION (Internal database insertion)
    -- =========================================================================
    ELSIF v_action = 'SEND_NOTIFICATION' THEN
        v_user_id := NULLIF(p_payload->>'user_id', '')::BIGINT;
        v_role_type := UPPER(TRIM(COALESCE(p_payload->>'role_type', p_payload->>'user_type', 'PARENT')));
        v_title := TRIM(COALESCE(p_payload->>'title', ''));
        v_message := TRIM(COALESCE(p_payload->>'message', ''));
        v_notif_type := UPPER(TRIM(COALESCE(p_payload->>'notification_type', 'GENERAL')));
        v_ref_id := TRIM(COALESCE(p_payload->>'reference_id', ''));
        v_metadata := COALESCE(p_payload->'metadata', '{}'::jsonb);

        IF v_user_id IS NULL OR v_user_id <= 0 THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'user_id is required.');
            RETURN;
        END IF;

        IF v_title = '' OR v_message = '' THEN
            p_result := jsonb_build_object('success', FALSE, 'message', 'title and message are required.');
            RETURN;
        END IF;

        INSERT INTO school.notification_master (
            org_id, user_id, role_type, title, message, notification_type,
            reference_id, is_read, created_on, created_by, metadata
        ) VALUES (
            p_org_id, v_user_id, v_role_type, v_title, v_message, v_notif_type,
            v_ref_id, FALSE, CURRENT_TIMESTAMP, p_user_id, v_metadata
        )
        RETURNING notification_id INTO v_notification_id;

        p_result := jsonb_build_object(
            'success', TRUE,
            'message', 'Notification saved successfully.',
            'notification_id', v_notification_id,
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    ELSE
        p_result := jsonb_build_object('success', FALSE, 'message', 'Unknown action: ' || v_action);
        RETURN;
    END IF;
END;
$$;


--
-- Name: sp_manage_teacher_leave(character varying, bigint, bigint, bigint, character varying, date, date, numeric, text, text, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_manage_teacher_leave(IN p_action character varying, IN p_org_id bigint, IN p_leave_id bigint, IN p_teacher_id bigint, IN p_leave_type character varying, IN p_from_date date, IN p_to_date date, IN p_total_days numeric, IN p_reason text, IN p_admin_remark text, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_teacher_exists BOOLEAN;
    v_total_quota NUMERIC := 18;
    v_used_leaves NUMERIC := 0;
    v_pending_leaves NUMERIC := 0;
    v_available_balance NUMERIC := 18;
    v_calculated_days NUMERIC;
    v_current_leave RECORD;
    v_new_leave_id BIGINT;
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
    -- ACTION 1: APPLY LEAVE (Teacher Request)
    -- =========================================================================
    IF p_action = 'APPLY' THEN
        IF p_teacher_id IS NULL OR p_teacher_id <= 0 THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_TEACHER_REQUIRED',
                'message', 'Teacher ID is required to apply for leave.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF p_from_date IS NULL OR p_to_date IS NULL THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_DATES_REQUIRED',
                'message', 'From date and To date are required.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF p_to_date < p_from_date THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_INVALID_DATE_RANGE',
                'message', 'To date cannot be earlier than From date.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_REASON_REQUIRED',
                'message', 'Reason for leave is mandatory.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Check teacher exists and fetch total_leaves
        SELECT total_leaves INTO v_total_quota
        FROM school.teacher_details
        WHERE teacher_id = p_teacher_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_TEACHER_NOT_FOUND',
                'message', 'Teacher record not found.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        v_total_quota := COALESCE(v_total_quota, 18);
        v_calculated_days := COALESCE(p_total_days, (p_to_date - p_from_date + 1));
        IF v_calculated_days <= 0 THEN
            v_calculated_days := 1;
        END IF;

        -- Calculate currently approved leaves in the academic year
        SELECT COALESCE(SUM(total_days), 0) INTO v_used_leaves
        FROM school.teacher_leave
        WHERE org_id = p_org_id
          AND teacher_id = p_teacher_id
          AND status = 'APPROVED'
          AND is_deleted = FALSE
          AND EXTRACT(YEAR FROM from_date) = EXTRACT(YEAR FROM p_from_date);

        v_available_balance := v_total_quota - v_used_leaves;

        IF v_calculated_days > v_available_balance THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_EXCEEDS_LEAVE_BALANCE',
                'message', format('Requested leave (%s days) exceeds available leave balance (%s days remaining of %s total quota).', v_calculated_days, v_available_balance, v_total_quota),
                'available_balance', v_available_balance,
                'total_quota', v_total_quota,
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        -- Insert Leave Application
        INSERT INTO school.teacher_leave (
            org_id,
            teacher_id,
            leave_type,
            from_date,
            to_date,
            total_days,
            reason,
            status,
            created_by,
            updated_by,
            created_at,
            updated_at
        ) VALUES (
            p_org_id,
            p_teacher_id,
            COALESCE(NULLIF(TRIM(p_leave_type), ''), 'Casual Leave'),
            p_from_date,
            p_to_date,
            v_calculated_days,
            TRIM(p_reason),
            'PENDING',
            COALESCE(p_user_id, p_teacher_id),
            COALESCE(p_user_id, p_teacher_id),
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP
        ) RETURNING leave_id INTO v_new_leave_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Leave application submitted successfully.',
            'data', jsonb_build_object(
                'leave_id', v_new_leave_id,
                'teacher_id', p_teacher_id,
                'leave_type', COALESCE(NULLIF(TRIM(p_leave_type), ''), 'Casual Leave'),
                'from_date', p_from_date,
                'to_date', p_to_date,
                'total_days', v_calculated_days,
                'status', 'PENDING',
                'available_balance', v_available_balance - v_calculated_days
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 2: UPDATE PENDING LEAVE
    -- =========================================================================
    ELSIF p_action = 'UPDATE' THEN
        IF p_leave_id IS NULL OR p_leave_id <= 0 THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_ID_REQUIRED',
                'message', 'Leave ID is required for update.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        SELECT * INTO v_current_leave
        FROM school.teacher_leave
        WHERE leave_id = p_leave_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_NOT_FOUND',
                'message', 'Leave record not found.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF v_current_leave.status <> 'PENDING' THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_CANNOT_EDIT_NON_PENDING',
                'message', format('Only PENDING leave requests can be modified. Current status: %s', v_current_leave.status),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        v_calculated_days := COALESCE(p_total_days, (COALESCE(p_to_date, v_current_leave.to_date) - COALESCE(p_from_date, v_current_leave.from_date) + 1));
        IF v_calculated_days <= 0 THEN v_calculated_days := 1; END IF;

        UPDATE school.teacher_leave
        SET leave_type = COALESCE(NULLIF(TRIM(p_leave_type), ''), leave_type),
            from_date = COALESCE(p_from_date, from_date),
            to_date = COALESCE(p_to_date, to_date),
            total_days = v_calculated_days,
            reason = COALESCE(NULLIF(TRIM(p_reason), ''), reason),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE leave_id = p_leave_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Leave application updated successfully.',
            'data', jsonb_build_object(
                'leave_id', p_leave_id,
                'status', 'PENDING',
                'total_days', v_calculated_days
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 3: CANCEL LEAVE (Teacher or Admin)
    -- =========================================================================
    ELSIF p_action = 'CANCEL' THEN
        IF p_leave_id IS NULL OR p_leave_id <= 0 THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_ID_REQUIRED',
                'message', 'Leave ID is required for cancellation.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        SELECT * INTO v_current_leave
        FROM school.teacher_leave
        WHERE leave_id = p_leave_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_NOT_FOUND',
                'message', 'Leave record not found.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF v_current_leave.status <> 'PENDING' THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_CANNOT_CANCEL_PROCESSED',
                'message', format('Only PENDING leave requests can be cancelled. Current status is %s.', v_current_leave.status),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        UPDATE school.teacher_leave
        SET status = 'CANCELLED',
            admin_remark = COALESCE(NULLIF(TRIM(p_admin_remark), ''), admin_remark),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE leave_id = p_leave_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Leave request has been cancelled.',
            'data', jsonb_build_object(
                'leave_id', p_leave_id,
                'status', 'CANCELLED'
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 4: APPROVE LEAVE (Admin Action)
    -- =========================================================================
    ELSIF p_action = 'APPROVE' THEN
        IF p_leave_id IS NULL OR p_leave_id <= 0 THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_ID_REQUIRED',
                'message', 'Leave ID is required for approval.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        SELECT * INTO v_current_leave
        FROM school.teacher_leave
        WHERE leave_id = p_leave_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_NOT_FOUND',
                'message', 'Leave record not found.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF v_current_leave.status <> 'PENDING' THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_ALREADY_PROCESSED',
                'message', format('Leave request is already %s.', v_current_leave.status),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        UPDATE school.teacher_leave
        SET status = 'APPROVED',
            admin_remark = NULLIF(TRIM(p_admin_remark), ''),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE leave_id = p_leave_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Teacher leave request approved successfully.',
            'data', jsonb_build_object(
                'leave_id', p_leave_id,
                'teacher_id', v_current_leave.teacher_id,
                'status', 'APPROVED',
                'total_days', v_current_leave.total_days,
                'admin_remark', p_admin_remark
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 5: REJECT LEAVE (Admin Action)
    -- =========================================================================
    ELSIF p_action = 'REJECT' THEN
        IF p_leave_id IS NULL OR p_leave_id <= 0 THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_ID_REQUIRED',
                'message', 'Leave ID is required for rejection.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        SELECT * INTO v_current_leave
        FROM school.teacher_leave
        WHERE leave_id = p_leave_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_LEAVE_NOT_FOUND',
                'message', 'Leave record not found.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF v_current_leave.status <> 'PENDING' THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_ALREADY_PROCESSED',
                'message', format('Leave request is already %s.', v_current_leave.status),
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        UPDATE school.teacher_leave
        SET status = 'REJECTED',
            admin_remark = NULLIF(TRIM(p_admin_remark), ''),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE leave_id = p_leave_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Teacher leave request rejected.',
            'data', jsonb_build_object(
                'leave_id', p_leave_id,
                'teacher_id', v_current_leave.teacher_id,
                'status', 'REJECTED',
                'admin_remark', p_admin_remark
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    ELSE
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'message', format('Invalid action "%s". Supported actions: APPLY, UPDATE, CANCEL, APPROVE, REJECT.', p_action),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;
END;
$$;


--
-- Name: PROCEDURE sp_manage_teacher_leave(IN p_action character varying, IN p_org_id bigint, IN p_leave_id bigint, IN p_teacher_id bigint, IN p_leave_type character varying, IN p_from_date date, IN p_to_date date, IN p_total_days numeric, IN p_reason text, IN p_admin_remark text, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_manage_teacher_leave(IN p_action character varying, IN p_org_id bigint, IN p_leave_id bigint, IN p_teacher_id bigint, IN p_leave_type character varying, IN p_from_date date, IN p_to_date date, IN p_total_days numeric, IN p_reason text, IN p_admin_remark text, IN p_user_id bigint, OUT p_response jsonb) IS 'Unified procedure for teacher leave operations (APPLY, UPDATE, CANCEL, APPROVE, REJECT) with quota controls.';


--
-- Name: sp_reset_mobile_password(bigint, bigint, text); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_reset_mobile_password(IN p_id bigint, IN p_org_id bigint, IN p_password_hash text, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF p_id IS NULL OR p_org_id IS NULL THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'id and org_id are required.');
        RETURN;
    END IF;

    IF p_password_hash IS NULL OR p_password_hash = '' THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'password_hash is required.');
        RETURN;
    END IF;

    UPDATE school.mobile_user_credentials
    SET password_hash = p_password_hash,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_id AND org_id = p_org_id;

    IF NOT FOUND THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'User credential not found.');
        RETURN;
    END IF;

    p_response := jsonb_build_object('success', TRUE, 'message', 'Password reset successfully.');
END;
$$;


--
-- Name: sp_save_admission(character varying, bigint, bigint, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_save_admission(IN p_action character varying, IN p_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation_res JSONB;
    v_app_id BIGINT;
    v_application_no VARCHAR(50);
    v_academic_year VARCHAR(20);
    v_old_status VARCHAR(50);
    v_new_status VARCHAR(50);
    v_remarks TEXT;
    v_doc JSONB;
BEGIN
    p_action := UPPER(TRIM(p_action));

    -- Step 1: Execute Centralized Business Validation Function
    v_validation_res := school.fn_validate_admission(p_action, p_org_id, p_data, p_id);
    
    IF NOT (v_validation_res->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation_res->>'error_code',
            'message', v_validation_res->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 1: CREATE ADMISSION APPLICATION
    -- =========================================================================
    IF p_action = 'CREATE' THEN
        v_academic_year := COALESCE(TRIM(p_data->>'academic_year'), TO_CHAR(CURRENT_DATE, 'YYYY') || '-' || (TO_CHAR(CURRENT_DATE, 'YY')::INT + 1)::TEXT);
        v_new_status    := UPPER(COALESCE(TRIM(p_data->>'admission_status'), TRIM(p_data->>'status'), 'SUBMITTED'));
        v_remarks       := COALESCE(p_data->>'remarks', 'Initial application submission.');

        -- Generate Sequential Organization-Wise Application Number
        v_application_no := school.fn_generate_application_no(p_org_id, v_academic_year);

        -- Insert Application Record (All 53 Columns Mapped)
        INSERT INTO school.admission_application (
            org_id,
            application_no,
            academic_year,
            application_date,
            admission_type,
            admission_class,
            section,
            student_first_name,
            student_middle_name,
            student_last_name,
            gender,
            dob,
            blood_group,
            nationality,
            religion,
            caste,
            category,
            mother_tongue,
            aadhaar_no,
            previous_school,
            previous_class,
            student_photo,
            father_name,
            father_mobile,
            father_email,
            father_occupation,
            mother_name,
            mother_mobile,
            mother_email,
            mother_occupation,
            guardian_name,
            guardian_mobile,
            relationship,
            address_line1,
            address_line2,
            city,
            district,
            state,
            country,
            pincode,
            transport_required,
            hostel_required,
            special_child,
            medical_condition,
            remarks,
            admission_status,
            created_by,
            updated_by,
            created_at,
            updated_at,
            is_active,
            is_deleted
        ) VALUES (
            p_org_id,
            v_application_no,
            v_academic_year,
            COALESCE((p_data->>'application_date')::DATE, CURRENT_DATE),
            COALESCE(TRIM(p_data->>'admission_type'), 'NEW'),
            TRIM(COALESCE(p_data->>'admission_class', p_data->>'applying_for_class_id')),
            TRIM(p_data->>'section'),
            TRIM(p_data->>'student_first_name'),
            TRIM(p_data->>'student_middle_name'),
            TRIM(p_data->>'student_last_name'),
            TRIM(p_data->>'gender'),
            (p_data->>'dob')::DATE,
            TRIM(p_data->>'blood_group'),
            COALESCE(TRIM(p_data->>'nationality'), 'Indian'),
            TRIM(p_data->>'religion'),
            TRIM(p_data->>'caste'),
            TRIM(p_data->>'category'),
            TRIM(p_data->>'mother_tongue'),
            TRIM(p_data->>'aadhaar_no'),
            TRIM(p_data->>'previous_school'),
            TRIM(p_data->>'previous_class'),
            TRIM(p_data->>'student_photo'),
            TRIM(COALESCE(p_data->>'father_name', p_data->>'parent_name')),
            TRIM(COALESCE(p_data->>'father_mobile', p_data->>'parent_mobile')),
            LOWER(TRIM(COALESCE(p_data->>'father_email', p_data->>'parent_email'))),
            TRIM(p_data->>'father_occupation'),
            TRIM(p_data->>'mother_name'),
            TRIM(p_data->>'mother_mobile'),
            LOWER(TRIM(p_data->>'mother_email')),
            TRIM(p_data->>'mother_occupation'),
            TRIM(p_data->>'guardian_name'),
            TRIM(p_data->>'guardian_mobile'),
            TRIM(p_data->>'relationship'),
            TRIM(COALESCE(p_data->>'address_line1', p_data->>'address')),
            TRIM(p_data->>'address_line2'),
            TRIM(p_data->>'city'),
            TRIM(p_data->>'district'),
            TRIM(p_data->>'state'),
            COALESCE(TRIM(p_data->>'country'), 'India'),
            TRIM(p_data->>'pincode'),
            COALESCE((p_data->>'transport_required')::BOOLEAN, FALSE),
            COALESCE((p_data->>'hostel_required')::BOOLEAN, FALSE),
            COALESCE((p_data->>'special_child')::BOOLEAN, FALSE),
            TRIM(p_data->>'medical_condition'),
            v_remarks,
            v_new_status,
            p_user_id,
            p_user_id,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP,
            TRUE,
            FALSE
        )
        RETURNING id INTO v_app_id;

        -- Insert Initial Status History Record
        INSERT INTO school.admission_status_history (
            org_id,
            admission_id,
            old_status,
            new_status,
            remarks,
            changed_by,
            created_at
        ) VALUES (
            p_org_id,
            v_app_id,
            NULL,
            v_new_status,
            'Application Created: ' || v_remarks,
            p_user_id,
            CURRENT_TIMESTAMP
        );

        -- Insert Documents Array
        IF p_data ? 'documents' AND jsonb_array_length(p_data->'documents') > 0 THEN
            FOR v_doc IN SELECT * FROM jsonb_array_elements(p_data->'documents')
            LOOP
                INSERT INTO school.admission_document (
                    org_id,
                    admission_id,
                    document_name,
                    document_type,
                    s3_key,
                    verified,
                    verified_by,
                    verified_at,
                    created_at
                ) VALUES (
                    p_org_id,
                    v_app_id,
                    TRIM(v_doc->>'document_name'),
                    TRIM(v_doc->>'document_type'),
                    TRIM(COALESCE(v_doc->>'s3_key', v_doc->>'document_url')),
                    COALESCE((v_doc->>'verified')::BOOLEAN, FALSE),
                    (v_doc->>'verified_by')::BIGINT,
                    (v_doc->>'verified_at')::TIMESTAMPTZ,
                    CURRENT_TIMESTAMP
                );
            END LOOP;
        END IF;

        -- Retrieve full created record for response payload (inline to avoid fn_get_admission arg-count dependency)
        SELECT jsonb_build_object(
            'success', TRUE,
            'message', 'Admission application created successfully.',
            'data',
                to_jsonb(a)
                || jsonb_build_object(
                    'student_full_name',
                    concat_ws(' ', a.student_first_name, a.student_middle_name, a.student_last_name)
                )
                || jsonb_build_object(
                    'documents',
                    COALESCE(
                        (SELECT jsonb_agg(
                            jsonb_build_object(
                                'id', d.id,
                                'org_id', d.org_id,
                                'admission_id', d.admission_id,
                                'document_name', d.document_name,
                                'document_type', d.document_type,
                                's3_key', d.s3_key,
                                'verified', d.verified,
                                'verified_by', d.verified_by,
                                'verified_at', d.verified_at,
                                'created_at', d.created_at
                            )
                        )
                        FROM school.admission_document d
                        WHERE d.admission_id = a.id AND d.org_id = a.org_id),
                        '[]'::jsonb
                    )
                )
                || jsonb_build_object(
                    'status_history',
                    COALESCE(
                        (SELECT jsonb_agg(
                            jsonb_build_object(
                                'id', h.id,
                                'org_id', h.org_id,
                                'admission_id', h.admission_id,
                                'old_status', h.old_status,
                                'new_status', h.new_status,
                                'remarks', h.remarks,
                                'changed_by', h.changed_by,
                                'created_at', h.created_at
                            )
                            ORDER BY h.created_at DESC
                        )
                        FROM school.admission_status_history h
                        WHERE h.admission_id = a.id AND h.org_id = a.org_id),
                        '[]'::jsonb
                    )
                )
        )
        INTO p_response
        FROM school.admission_application a
        WHERE a.id = v_app_id AND a.org_id = p_org_id AND a.is_deleted = FALSE;
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 2: UPDATE ADMISSION APPLICATION
    -- =========================================================================
    IF p_action = 'UPDATE' THEN
        SELECT admission_status INTO v_old_status
        FROM school.admission_application
        WHERE id = p_id AND org_id = p_org_id AND is_deleted = FALSE;

        v_new_status := UPPER(COALESCE(TRIM(p_data->>'admission_status'), TRIM(p_data->>'status'), v_old_status));
        v_remarks    := COALESCE(p_data->>'remarks', 'Application updated.');

        UPDATE school.admission_application
        SET academic_year        = COALESCE(TRIM(p_data->>'academic_year'), academic_year),
            application_date     = COALESCE((p_data->>'application_date')::DATE, application_date),
            admission_type       = COALESCE(TRIM(p_data->>'admission_type'), admission_type),
            admission_class      = COALESCE(TRIM(p_data->>'admission_class'), admission_class),
            section              = COALESCE(TRIM(p_data->>'section'), section),
            student_first_name   = COALESCE(TRIM(p_data->>'student_first_name'), student_first_name),
            student_middle_name  = COALESCE(TRIM(p_data->>'student_middle_name'), student_middle_name),
            student_last_name    = COALESCE(TRIM(p_data->>'student_last_name'), student_last_name),
            gender               = COALESCE(TRIM(p_data->>'gender'), gender),
            dob                  = COALESCE((p_data->>'dob')::DATE, dob),
            blood_group          = COALESCE(TRIM(p_data->>'blood_group'), blood_group),
            nationality          = COALESCE(TRIM(p_data->>'nationality'), nationality),
            religion             = COALESCE(TRIM(p_data->>'religion'), religion),
            caste                = COALESCE(TRIM(p_data->>'caste'), caste),
            category             = COALESCE(TRIM(p_data->>'category'), category),
            mother_tongue        = COALESCE(TRIM(p_data->>'mother_tongue'), mother_tongue),
            aadhaar_no           = COALESCE(TRIM(p_data->>'aadhaar_no'), aadhaar_no),
            previous_school      = COALESCE(TRIM(p_data->>'previous_school'), previous_school),
            previous_class       = COALESCE(TRIM(p_data->>'previous_class'), previous_class),
            student_photo        = COALESCE(TRIM(p_data->>'student_photo'), student_photo),
            father_name          = COALESCE(TRIM(p_data->>'father_name'), father_name),
            father_mobile        = COALESCE(TRIM(p_data->>'father_mobile'), father_mobile),
            father_email         = COALESCE(LOWER(TRIM(p_data->>'father_email')), father_email),
            father_occupation    = COALESCE(TRIM(p_data->>'father_occupation'), father_occupation),
            mother_name          = COALESCE(TRIM(p_data->>'mother_name'), mother_name),
            mother_mobile        = COALESCE(TRIM(p_data->>'mother_mobile'), mother_mobile),
            mother_email         = COALESCE(LOWER(TRIM(p_data->>'mother_email')), mother_email),
            mother_occupation    = COALESCE(TRIM(p_data->>'mother_occupation'), mother_occupation),
            guardian_name        = COALESCE(TRIM(p_data->>'guardian_name'), guardian_name),
            guardian_mobile      = COALESCE(TRIM(p_data->>'guardian_mobile'), guardian_mobile),
            relationship         = COALESCE(TRIM(p_data->>'relationship'), relationship),
            address_line1        = COALESCE(TRIM(p_data->>'address_line1'), address_line1),
            address_line2        = COALESCE(TRIM(p_data->>'address_line2'), address_line2),
            city                 = COALESCE(TRIM(p_data->>'city'), city),
            district             = COALESCE(TRIM(p_data->>'district'), district),
            state                = COALESCE(TRIM(p_data->>'state'), state),
            country              = COALESCE(TRIM(p_data->>'country'), country),
            pincode              = COALESCE(TRIM(p_data->>'pincode'), pincode),
            transport_required   = COALESCE((p_data->>'transport_required')::BOOLEAN, transport_required),
            hostel_required      = COALESCE((p_data->>'hostel_required')::BOOLEAN, hostel_required),
            special_child        = COALESCE((p_data->>'special_child')::BOOLEAN, special_child),
            medical_condition    = COALESCE(TRIM(p_data->>'medical_condition'), medical_condition),
            remarks              = v_remarks,
            admission_status     = v_new_status,
            updated_by           = p_user_id,
            updated_at           = CURRENT_TIMESTAMP
        WHERE id = p_id AND org_id = p_org_id AND is_deleted = FALSE;

        -- Record Status History if status changed
        IF v_old_status <> v_new_status THEN
            INSERT INTO school.admission_status_history (
                org_id,
                admission_id,
                old_status,
                new_status,
                remarks,
                changed_by,
                created_at
            ) VALUES (
                p_org_id,
                p_id,
                v_old_status,
                v_new_status,
                'Status changed during application update: ' || v_remarks,
                p_user_id,
                CURRENT_TIMESTAMP
            );
        END IF;

        -- Retrieve full updated record for response payload (inline to avoid fn_get_admission arg-count dependency)
        SELECT jsonb_build_object(
            'success', TRUE,
            'message', 'Admission application updated successfully.',
            'data',
                to_jsonb(a)
                || jsonb_build_object(
                    'student_full_name',
                    concat_ws(' ', a.student_first_name, a.student_middle_name, a.student_last_name)
                )
                || jsonb_build_object(
                    'documents',
                    COALESCE(
                        (SELECT jsonb_agg(
                            jsonb_build_object(
                                'id', d.id,
                                'org_id', d.org_id,
                                'admission_id', d.admission_id,
                                'document_name', d.document_name,
                                'document_type', d.document_type,
                                's3_key', d.s3_key,
                                'verified', d.verified,
                                'verified_by', d.verified_by,
                                'verified_at', d.verified_at,
                                'created_at', d.created_at
                            )
                        )
                        FROM school.admission_document d
                        WHERE d.admission_id = a.id AND d.org_id = a.org_id),
                        '[]'::jsonb
                    )
                )
                || jsonb_build_object(
                    'status_history',
                    COALESCE(
                        (SELECT jsonb_agg(
                            jsonb_build_object(
                                'id', h.id,
                                'org_id', h.org_id,
                                'admission_id', h.admission_id,
                                'old_status', h.old_status,
                                'new_status', h.new_status,
                                'remarks', h.remarks,
                                'changed_by', h.changed_by,
                                'created_at', h.created_at
                            )
                            ORDER BY h.created_at DESC
                        )
                        FROM school.admission_status_history h
                        WHERE h.admission_id = a.id AND h.org_id = a.org_id),
                        '[]'::jsonb
                    )
                )
        )
        INTO p_response
        FROM school.admission_application a
        WHERE a.id = p_id AND a.org_id = p_org_id AND a.is_deleted = FALSE;
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 3: DELETE (SOFT DELETE ONLY)
    -- =========================================================================
    IF p_action = 'DELETE' THEN
        SELECT admission_status INTO v_old_status
        FROM school.admission_application
        WHERE id = p_id AND org_id = p_org_id AND is_deleted = FALSE;

        UPDATE school.admission_application
        SET is_deleted       = TRUE,
            is_active        = FALSE,
            admission_status = 'CANCELLED',
            updated_by       = p_user_id,
            updated_at       = CURRENT_TIMESTAMP
        WHERE id = p_id AND org_id = p_org_id AND is_deleted = FALSE;

        -- Log status history for cancellation
        INSERT INTO school.admission_status_history (
            org_id,
            admission_id,
            old_status,
            new_status,
            remarks,
            changed_by,
            created_at
        ) VALUES (
            p_org_id,
            p_id,
            v_old_status,
            'CANCELLED',
            COALESCE(p_data->>'remarks', 'Soft deleted / cancelled by user request.'),
            p_user_id,
            CURRENT_TIMESTAMP
        );

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Admission application record successfully soft-deleted.',
            'id', p_id
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 4: STATUS_UPDATE WORKFLOW
    -- =========================================================================
    IF p_action = 'STATUS_UPDATE' THEN
        SELECT admission_status INTO v_old_status
        FROM school.admission_application
        WHERE id = p_id AND org_id = p_org_id AND is_deleted = FALSE;

        v_new_status := UPPER(TRIM(COALESCE(p_data->>'admission_status', p_data->>'status')));
        v_remarks    := COALESCE(p_data->>'remarks', 'Status updated.');

        UPDATE school.admission_application
        SET admission_status = v_new_status,
            remarks          = v_remarks,
            updated_by       = p_user_id,
            updated_at       = CURRENT_TIMESTAMP
        WHERE id = p_id AND org_id = p_org_id AND is_deleted = FALSE;

        -- Record Audit History
        INSERT INTO school.admission_status_history (
            org_id,
            admission_id,
            old_status,
            new_status,
            remarks,
            changed_by,
            created_at
        ) VALUES (
            p_org_id,
            p_id,
            v_old_status,
            v_new_status,
            v_remarks,
            p_user_id,
            CURRENT_TIMESTAMP
        );

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Admission status updated from ' || v_old_status || ' to ' || v_new_status || '.',
            'data', jsonb_build_object(
                'id', p_id,
                'old_status', v_old_status,
                'new_status', v_new_status,
                'updated_at', CURRENT_TIMESTAMP
            )
        );
        RETURN;
    END IF;

EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'SQLSTATE: %, SQLERRM: %', SQLSTATE, SQLERRM;

        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DATABASE',
            'message', SQLERRM,
            'detail', SQLSTATE,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_save_admission(IN p_action character varying, IN p_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_save_admission(IN p_action character varying, IN p_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb) IS 'Centralized stored procedure mapping all 53 columns of school.admission_application, document verification, and status history.';


--
-- Name: sp_save_class(character varying, bigint, bigint, jsonb, bigint, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_save_class(IN p_action character varying, IN p_class_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint DEFAULT 0, INOUT p_response jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation_res JSONB;
    v_new_class_id BIGINT;
    v_class_code VARCHAR(50);
    v_class_name VARCHAR(100);
    v_desc TEXT;
    v_status VARCHAR(30);
    v_section_item JSONB;
    v_sec_code VARCHAR(50);
    v_sec_name VARCHAR(100);
    v_sec_desc TEXT;
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Business Rules
    v_validation_res := school.fn_validate_class(p_action, p_org_id, p_data, p_class_id);
    IF NOT (v_validation_res->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation_res->>'error_code',
            'message', v_validation_res->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 1: CREATE CLASS (WITH OPTIONAL INITIAL SECTIONS)
    -- =========================================================================
    IF p_action = 'CREATE' THEN
        v_class_name := TRIM(p_data->>'class_name');
        v_class_code := COALESCE(NULLIF(TRIM(p_data->>'class_code'), ''), school.fn_generate_class_code(p_org_id));
        v_desc := NULLIF(TRIM(p_data->>'description'), '');
        v_status := COALESCE(NULLIF(TRIM(p_data->>'status'), ''), 'Active');

        INSERT INTO school.class_master (
            org_id,
            class_name,
            class_code,
            description,
            status,
            is_active,
            created_by,
            created_at,
            updated_by,
            updated_at,
            is_deleted
        ) VALUES (
            p_org_id,
            v_class_name,
            v_class_code,
            v_desc,
            v_status,
            (v_status = 'Active'),
            p_user_id,
            CURRENT_TIMESTAMP,
            p_user_id,
            CURRENT_TIMESTAMP,
            FALSE
        )
        RETURNING class_id INTO v_new_class_id;

        -- Insert optional initial sections if provided in payload
        IF p_data->'sections' IS NOT NULL AND jsonb_typeof(p_data->'sections') = 'array' THEN
            FOR v_section_item IN SELECT * FROM jsonb_array_elements(p_data->'sections')
            LOOP
                v_sec_name := TRIM(v_section_item->>'section_name');
                IF v_sec_name <> '' THEN
                    v_sec_code := COALESCE(NULLIF(TRIM(v_section_item->>'section_code'), ''), school.fn_generate_section_code(p_org_id));
                    v_sec_desc := NULLIF(TRIM(v_section_item->>'description'), '');

                    INSERT INTO school.class_section (
                        class_id,
                        org_id,
                        section_name,
                        section_code,
                        description,
                        status,
                        is_active,
                        created_by,
                        created_at,
                        updated_by,
                        updated_at,
                        is_deleted
                    ) VALUES (
                        v_new_class_id,
                        p_org_id,
                        v_sec_name,
                        v_sec_code,
                        v_sec_desc,
                        COALESCE(NULLIF(TRIM(v_section_item->>'status'), ''), 'Active'),
                        TRUE,
                        p_user_id,
                        CURRENT_TIMESTAMP,
                        p_user_id,
                        CURRENT_TIMESTAMP,
                        FALSE
                    );
                END IF;
            END LOOP;
        END IF;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Class created successfully.',
            'data', (school.fn_get_class(p_org_id, v_new_class_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 2: UPDATE CLASS
    -- =========================================================================
    ELSIF p_action = 'UPDATE' THEN
        UPDATE school.class_master
        SET
            class_name = COALESCE(NULLIF(TRIM(p_data->>'class_name'), ''), class_name),
            description = CASE WHEN p_data ? 'description' THEN NULLIF(TRIM(p_data->>'description'), '') ELSE description END,
            status = COALESCE(NULLIF(TRIM(p_data->>'status'), ''), status),
            is_active = CASE 
                WHEN p_data ? 'is_active' THEN (p_data->>'is_active')::BOOLEAN 
                WHEN p_data ? 'status' THEN ((p_data->>'status') = 'Active')
                ELSE is_active 
            END,
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_id = p_class_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Class updated successfully.',
            'data', (school.fn_get_class(p_org_id, p_class_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 3: STATUS UPDATE
    -- =========================================================================
    ELSIF p_action = 'STATUS_UPDATE' THEN
        v_status := TRIM(p_data->>'status');

        UPDATE school.class_master
        SET
            status = v_status,
            is_active = (v_status = 'Active'),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_id = p_class_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Class status updated to ' || v_status || ' successfully.',
            'data', (school.fn_get_class(p_org_id, p_class_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 4: SOFT DELETE CLASS & ITS SECTIONS
    -- =========================================================================
    ELSIF p_action = 'DELETE' THEN
        UPDATE school.class_master
        SET
            is_deleted = TRUE,
            is_active = FALSE,
            status = 'Archived',
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_id = p_class_id
          AND org_id = p_org_id;

        -- Soft delete child sections
        UPDATE school.class_section
        SET
            is_deleted = TRUE,
            is_active = FALSE,
            status = 'Inactive',
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_id = p_class_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Class and its sections deleted successfully.',
            'data', jsonb_build_object('class_id', p_class_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

EXCEPTION
    WHEN unique_violation THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DUPLICATE_KEY',
            'message', 'Unique constraint violation: ' || SQLERRM,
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
$$;


--
-- Name: sp_save_document(bigint, character varying, bigint, character varying, character varying, text, bigint, character varying, bigint, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_save_document(IN p_org_id bigint, IN p_module character varying, IN p_entity_id bigint, IN p_document_name character varying, IN p_document_type character varying, IN p_s3_key text, IN p_file_size bigint DEFAULT NULL::bigint, IN p_mime_type character varying DEFAULT NULL::character varying, IN p_user_id bigint DEFAULT 0, INOUT p_response jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_doc_id BIGINT;
    v_exists BOOLEAN;
    v_new_doc JSONB;
BEGIN
    -- 1. Tenant validation
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_TENANT_REQUIRED',
            'message', 'org_id is mandatory.'
        );
        RETURN;
    END IF;

    -- 2. Validate mandatory parameters
    IF p_module IS NULL OR TRIM(p_module) = '' THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_MODULE_REQUIRED',
            'message', 'module parameter is required (ADMISSION or TEACHER).'
        );
        RETURN;
    END IF;

    IF p_entity_id IS NULL OR p_entity_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_ENTITY_ID_REQUIRED',
            'message', 'entity_id is mandatory.'
        );
        RETURN;
    END IF;

    IF p_document_type IS NULL OR TRIM(p_document_type) = '' THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DOC_TYPE_REQUIRED',
            'message', 'document_type is mandatory.'
        );
        RETURN;
    END IF;

    IF p_s3_key IS NULL OR TRIM(p_s3_key) = '' THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_S3_KEY_REQUIRED',
            'message', 's3_key is mandatory.'
        );
        RETURN;
    END IF;

    -- 3. Branch by Module
    IF UPPER(TRIM(p_module)) = 'ADMISSION' THEN
        -- Verify Admission Application exists and belongs to tenant
        SELECT EXISTS(
            SELECT 1 FROM school.admission_application
            WHERE id = p_entity_id AND org_id = p_org_id AND is_deleted = FALSE
        ) INTO v_exists;

        IF NOT v_exists THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_ADMISSION_NOT_FOUND',
                'message', 'Admission application record not found or does not belong to tenant.'
            );
            RETURN;
        END IF;

        -- Insert into school.admission_document
        INSERT INTO school.admission_document (
            org_id,
            admission_id,
            document_name,
            document_type,
            s3_key,
            verified,
            created_at
        ) VALUES (
            p_org_id,
            p_entity_id,
            COALESCE(p_document_name, p_document_type),
            p_document_type,
            p_s3_key,
            FALSE,
            CURRENT_TIMESTAMP
        )
        RETURNING id INTO v_doc_id;

        SELECT jsonb_build_object(
            'id', d.id,
            'org_id', d.org_id,
            'admission_id', d.admission_id,
            'document_name', d.document_name,
            'document_type', d.document_type,
            's3_key', d.s3_key,
            'verified', d.verified,
            'created_at', d.created_at
        )
        INTO v_new_doc
        FROM school.admission_document d
        WHERE d.id = v_doc_id;

    ELSIF UPPER(TRIM(p_module)) = 'TEACHER' THEN
        -- Verify Teacher exists and belongs to tenant
        SELECT EXISTS(
            SELECT 1 FROM school.teacher_details
            WHERE teacher_id = p_entity_id AND org_id = p_org_id AND is_deleted = FALSE
        ) INTO v_exists;

        IF NOT v_exists THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_TEACHER_NOT_FOUND',
                'message', 'Teacher record not found or does not belong to tenant.'
            );
            RETURN;
        END IF;

        -- Insert into school.teacher_document
        INSERT INTO school.teacher_document (
            org_id,
            teacher_id,
            document_name,
            document_type,
            s3_key,
            file_size_bytes,
            mime_type,
            verified,
            created_by,
            created_at
        ) VALUES (
            p_org_id,
            p_entity_id,
            COALESCE(p_document_name, p_document_type),
            p_document_type,
            p_s3_key,
            p_file_size,
            p_mime_type,
            FALSE,
            p_user_id,
            CURRENT_TIMESTAMP
        )
        RETURNING id INTO v_doc_id;

        SELECT jsonb_build_object(
            'id', t.id,
            'org_id', t.org_id,
            'teacher_id', t.teacher_id,
            'document_name', t.document_name,
            'document_type', t.document_type,
            's3_key', t.s3_key,
            'file_size_bytes', t.file_size_bytes,
            'mime_type', t.mime_type,
            'verified', t.verified,
            'created_at', t.created_at
        )
        INTO v_new_doc
        FROM school.teacher_document t
        WHERE t.id = v_doc_id;

    ELSE
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_MODULE',
            'message', 'Invalid module specified. Supported: ADMISSION, TEACHER.'
        );
        RETURN;
    END IF;

    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Document metadata saved successfully.',
        'data', v_new_doc
    );
END;
$$;


--
-- Name: sp_save_section(character varying, bigint, bigint, jsonb, bigint, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_save_section(IN p_action character varying, IN p_section_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint DEFAULT 0, INOUT p_response jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation_res JSONB;
    v_new_section_id BIGINT;
    v_class_id BIGINT;
    v_sec_code VARCHAR(50);
    v_sec_name VARCHAR(100);
    v_desc TEXT;
    v_status VARCHAR(30);
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Business Rules
    v_validation_res := school.fn_validate_section(p_action, p_org_id, p_data, p_section_id);
    IF NOT (v_validation_res->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation_res->>'error_code',
            'message', v_validation_res->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 1: CREATE SECTION
    -- =========================================================================
    IF p_action = 'CREATE' THEN
        v_class_id := (p_data->>'class_id')::BIGINT;
        v_sec_name := TRIM(p_data->>'section_name');
        v_sec_code := COALESCE(NULLIF(TRIM(p_data->>'section_code'), ''), school.fn_generate_section_code(p_org_id));
        v_desc := NULLIF(TRIM(p_data->>'description'), '');
        v_status := COALESCE(NULLIF(TRIM(p_data->>'status'), ''), 'Active');

        INSERT INTO school.class_section (
            class_id,
            org_id,
            section_name,
            section_code,
            description,
            status,
            is_active,
            created_by,
            created_at,
            updated_by,
            updated_at,
            is_deleted
        ) VALUES (
            v_class_id,
            p_org_id,
            v_sec_name,
            v_sec_code,
            v_desc,
            v_status,
            (v_status = 'Active'),
            p_user_id,
            CURRENT_TIMESTAMP,
            p_user_id,
            CURRENT_TIMESTAMP,
            FALSE
        )
        RETURNING class_section_id INTO v_new_section_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Section created successfully.',
            'data', (school.fn_get_section(p_org_id, v_new_section_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 2: UPDATE SECTION
    -- =========================================================================
    ELSIF p_action = 'UPDATE' THEN
        UPDATE school.class_section
        SET
            section_name = COALESCE(NULLIF(TRIM(p_data->>'section_name'), ''), section_name),
            description = CASE WHEN p_data ? 'description' THEN NULLIF(TRIM(p_data->>'description'), '') ELSE description END,
            status = COALESCE(NULLIF(TRIM(p_data->>'status'), ''), status),
            is_active = CASE 
                WHEN p_data ? 'is_active' THEN (p_data->>'is_active')::BOOLEAN 
                WHEN p_data ? 'status' THEN ((p_data->>'status') = 'Active')
                ELSE is_active 
            END,
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_section_id = p_section_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Section updated successfully.',
            'data', (school.fn_get_section(p_org_id, p_section_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 3: STATUS UPDATE
    -- =========================================================================
    ELSIF p_action = 'STATUS_UPDATE' THEN
        v_status := TRIM(p_data->>'status');

        UPDATE school.class_section
        SET
            status = v_status,
            is_active = (v_status = 'Active'),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_section_id = p_section_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Section status updated to ' || v_status || ' successfully.',
            'data', (school.fn_get_section(p_org_id, p_section_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 4: SOFT DELETE SECTION
    -- =========================================================================
    ELSIF p_action = 'DELETE' THEN
        UPDATE school.class_section
        SET
            is_deleted = TRUE,
            is_active = FALSE,
            status = 'Inactive',
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_section_id = p_section_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Section deleted successfully.',
            'data', jsonb_build_object('class_section_id', p_section_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

EXCEPTION
    WHEN unique_violation THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DUPLICATE_KEY',
            'message', 'Unique constraint violation: ' || SQLERRM,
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
$$;


--
-- Name: sp_save_session(character varying, bigint, bigint, jsonb, bigint, jsonb); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_save_session(IN p_action character varying, IN p_session_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint DEFAULT 0, INOUT p_response jsonb DEFAULT NULL::jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation_res JSONB;
    v_new_session_id BIGINT;
    v_class_id BIGINT;
    v_ses_code VARCHAR(50);
    v_ses_name VARCHAR(100);
    v_desc TEXT;
    v_status VARCHAR(30);
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Business Rules
    v_validation_res := school.fn_validate_session(p_action, p_org_id, p_data, p_session_id);
    IF NOT (v_validation_res->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation_res->>'error_code',
            'message', v_validation_res->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 1: CREATE SESSION
    -- =========================================================================
    IF p_action = 'CREATE' THEN
        v_class_id := (p_data->>'class_id')::BIGINT;
        v_ses_name := TRIM(p_data->>'session_name');
        v_ses_code := COALESCE(NULLIF(TRIM(p_data->>'session_code'), ''), school.fn_generate_session_code(p_org_id));
        v_desc := NULLIF(TRIM(p_data->>'description'), '');
        v_status := COALESCE(NULLIF(TRIM(p_data->>'status'), ''), 'Active');

        INSERT INTO school.class_session (
            class_id,
            org_id,
            session_name,
            session_code,
            description,
            status,
            is_active,
            created_by,
            created_at,
            updated_by,
            updated_at,
            is_deleted
        ) VALUES (
            v_class_id,
            p_org_id,
            v_ses_name,
            v_ses_code,
            v_desc,
            v_status,
            (v_status = 'Active'),
            p_user_id,
            CURRENT_TIMESTAMP,
            p_user_id,
            CURRENT_TIMESTAMP,
            FALSE
        )
        RETURNING class_session_id INTO v_new_session_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Session created successfully.',
            'data', (school.fn_get_session(p_org_id, v_new_session_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 2: UPDATE SESSION
    -- =========================================================================
    ELSIF p_action = 'UPDATE' THEN
        UPDATE school.class_session
        SET
            session_name = COALESCE(NULLIF(TRIM(p_data->>'session_name'), ''), session_name),
            description = CASE WHEN p_data ? 'description' THEN NULLIF(TRIM(p_data->>'description'), '') ELSE description END,
            status = COALESCE(NULLIF(TRIM(p_data->>'status'), ''), status),
            is_active = CASE 
                WHEN p_data ? 'is_active' THEN (p_data->>'is_active')::BOOLEAN 
                WHEN p_data ? 'status' THEN ((p_data->>'status') = 'Active')
                ELSE is_active 
            END,
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_session_id = p_session_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Session updated successfully.',
            'data', (school.fn_get_session(p_org_id, p_session_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 3: STATUS UPDATE
    -- =========================================================================
    ELSIF p_action = 'STATUS_UPDATE' THEN
        v_status := TRIM(p_data->>'status');

        UPDATE school.class_session
        SET
            status = v_status,
            is_active = (v_status = 'Active'),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_session_id = p_session_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Session status updated to ' || v_status || ' successfully.',
            'data', (school.fn_get_session(p_org_id, p_session_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 4: SOFT DELETE SESSION
    -- =========================================================================
    ELSIF p_action = 'DELETE' THEN
        UPDATE school.class_session
        SET
            is_deleted = TRUE,
            is_active = FALSE,
            status = 'Inactive',
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE class_session_id = p_session_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Session deleted successfully.',
            'data', jsonb_build_object('class_session_id', p_session_id, 'is_deleted', TRUE),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

EXCEPTION
    WHEN unique_violation THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DUPLICATE_KEY',
            'message', 'Unique constraint violation: ' || SQLERRM,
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
$$;


--
-- Name: sp_save_student(character varying, bigint, bigint, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_save_student(IN p_action character varying, IN p_student_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation_res JSONB;
    v_admission_id BIGINT;
    v_new_student_id BIGINT;
    v_student_code VARCHAR(30);
    v_registration_no VARCHAR(50);
    v_adm_class VARCHAR(50);
    v_adm_section VARCHAR(30);
    v_adm_year VARCHAR(20);
    v_target_class VARCHAR(50);
    v_target_section VARCHAR(30);
    v_target_year VARCHAR(20);
    v_target_roll VARCHAR(30);
    v_target_emis VARCHAR(50);
    v_target_status VARCHAR(30);
    v_remarks TEXT;
BEGIN
    p_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Execute Centralized Multi-Tenant Business Validation
    v_validation_res := school.fn_validate_student(p_action, p_org_id, p_data, p_student_id);

    IF NOT (v_validation_res->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation_res->>'error_code',
            'message', v_validation_res->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 1: IMPORT STUDENT FROM APPROVED ADMISSION
    -- =========================================================================
    IF p_action = 'IMPORT' THEN
        v_admission_id := (COALESCE(p_data->>'admission_id', p_data->>'id'))::BIGINT;

        -- Baseline from admission record
        SELECT 
            admission_class,
            section,
            academic_year
        INTO 
            v_adm_class,
            v_adm_section,
            v_adm_year
        FROM school.admission_application
        WHERE id = v_admission_id
          AND org_id = p_org_id;

        v_target_class := COALESCE(NULLIF(TRIM(p_data->>'class_id'), ''), NULLIF(TRIM(p_data->>'admission_class'), ''), v_adm_class, 'Class 1');
        v_target_section := COALESCE(NULLIF(TRIM(p_data->>'section_id'), ''), NULLIF(TRIM(p_data->>'section'), ''), v_adm_section);
        v_target_year := COALESCE(NULLIF(TRIM(p_data->>'academic_year'), ''), v_adm_year, TO_CHAR(CURRENT_DATE, 'YYYY') || '-' || (TO_CHAR(CURRENT_DATE, 'YY')::INT + 1)::TEXT);
        v_target_roll := NULLIF(TRIM(p_data->>'roll_no'), '');
        v_target_emis := NULLIF(TRIM(p_data->>'emis_no'), '');
        v_target_status := COALESCE(NULLIF(TRIM(p_data->>'student_status'), ''), NULLIF(TRIM(p_data->>'status'), ''), 'Active');

        -- Generate Sequential Identifiers
        v_student_code := school.fn_generate_student_code(p_org_id);
        v_registration_no := school.fn_generate_registration_no(p_org_id, v_target_year);

        -- Insert Student Master Record
        INSERT INTO school.student_master (
            org_id,
            admission_id,
            student_code,
            registration_no,
            roll_no,
            emis_no,
            academic_year,
            class_id,
            section_id,
            student_status,
            admission_imported_at,
            is_active,
            created_by,
            created_at,
            updated_by,
            updated_at,
            is_deleted
        ) VALUES (
            p_org_id,
            v_admission_id,
            v_student_code,
            v_registration_no,
            v_target_roll,
            v_target_emis,
            v_target_year,
            v_target_class,
            v_target_section,
            v_target_status,
            CURRENT_TIMESTAMP,
            TRUE,
            p_user_id,
            CURRENT_TIMESTAMP,
            p_user_id,
            CURRENT_TIMESTAMP,
            FALSE
        )
        RETURNING student_id INTO v_new_student_id;

        -- Return full student profile
        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Student record imported and enrolled successfully.',
            'data', (school.fn_get_student(p_org_id, v_new_student_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 2: UPDATE STUDENT ACADEMIC & ENROLLMENT MAPPING
    -- =========================================================================
    ELSIF p_action = 'UPDATE' THEN
        UPDATE school.student_master
        SET
            roll_no = COALESCE(NULLIF(TRIM(p_data->>'roll_no'), ''), roll_no),
            emis_no = COALESCE(NULLIF(TRIM(p_data->>'emis_no'), ''), emis_no),
            class_id = COALESCE(NULLIF(TRIM(p_data->>'class_id'), ''), NULLIF(TRIM(p_data->>'admission_class'), ''), class_id),
            section_id = COALESCE(NULLIF(TRIM(p_data->>'section_id'), ''), NULLIF(TRIM(p_data->>'section'), ''), section_id),
            academic_year = COALESCE(NULLIF(TRIM(p_data->>'academic_year'), ''), academic_year),
            student_status = COALESCE(NULLIF(TRIM(p_data->>'student_status'), ''), NULLIF(TRIM(p_data->>'status'), ''), student_status),
            is_active = COALESCE((p_data->>'is_active')::BOOLEAN, is_active),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE student_id = p_student_id
          AND org_id = p_org_id
          AND is_deleted = FALSE;

        -- Update student photo on admission_application if provided
        IF p_data->>'student_photo' IS NOT NULL AND TRIM(p_data->>'student_photo') <> '' THEN
            UPDATE school.admission_application
            SET student_photo = TRIM(p_data->>'student_photo'),
                updated_at = CURRENT_TIMESTAMP,
                updated_by = p_user_id
            WHERE id = (SELECT admission_id FROM school.student_master WHERE student_id = p_student_id AND org_id = p_org_id)
              AND org_id = p_org_id;
        END IF;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Student academic details updated successfully.',
            'data', (school.fn_get_student(p_org_id, p_student_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 3: STATUS UPDATE
    -- =========================================================================
    ELSIF p_action = 'STATUS_UPDATE' THEN
        v_target_status := TRIM(COALESCE(p_data->>'student_status', p_data->>'status'));

        UPDATE school.student_master
        SET
            student_status = v_target_status,
            is_active = (v_target_status ILIKE 'Active'),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE student_id = p_student_id
          AND org_id = p_org_id
          AND is_deleted = FALSE;

        -- Update student photo on admission_application if provided
        IF p_data->>'student_photo' IS NOT NULL AND TRIM(p_data->>'student_photo') <> '' THEN
            UPDATE school.admission_application
            SET student_photo = TRIM(p_data->>'student_photo'),
                updated_at = CURRENT_TIMESTAMP,
                updated_by = p_user_id
            WHERE id = (SELECT admission_id FROM school.student_master WHERE student_id = p_student_id AND org_id = p_org_id)
              AND org_id = p_org_id;
        END IF;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Student status updated to ' || v_target_status || ' successfully.',
            'data', (school.fn_get_student(p_org_id, p_student_id))->'data',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;

    -- =========================================================================
    -- ACTION 4: SOFT DELETE
    -- =========================================================================
    ELSIF p_action = 'DELETE' THEN
        v_remarks := COALESCE(p_data->>'remarks', 'Student soft deleted.');

        UPDATE school.student_master
        SET
            is_deleted = TRUE,
            is_active = FALSE,
            student_status = 'Withdrawn',
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE student_id = p_student_id
          AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Student record deleted successfully.',
            'data', jsonb_build_object(
                'student_id', p_student_id,
                'org_id', p_org_id,
                'is_deleted', TRUE
            ),
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

EXCEPTION
    WHEN unique_violation THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DUPLICATE_KEY',
            'message', 'Duplicate key constraint violation occurred: ' || SQLERRM,
            'timestamp', CURRENT_TIMESTAMP
        );
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DB',
            'message', 'Database error occurred: ' || SQLERRM,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_save_student(IN p_action character varying, IN p_student_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_save_student(IN p_action character varying, IN p_student_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb) IS 'Unified stored procedure handling IMPORT, UPDATE, STATUS_UPDATE, and DELETE actions for Student Master.';


--
-- Name: sp_save_teacher(character varying, bigint, bigint, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_save_teacher(IN p_action character varying, IN p_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation_res JSONB;
    v_teacher_id BIGINT;
    v_teacher_code VARCHAR(50);
    v_first_name VARCHAR(100);
    v_middle_name VARCHAR(100);
    v_last_name VARCHAR(100);
    v_full_name VARCHAR(255);
    v_status VARCHAR(50);
    v_basic_salary NUMERIC(12,2);
    v_hra NUMERIC(12,2);
    v_da NUMERIC(12,2);
    v_medical NUMERIC(12,2);
    v_conveyance NUMERIC(12,2);
    v_special NUMERIC(12,2);
    v_other_allow NUMERIC(12,2);
    v_gross NUMERIC(12,2);
    v_pf NUMERIC(12,2);
    v_esi NUMERIC(12,2);
    v_pt NUMERIC(12,2);
    v_it NUMERIC(12,2);
    v_other_ded NUMERIC(12,2);
    v_total_ded NUMERIC(12,2);
    v_net NUMERIC(12,2);
    v_dob DATE;
    v_joining_date DATE;
BEGIN
    p_action := UPPER(TRIM(p_action));

    -- Step 1: Execute Centralized Business Validation Function
    v_validation_res := school.fn_validate_teacher(p_action, p_org_id, p_data, p_id);
    
    IF NOT (v_validation_res->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation_res->>'error_code',
            'message', v_validation_res->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 1: CREATE TEACHER
    -- =========================================================================
    IF p_action = 'CREATE' THEN
        v_first_name  := TRIM(p_data->>'first_name');
        v_middle_name := NULLIF(TRIM(p_data->>'middle_name'), '');
        v_last_name   := TRIM(p_data->>'last_name');
        v_full_name   := v_first_name || COALESCE(' ' || v_middle_name, '') || ' ' || v_last_name;
        v_status      := COALESCE(NULLIF(TRIM(p_data->>'status'), ''), 'Active');

        -- Parse dates
        IF p_data->>'date_of_birth' IS NOT NULL AND p_data->>'date_of_birth' <> '' THEN
            v_dob := (p_data->>'date_of_birth')::DATE;
        ELSIF p_data->>'dob' IS NOT NULL AND p_data->>'dob' <> '' THEN
            v_dob := (p_data->>'dob')::DATE;
        END IF;

        IF p_data->>'joining_date' IS NOT NULL AND p_data->>'joining_date' <> '' THEN
            v_joining_date := (p_data->>'joining_date')::DATE;
        ELSE
            v_joining_date := CURRENT_DATE;
        END IF;

        -- Generate Sequential Teacher Code
        v_teacher_code := COALESCE(NULLIF(TRIM(p_data->>'teacher_code'), ''), school.fn_generate_teacher_code(p_org_id));

        -- 1. Insert teacher_details
        INSERT INTO school.teacher_details (
            org_id,
            teacher_code,
            first_name,
            middle_name,
            last_name,
            full_name,
            gender,
            date_of_birth,
            marital_status,
            email,
            phone,
            address_line_1,
            address_line_2,
            city,
            state,
            country,
            postal_code,
            emergency_contact_name,
            emergency_contact_phone,
            emergency_contact_relationship,
            qualification,
            specialization,
            experience_years,
            primary_subject,
            secondary_subject,
            languages_known,
            cognito_user_id,
            login_enabled,
            role,
            user_type,
            status,
            total_leaves,
            created_by,
            updated_by,
            created_at,
            updated_at,
            is_active,
            is_deleted
        ) VALUES (
            p_org_id,
            v_teacher_code,
            v_first_name,
            v_middle_name,
            v_last_name,
            v_full_name,
            TRIM(p_data->>'gender'),
            v_dob,
            NULLIF(TRIM(p_data->>'marital_status'), ''),
            LOWER(TRIM(p_data->>'email')),
            TRIM(p_data->>'phone'),
            NULLIF(TRIM(p_data->>'address_line_1'), ''),
            NULLIF(TRIM(p_data->>'address_line_2'), ''),
            NULLIF(TRIM(p_data->>'city'), ''),
            NULLIF(TRIM(p_data->>'state'), ''),
            COALESCE(NULLIF(TRIM(p_data->>'country'), ''), 'India'),
            NULLIF(TRIM(p_data->>'postal_code'), ''),
            NULLIF(TRIM(p_data->>'emergency_contact_name'), ''),
            NULLIF(TRIM(p_data->>'emergency_contact_phone'), ''),
            NULLIF(TRIM(p_data->>'emergency_contact_relationship'), ''),
            NULLIF(TRIM(p_data->>'qualification'), ''),
            NULLIF(TRIM(p_data->>'specialization'), ''),
            COALESCE((p_data->>'experience_years')::NUMERIC, 0),
            NULLIF(TRIM(p_data->>'primary_subject'), ''),
            NULLIF(TRIM(p_data->>'secondary_subject'), ''),
            NULLIF(TRIM(p_data->>'languages_known'), ''),
            NULLIF(TRIM(p_data->>'cognito_user_id'), ''),
            COALESCE((p_data->>'login_enabled')::BOOLEAN, FALSE),
            CASE WHEN UPPER(TRIM(COALESCE(p_data->>'role', p_data->>'user_type', 'TEACHER'))) = 'ADMIN' THEN 'ADMIN' ELSE 'TEACHER' END,
            CASE WHEN UPPER(TRIM(COALESCE(p_data->>'user_type', p_data->>'role', 'TEACHER'))) = 'ADMIN' THEN 'ADMIN' ELSE 'TEACHER' END,
            v_status,
            COALESCE((p_data->>'total_leaves')::INT, 18),
            p_user_id,
            p_user_id,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP,
            TRUE,
            FALSE
        ) RETURNING teacher_id INTO v_teacher_id;

        -- 2. Insert teacher_employment
        INSERT INTO school.teacher_employment (
            org_id,
            teacher_id,
            employee_number,
            department,
            designation,
            employment_type,
            employment_status,
            joining_date,
            confirmation_date,
            reporting_manager,
            class_teacher_of,
            house_assigned,
            previous_school_name,
            previous_designation,
            previous_experience_years,
            total_experience_years,
            work_location,
            shift_name,
            remarks,
            created_by,
            updated_by,
            created_at,
            updated_at
        ) VALUES (
            p_org_id,
            v_teacher_id,
            COALESCE(NULLIF(TRIM(p_data->>'employee_number'), ''), 'EMP-' || v_teacher_code),
            TRIM(p_data->>'department'),
            TRIM(p_data->>'designation'),
            COALESCE(NULLIF(TRIM(p_data->>'employment_type'), ''), 'Full-Time'),
            COALESCE(NULLIF(TRIM(p_data->>'employment_status'), ''), 'Permanent'),
            v_joining_date,
            NULLIF(p_data->>'confirmation_date', '')::DATE,
            NULLIF(TRIM(p_data->>'reporting_manager'), ''),
            NULLIF(TRIM(p_data->>'class_teacher_of'), ''),
            NULLIF(TRIM(p_data->>'house_assigned'), ''),
            NULLIF(TRIM(p_data->>'previous_school_name'), ''),
            NULLIF(TRIM(p_data->>'previous_designation'), ''),
            COALESCE((p_data->>'previous_experience_years')::NUMERIC, 0),
            COALESCE((p_data->>'total_experience_years')::NUMERIC, (p_data->>'experience_years')::NUMERIC, 0),
            NULLIF(TRIM(p_data->>'work_location'), ''),
            COALESCE(NULLIF(TRIM(p_data->>'shift_name'), ''), 'Morning'),
            NULLIF(TRIM(p_data->>'remarks'), ''),
            p_user_id,
            p_user_id,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP
        );

        -- 3. Calculate payroll values
        v_basic_salary := COALESCE((p_data->>'basic_salary')::NUMERIC, 0);
        v_hra          := COALESCE((p_data->>'hra_amount')::NUMERIC, 0);
        v_da           := COALESCE((p_data->>'da_amount')::NUMERIC, 0);
        v_medical      := COALESCE((p_data->>'medical_allowance')::NUMERIC, 0);
        v_conveyance   := COALESCE((p_data->>'conveyance_allowance')::NUMERIC, 0);
        v_special      := COALESCE((p_data->>'special_allowance')::NUMERIC, 0);
        v_other_allow  := COALESCE((p_data->>'other_allowance')::NUMERIC, 0);
        v_gross        := COALESCE((p_data->>'gross_salary')::NUMERIC, v_basic_salary + v_hra + v_da + v_medical + v_conveyance + v_special + v_other_allow);

        v_pf           := COALESCE((p_data->>'pf_amount')::NUMERIC, 0);
        v_esi          := COALESCE((p_data->>'esi_amount')::NUMERIC, 0);
        v_pt           := COALESCE((p_data->>'professional_tax')::NUMERIC, 0);
        v_it           := COALESCE((p_data->>'income_tax')::NUMERIC, 0);
        v_other_ded    := COALESCE((p_data->>'other_deductions')::NUMERIC, 0);
        v_total_ded    := COALESCE((p_data->>'total_deductions')::NUMERIC, v_pf + v_esi + v_pt + v_it + v_other_ded);
        v_net          := COALESCE((p_data->>'net_salary')::NUMERIC, v_gross - v_total_ded);

        -- 4. Insert teacher_payroll
        INSERT INTO school.teacher_payroll (
            org_id,
            teacher_id,
            salary_structure,
            basic_salary,
            hra_amount,
            da_amount,
            medical_allowance,
            conveyance_allowance,
            special_allowance,
            other_allowance,
            gross_salary,
            pf_applicable,
            pf_amount,
            esi_applicable,
            esi_amount,
            professional_tax,
            income_tax,
            other_deductions,
            total_deductions,
            net_salary,
            bank_name,
            account_holder_name,
            account_number,
            ifsc_code,
            branch_name,
            upi_id,
            payment_mode,
            salary_effective_from,
            created_by,
            updated_by,
            created_at,
            updated_at
        ) VALUES (
            p_org_id,
            v_teacher_id,
            COALESCE(NULLIF(TRIM(p_data->>'salary_structure'), ''), 'Standard'),
            v_basic_salary,
            v_hra,
            v_da,
            v_medical,
            v_conveyance,
            v_special,
            v_other_allow,
            v_gross,
            COALESCE((p_data->>'pf_applicable')::BOOLEAN, TRUE),
            v_pf,
            COALESCE((p_data->>'esi_applicable')::BOOLEAN, FALSE),
            v_esi,
            v_pt,
            v_it,
            v_other_ded,
            v_total_ded,
            v_net,
            NULLIF(TRIM(p_data->>'bank_name'), ''),
            NULLIF(TRIM(p_data->>'account_holder_name'), ''),
            NULLIF(TRIM(p_data->>'account_number'), ''),
            NULLIF(TRIM(p_data->>'ifsc_code'), ''),
            NULLIF(TRIM(p_data->>'branch_name'), ''),
            NULLIF(TRIM(p_data->>'upi_id'), ''),
            COALESCE(NULLIF(TRIM(p_data->>'payment_mode'), ''), 'Bank Transfer'),
            COALESCE(NULLIF(p_data->>'salary_effective_from', '')::DATE, v_joining_date),
            p_user_id,
            p_user_id,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP
        );

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Teacher record created successfully.',
            'data', jsonb_build_object(
                'teacher_id', v_teacher_id,
                'teacher_code', v_teacher_code,
                'full_name', v_full_name,
                'email', LOWER(TRIM(p_data->>'email')),
                'status', v_status
            )
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 2: UPDATE TEACHER
    -- =========================================================================
    IF p_action = 'UPDATE' THEN
        v_teacher_id := p_id;

        -- Fetch existing teacher_details for resilient fallback
        SELECT 
            first_name, middle_name, last_name, full_name, email
        INTO 
            v_first_name, v_middle_name, v_last_name, v_full_name
        FROM school.teacher_details
        WHERE teacher_id = v_teacher_id AND org_id = p_org_id AND is_deleted = FALSE;

        IF NOT FOUND THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_RECORD_NOT_FOUND',
                'message', 'Teacher record not found for update.',
                'timestamp', CURRENT_TIMESTAMP
            );
            RETURN;
        END IF;

        IF p_data ? 'first_name' AND TRIM(p_data->>'first_name') <> '' THEN
            v_first_name := TRIM(p_data->>'first_name');
        END IF;

        IF p_data ? 'middle_name' THEN
            v_middle_name := NULLIF(TRIM(p_data->>'middle_name'), '');
        END IF;

        IF p_data ? 'last_name' AND TRIM(p_data->>'last_name') <> '' THEN
            v_last_name := TRIM(p_data->>'last_name');
        END IF;

        v_full_name := v_first_name || COALESCE(' ' || v_middle_name, '') || ' ' || v_last_name;

        IF p_data->>'date_of_birth' IS NOT NULL AND p_data->>'date_of_birth' <> '' THEN
            v_dob := (p_data->>'date_of_birth')::DATE;
        ELSIF p_data->>'dob' IS NOT NULL AND p_data->>'dob' <> '' THEN
            v_dob := (p_data->>'dob')::DATE;
        END IF;

        -- 1. Update teacher_details
        UPDATE school.teacher_details
        SET
            first_name                     = v_first_name,
            middle_name                    = v_middle_name,
            last_name                      = v_last_name,
            full_name                      = v_full_name,
            gender                         = COALESCE(NULLIF(TRIM(p_data->>'gender'), ''), gender),
            date_of_birth                  = COALESCE(v_dob, date_of_birth),
            marital_status                 = CASE WHEN p_data ? 'marital_status' THEN NULLIF(TRIM(p_data->>'marital_status'), '') ELSE marital_status END,
            email                          = COALESCE(NULLIF(LOWER(TRIM(p_data->>'email')), ''), email),
            phone                          = COALESCE(NULLIF(TRIM(p_data->>'phone'), ''), phone),
            address_line_1                 = CASE WHEN p_data ? 'address_line_1' THEN NULLIF(TRIM(p_data->>'address_line_1'), '') ELSE address_line_1 END,
            address_line_2                 = CASE WHEN p_data ? 'address_line_2' THEN NULLIF(TRIM(p_data->>'address_line_2'), '') ELSE address_line_2 END,
            city                           = CASE WHEN p_data ? 'city' THEN NULLIF(TRIM(p_data->>'city'), '') ELSE city END,
            state                          = CASE WHEN p_data ? 'state' THEN NULLIF(TRIM(p_data->>'state'), '') ELSE state END,
            country                        = CASE WHEN p_data ? 'country' THEN COALESCE(NULLIF(TRIM(p_data->>'country'), ''), 'India') ELSE country END,
            postal_code                    = CASE WHEN p_data ? 'postal_code' THEN NULLIF(TRIM(p_data->>'postal_code'), '') ELSE postal_code END,
            emergency_contact_name         = CASE WHEN p_data ? 'emergency_contact_name' THEN NULLIF(TRIM(p_data->>'emergency_contact_name'), '') ELSE emergency_contact_name END,
            emergency_contact_phone        = CASE WHEN p_data ? 'emergency_contact_phone' THEN NULLIF(TRIM(p_data->>'emergency_contact_phone'), '') ELSE emergency_contact_phone END,
            emergency_contact_relationship = CASE WHEN p_data ? 'emergency_contact_relationship' THEN NULLIF(TRIM(p_data->>'emergency_contact_relationship'), '') ELSE emergency_contact_relationship END,
            qualification                  = CASE WHEN p_data ? 'qualification' THEN NULLIF(TRIM(p_data->>'qualification'), '') ELSE qualification END,
            specialization                 = CASE WHEN p_data ? 'specialization' THEN NULLIF(TRIM(p_data->>'specialization'), '') ELSE specialization END,
            experience_years               = CASE WHEN p_data ? 'experience_years' THEN COALESCE((p_data->>'experience_years')::NUMERIC, experience_years) ELSE experience_years END,
            primary_subject                = CASE WHEN p_data ? 'primary_subject' THEN NULLIF(TRIM(p_data->>'primary_subject'), '') ELSE primary_subject END,
            secondary_subject              = CASE WHEN p_data ? 'secondary_subject' THEN NULLIF(TRIM(p_data->>'secondary_subject'), '') ELSE secondary_subject END,
            languages_known                = CASE WHEN p_data ? 'languages_known' THEN NULLIF(TRIM(p_data->>'languages_known'), '') ELSE languages_known END,
            cognito_user_id                = CASE WHEN p_data ? 'cognito_user_id' THEN COALESCE(NULLIF(TRIM(p_data->>'cognito_user_id'), ''), cognito_user_id) ELSE cognito_user_id END,
            login_enabled                  = CASE WHEN p_data ? 'login_enabled' THEN COALESCE((p_data->>'login_enabled')::BOOLEAN, login_enabled) ELSE login_enabled END,
            role                           = CASE WHEN p_data ? 'role' OR p_data ? 'user_type' THEN (CASE WHEN UPPER(TRIM(COALESCE(p_data->>'role', p_data->>'user_type'))) = 'ADMIN' THEN 'ADMIN' ELSE 'TEACHER' END) ELSE role END,
            user_type                      = CASE WHEN p_data ? 'user_type' OR p_data ? 'role' THEN (CASE WHEN UPPER(TRIM(COALESCE(p_data->>'user_type', p_data->>'role'))) = 'ADMIN' THEN 'ADMIN' ELSE 'TEACHER' END) ELSE user_type END,
            status                         = CASE WHEN p_data ? 'status' THEN COALESCE(NULLIF(TRIM(p_data->>'status'), ''), status) ELSE status END,
            total_leaves                   = CASE WHEN p_data ? 'total_leaves' THEN COALESCE((p_data->>'total_leaves')::INT, total_leaves) ELSE total_leaves END,
            updated_by                     = p_user_id,
            updated_at                     = CURRENT_TIMESTAMP
        WHERE teacher_id = v_teacher_id AND org_id = p_org_id;

        -- 2. Upsert / Update teacher_employment
        IF EXISTS (SELECT 1 FROM school.teacher_employment WHERE teacher_id = v_teacher_id AND org_id = p_org_id) THEN
            UPDATE school.teacher_employment
            SET
                employee_number           = CASE WHEN p_data ? 'employee_number' THEN COALESCE(NULLIF(TRIM(p_data->>'employee_number'), ''), employee_number) ELSE employee_number END,
                department                = CASE WHEN p_data ? 'department' THEN COALESCE(NULLIF(TRIM(p_data->>'department'), ''), department) ELSE department END,
                designation               = CASE WHEN p_data ? 'designation' THEN COALESCE(NULLIF(TRIM(p_data->>'designation'), ''), designation) ELSE designation END,
                employment_type           = CASE WHEN p_data ? 'employment_type' THEN COALESCE(NULLIF(TRIM(p_data->>'employment_type'), ''), employment_type) ELSE employment_type END,
                employment_status         = CASE WHEN p_data ? 'employment_status' THEN COALESCE(NULLIF(TRIM(p_data->>'employment_status'), ''), employment_status) ELSE employment_status END,
                joining_date              = CASE WHEN p_data ? 'joining_date' THEN COALESCE(NULLIF(p_data->>'joining_date', '')::DATE, joining_date) ELSE joining_date END,
                confirmation_date         = CASE WHEN p_data ? 'confirmation_date' THEN NULLIF(p_data->>'confirmation_date', '')::DATE ELSE confirmation_date END,
                reporting_manager         = CASE WHEN p_data ? 'reporting_manager' THEN NULLIF(TRIM(p_data->>'reporting_manager'), '') ELSE reporting_manager END,
                class_teacher_of          = CASE WHEN p_data ? 'class_teacher_of' THEN NULLIF(TRIM(p_data->>'class_teacher_of'), '') ELSE class_teacher_of END,
                house_assigned            = CASE WHEN p_data ? 'house_assigned' THEN NULLIF(TRIM(p_data->>'house_assigned'), '') ELSE house_assigned END,
                previous_school_name      = CASE WHEN p_data ? 'previous_school_name' THEN NULLIF(TRIM(p_data->>'previous_school_name'), '') ELSE previous_school_name END,
                previous_designation      = CASE WHEN p_data ? 'previous_designation' THEN NULLIF(TRIM(p_data->>'previous_designation'), '') ELSE previous_designation END,
                previous_experience_years = CASE WHEN p_data ? 'previous_experience_years' THEN COALESCE((p_data->>'previous_experience_years')::NUMERIC, previous_experience_years) ELSE previous_experience_years END,
                total_experience_years    = CASE WHEN p_data ? 'total_experience_years' THEN COALESCE((p_data->>'total_experience_years')::NUMERIC, total_experience_years) ELSE total_experience_years END,
                work_location             = CASE WHEN p_data ? 'work_location' THEN NULLIF(TRIM(p_data->>'work_location'), '') ELSE work_location END,
                shift_name                = CASE WHEN p_data ? 'shift_name' THEN COALESCE(NULLIF(TRIM(p_data->>'shift_name'), ''), shift_name) ELSE shift_name END,
                last_working_date         = CASE WHEN p_data ? 'last_working_date' THEN NULLIF(p_data->>'last_working_date', '')::DATE ELSE last_working_date END,
                exit_reason               = CASE WHEN p_data ? 'exit_reason' THEN NULLIF(TRIM(p_data->>'exit_reason'), '') ELSE exit_reason END,
                remarks                   = CASE WHEN p_data ? 'remarks' THEN NULLIF(TRIM(p_data->>'remarks'), '') ELSE remarks END,
                updated_by                = p_user_id,
                updated_at                = CURRENT_TIMESTAMP
            WHERE teacher_id = v_teacher_id AND org_id = p_org_id;
        ELSE
            INSERT INTO school.teacher_employment (
                org_id, teacher_id, employee_number, department, designation, employment_type,
                employment_status, joining_date, reporting_manager, created_by, updated_by
            ) VALUES (
                p_org_id, v_teacher_id,
                COALESCE(NULLIF(TRIM(p_data->>'employee_number'), ''), 'EMP-' || v_teacher_id::TEXT),
                COALESCE(NULLIF(TRIM(p_data->>'department'), ''), 'General'),
                COALESCE(NULLIF(TRIM(p_data->>'designation'), ''), 'Teacher'),
                COALESCE(NULLIF(TRIM(p_data->>'employment_type'), ''), 'Full-Time'),
                COALESCE(NULLIF(TRIM(p_data->>'employment_status'), ''), 'Permanent'),
                COALESCE(NULLIF(p_data->>'joining_date', '')::DATE, CURRENT_DATE),
                NULLIF(TRIM(p_data->>'reporting_manager'), ''),
                p_user_id, p_user_id
            );
        END IF;

        -- 3. Calculate & Update payroll
        v_basic_salary := COALESCE((p_data->>'basic_salary')::NUMERIC, 0);
        v_hra          := COALESCE((p_data->>'hra_amount')::NUMERIC, 0);
        v_da           := COALESCE((p_data->>'da_amount')::NUMERIC, 0);
        v_medical      := COALESCE((p_data->>'medical_allowance')::NUMERIC, 0);
        v_conveyance   := COALESCE((p_data->>'conveyance_allowance')::NUMERIC, 0);
        v_special      := COALESCE((p_data->>'special_allowance')::NUMERIC, 0);
        v_other_allow  := COALESCE((p_data->>'other_allowance')::NUMERIC, 0);
        v_gross        := COALESCE((p_data->>'gross_salary')::NUMERIC, v_basic_salary + v_hra + v_da + v_medical + v_conveyance + v_special + v_other_allow);

        v_pf           := COALESCE((p_data->>'pf_amount')::NUMERIC, 0);
        v_esi          := COALESCE((p_data->>'esi_amount')::NUMERIC, 0);
        v_pt           := COALESCE((p_data->>'professional_tax')::NUMERIC, 0);
        v_it           := COALESCE((p_data->>'income_tax')::NUMERIC, 0);
        v_other_ded    := COALESCE((p_data->>'other_deductions')::NUMERIC, 0);
        v_total_ded    := COALESCE((p_data->>'total_deductions')::NUMERIC, v_pf + v_esi + v_pt + v_it + v_other_ded);
        v_net          := COALESCE((p_data->>'net_salary')::NUMERIC, v_gross - v_total_ded);

        IF EXISTS (SELECT 1 FROM school.teacher_payroll WHERE teacher_id = v_teacher_id AND org_id = p_org_id) THEN
            UPDATE school.teacher_payroll
            SET
                salary_structure      = CASE WHEN p_data ? 'salary_structure' THEN COALESCE(NULLIF(TRIM(p_data->>'salary_structure'), ''), salary_structure) ELSE salary_structure END,
                basic_salary          = CASE WHEN p_data ? 'basic_salary' THEN v_basic_salary ELSE basic_salary END,
                hra_amount            = CASE WHEN p_data ? 'hra_amount' THEN v_hra ELSE hra_amount END,
                da_amount             = CASE WHEN p_data ? 'da_amount' THEN v_da ELSE da_amount END,
                medical_allowance     = CASE WHEN p_data ? 'medical_allowance' THEN v_medical ELSE medical_allowance END,
                conveyance_allowance  = CASE WHEN p_data ? 'conveyance_allowance' THEN v_conveyance ELSE conveyance_allowance END,
                special_allowance     = CASE WHEN p_data ? 'special_allowance' THEN v_special ELSE special_allowance END,
                other_allowance       = CASE WHEN p_data ? 'other_allowance' THEN v_other_allow ELSE other_allowance END,
                gross_salary          = CASE WHEN p_data ? 'gross_salary' OR p_data ? 'basic_salary' THEN v_gross ELSE gross_salary END,
                pf_applicable         = CASE WHEN p_data ? 'pf_applicable' THEN COALESCE((p_data->>'pf_applicable')::BOOLEAN, pf_applicable) ELSE pf_applicable END,
                pf_amount             = CASE WHEN p_data ? 'pf_amount' THEN v_pf ELSE pf_amount END,
                esi_applicable        = CASE WHEN p_data ? 'esi_applicable' THEN COALESCE((p_data->>'esi_applicable')::BOOLEAN, esi_applicable) ELSE esi_applicable END,
                esi_amount            = CASE WHEN p_data ? 'esi_amount' THEN v_esi ELSE esi_amount END,
                professional_tax      = CASE WHEN p_data ? 'professional_tax' THEN v_pt ELSE professional_tax END,
                income_tax            = CASE WHEN p_data ? 'income_tax' THEN v_it ELSE income_tax END,
                other_deductions      = CASE WHEN p_data ? 'other_deductions' THEN v_other_ded ELSE other_deductions END,
                total_deductions      = CASE WHEN p_data ? 'total_deductions' OR p_data ? 'pf_amount' THEN v_total_ded ELSE total_deductions END,
                net_salary            = CASE WHEN p_data ? 'net_salary' OR p_data ? 'basic_salary' THEN v_net ELSE net_salary END,
                bank_name             = CASE WHEN p_data ? 'bank_name' THEN NULLIF(TRIM(p_data->>'bank_name'), '') ELSE bank_name END,
                account_holder_name   = CASE WHEN p_data ? 'account_holder_name' THEN NULLIF(TRIM(p_data->>'account_holder_name'), '') ELSE account_holder_name END,
                account_number        = CASE WHEN p_data ? 'account_number' THEN NULLIF(TRIM(p_data->>'account_number'), '') ELSE account_number END,
                ifsc_code             = CASE WHEN p_data ? 'ifsc_code' THEN NULLIF(TRIM(p_data->>'ifsc_code'), '') ELSE ifsc_code END,
                branch_name           = CASE WHEN p_data ? 'branch_name' THEN NULLIF(TRIM(p_data->>'branch_name'), '') ELSE branch_name END,
                upi_id                = CASE WHEN p_data ? 'upi_id' THEN NULLIF(TRIM(p_data->>'upi_id'), '') ELSE upi_id END,
                payment_mode          = CASE WHEN p_data ? 'payment_mode' THEN COALESCE(NULLIF(TRIM(p_data->>'payment_mode'), ''), payment_mode) ELSE payment_mode END,
                salary_effective_from = CASE WHEN p_data ? 'salary_effective_from' THEN COALESCE(NULLIF(p_data->>'salary_effective_from', '')::DATE, salary_effective_from) ELSE salary_effective_from END,
                updated_by            = p_user_id,
                updated_at            = CURRENT_TIMESTAMP
            WHERE teacher_id = v_teacher_id AND org_id = p_org_id;
        ELSE
            INSERT INTO school.teacher_payroll (
                org_id, teacher_id, salary_structure, basic_salary, gross_salary, net_salary,
                bank_name, account_number, ifsc_code, created_by, updated_by
            ) VALUES (
                p_org_id, v_teacher_id, 'Standard', v_basic_salary, v_gross, v_net,
                NULLIF(TRIM(p_data->>'bank_name'), ''), NULLIF(TRIM(p_data->>'account_number'), ''),
                NULLIF(TRIM(p_data->>'ifsc_code'), ''), p_user_id, p_user_id
            );
        END IF;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Teacher record updated successfully.',
            'data', jsonb_build_object(
                'teacher_id', v_teacher_id,
                'full_name', v_full_name,
                'email', LOWER(TRIM(COALESCE(p_data->>'email', v_first_name)))
            )
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 3: DELETE TEACHER (SOFT DELETE)
    -- =========================================================================
    IF p_action = 'DELETE' THEN
        v_teacher_id := p_id;

        UPDATE school.teacher_details
        SET
            is_deleted = TRUE,
            is_active  = FALSE,
            status     = 'Inactive',
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE teacher_id = v_teacher_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Teacher record deleted successfully.',
            'data', jsonb_build_object('teacher_id', v_teacher_id)
        );
        RETURN;
    END IF;

    -- =========================================================================
    -- ACTION 4: STATUS UPDATE
    -- =========================================================================
    IF p_action = 'STATUS_UPDATE' THEN
        v_teacher_id := p_id;
        v_status     := TRIM(COALESCE(p_data->>'status', p_data->>'teacher_status'));

        UPDATE school.teacher_details
        SET
            status     = v_status,
            is_active  = (UPPER(v_status) = 'ACTIVE'),
            updated_by = p_user_id,
            updated_at = CURRENT_TIMESTAMP
        WHERE teacher_id = v_teacher_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Teacher status updated successfully.',
            'data', jsonb_build_object(
                'teacher_id', v_teacher_id,
                'status', v_status
            )
        );
        RETURN;
    END IF;

END;
$$;


--
-- Name: PROCEDURE sp_save_teacher(IN p_action character varying, IN p_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_save_teacher(IN p_action character varying, IN p_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb) IS 'Transactional procedure supporting CREATE, UPDATE, DELETE, and STATUS_UPDATE for teacher master and linked records.';


--
-- Name: sp_update_event(bigint, bigint, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_update_event(IN p_event_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_validation JSONB;
    v_media JSONB;
    v_order INT := 1;
    v_thumbnail TEXT := NULL;
    v_first_image_url TEXT := NULL;
    v_updated_record JSONB;
BEGIN
    -- 1. Business Validation
    v_validation := school.fn_validate_event('UPDATE', p_org_id, p_data, p_event_id);
    IF NOT (v_validation->>'is_valid')::BOOLEAN THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', v_validation->>'error_code',
            'message', v_validation->>'error_message',
            'timestamp', CURRENT_TIMESTAMP
        );
        RETURN;
    END IF;

    -- Extract explicit thumbnail or derive from first image
    v_thumbnail := NULLIF(TRIM(p_data->>'thumbnail_image_url'), '');

    IF v_thumbnail IS NULL AND p_data ? 'contents' THEN
        FOR v_media IN SELECT * FROM jsonb_array_elements(p_data->'contents')
        LOOP
            IF UPPER(TRIM(v_media->>'content_type')) = 'IMAGE' AND v_first_image_url IS NULL THEN
                v_first_image_url := TRIM(v_media->>'content_url');
            END IF;
        END LOOP;
        v_thumbnail := v_first_image_url;
    END IF;

    -- 2. Update Event Master Record
    UPDATE school.event_master
    SET
        event_title              = COALESCE(NULLIF(TRIM(p_data->>'event_title'), ''), event_title),
        event_short_description  = CASE WHEN p_data ? 'event_short_description' THEN NULLIF(TRIM(p_data->>'event_short_description'), '') ELSE event_short_description END,
        event_description        = CASE WHEN p_data ? 'event_description' THEN NULLIF(TRIM(p_data->>'event_description'), '') ELSE event_description END,
        event_type               = COALESCE(NULLIF(UPPER(TRIM(p_data->>'event_type')), ''), event_type),
        event_status             = COALESCE(NULLIF(UPPER(TRIM(p_data->>'event_status')), ''), event_status),
        publish_status           = COALESCE(NULLIF(UPPER(TRIM(p_data->>'publish_status')), ''), publish_status),
        event_start_date         = CASE WHEN p_data ? 'event_start_date' AND NULLIF(TRIM(p_data->>'event_start_date'), '') IS NOT NULL THEN (p_data->>'event_start_date')::TIMESTAMP ELSE event_start_date END,
        event_end_date           = CASE WHEN p_data ? 'event_end_date' THEN CASE WHEN NULLIF(TRIM(p_data->>'event_end_date'), '') IS NOT NULL THEN (p_data->>'event_end_date')::TIMESTAMP ELSE NULL END ELSE event_end_date END,
        thumbnail_image_url      = COALESCE(v_thumbnail, thumbnail_image_url),
        updated_by               = p_user_id,
        updated_at               = CURRENT_TIMESTAMP
    WHERE event_id = p_event_id
      AND org_id = p_org_id
      AND is_deleted = FALSE;

    -- 3. Synchronize Contents (if 'contents' key provided)
    IF p_data ? 'contents' AND jsonb_typeof(p_data->'contents') = 'array' THEN
        -- Delete existing contents for this event
        DELETE FROM school.event_content
        WHERE event_id = p_event_id AND org_id = p_org_id;

        FOR v_media IN SELECT * FROM jsonb_array_elements(p_data->'contents')
        LOOP
            INSERT INTO school.event_content (
                org_id,
                event_id,
                content_type,
                content_url,
                file_name,
                display_order,
                created_by,
                created_at,
                is_deleted
            ) VALUES (
                p_org_id,
                p_event_id,
                UPPER(TRIM(v_media->>'content_type')),
                TRIM(v_media->>'content_url'),
                NULLIF(TRIM(v_media->>'file_name'), ''),
                COALESCE((v_media->>'display_order')::INT, v_order),
                p_user_id,
                CURRENT_TIMESTAMP,
                FALSE
            );
            v_order := v_order + 1;
        END LOOP;
    END IF;

    -- 4. Retrieve Updated Event with Contents
    SELECT to_jsonb(e) || jsonb_build_object(
        'contents', COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'event_content_id', c.event_content_id,
                        'org_id', c.org_id,
                        'event_id', c.event_id,
                        'content_type', c.content_type,
                        'content_url', c.content_url,
                        'file_name', c.file_name,
                        'display_order', c.display_order,
                        'created_at', c.created_at
                    ) ORDER BY c.display_order ASC, c.event_content_id ASC
                )
                FROM school.event_content c
                WHERE c.event_id = e.event_id AND c.org_id = e.org_id AND c.is_deleted = FALSE
            ), '[]'::jsonb
        )
    )
    INTO v_updated_record
    FROM school.event_master e
    WHERE e.event_id = p_event_id AND e.org_id = p_org_id AND e.is_deleted = FALSE;

    p_response := jsonb_build_object(
        'success', TRUE,
        'message', 'Event updated successfully.',
        'data', v_updated_record,
        'timestamp', CURRENT_TIMESTAMP
    );

EXCEPTION
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DATABASE',
            'message', SQLERRM,
            'detail', SQLSTATE,
            'timestamp', CURRENT_TIMESTAMP
        );
END;
$$;


--
-- Name: PROCEDURE sp_update_event(IN p_event_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb); Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON PROCEDURE school.sp_update_event(IN p_event_id bigint, IN p_org_id bigint, IN p_data jsonb, IN p_user_id bigint, OUT p_response jsonb) IS 'Updates event details and synchronizes contents within tenant org_id.';


--
-- Name: sp_update_mobile_user(bigint, bigint, character varying, character varying, character varying, text, character varying, jsonb, bigint); Type: PROCEDURE; Schema: school; Owner: -
--

CREATE PROCEDURE school.sp_update_mobile_user(IN p_id bigint, IN p_org_id bigint, IN p_email character varying, IN p_phone_number character varying, IN p_status character varying, IN p_password_hash text, IN p_parent_name character varying, IN p_mapped_student_ids jsonb, IN p_updated_by bigint, OUT p_response jsonb)
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_current_rec       RECORD;
    v_clean_email       VARCHAR;
    v_clean_phone       VARCHAR;
    v_status            VARCHAR;
BEGIN
    IF p_id IS NULL OR p_org_id IS NULL THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'id and org_id are required.');
        RETURN;
    END IF;

    SELECT * INTO v_current_rec
    FROM school.mobile_user_credentials
    WHERE id = p_id AND org_id = p_org_id;

    IF NOT FOUND THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'User credential not found.');
        RETURN;
    END IF;

    v_clean_email := CASE WHEN p_email IS NOT NULL AND TRIM(p_email) <> '' THEN LOWER(TRIM(p_email)) ELSE v_current_rec.email END;
    v_clean_phone := CASE WHEN p_phone_number IS NOT NULL AND TRIM(p_phone_number) <> '' THEN TRIM(p_phone_number) ELSE v_current_rec.phone_number END;
    v_status := CASE WHEN p_status IS NOT NULL AND TRIM(p_status) <> '' THEN UPPER(TRIM(p_status)) ELSE v_current_rec.status END;

    IF v_status NOT IN ('ACTIVE', 'INACTIVE') THEN
        p_response := jsonb_build_object('success', FALSE, 'message', 'status must be ACTIVE or INACTIVE.');
        RETURN;
    END IF;

    -- Validate unique email if changed
    IF v_clean_email <> v_current_rec.email THEN
        IF EXISTS (SELECT 1 FROM school.mobile_user_credentials WHERE org_id = p_org_id AND LOWER(email) = v_clean_email AND id <> p_id) THEN
            p_response := jsonb_build_object('success', FALSE, 'message', 'Email is already used by another user in this organization.');
            RETURN;
        END IF;
    END IF;

    -- Validate unique phone if changed
    IF v_clean_phone <> v_current_rec.phone_number THEN
        IF EXISTS (SELECT 1 FROM school.mobile_user_credentials WHERE org_id = p_org_id AND phone_number = v_clean_phone AND id <> p_id) THEN
            p_response := jsonb_build_object('success', FALSE, 'message', 'Phone number is already used by another user in this organization.');
            RETURN;
        END IF;
    END IF;

    UPDATE school.mobile_user_credentials
    SET email = v_clean_email,
        phone_number = v_clean_phone,
        status = v_status,
        parent_name = COALESCE(NULLIF(TRIM(p_parent_name), ''), parent_name),
        mapped_student_ids = COALESCE(p_mapped_student_ids, mapped_student_ids),
        password_hash = CASE WHEN p_password_hash IS NOT NULL AND p_password_hash <> '' THEN p_password_hash ELSE password_hash END,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_id AND org_id = p_org_id;

    p_response := jsonb_build_object('success', TRUE, 'message', 'User credential updated successfully.');
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: academic_calendar; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.academic_calendar (
    calendar_id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_year_id bigint NOT NULL,
    title character varying(200) NOT NULL,
    event_type character varying(50) NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    description text,
    is_holiday boolean DEFAULT false,
    target_audience character varying(50) DEFAULT 'ALL'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT academic_calendar_event_type_check CHECK (((event_type)::text = ANY ((ARRAY['HOLIDAY'::character varying, 'WORKING_DAY'::character varying, 'EXAM'::character varying, 'EVENT'::character varying, 'PTM'::character varying, 'OTHER'::character varying])::text[])))
);


--
-- Name: academic_calendar_calendar_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.academic_calendar_calendar_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: academic_calendar_calendar_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.academic_calendar_calendar_id_seq OWNED BY school.academic_calendar.calendar_id;


--
-- Name: academic_exam; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.academic_exam (
    exam_id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_year_id bigint NOT NULL,
    academic_set_id bigint NOT NULL,
    subject_name character varying(100) NOT NULL,
    teacher_id bigint NOT NULL,
    exam_name character varying(150) NOT NULL,
    exam_type character varying(50) DEFAULT 'OFFLINE'::character varying,
    exam_date date NOT NULL,
    max_marks numeric(5,2) NOT NULL,
    passing_marks numeric(5,2) DEFAULT 35,
    status character varying(30) DEFAULT 'SCHEDULED'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT academic_exam_exam_type_check CHECK (((exam_type)::text = ANY ((ARRAY['OFFLINE'::character varying, 'ONLINE'::character varying, 'PRACTICAL'::character varying, 'ORAL'::character varying, 'ASSIGNMENT'::character varying, 'UNIT_TEST'::character varying, 'MID_TERM'::character varying, 'FINAL_EXAM'::character varying, 'CUSTOM'::character varying])::text[]))),
    CONSTRAINT academic_exam_status_check CHECK (((status)::text = ANY ((ARRAY['SCHEDULED'::character varying, 'COMPLETED'::character varying, 'EVALUATED'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: academic_exam_exam_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.academic_exam_exam_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: academic_exam_exam_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.academic_exam_exam_id_seq OWNED BY school.academic_exam.exam_id;


--
-- Name: academic_set; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.academic_set (
    academic_set_id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_year_id bigint NOT NULL,
    class_id bigint NOT NULL,
    section character varying(50) NOT NULL,
    class_teacher_id bigint,
    room_number character varying(50),
    capacity integer DEFAULT 40,
    status character varying(30) DEFAULT 'ACTIVE'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT academic_set_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'ARCHIVED'::character varying])::text[])))
);


--
-- Name: academic_set_academic_set_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.academic_set_academic_set_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: academic_set_academic_set_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.academic_set_academic_set_id_seq OWNED BY school.academic_set.academic_set_id;


--
-- Name: academic_year; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.academic_year (
    academic_year_id bigint NOT NULL,
    org_id bigint NOT NULL,
    year_name character varying(50) NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    status character varying(30) DEFAULT 'INACTIVE'::character varying,
    is_active boolean DEFAULT false,
    description text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT academic_year_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'CLOSED'::character varying, 'UPCOMING'::character varying])::text[])))
);


--
-- Name: academic_year_academic_year_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.academic_year_academic_year_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: academic_year_academic_year_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.academic_year_academic_year_id_seq OWNED BY school.academic_year.academic_year_id;


--
-- Name: admission_application; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.admission_application (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    application_no character varying(30) NOT NULL,
    academic_year character varying(20) NOT NULL,
    application_date date DEFAULT CURRENT_DATE,
    admission_type character varying(30) DEFAULT 'New'::character varying,
    admission_class character varying(30) NOT NULL,
    section character varying(20),
    student_first_name character varying(100) NOT NULL,
    student_middle_name character varying(100),
    student_last_name character varying(100) NOT NULL,
    gender character varying(20) NOT NULL,
    dob date NOT NULL,
    blood_group character varying(10),
    nationality character varying(50),
    religion character varying(50),
    caste character varying(50),
    category character varying(50),
    mother_tongue character varying(50),
    aadhaar_no character varying(20),
    previous_school character varying(255),
    previous_class character varying(50),
    student_photo text,
    father_name character varying(150),
    father_mobile character varying(20),
    father_email character varying(150),
    father_occupation character varying(100),
    mother_name character varying(150),
    mother_mobile character varying(20),
    mother_email character varying(150),
    mother_occupation character varying(100),
    guardian_name character varying(150),
    guardian_mobile character varying(20),
    relationship character varying(30),
    address_line1 text,
    address_line2 text,
    city character varying(100),
    district character varying(100),
    state character varying(100),
    country character varying(100),
    pincode character varying(15),
    transport_required boolean DEFAULT false,
    hostel_required boolean DEFAULT false,
    special_child boolean DEFAULT false,
    medical_condition text,
    remarks text,
    admission_status character varying(30) DEFAULT 'Draft'::character varying,
    created_by bigint,
    updated_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    is_active boolean DEFAULT true,
    is_deleted boolean DEFAULT false
);


--
-- Name: admission_application_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.admission_application_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admission_application_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.admission_application_id_seq OWNED BY school.admission_application.id;


--
-- Name: admission_document; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.admission_document (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    admission_id bigint NOT NULL,
    document_name character varying(255) NOT NULL,
    document_type character varying(50) NOT NULL,
    s3_key text NOT NULL,
    verified boolean DEFAULT false,
    verified_by bigint,
    verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: admission_document_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.admission_document_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admission_document_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.admission_document_id_seq OWNED BY school.admission_document.id;


--
-- Name: admission_status_history; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.admission_status_history (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    admission_id bigint NOT NULL,
    old_status character varying(50),
    new_status character varying(50) NOT NULL,
    remarks text,
    changed_by bigint,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: admission_status_history_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.admission_status_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admission_status_history_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.admission_status_history_id_seq OWNED BY school.admission_status_history.id;


--
-- Name: attendance_details; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.attendance_details (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    attendance_header_id bigint NOT NULL,
    student_id bigint NOT NULL,
    status_id integer NOT NULL,
    morning_status character varying(20) DEFAULT 'PRESENT'::character varying NOT NULL,
    afternoon_status character varying(20) DEFAULT 'PRESENT'::character varying NOT NULL,
    morning_remarks text,
    afternoon_remarks text,
    remarks text,
    is_deleted boolean DEFAULT false,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: TABLE attendance_details; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.attendance_details IS 'Stores exception records with session-level statuses (morning_status, afternoon_status).';


--
-- Name: attendance_details_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.attendance_details_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: attendance_details_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.attendance_details_id_seq OWNED BY school.attendance_details.id;


--
-- Name: attendance_header; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.attendance_header (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_id bigint NOT NULL,
    class_id bigint NOT NULL,
    section_id bigint NOT NULL,
    attendance_date date NOT NULL,
    teacher_id bigint NOT NULL,
    total_students integer DEFAULT 0 NOT NULL,
    absent_count integer DEFAULT 0 NOT NULL,
    leave_count integer DEFAULT 0 NOT NULL,
    morning_absent_count integer DEFAULT 0 NOT NULL,
    morning_leave_count integer DEFAULT 0 NOT NULL,
    afternoon_absent_count integer DEFAULT 0 NOT NULL,
    afternoon_leave_count integer DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'SUBMITTED'::character varying NOT NULL,
    remarks text,
    is_deleted boolean DEFAULT false,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_attendance_header_status CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'SUBMITTED'::character varying])::text[])))
);


--
-- Name: TABLE attendance_header; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.attendance_header IS 'Daily attendance header record per class section and date with session breakdowns.';


--
-- Name: attendance_header_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.attendance_header_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: attendance_header_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.attendance_header_id_seq OWNED BY school.attendance_header.id;


--
-- Name: attendance_status_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.attendance_status_master (
    id integer NOT NULL,
    status_code character varying(20) NOT NULL,
    status_name character varying(50) NOT NULL,
    short_name character varying(10) NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: TABLE attendance_status_master; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.attendance_status_master IS 'Global master table defining standard attendance statuses (PRESENT, ABSENT, LEAVE).';


--
-- Name: attendance_status_master_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.attendance_status_master_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: attendance_status_master_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.attendance_status_master_id_seq OWNED BY school.attendance_status_master.id;


--
-- Name: class_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.class_master (
    class_id bigint NOT NULL,
    org_id bigint NOT NULL,
    class_name character varying(100) NOT NULL,
    class_code character varying(50) NOT NULL,
    description text,
    status character varying(30) DEFAULT 'Active'::character varying,
    is_active boolean DEFAULT true,
    created_by bigint DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_by bigint DEFAULT 0,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    is_deleted boolean DEFAULT false
);


--
-- Name: TABLE class_master; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.class_master IS 'Master table storing multi-tenant class and grade definitions.';


--
-- Name: COLUMN class_master.class_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_master.class_id IS 'Unique serial primary key for the class.';


--
-- Name: COLUMN class_master.org_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_master.org_id IS 'Tenant organization identifier.';


--
-- Name: COLUMN class_master.class_name; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_master.class_name IS 'Name of the class (e.g. Grade 1, Class 10, Kindergarten).';


--
-- Name: COLUMN class_master.class_code; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_master.class_code IS 'System-generated unique class code (e.g. CLS-ORG1001-0001).';


--
-- Name: COLUMN class_master.description; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_master.description IS 'Optional description or curriculum notes for the class.';


--
-- Name: COLUMN class_master.status; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_master.status IS 'Lifecycle status: Active, Inactive, Archived.';


--
-- Name: class_master_class_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.class_master_class_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: class_master_class_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.class_master_class_id_seq OWNED BY school.class_master.class_id;


--
-- Name: class_section; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.class_section (
    class_section_id bigint NOT NULL,
    class_id bigint NOT NULL,
    org_id bigint NOT NULL,
    section_name character varying(100) NOT NULL,
    section_code character varying(50) NOT NULL,
    description text,
    status character varying(30) DEFAULT 'Active'::character varying,
    is_active boolean DEFAULT true,
    created_by bigint DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_by bigint DEFAULT 0,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    is_deleted boolean DEFAULT false
);


--
-- Name: TABLE class_section; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.class_section IS 'Stores sections (A, B, C) belonging to a class.';


--
-- Name: COLUMN class_section.class_section_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_section.class_section_id IS 'Unique serial primary key for the section.';


--
-- Name: COLUMN class_section.class_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_section.class_id IS 'Foreign key referencing school.class_master.';


--
-- Name: COLUMN class_section.org_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_section.org_id IS 'Tenant organization identifier.';


--
-- Name: COLUMN class_section.section_name; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_section.section_name IS 'Name of section (e.g. A, B, C, Morning).';


--
-- Name: COLUMN class_section.section_code; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_section.section_code IS 'System-generated unique section code (e.g. SEC-ORG1001-0001).';


--
-- Name: COLUMN class_section.status; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.class_section.status IS 'Lifecycle status: Active, Inactive.';


--
-- Name: class_section_class_section_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.class_section_class_section_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: class_section_class_section_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.class_section_class_section_id_seq OWNED BY school.class_section.class_section_id;


--
-- Name: class_subject; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.class_subject (
    subject_id bigint NOT NULL,
    org_id bigint NOT NULL,
    class_id bigint NOT NULL,
    subject_name character varying(100) NOT NULL,
    subject_code character varying(50),
    description text,
    status character varying(30) DEFAULT 'ACTIVE'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT class_subject_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))
);


--
-- Name: class_subject_subject_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.class_subject_subject_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: class_subject_subject_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.class_subject_subject_id_seq OWNED BY school.class_subject.subject_id;


--
-- Name: device_tokens; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.device_tokens (
    device_token_id bigint NOT NULL,
    org_id bigint NOT NULL,
    user_id bigint NOT NULL,
    role_type character varying(50) NOT NULL,
    fcm_token text NOT NULL,
    device_type character varying(50) DEFAULT 'ANDROID'::character varying,
    device_model character varying(100),
    app_version character varying(50),
    token_status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_on timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_on timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_used_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: TABLE device_tokens; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.device_tokens IS 'Stores mobile FCM device push tokens per user and organization.';


--
-- Name: COLUMN device_tokens.org_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.device_tokens.org_id IS 'Tenant organization identifier.';


--
-- Name: COLUMN device_tokens.user_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.device_tokens.user_id IS 'Associated user ID.';


--
-- Name: COLUMN device_tokens.role_type; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.device_tokens.role_type IS 'Role type: TEACHER, PARENT, ADMIN.';


--
-- Name: COLUMN device_tokens.fcm_token; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.device_tokens.fcm_token IS 'Firebase Cloud Messaging push notification token.';


--
-- Name: COLUMN device_tokens.device_type; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.device_tokens.device_type IS 'Platform: ANDROID, IOS, WEB.';


--
-- Name: COLUMN device_tokens.token_status; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.device_tokens.token_status IS 'Status: ACTIVE, INACTIVE, INVALID, EXPIRED.';


--
-- Name: device_tokens_device_token_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.device_tokens_device_token_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: device_tokens_device_token_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.device_tokens_device_token_id_seq OWNED BY school.device_tokens.device_token_id;


--
-- Name: event_content; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.event_content (
    event_content_id bigint NOT NULL,
    org_id bigint NOT NULL,
    event_id bigint NOT NULL,
    content_type character varying(50) NOT NULL,
    content_url text NOT NULL,
    file_name character varying(255),
    display_order integer DEFAULT 1,
    created_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    is_deleted boolean DEFAULT false,
    CONSTRAINT chk_event_content_type CHECK (((content_type)::text = ANY ((ARRAY['IMAGE'::character varying, 'YOUTUBE'::character varying])::text[])))
);


--
-- Name: TABLE event_content; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.event_content IS 'Stores event attachments including S3 uploaded images (up to 3) and YouTube video links (up to 1).';


--
-- Name: event_content_event_content_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.event_content_event_content_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: event_content_event_content_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.event_content_event_content_id_seq OWNED BY school.event_content.event_content_id;


--
-- Name: event_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.event_master (
    event_id bigint NOT NULL,
    org_id bigint NOT NULL,
    event_title character varying(255) NOT NULL,
    event_short_description character varying(500),
    event_description text,
    event_type character varying(50) NOT NULL,
    event_status character varying(50) DEFAULT 'UPCOMING'::character varying NOT NULL,
    publish_status character varying(50) DEFAULT 'DRAFT'::character varying NOT NULL,
    event_start_date timestamp without time zone NOT NULL,
    event_end_date timestamp without time zone,
    thumbnail_image_url text,
    created_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_by bigint,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    deleted_by bigint,
    deleted_at timestamp without time zone,
    is_deleted boolean DEFAULT false,
    CONSTRAINT chk_event_date_range CHECK (((event_end_date IS NULL) OR (event_end_date >= event_start_date))),
    CONSTRAINT chk_event_status CHECK (((event_status)::text = ANY ((ARRAY['UPCOMING'::character varying, 'ONGOING'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[]))),
    CONSTRAINT chk_event_type CHECK (((event_type)::text = ANY ((ARRAY['SCHOOL_EVENT'::character varying, 'CULTURAL'::character varying, 'SPORTS'::character varying, 'EXAM'::character varying, 'HOLIDAY'::character varying, 'MEETING'::character varying, 'ANNOUNCEMENT'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT chk_publish_status CHECK (((publish_status)::text = ANY ((ARRAY['DRAFT'::character varying, 'PUBLISHED'::character varying, 'ARCHIVED'::character varying])::text[])))
);


--
-- Name: TABLE event_master; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.event_master IS 'Master table storing multi-tenant school event details, scheduling, and publication states.';


--
-- Name: event_master_event_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.event_master_event_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: event_master_event_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.event_master_event_id_seq OWNED BY school.event_master.event_id;


--
-- Name: exam_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.exam_master (
    exam_master_id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_year_id bigint NOT NULL,
    class_id bigint NOT NULL,
    exam_name character varying(150) NOT NULL,
    exam_type character varying(50) NOT NULL,
    description text,
    start_date date,
    end_date date,
    status character varying(30) DEFAULT 'SCHEDULED'::character varying,
    is_published boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT exam_master_exam_type_check CHECK (((exam_type)::text = ANY ((ARRAY['UNIT_TEST'::character varying, 'MID_TERM'::character varying, 'FINAL_EXAM'::character varying, 'CUSTOM'::character varying])::text[]))),
    CONSTRAINT exam_master_status_check CHECK (((status)::text = ANY ((ARRAY['SCHEDULED'::character varying, 'ACTIVE'::character varying, 'COMPLETED'::character varying, 'PUBLISHED'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: exam_master_exam_master_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.exam_master_exam_master_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: exam_master_exam_master_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.exam_master_exam_master_id_seq OWNED BY school.exam_master.exam_master_id;


--
-- Name: exam_subject_config; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.exam_subject_config (
    config_id bigint NOT NULL,
    org_id bigint NOT NULL,
    exam_master_id bigint,
    academic_year_id bigint NOT NULL,
    academic_set_id bigint NOT NULL,
    subject_name character varying(100) NOT NULL,
    subject_code character varying(50),
    teacher_id bigint NOT NULL,
    exam_date date NOT NULL,
    max_marks numeric(5,2) DEFAULT 100 NOT NULL,
    passing_marks numeric(5,2) DEFAULT 35 NOT NULL,
    status character varying(30) DEFAULT 'SCHEDULED'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT exam_subject_config_status_check CHECK (((status)::text = ANY ((ARRAY['SCHEDULED'::character varying, 'EVALUATED'::character varying, 'PUBLISHED'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: exam_subject_config_config_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.exam_subject_config_config_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: exam_subject_config_config_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.exam_subject_config_config_id_seq OWNED BY school.exam_subject_config.config_id;


--
-- Name: holiday_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.holiday_master (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_id bigint NOT NULL,
    holiday_name character varying(150) NOT NULL,
    holiday_type character varying(50) DEFAULT 'SCHOOL'::character varying NOT NULL,
    holiday_date date NOT NULL,
    description text,
    is_active boolean DEFAULT true,
    is_deleted boolean DEFAULT false,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_holiday_type CHECK (((holiday_type)::text = ANY ((ARRAY['NATIONAL'::character varying, 'FESTIVAL'::character varying, 'SCHOOL'::character varying, 'LOCAL'::character varying, 'EMERGENCY'::character varying])::text[])))
);


--
-- Name: TABLE holiday_master; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.holiday_master IS 'Multi-tenant holiday registry per academic year used in attendance calculations.';


--
-- Name: holiday_master_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.holiday_master_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: holiday_master_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.holiday_master_id_seq OWNED BY school.holiday_master.id;


--
-- Name: mobile_user_credentials; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.mobile_user_credentials (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    user_type character varying(20) NOT NULL,
    teacher_id bigint,
    parent_name character varying(255),
    email character varying(150) NOT NULL,
    phone_number character varying(20) NOT NULL,
    password_hash text NOT NULL,
    mapped_student_ids jsonb DEFAULT '[]'::jsonb,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    profile_photo text,
    CONSTRAINT mobile_user_credentials_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[]))),
    CONSTRAINT mobile_user_credentials_user_type_check CHECK (((user_type)::text = ANY ((ARRAY['TEACHER'::character varying, 'PARENT'::character varying])::text[])))
);


--
-- Name: TABLE mobile_user_credentials; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.mobile_user_credentials IS 'Consolidated mobile app login credentials for Teachers and Parents.';


--
-- Name: COLUMN mobile_user_credentials.org_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.mobile_user_credentials.org_id IS 'Tenant organization identifier (Mandatory).';


--
-- Name: COLUMN mobile_user_credentials.user_type; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.mobile_user_credentials.user_type IS 'Type of mobile user: TEACHER or PARENT.';


--
-- Name: COLUMN mobile_user_credentials.teacher_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.mobile_user_credentials.teacher_id IS 'FK to school.teacher_details (mapped 1-to-1 for TEACHER).';


--
-- Name: COLUMN mobile_user_credentials.parent_name; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.mobile_user_credentials.parent_name IS 'Full name of parent/guardian (for PARENT).';


--
-- Name: COLUMN mobile_user_credentials.password_hash; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.mobile_user_credentials.password_hash IS 'bcrypt encrypted password hash. Plaintext is never stored.';


--
-- Name: COLUMN mobile_user_credentials.mapped_student_ids; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.mobile_user_credentials.mapped_student_ids IS 'JSON array of student_ids linked to this parent credential.';


--
-- Name: COLUMN mobile_user_credentials.status; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.mobile_user_credentials.status IS 'ACTIVE or INACTIVE login status.';


--
-- Name: mobile_user_credentials_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.mobile_user_credentials_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: mobile_user_credentials_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.mobile_user_credentials_id_seq OWNED BY school.mobile_user_credentials.id;


--
-- Name: notification_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.notification_master (
    notification_id bigint NOT NULL,
    org_id bigint NOT NULL,
    user_id bigint NOT NULL,
    role_type character varying(50) NOT NULL,
    title character varying(255) NOT NULL,
    message text NOT NULL,
    notification_type character varying(50) NOT NULL,
    reference_id character varying(100),
    is_read boolean DEFAULT false NOT NULL,
    created_on timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_by bigint DEFAULT 0,
    metadata jsonb DEFAULT '{}'::jsonb
);


--
-- Name: TABLE notification_master; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.notification_master IS 'Master table storing user notifications across multi-tenant school ERP.';


--
-- Name: COLUMN notification_master.notification_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.notification_id IS 'Unique serial primary key for notification.';


--
-- Name: COLUMN notification_master.org_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.org_id IS 'Mandatory tenant organization identifier.';


--
-- Name: COLUMN notification_master.user_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.user_id IS 'Recipient user ID (Teacher ID, Parent Credential ID, etc.).';


--
-- Name: COLUMN notification_master.role_type; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.role_type IS 'Role of the recipient: TEACHER, PARENT, ADMIN.';


--
-- Name: COLUMN notification_master.title; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.title IS 'Notification title or headline.';


--
-- Name: COLUMN notification_master.message; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.message IS 'Notification body text.';


--
-- Name: COLUMN notification_master.notification_type; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.notification_type IS 'Category: STUDENT_ABSENT, TEACHER_LEAVE_APPROVED, TEACHER_LEAVE_REJECTED, MARKS_ENTRY, etc.';


--
-- Name: COLUMN notification_master.reference_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.reference_id IS 'External reference ID (student_id, leave_id, exam_id, etc.).';


--
-- Name: COLUMN notification_master.is_read; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.is_read IS 'Read/Unread status flag.';


--
-- Name: COLUMN notification_master.created_on; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.created_on IS 'Timestamp when notification was created.';


--
-- Name: COLUMN notification_master.created_by; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.created_by IS 'User ID who triggered or created the notification.';


--
-- Name: COLUMN notification_master.metadata; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.notification_master.metadata IS 'Additional JSON payload (e.g. navigation route, subject, marks summary).';


--
-- Name: notification_master_notification_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.notification_master_notification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notification_master_notification_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.notification_master_notification_id_seq OWNED BY school.notification_master.notification_id;


--
-- Name: organization; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.organization (
    org_id bigint NOT NULL,
    org_code character varying(50) NOT NULL,
    organization_name character varying(255) NOT NULL,
    organization_type character varying(100) DEFAULT 'School'::character varying,
    contact_person character varying(150),
    email character varying(150) NOT NULL,
    phone_number character varying(25) NOT NULL,
    alternate_phone character varying(25),
    website character varying(255),
    address_line_1 text,
    address_line_2 text,
    city character varying(100),
    state character varying(100),
    country character varying(100) DEFAULT 'India'::character varying,
    postal_code character varying(20),
    timezone character varying(50) DEFAULT 'Asia/Kolkata'::character varying,
    currency character varying(10) DEFAULT 'INR'::character varying,
    date_format character varying(30) DEFAULT 'YYYY-MM-DD'::character varying,
    academic_year_start_month character varying(20) DEFAULT 'June'::character varying,
    logo_url text,
    status character varying(30) DEFAULT 'ACTIVE'::character varying,
    is_active boolean DEFAULT true,
    is_deleted boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint,
    CONSTRAINT chk_organization_status CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'SUSPENDED'::character varying, 'PENDING'::character varying])::text[])))
);


--
-- Name: TABLE organization; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.organization IS 'Master tenant table representing educational institutions/organizations in the multi-tenant ERP system.';


--
-- Name: COLUMN organization.org_id; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.organization.org_id IS 'Primary Key & unique tenant identifier used across all data tables and Lambda functions for tenant data isolation.';


--
-- Name: COLUMN organization.org_code; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.organization.org_code IS 'Unique human-readable tenant code (e.g., ORG-1001, SCH-DELHI).';


--
-- Name: COLUMN organization.organization_name; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.organization.organization_name IS 'Full legal or official name of the educational institution.';


--
-- Name: COLUMN organization.organization_type; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.organization.organization_type IS 'Type of institution: School, College, Academy, Tuition Centre, University, etc.';


--
-- Name: COLUMN organization.academic_year_start_month; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.organization.academic_year_start_month IS 'Starting month of the academic cycle (e.g., June, April, September).';


--
-- Name: COLUMN organization.status; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.organization.status IS 'Current operational status: ACTIVE, INACTIVE, SUSPENDED, PENDING.';


--
-- Name: organization_org_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.organization_org_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: organization_org_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.organization_org_id_seq OWNED BY school.organization.org_id;


--
-- Name: seq_class_code_org_1001; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.seq_class_code_org_1001
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: seq_section_code_org_1001; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.seq_section_code_org_1001
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_enrollment; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.student_enrollment (
    enrollment_id bigint NOT NULL,
    org_id bigint NOT NULL,
    student_id bigint NOT NULL,
    academic_year_id bigint NOT NULL,
    academic_set_id bigint NOT NULL,
    roll_number character varying(30),
    enrollment_date date DEFAULT CURRENT_DATE,
    status character varying(30) DEFAULT 'ENROLLED'::character varying,
    promoted_from_set_id bigint,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT student_enrollment_status_check CHECK (((status)::text = ANY ((ARRAY['ENROLLED'::character varying, 'PROMOTED'::character varying, 'DETAINED'::character varying, 'TRANSFERRED'::character varying, 'DROPOUT'::character varying])::text[])))
);


--
-- Name: student_enrollment_enrollment_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.student_enrollment_enrollment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_enrollment_enrollment_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.student_enrollment_enrollment_id_seq OWNED BY school.student_enrollment.enrollment_id;


--
-- Name: student_exam_marks; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.student_exam_marks (
    mark_id bigint NOT NULL,
    org_id bigint NOT NULL,
    exam_id bigint NOT NULL,
    student_id bigint NOT NULL,
    scored_marks numeric(5,2) DEFAULT 0 NOT NULL,
    is_absent boolean DEFAULT false,
    grade character varying(10),
    remarks text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false
);


--
-- Name: student_exam_marks_mark_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.student_exam_marks_mark_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_exam_marks_mark_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.student_exam_marks_mark_id_seq OWNED BY school.student_exam_marks.mark_id;


--
-- Name: student_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.student_master (
    student_id bigint NOT NULL,
    org_id bigint NOT NULL,
    admission_id bigint NOT NULL,
    student_code character varying(30) NOT NULL,
    registration_no character varying(50) NOT NULL,
    roll_no character varying(30),
    emis_no character varying(50),
    academic_year character varying(20) NOT NULL,
    class_id character varying(50) NOT NULL,
    section_id character varying(30),
    student_status character varying(30) DEFAULT 'Active'::character varying,
    admission_imported_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    is_active boolean DEFAULT true,
    created_by bigint,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    is_deleted boolean DEFAULT false
);


--
-- Name: student_master_student_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.student_master_student_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_master_student_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.student_master_student_id_seq OWNED BY school.student_master.student_id;


--
-- Name: subject_teacher_assignment; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.subject_teacher_assignment (
    assignment_id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_year_id bigint NOT NULL,
    academic_set_id bigint NOT NULL,
    subject_name character varying(100) NOT NULL,
    subject_code character varying(50),
    teacher_id bigint NOT NULL,
    periods_per_week integer DEFAULT 5,
    status character varying(30) DEFAULT 'ACTIVE'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT subject_teacher_assignment_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))
);


--
-- Name: subject_teacher_assignment_assignment_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.subject_teacher_assignment_assignment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: subject_teacher_assignment_assignment_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.subject_teacher_assignment_assignment_id_seq OWNED BY school.subject_teacher_assignment.assignment_id;


--
-- Name: teacher_details; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.teacher_details (
    teacher_id bigint NOT NULL,
    org_id bigint NOT NULL,
    teacher_code character varying(30) NOT NULL,
    email character varying(150) NOT NULL,
    user_type character varying(20) DEFAULT 'TEACHER'::character varying,
    role character varying(50) DEFAULT 'TEACHER'::character varying,
    first_name character varying(100) NOT NULL,
    middle_name character varying(100),
    last_name character varying(100) NOT NULL,
    full_name character varying(255),
    gender character varying(20) NOT NULL,
    date_of_birth date NOT NULL,
    marital_status character varying(30),
    phone character varying(20) NOT NULL,
    address_line_1 text,
    address_line_2 text,
    city character varying(100),
    state character varying(100),
    country character varying(100) DEFAULT 'India'::character varying,
    postal_code character varying(20),
    emergency_contact_name character varying(150),
    emergency_contact_phone character varying(20),
    emergency_contact_relationship character varying(50),
    qualification character varying(100),
    specialization character varying(100),
    experience_years numeric(4,1) DEFAULT 0,
    primary_subject character varying(100),
    secondary_subject character varying(100),
    languages_known character varying(255),
    cognito_user_id character varying(100),
    login_enabled boolean DEFAULT false,
    status character varying(30) DEFAULT 'Active'::character varying,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint,
    is_active boolean DEFAULT true,
    is_deleted boolean DEFAULT false,
    total_leaves integer,
    cognatio_user_id character varying(100),
    cognatio_email character varying(150)
);


--
-- Name: COLUMN teacher_details.total_leaves; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON COLUMN school.teacher_details.total_leaves IS 'Total annual leave quota allocated to the teacher.';


--
-- Name: teacher_details_teacher_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.teacher_details_teacher_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: teacher_details_teacher_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.teacher_details_teacher_id_seq OWNED BY school.teacher_details.teacher_id;


--
-- Name: teacher_document; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.teacher_document (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    teacher_id bigint NOT NULL,
    document_name character varying(150) NOT NULL,
    document_type character varying(50) NOT NULL,
    s3_key text NOT NULL,
    file_size_bytes bigint,
    mime_type character varying(100),
    verified boolean DEFAULT false,
    verified_by bigint,
    verified_at timestamp without time zone,
    created_by bigint,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    is_deleted boolean DEFAULT false
);


--
-- Name: TABLE teacher_document; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.teacher_document IS 'Stores uploaded document metadata for teachers with S3 key pointers.';


--
-- Name: teacher_document_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.teacher_document_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: teacher_document_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.teacher_document_id_seq OWNED BY school.teacher_document.id;


--
-- Name: teacher_employment; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.teacher_employment (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    teacher_id bigint NOT NULL,
    employee_number character varying(50) NOT NULL,
    department character varying(100) NOT NULL,
    designation character varying(100) NOT NULL,
    employment_type character varying(50) DEFAULT 'Full-Time'::character varying,
    employment_status character varying(50) DEFAULT 'Permanent'::character varying,
    joining_date date NOT NULL,
    confirmation_date date,
    reporting_manager character varying(150),
    class_teacher_of character varying(50),
    house_assigned character varying(50),
    previous_school_name character varying(255),
    previous_designation character varying(100),
    previous_experience_years numeric(4,1) DEFAULT 0,
    total_experience_years numeric(4,1) DEFAULT 0,
    work_location character varying(100),
    shift_name character varying(50) DEFAULT 'Morning'::character varying,
    last_working_date date,
    exit_reason text,
    remarks text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint
);


--
-- Name: teacher_employment_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.teacher_employment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: teacher_employment_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.teacher_employment_id_seq OWNED BY school.teacher_employment.id;


--
-- Name: teacher_leave; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.teacher_leave (
    leave_id bigint NOT NULL,
    org_id bigint NOT NULL,
    teacher_id bigint NOT NULL,
    leave_type character varying(50) NOT NULL,
    from_date date NOT NULL,
    to_date date NOT NULL,
    total_days numeric(4,1) NOT NULL,
    reason text NOT NULL,
    status character varying(20) DEFAULT 'PENDING'::character varying,
    admin_remark text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint,
    is_deleted boolean DEFAULT false,
    CONSTRAINT teacher_leave_status_check CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'APPROVED'::character varying, 'REJECTED'::character varying, 'CANCELLED'::character varying])::text[])))
);


--
-- Name: TABLE teacher_leave; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON TABLE school.teacher_leave IS 'Stores teacher leave applications, quotas, approval status, and remarks.';


--
-- Name: teacher_leave_leave_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.teacher_leave_leave_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: teacher_leave_leave_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.teacher_leave_leave_id_seq OWNED BY school.teacher_leave.leave_id;


--
-- Name: teacher_payroll; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.teacher_payroll (
    id bigint NOT NULL,
    org_id bigint NOT NULL,
    teacher_id bigint NOT NULL,
    salary_structure character varying(50) DEFAULT 'Standard'::character varying,
    basic_salary numeric(12,2) DEFAULT 0,
    hra_amount numeric(12,2) DEFAULT 0,
    da_amount numeric(12,2) DEFAULT 0,
    medical_allowance numeric(12,2) DEFAULT 0,
    conveyance_allowance numeric(12,2) DEFAULT 0,
    special_allowance numeric(12,2) DEFAULT 0,
    other_allowance numeric(12,2) DEFAULT 0,
    gross_salary numeric(12,2) DEFAULT 0,
    pf_applicable boolean DEFAULT true,
    pf_amount numeric(12,2) DEFAULT 0,
    esi_applicable boolean DEFAULT false,
    esi_amount numeric(12,2) DEFAULT 0,
    professional_tax numeric(12,2) DEFAULT 0,
    income_tax numeric(12,2) DEFAULT 0,
    other_deductions numeric(12,2) DEFAULT 0,
    total_deductions numeric(12,2) DEFAULT 0,
    net_salary numeric(12,2) DEFAULT 0,
    bank_name character varying(150),
    account_holder_name character varying(150),
    account_number character varying(50),
    ifsc_code character varying(30),
    branch_name character varying(100),
    upi_id character varying(100),
    payment_mode character varying(50) DEFAULT 'Bank Transfer'::character varying,
    salary_effective_from date DEFAULT CURRENT_DATE,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint
);


--
-- Name: teacher_payroll_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.teacher_payroll_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: teacher_payroll_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.teacher_payroll_id_seq OWNED BY school.teacher_payroll.id;


--
-- Name: timetable_detail; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.timetable_detail (
    period_id bigint NOT NULL,
    timetable_id bigint NOT NULL,
    org_id bigint NOT NULL,
    day_of_week character varying(20) NOT NULL,
    period_number integer NOT NULL,
    start_time character varying(20) NOT NULL,
    end_time character varying(20) NOT NULL,
    subject_name character varying(100) NOT NULL,
    subject_code character varying(50),
    teacher_id bigint,
    room_number character varying(50),
    color character varying(30) DEFAULT '#3B82F6'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    is_deleted boolean DEFAULT false,
    CONSTRAINT timetable_detail_day_of_week_check CHECK (((day_of_week)::text = ANY ((ARRAY['Monday'::character varying, 'Tuesday'::character varying, 'Wednesday'::character varying, 'Thursday'::character varying, 'Friday'::character varying, 'Saturday'::character varying, 'Sunday'::character varying])::text[]))),
    CONSTRAINT timetable_detail_period_number_check CHECK (((period_number >= 1) AND (period_number <= 12)))
);


--
-- Name: timetable_detail_period_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.timetable_detail_period_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: timetable_detail_period_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.timetable_detail_period_id_seq OWNED BY school.timetable_detail.period_id;


--
-- Name: timetable_master; Type: TABLE; Schema: school; Owner: -
--

CREATE TABLE school.timetable_master (
    timetable_id bigint NOT NULL,
    org_id bigint NOT NULL,
    academic_year_id bigint NOT NULL,
    academic_set_id bigint NOT NULL,
    class_id bigint NOT NULL,
    section character varying(50) NOT NULL,
    timetable_name character varying(100) DEFAULT 'Weekly Class Timetable'::character varying,
    description text,
    is_active boolean DEFAULT true,
    status character varying(30) DEFAULT 'ACTIVE'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    created_by bigint DEFAULT 0,
    updated_by bigint DEFAULT 0,
    is_deleted boolean DEFAULT false,
    CONSTRAINT timetable_master_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'DRAFT'::character varying])::text[])))
);


--
-- Name: timetable_master_timetable_id_seq; Type: SEQUENCE; Schema: school; Owner: -
--

CREATE SEQUENCE school.timetable_master_timetable_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: timetable_master_timetable_id_seq; Type: SEQUENCE OWNED BY; Schema: school; Owner: -
--

ALTER SEQUENCE school.timetable_master_timetable_id_seq OWNED BY school.timetable_master.timetable_id;


--
-- Name: vw_admission_details; Type: VIEW; Schema: school; Owner: -
--

CREATE VIEW school.vw_admission_details AS
 SELECT a.id AS application_id,
    a.org_id,
    a.application_no,
    a.academic_year,
    a.application_date,
    a.admission_type,
    a.admission_class,
    a.section,
    a.student_first_name,
    a.student_middle_name,
    a.student_last_name,
    (((a.student_first_name)::text || COALESCE((' '::text || (a.student_middle_name)::text), ''::text)) || COALESCE((' '::text || (a.student_last_name)::text), ''::text)) AS student_full_name,
    a.gender,
    a.dob,
    EXTRACT(year FROM age((CURRENT_DATE)::timestamp with time zone, (a.dob)::timestamp with time zone)) AS student_age_years,
    a.blood_group,
    a.nationality,
    a.religion,
    a.caste,
    a.category,
    a.mother_tongue,
    a.aadhaar_no,
    a.previous_school,
    a.previous_class,
    a.student_photo,
    a.father_name,
    a.father_mobile,
    a.father_email,
    a.father_occupation,
    a.mother_name,
    a.mother_mobile,
    a.mother_email,
    a.mother_occupation,
    a.guardian_name,
    a.guardian_mobile,
    a.relationship,
    a.address_line1,
    a.address_line2,
    a.city,
    a.district,
    a.state,
    a.country,
    a.pincode,
    a.transport_required,
    a.hostel_required,
    a.special_child,
    a.medical_condition,
    a.remarks,
    a.admission_status,
    a.is_active,
    a.created_by,
    a.updated_by,
    a.created_at,
    a.updated_at,
    ( SELECT count(*) AS count
           FROM school.admission_document d
          WHERE ((d.admission_id = a.id) AND (d.org_id = a.org_id))) AS total_documents_uploaded,
    ( SELECT count(*) AS count
           FROM school.admission_document d
          WHERE ((d.admission_id = a.id) AND (d.org_id = a.org_id) AND (d.verified = true))) AS total_documents_verified,
    sh.old_status AS last_old_status,
    sh.new_status AS last_new_status,
    sh.created_at AS last_status_change_at,
    sh.changed_by AS last_status_changed_by,
    sh.remarks AS last_status_remarks
   FROM (school.admission_application a
     LEFT JOIN LATERAL ( SELECT admission_status_history.old_status,
            admission_status_history.new_status,
            admission_status_history.created_at,
            admission_status_history.changed_by,
            admission_status_history.remarks
           FROM school.admission_status_history
          WHERE ((admission_status_history.admission_id = a.id) AND (admission_status_history.org_id = a.org_id))
          ORDER BY admission_status_history.created_at DESC
         LIMIT 1) sh ON (true))
  WHERE (a.is_deleted = false);


--
-- Name: VIEW vw_admission_details; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON VIEW school.vw_admission_details IS 'Denormalized view for reporting and UI listing synced with final 53-column school.admission_application schema.';


--
-- Name: vw_class_details; Type: VIEW; Schema: school; Owner: -
--

CREATE VIEW school.vw_class_details AS
SELECT
    NULL::bigint AS class_id,
    NULL::bigint AS org_id,
    NULL::character varying(100) AS class_name,
    NULL::character varying(50) AS class_code,
    NULL::text AS description,
    NULL::character varying(30) AS class_status,
    NULL::boolean AS is_class_active,
    NULL::timestamp with time zone AS class_created_at,
    NULL::timestamp with time zone AS class_updated_at,
    NULL::bigint AS total_sections,
    NULL::bigint AS active_sections,
    NULL::jsonb AS sections;


--
-- Name: VIEW vw_class_details; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON VIEW school.vw_class_details IS 'Denormalized multi-tenant view for Class details with section summaries.';


--
-- Name: vw_event_details; Type: VIEW; Schema: school; Owner: -
--

CREATE VIEW school.vw_event_details AS
 SELECT event_id,
    org_id,
    event_title,
    event_short_description,
    event_description,
    event_type,
    event_status,
    publish_status,
    event_start_date,
    event_end_date,
    thumbnail_image_url,
    created_by,
    created_at,
    updated_by,
    updated_at,
    is_deleted,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('event_content_id', c.event_content_id, 'content_type', c.content_type, 'content_url', c.content_url, 'file_name', c.file_name, 'display_order', c.display_order) ORDER BY c.display_order) AS jsonb_agg
           FROM school.event_content c
          WHERE ((c.event_id = e.event_id) AND (c.org_id = e.org_id) AND (c.is_deleted = false))), '[]'::jsonb) AS contents,
    ( SELECT count(*) AS count
           FROM school.event_content c
          WHERE ((c.event_id = e.event_id) AND (c.org_id = e.org_id) AND ((c.content_type)::text = 'IMAGE'::text) AND (c.is_deleted = false))) AS image_count,
    ( SELECT count(*) AS count
           FROM school.event_content c
          WHERE ((c.event_id = e.event_id) AND (c.org_id = e.org_id) AND ((c.content_type)::text = 'YOUTUBE'::text) AND (c.is_deleted = false))) AS youtube_count
   FROM school.event_master e
  WHERE (is_deleted = false);


--
-- Name: VIEW vw_event_details; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON VIEW school.vw_event_details IS 'Denormalized view of active events with attached media contents and counts.';


--
-- Name: vw_student_details; Type: VIEW; Schema: school; Owner: -
--

CREATE VIEW school.vw_student_details AS
 SELECT s.student_id,
    s.org_id,
    s.admission_id,
    s.student_code,
    s.registration_no,
    s.roll_no,
    s.emis_no,
    s.academic_year,
    s.class_id,
    s.section_id,
    s.student_status,
    s.admission_imported_at,
    s.is_active AS student_is_active,
    s.is_deleted AS student_is_deleted,
    s.created_at AS student_created_at,
    s.updated_at AS student_updated_at,
    s.created_by AS student_created_by,
    s.updated_by AS student_updated_by,
    a.application_no,
    a.application_date AS admission_date,
    a.admission_type,
    a.admission_status,
    a.admission_class,
    a.section AS admission_section,
    a.student_first_name,
    a.student_middle_name,
    a.student_last_name,
    concat_ws(' '::text, a.student_first_name, NULLIF((a.student_middle_name)::text, ''::text), a.student_last_name) AS student_full_name,
    a.gender,
    a.dob,
    a.blood_group,
    a.nationality,
    a.religion,
    a.caste,
    a.category,
    a.mother_tongue,
    a.aadhaar_no,
    a.student_photo,
    a.previous_school,
    a.previous_class,
    a.father_name,
    a.father_mobile,
    a.father_email,
    a.father_occupation,
    a.mother_name,
    a.mother_mobile,
    a.mother_email,
    a.mother_occupation,
    a.guardian_name,
    a.guardian_mobile,
    a.relationship AS guardian_relationship,
    a.address_line1,
    a.address_line2,
    a.city,
    a.district,
    a.state,
    a.country,
    a.pincode,
    a.transport_required,
    a.hostel_required,
    a.special_child,
    a.medical_condition,
    a.remarks AS admission_remarks,
    COALESCE(doc_counts.total_documents, (0)::bigint) AS total_documents,
    COALESCE(doc_counts.verified_documents, (0)::bigint) AS verified_documents
   FROM ((school.student_master s
     JOIN school.admission_application a ON (((s.admission_id = a.id) AND (s.org_id = a.org_id))))
     LEFT JOIN ( SELECT admission_document.org_id,
            admission_document.admission_id,
            count(*) AS total_documents,
            count(*) FILTER (WHERE (admission_document.verified = true)) AS verified_documents
           FROM school.admission_document
          GROUP BY admission_document.org_id, admission_document.admission_id) doc_counts ON (((s.org_id = doc_counts.org_id) AND (s.admission_id = doc_counts.admission_id))));


--
-- Name: VIEW vw_student_details; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON VIEW school.vw_student_details IS 'Denormalized multi-tenant view joining student enrollment with admission master data.';


--
-- Name: vw_teacher_details; Type: VIEW; Schema: school; Owner: -
--

CREATE VIEW school.vw_teacher_details AS
 SELECT d.teacher_id,
    d.org_id,
    d.teacher_code,
    d.first_name,
    d.middle_name,
    d.last_name,
    d.full_name,
    d.gender,
    d.date_of_birth,
    EXTRACT(year FROM age((CURRENT_DATE)::timestamp with time zone, (d.date_of_birth)::timestamp with time zone)) AS age_years,
    d.marital_status,
    d.email,
    d.phone,
    d.address_line_1,
    d.address_line_2,
    d.city,
    d.state,
    d.country,
    d.postal_code,
    d.emergency_contact_name,
    d.emergency_contact_phone,
    d.emergency_contact_relationship,
    d.qualification,
    d.specialization,
    d.experience_years,
    d.primary_subject,
    d.secondary_subject,
    d.languages_known,
    d.cognito_user_id,
    d.login_enabled,
    d.role,
    COALESCE(d.user_type, d.role, 'TEACHER'::character varying) AS user_type,
    d.status,
    d.is_active,
    d.created_at,
    d.updated_at,
    d.created_by,
    d.updated_by,
    e.employee_number,
    e.department,
    e.designation,
    e.employment_type,
    e.employment_status,
    e.joining_date,
    e.confirmation_date,
    e.reporting_manager,
    e.class_teacher_of,
    e.house_assigned,
    e.previous_school_name,
    e.previous_designation,
    e.previous_experience_years,
    e.total_experience_years,
    e.work_location,
    e.shift_name,
    e.last_working_date,
    e.exit_reason,
    e.remarks AS employment_remarks,
    p.salary_structure,
    p.basic_salary,
    p.hra_amount,
    p.da_amount,
    p.medical_allowance,
    p.conveyance_allowance,
    p.special_allowance,
    p.other_allowance,
    p.gross_salary,
    p.pf_applicable,
    p.pf_amount,
    p.esi_applicable,
    p.esi_amount,
    p.professional_tax,
    p.income_tax,
    p.other_deductions,
    p.total_deductions,
    p.net_salary,
    p.bank_name,
    p.account_holder_name,
    p.account_number,
    p.ifsc_code,
    p.branch_name,
    p.upi_id,
    p.payment_mode,
    p.salary_effective_from
   FROM ((school.teacher_details d
     LEFT JOIN school.teacher_employment e ON (((e.teacher_id = d.teacher_id) AND (e.org_id = d.org_id))))
     LEFT JOIN school.teacher_payroll p ON (((p.teacher_id = d.teacher_id) AND (p.org_id = d.org_id))))
  WHERE (d.is_deleted = false);


--
-- Name: VIEW vw_teacher_details; Type: COMMENT; Schema: school; Owner: -
--

COMMENT ON VIEW school.vw_teacher_details IS 'Denormalized consolidated view of teacher master data, employment assignments, and payroll.';


--
-- Name: academic_calendar calendar_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_calendar ALTER COLUMN calendar_id SET DEFAULT nextval('school.academic_calendar_calendar_id_seq'::regclass);


--
-- Name: academic_exam exam_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_exam ALTER COLUMN exam_id SET DEFAULT nextval('school.academic_exam_exam_id_seq'::regclass);


--
-- Name: academic_set academic_set_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_set ALTER COLUMN academic_set_id SET DEFAULT nextval('school.academic_set_academic_set_id_seq'::regclass);


--
-- Name: academic_year academic_year_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_year ALTER COLUMN academic_year_id SET DEFAULT nextval('school.academic_year_academic_year_id_seq'::regclass);


--
-- Name: admission_application id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.admission_application ALTER COLUMN id SET DEFAULT nextval('school.admission_application_id_seq'::regclass);


--
-- Name: admission_document id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.admission_document ALTER COLUMN id SET DEFAULT nextval('school.admission_document_id_seq'::regclass);


--
-- Name: admission_status_history id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.admission_status_history ALTER COLUMN id SET DEFAULT nextval('school.admission_status_history_id_seq'::regclass);


--
-- Name: attendance_details id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_details ALTER COLUMN id SET DEFAULT nextval('school.attendance_details_id_seq'::regclass);


--
-- Name: attendance_header id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_header ALTER COLUMN id SET DEFAULT nextval('school.attendance_header_id_seq'::regclass);


--
-- Name: attendance_status_master id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_status_master ALTER COLUMN id SET DEFAULT nextval('school.attendance_status_master_id_seq'::regclass);


--
-- Name: class_master class_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_master ALTER COLUMN class_id SET DEFAULT nextval('school.class_master_class_id_seq'::regclass);


--
-- Name: class_section class_section_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_section ALTER COLUMN class_section_id SET DEFAULT nextval('school.class_section_class_section_id_seq'::regclass);


--
-- Name: class_subject subject_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_subject ALTER COLUMN subject_id SET DEFAULT nextval('school.class_subject_subject_id_seq'::regclass);


--
-- Name: device_tokens device_token_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.device_tokens ALTER COLUMN device_token_id SET DEFAULT nextval('school.device_tokens_device_token_id_seq'::regclass);


--
-- Name: event_content event_content_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.event_content ALTER COLUMN event_content_id SET DEFAULT nextval('school.event_content_event_content_id_seq'::regclass);


--
-- Name: event_master event_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.event_master ALTER COLUMN event_id SET DEFAULT nextval('school.event_master_event_id_seq'::regclass);


--
-- Name: exam_master exam_master_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_master ALTER COLUMN exam_master_id SET DEFAULT nextval('school.exam_master_exam_master_id_seq'::regclass);


--
-- Name: exam_subject_config config_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_subject_config ALTER COLUMN config_id SET DEFAULT nextval('school.exam_subject_config_config_id_seq'::regclass);


--
-- Name: holiday_master id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.holiday_master ALTER COLUMN id SET DEFAULT nextval('school.holiday_master_id_seq'::regclass);


--
-- Name: mobile_user_credentials id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.mobile_user_credentials ALTER COLUMN id SET DEFAULT nextval('school.mobile_user_credentials_id_seq'::regclass);


--
-- Name: notification_master notification_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.notification_master ALTER COLUMN notification_id SET DEFAULT nextval('school.notification_master_notification_id_seq'::regclass);


--
-- Name: organization org_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.organization ALTER COLUMN org_id SET DEFAULT nextval('school.organization_org_id_seq'::regclass);


--
-- Name: student_enrollment enrollment_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_enrollment ALTER COLUMN enrollment_id SET DEFAULT nextval('school.student_enrollment_enrollment_id_seq'::regclass);


--
-- Name: student_exam_marks mark_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_exam_marks ALTER COLUMN mark_id SET DEFAULT nextval('school.student_exam_marks_mark_id_seq'::regclass);


--
-- Name: student_master student_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_master ALTER COLUMN student_id SET DEFAULT nextval('school.student_master_student_id_seq'::regclass);


--
-- Name: subject_teacher_assignment assignment_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.subject_teacher_assignment ALTER COLUMN assignment_id SET DEFAULT nextval('school.subject_teacher_assignment_assignment_id_seq'::regclass);


--
-- Name: teacher_details teacher_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_details ALTER COLUMN teacher_id SET DEFAULT nextval('school.teacher_details_teacher_id_seq'::regclass);


--
-- Name: teacher_document id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_document ALTER COLUMN id SET DEFAULT nextval('school.teacher_document_id_seq'::regclass);


--
-- Name: teacher_employment id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_employment ALTER COLUMN id SET DEFAULT nextval('school.teacher_employment_id_seq'::regclass);


--
-- Name: teacher_leave leave_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_leave ALTER COLUMN leave_id SET DEFAULT nextval('school.teacher_leave_leave_id_seq'::regclass);


--
-- Name: teacher_payroll id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_payroll ALTER COLUMN id SET DEFAULT nextval('school.teacher_payroll_id_seq'::regclass);


--
-- Name: timetable_detail period_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_detail ALTER COLUMN period_id SET DEFAULT nextval('school.timetable_detail_period_id_seq'::regclass);


--
-- Name: timetable_master timetable_id; Type: DEFAULT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_master ALTER COLUMN timetable_id SET DEFAULT nextval('school.timetable_master_timetable_id_seq'::regclass);


--
-- Data for Name: academic_calendar; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.academic_calendar (calendar_id, org_id, academic_year_id, title, event_type, start_date, end_date, description, is_holiday, target_audience, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	2	wf	HOLIDAY	2026-09-13	2026-09-13	fwef	t	ALL	2026-09-12 20:33:38.324732+00	2026-09-12 20:33:38.324732+00	0	0	f
2	1001	4	kannada Rajyotshava	HOLIDAY	2026-09-22	2026-09-22	www	t	ALL	2026-09-22 17:56:14.111128+00	2026-09-22 17:56:14.111128+00	0	0	f
3	1001	6	republic day	HOLIDAY	2026-11-04	2026-11-04		t	STUDENTS	2026-11-04 05:59:13.318418+00	2026-11-04 05:59:13.318418+00	0	0	f
4	1001	6	kannada rajythasava	HOLIDAY	2026-11-04	2026-11-04		t	ALL	2026-11-04 05:59:39.547643+00	2026-11-04 05:59:39.547643+00	0	0	f
5	1001	6	children's tripe	EVENT	2026-11-15	2026-11-15	ssssssssssssss	t	ALL	2026-11-15 16:53:08.040784+00	2026-11-15 16:53:08.040784+00	0	0	f
6	1001	6	kannada rajyothasava	HOLIDAY	2026-11-30	2026-11-30		t	ALL	2026-11-24 18:54:48.854905+00	2026-11-24 18:54:48.854905+00	0	0	f
7	1001	6	chromes	EVENT	2026-12-04	2026-12-12		t	ALL	2026-11-24 18:55:24.677031+00	2026-11-24 18:55:24.677031+00	0	0	f
\.


--
-- Data for Name: academic_exam; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.academic_exam (exam_id, org_id, academic_year_id, academic_set_id, subject_name, teacher_id, exam_name, exam_type, exam_date, max_marks, passing_marks, status, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	2	2	Mathematics	1	Mid-Term Examination	OFFLINE	2026-09-13	100.00	35.00	EVALUATED	2026-09-12 20:33:45.521025+00	2026-09-12 20:34:11.962986+00	0	0	f
2	1001	4	3	Mathematics	2	Mid-Term Examination	OFFLINE	2026-09-22	100.00	35.00	EVALUATED	2026-09-22 17:56:54.211191+00	2026-09-22 17:57:26.572025+00	0	0	f
3	1001	6	6	Mathematics	1	Mid-Term Examination	OFFLINE	2026-11-04	100.00	35.00	SCHEDULED	2026-11-04 05:59:57.679044+00	2026-11-04 05:59:57.679044+00	0	0	f
4	1001	6	6	kannada	1	Mid-Term Examination	OFFLINE	2026-11-04	10.00	5.00	SCHEDULED	2026-11-04 06:00:16.500541+00	2026-11-04 06:00:16.500541+00	0	0	f
5	1001	6	7	Mathematics	5	Mid-Term Examination	OFFLINE	2026-11-13	100.00	35.00	SCHEDULED	2026-11-12 19:00:25.535275+00	2026-11-12 19:00:25.535275+00	0	0	f
6	1001	6	6	Mathematics m1	1	Mid-Term Examination	OFFLINE	2026-11-13	100.00	35.00	SCHEDULED	2026-11-12 19:01:10.665568+00	2026-11-12 19:01:10.665568+00	0	0	f
8	1001	6	8	kannada	6	Mid-Term Examination	OFFLINE	2026-11-23	100.00	35.00	SCHEDULED	2026-11-23 17:58:59.022761+00	2026-11-23 17:58:59.022761+00	0	0	f
7	1001	6	8	Mathematics	6	Mid-Term Examination	OFFLINE	2026-11-23	100.00	35.00	EVALUATED	2026-11-23 17:58:42.665227+00	2026-11-23 17:59:30.936087+00	0	2	f
11	1001	6	6	english	5	Mid Term Examination	OFFLINE	2026-11-24	100.00	35.00	SCHEDULED	2026-11-23 19:24:20.973456+00	2026-11-23 19:24:20.973456+00	0	0	f
12	1001	6	6	maths	2	Mid Term Examination	OFFLINE	2026-11-24	100.00	35.00	SCHEDULED	2026-11-23 19:24:20.973456+00	2026-11-23 19:24:20.973456+00	0	0	f
13	1001	6	6	english	5	FA Exams	OFFLINE	2026-11-24	100.00	25.00	SCHEDULED	2026-11-23 19:25:02.546566+00	2026-11-23 19:25:02.546566+00	0	0	f
14	1001	6	6	maths	2	FA Exams	OFFLINE	2026-11-24	100.00	25.00	EVALUATED	2026-11-23 19:25:02.546566+00	2026-11-23 19:26:08.852578+00	0	2	f
15	1001	6	8	drawing	2	Mid Term Examination	OFFLINE	2026-11-24	100.00	35.00	SCHEDULED	2026-11-24 10:07:31.295335+00	2026-11-24 10:07:31.295335+00	0	0	f
16	1001	6	8	english	6	Mid Term Examination	OFFLINE	2026-11-24	100.00	35.00	SCHEDULED	2026-11-24 10:07:31.295335+00	2026-11-24 10:07:31.295335+00	0	0	f
17	1001	6	8	maths	6	Mid Term Examination	OFFLINE	2026-11-24	100.00	35.00	SCHEDULED	2026-11-24 10:07:31.295335+00	2026-11-24 10:07:31.295335+00	0	0	f
18	1001	6	5	art and craft	6	FA1	OFFLINE	2026-11-25	50.00	18.00	EVALUATED	2026-11-25 17:45:25.131012+00	2026-11-25 17:46:46.755423+00	0	0	f
19	1001	6	5	evs	2	FA1	OFFLINE	2026-11-25	50.00	18.00	EVALUATED	2026-11-25 17:45:25.131012+00	2026-11-25 17:47:25.471537+00	0	0	f
20	1001	6	5	kannada	1	FA1	OFFLINE	2026-11-25	50.00	18.00	EVALUATED	2026-11-25 17:45:25.131012+00	2026-11-25 17:47:39.037357+00	0	0	f
\.


--
-- Data for Name: academic_set; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.academic_set (academic_set_id, org_id, academic_year_id, class_id, section, class_teacher_id, room_number, capacity, status, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
2	1001	2	1	A	1	fwefw	40	ACTIVE	2026-09-12 20:31:32.259772+00	2026-09-12 20:32:53.681171+00	0	0	f
3	1001	4	2	A	2	101	45	ACTIVE	2026-09-22 17:50:10.986717+00	2026-09-22 17:50:10.986717+00	0	0	f
1	1001	1	2	A	1	vefc	40	ACTIVE	2026-09-11 20:32:57.102266+00	2026-09-22 18:41:01.869626+00	0	0	f
4	1001	4	5	A	5	444	40	ACTIVE	2026-09-22 18:44:19.979221+00	2026-09-22 18:45:32.341402+00	0	0	f
6	1001	6	1	A	1	220	40	ACTIVE	2026-11-04 05:56:19.663334+00	2026-11-04 05:56:19.663334+00	0	0	f
7	1001	6	6	C	5	454	40	ACTIVE	2026-11-04 18:21:51.754586+00	2026-11-04 18:21:51.754586+00	0	0	f
8	1001	6	7	A	6	505	40	ACTIVE	2026-11-21 17:20:59.180282+00	2026-11-24 10:06:42.680131+00	0	0	f
5	1001	6	2	A	2	2002	40	ACTIVE	2026-11-04 05:54:40.662106+00	2026-11-25 10:55:03.256296+00	0	0	f
\.


--
-- Data for Name: academic_year; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.academic_year (academic_year_id, org_id, year_name, start_date, end_date, status, is_active, description, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	rrr king	2026-09-05	2026-09-23	INACTIVE	f	asc	2026-09-11 20:32:19.302205+00	2026-11-05 17:55:07.481355+00	0	0	f
3	1001	2026 new	2026-09-01	2026-09-30	INACTIVE	f	test acadami	2026-09-22 17:48:50.126434+00	2026-11-05 17:55:07.481355+00	0	0	f
4	1001	2026 GOOD	2026-09-01	2026-09-30	INACTIVE	f	test all	2026-09-22 17:49:29.237306+00	2026-11-05 17:55:07.481355+00	0	0	f
5	1001	cec	2026-10-01	2026-10-30	INACTIVE	f	dasda	2026-10-28 18:30:14.264286+00	2026-11-05 17:55:07.481355+00	0	0	f
2	1001	efww	2026-09-01	2026-09-29	INACTIVE	f	ewf	2026-09-12 20:31:11.373783+00	2026-11-05 17:55:07.481355+00	0	0	f
6	1001	all start hear	2026-09-01	2027-03-31	ACTIVE	t	all academy	2026-11-04 05:54:09.417868+00	2026-11-05 17:55:07.481355+00	0	0	f
\.


--
-- Data for Name: admission_application; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.admission_application (id, org_id, application_no, academic_year, application_date, admission_type, admission_class, section, student_first_name, student_middle_name, student_last_name, gender, dob, blood_group, nationality, religion, caste, category, mother_tongue, aadhaar_no, previous_school, previous_class, student_photo, father_name, father_mobile, father_email, father_occupation, mother_name, mother_mobile, mother_email, mother_occupation, guardian_name, guardian_mobile, relationship, address_line1, address_line2, city, district, state, country, pincode, transport_required, hostel_required, special_child, medical_condition, remarks, admission_status, created_by, updated_by, created_at, updated_at, is_active, is_deleted) FROM stdin;
6	1001	ORG1001-2026-000006	2026-27	2026-09-21	NEW	Class 5	A	vreav	vaer	vafv	Male	2026-09-04	O+	Indian	Fwef	Fef	General	Hindi	445588559966	fWEF	FWEF	NULL	fEEF	5599666998	fef@gmail.com	fewf	FWFEw	8855996699	acadc@gmail.com	rvarev	vasdvsdv	4455889966	vdsava	vasdfva	vasvasd	DVsvS	vDVDSV	Madhya Pradesh	India	885588	t	f	f	vSDV	vdsvdv	APPROVED	0	0	2026-09-21 18:05:06.778175	2026-09-21 18:05:49.831711	t	f
2	1001	ORG1001-2026-000002	2026-27	2026-08-12	NEW	Class 2	B	Ananya	Rani	Patel	Female	2019-02-20	B+	Indian	Hindu	Patel	OBC	Gujarati	987654321013	Little Angels Nursery	Class 1	https://s3.ap-south-1.amazonaws.com/erp-photos/1001/ananya.jpg	Vikram Patel	9876543211	vikram.patel@example.com	Businessman	Meena Patel	9876543288	meena.patel@example.com	Homemaker	\N	\N	\N	45 MG Road	Near City Mall	Pune	Pune	Maharashtra	India	411001	f	f	f	None	Documents uploaded and pending review.	CANCELLED	101	0	2026-08-12 20:44:21.728751	2026-08-19 17:16:09.192333	f	t
4	1001	ORG1001-2026-000004	2026-27	2026-08-15	NEW	Class 1	A	dfhgjnsd	shs	hsfdgh	Male	2026-08-20	O+	Indian	fdbadf	fdgfagb	General	Hindi	445555666666	fdbadfb	afadbb	fdabad	bafdb	5555556666	fdbsd@gmail.com	bfadb	fadbad	5566666666	fdbsd@gmail.com	bfadfb	fghasfdhg	4455555555	gafdg	fdgafdg	fdgad	fadg	fadg	Maharashtra	India	556666	f	t	f	gfasdfg	Status updated.	CANCELLED	0	0	2026-08-15 20:54:31.476122	2026-08-15 21:37:15.17521	f	t
3	1001	ORG1001-2026-000003	2026-27	2026-08-15	READMISSION	Class 1	A	sfdg	bzfdcb	zxcbzxc	Male	2026-08-21	O+	Indian	asdfg	sdfASD	General	Hindi	228288878766	SDfg	sdF	SDF	Fasdf	4455666666	asdf@gmail.com	Fsdf	sdF	4455666666	dsgvsd@gmail.com	sdF	vasdf	6676767777	gasdfg	fdv aSFDV	DFSAvgdvsd	vSDV	sdVsd	Maharashtra	India	009099	t	t	f	cfvSDWEFC	Status updated.	APPROVED	0	0	2026-08-15 20:47:49.257609	2026-08-24 17:48:29.76986	t	f
1	1001	ORG1001-2026-000001	2026-27	2026-08-10	NEW	Class 1	A	Aarav	Kumar	Sharma	Male	2018-05-14	O+	Indian	Hindu	General	GEN	Hindi	987654321012	St. Xaviers Pre-School	UKG	https://s3.ap-south-1.amazonaws.com/erp-photos/1001/aarav.jpg	Rajesh Sharma	9876543210	rajesh.sharma@example.com	Software Engineer	Sunita Sharma	9876543299	sunita.sharma@example.com	Teacher	\N	\N	\N	123 Park Street	Flat 4B	Mumbai	Mumbai City	Maharashtra	India	400001	t	f	f	None	Status updated.	APPROVED	101	0	2026-08-10 20:44:21.728751	2026-08-24 17:48:37.653284	t	f
7	1001	ORG1001-2026-000007	2026-27	2026-10-29	NEW	Class 1	A	sssssss	ssssssssssssss	ssssssssssssss	Male	2026-10-01	O+	Indian	dcac	scac	General	Hindi	889966655522	casc	asc	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/student/14/1795634757279_Chris_Hemsworth_as_Thor.jpg	casca	889966552233										casc	casc	aasca	scascac	Maharashtra	India	889966	f	t	f	casca	888888888888888	APPROVED	0	0	2026-10-29 09:39:59.511163	2026-11-25 19:25:58.798324	t	f
5	1001	ORG1001-2026-000005	2026-27	2026-08-15	NEW	Class 1	A	Chandru		A	Male	2026-08-01	O+	Indian	hindu	kumbara	General	Hindi		st Anns	7	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/student/12/1795634768914_Chris_Hemsworth_as_Thor.jpg	Anantha	8998987784	anantha@g,ail.com	glass work	sowbhagya	9989876765	bhagya@gmail.com	tailer	NO	0000000000	NO	Mysore	Mysuru	mysore	karnataka	Karnataka	India	570007	t	t	f	NO	Status updated.	APPROVED	0	0	2026-08-15 21:35:23.758866	2026-11-25 19:26:10.315394	t	f
\.


--
-- Data for Name: admission_document; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.admission_document (id, org_id, admission_id, document_name, document_type, s3_key, verified, verified_by, verified_at, created_at) FROM stdin;
90001	1001	10001	birth_certificate.pdf	BIRTH_CERTIFICATE	docs/1001/10001/birth_certificate.pdf	t	102	2026-07-22 17:47:46.733378+00	2026-07-19 17:47:46.733378+00
1	1001	5	profile	Student Photo	school-data/1001/student/5/1787857702219_53.png	f	\N	\N	2026-08-27 19:08:23.543098+00
2	1001	5	phd certificate	Other Documents	school-data/1001/student/5/1787857744866_June_-_CEO.png	f	\N	\N	2026-08-27 19:09:06.54516+00
3	1001	5	iii	Birth Certificate	school-data/1001/student/5/1788547058152_Search____3_.docx	f	\N	\N	2026-09-04 18:37:40.906088+00
4	1001	6	vfvsfdv	Birth Certificate	school-data/1001/student/6/1790013931196_ROOM_8992910668_NN_02_260916060329_TKL.pdf	f	\N	\N	2026-09-21 18:05:32.805411+00
5	1001	7	33	Student Photo	school-data/1001/student/7/1793813171441_Room-3.pdf	f	\N	\N	2026-11-04 17:26:13.212032+00
6	1001	7	images	Student Photo	school-data/1001/student/7/1793820743305_images.jpg	f	\N	\N	2026-11-04 19:32:24.914786+00
\.


--
-- Data for Name: admission_status_history; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.admission_status_history (id, org_id, admission_id, old_status, new_status, remarks, changed_by, created_at) FROM stdin;
50001	1001	10001	\N	SUBMITTED	Submitted online	101	2026-07-19 17:47:46.733378+00
50002	1001	10002	\N	SUBMITTED	Submitted online	101	2026-07-21 17:47:46.733378+00
50003	1001	10002	SUBMITTED	UNDER_REVIEW	Moved to review queue by Admin	102	2026-07-23 17:47:46.733378+00
51	1001	3	\N	UNDER_REVIEW	Application Created: sdcfFSDasdf	0	2026-08-15 20:47:49.257609+00
52	1001	4	\N	APPROVED	Application Created: afsdg	0	2026-08-15 20:54:31.476122+00
53	1001	1002	UNDER_REVIEW	APPROVED	Status changed during application update: Documents uploaded and pending review.	0	2026-08-15 21:06:29.352472+00
54	1001	1002	APPROVED	CANCELLED	Soft deleted / cancelled by user request.	0	2026-08-15 21:29:52.22388+00
55	1001	4	APPROVED	DOCUMENT_PENDING	test	0	2026-08-15 21:31:39.684857+00
56	1001	4	DOCUMENT_PENDING	SUBMITTED	Status updated.	0	2026-08-15 21:32:15.76422+00
57	1001	5	\N	VERIFICATION_PENDING	Application Created: submit	0	2026-08-15 21:35:23.758866+00
58	1001	4	SUBMITTED	CANCELLED	Soft deleted / cancelled by user request.	0	2026-08-15 21:37:15.17521+00
59	1001	5	VERIFICATION_PENDING	SUBMITTED	Status updated.	0	2026-08-23 18:57:31.402271+00
60	1001	5	VERIFICATION_PENDING	SUBMITTED	Status updated.	0	2026-08-23 18:57:31.402271+00
61	1001	5	SUBMITTED	VERIFICATION_PENDING	cds	0	2026-08-23 18:58:42.057471+00
62	1001	5	SUBMITTED	VERIFICATION_PENDING	cds	0	2026-08-23 18:58:42.057471+00
63	1001	5	VERIFICATION_PENDING	APPROVED	Status updated.	0	2026-08-24 17:39:41.811273+00
64	1001	5	VERIFICATION_PENDING	APPROVED	Status updated.	0	2026-08-24 17:39:41.811273+00
65	1001	3	UNDER_REVIEW	APPROVED	Status updated.	0	2026-08-24 17:39:47.080045+00
66	1001	3	UNDER_REVIEW	APPROVED	Status updated.	0	2026-08-24 17:39:47.080045+00
67	1001	3	APPROVED	SUBMITTED	Status updated.	0	2026-08-24 17:47:26.089481+00
68	1001	3	APPROVED	SUBMITTED	Status updated.	0	2026-08-24 17:47:26.089481+00
69	1001	3	SUBMITTED	APPROVED	Status updated.	0	2026-08-24 17:48:29.76986+00
70	1001	3	SUBMITTED	APPROVED	Status updated.	0	2026-08-24 17:48:29.76986+00
71	1001	1	SUBMITTED	SUBMITTED	Status updated.	0	2026-08-24 17:48:33.775177+00
72	1001	1	SUBMITTED	APPROVED	Status updated.	0	2026-08-24 17:48:37.653284+00
73	1001	1	SUBMITTED	APPROVED	Status updated.	0	2026-08-24 17:48:37.653284+00
74	1001	6	\N	SUBMITTED	Application Created: vDSV	0	2026-09-21 18:05:06.778175+00
75	1001	6	SUBMITTED	APPROVED	vdsvdv	0	2026-09-21 18:05:49.831711+00
76	1001	6	SUBMITTED	APPROVED	vdsvdv	0	2026-09-21 18:05:49.831711+00
77	1001	7	\N	APPROVED	Application Created: 888888888888888	0	2026-10-29 09:39:59.511163+00
\.


--
-- Data for Name: attendance_details; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.attendance_details (id, org_id, attendance_header_id, student_id, status_id, morning_status, afternoon_status, morning_remarks, afternoon_remarks, remarks, is_deleted, created_by, updated_by, created_at, updated_at) FROM stdin;
5	1001	5	12	2	PRESENT	ABSENT				f	2	2	2026-09-28 18:28:19.811542+00	2026-09-28 18:28:19.811542+00
6	1001	5	13	3	LEAVE	PRESENT				f	2	2	2026-09-28 18:28:19.811542+00	2026-09-28 18:28:19.811542+00
7	1001	8	12	2	ABSENT	ABSENT				f	2	2	2026-09-28 18:29:40.369478+00	2026-09-28 18:29:40.369478+00
8	1001	8	13	2	PRESENT	ABSENT				f	2	2	2026-09-28 18:29:40.369478+00	2026-09-28 18:29:40.369478+00
9	1001	6	12	2	ABSENT	ABSENT				f	2	2	2026-09-28 18:29:56.248431+00	2026-09-28 18:29:56.248431+00
10	1001	12	10	2	ABSENT	ABSENT	\N	\N	Reported absent	f	2	2	2026-11-04 17:13:22.793054+00	2026-11-04 17:13:22.793054+00
11	1001	13	13	2	ABSENT	ABSENT	\N	\N	Reported absent	f	2	2	2026-11-04 18:14:41.36552+00	2026-11-04 18:14:41.36552+00
12	1001	13	14	3	LEAVE	LEAVE	\N	\N	On approved leave	f	2	2	2026-11-04 18:14:41.36552+00	2026-11-04 18:14:41.36552+00
13	1001	14	10	2	ABSENT	ABSENT	\N	\N	Reported absent	f	2	2	2026-11-06 18:38:05.335771+00	2026-11-06 18:38:05.335771+00
14	1001	15	12	2	ABSENT	ABSENT	\N	\N	ABSENT	f	2	2	2026-11-15 16:48:21.92184+00	2026-11-15 16:48:21.92184+00
15	1001	15	14	2	ABSENT	ABSENT	\N	\N	ABSENT	f	2	2	2026-11-15 16:48:21.92184+00	2026-11-15 16:48:21.92184+00
16	1001	16	12	2	ABSENT	ABSENT	Absent	Absent	Absent	f	2	2	2026-11-25 17:16:20.64191+00	2026-11-25 19:28:30.036666+00
17	1001	16	13	2	ABSENT	ABSENT	Absent	Absent	Absent	f	2	2	2026-11-25 17:16:20.64191+00	2026-11-25 19:28:30.036666+00
23	1001	17	12	2	ABSENT	PRESENT				f	2	2	2026-11-28 17:40:55.749784+00	2026-11-28 17:40:55.749784+00
24	1001	17	13	2	PRESENT	ABSENT				f	2	2	2026-11-28 17:40:55.749784+00	2026-11-28 17:40:55.749784+00
25	1001	18	12	2	ABSENT	ABSENT				f	1	1	2026-11-29 18:51:28.097413+00	2026-11-29 18:51:28.097413+00
26	1001	18	13	2	ABSENT	ABSENT				f	1	1	2026-11-29 18:51:28.097413+00	2026-11-29 18:51:28.097413+00
27	1001	18	14	2	ABSENT	ABSENT				f	1	1	2026-11-29 18:51:28.097413+00	2026-11-29 18:51:28.097413+00
\.


--
-- Data for Name: attendance_header; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.attendance_header (id, org_id, academic_id, class_id, section_id, attendance_date, teacher_id, total_students, absent_count, leave_count, morning_absent_count, morning_leave_count, afternoon_absent_count, afternoon_leave_count, status, remarks, is_deleted, created_by, updated_by, created_at, updated_at) FROM stdin;
5	1001	4	5	0	2026-09-28	2	2	1	1	0	1	1	0	SUBMITTED		f	2	2	2026-09-28 18:28:19.811542+00	2026-09-28 18:28:19.811542+00
7	1001	4	5	0	2026-09-22	2	2	0	0	0	0	0	0	SUBMITTED		f	2	2	2026-09-28 18:29:26.252869+00	2026-09-28 18:29:26.252869+00
8	1001	4	5	0	2026-09-23	2	2	2	0	1	0	2	0	SUBMITTED		f	2	2	2026-09-28 18:29:40.369478+00	2026-09-28 18:29:40.369478+00
6	1001	4	5	0	2026-09-24	2	2	1	0	1	0	1	0	SUBMITTED		f	2	2	2026-09-28 18:28:30.100746+00	2026-09-28 18:29:56.248431+00
10	1001	1	5	1	2026-10-15	1	0	0	0	0	0	0	0	SUBMITTED	\N	f	1	1	2026-11-02 19:42:25.469508+00	2026-11-02 19:50:42.152987+00
12	1001	1	1	1	2026-11-04	2	0	1	0	1	0	1	0	SUBMITTED	\N	f	2	2	2026-11-04 17:13:22.793054+00	2026-11-04 17:13:22.793054+00
13	1001	1	2	1	2026-11-11	2	0	1	1	1	1	1	1	SUBMITTED	\N	f	2	2	2026-11-04 18:14:41.36552+00	2026-11-04 18:14:41.36552+00
14	1001	6	1	6	2026-11-06	2	0	1	0	1	0	1	0	SUBMITTED	\N	f	2	2	2026-11-06 18:38:05.335771+00	2026-11-06 18:38:05.335771+00
15	1001	6	2	0	2026-11-15	2	0	2	0	2	0	2	0	SUBMITTED	\N	f	2	2	2026-11-15 16:48:21.92184+00	2026-11-15 16:48:21.92184+00
16	1001	6	2	0	2026-11-25	2	0	2	0	2	0	2	0	SUBMITTED	\N	f	2	2	2026-11-25 17:16:20.64191+00	2026-11-25 19:28:30.036666+00
17	1001	6	2	0	2026-11-28	2	3	2	0	1	0	1	0	SUBMITTED		f	2	2	2026-11-28 17:40:55.749784+00	2026-11-28 17:40:55.749784+00
18	1001	6	2	0	2026-11-30	1	3	3	0	3	0	3	0	SUBMITTED		f	1	1	2026-11-29 18:51:28.097413+00	2026-11-29 18:51:28.097413+00
\.


--
-- Data for Name: attendance_status_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.attendance_status_master (id, status_code, status_name, short_name, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: class_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.class_master (class_id, org_id, class_name, class_code, description, status, is_active, created_by, created_at, updated_by, updated_at, is_deleted) FROM stdin;
1	1001	class10	CLS-ORG1001-0001	10th	Active	t	0	2026-08-25 19:53:21.850592+00	0	2026-08-25 19:53:21.850592+00	f
2	1001	class5	CLS-ORG1001-0002	5th	Archived	f	0	2026-08-25 19:54:59.967117+00	0	2026-08-25 20:03:38.672271+00	f
3	1001	dsvfDG	CLS-ORG1001-0003	FDFf	Active	t	0	2026-09-21 18:13:17.186736+00	0	2026-09-21 18:13:17.186736+00	f
4	1001	10	CLS-ORG1001-0004	ef	Active	t	0	2026-09-22 18:25:57.361895+00	0	2026-09-22 18:25:57.361895+00	f
5	1001	rrr123	CLS-ORG1001-0005	adfaf	Active	t	0	2026-09-22 18:43:57.022793+00	0	2026-09-22 18:43:57.022793+00	f
6	1001	class 12	CLS-ORG1001-0006	\N	Active	t	0	2026-11-04 18:20:58.169374+00	0	2026-11-04 18:20:58.169374+00	f
7	1001	calss 7	CLS-ORG1001-0007	all	Active	t	0	2026-11-21 17:17:23.86302+00	0	2026-11-21 17:17:23.86302+00	f
\.


--
-- Data for Name: class_section; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.class_section (class_section_id, class_id, org_id, section_name, section_code, description, status, is_active, created_by, created_at, updated_by, updated_at, is_deleted) FROM stdin;
1	1	1001	A	SEC-ORG1001-0001	Section A	Active	t	0	2026-08-25 19:53:21.850592+00	0	2026-08-25 19:53:21.850592+00	f
2	1	1001	B	SEC-ORG1001-0002	Section B	Active	t	0	2026-08-25 19:53:21.850592+00	0	2026-08-25 19:53:21.850592+00	f
3	2	1001	A(apple)	SEC-ORG1001-0003	Section A	Active	t	0	2026-08-25 19:54:59.967117+00	0	2026-08-25 19:54:59.967117+00	f
4	2	1001	B(pinapple)	SEC-ORG1001-0004	Section B	Active	t	0	2026-08-25 19:54:59.967117+00	0	2026-08-25 19:54:59.967117+00	f
5	2	1001	C(greaps)	SEC-ORG1001-0005	SectionC	Active	t	0	2026-08-25 20:02:42.537739+00	0	2026-08-25 20:03:24.685118+00	f
6	3	1001	A	SEC-ORG1001-0006	Section A	Active	t	0	2026-09-21 18:13:17.186736+00	0	2026-09-21 18:13:17.186736+00	f
7	3	1001	B	SEC-ORG1001-0007	Section B	Active	t	0	2026-09-21 18:13:17.186736+00	0	2026-09-21 18:13:17.186736+00	f
8	4	1001	A	SEC-ORG1001-0008	Section A	Active	t	0	2026-09-22 18:25:57.361895+00	0	2026-09-22 18:25:57.361895+00	f
9	5	1001	A	SEC-ORG1001-0009	Section A	Active	t	0	2026-09-22 18:43:57.022793+00	0	2026-09-22 18:43:57.022793+00	f
10	5	1001	B	SEC-ORG1001-0010	Section B	Active	t	0	2026-09-22 18:43:57.022793+00	0	2026-09-22 18:43:57.022793+00	f
11	6	1001	A	SEC-ORG1001-0011	Section A	Active	t	0	2026-11-04 18:20:58.169374+00	0	2026-11-04 18:20:58.169374+00	f
12	6	1001	B	SEC-ORG1001-0012	Section B	Active	t	0	2026-11-04 18:20:58.169374+00	0	2026-11-04 18:20:58.169374+00	f
13	7	1001	A	SEC-ORG1001-0013	Section A	Active	t	0	2026-11-21 17:17:23.86302+00	0	2026-11-21 17:17:23.86302+00	f
14	7	1001	B	SEC-ORG1001-0014	Section B	Active	t	0	2026-11-21 17:17:23.86302+00	0	2026-11-21 17:17:23.86302+00	f
\.


--
-- Data for Name: class_subject; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.class_subject (subject_id, org_id, class_id, subject_name, subject_code, description, status, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	7	maths	sss	\N	ACTIVE	2026-11-24 10:06:41.096513+00	2026-11-24 10:06:42.680131+00	0	0	f
3	1001	7	drawing	ddd	\N	ACTIVE	2026-11-24 10:07:13.503337+00	2026-11-24 10:07:13.503337+00	2	2	f
4	1001	2	english	eee	\N	ACTIVE	2026-11-25 07:39:31.250375+00	2026-11-25 07:39:31.250375+00	6	6	f
5	1001	2	evs	aa	\N	ACTIVE	2026-11-25 10:55:03.256296+00	2026-11-25 10:55:03.256296+00	0	0	f
6	1001	2	art and craft	wsww	\N	ACTIVE	2026-11-25 17:31:18.294207+00	2026-11-25 17:31:18.294207+00	6	6	f
\.


--
-- Data for Name: device_tokens; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.device_tokens (device_token_id, org_id, user_id, role_type, fcm_token, device_type, device_model, app_version, token_status, created_on, updated_on, last_used_at) FROM stdin;
50	1001	2	TEACHER	ExponentPushToken[dev_android_1795898816115_05yk5ls]	ANDROID	Android Device	1.0.0	EXPIRED	2026-11-28 21:02:38.489374+00	2026-11-28 21:03:31.617287+00	2026-11-28 21:02:39.353865+00
43	1001	2	TEACHER	ExponentPushToken[dev_android_1795899425529_5yi62e7]	ANDROID	Android Device	1.0.0	ACTIVE	2026-11-28 21:00:43.610844+00	2026-11-30 06:18:26.598064+00	2026-11-30 06:18:26.598064+00
\.


--
-- Data for Name: event_content; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.event_content (event_content_id, org_id, event_id, content_type, content_url, file_name, display_order, created_by, created_at, is_deleted) FROM stdin;
1	1001	1	IMAGE	https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=800&q=80	sports_banner.jpg	1	1	2026-08-26 20:18:05.181614	f
2	1001	1	IMAGE	https://images.unsplash.com/photo-1517649763962-0c623266ddc0?auto=format&fit=crop&w=800&q=80	ground_prep.jpg	2	1	2026-08-26 20:18:05.181614	f
3	1001	1	YOUTUBE	https://www.youtube.com/watch?v=dQw4w9WgXcQ	\N	3	1	2026-08-26 20:18:05.181614	f
4	1001	2	IMAGE	https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80	robotics_lab.jpg	1	1	2026-08-26 20:18:05.181614	f
5	1001	2	YOUTUBE	https://www.youtube.com/watch?v=dQw4w9WgXcQ	\N	2	1	2026-08-26 20:18:05.181614	f
7	1001	4	YOUTUBE	https://youtu.be/NA4t68jygyw?si=Al7BFji4y6bkLqeZ	\N	1	0	2026-08-26 20:51:06.426929	f
10	1001	5	IMAGE	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/school-event/EVT-5/1787848999474-53.png	53.png	1	0	2026-08-27 16:44:46.419791	f
11	1001	5	IMAGE	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/school-event/EVT-5/1787849005736-June_-_CEO.png	June - CEO.png	2	0	2026-08-27 16:44:46.419791	f
12	1001	5	YOUTUBE	https://youtu.be/tionpZAVPd4?si=AyOlKetdy6HV6ILG	\N	3	0	2026-08-27 16:44:46.419791	f
6	1001	3	IMAGE	https://images.unsplash.com/photo-1532375810709-75b1da00537c?auto=format&fit=crop&w=800&q=80	flag_ceremony.jpg	1	1	2026-08-26 20:18:05.181614	t
13	1001	6	IMAGE	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/school-event/EVT-1790014721448/1790014721448-image.png	image.png	1	0	2026-09-21 18:20:15.669898	f
14	1001	6	YOUTUBE	https://youtu.be/_umYuYSo0-I?si=xuWt_sSwZe5CKbEr	\N	2	0	2026-09-21 18:20:15.669898	f
15	1001	7	IMAGE	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/school-event/EVT-1794761467152/1794761467152-images.jpg	images.jpg	1	0	2026-11-15 16:51:17.324239	f
\.


--
-- Data for Name: event_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.event_master (event_id, org_id, event_title, event_short_description, event_description, event_type, event_status, publish_status, event_start_date, event_end_date, thumbnail_image_url, created_by, created_at, updated_by, updated_at, deleted_by, deleted_at, is_deleted) FROM stdin;
1	1001	Annual Sports Meet 2026	Exciting athletic track and field competitions for all classes from Grade 1 to 12.	Join us for our grand Annual Sports Day celebration featuring march past, 100m sprint, relays, high jump, shot put, and prize distribution by distinguished sports personalities.	SPORTS	UPCOMING	PUBLISHED	2026-09-15 09:00:00	2026-09-16 17:00:00	https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=800&q=80	1	2026-08-26 20:18:05.181614	\N	2026-08-26 20:18:05.181614	\N	\N	f
2	1001	Science & Robotics Exhibition 2026	Interactive innovative projects, working models, and robotics demonstrations by young innovators.	Students from secondary and senior secondary wings will exhibit self-built robots, renewable energy prototypes, and space science simulations for parents and visitors.	SCHOOL_EVENT	UPCOMING	PUBLISHED	2026-10-05 10:00:00	2026-10-05 16:00:00	https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80	1	2026-08-26 20:18:05.181614	\N	2026-08-26 20:18:05.181614	\N	\N	f
4	1001	Independence day	student dance and singing	\N	CULTURAL	UPCOMING	PUBLISHED	2026-08-26 20:49:00	\N	\N	0	2026-08-26 20:51:06.426929	0	2026-08-26 20:51:06.426929	\N	\N	f
5	1001	Republic day song	\N	\N	SCHOOL_EVENT	UPCOMING	PUBLISHED	2026-08-27 11:10:00	\N	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/school-event/EVT-5/1787848999474-53.png	0	2026-08-27 16:42:45.957165	0	2026-08-27 16:44:46.419791	\N	\N	f
3	1001	Independence Day Cultural Gala	Flag hoisting ceremony accompanied by patriotic cultural songs, dance, and drama performances.	A patriotic celebration honouring national heroes with musical choir, classical dance drama, and speech competitions across all houses.	CULTURAL	CANCELLED	PUBLISHED	2026-08-15 08:30:00	2026-08-15 12:30:00	https://images.unsplash.com/photo-1532375810709-75b1da00537c?auto=format&fit=crop&w=800&q=80	1	2026-08-26 20:18:05.181614	0	2026-08-27 16:47:13.951953	0	2026-08-27 16:47:13.951953	t
6	1001	test111	afdgafdg	gafdg	SCHOOL_EVENT	UPCOMING	PUBLISHED	2026-09-21 18:18:00	\N	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/school-event/EVT-1790014721448/1790014721448-image.png	0	2026-09-21 18:20:15.669898	0	2026-09-21 18:20:15.669898	\N	\N	f
7	1001	children's day	fffffffffffffffffff	ssssssssssss	SCHOOL_EVENT	UPCOMING	PUBLISHED	2026-11-15 16:50:00	2026-11-17 22:20:00	https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/school-data/1001/school-event/EVT-1794761467152/1794761467152-images.jpg	0	2026-11-15 16:51:17.324239	0	2026-11-15 16:51:17.324239	\N	\N	f
\.


--
-- Data for Name: exam_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.exam_master (exam_master_id, org_id, academic_year_id, class_id, exam_name, exam_type, description, start_date, end_date, status, is_published, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	6	1	Mid Term Examination	MID_TERM	\N	\N	\N	SCHEDULED	f	2026-11-23 19:24:20.973456+00	2026-11-23 19:24:20.973456+00	0	0	f
2	1001	6	1	FA Exams	MID_TERM	\N	\N	\N	SCHEDULED	f	2026-11-23 19:25:02.546566+00	2026-11-23 19:25:02.546566+00	0	0	f
3	1001	6	7	Mid Term Examination	MID_TERM	\N	\N	\N	SCHEDULED	f	2026-11-24 10:07:31.295335+00	2026-11-24 10:07:31.295335+00	0	0	f
4	1001	6	2	FA1	UNIT_TEST	\N	\N	\N	SCHEDULED	f	2026-11-25 17:45:25.131012+00	2026-11-25 17:45:25.131012+00	0	0	f
\.


--
-- Data for Name: exam_subject_config; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.exam_subject_config (config_id, org_id, exam_master_id, academic_year_id, academic_set_id, subject_name, subject_code, teacher_id, exam_date, max_marks, passing_marks, status, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	1	6	6	english	330	5	2026-11-24	100.00	35.00	SCHEDULED	2026-11-23 19:24:20.973456+00	2026-11-23 19:24:20.973456+00	0	0	f
2	1001	1	6	6	maths	33s	2	2026-11-24	100.00	35.00	SCHEDULED	2026-11-23 19:24:20.973456+00	2026-11-23 19:24:20.973456+00	0	0	f
3	1001	2	6	6	english	330	5	2026-11-24	100.00	25.00	SCHEDULED	2026-11-23 19:25:02.546566+00	2026-11-23 19:25:02.546566+00	0	0	f
4	1001	2	6	6	maths	33s	2	2026-11-24	100.00	25.00	SCHEDULED	2026-11-23 19:25:02.546566+00	2026-11-23 19:25:02.546566+00	0	0	f
5	1001	3	6	8	drawing	ddd	2	2026-11-24	100.00	35.00	SCHEDULED	2026-11-24 10:07:31.295335+00	2026-11-24 10:07:31.295335+00	0	0	f
6	1001	3	6	8	english	44778855	6	2026-11-24	100.00	35.00	SCHEDULED	2026-11-24 10:07:31.295335+00	2026-11-24 10:07:31.295335+00	0	0	f
7	1001	3	6	8	maths	sss	6	2026-11-24	100.00	35.00	SCHEDULED	2026-11-24 10:07:31.295335+00	2026-11-24 10:07:31.295335+00	0	0	f
8	1001	4	6	5	art and craft	wsww	6	2026-11-25	50.00	18.00	SCHEDULED	2026-11-25 17:45:25.131012+00	2026-11-25 17:45:25.131012+00	0	0	f
9	1001	4	6	5	evs	aa	2	2026-11-25	50.00	18.00	SCHEDULED	2026-11-25 17:45:25.131012+00	2026-11-25 17:45:25.131012+00	0	0	f
10	1001	4	6	5	kannada	222	1	2026-11-25	50.00	18.00	SCHEDULED	2026-11-25 17:45:25.131012+00	2026-11-25 17:45:25.131012+00	0	0	f
\.


--
-- Data for Name: holiday_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.holiday_master (id, org_id, academic_id, holiday_name, holiday_type, holiday_date, description, is_active, is_deleted, created_by, updated_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: mobile_user_credentials; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.mobile_user_credentials (id, org_id, user_type, teacher_id, parent_name, email, phone_number, password_hash, mapped_student_ids, status, created_at, updated_at, created_by, profile_photo) FROM stdin;
3	1001	TEACHER	5	\N	shekar13@yopmail.com	5566998888	$2a$10$6.1iCr5zjHEoXK.nZm6LV.PtxHJcVwMqt7kFYz8siaad4f9LqeFzO	[]	ACTIVE	2026-11-25 17:28:01.237884+00	2026-11-25 17:43:39.213934+00	0	\N
2	1001	PARENT	\N	anantha	test@yopmail.com	9988552233	$2a$10$mxWE6Wv/ImcBWy3zm7iLOe3SQ83eKDcUsQA.1.Gh0duXNkVWKoruO	[12, 13, 14]	ACTIVE	2026-10-26 20:23:38.721408+00	2026-11-30 06:18:15.928142+00	0	data:image/webp;base64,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
1	1001	TEACHER	2	\N	ramug@yopmail.com	8877665544	$2a$10$smxltIi9SzzMFDWxV5qNyu5wcB/lqL1bxdILeSzSuDxpp0VKACbaC	{}	ACTIVE	2026-10-26 20:21:01.806538+00	2026-11-30 06:18:23.093733+00	0	\N
\.


--
-- Data for Name: notification_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.notification_master (notification_id, org_id, user_id, role_type, title, message, notification_type, reference_id, is_read, created_on, created_by, metadata) FROM stdin;
1	1001	2	TEACHER	Teacher Leave Approved	Your Earned Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	11	t	2026-11-28 19:29:45.893053+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 11, "from_date": "Mon Nov 30", "leave_type": "Earned Leave"}
3	1001	2	TEACHER	Teacher Leave Approved	Your Casual Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	12	t	2026-11-28 20:53:03.698331+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 12, "from_date": "Mon Nov 30", "leave_type": "Casual Leave"}
4	1001	2	TEACHER	Teacher Leave Approved	Your Earned Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	11	t	2026-11-28 20:54:10.613655+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 11, "from_date": "Mon Nov 30", "leave_type": "Earned Leave"}
2	1001	2	TEACHER	Teacher Leave Rejected	Your Casual Leave application (Mon Nov 30 to Mon Nov 30) was not approved. Reason: eeeeeeeeeeeee	TEACHER_LEAVE_REJECTED	12	t	2026-11-28 19:55:13.718616+00	2	{"screen": "TeacherLeave", "status": "REJECTED", "to_date": "Mon Nov 30", "leave_id": 12, "from_date": "Mon Nov 30", "leave_type": "Casual Leave"}
5	1001	2	TEACHER	Teacher Leave Approved	Your Casual Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	12	f	2026-11-28 20:55:52.873366+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 12, "from_date": "Mon Nov 30", "leave_type": "Casual Leave"}
6	1001	2	TEACHER	Teacher Leave Approved	Your Earned Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	11	f	2026-11-28 20:56:56.643932+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 11, "from_date": "Mon Nov 30", "leave_type": "Earned Leave"}
7	1001	2	TEACHER	Teacher Leave Approved	Your Casual Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	12	f	2026-11-28 20:57:45.812089+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 12, "from_date": "Mon Nov 30", "leave_type": "Casual Leave"}
8	1001	2	TEACHER	Teacher Leave Approved	Your Earned Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	11	f	2026-11-28 21:01:17.672835+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 11, "from_date": "Mon Nov 30", "leave_type": "Earned Leave"}
9	1001	2	TEACHER	Teacher Leave Approved	Your Casual Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	12	f	2026-11-28 21:03:31.003826+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 12, "from_date": "Mon Nov 30", "leave_type": "Casual Leave"}
10	1001	2	TEACHER	Teacher Leave Approved	Your Casual Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	12	f	2026-11-28 21:04:19.556546+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 12, "from_date": "Mon Nov 30", "leave_type": "Casual Leave"}
11	1001	2	TEACHER	Teacher Leave Approved	Your Earned Leave application (Mon Nov 30 to Mon Nov 30) has been approved by the administration.	TEACHER_LEAVE_APPROVED	11	f	2026-11-28 21:04:24.69029+00	2	{"screen": "TeacherLeave", "status": "APPROVED", "to_date": "Mon Nov 30", "leave_id": 11, "from_date": "Mon Nov 30", "leave_type": "Earned Leave"}
\.


--
-- Data for Name: organization; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.organization (org_id, org_code, organization_name, organization_type, contact_person, email, phone_number, alternate_phone, website, address_line_1, address_line_2, city, state, country, postal_code, timezone, currency, date_format, academic_year_start_month, logo_url, status, is_active, is_deleted, created_at, updated_at, created_by, updated_by) FROM stdin;
1002	SCH-MYS-1002	St. Philomena's School, Mysore	School	Administrator	admin@stphilomenasmysore.edu.in	9876543211	\N	\N	\N	\N	Mysore	Karnataka	India	\N	Asia/Kolkata	INR	YYYY-MM-DD	June	\N	ACTIVE	t	f	2026-09-14 18:35:47.20214	2026-09-14 18:35:47.20214	1001	\N
1001	SCH-MYS-1001	St. Ann's Primiry School, Mysore	School	Administrator	admin@stannsmysore.edu.in	9876543210	\N	\N	\N	\N	Mysore	Karnataka	India	\N	Asia/Kolkata	INR	YYYY-MM-DD	June	\N	ACTIVE	t	f	2026-09-14 18:34:40.846529	2026-09-14 18:34:40.846529	1001	\N
\.


--
-- Data for Name: student_enrollment; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.student_enrollment (enrollment_id, org_id, student_id, academic_year_id, academic_set_id, roll_number, enrollment_date, status, promoted_from_set_id, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	11	2	2	fwef	2026-09-12	ENROLLED	1	2026-09-12 20:31:55.692995+00	2026-09-12 20:33:28.583033+00	0	0	f
2	1001	11	1	1	fwef	2026-09-12	PROMOTED	2	2026-09-12 20:33:14.794314+00	2026-09-22 17:54:59.055153+00	0	0	f
6	1001	11	4	4	01	2026-09-22	ENROLLED	1	2026-09-22 17:51:25.63986+00	2026-09-22 19:22:23.136062+00	0	0	f
4	1001	12	4	4	02	2026-09-22	ENROLLED	\N	2026-09-22 17:50:36.751621+00	2026-09-22 19:22:23.136062+00	0	0	f
5	1001	13	4	4	03	2026-09-22	ENROLLED	\N	2026-09-22 17:50:36.751621+00	2026-09-22 19:22:23.136062+00	0	0	f
15	1001	14	6	5	202	2026-11-04	ENROLLED	\N	2026-11-04 05:55:17.871313+00	2026-11-04 05:55:17.871313+00	0	0	f
16	1001	12	6	5	01	2026-11-04	ENROLLED	\N	2026-11-04 05:55:29.425792+00	2026-11-04 05:55:29.425792+00	0	0	f
17	1001	13	6	5	02	2026-11-04	ENROLLED	\N	2026-11-04 05:55:29.425792+00	2026-11-04 05:55:29.425792+00	0	0	f
18	1001	10	6	6	01	2026-11-04	ENROLLED	\N	2026-11-04 05:56:34.634045+00	2026-11-04 05:56:34.634045+00	0	0	f
\.


--
-- Data for Name: student_exam_marks; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.student_exam_marks (mark_id, org_id, exam_id, student_id, scored_marks, is_absent, grade, remarks, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	1	11	332.00	f	A+		2026-09-12 20:34:11.962986+00	2026-09-12 20:34:11.962986+00	0	0	f
2	1001	2	12	55.00	f	C		2026-09-22 17:57:19.58145+00	2026-09-22 17:57:26.572025+00	0	0	f
3	1001	2	13	5.00	f	F		2026-09-22 17:57:19.58145+00	2026-09-22 17:57:26.572025+00	0	0	f
4	1001	2	11	41.00	f	D		2026-09-22 17:57:19.58145+00	2026-09-22 17:57:26.572025+00	0	0	f
8	1001	14	10	87.00	f	A		2026-11-23 19:26:08.852578+00	2026-11-23 19:26:08.852578+00	2	2	f
9	1001	18	12	88.00	f	A+		2026-11-25 17:46:46.755423+00	2026-11-25 17:46:46.755423+00	0	0	f
10	1001	18	13	74.00	f	A+		2026-11-25 17:46:46.755423+00	2026-11-25 17:46:46.755423+00	0	0	f
11	1001	18	14	56.00	f	A+		2026-11-25 17:46:46.755423+00	2026-11-25 17:46:46.755423+00	0	0	f
12	1001	19	12	66.00	f	A+		2026-11-25 17:47:25.471537+00	2026-11-25 17:47:25.471537+00	0	0	f
13	1001	19	13	5.00	f	F		2026-11-25 17:47:25.471537+00	2026-11-25 17:47:25.471537+00	0	0	f
14	1001	19	14	63.00	f	A+		2026-11-25 17:47:25.471537+00	2026-11-25 17:47:25.471537+00	0	0	f
15	1001	20	12	55.00	f	A+		2026-11-25 17:47:39.037357+00	2026-11-25 17:47:39.037357+00	0	0	f
16	1001	20	13	52.00	f	A+		2026-11-25 17:47:39.037357+00	2026-11-25 17:47:39.037357+00	0	0	f
17	1001	20	14	2.00	f	F		2026-11-25 17:47:39.037357+00	2026-11-25 17:47:39.037357+00	0	0	f
\.


--
-- Data for Name: student_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.student_master (student_id, org_id, admission_id, student_code, registration_no, roll_no, emis_no, academic_year, class_id, section_id, student_status, admission_imported_at, is_active, created_by, created_at, updated_by, updated_at, is_deleted) FROM stdin;
10	1001	1	STU-ORG1001-000001	REG-ORG1001-2026-000001	\N	\N	2026-27	Class 1	A	Active	2026-08-24 19:20:05.734654+00	t	0	2026-08-24 19:20:05.734654+00	0	2026-08-24 19:20:05.734654+00	f
11	1001	3	STU-ORG1001-000002	REG-ORG1001-2026-000002	\N	\N	2026-27	Class 1	A	Transferred	2026-08-24 19:20:05.934762+00	f	0	2026-08-24 19:20:05.934762+00	0	2026-08-24 19:20:43.904307+00	f
13	1001	6	STU-ORG1001-000004	REG-ORG1001-2026-000004	\N	\N	2026-27	Class 5	A	Active	2026-09-21 18:09:58.495294+00	t	0	2026-09-21 18:09:58.495294+00	0	2026-09-21 18:09:58.495294+00	f
14	1001	7	STU-ORG1001-000005	REG-ORG1001-2026-000005	\N	\N	2026-27	Class 1	A	Active	2026-10-29 09:40:19.222195+00	t	0	2026-10-29 09:40:19.222195+00	0	2026-11-25 19:26:01.638525+00	f
12	1001	5	STU-ORG1001-000003	REG-ORG1001-2026-000003	\N	\N	2026-27	Class 1	A	Active	2026-08-24 19:20:06.128199+00	t	0	2026-08-24 19:20:06.128199+00	0	2026-11-25 19:26:12.014322+00	f
\.


--
-- Data for Name: subject_teacher_assignment; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.subject_teacher_assignment (assignment_id, org_id, academic_year_id, academic_set_id, subject_name, subject_code, teacher_id, periods_per_week, status, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	1	1	dvsdv	vzdv	2	5	ACTIVE	2026-09-11 20:33:17.731822+00	2026-09-11 20:33:17.731822+00	2	2	f
3	1001	2	2	fwef	wefw	1	5	ACTIVE	2026-09-12 20:32:15.36375+00	2026-09-12 20:32:15.36375+00	1	1	f
4	1001	2	2	fwefw	fwefw	2	5	ACTIVE	2026-09-12 20:32:30.870579+00	2026-09-12 20:32:30.870579+00	2	2	f
2	1001	2	2	fwe	ffwefw	1	5	INACTIVE	2026-09-12 20:32:07.007677+00	2026-09-12 20:32:37.777714+00	1	0	t
6	1001	4	3	Maths	2003	5	5	ACTIVE	2026-09-22 17:53:09.087798+00	2026-09-22 17:53:09.087798+00	5	5	f
7	1001	4	3	English	2005	2	5	ACTIVE	2026-09-22 17:53:25.610124+00	2026-09-22 17:53:25.610124+00	2	2	f
5	1001	4	3	Kannada	2000	5	5	ACTIVE	2026-09-22 17:52:46.600178+00	2026-09-22 17:54:24.352624+00	5	5	f
9	1001	4	4	pt	888	2	5	ACTIVE	2026-09-22 18:45:45.750624+00	2026-09-22 18:45:45.750624+00	2	2	f
10	1001	6	6	english	330	5	8	ACTIVE	2026-11-04 05:57:50.802213+00	2026-11-04 05:57:50.802213+00	5	5	f
11	1001	6	5	kannada	222	1	5	ACTIVE	2026-11-04 05:58:28.419692+00	2026-11-04 05:58:28.419692+00	1	1	f
12	1001	6	6	maths	33s	2	5	ACTIVE	2026-11-04 17:12:38.326407+00	2026-11-04 17:12:38.326407+00	2	2	f
13	1001	6	7	social	585	2	5	ACTIVE	2026-11-04 18:22:17.821966+00	2026-11-04 18:22:17.821966+00	2	2	f
14	1001	6	8	english	44778855	6	8	ACTIVE	2026-11-21 17:21:42.646247+00	2026-11-21 17:21:42.646247+00	6	6	f
15	1001	6	8	pt	sss	2	8	INACTIVE	2026-11-21 17:23:06.781219+00	2026-11-21 17:24:04.518977+00	2	0	t
16	1001	6	8	maths	sss	6	8	ACTIVE	2026-11-24 10:06:41.096513+00	2026-11-24 10:06:42.680131+00	0	0	f
18	1001	6	8	drawing	ddd	2	5	ACTIVE	2026-11-24 10:07:13.503337+00	2026-11-24 10:07:13.503337+00	2	2	f
20	1001	6	5	evs	aa	2	7	ACTIVE	2026-11-25 10:55:03.256296+00	2026-11-25 10:55:03.256296+00	0	0	f
19	1001	6	5	english	eee	6	8	INACTIVE	2026-11-25 07:39:31.250375+00	2026-11-25 17:30:36.946243+00	6	0	t
21	1001	6	5	art and craft	wsww	6	8	ACTIVE	2026-11-25 17:31:18.294207+00	2026-11-25 17:31:18.294207+00	6	6	f
\.


--
-- Data for Name: teacher_details; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.teacher_details (teacher_id, org_id, teacher_code, email, user_type, role, first_name, middle_name, last_name, full_name, gender, date_of_birth, marital_status, phone, address_line_1, address_line_2, city, state, country, postal_code, emergency_contact_name, emergency_contact_phone, emergency_contact_relationship, qualification, specialization, experience_years, primary_subject, secondary_subject, languages_known, cognito_user_id, login_enabled, status, created_at, updated_at, created_by, updated_by, is_active, is_deleted, total_leaves, cognatio_user_id, cognatio_email) FROM stdin;
2	1001	TCH-ORG1001-000002	ramug@yopmail.com	TEACHER	TEACHER	ramu	g	s	ramu g s	Male	2026-09-18	Single	8877665544	Mysore	Mysore	\N	Maharashtra	India	3344444	gashchjg	8877666666	Parent	B.Ed	csd	4.0	fsd	sd	English, Hindi	\N	f	Active	2026-09-02 18:42:48.121664	2026-09-02 18:42:48.121664	0	0	t	f	\N	\N	\N
1	1001	TCH-ORG1001-000001	shekar@yopmail.com	ADMIN	ADMIN	chandru	\N	A	chandru A	Male	2026-09-05	Single	0099887765	Mysore	mysore	asdcfa	Maharashtra	India	887766	father	8837788888	Parent	B.Ed	cs	2.0	2	2	English, Hindi	\N	f	Active	2026-09-02 18:33:44.68051	2026-09-02 18:33:44.68051	0	0	t	f	\N	\N	\N
3	1002	TCH-ORG1001-000003	chandru01@yopmail.com	ADMIN	ADMIN	super	\N	admin	super admin	Male	2026-09-01	Single	3355552233	Mysore	mysore	karnataka	Maharashtra	India	232222	kiren	8829292827	Spouse	M.Sc	CS	3.0	computer	all	English, Hindi	\N	f	Active	2026-09-13 18:10:00.097337	2026-09-13 18:10:00.097337	0	0	t	f	18	\N	\N
4	1002	TCH-ORG1002-000002	anantha@yopmail.com	TEACHER	TEACHER	anantha	dsav	M	anantha dsav M	Male	2026-09-09	Single	3344333322	mysore	karnataka	mysore	Karnataka	India	544454	fwewf	4455555555	Parent	B.Ed	fadf	0.0	fsda	fasd	English, Hindi	\N	f	Active	2026-09-13 20:29:09.366479	2026-09-13 20:29:09.366479	0	0	t	f	18	\N	\N
5	1001	TCH-ORG1001-000003	shekar13@yopmail.com	TEACHER	TEACHER	vsv	cvCV	vCXVCXV	vsv cvCV vCXVCXV	Male	2026-09-08	Married	5566998888	cxvXCv	cvCXVX	vVXVX	Maharashtra	India	556699	vCXVCV	6566998855	Spouse	B.Ed	cv CXV	0.0	vCVxc	cxvCV	English, Hindi	\N	f	Active	2026-09-21 18:11:48.840042	2026-09-21 18:11:48.840042	0	0	t	f	18	\N	\N
6	1001	TCH-ORG1001-000004	test2@yopmail.com	TEACHER	TEACHER	shashi	kanth	s	shashi kanth s	Male	2026-04-15	Single	1122336655	asas	asas	asas	Maharashtra	India	556633	sadasd	5566332211	Spouse	B.Ed	dasd	0.0	dad	sad	English, Hindi	\N	f	Active	2026-11-21 17:20:41.883116	2026-11-21 17:20:41.883116	0	0	t	f	18	\N	\N
\.


--
-- Data for Name: teacher_document; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.teacher_document (id, org_id, teacher_id, document_name, document_type, s3_key, file_size_bytes, mime_type, verified, verified_by, verified_at, created_by, created_at, updated_at, is_deleted) FROM stdin;
1	1001	2	profile	Profile Photo	school-data/1001/teacher/2/1787857854496_blog12.jpg	52953	image/jpeg	f	\N	\N	0	2026-08-27 19:10:55.489052	2026-08-27 19:10:55.489052	f
2	1001	2	pan	PAN	school-data/1001/teacher/2/1787857882674_Search____1_.docx	89170	application/vnd.openxmlformats-officedocument.wordprocessingml.document	f	\N	\N	0	2026-08-27 19:11:23.896601	2026-08-27 19:11:23.896601	f
3	1001	2	Room-2	Experience Certificate	school-data/1001/teacher/2/1793643773309_Room-2.pdf	164049	application/pdf	f	\N	\N	0	2026-11-02 18:22:54.498629	2026-11-02 18:22:54.498629	f
4	1001	1	Room-1	Joining Documents	school-data/1001/teacher/1/1793643811653_Room-1.pdf	164012	application/pdf	f	\N	\N	0	2026-11-02 18:23:32.266873	2026-11-02 18:23:32.266873	f
5	1001	2	profile	Profile Photo	school-data/1001/teacher/2/1793819987895_images.jpg	25360	image/jpeg	f	\N	\N	0	2026-11-04 19:19:49.403391	2026-11-04 19:19:49.403391	f
\.


--
-- Data for Name: teacher_employment; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.teacher_employment (id, org_id, teacher_id, employee_number, department, designation, employment_type, employment_status, joining_date, confirmation_date, reporting_manager, class_teacher_of, house_assigned, previous_school_name, previous_designation, previous_experience_years, total_experience_years, work_location, shift_name, last_working_date, exit_reason, remarks, created_at, updated_at, created_by, updated_by) FROM stdin;
5	1001	1	chandru	Mathematics	Senior Teacher (PGT)	Full-Time	Permanent	2026-09-02	\N	casd	cs	cs	cs	cs	0.0	0.0	Main Campus	Morning	\N	\N	\N	2026-09-02 18:33:44.68051	2026-09-02 18:33:44.68051	0	0
6	1001	2	EMP-TCH-ORG1001-000002	Mathematics	Senior Teacher (PGT)	Full-Time	Permanent	2026-09-02	\N	csd	csd	csd	csd	csd	0.0	0.0	Main Campus	Morning	\N	\N	\N	2026-09-02 18:42:48.121664	2026-09-02 18:42:48.121664	0	0
7	1001	3	chandu	Mathematics	Senior Teacher (PGT)	Full-Time	Permanent	2026-09-13	\N	hod	teacer	green	ddd	ddd	0.0	0.0	Main Campus	Morning	\N	\N	\N	2026-09-13 18:10:00.097337	2026-09-13 18:10:00.097337	0	0
8	1002	4	dvasdf	Mathematics	Senior Teacher (PGT)	Contract	Permanent	2026-09-13	\N	sdvfsd	fdf	sdfs	fsdf	sdfds	0.0	0.0	Main Campus	Morning	\N	\N	\N	2026-09-13 20:29:09.366479	2026-09-13 20:29:09.366479	0	0
9	1001	5	vCXVv	Mathematics	Senior Teacher (PGT)	Full-Time	Permanent	2026-09-21	\N	v XCVX	XCVCXV	cXvCV	cxVCXV	XCVXCV	0.0	0.0	Main Campus	Morning	\N	\N	\N	2026-09-21 18:11:48.840042	2026-09-21 18:11:48.840042	0	0
10	1001	6	da	Arts, Craft & Music	Physical Education Teacher (PET)	Full-Time	Permanent	2026-11-21	\N	asdas	dasd	dasd	dasda	\N	0.0	0.0	Main Campus	Morning	\N	\N	\N	2026-11-21 17:20:41.883116	2026-11-21 17:20:41.883116	0	0
\.


--
-- Data for Name: teacher_leave; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.teacher_leave (leave_id, org_id, teacher_id, leave_type, from_date, to_date, total_days, reason, status, admin_remark, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
10	1001	2	Earned Leave	2026-11-28	2026-11-30	3.0	rrrrrrrrrrrrrrrrrrrrrrr	APPROVED	wwwwwwwwwwwwww	2026-11-04 17:11:06.535617	2026-11-04 17:11:40.395905	2	0	f
12	1001	2	Casual Leave	2026-11-30	2026-11-30	1.0	Test	APPROVED	\N	2026-11-28 19:54:16.473031	2026-11-28 21:04:19.234082	2	2	f
11	1001	2	Earned Leave	2026-11-30	2026-11-30	1.0	feaver	APPROVED	\N	2026-11-28 17:37:12.256975	2026-11-28 21:04:24.370765	2	2	f
\.


--
-- Data for Name: teacher_payroll; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.teacher_payroll (id, org_id, teacher_id, salary_structure, basic_salary, hra_amount, da_amount, medical_allowance, conveyance_allowance, special_allowance, other_allowance, gross_salary, pf_applicable, pf_amount, esi_applicable, esi_amount, professional_tax, income_tax, other_deductions, total_deductions, net_salary, bank_name, account_holder_name, account_number, ifsc_code, branch_name, upi_id, payment_mode, salary_effective_from, created_at, updated_at, created_by, updated_by) FROM stdin;
5	1001	1	Standard	35000.00	14000.00	7000.00	2000.00	2500.00	0.00	0.00	60500.00	t	4200.00	f	0.00	200.00	1500.00	0.00	5900.00	54600.00	cs	cs	776655443322	7766666666	cxsxs	acs@upi	Bank Transfer	2026-09-02	2026-09-02 18:33:44.68051	2026-09-02 18:33:44.68051	0	0
6	1001	2	Standard	35000.00	14000.00	7000.00	2000.00	2500.00	0.00	0.00	60500.00	t	4200.00	f	0.00	200.00	1500.00	0.00	5900.00	54600.00	csd	csd	887766554433	6677666777	cds	sdcd@upi	Bank Transfer	2026-09-02	2026-09-02 18:42:48.121664	2026-09-02 18:42:48.121664	0	0
7	1001	3	Standard	35000.00	14000.00	7000.00	2000.00	2500.00	0.00	0.00	60500.00	t	4200.00	f	0.00	200.00	1500.00	0.00	5900.00	54600.00	sdsd	232322222222	32233232323	dfdfsdfsf	fafd	fafaf@upi	Bank Transfer	2026-09-13	2026-09-13 18:10:00.097337	2026-09-13 18:10:00.097337	0	0
8	1002	4	Standard	35000.00	14000.00	7000.00	2000.00	2500.00	0.00	0.00	60500.00	t	4200.00	f	0.00	200.00	1500.00	0.00	5900.00	54600.00	sbm	safdas	33444555555554	cdsfsdfs	sdfsdf	asfa@upi	Bank Transfer	2026-09-13	2026-09-13 20:29:09.366479	2026-09-13 20:29:09.366479	0	0
9	1001	5	Standard	35000.00	14000.00	7000.00	2000.00	2500.00	0.00	0.00	60500.00	t	4200.00	f	0.00	200.00	1500.00	0.00	5900.00	54600.00	vXCV	vCXvCV	558899663322	vCXvXVXC	XCVXCVXCV	XCVXCVX@upi	Bank Transfer	2026-09-21	2026-09-21 18:11:48.840042	2026-09-21 18:11:48.840042	0	0
10	1001	6	Standard	35000.00	14000.00	7000.00	2000.00	2500.00	0.00	0.00	60500.00	t	4200.00	f	0.00	200.00	1500.00	0.00	5900.00	54600.00	sadasd	sdads	778899665544	dasdas	dadada	sdasdasda	Bank Transfer	2026-11-21	2026-11-21 17:20:41.883116	2026-11-21 17:20:41.883116	0	0
\.


--
-- Data for Name: timetable_detail; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.timetable_detail (period_id, timetable_id, org_id, day_of_week, period_number, start_time, end_time, subject_name, subject_code, teacher_id, room_number, color, created_at, updated_at, is_deleted) FROM stdin;
110	1	1001	Monday	1	09:00 AM	09:45 AM	art and craft	wsww	6		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
111	1	1001	Monday	2	09:50 AM	10:35 AM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
112	1	1001	Monday	3	10:50 AM	11:35 AM	english	eee	6		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
113	1	1001	Monday	4	11:40 AM	12:25 PM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
114	1	1001	Tuesday	1	09:00 AM	09:45 AM	evs	aa	2		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
115	1	1001	Tuesday	2	09:50 AM	10:35 AM	english	eee	6		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
116	1	1001	Tuesday	3	10:50 AM	11:35 AM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
117	1	1001	Tuesday	4	11:40 AM	12:25 PM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
118	1	1001	Wednesday	1	09:00 AM	09:45 AM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
119	1	1001	Wednesday	2	09:50 AM	10:35 AM	evs	aa	2		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
120	1	1001	Wednesday	3	10:50 AM	11:35 AM	evs	aa	2		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
121	1	1001	Wednesday	4	11:40 AM	12:25 PM	evs	aa	2		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
122	1	1001	Thursday	1	09:00 AM	09:45 AM	art and craft	wsww	6		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
123	1	1001	Thursday	2	09:50 AM	10:35 AM	english	eee	6		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
124	1	1001	Thursday	3	10:50 AM	11:35 AM	english	eee	6		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
125	1	1001	Thursday	4	11:40 AM	12:25 PM	english	eee	6		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
126	1	1001	Friday	1	09:00 AM	09:45 AM	art and craft	wsww	6		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
127	1	1001	Friday	2	09:50 AM	10:35 AM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
128	1	1001	Friday	3	10:50 AM	11:35 AM	art and craft	wsww	6		#D97706	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
129	1	1001	Friday	4	11:40 AM	12:25 PM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
130	1	1001	Saturday	1	09:00 AM	09:45 AM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
131	1	1001	Saturday	2	09:50 AM	10:35 AM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
132	1	1001	Saturday	3	10:50 AM	11:35 AM	kannada	222	1		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
133	1	1001	Saturday	4	11:40 AM	12:25 PM	english	eee	6		#2563EB	2026-11-25 19:20:29.206933+00	2026-11-25 19:20:29.206933+00	f
\.


--
-- Data for Name: timetable_master; Type: TABLE DATA; Schema: school; Owner: -
--

COPY school.timetable_master (timetable_id, org_id, academic_year_id, academic_set_id, class_id, section, timetable_name, description, is_active, status, created_at, updated_at, created_by, updated_by, is_deleted) FROM stdin;
1	1001	6	5	2	A	Standard Weekly Schedule	\N	t	ACTIVE	2026-11-25 07:40:21.872529+00	2026-11-25 19:20:29.206933+00	0	0	f
\.


--
-- Name: academic_calendar_calendar_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.academic_calendar_calendar_id_seq', 7, true);


--
-- Name: academic_exam_exam_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.academic_exam_exam_id_seq', 20, true);


--
-- Name: academic_set_academic_set_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.academic_set_academic_set_id_seq', 8, true);


--
-- Name: academic_year_academic_year_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.academic_year_academic_year_id_seq', 7, true);


--
-- Name: admission_application_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.admission_application_id_seq', 7, true);


--
-- Name: admission_document_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.admission_document_id_seq', 6, true);


--
-- Name: admission_status_history_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.admission_status_history_id_seq', 77, true);


--
-- Name: attendance_details_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.attendance_details_id_seq', 27, true);


--
-- Name: attendance_header_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.attendance_header_id_seq', 18, true);


--
-- Name: attendance_status_master_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.attendance_status_master_id_seq', 1, false);


--
-- Name: class_master_class_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.class_master_class_id_seq', 7, true);


--
-- Name: class_section_class_section_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.class_section_class_section_id_seq', 14, true);


--
-- Name: class_subject_subject_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.class_subject_subject_id_seq', 6, true);


--
-- Name: device_tokens_device_token_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.device_tokens_device_token_id_seq', 57, true);


--
-- Name: event_content_event_content_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.event_content_event_content_id_seq', 15, true);


--
-- Name: event_master_event_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.event_master_event_id_seq', 7, true);


--
-- Name: exam_master_exam_master_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.exam_master_exam_master_id_seq', 4, true);


--
-- Name: exam_subject_config_config_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.exam_subject_config_config_id_seq', 10, true);


--
-- Name: holiday_master_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.holiday_master_id_seq', 1, false);


--
-- Name: mobile_user_credentials_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.mobile_user_credentials_id_seq', 3, true);


--
-- Name: notification_master_notification_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.notification_master_notification_id_seq', 11, true);


--
-- Name: organization_org_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.organization_org_id_seq', 1002, true);


--
-- Name: seq_class_code_org_1001; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.seq_class_code_org_1001', 7, true);


--
-- Name: seq_section_code_org_1001; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.seq_section_code_org_1001', 14, true);


--
-- Name: student_enrollment_enrollment_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.student_enrollment_enrollment_id_seq', 18, true);


--
-- Name: student_exam_marks_mark_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.student_exam_marks_mark_id_seq', 17, true);


--
-- Name: student_master_student_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.student_master_student_id_seq', 14, true);


--
-- Name: subject_teacher_assignment_assignment_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.subject_teacher_assignment_assignment_id_seq', 21, true);


--
-- Name: teacher_details_teacher_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.teacher_details_teacher_id_seq', 6, true);


--
-- Name: teacher_document_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.teacher_document_id_seq', 5, true);


--
-- Name: teacher_employment_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.teacher_employment_id_seq', 10, true);


--
-- Name: teacher_leave_leave_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.teacher_leave_leave_id_seq', 12, true);


--
-- Name: teacher_payroll_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.teacher_payroll_id_seq', 10, true);


--
-- Name: timetable_detail_period_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.timetable_detail_period_id_seq', 133, true);


--
-- Name: timetable_master_timetable_id_seq; Type: SEQUENCE SET; Schema: school; Owner: -
--

SELECT pg_catalog.setval('school.timetable_master_timetable_id_seq', 7, true);


--
-- Name: academic_calendar academic_calendar_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_calendar
    ADD CONSTRAINT academic_calendar_pkey PRIMARY KEY (calendar_id);


--
-- Name: academic_exam academic_exam_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_exam
    ADD CONSTRAINT academic_exam_pkey PRIMARY KEY (exam_id);


--
-- Name: academic_set academic_set_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_set
    ADD CONSTRAINT academic_set_pkey PRIMARY KEY (academic_set_id);


--
-- Name: academic_year academic_year_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_year
    ADD CONSTRAINT academic_year_pkey PRIMARY KEY (academic_year_id);


--
-- Name: admission_application admission_application_application_no_key; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.admission_application
    ADD CONSTRAINT admission_application_application_no_key UNIQUE (application_no);


--
-- Name: admission_application admission_application_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.admission_application
    ADD CONSTRAINT admission_application_pkey PRIMARY KEY (id);


--
-- Name: admission_document admission_document_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.admission_document
    ADD CONSTRAINT admission_document_pkey PRIMARY KEY (id);


--
-- Name: admission_status_history admission_status_history_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.admission_status_history
    ADD CONSTRAINT admission_status_history_pkey PRIMARY KEY (id);


--
-- Name: attendance_details attendance_details_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_details
    ADD CONSTRAINT attendance_details_pkey PRIMARY KEY (id);


--
-- Name: attendance_header attendance_header_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_header
    ADD CONSTRAINT attendance_header_pkey PRIMARY KEY (id);


--
-- Name: attendance_status_master attendance_status_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_status_master
    ADD CONSTRAINT attendance_status_master_pkey PRIMARY KEY (id);


--
-- Name: attendance_status_master attendance_status_master_status_code_key; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_status_master
    ADD CONSTRAINT attendance_status_master_status_code_key UNIQUE (status_code);


--
-- Name: class_master class_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_master
    ADD CONSTRAINT class_master_pkey PRIMARY KEY (class_id);


--
-- Name: class_section class_section_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_section
    ADD CONSTRAINT class_section_pkey PRIMARY KEY (class_section_id);


--
-- Name: class_subject class_subject_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_subject
    ADD CONSTRAINT class_subject_pkey PRIMARY KEY (subject_id);


--
-- Name: device_tokens device_tokens_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.device_tokens
    ADD CONSTRAINT device_tokens_pkey PRIMARY KEY (device_token_id);


--
-- Name: event_content event_content_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.event_content
    ADD CONSTRAINT event_content_pkey PRIMARY KEY (event_content_id);


--
-- Name: event_master event_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.event_master
    ADD CONSTRAINT event_master_pkey PRIMARY KEY (event_id);


--
-- Name: exam_master exam_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_master
    ADD CONSTRAINT exam_master_pkey PRIMARY KEY (exam_master_id);


--
-- Name: exam_subject_config exam_subject_config_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_subject_config
    ADD CONSTRAINT exam_subject_config_pkey PRIMARY KEY (config_id);


--
-- Name: holiday_master holiday_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.holiday_master
    ADD CONSTRAINT holiday_master_pkey PRIMARY KEY (id);


--
-- Name: mobile_user_credentials mobile_user_credentials_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.mobile_user_credentials
    ADD CONSTRAINT mobile_user_credentials_pkey PRIMARY KEY (id);


--
-- Name: notification_master notification_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.notification_master
    ADD CONSTRAINT notification_master_pkey PRIMARY KEY (notification_id);


--
-- Name: organization organization_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.organization
    ADD CONSTRAINT organization_pkey PRIMARY KEY (org_id);


--
-- Name: student_enrollment student_enrollment_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_enrollment
    ADD CONSTRAINT student_enrollment_pkey PRIMARY KEY (enrollment_id);


--
-- Name: student_exam_marks student_exam_marks_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_exam_marks
    ADD CONSTRAINT student_exam_marks_pkey PRIMARY KEY (mark_id);


--
-- Name: student_master student_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_master
    ADD CONSTRAINT student_master_pkey PRIMARY KEY (student_id);


--
-- Name: subject_teacher_assignment subject_teacher_assignment_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.subject_teacher_assignment
    ADD CONSTRAINT subject_teacher_assignment_pkey PRIMARY KEY (assignment_id);


--
-- Name: teacher_details teacher_details_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_details
    ADD CONSTRAINT teacher_details_pkey PRIMARY KEY (teacher_id);


--
-- Name: teacher_document teacher_document_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_document
    ADD CONSTRAINT teacher_document_pkey PRIMARY KEY (id);


--
-- Name: teacher_employment teacher_employment_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_employment
    ADD CONSTRAINT teacher_employment_pkey PRIMARY KEY (id);


--
-- Name: teacher_leave teacher_leave_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_leave
    ADD CONSTRAINT teacher_leave_pkey PRIMARY KEY (leave_id);


--
-- Name: teacher_payroll teacher_payroll_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_payroll
    ADD CONSTRAINT teacher_payroll_pkey PRIMARY KEY (id);


--
-- Name: timetable_detail timetable_detail_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_detail
    ADD CONSTRAINT timetable_detail_pkey PRIMARY KEY (period_id);


--
-- Name: timetable_master timetable_master_pkey; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_master
    ADD CONSTRAINT timetable_master_pkey PRIMARY KEY (timetable_id);


--
-- Name: academic_set uq_academic_set_org_year_class_sec; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_set
    ADD CONSTRAINT uq_academic_set_org_year_class_sec UNIQUE (org_id, academic_year_id, class_id, section);


--
-- Name: academic_year uq_academic_year_org_name; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_year
    ADD CONSTRAINT uq_academic_year_org_name UNIQUE (org_id, year_name);


--
-- Name: attendance_details uq_attendance_details_student; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_details
    ADD CONSTRAINT uq_attendance_details_student UNIQUE (attendance_header_id, student_id);


--
-- Name: attendance_header uq_attendance_header_entry; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_header
    ADD CONSTRAINT uq_attendance_header_entry UNIQUE (org_id, academic_id, class_id, section_id, attendance_date);


--
-- Name: class_master uq_class_org_code; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_master
    ADD CONSTRAINT uq_class_org_code UNIQUE (org_id, class_code);


--
-- Name: class_master uq_class_org_name; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_master
    ADD CONSTRAINT uq_class_org_name UNIQUE (org_id, class_name);


--
-- Name: class_subject uq_class_subject_org_name; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_subject
    ADD CONSTRAINT uq_class_subject_org_name UNIQUE (org_id, class_id, subject_name);


--
-- Name: device_tokens uq_device_tokens_org_user_token; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.device_tokens
    ADD CONSTRAINT uq_device_tokens_org_user_token UNIQUE (org_id, user_id, fcm_token);


--
-- Name: exam_master uq_exam_master_org_year_class_name; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_master
    ADD CONSTRAINT uq_exam_master_org_year_class_name UNIQUE (org_id, academic_year_id, class_id, exam_name);


--
-- Name: exam_subject_config uq_exam_subject_config; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_subject_config
    ADD CONSTRAINT uq_exam_subject_config UNIQUE (org_id, exam_master_id, academic_set_id, subject_name);


--
-- Name: holiday_master uq_holiday_master_date; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.holiday_master
    ADD CONSTRAINT uq_holiday_master_date UNIQUE (org_id, academic_id, holiday_date);


--
-- Name: mobile_user_credentials uq_mobile_user_cred_org_email; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.mobile_user_credentials
    ADD CONSTRAINT uq_mobile_user_cred_org_email UNIQUE (org_id, email);


--
-- Name: mobile_user_credentials uq_mobile_user_cred_org_phone; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.mobile_user_credentials
    ADD CONSTRAINT uq_mobile_user_cred_org_phone UNIQUE (org_id, phone_number);


--
-- Name: organization uq_organization_org_code; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.organization
    ADD CONSTRAINT uq_organization_org_code UNIQUE (org_code);


--
-- Name: class_section uq_section_org_class_name; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_section
    ADD CONSTRAINT uq_section_org_class_name UNIQUE (org_id, class_id, section_name);


--
-- Name: class_section uq_section_org_code; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_section
    ADD CONSTRAINT uq_section_org_code UNIQUE (org_id, section_code);


--
-- Name: student_enrollment uq_student_enrollment_year; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_enrollment
    ADD CONSTRAINT uq_student_enrollment_year UNIQUE (org_id, academic_year_id, student_id);


--
-- Name: student_exam_marks uq_student_exam_mark; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_exam_marks
    ADD CONSTRAINT uq_student_exam_mark UNIQUE (org_id, exam_id, student_id);


--
-- Name: student_master uq_student_org_admission; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_master
    ADD CONSTRAINT uq_student_org_admission UNIQUE (org_id, admission_id);


--
-- Name: student_master uq_student_org_code; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_master
    ADD CONSTRAINT uq_student_org_code UNIQUE (org_id, student_code);


--
-- Name: student_master uq_student_org_registration_no; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_master
    ADD CONSTRAINT uq_student_org_registration_no UNIQUE (org_id, registration_no);


--
-- Name: subject_teacher_assignment uq_subject_teacher_assignment; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.subject_teacher_assignment
    ADD CONSTRAINT uq_subject_teacher_assignment UNIQUE (org_id, academic_set_id, subject_name, teacher_id);


--
-- Name: teacher_details uq_teacher_details_code; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_details
    ADD CONSTRAINT uq_teacher_details_code UNIQUE (org_id, teacher_code);


--
-- Name: teacher_employment uq_teacher_employment_emp_no; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_employment
    ADD CONSTRAINT uq_teacher_employment_emp_no UNIQUE (org_id, employee_number);


--
-- Name: timetable_detail uq_timetable_period; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_detail
    ADD CONSTRAINT uq_timetable_period UNIQUE (timetable_id, day_of_week, period_number);


--
-- Name: timetable_master uq_timetable_set; Type: CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_master
    ADD CONSTRAINT uq_timetable_set UNIQUE (org_id, academic_year_id, academic_set_id);


--
-- Name: idx_academic_calendar_org_year; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_academic_calendar_org_year ON school.academic_calendar USING btree (org_id, academic_year_id, start_date) WHERE (is_deleted = false);


--
-- Name: idx_academic_exam_set; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_academic_exam_set ON school.academic_exam USING btree (org_id, academic_set_id) WHERE (is_deleted = false);


--
-- Name: idx_academic_set_class_teacher; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_academic_set_class_teacher ON school.academic_set USING btree (org_id, class_teacher_id) WHERE (is_deleted = false);


--
-- Name: idx_academic_set_org_year; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_academic_set_org_year ON school.academic_set USING btree (org_id, academic_year_id) WHERE (is_deleted = false);


--
-- Name: idx_academic_year_org_status; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_academic_year_org_status ON school.academic_year USING btree (org_id, status) WHERE (is_deleted = false);


--
-- Name: idx_admission_doc_app_org; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_admission_doc_app_org ON school.admission_document USING btree (org_id, admission_id);


--
-- Name: idx_admission_history_app_org; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_admission_history_app_org ON school.admission_status_history USING btree (org_id, admission_id, created_at DESC);


--
-- Name: idx_admission_org_aadhaar; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_admission_org_aadhaar ON school.admission_application USING btree (org_id, aadhaar_no) WHERE ((aadhaar_no IS NOT NULL) AND (is_deleted = false));


--
-- Name: idx_admission_org_active; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_admission_org_active ON school.admission_application USING btree (org_id, is_deleted, created_at DESC);


--
-- Name: idx_admission_org_father_mobile; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_admission_org_father_mobile ON school.admission_application USING btree (org_id, father_mobile) WHERE (is_deleted = false);


--
-- Name: idx_admission_org_status_class; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_admission_org_status_class ON school.admission_application USING btree (org_id, admission_status, admission_class) WHERE (is_deleted = false);


--
-- Name: idx_admission_student_name_search; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_admission_student_name_search ON school.admission_application USING btree (org_id, lower((student_first_name)::text), lower((student_last_name)::text), lower((father_name)::text)) WHERE (is_deleted = false);


--
-- Name: idx_attendance_details_header; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_attendance_details_header ON school.attendance_details USING btree (attendance_header_id);


--
-- Name: idx_attendance_details_student; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_attendance_details_student ON school.attendance_details USING btree (org_id, student_id);


--
-- Name: idx_attendance_header_academic; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_attendance_header_academic ON school.attendance_header USING btree (org_id, academic_id, attendance_date);


--
-- Name: idx_attendance_header_org_class; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_attendance_header_org_class ON school.attendance_header USING btree (org_id, class_id, section_id, attendance_date);


--
-- Name: idx_attendance_header_teacher; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_attendance_header_teacher ON school.attendance_header USING btree (org_id, teacher_id, attendance_date);


--
-- Name: idx_class_master_org_code; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_master_org_code ON school.class_master USING btree (org_id, class_code);


--
-- Name: idx_class_master_org_created; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_master_org_created ON school.class_master USING btree (org_id, created_at DESC);


--
-- Name: idx_class_master_org_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_master_org_id ON school.class_master USING btree (org_id);


--
-- Name: idx_class_master_org_name; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_master_org_name ON school.class_master USING btree (org_id, class_name);


--
-- Name: idx_class_master_org_status_deleted; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_master_org_status_deleted ON school.class_master USING btree (org_id, status, is_deleted);


--
-- Name: idx_class_section_org_class_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_section_org_class_id ON school.class_section USING btree (org_id, class_id);


--
-- Name: idx_class_section_org_class_name; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_section_org_class_name ON school.class_section USING btree (org_id, class_id, section_name);


--
-- Name: idx_class_section_org_code; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_section_org_code ON school.class_section USING btree (org_id, section_code);


--
-- Name: idx_class_section_org_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_section_org_id ON school.class_section USING btree (org_id);


--
-- Name: idx_class_section_org_status_deleted; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_section_org_status_deleted ON school.class_section USING btree (org_id, status, is_deleted);


--
-- Name: idx_class_subject_org_class; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_class_subject_org_class ON school.class_subject USING btree (org_id, class_id) WHERE (is_deleted = false);


--
-- Name: idx_device_tokens_fcm_token; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_device_tokens_fcm_token ON school.device_tokens USING btree (fcm_token);


--
-- Name: idx_device_tokens_org_status; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_device_tokens_org_status ON school.device_tokens USING btree (org_id, token_status);


--
-- Name: idx_device_tokens_org_user; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_device_tokens_org_user ON school.device_tokens USING btree (org_id, user_id);


--
-- Name: idx_event_content_org_event; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_content_org_event ON school.event_content USING btree (org_id, event_id);


--
-- Name: idx_event_content_org_type; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_content_org_type ON school.event_content USING btree (org_id, content_type);


--
-- Name: idx_event_master_dashboard_latest; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_master_dashboard_latest ON school.event_master USING btree (org_id, publish_status, event_status, event_start_date DESC) WHERE (is_deleted = false);


--
-- Name: idx_event_master_org_event_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_master_org_event_id ON school.event_master USING btree (org_id, event_id);


--
-- Name: idx_event_master_org_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_master_org_id ON school.event_master USING btree (org_id);


--
-- Name: idx_event_master_org_publish; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_master_org_publish ON school.event_master USING btree (org_id, publish_status);


--
-- Name: idx_event_master_org_start_date; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_master_org_start_date ON school.event_master USING btree (org_id, event_start_date);


--
-- Name: idx_event_master_org_status; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_master_org_status ON school.event_master USING btree (org_id, event_status);


--
-- Name: idx_event_master_org_type; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_event_master_org_type ON school.event_master USING btree (org_id, event_type);


--
-- Name: idx_exam_master_org_class; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_exam_master_org_class ON school.exam_master USING btree (org_id, class_id) WHERE (is_deleted = false);


--
-- Name: idx_exam_master_org_year; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_exam_master_org_year ON school.exam_master USING btree (org_id, academic_year_id) WHERE (is_deleted = false);


--
-- Name: idx_exam_subject_config_org_set; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_exam_subject_config_org_set ON school.exam_subject_config USING btree (org_id, academic_set_id) WHERE (is_deleted = false);


--
-- Name: idx_exam_subject_config_org_teacher; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_exam_subject_config_org_teacher ON school.exam_subject_config USING btree (org_id, teacher_id) WHERE (is_deleted = false);


--
-- Name: idx_holiday_date; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_holiday_date ON school.holiday_master USING btree (org_id, holiday_date) WHERE (is_deleted = false);


--
-- Name: idx_holiday_org_academic; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_holiday_org_academic ON school.holiday_master USING btree (org_id, academic_id);


--
-- Name: idx_mobile_user_cred_email; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_mobile_user_cred_email ON school.mobile_user_credentials USING btree (email);


--
-- Name: idx_mobile_user_cred_org_status; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_mobile_user_cred_org_status ON school.mobile_user_credentials USING btree (org_id, status);


--
-- Name: idx_mobile_user_cred_org_user_type; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_mobile_user_cred_org_user_type ON school.mobile_user_credentials USING btree (org_id, user_type);


--
-- Name: idx_mobile_user_cred_phone; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_mobile_user_cred_phone ON school.mobile_user_credentials USING btree (phone_number);


--
-- Name: idx_notification_master_org_created_on; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_notification_master_org_created_on ON school.notification_master USING btree (org_id, created_on DESC);


--
-- Name: idx_notification_master_org_user; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_notification_master_org_user ON school.notification_master USING btree (org_id, user_id);


--
-- Name: idx_notification_master_org_user_unread; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_notification_master_org_user_unread ON school.notification_master USING btree (org_id, user_id, is_read);


--
-- Name: idx_notification_master_type; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_notification_master_type ON school.notification_master USING btree (org_id, notification_type);


--
-- Name: idx_organization_email; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_organization_email ON school.organization USING btree (lower((email)::text));


--
-- Name: idx_organization_is_active; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_organization_is_active ON school.organization USING btree (is_active) WHERE (is_deleted = false);


--
-- Name: idx_organization_org_code; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_organization_org_code ON school.organization USING btree (org_code);


--
-- Name: idx_organization_status; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_organization_status ON school.organization USING btree (status) WHERE (is_deleted = false);


--
-- Name: idx_student_enrollment_set; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_enrollment_set ON school.student_enrollment USING btree (org_id, academic_set_id) WHERE (is_deleted = false);


--
-- Name: idx_student_enrollment_student; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_enrollment_student ON school.student_enrollment USING btree (org_id, student_id) WHERE (is_deleted = false);


--
-- Name: idx_student_exam_marks_exam; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_exam_marks_exam ON school.student_exam_marks USING btree (org_id, exam_id) WHERE (is_deleted = false);


--
-- Name: idx_student_exam_marks_student; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_exam_marks_student ON school.student_exam_marks USING btree (org_id, student_id) WHERE (is_deleted = false);


--
-- Name: idx_student_org; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org ON school.student_master USING btree (org_id);


--
-- Name: idx_student_org_academic_year; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_academic_year ON school.student_master USING btree (org_id, academic_year);


--
-- Name: idx_student_org_admission; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_admission ON school.student_master USING btree (org_id, admission_id);


--
-- Name: idx_student_org_class_section; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_class_section ON school.student_master USING btree (org_id, class_id, section_id);


--
-- Name: idx_student_org_code; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_code ON school.student_master USING btree (org_id, student_code);


--
-- Name: idx_student_org_created_at; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_created_at ON school.student_master USING btree (org_id, created_at DESC);


--
-- Name: idx_student_org_reg_no; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_reg_no ON school.student_master USING btree (org_id, registration_no);


--
-- Name: idx_student_org_roll_no; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_roll_no ON school.student_master USING btree (org_id, academic_year, class_id, section_id, roll_no);


--
-- Name: idx_student_org_status_deleted; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_student_org_status_deleted ON school.student_master USING btree (org_id, student_status, is_deleted);


--
-- Name: idx_subject_teacher_org_set; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_subject_teacher_org_set ON school.subject_teacher_assignment USING btree (org_id, academic_set_id) WHERE (is_deleted = false);


--
-- Name: idx_subject_teacher_org_teacher; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_subject_teacher_org_teacher ON school.subject_teacher_assignment USING btree (org_id, teacher_id) WHERE (is_deleted = false);


--
-- Name: idx_teacher_cognatio_user_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_cognatio_user_id ON school.teacher_details USING btree (org_id, cognatio_user_id) WHERE (is_deleted = false);


--
-- Name: idx_teacher_cognito_user_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_cognito_user_id ON school.teacher_details USING btree (org_id, cognito_user_id) WHERE (is_deleted = false);


--
-- Name: idx_teacher_doc_org_teacher; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_doc_org_teacher ON school.teacher_document USING btree (org_id, teacher_id) WHERE (is_deleted = false);


--
-- Name: idx_teacher_doc_org_type; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_doc_org_type ON school.teacher_document USING btree (org_id, document_type) WHERE (is_deleted = false);


--
-- Name: idx_teacher_employment_org_dept; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_employment_org_dept ON school.teacher_employment USING btree (org_id, department);


--
-- Name: idx_teacher_employment_org_designation; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_employment_org_designation ON school.teacher_employment USING btree (org_id, designation);


--
-- Name: idx_teacher_employment_org_emp_no; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_employment_org_emp_no ON school.teacher_employment USING btree (org_id, employee_number);


--
-- Name: idx_teacher_employment_org_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_employment_org_id ON school.teacher_employment USING btree (org_id);


--
-- Name: idx_teacher_employment_org_type; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_employment_org_type ON school.teacher_employment USING btree (org_id, employment_type);


--
-- Name: idx_teacher_employment_teacher_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_employment_teacher_id ON school.teacher_employment USING btree (teacher_id);


--
-- Name: idx_teacher_leave_org_dates; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_leave_org_dates ON school.teacher_leave USING btree (org_id, from_date, to_date) WHERE (is_deleted = false);


--
-- Name: idx_teacher_leave_org_status; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_leave_org_status ON school.teacher_leave USING btree (org_id, status) WHERE (is_deleted = false);


--
-- Name: idx_teacher_leave_org_teacher; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_leave_org_teacher ON school.teacher_leave USING btree (org_id, teacher_id) WHERE (is_deleted = false);


--
-- Name: idx_teacher_payroll_org_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_payroll_org_id ON school.teacher_payroll USING btree (org_id);


--
-- Name: idx_teacher_payroll_teacher_id; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_payroll_teacher_id ON school.teacher_payroll USING btree (teacher_id);


--
-- Name: idx_teacher_user_type; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_teacher_user_type ON school.teacher_details USING btree (org_id, user_type) WHERE (is_deleted = false);


--
-- Name: idx_timetable_detail_org_teacher_day; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_timetable_detail_org_teacher_day ON school.timetable_detail USING btree (org_id, teacher_id, day_of_week, period_number) WHERE (is_deleted = false);


--
-- Name: idx_timetable_detail_timetable_day; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_timetable_detail_timetable_day ON school.timetable_detail USING btree (timetable_id, day_of_week, period_number) WHERE (is_deleted = false);


--
-- Name: idx_timetable_master_org_set; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_timetable_master_org_set ON school.timetable_master USING btree (org_id, academic_set_id) WHERE (is_deleted = false);


--
-- Name: idx_timetable_master_org_year; Type: INDEX; Schema: school; Owner: -
--

CREATE INDEX idx_timetable_master_org_year ON school.timetable_master USING btree (org_id, academic_year_id) WHERE (is_deleted = false);


--
-- Name: uidx_admission_org_app_no; Type: INDEX; Schema: school; Owner: -
--

CREATE UNIQUE INDEX uidx_admission_org_app_no ON school.admission_application USING btree (org_id, application_no) WHERE (is_deleted = false);


--
-- Name: uq_mobile_user_cred_org_teacher; Type: INDEX; Schema: school; Owner: -
--

CREATE UNIQUE INDEX uq_mobile_user_cred_org_teacher ON school.mobile_user_credentials USING btree (org_id, teacher_id) WHERE (teacher_id IS NOT NULL);


--
-- Name: vw_class_details _RETURN; Type: RULE; Schema: school; Owner: -
--

CREATE OR REPLACE VIEW school.vw_class_details AS
 SELECT c.class_id,
    c.org_id,
    c.class_name,
    c.class_code,
    c.description,
    c.status AS class_status,
    c.is_active AS is_class_active,
    c.created_at AS class_created_at,
    c.updated_at AS class_updated_at,
    count(s.class_section_id) FILTER (WHERE (s.is_deleted = false)) AS total_sections,
    count(s.class_section_id) FILTER (WHERE ((s.is_deleted = false) AND ((s.status)::text = 'Active'::text))) AS active_sections,
    COALESCE(jsonb_agg(jsonb_build_object('class_section_id', s.class_section_id, 'section_name', s.section_name, 'section_code', s.section_code, 'description', s.description, 'status', s.status, 'is_active', s.is_active) ORDER BY s.class_section_id) FILTER (WHERE ((s.class_section_id IS NOT NULL) AND (s.is_deleted = false))), '[]'::jsonb) AS sections
   FROM (school.class_master c
     LEFT JOIN school.class_section s ON (((s.class_id = c.class_id) AND (s.org_id = c.org_id) AND (s.is_deleted = false))))
  WHERE (c.is_deleted = false)
  GROUP BY c.class_id, c.org_id;


--
-- Name: admission_application trg_admission_application_updated_at; Type: TRIGGER; Schema: school; Owner: -
--

CREATE TRIGGER trg_admission_application_updated_at BEFORE UPDATE ON school.admission_application FOR EACH ROW EXECUTE FUNCTION school.fn_auto_update_timestamp();


--
-- Name: admission_application trg_admission_status_audit; Type: TRIGGER; Schema: school; Owner: -
--

CREATE TRIGGER trg_admission_status_audit AFTER UPDATE ON school.admission_application FOR EACH ROW EXECUTE FUNCTION school.fn_admission_status_audit_trigger();


--
-- Name: academic_calendar academic_calendar_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_calendar
    ADD CONSTRAINT academic_calendar_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: academic_exam academic_exam_academic_set_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_exam
    ADD CONSTRAINT academic_exam_academic_set_id_fkey FOREIGN KEY (academic_set_id) REFERENCES school.academic_set(academic_set_id) ON DELETE CASCADE;


--
-- Name: academic_exam academic_exam_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_exam
    ADD CONSTRAINT academic_exam_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: academic_exam academic_exam_teacher_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_exam
    ADD CONSTRAINT academic_exam_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE RESTRICT;


--
-- Name: academic_set academic_set_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_set
    ADD CONSTRAINT academic_set_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: academic_set academic_set_class_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_set
    ADD CONSTRAINT academic_set_class_id_fkey FOREIGN KEY (class_id) REFERENCES school.class_master(class_id) ON DELETE RESTRICT;


--
-- Name: academic_set academic_set_class_teacher_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.academic_set
    ADD CONSTRAINT academic_set_class_teacher_id_fkey FOREIGN KEY (class_teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE SET NULL;


--
-- Name: attendance_details attendance_details_attendance_header_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_details
    ADD CONSTRAINT attendance_details_attendance_header_id_fkey FOREIGN KEY (attendance_header_id) REFERENCES school.attendance_header(id) ON DELETE CASCADE;


--
-- Name: attendance_details attendance_details_org_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_details
    ADD CONSTRAINT attendance_details_org_id_fkey FOREIGN KEY (org_id) REFERENCES school.organization(org_id) ON DELETE RESTRICT;


--
-- Name: attendance_details attendance_details_student_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_details
    ADD CONSTRAINT attendance_details_student_id_fkey FOREIGN KEY (student_id) REFERENCES school.student_master(student_id) ON DELETE RESTRICT;


--
-- Name: attendance_header attendance_header_academic_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_header
    ADD CONSTRAINT attendance_header_academic_id_fkey FOREIGN KEY (academic_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: attendance_header attendance_header_class_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_header
    ADD CONSTRAINT attendance_header_class_id_fkey FOREIGN KEY (class_id) REFERENCES school.class_master(class_id) ON DELETE RESTRICT;


--
-- Name: attendance_header attendance_header_org_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_header
    ADD CONSTRAINT attendance_header_org_id_fkey FOREIGN KEY (org_id) REFERENCES school.organization(org_id) ON DELETE RESTRICT;


--
-- Name: attendance_header attendance_header_teacher_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.attendance_header
    ADD CONSTRAINT attendance_header_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE RESTRICT;


--
-- Name: class_subject class_subject_class_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_subject
    ADD CONSTRAINT class_subject_class_id_fkey FOREIGN KEY (class_id) REFERENCES school.class_master(class_id) ON DELETE RESTRICT;


--
-- Name: exam_master exam_master_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_master
    ADD CONSTRAINT exam_master_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: exam_master exam_master_class_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_master
    ADD CONSTRAINT exam_master_class_id_fkey FOREIGN KEY (class_id) REFERENCES school.class_master(class_id) ON DELETE RESTRICT;


--
-- Name: exam_subject_config exam_subject_config_academic_set_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_subject_config
    ADD CONSTRAINT exam_subject_config_academic_set_id_fkey FOREIGN KEY (academic_set_id) REFERENCES school.academic_set(academic_set_id) ON DELETE CASCADE;


--
-- Name: exam_subject_config exam_subject_config_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_subject_config
    ADD CONSTRAINT exam_subject_config_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: exam_subject_config exam_subject_config_exam_master_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_subject_config
    ADD CONSTRAINT exam_subject_config_exam_master_id_fkey FOREIGN KEY (exam_master_id) REFERENCES school.exam_master(exam_master_id) ON DELETE CASCADE;


--
-- Name: exam_subject_config exam_subject_config_teacher_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.exam_subject_config
    ADD CONSTRAINT exam_subject_config_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE RESTRICT;


--
-- Name: event_content fk_event_content_event; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.event_content
    ADD CONSTRAINT fk_event_content_event FOREIGN KEY (event_id) REFERENCES school.event_master(event_id) ON DELETE CASCADE;


--
-- Name: mobile_user_credentials fk_mobile_user_cred_teacher; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.mobile_user_credentials
    ADD CONSTRAINT fk_mobile_user_cred_teacher FOREIGN KEY (teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE RESTRICT;


--
-- Name: class_section fk_section_class; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.class_section
    ADD CONSTRAINT fk_section_class FOREIGN KEY (class_id) REFERENCES school.class_master(class_id) ON DELETE CASCADE;


--
-- Name: student_master fk_student_admission; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_master
    ADD CONSTRAINT fk_student_admission FOREIGN KEY (admission_id) REFERENCES school.admission_application(id) ON DELETE RESTRICT;


--
-- Name: holiday_master holiday_master_academic_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.holiday_master
    ADD CONSTRAINT holiday_master_academic_id_fkey FOREIGN KEY (academic_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: holiday_master holiday_master_org_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.holiday_master
    ADD CONSTRAINT holiday_master_org_id_fkey FOREIGN KEY (org_id) REFERENCES school.organization(org_id) ON DELETE RESTRICT;


--
-- Name: student_enrollment student_enrollment_academic_set_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_enrollment
    ADD CONSTRAINT student_enrollment_academic_set_id_fkey FOREIGN KEY (academic_set_id) REFERENCES school.academic_set(academic_set_id) ON DELETE RESTRICT;


--
-- Name: student_enrollment student_enrollment_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_enrollment
    ADD CONSTRAINT student_enrollment_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: student_enrollment student_enrollment_promoted_from_set_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_enrollment
    ADD CONSTRAINT student_enrollment_promoted_from_set_id_fkey FOREIGN KEY (promoted_from_set_id) REFERENCES school.academic_set(academic_set_id) ON DELETE SET NULL;


--
-- Name: student_enrollment student_enrollment_student_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_enrollment
    ADD CONSTRAINT student_enrollment_student_id_fkey FOREIGN KEY (student_id) REFERENCES school.student_master(student_id) ON DELETE RESTRICT;


--
-- Name: student_exam_marks student_exam_marks_exam_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_exam_marks
    ADD CONSTRAINT student_exam_marks_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES school.academic_exam(exam_id) ON DELETE CASCADE;


--
-- Name: student_exam_marks student_exam_marks_student_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.student_exam_marks
    ADD CONSTRAINT student_exam_marks_student_id_fkey FOREIGN KEY (student_id) REFERENCES school.student_master(student_id) ON DELETE RESTRICT;


--
-- Name: subject_teacher_assignment subject_teacher_assignment_academic_set_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.subject_teacher_assignment
    ADD CONSTRAINT subject_teacher_assignment_academic_set_id_fkey FOREIGN KEY (academic_set_id) REFERENCES school.academic_set(academic_set_id) ON DELETE CASCADE;


--
-- Name: subject_teacher_assignment subject_teacher_assignment_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.subject_teacher_assignment
    ADD CONSTRAINT subject_teacher_assignment_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: subject_teacher_assignment subject_teacher_assignment_teacher_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.subject_teacher_assignment
    ADD CONSTRAINT subject_teacher_assignment_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE RESTRICT;


--
-- Name: teacher_leave teacher_leave_teacher_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.teacher_leave
    ADD CONSTRAINT teacher_leave_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE CASCADE;


--
-- Name: timetable_detail timetable_detail_teacher_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_detail
    ADD CONSTRAINT timetable_detail_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES school.teacher_details(teacher_id) ON DELETE SET NULL;


--
-- Name: timetable_detail timetable_detail_timetable_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_detail
    ADD CONSTRAINT timetable_detail_timetable_id_fkey FOREIGN KEY (timetable_id) REFERENCES school.timetable_master(timetable_id) ON DELETE CASCADE;


--
-- Name: timetable_master timetable_master_academic_set_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_master
    ADD CONSTRAINT timetable_master_academic_set_id_fkey FOREIGN KEY (academic_set_id) REFERENCES school.academic_set(academic_set_id) ON DELETE CASCADE;


--
-- Name: timetable_master timetable_master_academic_year_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_master
    ADD CONSTRAINT timetable_master_academic_year_id_fkey FOREIGN KEY (academic_year_id) REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT;


--
-- Name: timetable_master timetable_master_class_id_fkey; Type: FK CONSTRAINT; Schema: school; Owner: -
--

ALTER TABLE ONLY school.timetable_master
    ADD CONSTRAINT timetable_master_class_id_fkey FOREIGN KEY (class_id) REFERENCES school.class_master(class_id) ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict ZOVvUUSgYhm7AJ1BkfeOnm4cUkzRBixgWyq43pT061VVpnZGOnUwRhi23odUjvH

