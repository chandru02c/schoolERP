/**
 * File: src/teacher/pages/TeacherExamsPage.tsx
 * Description: Exams & Marks entry module allowing teachers to view exam schedules,
 *              enter student scores for their assigned subjects, and review grade calculations.
 */

import React, { useEffect, useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  Box, Typography, Button, Chip, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Paper, Avatar, IconButton,
  Tooltip, Collapse, MenuItem, Select, FormControl, InputLabel, Alert, Checkbox,
} from '@mui/material';
import {
  Edit as EditIcon,
  Publish as PublishIcon,
  KeyboardArrowDown as ExpandMoreIcon,
  ChevronRight as ChevronRightIcon,
  Lock as LockIcon,
  CheckCircle as CheckCircleIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';

import AppCard from '../../components/common/AppCard';
import { teacherApiService } from '../services/teacherApiService';
import { academicApi } from '../../api/academicApi';
import { AcademicYear, AcademicTerm } from '../../types/academic';
import { ExamScheduleItem, ExamSubjectItem, GradingScaleItem, StudentExamMark } from '../types';
import { useAuth } from '../../hooks/useAuth';
import { sessionService } from '../../utils/sessionService';

export const TeacherExamsPage: React.FC = () => {
  const { user } = useAuth();
  const { teacherId: routeTeacherId } = useParams<{ teacherId: string }>();
  const currentTeacherId = useMemo(() => {
    const candidates = [
      routeTeacherId,
      sessionService.getTeacherId(),
      (user as any)?.teacher_id,
      user?.id,
    ];
    for (const c of candidates) {
      const parsed = Number(c);
      if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    }
    return 2;
  }, [routeTeacherId, user]);

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number | ''>('');
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<number | 'ALL'>('ALL');
  const [exams, setExams] = useState<ExamScheduleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedExamKeys, setExpandedExamKeys] = useState<Record<string, boolean>>({});

  // Active Subject for Marks Entry Modal
  const [activeExam, setActiveExam] = useState<ExamScheduleItem | null>(null);
  const [activeSubject, setActiveSubject] = useState<ExamSubjectItem | null>(null);
  const [marks, setMarks] = useState<StudentExamMark[]>([]);
  const [marksOpen, setMarksOpen] = useState(false);
  const [savingMarks, setSavingMarks] = useState(false);

  // 1. Load Academic Years & default to active year
  useEffect(() => {
    const initYears = async () => {
      try {
        const res = await academicApi.getYears();
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setAcademicYears(res.data);
          const active = res.data.find((y: AcademicYear) => y.status === 'ACTIVE' || y.is_active);
          if (active) {
            setSelectedYearId(active.academic_year_id);
          } else {
            setSelectedYearId(res.data[0].academic_year_id);
          }
        }
      } catch (e) {
        console.warn('Could not load academic years', e);
      }
    };
    initYears();
  }, []);

  // 2. Load Exams for the selected academic year & teacher
  const loadExams = async (yearId?: number) => {
    setLoading(true);
    try {
      const targetYear = yearId !== undefined ? yearId : (typeof selectedYearId === 'number' ? selectedYearId : undefined);
      const list = await teacherApiService.getExams(currentTeacherId, targetYear);
      setExams(list);
    } catch (e) {
      console.warn('Error loading teacher exams', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedYearId !== '') {
      loadExams(Number(selectedYearId));
      academicApi
        .getTerms(Number(selectedYearId))
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setTerms(res.data);
          } else {
            setTerms([]);
          }
        })
        .catch(() => setTerms([]));
    }
  }, [selectedYearId]);

  // Group exams so each unique exam is displayed only once
  const groupedExams = useMemo(() => {
    const map = new Map<string, {
      key: string;
      exam_id: number;
      exam_name: string;
      class_name: string;
      section?: string;
      set_name?: string;
      academic_set_id?: number;
      term_id?: number;
      term_name?: string;
      enable_grading?: boolean;
      grading_scale?: GradingScaleItem[] | null;
      date: string;
      is_published: boolean;
      subjects: ExamSubjectItem[];
      total_students_count?: number;
      evaluated_count?: number;
    }>();

    exams
      .filter((ex) => selectedTermId === 'ALL' || ex.term_id === selectedTermId)
      .forEach((ex) => {
      const key = `${ex.academic_set_id || ex.class_name}_${ex.exam_name}_${ex.term_id || 0}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          exam_id: ex.id,
          exam_name: ex.exam_name,
          class_name: ex.class_name,
          section: ex.section,
          set_name: ex.set_name || (ex.section ? `${ex.class_name} - ${ex.section}` : ex.class_name),
          academic_set_id: ex.academic_set_id,
          term_id: ex.term_id,
          term_name: ex.term_name,
          enable_grading: Boolean(ex.enable_grading),
          grading_scale: ex.grading_scale || null,
          date: ex.date,
          is_published: ex.is_published,
          subjects: [],
          total_students_count: ex.total_students_count || 0,
          evaluated_count: 0,
        });
      }

      const group = map.get(key)!;
      if (ex.enable_grading) {
        group.enable_grading = true;
      }
      if (Array.isArray(ex.grading_scale) && ex.grading_scale.length > 0 && !group.grading_scale) {
        group.grading_scale = ex.grading_scale;
      }
      const subList: ExamSubjectItem[] = Array.isArray(ex.subjects) && ex.subjects.length > 0
        ? ex.subjects
        : [
            {
              exam_id: ex.id,
              subject_name: ex.subject,
              subject_type: ex.subject_type || 'MAIN',
              teacher_id: ex.teacher_id,
              teacher_name: ex.teacher_name,
              max_marks: ex.max_marks,
              passing_marks: ex.pass_marks,
              exam_date: ex.date,
              term_id: ex.term_id,
              term_name: ex.term_name,
              enable_grading: ex.enable_grading,
              grading_scale: ex.grading_scale || null,
              is_published: ex.is_published,
              evaluated_count: ex.evaluated_count || 0,
              total_students_count: ex.total_students_count || 0,
              status: ex.status || (ex.is_published ? 'PUBLISHED' : 'SCHEDULED'),
              is_assigned_to_teacher: ex.is_assigned_to_teacher ?? true,
            },
          ];

      subList.forEach((sub) => {
        if (!group.subjects.some((s) => s.exam_id === sub.exam_id)) {
          group.subjects.push(sub);
          group.evaluated_count = (group.evaluated_count || 0) + (sub.evaluated_count || 0);
        }
      });
      if (group.subjects.length > 0) {
        group.is_published = group.subjects.every(
          (s) => s.status === 'PUBLISHED' || Boolean(s.is_published)
        );
      }
    });

    return Array.from(map.values());
  }, [exams, selectedTermId]);

  const toggleExpand = (key: string) => {
    setExpandedExamKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Check if teacher is assigned to a specific subject
  const canTeacherEnterMarks = (sub: ExamSubjectItem): boolean => {
    if (sub.is_assigned_to_teacher === true) return true;
    if (sub.is_assigned_to_teacher === false) return false;
    if (sub.teacher_id && currentTeacherId) {
      return Number(sub.teacher_id) === Number(currentTeacherId);
    }
    return true; // default permit if unassigned/not specified
  };

  const activeGradingEnabled = Boolean(activeSubject?.enable_grading ?? activeExam?.enable_grading);
  const activeGradingScale: GradingScaleItem[] = useMemo(() => {
    const scale = activeSubject?.grading_scale || activeExam?.grading_scale;
    if (Array.isArray(scale) && scale.length > 0) return scale;
    return [
      { grade: 'A+', min_percentage: 90, max_percentage: 100 },
      { grade: 'A', min_percentage: 80, max_percentage: 89 },
      { grade: 'B+', min_percentage: 70, max_percentage: 79 },
      { grade: 'B', min_percentage: 60, max_percentage: 69 },
      { grade: 'C', min_percentage: 50, max_percentage: 59 },
      { grade: 'D', min_percentage: 35, max_percentage: 49 },
      { grade: 'F', min_percentage: 0, max_percentage: 34 },
    ];
  }, [activeSubject, activeExam]);

  const calculateGrade = (score: number, max: number): string => {
    if (!activeGradingEnabled) return '';
    const pct = max > 0 ? (score / max) * 100 : 0;
    const sorted = [...activeGradingScale].sort((a, b) => Number(b.min_percentage) - Number(a.min_percentage));
    for (const g of sorted) {
      if (pct >= Number(g.min_percentage)) return g.grade;
    }
    return sorted[sorted.length - 1]?.grade || 'F';
  };

  const handleOpenMarks = async (exam: any, sub: ExamSubjectItem) => {
    // Subject access validation
    if (!canTeacherEnterMarks(sub)) {
      toast.error(`You are only authorized to enter marks for your assigned subjects.`);
      return;
    }
    setActiveExam(exam);
    setActiveSubject(sub);
    try {
      const m = await teacherApiService.getExamMarks(sub.exam_id);
      setMarks(m);
      setMarksOpen(true);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load student marks.');
    }
  };

  const handleMarkChange = (studentId: number, val: number) => {
    const max = activeSubject?.max_marks || 100;
    setMarks((prev) =>
      prev.map((item) => {
        if (item.student_id === studentId) {
          const safeVal = Number.isNaN(val) ? 0 : val;
          const marks_obtained = Math.min(max, Math.max(0, safeVal));
          const grade = calculateGrade(marks_obtained, max);

          return { ...item, marks_obtained, is_absent: false, grade, max_marks: max };
        }
        return item;
      })
    );
  };

  const handleAbsentToggle = (studentId: number, isAbsent: boolean) => {
    const max = activeSubject?.max_marks || 100;
    setMarks((prev) =>
      prev.map((item) => {
        if (item.student_id === studentId) {
          const nextMarks = isAbsent ? 0 : item.marks_obtained;
          const nextGrade = isAbsent ? 'AB' : calculateGrade(nextMarks, max);
          return { ...item, is_absent: isAbsent, marks_obtained: nextMarks, grade: nextGrade, max_marks: max };
        }
        return item;
      })
    );
  };

  const handleGradeChange = (studentId: number, grade: string) => {
    setMarks((prev) =>
      prev.map((item) => (item.student_id === studentId ? { ...item, grade } : item))
    );
  };

  const handleRemarksChange = (studentId: number, remarks: string) => {
    setMarks((prev) =>
      prev.map((item) => (item.student_id === studentId ? { ...item, remarks } : item))
    );
  };

  const handleSaveMarks = async () => {
    if (!activeSubject) return;
    if (!canTeacherEnterMarks(activeSubject)) {
      toast.error('Unauthorized: You are not assigned to this subject.');
      return;
    }

    setSavingMarks(true);
    try {
      await teacherApiService.saveExamMarks(activeSubject.exam_id, marks, currentTeacherId);
      toast.success(`Exam marks saved for ${activeSubject.subject_name}!`);
      setMarksOpen(false);
      loadExams();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save marks');
    } finally {
      setSavingMarks(false);
    }
  };

  const handlePublish = async (exam: {
    exam_id: number;
    academic_set_id?: number;
    exam_name: string;
  }) => {
    try {
      await teacherApiService.publishExamResults(
        exam.exam_id,
        true,
        exam.academic_set_id,
        exam.exam_name
      );
      toast.success(`Exam results for ${exam.exam_name} have been published!`);
      loadExams();
    } catch (err: any) {
      toast.error(err.message || 'Failed to publish exam');
    }
  };

  return (
    <Box>
      {/* ── Top Header Banner ── */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3.5, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h4" fontWeight={800} color="#0F172A" sx={{ letterSpacing: '-0.5px' }}>
            Exams & Marks Entry
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Input student scores for your assigned subjects, review calculations, and publish results.
          </Typography>
        </Box>

        {/* Academic Year & Term Filters */}
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 190, bgcolor: '#fff', borderRadius: 2 }}>
            <InputLabel id="academic-year-select-label">Academic Year</InputLabel>
            <Select
              labelId="academic-year-select-label"
              value={selectedYearId}
              label="Academic Year"
              onChange={(e) => {
                setSelectedYearId(Number(e.target.value));
                setSelectedTermId('ALL');
              }}
            >
              {academicYears.map((yr) => (
                <MenuItem key={yr.academic_year_id} value={yr.academic_year_id}>
                  {yr.year_name} {yr.is_active || yr.status === 'ACTIVE' ? '(Current)' : ''}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 170, bgcolor: '#fff', borderRadius: 2 }}>
            <InputLabel id="exam-term-select-label">Term</InputLabel>
            <Select
              labelId="exam-term-select-label"
              value={selectedTermId}
              label="Term"
              onChange={(e) => setSelectedTermId(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
            >
              <MenuItem value="ALL">All Terms</MenuItem>
              {terms.map((t) => (
                <MenuItem key={t.term_id} value={t.term_id}>
                  {t.term_name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button
            variant="outlined"
            size="small"
            startIcon={<RefreshIcon />}
            onClick={() => loadExams()}
            sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
          >
            Refresh
          </Button>
        </Box>
      </Box>

      {/* ── Grouped Exams Table ── */}
      <AppCard>
        <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
          <Table>
            <TableHead sx={{ bgcolor: '#F8FAFC' }}>
              <TableRow>
                <TableCell sx={{ width: 48 }} />
                <TableCell sx={{ fontWeight: 800 }}>Examination Name</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Class & Section</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Schedule Date</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Subjects Configured</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 800, textAlign: 'right' }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {groupedExams.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} sx={{ textAlign: 'center', py: 6 }}>
                    <Typography variant="body1" fontWeight={700} color="text.secondary">
                      No examinations found
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      No exams are scheduled for this academic year yet.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                groupedExams.map((exam) => {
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
                        onClick={() => toggleExpand(exam.key)}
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
                          <Box sx={{ display: 'flex', gap: 0.75, mt: 0.5, flexWrap: 'wrap' }}>
                            {exam.term_name && (
                              <Chip label={exam.term_name} size="small" color="info" variant="outlined" sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }} />
                            )}
                            <Chip
                              label={exam.enable_grading ? 'Grading Enabled' : 'Marks Only'}
                              size="small"
                              color={exam.enable_grading ? 'secondary' : 'default'}
                              variant="outlined"
                              sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
                            />
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Chip label={exam.set_name} size="small" variant="outlined" color="primary" sx={{ fontWeight: 700 }} />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{exam.date || '—'}</Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={`${exam.subjects.length} Subjects`}
                            size="small"
                            sx={{ fontWeight: 800, bgcolor: '#EEF2FF', color: '#4F46E5' }}
                          />
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={exam.is_published ? 'Published' : 'Draft / Evaluating'}
                            size="small"
                            sx={{
                              fontWeight: 800,
                              bgcolor: exam.is_published ? '#E8F5E9' : '#FEF3C7',
                              color: exam.is_published ? '#2E7D32' : '#B45309',
                            }}
                          />
                        </TableCell>
                        <TableCell sx={{ textAlign: 'right' }}>
                          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }} onClick={(e) => e.stopPropagation()}>
                            {!exam.is_published && (
                              <Button
                                size="small"
                                variant="contained"
                                startIcon={<PublishIcon />}
                                onClick={() => handlePublish(exam)}
                                sx={{ bgcolor: '#0D9488', borderRadius: 2, textTransform: 'none', fontWeight: 700, '&:hover': { bgcolor: '#0F766E' } }}
                              >
                                Publish Exam
                              </Button>
                            )}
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
                                    <TableCell sx={{ fontWeight: 700 }}>Assigned Teacher</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Max / Pass Marks</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Marks Entered</TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                                    <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Marks Action</TableCell>
                                  </TableRow>
                                </TableHead>
                                <TableBody>
                                  {exam.subjects.map((sub) => {
                                    const hasAccess = canTeacherEnterMarks(sub);
                                    return (
                                      <TableRow key={sub.exam_id} hover>
                                        <TableCell sx={{ fontWeight: 600 }}>
                                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <span>{sub.subject_name}</span>
                                            <Chip
                                              label={sub.subject_type === 'CO_SCHOLASTIC' ? 'Co-Scholastic' : 'Main'}
                                              size="small"
                                              color={sub.subject_type === 'CO_SCHOLASTIC' ? 'secondary' : 'primary'}
                                              variant="outlined"
                                              sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                                            />
                                          </Box>
                                        </TableCell>
                                        <TableCell>
                                          {sub.teacher_name ? (
                                            <Chip
                                              label={sub.teacher_name}
                                              size="small"
                                              variant="outlined"
                                              color={hasAccess ? 'success' : 'default'}
                                              sx={{ fontWeight: 600 }}
                                            />
                                          ) : (
                                            <Typography variant="caption" color="text.secondary">Unassigned</Typography>
                                          )}
                                        </TableCell>
                                        <TableCell>{sub.max_marks} / {sub.passing_marks}</TableCell>
                                        <TableCell>
                                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                            {sub.evaluated_count || 0} / {sub.total_students_count || 0}
                                          </Typography>
                                        </TableCell>
                                        <TableCell>
                                          <Chip
                                            label={sub.status || 'SCHEDULED'}
                                            size="small"
                                            sx={{ fontWeight: 700, fontSize: '0.7rem' }}
                                          />
                                        </TableCell>
                                        <TableCell sx={{ textAlign: 'right' }}>
                                          {hasAccess ? (
                                            <Button
                                              size="small"
                                              variant="contained"
                                              startIcon={<EditIcon />}
                                              onClick={() => handleOpenMarks(exam, sub)}
                                              sx={{
                                                bgcolor: '#0D9488',
                                                borderRadius: 2,
                                                textTransform: 'none',
                                                fontWeight: 700,
                                                '&:hover': { bgcolor: '#0F766E' },
                                              }}
                                            >
                                              Enter Marks
                                            </Button>
                                          ) : (
                                            <Tooltip title={`You are only authorized to enter marks for your assigned subjects (Assigned: ${sub.teacher_name || 'Other Teacher'}).`}>
                                              <span>
                                                <Button
                                                  size="small"
                                                  variant="outlined"
                                                  disabled
                                                  startIcon={<LockIcon />}
                                                  sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 600 }}
                                                >
                                                  Restricted
                                                </Button>
                                              </span>
                                            </Tooltip>
                                          )}
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                                </TableBody>
                              </Table>
                            </Box>
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </React.Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </AppCard>

      {/* ── Enter Marks Modal (Subject-Wise) ── */}
      <Dialog
        open={marksOpen}
        onClose={() => !savingMarks && setMarksOpen(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { borderRadius: 3.5 } }}
      >
        <DialogTitle sx={{ fontWeight: 800, p: 3, borderBottom: '1px solid #E2E8F0' }}>
          Enter Scores: {activeExam?.exam_name} — {activeSubject?.subject_name} ({activeExam?.set_name})
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          <Alert severity="info" sx={{ mb: 2.5, borderRadius: 2 }}>
            Entering scores for <strong>{activeSubject?.subject_name}</strong> (Max Marks: {activeSubject?.max_marks || 100}, Pass Marks: {activeSubject?.passing_marks || 35}). Only assigned faculty may submit.
          </Alert>
          <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid #E2E8F0', borderRadius: 2.5 }}>
            <Table>
              <TableHead sx={{ bgcolor: '#F8FAFC' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800 }}>Student</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Roll No</TableCell>
                  <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Absent</TableCell>
                  <TableCell sx={{ fontWeight: 800, width: 150 }}>Marks Obtained (/{activeSubject?.max_marks || 100})</TableCell>
                  {activeGradingEnabled && <TableCell sx={{ fontWeight: 800, width: 130 }}>Grade</TableCell>}
                  <TableCell sx={{ fontWeight: 800 }}>Remarks</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {marks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={activeGradingEnabled ? 6 : 5} sx={{ textAlign: 'center', py: 4 }}>
                      <Typography variant="body2" color="text.secondary">
                        No students enrolled in this class set.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  marks.map((row) => (
                    <TableRow key={row.student_id} hover>
                      <TableCell sx={{ fontWeight: 700 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Avatar
                            src={(row as any).photo || (row as any).student_photo || (row as any).avatar}
                            sx={{ width: 28, height: 28, fontSize: '0.75rem', bgcolor: '#0D9488' }}
                          >
                            {row.student_name?.[0] || 'S'}
                          </Avatar>
                          <Typography variant="body2" fontWeight={700}>
                            {row.student_name}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>#{row.roll_no}</TableCell>
                      <TableCell align="center">
                        <Checkbox
                          size="small"
                          checked={!!row.is_absent}
                          onChange={(e) => handleAbsentToggle(row.student_id, e.target.checked)}
                          color="error"
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          disabled={!!row.is_absent}
                          value={row.is_absent ? 0 : row.marks_obtained}
                          onChange={(e) => handleMarkChange(row.student_id, Number(e.target.value))}
                          inputProps={{ min: 0, max: activeSubject?.max_marks || 100 }}
                          sx={{ width: 100 }}
                        />
                      </TableCell>
                      {activeGradingEnabled && (
                        <TableCell>
                          {row.is_absent ? (
                            <Chip
                              label="AB"
                              size="small"
                              sx={{ fontWeight: 800, bgcolor: '#FEE2E2', color: '#B91C1C' }}
                            />
                          ) : (
                            <TextField
                              select
                              size="small"
                              value={row.grade || ''}
                              onChange={(e) => handleGradeChange(row.student_id, e.target.value)}
                              sx={{ minWidth: 95 }}
                            >
                              <MenuItem value="">Auto</MenuItem>
                              {activeGradingScale.map((g) => (
                                <MenuItem key={g.grade} value={g.grade}>
                                  {g.grade}
                                </MenuItem>
                              ))}
                            </TextField>
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                        <TextField
                          size="small"
                          placeholder="Optional remarks..."
                          value={row.remarks || ''}
                          onChange={(e) => handleRemarksChange(row.student_id, e.target.value)}
                          sx={{ minWidth: 160 }}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions sx={{ p: 2.5, borderTop: '1px solid #E2E8F0' }}>
          <Button onClick={() => setMarksOpen(false)} disabled={savingMarks}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleSaveMarks}
            disabled={savingMarks}
            sx={{ bgcolor: '#0D9488', '&:hover': { bgcolor: '#0F766E' } }}
          >
            {savingMarks ? 'Saving...' : 'Save Scores'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TeacherExamsPage;
