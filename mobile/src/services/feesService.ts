/**
 * File: src/services/feesService.ts
 * Description: API client for Parent & Teacher Fees Management on Mobile App.
 *              Strictly enforces org_id via Axios interceptor and explicit params.
 */

import { api } from './api';
import { storage } from '../storage';
import { APP_CONFIG } from '../constants';

export interface ClassFeeItem {
  fee_item_id?: number;
  fee_name: string;
  fee_category: string;
  amount: number;
  due_date?: string | null;
  notes?: string | null;
}

export interface FeeOrgBranding {
  org_id?: number;
  organization_name?: string;
  organization_logo_url?: string | null;
  logo_url?: string | null;
  address_line_1?: string | null;
  address_line_2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  phone_number?: string | null;
}

export interface ParentFeePaymentItem {
  payment_id: number;
  receipt_no: string;
  fee_item_id?: number | null;
  particulars?: string | null;
  payment_type: string;
  paid_amount: number;
  total_fee_snapshot?: number;
  balance_after_payment?: number;
  payment_date: string;
  payment_mode: string;
  transaction_ref?: string | null;
  receipt_s3_key?: string | null;
  receipt_url?: string | null;
  receipt_file_name?: string | null;
  remarks?: string | null;
  payment_status: string;
  created_at?: string;
}

export interface ParentStudentFeeData {
  student_id: number;
  student_code?: string;
  admission_number?: string;
  registration_no?: string;
  student_name: string;
  father_name?: string;
  academic_year_id?: number;
  year_name?: string;
  class_id?: number | null;
  class_name: string;
  section: string;
  total_fees: number;
  paid_amount: number;
  balance_amount: number;
  payment_status: 'Paid' | 'Partial' | 'Pending' | 'Overdue' | 'Unassigned' | string;
  due_date?: string | null;
  organization?: FeeOrgBranding | null;
  fee_items?: ClassFeeItem[];
  fee_breakdown?: {
    tuition_fee?: number;
    admission_fee?: number;
    exam_fee?: number;
    transport_fee?: number;
    other_fee?: number;
  };
  payment_history: ParentFeePaymentItem[];
  uploaded_slips: Array<{
    payment_id: number;
    receipt_no: string;
    payment_date: string;
    receipt_url: string;
    receipt_file_name?: string | null;
    paid_amount: number;
  }>;
}

const extractFeeItems = (item: any): ClassFeeItem[] => {
  const candidates = Array.isArray(item.fee_items)
    ? item.fee_items
    : Array.isArray(item.fee_structure?.fee_items)
    ? item.fee_structure.fee_items
    : Array.isArray(item.fee_structure?.fee_breakdown)
    ? item.fee_structure.fee_breakdown
    : [];

  return candidates
    .filter((it: any) => it && (it.fee_name || it.name))
    .map((it: any) => ({
      fee_item_id: it.fee_item_id ? Number(it.fee_item_id) : undefined,
      fee_name: it.fee_name || it.name || 'Fee Item',
      fee_category: it.fee_category || 'OTHER',
      amount: Number(it.amount || 0),
      due_date: it.due_date || null,
      notes: it.notes || null,
    }));
};

const normalizeStudentFee = (item: any): ParentStudentFeeData => {
  const history: ParentFeePaymentItem[] = Array.isArray(item.payment_history)
    ? item.payment_history
    : Array.isArray(item.payments)
    ? item.payments
    : [];

  const uploadedSlips = Array.isArray(item.uploaded_slips)
    ? item.uploaded_slips
    : history
        .filter((p) => Boolean(p.receipt_url))
        .map((p) => ({
          payment_id: p.payment_id,
          receipt_no: p.receipt_no,
          payment_date: p.payment_date,
          receipt_url: String(p.receipt_url),
          receipt_file_name: p.receipt_file_name || 'Fee Receipt',
          paid_amount: Number(p.paid_amount || 0),
        }));

  return {
    student_id: Number(item.student_id),
    student_code: item.student_code,
    admission_number: item.admission_number || item.registration_no,
    registration_no: item.registration_no,
    student_name: item.student_name || 'Student',
    father_name: item.father_name,
    academic_year_id: item.academic_year_id ? Number(item.academic_year_id) : undefined,
    year_name: item.year_name,
    class_id: item.class_id ? Number(item.class_id) : null,
    class_name: item.class_name || 'Class',
    section: item.section || '',
    total_fees: Number(item.total_fees || 0),
    paid_amount: Number(item.paid_amount || 0),
    balance_amount: Number(item.balance_amount || 0),
    payment_status: item.payment_status || 'Pending',
    due_date: item.due_date || null,
    organization: item.organization || null,
    fee_items: extractFeeItems(item),
    fee_breakdown: item.fee_structure || item.fee_breakdown || undefined,
    payment_history: history.map((p) => ({
      ...p,
      particulars: p.particulars || p.remarks || String(p.payment_type || 'Tuition Fee').replace(/_/g, ' '),
      paid_amount: Number(p.paid_amount || 0),
      total_fee_snapshot: Number(p.total_fee_snapshot || 0),
      balance_after_payment: Number(p.balance_after_payment || 0),
    })),
    uploaded_slips: uploadedSlips,
  };
};

