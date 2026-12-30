export type ModuleCategory =
  | 'Core Administration'
  | 'Academic Planning'
  | 'Daily Operations'
  | 'Assessment & Reports'
  | 'Access & Communication';

export interface ModuleItem {
  id: string;
  slug: string;
  number: string;
  title: string;
  shortTitle: string;
  category: ModuleCategory;
  iconName: string;
  summary: string;
  description: string;
  highlights: string[];
  benefits: string[];
  availableOn: ('Admin Web' | 'Teacher Web' | 'Teacher Mobile' | 'Parent Mobile')[];
  relatedSlugs: string[];
  featured?: boolean;
  caveat?: string;
}

export interface NavDropdownItem {
  label: string;
  description: string;
  to: string;
  iconName: string;
}

export interface NavItem {
  label: string;
  to: string;
  children?: NavDropdownItem[];
}

export interface FaqItem {
  id: string;
  category: 'Platform' | 'Academic Year' | 'Mobile Apps' | 'Pricing' | 'Security & Setup';
  question: string;
  answer: string;
}

export interface IntegrationItem {
  id: string;
  name: string;
  category: 'infrastructure' | 'external' | 'not-integrated';
  status: 'Active Infrastructure' | 'Active Service' | 'URL Field Supported' | 'Not Integrated';
  summary: string;
  details: string[];
  iconName: string;
}

export interface PricingTier {
  id: string;
  name: string;
  audience: string;
  badge?: string;
  highlighted?: boolean;
  summary: string;
  portalsIncluded: string[];
  highlights: string[];
  ctaLabel: string;
  ctaTo: string;
}

export interface DemoInquiryPayload {
  fullName: string;
  schoolName: string;
  email: string;
  phone: string;
  schoolLocation: string;
  studentCount: string;
  interestedModules: string[];
  preferredDemoDate: string;
  additionalRequirements: string;
}

export interface ContactInquiryPayload {
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  inquiryType: 'sales' | 'demo' | 'partnership' | 'support' | 'integration';
  message: string;
}

export interface PartnerInquiryPayload {
  fullName: string;
  organization: string;
  email: string;
  phone: string;
  partnerType: 'Implementation' | 'Technology' | 'Referral' | 'Educational Services';
  region: string;
  message: string;
}

export interface SubmissionResult {
  status: 'delivered' | 'not-configured' | 'error';
  message: string;
}
