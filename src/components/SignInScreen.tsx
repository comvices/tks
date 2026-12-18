import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  INITIAL_ADMIN_USERNAME,
  SCHOOL_LOCATION,
  SCHOOL_LOGO_URL,
  SCHOOL_NAME,
} from '../types/attendance';
import schoolCourtyardImg from '../assets/images/school_courtyard_1794552101083.jpg';
import { generateStrongStaffPassword } from '../utils/sanitize';

interface SignInScreenProps {
  onPasswordSignIn: (username: string, password: string) => Promise<void>;
  bootstrapInitialized: boolean;
  onInitializeFirstAdmin: (params: { password: string; displayName: string }) => Promise<void>;
  error: string | null;
  onClearError?: () => void;
  needsEmailProviderSetup?: boolean;
  connectionWarning?: {
    title: string;
    message: string;
    upgradeUrl?: string;
  } | null;
  onRetryConnection?: () => void;
}

/**
 * Simple, crisp architectural SVG illustration for mobile & tablet headers
 */
function LoginMinimalGraphic({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 220 120"
      className={compact ? 'w-28 h-20 shrink-0' : 'w-full max-w-[240px] h-auto'}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="loginSkyGlow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#34D399" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id="loginCardGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#F1F5F9" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Soft ambient halo */}
      <circle cx="116" cy="60" r="52" fill="url(#loginSkyGlow)" />

      {/* Warm morning sun */}
      <circle cx="174" cy="28" r="11" fill="#FDE047" fillOpacity="0.9" />
      <circle cx="174" cy="28" r="17" fill="#FDE047" fillOpacity="0.2" />

      {/* Minimal school roofline silhouette */}
      <g transform="translate(22, 54)" opacity="0.9">
        <rect x="8" y="20" width="84" height="28" rx="3" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
        <path d="M0 22 L50 4 L100 22 Z" fill="rgba(255,255,255,0.28)" />
        <rect x="42" y="27" width="16" height="21" rx="2" fill="rgba(255,255,255,0.35)" />
        <rect x="18" y="27" width="11" height="10" rx="1.5" fill="rgba(186,230,253,0.6)" />
        <rect x="71" y="27" width="11" height="10" rx="1.5" fill="rgba(186,230,253,0.6)" />
      </g>

      {/* Flagpole with Thai flag */}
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

      {/* Minimalist attendance check card */}
      <g transform="translate(114, 34)">
        <rect
          x="0"
          y="0"
          width="82"
          height="64"
          rx="12"
          fill="url(#loginCardGrad)"
          stroke="rgba(255,255,255,0.85)"
          strokeWidth="1.2"
        />
        {/* 3 tidy checklist rows */}
        <circle cx="16" cy="18" r="5.5" fill="#10B981" />
        <path d="M13.5 18 L15.3 19.8 L18.7 16.2" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="26" y="15.5" width="42" height="5" rx="2.5" fill="#CBD5E1" />

        <circle cx="16" cy="34" r="5.5" fill="#10B981" />
        <path d="M13.5 34 L15.3 35.8 L18.7 32.2" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="26" y="31.5" width="34" height="5" rx="2.5" fill="#CBD5E1" />

        <circle cx="16" cy="50" r="5.5" fill="#F59E0B" />
        <path d="M16 47.4 V50 L17.8 51.2" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="26" y="47.5" width="28" height="5" rx="2.5" fill="#E2E8F0" />
      </g>
    </svg>
  );
}

/**
 * Artistic color-wash & vector wave splash backdrop for the white lower area on Phone & Tablet (< lg)
 */
