import { useState } from 'react';
import { CloudUpload, Download, RefreshCw, Smartphone, Trash2, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { OfflineQueueItem } from '../services/offlineQueueService';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`no-print inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] text-white font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[38px] px-3 py-1.5 text-xs' : 'w-full min-h-[42px] px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>ติดตั้งลงมือถือ / แท็บเล็ต</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`no-print inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[38px] px-3 py-1.5 text-xs' : 'w-full min-h-[42px] px-3.5 py-2 text-xs'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>ติดตั้งบน iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[8px] p-4">
            <div className="w-full max-w-sm rounded-[28px] bg-white border border-slate-200 p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">วิธีติดตั้งแอปลงหน้าจอ iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="ปิดคำแนะนำ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-slate-600 space-y-2 list-decimal list-inside leading-relaxed">
                <li>เปิดหน้านี้ด้วย Safari แล้วแตะปุ่ม <strong>แชร์ (Share)</strong> ด้านล่างหรือมุมขวาบน</li>
                <li>เลื่อนลงแล้วเลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong></li>
                <li>แตะ <strong>เพิ่ม (Add)</strong> เพื่อเปิดใช้งานเหมือนแอปจริงหน้าเสาธง</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-[#0F3D5E] text-white text-sm font-medium cursor-pointer"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({
  queueItems = [],
  syncing = false,
  onSyncNow,
  onClearFailed,
}: {
  queueItems?: OfflineQueueItem[];
  syncing?: boolean;
  onSyncNow?: () => void;
  onClearFailed?: () => void;
}) {
  const isOnline = useOnlineStatus();
  const pendingCount = queueItems.length;
  const failedCount = queueItems.filter((item) => Boolean(item.lastError)).length;

  if (isOnline && pendingCount === 0 && !syncing) return null;

  return (
    <div
      role="status"
      className={`no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex flex-wrap items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-white shadow-xl max-w-[calc(100vw-2rem)] ${
        !isOnline ? 'bg-amber-700' : syncing ? 'bg-[#0F3D5E]' : failedCount > 0 ? 'bg-rose-700' : 'bg-emerald-700'
      }`}
    >
      {!isOnline ? (
        <WifiOff className="w-4 h-4 shrink-0" />
      ) : syncing ? (
        <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
      ) : (
        <CloudUpload className="w-4 h-4 shrink-0" />
      )}

      <span>
        {!isOnline
          ? `ไม่มีสัญญาณอินเทอร์เน็ต${pendingCount > 0 ? ` · คิวรอซิงก์ ${pendingCount} รายการ` : ' — บันทึกในคิวออฟไลน์ได้'}`
          : syncing
            ? `กำลังซิงก์คิวออฟไลน์ ${pendingCount} รายการขึ้นระบบ...`
            : `มีข้อมูลรอซิงก์ ${pendingCount} รายการ${failedCount > 0 ? ` (ติดขัด ${failedCount})` : ''}`}
      </span>

      {isOnline && pendingCount > 0 && !syncing && onSyncNow && (
        <button
          type="button"
          onClick={onSyncNow}
          className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white font-semibold cursor-pointer whitespace-nowrap"
        >
          ซิงก์ทันที
        </button>
      )}

      {failedCount > 0 && !syncing && onClearFailed && (
        <button
          type="button"
          onClick={onClearFailed}
          title="ล้างรายการที่ซิงก์ไม่สำเร็จ"
          className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
