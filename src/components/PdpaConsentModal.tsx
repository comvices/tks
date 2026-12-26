import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, FileCheck2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import {
  PdpaConsentMethod,
  PdpaConsentRecord,
  PdpaConsentStatus,
  Student,
} from '../types/attendance';
import { getTodayDateKey } from '../utils/thaiDates';

interface PdpaConsentModalProps {
  student: Student | null;
  existingConsent: PdpaConsentRecord | null;
  canEdit: boolean;
  onSave: (params: {
    student: Student;
    consentStatus: PdpaConsentStatus;
    allowAttendanceAlert: boolean;
    allowPhotoVerify: boolean;
    allowAcademicAnalytics: boolean;
    parentSignerName: string;
    consentMethod: PdpaConsentMethod;
    consentDateKey: string;
    note: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function PdpaConsentModal({
  student,
  existingConsent,
  canEdit,
  onSave,
  onClose,
}: PdpaConsentModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [consentStatus, setConsentStatus] = useState<PdpaConsentStatus>('pending');
  const [allowAttendanceAlert, setAllowAttendanceAlert] = useState(true);
  const [allowPhotoVerify, setAllowPhotoVerify] = useState(true);
  const [allowAcademicAnalytics, setAllowAcademicAnalytics] = useState(true);
  const [parentSignerName, setParentSignerName] = useState('');
  const [consentMethod, setConsentMethod] = useState<PdpaConsentMethod>('paper');
  const [consentDateKey, setConsentDateKey] = useState(getTodayDateKey());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!student) return;
    setError(null);
    if (existingConsent) {
      setConsentStatus(existingConsent.consentStatus);
      setAllowAttendanceAlert(existingConsent.allowAttendanceAlert);
      setAllowPhotoVerify(existingConsent.allowPhotoVerify);
      setAllowAcademicAnalytics(existingConsent.allowAcademicAnalytics);
      setParentSignerName(existingConsent.parentSignerName || student.parentName);
      setConsentMethod(existingConsent.consentMethod || 'paper');
      setConsentDateKey(existingConsent.consentDateKey || getTodayDateKey());
      setNote(existingConsent.note || '');
    } else {
      setConsentStatus('pending');
      setAllowAttendanceAlert(true);
      setAllowPhotoVerify(true);
      setAllowAcademicAnalytics(true);
      setParentSignerName(student.parentName || '');
      setConsentMethod('paper');
      setConsentDateKey(getTodayDateKey());
      setNote('');
    }
  }, [student, existingConsent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !canEdit) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        student,
        consentStatus,
        allowAttendanceAlert: consentStatus === 'declined' ? false : allowAttendanceAlert,
        allowPhotoVerify: consentStatus === 'declined' ? false : allowPhotoVerify,
        allowAcademicAnalytics: consentStatus === 'declined' ? false : allowAcademicAnalytics,
        parentSignerName: parentSignerName.trim() || student.parentName || '-',
        consentMethod,
        consentDateKey: consentDateKey || getTodayDateKey(),
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกความยินยอม PDPA ได้');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {student && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          style={{ backdropFilter: 'blur(8px)' }}
          className="fixed inset-0 z-[65] bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdpa-modal-title"
          onClick={() => {
            if (!saving) onClose();
          }}
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[28px] bg-white/98 border border-slate-200/80 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)]"
          >
            <div className="px-6 py-5 border-b border-slate-200/80 bg-gradient-to-r from-emerald-50/80 to-sky-50/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-sm shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="pdpa-modal-title" className="text-base font-bold text-slate-900 truncate">
                    ความยินยอมข้อมูลส่วนบุคคล (PDPA)
                  </h3>
                  <p className="text-xs text-slate-600 truncate">
                    {student.fullName} · {student.classroom} (รหัส {student.studentCode})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/60 cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'consented' as PdpaConsentStatus,
                      label: 'ยินยอม',
                      icon: ShieldCheck,
                      activeCls: 'bg-emerald-700 border-emerald-700 text-white shadow-sm',
                    },
                    {
                      id: 'pending' as PdpaConsentStatus,
                      label: 'รอเอกสาร',
                      icon: FileCheck2,
                      activeCls: 'bg-amber-600 border-amber-600 text-white shadow-sm',
                    },
                    {
                      id: 'declined' as PdpaConsentStatus,
                      label: 'ไม่ยินยอม',
                      icon: ShieldAlert,
                      activeCls: 'bg-rose-700 border-rose-700 text-white shadow-sm',
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = consentStatus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        setConsentStatus(opt.id);
                        if (opt.id === 'consented') {
                          setAllowAttendanceAlert(true);
                          setAllowPhotoVerify(true);
                          setAllowAcademicAnalytics(true);
                        } else if (opt.id === 'declined') {
                          setAllowAttendanceAlert(false);
                          setAllowPhotoVerify(false);
                          setAllowAcademicAnalytics(false);
                        }
                      }}
                      className={`min-h-[46px] px-3 py-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? opt.activeCls
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      } disabled:opacity-60`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-700 mb-1">ขอบเขตวัตถุประสงค์ที่ผู้ปกครองอนุญาต</p>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-xs cursor-pointer">
                  <span className="text-slate-700">1. บันทึกและติดตามข้อมูลการมาเรียน / ขาดเรียน</span>
                  <input
                    type="checkbox"
                    disabled={!canEdit || consentStatus === 'declined'}
                    checked={consentStatus !== 'declined' && allowAttendanceAlert}
                    onChange={(e) => setAllowAttendanceAlert(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-xs cursor-pointer">
                  <span className="text-slate-700">2. บันทึกภาพยืนยันตัวตน (กรณีแจ้งเตือนหรือตรวจสอบ)</span>
                  <input
                    type="checkbox"
                    disabled={!canEdit || consentStatus === 'declined'}
                    checked={consentStatus !== 'declined' && allowPhotoVerify}
                    onChange={(e) => setAllowPhotoVerify(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-xs cursor-pointer">
                  <span className="text-slate-700">3. ประมวลผลสถิติการเรียนและพฤติกรรมภายในโรงเรียน</span>
                  <input
                    type="checkbox"
                    disabled={!canEdit || consentStatus === 'declined'}
                    checked={consentStatus !== 'declined' && allowAcademicAnalytics}
                    onChange={(e) => setAllowAcademicAnalytics(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ชื่อผู้ปกครองผู้ลงนาม
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    maxLength={120}
                    value={parentSignerName}
                    onChange={(e) => setParentSignerName(e.target.value)}
                    placeholder={student.parentName || 'ชื่อ-นามสกุลผู้ปกครอง'}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    วันที่บันทึกความยินยอม
                  </label>
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={consentDateKey}
                    onChange={(e) => setConsentDateKey(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ช่องทางการยินยอม
                  </label>
                  <select
                    disabled={!canEdit}
                    value={consentMethod}
                    onChange={(e) => setConsentMethod(e.target.value as PdpaConsentMethod)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  >
                    <option value="paper">เอกสารยินยอม (Paper Form)</option>
                    <option value="digital_parent">ยืนยันผ่านผู้ปกครองดิจิทัล</option>
                    <option value="verbal_verified">ผู้ปกครองแจ้งยืนยันทางโทรศัพท์</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    หมายเหตุเพิ่มเติม
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    maxLength={300}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="เช่น เก็บเอกสารแฟ้มประจำชั้นแล้ว"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="min-h-[42px] px-4 py-2 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  ปิด
                </button>
                {canEdit && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] px-5 py-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {saving ? 'กำลังบันทึก...' : 'บันทึกความยินยอม PDPA'}
                  </button>
                )}
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
