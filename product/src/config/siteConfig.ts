/**
 * Central site configuration for One-organization School ERP product website.
 *
 * IMPORTANT: Business contact information, production domain, social links,
 * app store listings, and backend inquiry endpoints were not present in the
 * existing School ERP repository. Configure them here (or via VITE_* env vars)
 * once verified before publishing to production.
 */
export const siteConfig = {
  productName: 'One-organization',
  fullName: 'One-organization School ERP',
  tagline: 'One Smart Platform for Complete School Management',
  logoPath: '/images/one-org-logo.png',
  // Set via VITE_SITE_URL once production domain is finalized
  productionUrl: import.meta.env.VITE_SITE_URL || '',
  // Optional verified inquiry API endpoint (leave blank to avoid fake submissions)
  inquiryEndpoint: import.meta.env.VITE_INQUIRY_ENDPOINT || '',
  // Verified contact details — leave empty until confirmed by business owner
  contact: {
    salesEmail: import.meta.env.VITE_SALES_EMAIL || '',
    supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || '',
    phone: import.meta.env.VITE_CONTACT_PHONE || '',
    address: import.meta.env.VITE_BUSINESS_ADDRESS || '',
    businessHours: '',
  },
  // Verified mobile store URLs — leave empty until store listings are published
  mobileStores: {
    googlePlayUrl: '',
    appStoreUrl: '',
  },
  // Status indicators for transparency
  isStorePublished: false,
  hasVerifiedPricing: false,
  hasVerifiedClients: false,
} as const;
