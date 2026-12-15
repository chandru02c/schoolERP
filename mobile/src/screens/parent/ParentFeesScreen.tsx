/**
 * File: src/screens/parent/ParentFeesScreen.tsx
 * Description: Parent Fees Screen displaying linked students' Class, Total Fees,
 *              Paid Amount, Balance Amount, Payment Status, Complete Payment History,
 *              Uploaded Payment Slips, Payment Dates, and Remarks.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { OrganizationHeader } from '../../components/OrganizationHeader';
import { useUser } from '../../context/UserContext';
import { useAcademic } from '../../context/AcademicContext';
import { useBackToHome } from '../../hooks/useBackToHome';
import { colors } from '../../theme';
import { feesService, ParentFeePaymentItem, ParentStudentFeeData } from '../../services/feesService';
import { amountToIndianWords, exportOrShareFeeReceipt } from '../../utils/feeReceiptHtml';
import { useAuth } from '../../context/AuthContext';

const formatCurrency = (val?: number | null) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatDate = (val?: string | null) => {
  if (!val) return '—';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val).substring(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getStatusBadgeStyle = (status: string) => {
  switch ((status || '').toLowerCase()) {
    case 'paid':
      return { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' };
    case 'partial':
      return { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A' };
    case 'overdue':
      return { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA' };
    case 'unassigned':
      return { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' };
    default:
      return { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA' };
  }
};

const formatPaymentType = (paymentType: string) => {
  switch ((paymentType || '').toUpperCase()) {
    case 'FULL_PAYMENT':
      return 'Full Payment';
    case 'HALF_PAYMENT':
      return 'Half Payment';
    case 'QUARTERLY_PAYMENT':
      return 'Quarterly Payment';
    case 'CUSTOM_AMOUNT':
      return 'Custom Amount';
    default:
      return paymentType || 'Fee Payment';
  }
};

export const ParentFeesScreen = ({ navigation, route }: any) => {
  const goHome = useBackToHome(navigation, 'Parent');
  const { user } = useAuth();
  const orgFallback = user
    ? { org_id: Number(user.org_id || 0) || undefined, organization_name: user.organization_name || user.org_name }
    : undefined;
  const { selectedChild, childrenList, setSelectedChild, selectStudentById } = useUser();
  const { activeYear } = useAcademic();

  const routeStudentId = route?.params?.studentId || route?.params?.student_id;
  const routePaymentId = route?.params?.payment_id;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [yearName, setYearName] = useState<string>('');
  const [studentFeeList, setStudentFeeList] = useState<ParentStudentFeeData[]>([]);
  const [activeStudentId, setActiveStudentId] = useState<number | null>(
    routeStudentId ? Number(routeStudentId) : selectedChild?.student_id ? Number(selectedChild.student_id) : null
  );
  const [previewSlip, setPreviewSlip] = useState<{ url: string; title: string } | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<ParentFeePaymentItem | null>(null);

  useEffect(() => {
    if (routeStudentId) {
      selectStudentById(routeStudentId);
      setActiveStudentId(Number(routeStudentId));
    }
  }, [routeStudentId, selectStudentById]);

  const loadFees = useCallback(async () => {
    try {
      setErrorMsg(null);
      const res = await feesService.getParentStudentFees({
        academicYearId: activeYear?.academic_year_id ? Number(activeYear.academic_year_id) : undefined,
      });
      setStudentFeeList(res.students || []);
      if (res.year_name) setYearName(res.year_name);

      if ((res.students || []).length > 0) {
        const targetId = routeStudentId
          ? Number(routeStudentId)
          : selectedChild?.student_id
          ? Number(selectedChild.student_id)
          : null;
        const found = res.students.find((s) => Number(s.student_id) === targetId) || res.students[0];
        setActiveStudentId(found.student_id);

        if (routePaymentId) {
          const matchedPay = (found.payment_history || []).find(
            (p) => Number(p.payment_id) === Number(routePaymentId)
          );
          if (matchedPay) {
            setSelectedReceipt(matchedPay);
          }
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Unable to load fees details.');
    } finally {
      setLoading(false);
    }
  }, [routeStudentId, routePaymentId, selectedChild?.student_id, activeYear?.academic_year_id]);

  useFocusEffect(
    useCallback(() => {
      loadFees();
    }, [loadFees])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadFees();
    setRefreshing(false);
  };

  const activeFeeData = useMemo(() => {
    if (studentFeeList.length === 0) return null;
    if (activeStudentId) {
      return studentFeeList.find((s) => Number(s.student_id) === Number(activeStudentId)) || studentFeeList[0];
    }
    return studentFeeList[0];
  }, [studentFeeList, activeStudentId]);

  const handleSelectStudent = (item: ParentStudentFeeData) => {
    setActiveStudentId(item.student_id);
    const matchingChild = childrenList.find((c) => Number(c.student_id) === Number(item.student_id));
    if (matchingChild) {
      setSelectedChild(matchingChild);
    }
  };

  const handleOpenSlip = async (url?: string | null, fileName?: string | null) => {
    if (!url) return;
    const lower = url.toLowerCase();
    const isImage =
      lower.includes('.png') ||
      lower.includes('.jpg') ||
      lower.includes('.jpeg') ||
      lower.includes('.webp');

    if (isImage) {
      setPreviewSlip({ url, title: fileName || 'Fee Payment Slip' });
      return;
    }

    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        setPreviewSlip({ url, title: fileName || 'Fee Payment Slip' });
      }
    } catch {
      setPreviewSlip({ url, title: fileName || 'Fee Payment Slip' });
    }
  };

  const badgeStyle = getStatusBadgeStyle(activeFeeData?.payment_status || 'Pending');

  return (
    <View style={styles.container}>
      <OrganizationHeader
        title="Fees"
        showBack
        onBack={goHome}
        onNotificationPress={() => navigation.navigate('ParentNotifications')}
        onProfilePress={() => navigation.navigate('ParentProfile')}
      />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading student fee details...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
          showsVerticalScrollIndicator={false}
        >
          {errorMsg ? (
            <View style={styles.errorCard}>
              <Ionicons name="alert-circle-outline" size={22} color={colors.error} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {/* Linked Student Switcher */}
          {studentFeeList.length > 0 && (
            <View style={styles.sectionWrap}>
              <Text style={styles.sectionLabel}>
                Linked Students {yearName ? `(${yearName})` : ''}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.studentTabs}>
                {studentFeeList.map((stu) => {
                  const isActive = activeFeeData?.student_id === stu.student_id;
                  const stuBadge = getStatusBadgeStyle(stu.payment_status);
                  return (
                    <TouchableOpacity
                      key={stu.student_id}
                      onPress={() => handleSelectStudent(stu)}
                      activeOpacity={0.85}
                      style={[styles.studentChip, isActive && styles.studentChipActive]}
                    >
                      <View style={styles.studentChipHeader}>
                        <Text style={[styles.studentChipName, isActive && styles.studentChipNameActive]} numberOfLines={1}>
                          {stu.student_name}
                        </Text>
                        <View
                          style={[
                            styles.miniStatusPill,
                            { backgroundColor: isActive ? 'rgba(255,255,255,0.2)' : stuBadge.bg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniStatusText,
                              { color: isActive ? '#FFFFFF' : stuBadge.text },
                            ]}
                          >
                            {stu.payment_status}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.studentChipClass, isActive && styles.studentChipClassActive]}>
                        {stu.class_name}
                        {stu.section ? ` • Sec ${stu.section}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {!activeFeeData ? (
            <View style={styles.emptyCard}>
              <Ionicons name="wallet-outline" size={44} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No Fee Records Available</Text>
              <Text style={styles.emptySub}>
                Fee details for linked students will appear here once configured by school admin.
              </Text>
            </View>
          ) : (
            <>
              {/* Overview Fee Card */}
              <View style={styles.summaryCard}>
                <View style={styles.summaryTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stuTitle}>{activeFeeData.student_name}</Text>
                    <Text style={styles.stuMeta}>
                      {activeFeeData.class_name}
                      {activeFeeData.section ? ` • Section ${activeFeeData.section}` : ''}
                      {activeFeeData.admission_number ? ` • Adm #${activeFeeData.admission_number}` : ''}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: badgeStyle.bg, borderColor: badgeStyle.border },
                    ]}
                  >
                    <Text style={[styles.statusBadgeText, { color: badgeStyle.text }]}>
                      {activeFeeData.payment_status}
                    </Text>
                  </View>
                </View>

                <View style={styles.metricsGrid}>
                  <View style={styles.metricBox}>
                    <Text style={styles.metricLabel}>Total Fees</Text>
                    <Text style={styles.metricValue}>{formatCurrency(activeFeeData.total_fees)}</Text>
                  </View>
                  <View style={[styles.metricBox, styles.metricBoxPaid]}>
                    <Text style={styles.metricLabel}>Paid Amount</Text>
                    <Text style={[styles.metricValue, { color: '#047857' }]}>
                      {formatCurrency(activeFeeData.paid_amount)}
                    </Text>
                  </View>
                  <View style={[styles.metricBox, styles.metricBoxBalance]}>
                    <Text style={styles.metricLabel}>Balance</Text>
                    <Text
                      style={[
                        styles.metricValue,
                        { color: activeFeeData.balance_amount > 0 ? '#DC2626' : '#475569' },
                      ]}
                    >
                      {formatCurrency(activeFeeData.balance_amount)}
                    </Text>
                  </View>
                </View>

                {activeFeeData.due_date ? (
                  <View style={styles.dueBar}>
                    <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                    <Text style={styles.dueText}>
                      Fee Due Date: <Text style={{ fontWeight: '700' }}>{formatDate(activeFeeData.due_date)}</Text>
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Class Fee Breakdown (Itemized Fee Structure or Legacy Buckets) */}
              {(activeFeeData.fee_items && activeFeeData.fee_items.length > 0) ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.cardHeading}>Class Fee Structure ({activeFeeData.class_name})</Text>
                  {activeFeeData.fee_items.map((item, idx) => (
                    <View key={item.fee_item_id || idx} style={styles.breakdownRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={styles.breakdownLabel}>
                          {item.fee_name} ({item.fee_category})
                        </Text>
                        {(item.due_date || item.notes) && (
                          <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2 }}>
                            {item.due_date ? `Due: ${formatDate(item.due_date)}` : ''}
                            {item.due_date && item.notes ? ' • ' : ''}
                            {item.notes || ''}
                          </Text>
                        )}
                      </View>
                      <Text style={styles.breakdownVal}>{formatCurrency(item.amount)}</Text>
                    </View>
                  ))}
                </View>
              ) : activeFeeData.fee_breakdown ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.cardHeading}>Class Fee Breakdown ({activeFeeData.class_name})</Text>
                  {[
                    { label: 'Tuition Fee', val: activeFeeData.fee_breakdown.tuition_fee },
                    { label: 'Admission Fee', val: activeFeeData.fee_breakdown.admission_fee },
                    { label: 'Exam Fee', val: activeFeeData.fee_breakdown.exam_fee },
                    { label: 'Transport Fee', val: activeFeeData.fee_breakdown.transport_fee },
                    { label: 'Other Charges', val: activeFeeData.fee_breakdown.other_fee },
                  ]
                    .filter((row) => Number(row.val || 0) > 0)
                    .map((row) => (
                      <View key={row.label} style={styles.breakdownRow}>
                        <Text style={styles.breakdownLabel}>{row.label}</Text>
                        <Text style={styles.breakdownVal}>{formatCurrency(row.val)}</Text>
                      </View>
                    ))}
                </View>
              ) : null}

              {/* Uploaded Payment Slips Quick Section */}
              {activeFeeData.uploaded_slips.length > 0 && (
                <View style={styles.sectionCard}>
                  <Text style={styles.cardHeading}>Uploaded Payment Slips</Text>
                  {activeFeeData.uploaded_slips.map((slip) => (
                    <TouchableOpacity
                      key={`${slip.payment_id}-${slip.receipt_no}`}
                      style={styles.slipRow}
                      onPress={() => handleOpenSlip(slip.receipt_url, slip.receipt_file_name || slip.receipt_no)}
                    >
                      <View style={styles.slipIcon}>
                        <Ionicons name="document-text-outline" size={20} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.slipTitle} numberOfLines={1}>
                          {slip.receipt_file_name || `Receipt ${slip.receipt_no}`}
                        </Text>
                        <Text style={styles.slipSub}>
                          {slip.receipt_no} • {formatDate(slip.payment_date)} • {formatCurrency(slip.paid_amount)}
                        </Text>
                      </View>
                      <Ionicons name="open-outline" size={18} color={colors.primary} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Complete Payment History */}
              <View style={styles.sectionCard}>
                <View style={styles.cardHeadingRow}>
                  <Text style={styles.cardHeading}>Complete Payment History</Text>
                  <Text style={styles.historyCount}>
                    {activeFeeData.payment_history.length} transaction(s)
                  </Text>
                </View>

                {activeFeeData.payment_history.length === 0 ? (
                  <Text style={styles.noHistoryText}>No payments have been recorded yet.</Text>
                ) : (
                  activeFeeData.payment_history.map((pay: ParentFeePaymentItem) => (
                    <View key={pay.payment_id} style={styles.historyItem}>
                      <View style={styles.historyTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.historyType}>
                            {pay.particulars || formatPaymentType(pay.payment_type)}
                          </Text>
                          <Text style={styles.historyMeta}>
                            {formatDate(pay.payment_date)} • {pay.payment_mode}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.historyAmount}>{formatCurrency(pay.paid_amount)}</Text>
                          <Text style={styles.receiptTag}>#{pay.receipt_no}</Text>
                        </View>
                      </View>

                      {pay.remarks ? (
                        <Text style={styles.historyRemarks}>Remarks: {pay.remarks}</Text>
                      ) : null}

                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                        <TouchableOpacity
                          style={[styles.viewSlipBtn, { marginTop: 0 }]}
                          onPress={() => setSelectedReceipt(pay)}
                        >
                          <Ionicons name="document-text-outline" size={15} color={colors.primary} />
                          <Text style={styles.viewSlipText}>View Receipt PDF</Text>
                        </TouchableOpacity>
                        {pay.receipt_url ? (
                          <TouchableOpacity
                            style={[styles.viewSlipBtn, { marginTop: 0 }]}
                            onPress={() => handleOpenSlip(pay.receipt_url, pay.receipt_file_name || pay.receipt_no)}
                          >
                            <Ionicons name="receipt-outline" size={15} color={colors.primary} />
                            <Text style={styles.viewSlipText}>
                              Uploaded Slip
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  ))
                )}
              </View>
            </>
          )}
        </ScrollView>
      )}

      {/* Slip Image Preview Modal */}
      <Modal
        visible={Boolean(previewSlip)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewSlip(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {previewSlip?.title || 'Payment Slip'}
              </Text>
              <TouchableOpacity onPress={() => setPreviewSlip(null)}>
                <Ionicons name="close" size={24} color={colors.textDark} />
              </TouchableOpacity>
            </View>
            {previewSlip?.url ? (
              <Image
                source={{ uri: previewSlip.url }}
                style={styles.slipImage}
                resizeMode="contain"
              />
            ) : null}
            <TouchableOpacity
              style={styles.modalOpenBtn}
              onPress={() => {
                if (previewSlip?.url) Linking.openURL(previewSlip.url).catch(() => {});
              }}
            >
              <Text style={styles.modalOpenBtnText}>Open in Browser</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Branded Fee Receipt Preview & Export Modal */}
      <Modal
        visible={Boolean(selectedReceipt && activeFeeData)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedReceipt(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                Fee Receipt #{selectedReceipt?.receipt_no || ''}
              </Text>
              <TouchableOpacity onPress={() => setSelectedReceipt(null)}>
                <Ionicons name="close" size={24} color={colors.textDark} />
              </TouchableOpacity>
            </View>

            {selectedReceipt && activeFeeData ? (
              <ScrollView style={{ maxHeight: 420 }}>
                <View style={{ borderWidth: 1.5, borderColor: '#111827', padding: 12, borderRadius: 4, backgroundColor: '#fff' }}>
                  <Text style={{ textAlign: 'center', fontSize: 15, fontWeight: '800', color: '#111827' }}>
                    {String(
                      activeFeeData.organization?.organization_name ||
                        orgFallback?.organization_name ||
                        'School ERP Academy'
                    ).toUpperCase()}
                  </Text>
                  <Text style={{ textAlign: 'center', fontSize: 11, fontWeight: '700', marginTop: 4, marginBottom: 10 }}>
                    FEES RECEIPT {activeFeeData.year_name || yearName}
                  </Text>

                  <View style={{ gap: 3, marginBottom: 10 }}>
                    <Text style={{ fontSize: 12 }}>
                      <Text style={{ fontWeight: '700' }}>Receipt No.: </Text>{selectedReceipt.receipt_no}
                    </Text>
                    <Text style={{ fontSize: 12 }}>
                      <Text style={{ fontWeight: '700' }}>Admission No.: </Text>{activeFeeData.admission_number || '—'}
                    </Text>
                    <Text style={{ fontSize: 12 }}>
                      <Text style={{ fontWeight: '700' }}>Student Name: </Text>{activeFeeData.student_name}
                    </Text>
                    <Text style={{ fontSize: 12 }}>
                      <Text style={{ fontWeight: '700' }}>Father's Name: </Text>{activeFeeData.father_name || '—'}
                    </Text>
                    <Text style={{ fontSize: 12 }}>
                      <Text style={{ fontWeight: '700' }}>Grade: </Text>{activeFeeData.class_name} {activeFeeData.section}
                    </Text>
                    <Text style={{ fontSize: 12 }}>
                      <Text style={{ fontWeight: '700' }}>Date of Pay: </Text>{formatDate(selectedReceipt.payment_date)}
                    </Text>
                  </View>

                  <View style={{ borderWidth: 1, borderColor: '#111827', padding: 8, marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ fontWeight: '700', fontSize: 12 }}>Particulars</Text>
                      <Text style={{ fontWeight: '700', fontSize: 12 }}>Amount Paid</Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ fontSize: 12, flex: 1 }}>
                        1. {selectedReceipt.particulars || formatPaymentType(selectedReceipt.payment_type)}
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '700' }}>
                        Rs. {Number(selectedReceipt.paid_amount || 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                    <View style={{ borderTopWidth: 1, borderTopColor: '#111827', paddingTop: 4, flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontWeight: '800', fontSize: 12 }}>Grand Total</Text>
                      <Text style={{ fontWeight: '800', fontSize: 12 }}>
                        Rs. {Number(selectedReceipt.paid_amount || 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  </View>

                  <View style={{ borderWidth: 1, borderColor: '#111827', padding: 8, marginBottom: 14 }}>
                    <Text style={{ fontSize: 11.5 }}>
                      <Text style={{ fontWeight: '700' }}>Amount in Words: </Text>
                      {amountToIndianWords(selectedReceipt.paid_amount)}
                    </Text>
                    <Text style={{ fontSize: 11.5, marginTop: 4 }}>
                      <Text style={{ fontWeight: '700' }}>Due Amount: </Text>
                      Rs. {Number(selectedReceipt.balance_after_payment ?? activeFeeData.balance_amount ?? 0).toLocaleString('en-IN')}
                    </Text>
                  </View>

                  <Text style={{ textAlign: 'right', fontSize: 11.5, fontWeight: '700', marginTop: 12 }}>
                    Authorised Signatory
                  </Text>
                </View>
              </ScrollView>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={[styles.modalOpenBtn, { flex: 1, marginTop: 0 }]}
                onPress={() => {
                  if (selectedReceipt && activeFeeData) {
                    exportOrShareFeeReceipt(selectedReceipt, activeFeeData, 'download', orgFallback as any);
                  }
                }}
              >
                <Text style={styles.modalOpenBtnText}>Download PDF</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalOpenBtn, { flex: 1, marginTop: 0, backgroundColor: '#0D9488' }]}
                onPress={() => {
                  if (selectedReceipt && activeFeeData) {
                    exportOrShareFeeReceipt(selectedReceipt, activeFeeData, 'share', orgFallback as any);
                  }
                }}
              >
                <Text style={styles.modalOpenBtnText}>Share Receipt</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default ParentFeesScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 10,
    color: colors.textSecondary,
    fontSize: 13,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '600',
  },
  sectionWrap: {
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 8,
  },
  studentTabs: {
    gap: 10,
  },
  studentChip: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 170,
  },
  studentChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  studentChipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  studentChipName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textDark,
    flexShrink: 1,
  },
  studentChipNameActive: {
    color: '#FFFFFF',
  },
  studentChipClass: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
  },
  studentChipClassActive: {
    color: 'rgba(255,255,255,0.85)',
  },
  miniStatusPill: {
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  miniStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textDark,
  },
  emptySub: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  stuTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textDark,
  },
  stuMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 3,
  },
  statusBadge: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  metricBoxPaid: {
    backgroundColor: '#ECFDF5',
    borderColor: '#D1FAE5',
  },
  metricBoxBalance: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FEE2E2',
  },
  metricLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textDark,
    marginTop: 4,
  },
  dueBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  dueText: {
    fontSize: 12,
    color: colors.text,
  },
  sectionCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  cardHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textDark,
    marginBottom: 8,
  },
  historyCount: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  breakdownLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  breakdownVal: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textDark,
  },
  slipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  slipIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primaryLighter,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slipTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textDark,
  },
  slipSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  noHistoryText: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 14,
  },
  historyItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  historyType: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textDark,
  },
  historyMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  historyAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#047857',
  },
  receiptTag: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  historyRemarks: {
    marginTop: 6,
    fontSize: 12,
    color: colors.text,
    fontStyle: 'italic',
  },
  viewSlipBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryLighter,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  viewSlipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.textDark,
    marginRight: 10,
  },
  slipImage: {
    width: '100%',
    height: 360,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  modalOpenBtn: {
    marginTop: 12,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalOpenBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
