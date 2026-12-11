import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AttendanceRecord,
  AttendanceStatus,
  BLUEPRINT_LIMITS,
  ClassAttendanceRecord,
  ClassAttendanceSession,
  CURRENT_SEMESTER_CODE,
  DEFAULT_PERIOD_PRESETS,
  PeriodConfig,
  SCHOOL_ID,
  STATUS_META,
  Student,
  SubjectEntity,
  TelegramDispatchStatus,
  TelegramGroupConfig,
  TimetableSlot,
  UserRole,
} from '../types/attendance';
import { logAuditEvent } from './attendanceService';
import { formatLineTruancyAlertMessage } from './lineNotificationService';
import { formatThaiShortDate, getTodayDateKey } from '../utils/thaiDates';

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function makeSafeId(prefix: string, raw: string): string {
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_{2,}/g, '_').slice(0, 96);
  return `${prefix}_${safe || Date.now()}`.slice(0, 128);
}

/**
 * Converts YYYY-MM-DD to ISO weekday (1 = Mon .. 7 = Sun)
 */
export function getDayOfWeekFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 1;
  const dt = new Date(y, m - 1, d);
  const jsDay = dt.getDay(); // 0 = Sun, 1 = Mon .. 6 = Sat
  return jsDay === 0 ? 7 : jsDay;
}

export function getBangkokNowHHMM(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export function detectCurrentPeriodNumber(periods: PeriodConfig[]): number | null {
  const active = periods.filter((p) => p.active).sort((a, b) => a.periodNumber - b.periodNumber);
  if (active.length === 0) return null;
  const nowHHMM = getBangkokNowHHMM();
  const exact = active.find((p) => nowHHMM >= p.startTime && nowHHMM <= p.endTime);
  if (exact) return exact.periodNumber;
  // Next upcoming period or last period of the day
  const upcoming = active.find((p) => p.startTime > nowHHMM);
  if (upcoming) return upcoming.periodNumber;
  return active[0].periodNumber;
}

export function getDaysSinceDateKey(dateKey: string): number {
  const todayKey = getTodayDateKey();
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [dy, dm, dd] = dateKey.split('-').map(Number);
  if (!ty || !tm || !td || !dy || !dm || !dd) return 0;
  const todayMs = Date.UTC(ty, tm - 1, td);
  const targetMs = Date.UTC(dy, dm - 1, dd);
  return Math.floor((todayMs - targetMs) / (1000 * 60 * 60 * 24));
}

export function isPeriodEditLockedForRole(dateKey: string, role: UserRole): {
  locked: boolean;
  daysAgo: number;
} {
  const daysAgo = getDaysSinceDateKey(dateKey);
  if (role === 'admin' || role === 'student_affairs') {
    return { locked: false, daysAgo };
  }
  return { locked: daysAgo > 7, daysAgo };
}

export function makeSessionId(dateKey: string, periodNumber: number, slotId: string): string {
  return makeSafeId('sess', `${dateKey}_p${periodNumber}_${slotId}`);
}

export function makeClassRecordId(sessionId: string, studentId: string): string {
  return `${sessionId}_${studentId}`.slice(0, 128);
}

export function getSlotEnrolledStudents(slot: TimetableSlot, allActiveStudents: Student[]): Student[] {
  if (slot.isElective && slot.studentIds.length > 0) {
    const idSet = new Set(slot.studentIds);
    return allActiveStudents.filter((s) => idSet.has(s.id));
  }
  return allActiveStudents.filter((s) => s.classroom === slot.classroom);
}

// ---------- Period Configurations ----------

export async function upsertPeriodConfig(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
  active: boolean;
}): Promise<void> {
  const num = Math.max(1, Math.min(12, Math.round(params.periodNumber)));
  const label = clampStr(params.label || `คาบที่ ${num}`, 40);
  const startTime = clampStr(params.startTime, 5);
  const endTime = clampStr(params.endTime, 5);
  if (
    !BLUEPRINT_LIMITS.TIME_HHMM_PATTERN.test(startTime) ||
    !BLUEPRINT_LIMITS.TIME_HHMM_PATTERN.test(endTime)
  ) {
    throw new Error('รูปแบบเวลาต้องเป็น HH:mm เช่น 08:30');
  }
  if (endTime <= startTime) {
    throw new Error('เวลาสิ้นสุดคาบต้องมากกว่าเวลาเริ่มต้น');
  }

  const periodId = `period_${num}`;
  const ref = doc(db, 'periodConfigs', periodId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        periodNumber: num,
        label,
        startTime,
        endTime,
        active: params.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        periodNumber: num,
        label,
        startTime,
        endTime,
        active: params.active,
        ownerId: params.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'academic_setup',
      summary: `ตั้งค่าเวลา${label} (${startTime}–${endTime} น.)`,
      targetLabel: periodId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `periodConfigs/${periodId}`);
  }
}

