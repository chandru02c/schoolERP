import { motion } from 'framer-motion';
import { Award, Bell, CheckSquare, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { PreviewLabel } from '@/components/common/PreviewLabel';

type FocusView = 'all' | 'admin' | 'teacher' | 'mobile';

export function HeroEcosystemPreview() {
  const [focus, setFocus] = useState<FocusView>('all');

  return (
    <div className="relative">
      {/* Glow backdrop */}
      <div className="pointer-events-none absolute -inset-4 rounded-[2.5rem] bg-gradient-to-tr from-blue-600/20 via-cyan-400/15 to-indigo-600/20 blur-2xl" />

      <div className="relative space-y-3">
        {/* Toggle row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white/90 p-1 shadow-sm dark:border-slate-700 dark:bg-[#0d1b3e]/90">
            {(
              [
                { id: 'all', label: 'Ecosystem' },
                { id: 'admin', label: 'Admin Web' },
                { id: 'teacher', label: 'Teacher Web' },
                { id: 'mobile', label: 'Mobile Apps' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFocus(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  focus === opt.id
                    ? 'bg-gradient-to-r from-[#163B88] to-[#2563EB] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <PreviewLabel />
        </div>

        {/* Main Admin Portal Conceptual Card */}
        <motion.div
          animate={{
            opacity: focus === 'all' || focus === 'admin' ? 1 : 0.45,
            scale: focus === 'admin' ? 1.02 : 1,
          }}
          transition={{ duration: 0.25 }}
          className="card-elevated overflow-hidden rounded-2xl"
        >
          <div className="flex items-center justify-between bg-[#0d1b3e] px-4 py-2.5 text-white">
            <div className="flex items-center gap-2 text-xs font-bold">
              <ShieldCheck className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Admin Web Portal
            </div>
            <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
              AY 2026–27
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4">
            {[
              { label: 'Students', val: '642', tone: 'text-blue-700 dark:text-blue-300' },
              { label: 'Teachers', val: '48', tone: 'text-teal-700 dark:text-teal-300' },
              { label: 'Attendance', val: '94.8%', tone: 'text-emerald-700 dark:text-emerald-300' },
              { label: 'Admissions', val: '118', tone: 'text-cyan-700 dark:text-cyan-300' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-100 bg-slate-50/90 p-2.5 dark:border-slate-800 dark:bg-slate-900/70"
              >
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className={`mt-0.5 text-lg font-extrabold ${kpi.tone}`}>{kpi.val}</div>
              </div>
            ))}
          </div>
          {/* Mini attendance bar graphic */}
          <div className="flex items-end justify-between gap-2 px-4 pb-4">
            {[78, 92, 88, 96, 94, 84].map((h, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className="h-12 w-full overflow-hidden rounded-t-md bg-slate-100 dark:bg-slate-800">
                  <div
                    className="w-full rounded-t-md bg-gradient-to-t from-blue-700 to-cyan-400 transition-all"
                    style={{ height: `${h}%`, marginTop: `${100 - h}%` }}
                  />
                </div>
                <span className="text-[9px] font-medium text-slate-400">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]}
                </span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Bottom split: Teacher Web + Mobile Apps */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Teacher Portal */}
          <motion.div
            animate={{
              opacity: focus === 'all' || focus === 'teacher' ? 1 : 0.45,
              scale: focus === 'teacher' ? 1.02 : 1,
            }}
            transition={{ duration: 0.25 }}
            className="card-elevated rounded-2xl p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300">
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                </span>
                Teacher Web Portal
              </div>
              <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400">
                CT + Subject
              </span>
            </div>
            <div className="mt-3 flex gap-1.5">
              <span className="rounded-lg bg-teal-600 px-2 py-1 text-[10px] font-bold text-white">
                5A • CT
              </span>
              <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                6B • Math
              </span>
              <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                7A • Math
              </span>
            </div>
            <div className="mt-3 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Morning/Afternoon Attendance
              </div>
              <div className="flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                Assigned Subject Marks Entry
              </div>
            </div>
          </motion.div>

          {/* Unified Mobile App */}
          <motion.div
            animate={{
              opacity: focus === 'all' || focus === 'mobile' ? 1 : 0.45,
              scale: focus === 'mobile' ? 1.02 : 1,
            }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden rounded-2xl border border-blue-200/70 bg-gradient-to-br from-[#163B88] to-[#0d1b3e] p-4 text-white shadow-lg"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Users className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                Teacher &amp; Parent App
              </div>
              <Bell className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
              {['Child 3A', 'Child 6B', 'Child 9A'].map((c, i) => (
                <div
                  key={c}
                  className={`rounded-lg py-1.5 text-[10px] font-bold ${
                    i === 0 ? 'bg-cyan-400 text-slate-950' : 'bg-white/15 text-blue-100'
                  }`}
                >
                  {c}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-snug text-blue-100">
              One parent login switches seamlessly between linked siblings for attendance,
              timetable, results, report cards &amp; fees.
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
