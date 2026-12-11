import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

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
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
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

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-700 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>ไม่มีสัญญาณอินเทอร์เน็ต — แสดงข้อมูลที่แคชไว้และรอซิงก์เมื่อออนไลน์</span>
    </div>
  );
}
