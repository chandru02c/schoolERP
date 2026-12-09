-- =============================================================================
-- File: backend/database/migrations/alter_admission_add_class_id.sql
-- Description: Adds class_id and section_id columns to school.admission_application
--              to link admissions directly with school.class_master and school.class_section
--              while preserving backward compatibility with admission_class / section text.
-- =============================================================================

ALTER TABLE school.admission_application
    ADD COLUMN IF NOT EXISTS class_id BIGINT;

ALTER TABLE school.admission_application
    ADD COLUMN IF NOT EXISTS section_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_admission_org_class_id
    ON school.admission_application(org_id, class_id)
    WHERE is_deleted = FALSE;
