/**
 * Adversarial Security Rules Verification Suite
 * Validates that firestore.rules rejects unauthorized payloads across auth, PII,
 * relational integrity, and privilege escalation vectors.
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing.
 */

export const ADVERSARIAL_SECURITY_CASES = [
  {
    id: 1,
    name: 'Unauthenticated Write to AttendanceRecord',
    collection: 'attendanceRecords',
    operation: 'create',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Post-Bootstrap Initial Admin Replay After appStatus/bootstrap Exists',
    collection: 'admins',
    operation: 'create',
    auth: {
      uid: 'replay-uid',
      email: 'admin@user.dhammakhosit.ac.th',
      firebase: { sign_in_provider: 'password' },
    },
    precondition: 'appStatus/bootstrap exists == true',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Assigned Executive Role on User Creation',
    collection: 'users',
    operation: 'create',
    auth: {
      uid: 'teacher-1',
      email: 'teacher1@user.dhammakhosit.ac.th',
      firebase: { sign_in_provider: 'password' },
    },
    payload: { role: 'executive' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Non-Admin Writing Admin Registry',
    collection: 'admins',
    operation: 'create',
    auth: {
      uid: 'teacher-1',
      email: 'teacher1@user.dhammakhosit.ac.th',
      firebase: { sign_in_provider: 'password' },
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Ghost Field Injection on Student',
    collection: 'students',
    operation: 'create',
    payload: { isSuperStudent: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Identity Spoofing recordedByUid Mismatch',
    collection: 'attendanceRecords',
    operation: 'create',
    auth: {
      uid: 'teacher-1',
      email: 'teacher1@user.dhammakhosit.ac.th',
      firebase: { sign_in_provider: 'password' },
    },
    payload: { recordedByUid: 'teacher-other' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned AttendanceRecord or Cross-Classroom Notification Spoof',
    collection: 'parentNotifications',
    operation: 'create',
    payload: { studentId: 'stu_in_p5_1', classroom: 'ป.4/1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Forged Client Timestamp Instead of request.time',
    collection: 'attendanceDays',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID Poisoning & Oversized Face Photo Payload',
    collection: 'attendanceRecords',
    operation: 'create',
    docId: 'a'.repeat(200),
    payload: { facePhotoDataUrl: 'x'.repeat(130000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Cross-Classroom Private Contact PII Get',
    collection: 'students/stu_in_p5_1/private',
    docId: 'contact',
    operation: 'get',
    auth: {
      uid: 'advisor-p4-1',
      email: 'advisor41@user.dhammakhosit.ac.th',
      firebase: { sign_in_provider: 'password' },
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Audit Log Enumeration by Classroom Teacher',
    collection: 'auditLogs',
    operation: 'list',
    auth: {
      uid: 'advisor-p4-1',
      email: 'advisor41@user.dhammakhosit.ac.th',
      firebase: { sign_in_provider: 'password' },
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Terminal State Reversal & Blanket Private Subcollection List',
    collection: 'students/stu1/private',
    operation: 'list',
    auth: {
      uid: 'advisor-p4-1',
      email: 'advisor41@user.dhammakhosit.ac.th',
      firebase: { sign_in_provider: 'password' },
    },
    expected: 'PERMISSION_DENIED',
  },
] as const;

export const DIRTY_DOZEN_CASES = ADVERSARIAL_SECURITY_CASES;
