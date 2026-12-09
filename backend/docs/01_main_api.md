## 1. admission API Endpoints
| `POST` | `/admission/application` | `school_create_admission` | Creates a new admission application |
| `PUT` | `/admission/application` | `school_update_admission` | Updates an existing admission application |
| `DELETE` | `/admission/application?id={id}` | `school_delete_admission` | Soft-deletes an application (`is_deleted=TRUE`) |
| `PUT` | `/admission/application/status` | `school_update_admission` | Updates application workflow status |
| `GET` | `/admission/application` | `school_get_admission` | Retrieves single record or paginated list |
| `GET` | `/admission/application/{id}` | `school_get_admission` | Retrieves single record or paginated list |

---------------------------------------------------------------------------------------------------------------------------

## 2. api sructor for document uploade for admition and teacher
| `POST` | `/documents/upload-url` | `school_generate_presigned_url` | Add a section to an existing class |
| `POST` | `/documents/save` | `school_save_document` | List all sections belonging to a class |
| `GET` | `/documents/save` | `school_save_document` | Get single section details |

---------------------------------------------------------------------------------------------------------------------------

## parent api sructor for parent module
| `GET` | `/parent` | `school_get_parent` | Add a section to an existing class |
| `GET` | `/parent/{student_id}` | `school_get_parent` | List all sections belonging to a class |

---------------------------------------------------------------------------------------------------------------------------

## api sructor for cognation configeration
| `POST` | `/auth/cognito-validate` | `school_cognito_auth` | Add a section to an existing class |
| `POST` | `/teacher/cognito-link` | `school_cognito_auth` | List all sections belonging to a class |

---------------------------------------------------------------------------------------------------------------------------

## calss api Endpoints
### Class Endpoints
| `POST` | `/classes` | `school_create_class` | Create a new class with optional initial sections |
| `GET` | `/classes` | `school_get_class` | Query paginated directory of classes with search and filters |
| `GET` | `/classes/{id}` | `school_get_class` | Get class profile and nested sections |
| `PUT` | `/classes/{id}` | `school_update_class` | Update class details |
| `PUT` | `/classes/{id}/status` | `school_update_class` | Update class lifecycle status (`Active`, `Inactive`, `Archived`) |
| `DELETE` | `/classes/{id}` | `school_delete_class` | Soft-delete class and all child sections |

### Section Endpoints
| `POST` | `/classes/{id}/sections` | `school_manage_section` | Add a section to an existing class |
| `GET` | `/classes/{id}/sections` | `school_manage_section` | List all sections belonging to a class |
| `GET` | `/sections/{id}` | `school_manage_section` | Get single section details |
| `PUT` | `/sections/{id}` | `school_manage_section` | Update section details |
| `PUT` | `/sections/{id}/status` | `school_manage_section` | Update section status (`Active`, `Inactive`) |
| `DELETE` | `/sections/{id}` | `school_manage_section` | Soft-delete section |

---------------------------------------------------------------------------------------------------------------------------

## event API Endpoints
| `POST` | `/events` | `school_create_event` | Create a new event with attachments |
| `PUT` | `/events/{eventId}` | `school_update_event` | Update an existing event & sync media |
| `GET` | `/events` | `school_list_events` | Paginated, filtered, searchable event list |
| `GET` | `/events/{eventId}` | `school_get_event` | Get full event details with media items |
| `DELETE` | `/events/{eventId}` | `school_delete_event` | Soft-delete an event (`is_deleted=TRUE`) |
| `GET` | `/events/dashboard/latest` | `school_dashboard_events` | Get latest 2 published upcoming events |
| `POST` | `/events/upload-url` | `school_generate_event_media_upload_url` | Generate S3 Pre-Signed upload URL |

---------------------------------------------------------------------------------------------------------------------------

