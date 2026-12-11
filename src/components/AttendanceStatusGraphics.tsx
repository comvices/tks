import { motion, useReducedMotion } from 'motion/react';
import { AttendanceStatus } from '../types/attendance';

export const STATUS_VISUAL_META: Record<
  AttendanceStatus,
  {
    subtitle: string;
    cardIdleClass: string;
    cardActiveClass: string;
    tileClass: string;
    ringClass: string;
    popBadgeClass: string;
    accentHex: string;
  }
> = {
  present: {
    subtitle: 'เข้าเรียนตรงเวลา',
    cardIdleClass:
      'bg-white border-slate-200 text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/50',
    cardActiveClass:
      'bg-emerald-700 border-emerald-700 text-white shadow-lg shadow-emerald-900/15',
    tileClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    ringClass: 'ring-emerald-400/50',
    popBadgeClass: 'bg-emerald-600 text-white',
    accentHex: '#10B981',
  },
  late: {
    subtitle: 'มาสายกว่ากำหนด',
    cardIdleClass:
      'bg-white border-slate-200 text-slate-800 hover:border-amber-300 hover:bg-amber-50/60',
    cardActiveClass:
      'bg-amber-600 border-amber-600 text-white shadow-lg shadow-amber-900/15',
    tileClass: 'border-amber-200 bg-amber-50 text-amber-800',
    ringClass: 'ring-amber-400/50',
    popBadgeClass: 'bg-amber-500 text-white',
    accentHex: '#F59E0B',
  },
  leave: {
    subtitle: 'ลากิจ / ลาป่วย',
    cardIdleClass:
      'bg-white border-slate-200 text-slate-800 hover:border-sky-300 hover:bg-sky-50/60',
    cardActiveClass:
      'bg-sky-700 border-sky-700 text-white shadow-lg shadow-sky-900/15',
    tileClass: 'border-sky-200 bg-sky-50 text-sky-800',
    ringClass: 'ring-sky-400/50',
    popBadgeClass: 'bg-sky-600 text-white',
    accentHex: '#0EA5E9',
  },
  absent: {
    subtitle: 'ขาดเรียน / ไม่มา',
    cardIdleClass:
      'bg-white border-slate-200 text-slate-800 hover:border-red-300 hover:bg-red-50/60',
    cardActiveClass:
      'bg-red-700 border-red-700 text-white shadow-lg shadow-red-900/15',
    tileClass: 'border-red-200 bg-red-50 text-red-800',
    ringClass: 'ring-red-400/50',
    popBadgeClass: 'bg-red-600 text-white',
    accentHex: '#EF4444',
  },
};

interface StatusGraphicIconProps {
  status: AttendanceStatus;
  active: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function StatusGraphicIcon({
  status,
  active,
  size = 'sm',
}: StatusGraphicIconProps) {
  const prefersReducedMotion = useReducedMotion();
  const dims =
    size === 'lg' ? 'w-10 h-10' : size === 'md' ? 'w-6 h-6' : 'w-5 h-5';

  if (status === 'present') {
    return (
      <motion.svg
        viewBox="0 0 24 24"
        className={`${dims} shrink-0`}
        aria-hidden="true"
        animate={
          active && !prefersReducedMotion
            ? { scale: [0.88, 1.18, 1] }
            : { scale: 1 }
        }
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      >
        <circle
          cx="12"
          cy="12"
          r="9.25"
          fill={active ? 'rgba(255,255,255,0.22)' : '#ECFDF5'}
          stroke={active ? 'rgba(255,255,255,0.9)' : '#10B981'}
          strokeWidth="1.75"
        />
        <motion.path
          d="M8.2 12.4 L10.9 15 L16 9.4"
          fill="none"
          stroke={active ? '#FFFFFF' : '#059669'}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          animate={
            active && !prefersReducedMotion
              ? { scale: [0.75, 1.18, 1] }
              : { scale: 1 }
          }
          transition={{ duration: 0.28, ease: 'easeOut' }}
        />
      </motion.svg>
    );
  }

  if (status === 'late') {
    return (
      <motion.svg
        viewBox="0 0 24 24"
        className={`${dims} shrink-0`}
        aria-hidden="true"
        animate={
          active && !prefersReducedMotion
            ? { rotate: [0, -10, 10, -5, 0], scale: [1, 1.1, 1] }
            : { rotate: 0, scale: 1 }
        }
        transition={{ duration: 0.36, ease: 'easeInOut' }}
      >
        <circle
          cx="12"
          cy="12.5"
          r="8.75"
          fill={active ? 'rgba(255,255,255,0.22)' : '#FFFBEB'}
          stroke={active ? 'rgba(255,255,255,0.92)' : '#F59E0B'}
          strokeWidth="1.75"
        />
        <path
          d="M12 3.75 V2.2 M9.8 2.2 H14.2"
          stroke={active ? '#FFFFFF' : '#D97706'}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <motion.path
          d="M12 8.2 V12.5 L15.2 14.3"
          fill="none"
          stroke={active ? '#FFFFFF' : '#B45309'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transformBox: 'view-box', transformOrigin: '12px 12.5px' }}
          animate={
            active && !prefersReducedMotion
              ? { rotate: [0, 32, 0] }
              : { rotate: 0 }
          }
          transition={{ duration: 0.34, ease: 'easeOut' }}
        />
      </motion.svg>
    );
  }

