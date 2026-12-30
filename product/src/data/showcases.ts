/**
 * 100% FICTIONAL conceptual demonstration data used ONLY for interactive
 * marketing UI previews. Never connected to any production database or API.
 */

export interface AcademicYearStep {
  id: string;
  step: number;
  title: string;
  shortLabel: string;
  actor: 'Admin' | 'Admin & System' | 'Teacher' | 'Parent & Student';
  description: string;
  connects: string[];
  exampleDetail: string;
  iconName: string;
}

export const academicYearWorkflowSteps: AcademicYearStep[] = [
  {
    id: 'create-year',
    step: 1,
    title: 'Create & Activate Academic Year',
    shortLabel: 'Academic Year',
    actor: 'Admin',
    description: 'Set the school’s annual timeline (e.g., 2026–27) with lifecycle states: Upcoming, Active, Inactive, or Closed.',
    connects: ['Classes', 'Calendar', 'Fees', 'Exams'],
    exampleDetail: 'Active Year: 2026–27 • Default context across Admin, Teacher & Mobile portals',
    iconName: 'CalendarRange',
  },
  {
    id: 'academic-sets',
    step: 2,
    title: 'Organize Classes into Academic Sets',
    shortLabel: 'Academic Sets',
    actor: 'Admin',
    description: 'Combine Year + Class + Section + Room + Capacity into structured cohorts ready for enrollments and teaching.',
    connects: ['Class Master', 'Sections', 'Capacity'],
    exampleDetail: 'Set: Class 5 • Section A • Room 204 • Capacity 35',
    iconName: 'Layers',
  },
  {
    id: 'enroll-students',
    step: 3,
    title: 'Map & Enroll Students',
    shortLabel: 'Students',
    actor: 'Admin',
    description: 'Import approved admissions or promote prior cohorts, assigning students and roll numbers into their yearly Academic Set.',
    connects: ['Admissions', 'Roll Numbers', 'Parent Links'],
    exampleDetail: 'Batch Enrolled: 32 students • Roll #01–#32 • Linked to Parent mobile accounts',
    iconName: 'GraduationCap',
  },
  {
    id: 'class-teacher',
    step: 4,
    title: 'Assign Class Teacher',
    shortLabel: 'Class Teacher',
    actor: 'Admin',
    description: 'Designate one responsible Class Teacher per Academic Set — granting homeroom visibility and attendance marking rights.',
    connects: ['Attendance Marking', 'Class Roster', 'Report Cards'],
    exampleDetail: 'Class 5A → Ms. Meera Krishnan (Class Teacher • Attendance Enabled)',
    iconName: 'UserCheck',
  },
  {
    id: 'subject-teacher',
    step: 5,
    title: 'Assign Subject Teachers & Subjects',
    shortLabel: 'Subjects',
    actor: 'Admin',
    description: 'Map Main and Co-Scholastic subjects to qualified Subject Teachers with weekly period counts across multiple classes.',
    connects: ['Timetable', 'Exam Config', 'Marks Entry'],
    exampleDetail: 'Mathematics → 6B (5 periods/wk) & 7A (5 periods/wk) • Science → 5A',
    iconName: 'BookOpenCheck',
  },
  {
    id: 'teacher-access',
    step: 6,
    title: 'Teachers Switch Assigned Classes',
    shortLabel: 'Teacher Access',
    actor: 'Teacher',
    description: 'Assigned classes automatically surface inside the Teacher Web Portal and Mobile App with accurate role-based controls.',
    connects: ['Attendance', 'Timetable', 'Subject Marks'],
    exampleDetail: 'Ms. Meera switches between 5A (CT), 6B (Math), and 7A (Math)',
    iconName: 'Repeat2',
  },
  {
    id: 'daily-academic',
    step: 7,
    title: 'Run Attendance, Exams & Marks',
    shortLabel: 'Exams & Marks',
    actor: 'Teacher',
    description: 'Morning/Afternoon attendance, scheduled terms, multi-subject exams, and teacher marks entry follow the active year structure.',
    connects: ['Holidays', 'Terms', 'Grading Scales'],
    exampleDetail: 'Term 1 Mid-Term • Main & Co-Scholastic subjects • Save Draft → Publish',
    iconName: 'FileSpreadsheet',
  },
  {
    id: 'report-parent',
    step: 8,
    title: 'Publish Report Cards to Families',
    shortLabel: 'Report Cards',
    actor: 'Parent & Student',
    description: 'Generate term report cards combining marks and attendance; publish once approved so parents view them immediately in the app.',
    connects: ['Push Alerts', 'Parent Mobile App', 'Promotion Ready'],
    exampleDetail: 'Published Term 1 Card • Instant Parent Mobile preview & print-ready HTML',
    iconName: 'Award',
  },
];

export interface DemoTeacherClass {
  id: string;
  label: string;
  section: string;
  role: 'Class Teacher' | 'Subject Teacher';
  subject: string;
  room: string;
  studentCount: number;
  attendanceToday: { present: number; absent: number; session: string } | null;
  canMarkAttendance: boolean;
  canEnterMarks: boolean;
  nextPeriod: string;
  recentActivity: string;
  sampleStudents: { roll: string; name: string; status: 'Present' | 'Absent'; avg: string }[];
}

export const demoTeacherProfile = {
  name: 'Ms. Meera Krishnan',
  employeeCode: 'TCH-014',
  department: 'Mathematics & Primary Science',
  academicYear: '2026–27',
};

