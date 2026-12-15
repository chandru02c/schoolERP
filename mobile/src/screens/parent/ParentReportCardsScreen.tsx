import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Modal,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useUser, StudentChild } from '../../context/UserContext';
import { useAcademic } from '../../context/AcademicContext';
import { resultService, ReportCardItem, GradingScaleItem } from '../../services/resultService';
import { exportOrShareReportCard } from '../../utils/reportCardHtml';
import { colors } from '../../theme';
import { useBackToHome } from '../../hooks/useBackToHome';

export const ParentReportCardsScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const goHome = useBackToHome(navigation, 'Parent');
  const { childrenList, selectedChild, setSelectedChild, selectStudentById } = useUser();
  const { activeYear } = useAcademic();

  const routeStudentId = route?.params?.student_id || route?.params?.studentId;
  const routeTermId = route?.params?.term_id;
  const routeReportCardId = route?.params?.report_card_id;

  useEffect(() => {
    if (routeStudentId) {
      selectStudentById(routeStudentId);
    }
  }, [routeStudentId, selectStudentById]);

  const activeStudent = selectedChild || childrenList[0];

  const [reportCards, setReportCards] = useState<ReportCardItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedCard, setSelectedCard] = useState<ReportCardItem | null>(null);
  const [exportingId, setExportingId] = useState<number | null>(null);

  const loadReportCards = useCallback(async () => {
    if (!activeStudent) {
      setReportCards([]);
      setIsLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const list = await resultService.getReportCards(
        activeStudent.student_id,
        activeYear?.academic_year_id
      );
      const published = (list || []).filter((rc) => rc.is_published === true && rc.status === 'PUBLISHED');
      setReportCards(published);

      if (routeReportCardId || routeTermId) {
        const match =
          (routeReportCardId && published.find((rc) => Number(rc.report_card_id) === Number(routeReportCardId))) ||
          (routeTermId && published.find((rc) => Number(rc.term_id) === Number(routeTermId)));
        if (match) {
          setSelectedCard(match);
        }
      }
    } catch (err) {
      console.warn('[ParentReportCardsScreen] Failed loading report cards:', err);
      setReportCards([]);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [activeStudent?.student_id, activeYear?.academic_year_id, routeReportCardId, routeTermId]);

  useEffect(() => {
    setSelectedCard(null);
    setReportCards([]);
    setIsLoading(true);
    loadReportCards();
  }, [loadReportCards]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadReportCards();
  }, [loadReportCards]);

  const handleExport = async (rc: ReportCardItem, mode: 'download' | 'share') => {
    setExportingId(rc.report_card_id);
    try {
      await exportOrShareReportCard(rc, mode);
    } catch (err: any) {
      Alert.alert('Export Failed', err?.message || 'Unable to export report card.');
    } finally {
      setExportingId(null);
    }
  };

  const renderDetailModal = () => {
    if (!selectedCard) return null;
    const data = selectedCard.report_data || {};
    const org = data.organization || {};
    const student = data.student || {};
    const scholastic: any[] = Array.isArray(data.scholastic_subjects)
      ? data.scholastic_subjects
      : [];
    const coScholastic: any[] = Array.isArray(data.co_scholastic_subjects)
      ? data.co_scholastic_subjects
      : [];
    const attendance = data.attendance_summary || {
      total_working_days: selectedCard.total_working_days ?? 0,
      present_days: selectedCard.present_days ?? 0,
      absent_days: selectedCard.absent_days ?? 0,
      attendance_percentage: selectedCard.attendance_percentage ?? 0,
    };
    const scale: GradingScaleItem[] = Array.isArray(data.grading_scale) ? data.grading_scale : [];
    const address = [org.address_line_1, org.city, org.state, org.postal_code]
      .filter(Boolean)
      .join(', ');

    return (
      <Modal
        visible={Boolean(selectedCard)}
        animationType="slide"
        onRequestClose={() => setSelectedCard(null)}
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.backBtn} onPress={() => setSelectedCard(null)}>
              <Ionicons name="close" size={24} color={colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {selectedCard.term_name || 'Report Card'}
            </Text>
            <TouchableOpacity
              style={styles.refreshIconBtn}
              onPress={() => handleExport(selectedCard, 'share')}
            >
              <Ionicons name="share-social-outline" size={20} color={colors.white} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            {/* School Branding Header */}
            <View style={styles.schoolCard}>
              <View style={styles.schoolLogoRow}>
                {org.organization_logo_url || org.logo_url ? (
                  <Image
                    source={{ uri: org.organization_logo_url || org.logo_url }}
                    style={styles.orgLogo}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={styles.orgLogoPlaceholder}>
                    <Ionicons name="school" size={26} color={colors.primary} />
                  </View>
                )}
                <View style={{ flex: 1, paddingHorizontal: 10 }}>
                  <Text style={styles.schoolNameText}>
                    {org.organization_name || 'School Progress Report'}
                  </Text>
                  {address ? <Text style={styles.schoolAddrText}>{address}</Text> : null}
                  {org.affiliation_name || org.affiliation_number ? (
                    <Text style={styles.affilText}>
                      {org.affiliation_name ? `Affiliated to ${org.affiliation_name}` : ''}
                      {org.affiliation_number ? ` • No: ${org.affiliation_number}` : ''}
                    </Text>
                  ) : null}
                </View>
                {org.school_image_url ? (
                  <Image
                    source={{ uri: org.school_image_url }}
                    style={styles.orgLogo}
                    resizeMode="cover"
                  />
                ) : null}
              </View>
              <View style={styles.termBanner}>
                <Text style={styles.termBannerText}>
                  {(selectedCard.term_name || 'TERM').toUpperCase()} PROGRESS REPORT{' '}
                  {student.academic_year || selectedCard.year_name ? `- ${student.academic_year || selectedCard.year_name}` : ''}
                </Text>
              </View>
            </View>

            {/* Student Profile */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Student Profile</Text>
              <View style={styles.infoGrid}>
                <Text style={styles.infoItem}>
                  <Text style={styles.infoBold}>Name: </Text>
                  {student.student_name || selectedCard.student_name}
                </Text>
                <Text style={styles.infoItem}>
                  <Text style={styles.infoBold}>Admn No: </Text>
                  {student.admission_number || selectedCard.registration_no || '—'}
                </Text>
                <Text style={styles.infoItem}>
                  <Text style={styles.infoBold}>Class: </Text>
                  {student.class_name || selectedCard.class_name} {student.section || selectedCard.section}
                </Text>
                <Text style={styles.infoItem}>
                  <Text style={styles.infoBold}>Roll No: </Text>
                  {student.roll_number || selectedCard.roll_number || '—'}
                </Text>
                <Text style={styles.infoItem}>
                  <Text style={styles.infoBold}>Father: </Text>
                  {student.father_name || '—'}
                </Text>
                <Text style={styles.infoItem}>
                  <Text style={styles.infoBold}>Mother: </Text>
                  {student.mother_name || '—'}
                </Text>
              </View>
            </View>

            {/* Scholastic Performance */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Part 1: Scholastic Performance</Text>
              <View style={styles.tableHead}>
                <Text style={[styles.th, { flex: 2 }]}>Subject</Text>
                <Text style={[styles.th, { flex: 1, textAlign: 'center' }]}>Marks</Text>
                <Text style={[styles.th, { flex: 0.8, textAlign: 'center' }]}>%</Text>
                <Text style={[styles.th, { flex: 0.8, textAlign: 'right' }]}>Grade</Text>
              </View>
              {scholastic.length === 0 ? (
                <Text style={styles.emptySmall}>No published scholastic marks recorded.</Text>
              ) : (
                scholastic.map((subj, idx) => (
                  <View key={idx} style={styles.tableRow}>
                    <View style={{ flex: 2 }}>
                      <Text style={styles.tdBold}>{subj.subject_name}</Text>
                      {Array.isArray(subj.exams) && subj.exams.length > 0 && (
                        <Text style={styles.examSubText}>
                          {subj.exams
                            .map(
                              (e: any) =>
                                `${e.exam_name}: ${e.is_absent ? 'AB' : e.scored_marks}/${e.max_marks}`
                            )
                            .join(' • ')}
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.td, { flex: 1, textAlign: 'center' }]}>
                      {subj.obtained_marks}/{subj.max_marks}
                    </Text>
                    <Text style={[styles.td, { flex: 0.8, textAlign: 'center' }]}>
                      {subj.percentage}%
                    </Text>
                    <Text style={[styles.tdGrade, { flex: 0.8, textAlign: 'right' }]}>
                      {subj.grade || '—'}
                    </Text>
                  </View>
                ))
              )}

              <View style={styles.overallStrip}>
                <Text style={styles.overallText}>
                  Total: {selectedCard.total_obtained_marks} / {selectedCard.total_max_marks}
                </Text>
                <Text style={styles.overallText}>
                  {Number(selectedCard.percentage ?? 0).toFixed(1)}%
                </Text>
                {selectedCard.class_rank ? (
                  <Text style={styles.overallText}>Rank #{selectedCard.class_rank}</Text>
                ) : null}
                <Text style={[styles.overallText, { color: colors.primary }]}>
                  Grade: {selectedCard.overall_grade || '—'}
                </Text>
              </View>
            </View>

            {/* Co-Scholastic Performance */}
            {coScholastic.length > 0 && (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Part 2: Co-Scholastic Areas</Text>
                {coScholastic.map((c, idx) => (
                  <View key={idx} style={styles.tableRow}>
                    <Text style={[styles.tdBold, { flex: 1 }]}>{c.subject_name}</Text>
                    <View style={styles.coGradePill}>
                      <Text style={styles.coGradeText}>{c.grade || '—'}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Attendance Summary & Grading Scale */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Attendance & Grading Scale</Text>
              <View style={styles.attRow}>
                <View style={styles.attBox}>
                  <Text style={styles.attVal}>{attendance.total_working_days}</Text>
                  <Text style={styles.attLbl}>Working Days</Text>
                </View>
                <View style={styles.attBox}>
                  <Text style={[styles.attVal, { color: colors.success }]}>
                    {attendance.present_days}
                  </Text>
                  <Text style={styles.attLbl}>Present</Text>
                </View>
                <View style={styles.attBox}>
                  <Text style={[styles.attVal, { color: colors.error }]}>
                    {attendance.absent_days}
                  </Text>
                  <Text style={styles.attLbl}>Absent</Text>
                </View>
                <View style={styles.attBox}>
                  <Text style={[styles.attVal, { color: colors.primary }]}>
                    {Number(attendance.attendance_percentage ?? 0).toFixed(0)}%
                  </Text>
                  <Text style={styles.attLbl}>Attendance</Text>
                </View>
              </View>
              {scale.length > 0 && (
                <Text style={styles.scaleFooter}>
                  Scale: {scale.map((g) => `${g.grade} (${g.min_percentage}-${g.max_percentage}%)`).join(' • ')}
                </Text>
              )}
            </View>

            {/* Signatures */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Signatures</Text>
              <View style={styles.sigRow}>
                <Text style={styles.sigLbl}>Parent</Text>
                <Text style={styles.sigLbl}>Class Teacher</Text>
                <Text style={styles.sigLbl}>Principal</Text>
              </View>
            </View>

            {/* Modal Download & Share Actions */}
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                onPress={() => handleExport(selectedCard, 'download')}
                disabled={exportingId === selectedCard.report_card_id}
              >
                <Ionicons name="download-outline" size={18} color="#fff" />
                <Text style={styles.actionBtnText}>Download PDF</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#0D9488' }]}
                onPress={() => handleExport(selectedCard, 'share')}
                disabled={exportingId === selectedCard.report_card_id}
              >
                <Ionicons name="share-social-outline" size={18} color="#fff" />
                <Text style={styles.actionBtnText}>Share PDF</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={goHome}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Report Cards</Text>
        <TouchableOpacity style={styles.refreshIconBtn} onPress={onRefresh}>
          <Ionicons name="refresh" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      {childrenList.length > 0 && (
        <View style={styles.switcherBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.switcherScroll}>
            {childrenList.map((child: StudentChild) => {
              const isSelected = activeStudent?.student_id === child.student_id;
              return (
                <TouchableOpacity
                  key={child.student_id}
                  style={[styles.studentChip, isSelected && styles.studentChipActive]}
                  onPress={() => setSelectedChild(child)}
                >
                  <Text style={[styles.chipName, isSelected && styles.chipNameActive]}>
                    {child.student_name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      >
        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Loading published report cards...</Text>
          </View>
        ) : reportCards.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="document-text-outline" size={44} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Report Cards Published Yet</Text>
            <Text style={styles.emptySub}>
              Term report cards appear here once generated and published by your school administrator.
            </Text>
          </View>
        ) : (
          reportCards.map((rc) => (
            <View key={rc.report_card_id} style={styles.rcCard}>
              <View style={styles.rcHeader}>
                <View>
                  <Text style={styles.rcTitle}>{rc.term_name || 'Term Report Card'}</Text>
                  <Text style={styles.rcSub}>
                    {rc.class_name} {rc.section} • {rc.year_name || activeYear?.year_name || ''}
                  </Text>
                </View>
                <View style={styles.gradePill}>
                  <Text style={styles.gradePillText}>Grade {rc.overall_grade || '—'}</Text>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>
                    {rc.total_obtained_marks} / {rc.total_max_marks}
                  </Text>
                  <Text style={styles.statLbl}>Marks</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={[styles.statVal, { color: colors.primary }]}>
                    {Number(rc.percentage ?? 0).toFixed(1)}%
                  </Text>
                  <Text style={styles.statLbl}>Percentage</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>
                    {rc.class_rank ? `#${rc.class_rank}` : `${Number(rc.attendance_percentage ?? 0).toFixed(0)}%`}
                  </Text>
                  <Text style={styles.statLbl}>{rc.class_rank ? 'Rank' : 'Attendance'}</Text>
                </View>
              </View>

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={styles.viewBtn}
                  onPress={() => setSelectedCard(rc)}
                >
                  <Ionicons name="eye-outline" size={16} color={colors.white} />
                  <Text style={styles.viewBtnText}>View</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={() => handleExport(rc, 'download')}
                  disabled={exportingId === rc.report_card_id}
                >
                  <Ionicons name="download-outline" size={16} color={colors.primary} />
                  <Text style={styles.outlineBtnText}>Download PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={() => handleExport(rc, 'share')}
                  disabled={exportingId === rc.report_card_id}
                >
                  <Ionicons name="share-social-outline" size={16} color={colors.primary} />
                  <Text style={styles.outlineBtnText}>Share</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {renderDetailModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primary,
    paddingTop: 46,
    paddingBottom: 14,
    paddingHorizontal: 16,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.white, flex: 1, textAlign: 'center' },
  refreshIconBtn: { padding: 4 },
  switcherBar: { backgroundColor: colors.white, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  switcherScroll: { paddingHorizontal: 16, gap: 8 },
  studentChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F1F5F9', marginRight: 8 },
  studentChipActive: { backgroundColor: colors.primary },
  chipName: { fontSize: 13, fontWeight: '600', color: colors.text },
  chipNameActive: { color: colors.white },
  scrollContent: { padding: 16, paddingBottom: 40 },
  centerBox: { paddingVertical: 50, alignItems: 'center' },
  loadingText: { marginTop: 10, color: colors.textSecondary, fontSize: 13 },
  emptyBox: { paddingVertical: 60, alignItems: 'center', paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 12 },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  rcCard: {
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  rcHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  rcTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  rcSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  gradePill: { backgroundColor: '#ECFDF5', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  gradePillText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, marginBottom: 12 },
  statBox: { alignItems: 'center', flex: 1 },
  statVal: { fontSize: 14, fontWeight: '700', color: colors.text },
  statLbl: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  cardActions: { flexDirection: 'row', gap: 8 },
  viewBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, paddingVertical: 9, borderRadius: 8, gap: 5 },
  viewBtnText: { color: colors.white, fontWeight: '700', fontSize: 12 },
  outlineBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.primary, paddingVertical: 9, borderRadius: 8, gap: 4 },
  outlineBtnText: { color: colors.primary, fontWeight: '700', fontSize: 12 },
  modalScroll: { padding: 14, paddingBottom: 36 },
  schoolCard: { backgroundColor: colors.white, borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.borderLight },
  schoolLogoRow: { flexDirection: 'row', alignItems: 'center' },
  orgLogo: { width: 52, height: 52, borderRadius: 6 },
  orgLogoPlaceholder: { width: 52, height: 52, borderRadius: 8, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  schoolNameText: { fontSize: 15, fontWeight: '800', color: colors.text, textAlign: 'center' },
  schoolAddrText: { fontSize: 11, color: colors.textSecondary, textAlign: 'center', marginTop: 2 },
  affilText: { fontSize: 10, color: '#B91C1C', fontWeight: '700', textAlign: 'center', marginTop: 2 },
  termBanner: { backgroundColor: '#EAD1B8', borderRadius: 6, paddingVertical: 5, marginTop: 10 },
  termBannerText: { textAlign: 'center', fontWeight: '800', fontSize: 12, color: '#111827' },
  sectionCard: { backgroundColor: colors.white, borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.borderLight },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.text, marginBottom: 8 },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  infoItem: { width: '48%', fontSize: 12, color: colors.text },
  infoBold: { fontWeight: '700' },
  tableHead: { flexDirection: 'row', backgroundColor: '#F1F5F9', padding: 7, borderRadius: 6 },
  th: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  td: { fontSize: 12, color: colors.text },
  tdBold: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  tdGrade: { fontSize: 12.5, fontWeight: '800', color: colors.primary },
  examSubText: { fontSize: 10.5, color: colors.textSecondary, marginTop: 2 },
  overallStrip: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', paddingTop: 10, marginTop: 4 },
  overallText: { fontSize: 12.5, fontWeight: '800', color: colors.text },
  coGradePill: { backgroundColor: '#EEF2FF', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 },
  coGradeText: { fontSize: 12, fontWeight: '700', color: '#4F46E5' },
  attRow: { flexDirection: 'row', justifyContent: 'space-between' },
  attBox: { alignItems: 'center', flex: 1 },
  attVal: { fontSize: 15, fontWeight: '800', color: colors.text },
  attLbl: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  scaleFooter: { fontSize: 10.5, color: colors.textSecondary, marginTop: 10 },
  sigRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 28 },
  sigLbl: { fontSize: 11, fontWeight: '700', color: colors.text, borderTopWidth: 1, borderTopColor: '#94A3B8', paddingTop: 4, minWidth: 85, textAlign: 'center' },
  emptySmall: { fontSize: 12, color: colors.textSecondary, paddingVertical: 10, textAlign: 'center' },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 10, gap: 6 },
  actionBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});

export default ParentReportCardsScreen;
