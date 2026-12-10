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
import { Save as SaveIcon, Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material';
import toast from 'react-hot-toast';
import { feesApi } from '../../api/feesApi';
import { ClassFeeItem, FeeStructure } from '../../types/fees';
import { ClassMaster } from '../../types/class';
import { AcademicYear } from '../../types/academic';

const FEE_CATEGORIES = [
  'TUITION',
  'ADMISSION',
  'EXAM',
  'TRANSPORT',
  'LAB_LIBRARY',
  'SPORTS',
  'ANNUAL',
  'OTHER',
];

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
  const [feeItems, setFeeItems] = useState<Array<{
    fee_item_id?: number;
    fee_name: string;
    fee_category: string;
    amount: number;
    due_date: string;
    notes: string;
  }>>([]);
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
        const existingItems: ClassFeeItem[] = Array.isArray(editingStructure.fee_items)
          ? editingStructure.fee_items
          : Array.isArray(editingStructure.fee_breakdown)
          ? (editingStructure.fee_breakdown as any[])
              .filter((b) => b?.fee_name || b?.name)
              .map((b) => ({
                fee_item_id: b.fee_item_id,
                academic_year_id: editingStructure.academic_year_id,
                class_id: editingStructure.class_id,
                fee_name: b.fee_name || b.name,
                fee_category: b.fee_category || 'OTHER',
                amount: Number(b.amount || 0),
                due_date: b.due_date || '',
                notes: b.notes || '',
              }))
          : [];

        setFeeItems(
          existingItems.map((it) => ({
            fee_item_id: it.fee_item_id,
            fee_name: it.fee_name,
            fee_category: it.fee_category || 'TUITION',
            amount: Number(it.amount || 0),
            due_date: it.due_date ? String(it.due_date).substring(0, 10) : '',
            notes: it.notes || '',
          }))
        );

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
        setFeeItems([]);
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

  const recalcFromItems = (nextItems: typeof feeItems) => {
    setFeeItems(nextItems);
    if (nextItems.length > 0) {
      let tuition = 0, admission = 0, exam = 0, transport = 0, other = 0, total = 0;
      nextItems.forEach((it) => {
        const amt = Number(it.amount || 0);
        total += amt;
        const cat = String(it.fee_category || '').toUpperCase();
        if (cat.includes('TUITION')) tuition += amt;
        else if (cat.includes('ADMISSION')) admission += amt;
        else if (cat.includes('EXAM')) exam += amt;
        else if (cat.includes('TRANSPORT')) transport += amt;
        else other += amt;
      });
      setUseCustomTotal(false);
      setForm((prev) => ({
        ...prev,
        tuition_fee: tuition,
        admission_fee: admission,
        exam_fee: exam,
        transport_fee: transport,
        other_fee: other,
        total_fee: total,
      }));
    }
  };

  const handleAddFeeItemRow = () => {
    recalcFromItems([
      ...feeItems,
      {
        fee_name: '',
        fee_category: 'TUITION',
        amount: 0,
        due_date: form.due_date || '',
        notes: '',
      },
    ]);
  };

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
    const validItems = feeItems.filter((it) => it.fee_name.trim());
    if (feeItems.length > 0 && validItems.length !== feeItems.length) {
      toast.error('Please enter a Fee Name for all added fee items or remove empty rows.');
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
        ...(validItems.length > 0
          ? {
              fee_items: validItems.map((it) => ({
                ...(it.fee_item_id ? { fee_item_id: it.fee_item_id } : {}),
                fee_name: it.fee_name.trim(),
                fee_category: it.fee_category,
                amount: Number(it.amount || 0),
                due_date: it.due_date || undefined,
                notes: it.notes.trim() || undefined,
              })),
            }
          : {}),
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
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                ITEMIZED FEE COMPONENTS (NAME, CATEGORY, AMOUNT, DUE DATE, NOTES)
              </Typography>
              <Button size="small" startIcon={<AddIcon />} onClick={handleAddFeeItemRow}>
                Add Fee Item
              </Button>
            </Box>
            {feeItems.map((item, idx) => (
              <Box
                key={idx}
                sx={{
                  p: 1.5,
                  mb: 1.2,
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 2,
                  bgcolor: '#F8FAFC',
                }}
              >
                <Grid container spacing={1.2} alignItems="center">
                  <Grid item xs={12} sm={5}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Fee Name"
                      placeholder="e.g. 1st Installment"
                      value={item.fee_name}
                      onChange={(e) => {
                        const copy = [...feeItems];
                        copy[idx] = { ...copy[idx], fee_name: e.target.value };
                        recalcFromItems(copy);
                      }}
                    />
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <TextField
                      select
                      fullWidth
                      size="small"
                      label="Category"
                      value={item.fee_category}
                      onChange={(e) => {
                        const copy = [...feeItems];
                        copy[idx] = { ...copy[idx], fee_category: e.target.value };
                        recalcFromItems(copy);
                      }}
                    >
                      {FEE_CATEGORIES.map((c) => (
                        <MenuItem key={c} value={c}>
                          {c}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid item xs={5} sm={3}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Amount (₹)"
                      value={item.amount}
                      onChange={(e) => {
                        const copy = [...feeItems];
                        copy[idx] = { ...copy[idx], amount: Math.max(0, Number(e.target.value || 0)) };
                        recalcFromItems(copy);
                      }}
                      inputProps={{ min: 0 }}
                    />
                  </Grid>
                  <Grid item xs={1}>
                    <Button
                      size="small"
                      color="error"
                      sx={{ minWidth: 32, px: 0.5 }}
                      onClick={() => recalcFromItems(feeItems.filter((_, i) => i !== idx))}
                    >
                      <DeleteIcon fontSize="small" />
                    </Button>
                  </Grid>
                  <Grid item xs={12} sm={5}>
                    <TextField
                      fullWidth
                      size="small"
                      type="date"
                      label="Due Date"
                      value={item.due_date}
                      onChange={(e) => {
                        const copy = [...feeItems];
                        copy[idx] = { ...copy[idx], due_date: e.target.value };
                        setFeeItems(copy);
                      }}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={7}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Optional Notes"
                      value={item.notes}
                      onChange={(e) => {
                        const copy = [...feeItems];
                        copy[idx] = { ...copy[idx], notes: e.target.value };
                        setFeeItems(copy);
                      }}
                    />
                  </Grid>
                </Grid>
              </Box>
            ))}
          </Grid>

          <Grid item xs={12}>
            <Divider sx={{ my: 0.5 }}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                CATEGORY TOTALS (INR)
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
