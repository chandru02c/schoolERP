/**
 * File: src/pages/academic/AcademicExamsPage.tsx
 * Description: Admin & Faculty Exams & Marks spreadsheet entry page for Academic Management.
 */

import React, { useEffect, useState, useMemo } from 'react';
import {
  Box,
  Grid,
  Typography,
  Card,
  Button,
  Chip,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Tooltip,
  MenuItem,
  Checkbox,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  Paper,
  Collapse,
  Tabs,
  Tab,
  FormControlLabel,
  Switch,
  Divider,
} from '@mui/material';
import {
  Add as AddIcon,
  EditNote as MarksIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Assignment as ExamIcon,
  Refresh as RefreshIcon,
  Save as SaveIcon,
  CheckCircle as CompleteIcon,
  Publish as PublishIcon,
  KeyboardArrowDown as ExpandMoreIcon,
  KeyboardArrowRight as ChevronRightIcon,
  Layers as TermIcon,
  Grade as GradeIcon,
} from '@mui/icons-material';
import { useDispatch, useSelector } from 'react-redux';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';

import AppCard from '../../components/common/AppCard';
import DataTable, { Column } from '../../components/common/DataTable';
import { AppDispatch, RootState } from '../../redux/store';
import {
  fetchAcademicYears,
  fetchActiveYear,
  fetchAcademicTerms,
  fetchAcademicSets,
  fetchAcademicExams,
  fetchExamMarks,
  createAcademicExam,
  saveStudentMarks,
  setSelectedYearId,
} from '../../redux/slices/academicSlice';
import { fetchClasses } from '../../redux/slices/classSlice';
import { academicApi } from '../../api/academicApi';
import { AcademicExam, AcademicTerm, GradingScaleItem, StudentExamMark, SubjectType } from '../../types/academic';

const DEFAULT_GRADING_SCALE: GradingScaleItem[] = [
  { grade: 'A+', min_percentage: 90, max_percentage: 100, description: 'Outstanding' },
  { grade: 'A', min_percentage: 80, max_percentage: 89, description: 'Excellent' },
  { grade: 'B+', min_percentage: 70, max_percentage: 79, description: 'Very Good' },
  { grade: 'B', min_percentage: 60, max_percentage: 69, description: 'Good' },
  { grade: 'C', min_percentage: 50, max_percentage: 59, description: 'Average' },
  { grade: 'D', min_percentage: 35, max_percentage: 49, description: 'Pass' },
];

function computeGradeFromScale(score: number, max: number, scale?: GradingScaleItem[] | null): string {
  const pct = max > 0 ? (score / max) * 100 : 0;
  if (Array.isArray(scale) && scale.length > 0) {
    const sorted = [...scale].sort((a, b) => Number(b.min_percentage) - Number(a.min_percentage));
    for (const item of sorted) {
      if (pct >= Number(item.min_percentage)) return item.grade;
    }
    return sorted[sorted.length - 1]?.grade || 'F';
  }
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 35) return 'D';
  return 'F';
}

