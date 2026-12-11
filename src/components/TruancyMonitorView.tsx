import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Filter,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  BehaviorIndicator,
  ClassAttendanceRecord,
  ClassAttendanceSession,
  DEFAULT_PERIOD_PRESETS,
  ParentNotification,
  PeriodConfig,
  SCHOOL_DAY_OPTIONS,
  STATUS_META,
  Student,
  TelegramGroupConfig,
  TimetableSlot,
  UserProfile,
} from '../types/attendance';
import {
  getDayOfWeekFromDateKey,
  getSlotEnrolledStudents,
} from '../services/classroomAttendanceService';
import {
  copyTextToClipboard,
  formatLineTruancyAlertMessage,
} from '../services/lineNotificationService';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import { formatThaiDate } from '../utils/thaiDates';
import { TruancyRadarGraphic } from './MobileGraphics';

interface TruancyMonitorViewProps {
  selectedDate: string;
  currentUserProfile: UserProfile;
  students: Student[];
  classrooms: string[];
  periods: PeriodConfig[];
  timetableSlots: TimetableSlot[];
  sessions: ClassAttendanceSession[];
  classRecords: ClassAttendanceRecord[];
  flagpoleDayRecords: AttendanceRecord[];
  telegramGroups: TelegramGroupConfig[];
  notifications: ParentNotification[];
  behaviorIndicators: BehaviorIndicator[];
  onSendTruancyAlert: (params: {
    student: Student;
    absentPeriods: Array<{ periodNumber: number; subjectName: string }>;
    flagpoleStatus: AttendanceStatus;
    telegramGroup?: TelegramGroupConfig;
  }) => Promise<{
    ok: boolean;
    telegramSent: boolean;
    telegramText: string;
    error?: string;
  }>;
  onRecordQuickBehavior?: (params: {
    student: Student;
    indicator: BehaviorIndicator;
    note: string;
  }) => Promise<void>;
  onSelectStudent?: (student: Student) => void;
}

type CellState =
  | { kind: 'recorded'; status: AttendanceStatus; subjectName: string; subjectCode: string; note: string }
  | { kind: 'cancelled'; subjectName: string; cancelReason: string }
  | { kind: 'pending'; subjectName?: string }
  | { kind: 'none' };

type RiskFilter = 'RISK_ONLY' | 'ALL' | 'truant' | 'midday_drop' | 'late_in_class';