export const demoTeacherClasses: DemoTeacherClass[] = [
  {
    id: '5a',
    label: 'Class 5A',
    section: 'Section A',
    role: 'Class Teacher',
    subject: 'Class Homeroom & Mathematics',
    room: 'Room 204',
    studentCount: 32,
    attendanceToday: { present: 30, absent: 2, session: 'Morning & Afternoon' },
    canMarkAttendance: true,
    canEnterMarks: true,
    nextPeriod: 'Period 2 • 09:45 AM (Mathematics)',
    recentActivity: 'Morning attendance saved • 2 absences alerted to linked parents',
    sampleStudents: [
      { roll: '01', name: 'Aarav Kulkarni', status: 'Present', avg: '91%' },
      { roll: '02', name: 'Diya Menon', status: 'Present', avg: '95%' },
      { roll: '03', name: 'Kabir Deshmukh', status: 'Absent', avg: '84%' },
      { roll: '04', name: 'Ananya Rao', status: 'Present', avg: '89%' },
    ],
  },
  {
    id: '6b',
    label: 'Class 6B',
    section: 'Section B',
    role: 'Subject Teacher',
    subject: 'Mathematics',
    room: 'Room 302',
    studentCount: 29,
    attendanceToday: null,
    canMarkAttendance: false,
    canEnterMarks: true,
    nextPeriod: 'Period 4 • 11:30 AM (Mathematics)',
    recentActivity: 'Unit Test 1 Mathematics marks saved as draft (29/29 entered)',
    sampleStudents: [
      { roll: '05', name: 'Rohan Joshi', status: 'Present', avg: '88%' },
      { roll: '06', name: 'Ishita Verma', status: 'Present', avg: '92%' },
      { roll: '07', name: 'Vikram Shetty', status: 'Present', avg: '79%' },
      { roll: '08', name: 'Saanvi Pillai', status: 'Present', avg: '94%' },
    ],
  },
  {
    id: '7a',
    label: 'Class 7A',
    section: 'Section A',
    role: 'Subject Teacher',
    subject: 'Mathematics',
    room: 'Room 308',
    studentCount: 34,
    attendanceToday: null,
    canMarkAttendance: false,
    canEnterMarks: true,
    nextPeriod: 'Period 6 • 02:10 PM (Mathematics)',
    recentActivity: 'Mid-Term Mathematics mark entry open • Science marked read-only',
    sampleStudents: [
      { roll: '11', name: 'Pranav Iyer', status: 'Present', avg: '86%' },
      { roll: '12', name: 'Kavya Bhat', status: 'Present', avg: '96%' },
      { roll: '13', name: 'Arjun Patel', status: 'Absent', avg: '81%' },
      { roll: '14', name: 'Nisha Thomas', status: 'Present', avg: '90%' },
    ],
  },
];

export interface DemoParentChild {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  className: string;
  rollNo: string;
  attendancePercent: string;
  presentDays: number;
  totalDays: number;
  todayMorning: 'Present' | 'Absent';
  todayAfternoon: 'Present' | 'Absent';
  feeStatus: 'Paid' | 'Partial' | 'Pending';
  feeSummary: { total: string; paid: string; balance: string };
  latestExam: { title: string; percentage: string; grade: string; subjects: { name: string; score: string; grade: string }[] };
  timetableToday: { period: string; time: string; subject: string; teacher: string }[];
  upcomingEvent: { date: string; title: string; type: string };
}

export const demoParentAccount = {
  parentName: 'Mr. Arvind & Mrs. Priya Nair',
  loginId: 'Single Linked Parent Account',
  academicYear: '2026–27',
};

export const demoParentChildren: DemoParentChild[] = [
  {
    id: 'child-1',
    name: 'Reyansh Nair',
    initials: 'RN',
    avatarColor: 'from-blue-600 to-cyan-500',
    className: 'Class 3A',
    rollNo: '08',
    attendancePercent: '96.4%',
    presentDays: 54,
    totalDays: 56,
    todayMorning: 'Present',
    todayAfternoon: 'Present',
    feeStatus: 'Paid',
    feeSummary: { total: '₹32,000', paid: '₹32,000', balance: '₹0' },
    latestExam: {
      title: 'Term 1 Assessment (Published)',
      percentage: '92.0%',
      grade: 'A+',
      subjects: [
        { name: 'English', score: '94 / 100', grade: 'A+' },
        { name: 'Mathematics', score: '92 / 100', grade: 'A+' },
        { name: 'EVS', score: '90 / 100', grade: 'A+' },
      ],
    },
    timetableToday: [
      { period: 'P1', time: '09:00 AM', subject: 'English', teacher: 'Ms. Latha S.' },
      { period: 'P2', time: '09:45 AM', subject: 'Mathematics', teacher: 'Mr. Vivek P.' },
      { period: 'P3', time: '10:30 AM', subject: 'Art (Co-Scholastic)', teacher: 'Ms. Rekha M.' },
    ],
    upcomingEvent: { date: '18 Jan', title: 'Primary Story Reading Day', type: 'School Event' },
  },
  {
    id: 'child-2',
    name: 'Aadhya Nair',
    initials: 'AN',
    avatarColor: 'from-indigo-600 to-blue-500',
    className: 'Class 6B',
    rollNo: '14',
    attendancePercent: '94.6%',
    presentDays: 53,
    totalDays: 56,
    todayMorning: 'Present',
    todayAfternoon: 'Present',
    feeStatus: 'Partial',
    feeSummary: { total: '₹41,500', paid: '₹28,000', balance: '₹13,500' },
    latestExam: {
      title: 'Mid-Term Exam (Published)',
      percentage: '88.7%',
      grade: 'A',
      subjects: [
        { name: 'Mathematics', score: '89 / 100', grade: 'A' },
        { name: 'Science', score: '91 / 100', grade: 'A+' },
        { name: 'Social Studies', score: '86 / 100', grade: 'A' },
      ],
    },
    timetableToday: [
      { period: 'P1', time: '09:00 AM', subject: 'Science', teacher: 'Mr. Deepak R.' },
      { period: 'P2', time: '09:45 AM', subject: 'Mathematics', teacher: 'Ms. Meera K.' },
      { period: 'P3', time: '10:30 AM', subject: 'English', teacher: 'Ms. Sunita G.' },
    ],
    upcomingEvent: { date: '24 Jan', title: 'Middle School Science Fair', type: 'Cultural' },
  },
  {
    id: 'child-3',
    name: 'Devansh Nair',
    initials: 'DN',
    avatarColor: 'from-teal-600 to-cyan-500',
    className: 'Class 9A',
    rollNo: '21',
    attendancePercent: '91.1%',
    presentDays: 51,
    totalDays: 56,
    todayMorning: 'Absent',
    todayAfternoon: 'Present',
    feeStatus: 'Pending',
    feeSummary: { total: '₹48,000', paid: '₹24,000', balance: '₹24,000' },
    latestExam: {
      title: 'Unit Test 2 (Published)',
      percentage: '85.3%',
      grade: 'A',
      subjects: [
        { name: 'Physics', score: '84 / 100', grade: 'A' },
        { name: 'Mathematics', score: '88 / 100', grade: 'A' },
        { name: 'Computer Science', score: '84 / 100', grade: 'A' },
      ],
    },
    timetableToday: [
      { period: 'P1', time: '09:00 AM', subject: 'Physics', teacher: 'Mr. Harish N.' },
      { period: 'P2', time: '09:45 AM', subject: 'Algebra', teacher: 'Ms. Kavitha D.' },
      { period: 'P3', time: '10:30 AM', subject: 'Computer Lab', teacher: 'Mr. Sanjay B.' },
    ],
    upcomingEvent: { date: '02 Feb', title: 'Parent-Teacher Meeting (PTM)', type: 'Meeting' },
  },
];

