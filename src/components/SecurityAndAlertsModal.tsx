import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  CloudUpload,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ROLE_META, UserProfile } from '../types/attendance';
import {
  dispatchBrowserNotification,
  getBrowserNotificationPermission,
  NotificationPrefs,
  requestBrowserNotificationPermission,
} from '../services/notificationService';
import { OfflineQueueItem } from '../services/offlineQueueService';

interface SecurityAndAlertsModalProps {
  open: boolean;
  userProfile: UserProfile;
  isOnline: boolean;
  queueItems: OfflineQueueItem[];
  queueSyncing: boolean;
  notifPrefs: NotificationPrefs;
  onUpdateNotifPrefs: (next: NotificationPrefs) => void;
  onSyncQueueNow: () => Promise<void> | void;
  onClearQueue: () => void;
  onRevokeOtherSessions: () => Promise<number>;
  onOpenChangePassword: () => void;
  onClose: () => void;
}

export function SecurityAndAlertsModal({
  open,
  userProfile,
  isOnline,
  queueItems,
  queueSyncing,
  notifPrefs,
  onUpdateNotifPrefs,
  onSyncQueueNow,
  onClearQueue,
  onRevokeOtherSessions,
  onOpenChangePassword,
  onClose,
}: SecurityAndAlertsModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [permStatus, setPermStatus] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );
  const [revoking, setRevoking] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setPermStatus(getBrowserNotificationPermission());
      setNotice(null);
    }
  }, [open]);

  const role = userProfile.role;
  const canSeeTruancyAlert =
    role === 'admin' || role === 'student_affairs' || role === 'advisor' || role === 'executive';
  const canSeeDailyAbsent = role === 'admin' || role === 'student_affairs' || role === 'advisor';
  const canSeeRisk80 = true;

  const handleEnableBrowserPush = async () => {
    const perm = await requestBrowserNotificationPermission();
    setPermStatus(perm);
    if (perm === 'granted') {
      onUpdateNotifPrefs({ ...notifPrefs, enabled: true });
      await dispatchBrowserNotification({
        title: 'เปิดใช้งานแจ้งเตือนโรงเรียนธรรมโฆสิตแล้ว',
        body: `ระบบจะแจ้งเตือนตามสิทธิ์ "${ROLE_META[role].shortLabel}" แบบเรียลไทม์`,
        tag: 'dk-test-enable',
      });
      setNotice({ type: 'success', text: 'อนุญาตและเปิดใช้งานแจ้งเตือนบนอุปกรณ์นี้แล้ว' });
    } else if (perm === 'denied') {
      onUpdateNotifPrefs({ ...notifPrefs, enabled: false });
      setNotice({
        type: 'error',
        text: 'เบราว์เซอร์บล็อกการแจ้งเตือน กรุณาอนุญาตสิทธิ์ Notification ที่แถบ URL ด้านบน',
      });
    } else if (perm === 'unsupported') {
      setNotice({ type: 'error', text: 'เบราว์เซอร์หรือโหมดนี้ไม่รองรับการแจ้งเตือน' });
    }
  };

  const handleTestNotification = async () => {
    const ok = await dispatchBrowserNotification({
      title: 'ทดสอบการแจ้งเตือน — โรงเรียนธรรมโฆสิต',
      body: `บัญชี @${userProfile.username} (${ROLE_META[role].shortLabel}) พร้อมรับแจ้งเตือนเหตุสำคัญ`,
      tag: 'dk-manual-test',
    });
    if (ok) {
      setNotice({ type: 'success', text: 'ส่งการแจ้งเตือนทดสอบไปยังอุปกรณ์นี้แล้ว' });
    } else {
      setNotice({ type: 'error', text: 'กรุณาอนุญาตสิทธิ์การแจ้งเตือนก่อนทดสอบ' });
    }
  };

  const handleRevokeSessions = async () => {
    setRevoking(true);
    setNotice(null);
    try {
      const nextEpoch = await onRevokeOtherSessions();
      setNotice({
        type: 'success',
        text: `บังคับออกจากระบบทุกอุปกรณ์อื่นเรียบร้อยแล้ว (Session Epoch #${nextEpoch})`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตเซสชันได้',
      });
    } finally {
      setRevoking(false);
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
          className="fixed inset-0 z-[65] bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sec-alerts-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-[28px] bg-white/98 border border-slate-200/80 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)]"
          >
            <div className="px-6 py-5 border-b border-slate-200/80 bg-gradient-to-r from-[#0F3D5E]/8 via-sky-50/70 to-emerald-50/50 flex items-center justify-between gap-3 sticky top-0 bg-white/95 backdrop-blur-sm z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#0F3D5E] text-white flex items-center justify-center shadow-sm shrink-0">
                  <BellRing className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="sec-alerts-modal-title" className="text-base font-bold text-slate-900 truncate">
                    แจ้งเตือน, ซิงก์ออฟไลน์ &amp; ความปลอดภัย
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    @{userProfile.username} · {ROLE_META[role].label}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/60 cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {notice && (
                <div
                  role="status"
                  className={`rounded-2xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                    notice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{notice.text}</span>
                </div>
              )}

              {/* Section 1: Web Push / Role-Scoped Alerts */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#0F3D5E]" />
                    <h4 className="text-sm font-bold text-slate-900">
                      การแจ้งเตือนบนเบราว์เซอร์ (Web Push)
                    </h4>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${
                      permStatus === 'granted' && notifPrefs.enabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : permStatus === 'denied'
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {permStatus === 'unsupported'
                      ? 'ไม่รองรับ'
                      : permStatus === 'denied'
                        ? 'ถูกบล็อก'
                        : permStatus === 'granted' && notifPrefs.enabled
                          ? 'เปิดใช้งานแล้ว'
                          : 'ยังไม่เปิดใช้งาน'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {permStatus !== 'granted' ? (
                    <button
                      type="button"
                      onClick={handleEnableBrowserPush}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      ขออนุญาตเปิดแจ้งเตือน
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNotifPrefs({ ...notifPrefs, enabled: !notifPrefs.enabled })
                        }
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          notifPrefs.enabled
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {notifPrefs.enabled ? 'กำลังเปิดรับแจ้งเตือน' : 'เปิดรับแจ้งเตือน'}
                      </button>
                      <button
                        type="button"
                        onClick={handleTestNotification}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium cursor-pointer"
                      >
                        ทดสอบส่งแจ้งเตือน
                      </button>
                    </>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  {canSeeTruancyAlert && (
                    <label className="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2.5 text-xs cursor-pointer">
                      <span className="text-slate-700 font-medium">
                        แจ้งเตือนทันทีเมื่อพบนักเรียนเข้าข่ายหนีเรียน / ขาดคาบ
                      </span>
                      <input
                        type="checkbox"
                        checked={notifPrefs.alertTruancy}
                        onChange={(e) =>
                          onUpdateNotifPrefs({ ...notifPrefs, alertTruancy: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#0F3D5E]"
                      />
                    </label>
                  )}
                  {canSeeDailyAbsent && (
                    <label className="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2.5 text-xs cursor-pointer">
                      <span className="text-slate-700 font-medium">
                        สรุปนักเรียนขาดเรียนหน้าเสาธงในขอบเขตที่รับผิดชอบ
                      </span>
                      <input
                        type="checkbox"
                        checked={notifPrefs.alertDailyAbsent}
                        onChange={(e) =>
                          onUpdateNotifPrefs({ ...notifPrefs, alertDailyAbsent: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#0F3D5E]"
                      />
                    </label>
                  )}
                  {canSeeRisk80 && (
                    <label className="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2.5 text-xs cursor-pointer">
                      <span className="text-slate-700 font-medium">
                        แจ้งเตือนนักเรียนที่มีเวลาเรียนต่ำกว่าเกณฑ์ 80% (เสี่ยง มส.)
                      </span>
                      <input
                        type="checkbox"
                        checked={notifPrefs.alertAttendanceRisk80}
                        onChange={(e) =>
                          onUpdateNotifPrefs({
                            ...notifPrefs,
                            alertAttendanceRisk80: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#0F3D5E]"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Section 2: Offline Queue Status */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CloudUpload className="w-4 h-4 text-[#0F3D5E]" />
                    <h4 className="text-sm font-bold text-slate-900">
                      คิวซิงก์ข้อมูลออฟไลน์ (Offline Queue)
                    </h4>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${
                      isOnline
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    {isOnline ? 'ออนไลน์' : 'ออฟไลน์'}
                  </span>
                </div>

                {queueItems.length === 0 ? (
                  <p className="text-xs text-slate-600">
                    ไม่มีรายการค้างส่ง ข้อมูลทั้งหมดถูกซิงก์ขึ้นฐานข้อมูลแล้ว (หากเน็ตหลุดขณะเช็คชื่อ ระบบจะเก็บลงคิวและส่งให้อัตโนมัติเมื่อกลับมาออนไลน์)
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="max-h-36 overflow-y-auto space-y-1.5">
                      {queueItems.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{item.label}</p>
                            {item.lastError && (
                              <p className="text-[11px] text-red-600 truncate">{item.lastError}</p>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">
                            {item.createdAtIso.slice(11, 16)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!isOnline || queueSyncing}
                        onClick={onSyncQueueNow}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${queueSyncing ? 'animate-spin' : ''}`} />
                        {queueSyncing ? 'กำลังซิงก์...' : `ซิงก์คิวทันที (${queueItems.length})`}
                      </button>
                      <button
                        type="button"
                        disabled={queueSyncing}
                        onClick={onClearQueue}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ล้างคิว
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 3: Session & PDPA Security */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0F3D5E]" />
                    <h4 className="text-sm font-bold text-slate-900">
                      ความปลอดภัยบัญชี &amp; การเข้าสู่ระบบ
                    </h4>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-600">
                    Epoch #{userProfile.sessionEpoch || 1}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  หากลืมออกจากระบบบนคอมพิวเตอร์ห้องพักครูหรือเครื่องสาธารณะ คุณสามารถสั่งยกเลิกการเข้าสู่ระบบบนอุปกรณ์อื่นทั้งหมดได้ทันที
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={revoking}
                    onClick={handleRevokeSessions}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {revoking ? 'กำลังตัดเซสชัน...' : 'ออกจากระบบทุกอุปกรณ์อื่น'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChangePassword();
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    เปลี่ยนรหัสผ่าน
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
