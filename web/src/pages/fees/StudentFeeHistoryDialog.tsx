/**
 * File: src/pages/fees/StudentFeeHistoryDialog.tsx
 * Description: Displays complete payment summary (Total Fees, Total Paid, Balance),
 *              Payment History, Uploaded Fee Slips, Payment Dates, Remarks, and Audit History.
 */

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Grid,
  Typography,
  Button,
  Chip,
  Paper,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  CircularProgress,
  Tabs,
  Tab,
  alpha,
} from '@mui/material';
import {
  ReceiptLong as ReceiptIcon,
  OpenInNew as OpenIcon,
  History as HistoryIcon,
  Security as AuditIcon,
  Print as PrintIcon,
} from '@mui/icons-material';
import dayjs from 'dayjs';
import { feesApi } from '../../api/feesApi';
import { StudentFeeHistory } from '../../types/fees';
import StatusChip from '../../components/common/StatusChip';
import FeeReceiptDialog from '../../components/fees/FeeReceiptDialog';
import { FeeReceiptPayload, mapPaymentToReceiptPayload } from '../../utils/feeReceiptTemplate';
import { sessionService } from '../../utils/sessionService';

interface StudentFeeHistoryDialogProps {
  open: boolean;
  onClose: () => void;
  studentId: number | null;
  academicYearId?: number;
}

