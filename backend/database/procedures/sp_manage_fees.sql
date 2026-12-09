-- =============================================================================
-- File: backend/database/procedures/sp_manage_fees.sql
-- Description: Centralized stored procedure for Fees Management Module.
-- Schema: school
-- Actions:
--   - SAVE_FEE_STRUCTURE
--   - DELETE_FEE_STRUCTURE
--   - COLLECT_FEE
--   - SAVE_FEE_REMINDER
--   - UPDATE_FEE_REMINDER_STATUS
-- Multi-Tenancy: Strictly isolated by p_org_id.
-- =============================================================================

CREATE OR REPLACE PROCEDURE school.sp_manage_fees(
    IN p_action VARCHAR,
    IN p_org_id BIGINT,
    IN p_data JSONB,
    IN p_user_id BIGINT,
    OUT p_response JSONB
)
LANGUAGE plpgsql
AS $BODY$
DECLARE
    v_action                VARCHAR;
    v_year_id               BIGINT;
    v_year_name             VARCHAR(50);
    v_class_id              BIGINT;
    v_fee_structure_id      BIGINT;
    v_total_fee             NUMERIC(12,2);
    v_tuition_fee           NUMERIC(12,2);
    v_admission_fee         NUMERIC(12,2);
    v_exam_fee              NUMERIC(12,2);
    v_transport_fee         NUMERIC(12,2);
    v_other_fee             NUMERIC(12,2);
    v_fee_breakdown         JSONB;
    v_due_date              DATE;
    v_reminder_date         DATE;
    v_description           TEXT;
    v_status                VARCHAR(30);

    -- Payment variables
    v_student_id            BIGINT;
    v_payment_type          VARCHAR(40);
    v_paid_amount           NUMERIC(12,2);
    v_payment_date          DATE;
    v_payment_mode          VARCHAR(40);
    v_transaction_ref       VARCHAR(120);
    v_receipt_s3_key        TEXT;
    v_receipt_url           TEXT;
    v_receipt_file_name     VARCHAR(255);
    v_remarks               TEXT;
    v_receipt_no            VARCHAR(60);
    v_payment_id            BIGINT;
    v_previous_paid         NUMERIC(12,2) := 0;
    v_new_paid_total        NUMERIC(12,2) := 0;
    v_balance_after         NUMERIC(12,2) := 0;

    -- Reminder variables
    v_reminder_id           BIGINT;
    v_target_type           VARCHAR(20);
    v_title                 VARCHAR(255);
    v_message               TEXT;
    v_target_student_ids    JSONB := '[]'::jsonb;