export function TruancyMonitorView({
  selectedDate,
  currentUserProfile,
  students,
  classrooms,
  periods,
  timetableSlots,
  sessions,
  classRecords,
  flagpoleDayRecords,
  telegramGroups,
  notifications,
  behaviorIndicators,
  onSendTruancyAlert,
  onRecordQuickBehavior,
  onSelectStudent,
}: TruancyMonitorViewProps) {
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('RISK_ONLY');
  const [searchTerm, setSearchTerm] = useState('');
  const [sendingStudentId, setSendingStudentId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    text: string;
    copyText?: string;
  } | null>(null);

  // Quick behavior modal state
  const [behaviorStudent, setBehaviorStudent] = useState<Student | null>(null);
  const [selectedIndicatorId, setSelectedIndicatorId] = useState('');
  const [behaviorNote, setBehaviorNote] = useState('');
  const [savingBehavior, setSavingBehavior] = useState(false);

  const isExecutive = currentUserProfile.role === 'executive';
  const dayOfWeek = useMemo(() => getDayOfWeekFromDateKey(selectedDate), [selectedDate]);
  const dayLabel = useMemo(
    () => SCHOOL_DAY_OPTIONS.find((d) => d.dayOfWeek === dayOfWeek)?.label || 'วันเรียน',
    [dayOfWeek]
  );

  const activePeriods = useMemo(() => {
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

  const activeStudents = useMemo(
    () => sortStudentsByClassAndNumber(students.filter((s) => s.active)),
    [students]
  );

  const availableRooms = useMemo(() => {
    if (selectedRoom !== 'ALL' && !classrooms.includes(selectedRoom)) {
      return classrooms;
    }
    return classrooms;
  }, [classrooms, selectedRoom]);

  const flagpoleMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of flagpoleDayRecords) {
      map.set(r.studentId, r);
    }
    return map;
  }, [flagpoleDayRecords]);

  const slotById = useMemo(() => {
    const map = new Map<string, TimetableSlot>();
    for (const s of timetableSlots) map.set(s.id, s);
    return map;
  }, [timetableSlots]);

  const daySessions = useMemo(
    () => sessions.filter((s) => s.dateKey === selectedDate),
    [sessions, selectedDate]
  );

  const dayClassRecordBySessionAndStudent = useMemo(() => {
    const map = new Map<string, ClassAttendanceRecord>();
    for (const r of classRecords) {
      if (r.dateKey === selectedDate) {
        map.set(`${r.sessionId}_${r.studentId}`, r);
      }
    }
    return map;
  }, [classRecords, selectedDate]);

  const sentTruancyByStudent = useMemo(() => {
    const map = new Map<string, ParentNotification>();
    for (const n of notifications) {
      if (n.dateKey !== selectedDate) continue;
      if (n.id.startsWith('truancy_') || n.message.includes('ติดตามเข้าเรียน')) {
        map.set(n.studentId, n);
      }
    }
    return map;
  }, [notifications, selectedDate]);

  const tgByRoom = useMemo(() => {
    const map = new Map<string, TelegramGroupConfig>();
    for (const g of telegramGroups) map.set(g.classroom, g);
    return map;
  }, [telegramGroups]);

  // Precompute cross-check matrix row for each student
  const studentRows = useMemo(() => {
    const daySlotsForWeekday = timetableSlots.filter(
      (s) => s.active && s.dayOfWeek === dayOfWeek
    );

    return activeStudents.map((stu) => {
      const fpRec = flagpoleMap.get(stu.id);
      const flagpoleStatus: AttendanceStatus = fpRec ? fpRec.status : 'present';
      const hasFlagpoleExplicit = Boolean(fpRec);

      const cellsByPeriod = new Map<number, CellState>();
      const absentPeriods: Array<{ periodNumber: number; subjectName: string }> = [];
      const latePeriods: Array<{ periodNumber: number; subjectName: string }> = [];
      let hadPresentOrLateEarlier = false;
      let isMiddayDrop = false;

      for (const period of activePeriods) {
        const pNum = period.periodNumber;
        // Find sessions on selectedDate & pNum that apply to this student
        const matchingSessions = daySessions.filter((sess) => {
          if (sess.periodNumber !== pNum) return false;
          const slot = slotById.get(sess.slotId);
          if (slot) {
            return getSlotEnrolledStudents(slot, [stu]).length > 0;
          }
          return sess.classroom === stu.classroom;
        });

        if (matchingSessions.length > 0) {
          // Prefer non-cancelled session if multiple
          const activeSess = matchingSessions.find((s) => !s.isCancelled) || matchingSessions[0];
          if (activeSess.isCancelled) {
            cellsByPeriod.set(pNum, {
              kind: 'cancelled',
              subjectName: activeSess.subjectName,
              cancelReason: activeSess.cancelReason,
            });
          } else {
            const rec = dayClassRecordBySessionAndStudent.get(`${activeSess.id}_${stu.id}`);
            const st: AttendanceStatus = rec ? rec.status : 'present';
            cellsByPeriod.set(pNum, {
              kind: 'recorded',
              status: st,
              subjectName: activeSess.subjectName,
              subjectCode: activeSess.subjectCode,
              note: rec?.note || '',
            });
            if (st === 'present' || st === 'late') {
              hadPresentOrLateEarlier = true;
            }
            if (st === 'late') {
              latePeriods.push({ periodNumber: pNum, subjectName: activeSess.subjectName });
            }
            if (st === 'absent') {
              absentPeriods.push({ periodNumber: pNum, subjectName: activeSess.subjectName });
              if (hadPresentOrLateEarlier) {
                isMiddayDrop = true;
              }
            }
          }
        } else {
          // Check if student has a scheduled slot that hasn't been checked yet
          const scheduled = daySlotsForWeekday.find(
            (sl) => sl.periodNumber === pNum && getSlotEnrolledStudents(sl, [stu]).length > 0
          );
          if (scheduled) {
            cellsByPeriod.set(pNum, { kind: 'pending', subjectName: scheduled.subjectName });
          } else {
            cellsByPeriod.set(pNum, { kind: 'none' });
          }
        }
      }

      const isTruantFromFlagpole =
        (flagpoleStatus === 'present' || flagpoleStatus === 'late') && absentPeriods.length > 0;
      const isLateInClass = latePeriods.length > 0;
      const hasAnyRisk = isTruantFromFlagpole || isMiddayDrop || isLateInClass;
      const sentNotif = sentTruancyByStudent.get(stu.id);

      return {
        student: stu,
        flagpoleStatus,
        hasFlagpoleExplicit,
        cellsByPeriod,
        absentPeriods,
        latePeriods,
        isTruantFromFlagpole,
        isMiddayDrop,
        isLateInClass,
        hasAnyRisk,
        sentNotif,
      };
    });
  }, [
    activeStudents,
    activePeriods,
    timetableSlots,
    dayOfWeek,
    flagpoleMap,
    daySessions,
    slotById,
    dayClassRecordBySessionAndStudent,
    sentTruancyByStudent,
  ]);

  const roomScopedRows = useMemo(() => {
    if (selectedRoom === 'ALL') return studentRows;
    return studentRows.filter((r) => r.student.classroom === selectedRoom);
  }, [studentRows, selectedRoom]);

  const kpi = useMemo(() => {
    let truantCount = 0;
    let middayDropCount = 0;
    let lateClassCount = 0;
    let alertedCount = 0;
    for (const r of roomScopedRows) {
      if (r.isTruantFromFlagpole) truantCount += 1;
      if (r.isMiddayDrop) middayDropCount += 1;
      if (r.isLateInClass) lateClassCount += 1;
      if (r.sentNotif) alertedCount += 1;
    }
    return {
      totalStudents: roomScopedRows.length,
      recordedSessions: daySessions.filter((s) => !s.isCancelled).length,
      truantCount,
      middayDropCount,
      lateClassCount,
      alertedCount,
    };
  }, [roomScopedRows, daySessions]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return roomScopedRows.filter((r) => {
      if (riskFilter === 'RISK_ONLY' && !r.hasAnyRisk) return false;
      if (riskFilter === 'truant' && !r.isTruantFromFlagpole) return false;
      if (riskFilter === 'midday_drop' && !r.isMiddayDrop) return false;
      if (riskFilter === 'late_in_class' && !r.isLateInClass) return false;
      if (!q) return true;
      return (
        r.student.fullName.toLowerCase().includes(q) ||
        r.student.studentCode.toLowerCase().includes(q) ||
        r.student.classroom.toLowerCase().includes(q) ||
        String(r.student.numberInRoom).includes(q)
      );
    });
  }, [roomScopedRows, riskFilter, searchTerm]);

  const showToastMsg = (type: 'success' | 'error', text: string, copyText?: string) => {
    setToast({ type, text, copyText });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 6500);
  };

  const handleSendAlertClick = async (row: (typeof studentRows)[number]) => {
    if (isExecutive || row.absentPeriods.length === 0) return;
    setSendingStudentId(row.student.id);
    try {
      const tg = tgByRoom.get(row.student.classroom);
      const res = await onSendTruancyAlert({
        student: row.student,
        absentPeriods: row.absentPeriods,
        flagpoleStatus: row.flagpoleStatus,
        telegramGroup: tg,
      });
      const copied = res.telegramText ? await copyTextToClipboard(res.telegramText) : false;
      showToastMsg(
        'success',
        copied
          ? `บันทึกติดตาม ${row.student.fullName} และคัดลอกข้อความแจ้งเตือน LINE แล้ว พร้อมวางส่งทันที`
          : `บันทึกติดตาม ${row.student.fullName} ในระบบแล้ว — กดปุ่มคัดลอกด้านขวาเพื่อวางส่งใน LINE`,
        res.telegramText
      );
    } catch (err) {
      showToastMsg(
        'error',
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกและคัดลอกข้อความแจ้งเตือนได้'
      );
    } finally {
      setSendingStudentId(null);
    }
  };

  const handleCopyLineOnly = async (row: (typeof studentRows)[number]) => {
    const lineText = formatLineTruancyAlertMessage({
      dateKey: selectedDate,
      student: row.student,
      absentPeriods: row.absentPeriods,
      flagpoleStatus: row.flagpoleStatus,
      senderName: currentUserProfile.displayName,
    });
    const copied = await copyTextToClipboard(lineText);
    showToastMsg(
      copied ? 'success' : 'error',
      copied
        ? `คัดลอกข้อความติดตาม ${row.student.fullName} ลงคลิปบอร์ดแล้ว พร้อมวางส่งทาง LINE`
        : 'ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาลองอีกครั้ง',
      lineText
    );
  };

  const handleRecordBehaviorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!behaviorStudent || !onRecordQuickBehavior || isExecutive) return;
    const indicator = behaviorIndicators.find((i) => i.id === selectedIndicatorId);
    if (!indicator) return;
    setSavingBehavior(true);
    try {
      await onRecordQuickBehavior({
        student: behaviorStudent,
        indicator,
        note: behaviorNote.trim() || `ติดตามการเข้าเรียนรายคาบ (${formatThaiDate(selectedDate)})`,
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

  const renderCellBadge = (cell: CellState | undefined, periodNumber: number) => {
    if (!cell || cell.kind === 'none') {
      return <span className="text-[11px] text-slate-300">—</span>;
    }
    if (cell.kind === 'cancelled') {
      return (
        <span
          title={`คาบ ${periodNumber}: งดสอน (${cell.cancelReason})`}
          className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium whitespace-nowrap"
        >
          งดสอน
        </span>
      );
    }
    if (cell.kind === 'pending') {
      return (
        <span
          title={`คาบ ${periodNumber}: ${cell.subjectName || ''} (รอครูเช็คชื่อ)`}
          className="inline-flex items-center px-1.5 py-0.5 rounded border border-dashed border-slate-200 text-slate-400 text-[10px] whitespace-nowrap"
        >
          รอเช็ค
        </span>
      );
    }
    const meta = STATUS_META[cell.status];
    return (
      <span
        title={`คาบ ${periodNumber} ${cell.subjectName}: ${meta.label}${cell.note ? ` (${cell.note})` : ''}`}
        className={`inline-flex items-center justify-center min-w-[44px] px-1.5 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${meta.badgeClass}`}
      >
        {meta.shortLabel}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span className="font-medium">{toast.text}</span>
          <div className="flex items-center gap-2 shrink-0">
            {toast.copyText && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(toast.copyText || '');
                  if (ok) {
                    showToastMsg('success', 'คัดลอกข้อความแจ้งเตือน LINE อีกครั้งเรียบร้อยแล้ว', toast.copyText);
                  }
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F3D5E] hover:bg-[#0c314c] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                คัดลอกข้อความ LINE
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs font-semibold hover:underline cursor-pointer shrink-0 px-1"
            >
              ปิด
            </button>
          </div>
        </div>
      )}

      {/* Header & KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{formatThaiDate(selectedDate)}</span>
              <span aria-hidden="true">·</span>
              <span>{dayLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#0F3D5E] font-semibold">
                เช็คชื่อรายคาบแล้ว {kpi.recordedSessions} คาบ
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              ติดตามนักเรียนขาดคาบ &amp; เทียบหน้าเสาธงรายวัน (Cross-Check Matrix)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              ตรวจจับอัตโนมัติกรณีนักเรียนเช็คชื่อมาหน้าเสาธงหรือเข้าเรียนช่วงเช้า แต่ขาดเรียนหรือมาสายในคาบเรียนถัดไป
            </p>
          </div>

          {isExecutive && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold shrink-0 self-start">
              <Eye className="w-3.5 h-3.5" />
              โหมดผู้บริหาร (ดูข้อมูลอย่างเดียว)
            </span>
          )}
        </div>

        {/* Mobile & Tablet Live Cross-Check Radar Graphic (< xl only) */}
        <TruancyRadarGraphic
          riskCount={roomScopedRows.filter((r) => r.hasAnyRisk).length}
          recordedSessions={kpi.recordedSessions}
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-rose-900">
              <span>มาหน้าเสาธงแต่ขาดคาบ</span>
              <ShieldAlert className="w-4 h-4 text-rose-700" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-rose-950">
              {kpi.truantCount}{' '}
              <span className="text-xs font-normal text-rose-800">คน</span>
            </p>
            <p className="text-[11px] text-rose-800">เสี่ยงหนีเรียนรายคาบ</p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
              <span>เข้าคาบก่อนหน้าแล้วหาย</span>
              <AlertTriangle className="w-4 h-4 text-amber-700" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-950">
              {kpi.middayDropCount}{' '}
              <span className="text-xs font-normal text-amber-800">คน</span>
            </p>
            <p className="text-[11px] text-amber-800">ออกกลางคันระหว่างวัน</p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-900">
              <span>มาสายเข้าห้องเรียน</span>
              <Clock className="w-4 h-4 text-sky-700" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-sky-950">
              {kpi.lateClassCount}{' '}
              <span className="text-xs font-normal text-sky-800">คน</span>
            </p>
            <p className="text-[11px] text-sky-800">เข้าเรียนช้ากว่ากำหนดคาบ</p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
              <span>แจ้งเตือนติดตามแล้ววันนี้</span>
              <Bell className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-950">
              {kpi.alertedCount}{' '}
              <span className="text-xs font-normal text-emerald-800">คน</span>
            </p>
            <p className="text-[11px] text-emerald-800">ป้องกันแจ้งซ้ำอัตโนมัติ</p>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1 mr-1">
              <Filter className="w-3.5 h-3.5" />
              แสดง:
            </span>
            {(
              [
                { id: 'RISK_ONLY', label: `กลุ่มต้องติดตาม (${roomScopedRows.filter((r) => r.hasAnyRisk).length})` },
                { id: 'truant', label: `หนีเรียน (${kpi.truantCount})` },
                { id: 'midday_drop', label: `ออกกลางคัน (${kpi.middayDropCount})` },
                { id: 'late_in_class', label: `มาสายเข้าคาบ (${kpi.lateClassCount})` },
                { id: 'ALL', label: `นักเรียนทั้งหมด (${roomScopedRows.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRiskFilter(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  riskFilter === tab.id
                    ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={selectedRoom}
              onChange={(e) => setSelectedRoom(e.target.value)}
              aria-label="กรองตามห้องเรียน"
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
            >
              <option value="ALL">ทุกห้องที่ดูแล ({availableRooms.length} ห้อง)</option>
              {availableRooms.map((room) => (
                <option key={room} value={room}>
                  ห้อง {room}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ค้นหาชื่อ, รหัส, เลขที่..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:border-[#0F3D5E]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Cross-Check Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <UserCheck className="w-9 h-9 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              {riskFilter === 'RISK_ONLY'
                ? 'ไม่พบนักเรียนที่เสี่ยงหนีเรียนหรือขาดคาบผิดปกติในวันที่เลือก'
                : 'ไม่พบรายชื่อนักเรียนที่ตรงกับตัวกรอง'}
            </p>
            <p className="text-xs text-slate-500">
              {daySessions.length === 0
                ? 'ยังไม่มีการบันทึกเช็คชื่อรายคาบในวันที่เลือก หรือสามารถกด "นักเรียนทั้งหมด" เพื่อดูสถานะหน้าเสาธงและตารางคาบ'
                : 'สามารถสลับตัวกรองเป็น "นักเรียนทั้งหมด" เพื่อตรวจสอบสถานะรายคาบของทุกคนได้'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const fpMeta = STATUS_META[row.flagpoleStatus];
                const isSending = sendingStudentId === row.student.id;
                return (
                  <div
                    key={row.student.id}
                    className={`p-4 space-y-2.5 ${row.isTruantFromFlagpole ? 'bg-rose-50/40' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-xs text-slate-400">
                            {row.student.numberInRoom}.
                          </span>
                          {onSelectStudent ? (
                            <button
                              type="button"
                              onClick={() => onSelectStudent(row.student)}
                              className="font-bold text-sm text-slate-900 hover:text-[#0F3D5E] hover:underline text-left truncate cursor-pointer"
                            >
                              {row.student.fullName}
                            </button>
                          ) : (
                            <p className="font-bold text-sm text-slate-900 truncate">{row.student.fullName}</p>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          ห้อง {row.student.classroom} · หน้าเสาธง:{' '}
                          <span className="font-semibold text-slate-700">{fpMeta.shortLabel}</span>
                        </p>
                      </div>

                      {row.isTruantFromFlagpole ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-200 bg-rose-100 text-rose-900 text-[11px] font-semibold shrink-0">
                          <ShieldAlert className="w-3 h-3" />
                          ขาดคาบ
                        </span>
                      ) : row.isMiddayDrop ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-100 text-amber-900 text-[11px] font-semibold shrink-0">
                          <AlertTriangle className="w-3 h-3" />
                          ออกกลางคัน
                        </span>
                      ) : row.isLateInClass ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold shrink-0">
                          <Clock className="w-3 h-3" />
                          สายเข้าคาบ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          ปกติ
                        </span>
                      )}
                    </div>

                    {/* Compact Period Strip */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {activePeriods.map((p) => (
                        <div key={p.periodNumber} className="flex flex-col items-center gap-0.5 shrink-0">
                          <span className="text-[10px] font-mono text-slate-400">ค.{p.periodNumber}</span>
                          {renderCellBadge(row.cellsByPeriod.get(p.periodNumber), p.periodNumber)}
                        </div>
                      ))}
                    </div>

                    {/* Quick Action Buttons */}
                    {((!isExecutive && onRecordQuickBehavior && behaviorIndicators.length > 0 && row.hasAnyRisk) ||
                      row.absentPeriods.length > 0) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {!isExecutive && onRecordQuickBehavior && behaviorIndicators.length > 0 && row.hasAnyRisk && (
                          <button
                            type="button"
                            onClick={() => {
                              setBehaviorStudent(row.student);
                              const demerit = behaviorIndicators.find(
                                (i) => i.active && i.type === 'demerit'
                              );
                              setSelectedIndicatorId(
                                demerit?.id || behaviorIndicators.find((i) => i.active)?.id || ''
                              );
                              setBehaviorNote(
                                row.absentPeriods.length > 0
                                  ? `ติดตามการเข้าเรียน: ขาดคาบ ${row.absentPeriods
                                      .map((p) => `${p.periodNumber} (${p.subjectName})`)
                                      .join(', ')}`
                                  : ''
                              );
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Award className="w-3.5 h-3.5 text-amber-600" />
                            พฤติกรรม
                          </button>
                        )}
                        {row.absentPeriods.length > 0 && (
                          row.sentNotif ? (
                            <button
                              type="button"
                              onClick={() => handleCopyLineOnly(row)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              ติดตามแล้ว · คัดลอก LINE
                            </button>
                          ) : !isExecutive ? (
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() => handleSendAlertClick(row)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              {isSending ? 'กำลังบันทึก...' : 'คัดลอกแจ้งเตือน LINE'}
                            </button>
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tablet & Desktop Matrix Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <tr>
                  <th className="text-left font-semibold px-4 py-3 whitespace-nowrap">นักเรียน / ห้อง</th>
                  <th className="text-center font-semibold px-2.5 py-3 whitespace-nowrap">หน้าเสาธง</th>
                  {activePeriods.map((p) => (
                    <th
                      key={p.periodNumber}
                      className="text-center font-semibold px-2 py-3 whitespace-nowrap"
                      title={`${p.label} (${p.startTime}–${p.endTime})`}
                    >
                      <span className="font-mono">คาบ {p.periodNumber}</span>
                    </th>
                  ))}
                  <th className="text-left font-semibold px-3 py-3 whitespace-nowrap">การประเมินผล</th>
                  <th className="text-right font-semibold px-4 py-3 whitespace-nowrap">จัดการ / แจ้งเตือน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => {
                  const fpMeta = STATUS_META[row.flagpoleStatus];
                  const isSending = sendingStudentId === row.student.id;
                  return (
                    <tr
                      key={row.student.id}
                      className={row.isTruantFromFlagpole ? 'bg-rose-50/35' : undefined}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 w-6">
                            {row.student.numberInRoom}.
                          </span>
                          <div>
                            {onSelectStudent ? (
                              <button
                                type="button"
                                onClick={() => onSelectStudent(row.student)}
                                className="font-semibold text-slate-900 hover:text-[#0F3D5E] hover:underline text-left cursor-pointer"
                              >
                                {row.student.fullName}
                              </button>
                            ) : (
                              <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                            )}
                            <p className="text-[11px] text-slate-500">
                              ห้อง {row.student.classroom} ·{' '}
                              <span className="font-mono">{row.student.studentCode}</span>
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-2.5 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${fpMeta.badgeClass}`}
                        >
                          {fpMeta.shortLabel}
                        </span>
                      </td>

                      {activePeriods.map((p) => (
                        <td key={p.periodNumber} className="px-2 py-3 text-center whitespace-nowrap">
                          {renderCellBadge(row.cellsByPeriod.get(p.periodNumber), p.periodNumber)}
                        </td>
                      ))}

                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1">
                          {row.isTruantFromFlagpole && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-200 bg-rose-100 text-rose-900 text-[11px] font-semibold">
                              <ShieldAlert className="w-3 h-3" />
                              มาเสาธงแต่ขาดคาบ ({row.absentPeriods.map((p) => p.periodNumber).join(',')})
                            </span>
                          )}
                          {row.isMiddayDrop && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-100 text-amber-900 text-[11px] font-semibold">
                              <AlertTriangle className="w-3 h-3" />
                              ออกกลางคัน
                            </span>
                          )}
                          {!row.isTruantFromFlagpole && !row.isMiddayDrop && row.isLateInClass && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              มาสายเข้าคาบ ({row.latePeriods.map((p) => p.periodNumber).join(',')})
                            </span>
                          )}
                          {!row.hasAnyRisk && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              เข้าเรียนปกติ
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {!isExecutive && onRecordQuickBehavior && behaviorIndicators.length > 0 && row.hasAnyRisk && (
                            <button
                              type="button"
                              onClick={() => {
                                setBehaviorStudent(row.student);
                                const demerit = behaviorIndicators.find(
                                  (i) => i.active && i.type === 'demerit'
                                );
                                setSelectedIndicatorId(
                                  demerit?.id || behaviorIndicators.find((i) => i.active)?.id || ''
                                );
                                setBehaviorNote(
                                  row.absentPeriods.length > 0
                                    ? `ติดตามการเข้าเรียน: ขาดคาบ ${row.absentPeriods
                                        .map((p) => `${p.periodNumber} (${p.subjectName})`)
                                        .join(', ')}`
                                    : ''
                                );
                              }}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                              title="บันทึกคะแนนพฤติกรรม"
                            >
                              <Award className="w-3.5 h-3.5 text-amber-600" />
                              พฤติกรรม
                            </button>
                          )}

                          {row.absentPeriods.length > 0 && (
                            row.sentNotif ? (
                              <div className="inline-flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  บันทึกติดตามแล้ว
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyLineOnly(row)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                  title="คัดลอกข้อความส่งทาง LINE"
                                >
                                  <Copy className="w-3.5 h-3.5 text-[#0F3D5E]" />
                                  คัดลอก LINE
                                </button>
                              </div>
                            ) : !isExecutive ? (
                              <button
                                type="button"
                                disabled={isSending}
                                onClick={() => handleSendAlertClick(row)}
                                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                {isSending ? 'กำลังบันทึก...' : 'คัดลอกแจ้งเตือน LINE'}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">รอครูติดตาม</span>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>

      {/* Quick Behavior Recording Modal */}
      {behaviorStudent && onRecordQuickBehavior && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="truancy-behavior-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 id="truancy-behavior-title" className="text-base font-bold text-slate-900">
                  บันทึกคะแนนพฤติกรรมจากหน้าติดตาม
                </h3>
                <p className="text-xs text-slate-500">
                  {behaviorStudent.fullName} (ห้อง {behaviorStudent.classroom})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBehaviorStudent(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordBehaviorSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  เลือกตัวชี้วัดพฤติกรรม
                </label>
                <select
                  required
                  value={selectedIndicatorId}
                  onChange={(e) => setSelectedIndicatorId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-[#0F3D5E]"
                >
                  {behaviorIndicators
                    .filter((i) => i.active)
                    .map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        [{ind.type === 'merit' ? `+${ind.points}` : `-${ind.points}`} คะแนน] {ind.title}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  หมายเหตุเพิ่มเติม
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={behaviorNote}
                  onChange={(e) => setBehaviorNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBehaviorStudent(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingBehavior}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingBehavior ? 'กำลังบันทึก...' : 'บันทึกพฤติกรรม'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
