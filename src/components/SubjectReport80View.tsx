import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import {
  ClassAttendanceRecord,
  ClassAttendanceSession,
  SCHOOL_LOCATION,
  SCHOOL_LOGO_URL,
  SCHOOL_NAME,
  Student,
  SubjectEntity,
  TimetableSlot,
} from '../types/attendance';
import { getSlotEnrolledStudents } from '../services/classroomAttendanceService';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import { Subject80Graphic } from './MobileGraphics';
import { sanitizeSpreadsheetRows } from '../utils/sanitize';

interface SubjectReport80ViewProps {
  students: Student[];
  classrooms: string[];
  subjects: SubjectEntity[];
  timetableSlots: TimetableSlot[];
  sessions: ClassAttendanceSession[];
  classRecords: ClassAttendanceRecord[];
  scopedClassrooms?: string[];
  teacherUid?: string;
  teacherName?: string;
  isSubjectTeacher?: boolean;
  assignedSubjectIds?: string[];
  semesterCode: string;
  onLogExport?: (summary: string, targetLabel: string) => void;
}

type RiskTierFilter = 'ALL' | 'safe' | 'watch' | 'critical';

interface StudentSubjectStatRow {
  student: Student;
  totalSessions: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  attended: number;
  rateNum: number;
  rateLabel: string;
  tier: 'safe' | 'watch' | 'critical';
}

function getTierMeta(tier: 'safe' | 'watch' | 'critical') {
  if (tier === 'critical') {
    return {
      label: 'เสี่ยง มส. (<80%)',
      shortLabel: 'เสี่ยง มส.',
      badgeClass: 'bg-red-50 border-red-200 text-red-800',
    };
  }
  if (tier === 'watch') {
    return {
      label: 'เฝ้าระวัง (80–84.9%)',
      shortLabel: 'เฝ้าระวัง',
      badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
    };
  }
  return {
    label: 'ผ่านเกณฑ์ (≥85%)',
    shortLabel: 'ปกติ',
    badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  };
}

