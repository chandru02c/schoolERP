import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BellRing,
  Building2,
  CalendarRange,
  CheckCircle2,
  GraduationCap,
  Layers,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { CtaBanner } from '@/components/common/CtaBanner';
import { FaqAccordion } from '@/components/common/FaqAccordion';
import { SectionHeader } from '@/components/common/SectionHeader';
import { AcademicYearWorkflow } from '@/components/showcases/AcademicYearWorkflow';
import { HeroEcosystemPreview } from '@/components/showcases/HeroEcosystemPreview';
import { ParentChildSwitcher } from '@/components/showcases/ParentChildSwitcher';
import { TeacherMobilePreview } from '@/components/showcases/TeacherMobilePreview';
import { faqItems } from '@/data/faq';
import { integrationItems } from '@/data/integrations';
import { erpModules } from '@/data/modules';
import { pricingTiers } from '@/data/pricing';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { getIcon } from '@/utils/iconMap';

const whyChooseItems = [
  {
    title: 'Academic Year First',
    description:
      'Every class, student, teacher assignment, timetable, exam, and report card anchors cleanly to a structured Academic Year.',
    Icon: CalendarRange,
  },
  {
    title: 'One Connected Ecosystem',
    description:
      'Admin Web Portal, Teacher Web Portal, and a unified Teacher & Parent mobile app run against the same connected ERP workflows.',
    Icon: Layers,
  },
  {
    title: 'Organization-Scoped Design',
    description:
      'Structured around an org_id database model so each school manages its own records inside an organization-specific environment.',
    Icon: Building2,
  },
  {
    title: 'One Login for Multiple Children',
    description:
      'Parents with multiple siblings in the same school switch effortlessly between children without juggling separate accounts.',
    Icon: Users,
  },
  {
    title: 'Role-Aware Teacher Controls',
    description:
      'Clear separation between Class Teacher and Subject Teacher duties across attendance marking and subject marks entry.',
    Icon: ShieldCheck,
  },
  {
    title: 'Honest, Transparent Capabilities',
    description:
      'Built on verified active modules — clearly noting what is implemented today and what is not yet integrated.',
    Icon: Sparkles,
  },
];

const benefitGroups = [
  {
    title: 'For School Management & Admins',
    tone: 'blue' as const,
    Icon: Building2,
    points: [
      'Centralized Admin Dashboard with KPIs, attendance charts, and admission trends',
      'Controlled 9-status Admission review and duplicate-protected Student Import',
      'Itemized class fee structures, manual payment logging, audit trail & receipts',
      'Admin-provisioned mobile logins for Teachers and Parents with status control',
      'Single Academic Year lifecycle guiding enrollment and year-end promotions',
    ],
  },
  {
    title: 'For Teachers',
    tone: 'teal' as const,
    Icon: GraduationCap,
    points: [
      'Switch smoothly between assigned Class Teacher and Subject Teacher classes',
      'Rapid exception-based Morning & Afternoon attendance marking',
      'Dedicated subject marks entry with read-only protection on unassigned subjects',
      'Apply for leave, track live balances, and view admin remarks from Web or Mobile',
      'Full Mon–Sat teaching timetable, school calendar, and event updates',
    ],
  },
  {
    title: 'For Parents & Families',
    tone: 'cyan' as const,
    Icon: Users,
    points: [
      'Switch between multiple linked children under one single mobile login',
      'Real-time push alerts for absences, exam results, report cards & fees',
      'View 30-day attendance logs, class timetable, and school event updates',
      'Access published term results and formatted report card previews anytime',
      'Transparent view of recorded fee payments, balances, and receipt slips',
    ],
  },
];

