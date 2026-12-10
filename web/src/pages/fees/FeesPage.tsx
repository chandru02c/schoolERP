/**
 * File: src/pages/fees/FeesPage.tsx
 * Description: Comprehensive Fees Management Module (Student Fees Listing, Class-wise & Academic
 *              Year-wise Fees Structures, Fee Collection, Payment & Audit History, and Fee Reminders).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Grid,
  Typography,
  Paper,
  Tabs,
  Tab,
  Card,
  CardContent,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  IconButton,
  Tooltip,
  Button,
  Chip,
  Alert,
  Avatar,
  Autocomplete,
  Checkbox,
  FormControlLabel,
  Stack,
  alpha,
  Divider,
} from '@mui/material';
import {
  Add as AddIcon,
  Payment as PaymentIcon,
  History as HistoryIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  NotificationsActive as NotificationsActiveIcon,
  Send as SendIcon,
  FileDownload as FileDownloadIcon,
  AccountBalanceWallet as WalletIcon,
  CheckCircle as PaidIcon,
  PendingActions as PendingIcon,
  School as SchoolIcon,
  Refresh as RefreshIcon,
  AssignmentInd as AssignIcon,
} from '@mui/icons-material';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import PageHeader from '../../components/common/PageHeader';
import DataTable, { Column } from '../../components/common/DataTable';
import StatusChip from '../../components/common/StatusChip';
import AppButton from '../../components/common/AppButton';
import { ROUTES } from '../../constants';
import { academicApi } from '../../api/academicApi';
import { classApi } from '../../api/classApi';
import { feesApi } from '../../api/feesApi';
import { organizationApi } from '../../api/organization';
import { sessionService } from '../../utils/sessionService';
import { AcademicYear } from '../../types/academic';
import { ClassMaster, ClassSection } from '../../types/class';
import {
  FeeDashboardSummary,
  FeeOrganizationBranding,
  FeeReminderSchedule,
  FeeStructure,
  StudentFeeRecord,
} from '../../types/fees';
import FeeStructureDialog from './FeeStructureDialog';
import FeeCollectionDialog from './FeeCollectionDialog';
import StudentFeeHistoryDialog from './StudentFeeHistoryDialog';
import FeeReceiptDialog from '../../components/fees/FeeReceiptDialog';
import { FeeReceiptPayload } from '../../utils/feeReceiptTemplate';

const formatCurrency = (val?: number | null) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const FeesPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState(0);

  // Reference Data
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number>(0);
  const [classes, setClasses] = useState<ClassMaster[]>([]);

  // Student Fees Listing State
  const [studentFees, setStudentFees] = useState<StudentFeeRecord[]>([]);
  const [summary, setSummary] = useState<FeeDashboardSummary>({
    total_students: 0,
    total_expected: 0,
    total_collected: 0,
    total_balance: 0,
    paid_count: 0,
    partial_count: 0,
    pending_count: 0,
    overdue_count: 0,
    unassigned_count: 0,
  });
  const [loadingFees, setLoadingFees] = useState(false);

  // Filters
  const [classFilter, setClassFilter] = useState<string>('');
  const [sectionFilter, setSectionFilter] = useState<string>('');
  const [studentFilter, setStudentFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [availableSections, setAvailableSections] = useState<ClassSection[]>([]);

  // Fee Structures State
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [loadingStructures, setLoadingStructures] = useState(false);

  // Fee Reminders State
  const [reminders, setReminders] = useState<FeeReminderSchedule[]>([]);
  const [loadingReminders, setLoadingReminders] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [triggeringId, setTriggeringId] = useState<number | null>(null);

  // Reminder Form State
  const [reminderTargetType, setReminderTargetType] = useState<'CLASS' | 'STUDENT' | 'ALL'>('CLASS');
  const [reminderClassId, setReminderClassId] = useState<string>('');
  const [reminderStudents, setReminderStudents] = useState<StudentFeeRecord[]>([]);
  const [reminderDueDate, setReminderDueDate] = useState(dayjs().add(7, 'day').format('YYYY-MM-DD'));
  const [reminderDate, setReminderDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [reminderTitle, setReminderTitle] = useState('Fee Payment Reminder');
  const [reminderMessage, setReminderMessage] = useState(
    'Dear Parent, kindly pay the pending school fees before the due date to avoid late fee charges.'
  );
  const [sendImmediately, setSendImmediately] = useState(true);

  // Dialogs
  const [structureDialogOpen, setStructureDialogOpen] = useState(false);
  const [editingStructure, setEditingStructure] = useState<FeeStructure | null>(null);
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);
  const [collectingStudent, setCollectingStudent] = useState<StudentFeeRecord | null>(null);
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [historyStudentId, setHistoryStudentId] = useState<number | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<FeeReceiptPayload | null>(null);
  const [assigningClassId, setAssigningClassId] = useState<number | null>(null);
  const [assignStudentTarget, setAssignStudentTarget] = useState<StudentFeeRecord | null>(null);
  const [assignForm, setAssignForm] = useState({ assigned_amount: '', discount_amount: '0', notes: '' });
  const [savingAssign, setSavingAssign] = useState(false);
  const [orgBranding, setOrgBranding] = useState<FeeOrganizationBranding | null>(
    () => (sessionService.getOrganization() as FeeOrganizationBranding) || null
  );

  // ── Load Academic Years & Classes ────────────────────────────────────────
  useEffect(() => {
    const initMeta = async () => {
      try {
        const [yrRes, clsRes] = await Promise.all([
          academicApi.getYears(),
          classApi.getClasses({ status: 'Active', limit: 200 }),
        ]);

        const yrList: AcademicYear[] = yrRes?.data || [];
        setYears(yrList);
        const currentYr = yrList.find((y) => y.is_active || y.status === 'ACTIVE') || yrList[0];
        if (currentYr) {
          setSelectedYearId(Number(currentYr.academic_year_id));
        }

        const clsList: ClassMaster[] = clsRes?.data || [];
        setClasses(clsList);
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load academic years and classes.');
      }

      organizationApi
        .getDetails()
        .then((res) => {
          if (res?.success && res.data) {
            setOrgBranding(res.data as FeeOrganizationBranding);
          }
        })
        .catch(() => {});
    };
    initMeta();
  }, []);

  // ── Dynamic Section loading when Class filter changes ────────────────────
  useEffect(() => {
    if (!classFilter) {
      setAvailableSections([]);
      setSectionFilter('');
      return;
    }
    const matchedClass = classes.find((c) => String(c.class_id) === String(classFilter));
    if (matchedClass?.sections && matchedClass.sections.length > 0) {
      setAvailableSections(matchedClass.sections.filter((s) => s.status !== 'Inactive'));
    } else {
      classApi
        .getSectionsByClass(Number(classFilter))
        .then((res) => {
          setAvailableSections((res?.data || []).filter((s: ClassSection) => s.status !== 'Inactive'));
        })
        .catch(() => setAvailableSections([]));
    }
    setSectionFilter('');
  }, [classFilter, classes]);

  // ── Load Student Fees Listing ────────────────────────────────────────────
  const loadStudentFees = useCallback(async () => {
    if (!selectedYearId && years.length > 0) return;
    setLoadingFees(true);
    try {
      const res = await feesApi.getStudentFees({
        academic_year_id: selectedYearId || undefined,
        class_id: classFilter || undefined,
        section: sectionFilter || undefined,
        student_id: studentFilter || undefined,
        payment_status: statusFilter || undefined,
        search: search.trim() || undefined,
        page: 1,
        limit: 500,
      });
      if (res.success) {
        setStudentFees(res.data || []);
        if (res.summary) setSummary(res.summary);
        if (!selectedYearId && res.academic_year_id) {
          setSelectedYearId(res.academic_year_id);
        }
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to fetch student fees.');
    } finally {
      setLoadingFees(false);
    }
  }, [selectedYearId, years.length, classFilter, sectionFilter, studentFilter, statusFilter, search]);

  // ── Load Fee Structures ──────────────────────────────────────────────────
  const loadFeeStructures = useCallback(async () => {
    setLoadingStructures(true);
    try {
      const res = await feesApi.getFeeStructures(selectedYearId || undefined);
      if (res.success) {
        setStructures(res.data || []);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to fetch fee structures.');
    } finally {
      setLoadingStructures(false);
    }
  }, [selectedYearId]);

  // ── Load Fee Reminders ───────────────────────────────────────────────────
  const loadReminders = useCallback(async () => {
    setLoadingReminders(true);
    try {
      const res = await feesApi.getFeeReminders(selectedYearId || undefined);
      if (res.success) {
        setReminders(res.data || []);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to fetch fee reminders.');
    } finally {
      setLoadingReminders(false);
    }
  }, [selectedYearId]);

  useEffect(() => {
    loadStudentFees();
  }, [loadStudentFees]);

  useEffect(() => {
    if (activeTab === 1) {
      loadFeeStructures();
    } else if (activeTab === 2) {
      loadReminders();
    }
  }, [activeTab, loadFeeStructures, loadReminders]);

  // All active students for Student filter & Reminder selection (unfiltered fallback uses current list)
  const studentOptions = useMemo(() => {
    return studentFees;
  }, [studentFees]);

  // ── CSV Export ───────────────────────────────────────────────────────────
  const handleExportCsv = () => {
    if (studentFees.length === 0) {
      toast.error('No student fee records to export.');
      return;
    }
    const headers = [
      'Student Name',
      'Admission Number',
      'Student Code',
      'Class',
      'Section',
      'Total Fees',
      'Paid Amount',
      'Balance Amount',
      'Payment Status',
    ];
    const rows = studentFees.map((r) => [
      `"${(r.student_name || '').replace(/"/g, '""')}"`,
      `"${r.admission_number || r.registration_no || ''}"`,
      `"${r.student_code || ''}"`,
      `"${r.class_name || ''}"`,
      `"${r.section || ''}"`,
      r.total_fees,
      r.paid_amount,
      r.balance_amount,
      `"${r.payment_status}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `student_fees_${dayjs().format('YYYY-MM-DD')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Fee report exported.');
  };

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleDeleteStructure = async (item: FeeStructure) => {
    if (!window.confirm(`Delete fee structure for ${item.class_name || `Class #${item.class_id}`}?`)) {
      return;
    }
    try {
      const res = await feesApi.deleteFeeStructure(item.fee_structure_id);
      if (res.success) {
        toast.success('Fee structure removed.');
        loadFeeStructures();
        loadStudentFees();
      } else {
        toast.error(res.message || 'Failed to delete fee structure.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error deleting fee structure.');
    }
  };

  const handleAssignClassFees = async (item: FeeStructure) => {
    setAssigningClassId(item.class_id);
    try {
      const res = await feesApi.assignClassFees({
        academic_year_id: item.academic_year_id || selectedYearId,
        class_id: item.class_id,
      });
      if (res.success) {
        toast.success(res.message || `Assigned ${item.class_name} fees to students.`);
        loadStudentFees();
      } else {
        toast.error(res.message || 'Failed to assign fees.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to assign fees.');
    } finally {
      setAssigningClassId(null);
    }
  };

  const handleOpenAssignStudent = (row: StudentFeeRecord) => {
    setAssignStudentTarget(row);
    setAssignForm({
      assigned_amount: String(row.total_fees > 0 ? row.total_fees + Number(row.discount_amount || 0) : ''),
      discount_amount: String(row.discount_amount || 0),
      notes: '',
    });
  };

  const handleSaveStudentAssignment = async () => {
    if (!assignStudentTarget || !assignStudentTarget.class_id) {
      toast.error('Student class mapping is required.');
      return;
    }
    setSavingAssign(true);
    try {
      const res = await feesApi.assignStudentFee({
        academic_year_id: assignStudentTarget.academic_year_id || selectedYearId,
        class_id: assignStudentTarget.class_id,
        student_id: assignStudentTarget.student_id,
        assigned_amount: assignForm.assigned_amount ? Number(assignForm.assigned_amount) : undefined,
        discount_amount: assignForm.discount_amount ? Number(assignForm.discount_amount) : 0,
        notes: assignForm.notes.trim() || undefined,
      });
      if (res.success) {
        toast.success(res.message || 'Student fee assigned.');
        setAssignStudentTarget(null);
        loadStudentFees();
      } else {
        toast.error(res.message || 'Failed to assign student fee.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to assign student fee.');
    } finally {
      setSavingAssign(false);
    }
  };

  const handleSendReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedYearId) {
      toast.error('Please select an Academic Year.');
      return;
    }
    if (reminderTargetType === 'CLASS' && !reminderClassId) {
      toast.error('Please select a Class for the reminder.');
      return;
    }
    if (reminderTargetType === 'STUDENT' && reminderStudents.length === 0) {
      toast.error('Please select at least one Student.');
      return;
    }
    if (!reminderDueDate || !reminderDate) {
      toast.error('Due Date and Reminder Date are required.');
      return;
    }

    setSendingReminder(true);
    try {
      const res = await feesApi.sendFeeReminder({
        academic_year_id: selectedYearId,
        target_type: reminderTargetType,
        class_id: reminderTargetType === 'CLASS' ? Number(reminderClassId) : null,
        student_ids:
          reminderTargetType === 'STUDENT'
            ? reminderStudents.map((s) => s.student_id)
            : [],
        due_date: reminderDueDate,
        reminder_date: reminderDate,
        title: reminderTitle.trim() || 'Fee Payment Reminder',
        message: reminderMessage.trim(),
        send_immediately: sendImmediately,
      });

      if (res.success) {
        toast.success(res.message || 'Fee reminder processed successfully.');
        loadReminders();
      } else {
        toast.error(res.message || 'Failed to send fee reminder.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error triggering fee reminder.');
    } finally {
      setSendingReminder(false);
    }
  };

  const handleTriggerExistingReminder = async (reminder: FeeReminderSchedule) => {
    setTriggeringId(reminder.reminder_id);
    try {
      const res = await feesApi.triggerReminder(reminder);
      if (res.success) {
        toast.success(res.message || 'Fee reminder notifications dispatched.');
        loadReminders();
      } else {
        toast.error(res.message || 'Failed to trigger reminder.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error triggering reminder.');
    } finally {
      setTriggeringId(null);
    }
  };

  // ── Table Columns ────────────────────────────────────────────────────────
  const studentFeeColumns: Column[] = [
    {
      id: 'student_name',
      label: 'Student',
      minWidth: 200,
      render: (row: StudentFeeRecord) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar
            src={row.student_photo || undefined}
            sx={{
              width: 34,
              height: 34,
              bgcolor: '#1D4FA3',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            {(row.student_name || 'S').charAt(0).toUpperCase()}
          </Avatar>
          <Box>
            <Typography variant="body2" fontWeight={700}>
              {row.student_name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {row.student_code} {row.father_name ? `• S/o ${row.father_name}` : ''}
            </Typography>
          </Box>
        </Box>
      ),
    },
    {
      id: 'admission_number',
      label: 'Admission No.',
      minWidth: 130,
      render: (row: StudentFeeRecord) => (
        <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'monospace' }}>
          {row.admission_number || row.registration_no || '—'}
        </Typography>
      ),
    },
    {
      id: 'class_name',
      label: 'Class',
      minWidth: 110,
      render: (row: StudentFeeRecord) => (
        <Chip
          label={row.class_name || 'Unassigned'}
          size="small"
          variant="outlined"
          sx={{ fontWeight: 600 }}
        />
      ),
    },
    {
      id: 'section',
      label: 'Section',
      minWidth: 85,
      render: (row: StudentFeeRecord) => (
        <Typography variant="body2" fontWeight={600}>
          {row.section || '—'}
        </Typography>
      ),
    },
    {
      id: 'total_fees',
      label: 'Total Fees',
      minWidth: 115,
      align: 'right',
      render: (row: StudentFeeRecord) => (
        <Typography variant="body2" fontWeight={700}>
          {formatCurrency(row.total_fees)}
        </Typography>
      ),
    },
    {
      id: 'paid_amount',
      label: 'Paid Amount',
      minWidth: 115,
      align: 'right',
      render: (row: StudentFeeRecord) => (
        <Typography variant="body2" fontWeight={700} color="success.main">
          {formatCurrency(row.paid_amount)}
        </Typography>
      ),
    },
    {
      id: 'balance_amount',
      label: 'Balance Amount',
      minWidth: 125,
      align: 'right',
      render: (row: StudentFeeRecord) => (
        <Typography
          variant="body2"
          fontWeight={800}
          color={Number(row.balance_amount) > 0 ? 'error.main' : 'text.secondary'}
        >
          {formatCurrency(row.balance_amount)}
        </Typography>
      ),
    },
    {
      id: 'payment_status',
      label: 'Payment Status',
      minWidth: 125,
      render: (row: StudentFeeRecord) => <StatusChip status={row.payment_status} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      minWidth: 130,
      align: 'center',
      sortable: false,
      render: (row: StudentFeeRecord) => (
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Collect Fee">
            <span>
              <IconButton
                size="small"
                color="primary"
                disabled={Number(row.total_fees) <= 0 && Number(row.balance_amount) <= 0}
                onClick={() => {
                  setCollectingStudent(row);
                  setCollectionDialogOpen(true);
                }}
                sx={{
                  bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
                  '&:hover': { bgcolor: (theme) => alpha(theme.palette.primary.main, 0.16) },
                }}
              >
                <PaymentIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Assign / Adjust Student Fee">
            <span>
              <IconButton
                size="small"
                color="secondary"
                disabled={!row.class_id}
                onClick={() => handleOpenAssignStudent(row)}
                sx={{
                  bgcolor: (theme) => alpha(theme.palette.secondary.main, 0.08),
                  '&:hover': { bgcolor: (theme) => alpha(theme.palette.secondary.main, 0.16) },
                }}
              >
                <AssignIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Payment, Receipts & Audit History">
            <IconButton
              size="small"
              color="info"
              onClick={() => {
                setHistoryStudentId(row.student_id);
                setHistoryDialogOpen(true);
              }}
              sx={{
                bgcolor: (theme) => alpha(theme.palette.info.main, 0.08),
                '&:hover': { bgcolor: (theme) => alpha(theme.palette.info.main, 0.16) },
              }}
            >
              <HistoryIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  const structureColumns: Column[] = [
    {
      id: 'class_name',
      label: 'Class',
      minWidth: 140,
      render: (row: FeeStructure) => (
        <Box>
          <Typography variant="body2" fontWeight={700}>
            {row.class_name || `Class #${row.class_id}`}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.class_code || `ID: ${row.class_id}`}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'year_name',
      label: 'Academic Year',
      minWidth: 120,
      render: (row: FeeStructure) => <Chip label={row.year_name || '—'} size="small" />,
    },
    {
      id: 'fee_items',
      label: 'Configured Fee Items',
      minWidth: 190,
      render: (row: FeeStructure) => {
        const items = Array.isArray(row.fee_items) ? row.fee_items : [];
        if (items.length === 0) {
          return <Typography variant="caption" color="text.secondary">Category Totals</Typography>;
        }
        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {items.slice(0, 2).map((it, idx) => (
              <Chip
                key={it.fee_item_id || idx}
                size="small"
                variant="outlined"
                label={`${it.fee_name}: ₹${Number(it.amount).toLocaleString('en-IN')}`}
                sx={{ fontSize: '0.7rem' }}
              />
            ))}
            {items.length > 2 && <Chip size="small" label={`+${items.length - 2} more`} />}
          </Box>
        );
      },
    },
    {
      id: 'tuition_fee',
      label: 'Tuition',
      align: 'right',
      render: (row: FeeStructure) => formatCurrency(row.tuition_fee),
    },
    {
      id: 'admission_fee',
      label: 'Admission',
      align: 'right',
      render: (row: FeeStructure) => formatCurrency(row.admission_fee),
    },
    {
      id: 'exam_fee',
      label: 'Exam',
      align: 'right',
      render: (row: FeeStructure) => formatCurrency(row.exam_fee),
    },
    {
      id: 'transport_fee',
      label: 'Transport',
      align: 'right',
      render: (row: FeeStructure) => formatCurrency(row.transport_fee),
    },
    {
      id: 'other_fee',
      label: 'Other',
      align: 'right',
      render: (row: FeeStructure) => formatCurrency(row.other_fee),
    },
    {
      id: 'total_fee',
      label: 'Total Fee',
      align: 'right',
      render: (row: FeeStructure) => (
        <Typography variant="body2" fontWeight={800} color="primary.main">
          {formatCurrency(row.total_fee)}
        </Typography>
      ),
    },
    {
      id: 'due_date',
      label: 'Due Date',
      minWidth: 110,
      render: (row: FeeStructure) =>
        row.due_date ? dayjs(row.due_date).format('DD MMM YYYY') : 'Not Set',
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'center',
      sortable: false,
      render: (row: FeeStructure) => (
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
          <Tooltip title="Assign Class Fees to Students">
            <span>
              <IconButton
                size="small"
                color="success"
                disabled={assigningClassId === row.class_id}
                onClick={() => handleAssignClassFees(row)}
              >
                <AssignIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Edit Fee Structure">
            <IconButton
              size="small"
              color="primary"
              onClick={() => {
                setEditingStructure(row);
                setStructureDialogOpen(true);
              }}
            >
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete Fee Structure">
            <IconButton size="small" color="error" onClick={() => handleDeleteStructure(row)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  const reminderColumns: Column[] = [
    {
      id: 'title',
      label: 'Reminder',
      minWidth: 200,
      render: (row: FeeReminderSchedule) => (
        <Box>
          <Typography variant="body2" fontWeight={700}>
            {row.title}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', maxWidth: 280 }} noWrap>
            {row.message}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'target_type',
      label: 'Target',
      minWidth: 130,
      render: (row: FeeReminderSchedule) => {
        if (row.target_type === 'CLASS') {
          return <Chip label={row.class_name || `Class #${row.class_id}`} size="small" color="primary" variant="outlined" />;
        }
        if (row.target_type === 'STUDENT') {
          return <Chip label={`${(row.student_ids || []).length} Student(s)`} size="small" color="secondary" variant="outlined" />;
        }
        return <Chip label="All Active Students" size="small" variant="outlined" />;
      },
    },
    {
      id: 'due_date',
      label: 'Due Date',
      minWidth: 110,
      render: (row: FeeReminderSchedule) => dayjs(row.due_date).format('DD MMM YYYY'),
    },
    {
      id: 'reminder_date',
      label: 'Reminder Date',
      minWidth: 115,
      render: (row: FeeReminderSchedule) => dayjs(row.reminder_date).format('DD MMM YYYY'),
    },
    {
      id: 'notified_parents_count',
      label: 'Notified',
      minWidth: 110,
      render: (row: FeeReminderSchedule) => (
        <Typography variant="caption" fontWeight={600}>
          {row.notified_students_count || 0} students • {row.notified_parents_count || 0} parents
        </Typography>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      minWidth: 100,
      render: (row: FeeReminderSchedule) => (
        <StatusChip
          status={
            row.status === 'SENT'
              ? 'Paid'
              : row.status === 'SCHEDULED'
              ? 'Upcoming'
              : row.status === 'PARTIAL'
              ? 'Partial'
              : row.status
          }
        />
      ),
    },
    {
      id: 'actions',
      label: 'Send Now',
      align: 'center',
      sortable: false,
      render: (row: FeeReminderSchedule) => (
        <Button
          size="small"
          variant="outlined"
          startIcon={<SendIcon />}
          disabled={triggeringId === row.reminder_id}
          onClick={() => handleTriggerExistingReminder(row)}
          sx={{ textTransform: 'none', borderRadius: 2 }}
        >
          {triggeringId === row.reminder_id ? 'Sending...' : 'Trigger'}
        </Button>
      ),
    },
  ];

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <PageHeader
        title="Fees Management"
        subtitle="Manage class-wise fee structures, student collections, payment history, and parent fee reminders."
        breadcrumbs={[
          { label: 'Dashboard', path: ROUTES.DASHBOARD },
          { label: 'Fees Management' },
        ]}
        action={
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <FormControl size="small" sx={{ minWidth: 170, bgcolor: 'background.paper', borderRadius: 2 }}>
              <InputLabel>Academic Year</InputLabel>
              <Select
                label="Academic Year"
                value={selectedYearId || ''}
                onChange={(e) => setSelectedYearId(Number(e.target.value))}
              >
                {years.map((yr) => (
                  <MenuItem key={yr.academic_year_id} value={yr.academic_year_id}>
                    {yr.year_name} {yr.is_active || yr.status === 'ACTIVE' ? '(Active)' : ''}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Button
              variant="outlined"
              startIcon={<FileDownloadIcon />}
              onClick={handleExportCsv}
              sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 600 }}
            >
              Export CSV
            </Button>

            <AppButton
              variant="contained"
              startIcon={<PaymentIcon />}
              onClick={() => {
                setCollectingStudent(null);
                setCollectionDialogOpen(true);
              }}
            >
              Collect Fee
            </AppButton>
          </Box>
        }
      />

      {/* Summary KPI Cards */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} textTransform="uppercase">
                  Total Expected Fees
                </Typography>
                <Typography variant="h5" fontWeight={800} sx={{ mt: 0.5 }}>
                  {formatCurrency(summary.total_expected)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {summary.total_students} active students
                </Typography>
              </Box>
              <Avatar sx={{ bgcolor: '#E8F0FE', color: '#1D4FA3', width: 46, height: 46 }}>
                <SchoolIcon />
              </Avatar>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} textTransform="uppercase">
                  Total Collected
                </Typography>
                <Typography variant="h5" fontWeight={800} color="success.main" sx={{ mt: 0.5 }}>
                  {formatCurrency(summary.total_collected)}
                </Typography>
                <Typography variant="caption" color="success.main" fontWeight={600}>
                  {summary.paid_count} fully paid • {summary.partial_count} partial
                </Typography>
              </Box>
              <Avatar sx={{ bgcolor: '#E8F5E9', color: '#2E7D32', width: 46, height: 46 }}>
                <PaidIcon />
              </Avatar>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} textTransform="uppercase">
                  Balance Pending
                </Typography>
                <Typography variant="h5" fontWeight={800} color="error.main" sx={{ mt: 0.5 }}>
                  {formatCurrency(summary.total_balance)}
                </Typography>
                <Typography variant="caption" color="error.main" fontWeight={600}>
                  {summary.pending_count + summary.overdue_count} students due
                </Typography>
              </Box>
              <Avatar sx={{ bgcolor: '#FFEBEE', color: '#C62828', width: 46, height: 46 }}>
                <PendingIcon />
              </Avatar>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} textTransform="uppercase">
                  Collection Rate
                </Typography>
                <Typography variant="h5" fontWeight={800} color="primary.main" sx={{ mt: 0.5 }}>
                  {summary.total_expected > 0
                    ? `${Math.round((summary.total_collected / summary.total_expected) * 100)}%`
                    : '0%'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {summary.overdue_count} overdue accounts
                </Typography>
              </Box>
              <Avatar sx={{ bgcolor: '#EDE7F6', color: '#5E35B1', width: 46, height: 46 }}>
                <WalletIcon />
              </Avatar>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Main Module Tabs */}
      <Paper sx={{ borderRadius: 3, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider', bgcolor: '#F8FAFC' }}
        >
          <Tab label="Student Fees Listing" sx={{ fontWeight: 700, textTransform: 'none' }} />
          <Tab label="Class Fees Structure" sx={{ fontWeight: 700, textTransform: 'none' }} />
          <Tab label="Fees Reminder Notifications" sx={{ fontWeight: 700, textTransform: 'none' }} />
        </Tabs>

        {/* ── TAB 0: STUDENT FEES LISTING ───────────────────────────────────── */}
        {activeTab === 0 && (
          <Box sx={{ p: 2.5 }}>
            <DataTable
              columns={studentFeeColumns}
              rows={studentFees}
              loading={loadingFees}
              getRowId={(r: StudentFeeRecord) => r.student_id}
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search student name, admission no, class..."
              emptyTitle="No Active Students Found"
              emptyDescription="Adjust filters or ensure active students are enrolled in this Academic Year."
              onRowClick={(row: StudentFeeRecord) => {
                setHistoryStudentId(row.student_id);
                setHistoryDialogOpen(true);
              }}
              toolbar={
                <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                  <FormControl size="small" sx={{ minWidth: 145 }}>
                    <InputLabel>Class</InputLabel>
                    <Select
                      label="Class"
                      value={classFilter}
                      onChange={(e) => setClassFilter(String(e.target.value))}
                    >
                      <MenuItem value="">All Classes</MenuItem>
                      {classes.map((c) => (
                        <MenuItem key={c.class_id} value={String(c.class_id)}>
                          {c.class_name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl size="small" sx={{ minWidth: 130 }} disabled={!classFilter}>
                    <InputLabel>Section</InputLabel>
                    <Select
                      label="Section"
                      value={sectionFilter}
                      onChange={(e) => setSectionFilter(String(e.target.value))}
                    >
                      <MenuItem value="">All Sections</MenuItem>
                      {availableSections.map((s) => (
                        <MenuItem key={s.class_section_id} value={s.section_name}>
                          {s.section_name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl size="small" sx={{ minWidth: 185 }}>
                    <InputLabel>Student</InputLabel>
                    <Select
                      label="Student"
                      value={studentFilter}
                      onChange={(e) => setStudentFilter(String(e.target.value))}
                    >
                      <MenuItem value="">All Students</MenuItem>
                      {studentOptions.map((st) => (
                        <MenuItem key={st.student_id} value={String(st.student_id)}>
                          {st.student_name} ({st.admission_number || st.student_code})
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <FormControl size="small" sx={{ minWidth: 145 }}>
                    <InputLabel>Payment Status</InputLabel>
                    <Select
                      label="Payment Status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(String(e.target.value))}
                    >
                      <MenuItem value="">All Statuses</MenuItem>
                      <MenuItem value="Paid">Paid</MenuItem>
                      <MenuItem value="Partial">Partial</MenuItem>
                      <MenuItem value="Pending">Pending</MenuItem>
                      <MenuItem value="Overdue">Overdue</MenuItem>
                      <MenuItem value="Unassigned">Unassigned</MenuItem>
                    </Select>
                  </FormControl>

                  <Tooltip title="Refresh">
                    <IconButton onClick={loadStudentFees} size="small">
                      <RefreshIcon />
                    </IconButton>
                  </Tooltip>
                </Box>
              }
            />
          </Box>
        )}

        {/* ── TAB 1: CLASS FEES STRUCTURE ───────────────────────────────────── */}
        {activeTab === 1 && (
          <Box sx={{ p: 2.5 }}>
            <Alert severity="info" sx={{ mb: 2.5, borderRadius: 2 }}>
              Each Class maintains its own Fee Structure per Academic Year using <strong>class_id</strong>.
              When a student is promoted to a new class in the Academic Module, the new class fee structure
              is automatically applied to their fee ledger.
            </Alert>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1.5 }}>
              <Typography variant="subtitle1" fontWeight={700}>
                Class-Wise Fee Structures ({years.find((y) => y.academic_year_id === selectedYearId)?.year_name || 'Selected Year'})
              </Typography>
              <AppButton
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => {
                  setEditingStructure(null);
                  setStructureDialogOpen(true);
                }}
              >
                Configure Class Fee Structure
              </AppButton>
            </Box>

            <DataTable
              columns={structureColumns}
              rows={structures}
              loading={loadingStructures}
              searchable={false}
              getRowId={(r: FeeStructure) => r.fee_structure_id}
              emptyTitle="No Class Fee Structures Configured"
              emptyDescription="Click 'Configure Class Fee Structure' to assign fees for a class in this academic year."
            />
          </Box>
        )}

        {/* ── TAB 2: FEES REMINDER NOTIFICATIONS ────────────────────────────── */}
        {activeTab === 2 && (
          <Box sx={{ p: 2.5 }}>
            <Grid container spacing={3}>
              <Grid item xs={12} lg={5}>
                <Paper
                  component="form"
                  onSubmit={handleSendReminder}
                  variant="outlined"
                  sx={{ p: 2.5, borderRadius: 2.5 }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <NotificationsActiveIcon color="primary" />
                    <Typography variant="subtitle1" fontWeight={700}>
                      Configure & Trigger Fee Reminder
                    </Typography>
                  </Box>
                  <Divider sx={{ mb: 2.5 }} />

                  <Grid container spacing={2}>
                    <Grid item xs={12}>
                      <TextField
                        select
                        fullWidth
                        size="small"
                        label="Target Audience"
                        value={reminderTargetType}
                        onChange={(e) => setReminderTargetType(e.target.value as 'CLASS' | 'STUDENT' | 'ALL')}
                      >
                        <MenuItem value="CLASS">Specific Class (Pending Fee Students)</MenuItem>
                        <MenuItem value="STUDENT">Selected Student(s)</MenuItem>
                        <MenuItem value="ALL">All Active Students with Pending Balance</MenuItem>
                      </TextField>
                    </Grid>

                    {reminderTargetType === 'CLASS' && (
                      <Grid item xs={12}>
                        <TextField
                          select
                          fullWidth
                          size="small"
                          label="Select Class"
                          value={reminderClassId}
                          onChange={(e) => setReminderClassId(e.target.value)}
                          required
                        >
                          {classes.map((c) => (
                            <MenuItem key={c.class_id} value={String(c.class_id)}>
                              {c.class_name}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                    )}

                    {reminderTargetType === 'STUDENT' && (
                      <Grid item xs={12}>
                        <Autocomplete
                          multiple
                          size="small"
                          options={studentFees}
                          value={reminderStudents}
                          onChange={(_, val) => setReminderStudents(val)}
                          getOptionLabel={(opt) =>
                            `${opt.student_name} (${opt.class_name} • Bal: ${formatCurrency(opt.balance_amount)})`
                          }
                          renderInput={(params) => (
                            <TextField
                              {...params}
                              label="Select Students"
                              placeholder="Choose students..."
                            />
                          )}
                        />
                      </Grid>
                    )}

                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Fee Due Date"
                        type="date"
                        value={reminderDueDate}
                        onChange={(e) => setReminderDueDate(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        required
                      />
                    </Grid>

                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Reminder Date"
                        type="date"
                        value={reminderDate}
                        onChange={(e) => setReminderDate(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        required
                      />
                    </Grid>

                    <Grid item xs={12}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Notification Title"
                        value={reminderTitle}
                        onChange={(e) => setReminderTitle(e.target.value)}
                        required
                      />
                    </Grid>

                    <Grid item xs={12}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Reminder Message"
                        multiline
                        rows={3}
                        value={reminderMessage}
                        onChange={(e) => setReminderMessage(e.target.value)}
                        required
                      />
                    </Grid>

                    <Grid item xs={12}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={sendImmediately}
                            onChange={(e) => setSendImmediately(e.target.checked)}
                          />
                        }
                        label="Send Mobile Push Notification & Store Parent Alert Immediately"
                      />
                    </Grid>

                    <Grid item xs={12}>
                      <AppButton
                        type="submit"
                        fullWidth
                        variant="contained"
                        startIcon={<SendIcon />}
                        loading={sendingReminder}
                      >
                        {sendImmediately ? 'Save & Send Reminder Now' : 'Save Reminder Schedule'}
                      </AppButton>
                    </Grid>
                  </Grid>
                </Paper>
              </Grid>

              <Grid item xs={12} lg={7}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Reminder Schedule & Notification History
                  </Typography>
                  <Tooltip title="Refresh History">
                    <IconButton size="small" onClick={loadReminders}>
                      <RefreshIcon />
                    </IconButton>
                  </Tooltip>
                </Stack>
                <DataTable
                  columns={reminderColumns}
                  rows={reminders}
                  loading={loadingReminders}
                  searchable={false}
                  getRowId={(r: FeeReminderSchedule) => r.reminder_id}
                  emptyTitle="No Reminders Sent Yet"
                  emptyDescription="Configure a due date and reminder date to notify parents via push and in-app notifications."
                />
              </Grid>
            </Grid>
          </Box>
        )}
      </Paper>

      {/* Modals */}
      <FeeStructureDialog
        open={structureDialogOpen}
        onClose={() => {
          setStructureDialogOpen(false);
          setEditingStructure(null);
        }}
        onSuccess={() => {
          loadFeeStructures();
          loadStudentFees();
        }}
        years={years}
        classes={classes}
        defaultYearId={selectedYearId}
        editingStructure={editingStructure}
      />

      <FeeCollectionDialog
        open={collectionDialogOpen}
        onClose={() => {
          setCollectionDialogOpen(false);
          setCollectingStudent(null);
        }}
        onSuccess={() => {
          loadStudentFees();
        }}
        onReceiptGenerated={(r) =>
          setReceiptPreview({
            ...r,
            organization: r.organization || orgBranding || undefined,
          })
        }
        students={studentFees}
        academicYearId={selectedYearId}
        initialStudent={collectingStudent}
      />

      <StudentFeeHistoryDialog
        open={historyDialogOpen}
        onClose={() => {
          setHistoryDialogOpen(false);
          setHistoryStudentId(null);
        }}
        studentId={historyStudentId}
        academicYearId={selectedYearId}
      />

      <FeeReceiptDialog
        open={Boolean(receiptPreview)}
        receipt={receiptPreview}
        onClose={() => setReceiptPreview(null)}
      />

      {/* Assign / Customize Student Fee Dialog */}
      <Dialog
        open={Boolean(assignStudentTarget)}
        onClose={() => !savingAssign && setAssignStudentTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          Assign Fee — {assignStudentTarget?.student_name || ''}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              Class: <strong>{assignStudentTarget?.class_name}</strong>
            </Typography>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Assigned Fee Amount (₹)"
              value={assignForm.assigned_amount}
              onChange={(e) => setAssignForm({ ...assignForm, assigned_amount: e.target.value })}
              helperText="Leave blank to inherit Class Fee Structure total"
            />
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Discount / Concession (₹)"
              value={assignForm.discount_amount}
              onChange={(e) => setAssignForm({ ...assignForm, discount_amount: e.target.value })}
            />
            <TextField
              fullWidth
              size="small"
              multiline
              rows={2}
              label="Notes (Optional)"
              value={assignForm.notes}
              onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setAssignStudentTarget(null)} disabled={savingAssign}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveStudentAssignment} disabled={savingAssign}>
            {savingAssign ? 'Assigning...' : 'Save Assignment'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default FeesPage;
