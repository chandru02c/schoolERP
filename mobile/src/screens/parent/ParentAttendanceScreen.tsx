/**
 * File: src/screens/parent/ParentAttendanceScreen.tsx
 * Production-ready Parent Attendance Screen for School ERP.
 * 
 * Features:
 * - Student Switcher bar at top
 * - Attendance Metrics:
 *   - Present Count
 *   - Absent Count
 *   - Leave Count
 *   - Total Working Days
 *   - Attendance Percentage Gauge
 * - Monthly Attendance Calendar / Breakdown
 * - Daily Attendance History Log
 * - Pull to refresh & error handling
 * - Uses real backend endpoints (GET_STUDENT_REPORT, GET_HISTORY)
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import {
  attendanceService,
  CalculatedDayAttendance,
  MAX_ATTENDANCE_RANGE_DAYS,
  normalizeDateString,
  shiftIsoDate,
} from '../../services/attendanceService';
import { colors } from '../../theme';
import { OrganizationHeader } from '../../components/OrganizationHeader';
import { useBackToHome } from '../../hooks/useBackToHome';

export const ParentAttendanceScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const goHome = useBackToHome(navigation, 'Parent');
  const { childrenList, selectedChild, setSelectedChild, selectStudentById } = useUser();
  const { activeYear } = useAcademic();
  const activeStudent = selectedChild || childrenList[0];

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [report, setReport] = useState<{
    total_working_days: number;
    absent_days: number;
    present_days: number;
    attendance_percentage: number;
  }>({
    total_working_days: 0,
    absent_days: 0,
    present_days: 0,
    attendance_percentage: 100,
  });

  const [calcStartDate, setCalcStartDate] = useState<string>('');
  const [historyRecords, setHistoryRecords] = useState<CalculatedDayAttendance[]>([]);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);

  const oldestLoadedStartRef = useRef<string | null>(null);
  const earliestStartDateRef = useRef<string | null>(null);
  const holidaysCacheRef = useRef<any[]>([]);

  const routeStudentId = route?.params?.student_id || route?.params?.studentId;

  useEffect(() => {
    if (routeStudentId) {
      selectStudentById(routeStudentId);
    }
  }, [routeStudentId, selectStudentById]);

  const extractAbsentRecords = (reportRes: any, studentId: number | string): any[] => {
    const studentsList = Array.isArray(reportRes?.students)
      ? reportRes.students
      : Array.isArray(reportRes?.data?.students)
      ? reportRes.data.students
      : [];

    const studentData =
      studentsList.find((s: any) => String(s.student_id) === String(studentId)) || studentsList[0];

    if (Array.isArray(reportRes?.absent_records) && reportRes.absent_records.length > 0) {
      return reportRes.absent_records;
    }
    if (Array.isArray(studentData?.absent_records) && studentData.absent_records.length > 0) {
      return studentData.absent_records;
    }
    if (Array.isArray(reportRes?.data?.absent_records) && reportRes.data.absent_records.length > 0) {
      return reportRes.data.absent_records;
    }
    return [];
  };

  const loadAttendance = useCallback(async () => {
    if (!activeStudent) {
      setReport({
        total_working_days: 0,
        absent_days: 0,
        present_days: 0,
        attendance_percentage: 0,
      });
      setHistoryRecords([]);
      setHasMore(false);
      oldestLoadedStartRef.current = null;
      earliestStartDateRef.current = null;
      setIsLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const todayStr = normalizeDateString(new Date());
      const initialStart = shiftIsoDate(todayStr, -(MAX_ATTENDANCE_RANGE_DAYS - 1));
      const knownYearStart = normalizeDateString(activeYear?.start_date);
      const requestedStart = knownYearStart && initialStart < knownYearStart ? knownYearStart : initialStart;

      // 1. Fetch latest 30 calendar days for Student Attendance Report + full-year summary
      const reportRes = await attendanceService.getStudentReport(activeStudent.student_id, {
        ...(activeYear?.academic_year_id ? { academic_year_id: activeYear.academic_year_id } : {}),
        start_date: requestedStart,
        end_date: todayStr,
      });

      const rawAcademicStart =
        reportRes?.summary?.start_date ||
        reportRes?.pagination?.earliest_date ||
        reportRes?.academic_year?.start_date ||
        reportRes?.academic_year?.academic_year_start ||
        reportRes?.data?.academic_year?.start_date ||
        reportRes?.data?.academic_year?.academic_year_start ||
        activeYear?.start_date ||
        '2026-06-01';
      let earliestStartDate = normalizeDateString(rawAcademicStart) || '2026-06-01';
      if (earliestStartDate > todayStr) {
        earliestStartDate = todayStr;
      }

      const windowEnd = normalizeDateString(reportRes?.pagination?.end_date) || todayStr;
      let windowStart = normalizeDateString(reportRes?.pagination?.start_date) || requestedStart;
      if (windowStart < earliestStartDate) {
        windowStart = earliestStartDate;
      }

      let holidays: any[] = [];
      if (Array.isArray(reportRes?.holidays) && reportRes.holidays.length > 0) {
        holidays = reportRes.holidays;
      } else if (Array.isArray(reportRes?.data?.holidays) && reportRes.data.holidays.length > 0) {
        holidays = reportRes.data.holidays;
      } else {
        try {
          holidays = await attendanceService.getHolidays();
        } catch {
          holidays = [];
        }
      }
      holidaysCacheRef.current = holidays;

      const absentRecords = extractAbsentRecords(reportRes, activeStudent.student_id);

      // 2. Calculate 30-day Daily Attendance Log (latest first)
      const windowCalc = attendanceService.calculateParentAttendance({
        startDate: windowStart,
        endDate: windowEnd,
        absentRecords,
        holidays,
      });

      // Use backend full-year summary if present, otherwise preserve exception-based fallback
      if (reportRes?.summary) {
        setReport({
          total_working_days: Number(reportRes.summary.total_working_days || 0),
          absent_days: Number(reportRes.summary.absent_days || 0),
          present_days: Number(reportRes.summary.present_days || 0),
          attendance_percentage: Number(reportRes.summary.attendance_percentage ?? 100),
        });
        setCalcStartDate(normalizeDateString(reportRes.summary.start_date) || earliestStartDate);
      } else {
        const fullCalc = attendanceService.calculateParentAttendance({
          startDate: earliestStartDate,
          endDate: todayStr,
          absentRecords,
          holidays,
        });
        setReport({
          total_working_days: fullCalc.total_working_days,
          absent_days: fullCalc.absent_days,
          present_days: fullCalc.present_days,
          attendance_percentage: fullCalc.attendance_percentage,
        });
        setCalcStartDate(fullCalc.start_date);
      }

      setHistoryRecords(windowCalc.daily_records);
      oldestLoadedStartRef.current = windowStart;
      earliestStartDateRef.current = earliestStartDate;
      setHasMore(
        typeof reportRes?.pagination?.has_more === 'boolean'
          ? reportRes.pagination.has_more && windowStart > earliestStartDate
          : windowStart > earliestStartDate
      );
    } catch (err) {
      console.warn('[ParentAttendanceScreen] Error loading attendance:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [activeStudent?.student_id, activeYear?.academic_year_id, activeYear?.start_date]);

  useEffect(() => {
    setHistoryRecords([]);
    setHasMore(false);
    oldestLoadedStartRef.current = null;
    earliestStartDateRef.current = null;
    setIsLoading(true);
    loadAttendance();
  }, [loadAttendance]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAttendance();
  }, [loadAttendance]);

  const handleShowMore = useCallback(async () => {
    if (
      isLoadingMore ||
      isLoading ||
      refreshing ||
      !hasMore ||
      !activeStudent ||
      !oldestLoadedStartRef.current ||
      !earliestStartDateRef.current
    ) {
      return;
    }

    const earliestStart = earliestStartDateRef.current;
    const prevEnd = shiftIsoDate(oldestLoadedStartRef.current, -1);
    if (prevEnd < earliestStart) {
      setHasMore(false);
      return;
    }

    const rawPrevStart = shiftIsoDate(prevEnd, -(MAX_ATTENDANCE_RANGE_DAYS - 1));
    const prevStart = rawPrevStart < earliestStart ? earliestStart : rawPrevStart;

    setIsLoadingMore(true);
    try {
      const reportRes = await attendanceService.getStudentReport(activeStudent.student_id, {
        ...(activeYear?.academic_year_id ? { academic_year_id: activeYear.academic_year_id } : {}),
        start_date: prevStart,
        end_date: prevEnd,
      });

      const resolvedStart = normalizeDateString(reportRes?.pagination?.start_date) || prevStart;
      const resolvedEnd = normalizeDateString(reportRes?.pagination?.end_date) || prevEnd;
      const absentRecords = extractAbsentRecords(reportRes, activeStudent.student_id);
      const pageHolidays =
        Array.isArray(reportRes?.holidays) && reportRes.holidays.length > 0
          ? reportRes.holidays
          : holidaysCacheRef.current;

      const olderCalc = attendanceService.calculateParentAttendance({
        startDate: resolvedStart,
        endDate: resolvedEnd,
        absentRecords,
        holidays: pageHolidays,
      });

      setHistoryRecords((prev) => {
        const existingDates = new Set(prev.map((r) => r.date));
        const uniqueOlder = olderCalc.daily_records.filter((r) => !existingDates.has(r.date));
        return [...prev, ...uniqueOlder].sort((a, b) => b.date.localeCompare(a.date));
      });

      oldestLoadedStartRef.current = resolvedStart;
      setHasMore(
        typeof reportRes?.pagination?.has_more === 'boolean'
          ? reportRes.pagination.has_more && resolvedStart > earliestStart
          : resolvedStart > earliestStart
      );
    } catch (err) {
      console.warn('[ParentAttendanceScreen] Show More error:', err);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, isLoading, refreshing, hasMore, activeStudent, activeYear?.academic_year_id]);

  const getStatusBadgeStyle = (status: string) => {
    switch (status) {
      case 'PRESENT':
        return { bg: '#DCFCE7', text: colors.success, label: 'Present' };
      case 'ABSENT':
        return { bg: '#FEE2E2', text: colors.error, label: 'Absent' };
      default:
        return { bg: '#E0EAFF', text: colors.primary, label: status };
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={goHome}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Attendance Record</Text>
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
        {isLoading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Fetching attendance record...</Text>
          </View>
        ) : (
          <>
            {/* Attendance Overview Card */}
            <View style={styles.overviewCard}>
              <View style={styles.overviewHeader}>
                <View>
                  <Text style={styles.overviewStudentName}>{activeStudent?.student_name}</Text>
                  <Text style={styles.overviewClassText}>
                    {activeStudent?.class_name} • Section {activeStudent?.section} | Adm: {activeStudent?.admission_number}
                  </Text>
                </View>
                <View style={styles.percentageCircle}>
                  <Text style={styles.percentageText}>{report.attendance_percentage}%</Text>
                  <Text style={styles.percentageLabel}>Attendance</Text>
                </View>
              </View>

              {/* Progress Bar */}
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, report.attendance_percentage)}%`,
                      backgroundColor: report.attendance_percentage >= 75 ? colors.success : colors.error,
                    },
                  ]}
                />
              </View>

              {/* Key Metrics Grid */}
              <View style={styles.metricsGrid}>
                <View style={styles.metricItem}>
                  <Text style={[styles.metricNumber, { color: colors.success }]}>{report.present_days}</Text>
                  <Text style={styles.metricLabel}>Present Days</Text>
                </View>

                <View style={styles.metricDivider} />

                <View style={styles.metricItem}>
                  <Text style={[styles.metricNumber, { color: colors.error }]}>{report.absent_days}</Text>
                  <Text style={styles.metricLabel}>Absent Days</Text>
                </View>

                <View style={styles.metricDivider} />

                <View style={styles.metricItem}>
                  <Text style={[styles.metricNumber, { color: colors.primary }]}>{report.total_working_days}</Text>
                  <Text style={styles.metricLabel}>Working Days</Text>
                </View>
              </View>

              <View style={styles.calculationNoteRow}>
                <Ionicons name="information-circle-outline" size={13} color={colors.textSecondary} style={{ marginRight: 4 }} />
                <Text style={styles.calculationNoteText}>
                  Calculated from {calcStartDate || 'Academic Start'} to Today. Sundays & holidays excluded.
                </Text>
              </View>
            </View>

            {/* Daily Attendance History */}
            <View style={styles.historySection}>
              <View style={styles.historySectionHeader}>
                <Text style={styles.sectionTitle}>Daily Attendance Log</Text>
                <Text style={styles.sectionSub}>Session-wise attendance records (Morning & Afternoon)</Text>
              </View>

              {historyRecords.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <Ionicons name="calendar-outline" size={36} color={colors.textMuted} />
                  <Text style={styles.emptyText}>No attendance records found</Text>
                </View>
              ) : (
                historyRecords.map((record, index) => {
                  const [yr, mo, dy] = (record.date || '').split('-');
                  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                  const monthStr = mo ? monthNames[parseInt(mo, 10) - 1] : '';

                  const isMorningPresent = record.morning_status === 'PRESENT';
                  const isAfternoonPresent = record.afternoon_status === 'PRESENT';

                  return (
                    <View key={record.date || index} style={styles.recordCard}>
                      <View style={styles.recordDateBox}>
                        <Text style={styles.recordDateDay}>{dy || '01'}</Text>
                        <Text style={styles.recordDateMonth}>{monthStr || 'NOV'}</Text>
                      </View>

                      <View style={styles.recordInfoCol}>
                        <Text
                          style={[
                            styles.recordTitle,
                            record.status === 'HOLIDAY' && { color: '#D97706' },
                            record.status === 'SUNDAY' && { color: '#6B7280' },
                          ]}
                        >
                          {record.status === 'PRESENT'
                            ? 'Present'
                            : record.status === 'ABSENT'
                            ? 'Absent'
                            : record.status === 'HOLIDAY'
                            ? record.holidayName || 'School Holiday'
                            : 'Sunday'}
                        </Text>
                        <Text style={styles.recordDateFull}>
                          {record.dayName ? `${record.dayName}, ` : ''}{record.date}
                        </Text>
                      </View>

                      {/* Status Badges */}
                      {record.status === 'HOLIDAY' || record.status === 'SUNDAY' ? (
                        <View
                          style={[
                            styles.sessionPill,
                            { backgroundColor: record.status === 'HOLIDAY' ? '#FEF3C7' : '#F3F4F6' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.sessionPillText,
                              { color: record.status === 'HOLIDAY' ? '#D97706' : '#6B7280' },
                            ]}
                          >
                            {record.status === 'HOLIDAY' ? '🎉 Holiday' : '🏖️ Off'}
                          </Text>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                          <View
                            style={[
                              styles.sessionPill,
                              { backgroundColor: isMorningPresent ? '#DCFCE7' : '#FEE2E2' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.sessionPillText,
                                { color: isMorningPresent ? colors.success : colors.error },
                              ]}
                            >
                              🌅 M: {isMorningPresent ? 'P' : 'A'}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.sessionPill,
                              { backgroundColor: isAfternoonPresent ? '#DCFCE7' : '#FEE2E2' },
                            ]}
                          >
                            <Text
                              style={[
                                styles.sessionPillText,
                                { color: isAfternoonPresent ? colors.success : colors.error },
                              ]}
                            >
                              ☀️ A: {isAfternoonPresent ? 'P' : 'A'}
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })
              )}

              {hasMore && (
                <TouchableOpacity
                  style={[styles.showMoreBtn, isLoadingMore && styles.showMoreBtnDisabled]}
                  onPress={handleShowMore}
                  disabled={isLoadingMore}
                  activeOpacity={0.75}
                >
                  {isLoadingMore ? (
                    <View style={styles.showMoreLoadingRow}>
                      <ActivityIndicator size="small" color={colors.primary} />
                      <Text style={styles.showMoreText}>Loading previous 30 days...</Text>
                    </View>
                  ) : (
                    <Text style={styles.showMoreText}>Show More</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
};

export default ParentAttendanceScreen;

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
  overviewCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    marginBottom: 20,
  },
  overviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  overviewStudentName: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textDark,
  },
  overviewClassText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 3,
  },
  percentageCircle: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  percentageText: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
  },
  percentageLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
    marginTop: 2,
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  metricsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricNumber: {
    fontSize: 18,
    fontWeight: '800',
  },
  metricLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 3,
    fontWeight: '600',
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.borderLight,
  },
  calculationNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  calculationNoteText: {
    fontSize: 10,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  historySection: {
    marginTop: 4,
  },
  historySectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textDark,
  },
  sectionSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 8,
  },
  recordCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
  },
  recordDateBox: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  recordDateDay: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.primary,
  },
  recordDateMonth: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.secondary,
    textTransform: 'uppercase',
  },
  recordInfoCol: {
    flex: 1,
  },
  recordTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textDark,
  },
  recordDateFull: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sessionPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  showMoreBtn: {
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  showMoreBtnDisabled: {
    opacity: 0.7,
  },
  showMoreLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  showMoreText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
});
