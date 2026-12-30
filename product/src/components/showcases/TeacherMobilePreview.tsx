import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Bell,
  Calendar,
  CheckSquare,
  Clock,
  Home,
  Lock,
  Mail,
  PenLine,
  Phone,
  UserCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { PreviewLabel } from '@/components/common/PreviewLabel';
import {
  demoCalendarEntries,
  demoSchoolEvents,
  demoTeacherClasses,
  demoTeacherDetails,
  demoTeacherProfile,
  demoTeacherWeeklyTimetable,
} from '@/data/showcases';

type TeacherMobileTab = 'home' | 'attendance' | 'marks' | 'schedule';
type TeacherBottomTab = 'home' | 'timetable' | 'calendar' | 'profile';
type HomeSubView = 'dashboard' | 'attendance' | 'marks';

const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const calDotColors = {
  Holiday: 'bg-red-500',
  Exam: 'bg-amber-500',
  Event: 'bg-blue-600',
  PTM: 'bg-teal-500',
};

const calBadgeTones = {
  Holiday: 'bg-red-50 text-red-700',
  Exam: 'bg-amber-50 text-amber-800',
  Event: 'bg-blue-50 text-blue-700',
  PTM: 'bg-teal-50 text-teal-800',
};

interface TeacherMobilePreviewProps {
  variant?: 'compact' | 'full';
}

