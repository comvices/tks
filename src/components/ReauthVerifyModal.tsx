import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { reauthenticateCurrentUser } from '../services/attendanceService';

interface ReauthVerifyModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  username: string;
  onClose: () => void;
  onVerified: () => Promise<void> | void;
}

export function ReauthVerifyModal({
  open,
  title,
  description,
  confirmLabel = 'ยืนยันตัวตนและดำเนินการ',
  username,
  onClose,
  onVerified,
}: ReauthVerifyModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPassword('');
      setShowPw(false);
      setError(null);
      setVerifying(false);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('กรุณากรอกรหัสผ่านปัจจุบันเพื่อยืนยันตัวตน');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      await reauthenticateCurrentUser(password);
      await onVerified();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ยืนยันตัวตนไม่สำเร็จ');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          style={{ backdropFilter: 'blur(8px)' }}
          className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reauth-modal-title"
          onClick={() => {
            if (!verifying) onClose();
          }}
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] bg-white/98 border border-slate-200/80 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)] overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-slate-200/80 bg-gradient-to-r from-slate-50 to-sky-50/50 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#0F3D5E] text-white flex items-center justify-center shadow-sm shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="reauth-modal-title" className="text-base font-bold text-slate-900 leading-snug">
                    {title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{description}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={verifying}
                onClick={onClose}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/60 cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  เพื่อความปลอดภัยระดับสูง กรุณายืนยันรหัสผ่านของบัญชี{' '}
                  <strong className="font-mono">@{username}</strong> ก่อนดำเนินการรายการนี้
                </span>
              </div>

              {error && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#0F3D5E]" />
                    รหัสผ่านปัจจุบันของคุณ
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="text-xs text-[#0F3D5E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showPw ? 'ซ่อน' : 'แสดง'}
                  </button>
                </div>
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านของคุณเพื่อยืนยัน"
                  autoComplete="current-password"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={verifying}
                  onClick={onClose}
                  className="min-h-[42px] px-4 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={verifying || !password}
                  className="min-h-[42px] px-5 py-2 rounded-2xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-sm"
                >
                  {verifying ? 'กำลังตรวจสอบ...' : confirmLabel}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
