import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { Download, FileSpreadsheet, FileText, Printer, Table, Users } from 'lucide-react';
import {
  AttendanceDay,
  AttendanceRecord,
  ParentNotification,
  SCHOOL_LOCATION,
  SCHOOL_LOGO_URL,
  SCHOOL_NAME,
  Student,
} from '../types/attendance';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import { formatThaiMonthYear, formatThaiShortDate, getTodayDateKey } from '../utils/thaiDates';
import { ReportsPdfGraphic } from './MobileGraphics';
import { sanitizeSpreadsheetRows } from '../utils/sanitize';

interface MonthlyPdfReportViewProps {
  students: Student[];
  attendanceDays: AttendanceDay[];
  allDayRecords: AttendanceRecord[];
  notifications?: ParentNotification[];
  scopedClassrooms?: string[];
  classrooms?: string[];
  onLogExport?: (summary: string, targetLabel: string) => void;
}

export function MonthlyPdfReportView({
  students,
  attendanceDays,
  allDayRecords,
  scopedClassrooms,
  classrooms = [],
  onLogExport,
}: MonthlyPdfReportViewProps) {
  const reportRef = useRef<HTMLDivElement | null>(null);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const d of attendanceDays) {
      set.add(d.monthKey);
    }
    if (set.size === 0) {
      set.add(getTodayDateKey().slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [attendanceDays]);

  const availableRooms = useMemo(() => {
    const set = new Set<string>(classrooms);
    for (const s of students) {
      if (s.active && s.classroom) set.add(s.classroom);
    }
    const all = Array.from(set);
    if (scopedClassrooms) {
      return all.filter((r) => scopedClassrooms.includes(r));
    }
    return all;
  }, [classrooms, students, scopedClassrooms]);

  const [reportMode, setReportMode] = useState<'daily_summary' | 'per_student'>('daily_summary');
  const [fitOnePage, setFitOnePage] = useState<boolean>(true);
  const [selectedMonth, setSelectedMonth] = useState<string>(availableMonths[0] || '2026-11');
  const [selectedRoom, setSelectedRoom] = useState<string>(availableRooms[0] || 'ALL');
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeMonth = availableMonths.includes(selectedMonth)
    ? selectedMonth
    : availableMonths[0] || selectedMonth;

  const activeRoom =
    selectedRoom === 'ALL' || availableRooms.includes(selectedRoom)
      ? selectedRoom
      : availableRooms[0] || 'ALL';

  const scopedActiveStudents = useMemo(() => {
    return sortStudentsByClassAndNumber(
      students.filter(
        (s) => s.active && (!scopedClassrooms || scopedClassrooms.includes(s.classroom))
      )
    );
  }, [students, scopedClassrooms]);

  const monthDays = useMemo(() => {
    const rawDays = attendanceDays
      .filter((d) => d.monthKey === activeMonth && !d.isHoliday)
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    if (!scopedClassrooms) return rawDays;

    const scopedStudentIds = new Set(scopedActiveStudents.map((s) => s.id));
    const recByDate = new Map<string, AttendanceRecord[]>();
    for (const r of allDayRecords) {
      if (r.monthKey !== activeMonth) continue;
      if (!scopedClassrooms.includes(r.classroom) && !scopedStudentIds.has(r.studentId)) continue;
      const list = recByDate.get(r.dateKey) || [];
      list.push(r);
      recByDate.set(r.dateKey, list);
    }

    return rawDays.map((d) => {
      const dayRecs = recByDate.get(d.dateKey) || [];
      let lateCount = 0;
      let leaveCount = 0;
      let absentCount = 0;
      for (const r of dayRecs) {
        if (r.status === 'late') lateCount += 1;
        else if (r.status === 'leave') leaveCount += 1;
        else if (r.status === 'absent') absentCount += 1;
      }
      const totalStudents = scopedActiveStudents.length;
      const presentCount = Math.max(0, totalStudents - lateCount - leaveCount - absentCount);
      return {
        ...d,
        totalStudents,
        presentCount,
        lateCount,
        leaveCount,
        absentCount,
      };
    });
  }, [attendanceDays, activeMonth, scopedClassrooms, scopedActiveStudents, allDayRecords]);

  const monthSummary = useMemo(() => {
    let totalCap = 0;
    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;

    for (const d of monthDays) {
      totalCap += d.totalStudents;
      present += d.presentCount;
      late += d.lateCount;
      leave += d.leaveCount;
      absent += d.absentCount;
    }

    const avgRate = totalCap > 0 ? (((present + late) / totalCap) * 100).toFixed(2) : '100.00';

    return {
      schoolDays: monthDays.length,
      activeStudentsCount: scopedActiveStudents.length,
      present,
      late,
      leave,
      absent,
      avgRate,
    };
  }, [monthDays, scopedActiveStudents.length]);

  // Per-student monthly attendance ledger
  const perStudentRows = useMemo(() => {
    const validDayKeys = new Set(monthDays.map((d) => d.dateKey));
    const totalSchoolDays = monthDays.length;

    const targetStudents =
      activeRoom === 'ALL'
        ? scopedActiveStudents
        : scopedActiveStudents.filter((s) => s.classroom === activeRoom);

    const recByStudent = new Map<string, { late: number; leave: number; absent: number }>();
    for (const r of allDayRecords) {
      if (r.monthKey !== activeMonth || !validDayKeys.has(r.dateKey)) continue;
      const curr = recByStudent.get(r.studentId) || { late: 0, leave: 0, absent: 0 };
      if (r.status === 'late') curr.late += 1;
      else if (r.status === 'leave') curr.leave += 1;
      else if (r.status === 'absent') curr.absent += 1;
      recByStudent.set(r.studentId, curr);
    }

    return targetStudents.map((stu) => {
      const counts = recByStudent.get(stu.id) || { late: 0, leave: 0, absent: 0 };
      const present = Math.max(0, totalSchoolDays - counts.late - counts.leave - counts.absent);
      const rate =
        totalSchoolDays > 0
          ? (((present + counts.late) / totalSchoolDays) * 100).toFixed(1)
          : '100.0';
      return {
        student: stu,
        totalSchoolDays,
        present,
        late: counts.late,
        leave: counts.leave,
        absent: counts.absent,
        rate,
      };
    });
  }, [monthDays, scopedActiveStudents, activeRoom, allDayRecords, activeMonth]);

  const loadImageFromDataUrl = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('ไม่สามารถประมวลผลภาพเอกสาร A4 ได้'));
      img.src = src;
    });

  const handlePrintA4 = () => {
    const node = reportRef.current;
    if (!node || !fitOnePage) {
      window.print();
      return;
    }

    const styleObj = node.style as CSSStyleDeclaration & { zoom?: string };
    const prevZoom = styleObj.zoom || '';
    const prevWidth = node.style.width;
    const prevMaxWidth = node.style.maxWidth;
    const prevPadding = node.style.padding;

    // Printable A4 width at 96dpi with 10mm margins = ~718px; printable height = ~1046px
    node.style.width = '718px';
    node.style.maxWidth = '718px';
    node.style.padding = '0px';

    const contentHeight = node.scrollHeight;
    if (contentHeight > 1015) {
      const ratio = Math.max(0.4, Math.min(1, 1005 / contentHeight));
      styleObj.zoom = ratio.toFixed(4);
    }

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      styleObj.zoom = prevZoom;
      node.style.width = prevWidth;
      node.style.maxWidth = prevMaxWidth;
      node.style.padding = prevPadding;
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  const handleDownloadPdf = async () => {
    const node = reportRef.current;
    if (!node) return;
    setExporting(true);
    setExportNotice(null);

    const prevWidth = node.style.width;
    const prevMaxWidth = node.style.maxWidth;
    const prevMargin = node.style.margin;

    try {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready;
      }

      // Guarantee full A4 desktop width (794px = 210mm) regardless of preview/mobile screen width
      if (node.offsetWidth < 780) {
        node.style.width = '794px';
        node.style.maxWidth = '794px';
      }
      node.style.margin = '0px';
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const nodeRect = node.getBoundingClientRect();
      const avoidCssRanges = Array.from(
        node.querySelectorAll<HTMLElement>('tbody tr, [data-pdf-avoid-break]')
      ).map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          top: rect.top - nodeRect.top,
          bottom: rect.bottom - nodeRect.top,
        };
      });

      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        width: node.offsetWidth,
        height: node.offsetHeight,
        backgroundColor: '#FFFFFF',
        cacheBust: true,
        style: {
          margin: '0',
        },
      });

      const img = await loadImageFromDataUrl(dataUrl);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210mm (A4)
      const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297mm (A4)
      const marginMm = 10;
      const pxPerMm = img.width / pageWidthMm;
      const renderedHeightMm = img.height / pxPerMm;

      if (fitOnePage) {
        if (renderedHeightMm <= pageHeightMm) {
          pdf.addImage(dataUrl, 'PNG', 0, 0, pageWidthMm, renderedHeightMm);
        } else {
          const targetHeightMm = pageHeightMm - 4;
          const targetWidthMm = (img.width * targetHeightMm) / img.height;
          const offsetX = Math.max(0, (pageWidthMm - targetWidthMm) / 2);
          pdf.addImage(dataUrl, 'PNG', offsetX, 2, targetWidthMm, targetHeightMm);
        }
      } else {
        const scaleToImg = nodeRect.height > 0 ? img.height / nodeRect.height : pxPerMm;
        const avoidImgRanges = avoidCssRanges.map((r) => ({
          top: r.top * scaleToImg,
          bottom: r.bottom * scaleToImg,
        }));

        const singlePageMaxPx = Math.ceil(pageHeightMm * pxPerMm);

        if (img.height <= singlePageMaxPx) {
          pdf.addImage(dataUrl, 'PNG', 0, 0, pageWidthMm, renderedHeightMm);
        } else {
          let sourceY = 0;
          let pageIndex = 0;

          while (sourceY < img.height - 2) {
            const isFirstPage = pageIndex === 0;
            const destYMm = isFirstPage ? 0 : marginMm;
            const maxSliceMm = isFirstPage
              ? pageHeightMm - marginMm
              : pageHeightMm - marginMm * 2;
            const maxSlicePx = Math.floor(maxSliceMm * pxPerMm);
            const idealCutPx = Math.min(img.height, sourceY + maxSlicePx);
            let cutPx = idealCutPx;

            if (cutPx < img.height) {
              const straddling = avoidImgRanges.find(
                (r) => r.top < idealCutPx && r.bottom > idealCutPx && r.top > sourceY + 40
              );
              if (straddling) {
                cutPx = Math.floor(straddling.top) - 2;
              }
            }

            if (cutPx <= sourceY) {
              cutPx = idealCutPx;
            }

            const sliceHeightPx = Math.max(1, cutPx - sourceY);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = img.width;
            sliceCanvas.height = sliceHeightPx;
            const ctx = sliceCanvas.getContext('2d');
            if (!ctx) {
              throw new Error('ไม่สามารถสร้างแคนวาสสำหรับตัดหน้า A4 ได้');
            }
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            ctx.drawImage(
              img,
              0,
              sourceY,
              img.width,
              sliceHeightPx,
              0,
              0,
              img.width,
              sliceHeightPx
            );

            if (!isFirstPage) {
              pdf.addPage('a4', 'portrait');
            }

            const sliceDataUrl = sliceCanvas.toDataURL('image/png');
            const sliceHeightMm = sliceHeightPx / pxPerMm;
            pdf.addImage(sliceDataUrl, 'PNG', 0, destYMm, pageWidthMm, sliceHeightMm);

            sourceY = cutPx;
            pageIndex += 1;
          }
        }
      }

      const suffix =
        reportMode === 'per_student'
          ? `_รายบุคคล_${activeRoom === 'ALL' ? 'ทุกห้อง' : activeRoom}`
          : '';
      const fileName = `รายงานเช็คชื่อหน้าเสาธง_โรงเรียนธรรมโฆสิต_${activeMonth}${suffix}_A4.pdf`;
      pdf.save(fileName);
      onLogExport?.(
        `ส่งออกรายงานสรุปประจำเดือน PDF (${reportMode === 'per_student' ? 'รายบุคคล' : 'รายวัน'}) เดือน ${activeMonth}`,
        fileName
      );
      setExportNotice({
        type: 'success',
        text: fitOnePage
          ? 'สร้างและดาวน์โหลดรายงาน PDF ขนาด A4 (จัดข้อมูลทั้งหมดพอดี 1 หน้า) เรียบร้อยแล้ว'
          : 'สร้างและดาวน์โหลดรายงาน PDF ขนาด A4 แบบแบ่งหน้าอัตโนมัติเรียบร้อยแล้ว',
      });
    } catch (err) {
      setExportNotice({
        type: 'error',
        text:
          err instanceof Error
            ? `ไม่สามารถสร้างไฟล์ PDF ได้ (${err.message}) — แนะนำกดปุ่ม "พิมพ์ (A4)" แล้วเลือก Save as PDF แทนได้ทันที`
            : 'ไม่สามารถสร้างไฟล์ PDF ได้ — แนะนำกดปุ่ม "พิมพ์ (A4)" แล้วเลือก Save as PDF',
      });
    } finally {
      node.style.width = prevWidth;
      node.style.maxWidth = prevMaxWidth;
      node.style.margin = prevMargin;
      setExporting(false);
    }
  };

  const handleDownloadExcel = () => {
    setExportNotice(null);
    try {
      const workbook = XLSX.utils.book_new();
      if (reportMode === 'per_student') {
        const sheetRows = perStudentRows.map((row) => ({
          รหัสนักเรียน: row.student.studentCode,
          'ชื่อ-นามสกุล': row.student.fullName,
          ห้องเรียน: row.student.classroom,
          เลขที่: row.student.numberInRoom,
          วันเปิดเรียนทั้งหมด: row.totalSchoolDays,
          มาเรียนปกติ: row.present,
          มาสาย: row.late,
          'ลากิจ/ลาป่วย': row.leave,
          ขาดเรียน: row.absent,
          'ร้อยละการมาเรียน (%)': Number(row.rate),
        }));
        const ws = XLSX.utils.json_to_sheet(sanitizeSpreadsheetRows(sheetRows));
        ws['!cols'] = [
          { wch: 14 },
          { wch: 28 },
          { wch: 12 },
          { wch: 8 },
          { wch: 18 },
          { wch: 14 },
          { wch: 10 },
          { wch: 14 },
          { wch: 12 },
          { wch: 20 },
        ];
        XLSX.utils.book_append_sheet(workbook, ws, 'สถิติรายบุคคล');
        const fileName = `สถิติรายบุคคล_${activeMonth}_${activeRoom === 'ALL' ? 'ทุกห้อง' : activeRoom}.xlsx`;
        XLSX.writeFile(workbook, fileName);
        onLogExport?.(
          `ส่งออกไฟล์ Excel รายบุคคล เดือน ${activeMonth} (${activeRoom === 'ALL' ? 'ทุกห้อง' : activeRoom})`,
          fileName
        );
      } else {
        const sheetRows = monthDays.map((d) => ({
          วันที่: formatThaiShortDate(d.dateKey),
          รหัสวันที่: d.dateKey,
          สัปดาห์: d.weekLabel,
          นักเรียนทั้งหมด: d.totalStudents,
          มาเรียนปกติ: d.presentCount,
          มาสาย: d.lateCount,
          'ลากิจ/ลาป่วย': d.leaveCount,
          ขาดเรียน: d.absentCount,
          'ร้อยละการมาเรียน (%)':
            d.totalStudents > 0
              ? Number((((d.presentCount + d.lateCount) / d.totalStudents) * 100).toFixed(1))
              : 100,
        }));
        const ws = XLSX.utils.json_to_sheet(sanitizeSpreadsheetRows(sheetRows));
        ws['!cols'] = [
          { wch: 18 },
          { wch: 14 },
          { wch: 16 },
          { wch: 16 },
          { wch: 14 },
          { wch: 10 },
          { wch: 14 },
          { wch: 12 },
          { wch: 20 },
        ];
        XLSX.utils.book_append_sheet(workbook, ws, 'สรุปรายวัน');
        const fileName = `สรุปรายวัน_โรงเรียนธรรมโฆสิต_${activeMonth}.xlsx`;
        XLSX.writeFile(workbook, fileName);
        onLogExport?.(
          `ส่งออกไฟล์ Excel สรุปยอดมาเรียนรายวัน เดือน ${activeMonth}`,
          fileName
        );
      }
      setExportNotice({
        type: 'success',
        text: 'สร้างและดาวน์โหลดไฟล์ Excel (.xlsx) เรียบร้อยแล้ว',
      });
    } catch (err) {
      setExportNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถส่งออกไฟล์ Excel ได้',
      });
    }
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <ReportsPdfGraphic
        monthLabel={formatThaiMonthYear(activeMonth)}
        schoolDays={monthSummary.schoolDays}
        avgRate={monthSummary.avgRate}
      />

      {/* Controls Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              ส่งออกรายงานสรุปประจำเดือน (PDF &amp; Excel)
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              เอกสารสรุปสถิติการเข้าแถวหน้าเสาธงรายวันและรายบุคคล (ประกอบ ปพ.5) สำหรับเก็บเป็นหลักฐานราชการ
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setReportMode('daily_summary')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                reportMode === 'daily_summary'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              สรุปรายวันทั้งเดือน
            </button>
            <button
              type="button"
              onClick={() => setReportMode('per_student')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                reportMode === 'per_student'
                  ? 'bg-[#0F3D5E] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              สรุปรายบุคคลแยกห้อง (ปพ.5)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="เลือกเดือน"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatThaiMonthYear(m)}
                </option>
              ))}
            </select>

            {reportMode === 'per_student' && (
              <select
                value={activeRoom}
                onChange={(e) => setSelectedRoom(e.target.value)}
                aria-label="เลือกห้องเรียน"
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
              >
                <option value="ALL">
                  {scopedClassrooms ? 'ทุกห้องที่รับผิดชอบ' : 'ทุกห้องเรียนทั้งโรงเรียน'}
                </option>
                {availableRooms.map((room) => (
                  <option key={room} value={room}>
                    ห้อง {room}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={fitOnePage}
                onChange={(e) => setFitOnePage(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#0F3D5E] rounded cursor-pointer"
              />
              <FileText className="w-3.5 h-3.5 text-[#0F3D5E]" />
              จัดข้อมูลทั้งหมดพอดี 1 หน้า A4
            </label>

            <button
              type="button"
              disabled={monthDays.length === 0}
              onClick={handleDownloadExcel}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ดาวน์โหลด Excel (.xlsx)
            </button>

            <button
              type="button"
              onClick={handlePrintA4}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              พิมพ์ (A4)
            </button>

            <button
              type="button"
              disabled={exporting || monthDays.length === 0}
              onClick={handleDownloadPdf}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'กำลังสร้าง PDF (A4)...' : 'ดาวน์โหลด PDF (A4)'}
            </button>
          </div>
        </div>

        {exportNotice && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-3 ${
              exportNotice.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span>{exportNotice.text}</span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              className="font-semibold hover:underline cursor-pointer shrink-0"
            >
              ปิด
            </button>
          </div>
        )}
      </div>

      {/* Printable A4 Official Thai School Report Preview */}
      <div className="pb-4 print:pb-0">
        <div
          ref={reportRef}
          className="mx-auto w-full max-w-[794px] bg-white border border-slate-200 rounded-sm shadow-sm p-5 sm:p-[10mm] text-slate-900 print:w-full print:max-w-none print:border-0 print:rounded-none print:shadow-none print:p-0 print:m-0"
        >
          {/* Official Header */}
          <div className="flex items-start justify-between gap-3 pb-4 border-b-2 border-[#0F3D5E]">
            <div className="flex items-center gap-3">
              <img
                src={SCHOOL_LOGO_URL}
                alt="ตราโรงเรียนธรรมโฆสิต"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-contain bg-white shrink-0"
              />
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                  {reportMode === 'per_student'
                    ? 'รายงานสรุปสถิติการมาเรียนรายบุคคลประจำเดือน'
                    : 'รายงานสรุปสถิติการมาเรียนหน้าเสาธงประจำเดือน'}
                </h1>
                <p className="text-xs sm:text-sm font-semibold text-[#0F3D5E] mt-0.5">
                  {SCHOOL_NAME} · {SCHOOL_LOCATION}
                </p>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                  ประจำเดือน {formatThaiMonthYear(activeMonth)} · ภาคเรียนที่ 1 ปีการศึกษา 2569
                  {reportMode === 'per_student' && activeRoom !== 'ALL'
                    ? ` · ห้องเรียน ${activeRoom}`
                    : scopedClassrooms && scopedClassrooms.length > 0
                      ? ` · เฉพาะห้อง ${scopedClassrooms.join(', ')}`
                      : ''}
                </p>
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-500 shrink-0">
              <p>งานกิจการนักเรียน</p>
              <p className="font-mono tabular-nums mt-0.5">รหัสเอกสาร: DMK-{activeMonth}</p>
            </div>
          </div>

          {/* Monthly KPI Summary */}
          <div
            data-pdf-avoid-break
            className="print-avoid-break grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-2.5 my-4"
          >
            <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
              <p className="text-[11px] text-slate-500">วันเปิดเรียนในเดือนนี้</p>
              <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
                {monthSummary.schoolDays} วัน
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
              <p className="text-[11px] text-slate-500">อัตราการมาเรียนเฉลี่ย</p>
              <p className="text-lg font-bold text-emerald-800 font-mono tabular-nums mt-0.5">
                {monthSummary.avgRate}%
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
              <p className="text-[11px] text-slate-500">ยอดขาดเรียนสะสม</p>
              <p className="text-lg font-bold text-red-700 font-mono tabular-nums mt-0.5">
                {monthSummary.absent} ครั้ง
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/60">
              <p className="text-[11px] text-slate-500">มาสาย / ลาสะสม</p>
              <p className="text-lg font-bold text-[#0F3D5E] font-mono tabular-nums mt-0.5">
                {monthSummary.late} / {monthSummary.leave} ครั้ง
              </p>
            </div>
          </div>

          {/* Report Table */}
          {monthDays.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl">
              <FileSpreadsheet className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm text-slate-600">ไม่มีข้อมูลการเช็คชื่อในเดือนที่เลือก</p>
            </div>
          ) : reportMode === 'daily_summary' ? (
            <div className="border border-slate-200 rounded-xl overflow-x-auto print:overflow-visible">
              <table className="w-full text-[11px] sm:text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="text-left font-semibold px-2.5 py-1.5">วันที่</th>
                    <th className="text-left font-semibold px-2 py-1.5">สัปดาห์</th>
                    <th className="text-right font-semibold px-2 py-1.5">นักเรียนทั้งหมด</th>
                    <th className="text-right font-semibold px-2 py-1.5">มาเรียนปกติ</th>
                    <th className="text-right font-semibold px-2 py-1.5">มาสาย</th>
                    <th className="text-right font-semibold px-2 py-1.5">ลา</th>
                    <th className="text-right font-semibold px-2 py-1.5">ขาดเรียน</th>
                    <th className="text-right font-semibold px-2.5 py-1.5">ร้อยละ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthDays.map((d) => {
                    const rate =
                      d.totalStudents > 0
                        ? (((d.presentCount + d.lateCount) / d.totalStudents) * 100).toFixed(1)
                        : '100.0';
                    return (
                      <tr key={d.dateKey}>
                        <td className="px-2.5 py-1.5 font-medium whitespace-nowrap">
                          {formatThaiShortDate(d.dateKey)}
                        </td>
                        <td className="px-2 py-1.5 text-slate-600">{d.weekLabel}</td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                          {d.totalStudents}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-emerald-800">
                          {d.presentCount}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-amber-700">
                          {d.lateCount}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-sky-800">
                          {d.leaveCount}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-red-700">
                          {d.absentCount}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-semibold">
                          {rate}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-x-auto print:overflow-visible">
              <table className="w-full text-[11px] sm:text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="text-center font-semibold px-2 py-1.5">เลขที่</th>
                    <th className="text-left font-semibold px-2 py-1.5">รหัส</th>
                    <th className="text-left font-semibold px-2 py-1.5">ชื่อ - นามสกุล</th>
                    <th className="text-left font-semibold px-2 py-1.5">ห้อง</th>
                    <th className="text-right font-semibold px-2 py-1.5">มาปกติ</th>
                    <th className="text-right font-semibold px-2 py-1.5">สาย</th>
                    <th className="text-right font-semibold px-2 py-1.5">ลา</th>
                    <th className="text-right font-semibold px-2 py-1.5">ขาด</th>
                    <th className="text-right font-semibold px-2.5 py-1.5">ร้อยละ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {perStudentRows.map((row) => (
                    <tr key={row.student.id}>
                      <td className="px-2 py-1.5 text-center font-mono tabular-nums text-slate-600">
                        {row.student.numberInRoom}
                      </td>
                      <td className="px-2 py-1.5 font-mono tabular-nums text-slate-500">
                        {row.student.studentCode}
                      </td>
                      <td className="px-2 py-1.5 font-medium text-slate-900">
                        {row.student.fullName}
                      </td>
                      <td className="px-2 py-1.5 text-slate-600 whitespace-nowrap">
                        {row.student.classroom}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-emerald-800">
                        {row.present}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-amber-700">
                        {row.late}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-sky-800">
                        {row.leave}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-red-700 font-semibold">
                        {row.absent}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-semibold">
                        {row.rate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Official Signature Blocks */}
          <div
            data-pdf-avoid-break
            className="print-avoid-break grid grid-cols-3 gap-4 mt-7 pt-4 text-center text-[11px] text-slate-700"
          >
            <div>
              <div className="h-8 border-b border-dotted border-slate-400 mx-3" />
              <p className="mt-1.5 font-medium">(..................................................)</p>
              <p className="text-slate-500 mt-0.5">ครูเวรประจำวัน / ผู้จัดทำรายงาน</p>
            </div>
            <div>
              <div className="h-8 border-b border-dotted border-slate-400 mx-3" />
              <p className="mt-1.5 font-medium">(..................................................)</p>
              <p className="text-slate-500 mt-0.5">หัวหน้างานกิจการนักเรียน</p>
            </div>
            <div>
              <div className="h-8 border-b border-dotted border-slate-400 mx-3" />
              <p className="mt-1.5 font-medium">(..................................................)</p>
              <p className="text-slate-500 mt-0.5">ผู้อำนวยการ{SCHOOL_NAME}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
