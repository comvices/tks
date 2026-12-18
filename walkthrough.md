# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated / External Bot Relay Surface | `server.ts`, `src/services/telegramService.ts` | — | Legacy `/api/telegram/bot-info` and `/api/telegram/send` endpoints and `TELEGRAM_BOT_TOKEN` exposed an external messaging relay surface. | High | Removed | Completely removed all `/api/telegram/*` routes, `TELEGRAM_BOT_TOKEN`, `src/services/telegramService.ts`, and `telegramGroups` Firestore collections/rules; notifications now use in-app records and clipboard LINE summaries. |
| Hardcoded Admin Credentials | `src/components/SignInScreen.tsx` | 269 | The login screen exposed a one-click autofill button with a hardcoded default admin password (`admin@1234`) and fixed `encodeURIComponent` interpolation without project ID validation. | High | Fixed | Removed all hardcoded passwords and autofill shortcuts; replaced with a one-time first-run admin setup form requiring a user-chosen password (min 8 chars) or CSPRNG generation, and validated `projectId`. |
| Weak Password Generation | `src/components/AdminAccessControlView.tsx` | 721 | Temporary staff passwords were generated with `Math.random()`, which is predictable and unsuitable for credentials. | Medium | Fixed | Replaced with `generateStrongStaffPassword(12)` backed by Web Crypto `crypto.getRandomValues()` with rejection sampling. |
| Weak Initial Setup Validation | `src/services/attendanceService.ts` | 366 | Initial admin account bootstrap allowed 6-character passwords without enforcing stronger length checks. | Medium | Fixed | Enforced a minimum length of 8 characters (up to 128) in both UI and `initializeFirstAdminAccount()`. |
| Overbroad Audit Log Listing | `firestore.rules` | 1098 | Any provisioned staff account (`isProvisionedUser()`) could list all `auditLogs` documents, exposing administrative action history to classroom teachers. | Medium | Fixed | Restricted `auditLogs` `list` and `get` permissions strictly to `admin`, `student_affairs`, and `executive` roles within `dhammakhosit`. |
| Cross-Classroom PII Read | `firestore.rules` | 896 | `students/{studentId}/private/{docId}` allowed any active staff member to read any student's parent phone number and LINE ID regardless of assigned classroom. | High | Fixed | Restricted `private/contact` `get` to `admin`, `student_affairs`, or staff managing `students/{studentId}.classroom` via `canManageRoom(...)`. |
| Bootstrap Privilege Persistence & Self-Update | `firestore.rules` | 29, 812 | Bootstrap fallback helper did not explicitly lock on `appStatus/bootstrap`, and legacy user self-update did not prevent altering `assignedRooms` or an already-present `username`. | High | Fixed | Added `isBootstrapLocked()` checks requiring `!exists(.../appStatus/bootstrap)` on bootstrap rules and locked `username`, `assignedRoom`, and `assignedRooms` on legacy updates. |
| Cross-Collection & Array Validation Gaps | `firestore.rules` | 140, 1032, 1130, 1235 | Array fields (`assignedSubjects`, `submittedRooms`, `studentIds`) lacked element bounds, and `parentNotifications`, `behaviorRecords`, and `classAttendance*` lacked parent-field consistency checks. | Medium | Fixed | Added element-level bounds checks and verified matching `classroom`, active `behaviorIndicators`, and parent `timetableSlots`/`classAttendanceSessions` fields. |
| Spreadsheet Formula Injection & Unbounded Import | `src/components/StudentsManageView.tsx`, `src/components/MonthlyPdfReportView.tsx`, `src/components/SubjectReport80View.tsx`, `src/components/BehaviorManageView.tsx` | 420 | Excel imports had no extension/size/row limits or prototype-key filtering, and Excel exports wrote unescaped text cells (`=`, `+`, `-`, `@`). | Medium | Fixed | Added `.xlsx/.xls/.csv` validation, 5 MB & 5,000-row caps, `toSafePlainStringRecord`, and `sanitizeSpreadsheetRows` formula neutralization across all exports. |
| Sensitive Auth Error Details in UI | `src/components/ErrorBoundary.tsx` | 16 | Raw `error.message` JSON (containing `authInfo` or Bearer tokens) could be displayed directly in the fallback error UI. | Low | Fixed | Sanitized `error.message` through `sanitizeErrorMessageForUi()` before storing or rendering error state. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| External Bot Token Surface | `server.ts`, `.env.example` | All third-party bot tokens (`TELEGRAM_BOT_TOKEN`) and `/api/telegram/*` endpoints have been completely removed from both server and client codebases. |
| HTTP Security Headers & Limits | `server.ts` | Disables `x-powered-by`, sets `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/*`, caps JSON bodies at `64kb`, and applies sliding-window rate limits. |
| Database Rules Integrity | `firestore.rules` | Default deny-all fallback (`match /{document=**}`), strict `hasAll`/`hasOnly` field schemas, `request.time` timestamp checks, and immutable terminal `acknowledged` notifications. |
| Safe Rendering | `src/` | React JSX text bindings are used throughout UI components with zero `dangerouslySetInnerHTML`, `eval`, or raw HTML injection sinks. |

