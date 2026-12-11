import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Camera,
  CheckCircle2,
  Clock,
  Printer,
  QrCode,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  SCHOOL_NAME,
  Student,
} from '../types/attendance';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';

interface StudentQRCardsModalProps {
  students: Student[];
  classrooms: string[];
  onClose: () => void;
}

export function StudentQRCardsModal({
  students,
  classrooms,
  onClose,
}: StudentQRCardsModalProps) {
  const [selectedRoom, setSelectedRoom] = useState<string>(classrooms[0] || '');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const roomStudents = useMemo(
    () =>
      sortStudentsByClassAndNumber(
        students.filter((s) => s.active && (!selectedRoom || s.classroom === selectedRoom))
      ),
    [students, selectedRoom]
  );

  useEffect(() => {
    let cancelled = false;
    async function generateAll() {
      const next: Record<string, string> = {};
      for (const s of roomStudents) {
        try {
          next[s.id] = await QRCode.toDataURL(`STU:${s.studentCode}`, {
            width: 140,
            margin: 1,
            color: { dark: '#0F3D5E', light: '#FFFFFF' },
          });
        } catch {
          // Skip failed QR
        }
      }
      if (!cancelled) setQrMap(next);
    }
    generateAll();
    return () => {
      cancelled = true;
    };
  }, [roomStudents]);

  const modalContent = (
    <div
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:static print:inset-auto print:z-auto print:bg-white print:p-0 print:block print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="พิมพ์บัตร QR Code ประจำตัวนักเรียน"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden print:border-0 print:rounded-none print:max-w-none print:max-h-none print:overflow-visible print:block">
        <div className="no-print px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[#0F3D5E]" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                พิมพ์บัตร QR Code ประจำตัวนักเรียน (สำหรับสแกนหน้าเสาธง / มาสายหน้าประตู)
              </h3>
              <p className="text-xs text-slate-500">
                เลือกระดับชั้น/ห้องเรียน แล้วกดพิมพ์เพื่อติดบัตรนักเรียนหรือแจกครูเวรประจำวัน
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedRoom}
              onChange={(e) => setSelectedRoom(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
            >
              {classrooms.map((r) => (
                <option key={r} value={r}>
                  ห้อง {r}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              พิมพ์บัตร QR (A4 · {roomStudents.length} ใบ)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="ปิดหน้าต่างพิมพ์บัตร QR"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1 bg-slate-50 print:p-0 print:overflow-visible print:bg-white">
          {roomStudents.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              ยังไม่มีนักเรียนในห้องเรียนนี้
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-2 print:gap-3">
              {roomStudents.map((stu) => (
                <div
                  key={stu.id}
                  className="bg-white border border-slate-300 rounded-xl p-4 flex items-center gap-3.5 break-inside-avoid"
                >
                  <div className="w-24 h-24 shrink-0 border border-slate-200 rounded-lg bg-white flex items-center justify-center p-1">
                    {qrMap[stu.id] ? (
                      <img
                        src={qrMap[stu.id]}
                        alt={`QR ${stu.studentCode}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <QrCode className="w-8 h-8 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-semibold text-[#0F3D5E]">{SCHOOL_NAME}</p>
                    <p className="text-sm font-bold text-slate-900 truncate">{stu.fullName}</p>
                    <p className="text-xs text-slate-600">
                      ห้อง {stu.classroom} · เลขที่ {stu.numberInRoom}
                    </p>
                    <p className="font-mono text-xs font-semibold text-slate-800">
                      ID: {stu.studentCode}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

interface GateQRScannerModalProps {
  students: Student[];
  dayRecords: AttendanceRecord[];
  onRecordScan: (
    student: Student,
    status: AttendanceStatus,
    note: string
  ) => Promise<void>;
  onClose: () => void;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}

export function GateQRScannerModal({
  students,
  dayRecords,
  onRecordScan,
  onClose,
}: GateQRScannerModalProps) {
  const [scanMode, setScanMode] = useState<'present' | 'late'>('late');
  const [scanNote, setScanNote] = useState('สแกนบัตรหน้าประตูโรงเรียน');
  const [codeInput, setCodeInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [recentLogs, setRecentLogs] = useState<
    Array<{ id: string; name: string; classroom: string; status: AttendanceStatus; time: string }>
  >([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const activeStudents = useMemo(() => students.filter((s) => s.active), [students]);

  const matchedSuggestions = useMemo(() => {
    const q = codeInput.trim().toLowerCase().replace(/^stu:/, '');
    if (!q) return [];
    return activeStudents
      .filter(
        (s) =>
          s.studentCode.toLowerCase().includes(q) ||
          s.fullName.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [activeStudents, codeInput]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleMarkStudent = async (stu: Student) => {
    setSubmittingId(stu.id);
    setCameraError(null);
    try {
      await onRecordScan(stu, scanMode, scanNote);
      const nowTime = new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setRecentLogs((prev) => [
        {
          id: `${stu.id}_${Date.now()}`,
          name: stu.fullName,
          classroom: stu.classroom,
          status: scanMode,
          time: nowTime,
        },
        ...prev.slice(0, 7),
      ]);
      setCodeInput('');
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setSubmittingId(null);
    }
  };

  const processScannedCode = async (rawValue: string) => {
    const clean = rawValue.trim().replace(/^STU:/i, '');
    if (!clean) return;
    const now = Date.now();
    if (lastScannedRef.current.code === clean && now - lastScannedRef.current.at < 3000) {
      return;
    }
    const found = activeStudents.find(
      (s) => s.studentCode.toLowerCase() === clean.toLowerCase()
    );
    if (!found) {
      setCameraError(`ไม่พบรหัสนักเรียน "${clean}" ในทะเบียนนักเรียน`);
      return;
    }
    lastScannedRef.current = { code: clean, at: now };
    await handleMarkStudent(found);
  };

  const startCameraScanner = async () => {
    setCameraError(null);
    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts?: { formats: string[] }) => BarcodeDetectorLike;
      }
    ).BarcodeDetector;

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง กรุณาใช้ช่องกรอกรหัสหรือเครื่องสแกนบาร์โค้ดแทน');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      if (!DetectorCtor) {
        setCameraError(
          'เบราว์เซอร์นี้เปิดกล้องได้ แต่ไม่รองรับ BarcodeDetector อัตโนมัติ (แนะนำ Chrome/Edge บน Android) สามารถพิมพ์รหัส 5 หลักด้านล่างได้ทันที'
        );
        return;
      }

      const detector = new DetectorCtor({ formats: ['qr_code', 'code_128', 'code_39'] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              await processScannedCode(codes[0].rawValue);
            }
          }
        } catch {
          // Ignore single frame detection error
        }
        if (streamRef.current) {
          window.setTimeout(tick, 450);
        }
      };
      window.setTimeout(tick, 600);
    } catch {
      setCameraError('ไม่ได้รับสิทธิ์เข้าถึงกล้อง กรุณาอนุญาตการใช้กล้องหรือพิมพ์รหัสนักเรียนด้านล่าง');
      stopCamera();
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    if (matchedSuggestions.length === 1) {
      await handleMarkStudent(matchedSuggestions[0]);
      return;
    }
    await processScannedCode(codeInput);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="สแกนบัตรนักเรียนหน้าเสาธงหรือประตูโรงเรียน"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0F3D5E] text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                สแกนบัตร QR / บาร์โค้ด (เช็คชื่อด่วนหน้าประตูโรงเรียน)
              </h3>
              <p className="text-xs text-slate-500">
                ใช้กล้องมือถือ เครื่องสแกน USB หรือพิมพ์รหัส/ชื่อนักเรียน เพื่อลงสถานะและเตรียมข้อความแจ้งเตือน LINE ทันที
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="ปิดหน้าต่างสแกน"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Status Toggle */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setScanMode('late');
                setScanNote('มาสายหน้าประตูโรงเรียน');
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                scanMode === 'late'
                  ? 'bg-amber-600 border-amber-600 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Clock className="w-4 h-4" />
              โหมดบันทึก: มาเรียนสาย
            </button>
            <button
              type="button"
              onClick={() => {
                setScanMode('present');
                setScanNote('สแกนบัตรเข้าแถวหน้าเสาธง');
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                scanMode === 'present'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              โหมดบันทึก: มาเรียนปกติ
            </button>
          </div>

          {/* Camera Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">สแกนผ่านกล้อง QR Code</span>
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCameraScanner}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0F3D5E] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  เปิดกล้องสแกน
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium cursor-pointer"
                >
                  ปิดกล้อง
                </button>
              )}
            </div>

            {cameraActive && (
              <div className="overflow-hidden rounded-xl bg-slate-900 aspect-video max-h-56 mx-auto">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              </div>
            )}

            {cameraError && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {cameraError}
              </p>
            )}
          </div>

          {/* Manual / USB Scanner Input */}
          <form onSubmit={handleManualSubmit} className="space-y-2.5">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ยิงบาร์โค้ด / พิมพ์รหัสนักเรียน หรือชื่อ
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    autoFocus
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="เช่น 67401 หรือ STU:67401"
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  หมายเหตุที่จะบันทึก
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={scanNote}
                  onChange={(e) => setScanNote(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>
            </div>

            {matchedSuggestions.length > 0 && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                {matchedSuggestions.map((stu) => {
                  const currentStatus =
                    dayRecords.find((r) => r.studentId === stu.id)?.status || 'present';
                  return (
                    <div
                      key={stu.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {stu.fullName}
                        </p>
                        <p className="text-xs text-slate-500">
                          รหัส {stu.studentCode} · ห้อง {stu.classroom} · ปัจจุบัน: {currentStatus === 'late' ? 'มาสาย' : currentStatus === 'absent' ? 'ขาด' : currentStatus === 'leave' ? 'ลา' : 'มาเรียน'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submittingId === stu.id}
                        onClick={() => handleMarkStudent(stu)}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold shrink-0 cursor-pointer ${
                          scanMode === 'late'
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-emerald-700 hover:bg-emerald-800'
                        }`}
                      >
                        {submittingId === stu.id
                          ? 'กำลังบันทึก...'
                          : scanMode === 'late'
                            ? 'บันทึกมาสาย'
                            : 'บันทึกมาเรียน'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </form>

          {/* Recent scan logs */}
          {recentLogs.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">บันทึกล่าสุดจากรอบนี้</p>
              <div className="space-y-1.5">
                {recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-emerald-900 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      {log.name} ({log.classroom}) —{' '}
                      <strong>{log.status === 'late' ? 'มาสาย' : 'มาเรียนปกติ'}</strong>
                    </span>
                    <span className="font-mono text-emerald-700">{log.time}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