export interface AdminPortalTab {
  id: string;
  label: string;
  iconName: string;
  headline: string;
  summary: string;
  metrics: { label: string; value: string; note: string }[];
  capabilities: string[];
  rows: { col1: string; col2: string; col3: string; badge: string; tone: 'blue' | 'green' | 'amber' | 'slate' }[];
}

export const adminPortalTabs: AdminPortalTab[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    iconName: 'LayoutDashboard',
    headline: 'School-Wide Snapshot in One Request',
    summary: 'Real-time KPIs, weekly attendance bars, gender breakdown, yearly admissions trend, recent leaves, and upcoming events.',
    metrics: [
      { label: 'Total Students', value: '642', note: 'Illustrative demo count' },
      { label: 'Total Teachers', value: '48', note: 'Active faculty' },
      { label: 'Today Attendance', value: '94.8%', note: 'Morning session' },
      { label: 'Year Admissions', value: '118', note: '2026–27 intake' },
    ],
    capabilities: ['8 consolidated KPI cards', 'Attendance, Gender & Admissions charts', 'Recent Leave & Event widgets'],
    rows: [
      { col1: 'Weekly Attendance Overview', col2: 'Mon–Sat bar chart', col3: 'Live API backed', badge: 'Verified', tone: 'green' },
      { col1: 'Pending Leave Request', col2: 'Casual Leave • 2 days', col3: 'Awaiting review', badge: 'Pending', tone: 'amber' },
      { col1: 'Annual Sports Meet', col2: 'Event • Published', col3: 'Upcoming', badge: 'Published', tone: 'blue' },
    ],
  },
  {
    id: 'admissions',
    label: 'Admissions',
    iconName: 'ClipboardList',
    headline: '9-Status Admission Review Workflow',
    summary: 'Track New, Transfer, and Readmission applications with S3 document uploads, status history audit trail, and safe student import.',
    metrics: [
      { label: 'Under Review', value: '14', note: 'Awaiting verification' },
      { label: 'Docs Pending', value: '6', note: 'Follow-up required' },
      { label: 'Approved Ready', value: '19', note: 'Eligible for import' },
      { label: 'Workflow States', value: '9', note: 'Draft to Approved' },
    ],
    capabilities: ['NEW / TRANSFER / READMISSION types', 'Audit trail status remarks', 'Duplicate-protected Student Import'],
    rows: [
      { col1: 'APP-2026-0142', col2: 'Class 4 • New Admission', col3: 'Docs verified', badge: 'Approved', tone: 'green' },
      { col1: 'APP-2026-0143', col2: 'Class 7 • Transfer', col3: 'TC pending', badge: 'Doc Pending', tone: 'amber' },
      { col1: 'APP-2026-0144', col2: 'Class 1 • New Admission', col3: 'Submitted today', badge: 'Under Review', tone: 'blue' },
    ],
  },
  {
    id: 'students',
    label: 'Students',
    iconName: 'GraduationCap',
    headline: 'Single-Source-of-Truth Student Master',
    summary: 'Links live to each student’s admission record without duplicating parent details; organize lifecycle statuses cleanly.',
    metrics: [
      { label: 'Active Students', value: '642', note: 'Enrolled 2026–27' },
      { label: 'Imported Batch', value: '118', note: 'From approved apps' },
      { label: 'Profile Tabs', value: '5', note: 'Academic to Docs' },
      { label: 'Statuses', value: '6', note: 'Active to Alumni' },
    ],
    capabilities: ['Academic, Personal, Parent, Address & Docs tabs', 'EMIS & Registration numbers', 'Single & batch import'],
    rows: [
      { col1: 'STU-0412 • Diya Menon', col2: 'Class 5A • Roll 02', col3: 'Parent linked', badge: 'Active', tone: 'green' },
      { col1: 'STU-0413 • Rohan Joshi', col2: 'Class 6B • Roll 05', col3: 'Parent linked', badge: 'Active', tone: 'green' },
      { col1: 'STU-0198 • Tanvi Rao', col2: 'Batch 2025–26', col3: 'Completed cycle', badge: 'Alumni', tone: 'slate' },
    ],
  },
  {
    id: 'teachers',
    label: 'Teachers',
    iconName: 'UserCheck',
    headline: '7-Section Faculty Profiles & Roles',
    summary: 'Manage personal, academic, employment, payroll/bank reference fields, leave balances, and Admin/Teacher system access.',
    metrics: [
      { label: 'Total Faculty', value: '48', note: '44 Teachers, 4 Admins' },
      { label: 'Profile Tabs', value: '7', note: 'Full HR record' },
      { label: 'Leave Quota', value: '18 d', note: 'Default annual' },
      { label: 'Pending Leaves', value: '3', note: 'Need decision' },
    ],
    capabilities: ['Class Teacher & Subject Teacher mapping', 'Document storage via S3', 'Leave approval with remarks'],
    rows: [
      { col1: 'Ms. Meera Krishnan', col2: 'Class 5A (CT) + Math 6B/7A', col3: '14 days left', badge: 'Teacher', tone: 'blue' },
      { col1: 'Mr. Deepak Reddy', col2: 'Class 8A (CT) + Science', col3: '16 days left', badge: 'Teacher', tone: 'blue' },
      { col1: 'Ms. Shalini Nair', col2: 'Administration', col3: 'Full portal access', badge: 'Admin', tone: 'green' },
    ],
  },
  {
    id: 'classes',
    label: 'Classes',
    iconName: 'Layers',
    headline: 'Reusable Class & Section Hierarchy',
    summary: 'Define Class Masters and Sections once and connect them year after year through Academic Sets.',
    metrics: [
      { label: 'Classes', value: '10', note: 'Grade 1 to Grade 10' },
      { label: 'Sections', value: '24', note: 'Active sections' },
      { label: 'Timetable Days', value: '6', note: 'Mon–Sat grid' },
      { label: 'Max Periods', value: '12', note: 'Configurable/day' },
    ],
    capabilities: ['Class & Section codes', 'Active / Inactive / Archived', 'Mapped into Academic Sets'],
    rows: [
      { col1: 'Class 5 • Sections A, B', col2: 'CLS-05', col3: '64 enrolled', badge: 'Active', tone: 'green' },
      { col1: 'Class 6 • Sections A, B', col2: 'CLS-06', col3: '59 enrolled', badge: 'Active', tone: 'green' },
      { col1: 'Class 9 • Sections A, B, C', col2: 'CLS-09', col3: '91 enrolled', badge: 'Active', tone: 'green' },
    ],
  },
  {
    id: 'academic-year',
    label: 'Academic Year',
    iconName: 'CalendarRange',
    headline: 'The Core Yearly Planning Engine',
    summary: 'Organize Academic Years, Academic Sets, Student Enrollment, Teacher Assignments, Promotions, Calendars, and Timetables.',
    metrics: [
      { label: 'Active Year', value: '2026–27', note: 'Primary context' },
      { label: 'Academic Sets', value: '24', note: 'Year + Class + Sec' },
      { label: 'Promotions', value: 'Ready', note: 'Bulk promote/detain' },
      { label: 'Calendar Types', value: '5', note: 'Holiday/Exam/PTM' },
    ],
    capabilities: ['Single & bulk enrollment', 'Class vs Subject Teacher mapping', 'Copy timetables between sets'],
    rows: [
      { col1: '2026–27 Academic Year', col2: '24 sets active', col3: 'Current cycle', badge: 'Active', tone: 'green' },
      { col1: '2025–26 Academic Year', col2: 'Historical archive', col3: 'Read preserved', badge: 'Closed', tone: 'slate' },
      { col1: '2027–28 Academic Year', col2: 'Planning phase', col3: 'Pre-launch', badge: 'Upcoming', tone: 'blue' },
    ],
  },
  {
    id: 'attendance',
    label: 'Attendance',
    iconName: 'CheckSquare',
    headline: 'Exception-Based Dual-Session Attendance',
    summary: 'Students default to Present — mark Morning & Afternoon exceptions quickly with holiday blocking and <75% analytics.',
    metrics: [
      { label: 'Sessions', value: '2', note: 'Morning & Afternoon' },
      { label: 'Today Rate', value: '94.8%', note: 'Across 24 sets' },
      { label: 'Below 75%', value: '1', note: 'Flagged in Analytics' },
      { label: 'Holidays', value: '18', note: 'Academic calendar' },
    ],
    capabilities: ['Holiday warning & blocking', 'Update/re-submit notices', 'Parent absence push alerts'],
    rows: [
      { col1: 'Class 5A • Morning', col2: '30 Present / 2 Absent', col3: 'Submitted 09:15 AM', badge: 'Completed', tone: 'green' },
      { col1: 'Class 6B • Afternoon', col2: '29 Present / 0 Absent', col3: 'Submitted 01:40 PM', badge: 'Completed', tone: 'green' },
      { col1: '26 Jan • Republic Day', col2: 'National Holiday', col3: 'Marking blocked', badge: 'Holiday', tone: 'blue' },
    ],
  },
  {
    id: 'events',
    label: 'Events',
    iconName: 'CalendarDays',
    headline: 'Media-Rich Event Publishing',
    summary: 'Publish cultural, sports, academic, and meeting announcements with up to 3 uploaded images and 1 YouTube link.',
    metrics: [
      { label: 'Published', value: '12', note: 'Visible on mobile' },
      { label: 'Drafts', value: '3', note: 'Admin review' },
      { label: 'Max Images', value: '3', note: 'JPG/PNG/WEBP' },
      { label: 'Video Link', value: '1', note: 'YouTube URL' },
    ],
    capabilities: ['Draft / Published / Archived workflow', '8 event categories', 'Read-only Teacher & Parent feeds'],
    rows: [
      { col1: 'Annual Sports Meet', col2: 'Sports • 3 banners', col3: '14 Feb 2027', badge: 'Published', tone: 'green' },
      { col1: 'Middle School Science Fair', col2: 'Cultural • 1 video', col3: '24 Jan 2027', badge: 'Published', tone: 'green' },
      { col1: 'Year-End Graduation Day', col2: 'School Event', col3: 'Preparing media', badge: 'Draft', tone: 'amber' },
    ],
  },
  {
    id: 'fees',
    label: 'Fees',
    iconName: 'Wallet',
    headline: 'Manual Fee Tracking, Receipts & Reminders',
    summary: 'Itemized class fee structures, discounts, offline/manual collection logging, audit trails, and printable Parent/Office HTML receipts.',
    metrics: [
      { label: 'Modes Logged', value: '6', note: 'Cash/UPI/Bank/etc.' },
      { label: 'Receipt Copy', value: '2', note: 'Parent & Office' },
      { label: 'Gateway', value: 'None', note: 'Manual tracking only' },
      { label: 'Reminders', value: 'On-Demand', note: 'Push/In-app alert' },
    ],
    capabilities: ['Class structures & individual overrides', 'Payment slip S3 uploads', 'Full payment audit history'],
    rows: [
      { col1: 'RCPT-2026-0811 • Class 3A', col2: 'Full Payment • UPI Ref', col3: '₹32,000 recorded', badge: 'Paid', tone: 'green' },
      { col1: 'RCPT-2026-0812 • Class 6B', col2: 'Half Payment • Bank Ref', col3: '₹13,500 balance', badge: 'Partial', tone: 'amber' },
      { col1: 'Class 9A • Term 2 Reminder', col2: 'Targeted dispatch', col3: 'Manual trigger', badge: 'Reminder', tone: 'blue' },
    ],
  },
  {
    id: 'exams',
    label: 'Exams & Marks',
    iconName: 'FileSpreadsheet',
    headline: 'Term Master, Exams & Role-Aware Marks',
    summary: 'Configure Unit Tests, Mid-Terms, and Final Exams with Main & Co-Scholastic subjects and optional grading scales.',
    metrics: [
      { label: 'Terms', value: '2', note: 'Term 1 & Term 2' },
      { label: 'Exam Types', value: '4', note: 'Unit/Mid/Final/Custom' },
      { label: 'Subject Types', value: '2', note: 'Main & Co-Scholastic' },
      { label: 'Publish Gate', value: 'Active', note: 'Draft vs Published' },
    ],
    capabilities: ['Per-subject teacher edit checks', 'Absent (AB) toggles & grade picker', 'Publish alerts linked parents'],
    rows: [
      { col1: 'Term 1 Mid-Term • Class 5A', col2: '6 subjects configured', col3: 'Parent visible', badge: 'Published', tone: 'green' },
      { col1: 'Unit Test 2 • Class 6B', col2: 'Math draft entered', col3: 'Review pending', badge: 'Draft', tone: 'amber' },
      { col1: 'Co-Scholastic • Art & PE', col2: 'Grading scale enabled', col3: 'All sets mapped', badge: 'Active', tone: 'blue' },
    ],
  },
  {
    id: 'report-cards',
    label: 'Report Cards',
    iconName: 'Award',
    headline: 'Branded Printable Term Report Cards',
    summary: 'Combine scholastic, co-scholastic, extracurricular, and attendance data into publishable term report cards.',
    metrics: [
      { label: 'Format', value: 'HTML', note: 'Preview & Print A4' },
      { label: 'Includes', value: 'Attendance', note: 'Days & % summary' },
      { label: 'Branding', value: 'Org Logo', note: 'Affiliation details' },
      { label: 'Delivery', value: 'Mobile', note: 'Parent App view' },
    ],
    capabilities: ['Generate & publish per term', 'Grading scale legend included', 'Notifies parents on publish'],
    rows: [
      { col1: 'Term 1 • Class 5A (32 cards)', col2: 'Generated & reviewed', col3: 'Parents notified', badge: 'Published', tone: 'green' },
      { col1: 'Term 1 • Class 6B (29 cards)', col2: 'Attendance merged', col3: 'Ready to publish', badge: 'Generated', tone: 'blue' },
      { col1: 'Term 2 • All Classes', col2: 'Scheduled cycle', col3: 'Marks pending', badge: 'Upcoming', tone: 'slate' },
    ],
  },
  {
    id: 'mobile-login',
    label: 'Mobile Login Setup',
    iconName: 'KeyRound',
    headline: 'Admin-Controlled Teacher & Parent Access',
    summary: 'Provision mobile credentials, link multiple siblings under one parent account, reset passwords, and manage active status.',
    metrics: [
      { label: 'Role Types', value: '2', note: 'Teacher & Parent' },
      { label: 'Multi-Child', value: 'Yes', note: '1 login, N students' },
      { label: 'Self-Signup', value: 'Off', note: 'Admin provisioned' },
      { label: 'Reset Flow', value: 'Admin', note: 'Direct reset tool' },
    ],
    capabilities: ['Map multiple children per Parent', 'Enable / Disable mobile access', 'Optional parent profile photo'],
    rows: [
      { col1: 'Mr. Arvind Nair (Parent)', col2: '3 children linked (3A, 6B, 9A)', col3: 'Mobile active', badge: 'Active', tone: 'green' },
      { col1: 'Ms. Meera Krishnan (Teacher)', col2: 'Linked to TCH-014', col3: 'Mobile active', badge: 'Active', tone: 'green' },
      { col1: 'Former Staff Account', col2: 'Access revoked', col3: 'Login blocked', badge: 'Inactive', tone: 'slate' },
    ],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    iconName: 'BellRing',
    headline: 'In-App Inbox & Automated Push Triggers',
    summary: 'Dispatch announcements by role and let backend triggers notify teachers and parents automatically via Expo Push / FCM.',
    metrics: [
      { label: 'Auto Triggers', value: '6', note: 'Absence to Fees' },
      { label: 'Channels', value: 'Push+App', note: 'No SMS/Email yet' },
      { label: 'Deep Link', value: 'Enabled', note: 'Opens exact screen' },
      { label: 'Inbox Sync', value: 'Read All', note: 'Unread badges' },
    ],
    capabilities: ['Absence, leave, exam, report card & fee triggers', 'Child-aware parent routing', 'Manual admin send form'],
    rows: [
      { col1: 'Student Absence Alert', col2: 'Auto → Linked Parents', col3: 'Tap opens Attendance', badge: 'Automated', tone: 'green' },
      { col1: 'Leave Decision Update', col2: 'Auto → Teacher', col3: 'Approved w/ remarks', badge: 'Automated', tone: 'green' },
      { col1: 'Exam Results Published', col2: 'Auto → Linked Parents', col3: 'Tap opens Results', badge: 'Automated', tone: 'blue' },
    ],
  },
];

