import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  X,
  XCircle,
} from 'lucide-react';
import { AttendanceStatus, STATUS_META, Student } from '../types/attendance';
import {
  NoteGraphicIcon,
  PresetGraphicGlyph,
  QUICK_NOTE_PRESETS,
} from './AttendanceStatusGraphics';

interface AttendanceQuickPickerModalProps {
  student: Student | null;
  currentStatus: AttendanceStatus;
  currentNote: string;
  contextLabel?: string;
  flagpoleStatus?: AttendanceStatus;
  isTruantSuspect?: boolean;
  locked?: boolean;
  lockedReason?: string;
  saving?: boolean;
  onSelectStatus: (status: AttendanceStatus, note: string) => Promise<void> | void;
  onSaveNoteOnly: (status: AttendanceStatus, note: string) => Promise<void> | void;
  onOpenBehavior?: () => void;
  onClose: () => void;
}

const ATTENDANCE_MODAL_CARDS: Array<{
  status: AttendanceStatus;
  title: string;
  description: string;
  Icon: typeof CheckCircle2;
  idleGradient: string;
  activeGradient: string;
  idleBorder: string;
  activeBorder: string;
  activeGlow: string;
  iconIdleBg: string;
  iconActiveBg: string;
  iconIdleText: string;
  iconActiveText: string;
  checkBg: string;
  titleActiveText: string;
  descActiveText: string;
  statusTextClass: string;
  tileClass: string;
  bannerClass: string;
}> = [
  {
    status: 'present',
    title: 'มาเรียน',
    description: 'เข้าเรียนตรงเวลา',
    Icon: CheckCircle2,
    idleGradient: 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60',
    activeGradient: 'bg-gradient-to-br from-emerald-50 via-emerald-100/80 to-teal-50',
    idleBorder: 'border-slate-200/80 hover:border-emerald-300',
    activeBorder: 'border-emerald-500',
    activeGlow: 'shadow-[0_14px_30px_-8px_rgba(16,185,129,0.34)]',
    iconIdleBg: 'bg-emerald-100/80',
    iconActiveBg: 'bg-emerald-500',
    iconIdleText: 'text-emerald-600',
    iconActiveText: 'text-white',
    checkBg: 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/40',
    titleActiveText: 'text-emerald-950',
    descActiveText: 'text-emerald-800/85',
    statusTextClass: 'text-emerald-700',
    tileClass: 'from-emerald-50 to-teal-100/70 border-emerald-200 text-emerald-800',
    bannerClass: 'bg-emerald-600 text-white',
  },
  {
    status: 'late',
    title: 'มาสาย',
    description: 'มาสายกว่ากำหนด',
    Icon: Clock,
    idleGradient: 'bg-gradient-to-br from-amber-50/90 via-white to-orange-50/50',
    activeGradient: 'bg-gradient-to-br from-amber-50 via-amber-100/85 to-orange-50/80',
    idleBorder: 'border-slate-200/80 hover:border-amber-300',
    activeBorder: 'border-amber-500',
    activeGlow: 'shadow-[0_14px_30px_-8px_rgba(245,158,11,0.36)]',
    iconIdleBg: 'bg-amber-100/80',
    iconActiveBg: 'bg-amber-500',
    iconIdleText: 'text-amber-600',
    iconActiveText: 'text-white',
    checkBg: 'bg-amber-500 text-white shadow-sm shadow-amber-500/40',
    titleActiveText: 'text-amber-950',
    descActiveText: 'text-amber-800/85',
    statusTextClass: 'text-amber-700',
    tileClass: 'from-amber-50 to-orange-100/70 border-amber-200 text-amber-800',
    bannerClass: 'bg-amber-500 text-white',
  },
  {
    status: 'leave',
    title: 'ลา',
    description: 'ลากิจ / ลาป่วย',
    Icon: FileText,
    idleGradient: 'bg-gradient-to-br from-sky-50/90 via-white to-indigo-50/50',
    activeGradient: 'bg-gradient-to-br from-sky-50 via-sky-100/85 to-indigo-50/75',
    idleBorder: 'border-slate-200/80 hover:border-sky-300',
    activeBorder: 'border-sky-500',
    activeGlow: 'shadow-[0_14px_30px_-8px_rgba(14,165,233,0.34)]',
    iconIdleBg: 'bg-sky-100/80',
    iconActiveBg: 'bg-sky-500',
    iconIdleText: 'text-sky-600',
    iconActiveText: 'text-white',
    checkBg: 'bg-sky-500 text-white shadow-sm shadow-sky-500/40',
    titleActiveText: 'text-sky-950',
    descActiveText: 'text-sky-800/85',
    statusTextClass: 'text-sky-700',
    tileClass: 'from-sky-50 to-indigo-100/70 border-sky-200 text-sky-800',
    bannerClass: 'bg-sky-600 text-white',
  },
  {
    status: 'absent',
    title: 'ขาดเรียน',
    description: 'ไม่มาเรียนวันนี้',
    Icon: XCircle,
    idleGradient: 'bg-gradient-to-br from-rose-50/90 via-white to-red-50/50',
    activeGradient: 'bg-gradient-to-br from-rose-50 via-rose-100/85 to-red-50/80',
    idleBorder: 'border-slate-200/80 hover:border-rose-300',
    activeBorder: 'border-rose-500',
    activeGlow: 'shadow-[0_14px_30px_-8px_rgba(244,63,94,0.34)]',
    iconIdleBg: 'bg-rose-100/80',
    iconActiveBg: 'bg-rose-500',
    iconIdleText: 'text-rose-600',
    iconActiveText: 'text-white',
    checkBg: 'bg-rose-500 text-white shadow-sm shadow-rose-500/40',
    titleActiveText: 'text-rose-950',
    descActiveText: 'text-rose-800/85',
    statusTextClass: 'text-rose-700',
    tileClass: 'from-rose-50 to-red-100/70 border-rose-200 text-rose-800',
    bannerClass: 'bg-rose-600 text-white',
  },
];

