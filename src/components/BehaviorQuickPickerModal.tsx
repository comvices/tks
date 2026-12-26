import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Eye, MinusCircle, PlusCircle, X } from 'lucide-react';
import {
  BehaviorIndicator,
  BehaviorIndicatorType,
  StudentBehaviorSummary,
} from '../types/attendance';
import { getTodayDateKey } from '../utils/thaiDates';

interface BehaviorQuickPickerModalProps {
  summary: StudentBehaviorSummary | null;
  indicators: BehaviorIndicator[];
  defaultDateKey: string;
  canRecord: boolean;
  saving?: boolean;
  onTapTypeEffect?: (type: BehaviorIndicatorType) => void;
  onQuickSave: (params: {
    indicator: BehaviorIndicator;
    customPointsMagnitude: number;
    dateKey: string;
    note: string;
  }) => Promise<void>;
  onOpenDetail: () => void;
  onClose: () => void;
}

const BEHAVIOR_TYPE_CARDS: Array<{
  type: BehaviorIndicatorType;
  title: string;
  description: string;
  Icon: typeof PlusCircle;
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
}> = [
  {
    type: 'merit',
    title: 'เพิ่มคะแนน (+)',
    description: 'พฤติกรรมเชิงบวก',
    Icon: PlusCircle,
    idleGradient: 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60',
    activeGradient: 'bg-gradient-to-br from-emerald-50 via-emerald-100/85 to-teal-50',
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
  },
  {
    type: 'demerit',
    title: 'หักคะแนน (-)',
    description: 'พฤติกรรมต้องปรับปรุง',
    Icon: MinusCircle,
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
  },
];

