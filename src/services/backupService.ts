import * as XLSX from 'xlsx';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  AttendanceDay,
  AttendanceRecord,
  BehaviorIndicator,
  BehaviorRecord,
  BLUEPRINT_LIMITS,
  ClassAttendanceRecord,
  ClassAttendanceSession,
  ClassroomEntity,
  ParentNotification,
  PdpaConsentRecord,
  PeriodConfig,
  SCHOOL_ID,
  SchoolSettings,
  Student,
  SubjectEntity,
  TimetableSlot,
  UserRole,
} from '../types/attendance';
import { sanitizeSpreadsheetRows } from '../utils/sanitize';
import { logAuditEvent } from './attendanceService';

export interface BackupCollectionsPayload {
  schoolSettings: Array<Record<string, unknown>>;
  classrooms: Array<Record<string, unknown>>;
  subjects: Array<Record<string, unknown>>;
  periodConfigs: Array<Record<string, unknown>>;
  timetableSlots: Array<Record<string, unknown>>;
  students: Array<Record<string, unknown>>;
  studentPrivateContacts: Array<Record<string, unknown>>;
  pdpaConsents: Array<Record<string, unknown>>;
  behaviorIndicators: Array<Record<string, unknown>>;
  behaviorRecords: Array<Record<string, unknown>>;
  attendanceDays: Array<Record<string, unknown>>;
  attendanceRecords: Array<Record<string, unknown>>;
  parentNotifications: Array<Record<string, unknown>>;
  classAttendanceSessions: Array<Record<string, unknown>>;
  classAttendanceRecords: Array<Record<string, unknown>>;
}

export interface SystemBackupFile {
  format: 'dhammakhosit-backup-v1';
  schoolId: 'dhammakhosit';
  exportedAtIso: string;
  exportedByUid: string;
  exportedByName: string;
  semesterCode: string;
  includePrivateContacts: boolean;
  checksumSha256: string;
  counts: Record<keyof BackupCollectionsPayload, number>;
  collections: BackupCollectionsPayload;
}

export interface VerifiedBackupPreview {
  file: SystemBackupFile;
  totalDocuments: number;
}

function serializeFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object') {
    if ('toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return { __ts: (val as { toDate: () => Date }).toDate().toISOString() };
    }
    if ('seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
      const secs = (val as { seconds: number }).seconds;
      return { __ts: new Date(secs * 1000).toISOString() };
    }
    if (Array.isArray(val)) {
      return val.map(serializeFirestoreValue);
    }
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      out[k] = serializeFirestoreValue((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function clampStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

export async function exportFullSystemBackupJson(params: {
  adminUser: User;
  adminName: string;
  semesterCode: string;
  includePrivateContacts: boolean;
}): Promise<{ fileName: string; totalDocuments: number; checksumSha256: string }> {
  const { adminUser, adminName, semesterCode, includePrivateContacts } = params;

  const fetchCollection = async (name: string): Promise<Array<Record<string, unknown>>> => {
    const snap = await getDocs(query(collection(db, name), where('schoolId', '==', SCHOOL_ID)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(serializeFirestoreValue(d.data()) as Record<string, unknown>),
    }));
  };

  const [
    schoolSettings,
    classrooms,
    subjects,
    periodConfigs,
    timetableSlots,
    students,
    pdpaConsents,
    behaviorIndicators,
    behaviorRecords,
    attendanceDays,
    attendanceRecords,
    parentNotifications,
    classAttendanceSessions,
    classAttendanceRecords,
  ] = await Promise.all([
    fetchCollection('schoolSettings'),
    fetchCollection('classrooms'),
    fetchCollection('subjects'),
    fetchCollection('periodConfigs'),
    fetchCollection('timetableSlots'),
    fetchCollection('students'),
    fetchCollection('pdpaConsents'),
    fetchCollection('behaviorIndicators'),
    fetchCollection('behaviorRecords'),
    fetchCollection('attendanceDays'),
    fetchCollection('attendanceRecords'),
    fetchCollection('parentNotifications'),
    fetchCollection('classAttendanceSessions'),
    fetchCollection('classAttendanceRecords'),
  ]);

  const studentPrivateContacts: Array<Record<string, unknown>> = [];
  if (includePrivateContacts) {
    for (let i = 0; i < students.length; i += 25) {
      const chunk = students.slice(i, i + 25);
      const snaps = await Promise.all(
        chunk.map(async (stu) => {
          const sid = String(stu.id || '');
          if (!sid) return null;
          const snap = await getDoc(doc(db, 'students', sid, 'private', 'contact'));
          if (!snap.exists()) return null;
          return {
            studentId: sid,
            ...(serializeFirestoreValue(snap.data()) as Record<string, unknown>),
          };
        })
      );
      for (const item of snaps) {
        if (item) studentPrivateContacts.push(item);
      }
    }
  }

  const collections: BackupCollectionsPayload = {
    schoolSettings,
    classrooms,
    subjects,
    periodConfigs,
    timetableSlots,
    students,
    studentPrivateContacts,
    pdpaConsents,
    behaviorIndicators,
    behaviorRecords,
    attendanceDays,
    attendanceRecords,
    parentNotifications,
    classAttendanceSessions,
    classAttendanceRecords,
  };

  const counts = {
    schoolSettings: schoolSettings.length,
    classrooms: classrooms.length,
    subjects: subjects.length,
    periodConfigs: periodConfigs.length,
    timetableSlots: timetableSlots.length,
    students: students.length,
    studentPrivateContacts: studentPrivateContacts.length,
    pdpaConsents: pdpaConsents.length,
    behaviorIndicators: behaviorIndicators.length,
    behaviorRecords: behaviorRecords.length,
    attendanceDays: attendanceDays.length,
    attendanceRecords: attendanceRecords.length,
    parentNotifications: parentNotifications.length,
    classAttendanceSessions: classAttendanceSessions.length,
    classAttendanceRecords: classAttendanceRecords.length,
  };

  const canonical = JSON.stringify(collections);
  const checksumSha256 = await computeSha256Hex(canonical);
  const exportedAtIso = new Date().toISOString();

  const backupFile: SystemBackupFile = {
    format: 'dhammakhosit-backup-v1',
    schoolId: SCHOOL_ID,
    exportedAtIso,
    exportedByUid: adminUser.uid,
    exportedByName: clampStr(adminName, BLUEPRINT_LIMITS.MAX_NAME) || 'Admin',
    semesterCode,
    includePrivateContacts,
    checksumSha256,
    counts,
    collections,
  };

  const jsonString = JSON.stringify(backupFile, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const datePart = exportedAtIso.slice(0, 10);
  const fileName = `dhammakhosit-backup-${semesterCode}-${datePart}${
    includePrivateContacts ? '-full-pii' : '-core'
  }.json`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  const totalDocuments = Object.values(counts).reduce((sum, n) => sum + n, 0);

  await logAuditEvent({
    actorUser: adminUser,
    actorName: adminName,
    actorRole: 'admin',
    actionType: 'system_backup',
    summary: `สำรองข้อมูลระบบทั้งหมด (${totalDocuments} เอกสาร${
      includePrivateContacts ? ' · รวมเบอร์ติดต่อผู้ปกครอง' : ' · ไม่รวมเบอร์ติดต่อ PII'
    }) · SHA-256 ${checksumSha256.slice(0, 12)}...`,
    targetLabel: fileName.slice(0, 120),
  });

  return { fileName, totalDocuments, checksumSha256 };
}

export async function verifyBackupJsonFile(rawText: string): Promise<VerifiedBackupPreview> {
  if (rawText.length > 25 * 1024 * 1024) {
    throw new Error('ไฟล์สำรองข้อมูลมีขนาดใหญ่เกิน 25 MB');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('ไม่สามารถอ่านไฟล์ JSON ได้ กรุณาตรวจสอบว่าเป็นไฟล์สำรองของระบบ');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('โครงสร้างไฟล์สำรองข้อมูลไม่ถูกต้อง');
  }

  const candidate = parsed as Partial<SystemBackupFile>;
  if (candidate.format !== 'dhammakhosit-backup-v1' || candidate.schoolId !== SCHOOL_ID) {
    throw new Error('ไฟล์นี้ไม่ใช่ไฟล์สำรองข้อมูลของโรงเรียนธรรมโฆสิต (dhammakhosit-backup-v1)');
  }
  if (!candidate.collections || typeof candidate.collections !== 'object') {
    throw new Error('ไม่พบข้อมูลคอลเลกชันภายในไฟล์สำรอง');
  }
  if (typeof candidate.checksumSha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(candidate.checksumSha256)) {
    throw new Error('ไม่พบลายเซ็นตรวจสอบความถูกต้อง (SHA-256 Checksum)');
  }

  const expectedCollections: BackupCollectionsPayload = {
    schoolSettings: Array.isArray(candidate.collections.schoolSettings) ? candidate.collections.schoolSettings : [],
    classrooms: Array.isArray(candidate.collections.classrooms) ? candidate.collections.classrooms : [],
    subjects: Array.isArray(candidate.collections.subjects) ? candidate.collections.subjects : [],
    periodConfigs: Array.isArray(candidate.collections.periodConfigs) ? candidate.collections.periodConfigs : [],
    timetableSlots: Array.isArray(candidate.collections.timetableSlots) ? candidate.collections.timetableSlots : [],
    students: Array.isArray(candidate.collections.students) ? candidate.collections.students : [],
    studentPrivateContacts: Array.isArray(candidate.collections.studentPrivateContacts)
      ? candidate.collections.studentPrivateContacts
      : [],
    pdpaConsents: Array.isArray(candidate.collections.pdpaConsents) ? candidate.collections.pdpaConsents : [],
    behaviorIndicators: Array.isArray(candidate.collections.behaviorIndicators)
      ? candidate.collections.behaviorIndicators
      : [],
    behaviorRecords: Array.isArray(candidate.collections.behaviorRecords) ? candidate.collections.behaviorRecords : [],
    attendanceDays: Array.isArray(candidate.collections.attendanceDays) ? candidate.collections.attendanceDays : [],
    attendanceRecords: Array.isArray(candidate.collections.attendanceRecords)
      ? candidate.collections.attendanceRecords
      : [],
    parentNotifications: Array.isArray(candidate.collections.parentNotifications)
      ? candidate.collections.parentNotifications
      : [],
    classAttendanceSessions: Array.isArray(candidate.collections.classAttendanceSessions)
      ? candidate.collections.classAttendanceSessions
      : [],
    classAttendanceRecords: Array.isArray(candidate.collections.classAttendanceRecords)
      ? candidate.collections.classAttendanceRecords
      : [],
  };

  const actualSha = await computeSha256Hex(JSON.stringify(expectedCollections));
  if (actualSha.toLowerCase() !== candidate.checksumSha256.toLowerCase()) {
    throw new Error('ไฟล์สำรองข้อมูลถูกแก้ไขหรือไม่สมบูรณ์ (SHA-256 Checksum ไม่ตรงกัน)');
  }

  const counts = {
    schoolSettings: expectedCollections.schoolSettings.length,
    classrooms: expectedCollections.classrooms.length,
    subjects: expectedCollections.subjects.length,
    periodConfigs: expectedCollections.periodConfigs.length,
    timetableSlots: expectedCollections.timetableSlots.length,
    students: expectedCollections.students.length,
    studentPrivateContacts: expectedCollections.studentPrivateContacts.length,
    pdpaConsents: expectedCollections.pdpaConsents.length,
    behaviorIndicators: expectedCollections.behaviorIndicators.length,
    behaviorRecords: expectedCollections.behaviorRecords.length,
    attendanceDays: expectedCollections.attendanceDays.length,
    attendanceRecords: expectedCollections.attendanceRecords.length,
    parentNotifications: expectedCollections.parentNotifications.length,
    classAttendanceSessions: expectedCollections.classAttendanceSessions.length,
    classAttendanceRecords: expectedCollections.classAttendanceRecords.length,
  };

  const totalDocuments = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return {
    file: {
      format: 'dhammakhosit-backup-v1',
      schoolId: SCHOOL_ID,
      exportedAtIso: String(candidate.exportedAtIso || ''),
      exportedByUid: String(candidate.exportedByUid || ''),
      exportedByName: String(candidate.exportedByName || 'Admin'),
      semesterCode: String(candidate.semesterCode || ''),
      includePrivateContacts: Boolean(candidate.includePrivateContacts),
      checksumSha256: actualSha,
      counts,
      collections: expectedCollections,
    },
    totalDocuments,
  };
}

export async function restoreSystemBackup(params: {
  adminUser: User;
  adminName: string;
  preview: VerifiedBackupPreview;
}): Promise<{ restoredCount: number }> {
  const { adminUser, adminName, preview } = params;
  const { collections } = preview.file;
  const safeAdminName = clampStr(adminName || 'ผู้ดูแลระบบ', BLUEPRINT_LIMITS.MAX_NAME);

  const loadExistingIds = async (colName: string): Promise<Set<string>> => {
    const snap = await getDocs(query(collection(db, colName), where('schoolId', '==', SCHOOL_ID)));
    return new Set(snap.docs.map((d) => d.id));
  };

  const restoreCollectionInOrder = async (
    colName: string,
    docs: Array<Record<string, unknown>>,
    buildPayload: (item: Record<string, unknown>, isExisting: boolean) => Record<string, unknown> | null
  ): Promise<number> => {
    if (docs.length === 0) return 0;
    const existingSet = await loadExistingIds(colName);
    let restored = 0;

    for (let i = 0; i < docs.length; i += 140) {
      const chunk = docs.slice(i, i + 140);
      const batch = writeBatch(db);
      let chunkOps = 0;

      for (const item of chunk) {
        const docId = clampStr(item.id, 128);
        if (!docId || !BLUEPRINT_LIMITS.ID_PATTERN.test(docId)) continue;
        const isExisting = existingSet.has(docId);
        const payload = buildPayload(item, isExisting);
        if (!payload) continue;

        const ref = doc(db, colName, docId);
        if (isExisting) {
          batch.update(ref, payload);
        } else {
          batch.set(ref, payload);
        }
        chunkOps += 1;
        restored += 1;
      }

      if (chunkOps > 0) {
        await batch.commit();
      }
    }
    return restored;
  };

  let restoredCount = 0;

  // 1. School Settings
  restoredCount += await restoreCollectionInOrder('schoolSettings', collections.schoolSettings, (item, isExisting) => {
    const sem = clampStr(item.currentSemesterCode, 16);
    if (!BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(sem)) return null;
    const archived = Array.isArray(item.archivedSemesters)
      ? item.archivedSemesters
          .map((s) => clampStr(s, 16))
          .filter((s) => BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(s))
          .slice(0, 24)
      : [];
    const baseScore = Math.max(50, Math.min(1000, Math.round(Number(item.behaviorBaseScore) || 100)));
    const execTitle = clampStr(item.executiveLineGroupTitle || 'กลุ่มผู้บริหาร/กิจการนักเรียน', 120);
    if (isExisting) {
      return {
        currentSemesterCode: sem,
        executiveLineGroupTitle: execTitle,
        behaviorBaseScore: baseScore,
        archivedSemesters: archived,
        updatedByUid: adminUser.uid,
        updatedByName: safeAdminName,
        updatedAt: serverTimestamp(),
      };
    }
    return {
      schoolId: SCHOOL_ID,
      currentSemesterCode: sem,
      executiveLineGroupTitle: execTitle,
      behaviorBaseScore: baseScore,
      archivedSemesters: archived,
      updatedByUid: adminUser.uid,
      updatedByName: safeAdminName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 2. Classrooms
  restoredCount += await restoreCollectionInOrder('classrooms', collections.classrooms, (item, isExisting) => {
    const gradeLevel = clampStr(item.gradeLevel, BLUEPRINT_LIMITS.MAX_GRADE_LEVEL);
    const roomNumber = clampStr(item.roomNumber, BLUEPRINT_LIMITS.MAX_ROOM_NUMBER);
    const displayName = clampStr(item.displayName, BLUEPRINT_LIMITS.MAX_ROOM);
    if (!gradeLevel || !roomNumber || displayName.length < 2) return null;
    const sortOrder = Math.max(0, Math.min(9999, Math.round(Number(item.sortOrder) || 0)));
    const active = item.active !== false;
    if (isExisting) {
      return { gradeLevel, roomNumber, displayName, sortOrder, active, updatedAt: serverTimestamp() };
    }
    return {
      schoolId: SCHOOL_ID,
      gradeLevel,
      roomNumber,
      displayName,
      sortOrder,
      active,
      ownerId: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 3. Subjects
  restoredCount += await restoreCollectionInOrder('subjects', collections.subjects, (item, isExisting) => {
    const subjectCode = clampStr(item.subjectCode, 24);
    const subjectName = clampStr(item.subjectName, 120);
    const learningArea = clampStr(item.learningArea || 'ทั่วไป', 60);
    if (!subjectCode || subjectName.length < 2) return null;
    const hoursPerWeek = Math.max(1, Math.min(20, Math.round(Number(item.hoursPerWeek) || 2)));
    const totalSemesterHours = Math.max(1, Math.min(400, Math.round(Number(item.totalSemesterHours) || 40)));
    const active = item.active !== false;
    if (isExisting) {
      return {
        subjectCode,
        subjectName,
        learningArea,
        hoursPerWeek,
        totalSemesterHours,
        active,
        updatedAt: serverTimestamp(),
      };
    }
    return {
      schoolId: SCHOOL_ID,
      subjectCode,
      subjectName,
      learningArea,
      hoursPerWeek,
      totalSemesterHours,
      active,
      ownerId: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 4. Period configs
  restoredCount += await restoreCollectionInOrder('periodConfigs', collections.periodConfigs, (item, isExisting) => {
    const periodNumber = Math.max(1, Math.min(12, Math.round(Number(item.periodNumber) || 1)));
    const label = clampStr(item.label || `คาบ ${periodNumber}`, 40);
    const startTime = clampStr(item.startTime || '08:30', 5);
    const endTime = clampStr(item.endTime || '09:20', 5);
    const active = item.active !== false;
    if (isExisting) {
      return { periodNumber, label, startTime, endTime, active, updatedAt: serverTimestamp() };
    }
    return {
      schoolId: SCHOOL_ID,
      periodNumber,
      label,
      startTime,
      endTime,
      active,
      ownerId: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 5. Behavior Indicators
  restoredCount += await restoreCollectionInOrder('behaviorIndicators', collections.behaviorIndicators, (item, isExisting) => {
    const code = clampStr(item.code, 20);
    const title = clampStr(item.title, 160);
    const category = clampStr(item.category || 'อื่นๆ', 40);
    const type = item.type === 'demerit' ? 'demerit' : 'merit';
    const points = Math.max(1, Math.min(100, Math.round(Number(item.points) || 5)));
    const description = clampStr(item.description || '', 300);
    const sortOrder = Math.max(0, Math.min(9999, Math.round(Number(item.sortOrder) || 50)));
    const active = item.active !== false;
    if (code.length < 2 || title.length < 2) return null;
    if (isExisting) {
      return { code, title, category, type, points, description, active, sortOrder, updatedAt: serverTimestamp() };
    }
    return {
      schoolId: SCHOOL_ID,
      code,
      title,
      category,
      type,
      points,
      description,
      active,
      sortOrder,
      ownerId: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 6. Students
  restoredCount += await restoreCollectionInOrder('students', collections.students, (item, isExisting) => {
    const studentCode = clampStr(item.studentCode, 20);
    const fullName = clampStr(item.fullName, 120);
    const classroom = clampStr(item.classroom, 24);
    const numberInRoom = Math.max(1, Math.min(200, Math.round(Number(item.numberInRoom) || 1)));
    const parentName = clampStr(item.parentName || 'ผู้ปกครอง', 120);
    const semesterCode = clampStr(item.semesterCode, 16);
    const active = item.active !== false;
    if (studentCode.length < 2 || fullName.length < 2 || classroom.length < 2 || !BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode)) {
      return null;
    }
    if (isExisting) {
      return { studentCode, fullName, classroom, numberInRoom, parentName, semesterCode, active, updatedAt: serverTimestamp() };
    }
    return {
      schoolId: SCHOOL_ID,
      studentCode,
      fullName,
      classroom,
      numberInRoom,
      parentName,
      semesterCode,
      active,
      ownerId: adminUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 7. Student private contacts (if included)
  if (collections.studentPrivateContacts.length > 0) {
    for (let i = 0; i < collections.studentPrivateContacts.length; i += 40) {
      const chunk = collections.studentPrivateContacts.slice(i, i + 40);
      const existsFlags = await Promise.all(
        chunk.map(async (item) => {
          const sid = clampStr(item.studentId, 128);
          if (!sid || !BLUEPRINT_LIMITS.ID_PATTERN.test(sid)) return { sid: '', exists: false };
          const snap = await getDoc(doc(db, 'students', sid, 'private', 'contact'));
          return { sid, exists: snap.exists() };
        })
      );
      const batch = writeBatch(db);
      let ops = 0;
      chunk.forEach((item, idx) => {
        const info = existsFlags[idx];
        if (!info || !info.sid) return;
        const ref = doc(db, 'students', info.sid, 'private', 'contact');
        const parentPhone = clampStr(item.parentPhone, BLUEPRINT_LIMITS.MAX_PHONE);
        const parentLineId = clampStr(item.parentLineId, BLUEPRINT_LIMITS.MAX_LINE_ID);
        if (info.exists) {
          batch.update(ref, { parentPhone, parentLineId, updatedAt: serverTimestamp() });
        } else {
          batch.set(ref, {
            schoolId: SCHOOL_ID,
            parentPhone,
            parentLineId,
            ownerId: adminUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        ops += 1;
        restoredCount += 1;
      });
      if (ops > 0) await batch.commit();
    }
  }

  // 8. PDPA Consents
  restoredCount += await restoreCollectionInOrder('pdpaConsents', collections.pdpaConsents, (item, isExisting) => {
    const studentId = clampStr(item.studentId || item.id, 128);
    const studentCode = clampStr(item.studentCode, 20);
    const studentName = clampStr(item.studentName, 120);
    const classroom = clampStr(item.classroom, 24);
    if (!studentId || studentCode.length < 2 || studentName.length < 2 || classroom.length < 2) return null;
    const consentStatus =
      item.consentStatus === 'consented' || item.consentStatus === 'declined' ? item.consentStatus : 'pending';
    const consentMethod =
      item.consentMethod === 'digital_parent' || item.consentMethod === 'verbal_verified'
        ? item.consentMethod
        : 'paper';
    const payloadCommon = {
      studentCode,
      studentName,
      classroom,
      consentStatus,
      allowAttendanceAlert: Boolean(item.allowAttendanceAlert),
      allowPhotoVerify: Boolean(item.allowPhotoVerify),
      allowAcademicAnalytics: Boolean(item.allowAcademicAnalytics),
      parentSignerName: clampStr(item.parentSignerName || '-', 120),
      consentMethod,
      consentDateKey: clampStr(item.consentDateKey || '', 16),
      note: clampStr(item.note || '', 300),
      recordedByUid: adminUser.uid,
      recordedByName: safeAdminName,
      updatedAt: serverTimestamp(),
    };
    if (isExisting) return payloadCommon;
    return {
      schoolId: SCHOOL_ID,
      studentId,
      ...payloadCommon,
      createdAt: serverTimestamp(),
    };
  });

  // 9. Timetable Slots
  restoredCount += await restoreCollectionInOrder('timetableSlots', collections.timetableSlots, (item, isExisting) => {
    const semesterCode = clampStr(item.semesterCode, 16);
    const classroom = clampStr(item.classroom, 24);
    const subjectId = clampStr(item.subjectId, 128);
    const subjectCode = clampStr(item.subjectCode, 24);
    const subjectName = clampStr(item.subjectName, 120);
    if (!BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode) || classroom.length < 2 || !subjectId || !subjectCode || subjectName.length < 2) {
      return null;
    }
    const common = {
      semesterCode,
      dayOfWeek: Math.max(1, Math.min(7, Math.round(Number(item.dayOfWeek) || 1))),
      periodNumber: Math.max(1, Math.min(12, Math.round(Number(item.periodNumber) || 1))),
      classroom,
      subjectId,
      subjectCode,
      subjectName,
      teacherUid: clampStr(item.teacherUid || adminUser.uid, 128),
      teacherName: clampStr(item.teacherName || safeAdminName, 120),
      roomNote: clampStr(item.roomNote || '', 80),
      isElective: Boolean(item.isElective),
      studentIds: Array.isArray(item.studentIds)
        ? item.studentIds.map((id) => clampStr(id, 128)).filter((id) => BLUEPRINT_LIMITS.ID_PATTERN.test(id)).slice(0, 100)
        : [],
      active: item.active !== false,
      updatedAt: serverTimestamp(),
    };
    if (isExisting) return common;
    return {
      schoolId: SCHOOL_ID,
      ...common,
      ownerId: adminUser.uid,
      createdAt: serverTimestamp(),
    };
  });

  // 10. Attendance Days
  restoredCount += await restoreCollectionInOrder('attendanceDays', collections.attendanceDays, (item, isExisting) => {
    const dateKey = clampStr(item.dateKey || item.id, 16);
    const semesterCode = clampStr(item.semesterCode, 16);
    if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey) || !BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode)) return null;
    const submittedRooms = Array.isArray(item.submittedRooms)
      ? item.submittedRooms.map((r) => clampStr(r, 24)).filter((r) => r.length >= 2).slice(0, 100)
      : [];
    const mutableFields = {
      totalStudents: Math.max(0, Math.min(5000, Math.round(Number(item.totalStudents) || 0))),
      presentCount: Math.max(0, Math.min(5000, Math.round(Number(item.presentCount) || 0))),
      lateCount: Math.max(0, Math.min(5000, Math.round(Number(item.lateCount) || 0))),
      leaveCount: Math.max(0, Math.min(5000, Math.round(Number(item.leaveCount) || 0))),
      absentCount: Math.max(0, Math.min(5000, Math.round(Number(item.absentCount) || 0))),
      submittedRooms,
      isHoliday: Boolean(item.isHoliday),
      holidayReason: clampStr(item.holidayReason || '', 160),
      updatedByUid: adminUser.uid,
      updatedByName: safeAdminName,
      updatedAt: serverTimestamp(),
    };
    if (isExisting) return mutableFields;
    return {
      schoolId: SCHOOL_ID,
      dateKey,
      monthKey: dateKey.slice(0, 7),
      semesterCode,
      weekNumber: Math.max(1, Math.min(30, Math.round(Number(item.weekNumber) || 1))),
      weekLabel: clampStr(item.weekLabel || 'สัปดาห์ที่ 1', 40),
      dayLabel: clampStr(item.dayLabel || dateKey, 40),
      ...mutableFields,
      createdAt: serverTimestamp(),
    };
  });

  // 11. Attendance Records
  restoredCount += await restoreCollectionInOrder('attendanceRecords', collections.attendanceRecords, (item, isExisting) => {
    const dateKey = clampStr(item.dateKey, 16);
    const semesterCode = clampStr(item.semesterCode, 16);
    const studentId = clampStr(item.studentId, 128);
    const studentCode = clampStr(item.studentCode, 20);
    const studentName = clampStr(item.studentName, 120);
    const classroom = clampStr(item.classroom, 24);
    if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey) || !BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode) || !studentId || studentCode.length < 2 || studentName.length < 2 || classroom.length < 2) {
      return null;
    }
    const status =
      item.status === 'late' || item.status === 'leave' || item.status === 'absent' ? item.status : 'present';
    const note = clampStr(item.note || '', 300);
    const facePhotoDataUrl = clampStr(item.facePhotoDataUrl || '', 120000);
    const faceVerified = Boolean(item.faceVerified);
    const verifiedAtIso = clampStr(item.verifiedAtIso || '', 40);
    const parentNotified = Boolean(item.parentNotified);
    if (isExisting) {
      return {
        status,
        note,
        facePhotoDataUrl,
        faceVerified,
        verifiedAtIso,
        parentNotified,
        recordedByUid: adminUser.uid,
        recordedByName: safeAdminName,
        updatedAt: serverTimestamp(),
      };
    }
    return {
      schoolId: SCHOOL_ID,
      dateKey,
      monthKey: dateKey.slice(0, 7),
      semesterCode,
      studentId,
      studentCode,
      studentName,
      classroom,
      status,
      note,
      facePhotoDataUrl,
      faceVerified,
      verifiedAtIso,
      recordedByUid: adminUser.uid,
      recordedByName: safeAdminName,
      parentNotified,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 12. Behavior Records
  restoredCount += await restoreCollectionInOrder('behaviorRecords', collections.behaviorRecords, (item, isExisting) => {
    const dateKey = clampStr(item.dateKey, 16);
    const semesterCode = clampStr(item.semesterCode, 16);
    const studentId = clampStr(item.studentId, 128);
    const studentCode = clampStr(item.studentCode, 20);
    const studentName = clampStr(item.studentName, 120);
    const classroom = clampStr(item.classroom, 24);
    const indicatorId = clampStr(item.indicatorId, 128);
    const indicatorTitle = clampStr(item.indicatorTitle, 160);
    if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey) || !BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode) || !studentId || !indicatorId || indicatorTitle.length < 2) {
      return null;
    }
    const type = item.type === 'demerit' ? 'demerit' : 'merit';
    const rawDelta = Math.round(Number(item.pointsDelta) || (type === 'merit' ? 5 : -5));
    const mag = Math.max(1, Math.min(100, Math.abs(rawDelta)));
    const pointsDelta = type === 'merit' ? mag : -mag;
    const note = clampStr(item.note || '', 300);
    if (isExisting) {
      return {
        note,
        pointsDelta,
        recordedByUid: adminUser.uid,
        recordedByName: safeAdminName,
        updatedAt: serverTimestamp(),
      };
    }
    return {
      schoolId: SCHOOL_ID,
      dateKey,
      monthKey: dateKey.slice(0, 7),
      semesterCode,
      studentId,
      studentCode,
      studentName,
      classroom,
      indicatorId,
      indicatorTitle,
      category: clampStr(item.category || 'อื่นๆ', 40),
      type,
      pointsDelta,
      note,
      recordedByUid: adminUser.uid,
      recordedByName: safeAdminName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  // 13. Class Attendance Sessions
  restoredCount += await restoreCollectionInOrder('classAttendanceSessions', collections.classAttendanceSessions, (item, isExisting) => {
    const dateKey = clampStr(item.dateKey, 16);
    const semesterCode = clampStr(item.semesterCode, 16);
    const slotId = clampStr(item.slotId, 128);
    const subjectId = clampStr(item.subjectId, 128);
    const classroom = clampStr(item.classroom, 24);
    const subjectCode = clampStr(item.subjectCode, 24);
    const subjectName = clampStr(item.subjectName, 120);
    if (!BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey) || !BLUEPRINT_LIMITS.SEMESTER_PATTERN.test(semesterCode) || !slotId || !subjectId || classroom.length < 2 || subjectName.length < 2) {
      return null;
    }
    const commonMutable = {
      recordedByUid: adminUser.uid,
      recordedByName: safeAdminName,
      isSubstitute: Boolean(item.isSubstitute),
      isCancelled: Boolean(item.isCancelled),
      cancelReason: clampStr(item.cancelReason || '', 160),
      teachingNote: clampStr(item.teachingNote || '', 300),
      totalStudents: Math.max(0, Math.min(500, Math.round(Number(item.totalStudents) || 0))),
      presentCount: Math.max(0, Math.min(500, Math.round(Number(item.presentCount) || 0))),
      lateCount: Math.max(0, Math.min(500, Math.round(Number(item.lateCount) || 0))),
      leaveCount: Math.max(0, Math.min(500, Math.round(Number(item.leaveCount) || 0))),
      absentCount: Math.max(0, Math.min(500, Math.round(Number(item.absentCount) || 0))),
      truancyFlagCount: Math.max(0, Math.min(500, Math.round(Number(item.truancyFlagCount) || 0))),
      updatedAt: serverTimestamp(),
    };
    if (isExisting) return commonMutable;
    return {
      schoolId: SCHOOL_ID,
      dateKey,
      monthKey: dateKey.slice(0, 7),
      semesterCode,
      dayOfWeek: Math.max(1, Math.min(7, Math.round(Number(item.dayOfWeek) || 1))),
      periodNumber: Math.max(1, Math.min(12, Math.round(Number(item.periodNumber) || 1))),
      slotId,
      classroom,
      subjectId,
      subjectCode,
      subjectName,
      assignedTeacherUid: clampStr(item.assignedTeacherUid || adminUser.uid, 128),
      assignedTeacherName: clampStr(item.assignedTeacherName || safeAdminName, 120),
      ...commonMutable,
      createdAt: serverTimestamp(),
    };
  });

  // 14. Class Attendance Records
  restoredCount += await restoreCollectionInOrder('classAttendanceRecords', collections.classAttendanceRecords, (item, isExisting) => {
    const sessionId = clampStr(item.sessionId, 128);
    const dateKey = clampStr(item.dateKey, 16);
    const semesterCode = clampStr(item.semesterCode, 16);
    const slotId = clampStr(item.slotId, 128);
    const subjectId = clampStr(item.subjectId, 128);
    const studentId = clampStr(item.studentId, 128);
    const studentCode = clampStr(item.studentCode, 20);
    const studentName = clampStr(item.studentName, 120);
    const classroom = clampStr(item.classroom, 24);
    const subjectCode = clampStr(item.subjectCode, 24);
    const subjectName = clampStr(item.subjectName, 120);
    if (!sessionId || !BLUEPRINT_LIMITS.DATE_PATTERN.test(dateKey) || !slotId || !subjectId || !studentId || studentName.length < 2 || classroom.length < 2) {
      return null;
    }
    const status =
      item.status === 'late' || item.status === 'leave' || item.status === 'absent' ? item.status : 'present';
    const flagpoleStatus =
      item.flagpoleStatus === 'late' || item.flagpoleStatus === 'leave' || item.flagpoleStatus === 'absent'
        ? item.flagpoleStatus
        : 'present';
    const mutableFields = {
      status,
      note: clampStr(item.note || '', 300),
      flagpoleStatus,
      isTruantSuspect: Boolean(item.isTruantSuspect),
      recordedByUid: adminUser.uid,
      recordedByName: safeAdminName,
      updatedAt: serverTimestamp(),
    };
    if (isExisting) return mutableFields;
    return {
      schoolId: SCHOOL_ID,
      sessionId,
      dateKey,
      monthKey: dateKey.slice(0, 7),
      semesterCode,
      periodNumber: Math.max(1, Math.min(12, Math.round(Number(item.periodNumber) || 1))),
      slotId,
      subjectId,
      subjectCode,
      subjectName,
      studentId,
      studentCode,
      studentName,
      classroom,
      ...mutableFields,
      createdAt: serverTimestamp(),
    };
  });

  await logAuditEvent({
    actorUser: adminUser,
    actorName: safeAdminName,
    actorRole: 'admin',
    actionType: 'system_backup',
    summary: `กู้คืนข้อมูลจากไฟล์สำรอง (จากภาคเรียน ${preview.file.semesterCode || '-'}) สำเร็จ ${restoredCount} เอกสาร · SHA-256 ${preview.file.checksumSha256.slice(0, 12)}...`,
    targetLabel: `${restoredCount} เอกสาร`,
  });

  return { restoredCount };
}

export async function exportStatisticalWorkbookExcel(params: {
  actorUser: User;
  actorName: string;
  actorRole: UserRole;
  semesterCode: string;
  students: Student[];
  classrooms: string[];
  attendanceDays: AttendanceDay[];
  behaviorRecords: BehaviorRecord[];
  pdpaConsents: PdpaConsentRecord[];
  baseScore: number;
}): Promise<string> {
  const {
    actorUser,
    actorName,
    actorRole,
    semesterCode,
    students,
    classrooms,
    attendanceDays,
    behaviorRecords,
    pdpaConsents,
    baseScore,
  } = params;

  const activeStudents = students.filter((s) => s.active);
  const consentByStudent = new Map<string, PdpaConsentRecord>(pdpaConsents.map((c) => [c.studentId, c]));
  const deltaByStudent = new Map<string, number>();
  for (const r of behaviorRecords) {
    if (r.semesterCode !== semesterCode) continue;
    deltaByStudent.set(r.studentId, (deltaByStudent.get(r.studentId) || 0) + r.pointsDelta);
  }

  const dailyRows = [...attendanceDays]
    .filter((d) => d.semesterCode === semesterCode)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((d) => {
      const rate = d.totalStudents > 0 ? Math.round((d.presentCount / d.totalStudents) * 1000) / 10 : 100;
      return {
        วันที่: d.dateKey,
        สัปดาห์: d.weekLabel,
        วันหยุด: d.isHoliday ? `หยุด (${d.holidayReason || '-'})` : 'วันเรียน',
        นักเรียนทั้งหมด: d.totalStudents,
        มาเรียน: d.presentCount,
        มาสาย: d.lateCount,
        ลา: d.leaveCount,
        ขาด: d.absentCount,
        ร้อยละการมาเรียน: `${rate}%`,
      };
    });

  const roomRows = classrooms.map((room) => {
    const roomStudents = activeStudents.filter((s) => s.classroom === room);
    const total = roomStudents.length;
    let consented = 0;
    let declined = 0;
    let pending = 0;
    let scoreSum = 0;

    for (const s of roomStudents) {
      const c = consentByStudent.get(s.id);
      if (c?.consentStatus === 'consented') consented += 1;
      else if (c?.consentStatus === 'declined') declined += 1;
      else pending += 1;

      scoreSum += baseScore + (deltaByStudent.get(s.id) || 0);
    }

    return {
      ห้องเรียน: room,
      นักเรียนปัจจุบัน: total,
      คะแนนพฤติกรรมเฉลี่ย: total > 0 ? Math.round((scoreSum / total) * 10) / 10 : baseScore,
      ยินยอมPDPA: consented,
      รอดำเนินการPDPA: pending,
      ไม่ยินยอมPDPA: declined,
      ร้อยละยินยอมPDPA: total > 0 ? `${Math.round((consented / total) * 100)}%` : '0%',
    };
  });

  const wb = XLSX.utils.book_new();
  const wsDaily = XLSX.utils.json_to_sheet(
    sanitizeSpreadsheetRows(
      dailyRows.length > 0
        ? dailyRows
        : ([{ หมายเหตุ: 'ยังไม่มีข้อมูลรายวันในภาคเรียนนี้' }] as Array<Record<string, unknown>>)
    )
  );
  const wsRooms = XLSX.utils.json_to_sheet(
    sanitizeSpreadsheetRows(
      roomRows.length > 0
        ? roomRows
        : ([{ หมายเหตุ: 'ยังไม่มีข้อมูลห้องเรียน' }] as Array<Record<string, unknown>>)
    )
  );
  XLSX.utils.book_append_sheet(wb, wsDaily, 'สรุปมาเรียนรายวัน');
  XLSX.utils.book_append_sheet(wb, wsRooms, 'สรุปห้องและPDPA');

  const todayStr = new Date().toISOString().slice(0, 10);
  const fileName = `รายงานสถิติโรงเรียนธรรมโฆสิต-${semesterCode}-${todayStr}.xlsx`;
  XLSX.writeFile(wb, fileName);

  await logAuditEvent({
    actorUser,
    actorName,
    actorRole,
    actionType: 'data_export',
    summary: `ส่งออกสมุดงานสถิติโรงเรียน Excel (ไม่รวมเบอร์ติดต่อ PII) ภาคเรียน ${semesterCode}`,
    targetLabel: fileName.slice(0, 120),
  });

  return fileName;
}
