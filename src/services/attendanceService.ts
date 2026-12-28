import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  classifyFirestoreError,
  db,
  getSecondaryAuth,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AttendanceDay,
  AttendanceRecord,
  AttendanceStatus,
  AuditActionType,
  BEHAVIOR_CATEGORIES,
  BehaviorCategory,
  BehaviorIndicator,
  BehaviorIndicatorType,
  BehaviorRecord,
  BLUEPRINT_LIMITS,
  CLASSROOMS,
  ClassroomEntity,
  CURRENT_SEMESTER_CODE,
  DEFAULT_BEHAVIOR_BASE_SCORE,
  ExcelImportStudentRow,
  INITIAL_ADMIN_EMAIL,
  INITIAL_ADMIN_USERNAME,
  normalizeUserRole,
  ParentNotification,
  PdpaConsentMethod,
  PdpaConsentRecord,
  PdpaConsentStatus,
  SCHOOL_ID,
  SchoolSettings,
  STANDARD_GRADE_LEVELS,
  Student,
  StudentPrivateContact,
  USERNAME_AUTH_DOMAIN,
  USERNAME_PATTERN,
  UserProfile,
  UserRole,
} from '../types/attendance';
import {
  computeClassroomSortOrder,
  makeClassroomDocId,
  parseClassroomName,
} from '../utils/classrooms';
import {
  buildClassroomLineSummaryText,
  formatLineAttendanceMessage,
} from './lineNotificationService';
import {
  buildSemesterSchoolDates,
  formatThaiShortDate,
  getTodayDateKey,
  getWeekNumberForDate,
} from '../utils/thaiDates';

