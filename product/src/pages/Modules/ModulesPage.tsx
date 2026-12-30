import { AlertCircle, ArrowRight, CheckCircle2, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { CtaBanner } from '@/components/common/CtaBanner';
import { SectionHeader } from '@/components/common/SectionHeader';
import { PageHero } from '@/components/layout/PageHero';
import { AcademicYearWorkflow } from '@/components/showcases/AcademicYearWorkflow';
import { erpModules, moduleCategoriesOrder } from '@/data/modules';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import type { ModuleCategory } from '@/types';
import { getIcon } from '@/utils/iconMap';

export default function ModulesPage() {
  usePageSeo({
    title: 'Modules & Services — 14 Verified School ERP Modules',
    description:
      'Explore every implemented module in One-organization School ERP including Academic Year Management, Admissions, Students, Classes, Teachers, Attendance, Fees, Exams, Marks, Report Cards, Leave, and Mobile Login Setup.',
    canonicalPath: '/modules',
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const initialCat = (searchParams.get('category') as 'All' | ModuleCategory) || 'All';
  const [category, setCategory] = useState<'All' | ModuleCategory>(
    moduleCategoriesOrder.includes(initialCat) ? initialCat : 'All'
  );
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return erpModules.filter((mod) => {
      const catMatch = category === 'All' || mod.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        mod.title.toLowerCase().includes(q) ||
        mod.summary.toLowerCase().includes(q) ||
        mod.description.toLowerCase().includes(q) ||
        mod.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const handleCategoryChange = (cat: 'All' | ModuleCategory) => {
    setCategory(cat);
    if (cat === 'All') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', cat);
    }
    setSearchParams(searchParams, { replace: true });
  };

  return (
    <>
      <PageHero
        eyebrow="Modules & Services"
        title="Every implemented module, built to work together"
        description="Explore all 14 verified One-organization School ERP modules. No mock or unimplemented features are presented as live — each card reflects real workflows found in the web, mobile, and backend platform."
        actions={
          <>
            <Button to="/live-demo" variant="primary" size="lg">
              Request Module Walkthrough
            </Button>
            <Button to="/website" variant="outline" size="lg">
              Preview Web Portals
            </Button>
          </>
        }
      />

      {/* Featured Academic Year Management Deep Dive */}
      <section
        id="academic-year"
        className="scroll-mt-20 border-b border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Module 06 • Platform Core"
              title="Academic Year Management"
              description="The most important module in One-organization — structuring every class, student, teacher assignment, subject, timetable, attendance sheet, exam, and report card into one annual plan."
            />
          </Reveal>
          <div className="mt-10">
            <AcademicYearWorkflow />
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="py-12 lg:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="card-elevated flex flex-col gap-4 rounded-2xl p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter modules by category">
              {moduleCategoriesOrder.map((cat) => {
                const active = cat === category;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleCategoryChange(cat)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#163B88] to-[#2563EB] text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search modules or features..."
                aria-label="Search modules"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Empty state */}
          {filtered.length === 0 ? (
            <div className="card-elevated mt-10 rounded-3xl p-12 text-center">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                No modules match your filter
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Try clearing your search or selecting &ldquo;All&rdquo; categories.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-5"
                onClick={() => {
                  setQuery('');
                  handleCategoryChange('All');
                }}
              >
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="mt-10 space-y-6">
              {filtered.map((mod) => {
                const Icon = getIcon(mod.iconName);
                const relatedModules = erpModules.filter((m) =>
                  mod.relatedSlugs.includes(m.slug)
                );
                return (
                  <Reveal key={mod.id}>
                    <article
                      id={mod.slug}
                      className={`scroll-mt-24 overflow-hidden rounded-3xl border transition-all ${
                        mod.featured
                          ? 'border-blue-500/60 bg-gradient-to-br from-blue-50/60 via-white to-cyan-50/50 shadow-xl shadow-blue-900/5 dark:border-cyan-400/50 dark:from-[#0f2352] dark:via-[#0d1b3e] dark:to-[#0c2b48]'
                          : 'card-elevated'
                      }`}
                    >
                      <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-12">
                        {/* Left narrative */}
                        <div className="lg:col-span-7">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#163B88] to-[#06B6D4] text-white shadow-md">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <Badge tone={mod.featured ? 'cyan' : 'blue'}>
                              Module {mod.number} • {mod.category}
                            </Badge>
                            {mod.featured && <Badge tone="green">Platform Core</Badge>}
                          </div>

                          <h2 className="mt-4 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                            {mod.title}
                          </h2>
                          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                            {mod.description}
                          </p>

                          <div className="mt-5">
                            <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                              Verified Capabilities
                            </h3>
                            <ul className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                              {mod.highlights.map((item) => (
                                <li key={item} className="flex items-start gap-2.5">
                                  <CheckCircle2
                                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                                    aria-hidden="true"
                                  />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          {mod.caveat && (
                            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>
                                <strong>Scope Note:</strong> {mod.caveat}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Right summary box */}
                        <div className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/60">
                          <div className="space-y-5">
                            <div>
                              <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                Available On
                              </h3>
                              <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {mod.availableOn.map((platform) => (
                                  <span
                                    key={platform}
                                    className="rounded-lg border border-blue-200/80 bg-white px-2.5 py-1 text-xs font-semibold text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-cyan-300"
                                  >
                                    {platform}
                                  </span>
                                ))}
                              </div>
                            </div>

                            <div>
                              <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                Key Benefits
                              </h3>
                              <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                                {mod.benefits.map((benefit) => (
                                  <li key={benefit} className="flex items-start gap-2">
                                    <span
                                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-500"
                                      aria-hidden="true"
                                    />
                                    <span>{benefit}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {relatedModules.length > 0 && (
                              <div>
                                <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                  Related Modules
                                </h3>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {relatedModules.map((rel) => (
                                    <Link
                                      key={rel.slug}
                                      to={`#${rel.slug}`}
                                      onClick={() => handleCategoryChange('All')}
                                      className="rounded-lg bg-slate-200/70 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-100 hover:text-blue-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-500/20 dark:hover:text-cyan-300"
                                    >
                                      {rel.shortTitle}
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="pt-2">
                            <Button
                              to="/live-demo"
                              variant="primary"
                              size="sm"
                              className="w-full"
                            >
                              See {mod.shortTitle} in Demo
                              <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          )}

          {/* Transparency banner on excluded modules */}
          <div className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
            <h3 className="font-bold text-slate-900 dark:text-white">
              Modules deliberately excluded from this catalog
            </h3>
            <p className="mt-1.5 leading-relaxed">
              Library Management, Transport Management, Homework/Assignments, Study Materials,
              Online Payment Gateway checkout, automated Payroll runs, and SMS/WhatsApp messaging
              are not active in the current One-organization implementation and are therefore not
              advertised as live modules.
            </p>
          </div>
        </div>
      </section>

      <CtaBanner />
    </>
  );
}
