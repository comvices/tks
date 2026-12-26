# Security Specification: ระบบเช็คชื่อหน้าเสาธงและรายวิชา โรงเรียนธรรมโฆสิต

## 1. Data Invariants
1. **Verified Staff Authentication**: All reads and writes require `request.auth != null` with `request.auth.token.firebase.sign_in_provider == 'password'` and either a provisioned active `users/{uid}` document (`active == true`) or an unlocked one-time `appStatus/bootstrap` initial admin setup.
2. **One-Time Bootstrap Locking**: The fallback privilege for `admin@user.dhammakhosit.ac.th` (`isActiveInitialBootstrap()`) is only active while `!exists(/databases/.../appStatus/bootstrap)` and `!hasUserDoc()`. Once `appStatus/bootstrap` is created (`initialized: true`), bootstrap elevation is permanently locked and cannot be re-used.
3. **No Self-Assigned Privileges**: A user cannot create `admins/{uid}` or set privileged roles (`admin`, `student_affairs`, `executive`) in `users/{uid}` unless executed by an existing Admin or during the single unlocked bootstrap transaction. Legacy self-updates on `users/{uid}` cannot overwrite `username`, `assignedRoom`, or `assignedRooms` when already set.
4. **Scoped PII & Audit Isolation**:
   - `users/{uid}` is readable only by `owner` or `admin`. Self-service `sessionEpoch` increment is strictly bounded (`existing <= incoming <= existing + 1`) with `role`, `username`, `assignedRooms`, and `active` locked.
   - `students/{studentId}/private/contact` (parent phone / LINE ID) allows `get` only for `admin`, `student_affairs`, or an active teacher (`advisor` / `subject_teacher`) who manages `students/{studentId}.classroom`, and explicitly denies all `list` queries.
   - `pdpaConsents/{studentId}` stores parental PDPA consent flags without contact PII; readable by provisioned school users, writable only by `admin`, `student_affairs`, or teachers managing `students/{studentId}.classroom`, and deletable only by `admin`.
   - `auditLogs/{logId}` restricts both `get` and `list` to `admin`, `student_affairs`, or `executive` within `schoolId == 'dhammakhosit'`; `executive` may only write `'data_export'` audit entries matching `actorUid == request.auth.uid`.
5. **Relational & Cross-Collection Integrity**:
   - `attendanceRecords` require an existing `students/{studentId}` in the matching `classroom` and an atomic `attendanceDays/{dateKey}` (`exists` or `existsAfter`).
   - `parentNotifications` require an existing `students/{studentId}` in the matching `classroom` and enforce terminal state locking once `deliveryStatus == 'acknowledged'`.
   - `behaviorRecords` require an existing `students/{studentId}` in the matching `classroom` and an active `behaviorIndicators/{indicatorId}` whose `type` and `category` match the record.
   - `classAttendanceSessions` require an existing `timetableSlots/{slotId}` whose `subjectId` and `classroom` match the session, plus an existing `subjects/{subjectId}`.
   - `classAttendanceRecords` require an existing `students/{studentId}` and a parent `classAttendanceSessions/{sessionId}` (`exists` or `existsAfter`) with matching `slotId`, `subjectId`, and `dateKey`.
   - `schoolSettings/dhammakhosit` allows only `admin` to lock or unlock `archivedSemesters` (`YYYY-[12]`, capped at 24 entries).
6. **Temporal Integrity**: Every `createdAt` and `updatedAt` field must equal `request.time` (`serverTimestamp`).
7. **Shadow Field, Array Bound & Value Poisoning Prevention**: Every create enforces `hasAll` + `hasOnly`; every update enforces `affectedKeys().hasOnly(...)`; array fields (`assignedRooms`, `assignedSubjects`, `submittedRooms`, `studentIds`, `archivedSemesters`) enforce size limits and element-level type/length checks.
8. **Hardened Express Server & Zero External Bot Relay**: All legacy `/api/telegram/*` endpoints, bot tokens, and `telegramGroups` Firestore collections have been completely removed. The Express server (`server.ts`) disables `x-powered-by`, trusts only the first proxy hop, caps JSON payloads at `64kb`, sets security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/*`), and returns structured `404` JSON responses for unknown `/api/*` paths.

## 2. Adversarial Security Test Cases (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Create `attendanceRecords/2026-11-13_stu1` with `request.auth == null`.
2. **Post-Bootstrap Privilege Replay**: Account with `email: 'admin@user.dhammakhosit.ac.th'` attempts to write `admins/uid` or `users/uid` after `appStatus/bootstrap` already exists and `!hasUserDoc()`.
3. **Self-Assigned Privileged Role**: Non-admin user writes `users/{uid}` with `role: 'executive'` or modifies `assignedRooms` during a self-update.
4. **Admin Registry Injection**: Non-admin teacher attempts to write `admins/{uid}` to elevate themselves.
5. **Shadow Ghost Field Injection**: Staff creates `students/stu99` with an undocumented field `isSuperStudent: true`.
6. **Identity Spoofing on Record**: Teacher A creates `attendanceRecords/2026-11-13_stu1` with `recordedByUid: 'teacher_B'`.
7. **Orphaned or Mismatched Relational Record**: Teacher creates `attendanceRecords`, `parentNotifications`, `behaviorRecords`, or `classAttendanceRecords` referencing a non-existent parent or mismatched `classroom`/`indicatorId`/`sessionId`.
8. **Client Timestamp Forgery**: Staff creates `attendanceDays/2026-11-13` with client `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
9. **Resource & Array Poisoning**: Staff submits oversized `docId` (>128 chars), `facePhotoDataUrl` (>120,000 bytes), or invalid elements inside `assignedSubjects` / `submittedRooms` / `archivedSemesters`.
10. **Cross-Room Private Contact Read**: Teacher assigned only to `ป.4/1` executes `get` on `students/{stu_in_p5_1}/private/contact`.
11. **Unauthorized Audit Log Enumeration**: Classroom teacher executes `list` on `auditLogs` (reserved for `admin`, `student_affairs`, and `executive`).
12. **Terminal Notification Reversal & Blanket Private List**: Non-admin reverts `parentNotifications/{id}` from `acknowledged` back to `sent`, or runs `list` on `students/{studentId}/private`.
13. **Non-Admin Semester Archive Mutation**: Non-admin staff attempts to modify `schoolSettings/dhammakhosit.archivedSemesters`.
14. **Cross-Classroom PDPA Consent Write**: Teacher assigned to `ป.4/1` writes `pdpaConsents/{stu_in_p5_1}`.
15. **Executive Audit Spoof**: Executive attempts to write a `role_change` audit entry instead of `data_export`.
16. **Privilege Escalation via Session Revocation**: Staff increments `sessionEpoch` while also changing `role` or `assignedRooms`.

