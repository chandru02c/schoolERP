-- =============================================================================
-- File: backend/database/migrations/enhance_org_exam_term_report_card.sql
-- Description: Idempotent migration for:
--   1. Organization enhancement (school_image_url, organization_logo_url, affiliation_name, affiliation_number)
--   2. Term Master table (school.academic_term)
--   3. Exam Creation & Grading enhancements (term_id, enable_grading, grading_scale, is_published)
--   4. Subject Type enhancement (MAIN / CO_SCHOLASTIC)
--   5. Report Card table (school.student_report_card)
-- Multi-Tenancy: Strictly enforced with org_id BIGINT NOT NULL.
-- =============================================================================

-- =============================================================================
-- 1. Organization Table Enhancements
-- =============================================================================
ALTER TABLE school.organization
    ADD COLUMN IF NOT EXISTS school_image_url TEXT,
    ADD COLUMN IF NOT EXISTS organization_logo_url TEXT,
    ADD COLUMN IF NOT EXISTS affiliation_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS affiliation_number VARCHAR(100);

-- Backfill organization_logo_url from existing logo_url where empty
UPDATE school.organization
SET organization_logo_url = logo_url
WHERE (organization_logo_url IS NULL OR organization_logo_url = '')
  AND logo_url IS NOT NULL AND logo_url <> '';

-- =============================================================================
-- 2. Term Master Table: school.academic_term
-- =============================================================================
CREATE TABLE IF NOT EXISTS school.academic_term (
    term_id BIGSERIAL PRIMARY KEY,
    org_id BIGINT NOT NULL,
    academic_year_id BIGINT NOT NULL REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT,
    term_name VARCHAR(100) NOT NULL,
    term_code VARCHAR(50),
    display_order INT DEFAULT 1,
    start_date DATE,
    end_date DATE,
    description TEXT,
    status VARCHAR(30) DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT DEFAULT 0,
    updated_by BIGINT DEFAULT 0,
    is_deleted BOOLEAN DEFAULT FALSE,

    CONSTRAINT uq_academic_term_org_year_name UNIQUE (org_id, academic_year_id, term_name)
);

CREATE INDEX IF NOT EXISTS idx_academic_term_org_year
    ON school.academic_term(org_id, academic_year_id)
    WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_academic_term_org_active
    ON school.academic_term(org_id, is_active, status)
    WHERE is_deleted = FALSE;

-- =============================================================================
-- 3. Subject Type Enhancement (MAIN / CO_SCHOLASTIC)
-- =============================================================================
ALTER TABLE school.class_subject
    ADD COLUMN IF NOT EXISTS subject_type VARCHAR(30) DEFAULT 'MAIN';

ALTER TABLE school.subject_teacher_assignment
    ADD COLUMN IF NOT EXISTS subject_type VARCHAR(30) DEFAULT 'MAIN';

ALTER TABLE school.exam_subject_config
    ADD COLUMN IF NOT EXISTS subject_type VARCHAR(30) DEFAULT 'MAIN';

