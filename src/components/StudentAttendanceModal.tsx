import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, CalendarDays, UserCheck, X } from 'lucide-react';
import {
  AttendanceDay,
  AttendanceRecord,
  BehaviorRecord,
  DEFAULT_BEHAVIOR_BASE_SCORE,
  getBehaviorConductLevel,
  STATUS_META,
  Student,
} from '../types/attendance';
import { formatThaiShortDate } from '../utils/thaiDates';

interface StudentAttendanceModalProps {
  student: Student | null;
  attendanceDays: AttendanceDay[];
  allRecords: AttendanceRecord[];
  behaviorRecords?: BehaviorRecord[];
  behaviorBaseScore?: number;
  semesterCode: string;
  onClose: () => void;
}

export function StudentAttendanceModal({
  student,
  attendanceDays,
  allRecords,
  behaviorRecords = [],
  behaviorBaseScore = DEFAULT_BEHAVIOR_BASE_SCORE,
  semesterCode,
  onClose,
}: StudentAttendanceModalProps) {
  const [viewMode, setViewMode] = useState<'history' | 'behavior'>('history');

  const studentData = useMemo(() => {
    if (!student) return null;

    const schoolDays = attendanceDays.filter((d) => !d.isHoliday);
    const records = allRecords
      .filter((r) => r.studentId === student.id)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

    const recByDate = new Map<string, AttendanceRecord>();
    for (const r of records) {
      recByDate.set(r.dateKey, r);
    }

    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;
    for (const d of schoolDays) {
      const rec = recByDate.get(d.dateKey);
      const st = rec?.status || 'present';
      if (st === 'present') present += 1;
      else if (st === 'late') late += 1;
      else if (st === 'leave') leave += 1;
      else absent += 1;
    }

    const totalDays = schoolDays.length;
    const rate = totalDays > 0 ? Math.round((present / totalDays) * 1000) / 10 : 100;

    const stuBehaviorRecords = behaviorRecords
      .filter((r) => r.studentId === student.id)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    let meritPoints = 0;
    let demeritPoints = 0;
    for (const br of stuBehaviorRecords) {
      if (br.pointsDelta > 0) meritPoints += br.pointsDelta;
      else demeritPoints += Math.abs(br.pointsDelta);
    }
    const netBehaviorScore = behaviorBaseScore + meritPoints - demeritPoints;
    const conductLevel = getBehaviorConductLevel(netBehaviorScore);

    return {
      totalDays,
      present,
      late,
      leave,
      absent,
      rate,
      records,
      stuBehaviorRecords,
      meritPoints,
      demeritPoints,
      netBehaviorScore,
      conductLevel,
    };
  }, [student, attendanceDays, allRecords, behaviorRecords, behaviorBaseScore]);

  if (!student || !studentData) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`ข้อมูลการมาเรียนรายบุคคล ${student.fullName}`}
    >
      <div className="bg-white border border-slate-200 rounded-[28px] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {student.fullName}
              </h3>
              <span className="text-xs font-mono text-slate-600">
                รหัส {student.studentCode} · ห้อง {student.classroom} · เลขที่ {student.numberInRoom}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              ผู้ปกครอง: {student.parentName} · ภาคเรียนที่ {student.semesterCode || semesterCode}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('history')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                การมาเรียน
              </button>
              <button
                type="button"
                onClick={() => setViewMode('behavior')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'behavior'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                พฤติกรรม ({studentData.netBehaviorScore})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="ปิดหน้าต่าง"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {viewMode === 'history' ? (
            <>
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">วันเปิดเรียนทั้งหมด</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-slate-900 mt-1">
                    {studentData.totalDays} วัน
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="text-xs text-emerald-800">มาเรียนปกติ</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-emerald-900 mt-1">
                    {studentData.present} วัน
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <p className="text-xs text-amber-800">มาสาย</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-amber-900 mt-1">
                    {studentData.late} ครั้ง
                  </p>
                </div>
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                  <p className="text-xs text-sky-800">ลากิจ / ลาป่วย</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-sky-900 mt-1">
                    {studentData.leave} ครั้ง
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 col-span-2 sm:col-span-1">
                  <p className="text-xs text-red-800">ขาดเรียน ({studentData.rate}%)</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-red-900 mt-1">
                    {studentData.absent} ครั้ง
                  </p>
                </div>
              </div>

              {/* Recorded Deviations / Logs */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#0F3D5E]" />
                    รายการบันทึกการเข้าแถวที่มีหมายเหตุ / ขาด / สาย / ลา ({studentData.records.length} รายการ)
                  </h4>
                </div>
                {studentData.records.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    ไม่พบประวัติขาด สาย หรือลา ในภาคเรียนนี้ (มาเรียนสม่ำเสมอ 100%)
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="text-left font-medium px-4 py-2.5">วันที่</th>
                          <th className="text-left font-medium px-4 py-2.5">สถานะ</th>
                          <th className="text-left font-medium px-4 py-2.5">หมายเหตุ</th>
                          <th className="text-left font-medium px-4 py-2.5">ผู้บันทึก</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentData.records.map((rec) => {
                          const meta = STATUS_META[rec.status];
                          return (
                            <tr key={rec.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                                {formatThaiShortDate(rec.dateKey)}
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-slate-700">
                                {rec.note || <span className="text-slate-400">-</span>}
                              </td>
                              <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                                {rec.recordedByName}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">คะแนนตั้งต้น</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-slate-900 mt-1">
                    {behaviorBaseScore}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="text-xs text-emerald-800">คะแนนเพิ่มสะสม</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-emerald-900 mt-1">
                    +{studentData.meritPoints}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
                  <p className="text-xs text-red-800">คะแนนหักสะสม</p>
                  <p className="font-mono tabular-nums text-xl font-bold text-red-900 mt-1">
                    -{studentData.demeritPoints}
                  </p>
                </div>
                <div className={`rounded-xl border p-3 ${studentData.conductLevel.surfaceClass}`}>
                  <p className="text-xs">สุทธิ ({studentData.conductLevel.label})</p>
                  <p className="font-mono tabular-nums text-xl font-bold mt-1">
                    {studentData.netBehaviorScore}
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#0F3D5E]" />
                    ประวัติคะแนนพฤติกรรม ({studentData.stuBehaviorRecords.length} รายการ)
                  </h4>
                </div>
                {studentData.stuBehaviorRecords.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    ยังไม่มีรายการเพิ่มหรือหักคะแนนพฤติกรรม (คงเหลือคะแนนตั้งต้น {behaviorBaseScore} คะแนน)
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="text-left font-medium px-4 py-2.5">วันที่</th>
                          <th className="text-left font-medium px-4 py-2.5">ตัวชี้วัด</th>
                          <th className="text-right font-medium px-4 py-2.5">คะแนน</th>
                          <th className="text-left font-medium px-4 py-2.5">หมายเหตุ</th>
                          <th className="text-left font-medium px-4 py-2.5">ผู้บันทึก</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentData.stuBehaviorRecords.map((br) => (
                          <tr key={br.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              {formatThaiShortDate(br.dateKey)}
                            </td>
                            <td className="px-4 py-2.5">
                              <p className="font-medium text-slate-900">{br.indicatorTitle}</p>
                              <p className="text-xs text-slate-500">{br.category}</p>
                            </td>
                            <td
                              className={`px-4 py-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                                br.pointsDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {br.pointsDelta > 0 ? `+${br.pointsDelta}` : br.pointsDelta}
                            </td>
                            <td className="px-4 py-2.5 text-slate-700">
                              {br.note || <span className="text-slate-400">-</span>}
                            </td>
                            <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                              {br.recordedByName}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