function LoginBottomSplashGraphic() {
  return (
    <div
      className="lg:hidden pointer-events-none select-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Top-right emerald & sky radial color splash */}
      <div
        className="absolute -top-16 -right-16 w-64 h-64 rounded-full opacity-70"
        style={{
          background:
            'radial-gradient(circle, rgba(16,185,129,0.16) 0%, rgba(14,165,233,0.10) 46%, rgba(255,255,255,0) 72%)',
        }}
      />

      {/* Mid-left warm gold & sky color splash */}
      <div
        className="absolute top-1/3 -left-20 w-60 h-60 rounded-full opacity-70"
        style={{
          background:
            'radial-gradient(circle, rgba(245,158,11,0.14) 0%, rgba(56,189,248,0.08) 48%, rgba(255,255,255,0) 72%)',
        }}
      />

      {/* Bottom-right navy & emerald glow */}
      <div
        className="absolute -bottom-20 -right-14 w-72 h-72 rounded-full opacity-75"
        style={{
          background:
            'radial-gradient(circle, rgba(15,61,94,0.15) 0%, rgba(16,185,129,0.12) 46%, rgba(255,255,255,0) 74%)',
        }}
      />

      {/* Upper-right crisp geometric splash accent */}
      <svg
        viewBox="0 0 240 160"
        className="absolute -top-2 -right-2 w-48 sm:w-56 h-auto opacity-85"
      >
        <defs>
          <linearGradient id="splashTopArcGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        <path
          d="M90,0 C130,45 185,48 240,92 L240,0 Z"
          fill="url(#splashTopArcGrad)"
        />
        <path
          d="M135,12 C168,38 202,42 232,68"
          fill="none"
          stroke="#10B981"
          strokeOpacity="0.22"
          strokeWidth="1.75"
          strokeDasharray="4 6"
          strokeLinecap="round"
        />
        <circle
          cx="188"
          cy="34"
          r="5"
          fill="#F59E0B"
          fillOpacity="0.28"
        />
        <circle cx="212" cy="54" r="3" fill="#0EA5E9" fillOpacity="0.32" />
      </svg>

      {/* Bottom sweeping organic wave ribbons & playful school-palette splashes */}
      <svg
        viewBox="0 0 480 180"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 w-full h-36 sm:h-44"
      >
        <defs>
          <linearGradient id="splashWaveNavy" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0F3D5E" stopOpacity="0.12" />
            <stop offset="55%" stopColor="#0EA5E9" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id="splashWaveEmerald" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.16" />
            <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="splashWaveGold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        {/* Soft flowing back wave */}
        <path
          d="M0,118 C95,62 195,144 300,98 C375,65 430,84 480,58 L480,180 L0,180 Z"
          fill="url(#splashWaveNavy)"
        />

        {/* Mid emerald-gold ribbon wave */}
        <path
          d="M0,142 C110,174 205,94 332,126 C398,142 444,116 480,104 L480,180 L0,180 Z"
          fill="url(#splashWaveEmerald)"
        />

        {/* Crisp gold accent swoop */}
        <path
          d="M0,164 C135,134 250,176 382,146 C426,136 458,140 480,148 L480,180 L0,180 Z"
          fill="url(#splashWaveGold)"
        />

        {/* Fine graphic curve line */}
        <path
          d="M-10,132 C108,82 212,150 326,104 C394,76 440,94 492,72"
          fill="none"
          stroke="#0F3D5E"
          strokeOpacity="0.14"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Subtle paint droplet accents */}
        <circle cx="58" cy="112" r="7" fill="#10B981" fillOpacity="0.18" />
        <circle cx="82" cy="128" r="3.5" fill="#F59E0B" fillOpacity="0.28" />
        <circle cx="412" cy="78" r="9" fill="#0EA5E9" fillOpacity="0.16" />
        <circle cx="386" cy="96" r="4" fill="#10B981" fillOpacity="0.25" />
        <path
          d="M236,112 L238.5,117 L243.5,119.5 L238.5,122 L236,127 L233.5,122 L228.5,119.5 L233.5,117 Z"
          fill="#F59E0B"
          fillOpacity="0.32"
        />
      </svg>
    </div>
  );
}

