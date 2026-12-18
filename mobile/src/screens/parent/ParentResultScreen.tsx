/**
 * File: src/screens/parent/ParentResultScreen.tsx
 * Production-ready Parent Results & Scorecard Screen for School ERP.
 * 
 * Requirements:
 * - Display:
 *   - Exam Results
 *   - Subject Wise Marks
 *   - Total Marks
 *   - Percentage & Grade
 * - Student Switcher bar
 * - Real API integration via resultService.getStudentResults(activeStudent.student_id)
 * - Academic Year filter & verified report card download action
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useUser, StudentChild } from '../../context/UserContext';
import { useAcademic } from '../../context/AcademicContext';
import { resultService } from '../../services/resultService';
import { colors } from '../../theme';
import { useBackToHome } from '../../hooks/useBackToHome';

interface SubjectMarkItem {
  subject_name: string;
  subject_type?: 'MAIN' | 'CO_SCHOLASTIC';
  teacher_name?: string;
  max_marks: number;
  passing_marks: number;
  scored_marks: number;
  is_absent: boolean;
  grade: string;
  result_status: string;
}

interface ExamResultGroup {
  exam_id?: number;
  exam_name: string;
  exam_type?: string;
  exam_date: string;
  term_id?: number;
  term_name?: string;
  enable_grading?: boolean;
  total_marks: number;
  scored_marks: number;
  percentage: number;
  grade: string;
  result_status: string;
  subjects: SubjectMarkItem[];
}

export const ParentResultScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const goHome = useBackToHome(navigation, 'Parent');
  const { childrenList, selectedChild, setSelectedChild, selectStudentById } = useUser();
  const { activeYear } = useAcademic();
  const routeStudentId = route?.params?.student_id || route?.params?.studentId;
  const routeExamId = route?.params?.exam_id;
  const routeExamName = route?.params?.exam_name;

  useEffect(() => {
    if (routeStudentId) {
      selectStudentById(routeStudentId);
    }
  }, [routeStudentId, selectStudentById]);

  const activeStudent = selectedChild || childrenList[0];

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [exams, setExams] = useState<ExamResultGroup[]>([]);
  const [selectedTermFilter, setSelectedTermFilter] = useState<string>('ALL');
  const [expandedExam, setExpandedExam] = useState<string | null>(null);

  const getExamKey = (ex: ExamResultGroup) => `${ex.term_id || 0}_${ex.exam_name}`;

  const fetchResults = useCallback(async () => {
    if (!activeStudent) {
      setExams([]);
      setIsLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const data = await resultService.getStudentResults(
        activeStudent.student_id,
        activeYear?.academic_year_id
      );
      if (Array.isArray(data?.exams) && data.exams.length > 0) {
        setExams(data.exams);
        const matchedExam =
          (routeExamId && data.exams.find((ex: any) => Number(ex.exam_id) === Number(routeExamId))) ||
          (routeExamName && data.exams.find((ex: any) => ex.exam_name === routeExamName)) ||
          data.exams[0];
        setExpandedExam(getExamKey(matchedExam));
      } else {
        setExams([]);
        setExpandedExam(null);
      }
    } catch (err) {
      console.warn('[ParentResultScreen] Error loading marks:', err);
      setExams([]);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [activeStudent?.student_id, activeYear?.academic_year_id, routeExamId, routeExamName]);

  const termOptions = useMemo(() => {
    const names = new Set<string>();
    exams.forEach((ex) => {
      if (ex.term_name) names.add(ex.term_name);
    });
    return Array.from(names);
  }, [exams]);

  const filteredExams = useMemo(() => {
    if (selectedTermFilter === 'ALL') return exams;
    return exams.filter((ex) => ex.term_name === selectedTermFilter);
  }, [exams, selectedTermFilter]);

  useEffect(() => {
    setSelectedTermFilter('ALL');
    setExams([]);
    setIsLoading(true);
    fetchResults();
  }, [fetchResults]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchResults();
  }, [fetchResults]);

  const handleOpenReportCards = () => {
    navigation.navigate('ParentReportCards');
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={goHome}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Academic Results</Text>
        <TouchableOpacity style={styles.refreshIconBtn} onPress={onRefresh}>
          <Ionicons name="refresh" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* Student Switcher Bar */}
      {childrenList.length > 1 && (
        <View style={styles.switcherWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.switcherScroll}>
            {childrenList.map((ch) => {
              const isSelected = activeStudent?.student_id === ch.student_id;
              return (
                <TouchableOpacity
                  key={ch.student_id}
                  style={[styles.switcherChip, isSelected && styles.switcherChipActive]}
                  onPress={() => setSelectedChild(ch)}
                  activeOpacity={0.7}
                >
                  <Image
                    source={{ uri: ch.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100' }}
                    style={styles.switcherAvatar}
                  />
                  <View style={styles.switcherTextCol}>
                    <Text style={[styles.switcherName, isSelected && styles.switcherNameActive]}>
                      {ch.student_name}
                    </Text>
                    <Text style={[styles.switcherMeta, isSelected && styles.switcherMetaActive]}>
                      {ch.class_name}-{ch.section}
                    </Text>
                  </View>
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
        {termOptions.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 12 }}
            contentContainerStyle={{ gap: 8 }}
          >
            <TouchableOpacity
              style={[styles.termChip, selectedTermFilter === 'ALL' && styles.termChipActive]}
              onPress={() => setSelectedTermFilter('ALL')}
            >
              <Text style={[styles.termChipText, selectedTermFilter === 'ALL' && styles.termChipTextActive]}>
                All Terms
              </Text>
            </TouchableOpacity>
            {termOptions.map((tName) => (
              <TouchableOpacity
                key={tName}
                style={[styles.termChip, selectedTermFilter === tName && styles.termChipActive]}
                onPress={() => setSelectedTermFilter(tName)}
              >
                <Text style={[styles.termChipText, selectedTermFilter === tName && styles.termChipTextActive]}>
                  {tName}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {isLoading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Fetching published examination results...</Text>
          </View>
        ) : filteredExams.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconBg}>
              <Ionicons name="school-outline" size={38} color={colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No Examination Results Published</Text>
            <Text style={styles.emptySubtitle}>
              Only published examination results are displayed here. Check back once teachers publish the marks.
            </Text>
          </View>
        ) : (
          filteredExams.map((exam, idx) => {
            const examKey = getExamKey(exam);
            const isExpanded = expandedExam === examKey;
            return (
              <View key={examKey || idx} style={styles.examCard}>
                {/* Header Summary */}
                <TouchableOpacity
                  style={styles.examHeader}
                  onPress={() => setExpandedExam(isExpanded ? null : examKey)}
                  activeOpacity={0.8}
                >
                  <View style={styles.examIconBg}>
                    <Ionicons name="document-text" size={20} color={colors.primary} />
                  </View>

                  <View style={styles.examHeaderBody}>
                    <View style={styles.examTitleRow}>
                      <Text style={styles.examName} numberOfLines={2}>
                        {exam.exam_name}
                      </Text>
                      <View style={styles.examHeaderRight}>
                        <View style={styles.badgeWrapper}>
                          <Text style={styles.gradeBadge}>Grade {exam.grade}</Text>
                        </View>
                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={20}
                          color={colors.textSecondary}
                          style={{ marginLeft: 6 }}
                        />
                      </View>
                    </View>

                    {(exam.term_name || exam.exam_date) ? (
                      <Text style={styles.examDate}>
                        {exam.term_name ? `${exam.term_name}${exam.exam_date ? ' • ' : ''}` : ''}
                        {exam.exam_date ? `Conducted on: ${exam.exam_date}` : ''}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>

                {/* Score Summary Banner */}
                <View style={styles.scoreBanner}>
                  <View style={styles.scoreCol}>
                    <Text style={styles.scoreVal}>
                      {exam.scored_marks} / {exam.total_marks}
                    </Text>
                    <Text style={styles.scoreLbl}>Total Scored</Text>
                  </View>

                  <View style={styles.scoreDivider} />

                  <View style={styles.scoreCol}>
                    <Text style={[styles.scoreVal, { color: colors.accent }]}>{exam.percentage}%</Text>
                    <Text style={styles.scoreLbl}>Percentage</Text>
                  </View>

                  <View style={styles.scoreDivider} />

                  <View style={styles.scoreCol}>
                    <Text style={[styles.scoreVal, { color: exam.result_status === 'Pass' ? colors.success : colors.error }]}>
                      {exam.result_status === 'Pass' ? 'PASSED' : 'FAILED'}
                    </Text>
                    <Text style={styles.scoreLbl}>Result Status</Text>
                  </View>
                </View>

                {/* Subject Wise Marks Breakdown */}
                {isExpanded && (
                  <View style={styles.subjectsContainer}>
                    <Text style={styles.breakdownTitle}>Subject-wise Breakdown</Text>

                    <View style={styles.subjectTableHeader}>
                      <Text style={[styles.tableColHeader, { flex: 2.2 }]}>Subject</Text>
                      <Text style={[styles.tableColHeader, { flex: 0.9, textAlign: 'center' }]}>Max</Text>
                      <Text style={[styles.tableColHeader, { flex: 1.1, textAlign: 'center' }]}>Scored</Text>
                      <Text style={[styles.tableColHeader, { flex: 0.9, textAlign: 'center' }]}>Grade</Text>
                      <Text style={[styles.tableColHeader, { flex: 1.2, textAlign: 'right' }]}>Status</Text>
                    </View>

                    {exam.subjects.map((sub, sIdx) => {
                      const isPass = sub.result_status === 'Pass';
                      const isAbsent = sub.is_absent || sub.result_status === 'Absent';
                      const statusColor = isAbsent ? colors.warning : isPass ? colors.success : colors.error;
                      return (
                        <View key={sIdx} style={styles.subjectRow}>
                          <View style={{ flex: 2.2 }}>
                            <Text style={styles.subjectName}>{sub.subject_name}</Text>
                            {sub.subject_type === 'CO_SCHOLASTIC' && (
                              <Text style={{ fontSize: 10, color: '#6366F1', fontWeight: '600' }}>
                                Co-Scholastic
                              </Text>
                            )}
                          </View>
                          <Text style={[styles.subjectValue, { flex: 0.9, textAlign: 'center' }]}>{sub.max_marks}</Text>
                          <Text
                            style={[
                              styles.subjectValue,
                              { flex: 1.1, textAlign: 'center', fontWeight: '700', color: colors.primary },
                            ]}
                          >
                            {isAbsent ? 'AB' : sub.scored_marks}
                          </Text>
                          <Text
                            style={[
                              styles.subjectValue,
                              { flex: 0.9, textAlign: 'center', fontWeight: '700', color: colors.text },
                            ]}
                          >
                            {sub.grade || '—'}
                          </Text>
                          <View style={{ flex: 1.2, alignItems: 'flex-end' }}>
                            <View style={[styles.statusBadge, { backgroundColor: isAbsent ? colors.warningLight : isPass ? colors.successLight : colors.errorLight }]}>
                              <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                                {isAbsent ? 'ABSENT' : isPass ? 'PASS' : 'FAIL'}
                              </Text>
                            </View>
                          </View>
                        </View>
                      );
                    })}

                    {/* View Report Cards Button */}
                    <TouchableOpacity
                      style={styles.downloadBtn}
                      onPress={handleOpenReportCards}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="document-text-outline" size={16} color={colors.primary} />
                      <Text style={styles.downloadBtnText}>View & Download Term Report Cards</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

export default ParentResultScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.primary,
    paddingTop: 48,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    padding: 6,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.white,
  },
  refreshIconBtn: {
    padding: 6,
  },
  switcherWrapper: {
    backgroundColor: colors.card,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  switcherScroll: {
    paddingHorizontal: 16,
  },
  switcherChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderLight,
    marginRight: 8,
  },
  switcherChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  switcherAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 8,
  },
  switcherTextCol: {
    justifyContent: 'center',
  },
  switcherName: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textDark,
  },
  switcherNameActive: {
    color: colors.white,
  },
  switcherMeta: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  switcherMetaActive: {
    color: '#D1E0FF',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 12,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyIconBg: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textDark,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 24,
  },
  examCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    marginBottom: 16,
    overflow: 'hidden',
  },
  examHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
  },
  examHeaderBody: {
    flex: 1,
    minWidth: 0,
  },
  examTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  examIconBg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 2,
  },
  examName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.textDark,
  },
  examDate: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: 16,
  },
  examHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  badgeWrapper: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  gradeBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.success,
  },
  scoreBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#F8FAFC',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.borderLight,
  },
  scoreCol: {
    alignItems: 'center',
    flex: 1,
  },
  scoreVal: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textDark,
  },
  scoreLbl: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
    fontWeight: '600',
  },
  scoreDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.borderLight,
  },
  subjectsContainer: {
    padding: 14,
  },
  breakdownTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textDark,
    marginBottom: 10,
  },
  subjectTableHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    marginBottom: 6,
  },
  tableColHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  subjectName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textDark,
  },
  subjectValue: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  subjectGrade: {
    fontSize: 13,
    fontWeight: '800',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 14,
  },
  downloadBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginLeft: 6,
  },
  termChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  termChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  termChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textDark,
  },
  termChipTextActive: {
    color: '#FFFFFF',
  },
});
