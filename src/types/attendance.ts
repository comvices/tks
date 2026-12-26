export type AttendanceStatus = 'present' | 'late' | 'leave' | 'absent';
export type UserRole = 'admin' | 'advisor' | 'subject_teacher' | 'student_affairs' | 'executive';
export type AuthProviderType = 'password';
export type NotificationDeliveryStatus = 'sent' | 'acknowledged';
export type NotificationChannel = 'app' | 'line';

export function normalizeUserRole(rawRole: string | undefined | null): UserRole {
  if (rawRole === 'admin') return 'admin';
  if (rawRole === 'subject_teacher') return 'subject_teacher';
  if (rawRole === 'student_affairs') return 'student_affairs';
  if (rawRole === 'executive') return 'executive';
  return 'advisor';
}

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    scopeLabel: string;
  }
> = {
  admin: {
    label: 'ผู้ดูแลระบบ',
    shortLabel: 'ผู้ดูแลระบบ',
    description: 'จัดการและตั้งค่าทุกส่วนงานของระบบ กำหนดสิทธิ์ผู้ใช้งาน และบริหารข้อมูลทั้งโรงเรียน',
    badgeClass: 'bg-slate-900 text-white border-slate-900',
    scopeLabel: 'ทุกส่วนงาน & ตั้งค่าระบบ',
  },
  advisor: {
    label: 'ครูประจำชั้น / ผู้สอนรายวิชา',
    shortLabel: 'ครูประจำชั้น/สอน',
    description: 'เช็คชื่อหน้าเสาธง ติดตามขาดคาบเฉพาะห้องที่ปรึกษา และเช็คชื่อในชั้นเรียน/ปพ.5 เฉพาะรายวิชาที่สอนในบัญชีเดียว',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
    scopeLabel: 'ห้องที่ปรึกษา & รายวิชาที่สอน',
  },
  subject_teacher: {
    label: 'ครูผู้สอนรายวิชา',
    shortLabel: 'ครูผู้สอน',
    description: 'เช็คชื่อนักเรียนในชั้นเรียนและออกรายงาน ปพ.5 เกณฑ์ 80% เฉพาะรายวิชาที่สอน (และเช็คชื่อหน้าเสาธงได้หากกำหนดห้องประจำชั้นเพิ่มเติม)',
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    scopeLabel: 'รายวิชาที่สอน (& ห้องประจำชั้นถ้ามี)',
  },
  student_affairs: {
    label: 'เจ้าหน้าที่งานกิจการนักเรียน',
    shortLabel: 'กิจการนักเรียน',
    description: 'ดูแลการเช็คชื่อหน้าเสาธง/รายคาบ เฝ้าระวังหนีเรียน และบริหารข้อมูลนักเรียน/ตารางสอนทั้งโรงเรียน',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    scopeLabel: 'ทุกห้องเรียน (ปฏิบัติการ)',
  },
  executive: {
    label: 'ผู้บริหารสถานศึกษา',
    shortLabel: 'ผู้บริหาร',
    description: 'ดูแดชบอร์ดภาพรวม สถิติหนีเรียนรายคาบ และส่งออกรายงาน ปพ.5 ประจำเดือน/รายวิชา',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    scopeLabel: 'แดชบอร์ดภาพรวม (อ่านอย่างเดียว)',
  },
};

export const SCHOOL_ID = 'dhammakhosit' as const;
export const SCHOOL_NAME = 'โรงเรียนธรรมโฆสิต';
export const SCHOOL_LOCATION = 'อำเภอนาหม่อม จังหวัดสงขลา';
export const SCHOOL_LOGO_URL = '/assets/aistudio/images_9a16e7f5.jpeg';
export const CURRENT_SEMESTER_CODE = '2569-1';
export const INITIAL_ADMIN_USERNAME = 'admin';
export const USERNAME_AUTH_DOMAIN = 'user.dhammakhosit.ac.th';
export const INITIAL_ADMIN_EMAIL = `${INITIAL_ADMIN_USERNAME}@${USERNAME_AUTH_DOMAIN}`;
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export const CLASSROOMS = [
  'ป.4/1',
  'ป.5/1',
  'ป.6/1',
  'ม.1/1',
  'ม.2/1',
  'ม.3/1',
] as const;

export const STANDARD_GRADE_LEVELS = [
  'อ.1',
  'อ.2',
  'อ.3',
  'ป.1',
  'ป.2',
  'ป.3',
  'ป.4',
  'ป.5',
  'ป.6',
  'ม.1',
  'ม.2',
  'ม.3',
  'ม.4',
  'ม.5',
  'ม.6',
] as const;

