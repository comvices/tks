import { AttendanceRecord, AttendanceStatus, STATUS_META, Student } from '../types/attendance';
import { formatThaiShortDate } from '../utils/thaiDates';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatLineAttendanceMessage(params: {
  studentName: string;
  classroom: string;
  numberInRoom?: number;
  parentName: string;
  status: 'absent' | 'late';
  dateKey: string;
  note?: string;
  customMessage?: string;
}): string {
  const {
    studentName,
    classroom,
    numberInRoom,
    parentName,
    status,
    dateKey,
    note,
    customMessage,
  } = params;

  const headerIcon = status === 'absent' ? '🚨' : '⏰';
  const statusLabel = status === 'absent' ? 'ขาดเรียนหน้าเสาธง' : 'มาเรียนสาย';
  const lines = [
    `${headerIcon} แจ้งเตือนจากโรงเรียนธรรมโฆสิต (ห้อง ${classroom})`,
    `• นักเรียน: ${studentName}${numberInRoom ? ` (เลขที่ ${numberInRoom})` : ''}`,
    `• สถานะ: ${statusLabel}`,
    `• วันที่: ${formatThaiShortDate(dateKey)}`,
    `• ผู้ปกครอง: ${parentName}`,
  ];
  if (note?.trim()) {
    lines.push(`• หมายเหตุ: ${note.trim()}`);
  }
  if (customMessage?.trim()) {
    lines.push(`• ข้อความเพิ่มเติม: ${customMessage.trim()}`);
  }
  lines.push('กรุณาติดต่อแจ้งเหตุผลกับครูประจำชั้น');
  return lines.join('\n');
}

export function buildClassroomLineSummaryText(params: {
  dateKey: string;
  classroom: string;
  students: Student[];
  dayRecords: AttendanceRecord[];
}): string {
  const { dateKey, classroom, students, dayRecords } = params;
  const roomStudents = students
    .filter((s) => s.active && s.classroom === classroom)
    .sort((a, b) => a.numberInRoom - b.numberInRoom);

  const recMap = new Map(dayRecords.map((r) => [r.studentId, r]));
  const lateList: string[] = [];
  const leaveList: string[] = [];
  const absentList: string[] = [];
  let presentCount = 0;

  for (const s of roomStudents) {
    const rec = recMap.get(s.id);
    const st = rec?.status || 'present';
    const noteSuffix = rec?.note?.trim() ? ` [${rec.note.trim()}]` : '';
    if (st === 'present') presentCount += 1;
    else if (st === 'late') lateList.push(`${s.numberInRoom}. ${s.fullName}${noteSuffix}`);
    else if (st === 'leave') leaveList.push(`${s.numberInRoom}. ${s.fullName}${noteSuffix}`);
    else if (st === 'absent') absentList.push(`${s.numberInRoom}. ${s.fullName}${noteSuffix}`);
  }

  const lines = [
    `📋 สรุปเช็คชื่อหน้าเสาธง ห้อง ${classroom} (${formatThaiShortDate(dateKey)})`,
    `โรงเรียนธรรมโฆสิต · นักเรียนทั้งหมด ${roomStudents.length} คน`,
    `✅ มาเรียนปกติ: ${presentCount} คน`,
    `⏰ มาสาย: ${lateList.length} คน${lateList.length > 0 ? `\n   - ${lateList.join('\n   - ')}` : ''}`,
    `📝 ลา: ${leaveList.length} คน${leaveList.length > 0 ? `\n   - ${leaveList.join('\n   - ')}` : ''}`,
    `🚨 ขาดเรียน: ${absentList.length} คน${absentList.length > 0 ? `\n   - ${absentList.join('\n   - ')}` : ''}`,
  ];

  return lines.join('\n');
}

export function formatLineTruancyAlertMessage(params: {
  dateKey: string;
  student: Student;
  absentPeriods: Array<{ periodNumber: number; subjectName: string }>;
  flagpoleStatus: AttendanceStatus;
  senderName: string;
}): string {
  const { dateKey, student, absentPeriods, flagpoleStatus, senderName } = params;
  const periodSummary = [...absentPeriods]
    .sort((a, b) => a.periodNumber - b.periodNumber)
    .map((p) => `คาบ ${p.periodNumber} (${p.subjectName})`)
    .join(', ');
  const flagpoleText = STATUS_META[flagpoleStatus].shortLabel;

  return [
    `⚠️ แจ้งเตือนติดตามนักเรียนเข้าเรียนรายคาบ — โรงเรียนธรรมโฆสิต (ห้อง ${student.classroom})`,
    `• นักเรียน: ${student.fullName} (เลขที่ ${student.numberInRoom})`,
    `• สถานะหน้าเสาธง: ${flagpoleText}`,
    `• พบขาดเรียนในชั้นเรียน: ${periodSummary}`,
    `• วันที่: ${formatThaiShortDate(dateKey)}`,
    `• ผู้ติดตาม: ${senderName}`,
    `กรุณาประสานงานตรวจสอบและติดตามนักเรียน`,
  ].join('\n');
}
