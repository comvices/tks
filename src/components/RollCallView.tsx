import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ListChecks,
  Lock,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AttendanceDay,
  AttendanceRecord,
  AttendanceStatus,
  EffectiveStudentAttendance,
  PdpaConsentRecord,
  STATUS_META,
  Student,
} from '../types/attendance';
import { copyTextToClipboard } from '../services/lineNotificationService';
import type { ConfirmDailySummaryResult } from '../services/attendanceService';
import { parseClassroomName, sortStudentsByClassAndNumber } from '../utils/classrooms';
import { formatThaiDate } from '../utils/thaiDates';
import { FlagpoleSceneGraphic } from './FlagpoleSceneGraphic';
import {
  NoteGraphicIcon,
  PresetGraphicGlyph,
  QUICK_NOTE_PRESETS,
  StatusGraphicIcon,
} from './AttendanceStatusGraphics';
import { AttendanceQuickPickerModal } from './AttendanceQuickPickerModal';
import { GateQRScannerModal } from './StudentQRToolsModal';

interface RollCallViewProps {
  selectedDate: string;
  students: Student[];
  classrooms: string[];
  dayRecords: AttendanceRecord[];
  currentDaySummary?: AttendanceDay;
  loading: boolean;
  isAdvisor?: boolean;
  isSemesterLocked?: boolean;
  isAdmin?: boolean;
  pdpaConsentsByStudent?: Record<string, PdpaConsentRecord>;
  canManagePdpa?: boolean;
  onOpenPdpaConsent?: (student: Student) => void;
  onUpdateStatus: (
    student: Student,
    status: AttendanceStatus,
    note: string
  ) => Promise<{
    notifiedParent: boolean;
    lineText?: string;
  }>;
  onConfirmDailySummary: (
    classroom?: string,
    notifyParents?: boolean
  ) => Promise<ConfirmDailySummaryResult>;
  onPrepareClassroomLineSummary: (
    classroom: string
  ) => Promise<{ ok: boolean; text: string; error?: string }>;
}

interface ToastState {
  message: string;
  variant?: 'success' | 'error';
  copyText?: string;
}

const STATUS_POP_EFFECT: Record<
  AttendanceStatus,
  { label: string; badgeClass: string; ringClass: string }
> = {
  present: {
    label: 'มาปกติ',
    badgeClass: 'bg-emerald-600 text-white',
    ringClass: 'ring-emerald-400/50',
  },
  late: {
    label: 'มาสาย',
    badgeClass: 'bg-amber-500 text-white',
    ringClass: 'ring-amber-400/50',
  },
  leave: {
    label: 'ลา',
    badgeClass: 'bg-sky-600 text-white',
    ringClass: 'ring-sky-400/50',
  },
  absent: {
    label: 'ขาดเรียน',
    badgeClass: 'bg-red-600 text-white',
    ringClass: 'ring-red-400/50',
  },
};

