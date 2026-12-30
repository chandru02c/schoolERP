import type { NavItem } from '@/types';

export const navItems: NavItem[] = [
  { label: 'Home', to: '/' },
  {
    label: 'Modules & Services',
    to: '/modules',
    children: [
      {
        label: 'Academic Year Management',
        description: 'Connect years, classes, students, teachers, and subjects into one annual structure.',
        to: '/modules#academic-year',
        iconName: 'CalendarRange',
      },
      {
        label: 'Core Administration',
        description: 'Admin dashboard, admissions, students, classes, and teacher management.',
        to: '/modules?category=Core+Administration',
        iconName: 'LayoutDashboard',
      },
      {
        label: 'Daily Operations',
        description: 'Morning & afternoon attendance, events, fee tracking, and teacher leave.',
        to: '/modules?category=Daily+Operations',
        iconName: 'CheckSquare',
      },
      {
        label: 'Exams, Marks & Report Cards',
        description: 'Term setup, multi-subject exams, teacher marks entry, and printable report cards.',
        to: '/modules?category=Assessment+%26+Reports',
        iconName: 'Award',
      },
      {
        label: 'Mobile Login & Notifications',
        description: 'Provision Teacher & Parent mobile access and push/in-app notifications.',
        to: '/modules?category=Access+%26+Communication',
        iconName: 'KeyRound',
      },
    ],
  },
  { label: 'Integrations', to: '/integrations' },
  {
    label: 'Website',
    to: '/website',
    children: [
      {
        label: 'Admin Web Portal',
        description: 'Centralized web management interface across every school module.',
        to: '/website#admin-portal',
        iconName: 'ShieldCheck',
      },
      {
        label: 'Teacher Web Portal',
        description: 'Assigned classes, attendance, timetable, exams, marks, and leave.',
        to: '/website#teacher-portal',
        iconName: 'BookOpenCheck',
      },
      {
        label: 'Portal Comparison',
        description: 'Compare responsibilities and access scopes for Admin and Teacher roles.',
        to: '/website#comparison',
        iconName: 'GitCompareArrows',
      },
    ],
  },
  {
    label: 'Mobile Apps',
    to: '/mobile-apps',
    children: [
      {
        label: 'Teacher Mobile App',
        description: 'Switch assigned classes, mark daily attendance, enter marks, and view timetable.',
        to: '/mobile-apps#teacher-app',
        iconName: 'GraduationCap',
      },
      {
        label: 'Parent Mobile App',
        description: 'Switch multiple linked children under one login for attendance, fees, and results.',
        to: '/mobile-apps#parent-app',
        iconName: 'Users',
      },
    ],
  },
  { label: 'Pricing', to: '/pricing' },
  { label: 'Partners', to: '/partners' },
  { label: 'Live Demo', to: '/live-demo' },
  { label: 'Clients', to: '/clients' },
  { label: 'Contact Us', to: '/contact' },
];