export async function seedDefaultPeriodsIfEmpty(user: User): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'periodConfigs'), where('schoolId', '==', SCHOOL_ID)));
    if (!snap.empty) return;
    const batch = writeBatch(db);
    for (const p of DEFAULT_PERIOD_PRESETS) {
      batch.set(doc(db, 'periodConfigs', `period_${p.periodNumber}`), {
        schoolId: SCHOOL_ID,
        periodNumber: p.periodNumber,
        label: p.label,
        startTime: p.startTime,
        endTime: p.endTime,
        active: true,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'periodConfigs/seed');
  }
}

// ---------- Subjects Catalog ----------

export async function upsertSubject(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  existingId?: string;
  subjectCode: string;
  subjectName: string;
  learningArea: string;
  hoursPerWeek: number;
  totalSemesterHours: number;
  active: boolean;
}): Promise<string> {
  const subjectCode = clampStr(params.subjectCode, BLUEPRINT_LIMITS.MAX_SUBJECT_CODE);
  const subjectName = clampStr(params.subjectName, BLUEPRINT_LIMITS.MAX_NAME);
  const learningArea = clampStr(params.learningArea, BLUEPRINT_LIMITS.MAX_LEARNING_AREA);
  if (subjectCode.length < 1 || subjectName.length < 2) {
    throw new Error('กรุณากรอกรหัสวิชาและชื่อรายวิชาให้ครบถ้วน');
  }

  const hoursPerWeek = Math.max(1, Math.min(20, Math.round(params.hoursPerWeek)));
  const totalSemesterHours = Math.max(1, Math.min(400, Math.round(params.totalSemesterHours)));
  const subjectId =
    params.existingId && BLUEPRINT_LIMITS.ID_PATTERN.test(params.existingId)
      ? params.existingId
      : `subj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const ref = doc(db, 'subjects', subjectId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        subjectCode,
        subjectName,
        learningArea,
        hoursPerWeek,
        totalSemesterHours,
        active: params.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        subjectCode,
        subjectName,
        learningArea,
        hoursPerWeek,
        totalSemesterHours,
        active: params.active,
        ownerId: params.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'academic_setup',
      summary: `${snap.exists() ? 'แก้ไข' : 'เพิ่ม'}รายวิชา ${subjectCode} ${subjectName}`,
      targetLabel: subjectCode,
    });
    return subjectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subjects/${subjectId}`);
  }
}