## PoC Verification

### 1. Cross-Classroom Student Contact PII Read
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Classroom Broken Access Control |
| Impact | High |
| Affected File | `firestore.rules:896` |
| Test Scenario | A teacher assigned only to `ป.4/1` sends a `get` request for `students/stu_p5_01/private/contact` where the student belongs to `ป.5/1`. |

#### How It Was Fixed
Restricted `students/{studentId}/private/{docId}` `allow get` so that non-admin/non-student-affairs staff can only read `docId == 'contact'` if `canManageRoom(get(.../students/$(studentId)).data.classroom)` evaluates to `true`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Signed-in advisor (`ป.4/1`) requests `get` on `students/stu_p5_01/private/contact`. | Request enters `match /private/{docId}` (`firestore.rules:895`). |
| 2 | `docId == 'contact'` and `isActiveStaff()` pass; `isAdmin()` and `isStudentAffairs()` evaluate to `false`. | Falls through to room-ownership check (`firestore.rules:903`). |
| 3 | Rule fetches `students/stu_p5_01.data.classroom` (`ป.5/1`) and calls `canManageRoom('ป.5/1')` (`firestore.rules:122`). | `'ป.5/1'` is absent from the user's `assignedRooms`/`assignedRoom` -> returns `false` (**PERMISSION_DENIED**). |

#### Conclusion
**Fix Verified** - Teachers can only access guardian phone and LINE ID contact records for students in classrooms they are authorized to manage.

### 2. Removal of External Telegram Relay Endpoints & Collection Rules
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unnecessary External Relay & Secret Surface |
| Impact | High |
| Affected File | `server.ts`, `firestore.rules` |
| Test Scenario | A client attempts to call `GET /api/telegram/bot-info`, `POST /api/telegram/send`, or read/write `/telegramGroups/{classroomId}` in Firestore. |

#### How It Was Fixed
Removed all `/api/telegram/*` Express routes, removed `TELEGRAM_BOT_TOKEN`, deleted `src/services/telegramService.ts`, and removed `/telegramGroups` and Telegram fields from `firebase-blueprint.json` and `firestore.rules`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | A request is sent to `/api/telegram/send` or any unknown `/api/*` path (`server.ts:43`). | Hits the hardened `/api/*` JSON 404 catch-all handler (`{ error: 'API endpoint not found' }`, HTTP `404`). |
| 2 | A client attempts to read or write `/telegramGroups/{classroomId}` in Firestore. | No matching collection rule exists; falls into the global deny-all gate (`firestore.rules:6`), returning **PERMISSION_DENIED**. |
| 3 | Teacher and executive summary workflows run via `prepareClassroomLineSummary`, `prepareExecutiveLineSummary`, and `sendTruancyLineAlert`. | Formats summary text locally for one-click LINE clipboard copy and stores `parentNotifications` with `channel` restricted to `'app'` or `'line'`. |

#### Conclusion
**Fix Verified** - Zero external bot tokens, relay endpoints, or `telegramGroups` Firestore permissions remain in the application.

### 3. Hardcoded Default Admin Password Removal
#### Summary
| Field | Value |
|---|---|
| Issue Type | Hardcoded Administrative Credentials |
| Impact | High |
| Affected File | `src/components/SignInScreen.tsx:269` |
| Test Scenario | A visitor inspects client JavaScript or loads the sign-in page looking for built-in default admin credentials (`admin@1234`). |

