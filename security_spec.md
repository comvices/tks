# Security Specification: ระบบเช็คชื่อหน้าเสาธง โรงเรียนธรรมโฆสิต

## 1. Data Invariants
1. **Verified Identity**: No write operation is allowed without `request.auth != null` and `request.auth.token.email_verified == true`.
2. **No Self-Assigned Privileges**: A user creating `users/{uid}` cannot assign `role: 'executive'` or write to `admins/{uid}` unless already an admin (or bootstrapped admin `phratchayawit.sri@gmail.com`).
3. **PII Isolation**: User email in `users/{uid}` is readable only by `owner` or `admin`. Parent phone/LINE IDs in `students/{studentId}/private/{docId}` are readable only by verified staff or admin, never via list queries.
4. **Master Gate & Relational Integrity**: An `AttendanceRecord` cannot exist without a valid existing `students/{studentId}` document and an atomic `attendanceDays/{dateKey}` document verified via `existsAfter()`.
5. **Terminal State Locking**: Once a `ParentNotification` reaches `deliveryStatus: 'acknowledged'`, non-admin users cannot revert or overwrite the notification payload.
6. **Temporal Integrity**: Every `createdAt` and `updatedAt` field must equal `request.time` (serverTimestamp).
7. **Shadow Field & Value Poisoning Prevention**: Every create enforces `hasAll` + `hasOnly` and every update enforces `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.
8. **Secure List Queries**: Every `allow list` rule enforces `resource.data` predicates (`schoolId == 'dhammakhosit'` or `uid == request.auth.uid`) with zero `get()`/`exists()` inside `allow list`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Create `attendanceRecords/2026-11-13_stu1` with `request.auth == null`.
2. **Unverified Email Spoof**: Admin email `phratchayawit.sri@gmail.com` with `email_verified: false` reading/writing `admins/uid`.
3. **Self-Assigned Privilege Escalation**: Teacher writes `users/{uid}` with `role: 'executive'` on create.
4. **Admin Registry Injection**: Non-admin teacher writes `admins/{uid}` to promote themselves.
5. **Shadow Ghost Field Injection**: Teacher creates `students/stu99` including undocumented ghost field `isVerified: true`.
6. **Identity Spoofing on Record**: Teacher A creates `attendanceRecords/2026-11-13_stu1` with `recordedByUid: 'teacher_B'`.
7. **Orphaned Attendance Record**: Teacher creates `attendanceRecords/2026-11-13_ghost` referencing non-existent `studentId: 'nonexistent_999'`.
8. **Client Timestamp Forgery**: Teacher creates `attendanceDays/2026-11-13` with forged client `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
9. **Resource Poisoning (1MB ID / Oversized Photo)**: Teacher creates `students/{1500_char_id}` or `facePhotoDataUrl` exceeding 120,000 bytes.
10. **PII Blanket Read**: Non-owner user attempts `get` on `users/other_user_uid`.
11. **Terminal Notification Reversal**: Non-admin updates a `parentNotifications/{id}` whose `deliveryStatus == 'acknowledged'` back to `'sent'`.
12. **Unscoped List Query**: Client queries `students` without `where('schoolId', '==', 'dhammakhosit')` or attempts `allow list` on `students/{studentId}/private`.
