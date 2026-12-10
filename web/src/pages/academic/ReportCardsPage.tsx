import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
  Paper,
  Alert,
  Tooltip,
  IconButton,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import PublishIcon from '@mui/icons-material/Publish';
import VisibilityIcon from '@mui/icons-material/Visibility';
import PrintIcon from '@mui/icons-material/Print';
import DownloadIcon from '@mui/icons-material/Download';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../../redux/store';
import {
  fetchAcademicYears,
  fetchActiveYear,
  fetchAcademicSets,
  fetchAcademicTerms,
  setSelectedYearId,
} from '../../redux/slices/academicSlice';
import { academicApi } from '../../api/academicApi';
import { organizationApi } from '../../api/organization';
import AppCard from '../../components/common/AppCard';
import ReportCardPreviewDialog from '../../components/academic/ReportCardPreviewDialog';
import { ReportCardItem } from '../../types/academic';
import {
  downloadReportCardHtml,
  generateReportCardHtml,
  OrgReportCardFallback,
  printReportCardHtml,
} from '../../utils/reportCardTemplate';
import { sessionService } from '../../utils/sessionService';
import { useAuth } from '../../hooks/useAuth';
import toast from 'react-hot-toast';

interface ReportCardsPageProps {
  teacherMode?: boolean;
}

