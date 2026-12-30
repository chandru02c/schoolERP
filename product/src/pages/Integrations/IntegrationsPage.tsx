import { ArrowRight, CheckCircle2, Lock, Server, ShieldCheck, XCircle } from 'lucide-react';
import { Reveal } from '@/components/animations/Reveal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { CtaBanner } from '@/components/common/CtaBanner';
import { SectionHeader } from '@/components/common/SectionHeader';
import { PageHero } from '@/components/layout/PageHero';
import { integrationItems } from '@/data/integrations';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { getIcon } from '@/utils/iconMap';

export default function IntegrationsPage() {
  usePageSeo({
    title: 'Integrations & Cloud Architecture',
    description:
      'Transparent overview of One-organization cloud infrastructure (AWS Lambda, API Gateway, PostgreSQL, S3, Cognito), active notification services (Expo Push, FCM), and integrations not currently included.',
    canonicalPath: '/integrations',
  });

  const infra = integrationItems.filter((i) => i.category === 'infrastructure');
  const external = integrationItems.filter((i) => i.category === 'external');
  const notIntegrated = integrationItems.filter((i) => i.category === 'not-integrated');

  return (
    <>
      <PageHero
        eyebrow="Integrations & Connectivity"
        title="Transparent cloud architecture without buzzword claims"
        description="We clearly distinguish between internal AWS infrastructure powering One-organization, active external notification/media services, and third-party gateways that are not currently integrated."
        actions={
          <>
            <Button to="/contact?type=integration" variant="primary" size="lg">
              Discuss Integration Needs
            </Button>
            <Button to="/live-demo" variant="outline" size="lg">
              Request Technical Walkthrough
            </Button>
          </>
        }
      />

      {/* Architecture Flow Diagram */}
      <section className="border-b border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              eyebrow="System Architecture Overview"
              title="How web portals, mobile apps, APIs, and storage connect"
              description="Simplified logical flow verified directly from the One-organization codebase."
            />
          </Reveal>

          <Reveal delay={0.08}>
            <div className="bg-navy-mesh mt-10 rounded-3xl p-6 text-white shadow-2xl sm:p-10">
              <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-4">
                {[
                  {
                    step: '1. Client Apps',
                    title: 'Web & Mobile',
                    items: ['Admin Web (React)', 'Teacher Web (React)', 'Unified Mobile (Expo)'],
                    color: 'from-cyan-500/25 to-blue-500/20 border-cyan-400/40',
                  },
                  {
                    step: '2. Auth & API',
                    title: 'Gateway & Access',
                    items: ['Amazon Cognito (Web)', 'Mobile Admin Credentials', 'Amazon API Gateway'],
                    color: 'from-blue-500/25 to-indigo-500/20 border-blue-400/40',
                  },
                  {
                    step: '3. Compute',
                    title: 'Serverless Logic',
                    items: ['AWS Lambda (Node.js 22.x)', 'org_id Validation', 'Notification Dispatcher'],
                    color: 'from-indigo-500/25 to-blue-600/20 border-indigo-400/40',
                  },
                  {
                    step: '4. Data & Delivery',
                    title: 'Storage & Push',
                    items: ['PostgreSQL (school schema)', 'Amazon S3 Presigned PUT', 'Expo Push / FCM'],
                    color: 'from-teal-500/25 to-cyan-500/20 border-teal-400/40',
                  },
                ].map((col, idx) => (
                  <div key={col.title} className="relative flex flex-col">
                    <div className={`flex-1 rounded-2xl border bg-gradient-to-br p-5 ${col.color}`}>
                      <div className="text-[11px] font-bold tracking-wider text-cyan-300 uppercase">
                        {col.step}
                      </div>
                      <h3 className="mt-1 text-lg font-bold text-white">{col.title}</h3>
                      <ul className="mt-4 space-y-2 text-xs text-slate-200">
                        {col.items.map((it) => (
                          <li key={it} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" aria-hidden="true" />
                            <span>{it}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {idx < 3 && (
                      <ArrowRight
                        className="absolute top-1/2 -right-3 hidden h-5 w-5 -translate-y-1/2 text-cyan-300 md:block"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Active External Services */}
      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              align="left"
              eyebrow="Active Connected Services"
              title="External notification & media capabilities"
              description="These external services are wired and actively referenced inside the One-organization application."
            />
          </Reveal>
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {external.map((item) => {
              const Icon = getIcon(item.iconName);
              return (
                <div key={item.id} className="card-elevated flex h-full flex-col rounded-2xl p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <Badge tone="green">{item.status}</Badge>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                    {item.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.summary}
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {item.details.map((d) => (
                      <li key={d} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500"
                          aria-hidden="true"
                        />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Core Infrastructure (Explicitly labeled as Infrastructure, NOT marketplace integrations) */}
      <section className="border-y border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              align="left"
              eyebrow="Internal Technical Infrastructure"
              title="Cloud foundation powering One-organization"
              description="Listed transparently as internal platform infrastructure rather than plug-in third-party marketplace integrations."
            />
          </Reveal>
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {infra.map((item) => {
              const Icon = getIcon(item.iconName);
              return (
                <div key={item.id} className="card-elevated rounded-2xl p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <Badge tone="blue">{item.status}</Badge>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                    {item.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.summary}
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {item.details.map((d) => (
                      <li key={d} className="flex items-start gap-2">
                        <Server
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500"
                          aria-hidden="true"
                        />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Organization & Security Overview */}
      <section className="py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="card-elevated rounded-3xl p-7">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">
                Organization-Scoped Data Design
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                One-organization is designed to organize school operations within a structured,
                organization-specific environment using <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-slate-800">org_id</code> across
                domain tables and organization validation middleware on core services. We do not
                advertise external compliance certifications or unverified guarantees.
              </p>
            </div>
            <div className="card-elevated rounded-3xl p-7">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white">
                File Storage &amp; Access Flow
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Uploads for admission documents, teacher documents, organization branding, event
                banners, and fee receipt slips use direct client-to-S3 presigned PUT URLs (5-minute
                expiry), keeping binary transfers off serverless application handlers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Not Currently Integrated */}
      <section className="border-t border-slate-200/70 bg-[var(--surface-subtle)] py-16 lg:py-20 dark:border-slate-800/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <SectionHeader
              align="left"
              eyebrow="Clear Expectations"
              title="Not currently integrated"
              description="The third-party systems below are NOT connected in the current implementation. Contact our team if your institution requires custom integration scoping."
            />
          </Reveal>
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {notIntegrated.map((item) => {
              const Icon = getIcon(item.iconName);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-5 dark:border-slate-700 dark:bg-slate-900/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="h-5 w-5 text-slate-400" aria-hidden="true" />
                    <Badge tone="slate">{item.status}</Badge>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.summary}
                  </p>
                  <ul className="mt-3 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.details.map((d) => (
                      <li key={d} className="flex items-start gap-1.5">
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <CtaBanner
        title="Have specific integration requirements?"
        description="Tell us what payment, messaging, or SSO tools your institution uses so we can discuss realistic scoping and rollout options."
        primaryLabel="Contact for Integrations"
        primaryTo="/contact?type=integration"
        secondaryLabel="Book a Live Demo"
        secondaryTo="/live-demo"
      />
    </>
  );
}
