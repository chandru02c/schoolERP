import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Home,
  Mail,
  Phone,
  UserCheck,
  UserCircle,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { PreviewLabel } from '@/components/common/PreviewLabel';
import {
  demoCalendarEntries,
  demoParentAccount,
  demoParentChildren,
  demoParentProfileDetails,
  demoParentWeeklyTimetable,
} from '@/data/showcases';

type MobileTab = 'dashboard' | 'timetable' | 'results' | 'fees';
type ParentBottomTab = 'home' | 'timetable' | 'calendar' | 'profile';
type ParentHomeSubView = 'dashboard' | 'results' | 'fees';

const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const feeBadgeTone = {
  Paid: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Partial: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  Pending: 'bg-red-500/15 text-red-700 dark:text-red-300',
};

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

interface ParentChildSwitcherProps {
  variant?: 'compact' | 'full';
}

export function ParentChildSwitcher({ variant = 'compact' }: ParentChildSwitcherProps) {
  const [selectedChildId, setSelectedChildId] = useState(demoParentChildren[0].id);
  const [screen, setScreen] = useState<MobileTab>('dashboard');
  const [bottomTab, setBottomTab] = useState<ParentBottomTab>('home');
  const [homeSubView, setHomeSubView] = useState<ParentHomeSubView>('dashboard');
  const [selectedDay, setSelectedDay] = useState<(typeof weekDays)[number]>('Mon');
  const [selectedCalId, setSelectedCalId] = useState(demoCalendarEntries[1].id);

  const child = demoParentChildren.find((c) => c.id === selectedChildId) ?? demoParentChildren[0];
  const selectedCal =
    demoCalendarEntries.find((e) => e.id === selectedCalId) ?? demoCalendarEntries[0];
  const childDaySlots =
    demoParentWeeklyTimetable[child.id]?.[selectedDay] ?? child.timetableToday;
  const isFull = variant === 'full';

  return (
    <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
      {/* Left controls & story */}
      <div className="lg:col-span-6">
        <Badge tone="cyan" className="mb-4">
          One Parent Login • Multiple Linked Children
        </Badge>
        <h3 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          No separate accounts for siblings. Switch children in one tap.
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
          When administrators provision a Parent mobile login, they map every enrolled sibling
          under that single account. Tap a child below to watch the conceptual phone preview
          update attendance, timetable, published results, and fee status immediately.
        </p>

        {/* Child selector cards */}
        <div className="mt-6 space-y-2.5" role="radiogroup" aria-label="Select linked child">
          {demoParentChildren.map((item) => {
            const active = item.id === selectedChildId;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedChildId(item.id)}
                className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 shadow-md shadow-blue-900/10 dark:border-cyan-400 dark:bg-blue-500/15'
                    : 'border-slate-200 bg-white hover:border-blue-300 dark:border-slate-800 dark:bg-[#102046] dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-extrabold text-white shadow-sm ${item.avatarColor}`}
                  >
                    {item.initials}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.className} • Roll #{item.rollNo} • Attendance {item.attendancePercent}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    feeBadgeTone[item.feeStatus]
                  }`}
                >
                  Fees: {item.feeStatus}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            Remembers last active child
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Bell className="h-4 w-4 text-blue-500" aria-hidden="true" />
            Auto-switches on child-tagged push notification tap
          </span>
        </div>
      </div>

      {/* Right mobile mockup */}
      <div className="flex flex-col items-center lg:col-span-6">
        <div className="mb-3">
          <PreviewLabel text="Conceptual Parent App • Fictional Demo Data" />
        </div>
        <div className="relative flex w-full max-w-[330px] flex-col overflow-hidden rounded-[2.6rem] border-[8px] border-slate-900 bg-[#F5F7FB] shadow-2xl shadow-blue-950/30 dark:border-slate-700">
          {/* Notch */}
          <div className="mx-auto mt-2 h-5 w-28 rounded-full bg-slate-900" aria-hidden="true" />

          {/* Blue mobile header */}
          <div className="mx-2 mt-2 rounded-2xl bg-gradient-to-br from-[#163B88] to-[#2457B5] p-4 text-white">
            <div className="flex items-center justify-between text-[10px] text-blue-100">
              <span>{demoParentAccount.loginId}</span>
              <span>AY {demoParentAccount.academicYear}</span>
            </div>
            {/* Mini child switcher inside phone */}
            <div className="mt-3 flex gap-1.5">
              {demoParentChildren.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedChildId(item.id)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-[10px] font-bold transition-all cursor-pointer ${
                    item.id === selectedChildId
                      ? 'bg-white text-[#163B88] shadow'
                      : 'bg-white/15 text-blue-100 hover:bg-white/25'
                  }`}
                >
                  {item.className}
                </button>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-extrabold text-white ring-2 ring-white/40 ${child.avatarColor}`}
              >
                {child.initials}
              </div>
              <div>
                <div className="text-sm font-bold">{child.name}</div>
                <div className="text-[11px] text-blue-100">
                  {child.className} • Roll #{child.rollNo}
                </div>
              </div>
            </div>
          </div>

          {/* Compact mode keeps the original top tab strip untouched */}
          {!isFull && (
            <div className="mx-2 mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
              {(
                [
                  { id: 'dashboard', label: 'Home', Icon: UserCheck },
                  { id: 'timetable', label: 'Schedule', Icon: Clock },
                  { id: 'results', label: 'Results', Icon: Award },
                  { id: 'fees', label: 'Fees', Icon: Wallet },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScreen(tab.id)}
                  className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-bold transition-all cursor-pointer ${
                    screen === tab.id
                      ? 'bg-white text-[#163B88] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <tab.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Screen body */}
          <div className={`${isFull ? 'h-[315px] overflow-y-auto mockup-scroll' : 'min-h-[250px]'} p-3 text-slate-900`}>
            <AnimatePresence mode="wait">
              {!isFull ? (
                <motion.div
                  key={`${child.id}-${screen}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  {screen === 'dashboard' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                          <div className="text-[10px] font-semibold text-slate-500">Attendance</div>
                          <div className="mt-0.5 text-lg font-extrabold text-[#163B88]">
                            {child.attendancePercent}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {child.presentDays}/{child.totalDays} days
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                          <div className="text-[10px] font-semibold text-slate-500">Latest Exam</div>
                          <div className="mt-0.5 text-lg font-extrabold text-emerald-600">
                            {child.latestExam.percentage}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Grade {child.latestExam.grade}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          Today’s Sessions
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-xs">
                          <span>Morning</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              child.todayMorning === 'Present'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {child.todayMorning}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs">
                          <span>Afternoon</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              child.todayAfternoon === 'Present'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {child.todayAfternoon}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 rounded-xl bg-blue-50 p-3 text-xs">
                        <Calendar className="h-4 w-4 shrink-0 text-[#163B88]" aria-hidden="true" />
                        <div>
                          <div className="font-bold text-slate-900">{child.upcomingEvent.title}</div>
                          <div className="text-[10px] text-slate-600">
                            {child.upcomingEvent.date} • {child.upcomingEvent.type}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {screen === 'timetable' && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        Today’s Routine • {child.className}
                      </div>
                      {child.timetableToday.map((slot) => (
                        <div
                          key={slot.period}
                          className="flex items-center justify-between rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">{slot.subject}</div>
                            <div className="text-[10px] text-slate-500">{slot.teacher}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] font-bold text-[#163B88]">
                              {slot.period}
                            </div>
                            <div className="text-[10px] text-slate-500">{slot.time}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {screen === 'results' && (
                    <div className="space-y-2">
                      <div className="rounded-xl bg-emerald-50 p-2.5 text-center">
                        <div className="text-[10px] font-semibold text-emerald-700">
                          {child.latestExam.title}
                        </div>
                        <div className="text-lg font-extrabold text-emerald-800">
                          {child.latestExam.percentage} • Grade {child.latestExam.grade}
                        </div>
                      </div>
                      {child.latestExam.subjects.map((sub) => (
                        <div
                          key={sub.name}
                          className="flex items-center justify-between rounded-xl bg-white px-3 py-2.5 text-xs shadow-sm ring-1 ring-slate-100"
                        >
                          <span className="font-semibold text-slate-800">{sub.name}</span>
                          <span className="font-bold text-[#163B88]">
                            {sub.score} ({sub.grade})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {screen === 'fees' && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Fee Status
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              child.feeStatus === 'Paid'
                                ? 'bg-emerald-100 text-emerald-700'
                                : child.feeStatus === 'Partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {child.feeStatus}
                          </span>
                        </div>
                        <div className="mt-3 space-y-1.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Total Fee</span>
                            <span className="font-bold">{child.feeSummary.total}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Recorded Paid</span>
                            <span className="font-bold text-emerald-700">
                              {child.feeSummary.paid}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-slate-100 pt-1.5">
                            <span className="font-semibold">Balance Due</span>
                            <span className="font-extrabold text-slate-900">
                              {child.feeSummary.balance}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-100 p-2.5 text-[10px] leading-relaxed text-slate-600">
                        Displays school-recorded manual payments, uploaded receipt slips, and
                        shareable receipt previews. Online checkout is not integrated.
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key={`${child.id}-${bottomTab}-${homeSubView}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  {/* FULL MODE: 1. HOME */}
                  {bottomTab === 'home' && homeSubView === 'dashboard' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                          <div className="text-[10px] font-semibold text-slate-500">Attendance</div>
                          <div className="mt-0.5 text-lg font-extrabold text-[#163B88]">
                            {child.attendancePercent}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {child.presentDays}/{child.totalDays} days
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                          <div className="text-[10px] font-semibold text-slate-500">Latest Exam</div>
                          <div className="mt-0.5 text-lg font-extrabold text-emerald-600">
                            {child.latestExam.percentage}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Grade {child.latestExam.grade}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          Today’s Sessions
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-xs">
                          <span>Morning</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              child.todayMorning === 'Present'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {child.todayMorning}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs">
                          <span>Afternoon</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              child.todayAfternoon === 'Present'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {child.todayAfternoon}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setHomeSubView('results')}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 px-2 py-2.5 text-[10px] font-bold text-[#163B88] ring-1 ring-blue-100 hover:bg-blue-100 cursor-pointer"
                        >
                          <Award className="h-3.5 w-3.5" aria-hidden="true" />
                          Results
                        </button>
                        <button
                          type="button"
                          onClick={() => setHomeSubView('fees')}
                          className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 px-2 py-2.5 text-[10px] font-bold text-[#163B88] ring-1 ring-blue-100 hover:bg-blue-100 cursor-pointer"
                        >
                          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                          Fees: {child.feeStatus}
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5 rounded-xl bg-blue-50 p-2.5 text-xs">
                        <Calendar className="h-4 w-4 shrink-0 text-[#163B88]" aria-hidden="true" />
                        <div>
                          <div className="font-bold text-slate-900">{child.upcomingEvent.title}</div>
                          <div className="text-[10px] text-slate-600">
                            {child.upcomingEvent.date} • {child.upcomingEvent.type}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {bottomTab === 'home' && homeSubView === 'results' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setHomeSubView('dashboard')}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#163B88] cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" /> Back to Home
                      </button>
                      <div className="rounded-xl bg-emerald-50 p-2.5 text-center">
                        <div className="text-[10px] font-semibold text-emerald-700">
                          {child.latestExam.title}
                        </div>
                        <div className="text-lg font-extrabold text-emerald-800">
                          {child.latestExam.percentage} • Grade {child.latestExam.grade}
                        </div>
                      </div>
                      {child.latestExam.subjects.map((sub) => (
                        <div
                          key={sub.name}
                          className="flex items-center justify-between rounded-xl bg-white px-3 py-2.5 text-xs shadow-sm ring-1 ring-slate-100"
                        >
                          <span className="font-semibold text-slate-800">{sub.name}</span>
                          <span className="font-bold text-[#163B88]">
                            {sub.score} ({sub.grade})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {bottomTab === 'home' && homeSubView === 'fees' && (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setHomeSubView('dashboard')}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#163B88] cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" /> Back to Home
                      </button>
                      <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Fee Status • {child.className}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              child.feeStatus === 'Paid'
                                ? 'bg-emerald-100 text-emerald-700'
                                : child.feeStatus === 'Partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {child.feeStatus}
                          </span>
                        </div>
                        <div className="mt-3 space-y-1.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Total Fee</span>
                            <span className="font-bold">{child.feeSummary.total}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Recorded Paid</span>
                            <span className="font-bold text-emerald-700">
                              {child.feeSummary.paid}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-slate-100 pt-1.5">
                            <span className="font-semibold">Balance Due</span>
                            <span className="font-extrabold text-slate-900">
                              {child.feeSummary.balance}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-100 p-2.5 text-[10px] leading-relaxed text-slate-600">
                        Displays school-recorded manual payments and receipt previews. Online
                        checkout is not integrated.
                      </div>
                    </div>
                  )}

                  {/* FULL MODE: 2. TIMETABLE (updates dynamically per selected child) */}
                  {bottomTab === 'timetable' && (
                    <div className="space-y-2.5">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        {child.name}’s Routine • {child.className}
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
                        {childDaySlots.map((slot) => (
                          <div
                            key={`${child.id}-${selectedDay}-${slot.period}`}
                            className="flex items-center justify-between rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100"
                          >
                            <div>
                              <div className="text-xs font-bold text-slate-900">{slot.subject}</div>
                              <div className="text-[10px] text-slate-500">{slot.teacher}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-bold text-[#163B88]">
                                {slot.period}
                              </div>
                              <div className="text-[10px] text-slate-500">{slot.time}</div>
                            </div>
                          </div>
                        ))}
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
                          School Calendar &amp; Events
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

                      <div className="flex items-center justify-between rounded-xl bg-blue-50 p-2.5 text-[10px]">
                        <div>
                          <div className="font-bold text-slate-900">{child.upcomingEvent.title}</div>
                          <div className="text-slate-600">
                            Highlight for {child.name} ({child.className})
                          </div>
                        </div>
                        <span className="shrink-0 font-bold text-[#163B88]">
                          {child.upcomingEvent.date}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* FULL MODE: 4. MY PROFILE (Parent info + Linked Children switcher) */}
                  {bottomTab === 'profile' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#163B88] to-[#06B6D4] text-xs font-extrabold text-white">
                          AN
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-slate-900">
                            {demoParentAccount.parentName}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {demoParentProfileDetails.relationship}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5 rounded-xl bg-white p-3 text-[10px] shadow-sm ring-1 ring-slate-100">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Mail className="h-3 w-3 text-[#163B88]" aria-hidden="true" />
                          <span className="truncate">{demoParentProfileDetails.email}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Phone className="h-3 w-3 text-[#163B88]" aria-hidden="true" />
                          <span>{demoParentProfileDetails.phone}</span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {demoParentProfileDetails.address}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-100">
                        <div className="mb-1.5 text-[9px] font-bold text-slate-500 uppercase">
                          Linked Children (Tap to Switch)
                        </div>
                        <div className="space-y-1.5">
                          {demoParentChildren.map((ward) => {
                            const active = ward.id === selectedChildId;
                            return (
                              <button
                                key={ward.id}
                                type="button"
                                onClick={() => {
                                  setSelectedChildId(ward.id);
                                  setBottomTab('home');
                                  setHomeSubView('dashboard');
                                }}
                                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[10px] transition-all cursor-pointer ${
                                  active
                                    ? 'bg-blue-50 ring-1 ring-[#163B88]/40'
                                    : 'bg-slate-50 hover:bg-slate-100'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br text-[9px] font-bold text-white ${ward.avatarColor}`}
                                  >
                                    {ward.initials}
                                  </span>
                                  <div>
                                    <div className="font-bold text-slate-900">{ward.name}</div>
                                    <div className="text-[9px] text-slate-500">
                                      {ward.className} • Roll #{ward.rollNo}
                                    </div>
                                  </div>
                                </div>
                                <span className="font-bold text-[#163B88]">
                                  {active ? 'Active' : 'View'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* FULL MODE: Functional Bottom Navigation Bar (matches Teacher Mobile App) */}
          {isFull && (
            <nav
              aria-label="Parent Mobile App bottom navigation"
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

          {/* Bottom home bar */}
          <div className="mx-auto my-2 h-1 w-24 rounded-full bg-slate-300" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
