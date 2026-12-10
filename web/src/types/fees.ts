/**
 * File: src/types/fees.ts
 * Description: TypeScript interfaces for Fees Management Module.
 */

export type FeePaymentType =
  | 'FULL_PAYMENT'
  | 'HALF_PAYMENT'
  | 'QUARTERLY_PAYMENT'
  | 'CUSTOM_AMOUNT';

export interface ClassFeeItem {
  fee_item_id?: number;
  org_id?: number;
  fee_structure_id?: number;
  academic_year_id: number;
  year_name?: string;
  class_id: number;
  class_name?: string;
  fee_name: string;
  fee_category: string;
  amount: number;
  due_date?: string | null;
  notes?: string | null;
  status?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface FeeOrganizationBranding {
  org_id?: number | string;
  organization_name?: string;
  organization_logo_url?: string | null;
  logo_url?: string | null;
  school_image_url?: string | null;
  affiliation_name?: string | null;
  affiliation_number?: string | null;
  address_line_1?: string | null;
  address_line_2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  phone_number?: string | null;
  email?: string | null;
}

export interface FeeStructure {
  fee_structure_id: number;
  org_id: number;
  academic_year_id: number;
  year_name?: string;
  class_id: number;
  class_name?: string;
  class_code?: string;
  total_fee: number;
  tuition_fee: number;
  admission_fee: number;
  exam_fee: number;
  transport_fee: number;
  other_fee: number;
  fee_breakdown?: Array<{ fee_item_id?: number; fee_name?: string; name?: string; fee_category?: string; amount: number; due_date?: string | null; notes?: string | null }>;
  fee_items?: ClassFeeItem[];
  due_date?: string | null;
  description?: string | null;
  status: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StudentFeeRecord {
  student_id: number;
  org_id: number;
  student_code: string;
  registration_no: string;
  admission_number: string;
  student_name: string;
  father_name?: string;
  father_mobile?: string;
  student_photo?: string;
  roll_no?: string;
  academic_year_id: number;
  year_name?: string;
  class_id: number | null;
  class_name: string;
  section: string;
  fee_structure_id?: number | null;
  assignment_id?: number | null;
  discount_amount?: number;
  fee_items?: ClassFeeItem[];
  total_fees: number;
  paid_amount: number;
  balance_amount: number;
  due_date?: string | null;
  payment_count?: number;
  last_payment_date?: string | null;
  payment_status: 'Paid' | 'Partial' | 'Pending' | 'Overdue' | 'Unassigned' | string;
}

export interface FeeDashboardSummary {
  total_students: number;
  total_expected: number;
  total_collected: number;
  total_balance: number;
  paid_count: number;
  partial_count: number;
  pending_count: number;
  overdue_count: number;
  unassigned_count: number;
}

export interface FeePaymentItem {
  payment_id: number;
  receipt_no: string;
  academic_year_id?: number;
  class_id?: number;
  class_name?: string;
  payment_type: FeePaymentType | string;
  paid_amount: number;
  total_fee_snapshot: number;
  balance_after_payment: number;
  payment_date: string;
  payment_mode: string;
  transaction_ref?: string | null;
  receipt_s3_key?: string | null;
  receipt_url?: string | null;
  receipt_file_name?: string | null;
  fee_item_id?: number | null;
  particulars?: string | null;
  remarks?: string | null;
  payment_status: string;
  created_by?: number;
  created_at?: string;
}

export interface FeePaymentAuditItem {
  audit_id: number;
  payment_id?: number | null;
  action_type: string;
  amount: number;
  previous_paid_total: number;
  new_paid_total: number;
  balance_after: number;
  remarks?: string | null;
  metadata?: any;
  performed_by?: number;
  performed_at: string;
}

export interface StudentFeeHistory {
  student_id: number;
  org_id: number;
  student_code: string;
  registration_no: string;
  admission_number: string;
  student_name: string;
  father_name?: string;
  father_mobile?: string;
  student_photo?: string;
  roll_no?: string;
  academic_year_id: number;
  year_name?: string;
  class_id?: number | null;
  class_name: string;
  section: string;
  fee_structure_id?: number | null;
  due_date?: string | null;
  total_fees: number;
  total_paid: number;
  paid_amount: number;
  balance_fees: number;
  balance_amount: number;
  payment_status: string;
  fee_structure?: Partial<FeeStructure> | null;
  organization?: FeeOrganizationBranding | null;
  payments: FeePaymentItem[];
  audit_history: FeePaymentAuditItem[];
}

export interface FeeReminderSchedule {
  reminder_id: number;
  org_id: number;
  academic_year_id: number;
  year_name?: string;
  target_type: 'CLASS' | 'STUDENT' | 'ALL';
  class_id?: number | null;
  class_name?: string | null;
  student_ids: number[];
  due_date: string;
  reminder_date: string;
  title: string;
  message: string;
  status: 'SCHEDULED' | 'SENT' | 'PARTIAL' | 'FAILED' | string;
  notified_students_count: number;
  notified_parents_count: number;
  last_triggered_at?: string | null;
  created_at?: string;
}