export async function deleteSubject(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  subject: SubjectEntity;
}): Promise<void> {
  try {
    await deleteDoc(doc(db, 'subjects', params.subject.id));
    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'academic_setup',
      summary: `ลบรายวิชา ${params.subject.subjectCode} ${params.subject.subjectName}`,
      targetLabel: params.subject.subjectCode,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${params.subject.id}`);
  }
}

// ---------- Timetable Slots ----------

export async function upsertTimetableSlot(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  existingId?: string;
  semesterCode: string;
  dayOfWeek: number;
  periodNumber: number;
  classroom: string;
  subject: SubjectEntity;
  teacherUid: string;
  teacherName: string;
  roomNote: string;
  isElective: boolean;
  studentIds: string[];
  active: boolean;
}): Promise<string> {
  const semesterCode = BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(params.semesterCode)
    ? params.semesterCode
    : CURRENT_SEMESTER_CODE;
  const dayOfWeek = Math.max(1, Math.min(7, Math.round(params.dayOfWeek)));
  const periodNumber = Math.max(1, Math.min(12, Math.round(params.periodNumber)));
  const classroom = clampStr(params.classroom, BLUEPRINT_LIMITS.MAX_ROOM);
  const teacherUid = clampStr(params.teacherUid || '', 128);
  const teacherName = clampStr(params.teacherName, BLUEPRINT_LIMITS.MAX_NAME);
  const roomNote = clampStr(params.roomNote || '', 80);
  const studentIds = params.isElective
    ? Array.from(new Set(params.studentIds.filter((id) => BLUEPRINT_LIMITS.ID_PATTERN.test(id)))).slice(0, 100)
    : [];

  if (classroom.length < 2) {
    throw new Error('กรุณาระบุชื่อห้องเรียนหรือกลุ่มเรียน');
  }
  if (teacherName.length < 1) {
    throw new Error('กรุณาระบุชื่อครูผู้สอน');
  }

  const slotId =
    params.existingId && BLUEPRINT_LIMITS.ID_PATTERN.test(params.existingId)
      ? params.existingId
      : `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const ref = doc(db, 'timetableSlots', slotId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        semesterCode,
        dayOfWeek,
        periodNumber,
        classroom,
        subjectId: params.subject.id,
        subjectCode: clampStr(params.subject.subjectCode, BLUEPRINT_LIMITS.MAX_SUBJECT_CODE),
        subjectName: clampStr(params.subject.subjectName, BLUEPRINT_LIMITS.MAX_NAME),
        teacherUid,
        teacherName,
        roomNote,
        isElective: params.isElective,
        studentIds,
        active: params.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        semesterCode,
        dayOfWeek,
        periodNumber,
        classroom,
        subjectId: params.subject.id,
        subjectCode: clampStr(params.subject.subjectCode, BLUEPRINT_LIMITS.MAX_SUBJECT_CODE),
        subjectName: clampStr(params.subject.subjectName, BLUEPRINT_LIMITS.MAX_NAME),
        teacherUid,
        teacherName,
        roomNote,
        isElective: params.isElective,
        studentIds,
        active: params.active,
        ownerId: params.user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'academic_setup',
      summary: `${snap.exists() ? 'แก้ไข' : 'จัด'}ตารางสอน ห้อง ${classroom} วัน ${dayOfWeek} คาบ ${periodNumber}: ${params.subject.subjectCode} (${teacherName})`,
      targetLabel: `${classroom} คาบ ${periodNumber}`,
    });
    return slotId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `timetableSlots/${slotId}`);
  }
}