export const feesService = {
  async getParentStudentFees(params?: {
    studentId?: number | string;
    academicYearId?: number;
  }): Promise<{
    success: boolean;
    academic_year_id?: number;
    year_name?: string;
    students: ParentStudentFeeData[];
  }> {
    const session = await storage.getUserSession<any>();
    const orgId = Number(session?.org_id || APP_CONFIG.defaultOrgId || 1001);
    const parentId = session?.parent_id || session?.user_id || session?.id;
    const phone = session?.phone_number || session?.mobile;

    const response = await api.get('/fees', {
      params: {
        action: 'GET_PARENT_STUDENT_FEES',
        org_id: orgId,
        ...(parentId ? { parent_id: parentId } : {}),
        ...(phone ? { phone } : {}),
        ...(params?.studentId ? { student_id: params.studentId } : {}),
        ...(params?.academicYearId ? { academic_year_id: params.academicYearId } : {}),
      },
      headers: {
        org_id: String(orgId),
      },
    });

    const raw = response.data || {};
    const list = Array.isArray(raw.data) ? raw.data.map(normalizeStudentFee) : [];

    return {
      success: Boolean(raw.success),
      academic_year_id: raw.academic_year_id ? Number(raw.academic_year_id) : undefined,
      year_name: raw.year_name,
      students: list,
    };
  },

  async getTeacherClassFees(params: {
    academicYearId?: number;
    classId?: number | string;
    section?: string;
    search?: string;
  }): Promise<{
    success: boolean;
    summary?: any;
    students: ParentStudentFeeData[];
  }> {
    const session = await storage.getUserSession<any>();
    const orgId = Number(session?.org_id || APP_CONFIG.defaultOrgId || 1001);

    const response = await api.get('/fees', {
      params: {
        action: 'GET_STUDENT_FEES',
        org_id: orgId,
        ...(params.academicYearId ? { academic_year_id: params.academicYearId } : {}),
        ...(params.classId ? { class_id: params.classId } : {}),
        ...(params.section ? { section: params.section } : {}),
        ...(params.search ? { search: params.search } : {}),
        page: 1,
        limit: 200,
      },
      headers: {
        org_id: String(orgId),
      },
    });

    const raw = response.data || {};
    const list = Array.isArray(raw.data) ? raw.data.map(normalizeStudentFee) : [];
    return {
      success: Boolean(raw.success),
      summary: raw.summary,
      students: list,
    };
  },

  async getStudentFeeHistory(
    studentId: number | string,
    academicYearId?: number
  ): Promise<ParentStudentFeeData | null> {
    const session = await storage.getUserSession<any>();
    const orgId = Number(session?.org_id || APP_CONFIG.defaultOrgId || 1001);

    const response = await api.get('/fees', {
      params: {
        action: 'GET_STUDENT_FEE_HISTORY',
        org_id: orgId,
        student_id: studentId,
        ...(academicYearId ? { academic_year_id: academicYearId } : {}),
      },
      headers: {
        org_id: String(orgId),
      },
    });

    const raw = response.data || {};
    if (raw.success && raw.data) {
      return normalizeStudentFee(raw.data);
    }
    return null;
  },
};

export default feesService;
