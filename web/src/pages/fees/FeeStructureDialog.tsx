/**
 * File: src/pages/fees/FeeStructureDialog.tsx
 * Description: Modal for creating/updating Class-wise and Academic Year-wise Fee Structures.
 */

import React, { useEffect, useState } from 'react';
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
  Divider,
  Alert,
  CircularProgress,
} from '@mui/material';
import { Save as SaveIcon } from '@mui/icons-material';
import toast from 'react-hot-toast';
import { feesApi } from '../../api/feesApi';
import { FeeStructure } from '../../types/fees';
import { ClassMaster } from '../../types/class';
import { AcademicYear } from '../../types/academic';

interface FeeStructureDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  years: AcademicYear[];
  classes: ClassMaster[];
  defaultYearId: number;
  editingStructure?: FeeStructure | null;
}

export const FeeStructureDialog: React.FC<FeeStructureDialogProps> = ({
  open,
  onClose,
  onSuccess,
  years,
  classes,
  defaultYearId,
  editingStructure,
}) => {
  const [saving, setSaving] = useState(false);
  const [useCustomTotal, setUseCustomTotal] = useState(false);
  const [form, setForm] = useState({
    academic_year_id: defaultYearId || 0,
    class_id: 0,
    tuition_fee: 0,
    admission_fee: 0,
    exam_fee: 0,
    transport_fee: 0,
    other_fee: 0,
    total_fee: 0,
    due_date: '',
    description: '',
    status: 'ACTIVE',
  });

  useEffect(() => {
    if (open) {
      if (editingStructure) {
        const compSum =
          Number(editingStructure.tuition_fee || 0) +
          Number(editingStructure.admission_fee || 0) +
          Number(editingStructure.exam_fee || 0) +
          Number(editingStructure.transport_fee || 0) +
          Number(editingStructure.other_fee || 0);
        setUseCustomTotal(compSum === 0 && Number(editingStructure.total_fee || 0) > 0);
        setForm({
          academic_year_id: editingStructure.academic_year_id,
          class_id: editingStructure.class_id,
          tuition_fee: Number(editingStructure.tuition_fee || 0),
          admission_fee: Number(editingStructure.admission_fee || 0),
          exam_fee: Number(editingStructure.exam_fee || 0),
          transport_fee: Number(editingStructure.transport_fee || 0),
          other_fee: Number(editingStructure.other_fee || 0),
          total_fee: Number(editingStructure.total_fee || 0),
          due_date: editingStructure.due_date ? String(editingStructure.due_date).substring(0, 10) : '',
          description: editingStructure.description || '',
          status: editingStructure.status || 'ACTIVE',
        });
      } else {
        setUseCustomTotal(false);
        setForm({
          academic_year_id: defaultYearId || years[0]?.academic_year_id || 0,
          class_id: classes[0]?.class_id || 0,
          tuition_fee: 0,
          admission_fee: 0,
          exam_fee: 0,
          transport_fee: 0,
          other_fee: 0,
          total_fee: 0,
          due_date: '',
          description: '',
          status: 'ACTIVE',
        });
      }
    }
  }, [open, editingStructure, defaultYearId, years, classes]);

  const handleComponentChange = (field: keyof typeof form, val: number) => {
    const num = isNaN(val) ? 0 : Math.max(0, val);
    setForm((prev) => {
      const next = { ...prev, [field]: num };
      if (!useCustomTotal) {
        next.total_fee =
          Number(next.tuition_fee) +
          Number(next.admission_fee) +
          Number(next.exam_fee) +
          Number(next.transport_fee) +
          Number(next.other_fee);
      }
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!form.academic_year_id || !form.class_id) {
      toast.error('Academic Year and Class are required.');
      return;
    }
    if (form.total_fee <= 0) {
      toast.error('Total Fee must be greater than zero.');
      return;
    }
    setSaving(true);
    try {
      const res = await feesApi.saveFeeStructure({
        academic_year_id: form.academic_year_id,
        class_id: form.class_id,
        total_fee: Number(form.total_fee),
        tuition_fee: Number(form.tuition_fee),
        admission_fee: Number(form.admission_fee),
        exam_fee: Number(form.exam_fee),
        transport_fee: Number(form.transport_fee),
        other_fee: Number(form.other_fee),
        due_date: form.due_date || undefined,
        description: form.description || undefined,
        status: form.status,
      });
      if (res?.success) {
        toast.success(res.message || 'Class fee structure saved successfully.');
        onSuccess();
        onClose();
      } else {
        toast.error(res?.message || 'Failed to save fee structure.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save fee structure.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ fontWeight: 800 }}>
        {editingStructure ? 'Update Class Fee Structure' : 'Configure Class Fee Structure'}
      </DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: 2 }}>
          Fee structures are managed per Class (`class_id`) and Academic Year. When students are promoted, the target class fee structure automatically applies.
        </Alert>

        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              select
              fullWidth
              size="small"
              required
              label="Academic Year"
              value={form.academic_year_id || ''}
              onChange={(e) => setForm({ ...form, academic_year_id: Number(e.target.value) })}
              disabled={!!editingStructure}
            >
              {years.map((y) => (
                <MenuItem key={y.academic_year_id} value={y.academic_year_id}>
                  {y.year_name} {y.is_active || y.status === 'ACTIVE' ? '(Active)' : ''}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              select
              fullWidth
              size="small"
              required
              label="Class"
              value={form.class_id || ''}
              onChange={(e) => setForm({ ...form, class_id: Number(e.target.value) })}
              disabled={!!editingStructure}
            >
              {classes.map((c) => (
                <MenuItem key={c.class_id} value={c.class_id}>
                  {c.class_name}
                </MenuItem>
              ))}
            </TextField>
          </Grid>

          <Grid item xs={12}>
            <Divider sx={{ my: 0.5 }}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                FEE BREAKDOWN (INR)
              </Typography>
            </Divider>
          </Grid>

          <Grid item xs={6} sm={4}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Tuition Fee"
              value={form.tuition_fee}
              onChange={(e) => handleComponentChange('tuition_fee', Number(e.target.value))}
              inputProps={{ min: 0 }}
            />
          </Grid>
          <Grid item xs={6} sm={4}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Admission Fee"
              value={form.admission_fee}
              onChange={(e) => handleComponentChange('admission_fee', Number(e.target.value))}
              inputProps={{ min: 0 }}
            />
          </Grid>
          <Grid item xs={6} sm={4}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Exam Fee"
              value={form.exam_fee}
              onChange={(e) => handleComponentChange('exam_fee', Number(e.target.value))}
              inputProps={{ min: 0 }}
            />
          </Grid>
          <Grid item xs={6} sm={6}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Transport Fee"
              value={form.transport_fee}
              onChange={(e) => handleComponentChange('transport_fee', Number(e.target.value))}
              inputProps={{ min: 0 }}
            />
          </Grid>
          <Grid item xs={6} sm={6}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Other Fee"
              value={form.other_fee}
              onChange={(e) => handleComponentChange('other_fee', Number(e.target.value))}
              inputProps={{ min: 0 }}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              size="small"
              type="number"
              required
              label="Total Class Fee (₹)"
              value={form.total_fee}
              onChange={(e) => {
                setUseCustomTotal(true);
                setForm({ ...form, total_fee: Math.max(0, Number(e.target.value)) });
              }}
              inputProps={{ min: 0 }}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Default Due Date"
              value={form.due_date}
              onChange={(e) => setForm({ ...form, due_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>

          <Grid item xs={12}>
            <TextField
              fullWidth
              size="small"
              multiline
              rows={2}
              label="Description / Notes"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional fee policy or installment notes"
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
        >
          {saving ? 'Saving...' : 'Save Fee Structure'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default FeeStructureDialog;