export function SignInScreen({
  onPasswordSignIn,
  bootstrapInitialized,
  onInitializeFirstAdmin,
  error,
  onClearError,
  needsEmailProviderSetup = false,
  connectionWarning = null,
  onRetryConnection,
}: SignInScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedConsoleUrl, setCopiedConsoleUrl] = useState(false);

  // One-time initial Admin setup state (user chooses strong password, no hardcoded defaults)
  const [setupMode, setSetupMode] = useState(!bootstrapInitialized);
  const [adminDisplayName, setAdminDisplayName] = useState('ผู้ดูแลระบบหลัก');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [initializingAdmin, setInitializingAdmin] = useState(false);

  const safeProjectId = /^[a-z0-9-]+$/.test(firebaseConfig.projectId)
    ? firebaseConfig.projectId
    : '';
  const firebaseProvidersUrl = safeProjectId
    ? `https://console.firebase.google.com/project/${encodeURIComponent(safeProjectId)}/authentication/providers`
    : 'https://console.firebase.google.com/';
  const hasThaiInUsername = /[ก-๙]/.test(username);
  const hasThaiInPassword = /[ก-๙]/.test(password);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError?.();
    if (!username.trim() || !password) {
      setLocalError('กรุณากรอก Username และรหัสผ่านให้ครบถ้วน');
      return;
    }
    if (hasThaiInUsername) {
      setLocalError('Username ต้องเป็นตัวอักษรภาษาอังกฤษ (a-z) หรือตัวเลข กรุณาเปลี่ยนแป้นพิมพ์เป็นภาษาอังกฤษ');
      return;
    }
    if (hasThaiInPassword) {
      setLocalError('ตรวจพบตัวอักษรภาษาไทยในช่องรหัสผ่าน กรุณาเปลี่ยนแป้นพิมพ์เป็นภาษาอังกฤษ (EN) แล้วกรอกรหัสผ่านใหม่');
      return;
    }
    setPasswordLoading(true);
    try {
      await onPasswordSignIn(username, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleCopyConsoleUrl = async () => {
    try {
      await navigator.clipboard.writeText(firebaseProvidersUrl);
      setCopiedConsoleUrl(true);
      setTimeout(() => setCopiedConsoleUrl(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleGenerateAdminPassword = () => {
    setAdminPassword(generateStrongStaffPassword(12));
    setShowAdminPassword(true);
    setCopiedCreds(false);
  };

  const handleCopyAdminCreds = async () => {
    if (!adminPassword) return;
    const text = `ระบบเช็คชื่อหน้าเสาธง ${SCHOOL_NAME}\nURL: ${window.location.origin}\nUsername: ${INITIAL_ADMIN_USERNAME}\nPassword: ${adminPassword}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleInitialAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (adminPassword.length < 8) {
      setLocalError('กรุณากำหนดรหัสผ่าน Admin อย่างน้อย 8 ตัวอักษร (แนะนำให้มีตัวพิมพ์ใหญ่ เล็ก ตัวเลข และสัญลักษณ์)');
      return;
    }
    if (/[ก-๙]/.test(adminPassword)) {
      setLocalError('รหัสผ่านต้องเป็นภาษาอังกฤษหรือตัวเลขเท่านั้น');
      return;
    }
    setInitializingAdmin(true);
    try {
      await onInitializeFirstAdmin({
        password: adminPassword,
        displayName: adminDisplayName,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ไม่สามารถสร้างบัญชี Admin เริ่มต้นได้');
    } finally {
      setInitializingAdmin(false);
    }
  };

  const displayError = localError || error;
  const showProviderSetupCard =
    needsEmailProviderSetup ||
    Boolean(displayError && (displayError.includes('Email/Password') || displayError.includes('Firebase Console')));
  const busy = passwordLoading || initializingAdmin;
  const showingSetup = !bootstrapInitialized && setupMode;

  return (
    <div className="min-h-dvh bg-slate-100 lg:bg-white flex flex-col md:items-center md:justify-center md:p-6 lg:p-0 lg:grid lg:grid-cols-12 lg:items-stretch">
      {/* Mobile App-Style Photo + Graphic Header (Phone < 768px only) */}
      <div className="md:hidden relative bg-[#0F3D5E] text-white px-5 pt-6 pb-12 overflow-hidden">
        {/* School Courtyard Photograph Backdrop */}
        <img
          src={schoolCourtyardImg}
          alt="ลานเสาธงโรงเรียนธรรมโฆสิต อำเภอนาหม่อม จังหวัดสงขลา"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center scale-105"
        />
        {/* Balanced Contrast Gradient Scrim so photo & vector graphic both shine clearly */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#071E30]/90 via-[#0F3D5E]/68 to-[#0B324D]/40" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#082135]/70 via-transparent to-[#082135]/25" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={SCHOOL_LOGO_URL}
              alt="ตราประจำโรงเรียนธรรมโฆสิต"
              className="w-12 h-12 rounded-full object-contain bg-white p-0.5 shadow-md ring-2 ring-white/30 shrink-0"
            />
            <div className="min-w-0 drop-shadow-sm">
              <p className="text-sm font-bold leading-snug truncate">{SCHOOL_NAME}</p>
              <p className="text-[11px] text-sky-100/90 truncate">{SCHOOL_LOCATION}</p>
              <p className="text-[11px] text-amber-200 font-medium mt-0.5">
                ระบบเช็คชื่อนักเรียนออนไลน์
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-900/35 border border-white/15 p-1 shadow-inner shrink-0">
            <LoginMinimalGraphic compact />
          </div>
        </div>
      </div>

      {/* Tablet & Desktop Split Container */}
      <div className="w-full md:max-w-4xl lg:max-w-none lg:col-span-12 lg:grid lg:grid-cols-12 md:grid md:grid-cols-12 md:bg-white md:rounded-3xl lg:rounded-none md:border md:border-slate-200 lg:border-0 md:shadow-xl lg:shadow-none md:overflow-hidden flex-1 flex flex-col">
        {/* Left Visual Panel (Tablet md+ and Desktop lg+) */}
        <div className="hidden md:flex md:col-span-5 lg:col-span-7 relative overflow-hidden bg-[#0F3D5E]">
          <img
            src={schoolCourtyardImg}
            alt="ลานเสาธงโรงเรียนธรรมโฆสิต อำเภอนาหม่อม จังหวัดสงขลา"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#082135]/95 via-[#0B2D47]/60 to-[#0F3D5E]/40" />

          <div className="relative z-10 h-full w-full flex flex-col justify-between p-7 lg:p-12 text-white">
            <div className="flex items-center gap-3">
              <img
                src={SCHOOL_LOGO_URL}
                alt="ตราประจำโรงเรียนธรรมโฆสิต"
                className="w-11 h-11 lg:w-12 lg:h-12 rounded-full object-contain bg-white p-0.5 shadow-sm shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm lg:text-base font-semibold leading-tight truncate">
                  {SCHOOL_NAME}
                </p>
                <p className="text-xs text-slate-200 truncate">{SCHOOL_LOCATION}</p>
              </div>
            </div>

            {/* Tablet Centered Clean Vector Graphic Accent */}
            <div className="my-6 lg:hidden flex justify-center">
              <LoginMinimalGraphic />
            </div>

            <div className="max-w-xl">
              <h1 className="text-2xl lg:text-4xl font-bold leading-tight tracking-tight [text-wrap:balance]">
                ระบบเช็คชื่อนักเรียนแบบเรียลไทม์
              </h1>
              <p className="mt-2.5 lg:mt-3 text-xs lg:text-base text-slate-100/90 leading-relaxed">
                ออกแบบเพื่อความรวดเร็วในการเช็คชื่อทั้งหน้าเสาธงและรายคาบเรียน บนโทรศัพท์ แท็บเล็ต และคอมพิวเตอร์ของครู
              </p>

              <div className="mt-6 lg:mt-8 grid grid-cols-1 lg:grid-cols-3 gap-3 lg:gap-4 pt-5 lg:pt-6 border-t border-white/20">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 lg:w-5 lg:h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs lg:text-sm font-medium">รองรับมือถือ &amp; แท็บเล็ต</p>
                    <p className="text-[11px] lg:text-xs text-slate-200/80">
                      เช็คชื่อสัมผัสเดียวด้วยการ์ดกราฟิก
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <BellRing className="w-4 h-4 lg:w-5 lg:h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs lg:text-sm font-medium">แจ้งเตือนผู้ปกครอง</p>
                    <p className="text-[11px] lg:text-xs text-slate-200/80">
                      คัดลอกสรุปส่ง LINE ได้ทันที
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <FileCheck2 className="w-4 h-4 lg:w-5 lg:h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs lg:text-sm font-medium">รายงาน ปพ.5 &amp; PDF</p>
                    <p className="text-[11px] lg:text-xs text-slate-200/80">
                      สรุปสถิติและเกณฑ์ 80% อัตโนมัติ
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Authentication Form Panel (Sheet overlap on mobile, sleek panel on tablet/desktop) */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1 md:col-span-7 lg:col-span-5 -mt-6 md:mt-0 rounded-t-3xl md:rounded-none bg-white flex flex-col justify-center px-5 py-6 sm:px-8 sm:py-8 lg:p-12 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] md:shadow-none relative z-20 overflow-hidden"
        >
          {/* Decorative graphic splashes on lower white area (Phone & Tablet < lg) */}
          <LoginBottomSplashGraphic />

          <div className="relative z-10 w-full max-w-md mx-auto space-y-5">
            {/* Heading (Single Logo on md+, clean title only on mobile since header already has crest) */}
            <div className="flex flex-col items-center text-center lg:flex-row lg:items-center lg:text-left gap-2.5 lg:gap-3.5">
              <img
                src={SCHOOL_LOGO_URL}
                alt="ตราโรงเรียนธรรมโฆสิต"
                className="hidden md:block w-12 h-12 lg:w-14 lg:h-14 rounded-full object-contain border border-slate-200 bg-white p-0.5 shrink-0"
              />
              <div className="space-y-0.5">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {showingSetup ? 'ตั้งค่าบัญชี Admin เริ่มต้น' : 'เข้าสู่ระบบปฏิบัติงาน'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  {showingSetup
                    ? 'สร้างบัญชีผู้ดูแลระบบครั้งแรกด้วย Username: admin'
                    : 'สำหรับผู้ดูแลระบบ ครูที่ปรึกษา ครูผู้สอน และผู้บริหาร'}
                </p>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/95 p-4 sm:p-5 md:p-6 shadow-[0_8px_28px_rgba(15,61,94,0.06)] lg:bg-slate-50/60 lg:shadow-none lg:border-slate-200">
              {connectionWarning && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2 leading-relaxed"
                >
                  <p className="font-bold text-amber-900">{connectionWarning.title}</p>
                  <p>{connectionWarning.message}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {onRetryConnection && (
                      <button
                        type="button"
                        onClick={onRetryConnection}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        ลองเชื่อมต่อฐานข้อมูลใหม่
                      </button>
                    )}
                    {connectionWarning.upgradeUrl && (
                      <a
                        href={connectionWarning.upgradeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-semibold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        เปิด Firebase Console
                      </a>
                    )}
                  </div>
                </div>
              )}

              {displayError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs sm:text-sm text-red-800 leading-relaxed"
                >
                  {displayError}
                </div>
              )}

              {showProviderSetupCard && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-950">
                  <p className="font-bold text-sm">
                    วิธีเปิดใช้งาน Email/Password ใน Firebase Console (ทำครั้งเดียว)
                  </p>
                  <ol className="list-decimal list-inside space-y-1 leading-relaxed text-amber-900">
                    <li>
                      เปิดหน้าตั้งค่า Sign-in method ของโปรเจกต์{' '}
                      <span className="font-mono font-semibold">{firebaseConfig.projectId}</span>
                    </li>
                    <li>
                      คลิก <strong>Add new provider</strong> แล้วเลือก <strong>Email/Password</strong>
                    </li>
                    <li>
                      เปิดสวิตช์ <strong>Enable</strong> (ตัวบน) แล้วกด <strong>Save</strong>
                    </li>
                    <li>กลับมาที่หน้านี้แล้วสร้างรหัสผ่านหรือเข้าสู่ระบบด้วยบัญชี <strong>admin</strong> ได้ทันที</li>
                  </ol>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={firebaseProvidersUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      เปิด Firebase Console
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyConsoleUrl}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedConsoleUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          คัดลอกลิงก์แล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          คัดลอกลิงก์
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {!bootstrapInitialized && !showingSetup && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-indigo-950">
                    <Sparkles className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span>ยังไม่พบบัญชีผู้ดูแลระบบเริ่มต้น</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setSetupMode(true);
                    }}
                    className="text-xs font-semibold text-indigo-700 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    ตั้งค่า Admin ครั้งแรก
                  </button>
                </div>
              )}

              {showingSetup ? (
                <form onSubmit={handleInitialAdminSubmit} className="space-y-4">
                  <div className="rounded-xl bg-slate-50 md:bg-white border border-slate-200 p-3 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">Username ผู้ดูแลระบบ (Admin)</p>
                      <p className="text-base font-mono font-bold text-[#0F3D5E]">
                        {INITIAL_ADMIN_USERNAME}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#0F3D5E]">
                      สิทธิ์สูงสุด (Admin)
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="init-admin-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      ชื่อแสดงผลผู้ดูแลระบบ
                    </label>
                    <input
                      id="init-admin-name"
                      type="text"
                      required
                      maxLength={120}
                      disabled={busy}
                      value={adminDisplayName}
                      onChange={(e) => setAdminDisplayName(e.target.value)}
                      className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/15 focus:border-[#0F3D5E]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="init-admin-password"
                        className="text-xs font-semibold text-slate-700"
                      >
                        ตั้งรหัสผ่าน Admin (อย่างน้อย 8 ตัวอักษร)
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateAdminPassword}
                        className="text-xs font-medium text-[#0F3D5E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        สุ่มรหัสผ่านปลอดภัย
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="init-admin-password"
                        type={showAdminPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        disabled={busy}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="กำหนดรหัสผ่านอย่างน้อย 8 ตัวอักษร"
                        className="w-full min-h-[48px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/15 focus:border-[#0F3D5E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((v) => !v)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showAdminPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      >
                        {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {adminPassword.length >= 8 && (
                    <button
                      type="button"
                      onClick={handleCopyAdminCreds}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedCreds ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          คัดลอกข้อมูลเข้าสู่ระบบแล้ว
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          คัดลอกข้อมูลเข้าสู่ระบบเก็บไว้
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {initializingAdmin
                        ? 'กำลังสร้างบัญชี Admin...'
                        : 'สร้างบัญชี Admin และเข้าสู่ระบบ'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setSetupMode(false);
                    }}
                    className="w-full text-center text-xs font-medium text-slate-500 hover:text-[#0F3D5E] py-1 cursor-pointer"
                  >
                    มีบัญชีอยู่แล้ว? กลับไปหน้าเข้าสู่ระบบ
                  </button>
                </form>
              ) : (
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      ชื่อผู้ใช้งาน (Username)
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-username"
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        required
                        disabled={busy}
                        value={username}
                        onChange={(e) => {
                          setLocalError(null);
                          onClearError?.();
                          setUsername(e.target.value);
                        }}
                        placeholder="เช่น admin หรือ kru.somchai"
                        className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 md:bg-white focus:bg-white text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/15 focus:border-[#0F3D5E]"
                      />
                    </div>
                    {hasThaiInUsername && (
                      <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                        ตรวจพบอักษรภาษาไทย — กรุณาเปลี่ยนแป้นพิมพ์เป็นภาษาอังกฤษ (EN)
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      รหัสผ่าน (Password)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        disabled={busy}
                        value={password}
                        onChange={(e) => {
                          setLocalError(null);
                          onClearError?.();
                          setPassword(e.target.value);
                        }}
                        placeholder="กรอกรหัสผ่านของบัญชี"
                        className="w-full min-h-[48px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-200 bg-slate-50 md:bg-white focus:bg-white text-base sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D5E]/15 focus:border-[#0F3D5E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {hasThaiInPassword && (
                      <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                        ตรวจพบอักษรภาษาไทยในช่องรหัสผ่าน — กรุณาเปลี่ยนแป้นพิมพ์เป็นภาษาอังกฤษ (EN)
                      </p>
                    )}
                  </div>

                  <motion.button
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span>
                      {passwordLoading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
                    </span>
                  </motion.button>
                </form>
              )}

              <div className="flex items-start gap-2 pt-2 border-t border-slate-100 md:border-slate-200/70 text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#0F3D5E] shrink-0 mt-0.5" />
                <span>
                  บัญชีผู้ใช้งานและสิทธิ์การเข้าถึงทั้งหมดดูแลโดยผู้ดูแลระบบของโรงเรียนธรรมโฆสิต
                </span>
              </div>
            </div>

            <p className="text-[11px] sm:text-xs text-slate-400 text-center">
              {SCHOOL_NAME} · {SCHOOL_LOCATION}
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
