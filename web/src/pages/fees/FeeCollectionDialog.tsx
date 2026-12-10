/**
 * File: src/pages/fees/FeeCollectionDialog.tsx
 * Description: Fee Collection Dialog supporting Student selection, Payment Type
 *              (Full, Half, Quarterly, Custom), Paid Amount, Receipt Slip upload, and submit.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Grid,
  TextField,
  MenuItem,
  Button,
  Typography,
  Paper,
  Chip,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  Payment as PaymentIcon,
  CloudUpload as UploadIcon,
  CheckCircle as CheckIcon,
} from '@mui/icons-material';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import { feesApi } from '../../api/feesApi';
import { ClassFeeItem, FeePaymentType, StudentFeeRecord } from '../../types/fees';
import { FeeReceiptPayload } from '../../utils/feeReceiptTemplate';
import { sessionService } from '../../utils/sessionService';

interface FeeCollectionDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onReceiptGenerated?: (receipt: FeeReceiptPayload) => void;
  students: StudentFeeRecord[];
  academicYearId: number;
  initialStudent?: StudentFeeRecord | null;
}

const PAYMENT_TYPE_OPTIONS: Array<{ value: FeePaymentType; label: string }> = [
  { value: 'FULL_PAYMENT', label: 'Full Payment' },
  { value: 'HALF_PAYMENT', label: 'Half Payment' },
  { value: 'QUARTERLY_PAYMENT', label: 'Quarterly Payment' },
  { value: 'CUSTOM_AMOUNT', label: 'Custom Amount' },
];

const PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'ONLINE'];

export const FeeCollectionDialog: React.FC<FeeCollectionDialogProps> = ({
  open,
  onClose,
  onSuccess,
  onReceiptGenerated,
  students,
  academicYearId,
  initialStudent,
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<number>(0);
  const [classFeeItems, setClassFeeItems] = useState<ClassFeeItem[]>([]);
  const [selectedFeeItemId, setSelectedFeeItemId] = useState<number | ''>('');
  const [particulars, setParticulars] = useState<string>('');
  const [paymentType, setPaymentType] = useState<FeePaymentType>('FULL_PAYMENT');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(dayjs().format('YYYY-MM-DD'));
  const [paymentMode, setPaymentMode] = useState<string>('CASH');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedStudent = useMemo(
    () => students.find((s) => Number(s.student_id) === Number(selectedStudentId)) || null,
    [students, selectedStudentId]
  );

  useEffect(() => {
    if (!open || !selectedStudent?.class_id) {
      setClassFeeItems([]);
      return;
    }
    const presetItems = Array.isArray(selectedStudent.fee_items) ? selectedStudent.fee_items : [];
    if (presetItems.length > 0) {
      setClassFeeItems(presetItems);
      return;
    }
    feesApi
      .getClassFeeItems(selectedStudent.academic_year_id || academicYearId, selectedStudent.class_id)
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) {
          setClassFeeItems(res.data);
        } else {
          setClassFeeItems([]);
        }
      })
      .catch(() => setClassFeeItems([]));
  }, [open, selectedStudent, academicYearId]);

  const computeSuggestedAmount = (student: StudentFeeRecord | null, type: FeePaymentType): string => {
    if (!student) return '';
    const total = Number(student.total_fees || 0);
    const balance = Number(student.balance_amount || 0);
    if (balance <= 0 && total <= 0) return '';

    if (type === 'FULL_PAYMENT') {
      return String(balance > 0 ? balance : total);
    }
    if (type === 'HALF_PAYMENT') {
      const half = Math.round((total / 2) * 100) / 100;
      return String(balance > 0 ? Math.min(half, balance) : half);
    }
    if (type === 'QUARTERLY_PAYMENT') {
      const quarter = Math.round((total / 4) * 100) / 100;
      return String(balance > 0 ? Math.min(quarter, balance) : quarter);
    }
    return '';
  };

  useEffect(() => {
    if (open) {
      const target = initialStudent || students[0] || null;
      const sid = target?.student_id || 0;
      setSelectedStudentId(sid);
      setSelectedFeeItemId('');
      setParticulars('');
      setPaymentType('FULL_PAYMENT');
      setPaidAmount(computeSuggestedAmount(target, 'FULL_PAYMENT'));
      setPaymentDate(dayjs().format('YYYY-MM-DD'));
      setPaymentMode('CASH');
      setTransactionRef('');
      setRemarks('');
      setReceiptFile(null);
    }
  }, [open, initialStudent, students]);

  const handleStudentChange = (studentId: number) => {
    setSelectedStudentId(studentId);
    setSelectedFeeItemId('');
    setParticulars('');
    const st = students.find((s) => Number(s.student_id) === Number(studentId)) || null;
    if (paymentType !== 'CUSTOM_AMOUNT') {
      setPaidAmount(computeSuggestedAmount(st, paymentType));
    }
  };

  const handleFeeItemChange = (feeItemIdVal: number | '') => {
    setSelectedFeeItemId(feeItemIdVal);
    if (feeItemIdVal === '') return;
    const item = classFeeItems.find((i) => Number(i.fee_item_id) === Number(feeItemIdVal));
    if (item) {
      setParticulars(item.fee_name);
      const balance = Number(selectedStudent?.balance_amount || 0);
      const itemAmt = Number(item.amount || 0);
      if (itemAmt > 0) {
        const capped = balance > 0 ? Math.min(itemAmt, balance) : itemAmt;
        setPaidAmount(String(capped));
        setPaymentType(capped === balance && balance > 0 ? 'FULL_PAYMENT' : 'CUSTOM_AMOUNT');
      }
    }
  };

  const handlePaymentTypeChange = (nextType: FeePaymentType) => {
    setPaymentType(nextType);
    if (nextType !== 'CUSTOM_AMOUNT') {
      setPaidAmount(computeSuggestedAmount(selectedStudent, nextType));
    }
  };

  const handleSubmit = async () => {
    if (!selectedStudentId) {
      toast.error('Please select a student.');
      return;
    }
    const amt = Number(paidAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.error('Please enter a valid paid amount greater than 0.');
      return;
    }
    if (selectedStudent && selectedStudent.total_fees > 0 && amt > selectedStudent.balance_amount) {
      toast.error(`Paid amount cannot exceed remaining balance (₹${selectedStudent.balance_amount.toLocaleString('en-IN')}).`);
      return;
    }

    setSubmitting(true);
    try {
      let receiptPayload: { receipt_s3_key?: string; receipt_url?: string; receipt_file_name?: string } = {};

      if (receiptFile) {
        try {
          const uploaded = await feesApi.uploadReceiptSlip(selectedStudentId, receiptFile);
          receiptPayload = {
            receipt_s3_key: uploaded.s3_key,
            receipt_url: uploaded.file_url,
            receipt_file_name: uploaded.file_name,
          };
        } catch (uploadErr: any) {
          console.warn('[FeeCollectionDialog] Presigned upload failed, storing data URL fallback:', uploadErr);
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.readAsDataURL(receiptFile);
          });
          receiptPayload = {
            receipt_url: dataUrl,
            receipt_file_name: receiptFile.name,
          };
        }
      }

      const resolvedParticulars =
        particulars.trim() ||
        remarks.trim() ||
        paymentType.replace(/_/g, ' ');

      const res = await feesApi.collectFee({
        student_id: selectedStudentId,
        academic_year_id: selectedStudent?.academic_year_id || academicYearId,
        payment_type: paymentType,
        paid_amount: amt,
        payment_date: paymentDate,
        payment_mode: paymentMode,
        transaction_ref: transactionRef || undefined,
        ...(selectedFeeItemId ? { fee_item_id: Number(selectedFeeItemId) } : {}),
        particulars: resolvedParticulars,
        remarks: remarks || undefined,
        ...receiptPayload,
      });

      if (res?.success) {
        toast.success(res.message || 'Fee payment recorded successfully.');
        if (onReceiptGenerated && res.data) {
          const cachedOrg = sessionService.getOrganization();
          onReceiptGenerated({
            receipt_no: res.data.receipt_no || String(res.data.payment_id || Date.now()),
            student_name: res.data.student_name || selectedStudent?.student_name || '',
            father_name: res.data.father_name || selectedStudent?.father_name,
            admission_number: res.data.admission_number || selectedStudent?.admission_number,
            class_name: res.data.class_name || selectedStudent?.class_name || '',
            section: res.data.section || selectedStudent?.section,
            year_name: res.data.year_name || selectedStudent?.year_name,
            payment_date: res.data.payment_date || paymentDate,
            payment_mode: res.data.payment_mode || paymentMode,
            particulars: res.data.particulars || resolvedParticulars,
            paid_amount: Number(res.data.paid_amount ?? amt),
            balance_amount: Number(res.data.balance_amount ?? Math.max((selectedStudent?.balance_amount || 0) - amt, 0)),
            organization: cachedOrg || undefined,
          });
        }
        onSuccess();
        onClose();
      } else {
        toast.error(res?.message || 'Failed to record fee payment.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to record fee payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
        <PaymentIcon color="primary" /> Collect Student Fee
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.2, pt: 0.5 }}>
          <TextField
            select
            fullWidth
            size="small"
            required
            label="Select Active Student"
            value={selectedStudentId || ''}
            onChange={(e) => handleStudentChange(Number(e.target.value))}
          >
            {students.map((st) => (
              <MenuItem key={st.student_id} value={st.student_id}>
                {st.student_name} ({st.admission_number}) — {st.class_name} {st.section ? `- ${st.section}` : ''}
              </MenuItem>
            ))}
          </TextField>

          {selectedStudent && (
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  {selectedStudent.class_name} {selectedStudent.section ? `• Section ${selectedStudent.section}` : ''}
                </Typography>
                <Chip label={selectedStudent.payment_status} size="small" color={selectedStudent.payment_status === 'Paid' ? 'success' : 'warning'} />
              </Box>
              <Grid container spacing={1}>
                <Grid item xs={4}>
                  <Typography variant="caption" color="text.secondary">Total Fees</Typography>
                  <Typography variant="body2" fontWeight={800}>₹{Number(selectedStudent.total_fees || 0).toLocaleString('en-IN')}</Typography>
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="caption" color="text.secondary">Paid</Typography>
                  <Typography variant="body2" fontWeight={800} color="success.main">₹{Number(selectedStudent.paid_amount || 0).toLocaleString('en-IN')}</Typography>
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="caption" color="text.secondary">Balance</Typography>
                  <Typography variant="body2" fontWeight={800} color="error.main">₹{Number(selectedStudent.balance_amount || 0).toLocaleString('en-IN')}</Typography>
                </Grid>
              </Grid>
            </Paper>
          )}

          {selectedStudent && Number(selectedStudent.total_fees || 0) <= 0 && (
            <Alert severity="warning" sx={{ borderRadius: 2 }}>
              No Class Fee Structure is configured for {selectedStudent.class_name} yet. You can still collect a custom fee or configure the Class Fee Structure first.
            </Alert>
          )}

          <Grid container spacing={2}>
            {classFeeItems.length > 0 && (
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Select Configured Fee Item"
                  value={selectedFeeItemId}
                  onChange={(e) => handleFeeItemChange(e.target.value === '' ? '' : Number(e.target.value))}
                >
                  <MenuItem value="">-- Custom / Overall Payment --</MenuItem>
                  {classFeeItems.map((item, idx) => (
                    <MenuItem key={item.fee_item_id || idx} value={item.fee_item_id || ''}>
                      {item.fee_name} (₹{Number(item.amount || 0).toLocaleString('en-IN')})
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
            )}

            <Grid item xs={12} sm={classFeeItems.length > 0 ? 6 : 12}>
              <TextField
                fullWidth
                size="small"
                label="Receipt Particulars"
                placeholder="e.g. 1st Installment, Tuition Fee"
                value={particulars}
                onChange={(e) => setParticulars(e.target.value)}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                select
                fullWidth
                size="small"
                required
                label="Payment Type"
                value={paymentType}
                onChange={(e) => handlePaymentTypeChange(e.target.value as FeePaymentType)}
              >
                {PAYMENT_TYPE_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                required
                type="number"
                label="Paid Amount (₹)"
                value={paidAmount}
                onChange={(e) => {
                  setPaidAmount(e.target.value);
                  if (paymentType !== 'CUSTOM_AMOUNT') {
                    setPaymentType('CUSTOM_AMOUNT');
                  }
                }}
                inputProps={{ min: 1, step: '0.01' }}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Payment Date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <TextField
                select
                fullWidth
                size="small"
                label="Payment Mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
              >
                {PAYMENT_MODES.map((m) => (
                  <MenuItem key={m} value={m}>
                    {m.replace('_', ' ')}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                size="small"
                label="Transaction / Reference No (Optional)"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g. UPI-98451234 or CHQ-0012"
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Payment Remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Term 1 tuition fee received"
              />
            </Grid>

            <Grid item xs={12}>
              <Button
                variant="outlined"
                component="label"
                fullWidth
                startIcon={receiptFile ? <CheckIcon color="success" /> : <UploadIcon />}
                sx={{ py: 1.2, borderStyle: 'dashed', borderRadius: 2 }}
              >
                {receiptFile
                  ? `Selected Slip: ${receiptFile.name}`
                  : 'Upload Fee Payment Slip / Receipt (JPG, PNG, PDF)'}
                <input
                  type="file"
                  hidden
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (f.size > 5 * 1024 * 1024) {
                        toast.error('Receipt file must be under 5MB.');
                        return;
                      }
                      setReceiptFile(f);
                    }
                  }}
                />
              </Button>
            </Grid>
          </Grid>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={submitting}>Cancel</Button>
        <Button
          variant="contained"
          color="success"
          onClick={handleSubmit}
          disabled={submitting || !selectedStudentId}
          startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <PaymentIcon />}
        >
          {submitting ? 'Submitting...' : 'Submit Payment'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default FeeCollectionDialog;