export const portalComparisonRows = [
  { capability: 'Create Academic Years, Classes, Sections & Academic Sets', admin: 'Full Control', teacher: 'No Access' },
  { capability: 'Admission Review, Approval & Batch Student Import', admin: 'Full Control', teacher: 'No Access' },
  { capability: 'Teacher & Parent Mobile Login Provisioning', admin: 'Full Control', teacher: 'No Access' },
  { capability: 'View Assigned Classes & Student Rosters', admin: 'All Classes', teacher: 'Assigned Classes Only' },
  { capability: 'Mark Daily Attendance (Morning / Afternoon)', admin: 'Any Class', teacher: 'Class Teacher Sets Only (Web)' },
  { capability: 'Attendance Reports & Analytics (<75% Flags)', admin: 'School-Wide', teacher: 'View Reports' },
  { capability: 'Configure Exams, Terms & Grading Scales', admin: 'Full Control', teacher: 'View Assigned Exams' },
  { capability: 'Enter & Publish Subject Marks', admin: 'All Subjects', teacher: 'Assigned Subjects Only' },
  { capability: 'Generate / View Term Report Cards', admin: 'All Classes', teacher: 'Assigned Sets Only' },
  { capability: 'Class & Teacher Timetable Management', admin: 'Create / Edit / Copy', teacher: 'View Own Timetable' },
  { capability: 'School Events & Academic Calendar', admin: 'Create / Publish', teacher: 'View Only' },
  { capability: 'Teacher Leave Requests', admin: 'Approve / Reject All', teacher: 'Apply / Edit / Cancel Own' },
  { capability: 'Fees Structure, Collection Logging & Receipts', admin: 'Full Control', teacher: 'View Class Fees (Mobile)' },
  { capability: 'Organization Branding & Mobile Notifications Dispatch', admin: 'Full Control', teacher: 'Inbox & Read Tracking' },
];