## student API Endpoints
| `GET` | `/students/import/eligible` | `school_get_student` / `school_import_student` | Fetch approved, non-imported admissions for a mandatory academic year |
| `POST` | `/students/import` | `school_import_student` | Import single or batch approved admissions into Student Master |
| `GET` | `/students` | `school_get_student` | Query paginated student directory with search and academic filters |
| `GET` | `/students/{studentId}` | `school_get_student` | Retrieve complete student profile joined with admission master |
| `PUT` | `/students/{studentId}` | `school_update_student` | Update student academic mapping (roll no, class, section, EMIS) |
| `PUT` | `/students/{studentId}/status` | `school_update_student` | Update student lifecycle status (`Active`, `Inactive`, `Alumni`, etc.) |
| `DELETE` | `/students/{studentId}` | `school_delete_student` | Soft-delete student record |

---------------------------------------------------------------------------------------------------------------------------

## teacher endpoint api's
| `POST` | `/teacher` | `school_create_teacher` | Create teacher |
| `PUT` | `/teacher` | `school_update_teacher` | Update teacher details |
| `PUT` | `/teacher/status` | `school_update_teacher` | Update teacher status |
| `DELETE` | `/teacher/{id}` | `school_delete_teacher` | Soft-delete teacher |
| `GET` | `/teacher` | `school_get_teacher` | Get all teachers |
| `GET` | `/teacher/{id}` | `school_get_teacher` | Get teacher by ID |

--------------------------------------------------------------------------------------------------------------------------

## teacher leave
| `GET` | `/teacher/leave` | `school_get_teacher_leave` | Get teacher leave history and leave balance |
| `POST` | `/teacher/leave` | `school_save_teacher_leave` | Apply a new leave request |
| `POST` | `/teacher/leave` | `school_save_teacher_leave` | Update an existing pending leave request |
| `POST` | `/teacher/leave` | `school_save_teacher_leave` | Cancel a leave request |
| `POST` | `/teacher/leave` | `school_save_teacher_leave` | Approve a leave request (Admin) |
| `POST` | `/teacher/leave` | `school_save_teacher_leave` | Reject a leave request (Admin) |

--------------------------------------------------------------------------------------------------------------------------

## Attendance
| `GET` | `/attendance/daily-sheet` | `school_get_attendance` | Get daily attendance sheet |
| `GET` | `/attendance/history` | `school_get_attendance` | Get attendance history |
| `GET` | `/attendance/class-report` | `school_get_attendance` | Get class attendance report |
| `GET` | `/attendance/student-report` | `school_get_attendance` | Get student attendance report |
| `GET` | `/attendance/summary` | `school_get_attendance` | Get attendance summary |
| `GET` | `/attendance/dashboard-metrics` | `school_get_attendance` | Get attendance dashboard metrics |
| `POST` | `/attendance/manage` | `school_manage_attendance` | Save daily attendance |
| `POST` | `/attendance/manage` | `school_manage_attendance` | Submit daily attendance |
| `POST` | `/holiday/manage` | `school_manage_attendance` | Create holiday |
| `PUT` | `/holiday/manage` | `school_manage_attendance` | Update holiday |
| `DELETE` | `/holiday/manage` | `school_manage_attendance` | Delete holiday |
| `GET` | `/attendance/holiday-list` | `school_get_attendance` | Get holiday list |

---------------------------------------------------------------------------------------------------------------------------

## admin/teacher Dashbord
| `GET` | `/admin/dashboard`   | `school_get_admin_dashboard`   | Get admin dashboard summary and statistics |
| `POST` | `/admin/dashboard`  | `school_get_admin_dashboard`   | Get admin dashboard summary and statistics |
request Headers (teacher_id)| `GET` | `/teacher/dashboard` | `school_get_teacher_dashboard` | Get teacher dashboard summary and statistics |
request Headers (teacher_id)| `POST` | `/teacher/dashboard` | `school_get_teacher_dashboard` | Get teacher dashboard summary and statistics |

----------------------------------------------------------------------------------------------------------------------------

## Mobile Authentication API (school_mobile_user)