export function RollCallView({
  selectedDate,
  students,
  classrooms,
  dayRecords,
  currentDaySummary,
  loading,
  isAdvisor = false,
  isSemesterLocked = false,
  isAdmin = false,
  pdpaConsentsByStudent,
  canManagePdpa = false,
  onOpenPdpaConsent,
  onUpdateStatus,
  onConfirmDailySummary,
  onPrepareClassroomLineSummary,
}: RollCallViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const readOnlyArchive = Boolean(isSemesterLocked && !isAdmin);

  const [selectedGrade, setSelectedGrade] = useState<string>('');
  const [selectedRoom, setSelectedRoom] = useState<string>('');
  const [rollCallMode, setRollCallMode] = useState<'list' | 'step'>('list');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [stepCompletedRoom, setStepCompletedRoom] = useState<boolean>(false);
  const [showQrScanner, setShowQrScanner] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingStudentId, setPendingStudentId] = useState<string | null>(null);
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

  const [confirmingDay, setConfirmingDay] = useState(false);
  const [celebrateDay, setCelebrateDay] = useState(false);
  const [confirmSummaryMeta, setConfirmSummaryMeta] = useState<{
    subtitle: string;
    copyText?: string;
  } | null>(null);
  const [sendingRoomSummary, setSendingRoomSummary] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [pickerStudentId, setPickerStudentId] = useState<string | null>(null);

  const gradeGroups = useMemo(() => {
    const map = new Map<
      string,
      Array<{ displayName: string; roomNumber: string; studentCount: number }>
    >();
    const activeStudents = students.filter((s) => s.active);
    for (const roomDisplayName of classrooms) {
      const parsed = parseClassroomName(roomDisplayName);
      const list = map.get(parsed.gradeLevel) || [];
      const studentCount = activeStudents.filter((s) => s.classroom === roomDisplayName).length;
      list.push({
        displayName: roomDisplayName,
        roomNumber: parsed.roomNumber,
        studentCount,
      });
      map.set(parsed.gradeLevel, list);
    }
    return Array.from(map.entries()).map(([gradeLevel, rooms]) => ({
      gradeLevel,
      rooms,
      totalStudents: rooms.reduce((sum, r) => sum + r.studentCount, 0),
    }));
  }, [classrooms, students]);

  // Smart auto-default to the first available grade & its first room so teachers can start in 0–1 tap
  const activeSelectedGrade = useMemo(() => {
    if (gradeGroups.some((g) => g.gradeLevel === selectedGrade)) {
      return selectedGrade;
    }
    return gradeGroups[0]?.gradeLevel || '';
  }, [gradeGroups, selectedGrade]);

  const activeGradeRooms = useMemo(
    () => gradeGroups.find((g) => g.gradeLevel === activeSelectedGrade)?.rooms || [],
    [gradeGroups, activeSelectedGrade]
  );

  const activeSelectedRoom = useMemo(() => {
    if (activeGradeRooms.some((r) => r.displayName === selectedRoom)) {
      return selectedRoom;
    }
    return activeGradeRooms[0]?.displayName || '';
  }, [activeGradeRooms, selectedRoom]);

  const handleSelectGrade = (gradeLevel: string) => {
    setSelectedGrade(gradeLevel);
    const firstRoom = gradeGroups.find((g) => g.gradeLevel === gradeLevel)?.rooms[0]?.displayName || '';
    setSelectedRoom(firstRoom);
    setStatusFilter('ALL');
    setSearchTerm('');
    setEditingNoteId(null);
    setStepIndex(0);
    setStepCompletedRoom(false);
  };

  const handleSelectRoom = (roomDisplayName: string) => {
    setSelectedRoom(roomDisplayName);
    setStatusFilter('ALL');
    setSearchTerm('');
    setEditingNoteId(null);
    setStepIndex(0);
    setStepCompletedRoom(false);
  };

  const showToast = (
    msg: string,
    extra?: { variant?: 'success' | 'error'; copyText?: string }
  ) => {
    const nextToast: ToastState = { message: msg, variant: 'success', ...extra };
    setToast(nextToast);
    setTimeout(() => {
      setToast((prev) => (prev === nextToast ? null : prev));
    }, 6500);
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

  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of dayRecords) {
      map.set(r.studentId, r);
    }
    return map;
  }, [dayRecords]);

  // Every active student defaults to 'present' (มาเรียนปกติ)
  const effectiveList: EffectiveStudentAttendance[] = useMemo(() => {
    return sortStudentsByClassAndNumber(students.filter((s) => s.active)).map((student) => {
      const rec = recordMap.get(student.id);
      return {
        student,
        status: rec ? rec.status : 'present',
        note: rec ? rec.note : '',
        facePhotoDataUrl: rec ? rec.facePhotoDataUrl : '',
        faceVerified: rec ? rec.faceVerified : false,
        verifiedAtIso: rec ? rec.verifiedAtIso : '',
        parentNotified: rec ? rec.parentNotified : false,
        recordedByName: rec ? rec.recordedByName : '',
        hasExplicitRecord: Boolean(rec),
      };
    });
  }, [students, recordMap]);

  const roomRoster = useMemo(() => {
    if (!activeSelectedRoom) return [];
    return effectiveList.filter((item) => item.student.classroom === activeSelectedRoom);
  }, [effectiveList, activeSelectedRoom]);

  const counts = useMemo(() => {
    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;

    for (const item of roomRoster) {
      if (item.status === 'present') present += 1;
      else if (item.status === 'late') late += 1;
      else if (item.status === 'leave') leave += 1;
      else if (item.status === 'absent') absent += 1;
    }

    return {
      total: roomRoster.length,
      present,
      late,
      leave,
      absent,
    };
  }, [roomRoster]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return roomRoster.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (
        q &&
        !item.student.fullName.toLowerCase().includes(q) &&
        !item.student.studentCode.toLowerCase().includes(q) &&
        !item.student.parentName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [roomRoster, statusFilter, searchTerm]);

  const safeStepIndex = roomRoster.length > 0 ? Math.min(stepIndex, roomRoster.length - 1) : 0;
  const currentStepItem = roomRoster[safeStepIndex];
  const pickerItem = useMemo(
    () => roomRoster.find((r) => r.student.id === pickerStudentId) || null,
    [roomRoster, pickerStudentId]
  );

  const handleStatusTap = async (
    item: EffectiveStudentAttendance,
    nextStatus: AttendanceStatus,
    advanceStep = false
  ) => {
    if (readOnlyArchive) {
      showToast('ภาคเรียนนี้ถูกปิดและล็อกการแก้ไขแล้ว (ดูข้อมูลได้อย่างเดียว)', { variant: 'error' });
      return;
    }
    setPendingStudentId(item.student.id);
    try {
      await onUpdateStatus(item.student, nextStatus, item.note);
      triggerPopEffect(item.student.id, nextStatus);
      showToast(`เช็คชื่อ ${item.student.fullName}: "${STATUS_META[nextStatus].label}" เรียบร้อย`);

      if (advanceStep) {
        if (safeStepIndex + 1 < roomRoster.length) {
          setStepIndex(safeStepIndex + 1);
        } else {
          setStepCompletedRoom(true);
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกสถานะการเช็คชื่อได้ กรุณาลองใหม่อีกครั้ง',
        { variant: 'error' }
      );
    } finally {
      setPendingStudentId(null);
    }
  };

  const handleSaveNoteText = async (
    item: EffectiveStudentAttendance,
    nextNote: string,
    closeDrawer = true
  ) => {
    if (readOnlyArchive) {
      showToast('ภาคเรียนนี้ถูกปิดและล็อกการแก้ไขแล้ว (ดูข้อมูลได้อย่างเดียว)', { variant: 'error' });
      return;
    }
    setPendingStudentId(item.student.id);
    try {
      await onUpdateStatus(item.student, item.status, nextNote.trim());
      setNoteDraft(nextNote.trim());
      if (closeDrawer) {
        setEditingNoteId(null);
      }
      triggerPopEffect(item.student.id, item.status);
      showToast(
        nextNote.trim()
          ? `บันทึกหมายเหตุ "${nextNote.trim()}" ของ ${item.student.fullName} เรียบร้อย`
          : `ล้างหมายเหตุของ ${item.student.fullName} แล้ว`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกหมายเหตุได้ กรุณาลองใหม่อีกครั้ง',
        { variant: 'error' }
      );
    } finally {
      setPendingStudentId(null);
    }
  };

  const handleSaveNote = async (item: EffectiveStudentAttendance) => {
    await handleSaveNoteText(item, noteDraft, true);
  };

  const handleConfirmDay = async () => {
    if (readOnlyArchive) {
      showToast('ภาคเรียนนี้ถูกปิดและล็อกการแก้ไขแล้ว (ดูข้อมูลได้อย่างเดียว)', { variant: 'error' });
      return;
    }
    setConfirmingDay(true);
    try {
      const res = await onConfirmDailySummary(activeSelectedRoom || undefined, false);
      const roomLabel = activeSelectedRoom ? `ห้อง ${activeSelectedRoom}` : 'ทั้งโรงเรียน';
      const lineSummaryText = res.lineText;

      const subtitle = 'ข้อมูลถูกซิงค์ขึ้นฐานข้อมูลคลาวด์และอัปเดตแดชบอร์ดผู้บริหารเรียลไทม์แล้ว';
      const toastMsg = activeSelectedRoom
        ? `ยืนยันส่งยอดเช็คชื่อ${roomLabel} วันที่ ${formatThaiDate(selectedDate)} เรียบร้อยแล้ว`
        : `ยืนยันส่งยอดการเช็คชื่อหน้าเสาธง ${formatThaiDate(selectedDate)} เรียบร้อยแล้ว`;

      setConfirmSummaryMeta({
        subtitle,
        copyText: lineSummaryText,
      });
      setCelebrateDay(true);
      window.setTimeout(() => {
        setCelebrateDay(false);
      }, lineSummaryText ? 9000 : 4500);

      showToast(toastMsg, {
        copyText: lineSummaryText,
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'ไม่สามารถยืนยันยอดประจำวันได้ กรุณาลองใหม่อีกครั้ง',
        { variant: 'error' }
      );
    } finally {
      setConfirmingDay(false);
    }
  };

  const handleCopyRoomLineSummary = async () => {
    if (!activeSelectedRoom) return;
    setSendingRoomSummary(true);
    try {
      const res = await onPrepareClassroomLineSummary(activeSelectedRoom);
      const copied = res.text ? await copyTextToClipboard(res.text) : false;
      showToast(
        copied
          ? `คัดลอกข้อความสรุปห้อง ${activeSelectedRoom} ลงคลิปบอร์ดแล้ว`
          : `สร้างข้อความสรุปห้อง ${activeSelectedRoom} แล้ว — กดปุ่ม "คัดลอกข้อความ LINE" ด้านขวา`,
        {
          copyText: res.text,
        }
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'ไม่สามารถจัดเตรียมข้อความสรุปสำหรับ LINE ได้',
        { variant: 'error' }
      );
    } finally {
      setSendingRoomSummary(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Live Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3 ${
              toast.variant === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.variant === 'error' ? (
                <AlertCircle className="w-5 h-5 text-red-700 shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {toast.copyText && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(toast.copyText || '');
                    if (ok) {
                      showToast('คัดลอกข้อความสำหรับส่ง LINE เรียบร้อยแล้ว', {
                        copyText: toast.copyText,
                      });
                    }
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0F3D5E] hover:bg-[#0c314c] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  คัดลอกข้อความ LINE
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className={`text-xs font-medium hover:underline shrink-0 cursor-pointer px-1 ${
                  toast.variant === 'error' ? 'text-red-800' : 'text-emerald-800'
                }`}
              >
                ปิด
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Celebration Banner on Daily Confirmation */}
      <AnimatePresence>
        {celebrateDay && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-600 to-teal-700 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold">
                  บันทึกยอดเช็คชื่อหน้าเสาธงประจำวันสำเร็จ!
                </p>
                <p className="text-xs text-emerald-100">
                  {confirmSummaryMeta?.subtitle ||
                    'ข้อมูลถูกซิงค์ขึ้นฐานข้อมูลคลาวด์และอัปเดตแดชบอร์ดผู้บริหารเรียลไทม์แล้ว'}
                </p>
              </div>
            </div>
            {confirmSummaryMeta?.copyText && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(confirmSummaryMeta.copyText || '');
                    if (ok) {
                      showToast('คัดลอกสรุปส่ง LINE อีกครั้งเรียบร้อยแล้ว', {
                        copyText: confirmSummaryMeta.copyText,
                      });
                    }
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  คัดลอกสรุปส่ง LINE อีกครั้ง
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {readOnlyArchive && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-950 flex items-center gap-3">
          <Lock className="w-5 h-5 text-rose-700 shrink-0" />
          <div>
            <p className="font-semibold">
              ภาคเรียนปัจจุบันถูกปิดและล็อกข้อมูลถาวรแล้ว (โหมดอ่านอย่างเดียว)
            </p>
            <p className="text-xs text-rose-800 mt-0.5">
              ผู้ดูแลระบบได้ปิดภาคเรียนนี้แล้ว จึงไม่สามารถแก้ไขการเช็คชื่อหน้าเสาธงหรือส่งยอดเพิ่มเติมได้
            </p>
          </div>
        </div>
      )}

      {currentDaySummary?.isHoliday && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-950 flex items-center gap-3">
          <Clock className="w-5 h-5 text-amber-700 shrink-0" />
          <div>
            <p className="font-semibold">
              วันที่ {formatThaiDate(selectedDate)} ถูกกำหนดเป็นวันหยุด / งดกิจกรรมหน้าเสาธง
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              สาเหตุ: {currentDaySummary.holidayReason || 'วันหยุดราชการ / วันงดกิจกรรม'} (สถิติวันนี้จะไม่ถูกนำไปเฉลี่ยในอัตราการมาเรียน)
            </p>
          </div>
        </div>
      )}

      {/* Top Action Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              เช็คชื่อหน้าเสาธง · {formatThaiDate(selectedDate)}
            </h2>
            {activeSelectedRoom &&
              currentDaySummary?.submittedRooms?.includes(activeSelectedRoom) && (
                <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ส่งยอดห้อง {activeSelectedRoom} แล้ว
                </span>
              )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
            <span className="xl:hidden">
              แตะรายชื่อเพื่อเช็คสถานะ (ค่าเริ่มต้น:{' '}
              <span className="font-semibold text-emerald-700">มาปกติ</span>)
            </span>
            <span className="hidden xl:inline">
              ค่าเริ่มต้นทุกคนเป็น{' '}
              <span className="font-semibold text-emerald-700">มาเรียนปกติ</span> — แตะชื่อนักเรียนเพื่อเปิดการ์ดกราฟิกเลือกสถานะ หรือแตะปุ่มด้านขวาได้ทันที
            </span>
          </p>
        </div>

        {/* Mobile & Tablet (< lg): Clean 2-button bar (Confirm Send + Copy for LINE only) */}
        <div className="lg:hidden grid grid-cols-2 gap-2.5 shrink-0">
          <motion.button
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            type="button"
            disabled={readOnlyArchive || confirmingDay || effectiveList.length === 0}
            onClick={() => handleConfirmDay()}
            className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>{confirmingDay ? 'กำลังบันทึก...' : 'ยืนยันการส่ง'}</span>
          </motion.button>

          <motion.button
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            type="button"
            disabled={sendingRoomSummary || counts.total === 0}
            onClick={() => {
              if (!activeSelectedRoom) {
                showToast('กรุณาเลือกห้องเรียนก่อนคัดลอกส่ง LINE', { variant: 'error' });
                return;
              }
              handleCopyRoomLineSummary();
            }}
            className="min-h-[46px] px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Copy className="w-4 h-4 shrink-0" />
            <span>{sendingRoomSummary ? 'กำลังคัดลอก...' : 'คัดลอกส่ง LINE'}</span>
          </motion.button>
        </div>

        {/* Desktop (lg+): Preserved full action controls */}
        <div className="hidden lg:flex flex-col items-stretch xl:items-end gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={readOnlyArchive || students.length === 0}
              onClick={() => setShowQrScanner(true)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#0F3D5E] shrink-0" />
              <span>สแกน QR / มาสาย</span>
            </button>

            {activeSelectedRoom && (
              <motion.button
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                type="button"
                disabled={sendingRoomSummary || counts.total === 0}
                onClick={handleCopyRoomLineSummary}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Copy className="w-4 h-4 shrink-0" />
                <span>
                  {sendingRoomSummary ? 'กำลังคัดลอก...' : `คัดลอกสรุปส่ง LINE (${activeSelectedRoom})`}
                </span>
              </motion.button>
            )}

            <motion.button
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              type="button"
              disabled={readOnlyArchive || confirmingDay || effectiveList.length === 0}
              onClick={() => handleConfirmDay()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>
                {confirmingDay
                  ? 'กำลังบันทึก...'
                  : activeSelectedRoom
                    ? `ยืนยันส่งยอดห้อง ${activeSelectedRoom}`
                    : 'ยืนยันส่งยอดประจำวัน'}
              </span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Room Switcher: Hidden completely for single-room homeroom teachers; compact bar for multi-room advisors; 2-step switcher for school-wide staff */}
      {isAdvisor && classrooms.length > 1 && (
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 mr-1">
            ห้องที่รับผิดชอบ:
          </span>
          {classrooms.map((roomDisplayName) => {
            const selected = activeSelectedRoom === roomDisplayName;
            const isSubmitted = Boolean(
              currentDaySummary?.submittedRooms?.includes(roomDisplayName)
            );
            const count = students.filter((s) => s.active && s.classroom === roomDisplayName).length;
            return (
              <motion.button
                key={roomDisplayName}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                type="button"
                onClick={() => handleSelectRoom(roomDisplayName)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  selected
                    ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                    : isSubmitted
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isSubmitted && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{roomDisplayName}</span>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    selected ? 'text-sky-100' : 'text-slate-400'
                  }`}
                >
                  · {count} คน
                </span>
              </motion.button>
            );
          })}
        </div>
      )}

      {!isAdvisor && (gradeGroups.length > 1 || classrooms.length > 1) && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          {/* Row 1: Grade Levels */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 mr-1">
              1. ระดับชั้น:
            </span>
            {gradeGroups.map((group) => {
              const selected = activeSelectedGrade === group.gradeLevel;
              return (
                <motion.button
                  key={group.gradeLevel}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                  type="button"
                  onClick={() => handleSelectGrade(group.gradeLevel)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    selected
                      ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{group.gradeLevel}</span>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      selected ? 'text-sky-100' : 'text-slate-400'
                    }`}
                  >
                    ({group.rooms.length})
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* Row 2: Rooms in Selected Grade */}
          {activeSelectedGrade && (
            <div className="pt-2.5 border-t border-slate-100 flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0 mr-1">
                2. ห้องเรียน ({activeSelectedGrade}):
              </span>
              {activeGradeRooms.map((room) => {
                const selected = activeSelectedRoom === room.displayName;
                const isSubmitted = Boolean(
                  currentDaySummary?.submittedRooms?.includes(room.displayName)
                );
                return (
                  <motion.button
                    key={room.displayName}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                    type="button"
                    onClick={() => handleSelectRoom(room.displayName)}
                    className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      selected
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : isSubmitted
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isSubmitted && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>ห้อง {room.roomNumber}</span>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        selected
                          ? 'text-emerald-100'
                          : isSubmitted
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                      }`}
                    >
                      · {room.studentCount} คน
                    </span>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Animated Morning Flagpole Graphic + Live Gauge */}
      {activeSelectedGrade && activeSelectedRoom && (
        <FlagpoleSceneGraphic
          gradeLabel={activeSelectedGrade}
          roomLabel={activeSelectedRoom}
          total={counts.total}
          present={counts.present}
          late={counts.late}
          leave={counts.leave}
          absent={counts.absent}
          isSubmitted={Boolean(currentDaySummary?.submittedRooms?.includes(activeSelectedRoom))}
          rosterStatuses={roomRoster.map((r) => r.status)}
        />
      )}

      {/* Interactive 4-Column Status Filter Bar (Sleek Strip on Phone/Tablet, Detailed Cards on xl+) */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 xl:gap-3">
        {(
          [
            {
              key: 'present' as AttendanceStatus,
              label: 'มาเรียนปกติ',
              shortLabel: 'มา',
              count: counts.present,
              suffix: `/ ${counts.total} คน`,
              textClass: 'text-emerald-800',
              activeBorder: 'border-emerald-400 bg-emerald-50/80 ring-2 ring-emerald-500/20',
              barClass: 'bg-emerald-600',
            },
            {
              key: 'late' as AttendanceStatus,
              label: 'มาสาย',
              shortLabel: 'สาย',
              count: counts.late,
              suffix: 'คน',
              textClass: 'text-amber-700',
              activeBorder: 'border-amber-400 bg-amber-50/80 ring-2 ring-amber-500/20',
              barClass: 'bg-amber-500',
            },
            {
              key: 'leave' as AttendanceStatus,
              label: 'ลากิจ / ลาป่วย',
              shortLabel: 'ลา',
              count: counts.leave,
              suffix: 'คน',
              textClass: 'text-sky-800',
              activeBorder: 'border-sky-400 bg-sky-50/80 ring-2 ring-sky-500/20',
              barClass: 'bg-sky-600',
            },
            {
              key: 'absent' as AttendanceStatus,
              label: 'ขาดเรียน',
              shortLabel: 'ขาด',
              count: counts.absent,
              suffix: 'คน',
              textClass: 'text-red-700',
              activeBorder: 'border-red-400 bg-red-50/80 ring-2 ring-red-500/20',
              barClass: 'bg-red-600',
            },
          ] as const
        ).map((card) => {
          const isSelectedFilter = statusFilter === card.key;
          const pct = counts.total > 0 ? Math.round((card.count / counts.total) * 100) : 0;
          return (
            <motion.button
              key={card.key}
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
              onClick={() => {
                setRollCallMode('list');
                setStatusFilter((prev) => (prev === card.key ? 'ALL' : card.key));
              }}
              aria-pressed={isSelectedFilter}
              title={isSelectedFilter ? 'คลิกเพื่อแสดงทุกคน' : `คลิกเพื่อกรองเฉพาะ${card.label}`}
              className={`text-left rounded-xl xl:rounded-2xl border p-2.5 sm:p-3 xl:p-4 transition-all cursor-pointer space-y-1 xl:space-y-2.5 ${
                isSelectedFilter
                  ? card.activeBorder
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] sm:text-xs font-medium text-slate-600 truncate">
                  <span className="sm:hidden">{card.shortLabel}</span>
                  <span className="hidden sm:inline">{card.label}</span>
                </span>
                <StatusGraphicIcon status={card.key} active={isSelectedFilter} size="sm" />
              </div>
              <div className="flex items-baseline justify-between gap-1">
                <p className={`text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums ${card.textClass}`}>
                  {card.count}
                  <span className="hidden xl:inline text-xs font-normal text-slate-500 ml-1.5 font-sans">
                    {card.suffix}
                  </span>
                </p>
                <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-slate-400">{pct}%</span>
              </div>
              <div className="hidden xl:block h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className={`h-full rounded-full ${card.barClass}`}
                />
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Unified Clean Workspace Toolbar (Mode Switcher + Search + Active Filter Reset) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setRollCallMode('list')}
              className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                rollCallMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-4 h-4 shrink-0" />
              รายชื่อทั้งห้อง
            </button>
            <button
              type="button"
              onClick={() => {
                setRollCallMode('step');
                setStatusFilter('ALL');
                setStepIndex(0);
                setStepCompletedRoom(false);
              }}
              className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                rollCallMode === 'step'
                  ? 'bg-[#0F3D5E] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              เรียกชื่อทีละคน
            </button>
          </div>

          {rollCallMode === 'list' && statusFilter !== 'ALL' && (
            <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
              <span>
                กรอง: <strong className="text-slate-800">{STATUS_META[statusFilter].shortLabel}</strong> (
                <span className="font-mono tabular-nums">{filteredList.length}</span>)
              </span>
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className="text-[#0F3D5E] font-semibold hover:underline cursor-pointer whitespace-nowrap"
              >
                แสดงทุกคน
              </button>
            </div>
          )}

          {rollCallMode === 'list' && statusFilter === 'ALL' && (
            <span className="hidden xl:inline text-xs text-slate-500">
              แสดงรายชื่อ{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-700">
                {filteredList.length}
              </span>{' '}
              คน
            </span>
          )}
        </div>

        {rollCallMode === 'list' && (
          <div className="relative w-full sm:w-64 lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหาชื่อ, รหัส, ผู้ปกครอง..."
              className="w-full min-h-[40px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/20 focus:border-[#0F3D5E] text-sm"
            />
          </div>
        )}
      </div>

      {/* Interactive Roll-Call Workspace */}
      {rollCallMode === 'step' ? (
        /* FAST 1-BY-1 FOCUS CARD ROLL CALL MODE */
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          {roomRoster.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                ยังไม่มีรายชื่อนักเรียนในห้อง {activeSelectedRoom}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {isAdvisor
                  ? 'กรุณาติดต่อผู้ดูแลระบบหรือฝ่ายกิจการนักเรียนเพื่อตรวจสอบรายชื่อนักเรียนในห้อง'
                  : 'สามารถเพิ่มนักเรียนหรือนำเข้า Excel ได้ที่เมนู "ทะเบียนนักเรียน"'}
              </p>
            </div>
          ) : stepCompletedRoom ? (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="py-6 text-center space-y-4 max-w-lg mx-auto"
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <Award className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900">
                  เช็คชื่อห้อง {activeSelectedRoom} ครบทั้ง {roomRoster.length} คนแล้ว!
                </h3>
                <p className="text-sm text-slate-600">
                  มาปกติ {counts.present} คน · มาสาย {counts.late} คน · ลา {counts.leave} คน · ขาดเรียน{' '}
                  {counts.absent} คน
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStepIndex(0);
                    setStepCompletedRoom(false);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium cursor-pointer"
                >
                  เช็คใหม่อีกครั้ง
                </button>
                <button
                  type="button"
                  onClick={() => setRollCallMode('list')}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium cursor-pointer"
                >
                  ดูรายชื่อทั้งห้อง
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDay()}
                  disabled={readOnlyArchive || confirmingDay}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  {confirmingDay ? 'กำลังบันทึก...' : 'ยืนยันส่งยอดประจำวัน'}
                </button>
              </div>
            </motion.div>
          ) : (
            currentStepItem && (
              <div className="max-w-xl mx-auto space-y-5">
                {/* Step Progress Bar & Interactive Quick-Jump Student Strip */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      เรียกชื่อทีละคน · ห้อง {activeSelectedRoom}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-700">
                      คนที่ {safeStepIndex + 1} / {roomRoster.length}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{
                        width: `${Math.round(((safeStepIndex + 1) / roomRoster.length) * 100)}%`,
                      }}
                      transition={{ duration: 0.25 }}
                      className="h-full bg-[#0F3D5E] rounded-full"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {roomRoster.map((rosterItem, idx) => {
                      const isCurrent = idx === safeStepIndex;
                      const dotColor =
                        rosterItem.status === 'present'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : rosterItem.status === 'late'
                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : rosterItem.status === 'leave'
                              ? 'border-sky-300 bg-sky-50 text-sky-800'
                              : 'border-red-300 bg-red-50 text-red-800';
                      return (
                        <button
                          key={rosterItem.student.id}
                          type="button"
                          onClick={() => setStepIndex(idx)}
                          title={`เลขที่ ${rosterItem.student.numberInRoom}: ${rosterItem.student.fullName}`}
                          className={`min-w-[32px] h-8 px-2 rounded-lg border text-xs font-mono tabular-nums font-semibold shrink-0 cursor-pointer transition-all ${
                            isCurrent
                              ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white scale-105'
                              : `${dotColor} hover:opacity-80`
                          }`}
                        >
                          {rosterItem.student.numberInRoom}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Animated Focus Student Card (non-blocking transition) */}
                <motion.div
                  key={currentStepItem.student.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6 space-y-5"
                >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-16 h-16 rounded-2xl bg-[#0F3D5E] text-white flex flex-col items-center justify-center shrink-0">
                          <span className="text-[10px] opacity-80">เลขที่</span>
                          <span className="text-2xl font-bold font-mono tabular-nums leading-none">
                            {currentStepItem.student.numberInRoom}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-xl font-bold text-slate-900 truncate">
                              {currentStepItem.student.fullName}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 ${
                                STATUS_META[currentStepItem.status].badgeClass
                              }`}
                            >
                              {STATUS_META[currentStepItem.status].label}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-500 mt-1">
                            รหัส {currentStepItem.student.studentCode} · ผู้ปกครอง:{' '}
                            {currentStepItem.student.parentName}
                          </p>
                          {currentStepItem.note && (
                            <p className="text-xs text-amber-800 mt-1 font-medium">
                              หมายเหตุ: {currentStepItem.note}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Large Tactile Tablet/Mobile Tap Buttons with Animated Graphics */}
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                      {(['present', 'late', 'leave', 'absent'] as AttendanceStatus[]).map((st) => {
                        const active = currentStepItem.status === st;
                        const isSaving = pendingStudentId === currentStepItem.student.id;
                        return (
                          <motion.button
                            key={st}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                            type="button"
                            disabled={readOnlyArchive || isSaving}
                            onClick={() => handleStatusTap(currentStepItem, st, true)}
                            className={`min-h-[72px] sm:min-h-[82px] px-1.5 sm:px-3 py-2 sm:py-3 rounded-2xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 flex flex-col items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                              active
                                ? STATUS_META[st].buttonActiveClass
                                : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            <StatusGraphicIcon status={st} active={active} size="lg" />
                            <span>{STATUS_META[st].shortLabel}</span>
                          </motion.button>
                        );
                      })}
                    </div>

                    {/* Step Mode Quick Illustrated Note Presets */}
                    <div className="pt-3 border-t border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                          <NoteGraphicIcon
                            hasNote={Boolean(currentStepItem.note)}
                            isOpen={editingNoteId === currentStepItem.student.id}
                          />
                          เหตุผล / หมายเหตุด่วน (แตะเพื่อบันทึก)
                        </span>
                        {currentStepItem.note && !readOnlyArchive && (
                          <button
                            type="button"
                            onClick={() => handleSaveNoteText(currentStepItem, '', false)}
                            className="text-[11px] text-slate-500 hover:text-red-700 underline cursor-pointer"
                          >
                            ล้างหมายเหตุ
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_NOTE_PRESETS.map((preset) => (
                          <motion.button
                            key={preset.id}
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                            type="button"
                            disabled={readOnlyArchive || pendingStudentId === currentStepItem.student.id}
                            onClick={() => handleSaveNoteText(currentStepItem, preset.text, false)}
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${preset.colorClass}`}
                          >
                            <PresetGraphicGlyph icon={preset.icon} />
                            <span>{preset.label}</span>
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  </motion.div>

                {/* Prev / Next Controls */}
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={safeStepIndex === 0}
                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    คนก่อนหน้า
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (safeStepIndex + 1 < roomRoster.length) {
                        setStepIndex((i) => i + 1);
                      } else {
                        setStepCompletedRoom(true);
                      }
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {safeStepIndex + 1 < roomRoster.length ? 'ข้ามไปคนถัดไป' : 'สรุปจบห้องนี้'}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      ) : (
        /* FULL ROOM LIST VIEW WITH TACTILE MICRO-INTERACTIONS */
        <div className="space-y-3">
          {/* Student Roster List */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100">
            {filteredList.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  ไม่พบรายชื่อนักเรียนในห้อง {activeSelectedRoom} ที่ตรงกับตัวกรอง
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {isAdvisor
                    ? 'ลองเปลี่ยนตัวกรองสถานะ หรือติดต่อผู้ดูแลระบบเพื่อตรวจสอบรายชื่อนักเรียนในห้อง'
                    : 'ลองเปลี่ยนตัวกรองสถานะ หรือเพิ่มนักเรียนในเมนูทะเบียนนักเรียน'}
                </p>
              </div>
            ) : (
              filteredList.map((item) => {
                const isSaving = pendingStudentId === item.student.id;
                const isEditingNote = editingNoteId === item.student.id;
                const popEffect =
                  recentPop?.studentId === item.student.id ? recentPop : null;

                return (
                  <div
                    key={item.student.id}
                    className="px-3.5 py-3 sm:px-5 sm:py-3.5 hover:bg-slate-50/70 transition-colors flex flex-col xl:flex-row xl:items-center justify-between gap-3 xl:gap-4 relative"
                  >
                    {/* Left: Clickable Animated Number Tile + Student Info (opens Motion Graphic Pop-up) */}
                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPickerStudentId(item.student.id)}
                        className="group w-full text-left flex items-center gap-3 sm:gap-3.5 rounded-xl p-1 -m-1 hover:bg-slate-100/80 transition-colors cursor-pointer"
                        title={`คลิกเพื่อเปิดการ์ดกราฟิกเช็คชื่อของ ${item.student.fullName}`}
                      >
                        <div className="relative shrink-0">
                          <motion.div
                            animate={
                              popEffect && !prefersReducedMotion
                                ? { scale: [1, 1.16, 1] }
                                : { scale: 1 }
                            }
                            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition-colors ${
                              item.status === 'present'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : item.status === 'late'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : item.status === 'leave'
                                    ? 'border-sky-200 bg-sky-50 text-sky-800'
                                    : 'border-red-200 bg-red-50 text-red-800'
                            } ${popEffect ? `ring-4 ${STATUS_POP_EFFECT[popEffect.status].ringClass}` : ''}`}
                          >
                            <span className="text-sm font-bold font-mono tabular-nums">
                              {item.student.numberInRoom}
                            </span>
                          </motion.div>

                          {/* Floating Pop Confirmation Badge on Tap (lightweight, no per-row AnimatePresence) */}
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
                                STATUS_POP_EFFECT[popEffect.status].badgeClass
                              }`}
                            >
                              <Check className="w-2.5 h-2.5" />
                              {STATUS_POP_EFFECT[popEffect.status].label}
                            </motion.span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm sm:text-base font-semibold text-slate-900 group-hover:text-[#0F3D5E] transition-colors truncate">
                              {item.student.fullName}
                            </p>
                            <span
                              className={`hidden xl:inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-medium shrink-0 ${
                                STATUS_META[item.status].badgeClass
                              }`}
                            >
                              {STATUS_META[item.status].label}
                            </span>
                            {pdpaConsentsByStudent?.[item.student.id]?.consentStatus === 'declined' && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-medium shrink-0"
                                title="ผู้ปกครองไม่ยินยอม PDPA"
                              >
                                <ShieldAlert className="w-3 h-3" />
                                PDPA: ไม่ยินยอม
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-x-1.5 text-xs text-slate-500 mt-0.5 truncate">
                            <span className="hidden xl:inline shrink-0">{item.student.classroom}</span>
                            <span className="hidden xl:inline" aria-hidden="true">·</span>
                            <span className="hidden xl:inline font-mono tabular-nums shrink-0">
                              เลขที่ {item.student.numberInRoom}
                            </span>
                            <span className="hidden xl:inline" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums shrink-0">
                              รหัส {item.student.studentCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">ผู้ปกครอง: {item.student.parentName}</span>
                          </div>

                          {item.note && (
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs mt-1">
                              <span className="text-slate-600 truncate max-w-full">
                                หมายเหตุ: {item.note}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Mobile & Tablet Touch-First Motion Graphic Indicator */}
                        <div className="flex xl:hidden items-center gap-2 shrink-0 pl-1">
                          <div className="flex items-center gap-1.5">
                            <StatusGraphicIcon
                              status={item.status}
                              active={Boolean(popEffect)}
                              size="md"
                            />
                            <span
                              className={`text-xs font-semibold whitespace-nowrap ${
                                item.status === 'present'
                                  ? 'text-emerald-700'
                                  : item.status === 'late'
                                    ? 'text-amber-700'
                                    : item.status === 'leave'
                                      ? 'text-sky-700'
                                      : 'text-red-700'
                              }`}
                            >
                              {STATUS_META[item.status].shortLabel}
                            </span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0F3D5E] transition-colors" />
                        </div>
                      </button>

                      <div className="hidden xl:block pl-14">

                        <AnimatePresence>
                          {isEditingNote && (
                            <motion.div
                              initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                              transition={{ duration: 0.16 }}
                              className="mt-3 p-3.5 rounded-2xl border border-amber-200 bg-amber-50/50 space-y-3 max-w-xl"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-amber-900 inline-flex items-center gap-1.5">
                                  <NoteGraphicIcon hasNote={Boolean(item.note)} isOpen={true} />
                                  เลือกเหตุผลด่วน (บันทึกทันที) หรือพิมพ์หมายเหตุเอง
                                </span>
                                {item.note && (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleSaveNoteText(item, '', true)}
                                    className="text-[11px] font-medium text-red-700 hover:underline cursor-pointer"
                                  >
                                    ล้างหมายเหตุ
                                  </button>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                {QUICK_NOTE_PRESETS.map((preset) => (
                                  <motion.button
                                    key={preset.id}
                                    whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleSaveNoteText(item, preset.text, true)}
                                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${preset.colorClass}`}
                                  >
                                    <PresetGraphicGlyph icon={preset.icon} />
                                    <span>{preset.label}</span>
                                  </motion.button>
                                ))}
                              </div>

                              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                                <input
                                  type="text"
                                  value={noteDraft}
                                  maxLength={300}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void handleSaveNote(item);
                                    }
                                  }}
                                  placeholder="หรือพิมพ์หมายเหตุเพิ่มเติม เช่น ลากิจกลับบ้านช่วงบ่าย..."
                                  className="flex-1 min-w-[180px] min-h-[40px] px-3 py-1.5 rounded-xl border border-amber-200 bg-white text-xs focus:outline-none focus:border-[#0F3D5E]"
                                />
                                <motion.button
                                  whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                                  type="button"
                                  onClick={() => handleSaveNote(item)}
                                  disabled={isSaving}
                                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                                >
                                  บันทึก
                                </motion.button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteId(null)}
                                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs cursor-pointer whitespace-nowrap"
                                >
                                  ปิด
                                </button>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    {/* Right: Legacy 1-Tap Inline Controls (Desktop xl+ only; Phone & Tablet use Motion Graphic Pop-up) */}
                    <div className="hidden xl:flex xl:flex-nowrap xl:items-center xl:gap-2 shrink-0">
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['present', 'late', 'leave', 'absent'] as AttendanceStatus[]).map(
                          (st) => {
                            const active = item.status === st;
                            const inactiveHoverClass =
                              st === 'present'
                                ? 'hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-900'
                                : st === 'late'
                                  ? 'hover:border-amber-300 hover:bg-amber-50/70 hover:text-amber-900'
                                  : st === 'leave'
                                    ? 'hover:border-sky-300 hover:bg-sky-50/70 hover:text-sky-900'
                                    : 'hover:border-red-300 hover:bg-red-50/70 hover:text-red-900';
                            return (
                                <motion.button
                                key={st}
                                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                                transition={{ duration: 0.14 }}
                                type="button"
                                disabled={readOnlyArchive || isSaving}
                                onClick={() => handleStatusTap(item, st, false)}
                                className={`min-h-[48px] sm:min-h-[44px] px-1 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 ${
                                  active
                                    ? STATUS_META[st].buttonActiveClass
                                    : `bg-white border-slate-200 text-slate-700 ${inactiveHoverClass}`
                                }`}
                              >
                                <StatusGraphicIcon status={st} active={active} size="sm" />
                                <span>{STATUS_META[st].shortLabel}</span>
                              </motion.button>
                            );
                          }
                        )}
                      </div>

                      <motion.button
                        whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                        transition={{ duration: 0.14 }}
                        type="button"
                        disabled={readOnlyArchive}
                        onClick={() => {
                          setEditingNoteId(isEditingNote ? null : item.student.id);
                          setNoteDraft(item.note || '');
                        }}
                        className={`min-h-[48px] sm:min-h-[44px] px-1 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 transition-colors ${
                          isEditingNote || item.note
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <NoteGraphicIcon hasNote={Boolean(item.note)} isOpen={isEditingNote} />
                        <span>หมายเหตุ</span>
                      </motion.button>

                      {canManagePdpa && onOpenPdpaConsent && (
                        <button
                          type="button"
                          onClick={() => onOpenPdpaConsent(item.student)}
                          title="ตรวจสอบ / บันทึกความยินยอม PDPA ผู้ปกครอง"
                          className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                            pdpaConsentsByStudent?.[item.student.id]?.consentStatus === 'consented'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : pdpaConsentsByStudent?.[item.student.id]?.consentStatus === 'declined'
                                ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>PDPA</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {showQrScanner && (
        <GateQRScannerModal
          students={students}
          dayRecords={dayRecords}
          onRecordScan={async (student, status, note) => {
            await onUpdateStatus(student, status, note);
          }}
          onClose={() => setShowQrScanner(false)}
        />
      )}

      <AttendanceQuickPickerModal
        student={pickerItem?.student ?? null}
        currentStatus={pickerItem?.status ?? 'present'}
        currentNote={pickerItem?.note ?? ''}
        contextLabel={pickerItem ? `ผู้ปกครอง: ${pickerItem.student.parentName}` : undefined}
        locked={readOnlyArchive}
        lockedReason={
          readOnlyArchive
            ? 'ภาคเรียนนี้ถูกปิดและล็อกการแก้ไขแล้ว (ดูข้อมูลได้อย่างเดียว)'
            : undefined
        }
        saving={pickerItem ? pendingStudentId === pickerItem.student.id : false}
        onSelectStatus={async (status, note) => {
          if (!pickerItem) return;
          const target =
            note !== pickerItem.note
              ? { ...pickerItem, note }
              : pickerItem;
          await handleStatusTap(target, status, false);
        }}
        onSaveNoteOnly={async (status, note) => {
          if (!pickerItem) return;
          await handleSaveNoteText(
            { ...pickerItem, status },
            note,
            false
          );
        }}
        onClose={() => setPickerStudentId(null)}
      />
    </div>
  );
}
