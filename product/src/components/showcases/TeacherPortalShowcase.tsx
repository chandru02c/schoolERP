import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  Bell,
  Calendar,
  CalendarDays,
  CalendarOff,
  Check,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCircle,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { PreviewLabel } from '@/components/common/PreviewLabel';
import {
  demoCalendarEntries,
  demoSchoolEvents,
  demoTeacherClasses,
  demoTeacherDetails,
  demoTeacherLeaves,
  demoTeacherNotifications,
  demoTeacherProfile,
  demoTeacherWeeklyTimetable,
} from '@/data/showcases';

type TeacherTabId =
  | 'dashboard'
  | 'students'
  | 'attendance'
  | 'exams'
  | 'report-card'
  | 'timetable'
  | 'calendar'
  | 'notifications'
  | 'events'
  | 'profile'
  | 'leave';

interface SidebarGroup {
  title: string;
  items: { id: TeacherTabId; label: string; Icon: typeof LayoutDashboard }[];
}

const teacherSidebarGroups: SidebarGroup[] = [
  {
    title: 'Main',
    items: [{ id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard }],
  },
  {
    title: 'Academic',
    items: [
      { id: 'students', label: 'Students', Icon: Users },
      { id: 'attendance', label: 'Attendance', Icon: CheckSquare },
      { id: 'exams', label: 'Exams & Marks', Icon: FileSpreadsheet },
      { id: 'report-card', label: 'Report Card', Icon: Award },
    ],
  },
  {
    title: 'Planning',
    items: [
      { id: 'timetable', label: 'Timetable', Icon: Clock },
      { id: 'calendar', label: 'Calendar', Icon: Calendar },
    ],
  },
  {
    title: 'Communication',
    items: [{ id: 'notifications', label: 'Notifications', Icon: Bell }],
  },
  {
    title: 'School',
    items: [{ id: 'events', label: 'Events', Icon: CalendarDays }],
  },
  {
    title: 'Account',
    items: [
      { id: 'profile', label: 'My Profile', Icon: UserCircle },
      { id: 'leave', label: 'Leave Management', Icon: CalendarOff },
    ],
  },
];

const allTabs = teacherSidebarGroups.flatMap((g) => g.items);
const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const calBadgeStyles = {
  Holiday: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  Exam: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  Event: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  PTM: 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300',
};

const leaveStatusStyles = {
  Pending: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  Approved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  Rejected: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
};