ALTER TABLE school.academic_exam
    ADD COLUMN IF NOT EXISTS subject_type VARCHAR(30) DEFAULT 'MAIN';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'chk_academic_exam_subject_type'
          AND table_schema = 'school' AND table_name = 'academic_exam'
    ) THEN
        ALTER TABLE school.academic_exam
            ADD CONSTRAINT chk_academic_exam_subject_type
            CHECK (subject_type IN ('MAIN', 'CO_SCHOLASTIC'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'chk_class_subject_type'
          AND table_schema = 'school' AND table_name = 'class_subject'
    ) THEN
        ALTER TABLE school.class_subject
            ADD CONSTRAINT chk_class_subject_type
            CHECK (subject_type IN ('MAIN', 'CO_SCHOLASTIC'));
    END IF;
END $$;

-- =============================================================================
-- 4. Exam Creation, Term Hierarchy, Grading & Publish Enhancements
-- =============================================================================
ALTER TABLE school.exam_master
    ADD COLUMN IF NOT EXISTS term_id BIGINT REFERENCES school.academic_term(term_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS enable_grading BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS grading_scale JSONB DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS published_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS published_by BIGINT;

ALTER TABLE school.exam_subject_config
    ADD COLUMN IF NOT EXISTS term_id BIGINT REFERENCES school.academic_term(term_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS enable_grading BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS grading_scale JSONB DEFAULT NULL;

ALTER TABLE school.academic_exam
    ADD COLUMN IF NOT EXISTS term_id BIGINT REFERENCES school.academic_term(term_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS exam_master_id BIGINT REFERENCES school.exam_master(exam_master_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS enable_grading BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS grading_scale JSONB DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS published_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS published_by BIGINT;

-- Ensure academic_exam.status allows PUBLISHED
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'academic_exam_status_check'
          AND table_schema = 'school' AND table_name = 'academic_exam'
    ) THEN
        ALTER TABLE school.academic_exam DROP CONSTRAINT academic_exam_status_check;
        ALTER TABLE school.academic_exam ADD CONSTRAINT academic_exam_status_check
            CHECK (status IN ('SCHEDULED', 'COMPLETED', 'EVALUATED', 'PUBLISHED', 'CANCELLED'));
    END IF;
END $$;

-- Backfill is_published where status is already PUBLISHED
UPDATE school.academic_exam
SET is_published = TRUE
WHERE status = 'PUBLISHED' AND (is_published IS NULL OR is_published = FALSE);

CREATE INDEX IF NOT EXISTS idx_academic_exam_org_term
    ON school.academic_exam(org_id, term_id)
    WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_academic_exam_org_published
    ON school.academic_exam(org_id, is_published, status)
    WHERE is_deleted = FALSE;

-- =============================================================================
-- 5. Report Card Table: school.student_report_card
-- =============================================================================
CREATE TABLE IF NOT EXISTS school.student_report_card (
    report_card_id BIGSERIAL PRIMARY KEY,
    org_id BIGINT NOT NULL,
    academic_year_id BIGINT NOT NULL REFERENCES school.academic_year(academic_year_id) ON DELETE RESTRICT,
    term_id BIGINT NOT NULL REFERENCES school.academic_term(term_id) ON DELETE RESTRICT,
    academic_set_id BIGINT NOT NULL REFERENCES school.academic_set(academic_set_id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES school.class_master(class_id) ON DELETE RESTRICT,
    section VARCHAR(50) NOT NULL,
    student_id BIGINT NOT NULL REFERENCES school.student_master(student_id) ON DELETE CASCADE,
    total_max_marks NUMERIC(8,2) DEFAULT 0,
    total_obtained_marks NUMERIC(8,2) DEFAULT 0,
    percentage NUMERIC(5,2) DEFAULT 0,
    overall_grade VARCHAR(20),
    class_rank INT,
    total_working_days INT DEFAULT 0,
    present_days NUMERIC(6,1) DEFAULT 0,
    absent_days NUMERIC(6,1) DEFAULT 0,
    attendance_percentage NUMERIC(5,2) DEFAULT 0,
    report_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(30) DEFAULT 'GENERATED' CHECK (status IN ('GENERATED', 'PUBLISHED')),
    is_published BOOLEAN DEFAULT FALSE,
    generated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMP WITH TIME ZONE,
    generated_by BIGINT DEFAULT 0,
    published_by BIGINT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_deleted BOOLEAN DEFAULT FALSE,

    CONSTRAINT uq_student_report_card_org_year_term_stu UNIQUE (org_id, academic_year_id, term_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_student_report_card_org_set_term
    ON school.student_report_card(org_id, academic_set_id, term_id)
    WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS idx_student_report_card_org_student_pub
    ON school.student_report_card(org_id, student_id, is_published)
    WHERE is_deleted = FALSE;
