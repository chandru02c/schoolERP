-- =============================================================================
-- File: backend/database/functions/fn_generate_fee_receipt_no.sql
-- Description: Generates unique sequential fee receipt numbers per organization.
-- Schema: school
-- Multi-Tenancy: Strictly isolated by p_org_id.
-- =============================================================================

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

    -- Fallback offset using total payment count if alphanumeric receipts exist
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
