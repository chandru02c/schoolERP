import { BellRing, CalendarDays, CheckCircle2, Info, KeyRound, Smartphone, UserCheck } from 'lucide-react';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { CtaBanner } from '@/components/common/CtaBanner';
import { SectionHeader } from '@/components/common/SectionHeader';
import { PageHero } from '@/components/layout/PageHero';
import { ParentChildSwitcher } from '@/components/showcases/ParentChildSwitcher';
import { TeacherMobilePreview } from '@/components/showcases/TeacherMobilePreview';
import { usePageSeo } from '@/hooks/useDocumentTitle';

export default function MobileAppsPage() {
  usePageSeo({
    title: 'Mobile Apps — Teacher & Parent Experiences',
    description:
      'Discover the unified One-organization React Native & Expo mobile app featuring Teacher Class Switching, Parent Multi-Child Switching under one login, and push notifications.',
    canonicalPath: '/mobile-apps',
  });

  return (
    <>
      <PageHero
        eyebrow="Unified Mobile Application"
        title="One mobile app. Dedicated Teacher and Parent experiences."
        description="Built with React Native and Expo, One-organization delivers both Teacher and Parent mobile workflows inside a single role-based application. Administrators provision credentials — keeping school access controlled and organized."
        actions={
          <>
            <Button to="/live-demo" variant="primary" size="lg">
              Request Mobile Walkthrough
            </Button>
            <Button to="/website" variant="outline" size="lg">
              View Web Portals
            </Button>
          </>
        }
      >
        <div className="mx-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-blue-200/80 bg-white/90 p-4 text-left text-xs leading-relaxed text-slate-700 shadow-sm dark:border-slate-700 dark:bg-[#0d1b3e]/90 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
          <span>
            <strong>Distribution Model:</strong> Teacher and Parent experiences run inside{' '}
            <strong>one unified mobile app</strong> (not separate store downloads). Admin and
            Student mobile portals are not active in the current app build. Public Google Play /
            Apple App Store links will be published once verified listings are live.
          </span>
        </div>
      </PageHero>

      {/* Teacher Mobile App */}
      <section id="teacher-app" className="scroll-mt-20 py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <TeacherMobilePreview />
          </Reveal>

          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Teaching Assignment Chips',
                desc: 'Switch between assigned classes; Class Teacher sets display a clear CT badge.',
                Icon: UserCheck,
              },
              {
                title: 'Daily Attendance',
                desc: 'Exception-based Morning & Afternoon P/A toggles locked to today’s date.',
                Icon: CheckCircle2,
              },
              {
                title: 'Marks, Leave & Fees View',
                desc: 'Enter assigned subject marks, apply for leave, and check class fee status/receipts.',
                Icon: KeyRound,
              },
              {
                title: 'Timetable, Calendar & Events',
                desc: 'Mon–Sat teaching timetable, holiday list, school events, and profile view.',
                Icon: CalendarDays,
              },
            ].map((card) => (
              <div key={card.title} className="card-elevated rounded-2xl p-5">
                <card.Icon
                  className="h-5 w-5 text-blue-700 dark:text-cyan-400"
                  aria-hidden="true"
                />
                <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Parent Mobile App */}
      <section
        id="parent-app"
        className="scroll-mt-20 border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-24 dark:border-slate-800/70"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <ParentChildSwitcher />
          </Reveal>

          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Multi-Child Login',
                desc: 'One account links all siblings across classes — no separate logins per child.',
                Icon: Smartphone,
              },
              {
                title: 'Attendance & Timetable',
                desc: 'Full-year attendance rate, 30-day Morning/Afternoon logs, and Mon–Sat timetable.',
                Icon: CalendarDays,
              },
              {
                title: 'Results & Report Cards',
                desc: 'View published exams by term and open formatted report card previews anytime.',
                Icon: CheckCircle2,
              },
              {
                title: 'Fees & Payment Slips',
                desc: 'See recorded payments, balances, itemized structures, slips, and shareable receipts.',
                Icon: KeyRound,
              },
            ].map((card) => (
              <div key={card.title} className="card-elevated rounded-2xl p-5">
                <card.Icon
                  className="h-5 w-5 text-cyan-600 dark:text-cyan-400"
                  aria-hidden="true"
                />
                <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Push Notifications & Deep Linking */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Push Notifications"
              title="Real-time alerts that open the right screen"
              description="Device tokens register automatically with the backend via Expo Push Service (with FCM support). Tapping a notification opens the relevant screen — and for parents, automatically switches to the referenced child."
            />
          </Reveal>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { title: 'Student Absence Alert', target: 'Linked Parents → Attendance screen' },
              { title: 'Teacher Leave Decision', target: 'Teacher → Leave Management screen' },
              { title: 'Exam Results Published', target: 'Linked Parents → Results screen' },
              { title: 'Report Card Published', target: 'Linked Parents → Report Cards screen' },
              { title: 'Fee Payment Recorded', target: 'Linked Parents → Fees screen' },
              { title: 'Fee Reminder Triggered', target: 'Linked Parents → Fees overview' },
            ].map((trigger) => (
              <div key={trigger.title} className="card-elevated flex items-start gap-3.5 rounded-2xl p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
                  <BellRing className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {trigger.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {trigger.target}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
            <Badge tone="slate" className="mb-2">
              Honest Note on Mobile Features
            </Badge>
            <p className="mx-auto max-w-2xl leading-relaxed">
              Self-service mobile Forgot Password, Assignments/Homework, and native server-side PDF
              downloads are not currently active in the mobile build. Store download badges are
              intentionally omitted until official listings are published.
            </p>
          </div>
        </div>
      </section>

      <CtaBanner />
    </>
  );
}