export const ReportCardsPage: React.FC<ReportCardsPageProps> = ({ teacherMode = false }) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { teacherId: routeTeacherId } = useParams<{ teacherId?: string }>();
  const { years, activeYear, selectedYearId, sets, terms, loading: academicLoading } = useSelector(
    (state: RootState) => state.academic
  );

  const currentTeacherId = useMemo(() => {
    const candidates = [routeTeacherId, sessionService.getTeacherId(), (user as any)?.teacher_id, user?.id];
    for (const c of candidates) {
      const parsed = Number(c);
      if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    }
    return 0;
  }, [routeTeacherId, user]);

  const currentYearId =
    selectedYearId ||
    activeYear?.academic_year_id ||
    years.find((y) => y.is_active || y.status === 'ACTIVE')?.academic_year_id ||
    years[0]?.academic_year_id ||
    0;

  const [teacherAssignedSetIds, setTeacherAssignedSetIds] = useState<number[] | null>(null);
  const [teacherSetsLoading, setTeacherSetsLoading] = useState<boolean>(false);
  const [selectedSetId, setSelectedSetId] = useState<number>(0);
  const [selectedTermId, setSelectedTermId] = useState<number>(0);
  const [reportCards, setReportCards] = useState<ReportCardItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [previewCard, setPreviewCard] = useState<ReportCardItem | null>(null);
  const [orgFallback, setOrgFallback] = useState<OrgReportCardFallback | undefined>(undefined);

  useEffect(() => {
    dispatch(fetchAcademicYears());
    dispatch(fetchActiveYear());
    organizationApi
      .getDetails()
      .then((res) => {
        if (res.success && res.data) {
          setOrgFallback(res.data as OrgReportCardFallback);
        }
      })
      .catch(() => {
        const cachedOrg = sessionService.getOrganization();
        if (cachedOrg) {
          setOrgFallback(cachedOrg as OrgReportCardFallback);
        }
      });
  }, [dispatch]);

  useEffect(() => {
    if (!currentYearId) return;
    dispatch(fetchAcademicSets({ academicYearId: currentYearId }));
    dispatch(fetchAcademicTerms({ academicYearId: currentYearId }));

    if (teacherMode && currentTeacherId > 0) {
      setTeacherSetsLoading(true);
      setTeacherAssignedSetIds(null);
      academicApi
        .getTeacherAssignments(currentTeacherId, currentYearId)
        .then((res) => {
          const ctIds = (res.data?.class_teacher_sets || []).map((s: any) => Number(s.academic_set_id));
          const stIds = (res.data?.subject_teacher_sets || []).map((s: any) => Number(s.academic_set_id));
          setTeacherAssignedSetIds(Array.from(new Set([...ctIds, ...stIds])).filter((id) => id > 0));
        })
        .catch(() => setTeacherAssignedSetIds([]))
        .finally(() => setTeacherSetsLoading(false));
    } else {
      setTeacherAssignedSetIds(null);
      setTeacherSetsLoading(false);
    }
  }, [dispatch, currentYearId, teacherMode, currentTeacherId]);

  const availableSets = useMemo(() => {
    if (!teacherMode) return sets;
    if (teacherAssignedSetIds === null) return [];
    return sets.filter((s) => teacherAssignedSetIds.includes(Number(s.academic_set_id)));
  }, [sets, teacherMode, teacherAssignedSetIds]);

  useEffect(() => {
    if (
      availableSets.length > 0 &&
      (!selectedSetId || !availableSets.some((s) => s.academic_set_id === selectedSetId))
    ) {
      setSelectedSetId(availableSets[0].academic_set_id);
    } else if (availableSets.length === 0) {
      setSelectedSetId(0);
    }
  }, [availableSets, selectedSetId]);

  const activeTerms = useMemo(
    () => (terms || []).filter((t) => t.is_active || t.status === 'ACTIVE'),
    [terms]
  );

  useEffect(() => {
    const preferredTerms = activeTerms.length > 0 ? activeTerms : terms || [];
    if (
      preferredTerms.length > 0 &&
      (!selectedTermId || !terms.some((t) => t.term_id === selectedTermId))
    ) {
      setSelectedTermId(preferredTerms[0].term_id);
    } else if ((terms || []).length === 0) {
      setSelectedTermId(0);
    }
  }, [activeTerms, terms, selectedTermId]);

  const loadReportCards = async () => {
    if (!currentYearId || !selectedSetId || !selectedTermId) {
      setReportCards([]);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await academicApi.getReportCards({
        academicYearId: currentYearId,
        academicSetId: selectedSetId,
        termId: selectedTermId,
      });
      if (res.success) {
        setReportCards(Array.isArray(res.data) ? res.data : []);
      } else {
        setReportCards([]);
        if (res.message) setLoadError(res.message);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to fetch report cards';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReportCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentYearId, selectedSetId, selectedTermId]);

  const handleGenerate = async () => {
    if (!currentYearId || !selectedSetId || !selectedTermId) {
      toast.error('Please select Academic Year, Class & Section, and Term.');
      return;
    }
    setGenerating(true);
    try {
      const res = await academicApi.generateReportCards({
        academic_year_id: currentYearId,
        academic_set_id: selectedSetId,
        term_id: selectedTermId,
      });
      if (res.success) {
        toast.success(
          res.message ||
            `Generated ${res.data?.generated_count ?? ''} report cards successfully.`
        );
        await loadReportCards();
      } else {
        toast.error(res.message || 'Failed to generate report cards');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate report cards');
    } finally {
      setGenerating(false);
    }
  };

  const handlePublish = async () => {
    if (!currentYearId || !selectedSetId || !selectedTermId) {
      toast.error('Please select Academic Year, Class & Section, and Term.');
      return;
    }
    if (reportCards.length === 0) {
      toast.error('Please generate report cards first before publishing.');
      return;
    }
    setPublishing(true);
    try {
      const res = await academicApi.publishReportCards({
        academic_year_id: currentYearId,
        academic_set_id: selectedSetId,
        term_id: selectedTermId,
      });
      if (res.success) {
        toast.success(
          res.message || 'Report cards published and parents notified!'
        );
        await loadReportCards();
      } else {
        toast.error(res.message || 'Failed to publish report cards');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to publish report cards');
    } finally {
      setPublishing(false);
    }
  };

  const handleDirectPrint = (rc: ReportCardItem) => {
    const html = generateReportCardHtml(rc, orgFallback);
    const safeStudent = (rc.student_name || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeTerm = (rc.term_name || 'Term').replace(/[^a-zA-Z0-9_-]+/g, '_');
    printReportCardHtml(html, `ReportCard_${safeStudent}_${safeTerm}`);
  };

  const handleDirectDownload = (rc: ReportCardItem) => {
    const html = generateReportCardHtml(rc, orgFallback);
    const safeStudent = (rc.student_name || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeTerm = (rc.term_name || 'Term').replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadReportCardHtml(html, `ReportCard_${safeStudent}_${safeTerm}.html`);
  };

  const selectedTerm = terms.find((t) => t.term_id === selectedTermId);
  const selectedSet = availableSets.find((s) => s.academic_set_id === selectedSetId);
  const publishedCount = reportCards.filter((rc) => rc.is_published || rc.status === 'PUBLISHED').length;
  const allPublished = reportCards.length > 0 && publishedCount === reportCards.length;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography variant="h5" fontWeight={700}>
            Report Card Management
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Generate A4 branded term report cards from published exams &amp; attendance, preview/download/print PDFs, and publish to parents.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadReportCards}
            disabled={loading || !selectedSetId || !selectedTermId}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={generating ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
            onClick={handleGenerate}
            disabled={generating || !currentYearId || !selectedSetId || !selectedTermId}
          >
            {generating ? 'Generating...' : 'Generate Report Cards'}
          </Button>
          {!teacherMode && (
            <Button
              variant="contained"
              color="success"
              startIcon={
                publishing ? (
                  <CircularProgress size={16} color="inherit" />
                ) : allPublished ? (
                  <CheckCircleIcon />
                ) : (
                  <PublishIcon />
                )
              }
              onClick={handlePublish}
              disabled={publishing || reportCards.length === 0}
            >
              {publishing
                ? 'Publishing...'
                : allPublished
                ? 'Re-Publish Report Cards'
                : 'Publish Report Cards'}
            </Button>
          )}
        </Box>
      </Box>

      {/* Filter Bar */}
      <AppCard sx={{ mb: 3 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
            gap: 2,
          }}
        >
          <TextField
            select
            size="small"
            label="Academic Year"
            value={currentYearId || ''}
            onChange={(e) => {
              dispatch(setSelectedYearId(Number(e.target.value)));
              setSelectedSetId(0);
              setSelectedTermId(0);
            }}
          >
            {years.map((y) => (
              <MenuItem key={y.academic_year_id} value={y.academic_year_id}>
                {y.year_name} {y.is_active || y.status === 'ACTIVE' ? '(Active)' : ''}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Class & Section"
            value={selectedSetId || ''}
            onChange={(e) => setSelectedSetId(Number(e.target.value))}
          >
            {availableSets.length === 0 ? (
              <MenuItem value="" disabled>
                {teacherMode ? 'No assigned classes available' : 'No classes available'}
              </MenuItem>
            ) : (
              availableSets.map((s) => (
                <MenuItem key={s.academic_set_id} value={s.academic_set_id}>
                  {s.class_name} - {s.section} ({s.set_name})
                </MenuItem>
              ))
            )}
          </TextField>

          <TextField
            select
            size="small"
            label="Term"
            value={selectedTermId || ''}
            onChange={(e) => setSelectedTermId(Number(e.target.value))}
          >
            {terms.length === 0 ? (
              <MenuItem value="" disabled>
                No terms configured — create a term in Exams &amp; Marks first
              </MenuItem>
            ) : (
              terms.map((t) => (
                <MenuItem key={t.term_id} value={t.term_id}>
                  {t.term_name} {t.is_active ? '' : '(Inactive)'}
                </MenuItem>
              ))
            )}
          </TextField>
        </Box>

        {selectedSet && selectedTerm && (
          <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip
              size="small"
              label={`Class: ${selectedSet.class_name} - ${selectedSet.section}`}
              variant="outlined"
            />
            <Chip size="small" label={`Term: ${selectedTerm.term_name}`} color="primary" variant="outlined" />
            <Chip
              size="small"
              label={`Generated: ${reportCards.length}`}
              color="info"
              variant="outlined"
            />
            <Chip
              size="small"
              label={`Published: ${publishedCount} / ${reportCards.length}`}
              color={allPublished ? 'success' : 'warning'}
            />
          </Box>
        )}
      </AppCard>

      {loadError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {loadError}
        </Alert>
      )}

      {terms.length === 0 && !loading && !academicLoading && currentYearId > 0 && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          action={
            <Button
              size="small"
              color="inherit"
              onClick={() =>
                navigate(
                  teacherMode
                    ? `/teacher/${currentTeacherId || sessionService.getTeacherId() || '2'}/exams`
                    : `/admin/${routeTeacherId || sessionService.getTeacherId() || '1'}/exams`
                )
              }
            >
              Go to Exams &amp; Marks
            </Button>
          }
        >
          No academic terms exist yet for this academic year. Create Term 1 / Term 2 under <strong>Exams &amp; Marks → Term Master</strong> first.
        </Alert>
      )}

      <AppCard>
        {loading || academicLoading || teacherSetsLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
            <CircularProgress />
          </Box>
        ) : reportCards.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 5 }}>
            <Typography variant="body1" fontWeight={600} gutterBottom>
              No report cards generated for this class and term yet.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Make sure exams under <strong>{selectedTerm?.term_name || 'the selected term'}</strong> have marks entered and are published, then click <strong>Generate Report Cards</strong>.
            </Typography>
          </Box>
        ) : (
          <Paper variant="outlined" sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell><strong>Rank</strong></TableCell>
                  <TableCell><strong>Roll / Adm No.</strong></TableCell>
                  <TableCell><strong>Student Name</strong></TableCell>
                  <TableCell align="right"><strong>Total Marks</strong></TableCell>
                  <TableCell align="right"><strong>Percentage</strong></TableCell>
                  <TableCell align="center"><strong>Overall Grade</strong></TableCell>
                  <TableCell align="center"><strong>Attendance</strong></TableCell>
                  <TableCell align="center"><strong>Status</strong></TableCell>
                  <TableCell align="right"><strong>Actions</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {reportCards.map((rc) => (
                  <TableRow key={rc.report_card_id} hover>
                    <TableCell>
                      {rc.class_rank ? (
                        <Chip size="small" label={`#${rc.class_rank}`} color="secondary" variant="outlined" />
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {rc.roll_number || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {rc.registration_no || rc.student_code || ''}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {rc.student_name}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {Number(rc.total_obtained_marks ?? 0).toFixed(1)} /{' '}
                      {Number(rc.total_max_marks ?? 0).toFixed(0)}
                    </TableCell>
                    <TableCell align="right">
                      <strong>{Number(rc.percentage ?? 0).toFixed(1)}%</strong>
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        size="small"
                        label={rc.overall_grade || '—'}
                        color="primary"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell align="center">
                      {rc.present_days ?? 0} / {rc.total_working_days ?? 0} (
                      {Number(rc.attendance_percentage ?? 0).toFixed(0)}%)
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        size="small"
                        label={rc.is_published ? 'PUBLISHED' : 'GENERATED'}
                        color={rc.is_published ? 'success' : 'warning'}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Preview Report Card">
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => setPreviewCard(rc)}
                        >
                          <VisibilityIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Download Report Card">
                        <IconButton
                          size="small"
                          color="info"
                          onClick={() => handleDirectDownload(rc)}
                        >
                          <DownloadIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Print / Save A4 PDF">
                        <IconButton
                          size="small"
                          color="success"
                          onClick={() => handleDirectPrint(rc)}
                        >
                          <PrintIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        )}
      </AppCard>

      <ReportCardPreviewDialog
        open={Boolean(previewCard)}
        reportCard={previewCard}
        orgFallback={orgFallback}
        onClose={() => setPreviewCard(null)}
      />
    </Box>
  );
};

export default ReportCardsPage;