export const AcademicExamsPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { years, activeYear, terms, sets, exams, currentExamMarks, selectedYearId, loading } = useSelector(
    (state: RootState) => state.academic
  );
  const { list: classList } = useSelector((state: RootState) => state.class);

  const [activeTab, setActiveTab] = useState<number>(0);
  const [selectedSetId, setSelectedSetId] = useState<number>(0);
  const [selectedTermFilterId, setSelectedTermFilterId] = useState<number>(0);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [marksDialogOpen, setMarksDialogOpen] = useState(false);
  const [selectedExam, setSelectedExam] = useState<AcademicExam | null>(null);

  const [marksSheet, setMarksSheet] = useState<StudentExamMark[]>([]);

  // Term Master Dialog state
  const [termDialogOpen, setTermDialogOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<AcademicTerm | null>(null);
  const [termForm, setTermForm] = useState({
    term_name: '',
    term_code: '',
    display_order: 1,
    start_date: '',
    end_date: '',
    description: '',
    is_active: true,
  });

  // Create Exam form state
  const [examType, setExamType] = useState<'UNIT_TEST' | 'MID_TERM' | 'FINAL_EXAM' | 'CUSTOM'>('MID_TERM');
  const [examName, setExamName] = useState<string>('Mid Term Examination');
  const [selectedTermId, setSelectedTermId] = useState<number | ''>('');
  const [enableGrading, setEnableGrading] = useState<boolean>(false);
  const [gradingScale, setGradingScale] = useState<GradingScaleItem[]>(DEFAULT_GRADING_SCALE);
  const [selectedClassId, setSelectedClassId] = useState<number>(0);
  const [globalExamDate, setGlobalExamDate] = useState<string>(dayjs().format('YYYY-MM-DD'));
  const [defaultMaxMarks, setDefaultMaxMarks] = useState<number>(100);
  const [defaultPassingMarks, setDefaultPassingMarks] = useState<number>(35);
  const [configuredSubjects, setConfiguredSubjects] = useState<Array<{
    academic_set_id?: number;
    set_name?: string;
    subject_name: string;
    subject_code?: string;
    subject_type: SubjectType;
    teacher_id?: number;
    teacher_name?: string;
    max_marks: number;
    passing_marks: number;
    exam_date: string;
  }>>([]);
  const [loadingSubjects, setLoadingSubjects] = useState<boolean>(false);
  const [expandedExamKeys, setExpandedExamKeys] = useState<Record<string, boolean>>({});

  const currentYearId = selectedYearId || activeYear?.academic_year_id || (years[0]?.academic_year_id ?? 0);

  useEffect(() => {
    dispatch(fetchAcademicYears()).then((res: any) => {
      if (Array.isArray(res.payload)) {
        const active = res.payload.find((y: any) => y.status === 'ACTIVE' || y.is_active);
        if (active) {
          dispatch(setSelectedYearId(active.academic_year_id));
        }
      }
    });
    dispatch(fetchActiveYear());
    dispatch(fetchClasses({ limit: 100 }));
  }, [dispatch]);

  const toggleExpandExam = (key: string) => {
    setExpandedExamKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const groupedExams = useMemo(() => {
    const map = new Map<string, any>();
    exams.forEach((ex) => {
      const key = `${ex.academic_set_id || 0}_${ex.exam_name}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          exam_id: ex.exam_id,
          exam_name: ex.exam_name,
          exam_type: ex.exam_type,
          exam_date: ex.exam_date,
          term_id: ex.term_id,
          term_name: ex.term_name,
          enable_grading: !!ex.enable_grading,
          grading_scale: ex.grading_scale,
          is_published: !!ex.is_published || ex.status === 'PUBLISHED',
          academic_set_id: ex.academic_set_id,
          set_name: ex.set_name,
          class_name: ex.class_name,
          section: ex.section,
          status: ex.status,
          total_students_count: ex.total_students_count || 0,
          evaluated_count: 0,
          subjects: [] as any[],
        });
      }
      const group = map.get(key);
      const subList = Array.isArray((ex as any).subjects) && (ex as any).subjects.length > 0
        ? (ex as any).subjects
        : [
            {
              exam_id: ex.exam_id,
              subject_name: ex.subject_name,
              teacher_id: (ex as any).teacher_id,
              teacher_name: (ex as any).teacher_name,
              max_marks: ex.max_marks,
              passing_marks: ex.passing_marks,
              exam_date: ex.exam_date,
              evaluated_count: ex.evaluated_count || 0,
              total_students_count: ex.total_students_count || 0,
              status: ex.status,
            },
          ];

      subList.forEach((sub: any) => {
        if (!group.subjects.some((s: any) => s.exam_id === sub.exam_id)) {
          group.subjects.push(sub);
          group.evaluated_count += sub.evaluated_count || 0;
        }
      });
    });
    return Array.from(map.values());
  }, [exams]);

  useEffect(() => {
    if (currentYearId) {
      dispatch(fetchAcademicTerms({ academicYearId: currentYearId }));
      dispatch(fetchAcademicSets({ academicYearId: currentYearId }));
      dispatch(fetchAcademicExams({
        academicYearId: currentYearId,
        academicSetId: selectedSetId || undefined,
        termId: selectedTermFilterId || undefined,
      }));
    }
  }, [dispatch, currentYearId, selectedSetId, selectedTermFilterId]);

  const activeTerms = useMemo(() => terms.filter((t) => t.is_active && t.status === 'ACTIVE'), [terms]);

  // Term Master Handlers
  const handleOpenCreateTerm = () => {
    setEditingTerm(null);
    setTermForm({
      term_name: '',
      term_code: '',
      display_order: terms.length + 1,
      start_date: '',
      end_date: '',
      description: '',
      is_active: true,
    });
    setTermDialogOpen(true);
  };

  const handleOpenEditTerm = (term: AcademicTerm) => {
    setEditingTerm(term);
    setTermForm({
      term_name: term.term_name,
      term_code: term.term_code || '',
      display_order: term.display_order || 1,
      start_date: term.start_date ? String(term.start_date).split('T')[0] : '',
      end_date: term.end_date ? String(term.end_date).split('T')[0] : '',
      description: term.description || '',
      is_active: term.is_active,
    });
    setTermDialogOpen(true);
  };

  const handleSaveTerm = async () => {
    if (!currentYearId) {
      toast.error('Please select an Academic Year first.');
      return;
    }
    if (!termForm.term_name.trim()) {
      toast.error('Term Name is required.');
      return;
    }
    try {
      if (editingTerm) {
        const res = await academicApi.updateTerm({
          term_id: editingTerm.term_id,
          ...termForm,
          term_name: termForm.term_name.trim(),
        });
        if (!res.success) throw new Error(res.message);
        toast.success('Term updated successfully');
      } else {
        const res = await academicApi.createTerm({
          academic_year_id: currentYearId,
          ...termForm,
          term_name: termForm.term_name.trim(),
        });
        if (!res.success) throw new Error(res.message);
        toast.success('Term created successfully');
      }
      setTermDialogOpen(false);
      dispatch(fetchAcademicTerms({ academicYearId: currentYearId }));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save term');
    }
  };

  const handleToggleTermStatus = async (term: AcademicTerm) => {
    try {
      const res = await academicApi.toggleTermStatus(term.term_id, !term.is_active);
      if (res.success) {
        toast.success(res.message || 'Term status updated');
        dispatch(fetchAcademicTerms({ academicYearId: currentYearId }));
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update term status');
    }
  };

  const handleDeleteTerm = async (termId: number) => {
    if (!window.confirm('Are you sure you want to delete this term?')) return;
    try {
      const res = await academicApi.deleteTerm(termId);
      if (res.success) {
        toast.success('Term deleted');
        dispatch(fetchAcademicTerms({ academicYearId: currentYearId }));
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete term');
    }
  };

  const loadSubjectsForClass = async (classId: number, yearId: number, maxM: number, passM: number, eDate: string) => {
    if (!classId) {
      setConfiguredSubjects([]);
      return;
    }
    setLoadingSubjects(true);
    try {
      const res = await academicApi.getClassSubjects({ academicYearId: yearId, classId });
      if (res.data && res.data.length > 0) {
        setConfiguredSubjects(
          res.data.map((s: any) => ({
            academic_set_id: s.academic_set_id,
            set_name: s.set_name,
            subject_name: s.subject_name,
            subject_code: s.subject_code,
            subject_type: (s.subject_type === 'CO_SCHOLASTIC' ? 'CO_SCHOLASTIC' : 'MAIN') as SubjectType,
            teacher_id: s.teacher_id,
            teacher_name: s.teacher_name,
            max_marks: maxM,
            passing_marks: passM,
            exam_date: eDate,
          }))
        );
      } else {
        setConfiguredSubjects([]);
      }
    } catch (err: any) {
      console.error('Failed to load class subjects', err);
      toast.error('Could not load subjects for this class');
    } finally {
      setLoadingSubjects(false);
    }
  };

  const handleOpenCreate = () => {
    const initialClassId = classList[0]?.class_id || 0;
    setSelectedClassId(initialClassId);
    setSelectedTermId(activeTerms[0]?.term_id || '');
    setExamType('MID_TERM');
    setExamName('Mid Term Examination');
    setEnableGrading(false);
    setGradingScale(DEFAULT_GRADING_SCALE);
    setGlobalExamDate(dayjs().format('YYYY-MM-DD'));
    setDefaultMaxMarks(100);
    setDefaultPassingMarks(35);
    setCreateDialogOpen(true);

    if (initialClassId) {
      loadSubjectsForClass(initialClassId, currentYearId, 100, 35, dayjs().format('YYYY-MM-DD'));
    }
  };

  const handleExamTypeChange = (newType: 'UNIT_TEST' | 'MID_TERM' | 'FINAL_EXAM' | 'CUSTOM') => {
    setExamType(newType);
    let newName = '';
    let maxM = 100;
    let passM = 35;
    if (newType === 'UNIT_TEST') {
      newName = 'Unit Test 1';
      maxM = 50;
      passM = 18;
    } else if (newType === 'MID_TERM') {
      newName = 'Mid Term Examination';
      maxM = 100;
      passM = 35;
    } else if (newType === 'FINAL_EXAM') {
      newName = 'Final Examination';
      maxM = 100;
      passM = 35;
    } else {
      newName = '';
    }
    setExamName(newName);
    setDefaultMaxMarks(maxM);
    setDefaultPassingMarks(passM);

    // Update existing configured subjects with the new defaults
    setConfiguredSubjects((prev) =>
      prev.map((s) => ({
        ...s,
        max_marks: maxM,
        passing_marks: passM,
      }))
    );
  };

  const handleClassChange = (classId: number) => {
    setSelectedClassId(classId);
    loadSubjectsForClass(classId, currentYearId, defaultMaxMarks, defaultPassingMarks, globalExamDate);
  };

  const handleSubjectFieldChange = (index: number, field: string, value: any) => {
    setConfiguredSubjects((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleAddManualSubject = () => {
    setConfiguredSubjects((prev) => [
      ...prev,
      {
        subject_name: '',
        subject_code: '',
        subject_type: 'MAIN',
        max_marks: defaultMaxMarks,
        passing_marks: defaultPassingMarks,
        exam_date: globalExamDate,
      },
    ]);
  };

  const handleRemoveSubject = (index: number) => {
    setConfiguredSubjects((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCreateSubmit = async () => {
    if (!selectedClassId) {
      toast.error('Please select a class.');
      return;
    }
    if (!examName.trim()) {
      toast.error('Exam name is required.');
      return;
    }
    if (configuredSubjects.length === 0) {
      toast.error('At least one subject must be configured for the exam.');
      return;
    }
    for (const sub of configuredSubjects) {
      if (!sub.subject_name.trim()) {
        toast.error('Subject name is required for all configured subjects.');
        return;
      }
      if (!sub.max_marks || sub.max_marks <= 0) {
        toast.error(`Invalid Maximum Marks for ${sub.subject_name}`);
        return;
      }
      if (sub.passing_marks === undefined || sub.passing_marks < 0) {
        toast.error(`Invalid Passing Marks for ${sub.subject_name}`);
        return;
      }
    }

    try {
      await dispatch(
        createAcademicExam({
          academic_year_id: currentYearId,
          term_id: selectedTermId ? Number(selectedTermId) : null,
          class_id: selectedClassId,
          exam_name: examName.trim(),
          exam_type: examType,
          exam_date: globalExamDate,
          enable_grading: enableGrading,
          grading_scale: enableGrading ? gradingScale.filter((g) => g.grade.trim() !== '') : undefined,
          subjects: configuredSubjects.map((s) => ({
            academic_set_id: s.academic_set_id,
            subject_name: s.subject_name.trim(),
            subject_code: s.subject_code?.trim(),
            subject_type: s.subject_type || 'MAIN',
            teacher_id: s.teacher_id,
            max_marks: Number(s.max_marks),
            passing_marks: Number(s.passing_marks),
            exam_date: s.exam_date || globalExamDate,
          })),
        })
      ).unwrap();

      setCreateDialogOpen(false);
      dispatch(fetchAcademicExams({
        academicYearId: currentYearId,
        academicSetId: selectedSetId || undefined,
        termId: selectedTermFilterId || undefined,
      }));
    } catch (err: any) {
      // error is handled by thunk toast
    }
  };

  const handlePublishExam = async (examId: number, publishAll = false, academicSetId?: number, examNameStr?: string) => {
    try {
      const res = await academicApi.publishExamMarks(examId, publishAll, academicSetId, examNameStr);
      if (res.success) {
        toast.success(res.message || 'Exam marks published successfully');
        dispatch(fetchAcademicExams({
          academicYearId: currentYearId,
          academicSetId: selectedSetId || undefined,
          termId: selectedTermFilterId || undefined,
        }));
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to publish exam marks');
    }
  };

  const handleOpenMarksEntry = async (exam: AcademicExam) => {
    setSelectedExam(exam);
    const res = await dispatch(fetchExamMarks(exam.exam_id)).unwrap();
    if (res?.exam) {
      setSelectedExam((prev) => ({ ...(prev || exam), ...res.exam }));
    }
    if (res?.students) {
      setMarksSheet(
        res.students.map((st: any) => ({
          ...st,
          scored_marks: st.scored_marks !== undefined ? st.scored_marks : 0,
          is_absent: !!st.is_absent,
          grade: st.grade || '',
          remarks: st.remarks || '',
        }))
      );
    }
    setMarksDialogOpen(true);
  };

  const handleMarkChange = (studentId: number, field: keyof StudentExamMark, value: any) => {
    setMarksSheet((prev) =>
      prev.map((s) => {
        if (s.student_id === studentId) {
          const updated = { ...s, [field]: value };
          if (field === 'scored_marks') {
            const num = Number(value) || 0;
            const max = selectedExam?.max_marks || 100;
            updated.grade = computeGradeFromScale(num, max, selectedExam?.grading_scale);
          }
          if (field === 'is_absent' && value === true) {
            updated.scored_marks = 0;
            updated.grade = 'AB';
          }
          return updated;
        }
        return s;
      })
    );
  };

  const handleSaveMarksSubmit = async () => {
    if (!selectedExam) return;
    const payload = marksSheet.map((s) => ({
      student_id: s.student_id,
      scored_marks: Number(s.scored_marks) || 0,
      is_absent: !!s.is_absent,
      grade: s.grade || '',
      remarks: s.remarks || '',
    }));

    await dispatch(
      saveStudentMarks({
        exam_id: selectedExam.exam_id,
        marks: payload,
      })
    );
    setMarksDialogOpen(false);
    dispatch(fetchAcademicExams({ academicYearId: currentYearId, academicSetId: selectedSetId || undefined }));
  };

  const handleDeleteExam = async (examId: number) => {
    if (!window.confirm('Are you sure you want to delete this exam?')) return;
    try {
      const res = await academicApi.deleteExam(examId);
      if (res.success) {
        toast.success('Exam deleted');
        dispatch(fetchAcademicExams({ academicYearId: currentYearId, academicSetId: selectedSetId || undefined }));
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete exam');
    }
  };

  const getStatusChip = (status: string) => {
    switch (status) {
      case 'PUBLISHED':
        return <Chip label="Published" color="success" size="small" />;
      case 'EVALUATED':
        return <Chip label="Evaluated" color="info" size="small" />;
      case 'COMPLETED':
        return <Chip label="Completed" color="info" size="small" />;
      case 'CANCELLED':
        return <Chip label="Cancelled" color="error" size="small" />;
      default:
        return <Chip label="Scheduled" color="warning" size="small" />;
    }
  };

  const columns: Column[] = [
    {
      id: 'exam_name',
      label: 'Exam Name',
      minWidth: 180,
      render: (row: any) => {
        const r = row as AcademicExam;
        return (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {r.exam_name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {r.exam_type}
            </Typography>
          </Box>
        );
      },
    },
    {
      id: 'set_name',
      label: 'Class & Section',
      minWidth: 140,
      render: (row: any) => <Chip label={(row as AcademicExam).set_name} size="small" variant="outlined" color="primary" />,
    },
    {
      id: 'subject_name',
      label: 'Subject',
      minWidth: 140,
      render: (row: any) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {(row as AcademicExam).subject_name}
        </Typography>
      ),
    },
    {
      id: 'exam_date',
      label: 'Exam Date',
      minWidth: 120,
      render: (row: any) => dayjs((row as AcademicExam).exam_date).format('DD MMM YYYY'),
    },
    {
      id: 'max_marks',
      label: 'Max / Pass Marks',
      minWidth: 130,
      render: (row: any) => {
        const r = row as AcademicExam;
        return `${r.max_marks} / ${r.passing_marks}`;
      },
    },
    {
      id: 'evaluated_count',
      label: 'Marks Entered',
      minWidth: 140,
      render: (row: any) => {
        const r = row as AcademicExam;
        return (
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {r.evaluated_count || 0} / {r.total_students_count || 0}
          </Typography>
        );
      },
    },
    {
      id: 'status',
      label: 'Status',
      minWidth: 110,
      render: (row: any) => getStatusChip((row as AcademicExam).status),
    },
    {
      id: 'actions',
      label: 'Actions',
      minWidth: 160,
      align: 'right',
      render: (row: any) => {
        const r = row as AcademicExam;
        return (
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
            <Button
              size="small"
              variant="contained"
              color="primary"
              startIcon={<MarksIcon />}
              onClick={() => handleOpenMarksEntry(r)}
            >
              Enter Marks
            </Button>
            {r.status !== 'PUBLISHED' && (
              <Tooltip title="Publish Exam Marks to Parents & Students">
                <Button
                  size="small"
                  variant="outlined"
                  color="success"
                  startIcon={<PublishIcon />}
                  onClick={() => handlePublishExam(r.exam_id)}
                >
                  Publish
                </Button>
              </Tooltip>
            )}
            <Tooltip title="Delete Exam">
              <IconButton size="small" color="error" onClick={() => handleDeleteExam(r.exam_id)}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        );
      },
    },
  ];

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            Academic Examinations, Terms & Grading
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage academic terms, schedule exams with grading & subject types, record marks, and publish results.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          {activeTab === 1 ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreateTerm}>
              Create Term
            </Button>
          ) : (
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate}>
              Schedule Exam
            </Button>
          )}
        </Box>
      </Box>

      {/* Module Tabs: Exams & Marks vs Term Master */}
      <Paper elevation={0} sx={{ mb: 3, borderRadius: 2.5, border: '1px solid #E2E8F0' }}>
        <Tabs
          value={activeTab}
          onChange={(_, val) => setActiveTab(val)}
          sx={{ px: 2 }}
        >
          <Tab icon={<ExamIcon fontSize="small" />} iconPosition="start" label={`Examinations (${groupedExams.length})`} sx={{ fontWeight: 700, textTransform: 'none' }} />
          <Tab icon={<TermIcon fontSize="small" />} iconPosition="start" label={`Term Master (${terms.length})`} sx={{ fontWeight: 700, textTransform: 'none' }} />
        </Tabs>
      </Paper>

      {/* Filter Bar */}
      <AppCard sx={{ mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={activeTab === 0 ? 4 : 12}>
            <TextField
              select
              fullWidth
              size="small"
              label="Academic Year"
              value={currentYearId}
              onChange={(e) => dispatch(setSelectedYearId(Number(e.target.value)))}
            >
              {years.map((y) => (
                <MenuItem key={y.academic_year_id} value={y.academic_year_id}>
                  {y.year_name} {y.status === 'ACTIVE' ? '(Active)' : ''}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          {activeTab === 0 && (
            <>
              <Grid item xs={12} sm={4}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Select Term"
                  value={selectedTermFilterId}
                  onChange={(e) => setSelectedTermFilterId(Number(e.target.value))}
                >
                  <MenuItem value={0}>All Terms ({terms.length})</MenuItem>
                  {terms.map((t) => (
                    <MenuItem key={t.term_id} value={t.term_id}>
                      {t.term_name} {!t.is_active ? '(Inactive)' : ''}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Select Class & Section"
                  value={selectedSetId}
                  onChange={(e) => setSelectedSetId(Number(e.target.value))}
                >
                  <MenuItem value={0}>All Classes & Sets ({sets.length})</MenuItem>
                  {sets.map((s) => (
                    <MenuItem key={s.academic_set_id} value={s.academic_set_id}>
                      {s.set_name}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
            </>
          )}
        </Grid>
      </AppCard>

      {activeTab === 1 ? (
        <AppCard
          title={`Term Master (${terms.length})`}
          headerAction={
            <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreateTerm}>
              Create Term
            </Button>
          }
        >
          {terms.length === 0 ? (
            <Box py={5} textAlign="center">
              <Typography variant="body1" fontWeight={600} color="text.secondary">
                No terms configured for this Academic Year
              </Typography>
              <Typography variant="caption" color="text.disabled">
                Click 'Create Term' to add Term 1, Term 2, etc.
              </Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Order</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Term Name</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Code</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Date Range</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Exams</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {terms.map((t) => (
                    <TableRow key={t.term_id} hover>
                      <TableCell>{t.display_order || 1}</TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={700}>{t.term_name}</Typography>
                        {t.description && (
                          <Typography variant="caption" color="text.secondary">{t.description}</Typography>
                        )}
                      </TableCell>
                      <TableCell>{t.term_code || '—'}</TableCell>
                      <TableCell>
                        {t.start_date ? dayjs(t.start_date).format('DD MMM YYYY') : '—'}
                        {t.end_date ? ` to ${dayjs(t.end_date).format('DD MMM YYYY')}` : ''}
                      </TableCell>
                      <TableCell>
                        <Chip label={`${t.exams_count || 0} Exams`} size="small" variant="outlined" />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={t.is_active ? 'Active' : 'Inactive'}
                          size="small"
                          color={t.is_active ? 'success' : 'default'}
                          onClick={() => handleToggleTermStatus(t)}
                          sx={{ cursor: 'pointer', fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="Edit Term">
                          <IconButton size="small" color="primary" onClick={() => handleOpenEditTerm(t)}>
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete Term">
                          <IconButton size="small" color="error" onClick={() => handleDeleteTerm(t.term_id)}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </AppCard>
      ) : (
      /* Exams Directory */
      <AppCard title={`Scheduled & Completed Examinations (${groupedExams.length})`}>
        {groupedExams.length === 0 && !loading ? (
          <Box py={5} textAlign="center">
            <Typography variant="body1" fontWeight={600} color="text.secondary">
              No examinations scheduled
            </Typography>
            <Typography variant="caption" color="text.disabled">
              Click 'Schedule Exam' to configure exams for your classes.
            </Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                <TableRow>
                  <TableCell sx={{ width: 50 }} />
                  <TableCell sx={{ fontWeight: 700 }}>Exam Name & Type</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Class & Section</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Schedule Date</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Subjects</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {groupedExams.map((exam) => {
                  const isExpanded = !!expandedExamKeys[exam.key];
                  return (
                    <React.Fragment key={exam.key}>
                      <TableRow
                        hover
                        sx={{
                          cursor: 'pointer',
                          bgcolor: isExpanded ? '#F1F5F9' : 'inherit',
                          '& > *': { borderBottom: 'unset' },
                        }}
                        onClick={() => toggleExpandExam(exam.key)}
                      >
                        <TableCell>
                          <IconButton size="small">
                            {isExpanded ? <ExpandMoreIcon /> : <ChevronRightIcon />}
                          </IconButton>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: '#0F172A' }}>
                            {exam.exam_name}
                          </Typography>
                          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.4 }}>
                            <Typography variant="caption" color="text.secondary">
                              {exam.exam_type}
                            </Typography>
                            {exam.term_name && (
                              <Chip label={exam.term_name} size="small" sx={{ height: 18, fontSize: '0.68rem', bgcolor: '#E0F2FE', color: '#0369A1', fontWeight: 700 }} />
                            )}
                            <Chip
                              label={exam.enable_grading ? 'Grading Enabled' : 'Marks Only'}
                              size="small"
                              sx={{ height: 18, fontSize: '0.68rem', bgcolor: exam.enable_grading ? '#F3E8FF' : '#F1F5F9', color: exam.enable_grading ? '#7E22CE' : '#475569', fontWeight: 700 }}
                            />
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Chip label={exam.set_name} size="small" variant="outlined" color="primary" />
                        </TableCell>
                        <TableCell>
                          {dayjs(exam.exam_date).isValid() ? dayjs(exam.exam_date).format('DD MMM YYYY') : exam.exam_date}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={`${exam.subjects.length} Subjects`}
                            size="small"
                            sx={{ fontWeight: 700, bgcolor: '#EEF2FF', color: '#4F46E5' }}
                          />
                        </TableCell>
                        <TableCell>{getStatusChip(exam.status)}</TableCell>
                        <TableCell sx={{ textAlign: 'right' }}>
                          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }} onClick={(e) => e.stopPropagation()}>
                            {exam.status !== 'PUBLISHED' && (
                              <Tooltip title="Publish Exam Results to Parents & Students">
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="success"
                                  startIcon={<PublishIcon />}
                                  onClick={() => handlePublishExam(exam.exam_id, true, exam.academic_set_id, exam.exam_name)}
                                >
                                  Publish Exam
                                </Button>
                              </Tooltip>
                            )}
                            <Tooltip title="Delete Exam">
                              <IconButton size="small" color="error" onClick={() => handleDeleteExam(exam.exam_id)}>
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>

                      {/* Expandable nested table of subjects */}
                      <TableRow>
                        <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={7}>
                          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                            <Box sx={{ py: 2, px: 3, bgcolor: '#FAFAFA', borderRadius: 2, my: 1, border: '1px solid #E2E8F0' }}>
                              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, color: '#1E293B' }}>
                                Associated Subjects for {exam.exam_name} ({exam.set_name})
                              </Typography>
                              <Table size="small">
                                <TableHead sx={{ bgcolor: '#EDF2F7' }}>
                                  <TableRow>
                                    <TableCell sx={{ fontWeight: 700 }}>Subject Name</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Subject Type</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Teacher</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Exam Date</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Max / Pass</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Marks Entered</TableCell>
                                    <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Marks Action</TableCell>
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {exam.subjects.map((sub: any) => (
                                    <TableRow key={sub.exam_id} hover>
                                      <TableCell sx={{ fontWeight: 600 }}>{sub.subject_name}</TableCell>
                                      <TableCell>
                                        <Chip
                                          label={sub.subject_type === 'CO_SCHOLASTIC' ? 'Co-Scholastic' : 'Main Subject'}
                                          size="small"
                                          color={sub.subject_type === 'CO_SCHOLASTIC' ? 'secondary' : 'primary'}
                                          variant="outlined"
                                          sx={{ fontWeight: 600, fontSize: '0.7rem' }}
                                        />
                                      </TableCell>
                                      <TableCell>{sub.teacher_name || 'Staff'}</TableCell>
                                      <TableCell>{dayjs(sub.exam_date).isValid() ? dayjs(sub.exam_date).format('DD MMM YYYY') : sub.exam_date}</TableCell>
                                      <TableCell>{sub.max_marks} / {sub.passing_marks}</TableCell>
                                      <TableCell>
                                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                                          {sub.evaluated_count || 0} / {sub.total_students_count || exam.total_students_count || 0}
                                        </Typography>
                                      </TableCell>
                                      <TableCell sx={{ textAlign: 'right' }}>
                                        <Button
                                          size="small"
                                          variant="contained"
                                          startIcon={<MarksIcon />}
                                          onClick={() => handleOpenMarksEntry({ ...exam, ...sub })}
                                          sx={{ textTransform: 'none', fontWeight: 700 }}
                                        >
                                          Enter Marks
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </Box>
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </AppCard>
      )}

      {/* Term Master Create/Edit Dialog */}
      <Dialog open={termDialogOpen} onClose={() => setTermDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>{editingTerm ? 'Edit Academic Term' : 'Create Academic Term'}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 0.5 }}>
            <Grid item xs={12} sm={8}>
              <TextField
                label="Term Name"
                fullWidth
                required
                placeholder="e.g. Term 1, Term 2"
                value={termForm.term_name}
                onChange={(e) => setTermForm((p) => ({ ...p, term_name: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Term Code"
                fullWidth
                placeholder="e.g. T1"
                value={termForm.term_code}
                onChange={(e) => setTermForm((p) => ({ ...p, term_code: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Display Order"
                type="number"
                fullWidth
                value={termForm.display_order}
                onChange={(e) => setTermForm((p) => ({ ...p, display_order: Number(e.target.value) || 1 }))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Start Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={termForm.start_date}
                onChange={(e) => setTermForm((p) => ({ ...p, start_date: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="End Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={termForm.end_date}
                onChange={(e) => setTermForm((p) => ({ ...p, end_date: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={2}
                value={termForm.description}
                onChange={(e) => setTermForm((p) => ({ ...p, description: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={termForm.is_active}
                    onChange={(e) => setTermForm((p) => ({ ...p, is_active: e.target.checked }))}
                  />
                }
                label="Active Term"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setTermDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveTerm}>
            {editingTerm ? 'Update Term' : 'Create Term'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Schedule / Create Exam Dialog */}
      <Dialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Create Academic Exam</DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: 1 }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Select Term"
                  fullWidth
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value === '' ? '' : Number(e.target.value))}
                  helperText={activeTerms.length === 0 ? 'Create a Term in Term Master tab to group exams' : undefined}
                >
                  <MenuItem value="">No Term (General)</MenuItem>
                  {activeTerms.map((t) => (
                    <MenuItem key={t.term_id} value={t.term_id}>
                      {t.term_name}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Exam Type"
                  fullWidth
                  value={examType}
                  onChange={(e) => handleExamTypeChange(e.target.value as any)}
                >
                  <MenuItem value="UNIT_TEST">Unit Test</MenuItem>
                  <MenuItem value="MID_TERM">Mid Term</MenuItem>
                  <MenuItem value="FINAL_EXAM">Final Exam</MenuItem>
                  <MenuItem value="CUSTOM">Custom Exam</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Exam Title"
                  fullWidth
                  required
                  placeholder="e.g. Unit Test 1, Mid Term Examination"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Select Class"
                  fullWidth
                  required
                  value={selectedClassId}
                  onChange={(e) => handleClassChange(Number(e.target.value))}
                >
                  {classList.map((c) => (
                    <MenuItem key={c.class_id} value={c.class_id}>
                      {c.class_name}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Default Exam Date"
                  type="date"
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                  value={globalExamDate}
                  onChange={(e) => {
                    setGlobalExamDate(e.target.value);
                    setConfiguredSubjects((prev) =>
                      prev.map((s) => ({ ...s, exam_date: e.target.value }))
                    );
                  }}
                />
              </Grid>
              <Grid item xs={12}>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC' }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={enableGrading}
                        onChange={(e) => setEnableGrading(e.target.checked)}
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body2" fontWeight={700}>
                          Enable Grading (Yes / No)
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          When enabled, teachers can enter both Marks and Grades using your grade definitions. When disabled, marks-only flow applies.
                        </Typography>
                      </Box>
                    }
                  />
                  {enableGrading && (
                    <Box sx={{ mt: 2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                          Grade Definitions ({gradingScale.length})
                        </Typography>
                        <Button
                          size="small"
                          startIcon={<AddIcon />}
                          onClick={() => setGradingScale((prev) => [...prev, { grade: '', min_percentage: 0, max_percentage: 100 }])}
                        >
                          Add Grade
                        </Button>
                      </Box>
                      <Grid container spacing={1}>
                        {gradingScale.map((g, idx) => (
                          <Grid item xs={12} sm={6} md={4} key={idx}>
                            <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', p: 1, bgcolor: '#fff', borderRadius: 1.5, border: '1px solid #E2E8F0' }}>
                              <TextField
                                size="small"
                                label="Grade"
                                value={g.grade}
                                onChange={(e) =>
                                  setGradingScale((prev) => prev.map((it, i) => (i === idx ? { ...it, grade: e.target.value } : it)))
                                }
                                sx={{ width: 70 }}
                              />
                              <TextField
                                size="small"
                                label="Min %"
                                type="number"
                                value={g.min_percentage}
                                onChange={(e) =>
                                  setGradingScale((prev) => prev.map((it, i) => (i === idx ? { ...it, min_percentage: Number(e.target.value) } : it)))
                                }
                                sx={{ width: 70 }}
                              />
                              <TextField
                                size="small"
                                label="Max %"
                                type="number"
                                value={g.max_percentage}
                                onChange={(e) =>
                                  setGradingScale((prev) => prev.map((it, i) => (i === idx ? { ...it, max_percentage: Number(e.target.value) } : it)))
                                }
                                sx={{ width: 70 }}
                              />
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => setGradingScale((prev) => prev.filter((_, i) => i !== idx))}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          </Grid>
                        ))}
                      </Grid>
                    </Box>
                  )}
                </Paper>
              </Grid>
            </Grid>

            {/* Configured Subjects Section */}
            <Box sx={{ mt: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Configured Subjects for this Exam ({configuredSubjects.length})
                </Typography>
                <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={handleAddManualSubject}>
                  Add Subject
                </Button>
              </Box>

              {loadingSubjects ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                  Loading subjects for selected class...
                </Typography>
              ) : configuredSubjects.length === 0 ? (
                <Box sx={{ p: 3, textAlign: 'center', bgcolor: 'background.default', borderRadius: 1 }}>
                  <Typography variant="body2" color="text.secondary">
                    No subjects automatically found for this class. Click <strong>Add Subject</strong> to manually add subjects.
                  </Typography>
                </Box>
              ) : (
                <Table size="small" sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                  <TableHead>
                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                      <TableCell sx={{ fontWeight: 700 }}>Subject</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 155 }}>Subject Type</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Section / Teacher</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 100 }}>Max Marks</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 100 }}>Pass Marks</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 135 }}>Date</TableCell>
                      <TableCell align="right" sx={{ width: 50 }}></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {configuredSubjects.map((sub, idx) => (
                      <TableRow key={idx}>
                        <TableCell>
                          <TextField
                            size="small"
                            fullWidth
                            value={sub.subject_name}
                            onChange={(e) => handleSubjectFieldChange(idx, 'subject_name', e.target.value)}
                            placeholder="Subject Name"
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            select
                            size="small"
                            fullWidth
                            value={sub.subject_type || 'MAIN'}
                            onChange={(e) => handleSubjectFieldChange(idx, 'subject_type', e.target.value)}
                          >
                            <MenuItem value="MAIN">Main Subject</MenuItem>
                            <MenuItem value="CO_SCHOLASTIC">Co-Scholastic</MenuItem>
                          </TextField>
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {sub.set_name ? `Section ${sub.set_name}` : ''}
                          </Typography>
                          <Typography variant="body2">
                            {sub.teacher_name || '-'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            type="number"
                            value={sub.max_marks}
                            onChange={(e) => handleSubjectFieldChange(idx, 'max_marks', Number(e.target.value))}
                            inputProps={{ min: 1 }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            type="number"
                            value={sub.passing_marks}
                            onChange={(e) => handleSubjectFieldChange(idx, 'passing_marks', Number(e.target.value))}
                            inputProps={{ min: 0 }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            type="date"
                            InputLabelProps={{ shrink: true }}
                            value={sub.exam_date}
                            onChange={(e) => handleSubjectFieldChange(idx, 'exam_date', e.target.value)}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <IconButton size="small" color="error" onClick={() => handleRemoveSubject(idx)}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Box>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleCreateSubmit}>
            Save & Create Exam
          </Button>
        </DialogActions>
      </Dialog>

      {/* Marks Spreadsheet Dialog */}
      <Dialog open={marksDialogOpen} onClose={() => setMarksDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {selectedExam?.exam_name} — Marks Spreadsheet
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Class: {selectedExam?.set_name} | Subject: {selectedExam?.subject_name} | Max Marks: {selectedExam?.max_marks} | Pass: {selectedExam?.passing_marks}
            </Typography>
          </Box>
          <Button variant="contained" color="success" startIcon={<SaveIcon />} onClick={handleSaveMarksSubmit}>
            Save All Marks
          </Button>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Roll No</TableCell>
                <TableCell>Student Name</TableCell>
                <TableCell align="center">Absent</TableCell>
                <TableCell align="center" sx={{ width: 130 }}>Scored Marks</TableCell>
                {selectedExam?.enable_grading && (
                  <TableCell align="center" sx={{ width: 120 }}>Grade</TableCell>
                )}
                <TableCell>Remarks</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {marksSheet.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={selectedExam?.enable_grading ? 6 : 5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                    No enrolled students found in this class set.
                  </TableCell>
                </TableRow>
              ) : (
                marksSheet.map((st) => (
                  <TableRow key={st.student_id} hover>
                    <TableCell sx={{ fontWeight: 700 }}>{st.roll_number || '-'}</TableCell>
                    <TableCell sx={{ fontWeight: 500 }}>{st.student_name}</TableCell>
                    <TableCell align="center">
                      <Checkbox
                        checked={st.is_absent}
                        onChange={(e) => handleMarkChange(st.student_id, 'is_absent', e.target.checked)}
                      />
                    </TableCell>
                    <TableCell align="center">
                      <TextField
                        size="small"
                        type="number"
                        disabled={st.is_absent}
                        value={st.is_absent ? '' : st.scored_marks}
                        onChange={(e) => handleMarkChange(st.student_id, 'scored_marks', e.target.value)}
                        inputProps={{ min: 0, max: selectedExam?.max_marks || 100, step: 0.5, style: { textAlign: 'center', fontWeight: 600 } }}
                      />
                    </TableCell>
                    {selectedExam?.enable_grading && (
                      <TableCell align="center">
                        <TextField
                          select
                          size="small"
                          disabled={st.is_absent}
                          value={st.is_absent ? 'AB' : (st.grade || '')}
                          onChange={(e) => handleMarkChange(st.student_id, 'grade', e.target.value)}
                          sx={{ minWidth: 90 }}
                        >
                          {(selectedExam?.grading_scale && selectedExam.grading_scale.length > 0
                            ? selectedExam.grading_scale
                            : DEFAULT_GRADING_SCALE
                          ).map((g) => (
                            <MenuItem key={g.grade} value={g.grade}>
                              {g.grade}
                            </MenuItem>
                          ))}
                          <MenuItem value="F">F</MenuItem>
                          <MenuItem value="AB">AB</MenuItem>
                        </TextField>
                      </TableCell>
                    )}
                    <TableCell>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="e.g. Excellent, Good progress"
                        value={st.remarks || ''}
                        onChange={(e) => handleMarkChange(st.student_id, 'remarks', e.target.value)}
                      />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setMarksDialogOpen(false)}>Close</Button>
          <Button variant="contained" startIcon={<SaveIcon />} onClick={handleSaveMarksSubmit}>
            Save All Marks
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AcademicExamsPage;
