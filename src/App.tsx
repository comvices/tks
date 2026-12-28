import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BellRing,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  KeyRound,
  LogOut,
  Menu,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  classifyFirestoreError,
  db,
  FirestoreErrorSummary,
  logFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './firebase';
import {
  bulkDeleteStudentsAndRelatedData,
  bulkSaveRoomPdpaConsent,
  changeOwnPassword,
  changeStaffPasswordWithCurrent,
  checkBootstrapStatus,
  checkNeedsSeed,
  cleanupAndAlignDatabase,
  clearSeedSampleData,
  confirmDailySummary,
  createGradeLevelWithRooms,
  createStudentWithContact,
  createUsernamePasswordUser,
  deleteBehaviorIndicator,
  deleteBehaviorRecord,
  deleteClassroomAndCleanup,
  deleteGradeLevelAndClassrooms,
  deleteStaffUserAccount,
  deleteStudentAndRelatedData,
  editClassroomAndCascade,
  ensureDefaultBehaviorIndicatorsIfEmpty,
  ensureDefaultClassroomsIfEmpty,
  ensureUserAndAdmin,
  getSeedRosterIds,
  getStudentPrivateContact,
  importStudentsFromExcel,
  initializeFirstAdminAccount,
  inspectLegacyDatabaseState,
  logAuditEvent,
  normalizeUserProfile,
  promoteStudentsToNextGrade,
  recordStudentBehaviors,
  renameGradeLevelAndCascade,
  revokeUserSessions,
  saveBehaviorBaseScoreSetting,
  savePdpaConsent,
  saveSchoolSettings,
  saveStudentAttendance,
  seedDefaultBehaviorIndicators,
  seedInitialSchoolData,
  prepareClassroomLineSummary,
  prepareExecutiveLineSummary,
  toggleBehaviorIndicatorActive,
  toggleClassroomActive,
  toggleSchoolHoliday,
  toggleSemesterArchive,
  updateUserRoleAssignment,
  updateStudentInfo,
  upsertBehaviorIndicator,
  upsertClassroom,
  usernameToAuthEmail,
  verifyStaffCredentials,
} from './services/attendanceService';
import {
  deleteSubject,
  deleteTimetableSlot,
  getSlotEnrolledStudents,
  makeSessionId,
  saveClassPeriodAttendance,
  seedDefaultAcademicStructure,
  sendTruancyLineAlert,
  togglePeriodCancelled,
  upsertPeriodConfig,
  upsertSubject,
  upsertTimetableSlot,
} from './services/classroomAttendanceService';
import {
  exportFullSystemBackupJson,
  exportStatisticalWorkbookExcel,
  restoreSystemBackup,
  verifyBackupJsonFile,
} from './services/backupService';
import {
  clearOfflineQueue,
  enqueueOfflineOperation,
  isOfflineOrNetworkError,
  markOfflineOperationFailed,
  OfflineQueueItem,
  removeOfflineOperation,
  subscribeOfflineQueue,
} from './services/offlineQueueService';
import {
  dispatchBrowserNotification,
  getDefaultNotificationPrefs,
  getNotificationPrefs,
  hasSentDailyAlert,
  markDailyAlertSent,
  NotificationPrefs,
  saveNotificationPrefs,
} from './services/notificationService';
import {
  AttendanceDay,
  AttendanceRecord,
  AttendanceStatus,
  AuditLogEntry,
  BehaviorIndicator,
  BehaviorRecord,
  ClassAttendanceRecord,
  ClassAttendanceSession,
  ClassroomEntity,
  CURRENT_SEMESTER_CODE,
  DEFAULT_BEHAVIOR_BASE_SCORE,
  INITIAL_ADMIN_USERNAME,
  PdpaConsentRecord,
  PeriodConfig,
  ROLE_META,
  SCHOOL_ID,
  SCHOOL_LOCATION,
  SCHOOL_LOGO_URL,
  SCHOOL_NAME,
  SchoolSettings,
  Student,
  SubjectEntity,
  TimetableSlot,
  UserProfile,
  UserRole,
} from './types/attendance';
import { mergeDynamicClassrooms } from './utils/classrooms';
import { getTodayDateKey } from './utils/thaiDates';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/SignInScreen';
import { RollCallView } from './components/RollCallView';
import { ClassRollCallView } from './components/ClassRollCallView';
import { TruancyMonitorView } from './components/TruancyMonitorView';
import { SubjectReport80View } from './components/SubjectReport80View';
import { AcademicSetupView } from './components/AcademicSetupView';
import { ExecutiveDashboardView } from './components/ExecutiveDashboardView';
import { MonthlyPdfReportView } from './components/MonthlyPdfReportView';
import { StudentsManageView } from './components/StudentsManageView';
import { BehaviorManageView } from './components/BehaviorManageView';
import { TeacherStatsView } from './components/TeacherStatsView';
import { AdminAccessControlView } from './components/AdminAccessControlView';
import { StudentAttendanceModal } from './components/StudentAttendanceModal';
import { PdpaConsentModal } from './components/PdpaConsentModal';
import { SecurityAndAlertsModal } from './components/SecurityAndAlertsModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import {
  MenuDrawerBannerGraphic,
  MobileCanvasLineArtBackdrop,
  PastelEffectTone,
  TeacherMobilePhotoHeader,
  TopCornerPastelSavingEffect,
} from './components/MobileGraphics';

type ActiveTab =
  | 'rollcall'
  | 'class_rollcall'
  | 'truancy_monitor'
  | 'subject_reports'
  | 'dashboard'
  | 'reports'
  | 'students'
  | 'academic_setup'
  | 'behavior'
  | 'teacher_stats'
  | 'admin_users';

type NavGroupId = 'daily' | 'reports' | 'manage';

const NAV_GROUP_ORDER: NavGroupId[] = ['daily', 'reports', 'manage'];

const NAV_GROUP_LABELS: Record<NavGroupId, string> = {
  daily: 'ปฏิบัติงานประจำวัน',
  reports: 'ภาพรวม & รายงาน',
  manage: 'ทะเบียน & ตั้งค่าระบบ',
};

const NAV_GROUP_ICON_STYLES: Record<NavGroupId, string> = {
  daily: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  reports: 'bg-sky-50 text-[#0F3D5E] border-sky-200/70',
  manage: 'bg-amber-50 text-amber-700 border-amber-200/70',
};

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof ClipboardCheck;
  group: NavGroupId;
  roles: UserRole[];
}> = [
  // 1. ปฏิบัติงานประจำวัน (เช็คชื่อเช้า -> เช็คชื่อรายคาบ -> ติดตามขาดคาบ -> บันทึกพฤติกรรม)
  {
    id: 'rollcall',
    label: 'เช็คชื่อหน้าเสาธง',
    shortLabel: 'หน้าเสาธง',
    icon: ClipboardCheck,
    group: 'daily',
    roles: ['admin', 'advisor', 'subject_teacher', 'student_affairs'],
  },
  {
    id: 'class_rollcall',
    label: 'เช็คชื่อในชั้นเรียน',
    shortLabel: 'เช็คชื่อคาบ',
    icon: ClipboardList,
    group: 'daily',
    roles: ['admin', 'subject_teacher', 'advisor', 'student_affairs'],
  },
  {
    id: 'truancy_monitor',
    label: 'ติดตามขาดคาบ / หนีเรียน',
    shortLabel: 'ติดตาม',
    icon: ShieldAlert,
    group: 'daily',
    roles: ['admin', 'advisor', 'subject_teacher', 'student_affairs', 'executive'],
  },
  {
    id: 'behavior',
    label: 'พฤติกรรมนักเรียน',
    shortLabel: 'พฤติกรรม',
    icon: Award,
    group: 'daily',
    roles: ['admin', 'student_affairs', 'executive'],
  },
  {
    id: 'teacher_stats',
    label: 'สถิติการมาเรียน',
    shortLabel: 'สถิติ',
    icon: BarChart3,
    group: 'reports',
    roles: ['advisor', 'subject_teacher'],
  },
  // 2. ภาพรวม & รายงานสรุป (แดชบอร์ดภาพรวม -> รายงาน PDF สิ้นเดือน -> ปพ.5 เกณฑ์ 80%)
  {
    id: 'dashboard',
    label: 'แดชบอร์ดภาพรวมระบบ',
    shortLabel: 'แดชบอร์ด',
    icon: BarChart3,
    group: 'reports',
    roles: ['admin', 'student_affairs', 'executive'],
  },
  {
    id: 'reports',
    label: 'รายงาน PDF สิ้นเดือน',
    shortLabel: 'รายงาน PDF',
    icon: FileDown,
    group: 'reports',
    roles: ['admin', 'advisor', 'subject_teacher', 'student_affairs', 'executive'],
  },
  {
    id: 'subject_reports',
    label: 'ปพ.5 รายวิชา & เกณฑ์ 80%',
    shortLabel: 'ปพ.5 (80%)',
    icon: BookOpen,
    group: 'reports',
    roles: ['admin', 'subject_teacher', 'advisor', 'student_affairs', 'executive'],
  },
  // 3. ทะเบียน & ตั้งค่าระบบ (ข้อมูลนักเรียน -> วิชา & ตารางสอน -> สิทธิ์ผู้ใช้ & ตั้งค่าระบบ)
  {
    id: 'students',
    label: 'ทะเบียนนักเรียน',
    shortLabel: 'นักเรียน',
    icon: Users,
    group: 'manage',
    roles: ['admin', 'student_affairs'],
  },
  {
    id: 'academic_setup',
    label: 'วิชา & ตารางสอน',
    shortLabel: 'ตารางสอน',
    icon: CalendarClock,
    group: 'manage',
    roles: ['admin', 'student_affairs'],
  },
  {
    id: 'admin_users',
    label: 'จัดการสิทธิ์ & ตั้งค่าระบบ',
    shortLabel: 'จัดการสิทธิ์',
    icon: ShieldCheck,
    group: 'manage',
    roles: ['admin'],
  },
];

const MOBILE_GRID_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};

function getDefaultTabForProfile(profile: UserProfile): ActiveTab {
  if (profile.role === 'executive') return 'dashboard';
  if (profile.role === 'advisor' || profile.role === 'subject_teacher') {
    if (profile.assignedRooms.length > 0) return 'rollcall';
    if (profile.assignedSubjects.length > 0 || profile.role === 'subject_teacher') {
      return 'class_rollcall';
    }
    return 'rollcall';
  }
  return 'rollcall';
}