BEGIN
    v_action := UPPER(TRIM(COALESCE(p_action, '')));

    -- 1. Validate Tenant Organization ID
    IF p_org_id IS NULL OR p_org_id <= 0 THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INVALID_ORG',
            'message', 'Organization ID (org_id) is mandatory.'
        );
        RETURN;
    END IF;

    -- Helper: Resolve Academic Year ID
    v_year_id := NULLIF(TRIM(COALESCE(p_data->>'academic_year_id', '')), '')::BIGINT;
    IF v_year_id IS NULL THEN
        SELECT academic_year_id, year_name
        INTO v_year_id, v_year_name
        FROM school.academic_year
        WHERE org_id = p_org_id AND is_deleted = FALSE
          AND (
              (p_data->>'academic_year' IS NOT NULL AND LOWER(TRIM(year_name)) = LOWER(TRIM(p_data->>'academic_year')))
              OR (p_data->>'academic_year' IS NULL AND (is_active = TRUE OR UPPER(status) = 'ACTIVE'))
          )
        ORDER BY is_active DESC, start_date DESC
        LIMIT 1;
    ELSE
        SELECT year_name INTO v_year_name
        FROM school.academic_year
        WHERE org_id = p_org_id AND academic_year_id = v_year_id AND is_deleted = FALSE
        LIMIT 1;
    END IF;

    -- =========================================================================
    -- 1. SAVE_FEE_STRUCTURE
    -- =========================================================================
    IF v_action = 'SAVE_FEE_STRUCTURE' THEN
        v_class_id := NULLIF(TRIM(COALESCE(p_data->>'class_id', '')), '')::BIGINT;
        v_tuition_fee := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'tuition_fee', '')), '')::NUMERIC(12,2), 0);
        v_admission_fee := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'admission_fee', '')), '')::NUMERIC(12,2), 0);
        v_exam_fee := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'exam_fee', '')), '')::NUMERIC(12,2), 0);
        v_transport_fee := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'transport_fee', '')), '')::NUMERIC(12,2), 0);
        v_other_fee := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'other_fee', '')), '')::NUMERIC(12,2), 0);
        v_total_fee := NULLIF(TRIM(COALESCE(p_data->>'total_fee', '')), '')::NUMERIC(12,2);
        IF v_total_fee IS NULL OR v_total_fee = 0 THEN
            v_total_fee := v_tuition_fee + v_admission_fee + v_exam_fee + v_transport_fee + v_other_fee;
        END IF;
        v_fee_breakdown := COALESCE(p_data->'fee_breakdown', '[]'::jsonb);
        v_due_date := NULLIF(TRIM(COALESCE(p_data->>'due_date', '')), '')::DATE;
        v_description := NULLIF(TRIM(COALESCE(p_data->>'description', '')), '');
        v_status := UPPER(TRIM(COALESCE(p_data->>'status', 'ACTIVE')));

        IF v_year_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_YEAR_REQUIRED', 'message', 'academic_year_id is required.');
            RETURN;
        END IF;

        IF v_class_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM school.class_master WHERE class_id = v_class_id AND org_id = p_org_id AND is_deleted = FALSE
        ) THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_CLASS_NOT_FOUND', 'message', 'Valid class_id for this organization is required.');
            RETURN;
        END IF;

        IF v_total_fee IS NULL OR v_total_fee < 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_INVALID_FEE', 'message', 'total_fee must be non-negative.');
            RETURN;
        END IF;

        INSERT INTO school.fee_structure (
            org_id, academic_year_id, class_id, total_fee,
            tuition_fee, admission_fee, exam_fee, transport_fee, other_fee,
            fee_breakdown, due_date, description, status, is_active, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_class_id, v_total_fee,
            v_tuition_fee, v_admission_fee, v_exam_fee, v_transport_fee, v_other_fee,
            v_fee_breakdown, v_due_date, v_description, v_status, (v_status = 'ACTIVE'), p_user_id, p_user_id
        )
        ON CONFLICT (org_id, academic_year_id, class_id)
        DO UPDATE SET
            total_fee = EXCLUDED.total_fee,
            tuition_fee = EXCLUDED.tuition_fee,
            admission_fee = EXCLUDED.admission_fee,
            exam_fee = EXCLUDED.exam_fee,
            transport_fee = EXCLUDED.transport_fee,
            other_fee = EXCLUDED.other_fee,
            fee_breakdown = EXCLUDED.fee_breakdown,
            due_date = EXCLUDED.due_date,
            description = EXCLUDED.description,
            status = EXCLUDED.status,
            is_active = EXCLUDED.is_active,
            is_deleted = FALSE,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        RETURNING fee_structure_id INTO v_fee_structure_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Class fee structure saved successfully.',
            'data', jsonb_build_object(
                'fee_structure_id', v_fee_structure_id,
                'org_id', p_org_id,
                'academic_year_id', v_year_id,
                'class_id', v_class_id,
                'total_fee', v_total_fee
            )
        );
        RETURN;

    -- =========================================================================
    -- 2. DELETE_FEE_STRUCTURE
    -- =========================================================================
    ELSIF v_action = 'DELETE_FEE_STRUCTURE' THEN
        v_fee_structure_id := NULLIF(TRIM(COALESCE(p_data->>'fee_structure_id', '')), '')::BIGINT;
        IF v_fee_structure_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_ID_REQUIRED', 'message', 'fee_structure_id is required.');
            RETURN;
        END IF;

        UPDATE school.fee_structure
        SET is_deleted = TRUE, is_active = FALSE, status = 'INACTIVE', updated_at = CURRENT_TIMESTAMP, updated_by = p_user_id
        WHERE fee_structure_id = v_fee_structure_id AND org_id = p_org_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Fee structure removed successfully.',
            'data', jsonb_build_object('fee_structure_id', v_fee_structure_id)
        );
        RETURN;

    -- =========================================================================
    -- 3. COLLECT_FEE (Record Payment + Maintain Complete Audit History)
    -- =========================================================================
    ELSIF v_action = 'COLLECT_FEE' THEN
        v_student_id := NULLIF(TRIM(COALESCE(p_data->>'student_id', '')), '')::BIGINT;
        v_payment_type := UPPER(REPLACE(TRIM(COALESCE(p_data->>'payment_type', 'CUSTOM_AMOUNT')), ' ', '_'));
        IF v_payment_type = 'FULL' THEN v_payment_type := 'FULL_PAYMENT'; END IF;
        IF v_payment_type = 'HALF' THEN v_payment_type := 'HALF_PAYMENT'; END IF;
        IF v_payment_type = 'QUARTERLY' THEN v_payment_type := 'QUARTERLY_PAYMENT'; END IF;
        IF v_payment_type = 'CUSTOM' THEN v_payment_type := 'CUSTOM_AMOUNT'; END IF;

        v_paid_amount := NULLIF(TRIM(COALESCE(p_data->>'paid_amount', '')), '')::NUMERIC(12,2);
        v_payment_date := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'payment_date', '')), '')::DATE, CURRENT_DATE);
        v_payment_mode := UPPER(TRIM(COALESCE(p_data->>'payment_mode', 'CASH')));
        v_transaction_ref := NULLIF(TRIM(COALESCE(p_data->>'transaction_ref', '')), '');
        v_receipt_s3_key := NULLIF(TRIM(COALESCE(p_data->>'receipt_s3_key', '')), '');
        v_receipt_url := NULLIF(TRIM(COALESCE(p_data->>'receipt_url', '')), '');
        v_receipt_file_name := NULLIF(TRIM(COALESCE(p_data->>'receipt_file_name', '')), '');
        v_remarks := NULLIF(TRIM(COALESCE(p_data->>'remarks', p_data->>'payment_remarks', '')), '');

        IF v_student_id IS NULL OR v_student_id <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_STUDENT_REQUIRED', 'message', 'student_id is required.');
            RETURN;
        END IF;

        IF v_year_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_YEAR_REQUIRED', 'message', 'academic_year_id is required.');
            RETURN;
        END IF;

        IF v_payment_type NOT IN ('FULL_PAYMENT', 'HALF_PAYMENT', 'QUARTERLY_PAYMENT', 'CUSTOM_AMOUNT') THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_INVALID_PAYMENT_TYPE', 'message', 'Invalid payment_type.');
            RETURN;
        END IF;

        IF v_paid_amount IS NULL OR v_paid_amount <= 0 THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_INVALID_AMOUNT', 'message', 'paid_amount must be greater than zero.');
            RETURN;
        END IF;

        -- Resolve active student and effective class for the academic year
        SELECT
            cm.class_id,
            fs.fee_structure_id,
            COALESCE(fs.total_fee, 0)::NUMERIC(12,2)
        INTO
            v_class_id,
            v_fee_structure_id,
            v_total_fee
        FROM school.student_master sm
        LEFT JOIN school.student_enrollment se
          ON se.student_id = sm.student_id AND se.org_id = sm.org_id AND se.academic_year_id = v_year_id AND se.is_deleted = FALSE
        LEFT JOIN school.academic_set aset
          ON aset.academic_set_id = se.academic_set_id AND aset.org_id = sm.org_id AND aset.is_deleted = FALSE
        LEFT JOIN school.class_master cm
          ON cm.org_id = sm.org_id AND cm.is_deleted = FALSE
          AND (
              (aset.class_id IS NOT NULL AND cm.class_id = aset.class_id)
              OR (aset.class_id IS NULL AND (cm.class_id::TEXT = sm.class_id::TEXT OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT))))
          )
        LEFT JOIN school.fee_structure fs
          ON fs.org_id = sm.org_id AND fs.academic_year_id = v_year_id AND fs.class_id = cm.class_id AND fs.is_deleted = FALSE AND fs.is_active = TRUE
        WHERE sm.student_id = v_student_id
          AND sm.org_id = p_org_id
          AND sm.is_deleted = FALSE
        LIMIT 1;

        IF v_class_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_CLASS_MAPPING_NOT_FOUND', 'message', 'Student or associated Class could not be resolved for this organization.');
            RETURN;
        END IF;

        -- Compute previous paid total for this student in the academic year
        SELECT COALESCE(SUM(paid_amount), 0)::NUMERIC(12,2)
        INTO v_previous_paid
        FROM school.student_fee_payment
        WHERE org_id = p_org_id
          AND student_id = v_student_id
          AND academic_year_id = v_year_id
          AND is_deleted = FALSE
          AND payment_status = 'COMPLETED';

        v_new_paid_total := v_previous_paid + v_paid_amount;
        v_balance_after := GREATEST(COALESCE(v_total_fee, 0) - v_new_paid_total, 0);

        IF COALESCE(v_total_fee, 0) > 0 AND v_paid_amount > GREATEST(v_total_fee - v_previous_paid, 0) THEN
            p_response := jsonb_build_object(
                'success', FALSE,
                'error_code', 'ERR_EXCEEDS_BALANCE',
                'message', format('Paid amount (%.2f) exceeds remaining balance (%.2f).', v_paid_amount, GREATEST(v_total_fee - v_previous_paid, 0))
            );
            RETURN;
        END IF;

        v_receipt_no := school.fn_generate_fee_receipt_no(p_org_id, v_year_name);

        INSERT INTO school.student_fee_payment (
            org_id, student_id, academic_year_id, class_id, fee_structure_id,
            receipt_no, payment_type, paid_amount, total_fee_snapshot, balance_after_payment,
            payment_date, payment_mode, transaction_ref,
            receipt_s3_key, receipt_url, receipt_file_name,
            remarks, payment_status, created_by, updated_by
        ) VALUES (
            p_org_id, v_student_id, v_year_id, v_class_id, v_fee_structure_id,
            v_receipt_no, v_payment_type, v_paid_amount, COALESCE(v_total_fee, 0), v_balance_after,
            v_payment_date, v_payment_mode, v_transaction_ref,
            v_receipt_s3_key, v_receipt_url, v_receipt_file_name,
            v_remarks, 'COMPLETED', p_user_id, p_user_id
        )
        RETURNING payment_id INTO v_payment_id;

        -- Insert immutable payment audit record
        INSERT INTO school.fee_payment_audit (
            org_id, payment_id, student_id, academic_year_id, class_id,
            action_type, amount, previous_paid_total, new_paid_total, balance_after,
            remarks, metadata, performed_by
        ) VALUES (
            p_org_id, v_payment_id, v_student_id, v_year_id, v_class_id,
            'PAYMENT_CREATED', v_paid_amount, v_previous_paid, v_new_paid_total, v_balance_after,
            COALESCE(v_remarks, 'Fee payment recorded via ' || v_payment_type),
            jsonb_build_object(
                'receipt_no', v_receipt_no,
                'payment_type', v_payment_type,
                'payment_mode', v_payment_mode,
                'transaction_ref', v_transaction_ref,
                'payment_date', v_payment_date,
                'receipt_s3_key', v_receipt_s3_key,
                'receipt_url', v_receipt_url,
                'receipt_file_name', v_receipt_file_name
            ),
            p_user_id
        );

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Fee payment collected successfully.',
            'data', jsonb_build_object(
                'payment_id', v_payment_id,
                'receipt_no', v_receipt_no,
                'student_id', v_student_id,
                'academic_year_id', v_year_id,
                'class_id', v_class_id,
                'payment_type', v_payment_type,
                'paid_amount', v_paid_amount,
                'total_fees', COALESCE(v_total_fee, 0),
                'total_paid', v_new_paid_total,
                'balance_amount', v_balance_after,
                'payment_date', v_payment_date,
                'receipt_url', v_receipt_url
            )
        );
        RETURN;

    -- =========================================================================
    -- 4. SAVE_FEE_REMINDER
    -- =========================================================================
    ELSIF v_action = 'SAVE_FEE_REMINDER' THEN
        v_target_type := UPPER(TRIM(COALESCE(p_data->>'target_type', 'STUDENT')));
        v_class_id := NULLIF(TRIM(COALESCE(p_data->>'class_id', '')), '')::BIGINT;
        v_due_date := NULLIF(TRIM(COALESCE(p_data->>'due_date', '')), '')::DATE;
        v_reminder_date := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'reminder_date', '')), '')::DATE, CURRENT_DATE);
        v_title := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'title', '')), ''), 'Fee Payment Reminder');
        v_message := COALESCE(NULLIF(TRIM(COALESCE(p_data->>'message', '')), ''), 'Please complete pending school fee payment before the due date.');

        IF v_year_id IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_YEAR_REQUIRED', 'message', 'academic_year_id is required.');
            RETURN;
        END IF;

        IF v_due_date IS NULL THEN
            p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_DUE_DATE_REQUIRED', 'message', 'due_date is required.');
            RETURN;
        END IF;

        IF v_target_type = 'STUDENT' AND p_data ? 'student_ids' AND jsonb_array_length(p_data->'student_ids') > 0 THEN
            v_target_student_ids := p_data->'student_ids';
        ELSIF v_target_type = 'CLASS' AND v_class_id IS NOT NULL THEN
            SELECT COALESCE(jsonb_agg(sm.student_id), '[]'::jsonb)
            INTO v_target_student_ids
            FROM school.student_master sm
            LEFT JOIN school.student_enrollment se
              ON se.student_id = sm.student_id AND se.org_id = sm.org_id AND se.academic_year_id = v_year_id AND se.is_deleted = FALSE
            LEFT JOIN school.academic_set aset
              ON aset.academic_set_id = se.academic_set_id AND aset.org_id = sm.org_id AND aset.is_deleted = FALSE
            LEFT JOIN school.class_master cm
              ON cm.org_id = sm.org_id AND cm.is_deleted = FALSE
              AND (
                  (aset.class_id IS NOT NULL AND cm.class_id = aset.class_id)
                  OR (aset.class_id IS NULL AND (cm.class_id::TEXT = sm.class_id::TEXT OR LOWER(TRIM(cm.class_name)) = LOWER(TRIM(sm.class_id::TEXT))))
              )
            WHERE sm.org_id = p_org_id
              AND sm.is_deleted = FALSE
              AND sm.is_active = TRUE
              AND LOWER(TRIM(COALESCE(sm.student_status, 'Active'))) = 'active'
              AND cm.class_id = v_class_id;
        ELSE
            SELECT COALESCE(jsonb_agg(sm.student_id), '[]'::jsonb)
            INTO v_target_student_ids
            FROM school.student_master sm
            WHERE sm.org_id = p_org_id
              AND sm.is_deleted = FALSE
              AND sm.is_active = TRUE
              AND LOWER(TRIM(COALESCE(sm.student_status, 'Active'))) = 'active';
        END IF;

        INSERT INTO school.fee_reminder_schedule (
            org_id, academic_year_id, target_type, class_id, student_ids,
            due_date, reminder_date, title, message, status, created_by, updated_by
        ) VALUES (
            p_org_id, v_year_id, v_target_type, v_class_id, v_target_student_ids,
            v_due_date, v_reminder_date, v_title, v_message, 'SCHEDULED', p_user_id, p_user_id
        )
        RETURNING reminder_id INTO v_reminder_id;

        p_response := jsonb_build_object(
            'success', TRUE,
            'message', 'Fee reminder configured successfully.',
            'data', jsonb_build_object(
                'reminder_id', v_reminder_id,
                'academic_year_id', v_year_id,
                'target_type', v_target_type,
                'class_id', v_class_id,
                'student_ids', v_target_student_ids,
                'due_date', v_due_date,
                'reminder_date', v_reminder_date,
                'title', v_title,
                'message', v_message
            )
        );
        RETURN;

    -- =========================================================================
    -- 5. UPDATE_FEE_REMINDER_STATUS
    -- =========================================================================
    ELSIF v_action = 'UPDATE_FEE_REMINDER_STATUS' THEN
        v_reminder_id := NULLIF(TRIM(COALESCE(p_data->>'reminder_id', '')), '')::BIGINT;
        UPDATE school.fee_reminder_schedule
        SET status = UPPER(COALESCE(p_data->>'status', 'SENT')),
            notified_students_count = COALESCE((p_data->>'notified_students_count')::INT, notified_students_count),
            notified_parents_count = COALESCE((p_data->>'notified_parents_count')::INT, notified_parents_count),
            last_triggered_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP,
            updated_by = p_user_id
        WHERE reminder_id = v_reminder_id AND org_id = p_org_id;

        p_response := jsonb_build_object('success', TRUE, 'message', 'Reminder status updated.');
        RETURN;

    ELSE
        p_response := jsonb_build_object('success', FALSE, 'error_code', 'ERR_INVALID_ACTION', 'message', 'Unsupported action: ' || v_action);
        RETURN;
    END IF;

EXCEPTION
    WHEN OTHERS THEN
        p_response := jsonb_build_object(
            'success', FALSE,
            'error_code', 'ERR_INTERNAL_DB',
            'message', 'Database error processing fees operation: ' || SQLERRM
        );
END;
$BODY$;