  if (status === 'leave') {
    return (
      <motion.svg
        viewBox="0 0 24 24"
        className={`${dims} shrink-0`}
        aria-hidden="true"
        animate={
          active && !prefersReducedMotion
            ? { y: [0, -3, 0], rotate: [0, -4, 3, 0], scale: [1, 1.08, 1] }
            : { y: 0, rotate: 0, scale: 1 }
        }
        transition={{ duration: 0.32, ease: 'easeOut' }}
      >
        <path
          d="M6.5 3.75 H14.2 L18.25 7.8 V19 C18.25 19.7 17.7 20.25 17 20.25 H6.5 C5.8 20.25 5.25 19.7 5.25 19 V5 C5.25 4.3 5.8 3.75 6.5 3.75 Z"
          fill={active ? 'rgba(255,255,255,0.22)' : '#F0F9FF'}
          stroke={active ? 'rgba(255,255,255,0.92)' : '#0EA5E9'}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M14 3.9 V8 H18.1"
          fill="none"
          stroke={active ? 'rgba(255,255,255,0.92)' : '#0EA5E9'}
          strokeWidth="1.65"
          strokeLinejoin="round"
        />
        <motion.path
          d="M8.5 12 H15 M8.5 15.5 H12.8"
          stroke={active ? '#FFFFFF' : '#0284C7'}
          strokeWidth="1.85"
          strokeLinecap="round"
          animate={active && !prefersReducedMotion ? { opacity: [0.4, 1] } : { opacity: 1 }}
          transition={{ duration: 0.28 }}
        />
      </motion.svg>
    );
  }

  return (
    <motion.svg
      viewBox="0 0 24 24"
      className={`${dims} shrink-0`}
      aria-hidden="true"
      style={{ transformBox: 'view-box', transformOrigin: '12px 5px' }}
      animate={
        active && !prefersReducedMotion
          ? { rotate: [0, -14, 14, -8, 8, 0], scale: [1, 1.1, 1] }
          : { rotate: 0, scale: 1 }
      }
      transition={{ duration: 0.4, ease: 'easeInOut' }}
    >
      <path
        d="M12 4.2 C8.7 4.2 6.5 6.6 6.5 10.2 V14 L4.8 16.5 H19.2 L17.5 14 V10.2 C17.5 6.6 15.3 4.2 12 4.2 Z"
        fill={active ? 'rgba(255,255,255,0.22)' : '#FEF2F2'}
        stroke={active ? '#FFFFFF' : '#EF4444'}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M10 17.8 C10.4 19.1 11.1 19.8 12 19.8 C12.9 19.8 13.6 19.1 14 17.8"
        fill="none"
        stroke={active ? '#FFFFFF' : '#DC2626'}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <motion.path
        d="M3.6 9.2 C2.9 10.6 2.9 12.2 3.6 13.6 M20.4 9.2 C21.1 10.6 21.1 12.2 20.4 13.6"
        fill="none"
        stroke={active ? 'rgba(255,255,255,0.9)' : '#F87171'}
        strokeWidth="1.65"
        strokeLinecap="round"
        animate={active && !prefersReducedMotion ? { opacity: [0.3, 1, 0.4, 1] } : { opacity: 1 }}
        transition={{ duration: 0.42 }}
      />
    </motion.svg>
  );
}

/**
 * Hero-scale layered Motion Graphic emblem for the interactive student check-in pop-up
 */