export const demoTeacherDetails = {
  email: 'meera.krishnan@demo-school.example',
  phone: '+91 00000 01400',
  designation: 'Senior Mathematics Teacher',
  qualification: 'M.Sc. Mathematics, B.Ed.',
  joiningDate: '12 Jun 2021',
  leaveQuota: { total: 18, approved: 3, pending: 1, available: 14 },
  assignedCampus: 'Main Campus (Illustrative)',
};

export interface DemoTimetableSlot {
  period: string;
  time: string;
  className: string;
  subject: string;
  room: string;
}

export const demoTeacherWeeklyTimetable: Record<string, DemoTimetableSlot[]> = {
  Mon: [
    { period: 'P1', time: '09:00 AM', className: 'Class 5A', subject: 'Mathematics', room: 'Room 204' },
    { period: 'P3', time: '10:45 AM', className: 'Class 6B', subject: 'Mathematics', room: 'Room 302' },
    { period: 'P5', time: '01:20 PM', className: 'Class 7A', subject: 'Mathematics', room: 'Room 308' },
  ],
  Tue: [
    { period: 'P2', time: '09:45 AM', className: 'Class 5A', subject: 'Mathematics', room: 'Room 204' },
    { period: 'P4', time: '11:30 AM', className: 'Class 6B', subject: 'Mathematics', room: 'Room 302' },
    { period: 'P6', time: '02:10 PM', className: 'Class 7A', subject: 'Mathematics', room: 'Room 308' },
  ],
  Wed: [
    { period: 'P1', time: '09:00 AM', className: 'Class 6B', subject: 'Mathematics', room: 'Room 302' },
    { period: 'P2', time: '09:45 AM', className: 'Class 5A', subject: 'Primary Science', room: 'Room 204' },
    { period: 'P4', time: '11:30 AM', className: 'Class 7A', subject: 'Mathematics', room: 'Room 308' },
  ],
  Thu: [
    { period: 'P2', time: '09:45 AM', className: 'Class 5A', subject: 'Mathematics', room: 'Room 204' },
    { period: 'P3', time: '10:45 AM', className: 'Class 7A', subject: 'Mathematics', room: 'Room 308' },
    { period: 'P6', time: '02:10 PM', className: 'Class 6B', subject: 'Mathematics', room: 'Room 302' },
  ],
  Fri: [
    { period: 'P1', time: '09:00 AM', className: 'Class 5A', subject: 'Mathematics', room: 'Room 204' },
    { period: 'P4', time: '11:30 AM', className: 'Class 6B', subject: 'Mathematics', room: 'Room 302' },
    { period: 'P5', time: '01:20 PM', className: 'Class 7A', subject: 'Problem Solving', room: 'Room 308' },
  ],
  Sat: [
    { period: 'P1', time: '09:00 AM', className: 'Class 5A', subject: 'Homeroom Review', room: 'Room 204' },
    { period: 'P2', time: '09:45 AM', className: 'Class 6B', subject: 'Remedial Math', room: 'Room 302' },
  ],
};

