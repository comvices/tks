import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  Ban,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListChecks,
  Lock,
  QrCode,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AttendanceDay,
  AttendanceRecord,
  AttendanceStatus,
  BehaviorIndicator,
  ClassAttendanceRecord,
  ClassAttendanceSession,
  DEFAULT_PERIOD_PRESETS,
  PeriodConfig,
  SCHOOL_DAY_OPTIONS,
  STATUS_META,
  Student,
  SubjectEntity,
  TimetableSlot,
  UserProfile,
} from '../types/attendance';
import {
  detectCurrentPeriodNumber,
  getDayOfWeekFromDateKey,
  getSlotEnrolledStudents,
  isPeriodEditLockedForRole,
  makeSessionId,
} from '../services/classroomAttendanceService';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import { formatThaiDate } from '../utils/thaiDates';
import {
  NoteGraphicIcon,
  PresetGraphicGlyph,
  QUICK_NOTE_PRESETS,
  STATUS_VISUAL_META,
  StatusGraphicIcon,
  StatusHeroGraphic,
} from './AttendanceStatusGraphics';
import { AttendanceQuickPickerModal } from './AttendanceQuickPickerModal';
import { ClassroomSceneGraphic } from './ClassroomSceneGraphic';
import { GateQRScannerModal } from './StudentQRToolsModal';

interface ClassRollCallViewProps {
  selectedDate: string;
  currentUserProfile: UserProfile;
  students: Student[];
  classrooms: string[];
  subjects?: SubjectEntity[];
  periods: PeriodConfig[];
  timetableSlots: TimetableSlot[];
  sessions: ClassAttendanceSession[];
  classRecords: ClassAttendanceRecord[];
  flagpoleDayRecords: AttendanceRecord[];
  currentDaySummary?: AttendanceDay;
  behaviorIndicators: BehaviorIndicator[];
  loading: boolean;
  onSaveSession: (params: {
    dateKey: string;
    slot: TimetableSlot;
    enrolledStudents: Student[];
    draftStatuses: Record<string, { status: AttendanceStatus; note: string }>;
    flagpoleMap: Map<string, AttendanceRecord>;
    existingSession?: ClassAttendanceSession;
    existingPeriodRecords: ClassAttendanceRecord[];
    teachingNote: string;
    isSubstitute: boolean;
  }) => Promise<{ sessionId: string; truancyFlagCount: number; absentCount: number }>;
  onTogglePeriodCancelled: (params: {
    dateKey: string;
    slot: TimetableSlot;
    enrolledCount: number;
    isCancelled: boolean;
    cancelReason: string;
  }) => Promise<void>;
  onRecordQuickBehavior?: (params: {
    student: Student;
    indicator: BehaviorIndicator;
    note: string;
  }) => Promise<void>;
  onOpenAcademicSetup?: () => void;
  onStatusTapEffect?: (status: AttendanceStatus) => void;
  isSemesterLocked?: boolean;
}

