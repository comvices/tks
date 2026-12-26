import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BellRing, Calendar, KeyRound, LogOut, User } from 'lucide-react';
import schoolCourtyardImg from '../assets/images/school_courtyard_1794552101083.jpg';
import { SCHOOL_LOCATION, SCHOOL_LOGO_URL, SCHOOL_NAME } from '../types/attendance';

/**
 * Subtle decorative background line-art for mobile & tablet workspace (< lg)
 */
export function MobileCanvasLineArtBackdrop() {
  return (
    <div
      className="no-print lg:hidden pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 640 960"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full opacity-55"
      >
        <defs>
          <linearGradient id="mcLineTop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="mcLineBottom" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0F3D5E" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.12" />
          </linearGradient>
        </defs>

        <path
          d="M-40,175 C120,105 260,220 440,150 C540,112 610,142 680,115"
          fill="none"
          stroke="url(#mcLineTop)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M-40,780 C130,715 310,835 500,750 C580,715 625,738 680,712"
          fill="none"
          stroke="url(#mcLineBottom)"
          strokeWidth="1.4"
          strokeDasharray="4 6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Compact decorative wave & school crest backdrop graphic for the Mobile/Tablet menu drawer
 */
export function MenuDrawerBannerGraphic() {
  return (
    <svg
      viewBox="0 0 360 110"
      preserveAspectRatio="none"
      className="pointer-events-none select-none absolute inset-0 w-full h-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="menuDrawerWave1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.16" />
        </linearGradient>
        <linearGradient id="menuDrawerWave2" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.08" />
        </linearGradient>
      </defs>

      <path
        d="M0,70 C90,26 185,95 280,45 C315,26 340,32 360,20 L360,110 L0,110 Z"
        fill="url(#menuDrawerWave1)"
      />
      <path
        d="M0,90 C110,112 215,52 360,72 L360,110 L0,110 Z"
        fill="url(#menuDrawerWave2)"
      />
      <path
        d="M0,66 C92,22 186,88 282,40 C316,22 340,28 360,17"
        fill="none"
        stroke="#BAE6FD"
        strokeOpacity="0.35"
        strokeWidth="1.3"
      />

      {/* Minimal school pavilion & flagpole silhouette on the right */}
      <g transform="translate(274, 24)" opacity="0.36">
        <rect x="6" y="34" width="58" height="24" rx="2" fill="#FFFFFF" fillOpacity="0.35" />
        <path d="M0,36 L35,16 L70,36 Z" fill="#FFFFFF" fillOpacity="0.55" />
        <rect x="29" y="42" width="12" height="16" rx="1.5" fill="#0F3D5E" fillOpacity="0.45" />
        <rect x="33.5" y="0" width="2" height="20" fill="#FDE047" />
        <path d="M35.5,2 H47 V9 H35.5 Z" fill="#F87171" />
      </g>

      <circle
        cx="256"
        cy="26"
        r="5.5"
        fill="#FDE047"
        fillOpacity="0.78"
      />
    </svg>
  );
}

/**
 * Live animated hero visual card for ExecutiveDashboardView on Phone & Tablet (< xl)
 */
export function DashboardHeroGraphic({
  ratePercent,
  present,
  late,
  leave,
  absent,
  total,
  submittedRooms,
  totalRooms,
}: {
  ratePercent: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  total: number;
  submittedRooms: number;
  totalRooms: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const safeRate = Math.max(0, Math.min(100, ratePercent));
  const r = 34;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference - (safeRate / 100) * circumference;

  const safeTotal = Math.max(1, total);
  const wPresent = (present / safeTotal) * 100;
  const wLate = (late / safeTotal) * 100;
  const wLeave = (leave / safeTotal) * 100;
  const wAbsent = (absent / safeTotal) * 100;

  return (
    <div className="xl:hidden relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F3D5E] via-[#134B72] to-[#0D5C63] text-white p-4 sm:p-5 shadow-sm">
      {/* Decorative soft mesh, school photo vignette & colorful line-art wave SVG */}
      <img
        src={schoolCourtyardImg}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none absolute right-0 top-0 h-full w-1/2 object-cover opacity-15 mix-blend-luminosity"
      />
      <svg
        viewBox="0 0 400 160"
        preserveAspectRatio="none"
        className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-65"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dashHeroWave" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        <path
          d="M0,115 C110,70 215,138 330,90 C365,75 385,82 400,74 L400,160 L0,160 Z"
          fill="url(#dashHeroWave)"
        />
        <path
          d="M0,110 C115,64 218,132 336,84 C368,71 386,78 400,70"
          fill="none"
          stroke="#7DD3FC"
          strokeOpacity="0.4"
          strokeWidth="1.5"
        />
        <circle cx="345" cy="30" r="46" fill="#38BDF8" fillOpacity="0.09" />
        <circle cx="365" cy="24" r="18" fill="#FDE047" fillOpacity="0.16" />
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-4">
        {/* Left: Live Percentage Gauge SVG */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative w-20 h-20 sm:w-22 sm:h-22 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 84 84" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle
                cx="42"
                cy="42"
                r={r}
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="7.5"
              />
              <motion.circle
                cx="42"
                cy="42"
                r={r}
                fill="none"
                stroke="#34D399"
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={false}
                animate={{ strokeDashoffset: dashOffset }}
                transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-base sm:text-lg font-bold font-mono tabular-nums leading-none">
                {safeRate.toFixed(0)}%
              </span>
              <span className="text-[10px] text-sky-100/80 mt-0.5">มาเรียน</span>
            </div>
          </div>

          <div className="min-w-0 space-y-1">
            <p className="text-xs text-sky-100/85 font-medium">ภาพรวมทั้งโรงเรียนวันนี้</p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums leading-tight">
              {present + late}{' '}
              <span className="text-xs sm:text-sm font-normal text-sky-100/80 font-sans">
                / {total} คน
              </span>
            </p>
            <p className="text-[11px] text-emerald-200 font-mono tabular-nums">
              ส่งยอดแล้ว {submittedRooms}/{totalRooms} ห้อง
            </p>
          </div>
        </div>

        {/* Right: Mini Vector Skyline / Bar Pulse Illustration */}
        <svg
          viewBox="0 0 96 68"
          className="hidden sm:block w-24 h-17 shrink-0 opacity-95"
          aria-hidden="true"
        >
          <rect x="8" y="42" width="12" height="20" rx="3" fill="#34D399" fillOpacity="0.9" />
          <rect x="25" y="28" width="12" height="34" rx="3" fill="#38BDF8" fillOpacity="0.9" />
          <rect x="42" y="18" width="12" height="44" rx="3" fill="#FBBF24" fillOpacity="0.92" />
          <rect x="59" y="10" width="12" height="52" rx="3" fill="#FFFFFF" fillOpacity="0.95" />
          <rect x="76" y="22" width="12" height="40" rx="3" fill="#34D399" fillOpacity="0.82" />
          <path
            d="M14,34 L31,20 L48,12 L65,5 L82,15"
            fill="none"
            stroke="#FDE047"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="65" cy="5" r="3" fill="#FDE047" />
        </svg>
      </div>

      {/* Live Proportional Stacked Bar */}
      <div className="relative z-10 mt-3.5 space-y-1.5">
        <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden flex">
          {wPresent > 0 && <div style={{ width: `${wPresent}%` }} className="bg-emerald-400 h-full" />}
          {wLate > 0 && <div style={{ width: `${wLate}%` }} className="bg-amber-300 h-full" />}
          {wLeave > 0 && <div style={{ width: `${wLeave}%` }} className="bg-sky-300 h-full" />}
          {wAbsent > 0 && <div style={{ width: `${wAbsent}%` }} className="bg-rose-400 h-full" />}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-sky-100/90 font-mono tabular-nums">
          <span>ปกติ {present}</span>
          <span>สาย {late}</span>
          <span>ลา {leave}</span>
          <span>ขาด {absent}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Animated radar / cross-check shield line-art SVG for TruancyMonitorView on Phone & Tablet (< xl)
 */
export function TruancyRadarGraphic({
  riskCount,
  recordedSessions,
}: {
  riskCount: number;
  recordedSessions: number;
}) {
  const hasRisk = riskCount > 0;

  return (
    <div className="xl:hidden relative overflow-hidden flex items-center gap-3.5 rounded-2xl border border-sky-200/80 bg-gradient-to-r from-rose-50/45 via-white to-sky-50/80 p-3.5">
      {/* Subtle decorative line-art arc in corner */}
      <svg
        viewBox="0 0 120 64"
        className="pointer-events-none select-none absolute right-0 top-0 h-full w-28 opacity-65"
        aria-hidden="true"
      >
        <path d="M40,64 C65,24 92,38 120,8" fill="none" stroke="#38BDF8" strokeOpacity="0.28" strokeWidth="1.4" />
        <path d="M58,64 C82,36 102,46 120,24" fill="none" stroke="#F59E0B" strokeOpacity="0.24" strokeWidth="1.2" strokeDasharray="3 4" />
      </svg>

      <svg viewBox="0 0 88 64" className="relative z-10 w-20 h-14 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="truancyShieldGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={hasRisk ? '#E11D48' : '#059669'} />
            <stop offset="100%" stopColor={hasRisk ? '#F59E0B' : '#0EA5E9'} />
          </linearGradient>
        </defs>

        <circle
          cx="44"
          cy="32"
          r="26"
          fill="none"
          stroke={hasRisk ? '#FDA4AF' : '#A7F3D0'}
          strokeWidth="1.3"
          strokeDasharray="3 3"
        />
        <circle
          cx="44"
          cy="32"
          r="19"
          fill="none"
          stroke={hasRisk ? '#FB7185' : '#34D399'}
          strokeWidth="1.5"
          strokeOpacity="0.65"
        />

        <path
          d="M44,12 L59,18 V31 C59,41 52.5,48.5 44,52 C35.5,48.5 29,41 29,31 V18 Z"
          fill="url(#truancyShieldGrad)"
        />
        {hasRisk ? (
          <path d="M44,23 V33 M44,38.5 V39" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
        ) : (
          <path
            d="M38.5,32.5 L42.3,36.2 L49.8,28.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        <circle cx="14" cy="32" r="5" fill="#0F3D5E" />
        <path d="M19,32 H26" stroke="#38BDF8" strokeWidth="1.8" strokeDasharray="2 2" />
        <circle cx="74" cy="32" r="5" fill={hasRisk ? '#E11D48' : '#10B981'} />
        <path d="M62,32 H69" stroke={hasRisk ? '#FB7185' : '#34D399'} strokeWidth="1.8" strokeDasharray="2 2" />
      </svg>

      <div className="relative z-10 min-w-0 space-y-0.5">
        <p className="text-xs font-bold text-slate-900">
          {hasRisk
            ? `ตรวจพบกลุ่มต้องติดตาม ${riskCount} คน`
            : 'การเข้าเรียนรายคาบเรียบร้อยดี'}
        </p>
        <p className="text-[11px] text-slate-600 leading-snug">
          เทียบยอดหน้าเสาธงกับคาบที่บันทึกแล้ว{' '}
          <span className="font-mono tabular-nums font-semibold text-[#0F3D5E]">
            {recordedSessions}
          </span>{' '}
          คาบแบบเรียลไทม์
        </p>
      </div>
    </div>
  );
}

/**
 * Live animated conduct & merit hero graphic matching FlagpoleSceneGraphic on Phone & Tablet (< xl)
 */
export function BehaviorBalanceGraphic({
  activeIndicatorsCount,
  baseScore,
  avgScore,
  totalStudents = 0,
  excellentCount = 0,
  normalCount = 0,
  watchCount = 0,
  criticalCount = 0,
  meritEvents = 0,
  demeritEvents = 0,
}: {
  activeIndicatorsCount: number;
  baseScore: number;
  avgScore?: number;
  totalStudents?: number;
  excellentCount?: number;
  normalCount?: number;
  watchCount?: number;
  criticalCount?: number;
  meritEvents?: number;
  demeritEvents?: number;
}) {
  const prefersReducedMotion = useReducedMotion();
  const safeAvg = avgScore ?? baseScore;
  const maxRef = Math.max(baseScore, 100, safeAvg);
  const ratioPct = Math.max(0, Math.min(100, Math.round((safeAvg / maxRef) * 100)));

  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (ratioPct / 100) * circumference;

  const safeTotal = Math.max(1, totalStudents);
  const excPct = totalStudents > 0 ? (excellentCount / safeTotal) * 100 : 0;
  const normPct = totalStudents > 0 ? (normalCount / safeTotal) * 100 : 0;
  const watchPct = totalStudents > 0 ? (watchCount / safeTotal) * 100 : 0;
  const critPct = totalStudents > 0 ? (criticalCount / safeTotal) * 100 : 0;
  const isAllExcellent = totalStudents > 0 && watchCount === 0 && criticalCount === 0;

  return (
    <div className="xl:hidden relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF4] via-white to-[#EEF8F4] p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-3 sm:gap-4">
        {/* Left: Compact Illustrated Scene + Live Summary */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
          <div className="w-20 h-[68px] sm:w-28 sm:h-20 rounded-xl bg-gradient-to-b from-amber-50 via-white to-emerald-50 border border-amber-200/80 shrink-0 relative overflow-hidden flex items-center justify-center">
            <svg viewBox="0 0 112 80" className="w-full h-full" aria-hidden="true">
              <defs>
                <linearGradient id="bhBgGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.85" />
                  <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#D1FAE5" stopOpacity="0.85" />
                </linearGradient>
                <linearGradient id="bhStarGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FDE047" />
                  <stop offset="100%" stopColor="#F59E0B" />
                </linearGradient>
              </defs>
              <rect width="112" height="80" fill="url(#bhBgGrad)" />
              <path
                d="M0 64 Q40 50 76 60 Q98 66 112 56 L112 80 L0 80 Z"
                fill="#A7F3D0"
                fillOpacity="0.55"
              />
              {/* Soft Orbit Rings */}
              <circle cx="38" cy="36" r="22" fill="#FEF3C7" fillOpacity="0.65" stroke="#FCD34D" strokeWidth="1" strokeDasharray="3 3" />
              <circle cx="76" cy="40" r="18" fill="#D1FAE5" fillOpacity="0.7" stroke="#6EE7B7" strokeWidth="1" />
              {/* Merit Star */}
              <motion.g
                initial={false}
                animate={
                  prefersReducedMotion
                    ? { scale: 1 }
                    : { scale: isAllExcellent ? [1, 1.08, 1] : 1 }
                }
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformOrigin: '38px 36px' }}
              >
                <path
                  d="M38,18 L42.7,29.1 L54.7,30.2 L45.6,38.1 L48.3,49.8 L38,43.5 L27.7,49.8 L30.4,38.1 L21.3,30.2 L33.3,29.1 Z"
                  fill="url(#bhStarGrad)"
                  stroke="#FFFFFF"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </motion.g>
              {/* Conduct Shield */}
              <g>
                <path
                  d="M76,24 L89,29 V39 C89,47.5 83.2,54 76,57.2 C68.8,54 63,47.5 63,39 V29 Z"
                  fill={criticalCount > 0 ? '#E11D48' : watchCount > 0 ? '#D97706' : '#059669'}
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                {criticalCount > 0 ? (
                  <path d="M76,33 V42 M76,46.5 V47" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                ) : (
                  <path
                    d="M70.5,40.5 L74.5,44.5 L82,36"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            </svg>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500">
              <span className="font-semibold text-[#0F3D5E]">ความประพฤติ</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{totalStudents} คน</span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-mono tabular-nums">
                {activeIndicatorsCount} ตัวชี้วัด
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                เฉลี่ย{' '}
                <span className="font-mono tabular-nums text-emerald-700">{safeAvg}</span>{' '}
                <span className="text-xs sm:text-sm font-semibold text-slate-500">/ {baseScore}</span>
              </h3>
              {(meritEvents > 0 || demeritEvents > 0) && (
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  <span className="text-emerald-700 font-semibold">+{meritEvents}</span>
                  {' / '}
                  <span className="text-red-700 font-semibold">-{demeritEvents}</span>
                  {' ครั้ง'}
                </span>
              )}
            </div>

            {/* Live Stacked Conduct Proportion Bar */}
            <div className="w-full max-w-lg pt-0.5">
              <div className="h-2 sm:h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden flex">
                {excPct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${excPct}%` }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-emerald-600"
                    title={`ดีเยี่ยม ${excellentCount} คน`}
                  />
                )}
                {normPct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${normPct}%` }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-sky-500"
                    title={`ดี/ปกติ ${normalCount} คน`}
                  />
                )}
                {watchPct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${watchPct}%` }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-amber-500"
                    title={`เฝ้าระวัง ${watchCount} คน`}
                  />
                )}
                {critPct > 0 && (
                  <motion.div
                    initial={false}
                    animate={{ width: `${critPct}%` }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3, ease: 'easeOut' }}
                    className="h-full bg-red-600"
                    title={`ดูแลพิเศษ ${criticalCount} คน`}
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Animated Circular Behavior Score Ring Gauge */}
        <div className="flex items-center shrink-0">
          <div className="relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center">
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
                  safeAvg >= 95
                    ? '#059669'
                    : safeAvg >= 80
                      ? '#0284C7'
                      : safeAvg >= 60
                        ? '#D97706'
                        : '#DC2626'
                }
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={false}
                animate={{ strokeDashoffset }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }
                }
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-sm sm:text-lg font-bold text-slate-900 font-mono tabular-nums leading-none">
                {Math.round(safeAvg)}
              </span>
              <span className="text-[9px] sm:text-[10px] text-slate-500 mt-0.5">คะแนน</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Colorful line-art banner for MonthlyPdfReportView on Phone & Tablet (< xl)
 */
export function ReportsPdfGraphic({
  monthLabel,
  schoolDays,
  avgRate,
}: {
  monthLabel: string;
  schoolDays: number;
  avgRate: string;
}) {
  return (
    <div className="xl:hidden no-print relative overflow-hidden rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/80 via-white to-sky-50/85 p-3.5 flex items-center gap-3.5">
      <svg
        viewBox="0 0 140 70"
        className="pointer-events-none select-none absolute right-0 bottom-0 h-full w-32 opacity-60"
        aria-hidden="true"
      >
        <path d="M20,70 C55,25 98,42 140,8" fill="none" stroke="#6366F1" strokeOpacity="0.22" strokeWidth="1.5" />
        <path d="M48,70 C78,38 112,50 140,24" fill="none" stroke="#0EA5E9" strokeOpacity="0.25" strokeWidth="1.2" strokeDasharray="4 4" />
      </svg>

      {/* Colorful Line-Art Document + Seal Illustration */}
      <svg viewBox="0 0 80 64" className="relative z-10 w-18 h-14 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="pdfRepSheet" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#EEF2FF" />
          </linearGradient>
        </defs>
        <rect x="10" y="6" width="44" height="52" rx="7" fill="url(#pdfRepSheet)" stroke="#4F46E5" strokeWidth="1.6" />
        <path d="M18,17 H42" stroke="#0F3D5E" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M18,24 H36" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
        {/* Mini colorful bar chart inside document */}
        <rect x="18" y="38" width="6" height="12" rx="1.5" fill="#10B981" />
        <rect x="27" y="32" width="6" height="18" rx="1.5" fill="#0EA5E9" />
        <rect x="36" y="35" width="6" height="15" rx="1.5" fill="#F59E0B" />
        {/* Official Badge */}
        <g>
          <circle cx="58" cy="42" r="13" fill="#4F46E5" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M53,42 L56.5,45.5 L63.5,38.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <circle cx="64" cy="14" r="3" fill="#F59E0B" fillOpacity="0.6" />
      </svg>

      <div className="relative z-10 min-w-0 space-y-0.5">
        <p className="text-xs font-bold text-slate-900 truncate">
          เอกสารสรุปประจำเดือน {monthLabel}
        </p>
        <p className="text-[11px] text-slate-600 font-mono tabular-nums">
          วันเรียน {schoolDays} วัน · มาเรียนเฉลี่ย{' '}
          <span className="font-bold text-indigo-700">{avgRate}%</span>
        </p>
      </div>
    </div>
  );
}

/**
 * Colorful line-art 80% attendance threshold graphic for SubjectReport80View on Phone & Tablet (< xl)
 */
export function Subject80Graphic({
  subjectName,
  passCount,
  riskCount,
  totalCount,
}: {
  subjectName: string;
  passCount: number;
  riskCount: number;
  totalCount: number;
}) {
  const passRatio = totalCount > 0 ? Math.round((passCount / totalCount) * 100) : 100;

  return (
    <div className="xl:hidden no-print relative overflow-hidden rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50/75 via-white to-amber-50/70 p-3.5 flex items-center gap-3.5">
      <svg
        viewBox="0 0 130 64"
        className="pointer-events-none select-none absolute right-0 top-0 h-full w-32 opacity-60"
        aria-hidden="true"
      >
        <path d="M22,64 C55,22 92,40 130,10" fill="none" stroke="#0D9488" strokeOpacity="0.24" strokeWidth="1.5" />
        <path d="M52,64 C80,36 108,46 130,26" fill="none" stroke="#F59E0B" strokeOpacity="0.26" strokeWidth="1.2" strokeDasharray="3 4" />
      </svg>

      <svg viewBox="0 0 82 64" className="relative z-10 w-18 h-14 shrink-0" aria-hidden="true">
        {/* Open book line art */}
        <path
          d="M12,18 C24,14 34,16 40,21 C46,16 56,14 68,18 V49 C56,45 46,47 40,52 C34,47 24,45 12,49 Z"
          fill="#FFFFFF"
          stroke="#0D9488"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M40,21 V52" stroke="#0D9488" strokeWidth="1.5" />
        <path d="M18,26 H33 M18,33 H31 M47,26 H62 M49,33 H60" stroke="#99F6E4" strokeWidth="2.2" strokeLinecap="round" />
        {/* 80% Ribbon Stamp */}
        <g>
          <circle cx="62" cy="42" r="14" fill={riskCount > 0 ? '#F59E0B' : '#10B981'} stroke="#FFFFFF" strokeWidth="2" />
          <text x="62" y="45.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="bold" fontFamily="monospace">
            80%
          </text>
        </g>
      </svg>

      <div className="relative z-10 min-w-0 space-y-0.5">
        <p className="text-xs font-bold text-slate-900 truncate">
          ปพ.5 · {subjectName || 'รายวิชา'}
        </p>
        <p className="text-[11px] text-slate-600 font-mono tabular-nums">
          ผ่านเกณฑ์ <span className="font-bold text-emerald-700">{passCount}</span> ({passRatio}%)
          {riskCount > 0 && (
            <>
              {' '}· เสี่ยง มส. <span className="font-bold text-rose-600">{riskCount}</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/**
 * Colorful school photo + line-art directory card for StudentsManageView on Phone & Tablet (< xl)
 */
export function StudentsDirectoryGraphic({
  totalStudents,
  totalClassrooms,
}: {
  totalStudents: number;
  totalClassrooms: number;
}) {
  return (
    <div className="xl:hidden relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/80 via-white to-sky-50/80 p-3.5 flex items-center gap-3.5">
      <svg
        viewBox="0 0 130 64"
        className="pointer-events-none select-none absolute right-0 bottom-0 h-full w-32 opacity-65"
        aria-hidden="true"
      >
        <path d="M18,64 C56,18 92,40 130,10" fill="none" stroke="#10B981" strokeOpacity="0.24" strokeWidth="1.5" />
        <path d="M46,64 C78,34 106,48 130,24" fill="none" stroke="#0EA5E9" strokeOpacity="0.25" strokeWidth="1.3" strokeDasharray="4 4" />
      </svg>

      {/* School Courtyard Photo Circle + Line-art Ring */}
      <div className="relative w-14 h-14 shrink-0">
        <img
          src={schoolCourtyardImg}
          alt="โรงเรียนธรรมโฆสิต"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-2xl object-cover ring-2 ring-emerald-300 shadow-xs"
        />
        <img
          src={SCHOOL_LOGO_URL}
          alt="ตราโรงเรียน"
          className="w-6 h-6 rounded-full bg-white p-0.5 object-contain border border-emerald-200 shadow-xs absolute -bottom-1 -right-1"
        />
      </div>

      {/* Line-Art Student Silhouette Accent + Counts */}
      <div className="relative z-10 min-w-0 flex-1">
        <p className="text-xs font-bold text-slate-900">ทำเนียบนักเรียนโรงเรียนธรรมโฆสิต</p>
        <p className="text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
          นักเรียนเปิดใช้งาน <span className="font-bold text-emerald-700">{totalStudents}</span> คน ·{' '}
          <span className="font-bold text-[#0F3D5E]">{totalClassrooms}</span> ห้องเรียน
        </p>
      </div>

      <svg viewBox="0 0 48 44" className="hidden sm:block relative z-10 w-12 h-11 shrink-0" aria-hidden="true">
        <circle cx="17" cy="14" r="6" fill="#D1FAE5" stroke="#059669" strokeWidth="1.6" />
        <path d="M6,36 C6,28 11,24 17,24 C23,24 28,28 28,36" fill="#A7F3D0" stroke="#059669" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="33" cy="17" r="5" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.5" />
        <path d="M25,36 C25,30 28.5,27 33,27 C37.5,27 41,30 41,36" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/**
 * Colorful line-art timetable & bell-schedule illustration for AcademicSetupView on Phone & Tablet (< xl)
 */
export function AcademicTimetableGraphic({
  subjectsCount,
  periodsCount,
  slotsCount,
}: {
  subjectsCount: number;
  periodsCount: number;
  slotsCount: number;
}) {
  return (
    <div className="xl:hidden relative overflow-hidden rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50/80 via-white to-indigo-50/75 p-3.5 flex items-center gap-3.5">
      <svg
        viewBox="0 0 130 64"
        className="pointer-events-none select-none absolute right-0 top-0 h-full w-32 opacity-60"
        aria-hidden="true"
      >
        <path d="M22,64 C58,20 92,40 130,8" fill="none" stroke="#0EA5E9" strokeOpacity="0.24" strokeWidth="1.5" />
        <path d="M52,64 C80,36 108,46 130,24" fill="none" stroke="#6366F1" strokeOpacity="0.24" strokeWidth="1.2" strokeDasharray="3 4" />
      </svg>

      <svg viewBox="0 0 82 64" className="relative z-10 w-18 h-14 shrink-0" aria-hidden="true">
        <rect x="8" y="10" width="54" height="44" rx="7" fill="#FFFFFF" stroke="#0F3D5E" strokeWidth="1.7" />
        <path d="M8,21 H62" stroke="#0F3D5E" strokeWidth="1.5" />
        {/* Colorful timetable blocks */}
        <rect x="14" y="26" width="12" height="8" rx="2" fill="#38BDF8" />
        <rect x="29" y="26" width="12" height="8" rx="2" fill="#10B981" />
        <rect x="44" y="26" width="12" height="8" rx="2" fill="#F59E0B" />
        <rect x="14" y="38" width="12" height="8" rx="2" fill="#818CF8" />
        <rect x="29" y="38" width="12" height="8" rx="2" fill="#34D399" />
        <rect x="44" y="38" width="12" height="8" rx="2" fill="#FB7185" />
        {/* Clock badge */}
        <circle cx="64" cy="46" r="12" fill="#0F3D5E" stroke="#FFFFFF" strokeWidth="2" />
        <path d="M64,40 V46 L68,48.5" fill="none" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="relative z-10 min-w-0 space-y-0.5">
        <p className="text-xs font-bold text-slate-900">โครงสร้างตารางสอนและรายวิชา</p>
        <p className="text-[11px] text-slate-600 font-mono tabular-nums">
          {periodsCount} คาบ · {subjectsCount} วิชา · {slotsCount} ช่องสอน
        </p>
      </div>
    </div>
  );
}

/**
 * Colorful line-art shield & school emblem banner for AdminAccessControlView on Phone & Tablet (< xl)
 */
export function AdminControlGraphic({
  usersCount,
  semesterCode,
}: {
  usersCount: number;
  semesterCode: string;
}) {
  return (
    <div className="xl:hidden relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-r from-[#0F3D5E] via-[#154F78] to-[#0E5C63] text-white p-3.5 flex items-center gap-3.5 shadow-xs">
      <svg
        viewBox="0 0 150 68"
        className="pointer-events-none select-none absolute right-0 top-0 h-full w-36 opacity-75"
        aria-hidden="true"
      >
        <path d="M10,68 C52,18 96,46 150,10" fill="none" stroke="#38BDF8" strokeOpacity="0.35" strokeWidth="1.6" />
        <path d="M36,68 C74,34 112,50 150,26" fill="none" stroke="#34D399" strokeOpacity="0.35" strokeWidth="1.3" strokeDasharray="4 4" />
        <circle cx="120" cy="24" r="18" fill="none" stroke="#FBBF24" strokeOpacity="0.28" strokeWidth="1.3" />
      </svg>

      <img
        src={SCHOOL_LOGO_URL}
        alt="ตราโรงเรียนธรรมโฆสิต"
        className="relative z-10 w-12 h-12 rounded-full bg-white p-0.5 object-contain ring-2 ring-white/30 shrink-0"
      />

      <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
        <p className="text-xs font-bold">ศูนย์ควบคุมสิทธิ์และตั้งค่าระบบ</p>
        <p className="text-[11px] text-sky-100/90 font-mono tabular-nums">
          บุคลากร {usersCount} บัญชี · ภาคเรียน {semesterCode}
        </p>
      </div>
    </div>
  );
}

export type PastelEffectTone =
  | 'present'
  | 'late'
  | 'leave'
  | 'absent'
  | 'confirm'
  | 'line'
  | 'rose';

const PASTEL_TONE_PALETTES: Record<
  PastelEffectTone,
  {
    stop0: string;
    stop1: string;
    stop2: string;
    stop3: string;
    outerFill: string;
    outerStroke: string;
    midFill: string;
    midStroke: string;
    innerFill: string;
    innerStroke: string;
    pillClass: string;
    shadowColor: string;
    ringWrapClass: string;
    trackStroke: string;
    arcStroke: string;
    dotClass: string;
    titleClass: string;
    subClass: string;
    defaultTitle: string;
  }
> = {
  present: {
    stop0: '#6EE7B7',
    stop1: '#A7F3D0',
    stop2: '#D1FAE5',
    stop3: '#ECFDF5',
    outerFill: '#D1FAE5',
    outerStroke: '#6EE7B7',
    midFill: '#A7F3D0',
    midStroke: '#34D399',
    innerFill: '#6EE7B7',
    innerStroke: '#A7F3D0',
    pillClass: 'border-[#6EE7B7] bg-[#ECFDF5]/95',
    shadowColor: 'rgba(16, 185, 129, 0.22)',
    ringWrapClass: 'bg-[#D1FAE5] border-[#A7F3D0]',
    trackStroke: '#A7F3D0',
    arcStroke: '#10B981',
    dotClass: 'bg-[#10B981] ring-[#D1FAE5]',
    titleClass: 'text-[#065F46]',
    subClass: 'text-[#059669]/85',
    defaultTitle: 'มาเรียน · กำลังบันทึก',
  },
  late: {
    stop0: '#FCD34D',
    stop1: '#FDE68A',
    stop2: '#FEF3C7',
    stop3: '#FFFBEB',
    outerFill: '#FEF3C7',
    outerStroke: '#FCD34D',
    midFill: '#FDE68A',
    midStroke: '#F59E0B',
    innerFill: '#FCD34D',
    innerStroke: '#FDE68A',
    pillClass: 'border-[#FCD34D] bg-[#FFFBEB]/95',
    shadowColor: 'rgba(245, 158, 11, 0.22)',
    ringWrapClass: 'bg-[#FEF3C7] border-[#FDE68A]',
    trackStroke: '#FDE68A',
    arcStroke: '#F59E0B',
    dotClass: 'bg-[#F59E0B] ring-[#FEF3C7]',
    titleClass: 'text-[#92400E]',
    subClass: 'text-[#D97706]/85',
    defaultTitle: 'มาสาย · กำลังบันทึก',
  },
  leave: {
    stop0: '#7DD3FC',
    stop1: '#BAE6FD',
    stop2: '#E0F2FE',
    stop3: '#F0F9FF',
    outerFill: '#E0F2FE',
    outerStroke: '#7DD3FC',
    midFill: '#BAE6FD',
    midStroke: '#38BDF8',
    innerFill: '#7DD3FC',
    innerStroke: '#BAE6FD',
    pillClass: 'border-[#7DD3FC] bg-[#F0F9FF]/95',
    shadowColor: 'rgba(14, 165, 233, 0.22)',
    ringWrapClass: 'bg-[#E0F2FE] border-[#BAE6FD]',
    trackStroke: '#BAE6FD',
    arcStroke: '#0EA5E9',
    dotClass: 'bg-[#0EA5E9] ring-[#E0F2FE]',
    titleClass: 'text-[#075985]',
    subClass: 'text-[#0284C7]/85',
    defaultTitle: 'ลา · กำลังบันทึก',
  },
  absent: {
    stop0: '#FDA4AF',
    stop1: '#FECDD3',
    stop2: '#FFE4E6',
    stop3: '#FFF1F2',
    outerFill: '#FFE4E6',
    outerStroke: '#FDA4AF',
    midFill: '#FECDD3',
    midStroke: '#FB7185',
    innerFill: '#FDA4AF',
    innerStroke: '#FECDD3',
    pillClass: 'border-[#FDA4AF] bg-[#FFF1F2]/95',
    shadowColor: 'rgba(244, 63, 94, 0.22)',
    ringWrapClass: 'bg-[#FFE4E6] border-[#FECDD3]',
    trackStroke: '#FECDD3',
    arcStroke: '#FB7185',
    dotClass: 'bg-[#FB7185] ring-[#FFE4E6]',
    titleClass: 'text-[#9F1239]',
    subClass: 'text-[#E11D48]/80',
    defaultTitle: 'ขาดเรียน · กำลังบันทึก',
  },
  confirm: {
    stop0: '#93C5FD',
    stop1: '#BFDBFE',
    stop2: '#DBEAFE',
    stop3: '#EFF6FF',
    outerFill: '#DBEAFE',
    outerStroke: '#93C5FD',
    midFill: '#BFDBFE',
    midStroke: '#3B82F6',
    innerFill: '#93C5FD',
    innerStroke: '#BFDBFE',
    pillClass: 'border-[#93C5FD] bg-[#EFF6FF]/95',
    shadowColor: 'rgba(15, 61, 94, 0.22)',
    ringWrapClass: 'bg-[#DBEAFE] border-[#BFDBFE]',
    trackStroke: '#BFDBFE',
    arcStroke: '#0F3D5E',
    dotClass: 'bg-[#0F3D5E] ring-[#DBEAFE]',
    titleClass: 'text-[#0F3D5E]',
    subClass: 'text-[#1D4ED8]/80',
    defaultTitle: 'กำลังยืนยันการส่ง...',
  },
  line: {
    stop0: '#6EE7B7',
    stop1: '#A7F3D0',
    stop2: '#D1FAE5',
    stop3: '#ECFDF5',
    outerFill: '#D1FAE5',
    outerStroke: '#6EE7B7',
    midFill: '#A7F3D0',
    midStroke: '#34D399',
    innerFill: '#6EE7B7',
    innerStroke: '#A7F3D0',
    pillClass: 'border-[#6EE7B7] bg-[#ECFDF5]/95',
    shadowColor: 'rgba(16, 185, 129, 0.22)',
    ringWrapClass: 'bg-[#D1FAE5] border-[#A7F3D0]',
    trackStroke: '#A7F3D0',
    arcStroke: '#10B981',
    dotClass: 'bg-[#10B981] ring-[#D1FAE5]',
    titleClass: 'text-[#065F46]',
    subClass: 'text-[#059669]/85',
    defaultTitle: 'กำลังคัดลอกส่ง LINE...',
  },
  rose: {
    stop0: '#FDA4AF',
    stop1: '#FECDD3',
    stop2: '#FFE4E6',
    stop3: '#FFF1F2',
    outerFill: '#FFE4E6',
    outerStroke: '#FDA4AF',
    midFill: '#FECDD3',
    midStroke: '#FB7185',
    innerFill: '#FDA4AF',
    innerStroke: '#FECDD3',
    pillClass: 'border-[#FDA4AF] bg-[#FFF1F2]/95',
    shadowColor: 'rgba(244, 63, 94, 0.22)',
    ringWrapClass: 'bg-[#FFE4E6] border-[#FECDD3]',
    trackStroke: '#FECDD3',
    arcStroke: '#FB7185',
    dotClass: 'bg-[#FB7185] ring-[#FFE4E6]',
    titleClass: 'text-[#9F1239]',
    subClass: 'text-[#E11D48]/80',
    defaultTitle: 'กำลังบันทึก...',
  },
};

/**
 * Top-right corner large pastel circle effect that matches the clicked status/button color
 */
export function TopCornerPastelSavingEffect({
  active,
  tone = 'rose',
  label,
}: {
  active: boolean;
  tone?: PastelEffectTone;
  label?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const palette = PASTEL_TONE_PALETTES[tone] || PASTEL_TONE_PALETTES.rose;

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="pastel-corner-saving"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="no-print pointer-events-none select-none fixed top-0 right-0 z-[70]"
          role="status"
          aria-live="polite"
          aria-label={label || palette.defaultTitle}
        >
          {/* Large Pastel Circle Aura & Concentric Rings at Top-Right */}
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.68, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { scale: 0.82, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="absolute -top-16 -right-16 sm:-top-20 sm:-right-20 w-72 h-72 sm:w-80 sm:h-80 origin-top-right"
          >
            <svg viewBox="0 0 320 320" className="w-full h-full" aria-hidden="true">
              <defs>
                <radialGradient id="pastelCornerOrb" cx="62%" cy="38%" r="58%">
                  <stop offset="0%" stopColor={palette.stop0} stopOpacity="0.62" />
                  <stop offset="52%" stopColor={palette.stop1} stopOpacity="0.46" />
                  <stop offset="82%" stopColor={palette.stop2} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={palette.stop3} stopOpacity="0" />
                </radialGradient>
              </defs>
              {/* Soft Large Pastel Filled Circle */}
              <circle cx="196" cy="124" r="118" fill="url(#pastelCornerOrb)" />
              {/* Large Outer Pastel Ring */}
              <circle
                cx="196"
                cy="124"
                r="98"
                fill={palette.outerFill}
                fillOpacity="0.45"
                stroke={palette.outerStroke}
                strokeOpacity="0.72"
                strokeWidth="2.2"
              />
              {/* Mid Dashed Circle Ring */}
              <circle
                cx="196"
                cy="124"
                r="76"
                fill={palette.midFill}
                fillOpacity="0.38"
                stroke={palette.midStroke}
                strokeOpacity="0.58"
                strokeWidth="2"
                strokeDasharray="7 6"
              />
              {/* Inner Accent Circle */}
              <circle
                cx="196"
                cy="124"
                r="52"
                fill={palette.innerFill}
                fillOpacity="0.28"
                stroke={palette.innerStroke}
                strokeOpacity="0.9"
                strokeWidth="1.8"
              />
            </svg>
          </motion.div>

          {/* Floating Pastel Corner Saving Pill with Large Circular Ring */}
          <motion.div
            initial={prefersReducedMotion ? false : { x: 18, y: -12, scale: 0.9 }}
            animate={{ x: 0, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { x: 14, y: -10, scale: 0.92 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            style={{ boxShadow: `0 12px 30px ${palette.shadowColor}` }}
            className={`relative m-3 sm:m-4 rounded-full border-2 pl-2.5 pr-4 py-2 flex items-center gap-3 transition-colors duration-200 ${palette.pillClass}`}
          >
            <span
              className={`relative w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-200 ${palette.ringWrapClass}`}
            >
              <svg
                viewBox="0 0 36 36"
                className={`w-8 h-8 ${prefersReducedMotion ? '' : 'animate-spin'}`}
                aria-hidden="true"
              >
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  stroke={palette.trackStroke}
                  strokeWidth="3.5"
                />
                <path
                  d="M18 4 A14 14 0 0 1 32 18"
                  fill="none"
                  stroke={palette.arcStroke}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <span
                className={`absolute w-3.5 h-3.5 rounded-full ring-2 transition-colors duration-200 ${palette.dotClass}`}
              />
            </span>
            <div className="flex flex-col leading-tight">
              <span className={`text-sm font-bold whitespace-nowrap ${palette.titleClass}`}>
                {label || palette.defaultTitle}
              </span>
              <span className={`text-[11px] font-medium whitespace-nowrap ${palette.subClass}`}>
                โปรดรอสักครู่
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Scenic School Courtyard Photo Header for Teachers on Phone & Tablet (< lg)
 * Mirrors the visual style of the login header while displaying user name and quick controls
 */
export function TeacherMobilePhotoHeader({
  displayName,
  roleLabel,
  scopeSummary,
  currentNavLabel,
  selectedDate,
  maxDate,
  onDateChange,
  onOpenSecurityAlerts,
  alertBadgeCount = 0,
  onChangePassword,
  onSignOut,
}: {
  displayName: string;
  roleLabel: string;
  scopeSummary?: string;
  currentNavLabel: string;
  selectedDate: string;
  maxDate: string;
  onDateChange: (nextDate: string) => void;
  onOpenSecurityAlerts?: () => void;
  alertBadgeCount?: number;
  onChangePassword: () => void;
  onSignOut: () => void;
}) {
  return (
    <div className="no-print lg:hidden relative z-20">
      {/* Top Photo Banner */}
      <div className="relative overflow-hidden bg-[#0F3D5E] text-white px-4 sm:px-6 pt-4 pb-8">
        <img
          src={schoolCourtyardImg}
          alt="ลานเสาธงโรงเรียนธรรมโฆสิต อำเภอนาหม่อม จังหวัดสงขลา"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#071E30]/92 via-[#0F3D5E]/72 to-[#0B324D]/42" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#082135]/78 via-transparent to-[#082135]/28" />

        <div className="relative z-10 space-y-3">
          {/* Row 1: School Crest + Title + Flagpole/Checklist Graphic Box */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={SCHOOL_LOGO_URL}
                alt="ตราประจำโรงเรียนธรรมโฆสิต"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-contain bg-white p-0.5 shadow-md ring-2 ring-white/30 shrink-0"
              />
              <div className="min-w-0 drop-shadow-sm">
                <p className="text-base sm:text-lg font-bold leading-snug truncate">
                  {SCHOOL_NAME}
                </p>
                <p className="text-[11px] sm:text-xs text-sky-100/90 truncate">
                  {SCHOOL_LOCATION}
                </p>
                <p className="text-[11px] sm:text-xs text-amber-200 font-medium mt-0.5">
                  ระบบเช็คชื่อนักเรียนออนไลน์
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-900/35 border border-white/15 p-1 shadow-inner shrink-0">
              <svg
                viewBox="0 0 220 120"
                className="w-24 h-[68px] sm:w-28 sm:h-20 shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="tmHeaderSkyGlow" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#34D399" stopOpacity="0.12" />
                  </linearGradient>
                  <linearGradient id="tmHeaderCardGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
                    <stop offset="100%" stopColor="#F1F5F9" stopOpacity="0.95" />
                  </linearGradient>
                </defs>
                <circle cx="116" cy="60" r="52" fill="url(#tmHeaderSkyGlow)" />
                <circle cx="174" cy="28" r="11" fill="#FDE047" fillOpacity="0.9" />
                <circle cx="174" cy="28" r="17" fill="#FDE047" fillOpacity="0.2" />
                <g transform="translate(22, 54)" opacity="0.9">
                  <rect
                    x="8"
                    y="20"
                    width="84"
                    height="28"
                    rx="3"
                    fill="rgba(255,255,255,0.16)"
                    stroke="rgba(255,255,255,0.35)"
                    strokeWidth="1.2"
                  />
                  <path d="M0 22 L50 4 L100 22 Z" fill="rgba(255,255,255,0.28)" />
                  <rect x="42" y="27" width="16" height="21" rx="2" fill="rgba(255,255,255,0.35)" />
                  <rect x="18" y="27" width="11" height="10" rx="1.5" fill="rgba(186,230,253,0.6)" />
                  <rect x="71" y="27" width="11" height="10" rx="1.5" fill="rgba(186,230,253,0.6)" />
                </g>
                <g transform="translate(36, 18)">
                  <rect x="0" y="6" width="2.5" height="78" rx="1.2" fill="rgba(255,255,255,0.75)" />
                  <circle cx="1.25" cy="4.5" r="2.6" fill="#FBBF24" />
                  <g>
                    <rect x="2.5" y="8" width="22" height="2.4" fill="#EF4444" />
                    <rect x="2.5" y="10.4" width="22" height="2.4" fill="#FFFFFF" />
                    <rect x="2.5" y="12.8" width="22" height="4.4" fill="#1D4ED8" />
                    <rect x="2.5" y="17.2" width="22" height="2.4" fill="#FFFFFF" />
                    <rect x="2.5" y="19.6" width="22" height="2.4" fill="#EF4444" />
                  </g>
                </g>
                <g transform="translate(114, 34)">
                  <rect
                    x="0"
                    y="0"
                    width="82"
                    height="64"
                    rx="12"
                    fill="url(#tmHeaderCardGrad)"
                    stroke="rgba(255,255,255,0.85)"
                    strokeWidth="1.2"
                  />
                  <circle cx="16" cy="18" r="5.5" fill="#10B981" />
                  <path
                    d="M13.5 18 L15.3 19.8 L18.7 16.2"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect x="26" y="15.5" width="42" height="5" rx="2.5" fill="#CBD5E1" />
                  <circle cx="16" cy="34" r="5.5" fill="#10B981" />
                  <path
                    d="M13.5 34 L15.3 35.8 L18.7 32.2"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect x="26" y="31.5" width="34" height="5" rx="2.5" fill="#CBD5E1" />
                  <circle cx="16" cy="50" r="5.5" fill="#F59E0B" />
                  <path
                    d="M16 47.4 V50 L17.8 51.2"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect x="26" y="47.5" width="28" height="5" rx="2.5" fill="#E2E8F0" />
                </g>
              </svg>
            </div>
          </div>

          {/* Row 2: Teacher User Display Strip & Account Actions */}
          <div className="rounded-2xl bg-[#071E30]/55 border border-white/15 px-3 py-2 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-amber-300/20 border border-amber-200/40 text-amber-200 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="text-xs sm:text-sm font-bold text-white truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-sky-100/90 truncate">
                  {roleLabel}
                  {scopeSummary ? ` · ${scopeSummary}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenSecurityAlerts && (
                <button
                  type="button"
                  onClick={onOpenSecurityAlerts}
                  className="relative min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-white cursor-pointer transition-colors"
                  aria-label="ศูนย์แจ้งเตือน ซิงค์ และความปลอดภัย"
                  title="ศูนย์แจ้งเตือน ซิงค์ และความปลอดภัย"
                >
                  <BellRing className="w-4 h-4" />
                  {alertBadgeCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold font-mono flex items-center justify-center">
                      {alertBadgeCount > 9 ? '9+' : alertBadgeCount}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onChangePassword}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-white cursor-pointer transition-colors"
                aria-label="เปลี่ยนรหัสผ่าน"
                title="เปลี่ยนรหัสผ่าน"
              >
                <KeyRound className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-white cursor-pointer transition-colors"
                aria-label="ออกจากระบบ"
                title="ออกจากระบบ"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Rounded Curve Overlap Strip: Active View Title + Date Selector */}
      <div className="-mt-4 rounded-t-3xl bg-slate-50 px-4 sm:px-6 pt-3.5 pb-1 flex items-center justify-between gap-3 border-t border-white/60">
        <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
          {currentNavLabel}
        </h1>
        <div className="relative flex items-center shrink-0">
          <Calendar className="w-4 h-4 text-slate-500 absolute left-3 pointer-events-none" />
          <input
            type="date"
            value={selectedDate}
            max={maxDate}
            onChange={(e) => {
              if (e.target.value) onDateChange(e.target.value);
            }}
            aria-label="เลือกวันที่เช็คชื่อ"
            className="min-h-[38px] pl-9 pr-2.5 py-1 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-mono tabular-nums text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
          />
        </div>
      </div>
    </div>
  );
}
