import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileJson,
  History,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AuditActionType,
  AuditLogEntry,
  BLUEPRINT_LIMITS,
  CURRENT_SEMESTER_CODE,
  INITIAL_ADMIN_USERNAME,
  ROLE_META,
  SchoolSettings,
  STANDARD_GRADE_LEVELS,
  Student,
  SubjectEntity,
  UserProfile,
  UserRole,
} from '../types/attendance';
import { computeNextGradeLevel } from '../services/attendanceService';
import { VerifiedBackupPreview } from '../services/backupService';
import { parseClassroomName } from '../utils/classrooms';
import { generateStrongStaffPassword } from '../utils/sanitize';
import { AdminControlGraphic } from './MobileGraphics';
import { ReauthVerifyModal } from './ReauthVerifyModal';

interface AdminAccessControlViewProps {
  currentUserProfile: UserProfile;
  users: UserProfile[];
  classrooms: string[];
  subjects?: SubjectEntity[];
  students?: Student[];
  schoolSettings?: SchoolSettings | null;
  auditLogs?: AuditLogEntry[];
  seedSampleCount?: number;
  onUpdateUserRole: (params: {
    targetUser: UserProfile;
    displayName: string;
    role: UserRole;
    assignedRooms: string[];
    assignedSubjects?: string[];
    active: boolean;
  }) => Promise<void>;
  onCreatePasswordUser?: (params: {
    username: string;
    password: string;
    displayName: string;
    role: UserRole;
    assignedRooms: string[];
    assignedSubjects?: string[];
  }) => Promise<UserProfile>;
  onDeleteUser?: (targetUser: UserProfile) => Promise<void>;
  onClearSeedSampleData?: () => Promise<{
    removedStudents: number;
    removedRecords: number;
    removedNotifications: number;
  }>;
  onInspectLegacyDatabase?: () => Promise<{
    legacyRoleInvitesCount: number;
  }>;
  onCleanupAndAlignDatabase?: () => Promise<{
    deletedRoleInvites: number;
    alignedUsers: number;
    syncedAdmins: number;
  }>;
  onSaveSchoolSettings?: (params: {
    currentSemesterCode: string;
    executiveLineGroupTitle: string;
  }) => Promise<SchoolSettings>;
  onPromoteStudents?: (params: {
    targetSemesterCode: string;
    graduatingGrades: string[];
    archiveCurrentSemester?: boolean;
  }) => Promise<{
    promotedCount: number;
    graduatedCount: number;
    createdClassroomsCount: number;
  }>;
  onVerifyStaffCredentials?: (username: string, password: string) => Promise<{
    ok: boolean;
    message: string;
  }>;
  onChangeStaffPassword?: (params: {
    username: string;
    currentPassword: string;
    newPassword: string;
  }) => Promise<void>;
  onToggleSemesterArchive?: (semesterCode: string, archive: boolean) => Promise<void>;
  onRevokeUserSessions?: (targetUser: UserProfile) => Promise<number>;
  onExportBackupJson?: (includePrivateContacts: boolean) => Promise<{
    fileName: string;
    totalDocuments: number;
    checksumSha256: string;
  }>;
  onVerifyBackupFile?: (rawText: string) => Promise<VerifiedBackupPreview>;
  onRestoreBackup?: (preview: VerifiedBackupPreview) => Promise<{ restoredCount: number }>;
}

