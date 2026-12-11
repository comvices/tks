import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, Award, Check, Lock, X } from 'lucide-react';
import { AttendanceStatus, STATUS_META, Student } from '../types/attendance';
import {
  NoteGraphicIcon,
  PresetGraphicGlyph,
  QUICK_NOTE_PRESETS,
  STATUS_VISUAL_META,
  StatusHeroGraphic,
} from './AttendanceStatusGraphics';

interface AttendanceQuickPickerModalProps {
  student: Student | null;
  currentStatus: AttendanceStatus;
  currentNote: string;
  contextLabel?: string;
  flagpoleStatus?: AttendanceStatus;
  isTruantSuspect?: boolean;
  locked?: boolean;
  saving?: boolean;
  onSelectStatus: (status: AttendanceStatus, note: string) => Promise<void> | void;
  onSaveNoteOnly: (status: AttendanceStatus, note: string) => Promise<void> | void;
  onOpenBehavior?: () => void;
  onClose: () => void;
}

export function AttendanceQuickPickerModal({
  student,
  currentStatus,
  currentNote,
  contextLabel,
  flagpoleStatus,
  isTruantSuspect = false,
  locked = false,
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
  const [burstKey, setBurstKey] = useState(0);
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
  const activeVisual = STATUS_VISUAL_META[activeStatus];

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
    setBurstKey((k) => k + 1);
    await onSelectStatus(status, noteDraft.trim());
    if (!showNotePanel) {
      autoCloseTimerRef.current = window.setTimeout(() => {
        autoCloseTimerRef.current = null;
        onClose();
      }, prefersReducedMotion ? 140 : 480);
    }
  };

  const handleQuickPreset = async (presetText: string) => {
    if (!student || locked || saving) return;
    clearAutoCloseTimer();
    setNoteDraft(presetText);
    setBurstKey((k) => k + 1);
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
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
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
                : { opacity: 0, scale: 0.96, y: 16 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, scale: 0.97, y: 12 }
            }
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            {/* Student Identity Header with Dynamic Status Aura */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative shrink-0">
                  <motion.div
                    key={`tile-${activeStatus}-${burstKey}`}
                    animate={
                      !prefersReducedMotion && selectedBurstStatus
                        ? { scale: [1, 1.15, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                    className={`w-14 h-14 rounded-2xl border-2 flex flex-col items-center justify-center transition-colors ${activeVisual.tileClass}`}
                  >
                    <span className="text-[10px] leading-none opacity-75">เลขที่</span>
                    <span className="text-xl font-bold font-mono tabular-nums leading-tight">
                      {student.numberInRoom}
                    </span>
                  </motion.div>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      id="quick-picker-student-name"
                      className="text-base sm:text-lg font-bold text-slate-900 truncate"
                    >
                      {student.fullName}
                    </h3>
                  </div>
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
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-xs">
                    <span className="font-semibold text-slate-700">
                      สถานะปัจจุบัน:{' '}
                      <span
                        className={
                          activeStatus === 'present'
                            ? 'text-emerald-700'
                            : activeStatus === 'late'
                              ? 'text-amber-700'
                              : activeStatus === 'leave'
                                ? 'text-sky-700'
                                : 'text-red-700'
                        }
                      >
                        {STATUS_META[activeStatus].label}
                      </span>
                    </span>
                    {flagpoleStatus && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-600">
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
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่างเช็คชื่อ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 overflow-y-auto">
              {locked && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-red-700" />
                  <span>คาบเรียนนี้ถูกล็อกการแก้ไขแล้ว (เกินกรอบ 7 วัน)</span>
                </div>
              )}

              {isTruantSuspect && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700" />
                  <span>นักเรียนมาเข้าแถวหน้าเสาธงเช้า แต่สถานะในคาบนี้เป็น &ldquo;ขาดเรียน&rdquo;</span>
                </div>
              )}

              {/* Confirmation Flash Banner (non-blocking) */}
              {selectedBurstStatus && (
                <motion.div
                  key={`confirm-${selectedBurstStatus}-${burstKey}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14 }}
                  className={`rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${activeVisual.popBadgeClass}`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    เลือกสถานะ &ldquo;{STATUS_META[selectedBurstStatus].label}&rdquo; เรียบร้อยแล้ว
                  </span>
                  {!showNotePanel && (
                    <button
                      type="button"
                      onClick={() => {
                        clearAutoCloseTimer();
                        setShowNotePanel(true);
                      }}
                      className="underline text-white/95 hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      + ใส่หมายเหตุ
                    </button>
                  )}
                </motion.div>
              )}

              {/* 2x2 Large Interactive Motion Graphic Status Cards */}
              <div className="grid grid-cols-2 gap-3">
                {(['present', 'late', 'leave', 'absent'] as AttendanceStatus[]).map((st) => {
                  const active = activeStatus === st;
                  const visual = STATUS_VISUAL_META[st];
                  const meta = STATUS_META[st];
                  return (
                    <motion.button
                      key={st}
                      type="button"
                      disabled={locked || saving}
                      whileTap={prefersReducedMotion || locked ? undefined : { scale: 0.96 }}
                      transition={{ duration: 0.12 }}
                      onClick={() => handlePickStatus(st)}
                      className={`relative rounded-2xl border p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-colors cursor-pointer disabled:opacity-50 overflow-hidden ${
                        active ? visual.cardActiveClass : visual.cardIdleClass
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 rounded-2xl ring-2 ring-inset ring-white/45 pointer-events-none"
                        />
                      )}

                      {active && (
                        <span className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-white/25 text-white flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}

                      <StatusHeroGraphic status={st} active={active} burstKey={burstKey} />

                  <div className="space-y-0.5">
                    <p className="text-sm font-bold leading-tight">{meta.shortLabel}</p>
                    <p
                      className={`text-[11px] ${
                        active ? 'text-white/85' : 'text-slate-500'
                      }`}
                    >
                      {visual.subtitle}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* Expandable Note & Quick Presets Strip */}
          <div className="pt-1 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (autoCloseTimerRef.current !== null) {
                    window.clearTimeout(autoCloseTimerRef.current);
                    autoCloseTimerRef.current = null;
                  }
                  setShowNotePanel((v) => !v);
                }}
                className="text-xs font-semibold text-slate-700 hover:text-[#0F3D5E] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <NoteGraphicIcon hasNote={Boolean(noteDraft.trim())} isOpen={showNotePanel} />
                <span>{showNotePanel ? 'ซ่อนหมายเหตุ / เหตุผลด่วน' : 'ระบุหมายเหตุ / เหตุผลด่วน'}</span>
              </button>

              <div className="flex items-center gap-2">
                {onOpenBehavior && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBehavior();
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    บันทึกพฤติกรรม
                  </button>
                )}
              </div>
            </div>

            {showNotePanel && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.14 }}
                className="space-y-2.5 pt-1"
              >
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_NOTE_PRESETS.map((preset) => {
                    const isMatched = noteDraft.trim() === preset.text;
                    return (
                      <motion.button
                        key={preset.id}
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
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
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs focus:outline-none focus:border-[#0F3D5E]"
                  />
                  <button
                    type="button"
                    disabled={locked || saving}
                    onClick={handleSaveCustomNote}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    บันทึกและปิด
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