export function StatusHeroGraphic({
  status,
  active,
  burstKey = 0,
}: {
  status: AttendanceStatus;
  active: boolean;
  burstKey?: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
      {/* Concentric outer wave burst whenever active is toggled or tapped */}
      {active && !prefersReducedMotion && (
        <>
          <motion.span
            key={`halo-outer-${status}-${burstKey}`}
            initial={{ scale: 0.72, opacity: 0.75 }}
            animate={{ scale: 1.55, opacity: 0 }}
            transition={{ duration: 0.46, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-full border-2 border-white/80 pointer-events-none"
          />
          {burstKey > 0 && (
            <motion.span
              key={`halo-inner-${status}-${burstKey}`}
              initial={{ scale: 0.85, opacity: 0.5 }}
              animate={{ scale: 1.32, opacity: 0 }}
              transition={{ duration: 0.36, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 rounded-full bg-white/25 pointer-events-none"
            />
          )}
        </>
      )}

      {status === 'present' && (
        <motion.svg
          viewBox="0 0 48 48"
          className="w-14 h-14"
          aria-hidden="true"
          animate={
            active && !prefersReducedMotion
              ? { scale: [0.88, 1.14, 1] }
              : { scale: 1 }
          }
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        >
          <circle
            cx="24"
            cy="24"
            r="20"
            fill={active ? 'rgba(255,255,255,0.16)' : '#ECFDF5'}
            stroke={active ? 'rgba(255,255,255,0.35)' : '#A7F3D0'}
            strokeWidth="2"
          />
          <circle
            cx="24"
            cy="24"
            r="16.5"
            fill={active ? 'rgba(255,255,255,0.18)' : '#D1FAE5'}
            stroke={active ? '#FFFFFF' : '#10B981'}
            strokeWidth="2.2"
          />
          <motion.path
            d="M16.5 24.5 L21.8 29.8 L32.2 18.6"
            fill="none"
            stroke={active ? '#FFFFFF' : '#059669'}
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            animate={
              active && !prefersReducedMotion
                ? { scale: [0.7, 1.18, 1] }
                : { scale: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
          />
        </motion.svg>
      )}

      {status === 'late' && (
        <motion.svg
          viewBox="0 0 48 48"
          className="w-14 h-14"
          aria-hidden="true"
          animate={
            active && !prefersReducedMotion
              ? { rotate: [0, -10, 10, -5, 0], scale: [1, 1.1, 1] }
              : { rotate: 0, scale: 1 }
          }
          transition={{ duration: 0.38, ease: 'easeInOut' }}
        >
          <circle
            cx="24"
            cy="25"
            r="19"
            fill={active ? 'rgba(255,255,255,0.16)' : '#FFFBEB'}
            stroke={active ? 'rgba(255,255,255,0.35)' : '#FDE68A'}
            strokeWidth="2"
          />
          <circle
            cx="24"
            cy="25"
            r="15.5"
            fill={active ? 'rgba(255,255,255,0.18)' : '#FEF3C7'}
            stroke={active ? '#FFFFFF' : '#F59E0B'}
            strokeWidth="2.2"
          />
          <path
            d="M24 9.5 V6.2 M19.5 6.2 H28.5"
            stroke={active ? '#FFFFFF' : '#D97706'}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <motion.path
            d="M24 16.5 V25 L30.2 28.6"
            fill="none"
            stroke={active ? '#FFFFFF' : '#B45309'}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transformBox: 'view-box', transformOrigin: '24px 25px' }}
            animate={
              active && !prefersReducedMotion
                ? { rotate: [0, 40, 0] }
                : { rotate: 0 }
            }
            transition={{ duration: 0.38, ease: 'easeOut' }}
          />
          <circle cx="24" cy="25" r="2.2" fill={active ? '#FFFFFF' : '#B45309'} />
        </motion.svg>
      )}

      {status === 'leave' && (
        <motion.svg
          viewBox="0 0 48 48"
          className="w-14 h-14"
          aria-hidden="true"
          animate={
            active && !prefersReducedMotion
              ? { y: [0, -5, 0], rotate: [0, -4, 3, 0], scale: [1, 1.09, 1] }
              : { y: 0, rotate: 0, scale: 1 }
          }
          transition={{ duration: 0.34, ease: 'easeOut' }}
        >
          <circle
            cx="24"
            cy="24"
            r="20"
            fill={active ? 'rgba(255,255,255,0.15)' : '#F0F9FF'}
            stroke={active ? 'rgba(255,255,255,0.35)' : '#BAE6FD'}
            strokeWidth="2"
          />
          <path
            d="M15 10.5 H28.2 L34.5 16.8 V35.5 C34.5 36.8 33.5 37.8 32.2 37.8 H15 C13.7 37.8 12.7 36.8 12.7 35.5 V12.8 C12.7 11.5 13.7 10.5 15 10.5 Z"
            fill={active ? 'rgba(255,255,255,0.2)' : '#E0F2FE'}
            stroke={active ? '#FFFFFF' : '#0EA5E9'}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M27.8 10.8 V17.2 H34.2"
            fill="none"
            stroke={active ? '#FFFFFF' : '#0EA5E9'}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <motion.path
            d="M17.5 23.2 H29.5 M17.5 28.5 H26 M17.5 33.4 H22.5"
            stroke={active ? '#FFFFFF' : '#0284C7'}
            strokeWidth="2.5"
            strokeLinecap="round"
            animate={active && !prefersReducedMotion ? { opacity: [0.35, 1] } : { opacity: 1 }}
            transition={{ duration: 0.3 }}
          />
        </motion.svg>
      )}

      {status === 'absent' && (
        <motion.svg
          viewBox="0 0 48 48"
          className="w-14 h-14"
          aria-hidden="true"
          style={{ transformBox: 'view-box', transformOrigin: '24px 10px' }}
          animate={
            active && !prefersReducedMotion
              ? { rotate: [0, -14, 14, -9, 9, 0], scale: [1, 1.1, 1] }
              : { rotate: 0, scale: 1 }
          }
          transition={{ duration: 0.42, ease: 'easeInOut' }}
        >
          <circle
            cx="24"
            cy="24"
            r="20"
            fill={active ? 'rgba(255,255,255,0.15)' : '#FEF2F2'}
            stroke={active ? 'rgba(255,255,255,0.35)' : '#FECACA'}
            strokeWidth="2"
          />
          <path
            d="M24 10.5 C18.2 10.5 14.2 14.8 14.2 21 V27.5 L11.2 31.8 H36.8 L33.8 27.5 V21 C33.8 14.8 29.8 10.5 24 10.5 Z"
            fill={active ? 'rgba(255,255,255,0.2)' : '#FEE2E2'}
            stroke={active ? '#FFFFFF' : '#EF4444'}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M20.5 34.2 C21.2 36.5 22.5 37.8 24 37.8 C25.5 37.8 26.8 36.5 27.5 34.2"
            fill="none"
            stroke={active ? '#FFFFFF' : '#DC2626'}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <motion.path
            d="M9.5 19.2 C8.2 21.8 8.2 24.8 9.5 27.4 M38.5 19.2 C39.8 21.8 39.8 24.8 38.5 27.4"
            fill="none"
            stroke={active ? 'rgba(255,255,255,0.95)' : '#F87171'}
            strokeWidth="2.1"
            strokeLinecap="round"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            animate={
              active && !prefersReducedMotion
                ? { opacity: [0.25, 1, 0.35, 1], scale: [0.92, 1.12, 1] }
                : { opacity: 1, scale: 1 }
            }
            transition={{ duration: 0.44 }}
          />
        </motion.svg>
      )}
    </div>
  );
}

export function NoteGraphicIcon({
  hasNote,
  isOpen,
}: {
  hasNote: boolean;
  isOpen: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const highlighted = isOpen || hasNote;

  return (
    <motion.svg
      viewBox="0 0 24 24"
      className="w-5 h-5 shrink-0"
      aria-hidden="true"
      animate={
        isOpen && !prefersReducedMotion
          ? { rotate: [0, -6, 4, 0], scale: [1, 1.08, 1] }
          : { rotate: 0, scale: 1 }
      }
      transition={{ duration: 0.28 }}
    >
      <rect
        x="4.25"
        y="3.75"
        width="14.5"
        height="16.5"
        rx="3"
        fill={highlighted ? '#FEF3C7' : '#F8FAFC'}
        stroke={highlighted ? '#D97706' : '#64748B'}
        strokeWidth="1.75"
      />
      <path
        d="M8 9 H14.5 M8 12.5 H13"
        stroke={highlighted ? '#B45309' : '#64748B'}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      {hasNote ? (
        <path
          d="M8 16 L10 17.6 L13.5 14.3"
          fill="none"
          stroke="#059669"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M8 16 H11"
          stroke="#94A3B8"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      )}
      <motion.path
        d="M15.2 18.8 L19.6 14.4 C20.1 13.9 20.9 13.9 21.4 14.4 C21.9 14.9 21.9 15.7 21.4 16.2 L17 20.6 L14.5 21.3 Z"
        fill={highlighted ? '#0F3D5E' : '#475569'}
        stroke="#FFFFFF"
        strokeWidth="0.9"
        strokeLinejoin="round"
        animate={
          isOpen && !prefersReducedMotion
            ? { x: [0, -1, 0], y: [0, 1, 0] }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.3 }}
      />
    </motion.svg>
  );
}

export interface QuickNotePreset {
  id: string;
  label: string;
  text: string;
  colorClass: string;
  icon: 'fever' | 'home' | 'bus' | 'doctor' | 'phone' | 'activity';
}

export const QUICK_NOTE_PRESETS: QuickNotePreset[] = [
  {
    id: 'fever',
    label: 'ลาป่วย / มีไข้',
    text: 'ลาป่วย (มีไข้/ไม่สบาย)',
    colorClass: 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100',
    icon: 'fever',
  },
  {
    id: 'home',
    label: 'ลากิจทางบ้าน',
    text: 'ลากิจธุระทางบ้าน',
    colorClass: 'border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100',
    icon: 'home',
  },
  {
    id: 'bus',
    label: 'รถช้า / ฝนตก',
    text: 'เดินทางล่าช้า (รถติด/ฝนตก)',
    colorClass: 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100',
    icon: 'bus',
  },
  {
    id: 'doctor',
    label: 'พบแพทย์',
    text: 'ผู้ปกครองพาไปพบแพทย์',
    colorClass: 'border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100',
    icon: 'doctor',
  },
  {
    id: 'phone',
    label: 'ผู้ปกครองแจ้งแล้ว',
    text: 'ผู้ปกครองโทรแจ้งครูประจำชั้นแล้ว',
    colorClass: 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100',
    icon: 'phone',
  },
  {
    id: 'activity',
    label: 'กิจกรรม / แข่งขัน',
    text: 'ร่วมกิจกรรม/แข่งขันตัวแทนโรงเรียน',
    colorClass: 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100',
    icon: 'activity',
  },
];

export function PresetGraphicGlyph({ icon }: { icon: QuickNotePreset['icon'] }) {
  switch (icon) {
    case 'fever':
      return (
        <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
          <rect x="7.5" y="3" width="5" height="10.5" rx="2.5" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.5" />
          <circle cx="10" cy="14.8" r="2.7" fill="#EF4444" />
          <line x1="10" y1="7.5" x2="10" y2="13.5" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'home':
      return (
        <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
          <path d="M3.5 9.5 L10 4 L16.5 9.5 V16 H3.5 Z" fill="#EEF2FF" stroke="#4F46E5" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="8.3" y="11.2" width="3.4" height="4.8" rx="0.6" fill="#4F46E5" />
        </svg>
      );
    case 'bus':
      return (
        <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
          <rect x="3.5" y="4.5" width="13" height="9.8" rx="2.5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
          <line x1="4" y1="9.8" x2="16" y2="9.8" stroke="#D97706" strokeWidth="1.3" />
          <circle cx="6.5" cy="15.8" r="1.3" fill="#92400E" />
          <circle cx="13.5" cy="15.8" r="1.3" fill="#92400E" />
        </svg>
      );
    case 'doctor':
      return (
        <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
          <rect x="3.2" y="4.2" width="13.6" height="11.6" rx="2.5" fill="#FFE4E6" stroke="#E11D48" strokeWidth="1.5" />
          <path d="M10 7.2 V12.8 M7.2 10 H12.8" stroke="#E11D48" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'phone':
      return (
        <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
          <path
            d="M6.4 4 H8.5 L9.4 6.8 L7.9 8.1 C8.7 9.7 10.3 11.3 11.9 12.1 L13.2 10.6 L16 11.5 V13.6 C16 14.9 14.9 16 13.6 16 C8.3 15.7 4.3 11.7 4 6.4 C4 5.1 5.1 4 6.4 4 Z"
            fill="#D1FAE5"
            stroke="#059669"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'activity':
      return (
        <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
          <path d="M6.2 4.2 H13.8 V8.8 C13.8 11.2 12.1 12.8 10 12.8 C7.9 12.8 6.2 11.2 6.2 8.8 Z" fill="#CCFBF1" stroke="#0D9488" strokeWidth="1.5" />
          <path d="M10 12.8 V16.2 M7.5 16.2 H12.5" stroke="#0D9488" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}
