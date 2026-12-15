/**
 * File: backend/common/orgValidator.mjs
 * Description: Centralized validation middleware for Multi-Tenant School ERP Lambdas.
 * 
 * Rules:
 * - org_id is mandatory in every API request.
 * - Verify org_id exists and is active in school.organization.
 * - Return authorization error if org_id is invalid (HTTP 401).
 * - Ensure all fetched records belong to the provided org_id.
 * - Do not return cross-organization data.
 * - Standardized Error Response:
 *   {
 *     "status": false,
 *     "message": "Invalid Organization"
 *   }
 */

export const CORS_HEADERS = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, org_id, Org_Id, ORG_ID, x-org-id, x-user-id, X-User-Id, x-user-type, X-User-Type, parent_id, Parent_Id, academic_year_id, Academic_Year_Id, user_type, Accept, Origin, X-Requested-With'
};

export function createStandardErrorResponse(statusCode, message) {
    return {
        statusCode,
        headers: CORS_HEADERS,
        body: JSON.stringify({
            status: false,
            success: false,
            message,
            timestamp: new Date().toISOString()
        })
    };
}

export function extractOrgId(event, body = {}) {
    const headers = event.headers || {};
    const queryParams = event.queryStringParameters || {};

    const rawOrgId =
        headers['org_id'] ||
        headers['Org_Id'] ||
        headers['ORG_ID'] ||
        headers['x-org-id'] ||
        headers['x-tenant-id'] ||
        queryParams.org_id ||
        queryParams.orgId ||
        body.org_id ||
        body.orgId ||
        event.requestContext?.authorizer?.claims?.['custom:org_id'] ||
        0;

    const num = Number(rawOrgId);
    return !isNaN(num) && num > 0 ? num : 0;
}

export async function validateOrg(dbExecute, orgId) {
    if (!orgId || orgId <= 0) {
        console.warn(`[OrgValidation] Missing or invalid org_id: ${orgId}`);
        return {
            valid: false,
            response: createStandardErrorResponse(401, 'Invalid Organization')
        };
    }

    try {
        const rows = await dbExecute(
            `SELECT org_id, organization_name, status, is_active, is_deleted
             FROM school.organization
             WHERE org_id = $1 AND is_deleted = FALSE LIMIT 1;`,
            [orgId]
        );

        if (!rows || rows.length === 0) {
            console.warn(`[OrgValidation] Organization ${orgId} not found or deleted.`);
            return {
                valid: false,
                response: createStandardErrorResponse(401, 'Invalid Organization')
            };
        }

        const org = rows[0];
        if (org.is_active === false || String(org.status || '').toUpperCase() !== 'ACTIVE') {
            console.warn(`[OrgValidation] Organization ${orgId} is not active (status: ${org.status}, is_active: ${org.is_active}).`);
            return {
                valid: false,
                response: createStandardErrorResponse(401, 'Invalid Organization')
            };
        }

        return { valid: true, org };
    } catch (err) {
        console.error(`[OrgValidation] Error checking organization ${orgId}:`, err);
        return {
            valid: false,
            response: createStandardErrorResponse(401, 'Invalid Organization')
        };
    }
}

export async function getActiveAcademicYear(dbExecute, orgId) {
    const rows = await dbExecute(
        `SELECT academic_year_id, org_id, year_name, start_date, end_date, status, is_active
         FROM school.academic_year
         WHERE org_id = $1 AND is_deleted = FALSE AND (status = 'ACTIVE' OR is_active = TRUE)
         ORDER BY is_active DESC, academic_year_id DESC
         LIMIT 1;`,
        [orgId]
    );

    if (!rows || rows.length === 0) {
        return null;
    }
    return rows[0];
}

export async function validateTeacherClassAssignment(dbExecute, orgId, academicYearId, teacherId, classId) {
    const rawClassStr = String(classId || '').trim();
    const digitMatch = rawClassStr.match(/\d+/);
    const cleanNumeric = digitMatch ? digitMatch[0] : rawClassStr;

    const query = `
        SELECT s.academic_set_id, s.class_id, s.section, (s.class_teacher_id = $3) AS is_class_teacher
        FROM school.academic_set s
        WHERE s.org_id = $1
          AND s.academic_year_id = $2
          AND (
              s.class_id::TEXT = $4
              OR s.academic_set_id::TEXT = $4
              OR s.class_id::TEXT = $5
              OR s.academic_set_id::TEXT = $5
          )
          AND s.is_deleted = FALSE
          AND (s.status IS NULL OR UPPER(s.status) = 'ACTIVE')
          AND (
              s.class_teacher_id = $3
              OR EXISTS (
                  SELECT 1 FROM school.subject_teacher_assignment sta
                  WHERE sta.academic_set_id = s.academic_set_id
                    AND sta.teacher_id = $3
                    AND sta.org_id = $1
                    AND sta.is_deleted = FALSE
                    AND (sta.status IS NULL OR UPPER(sta.status) = 'ACTIVE')
              )
          )
        LIMIT 1;
    `;
    const rows = await dbExecute(query, [orgId, academicYearId, teacherId, rawClassStr, cleanNumeric]);
    return rows && rows.length > 0 ? rows[0] : null;
}

/**
 * Extracts parent authentication context if request originates from a Parent user.
 */
