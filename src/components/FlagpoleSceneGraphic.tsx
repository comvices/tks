import { motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { AttendanceStatus } from '../types/attendance';

interface FlagpoleSceneGraphicProps {
  gradeLabel: string;
  roomLabel: string;
  total: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  isSubmitted?: boolean;
  rosterStatuses?: AttendanceStatus[];
}

export function FlagpoleSceneGraphic({
  gradeLabel,
  roomLabel,
  total,
  present,
  late,
  leave,
  absent,
  isSubmitted = false,
  rosterStatuses = [],
}: FlagpoleSceneGraphicProps) {
  const prefersReducedMotion = useReducedMotion();

  const attended = present + late;
  const attendancePct = total > 0 ? Math.round((attended / total) * 100) : 0;
  const presentPct = total > 0 ? (present / total) * 100 : 0;
  const latePct = total > 0 ? (late / total) * 100 : 0;
  const leavePct = total > 0 ? (leave / total) * 100 : 0;
  const absentPct = total > 0 ? (absent / total) * 100 : 0;
  const isFullHouse = total > 0 && absent === 0 && late === 0 && leave === 0;

  // Circular ring math (r = 40)
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (attendancePct / 100) * circumference;

  // Raise Thai flag along mast smoothly based on attendance ratio (top = 20, low = 76)
  const flagY = 76 - (attendancePct / 100) * 56;

  // Build up to 14 illustrative student figures representing real room attendance states
  const figureStatuses: AttendanceStatus[] =
    rosterStatuses.length > 0
      ? rosterStatuses.slice(0, 14)
      : [
          ...Array(Math.min(present, 14)).fill('present' as const),
          ...Array(Math.min(late, 14)).fill('late' as const),
          ...Array(Math.min(leave, 14)).fill('leave' as const),
          ...Array(Math.min(absent, 14)).fill('absent' as const),
        ].slice(0, 14);

  const getFigureFill = (st: AttendanceStatus) => {
    if (st === 'present') return '#0F3D5E';
    if (st === 'late') return '#D97706';
    if (st === 'leave') return '#0284C7';
    return '#CBD5E1';
  };

  const getFigureHeadFill = (st: AttendanceStatus) => {
    if (st === 'present') return '#047857';
    if (st === 'late') return '#B45309';
    if (st === 'leave') return '#0369A1';
    return '#94A3B8';
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-[#F4F9FF] via-white to-[#EEF8F4] p-3.5 sm:p-4 xl:p-5">
      <div className="flex items-center justify-between gap-3 sm:gap-4 xl:gap-5">
        {/* Left + Center: Compact Horizontal Hero on Mobile/Tablet, Full Scene on Desktop xl+ */}
        <div className="flex items-center gap-3 sm:gap-4 xl:gap-5 min-w-0 flex-1">
          <div className="w-20 h-[68px] sm:w-28 sm:h-20 xl:w-56 xl:h-36 rounded-xl xl:rounded-2xl bg-gradient-to-b from-sky-100/90 via-sky-50/70 to-emerald-50 border border-sky-200/80 shrink-0 relative overflow-hidden flex items-end justify-center">
            <svg viewBox="0 0 260 148" className="w-full h-full" aria-hidden="true">
              <defs>
                <linearGradient id="morningSkyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.8" />
                  <stop offset="65%" stopColor="#EFF6FF" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#DCFCE7" stopOpacity="0.85" />
                </linearGradient>
                <linearGradient id="morningSunGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="100%" stopColor="#F59E0B" />
                </linearGradient>
                <linearGradient id="hillBackGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#6EE7B7" stopOpacity="0.35" />
                </linearGradient>
              </defs>

              <rect width="260" height="148" fill="url(#morningSkyGrad)" />

              {/* Distant Hills (Songkhla Landscape) */}
              <path
                d="M0 112 Q55 88 125 106 Q190 86 260 108 L260 148 L0 148 Z"
                fill="url(#hillBackGrad)"
              />

              {/* Morning Sun & Subtle Rays */}
              <g opacity="0.35">
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                  <line
                    key={deg}
                    x1="214"
                    y1="10"
                    x2="214"
                    y2="17"
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    transform={`rotate(${deg} 214 32)`}
                  />
                ))}
              </g>

              {/* Morning Sun */}
              <circle
                cx="214"
                cy="32"
                r="14"
                fill="url(#morningSunGrad)"
              />
              <circle cx="214" cy="32" r="22" fill="#FDE047" opacity="0.2" />

              {/* Soft Morning Clouds */}
              <g opacity="0.82">
                <ellipse cx="42" cy="28" rx="16" ry="6.5" fill="#FFFFFF" />
                <ellipse cx="54" cy="25" rx="12" ry="7.5" fill="#FFFFFF" />
                <ellipse cx="142" cy="22" rx="13" ry="5" fill="#FFFFFF" opacity="0.7" />
              </g>

              {/* School Building Silhouette in Background */}
              <g transform="translate(132, 86)" opacity="0.88">
                <rect x="6" y="14" width="96" height="22" rx="2" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
                <path d="M0 15 L54 2 L108 15 Z" fill="#0F3D5E" />
                <rect x="44" y="18" width="20" height="18" rx="1.5" fill="#E2E8F0" />
                {[14, 26, 72, 84].map((wx) => (
                  <rect key={wx} x={wx} y="20" width="7" height="7" rx="1" fill="#BAE6FD" />
                ))}
              </g>

              {/* Assembly Lawn & Stone Courtyard */}
              <path d="M0 120 Q130 112 260 120 L260 148 L0 148 Z" fill="#BBF7D0" />
              <rect x="28" y="114" width="40" height="8" rx="2.5" fill="#94A3B8" />
              <rect x="36" y="108" width="24" height="6.5" rx="2" fill="#CBD5E1" />

              {/* Flagpole Mast & Finial */}
              <rect x="46.5" y="16" width="3.5" height="92" rx="1.75" fill="#334155" />
              <circle cx="48.25" cy="14" r="3.8" fill="#EAB308" />

              {/* Celebration Gold Halo when 100% present */}
              {isFullHouse && (
                <circle cx="48.25" cy="14" r="8" fill="none" stroke="#FBBF24" strokeWidth="1.4" opacity="0.85" />
              )}

              {/* Thai National Flag (Trairanga) rising smoothly with attendance % */}
              <motion.g
                initial={false}
                animate={{ y: flagY }}
                transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              >
                <rect x="50" y="0" width="42" height="4" fill="#DC2626" />
                <rect x="50" y="4" width="42" height="4" fill="#FFFFFF" />
                <rect x="50" y="8" width="42" height="8" fill="#1E3A8A" />
                <rect x="50" y="16" width="42" height="4" fill="#FFFFFF" />
                <rect x="50" y="20" width="42" height="4" fill="#DC2626" />
                <rect
                  x="50"
                  y="0"
                  width="42"
                  height="24"
                  fill="none"
                  stroke="#0F172A"
                  strokeOpacity="0.14"
                  strokeWidth="0.7"
                />
              </motion.g>

              {/* Dynamic Student Lineup Crowd (Reflects Live Attendance Statuses) */}
              <g transform="translate(86, 114)">
                {figureStatuses.length === 0 ? (
                  [0, 1, 2, 3, 4, 5].map((idx) => (
                    <g key={idx} transform={`translate(${idx * 24}, 0)`} opacity="0.45">
                      <circle cx="8" cy="6" r="4" fill="#64748B" />
                      <path d="M2 22 C2 14 14 14 14 22 Z" fill="#64748B" />
                    </g>
                  ))
                ) : (
                  figureStatuses.map((st, idx) => {
                    const col = idx % 7;
                    const row = Math.floor(idx / 7);
                    const x = col * 23 + (row === 1 ? 10 : 0);
                    const y = row * 10 - 2;
                    const isAbsent = st === 'absent';
                    return (
                      <motion.g
                        key={idx}
                        initial={false}
                        animate={
                          prefersReducedMotion
                            ? { opacity: isAbsent ? 0.45 : 1 }
                            : {
                                y: isAbsent ? 2 : 0,
                                opacity: isAbsent ? 0.45 : 1,
                              }
                        }
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                      >
                        <g transform={`translate(${x}, ${y})`}>
                          <circle
                            cx="7.5"
                            cy="5.5"
                            r="3.8"
                            fill={getFigureHeadFill(st)}
                          />
                          <path
                            d="M2 19 C2 12.2 13 12.2 13 19 Z"
                            fill={getFigureFill(st)}
                            stroke={isAbsent ? '#DC2626' : '#FFFFFF'}
                            strokeWidth={isAbsent ? '1' : '0.7'}
                            strokeDasharray={isAbsent ? '2 1.5' : undefined}
                          />
                        </g>
                      </motion.g>
                    );
                  })
                )}
              </g>
            </svg>
          </div>

          {/* Center: Clean Room Identity + Stacked Breakdown */}
          <div className="min-w-0 flex-1 space-y-1.5 xl:space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500">
              <span className="hidden sm:inline font-semibold text-[#0F3D5E]">เข้าแถวหน้าเสาธง</span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden md:inline">ชั้น {gradeLabel}</span>
              <span className="hidden md:inline" aria-hidden="true">·</span>
              <span className="font-semibold text-slate-800">ห้อง {roomLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{total} คน</span>
              {isSubmitted && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ยืนยันยอดแล้ว</span>
                    <span className="sm:hidden">ส่งแล้ว</span>
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="text-base sm:text-xl xl:text-2xl font-bold text-slate-900 tracking-tight">
                มาเรียน{' '}
                <span className="font-mono tabular-nums text-emerald-700">
                  {attended}/{total}
                </span>{' '}
                <span className="text-xs sm:text-base font-semibold text-slate-600">คน</span>
              </h3>
              {isFullHouse ? (
                <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  ครบ 100%
                </span>
              ) : total > 0 ? (
                <span className="hidden md:inline text-xs text-slate-500">
                  {absent > 0 ? `ขาดเรียน ${absent} คน` : ''}
                  {absent > 0 && late > 0 ? ' · ' : ''}
                  {late > 0 ? `มาสาย ${late} คน` : ''}
                  {(absent > 0 || late > 0) && leave > 0 ? ' · ' : ''}
                  {leave > 0 ? `ลา ${leave} คน` : ''}
                </span>
              ) : null}
            </div>

            {/* Live Stacked Proportion Bar */}
            <div className="w-full max-w-lg space-y-1 pt-0.5">
              <div className="h-2 sm:h-2.5 xl:h-3 w-full rounded-full bg-slate-200/80 overflow-hidden flex">
                {presentPct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${presentPct}%` }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-emerald-600"
                    title={`มาเรียนปกติ ${present} คน`}
                  />
                )}
                {latePct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${latePct}%` }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-amber-500"
                    title={`มาสาย ${late} คน`}
                  />
                )}
                {leavePct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${leavePct}%` }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-sky-500"
                    title={`ลา ${leave} คน`}
                  />
                )}
                {absentPct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${absentPct}%` }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-red-600"
                    title={`ขาดเรียน ${absent} คน`}
                  />
                )}
              </div>

              <div className="hidden xl:flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-slate-600 font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  มา {present}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  สาย {late}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-500" />
                  ลา {leave}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-600" />
                  ขาด {absent}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Animated Circular Attendance Ring Gauge */}
        <div className="flex items-center shrink-0">
          <div className="relative w-16 h-16 sm:w-20 sm:h-20 xl:w-28 xl:h-28 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="8"
              />
              <motion.circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={
                  attendancePct >= 90
                    ? '#059669'
                    : attendancePct >= 75
                      ? '#D97706'
                      : '#DC2626'
                }
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={false}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-sm sm:text-lg xl:text-2xl font-bold text-slate-900 font-mono tabular-nums leading-none">
                {attendancePct}%
              </span>
              <span className="hidden xl:block text-[11px] text-slate-500 mt-1">อัตราเข้าแถว</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