export interface DemoCalendarEntry {
  id: string;
  day: number;
  monthLabel: string;
  dateLabel: string;
  title: string;
  type: 'Holiday' | 'Exam' | 'Event' | 'PTM';
  description: string;
}

export const demoCalendarEntries: DemoCalendarEntry[] = [
  {
    id: 'cal-1',
    day: 14,
    monthLabel: 'Jan 2027',
    dateLabel: '14 Jan 2027',
    title: 'Makar Sankranti Holiday',
    type: 'Holiday',
    description: 'School closed • Attendance marking blocked.',
  },
  {
    id: 'cal-2',
    day: 18,
    monthLabel: 'Jan 2027',
    dateLabel: '18 Jan 2027',
    title: 'Primary Story Reading Day',
    type: 'Event',
    description: 'Library Courtyard • Classes 1 to 5.',
  },
  {
    id: 'cal-3',
    day: 24,
    monthLabel: 'Jan 2027',
    dateLabel: '24 Jan 2027',
    title: 'Middle School Science Fair',
    type: 'Event',
    description: 'Main Auditorium • Project showcases (6–8).',
  },
  {
    id: 'cal-4',
    day: 26,
    monthLabel: 'Jan 2027',
    dateLabel: '26 Jan 2027',
    title: 'Republic Day',
    type: 'Holiday',
    description: 'National Holiday • Flag hoisting ceremony.',
  },
  {
    id: 'cal-5',
    day: 28,
    monthLabel: 'Jan 2027',
    dateLabel: '28 Jan 2027',
    title: 'Unit Test 2 — Mathematics',
    type: 'Exam',
    description: 'Scheduled for Classes 5A, 6B, and 7A.',
  },
  {
    id: 'cal-6',
    day: 30,
    monthLabel: 'Jan 2027',
    dateLabel: '30 Jan 2027',
    title: 'Parent-Teacher Meeting (PTM)',
    type: 'PTM',
    description: '09:30 AM – 01:00 PM • Discuss Term 1 progress.',
  },
];