const AUDIT_ACTION_META: Record<AuditActionType, { label: string; badgeClass: string }> = {
  attendance_edit: {
    label: 'แก้ไขเช็คชื่อหน้าเสาธง',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
  },
  class_attendance_edit: {
    label: 'เช็คชื่อรายคาบ',
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  },
  academic_setup: {
    label: 'รายวิชา & ตารางสอน',
    badgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
  },
  holiday_toggle: {
    label: 'วันหยุดราชการ',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  role_change: {
    label: 'สิทธิ์ผู้ใช้งาน',
    badgeClass: 'bg-purple-50 text-purple-900 border-purple-200',
  },
  semester_change: {
    label: 'เปลี่ยนภาคเรียน',
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  },
  semester_archive: {
    label: 'ปิดล็อก/ปลดล็อกภาคเรียน',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  classroom_promote: {
    label: 'เลื่อนชั้นเรียน',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
  classroom_manage: {
    label: 'จัดการระดับชั้น & ห้องเรียน',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
  },
  student_manage: {
    label: 'จัดการทะเบียนนักเรียน',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
  seed_cleanup: {
    label: 'ล้างข้อมูลตัวอย่าง',
    badgeClass: 'bg-red-50 text-red-900 border-red-200',
  },
  db_maintenance: {
    label: 'ปรับปรุงฐานข้อมูล',
    badgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
  },
  settings_update: {
    label: 'ตั้งค่าระบบ',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  behavior_indicator: {
    label: 'ตัวชี้วัดพฤติกรรม',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
  behavior_record: {
    label: 'บันทึกพฤติกรรม',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  data_export: {
    label: 'ส่งออกรายงานข้อมูล',
    badgeClass: 'bg-cyan-50 text-cyan-900 border-cyan-200',
  },
  system_backup: {
    label: 'สำรอง / กู้คืนข้อมูล',
    badgeClass: 'bg-slate-100 text-slate-900 border-slate-300',
  },
  pdpa_consent: {
    label: 'ความยินยอม PDPA',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
  security_session: {
    label: 'เซสชัน & ความปลอดภัย',
    badgeClass: 'bg-rose-50 text-rose-900 border-rose-200',
  },
};

function computeSuggestedNextSemester(currentSem: string): string {
  const match = currentSem.trim().match(/^([0-9]{4})-([12])$/);
  if (!match) return '2570-1';
  const year = Number(match[1]);
  return `${year + 1}-1`;
}

function formatAuditTimestamp(raw: unknown): string {
  if (!raw) return 'เมื่อสักครู่';
  let date: Date | null = null;
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    date = (raw as { toDate: () => Date }).toDate();
  } else if (typeof raw === 'object' && raw !== null && 'seconds' in raw && typeof (raw as { seconds: number }).seconds === 'number') {
    date = new Date((raw as { seconds: number }).seconds * 1000);
  } else if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return 'เมื่อสักครู่';
  return date.toLocaleString('th-TH', {
    year: '2-digit',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ROLE_ORDER: UserRole[] = [
  'admin',
  'advisor',
  'subject_teacher',
  'student_affairs',
  'executive',
];

const PERMISSION_MATRIX: Array<{
  module: string;
  admin: string;
  advisor: string;
  subject_teacher: string;
  student_affairs: string;
  executive: string;
}> = [
  {
    module: 'เช็คชื่อหน้าเสาธง & สรุปยอดรายห้อง',
    admin: 'ทุกห้องเรียน (เต็มสิทธิ์)',
    advisor: 'เฉพาะห้องประจำชั้นที่กำหนด (หากไม่กำหนดจะซ่อนเมนู)',
    subject_teacher: 'เฉพาะห้องประจำชั้นที่กำหนด (หากไม่กำหนดจะซ่อนเมนู)',
    student_affairs: 'ทุกห้องเรียน (เต็มสิทธิ์)',
    executive: 'ไม่แสดงเมนู (ดูสรุปในแดชบอร์ด)',
  },
  {
    module: 'เช็คชื่อในชั้นเรียน (รายคาบ)',
    admin: 'ทุกคาบ / แก้ไขย้อนหลังเกิน 7 วันได้',
    advisor: 'เฉพาะรายวิชาที่กำหนดสิทธิ์สอน (ล็อกหลัง 7 วัน)',
    subject_teacher: 'เฉพาะรายวิชาที่กำหนดสิทธิ์สอน (ล็อกหลัง 7 วัน)',
    student_affairs: 'ทุกคาบ / แก้ไขย้อนหลังเกิน 7 วันได้',
    executive: 'ไม่เข้าถึง',
  },
  {
    module: 'ติดตามขาดคาบ / หนีเรียน',
    admin: 'ทุกห้องเรียน (เต็มสิทธิ์)',
    advisor: 'เฉพาะห้องประจำชั้นที่กำหนด',
    subject_teacher: 'เฉพาะห้องประจำชั้นที่กำหนด (ถ้ามี)',
    student_affairs: 'ทุกห้องเรียน (เต็มสิทธิ์)',
    executive: 'ดูภาพรวมทั้งโรงเรียน (อ่านอย่างเดียว)',
  },
  {
    module: 'รายงาน ปพ.5 รายวิชา & เกณฑ์ 80%',
    admin: 'ทุกวิชา / ส่งออก PDF & Excel',
    advisor: 'เฉพาะวิชาที่สอน / หรือห้องประจำชั้น',
    subject_teacher: 'เฉพาะวิชาที่ได้รับสิทธิ์ / ส่งออก PDF & Excel',
    student_affairs: 'ทุกวิชา / ส่งออก PDF & Excel',
    executive: 'ทุกวิชา / ส่งออก PDF & Excel',
  },
  {
    module: 'จัดการรายวิชา & ตารางสอน',
    admin: 'ตั้งค่าคาบ รายวิชา และตารางสอน',
    advisor: 'ไม่มีสิทธิ์',
    subject_teacher: 'ไม่มีสิทธิ์',
    student_affairs: 'ตั้งค่าคาบ รายวิชา และตารางสอน',
    executive: 'ไม่มีสิทธิ์',
  },
  {
    module: 'แดชบอร์ดภาพรวม & PDF สิ้นเดือน',
    admin: 'ทุกส่วนงานทั้งโรงเรียน',
    advisor: 'รายงาน PDF เฉพาะห้องประจำชั้น',
    subject_teacher: 'รายงาน PDF เฉพาะห้องประจำชั้น (ถ้ามี)',
    student_affairs: 'ทุกส่วนงานทั้งโรงเรียน',
    executive: 'ดูภาพรวม & ดาวน์โหลด (อ่านอย่างเดียว)',
  },
  {
    module: 'พฤติกรรมนักเรียน & ตัวชี้วัด',
    admin: 'กำหนดตัวชี้วัด & บันทึกทุกห้อง',
    advisor: 'บันทึกด่วนในคาบสอน / ห้องประจำชั้น',
    subject_teacher: 'บันทึกด่วนในคาบสอน',
    student_affairs: 'กำหนดตัวชี้วัด & บันทึกทุกห้อง',
    executive: 'ดูภาพรวมคะแนน & ประวัติ (อ่านอย่างเดียว)',
  },
  {
    module: 'จัดการสิทธิ์ & ตั้งค่าระบบ',
    admin: 'กำหนดบทบาท ห้องประจำชั้น และรายวิชาของครู',
    advisor: 'ไม่มีสิทธิ์',
    subject_teacher: 'ไม่มีสิทธิ์',
    student_affairs: 'ไม่มีสิทธิ์',
    executive: 'ไม่มีสิทธิ์',
  },
];

export function AdminAccessControlView({
  currentUserProfile,
  users,
  classrooms,
  subjects = [],
  students = [],
  schoolSettings = null,
  auditLogs = [],
  seedSampleCount = 0,
  onUpdateUserRole,
  onCreatePasswordUser,
  onDeleteUser,
  onClearSeedSampleData,
  onInspectLegacyDatabase,
  onCleanupAndAlignDatabase,
  onSaveSchoolSettings,
  onPromoteStudents,
  onVerifyStaffCredentials,
  onChangeStaffPassword,
  onToggleSemesterArchive,
  onRevokeUserSessions,
  onExportBackupJson,
  onVerifyBackupFile,
  onRestoreBackup,
}: AdminAccessControlViewProps) {
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Create Username & Password user form state
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [newFullName, setNewFullName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('advisor');
  const [newUserRooms, setNewUserRooms] = useState<string[]>(classrooms[0] ? [classrooms[0]] : []);
  const didInitDefaultRoomRef = useRef(classrooms.length > 0);
  const [newUserSubjects, setNewUserSubjects] = useState<string[]>([]);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createdCredentialSummary, setCreatedCredentialSummary] = useState<{
    username: string;
    password: string;
    displayName: string;
    roleLabel: string;
    roomsText: string;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  // Delete user confirmation state
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  // Seed cleanup confirmation state
  const [confirmClearSeed, setConfirmClearSeed] = useState(false);
  const [clearingSeed, setClearingSeed] = useState(false);

  // Database alignment & legacy cleanup state
  const [legacyRoleInvitesCount, setLegacyRoleInvitesCount] = useState(0);
  const [aligningDb, setAligningDb] = useState(false);
  const [confirmAlignDb, setConfirmAlignDb] = useState(false);

  // School settings & Semester Archive state
  const [semCode, setSemCode] = useState(
    schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE
  );
  const [execTitle, setExecTitle] = useState(
    schoolSettings?.executiveLineGroupTitle || 'กลุ่มผู้บริหาร/กิจการนักเรียน'
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [archiveTargetSem, setArchiveTargetSem] = useState(
    schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE
  );
  const [togglingArchive, setTogglingArchive] = useState(false);

  // Academic rollover & grade promotion state
  const [targetPromoteSem, setTargetPromoteSem] = useState(
    computeSuggestedNextSemester(schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE)
  );
  const [graduatingGrades, setGraduatingGrades] = useState<string[]>(['ม.3', 'ม.6']);
  const [archiveOnPromote, setArchiveOnPromote] = useState(true);
  const [confirmPromote, setConfirmPromote] = useState(false);
  const [promoting, setPromoting] = useState(false);

  // Full System Backup & Restore state
  const [backupIncludePii, setBackupIncludePii] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [restorePreview, setRestorePreview] = useState<VerifiedBackupPreview | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [revokingUid, setRevokingUid] = useState<string | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  // Step-Up Reauthentication prompt state
  const [reauthRequest, setReauthRequest] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);

  // Audit log filter state
  const [auditFilter, setAuditFilter] = useState<
    | 'all'
    | 'attendance_edit'
    | 'class_attendance_edit'
    | 'academic_setup'
    | 'holiday_toggle'
    | 'role_change'
    | 'student_manage'
    | 'pdpa_consent'
    | 'security_backup'
    | 'system'
  >('all');

  useEffect(() => {
    if (schoolSettings) {
      setSemCode(schoolSettings.currentSemesterCode || CURRENT_SEMESTER_CODE);
      setExecTitle(schoolSettings.executiveLineGroupTitle || 'กลุ่มผู้บริหาร/กิจการนักเรียน');
      setTargetPromoteSem(computeSuggestedNextSemester(schoolSettings.currentSemesterCode || CURRENT_SEMESTER_CODE));
    }
  }, [schoolSettings]);

  useEffect(() => {
    if (!onInspectLegacyDatabase) return;
    onInspectLegacyDatabase()
      .then((res) => setLegacyRoleInvitesCount(res.legacyRoleInvitesCount))
      .catch(() => {});
  }, [onInspectLegacyDatabase]);

  useEffect(() => {
    if (!didInitDefaultRoomRef.current && classrooms.length > 0 && newUserRooms.length === 0) {
      didInitDefaultRoomRef.current = true;
      setNewUserRooms([classrooms[0]]);
    }
  }, [classrooms, newUserRooms.length]);

  // Edit registered user modal/panel state
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('advisor');
  const [editRooms, setEditRooms] = useState<string[]>([]);
  const [editSubjects, setEditSubjects] = useState<string[]>([]);
  const [editActive, setEditActive] = useState(true);
  const [savingUser, setSavingUser] = useState(false);
  const [copiedUsernameUid, setCopiedUsernameUid] = useState<string | null>(null);

  // Admin credential verification & password change inside Edit User panel
  const [testPasswordInput, setTestPasswordInput] = useState('');
  const [nextStaffPasswordInput, setNextStaffPasswordInput] = useState('');
  const [testingCreds, setTestingCreds] = useState(false);
  const [changingStaffPw, setChangingStaffPw] = useState(false);
  const [credDiagnostic, setCredDiagnostic] = useState<{ ok: boolean; text: string } | null>(null);

  const promotionPreview = useMemo(() => {
    const activeStudents = students.filter((s) => s.active);
    let promoted = 0;
    let graduated = 0;
    for (const stu of activeStudents) {
      const parsed = parseClassroomName(stu.classroom);
      const res = computeNextGradeLevel(parsed.gradeLevel, graduatingGrades);
      if (res.graduated || !res.nextGrade) graduated += 1;
      else promoted += 1;
    }
    return {
      totalActive: activeStudents.length,
      promoted,
      graduated,
    };
  }, [students, graduatingGrades]);

  const unalignedUsersCount = useMemo(
    () => users.filter((u) => u.needsSchemaAlignment).length,
    [users]
  );

  const filteredAuditLogs = useMemo(() => {
    if (auditFilter === 'all') return auditLogs;
    if (auditFilter === 'security_backup') {
      return auditLogs.filter(
        (l) =>
          l.actionType === 'system_backup' ||
          l.actionType === 'data_export' ||
          l.actionType === 'security_session' ||
          l.actionType === 'semester_archive'
      );
    }
    if (auditFilter === 'system') {
      return auditLogs.filter(
        (l) =>
          l.actionType === 'semester_change' ||
          l.actionType === 'semester_archive' ||
          l.actionType === 'classroom_promote' ||
          l.actionType === 'settings_update' ||
          l.actionType === 'seed_cleanup' ||
          l.actionType === 'db_maintenance'
      );
    }
    return auditLogs.filter((l) => l.actionType === auditFilter);
  }, [auditLogs, auditFilter]);

  const roleCounts = useMemo(() => {
    const counts: Record<UserRole, number> = {
      admin: 0,
      advisor: 0,
      subject_teacher: 0,
      student_affairs: 0,
      executive: 0,
    };
    for (const u of users) {
      if (u.active) counts[u.role] += 1;
    }
    return counts;
  }, [users]);

  const activeSubjects = useMemo(
    () =>
      [...subjects]
        .filter((s) => s.active)
        .sort((a, b) => a.subjectCode.localeCompare(b.subjectCode, 'th')),
    [subjects]
  );

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectEntity>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return [...users]
      .filter((u) => {
        if (!q) return true;
        const subjectMatch = u.assignedSubjects.some((id) => {
          const s = subjectMap.get(id);
          return s
            ? s.subjectCode.toLowerCase().includes(q) || s.subjectName.toLowerCase().includes(q)
            : id.toLowerCase().includes(q);
        });
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.assignedRoom.toLowerCase().includes(q) ||
          ROLE_META[u.role].label.toLowerCase().includes(q) ||
          subjectMatch
        );
      })
      .sort((a, b) => {
        const orderDiff = ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role);
        if (orderDiff !== 0) return orderDiff;
        return a.displayName.localeCompare(b.displayName, 'th');
      });
  }, [users, searchTerm, subjectMap]);

  const toggleRoomSelection = (room: string, current: string[], setter: (rooms: string[]) => void) => {
    if (current.includes(room)) {
      setter(current.filter((r) => r !== room));
    } else if (current.length < 10) {
      setter([...current, room]);
    }
  };

  const toggleSubjectSelection = (
    subjectId: string,
    current: string[],
    setter: (ids: string[]) => void
  ) => {
    if (current.includes(subjectId)) {
      setter(current.filter((id) => id !== subjectId));
    } else if (current.length < BLUEPRINT_LIMITS.MAX_ASSIGNED_SUBJECTS) {
      setter([...current, subjectId]);
    }
  };

  const openEditUser = (u: UserProfile) => {
    setEditingUser(u);
    setEditName(u.displayName);
    setEditRole(u.role);
    setEditRooms(u.assignedRooms || []);
    setEditSubjects(u.assignedSubjects || []);
    setEditActive(u.active);
    setTestPasswordInput('');
    setNextStaffPasswordInput('');
    setCredDiagnostic(null);
    setBanner(null);
  };

  const handleCopyPlainUsername = async (u: UserProfile) => {
    try {
      await navigator.clipboard.writeText(u.username);
      setCopiedUsernameUid(u.uid);
      setTimeout(() => setCopiedUsernameUid((prev) => (prev === u.uid ? null : prev)), 2000);
    } catch {
      // Ignore
    }
  };

  const handleRunVerifyCreds = async () => {
    if (!editingUser || !onVerifyStaffCredentials) return;
    if (!testPasswordInput) {
      setCredDiagnostic({ ok: false, text: 'กรุณากรอกรหัสผ่านที่ต้องการทดสอบเข้าสู่ระบบ' });
      return;
    }
    setTestingCreds(true);
    setCredDiagnostic(null);
    try {
      const res = await onVerifyStaffCredentials(editingUser.username, testPasswordInput);
      setCredDiagnostic({ ok: res.ok, text: res.message });
    } catch (err) {
      setCredDiagnostic({
        ok: false,
        text: err instanceof Error ? err.message : 'ไม่สามารถทดสอบเข้าสู่ระบบได้',
      });
    } finally {
      setTestingCreds(false);
    }
  };

  const handleRunChangeStaffPassword = async () => {
    if (!editingUser || !onChangeStaffPassword) return;
    if (!testPasswordInput || !nextStaffPasswordInput) {
      setCredDiagnostic({
        ok: false,
        text: 'กรุณากรอกทั้งรหัสผ่านเดิมและรหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)',
      });
      return;
    }
    setChangingStaffPw(true);
    setCredDiagnostic(null);
    try {
      await onChangeStaffPassword({
        username: editingUser.username,
        currentPassword: testPasswordInput,
        newPassword: nextStaffPasswordInput,
      });
      setCredDiagnostic({
        ok: true,
        text: `เปลี่ยนรหัสผ่านของ "${editingUser.username}" สำเร็จ — สามารถใช้รหัสผ่านใหม่เข้าสู่ระบบได้ทันที`,
      });
      setTestPasswordInput(nextStaffPasswordInput);
      setNextStaffPasswordInput('');
    } catch (err) {
      setCredDiagnostic({
        ok: false,
        text: err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้',
      });
    } finally {
      setChangingStaffPw(false);
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBanner(null);

    const isTeacherRoleEdit = editRole === 'advisor' || editRole === 'subject_teacher';

    if (
      isTeacherRoleEdit &&
      editActive &&
      editRooms.length === 0 &&
      editSubjects.length === 0 &&
      (classrooms.length > 0 || activeSubjects.length > 0)
    ) {
      setBanner({
        type: 'error',
        text: 'กรุณาเลือกห้องเรียนประจำชั้นอย่างน้อย 1 ห้อง หรือรายวิชาที่สอนอย่างน้อย 1 วิชา (หรือปิดการใช้งานชั่วคราว)',
      });
      return;
    }

    setSavingUser(true);
    try {
      await onUpdateUserRole({
        targetUser: editingUser,
        displayName: editName,
        role: editRole,
        assignedRooms: isTeacherRoleEdit ? editRooms : [],
        assignedSubjects: isTeacherRoleEdit ? editSubjects : [],
        active: editActive,
      });
      setBanner({
        type: 'success',
        text: `ปรับปรุงสิทธิ์ของ ${editingUser.displayName} (${ROLE_META[editRole].label}) เรียบร้อยแล้ว`,
      });
      setEditingUser(null);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกสิทธิ์ผู้ใช้งานได้',
      });
    } finally {
      setSavingUser(false);
    }
  };

  const handleConfirmClearSeedData = async () => {
    if (!onClearSeedSampleData) return;
    setClearingSeed(true);
    setBanner(null);
    try {
      const res = await onClearSeedSampleData();
      setConfirmClearSeed(false);
      setBanner({
        type: 'success',
        text: `ล้างข้อมูลตัวอย่างเริ่มต้นเรียบร้อยแล้ว (ลบนักเรียน ${res.removedStudents} คน, ประวัติเช็คชื่อ ${res.removedRecords} รายการ, แจ้งเตือน ${res.removedNotifications} รายการ)`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถล้างข้อมูลตัวอย่างได้',
      });
    } finally {
      setClearingSeed(false);
    }
  };

  const handleConfirmAlignDatabase = async () => {
    if (!onCleanupAndAlignDatabase) return;
    setAligningDb(true);
    setBanner(null);
    try {
      const res = await onCleanupAndAlignDatabase();
      setConfirmAlignDb(false);
      setLegacyRoleInvitesCount(0);
      setBanner({
        type: 'success',
        text: `ปรับปรุงและล้างฐานข้อมูลเรียบร้อยแล้ว (ลบ roleInvites เก่า ${res.deletedRoleInvites} รายการ, ปรับโครงสร้างบัญชี ${res.alignedUsers} บัญชี, ซิงค์สิทธิ์ Admin ${res.syncedAdmins} รายการ)`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถปรับปรุงฐานข้อมูลได้',
      });
    } finally {
      setAligningDb(false);
    }
  };

  const handleSaveSchoolSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveSchoolSettings) return;
    setBanner(null);
    setSavingSettings(true);
    try {
      await onSaveSchoolSettings({
        currentSemesterCode: semCode.trim(),
        executiveLineGroupTitle: execTitle.trim(),
      });
      setBanner({
        type: 'success',
        text: `บันทึกการตั้งค่าภาคเรียน (${semCode.trim()}) และกลุ่มแจ้งเตือน LINE ผู้บริหารเรียบร้อยแล้ว`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าระบบได้',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleGraduatingGrade = (grade: string) => {
    setConfirmPromote(false);
    setGraduatingGrades((prev) =>
      prev.includes(grade) ? prev.filter((g) => g !== grade) : [...prev, grade]
    );
  };

  const handleConfirmPromote = async () => {
    if (!onPromoteStudents) return;
    setReauthRequest({
      title: 'ยืนยันการเลื่อนชั้นเรียนทั้งโรงเรียน',
      description: `เลื่อนชั้น ${promotionPreview.promoted} คน เข้าสู่ภาคเรียน ${targetPromoteSem.trim()}`,
      confirmLabel: 'ยืนยันเลื่อนชั้นทันที',
      action: async () => {
        setPromoting(true);
        setBanner(null);
        try {
          const res = await onPromoteStudents({
            targetSemesterCode: targetPromoteSem.trim(),
            graduatingGrades,
            archiveCurrentSemester: archiveOnPromote,
          });
          setConfirmPromote(false);
          setBanner({
            type: 'success',
            text: `เลื่อนชั้นเรียนเข้าสู่ภาคเรียน ${targetPromoteSem.trim()} สำเร็จ: เลื่อนชั้น ${res.promotedCount} คน, จบการศึกษา ${res.graduatedCount} คน, สร้างห้องเรียนใหม่ ${res.createdClassroomsCount} ห้อง`,
          });
        } catch (err) {
          setBanner({
            type: 'error',
            text: err instanceof Error ? err.message : 'ไม่สามารถดำเนินการเลื่อนชั้นเรียนได้',
          });
        } finally {
          setPromoting(false);
        }
      },
    });
  };

  const handleToggleArchiveRequest = (sem: string, archive: boolean) => {
    if (!onToggleSemesterArchive) return;
    const clean = sem.trim();
    if (!BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(clean)) {
      setBanner({ type: 'error', text: 'รูปแบบภาคเรียนไม่ถูกต้อง (ตัวอย่าง: 2569-1)' });
      return;
    }
    setReauthRequest({
      title: archive ? `ปิดภาคเรียนและล็อกข้อมูล ${clean}` : `ปลดล็อกสิทธิ์แก้ไขภาคเรียน ${clean}`,
      description: archive
        ? 'เมื่อล็อกแล้ว ครูประจำชั้นและครูรายวิชาจะไม่สามารถแก้ไขข้อมูลในภาคเรียนนี้ได้ (ยกเว้น Admin)'
        : 'เปิดให้สามารถบันทึกหรือแก้ไขข้อมูลย้อนหลังในภาคเรียนนี้ได้อีกครั้ง',
      confirmLabel: archive ? 'ยืนยันปิดล็อกภาคเรียน' : 'ยืนยันปลดล็อก',
      action: async () => {
        setTogglingArchive(true);
        setBanner(null);
        try {
          await onToggleSemesterArchive(clean, archive);
          setBanner({
            type: 'success',
            text: archive
              ? `ปิดล็อกภาคเรียน ${clean} เป็นโหมดอ่านอย่างเดียวเรียบร้อยแล้ว`
              : `ปลดล็อกภาคเรียน ${clean} เรียบร้อยแล้ว`,
          });
        } catch (err) {
          setBanner({
            type: 'error',
            text: err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสถานะล็อกภาคเรียนได้',
          });
        } finally {
          setTogglingArchive(false);
        }
      },
    });
  };

  const handleRequestBackupExport = () => {
    if (!onExportBackupJson) return;
    setReauthRequest({
      title: 'ยืนยันการสำรองข้อมูลทั้งระบบ (.json)',
      description: backupIncludePii
        ? 'รวมข้อมูลเบอร์ติดต่อผู้ปกครอง (PII) — โปรดเก็บรักษาไฟล์ในพื้นที่ปลอดภัยตาม PDPA'
        : 'สำรองโครงสร้าง ตารางสอน รายชื่อ สถิติการมาเรียน และพฤติกรรม (ไม่รวมเบอร์ติดต่อ PII)',
      confirmLabel: 'ดาวน์โหลดไฟล์สำรอง SHA-256',
      action: async () => {
        setExportingBackup(true);
        setBanner(null);
        try {
          const res = await onExportBackupJson(backupIncludePii);
          setBanner({
            type: 'success',
            text: `ส่งออกไฟล์สำรอง "${res.fileName}" สำเร็จ (${res.totalDocuments} เอกสาร · SHA-256 ${res.checksumSha256.slice(0, 10)}...)`,
          });
        } catch (err) {
          setBanner({
            type: 'error',
            text: err instanceof Error ? err.message : 'ไม่สามารถสำรองข้อมูลได้',
          });
        } finally {
          setExportingBackup(false);
        }
      },
    });
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onVerifyBackupFile) return;
    setBanner(null);
    try {
      const rawText = await file.text();
      const verified = await onVerifyBackupFile(rawText);
      setRestorePreview(verified);
      setBanner({
        type: 'success',
        text: `ตรวจสอบไฟล์สำรองผ่าน SHA-256 (${verified.totalDocuments} เอกสาร) — กรุณาตรวจสอบสรุปก่อนกดกู้คืน`,
      });
    } catch (err) {
      setRestorePreview(null);
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไฟล์สำรองไม่ถูกต้อง',
      });
    }
  };

  const handleRequestRestoreBackup = () => {
    if (!onRestoreBackup || !restorePreview) return;
    setReauthRequest({
      title: 'ยืนยันการกู้คืนข้อมูลจากไฟล์สำรอง',
      description: `จะเขียนทับหรือสร้างเอกสารจำนวน ${restorePreview.totalDocuments} รายการจากภาคเรียน ${restorePreview.file.semesterCode || '-'}`,
      confirmLabel: 'ยืนยันกู้คืนข้อมูลเข้าสู่ระบบ',
      action: async () => {
        setRestoringBackup(true);
        setBanner(null);
        try {
          const res = await onRestoreBackup(restorePreview);
          setRestorePreview(null);
          setBanner({
            type: 'success',
            text: `กู้คืนข้อมูลสำเร็จ ${res.restoredCount} เอกสารเข้าสู่ฐานข้อมูล Firebase เรียบร้อยแล้ว`,
          });
        } catch (err) {
          setBanner({
            type: 'error',
            text: err instanceof Error ? err.message : 'กู้คืนข้อมูลไม่สำเร็จ',
          });
        } finally {
          setRestoringBackup(false);
        }
      },
    });
  };

  const handleRequestRevokeSessions = (target: UserProfile) => {
    if (!onRevokeUserSessions) return;
    setReauthRequest({
      title: `บังคับออกจากระบบทุกเครื่อง: @${target.username}`,
      description: `ผู้ใช้ "${target.displayName}" ที่ล็อกอินค้างอยู่บนเครื่องอื่นจะถูกดีดออกจากระบบทันที`,
      confirmLabel: 'ยืนยันรีเซ็ตเซสชัน',
      action: async () => {
        setRevokingUid(target.uid);
        setBanner(null);
        try {
          const nextEpoch = await onRevokeUserSessions(target);
          setBanner({
            type: 'success',
            text: `สั่งบังคับออกจากระบบทุกเครื่องของ @${target.username} สำเร็จ (Session Epoch #${nextEpoch})`,
          });
        } catch (err) {
          setBanner({
            type: 'error',
            text: err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตเซสชันได้',
          });
        } finally {
          setRevokingUid(null);
        }
      },
    });
  };

  const generateRandomPassword = () => {
    setNewPassword(generateStrongStaffPassword(12));
    setShowNewPassword(true);
  };

  const handleCreatePasswordUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreatePasswordUser) return;
    setBanner(null);
    setCopiedCred(false);

    const isTeacherRoleCreate = newUserRole === 'advisor' || newUserRole === 'subject_teacher';

    if (
      isTeacherRoleCreate &&
      newUserRooms.length === 0 &&
      newUserSubjects.length === 0 &&
      (classrooms.length > 0 || activeSubjects.length > 0)
    ) {
      setBanner({
        type: 'error',
        text: 'กรุณาเลือกห้องเรียนประจำชั้นอย่างน้อย 1 ห้อง หรือรายวิชาที่สอนอย่างน้อย 1 วิชาสำหรับครู',
      });
      return;
    }

    setCreatingUser(true);
    try {
      const created = await onCreatePasswordUser({
        username: newUsername,
        password: newPassword,
        displayName: newFullName,
        role: newUserRole,
        assignedRooms: isTeacherRoleCreate ? newUserRooms : [],
        assignedSubjects: isTeacherRoleCreate ? newUserSubjects : [],
      });
      const scopeParts: string[] = [];
      if (created.assignedRooms.length > 0) {
        scopeParts.push(`ประจำชั้น ${created.assignedRooms.join(', ')}`);
      }
      if (created.assignedSubjects.length > 0) {
        scopeParts.push(
          `สอน ${created.assignedSubjects
            .map((id) => subjectMap.get(id)?.subjectCode || id)
            .join(', ')}`
        );
      }
      setCreatedCredentialSummary({
        username: created.username || newUsername.trim().toLowerCase(),
        password: newPassword,
        displayName: created.displayName,
        roleLabel: ROLE_META[created.role].label,
        roomsText:
          created.role === 'advisor' || created.role === 'subject_teacher'
            ? scopeParts.length > 0
              ? scopeParts.join(' · ')
              : 'ยังไม่ได้กำหนดห้อง/วิชา'
            : ROLE_META[created.role].scopeLabel,
      });
      setBanner({
        type: 'success',
        text: `สร้างบัญชีผู้ใช้งาน "${created.username || newUsername.trim().toLowerCase()}" (${created.displayName}) สำเร็จ พร้อมใช้งานทันที`,
      });
      setNewUsername('');
      setNewPassword('');
      setNewFullName('');
      setNewUserRole('advisor');
      setNewUserRooms(classrooms[0] ? [classrooms[0]] : []);
      setNewUserSubjects([]);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างบัญชีผู้ใช้งานได้',
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleCopyCreatedCredentials = async () => {
    if (!createdCredentialSummary) return;
    const text = [
      `ข้อมูลเข้าสู่ระบบเช็คชื่อหน้าเสาธง — โรงเรียนธรรมโฆสิต`,
      `ชื่อผู้ใช้งาน: ${createdCredentialSummary.displayName}`,
      `บทบาท: ${createdCredentialSummary.roleLabel} (${createdCredentialSummary.roomsText})`,
      `Username: ${createdCredentialSummary.username}`,
      `Password: ${createdCredentialSummary.password}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCred(true);
    } catch {
      setCopiedCred(false);
    }
  };

  const handleConfirmDeleteUser = async (targetUser: UserProfile) => {
    if (!onDeleteUser) return;
    setDeletingUserId(targetUser.uid);
    setBanner(null);
    try {
      await onDeleteUser(targetUser);
      setConfirmDeleteUserId(null);
      setBanner({
        type: 'success',
        text: `ลบบัญชีของ ${targetUser.displayName} (@${targetUser.username}) ออกจากระบบโรงเรียนเรียบร้อยแล้ว`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบบัญชีผู้ใช้งานได้',
      });
    } finally {
      setDeletingUserId(null);
    }
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminControlGraphic
        usersCount={users.length}
        semesterCode={schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE}
      />

      {/* Banner */}
      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-700 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium hover:underline cursor-pointer shrink-0"
          >
            ปิด
          </button>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0F3D5E] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              จัดการระดับสิทธิ์การเข้าถึงและตั้งค่าระบบ (RBAC)
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              แบ่งสิทธิ์ผู้ใช้งาน 5 ระดับ ได้แก่ ผู้ดูแลระบบ, ครูที่ปรึกษาประจำห้อง, ครูผู้สอนรายวิชา, เจ้าหน้าที่งานกิจการนักเรียน และผู้บริหารสถานศึกษา
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 shrink-0">
          ผู้ใช้งานปัจจุบัน:{' '}
          <span className="font-mono font-semibold text-slate-800">
            {currentUserProfile.username || currentUserProfile.displayName}
          </span>
        </div>
      </div>

      {/* 5 Role Summary Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {ROLE_ORDER.map((roleKey) => {
          const meta = ROLE_META[roleKey];
          return (
            <div
              key={roleKey}
              className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-semibold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                  <span className="font-mono tabular-nums text-lg font-bold text-slate-900">
                    {roleCounts[roleKey]} คน
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{meta.description}</p>
              </div>
              <p className="text-[11px] font-medium text-slate-500 border-t border-slate-100 pt-2">
                ขอบเขต: {meta.scopeLabel}
              </p>
            </div>
          );
        })}
      </div>

      {/* Create Username & Password Account (Managed by Admin) */}
      {onCreatePasswordUser && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                สร้างบัญชีผู้ใช้งานด้วย Username &amp; Password (กำหนดสิทธิ์โดย Admin)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                สร้างบัญชีให้ครู (กำหนดได้ทั้งห้องประจำชั้นและรายวิชาที่สอนในการเข้าสู่ระบบครั้งเดียว) งานกิจการนักเรียน ผู้บริหาร หรือผู้ดูแลระบบรอง พร้อมใช้ Username เข้าสู่ระบบได้ทันที
              </p>
            </div>
          </div>

          <form onSubmit={handleCreatePasswordUserSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Username * <span className="text-slate-400 font-normal">(a-z, 0-9, . _ -)</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="[a-zA-Z0-9._-]{3,32}"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                  placeholder="เช่น kru.somchai"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสผ่านเริ่มต้น (อย่างน้อย 6 ตัว, ภาษาอังกฤษ) *
                  </label>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="กำหนดรหัสผ่านอย่างน้อย 6–8 ตัวอักษร"
                        className="w-full min-h-[44px] pl-3 pr-9 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-sm focus:outline-none focus:border-[#0F3D5E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showNewPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={generateRandomPassword}
                      className="min-h-[44px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      title="สุ่มรหัสผ่านเริ่มต้น"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      สุ่ม
                    </button>
                  </div>
                  {/[ก-๙]/.test(newPassword) && (
                    <p className="mt-1 text-[11px] font-medium text-red-700">
                      พบอักษรภาษาไทยในรหัสผ่าน กรุณาเปลี่ยนแป้นพิมพ์เป็นภาษาอังกฤษ
                    </p>
                  )}
                  {newPassword !== newPassword.trim() && (
                    <p className="mt-1 text-[11px] font-medium text-amber-700">
                      พบบรรทัด/ช่องว่างหน้าหรือท้ายรหัสผ่าน กรุณาลบออก
                    </p>
                  )}
                </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อ-นามสกุล / ตำแหน่ง *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="เช่น ครูสมชาย ใจดี"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ระดับสิทธิ์ในระบบ *
                </label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:border-[#0F3D5E]"
                >
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(newUserRole === 'advisor' || newUserRole === 'subject_teacher') && (
              <div className="space-y-3">
                <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-sky-900">
                      1. สิทธิ์ครูประจำชั้น (เช็คชื่อหน้าเสาธง / ติดตามขาดคาบ / PDF สิ้นเดือน) — ไม่จำเป็นต้องเลือกหากสอนเฉพาะรายวิชา
                    </p>
                    <div className="flex items-center gap-2">
                      {newUserRooms.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setNewUserRooms([])}
                            className="text-[11px] font-medium text-slate-600 hover:underline cursor-pointer"
                          >
                            ล้างห้อง
                          </button>
                          <span className="text-slate-300">|</span>
                        </>
                      )}
                      <span className="text-xs font-mono text-sky-800">
                        เลือกแล้ว {newUserRooms.length} ห้อง
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {classrooms.map((room) => {
                      const selected = newUserRooms.includes(room);
                      return (
                        <button
                          key={room}
                          type="button"
                          onClick={() => toggleRoomSelection(room, newUserRooms, setNewUserRooms)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                          ห้อง {room}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-800 shrink-0" />
                      <p className="text-xs font-semibold text-indigo-950">
                        2. สิทธิ์ครูผู้สอนรายวิชา (เช็คชื่อในชั้นเรียน / รายงาน ปพ.5 เกณฑ์ 80%) — ไม่จำเป็นต้องเลือกหากดูแลเฉพาะหน้าเสาธง
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {activeSubjects.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setNewUserSubjects(
                                activeSubjects
                                  .slice(0, BLUEPRINT_LIMITS.MAX_ASSIGNED_SUBJECTS)
                                  .map((s) => s.id)
                              )
                            }
                            className="text-[11px] font-semibold text-indigo-800 hover:underline cursor-pointer"
                          >
                            เลือกทั้งหมด
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setNewUserSubjects([])}
                            className="text-[11px] font-medium text-slate-600 hover:underline cursor-pointer"
                          >
                            ล้างวิชา
                          </button>
                        </>
                      )}
                      <span className="text-xs font-mono font-semibold text-indigo-900">
                        เลือกแล้ว {newUserSubjects.length} วิชา
                      </span>
                    </div>
                  </div>
                  {activeSubjects.length === 0 ? (
                    <p className="text-xs text-indigo-900/90 leading-relaxed">
                      ยังไม่มีรายวิชาในคลังรายวิชา สามารถสร้างบัญชีไว้ก่อนแล้วค่อยเพิ่มรายวิชาในเมนู{' '}
                      <strong>&ldquo;วิชา &amp; ตารางสอน&rdquo;</strong> แล้วกลับมากำหนดสิทธิ์รายวิชาให้ครูท่านนี้ได้ทันที
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {activeSubjects.map((subj) => {
                        const selected = newUserSubjects.includes(subj.id);
                        return (
                          <button
                            key={subj.id}
                            type="button"
                            onClick={() =>
                              toggleSubjectSelection(subj.id, newUserSubjects, setNewUserSubjects)
                            }
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                              selected
                                ? 'bg-indigo-700 border-indigo-700 text-white'
                                : 'bg-white border-indigo-200 text-slate-700 hover:bg-indigo-100/60'
                            }`}
                          >
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                            <span className="font-mono">{subj.subjectCode}</span>
                            <span>· {subj.subjectName}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingUser}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {creatingUser ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชี Username & Password'}
              </button>
            </div>
          </form>

          {createdCredentialSummary && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 text-xs text-emerald-950">
                <p className="font-bold text-sm">
                  ข้อมูลสำหรับเข้าสู่ระบบของ {createdCredentialSummary.displayName}
                </p>
                <p>
                  Username:{' '}
                  <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                    {createdCredentialSummary.username}
                  </span>{' '}
                  · Password:{' '}
                  <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                    {createdCredentialSummary.password}
                  </span>{' '}
                  · {createdCredentialSummary.roleLabel} ({createdCredentialSummary.roomsText})
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyCreatedCredentials}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedCred ? 'คัดลอกแล้ว' : 'คัดลอกส่งให้ผู้ใช้'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Registered Users Management */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0F3D5E]" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                บัญชีผู้ใช้งานในระบบ ({users.length} บัญชี)
              </h3>
              <p className="text-xs text-slate-500">
                ปรับเปลี่ยนระดับสิทธิ์หรือกำหนดห้องเรียนที่รับผิดชอบให้กับครูและบุคลากร
              </p>
            </div>
          </div>
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ค้นหาชื่อ Username บทบาท หรือห้อง..."
            className="min-h-[40px] w-full sm:w-64 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#0F3D5E]"
          />
        </div>

        {/* Inline Edit User Panel */}
        {editingUser && (
          <form
            onSubmit={handleSaveUserEdit}
            className="p-5 bg-slate-50 border-b border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCog className="w-4 h-4 text-[#0F3D5E]" />
                <h4 className="text-sm font-bold text-slate-900">
                  แก้ไขสิทธิ์: @{editingUser.username} ({editingUser.displayName})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                aria-label="ปิดหน้าต่างแก้ไขสิทธิ์"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อแสดงผล
                </label>
                <input
                  required
                  maxLength={120}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  บทบาทในระบบ
                </label>
                <select
                  value={editRole}
                  disabled={editingUser.username === INITIAL_ADMIN_USERNAME}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:opacity-60"
                >
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white flex items-center gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={editingUser.uid === currentUserProfile.uid}
                    checked={editActive}
                    onChange={(e) => setEditActive(e.target.checked)}
                    className="w-4 h-4 accent-[#0F3D5E]"
                  />
                  <span>เปิดใช้งานบัญชีนี้</span>
                </label>
              </div>
            </div>

            {(editRole === 'advisor' || editRole === 'subject_teacher') && (
              <div className="space-y-3">
                <div className="rounded-xl border border-sky-200 bg-white p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-sky-900">
                      1. สิทธิ์ครูประจำชั้นของ {editName || `@${editingUser.username}`} (เช็คชื่อหน้าเสาธง / ติดตามขาดคาบ / PDF สิ้นเดือน):
                    </p>
                    <div className="flex items-center gap-2">
                      {editRooms.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditRooms([])}
                            className="text-[11px] font-medium text-slate-600 hover:underline cursor-pointer"
                          >
                            ล้างห้อง
                          </button>
                          <span className="text-slate-300">|</span>
                        </>
                      )}
                      <span className="text-xs font-mono text-sky-800">
                        เลือกแล้ว {editRooms.length} ห้อง
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {classrooms.map((room) => {
                      const selected = editRooms.includes(room);
                      return (
                        <button
                          key={room}
                          type="button"
                          onClick={() => toggleRoomSelection(room, editRooms, setEditRooms)}
                          className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            selected
                              ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                          ห้อง {room}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-indigo-800 shrink-0" />
                      <p className="text-xs font-semibold text-indigo-950">
                        2. สิทธิ์ครูผู้สอนรายวิชาของ {editName || `@${editingUser.username}`} (เช็คชื่อในชั้นเรียน / รายงาน ปพ.5):
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {activeSubjects.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setEditSubjects(
                                activeSubjects
                                  .slice(0, BLUEPRINT_LIMITS.MAX_ASSIGNED_SUBJECTS)
                                  .map((s) => s.id)
                              )
                            }
                            className="text-[11px] font-semibold text-indigo-800 hover:underline cursor-pointer"
                          >
                            เลือกทั้งหมด
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setEditSubjects([])}
                            className="text-[11px] font-medium text-slate-600 hover:underline cursor-pointer"
                          >
                            ล้างวิชา
                          </button>
                        </>
                      )}
                      <span className="text-xs font-mono font-semibold text-indigo-900">
                        เลือกแล้ว {editSubjects.length} วิชา
                      </span>
                    </div>
                  </div>
                  {activeSubjects.length === 0 ? (
                    <p className="text-xs text-slate-600">
                      ยังไม่มีรายวิชาในคลังรายวิชา กรุณาสร้างรายวิชาในเมนู &ldquo;วิชา &amp; ตารางสอน&rdquo; ก่อนกำหนดสิทธิ์
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {activeSubjects.map((subj) => {
                        const selected = editSubjects.includes(subj.id);
                        return (
                          <button
                            key={subj.id}
                            type="button"
                            onClick={() =>
                              toggleSubjectSelection(subj.id, editSubjects, setEditSubjects)
                            }
                            className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                              selected
                                ? 'bg-indigo-700 border-indigo-700 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-indigo-50'
                            }`}
                          >
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                            <span className="font-mono">{subj.subjectCode}</span>
                            <span>· {subj.subjectName}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {(onVerifyStaffCredentials || onChangeStaffPassword) && (
              <div className="rounded-xl border border-indigo-200 bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-indigo-950">
                      ตรวจสอบสถานะการเข้าสู่ระบบ และเปลี่ยนรหัสผ่าน (Username:{' '}
                      <span className="font-mono">{editingUser.username}</span>)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      ทดสอบว่ารหัสผ่านของครูตรงกับระบบยืนยันตัวตนหรือไม่ หรือเปลี่ยนรหัสผ่านใหม่ได้ทันทีโดยไม่หลุดจากระบบ Admin
                    </p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      รหัสผ่านที่ต้องการทดสอบ / รหัสผ่านเดิม
                    </label>
                    <input
                      type="text"
                      value={testPasswordInput}
                      onChange={(e) => setTestPasswordInput(e.target.value)}
                      placeholder="กรอกรหัสผ่านของบัญชีนี้"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-xs"
                    />
                  </div>
                  {onChangeStaffPassword && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        รหัสผ่านใหม่ (ถ้าต้องการเปลี่ยน)
                      </label>
                      <input
                        type="text"
                        value={nextStaffPasswordInput}
                        onChange={(e) => setNextStaffPasswordInput(e.target.value)}
                        placeholder="อย่างน้อย 6 ตัว (ภาษาอังกฤษ)"
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {onVerifyStaffCredentials && (
                    <button
                      type="button"
                      disabled={testingCreds || changingStaffPw}
                      onClick={handleRunVerifyCreds}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {testingCreds ? 'กำลังทดสอบ...' : 'ทดสอบเข้าสู่ระบบ'}
                    </button>
                  )}
                  {onChangeStaffPassword && (
                    <button
                      type="button"
                      disabled={testingCreds || changingStaffPw || !nextStaffPasswordInput}
                      onClick={handleRunChangeStaffPassword}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {changingStaffPw ? 'กำลังเปลี่ยนรหัสผ่าน...' : 'เปลี่ยนรหัสผ่านด้วยรหัสเดิม'}
                    </button>
                  )}
                </div>

                {credDiagnostic && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                      credDiagnostic.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    {credDiagnostic.text}
                  </div>
                )}

                {credDiagnostic && !credDiagnostic.ok && (
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    หมายเหตุ: หากลืมรหัสผ่านที่ตั้งไว้ตอนสร้างบัญชี สามารถสร้างบัญชีใหม่ด้วย Username อื่น (เช่น{' '}
                    <span className="font-mono font-semibold">{editingUser.username}.1</span> หรือ{' '}
                    <span className="font-mono font-semibold">kru.{editingUser.username}</span>) ได้ทันทีด้านบน
                  </p>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingUser}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {savingUser ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลงสิทธิ์'}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100">
          {filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {users.length === 0
                ? 'ยังไม่มีบัญชีผู้ใช้งานอื่นในระบบ — สามารถสร้างบัญชี Username & Password ด้านบนได้ทันที'
                : 'ไม่พบบัญชีผู้ใช้งานที่ตรงกับคำค้นหา'}
            </div>
          ) : (
            filteredUsers.map((u) => {
              const meta = ROLE_META[u.role];
              const isSelf = u.uid === currentUserProfile.uid;
              const isBootstrap = u.username === INITIAL_ADMIN_USERNAME;
              const isConfirmingDelete = confirmDeleteUserId === u.uid;
              const isTeacherUser = u.role === 'advisor' || u.role === 'subject_teacher';
              const missingTeacherScope =
                isTeacherUser && u.assignedRooms.length === 0 && u.assignedSubjects.length === 0;
              const subjectScopeLabel = u.assignedSubjects
                .map((id) => {
                  const s = subjectMap.get(id);
                  return s ? `${s.subjectCode} ${s.subjectName}` : id;
                })
                .join(', ');
              const teacherScopeParts: string[] = [];
              if (u.assignedRooms.length > 0) {
                teacherScopeParts.push(`ประจำชั้น ${u.assignedRooms.join(', ')}`);
              }
              if (u.assignedSubjects.length > 0) {
                teacherScopeParts.push(
                  `สอน ${u.assignedSubjects.length} วิชา (${subjectScopeLabel})`
                );
              }
              return (
                <div
                  key={u.uid}
                  className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    !u.active ? 'bg-slate-50/70 opacity-70' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{u.displayName}</p>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyPlainUsername(u)}
                        title="คัดลอก Username สำหรับเข้าสู่ระบบ"
                        className="px-2 py-0.5 rounded-md border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-mono text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>{u.username}</span>
                        {copiedUsernameUid === u.uid ? (
                          <Check className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                      {u.needsSchemaAlignment && (
                        <span className="px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-medium">
                          รอปรับปรุงโครงสร้าง
                        </span>
                      )}
                      {missingTeacherScope && (
                        <span className="px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-medium">
                          ยังไม่ได้กำหนดห้อง/วิชา
                        </span>
                      )}
                      {isSelf && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                          บัญชีของคุณ
                        </span>
                      )}
                      {!u.active && (
                        <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[11px] font-medium">
                          ปิดใช้งาน
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      Username เข้าสู่ระบบ: <span className="font-mono font-semibold text-slate-700">{u.username}</span> · ขอบเขตสิทธิ์:{' '}
                      <strong className="text-slate-700">
                        {isTeacherUser
                          ? teacherScopeParts.length > 0
                            ? teacherScopeParts.join(' · ')
                            : 'ยังไม่ได้กำหนดห้องประจำชั้นหรือรายวิชาที่สอน'
                          : meta.scopeLabel}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditUser(u)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      กำหนดสิทธิ์ / ขอบเขต
                    </button>

                    {onRevokeUserSessions && u.active && (
                      <button
                        type="button"
                        disabled={revokingUid === u.uid}
                        onClick={() => handleRequestRevokeSessions(u)}
                        title="สั่งบังคับออกจากระบบทุกอุปกรณ์ที่ล็อกอินบัญชีนี้"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-900 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        {revokingUid === u.uid ? 'กำลังตัด...' : 'เตะออกทุกเครื่อง'}
                      </button>
                    )}

                    {onDeleteUser && !isSelf && !isBootstrap && (
                      !isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserId(u.uid)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-red-200 hover:bg-red-50 text-red-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          ลบ
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl p-1">
                          <button
                            type="button"
                            disabled={deletingUserId === u.uid}
                            onClick={() => handleConfirmDeleteUser(u)}
                            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                          >
                            {deletingUserId === u.uid ? 'กำลังลบ...' : 'ยืนยันลบ'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingUserId === u.uid}
                            onClick={() => setConfirmDeleteUserId(null)}
                            className="min-h-[30px] px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Database Schema Alignment & Legacy Data Cleanup Card */}
      {onCleanupAndAlignDatabase && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900">
                ปรับปรุงฐานข้อมูลให้สอดคล้องกับระบบ Username &amp; Password
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                ล้างคอลเลกชันเชิญทางอีเมลเก่า (<span className="font-mono">roleInvites</span>: {legacyRoleInvitesCount} รายการ) และปรับปรุงโครงสร้างข้อมูลบัญชีผู้ใช้ที่ค้างจากระบบอีเมลเก่า ({unalignedUsersCount} บัญชี) รวมถึงซิงค์ตารางสิทธิ์ Admin ให้ตรงกับระบบปัจจุบัน
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {!confirmAlignDb ? (
              <button
                type="button"
                onClick={() => setConfirmAlignDb(true)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {legacyRoleInvitesCount > 0 || unalignedUsersCount > 0
                  ? `ล้างข้อมูลเก่าและปรับปรุง (${legacyRoleInvitesCount + unalignedUsersCount} รายการ)`
                  : 'ตรวจสอบและซิงค์ฐานข้อมูล'}
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl p-2.5">
                <span className="text-xs font-semibold text-teal-950 px-1">
                  ยืนยันล้างข้อมูลเก่าและซิงค์ฐานข้อมูล?
                </span>
                <button
                  type="button"
                  disabled={aligningDb}
                  onClick={handleConfirmAlignDatabase}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {aligningDb ? 'กำลังปรับปรุง...' : 'ยืนยันดำเนินการ'}
                </button>
                <button
                  type="button"
                  disabled={aligningDb}
                  onClick={() => setConfirmAlignDb(false)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Seed Sample Data Cleanup Card */}
      {onClearSeedSampleData && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                จัดการข้อมูลตัวอย่างเริ่มต้น (Sample Seed Data)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {seedSampleCount > 0
                  ? `พบรายชื่อนักเรียนตัวอย่างเริ่มต้นในระบบจำนวน ${seedSampleCount} คน (พร้อมประวัติเช็คชื่อและการแจ้งเตือนจำลอง) เมื่อพร้อมนำเข้ารายชื่อนักเรียนจริงของโรงเรียนสามารถล้างข้อมูลตัวอย่างออกได้ทั้งหมดในครั้งเดียว`
                  : 'ไม่พบรายชื่อนักเรียนตัวอย่างเริ่มต้นหลงเหลืออยู่ในฐานข้อมูลแล้ว ระบบกำลังใช้งานข้อมูลจริงของโรงเรียน'}
              </p>
            </div>
          </div>

          {seedSampleCount > 0 && (
            <div className="shrink-0">
              {!confirmClearSeed ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearSeed(true)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  ล้างข้อมูลตัวอย่าง ({seedSampleCount} คน)
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  <span className="text-xs font-semibold text-red-900 px-1">
                    ยืนยันลบรายชื่อตัวอย่าง {seedSampleCount} คน?
                  </span>
                  <button
                    type="button"
                    disabled={clearingSeed}
                    onClick={handleConfirmClearSeedData}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {clearingSeed ? 'กำลังล้างข้อมูล...' : 'ยืนยันลบทันที'}
                  </button>
                  <button
                    type="button"
                    disabled={clearingSeed}
                    onClick={() => setConfirmClearSeed(false)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* School Settings: Semester & Executive LINE Group Label */}
      {onSaveSchoolSettings && (
        <form
          onSubmit={handleSaveSchoolSettingsSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-[#0F3D5E] flex items-center justify-center shrink-0">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  ตั้งค่าภาคเรียนปัจจุบัน และกลุ่มแจ้งเตือน LINE ผู้บริหาร
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  กำหนดภาคเรียนที่ใช้ในเอกสาร ปพ.5 และชื่อกลุ่ม LINE ผู้บริหารสำหรับคัดลอกสรุปยอดประจำวัน
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 shrink-0">
              ภาคเรียน {schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                รหัสภาคเรียนปัจจุบัน (เช่น 2569-1) *
              </label>
              <input
                type="text"
                required
                pattern="[0-9]{4}-[12]"
                value={semCode}
                onChange={(e) => setSemCode(e.target.value)}
                placeholder="2569-1"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-sm focus:outline-none focus:border-[#0F3D5E]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ชื่อกลุ่ม LINE ผู้บริหาร / กิจการนักเรียน
              </label>
              <input
                type="text"
                maxLength={120}
                value={execTitle}
                onChange={(e) => setExecTitle(e.target.value)}
                placeholder="กลุ่มผู้บริหาร/กิจการนักเรียน"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:border-[#0F3D5E]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingSettings ? 'กำลังบันทึกตั้งค่า...' : 'บันทึกตั้งค่าระบบ'}
            </button>
          </div>
        </form>
      )}

      {/* Semester Close / Archive Read-Only Lock Card */}
      {onToggleSemesterArchive && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
                <Archive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  ปิดภาคเรียนและล็อกข้อมูลย้อนหลัง (Semester Archive &amp; Lock)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  ภาคเรียนที่ถูกปิดล็อกจะเข้าสู่โหมดอ่านอย่างเดียวสำหรับครูทุกท่าน (ป้องกันการแก้ไขเช็คชื่อหรือคะแนนพฤติกรรมย้อนหลังหลังส่งเกรด)
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              pattern="[0-9]{4}-[12]"
              value={archiveTargetSem}
              onChange={(e) => setArchiveTargetSem(e.target.value)}
              placeholder="2569-1"
              className="w-36 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-sm"
            />
            {(schoolSettings?.archivedSemesters || []).includes(archiveTargetSem.trim()) ? (
              <button
                type="button"
                disabled={togglingArchive}
                onClick={() => handleToggleArchiveRequest(archiveTargetSem, false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                ปลดล็อกภาคเรียน {archiveTargetSem}
              </button>
            ) : (
              <button
                type="button"
                disabled={togglingArchive}
                onClick={() => handleToggleArchiveRequest(archiveTargetSem, true)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                ปิดล็อกภาคเรียน {archiveTargetSem}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-medium text-slate-500">ภาคเรียนที่ปิดล็อกแล้ว:</span>
            {(schoolSettings?.archivedSemesters || []).length === 0 ? (
              <span className="text-xs text-slate-400">ยังไม่มีภาคเรียนที่ปิดล็อก</span>
            ) : (
              (schoolSettings?.archivedSemesters || []).map((sem) => (
                <button
                  key={sem}
                  type="button"
                  onClick={() => handleToggleArchiveRequest(sem, false)}
                  title="คลิกเพื่อปลดล็อกภาคเรียนนี้"
                  className="px-2.5 py-1 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 font-mono text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>{sem}</span>
                  <span className="text-[10px] underline ml-0.5">ปลดล็อก</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Full System Backup & Verified Restore Card */}
      {(onExportBackupJson || onRestoreBackup) && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 flex items-center justify-center shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                สำรองข้อมูล &amp; กู้คืนระบบเต็มรูปแบบ (SHA-256 Backup &amp; Restore)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                ส่งออกฐานข้อมูลเป็นไฟล์ JSON พร้อมรหัสตรวจสอบความถูกต้อง SHA-256 ป้องกันไฟล์ถูกแก้ไข และกู้คืนกลับเข้าสู่ฐานข้อมูลได้ทันทีเมื่อจำเป็น (ต้องยืนยันรหัสผ่าน Admin ทุกครั้ง)
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {onExportBackupJson && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-bold text-slate-800">1. ส่งออกไฟล์สำรองระบบ (.json)</p>
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={backupIncludePii}
                    onChange={(e) => setBackupIncludePii(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#0F3D5E]"
                  />
                  <span>
                    รวมข้อมูลติดต่อผู้ปกครอง (เบอร์โทร / LINE ID) ในไฟล์สำรอง (ค่าเริ่มต้นปิดไว้ตามหลัก PDPA)
                  </span>
                </label>
                <button
                  type="button"
                  disabled={exportingBackup}
                  onClick={handleRequestBackupExport}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {exportingBackup ? 'กำลังสร้างไฟล์สำรอง...' : 'สำรองข้อมูลทั้งระบบ (.json)'}
                </button>
              </div>
            )}

            {onVerifyBackupFile && onRestoreBackup && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <p className="text-xs font-bold text-slate-800">2. กู้คืนข้อมูลจากไฟล์สำรอง (Dry-Run Verify)</p>
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleSelectRestoreFile}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={() => backupFileInputRef.current?.click()}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  เลือกไฟล์ .json เพื่อตรวจสอบ SHA-256
                </button>

                {restorePreview && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2 text-xs text-emerald-950">
                    <p className="font-semibold">
                      ตรวจสอบผ่านแล้ว: {restorePreview.totalDocuments} เอกสาร (ภาคเรียน{' '}
                      {restorePreview.file.semesterCode || '-'})
                    </p>
                    <p className="text-[11px] font-mono text-emerald-800 truncate">
                      SHA-256: {restorePreview.file.checksumSha256}
                    </p>
                    <button
                      type="button"
                      disabled={restoringBackup}
                      onClick={handleRequestRestoreBackup}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {restoringBackup ? 'กำลังกู้คืน...' : 'ยืนยันกู้คืนข้อมูลทั้งหมด'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Academic Rollover & Auto Grade Promotion */}
      {onPromoteStudents && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  เลื่อนชั้นนักเรียนขึ้นปีการศึกษาใหม่ (Classroom Auto-Promotion)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  เลื่อนระดับชั้นนักเรียนที่ยังศึกษาอยู่ทั้งหมดขึ้น 1 ชั้นโดยอัตโนมัติ (เช่น ม.1/1 → ม.2/1, ม.4/1 → ม.5/1) สร้างห้องเรียนใหม่ให้อัตโนมัติ และปิดสถานะนักเรียนชั้นที่จบการศึกษา
                </p>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ภาคเรียนเป้าหมายใหม่ (เช่น 2570-1)
              </label>
              <input
                type="text"
                pattern="[0-9]{4}-[12]"
                value={targetPromoteSem}
                onChange={(e) => {
                  setTargetPromoteSem(e.target.value);
                  setConfirmPromote(false);
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-sm focus:outline-none focus:border-[#0F3D5E]"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-1.5">
                เลือกชั้นที่จบการศึกษา (ปิดสถานะ active แทนการเลื่อนชั้น)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {STANDARD_GRADE_LEVELS.filter((g) => ['ม.3', 'ม.6'].includes(g)).map(
                  (grade) => {
                    const checked = graduatingGrades.includes(grade);
                    return (
                      <button
                        key={grade}
                        type="button"
                        onClick={() => toggleGraduatingGrade(grade)}
                        className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          checked
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                        จบ {grade}
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={archiveOnPromote}
              onChange={(e) => setArchiveOnPromote(e.target.checked)}
              className="w-4 h-4 accent-[#0F3D5E]"
            />
            <span>
              ปิดล็อกภาคเรียนปัจจุบัน ({schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE}) อัตโนมัติหลังเลื่อนชั้นเสร็จสิ้น
            </span>
          </label>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="text-slate-600">
                นักเรียนที่ศึกษาอยู่ปัจจุบัน:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {promotionPreview.totalActive} คน
                </strong>
              </span>
              <span className="text-emerald-800">
                จะเลื่อนชั้น:{' '}
                <strong className="font-mono tabular-nums">{promotionPreview.promoted} คน</strong>
              </span>
              <span className="text-amber-800">
                จะจบการศึกษา:{' '}
                <strong className="font-mono tabular-nums">{promotionPreview.graduated} คน</strong>
              </span>
            </div>

            {promotionPreview.totalActive > 0 && (
              <div>
                {!confirmPromote ? (
                  <button
                    type="button"
                    onClick={() => setConfirmPromote(true)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    ดำเนินการเลื่อนชั้นเรียน
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl p-2">
                    <span className="text-xs font-semibold text-amber-950 px-1">
                      ยืนยันเลื่อนชั้น {promotionPreview.promoted} คน เข้าสู่ {targetPromoteSem}?
                    </span>
                    <button
                      type="button"
                      disabled={promoting}
                      onClick={handleConfirmPromote}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {promoting ? 'กำลังเลื่อนชั้น...' : 'ยืนยันเลื่อนชั้นทันที'}
                    </button>
                    <button
                      type="button"
                      disabled={promoting}
                      onClick={() => setConfirmPromote(false)}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Immutable Audit Log Viewer */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-[#0F3D5E]" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                บันทึกประวัติการดำเนินการสำคัญ (Audit Trail)
              </h3>
              <p className="text-xs text-slate-500">
                บันทึกอัตโนมัติแบบแก้ไข/ลบไม่ได้ สำหรับการแก้ไขเช็คชื่อ, ส่งออกข้อมูล, PDPA, สำรองข้อมูล และความปลอดภัย ({auditLogs.length} รายการล่าสุด)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'attendance_edit', label: 'หน้าเสาธง' },
                { id: 'class_attendance_edit', label: 'เช็คชื่อรายคาบ' },
                { id: 'academic_setup', label: 'วิชา & ตารางสอน' },
                { id: 'holiday_toggle', label: 'วันหยุด' },
                { id: 'role_change', label: 'สิทธิ์ผู้ใช้' },
                { id: 'student_manage', label: 'ทะเบียนนักเรียน' },
                { id: 'pdpa_consent', label: 'PDPA' },
                { id: 'security_backup', label: 'สำรอง/ส่งออก/ความปลอดภัย' },
                { id: 'system', label: 'ภาคเรียน/ระบบ' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAuditFilter(tab.id)}
                className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                  auditFilter === tab.id
                    ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto">
          {filteredAuditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              ยังไม่มีประวัติการดำเนินการในหมวดหมู่นี้
            </div>
          ) : (
            filteredAuditLogs.slice(0, 60).map((log) => {
              const meta = AUDIT_ACTION_META[log.actionType] || AUDIT_ACTION_META.settings_update;
              return (
                <div
                  key={log.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">
                        {log.actorName}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ({ROLE_META[log.actorRole]?.shortLabel || log.actorRole})
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{log.summary}</p>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                    {formatAuditTimestamp(log.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Role Permission Matrix */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#0F3D5E]" />
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              ตารางสรุปขอบเขตสิทธิ์ทั้ง 5 บทบาท
            </h3>
            <p className="text-xs text-slate-500">
              บังคับใช้ทั้งบนหน้าจอแอปพลิเคชันและกฎความปลอดภัย Firestore Security Rules
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="text-left font-semibold px-4 py-3">ส่วนงาน / ฟีเจอร์</th>
                <th className="text-left font-semibold px-4 py-3">ผู้ดูแลระบบ</th>
                <th className="text-left font-semibold px-4 py-3">ครูที่ปรึกษา</th>
                <th className="text-left font-semibold px-4 py-3">ครูผู้สอนรายวิชา</th>
                <th className="text-left font-semibold px-4 py-3">งานกิจการนักเรียน</th>
                <th className="text-left font-semibold px-4 py-3">ผู้บริหาร</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.module}>
                  <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                    {row.module}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{row.admin}</td>
                  <td className="px-4 py-3 text-sky-900">{row.advisor}</td>
                  <td className="px-4 py-3 text-indigo-900">{row.subject_teacher}</td>
                  <td className="px-4 py-3 text-emerald-900">{row.student_affairs}</td>
                  <td className="px-4 py-3 text-amber-900">{row.executive}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ReauthVerifyModal
        open={Boolean(reauthRequest)}
        title={reauthRequest?.title || ''}
        description={reauthRequest?.description || ''}
        confirmLabel={reauthRequest?.confirmLabel}
        username={currentUserProfile.username}
        onClose={() => setReauthRequest(null)}
        onVerified={async () => {
          if (reauthRequest) {
            await reauthRequest.action();
          }
        }}
      />
    </div>
  );
}