Single unified Lambda handling all mobile login and logout operations for both Teacher and Parent users.
All user validation, role detection, organization details retrieval, and teacher/student mappings are fully encapsulated inside two PostgreSQL functions: `school.fn_mobile_user_login` and `school.fn_mobile_user_logout`.

| Method | Endpoint | Lambda Function | DB Function / Procedure | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/mobile-auth/login` | `school_mobile_user` | `school.fn_mobile_user_login` | **Primary Unified Mobile Login** for both Teacher and Parent users. Frontend sends **only** `email_or_phone` and `password`. The backend auto-detects `org_id` and role from `mobile_user_credentials`, fetches complete organization and teacher/student profile details, and returns a unified response. |
| `POST` | `/mobile-auth/logout` | `school_mobile_user` | `school.fn_mobile_user_logout` | **Primary Unified Mobile Logout** for both Teacher and Parent users. Validates tenant and user, updates audit timestamp. |
| `POST` | `/mobile/auth/login` | `school_mobile_user` | `school.fn_mobile_user_login` | [Alias] Alternative endpoint path for unified mobile login. |
| `POST` | `/mobile/auth/logout` | `school_mobile_user` | `school.fn_mobile_user_logout` | [Alias] Alternative endpoint path for unified mobile logout. |
| `POST` | `/mobile/auth/teacher-login` | `school_mobile_user` | `school.fn_mobile_user_login` | [Legacy Alias] Legacy Teacher login route mapped directly to unified login flow. |
| `POST` | `/mobile/auth/parent-login` | `school_mobile_user` | `school.fn_mobile_user_login` | [Legacy Alias] Legacy Parent login route mapped directly to unified login flow. |
---------------------------------------------------------------------------------------------------------------------------
## Mobile User Management (Web Admin)
| Method | Endpoint | Lambda Function | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/mobile-user/create` | `school_create_mobile_user` | Create Teacher or Parent mobile user credential |
| `GET` | `/mobile-user/list` | `school_get_mobile_users` | List all mobile users (Admin directory with filters) |
| `PUT` | `/mobile-user/reset-password` | `school_get_mobile_users` | Reset mobile user password (Admin) |
| `PUT` | `/mobile-user/update` | `school_get_mobile_users` | Update mobile user details, status, email, phone, mappings |
---------------------------------------------------------------------------------------------------------------------------
## School Calendar
| `GET` | `/mobile-user/calendar` | `school_calendar` | Fetch school calendar events, holidays, examinations, and academic schedules based on `org_id` and active `academy_id` |
| `GET` | `/calendar` | `school_calendar` | Retrieve merged school calendar data for active academic year |
---------------------------------------------------------------------------------------------------------------------------
## Cognito Authentication & User Linking
| `POST` | `/auth/cognito-validate` | `school_cognito_auth` | Validate post-Cognito authentication identity and role against teacher master via JWT claims/email |
| `POST` | `/teacher/cognito-link` | `school_cognito_auth` | Link Cognito User ID (`sub`) and authenticated email to teacher master profile |
---------------------------------------------------------------------------------------------------------------------------
## Common Profile (Teacher & Parent)
| `GET` | `/mobile-user/profile` | `school_common_profile` | Retrieve complete profile details for Teacher or Parent based on `org_id`, `user_type` (`teacher`/`parent`), and `user_id` |
| `POST` | `/mobile-user/profile` | `school_common_profile` | Retrieve complete profile details for Teacher or Parent using JSON body (`org_id`, `user_type`, `user_id`) |
---------------------------------------------------------------------------------------------------------------------------
## Teacher Academy Integration
| `GET` | `/mobile-user/academy` | `school_teacher_academy` | Identify active academy for organization and fetch teacher's assigned academy mappings and subjects |
| `GET` | `/teacher/academy` | `school_teacher_academy` | Get active academic year details and assigned class sets for teacher |
---------------------------------------------------------------------------------------------------------------------------
## Teacher Assigned Classes
| `GET` | `/mobile-user/teacher-classes` | `school_teacher_classes` | Get all assigned classes and sections for logged-in teacher based on active academy |
| `GET` | `/teacher/classes` | `school_teacher_classes` | Query assigned class roster and section list for teacher |
---------------------------------------------------------------------------------------------------------------------------
## Teacher Timetable & Today's Schedule
| `GET` | `/teacher/timetable` | `school_teacher_timetable` | Retrieve weekly timetable periods based on `org_id`, `academy_id`, `teacher_id`, and `class_id` |
| `GET` | `/mobile-user/teacher-timetable` | `school_teacher_timetable` | Fetch teacher timetable dynamically filtered by selected day and class |
| `GET` | `/mobile-user/today-schedule` | `school_teacher_timetable` | Retrieve today's schedule entries (subject, time, class, period) for teacher dashboard |
---------------------------------------------------------------------------------------------------------------------------
## Notification Module API (school_manage_notification)