// Blueprint-synchronized validation constants (matches firebase-blueprint.json)
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  MONTH_PATTERN: /^[0-9]{4}-[0-9]{2}$/,
  SEMESTER_PATTERN: /^[0-9]{4}-[12]$/,
  MAX_NAME: 120,
  MAX_CODE: 20,
  MAX_ROOM: 24,
  MAX_GRADE_LEVEL: 16,
  MAX_ROOM_NUMBER: 12,
  MAX_NOTE: 300,
  MAX_MESSAGE: 500,
  MAX_FACE_DATA_URL: 120000,
  MAX_PHONE: 32,
  MAX_LINE_ID: 64,
  MAX_SUBJECT_CODE: 24,
  MAX_LEARNING_AREA: 60,
  MAX_ASSIGNED_SUBJECTS: 30,
  TIME_HHMM_PATTERN: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
} as const;

export interface ClassroomEntity {
  id: string;
  schoolId: typeof SCHOOL_ID;
  gradeLevel: string;
  roomNumber: string;
  displayName: string;
  sortOrder: number;
  active: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExcelImportStudentRow {
  rowNumber: number;
  studentCode: string;
  fullName: string;
  gradeLevel: string;
  roomNumber: string;
  classroom: string;
  numberInRoom: number;
  parentName: string;
  parentPhone: string;
  parentLineId: string;
  error?: string;
  isUpdate?: boolean;
}

export interface UserProfile {
  uid: string;
  schoolId: typeof SCHOOL_ID;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  assignedRoom: string;
  assignedRooms: string[];
  assignedSubjects: string[];
  active: boolean;
  authProvider: AuthProviderType;
  sessionEpoch?: number;
  needsSchemaAlignment?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  schoolId: typeof SCHOOL_ID;
  studentCode: string;
  fullName: string;
  classroom: string;
  numberInRoom: number;
  parentName: string;
  semesterCode: string;
  active: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentPrivateContact {
  schoolId: typeof SCHOOL_ID;
  parentPhone: string;
  parentLineId: string;
  ownerId: string;
}

export interface AttendanceDay {
  id: string;
  schoolId: typeof SCHOOL_ID;
  dateKey: string;
  monthKey: string;
  semesterCode: string;
  weekNumber: number;
  weekLabel: string;
  dayLabel: string;
  totalStudents: number;
  presentCount: number;
  lateCount: number;
  leaveCount: number;
  absentCount: number;
  submittedRooms?: string[];
  isHoliday?: boolean;
  holidayReason?: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  schoolId: typeof SCHOOL_ID;
  dateKey: string;
  monthKey: string;
  semesterCode: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  classroom: string;
  status: AttendanceStatus;
  note: string;
  facePhotoDataUrl: string;
  faceVerified: boolean;
  verifiedAtIso: string;
  recordedByUid: string;
  recordedByName: string;
  parentNotified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentNotification {
  id: string;
  schoolId: typeof SCHOOL_ID;
  dateKey: string;
  studentId: string;
  studentName: string;
  classroom: string;
  parentName: string;
  status: 'absent' | 'late';
  message: string;
  channel: NotificationChannel;
  deliveryStatus: NotificationDeliveryStatus;
  parentReply: string;
  acknowledgedAtIso: string;
  sentByUid: string;
  sentByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolSettings {
  id: string;
  schoolId: typeof SCHOOL_ID;
  currentSemesterCode: string;
  executiveLineGroupTitle?: string;
  behaviorBaseScore?: number;
  archivedSemesters?: string[];
  updatedByUid: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AuditActionType =
  | 'attendance_edit'
  | 'class_attendance_edit'
  | 'academic_setup'
  | 'holiday_toggle'
  | 'semester_change'
  | 'semester_archive'
  | 'classroom_promote'
  | 'classroom_manage'
  | 'role_change'
  | 'seed_cleanup'
  | 'db_maintenance'
  | 'settings_update'
  | 'behavior_indicator'
  | 'behavior_record'
  | 'data_export'
  | 'system_backup'
  | 'pdpa_consent'
  | 'security_session';

export interface AuditLogEntry {
  id: string;
  schoolId: typeof SCHOOL_ID;
  actionType: AuditActionType;
  summary: string;
  targetLabel: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  createdAt?: unknown;
}

export type PdpaConsentStatus = 'pending' | 'consented' | 'declined';
export type PdpaConsentMethod = 'paper' | 'digital_parent' | 'verbal_verified';

export interface PdpaConsentRecord {
  id: string;
  schoolId: typeof SCHOOL_ID;
  studentId: string;
  studentCode: string;
  studentName: string;
  classroom: string;
  consentStatus: PdpaConsentStatus;
  allowAttendanceAlert: boolean;
  allowPhotoVerify: boolean;
  allowAcademicAnalytics: boolean;
  parentSignerName: string;
  consentMethod: PdpaConsentMethod;
  consentDateKey: string;
  note: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BehaviorIndicatorType = 'merit' | 'demerit';

export const BEHAVIOR_CATEGORIES = [
  'ความประพฤติ',
  'จิตอาสา',
  'ความรับผิดชอบ',
  'ระเบียบวินัย',
  'คุณธรรมจริยธรรม',
  'อื่นๆ',
] as const;

export type BehaviorCategory = (typeof BEHAVIOR_CATEGORIES)[number];

export const DEFAULT_BEHAVIOR_BASE_SCORE = 100;

export interface BehaviorIndicator {
  id: string;
  schoolId: typeof SCHOOL_ID;
  code: string;
  title: string;
  category: BehaviorCategory;
  type: BehaviorIndicatorType;
  points: number;
  description: string;
  active: boolean;
  sortOrder: number;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BehaviorRecord {
  id: string;
  schoolId: typeof SCHOOL_ID;
  dateKey: string;
  monthKey: string;
  semesterCode: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  classroom: string;
  indicatorId: string;
  indicatorTitle: string;
  category: BehaviorCategory;
  type: BehaviorIndicatorType;
  pointsDelta: number;
  note: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BehaviorConductTier = 'excellent' | 'normal' | 'watch' | 'critical';

export interface BehaviorConductMeta {
  tier: BehaviorConductTier;
  label: string;
  textClass: string;
  surfaceClass: string;
}

export function getBehaviorConductLevel(score: number): BehaviorConductMeta {
  if (score >= 100) {
    return {
      tier: 'excellent',
      label: 'ดีเยี่ยม',
      textClass: 'text-emerald-800',
      surfaceClass: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    };
  }
  if (score >= 80) {
    return {
      tier: 'normal',
      label: 'ดี / ปกติ',
      textClass: 'text-sky-800',
      surfaceClass: 'bg-sky-50 border-sky-200 text-sky-800',
    };
  }
  if (score >= 60) {
    return {
      tier: 'watch',
      label: 'เฝ้าระวัง',
      textClass: 'text-amber-800',
      surfaceClass: 'bg-amber-50 border-amber-200 text-amber-800',
    };
  }
  return {
    tier: 'critical',
    label: 'ต้องดูแลพิเศษ',
    textClass: 'text-red-800',
    surfaceClass: 'bg-red-50 border-red-200 text-red-800',
  };
}

export interface StudentBehaviorSummary {
  student: Student;
  baseScore: number;
  meritPoints: number;
  demeritPoints: number;
  netScore: number;
  meritCount: number;
  demeritCount: number;
  totalEvents: number;
  conduct: BehaviorConductMeta;
  records: BehaviorRecord[];
}

export interface EffectiveStudentAttendance {
  student: Student;
  status: AttendanceStatus;
  note: string;
  facePhotoDataUrl: string;
  faceVerified: boolean;
  verifiedAtIso: string;
  parentNotified: boolean;
  recordedByName: string;
  hasExplicitRecord: boolean;
}

export const STATUS_META: Record<
  AttendanceStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    buttonActiveClass: string;
    dotColor: string;
  }
> = {
  present: {
    label: 'มาเรียนปกติ',
    shortLabel: 'มาเรียน',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    buttonActiveClass: 'bg-emerald-700 text-white border-emerald-700',
    dotColor: '#15803D',
  },
  late: {
    label: 'มาสาย',
    shortLabel: 'สาย',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    buttonActiveClass: 'bg-amber-600 text-white border-amber-600',
    dotColor: '#D97706',
  },
  leave: {
    label: 'ลากิจ / ลาป่วย',
    shortLabel: 'ลา',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    buttonActiveClass: 'bg-sky-700 text-white border-sky-700',
    dotColor: '#0369A1',
  },
  absent: {
    label: 'ขาดเรียน',
    shortLabel: 'ขาด',
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
    buttonActiveClass: 'bg-red-700 text-white border-red-700',
    dotColor: '#DC2626',
  },
};

export const LEARNING_AREAS = [
  'ภาษาไทย',
  'คณิตศาสตร์',
  'วิทยาศาสตร์และเทคโนโลยี',
  'สังคมศึกษา ศาสนา และวัฒนธรรม',
  'สุขศึกษาและพลศึกษา',
  'ศิลปะ',
  'การงานอาชีพ',
  'ภาษาต่างประเทศ',
  'กิจกรรมพัฒนาผู้เรียน',
] as const;

export type LearningArea = (typeof LEARNING_AREAS)[number];

export const SCHOOL_DAY_OPTIONS: Array<{ dayOfWeek: number; label: string; shortLabel: string }> = [
  { dayOfWeek: 1, label: 'วันจันทร์', shortLabel: 'จ.' },
  { dayOfWeek: 2, label: 'วันอังคาร', shortLabel: 'อ.' },
  { dayOfWeek: 3, label: 'วันพุธ', shortLabel: 'พ.' },
  { dayOfWeek: 4, label: 'วันพฤหัสบดี', shortLabel: 'พฤ.' },
  { dayOfWeek: 5, label: 'วันศุกร์', shortLabel: 'ศ.' },
  { dayOfWeek: 6, label: 'วันเสาร์', shortLabel: 'ส.' },
  { dayOfWeek: 7, label: 'วันอาทิตย์', shortLabel: 'อา.' },
];

export const DEFAULT_PERIOD_PRESETS: Array<{
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
}> = [
  { periodNumber: 1, label: 'คาบที่ 1', startTime: '08:30', endTime: '09:20' },
  { periodNumber: 2, label: 'คาบที่ 2', startTime: '09:20', endTime: '10:10' },
  { periodNumber: 3, label: 'คาบที่ 3', startTime: '10:20', endTime: '11:10' },
  { periodNumber: 4, label: 'คาบที่ 4', startTime: '11:10', endTime: '12:00' },
  { periodNumber: 5, label: 'คาบที่ 5', startTime: '13:00', endTime: '13:50' },
  { periodNumber: 6, label: 'คาบที่ 6', startTime: '13:50', endTime: '14:40' },
  { periodNumber: 7, label: 'คาบที่ 7', startTime: '14:40', endTime: '15:30' },
  { periodNumber: 8, label: 'คาบที่ 8', startTime: '15:30', endTime: '16:20' },
];

export interface SubjectEntity {
  id: string;
  schoolId: typeof SCHOOL_ID;
  subjectCode: string;
  subjectName: string;
  learningArea: string;
  hoursPerWeek: number;
  totalSemesterHours: number;
  active: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PeriodConfig {
  id: string;
  schoolId: typeof SCHOOL_ID;
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
  active: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimetableSlot {
  id: string;
  schoolId: typeof SCHOOL_ID;
  semesterCode: string;
  dayOfWeek: number;
  periodNumber: number;
  classroom: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherUid: string;
  teacherName: string;
  roomNote: string;
  isElective: boolean;
  studentIds: string[];
  active: boolean;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassAttendanceSession {
  id: string;
  schoolId: typeof SCHOOL_ID;
  dateKey: string;
  monthKey: string;
  semesterCode: string;
  dayOfWeek: number;
  periodNumber: number;
  slotId: string;
  classroom: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  assignedTeacherUid: string;
  assignedTeacherName: string;
  recordedByUid: string;
  recordedByName: string;
  isSubstitute: boolean;
  isCancelled: boolean;
  cancelReason: string;
  teachingNote: string;
  totalStudents: number;
  presentCount: number;
  lateCount: number;
  leaveCount: number;
  absentCount: number;
  truancyFlagCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassAttendanceRecord {
  id: string;
  schoolId: typeof SCHOOL_ID;
  sessionId: string;
  dateKey: string;
  monthKey: string;
  semesterCode: string;
  periodNumber: number;
  slotId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  classroom: string;
  status: AttendanceStatus;
  note: string;
  flagpoleStatus: AttendanceStatus;
  isTruantSuspect: boolean;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EffectiveClassStudentAttendance {
  student: Student;
  status: AttendanceStatus;
  note: string;
  flagpoleStatus: AttendanceStatus;
  isTruantSuspect: boolean;
  hasExplicitRecord: boolean;
  preFilledFromFlagpole: boolean;
  recordedByName: string;
}