const CARD_META_BY_STATUS = Object.fromEntries(
  ATTENDANCE_MODAL_CARDS.map((card) => [card.status, card])
) as Record<AttendanceStatus, (typeof ATTENDANCE_MODAL_CARDS)[number]>;

export function AttendanceQuickPickerModal({
  student,
  currentStatus,
  currentNote,
  contextLabel,
  flagpoleStatus,
  isTruantSuspect = false,
  locked = false,
  lockedReason,
  saving = false,
  onSelectStatus,
  onSaveNoteOnly,
  onOpenBehavior,
  onClose,
}: AttendanceQuickPickerModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [noteDraft, setNoteDraft] = useState(currentNote);
  const [showNotePanel, setShowNotePanel] = useState(Boolean(currentNote));
  const [selectedBurstStatus, setSelectedBurstStatus] = useState<AttendanceStatus | null>(null);
  const autoCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setNoteDraft(currentNote);
    setShowNotePanel(Boolean(currentNote));
    setSelectedBurstStatus(null);
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  }, [student?.id, currentNote]);

  useEffect(() => {
    return () => {
      if (autoCloseTimerRef.current !== null) {
        window.clearTimeout(autoCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!student) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (autoCloseTimerRef.current !== null) {
          window.clearTimeout(autoCloseTimerRef.current);
          autoCloseTimerRef.current = null;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [student, saving, onClose]);

  const activeStatus = selectedBurstStatus || currentStatus;
  const activeMeta = CARD_META_BY_STATUS[activeStatus];

  const clearAutoCloseTimer = () => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  };

  const handleCloseSafe = () => {
    if (saving) return;
    clearAutoCloseTimer();
    onClose();
  };

  const handlePickStatus = async (status: AttendanceStatus) => {
    if (!student || locked || saving) return;
    clearAutoCloseTimer();
    setSelectedBurstStatus(status);
    await onSelectStatus(status, noteDraft.trim());
    if (!showNotePanel) {
      autoCloseTimerRef.current = window.setTimeout(
        () => {
          autoCloseTimerRef.current = null;
          onClose();
        },
        prefersReducedMotion ? 160 : 520
      );
    }
  };

  const handleQuickPreset = async (presetText: string) => {
    if (!student || locked || saving) return;
    clearAutoCloseTimer();
    setNoteDraft(presetText);
    await onSaveNoteOnly(activeStatus, presetText);
  };

  const handleSaveCustomNote = async () => {
    if (!student || locked || saving) return;
    clearAutoCloseTimer();
    await onSaveNoteOnly(activeStatus, noteDraft.trim());
    onClose();
  };

  return (
    <AnimatePresence>
      {student && (
        <motion.div
          key="quick-picker-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-picker-student-name"
          onClick={handleCloseSafe}
        >
          <motion.div
            key={student.id}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.94, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-white/95 backdrop-blur-md rounded-[28px] border border-white/80 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.22),0_8px_24px_-8px_rgba(15,23,42,0.10)] overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Student Identity Header */}
            <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200/70 flex items-start justify-between gap-3 bg-gradient-to-b from-slate-50/90 to-white/60">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-14 h-14 rounded-[18px] border bg-gradient-to-br flex flex-col items-center justify-center shrink-0 transition-all duration-300 shadow-xs ${activeMeta.tileClass}`}
                >
                  <span className="text-[10px] font-medium leading-none opacity-80">เลขที่</span>
                  <span className="text-xl font-bold font-mono tabular-nums leading-tight">
                    {student.numberInRoom}
                  </span>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <h3
                    id="quick-picker-student-name"
                    className="text-base sm:text-lg font-bold text-slate-900 truncate leading-snug"
                  >
                    {student.fullName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    <span>{student.classroom}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">รหัส {student.studentCode}</span>
                    {contextLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{contextLabel}</span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 text-xs">
                    <span className="text-slate-600">
                      สถานะปัจจุบัน:{' '}
                      <span className={`font-semibold ${activeMeta.statusTextClass}`}>
                        {STATUS_META[activeStatus].label}
                      </span>
                    </span>
                    {flagpoleStatus && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">
                          หน้าเสาธง: {STATUS_META[flagpoleStatus].shortLabel}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleCloseSafe}
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D5E]/40"
                aria-label="ปิดหน้าต่างเช็คชื่อ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              {locked && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-rose-700" />
                  <span>{lockedReason || 'คาบเรียนนี้ถูกล็อกการแก้ไขแล้ว (เกินกรอบ 7 วัน)'}</span>
                </div>
              )}

              {isTruantSuspect && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700" />
                  <span>นักเรียนมาเข้าแถวหน้าเสาธงเช้า แต่สถานะในคาบนี้เป็น &ldquo;ขาดเรียน&rdquo;</span>
                </div>
              )}

              {/* Selected Confirmation Bar */}
              <AnimatePresence mode="wait">
                {selectedBurstStatus && (
                  <motion.div
                    key={`confirm-${selectedBurstStatus}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className={`rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 shadow-sm ${CARD_META_BY_STATUS[selectedBurstStatus].bannerClass}`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        บันทึก &ldquo;{STATUS_META[selectedBurstStatus].label}&rdquo; เรียบร้อยแล้ว
                      </span>
                    </span>
                    {!showNotePanel && (
                      <button
                        type="button"
                        onClick={() => {
                          clearAutoCloseTimer();
                          setShowNotePanel(true);
                        }}
                        className="underline text-white/95 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                      >
                        + ใส่หมายเหตุ
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 2-Column Interactive Gradient Status Cards */}
              <div className="grid grid-cols-2 gap-3.5">
                {ATTENDANCE_MODAL_CARDS.map((card) => {
                  const active = activeStatus === card.status;
                  const Icon = card.Icon;
                  return (
                    <motion.button
                      key={card.status}
                      type="button"
                      disabled={locked || saving}
                      aria-pressed={active}
                      whileHover={
                        prefersReducedMotion || locked || saving
                          ? undefined
                          : { y: -3 }
                      }
                      whileTap={
                        prefersReducedMotion || locked || saving
                          ? undefined
                          : { scale: 0.96 }
                      }
                      animate={{ scale: active && !prefersReducedMotion ? 1.03 : 1 }}
                      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                      onClick={() => handlePickStatus(card.status)}
                      className={`relative rounded-[20px] border-2 p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all duration-300 ease-out cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D5E]/40 ${
                        active
                          ? `${card.activeGradient} ${card.activeBorder} ${card.activeGlow}`
                          : `${card.idleGradient} ${card.idleBorder} shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12)] hover:shadow-[0_12px_24px_-10px_rgba(15,23,42,0.18)]`
                      }`}
                    >
                      {/* Top-right Check Indicator when selected */}
                      <AnimatePresence>
                        {active && (
                          <motion.span
                            key={`check-${card.status}`}
                            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.6 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.6 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center ${card.checkBg}`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                          </motion.span>
                        )}
                      </AnimatePresence>

                      {/* Large Lucide Icon inside Soft Rounded Badge */}
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                          active
                            ? `${card.iconActiveBg} ${card.iconActiveText} shadow-sm`
                            : `${card.iconIdleBg} ${card.iconIdleText}`
                        }`}
                      >
                        <Icon className="w-6 h-6 stroke-[2.1]" />
                      </div>

                      <div className="space-y-0.5">
                        <p
                          className={`text-sm sm:text-[15px] font-bold leading-tight transition-colors duration-300 ${
                            active ? card.titleActiveText : 'text-slate-800'
                          }`}
                        >
                          {card.title}
                        </p>
                        <p
                          className={`text-[11px] leading-snug transition-colors duration-300 ${
                            active ? card.descActiveText : 'text-slate-500'
                          }`}
                        >
                          {card.description}
                        </p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              {/* Expandable Note & Quick Presets Strip */}
              <div className="pt-2 border-t border-slate-200/70 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      clearAutoCloseTimer();
                      setShowNotePanel((v) => !v);
                    }}
                    className="text-xs font-semibold text-slate-700 hover:text-[#0F3D5E] inline-flex items-center gap-1.5 cursor-pointer py-1"
                  >
                    <NoteGraphicIcon hasNote={Boolean(noteDraft.trim())} isOpen={showNotePanel} />
                    <span>
                      {showNotePanel ? 'ซ่อนหมายเหตุ / เหตุผลด่วน' : 'ระบุหมายเหตุ / เหตุผลด่วน'}
                    </span>
                  </button>

                  {onOpenBehavior && (
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseSafe();
                        onOpenBehavior();
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Award className="w-3.5 h-3.5" />
                      บันทึกพฤติกรรม
                    </button>
                  )}
                </div>

                <AnimatePresence>
                  {showNotePanel && (
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-2.5 pt-1"
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_NOTE_PRESETS.map((preset) => {
                          const isMatched = noteDraft.trim() === preset.text;
                          return (
                            <motion.button
                              key={preset.id}
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                              type="button"
                              disabled={locked || saving}
                              onClick={() => handleQuickPreset(preset.text)}
                              className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                isMatched
                                  ? 'border-[#0F3D5E] bg-[#0F3D5E] text-white'
                                  : preset.colorClass
                              }`}
                            >
                              <PresetGraphicGlyph icon={preset.icon} />
                              <span>{preset.label}</span>
                            </motion.button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={300}
                          disabled={locked || saving}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveCustomNote();
                            }
                          }}
                          placeholder="พิมพ์หมายเหตุเพิ่มเติม..."
                          className="flex-1 min-h-[42px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/90 focus:bg-white text-xs focus:outline-none focus:border-[#0F3D5E] transition-colors"
                        />
                        <button
                          type="button"
                          disabled={locked || saving}
                          onClick={handleSaveCustomNote}
                          className="min-h-[42px] px-4 py-1.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                        >
                          บันทึกและปิด
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
