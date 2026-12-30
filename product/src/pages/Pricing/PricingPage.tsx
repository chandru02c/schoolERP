import { CheckCircle2, Info, Layers, ShieldCheck, Users } from 'lucide-react';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { CtaBanner } from '@/components/common/CtaBanner';
import { FaqAccordion } from '@/components/common/FaqAccordion';
import { SectionHeader } from '@/components/common/SectionHeader';
import { PageHero } from '@/components/layout/PageHero';
import { faqItems } from '@/data/faq';
import { pricingComparisonRows, pricingTiers } from '@/data/pricing';
import { usePageSeo } from '@/hooks/useDocumentTitle';

export default function PricingPage() {
  usePageSeo({
    title: 'Pricing — Proposed Packages & Custom Quotes',
    description:
      'Review proposed Starter, Professional, and Enterprise discussion tiers for One-organization School ERP. Request a customized quote tailored to your school size and portal scope.',
    canonicalPath: '/pricing',
  });

  const pricingFaqs = faqItems.filter(
    (f) => f.category === 'Pricing' || f.category === 'Platform'
  );

  return (
    <>
      <PageHero
        eyebrow="Pricing & Packages"
        title="Flexible packages shaped around your school"
        description="No confirmed subscription pricing or contractual terms exist in this repository yet. Rather than inventing prices, we present proposed Starter, Professional, and Enterprise discussion tiers — contact sales for a tailored quote."
      >
        <div className="mx-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-left text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Important Notice:</strong> All tiers below are proposed marketing packages{' '}
            <strong>subject to confirmation</strong>. No prices, free trials, unlimited user
            promises, or SLA guarantees are stated here.
          </span>
        </div>
      </PageHero>

      {/* Pricing Cards */}
      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {pricingTiers.map((tier, idx) => (
              <Reveal key={tier.id} delay={idx * 0.06}>
                <div
                  className={`flex h-full flex-col rounded-3xl p-7 ${
                    tier.highlighted
                      ? 'relative border-2 border-blue-600 bg-white shadow-2xl shadow-blue-900/15 dark:border-cyan-400 dark:bg-[#0d1b3e]'
                      : 'card-elevated'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                      {tier.name}
                    </h2>
                    {tier.badge && <Badge tone="cyan">{tier.badge}</Badge>}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {tier.audience}
                  </p>

                  <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/70">
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                      Custom Quote
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {tier.summary}
                    </p>
                  </div>

                  <div className="mt-5">
                    <div className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      Proposed Portals
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {tier.portalsIncluded.map((portal) => (
                        <span
                          key={portal}
                          className="rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 dark:bg-blue-500/15 dark:text-cyan-300"
                        >
                          {portal}
                        </span>
                      ))}
                    </div>
                  </div>

                  <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-700 dark:text-slate-200">
                    {tier.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    to={tier.ctaTo}
                    variant={tier.highlighted ? 'primary' : 'outline'}
                    size="lg"
                    className="mt-8 w-full"
                  >
                    {tier.ctaLabel}
                  </Button>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Comparison Matrix */}
      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Proposed Scope Comparison"
              title="Compare discussion tiers"
              description="Final feature inclusions per plan are confirmed during proposal scoping."
            />
          </Reveal>

          <Reveal delay={0.08}>
            <div className="card-elevated mt-10 overflow-hidden rounded-3xl">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-[#0d1b3e] text-white">
                      <th className="px-5 py-4 text-xs font-bold tracking-wider uppercase">
                        Capability
                      </th>
                      <th className="px-5 py-4 text-xs font-bold tracking-wider uppercase">
                        Starter
                      </th>
                      <th className="px-5 py-4 text-xs font-bold tracking-wider text-cyan-300 uppercase">
                        Professional
                      </th>
                      <th className="px-5 py-4 text-xs font-bold tracking-wider uppercase">
                        Enterprise
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pricingComparisonRows.map((row) => (
                      <tr key={row.capability}>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {row.capability}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.category}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {row.starter}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-bold text-blue-700 dark:text-cyan-300">
                          {row.professional}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {row.enterprise}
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

      {/* Implementation & School Size Considerations */}
      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                title: 'School Size Considerations',
                desc: 'Quotes typically account for active student strength, number of Academic Sets, and staff onboarding needs.',
                Icon: Users,
              },
              {
                title: 'Rollout & Data Onboarding',
                desc: 'Plan Academic Year setup, Class/Section creation, approved student imports, and Teacher/Parent mobile login provisioning.',
                Icon: Layers,
              },
              {
                title: 'Support & Terms',
                desc: 'Support channels, response timelines, and commercial terms are documented clearly in each custom proposal.',
                Icon: ShieldCheck,
              },
            ].map((item) => (
              <div key={item.title} className="card-elevated rounded-2xl p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
                  <item.Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <SectionHeader eyebrow="Pricing & Scope FAQ" title="Common questions" />
          <div className="mt-10">
            <FaqAccordion items={pricingFaqs} />
          </div>
        </div>
      </section>

      <CtaBanner
        title="Ready for a tailored school quote?"
        description="Share your student count and preferred modules so we can prepare a realistic proposal aligned with confirmed capabilities."
        primaryLabel="Request a Quote"
        primaryTo="/contact?type=sales"
        secondaryLabel="Book a Live Demo"
        secondaryTo="/live-demo"
      />
    </>
  );
}
