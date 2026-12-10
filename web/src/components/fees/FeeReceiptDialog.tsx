import React, { useMemo, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  IconButton,
  FormControlLabel,
  Switch,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import PrintIcon from '@mui/icons-material/Print';
import DownloadIcon from '@mui/icons-material/Download';
import {
  FeeReceiptPayload,
  generateFeeReceiptHtml,
} from '../../utils/feeReceiptTemplate';
import {
  downloadReportCardHtml,
  printReportCardHtml,
} from '../../utils/reportCardTemplate';

interface FeeReceiptDialogProps {
  open: boolean;
  receipt: FeeReceiptPayload | null;
  onClose: () => void;
}

export const FeeReceiptDialog: React.FC<FeeReceiptDialogProps> = ({
  open,
  receipt,
  onClose,
}) => {
  const [duplicateCopy, setDuplicateCopy] = useState(true);

  const htmlContent = useMemo(() => {
    if (!receipt) return '';
    return generateFeeReceiptHtml(receipt, duplicateCopy);
  }, [receipt, duplicateCopy]);

  const handlePrint = () => {
    if (!htmlContent) return;
    const safeNo = (receipt?.receipt_no || 'Receipt').replace(/[^a-zA-Z0-9_-]+/g, '_');
    printReportCardHtml(htmlContent, `FeeReceipt_${safeNo}`);
  };

  const handleDownload = () => {
    if (!receipt || !htmlContent) return;
    const safeNo = (receipt.receipt_no || 'Receipt').replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadReportCardHtml(htmlContent, `FeeReceipt_${safeNo}.html`);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Box>
          <Typography variant="h6" fontWeight={700}>
            Fee Receipt #{receipt?.receipt_no || ''}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {receipt?.student_name || ''} • Paid ₹{Number(receipt?.paid_amount || 0).toLocaleString('en-IN')}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={duplicateCopy}
                onChange={(e) => setDuplicateCopy(e.target.checked)}
              />
            }
            label={<Typography variant="caption">Dual Copy</Typography>}
          />
          <IconButton onClick={onClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 1.5, bgcolor: '#e2e8f0' }}>
        {htmlContent ? (
          <iframe
            title="Fee Receipt Preview"
            srcDoc={htmlContent}
            style={{
              width: '100%',
              height: '70vh',
              border: 'none',
              borderRadius: 6,
              backgroundColor: '#ffffff',
            }}
          />
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5, justifyContent: 'space-between' }}>
        <Typography variant="caption" color="text.secondary">
          Click &quot;Download / Print PDF&quot; and select &quot;Save as PDF&quot; to save a branded A4 receipt.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={handleDownload}>
            Download HTML
          </Button>
          <Button variant="contained" startIcon={<PrintIcon />} onClick={handlePrint}>
            Download / Print PDF
          </Button>
          <Button onClick={onClose}>Close</Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
};

export default FeeReceiptDialog;