export function SubjectReport80View({
  students,
  classrooms,
  subjects,
  timetableSlots,
  sessions,
  classRecords,
  scopedClassrooms,
  teacherUid,
  teacherName,
  isSubjectTeacher = false,
  assignedSubjectIds,
  semesterCode,
  onLogExport,
}: SubjectReport80ViewProps) {
  const reportRef = useRef<HTMLDivElement | null>(null);

  const [onlyMySubjects, setOnlyMySubjects] = useState(isSubjectTeacher);
  const effectiveOnlyMySubjects = isSubjectTeacher || onlyMySubjects;
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<RiskTierFilter>('ALL');
  const [fitOnePage, setFitOnePage] = useState<boolean>(true);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const explicitAssignedSet = useMemo(
    () => new Set(assignedSubjectIds || []),
    [assignedSubjectIds]
  );
  const hasExplicitAssigned = isSubjectTeacher && explicitAssignedSet.size > 0;

  const taughtSlotIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of timetableSlots) {
      if (
        (teacherUid && s.teacherUid === teacherUid) ||
        (teacherName && s.teacherName.trim() === teacherName.trim())
      ) {
        set.add(s.id);
      }
    }
    return set;
  }, [timetableSlots, teacherUid, teacherName]);

  const taughtSubjectIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of timetableSlots) {
      if (taughtSlotIds.has(s.id)) set.add(s.subjectId);
    }
    return set;
  }, [timetableSlots, taughtSlotIds]);

  const availableSubjects = useMemo(() => {
    const list = subjects.filter((s) => s.active);
    if (isSubjectTeacher) {
      if (hasExplicitAssigned) {
        return list.filter((s) => explicitAssignedSet.has(s.id));
      }
      return list.filter((s) => taughtSubjectIds.has(s.id));
    }
    if (effectiveOnlyMySubjects && taughtSubjectIds.size > 0) {
      return list.filter((s) => taughtSubjectIds.has(s.id));
    }
    if (scopedClassrooms) {
      const roomSubjectIds = new Set(
        timetableSlots
          .filter((sl) => scopedClassrooms.includes(sl.classroom))
          .map((sl) => sl.subjectId)
      );
      if (roomSubjectIds.size > 0) {
        return list.filter((s) => roomSubjectIds.has(s.id));
      }
    }
    return list;
  }, [
    subjects,
    isSubjectTeacher,
    hasExplicitAssigned,
    explicitAssignedSet,
    effectiveOnlyMySubjects,
    taughtSubjectIds,
    scopedClassrooms,
    timetableSlots,
  ]);

  const activeSubject = useMemo(() => {
    if (availableSubjects.some((s) => s.id === selectedSubjectId)) {
      return availableSubjects.find((s) => s.id === selectedSubjectId) || null;
    }
    if (isSubjectTeacher) {
      return availableSubjects[0] || null;
    }
    return availableSubjects[0] || subjects[0] || null;
  }, [availableSubjects, selectedSubjectId, subjects, isSubjectTeacher]);

  const availableRoomsForSubject = useMemo(() => {
    if (!activeSubject) return classrooms;
    const roomSet = new Set<string>();
    for (const sl of timetableSlots) {
      if (sl.subjectId === activeSubject.id && sl.active) {
        if (
          effectiveOnlyMySubjects &&
          !hasExplicitAssigned &&
          taughtSlotIds.size > 0 &&
          !taughtSlotIds.has(sl.id)
        ) {
          continue;
        }
        if (scopedClassrooms && !scopedClassrooms.includes(sl.classroom)) continue;
        roomSet.add(sl.classroom);
      }
    }
    for (const sess of sessions) {
      if (sess.subjectId === activeSubject.id) {
        if (scopedClassrooms && !scopedClassrooms.includes(sess.classroom)) continue;
        roomSet.add(sess.classroom);
      }
    }
    if (roomSet.size === 0) return classrooms;
    return Array.from(roomSet).sort((a, b) => a.localeCompare(b, 'th'));
  }, [
    activeSubject,
    classrooms,
    timetableSlots,
    sessions,
    effectiveOnlyMySubjects,
    hasExplicitAssigned,
    taughtSlotIds,
    scopedClassrooms,
  ]);

  const activeRoom =
    selectedRoom === 'ALL' || availableRoomsForSubject.includes(selectedRoom)
      ? selectedRoom
      : availableRoomsForSubject[0] || 'ALL';

  const slotById = useMemo(() => {
    const map = new Map<string, TimetableSlot>();
    for (const s of timetableSlots) map.set(s.id, s);
    return map;
  }, [timetableSlots]);

  // Effective (non-cancelled) sessions for selected subject & room
  const effectiveSessions = useMemo(() => {
    if (!activeSubject) return [];
    return sessions
      .filter((sess) => {
        if (sess.isCancelled) return false;
        if (sess.subjectId !== activeSubject.id) return false;
        if (scopedClassrooms && !scopedClassrooms.includes(sess.classroom)) return false;
        if (activeRoom !== 'ALL' && sess.classroom !== activeRoom) return false;
        return true;
      })
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [activeSubject, sessions, scopedClassrooms, activeRoom]);

  const cancelledSessionsCount = useMemo(() => {
    if (!activeSubject) return 0;
    return sessions.filter((sess) => {
      if (!sess.isCancelled || sess.subjectId !== activeSubject.id) return false;
      if (scopedClassrooms && !scopedClassrooms.includes(sess.classroom)) return false;
      if (activeRoom !== 'ALL' && sess.classroom !== activeRoom) return false;
      return true;
    }).length;
  }, [activeSubject, sessions, scopedClassrooms, activeRoom]);

  const recordBySessionAndStudent = useMemo(() => {
    const map = new Map<string, ClassAttendanceRecord>();
    for (const r of classRecords) {
      map.set(`${r.sessionId}_${r.studentId}`, r);
    }
    return map;
  }, [classRecords]);

  // Determine enrolled students for this subject + room scope
  const targetStudents = useMemo(() => {
    const activeStu = sortStudentsByClassAndNumber(
      students.filter(
        (s) => s.active && (!scopedClassrooms || scopedClassrooms.includes(s.classroom))
      )
    );
    if (!activeSubject) return [];

    const matchingSlots = timetableSlots.filter(
      (sl) =>
        sl.subjectId === activeSubject.id &&
        sl.active &&
        (activeRoom === 'ALL' || sl.classroom === activeRoom)
    );

    if (matchingSlots.length > 0) {
      const enrolledIdSet = new Set<string>();
      for (const sl of matchingSlots) {
        for (const s of getSlotEnrolledStudents(sl, activeStu)) {
          enrolledIdSet.add(s.id);
        }
      }
      if (enrolledIdSet.size > 0) {
        return activeStu.filter((s) => enrolledIdSet.has(s.id));
      }
    }

    if (activeRoom !== 'ALL') {
      return activeStu.filter((s) => s.classroom === activeRoom);
    }
    return activeStu;
  }, [students, scopedClassrooms, activeSubject, timetableSlots, activeRoom]);

  const allStudentRows = useMemo<StudentSubjectStatRow[]>(() => {
    return targetStudents.map((stu) => {
      let totalSessions = 0;
      let present = 0;
      let late = 0;
      let leave = 0;
      let absent = 0;

      for (const sess of effectiveSessions) {
        const slot = slotById.get(sess.slotId);
        const isEnrolled = slot
          ? getSlotEnrolledStudents(slot, [stu]).length > 0
          : sess.classroom === stu.classroom;
        if (!isEnrolled) continue;

        totalSessions += 1;
        const rec = recordBySessionAndStudent.get(`${sess.id}_${stu.id}`);
        const st = rec ? rec.status : 'present';
        if (st === 'present') present += 1;
        else if (st === 'late') late += 1;
        else if (st === 'leave') leave += 1;
        else if (st === 'absent') absent += 1;
      }

      const attended = present + late;
      const rateNum = totalSessions > 0 ? (attended / totalSessions) * 100 : 100;
      const tier: 'safe' | 'watch' | 'critical' =
        rateNum < 80 ? 'critical' : rateNum < 85 ? 'watch' : 'safe';

      return {
        student: stu,
        totalSessions,
        present,
        late,
        leave,
        absent,
        attended,
        rateNum,
        rateLabel: rateNum.toFixed(1),
        tier,
      };
    });
  }, [targetStudents, effectiveSessions, slotById, recordBySessionAndStudent]);

  const summary = useMemo(() => {
    let safe = 0;
    let watch = 0;
    let critical = 0;
    for (const r of allStudentRows) {
      if (r.tier === 'critical') critical += 1;
      else if (r.tier === 'watch') watch += 1;
      else safe += 1;
    }
    return {
      totalStudents: allStudentRows.length,
      effectiveSessionsCount: effectiveSessions.length,
      cancelledSessionsCount,
      safe,
      watch,
      critical,
    };
  }, [allStudentRows, effectiveSessions.length, cancelledSessionsCount]);

  const filteredRows = useMemo(() => {
    if (tierFilter === 'ALL') return allStudentRows;
    return allStudentRows.filter((r) => r.tier === tierFilter);
  }, [allStudentRows, tierFilter]);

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
    if (!node || !activeSubject) return;
    setExporting(true);
    setExportNotice(null);

    const prevWidth = node.style.width;
    const prevMaxWidth = node.style.maxWidth;
    const prevMargin = node.style.margin;

    try {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready;
      }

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
        style: { margin: '0' },
      });

      const img = await loadImageFromDataUrl(dataUrl);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pageWidthMm = pdf.internal.pageSize.getWidth();
      const pageHeightMm = pdf.internal.pageSize.getHeight();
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
              if (straddling) cutPx = Math.floor(straddling.top) - 2;
            }
            if (cutPx <= sourceY) cutPx = idealCutPx;

            const sliceHeightPx = Math.max(1, cutPx - sourceY);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = img.width;
            sliceCanvas.height = sliceHeightPx;
            const ctx = sliceCanvas.getContext('2d');
            if (!ctx) throw new Error('ไม่สามารถสร้างแคนวาสสำหรับตัดหน้า A4 ได้');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            ctx.drawImage(img, 0, sourceY, img.width, sliceHeightPx, 0, 0, img.width, sliceHeightPx);

            if (!isFirstPage) pdf.addPage('a4', 'portrait');
            const sliceDataUrl = sliceCanvas.toDataURL('image/png');
            pdf.addImage(sliceDataUrl, 'PNG', 0, destYMm, pageWidthMm, sliceHeightPx / pxPerMm);

            sourceY = cutPx;
            pageIndex += 1;
          }
        }
      }

      const fileName = `ปพ5_รายวิชา_${activeSubject.subjectCode}_${activeRoom === 'ALL' ? 'ทุกห้อง' : activeRoom}_${semesterCode}.pdf`;
      pdf.save(fileName);
      onLogExport?.(
        `ส่งออกรายงานเวลาเรียน ปพ.5 (PDF) วิชา ${activeSubject.subjectCode} (${activeRoom === 'ALL' ? 'ทุกห้อง' : activeRoom})`,
        fileName
      );
      setExportNotice({
        type: 'success',
        text: 'สร้างและดาวน์โหลดรายงานเวลาเรียน ปพ.5 รายวิชา (PDF ขนาด A4) เรียบร้อยแล้ว',
      });
    } catch (err) {
      setExportNotice({
        type: 'error',
        text:
          err instanceof Error
            ? `ไม่สามารถสร้างไฟล์ PDF ได้ (${err.message}) — แนะนำกดปุ่ม "พิมพ์ (A4)" แล้วเลือก Save as PDF`
            : 'ไม่สามารถสร้างไฟล์ PDF ได้',
      });
    } finally {
      node.style.width = prevWidth;
      node.style.maxWidth = prevMaxWidth;
      node.style.margin = prevMargin;
      setExporting(false);
    }
  };

  const handleDownloadExcel = () => {
    if (!activeSubject) return;
    setExportNotice(null);
    try {
      const workbook = XLSX.utils.book_new();
      const sheetRows = filteredRows.map((row) => ({
        เลขที่: row.student.numberInRoom,
        รหัสนักเรียน: row.student.studentCode,
        'ชื่อ-นามสกุล': row.student.fullName,
        ห้องเรียน: row.student.classroom,
        รหัสวิชา: activeSubject.subjectCode,
        รายวิชา: activeSubject.subjectName,
        คาบสอนจริง: row.totalSessions,
        มาเรียนปกติ: row.present,
        มาสาย: row.late,
        'ลากิจ/ลาป่วย': row.leave,
        ขาดเรียน: row.absent,
        รวมคาบที่เข้าเรียน: row.attended,
        'ร้อยละเวลาเรียน (%)': Number(row.rateLabel),
        'สถานะเกณฑ์ 80%': getTierMeta(row.tier).label,
      }));
      const ws = XLSX.utils.json_to_sheet(sanitizeSpreadsheetRows(sheetRows));
      ws['!cols'] = [
        { wch: 8 },
        { wch: 14 },
        { wch: 28 },
        { wch: 10 },
        { wch: 12 },
        { wch: 26 },
        { wch: 12 },
        { wch: 12 },
        { wch: 10 },
        { wch: 14 },
        { wch: 10 },
        { wch: 16 },
        { wch: 18 },
        { wch: 22 },
      ];
      XLSX.utils.book_append_sheet(workbook, ws, 'ปพ.5 รายวิชา');
      const fileName = `ปพ5_เวลาเรียน80%_${activeSubject.subjectCode}_${activeRoom === 'ALL' ? 'ทุกห้อง' : activeRoom}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      onLogExport?.(
        `ส่งออกไฟล์ Excel เวลาเรียน 80% วิชา ${activeSubject.subjectCode} (${activeRoom === 'ALL' ? 'ทุกห้อง' : activeRoom})`,
        fileName
      );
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

  if (subjects.length === 0 || (isSubjectTeacher && availableSubjects.length === 0)) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <BookOpen className="w-9 h-9 text-slate-400 mx-auto" />
        <p className="text-sm font-semibold text-slate-900">
          {isSubjectTeacher
            ? 'ยังไม่ได้กำหนดรายวิชาที่สอนให้กับบัญชีนี้'
            : 'ยังไม่มีรายวิชาในระบบ'}
        </p>
        <p className="text-xs text-slate-500">
          {isSubjectTeacher
            ? 'กรุณาให้ผู้ดูแลระบบ (Admin) กำหนดรายวิชาที่รับผิดชอบในหน้า "จัดการสิทธิ์ & ตั้งค่าระบบ" ก่อนดูรายงาน ปพ.5 รายวิชา'
            : 'กรุณาให้ผู้ดูแลระบบหรือฝ่ายกิจการนักเรียนเพิ่มรายวิชาและตารางสอนในเมนู "วิชา & ตารางสอน" ก่อนดูรายงาน ปพ.5 รายวิชา'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <Subject80Graphic
        subjectName={activeSubject?.subjectName || ''}
        passCount={summary.safe + summary.watch}
        riskCount={summary.critical}
        totalCount={summary.totalStudents}
      />

      {/* Controls Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              รายงานเวลาเรียนรายวิชา (ปพ.5) &amp; เกณฑ์สิทธิ์สอบ 80%
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              คำนวณร้อยละเวลาเรียนจริงแยกตามรายวิชา (ตัดคาบงดสอน/กิจกรรมออกอัตโนมัติ) พร้อมเตือนนักเรียนที่เสี่ยงเวลาเรียนไม่ถึง 80% (มส.)
            </p>
          </div>

          {isSubjectTeacher ? (
            <div className="min-h-[36px] px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start">
              <BookOpen className="w-3.5 h-3.5 text-indigo-700" />
              <span>เฉพาะรายวิชาที่ฉันสอน ({availableSubjects.length} วิชา)</span>
            </div>
          ) : (
            taughtSubjectIds.size > 0 && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setOnlyMySubjects(true)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    effectiveOnlyMySubjects
                      ? 'bg-[#0F3D5E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  วิชาที่ฉันสอน ({taughtSubjectIds.size})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyMySubjects(false)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    !effectiveOnlyMySubjects
                      ? 'bg-[#0F3D5E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ทุกวิชา
                </button>
              </div>
            )
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">คาบสอนจริง (ไม่รวมงดสอน)</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {summary.effectiveSessionsCount}{' '}
              <span className="text-xs font-normal text-slate-500">
                คาบ{summary.cancelledSessionsCount > 0 ? ` (งด ${summary.cancelledSessionsCount})` : ''}
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-[11px] text-emerald-800">ผ่านเกณฑ์ปกติ (≥85%)</p>
            <p className="text-xl font-bold font-mono tabular-nums text-emerald-950 mt-0.5">
              {summary.safe} <span className="text-xs font-normal text-emerald-700">คน</span>
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <p className="text-[11px] text-amber-800">กลุ่มเฝ้าระวัง (80–84.9%)</p>
            <p className="text-xl font-bold font-mono tabular-nums text-amber-950 mt-0.5">
              {summary.watch} <span className="text-xs font-normal text-amber-700">คน</span>
            </p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
            <p className="text-[11px] text-red-800 font-semibold">เสี่ยง มส. (&lt;80%)</p>
            <p className="text-xl font-bold font-mono tabular-nums text-red-950 mt-0.5">
              {summary.critical} <span className="text-xs font-normal text-red-700">คน</span>
            </p>
          </div>
        </div>

        {/* Filter & Export Controls */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeSubject?.id || ''}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              aria-label="เลือกรายวิชา"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0F3D5E]"
            >
              {availableSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subjectCode} — {s.subjectName}
                </option>
              ))}
            </select>

            <select
              value={activeRoom}
              onChange={(e) => setSelectedRoom(e.target.value)}
              aria-label="เลือกห้องเรียน"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
            >
              <option value="ALL">ทุกห้องที่เรียนวิชานี้</option>
              {availableRoomsForSubject.map((room) => (
                <option key={room} value={room}>
                  ห้อง {room}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ALL', label: `ทั้งหมด (${summary.totalStudents})` },
                  { id: 'critical', label: `เสี่ยง มส. (${summary.critical})` },
                  { id: 'watch', label: `เฝ้าระวัง (${summary.watch})` },
                  { id: 'safe', label: `ปกติ (${summary.safe})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTierFilter(t.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    tierFilter === t.id
                      ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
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
              พอดี 1 หน้า A4
            </label>

            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleDownloadExcel}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel (.xlsx)
            </button>

            <button
              type="button"
              onClick={handlePrintA4}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              พิมพ์ (A4)
            </button>

            <button
              type="button"
              disabled={exporting || filteredRows.length === 0}
              onClick={handleDownloadPdf}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'กำลังสร้าง PDF...' : 'ดาวน์โหลด PDF (A4)'}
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

      {/* Printable Official Subject Report (A4 ปพ.5 รายวิชา) */}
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
                  แบบบันทึกเวลาเรียนรายวิชา (ปพ.5) และตรวจสอบเกณฑ์ 80%
                </h1>
                <p className="text-xs sm:text-sm font-semibold text-[#0F3D5E] mt-0.5">
                  {SCHOOL_NAME} · {SCHOOL_LOCATION}
                </p>
                {activeSubject && (
                  <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
                    รายวิชา: <strong>{activeSubject.subjectCode} {activeSubject.subjectName}</strong> (กลุ่มสาระฯ {activeSubject.learningArea}) ·{' '}
                    {activeRoom === 'ALL' ? 'ทุกห้องเรียน' : `ห้อง ${activeRoom}`} · ภาคเรียนที่ {semesterCode}
                  </p>
                )}
              </div>
            </div>

            <div className="text-right text-[11px] text-slate-500 shrink-0">
              <p>งานวัดผลและวิชาการ</p>
              {activeSubject && (
                <p className="font-mono tabular-nums mt-0.5">
                  ชั่วโมงตามโครงสร้าง: {activeSubject.totalSemesterHours} ชม.
                </p>
              )}
              <p className="font-mono tabular-nums">
                สอนจริงแล้ว: {summary.effectiveSessionsCount} คาบ
              </p>
            </div>
          </div>

          {/* Summary Bar inside Document */}
          <div
            data-pdf-avoid-break
            className="print-avoid-break grid grid-cols-4 gap-2.5 my-4 text-center"
          >
            <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/70">
              <p className="text-[10px] text-slate-500">นักเรียนทั้งหมด</p>
              <p className="text-base font-bold font-mono tabular-nums">{summary.totalStudents} คน</p>
            </div>
            <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/70">
              <p className="text-[10px] text-slate-500">ผ่านเกณฑ์ (≥85%)</p>
              <p className="text-base font-bold font-mono tabular-nums text-emerald-800">
                {summary.safe} คน
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/70">
              <p className="text-[10px] text-slate-500">เฝ้าระวัง (80–84.9%)</p>
              <p className="text-base font-bold font-mono tabular-nums text-amber-800">
                {summary.watch} คน
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/70">
              <p className="text-[10px] text-slate-500">เสี่ยง มส. (&lt;80%)</p>
              <p className="text-base font-bold font-mono tabular-nums text-red-700">
                {summary.critical} คน
              </p>
            </div>
          </div>

          {/* Student 80% Table */}
          {filteredRows.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              ไม่พบรายชื่อนักเรียนในเงื่อนไขที่เลือก
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-x-auto print:overflow-visible">
              <table className="w-full text-[11px] sm:text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="text-center font-semibold px-2 py-2">เลขที่</th>
                    <th className="text-left font-semibold px-2 py-2">รหัส</th>
                    <th className="text-left font-semibold px-2.5 py-2">ชื่อ - นามสกุล</th>
                    <th className="text-left font-semibold px-2 py-2">ห้อง</th>
                    <th className="text-right font-semibold px-2 py-2">สอนจริง</th>
                    <th className="text-right font-semibold px-2 py-2">มา</th>
                    <th className="text-right font-semibold px-2 py-2">สาย</th>
                    <th className="text-right font-semibold px-2 py-2">ลา</th>
                    <th className="text-right font-semibold px-2 py-2">ขาด</th>
                    <th className="text-right font-semibold px-2 py-2">ร้อยละ</th>
                    <th className="text-center font-semibold px-2.5 py-2">เกณฑ์ 80%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row) => {
                    const tierMeta = getTierMeta(row.tier);
                    return (
                      <tr key={row.student.id}>
                        <td className="px-2 py-1.5 text-center font-mono tabular-nums text-slate-600">
                          {row.student.numberInRoom}
                        </td>
                        <td className="px-2 py-1.5 font-mono tabular-nums text-slate-500">
                          {row.student.studentCode}
                        </td>
                        <td className="px-2.5 py-1.5 font-medium text-slate-900">
                          {row.student.fullName}
                        </td>
                        <td className="px-2 py-1.5 text-slate-600 whitespace-nowrap">
                          {row.student.classroom}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-700">
                          {row.totalSessions}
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
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums font-bold">
                          {row.rateLabel}%
                        </td>
                        <td className="px-2.5 py-1.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${tierMeta.badgeClass}`}
                          >
                            {row.tier === 'critical' ? (
                              <AlertTriangle className="w-3 h-3" />
                            ) : row.tier === 'watch' ? (
                              <Clock className="w-3 h-3" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            {tierMeta.shortLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-[10px] text-slate-500 mt-3">
            หมายเหตุ: เวลาเรียนคำนวณจาก (จำนวนคาบที่มาเรียน + มาสาย) ÷ จำนวนคาบที่เปิดสอนจริงทั้งหมด (ไม่นับคาบที่งดสอน/กิจกรรมโรงเรียน) เกณฑ์มีสิทธิ์สอบปลายภาค ≥ 80.0%
          </p>

          {/* Official Signature Blocks */}
          <div
            data-pdf-avoid-break
            className="print-avoid-break grid grid-cols-3 gap-4 mt-7 pt-4 text-center text-[11px] text-slate-700"
          >
            <div>
              <div className="h-8 border-b border-dotted border-slate-400 mx-3" />
              <p className="mt-1.5 font-medium">(..................................................)</p>
              <p className="text-slate-500 mt-0.5">ครูผู้สอนรายวิชา</p>
            </div>
            <div>
              <div className="h-8 border-b border-dotted border-slate-400 mx-3" />
              <p className="mt-1.5 font-medium">(..................................................)</p>
              <p className="text-slate-500 mt-0.5">หัวหน้างานวิชาการ / วัดผล</p>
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
