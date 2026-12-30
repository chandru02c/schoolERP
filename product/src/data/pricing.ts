import type { PricingTier } from '@/types';

/**
 * NOTE: No verified pricing numbers, free trials, or contractual terms exist in
 * the School ERP repository. These tiers represent proposed marketing packages
 * subject to confirmation during sales discussions.
 */
export const pricingTiers: PricingTier[] = [
  {
    id: 'starter',
    name: 'Starter',
    audience: 'Proposed for smaller single-campus schools getting started with digital administration.',
    summary: 'Subject to confirmation — tailored quote based on student strength and portal scope.',
    portalsIncluded: ['Admin Web Portal', 'Teacher Web Portal'],
    highlights: [
      'Core Admissions, Student, Class & Teacher Management',
      'Academic Year Management & Academic Sets',
      'Daily Morning/Afternoon Attendance & Holidays',
      'Manual Fees Tracking & Printable HTML Receipts',
      'Organization-scoped school environment',
    ],
    ctaLabel: 'Request a Quote',
    ctaTo: '/contact?type=sales&plan=starter',
  },
  {
    id: 'professional',
    name: 'Professional',
    audience: 'Proposed for growing K–12 schools connecting administration, teachers, and families.',
    badge: 'Recommended Discussion Tier',
    highlighted: true,
    summary: 'Subject to confirmation — tailored quote covering Web Portals and unified Mobile App rollout.',
    portalsIncluded: ['Admin Web Portal', 'Teacher Web Portal', 'Teacher Mobile App', 'Parent Mobile App'],
    highlights: [
      'Everything discussed in Starter',
      'Examinations, Term Master, Marks Entry & Report Cards',
      'Teacher Class Switching across Web & Mobile',
      'Parent Multi-Child Switching under one login',
      'In-app & Push Notifications (Expo Push Service)',
      'Teacher Leave Management & Event Publishing',
    ],
    ctaLabel: 'Book a Demo & Quote',
    ctaTo: '/live-demo?plan=professional',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'Proposed for larger institutions seeking custom rollout planning and integration discussions.',
    summary: 'Subject to confirmation — custom proposal aligned with institutional requirements.',
    portalsIncluded: ['Admin Web Portal', 'Teacher Web Portal', 'Teacher Mobile App', 'Parent Mobile App'],
    highlights: [
      'Everything discussed in Professional',
      'Onboarding & migration consultation for approved student cohorts',
      'Scoping for custom integration requirements',
      'Dedicated implementation & training plan discussion',
      'Custom deployment & support agreement terms',
    ],
    ctaLabel: 'Contact Sales',
    ctaTo: '/contact?type=sales&plan=enterprise',
  },
];

export interface ComparisonRow {
  capability: string;
  category: string;
  starter: string;
  professional: string;
  enterprise: string;
}

export const pricingComparisonRows: ComparisonRow[] = [
  { capability: 'Admin Web Portal', category: 'Portals', starter: 'Proposed', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Teacher Web Portal', category: 'Portals', starter: 'Proposed', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Unified Teacher & Parent Mobile App', category: 'Portals', starter: 'Optional Discussion', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Academic Year & Academic Sets', category: 'Core ERP', starter: 'Proposed', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Admissions & Student Import', category: 'Core ERP', starter: 'Proposed', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Morning/Afternoon Attendance & Holidays', category: 'Operations', starter: 'Proposed', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Manual Fees Tracking & HTML Receipts', category: 'Operations', starter: 'Proposed', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Teacher Leave Management', category: 'Operations', starter: 'Optional Discussion', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Exams, Marks Entry & Term Report Cards', category: 'Academics', starter: 'Optional Discussion', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Push Notifications (Expo / FCM)', category: 'Communication', starter: 'In-App Scope', professional: 'Proposed', enterprise: 'Proposed' },
  { capability: 'Custom Integration Scoping', category: 'Deployment', starter: 'Not Included', professional: 'On Request', enterprise: 'Discussion Scope' },
  { capability: 'Pricing & Support Terms', category: 'Commercial', starter: 'Contact Sales', professional: 'Contact Sales', enterprise: 'Custom Quote' },
];
