import type { IntegrationItem } from '@/types';

export const integrationItems: IntegrationItem[] = [
  // Internal technical infrastructure (transparently labeled as infrastructure, not third-party marketplaces)
  {
    id: 'aws-lambda',
    name: 'AWS Lambda & API Gateway',
    category: 'infrastructure',
    status: 'Active Infrastructure',
    summary: 'Serverless backend execution layer powering core ERP APIs across admissions, academics, attendance, fees, events, and notifications.',
    details: [
      'Modular Node.js 22.x serverless functions grouped by ERP domain',
      'REST-style routing through Amazon API Gateway with CORS support',
      'Organization validation middleware guarding core academic and operational functions',
    ],
    iconName: 'Server',
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL Relational Database',
    category: 'infrastructure',
    status: 'Active Infrastructure',
    summary: 'Structured relational schema storing organizations, academic years, academic sets, students, teachers, attendance, fees, exams, and notifications.',
    details: [
      'Dedicated school schema with org_id scoping across domain tables',
      'Transactional stored procedures and SQL functions for data integrity',
      'Audit trail tables for admission status transitions and fee payments',
    ],
    iconName: 'Database',
  },
  {
    id: 'aws-cognito',
    name: 'Amazon Cognito (Web Portal Auth)',
    category: 'infrastructure',
    status: 'Active Infrastructure',
    summary: 'Powers Admin Web Portal and Teacher Web Portal sign-in via OAuth2 Authorization Code + PKCE hosted authentication.',
    details: [
      'Used for Web Portal login (Admin and Teacher accounts)',
      'Validates user status and role against school teacher records',
      'Separate from mobile app admin-provisioned credential flow',
    ],
    iconName: 'ShieldCheck',
  },
  {
    id: 'aws-s3',
    name: 'Amazon S3 Presigned Storage',
    category: 'infrastructure',
    status: 'Active Infrastructure',
    summary: 'Direct, time-limited presigned URL uploads for school branding, event banners, documents, and fee payment receipt slips.',
    details: [
      'Supports admission documents, teacher documents, and organization logos/images',
      'Event image uploads (up to 3 images per event, JPG/JPEG/PNG/WEBP)',
      'Fee receipt slip uploads and parent profile image references',
    ],
    iconName: 'HardDrive',
  },
  {
    id: 'aws-ssm',
    name: 'AWS Systems Manager Parameter Store',
    category: 'infrastructure',
    status: 'Active Infrastructure',
    summary: 'Centralized runtime configuration retrieval for backend database connections without embedding credentials in source files.',
    details: [
      'Decrypts environment configuration dynamically at runtime',
      'Keeps environment-specific parameters decoupled from frontend builds',
    ],
    iconName: 'Lock',
  },
  // External / active connected services
  {
    id: 'expo-push',
    name: 'Expo Push Notification Service',
    category: 'external',
    status: 'Active Service',
    summary: 'Delivers real-time mobile push notifications to Teacher and Parent devices registered inside One-organization.',
    details: [
      'Automated device token registration on login and token refresh',
      'Triggers for student absences, teacher leave decisions, exam results, report cards, fee payments, and reminders',
      'Tap deep-linking routes users straight to the relevant screen (and auto-switches child for parents)',
    ],
    iconName: 'BellRing',
  },
  {
    id: 'fcm',
    name: 'Firebase Cloud Messaging (FCM)',
    category: 'external',
    status: 'Active Service',
    summary: 'Supported directly by the backend notification dispatcher alongside Expo Push for Android notification delivery.',
    details: [
      'Backend supports FCM HTTP v1 (and legacy fallback) when configured',
      'Marks invalid or expired device tokens automatically',
    ],
    iconName: 'Smartphone',
  },
  {
    id: 'youtube-events',
    name: 'YouTube Video Links (Events)',
    category: 'external',
    status: 'URL Field Supported',
    summary: 'Event records support attaching a YouTube video URL alongside uploaded banner images to share highlights with families.',
    details: [
      'Maximum 1 YouTube link per published school event',
      'Displayed as structured event media without requiring video hosting inside S3',
    ],
    iconName: 'PlayCircle',
  },
  // Not currently integrated — full honesty!
  {
    id: 'payment-gateways',
    name: 'Online Payment Gateways',
    category: 'not-integrated',
    status: 'Not Integrated',
    summary: 'Checkout gateways (e.g., Razorpay, Stripe, PayPal) are not currently integrated. Fees are recorded and tracked manually.',
    details: [
      'Current system logs payment mode metadata (Cash, UPI, Bank Transfer, Cheque, Card, Online Ref)',
      'Available to scope as a custom integration project if required',
    ],
    iconName: 'CreditCard',
  },
  {
    id: 'sms-whatsapp',
    name: 'SMS & WhatsApp Providers',
    category: 'not-integrated',
    status: 'Not Integrated',
    summary: 'No third-party SMS or WhatsApp messaging gateway (e.g., Twilio, Meta WhatsApp API) is currently connected.',
    details: [
      'Current alerts use In-App Notifications and Mobile Push Notifications',
      'Contact our team to discuss messaging gateway requirements',
    ],
    iconName: 'MessageSquare',
  },
  {
    id: 'email-service',
    name: 'Transactional Email Providers',
    category: 'not-integrated',
    status: 'Not Integrated',
    summary: 'Email delivery services (e.g., Amazon SES, SendGrid, SMTP) are not connected in the active codebase.',
    details: [
      'Password resets for mobile users are currently handled by administrators in the portal',
      'Future email integration can be discussed based on school needs',
    ],
    iconName: 'Mail',
  },
  {
    id: 'google-workspace',
    name: 'Google Workspace / External SSO',
    category: 'not-integrated',
    status: 'Not Integrated',
    summary: 'Google Workspace Classroom/Drive sync and third-party SSO beyond AWS Cognito are not currently implemented.',
    details: [
      'Web authentication uses Amazon Cognito Hosted UI (OAuth2/PKCE)',
      'Share institutional SSO needs during a technical discovery call',
    ],
    iconName: 'Globe',
  },
];
