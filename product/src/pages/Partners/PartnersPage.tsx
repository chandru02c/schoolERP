import { BookOpen, CheckCircle2, Code2, Handshake, Info, Share2 } from 'lucide-react';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { SectionHeader } from '@/components/common/SectionHeader';
import { PartnerInquiryForm } from '@/components/forms/PartnerInquiryForm';
import { PageHero } from '@/components/layout/PageHero';
import { usePageSeo } from '@/hooks/useDocumentTitle';

const partnerTracks = [
  {
    title: 'Implementation Partners',
    desc: 'Consultants and rollout specialists interested in helping schools configure Academic Years, class masters, approved student imports, and mobile login onboarding.',
    Icon: Handshake,
  },
  {
    title: 'Technology Partners',
    desc: 'Software teams exploring custom extensions or complementary tools such as payment gateways, messaging providers, or identity connectors.',
    Icon: Code2,
  },
  {
    title: 'Referral Partners',
    desc: 'Advisors and education networks introducing One-organization School ERP to schools modernizing manual administration.',
    Icon: Share2,
  },
  {
    title: 'Educational Service Partners',
    desc: 'Academic training providers and school service organizations looking to collaborate on campus adoption and teacher readiness.',
    Icon: BookOpen,
  },
];

export default function PartnersPage() {
  usePageSeo({
    title: 'Partners — Explore Collaboration Opportunities',
    description:
      'Explore potential Implementation, Technology, Referral, and Educational Service partnership opportunities with One-organization School ERP.',
    canonicalPath: '/partners',
  });

  return (
    <>
      <PageHero
        eyebrow="Partnership Opportunities"
        title="Partner with One-organization to support modern schools"
        description="We invite implementation specialists, technology teams, advisors, and educational service providers to start a conversation about potential collaboration."
      >
        <div className="mx-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-blue-200/80 bg-white/90 p-4 text-left text-xs leading-relaxed text-slate-700 shadow-sm dark:border-slate-700 dark:bg-[#0d1b3e]/90 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-400" aria-hidden="true" />
          <span>
            <strong>Transparency Note:</strong> No formal partner program or named third-party
            partnerships are currently verified in this repository. This page serves as an open
            invitation to explore collaboration opportunities.
          </span>
        </div>
      </PageHero>

      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="Collaboration Tracks"
              title="Ways to work together"
              description="Four potential partnership tracks tailored around school software adoption and institutional value."
            />
          </Reveal>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {partnerTracks.map((track, idx) => (
              <Reveal key={track.title} delay={idx * 0.06}>
                <div className="card-elevated flex h-full flex-col rounded-2xl p-6">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
                    <track.Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                    {track.title}
                  </h2>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {track.desc}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Badge tone="cyan" className="mb-3">
                How Partnerships Work
              </Badge>
              <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white">
                Simple four-step conversation
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Because we value honest commitments, every partnership discussion starts with
                mutual alignment on capabilities and school expectations.
              </p>

              <ol className="mt-6 space-y-4">
                {[
                  {
                    step: '01',
                    title: 'Share your interest',
                    desc: 'Submit your organization details, target region, and preferred track.',
                  },
                  {
                    step: '02',
                    title: 'Product & scope walkthrough',
                    desc: 'Review verified ERP modules, portals, and technical boundaries together.',
                  },
                  {
                    step: '03',
                    title: 'Define collaboration model',
                    desc: 'Agree on responsibilities for onboarding, referrals, or integration work.',
                  },
                  {
                    step: '04',
                    title: 'Launch joint school pilot',
                    desc: 'Align around a clear rollout plan before formalizing ongoing terms.',
                  },
                ].map((s) => (
                  <li key={s.step} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white">
                      {s.step}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {s.title}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">{s.desc}</div>
                    </div>
                  </li>
                ))}
              </ol>

              <ul className="mt-6 space-y-2 border-t border-slate-200 pt-5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Clear product scope without exaggerated promises
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Direct visibility into Web, Mobile &amp; Academic Year workflows
                </li>
              </ul>
            </div>

            <div className="card-elevated rounded-3xl p-6 sm:p-8 lg:col-span-7">
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Partner Inquiry Form
              </h3>
              <p className="mt-1 mb-6 text-xs text-slate-500 dark:text-slate-400">
                Validated client-side. Live delivery requires configuring{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">
                  VITE_INQUIRY_ENDPOINT
                </code>
                .
              </p>
              <PartnerInquiryForm />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