export default function HomePage() {
  usePageSeo({
    title: 'One-organization School ERP | Connected School Management Platform',
    description:
      'Manage admissions, Academic Year planning, students, teachers, attendance, examinations, fees tracking, and parent communication through One-organization School ERP.',
    canonicalPath: '/',
  });

  const activeIntegrations = integrationItems.filter((i) => i.category !== 'not-integrated');

  return (
    <>
      {/* 1. HERO SECTION */}
      <section className="bg-hero-mesh bg-grid-light relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="pointer-events-none absolute -top-24 right-1/4 h-96 w-96 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="pointer-events-none absolute top-1/3 -left-24 h-80 w-80 rounded-full bg-blue-600/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6"
            >
              <Badge tone="blue" className="mb-5">
                Enterprise School ERP Ecosystem
              </Badge>
              <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08] dark:text-white">
                One-organization:{' '}
                <span className="text-gradient">One Smart Platform</span> for Complete School
                Management
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
                Manage admissions, academics, students, teachers, attendance, examinations, fees,
                and parent communication through one connected School ERP platform.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Button to="/modules" variant="primary" size="lg">
                  Explore Features
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button to="/live-demo" variant="cyan" size="lg">
                  Book a Live Demo
                </Button>
                <Button to="/mobile-apps" variant="outline" size="lg">
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  Explore Mobile Apps
                </Button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  Admin &amp; Teacher Web Portals
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  Unified Teacher &amp; Parent App
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  14 Implemented Core Modules
                </span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6"
            >
              <HeroEcosystemPreview />
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. PRODUCT INTRODUCTION */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Product Introduction"
              title="Replacing disconnected spreadsheets with one organized school workspace"
              description="One-organization is designed to organize school operations within a structured, organization-specific environment — connecting leadership, teachers, students, and parents across Web and Mobile."
            />
          </Reveal>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Admin Web Portal',
                desc: 'Centralized browser workspace for admissions, academics, attendance, fees, exams, report cards, leaves, and mobile access control.',
                to: '/website#admin-portal',
                color: 'from-blue-600 to-indigo-600',
                Icon: ShieldCheck,
              },
              {
                label: 'Teacher Web Portal',
                desc: 'Dedicated teaching desk for assigned classes, Class Teacher attendance marking, subject marks entry, timetables, and leave requests.',
                to: '/website#teacher-portal',
                color: 'from-teal-600 to-emerald-600',
                Icon: GraduationCap,
              },
              {
                label: 'Teacher Mobile App',
                desc: 'Fast mobile workflow inside our unified app with assigned class chips, today’s attendance toggles, marks entry, and leave alerts.',
                to: '/mobile-apps#teacher-app',
                color: 'from-[#163B88] to-blue-500',
                Icon: Smartphone,
              },
              {
                label: 'Parent Mobile App',
                desc: 'Switch between multiple linked children under one login to track attendance, timetable, published results, report cards, and fees.',
                to: '/mobile-apps#parent-app',
                color: 'from-cyan-600 to-blue-600',
                Icon: Users,
              },
            ].map((item, idx) => (
              <Reveal key={item.label} delay={idx * 0.06}>
                <Link
                  to={item.to}
                  className="card-elevated group flex h-full flex-col rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1 hover:border-blue-400/60"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${item.color}`}
                  >
                    <item.Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-lg font-bold text-slate-900 dark:text-white">
                    {item.label}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.desc}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-700 group-hover:gap-2 transition-all dark:text-cyan-400">
                    Explore experience <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 3. WHY CHOOSE ONE-ORGANIZATION */}
      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-24 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Why Choose One-organization"
              title="Purpose-built for real school workflows"
              description="Thoughtful architecture designed around how schools actually organize classes, teachers, academic years, and parent families."
            />
          </Reveal>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {whyChooseItems.map((item, idx) => (
              <Reveal key={item.title} delay={idx * 0.05}>
                <div className="card-elevated h-full rounded-2xl p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
                    <item.Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.description}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 4. FLAGSHIP ACADEMIC YEAR MANAGEMENT HIGHLIGHT */}
      <section id="academic-year" className="scroll-mt-20 py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Core Platform Strength"
              title="One Academic Year. One Connected School Ecosystem."
              description="See how One-organization links Academic Years, Classes, Students, Class Teachers, Subject Teachers, Subjects, Timetables, Attendance, Exams, Marks, and Report Cards into one structured annual roadmap."
            />
          </Reveal>
          <div className="mt-12">
            <Reveal delay={0.1}>
              <AcademicYearWorkflow />
            </Reveal>
          </div>
        </div>
      </section>

      {/* 5. MODULES OVERVIEW */}
      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-24 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
              <SectionHeader
                align="left"
                eyebrow="Complete Module Suite"
                title="14 verified modules working in harmony"
                description="Every module listed below reflects implemented capabilities in the One-organization School ERP application."
              />
              <Button to="/modules" variant="primary" size="md">
                View All 14 Modules
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </Reveal>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {erpModules.map((mod, idx) => {
              const Icon = getIcon(mod.iconName);
              return (
                <Reveal key={mod.id} delay={Math.min(idx * 0.03, 0.25)}>
                  <Link
                    to={`/modules#${mod.slug}`}
                    className={`group flex h-full flex-col rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-0.5 ${
                      mod.featured
                        ? 'border-blue-500/60 bg-gradient-to-br from-blue-50 to-cyan-50/70 shadow-md dark:border-cyan-400/50 dark:from-blue-950/60 dark:to-cyan-950/40'
                        : 'card-elevated hover:border-blue-300 dark:hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          mod.featured
                            ? 'bg-blue-700 text-white dark:bg-cyan-400 dark:text-slate-950'
                            : 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-400">{mod.number}</span>
                    </div>
                    <h3 className="mt-3.5 text-sm font-bold text-slate-900 dark:text-white">
                      {mod.shortTitle}
                    </h3>
                    <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {mod.summary}
                    </p>
                  </Link>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. TEACHER & PARENT MOBILE APP SHOWCASES */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl space-y-24 px-4 sm:px-6 lg:px-8">
          <Reveal>
            <TeacherMobilePreview />
          </Reveal>
          <div className="border-t border-slate-200/80 pt-20 dark:border-slate-800">
            <Reveal>
              <ParentChildSwitcher />
            </Reveal>
          </div>
        </div>
      </section>

      {/* 7. BENEFITS BY STAKEHOLDER */}
      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-24 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Role-Specific Value"
              title="Benefits for every part of your school community"
              description="Each user sees the tools, workflows, and permissions relevant to their role."
            />
          </Reveal>
          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {benefitGroups.map((group, idx) => (
              <Reveal key={group.title} delay={idx * 0.08}>
                <div className="card-elevated flex h-full flex-col rounded-3xl p-7">
                  <Badge tone={group.tone} className="mb-4 w-fit">
                    <group.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    Stakeholder Value
                  </Badge>
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                    {group.title}
                  </h3>
                  <ul className="mt-5 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                    {group.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                          aria-hidden="true"
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 8. INFRASTRUCTURE & INTEGRATIONS SNAPSHOT */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
              <SectionHeader
                align="left"
                eyebrow="Architecture & Connectivity"
                title="Built on cloud infrastructure and push services"
                description="We separate internal cloud infrastructure from active external services — without claiming unimplemented third-party gateways."
              />
              <Button to="/integrations" variant="outline" size="md">
                Explore Integrations
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </Reveal>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {activeIntegrations.map((item) => {
              const Icon = getIcon(item.iconName);
              return (
                <div key={item.id} className="card-elevated rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-blue-700 dark:bg-slate-800 dark:text-cyan-300">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      {item.status === 'Active Infrastructure' ? 'Infrastructure' : 'Active'}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.summary}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. PRICING PREVIEW */}
      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-24 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Pricing Preview"
              title="Proposed packages tailored to school size"
              description="Final subscription pricing is not yet published. Explore our proposed package structure and request a customized quote."
            />
          </Reveal>
          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {pricingTiers.map((tier, idx) => (
              <Reveal key={tier.id} delay={idx * 0.06}>
                <div
                  className={`flex h-full flex-col rounded-3xl p-7 ${
                    tier.highlighted
                      ? 'border-2 border-blue-600 bg-white shadow-xl shadow-blue-900/10 dark:border-cyan-400 dark:bg-[#0d1b3e]'
                      : 'card-elevated'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {tier.name}
                    </h3>
                    {tier.badge && <Badge tone="cyan">{tier.badge}</Badge>}
                  </div>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{tier.audience}</p>
                  <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 dark:bg-slate-800/70 dark:text-white">
                    Contact Sales for Quote
                  </div>
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                    {tier.highlights.slice(0, 4).map((hl) => (
                      <li key={hl} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-400"
                          aria-hidden="true"
                        />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    to={tier.ctaTo}
                    variant={tier.highlighted ? 'primary' : 'outline'}
                    className="mt-6 w-full"
                  >
                    {tier.ctaLabel}
                  </Button>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
            All package scopes are proposed discussion tiers and remain subject to confirmation.
          </p>
        </div>
      </section>

      {/* 10. DEPLOYMENT READINESS (Honest alternative to invented testimonials) */}
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="card-elevated grid grid-cols-1 items-center gap-8 rounded-3xl p-8 sm:p-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <Badge tone="blue" className="mb-3">
                  Transparent Showcase
                </Badge>
                <h2 className="text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                  Built on real, verifiable application architecture — never invented claims
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                  We do not display fabricated client logos, unverified testimonials, or made-up
                  usage counters. Visit our Clients &amp; Use Cases page to see how different
                  schools evaluate One-organization, or book a live walkthrough to inspect the
                  platform firsthand.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
                {[
                  { icon: BellRing, label: 'Push Triggers Ready', note: 'Expo Push / FCM backend' },
                  { icon: Award, label: 'Term Report Cards', note: 'Preview & HTML print' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/70"
                  >
                    <stat.icon
                      className="h-5 w-5 text-blue-600 dark:text-cyan-400"
                      aria-hidden="true"
                    />
                    <div className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                      {stat.label}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {stat.note}
                    </div>
                  </div>
                ))}
                <div className="sm:col-span-2">
                  <Button to="/clients" variant="outline" className="w-full">
                    Explore Clients &amp; Use Cases
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 11. FAQ SECTION */}
      <section className="border-t border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-24 dark:border-slate-800/70">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Frequently Asked Questions"
              title="Clear answers before you book a demo"
              description="Everything school leaders ask about modules, Academic Year setup, mobile access, and integrations."
            />
          </Reveal>
          <div className="mt-10">
            <FaqAccordion items={faqItems.slice(0, 6)} />
          </div>
        </div>
      </section>

      {/* 12. FINAL CTA */}
      <CtaBanner />
    </>
  );
}
