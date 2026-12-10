import React, { useMemo, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  Chip,
  IconButton,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import PrintIcon from '@mui/icons-material/Print';
import DownloadIcon from '@mui/icons-material/Download';
import { ReportCardItem } from '../../types/academic';
import {
  generateReportCardHtml,
  downloadReportCardHtml,
  printReportCardHtml,
  OrgReportCardFallback,
} from '../../utils/reportCardTemplate';

interface ReportCardPreviewDialogProps {
  open: boolean;
  reportCard: ReportCardItem | null;
  orgFallback?: OrgReportCardFallback;
  onClose: () => void;
}

const ReportCardPreviewDialog: React.FC<ReportCardPreviewDialogProps> = ({
  open,
  reportCard,
  orgFallback,
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const htmlContent = useMemo(() => {
    if (!reportCard) return '';
    return generateReportCardHtml(reportCard, orgFallback);
  }, [reportCard, orgFallback]);

  const handlePrintPdf = () => {
    if (!htmlContent) return;
    const safeStudent = (reportCard?.student_name || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeTerm = (reportCard?.term_name || 'Term').replace(/[^a-zA-Z0-9_-]+/g, '_');
    printReportCardHtml(htmlContent, `ReportCard_${safeStudent}_${safeTerm}`);
  };

  const handleDownloadHtml = () => {
    if (!reportCard || !htmlContent) return;
    const safeStudent = (reportCard.student_name || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeTerm = (reportCard.term_name || 'Term').replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadReportCardHtml(htmlContent, `ReportCard_${safeStudent}_${safeTerm}.html`);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Box>
          <Typography variant="h6" fontWeight={700}>
            Report Card Preview — {reportCard?.student_name || ''}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 0.5 }}>
            {reportCard?.term_name && <Chip size="small" label={reportCard.term_name} color="primary" />}
            {reportCard?.overall_grade && (
              <Chip size="small" label={`Grade: ${reportCard.overall_grade}`} color="success" />
            )}
            {reportCard?.percentage !== undefined && (
              <Chip size="small" label={`${Number(reportCard.percentage).toFixed(1)}%`} variant="outlined" />
            )}
            {reportCard?.class_rank && (
              <Chip size="small" label={`Rank #${reportCard.class_rank}`} color="secondary" />
            )}
            <Chip
              size="small"
              label={reportCard?.is_published ? 'PUBLISHED' : 'DRAFT / GENERATED'}
              color={reportCard?.is_published ? 'success' : 'warning'}
              variant="outlined"
            />
          </Box>
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 1.5, bgcolor: '#e2e8f0' }}>
        {htmlContent ? (
          <iframe
            ref={iframeRef}
            title="Report Card Preview"
            srcDoc={htmlContent}
            style={{
              width: '100%',
              height: '72vh',
              border: 'none',
              borderRadius: 6,
              backgroundColor: '#ffffff',
            }}
          />
        ) : (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography color="text.secondary">No report card selected.</Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5, justifyContent: 'space-between' }}>
        <Typography variant="caption" color="text.secondary">
          Tip: Click &quot;Print / Save as PDF&quot; and choose &quot;Save as PDF&quot; for an A4 branded report card.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleDownloadHtml}>
            Download HTML
          </Button>
          <Button variant="contained" startIcon={<PrintIcon />} onClick={handlePrintPdf}>
            Download PDF / Print
          </Button>
          <Button onClick={onClose}>Close</Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
};

export default ReportCardPreviewDialog;
