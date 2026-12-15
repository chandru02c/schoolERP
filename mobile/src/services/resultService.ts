/**
 * File: src/services/resultService.ts
 * Exam and Marks service using actual backend endpoints:
 * - GET  /academic?action=GET_EXAMS
 * - GET  /academic?action=GET_EXAM_MARKS
 * - POST /academic { action: 'SAVE_STUDENT_MARKS' }
 * - POST /academic { action: 'CREATE_EXAM' }
 * - GET  /academic?action=GET_STUDENT_ACADEMIC_HISTORY
 */

import api from './api';
import storage from '../storage';
import { APP_CONFIG } from '../constants';

export interface GradingScaleItem {
  grade: string;
  min_percentage: number;
  max_percentage: number;
  description?: string;
}

export interface AcademicTermItem {
  term_id: number;
  org_id: number;
  academic_year_id: number;
  term_name: string;
  term_code?: string;
  status: string;
  is_active: boolean;
}

export interface ReportCardItem {
  report_card_id: number;
  org_id: number;
  academic_year_id: number;
  year_name?: string;
  term_id: number;
  term_name?: string;
  academic_set_id: number;
  class_id: number;
  class_name?: string;
  section: string;
  student_id: number;
  student_name: string;
  roll_number?: string;
  registration_no?: string;
  total_max_marks: number;
  total_obtained_marks: number;
  percentage: number;
  overall_grade?: string;
  class_rank?: number;
  total_working_days: number;
  present_days: number;
  absent_days: number;
  attendance_percentage: number;
  report_data?: any;
  status: string;
  is_published: boolean;
  published_at?: string;
}

export interface ExamSubjectItem {
  exam_id: number;
  subject_name: string;
  subject_type?: 'MAIN' | 'CO_SCHOLASTIC';
  teacher_id?: number;
  teacher_name?: string;
  max_marks: number;
  passing_marks: number;
  exam_date?: string;
  term_id?: number;
  term_name?: string;
  enable_grading?: boolean;
  grading_scale?: GradingScaleItem[] | null;
  is_published?: boolean;
  status?: string;
  evaluated_count?: number;
  total_students_count?: number;
  is_assigned_to_teacher?: boolean;
}

export interface ExamItem {
  exam_id: number;
  exam_name: string;
  subject_name: string;
  subject_type?: 'MAIN' | 'CO_SCHOLASTIC';
  exam_date: string;
  exam_type: string;
  max_marks: number;
  passing_marks: number;
  status: string;
  is_published?: boolean;
  academic_set_id: number;
  academic_year_id: number;
  term_id?: number;
  term_name?: string;
  enable_grading?: boolean;
  grading_scale?: GradingScaleItem[] | null;
  class_name?: string;
  section?: string;
  set_name?: string;
  teacher_id?: number;
  teacher_name?: string;
  evaluated_count?: number;
  total_students_count?: number;
  is_assigned_to_teacher?: boolean;
  subjects?: ExamSubjectItem[];
}

export interface StudentExamMarkItem {
  mark_id?: number;
  student_id: number;
  student_name?: string;
  roll_number?: string;
  roll_no?: string;
  admission_no?: string;
  student_code?: string;
  scored_marks: number;
  max_marks?: number;
  is_absent: boolean;
  grade?: string;
  remarks?: string;
}

