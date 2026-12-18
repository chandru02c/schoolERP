import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../constants';
import { useUser } from '../../context/UserContext';
import { useAcademic } from '../../context/AcademicContext';
import { attendanceService } from '../../services/attendanceService';
import { feesService, ParentStudentFeeData } from '../../services/feesService';
import { resultService, ReportCardItem } from '../../services/resultService';
import { CustomCard, Badge, StatCard } from '../../components';
import { useBackToHome } from '../../hooks/useBackToHome';

export const ParentStudentDetailScreen = ({ route, navigation }: any) => {
  const goHome = useBackToHome(navigation, 'Parent');
  const routeStudentId = route?.params?.studentId || route?.params?.student_id;
  const { childrenList, selectedChild, selectStudentById } = useUser();
  const { activeYear } = useAcademic();

  const student =
    (routeStudentId
      ? childrenList.find((c) => String(c.student_id) === String(routeStudentId))
      : null) ||
    selectedChild ||
    childrenList[0];

  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [attendanceSummary, setAttendanceSummary] = useState({
    total_working_days: 0,
    present_days: 0,
    absent_days: 0,
    late_days: 0,
    attendance_percentage: 0,
  });
  const [feeSummary, setFeeSummary] = useState<ParentStudentFeeData | null>(null);
  const [latestExam, setLatestExam] = useState<any | null>(null);
  const [publishedReportCards, setPublishedReportCards] = useState<ReportCardItem[]>([]);

  useEffect(() => {
    if (routeStudentId) {
      selectStudentById(routeStudentId);
    }
  }, [routeStudentId, selectStudentById]);

  const loadStudentOverview = useCallback(async () => {
    if (!student?.student_id) {
      setIsLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const yearId = activeYear?.academic_year_id ? Number(activeYear.academic_year_id) : undefined;
      const [attRes, feesRes, resultsRes, rcRes] = await Promise.allSettled([
        attendanceService.getStudentReport(
          student.student_id,
          yearId ? { academic_year_id: yearId } : undefined
        ),
        feesService.getParentStudentFees({
          studentId: student.student_id,
          academicYearId: yearId,
        }),
        resultService.getStudentResults(student.student_id, yearId),
        resultService.getReportCards(student.student_id, yearId),
      ]);

      if (attRes.status === 'fulfilled' && attRes.value) {
        const rep = attRes.value;
        const studentsArr = Array.isArray(rep?.students)
          ? rep.students
          : Array.isArray(rep?.data?.students)
          ? rep.data.students
          : [];
        const matched =
          studentsArr.find((s: any) => String(s.student_id) === String(student.student_id)) ||
          studentsArr[0];
        const absentRecords =
          rep?.absent_records ||
          matched?.absent_records ||
          rep?.data?.absent_records ||
          [];
        const holidays = rep?.holidays || rep?.data?.holidays || [];
        const startDate =
          rep?.academic_year?.start_date ||
          rep?.academic_year?.academic_year_start ||
          activeYear?.start_date ||
          '2026-06-01';

        if (rep?.summary) {
          setAttendanceSummary({
            total_working_days: Number(rep.summary.total_working_days || 0),
            present_days: Number(rep.summary.present_days || 0),
            absent_days: Number(rep.summary.absent_days || 0),
            late_days: 0,
            attendance_percentage: Number(rep.summary.attendance_percentage ?? 100),
          });
        } else {
          const calc = attendanceService.calculateParentAttendance({
            startDate,
            endDate: new Date(),
            absentRecords: Array.isArray(absentRecords) ? absentRecords : [],
            holidays: Array.isArray(holidays) ? holidays : [],
          });
          setAttendanceSummary({
            total_working_days: calc.total_working_days,
            present_days: calc.present_days,
            absent_days: calc.absent_days,
            late_days: 0,
            attendance_percentage: calc.attendance_percentage,
          });
        }
      }

      if (feesRes.status === 'fulfilled' && feesRes.value?.students) {
        const matchedFee =
          feesRes.value.students.find(
            (s) => String(s.student_id) === String(student.student_id)
          ) || feesRes.value.students[0] || null;
        setFeeSummary(matchedFee);
      } else {
        setFeeSummary(null);
      }

      if (resultsRes.status === 'fulfilled' && resultsRes.value?.exams) {
        const publishedExams = resultsRes.value.exams.filter(
          (e) => e.subjects && e.subjects.length > 0
        );
        setLatestExam(publishedExams[0] || null);
      } else {
        setLatestExam(null);
      }

      if (rcRes.status === 'fulfilled' && Array.isArray(rcRes.value)) {
        setPublishedReportCards(
          rcRes.value.filter((rc) => rc.is_published === true && rc.status === 'PUBLISHED')
        );
      } else {
        setPublishedReportCards([]);
      }
    } catch (err) {
      console.warn('[ParentStudentDetailScreen] Load overview error:', err);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [student?.student_id, activeYear?.academic_year_id, activeYear?.start_date]);

  useEffect(() => {
    setIsLoading(true);
    loadStudentOverview();
  }, [loadStudentOverview]);

  useFocusEffect(
    useCallback(() => {
      loadStudentOverview();
    }, [loadStudentOverview])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadStudentOverview();
  }, [loadStudentOverview]);

  if (!student) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={goHome}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Student Overview</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.textSecondary }}>Student record not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={goHome}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Student Overview</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Full Student Information Card */}
        <CustomCard style={styles.studentInfoCard}>
          <Image
            source={{
              uri:
                student.avatar_url ||
                student.student_photo ||
                'https://images.unsplash.com/photo-1544717305-2782549b5136?w=150',
            }}
            style={styles.avatarLarge}
          />
          <Text style={styles.studentName}>{student.student_name}</Text>
          <Text style={styles.admissionText}>Admission ID: {student.admission_number || 'N/A'}</Text>
          <Text style={styles.classText}>
            {student.class_name}
            {student.section ? ` • Section ${student.section}` : ''}
            {student.roll_number ? ` • Roll #${student.roll_number}` : ''}
          </Text>

          {/* Fee Status Badge */}
          <TouchableOpacity
            style={styles.feeStatusRow}
            onPress={() => navigation.navigate('ParentFees', { student_id: student.student_id })}
            activeOpacity={0.7}
          >
            <Text style={styles.feeLabel}>Fee Balance Status:</Text>
            {isLoading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Badge
                label={
                  feeSummary
                    ? Number(feeSummary.balance_amount || 0) <= 0
                      ? 'Paid in Full'
                      : `Due ₹${Number(feeSummary.balance_amount).toLocaleString('en-IN')}`
                    : 'View Fees'
                }
                variant={
                  feeSummary && Number(feeSummary.balance_amount || 0) <= 0 ? 'success' : 'warning'
                }
                size="medium"
              />
            )}
          </TouchableOpacity>
        </CustomCard>

        {/* Attendance Summary */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeading}>Attendance Summary</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('ParentAttendance', { student_id: student.student_id })}
          >
            <Text style={styles.sectionAction}>View Details</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.statsRow}>
          <StatCard
            label="Present Days"
            value={`${attendanceSummary.present_days} / ${attendanceSummary.total_working_days}`}
            icon="checkbox-outline"
            color="#10B981"
            sublabel={`${attendanceSummary.attendance_percentage}%`}
          />
          <StatCard
            label="Absent Days"
            value={`${attendanceSummary.absent_days}`}
            icon="alert-circle-outline"
            color="#EF4444"
            sublabel="Recorded"
          />
        </View>

        {/* Academic Performance & Published Exam Results */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeading}>Latest Published Exam</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('ParentResults', { student_id: student.student_id })}
          >
            <Text style={styles.sectionAction}>All Results</Text>
          </TouchableOpacity>
        </View>
        <CustomCard style={styles.resultCard}>
          {isLoading ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ paddingVertical: 16 }} />
          ) : latestExam ? (
            <>
              <View style={styles.resultTopRow}>
                <Text style={styles.examTitle}>{latestExam.exam_name}</Text>
                <Badge
                  label={`${Number(latestExam.percentage || 0).toFixed(1)}%`}
                  variant={Number(latestExam.percentage || 0) >= 40 ? 'success' : 'warning'}
                  size="small"
                />
              </View>
              <Text style={styles.rankText}>
                Grade: {latestExam.grade || '-'} • Total: {latestExam.scored_marks ?? 0}/{latestExam.total_marks ?? 0}
              </Text>

              <View style={styles.subjectBreakdown}>
                {(latestExam.subjects || []).map((sub: any, idx: number) => (
                  <View key={`${sub.subject_name}_${idx}`} style={styles.subjectRow}>
                    <Text style={styles.subjectName}>{sub.subject_name}</Text>
                    <Text style={styles.subjectMarks}>
                      {sub.is_absent
                        ? 'Absent'
                        : `${sub.scored_marks ?? 0} / ${sub.max_marks ?? 100}${sub.grade ? ` (${sub.grade})` : ''}`}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Text style={styles.emptyInfoText}>No published exam results yet for this student.</Text>
          )}
        </CustomCard>

        {/* Published Report Cards & Quick Links */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeading}>Report Cards & Quick Access</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('ParentReportCards', { student_id: student.student_id })}
          >
            <Text style={styles.sectionAction}>Report Cards</Text>
          </TouchableOpacity>
        </View>
        <CustomCard style={styles.taskCard}>
          <TouchableOpacity
            style={styles.taskRow}
            onPress={() => navigation.navigate('ParentReportCards', { student_id: student.student_id })}
          >
            <View style={[styles.taskIconWrap, { backgroundColor: '#F5F3FF' }]}>
              <Ionicons name="document-text-outline" size={18} color="#7C3AED" />
            </View>
            <View style={styles.taskInfo}>
              <Text style={styles.taskTitle}>Published Report Cards</Text>
              <Text style={styles.taskSub}>
                {publishedReportCards.length > 0
                  ? `${publishedReportCards.length} published card(s) ready to view & download`
                  : 'No published report cards yet'}
              </Text>
            </View>
            <Badge
              label={publishedReportCards.length > 0 ? `${publishedReportCards.length} Ready` : 'None'}
              variant={publishedReportCards.length > 0 ? 'success' : 'warning'}
              size="small"
            />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.taskRow}
            onPress={() => navigation.navigate('ParentTimetable', { student_id: student.student_id })}
          >
            <View style={[styles.taskIconWrap, { backgroundColor: '#EFF6FF' }]}>
              <Ionicons name="calendar-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.taskInfo}>
              <Text style={styles.taskTitle}>Class Timetable</Text>
              <Text style={styles.taskSub}>
                View weekly schedule for {student.class_name}{student.section ? ` - ${student.section}` : ''}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </CustomCard>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  studentInfoCard: {
    alignItems: 'center',
    paddingVertical: 20,
    marginBottom: 16,
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 10,
  },
  studentName: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.dark,
  },
  admissionText: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  classText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  feeStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: '#F1F5F9',
    width: '100%',
    justifyContent: 'space-between',
  },
  feeLabel: {
    fontSize: 13,
    color: colors.dark,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  emptyInfoText: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 14,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.dark,
    marginLeft: 2,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  resultCard: {
    padding: 16,
    marginBottom: 12,
  },
  resultTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  examTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.dark,
  },
  rankText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 10,
  },
  subjectBreakdown: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
  },
  subjectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  subjectName: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  subjectMarks: {
    fontSize: 13,
    color: colors.dark,
    fontWeight: '700',
  },
  taskCard: {
    padding: 14,
    marginBottom: 20,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  taskIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  taskInfo: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.dark,
  },
  taskSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 8,
  },
});

export default ParentStudentDetailScreen;
