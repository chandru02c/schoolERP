-- =============================================================================
-- File: backend/database/functions/fn_get_fees.sql
-- Description: Multi-tenant query function for Fees Management Module.
-- Schema: school
-- Actions:
--   - GET_FEE_STRUCTURES
--   - GET_STUDENT_FEES
--   - GET_STUDENT_FEE_HISTORY
--   - GET_PARENT_STUDENT_FEES
--   - GET_FEE_REMINDERS
--   - GET_FEE_DASHBOARD_SUMMARY
-- Multi-Tenancy: Strictly isolated by p_org_id.
-- =============================================================================

CREATE OR REPLACE FUNCTION school.fn_get_fees(
    p_action VARCHAR,
    p_org_id BIGINT,
    p_academic_year_id BIGINT DEFAULT NULL,
    p_class_id BIGINT DEFAULT NULL,
    p_student_id BIGINT DEFAULT NULL,
    p_parent_id BIGINT DEFAULT NULL,
    p_params JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $BODY$
DECLARE
    v_action            VARCHAR;
    v_target_year_id    BIGINT;
    v_target_year_name  VARCHAR(50);
    v_year_param        VARCHAR(50);
    v_section           VARCHAR(50);
    v_payment_status    VARCHAR(30);
    v_search            VARCHAR(200);
    v_page              INT;
    v_limit             INT;
    v_offset            INT;
    v_total_records     INT := 0;
    v_total_pages       INT := 1;
    v_data              JSONB := '[]'::jsonb;
    v_summary           JSONB := '{}'::jsonb;
    v_student_obj       JSONB;
BEGIN
    v_action := UPPER(TRIM(COALESCE(p_action, 'GET_STUDENT_FEES')));

    -- 1. Validate Tenant Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization ID (org_id) is mandatory.'
        );
    END IF;

    -- 2. Resolve Target Academic Year
    v_year_param := NULLIF(TRIM(COALESCE(p_params->>'academic_year', p_params->>'year_name', '')), '');
    IF p_academic_year_id IS NOT NULL AND p_academic_year_id > 0 THEN
        SELECT academic_year_id, year_name
        INTO v_target_year_id, v_target_year_name
        FROM school.academic_year
        WHERE org_id = p_org_id AND academic_year_id = p_academic_year_id AND is_deleted = FALSE
        LIMIT 1;
    ELSIF v_year_param IS NOT NULL THEN
        SELECT academic_year_id, year_name
        INTO v_target_year_id, v_target_year_name
        FROM school.academic_year
        WHERE org_id = p_org_id AND LOWER(TRIM(year_name)) = LOWER(v_year_param) AND is_deleted = FALSE
        LIMIT 1;
    END IF;

    IF v_target_year_id IS NULL THEN
        SELECT academic_year_id, year_name
        INTO v_target_year_id, v_target_year_name
        FROM school.academic_year
        WHERE org_id = p_org_id AND is_deleted = FALSE
        ORDER BY (CASE WHEN is_active = TRUE OR UPPER(status) = 'ACTIVE' THEN 0 ELSE 1 END), start_date DESC, academic_year_id DESC
        LIMIT 1;
    END IF;

    -- =========================================================================
    -- 1. GET_FEE_STRUCTURES
    -- =========================================================================
    IF v_action = 'GET_FEE_STRUCTURES' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'fee_structure_id', fs.fee_structure_id,
                'org_id', fs.org_id,
                'academic_year_id', fs.academic_year_id,
                'year_name', ay.year_name,
                'class_id', fs.class_id,
                'class_name', cm.class_name,
                'class_code', cm.class_code,
                'total_fee', fs.total_fee,
                'tuition_fee', fs.tuition_fee,
                'admission_fee', fs.admission_fee,
                'exam_fee', fs.exam_fee,
                'transport_fee', fs.transport_fee,
                'other_fee', fs.other_fee,
                'fee_breakdown', fs.fee_breakdown,
                'due_date', fs.due_date,
                'description', fs.description,
                'status', fs.status,
                'is_active', fs.is_active,
                'created_at', fs.created_at,
                'updated_at', fs.updated_at
            ) ORDER BY cm.class_name ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.fee_structure fs
        JOIN school.class_master cm ON cm.class_id = fs.class_id AND cm.org_id = fs.org_id AND cm.is_deleted = FALSE
        JOIN school.academic_year ay ON ay.academic_year_id = fs.academic_year_id AND ay.org_id = fs.org_id AND ay.is_deleted = FALSE
        WHERE fs.org_id = p_org_id
          AND fs.is_deleted = FALSE
          AND (v_target_year_id IS NULL OR fs.academic_year_id = v_target_year_id)
          AND (p_class_id IS NULL OR fs.class_id = p_class_id);

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'academic_year_id', v_target_year_id,
            'year_name', v_target_year_name,
            'data', v_data
        );

    -- =========================================================================
    -- 2. GET_STUDENT_FEES (Paginated Active Students Fees Listing + Filters)
    -- =========================================================================
    ELSIF v_action = 'GET_STUDENT_FEES' THEN
        v_section := NULLIF(TRIM(COALESCE(p_params->>'section', p_params->>'section_id', '')), '');
        v_payment_status := NULLIF(TRIM(COALESCE(p_params->>'payment_status', p_params->>'status', '')), '');
        v_search := NULLIF(TRIM(COALESCE(p_params->>'search', '')), '');
        v_page := GREATEST(COALESCE(NULLIF(p_params->>'page', '')::INT, 1), 1);
        v_limit := LEAST(GREATEST(COALESCE(NULLIF(p_params->>'limit', '')::INT, 25), 1), 200);
        v_offset := (v_page - 1) * v_limit;

        WITH student_fee_base AS (
            SELECT
                sm.student_id,
                sm.org_id,
                sm.student_code,
                sm.registration_no,
                COALESCE(NULLIF(TRIM(adm.application_no), ''), sm.registration_no, sm.student_code) AS admission_number,
                COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                    sm.student_code
                ) AS student_name,
                adm.father_name,
                adm.father_mobile,
                adm.student_photo,
                COALESCE(se.roll_number, sm.roll_no) AS roll_no,
                v_target_year_id AS academic_year_id,
                COALESCE(ay.year_name, v_target_year_name, sm.academic_year) AS year_name,
                cm.class_id AS resolved_class_id,
                COALESCE(cm.class_name, adm.admission_class, sm.class_id) AS class_name,
                COALESCE(cs.section_name, aset.section, sm.section_id, adm.section, '') AS section_name,
                fs.fee_structure_id,
                COALESCE(fs.total_fee, 0)::NUMERIC(12,2) AS total_fees,
                fs.due_date,
                COALESCE(pay.paid_amount, 0)::NUMERIC(12,2) AS paid_amount,
                GREATEST(COALESCE(fs.total_fee, 0) - COALESCE(pay.paid_amount, 0), 0)::NUMERIC(12,2) AS balance_amount,
                COALESCE(pay.payment_count, 0)::INT AS payment_count,
                pay.last_payment_date,
                CASE
                    WHEN COALESCE(fs.total_fee, 0) <= 0 THEN 'Unassigned'
                    WHEN COALESCE(pay.paid_amount, 0) >= fs.total_fee THEN 'Paid'
                    WHEN COALESCE(pay.paid_amount, 0) > 0 THEN 'Partial'
                    WHEN fs.due_date IS NOT NULL AND fs.due_date < CURRENT_DATE THEN 'Overdue'
                    ELSE 'Pending'
                END AS payment_status,
                sm.created_at
            FROM school.student_master sm
            JOIN school.admission_application adm
              ON adm.id = sm.admission_id
             AND adm.org_id = sm.org_id
            LEFT JOIN school.student_enrollment se
              ON se.student_id = sm.student_id
             AND se.org_id = sm.org_id
             AND se.academic_year_id = v_target_year_id
             AND se.is_deleted = FALSE
            LEFT JOIN school.academic_set aset
              ON aset.academic_set_id = se.academic_set_id
             AND aset.org_id = sm.org_id
             AND aset.is_deleted = FALSE
            LEFT JOIN school.academic_year ay
              ON ay.academic_year_id = v_target_year_id
             AND ay.org_id = sm.org_id
            LEFT JOIN school.class_master cm
              ON cm.org_id = sm.org_id
             AND cm.is_deleted = FALSE
             AND (
                 (aset.class_id IS NOT NULL AND cm.class_id = aset.class_id)
                 OR (aset.class_id IS NULL AND (
                     cm.class_id::TEXT = sm.class_id::TEXT
                     OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT))
                 ))
             )
            LEFT JOIN school.class_section cs
              ON cs.org_id = sm.org_id
             AND cs.class_id = cm.class_id
             AND cs.is_deleted = FALSE
             AND (
                 LOWER(TRIM(cs.section_name)) = LOWER(TRIM(COALESCE(aset.section, sm.section_id)))
                 OR cs.class_section_id::TEXT = sm.section_id::TEXT
             )
            LEFT JOIN school.fee_structure fs
              ON fs.org_id = sm.org_id
             AND fs.academic_year_id = v_target_year_id
             AND fs.class_id = cm.class_id
             AND fs.is_deleted = FALSE
             AND fs.is_active = TRUE
            LEFT JOIN (
                SELECT
                    p.org_id,
                    p.student_id,
                    p.academic_year_id,
                    SUM(p.paid_amount) AS paid_amount,
                    COUNT(*) AS payment_count,
                    MAX(p.payment_date) AS last_payment_date
                FROM school.student_fee_payment p
                WHERE p.org_id = p_org_id
                  AND p.academic_year_id = v_target_year_id
                  AND p.is_deleted = FALSE
                  AND p.payment_status = 'COMPLETED'
                GROUP BY p.org_id, p.student_id, p.academic_year_id
            ) pay
              ON pay.org_id = sm.org_id
             AND pay.student_id = sm.student_id
            WHERE sm.org_id = p_org_id
              AND sm.is_deleted = FALSE
              AND sm.is_active = TRUE
              AND LOWER(TRIM(COALESCE(sm.student_status, 'Active'))) = 'active'
        ),
        filtered_fees AS (
            SELECT *
            FROM student_fee_base f
            WHERE (p_class_id IS NULL OR f.resolved_class_id = p_class_id)
              AND (p_student_id IS NULL OR f.student_id = p_student_id)
              AND (v_section IS NULL OR LOWER(TRIM(f.section_name)) = LOWER(v_section))
              AND (v_payment_status IS NULL OR LOWER(TRIM(f.payment_status)) = LOWER(v_payment_status))
              AND (
                  v_search IS NULL OR
                  f.student_name ILIKE '%' || v_search || '%' OR
                  f.admission_number ILIKE '%' || v_search || '%' OR
                  f.student_code ILIKE '%' || v_search || '%' OR
                  f.registration_no ILIKE '%' || v_search || '%' OR
                  f.class_name ILIKE '%' || v_search || '%'
              )
        )
        SELECT
            COUNT(*)::INT,
            jsonb_build_object(
                'total_students', COUNT(*)::INT,
                'total_expected', COALESCE(SUM(total_fees), 0)::NUMERIC(12,2),
                'total_collected', COALESCE(SUM(paid_amount), 0)::NUMERIC(12,2),
                'total_balance', COALESCE(SUM(balance_amount), 0)::NUMERIC(12,2),
                'paid_count', COUNT(*) FILTER (WHERE payment_status = 'Paid')::INT,
                'partial_count', COUNT(*) FILTER (WHERE payment_status = 'Partial')::INT,
                'pending_count', COUNT(*) FILTER (WHERE payment_status IN ('Pending', 'Overdue'))::INT,
                'overdue_count', COUNT(*) FILTER (WHERE payment_status = 'Overdue')::INT,
                'unassigned_count', COUNT(*) FILTER (WHERE payment_status = 'Unassigned')::INT
            )
        INTO v_total_records, v_summary
        FROM filtered_fees;

        v_total_pages := GREATEST(CEIL(v_total_records::NUMERIC / v_limit::NUMERIC)::INT, 1);

        WITH student_fee_base AS (
            SELECT
                sm.student_id,
                sm.org_id,
                sm.student_code,
                sm.registration_no,
                COALESCE(NULLIF(TRIM(adm.application_no), ''), sm.registration_no, sm.student_code) AS admission_number,
                COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                    sm.student_code
                ) AS student_name,
                adm.father_name,
                adm.father_mobile,
                adm.student_photo,
                COALESCE(se.roll_number, sm.roll_no) AS roll_no,
                v_target_year_id AS academic_year_id,
                COALESCE(ay.year_name, v_target_year_name, sm.academic_year) AS year_name,
                cm.class_id AS resolved_class_id,
                COALESCE(cm.class_name, adm.admission_class, sm.class_id) AS class_name,
                COALESCE(cs.section_name, aset.section, sm.section_id, adm.section, '') AS section_name,
                fs.fee_structure_id,
                COALESCE(fs.total_fee, 0)::NUMERIC(12,2) AS total_fees,
                fs.due_date,
                COALESCE(pay.paid_amount, 0)::NUMERIC(12,2) AS paid_amount,
                GREATEST(COALESCE(fs.total_fee, 0) - COALESCE(pay.paid_amount, 0), 0)::NUMERIC(12,2) AS balance_amount,
                COALESCE(pay.payment_count, 0)::INT AS payment_count,
                pay.last_payment_date,
                CASE
                    WHEN COALESCE(fs.total_fee, 0) <= 0 THEN 'Unassigned'
                    WHEN COALESCE(pay.paid_amount, 0) >= fs.total_fee THEN 'Paid'
                    WHEN COALESCE(pay.paid_amount, 0) > 0 THEN 'Partial'
                    WHEN fs.due_date IS NOT NULL AND fs.due_date < CURRENT_DATE THEN 'Overdue'
                    ELSE 'Pending'
                END AS payment_status,
                sm.created_at
            FROM school.student_master sm
            JOIN school.admission_application adm
              ON adm.id = sm.admission_id
             AND adm.org_id = sm.org_id
            LEFT JOIN school.student_enrollment se
              ON se.student_id = sm.student_id
             AND se.org_id = sm.org_id
             AND se.academic_year_id = v_target_year_id
             AND se.is_deleted = FALSE
            LEFT JOIN school.academic_set aset
              ON aset.academic_set_id = se.academic_set_id
             AND aset.org_id = sm.org_id
             AND aset.is_deleted = FALSE
            LEFT JOIN school.academic_year ay
              ON ay.academic_year_id = v_target_year_id
             AND ay.org_id = sm.org_id
            LEFT JOIN school.class_master cm
              ON cm.org_id = sm.org_id
             AND cm.is_deleted = FALSE
             AND (
                 (aset.class_id IS NOT NULL AND cm.class_id = aset.class_id)
                 OR (aset.class_id IS NULL AND (
                     cm.class_id::TEXT = sm.class_id::TEXT
                     OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT))
                 ))
             )
            LEFT JOIN school.class_section cs
              ON cs.org_id = sm.org_id
             AND cs.class_id = cm.class_id
             AND cs.is_deleted = FALSE
             AND (
                 LOWER(TRIM(cs.section_name)) = LOWER(TRIM(COALESCE(aset.section, sm.section_id)))
                 OR cs.class_section_id::TEXT = sm.section_id::TEXT
             )
            LEFT JOIN school.fee_structure fs
              ON fs.org_id = sm.org_id
             AND fs.academic_year_id = v_target_year_id
             AND fs.class_id = cm.class_id
             AND fs.is_deleted = FALSE
             AND fs.is_active = TRUE
            LEFT JOIN (
                SELECT
                    p.org_id,
                    p.student_id,
                    p.academic_year_id,
                    SUM(p.paid_amount) AS paid_amount,
                    COUNT(*) AS payment_count,
                    MAX(p.payment_date) AS last_payment_date
                FROM school.student_fee_payment p
                WHERE p.org_id = p_org_id
                  AND p.academic_year_id = v_target_year_id
                  AND p.is_deleted = FALSE
                  AND p.payment_status = 'COMPLETED'
                GROUP BY p.org_id, p.student_id, p.academic_year_id
            ) pay
              ON pay.org_id = sm.org_id
             AND pay.student_id = sm.student_id
            WHERE sm.org_id = p_org_id
              AND sm.is_deleted = FALSE
              AND sm.is_active = TRUE
              AND LOWER(TRIM(COALESCE(sm.student_status, 'Active'))) = 'active'
        ),
        paged_fees AS (
            SELECT *
            FROM student_fee_base f
            WHERE (p_class_id IS NULL OR f.resolved_class_id = p_class_id)
              AND (p_student_id IS NULL OR f.student_id = p_student_id)
              AND (v_section IS NULL OR LOWER(TRIM(f.section_name)) = LOWER(v_section))
              AND (v_payment_status IS NULL OR LOWER(TRIM(f.payment_status)) = LOWER(v_payment_status))
              AND (
                  v_search IS NULL OR
                  f.student_name ILIKE '%' || v_search || '%' OR
                  f.admission_number ILIKE '%' || v_search || '%' OR
                  f.student_code ILIKE '%' || v_search || '%' OR
                  f.registration_no ILIKE '%' || v_search || '%' OR
                  f.class_name ILIKE '%' || v_search || '%'
              )
            ORDER BY f.class_name ASC, f.section_name ASC, f.student_name ASC
            LIMIT v_limit OFFSET v_offset
        )
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'student_id', pf.student_id,
                'org_id', pf.org_id,
                'student_code', pf.student_code,
                'registration_no', pf.registration_no,
                'admission_number', pf.admission_number,
                'student_name', pf.student_name,
                'father_name', pf.father_name,
                'father_mobile', pf.father_mobile,
                'student_photo', pf.student_photo,
                'roll_no', pf.roll_no,
                'academic_year_id', pf.academic_year_id,
                'year_name', pf.year_name,
                'class_id', pf.resolved_class_id,
                'class_name', pf.class_name,
                'section', pf.section_name,
                'fee_structure_id', pf.fee_structure_id,
                'total_fees', pf.total_fees,
                'paid_amount', pf.paid_amount,
                'balance_amount', pf.balance_amount,
                'due_date', pf.due_date,
                'payment_count', pf.payment_count,
                'last_payment_date', pf.last_payment_date,
                'payment_status', pf.payment_status
            )
        ), '[]'::jsonb)
        INTO v_data
        FROM paged_fees pf;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'academic_year_id', v_target_year_id,
            'year_name', v_target_year_name,
            'summary', v_summary,
            'data', v_data,
            'pagination', jsonb_build_object(
                'total_records', v_total_records,
                'page', v_page,
                'limit', v_limit,
                'total_pages', v_total_pages
            )
        );

    -- =========================================================================
    -- 3. GET_STUDENT_FEE_HISTORY (Single Student Complete Fee & Audit History)
    -- =========================================================================
    ELSIF v_action = 'GET_STUDENT_FEE_HISTORY' THEN
        IF p_student_id IS NULL OR p_student_id <= 0 THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_STUDENT_ID_REQUIRED',
                'message', 'student_id is required.'
            );
        END IF;

        SELECT jsonb_build_object(
            'student_id', sm.student_id,
            'org_id', sm.org_id,
            'student_code', sm.student_code,
            'registration_no', sm.registration_no,
            'admission_number', COALESCE(NULLIF(TRIM(adm.application_no), ''), sm.registration_no, sm.student_code),
            'student_name', COALESCE(
                NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                sm.student_code
            ),
            'father_name', adm.father_name,
            'father_mobile', adm.father_mobile,
            'student_photo', adm.student_photo,
            'roll_no', COALESCE(se.roll_number, sm.roll_no),
            'academic_year_id', v_target_year_id,
            'year_name', COALESCE(ay.year_name, v_target_year_name, sm.academic_year),
            'class_id', cm.class_id,
            'class_name', COALESCE(cm.class_name, adm.admission_class, sm.class_id),
            'section', COALESCE(cs.section_name, aset.section, sm.section_id, adm.section, ''),
            'fee_structure_id', fs.fee_structure_id,
            'due_date', fs.due_date,
            'total_fees', COALESCE(fs.total_fee, 0)::NUMERIC(12,2),
            'total_paid', COALESCE(pay_sum.paid_amount, 0)::NUMERIC(12,2),
            'paid_amount', COALESCE(pay_sum.paid_amount, 0)::NUMERIC(12,2),
            'balance_fees', GREATEST(COALESCE(fs.total_fee, 0) - COALESCE(pay_sum.paid_amount, 0), 0)::NUMERIC(12,2),
            'balance_amount', GREATEST(COALESCE(fs.total_fee, 0) - COALESCE(pay_sum.paid_amount, 0), 0)::NUMERIC(12,2),
            'payment_status', CASE
                WHEN COALESCE(fs.total_fee, 0) <= 0 THEN 'Unassigned'
                WHEN COALESCE(pay_sum.paid_amount, 0) >= fs.total_fee THEN 'Paid'
                WHEN COALESCE(pay_sum.paid_amount, 0) > 0 THEN 'Partial'
                WHEN fs.due_date IS NOT NULL AND fs.due_date < CURRENT_DATE THEN 'Overdue'
                ELSE 'Pending'
            END,
            'fee_structure', CASE WHEN fs.fee_structure_id IS NOT NULL THEN jsonb_build_object(
                'fee_structure_id', fs.fee_structure_id,
                'total_fee', fs.total_fee,
                'tuition_fee', fs.tuition_fee,
                'admission_fee', fs.admission_fee,
                'exam_fee', fs.exam_fee,
                'transport_fee', fs.transport_fee,
                'other_fee', fs.other_fee,
                'fee_breakdown', fs.fee_breakdown,
                'due_date', fs.due_date,
                'description', fs.description
            ) ELSE NULL END,
            'payments', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'payment_id', p.payment_id,
                        'receipt_no', p.receipt_no,
                        'academic_year_id', p.academic_year_id,
                        'class_id', p.class_id,
                        'class_name', pcm.class_name,
                        'payment_type', p.payment_type,
                        'paid_amount', p.paid_amount,
                        'total_fee_snapshot', p.total_fee_snapshot,
                        'balance_after_payment', p.balance_after_payment,
                        'payment_date', p.payment_date,
                        'payment_mode', p.payment_mode,
                        'transaction_ref', p.transaction_ref,
                        'receipt_s3_key', p.receipt_s3_key,
                        'receipt_url', p.receipt_url,
                        'receipt_file_name', p.receipt_file_name,
                        'remarks', p.remarks,
                        'payment_status', p.payment_status,
                        'created_by', p.created_by,
                        'created_at', p.created_at
                    ) ORDER BY p.payment_date DESC, p.payment_id DESC
                )
                FROM school.student_fee_payment p
                LEFT JOIN school.class_master pcm ON pcm.class_id = p.class_id AND pcm.org_id = p.org_id
                WHERE p.org_id = p_org_id
                  AND p.student_id = sm.student_id
                  AND (v_target_year_id IS NULL OR p.academic_year_id = v_target_year_id)
                  AND p.is_deleted = FALSE
            ), '[]'::jsonb),
            'audit_history', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'audit_id', fa.audit_id,
                        'payment_id', fa.payment_id,
                        'action_type', fa.action_type,
                        'amount', fa.amount,
                        'previous_paid_total', fa.previous_paid_total,
                        'new_paid_total', fa.new_paid_total,
                        'balance_after', fa.balance_after,
                        'remarks', fa.remarks,
                        'metadata', fa.metadata,
                        'performed_by', fa.performed_by,
                        'performed_at', fa.performed_at
                    ) ORDER BY fa.performed_at DESC, fa.audit_id DESC
                )
                FROM school.fee_payment_audit fa
                WHERE fa.org_id = p_org_id
                  AND fa.student_id = sm.student_id
                  AND (v_target_year_id IS NULL OR fa.academic_year_id = v_target_year_id)
            ), '[]'::jsonb)
        )
        INTO v_student_obj
        FROM school.student_master sm
        JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
        LEFT JOIN school.student_enrollment se
          ON se.student_id = sm.student_id AND se.org_id = sm.org_id AND se.academic_year_id = v_target_year_id AND se.is_deleted = FALSE
        LEFT JOIN school.academic_set aset
          ON aset.academic_set_id = se.academic_set_id AND aset.org_id = sm.org_id AND aset.is_deleted = FALSE
        LEFT JOIN school.academic_year ay ON ay.academic_year_id = v_target_year_id AND ay.org_id = sm.org_id
        LEFT JOIN school.class_master cm
          ON cm.org_id = sm.org_id AND cm.is_deleted = FALSE
          AND (
              (aset.class_id IS NOT NULL AND cm.class_id = aset.class_id)
              OR (aset.class_id IS NULL AND (cm.class_id::TEXT = sm.class_id::TEXT OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT))))
          )
        LEFT JOIN school.class_section cs
          ON cs.org_id = sm.org_id AND cs.class_id = cm.class_id AND cs.is_deleted = FALSE
          AND (LOWER(TRIM(cs.section_name)) = LOWER(TRIM(COALESCE(aset.section, sm.section_id))) OR cs.class_section_id::TEXT = sm.section_id::TEXT)
        LEFT JOIN school.fee_structure fs
          ON fs.org_id = sm.org_id AND fs.academic_year_id = v_target_year_id AND fs.class_id = cm.class_id AND fs.is_deleted = FALSE AND fs.is_active = TRUE
        LEFT JOIN (
            SELECT org_id, student_id, academic_year_id, SUM(paid_amount) AS paid_amount
            FROM school.student_fee_payment
            WHERE org_id = p_org_id AND academic_year_id = v_target_year_id AND is_deleted = FALSE AND payment_status = 'COMPLETED'
            GROUP BY org_id, student_id, academic_year_id
        ) pay_sum ON pay_sum.org_id = sm.org_id AND pay_sum.student_id = sm.student_id
        WHERE sm.student_id = p_student_id
          AND sm.org_id = p_org_id
          AND sm.is_deleted = FALSE;

        IF v_student_obj IS NULL THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_STUDENT_NOT_FOUND',
                'message', 'Student not found for this organization.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_student_obj
        );

    -- =========================================================================
    -- 4. GET_PARENT_STUDENT_FEES (All Linked Students for Parent Mobile App)
    -- =========================================================================
    ELSIF v_action = 'GET_PARENT_STUDENT_FEES' THEN
        IF (p_parent_id IS NULL OR p_parent_id <= 0) AND (p_student_id IS NULL OR p_student_id <= 0) THEN
            RETURN jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_PARENT_OR_STUDENT_REQUIRED',
                'message', 'parent_id or student_id is required.'
            );
        END IF;

        WITH linked_students AS (
            SELECT DISTINCT sm.student_id
            FROM school.student_master sm
            JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
            WHERE sm.org_id = p_org_id
              AND sm.is_deleted = FALSE
              AND (
                  (p_student_id IS NOT NULL AND p_student_id > 0 AND sm.student_id = p_student_id)
                  OR (
                      p_parent_id IS NOT NULL AND p_parent_id > 0 AND (
                          EXISTS (
                              SELECT 1 FROM school.mobile_user_credentials muc
                              WHERE muc.id = p_parent_id
                                AND muc.org_id = p_org_id
                                AND muc.user_type = 'PARENT'
                                AND (
                                    muc.mapped_student_ids @> jsonb_build_array(sm.student_id)
                                    OR muc.mapped_student_ids @> jsonb_build_array(sm.student_id::TEXT)
                                    OR muc.mapped_student_ids @> jsonb_build_array(jsonb_build_object('student_id', sm.student_id))
                                    OR muc.mapped_student_ids @> jsonb_build_array(jsonb_build_object('id', sm.student_id))
                                    OR (muc.phone_number IS NOT NULL AND muc.phone_number <> '' AND (
                                        muc.phone_number = adm.father_mobile OR muc.phone_number = adm.mother_mobile OR muc.phone_number = adm.guardian_mobile
                                    ))
                                    OR (muc.email IS NOT NULL AND muc.email <> '' AND (
                                        LOWER(muc.email) = LOWER(adm.father_email) OR LOWER(muc.email) = LOWER(adm.mother_email)
                                    ))
                                )
                          )
                          OR EXISTS (
                              SELECT 1 FROM school.parent_student_mapping psm
                              WHERE psm.org_id = p_org_id
                                AND psm.parent_id = p_parent_id
                                AND psm.student_id = sm.student_id
                                AND (psm.status IS NULL OR UPPER(psm.status) = 'ACTIVE')
                          )
                      )
                  )
              )
        )
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'student_id', sm.student_id,
                'student_code', sm.student_code,
                'registration_no', sm.registration_no,
                'admission_number', COALESCE(NULLIF(TRIM(adm.application_no), ''), sm.registration_no, sm.student_code),
                'student_name', COALESCE(
                    NULLIF(TRIM(CONCAT_WS(' ', adm.student_first_name, NULLIF(adm.student_middle_name, ''), adm.student_last_name)), ''),
                    sm.student_code
                ),
                'student_photo', adm.student_photo,
                'roll_no', COALESCE(se.roll_number, sm.roll_no),
                'academic_year_id', v_target_year_id,
                'year_name', COALESCE(ay.year_name, v_target_year_name, sm.academic_year),
                'class_id', cm.class_id,
                'class_name', COALESCE(cm.class_name, adm.admission_class, sm.class_id),
                'section', COALESCE(cs.section_name, aset.section, sm.section_id, adm.section, ''),
                'due_date', fs.due_date,
                'total_fees', COALESCE(fs.total_fee, 0)::NUMERIC(12,2),
                'paid_amount', COALESCE(pay_sum.paid_amount, 0)::NUMERIC(12,2),
                'balance_amount', GREATEST(COALESCE(fs.total_fee, 0) - COALESCE(pay_sum.paid_amount, 0), 0)::NUMERIC(12,2),
                'payment_status', CASE
                    WHEN COALESCE(fs.total_fee, 0) <= 0 THEN 'Unassigned'
                    WHEN COALESCE(pay_sum.paid_amount, 0) >= fs.total_fee THEN 'Paid'
                    WHEN COALESCE(pay_sum.paid_amount, 0) > 0 THEN 'Partial'
                    WHEN fs.due_date IS NOT NULL AND fs.due_date < CURRENT_DATE THEN 'Overdue'
                    ELSE 'Pending'
                END,
                'fee_structure', CASE WHEN fs.fee_structure_id IS NOT NULL THEN jsonb_build_object(
                    'fee_structure_id', fs.fee_structure_id,
                    'total_fee', fs.total_fee,
                    'tuition_fee', fs.tuition_fee,
                    'admission_fee', fs.admission_fee,
                    'exam_fee', fs.exam_fee,
                    'transport_fee', fs.transport_fee,
                    'other_fee', fs.other_fee,
                    'due_date', fs.due_date,
                    'description', fs.description
                ) ELSE NULL END,
                'payment_history', COALESCE((
                    SELECT jsonb_agg(
                        jsonb_build_object(
                            'payment_id', p.payment_id,
                            'receipt_no', p.receipt_no,
                            'payment_type', p.payment_type,
                            'paid_amount', p.paid_amount,
                            'total_fee_snapshot', p.total_fee_snapshot,
                            'balance_after_payment', p.balance_after_payment,
                            'payment_date', p.payment_date,
                            'payment_mode', p.payment_mode,
                            'transaction_ref', p.transaction_ref,
                            'receipt_s3_key', p.receipt_s3_key,
                            'receipt_url', p.receipt_url,
                            'receipt_file_name', p.receipt_file_name,
                            'remarks', p.remarks,
                            'payment_status', p.payment_status,
                            'created_at', p.created_at
                        ) ORDER BY p.payment_date DESC, p.payment_id DESC
                    )
                    FROM school.student_fee_payment p
                    WHERE p.org_id = p_org_id
                      AND p.student_id = sm.student_id
                      AND (v_target_year_id IS NULL OR p.academic_year_id = v_target_year_id)
                      AND p.is_deleted = FALSE
                ), '[]'::jsonb)
            ) ORDER BY sm.student_id ASC
        ), '[]'::jsonb)
        INTO v_data
        FROM linked_students ls
        JOIN school.student_master sm ON sm.student_id = ls.student_id AND sm.org_id = p_org_id
        JOIN school.admission_application adm ON adm.id = sm.admission_id AND adm.org_id = sm.org_id
        LEFT JOIN school.student_enrollment se
          ON se.student_id = sm.student_id AND se.org_id = sm.org_id AND se.academic_year_id = v_target_year_id AND se.is_deleted = FALSE
        LEFT JOIN school.academic_set aset
          ON aset.academic_set_id = se.academic_set_id AND aset.org_id = sm.org_id AND aset.is_deleted = FALSE
        LEFT JOIN school.academic_year ay ON ay.academic_year_id = v_target_year_id AND ay.org_id = sm.org_id
        LEFT JOIN school.class_master cm
          ON cm.org_id = sm.org_id AND cm.is_deleted = FALSE
          AND (
              (aset.class_id IS NOT NULL AND cm.class_id = aset.class_id)
              OR (aset.class_id IS NULL AND (cm.class_id::TEXT = sm.class_id::TEXT OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT))))
          )
        LEFT JOIN school.class_section cs
          ON cs.org_id = sm.org_id AND cs.class_id = cm.class_id AND cs.is_deleted = FALSE
          AND (LOWER(TRIM(cs.section_name)) = LOWER(TRIM(COALESCE(aset.section, sm.section_id))) OR cs.class_section_id::TEXT = sm.section_id::TEXT)
        LEFT JOIN school.fee_structure fs
          ON fs.org_id = sm.org_id AND fs.academic_year_id = v_target_year_id AND fs.class_id = cm.class_id AND fs.is_deleted = FALSE AND fs.is_active = TRUE
        LEFT JOIN (
            SELECT org_id, student_id, academic_year_id, SUM(paid_amount) AS paid_amount
            FROM school.student_fee_payment
            WHERE org_id = p_org_id AND academic_year_id = v_target_year_id AND is_deleted = FALSE AND payment_status = 'COMPLETED'
            GROUP BY org_id, student_id, academic_year_id
        ) pay_sum ON pay_sum.org_id = sm.org_id AND pay_sum.student_id = sm.student_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'academic_year_id', v_target_year_id,
            'year_name', v_target_year_name,
            'data', v_data
        );

    -- =========================================================================
    -- 5. GET_FEE_REMINDERS
    -- =========================================================================
    ELSIF v_action = 'GET_FEE_REMINDERS' THEN
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'reminder_id', r.reminder_id,
                'org_id', r.org_id,
                'academic_year_id', r.academic_year_id,
                'year_name', ay.year_name,
                'target_type', r.target_type,
                'class_id', r.class_id,
                'class_name', cm.class_name,
                'student_ids', r.student_ids,
                'due_date', r.due_date,
                'reminder_date', r.reminder_date,
                'title', r.title,
                'message', r.message,
                'status', r.status,
                'notified_students_count', r.notified_students_count,
                'notified_parents_count', r.notified_parents_count,
                'last_triggered_at', r.last_triggered_at,
                'created_at', r.created_at
            ) ORDER BY r.created_at DESC, r.reminder_id DESC
        ), '[]'::jsonb)
        INTO v_data
        FROM school.fee_reminder_schedule r
        LEFT JOIN school.academic_year ay ON ay.academic_year_id = r.academic_year_id AND ay.org_id = r.org_id
        LEFT JOIN school.class_master cm ON cm.class_id = r.class_id AND cm.org_id = r.org_id
        WHERE r.org_id = p_org_id
          AND r.is_deleted = FALSE
          AND (v_target_year_id IS NULL OR r.academic_year_id = v_target_year_id);

        RETURN jsonb_build_object(
            'success', TRUE,
            'action', v_action,
            'data', v_data
        );

    ELSE
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ACTION',
            'message', 'Unsupported action: ' || v_action
        );
    END IF;

EXCEPTION
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_DB_FEES_FETCH',
            'message', 'Database error retrieving fees data: ' || SQLERRM
        );
END;
$BODY$;
