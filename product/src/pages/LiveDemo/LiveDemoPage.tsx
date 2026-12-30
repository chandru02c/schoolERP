import { AnimatePresence, motion } from 'framer-motion';
import { CalendarRange, GraduationCap, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { useState } from 'react';
import { Reveal } from '@/components/animations/Reveal';
import { SectionHeader } from '@/components/common/SectionHeader';
import { DemoRequestForm } from '@/components/forms/DemoRequestForm';
import { PageHero } from '@/components/layout/PageHero';
import { AcademicYearWorkflow } from '@/components/showcases/AcademicYearWorkflow';
import { AdminPortalShowcase } from '@/components/showcases/AdminPortalShowcase';
import { ParentChildSwitcher } from '@/components/showcases/ParentChildSwitcher';
import { TeacherPortalShowcase } from '@/components/showcases/TeacherPortalShowcase';
import { TeacherMobilePreview } from '@/components/showcases/TeacherMobilePreview';
import { usePageSeo } from '@/hooks/useDocumentTitle';

type DemoTab = 'academic-year' | 'admin' | 'teacher-web' | 'teacher-mobile' | 'parent-mobile';

const demoTabs = [
  { id: 'academic-year' as const, label: 'Academic Year Workflow', Icon: CalendarRange },
  { id: 'admin' as const, label: 'Admin Portal', Icon: ShieldCheck },
  { id: 'teacher-web' as const, label: 'Teacher Portal', Icon: GraduationCap },
  { id: 'teacher-mobile' as const, label: 'Teacher Mobile', Icon: Smartphone },
  { id: 'parent-mobile' as const, label: 'Parent Mobile', Icon: Users },
];

export default function LiveDemoPage() {
  usePageSeo({
    title: 'Live Demo — Interactive Previews & Demo Request',
    description:
      'Explore conceptual interactive previews of One-organization School ERP across Academic Year Management, Admin Portal, Teacher Portal, Teacher Mobile, and Parent Mobile — or request a guided live demo.',
    canonicalPath: '/live-demo',
  });

  const [activeTab, setActiveTab] = useState<DemoTab>('academic-year');

  return (
    <>
      <PageHero
        eyebrow="Live Demo & Walkthrough"
        title="Explore every experience before you schedule"
        description="Interact with safe, fictional conceptual previews below — no login credentials required and zero connection to production school data. Ready for a live walkthrough? Complete the demo request form below."
      />

      {/* Interactive Showcase Switcher */}
      <section className="border-b border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            role="tablist"
            aria-label="Interactive product preview selector"
            className="mockup-scroll mb-8 flex gap-2 overflow-x-auto pb-2 lg:justify-center"
          >
            {demoTabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition-all cursor-pointer sm:text-sm ${
                    active
                      ? 'border-blue-600 bg-gradient-to-r from-[#163B88] to-[#2563EB] text-white shadow-lg shadow-blue-900/20'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-[#0d1b3e] dark:text-slate-200'
                  }`}
                >
                  <tab.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              role="tabpanel"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
            >
              {activeTab === 'academic-year' && <AcademicYearWorkflow />}
              {activeTab === 'admin' && <AdminPortalShowcase />}
              {activeTab === 'teacher-web' && <TeacherPortalShowcase />}
              {activeTab === 'teacher-mobile' && <TeacherMobilePreview variant="full" />}
              {activeTab === 'parent-mobile' && <ParentChildSwitcher variant="full" />}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* Request Live Demo Form */}
      <section id="request-demo" className="py-16 lg:py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Request a Guided Session"
              title="Book a Live Demo for your school"
              description="Share your school profile and modules of interest. Note: This website never exposes production accounts or fake demo logins."
            />
          </Reveal>

          <Reveal delay={0.08}>
            <div className="card-elevated mt-10 rounded-3xl p-6 sm:p-10">
              <DemoRequestForm />
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
