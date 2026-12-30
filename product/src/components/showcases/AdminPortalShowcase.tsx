import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Lock } from 'lucide-react';
import { useState } from 'react';
import { PreviewLabel } from '@/components/common/PreviewLabel';
import { adminPortalTabs } from '@/data/showcases';
import { getIcon } from '@/utils/iconMap';

const badgeStyles = {
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  blue: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

export function AdminPortalShowcase() {
  const [activeId, setActiveId] = useState(adminPortalTabs[0].id);
  const current = adminPortalTabs.find((t) => t.id === activeId) ?? adminPortalTabs[0];
  const Icon = getIcon(current.iconName);

  return (
    <div className="card-elevated overflow-hidden rounded-3xl">
      {/* Window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-[#0b1633]">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
          <span className="ml-2 inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
            <Lock className="h-3 w-3 text-emerald-500" aria-hidden="true" />
            admin-portal / {current.id}
          </span>
        </div>
        <PreviewLabel />
      </div>

      {/* Tabs + Preview body */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Sidebar tabs */}
        <div
          role="tablist"
          aria-label="Admin Web Portal modules"
          className="mockup-scroll flex gap-1.5 overflow-x-auto border-b border-slate-200 bg-[#0d1b3e] p-3 lg:col-span-3 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0 lg:border-slate-800"
        >
          {adminPortalTabs.map((tab) => {
            const TabIcon = getIcon(tab.iconName);
            const active = tab.id === activeId;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveId(tab.id)}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer lg:w-full ${
                  active
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <TabIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Panel */}
        <div className="p-5 sm:p-7 lg:col-span-9">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              role="tabpanel"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-xl">
                  <div className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-blue-700 uppercase dark:text-cyan-400">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    Admin Module • {current.label}
                  </div>
                  <h3 className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white">
                    {current.headline}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {current.summary}
                  </p>
                </div>
                <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:bg-blue-500/15 dark:text-blue-200">
                  Academic Year: 2026–27
                </span>
              </div>

              {/* KPI Strip */}
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {current.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {metric.label}
                    </div>
                    <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                      {metric.value}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {metric.note}
                    </div>
                  </div>
                ))}
              </div>

              {/* Table mock */}
              <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800">
                <div className="bg-slate-50 px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:bg-slate-900/80 dark:text-slate-400">
                  Conceptual Record View (Fictional Data)
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {current.rows.map((row) => (
                    <div
                      key={row.col1}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {row.col1}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {row.col2}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">
                          {row.col3}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            badgeStyles[row.tone]
                          }`}
                        >
                          {row.badge}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Capabilities */}
              <div className="mt-5 flex flex-wrap gap-2">
                {current.capabilities.map((cap) => (
                  <span
                    key={cap}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    {cap}
                  </span>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
