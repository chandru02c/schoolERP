# Fees Management Module — API Specification & Data Contracts

## 1. Overview & Architecture
The **Fees Management Module** manages class-wise, academic-year-wise fee structures, student fee collection (with receipt slip uploads and complete payment audit history), parent mobile visibility, and fee reminder push notifications.

- **Multi-Tenancy:** Every query, procedure, and endpoint enforces mandatory `org_id`.
- **Automatic Promotion Sync:** When a student is promoted via `sp_manage_academic('PROMOTE_STUDENTS')`, their active enrollment and `student_master` class mapping update to the target class and academic year, automatically applying the target class's `school.fee_structure`.

## 2. Database Objects
1. `backend/database/tables/create_fees_tables.sql`
   - `school.fee_structure`
   - `school.student_fee_payment`
   - `school.fee_payment_audit`
   - `school.fee_reminder_schedule`
2. `backend/database/functions/fn_generate_fee_receipt_no.sql`
3. `backend/database/functions/fn_get_fees.sql`
4. `backend/database/procedures/sp_manage_fees.sql`

## 3. Lambda Endpoints (`school_manage_fees`)
- `GET /fees?action=GET_FEE_STRUCTURES&academic_year_id=...`
- `GET /fees?action=GET_STUDENT_FEES&academic_year_id=...&class_id=...&section=...&student_id=...&payment_status=...&search=...`
- `GET /fees?action=GET_STUDENT_FEE_HISTORY&student_id=...&academic_year_id=...`
- `GET /fees?action=GET_PARENT_STUDENT_FEES&parent_id=...&academic_year_id=...`
- `GET /fees?action=GET_FEE_REMINDERS&academic_year_id=...`
- `POST /fees` (`action`: `SAVE_FEE_STRUCTURE` | `COLLECT_FEE` | `SAVE_FEE_REMINDER` | `SEND_FEE_REMINDER` | `TRIGGER_FEE_REMINDER`)
- `DELETE /fees?fee_structure_id=...`

## 4. Receipt Slip Uploads
Reuses `/documents/upload-url` (`school_generate_presigned_url`) with `module: "FEE"` (path: `school-data/{org_id}/fees/{student_id}/{timestamp}_{filename}`).

## 5. Fee Reminder Notifications
Dispatched via `backend/common/notificationService.mjs -> notifyFeeReminder()`, storing history in `school.notification_master` (`notification_type = 'FEE_REMINDER'`, `metadata.screen = 'ParentFees'`) and sending Expo/FCM push notifications via `sendPushNotification()`.
