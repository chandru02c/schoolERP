import { Link } from 'react-router-dom';
import { ArrowUpRight, Info } from 'lucide-react';
import { siteConfig } from '@/config/siteConfig';

const footerGroups = [
  {
    heading: 'Platform',
    links: [
      { label: 'Home', to: '/' },
      { label: 'Modules & Services', to: '/modules' },
      { label: 'Academic Year Management', to: '/modules#academic-year' },
      { label: 'Web Portals', to: '/website' },
      { label: 'Mobile Apps', to: '/mobile-apps' },
    ],
  },
  {
    heading: 'Architecture & Evaluation',
    links: [
      { label: 'Integrations', to: '/integrations' },
      { label: 'Pricing (Proposed)', to: '/pricing' },
      { label: 'Live Demo', to: '/live-demo' },
      { label: 'Clients & Use Cases', to: '/clients' },
    ],
  },
  {
    heading: 'Connect',
    links: [
      { label: 'Partners', to: '/partners' },
      { label: 'Contact Us', to: '/contact' },
      { label: 'Sales Inquiry', to: '/contact?type=sales' },
      { label: 'Integration Inquiry', to: '/contact?type=integration' },
    ],
  },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-200 bg-[#08122b] text-slate-300 dark:border-slate-800">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand column */}
          <div className="lg:col-span-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src={siteConfig.logoPath}
                alt={`${siteConfig.productName} logo`}
                className="h-10 w-10 rounded-xl bg-white object-contain p-0.5"
                width={40}
                height={40}
              />
              <div>
                <div className="font-display text-lg font-extrabold text-white">
                  {siteConfig.productName}
                </div>
                <div className="text-xs font-semibold tracking-wider text-cyan-400 uppercase">
                  School ERP Platform
                </div>
              </div>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              One connected School ERP platform bringing Admin Web Portal, Teacher Web Portal,
              Academic Year Management, and unified Teacher &amp; Parent mobile apps together in
              an organization-scoped environment.
            </p>
            <div className="mt-5 flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-relaxed text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
              <span>
                All UI previews on this site are conceptual demonstrations using fictional data.
                Verified business contact details and store links can be configured in{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 text-[11px] text-cyan-200">
                  siteConfig.ts
                </code>
                .
              </span>
            </div>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8 lg:pl-8">
            {footerGroups.map((group) => (
              <div key={group.heading}>
                <h3 className="text-xs font-bold tracking-wider text-white uppercase">
                  {group.heading}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        to={link.to}
                        className="group inline-flex items-center gap-1 text-sm text-slate-400 transition-colors hover:text-cyan-300"
                      >
                        <span>{link.label}</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            © {year} {siteConfig.fullName}. Product marketing site built from verified application
            capabilities.
          </p>
          <p className="text-slate-500">
            No third-party payment gateways, SMS, or WhatsApp integrations claimed.
          </p>
        </div>
      </div>
    </footer>
  );
}
