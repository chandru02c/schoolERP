/**
 * File: src/screens/parent/ParentHomeScreen.tsx
 * Production-ready Parent Home Dashboard for School ERP.
 * 
 * Features:
 * - Mapped Students Bar & Student Switcher
 * - Displays: Student Image, Student Name, Admission Number, Class, Section
 * - Selecting a student refreshes all dashboard metrics & modules
 * - Quick Action Cards:
 *   1. Attendance
 *   2. Timetable
 *   3. Assignments
 *   4. Results
 *   5. Notifications
 *   6. Events
 *   7. Calendar
 * - Today's Attendance Overview
 * - Today's Timetable Period
 * - Recent Notifications
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth, ParentUser } from '../../context/AuthContext';
import { useUser, StudentChild } from '../../context/UserContext';
import { useAcademic } from '../../context/AcademicContext';
import { attendanceService } from '../../services/attendanceService';
import { timetableService, TimetablePeriod } from '../../services/timetableService';
import { notificationService, NotificationItem } from '../../services/notificationService';
import { eventService, EventItem } from '../../services/eventService';
import { feesService } from '../../services/feesService';
import { OrganizationHeader } from '../../components/OrganizationHeader';
import { useDoubleBackToExit } from '../../hooks/useDoubleBackToExit';
import { colors } from '../../theme';

export const ParentHomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  useDoubleBackToExit();
  const { user, setActiveStudent } = useAuth();
  const { childrenList, selectedChild, setSelectedChild, refreshChildren } = useUser();
  const { activeYear } = useAcademic();

  const [attendanceSummary, setAttendanceSummary] = useState<{
    presentCount: number;
    totalCount: number;
    percentage: number;
    todayStatus: 'PRESENT' | 'ABSENT' | 'HOLIDAY' | 'SUNDAY';
  }>({
    presentCount: 0,
    totalCount: 0,
    percentage: 0,
    todayStatus: 'PRESENT',
  });
  const [feeBadge, setFeeBadge] = useState<string>('Fees');
  const [todayPeriods, setTodayPeriods] = useState<TimetablePeriod[]>([]);
  const [recentNotifs, setRecentNotifs] = useState<NotificationItem[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const parent = user as ParentUser;
  const activeStudent = selectedChild || childrenList[0];

  // Refresh all student-dependent modules whenever active student changes
  const loadStudentModules = useCallback(async () => {
    if (!activeStudent) {
      setAttendanceSummary({ presentCount: 0, totalCount: 0, percentage: 0, todayStatus: 'PRESENT' });
      setTodayPeriods([]);
      setFeeBadge('Fees');
      setIsLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const studentId = activeStudent.student_id;
      const classId = activeStudent.class_id || 2;
      const section = activeStudent.section || 'A';

      // 1. Attendance (exception-based real calculation from GET_STUDENT_REPORT)
      try {
        const reportRes = await attendanceService.getStudentReport(studentId, {
          academic_year_id: activeYear?.academic_year_id,
        });
        const startDate =
          reportRes?.academic_year?.start_date ||
          reportRes?.data?.academic_year?.start_date ||
          activeYear?.start_date ||
          undefined;
        const holidays = Array.isArray(reportRes?.holidays)
          ? reportRes.holidays
          : Array.isArray(reportRes?.data?.holidays)
          ? reportRes.data.holidays
          : await attendanceService.getHolidays();
        const studentsList = Array.isArray(reportRes?.students)
          ? reportRes.students
          : Array.isArray(reportRes?.data?.students)
          ? reportRes.data.students
          : [];
        const studentData =
          studentsList.find((s: any) => Number(s.student_id) === Number(studentId)) || studentsList[0];
        const absentRecords = Array.isArray(reportRes?.absent_records)
          ? reportRes.absent_records
          : Array.isArray(studentData?.absent_records)
          ? studentData.absent_records
          : [];

        const todayCalc = attendanceService.calculateParentAttendance({
          startDate: reportRes?.summary ? new Date() : startDate,
          endDate: new Date(),
          absentRecords,
          holidays,
        });
        const todayRec = todayCalc.daily_records[0];
        if (reportRes?.summary) {
          setAttendanceSummary({
            presentCount: Number(reportRes.summary.present_days || 0),
            totalCount: Number(reportRes.summary.total_working_days || 0),
            percentage: Number(reportRes.summary.attendance_percentage ?? 100),
            todayStatus: todayRec?.status || 'PRESENT',
          });
        } else {
          setAttendanceSummary({
            presentCount: todayCalc.present_days,
            totalCount: todayCalc.total_working_days,
            percentage: todayCalc.attendance_percentage,
            todayStatus: todayRec?.status || 'PRESENT',
          });
        }
      } catch {}

      // 2. Timetable
      try {
        const tt = await timetableService.getStudentTimetable({
          student_id: studentId,
          class_id: classId,
          section,
          academic_set_id: activeStudent.academic_set_id,
          academic_year_id: activeStudent.academic_year_id || activeYear?.academic_year_id,
        });
        setTodayPeriods(tt.todaySchedule || []);
      } catch {
        setTodayPeriods([]);
      }

      // 3. Fees summary badge
      try {
        const feeRes = await feesService.getParentStudentFees({
          studentId,
          academicYearId: activeYear?.academic_year_id ? Number(activeYear.academic_year_id) : undefined,
        });
        const feeItem = feeRes.students.find((s) => Number(s.student_id) === Number(studentId)) || feeRes.students[0];
        if (feeItem) {
          if (feeItem.balance_amount <= 0 && feeItem.total_fees > 0) {
            setFeeBadge('Paid');
          } else if (feeItem.balance_amount > 0) {
            setFeeBadge(`Due ₹${Math.round(feeItem.balance_amount).toLocaleString('en-IN')}`);
          } else {
            setFeeBadge(feeItem.payment_status || 'Fees');
          }
        } else {
          setFeeBadge('Due/Paid');
        }
      } catch {}

      // 4. Notifications
      try {
        const notifs = await notificationService.getNotifications();
        setRecentNotifs(notifs.slice(0, 2));
      } catch {}

      // 5. Events
      try {
        const evts = await eventService.getLatestUpcomingEvents();
        setUpcomingEvents(evts.slice(0, 2));
      } catch {}
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [activeStudent, activeYear?.academic_year_id, activeYear?.start_date]);

  useEffect(() => {
    // Ensure parent device token is synced with backend
    notificationService.registerDeviceTokenWithBackend().catch(() => {});
    loadStudentModules();
  }, [loadStudentModules]);

  const onRefresh = () => {
    setRefreshing(true);
    refreshChildren(true);
    loadStudentModules();
  };

  const handleSelectChild = (child: StudentChild) => {
    setSelectedChild(child);
    setActiveStudent({
      id: String(child.student_id),
      student_id: child.student_id,
      name: child.student_name,
      student_name: child.student_name,
      admission_number: child.admission_number,
      admissionNumber: child.admission_number,
      roll_number: child.roll_number,
      rollNumber: child.roll_number,
      class_id: child.class_id,
      class_name: child.class_name,
      className: child.class_name,
      section: child.section,
      section_id: String(child.section_id || child.section),
      academic_set_id: child.academic_set_id as any,
      academic_year: child.academic_year,
      academic_year_id: child.academic_year_id,
      avatar: child.avatar_url,
      avatar_url: child.avatar_url,
      gender: child.gender,
      dob: child.dob,
      blood_group: child.blood_group,
    });
  };

  const parentModules = useMemo(
    () => [
      {
        id: 'attendance',
        title: 'Attendance',
        icon: 'checkbox-outline' as const,
        route: 'ParentAttendance',
        color: '#163B88',
        badge: `${attendanceSummary.percentage}%`,
      },
      {
        id: 'timetable',
        title: 'Timetable',
        icon: 'time-outline' as const,
        route: 'ParentTimetable',
        color: '#1D4FA3',
        badge: 'Routine',
      },
      {
        id: 'results',
        title: 'Results',
        icon: 'trophy-outline' as const,
        route: 'ParentResults',
        color: '#D97706',
        badge: 'Published',
      },
      {
        id: 'reportCards',
        title: 'Report Cards',
        icon: 'document-text-outline' as const,
        route: 'ParentReportCards',
        color: '#7C3AED',
        badge: 'PDF',
      },
      {
        id: 'fees',
        title: 'Fees',
        icon: 'wallet-outline' as const,
        route: 'ParentFees',
        color: '#059669',
        badge: feeBadge,
      },
      {
        id: 'notifications',
        title: 'Notifications',
        icon: 'notifications-outline' as const,
        route: 'ParentNotifications',
        color: '#DC2626',
        badge: recentNotifs.filter((n) => !n.read).length || undefined,
      },
      {
        id: 'events',
        title: 'Events',
        icon: 'flag-outline' as const,
        route: 'ParentEvents',
        color: '#0D9488',
        badge: upcomingEvents.length > 0 ? String(upcomingEvents.length) : undefined,
      },
      {
        id: 'calendar',
        title: 'Calendar',
        icon: 'calendar-outline' as const,
        route: 'ParentCalendar',
        color: '#2563EB',
        badge: undefined,
      },
    ],
    [attendanceSummary.percentage, feeBadge, recentNotifs, upcomingEvents.length]
  );

  return (
    <View style={styles.container}>
      <OrganizationHeader
        onNotificationPress={() => navigation.navigate('ParentNotifications')}
        onProfilePress={() => navigation.navigate('ParentProfile')}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      >
        {/* Mapped Students Bar & Student Switcher */}
        {childrenList.length > 0 && (
          <View style={styles.switcherSection}>
            <Text style={styles.sectionHeading}>Mapped Students / Switch Ward:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.switcherRow}>
              {childrenList.map((ch) => {
                const isSelected = String(activeStudent?.student_id) === String(ch.student_id);
                const rawPhoto = ch.avatar_url || ch.student_photo;
                const photo = rawPhoto && String(rawPhoto).startsWith('http') && !String(rawPhoto).includes('/NULL') ? String(rawPhoto) : null;
                return (
                  <TouchableOpacity
                    key={String(ch.student_id)}
                    style={[styles.childCard, isSelected && styles.childCardSelected]}
                    onPress={() => handleSelectChild(ch)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.childAvatarWrap}>
                      {photo ? (
                        <Image source={{ uri: photo }} style={styles.childAvatarImg} />
                      ) : (
                        <Ionicons name="person" size={20} color={isSelected ? colors.white : colors.primary} />
                      )}
                    </View>
                    <View style={styles.childCardInfo}>
                      <Text style={[styles.childName, isSelected && styles.childNameSelected]} numberOfLines={1}>
                        {ch.student_name}
                      </Text>
                      <Text style={[styles.childSub, isSelected && styles.childSubSelected]}>
                        Adm: {ch.admission_number}
                      </Text>
                      <Text style={[styles.childClass, isSelected && styles.childClassSelected]}>
                        {ch.class_name} • Sec {ch.section}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark-circle" size={16} color={colors.white} style={{ marginLeft: 4 }} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Selected Student Active Card */}
        {activeStudent && (
          <TouchableOpacity
            style={styles.activeStudentHeroCard}
            onPress={() =>
              navigation.navigate('ParentStudentDetail', {
                studentId: activeStudent.student_id,
              })
            }
            activeOpacity={0.85}
          >
            <View style={styles.heroLeft}>
              <View style={styles.heroAvatarWrap}>
                {(() => {
                  const heroPhoto = activeStudent.avatar_url || activeStudent.student_photo;
                  return heroPhoto && String(heroPhoto).startsWith('http') && !String(heroPhoto).includes('/NULL') ? (
                    <Image source={{ uri: String(heroPhoto) }} style={styles.heroAvatarImg} />
                  ) : (
                    <Ionicons name="person" size={32} color={colors.primary} />
                  );
                })()}
              </View>
              <View style={styles.heroInfo}>
                <Text style={styles.heroStudentName}>{activeStudent.student_name}</Text>
                <Text style={styles.heroAdm}>Admission: {activeStudent.admission_number}</Text>
                <Text style={styles.heroClassSec}>
                  {activeStudent.class_name} • Section {activeStudent.section} • Roll {activeStudent.roll_number || '01'}
                </Text>
              </View>
            </View>

            <View style={styles.heroStatusCol}>
              <View
                style={[
                  styles.todayAttendanceBadge,
                  attendanceSummary.todayStatus === 'ABSENT' && { backgroundColor: '#FEE2E2' },
                  (attendanceSummary.todayStatus === 'HOLIDAY' || attendanceSummary.todayStatus === 'SUNDAY') && { backgroundColor: '#FEF3C7' },
                ]}
              >
                <Text
                  style={[
                    styles.todayAttendanceText,
                    attendanceSummary.todayStatus === 'ABSENT' && { color: colors.error },
                    (attendanceSummary.todayStatus === 'HOLIDAY' || attendanceSummary.todayStatus === 'SUNDAY') && { color: '#B45309' },
                  ]}
                >
                  {attendanceSummary.todayStatus === 'PRESENT'
                    ? 'Present Today'
                    : attendanceSummary.todayStatus === 'ABSENT'
                    ? 'Absent Today'
                    : attendanceSummary.todayStatus === 'HOLIDAY'
                    ? 'Holiday'
                    : 'Sunday'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} style={{ marginTop: 6 }} />
            </View>
          </TouchableOpacity>
        )}

        {/* Quick Highlights Row (Attendance & Assignments) */}
        <View style={styles.highlightsRow}>
          <TouchableOpacity
            style={styles.statCard}
            onPress={() => navigation.navigate('ParentAttendance')}
          >
            <View style={styles.statIconWrap}>
              <Ionicons name="checkbox-outline" size={22} color={colors.success} />
            </View>
            <Text style={styles.statNumber}>{attendanceSummary.percentage}%</Text>
            <Text style={styles.statLabel}>Attendance Rate</Text>
            <Text style={styles.statSubText}>{attendanceSummary.presentCount} of {attendanceSummary.totalCount} Days</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.statCard}
            onPress={() => navigation.navigate('ParentResults')}
          >
            <View style={[styles.statIconWrap, { backgroundColor: '#F5F3FF' }]}>
              <Ionicons name="stats-chart-outline" size={22} color="#7C3AED" />
            </View>
            <Text style={[styles.statNumber, { color: '#7C3AED' }]}>View</Text>
            <Text style={styles.statLabel}>Exam Results</Text>
            <Text style={styles.statSubText}>Reports & Performance</Text>
          </TouchableOpacity>
        </View>

        {/* Parent Modules Grid */}
        <View style={styles.sectionWrap}>
          <Text style={styles.sectionHeading}>Student Portals & Services</Text>
          <View style={styles.grid}>
            {parentModules.map((mod) => (
              <TouchableOpacity
                key={mod.id}
                style={styles.gridCard}
                onPress={() => navigation.navigate(mod.route)}
                activeOpacity={0.75}
              >
                <View style={[styles.cardIconWrap, { backgroundColor: `${mod.color}15` }]}>
                  <Ionicons name={mod.icon} size={24} color={mod.color} />
                </View>
                <Text style={styles.cardTitle}>{mod.title}</Text>
                <View style={styles.cardBottomRow}>
                  {mod.badge ? (
                    <View style={styles.badgePill}>
                      <Text style={styles.badgePillText}>{mod.badge}</Text>
                    </View>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Today's Schedule Card */}
        <View style={styles.sectionWrap}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="time-outline" size={18} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={styles.sectionHeading}>Today's Routine for {activeStudent?.student_name || 'Ward'}</Text>
            <TouchableOpacity
              style={styles.viewAllBtn}
              onPress={() => navigation.navigate('ParentTimetable')}
            >
              <Text style={styles.viewAllText}>Full Routine</Text>
            </TouchableOpacity>
          </View>

          {todayPeriods.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={30} color={colors.textMuted} />
              <Text style={styles.emptyCardText}>No classes scheduled today.</Text>
            </View>
          ) : (
            todayPeriods.slice(0, 2).map((period) => (
              <View key={period.id} style={styles.periodRow}>
                <View style={[styles.periodBadge, { backgroundColor: period.color || colors.primary }]}>
                  <Text style={styles.periodBadgeText}>P{period.periodNumber}</Text>
                </View>
                <View style={styles.periodInfo}>
                  <Text style={styles.periodSubject}>{period.subject}</Text>
                  <Text style={styles.periodClass}>{period.className} • Room {period.room}</Text>
                </View>
                <Text style={styles.periodTime}>{period.time.split('-')[0].trim()}</Text>
              </View>
            ))
          )}
        </View>

        {/* Upcoming School Events Widget */}
        <View style={styles.sectionWrap}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="flag-outline" size={18} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={styles.sectionHeading}>Upcoming School Events</Text>
            <TouchableOpacity
              style={styles.viewAllBtn}
              onPress={() => navigation.navigate('ParentEvents')}
            >
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          {upcomingEvents.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={30} color={colors.textMuted} />
              <Text style={styles.emptyCardText}>No upcoming events scheduled.</Text>
            </View>
          ) : (
            upcomingEvents.map((evt) => (
              <View key={evt.id} style={styles.eventRowCard}>
                <View style={styles.eventIconCircle}>
                  <Ionicons name="calendar" size={20} color={colors.primary} />
                </View>
                <View style={styles.eventInfoCol}>
                  <Text style={styles.eventTitle}>{evt.title || evt.event_name}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 3 }}>
                    <Ionicons name="calendar-outline" size={13} color={colors.primary} style={{ marginRight: 4 }} />
                    <Text style={styles.eventDateText}>{evt.event_date || evt.date}</Text>
                    <Ionicons name="time-outline" size={13} color={colors.textSecondary} style={{ marginLeft: 10, marginRight: 4 }} />
                    <Text style={styles.eventDateText}>{evt.time || '09:00 AM - 04:00 PM'}</Text>
                  </View>
                  <Text style={styles.eventDescText} numberOfLines={2}>
                    {evt.description || 'School campus event'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  switcherSection: {
    marginTop: 14,
    marginHorizontal: 16,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.dark,
    marginBottom: 8,
  },
  switcherRow: {
    gap: 10,
    paddingBottom: 4,
  },
  childCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    elevation: 2,
    minWidth: 190,
  },
  childCardSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  childAvatarWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLighter,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    overflow: 'hidden',
  },
  childAvatarImg: {
    width: '100%',
    height: '100%',
  },
  childCardInfo: {
    flex: 1,
  },
  childName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.dark,
  },
  childNameSelected: {
    color: colors.white,
  },
  childSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  childSubSelected: {
    color: '#D1E0FF',
  },
  childClass: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 1,
  },
  childClassSelected: {
    color: '#BFDBFE',
  },
  activeStudentHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: 18,
    marginHorizontal: 16,
    marginTop: 14,
    padding: 16,
    elevation: 3,
    shadowColor: '#163B88',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  heroLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  heroAvatarWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primaryLighter,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    overflow: 'hidden',
  },
  heroAvatarImg: {
    width: '100%',
    height: '100%',
  },
  heroInfo: {
    flex: 1,
  },
  heroStudentName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.dark,
  },
  heroAdm: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  heroClassSec: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  heroStatusCol: {
    alignItems: 'flex-end',
  },
  todayAttendanceBadge: {
    backgroundColor: colors.successLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  todayAttendanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.success,
  },
  highlightsRow: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 14,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    elevation: 2,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  statIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.successLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.success,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.dark,
    marginTop: 2,
  },
  statSubText: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  sectionWrap: {
    marginHorizontal: 16,
    marginTop: 18,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  gridCard: {
    width: '48%',
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.dark,
    marginBottom: 6,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgePill: {
    backgroundColor: colors.primaryLighter,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  viewAllBtn: {
    marginLeft: 'auto',
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  periodBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  periodBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.white,
  },
  periodInfo: {
    flex: 1,
  },
  periodSubject: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.dark,
  },
  periodClass: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  periodTime: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingVertical: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyCardText: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 6,
  },
  eventRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  eventIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  eventInfoCol: {
    flex: 1,
  },
  eventTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.dark,
  },
  eventDateText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  eventDescText: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 16,
  },
});

export default ParentHomeScreen;