function AttendanceAppContent() {
  const prefersReducedMotion = useReducedMotion();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsEmailProviderSetup, setNeedsEmailProviderSetup] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [dbError, setDbError] = useState<FirestoreErrorSummary | null>(null);
  const [bootstrapWarning, setBootstrapWarning] = useState<FirestoreErrorSummary | null>(null);
  const [listenerRetryKey, setListenerRetryKey] = useState(0);

  const [activeTab, setActiveTab] = useState<ActiveTab>('rollcall');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateKey());

  const [students, setStudents] = useState<Student[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomEntity[]>([]);
  const [attendanceDays, setAttendanceDays] = useState<AttendanceDay[]>([]);
  const [allRecords, setAllRecords] = useState<AttendanceRecord[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [bootstrapInitialized, setBootstrapInitialized] = useState(true);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [behaviorIndicators, setBehaviorIndicators] = useState<BehaviorIndicator[]>([]);
  const [behaviorRecords, setBehaviorRecords] = useState<BehaviorRecord[]>([]);
  const [periodConfigs, setPeriodConfigs] = useState<PeriodConfig[]>([]);
  const [subjects, setSubjects] = useState<SubjectEntity[]>([]);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);
  const [classSessions, setClassSessions] = useState<ClassAttendanceSession[]>([]);
  const [classRecords, setClassRecords] = useState<ClassAttendanceRecord[]>([]);
  const [pdpaConsents, setPdpaConsents] = useState<PdpaConsentRecord[]>([]);
  const [selectedStudentModal, setSelectedStudentModal] = useState<Student | null>(null);
  const [pdpaModalStudent, setPdpaModalStudent] = useState<Student | null>(null);
  const [showSecurityAlertsModal, setShowSecurityAlertsModal] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [queueSyncing, setQueueSyncing] = useState(false);
  const syncingQueueRef = useRef(false);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() =>
    getDefaultNotificationPrefs('advisor')
  );
  const isOnline = useOnlineStatus();
  const [showMobileMenuDrawer, setShowMobileMenuDrawer] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const migratedClassroomsRef = useRef(false);
  const seededIndicatorsRef = useRef(false);
  const [isGlobalSaving, setIsGlobalSaving] = useState(false);
  const [globalSavingTone, setGlobalSavingTone] = useState<PastelEffectTone>('rose');
  const [globalSavingLabel, setGlobalSavingLabel] = useState<string | undefined>(undefined);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const savingCountRef = useRef(0);
  const saveStartedAtRef = useRef(0);
  const hideSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktopViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    return () => {
      if (hideSaveTimerRef.current !== null) {
        window.clearTimeout(hideSaveTimerRef.current);
      }
    };
  }, []);

  const triggerColorCircleFlash = (tone: PastelEffectTone, label?: string) => {
    if (hideSaveTimerRef.current !== null) {
      window.clearTimeout(hideSaveTimerRef.current);
      hideSaveTimerRef.current = null;
    }
    saveStartedAtRef.current = Date.now();
    setGlobalSavingTone(tone);
    setGlobalSavingLabel(label);
    setIsGlobalSaving(true);
    if (savingCountRef.current === 0) {
      const duration = prefersReducedMotion ? 180 : 520;
      hideSaveTimerRef.current = window.setTimeout(() => {
        hideSaveTimerRef.current = null;
        if (savingCountRef.current === 0) {
          setIsGlobalSaving(false);
        }
      }, duration);
    }
  };

  const withSavingIndicator = async <T,>(
    fn: () => Promise<T>,
    tone: PastelEffectTone = 'rose',
    label?: string
  ): Promise<T> => {
    if (hideSaveTimerRef.current !== null) {
      window.clearTimeout(hideSaveTimerRef.current);
      hideSaveTimerRef.current = null;
    }
    saveStartedAtRef.current = Date.now();
    savingCountRef.current += 1;
    setGlobalSavingTone(tone);
    setGlobalSavingLabel(label);
    setIsGlobalSaving(true);
    try {
      return await fn();
    } finally {
      savingCountRef.current = Math.max(0, savingCountRef.current - 1);
      if (savingCountRef.current === 0) {
        const minDuration = prefersReducedMotion ? 180 : 520;
        const elapsed = Date.now() - saveStartedAtRef.current;
        const remaining = Math.max(0, minDuration - elapsed);
        if (remaining === 0) {
          setIsGlobalSaving(false);
        } else {
          hideSaveTimerRef.current = window.setTimeout(() => {
            hideSaveTimerRef.current = null;
            if (savingCountRef.current === 0) {
              setIsGlobalSaving(false);
            }
          }, remaining);
        }
      }
    }
  };

  const refreshBootstrapStatus = async () => {
    const res = await checkBootstrapStatus();
    if (res.status === 'error') {
      setBootstrapWarning(res.errorSummary || null);
    } else {
      setBootstrapWarning(null);
      setBootstrapInitialized(res.status === 'initialized');
    }
    return res;
  };

  const handleListenerError = (err: unknown, op: OperationType, path: string) => {
    logFirestoreError(err, op, path);
    setDbError(classifyFirestoreError(err, path));
    setDataLoading(false);
  };

  const handleRetryDatabase = async () => {
    setDbError(null);
    setBootstrapWarning(null);
    await testFirestoreConnection();
    await refreshBootstrapStatus();
    setListenerRetryKey((k) => k + 1);
  };

  useEffect(() => {
    testFirestoreConnection().then((online) => {
      if (!online) {
        setBootstrapWarning({
          code: 'offline',
          title: 'ไม่สามารถเชื่อมต่อฐานข้อมูล Firebase ได้',
          message:
            'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต หรือปิดส่วนขยายบล็อกโฆษณา/ไฟร์วอลล์ที่อาจบล็อกการเชื่อมต่อฐานข้อมูล แล้วกดลองเชื่อมต่อใหม่',
          path: 'test/connection',
        });
      }
    });
    refreshBootstrapStatus();

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setUserProfile(null);
        setAllUsers([]);
        setPdpaConsents([]);
        setDbError(null);
        refreshBootstrapStatus();
        setAuthReady(true);
        setDataLoading(false);
        return;
      }

      let signedInProfileReady = false;
      try {
        setAuthError(null);
        setDbError(null);
        const profile = await ensureUserAndAdmin(firebaseUser);
        try {
          window.localStorage.setItem(
            `dk_session_epoch_${firebaseUser.uid}`,
            String(profile.sessionEpoch || 1)
          );
        } catch {
          // Ignore storage errors
        }
        setBootstrapInitialized(true);
        setBootstrapWarning(null);
        setUser(firebaseUser);
        setUserProfile(profile);
        setActiveTab(getDefaultTabForProfile(profile));
        signedInProfileReady = true;

        if (profile.active && (profile.role === 'admin' || profile.role === 'student_affairs')) {
          const needsSeed = await checkNeedsSeed();
          if (needsSeed) {
            setSeeding(true);
            try {
              await seedInitialSchoolData(firebaseUser, profile.displayName);
            } finally {
              setSeeding(false);
            }
          }
        }
      } catch (err) {
        if (signedInProfileReady) {
          setDbError(classifyFirestoreError(err, 'seedInitialSchoolData'));
        } else {
          setAuthError(err instanceof Error ? err.message : 'ไม่สามารถยืนยันตัวตนกับ Firebase ได้');
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const userUid = user?.uid ?? null;
  const userActive = Boolean(userProfile?.active);
  const userRole = userProfile?.role ?? null;

  // Real-time listener on own user profile so admin role & sessionEpoch revocations apply live
  useEffect(() => {
    if (!authReady || !userUid) return;
    const unsubSelf = onSnapshot(
      doc(db, 'users', userUid),
      (snap) => {
        if (snap.exists()) {
          const nextProfile = normalizeUserProfile(snap.data() as Record<string, unknown>);
          const remoteEpoch = nextProfile.sessionEpoch || 1;
          try {
            const epochKey = `dk_session_epoch_${userUid}`;
            const rawLocalEpoch = window.localStorage.getItem(epochKey);
            if (!rawLocalEpoch) {
              window.localStorage.setItem(epochKey, String(remoteEpoch));
            } else {
              const localEpoch = Number(rawLocalEpoch) || 1;
              if (remoteEpoch > localEpoch) {
                window.localStorage.removeItem(epochKey);
                setAuthError(
                  'เซสชันของคุณถูกสั่งออกจากระบบจากอุปกรณ์อื่นหรือผู้ดูแลระบบ กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
                );
                void signOut(auth);
                return;
              }
            }
          } catch {
            // Ignore storage errors
          }

          setUserProfile((prev) => {
            if (
              prev &&
              prev.uid === nextProfile.uid &&
              prev.username === nextProfile.username &&
              prev.displayName === nextProfile.displayName &&
              prev.role === nextProfile.role &&
              prev.active === nextProfile.active &&
              (prev.sessionEpoch || 1) === (nextProfile.sessionEpoch || 1) &&
              prev.assignedRoom === nextProfile.assignedRoom &&
              prev.assignedRooms.join('|') === nextProfile.assignedRooms.join('|') &&
              prev.assignedSubjects.join('|') === nextProfile.assignedSubjects.join('|')
            ) {
              return prev;
            }
            return nextProfile;
          });
        }
      },
      (err) => handleListenerError(err, OperationType.GET, `users/${userUid}`)
    );
    return () => unsubSelf();
  }, [authReady, userUid, listenerRetryKey]);

  // Real-time Firestore listeners (only active when authenticated & profile ready & active)
  useEffect(() => {
    if (!authReady || !userUid || !userActive || seeding) return;

    setDataLoading(true);
    setDbError(null);
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 4) {
        setDataLoading(false);
        setDbError(null);
      }
    };

    const classroomsQ = query(
      collection(db, 'classrooms'),
      where('schoolId', '==', SCHOOL_ID),
      limit(100)
    );
    const unsubClassrooms = onSnapshot(
      classroomsQ,
      (snap) => {
        setClassrooms(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassroomEntity, 'id'>) }))
        );
        markLoaded();
      },
      (err) => handleListenerError(err, OperationType.LIST, 'classrooms')
    );

    const studentsQ = query(
      collection(db, 'students'),
      where('schoolId', '==', SCHOOL_ID),
      limit(1500)
    );
    const unsubStudents = onSnapshot(
      studentsQ,
      (snap) => {
        setStudents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
        markLoaded();
      },
      (err) => handleListenerError(err, OperationType.LIST, 'students')
    );

    const daysQ = query(
      collection(db, 'attendanceDays'),
      where('schoolId', '==', SCHOOL_ID),
      limit(400)
    );
    const unsubDays = onSnapshot(
      daysQ,
      (snap) => {
        setAttendanceDays(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceDay, 'id'>) }))
        );
        markLoaded();
      },
      (err) => handleListenerError(err, OperationType.LIST, 'attendanceDays')
    );

    const recordsQ = query(
      collection(db, 'attendanceRecords'),
      where('schoolId', '==', SCHOOL_ID),
      limit(5000)
    );
    const unsubRecords = onSnapshot(
      recordsQ,
      (snap) => {
        setAllRecords(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
        );
        markLoaded();
      },
      (err) => handleListenerError(err, OperationType.LIST, 'attendanceRecords')
    );

    const settingsRef = doc(db, 'schoolSettings', SCHOOL_ID);
    const unsubSettings = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          setSchoolSettings({ id: snap.id, ...(snap.data() as Omit<SchoolSettings, 'id'>) });
        } else {
          setSchoolSettings(null);
        }
      },
      (err) => handleListenerError(err, OperationType.GET, `schoolSettings/${SCHOOL_ID}`)
    );

    const indicatorsQ = query(
      collection(db, 'behaviorIndicators'),
      where('schoolId', '==', SCHOOL_ID),
      limit(200)
    );
    const unsubIndicators = onSnapshot(
      indicatorsQ,
      (snap) => {
        setBehaviorIndicators(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BehaviorIndicator, 'id'>) }))
        );
      },
      (err) => handleListenerError(err, OperationType.LIST, 'behaviorIndicators')
    );

    const behaviorRecordsQ = query(
      collection(db, 'behaviorRecords'),
      where('schoolId', '==', SCHOOL_ID),
      limit(3000)
    );
    const unsubBehaviorRecords = onSnapshot(
      behaviorRecordsQ,
      (snap) => {
        setBehaviorRecords(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BehaviorRecord, 'id'>) }))
        );
      },
      (err) => handleListenerError(err, OperationType.LIST, 'behaviorRecords')
    );

    const periodConfigsQ = query(
      collection(db, 'periodConfigs'),
      where('schoolId', '==', SCHOOL_ID),
      limit(30)
    );
    const unsubPeriodConfigs = onSnapshot(
      periodConfigsQ,
      (snap) => {
        setPeriodConfigs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PeriodConfig, 'id'>) }))
        );
      },
      (err) => handleListenerError(err, OperationType.LIST, 'periodConfigs')
    );

    const subjectsQ = query(
      collection(db, 'subjects'),
      where('schoolId', '==', SCHOOL_ID),
      limit(300)
    );
    const unsubSubjects = onSnapshot(
      subjectsQ,
      (snap) => {
        setSubjects(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubjectEntity, 'id'>) })));
      },
      (err) => handleListenerError(err, OperationType.LIST, 'subjects')
    );

    const slotsQ = query(
      collection(db, 'timetableSlots'),
      where('schoolId', '==', SCHOOL_ID),
      limit(1000)
    );
    const unsubSlots = onSnapshot(
      slotsQ,
      (snap) => {
        setTimetableSlots(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TimetableSlot, 'id'>) }))
        );
      },
      (err) => handleListenerError(err, OperationType.LIST, 'timetableSlots')
    );

    const classSessionsQ = query(
      collection(db, 'classAttendanceSessions'),
      where('schoolId', '==', SCHOOL_ID),
      limit(3000)
    );
    const unsubClassSessions = onSnapshot(
      classSessionsQ,
      (snap) => {
        setClassSessions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassAttendanceSession, 'id'>) }))
        );
      },
      (err) => handleListenerError(err, OperationType.LIST, 'classAttendanceSessions')
    );

    const classRecordsQ = query(
      collection(db, 'classAttendanceRecords'),
      where('schoolId', '==', SCHOOL_ID),
      limit(5000)
    );
    const unsubClassRecords = onSnapshot(
      classRecordsQ,
      (snap) => {
        setClassRecords(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassAttendanceRecord, 'id'>) }))
        );
      },
      (err) => handleListenerError(err, OperationType.LIST, 'classAttendanceRecords')
    );

    const pdpaQ = query(
      collection(db, 'pdpaConsents'),
      where('schoolId', '==', SCHOOL_ID),
      limit(1500)
    );
    const unsubPdpa = onSnapshot(
      pdpaQ,
      (snap) => {
        setPdpaConsents(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PdpaConsentRecord, 'id'>) }))
        );
      },
      (err) => handleListenerError(err, OperationType.LIST, 'pdpaConsents')
    );

    return () => {
      unsubClassrooms();
      unsubStudents();
      unsubDays();
      unsubRecords();
      unsubSettings();
      unsubIndicators();
      unsubBehaviorRecords?.();
      unsubPeriodConfigs();
      unsubSubjects();
      unsubSlots();
      unsubClassSessions();
      unsubClassRecords();
      unsubPdpa();
    };
  }, [authReady, userUid, userActive, seeding, listenerRetryKey]);

  // Admin-only listener for user accounts
  useEffect(() => {
    if (!authReady || !userUid || !userActive || userRole !== 'admin') return;

    const usersQ = query(collection(db, 'users'), where('schoolId', '==', SCHOOL_ID), limit(300));
    const unsubUsers = onSnapshot(
      usersQ,
      (snap) => {
        setAllUsers(snap.docs.map((d) => normalizeUserProfile(d.data() as Record<string, unknown>)));
      },
      (err) => handleListenerError(err, OperationType.LIST, 'users')
    );

    return () => {
      unsubUsers();
    };
  }, [authReady, userUid, userActive, userRole, listenerRetryKey]);

  // Audit logs listener for Admin, Student Affairs & Executive
  useEffect(() => {
    if (!authReady || !userUid || !userActive) return;
    if (userRole !== 'admin' && userRole !== 'student_affairs' && userRole !== 'executive') {
      setAuditLogs([]);
      return;
    }

    const getLogTimeMs = (raw: unknown): number => {
      if (!raw || typeof raw !== 'object') return 0;
      if ('seconds' in raw && typeof (raw as { seconds: number }).seconds === 'number') {
        return (raw as { seconds: number }).seconds * 1000;
      }
      return 0;
    };

    const logsQ = query(
      collection(db, 'auditLogs'),
      where('schoolId', '==', SCHOOL_ID),
      limit(200)
    );
    const unsubLogs = onSnapshot(
      logsQ,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogEntry, 'id'>) }))
          .sort((a, b) => getLogTimeMs(b.createdAt) - getLogTimeMs(a.createdAt))
          .slice(0, 200);
        setAuditLogs(items);
      },
      (err) => handleListenerError(err, OperationType.LIST, 'auditLogs')
    );

    return () => unsubLogs();
  }, [authReady, userUid, userActive, userRole, listenerRetryKey]);

  // Auto-populate classrooms collection once for existing databases (Admin & Student Affairs only)
  useEffect(() => {
    if (!authReady || !user || !userProfile || seeding || dataLoading) return;
    if (userProfile.role !== 'admin' && userProfile.role !== 'student_affairs') return;
    if (classrooms.length === 0 && !migratedClassroomsRef.current) {
      migratedClassroomsRef.current = true;
      ensureDefaultClassroomsIfEmpty(user, students);
    }
    if (behaviorIndicators.length === 0 && !seededIndicatorsRef.current) {
      seededIndicatorsRef.current = true;
      ensureDefaultBehaviorIndicatorsIfEmpty(user);
    }
  }, [authReady, user, userProfile, seeding, dataLoading, classrooms.length, students, behaviorIndicators.length]);

  const activeClassrooms = useMemo(
    () => mergeDynamicClassrooms(classrooms, students),
    [classrooms, students]
  );

  const isTeacherRole =
    userProfile?.role === 'advisor' || userProfile?.role === 'subject_teacher';

  // For teachers, homeroomFilter is an array (possibly empty [] for subject-only teachers);
  // for admin/student_affairs/executive it is undefined (unrestricted school-wide access).
  const homeroomFilter = useMemo(
    () => (isTeacherRole && userProfile ? userProfile.assignedRooms : undefined),
    [isTeacherRole, userProfile]
  );

  const hasHomeroomScope =
    userProfile?.role === 'admin' ||
    userProfile?.role === 'student_affairs' ||
    Boolean(homeroomFilter && homeroomFilter.length > 0);

  const teacherAssignedSubjectIds = useMemo(() => {
    if (!isTeacherRole || !userProfile) return undefined;
    if (userProfile.assignedSubjects.length > 0) {
      return new Set(userProfile.assignedSubjects);
    }
    const fallback = new Set<string>();
    for (const slot of timetableSlots) {
      if (
        slot.active &&
        (slot.teacherUid === userProfile.uid ||
          slot.teacherName.trim() === userProfile.displayName.trim())
      ) {
        fallback.add(slot.subjectId);
      }
    }
    return fallback;
  }, [isTeacherRole, userProfile, timetableSlots]);

  const hasTeachingScope =
    userProfile?.role === 'admin' ||
    userProfile?.role === 'student_affairs' ||
    Boolean(teacherAssignedSubjectIds && teacherAssignedSubjectIds.size > 0);

  const teacherSubjects = useMemo(() => {
    if (!teacherAssignedSubjectIds) return subjects;
    return subjects.filter((s) => teacherAssignedSubjectIds.has(s.id));
  }, [subjects, teacherAssignedSubjectIds]);

  const teacherSlots = useMemo(() => {
    if (!teacherAssignedSubjectIds) return timetableSlots;
    return timetableSlots.filter((s) => teacherAssignedSubjectIds.has(s.subjectId));
  }, [timetableSlots, teacherAssignedSubjectIds]);

  const teacherSessions = useMemo(() => {
    if (!teacherAssignedSubjectIds) return classSessions;
    return classSessions.filter((s) => teacherAssignedSubjectIds.has(s.subjectId));
  }, [classSessions, teacherAssignedSubjectIds]);

  const teacherClassRecords = useMemo(() => {
    if (!teacherAssignedSubjectIds) return classRecords;
    return classRecords.filter((r) => teacherAssignedSubjectIds.has(r.subjectId));
  }, [classRecords, teacherAssignedSubjectIds]);

  const teacherClassrooms = useMemo(() => {
    if (!teacherAssignedSubjectIds) return activeClassrooms;
    const roomSet = new Set<string>();
    for (const slot of teacherSlots) {
      if (slot.active && !slot.isElective) roomSet.add(slot.classroom);
    }
    for (const sess of teacherSessions) {
      roomSet.add(sess.classroom);
    }
    const electiveIds = new Set<string>();
    for (const slot of teacherSlots) {
      if (slot.active && slot.isElective && Array.isArray(slot.studentIds)) {
        for (const id of slot.studentIds) electiveIds.add(id);
      }
    }
    if (electiveIds.size > 0) {
      for (const stu of students) {
        if (electiveIds.has(stu.id)) roomSet.add(stu.classroom);
      }
    }
    return activeClassrooms.filter((r) => roomSet.has(r));
  }, [teacherAssignedSubjectIds, activeClassrooms, teacherSlots, teacherSessions, students]);

  const teacherStudents = useMemo(() => {
    if (!teacherAssignedSubjectIds) return students;
    const roomSet = new Set(teacherClassrooms);
    const electiveIds = new Set<string>();
    for (const slot of teacherSlots) {
      if (slot.active && slot.isElective && Array.isArray(slot.studentIds)) {
        for (const id of slot.studentIds) electiveIds.add(id);
      }
    }
    return students.filter((s) => roomSet.has(s.classroom) || electiveIds.has(s.id));
  }, [teacherAssignedSubjectIds, students, teacherClassrooms, teacherSlots]);

  const teacherSubjectCodesSummary = useMemo(() => {
    if (!isTeacherRole || !userProfile) return '';
    const ids =
      userProfile.assignedSubjects.length > 0
        ? userProfile.assignedSubjects
        : teacherAssignedSubjectIds
          ? Array.from(teacherAssignedSubjectIds)
          : [];
    if (ids.length === 0) return '';
    return ids.map((id) => subjects.find((s) => s.id === id)?.subjectCode || id).join(', ');
  }, [isTeacherRole, userProfile, teacherAssignedSubjectIds, subjects]);

  const visibleClassrooms = useMemo(() => {
    if (!homeroomFilter) return activeClassrooms;
    return activeClassrooms.filter((r) => homeroomFilter.includes(r));
  }, [activeClassrooms, homeroomFilter]);

  const visibleStudents = useMemo(() => {
    if (!homeroomFilter) return students;
    return students.filter((s) => homeroomFilter.includes(s.classroom));
  }, [students, homeroomFilter]);

  const visibleBehaviorRecords = useMemo(() => {
    if (!homeroomFilter) return behaviorRecords;
    return behaviorRecords.filter((r) => homeroomFilter.includes(r.classroom));
  }, [behaviorRecords, homeroomFilter]);

  const visibleStudentIdSet = useMemo(
    () => new Set(visibleStudents.map((s) => s.id)),
    [visibleStudents]
  );

  const visibleAllRecords = useMemo(() => {
    if (!homeroomFilter) return allRecords;
    const roomSet = new Set(homeroomFilter);
    return allRecords.filter(
      (r) => roomSet.has(r.classroom) || visibleStudentIdSet.has(r.studentId)
    );
  }, [allRecords, homeroomFilter, visibleStudentIdSet]);

  const visibleHomeroomClassRecords = useMemo(() => {
    if (!homeroomFilter) return classRecords;
    const roomSet = new Set(homeroomFilter);
    return classRecords.filter(
      (r) => roomSet.has(r.classroom) || visibleStudentIdSet.has(r.studentId)
    );
  }, [classRecords, homeroomFilter, visibleStudentIdSet]);

  const visibleHomeroomSessions = useMemo(() => {
    if (!homeroomFilter) return classSessions;
    const roomSet = new Set(homeroomFilter);
    const recSessionIds = new Set(visibleHomeroomClassRecords.map((r) => r.sessionId));
    return classSessions.filter(
      (s) => roomSet.has(s.classroom) || recSessionIds.has(s.id)
    );
  }, [classSessions, homeroomFilter, visibleHomeroomClassRecords]);

  const behaviorStudentsForUser = useMemo(() => {
    if (!isTeacherRole) return visibleStudents;
    const map = new Map<string, Student>();
    for (const s of visibleStudents) map.set(s.id, s);
    for (const s of teacherStudents) map.set(s.id, s);
    return Array.from(map.values());
  }, [isTeacherRole, visibleStudents, teacherStudents]);

  const behaviorClassroomsForUser = useMemo(() => {
    if (!isTeacherRole) return visibleClassrooms;
    const roomSet = new Set<string>([...visibleClassrooms, ...teacherClassrooms]);
    return activeClassrooms.filter((r) => roomSet.has(r));
  }, [isTeacherRole, visibleClassrooms, teacherClassrooms, activeClassrooms]);

  const behaviorRecordsForUser = useMemo(() => {
    if (!isTeacherRole) return visibleBehaviorRecords;
    const stuIds = new Set(behaviorStudentsForUser.map((s) => s.id));
    const roomSet = new Set(behaviorClassroomsForUser);
    return behaviorRecords.filter(
      (r) => stuIds.has(r.studentId) || roomSet.has(r.classroom)
    );
  }, [
    isTeacherRole,
    visibleBehaviorRecords,
    behaviorStudentsForUser,
    behaviorClassroomsForUser,
    behaviorRecords,
  ]);

  const dayRecords = useMemo(
    () => allRecords.filter((r) => r.dateKey === selectedDate),
    [allRecords, selectedDate]
  );

  const visibleDayRecords = useMemo(() => {
    if (!homeroomFilter) return dayRecords;
    return dayRecords.filter((r) => homeroomFilter.includes(r.classroom));
  }, [dayRecords, homeroomFilter]);

  const teacherFlagpoleDayRecords = useMemo(() => {
    if (!teacherAssignedSubjectIds) return dayRecords;
    const stuIds = new Set(teacherStudents.map((s) => s.id));
    return dayRecords.filter((r) => stuIds.has(r.studentId));
  }, [teacherAssignedSubjectIds, dayRecords, teacherStudents]);

  const currentDaySummary = useMemo(
    () => attendanceDays.find((d) => d.dateKey === selectedDate),
    [attendanceDays, selectedDate]
  );

  const todayTruancyCount = useMemo(() => {
    let total = 0;
    for (const s of classSessions) {
      if (s.dateKey !== selectedDate || s.isCancelled) continue;
      if (homeroomFilter && !homeroomFilter.includes(s.classroom)) continue;
      total += s.truancyFlagCount || 0;
    }
    return total;
  }, [classSessions, selectedDate, homeroomFilter]);

  const seedSampleCount = useMemo(() => {
    const seedIds = getSeedRosterIds();
    return students.filter((s) => seedIds.has(s.id)).length;
  }, [students]);

  const pdpaConsentsByStudent = useMemo(() => {
    const map: Record<string, PdpaConsentRecord> = {};
    for (const c of pdpaConsents) {
      map[c.studentId] = c;
    }
    return map;
  }, [pdpaConsents]);

  const currentSemesterCode = schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE;
  const isCurrentSemesterLocked = Boolean(
    schoolSettings?.archivedSemesters?.includes(currentSemesterCode)
  );
  const canManagePdpa =
    userProfile?.role === 'admin' ||
    userProfile?.role === 'student_affairs' ||
    Boolean(isTeacherRole && hasHomeroomScope);

  useEffect(() => {
    if (!userUid || !userRole) return;
    setNotifPrefs(getNotificationPrefs(userUid, userRole));
  }, [userUid, userRole]);

  useEffect(() => {
    if (!userUid) {
      setOfflineQueue([]);
      return;
    }
    return subscribeOfflineQueue(userUid, setOfflineQueue);
  }, [userUid]);

  const syncOfflineQueueNow = async () => {
    if (!user || !userProfile || !userActive || syncingQueueRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const snapshot = [...offlineQueue];
    if (snapshot.length === 0) return;

    syncingQueueRef.current = true;
    setQueueSyncing(true);
    try {
      const activeList = students.filter((s) => s.active);
      for (const item of snapshot) {
        try {
          if (item.payload.kind === 'flagpole_status') {
            const p = item.payload;
            const student = students.find((s) => s.id === p.studentId);
            if (!student) {
              removeOfflineOperation(user.uid, item.id);
              continue;
            }
            const targetDayRecords = allRecords.filter((r) => r.dateKey === p.dateKey);
            const targetDaySummary = attendanceDays.find((d) => d.dateKey === p.dateKey);
            await saveStudentAttendance({
              user,
              teacherName: userProfile.displayName,
              actorRole: userProfile.role,
              dateKey: p.dateKey,
              student,
              status: p.status,
              note: p.note,
              existingRecord: targetDayRecords.find((r) => r.studentId === student.id),
              existingDay: targetDaySummary,
              allActiveStudents: activeList,
              dayRecords: targetDayRecords,
              autoNotifyParent: false,
            });
            removeOfflineOperation(user.uid, item.id);
          } else if (item.payload.kind === 'class_session_save') {
            const p = item.payload;
            const slot = timetableSlots.find((s) => s.id === p.slotId);
            if (!slot) {
              removeOfflineOperation(user.uid, item.id);
              continue;
            }
            const enrolledStudents = getSlotEnrolledStudents(slot, activeList);
            const draftStatuses: Record<string, { status: AttendanceStatus; note: string }> = {};
            for (const stu of enrolledStudents) {
              draftStatuses[stu.id] = {
                status: p.statuses[stu.id] || 'present',
                note: p.notes[stu.id] || '',
              };
            }
            const flagpoleMap = new Map<string, AttendanceRecord>();
            for (const r of allRecords) {
              if (r.dateKey === p.dateKey) flagpoleMap.set(r.studentId, r);
            }
            const sessionId = makeSessionId(p.dateKey, slot.periodNumber, slot.id);
            const existingSession = classSessions.find((s) => s.id === sessionId);
            const existingPeriodRecords = classRecords.filter((r) => r.sessionId === sessionId);
            await saveClassPeriodAttendance({
              user,
              actorName: userProfile.displayName,
              actorRole: userProfile.role,
              dateKey: p.dateKey,
              slot,
              enrolledStudents,
              draftStatuses,
              flagpoleMap,
              existingSession,
              existingPeriodRecords,
              teachingNote: p.teachingNote,
              isSubstitute: p.isSubstitute,
            });
            removeOfflineOperation(user.uid, item.id);
          } else if (item.payload.kind === 'behavior_record') {
            const p = item.payload;
            const indicator = behaviorIndicators.find((ind) => ind.id === p.indicatorId);
            const targetStudents = students.filter((s) => p.studentIds.includes(s.id));
            if (!indicator || targetStudents.length === 0) {
              removeOfflineOperation(user.uid, item.id);
              continue;
            }
            await recordStudentBehaviors({
              user,
              actorName: userProfile.displayName,
              actorRole: userProfile.role,
              dateKey: p.dateKey,
              semesterCode: p.semesterCode,
              students: targetStudents,
              indicator,
              customPointsMagnitude: p.customPointsMagnitude,
              note: p.note,
            });
            removeOfflineOperation(user.uid, item.id);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'ไม่สามารถซิงก์รายการนี้ได้';
          markOfflineOperationFailed(user.uid, item.id, msg);
        }
      }
    } finally {
      syncingQueueRef.current = false;
      setQueueSyncing(false);
    }
  };

  // Auto-replay pending offline queue items when back online
  useEffect(() => {
    if (!isOnline || !userUid || !userActive || dataLoading || offlineQueue.length === 0) return;
    if (syncingQueueRef.current) return;
    if (offlineQueue.every((item) => item.retryCount >= 3)) return;
    const timer = window.setTimeout(() => {
      void syncOfflineQueueNow();
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, userUid, userActive, dataLoading, offlineQueue.length]);

  // Role-scoped Web Push Alerts with daily deduplication
  useEffect(() => {
    if (!authReady || !userUid || !userActive || dataLoading || !userProfile || !notifPrefs.enabled) {
      return;
    }
    const todayKey = getTodayDateKey();
    const role = userProfile.role;

    if (
      notifPrefs.alertTruancy &&
      (role === 'admin' || role === 'student_affairs' || role === 'advisor' || role === 'executive')
    ) {
      const truantCountToday = classSessions
        .filter(
          (s) =>
            s.dateKey === todayKey &&
            !s.isCancelled &&
            (!homeroomFilter || homeroomFilter.includes(s.classroom))
        )
        .reduce((sum, s) => sum + (s.truancyFlagCount || 0), 0);
      if (truantCountToday > 0 && !hasSentDailyAlert(userUid, todayKey, 'truancy_daily')) {
        markDailyAlertSent(userUid, todayKey, 'truancy_daily');
        void dispatchBrowserNotification({
          title: 'พบสัญญาณขาดคาบ / หนีเรียนวันนี้',
          body: `พบนักเรียนมาหน้าเสาธงแต่ขาดเรียนรายคาบ ${truantCountToday} กรณีในขอบเขตความรับผิดชอบของคุณ`,
          tag: `dk-truancy-${todayKey}`,
        });
      }
    }

    if (
      notifPrefs.alertDailyAbsent &&
      (role === 'admin' || role === 'student_affairs' || role === 'advisor')
    ) {
      const absentCountToday = allRecords.filter(
        (r) =>
          r.dateKey === todayKey &&
          r.status === 'absent' &&
          (!homeroomFilter || homeroomFilter.includes(r.classroom))
      ).length;
      if (absentCountToday > 0 && !hasSentDailyAlert(userUid, todayKey, 'flagpole_absent_daily')) {
        markDailyAlertSent(userUid, todayKey, 'flagpole_absent_daily');
        void dispatchBrowserNotification({
          title: 'สรุปนักเรียนขาดเรียนหน้าเสาธงวันนี้',
          body: `มีนักเรียนขาดเรียนหน้าเสาธง ${absentCountToday} คน กรุณาตรวจสอบข้อมูลการเข้าแถว`,
          tag: `dk-absent-${todayKey}`,
        });
      }
    }

    if (notifPrefs.alertAttendanceRisk80) {
      const scopedSess = isTeacherRole
        ? hasTeachingScope
          ? teacherSessions
          : visibleHomeroomSessions
        : classSessions;
      const scopedRecs = isTeacherRole
        ? hasTeachingScope
          ? teacherClassRecords
          : visibleHomeroomClassRecords
        : classRecords;

      const heldBySlot = new Map<string, number>();
      const sessionSlotMap = new Map<string, string>();
      for (const s of scopedSess) {
        if (s.semesterCode !== currentSemesterCode || s.isCancelled) continue;
        sessionSlotMap.set(s.id, s.slotId);
        heldBySlot.set(s.slotId, (heldBySlot.get(s.slotId) || 0) + 1);
      }
      const missedByStudentSlot = new Map<string, number>();
      for (const r of scopedRecs) {
        if (r.status !== 'absent' && r.status !== 'leave') continue;
        const slotId = sessionSlotMap.get(r.sessionId) || r.slotId;
        if (!slotId) continue;
        const key = `${r.studentId}::${slotId}`;
        missedByStudentSlot.set(key, (missedByStudentSlot.get(key) || 0) + 1);
      }
      let riskCount = 0;
      missedByStudentSlot.forEach((missed, key) => {
        const [, slotId] = key.split('::');
        const total = heldBySlot.get(slotId) || 0;
        if (total >= 3 && (total - missed) / total < 0.8) {
          riskCount += 1;
        }
      });
      if (riskCount > 0 && !hasSentDailyAlert(userUid, todayKey, 'risk80_daily')) {
        markDailyAlertSent(userUid, todayKey, 'risk80_daily');
        void dispatchBrowserNotification({
          title: 'แจ้งเตือนนักเรียนเสี่ยงเวลาเรียนต่ำกว่า 80%',
          body: `พบนักเรียนที่มีอัตราเข้าเรียนรายวิชาต่ำกว่าเกณฑ์ 80% จำนวน ${riskCount} กรณีในภาคเรียน ${currentSemesterCode}`,
          tag: `dk-risk80-${todayKey}`,
        });
      }
    }
  }, [
    authReady,
    userUid,
    userActive,
    dataLoading,
    userProfile,
    notifPrefs,
    classSessions,
    allRecords,
    homeroomFilter,
    isTeacherRole,
    hasTeachingScope,
    teacherSessions,
    visibleHomeroomSessions,
    teacherClassRecords,
    visibleHomeroomClassRecords,
    classRecords,
    currentSemesterCode,
  ]);

  const desktopNavItems = useMemo(() => {
    if (!userProfile) return [];
    if (userProfile.role === 'advisor' || userProfile.role === 'subject_teacher') {
      const canFallbackRollcall =
        !hasHomeroomScope && !hasTeachingScope && userProfile.role === 'advisor';
      const canFallbackClassRollcall =
        !hasHomeroomScope && !hasTeachingScope && userProfile.role === 'subject_teacher';
      return NAV_ITEMS.filter((item) => {
        if (!item.roles.includes(userProfile.role)) return false;
        if (item.id === 'behavior' || item.id === 'teacher_stats') return false;
        if (item.id === 'rollcall') return hasHomeroomScope || canFallbackRollcall;
        if (item.id === 'truancy_monitor' || item.id === 'reports') {
          return hasHomeroomScope;
        }
        if (item.id === 'class_rollcall') return hasTeachingScope || canFallbackClassRollcall;
        if (item.id === 'subject_reports') return hasTeachingScope || hasHomeroomScope;
        return true;
      });
    }
    if (userProfile.role === 'executive') {
      return NAV_ITEMS.filter((item) => item.roles.includes(userProfile.role)).sort((a, b) => {
        if (a.id === 'dashboard') return -1;
        if (b.id === 'dashboard') return 1;
        return 0;
      });
    }
    return NAV_ITEMS.filter((item) => item.roles.includes(userProfile.role));
  }, [userProfile, hasHomeroomScope, hasTeachingScope]);

  const mobileNavItems = useMemo(() => {
    if (!userProfile) return [];
    if (userProfile.role === 'advisor' || userProfile.role === 'subject_teacher') {
      const canFallbackRollcall =
        !hasHomeroomScope && !hasTeachingScope && userProfile.role === 'advisor';
      const canFallbackClassRollcall =
        !hasHomeroomScope && !hasTeachingScope && userProfile.role === 'subject_teacher';
      return NAV_ITEMS.filter((item) => {
        if (!item.roles.includes(userProfile.role)) return false;
        if (item.id === 'reports' || item.id === 'subject_reports' || item.id === 'behavior') {
          return false;
        }
        if (item.id === 'rollcall') return hasHomeroomScope || canFallbackRollcall;
        if (item.id === 'truancy_monitor') return hasHomeroomScope;
        if (item.id === 'class_rollcall') return hasTeachingScope || canFallbackClassRollcall;
        if (item.id === 'teacher_stats') return true;
        return true;
      });
    }
    return desktopNavItems;
  }, [userProfile, hasHomeroomScope, hasTeachingScope, desktopNavItems]);

  const allowedNavItems = isDesktopViewport ? desktopNavItems : mobileNavItems;

  // Keep activeTab valid whenever role, viewport, or assigned scope changes
  useEffect(() => {
    if (!userProfile) return;
    if ((userProfile.role === 'advisor' || userProfile.role === 'subject_teacher') && dataLoading) {
      return;
    }
    if (!allowedNavItems.some((item) => item.id === activeTab)) {
      if (
        !isDesktopViewport &&
        (userProfile.role === 'advisor' || userProfile.role === 'subject_teacher') &&
        (activeTab === 'reports' || activeTab === 'subject_reports' || activeTab === 'behavior') &&
        allowedNavItems.some((item) => item.id === 'teacher_stats')
      ) {
        setActiveTab('teacher_stats');
        return;
      }
      setActiveTab(allowedNavItems[0]?.id || getDefaultTabForProfile(userProfile));
    }
  }, [userProfile, allowedNavItems, activeTab, dataLoading, isDesktopViewport]);

  const handlePasswordSignIn = async (usernameInput: string, password: string) => {
    setAuthError(null);
    setNeedsEmailProviderSetup(false);
    try {
      const loginEmail = usernameToAuthEmail(usernameInput);
      await signInWithEmailAndPassword(auth, loginEmail, password);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
      const cleanUser = usernameInput.trim().toLowerCase();
      if (
        (code === 'auth/invalid-credential' || code === 'auth/user-not-found') &&
        !bootstrapInitialized &&
        cleanUser === INITIAL_ADMIN_USERNAME &&
        password.length >= 8
      ) {
        try {
          await initializeFirstAdminAccount({
            password,
            displayName: 'ผู้ดูแลระบบหลัก',
          });
          setBootstrapInitialized(true);
          return;
        } catch (initErr) {
          const msg =
            initErr instanceof Error ? initErr.message : 'ไม่สามารถสร้างบัญชี Admin เริ่มต้นได้';
          if (msg.includes('Firebase Console') || msg.includes('operation-not-allowed')) {
            setNeedsEmailProviderSetup(true);
          }
          setAuthError(msg);
          return;
        }
      }

      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError(
          'ชื่อผู้ใช้ (Username) หรือรหัสผ่านไม่ถูกต้อง — กรุณาตรวจสอบตัวพิมพ์ใหญ่-เล็ก ภาษาแป้นพิมพ์ (EN/TH) หรือให้ Admin ทดสอบรหัสผ่านในหน้าจัดการสิทธิ์'
        );
      } else if (code === 'auth/invalid-email') {
        setAuthError('รูปแบบ Username ไม่ถูกต้อง (ใช้ได้เฉพาะ a-z, 0-9, ., _, -)');
      } else if (code === 'auth/user-disabled') {
        setAuthError('บัญชีผู้ใช้นี้ถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('พยายามเข้าสู่ระบบไม่สำเร็จหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่');
      } else if (code === 'auth/operation-not-allowed') {
        setNeedsEmailProviderSetup(true);
        setAuthError(
          'ยังไม่ได้เปิดใช้งานระบบยืนยันตัวตน Email/Password ใน Firebase Console (Authentication → Sign-in method)'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    }
  };

  const handleInitializeFirstAdmin = async (params: {
    password: string;
    displayName: string;
  }) => {
    setAuthError(null);
    setNeedsEmailProviderSetup(false);
    try {
      await initializeFirstAdminAccount(params);
      setBootstrapInitialized(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถสร้างบัญชี Admin เริ่มต้นได้';
      if (msg.includes('Firebase Console') || msg.includes('operation-not-allowed')) {
        setNeedsEmailProviderSetup(true);
      }
      throw err;
    }
  };

  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  const handleSignOutClick = () => {
    setShowSignOutConfirm(true);
  };

  const handleConfirmSignOut = async () => {
    setShowSignOutConfirm(false);
    setAuthError(null);
    await signOut(auth);
  };

  const openChangePasswordModal = () => {
    setCurPw('');
    setNewPw('');
    setConfirmNewPw('');
    setPwError(null);
    setPwSuccess(null);
    setShowPwFields(false);
    setShowChangePassword(true);
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPwError(null);
    setPwSuccess(null);
    if (!curPw) {
      setPwError('กรุณากรอกรหัสผ่านปัจจุบัน');
      return;
    }
    if (newPw.length < 6) {
      setPwError('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwError('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    setPwSaving(true);
    try {
      await withSavingIndicator(() => changeOwnPassword(curPw, newPw));
      setPwSuccess('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
      setCurPw('');
      setNewPw('');
      setConfirmNewPw('');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้');
    } finally {
      setPwSaving(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl px-8 py-7 shadow-xs text-center space-y-3">
          <div className="w-10 h-10 border-3 border-[#0F3D5E] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-700">กำลังเชื่อมต่อระบบฐานข้อมูลโรงเรียนธรรมโฆสิต...</p>
        </div>
      </div>
    );
  }

  if (!user || !userProfile) {
    return (
      <SignInScreen
        onPasswordSignIn={handlePasswordSignIn}
        bootstrapInitialized={bootstrapInitialized}
        onInitializeFirstAdmin={handleInitializeFirstAdmin}
        error={authError}
        onClearError={() => setAuthError(null)}
        needsEmailProviderSetup={needsEmailProviderSetup}
        connectionWarning={bootstrapWarning}
        onRetryConnection={handleRetryDatabase}
      />
    );
  }

  if (!userProfile.active) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl p-8 text-center space-y-4">
          <AlertTriangle className="w-12 h-12 text-red-600 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">บัญชีนี้ถูกระงับการใช้งานชั่วคราว</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            บัญชี{' '}
            <span className="font-mono text-slate-800">
              @{userProfile.username}
            </span>{' '}
            ถูกปิดสิทธิ์การใช้งานโดยผู้ดูแลระบบ กรุณาติดต่อผู้ดูแลระบบ (Admin) ของโรงเรียนธรรมโฆสิต
          </p>
          <button
            type="button"
            onClick={handleSignOutClick}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            ออกจากระบบ
          </button>
        </div>
      </div>
    );
  }

  if (seeding) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 shadow-xs">
          <div className="w-10 h-10 border-3 border-[#0F3D5E] border-t-transparent rounded-full animate-spin mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">กำลังจัดเตรียมข้อมูลภาคเรียนที่ 1/2569</h2>
          <p className="text-sm text-slate-600">
            กำลังสร้างทะเบียนนักเรียน 6 ห้องเรียน และสถิติการเข้าเรียนย้อนหลัง 20 สัปดาห์บนฐานข้อมูล Firebase...
          </p>
        </div>
      </div>
    );
  }

  const activeStudents = students.filter((s) => s.active);
  const roleMeta = ROLE_META[userProfile.role];
  const currentNav = allowedNavItems.find((item) => item.id === activeTab) || allowedNavItems[0];
  const canManageStructure = userProfile.role === 'admin' || userProfile.role === 'student_affairs';

  return (
    <div className="min-h-screen bg-slate-50 flex print:block print:min-h-0 print:bg-white">
      {/* Desktop & Landscape Tablet Sidebar */}
      <aside className="no-print hidden lg:flex w-64 shrink-0 flex-col bg-white border-r border-slate-200 sticky top-0 h-screen z-20">
        <div className="p-5 border-b border-slate-200 flex items-center gap-3">
          <img
            src={SCHOOL_LOGO_URL}
            alt="ตราโรงเรียนธรรมโฆสิต"
            className="w-10 h-10 rounded-full object-contain border border-slate-200 bg-white p-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{SCHOOL_NAME}</p>
            <p className="text-xs text-slate-500 truncate">{SCHOOL_LOCATION}</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-3 overflow-y-auto" aria-label="เมนูหลัก">
          {NAV_GROUP_ORDER.map((groupId) => {
            const groupItems = desktopNavItems.filter((item) => item.group === groupId);
            if (groupItems.length === 0) return null;
            return (
              <div key={groupId} className="space-y-1">
                <p className="px-3 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {NAV_GROUP_LABELS[groupId]}
                </p>
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const badgeCount =
                    item.id === 'truancy_monitor' ? todayTruancyCount : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#0F3D5E] text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-3 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badgeCount > 0 && (
                        <span
                          className={`font-mono tabular-nums text-xs px-1.5 py-0.5 rounded-md ${
                            active ? 'bg-white/20 text-white' : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <div className="min-w-0 space-y-1.5">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
            <p className="text-sm font-semibold text-slate-900 truncate">{userProfile.displayName}</p>
            <p className="text-xs text-slate-500 truncate">
              {isTeacherRole
                ? [
                    userProfile.assignedRooms.length > 0
                      ? `ห้อง ${userProfile.assignedRooms.join(', ')}`
                      : '',
                    teacherSubjectCodesSummary ? `วิชา ${teacherSubjectCodesSummary}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'ยังไม่ได้กำหนดห้อง/วิชา'
                : roleMeta.scopeLabel}{' '}
              · @{userProfile.username}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSecurityAlertsModal(true)}
            className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-medium inline-flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <BellRing className="w-3.5 h-3.5 text-[#0F3D5E]" />
              แจ้งเตือน &amp; ซิงค์ออฟไลน์
            </span>
            {offlineQueue.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 font-mono text-[11px] font-bold">
                {offlineQueue.length}
              </span>
            )}
          </button>
          <PWAInstallButton />
          <button
            type="button"
            onClick={openChangePasswordModal}
            className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            เปลี่ยนรหัสผ่าน
          </button>
          <button
            type="button"
            onClick={handleSignOutClick}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            ออกจากระบบ
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-8 print:block print:pb-0 relative">
        {/* Subtle Mobile/Tablet Background Line Art (< lg) */}
        <MobileCanvasLineArtBackdrop />

        {/* Scenic Photo Header for Teachers on Phone & Tablet (< lg) */}
        {isTeacherRole && (
          <TeacherMobilePhotoHeader
            displayName={userProfile.displayName}
            roleLabel={roleMeta.shortLabel}
            scopeSummary={[
              userProfile.assignedRooms.length > 0
                ? `ห้อง ${userProfile.assignedRooms.join(', ')}`
                : '',
              teacherSubjectCodesSummary ? `วิชา ${teacherSubjectCodesSummary}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
            currentNavLabel={currentNav?.label || SCHOOL_NAME}
            selectedDate={selectedDate}
            maxDate={getTodayDateKey()}
            onDateChange={setSelectedDate}
            onChangePassword={openChangePasswordModal}
            onSignOut={handleSignOutClick}
            onOpenSecurityAlerts={() => setShowSecurityAlertsModal(true)}
            alertBadgeCount={offlineQueue.length}
          />
        )}

        {/* Top Bar (Strict 1-row contract; hidden on < lg when teacher photo header is active) */}
        <header
          className={`no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 ${
            isTeacherRole ? 'hidden lg:flex' : 'flex'
          } items-center justify-between gap-4 relative`}
        >
          <div
            aria-hidden="true"
            className="lg:hidden absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#0F3D5E] via-emerald-500 to-amber-400"
          />
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={SCHOOL_LOGO_URL}
              alt="ตราโรงเรียนธรรมโฆสิต"
              className="w-8 h-8 rounded-full object-contain border border-slate-200 bg-white p-0.5 lg:hidden shrink-0"
            />
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {currentNav?.label || SCHOOL_NAME}
            </h1>
            <span
              className={`hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-semibold shrink-0 max-w-[280px] truncate ${roleMeta.badgeClass}`}
            >
              {roleMeta.shortLabel}
              {isTeacherRole
                ? (() => {
                    const parts: string[] = [];
                    if (userProfile.assignedRooms.length > 0) {
                      parts.push(userProfile.assignedRooms.join(', '));
                    }
                    if (teacherSubjectCodesSummary) {
                      parts.push(teacherSubjectCodesSummary);
                    }
                    return parts.length > 0 ? ` · ${parts.join(' · ')}` : '';
                  })()
                : ''}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative flex items-center">
              <Calendar className="w-4 h-4 text-slate-500 absolute left-3 pointer-events-none" />
              <input
                type="date"
                value={selectedDate}
                max={getTodayDateKey()}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                aria-label="เลือกวันที่เช็คชื่อ"
                className="min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono tabular-nums text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowSecurityAlertsModal(true)}
              className="lg:hidden relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="ศูนย์แจ้งเตือน ซิงค์ และความปลอดภัย"
              title="ศูนย์แจ้งเตือน ซิงค์ และความปลอดภัย"
            >
              <BellRing className="w-4 h-4" />
              {offlineQueue.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold font-mono flex items-center justify-center">
                  {offlineQueue.length > 9 ? '9+' : offlineQueue.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={openChangePasswordModal}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="เปลี่ยนรหัสผ่าน"
              title="เปลี่ยนรหัสผ่าน"
            >
              <KeyRound className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSignOutClick}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="relative z-10 flex-1 p-3 sm:p-5 lg:p-6 max-w-7xl w-full mx-auto space-y-3.5 sm:space-y-5 print:p-0 print:max-w-none print:m-0 print:space-y-0">
          <div className="lg:hidden flex justify-end empty:hidden">
            <PWAInstallButton compact />
          </div>

          {dbError && (
            <div
              role="alert"
              className="rounded-2xl border border-red-300 bg-red-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-red-950 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-red-900">{dbError.title}</p>
                  <p className="text-xs text-red-800 leading-relaxed">{dbError.message}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleRetryDatabase}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  ลองเชื่อมต่อใหม่
                </button>
                {dbError.upgradeUrl && (
                  <a
                    href={dbError.upgradeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-red-300 bg-white hover:bg-red-100 text-red-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    ตรวจสอบโควตาใน Firebase Console
                  </a>
                )}
              </div>
            </div>
          )}

          {isTeacherRole && !hasHomeroomScope && !hasTeachingScope && !dataLoading && !dbError && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 flex items-start gap-3 text-amber-950">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold">
                  บัญชีครูยังไม่ได้รับการกำหนดห้องประจำชั้นหรือรายวิชาที่สอน
                </p>
                <p className="text-xs text-amber-900 leading-relaxed">
                  กรุณาแจ้งผู้ดูแลระบบ (Admin) ให้กำหนดห้องประจำชั้น (สำหรับเช็คชื่อหน้าเสาธง) หรือรายวิชาที่สอน (สำหรับเช็คชื่อในชั้นเรียน) ในหน้า &ldquo;จัดการสิทธิ์ &amp; ตั้งค่าระบบ&rdquo; เมื่อกำหนดแล้วเมนูและรายชื่อนักเรียนจะเปิดให้อัตโนมัติทันที
                </p>
              </div>
            </div>
          )}

          {activeTab === 'rollcall' &&
            (userProfile.role === 'admin' ||
              userProfile.role === 'student_affairs' ||
              (isTeacherRole && (hasHomeroomScope || !hasTeachingScope))) && (
              <RollCallView
              selectedDate={selectedDate}
              students={visibleStudents}
              classrooms={visibleClassrooms}
              dayRecords={visibleDayRecords}
              currentDaySummary={currentDaySummary}
              loading={dataLoading}
              isAdvisor={isTeacherRole}
              isSemesterLocked={isCurrentSemesterLocked}
              isAdmin={userProfile.role === 'admin'}
              pdpaConsentsByStudent={pdpaConsentsByStudent}
              canManagePdpa={canManagePdpa}
              onOpenPdpaConsent={setPdpaModalStudent}
              onUpdateStatus={(student, status: AttendanceStatus, note) =>
                withSavingIndicator(
                  async () => {
                    try {
                      return await saveStudentAttendance({
                        user,
                        teacherName: userProfile.displayName,
                        actorRole: userProfile.role,
                        dateKey: selectedDate,
                        student,
                        status,
                        note,
                        existingRecord: dayRecords.find((r) => r.studentId === student.id),
                        existingDay: currentDaySummary,
                        allActiveStudents: activeStudents,
                        dayRecords,
                        autoNotifyParent: false,
                      });
                    } catch (err) {
                      if (isOfflineOrNetworkError(err)) {
                        enqueueOfflineOperation(
                          user.uid,
                          {
                            kind: 'flagpole_status',
                            dateKey: selectedDate,
                            studentId: student.id,
                            status,
                            note: note || '',
                          },
                          `เช็คชื่อหน้าเสาธง ${student.fullName} (${status})`
                        );
                        return { notifiedParent: false };
                      }
                      throw err;
                    }
                  },
                  status
                )
              }
              onConfirmDailySummary={(classroom) =>
                withSavingIndicator(
                  () =>
                    confirmDailySummary({
                      user,
                      teacherName: userProfile.displayName,
                      dateKey: selectedDate,
                      classroom,
                      allActiveStudents: activeStudents,
                      dayRecords,
                      existingDay: currentDaySummary,
                      notifyParents: false,
                    }),
                  'confirm'
                )
              }
              onPrepareClassroomLineSummary={(classroom) =>
                withSavingIndicator(
                  () =>
                    prepareClassroomLineSummary({
                      dateKey: selectedDate,
                      classroom,
                      students: visibleStudents,
                      dayRecords: visibleDayRecords,
                    }),
                  'line'
                )
              }
            />
          )}

          {activeTab === 'dashboard' &&
            (userProfile.role === 'admin' ||
              userProfile.role === 'student_affairs' ||
              userProfile.role === 'executive') && (
              <ExecutiveDashboardView
                selectedDate={selectedDate}
                students={students}
                classrooms={activeClassrooms}
                attendanceDays={attendanceDays}
                dayRecords={dayRecords}
                allRecords={allRecords}
                canManageHoliday={canManageStructure}
                executiveLineGroupTitle={schoolSettings?.executiveLineGroupTitle}
                pdpaConsents={pdpaConsents}
                semesterCode={currentSemesterCode}
                archivedSemesters={schoolSettings?.archivedSemesters || []}
                onExportStatisticalExcel={() =>
                  withSavingIndicator(async () => {
                    await exportStatisticalWorkbookExcel({
                      actorUser: user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      semesterCode: currentSemesterCode,
                      students,
                      classrooms: activeClassrooms,
                      attendanceDays,
                      behaviorRecords,
                      pdpaConsents,
                      baseScore: schoolSettings?.behaviorBaseScore ?? DEFAULT_BEHAVIOR_BASE_SCORE,
                    });
                  })
                }
                onSelectStudent={setSelectedStudentModal}
                onSendExecutiveSummary={() =>
                  withSavingIndicator(
                    () =>
                      prepareExecutiveLineSummary({
                        dateKey: selectedDate,
                        students,
                        classrooms: activeClassrooms,
                        dayRecords,
                        currentDaySummary,
                      }),
                    'line'
                  )
                }
                onToggleHoliday={(isHoliday, holidayReason) =>
                  withSavingIndicator(() =>
                    toggleSchoolHoliday({
                      user,
                      teacherName: userProfile.displayName,
                      actorRole: userProfile.role,
                      dateKey: selectedDate,
                      isHoliday,
                      holidayReason,
                      allActiveStudents: activeStudents,
                      existingDay: currentDaySummary,
                    })
                  )
                }
              />
            )}

          {activeTab === 'reports' &&
            (userProfile.role === 'admin' ||
              userProfile.role === 'student_affairs' ||
              userProfile.role === 'executive' ||
              (isDesktopViewport && isTeacherRole && hasHomeroomScope)) && (
              <MonthlyPdfReportView
                students={visibleStudents}
                attendanceDays={attendanceDays}
                allDayRecords={allRecords}
                scopedClassrooms={homeroomFilter}
                classrooms={visibleClassrooms}
                onLogExport={(summary, targetLabel) => {
                  void logAuditEvent({
                    actorUser: user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    actionType: 'data_export',
                    summary,
                    targetLabel,
                  });
                }}
              />
            )}

          {activeTab === 'class_rollcall' &&
            (userProfile.role === 'admin' ||
              userProfile.role === 'student_affairs' ||
              (isTeacherRole && (hasTeachingScope || !hasHomeroomScope))) && (
              <ClassRollCallView
                selectedDate={selectedDate}
                currentUserProfile={userProfile}
                students={isTeacherRole ? teacherStudents : students}
                classrooms={isTeacherRole ? teacherClassrooms : activeClassrooms}
                subjects={teacherSubjects}
                periods={periodConfigs}
                timetableSlots={teacherSlots}
                sessions={teacherSessions}
                classRecords={teacherClassRecords}
                flagpoleDayRecords={teacherFlagpoleDayRecords}
                currentDaySummary={currentDaySummary}
                behaviorIndicators={behaviorIndicators}
                loading={dataLoading}
                isSemesterLocked={isCurrentSemesterLocked}
                onSaveSession={(params) =>
                  withSavingIndicator(
                    async () => {
                      try {
                        return await saveClassPeriodAttendance({
                          user,
                          actorName: userProfile.displayName,
                          actorRole: userProfile.role,
                          ...params,
                        });
                      } catch (err) {
                        if (isOfflineOrNetworkError(err)) {
                          const statuses: Record<string, AttendanceStatus> = {};
                          const notes: Record<string, string> = {};
                          Object.entries(params.draftStatuses).forEach(([id, v]) => {
                            statuses[id] = v.status;
                            if (v.note) notes[id] = v.note;
                          });
                          enqueueOfflineOperation(
                            user.uid,
                            {
                              kind: 'class_session_save',
                              dateKey: params.dateKey,
                              semesterCode: params.slot.semesterCode,
                              slotId: params.slot.id,
                              statuses,
                              notes,
                              teachingNote: params.teachingNote,
                              isSubstitute: params.isSubstitute,
                            },
                            `เช็คชื่อคาบ ${params.slot.periodNumber} ${params.slot.subjectCode} (${params.slot.classroom})`
                          );
                          return {
                            sessionId: makeSessionId(
                              params.dateKey,
                              params.slot.periodNumber,
                              params.slot.id
                            ),
                            truancyFlagCount: 0,
                            absentCount: 0,
                          };
                        }
                        throw err;
                      }
                    },
                    'confirm',
                    'กำลังบันทึกการเช็คชื่อ...'
                  )
                }
                onStatusTapEffect={(status) =>
                  triggerColorCircleFlash(
                    status,
                    status === 'present'
                      ? 'เลือก: มาเรียน'
                      : status === 'late'
                        ? 'เลือก: มาสาย'
                        : status === 'leave'
                          ? 'เลือก: ลา'
                          : 'เลือก: ขาดเรียน'
                  )
                }
                onTogglePeriodCancelled={(params) =>
                  withSavingIndicator(() =>
                    togglePeriodCancelled({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onRecordQuickBehavior={
                  behaviorIndicators.length > 0
                    ? async ({ student, indicator, note }) => {
                        await withSavingIndicator(
                          () =>
                            recordStudentBehaviors({
                              user,
                              actorName: userProfile.displayName,
                              actorRole: userProfile.role,
                              dateKey: selectedDate,
                              semesterCode:
                                schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE,
                              students: [student],
                              indicator,
                              note,
                            }),
                          indicator.type === 'merit' ? 'present' : 'absent'
                        );
                      }
                    : undefined
                }
                onOpenAcademicSetup={
                  canManageStructure ? () => setActiveTab('academic_setup') : undefined
                }
              />
            )}

          {activeTab === 'truancy_monitor' &&
            (userProfile.role === 'admin' ||
              userProfile.role === 'student_affairs' ||
              userProfile.role === 'executive' ||
              (isTeacherRole && hasHomeroomScope)) && (
              <TruancyMonitorView
                selectedDate={selectedDate}
                currentUserProfile={userProfile}
                students={visibleStudents}
                classrooms={visibleClassrooms}
                periods={periodConfigs}
                timetableSlots={timetableSlots}
                sessions={classSessions}
                classRecords={classRecords}
                flagpoleDayRecords={visibleDayRecords}
                behaviorIndicators={behaviorIndicators}
                onSelectStudent={setSelectedStudentModal}
                onSendTruancyAlert={(params) =>
                  withSavingIndicator(
                    () =>
                      sendTruancyLineAlert({
                        user,
                        senderName: userProfile.displayName,
                        dateKey: selectedDate,
                        ...params,
                      }),
                    'line'
                  )
                }
                onRecordQuickBehavior={
                  userProfile.role !== 'executive' && behaviorIndicators.length > 0
                    ? async ({ student, indicator, note }) => {
                        await withSavingIndicator(
                          () =>
                            recordStudentBehaviors({
                              user,
                              actorName: userProfile.displayName,
                              actorRole: userProfile.role,
                              dateKey: selectedDate,
                              semesterCode:
                                schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE,
                              students: [student],
                              indicator,
                              note,
                            }),
                          indicator.type === 'merit' ? 'present' : 'absent'
                        );
                      }
                    : undefined
                }
              />
            )}

          {activeTab === 'subject_reports' &&
            (userProfile.role === 'admin' ||
              userProfile.role === 'student_affairs' ||
              userProfile.role === 'executive' ||
              (isDesktopViewport && isTeacherRole && (hasTeachingScope || hasHomeroomScope))) && (
              <SubjectReport80View
                students={
                  isTeacherRole
                    ? hasTeachingScope
                      ? teacherStudents
                      : visibleStudents
                    : students
                }
                classrooms={
                  isTeacherRole
                    ? hasTeachingScope
                      ? teacherClassrooms
                      : visibleClassrooms
                    : activeClassrooms
                }
                subjects={isTeacherRole && hasTeachingScope ? teacherSubjects : subjects}
                timetableSlots={
                  isTeacherRole && hasTeachingScope ? teacherSlots : timetableSlots
                }
                sessions={isTeacherRole && hasTeachingScope ? teacherSessions : classSessions}
                classRecords={
                  isTeacherRole && hasTeachingScope ? teacherClassRecords : classRecords
                }
                scopedClassrooms={
                  isTeacherRole && !hasTeachingScope && hasHomeroomScope
                    ? homeroomFilter
                    : undefined
                }
                teacherUid={userProfile.uid}
                teacherName={userProfile.displayName}
                isSubjectTeacher={Boolean(isTeacherRole && hasTeachingScope)}
                assignedSubjectIds={
                  isTeacherRole && hasTeachingScope
                    ? teacherAssignedSubjectIds
                      ? Array.from(teacherAssignedSubjectIds)
                      : userProfile.assignedSubjects
                    : undefined
                }
                semesterCode={currentSemesterCode}
                onLogExport={(summary, targetLabel) => {
                  void logAuditEvent({
                    actorUser: user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    actionType: 'data_export',
                    summary,
                    targetLabel,
                  });
                }}
              />
            )}

          {activeTab === 'academic_setup' &&
            (userProfile.role === 'admin' || userProfile.role === 'student_affairs') && (
              <AcademicSetupView
                semesterCode={schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE}
                classrooms={activeClassrooms}
                students={students}
                users={allUsers}
                periods={periodConfigs}
                subjects={subjects}
                timetableSlots={timetableSlots}
                onSeedDefaultAcademic={() =>
                  withSavingIndicator(() =>
                    seedDefaultAcademicStructure({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      classrooms: activeClassrooms,
                      semesterCode:
                        schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE,
                      existingPeriodsCount: periodConfigs.length,
                      existingSubjectsCount: subjects.length,
                      existingSlotsCount: timetableSlots.length,
                    })
                  )
                }
                onSavePeriod={(params) =>
                  withSavingIndicator(() =>
                    upsertPeriodConfig({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onSaveSubject={(params) =>
                  withSavingIndicator(() =>
                    upsertSubject({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onDeleteSubject={(subject) =>
                  withSavingIndicator(() =>
                    deleteSubject({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      subject,
                    })
                  )
                }
                onSaveTimetableSlot={(params) =>
                  withSavingIndicator(() =>
                    upsertTimetableSlot({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onDeleteTimetableSlot={(slot) =>
                  withSavingIndicator(() =>
                    deleteTimetableSlot({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      slot,
                    })
                  )
                }
              />
            )}

          {activeTab === 'students' &&
            (userProfile.role === 'admin' || userProfile.role === 'student_affairs') && (
              <StudentsManageView
                students={visibleStudents}
                classroomEntities={classrooms}
                canManageStructure={canManageStructure}
                scopedClassrooms={homeroomFilter}
                pdpaConsentsByStudent={pdpaConsentsByStudent}
                canManagePdpa={canManagePdpa}
                onOpenPdpaConsent={setPdpaModalStudent}
                onBulkApproveRoomPdpa={(classroom, roomStudents) =>
                  withSavingIndicator(async () => {
                    await bulkSaveRoomPdpaConsent({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      students: roomStudents,
                      classroomLabel: classroom,
                      consentStatus: 'consented',
                      allowAttendanceAlert: true,
                      allowPhotoVerify: true,
                      allowAcademicAnalytics: true,
                      consentMethod: 'paper',
                      consentDateKey: getTodayDateKey(),
                    });
                  })
                }
                actorRole={userProfile.role}
                onCreateStudent={(data) =>
                  withSavingIndicator(() =>
                    createStudentWithContact({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...data,
                    })
                  )
                }
                onUpdateStudent={(studentId, updates, meta) =>
                  withSavingIndicator(() =>
                    updateStudentInfo(studentId, updates, user, {
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      previousCode: meta?.previousCode,
                      previousName: meta?.previousName,
                    })
                  )
                }
                onDeleteStudent={(params) =>
                  withSavingIndicator(() =>
                    deleteStudentAndRelatedData({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onBulkDeleteStudents={(params) =>
                  withSavingIndicator(() =>
                    bulkDeleteStudentsAndRelatedData({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onFetchPrivateContact={getStudentPrivateContact}
                onUpsertClassroom={(params) =>
                  withSavingIndicator(() => upsertClassroom({ user, ...params }))
                }
                onToggleClassroom={(classroomId, active) =>
                  withSavingIndicator(() => toggleClassroomActive(classroomId, active))
                }
                onCreateGradeWithRooms={(params) =>
                  withSavingIndicator(() =>
                    createGradeLevelWithRooms({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onEditClassroom={(params) =>
                  withSavingIndicator(() =>
                    editClassroomAndCascade({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onDeleteClassroom={(params) =>
                  withSavingIndicator(() =>
                    deleteClassroomAndCleanup({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onRenameGradeLevel={(params) =>
                  withSavingIndicator(() =>
                    renameGradeLevelAndCascade({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onDeleteGradeLevel={(params) =>
                  withSavingIndicator(() =>
                    deleteGradeLevelAndClassrooms({
                      user,
                      actorName: userProfile.displayName,
                      actorRole: userProfile.role,
                      ...params,
                    })
                  )
                }
                onSelectStudent={setSelectedStudentModal}
                onImportExcelStudents={(rows) =>
                  withSavingIndicator(() =>
                    importStudentsFromExcel({
                      user,
                      rows,
                      existingStudents: students,
                      existingClassrooms: classrooms,
                    })
                  )
                }
              />
            )}

          {activeTab === 'behavior' &&
            (userProfile.role === 'admin' ||
              userProfile.role === 'student_affairs' ||
              userProfile.role === 'executive') && (
              <BehaviorManageView
              currentUserProfile={userProfile}
              students={behaviorStudentsForUser}
              classrooms={behaviorClassroomsForUser}
              indicators={behaviorIndicators}
              records={behaviorRecordsForUser}
              selectedDate={selectedDate}
              semesterCode={currentSemesterCode}
              baseScore={schoolSettings?.behaviorBaseScore ?? DEFAULT_BEHAVIOR_BASE_SCORE}
              loading={dataLoading}
              isSemesterLocked={isCurrentSemesterLocked}
              pdpaConsentsByStudent={pdpaConsentsByStudent}
              onSelectStudent={setSelectedStudentModal}
              onRecordBehaviors={(params) =>
                withSavingIndicator(
                  async () => {
                    try {
                      return await recordStudentBehaviors({
                        user,
                        actorName: userProfile.displayName,
                        actorRole: userProfile.role,
                        ...params,
                      });
                    } catch (err) {
                      if (isOfflineOrNetworkError(err)) {
                        enqueueOfflineOperation(
                          user.uid,
                          {
                            kind: 'behavior_record',
                            dateKey: params.dateKey,
                            semesterCode: params.semesterCode,
                            studentIds: params.students.map((s) => s.id),
                            indicatorId: params.indicator.id,
                            customPointsMagnitude: params.customPointsMagnitude,
                            note: params.note,
                          },
                          `พฤติกรรม ${params.indicator.title} (${params.students.length} คน)`
                        );
                        return params.students.length;
                      }
                      throw err;
                    }
                  },
                  params.indicator.type === 'merit' ? 'present' : 'absent',
                  params.indicator.type === 'merit'
                    ? 'เพิ่มคะแนน · กำลังบันทึก'
                    : 'หักคะแนน · กำลังบันทึก'
                )
              }
              onBehaviorTapEffect={(type, label) =>
                triggerColorCircleFlash(
                  type === 'merit' ? 'present' : 'absent',
                  label || (type === 'merit' ? 'เลือก: เพิ่มคะแนน (+)' : 'เลือก: หักคะแนน (-)')
                )
              }
              onDeleteRecord={(record) =>
                withSavingIndicator(() =>
                  deleteBehaviorRecord({
                    user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    record,
                  })
                )
              }
              onUpsertIndicator={(params) =>
                withSavingIndicator(() =>
                  upsertBehaviorIndicator({
                    user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    ...params,
                  })
                )
              }
              onToggleIndicatorActive={(indicator) =>
                withSavingIndicator(() =>
                  toggleBehaviorIndicatorActive({
                    user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    indicator,
                  })
                )
              }
              onDeleteIndicator={(indicator) =>
                withSavingIndicator(() =>
                  deleteBehaviorIndicator({
                    user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    indicator,
                  })
                )
              }
              onSeedDefaultIndicators={() =>
                withSavingIndicator(() =>
                  seedDefaultBehaviorIndicators({
                    user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    existingIndicators: behaviorIndicators,
                  })
                )
              }
              onSaveBaseScore={
                userProfile.role === 'admin'
                  ? (baseScore) =>
                      withSavingIndicator(() =>
                        saveBehaviorBaseScoreSetting({
                          adminUser: user,
                          adminName: userProfile.displayName,
                          baseScore,
                          existing: schoolSettings,
                        })
                      )
                  : undefined
              }
            />
          )}

          {activeTab === 'teacher_stats' && isTeacherRole && (
            <TeacherStatsView
              selectedDate={selectedDate}
              currentUserProfile={userProfile}
              students={visibleStudents}
              classrooms={visibleClassrooms}
              attendanceDays={attendanceDays}
              allRecords={visibleAllRecords}
              subjects={subjects}
              sessions={visibleHomeroomSessions}
              classRecords={visibleHomeroomClassRecords}
              behaviorRecords={visibleBehaviorRecords}
              semesterCode={schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE}
              baseScore={schoolSettings?.behaviorBaseScore ?? DEFAULT_BEHAVIOR_BASE_SCORE}
              hasHomeroomScope={Boolean(homeroomFilter && homeroomFilter.length > 0)}
              loading={dataLoading}
              onSelectStudent={setSelectedStudentModal}
            />
          )}

          {activeTab === 'admin_users' && userProfile.role === 'admin' && (
            <AdminAccessControlView
              currentUserProfile={userProfile}
              users={allUsers}
              classrooms={activeClassrooms}
              subjects={subjects}
              students={students}
              schoolSettings={schoolSettings}
              auditLogs={auditLogs}
              seedSampleCount={seedSampleCount}
              onUpdateUserRole={(params) =>
                withSavingIndicator(() => updateUserRoleAssignment({ adminUser: user, ...params }))
              }
              onCreatePasswordUser={(params) =>
                withSavingIndicator(() =>
                  createUsernamePasswordUser({
                    adminUser: user,
                    adminName: userProfile.displayName,
                    ...params,
                  })
                )
              }
              onDeleteUser={(targetUser) =>
                withSavingIndicator(() =>
                  deleteStaffUserAccount({
                    adminUser: user,
                    adminName: userProfile.displayName,
                    targetUser,
                  })
                )
              }
              onClearSeedSampleData={() =>
                withSavingIndicator(() =>
                  clearSeedSampleData({
                    students,
                    records: allRecords,
                    notifications: [],
                    adminUser: user,
                    adminName: userProfile.displayName,
                  })
                )
              }
              onInspectLegacyDatabase={inspectLegacyDatabaseState}
              onCleanupAndAlignDatabase={() =>
                withSavingIndicator(() =>
                  cleanupAndAlignDatabase({
                    adminUser: user,
                    adminName: userProfile.displayName,
                  })
                )
              }
              onSaveSchoolSettings={(params) =>
                withSavingIndicator(() =>
                  saveSchoolSettings({
                    adminUser: user,
                    adminName: userProfile.displayName,
                    existing: schoolSettings,
                    ...params,
                  })
                )
              }
              onPromoteStudents={(params) =>
                withSavingIndicator(() =>
                  promoteStudentsToNextGrade({
                    adminUser: user,
                    adminName: userProfile.displayName,
                    students,
                    existingClassrooms: classrooms,
                    existingSettings: schoolSettings,
                    ...params,
                  })
                )
              }
              onVerifyStaffCredentials={verifyStaffCredentials}
              onChangeStaffPassword={(params) =>
                withSavingIndicator(() =>
                  changeStaffPasswordWithCurrent(params)
                )
              }
              onToggleSemesterArchive={(semesterCode, archive) =>
                withSavingIndicator(async () => {
                  await toggleSemesterArchive({
                    adminUser: user,
                    adminName: userProfile.displayName,
                    semesterCode,
                    archive,
                    existing: schoolSettings,
                  });
                })
              }
              onRevokeUserSessions={(targetUser) =>
                withSavingIndicator(() =>
                  revokeUserSessions({
                    actorUser: user,
                    actorName: userProfile.displayName,
                    actorRole: userProfile.role,
                    targetUser,
                  })
                )
              }
              onExportBackupJson={(includePrivateContacts) =>
                withSavingIndicator(() =>
                  exportFullSystemBackupJson({
                    adminUser: user,
                    adminName: userProfile.displayName,
                    semesterCode: currentSemesterCode,
                    includePrivateContacts,
                  })
                )
              }
              onVerifyBackupFile={(rawText) => verifyBackupJsonFile(rawText)}
              onRestoreBackup={(preview) =>
                withSavingIndicator(() =>
                  restoreSystemBackup({
                    adminUser: user,
                    adminName: userProfile.displayName,
                    preview,
                  })
                )
              }
            />
          )}
        </main>
      </div>

      {/* Tablet Portrait / Mobile Bottom Navigation Bar */}
      <nav
        aria-label="แถบนำทางด้านล่าง"
        className={`no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/98 border-t border-slate-200 h-16 grid ${
          mobileNavItems.length > 5
            ? 'grid-cols-5'
            : MOBILE_GRID_COLS[mobileNavItems.length] || 'grid-cols-5'
        }`}
      >
        {(mobileNavItems.length > 5 ? mobileNavItems.slice(0, 4) : mobileNavItems).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const badgeCount =
            item.id === 'truancy_monitor' ? todayTruancyCount : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setShowMobileMenuDrawer(false);
                setActiveTab(item.id);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors cursor-pointer ${
                active ? 'text-[#0F3D5E] font-semibold' : 'text-slate-500 font-medium hover:text-slate-800'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 w-8 h-0.5 rounded-full bg-[#0F3D5E]"
                />
              )}
              <span
                className={`w-9 h-7 rounded-xl flex items-center justify-center transition-colors ${
                  active ? 'bg-[#0F3D5E]/10 text-[#0F3D5E]' : ''
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <span className="truncate max-w-[72px]">{item.shortLabel}</span>
              {badgeCount > 0 && (
                <span className="absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-md bg-red-600 text-white text-[10px] font-mono tabular-nums flex items-center justify-center shadow-xs">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}

        {mobileNavItems.length > 5 && (
          <button
            type="button"
            onClick={() => setShowMobileMenuDrawer((v) => !v)}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors cursor-pointer ${
              showMobileMenuDrawer || mobileNavItems.slice(4).some((i) => i.id === activeTab)
                ? 'text-[#0F3D5E] font-semibold'
                : 'text-slate-500 font-medium hover:text-slate-800'
            }`}
          >
            {(showMobileMenuDrawer || mobileNavItems.slice(4).some((i) => i.id === activeTab)) && (
              <span
                aria-hidden="true"
                className="absolute top-0 w-8 h-0.5 rounded-full bg-[#0F3D5E]"
              />
            )}
            <span
              className={`w-9 h-7 rounded-xl flex items-center justify-center transition-colors ${
                showMobileMenuDrawer || mobileNavItems.slice(4).some((i) => i.id === activeTab)
                  ? 'bg-[#0F3D5E]/10 text-[#0F3D5E]'
                  : ''
              }`}
            >
              <Menu className="w-[18px] h-[18px]" />
            </span>
            <span>เมนูทั้งหมด</span>
          </button>
        )}
      </nav>

      {/* Mobile / Portrait Tablet Overflow Menu Drawer */}
      <AnimatePresence>
        {showMobileMenuDrawer && mobileNavItems.length > 5 && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="no-print lg:hidden fixed inset-0 z-50 bg-slate-900/55 flex items-end justify-center"
            role="dialog"
            aria-modal="true"
            aria-label="เมนูทั้งหมดของระบบ"
            onClick={() => setShowMobileMenuDrawer(false)}
          >
            <motion.div
              initial={prefersReducedMotion ? false : { y: 24, opacity: 0.95 }}
              animate={{ y: 0, opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { y: 24, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white w-full md:max-w-2xl rounded-t-3xl border-t border-slate-200 pb-8 max-h-[84vh] overflow-y-auto shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Graphic Menu Header Card */}
              <div className="relative bg-gradient-to-r from-[#0F3D5E] via-[#134B72] to-[#0D5C63] text-white px-5 pt-3 pb-4 rounded-t-3xl overflow-hidden">
                <MenuDrawerBannerGraphic />
                <div className="relative z-10 space-y-3">
                  <div className="w-10 h-1 rounded-full bg-white/40 mx-auto" aria-hidden="true" />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={SCHOOL_LOGO_URL}
                        alt="ตราโรงเรียนธรรมโฆสิต"
                        className="w-10 h-10 rounded-full object-contain bg-white p-0.5 shadow-sm shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="text-base font-bold leading-tight">เมนูระบบทั้งหมด</h3>
                        <p className="text-xs text-sky-100/90 truncate mt-0.5">
                          {userProfile.displayName} · {roleMeta.label}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMobileMenuDrawer(false)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                      aria-label="ปิดเมนู"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-4">
                {NAV_GROUP_ORDER.map((groupId) => {
                  const groupItems = mobileNavItems.filter((item) => item.group === groupId);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={groupId} className="space-y-2">
                      <p className="text-[11px] font-bold text-slate-500 tracking-wide">
                        {NAV_GROUP_LABELS[groupId]}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {groupItems.map((item) => {
                          const Icon = item.icon;
                          const active = activeTab === item.id;
                          const badgeCount =
                            item.id === 'truancy_monitor' ? todayTruancyCount : 0;
                          return (
                            <motion.button
                              key={item.id}
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                              type="button"
                              onClick={() => {
                                setActiveTab(item.id);
                                setShowMobileMenuDrawer(false);
                              }}
                              className={`min-h-[54px] px-3 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white shadow-sm'
                                  : 'bg-slate-50/80 border-slate-200 text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                                    active
                                      ? 'bg-white/15 border-white/20 text-white'
                                      : NAV_GROUP_ICON_STYLES[groupId]
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </span>
                                <span className="text-xs font-semibold leading-snug line-clamp-2">
                                  {item.label}
                                </span>
                              </span>
                              {badgeCount > 0 && (
                                <span
                                  className={`font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${
                                    active ? 'bg-white/20 text-white' : 'bg-red-100 text-red-700'
                                  }`}
                                >
                                  {badgeCount}
                                </span>
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <TopCornerPastelSavingEffect
        active={isGlobalSaving}
        tone={globalSavingTone}
        label={globalSavingLabel}
      />

      <StudentAttendanceModal
        student={selectedStudentModal}
        attendanceDays={attendanceDays}
        allRecords={allRecords}
        behaviorRecords={behaviorRecordsForUser}
        behaviorBaseScore={schoolSettings?.behaviorBaseScore ?? DEFAULT_BEHAVIOR_BASE_SCORE}
        semesterCode={schoolSettings?.currentSemesterCode || CURRENT_SEMESTER_CODE}
        onClose={() => setSelectedStudentModal(null)}
      />

      {showChangePassword && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0F3D5E]/10 text-[#0F3D5E] flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="change-password-title" className="text-base font-bold text-slate-900">
                    เปลี่ยนรหัสผ่านของคุณ
                  </h2>
                  <p className="text-xs text-slate-500">
                    บัญชี @{userProfile.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePassword(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangePasswordSubmit} className="p-6 space-y-4">
              {pwError && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pwError}</span>
                </div>
              )}
              {pwSuccess && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pwSuccess}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600">รหัสผ่านปัจจุบัน</label>
                  <button
                    type="button"
                    onClick={() => setShowPwFields((v) => !v)}
                    className="text-xs text-[#0F3D5E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPwFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showPwFields ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  </button>
                </div>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder="กรอกรหัสผ่านปัจจุบัน"
                  autoComplete="current-password"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
                </label>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="กรอกรหัสผ่านใหม่"
                  autoComplete="new-password"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ยืนยันรหัสผ่านใหม่
                </label>
                <input
                  type={showPwFields ? 'text' : 'password'}
                  required
                  value={confirmNewPw}
                  onChange={(e) => setConfirmNewPw(e.target.value)}
                  placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                  autoComplete="new-password"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChangePassword(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  {pwSaving ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSignOutConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-confirm-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 id="signout-confirm-title" className="text-base font-bold text-slate-900">
                ยืนยันการออกจากระบบ
              </h3>
              <p className="text-xs text-slate-600">
                คุณต้องการออกจากระบบบัญชี <span className="font-semibold">@{userProfile.username}</span> ใช่หรือไม่?
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmSignOut}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium cursor-pointer"
              >
                ยืนยันออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      )}

      <PdpaConsentModal
        student={pdpaModalStudent}
        existingConsent={pdpaModalStudent ? pdpaConsentsByStudent[pdpaModalStudent.id] || null : null}
        canEdit={canManagePdpa}
        onSave={(params) =>
          withSavingIndicator(() =>
            savePdpaConsent({
              user,
              actorName: userProfile.displayName,
              actorRole: userProfile.role,
              existing: pdpaConsentsByStudent[params.student.id] || null,
              ...params,
            })
          )
        }
        onClose={() => setPdpaModalStudent(null)}
      />

      <SecurityAndAlertsModal
        open={showSecurityAlertsModal}
        userProfile={userProfile}
        isOnline={isOnline}
        queueItems={offlineQueue}
        queueSyncing={queueSyncing}
        notifPrefs={notifPrefs}
        onUpdateNotifPrefs={(next) => {
          setNotifPrefs(next);
          saveNotificationPrefs(user.uid, next);
        }}
        onSyncQueueNow={syncOfflineQueueNow}
        onClearQueue={() => clearOfflineQueue(user.uid)}
        onRevokeOtherSessions={() =>
          withSavingIndicator(() =>
            revokeUserSessions({
              actorUser: user,
              actorName: userProfile.displayName,
              actorRole: userProfile.role,
              targetUser: userProfile,
            })
          )
        }
        onOpenChangePassword={() => {
          setShowSecurityAlertsModal(false);
          openChangePasswordModal();
        }}
        onClose={() => setShowSecurityAlertsModal(false)}
      />

      <OfflineIndicator
        queueItems={offlineQueue}
        syncing={queueSyncing}
        onSyncNow={() => void syncOfflineQueueNow()}
        onClearFailed={() => clearOfflineQueue(user.uid)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AttendanceAppContent />
    </ErrorBoundary>
  );
}