export function extractParentContext(event, body = {}) {
    const headers = event.headers || {};
    const queryParams = event.queryStringParameters || {};

    const rawUserType = String(
        headers['x-user-type'] ||
        headers['X-User-Type'] ||
        headers['user_type'] ||
        headers['user-type'] ||
        queryParams.user_type ||
        queryParams.userType ||
        queryParams.role ||
        body.user_type ||
        ''
    ).trim().toUpperCase();

    const explicitParentId = Number(
        headers['parent_id'] ||
        headers['Parent_Id'] ||
        queryParams.parent_id ||
        queryParams.parentId ||
        body.parent_id ||
        0
    );

    const rawUserId = Number(
        explicitParentId ||
        headers['x-user-id'] ||
        headers['X-User-Id'] ||
        queryParams.user_id ||
        queryParams.userId ||
        body.user_id ||
        event.requestContext?.authorizer?.claims?.['custom:user_id'] ||
        0
    );

    const isParent = rawUserType === 'PARENT' || (!rawUserType && explicitParentId > 0);
    return {
        isParent,
        parentId: !Number.isNaN(rawUserId) && rawUserId > 0 ? rawUserId : 0
    };
}

/**
 * Validates that the requested student_id is assigned to the authenticated parent within org_id.
 */
export async function validateParentStudentAccess(dbExecute, orgId, parentId, studentId) {
    const cleanOrg = Number(orgId);
    const cleanParent = Number(parentId);
    const cleanStudent = Number(studentId);

    if (!cleanOrg || cleanOrg <= 0 || !cleanParent || cleanParent <= 0 || !cleanStudent || cleanStudent <= 0) {
        return false;
    }

    const query = `
        SELECT 1
        FROM school.student_master sm
        LEFT JOIN school.admission_application adm
          ON adm.id = sm.admission_id
         AND adm.org_id = sm.org_id
         AND COALESCE(adm.is_deleted, FALSE) = FALSE
        WHERE sm.org_id = $1::BIGINT
          AND sm.student_id = $3::BIGINT
          AND sm.is_deleted = FALSE
          AND EXISTS (
              SELECT 1
              FROM school.mobile_user_credentials muc
              WHERE muc.org_id = $1::BIGINT
                AND muc.id = $2::BIGINT
                AND UPPER(muc.user_type) = 'PARENT'
                AND UPPER(muc.status) = 'ACTIVE'
                AND (
                    (
                        muc.mapped_student_ids IS NOT NULL
                        AND jsonb_typeof(muc.mapped_student_ids) = 'array'
                        AND EXISTS (
                            SELECT 1
                            FROM jsonb_array_elements(muc.mapped_student_ids) AS elem
                            WHERE COALESCE(
                                NULLIF(elem->>'student_id', ''),
                                NULLIF(elem->>'id', ''),
                                NULLIF(TRIM(BOTH '"' FROM elem::TEXT), '')
                            ) = $3::TEXT
                        )
                    )
                    OR (
                        adm.id IS NOT NULL AND (
                            (
                                LENGTH(REGEXP_REPLACE(COALESCE(muc.phone_number, ''), '[^0-9]', '', 'g')) >= 7
                                AND (
                                    (LENGTH(REGEXP_REPLACE(COALESCE(adm.father_mobile, ''), '[^0-9]', '', 'g')) >= 7 AND (
                                        REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g') = REGEXP_REPLACE(adm.father_mobile, '[^0-9]', '', 'g')
                                        OR (LENGTH(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g')) >= 10 AND LENGTH(REGEXP_REPLACE(adm.father_mobile, '[^0-9]', '', 'g')) >= 10 AND RIGHT(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g'), 10) = RIGHT(REGEXP_REPLACE(adm.father_mobile, '[^0-9]', '', 'g'), 10))
                                    ))
                                    OR (LENGTH(REGEXP_REPLACE(COALESCE(adm.mother_mobile, ''), '[^0-9]', '', 'g')) >= 7 AND (
                                        REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g') = REGEXP_REPLACE(adm.mother_mobile, '[^0-9]', '', 'g')
                                        OR (LENGTH(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g')) >= 10 AND LENGTH(REGEXP_REPLACE(adm.mother_mobile, '[^0-9]', '', 'g')) >= 10 AND RIGHT(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g'), 10) = RIGHT(REGEXP_REPLACE(adm.mother_mobile, '[^0-9]', '', 'g'), 10))
                                    ))
                                    OR (LENGTH(REGEXP_REPLACE(COALESCE(adm.guardian_mobile, ''), '[^0-9]', '', 'g')) >= 7 AND (
                                        REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g') = REGEXP_REPLACE(adm.guardian_mobile, '[^0-9]', '', 'g')
                                        OR (LENGTH(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g')) >= 10 AND LENGTH(REGEXP_REPLACE(adm.guardian_mobile, '[^0-9]', '', 'g')) >= 10 AND RIGHT(REGEXP_REPLACE(muc.phone_number, '[^0-9]', '', 'g'), 10) = RIGHT(REGEXP_REPLACE(adm.guardian_mobile, '[^0-9]', '', 'g'), 10))
                                    ))
                                )
                            )
                            OR (
                                NULLIF(TRIM(COALESCE(muc.email, '')), '') IS NOT NULL
                                AND (
                                    (NULLIF(TRIM(COALESCE(adm.father_email, '')), '') IS NOT NULL AND LOWER(TRIM(muc.email)) = LOWER(TRIM(adm.father_email)))
                                    OR (NULLIF(TRIM(COALESCE(adm.mother_email, '')), '') IS NOT NULL AND LOWER(TRIM(muc.email)) = LOWER(TRIM(adm.mother_email)))
                                )
                            )
                        )
                    )
                )
          )
        LIMIT 1;
    `;

    try {
        const rows = await dbExecute(query, [cleanOrg, cleanParent, cleanStudent]);
        return Array.isArray(rows) && rows.length > 0;
    } catch (err) {
        console.error('[validateParentStudentAccess] Error:', err.message);
        return false;
    }
}