export interface DemoTeacherNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  category: 'Leave' | 'Exams' | 'Events' | 'Attendance';
  read: boolean;
}

export const demoTeacherNotifications: DemoTeacherNotification[] = [
  {
    id: 'tn-1',
    title: 'Leave Request Pending Review',
    message: 'Your Casual Leave application for 05 Feb 2027 (1 day) is awaiting Admin approval.',
    time: '2 hours ago',
    category: 'Leave',
    read: false,
  },
  {
    id: 'tn-2',
    title: 'Term 1 Report Cards Published (5A)',
    message: 'Class 5A Term 1 report cards are now published and visible to linked parents.',
    time: 'Yesterday',
    category: 'Exams',
    read: false,
  },
  {
    id: 'tn-3',
    title: 'Morning Attendance Recorded',
    message: 'Class 5A morning sheet saved: 30 Present, 2 Absent. Parent alerts dispatched.',
    time: 'Today, 09:16 AM',
    category: 'Attendance',
    read: true,
  },
  {
    id: 'tn-4',
    title: 'Science Fair Duty Schedule',
    message: 'Event published: Middle School Science Fair on 24 Jan 2027 at Main Auditorium.',
    time: '2 days ago',
    category: 'Events',
    read: true,
  },
];

export interface DemoSchoolEvent {
  id: string;
  title: string;
  type: 'School Event' | 'Cultural' | 'Sports' | 'Meeting';
  status: 'Upcoming' | 'Completed';
  date: string;
  time: string;
  venue: string;
  mediaNote: string;
  description: string;
}

export const demoSchoolEvents: DemoSchoolEvent[] = [
  {
    id: 'ev-1',
    title: 'Middle School Science Fair',
    type: 'Cultural',
    status: 'Upcoming',
    date: '24 Jan 2027',
    time: '10:00 AM – 02:30 PM',
    venue: 'Main Auditorium',
    mediaNote: '2 banner images • 1 YouTube link',
    description: 'Student teams from Classes 6 to 8 present live science exhibits and working models.',
  },
  {
    id: 'ev-2',
    title: 'Parent-Teacher Meeting (PTM)',
    type: 'Meeting',
    status: 'Upcoming',
    date: '30 Jan 2027',
    time: '09:30 AM – 01:00 PM',
    venue: 'Assigned Classrooms',
    mediaNote: 'Published circular',
    description: 'Review Term 1 report cards, attendance records, and academic plans with parents.',
  },
  {
    id: 'ev-3',
    title: 'Annual Sports Meet',
    type: 'Sports',
    status: 'Upcoming',
    date: '14 Feb 2027',
    time: '08:30 AM – 03:30 PM',
    venue: 'School Playground',
    mediaNote: '3 banner images',
    description: 'Track events, relay races, and inter-house championships for Primary & High School.',
  },
  {
    id: 'ev-4',
    title: 'Mathematics Enrichment Day',
    type: 'School Event',
    status: 'Completed',
    date: '12 Dec 2026',
    time: '10:00 AM – 12:30 PM',
    venue: 'Activity Hall',
    mediaNote: 'Event recap available',
    description: 'Interactive puzzles, mental math contests, and group problem-solving workshops.',
  },
];

export interface DemoTeacherLeaveRecord {
  id: string;
  type: string;
  from: string;
  to: string;
  days: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  adminRemark: string;
}

export const demoTeacherLeaves: DemoTeacherLeaveRecord[] = [
  {
    id: 'lv-1',
    type: 'Casual Leave',
    from: '05 Feb 2027',
    to: '05 Feb 2027',
    days: 1,
    reason: 'Family commitment out of town.',
    status: 'Pending',
    adminRemark: 'Under review by administration.',
  },
  {
    id: 'lv-2',
    type: 'Sick Leave',
    from: '12 Jan 2027',
    to: '13 Jan 2027',
    days: 2,
    reason: 'Seasonal fever and rest advised.',
    status: 'Approved',
    adminRemark: 'Approved. Substitute arranged for 6B & 7A.',
  },
  {
    id: 'lv-3',
    type: 'Casual Leave',
    from: '04 Dec 2026',
    to: '04 Dec 2026',
    days: 1,
    reason: 'Personal appointment.',
    status: 'Approved',
    adminRemark: 'Approved.',
  },
  {
    id: 'lv-4',
    type: 'Earned Leave',
    from: '20 Nov 2026',
    to: '21 Nov 2026',
    days: 2,
    reason: 'Travel request during unit test week.',
    status: 'Rejected',
    adminRemark: 'Declined due to scheduled exam invigilation.',
  },
];

export const demoParentProfileDetails = {
  email: 'arvind.nair@demo-parent.example',
  phone: '+91 00000 02100',
  relationship: 'Father & Mother (Primary Guardians)',
  address: 'Parkview Residency, Block B (Illustrative)',
};