export function TeacherPortalShowcase() {
  const [activeTab, setActiveTab] = useState<TeacherTabId>('dashboard');
  const [selectedClassId, setSelectedClassId] = useState(demoTeacherClasses[0].id);
  const [selectedDay, setSelectedDay] = useState<(typeof weekDays)[number]>('Mon');
  const [calendarFilter, setCalendarFilter] = useState<'All' | 'Holiday' | 'Exam' | 'Event' | 'PTM'>('All');
  const [leaveFilter, setLeaveFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected'>('All');
  const [notifications, setNotifications] = useState(demoTeacherNotifications);
  const [attendanceOverrides, setAttendanceOverrides] = useState<Record<string, 'Present' | 'Absent'>>({});
  const [attendanceSession, setAttendanceSession] = useState<'Morning' | 'Afternoon'>('Morning');

  const currentClass =
    demoTeacherClasses.find((c) => c.id === selectedClassId) ?? demoTeacherClasses[0];
  const currentTabMeta = allTabs.find((t) => t.id === activeTab) ?? allTabs[0];
  const TabIcon = currentTabMeta.Icon;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredCalendar =
    calendarFilter === 'All'
      ? demoCalendarEntries
      : demoCalendarEntries.filter((e) => e.type === calendarFilter);

  const filteredLeaves =
    leaveFilter === 'All'
      ? demoTeacherLeaves
      : demoTeacherLeaves.filter((l) => l.status === leaveFilter);

  const toggleAttendance = (roll: string, baseStatus: 'Present' | 'Absent') => {
    const key = `${currentClass.id}-${attendanceSession}-${roll}`;
    setAttendanceOverrides((prev) => {
      const existing = prev[key] ?? baseStatus;
      return { ...prev, [key]: existing === 'Present' ? 'Absent' : 'Present' };
    });
  };

  const getStudentAttendanceStatus = (roll: string, baseStatus: 'Present' | 'Absent') => {
    const key = `${currentClass.id}-${attendanceSession}-${roll}`;
    return attendanceOverrides[key] ?? baseStatus;
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const classSwitcherBar = (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
        Assigned Class:
      </span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Switch assigned class">
        {demoTeacherClasses.map((cls) => {
          const active = cls.id === selectedClassId;
          return (
            <button
              key={cls.id}
              type="button"
              onClick={() => setSelectedClassId(cls.id)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <span>{cls.label}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  active
                    ? 'bg-white/20 text-white'
                    : cls.role === 'Class Teacher'
                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {cls.role === 'Class Teacher' ? 'CT' : 'Subject'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="card-elevated overflow-hidden rounded-3xl">
      {/* Window chrome — matches AdminPortalShowcase */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-[#0b1633]">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
          <span className="ml-2 inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
            <Lock className="h-3 w-3 text-teal-500" aria-hidden="true" />
            teacher-portal / {activeTab}
          </span>
        </div>
        <PreviewLabel text="Conceptual Teacher Portal • Illustrative Demo Data" />
      </div>

      {/* Sidebar + Main panel grid — matches AdminPortalShowcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Dark slate sidebar matching TeacherLayout.tsx */}
        <div
          role="tablist"
          aria-label="Teacher Web Portal navigation"
          className="mockup-scroll flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-gradient-to-b from-[#0F172A] to-[#1E293B] p-3 lg:col-span-3 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0 lg:border-slate-800"
        >
          {/* Compact desk identity on desktop */}
          <div className="mb-2 hidden items-center gap-2.5 border-b border-white/10 px-2 pb-3 lg:flex">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-cyan-500 text-xs font-extrabold text-white">
              MK
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{demoTeacherProfile.name}</div>
              <div className="text-[10px] font-semibold tracking-wider text-teal-300 uppercase">
                Teacher Desk
              </div>
            </div>
          </div>

          {teacherSidebarGroups.map((group) => (
            <div key={group.title} className="flex shrink-0 gap-1.5 lg:block lg:space-y-1">
              <div className="mt-2 hidden px-3 pb-0.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase lg:block">
                {group.title}
              </div>
              {group.items.map((item) => {
                const active = item.id === activeTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(item.id)}
                    className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer lg:w-full ${
                      active
                        ? 'bg-gradient-to-r from-teal-600 to-cyan-500 text-white shadow-md'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <item.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'notifications' && unreadCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          active ? 'bg-white/25 text-white' : 'bg-teal-500 text-white'
                        }`}
                      >
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Main interactive panel */}
        <div className="min-h-[480px] p-5 sm:p-7 lg:col-span-9">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              role="tabpanel"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {/* Shared Panel Header */}
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-teal-700 uppercase dark:text-teal-300">
                    <TabIcon className="h-4 w-4" aria-hidden="true" />
                    Teacher Portal • {currentTabMeta.label}
                  </div>
                </div>
                <span className="rounded-xl bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-500/15 dark:text-teal-200">
                  Academic Year: {demoTeacherProfile.academicYear}
                </span>
              </div>

              {/* 1. DASHBOARD */}
              {activeTab === 'dashboard' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Welcome back, {demoTeacherProfile.name}
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Overview of assigned classes, today’s teaching schedule, pending leave status,
                    and quick classroom actions.
                  </p>

                  {classSwitcherBar}

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      {
                        label: 'Assigned Classes',
                        value: `${demoTeacherClasses.length}`,
                        note: '1 CT • 2 Subject',
                      },
                      {
                        label: 'Selected Roster',
                        value: `${currentClass.studentCount}`,
                        note: currentClass.label,
                      },
                      {
                        label: 'Today Attendance',
                        value: currentClass.attendanceToday
                          ? `${currentClass.attendanceToday.present}/${currentClass.studentCount}`
                          : 'Restricted',
                        note: currentClass.canMarkAttendance ? 'Class Teacher Set' : 'CT Only on Web',
                      },
                      {
                        label: 'Leave Available',
                        value: `${demoTeacherDetails.leaveQuota.available} d`,
                        note: `${demoTeacherDetails.leaveQuota.pending} pending`,
                      },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {kpi.label}
                        </div>
                        <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                          {kpi.value}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {kpi.note}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                          Selected Class Snapshot
                        </span>
                        <Badge tone={currentClass.role === 'Class Teacher' ? 'blue' : 'teal'}>
                          {currentClass.role}
                        </Badge>
                      </div>
                      <div className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">
                        {currentClass.label} — {currentClass.subject}
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {currentClass.room} • Next: {currentClass.nextPeriod}
                      </p>
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {currentClass.recentActivity}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800">
                      <div className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                        Today’s Teaching Periods
                      </div>
                      <div className="mt-3 space-y-2">
                        {demoTeacherWeeklyTimetable.Tue.map((slot) => (
                          <div
                            key={slot.period}
                            className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900/60"
                          >
                            <span className="font-bold text-slate-900 dark:text-white">
                              {slot.className} • {slot.subject}
                            </span>
                            <span className="font-semibold text-teal-700 dark:text-teal-300">
                              {slot.period} ({slot.time})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. STUDENTS */}
              {activeTab === 'students' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Assigned Class Student Roster
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Filtered automatically to classes where you are assigned as Class Teacher or
                    Subject Teacher.
                  </p>

                  {classSwitcherBar}

                  <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:bg-slate-900/80 dark:text-slate-400">
                      <span>
                        {currentClass.label} ({currentClass.room}) • {currentClass.studentCount}{' '}
                        Students Total
                      </span>
                      <span>Sample 4 Records</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[480px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 text-[11px] text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                            <th className="px-4 py-2.5 font-semibold">Roll</th>
                            <th className="px-4 py-2.5 font-semibold">Student Name</th>
                            <th className="px-4 py-2.5 font-semibold">Section</th>
                            <th className="px-4 py-2.5 font-semibold">Avg Score</th>
                            <th className="px-4 py-2.5 font-semibold">Today</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {currentClass.sampleStudents.map((stu) => (
                            <tr key={stu.roll} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="px-4 py-3 font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                                #{stu.roll}
                              </td>
                              <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                                {stu.name}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                                {currentClass.section}
                              </td>
                              <td className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {stu.avg}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    stu.status === 'Present'
                                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                      : 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                                  }`}
                                >
                                  {stu.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. ATTENDANCE */}
              {activeTab === 'attendance' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Morning &amp; Afternoon Attendance
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Exception-based attendance where students default to Present. On the Teacher
                    Web Portal, marking is strictly restricted to Class Teacher sets.
                  </p>

                  {classSwitcherBar}

                  {!currentClass.canMarkAttendance ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-6 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
                      <Lock
                        className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400"
                        aria-hidden="true"
                      />
                      <h4 className="mt-3 text-base font-bold text-amber-950 dark:text-amber-100">
                        Attendance Marking Restricted for {currentClass.label}
                      </h4>
                      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-amber-900/90 dark:text-amber-200">
                        You are assigned as <strong>Subject Teacher ({currentClass.subject})</strong>{' '}
                        for this class. Switch to <strong>Class 5A (CT)</strong> above to test
                        interactive attendance toggles.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-900">
                          {(['Morning', 'Afternoon'] as const).map((sess) => (
                            <button
                              key={sess}
                              type="button"
                              onClick={() => setAttendanceSession(sess)}
                              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                                attendanceSession === sess
                                  ? 'bg-teal-600 text-white shadow-sm'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                              }`}
                            >
                              {sess} Session
                            </button>
                          ))}
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Tap P / A badges below to toggle (demo only)
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800">
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {currentClass.sampleStudents.map((stu) => {
                            const status = getStudentAttendanceStatus(stu.roll, stu.status);
                            return (
                              <div
                                key={stu.roll}
                                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                              >
                                <div className="flex items-center gap-3">
                                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                    {stu.roll}
                                  </span>
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {stu.name}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleAttendance(stu.roll, stu.status)}
                                  className={`rounded-full px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                                    status === 'Present'
                                      ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                                      : 'bg-red-500 text-white hover:bg-red-600'
                                  }`}
                                >
                                  {status === 'Present' ? 'P • Present' : 'A • Absent'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. EXAMS & MARKS */}
              {activeTab === 'exams' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Exams &amp; Subject Marks Entry
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Subject-level access ensures teachers edit only assigned subjects; unassigned
                    subjects display clearly as locked read-only rows.
                  </p>

                  {classSwitcherBar}

                  <div className="mb-4 flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      Mathematics — Assigned (Editable)
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      English &amp; Social — Locked Read-Only
                    </span>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:bg-slate-900/80 dark:text-slate-400">
                      <span>Term 1 Mid-Term • {currentClass.label} • Mathematics</span>
                      <span>Max Marks: 100</span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {currentClass.sampleStudents.map((stu, idx) => (
                        <div
                          key={stu.roll}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              #{stu.roll} {stu.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Draft saved • Editable by {demoTeacherProfile.name}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-900 dark:bg-slate-800 dark:text-white">
                              {[92, 95, 81, 89][idx % 4]} / 100
                            </span>
                            <Badge tone="green">{['A+', 'A+', 'A', 'A'][idx % 4]}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 5. REPORT CARD */}
              {activeTab === 'report-card' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Term Report Cards (Assigned Sets)
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Preview term report cards combining scholastic subjects, co-scholastic grades,
                    and attendance summaries for classes you teach.
                  </p>

                  {classSwitcherBar}

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: 'Term', value: 'Term 1', note: 'Active cycle' },
                      { label: 'Class Set', value: currentClass.label, note: currentClass.role },
                      { label: 'Format', value: 'HTML', note: 'Preview & print' },
                      {
                        label: 'Status',
                        value: currentClass.id === '5a' ? 'Published' : 'Generated',
                        note: currentClass.id === '5a' ? 'Parents notified' : 'Awaiting publish',
                      },
                    ].map((m) => (
                      <div
                        key={m.label}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {m.label}
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
                          {m.value}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {m.note}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800">
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {currentClass.sampleStudents.map((stu, idx) => (
                        <div
                          key={stu.roll}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {stu.name} (Roll #{stu.roll})
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              Scholastic + Co-Scholastic + Attendance summary
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                              {stu.avg}
                            </span>
                            <Badge tone={currentClass.id === '5a' ? 'green' : 'blue'}>
                              {currentClass.id === '5a' ? 'Published' : `Draft #${idx + 1}`}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 6. TIMETABLE */}
              {activeTab === 'timetable' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Weekly Teaching Timetable
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Monday–Saturday teaching routine spanning all assigned Class Teacher and Subject
                    Teacher periods.
                  </p>

                  <div className="mb-5 flex flex-wrap gap-1.5" role="group" aria-label="Select day of week">
                    {weekDays.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setSelectedDay(day)}
                        className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                          selectedDay === day
                            ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {demoTeacherWeeklyTimetable[selectedDay].map((slot) => (
                      <div
                        key={`${selectedDay}-${slot.period}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="flex items-center gap-3.5">
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-xs font-extrabold text-white">
                            {slot.period}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {slot.className} — {slot.subject}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {slot.room}
                            </div>
                          </div>
                        </div>
                        <Badge tone="teal">{slot.time}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 7. CALENDAR */}
              {activeTab === 'calendar' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Academic Calendar
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    School holidays, scheduled examinations, PTMs, and cultural events synchronized
                    under Academic Year {demoTeacherProfile.academicYear}.
                  </p>

                  <div className="mb-5 flex flex-wrap gap-1.5">
                    {(['All', 'Holiday', 'Exam', 'Event', 'PTM'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setCalendarFilter(type)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                          calendarFilter === type
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {filteredCalendar.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white">
                            <span className="text-sm font-extrabold leading-none">{entry.day}</span>
                            <span className="mt-0.5 text-[9px] font-bold uppercase text-slate-500 dark:text-slate-400">
                              Jan
                            </span>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {entry.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {entry.dateLabel} • {entry.description}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            calBadgeStyles[entry.type]
                          }`}
                        >
                          {entry.type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 8. NOTIFICATIONS */}
              {activeTab === 'notifications' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        Notifications Inbox
                      </h3>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        {unreadCount} unread update{unreadCount === 1 ? '' : 's'} — click any item
                        to mark as read.
                      </p>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-200 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark All Read
                      </button>
                    )}
                  </div>

                  <div className="mt-5 space-y-2.5">
                    {notifications.map((notif) => (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={() => markNotificationRead(notif.id)}
                        className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                          notif.read
                            ? 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/40'
                            : 'border-teal-300 bg-teal-50/60 dark:border-teal-500/40 dark:bg-teal-500/10'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            {!notif.read && (
                              <span
                                className="h-2 w-2 rounded-full bg-teal-500"
                                aria-label="Unread"
                              />
                            )}
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {notif.title}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {notif.message}
                          </p>
                          <div className="mt-1.5 text-[11px] text-slate-400">{notif.time}</div>
                        </div>
                        <Badge tone={notif.read ? 'slate' : 'teal'}>{notif.category}</Badge>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 9. EVENTS */}
              {activeTab === 'events' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    School Events (Read-Only View)
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Published campus events, cultural programs, sports meets, and meetings shared
                    by school administration.
                  </p>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {demoSchoolEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={ev.status === 'Upcoming' ? 'blue' : 'slate'}>
                            {ev.status}
                          </Badge>
                          <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                            {ev.type}
                          </span>
                        </div>
                        <h4 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                          {ev.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {ev.description}
                        </p>
                        <div className="mt-3 space-y-1 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <div className="flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                            {ev.date} • {ev.time}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                            {ev.venue} • {ev.mediaNote}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 10. MY PROFILE */}
              {activeTab === 'profile' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    My Profile &amp; Teaching Role
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Faculty identity, contact details, assigned Academic Sets, and annual leave
                    quota summary.
                  </p>

                  <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-r from-[#0F172A] to-[#0D9488] p-5 text-white">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 text-lg font-extrabold">
                        MK
                      </span>
                      <div>
                        <div className="text-xl font-extrabold">{demoTeacherProfile.name}</div>
                        <div className="text-xs text-teal-100">
                          {demoTeacherDetails.designation} • {demoTeacherProfile.employeeCode}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800">
                      <div className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                        Contact &amp; Employment (Fictional)
                      </div>
                      <dl className="mt-3 space-y-2.5 text-xs">
                        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                          <Mail className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                          <span>{demoTeacherDetails.email}</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                          <Phone className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                          <span>{demoTeacherDetails.phone}</span>
                        </div>
                        <div className="flex justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                          <span className="text-slate-500">Department</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {demoTeacherProfile.department}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Qualification</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {demoTeacherDetails.qualification}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Joining Date</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {demoTeacherDetails.joiningDate}
                          </span>
                        </div>
                      </dl>
                    </div>

                    <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800">
                      <div className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                        Assigned Sets ({demoTeacherProfile.academicYear})
                      </div>
                      <div className="mt-3 space-y-2">
                        {demoTeacherClasses.map((cls) => (
                          <div
                            key={cls.id}
                            className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs dark:bg-slate-900/60"
                          >
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">
                                {cls.label} ({cls.room})
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {cls.subject}
                              </div>
                            </div>
                            <Badge tone={cls.role === 'Class Teacher' ? 'blue' : 'teal'}>
                              {cls.role}
                            </Badge>
                          </div>
                        ))}
                      </div>
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                        Web login managed via Amazon Cognito (OAuth2/PKCE)
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 11. LEAVE MANAGEMENT */}
              {activeTab === 'leave' && (
                <div>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Teacher Leave Management
                  </h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-300">
                    Track annual leave balances, view request statuses, and read administrative
                    remarks on past applications.
                  </p>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: 'Total Quota', value: `${demoTeacherDetails.leaveQuota.total} d`, tone: 'text-slate-900 dark:text-white' },
                      { label: 'Approved', value: `${demoTeacherDetails.leaveQuota.approved} d`, tone: 'text-emerald-700 dark:text-emerald-300' },
                      { label: 'Pending', value: `${demoTeacherDetails.leaveQuota.pending} d`, tone: 'text-amber-700 dark:text-amber-300' },
                      { label: 'Available', value: `${demoTeacherDetails.leaveQuota.available} d`, tone: 'text-teal-700 dark:text-teal-300' },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {item.label}
                        </div>
                        <div className={`mt-1 text-xl font-extrabold ${item.tone}`}>
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 mb-4 flex flex-wrap gap-1.5">
                    {(['All', 'Pending', 'Approved', 'Rejected'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setLeaveFilter(status)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                          leaveFilter === status
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {filteredLeaves.map((leave) => (
                      <div
                        key={leave.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800"
                      >
                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {leave.type} • {leave.days} day{leave.days > 1 ? 's' : ''}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {leave.from} – {leave.to} • {leave.reason}
                          </div>
                          <div className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Admin Remark: {leave.adminRemark}
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            leaveStatusStyles[leave.status]
                          }`}
                        >
                          {leave.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