const SEED_ROSTER: Array<{
  id: string;
  studentCode: string;
  fullName: string;
  classroom: string;
  numberInRoom: number;
  parentName: string;
  parentPhone: string;
  parentLineId: string;
}> = [
  // ม.1/1
  { id: 'stu_67101', studentCode: '67101', fullName: 'เด็กชายณัฐวัฒน์ นาหม่อม', classroom: 'ม.1/1', numberInRoom: 1, parentName: 'นางวันเพ็ญ นาหม่อม', parentPhone: '081-523-7741', parentLineId: 'wanpen_nm' },
  { id: 'stu_67102', studentCode: '67102', fullName: 'เด็กหญิงปิยธิดา สงวนนาม', classroom: 'ม.1/1', numberInRoom: 2, parentName: 'นายมนัส สงวนนาม', parentPhone: '089-310-6542', parentLineId: 'manat_sn' },
  { id: 'stu_67103', studentCode: '67103', fullName: 'เด็กชายธีรภัทร คงแก้ว', classroom: 'ม.1/1', numberInRoom: 3, parentName: 'นางสมพร คงแก้ว', parentPhone: '086-824-1190', parentLineId: 'somporn_kk' },
  { id: 'stu_67104', studentCode: '67104', fullName: 'เด็กหญิงศิริลักษณ์ มณีโชติ', classroom: 'ม.1/1', numberInRoom: 4, parentName: 'นายปรีชา มณีโชติ', parentPhone: '084-903-2258', parentLineId: 'preecha_mc' },
  { id: 'stu_67105', studentCode: '67105', fullName: 'เด็กชายชนาธิป ชัยชนะ', classroom: 'ม.1/1', numberInRoom: 5, parentName: 'นางยุพิน ชัยชนะ', parentPhone: '082-449-8760', parentLineId: 'yupin_cc' },
  { id: 'stu_67106', studentCode: '67106', fullName: 'เด็กหญิงอริสรา ธรรมรักษ์', classroom: 'ม.1/1', numberInRoom: 6, parentName: 'นายไพศาล ธรรมรักษ์', parentPhone: '087-112-4390', parentLineId: 'paisan_tr' },
  // ม.2/1
  { id: 'stu_67201', studentCode: '67201', fullName: 'เด็กชายพีรพัฒน์ ลิ่มสกุล', classroom: 'ม.2/1', numberInRoom: 1, parentName: 'นางอำไพ ลิ่มสกุล', parentPhone: '081-670-9912', parentLineId: 'ampai_ls' },
  { id: 'stu_67202', studentCode: '67202', fullName: 'เด็กหญิงเบญจวรรณ ทองปลอด', classroom: 'ม.2/1', numberInRoom: 2, parentName: 'นายสมบัติ ทองปลอด', parentPhone: '089-245-3301', parentLineId: 'sombat_tp' },
  { id: 'stu_67203', studentCode: '67203', fullName: 'เด็กชายภานุพงศ์ วงศ์สุวรรณ', classroom: 'ม.2/1', numberInRoom: 3, parentName: 'นางนภา วงศ์สุวรรณ', parentPhone: '086-532-8840', parentLineId: 'napa_ws' },
  { id: 'stu_67204', studentCode: '67204', fullName: 'เด็กหญิงกมลชนก ชูทอง', classroom: 'ม.2/1', numberInRoom: 4, parentName: 'นายเอกชัย ชูทอง', parentPhone: '084-319-7723', parentLineId: 'ekachai_ct' },
  { id: 'stu_67205', studentCode: '67205', fullName: 'เด็กชายกฤตเมธ บุญช่วย', classroom: 'ม.2/1', numberInRoom: 5, parentName: 'นางละมัย บุญช่วย', parentPhone: '082-780-1145', parentLineId: 'lamai_bc' },
  { id: 'stu_67206', studentCode: '67206', fullName: 'เด็กหญิงภัทรานิษฐ์ แก้วมณี', classroom: 'ม.2/1', numberInRoom: 6, parentName: 'นายจรูญ แก้วมณี', parentPhone: '087-604-5589', parentLineId: 'jaroon_km' },
  // ม.3/1
  { id: 'stu_67301', studentCode: '67301', fullName: 'นายธนากร สุขเกษม', classroom: 'ม.3/1', numberInRoom: 1, parentName: 'นางบุญเรือน สุขเกษม', parentPhone: '081-394-6620', parentLineId: 'boonruen_sk' },
  { id: 'stu_67302', studentCode: '67302', fullName: 'นางสาวณัฐธิดา จิตต์มั่น', classroom: 'ม.3/1', numberInRoom: 2, parentName: 'นายสุชาติ จิตต์มั่น', parentPhone: '089-817-2204', parentLineId: 'suchat_jm' },
  { id: 'stu_67303', studentCode: '67303', fullName: 'นายสิรวิชญ์ แดงประเสริฐ', classroom: 'ม.3/1', numberInRoom: 3, parentName: 'นางดวงใจ แดงประเสริฐ', parentPhone: '086-198-4431', parentLineId: 'duangjai_dp' },
  { id: 'stu_67304', studentCode: '67304', fullName: 'นางสาวพิมพ์ชนก สังข์ทอง', classroom: 'ม.3/1', numberInRoom: 4, parentName: 'นายประสิทธิ์ สังข์ทอง', parentPhone: '084-650-9981', parentLineId: 'prasit_st' },
  { id: 'stu_67305', studentCode: '67305', fullName: 'นายอภิสิทธิ์ รักชาติ', classroom: 'ม.3/1', numberInRoom: 5, parentName: 'นางสมจิต รักชาติ', parentPhone: '082-914-3377', parentLineId: 'somjit_rc' },
  { id: 'stu_67306', studentCode: '67306', fullName: 'นางสาววริศรา พรหมมา', classroom: 'ม.3/1', numberInRoom: 6, parentName: 'นายธีระ พรหมมา', parentPhone: '087-521-7708', parentLineId: 'theera_pm' },
  // ม.4/1
  { id: 'stu_67401', studentCode: '67401', fullName: 'นายปุณณวิชญ์ สุขสวัสดิ์', classroom: 'ม.4/1', numberInRoom: 1, parentName: 'นางสุภาพร สุขสวัสดิ์', parentPhone: '081-412-8801', parentLineId: 'supaporn_s' },
  { id: 'stu_67402', studentCode: '67402', fullName: 'นางสาวณัฐณิชา แก้วประดับ', classroom: 'ม.4/1', numberInRoom: 2, parentName: 'นายสมชาย แก้วประดับ', parentPhone: '089-731-4502', parentLineId: 'somchai_kp' },
  { id: 'stu_67403', studentCode: '67403', fullName: 'นายธนกฤต จันทร์เพ็ญ', classroom: 'ม.4/1', numberInRoom: 3, parentName: 'นางวรรณา จันทร์เพ็ญ', parentPhone: '086-290-1123', parentLineId: 'wanna_cp' },
  { id: 'stu_67404', studentCode: '67404', fullName: 'นางสาวกัญญาวีร์ หนูทอง', classroom: 'ม.4/1', numberInRoom: 4, parentName: 'นายประเสริฐ หนูทอง', parentPhone: '084-518-3340', parentLineId: 'prasert_nt' },
  { id: 'stu_67405', studentCode: '67405', fullName: 'นายศุภณัฐ รัตนมณี', classroom: 'ม.4/1', numberInRoom: 5, parentName: 'นางจินตนา รัตนมณี', parentPhone: '082-641-9905', parentLineId: 'jintana_rm' },
  { id: 'stu_67406', studentCode: '67406', fullName: 'นางสาวปภาวรินท์ ชูศรี', classroom: 'ม.4/1', numberInRoom: 6, parentName: 'นายวิรัตน์ ชูศรี', parentPhone: '087-392-1844', parentLineId: 'wirat_cs' },
  // ม.5/1
  { id: 'stu_67501', studentCode: '67501', fullName: 'นายกิตติกวิน ทองคำ', classroom: 'ม.5/1', numberInRoom: 1, parentName: 'นางมาลี ทองคำ', parentPhone: '081-893-2201', parentLineId: 'malee_tk' },
  { id: 'stu_67502', studentCode: '67502', fullName: 'นางสาวพิชญาภา อินทร์สุวรรณ', classroom: 'ม.5/1', numberInRoom: 2, parentName: 'นายอนันต์ อินทร์สุวรรณ', parentPhone: '089-402-7712', parentLineId: 'anan_is' },
  { id: 'stu_67503', studentCode: '67503', fullName: 'นายณัฏฐพล ช่วยชู', classroom: 'ม.5/1', numberInRoom: 3, parentName: 'นางนงนุช ช่วยชู', parentPhone: '086-745-3910', parentLineId: 'nongnuch_cc' },
  { id: 'stu_67504', studentCode: '67504', fullName: 'นางสาวพรปวีณ์ แซ่ลิ่ม', classroom: 'ม.5/1', numberInRoom: 4, parentName: 'นายสมศักดิ์ แซ่ลิ่ม', parentPhone: '083-190-5561', parentLineId: 'somsak_sl' },
  { id: 'stu_67505', studentCode: '67505', fullName: 'นายภูวดล มากมี', classroom: 'ม.5/1', numberInRoom: 5, parentName: 'นางสายใจ มากมี', parentPhone: '085-611-4429', parentLineId: 'saijai_mm' },
  { id: 'stu_67506', studentCode: '67506', fullName: 'นางสาวชนาภา บุญรอด', classroom: 'ม.5/1', numberInRoom: 6, parentName: 'นายสุรชัย บุญรอด', parentPhone: '088-334-9012', parentLineId: 'surachai_br' },
  // ม.6/1
  { id: 'stu_67601', studentCode: '67601', fullName: 'นายวรเมธ ศรีสงขลา', classroom: 'ม.6/1', numberInRoom: 1, parentName: 'นางอรุณี ศรีสงขลา', parentPhone: '081-958-1122', parentLineId: 'arunee_ssk' },
  { id: 'stu_67602', studentCode: '67602', fullName: 'นางสาวธัญชนก พลเดช', classroom: 'ม.6/1', numberInRoom: 2, parentName: 'นายวินัย พลเดช', parentPhone: '089-612-8834', parentLineId: 'winai_pd' },
  { id: 'stu_67603', studentCode: '67603', fullName: 'นายพัชรพล ดำรงค์', classroom: 'ม.6/1', numberInRoom: 3, parentName: 'นางกัลยา ดำรงค์', parentPhone: '086-409-7123', parentLineId: 'kanlaya_dr' },
  { id: 'stu_67604', studentCode: '67604', fullName: 'นางสาวณิชาภัทร ขาวสะอาด', classroom: 'ม.6/1', numberInRoom: 4, parentName: 'นายสุเทพ ขาวสะอาด', parentPhone: '084-772-5091', parentLineId: 'suthep_ks' },
  { id: 'stu_67605', studentCode: '67605', fullName: 'นายจิรายุ ปานแก้ว', classroom: 'ม.6/1', numberInRoom: 5, parentName: 'นางรัตนา ปานแก้ว', parentPhone: '082-135-6678', parentLineId: 'rattana_pk' },
  { id: 'stu_67606', studentCode: '67606', fullName: 'นางสาวสุพิชญา เพชรรัตน์', classroom: 'ม.6/1', numberInRoom: 6, parentName: 'นายนิคม เพชรรัตน์', parentPhone: '087-889-3210', parentLineId: 'nikom_pr' },
];

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export function formatAssignedRoomsSummary(
  role: UserRole,
  assignedRooms: string[],
  assignedSubjects: string[] = []
): string {
  if (role === 'admin' || role === 'student_affairs' || role === 'executive') {
    return 'ทุกห้อง';
  }
  if (role === 'advisor' || role === 'subject_teacher') {
    const hasRooms = Boolean(assignedRooms && assignedRooms.length > 0);
    const hasSubjects = Boolean(assignedSubjects && assignedSubjects.length > 0);
    if (hasRooms && hasSubjects) {
      return clampStr(`${assignedRooms.join(',')} · ${assignedSubjects.length}วิชา`, 32);
    }
    if (hasRooms) {
      return clampStr(assignedRooms.join(', '), 32);
    }
    if (hasSubjects) {
      return clampStr(`สอน ${assignedSubjects.length} รายวิชา`, 32);
    }
    return 'ยังไม่ได้กำหนดห้อง/วิชา';
  }
  if (!assignedRooms || assignedRooms.length === 0) {
    return 'ยังไม่ได้กำหนดห้อง';
  }
  return clampStr(assignedRooms.join(', '), 32);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function deriveCleanUsername(raw: Record<string, unknown>): string {
  const existingUsername = typeof raw.username === 'string' ? raw.username.trim().toLowerCase() : '';
  if (
    existingUsername &&
    USERNAME_PATTERN.test(existingUsername) &&
    !existingUsername.startsWith('.') &&
    !existingUsername.endsWith('.') &&
    !existingUsername.includes('..')
  ) {
    return existingUsername;
  }

  const rawEmail = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const localPart = rawEmail.includes('@') ? rawEmail.split('@')[0] : rawEmail;
  let cleaned = localPart
    .replace(/[^a-z0-9._-]/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);

  if (cleaned.length < 3) {
    const uidPart = String(raw.uid || 'staff')
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    cleaned = `user_${uidPart}`.slice(0, 32);
  }
  return cleaned;
}

export function usernameToAuthEmail(usernameInput: string): string {
  let cleaned = usernameInput.trim().toLowerCase();
  if (cleaned.startsWith('@') && !cleaned.slice(1).includes('@')) {
    cleaned = cleaned.slice(1);
  }
  if (!cleaned) {
    throw new Error('กรุณากรอก Username ผู้ใช้งาน');
  }
  const internalSuffix = `@${USERNAME_AUTH_DOMAIN}`;
  if (cleaned.endsWith(internalSuffix)) {
    cleaned = cleaned.slice(0, -internalSuffix.length);
  }
  if (cleaned.includes('@')) {
    throw new Error('กรุณาเข้าสู่ระบบด้วย Username (เช่น admin หรือ kru.somchai) โดยไม่ต้องกรอกอีเมล');
  }
  if (
    !USERNAME_PATTERN.test(cleaned) ||
    cleaned.startsWith('.') ||
    cleaned.endsWith('.') ||
    cleaned.includes('..')
  ) {
    throw new Error(
      'รูปแบบ Username ไม่ถูกต้อง (ใช้ตัวอักษรภาษาอังกฤษ a-z ตัวเลข หรือ . _ - ความยาว 3–32 ตัว)'
    );
  }
  return `${cleaned}@${USERNAME_AUTH_DOMAIN}`;
}

export function normalizeUserProfile(raw: Record<string, unknown>): UserProfile {
  const role = normalizeUserRole(typeof raw.role === 'string' ? raw.role : undefined);
  const isTeacher = role === 'advisor' || role === 'subject_teacher';
  const rawRooms = Array.isArray(raw.assignedRooms)
    ? raw.assignedRooms.filter((r): r is string => typeof r === 'string' && r.trim().length >= 2).slice(0, 10)
    : [];
  const rawSubjects = Array.isArray(raw.assignedSubjects)
    ? Array.from(
        new Set(
          raw.assignedSubjects
            .filter(
              (s): s is string =>
                typeof s === 'string' &&
                s.trim().length >= 1 &&
                s.trim().length <= 128 &&
                BLUEPRINT_LIMITS.ID_PATTERN.test(s.trim())
            )
            .map((s) => s.trim())
        )
      ).slice(0, BLUEPRINT_LIMITS.MAX_ASSIGNED_SUBJECTS)
    : [];
  const cleanSubjects = isTeacher ? rawSubjects : [];
  const rawAssignedRoom = typeof raw.assignedRoom === 'string' ? raw.assignedRoom : '';
  const fallbackRooms =
    rawRooms.length > 0
      ? rawRooms
      : isTeacher &&
          rawAssignedRoom &&
          rawAssignedRoom !== 'ทุกห้อง' &&
          rawAssignedRoom !== 'ยังไม่ได้กำหนดห้อง' &&
          rawAssignedRoom !== 'ยังไม่ได้กำหนดรายวิชา' &&
          rawAssignedRoom !== 'ยังไม่ได้กำหนดห้อง/วิชา' &&
          rawAssignedRoom !== 'รายวิชา & คาบสอน' &&
          !rawAssignedRoom.startsWith('สอน ')
        ? [rawAssignedRoom]
        : [];
  const username = deriveCleanUsername(raw);
  const hasValidRawUsername =
    typeof raw.username === 'string' &&
    USERNAME_PATTERN.test(raw.username.trim().toLowerCase()) &&
    !raw.username.startsWith('.') &&
    !raw.username.endsWith('.') &&
    !raw.username.includes('..');
  const needsSchemaAlignment =
    !hasValidRawUsername ||
    raw.authProvider !== 'password' ||
    'inviteDocId' in raw ||
    'photoURL' in raw ||
    !('createdAt' in raw) ||
    !Array.isArray(raw.assignedRooms) ||
    typeof raw.active !== 'boolean' ||
    raw.role === 'teacher' ||
    raw.role === 'parent';

  return {
    uid: String(raw.uid || ''),
    schoolId: SCHOOL_ID,
    username,
    displayName: String(raw.displayName || 'ผู้ใช้งานระบบ'),
    email: String(raw.email || `${username}@${USERNAME_AUTH_DOMAIN}`),
    role,
    assignedRoom: isTeacher
      ? formatAssignedRoomsSummary(role, fallbackRooms, cleanSubjects)
      : rawAssignedRoom || formatAssignedRoomsSummary(role, fallbackRooms, cleanSubjects),
    assignedRooms: isTeacher ? fallbackRooms : [],
    assignedSubjects: cleanSubjects,
    active: typeof raw.active === 'boolean' ? raw.active : true,
    authProvider: 'password',
    sessionEpoch:
      typeof raw.sessionEpoch === 'number' &&
      Number.isInteger(raw.sessionEpoch) &&
      raw.sessionEpoch >= 1
        ? raw.sessionEpoch
        : 1,
    needsSchemaAlignment,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

let activeAdminBootstrapPromise: Promise<UserProfile> | null = null;
let pendingInitialAdminDisplayName = 'ผู้ดูแลระบบหลัก';

export interface BootstrapStatusResult {
  status: 'initialized' | 'uninitialized' | 'error';
  errorSummary?: ReturnType<typeof classifyFirestoreError>;
}

export async function checkBootstrapStatus(): Promise<BootstrapStatusResult> {
  try {
    const snap = await getDoc(doc(db, 'appStatus', 'bootstrap'));
    return {
      status: snap.exists() && snap.data()?.initialized === true ? 'initialized' : 'uninitialized',
    };
  } catch (error) {
    return {
      status: 'error',
      errorSummary: classifyFirestoreError(error, 'appStatus/bootstrap'),
    };
  }
}

export async function checkBootstrapInitialized(): Promise<boolean> {
  const res = await checkBootstrapStatus();
  return res.status === 'initialized';
}

async function commitInitialAdminBootstrap(user: User, displayName: string): Promise<UserProfile> {
  if (activeAdminBootstrapPromise) {
    return activeAdminBootstrapPromise;
  }

  activeAdminBootstrapPromise = (async () => {
    const safeName = clampStr(displayName || 'ผู้ดูแลระบบหลัก', BLUEPRINT_LIMITS.MAX_NAME);
    const bootstrapRef = doc(db, 'appStatus', 'bootstrap');
    const adminRef = doc(db, 'admins', user.uid);
    const userRef = doc(db, 'users', user.uid);

    const bootstrapSnap = await getDoc(bootstrapRef);
    const batch = writeBatch(db);

    const profilePayload = {
      uid: user.uid,
      schoolId: SCHOOL_ID,
      username: INITIAL_ADMIN_USERNAME,
      displayName: safeName,
      email: INITIAL_ADMIN_EMAIL,
      authProvider: 'password' as const,
      role: 'admin' as const,
      assignedRoom: 'ทุกห้อง',
      assignedRooms: [] as string[],
      assignedSubjects: [] as string[],
      active: true,
      sessionEpoch: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (!bootstrapSnap.exists()) {
      batch.set(bootstrapRef, {
        initialized: true,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(adminRef, {
      username: INITIAL_ADMIN_USERNAME,
      email: INITIAL_ADMIN_EMAIL,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
    batch.set(userRef, profilePayload);

    await batch.commit();
    return normalizeUserProfile(profilePayload);
  })();

  try {
    return await activeAdminBootstrapPromise;
  } finally {
    activeAdminBootstrapPromise = null;
  }
}

export async function initializeFirstAdminAccount(params: {
  password: string;
  displayName?: string;
}): Promise<UserProfile> {
  if (params.password.length < 8 || params.password.length > 128) {
    throw new Error('รหัสผ่าน Admin ต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
  }
  const alreadyInitialized = await checkBootstrapInitialized();
  if (alreadyInitialized) {
    throw new Error('ระบบมีบัญชี Admin เริ่มต้นอยู่แล้ว กรุณาเข้าสู่ระบบด้วย Username และรหัสผ่าน');
  }

  const safeName = clampStr(params.displayName || 'ผู้ดูแลระบบหลัก', BLUEPRINT_LIMITS.MAX_NAME);
  pendingInitialAdminDisplayName = safeName;

  let signedUser: User;
  try {
    const cred = await createUserWithEmailAndPassword(auth, INITIAL_ADMIN_EMAIL, params.password);
    signedUser = cred.user;
    await updateProfile(signedUser, { displayName: safeName }).catch(() => {});
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      try {
        const cred = await signInWithEmailAndPassword(auth, INITIAL_ADMIN_EMAIL, params.password);
        signedUser = cred.user;
      } catch {
        throw new Error(
          'พบบัญชี admin ถูกสร้างไว้แล้วใน Firebase Authentication แต่รหัสผ่านไม่ตรงกัน กรุณาเข้าสู่ระบบด้วยรหัสผ่านเดิม'
        );
      }
    } else if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'ยังไม่ได้เปิดใช้งานระบบยืนยันตัวตน Email/Password ใน Firebase Console (Authentication → Sign-in method → Email/Password)'
      );
    } else if (code === 'auth/weak-password') {
      throw new Error('รหัสผ่านไม่ปลอดภัยเพียงพอ กรุณากำหนดอย่างน้อย 6 ตัวอักษร');
    } else {
      throw err instanceof Error ? err : new Error('ไม่สามารถตั้งค่าบัญชี Admin เริ่มต้นได้');
    }
  }

  return ensureUserAndAdmin(signedUser, safeName);
}

export async function ensureUserAndAdmin(
  user: User,
  preferredDisplayName?: string
): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const adminRef = doc(db, 'admins', user.uid);
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  const isInitialAdminIdentity = normalizedEmail === INITIAL_ADMIN_EMAIL.toLowerCase();

  try {
    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch (readErr) {
      const classified = classifyFirestoreError(readErr, `users/${user.uid}`);
      if (classified.code === 'quota' || classified.code === 'offline') {
        throw new Error(classified.message);
      }

      if (isInitialAdminIdentity) {
        const bootstrapRes = await checkBootstrapStatus();
        if (bootstrapRes.status === 'uninitialized') {
          return await commitInitialAdminBootstrap(
            user,
            preferredDisplayName || pendingInitialAdminDisplayName
          );
        }
      }

      await signOut(auth).catch(() => {});
      throw new Error(
        classified.code === 'permission'
          ? 'บัญชี Username นี้ยังไม่ได้รับสิทธิ์จากผู้ดูแลระบบ หรือถูกระงับการใช้งาน กรุณาติดต่อ Admin'
          : 'ไม่พบบัญชี Username นี้ในระบบโรงเรียน หรือบัญชีถูกระงับการใช้งาน กรุณาติดต่อ Admin'
      );
    }

    if (userSnap.exists()) {
      const raw = userSnap.data() as Record<string, unknown>;
      const normalized = normalizeUserProfile(raw);

      // Auto-align legacy user document fields (missing username, inviteDocId, photoURL, missing createdAt, old roles/provider)
      if (normalized.needsSchemaAlignment) {
        const isLegacyRole = raw.role === 'teacher' || raw.role === 'parent';
        const nextRole = isLegacyRole ? ('advisor' as const) : normalized.role;
        const nextRooms = isLegacyRole ? ([] as string[]) : normalized.assignedRooms;
        const nextAssignedRoom = isLegacyRole
          ? 'ยังไม่ได้กำหนดห้อง'
          : formatAssignedRoomsSummary(nextRole, nextRooms, normalized.assignedSubjects);

        const alignPayload: Record<string, unknown> = {
          username: normalized.username,
          authProvider: 'password',
          role: nextRole,
          assignedRoom: nextAssignedRoom,
          assignedRooms: nextRooms,
          active: normalized.active,
          updatedAt: serverTimestamp(),
        };
        if ('inviteDocId' in raw) {
          alignPayload.inviteDocId = deleteField();
        }
        if ('photoURL' in raw) {
          alignPayload.photoURL = deleteField();
        }
        if (!('createdAt' in raw)) {
          alignPayload.createdAt = serverTimestamp();
        }

        try {
          await updateDoc(userRef, alignPayload);
          return {
            ...normalized,
            role: nextRole,
            assignedRoom: nextAssignedRoom,
            assignedRooms: nextRooms,
            needsSchemaAlignment: false,
          };
        } catch (alignErr) {
          if (isLegacyRole) {
            const classifiedAlign = classifyFirestoreError(alignErr, `users/${user.uid}`);
            if (classifiedAlign.code === 'quota' || classifiedAlign.code === 'offline') {
              throw new Error(classifiedAlign.message);
            }
            throw new Error(
              'บัญชีผู้ใช้งานยังมีสิทธิ์รูปแบบเดิมในฐานข้อมูล กรุณาแจ้งผู้ดูแลระบบ (Admin) กด "ปรับปรุงฐานข้อมูล" หรือบันทึกสิทธิ์บัญชีนี้อีกครั้ง'
            );
          }
        }
      }

      return normalized;
    }

    if (isInitialAdminIdentity) {
      const bootstrapRes = await checkBootstrapStatus();
      if (bootstrapRes.status === 'error' && bootstrapRes.errorSummary) {
        throw new Error(bootstrapRes.errorSummary.message);
      }
      if (bootstrapRes.status === 'uninitialized') {
        return await commitInitialAdminBootstrap(
          user,
          preferredDisplayName || pendingInitialAdminDisplayName
        );
      }
    }

    // Self-heal if user exists in admins/{uid} registry without a users/{uid} document
    try {
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        const derivedUsername = deriveCleanUsername({
          uid: user.uid,
          email: normalizedEmail,
          username: typeof adminSnap.data()?.username === 'string' ? adminSnap.data().username : undefined,
        });
        const safeName = clampStr(
          preferredDisplayName || user.displayName || 'ผู้ดูแลระบบ',
          BLUEPRINT_LIMITS.MAX_NAME
        );
        const profilePayload = {
          uid: user.uid,
          schoolId: SCHOOL_ID,
          username: derivedUsername,
          displayName: safeName,
          email: normalizedEmail || `${derivedUsername}@${USERNAME_AUTH_DOMAIN}`,
          authProvider: 'password' as const,
          role: 'admin' as const,
          assignedRoom: 'ทุกห้อง',
          assignedRooms: [] as string[],
          assignedSubjects: [] as string[],
          active: true,
          sessionEpoch: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, profilePayload);
        return normalizeUserProfile(profilePayload);
      }
    } catch {
      // Fall through to standard unprovisioned error
    }

    await signOut(auth).catch(() => {});
    throw new Error(
      'บัญชี Username นี้ยังไม่ได้รับการสร้างสิทธิ์จากผู้ดูแลระบบ กรุณาติดต่อ Admin ของโรงเรียน'
    );
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ไม่พบบัญชี') ||
        error.message.includes('ยังไม่ได้รับการสร้างสิทธิ์') ||
        error.message.includes('ยังไม่ได้รับสิทธิ์') ||
        error.message.includes('โควตา') ||
        error.message.includes('เชื่อมต่อฐานข้อมูล') ||
        error.message.includes('สิทธิ์รูปแบบเดิม'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function checkNeedsSeed(): Promise<boolean> {
  try {
    const [studentsSnap, daysSnap] = await Promise.all([
      getDocs(query(collection(db, 'students'), where('schoolId', '==', SCHOOL_ID), limit(1))),
      getDocs(query(collection(db, 'attendanceDays'), where('schoolId', '==', SCHOOL_ID), limit(1))),
    ]);
    return studentsSnap.empty || daysSnap.empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'students');
  }
}

export async function seedInitialSchoolData(user: User, displayName: string): Promise<void> {
  const todayKey = getTodayDateKey();
  const semesterDates = buildSemesterSchoolDates(todayKey, 20);
  const totalStudents = SEED_ROSTER.length;
  const safeDisplayName = clampStr(displayName || 'ครูผู้ดูแลระบบ', BLUEPRINT_LIMITS.MAX_NAME);

  try {
    const [classroomsSnap, studentsSnap, daysSnap, recordsSnap] = await Promise.all([
      getDocs(query(collection(db, 'classrooms'), where('schoolId', '==', SCHOOL_ID), limit(1))),
      getDocs(query(collection(db, 'students'), where('schoolId', '==', SCHOOL_ID), limit(1))),
      getDocs(query(collection(db, 'attendanceDays'), where('schoolId', '==', SCHOOL_ID), limit(1))),
      getDocs(query(collection(db, 'attendanceRecords'), where('schoolId', '==', SCHOOL_ID), limit(1))),
    ]);

    if (classroomsSnap.empty) {
      const clsBatch = writeBatch(db);
      for (const roomName of CLASSROOMS) {
        const parsed = parseClassroomName(roomName);
        const clsId = makeClassroomDocId(parsed.gradeLevel, parsed.roomNumber);
        const clsRef = doc(db, 'classrooms', clsId);
        clsBatch.set(clsRef, {
          schoolId: SCHOOL_ID,
          gradeLevel: parsed.gradeLevel,
          roomNumber: parsed.roomNumber,
          displayName: parsed.displayName,
          sortOrder: computeClassroomSortOrder(parsed.gradeLevel, parsed.roomNumber),
          active: true,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await clsBatch.commit();
    }

    // Batch 1: Students and Private Parent Contacts (36 * 2 = 72 ops)
    if (studentsSnap.empty) {
      const studentBatch = writeBatch(db);
      for (const s of SEED_ROSTER) {
        const stuRef = doc(db, 'students', s.id);
        studentBatch.set(stuRef, {
          schoolId: SCHOOL_ID,
          studentCode: s.studentCode,
          fullName: s.fullName,
          classroom: s.classroom,
          numberInRoom: s.numberInRoom,
          parentName: s.parentName,
          semesterCode: CURRENT_SEMESTER_CODE,
          active: true,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const contactRef = doc(db, 'students', s.id, 'private', 'contact');
        studentBatch.set(contactRef, {
          schoolId: SCHOOL_ID,
          parentPhone: s.parentPhone,
          parentLineId: s.parentLineId,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await studentBatch.commit();
    }

    // Batch 2: 20-Week Semester Historical AttendanceDays (<= 100 ops)
    if (daysSnap.empty) {
      const daysBatch = writeBatch(db);
      for (let i = 0; i < semesterDates.length; i++) {
        const d = semesterDates[i];
        const isToday = d.dateKey === todayKey;

        let absentCount = 0;
        let lateCount = 0;
        let leaveCount = 0;

        if (!isToday) {
          const seedHash = (i * 17 + d.weekNumber * 7) % 11;
          absentCount = seedHash % 3; // 0..2
          lateCount = (seedHash + 1) % 3; // 0..2
          leaveCount = seedHash > 7 ? 2 : seedHash > 3 ? 1 : 0;
        }

        const presentCount = Math.max(0, totalStudents - absentCount - lateCount - leaveCount);
        const dayRef = doc(db, 'attendanceDays', d.dateKey);
        daysBatch.set(dayRef, {
          schoolId: SCHOOL_ID,
          dateKey: d.dateKey,
          monthKey: d.monthKey,
          semesterCode: CURRENT_SEMESTER_CODE,
          weekNumber: d.weekNumber,
          weekLabel: d.weekLabel,
          dayLabel: d.dayLabel,
          totalStudents,
          presentCount,
          lateCount,
          leaveCount,
          absentCount,
          updatedByUid: user.uid,
          updatedByName: safeDisplayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await daysBatch.commit();
    }

    // Batch 3: Recent historical attendance deviations
    if (recordsSnap.empty) {
      const pastDays = semesterDates.filter((d) => d.dateKey < todayKey).slice(-6);
      if (pastDays.length > 0) {
        const detailBatch = writeBatch(db);

        const sampleNotes: Record<'absent' | 'late' | 'leave', string[]> = {
          absent: ['ไม่มาเข้าแถวและยังไม่ติดต่อกลับ', 'ขาดเรียนไม่ทราบสาเหตุ'],
          late: ['รถโดยสารประจำทางล่าช้า', 'มาถึงโรงเรียนเวลา 08.12 น.'],
          leave: ['ผู้ปกครองแจ้งลาป่วยไข้หวัด', 'ลากิจธุระครอบครัว'],
        };

        pastDays.forEach((day, idx) => {
          const stuA = SEED_ROSTER[(idx * 5) % SEED_ROSTER.length];
          const stuB = SEED_ROSTER[(idx * 7 + 3) % SEED_ROSTER.length];
          const stuC = SEED_ROSTER[(idx * 11 + 8) % SEED_ROSTER.length];

          // Absent student
          const recARef = doc(db, 'attendanceRecords', `${day.dateKey}_${stuA.id}`);
          detailBatch.set(recARef, {
            schoolId: SCHOOL_ID,
            dateKey: day.dateKey,
            monthKey: day.monthKey,
            semesterCode: CURRENT_SEMESTER_CODE,
            studentId: stuA.id,
            studentCode: stuA.studentCode,
            studentName: stuA.fullName,
            classroom: stuA.classroom,
            status: 'absent',
            note: sampleNotes.absent[idx % 2],
            facePhotoDataUrl: '',
            faceVerified: false,
            verifiedAtIso: '',
            recordedByUid: user.uid,
            recordedByName: safeDisplayName,
            parentNotified: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          // Late student
          const recBRef = doc(db, 'attendanceRecords', `${day.dateKey}_${stuB.id}`);
          detailBatch.set(recBRef, {
            schoolId: SCHOOL_ID,
            dateKey: day.dateKey,
            monthKey: day.monthKey,
            semesterCode: CURRENT_SEMESTER_CODE,
            studentId: stuB.id,
            studentCode: stuB.studentCode,
            studentName: stuB.fullName,
            classroom: stuB.classroom,
            status: 'late',
            note: sampleNotes.late[idx % 2],
            facePhotoDataUrl: '',
            faceVerified: false,
            verifiedAtIso: '',
            recordedByUid: user.uid,
            recordedByName: safeDisplayName,
            parentNotified: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          // Leave student
          if (idx % 2 === 0) {
            const recCRef = doc(db, 'attendanceRecords', `${day.dateKey}_${stuC.id}`);
            detailBatch.set(recCRef, {
              schoolId: SCHOOL_ID,
              dateKey: day.dateKey,
              monthKey: day.monthKey,
              semesterCode: CURRENT_SEMESTER_CODE,
              studentId: stuC.id,
              studentCode: stuC.studentCode,
              studentName: stuC.fullName,
              classroom: stuC.classroom,
              status: 'leave',
              note: sampleNotes.leave[idx % 2],
              facePhotoDataUrl: '',
              faceVerified: false,
              verifiedAtIso: '',
              recordedByUid: user.uid,
              recordedByName: safeDisplayName,
              parentNotified: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });

        await detailBatch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialSchoolData');
  }
}

export async function saveStudentAttendance(params: {
  user: User;
  teacherName: string;
  dateKey: string;
  student: Student;
  status: AttendanceStatus;
  note: string;
  facePhotoDataUrl?: string;
  faceVerified?: boolean;
  verifiedAtIso?: string;
  existingRecord?: AttendanceRecord;
  existingDay?: AttendanceDay;
  allActiveStudents: Student[];
  dayRecords: AttendanceRecord[];
  autoNotifyParent?: boolean;
  actorRole?: UserRole;
}): Promise<{
  notifiedParent: boolean;
  lineText?: string;
}> {
  const {
    user,
    teacherName,
    dateKey,
    student,
    status,
    note,
    facePhotoDataUrl,
    faceVerified,
    verifiedAtIso,
    existingRecord,
    existingDay,
    allActiveStudents,
    dayRecords,
    autoNotifyParent = true,
  } = params;

  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey)) {
    throw new Error('รูปแบบวันที่ไม่ถูกต้อง');
  }
  if (!BLUEPRINT_LIMITS.ID_PATTERN.test(student.id)) {
    throw new Error('รหัสอ้างอิงนักเรียนไม่ถูกต้อง');
  }

  const safeNote = clampStr(note, BLUEPRINT_LIMITS.MAX_NOTE);
  const safeTeacherName = clampStr(teacherName, BLUEPRINT_LIMITS.MAX_NAME) || 'ครูประจำชั้น';

  const monthKey = dateKey.slice(0, 7);
  const semesterDates = buildSemesterSchoolDates(getTodayDateKey(), 20);
  const weekNumber = getWeekNumberForDate(dateKey, semesterDates);
  const matchedDateMeta = semesterDates.find((d) => d.dateKey === dateKey);
  const weekLabel = matchedDateMeta?.weekLabel || `สัปดาห์ที่ ${weekNumber}`;
  const dayLabel = matchedDateMeta?.dayLabel || formatThaiShortDate(dateKey);

  // Recompute daily totals (every student defaults to 'present' unless overridden)
  const statusMap = new Map<string, AttendanceStatus>();
  for (const stu of allActiveStudents) {
    statusMap.set(stu.id, 'present');
  }
  for (const rec of dayRecords) {
    if (statusMap.has(rec.studentId)) {
      statusMap.set(rec.studentId, rec.status);
    }
  }
  statusMap.set(student.id, status);

  let presentCount = 0;
  let lateCount = 0;
  let leaveCount = 0;
  let absentCount = 0;

  statusMap.forEach((st) => {
    if (st === 'present') presentCount += 1;
    else if (st === 'late') lateCount += 1;
    else if (st === 'leave') leaveCount += 1;
    else if (st === 'absent') absentCount += 1;
  });

  const shouldAutoNotify = false;

  const recordId = `${dateKey}_${student.id}`;
  const recordRef = doc(db, 'attendanceRecords', recordId);
  const dayRef = doc(db, 'attendanceDays', dateKey);

  const [daySnap, recordSnap] = await Promise.all([getDoc(dayRef), getDoc(recordRef)]);
  const serverRecord = recordSnap.exists()
    ? (recordSnap.data() as Partial<AttendanceRecord>)
    : existingRecord;

  const safePhoto = clampStr(
    facePhotoDataUrl !== undefined ? facePhotoDataUrl : serverRecord?.facePhotoDataUrl || '',
    BLUEPRINT_LIMITS.MAX_FACE_DATA_URL
  );
  const isFaceVerified =
    faceVerified !== undefined ? faceVerified : Boolean(serverRecord?.faceVerified);
  const safeVerifiedIso = clampStr(
    verifiedAtIso !== undefined ? verifiedAtIso : serverRecord?.verifiedAtIso || '',
    40
  );
  const parentNotified = false;

  const batch = writeBatch(db);

  if (daySnap.exists()) {
    batch.update(dayRef, {
      totalStudents: allActiveStudents.length,
      presentCount,
      lateCount,
      leaveCount,
      absentCount,
      updatedByUid: user.uid,
      updatedByName: safeTeacherName,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(dayRef, {
      schoolId: SCHOOL_ID,
      dateKey,
      monthKey,
      semesterCode: CURRENT_SEMESTER_CODE,
      weekNumber,
      weekLabel,
      dayLabel,
      totalStudents: allActiveStudents.length,
      presentCount,
      lateCount,
      leaveCount,
      absentCount,
      updatedByUid: user.uid,
      updatedByName: safeTeacherName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (recordSnap.exists()) {
    batch.update(recordRef, {
      status,
      note: safeNote,
      facePhotoDataUrl: safePhoto,
      faceVerified: isFaceVerified,
      verifiedAtIso: safeVerifiedIso,
      recordedByUid: user.uid,
      recordedByName: safeTeacherName,
      parentNotified,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(recordRef, {
      schoolId: SCHOOL_ID,
      dateKey,
      monthKey,
      semesterCode: CURRENT_SEMESTER_CODE,
      studentId: student.id,
      studentCode: clampStr(student.studentCode, BLUEPRINT_LIMITS.MAX_CODE),
      studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.MAX_NAME),
      classroom: clampStr(student.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
      status,
      note: safeNote,
      facePhotoDataUrl: safePhoto,
      faceVerified: isFaceVerified,
      verifiedAtIso: safeVerifiedIso,
      recordedByUid: user.uid,
      recordedByName: safeTeacherName,
      parentNotified,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const lineText = '';

  try {
    await batch.commit();
    if (existingRecord && existingRecord.status !== status) {
      await logAuditEvent({
        actorUser: user,
        actorName: safeTeacherName,
        actorRole: params.actorRole || 'advisor',
        actionType: 'attendance_edit',
        summary: `แก้ไขสถานะ ${student.fullName} (${student.classroom}) วันที่ ${formatThaiShortDate(dateKey)}: ${existingRecord.status} → ${status}${safeNote ? ` (${safeNote})` : ''}`,
        targetLabel: `${student.classroom} · ${student.studentCode}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendanceRecords/${recordId}`);
  }

  return {
    notifiedParent: shouldAutoNotify,
    lineText: lineText || undefined,
  };
}

export interface ConfirmDailySummaryResult {
  notifiedCount: number;
  lineText?: string;
}

export async function confirmDailySummary(params: {
  user: User;
  teacherName: string;
  dateKey: string;
  classroom?: string;
  allActiveStudents: Student[];
  dayRecords: AttendanceRecord[];
  existingDay?: AttendanceDay;
  notifyParents?: boolean;
}): Promise<ConfirmDailySummaryResult> {
  const {
    user,
    teacherName,
    dateKey,
    classroom,
    allActiveStudents,
    dayRecords,
    existingDay,
    notifyParents = false,
  } = params;
  const safeTeacherName = clampStr(teacherName, BLUEPRINT_LIMITS.MAX_NAME) || 'ครูประจำชั้น';
  const monthKey = dateKey.slice(0, 7);
  const semesterDates = buildSemesterSchoolDates(getTodayDateKey(), 20);
  const weekNumber = getWeekNumberForDate(dateKey, semesterDates);
  const matchedDateMeta = semesterDates.find((d) => d.dateKey === dateKey);
  const weekLabel = matchedDateMeta?.weekLabel || `สัปดาห์ที่ ${weekNumber}`;
  const dayLabel = matchedDateMeta?.dayLabel || formatThaiShortDate(dateKey);

  const statusMap = new Map<string, AttendanceStatus>();
  for (const stu of allActiveStudents) {
    statusMap.set(stu.id, 'present');
  }
  for (const rec of dayRecords) {
    if (statusMap.has(rec.studentId)) {
      statusMap.set(rec.studentId, rec.status);
    }
  }

  let presentCount = 0;
  let lateCount = 0;
  let leaveCount = 0;
  let absentCount = 0;
  statusMap.forEach((st) => {
    if (st === 'present') presentCount += 1;
    else if (st === 'late') lateCount += 1;
    else if (st === 'leave') leaveCount += 1;
    else if (st === 'absent') absentCount += 1;
  });

  const dayRef = doc(db, 'attendanceDays', dateKey);
  try {
    const daySnap = await getDoc(dayRef);
    const serverSubmittedRooms =
      daySnap.exists() && Array.isArray(daySnap.data()?.submittedRooms)
        ? (daySnap.data().submittedRooms as string[])
        : Array.isArray(existingDay?.submittedRooms)
          ? existingDay.submittedRooms
          : [];
    const nextSubmittedRooms =
      classroom && classroom.trim().length >= 2 && !serverSubmittedRooms.includes(classroom.trim())
        ? [...serverSubmittedRooms, clampStr(classroom, BLUEPRINT_LIMITS.MAX_ROOM)].slice(0, 100)
        : serverSubmittedRooms;

    if (daySnap.exists()) {
      await updateDoc(dayRef, {
        totalStudents: allActiveStudents.length,
        presentCount,
        lateCount,
        leaveCount,
        absentCount,
        submittedRooms: nextSubmittedRooms,
        updatedByUid: user.uid,
        updatedByName: safeTeacherName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(dayRef, {
        schoolId: SCHOOL_ID,
        dateKey,
        monthKey,
        semesterCode: CURRENT_SEMESTER_CODE,
        weekNumber,
        weekLabel,
        dayLabel,
        totalStudents: allActiveStudents.length,
        presentCount,
        lateCount,
        leaveCount,
        absentCount,
        submittedRooms: nextSubmittedRooms,
        updatedByUid: user.uid,
        updatedByName: safeTeacherName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendanceDays/${dateKey}`);
  }

  const lineText = classroom
    ? buildClassroomLineSummaryText({
        dateKey,
        classroom,
        students: allActiveStudents,
        dayRecords,
      })
    : undefined;

  return {
    notifiedCount: 0,
    lineText,
  };
}

export async function prepareClassroomLineSummary(params: {
  dateKey: string;
  classroom: string;
  students: Student[];
  dayRecords: AttendanceRecord[];
}): Promise<{ ok: boolean; text: string; error?: string }> {
  const text = buildClassroomLineSummaryText({
    dateKey: params.dateKey,
    classroom: params.classroom,
    students: params.students,
    dayRecords: params.dayRecords,
  });

  return {
    ok: true,
    text,
  };
}

export async function ensureDefaultClassroomsIfEmpty(
  user: User,
  existingStudents: Student[]
): Promise<void> {
  try {
    const clsSnap = await getDocs(
      query(collection(db, 'classrooms'), where('schoolId', '==', SCHOOL_ID), limit(1))
    );
    if (!clsSnap.empty) return;

    const roomSet = new Set<string>(CLASSROOMS);
    for (const stu of existingStudents) {
      if (stu.classroom?.trim()) {
        roomSet.add(stu.classroom.trim());
      }
    }

    const batch = writeBatch(db);
    for (const rawRoom of roomSet) {
      const parsed = parseClassroomName(rawRoom);
      const clsId = makeClassroomDocId(parsed.gradeLevel, parsed.roomNumber);
      const clsRef = doc(db, 'classrooms', clsId);
      batch.set(clsRef, {
        schoolId: SCHOOL_ID,
        gradeLevel: clampStr(parsed.gradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL),
        roomNumber: clampStr(parsed.roomNumber, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER),
        displayName: clampStr(parsed.displayName, BLUEPRINT_LIMITS.MAX_ROOM),
        sortOrder: computeClassroomSortOrder(parsed.gradeLevel, parsed.roomNumber),
        active: true,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'classrooms');
  }
}

export async function upsertClassroom(params: {
  user: User;
  gradeLevel: string;
  roomNumber: string;
  active?: boolean;
}): Promise<ClassroomEntity> {
  const safeGrade = clampStr(params.gradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL);
  const safeRoom = clampStr(params.roomNumber, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER);
  if (!safeGrade || !safeRoom) {
    throw new Error('กรุณาระบุระดับชั้นและห้องให้ครบถ้วน');
  }
  const displayName = clampStr(`${safeGrade}/${safeRoom}`, BLUEPRINT_LIMITS.MAX_ROOM);
  if (displayName.length < 2) {
    throw new Error('ชื่อห้องเรียนต้องมีอย่างน้อย 2 ตัวอักษร');
  }

  const sortOrder = computeClassroomSortOrder(safeGrade, safeRoom);
  const classroomId = makeClassroomDocId(safeGrade, safeRoom);
  const clsRef = doc(db, 'classrooms', classroomId);
  const active = params.active ?? true;

  try {
    const existing = await getDoc(clsRef);
    if (existing.exists()) {
      const existingData = existing.data() as ClassroomEntity;
      if (
        existingData.gradeLevel === safeGrade &&
        existingData.roomNumber === safeRoom &&
        existingData.displayName === displayName &&
        existingData.active === active
      ) {
        return {
          id: classroomId,
          schoolId: SCHOOL_ID,
          gradeLevel: safeGrade,
          roomNumber: safeRoom,
          displayName,
          sortOrder,
          active,
          ownerId: existingData.ownerId,
        };
      }
      await updateDoc(clsRef, {
        gradeLevel: safeGrade,
        roomNumber: safeRoom,
        displayName,
        sortOrder,
        active,
        updatedAt: serverTimestamp(),
      });
      return {
        id: classroomId,
        schoolId: SCHOOL_ID,
        gradeLevel: safeGrade,
        roomNumber: safeRoom,
        displayName,
        sortOrder,
        active,
        ownerId: existingData.ownerId,
      };
    }

    await setDoc(clsRef, {
      schoolId: SCHOOL_ID,
      gradeLevel: safeGrade,
      roomNumber: safeRoom,
      displayName,
      sortOrder,
      active,
      ownerId: params.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: classroomId,
      schoolId: SCHOOL_ID,
      gradeLevel: safeGrade,
      roomNumber: safeRoom,
      displayName,
      sortOrder,
      active,
      ownerId: params.user.uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classrooms/${classroomId}`);
  }
}

export async function toggleClassroomActive(classroomId: string, active: boolean): Promise<void> {
  const clsRef = doc(db, 'classrooms', classroomId);
  try {
    await updateDoc(clsRef, {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `classrooms/${classroomId}`);
  }
}

async function commitBatchOps(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
): Promise<void> {
  for (let i = 0; i < ops.length; i += 200) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 200)) {
      op(batch);
    }
    await batch.commit();
  }
}

async function cascadeClassroomChangesInFirestore(params: {
  actorUser: User;
  actorName: string;
  actorRole: UserRole;
  renameMap?: Map<string, string>;
  removeRooms?: Set<string>;
  rosterOnlyTransfer?: boolean;
}): Promise<{ updatedStudents: number; updatedRecords: number }> {
  const {
    actorUser,
    actorName,
    actorRole,
    renameMap = new Map<string, string>(),
    removeRooms = new Set<string>(),
    rosterOnlyTransfer = false,
  } = params;

  if (renameMap.size === 0 && removeRooms.size === 0) {
    return { updatedStudents: 0, updatedRecords: 0 };
  }

  const safeActorName = clampStr(actorName || actorUser.displayName || 'เจ้าหน้าที่', BLUEPRINT_LIMITS.MAX_NAME);
  const batchOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  let updatedStudents = 0;
  let updatedRecords = 0;

  // 1. Students, PDPA consents, Timetable slots (moved on both rename & student-transfer deletion)
  const [studentsSnap, pdpaSnap, slotsSnap, daysSnap] = await Promise.all([
    getDocs(query(collection(db, 'students'), where('schoolId', '==', SCHOOL_ID))),
    getDocs(query(collection(db, 'pdpaConsents'), where('schoolId', '==', SCHOOL_ID))),
    getDocs(query(collection(db, 'timetableSlots'), where('schoolId', '==', SCHOOL_ID))),
    getDocs(query(collection(db, 'attendanceDays'), where('schoolId', '==', SCHOOL_ID))),
  ]);

  if (renameMap.size > 0) {
    for (const d of studentsSnap.docs) {
      const currentRoom = String(d.data().classroom || '');
      const nextRoom = renameMap.get(currentRoom);
      if (nextRoom && nextRoom !== currentRoom) {
        updatedStudents += 1;
        batchOps.push((b) =>
          b.update(d.ref, {
            classroom: clampStr(nextRoom, BLUEPRINT_LIMITS.MAX_ROOM),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    for (const d of pdpaSnap.docs) {
      const currentRoom = String(d.data().classroom || '');
      const nextRoom = renameMap.get(currentRoom);
      if (nextRoom && nextRoom !== currentRoom) {
        updatedRecords += 1;
        batchOps.push((b) =>
          b.update(d.ref, {
            classroom: clampStr(nextRoom, BLUEPRINT_LIMITS.MAX_ROOM),
            recordedByUid: actorUser.uid,
            recordedByName: safeActorName,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    for (const d of slotsSnap.docs) {
      const currentRoom = String(d.data().classroom || '');
      const nextRoom = renameMap.get(currentRoom);
      if (nextRoom && nextRoom !== currentRoom) {
        updatedRecords += 1;
        batchOps.push((b) =>
          b.update(d.ref, {
            classroom: clampStr(nextRoom, BLUEPRINT_LIMITS.MAX_ROOM),
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
  }

  // 2. Attendance days submittedRooms
  for (const d of daysSnap.docs) {
    const rawSubmitted = Array.isArray(d.data().submittedRooms)
      ? (d.data().submittedRooms as unknown[]).filter((r): r is string => typeof r === 'string')
      : [];
    if (rawSubmitted.length === 0) continue;

    let changed = false;
    const nextRooms: string[] = [];
    const seen = new Set<string>();
    for (const r of rawSubmitted) {
      if (removeRooms.has(r)) {
        changed = true;
        continue;
      }
      const mapped = !rosterOnlyTransfer ? renameMap.get(r) ?? r : r;
      if (mapped !== r) changed = true;
      if (mapped.length >= 2 && mapped.length <= BLUEPRINT_LIMITS.MAX_ROOM && !seen.has(mapped)) {
        seen.add(mapped);
        nextRooms.push(mapped);
      }
    }
    if (changed) {
      updatedRecords += 1;
      batchOps.push((b) =>
        b.update(d.ref, {
          submittedRooms: nextRooms.slice(0, 100),
          updatedByUid: actorUser.uid,
          updatedByName: safeActorName,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  // 3. Historical attendance & behavior logs (only on rename, not when deleting & transferring students)
  if (!rosterOnlyTransfer && renameMap.size > 0) {
    const [attSnap, behSnap, sessSnap, classRecSnap] = await Promise.all([
      getDocs(query(collection(db, 'attendanceRecords'), where('schoolId', '==', SCHOOL_ID))),
      getDocs(query(collection(db, 'behaviorRecords'), where('schoolId', '==', SCHOOL_ID))),
      getDocs(query(collection(db, 'classAttendanceSessions'), where('schoolId', '==', SCHOOL_ID))),
      getDocs(query(collection(db, 'classAttendanceRecords'), where('schoolId', '==', SCHOOL_ID))),
    ]);

    for (const snap of [attSnap, behSnap, sessSnap, classRecSnap]) {
      for (const d of snap.docs) {
        const currentRoom = String(d.data().classroom || '');
        const nextRoom = renameMap.get(currentRoom);
        if (nextRoom && nextRoom !== currentRoom) {
          updatedRecords += 1;
          batchOps.push((b) =>
            b.update(d.ref, {
              classroom: clampStr(nextRoom, BLUEPRINT_LIMITS.MAX_ROOM),
              recordedByUid: actorUser.uid,
              recordedByName: safeActorName,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    }
  }

  // 4. Teacher assignedRooms & assignedRoom (Admin only per Firestore security rules)
  if (actorRole === 'admin') {
    const usersSnap = await getDocs(query(collection(db, 'users'), where('schoolId', '==', SCHOOL_ID)));
    for (const d of usersSnap.docs) {
      const data = d.data();
      const rawRooms = Array.isArray(data.assignedRooms)
        ? (data.assignedRooms as unknown[]).filter((r): r is string => typeof r === 'string')
        : [];
      if (rawRooms.length === 0) continue;

      let changed = false;
      const nextRooms: string[] = [];
      const seen = new Set<string>();
      for (const r of rawRooms) {
        if (removeRooms.has(r)) {
          changed = true;
          continue;
        }
        const mapped = renameMap.get(r) ?? r;
        if (mapped !== r) changed = true;
        if (mapped.length >= 2 && mapped.length <= BLUEPRINT_LIMITS.MAX_ROOM && !seen.has(mapped)) {
          seen.add(mapped);
          nextRooms.push(mapped);
        }
      }

      if (changed) {
        const uRole = normalizeUserRole(typeof data.role === 'string' ? data.role : undefined);
        const uSubjects = Array.isArray(data.assignedSubjects)
          ? (data.assignedSubjects as unknown[]).filter((s): s is string => typeof s === 'string')
          : [];
        const slicedRooms = nextRooms.slice(0, 10);
        const summaryRoom = formatAssignedRoomsSummary(uRole, slicedRooms, uSubjects);
        updatedRecords += 1;
        batchOps.push((b) =>
          b.update(d.ref, {
            assignedRooms: slicedRooms,
            assignedRoom: summaryRoom,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
  }

  await commitBatchOps(batchOps);
  return { updatedStudents, updatedRecords };
}

export async function createGradeLevelWithRooms(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  gradeLevel: string;
  roomNumbers: string[];
}): Promise<{ created: ClassroomEntity[]; skippedExisting: string[] }> {
  const safeGrade = clampStr(params.gradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL);
  if (!safeGrade) {
    throw new Error('กรุณาระบุชื่อระดับชั้น');
  }

  const cleanedRooms = Array.from(
    new Set(
      params.roomNumbers
        .map((r) => clampStr(r, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER))
        .filter((r) => r.length >= 1)
    )
  );
  if (cleanedRooms.length === 0) {
    throw new Error('กรุณาระบุหมายเลขห้องอย่างน้อย 1 ห้อง');
  }

  for (const room of cleanedRooms) {
    const combined = `${safeGrade}/${room}`;
    if (combined.length < 2 || combined.length > BLUEPRINT_LIMITS.MAX_ROOM) {
      throw new Error(`ชื่อห้องเรียน "${combined}" ต้องมีความยาว 2–${BLUEPRINT_LIMITS.MAX_ROOM} ตัวอักษร`);
    }
  }

  const created: ClassroomEntity[] = [];
  const skippedExisting: string[] = [];

  try {
    const batchOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const room of cleanedRooms) {
      const displayName = `${safeGrade}/${room}`;
      const classroomId = makeClassroomDocId(safeGrade, room);
      const clsRef = doc(db, 'classrooms', classroomId);
      const snap = await getDoc(clsRef);
      if (snap.exists()) {
        const existingData = snap.data() as ClassroomEntity;
        if (!existingData.active) {
          batchOps.push((b) =>
            b.update(clsRef, {
              active: true,
              updatedAt: serverTimestamp(),
            })
          );
          created.push({
            id: classroomId,
            schoolId: SCHOOL_ID,
            gradeLevel: safeGrade,
            roomNumber: room,
            displayName,
            sortOrder: computeClassroomSortOrder(safeGrade, room),
            active: true,
            ownerId: existingData.ownerId,
          });
        } else {
          skippedExisting.push(displayName);
        }
        continue;
      }

      const sortOrder = computeClassroomSortOrder(safeGrade, room);
      batchOps.push((b) =>
        b.set(clsRef, {
          schoolId: SCHOOL_ID,
          gradeLevel: safeGrade,
          roomNumber: room,
          displayName,
          sortOrder,
          active: true,
          ownerId: params.user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      created.push({
        id: classroomId,
        schoolId: SCHOOL_ID,
        gradeLevel: safeGrade,
        roomNumber: room,
        displayName,
        sortOrder,
        active: true,
        ownerId: params.user.uid,
      });
    }

    await commitBatchOps(batchOps);

    if (created.length > 0) {
      await logAuditEvent({
        actorUser: params.user,
        actorName: params.actorName,
        actorRole: params.actorRole,
        actionType: 'classroom_manage',
        summary: `เพิ่มระดับชั้น ${safeGrade} จำนวน ${created.length} ห้อง (${created.map((c) => c.displayName).join(', ')})`,
        targetLabel: safeGrade,
      });
    }

    return { created, skippedExisting };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'classrooms');
  }
}

export async function editClassroomAndCascade(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  existingClassroom: ClassroomEntity;
  nextGradeLevel: string;
  nextRoomNumber: string;
  nextActive: boolean;
}): Promise<{ updatedClassroom: ClassroomEntity; updatedStudents: number; updatedRecords: number }> {
  const safeGrade = clampStr(params.nextGradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL);
  const safeRoom = clampStr(params.nextRoomNumber, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER);
  if (!safeGrade || !safeRoom) {
    throw new Error('กรุณาระบุระดับชั้นและหมายเลขห้องให้ครบถ้วน');
  }
  const nextDisplayName = `${safeGrade}/${safeRoom}`;
  if (nextDisplayName.length < 2 || nextDisplayName.length > BLUEPRINT_LIMITS.MAX_ROOM) {
    throw new Error(`ชื่อห้องเรียนรวมต้องมีความยาว 2–${BLUEPRINT_LIMITS.MAX_ROOM} ตัวอักษร`);
  }

  const newId = makeClassroomDocId(safeGrade, safeRoom);
  const sortOrder = computeClassroomSortOrder(safeGrade, safeRoom);
  const oldDisplayName = params.existingClassroom.displayName;

  try {
    if (newId === params.existingClassroom.id) {
      const clsRef = doc(db, 'classrooms', newId);
      const snap = await getDoc(clsRef);
      if (snap.exists()) {
        await updateDoc(clsRef, {
          gradeLevel: safeGrade,
          roomNumber: safeRoom,
          displayName: nextDisplayName,
          sortOrder,
          active: params.nextActive,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(clsRef, {
          schoolId: SCHOOL_ID,
          gradeLevel: safeGrade,
          roomNumber: safeRoom,
          displayName: nextDisplayName,
          sortOrder,
          active: params.nextActive,
          ownerId: params.user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await logAuditEvent({
        actorUser: params.user,
        actorName: params.actorName,
        actorRole: params.actorRole,
        actionType: 'classroom_manage',
        summary: `แก้ไขสถานะห้อง ${nextDisplayName} (${params.nextActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'})`,
        targetLabel: nextDisplayName,
      });

      return {
        updatedClassroom: {
          ...params.existingClassroom,
          gradeLevel: safeGrade,
          roomNumber: safeRoom,
          displayName: nextDisplayName,
          sortOrder,
          active: params.nextActive,
        },
        updatedStudents: 0,
        updatedRecords: 0,
      };
    }

    const targetRef = doc(db, 'classrooms', newId);
    const targetSnap = await getDoc(targetRef);
    if (targetSnap.exists()) {
      throw new Error(`มีห้องเรียน "${nextDisplayName}" อยู่ในระบบแล้ว กรุณาใช้ชื่อระดับชั้นหรือหมายเลขห้องอื่น`);
    }

    await setDoc(targetRef, {
      schoolId: SCHOOL_ID,
      gradeLevel: safeGrade,
      roomNumber: safeRoom,
      displayName: nextDisplayName,
      sortOrder,
      active: params.nextActive,
      ownerId: params.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const renameMap = new Map<string, string>([[oldDisplayName, nextDisplayName]]);
    const { updatedStudents, updatedRecords } = await cascadeClassroomChangesInFirestore({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      renameMap,
    });

    const oldRef = doc(db, 'classrooms', params.existingClassroom.id);
    const oldSnap = await getDoc(oldRef);
    if (oldSnap.exists()) {
      await deleteDoc(oldRef);
    }

    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'classroom_manage',
      summary: `แก้ไขห้องเรียน ${oldDisplayName} เป็น ${nextDisplayName} (อัปเดตนักเรียน ${updatedStudents} คน, ข้อมูลที่เกี่ยวข้อง ${updatedRecords} รายการ)`,
      targetLabel: nextDisplayName,
    });

    return {
      updatedClassroom: {
        id: newId,
        schoolId: SCHOOL_ID,
        gradeLevel: safeGrade,
        roomNumber: safeRoom,
        displayName: nextDisplayName,
        sortOrder,
        active: params.nextActive,
        ownerId: params.user.uid,
      },
      updatedStudents,
      updatedRecords,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('อยู่ในระบบแล้ว')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `classrooms/${newId}`);
  }
}

export async function deleteClassroomAndCleanup(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  classroom: ClassroomEntity;
  reassignToClassroom?: string | null;
}): Promise<{ movedStudents: number }> {
  const { user, actorName, actorRole, classroom, reassignToClassroom } = params;
  const targetRoom = reassignToClassroom?.trim() || '';

  try {
    const studentsSnap = await getDocs(
      query(collection(db, 'students'), where('schoolId', '==', SCHOOL_ID))
    );
    const roomStudents = studentsSnap.docs.filter(
      (d) => String(d.data().classroom || '') === classroom.displayName
    );

    if (roomStudents.length > 0 && (!targetRoom || targetRoom === classroom.displayName)) {
      throw new Error(
        `ห้อง ${classroom.displayName} มีนักเรียน ${roomStudents.length} คน กรุณาเลือกห้องปลายทางสำหรับย้ายนักเรียนก่อนลบ`
      );
    }

    let movedStudents = 0;
    const renameMap = new Map<string, string>();
    if (roomStudents.length > 0 && targetRoom) {
      const parsedTarget = parseClassroomName(targetRoom);
      await upsertClassroom({
        user,
        gradeLevel: parsedTarget.gradeLevel,
        roomNumber: parsedTarget.roomNumber,
        active: true,
      });
      renameMap.set(classroom.displayName, targetRoom);
    }

    const res = await cascadeClassroomChangesInFirestore({
      actorUser: user,
      actorName,
      actorRole,
      renameMap,
      removeRooms: new Set([classroom.displayName]),
      rosterOnlyTransfer: true,
    });
    movedStudents = res.updatedStudents;

    const clsRef = doc(db, 'classrooms', classroom.id);
    const clsSnap = await getDoc(clsRef);
    if (clsSnap.exists()) {
      await deleteDoc(clsRef);
    }

    await logAuditEvent({
      actorUser: user,
      actorName,
      actorRole,
      actionType: 'classroom_manage',
      summary:
        movedStudents > 0
          ? `ลบห้องเรียน ${classroom.displayName} และย้ายนักเรียน ${movedStudents} คนไปห้อง ${targetRoom}`
          : `ลบห้องเรียน ${classroom.displayName}`,
      targetLabel: classroom.displayName,
    });

    return { movedStudents };
  } catch (error) {
    if (error instanceof Error && error.message.includes('กรุณาเลือกห้องปลายทาง')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `classrooms/${classroom.id}`);
  }
}

export async function renameGradeLevelAndCascade(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  oldGradeLevel: string;
  newGradeLevel: string;
  classroomsInGrade: ClassroomEntity[];
}): Promise<{ renamedRoomsCount: number; updatedStudents: number; updatedRecords: number }> {
  const oldGrade = params.oldGradeLevel.trim();
  const safeNewGrade = clampStr(params.newGradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL);
  if (!safeNewGrade) {
    throw new Error('กรุณาระบุชื่อระดับชั้นใหม่');
  }
  if (safeNewGrade === oldGrade) {
    throw new Error('ชื่อระดับชั้นใหม่เหมือนกับชื่อเดิม');
  }
  if (params.classroomsInGrade.length === 0) {
    throw new Error('ไม่พบห้องเรียนในระดับชั้นที่ต้องการแก้ไข');
  }

  const targets: Array<{
    oldCls: ClassroomEntity;
    newId: string;
    newDisplayName: string;
    sortOrder: number;
  }> = [];

  for (const oldCls of params.classroomsInGrade) {
    const newDisplayName = `${safeNewGrade}/${oldCls.roomNumber}`;
    if (newDisplayName.length < 2 || newDisplayName.length > BLUEPRINT_LIMITS.MAX_ROOM) {
      throw new Error(`ชื่อห้องเรียน "${newDisplayName}" ยาวเกิน ${BLUEPRINT_LIMITS.MAX_ROOM} ตัวอักษร`);
    }
    const newId = makeClassroomDocId(safeNewGrade, oldCls.roomNumber);
    targets.push({
      oldCls,
      newId,
      newDisplayName,
      sortOrder: computeClassroomSortOrder(safeNewGrade, oldCls.roomNumber),
    });
  }

  try {
    // Verify no collision with existing classrooms in target grade
    for (const t of targets) {
      const targetSnap = await getDoc(doc(db, 'classrooms', t.newId));
      if (targetSnap.exists()) {
        throw new Error(
          `ไม่สามารถเปลี่ยนชื่อเป็นระดับชั้น "${safeNewGrade}" ได้ เนื่องจากมีห้อง "${t.newDisplayName}" อยู่ในระบบแล้ว`
        );
      }
    }

    // Create new classroom docs
    const createOps = targets.map(
      (t) => (batch: ReturnType<typeof writeBatch>) =>
        batch.set(doc(db, 'classrooms', t.newId), {
          schoolId: SCHOOL_ID,
          gradeLevel: safeNewGrade,
          roomNumber: t.oldCls.roomNumber,
          displayName: t.newDisplayName,
          sortOrder: t.sortOrder,
          active: t.oldCls.active,
          ownerId: params.user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
    );
    await commitBatchOps(createOps);

    // Cascade all classroom names
    const renameMap = new Map<string, string>();
    for (const t of targets) {
      renameMap.set(t.oldCls.displayName, t.newDisplayName);
    }
    const { updatedStudents, updatedRecords } = await cascadeClassroomChangesInFirestore({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      renameMap,
    });

    // Delete old classroom docs
    const deleteOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const t of targets) {
      const oldSnap = await getDoc(doc(db, 'classrooms', t.oldCls.id));
      if (oldSnap.exists()) {
        deleteOps.push((b) => b.delete(doc(db, 'classrooms', t.oldCls.id)));
      }
    }
    await commitBatchOps(deleteOps);

    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'classroom_manage',
      summary: `เปลี่ยนชื่อระดับชั้น "${oldGrade}" เป็น "${safeNewGrade}" (${targets.length} ห้อง, นักเรียน ${updatedStudents} คน, ข้อมูลเชื่อมโยง ${updatedRecords} รายการ)`,
      targetLabel: `${oldGrade} → ${safeNewGrade}`,
    });

    return {
      renamedRoomsCount: targets.length,
      updatedStudents,
      updatedRecords,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('ไม่สามารถเปลี่ยนชื่อ')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'classrooms');
  }
}

export async function deleteGradeLevelAndClassrooms(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  gradeLevel: string;
  classroomsInGrade: ClassroomEntity[];
  reassignToClassroom?: string | null;
}): Promise<{ deletedRoomsCount: number; movedStudents: number }> {
  const { user, actorName, actorRole, gradeLevel, classroomsInGrade, reassignToClassroom } = params;
  const targetRoom = reassignToClassroom?.trim() || '';
  const roomNamesSet = new Set(classroomsInGrade.map((c) => c.displayName));

  try {
    const studentsSnap = await getDocs(
      query(collection(db, 'students'), where('schoolId', '==', SCHOOL_ID))
    );
    const affectedStudents = studentsSnap.docs.filter((d) =>
      roomNamesSet.has(String(d.data().classroom || ''))
    );

    if (affectedStudents.length > 0 && (!targetRoom || roomNamesSet.has(targetRoom))) {
      throw new Error(
        `ระดับชั้น ${gradeLevel} มีนักเรียนอยู่ ${affectedStudents.length} คน กรุณาเลือกห้องปลายทางนอกระดับชั้นนี้สำหรับย้ายนักเรียนก่อนลบ`
      );
    }

    const renameMap = new Map<string, string>();
    if (affectedStudents.length > 0 && targetRoom) {
      const parsedTarget = parseClassroomName(targetRoom);
      await upsertClassroom({
        user,
        gradeLevel: parsedTarget.gradeLevel,
        roomNumber: parsedTarget.roomNumber,
        active: true,
      });
      for (const rm of roomNamesSet) {
        renameMap.set(rm, targetRoom);
      }
    }

    const res = await cascadeClassroomChangesInFirestore({
      actorUser: user,
      actorName,
      actorRole,
      renameMap,
      removeRooms: roomNamesSet,
      rosterOnlyTransfer: true,
    });

    const deleteOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const cls of classroomsInGrade) {
      const oldSnap = await getDoc(doc(db, 'classrooms', cls.id));
      if (oldSnap.exists()) {
        deleteOps.push((b) => b.delete(doc(db, 'classrooms', cls.id)));
      }
    }
    await commitBatchOps(deleteOps);

    await logAuditEvent({
      actorUser: user,
      actorName,
      actorRole,
      actionType: 'classroom_manage',
      summary:
        res.updatedStudents > 0
          ? `ลบระดับชั้น ${gradeLevel} (${classroomsInGrade.length} ห้อง) และย้ายนักเรียน ${res.updatedStudents} คนไปห้อง ${targetRoom}`
          : `ลบระดับชั้น ${gradeLevel} (${classroomsInGrade.length} ห้อง)`,
      targetLabel: gradeLevel,
    });

    return {
      deletedRoomsCount: classroomsInGrade.length,
      movedStudents: res.updatedStudents,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('กรุณาเลือกห้องปลายทาง')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, 'classrooms');
  }
}

export async function createStudentWithContact(params: {
  user: User;
  actorName?: string;
  actorRole?: UserRole;
  studentCode: string;
  fullName: string;
  classroom: string;
  numberInRoom: number;
  parentName: string;
  parentPhone: string;
  parentLineId: string;
}): Promise<void> {
  const safeCode = clampStr(params.studentCode, BLUEPRINT_LIMITS.MAX_CODE);
  if (!BLUEPRINT_LIMITS.ID_PATTERN.test(safeCode) || safeCode.length < 2) {
    throw new Error('รหัสนักเรียนต้องมี 2–20 ตัวอักษร และเป็นตัวอักษรภาษาอังกฤษ ตัวเลข ขีดกลาง หรือขีดล่างเท่านั้น');
  }
  const safeFullName = clampStr(params.fullName, BLUEPRINT_LIMITS.MAX_NAME);
  if (safeFullName.length < 2) {
    throw new Error('กรุณาระบุชื่อ-นามสกุลนักเรียนอย่างน้อย 2 ตัวอักษร');
  }
  const safeParentName = clampStr(params.parentName, BLUEPRINT_LIMITS.MAX_NAME);
  if (safeParentName.length < 2) {
    throw new Error('กรุณาระบุชื่อผู้ปกครองอย่างน้อย 2 ตัวอักษร');
  }

  const parsedRoom = parseClassroomName(params.classroom);
  const safeClassroom = clampStr(parsedRoom.displayName, BLUEPRINT_LIMITS.MAX_ROOM);

  const studentId = `stu_${safeCode}`;
  const stuRef = doc(db, 'students', studentId);
  const contactRef = doc(db, 'students', studentId, 'private', 'contact');

  try {
    const existing = await getDoc(stuRef);
    if (existing.exists()) {
      throw new Error(`รหัสนักเรียน ${safeCode} มีอยู่ในระบบแล้ว`);
    }

    // Also verify no other student document uses the same studentCode
    const codeDupSnap = await getDocs(
      query(
        collection(db, 'students'),
        where('schoolId', '==', SCHOOL_ID),
        where('studentCode', '==', safeCode)
      )
    );
    if (!codeDupSnap.empty) {
      throw new Error(`รหัสนักเรียน ${safeCode} มีอยู่ในระบบแล้ว`);
    }

    // Ensure classroom exists in classrooms collection (skip if already exists)
    const clsId = makeClassroomDocId(parsedRoom.gradeLevel, parsedRoom.roomNumber);
    const clsSnap = await getDoc(doc(db, 'classrooms', clsId));
    if (!clsSnap.exists()) {
      await upsertClassroom({
        user: params.user,
        gradeLevel: parsedRoom.gradeLevel,
        roomNumber: parsedRoom.roomNumber,
        active: true,
      });
    }

    const batch = writeBatch(db);
    batch.set(stuRef, {
      schoolId: SCHOOL_ID,
      studentCode: safeCode,
      fullName: safeFullName,
      classroom: safeClassroom,
      numberInRoom: Math.max(1, Math.min(200, Math.floor(params.numberInRoom || 1))),
      parentName: safeParentName,
      semesterCode: CURRENT_SEMESTER_CODE,
      active: true,
      ownerId: params.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(contactRef, {
      schoolId: SCHOOL_ID,
      parentPhone: clampStr(params.parentPhone, BLUEPRINT_LIMITS.MAX_PHONE),
      parentLineId: clampStr(params.parentLineId, BLUEPRINT_LIMITS.MAX_LINE_ID),
      ownerId: params.user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    if (params.actorRole) {
      await logAuditEvent({
        actorUser: params.user,
        actorName: params.actorName || params.user.displayName || 'เจ้าหน้าที่',
        actorRole: params.actorRole,
        actionType: 'student_manage',
        summary: `เพิ่มนักเรียนใหม่ ${safeFullName} (รหัส ${safeCode}) เข้าห้อง ${safeClassroom}`,
        targetLabel: `${safeCode} · ${safeClassroom}`,
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('มีอยู่ในระบบแล้ว')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `students/${studentId}`);
  }
}

export async function updateStudentInfo(
  studentId: string,
  updates: {
    studentCode?: string;
    fullName: string;
    classroom: string;
    numberInRoom: number;
    parentName: string;
    active: boolean;
    parentPhone?: string;
    parentLineId?: string;
  },
  user?: User,
  actorMeta?: { actorName?: string; actorRole?: UserRole; previousCode?: string; previousName?: string }
): Promise<void> {
  const safeFullName = clampStr(updates.fullName, BLUEPRINT_LIMITS.MAX_NAME);
  const safeParentName = clampStr(updates.parentName, BLUEPRINT_LIMITS.MAX_NAME);
  if (safeFullName.length < 2 || safeParentName.length < 2) {
    throw new Error('ชื่อนักเรียนและชื่อผู้ปกครองต้องมีอย่างน้อย 2 ตัวอักษร');
  }

  const parsedRoom = parseClassroomName(updates.classroom);
  const safeClassroom = clampStr(parsedRoom.displayName, BLUEPRINT_LIMITS.MAX_ROOM);

  const canChangeCode =
    actorMeta?.actorRole === 'admin' &&
    updates.studentCode !== undefined &&
    updates.studentCode.trim().length > 0 &&
    updates.studentCode.trim() !== (actorMeta.previousCode || '').trim();

  let safeNextCode: string | undefined;
  if (canChangeCode) {
    safeNextCode = clampStr(updates.studentCode!, BLUEPRINT_LIMITS.MAX_CODE);
    if (!BLUEPRINT_LIMITS.ID_PATTERN.test(safeNextCode) || safeNextCode.length < 2) {
      throw new Error('รหัสนักเรียนต้องมี 2–20 ตัวอักษร และเป็นตัวอักษรภาษาอังกฤษ ตัวเลข ขีดกลาง หรือขีดล่างเท่านั้น');
    }
  }

  const stuRef = doc(db, 'students', studentId);
  try {
    if (safeNextCode) {
      const dupSnap = await getDocs(
        query(
          collection(db, 'students'),
          where('schoolId', '==', SCHOOL_ID),
          where('studentCode', '==', safeNextCode)
        )
      );
      const conflict = dupSnap.docs.some((d) => d.id !== studentId);
      if (conflict) {
        throw new Error(`รหัสนักเรียน ${safeNextCode} ซ้ำกับนักเรียนคนอื่นในระบบ`);
      }
    }

    if (user) {
      const clsId = makeClassroomDocId(parsedRoom.gradeLevel, parsedRoom.roomNumber);
      const clsSnap = await getDoc(doc(db, 'classrooms', clsId));
      if (!clsSnap.exists()) {
        await upsertClassroom({
          user,
          gradeLevel: parsedRoom.gradeLevel,
          roomNumber: parsedRoom.roomNumber,
          active: true,
        });
      }
    }

    const stuPayload: Record<string, unknown> = {
      fullName: safeFullName,
      classroom: safeClassroom,
      numberInRoom: Math.max(1, Math.min(200, Math.floor(updates.numberInRoom || 1))),
      parentName: safeParentName,
      active: updates.active,
      updatedAt: serverTimestamp(),
    };
    if (safeNextCode) {
      stuPayload.studentCode = safeNextCode;
    }

    await updateDoc(stuRef, stuPayload);

    if (updates.parentPhone !== undefined || updates.parentLineId !== undefined) {
      const contactRef = doc(db, 'students', studentId, 'private', 'contact');
      const contactSnap = await getDoc(contactRef);
      if (contactSnap.exists()) {
        await updateDoc(contactRef, {
          parentPhone: clampStr(updates.parentPhone || '', BLUEPRINT_LIMITS.MAX_PHONE),
          parentLineId: clampStr(updates.parentLineId || '', BLUEPRINT_LIMITS.MAX_LINE_ID),
          updatedAt: serverTimestamp(),
        });
      } else if (user) {
        await setDoc(contactRef, {
          schoolId: SCHOOL_ID,
          parentPhone: clampStr(updates.parentPhone || '', BLUEPRINT_LIMITS.MAX_PHONE),
          parentLineId: clampStr(updates.parentLineId || '', BLUEPRINT_LIMITS.MAX_LINE_ID),
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (user && actorMeta?.actorRole) {
      const codeNote = safeNextCode ? ` (เปลี่ยนรหัส ${actorMeta.previousCode || '-'} → ${safeNextCode})` : '';
      const statusNote = updates.active ? 'กำลังศึกษา' : 'พักสถานะ';
      await logAuditEvent({
        actorUser: user,
        actorName: actorMeta.actorName || user.displayName || 'เจ้าหน้าที่',
        actorRole: actorMeta.actorRole,
        actionType: 'student_manage',
        summary: `แก้ไขข้อมูลนักเรียน ${safeFullName}${codeNote} · ห้อง ${safeClassroom} เลขที่ ${Math.max(1, Math.min(200, Math.floor(updates.numberInRoom || 1)))} · สถานะ ${statusNote}`,
        targetLabel: `${safeNextCode || actorMeta.previousCode || studentId} · ${safeClassroom}`,
      });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('ซ้ำกับนักเรียนคนอื่น') || error.message.includes('รหัสนักเรียนต้องมี'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `students/${studentId}`);
  }
}

export async function bulkDeleteStudentsAndRelatedData(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  students: Student[];
  deleteHistory?: boolean;
}): Promise<{
  deletedStudentsCount: number;
  deletedHistoryCount: number;
  updatedSlotsCount: number;
}> {
  const { user, actorName, actorRole, students: targetStudents, deleteHistory = false } = params;
  if (targetStudents.length === 0) {
    return { deletedStudentsCount: 0, deletedHistoryCount: 0, updatedSlotsCount: 0 };
  }

  const targetIds = new Set(targetStudents.map((s) => s.id));
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  let deletedHistoryCount = 0;
  let updatedSlotsCount = 0;

  try {
    // Remove deleted student IDs from any elective timetable slots
    const slotsSnap = await getDocs(
      query(collection(db, 'timetableSlots'), where('schoolId', '==', SCHOOL_ID))
    );
    for (const slotDoc of slotsSnap.docs) {
      const data = slotDoc.data();
      const studentIds: string[] = Array.isArray(data.studentIds) ? data.studentIds : [];
      const filteredIds = studentIds.filter((id) => !targetIds.has(id));
      if (filteredIds.length !== studentIds.length) {
        updatedSlotsCount += 1;
        ops.push((batch) =>
          batch.update(slotDoc.ref, {
            studentIds: filteredIds,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    if (deleteHistory) {
      // Both Admin & Student Affairs can delete behaviorRecords per firestore.rules
      const behSnap = await getDocs(
        query(collection(db, 'behaviorRecords'), where('schoolId', '==', SCHOOL_ID))
      );
      for (const docSnap of behSnap.docs) {
        if (targetIds.has(String(docSnap.data().studentId || ''))) {
          deletedHistoryCount += 1;
          ops.push((batch) => batch.delete(docSnap.ref));
        }
      }

      // Only Admin can delete attendanceRecords, classAttendanceRecords, and parentNotifications
      if (actorRole === 'admin') {
        const [attSnap, classAttSnap, notifSnap] = await Promise.all([
          getDocs(query(collection(db, 'attendanceRecords'), where('schoolId', '==', SCHOOL_ID))),
          getDocs(
            query(collection(db, 'classAttendanceRecords'), where('schoolId', '==', SCHOOL_ID))
          ),
          getDocs(
            query(collection(db, 'parentNotifications'), where('schoolId', '==', SCHOOL_ID))
          ),
        ]);

        for (const docSnap of attSnap.docs) {
          if (targetIds.has(String(docSnap.data().studentId || ''))) {
            deletedHistoryCount += 1;
            ops.push((batch) => batch.delete(docSnap.ref));
          }
        }
        for (const docSnap of classAttSnap.docs) {
          if (targetIds.has(String(docSnap.data().studentId || ''))) {
            deletedHistoryCount += 1;
            ops.push((batch) => batch.delete(docSnap.ref));
          }
        }
        for (const docSnap of notifSnap.docs) {
          if (targetIds.has(String(docSnap.data().studentId || ''))) {
            deletedHistoryCount += 1;
            ops.push((batch) => batch.delete(docSnap.ref));
          }
        }
      }
    }

    // Delete private contact, PDPA consent, and main student document
    for (const stu of targetStudents) {
      const contactRef = doc(db, 'students', stu.id, 'private', 'contact');
      const pdpaRef = doc(db, 'pdpaConsents', stu.id);
      const stuRef = doc(db, 'students', stu.id);
      ops.push((batch) => batch.delete(contactRef));
      ops.push((batch) => batch.delete(pdpaRef));
      ops.push((batch) => batch.delete(stuRef));
    }

    await commitBatchOps(ops);

    const summary =
      targetStudents.length === 1
        ? `ลบนักเรียน ${targetStudents[0].fullName} (รหัส ${targetStudents[0].studentCode}) ห้อง ${targetStudents[0].classroom}${
            deleteHistory ? ` พร้อมลบประวัติที่เกี่ยวข้อง ${deletedHistoryCount} รายการ` : ''
          }`
        : `ลบนักเรียนแบบกลุ่มจำนวน ${targetStudents.length} คน${
            deleteHistory ? ` พร้อมลบประวัติที่เกี่ยวข้อง ${deletedHistoryCount} รายการ` : ''
          }`;

    const targetLabel =
      targetStudents.length === 1
        ? `${targetStudents[0].studentCode} · ${targetStudents[0].classroom}`
        : `ลบกลุ่ม ${targetStudents.length} คน`;

    await logAuditEvent({
      actorUser: user,
      actorName: actorName || user.displayName || 'เจ้าหน้าที่',
      actorRole,
      actionType: 'student_manage',
      summary,
      targetLabel,
    });

    return {
      deletedStudentsCount: targetStudents.length,
      deletedHistoryCount,
      updatedSlotsCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students');
  }
}

export async function deleteStudentAndRelatedData(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  student: Student;
  deleteHistory?: boolean;
}): Promise<{
  deletedStudentsCount: number;
  deletedHistoryCount: number;
  updatedSlotsCount: number;
}> {
  return bulkDeleteStudentsAndRelatedData({
    user: params.user,
    actorName: params.actorName,
    actorRole: params.actorRole,
    students: [params.student],
    deleteHistory: params.deleteHistory,
  });
}

export async function importStudentsFromExcel(params: {
  user: User;
  rows: ExcelImportStudentRow[];
  existingStudents: Student[];
  existingClassrooms: ClassroomEntity[];
}): Promise<{
  createdCount: number;
  updatedCount: number;
  classroomsCreatedCount: number;
}> {
  const { user, rows, existingStudents, existingClassrooms } = params;

  const validRows = rows.filter((r) => !r.error);
  if (validRows.length === 0) {
    throw new Error('ไม่มีข้อมูลนักเรียนที่ผ่านการตรวจสอบสำหรับนำเข้า');
  }

  // Deduplicate by studentCode (latest row wins)
  const dedupedMap = new Map<string, ExcelImportStudentRow>();
  for (const row of validRows) {
    dedupedMap.set(row.studentCode, row);
  }
  const uniqueRows = Array.from(dedupedMap.values());

  const existingStudentIds = new Set(existingStudents.map((s) => s.id));
  const existingClassroomIds = new Map(existingClassrooms.map((c) => [c.id, c]));

  // Step 1: Ensure all grade/rooms in the Excel import exist & are active in classrooms collection
  const neededClassrooms = new Map<string, { gradeLevel: string; roomNumber: string; displayName: string }>();
  for (const r of uniqueRows) {
    const clsId = makeClassroomDocId(r.gradeLevel, r.roomNumber);
    if (!neededClassrooms.has(clsId)) {
      neededClassrooms.set(clsId, {
        gradeLevel: clampStr(r.gradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL),
        roomNumber: clampStr(r.roomNumber, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER),
        displayName: clampStr(r.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
      });
    }
  }

  let classroomsCreatedCount = 0;
  const clsEntries = Array.from(neededClassrooms.entries()).filter(([id, val]) => {
    const ex = existingClassroomIds.get(id);
    return !ex || !ex.active || ex.displayName !== val.displayName;
  });

  try {
    for (let i = 0; i < clsEntries.length; i += 200) {
      const clsBatch = writeBatch(db);
      const chunk = clsEntries.slice(i, i + 200);
      for (const [clsId, val] of chunk) {
        const clsRef = doc(db, 'classrooms', clsId);
        const ex = existingClassroomIds.get(clsId);
        const sortOrder = computeClassroomSortOrder(val.gradeLevel, val.roomNumber);
        if (ex) {
          clsBatch.update(clsRef, {
            gradeLevel: val.gradeLevel,
            roomNumber: val.roomNumber,
            displayName: val.displayName,
            sortOrder,
            active: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          classroomsCreatedCount += 1;
          clsBatch.set(clsRef, {
            schoolId: SCHOOL_ID,
            gradeLevel: val.gradeLevel,
            roomNumber: val.roomNumber,
            displayName: val.displayName,
            sortOrder,
            active: true,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await clsBatch.commit();
    }

    // Step 2: Import students in chunks of 80 (max 160 writes per batch)
    let createdCount = 0;
    let updatedCount = 0;

    for (let i = 0; i < uniqueRows.length; i += 80) {
      const chunk = uniqueRows.slice(i, i + 80);

      // Pre-check private/contact existence for existing students in this chunk
      const existingChunk = chunk.filter((r) => existingStudentIds.has(`stu_${r.studentCode}`));
      const contactExistsMap = new Map<string, boolean>();
      await Promise.all(
        existingChunk.map(async (r) => {
          const sid = `stu_${r.studentCode}`;
          const snap = await getDoc(doc(db, 'students', sid, 'private', 'contact'));
          contactExistsMap.set(sid, snap.exists());
        })
      );

      const batch = writeBatch(db);
      for (const r of chunk) {
        const studentId = `stu_${r.studentCode}`;
        const stuRef = doc(db, 'students', studentId);
        const contactRef = doc(db, 'students', studentId, 'private', 'contact');
        const isExisting = existingStudentIds.has(studentId);

        if (isExisting) {
          updatedCount += 1;
          batch.update(stuRef, {
            fullName: clampStr(r.fullName, BLUEPRINT_LIMITS.MAX_NAME),
            classroom: clampStr(r.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
            numberInRoom: Math.max(1, Math.min(200, Math.floor(r.numberInRoom || 1))),
            parentName: clampStr(r.parentName, BLUEPRINT_LIMITS.MAX_NAME),
            active: true,
            updatedAt: serverTimestamp(),
          });

          if (contactExistsMap.get(studentId)) {
            batch.update(contactRef, {
              parentPhone: clampStr(r.parentPhone, BLUEPRINT_LIMITS.MAX_PHONE),
              parentLineId: clampStr(r.parentLineId, BLUEPRINT_LIMITS.MAX_LINE_ID),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(contactRef, {
              schoolId: SCHOOL_ID,
              parentPhone: clampStr(r.parentPhone, BLUEPRINT_LIMITS.MAX_PHONE),
              parentLineId: clampStr(r.parentLineId, BLUEPRINT_LIMITS.MAX_LINE_ID),
              ownerId: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          createdCount += 1;
          batch.set(stuRef, {
            schoolId: SCHOOL_ID,
            studentCode: clampStr(r.studentCode, BLUEPRINT_LIMITS.MAX_CODE),
            fullName: clampStr(r.fullName, BLUEPRINT_LIMITS.MAX_NAME),
            classroom: clampStr(r.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
            numberInRoom: Math.max(1, Math.min(200, Math.floor(r.numberInRoom || 1))),
            parentName: clampStr(r.parentName, BLUEPRINT_LIMITS.MAX_NAME),
            semesterCode: CURRENT_SEMESTER_CODE,
            active: true,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(contactRef, {
            schoolId: SCHOOL_ID,
            parentPhone: clampStr(r.parentPhone, BLUEPRINT_LIMITS.MAX_PHONE),
            parentLineId: clampStr(r.parentLineId, BLUEPRINT_LIMITS.MAX_LINE_ID),
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    }

    return {
      createdCount,
      updatedCount,
      classroomsCreatedCount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students/excelImport');
  }
}

export async function getStudentPrivateContact(studentId: string): Promise<StudentPrivateContact | null> {
  try {
    const contactRef = doc(db, 'students', studentId, 'private', 'contact');
    const snap = await getDoc(contactRef);
    return snap.exists() ? (snap.data() as StudentPrivateContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `students/${studentId}/private/contact`);
  }
}

export async function updateUserRoleAssignment(params: {
  adminUser: User;
  targetUser: UserProfile;
  displayName: string;
  role: UserRole;
  assignedRooms: string[];
  assignedSubjects?: string[];
  active: boolean;
}): Promise<void> {
  const { adminUser, targetUser, role, active } = params;
  const safeName = clampStr(params.displayName || targetUser.displayName, BLUEPRINT_LIMITS.MAX_NAME);
  if (safeName.length < 1) {
    throw new Error('กรุณาระบุชื่อผู้ใช้งาน');
  }
  const isTeacher = role === 'advisor' || role === 'subject_teacher';
  const cleanRooms = isTeacher
    ? Array.from(
        new Set(
          params.assignedRooms
            .map((r) => clampStr(r, BLUEPRINT_LIMITS.MAX_ROOM))
            .filter((r) => r.length >= 2)
        )
      ).slice(0, 10)
    : [];
  const cleanSubjects = isTeacher
    ? Array.from(
        new Set(
          (params.assignedSubjects || [])
            .map((s) => s.trim())
            .filter((s) => s.length >= 1 && s.length <= 128 && BLUEPRINT_LIMITS.ID_PATTERN.test(s))
        )
      ).slice(0, BLUEPRINT_LIMITS.MAX_ASSIGNED_SUBJECTS)
    : [];
  const assignedRoom = formatAssignedRoomsSummary(role, cleanRooms, cleanSubjects);

  const userRef = doc(db, 'users', targetUser.uid);
  const adminRef = doc(db, 'admins', targetUser.uid);

  try {
    await updateDoc(userRef, {
      displayName: safeName,
      role,
      assignedRoom,
      assignedRooms: cleanRooms,
      assignedSubjects: cleanSubjects,
      active,
      updatedAt: serverTimestamp(),
    });

    // Sync admins/{uid} registry when granting/revoking admin role (never delete self)
    if (role === 'admin' && active) {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          username: targetUser.username,
          email: clampStr(targetUser.email, 160),
          createdBy: adminUser.uid,
          createdAt: serverTimestamp(),
        });
      }
    } else if (targetUser.uid !== adminUser.uid) {
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        await deleteDoc(adminRef);
      }
    }

    const scopeParts: string[] = [];
    if (cleanRooms.length > 0) scopeParts.push(`ห้อง ${cleanRooms.join(', ')}`);
    if (cleanSubjects.length > 0) scopeParts.push(`สอน ${cleanSubjects.length} รายวิชา`);
    const scopeNote = scopeParts.length > 0 ? ` (${scopeParts.join(' · ')})` : '';

    await logAuditEvent({
      actorUser: adminUser,
      actorName: adminUser.displayName || 'ผู้ดูแลระบบ',
      actorRole: 'admin',
      actionType: 'role_change',
      summary: clampStr(
        `ปรับปรุงสิทธิ์ของ ${safeName} (@${targetUser.username}) เป็น "${role}"${scopeNote}${active ? '' : ' [ปิดใช้งาน]'}`,
        290
      ),
      targetLabel: `@${targetUser.username}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function createUsernamePasswordUser(params: {
  adminUser: User;
  adminName?: string;
  username: string;
  password: string;
  displayName: string;
  role: UserRole;
  assignedRooms: string[];
  assignedSubjects?: string[];
}): Promise<UserProfile> {
  const cleanUsername = normalizeUsername(params.username);
  if (
    !USERNAME_PATTERN.test(cleanUsername) ||
    cleanUsername.startsWith('.') ||
    cleanUsername.endsWith('.') ||
    cleanUsername.includes('..')
  ) {
    throw new Error(
      'Username ต้องใช้ตัวอักษรภาษาอังกฤษพิมพ์เล็ก (a-z), ตัวเลข หรือ . _ - ความยาว 3–32 ตัวอักษร'
    );
  }
  if (params.password.length < 6 || params.password.length > 128) {
    throw new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  if (/[ก-๙]/.test(params.password)) {
    throw new Error('รหัสผ่านมีตัวอักษรภาษาไทยอยู่ (อาจลืมสลับแป้นพิมพ์เป็นภาษาอังกฤษ) กรุณาตั้งรหัสผ่านเป็นตัวอักษรภาษาอังกฤษหรือตัวเลข');
  }
  if (params.password !== params.password.trim()) {
    throw new Error('รหัสผ่านต้องไม่มีช่องว่างนำหน้าหรือต่อท้าย');
  }
  const safeDisplayName = clampStr(params.displayName, BLUEPRINT_LIMITS.MAX_NAME);
  if (safeDisplayName.length < 1) {
    throw new Error('กรุณาระบุชื่อ-นามสกุล หรือตำแหน่งของผู้ใช้งาน');
  }

  const isTeacher = params.role === 'advisor' || params.role === 'subject_teacher';
  const cleanRooms = isTeacher
    ? Array.from(
        new Set(
          params.assignedRooms
            .map((r) => clampStr(r, BLUEPRINT_LIMITS.MAX_ROOM))
            .filter((r) => r.length >= 2)
        )
      ).slice(0, 10)
    : [];

  const cleanSubjects = isTeacher
    ? Array.from(
        new Set(
          (params.assignedSubjects || [])
            .map((s) => s.trim())
            .filter((s) => s.length >= 1 && s.length <= 128 && BLUEPRINT_LIMITS.ID_PATTERN.test(s))
        )
      ).slice(0, BLUEPRINT_LIMITS.MAX_ASSIGNED_SUBJECTS)
    : [];

  const assignedRoom = formatAssignedRoomsSummary(params.role, cleanRooms, cleanSubjects);
  const authEmail = `${cleanUsername}@${USERNAME_AUTH_DOMAIN}`;
  const secondaryAuth = getSecondaryAuth();
  await signOut(secondaryAuth).catch(() => {});

  let createdAuthUser: User | null = null;
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, params.password);
    createdAuthUser = cred.user;
    await updateProfile(cred.user, { displayName: safeDisplayName }).catch(() => {});
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      throw new Error(`Username "${cleanUsername}" ถูกสร้างไว้แล้วในระบบ กรุณาใช้ชื่ออื่น`);
    }
    if (code === 'auth/weak-password') {
      throw new Error('รหัสผ่านไม่ปลอดภัยเพียงพอ กรุณากำหนดอย่างน้อย 6 ตัวอักษร');
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'ยังไม่ได้เปิดใช้งานระบบยืนยันตัวตน Email/Password ใน Firebase Console (Authentication → Sign-in method → Email/Password)'
      );
    }
    throw err instanceof Error ? err : new Error('ไม่สามารถสร้างบัญชีผู้ใช้งานได้');
  }

  const uid = createdAuthUser.uid;
  const profilePayload = {
    uid,
    schoolId: SCHOOL_ID,
    username: cleanUsername,
    displayName: safeDisplayName,
    email: authEmail,
    authProvider: 'password' as const,
    role: params.role,
    assignedRoom,
    assignedRooms: cleanRooms,
    assignedSubjects: cleanSubjects,
    active: true,
    sessionEpoch: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid), profilePayload);
    if (params.role === 'admin') {
      await setDoc(doc(db, 'admins', uid), {
        username: cleanUsername,
        email: authEmail,
        createdBy: params.adminUser.uid,
        createdAt: serverTimestamp(),
      });
    }

    const scopeParts: string[] = [];
    if (cleanRooms.length > 0) scopeParts.push(`ห้อง ${cleanRooms.join(', ')}`);
    if (cleanSubjects.length > 0) scopeParts.push(`สอน ${cleanSubjects.length} รายวิชา`);
    const scopeNote = scopeParts.length > 0 ? ` (${scopeParts.join(' · ')})` : '';

    await logAuditEvent({
      actorUser: params.adminUser,
      actorName: params.adminName || params.adminUser.displayName || 'ผู้ดูแลระบบ',
      actorRole: 'admin',
      actionType: 'role_change',
      summary: clampStr(
        `สร้างบัญชี Username "@${cleanUsername}" (${safeDisplayName}) บทบาท "${params.role}"${scopeNote}`,
        290
      ),
      targetLabel: `@${cleanUsername}`,
    });

    return normalizeUserProfile(profilePayload);
  } catch (err) {
    // Clean up newly created Firebase Auth user if Firestore profile write failed
    if (createdAuthUser) {
      await deleteUser(createdAuthUser).catch(() => {});
    }
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

export async function verifyStaffCredentials(
  usernameInput: string,
  password: string
): Promise<{
  ok: boolean;
  uid?: string;
  profileExists?: boolean;
  active?: boolean;
  role?: UserRole;
  assignedRooms?: string[];
  assignedSubjects?: string[];
  message: string;
}> {
  const loginEmail = usernameToAuthEmail(usernameInput);
  const secondaryAuth = getSecondaryAuth();
  try {
    await signOut(secondaryAuth).catch(() => {});
    const cred = await signInWithEmailAndPassword(secondaryAuth, loginEmail, password);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    if (!snap.exists()) {
      return {
        ok: false,
        uid: cred.user.uid,
        profileExists: false,
        message:
          'รหัสผ่านใน Firebase Authentication ถูกต้อง แต่ไม่พบข้อมูลสิทธิ์ในฐานข้อมูล Firestore (users) ทำให้ระบบปฏิเสธการเข้าใช้งาน',
      };
    }
    const profile = normalizeUserProfile(snap.data() as Record<string, unknown>);
    if (!profile.active) {
      return {
        ok: false,
        uid: cred.user.uid,
        profileExists: true,
        active: false,
        role: profile.role,
        assignedRooms: profile.assignedRooms,
        assignedSubjects: profile.assignedSubjects,
        message: 'รหัสผ่านถูกต้อง แต่บัญชีนี้ถูกปิดการใช้งาน (active = false) กรุณาเปิดใช้งานในหน้าแก้ไขสิทธิ์',
      };
    }
    const isTeacher = profile.role === 'advisor' || profile.role === 'subject_teacher';
    if (isTeacher && profile.assignedRooms.length === 0 && profile.assignedSubjects.length === 0) {
      return {
        ok: true,
        uid: cred.user.uid,
        profileExists: true,
        active: true,
        role: profile.role,
        assignedRooms: [],
        assignedSubjects: [],
        message:
          'รหัสผ่านและสิทธิ์ถูกต้อง (เข้าสู่ระบบได้) แต่ยังไม่ได้กำหนดห้องประจำชั้นหรือรายวิชาที่สอนให้ครูท่านนี้',
      };
    }
    const teacherScopes: string[] = [];
    if (profile.assignedRooms.length > 0) {
      teacherScopes.push(`ประจำชั้น ${profile.assignedRooms.join(', ')}`);
    }
    if (profile.assignedSubjects.length > 0) {
      teacherScopes.push(`สอน ${profile.assignedSubjects.length} รายวิชา`);
    }
    return {
      ok: true,
      uid: cred.user.uid,
      profileExists: true,
      active: true,
      role: profile.role,
      assignedRooms: profile.assignedRooms,
      assignedSubjects: profile.assignedSubjects,
      message: `ทดสอบเข้าสู่ระบบผ่าน 100% — สิทธิ์ "${profile.role}"${
        isTeacher && teacherScopes.length > 0 ? ` (${teacherScopes.join(' · ')})` : ''
      }`,
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return {
        ok: false,
        message:
          'Username หรือรหัสผ่านไม่ตรงกับที่บันทึกไว้ในระบบยืนยันตัวตน (ตรวจสอบตัวพิมพ์ใหญ่-เล็ก, แป้นพิมพ์ EN/TH หรือช่องว่าง)',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        ok: false,
        message: 'ทดสอบรหัสผ่านผิดหลายครั้งเกินไป ระบบล็อกชั่วคราว กรุณารอสักครู่แล้วลองใหม่',
      };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบบัญชีได้',
    };
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

export async function changeStaffPasswordWithCurrent(params: {
  username: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  if (params.newPassword.length < 6 || params.newPassword.length > 128) {
    throw new Error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  if (/[ก-๙]/.test(params.newPassword)) {
    throw new Error('รหัสผ่านใหม่มีตัวอักษรภาษาไทยอยู่ กรุณาเปลี่ยนแป้นพิมพ์เป็นภาษาอังกฤษ');
  }
  if (params.newPassword !== params.newPassword.trim()) {
    throw new Error('รหัสผ่านใหม่ต้องไม่มีช่องว่างนำหน้าหรือต่อท้าย');
  }

  const loginEmail = usernameToAuthEmail(params.username);
  const secondaryAuth = getSecondaryAuth();
  try {
    await signOut(secondaryAuth).catch(() => {});
    const cred = await signInWithEmailAndPassword(secondaryAuth, loginEmail, params.currentPassword);
    await updatePassword(cred.user, params.newPassword);
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('รหัสผ่านเดิมไม่ถูกต้อง ไม่สามารถเปลี่ยนรหัสผ่านได้');
    }
    if (code === 'auth/weak-password') {
      throw new Error('รหัสผ่านใหม่ไม่ปลอดภัยเพียงพอ กรุณากำหนดอย่างน้อย 6 ตัวอักษร');
    }
    throw err instanceof Error ? err : new Error('ไม่สามารถเปลี่ยนรหัสผ่านของบัญชีนี้ได้');
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

export async function deleteStaffUserAccount(params: {
  adminUser: User;
  adminName?: string;
  targetUser: UserProfile;
}): Promise<void> {
  const { adminUser, adminName, targetUser } = params;
  if (targetUser.uid === adminUser.uid) {
    throw new Error('ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ของตนเองได้');
  }
  if (
    targetUser.username === INITIAL_ADMIN_USERNAME ||
    targetUser.email.trim().toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()
  ) {
    throw new Error('ไม่สามารถลบบัญชีผู้ดูแลระบบหลัก (admin) ของโรงเรียนได้');
  }

  try {
    const adminRef = doc(db, 'admins', targetUser.uid);
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      await deleteDoc(adminRef);
    }
    await deleteDoc(doc(db, 'users', targetUser.uid));

    await logAuditEvent({
      actorUser: adminUser,
      actorName: adminName || adminUser.displayName || 'ผู้ดูแลระบบ',
      actorRole: 'admin',
      actionType: 'role_change',
      summary: `ลบบัญชีผู้ใช้งาน "@${targetUser.username}" (${targetUser.displayName}) ออกจากระบบโรงเรียน`,
      targetLabel: `@${targetUser.username}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${targetUser.uid}`);
  }
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('ไม่พบข้อมูลผู้ใช้งานที่กำลังเข้าสู่ระบบ');
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    throw new Error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  try {
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    }
    if (code === 'auth/weak-password') {
      throw new Error('รหัสผ่านใหม่ไม่ปลอดภัยเพียงพอ กรุณากำหนดอย่างน้อย 6 ตัวอักษร');
    }
    throw err instanceof Error ? err : new Error('ไม่สามารถเปลี่ยนรหัสผ่านได้');
  }
}

export async function toggleSchoolHoliday(params: {
  user: User;
  teacherName: string;
  actorRole?: UserRole;
  dateKey: string;
  isHoliday: boolean;
  holidayReason: string;
  allActiveStudents: Student[];
  existingDay?: AttendanceDay;
}): Promise<void> {
  const { user, teacherName, actorRole = 'admin', dateKey, isHoliday, holidayReason, allActiveStudents, existingDay } = params;
  const safeTeacherName = clampStr(teacherName || 'เจ้าหน้าที่', BLUEPRINT_LIMITS.MAX_NAME);
  const safeReason = clampStr(holidayReason, 160);
  const monthKey = dateKey.slice(0, 7);
  const semesterDates = buildSemesterSchoolDates(getTodayDateKey(), 20);
  const weekNumber = getWeekNumberForDate(dateKey, semesterDates);
  const matchedDateMeta = semesterDates.find((d) => d.dateKey === dateKey);
  const weekLabel = matchedDateMeta?.weekLabel || `สัปดาห์ที่ ${weekNumber}`;
  const dayLabel = matchedDateMeta?.dayLabel || formatThaiShortDate(dateKey);

  const dayRef = doc(db, 'attendanceDays', dateKey);
  try {
    if (existingDay) {
      await updateDoc(dayRef, {
        isHoliday,
        holidayReason: isHoliday ? safeReason || 'วันหยุดราชการ / งดกิจกรรมหน้าเสาธง' : '',
        updatedByUid: user.uid,
        updatedByName: safeTeacherName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(dayRef, {
        schoolId: SCHOOL_ID,
        dateKey,
        monthKey,
        semesterCode: CURRENT_SEMESTER_CODE,
        weekNumber,
        weekLabel,
        dayLabel,
        totalStudents: allActiveStudents.length,
        presentCount: allActiveStudents.length,
        lateCount: 0,
        leaveCount: 0,
        absentCount: 0,
        submittedRooms: [],
        isHoliday,
        holidayReason: isHoliday ? safeReason || 'วันหยุดราชการ / งดกิจกรรมหน้าเสาธง' : '',
        updatedByUid: user.uid,
        updatedByName: safeTeacherName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: user,
      actorName: safeTeacherName,
      actorRole,
      actionType: 'holiday_toggle',
      summary: isHoliday
        ? `กำหนดวันหยุดราชการ/งดเข้าแถว วันที่ ${formatThaiShortDate(dateKey)}${safeReason ? `: ${safeReason}` : ''}`
        : `ยกเลิกวันหยุดราชการ วันที่ ${formatThaiShortDate(dateKey)}`,
      targetLabel: dateKey,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendanceDays/${dateKey}`);
  }
}

export function getSeedRosterIds(): Set<string> {
  return new Set(SEED_ROSTER.map((s) => s.id));
}

export async function clearSeedSampleData(params: {
  students: Student[];
  records: AttendanceRecord[];
  notifications?: ParentNotification[];
  adminUser?: User;
  adminName?: string;
}): Promise<{ removedStudents: number; removedRecords: number; removedNotifications: number }> {
  const seedIds = getSeedRosterIds();
  const sampleStudents = params.students.filter((s) => seedIds.has(s.id));
  const sampleRecords = params.records.filter((r) => seedIds.has(r.studentId));
  const sampleNotifs = (params.notifications || []).filter((n) => seedIds.has(n.studentId));

  try {
    // Delete private contacts and students in batches (max 200 ops per batch)
    const ops: Array<{ type: 'student' | 'contact' | 'record' | 'notif'; id: string }> = [];
    for (const s of sampleStudents) {
      ops.push({ type: 'contact', id: s.id });
      ops.push({ type: 'student', id: s.id });
    }
    for (const r of sampleRecords) {
      ops.push({ type: 'record', id: r.id });
    }
    for (const n of sampleNotifs) {
      ops.push({ type: 'notif', id: n.id });
    }

    for (let i = 0; i < ops.length; i += 180) {
      const batch = writeBatch(db);
      const chunk = ops.slice(i, i + 180);
      for (const op of chunk) {
        if (op.type === 'contact') {
          batch.delete(doc(db, 'students', op.id, 'private', 'contact'));
        } else if (op.type === 'student') {
          batch.delete(doc(db, 'students', op.id));
        } else if (op.type === 'record') {
          batch.delete(doc(db, 'attendanceRecords', op.id));
        } else {
          batch.delete(doc(db, 'parentNotifications', op.id));
        }
      }
      await batch.commit();
    }

    if (params.adminUser) {
      await logAuditEvent({
        actorUser: params.adminUser,
        actorName: params.adminName || params.adminUser.displayName || 'ผู้ดูแลระบบ',
        actorRole: 'admin',
        actionType: 'seed_cleanup',
        summary: `ล้างข้อมูลตัวอย่างเริ่มต้น: ลบนักเรียน ${sampleStudents.length} คน, ประวัติ ${sampleRecords.length} รายการ, แจ้งเตือน ${sampleNotifs.length} รายการ`,
        targetLabel: 'Seed Data',
      });
    }

    return {
      removedStudents: sampleStudents.length,
      removedRecords: sampleRecords.length,
      removedNotifications: sampleNotifs.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students/seedCleanup');
  }
}

export async function inspectLegacyDatabaseState(): Promise<{
  legacyRoleInvitesCount: number;
}> {
  try {
    const invitesSnap = await getDocs(collection(db, 'roleInvites'));
    return {
      legacyRoleInvitesCount: invitesSnap.size,
    };
  } catch {
    return {
      legacyRoleInvitesCount: 0,
    };
  }
}

export async function cleanupAndAlignDatabase(params: {
  adminUser: User;
  adminName?: string;
}): Promise<{
  deletedRoleInvites: number;
  alignedUsers: number;
  syncedAdmins: number;
}> {
  const { adminUser, adminName } = params;
  let deletedRoleInvites = 0;
  let alignedUsers = 0;
  let syncedAdmins = 0;

  try {
    // 1. Purge obsolete roleInvites collection documents from the old email-invite flow
    try {
      const invitesSnap = await getDocs(collection(db, 'roleInvites'));
      if (!invitesSnap.empty) {
        for (let i = 0; i < invitesSnap.docs.length; i += 180) {
          const batch = writeBatch(db);
          const chunk = invitesSnap.docs.slice(i, i + 180);
          for (const d of chunk) {
            batch.delete(d.ref);
            deletedRoleInvites += 1;
          }
          await batch.commit();
        }
      }
    } catch {
      // Ignore if collection is already inaccessible/empty
    }

    // 2. Align all user profiles to the Username & Password schema and sync admins/{uid}
    const usersSnap = await getDocs(query(collection(db, 'users'), where('schoolId', '==', SCHOOL_ID)));
    for (const userDocSnap of usersSnap.docs) {
      const raw = userDocSnap.data() as Record<string, unknown>;
      const normalized = normalizeUserProfile(raw);

      if (normalized.needsSchemaAlignment) {
        const isLegacyRole = raw.role === 'teacher' || raw.role === 'parent';
        const nextRole = isLegacyRole ? ('advisor' as const) : normalized.role;
        const nextRooms = isLegacyRole ? ([] as string[]) : normalized.assignedRooms;
        const nextAssignedRoom = isLegacyRole
          ? 'ยังไม่ได้กำหนดห้อง'
          : formatAssignedRoomsSummary(nextRole, nextRooms, normalized.assignedSubjects);

        const alignPayload: Record<string, unknown> = {
          username: normalized.username,
          authProvider: 'password',
          role: nextRole,
          assignedRoom: nextAssignedRoom,
          assignedRooms: nextRooms,
          active: normalized.active,
          updatedAt: serverTimestamp(),
        };
        if ('inviteDocId' in raw) {
          alignPayload.inviteDocId = deleteField();
        }
        if ('photoURL' in raw) {
          alignPayload.photoURL = deleteField();
        }
        if (!('createdAt' in raw)) {
          alignPayload.createdAt = serverTimestamp();
        }
        await updateDoc(userDocSnap.ref, alignPayload);
        alignedUsers += 1;
      }

      const adminRef = doc(db, 'admins', userDocSnap.id);
      const adminSnap = await getDoc(adminRef);
      if (normalized.role === 'admin' && normalized.active) {
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            username: normalized.username,
            email: normalized.email,
            createdBy: adminUser.uid,
            createdAt: serverTimestamp(),
          });
          syncedAdmins += 1;
        }
      } else if (adminSnap.exists() && userDocSnap.id !== adminUser.uid) {
        await deleteDoc(adminRef);
        syncedAdmins += 1;
      }
    }

    await logAuditEvent({
      actorUser: adminUser,
      actorName: adminName || adminUser.displayName || 'ผู้ดูแลระบบ',
      actorRole: 'admin',
      actionType: 'db_maintenance',
      summary: `ปรับปรุงและล้างฐานข้อมูลที่ไม่จำเป็น: ลบ roleInvites เก่า ${deletedRoleInvites} รายการ, ปรับโครงสร้างบัญชีผู้ใช้ ${alignedUsers} บัญชี, ซิงค์สิทธิ์ Admin ${syncedAdmins} รายการ`,
      targetLabel: 'Database Alignment',
    });

    return {
      deletedRoleInvites,
      alignedUsers,
      syncedAdmins,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'database/cleanupAndAlign');
  }
}

export async function logAuditEvent(params: {
  actorUser: User;
  actorName: string;
  actorRole: UserRole;
  actionType: AuditActionType;
  summary: string;
  targetLabel?: string;
}): Promise<void> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      schoolId: SCHOOL_ID,
      actionType: params.actionType,
      summary: clampStr(params.summary, 300),
      targetLabel: clampStr(params.targetLabel || '', 120),
      actorUid: params.actorUser.uid,
      actorName: clampStr(params.actorName || params.actorUser.displayName || 'ผู้ใช้งาน', BLUEPRINT_LIMITS.MAX_NAME),
      actorRole: params.actorRole,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit logging so core operations never fail if audit log fails
  }
}

export async function saveSchoolSettings(params: {
  adminUser: User;
  adminName: string;
  currentSemesterCode: string;
  executiveLineGroupTitle: string;
  existing?: SchoolSettings | null;
}): Promise<SchoolSettings> {
  const sem = clampStr(params.currentSemesterCode, 16);
  if (!BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(sem)) {
    throw new Error('รูปแบบภาคเรียนไม่ถูกต้อง (ตัวอย่างที่ถูกต้อง: 2569-1 หรือ 2569-2)');
  }
  const title = clampStr(params.executiveLineGroupTitle || 'กลุ่มผู้บริหาร/กิจการนักเรียน', BLUEPRINT_LIMITS.MAX_NAME);
  const safeName = clampStr(params.adminName || 'ผู้ดูแลระบบ', BLUEPRINT_LIMITS.MAX_NAME);

  const ref = doc(db, 'schoolSettings', SCHOOL_ID);
  try {
    if (params.existing) {
      await updateDoc(ref, {
        currentSemesterCode: sem,
        executiveLineGroupTitle: title,
        executiveTelegramChatId: deleteField(),
        executiveTelegramTitle: deleteField(),
        updatedByUid: params.adminUser.uid,
        updatedByName: safeName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        currentSemesterCode: sem,
        executiveLineGroupTitle: title,
        updatedByUid: params.adminUser.uid,
        updatedByName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: params.adminUser,
      actorName: safeName,
      actorRole: 'admin',
      actionType: params.existing?.currentSemesterCode !== sem ? 'semester_change' : 'settings_update',
      summary: `บันทึกตั้งค่าระบบ: ภาคเรียน ${sem} · กลุ่ม LINE ผู้บริหาร (${title})`,
      targetLabel: sem,
    });

    return {
      id: SCHOOL_ID,
      schoolId: SCHOOL_ID,
      currentSemesterCode: sem,
      executiveLineGroupTitle: title,
      behaviorBaseScore: params.existing?.behaviorBaseScore,
      archivedSemesters: params.existing?.archivedSemesters || [],
      updatedByUid: params.adminUser.uid,
      updatedByName: safeName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schoolSettings/${SCHOOL_ID}`);
  }
}

export function computeNextGradeLevel(
  gradeLevel: string,
  graduatingGrades: string[] = ['ม.3', 'ม.6']
): { nextGrade: string | null; graduated: boolean } {
  const clean = gradeLevel.trim();
  if (graduatingGrades.includes(clean)) {
    return { nextGrade: null, graduated: true };
  }
  const idx = STANDARD_GRADE_LEVELS.indexOf(clean as (typeof STANDARD_GRADE_LEVELS)[number]);
  if (idx === -1 || idx >= STANDARD_GRADE_LEVELS.length - 1) {
    return { nextGrade: null, graduated: true };
  }
  return { nextGrade: STANDARD_GRADE_LEVELS[idx + 1], graduated: false };
}

export async function promoteStudentsToNextGrade(params: {
  adminUser: User;
  adminName: string;
  students: Student[];
  existingClassrooms: ClassroomEntity[];
  targetSemesterCode: string;
  graduatingGrades: string[];
  archiveCurrentSemester?: boolean;
  existingSettings?: SchoolSettings | null;
}): Promise<{ promotedCount: number; graduatedCount: number; createdClassroomsCount: number }> {
  const {
    adminUser,
    adminName,
    students,
    existingClassrooms,
    targetSemesterCode,
    graduatingGrades,
    archiveCurrentSemester = true,
    existingSettings = null,
  } = params;
  if (!BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(targetSemesterCode)) {
    throw new Error('รูปแบบภาคเรียนใหม่ไม่ถูกต้อง (เช่น 2570-1)');
  }

  const activeStudents = students.filter((s) => s.active);
  const existingClassroomIds = new Set(existingClassrooms.map((c) => c.id));
  const classroomsToCreate = new Map<string, { gradeLevel: string; roomNumber: string; displayName: string }>();

  const updates: Array<{
    studentId: string;
    nextClassroom: string;
    active: boolean;
  }> = [];

  let promotedCount = 0;
  let graduatedCount = 0;

  for (const stu of activeStudents) {
    const parsed = parseClassroomName(stu.classroom);
    const { nextGrade, graduated } = computeNextGradeLevel(parsed.gradeLevel, graduatingGrades);
    if (graduated || !nextGrade) {
      graduatedCount += 1;
      updates.push({
        studentId: stu.id,
        nextClassroom: stu.classroom,
        active: false,
      });
    } else {
      promotedCount += 1;
      const nextClassroom = `${nextGrade}/${parsed.roomNumber || '1'}`;
      const roomId = makeClassroomDocId(nextGrade, parsed.roomNumber || '1');
      if (!existingClassroomIds.has(roomId) && !classroomsToCreate.has(roomId)) {
        classroomsToCreate.set(roomId, {
          gradeLevel: nextGrade,
          roomNumber: parsed.roomNumber || '1',
          displayName: nextClassroom,
        });
      }
      updates.push({
        studentId: stu.id,
        nextClassroom,
        active: true,
      });
    }
  }

  try {
    const createEntries = Array.from(classroomsToCreate.entries());
    for (let i = 0; i < createEntries.length; i += 200) {
      const batch = writeBatch(db);
      for (const [roomId, meta] of createEntries.slice(i, i + 200)) {
        batch.set(doc(db, 'classrooms', roomId), {
          schoolId: SCHOOL_ID,
          gradeLevel: clampStr(meta.gradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL),
          roomNumber: clampStr(meta.roomNumber, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER),
          displayName: clampStr(meta.displayName, BLUEPRINT_LIMITS.MAX_ROOM),
          sortOrder: computeClassroomSortOrder(meta.gradeLevel, meta.roomNumber),
          active: true,
          ownerId: adminUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    for (let i = 0; i < updates.length; i += 200) {
      const batch = writeBatch(db);
      for (const u of updates.slice(i, i + 200)) {
        batch.update(doc(db, 'students', u.studentId), {
          classroom: clampStr(u.nextClassroom, BLUEPRINT_LIMITS.MAX_ROOM),
          semesterCode: targetSemesterCode,
          active: u.active,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    // Update school settings semester code & optionally archive closed semester
    const settingsRef = doc(db, 'schoolSettings', SCHOOL_ID);
    const settingsSnap = await getDoc(settingsRef);
    const currentSem = existingSettings?.currentSemesterCode || (settingsSnap.exists() ? String(settingsSnap.data().currentSemesterCode || CURRENT_SEMESTER_CODE) : CURRENT_SEMESTER_CODE);
    const prevArchived = Array.isArray(existingSettings?.archivedSemesters)
      ? existingSettings.archivedSemesters
      : settingsSnap.exists() && Array.isArray(settingsSnap.data().archivedSemesters)
        ? (settingsSnap.data().archivedSemesters as string[])
        : [];
    const nextArchivedSet = new Set(prevArchived.filter((s) => BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(s)));
    if (archiveCurrentSemester && currentSem !== targetSemesterCode && BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(currentSem)) {
      nextArchivedSet.add(currentSem);
    }
    nextArchivedSet.delete(targetSemesterCode);
    const nextArchived = Array.from(nextArchivedSet).slice(0, 24);

    if (settingsSnap.exists()) {
      await updateDoc(settingsRef, {
        currentSemesterCode: targetSemesterCode,
        archivedSemesters: nextArchived,
        updatedByUid: adminUser.uid,
        updatedByName: clampStr(adminName || 'ผู้ดูแลระบบ', BLUEPRINT_LIMITS.MAX_NAME),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(settingsRef, {
        schoolId: SCHOOL_ID,
        currentSemesterCode: targetSemesterCode,
        archivedSemesters: nextArchived,
        executiveLineGroupTitle: 'กลุ่มผู้บริหาร/กิจการนักเรียน',
        updatedByUid: adminUser.uid,
        updatedByName: clampStr(adminName || 'ผู้ดูแลระบบ', BLUEPRINT_LIMITS.MAX_NAME),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: adminUser,
      actorName: adminName,
      actorRole: 'admin',
      actionType: 'classroom_promote',
      summary: `เลื่อนชั้นเรียนอัตโนมัติเข้าสู่ภาคเรียน ${targetSemesterCode}: เลื่อนชั้น ${promotedCount} คน, จบการศึกษา ${graduatedCount} คน, สร้างห้องใหม่ ${createEntries.length} ห้อง${archiveCurrentSemester && currentSem !== targetSemesterCode ? ` · ปิดล็อกภาคเรียน ${currentSem}` : ''}`,
      targetLabel: targetSemesterCode,
    });

    return {
      promotedCount,
      graduatedCount,
      createdClassroomsCount: createEntries.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students/promote');
  }
}

export async function prepareExecutiveLineSummary(params: {
  dateKey: string;
  students: Student[];
  classrooms: string[];
  dayRecords: AttendanceRecord[];
  currentDaySummary?: AttendanceDay;
}): Promise<{ ok: boolean; text: string; error?: string }> {
  const { dateKey, students, classrooms, dayRecords, currentDaySummary } = params;
  const activeStudents = students.filter((s) => s.active);
  const recordByStudent = new Map<string, AttendanceRecord>();
  for (const r of dayRecords) {
    recordByStudent.set(r.studentId, r);
  }

  let present = 0;
  let late = 0;
  let leave = 0;
  let absent = 0;
  for (const stu of activeStudents) {
    const rec = recordByStudent.get(stu.id);
    const st = rec?.status || 'present';
    if (st === 'present') present += 1;
    else if (st === 'late') late += 1;
    else if (st === 'leave') leave += 1;
    else absent += 1;
  }

  const submittedSet = new Set(currentDaySummary?.submittedRooms || []);
  const pendingRooms = classrooms.filter((r) => !submittedSet.has(r));
  const rate = activeStudents.length > 0 ? Math.round((present / activeStudents.length) * 100) : 100;

  const lines = [
    `🏫 สรุปยอดการเข้าแถวหน้าเสาธง — โรงเรียนธรรมโฆสิต`,
    `📅 วันที่ ${formatThaiShortDate(dateKey)}`,
    currentDaySummary?.isHoliday
      ? `🚩 สถานะ: วันหยุด / งดกิจกรรม (${currentDaySummary.holidayReason || 'วันหยุดราชการ'})`
      : `📊 มาเรียน ${present}/${activeStudents.length} คน (${rate}%)`,
  ];

  if (!currentDaySummary?.isHoliday) {
    lines.push(`• มาเรียน: ${present} · มาสาย: ${late} · ลา: ${leave} · ขาด: ${absent}`);
    lines.push(
      `• ส่งยอดแล้ว: ${submittedSet.size}/${classrooms.length} ห้อง${
        pendingRooms.length > 0 ? ` (รอ: ${pendingRooms.slice(0, 6).join(', ')}${pendingRooms.length > 6 ? '...' : ''})` : ' (ครบทุกห้อง)'
      }`
    );
  }

  const text = lines.join('\n');
  return {
    ok: true,
    text,
  };
}

// ============================================================================
// Student Behavior Indicators & Individual Behavior Scoring
// ============================================================================

export const DEFAULT_BEHAVIOR_INDICATORS: Array<{
  id: string;
  code: string;
  title: string;
  category: BehaviorCategory;
  type: BehaviorIndicatorType;
  points: number;
  description: string;
  sortOrder: number;
}> = [
  {
    id: 'ind_M01',
    code: 'M01',
    title: 'จิตอาสา ช่วยเหลือครูและเพื่อนร่วมชั้น',
    category: 'จิตอาสา',
    type: 'merit',
    points: 5,
    description: 'มีน้ำใจช่วยเหลือส่วนรวม กิจกรรมโรงเรียน หรือช่วยงานครูอย่างสม่ำเสมอ',
    sortOrder: 10,
  },
  {
    id: 'ind_M02',
    code: 'M02',
    title: 'มีความซื่อสัตย์ เก็บทรัพย์สินได้ส่งคืนเจ้าของ',
    category: 'คุณธรรมจริยธรรม',
    type: 'merit',
    points: 10,
    description: 'แสดงออกถึงความซื่อสัตย์สุจริตเป็นที่ประจักษ์ในโรงเรียน',
    sortOrder: 20,
  },
  {
    id: 'ind_M03',
    code: 'M03',
    title: 'แต่งกายสุภาพเรียบร้อย ถูกระเบียบตลอดสัปดาห์',
    category: 'ระเบียบวินัย',
    type: 'merit',
    points: 5,
    description: 'ปฏิบัติตามระเบียบเครื่องแต่งกาย ทรงผม และความสะอาดเรียบร้อยสม่ำเสมอ',
    sortOrder: 30,
  },
  {
    id: 'ind_M04',
    code: 'M04',
    title: 'สร้างชื่อเสียงให้โรงเรียน / เป็นตัวแทนกิจกรรมหรือแข่งขัน',
    category: 'ความประพฤติ',
    type: 'merit',
    points: 15,
    description: 'เข้าร่วมการแข่งขันวิชาการ กีฬา ศิลปวัฒนธรรม หรือกิจกรรมระดับเขต/จังหวัด',
    sortOrder: 40,
  },
  {
    id: 'ind_M05',
    code: 'M05',
    title: 'รับผิดชอบเวรประจำวันและดูแลความสะอาดดีเด่น',
    category: 'ความรับผิดชอบ',
    type: 'merit',
    points: 5,
    description: 'ปฏิบัติหน้าที่เวรทำความสะอาดห้องเรียนและเขตพื้นที่รับผิดชอบครบถ้วน',
    sortOrder: 50,
  },
  {
    id: 'ind_D01',
    code: 'D01',
    title: 'แต่งกายไม่ถูกระเบียบ / ทรงผมผิดระเบียบโรงเรียน',
    category: 'ระเบียบวินัย',
    type: 'demerit',
    points: 5,
    description: 'เครื่องแต่งกาย รองเท้า หรือทรงผมไม่เป็นไปตามระเบียบหลังตักเตือนแล้ว',
    sortOrder: 110,
  },
  {
    id: 'ind_D02',
    code: 'D02',
    title: 'ไม่ร่วมกิจกรรมหน้าเสาธง / หลบเลี่ยงกิจกรรม',
    category: 'ระเบียบวินัย',
    type: 'demerit',
    points: 10,
    description: 'ขาดความรับผิดชอบในการเข้าแถวเคารพธงชาติหรือหลบเลี่ยงกิจกรรมโรงเรียน',
    sortOrder: 120,
  },
  {
    id: 'ind_D03',
    code: 'D03',
    title: 'พูดจาไม่สุภาพ / ก้าวร้าวต่อเพื่อนหรือครู',
    category: 'คุณธรรมจริยธรรม',
    type: 'demerit',
    points: 10,
    description: 'ใช้ถ้อยคำไม่เหมาะสม ล้อเลียน หรือแสดงกิริยาไม่สุภาพ',
    sortOrder: 130,
  },
  {
    id: 'ind_D04',
    code: 'D04',
    title: 'ทะเลาะวิวาท หรือทำลายทรัพย์สินของโรงเรียน',
    category: 'ความประพฤติ',
    type: 'demerit',
    points: 20,
    description: 'ก่อเหตุทะเลาะวิวาท กลั่นแกล้งรุนแรง หรือทำให้ครุภัณฑ์โรงเรียนเสียหาย',
    sortOrder: 140,
  },
  {
    id: 'ind_D05',
    code: 'D05',
    title: 'ใช้โทรศัพท์นอกเวลาหรือพกพาสิ่งของต้องห้าม',
    category: 'ความรับผิดชอบ',
    type: 'demerit',
    points: 10,
    description: 'ฝ่าฝืนระเบียบการใช้เครื่องมือสื่อสารระหว่างเรียนหรือพกสิ่งของต้องห้าม',
    sortOrder: 150,
  },
];

export async function ensureDefaultBehaviorIndicatorsIfEmpty(user: User): Promise<number> {
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'behaviorIndicators'), where('schoolId', '==', SCHOOL_ID), limit(1))
    );
    if (!existingSnap.empty) return 0;

    const batch = writeBatch(db);
    for (const item of DEFAULT_BEHAVIOR_INDICATORS) {
      batch.set(doc(db, 'behaviorIndicators', item.id), {
        schoolId: SCHOOL_ID,
        code: item.code,
        title: item.title,
        category: item.category,
        type: item.type,
        points: item.points,
        description: item.description,
        active: true,
        sortOrder: item.sortOrder,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return DEFAULT_BEHAVIOR_INDICATORS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'behaviorIndicators/defaultSeed');
  }
}

export async function seedDefaultBehaviorIndicators(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  existingIndicators: BehaviorIndicator[];
}): Promise<number> {
  const { user, actorName, actorRole, existingIndicators } = params;
  const existingCodes = new Set(existingIndicators.map((i) => i.code.toUpperCase()));
  const missing = DEFAULT_BEHAVIOR_INDICATORS.filter((d) => !existingCodes.has(d.code.toUpperCase()));
  if (missing.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const item of missing) {
      batch.set(doc(db, 'behaviorIndicators', item.id), {
        schoolId: SCHOOL_ID,
        code: item.code,
        title: item.title,
        category: item.category,
        type: item.type,
        points: item.points,
        description: item.description,
        active: true,
        sortOrder: item.sortOrder,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await logAuditEvent({
      actorUser: user,
      actorName,
      actorRole,
      actionType: 'behavior_indicator',
      summary: `โหลดตัวชี้วัดพฤติกรรมมาตรฐานโรงเรียนเพิ่ม ${missing.length} รายการ`,
      targetLabel: 'Behavior Indicators',
    });

    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'behaviorIndicators/seed');
  }
}

export async function upsertBehaviorIndicator(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  existingId?: string;
  code: string;
  title: string;
  category: BehaviorCategory;
  type: BehaviorIndicatorType;
  points: number;
  description: string;
  active?: boolean;
  sortOrder?: number;
}): Promise<void> {
  const cleanCode = clampStr(params.code.toUpperCase(), BLUEPRINT_LIMITS.MAX_CODE);
  if (!BLUEPRINT_LIMITS.ID_PATTERN.test(cleanCode) || cleanCode.length < 2) {
    throw new Error('รหัสตัวชี้วัดต้องมี 2–20 ตัวอักษร (A-Z, 0-9, -, _) เท่านั้น');
  }
  const safeTitle = clampStr(params.title, 160);
  if (safeTitle.length < 2) {
    throw new Error('กรุณาระบุชื่อตัวชี้วัดอย่างน้อย 2 ตัวอักษร');
  }
  if (!BEHAVIOR_CATEGORIES.includes(params.category)) {
    throw new Error('หมวดหมู่ตัวชี้วัดไม่ถูกต้อง');
  }
  const safePoints = Math.max(1, Math.min(100, Math.round(Number(params.points) || 5)));
  const safeDescription = clampStr(params.description || '', BLUEPRINT_LIMITS.MAX_NOTE);
  const safeSortOrder = Math.max(
    0,
    Math.min(9999, Math.round(params.sortOrder ?? (params.type === 'merit' ? 50 : 150)))
  );
  const active = params.active ?? true;

  const indicatorId = params.existingId || `ind_${cleanCode}_${Date.now().toString(36)}`;
  if (!BLUEPRINT_LIMITS.ID_PATTERN.test(indicatorId)) {
    throw new Error('รหัสอ้างอิงตัวชี้วัดไม่ถูกต้อง');
  }

  const ref = doc(db, 'behaviorIndicators', indicatorId);
  try {
    if (params.existingId) {
      await updateDoc(ref, {
        code: cleanCode,
        title: safeTitle,
        category: params.category,
        type: params.type,
        points: safePoints,
        description: safeDescription,
        active,
        sortOrder: safeSortOrder,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        code: cleanCode,
        title: safeTitle,
        category: params.category,
        type: params.type,
        points: safePoints,
        description: safeDescription,
        active,
        sortOrder: safeSortOrder,
        ownerId: params.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'behavior_indicator',
      summary: `${params.existingId ? 'แก้ไข' : 'เพิ่ม'}ตัวชี้วัดพฤติกรรม [${cleanCode}] ${safeTitle} (${params.type === 'merit' ? `+${safePoints}` : `-${safePoints}`} คะแนน)`,
      targetLabel: cleanCode,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `behaviorIndicators/${indicatorId}`);
  }
}

export async function toggleBehaviorIndicatorActive(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  indicator: BehaviorIndicator;
}): Promise<void> {
  const nextActive = !params.indicator.active;
  try {
    await updateDoc(doc(db, 'behaviorIndicators', params.indicator.id), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'behavior_indicator',
      summary: `${nextActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}ตัวชี้วัด [${params.indicator.code}] ${params.indicator.title}`,
      targetLabel: params.indicator.code,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `behaviorIndicators/${params.indicator.id}`);
  }
}

export async function deleteBehaviorIndicator(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  indicator: BehaviorIndicator;
}): Promise<void> {
  try {
    await deleteDoc(doc(db, 'behaviorIndicators', params.indicator.id));
    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'behavior_indicator',
      summary: `ลบตัวชี้วัดพฤติกรรม [${params.indicator.code}] ${params.indicator.title}`,
      targetLabel: params.indicator.code,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `behaviorIndicators/${params.indicator.id}`);
  }
}

export async function recordStudentBehaviors(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  dateKey: string;
  semesterCode: string;
  students: Student[];
  indicator: BehaviorIndicator;
  customPointsMagnitude?: number;
  note: string;
}): Promise<number> {
  const {
    user,
    actorName,
    actorRole,
    dateKey,
    semesterCode,
    students,
    indicator,
    customPointsMagnitude,
    note,
  } = params;

  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey)) {
    throw new Error('รูปแบบวันที่ไม่ถูกต้อง');
  }
  if (!BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode)) {
    throw new Error('รูปแบบภาคเรียนไม่ถูกต้อง');
  }
  if (students.length === 0) {
    throw new Error('กรุณาเลือกนักเรียนอย่างน้อย 1 คน');
  }

  const magnitude = Math.max(
    1,
    Math.min(100, Math.round(customPointsMagnitude ?? indicator.points ?? 5))
  );
  const pointsDelta = indicator.type === 'merit' ? magnitude : -magnitude;
  const safeNote = clampStr(note || '', BLUEPRINT_LIMITS.MAX_NOTE);
  const safeRecorderName = clampStr(actorName || 'ครูผู้ดูแล', BLUEPRINT_LIMITS.MAX_NAME);
  const monthKey = dateKey.slice(0, 7);

  try {
    for (let i = 0; i < students.length; i += 200) {
      const chunk = students.slice(i, i + 200);
      const batch = writeBatch(db);
      for (let j = 0; j < chunk.length; j += 1) {
        const stu = chunk[j];
        const recId = `beh_${dateKey}_${stu.id}_${Date.now().toString(36)}_${i + j}`;
        batch.set(doc(db, 'behaviorRecords', recId), {
          schoolId: SCHOOL_ID,
          dateKey,
          monthKey,
          semesterCode,
          studentId: stu.id,
          studentCode: clampStr(stu.studentCode, BLUEPRINT_LIMITS.MAX_CODE),
          studentName: clampStr(stu.fullName, BLUEPRINT_LIMITS.MAX_NAME),
          classroom: clampStr(stu.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
          indicatorId: indicator.id,
          indicatorTitle: clampStr(indicator.title, 160),
          category: indicator.category,
          type: indicator.type,
          pointsDelta,
          note: safeNote,
          recordedByUid: user.uid,
          recordedByName: safeRecorderName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const signedStr = pointsDelta > 0 ? `+${pointsDelta}` : `${pointsDelta}`;
    const targetSummary =
      students.length === 1
        ? `${students[0].fullName} (${students[0].classroom})`
        : `${students.length} คน (${students[0].classroom}${students.length > 1 ? ' ฯลฯ' : ''})`;

    await logAuditEvent({
      actorUser: user,
      actorName: safeRecorderName,
      actorRole,
      actionType: 'behavior_record',
      summary: `บันทึกพฤติกรรม [${indicator.code}] ${indicator.title} (${signedStr} คะแนน) ให้ ${targetSummary}${safeNote ? ` · ${safeNote}` : ''}`,
      targetLabel: students.length === 1 ? students[0].studentCode : `${students.length} คน`,
    });

    return students.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'behaviorRecords');
  }
}

export async function deleteBehaviorRecord(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  record: BehaviorRecord;
}): Promise<void> {
  const { user, actorName, actorRole, record } = params;
  try {
    await deleteDoc(doc(db, 'behaviorRecords', record.id));
    const signedStr = record.pointsDelta > 0 ? `+${record.pointsDelta}` : `${record.pointsDelta}`;
    await logAuditEvent({
      actorUser: user,
      actorName: clampStr(actorName || 'ครูผู้ดูแล', BLUEPRINT_LIMITS.MAX_NAME),
      actorRole,
      actionType: 'behavior_record',
      summary: `ลบรายการบันทึกพฤติกรรมของ ${record.studentName} (${record.classroom}): ${record.indicatorTitle} (${signedStr} คะแนน)`,
      targetLabel: record.studentCode,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `behaviorRecords/${record.id}`);
  }
}

export async function saveBehaviorBaseScoreSetting(params: {
  adminUser: User;
  adminName: string;
  baseScore: number;
  existing?: SchoolSettings | null;
}): Promise<void> {
  const safeBase = Math.max(50, Math.min(1000, Math.round(params.baseScore || DEFAULT_BEHAVIOR_BASE_SCORE)));
  const safeName = clampStr(params.adminName || 'ผู้ดูแลระบบ', BLUEPRINT_LIMITS.MAX_NAME);
  const ref = doc(db, 'schoolSettings', SCHOOL_ID);

  try {
    if (params.existing) {
      await updateDoc(ref, {
        behaviorBaseScore: safeBase,
        executiveTelegramChatId: deleteField(),
        executiveTelegramTitle: deleteField(),
        updatedByUid: params.adminUser.uid,
        updatedByName: safeName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        currentSemesterCode: CURRENT_SEMESTER_CODE,
        executiveLineGroupTitle: 'กลุ่มผู้บริหาร/กิจการนักเรียน',
        behaviorBaseScore: safeBase,
        updatedByUid: params.adminUser.uid,
        updatedByName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: params.adminUser,
      actorName: safeName,
      actorRole: 'admin',
      actionType: 'settings_update',
      summary: `ปรับคะแนนพฤติกรรมตั้งต้นของโรงเรียนเป็น ${safeBase} คะแนน`,
      targetLabel: `${safeBase} คะแนน`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schoolSettings/${SCHOOL_ID}`);
  }
}

export async function reauthenticateCurrentUser(password: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
  }
  if (!password) {
    throw new Error('กรุณากรอกรหัสผ่านเพื่อยืนยันตัวตน');
  }
  try {
    const credential = EmailAuthProvider.credential(currentUser.email, password);
    await reauthenticateWithCredential(currentUser, credential);
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials'
    ) {
      throw new Error('รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('ลองผิดเกินจำนวนครั้งที่กำหนด กรุณารอสักครู่แล้วลองใหม่');
    }
    throw new Error('ไม่สามารถยืนยันรหัสผ่านได้ กรุณาลองใหม่');
  }
}

export async function toggleSemesterArchive(params: {
  adminUser: User;
  adminName: string;
  semesterCode: string;
  archive: boolean;
  existing?: SchoolSettings | null;
}): Promise<string[]> {
  const { adminUser, adminName, semesterCode, archive, existing } = params;
  const cleanSem = clampStr(semesterCode, 16);
  if (!BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(cleanSem)) {
    throw new Error('รูปแบบรหัสภาคเรียนไม่ถูกต้อง (ตัวอย่าง: 2569-1)');
  }
  const safeName = clampStr(adminName || 'ผู้ดูแลระบบ', BLUEPRINT_LIMITS.MAX_NAME);
  const ref = doc(db, 'schoolSettings', SCHOOL_ID);

  try {
    const snap = await getDoc(ref);
    const currentArchived = existing?.archivedSemesters
      ? existing.archivedSemesters
      : snap.exists() && Array.isArray(snap.data().archivedSemesters)
        ? (snap.data().archivedSemesters as string[])
        : [];
    const nextSet = new Set(currentArchived.filter((s) => BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(s)));
    if (archive) {
      nextSet.add(cleanSem);
    } else {
      nextSet.delete(cleanSem);
    }
    const nextList = Array.from(nextSet).sort().slice(0, 24);

    if (snap.exists()) {
      await updateDoc(ref, {
        archivedSemesters: nextList,
        updatedByUid: adminUser.uid,
        updatedByName: safeName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        currentSemesterCode: CURRENT_SEMESTER_CODE,
        archivedSemesters: nextList,
        executiveLineGroupTitle: 'กลุ่มผู้บริหาร/กิจการนักเรียน',
        updatedByUid: adminUser.uid,
        updatedByName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: adminUser,
      actorName: safeName,
      actorRole: 'admin',
      actionType: 'semester_archive',
      summary: archive
        ? `ปิดภาคเรียนและล็อกข้อมูลถาวร (Read-Only): ภาคเรียน ${cleanSem}`
        : `ปลดล็อกสิทธิ์แก้ไขภาคเรียน: ภาคเรียน ${cleanSem}`,
      targetLabel: cleanSem,
    });

    return nextList;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schoolSettings/${SCHOOL_ID}`);
  }
}

export async function revokeUserSessions(params: {
  actorUser: User;
  actorName: string;
  actorRole: UserRole;
  targetUser: UserProfile;
}): Promise<number> {
  const { actorUser, actorName, actorRole, targetUser } = params;
  const userRef = doc(db, 'users', targetUser.uid);

  try {
    const snap = await getDoc(userRef);
    const currentEpoch =
      snap.exists() && typeof snap.data().sessionEpoch === 'number' && snap.data().sessionEpoch >= 1
        ? Number(snap.data().sessionEpoch)
        : targetUser.sessionEpoch || 1;
    const nextEpoch = Math.min(1000000, currentEpoch + 1);

    await updateDoc(userRef, {
      sessionEpoch: nextEpoch,
      updatedAt: serverTimestamp(),
    });

    if (typeof window !== 'undefined' && actorUser.uid === targetUser.uid) {
      try {
        window.localStorage.setItem(`dk_session_epoch_${targetUser.uid}`, String(nextEpoch));
      } catch {
        // Ignore storage error
      }
    }

    await logAuditEvent({
      actorUser,
      actorName,
      actorRole,
      actionType: 'security_session',
      summary:
        actorUser.uid === targetUser.uid
          ? `สั่งออกจากระบบทุกอุปกรณ์อื่นของบัญชี @${targetUser.username} (Epoch #${nextEpoch})`
          : `ผู้ดูแลระบบสั่งรีเซ็ตเซสชันบังคับออกจากระบบทุกเครื่องของ @${targetUser.username} (Epoch #${nextEpoch})`,
      targetLabel: `@${targetUser.username}`,
    });

    return nextEpoch;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function savePdpaConsent(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  student: Student;
  consentStatus: PdpaConsentStatus;
  allowAttendanceAlert: boolean;
  allowPhotoVerify: boolean;
  allowAcademicAnalytics: boolean;
  parentSignerName: string;
  consentMethod: PdpaConsentMethod;
  consentDateKey: string;
  note: string;
  existing?: PdpaConsentRecord | null;
}): Promise<void> {
  const {
    user,
    actorName,
    actorRole,
    student,
    consentStatus,
    allowAttendanceAlert,
    allowPhotoVerify,
    allowAcademicAnalytics,
    parentSignerName,
    consentMethod,
    consentDateKey,
    note,
  } = params;

  const safeRecorderName = clampStr(actorName || 'ครูผู้ดูแล', BLUEPRINT_LIMITS.MAX_NAME);
  const safeSigner = clampStr(parentSignerName || student.parentName || '-', BLUEPRINT_LIMITS.MAX_NAME);
  const safeNote = clampStr(note || '', BLUEPRINT_LIMITS.MAX_NOTE);
  const safeDateKey = clampStr(consentDateKey || getTodayDateKey(), 16);
  const consentRef = doc(db, 'pdpaConsents', student.id);

  try {
    const snap = await getDoc(consentRef);
    const mutableFields = {
      studentCode: clampStr(student.studentCode, BLUEPRINT_LIMITS.MAX_CODE),
      studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.MAX_NAME),
      classroom: clampStr(student.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
      consentStatus,
      allowAttendanceAlert: consentStatus === 'declined' ? false : allowAttendanceAlert,
      allowPhotoVerify: consentStatus === 'declined' ? false : allowPhotoVerify,
      allowAcademicAnalytics: consentStatus === 'declined' ? false : allowAcademicAnalytics,
      parentSignerName: safeSigner,
      consentMethod,
      consentDateKey: safeDateKey,
      note: safeNote,
      recordedByUid: user.uid,
      recordedByName: safeRecorderName,
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await updateDoc(consentRef, mutableFields);
    } else {
      await setDoc(consentRef, {
        schoolId: SCHOOL_ID,
        studentId: student.id,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }

    const statusLabel =
      consentStatus === 'consented'
        ? 'ยินยอม'
        : consentStatus === 'declined'
          ? 'ไม่ยินยอม'
          : 'รอดำเนินการ';

    await logAuditEvent({
      actorUser: user,
      actorName: safeRecorderName,
      actorRole,
      actionType: 'pdpa_consent',
      summary: `อัปเดตความยินยอม PDPA ของ ${student.fullName} (${student.classroom}): ${statusLabel} · ผู้ลงนาม ${safeSigner}`,
      targetLabel: student.studentCode,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pdpaConsents/${student.id}`);
  }
}

export async function bulkSaveRoomPdpaConsent(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  students: Student[];
  classroomLabel: string;
  consentStatus: PdpaConsentStatus;
  allowAttendanceAlert: boolean;
  allowPhotoVerify: boolean;
  allowAcademicAnalytics: boolean;
  consentMethod: PdpaConsentMethod;
  consentDateKey: string;
}): Promise<number> {
  const {
    user,
    actorName,
    actorRole,
    students,
    classroomLabel,
    consentStatus,
    allowAttendanceAlert,
    allowPhotoVerify,
    allowAcademicAnalytics,
    consentMethod,
    consentDateKey,
  } = params;

  if (students.length === 0) return 0;
  const safeRecorderName = clampStr(actorName || 'ครูผู้ดูแล', BLUEPRINT_LIMITS.MAX_NAME);
  const safeDateKey = clampStr(consentDateKey || getTodayDateKey(), 16);

  try {
    for (let i = 0; i < students.length; i += 80) {
      const chunk = students.slice(i, i + 80);
      const existsFlags = await Promise.all(
        chunk.map(async (s) => {
          const snap = await getDoc(doc(db, 'pdpaConsents', s.id));
          return snap.exists();
        })
      );

      const batch = writeBatch(db);
      chunk.forEach((stu, idx) => {
        const ref = doc(db, 'pdpaConsents', stu.id);
        const mutableFields = {
          studentCode: clampStr(stu.studentCode, BLUEPRINT_LIMITS.MAX_CODE),
          studentName: clampStr(stu.fullName, BLUEPRINT_LIMITS.MAX_NAME),
          classroom: clampStr(stu.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
          consentStatus,
          allowAttendanceAlert: consentStatus === 'declined' ? false : allowAttendanceAlert,
          allowPhotoVerify: consentStatus === 'declined' ? false : allowPhotoVerify,
          allowAcademicAnalytics: consentStatus === 'declined' ? false : allowAcademicAnalytics,
          parentSignerName: clampStr(stu.parentName || '-', BLUEPRINT_LIMITS.MAX_NAME),
          consentMethod,
          consentDateKey: safeDateKey,
          note: '',
          recordedByUid: user.uid,
          recordedByName: safeRecorderName,
          updatedAt: serverTimestamp(),
        };
        if (existsFlags[idx]) {
          batch.update(ref, mutableFields);
        } else {
          batch.set(ref, {
            schoolId: SCHOOL_ID,
            studentId: stu.id,
            ...mutableFields,
            createdAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();
    }

    await logAuditEvent({
      actorUser: user,
      actorName: safeRecorderName,
      actorRole,
      actionType: 'pdpa_consent',
      summary: `บันทึกความยินยอม PDPA แบบกลุ่มห้อง ${classroomLabel} (${students.length} คน) เป็น "${
        consentStatus === 'consented' ? 'ยินยอม' : consentStatus === 'declined' ? 'ไม่ยินยอม' : 'รอดำเนินการ'
      }"`,
      targetLabel: clampStr(classroomLabel, 120),
    });

    return students.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'pdpaConsents/bulk');
  }
}


