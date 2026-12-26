import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  FileText,
  Lock,
  ShieldCheck,
  TrendingUp,
  Unlock,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import {
  AttendanceDay,
  AttendanceRecord,
  PdpaConsentRecord,
  Student,
} from '../types/attendance';
import { copyTextToClipboard } from '../services/lineNotificationService';
import { formatThaiDate, formatThaiShortDate } from '../utils/thaiDates';
import { DashboardHeroGraphic } from './MobileGraphics';

interface ExecutiveDashboardViewProps {
  selectedDate: string;
  students: Student[];
  classrooms: string[];
  attendanceDays: AttendanceDay[];
  dayRecords: AttendanceRecord[];
  allRecords?: AttendanceRecord[];
  canManageHoliday?: boolean;
  onToggleHoliday?: (isHoliday: boolean, reason: string) => Promise<void>;
  executiveLineGroupTitle?: string;
  onSendExecutiveSummary?: () => Promise<{
    ok: boolean;
    text: string;
    error?: string;
  }>;
  onSelectStudent?: (student: Student) => void;
  pdpaConsents?: PdpaConsentRecord[];
  semesterCode?: string;
  archivedSemesters?: string[];
  onExportStatisticalExcel?: () => Promise<void>;
}

export function ExecutiveDashboardView({
  selectedDate,
  students,
  classrooms,
  attendanceDays,
  dayRecords,
  allRecords = [],
  canManageHoliday = false,
  onToggleHoliday,
  executiveLineGroupTitle,
  onSendExecutiveSummary,
  onSelectStudent,
  pdpaConsents = [],
  semesterCode = '',
  archivedSemesters = [],
  onExportStatisticalExcel,
}: ExecutiveDashboardViewProps) {
  const activeStudents = useMemo(() => students.filter((s) => s.active), [students]);

  const sortedDays = useMemo(
    () =>
      [...attendanceDays]
        .filter((d) => !d.isHoliday)
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [attendanceDays]
  );

  const selectedDayMeta = useMemo(
    () => attendanceDays.find((d) => d.dateKey === selectedDate),
    [attendanceDays, selectedDate]
  );

  const availableWeeks = useMemo(() => {
    const map = new Map<number, string>();
    for (const d of sortedDays) {
      map.set(d.weekNumber, d.weekLabel);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([weekNumber, weekLabel]) => ({ weekNumber, weekLabel }));
  }, [sortedDays]);

  const latestWeek =
    availableWeeks.length > 0 ? availableWeeks[availableWeeks.length - 1].weekNumber : 20;
  const [selectedWeek, setSelectedWeek] = useState<number>(latestWeek);
  const [semesterRange, setSemesterRange] = useState<'week' | 'month' | 'semester'>('semester');
  const [riskFilter, setRiskFilter] = useState<'all' | 'absent' | 'late' | 'today'>('all');

  const [holidayReasonInput, setHolidayReasonInput] = useState('');
  const [savingHoliday, setSavingHoliday] = useState(false);
  const [sendingExecSummary, setSendingExecSummary] = useState(false);
  const [exportingStatExcel, setExportingStatExcel] = useState(false);
  const [copiedExecText, setCopiedExecText] = useState(false);
  const [execSummaryFeedback, setExecSummaryFeedback] = useState<{
    ok: boolean;
    message: string;
    text?: string;
  } | null>(null);

  const pdpaSummary = useMemo(() => {
    const activeIds = new Set(activeStudents.map((s) => s.id));
    let consented = 0;
    let declined = 0;
    for (const c of pdpaConsents) {
      if (!activeIds.has(c.studentId)) continue;
      if (c.consentStatus === 'consented') consented += 1;
      else if (c.consentStatus === 'declined') declined += 1;
    }
    const total = activeStudents.length;
    const pending = Math.max(0, total - consented - declined);
    const rate = total > 0 ? Math.round((consented / total) * 100) : 0;
    return { total, consented, declined, pending, rate };
  }, [activeStudents, pdpaConsents]);

  const isCurrentSemesterArchived = Boolean(
    semesterCode && archivedSemesters.includes(semesterCode)
  );

  const activeWeekNum = availableWeeks.some((w) => w.weekNumber === selectedWeek)
    ? selectedWeek
    : latestWeek;

  // Live Today KPI Calculation (computed live from students + dayRecords)
  const liveTodayStats = useMemo(() => {
    const total = activeStudents.length;
    const recMap = new Map<string, AttendanceRecord>();
    for (const r of dayRecords) {
      recMap.set(r.studentId, r);
    }
    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;

    for (const s of activeStudents) {
      const rec = recMap.get(s.id);
      const st = rec ? rec.status : 'present';
      if (st === 'present') present += 1;
      else if (st === 'late') late += 1;
      else if (st === 'leave') leave += 1;
      else if (st === 'absent') absent += 1;
    }

    const rate = total > 0 ? (((present + late) / total) * 100).toFixed(1) : '100.0';
    return { total, present, late, leave, absent, rate };
  }, [activeStudents, dayRecords]);

  // Submitted rooms progress tracker
  const submissionProgress = useMemo(() => {
    const submittedSet = new Set(selectedDayMeta?.submittedRooms || []);
    const submittedCount = classrooms.filter((r) => submittedSet.has(r)).length;
    const totalRooms = classrooms.length;
    const percent = totalRooms > 0 ? Math.round((submittedCount / totalRooms) * 100) : 0;
    return {
      submittedSet,
      submittedCount,
      totalRooms,
      percent,
    };
  }, [selectedDayMeta, classrooms]);

  // At-Risk Student Tracker (cumulative absent / late / leave across semester)
  const atRiskStudents = useMemo(() => {
    const statsMap = new Map<
      string,
      { absent: number; late: number; leave: number; todayStatus?: AttendanceRecord['status'] }
    >();

    for (const rec of allRecords) {
      const curr = statsMap.get(rec.studentId) || { absent: 0, late: 0, leave: 0 };
      if (rec.status === 'absent') curr.absent += 1;
      else if (rec.status === 'late') curr.late += 1;
      else if (rec.status === 'leave') curr.leave += 1;
      if (rec.dateKey === selectedDate) {
        curr.todayStatus = rec.status;
      }
      statsMap.set(rec.studentId, curr);
    }

    const rows = activeStudents
      .map((student) => {
        const st = statsMap.get(student.id) || { absent: 0, late: 0, leave: 0 };
        const score = st.absent * 3 + st.late * 1.5 + st.leave * 0.5;
        return {
          student,
          absent: st.absent,
          late: st.late,
          leave: st.leave,
          todayStatus: st.todayStatus,
          score,
        };
      })
      .filter((item) => {
        if (riskFilter === 'absent') return item.absent >= 2;
        if (riskFilter === 'late') return item.late >= 2;
        if (riskFilter === 'today') {
          return item.todayStatus === 'absent' || item.todayStatus === 'late';
        }
        return item.absent >= 1 || item.late >= 2;
      })
      .sort((a, b) => b.score - a.score || b.absent - a.absent || b.late - a.late);

    return rows;
  }, [activeStudents, allRecords, selectedDate, riskFilter]);

  // Weekly Chart Data (Mon-Fri for selected week)
  const weeklyChartData = useMemo(() => {
    return sortedDays
      .filter((d) => d.weekNumber === activeWeekNum)
      .map((d) => ({
        name: d.dayLabel,
        dateKey: d.dateKey,
        มาเรียนปกติ: d.presentCount,
        มาสาย: d.lateCount,
        ลากิจลาป่วย: d.leaveCount,
        ขาดเรียน: d.absentCount,
        อัตราเข้าเรียน:
          d.totalStudents > 0
            ? Number((((d.presentCount + d.lateCount) / d.totalStudents) * 100).toFixed(1))
            : 100,
      }));
  }, [sortedDays, activeWeekNum]);

  // Classroom Breakdown Chart for Selected Date
  const classroomChartData = useMemo(() => {
    const recMap = new Map<string, AttendanceRecord>();
    for (const r of dayRecords) {
      recMap.set(r.studentId, r);
    }

    return classrooms.map((room) => {
      const roomStudents = activeStudents.filter((s) => s.classroom === room);
      let present = 0;
      let late = 0;
      let leave = 0;
      let absent = 0;

      for (const s of roomStudents) {
        const st = recMap.get(s.id)?.status || 'present';
        if (st === 'present') present += 1;
        else if (st === 'late') late += 1;
        else if (st === 'leave') leave += 1;
        else if (st === 'absent') absent += 1;
      }

      return {
        room,
        total: roomStudents.length,
        มาเรียนปกติ: present,
        มาสาย: late,
        ลา: leave,
        ขาดเรียน: absent,
        rate:
          roomStudents.length > 0
            ? Number((((present + late) / roomStudents.length) * 100).toFixed(1))
            : 100,
      };
    });
  }, [activeStudents, dayRecords, classrooms]);

  // 1-Semester Historical Trend Data (weekly averages across 20 weeks or daily points)
  const semesterTrendData = useMemo(() => {
    if (semesterRange === 'week') {
      return sortedDays.slice(-5).map((d) => ({
        label: d.dayLabel,
        rate:
          d.totalStudents > 0
            ? Number((((d.presentCount + d.lateCount) / d.totalStudents) * 100).toFixed(1))
            : 100,
        absent: d.absentCount,
        present: d.presentCount,
      }));
    }
    if (semesterRange === 'month') {
      return sortedDays.slice(-22).map((d) => ({
        label: formatThaiShortDate(d.dateKey),
        rate:
          d.totalStudents > 0
            ? Number((((d.presentCount + d.lateCount) / d.totalStudents) * 100).toFixed(1))
            : 100,
        absent: d.absentCount,
        present: d.presentCount,
      }));
    }

    const weekMap = new Map<
      number,
      { label: string; totalPresent: number; totalLate: number; totalAbsent: number; totalCap: number }
    >();
    for (const d of sortedDays) {
      const curr = weekMap.get(d.weekNumber) || {
        label: `ส.${d.weekNumber}`,
        totalPresent: 0,
        totalLate: 0,
        totalAbsent: 0,
        totalCap: 0,
      };
      curr.totalPresent += d.presentCount;
      curr.totalLate += d.lateCount;
      curr.totalAbsent += d.absentCount;
      curr.totalCap += d.totalStudents;
      weekMap.set(d.weekNumber, curr);
    }

    return Array.from(weekMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => ({
        label: val.label,
        rate:
          val.totalCap > 0
            ? Number((((val.totalPresent + val.totalLate) / val.totalCap) * 100).toFixed(1))
            : 100,
        absent: val.totalAbsent,
        present: val.totalPresent,
      }));
  }, [sortedDays, semesterRange]);

  const semesterOverallStats = useMemo(() => {
    let totalCap = 0;
    let totalPresentAndLate = 0;
    let totalAbsent = 0;
    for (const d of sortedDays) {
      totalCap += d.totalStudents;
      totalPresentAndLate += d.presentCount + d.lateCount;
      totalAbsent += d.absentCount;
    }
    const avgRate = totalCap > 0 ? ((totalPresentAndLate / totalCap) * 100).toFixed(1) : '100.0';
    return {
      schoolDaysCount: sortedDays.length,
      avgRate,
      totalAbsent,
    };
  }, [sortedDays]);

  const handleHolidayAction = async (nextHoliday: boolean) => {
    if (!onToggleHoliday) return;
    setSavingHoliday(true);
    try {
      await onToggleHoliday(
        nextHoliday,
        holidayReasonInput.trim() || 'วันหยุดราชการ / งดกิจกรรมหน้าเสาธง'
      );
      if (!nextHoliday) {
        setHolidayReasonInput('');
      }
    } catch {
      setExecSummaryFeedback({
        ok: false,
        message: 'ไม่สามารถอัปเดตสถานะวันหยุดได้ กรุณาตรวจสอบสิทธิ์หรือลองใหม่อีกครั้ง',
      });
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleSendExecSummary = async () => {
    if (!onSendExecutiveSummary) return;
    setSendingExecSummary(true);
    setExecSummaryFeedback(null);
    setCopiedExecText(false);
    try {
      const res = await onSendExecutiveSummary();
      const copied = res.text ? await copyTextToClipboard(res.text) : false;
      setCopiedExecText(copied);
      setExecSummaryFeedback({
        ok: true,
        message: copied
          ? `คัดลอกสรุปยอดเข้าแถวประจำวันที่ ${formatThaiShortDate(selectedDate)} ลงคลิปบอร์ดแล้ว — พร้อมวางส่งในกลุ่ม LINE "${executiveLineGroupTitle || 'ผู้บริหาร/กิจการนักเรียน'}"`
          : `สร้างสรุปยอดเข้าแถวประจำวันที่ ${formatThaiShortDate(selectedDate)} แล้ว กรุณากดปุ่มคัดลอกด้านข้างเพื่อส่งทาง LINE`,
        text: res.text,
      });
    } catch {
      setExecSummaryFeedback({
        ok: false,
        message: 'เกิดข้อผิดพลาดระหว่างจัดเตรียมข้อความสรุป กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setSendingExecSummary(false);
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Mobile & Tablet Live Attendance Hero Graphic (< xl only) */}
      <DashboardHeroGraphic
        ratePercent={Number(liveTodayStats.rate)}
        present={liveTodayStats.present}
        late={liveTodayStats.late}
        leave={liveTodayStats.leave}
        absent={liveTodayStats.absent}
        total={liveTodayStats.total}
        submittedRooms={submissionProgress.submittedCount}
        totalRooms={submissionProgress.totalRooms}
      />

      {/* Executive Quick Summary Bar */}
      {(onSendExecutiveSummary || onExportStatisticalExcel) && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              รายงานสรุปภาพรวมประจำวันที่ {formatThaiDate(selectedDate)}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              คัดลอกสรุปยอดมาเรียนทั้งโรงเรียน หรือส่งออกสถิติภาพรวมโรงเรียนแบบไม่รวมข้อมูลติดต่อส่วนบุคคล (PDPA-Safe)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onExportStatisticalExcel && (
              <button
                type="button"
                disabled={exportingStatExcel}
                onClick={async () => {
                  setExportingStatExcel(true);
                  try {
                    await onExportStatisticalExcel();
                    setExecSummaryFeedback({
                      ok: true,
                      message: 'ส่งออกสมุดงานสถิติ Excel (ไม่รวมเบอร์ติดต่อ/LINE PII) เรียบร้อยแล้ว',
                    });
                  } catch (err) {
                    setExecSummaryFeedback({
                      ok: false,
                      message:
                        err instanceof Error ? err.message : 'ไม่สามารถส่งออกสมุดงานสถิติได้',
                    });
                  } finally {
                    setExportingStatExcel(false);
                  }
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {exportingStatExcel ? 'กำลังส่งออก...' : 'ส่งออกสถิติ Excel (ไม่รวม PII)'}
              </button>
            )}
            {onSendExecutiveSummary && (
              <button
                type="button"
                disabled={sendingExecSummary}
                onClick={handleSendExecSummary}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-4 h-4" />
                {sendingExecSummary ? 'กำลังจัดเตรียมข้อความ...' : 'คัดลอกสรุปส่ง LINE ผู้บริหาร'}
              </button>
            )}
          </div>
        </div>
      )}

      {execSummaryFeedback && (
        <div
          role="status"
          className={`rounded-2xl border p-4 text-xs sm:text-sm space-y-2.5 ${
            execSummaryFeedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-sky-200 bg-sky-50 text-sky-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{execSummaryFeedback.message}</span>
            <div className="flex items-center gap-2">
              {execSummaryFeedback.text && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!execSummaryFeedback.text) return;
                    const copied = await copyTextToClipboard(execSummaryFeedback.text);
                    setCopiedExecText(copied);
                    if (copied) {
                      window.setTimeout(() => setCopiedExecText(false), 2500);
                    }
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F3D5E] hover:bg-[#0c314c] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedExecText ? 'คัดลอกข้อความ LINE แล้ว ✓' : 'คัดลอกข้อความ LINE'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setExecSummaryFeedback(null)}
                className="text-xs font-medium hover:underline cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
          {execSummaryFeedback.text && (
            <pre className="whitespace-pre-wrap font-sans text-xs bg-white/90 border border-emerald-200/80 rounded-xl p-3 text-slate-800 leading-relaxed">
              {execSummaryFeedback.text}
            </pre>
          )}
        </div>
      )}
      {/* Holiday Banner & Optional Management Bar */}
      {(selectedDayMeta?.isHoliday || canManageHoliday) && (
        <div
          className={`rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
            selectedDayMeta?.isHoliday
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          <div className="flex items-start gap-3">
            <CalendarOff
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                selectedDayMeta?.isHoliday ? 'text-amber-700' : 'text-slate-500'
              }`}
            />
            <div>
              <p className="text-sm font-semibold">
                {selectedDayMeta?.isHoliday
                  ? `วันที่ ${formatThaiDate(selectedDate)} ถูกกำหนดเป็นวันหยุด / งดกิจกรรมหน้าเสาธง`
                  : `สถานะวันเปิดเรียน: ${formatThaiDate(selectedDate)}`}
              </p>
              <p className="text-xs opacity-80 mt-0.5">
                {selectedDayMeta?.isHoliday
                  ? `สาเหตุ: ${selectedDayMeta.holidayReason || 'วันหยุดราชการ'} · ไม่นำวันนี้ไปคำนวณในค่าเฉลี่ยวันเรียน`
                  : 'หากตรงกับวันหยุดนักขัตฤกษ์หรือวันงดเข้าแถว สามารถกดกำหนดเป็นวันหยุดเพื่อไม่ให้นับรวมในสถิติ'}
              </p>
            </div>
          </div>

          {canManageHoliday && onToggleHoliday && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!selectedDayMeta?.isHoliday ? (
                <>
                  <input
                    type="text"
                    value={holidayReasonInput}
                    maxLength={160}
                    onChange={(e) => setHolidayReasonInput(e.target.value)}
                    placeholder="ระบุเหตุผล (เช่น วันหยุดนักขัตฤกษ์)"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs w-56 focus:outline-none focus:border-[#0F3D5E]"
                  />
                  <button
                    type="button"
                    disabled={savingHoliday}
                    onClick={() => handleHolidayAction(true)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {savingHoliday ? 'กำลังบันทึก...' : 'กำหนดเป็นวันหยุด / งดเข้าแถว'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={savingHoliday}
                  onClick={() => handleHolidayAction(false)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {savingHoliday ? 'กำลังบันทึก...' : 'ยกเลิกวันหยุด (เปิดเรียนปกติ)'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Real-time Executive Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>อัตราการมาเรียนเรียลไทม์</span>
            <TrendingUp className="w-4 h-4 text-[#0F3D5E]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {liveTodayStats.rate}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            มาเรียน {liveTodayStats.present} · สาย {liveTodayStats.late} จาก {liveTodayStats.total} คน
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>ขาดเรียน / ลาวันนี้</span>
            <UserX className="w-4 h-4 text-red-700" />
          </div>
          <p className="mt-2 text-3xl font-bold text-red-700 font-mono tabular-nums">
            {liveTodayStats.absent}
            <span className="text-base font-normal text-slate-500 ml-2 font-sans">
              / ลา {liveTodayStats.leave}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">{formatThaiDate(selectedDate)}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>มาเรียนปกติวันนี้</span>
            <UserCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-3xl font-bold text-emerald-800 font-mono tabular-nums">
            {liveTodayStats.present}
            <span className="text-sm font-normal text-slate-500 ml-1.5 font-sans">
              / {liveTodayStats.total} คน
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500">อัปเดตสดจากหน้าเสาธง</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>เฉลี่ยสะสม 1 ภาคการศึกษา</span>
            <CalendarDays className="w-4 h-4 text-[#B48628]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-[#0F3D5E] font-mono tabular-nums">
            {semesterOverallStats.avgRate}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            บันทึกแล้ว {semesterOverallStats.schoolDaysCount} วันเรียน (20 สัปดาห์)
          </p>
        </div>
      </div>

      {/* PDPA Compliance & Semester Lock Status Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-900">
                สถานะความยินยอมข้อมูลส่วนบุคคลผู้ปกครอง (PDPA)
              </p>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-semibold tabular-nums">
                ยินยอมแล้ว {pdpaSummary.rate}%
              </span>
            </div>
            <p className="text-xs text-slate-600">
              ยินยอม <strong className="text-emerald-700">{pdpaSummary.consented}</strong> คน · รอเอกสาร{' '}
              <strong className="text-slate-700">{pdpaSummary.pending}</strong> คน · ไม่ยินยอม{' '}
              <strong className="text-rose-700">{pdpaSummary.declined}</strong> คน (จาก {pdpaSummary.total} คน)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {semesterCode && (
            <div
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                isCurrentSemesterArchived
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {isCurrentSemesterArchived ? (
                <Lock className="w-3.5 h-3.5 text-rose-700" />
              ) : (
                <Unlock className="w-3.5 h-3.5 text-emerald-700" />
              )}
              <span>
                ภาคเรียน {semesterCode}: {isCurrentSemesterArchived ? 'ปิดและล็อกถาวรแล้ว' : 'เปิดใช้งานปกติ'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Classroom Morning Roll-Call Submission Tracker */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              สถานะการส่งยอดเช็คชื่อหน้าเสาธงรายห้อง ({formatThaiShortDate(selectedDate)})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ติดตามแบบเรียลไทม์ว่าห้องเรียนใดกด &ldquo;ยืนยันส่งยอดห้อง&rdquo; เรียบร้อยแล้ว และห้องใดรอส่งยอด
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <svg
              viewBox="0 0 112 10"
              className="w-28 h-2.5 shrink-0"
              aria-label={`ส่งยอดแล้ว ${submissionProgress.percent}%`}
            >
              <rect x="0" y="0" width="112" height="10" rx="5" fill="#F1F5F9" />
              <rect
                x="0"
                y="0"
                width={Math.round((submissionProgress.percent / 100) * 112)}
                height="10"
                rx="5"
                fill="#059669"
              />
            </svg>
            <span className="text-xs font-bold font-mono tabular-nums text-[#0F3D5E]">
              {submissionProgress.submittedCount}/{submissionProgress.totalRooms} ห้อง ({submissionProgress.percent}%)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {classrooms.map((room) => {
            const done = submissionProgress.submittedSet.has(room);
            return (
              <div
                key={room}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                  done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span>ห้อง {room}</span>
                <span className="text-[11px] opacity-80">
                  {done ? '· ส่งแล้ว' : '· รอส่งยอด'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Weekly Executive Chart + Classroom Comparison */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                สรุปรายงานการเข้าเรียนรายสัปดาห์ (สำหรับผู้บริหาร)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                แสดงจำนวนนักเรียนรายวันแบ่งตามสถานะ มาเรียนปกติ มาสาย ลา และขาดเรียน
              </p>
            </div>
            <select
              value={activeWeekNum}
              onChange={(e) => setSelectedWeek(Number(e.target.value))}
              aria-label="เลือกสัปดาห์"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
            >
              {availableWeeks.map((w) => (
                <option key={w.weekNumber} value={w.weekNumber}>
                  {w.weekLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar dataKey="มาเรียนปกติ" stackId="a" fill="#15803D" radius={[0, 0, 0, 0]} />
                <Bar dataKey="มาสาย" stackId="a" fill="#D97706" />
                <Bar dataKey="ลากิจลาป่วย" stackId="a" fill="#0369A1" />
                <Bar dataKey="ขาดเรียน" stackId="a" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Classroom Live Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-slate-900">
              สถิติรายห้องเรียนแบบเรียลไทม์
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              เปรียบเทียบการเข้าแถวหน้าเสาธงประจำวันที่ {formatThaiShortDate(selectedDate)}
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classroomChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="room" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar dataKey="มาเรียนปกติ" stackId="r" fill="#0F3D5E" />
                <Bar dataKey="มาสาย" stackId="r" fill="#D97706" />
                <Bar dataKey="ลา" stackId="r" fill="#0369A1" />
                <Bar dataKey="ขาดเรียน" stackId="r" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 1-Semester Historical Trend Chart */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              แนวโน้มสถิติการมาเรียนย้อนหลัง (สูงสุด 1 ภาคการศึกษา)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ติดตามอัตราการเข้าแถวหน้าเสาธงตลอดภาคเรียนที่ 1/2569 โรงเรียนธรรมโฆสิต
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            {[
              { id: 'week', label: 'สัปดาห์ล่าสุด' },
              { id: 'month', label: '30 วันย้อนหลัง' },
              { id: 'semester', label: 'ทั้งภาคเรียน (20 สัปดาห์)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSemesterRange(tab.id as 'week' | 'month' | 'semester')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  semesterRange === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={semesterTrendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="attendanceRateFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F3D5E" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#0F3D5E" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis domain={[80, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
              <Tooltip
                formatter={(value) => [`${value}%`, 'อัตราการมาเรียน']}
                contentStyle={{
                  borderRadius: '12px',
                  borderColor: '#E2E8F0',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="rate"
                stroke="#0F3D5E"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#attendanceRateFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* At-Risk Student Tracker */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                ติดตามนักเรียนกลุ่มเสี่ยง (ขาดเรียน / มาสายสะสม)
              </h3>
              <p className="text-xs text-slate-500">
                รวบรวมสถิติสะสมตลอดภาคเรียนเพื่อช่วยฝ่ายกิจการนักเรียนและครูที่ปรึกษาดูแลช่วยเหลือได้ทันท่วงที
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            {[
              { id: 'all', label: 'ที่พบประวัติทั้งหมด' },
              { id: 'today', label: 'ขาด/สายวันนี้' },
              { id: 'absent', label: 'ขาด ≥ 2 ครั้ง' },
              { id: 'late', label: 'สาย ≥ 2 ครั้ง' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRiskFilter(tab.id as 'all' | 'absent' | 'late' | 'today')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  riskFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {atRiskStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            ยังไม่พบนักเรียนที่เข้าเกณฑ์กลุ่มเสี่ยงในตัวกรองที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left font-medium px-5 py-3">นักเรียน</th>
                  <th className="text-left font-medium px-3 py-3">ห้องเรียน</th>
                  <th className="text-left font-medium px-3 py-3">ผู้ปกครอง</th>
                  <th className="text-right font-medium px-3 py-3">ขาดสะสม</th>
                  <th className="text-right font-medium px-3 py-3">สายสะสม</th>
                  <th className="text-right font-medium px-3 py-3">ลาสะสม</th>
                  <th className="text-right font-medium px-5 py-3">ระดับการติดตาม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {atRiskStudents.slice(0, 15).map((item) => {
                  const highRisk = item.absent >= 3 || item.late >= 4;
                  return (
                    <tr key={item.student.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{item.student.fullName}</p>
                        <p className="text-xs text-slate-400 font-mono">{item.student.studentCode}</p>
                      </td>
                      <td className="px-3 py-3 text-slate-700 font-medium">
                        {item.student.classroom}
                      </td>
                      <td className="px-3 py-3 text-slate-600 text-xs">{item.student.parentName}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-red-700">
                        {item.absent}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                        {item.late}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-sky-800">
                        {item.leave}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold ${
                              highRisk
                                ? 'bg-red-50 border-red-200 text-red-800'
                                : 'bg-amber-50 border-amber-200 text-amber-800'
                            }`}
                          >
                            {highRisk ? 'ติดตามเร่งด่วน' : 'เฝ้าระวัง'}
                          </span>
                          {onSelectStudent && (
                            <button
                              type="button"
                              onClick={() => onSelectStudent(item.student)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#0F3D5E]" />
                              ดูประวัติรายบุคคล
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Classroom Summary Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">ตารางสรุปยอดนักเรียนรายห้อง</h3>
          <span className="text-xs text-slate-500 flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            ทั้งหมด {liveTodayStats.total} คน
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-5 py-3">ห้องเรียน</th>
                <th className="text-right font-medium px-3 py-3">ทั้งหมด</th>
                <th className="text-right font-medium px-3 py-3">มาเรียน</th>
                <th className="text-right font-medium px-3 py-3">สาย</th>
                <th className="text-right font-medium px-3 py-3">ลา</th>
                <th className="text-right font-medium px-3 py-3">ขาด</th>
                <th className="text-right font-medium px-5 py-3">ร้อยละ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classroomChartData.map((row) => (
                <tr key={row.room} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-medium text-slate-900">{row.room}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700">{row.total}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                    {row.มาเรียนปกติ}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-amber-700">{row.มาสาย}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-sky-700">{row.ลา}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-red-700 font-medium">
                    {row.ขาดเรียน}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 font-semibold">
                    {row.rate.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
