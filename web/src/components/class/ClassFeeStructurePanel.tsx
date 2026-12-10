import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  MenuItem,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Paper,
  IconButton,
  Tooltip,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  CircularProgress,
  alpha,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Payments as FeeIcon,
  AssignmentInd as AssignIcon,
} from '@mui/icons-material';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import { academicApi } from '../../api/academicApi';
import { feesApi } from '../../api/feesApi';
import { AcademicYear } from '../../types/academic';
import { ClassFeeItem } from '../../types/fees';

interface ClassFeeStructurePanelProps {
  classId: number;
  className?: string;
}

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

export const ClassFeeStructurePanel: React.FC<ClassFeeStructurePanelProps> = ({
  classId,
  className,
}) => {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<number>(0);
  const [items, setItems] = useState<ClassFeeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClassFeeItem | null>(null);
  const [form, setForm] = useState({
    fee_name: '',
    fee_category: 'TUITION',
    amount: '',
    academic_year_id: 0,
    due_date: '',
    notes: '',
  });

  useEffect(() => {
    academicApi
      .getYears()
      .then((res) => {
        const list: AcademicYear[] = res?.data || [];
        setYears(list);
        const active = list.find((y) => y.is_active || y.status === 'ACTIVE') || list[0];
        if (active) {
          setSelectedYearId(Number(active.academic_year_id));
        }
      })
      .catch(() => {});
  }, []);

  const loadFeeItems = useCallback(async () => {
    if (!classId || !selectedYearId) return;
    setLoading(true);
    try {
      const res = await feesApi.getClassFeeItems(selectedYearId, classId);
      if (res?.success) {
        setItems(Array.isArray(res.data) ? res.data : []);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load class fee structure');
    } finally {
      setLoading(false);
    }
  }, [classId, selectedYearId]);

  useEffect(() => {
    loadFeeItems();
  }, [loadFeeItems]);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setForm({
      fee_name: '',
      fee_category: 'TUITION',
      amount: '',
      academic_year_id: selectedYearId || years[0]?.academic_year_id || 0,
      due_date: '',
      notes: '',
    });
    setDialogOpen(true);
  };

  const handleOpenEdit = (item: ClassFeeItem) => {
    setEditingItem(item);
    setForm({
      fee_name: item.fee_name,
      fee_category: item.fee_category || 'TUITION',
      amount: String(item.amount ?? ''),
      academic_year_id: item.academic_year_id || selectedYearId,
      due_date: item.due_date ? String(item.due_date).substring(0, 10) : '',
      notes: item.notes || '',
    });
    setDialogOpen(true);
  };

  const handleSaveItem = async () => {
    const amt = Number(form.amount);
    if (!form.fee_name.trim()) {
      toast.error('Fee Name is required.');
      return;
    }
    if (!form.academic_year_id) {
      toast.error('Academic Year is required.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error('Amount must be greater than 0.');
      return;
    }
    setSaving(true);
    try {
      const res = await feesApi.saveClassFeeItem({
        ...(editingItem?.fee_item_id ? { fee_item_id: editingItem.fee_item_id } : {}),
        academic_year_id: form.academic_year_id,
        class_id: classId,
        fee_name: form.fee_name.trim(),
        fee_category: form.fee_category,
        amount: amt,
        due_date: form.due_date || undefined,
        notes: form.notes.trim() || undefined,
      });
      if (res?.success) {
        toast.success(res.message || 'Fee item saved.');
        setDialogOpen(false);
        await loadFeeItems();
      } else {
        toast.error(res?.message || 'Failed to save fee item.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save fee item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item: ClassFeeItem) => {
    if (!item.fee_item_id) return;
    if (!window.confirm(`Delete fee item "${item.fee_name}"?`)) return;
    try {
      const res = await feesApi.deleteClassFeeItem(item.fee_item_id);
      if (res?.success) {
        toast.success('Fee item deleted.');
        await loadFeeItems();
      } else {
        toast.error(res?.message || 'Failed to delete fee item.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete fee item.');
    }
  };

  const handleAssignToStudents = async () => {
    if (!selectedYearId) return;
    setAssigning(true);
    try {
      const res = await feesApi.assignClassFees({
        academic_year_id: selectedYearId,
        class_id: classId,
      });
      if (res?.success) {
        toast.success(res.message || 'Fee structure assigned to active class students.');
      } else {
        toast.error(res?.message || 'Failed to assign fees.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to assign fees.');
    } finally {
      setAssigning(false);
    }
  };

  const totalAmount = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return (
    <Card sx={{ borderRadius: 3, boxShadow: '0 2px 14px rgba(0,0,0,0.06)', mt: 3 }}>
      <CardContent sx={{ p: 3 }}>
        <Box
          display="flex"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          justifyContent="space-between"
          flexDirection={{ xs: 'column', sm: 'row' }}
          gap={2}
          mb={2.5}
        >
          <Box display="flex" alignItems="center" gap={1.5}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2,
                background: alpha('#0D9488', 0.12),
                color: '#0D9488',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FeeIcon />
            </Box>
            <Box>
              <Typography variant="h6" fontWeight={800}>
                Class Fee Structure {className ? `— ${className}` : ''}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Configure fee items, categories, due dates, and assign fees directly to class students. Total: <strong>₹{totalAmount.toLocaleString('en-IN')}</strong>
              </Typography>
            </Box>
          </Box>

          <Box display="flex" gap={1.5} flexWrap="wrap" alignItems="center">
            <TextField
              select
              size="small"
              label="Academic Year"
              value={selectedYearId || ''}
              onChange={(e) => setSelectedYearId(Number(e.target.value))}
              sx={{ minWidth: 170 }}
            >
              {years.map((y) => (
                <MenuItem key={y.academic_year_id} value={y.academic_year_id}>
                  {y.year_name} {y.is_active || y.status === 'ACTIVE' ? '(Active)' : ''}
                </MenuItem>
              ))}
            </TextField>

            <Button
              variant="outlined"
              size="small"
              startIcon={assigning ? <CircularProgress size={14} /> : <AssignIcon />}
              onClick={handleAssignToStudents}
              disabled={assigning || items.length === 0}
              sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
            >
              Assign to Class Students
            </Button>

            <Button
              variant="contained"
              size="small"
              startIcon={<AddIcon />}
              onClick={handleOpenAdd}
              sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
            >
              Add Fee Item
            </Button>
          </Box>
        </Box>

        {loading ? (
          <Box py={4} display="flex" justifyContent="center">
            <CircularProgress size={28} />
          </Box>
        ) : items.length === 0 ? (
          <Box py={4} textAlign="center">
            <Typography variant="body2" color="text.secondary">
              No fee items configured for this class in the selected academic year yet.
            </Typography>
          </Box>
        ) : (
          <Paper variant="outlined" sx={{ borderRadius: 2.5, overflow: 'hidden' }}>
            <Table size="small">
              <TableHead sx={{ bgcolor: 'rgba(0,0,0,0.02)' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Fee Name</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>Amount (₹)</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Due Date</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Notes</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.fee_item_id || item.fee_name} hover>
                    <TableCell sx={{ fontWeight: 700 }}>{item.fee_name}</TableCell>
                    <TableCell>
                      <Chip label={item.fee_category} size="small" variant="outlined" />
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 800, color: 'primary.main' }}>
                      ₹{Number(item.amount || 0).toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell>
                      {item.due_date ? dayjs(item.due_date).format('DD MMM YYYY') : '—'}
                    </TableCell>
                    <TableCell>{item.notes || '—'}</TableCell>
                    <TableCell align="right">
                      <Tooltip title="Edit Fee Item">
                        <IconButton size="small" color="primary" onClick={() => handleOpenEdit(item)}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete Fee Item">
                        <IconButton size="small" color="error" onClick={() => handleDeleteItem(item)}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                  <TableCell colSpan={2} sx={{ fontWeight: 800 }}>
                    Total Class Fee
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 900, color: 'success.main' }}>
                    ₹{totalAmount.toLocaleString('en-IN')}
                  </TableCell>
                  <TableCell colSpan={3} />
                </TableRow>
              </TableBody>
            </Table>
          </Paper>
        )}
      </CardContent>

      {/* Add / Edit Class Fee Item Dialog */}
      <Dialog open={dialogOpen} onClose={() => !saving && setDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>
          {editingItem ? 'Edit Class Fee Item' : 'Add Class Fee Item'}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 0.5 }}>
            <Grid item xs={12}>
              <TextField
                select
                fullWidth
                size="small"
                label="Academic Year"
                value={form.academic_year_id || ''}
                onChange={(e) => setForm({ ...form, academic_year_id: Number(e.target.value) })}
                disabled={Boolean(editingItem)}
              >
                {years.map((y) => (
                  <MenuItem key={y.academic_year_id} value={y.academic_year_id}>
                    {y.year_name}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                size="small"
                required
                label="Fee Name"
                placeholder="e.g. 1st Installment, Tuition Fee"
                value={form.fee_name}
                onChange={(e) => setForm({ ...form, fee_name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                select
                fullWidth
                size="small"
                label="Fee Category"
                value={form.fee_category}
                onChange={(e) => setForm({ ...form, fee_category: e.target.value })}
              >
                {FEE_CATEGORIES.map((cat) => (
                  <MenuItem key={cat} value={cat}>
                    {cat.replace('_', ' ')}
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
                label="Amount (₹)"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                inputProps={{ min: 0, step: '0.01' }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Due Date"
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
                label="Notes (Optional)"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveItem} disabled={saving}>
            {saving ? 'Saving...' : 'Save Fee Item'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
};

export default ClassFeeStructurePanel;