export function BehaviorQuickPickerModal({
  summary,
  indicators,
  defaultDateKey,
  canRecord,
  saving = false,
  onTapTypeEffect,
  onQuickSave,
  onOpenDetail,
  onClose,
}: BehaviorQuickPickerModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [selectedType, setSelectedType] = useState<BehaviorIndicatorType>('merit');
  const [selectedIndicatorId, setSelectedIndicatorId] = useState<string>('');
  const [pointsInput, setPointsInput] = useState<string>('5');
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [dateKey, setDateKey] = useState<string>(defaultDateKey || getTodayDateKey());
  const [savedBanner, setSavedBanner] = useState<{
    type: BehaviorIndicatorType;
    text: string;
  } | null>(null);
  const autoCloseTimerRef = useRef<number | null>(null);

  const activeIndicators = useMemo(
    () => indicators.filter((i) => i.active),
    [indicators]
  );

  const typeIndicators = useMemo(
    () => activeIndicators.filter((i) => i.type === selectedType),
    [activeIndicators, selectedType]
  );

  const selectedIndicator = useMemo(
    () => typeIndicators.find((i) => i.id === selectedIndicatorId) || typeIndicators[0] || null,
    [typeIndicators, selectedIndicatorId]
  );

  useEffect(() => {
    if (!summary) return;
    const firstMerit = activeIndicators.find((i) => i.type === 'merit');
    const firstAny = firstMerit || activeIndicators[0];
    const nextType: BehaviorIndicatorType = firstAny?.type || 'merit';
    setSelectedType(nextType);
    setSelectedIndicatorId(firstAny?.id || '');
    setPointsInput(firstAny ? String(firstAny.points) : '5');
    setNoteDraft('');
    setDateKey(defaultDateKey || getTodayDateKey());
    setSavedBanner(null);
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  }, [summary?.student.id, defaultDateKey]);

  useEffect(() => {
    return () => {
      if (autoCloseTimerRef.current !== null) {
        window.clearTimeout(autoCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!summary) return;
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
  }, [summary, saving, onClose]);

  const handleCloseSafe = () => {
    if (saving) return;
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    onClose();
  };

  const handleSwitchType = (nextType: BehaviorIndicatorType) => {
    setSelectedType(nextType);
    setSavedBanner(null);
    const first = activeIndicators.find((i) => i.type === nextType);
    setSelectedIndicatorId(first?.id || '');
    setPointsInput(first ? String(first.points) : '5');
    onTapTypeEffect?.(nextType);
  };

  const handleQuickIndicatorTap = async (ind: BehaviorIndicator) => {
    if (!canRecord || saving || !summary) return;
    setSelectedIndicatorId(ind.id);
    setPointsInput(String(ind.points));
    onTapTypeEffect?.(ind.type);
    await onQuickSave({
      indicator: ind,
      customPointsMagnitude: ind.points,
      dateKey: dateKey || getTodayDateKey(),
      note: noteDraft.trim(),
    });
    const signed = ind.type === 'merit' ? `+${ind.points}` : `-${ind.points}`;
    setSavedBanner({
      type: ind.type,
      text: `${ind.title} (${signed} คะแนน)`,
    });
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
    }
    autoCloseTimerRef.current = window.setTimeout(
      () => {
        autoCloseTimerRef.current = null;
        onClose();
      },
      prefersReducedMotion ? 160 : 520
    );
  };

  const handleCustomSave = async () => {
    if (!canRecord || saving || !summary || !selectedIndicator) return;
    const mag = Math.max(
      1,
      Math.min(100, Math.round(Number(pointsInput) || selectedIndicator.points))
    );
    await onQuickSave({
      indicator: selectedIndicator,
      customPointsMagnitude: mag,
      dateKey: dateKey || getTodayDateKey(),
      note: noteDraft.trim(),
    });
    const signed = selectedIndicator.type === 'merit' ? `+${mag}` : `-${mag}`;
    setSavedBanner({
      type: selectedIndicator.type,
      text: `${selectedIndicator.title} (${signed} คะแนน)`,
    });
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
    }
    autoCloseTimerRef.current = window.setTimeout(
      () => {
        autoCloseTimerRef.current = null;
        onClose();
      },
      prefersReducedMotion ? 160 : 520
    );
  };

  const tileColorClass =
    summary?.conduct.tier === 'excellent'
      ? 'from-emerald-50 to-teal-100/70 border-emerald-200 text-emerald-800'
      : summary?.conduct.tier === 'normal'
        ? 'from-sky-50 to-indigo-100/70 border-sky-200 text-sky-800'
        : summary?.conduct.tier === 'watch'
          ? 'from-amber-50 to-orange-100/70 border-amber-200 text-amber-800'
          : 'from-rose-50 to-red-100/70 border-rose-200 text-rose-800';

  return (
    <AnimatePresence>
      {summary && (
        <motion.div
          key="behavior-quick-picker-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="behavior-picker-student-name"
          onClick={handleCloseSafe}
        >
          <motion.div
            key={summary.student.id}
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-white/95 backdrop-blur-md rounded-[28px] border border-white/80 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.22),0_8px_24px_-8px_rgba(15,23,42,0.10)] overflow-hidden max-h-[90vh] flex flex-col"
          >
            {/* Student Header */}
            <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200/70 bg-gradient-to-b from-slate-50/90 to-white/60 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-14 h-14 rounded-[18px] border bg-gradient-to-br flex flex-col items-center justify-center shrink-0 transition-all duration-300 shadow-xs ${tileColorClass}`}
                >
                  <span className="text-[10px] font-medium leading-none opacity-80">เลขที่</span>
                  <span className="text-xl font-bold font-mono tabular-nums leading-tight">
                    {summary.student.numberInRoom}
                  </span>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <h3
                    id="behavior-picker-student-name"
                    className="text-base sm:text-lg font-bold text-slate-900 truncate leading-snug"
                  >
                    {summary.student.fullName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    <span>{summary.student.classroom}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">รหัส {summary.student.studentCode}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 pt-0.5 text-xs font-semibold">
                    <span className="text-slate-700 font-mono tabular-nums">
                      คะแนนสุทธิ{' '}
                      <span className="text-[#0F3D5E] font-bold">{summary.netScore}</span>
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={
                        summary.conduct.tier === 'excellent'
                          ? 'text-emerald-700'
                          : summary.conduct.tier === 'normal'
                            ? 'text-sky-700'
                            : summary.conduct.tier === 'watch'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                      }
                    >
                      {summary.conduct.label}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleCloseSafe}
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D5E]/40"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              {/* Saved Confirmation Bar */}
              <AnimatePresence mode="wait">
                {savedBanner && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className={`rounded-2xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2 text-white shadow-sm ${
                      savedBanner.type === 'merit' ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span className="truncate">บันทึกเรียบร้อย: {savedBanner.text}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {canRecord ? (
                <>
                  {/* 2-Column Interactive Gradient Choice Cards */}
                  <div className="grid grid-cols-2 gap-3.5">
                    {BEHAVIOR_TYPE_CARDS.map((card) => {
                      const active = selectedType === card.type;
                      const Icon = card.Icon;
                      return (
                        <motion.button
                          key={card.type}
                          type="button"
                          disabled={saving}
                          aria-pressed={active}
                          whileHover={
                            prefersReducedMotion || saving ? undefined : { y: -3 }
                          }
                          whileTap={
                            prefersReducedMotion || saving ? undefined : { scale: 0.96 }
                          }
                          animate={{ scale: active && !prefersReducedMotion ? 1.03 : 1 }}
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          onClick={() => handleSwitchType(card.type)}
                          className={`relative rounded-[20px] border-2 p-4 flex flex-col items-center justify-center gap-2.5 text-center transition-all duration-300 ease-out cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D5E]/40 ${
                            active
                              ? `${card.activeGradient} ${card.activeBorder} ${card.activeGlow}`
                              : `${card.idleGradient} ${card.idleBorder} shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12)] hover:shadow-[0_12px_24px_-10px_rgba(15,23,42,0.18)]`
                          }`}
                        >
                          <AnimatePresence>
                            {active && (
                              <motion.span
                                key={`check-${card.type}`}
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

                  {/* Quick-Tap Indicator List */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      แตะตัวชี้วัดเพื่อบันทึกทันที
                    </p>
                    {typeIndicators.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50">
                        ยังไม่มีตัวชี้วัดที่เปิดใช้งานในหมวดนี้
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-0.5">
                        {typeIndicators.map((ind) => {
                          const isSelected = selectedIndicator?.id === ind.id;
                          const isMerit = ind.type === 'merit';
                          return (
                            <motion.button
                              key={ind.id}
                              type="button"
                              disabled={saving}
                              whileHover={prefersReducedMotion || saving ? undefined : { y: -1 }}
                              whileTap={prefersReducedMotion || saving ? undefined : { scale: 0.98 }}
                              transition={{ duration: 0.2 }}
                              onClick={() => void handleQuickIndicatorTap(ind)}
                              className={`w-full px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition-all duration-300 cursor-pointer disabled:opacity-50 ${
                                isMerit
                                  ? isSelected
                                    ? 'border-emerald-400 bg-gradient-to-r from-emerald-50 to-teal-50/60 text-emerald-950 shadow-[0_8px_18px_-10px_rgba(16,185,129,0.4)]'
                                    : 'border-slate-200/80 bg-white hover:border-emerald-300 hover:bg-emerald-50/40 text-slate-800'
                                  : isSelected
                                    ? 'border-rose-400 bg-gradient-to-r from-rose-50 to-red-50/60 text-rose-950 shadow-[0_8px_18px_-10px_rgba(244,63,94,0.4)]'
                                    : 'border-slate-200/80 bg-white hover:border-rose-300 hover:bg-rose-50/40 text-slate-800'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs sm:text-sm font-semibold leading-snug truncate">
                                  {ind.title}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {ind.code} · {ind.category}
                                </p>
                              </div>
                              <span
                                className={`font-mono tabular-nums text-xs sm:text-sm font-bold shrink-0 ${
                                  isMerit ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {isMerit ? `+${ind.points}` : `-${ind.points}`}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Custom Note / Date / Points Row */}
                  <div className="pt-2 border-t border-slate-200/70 space-y-2.5">
                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="date"
                        value={dateKey}
                        max={getTodayDateKey()}
                        onChange={(e) => setDateKey(e.target.value)}
                        aria-label="วันที่บันทึก"
                        className="col-span-5 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/90 text-xs font-mono tabular-nums focus:bg-white focus:outline-none focus:border-[#0F3D5E]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={pointsInput}
                        onChange={(e) => setPointsInput(e.target.value)}
                        aria-label="จำนวนคะแนน"
                        className="col-span-3 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/90 text-xs font-mono tabular-nums text-right focus:bg-white focus:outline-none focus:border-[#0F3D5E]"
                      />
                      <motion.button
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                        type="button"
                        disabled={saving || !selectedIndicator}
                        onClick={() => void handleCustomSave()}
                        className={`col-span-4 min-h-[40px] px-2.5 py-1.5 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors ${
                          selectedType === 'merit'
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                      >
                        {saving ? 'กำลังบันทึก...' : 'บันทึกเอง'}
                      </motion.button>
                    </div>
                    <input
                      type="text"
                      maxLength={300}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="หมายเหตุเพิ่มเติม (กรอกก่อนแตะตัวชี้วัดได้)..."
                      className="w-full min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/90 focus:bg-white text-xs focus:outline-none focus:border-[#0F3D5E] transition-colors"
                    />
                  </div>
                </>
              ) : (
                <div className="py-3 text-center space-y-2">
                  <p className="text-xs text-slate-600">
                    คะแนนเพิ่มสะสม{' '}
                    <span className="font-mono font-bold text-emerald-700">
                      +{summary.meritPoints}
                    </span>{' '}
                    · คะแนนหักสะสม{' '}
                    <span className="font-mono font-bold text-rose-700">
                      -{summary.demeritPoints}
                    </span>{' '}
                    · บันทึกทั้งหมด {summary.totalEvents} ครั้ง
                  </p>
                </div>
              )}

              {/* Footer Detail Button */}
              <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                <motion.button
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                  type="button"
                  onClick={() => {
                    handleCloseSafe();
                    onOpenDetail();
                  }}
                  className="min-h-[42px] flex-1 px-4 py-2 rounded-xl border border-slate-200/90 bg-slate-50/80 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Eye className="w-4 h-4 text-[#0F3D5E]" />
                  ดูประวัตินักเรียนรายบุคคล
                </motion.button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
