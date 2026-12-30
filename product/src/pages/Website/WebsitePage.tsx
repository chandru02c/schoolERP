import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { CtaBanner } from '@/components/common/CtaBanner';
import { SectionHeader } from '@/components/common/SectionHeader';
import { PageHero } from '@/components/layout/PageHero';
import { AdminPortalShowcase } from '@/components/showcases/AdminPortalShowcase';
import { TeacherClassSwitcher } from '@/components/showcases/TeacherClassSwitcher';
import { portalComparisonRows } from '@/data/showcases';
import { usePageSeo } from '@/hooks/useDocumentTitle';

export default function WebsitePage() {
  usePageSeo({
    title: 'Web Portals — Admin & Teacher Web Showcase',
    description:
      'Explore the One-organization Admin Web Portal and Teacher Web Portal with interactive module previews, Teacher Class Switching, and role comparison.',
    canonicalPath: '/website',
  });

  return (
    <>
      <PageHero
        eyebrow="Web Application Portals"
        title="Two purpose-built web portals. One connected school system."
        description="Administrators manage the full school ecosystem inside the Admin Web Portal, while teachers work inside a focused Teacher Web Portal tailored to their assigned classes and subjects. Both sign in securely through AWS Cognito (OAuth2/PKCE)."
        actions={
          <>
            <Button to="/live-demo" variant="primary" size="lg">
              Request Web Portal Demo
            </Button>
            <Button to="/mobile-apps" variant="outline" size="lg">
              Explore Mobile Apps
            </Button>
          </>
        }
      />

      {/* Admin Web Portal Section */}
      <section id="admin-portal" className="scroll-mt-20 py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Admin Web Portal"
              title="Centralized command center for school leadership"
              description="Select any module tab below to explore a conceptual preview of how administrators oversee admissions, students, teachers, classes, Academic Years, attendance, events, fees, exams, report cards, mobile logins, and notifications."
            />
          </Reveal>
          <div className="mt-10">
            <Reveal delay={0.08}>
              <AdminPortalShowcase />
            </Reveal>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              Web Sign-In: Amazon Cognito Hosted UI (OAuth2 + PKCE)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
              Organization-scoped environment via org_id
            </span>
          </div>
        </div>
      </section>

      {/* Teacher Web Portal Section */}
      <section
        id="teacher-portal"
        className="scroll-mt-20 border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-24 dark:border-slate-800/70"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Teacher Web Portal"
              title="Focused teaching desk with interactive class switching"
              description="A teacher may serve as Class Teacher for one class and Subject Teacher for others. Select a class below to see how responsibilities and permissions adjust automatically."
            />
          </Reveal>

          <div className="mt-10">
            <Reveal delay={0.08}>
              <TeacherClassSwitcher />
            </Reveal>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'My Classes & Students',
                desc: 'Displays assigned Class Teacher and Subject Teacher cohorts with filtered student rosters.',
              },
              {
                title: 'Attendance & Reports',
                desc: 'Mark Morning/Afternoon attendance for Class Teacher sets; inspect student summaries.',
              },
              {
                title: 'Exams, Marks & Report Cards',
                desc: 'Enter marks for assigned subjects, publish scores, and preview term report cards for assigned sets.',
              },
              {
                title: 'Timetable, Calendar & Leave',
                desc: 'View teaching timetable, academic calendar, school events, and apply/track leave balances.',
              },
            ].map((item) => (
              <div key={item.title} className="card-elevated rounded-2xl p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                  {item.title}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Admin vs Teacher Comparison */}
      <section id="comparison" className="scroll-mt-20 py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Role Comparison"
              title="Admin Web Portal vs. Teacher Web Portal"
              description="Clear separation of responsibilities keeps school governance clean while empowering faculty day-to-day."
            />
          </Reveal>

          <Reveal delay={0.08}>
            <div className="card-elevated mt-10 overflow-hidden rounded-3xl">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-[#0d1b3e] text-white">
                      <th className="px-6 py-4 text-xs font-bold tracking-wider uppercase">
                        Capability
                      </th>
                      <th className="px-6 py-4 text-xs font-bold tracking-wider text-cyan-300 uppercase">
                        Admin Portal
                      </th>
                      <th className="px-6 py-4 text-xs font-bold tracking-wider text-teal-300 uppercase">
                        Teacher Portal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {portalComparisonRows.map((row) => (
                      <tr
                        key={row.capability}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-white">
                          {row.capability}
                        </td>
                        <td className="px-6 py-3.5">
                          <Badge tone="blue">{row.admin}</Badge>
                        </td>
                        <td className="px-6 py-3.5">
                          <Badge tone={row.teacher === 'No Access' ? 'slate' : 'teal'}>
                            {row.teacher}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <CtaBanner />
    </>
  );
}
