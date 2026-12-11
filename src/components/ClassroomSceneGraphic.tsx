import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, Ban, CheckCircle2, Sparkles } from 'lucide-react';
import { AttendanceStatus } from '../types/attendance';

interface ClassroomSceneGraphicProps {
  periodNumber: number;
  timeRange?: string;
  classroom: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  total: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  truantCount: number;
  isSaved?: boolean;
  isSubstitute?: boolean;
  isCancelled?: boolean;
  cancelReason?: string;
  rosterStatuses?: AttendanceStatus[];
}

export function ClassroomSceneGraphic({
  periodNumber,
  timeRange,
  classroom,
  subjectCode,
  subjectName,
  teacherName,
  total,
  present,
  late,
  leave,
  absent,
  truantCount,
  isSaved = false,
  isSubstitute = false,
  isCancelled = false,
  cancelReason,
  rosterStatuses = [],
}: ClassroomSceneGraphicProps) {
  const prefersReducedMotion = useReducedMotion();

  const attended = present + late;
  const attendancePct = total > 0 ? Math.round((attended / total) * 100) : 0;
  const presentPct = total > 0 ? (present / total) * 100 : 0;
  const latePct = total > 0 ? (late / total) * 100 : 0;
  const leavePct = total > 0 ? (leave / total) * 100 : 0;
  const absentPct = total > 0 ? (absent / total) * 100 : 0;
  const isFullHouse = total > 0 && absent === 0 && late === 0 && leave === 0 && !isCancelled;

  // Circular ring gauge math (r = 40)
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = isCancelled
    ? circumference
    : circumference - (attendancePct / 100) * circumference;

  // Up to 12 desk positions (2 rows x 6 desks) mirroring real student attendance states
  const deskStatuses: AttendanceStatus[] =
    rosterStatuses.length > 0
      ? rosterStatuses.slice(0, 12)
      : [
          ...Array(Math.min(present, 12)).fill('present' as const),
          ...Array(Math.min(late, 12)).fill('late' as const),
          ...Array(Math.min(leave, 12)).fill('leave' as const),
          ...Array(Math.min(absent, 12)).fill('absent' as const),
        ].slice(0, 12);

  const getStudentFill = (st: AttendanceStatus) => {
    if (st === 'present') return '#0F3D5E';
    if (st === 'late') return '#D97706';
    if (st === 'leave') return '#0284C7';
    return '#E2E8F0';
  };

  const getStudentHead = (st: AttendanceStatus) => {
    if (st === 'present') return '#047857';
    if (st === 'late') return '#B45309';
    if (st === 'leave') return '#0369A1';
    return '#CBD5E1';
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-[#F4F8FC] via-white to-[#EEF7F3] p-3.5 sm:p-4 xl:p-5">
      <div className="flex items-center justify-between gap-3 sm:gap-4 xl:gap-5">
        {/* Left + Center: Animated Classroom Illustration + Live Lesson Summary */}
        <div className="flex items-center gap-3 sm:gap-4 xl:gap-5 min-w-0 flex-1">
          {/* Illustrated Interactive Classroom SVG */}
          <div className="w-22 h-[72px] sm:w-32 sm:h-24 xl:w-56 xl:h-36 rounded-xl xl:rounded-2xl bg-gradient-to-b from-slate-50 via-[#F8FBFF] to-[#EEF4F9] border border-slate-200/90 shrink-0 relative overflow-hidden flex items-end justify-center">
            <svg viewBox="0 0 260 148" className="w-full h-full" aria-hidden="true">
              <defs>
                <linearGradient id="classroomWallGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F8FAFC" />
                  <stop offset="72%" stopColor="#EFF6FF" />
                  <stop offset="100%" stopColor="#E2E8F0" />
                </linearGradient>
                <linearGradient id="chalkboardGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#0F3D5E" />
                  <stop offset="100%" stopColor="#0B4F4A" />
                </linearGradient>
                <linearGradient id="windowGlowGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0.4" />
                </linearGradient>
                <linearGradient id="sunBeamGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Classroom Wall & Warm Wood Floor */}
              <rect width="260" height="148" fill="url(#classroomWallGrad)" />
              <rect x="0" y="96" width="260" height="52" fill="#F1F5F9" />
              <line x1="0" y1="96" x2="260" y2="96" stroke="#CBD5E1" strokeWidth="1" />

              {/* Left Classroom Window + Sunlight Beam */}
              <g>
                <rect
                  x="14"
                  y="16"
                  width="36"
                  height="52"
                  rx="3"
                  fill="url(#windowGlowGrad)"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                />
                <line x1="32" y1="16" x2="32" y2="68" stroke="#FFFFFF" strokeWidth="1.4" />
                <line x1="14" y1="42" x2="50" y2="42" stroke="#FFFFFF" strokeWidth="1.4" />
                <polygon
                  points="16,68 50,68 96,142 32,142"
                  fill="url(#sunBeamGrad)"
                  opacity="0.72"
                />
              </g>

              {/* Wall Clock above Board */}
              <g transform="translate(226, 28)">
                <circle cx="0" cy="0" r="10.5" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" />
                <circle cx="0" cy="0" r="1.3" fill="#0F3D5E" />
                <line x1="0" y1="0" x2="0" y2="-5.5" stroke="#0F3D5E" strokeWidth="1.5" strokeLinecap="round" />
                <line
                  x1="0"
                  y1="0"
                  x2="5"
                  y2="2"
                  stroke="#D97706"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </g>

              {/* Main Front Chalkboard / Smart Board */}
              <g transform="translate(62, 16)">
                {/* Wooden Board Frame */}
                <rect
                  x="0"
                  y="0"
                  width="142"
                  height="64"
                  rx="5"
                  fill="url(#chalkboardGrad)"
                  stroke="#B45309"
                  strokeWidth="2.5"
                />
                {/* Chalk Tray */}
                <rect x="14" y="62.5" width="114" height="4" rx="1.5" fill="#92400E" />
                <rect x="28" y="60.5" width="12" height="2.2" rx="1" fill="#F8FAFC" />
                <rect x="44" y="60.5" width="10" height="2.2" rx="1" fill="#FDE68A" />

                {/* Period & Subject Graphic Lines on Chalkboard */}
                <text
                  x="12"
                  y="20"
                  fill="#A7F3D0"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  คาบ {periodNumber} · {classroom}
                </text>
                <text
                  x="12"
                  y="35"
                  fill="#FFFFFF"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="sans-serif"
                >
                  {isCancelled ? 'งดสอน / กิจกรรม' : subjectCode || 'CHECK-IN'}
                </text>

                {/* Animated Chalk Progress Underline */}
                <motion.line
                  x1="12"
                  y1="44"
                  x2={12 + Math.max(20, (attendancePct / 100) * 116)}
                  y2="44"
                  stroke={isCancelled ? '#FBBF24' : '#34D399'}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  initial={false}
                  animate={{ x2: 12 + Math.max(18, (attendancePct / 100) * 116) }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                />
                <line
                  x1="12"
                  y1="51"
                  x2="78"
                  y2="51"
                  stroke="rgba(255,255,255,0.28)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <line
                  x1="86"
                  y1="51"
                  x2="118"
                  y2="51"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />

                {/* Full House Sparkle Star on Board */}
                {isFullHouse && (
                  <g transform="translate(126, 18)">
                    <circle cx="0" cy="0" r="6" fill="#FDE047" opacity="0.25" />
                    <path
                      d="M0 -4.5 L1.2 -1.2 L4.5 0 L1.2 1.2 L0 4.5 L-1.2 1.2 L-4.5 0 L-1.2 -1.2 Z"
                      fill="#FDE047"
                    />
                  </g>
                )}
              </g>

              {/* Teacher Desk on Front Right */}
              <g transform="translate(206, 82)">
                <rect x="0" y="6" width="38" height="16" rx="2" fill="#D97706" opacity="0.85" />
                <rect x="-2" y="4" width="42" height="4" rx="1.5" fill="#B45309" />
                {/* Open Notebook on Teacher Desk */}
                <rect x="7" y="0" width="14" height="4.5" rx="1" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.6" />
              </g>

              {/* Live Seated Classroom Desks (2 rows x 6 desks) */}
              <g transform="translate(20, 96)">
                {deskStatuses.length === 0 ? (
                  [0, 1, 2, 3, 4, 5].map((idx) => (
                    <g key={idx} transform={`translate(${idx * 34}, 10)`} opacity="0.45">
                      <circle cx="11" cy="5" r="4" fill="#64748B" />
                      <rect x="2" y="13" width="18" height="9" rx="2" fill="#CBD5E1" />
                    </g>
                  ))
                ) : (
                  deskStatuses.map((st, idx) => {
                    const col = idx % 6;
                    const row = Math.floor(idx / 6);
                    const x = col * 34 + (row === 1 ? 8 : 0);
                    const y = row * 19 + 4;
                    const isAbsent = st === 'absent' || isCancelled;
                    return (
                      <motion.g
                        key={idx}
                        initial={false}
                        animate={
                          prefersReducedMotion
                            ? { opacity: isAbsent ? 0.5 : 1 }
                            : { y: isAbsent ? 1.5 : 0, opacity: isAbsent ? 0.55 : 1 }
                        }
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                      >
                        <g transform={`translate(${x}, ${y})`}>
                          {/* Student Silhouette */}
                          <circle
                            cx="11"
                            cy="4.5"
                            r="3.8"
                            fill={isCancelled ? '#CBD5E1' : getStudentHead(st)}
                          />
                          <path
                            d="M5 13.5 C5 8.8 17 8.8 17 13.5 Z"
                            fill={isCancelled ? '#E2E8F0' : getStudentFill(st)}
                            stroke={st === 'absent' && !isCancelled ? '#DC2626' : '#FFFFFF'}
                            strokeWidth={st === 'absent' && !isCancelled ? '0.9' : '0.6'}
                            strokeDasharray={st === 'absent' && !isCancelled ? '2 1.5' : undefined}
                          />
                          {/* Classroom Desk */}
                          <rect
                            x="2"
                            y="13"
                            width="18"
                            height="6.5"
                            rx="1.5"
                            fill="#D97706"
                            fillOpacity="0.22"
                            stroke="#B45309"
                            strokeOpacity="0.45"
                            strokeWidth="0.7"
                          />
                        </g>
                      </motion.g>
                    );
                  })
                )}
              </g>
            </svg>
          </div>

          {/* Center: Clean Subject Identity + Live Attendance Progress */}
          <div className="min-w-0 flex-1 space-y-1.5 xl:space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500">
              <span className="font-mono font-bold text-[#0F3D5E]">
                คาบ {periodNumber}
                {timeRange ? ` (${timeRange})` : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-800">{classroom}</span>
              <span className="hidden md:inline" aria-hidden="true">·</span>
              <span className="hidden md:inline truncate max-w-[180px]">ครู {teacherName}</span>
              {isSaved && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{isSubstitute ? 'บันทึกแล้ว (สอนแทน)' : 'บันทึกแล้ว'}</span>
                  </span>
                </>
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="text-xs sm:text-sm font-semibold text-slate-700 truncate">
                {subjectCode} {subjectName}
              </p>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                {isCancelled ? (
                  <h3 className="text-base sm:text-xl font-bold text-amber-800 inline-flex items-center gap-1.5">
                    <Ban className="w-4 h-4 shrink-0" />
                    งดสอน / คาบกิจกรรม{cancelReason ? ` (${cancelReason})` : ''}
                  </h3>
                ) : (
                  <h3 className="text-base sm:text-xl xl:text-2xl font-bold text-slate-900 tracking-tight">
                    เข้าเรียน{' '}
                    <span className="font-mono tabular-nums text-emerald-700">
                      {attended}/{total}
                    </span>{' '}
                    <span className="text-xs sm:text-base font-semibold text-slate-600">คน</span>
                  </h3>
                )}

                {isFullHouse && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <Sparkles className="w-3.5 h-3.5" />
                    เข้าเรียนครบ 100%
                  </span>
                )}

                {!isCancelled && truantCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    เสี่ยงหนีเรียน {truantCount} คน
                  </span>
                )}
              </div>
            </div>

            {/* Live Stacked Proportion Bar */}
            {!isCancelled && (
              <div className="w-full max-w-lg space-y-1 pt-0.5">
                <div className="h-2 sm:h-2.5 xl:h-3 w-full rounded-full bg-slate-200/80 overflow-hidden flex">
                  {presentPct > 0 && (
                    <motion.div
                      initial={false}
                      animate={{ width: `${presentPct}%` }}
                      transition={{ duration: 0.3, ease: 'easeOut' }}
                      className="h-full bg-emerald-600"
                      title={`มาเรียน ${present} คน`}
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
            )}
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
                  isCancelled
                    ? '#F59E0B'
                    : attendancePct >= 90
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
                {isCancelled ? 'งด' : `${attendancePct}%`}
              </span>
              <span className="hidden xl:block text-[11px] text-slate-500 mt-1">
                {isCancelled ? 'คาบกิจกรรม' : 'เข้าเรียนคาบนี้'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
