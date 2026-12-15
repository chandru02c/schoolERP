/**
 * File: backend/lambda/school_manage_fees/index.mjs
 * Lambda: school_manage_fees
 * Runtime: Node.js 22.x — ES Modules
 *
 * Description:
 *   Unified multi-tenant AWS Lambda Handler for Fees Management Module:
 *   - GET  /fees, /fees/structures, /fees/students, /fees/students/{studentId}, /fees/parent, /fees/reminders
 *   - POST /fees, /fees/structure, /fees/collect, /fees/reminders, /fees/reminders/send
 *   - PUT  /fees, /fees/structure
 *   - DELETE /fees, /fees/structure/{id}
 */

import { dbQuery, dbExecute, dbQueryRaw } from './db.mjs';
import {
    validateOrg,
    extractOrgId,
    extractParentContext,
    validateParentStudentAccess,
    CORS_HEADERS
} from './orgValidator.mjs';
import { notifyFeeReminder, notifyFeePaymentCollected } from './notificationService.mjs';

function respond(statusCode, success, message, data = null, extra = {}, error = null) {
    return {
        statusCode,
        headers: CORS_HEADERS,
        body: JSON.stringify({
            success,
            message,
            timestamp: new Date().toISOString(),
            ...(data !== null && { data }),
            ...extra,
            ...(error !== null && { error })
        })
    };
}

const GET_FEES_SQL = `
    SELECT school.fn_get_fees(
        $1::VARCHAR,
        $2::BIGINT,
        $3::BIGINT,
        $4::BIGINT,
        $5::BIGINT,
        $6::BIGINT,
        $7::JSONB
    ) AS result;
`;

const MANAGE_FEES_SQL = `
    CALL school.sp_manage_fees(
        $1::VARCHAR,
        $2::BIGINT,
        $3::JSONB,
        $4::BIGINT,
        NULL
    );
`;