export const demoParentWeeklyTimetable: Record<string, Record<string, { period: string; time: string; subject: string; teacher: string }[]>> = {
  'child-1': {
    Mon: [
      { period: 'P1', time: '09:00 AM', subject: 'English', teacher: 'Ms. Latha S.' },
      { period: 'P2', time: '09:45 AM', subject: 'Mathematics', teacher: 'Mr. Vivek P.' },
      { period: 'P3', time: '10:30 AM', subject: 'EVS', teacher: 'Ms. Radhika K.' },
    ],
    Tue: [
      { period: 'P1', time: '09:00 AM', subject: 'Mathematics', teacher: 'Mr. Vivek P.' },
      { period: 'P2', time: '09:45 AM', subject: 'English', teacher: 'Ms. Latha S.' },
      { period: 'P3', time: '10:30 AM', subject: 'Art (Co-Scholastic)', teacher: 'Ms. Rekha M.' },
    ],
    Wed: [
      { period: 'P1', time: '09:00 AM', subject: 'EVS', teacher: 'Ms. Radhika K.' },
      { period: 'P2', time: '09:45 AM', subject: 'Hindi', teacher: 'Ms. Pooja V.' },
      { period: 'P3', time: '10:30 AM', subject: 'Mathematics', teacher: 'Mr. Vivek P.' },
    ],
    Thu: [
      { period: 'P1', time: '09:00 AM', subject: 'English', teacher: 'Ms. Latha S.' },
      { period: 'P2', time: '09:45 AM', subject: 'Computer Basics', teacher: 'Mr. Sanjay B.' },
      { period: 'P3', time: '10:30 AM', subject: 'PE & Games', teacher: 'Mr. Ramesh T.' },
    ],
    Fri: [
      { period: 'P1', time: '09:00 AM', subject: 'Mathematics', teacher: 'Mr. Vivek P.' },
      { period: 'P2', time: '09:45 AM', subject: 'EVS', teacher: 'Ms. Radhika K.' },
      { period: 'P3', time: '10:30 AM', subject: 'Music', teacher: 'Ms. Divya N.' },
    ],
    Sat: [
      { period: 'P1', time: '09:00 AM', subject: 'Storytelling', teacher: 'Ms. Latha S.' },
      { period: 'P2', time: '09:45 AM', subject: 'Activity Hour', teacher: 'Ms. Rekha M.' },
    ],
  },
  'child-2': {
    Mon: [
      { period: 'P1', time: '09:00 AM', subject: 'Science', teacher: 'Mr. Deepak R.' },
      { period: 'P2', time: '09:45 AM', subject: 'Mathematics', teacher: 'Ms. Meera K.' },
      { period: 'P3', time: '10:30 AM', subject: 'English', teacher: 'Ms. Sunita G.' },
    ],
    Tue: [
      { period: 'P1', time: '09:00 AM', subject: 'Social Studies', teacher: 'Mr. Mohan D.' },
      { period: 'P2', time: '09:45 AM', subject: 'Mathematics', teacher: 'Ms. Meera K.' },
      { period: 'P3', time: '10:30 AM', subject: 'Science Lab', teacher: 'Mr. Deepak R.' },
    ],
    Wed: [
      { period: 'P1', time: '09:00 AM', subject: 'English', teacher: 'Ms. Sunita G.' },
      { period: 'P2', time: '09:45 AM', subject: 'Computer Science', teacher: 'Mr. Sanjay B.' },
      { period: 'P3', time: '10:30 AM', subject: 'Hindi', teacher: 'Ms. Pooja V.' },
    ],
    Thu: [
      { period: 'P1', time: '09:00 AM', subject: 'Mathematics', teacher: 'Ms. Meera K.' },
      { period: 'P2', time: '09:45 AM', subject: 'Science', teacher: 'Mr. Deepak R.' },
      { period: 'P3', time: '10:30 AM', subject: 'Social Studies', teacher: 'Mr. Mohan D.' },
    ],
    Fri: [
      { period: 'P1', time: '09:00 AM', subject: 'English', teacher: 'Ms. Sunita G.' },
      { period: 'P2', time: '09:45 AM', subject: 'Mathematics', teacher: 'Ms. Meera K.' },
      { period: 'P3', time: '10:30 AM', subject: 'Art & Craft', teacher: 'Ms. Rekha M.' },
    ],
    Sat: [
      { period: 'P1', time: '09:00 AM', subject: 'Science Club', teacher: 'Mr. Deepak R.' },
      { period: 'P2', time: '09:45 AM', subject: 'Remedial Math', teacher: 'Ms. Meera K.' },
    ],
  },
  'child-3': {
    Mon: [
      { period: 'P1', time: '09:00 AM', subject: 'Physics', teacher: 'Mr. Harish N.' },
      { period: 'P2', time: '09:45 AM', subject: 'Algebra', teacher: 'Ms. Kavitha D.' },
      { period: 'P3', time: '10:30 AM', subject: 'Computer Lab', teacher: 'Mr. Sanjay B.' },
    ],
    Tue: [
      { period: 'P1', time: '09:00 AM', subject: 'Chemistry', teacher: 'Ms. Aparna R.' },
      { period: 'P2', time: '09:45 AM', subject: 'English', teacher: 'Ms. Sunita G.' },
      { period: 'P3', time: '10:30 AM', subject: 'Algebra', teacher: 'Ms. Kavitha D.' },
    ],
    Wed: [
      { period: 'P1', time: '09:00 AM', subject: 'History & Civics', teacher: 'Mr. Mohan D.' },
      { period: 'P2', time: '09:45 AM', subject: 'Physics', teacher: 'Mr. Harish N.' },
      { period: 'P3', time: '10:30 AM', subject: 'Biology', teacher: 'Ms. Shalini P.' },
    ],
    Thu: [
      { period: 'P1', time: '09:00 AM', subject: 'Algebra', teacher: 'Ms. Kavitha D.' },
      { period: 'P2', time: '09:45 AM', subject: 'Computer Science', teacher: 'Mr. Sanjay B.' },
      { period: 'P3', time: '10:30 AM', subject: 'Chemistry', teacher: 'Ms. Aparna R.' },
    ],
    Fri: [
      { period: 'P1', time: '09:00 AM', subject: 'English', teacher: 'Ms. Sunita G.' },
      { period: 'P2', time: '09:45 AM', subject: 'Physics Lab', teacher: 'Mr. Harish N.' },
      { period: 'P3', time: '10:30 AM', subject: 'PE & Sports', teacher: 'Mr. Ramesh T.' },
    ],
    Sat: [
      { period: 'P1', time: '09:00 AM', subject: 'Olympiad Prep', teacher: 'Ms. Kavitha D.' },
      { period: 'P2', time: '09:45 AM', subject: 'Career Guidance', teacher: 'Mr. Mohan D.' },
    ],
  },
};