export function ClassRollCallView({
  selectedDate,
  currentUserProfile,
  students,
  subjects = [],
  periods,
  timetableSlots,
  sessions,
  classRecords,
  flagpoleDayRecords,
  currentDaySummary,
  behaviorIndicators,
  loading,
  onSaveSession,
  onTogglePeriodCancelled,
  onRecordQuickBehavior,
  onOpenAcademicSetup,
  onStatusTapEffect,
  isSemesterLocked = false,
}: ClassRollCallViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const isSubjectTeacherRole =
    currentUserProfile.role === 'subject_teacher' || currentUserProfile.role === 'advisor';
  const [subTab, setSubTab] = useState<'checkin' | 'schedule'>('checkin');
  const [scopeFilter, setScopeFilter] = useState<'mine' | 'all'>(
    isSubjectTeacherRole ? 'mine' : 'all'
  );
  const effectiveScopeFilter: 'mine' | 'all' = isSubjectTeacherRole ? 'mine' : scopeFilter;
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [rollCallMode, setRollCallMode] = useState<'list' | 'step'>('list');
  const [stepIndex, setStepIndex] = useState(0);
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus | 'TRUANT'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [showMobileSlotTools, setShowMobileSlotTools] = useState(false);

  // Draft statuses for currently open slot+date
  const [draftStatuses, setDraftStatuses] = useState<
    Record<string, { status: AttendanceStatus; note: string }>
  >({});
  const [draftDirty, setDraftDirty] = useState(false);
  const [teachingNote, setTeachingNote] = useState('');
  const [isSubstitute, setIsSubstitute] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [pickerStudentId, setPickerStudentId] = useState<string | null>(null);
  const [recentPop, setRecentPop] = useState<{
    studentId: string;
    status: AttendanceStatus;
    key: number;
  } | null>(null);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
    };
  }, []);

  const [saving, setSaving] = useState(false);
  const [showSaveConfirmModal, setShowSaveConfirmModal] = useState(false);
  const hydratedKeyRef = useRef<string>('');
  const skipHydrateSessionIdRef = useRef<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Quick behavior modal
  const [behaviorStudent, setBehaviorStudent] = useState<Student | null>(null);
  const [selectedIndicatorId, setSelectedIndicatorId] = useState('');
  const [behaviorNote, setBehaviorNote] = useState('');
  const [savingBehavior, setSavingBehavior] = useState(false);

  const dayOfWeek = useMemo(() => getDayOfWeekFromDateKey(selectedDate), [selectedDate]);
  const activeDayMeta = useMemo(
    () => SCHOOL_DAY_OPTIONS.find((d) => d.dayOfWeek === dayOfWeek) || SCHOOL_DAY_OPTIONS[0],
    [dayOfWeek]
  );

  const sortedPeriods = useMemo(() => {
    const base =
      periods.length > 0
        ? periods
        : DEFAULT_PERIOD_PRESETS.map((p) => ({
            id: `period_${p.periodNumber}`,
            schoolId: 'dhammakhosit' as const,
            ...p,
            active: true,
            ownerId: '',
          }));
    return [...base].filter((p) => p.active).sort((a, b) => a.periodNumber - b.periodNumber);
  }, [periods]);

  const currentDetectedPeriod = useMemo(
    () => detectCurrentPeriodNumber(sortedPeriods),
    [sortedPeriods]
  );

  const activeStudents = useMemo(
    () => sortStudentsByClassAndNumber(students.filter((s) => s.active)),
    [students]
  );

  const flagpoleMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of flagpoleDayRecords) {
      map.set(r.studentId, r);
    }
    return map;
  }, [flagpoleDayRecords]);

  // Slots for the selected day of week
  const todaySlots = useMemo(() => {
    return timetableSlots
      .filter((s) => s.active && s.dayOfWeek === dayOfWeek)
      .sort((a, b) => {
        if (a.periodNumber !== b.periodNumber) return a.periodNumber - b.periodNumber;
        return a.classroom.localeCompare(b.classroom, 'th');
      });
  }, [timetableSlots, dayOfWeek]);

  const assignedSubjectSet = useMemo(
    () => new Set(currentUserProfile.assignedSubjects || []),
    [currentUserProfile.assignedSubjects]
  );

  const assignedSubjectLabels = useMemo(() => {
    if (!isSubjectTeacherRole || assignedSubjectSet.size === 0) return [];
    return Array.from(assignedSubjectSet).map((id) => {
      const s = subjects.find((item) => item.id === id);
      return s ? `${s.subjectCode} ${s.subjectName}` : id;
    });
  }, [isSubjectTeacherRole, assignedSubjectSet, subjects]);

  const myTodaySlots = useMemo(() => {
    return todaySlots.filter((s) => {
      if (isSubjectTeacherRole) {
        if (assignedSubjectSet.size > 0) {
          return assignedSubjectSet.has(s.subjectId);
        }
        return (
          s.teacherUid === currentUserProfile.uid ||
          s.teacherName.trim() === currentUserProfile.displayName.trim()
        );
      }
      return (
        s.teacherUid === currentUserProfile.uid ||
        s.teacherName.trim() === currentUserProfile.displayName.trim()
      );
    });
  }, [todaySlots, currentUserProfile, isSubjectTeacherRole, assignedSubjectSet]);

  const displayedSlots = useMemo(() => {
    if (isSubjectTeacherRole) return myTodaySlots;
    if (effectiveScopeFilter === 'mine' && myTodaySlots.length > 0) return myTodaySlots;
    return todaySlots;
  }, [effectiveScopeFilter, myTodaySlots, todaySlots, isSubjectTeacherRole]);

  // Auto-select matching current period slot
  const activeSlot = useMemo(() => {
    if (displayedSlots.some((s) => s.id === selectedSlotId)) {
      return displayedSlots.find((s) => s.id === selectedSlotId) || null;
    }
    if (!isSubjectTeacherRole && todaySlots.some((s) => s.id === selectedSlotId)) {
      return todaySlots.find((s) => s.id === selectedSlotId) || null;
    }
    if (currentDetectedPeriod) {
      const matchCurrent = displayedSlots.find((s) => s.periodNumber === currentDetectedPeriod);
      if (matchCurrent) return matchCurrent;
    }
    if (isSubjectTeacherRole) {
      return displayedSlots[0] || null;
    }
    return displayedSlots[0] || todaySlots[0] || null;
  }, [displayedSlots, todaySlots, selectedSlotId, currentDetectedPeriod, isSubjectTeacherRole]);

  const activeSession = useMemo(() => {
    if (!activeSlot) return undefined;
    const expectedId = makeSessionId(selectedDate, activeSlot.periodNumber, activeSlot.id);
    return sessions.find((s) => s.id === expectedId);
  }, [activeSlot, selectedDate, sessions]);

  const activeSessionRecords = useMemo(() => {
    if (!activeSlot) return [];
    const expectedId = makeSessionId(selectedDate, activeSlot.periodNumber, activeSlot.id);
    return classRecords.filter((r) => r.sessionId === expectedId);
  }, [activeSlot, selectedDate, classRecords]);

  const enrolledStudents = useMemo(() => {
    if (!activeSlot) return [];
    return sortStudentsByClassAndNumber(getSlotEnrolledStudents(activeSlot, activeStudents));
  }, [activeSlot, activeStudents]);

  // Hydrate draft statuses cleanly when switching slot/date or receiving initial remote data,
  // without clobbering unsaved edits or out-of-order snapshots right after saving.
  useEffect(() => {
    if (!activeSlot) {
      hydratedKeyRef.current = '';
      skipHydrateSessionIdRef.current = null;
      setDraftStatuses({});
      setTeachingNote('');
      setIsSubstitute(false);
      setDraftDirty(false);
      return;
    }

    const slotDateKey = `${activeSlot.id}__${selectedDate}`;
    const expectedSessionId = makeSessionId(selectedDate, activeSlot.periodNumber, activeSlot.id);
    const isSlotOrDateSwitch = hydratedKeyRef.current !== slotDateKey;

    if (enrolledStudents.length === 0) {
      return;
    }

    if (!isSlotOrDateSwitch) {
      if (saving || draftDirty) {
        return;
      }
      if (skipHydrateSessionIdRef.current === expectedSessionId) {
        return;
      }
      if (
        activeSession &&
        activeSession.lateCount + activeSession.leaveCount + activeSession.absentCount > 0 &&
        activeSessionRecords.length === 0
      ) {
        // Wait for classAttendanceRecords snapshot to arrive alongside classAttendanceSessions
        return;
      }
    } else {
      hydratedKeyRef.current = slotDateKey;
      skipHydrateSessionIdRef.current = null;
    }

    const recMap = new Map<string, ClassAttendanceRecord>();
    for (const r of activeSessionRecords) {
      recMap.set(r.studentId, r);
    }

    const nextDraft: Record<string, { status: AttendanceStatus; note: string }> = {};
    for (const stu of enrolledStudents) {
      const existingRec = recMap.get(stu.id);
      if (existingRec) {
        nextDraft[stu.id] = { status: existingRec.status, note: existingRec.note || '' };
      } else if (!activeSession) {
        // First time opening this period: smart pre-fill from morning flagpole if absent or leave
        const fp = flagpoleMap.get(stu.id);
        if (fp && (fp.status === 'absent' || fp.status === 'leave')) {
          nextDraft[stu.id] = {
            status: fp.status,
            note: fp.note ? `${fp.note} (อ้างอิงหน้าเสาธง)` : 'อ้างอิงสถานะหน้าเสาธง',
          };
        } else {
          nextDraft[stu.id] = { status: 'present', note: '' };
        }
      } else {
        nextDraft[stu.id] = { status: 'present', note: '' };
      }
    }

    setDraftStatuses(nextDraft);
    setTeachingNote(activeSession?.teachingNote || '');
    const autoSub =
      Boolean(activeSlot.teacherUid) && activeSlot.teacherUid !== currentUserProfile.uid;
    setIsSubstitute(activeSession ? activeSession.isSubstitute : autoSub);
    setDraftDirty(false);
    if (isSlotOrDateSwitch) {
      setEditingNoteId(null);
      setShowSaveConfirmModal(false);
      setStepIndex(0);
    }
  }, [
    activeSlot?.id,
    selectedDate,
    enrolledStudents.length,
    activeSession?.id,
    activeSessionRecords.length,
    saving,
    draftDirty,
  ]);

  const lockState = useMemo(
    () => isPeriodEditLockedForRole(selectedDate, currentUserProfile.role),
    [selectedDate, currentUserProfile.role]
  );
  const archiveLocked = Boolean(isSemesterLocked && currentUserProfile.role !== 'admin');
  const effectiveLocked = lockState.locked || archiveLocked;

  const effectiveRows = useMemo(() => {
    return enrolledStudents.map((stu) => {
      const draft = draftStatuses[stu.id] || { status: 'present' as AttendanceStatus, note: '' };
      const fp = flagpoleMap.get(stu.id);
      const flagpoleStatus: AttendanceStatus = fp ? fp.status : 'present';
      const isTruantSuspect =
        draft.status === 'absent' && (flagpoleStatus === 'present' || flagpoleStatus === 'late');
      return {
        student: stu,
        status: draft.status,
        note: draft.note,
        flagpoleStatus,
        isTruantSuspect,
      };
    });
  }, [enrolledStudents, draftStatuses, flagpoleMap]);

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;
    let truant = 0;
    for (const r of effectiveRows) {
      if (r.status === 'present') present += 1;
      else if (r.status === 'late') late += 1;
      else if (r.status === 'leave') leave += 1;
      else if (r.status === 'absent') absent += 1;
      if (r.isTruantSuspect) truant += 1;
    }
    return { present, late, leave, absent, truant, total: effectiveRows.length };
  }, [effectiveRows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return effectiveRows.filter((row) => {
      if (statusFilter === 'TRUANT' && !row.isTruantSuspect) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'TRUANT' && row.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.student.fullName.toLowerCase().includes(q) ||
        row.student.studentCode.toLowerCase().includes(q) ||
        String(row.student.numberInRoom).includes(q)
      );
    });
  }, [effectiveRows, statusFilter, searchTerm]);

  const showToastMsg = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  const triggerPopEffect = (studentId: string, status: AttendanceStatus) => {
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
    }
    const popKey = Date.now();
    setRecentPop({ studentId, status, key: popKey });
    popTimerRef.current = window.setTimeout(() => {
      popTimerRef.current = null;
      setRecentPop((prev) => (prev?.key === popKey ? null : prev));
    }, 1350);
  };

  const setStudentDraftStatus = (studentId: string, status: AttendanceStatus, noteOverride?: string) => {
    if (effectiveLocked) return;
    setDraftStatuses((prev) => {
      const curr = prev[studentId] || { status: 'present', note: '' };
      return {
        ...prev,
        [studentId]: {
          status,
          note: noteOverride !== undefined ? noteOverride : curr.note,
        },
      };
    });
    setDraftDirty(true);
    triggerPopEffect(studentId, status);
    onStatusTapEffect?.(status);
  };

  const handleResetAllPresent = () => {
    if (effectiveLocked) return;
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    for (const stu of enrolledStudents) {
      next[stu.id] = { status: 'present', note: '' };
    }
    setDraftStatuses(next);
    setDraftDirty(true);
  };

  const handleSyncFromFlagpole = () => {
    if (effectiveLocked) return;
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    for (const stu of enrolledStudents) {
      const fp = flagpoleMap.get(stu.id);
      if (fp && (fp.status === 'absent' || fp.status === 'leave')) {
        next[stu.id] = {
          status: fp.status,
          note: fp.note ? `${fp.note} (อ้างอิงหน้าเสาธง)` : 'อ้างอิงสถานะหน้าเสาธง',
        };
      } else {
        next[stu.id] = { status: 'present', note: '' };
      }
    }
    setDraftStatuses(next);
    setDraftDirty(true);
    showToastMsg('success', 'ดึงสถานะขาด/ลาจากหน้าเสาธงมาตั้งต้นเรียบร้อยแล้ว');
  };

  const handleSavePeriodSubmit = async () => {
    if (!activeSlot || effectiveLocked) return;
    const expectedSessionId = makeSessionId(selectedDate, activeSlot.periodNumber, activeSlot.id);
    skipHydrateSessionIdRef.current = expectedSessionId;
    setSaving(true);
    try {
      const res = await onSaveSession({
        dateKey: selectedDate,
        slot: activeSlot,
        enrolledStudents,
        draftStatuses,
        flagpoleMap,
        existingSession: activeSession,
        existingPeriodRecords: activeSessionRecords,
        teachingNote,
        isSubstitute,
      });
      setDraftDirty(false);
      setShowSaveConfirmModal(false);
      showToastMsg(
        'success',
        `บันทึกเช็คชื่อคาบที่ ${activeSlot.periodNumber} (${activeSlot.subjectCode} · ${activeSlot.classroom}) สำเร็จ${
          res.truancyFlagCount > 0 ? ` · พบเสี่ยงหนีเรียน ${res.truancyFlagCount} คน` : ''
        }`
      );
    } catch (err) {
      skipHydrateSessionIdRef.current = null;
      setShowSaveConfirmModal(false);
      showToastMsg(
        'error',
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลการเช็คชื่อได้'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmCancelPeriod = async () => {
    if (!activeSlot || effectiveLocked) return;
    setCancelling(true);
    try {
      const nextCancelled = !activeSession?.isCancelled;
      await onTogglePeriodCancelled({
        dateKey: selectedDate,
        slot: activeSlot,
        enrolledCount: enrolledStudents.length,
        isCancelled: nextCancelled,
        cancelReason: nextCancelled ? cancelReasonInput || 'กิจกรรมโรงเรียน / งดสอน' : '',
      });
      setShowCancelModal(false);
      setCancelReasonInput('');
      showToastMsg(
        'success',
        nextCancelled
          ? `งดสอนคาบที่ ${activeSlot.periodNumber} เรียบร้อยแล้ว (ไม่นับเป็นตัวหาร 80%)`
          : `เปิดสอนปกติคาบที่ ${activeSlot.periodNumber} เรียบร้อยแล้ว`
      );
    } catch (err) {
      showToastMsg(
        'error',
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะคาบเรียนได้'
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleRecordBehaviorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!behaviorStudent || !onRecordQuickBehavior || effectiveLocked) return;
    const indicator = behaviorIndicators.find((i) => i.id === selectedIndicatorId);
    if (!indicator) return;
    setSavingBehavior(true);
    try {
      await onRecordQuickBehavior({
        student: behaviorStudent,
        indicator,
        note:
          behaviorNote.trim() ||
          `ในคาบที่ ${activeSlot?.periodNumber || ''} (${activeSlot?.subjectName || 'ชั้นเรียน'})`,
      });
      setBehaviorStudent(null);
      setBehaviorNote('');
      showToastMsg('success', `บันทึกคะแนนพฤติกรรมของ ${behaviorStudent.fullName} เรียบร้อยแล้ว`);
    } catch (err) {
      showToastMsg(
        'error',
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกคะแนนพฤติกรรมได้'
      );
    } finally {
      setSavingBehavior(false);
    }
  };

  // Weekly schedule grid lookup for "ตารางสอนของฉัน"
  const weeklyScheduleSlots = useMemo(() => {
    if (isSubjectTeacherRole) {
      return timetableSlots.filter((s) => {
        if (!s.active) return false;
        if (assignedSubjectSet.size > 0) {
          return assignedSubjectSet.has(s.subjectId);
        }
        return (
          s.teacherUid === currentUserProfile.uid ||
          s.teacherName.trim() === currentUserProfile.displayName.trim()
        );
      });
    }
    if (effectiveScopeFilter === 'mine') {
      const mine = timetableSlots.filter(
        (s) =>
          s.active &&
          (s.teacherUid === currentUserProfile.uid ||
            s.teacherName.trim() === currentUserProfile.displayName.trim())
      );
      if (mine.length > 0) return mine;
    }
    return timetableSlots.filter((s) => s.active);
  }, [
    timetableSlots,
    effectiveScopeFilter,
    currentUserProfile,
    isSubjectTeacherRole,
    assignedSubjectSet,
  ]);

  const sessionBySlotToday = useMemo(() => {
    const map = new Map<string, ClassAttendanceSession>();
    for (const s of sessions) {
      if (s.dateKey === selectedDate) {
        map.set(s.slotId, s);
      }
    }
    return map;
  }, [sessions, selectedDate]);

  const pickerRow = useMemo(
    () => effectiveRows.find((r) => r.student.id === pickerStudentId) || null,
    [effectiveRows, pickerStudentId]
  );

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
        กำลังโหลดตารางสอนและข้อมูลเช็คชื่อในชั้นเรียน...
      </div>
    );
  }

  if (timetableSlots.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <BookOpen className="w-10 h-10 text-[#0F3D5E] mx-auto" />
        <h3 className="text-base font-bold text-slate-900">
          {isSubjectTeacherRole
            ? assignedSubjectSet.size > 0
              ? 'ยังไม่มีตารางสอนสำหรับรายวิชาที่ท่านได้รับสิทธิ์'
              : 'ยังไม่ได้กำหนดรายวิชาที่สอนให้กับบัญชีนี้'
            : 'ยังไม่มีตารางสอนและรายวิชาในระบบ'}
        </h3>
        <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
          {isSubjectTeacherRole
            ? assignedSubjectSet.size > 0
              ? 'กรุณาแจ้งผู้ดูแลระบบหรือฝ่ายกิจการนักเรียนเพิ่มคาบสอนของวิชาที่ท่านรับผิดชอบในเมนู "วิชา & ตารางสอน" เพื่อเริ่มเช็คชื่อในชั้นเรียน'
              : 'กรุณาแจ้งผู้ดูแลระบบ (Admin) กำหนดรายวิชาที่สอนให้กับบัญชีของท่านในหน้า "จัดการสิทธิ์ & ตั้งค่าระบบ"'
            : 'กรุณาให้ผู้ดูแลระบบหรือฝ่ายกิจการนักเรียนตั้งค่ารายวิชา คาบเรียน และตารางสอนในเมนู "วิชา & ตารางสอน" ก่อนเริ่มเช็คชื่อในชั้นเรียน'}
        </p>
        {onOpenAcademicSetup && (
          <button
            type="button"
            onClick={onOpenAcademicSetup}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <CalendarDays className="w-4 h-4" />
            ไปหน้าตั้งค่ารายวิชา &amp; ตารางสอน
          </button>
        )}
      </div>
    );
  }

  const activePeriodMeta = activeSlot
    ? sortedPeriods.find((p) => p.periodNumber === activeSlot.periodNumber)
    : undefined;
  const activeStepStudent = effectiveRows[stepIndex];

  return (
    <div className="space-y-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <span className="font-medium">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs hover:underline cursor-pointer shrink-0"
            >
              ปิด
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Mode & Scope Bar (Clean Single Strip, Zero Pill Clutter) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500">
              <span>{formatThaiDate(selectedDate)}</span>
              <span aria-hidden="true">·</span>
              <span>{activeDayMeta.label}</span>
              {currentDetectedPeriod && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#0F3D5E]">
                    คาบปัจจุบัน: คาบ {currentDetectedPeriod}
                  </span>
                </>
              )}
              {isSubjectTeacherRole && assignedSubjectLabels.length > 0 && (
                <>
                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                  <span className="hidden sm:inline text-slate-600 truncate max-w-[320px]">
                    วิชาที่สอน: {assignedSubjectLabels.join(', ')}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              <span className="sm:hidden">เช็คชื่อในชั้นเรียน</span>
              <span className="hidden sm:inline">เช็คชื่อนักเรียนในชั้นเรียน</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setSubTab('checkin')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  subTab === 'checkin'
                    ? 'bg-white text-[#0F3D5E] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5 shrink-0" />
                เช็คชื่อรายคาบ
              </button>
              <button
                type="button"
                onClick={() => setSubTab('schedule')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  subTab === 'schedule'
                    ? 'bg-white text-[#0F3D5E] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                {isSubjectTeacherRole ? 'ตารางสอน' : 'ตาราง & สอนแทน'}
              </button>
            </div>

            {!isSubjectTeacherRole && (
              <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setScopeFilter('mine')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap text-center cursor-pointer ${
                    effectiveScopeFilter === 'mine'
                      ? 'bg-[#0F3D5E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  วิชาของฉัน ({myTodaySlots.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('all')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap text-center cursor-pointer ${
                    effectiveScopeFilter === 'all'
                      ? 'bg-[#0F3D5E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ทุกห้อง ({todaySlots.length})
                </button>
              </div>
            )}
          </div>
        </div>

        {currentDaySummary?.isHoliday && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              วันที่เลือกถูกกำหนดเป็นวันหยุด/งดเข้าแถว ({currentDaySummary.holidayReason || 'วันหยุดราชการ'})
            </span>
          </div>
        )}

        {dayOfWeek >= 6 && todaySlots.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            วันที่เลือกตรงกับ{activeDayMeta.label} ซึ่งไม่มีตารางสอนปกติ สามารถเลือกวันจันทร์–ศุกร์ที่ปฏิทินด้านบนเพื่อเช็คชื่อรายคาบ
          </div>
        )}
      </div>

      {/* Sub-tab 1: Period Check-In */}
      {subTab === 'checkin' && (
        <>
          {/* Today's Period Slot Selector */}
          {displayedSlots.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <Clock className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                {isSubjectTeacherRole
                  ? `ไม่มีคาบสอนของรายวิชาที่ท่านรับผิดชอบใน${activeDayMeta.label}`
                  : `ไม่พบคาบสอนใน${activeDayMeta.label}สำหรับตัวกรองนี้`}
              </p>
              {isSubjectTeacherRole && weeklyScheduleSlots.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSubTab('schedule')}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CalendarDays className="w-4 h-4" />
                  ดูตารางสอนของฉันทั้งสัปดาห์ ({weeklyScheduleSlots.length} คาบ)
                </button>
              ) : (
                !isSubjectTeacherRole &&
                effectiveScopeFilter === 'mine' &&
                todaySlots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setScopeFilter('all')}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] text-white text-xs font-semibold cursor-pointer"
                  >
                    สลับดูคาบสอนทุกห้อง / สอนแทน ({todaySlots.length} คาบ)
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  คาบเรียน{activeDayMeta.label} ({displayedSlots.length} คาบ)
                </p>
                <span className="md:hidden text-[11px] text-slate-400">ปัดซ้าย-ขวาเพื่อเลือกคาบ</span>
              </div>
              <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-1 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {displayedSlots.map((slot) => {
                  const isSelected = activeSlot?.id === slot.id;
                  const sess = sessionBySlotToday.get(slot.id);
                  const periodMeta = sortedPeriods.find(
                    (p) => p.periodNumber === slot.periodNumber
                  );
                  const isCurrent = currentDetectedPeriod === slot.periodNumber;
                  return (
                    <motion.button
                      key={slot.id}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                      type="button"
                      onClick={() => setSelectedSlotId(slot.id)}
                      className={`min-w-[210px] md:min-w-0 snap-start shrink-0 text-left p-2.5 sm:p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        isSelected
                          ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-[#0F3D5E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono tabular-nums font-bold">
                          คาบ {slot.periodNumber}{' '}
                          {periodMeta ? `(${periodMeta.startTime})` : ''}
                        </span>
                        {sess?.isCancelled ? (
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            งดสอน
                          </span>
                        ) : sess ? (
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold inline-flex items-center gap-0.5 ${
                              isSelected
                                ? 'bg-emerald-400/25 text-white'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            เช็คแล้ว
                          </span>
                        ) : isCurrent ? (
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              isSelected
                                ? 'bg-amber-400/30 text-white'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            ตอนนี้
                          </span>
                        ) : (
                          <span className={isSelected ? 'text-white/75' : 'text-slate-400'}>
                            รอเช็ค
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold truncate">
                        {slot.classroom} · {slot.subjectCode} {slot.subjectName}
                      </p>
                      <p
                        className={`text-[11px] truncate ${
                          isSelected ? 'text-white/80' : 'text-slate-500'
                        }`}
                      >
                        ครู: {slot.teacherName}
                      </p>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Animated Classroom Hero Graphic */}
          {activeSlot && (
            <ClassroomSceneGraphic
              periodNumber={activeSlot.periodNumber}
              timeRange={
                activePeriodMeta
                  ? `${activePeriodMeta.startTime}–${activePeriodMeta.endTime}`
                  : undefined
              }
              classroom={activeSlot.classroom}
              subjectCode={activeSlot.subjectCode}
              subjectName={activeSlot.subjectName}
              teacherName={activeSlot.teacherName}
              total={counts.total}
              present={counts.present}
              late={counts.late}
              leave={counts.leave}
              absent={counts.absent}
              truantCount={counts.truant}
              isSaved={Boolean(activeSession)}
              isSubstitute={Boolean(activeSession?.isSubstitute || isSubstitute)}
              isCancelled={Boolean(activeSession?.isCancelled)}
              cancelReason={activeSession?.cancelReason}
              rosterStatuses={effectiveRows.map((r) => r.status)}
            />
          )}

          {/* Active Slot Workspace */}
          {activeSlot && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              {/* Streamlined Workspace Action & Status Graphic Bar */}
              <div className="p-3.5 sm:p-4 xl:p-5 border-b border-slate-200 space-y-3">
                {/* Primary Actions Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowQrScanner(true)}
                      disabled={effectiveLocked}
                      className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 text-[#0F3D5E] shrink-0" />
                      <span className="sm:hidden">สแกน QR</span>
                      <span className="hidden sm:inline">สแกน QR เข้าห้อง</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowMobileSlotTools((v) => !v)}
                      aria-expanded={showMobileSlotTools}
                      className={`xl:hidden min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        showMobileSlotTools ||
                        Boolean(teachingNote.trim()) ||
                        isSubstitute ||
                        Boolean(activeSession?.isCancelled)
                          ? 'border-[#0F3D5E]/40 bg-sky-50/70 text-[#0F3D5E]'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <SlidersHorizontal className="w-4 h-4 shrink-0" />
                      <span>เครื่องมือคาบ</span>
                      {(Boolean(teachingNote.trim()) ||
                        isSubstitute ||
                        Boolean(activeSession?.isCancelled)) && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0F3D5E]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      disabled={effectiveLocked}
                      className={`hidden xl:inline-flex min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        activeSession?.isCancelled
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <Ban className="w-4 h-4" />
                      {activeSession?.isCancelled ? 'ยกเลิกงดสอน' : 'งดสอน / คาบกิจกรรม'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowSaveConfirmModal(true)}
                      disabled={saving || effectiveLocked || activeSession?.isCancelled}
                      className="col-span-2 sm:col-span-1 sm:ml-auto min-h-[42px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <Save className="w-4 h-4 shrink-0" />
                      {saving
                        ? 'กำลังบันทึก...'
                        : activeSession
                          ? 'อัปเดตเช็คชื่อคาบนี้'
                          : `บันทึกเช็คชื่อคาบที่ ${activeSlot.periodNumber}`}
                    </button>
                  </div>

                  {/* Quick View Mode Switcher on Desktop/Tablet */}
                  <div className="hidden sm:flex items-center p-1 bg-slate-100 rounded-xl shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setRollCallMode('list')}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        rollCallMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      รายชื่อทั้งห้อง
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStepIndex(0);
                        setRollCallMode('step');
                      }}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        rollCallMode === 'step' ? 'bg-[#0F3D5E] text-white shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      เรียกทีละคน
                    </button>
                  </div>
                </div>

                {archiveLocked && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-900 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0 text-rose-700" />
                    <span>
                      ภาคเรียนปัจจุบันถูกปิดและล็อกข้อมูลถาวรแล้ว (โหมดอ่านอย่างเดียว — ไม่สามารถแก้ไขข้อมูลในคาบเรียนได้)
                    </span>
                  </div>
                )}

                {!archiveLocked && lockState.locked && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-900 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0 text-red-700" />
                    <span>
                      คาบเรียนวันที่เลือกผ่านมาแล้ว {lockState.daysAgo} วัน (เกินกรอบแก้ไข 7 วัน) ระบบล็อกการแก้ไข
                    </span>
                  </div>
                )}

                {activeSession?.isCancelled && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex items-center justify-between gap-3">
                    <span>
                      สถานะ <strong>งดสอน / คาบกิจกรรม</strong> ({activeSession.cancelReason}) — ไม่หักเกณฑ์ 80%
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      className="underline font-semibold shrink-0 cursor-pointer"
                    >
                      เปิดสอนปกติ
                    </button>
                  </div>
                )}

                {/* Collapsible Secondary Tools Panel on Mobile/Tablet (< xl); clean single row on xl+ */}
                <div
                  className={`${
                    showMobileSlotTools ? 'block' : 'hidden xl:block'
                  } rounded-xl xl:rounded-none bg-slate-50/80 xl:bg-transparent border border-slate-200/80 xl:border-0 p-3 xl:p-0 space-y-2.5 pt-2.5 xl:pt-0`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <input
                        type="text"
                        maxLength={300}
                        disabled={effectiveLocked}
                        value={teachingNote}
                        onChange={(e) => {
                          setTeachingNote(e.target.value);
                          setDraftDirty(true);
                        }}
                        placeholder="บันทึกการสอน / เหตุการณ์ในคาบ (ถ้ามี)..."
                        className="flex-1 min-w-[200px] min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white xl:bg-slate-50 focus:bg-white text-xs"
                      />
                      <label className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white xl:bg-slate-50 flex items-center gap-2 text-xs text-slate-700 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          disabled={effectiveLocked}
                          checked={isSubstitute}
                          onChange={(e) => {
                            setIsSubstitute(e.target.checked);
                            setDraftDirty(true);
                          }}
                          className="w-3.5 h-3.5 accent-[#0F3D5E]"
                        />
                        สอนแทน / เช็คแทน
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowCancelModal(true)}
                        disabled={effectiveLocked}
                        className={`xl:hidden min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          activeSession?.isCancelled
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <Ban className="w-3.5 h-3.5" />
                        {activeSession?.isCancelled ? 'ยกเลิกงดสอน' : 'งดสอน / คาบกิจกรรม'}
                      </button>

                      <button
                        type="button"
                        disabled={effectiveLocked}
                        onClick={handleSyncFromFlagpole}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 text-sky-900 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        ดึงค่าขาด/ลาหน้าเสาธง
                      </button>
                      <button
                        type="button"
                        disabled={effectiveLocked}
                        onClick={handleResetAllPresent}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        ตั้งมาเรียนทุกคน
                      </button>
                    </div>
                  </div>
                </div>

                {/* Graphic Status Filter Strip + Search */}
                <div className="space-y-2.5 pt-0.5">
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setStatusFilter('ALL')}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
                        statusFilter === 'ALL'
                          ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">ทั้งหมด</span>
                      <span className="font-mono tabular-nums text-sm font-bold">{counts.total}</span>
                    </button>

                    {(
                      [
                        {
                          id: 'present' as AttendanceStatus,
                          label: 'มา',
                          count: counts.present,
                          activeClass: 'bg-emerald-700 border-emerald-700 text-white',
                          idleClass: 'bg-white border-slate-200 text-emerald-900 hover:border-emerald-300 hover:bg-emerald-50/50',
                        },
                        {
                          id: 'late' as AttendanceStatus,
                          label: 'สาย',
                          count: counts.late,
                          activeClass: 'bg-amber-600 border-amber-600 text-white',
                          idleClass: 'bg-white border-slate-200 text-amber-900 hover:border-amber-300 hover:bg-amber-50/50',
                        },
                        {
                          id: 'leave' as AttendanceStatus,
                          label: 'ลา',
                          count: counts.leave,
                          activeClass: 'bg-sky-700 border-sky-700 text-white',
                          idleClass: 'bg-white border-slate-200 text-sky-900 hover:border-sky-300 hover:bg-sky-50/50',
                        },
                        {
                          id: 'absent' as AttendanceStatus,
                          label: 'ขาด',
                          count: counts.absent,
                          activeClass: 'bg-red-700 border-red-700 text-white',
                          idleClass: 'bg-white border-slate-200 text-red-900 hover:border-red-300 hover:bg-red-50/50',
                        },
                      ] as const
                    ).map((card) => {
                      const active = statusFilter === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setStatusFilter(active ? 'ALL' : card.id)}
                          className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
                            active ? card.activeClass : card.idleClass
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <StatusGraphicIcon status={card.id} active={active} size="sm" />
                            <span className="text-xs font-semibold truncate">{card.label}</span>
                          </span>
                          <span className="font-mono tabular-nums text-sm font-bold">{card.count}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setStatusFilter(statusFilter === 'TRUANT' ? 'ALL' : 'TRUANT')}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
                        statusFilter === 'TRUANT'
                          ? 'bg-rose-700 border-rose-700 text-white'
                          : counts.truant > 0
                            ? 'bg-rose-50/80 border-rose-200 text-rose-900 hover:bg-rose-100'
                            : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs font-semibold truncate">เสี่ยงหนี</span>
                      </span>
                      <span className="font-mono tabular-nums text-sm font-bold">{counts.truant}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="ค้นหาชื่อ เลขที่ หรือรหัส..."
                        className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#0F3D5E] text-xs sm:text-sm"
                      />
                    </div>

                    <div className="flex sm:hidden items-center p-0.5 bg-slate-100 rounded-xl shrink-0">
                      <button
                        type="button"
                        onClick={() => setRollCallMode('list')}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          rollCallMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        รายการ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStepIndex(0);
                          setRollCallMode('step');
                        }}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          rollCallMode === 'step' ? 'bg-[#0F3D5E] text-white shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        ทีละคน
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Roll Call Content: List Mode or Step Mode */}
              {rollCallMode === 'step' && activeStepStudent ? (
                <div className="p-6 max-w-xl mx-auto space-y-5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      คนที่ <strong className="font-mono tabular-nums text-slate-900">{stepIndex + 1}</strong> / {effectiveRows.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRollCallMode('list')}
                      className="text-[#0F3D5E] font-medium hover:underline cursor-pointer"
                    >
                      กลับมุมมองรายการ
                    </button>
                  </div>

                  <motion.div
                    key={activeStepStudent.student.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    className="border border-slate-200 rounded-2xl p-6 text-center space-y-3 bg-slate-50/50"
                  >
                      <p className="text-xs text-slate-500">
                        เลขที่ {activeStepStudent.student.numberInRoom} · รหัส{' '}
                        <span className="font-mono">{activeStepStudent.student.studentCode}</span> · ห้อง{' '}
                        {activeStepStudent.student.classroom}
                      </p>
                      <h4 className="text-xl font-bold text-slate-900">
                        {activeStepStudent.student.fullName}
                      </h4>
                      <div className="flex items-center justify-center gap-2 text-xs">
                        <span className="text-slate-600">
                          หน้าเสาธงเช้า:{' '}
                          <strong className="text-slate-900">
                            {STATUS_META[activeStepStudent.flagpoleStatus].shortLabel}
                          </strong>
                        </span>
                        {activeStepStudent.isTruantSuspect && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            มาหน้าเสาธงแต่ขาดคาบนี้
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 pt-3">
                        {(['present', 'late', 'leave', 'absent'] as AttendanceStatus[]).map((st) => {
                          const active = activeStepStudent.status === st;
                          const meta = STATUS_META[st];
                          return (
                            <motion.button
                              key={st}
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                              type="button"
                              disabled={effectiveLocked}
                              onClick={() => {
                                setStudentDraftStatus(activeStepStudent.student.id, st);
                                if (stepIndex < effectiveRows.length - 1) {
                                  setStepIndex((i) => i + 1);
                                }
                              }}
                              className={`min-h-[70px] px-2 py-2.5 rounded-2xl border text-xs font-semibold flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                active
                                  ? meta.buttonActiveClass
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <StatusHeroGraphic status={st} active={active} />
                              <span>{meta.shortLabel}</span>
                            </motion.button>
                          );
                        })}
                      </div>
                  </motion.div>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={stepIndex === 0}
                      onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      คนก่อนหน้า
                    </button>
                    <button
                      type="button"
                      disabled={stepIndex >= effectiveRows.length - 1}
                      onClick={() =>
                        setStepIndex((i) => Math.min(effectiveRows.length - 1, i + 1))
                      }
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D5E] text-white disabled:opacity-40 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      คนถัดไป
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      ไม่พบรายชื่อนักเรียนที่ตรงกับตัวกรอง
                    </div>
                  ) : (
                    filteredRows.map((row) => {
                      const stu = row.student;
                      const isEditingNote = editingNoteId === stu.id;
                      const popEffect = recentPop?.studentId === stu.id ? recentPop : null;
                      const rowVisual = STATUS_VISUAL_META[row.status];

                      return (
                        <div key={stu.id} className="px-3.5 py-3 sm:px-5 sm:py-3.5 hover:bg-slate-50/70 transition-colors space-y-2.5">
                          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => setPickerStudentId(stu.id)}
                              className="group flex-1 text-left flex items-center gap-3 sm:gap-3.5 min-w-0 rounded-xl p-1 -m-1 hover:bg-slate-100/80 transition-colors cursor-pointer"
                              title={`คลิกเพื่อเปิดการ์ดกราฟิกเช็คชื่อของ ${stu.fullName}`}
                            >
                              <div className="relative shrink-0">
                                <motion.div
                                  animate={
                                    popEffect && !prefersReducedMotion
                                      ? { scale: [1, 1.16, 1] }
                                      : { scale: 1 }
                                  }
                                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${rowVisual.tileClass} ${
                                    popEffect ? `ring-4 ${rowVisual.ringClass}` : ''
                                  }`}
                                >
                                  <span className="text-xs font-bold font-mono tabular-nums">
                                    {stu.numberInRoom}
                                  </span>
                                </motion.div>

                                {popEffect && (
                                  <motion.span
                                    key={popEffect.key}
                                    initial={
                                      prefersReducedMotion
                                        ? { opacity: 1 }
                                        : { opacity: 0, y: 2, scale: 0.85 }
                                    }
                                    animate={
                                      prefersReducedMotion
                                        ? { opacity: 1 }
                                        : { opacity: 1, y: -10, scale: 1 }
                                    }
                                    transition={{ duration: 0.16 }}
                                    className={`pointer-events-none absolute -top-2 -right-3 px-1.5 py-0.5 rounded-md text-[10px] font-bold shadow-xs inline-flex items-center gap-0.5 whitespace-nowrap ${
                                      STATUS_VISUAL_META[popEffect.status].popBadgeClass
                                    }`}
                                  >
                                    <Check className="w-2.5 h-2.5" />
                                    {STATUS_META[popEffect.status].shortLabel}
                                  </motion.span>
                                )}
                              </div>

                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-[#0F3D5E] transition-colors truncate">
                                    {stu.fullName}
                                  </span>
                                  <span
                                    className={`hidden xl:inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium shrink-0 ${
                                      STATUS_META[row.status].badgeClass
                                    }`}
                                  >
                                    {STATUS_META[row.status].shortLabel}
                                  </span>
                                  {row.isTruantSuspect && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-red-200 bg-red-50 text-red-800 text-[11px] font-semibold shrink-0">
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                      <span className="sm:hidden">เสี่ยงหนี</span>
                                      <span className="hidden sm:inline">เสี่ยงหนีเรียน (มาเสาธงแต่ขาดคาบ)</span>
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-x-1.5 text-xs text-slate-500 truncate">
                                  {stu.classroom !== activeSlot?.classroom ? (
                                    <>
                                      <span className="shrink-0">{stu.classroom}</span>
                                      <span aria-hidden="true">·</span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="hidden xl:inline shrink-0">ห้อง {stu.classroom}</span>
                                      <span className="hidden xl:inline" aria-hidden="true">·</span>
                                    </>
                                  )}
                                  <span className="font-mono tabular-nums shrink-0">
                                    รหัส {stu.studentCode}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`shrink-0 ${
                                      row.flagpoleStatus === 'absent' || row.flagpoleStatus === 'leave'
                                        ? 'font-semibold text-amber-800'
                                        : 'text-slate-600'
                                    }`}
                                  >
                                    เสาธง: {STATUS_META[row.flagpoleStatus].shortLabel}
                                  </span>
                                  {row.note && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-slate-700 truncate">
                                        {row.note}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Mobile & Tablet Touch-First Motion Graphic Indicator */}
                              <div className="flex xl:hidden items-center gap-2 shrink-0 pl-1">
                                <div className="flex items-center gap-1.5">
                                  <StatusGraphicIcon
                                    status={row.status}
                                    active={Boolean(popEffect)}
                                    size="md"
                                  />
                                  <span
                                    className={`text-xs font-semibold whitespace-nowrap ${
                                      row.status === 'present'
                                        ? 'text-emerald-700'
                                        : row.status === 'late'
                                          ? 'text-amber-700'
                                          : row.status === 'leave'
                                            ? 'text-sky-700'
                                            : 'text-red-700'
                                    }`}
                                  >
                                    {STATUS_META[row.status].shortLabel}
                                  </span>
                                </div>
                                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0F3D5E] transition-colors" />
                              </div>
                            </button>

                            {/* Legacy inline buttons (Desktop xl+ only; Phone & Tablet use Motion Graphic Pop-up) */}
                            <div className="hidden xl:flex xl:items-center gap-1.5 shrink-0">
                              <div className="flex items-center gap-1.5">
                                {(['present', 'late', 'leave', 'absent'] as AttendanceStatus[]).map(
                                  (st) => {
                                    const active = row.status === st;
                                    const meta = STATUS_META[st];
                                    return (
                                      <motion.button
                                        key={st}
                                        whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                                        whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                                        transition={{ duration: 0.14 }}
                                        type="button"
                                        disabled={effectiveLocked}
                                        onClick={() => setStudentDraftStatus(stu.id, st)}
                                        className={`min-h-[48px] sm:min-h-[38px] px-1 sm:px-3 py-1 rounded-xl border text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap ${
                                          active
                                            ? meta.buttonActiveClass
                                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        <StatusGraphicIcon status={st} active={active} size="sm" />
                                        <span>{meta.shortLabel}</span>
                                      </motion.button>
                                    );
                                  }
                                )}

                                <motion.button
                                  whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                                  whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                                  transition={{ duration: 0.14 }}
                                  type="button"
                                  disabled={effectiveLocked}
                                  onClick={() => {
                                    if (isEditingNote) {
                                      setEditingNoteId(null);
                                    } else {
                                      setEditingNoteId(stu.id);
                                      setNoteDraft(row.note);
                                    }
                                  }}
                                  className={`min-h-[48px] sm:min-h-[38px] px-1 sm:px-3 py-1 rounded-xl border text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                                    isEditingNote || row.note
                                      ? 'bg-slate-800 border-slate-800 text-white'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <NoteGraphicIcon hasNote={Boolean(row.note)} isOpen={isEditingNote} />
                                  <span>หมายเหตุ</span>
                                </motion.button>
                              </div>

                              {onRecordQuickBehavior && behaviorIndicators.length > 0 && !effectiveLocked && (
                                <motion.button
                                  whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                                  type="button"
                                  onClick={() => {
                                    setBehaviorStudent(stu);
                                    setSelectedIndicatorId(behaviorIndicators.find((i) => i.active)?.id || '');
                                    setBehaviorNote('');
                                  }}
                                  className="min-h-[36px] sm:min-h-[38px] px-2.5 py-1 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                  title="บันทึกคะแนนพฤติกรรมในคาบ"
                                >
                                  <Award className="w-3.5 h-3.5" />
                                  <span className="sm:hidden lg:inline">พฤติกรรม</span>
                                </motion.button>
                              )}
                            </div>
                          </div>

                          <AnimatePresence>
                            {isEditingNote && (
                              <motion.div
                                initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                                transition={{ duration: 0.16 }}
                                className="hidden xl:flex pl-14 pt-1 flex-wrap items-center gap-2"
                              >
                                {QUICK_NOTE_PRESETS.slice(0, 4).map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => setNoteDraft(preset.text)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <PresetGraphicGlyph icon={preset.icon} />
                                    <span>{preset.label}</span>
                                  </button>
                                ))}
                                <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                                  <input
                                    type="text"
                                    maxLength={300}
                                    value={noteDraft}
                                    onChange={(e) => setNoteDraft(e.target.value)}
                                    placeholder="ระบุหมายเหตุในคาบเรียน..."
                                    className="flex-1 min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStudentDraftStatus(stu.id, row.status, noteDraft);
                                      setEditingNoteId(null);
                                    }}
                                    className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F3D5E] text-white text-xs font-semibold cursor-pointer"
                                  >
                                    ตกลง
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Bottom Save Footer */}
              <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  {draftDirty
                    ? 'มีการเปลี่ยนแปลงที่ยังไม่ได้บันทึก — กรุณากดปุ่ม "บันทึกเช็คชื่อคาบนี้" เพื่อยืนยันยอดเข้าเรียน'
                    : activeSession
                      ? 'ข้อมูลคาบนี้ถูกบันทึกแล้ว (สามารถปรับแก้ไขและกดอัปเดตได้)'
                      : 'ค่าเริ่มต้นนักเรียนทุกคนเป็น "มาเรียนปกติ" (พร้อมอ้างอิงคนขาด/ลาจากหน้าเสาธง)'}
                </p>
                <button
                  type="button"
                  disabled={saving || effectiveLocked || activeSession?.isCancelled}
                  onClick={() => setShowSaveConfirmModal(true)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving
                    ? 'กำลังบันทึก...'
                    : activeSession
                      ? `ยืนยันอัปเดตคาบที่ ${activeSlot.periodNumber}`
                      : `ยืนยันและบันทึกคาบที่ ${activeSlot.periodNumber}`}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Sub-tab 2: Weekly Timetable & Substitute Picker */}
      {subTab === 'schedule' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                ตารางสอนรายสัปดาห์ (
                {isSubjectTeacherRole
                  ? 'เฉพาะรายวิชาที่ฉันได้รับสิทธิ์'
                  : effectiveScopeFilter === 'mine'
                    ? 'รายวิชาที่ฉันสอน'
                    : 'ทั้งโรงเรียน / เลือกสอนแทน'}
                )
              </h3>
              <p className="text-xs text-slate-500">
                {isSubjectTeacherRole
                  ? `คลิกที่ช่องคาบสอนในรายวิชาของท่านเพื่อเปิดเช็คชื่อในวันที่ ${formatThaiDate(selectedDate)}`
                  : `คลิกที่ช่องคาบสอนใดก็ได้เพื่อเปิดเช็คชื่อในวันที่ ${formatThaiDate(selectedDate)} หรือสลับเช็คชื่อแทนครูท่านอื่น`}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              แสดง {weeklyScheduleSlots.length} คาบสอน
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <th className="text-left font-semibold px-4 py-3 w-36 border-r border-slate-200">
                    คาบ / เวลา
                  </th>
                  {SCHOOL_DAY_OPTIONS.slice(0, 5).map((d) => (
                    <th
                      key={d.dayOfWeek}
                      className={`text-center font-semibold px-3 py-3 border-r border-slate-200 last:border-r-0 ${
                        d.dayOfWeek === dayOfWeek ? 'bg-sky-50/70 text-[#0F3D5E]' : ''
                      }`}
                    >
                      {d.label} {d.dayOfWeek === dayOfWeek ? '(วันนี้)' : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedPeriods.map((p) => (
                  <tr key={p.periodNumber}>
                    <td className="px-4 py-3 border-r border-slate-200 align-top">
                      <p className="font-semibold text-slate-900">{p.label}</p>
                      <p className="font-mono tabular-nums text-[11px] text-slate-500">
                        {p.startTime}–{p.endTime}
                      </p>
                    </td>
                    {SCHOOL_DAY_OPTIONS.slice(0, 5).map((d) => {
                      const cellSlots = weeklyScheduleSlots.filter(
                        (s) => s.dayOfWeek === d.dayOfWeek && s.periodNumber === p.periodNumber
                      );
                      return (
                        <td
                          key={d.dayOfWeek}
                          className={`p-2 border-r border-slate-200 last:border-r-0 align-top space-y-1.5 ${
                            d.dayOfWeek === dayOfWeek ? 'bg-sky-50/20' : ''
                          }`}
                        >
                          {cellSlots.length === 0 ? (
                            <span className="block text-center text-[11px] text-slate-300 py-3">
                              —
                            </span>
                          ) : (
                            cellSlots.map((slot) => {
                              const sess =
                                d.dayOfWeek === dayOfWeek ? sessionBySlotToday.get(slot.id) : undefined;
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedSlotId(slot.id);
                                    setSubTab('checkin');
                                  }}
                                  className="w-full text-left p-2 rounded-xl border border-slate-200 bg-white hover:border-[#0F3D5E] space-y-0.5 cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-semibold text-[#0F3D5E]">
                                      {slot.classroom}
                                    </span>
                                    {sess && (
                                      <span className="text-[10px] font-semibold text-emerald-700">
                                        {sess.isCancelled ? 'งดสอน' : 'เช็คแล้ว'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-medium text-slate-900 truncate">
                                    {slot.subjectCode} {slot.subjectName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {slot.teacherName}
                                  </p>
                                </button>
                              );
                            })
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Save / Confirm Period Attendance Modal */}
      {showSaveConfirmModal && activeSlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-period-confirm-title"
          onClick={() => {
            if (!saving) setShowSaveConfirmModal(false);
          }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <h3 id="save-period-confirm-title" className="text-base font-bold text-slate-900">
                    {activeSession
                      ? `ยืนยันอัปเดตเช็คชื่อคาบที่ ${activeSlot.periodNumber}`
                      : `ยืนยันและบันทึกคาบที่ ${activeSlot.periodNumber}`}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {formatThaiDate(selectedDate)} · {activeSlot.classroom} · {activeSlot.subjectCode}{' '}
                    {activeSlot.subjectName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowSaveConfirmModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                aria-label="ปิดหน้าต่างยืนยัน"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                กรุณาตรวจสอบสรุปยอดการเข้าเรียนประจำคาบก่อนกดยืนยันบันทึกข้อมูลลงระบบ:
              </p>

              <div className="grid grid-cols-5 gap-2">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-center">
                  <p className="text-[11px] text-slate-500">ทั้งหมด</p>
                  <p className="font-mono tabular-nums text-base font-bold text-slate-900">
                    {counts.total}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-center">
                  <p className="text-[11px] text-emerald-700">มาเรียน</p>
                  <p className="font-mono tabular-nums text-base font-bold text-emerald-900">
                    {counts.present}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-center">
                  <p className="text-[11px] text-amber-700">สาย</p>
                  <p className="font-mono tabular-nums text-base font-bold text-amber-900">
                    {counts.late}
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 border border-sky-200 p-2.5 text-center">
                  <p className="text-[11px] text-sky-700">ลา</p>
                  <p className="font-mono tabular-nums text-base font-bold text-sky-900">
                    {counts.leave}
                  </p>
                </div>
                <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-center">
                  <p className="text-[11px] text-red-700">ขาด</p>
                  <p className="font-mono tabular-nums text-base font-bold text-red-900">
                    {counts.absent}
                  </p>
                </div>
              </div>

              {counts.truant > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                  <span>
                    พบนักเรียนเข้าข่ายเสี่ยงหนีเรียน <strong>{counts.truant} คน</strong>{' '}
                    (เช็คชื่อมาหน้าเสาธง แต่ขาดเรียนในคาบนี้) ระบบจะส่งข้อมูลเข้าหน้าติดตามขาดคาบอัตโนมัติ
                  </span>
                </div>
              )}

              {(teachingNote.trim() || isSubstitute) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                  {isSubstitute && (
                    <p className="font-semibold text-[#0F3D5E]">• บันทึกในฐานะผู้สอนแทน / เช็คแทน</p>
                  )}
                  {teachingNote.trim() && (
                    <p>
                      <span className="font-medium text-slate-600">บันทึกการสอน:</span>{' '}
                      {teachingNote.trim()}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowSaveConfirmModal(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-medium text-slate-700 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSavePeriodSubmit}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving
                  ? 'กำลังบันทึก...'
                  : activeSession
                    ? 'ยืนยันอัปเดตข้อมูล'
                    : 'ยืนยันและบันทึกข้อมูล'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel / Activity Modal */}
      {showCancelModal && activeSlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {activeSession?.isCancelled
                ? 'เปิดการเรียนการสอนปกติ'
                : 'กำหนดคาบกิจกรรม / งดการสอน'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {activeSession?.isCancelled
                ? `ต้องการยกเลิกสถานะงดสอนสำหรับคาบที่ ${activeSlot.periodNumber} (${activeSlot.classroom} · ${activeSlot.subjectName}) ใช่หรือไม่?`
                : `คาบที่ ${activeSlot.periodNumber} (${activeSlot.classroom} · ${activeSlot.subjectName}) จะไม่ถูกนำไปนับเป็นตัวหารเกณฑ์เวลาเรียน 80%`}
            </p>
            {!activeSession?.isCancelled && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  สาเหตุการงดสอน / ชื่อกิจกรรม
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  placeholder="เช่น กิจกรรมวันไหว้ครู, สอบกลางภาค, ทัศนศึกษา"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                ปิด
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleConfirmCancelPeriod}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0F3D5E] text-white text-xs font-semibold cursor-pointer"
              >
                {cancelling ? 'กำลังบันทึก...' : 'ยืนยัน'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Behavior Modal */}
      <AnimatePresence>
        {behaviorStudent && (
          <motion.div
            key="class-behavior-modal-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            onClick={() => !savingBehavior && setBehaviorStudent(null)}
          >
            <motion.form
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleRecordBehaviorSubmit}
              className="bg-white/95 backdrop-blur-md rounded-[28px] border border-white/80 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.22),0_8px_24px_-8px_rgba(15,23,42,0.10)] max-w-md w-full overflow-hidden"
            >
              <div className="px-6 pt-5 pb-4 border-b border-slate-200/70 bg-gradient-to-b from-slate-50/90 to-white/60 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">บันทึกพฤติกรรมในชั้นเรียน</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {behaviorStudent.fullName} · {behaviorStudent.classroom}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBehaviorStudent(null)}
                  className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  aria-label="ปิดหน้าต่าง"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    ตัวชี้วัดพฤติกรรม *
                  </label>
                  <select
                    required
                    value={selectedIndicatorId}
                    onChange={(e) => setSelectedIndicatorId(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/90 focus:bg-white text-xs focus:outline-none focus:border-[#0F3D5E]"
                  >
                    {behaviorIndicators
                      .filter((i) => i.active)
                      .map((ind) => (
                        <option key={ind.id} value={ind.id}>
                          [{ind.type === 'merit' ? `+${ind.points}` : `-${ind.points}`}] {ind.title}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">รายละเอียดเพิ่มเติม</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={behaviorNote}
                    onChange={(e) => setBehaviorNote(e.target.value)}
                    placeholder={`คาบที่ ${activeSlot?.periodNumber || ''} (${activeSlot?.subjectName || ''})`}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/90 focus:bg-white text-sm focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
              </div>
              <div className="px-6 py-4 border-t border-slate-200/70 flex justify-end gap-2 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => setBehaviorStudent(null)}
                  className="min-h-[40px] px-4 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium cursor-pointer transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingBehavior}
                  className="min-h-[40px] px-5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  {savingBehavior ? 'กำลังบันทึก...' : 'บันทึกพฤติกรรม'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR Scanner Modal for Classroom Check-in */}
      {showQrScanner && (
        <GateQRScannerModal
          students={enrolledStudents}
          dayRecords={flagpoleDayRecords}
          onRecordScan={async (student, status, note) => {
            setStudentDraftStatus(
              student.id,
              status,
              note || `สแกน QR เข้าคาบที่ ${activeSlot?.periodNumber || ''}`
            );
          }}
          onClose={() => setShowQrScanner(false)}
        />
      )}

      {/* Motion Graphic Quick Picker Pop-up when tapping a student's name */}
      <AttendanceQuickPickerModal
        student={pickerRow?.student ?? null}
        currentStatus={pickerRow?.status ?? 'present'}
        currentNote={pickerRow?.note ?? ''}
        contextLabel={
          activeSlot
            ? `คาบ ${activeSlot.periodNumber} · ${activeSlot.subjectCode}`
            : undefined
        }
        flagpoleStatus={pickerRow?.flagpoleStatus}
        isTruantSuspect={pickerRow?.isTruantSuspect ?? false}
        locked={effectiveLocked}
        lockedReason={
          archiveLocked
            ? 'ภาคเรียนปัจจุบันถูกปิดและล็อกข้อมูลถาวรแล้ว (โหมดอ่านอย่างเดียว)'
            : undefined
        }
        onSelectStatus={(status, note) => {
          if (!pickerRow) return;
          setStudentDraftStatus(pickerRow.student.id, status, note);
        }}
        onSaveNoteOnly={(status, note) => {
          if (!pickerRow) return;
          setStudentDraftStatus(pickerRow.student.id, status, note);
        }}
        onOpenBehavior={
          !effectiveLocked && pickerRow && onRecordQuickBehavior && behaviorIndicators.length > 0
            ? () => {
                setBehaviorStudent(pickerRow.student);
                setSelectedIndicatorId(behaviorIndicators.find((i) => i.active)?.id || '');
                setBehaviorNote('');
              }
            : undefined
        }
        onClose={() => setPickerStudentId(null)}
      />
    </div>
  );
}
