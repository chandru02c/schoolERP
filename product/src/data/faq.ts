import type { FaqItem } from '@/types';

export const faqItems: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Platform',
    question: 'What portals and mobile apps are included in One-organization School ERP?',
    answer:
      'The active platform consists of an Admin Web Portal, a Teacher Web Portal, and a single unified React Native / Expo mobile application serving both Teacher and Parent experiences through role-based login.',
  },
  {
    id: 'faq-2',
    category: 'Academic Year',
    question: 'Why is Academic Year Management central to One-organization?',
    answer:
      'Every academic cycle starts with an Academic Year. Administrators group Classes and Sections into Academic Sets, enroll students, assign Class Teachers and Subject Teachers, build timetables, and manage calendars inside that year. Attendance, exams, marks, report cards, and year-end student promotions all follow this single connected structure.',
  },
  {
    id: 'faq-3',
    category: 'Academic Year',
    question: 'How does the difference between Class Teacher and Subject Teacher work?',
    answer:
      'A teacher can be assigned as a Class Teacher for a specific class/section and as a Subject Teacher for additional classes. On the Teacher Web Portal, attendance marking is restricted to Class Teacher sets, while exam marks entry enforces per-subject teacher assignments across both Web and Mobile (unassigned subjects appear as locked read-only views).',
  },
  {
    id: 'faq-4',
    category: 'Mobile Apps',
    question: 'Can a parent view multiple children using one login?',
    answer:
      'Yes. Administrators link multiple enrolled student IDs to a single Parent mobile account. After signing in once, parents switch between their children directly from the mobile app — updating the dashboard, attendance summary, timetable, exam results, report cards, and fee status for the selected child.',
  },
  {
    id: 'faq-5',
    category: 'Mobile Apps',
    question: 'Are Teacher and Parent apps separate downloads, and are store links live?',
    answer:
      'They are delivered inside one unified mobile application with role-based sign-in for Teachers and Parents. Public Google Play and Apple App Store listings are not published in this repository yet, so store links will be added once verified.',
  },
  {
    id: 'faq-6',
    category: 'Platform',
    question: 'Does One-organization include online fee payment checkout?',
    answer:
      'Not currently. Fees Management supports itemized class fee structures, individual discounts/overrides, manual payment recording (Cash, UPI, Bank Transfer, Cheque, Card, Online Ref), payment audit trails, receipt slips, printable HTML receipts, and on-demand reminder notifications. Third-party payment gateways such as Razorpay or Stripe are not integrated.',
  },
  {
    id: 'faq-7',
    category: 'Security & Setup',
    question: 'How is school data organized across organizations?',
    answer:
      'One-organization uses an organization-scoped schema powered by org_id across domain tables and organization validation middleware on core services, so each school operates inside its own structured organization environment. We avoid making unverified certification claims and can discuss deployment details during a live demo.',
  },
  {
    id: 'faq-8',
    category: 'Pricing',
    question: 'How is One-organization priced for schools of different sizes?',
    answer:
      'Subscription pricing and contractual packages have not yet been finalized in this product repository. Our Pricing page outlines proposed Starter, Professional, and Enterprise tiers strictly as discussion frameworks — contact our team for a tailored quote.',
  },
  {
    id: 'faq-9',
    category: 'Platform',
    question: 'Are Library, Transport, Assignments, SMS, or WhatsApp currently implemented?',
    answer:
      'No. We believe in transparent product marketing. Library, Transport, Assignments/Study Materials, SMS/WhatsApp gateways, and automated Email notifications are not part of the active implemented feature set at this time.',
  },
  {
    id: 'faq-10',
    category: 'Security & Setup',
    question: 'How do Teachers and Parents receive their mobile login credentials?',
    answer:
      'There is no open self-signup for mobile users. School administrators provision Teacher and Parent accounts directly inside the Admin Web Portal under Mobile Login Management, link parent accounts to the appropriate students, and can reset passwords or toggle account status at any time.',
  },
];