Unified multi-tenant Notification & Push Notification management for Mobile (React Native Expo / FCM) and Web Admin/Teacher portals.
Backed by `school.notification_master`, `school.device_tokens`, and stored procedure `school.sp_manage_notification`.

| Method | Endpoint | Lambda Function | DB Procedure / Query | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/notifications/device-token` | `school_manage_notification` | `school.sp_manage_notification('REGISTER_DEVICE_TOKEN')` | Register or update device FCM push token for logged-in user (Teacher, Parent, Admin). |
| `GET` | `/notifications` | `school_manage_notification` | `school.sp_manage_notification('GET_NOTIFICATIONS')` | Get notification history for user with unread count and `since_timestamp` delta filter. |
| `POST` | `/notifications/read` | `school_manage_notification` | `school.sp_manage_notification('MARK_READ')` | Mark a single notification as read. |
| `POST` | `/notifications/read-all` | `school_manage_notification` | `school.sp_manage_notification('MARK_ALL_READ')` | Mark all notifications as read for current user in tenant. |
| `POST` | `/notifications/send` | `school_manage_notification` | `school.sp_manage_notification('SEND_NOTIFICATION')` | Internal / Admin dispatch: stores notification in database first, then triggers FCM push notification. |

---------------------------------------------------------------------------------------------------------------------------

## Fees Management Module API (school_manage_fees)

Unified multi-tenant Fees Management module backed by `school.fee_structure`, `school.student_fee_payment`, `school.fee_payment_audit`, `school.fee_reminder_schedule`, `school.fn_get_fees`, and `school.sp_manage_fees`.

| Method | Endpoint | Lambda Function | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/fees` | `school_manage_fees` | Unified query endpoint (`action=GET_STUDENT_FEES`, `GET_FEE_STRUCTURES`, `GET_STUDENT_FEE_HISTORY`, `GET_PARENT_STUDENT_FEES`, `GET_FEE_REMINDERS`) |
| `GET` | `/fees/structures` | `school_manage_fees` | List class-wise & academic year-wise fee structures |
| `GET` | `/fees/students` | `school_manage_fees` | List active students with fee balances, totals, and filters |
| `GET` | `/fees/students/{studentId}` | `school_manage_fees` | Retrieve single student fee summary, payment history, receipts, and audit trail |
| `GET` | `/fees/parent` | `school_manage_fees` | Retrieve linked students' fee summary and complete payment history for Parent Mobile App |
| `GET` | `/fees/reminders` | `school_manage_fees` | List configured fee due-date & reminder notification schedules |
| `POST` | `/fees` | `school_manage_fees` | Execute fee mutations (`SAVE_FEE_STRUCTURE`, `COLLECT_FEE`, `SAVE_FEE_REMINDER`, `SEND_FEE_REMINDER`, `TRIGGER_FEE_REMINDER`) |
| `DELETE` | `/fees` | `school_manage_fees` | Soft-delete a fee structure (`fee_structure_id`) |