export const StudentFeeHistoryDialog: React.FC<StudentFeeHistoryDialogProps> = ({
  open,
  onClose,
  studentId,
  academicYearId,
}) => {
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<StudentFeeHistory | null>(null);
  const [tab, setTab] = useState(0);
  const [receiptPreview, setReceiptPreview] = useState<FeeReceiptPayload | null>(null);

  useEffect(() => {
    if (open && studentId) {
      setLoading(true);
      setTab(0);
      feesApi
        .getStudentFeeHistory(studentId, academicYearId)
        .then((res) => {
          if (res?.success && res.data) {
            setHistory(res.data);
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    } else if (!open) {
      setHistory(null);
    }
  }, [open, studentId, academicYearId]);

  const resolveSlipUrl = (s3Key?: string | null, url?: string | null) => {
    if (url) return url;
    if (!s3Key) return '';
    if (s3Key.startsWith('http')) return s3Key;
    return `https://school-erp-documents-prod.s3.ap-south-1.amazonaws.com/${s3Key}`;
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
        <ReceiptIcon color="primary" /> Student Fee & Payment History
      </DialogTitle>
      <DialogContent dividers>
        {loading ? (
          <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress />
          </Box>
        ) : !history ? (
          <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 4 }}>
            Unable to load student fee history.
          </Typography>
        ) : (
          <Box>
            {/* Student Header */}
            <Paper variant="outlined" sx={{ p: 2, mb: 2.5, borderRadius: 2, bgcolor: '#F8FAFC' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <Box>
                  <Typography variant="h6" fontWeight={800}>
                    {history.student_name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Admission No: <strong>{history.admission_number}</strong> • Class: <strong>{history.class_name}</strong> {history.section ? `(${history.section})` : ''} • Year: <strong>{history.year_name || '-'}</strong>
                  </Typography>
                </Box>
                <StatusChip status={history.payment_status} size="medium" />
              </Box>
            </Paper>

            {/* KPI Cards */}
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
              {[
                { label: 'Total Fees', value: `₹${Number(history.total_fees || 0).toLocaleString('en-IN')}`, color: '#1976D2' },
                { label: 'Total Paid', value: `₹${Number(history.total_paid || 0).toLocaleString('en-IN')}`, color: '#2E7D32' },
                { label: 'Balance Fees', value: `₹${Number(history.balance_fees || 0).toLocaleString('en-IN')}`, color: '#D32F2F' },
              ].map((kpi) => (
                <Grid item xs={12} sm={4} key={kpi.label}>
                  <Box sx={{ p: 2, borderRadius: 2, bgcolor: alpha(kpi.color, 0.08), border: `1px solid ${alpha(kpi.color, 0.2)}`, textAlign: 'center' }}>
                    <Typography variant="h6" fontWeight={900} color={kpi.color}>{kpi.value}</Typography>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>{kpi.label}</Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>

            {Array.isArray(history.fee_structure?.fee_items) && history.fee_structure.fee_items.length > 0 && (
              <Paper variant="outlined" sx={{ p: 1.5, mb: 2.5, borderRadius: 2 }}>
                <Typography variant="caption" fontWeight={800} color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  CONFIGURED CLASS FEE STRUCTURE ({history.class_name})
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {history.fee_structure.fee_items.map((item, idx) => (
                    <Chip
                      key={item.fee_item_id || idx}
                      size="small"
                      variant="outlined"
                      label={`${item.fee_name} (${item.fee_category}): ₹${Number(item.amount || 0).toLocaleString('en-IN')}`}
                    />
                  ))}
                </Box>
              </Paper>
            )}

            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Tab icon={<HistoryIcon fontSize="small" />} iconPosition="start" label={`Payment History (${history.payments?.length || 0})`} />
              <Tab icon={<AuditIcon fontSize="small" />} iconPosition="start" label={`Audit Trail (${history.audit_history?.length || 0})`} />
            </Tabs>

            {tab === 0 && (
              <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Receipt No</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Payment Date</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Particulars / Mode</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">Paid Amount</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">Receipt &amp; Slip</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(!history.payments || history.payments.length === 0) ? (
                      <TableRow>
                        <TableCell colSpan={6} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                          No payments recorded yet for this academic year.
                        </TableCell>
                      </TableRow>
                    ) : (
                      history.payments.map((p) => {
                        const slipUrl = resolveSlipUrl(p.receipt_s3_key, p.receipt_url);
                        return (
                          <TableRow key={p.payment_id} hover>
                            <TableCell sx={{ fontWeight: 700, color: 'primary.main' }}>{p.receipt_no}</TableCell>
                            <TableCell>{dayjs(p.payment_date).format('MMM D, YYYY')}</TableCell>
                            <TableCell>
                              <Typography variant="body2" fontWeight={600}>
                                {p.particulars || p.payment_type.replace(/_/g, ' ')}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">{p.payment_mode}</Typography>
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800, color: 'success.main' }}>
                              ₹{Number(p.paid_amount).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell>{p.remarks || '—'}</TableCell>
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<PrintIcon fontSize="small" />}
                                onClick={() =>
                                  setReceiptPreview(
                                    mapPaymentToReceiptPayload(p, {
                                      student_name: history.student_name,
                                      father_name: history.father_name,
                                      admission_number: history.admission_number,
                                      class_name: history.class_name,
                                      section: history.section,
                                      year_name: history.year_name,
                                      organization: history.organization || sessionService.getOrganization() || undefined,
                                    })
                                  )
                                }
                                sx={{ mr: slipUrl ? 1 : 0, textTransform: 'none' }}
                              >
                                Receipt PDF
                              </Button>
                              {slipUrl && (
                                <Button
                                  size="small"
                                  variant="text"
                                  endIcon={<OpenIcon fontSize="small" />}
                                  href={slipUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Slip
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {tab === 1 && (
              <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid rgba(0,0,0,0.08)', borderRadius: 2 }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Timestamp</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Action</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">Amount</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">Prev Paid</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">New Paid</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="right">Balance After</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(!history.audit_history || history.audit_history.length === 0) ? (
                      <TableRow>
                        <TableCell colSpan={7} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                          No audit entries recorded yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      history.audit_history.map((a) => (
                        <TableRow key={a.audit_id}>
                          <TableCell>{dayjs(a.performed_at).format('MMM D, YYYY HH:mm')}</TableCell>
                          <TableCell><Chip label={a.action_type} size="small" color="info" variant="outlined" /></TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700 }}>₹{Number(a.amount).toLocaleString('en-IN')}</TableCell>
                          <TableCell align="right">₹{Number(a.previous_paid_total).toLocaleString('en-IN')}</TableCell>
                          <TableCell align="right">₹{Number(a.new_paid_total).toLocaleString('en-IN')}</TableCell>
                          <TableCell align="right">₹{Number(a.balance_after).toLocaleString('en-IN')}</TableCell>
                          <TableCell>{a.remarks || '—'}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} variant="contained">Close</Button>
      </DialogActions>
      <FeeReceiptDialog
        open={Boolean(receiptPreview)}
        receipt={receiptPreview}
        onClose={() => setReceiptPreview(null)}
      />
    </Dialog>
  );
};

export default StudentFeeHistoryDialog;