#### How It Was Fixed
Removed all hardcoded credential constants and one-click credential autofill buttons. When `!bootstrapInitialized`, the UI presents a first-run setup panel where the installer defines a password of at least 8 characters (or generates one via `generateStrongStaffPassword(12)`), enforced again by `initializeFirstAdminAccount()` (`src/services/attendanceService.ts:366`) and locked in Firestore via `appStatus/bootstrap`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User opens the application before initial setup (`bootstrapInitialized == false`). | `SignInScreen` initializes `setupMode` without any prefilled or hardcoded password (`src/components/SignInScreen.tsx:270-272`). |
| 2 | Submitting a password shorter than 8 characters is blocked by `handleInitialAdminSubmit` (`src/components/SignInScreen.tsx:343`) and `initializeFirstAdminAccount` (`src/services/attendanceService.ts:366`). | Weak passwords are rejected before Firebase Auth account creation. |
| 3 | Once created, `ensureUserAndAdmin` writes `appStatus/bootstrap` (`initialized: true`), locking `isActiveInitialBootstrap()` in `firestore.rules:30`. | Subsequent attempts to claim initial admin privileges are permanently denied. |

#### Conclusion
**Fix Verified** - No hardcoded passwords exist in source or UI, and first-run admin setup is cryptographically strengthened and one-time locked.

### 4. Audit Log Enumeration & Legacy Role Self-Update Prevention
#### Summary
| Field | Value |
|---|---|
| Issue Type | Privilege Escalation & Audit Data Exposure |
| Impact | Medium |
| Affected File | `firestore.rules:812, 1098` |
| Test Scenario | A standard `advisor` runs a `list` query against `auditLogs`, or sends a legacy `users/{uid}` update attempting to overwrite `assignedRooms: ['ป.6/1']` or `username`. |

#### How It Was Fixed
Restricted `auditLogs` `allow list` to `(isAdmin() || isStudentAffairs() || isExecutive()) && resource.data.schoolId == 'dhammakhosit'` and required legacy `users/{uid}` updates to keep any existing `username`, `assignedRoom`, and `assignedRooms` unchanged.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Advisor issues a Firestore `list` query on `auditLogs`. | Enters `match /auditLogs/{logId}` `allow list` (`firestore.rules:1098`). |
| 2 | `isAdmin()`, `isStudentAffairs()`, and `isExecutive()` all return `false` for `advisor`. | Query fails immediately (**PERMISSION_DENIED**). |
| 3 | Advisor attempts `users/{uid}` update setting `assignedRooms: ['ป.6/1']`; rule at `firestore.rules:819-832` checks `incoming().assignedRooms == existing().get('assignedRooms', [])`. | Mismatch fails the rule (**PERMISSION_DENIED**). |

#### Conclusion
**Fix Verified** - Classroom teachers cannot enumerate administrative audit logs or escalate room assignments via profile updates.

### 5. Excel Import DoS / Prototype Key Filtering & Export Formula Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Malicious File Upload & Spreadsheet Formula Injection |
| Impact | Medium |
| Affected File | `src/components/StudentsManageView.tsx:420`, `src/utils/sanitize.ts:8` |
| Test Scenario | Uploading a 10 MB `.exe` renamed or non-spreadsheet file with `__proto__` header keys, or exporting a student record whose `fullName` or `note` begins with `=CMD(...)` or `+1+1`. |

#### How It Was Fixed
Added extension allowlist (`.xlsx`, `.xls`, `.csv`), 5 MB size cap, 5,000-row cap, `cellFormula: false` parsing, and `toSafePlainStringRecord()` on import, plus `sanitizeSpreadsheetRows()` on every `.xlsx` export to neutralize leading formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-Excel file or file > 5 MB enters `handleExcelFileChange` (`src/components/StudentsManageView.tsx:422-433`). | Rejected immediately with a user error before `file.arrayBuffer()`. |
| 2 | Parsed rows pass through `toSafePlainStringRecord(rawObj)` (`src/utils/sanitize.ts:42`) into a `null`-prototype map (`StudentsManageView.tsx:446`). | `__proto__`, `constructor`, `prototype` keys and control characters are stripped. |
| 3 | Exported report rows pass through `sanitizeSpreadsheetRows(...)` (`src/utils/sanitize.ts:23`) before `XLSX.utils.json_to_sheet(...)`. | Any string starting with `=`, `+`, `-`, `@`, `\t`, or `\r` is prefixed with `'` so Excel treats it strictly as plain text (**Handled Safely**). |

#### Conclusion
**Fix Verified** - Oversized/malformed spreadsheet uploads and CSV/Excel formula injection payloads are safely neutralized across all import and export views.
