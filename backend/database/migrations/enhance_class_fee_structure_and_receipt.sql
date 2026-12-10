-- =============================================================================
-- Migration: enhance_class_fee_structure_and_receipt.sql
-- Purpose:
--   1. Ensure school.fn_generate_fee_receipt_no exists and is tenant-isolated.
--   2. Add school.class_fee_item supporting Fee Name, Fee Category, Amount,
--      Academic Year, Due Date, and Optional Notes per class & org_id.
--   3. Add school.student_fee_assignment for explicit fee assignment per student.
--   4. Add particulars and fee_item_id columns to school.student_fee_payment
--      for itemized Fee Receipt PDF generation.
-- =============================================================================

CREATE TABLE IF NOT EXISTS school.class_fee_item (
    fee_item_id         BIGSERIAL PRIMARY KEY,
    org_id              BIGINT NOT NULL,
    fee_structure_id    BIGINT REFERENCES school.fee_structure(fee_structure_id) ON DELETE CASCADE,
    academic_year_id    BIGINT NOT NULL REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT,
    class_id            BIGINT NOT NULL REFERENCES school.class_master(class_id) ON DELETE RESTRICT,
    fee_name            VARCHAR(150) NOT NULL,
    fee_category        VARCHAR(80) NOT NULL DEFAULT 'TUITION',
    amount              NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    due_date            DATE,
    notes               TEXT,
    status              VARCHAR(30) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          BIGINT DEFAULT 0,
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by          BIGINT DEFAULT 0,
    updated_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_deleted          BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_class_fee_item_org_year_class
    ON school.class_fee_item (org_id, academic_year_id, class_id)
    WHERE is_deleted = FALSE;

CREATE TABLE IF NOT EXISTS school.student_fee_assignment (
    assignment_id       BIGSERIAL PRIMARY KEY,
    org_id              BIGINT NOT NULL,
    student_id          BIGINT NOT NULL REFERENCES school.student_master(student_id) ON DELETE CASCADE,
    academic_year_id    BIGINT NOT NULL REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT,
    class_id            BIGINT NOT NULL REFERENCES school.class_master(class_id) ON DELETE RESTRICT,
    fee_structure_id    BIGINT REFERENCES school.fee_structure(fee_structure_id) ON DELETE SET NULL,
    assigned_amount     NUMERIC(12,2),
    discount_amount     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    notes               TEXT,
    status              VARCHAR(30) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_by          BIGINT DEFAULT 0,
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by          BIGINT DEFAULT 0,
    updated_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_deleted          BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_student_fee_assignment_org_year_stu UNIQUE (org_id, academic_year_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_student_fee_assignment_org_year_class
    ON school.student_fee_assignment (org_id, academic_year_id, class_id)
    WHERE is_deleted = FALSE;

ALTER TABLE school.student_fee_payment
    ADD COLUMN IF NOT EXISTS fee_item_id BIGINT REFERENCES school.class_fee_item(fee_item_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS particulars VARCHAR(255);

CREATE OR REPLACE FUNCTION school.fn_generate_fee_receipt_no(
    p_org_id BIGINT,
    p_year_name VARCHAR DEFAULT NULL
)
RETURNS VARCHAR
LANGUAGE plpgsql
AS $BODY$
DECLARE
    v_next_seq BIGINT;
    v_candidate VARCHAR(60);
BEGIN
    SELECT COALESCE(
        MAX(
            CASE
                WHEN receipt_no ~ '^[0-9]+$' THEN receipt_no::BIGINT
                ELSE NULL
            END
        ),
        10000
    ) + 1
    INTO v_next_seq
    FROM school.student_fee_payment
    WHERE org_id = p_org_id;

    IF v_next_seq IS NULL OR v_next_seq <= 10000 THEN
        SELECT 10000 + COUNT(*) + 1
        INTO v_next_seq
        FROM school.student_fee_payment
        WHERE org_id = p_org_id;
    END IF;

    v_candidate := v_next_seq::VARCHAR;

    WHILE EXISTS (
        SELECT 1 FROM school.student_fee_payment
        WHERE org_id = p_org_id AND receipt_no = v_candidate
    ) LOOP
        v_next_seq := v_next_seq + 1;
        v_candidate := v_next_seq::VARCHAR;
    END LOOP;

    RETURN v_candidate;
END;
$BODY$;
