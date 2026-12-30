import { ArrowRight, Building2, CalendarRange, CheckCircle2, GraduationCap, Info, Users } from 'lucide-react';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { CtaBanner } from '@/components/common/CtaBanner';
import { SectionHeader } from '@/components/common/SectionHeader';
import { PageHero } from '@/components/layout/PageHero';
import { usePageSeo } from '@/hooks/useDocumentTitle';

const useCases = [
  {
    title: 'Primary & Middle Schools',
    desc: 'Organize class sections, homeroom Class Teachers, daily Morning/Afternoon attendance, events, and parent updates under one simple academic structure.',
    outcomes: [
      'Exception-based daily attendance saves morning class time',
      'Parents with younger siblings use one single login',
      'Printable term report cards bundle marks & attendance cleanly',
    ],
    Icon: GraduationCap,
  },
  {
    title: 'K–12 Institutions',
    desc: 'Coordinate larger faculty teams where Subject Teachers teach across multiple grades while Academic Sets keep cohorts, timetables, and promotions structured year over year.',
    outcomes: [
      'Class Teacher vs Subject Teacher permission boundaries',
      'Term Master & multi-subject exams (Main + Co-Scholastic)',
      'Bulk student promotion workflow between Academic Years',
    ],
    Icon: Building2,
  },
  {
    title: 'Growing Academies Transitioning from Spreadsheets',
    desc: 'Replace disconnected admission sheets, manual fee ledgers, and chat-based leave requests with a structured, auditable ERP environment.',
    outcomes: [
      '9-status admission workflow with duplicate-protected import',
      'Itemized fee structures, audit trails & printable receipts',
      'Centralized leave balances with approval/rejection remarks',
    ],
    Icon: CalendarRange,
  },
];

export default function ClientsPage() {
  usePageSeo({
    title: 'Clients & School Use Cases',
    description:
      'Discover which schools One-organization School ERP is designed for and how institutions structure admissions, academics, attendance, fees, and parent access.',
    canonicalPath: '/clients',
  });

  return (
    <>
      <PageHero
        eyebrow="Clients & Use Cases"
        title="Designed for schools modernizing everyday operations"
        description="Explore the institutional use cases One-organization School ERP supports today across administration, faculty collaboration, and family engagement."
        actions={
          <>
            <Button to="/live-demo" variant="primary" size="lg">
              Request a Reference or Demo
            </Button>
            <Button to="/modules" variant="outline" size="lg">
              Explore 14 Modules
            </Button>
          </>
        }
      >
        <div className="mx-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-blue-200/80 bg-white/90 p-4 text-left text-xs leading-relaxed text-slate-700 shadow-sm dark:border-slate-700 dark:bg-[#0d1b3e]/90 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
          <span>
            <strong>Verified Customer Policy:</strong> No verified client names, logos, metrics, or
            testimonials were present in the source repository. Rather than inventing customers,
            this page focuses honestly on verified school use cases. Contact us to request a live
            reference discussion.
          </span>
        </div>
      </PageHero>

      {/* School Use Cases */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Who It Fits Best"
              title="Practical school scenarios One-organization solves"
              description="Every workflow highlighted below is backed by active implemented modules."
            />
          </Reveal>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {useCases.map((uc, idx) => (
              <Reveal key={uc.title} delay={idx * 0.08}>
                <div className="card-elevated flex h-full flex-col rounded-3xl p-7">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#163B88] to-[#06B6D4] text-white shadow-md">
                    <uc.Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h2 className="mt-5 text-xl font-extrabold text-slate-900 dark:text-white">
                    {uc.title}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {uc.desc}
                  </p>
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                    {uc.outcomes.map((out) => (
                      <li key={out} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                          aria-hidden="true"
                        />
                        <span>{out}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Before -> After Operational Workflow */}
      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Transformation Workflows"
              title="From manual coordination to structured academic operations"
            />
          </Reveal>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              {
                area: 'Admissions → Enrollment',
                before: 'Separate paper forms re-typed manually into class registers.',
                after: 'Approved admissions import cleanly into Student Master with duplicate protection and intact documents.',
              },
              {
                area: 'Multi-Child Parent Access',
                before: 'Parents track notices across multiple class groups or separate accounts.',
                after: 'One admin-provisioned Parent login switches between all linked children across grades.',
              },
              {
                area: 'Subject Marks & Report Cards',
                before: 'Spreadsheet marks emailed back and forth before formatting term cards.',
                after: 'Teachers enter marks directly for assigned subjects; admins generate & publish branded report cards.',
              },
              {
                area: 'Daily Attendance & Absences',
                before: 'Paper registers summed at month-end with delayed parent follow-up.',
                after: 'Exception-based Morning/Afternoon entry with holiday blocking and instant absence push alerts.',
              },
            ].map((story) => (
              <div key={story.area} className="card-elevated rounded-2xl p-6">
                <Badge tone="blue" className="mb-3">
                  {story.area}
                </Badge>
                <div className="space-y-3 text-sm">
                  <div className="rounded-xl bg-slate-100/80 p-3 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                    <span className="font-bold text-slate-800 dark:text-slate-100">Before: </span>
                    {story.before}
                  </div>
                  <div className="rounded-xl bg-emerald-50/80 p-3 text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-200">
                    <span className="font-bold">With One-organization: </span>
                    {story.after}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 text-center">
            <Button to="/contact?type=demo" variant="outline" size="lg">
              <Users className="h-4 w-4" aria-hidden="true" />
              Request a Reference Conversation
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </section>

      <CtaBanner />
    </>
  );
}
