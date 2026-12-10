/**
 * File: src/api/feesApi.ts
 * Description: API client for Fees Management Module (Web Admin).
 *              Enforces multi-tenant org_id across all calls.
 */

import axiosInstance from './axios';
import { documentApi } from './documentApi';
import { DEFAULT_ORG_ID } from '../constants';
import { sessionService } from '../utils/sessionService';
import { store } from '../redux/store';
import {
  FeeStructure,
  ClassFeeItem,
  StudentFeeRecord,
  FeeDashboardSummary,
  StudentFeeHistory,
  FeeReminderSchedule,
  FeePaymentType,
} from '../types/fees';

const getOrgId = (): number => {
  try {
    const state = store.getState();
    return Number(sessionService.getOrgId() || state.auth.user?.orgId || DEFAULT_ORG_ID || 1001);
  } catch {
    return Number(DEFAULT_ORG_ID || 1001);
  }
};

export interface StudentFeesListResponse {
  success: boolean;
  message?: string;
  academic_year_id?: number;
  year_name?: string;
  summary?: FeeDashboardSummary;
  data: StudentFeeRecord[];
  pagination?: {
    total_records: number;
    page: number;
    limit: number;
    total_pages: number;
  };
}

export const feesApi = {
  // ── Fee Structures ────────────────────────────────────────────────────────
  async getFeeStructures(academicYearId?: number, classId?: number): Promise<{ success: boolean; data: FeeStructure[]; academic_year_id?: number; year_name?: string }> {
    const org_id = getOrgId();
    const res = await axiosInstance.get('/fees', {
      params: {
        action: 'GET_FEE_STRUCTURES',
        org_id,
        ...(academicYearId ? { academic_year_id: academicYearId } : {}),
        ...(classId ? { class_id: classId } : {}),
      },
      headers: { org_id: String(org_id) },
    });
    return res.data;
  },

  async saveFeeStructure(payload: {
    academic_year_id: number;
    class_id: number;
    total_fee: number;
    tuition_fee?: number;
    admission_fee?: number;
    exam_fee?: number;
    transport_fee?: number;
    other_fee?: number;
    fee_items?: Array<{
      fee_item_id?: number;
      fee_name: string;
      fee_category: string;
      amount: number;
      due_date?: string;
      notes?: string;
    }>;
    due_date?: string;
    description?: string;
    status?: string;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'SAVE_FEE_STRUCTURE', org_id, ...payload },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  async getClassFeeItems(academicYearId?: number, classId?: number): Promise<{ success: boolean; data: ClassFeeItem[]; academic_year_id?: number; year_name?: string }> {
    const org_id = getOrgId();
    const res = await axiosInstance.get('/fees', {
      params: {
        action: 'GET_CLASS_FEE_ITEMS',
        org_id,
        ...(academicYearId ? { academic_year_id: academicYearId } : {}),
        ...(classId ? { class_id: classId } : {}),
      },
      headers: { org_id: String(org_id) },
    });
    return res.data;
  },

  async saveClassFeeItem(payload: {
    fee_item_id?: number;
    academic_year_id: number;
    class_id: number;
    fee_name: string;
    fee_category: string;
    amount: number;
    due_date?: string;
    notes?: string;
    status?: string;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'SAVE_CLASS_FEE_ITEM', org_id, ...payload },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  async deleteClassFeeItem(fee_item_id: number): Promise<{ success: boolean; message: string }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'DELETE_CLASS_FEE_ITEM', org_id, fee_item_id },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  async assignClassFees(payload: {
    academic_year_id: number;
    class_id: number;
    notes?: string;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'ASSIGN_CLASS_FEES', org_id, ...payload },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  async assignStudentFee(payload: {
    academic_year_id: number;
    class_id: number;
    student_id: number;
    assigned_amount?: number;
    discount_amount?: number;
    notes?: string;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'ASSIGN_STUDENT_FEE', org_id, ...payload },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  async deleteFeeStructure(fee_structure_id: number): Promise<{ success: boolean; message: string }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'DELETE_FEE_STRUCTURE', org_id, fee_structure_id },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  // ── Student Fees Listing & History ────────────────────────────────────────
  async getStudentFees(params: {
    academic_year_id?: number;
    class_id?: number | string;
    section?: string;
    student_id?: number | string;
    payment_status?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<StudentFeesListResponse> {
    const org_id = getOrgId();
    const res = await axiosInstance.get<StudentFeesListResponse>('/fees', {
      params: {
        action: 'GET_STUDENT_FEES',
        org_id,
        ...params,
      },
      headers: { org_id: String(org_id) },
    });
    return res.data;
  },

  async getStudentFeeHistory(studentId: number, academicYearId?: number): Promise<{ success: boolean; data: StudentFeeHistory }> {
    const org_id = getOrgId();
    const res = await axiosInstance.get('/fees', {
      params: {
        action: 'GET_STUDENT_FEE_HISTORY',
        org_id,
        student_id: studentId,
        ...(academicYearId ? { academic_year_id: academicYearId } : {}),
      },
      headers: { org_id: String(org_id) },
    });
    return res.data;
  },

  // ── Fee Collection & Receipt Upload ───────────────────────────────────────
  async uploadReceiptSlip(studentId: number, file: File): Promise<{ s3_key: string; file_url: string; file_name: string }> {
    const org_id = getOrgId();
    let presignedRes: any;
    try {
      presignedRes = await documentApi.getPresignedUrl({
        org_id,
        module: 'FEE' as any,
        entity_id: studentId,
        file_name: file.name,
        content_type: file.type || 'application/pdf',
      });
    } catch {
      presignedRes = await documentApi.getPresignedUrl({
        org_id,
        module: 'STUDENT',
        entity_id: studentId,
        file_name: `fee_receipt_${file.name}`,
        content_type: file.type || 'application/pdf',
      });
    }

    if (!presignedRes?.success || !presignedRes?.data?.uploadUrl) {
      throw new Error(presignedRes?.message || 'Failed to get receipt upload URL.');
    }

    await documentApi.uploadToS3(presignedRes.data.uploadUrl, file);

    return {
      s3_key: presignedRes.data.s3Key,
      file_url: presignedRes.data.fileUrl || `https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/${presignedRes.data.s3Key}`,
      file_name: file.name,
    };
  },

  async collectFee(payload: {
    student_id: number;
    academic_year_id: number;
    payment_type: FeePaymentType;
    paid_amount: number;
    payment_date?: string;
    payment_mode?: string;
    transaction_ref?: string;
    fee_item_id?: number;
    particulars?: string;
    receipt_s3_key?: string;
    receipt_url?: string;
    receipt_file_name?: string;
    remarks?: string;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'COLLECT_FEE', org_id, ...payload },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  // ── Fee Reminder Notifications ────────────────────────────────────────────
  async getFeeReminders(academicYearId?: number): Promise<{ success: boolean; data: FeeReminderSchedule[] }> {
    const org_id = getOrgId();
    const res = await axiosInstance.get('/fees', {
      params: {
        action: 'GET_FEE_REMINDERS',
        org_id,
        ...(academicYearId ? { academic_year_id: academicYearId } : {}),
      },
      headers: { org_id: String(org_id) },
    });
    return res.data;
  },

  async sendFeeReminder(payload: {
    academic_year_id: number;
    target_type: 'CLASS' | 'STUDENT' | 'ALL';
    class_id?: number | null;
    student_ids?: number[];
    due_date: string;
    reminder_date: string;
    title: string;
    message: string;
    send_immediately?: boolean;
  }): Promise<{ success: boolean; message: string; data?: any }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      { action: 'SEND_FEE_REMINDER', org_id, ...payload },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },

  async triggerReminder(reminder: FeeReminderSchedule): Promise<{ success: boolean; message: string; data?: any }> {
    const org_id = getOrgId();
    const res = await axiosInstance.post(
      '/fees',
      {
        action: 'TRIGGER_FEE_REMINDER',
        org_id,
        reminder_id: reminder.reminder_id,
        academic_year_id: reminder.academic_year_id,
        target_type: reminder.target_type,
        class_id: reminder.class_id,
        student_ids: reminder.student_ids,
        due_date: reminder.due_date,
        reminder_date: reminder.reminder_date,
        title: reminder.title,
        message: reminder.message,
      },
      { headers: { org_id: String(org_id) } }
    );
    return res.data;
  },
};

export default feesApi;