export async function deleteTimetableSlot(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  slot: TimetableSlot;
}): Promise<void> {
  try {
    await deleteDoc(doc(db, 'timetableSlots', params.slot.id));
    await logAuditEvent({
      actorUser: params.user,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actionType: 'academic_setup',
      summary: `ลบคาบสอน ห้อง ${params.slot.classroom} คาบที่ ${params.slot.periodNumber} (${params.slot.subjectName})`,
      targetLabel: params.slot.classroom,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `timetableSlots/${params.slot.id}`);
  }
}

// ---------- Default Seed Helper for Classroom Attendance ----------

const DEFAULT_SUBJECT_CATALOG: Array<{
  id: string;
  subjectCode: string;
  subjectName: string;
  learningArea: string;
  hoursPerWeek: number;
  totalSemesterHours: number;
}> = [
  { id: 'subj_th01', subjectCode: 'ท101', subjectName: 'ภาษาไทยพื้นฐาน', learningArea: 'ภาษาไทย', hoursPerWeek: 4, totalSemesterHours: 80 },
  { id: 'subj_ma01', subjectCode: 'ค101', subjectName: 'คณิตศาสตร์พื้นฐาน', learningArea: 'คณิตศาสตร์', hoursPerWeek: 4, totalSemesterHours: 80 },
  { id: 'subj_sc01', subjectCode: 'ว101', subjectName: 'วิทยาศาสตร์และเทคโนโลยี', learningArea: 'วิทยาศาสตร์และเทคโนโลยี', hoursPerWeek: 3, totalSemesterHours: 60 },
  { id: 'subj_so01', subjectCode: 'ส101', subjectName: 'สังคมศึกษา ศาสนา และวัฒนธรรม', learningArea: 'สังคมศึกษา ศาสนา และวัฒนธรรม', hoursPerWeek: 2, totalSemesterHours: 40 },
  { id: 'subj_en01', subjectCode: 'อ101', subjectName: 'ภาษาอังกฤษเพื่อการสื่อสาร', learningArea: 'ภาษาต่างประเทศ', hoursPerWeek: 3, totalSemesterHours: 60 },
  { id: 'subj_pe01', subjectCode: 'พ101', subjectName: 'สุขศึกษาและพลศึกษา', learningArea: 'สุขศึกษาและพลศึกษา', hoursPerWeek: 2, totalSemesterHours: 40 },
  { id: 'subj_ar01', subjectCode: 'ศ101', subjectName: 'ทัศนศิลป์และดนตรี', learningArea: 'ศิลปะ', hoursPerWeek: 1, totalSemesterHours: 20 },
  { id: 'subj_hr01', subjectCode: 'ก101', subjectName: 'แนะแนวและกิจกรรมพัฒนาผู้เรียน', learningArea: 'กิจกรรมพัฒนาผู้เรียน', hoursPerWeek: 1, totalSemesterHours: 20 },
];

export async function seedDefaultAcademicStructure(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  classrooms: string[];
  semesterCode: string;
  existingPeriodsCount: number;
  existingSubjectsCount: number;
  existingSlotsCount: number;
}): Promise<{ periodsCreated: number; subjectsCreated: number; slotsCreated: number }> {
  const { user, actorName, actorRole, classrooms, semesterCode } = params;
  const safeSemester = BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode)
    ? semesterCode
    : CURRENT_SEMESTER_CODE;

  let periodsCreated = 0;
  let subjectsCreated = 0;
  let slotsCreated = 0;

  try {
    const batch = writeBatch(db);

    if (params.existingPeriodsCount === 0) {
      for (const p of DEFAULT_PERIOD_PRESETS) {
        batch.set(doc(db, 'periodConfigs', `period_${p.periodNumber}`), {
          schoolId: SCHOOL_ID,
          periodNumber: p.periodNumber,
          label: p.label,
          startTime: p.startTime,
          endTime: p.endTime,
          active: true,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        periodsCreated += 1;
      }
    }

    if (params.existingSubjectsCount === 0) {
      for (const s of DEFAULT_SUBJECT_CATALOG) {
        batch.set(doc(db, 'subjects', s.id), {
          schoolId: SCHOOL_ID,
          subjectCode: s.subjectCode,
          subjectName: s.subjectName,
          learningArea: s.learningArea,
          hoursPerWeek: s.hoursPerWeek,
          totalSemesterHours: s.totalSemesterHours,
          active: true,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        subjectsCreated += 1;
      }
    }

    await batch.commit();

    if (params.existingSlotsCount === 0 && classrooms.length > 0) {
      const targetRooms = classrooms.slice(0, 6);
      const slotOps: Array<{ id: string; payload: Record<string, unknown> }> = [];
      for (let rIdx = 0; rIdx < targetRooms.length; rIdx += 1) {
        const room = targetRooms[rIdx];
        for (let day = 1; day <= 5; day += 1) {
          for (let period = 1; period <= 6; period += 1) {
            const subj = DEFAULT_SUBJECT_CATALOG[(day + period + rIdx) % DEFAULT_SUBJECT_CATALOG.length];
            const slotId = makeSafeId('slot', `${safeSemester}_${rIdx}_d${day}_p${period}`);
            slotOps.push({
              id: slotId,
              payload: {
                schoolId: SCHOOL_ID,
                semesterCode: safeSemester,
                dayOfWeek: day,
                periodNumber: period,
                classroom: clampStr(room, BLUEPRINT_LIMITS.MAX_ROOM),
                subjectId: subj.id,
                subjectCode: subj.subjectCode,
                subjectName: subj.subjectName,
                teacherUid: user.uid,
                teacherName: clampStr(actorName || 'ครูประจำวิชา', BLUEPRINT_LIMITS.MAX_NAME),
                roomNote: `ห้องเรียน ${room}`,
                isElective: false,
                studentIds: [],
                active: true,
                ownerId: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            });
          }
        }
      }

      for (let i = 0; i < slotOps.length; i += 180) {
        const chunk = slotOps.slice(i, i + 180);
        const slotBatch = writeBatch(db);
        for (const item of chunk) {
          slotBatch.set(doc(db, 'timetableSlots', item.id), item.payload);
          slotsCreated += 1;
        }
        await slotBatch.commit();
      }
    }

    await logAuditEvent({
      actorUser: user,
      actorName,
      actorRole,
      actionType: 'academic_setup',
      summary: `จัดเตรียมข้อมูลตั้งต้นวิชาการ: ${periodsCreated} คาบ, ${subjectsCreated} รายวิชา, ${slotsCreated} ช่องตารางสอน`,
      targetLabel: safeSemester,
    });

    return { periodsCreated, subjectsCreated, slotsCreated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'academic/seedDefault');
  }
}

// ---------- Classroom Period Check-In Operations ----------

export async function saveClassPeriodAttendance(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  dateKey: string;
  slot: TimetableSlot;
  enrolledStudents: Student[];
  draftStatuses: Record<string, { status: AttendanceStatus; note: string }>;
  flagpoleMap: Map<string, AttendanceRecord>;
  existingSession?: ClassAttendanceSession;
  existingPeriodRecords: ClassAttendanceRecord[];
  teachingNote: string;
  isSubstitute: boolean;
}): Promise<{
  sessionId: string;
  truancyFlagCount: number;
  absentCount: number;
}> {
  const {
    user,
    actorName,
    actorRole,
    dateKey,
    slot,
    enrolledStudents,
    draftStatuses,
    flagpoleMap,
    existingSession,
    existingPeriodRecords,
    teachingNote,
    isSubstitute,
  } = params;

  if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey)) {
    throw new Error('รูปแบบวันที่ไม่ถูกต้อง');
  }
  const lockCheck = isPeriodEditLockedForRole(dateKey, actorRole);
  if (lockCheck.locked) {
    throw new Error(
      `คาบเรียนวันที่ ${formatThaiShortDate(dateKey)} เกินกำหนดแก้ไขย้อนหลัง 7 วันแล้ว กรุณาแจ้งฝ่ายวิชาการหรือผู้ดูแลระบบ`
    );
  }

  const safeActorName = clampStr(actorName || 'ครูผู้สอน', BLUEPRINT_LIMITS.MAX_NAME);
  const safeTeachingNote = clampStr(teachingNote || '', BLUEPRINT_LIMITS.MAX_NOTE);
  const sessionId = makeSessionId(dateKey, slot.periodNumber, slot.id);
  const monthKey = dateKey.slice(0, 7);
  const dayOfWeek = getDayOfWeekFromDateKey(dateKey);

  let presentCount = 0;
  let lateCount = 0;
  let leaveCount = 0;
  let absentCount = 0;
  let truancyFlagCount = 0;

  const existingRecByStudent = new Map<string, ClassAttendanceRecord>();
  for (const r of existingPeriodRecords) {
    if (r.sessionId === sessionId) {
      existingRecByStudent.set(r.studentId, r);
    }
  }

  const sessionRef = doc(db, 'classAttendanceSessions', sessionId);
  const batch = writeBatch(db);

  const recordsToWrite: Array<{
    student: Student;
    status: AttendanceStatus;
    note: string;
    flagpoleStatus: AttendanceStatus;
    isTruantSuspect: boolean;
    existing?: ClassAttendanceRecord;
  }> = [];

  for (const stu of enrolledStudents) {
    const draft = draftStatuses[stu.id];
    const flagpoleRec = flagpoleMap.get(stu.id);
    const flagpoleStatus: AttendanceStatus = flagpoleRec ? flagpoleRec.status : 'present';
    const status: AttendanceStatus = draft ? draft.status : 'present';
    const note = clampStr(draft?.note || '', BLUEPRINT_LIMITS.MAX_NOTE);

    if (status === 'present') presentCount += 1;
    else if (status === 'late') lateCount += 1;
    else if (status === 'leave') leaveCount += 1;
    else if (status === 'absent') absentCount += 1;

    const isTruantSuspect =
      status === 'absent' && (flagpoleStatus === 'present' || flagpoleStatus === 'late');
    if (isTruantSuspect) truancyFlagCount += 1;

    const existingRec = existingRecByStudent.get(stu.id);
    // Persist deviations, notes, truancy suspects, or any student who previously had an explicit record
    if (status !== 'present' || note.length > 0 || existingRec) {
      recordsToWrite.push({
        student: stu,
        status,
        note,
        flagpoleStatus,
        isTruantSuspect,
        existing: existingRec,
      });
    }
  }

  const sessionSnap = await getDoc(sessionRef);
  if (sessionSnap.exists()) {
    batch.update(sessionRef, {
      recordedByUid: user.uid,
      recordedByName: safeActorName,
      isSubstitute,
      isCancelled: false,
      cancelReason: '',
      teachingNote: safeTeachingNote,
      totalStudents: enrolledStudents.length,
      presentCount,
      lateCount,
      leaveCount,
      absentCount,
      truancyFlagCount,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(sessionRef, {
      schoolId: SCHOOL_ID,
      dateKey,
      monthKey,
      semesterCode: slot.semesterCode,
      dayOfWeek,
      periodNumber: slot.periodNumber,
      slotId: slot.id,
      classroom: slot.classroom,
      subjectId: slot.subjectId,
      subjectCode: slot.subjectCode,
      subjectName: slot.subjectName,
      assignedTeacherUid: slot.teacherUid || '',
      assignedTeacherName: slot.teacherName || safeActorName,
      recordedByUid: user.uid,
      recordedByName: safeActorName,
      isSubstitute,
      isCancelled: false,
      cancelReason: '',
      teachingNote: safeTeachingNote,
      totalStudents: enrolledStudents.length,
      presentCount,
      lateCount,
      leaveCount,
      absentCount,
      truancyFlagCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const item of recordsToWrite) {
    const recId = makeClassRecordId(sessionId, item.student.id);
    const recRef = doc(db, 'classAttendanceRecords', recId);
    if (item.existing) {
      batch.update(recRef, {
        status: item.status,
        note: item.note,
        flagpoleStatus: item.flagpoleStatus,
        isTruantSuspect: item.isTruantSuspect,
        recordedByUid: user.uid,
        recordedByName: safeActorName,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(recRef, {
        schoolId: SCHOOL_ID,
        sessionId,
        dateKey,
        monthKey,
        semesterCode: slot.semesterCode,
        periodNumber: slot.periodNumber,
        slotId: slot.id,
        subjectId: slot.subjectId,
        subjectCode: slot.subjectCode,
        subjectName: slot.subjectName,
        studentId: item.student.id,
        studentCode: clampStr(item.student.studentCode, BLUEPRINT_LIMITS.MAX_CODE),
        studentName: clampStr(item.student.fullName, BLUEPRINT_LIMITS.MAX_NAME),
        classroom: clampStr(item.student.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
        status: item.status,
        note: item.note,
        flagpoleStatus: item.flagpoleStatus,
        isTruantSuspect: item.isTruantSuspect,
        recordedByUid: user.uid,
        recordedByName: safeActorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    if (existingSession || lockCheck.daysAgo > 0) {
      await logAuditEvent({
        actorUser: user,
        actorName: safeActorName,
        actorRole,
        actionType: 'class_attendance_edit',
        summary: `${existingSession ? 'แก้ไข' : 'บันทึก'}เช็คชื่อคาบที่ ${slot.periodNumber} (${slot.subjectCode} ${slot.classroom}) วันที่ ${formatThaiShortDate(dateKey)} · มา ${presentCount}, สาย ${lateCount}, ลา ${leaveCount}, ขาด ${absentCount}${truancyFlagCount > 0 ? ` (สงสัยหนีเรียน ${truancyFlagCount})` : ''}${isSubstitute ? ' [สอนแทน]' : ''}`,
        targetLabel: `${slot.classroom} · คาบ ${slot.periodNumber}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classAttendanceSessions/${sessionId}`);
  }

  return { sessionId, truancyFlagCount, absentCount };
}

export async function togglePeriodCancelled(params: {
  user: User;
  actorName: string;
  actorRole: UserRole;
  dateKey: string;
  slot: TimetableSlot;
  enrolledCount: number;
  isCancelled: boolean;
  cancelReason: string;
}): Promise<void> {
  const { user, actorName, actorRole, dateKey, slot, enrolledCount, isCancelled, cancelReason } = params;
  const sessionId = makeSessionId(dateKey, slot.periodNumber, slot.id);
  const ref = doc(db, 'classAttendanceSessions', sessionId);
  const safeReason = clampStr(cancelReason || 'กิจกรรมโรงเรียน / งดการสอน', 160);
  const safeActor = clampStr(actorName || 'ครูผู้สอน', BLUEPRINT_LIMITS.MAX_NAME);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        recordedByUid: user.uid,
        recordedByName: safeActor,
        isCancelled,
        cancelReason: isCancelled ? safeReason : '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolId: SCHOOL_ID,
        dateKey,
        monthKey: dateKey.slice(0, 7),
        semesterCode: slot.semesterCode,
        dayOfWeek: getDayOfWeekFromDateKey(dateKey),
        periodNumber: slot.periodNumber,
        slotId: slot.id,
        classroom: slot.classroom,
        subjectId: slot.subjectId,
        subjectCode: slot.subjectCode,
        subjectName: slot.subjectName,
        assignedTeacherUid: slot.teacherUid || '',
        assignedTeacherName: slot.teacherName || safeActor,
        recordedByUid: user.uid,
        recordedByName: safeActor,
        isSubstitute: false,
        isCancelled,
        cancelReason: isCancelled ? safeReason : '',
        teachingNote: '',
        totalStudents: enrolledCount,
        presentCount: 0,
        lateCount: 0,
        leaveCount: 0,
        absentCount: 0,
        truancyFlagCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logAuditEvent({
      actorUser: user,
      actorName: safeActor,
      actorRole,
      actionType: 'class_attendance_edit',
      summary: isCancelled
        ? `งดการสอน/กิจกรรม คาบ ${slot.periodNumber} ห้อง ${slot.classroom} (${slot.subjectName}) วันที่ ${formatThaiShortDate(dateKey)}: ${safeReason}`
        : `เปิดสอนปกติ คาบ ${slot.periodNumber} ห้อง ${slot.classroom} วันที่ ${formatThaiShortDate(dateKey)}`,
      targetLabel: `${slot.classroom} · คาบ ${slot.periodNumber}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classAttendanceSessions/${sessionId}`);
  }
}

export async function sendTruancyTelegramAlert(params: {
  user: User;
  senderName: string;
  dateKey: string;
  student: Student;
  absentPeriods: Array<{ periodNumber: number; subjectName: string }>;
  flagpoleStatus: AttendanceStatus;
  telegramGroup?: TelegramGroupConfig;
}): Promise<{
  ok: boolean;
  telegramSent: boolean;
  telegramText: string;
  error?: string;
}> {
  const { user, senderName, dateKey, student, absentPeriods, flagpoleStatus } = params;
  const periodSummary = [...absentPeriods]
    .sort((a, b) => a.periodNumber - b.periodNumber)
    .map((p) => `คาบ ${p.periodNumber} (${p.subjectName})`)
    .join(', ');

  const flagpoleText = STATUS_META[flagpoleStatus].shortLabel;
  const lineText = formatLineTruancyAlertMessage({
    dateKey,
    student,
    absentPeriods,
    flagpoleStatus,
    senderName,
  });

  const notifId = makeSafeId('truancy', `${dateKey}_${student.id}`);
  const notifRef = doc(db, 'parentNotifications', notifId);
  const shortMsg = clampStr(
    `ติดตามเข้าเรียน (${student.classroom}): ${student.fullName} หน้าเสาธง "${flagpoleText}" แต่ไม่เข้าเรียน ${periodSummary}`,
    BLUEPRINT_LIMITS.MAX_MESSAGE
  );

  try {
    const existing = await getDoc(notifRef);
    if (!existing.exists()) {
      await setDoc(notifRef, {
        schoolId: SCHOOL_ID,
        dateKey,
        studentId: student.id,
        studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.MAX_NAME),
        classroom: clampStr(student.classroom, BLUEPRINT_LIMITS.MAX_ROOM),
        parentName: clampStr(student.parentName, BLUEPRINT_LIMITS.MAX_NAME),
        status: 'absent',
        message: shortMsg,
        channel: 'app',
        telegramGroupTitle: '',
        telegramDispatchStatus: 'not_applicable',
        telegramMessageId: '',
        deliveryStatus: 'sent',
        parentReply: '',
        acknowledgedAtIso: '',
        sentByUid: user.uid,
        sentByName: clampStr(senderName || 'ครูผู้ติดตาม', BLUEPRINT_LIMITS.MAX_NAME),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `parentNotifications/${notifId}`);
  }

  return { ok: true, telegramSent: false, telegramText: lineText };
}