export const handler = async (event) => {
    const method = (
        event.httpMethod ||
        event.requestContext?.http?.method ||
        'GET'
    ).toUpperCase();

    if (method === 'OPTIONS') {
        return respond(200, true, 'CORS preflight approved.');
    }

    let body = {};
    if (event.body) {
        try {
            body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
        } catch {
            return respond(400, false, 'Invalid JSON in request body.');
        }
    }

    const headers = event.headers || {};
    const queryParams = event.queryStringParameters || {};
    const pathParams = event.pathParameters || {};
    const rawPath = (event.path || event.requestContext?.http?.path || event.rawPath || '').toLowerCase();

    const orgId = extractOrgId(event, body);
    const orgValidation = await validateOrg(dbQueryRaw, orgId);
    if (!orgValidation.valid) {
        return orgValidation.response;
    }

    body.org_id = orgId;

    const rawUserId =
        headers['x-user-id'] ||
        headers['X-User-Id'] ||
        body.user_id ||
        queryParams.user_id ||
        event.requestContext?.authorizer?.claims?.['custom:user_id'] ||
        0;
    const userId = Number(rawUserId) > 0 ? Number(rawUserId) : 0;

    try {
        // =====================================================================
        // GET REQUESTS
        // =====================================================================
        if (method === 'GET') {
            let action = (queryParams.action || '').toUpperCase();
            if (!action) {
                if (rawPath.includes('/fees/structures')) {
                    action = 'GET_FEE_STRUCTURES';
                } else if (rawPath.includes('/fees/parent')) {
                    action = 'GET_PARENT_STUDENT_FEES';
                } else if (rawPath.includes('/fees/reminders')) {
                    action = 'GET_FEE_REMINDERS';
                } else if (rawPath.includes('/fees/students/') && (pathParams.studentId || pathParams.id)) {
                    action = 'GET_STUDENT_FEE_HISTORY';
                } else if (queryParams.student_id && !rawPath.endsWith('/fees/students')) {
                    action = queryParams.history === 'true' ? 'GET_STUDENT_FEE_HISTORY' : 'GET_STUDENT_FEES';
                } else {
                    action = 'GET_STUDENT_FEES';
                }
            }

            const academicYearId = queryParams.academic_year_id || queryParams.academicYearId || null;
            const classId = queryParams.class_id || queryParams.classId || null;
            const studentId = pathParams.studentId || pathParams.id || queryParams.student_id || queryParams.studentId || null;
            const { isParent, parentId: authParentId } = extractParentContext(event, body);
            const parentId = queryParams.parent_id || queryParams.parentId || authParentId || (action === 'GET_PARENT_STUDENT_FEES' ? userId : null);

            if (isParent) {
                const effectiveParentId = Number(authParentId || parentId || 0);
                if (!effectiveParentId || effectiveParentId <= 0) {
                    return respond(403, false, 'Unauthorized: Parent identity is required.');
                }
                if (studentId && Number(studentId) > 0) {
                    const allowed = await validateParentStudentAccess(dbQueryRaw, orgId, effectiveParentId, Number(studentId));
                    if (!allowed) {
                        return respond(403, false, 'Unauthorized: Requested student is not assigned to this parent.', null, {}, { code: 'ERR_FORBIDDEN_STUDENT' });
                    }
                }
                if (action === 'GET_STUDENT_FEES' && !studentId) {
                    action = 'GET_PARENT_STUDENT_FEES';
                }
            }

            const result = await dbQuery(GET_FEES_SQL, [
                action,
                orgId,
                academicYearId ? Number(academicYearId) : null,
                classId ? Number(classId) : null,
                studentId ? Number(studentId) : null,
                parentId ? Number(parentId) : null,
                JSON.stringify(queryParams)
            ]);

            if (!result?.success) {
                return respond(
                    400,
                    false,
                    result?.message || 'Failed to retrieve fees data.',
                    null,
                    {},
                    { code: result?.error_code || 'ERR_FETCH_FAILED' }
                );
            }

            const extra = {};
            if (result.pagination) extra.pagination = result.pagination;
            if (result.summary) extra.summary = result.summary;
            if (result.academic_year_id) extra.academic_year_id = result.academic_year_id;
            if (result.year_name) extra.year_name = result.year_name;

            return respond(200, true, 'Fees data retrieved successfully.', result.data, extra);
        }

        // =====================================================================
        // DELETE REQUESTS
        // =====================================================================
        if (method === 'DELETE') {
            const feeItemId = queryParams.fee_item_id || body.fee_item_id;
            if (feeItemId || rawPath.includes('/fees/items')) {
                const targetItemId = feeItemId || pathParams.id;
                if (!targetItemId) {
                    return respond(400, false, 'fee_item_id is required.');
                }
                const itemRes = await dbExecute(
                    MANAGE_FEES_SQL,
                    ['DELETE_CLASS_FEE_ITEM', orgId, JSON.stringify({ fee_item_id: Number(targetItemId) }), userId],
                    orgId
                );
                if (!itemRes?.success) {
                    return respond(400, false, itemRes?.message || 'Failed to delete class fee item.', null, {}, { code: itemRes?.error_code });
                }
                return respond(200, true, itemRes.message, itemRes.data || null);
            }
            const feeStructureId = pathParams.id || queryParams.fee_structure_id || body.fee_structure_id;
            if (!feeStructureId) {
                return respond(400, false, 'fee_structure_id is required.');
            }
            const result = await dbExecute(
                MANAGE_FEES_SQL,
                ['DELETE_FEE_STRUCTURE', orgId, JSON.stringify({ fee_structure_id: Number(feeStructureId) }), userId],
                orgId
            );
            if (!result?.success) {
                return respond(400, false, result?.message || 'Failed to delete fee structure.', null, {}, { code: result?.error_code });
            }
            return respond(200, true, result.message, result.data || null);
        }

        // =====================================================================
        // POST / PUT / PATCH REQUESTS
        // =====================================================================
        if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
            let action = (body.action || queryParams.action || '').toUpperCase();
            if (!action) {
                if (rawPath.includes('/fees/structure')) {
                    action = 'SAVE_FEE_STRUCTURE';
                } else if (rawPath.includes('/fees/collect')) {
                    action = 'COLLECT_FEE';
                } else if (rawPath.includes('/fees/reminders')) {
                    action = 'SEND_FEE_REMINDER';
                }
            }

            if (!action) {
                return respond(400, false, 'action is required.');
            }

            // Send / Trigger Fee Reminder Notification
            if (action === 'SEND_FEE_REMINDER' || action === 'SAVE_FEE_REMINDER' || action === 'TRIGGER_FEE_REMINDER') {
                let reminderData = body;
                let reminderId = body.reminder_id ? Number(body.reminder_id) : null;

                if (action !== 'TRIGGER_FEE_REMINDER' || !reminderId) {
                    const saveRes = await dbExecute(
                        MANAGE_FEES_SQL,
                        ['SAVE_FEE_REMINDER', orgId, JSON.stringify(body), userId],
                        orgId
                    );
                    if (!saveRes?.success) {
                        return respond(400, false, saveRes?.message || 'Failed to save fee reminder.', null, {}, { code: saveRes?.error_code });
                    }
                    reminderData = saveRes.data || body;
                    reminderId = reminderData.reminder_id || reminderId;
                }

                const shouldSendNow =
                    action === 'SEND_FEE_REMINDER' ||
                    action === 'TRIGGER_FEE_REMINDER' ||
                    body.send_immediately !== false;

                let dispatchSummary = { notifiedStudentsCount: 0, notifiedParentsCount: 0 };

                if (shouldSendNow) {
                    dispatchSummary = await notifyFeeReminder(
                        {
                            org_id: orgId,
                            student_ids: reminderData.student_ids || body.student_ids || [],
                            class_id: reminderData.class_id || body.class_id || null,
                            academic_year_id: reminderData.academic_year_id || body.academic_year_id || null,
                            due_date: reminderData.due_date || body.due_date,
                            reminder_date: reminderData.reminder_date || body.reminder_date,
                            title: reminderData.title || body.title,
                            message: reminderData.message || body.message,
                            created_by: userId
                        },
                        dbExecute,
                        dbQueryRaw
                    );

                    if (reminderId) {
                        await dbExecute(
                            MANAGE_FEES_SQL,
                            [
                                'UPDATE_FEE_REMINDER_STATUS',
                                orgId,
                                JSON.stringify({
                                    reminder_id: reminderId,
                                    status: dispatchSummary?.success === false ? 'FAILED' : 'SENT',
                                    notified_students_count: dispatchSummary?.notifiedStudentsCount || 0,
                                    notified_parents_count: dispatchSummary?.notifiedParentsCount || 0
                                }),
                                userId
                            ],
                            orgId
                        );
                    }
                }

                return respond(200, true, 'Fee reminder processed successfully.', {
                    ...reminderData,
                    reminder_id: reminderId,
                    status: shouldSendNow ? 'SENT' : 'SCHEDULED',
                    notified_students_count: dispatchSummary?.notifiedStudentsCount || 0,
                    notified_parents_count: dispatchSummary?.notifiedParentsCount || 0
                });
            }

            // Standard Fees Write Actions (SAVE_FEE_STRUCTURE, DELETE_FEE_STRUCTURE, COLLECT_FEE)
            const result = await dbExecute(
                MANAGE_FEES_SQL,
                [action, orgId, JSON.stringify(body), userId],
                orgId
            );

            if (!result?.success) {
                return respond(
                    400,
                    false,
                    result?.message || 'Failed to process fees action.',
                    null,
                    {},
                    { code: result?.error_code || 'ERR_OPERATION_FAILED' }
                );
            }

            // Trigger Fee Payment Confirmation Push Notification to linked parents
            if (action === 'COLLECT_FEE' && result?.data?.payment_id && result?.data?.student_id) {
                try {
                    await notifyFeePaymentCollected(
                        {
                            org_id: orgId,
                            payment_id: result.data.payment_id,
                            receipt_no: result.data.receipt_no,
                            student_id: result.data.student_id,
                            student_name: result.data.student_name,
                            class_name: result.data.class_name,
                            section: result.data.section,
                            paid_amount: result.data.paid_amount,
                            balance_amount: result.data.balance_amount,
                            payment_date: result.data.payment_date,
                            payment_mode: result.data.payment_mode,
                            particulars: result.data.particulars,
                            created_by: userId
                        },
                        dbExecute,
                        dbQueryRaw
                    );
                } catch (notifErr) {
                    console.warn('[school_manage_fees] Fee payment notification dispatch warning:', notifErr.message);
                }
            }

            return respond(200, true, result.message, result.data || null);
        }

        return respond(405, false, `Method ${method} not allowed.`);
    } catch (err) {
        console.error('[school_manage_fees] Unhandled error:', err);
        return respond(500, false, 'Internal server error processing fees request.', null, {}, { details: err.message });
    }
};
