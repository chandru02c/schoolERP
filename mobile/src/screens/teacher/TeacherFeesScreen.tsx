import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { OrganizationHeader } from '../../components/OrganizationHeader';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { useBackToHome } from '../../hooks/useBackToHome';
import { feesService, ParentStudentFeeData } from '../../services/feesService';
import { exportOrShareFeeReceipt } from '../../utils/feeReceiptHtml';
import { colors } from '../../theme';

const formatCurrency = (val?: number | null) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatDate = (val?: string | null) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).substring(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const TeacherFeesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const goHome = useBackToHome(navigation, 'Teacher');
  const { user } = useAuth();
  const orgFallback = user
    ? { org_id: Number(user.org_id || 0) || undefined, organization_name: user.organization_name || user.org_name }
    : undefined;
  const { activeYear, assignedSets, selectedSet, setSelectedSet } = useAcademic();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [students, setStudents] = useState<ParentStudentFeeData[]>([]);
  const [selectedHistory, setSelectedHistory] = useState<ParentStudentFeeData | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadClassFees = useCallback(async () => {
    try {
      const res = await feesService.getTeacherClassFees({
        academicYearId: activeYear?.academic_year_id ? Number(activeYear.academic_year_id) : undefined,
        classId: selectedSet?.class_id ? Number(selectedSet.class_id) : undefined,
        section: selectedSet?.section,
      });
      setStudents(res.students || []);
    } catch (err) {
      console.warn('[TeacherFeesScreen] Error fetching class fees:', err);
      setStudents([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeYear?.academic_year_id, selectedSet?.class_id, selectedSet?.section]);

  useEffect(() => {
    setLoading(true);
    loadClassFees();
  }, [loadClassFees]);

  const handleOpenHistory = async (stu: ParentStudentFeeData) => {
    setSelectedHistory(stu);
    setHistoryLoading(true);
    try {
      const full = await feesService.getStudentFeeHistory(
        stu.student_id,
        activeYear?.academic_year_id ? Number(activeYear.academic_year_id) : undefined
      );
      if (full) setSelectedHistory(full);
    } catch {
      // Keep summary data cleanly on error
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <OrganizationHeader
        title="Class Fee Status"
        showBack
        onBack={goHome}
        onNotificationPress={() => navigation.navigate('TeacherNotifications')}
        onProfilePress={() => navigation.navigate('TeacherProfile')}
      />

      {assignedSets.length > 0 && (
        <View style={styles.setBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {assignedSets.map((s) => {
              const isSelected = selectedSet?.academic_set_id === s.academic_set_id;
              return (
                <TouchableOpacity
                  key={s.academic_set_id}
                  style={[styles.chip, isSelected && styles.chipActive]}
                  onPress={() => setSelectedSet(s)}
                >
                  <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                    {s.class_name} - {s.section}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadClassFees();
            }}
            colors={[colors.primary]}
          />
        }
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.muted}>Loading student fee status...</Text>
          </View>
        ) : students.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="wallet-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Fee Records Found</Text>
            <Text style={styles.muted}>
              Configure a Class Fee Structure in Admin Web to view assigned fees.
            </Text>
          </View>
        ) : (
          students.map((stu) => (
            <TouchableOpacity
              key={stu.student_id}
              style={styles.card}
              onPress={() => handleOpenHistory(stu)}
              activeOpacity={0.8}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{stu.student_name}</Text>
                  <Text style={styles.sub}>
                    {stu.class_name} {stu.section} • Adm #{stu.admission_number || stu.student_code || stu.student_id}
                  </Text>
                </View>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{stu.payment_status}</Text>
                </View>
              </View>

              <View style={styles.metrics}>
                <View style={styles.metric}>
                  <Text style={styles.mLbl}>Total</Text>
                  <Text style={styles.mVal}>{formatCurrency(stu.total_fees)}</Text>
                </View>
                <View style={styles.metric}>
                  <Text style={styles.mLbl}>Paid</Text>
                  <Text style={[styles.mVal, { color: '#059669' }]}>{formatCurrency(stu.paid_amount)}</Text>
                </View>
                <View style={styles.metric}>
                  <Text style={styles.mLbl}>Balance</Text>
                  <Text style={[styles.mVal, { color: stu.balance_amount > 0 ? '#DC2626' : '#475569' }]}>
                    {formatCurrency(stu.balance_amount)}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Student Fee Details & History Modal */}
      <Modal
        visible={Boolean(selectedHistory)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedHistory(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>
                {selectedHistory?.student_name || 'Fee Details'}
              </Text>
              <TouchableOpacity onPress={() => setSelectedHistory(null)}>
                <Ionicons name="close" size={24} color={colors.textDark} />
              </TouchableOpacity>
            </View>

            {historyLoading ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 24 }} />
            ) : selectedHistory ? (
              <ScrollView style={{ maxHeight: 420, marginTop: 10 }}>
                <Text style={styles.sectionHeading}>Payment History</Text>
                {selectedHistory.payment_history.length === 0 ? (
                  <Text style={styles.muted}>No payments recorded yet.</Text>
                ) : (
                  selectedHistory.payment_history.map((p) => (
                    <View key={p.payment_id} style={styles.histRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.histTitle}>
                          {p.particulars || p.payment_type.replace(/_/g, ' ')}
                        </Text>
                        <Text style={styles.sub}>
                          #{p.receipt_no} • {formatDate(p.payment_date)} • {p.payment_mode}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[styles.mVal, { color: '#059669' }]}>
                          {formatCurrency(p.paid_amount)}
                        </Text>
                        <TouchableOpacity
                          onPress={() =>
                            exportOrShareFeeReceipt(p, selectedHistory, 'share', orgFallback as any)
                          }
                        >
                          <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary, marginTop: 2 }}>
                            Share Receipt
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  setBar: { backgroundColor: '#fff', paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  chip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: '#F1F5F9' },
  chipActive: { backgroundColor: colors.primary },
  chipText: { fontSize: 12.5, fontWeight: '700', color: colors.textDark },
  chipTextActive: { color: '#fff' },
  scroll: { padding: 14, paddingBottom: 32 },
  center: { paddingVertical: 50, alignItems: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 10 },
  muted: { fontSize: 13, color: colors.textSecondary, marginTop: 6, textAlign: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.borderLight },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '700', color: colors.textDark },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  statusPill: { backgroundColor: '#EEF2FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  statusText: { fontSize: 11, fontWeight: '700', color: colors.primary },
  metrics: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, backgroundColor: '#F8FAFC', borderRadius: 8, padding: 10 },
  metric: { alignItems: 'center', flex: 1 },
  mLbl: { fontSize: 11, color: colors.textSecondary },
  mVal: { fontSize: 13.5, fontWeight: '700', color: colors.textDark, marginTop: 2 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.textDark },
  sectionHeading: { fontSize: 13, fontWeight: '800', color: colors.textSecondary, marginBottom: 8 },
  histRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  histTitle: { fontSize: 13, fontWeight: '700', color: colors.textDark },
});

export default TeacherFeesScreen;
