-- =============================================================================
-- File: backend/database/tables/create_fees_tables.sql
-- Description: DDL script for Fees Management Module under schema 'school'.
-- Tables:
--   1. school.fee_structure         - Class-wise & Academic Year-wise fee structures
--   2. school.student_fee_payment   - Student fee payment transactions & uploaded slips
--   3. school.fee_payment_audit     - Immutable payment audit history
--   4. school.fee_reminder_schedule - Fee due date & reminder notification schedules
-- Multi-Tenancy: Strictly enforced with org_id BIGINT NOT NULL across all tables.
-- =============================================================================

-- =============================================================================
-- TABLE 1: school.fee_structure
-- =============================================================================
CREATE TABLE IF NOT EXISTS school.fee_structure (
    fee_structure_id    BIGSERIAL PRIMARY KEY,
    org_id              BIGINT NOT NULL,
    academic_year_id    BIGINT NOT NULL REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT,
    class_id            BIGINT NOT NULL REFERENCES school.class_master(class_id) ON DELETE RESTRICT,
    total_fee           NUMERIC(12,2) NOT NULL CHECK (total_fee >= 0),
    tuition_fee         NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tuition_fee >= 0),
    admission_fee       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (admission_fee >= 0),
    exam_fee            NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (exam_fee >= 0),
    transport_fee       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (transport_fee >= 0),
    other_fee           NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (other_fee >= 0),
    fee_breakdown       JSONB NOT NULL DEFAULT '[]'::jsonb,
    due_date            DATE,
    description         TEXT,
    status              VARCHAR(30) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          BIGINT DEFAULT 0,
    created_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by          BIGINT DEFAULT 0,
    updated_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_deleted          BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT uq_fee_structure_org_year_class UNIQUE (org_id, academic_year_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_fee_structure_org_year_class
    ON school.fee_structure (org_id, academic_year_id, class_id)
    WHERE is_deleted = FALSE;

-- =============================================================================
-- TABLE 2: school.student_fee_payment
-- =============================================================================
CREATE TABLE IF NOT EXISTS school.student_fee_payment (
    payment_id              BIGSERIAL PRIMARY KEY,
    org_id                  BIGINT NOT NULL,
    student_id              BIGINT NOT NULL REFERENCES school.student_master(student_id) ON DELETE RESTRICT,
    academic_year_id        BIGINT NOT NULL REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT,
    class_id                BIGINT NOT NULL REFERENCES school.class_master(class_id) ON DELETE RESTRICT,
    fee_structure_id        BIGINT REFERENCES school.fee_structure(fee_structure_id) ON DELETE SET NULL,
    receipt_no              VARCHAR(60) NOT NULL,
    payment_type            VARCHAR(40) NOT NULL CHECK (payment_type IN ('FULL_PAYMENT', 'HALF_PAYMENT', 'QUARTERLY_PAYMENT', 'CUSTOM_AMOUNT')),
    paid_amount             NUMERIC(12,2) NOT NULL CHECK (paid_amount > 0),
    total_fee_snapshot      NUMERIC(12,2) NOT NULL DEFAULT 0,
    balance_after_payment   NUMERIC(12,2) NOT NULL DEFAULT 0,
    payment_date            DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_mode            VARCHAR(40) NOT NULL DEFAULT 'CASH',
    transaction_ref         VARCHAR(120),
    receipt_s3_key          TEXT,
    receipt_url             TEXT,
    receipt_file_name       VARCHAR(255),
    fee_item_id             BIGINT,
    particulars             VARCHAR(255),
    remarks                 TEXT,
    payment_status          VARCHAR(30) NOT NULL DEFAULT 'COMPLETED' CHECK (payment_status IN ('COMPLETED', 'PENDING', 'CANCELLED', 'REFUNDED')),
    created_by              BIGINT DEFAULT 0,
    created_at              TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by              BIGINT DEFAULT 0,
    updated_at              TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_deleted              BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT uq_student_fee_receipt_org UNIQUE (org_id, receipt_no)
);

CREATE INDEX IF NOT EXISTS idx_student_fee_payment_org_student_year
    ON school.student_fee_payment (org_id, student_id, academic_year_id)
    WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_student_fee_payment_org_class_year
    ON school.student_fee_payment (org_id, class_id, academic_year_id)
    WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_student_fee_payment_date
    ON school.student_fee_payment (org_id, payment_date DESC)
    WHERE is_deleted = FALSE;

-- =============================================================================
-- TABLE 3: school.fee_payment_audit
-- =============================================================================
CREATE TABLE IF NOT EXISTS school.fee_payment_audit (
    audit_id            BIGSERIAL PRIMARY KEY,
    org_id              BIGINT NOT NULL,
    payment_id          BIGINT REFERENCES school.student_fee_payment(payment_id) ON DELETE SET NULL,
    student_id          BIGINT NOT NULL,
    academic_year_id    BIGINT NOT NULL,
    class_id            BIGINT NOT NULL,
    action_type         VARCHAR(40) NOT NULL,
    amount              NUMERIC(12,2) NOT NULL DEFAULT 0,
    previous_paid_total NUMERIC(12,2) NOT NULL DEFAULT 0,
    new_paid_total      NUMERIC(12,2) NOT NULL DEFAULT 0,
    balance_after       NUMERIC(12,2) NOT NULL DEFAULT 0,
    remarks             TEXT,
    metadata            JSONB NOT NULL DEFAULT '{}'::jsonb,
    performed_by        BIGINT DEFAULT 0,
    performed_at        TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_fee_payment_audit_org_student
    ON school.fee_payment_audit (org_id, student_id, performed_at DESC);

CREATE INDEX IF NOT EXISTS idx_fee_payment_audit_payment
    ON school.fee_payment_audit (org_id, payment_id);

-- =============================================================================
-- TABLE 4: school.fee_reminder_schedule
-- =============================================================================
CREATE TABLE IF NOT EXISTS school.fee_reminder_schedule (
    reminder_id             BIGSERIAL PRIMARY KEY,
    org_id                  BIGINT NOT NULL,
    academic_year_id        BIGINT NOT NULL REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT,
    target_type             VARCHAR(20) NOT NULL CHECK (target_type IN ('CLASS', 'STUDENT', 'ALL')),
    class_id                BIGINT,
    student_ids             JSONB NOT NULL DEFAULT '[]'::jsonb,
    due_date                DATE NOT NULL,
    reminder_date           DATE NOT NULL,
    title                   VARCHAR(255) NOT NULL,
    message                 TEXT NOT NULL,
    status                  VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'SENT', 'PARTIAL', 'FAILED')),
    notified_students_count INT NOT NULL DEFAULT 0,
    notified_parents_count  INT NOT NULL DEFAULT 0,
    last_triggered_at       TIMESTAMP WITH TIME ZONE,
    created_by              BIGINT DEFAULT 0,
    created_at              TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by              BIGINT DEFAULT 0,
    updated_at              TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_deleted              BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_fee_reminder_schedule_org_year
    ON school.fee_reminder_schedule (org_id, academic_year_id, reminder_date DESC)
    WHERE is_deleted = FALSE;

COMMENT ON TABLE school.fee_structure IS 'Class-wise and Academic Year-wise fee structures per tenant.';
COMMENT ON TABLE school.student_fee_payment IS 'Student fee payments with payment type, receipt slip, and snapshot balances.';
COMMENT ON TABLE school.fee_payment_audit IS 'Immutable audit trail for every fee payment transaction.';
COMMENT ON TABLE school.fee_reminder_schedule IS 'Configured fee due-date and reminder notification schedules and dispatch history.';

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
