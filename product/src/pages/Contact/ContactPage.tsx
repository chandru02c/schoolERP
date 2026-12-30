import { Building2, Handshake, Headphones, Info, Presentation, Settings2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Reveal } from '@/components/animations/Reveal';
import { ContactForm } from '@/components/forms/ContactForm';
import { PageHero } from '@/components/layout/PageHero';
import { siteConfig } from '@/config/siteConfig';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import type { ContactInquiryPayload } from '@/types';

const inquiryCards = [
  {
    type: 'sales' as const,
    title: 'Sales Inquiry',
    desc: 'Request a custom quote aligned with your school size and desired portals.',
    Icon: Building2,
  },
  {
    type: 'demo' as const,
    title: 'Product Demo Inquiry',
    desc: 'Schedule a live walkthrough of Admin, Teacher, Academic Year, and Mobile workflows.',
    Icon: Presentation,
  },
  {
    type: 'partnership' as const,
    title: 'Partnership Inquiry',
    desc: 'Explore implementation, referral, technology, or educational service collaborations.',
    Icon: Handshake,
  },
  {
    type: 'integration' as const,
    title: 'Integration Requirements',
    desc: 'Discuss payment gateways, SMS/WhatsApp, email, or SSO scoping needs.',
    Icon: Settings2,
  },
  {
    type: 'support' as const,
    title: 'Technical Support Inquiry',
    desc: 'Reach out regarding onboarding, deployment setup, or platform assistance.',
    Icon: Headphones,
  },
];

const validTypes: ContactInquiryPayload['inquiryType'][] = [
  'sales',
  'demo',
  'partnership',
  'support',
  'integration',
];

export default function ContactPage() {
  usePageSeo({
    title: 'Contact Us — Sales, Demo, Partnership & Support',
    description:
      'Contact the One-organization School ERP team for sales quotes, live demos, partnership discussions, integration scoping, or technical support.',
    canonicalPath: '/contact',
  });

  const [searchParams] = useSearchParams();
  const rawType = searchParams.get('type') as ContactInquiryPayload['inquiryType'];
  const defaultType = validTypes.includes(rawType) ? rawType : 'sales';
  const hasContactDetails = Boolean(
    siteConfig.contact.salesEmail ||
      siteConfig.contact.supportEmail ||
      siteConfig.contact.phone ||
      siteConfig.contact.address
  );

  return (
    <>
      <PageHero
        eyebrow="Contact Us"
        title="Start a conversation with our team"
        description="Whether you are evaluating One-organization for your school, requesting a custom quote, or exploring a partnership — tell us what you need."
      />

      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left info column */}
            <div className="space-y-4 lg:col-span-5">
              <Reveal>
                <div className="space-y-3">
                  {inquiryCards.map((card) => (
                    <div
                      key={card.type}
                      className={`card-elevated flex items-start gap-3.5 rounded-2xl p-4 transition-colors ${
                        defaultType === card.type
                          ? 'border-blue-500/60 bg-blue-50/40 dark:border-cyan-400/50 dark:bg-blue-500/10'
                          : ''
                      }`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-cyan-300">
                        <card.Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          {card.title}
                        </h2>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {card.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </Reveal>

              {/* Contact info status box */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <div className="flex items-start gap-2.5">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-400" />
                  {hasContactDetails ? (
                    <div className="space-y-1.5">
                      {siteConfig.contact.salesEmail && (
                        <div>
                          <strong>Sales:</strong> {siteConfig.contact.salesEmail}
                        </div>
                      )}
                      {siteConfig.contact.supportEmail && (
                        <div>
                          <strong>Support:</strong> {siteConfig.contact.supportEmail}
                        </div>
                      )}
                      {siteConfig.contact.phone && (
                        <div>
                          <strong>Phone:</strong> {siteConfig.contact.phone}
                        </div>
                      )}
                      {siteConfig.contact.address && (
                        <div>
                          <strong>Address:</strong> {siteConfig.contact.address}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        Verified Business Contact Info Pending
                      </p>
                      <p className="mt-1">
                        No official phone number, street address, or email IDs were verified inside
                        the existing ERP repository. Configure them via{' '}
                        <code className="rounded bg-slate-200 px-1 py-0.5 dark:bg-slate-800">
                          VITE_SALES_EMAIL
                        </code>
                        ,{' '}
                        <code className="rounded bg-slate-200 px-1 py-0.5 dark:bg-slate-800">
                          VITE_CONTACT_PHONE
                        </code>
                        , and{' '}
                        <code className="rounded bg-slate-200 px-1 py-0.5 dark:bg-slate-800">
                          VITE_BUSINESS_ADDRESS
                        </code>{' '}
                        before publishing.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right form column */}
            <div className="lg:col-span-7">
              <Reveal delay={0.08}>
                <div className="card-elevated rounded-3xl p-6 sm:p-10">
                  <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Send an inquiry
                  </h2>
                  <p className="mt-1.5 mb-6 text-sm text-slate-600 dark:text-slate-300">
                    All fields are validated before submission. Delivery connects cleanly once{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-slate-800">
                      VITE_INQUIRY_ENDPOINT
                    </code>{' '}
                    is configured.
                  </p>
                  <ContactForm defaultInquiryType={defaultType} />
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