export const resultService = {
  /**
   * Fetch exams for an academic year, set, or teacher
   */
  async getExams(params?: {
    academic_year_id?: number | string;
    academic_set_id?: number | string;
    teacher_id?: number | string;
    term_id?: number | string;
  }): Promise<ExamItem[]> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;

    const response = await api.get('/academic', {
      params: {
        action: 'GET_EXAMS',
        org_id: orgId,
        ...(params?.academic_year_id && { academic_year_id: params.academic_year_id }),
        ...(params?.academic_set_id && { academic_set_id: params.academic_set_id }),
        ...(params?.teacher_id && { teacher_id: params.teacher_id }),
        ...(params?.term_id && { term_id: params.term_id }),
      },
      headers: { org_id: String(orgId) },
    });

    const data = response.data?.data || [];
    return Array.isArray(data) ? data : [];
  },

  async getTerms(academicYearId?: number | string): Promise<AcademicTermItem[]> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;

    const response = await api.get('/academic', {
      params: {
        action: 'GET_TERMS',
        org_id: orgId,
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });

    const data = response.data?.data || [];
    return Array.isArray(data) ? data : [];
  },

  async getReportCards(
    studentId: number | string,
    academicYearId?: number | string
  ): Promise<ReportCardItem[]> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;

    const response = await api.get('/academic', {
      params: {
        action: 'GET_REPORT_CARDS',
        org_id: orgId,
        student_id: studentId,
        published_only: 'true',
        ...(academicYearId && { academic_year_id: academicYearId }),
      },
      headers: { org_id: String(orgId) },
    });

    const data = response.data?.data || [];
    return Array.isArray(data) ? data : [];
  },

  /**
   * Fetch student marks spreadsheet for an exam
   */
  async getExamMarks(examId: number | string): Promise<{
    marks: StudentExamMarkItem[];
    exam?: ExamItem;
  }> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;

    const response = await api.get('/academic', {
      params: {
        action: 'GET_EXAM_MARKS',
        exam_id: examId,
        org_id: orgId,
      },
      headers: { org_id: String(orgId) },
    });

    const body = response.data;
    return {
      marks: Array.isArray(body?.data) ? body.data : [],
      exam: body?.exam || null,
    };
  },

  /**
   * Save student marks for an exam
   */
  async saveStudentMarks(payload: {
    exam_id: number | string;
    teacher_id?: number | string;
    marks: Array<{
      student_id: number;
      scored_marks: number;
      is_absent?: boolean;
      grade?: string;
      remarks?: string;
    }>;
  }): Promise<any> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;
    const teacherId = payload.teacher_id || session?.teacher_id || session?.id;

    const response = await api.post(
      '/academic',
      {
        action: 'SAVE_STUDENT_MARKS',
        org_id: Number(orgId),
        exam_id: Number(payload.exam_id),
        teacher_id: teacherId ? Number(teacherId) : undefined,
        marks: payload.marks,
      },
      {
        headers: { org_id: String(orgId) },
      }
    );

    return response.data;
  },

  /**
   * Publish student marks for an exam
   */
  async publishExamMarks(
    examId: number | string,
    publishAllSubjects = true,
    academicSetId?: number | string,
    examName?: string
  ): Promise<any> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;

    const response = await api.post(
      '/academic',
      {
        action: 'PUBLISH_EXAM_MARKS',
        org_id: Number(orgId),
        exam_id: Number(examId),
        publish_all_subjects: publishAllSubjects,
        ...(academicSetId && { academic_set_id: Number(academicSetId) }),
        ...(examName && { exam_name: examName }),
      },
      {
        headers: { org_id: String(orgId) },
      }
    );

    return response.data;
  },

  /**
   * Create a new exam
   */
  async createExam(payload: {
    academic_year_id?: number;
    academic_set_id: number;
    subject_name: string;
    teacher_id?: number;
    exam_name: string;
    exam_type?: string;
    exam_date: string;
    max_marks?: number;
    passing_marks?: number;
    status?: string;
  }): Promise<any> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;

    const response = await api.post(
      '/academic',
      {
        action: 'CREATE_EXAM',
        org_id: Number(orgId),
        ...payload,
      },
      {
        headers: { org_id: String(orgId) },
      }
    );

    return response.data;
  },

  /**
   * Fetch results for a student (Parent Results View — Published Exams Only)
   */
  async getStudentResults(studentId: number | string, academicYearId?: number | string): Promise<{
    exams: Array<{
      exam_name: string;
      exam_date: string;
      term_id?: number;
      term_name?: string;
      enable_grading?: boolean;
      total_marks: number;
      scored_marks: number;
      percentage: number;
      grade: string;
      result_status: string;
      subjects: Array<{
        subject_name: string;
        subject_type?: 'MAIN' | 'CO_SCHOLASTIC';
        max_marks: number;
        passing_marks: number;
        scored_marks: number;
        is_absent: boolean;
        grade: string;
        result_status: string;
      }>;
    }>;
  }> {
    const session = await storage.getUserSession();
    const orgId = session?.org_id || APP_CONFIG.defaultOrgId;

    try {
      // 1. Direct call to GET_STUDENT_RESULTS from backend (backend already enforces published-only)
      const response = await api.get('/academic', {
        params: {
          action: 'GET_STUDENT_RESULTS',
          student_id: studentId,
          org_id: orgId,
          ...(academicYearId && { academic_year_id: academicYearId }),
        },
        headers: { org_id: String(orgId) },
      });

      const rows = response.data?.data;
      if (response.data?.success && Array.isArray(rows)) {
        const publishedRows = rows.filter(
          (r: any) =>
            r.is_published === undefined ||
            r.is_published === true ||
            r.status === 'PUBLISHED'
        );

        const grouped: Record<string, any> = {};
        publishedRows.forEach((item: any) => {
          const eName = item.exam_name || 'Examination';
          const groupKey = `${item.term_id || 0}_${eName}`;
          if (!grouped[groupKey]) {
            grouped[groupKey] = {
              exam_id: item.exam_id,
              exam_name: eName,
              exam_type: item.exam_type,
              exam_date: item.exam_date || '',
              term_id: item.term_id || undefined,
              term_name: item.term_name || undefined,
              enable_grading: Boolean(item.enable_grading),
              total_marks: 0,
              scored_marks: 0,
              all_passed: true,
              subjects: [],
            };
          }
          const isCoScholastic = item.subject_type === 'CO_SCHOLASTIC';
          const max = Number(item.max_marks) || 100;
          const pass = Number(item.passing_marks) || 35;
          const scored = Number(item.scored_marks) || 0;
          const isAbsent = Boolean(item.is_absent);
          const isPass = !isAbsent && scored >= pass;
          if (!isCoScholastic && !isPass) {
            grouped[groupKey].all_passed = false;
          }

          if (!isCoScholastic) {
            grouped[groupKey].total_marks += max;
            grouped[groupKey].scored_marks += isAbsent ? 0 : scored;
          }
          grouped[groupKey].subjects.push({
            subject_name: item.subject_name || 'Subject',
            subject_type: item.subject_type || 'MAIN',
            teacher_name: item.teacher_name || undefined,
            max_marks: max,
            passing_marks: pass,
            scored_marks: scored,
            is_absent: isAbsent,
            grade: item.grade || (isAbsent ? 'AB' : isPass ? 'A' : 'F'),
            result_status: item.result_status || (isAbsent ? 'Absent' : isPass ? 'Pass' : 'Fail'),
          });
        });

        const examResults = Object.values(grouped).map((g: any) => {
          const pct = g.total_marks > 0 ? Math.round((g.scored_marks / g.total_marks) * 100) : 0;
          return {
            exam_id: g.exam_id,
            exam_name: g.exam_name,
            exam_type: g.exam_type,
            exam_date: g.exam_date,
            term_id: g.term_id,
            term_name: g.term_name,
            enable_grading: g.enable_grading,
            total_marks: g.total_marks,
            scored_marks: g.scored_marks,
            percentage: pct,
            grade: pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 35 ? 'D' : 'F',
            result_status: g.all_passed ? 'Pass' : 'Fail',
            subjects: g.subjects,
          };
        });

        return { exams: examResults };
      }

      // 2. Fallback traversal restricted strictly to PUBLISHED exams
      const allExams = await this.getExams(academicYearId ? { academic_year_id: academicYearId } : undefined);
      const publishedExams = allExams.filter(
        (ex) => Boolean(ex.is_published) || ex.status === 'PUBLISHED'
      );
      const studentExamsList: any[] = [];

      for (const ex of publishedExams) {
        try {
          const marksData = await this.getExamMarks(ex.exam_id);
          const studentMark = marksData.marks.find((m) => Number(m.student_id) === Number(studentId));
          if (studentMark) {
            const maxM = Number(ex.max_marks || 100);
            const passM = Number(ex.passing_marks || 35);
            const scoredM = Number(studentMark.scored_marks || 0);
            const isAb = !!studentMark.is_absent;
            studentExamsList.push({
              exam_id: ex.exam_id,
              exam_name: ex.exam_name,
              term_id: ex.term_id,
              term_name: ex.term_name,
              enable_grading: ex.enable_grading,
              subject_name: ex.subject_name,
              subject_type: ex.subject_type || 'MAIN',
              exam_date: ex.exam_date,
              max_marks: maxM,
              passing_marks: passM,
              scored_marks: scoredM,
              is_absent: isAb,
              grade: studentMark.grade || (scoredM >= passM ? 'A' : 'F'),
              result_status: isAb ? 'Absent' : scoredM >= passM ? 'Pass' : 'Fail',
              remarks: studentMark.remarks,
            });
          }
        } catch {}
      }

      if (studentExamsList.length > 0) {
        const grouped: Record<string, any> = {};
        studentExamsList.forEach((item) => {
          const groupKey = `${item.term_id || 0}_${item.exam_name}`;
          if (!grouped[groupKey]) {
            grouped[groupKey] = {
              exam_name: item.exam_name,
              exam_date: item.exam_date,
              term_id: item.term_id,
              term_name: item.term_name,
              enable_grading: Boolean(item.enable_grading),
              total_marks: 0,
              scored_marks: 0,
              all_passed: true,
              subjects: [],
            };
          }
          const isCoScholastic = item.subject_type === 'CO_SCHOLASTIC';
          if (!isCoScholastic && item.result_status !== 'Pass') {
            grouped[groupKey].all_passed = false;
          }
          if (!isCoScholastic) {
            grouped[groupKey].total_marks += item.max_marks;
            grouped[groupKey].scored_marks += item.is_absent ? 0 : item.scored_marks;
          }
          grouped[groupKey].subjects.push({
            subject_name: item.subject_name,
            subject_type: item.subject_type,
            max_marks: item.max_marks,
            passing_marks: item.passing_marks,
            scored_marks: item.scored_marks,
            is_absent: item.is_absent,
            grade: item.grade,
            result_status: item.result_status,
          });
        });

        const examResults = Object.values(grouped).map((g: any) => {
          const pct = g.total_marks > 0 ? Math.round((g.scored_marks / g.total_marks) * 100) : 0;
          return {
            exam_name: g.exam_name,
            exam_date: g.exam_date,
            term_id: g.term_id,
            term_name: g.term_name,
            enable_grading: g.enable_grading,
            total_marks: g.total_marks,
            scored_marks: g.scored_marks,
            percentage: pct,
            grade: pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 35 ? 'D' : 'F',
            result_status: g.all_passed ? 'Pass' : 'Fail',
            subjects: g.subjects,
          };
        });

        return { exams: examResults };
      }
    } catch (e) {
      console.warn('[resultService.getStudentResults] Error:', e);
    }

    return { exams: [] };
  },
};

export default resultService;
