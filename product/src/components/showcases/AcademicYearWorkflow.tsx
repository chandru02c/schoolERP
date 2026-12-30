import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/common/Badge';
import { PreviewLabel } from '@/components/common/PreviewLabel';
import { academicYearWorkflowSteps } from '@/data/showcases';
import { getIcon } from '@/utils/iconMap';

const ecosystemNodes = [
  'Academic Year',
  'Classes & Sections',
  'Students',
  'Class Teachers',
  'Subject Teachers',
  'Subjects',
  'Timetable',
  'Attendance',
  'Exams & Marks',
  'Report Cards',
];

export function AcademicYearWorkflow() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = academicYearWorkflowSteps[activeIndex];
  const ActiveIcon = getIcon(current.iconName);

  return (
    <div className="space-y-8">
      {/* Ecosystem Constellation Ribbon */}
      <div className="overflow-hidden rounded-3xl border border-blue-200/60 bg-gradient-to-br from-[#08122b] via-[#0d1b3e] to-[#123275] p-6 text-white shadow-2xl shadow-blue-950/25 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-wider text-cyan-300 uppercase">
              Connected Architecture
            </p>
            <h3 className="mt-1 text-xl font-bold sm:text-2xl">
              How one Academic Year ties every school module together
            </h3>
          </div>
          <PreviewLabel text="Interactive Ecosystem Diagram" dark />
        </div>

        {/* Connected nodes */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {ecosystemNodes.map((node, idx) => {
            const isHighlighted =
              idx === 0 ||
              idx === activeIndex + 1 ||
              (activeIndex === 0 && idx <= 2) ||
              (activeIndex === 7 && idx >= 7);
            return (
              <div key={node} className="flex items-center gap-2">
                <span
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                    idx === 0
                      ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200 shadow-sm shadow-cyan-400/20'
                      : isHighlighted
                      ? 'border-blue-300/60 bg-blue-500/25 text-white'
                      : 'border-white/15 bg-white/5 text-slate-300'
                  }`}
                >
                  {node}
                </span>
                {idx < ecosystemNodes.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-cyan-400/60" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>

        {/* Step selector pills */}
        <div
          role="tablist"
          aria-label="Academic Year workflow steps"
          className="mockup-scroll mt-8 flex gap-2 overflow-x-auto pb-2"
        >
          {academicYearWorkflowSteps.map((step, index) => {
            const StepIcon = getIcon(step.iconName);
            const active = index === activeIndex;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveIndex(index)}
                className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'border-cyan-400 bg-white text-slate-900 shadow-lg'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:border-cyan-300/50 hover:bg-white/10'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-lg text-[11px] font-bold ${
                    active ? 'bg-blue-700 text-white' : 'bg-white/10 text-cyan-300'
                  }`}
                >
                  {step.step}
                </span>
                <StepIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{step.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Active Step Detail Card */}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22 }}
            className="mt-5 grid grid-cols-1 gap-6 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md lg:grid-cols-12 lg:p-6"
          >
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-md">
                  <ActiveIcon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs font-semibold tracking-wider text-cyan-300 uppercase">
                    Step {current.step} of {academicYearWorkflowSteps.length} • {current.actor}
                  </div>
                  <h4 className="text-lg font-bold text-white sm:text-xl">{current.title}</h4>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-200 sm:text-base">
                {current.description}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {current.connects.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 rounded-full bg-cyan-400/15 px-3 py-1 text-xs font-medium text-cyan-200"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/15 bg-[#060e21]/70 p-4 lg:col-span-5">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-cyan-300 uppercase">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Illustrative Example
                </div>
                <p className="mt-2.5 font-mono text-xs leading-relaxed text-slate-100 sm:text-sm">
                  {current.exampleDetail}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) =>
                      prev === 0 ? academicYearWorkflowSteps.length - 1 : prev - 1
                    )
                  }
                  className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
                >
                  ← Previous
                </button>
                <span className="text-xs text-slate-400">
                  {activeIndex + 1} / {academicYearWorkflowSteps.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) =>
                      prev === academicYearWorkflowSteps.length - 1 ? 0 : prev + 1
                    )
                  }
                  className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                >
                  Next Step →
                </button>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Class Teacher vs Subject Teacher Clarity Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="card-elevated rounded-2xl p-6">
          <Badge tone="blue" className="mb-3">
            Class Teacher Assignment
          </Badge>
          <h4 className="text-lg font-bold text-slate-900 dark:text-white">
            Homeroom ownership per Academic Set
          </h4>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Assigned directly on the Academic Set (`class_teacher_id`). Class Teachers oversee
            their specific class and section, and on the Teacher Web Portal attendance marking is
            scoped strictly to Class Teacher sets.
          </p>
          <div className="mt-4 rounded-xl bg-blue-50/80 p-3.5 text-xs font-medium text-blue-900 dark:bg-blue-500/10 dark:text-blue-200">
            Example: Ms. Meera Krishnan → <strong>Class 5A (Class Teacher)</strong>
          </div>
        </div>

        <div className="card-elevated rounded-2xl p-6">
          <Badge tone="teal" className="mb-3">
            Subject Teacher Assignment
          </Badge>
          <h4 className="text-lg font-bold text-slate-900 dark:text-white">
            Flexible multi-class subject teaching
          </h4>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Mapped per subject and Academic Set with weekly periods. One teacher can hold multiple
            class and subject assignments; exam marks entry checks subject ownership so unassigned
            subjects display as locked read-only views.
          </p>
          <div className="mt-4 rounded-xl bg-teal-50/80 p-3.5 text-xs font-medium text-teal-900 dark:bg-teal-500/10 dark:text-teal-200">
            Example: Ms. Meera Krishnan → <strong>Class 6B (Math)</strong> &amp;{' '}
            <strong>Class 7A (Math)</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
