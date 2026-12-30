import { AnimatePresence, motion } from 'framer-motion';
import { CheckSquare, Clock, Lock, PenLine, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { PreviewLabel } from '@/components/common/PreviewLabel';
import { demoTeacherClasses, demoTeacherProfile } from '@/data/showcases';

export function TeacherClassSwitcher() {
  const [selectedId, setSelectedId] = useState(demoTeacherClasses[0].id);
  const current = demoTeacherClasses.find((c) => c.id === selectedId) ?? demoTeacherClasses[0];

  return (
    <div className="card-elevated overflow-hidden rounded-3xl">
      {/* Top Teal-Slate Teacher Desk header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#0F172A] via-[#134E4A] to-[#0D9488] px-5 py-4 text-white sm:px-7">
        <div>
          <div className="text-[11px] font-bold tracking-wider text-teal-200 uppercase">
            Teacher Desk • {demoTeacherProfile.academicYear}
          </div>
          <div className="mt-0.5 text-base font-bold sm:text-lg">
            {demoTeacherProfile.name}{' '}
            <span className="font-normal text-teal-100">({demoTeacherProfile.employeeCode})</span>
          </div>
        </div>
        <PreviewLabel text="Interactive Class Switcher Demo" dark />
      </div>

      {/* Selector bar */}
      <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-4 sm:px-7 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Select an assigned class to preview role-aware access:
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Teacher assigned classes">
            {demoTeacherClasses.map((cls) => {
              const active = cls.id === selectedId;
              return (
                <button
                  key={cls.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedId(cls.id)}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'border-teal-600 bg-teal-600 text-white shadow-md shadow-teal-900/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span>{cls.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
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
      </div>

      {/* Preview content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          role="tabpanel"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="p-5 sm:p-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  {current.label} — {current.subject}
                </h3>
                <Badge tone={current.role === 'Class Teacher' ? 'blue' : 'teal'}>
                  {current.role}
                </Badge>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                {current.room} • {current.studentCount} enrolled students • Next: {current.nextPeriod}
              </p>
            </div>
          </div>

          {/* Role permission indicators */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Users className="h-4 w-4 text-teal-600" aria-hidden="true" />
                Class Roster
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-white">
                {current.studentCount} Students
              </div>
              <div className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400">
                View Permitted
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {current.canMarkAttendance ? (
                  <CheckSquare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Lock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                )}
                Web Attendance Marking
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-white">
                {current.attendanceToday
                  ? `${current.attendanceToday.present}P / ${current.attendanceToday.absent}A`
                  : 'Restricted'}
              </div>
              <div
                className={`mt-0.5 text-xs ${
                  current.canMarkAttendance
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {current.canMarkAttendance
                  ? 'Enabled (Class Teacher Set)'
                  : 'Class Teacher Only on Web'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <PenLine className="h-4 w-4 text-blue-600" aria-hidden="true" />
                Subject Marks Entry
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-slate-900 dark:text-white">
                Mathematics
              </div>
              <div className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400">
                Editable • Others Read-Only
              </div>
            </div>
          </div>

          {/* Sample student rows */}
          <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:bg-slate-900/80 dark:text-slate-400">
              <span>Sample Roster Preview ({current.label})</span>
              <span className="inline-flex items-center gap-1 normal-case font-medium">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {current.recentActivity}
              </span>
            </div>
            <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 sm:gap-px sm:bg-slate-100 dark:divide-slate-800 dark:sm:bg-slate-800">
              {current.sampleStudents.map((stu) => (
                <div
                  key={stu.roll}
                  className="flex items-center justify-between bg-white px-4 py-3 text-sm dark:bg-[#102046]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {stu.roll}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {stu.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Avg {stu.avg}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        stu.status === 'Present'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                      }`}
                    >
                      {stu.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-xl bg-teal-50/70 p-3 text-xs text-teal-900 dark:bg-teal-500/10 dark:text-teal-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              In the actual Teacher Web Portal, class switching occurs per module (My Classes,
              Students, Attendance, Exams, Report Cards). On Web, attendance marking is strictly
              restricted to Class Teacher sets.
            </span>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
