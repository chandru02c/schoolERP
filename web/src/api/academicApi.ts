/**
 * File: src/api/academicApi.ts
 * Description: Dedicated API service for Academic Management Module connecting to backend Lambdas.
 */

import axiosInstance from './axios';
import { DEFAULT_ORG_ID } from '../constants';
import { store } from '../redux/store';
import {
  AcademicYear,
  AcademicTerm,
  AcademicSet,
  EnrolledStudent,
  AcademicCalendarEvent,
  AcademicExam,
  StudentExamMark,
  TeacherAcademicAssignments,
  AcademicDashboardStats,
  ClassSubject,
  TimetableMasterItem,
  ClassTimetableData,
  TimetablePeriod,
  GradingScaleItem,
  SubjectType,
  ReportCardItem,
} from '../types/academic';

import { sessionService } from '../utils/sessionService';

export interface AcademicApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  exam?: any;
  academic_year_id?: number;
  error?: any;
}

const getOrgId = (): number => {
  try {
    const state = store.getState();
    return Number(sessionService.getOrgId() || state.auth.user?.orgId || DEFAULT_ORG_ID || 1001);
  } catch {
    return Number(DEFAULT_ORG_ID || 1001);
  }
};

export const academicApi = {
  // ==================== QUERY APIs ====================

  /**
   * Get all academic years
   */
  async getYears(): Promise<AcademicApiResponse<AcademicYear[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicYear[]>>('/academic', {
      params: { action: 'GET_YEARS', org_id: orgId },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get active academic year
   */
  async getActiveYear(): Promise<AcademicApiResponse<AcademicYear | null>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicYear | null>>('/academic', {
      params: { action: 'GET_ACTIVE_YEAR', org_id: orgId },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get academic sets for an academic year (or active year)
   */
  async getSets(academicYearId?: number, teacherId?: number): Promise<AcademicApiResponse<AcademicSet[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicSet[]>>('/academic', {
      params: {
        action: 'GET_SETS',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
        ...(teacherId && { teacher_id: teacherId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get full details of a specific set (including class teacher, subject teachers, and enrolled students)
   */
  async getSetDetails(academicSetId: number): Promise<AcademicApiResponse<AcademicSet>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicSet>>('/academic', {
      params: { action: 'GET_SET_DETAILS', org_id: orgId, academic_set_id: academicSetId },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get enrolled students filtered by year / set / optional teacher
   */
  async getEnrolledStudents(academicYearId?: number, academicSetId?: number, teacherId?: number): Promise<AcademicApiResponse<EnrolledStudent[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<EnrolledStudent[]>>('/academic', {
      params: {
        action: 'GET_ENROLLED_STUDENTS',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
        ...(academicSetId && { academic_set_id: academicSetId }),
        ...(teacherId && { teacher_id: teacherId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get student's academic history across years
   */
  async getStudentAcademicHistory(studentId: number): Promise<AcademicApiResponse<any[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<any[]>>('/academic', {
      params: { action: 'GET_STUDENT_ACADEMIC_HISTORY', org_id: orgId, student_id: studentId },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get teacher's class and subject assignments
   */
  async getTeacherAssignments(teacherId: number, academicYearId?: number): Promise<AcademicApiResponse<TeacherAcademicAssignments>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<TeacherAcademicAssignments>>('/academic', {
      params: {
        action: 'GET_TEACHER_ASSIGNMENTS',
        org_id: orgId,
        teacher_id: teacherId,
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get academic calendar events
   */
  async getCalendar(academicYearId?: number): Promise<AcademicApiResponse<AcademicCalendarEvent[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicCalendarEvent[]>>('/academic', {
      params: {
        action: 'GET_CALENDAR',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get terms for an academic year
   */
  async getTerms(academicYearId?: number, activeOnly?: boolean): Promise<AcademicApiResponse<AcademicTerm[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicTerm[]>>('/academic', {
      params: {
        action: 'GET_TERMS',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
        ...(activeOnly !== undefined && { active_only: activeOnly }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get exams scheduled for an academic year / set / teacher / term
   */
  async getExams(academicYearId?: number, academicSetId?: number, teacherId?: number, termId?: number): Promise<AcademicApiResponse<AcademicExam[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicExam[]>>('/academic', {
      params: {
        action: 'GET_EXAMS',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
        ...(academicSetId && { academic_set_id: academicSetId }),
        ...(teacherId && { teacher_id: teacherId }),
        ...(termId && { term_id: termId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get report cards
   */
  async getReportCards(params: {
    academicYearId?: number;
    academicSetId?: number;
    classId?: number;
    termId?: number;
    studentId?: number;
    publishedOnly?: boolean;
  }): Promise<AcademicApiResponse<ReportCardItem[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<ReportCardItem[]>>('/academic', {
      params: {
        action: 'GET_REPORT_CARDS',
        org_id: orgId,
        ...(params.academicYearId && { academic_year_id: params.academicYearId }),
        ...(params.academicSetId && { academic_set_id: params.academicSetId }),
        ...(params.classId && { class_id: params.classId }),
        ...(params.termId && { term_id: params.termId }),
        ...(params.studentId && { student_id: params.studentId }),
        ...(params.publishedOnly !== undefined && { published_only: params.publishedOnly }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get all subjects taught in a class or set (Unified Class Teacher + Subject Teacher list)
   */
  async getClassSubjects(params: { academicYearId?: number; classId?: number; academicSetId?: number }): Promise<AcademicApiResponse<ClassSubject[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<ClassSubject[]>>('/academic', {
      params: {
        action: 'GET_CLASS_SUBJECTS',
        org_id: orgId,
        ...(params.academicYearId && { academic_year_id: params.academicYearId }),
        ...(params.classId && { class_id: params.classId }),
        ...(params.academicSetId && { academic_set_id: params.academicSetId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get marks spreadsheet for an exam
   */
  async getExamMarks(examId: number): Promise<AcademicApiResponse<StudentExamMark[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<StudentExamMark[]>>('/academic', {
      params: { action: 'GET_EXAM_MARKS', org_id: orgId, exam_id: examId },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get academic dashboard statistics
   */
  async getDashboardStats(academicYearId?: number): Promise<AcademicApiResponse<AcademicDashboardStats>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<AcademicDashboardStats>>('/academic', {
      params: {
        action: 'GET_DASHBOARD_STATS',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get timetables list for an academic year
   */
  async getTimetables(academicYearId?: number): Promise<AcademicApiResponse<TimetableMasterItem[]>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<TimetableMasterItem[]>>('/academic', {
      params: {
        action: 'GET_TIMETABLES',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get weekly and today timetable for a specific class set
   */
  async getClassTimetable(academicSetId: number): Promise<AcademicApiResponse<ClassTimetableData>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<ClassTimetableData>>('/academic', {
      params: {
        action: 'GET_CLASS_TIMETABLE',
        org_id: orgId,
        academic_set_id: academicSetId,
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get teacher's personal timetable
   */
  async getTeacherTimetable(teacherId: number, academicYearId?: number): Promise<AcademicApiResponse<any>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<any>>('/academic', {
      params: {
        action: 'GET_TEACHER_TIMETABLE',
        org_id: orgId,
        teacher_id: teacherId,
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  /**
   * Get student's class timetable by student ID
   */
  async getStudentTimetable(studentId: number, academicYearId?: number): Promise<AcademicApiResponse<any>> {
    const orgId = getOrgId();
    const response = await axiosInstance.get<AcademicApiResponse<any>>('/academic', {
      params: {
        action: 'GET_STUDENT_TIMETABLE',
        org_id: orgId,
        student_id: studentId,
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });
    return response.data;
  },

  // ==================== MUTATION APIs ====================

  /**
   * Generic mutation execute
   */
  async manageAcademic(action: string, payload: any): Promise<AcademicApiResponse<any>> {
    const orgId = getOrgId();
    const response = await axiosInstance.post<AcademicApiResponse<any>>(
      '/academic',
      {
        org_id: orgId,
        action,
        ...payload,
      },
      {
        headers: {
          org_id: String(orgId),
        },
      }
    );
    return response.data;
  },

  // Academic Year
  async createYear(data: { year_name: string; start_date: string; end_date: string; status?: string; is_active?: boolean; description?: string }) {
    return this.manageAcademic('CREATE_YEAR', data);
  },
  async updateYear(data: { academic_year_id: number; year_name?: string; start_date?: string; end_date?: string; status?: string; is_active?: boolean; description?: string }) {
    return this.manageAcademic('UPDATE_YEAR', data);
  },
  async activateYear(academic_year_id: number) {
    return this.manageAcademic('ACTIVATE_YEAR', { academic_year_id });
  },
  async closeYear(academic_year_id: number) {
    return this.manageAcademic('CLOSE_YEAR', { academic_year_id });
  },
  async deleteYear(academic_year_id: number) {
    return this.manageAcademic('DELETE_YEAR', { academic_year_id });
  },

  // Academic Set
  async createSet(data: {
    academic_year_id: number;
    class_id: number;
    section: string;
    class_teacher_id?: number | null;
    subject_name?: string;
    subject_code?: string;
    periods_per_week?: number;
    room_number?: string;
    capacity?: number;
    status?: string;
  }) {
    return this.manageAcademic('CREATE_SET', data);
  },
  async updateSet(data: {
    academic_set_id: number;
    class_id?: number;
    section?: string;
    class_teacher_id?: number | null;
    subject_name?: string;
    subject_code?: string;
    periods_per_week?: number;
    room_number?: string;
    capacity?: number;
    status?: string;
  }) {
    return this.manageAcademic('UPDATE_SET', data);
  },
  async deleteSet(academic_set_id: number) {
    return this.manageAcademic('DELETE_SET', { academic_set_id });
  },
  async assignClassTeacher(data: {
    academic_set_id: number;
    class_teacher_id: number;
    subject_name: string;
    subject_code?: string;
    periods_per_week: number;
  }) {
    return this.manageAcademic('ASSIGN_CLASS_TEACHER', data);
  },

  // Subject Teacher Assignment
  async assignSubjectTeacher(data: { academic_set_id: number; academic_year_id?: number; teacher_id: number; subject_name: string; subject_code?: string; periods_per_week?: number }) {
    return this.manageAcademic('ASSIGN_SUBJECT_TEACHER', data);
  },
  async removeSubjectTeacher(assignment_id: number) {
    return this.manageAcademic('REMOVE_SUBJECT_TEACHER', { assignment_id });
  },

  // Student Enrollment
  async enrollStudent(data: { student_id: number; academic_set_id: number; academic_year_id?: number; roll_number?: string }) {
    return this.manageAcademic('ENROLL_STUDENT', data);
  },
  async bulkEnrollStudents(data: { academic_set_id: number; academic_year_id?: number; students: { student_id: number; roll_number?: string }[] }) {
    return this.manageAcademic('BULK_ENROLL_STUDENTS', data);
  },
  async updateStudentEnrollment(data: { enrollment_id: number; roll_number?: string; status?: string; academic_set_id?: number }) {
    return this.manageAcademic('UPDATE_STUDENT_ENROLLMENT', data);
  },
  async removeStudentEnrollment(enrollment_id: number) {
    return this.manageAcademic('REMOVE_STUDENT_ENROLLMENT', { enrollment_id });
  },

  // Promotion
  async promoteStudents(data: { from_set_id: number; to_set_id: number; target_academic_year_id: number; students: { student_id: number; roll_number?: string; action: 'PROMOTE' | 'DETAIN' }[] }) {
    return this.manageAcademic('PROMOTE_STUDENTS', data);
  },

  // Calendar
  async createCalendarEvent(data: { academic_year_id: number; title: string; event_type: string; start_date: string; end_date?: string; description?: string; is_holiday?: boolean; target_audience?: string }) {
    return this.manageAcademic('CREATE_CALENDAR_EVENT', data);
  },
  async updateCalendarEvent(data: { calendar_id: number; title?: string; event_type?: string; start_date?: string; end_date?: string; description?: string; is_holiday?: boolean; target_audience?: string }) {
    return this.manageAcademic('UPDATE_CALENDAR_EVENT', data);
  },
  async deleteCalendarEvent(calendar_id: number) {
    return this.manageAcademic('DELETE_CALENDAR_EVENT', { calendar_id });
  },

  // Term Master
  async createTerm(data: {
    academic_year_id: number;
    term_name: string;
    term_code?: string;
    display_order?: number;
    start_date?: string;
    end_date?: string;
    description?: string;
    is_active?: boolean;
  }) {
    return this.manageAcademic('CREATE_TERM', data);
  },
  async updateTerm(data: {
    term_id: number;
    term_name?: string;
    term_code?: string;
    display_order?: number;
    start_date?: string;
    end_date?: string;
    description?: string;
    is_active?: boolean;
    status?: string;
  }) {
    return this.manageAcademic('UPDATE_TERM', data);
  },
  async toggleTermStatus(term_id: number, is_active?: boolean) {
    return this.manageAcademic('TOGGLE_TERM_STATUS', { term_id, ...(is_active !== undefined && { is_active }) });
  },
  async deleteTerm(term_id: number) {
    return this.manageAcademic('DELETE_TERM', { term_id });
  },

  // Exams & Marks
  async createExam(data: {
    academic_year_id?: number;
    term_id?: number | null;
    class_id?: number;
    academic_set_id?: number;
    exam_name: string;
    exam_type?: string;
    exam_date?: string;
    subject_name?: string;
    subject_type?: SubjectType;
    teacher_id?: number;
    max_marks?: number;
    passing_marks?: number;
    enable_grading?: boolean;
    grading_scale?: GradingScaleItem[];
    status?: string;
    subjects?: Array<{
      subject_name: string;
      subject_code?: string;
      subject_type?: SubjectType;
      teacher_id?: number;
      academic_set_id?: number;
      max_marks: number;
      passing_marks: number;
      exam_date?: string;
    }>;
  }) {
    return this.manageAcademic('CREATE_EXAM', data);
  },
  async updateExam(data: {
    exam_id: number;
    term_id?: number | null;
    exam_name?: string;
    subject_name?: string;
    subject_type?: SubjectType;
    exam_type?: string;
    exam_date?: string;
    max_marks?: number;
    passing_marks?: number;
    enable_grading?: boolean;
    grading_scale?: GradingScaleItem[];
    status?: string;
  }) {
    return this.manageAcademic('UPDATE_EXAM', data);
  },
  async deleteExam(exam_id: number) {
    return this.manageAcademic('DELETE_EXAM', { exam_id });
  },
  async saveStudentMarks(data: { exam_id: number; marks: { student_id: number; scored_marks: number; is_absent?: boolean; grade?: string; remarks?: string }[] }) {
    return this.manageAcademic('SAVE_STUDENT_MARKS', data);
  },
  async publishExamMarks(exam_id: number, publish_all_subjects = false, academic_set_id?: number, exam_name?: string) {
    return this.manageAcademic('PUBLISH_EXAM_MARKS', {
      exam_id,
      publish_all_subjects,
      ...(academic_set_id && { academic_set_id }),
      ...(exam_name && { exam_name }),
    });
  },

  // Report Cards
  async generateReportCards(data: { academic_year_id: number; academic_set_id: number; term_id: number }) {
    return this.manageAcademic('GENERATE_REPORT_CARDS', data);
  },
  async publishReportCards(data: { academic_year_id: number; academic_set_id: number; term_id: number }) {
    return this.manageAcademic('PUBLISH_REPORT_CARDS', data);
  },

  // Timetable
  async saveTimetable(data: {
    academic_set_id: number;
    academic_year_id?: number;
    timetable_name?: string;
    periods: Array<{
      period_number: number;
      day_of_week: string;
      start_time: string;
      end_time: string;
      subject_name: string;
      subject_code?: string;
      teacher_id: number;
      room_number?: string;
      color?: string;
    }>;
  }) {
    return this.manageAcademic('SAVE_TIMETABLE', data);
  },
  async copyTimetable(data: {
    source_academic_set_id: number;
    target_academic_set_id: number;
    academic_year_id?: number;
  }) {
    return this.manageAcademic('COPY_TIMETABLE', data);
  },
  async deleteTimetable(timetable_id: number) {
    return this.manageAcademic('DELETE_TIMETABLE', { timetable_id });
  },
};