export function TeacherMobilePreview({ variant = 'compact' }: TeacherMobilePreviewProps) {
  const [selectedClassId, setSelectedClassId] = useState(demoTeacherClasses[0].id);
  const [tab, setTab] = useState<TeacherMobileTab>('home');
  const [bottomTab, setBottomTab] = useState<TeacherBottomTab>('home');
  const [homeSubView, setHomeSubView] = useState<HomeSubView>('dashboard');
  const [selectedDay, setSelectedDay] = useState<(typeof weekDays)[number]>('Mon');
  const [selectedCalId, setSelectedCalId] = useState(demoCalendarEntries[0].id);

  const cls = demoTeacherClasses.find((c) => c.id === selectedClassId) ?? demoTeacherClasses[0];
  const selectedCal =
    demoCalendarEntries.find((e) => e.id === selectedCalId) ?? demoCalendarEntries[0];

  const isFull = variant === 'full';

  return (
    <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
      {/* Phone mockup */}
      <div className="order-2 flex flex-col items-center lg:order-1 lg:col-span-6">
        <div className="mb-3">
          <PreviewLabel text="Conceptual Teacher App • Fictional Demo Data" />
        </div>
        <div className="relative flex w-full max-w-[330px] flex-col overflow-hidden rounded-[2.6rem] border-[8px] border-slate-900 bg-[#F5F7FB] shadow-2xl shadow-blue-950/30 dark:border-slate-700">
          <div className="mx-auto mt-2 h-5 w-28 rounded-full bg-slate-900" aria-hidden="true" />

          <div className="mx-2 mt-2 rounded-2xl bg-gradient-to-br from-[#0E275C] to-[#1D4FA3] p-4 text-white">
            <div className="flex items-center justify-between text-[10px] text-blue-200">
              <span>Teacher Workspace</span>
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="mt-1 text-sm font-bold">{demoTeacherProfile.name}</div>
            <div className="mt-3 text-[10px] font-semibold text-cyan-200 uppercase">
              Assigned Classes
            </div>
            <div className="mt-1.5 flex gap-1.5">
              {demoTeacherClasses.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedClassId(item.id)}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold transition-all cursor-pointer ${
                    item.id === selectedClassId
                      ? 'bg-cyan-400 text-slate-950 shadow'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  <span>{item.label.replace('Class ', '')}</span>
                  {item.role === 'Class Teacher' && (
                    <span className="rounded bg-blue-900/80 px-1 text-[8px] text-cyan-200">
                      CT
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Compact mode keeps the original top tab strip untouched */}
          {!isFull && (
            <div className="mx-2 mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
              {(
                [
                  { id: 'home', label: 'Home', Icon: Calendar },
                  { id: 'attendance', label: 'Attend.', Icon: CheckSquare },
                  { id: 'marks', label: 'Marks', Icon: PenLine },
                  { id: 'schedule', label: 'Timetable', Icon: Clock },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-bold transition-all cursor-pointer ${
                    tab === item.id
                      ? 'bg-white text-[#163B88] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <item.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Screen content */}
          <div className={`${isFull ? 'h-[315px] overflow-y-auto mockup-scroll' : 'min-h-[245px]'} p-3 text-slate-900`}>
            <AnimatePresence mode="wait">
              {!isFull ? (
                <motion.div
                  key={`${cls.id}-${tab}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  {tab === 'home' && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="text-[10px] font-semibold text-slate-500">
                          Active Class • {cls.role}
                        </div>
                        <div className="mt-0.5 text-base font-extrabold text-slate-900">
                          {cls.label} ({cls.room})
                        </div>
                        <div className="mt-1 text-[11px] text-slate-600">{cls.nextPeriod}</div>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {['Attendance', 'Marks', 'Leave', 'Students', 'Events', 'Class Fees'].map(
                          (action) => (
                            <div
                              key={action}
                              className="rounded-xl bg-white px-2 py-2.5 text-[10px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-100"
                            >
                              {action}
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {tab === 'attendance' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                        <span>{cls.label} • Today</span>
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[#163B88]">
                          Morning / Afternoon
                        </span>
                      </div>
                      {cls.sampleStudents.map((stu) => (
                        <div
                          key={stu.roll}
                          className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs shadow-sm ring-1 ring-slate-100"
                        >
                          <span className="font-semibold text-slate-800">
                            {stu.roll}. {stu.name}
                          </span>
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold ${
                              stu.status === 'Present'
                                ? 'bg-emerald-500 text-white'
                                : 'bg-red-500 text-white'
                            }`}
                          >
                            {stu.status === 'Present' ? 'P' : 'A'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {tab === 'marks' && (
                    <div className="space-y-2">
                      <div className="rounded-xl bg-emerald-50 p-2.5 text-[11px] font-semibold text-emerald-800">
                        Mathematics — Assigned (Editable)
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-slate-100 p-2.5 text-[11px] font-semibold text-slate-500">
                        <span>English Literature (Read-Only)</span>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="rounded-xl bg-white p-3 text-xs shadow-sm ring-1 ring-slate-100">
                        <div className="font-bold text-slate-800">Unit Test 1 • Draft Saved</div>
                        <div className="mt-1 text-[10px] text-slate-500">
                          Enter scores up to max marks, mark AB if absent, then Publish Exam to
                          alert linked parents.
                        </div>
                      </div>
                    </div>
                  )}

                  {tab === 'schedule' && (
                    <div className="space-y-2">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        Teaching Schedule (Full Day)
                      </div>
                      {[
                        { p: 'P2 • 09:45', c: 'Class 5A', s: 'Mathematics • Room 204' },
                        { p: 'P4 • 11:30', c: 'Class 6B', s: 'Mathematics • Room 302' },
                        { p: 'P6 • 02:10', c: 'Class 7A', s: 'Mathematics • Room 308' },
                      ].map((slot) => (
                        <div
                          key={slot.p}
                          className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-100"
                        >
                          <div className="flex justify-between text-xs font-bold text-slate-900">
                            <span>{slot.c}</span>
                            <span className="text-[#163B88]">{slot.p}</span>
                          </div>
                          <div className="text-[10px] text-slate-500">{slot.s}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key={`${cls.id}-${bottomTab}-${homeSubView}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  {/* FULL MODE: 1. HOME */}
                  {bottomTab === 'home' && homeSubView === 'dashboard' && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold text-slate-500">
                            Active Class • {cls.role}
                          </span>
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-[#163B88]">
                            {cls.studentCount} Students
                          </span>
                        </div>
                        <div className="mt-0.5 text-base font-extrabold text-slate-900">
                          {cls.label} ({cls.room})
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600">{cls.nextPeriod}</div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-100">
                          <div className="text-[9px] font-semibold text-slate-500 uppercase">
                            Attendance Today
                          </div>
                          <div className="mt-0.5 text-sm font-extrabold text-[#163B88]">
                            {cls.attendanceToday
                              ? `${cls.attendanceToday.present}P / ${cls.attendanceToday.absent}A`
                              : 'Subject Set'}
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-100">
                          <div className="text-[9px] font-semibold text-slate-500 uppercase">
                            Leave Balance
                          </div>
                          <div className="mt-0.5 text-sm font-extrabold text-emerald-600">
                            {demoTeacherDetails.leaveQuota.available} Days Left
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => setHomeSubView('attendance')}
                          className="rounded-xl bg-blue-50 px-2 py-2.5 text-[10px] font-bold text-[#163B88] ring-1 ring-blue-100 hover:bg-blue-100 cursor-pointer"
                        >
                          Attendance
                        </button>
                        <button
                          type="button"
                          onClick={() => setHomeSubView('marks')}
                          className="rounded-xl bg-blue-50 px-2 py-2.5 text-[10px] font-bold text-[#163B88] ring-1 ring-blue-100 hover:bg-blue-100 cursor-pointer"
                        >
                          Marks
                        </button>
                        <button
                          type="button"
                          onClick={() => setBottomTab('timetable')}
                          className="rounded-xl bg-white px-2 py-2.5 text-[10px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-100 hover:bg-slate-50 cursor-pointer"
                        >
                          Timetable
                        </button>
                        <button
                          type="button"
                          onClick={() => setBottomTab('calendar')}
                          className="rounded-xl bg-white px-2 py-2.5 text-[10px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-100 hover:bg-slate-50 cursor-pointer"
                        >
                          Events
                        </button>
                        <div className="rounded-xl bg-white px-2 py-2.5 text-[10px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-100">
                          Students
                        </div>
                        <div className="rounded-xl bg-white px-2 py-2.5 text-[10px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-100">
                          Class Fees
                        </div>
                      </div>

                      <div className="rounded-xl bg-blue-50/90 p-2.5 text-[10px] text-slate-700">
                        <span className="font-bold text-[#163B88]">Upcoming: </span>
                        {demoSchoolEvents[0].title} • {demoSchoolEvents[0].date}
                      </div>
                    </div>
                  )}

                  {bottomTab === 'home' && homeSubView === 'attendance' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setHomeSubView('dashboard')}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#163B88] cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" /> Back to Home
                      </button>
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                        <span>{cls.label} • Today</span>
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[#163B88]">
                          Morning / Afternoon
                        </span>
                      </div>
                      {cls.sampleStudents.map((stu) => (
                        <div
                          key={stu.roll}
                          className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs shadow-sm ring-1 ring-slate-100"
                        >
                          <span className="font-semibold text-slate-800">
                            {stu.roll}. {stu.name}
                          </span>
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold ${
                              stu.status === 'Present'
                                ? 'bg-emerald-500 text-white'
                                : 'bg-red-500 text-white'
                            }`}
                          >
                            {stu.status === 'Present' ? 'P' : 'A'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {bottomTab === 'home' && homeSubView === 'marks' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setHomeSubView('dashboard')}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#163B88] cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" /> Back to Home
                      </button>
                      <div className="rounded-xl bg-emerald-50 p-2.5 text-[11px] font-semibold text-emerald-800">
                        Mathematics — Assigned (Editable)
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-slate-100 p-2.5 text-[11px] font-semibold text-slate-500">
                        <span>English Literature (Read-Only)</span>
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="rounded-xl bg-white p-3 text-xs shadow-sm ring-1 ring-slate-100">
                        <div className="font-bold text-slate-800">
                          {cls.label} • Unit Test 1 Draft
                        </div>
                        <div className="mt-1 text-[10px] text-slate-500">
                          Enter marks up to max score, flag AB if absent, then Publish Exam.
                        </div>
                      </div>
                    </div>
                  )}

                  {/* FULL MODE: 2. TIMETABLE */}
                  {bottomTab === 'timetable' && (
                    <div className="space-y-2.5">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        Weekly Teaching Routine (Mon–Sat)
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {weekDays.map((day) => (
                          <button
                            key={day}
                            type="button"
                            onClick={() => setSelectedDay(day)}
                            className={`rounded-lg py-1.5 text-[10px] font-bold transition-all cursor-pointer ${
                              selectedDay === day
                                ? 'bg-[#163B88] text-white shadow-sm'
                                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {day}
                          </button>
                        ))}
                      </div>
                      <div className="space-y-2">
                        {demoTeacherWeeklyTimetable[selectedDay].map((slot) => {
                          const isSelectedClass = slot.className === cls.label;
                          return (
                            <div
                              key={`${selectedDay}-${slot.period}`}
                              className={`rounded-xl p-2.5 shadow-sm ring-1 ${
                                isSelectedClass
                                  ? 'bg-blue-50 ring-[#163B88]/40'
                                  : 'bg-white ring-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                                <span>
                                  {slot.className}
                                  {isSelectedClass && (
                                    <span className="ml-1.5 rounded bg-[#163B88] px-1 py-0.5 text-[8px] text-white">
                                      Selected
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] text-[#163B88]">
                                  {slot.period} • {slot.time}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[10px] text-slate-600">
                                {slot.subject} • {slot.room}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* FULL MODE: 3. CALENDAR */}
                  {bottomTab === 'calendar' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-slate-900">
                          January 2027
                        </span>
                        <span className="text-[9px] font-semibold text-slate-500">
                          Tap a marked day
                        </span>
                      </div>
                      <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-100">
                        <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-bold text-slate-400">
                          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                            <span key={i}>{d}</span>
                          ))}
                        </div>
                        <div className="mt-1.5 grid grid-cols-7 gap-1 text-center">
                          {[12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 1].map(
                            (dayNum, idx) => {
                              const entry = demoCalendarEntries.find(
                                (e) => e.day === dayNum && idx < 20
                              );
                              const active = entry?.id === selectedCalId;
                              return (
                                <button
                                  key={`${dayNum}-${idx}`}
                                  type="button"
                                  disabled={!entry}
                                  onClick={() => entry && setSelectedCalId(entry.id)}
                                  className={`relative flex h-7 flex-col items-center justify-center rounded-lg text-[10px] font-semibold ${
                                    active
                                      ? 'bg-[#163B88] text-white'
                                      : entry
                                      ? 'bg-slate-50 text-slate-900 hover:bg-blue-50 cursor-pointer'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  <span>{dayNum}</span>
                                  {entry && (
                                    <span
                                      className={`mt-0.5 h-1 w-1 rounded-full ${
                                        active ? 'bg-cyan-300' : calDotColors[entry.type]
                                      }`}
                                    />
                                  )}
                                </button>
                              );
                            }
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-900">
                            {selectedCal.title}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                              calBadgeTones[selectedCal.type]
                            }`}
                          >
                            {selectedCal.type}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {selectedCal.dateLabel} • {selectedCal.description}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        {demoSchoolEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between rounded-xl bg-blue-50/70 px-2.5 py-2 text-[10px]"
                          >
                            <span className="font-bold text-slate-800">{ev.title}</span>
                            <span className="shrink-0 text-[#163B88] font-semibold">{ev.date}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* FULL MODE: 4. MY PROFILE */}
                  {bottomTab === 'profile' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#163B88] to-[#06B6D4] text-sm font-extrabold text-white">
                          MK
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-slate-900">
                            {demoTeacherProfile.name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {demoTeacherProfile.employeeCode} • AY {demoTeacherProfile.academicYear}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5 rounded-xl bg-white p-3 text-[10px] shadow-sm ring-1 ring-slate-100">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Mail className="h-3 w-3 text-[#163B88]" aria-hidden="true" />
                          <span className="truncate">{demoTeacherDetails.email}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Phone className="h-3 w-3 text-[#163B88]" aria-hidden="true" />
                          <span>{demoTeacherDetails.phone}</span>
                        </div>
                        <div className="flex justify-between border-t border-slate-100 pt-1.5">
                          <span className="text-slate-500">Department</span>
                          <span className="font-semibold text-slate-800">Mathematics</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Leave Available</span>
                          <span className="font-bold text-emerald-700">
                            {demoTeacherDetails.leaveQuota.available} /{' '}
                            {demoTeacherDetails.leaveQuota.total} days
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-100">
                        <div className="mb-1.5 text-[9px] font-bold text-slate-500 uppercase">
                          Assigned Classes (Tap to Switch)
                        </div>
                        <div className="space-y-1">
                          {demoTeacherClasses.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedClassId(item.id);
                                setBottomTab('home');
                                setHomeSubView('dashboard');
                              }}
                              className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[10px] font-semibold cursor-pointer ${
                                item.id === selectedClassId
                                  ? 'bg-blue-50 text-[#163B88]'
                                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span>
                                {item.label} • {item.role}
                              </span>
                              <span className="text-[9px] text-slate-500">{item.room}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* FULL MODE: Functional Bottom Navigation Bar */}
          {isFull && (
            <nav
              aria-label="Teacher Mobile App bottom navigation"
              className="grid grid-cols-4 border-t border-slate-200 bg-white px-1 py-1.5"
            >
              {(
                [
                  { id: 'home', label: 'Home', Icon: Home },
                  { id: 'timetable', label: 'Timetable', Icon: Clock },
                  { id: 'calendar', label: 'Calendar', Icon: Calendar },
                  { id: 'profile', label: 'My Profile', Icon: UserCircle },
                ] as const
              ).map((navItem) => {
                const active = bottomTab === navItem.id;
                return (
                  <button
                    key={navItem.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      setBottomTab(navItem.id);
                      if (navItem.id === 'home') setHomeSubView('dashboard');
                    }}
                    className={`relative flex flex-col items-center gap-0.5 rounded-lg py-1 text-[9px] font-bold transition-colors cursor-pointer ${
                      active ? 'text-[#163B88]' : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    {active && (
                      <span
                        className="absolute -top-1.5 h-0.5 w-7 rounded-full bg-[#163B88]"
                        aria-hidden="true"
                      />
                    )}
                    <navItem.Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{navItem.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          <div className="mx-auto my-2 h-1 w-24 rounded-full bg-slate-300" aria-hidden="true" />
        </div>
      </div>

      {/* Right description */}
      <div className="order-1 lg:order-2 lg:col-span-6">
        <Badge tone="blue" className="mb-4">
          Teacher Mobile Experience
        </Badge>
        <h3 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Switch classes, mark today’s attendance, and enter marks right from class.
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
          Inside the unified One-organization mobile app, teachers get a dedicated mobile
          workspace highlighting Class Teacher sets with a{' '}
          <strong className="text-blue-700 dark:text-cyan-300">CT</strong> badge. Quick actions
          cover Attendance, Exam Marks, Student List, Notifications, Events, Holidays, Leave,
          Academic Calendar, and Class Fees.
        </p>

        <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-200">
          {[
            'Class chips sync Attendance Overview, daily marking sheet, and Class Fees.',
            'Morning & Afternoon exception-based P/A toggles locked to today’s date.',
            'Exam Marks entry locks unassigned subjects clearly as read-only.',
            'Apply for leave, track balances, and receive approval push notifications.',
            'Full weekly timetable (Mon–Sat) with live period view across teaching sets.',
          ].map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-500" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
