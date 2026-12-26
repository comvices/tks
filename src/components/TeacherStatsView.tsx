import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Award,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
  TrendingUp,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AttendanceDay,
  AttendanceRecord,
  AttendanceStatus,
  BehaviorRecord,
  ClassAttendanceRecord,
  ClassAttendanceSession,
  CURRENT_SEMESTER_CODE,
  DEFAULT_BEHAVIOR_BASE_SCORE,
  SCHOOL_LOGO_URL,
  STATUS_META,
  Student,
  SubjectEntity,
  UserProfile,
} from '../types/attendance';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import {
  formatThaiDate,
  formatThaiMonthYear,
  getTodayDateKey,
  THAI_MONTHS_SHORT,
} from '../utils/thaiDates';

interface TeacherStatsViewProps {
  selectedDate: string;
  currentUserProfile: UserProfile;
  students: Student[];
  classrooms: string[];
  attendanceDays: AttendanceDay[];
  allRecords: AttendanceRecord[];
  subjects: SubjectEntity[];
  sessions: ClassAttendanceSession[];
  classRecords: ClassAttendanceRecord[];
  behaviorRecords: BehaviorRecord[];
  semesterCode?: string;
  baseScore?: number;
  hasHomeroomScope: boolean;
  loading?: boolean;
  onSelectStudent?: (student: Student) => void;
}

type StatsTimeframe = 'daily' | 'monthly' | 'semester';
type RiskFilterMode = 'all' | 'critical' | 'watch';

interface SubjectRiskItem {
  subjectId: string;
  label: string;
  attended: number;
  total: number;
  absent: number;
  leave: number;
  rate: number;
}

interface LowAttendanceRiskStudent {
  student: Student;
  flagpoleTotal: number;
  flagpoleAttended: number;
  flagpoleAbsent: number;
  flagpoleLeave: number;
  flagpoleLate: number;
  flagpoleRate: number;
  riskSubjects: SubjectRiskItem[];
  watchSubjects: SubjectRiskItem[];
  worstRate: number;
  level: 'critical' | 'watch';
  isFlagpoleCritical: boolean;
  isFlagpoleWatch: boolean;
}

function CircularArcGauge({
  percent,
  color,
  trackColor,
  size = 56,
  strokeWidth = 6,
  label,
}: {
  percent: number;
  color: string;
  trackColor: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, percent));
  const center = size / 2;
  const r = center - strokeWidth / 2 - 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (safe / 100) * circumference;

  return (
    <div
      className="relative shrink-0 flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90" aria-hidden="true">
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.45s cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      {label !== undefined && (
        <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold font-mono tabular-nums text-slate-800">
          {label}
        </span>
      )}
    </div>
  );
}

function MultiTierDonutGraphic({
  segments,
  centerValue,
  centerCaption,
}: {
  segments: Array<{ label: string; count: number; color: string }>;
  centerValue: string;
  centerCaption: string;
}) {
  const total = segments.reduce((acc, s) => acc + s.count, 0);
  const size = 144;
  const strokeWidth = 18;
  const center = size / 2;
  const r = center - strokeWidth / 2 - 2;
  const circumference = 2 * Math.PI * r;

  let accumulated = 0;

  return (
    <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90" aria-hidden="true">
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />
        {total > 0 &&
          segments.map((seg) => {
            if (seg.count <= 0) return null;
            const len = (seg.count / total) * circumference;
            const dashArray = `${Math.max(0, len - 2)} ${circumference}`;
            const dashOffset = -accumulated;
            accumulated += len;
            return (
              <circle
                key={seg.label}
                cx={center}
                cy={center}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeLinecap="butt"
                strokeDasharray={dashArray}
                strokeDashoffset={dashOffset}
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-xl font-bold font-mono tabular-nums text-slate-900 leading-none">
          {centerValue}
        </span>
        <span className="text-[11px] font-medium text-slate-500 mt-1">{centerCaption}</span>
      </div>
    </div>
  );
}

export function TeacherStatsView({
  selectedDate,
  currentUserProfile,
  students,
  classrooms,
  attendanceDays,
  allRecords,
  subjects,
  sessions,
  classRecords,
  behaviorRecords,
  semesterCode = CURRENT_SEMESTER_CODE,
  baseScore = DEFAULT_BEHAVIOR_BASE_SCORE,
  hasHomeroomScope,
  loading = false,
  onSelectStudent,
}: TeacherStatsViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [timeframe, setTimeframe] = useState<StatsTimeframe>('daily');
  const [activeRoomFilter, setActiveRoomFilter] = useState<string>('ALL');
  const [dailyDate, setDailyDate] = useState<string>(selectedDate || getTodayDateKey());
  const [selectedMonth, setSelectedMonth] = useState<string>(
    (selectedDate || getTodayDateKey()).slice(0, 7)
  );
  const [riskFilter, setRiskFilter] = useState<RiskFilterMode>('all');
  const [showAllDailyRisk, setShowAllDailyRisk] = useState(false);

  const effectiveRoomFilter =
    activeRoomFilter !== 'ALL' && classrooms.includes(activeRoomFilter)
      ? activeRoomFilter
      : 'ALL';

  const homeroomRoomSet = useMemo(() => new Set(classrooms), [classrooms]);

  const activeStudents = useMemo(
    () =>
      sortStudentsByClassAndNumber(
        students.filter((s) => s.active && homeroomRoomSet.has(s.classroom))
      ),
    [students, homeroomRoomSet]
  );

  const scopedStudents = useMemo(() => {
    if (effectiveRoomFilter === 'ALL') return activeStudents;
    return activeStudents.filter((s) => s.classroom === effectiveRoomFilter);
  }, [activeStudents, effectiveRoomFilter]);

  const scopedStudentIds = useMemo(
    () => new Set(scopedStudents.map((s) => s.id)),
    [scopedStudents]
  );

  const nonHolidayDays = useMemo(
    () =>
      [...attendanceDays]
        .filter((d) => !d.isHoliday)
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [attendanceDays]
  );

  const nonHolidayDayKeys = useMemo(
    () => new Set(nonHolidayDays.map((d) => d.dateKey)),
    [nonHolidayDays]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const d of nonHolidayDays) set.add(d.monthKey);
    if (set.size === 0) set.add((selectedDate || getTodayDateKey()).slice(0, 7));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [nonHolidayDays, selectedDate]);

  const activeMonth = availableMonths.includes(selectedMonth)
    ? selectedMonth
    : availableMonths[0] || getTodayDateKey().slice(0, 7);

  const recentDates = useMemo(() => {
    const set = new Set<string>();
    for (const d of nonHolidayDays.slice(-7)) set.add(d.dateKey);
    if (dailyDate) set.add(dailyDate);
    if (selectedDate) set.add(selectedDate);
    return Array.from(set).sort((a, b) => a.localeCompare(b)).slice(-7);
  }, [nonHolidayDays, dailyDate, selectedDate]);

  // Scoped Homeroom Daily Stats
  const dailyStats = useMemo(() => {

    const dayMeta = attendanceDays.find((d) => d.dateKey === dailyDate);
    const dayRecs = allRecords.filter(
      (r) => r.dateKey === dailyDate && scopedStudentIds.has(r.studentId)
    );
    const recMap = new Map<string, AttendanceRecord>();
    for (const r of dayRecs) recMap.set(r.studentId, r);

    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;
    const attentionRows: Array<{
      id: string;
      student?: Student;
      name: string;
      classroom: string;
      status: AttendanceStatus;
      detail: string;
    }> = [];

    for (const stu of scopedStudents) {
      const rec = recMap.get(stu.id);
      const st: AttendanceStatus = rec ? rec.status : 'present';
      if (st === 'present') present += 1;
      else if (st === 'late') late += 1;
      else if (st === 'leave') leave += 1;
      else if (st === 'absent') absent += 1;

      if (st !== 'present') {
        attentionRows.push({
          id: rec?.id || stu.id,
          student: stu,
          name: stu.fullName,
          classroom: stu.classroom,
          status: st,
          detail: rec?.note || STATUS_META[st].label,
        });
      }
    }

    const roomsToShow = effectiveRoomFilter === 'ALL' ? classrooms : [effectiveRoomFilter];
    const breakdown = roomsToShow.map((room) => {
      const roomStudents = scopedStudents.filter((s) => s.classroom === room);
      let rp = 0;
      let rl = 0;
      let rlv = 0;
      let ra = 0;
      for (const stu of roomStudents) {
        const st = recMap.get(stu.id)?.status || 'present';
        if (st === 'present') rp += 1;
        else if (st === 'late') rl += 1;
        else if (st === 'leave') rlv += 1;
        else if (st === 'absent') ra += 1;
      }
      const cap = Math.max(1, roomStudents.length);
      return {
        key: room,
        name: room,
        subLabel: `${roomStudents.length} คน`,
        total: roomStudents.length,
        present: rp,
        late: rl,
        leave: rlv,
        absent: ra,
        rate: roomStudents.length > 0 ? Number((((rp + rl) / cap) * 100).toFixed(1)) : 100,
      };
    });

    const total = scopedStudents.length;
    const rate = total > 0 ? Number((((present + late) / total) * 100).toFixed(1)) : 100;

    return {
      total,
      present,
      late,
      leave,
      absent,
      rate,
      breakdown,
      attentionRows,
      isHoliday: Boolean(dayMeta?.isHoliday),
    };
  }, [
    dailyDate,
    attendanceDays,
    allRecords,
    scopedStudentIds,
    scopedStudents,
    effectiveRoomFilter,
    classrooms,
  ]);

  // Scoped Homeroom Monthly Stats
  const monthlyStats = useMemo(() => {

    const monthDays = nonHolidayDays.filter((d) => d.monthKey === activeMonth);
    const monthRecs = allRecords.filter(
      (r) => r.monthKey === activeMonth && scopedStudentIds.has(r.studentId)
    );
    const recsByDate = new Map<string, AttendanceRecord[]>();
    for (const r of monthRecs) {
      const list = recsByDate.get(r.dateKey) || [];
      list.push(r);
      recsByDate.set(r.dateKey, list);
    }

    const totalPerDay = scopedStudents.length;
    const daysList = monthDays.map((d) => {
      const list = recsByDate.get(d.dateKey) || [];
      let late = 0;
      let leave = 0;
      let absent = 0;
      for (const r of list) {
        if (r.status === 'late') late += 1;
        else if (r.status === 'leave') leave += 1;
        else if (r.status === 'absent') absent += 1;
      }
      const present = Math.max(0, totalPerDay - late - leave - absent);
      const rate =
        totalPerDay > 0 ? Number((((present + late) / totalPerDay) * 100).toFixed(1)) : 100;
      return {
        dateKey: d.dateKey,
        dayNum: Number(d.dateKey.slice(8, 10)),
        shortLabel: `${Number(d.dateKey.slice(8, 10))} ${THAI_MONTHS_SHORT[Number(d.dateKey.slice(5, 7)) - 1]}`,
        present,
        late,
        leave,
        absent,
        total: totalPerDay,
        rate,
      };
    });

    const totalCap = daysList.reduce((acc, d) => acc + d.total, 0);
    const present = daysList.reduce((acc, d) => acc + d.present, 0);
    const late = daysList.reduce((acc, d) => acc + d.late, 0);
    const leave = daysList.reduce((acc, d) => acc + d.leave, 0);
    const absent = daysList.reduce((acc, d) => acc + d.absent, 0);
    const avgRate = totalCap > 0 ? Number((((present + late) / totalCap) * 100).toFixed(1)) : 100;

    const stuMap = new Map<string, { name: string; room: string; absent: number; late: number }>();
    for (const r of monthRecs) {
      if (r.status !== 'absent' && r.status !== 'late') continue;
      const stu = scopedStudents.find((s) => s.id === r.studentId);
      const curr = stuMap.get(r.studentId) || {
        name: stu?.fullName || r.studentName,
        room: stu?.classroom || r.classroom,
        absent: 0,
        late: 0,
      };
      if (r.status === 'absent') curr.absent += 1;
      else curr.late += 1;
      stuMap.set(r.studentId, curr);
    }
    const topStudents = Array.from(stuMap.entries())
      .map(([id, val]) => ({ id, ...val, score: val.absent * 3 + val.late }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    return {
      daysList,
      schoolDays: daysList.length,
      present,
      late,
      leave,
      absent,
      avgRate,
      topStudents,
    };
  }, [activeMonth, nonHolidayDays, allRecords, scopedStudentIds, scopedStudents]);

  // Scoped Homeroom Semester Stats
  const semesterStats = useMemo(() => {
    const recsByDate = new Map<string, AttendanceRecord[]>();
    const stuAbsentOrLeave = new Map<string, number>();
    for (const r of allRecords) {
      if (!scopedStudentIds.has(r.studentId) || !nonHolidayDayKeys.has(r.dateKey)) continue;
      const list = recsByDate.get(r.dateKey) || [];
      list.push(r);
      recsByDate.set(r.dateKey, list);
      if (r.status === 'absent' || r.status === 'leave') {
        stuAbsentOrLeave.set(r.studentId, (stuAbsentOrLeave.get(r.studentId) || 0) + 1);
      }
    }

    const weekMap = new Map<
      number,
      { label: string; present: number; late: number; leave: number; absent: number; total: number }
    >();
    const totalPerDay = scopedStudents.length;
    let totalPresent = 0;
    let totalLate = 0;
    let totalLeave = 0;
    let totalAbsent = 0;
    let totalCap = 0;

    for (const d of nonHolidayDays) {
      const list = recsByDate.get(d.dateKey) || [];
      let late = 0;
      let leave = 0;
      let absent = 0;
      for (const r of list) {
        if (r.status === 'late') late += 1;
        else if (r.status === 'leave') leave += 1;
        else if (r.status === 'absent') absent += 1;
      }
      const present = Math.max(0, totalPerDay - late - leave - absent);

      totalPresent += present;
      totalLate += late;
      totalLeave += leave;
      totalAbsent += absent;
      totalCap += totalPerDay;

      const curr = weekMap.get(d.weekNumber) || {
        label: `ส.${d.weekNumber}`,
        present: 0,
        late: 0,
        leave: 0,
        absent: 0,
        total: 0,
      };
      curr.present += present;
      curr.late += late;
      curr.leave += leave;
      curr.absent += absent;
      curr.total += totalPerDay;
      weekMap.set(d.weekNumber, curr);
    }

    const trendData = Array.from(weekMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => ({
        label: val.label,
        rate:
          val.total > 0 ? Number((((val.present + val.late) / val.total) * 100).toFixed(1)) : 100,
        absent: val.absent,
        late: val.late,
        present: val.present,
      }));

    const avgRate =
      totalCap > 0 ? Number((((totalPresent + totalLate) / totalCap) * 100).toFixed(1)) : 100;

    let tierExcellent = 0;
    let tierNormal = 0;
    let tierRisk = 0;
    const totalSchoolDays = Math.max(1, nonHolidayDays.length);
    for (const stu of scopedStudents) {
      const missed = stuAbsentOrLeave.get(stu.id) || 0;
      const pct = ((totalSchoolDays - missed) / totalSchoolDays) * 100;
      if (pct >= 90) tierExcellent += 1;
      else if (pct >= 80) tierNormal += 1;
      else tierRisk += 1;
    }

    const roomsToShow = effectiveRoomFilter === 'ALL' ? classrooms : [effectiveRoomFilter];
    const groupBars = roomsToShow.map((room) => {
      const roomStudents = scopedStudents.filter((s) => s.classroom === room);
      const roomIds = new Set(roomStudents.map((s) => s.id));
      let roomMissed = 0;
      for (const id of roomIds) {
        roomMissed += stuAbsentOrLeave.get(id) || 0;
      }
      const cap = roomStudents.length * nonHolidayDays.length;
      const rate = cap > 0 ? Number((((cap - roomMissed) / cap) * 100).toFixed(1)) : 100;
      return {
        label: room,
        sub: `${roomStudents.length} คน`,
        rate,
      };
    });

    return {
      trendData,
      periodsCount: nonHolidayDays.length,
      present: totalPresent,
      late: totalLate,
      leave: totalLeave,
      absent: totalAbsent,
      avgRate,
      tierExcellent,
      tierNormal,
      tierRisk,
      groupBars,
    };
  }, [
    allRecords,
    scopedStudentIds,
    scopedStudents,
    nonHolidayDays,
    nonHolidayDayKeys,
    effectiveRoomFilter,
    classrooms,
  ]);

  // Homeroom students at risk of low attendance (< 80% critical, 80-84.9% watch)
  const lowAttendanceRiskStudents = useMemo<LowAttendanceRiskStudent[]>(() => {
    const flagpoleCounts = new Map<string, { absent: number; leave: number; late: number }>();
    for (const r of allRecords) {
      if (!scopedStudentIds.has(r.studentId) || !nonHolidayDayKeys.has(r.dateKey)) continue;
      if (r.status === 'present') continue;
      const curr = flagpoleCounts.get(r.studentId) || { absent: 0, leave: 0, late: 0 };
      if (r.status === 'absent') curr.absent += 1;
      else if (r.status === 'leave') curr.leave += 1;
      else if (r.status === 'late') curr.late += 1;
      flagpoleCounts.set(r.studentId, curr);
    }

    const validSessionMap = new Map<string, ClassAttendanceSession>();
    for (const s of sessions) {
      if (!s.isCancelled) validSessionMap.set(s.id, s);
    }
    const subjectMetaMap = new Map<string, SubjectEntity>();
    for (const sub of subjects) {
      subjectMetaMap.set(sub.id, sub);
    }

    const perStudentSubject = new Map<
      string,
      Map<string, { attended: number; absent: number; leave: number; total: number; fallbackName: string }>
    >();
    for (const r of classRecords) {
      if (!scopedStudentIds.has(r.studentId)) continue;
      const sess = validSessionMap.get(r.sessionId);
      if (!sess) continue;
      let stuSubMap = perStudentSubject.get(r.studentId);
      if (!stuSubMap) {
        stuSubMap = new Map();
        perStudentSubject.set(r.studentId, stuSubMap);
      }
      const entry = stuSubMap.get(sess.subjectId) || {
        attended: 0,
        absent: 0,
        leave: 0,
        total: 0,
        fallbackName: r.subjectName || sess.subjectName || sess.subjectId,
      };
      entry.total += 1;
      if (r.status === 'present' || r.status === 'late') entry.attended += 1;
      else if (r.status === 'absent') entry.absent += 1;
      else if (r.status === 'leave') entry.leave += 1;
      stuSubMap.set(sess.subjectId, entry);
    }

    const flagpoleTotal = nonHolidayDays.length;
    const list: LowAttendanceRiskStudent[] = [];

    for (const stu of scopedStudents) {
      const fp = flagpoleCounts.get(stu.id) || { absent: 0, leave: 0, late: 0 };
      const flagpoleAttended = Math.max(0, flagpoleTotal - fp.absent - fp.leave);
      const flagpoleRate =
        flagpoleTotal > 0 ? Number(((flagpoleAttended / flagpoleTotal) * 100).toFixed(1)) : 100;

      const isFlagpoleCritical = flagpoleTotal > 0 && flagpoleRate < 80;
      const isFlagpoleWatch = flagpoleTotal > 0 && flagpoleRate >= 80 && flagpoleRate < 85;

      const riskSubjects: SubjectRiskItem[] = [];
      const watchSubjects: SubjectRiskItem[] = [];
      let worstRate = flagpoleTotal > 0 ? flagpoleRate : 100;

      const stuSubMap = perStudentSubject.get(stu.id);
      if (stuSubMap) {
        for (const [subjectId, entry] of stuSubMap.entries()) {
          if (entry.total <= 0) continue;
          const rate = Number(((entry.attended / entry.total) * 100).toFixed(1));
          if (rate < worstRate) worstRate = rate;
          const sub = subjectMetaMap.get(subjectId);
          const item: SubjectRiskItem = {
            subjectId,
            label: sub?.subjectCode || entry.fallbackName,
            attended: entry.attended,
            total: entry.total,
            absent: entry.absent,
            leave: entry.leave,
            rate,
          };
          if (rate < 80) riskSubjects.push(item);
          else if (rate < 85) watchSubjects.push(item);
        }
      }

      riskSubjects.sort((a, b) => a.rate - b.rate);
      watchSubjects.sort((a, b) => a.rate - b.rate);

      const isCritical = isFlagpoleCritical || riskSubjects.length > 0;
      const isWatch = !isCritical && (isFlagpoleWatch || watchSubjects.length > 0);
      if (!isCritical && !isWatch) continue;

      list.push({
        student: stu,
        flagpoleTotal,
        flagpoleAttended,
        flagpoleAbsent: fp.absent,
        flagpoleLeave: fp.leave,
        flagpoleLate: fp.late,
        flagpoleRate,
        riskSubjects,
        watchSubjects,
        worstRate,
        level: isCritical ? 'critical' : 'watch',
        isFlagpoleCritical,
        isFlagpoleWatch,
      });
    }

    list.sort((a, b) => {
      if (a.level !== b.level) return a.level === 'critical' ? -1 : 1;
      if (a.worstRate !== b.worstRate) return a.worstRate - b.worstRate;
      if (a.flagpoleAbsent !== b.flagpoleAbsent) return b.flagpoleAbsent - a.flagpoleAbsent;
      return a.student.numberInRoom - b.student.numberInRoom;
    });

    return list;
  }, [allRecords, scopedStudentIds, nonHolidayDayKeys, nonHolidayDays.length, sessions, subjects, classRecords, scopedStudents]);

  const criticalRiskCount = useMemo(
    () => lowAttendanceRiskStudents.filter((i) => i.level === 'critical').length,
    [lowAttendanceRiskStudents]
  );

  const watchRiskCount = useMemo(
    () => lowAttendanceRiskStudents.filter((i) => i.level === 'watch').length,
    [lowAttendanceRiskStudents]
  );

  const filteredRiskStudents = useMemo(() => {
    if (riskFilter === 'critical') {
      return lowAttendanceRiskStudents.filter((i) => i.level === 'critical');
    }
    if (riskFilter === 'watch') {
      return lowAttendanceRiskStudents.filter((i) => i.level === 'watch');
    }
    return lowAttendanceRiskStudents;
  }, [lowAttendanceRiskStudents, riskFilter]);

  // Scoped Behavior Balance Summary (shown in semester tab if behavior records exist)
  const behaviorOverview = useMemo(() => {
    const scopedBehaviors = behaviorRecords.filter((r) => scopedStudentIds.has(r.studentId));
    let meritPoints = 0;
    let demeritPoints = 0;
    let meritCount = 0;
    let demeritCount = 0;
    const deltaByStudent = new Map<string, number>();

    for (const r of scopedBehaviors) {
      if (r.type === 'merit') {
        meritPoints += Math.abs(r.pointsDelta);
        meritCount += 1;
        deltaByStudent.set(r.studentId, (deltaByStudent.get(r.studentId) || 0) + Math.abs(r.pointsDelta));
      } else {
        demeritPoints += Math.abs(r.pointsDelta);
        demeritCount += 1;
        deltaByStudent.set(r.studentId, (deltaByStudent.get(r.studentId) || 0) - Math.abs(r.pointsDelta));
      }
    }

    const avgBehaviorScore =
      scopedStudents.length > 0
        ? (
            scopedStudents.reduce(
              (acc, s) => acc + baseScore + (deltaByStudent.get(s.id) || 0),
              0
            ) / scopedStudents.length
          ).toFixed(1)
        : String(baseScore);

    return {
      totalRecords: scopedBehaviors.length,
      meritCount,
      demeritCount,
      meritPoints,
      demeritPoints,
      avgBehaviorScore,
    };
  }, [behaviorRecords, scopedStudentIds, scopedStudents, baseScore]);

  const homeroomLabel =
    effectiveRoomFilter === 'ALL'
      ? classrooms.length > 0
        ? `ห้องประจำชั้น ${classrooms.join(', ')}`
        : 'ยังไม่ได้กำหนดห้องประจำชั้น'
      : `ห้องประจำชั้น ${effectiveRoomFilter}`;

  const heroHeadline =
    timeframe === 'daily'
      ? {
          title: 'สถิติห้องประจำชั้นรายวัน',
          sub: formatThaiDate(dailyDate),
          rate: dailyStats.rate,
          meta: `${scopedStudents.length} คน · ขาด ${dailyStats.absent} สาย ${dailyStats.late}${
            criticalRiskCount > 0 ? ` · เสี่ยง ${criticalRiskCount} คน` : ''
          }`,
        }
      : timeframe === 'monthly'
        ? {
            title: 'สถิติห้องประจำชั้นรายเดือน',
            sub: formatThaiMonthYear(activeMonth),
            rate: monthlyStats.avgRate,
            meta: `${monthlyStats.schoolDays} วันทำการ · มาเรียนเฉลี่ย ${monthlyStats.avgRate}%${
              criticalRiskCount > 0 ? ` · เสี่ยง ${criticalRiskCount} คน` : ''
            }`,
          }
        : {
            title: 'สถิติห้องประจำชั้นรายภาคเรียน',
            sub: `ภาคเรียนที่ ${semesterCode.split('-')[1] || '1'}/${semesterCode.split('-')[0] || '2569'}`,
            rate: semesterStats.avgRate,
            meta: `${semesterStats.periodsCount} วันเปิดเรียน · ${scopedStudents.length} คน${
              criticalRiskCount > 0 ? ` · เสี่ยง ${criticalRiskCount} คน` : ''
            }`,
          };

  const renderRiskStudentsCard = (compact = false) => {
    const visibleItems =
      compact && !showAllDailyRisk ? filteredRiskStudents.slice(0, 5) : filteredRiskStudents;
    const hasMore = compact && filteredRiskStudents.length > 5;

    return (
      <div className="bg-white border border-rose-200/80 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-rose-100 bg-rose-50/50 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 leading-tight">
                  นักเรียนที่เสี่ยงเวลาเรียนน้อย
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  เฉพาะห้องประจำชั้น · เวลาเรียนต่ำกว่า 80% หรือใกล้เกณฑ์ 80–85%
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-sm font-bold font-mono tabular-nums text-rose-700">
                {criticalRiskCount}
              </span>
              <span className="text-[11px] text-slate-500 ml-1">เสี่ยง</span>
              {watchRiskCount > 0 && (
                <p className="text-[10px] font-mono tabular-nums text-amber-700 font-semibold">
                  เฝ้าระวัง {watchRiskCount}
                </p>
              )}
            </div>
          </div>

          {lowAttendanceRiskStudents.length > 0 && (
            <div className="grid grid-cols-3 gap-1 bg-white/90 border border-slate-200/80 p-1 rounded-xl">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${lowAttendanceRiskStudents.length})` },
                  { id: 'critical', label: `ต่ำกว่า 80% (${criticalRiskCount})` },
                  { id: 'watch', label: `80–85% (${watchRiskCount})` },
                ] as const
              ).map((tab) => {
                const active = riskFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setRiskFilter(tab.id);
                      setShowAllDailyRisk(false);
                    }}
                    className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                      active
                        ? tab.id === 'critical'
                          ? 'bg-rose-600 text-white'
                          : tab.id === 'watch'
                            ? 'bg-amber-500 text-white'
                            : 'bg-[#0F3D5E] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {lowAttendanceRiskStudents.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs sm:text-sm text-emerald-700 font-medium flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>ยังไม่พบนักเรียนในห้องประจำชั้นที่เสี่ยงเวลาเรียนน้อย</span>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500 font-medium">
            ไม่มีนักเรียนในกลุ่มตัวกรองนี้
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {visibleItems.map((item) => {
                const isCritical = item.level === 'critical';
                const gaugeColor = isCritical ? '#F43F5E' : '#F59E0B';
                const gaugeTrack = isCritical ? '#FFE4E6' : '#FEF3C7';
                const subjectAlerts = [...item.riskSubjects, ...item.watchSubjects];

                return (
                  <button
                    key={item.student.id}
                    type="button"
                    disabled={!onSelectStudent}
                    onClick={() => onSelectStudent?.(item.student)}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer disabled:cursor-default min-h-[64px]"
                  >
                    <CircularArcGauge
                      percent={item.worstRate}
                      color={gaugeColor}
                      trackColor={gaugeTrack}
                      size={50}
                      strokeWidth={5}
                      label={`${Math.round(item.worstRate)}%`}
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.student.fullName}
                        </p>
                        <span
                          className={`text-[11px] font-bold shrink-0 ${
                            isCritical ? 'text-rose-700' : 'text-amber-700'
                          }`}
                        >
                          {isCritical ? 'เสี่ยง < 80%' : 'ใกล้เกณฑ์'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600">
                        <span className="font-medium text-slate-700">
                          {item.student.classroom} เลขที่ {item.student.numberInRoom}
                        </span>
                        {item.flagpoleTotal > 0 && (
                          <span className="font-mono tabular-nums">
                            เสาธง {item.flagpoleAttended}/{item.flagpoleTotal} วัน ({item.flagpoleRate}%)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums">
                        {item.flagpoleAbsent > 0 && (
                          <span className="font-semibold text-rose-700">
                            ขาด {item.flagpoleAbsent}
                          </span>
                        )}
                        {item.flagpoleLeave > 0 && (
                          <span className="font-semibold text-sky-700">
                            ลา {item.flagpoleLeave}
                          </span>
                        )}
                        {item.flagpoleLate > 0 && (
                          <span className="font-semibold text-amber-700">
                            สาย {item.flagpoleLate}
                          </span>
                        )}
                        {subjectAlerts.slice(0, 3).map((sub) => (
                          <span
                            key={sub.subjectId}
                            className={`font-semibold ${
                              sub.rate < 80 ? 'text-rose-700' : 'text-amber-700'
                            }`}
                          >
                            {sub.label} {sub.rate}% ({sub.attended}/{sub.total} คาบ)
                          </span>
                        ))}
                        {subjectAlerts.length > 3 && (
                          <span className="text-slate-500">+{subjectAlerts.length - 3} วิชา</span>
                        )}
                      </div>
                    </div>

                    {onSelectStudent && (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
            {hasMore && (
              <button
                type="button"
                onClick={() => setShowAllDailyRisk((prev) => !prev)}
                className="w-full py-2.5 border-t border-slate-100 text-xs font-semibold text-[#0F3D5E] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {showAllDailyRisk
                  ? 'ย่อรายการ'
                  : `ดูทั้งหมด (${filteredRiskStudents.length} คน)`}
              </button>
            )}
          </>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-40 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!hasHomeroomScope || classrooms.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-[#0F3D5E] flex items-center justify-center mx-auto">
          <Users className="w-6 h-6" />
        </div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          ยังไม่ได้กำหนดห้องประจำชั้น
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          หน้าสถิติสำหรับครูจะแสดงเฉพาะข้อมูลนักเรียนในห้องประจำชั้นที่คุณดูแลเท่านั้น
          กรุณาติดต่อผู้ดูแลระบบเพื่อกำหนดห้องประจำชั้นให้กับบัญชีของคุณ
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-4">
      {/* Hero Statistics Card with Live Donut Ring & Vector Line Art */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F3D5E] via-[#134B72] to-[#0D5C63] text-white p-4 sm:p-5 shadow-sm">
        <svg
          viewBox="0 0 400 170"
          preserveAspectRatio="none"
          className="pointer-events-none select-none absolute inset-0 w-full h-full opacity-60"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="statsHeroWave" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.14" />
            </linearGradient>
          </defs>
          <path
            d="M0,122 C96,76 205,146 320,96 C356,80 382,86 400,78 L400,170 L0,170 Z"
            fill="url(#statsHeroWave)"
          />
          <path
            d="M0,114 C104,68 212,138 326,88 C360,74 384,80 400,72"
            fill="none"
            stroke="#7DD3FC"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          <circle cx="352" cy="34" r="44" fill="#38BDF8" fillOpacity="0.1" />
          <circle cx="364" cy="28" r="18" fill="#FDE047" fillOpacity="0.18" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="8"
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#34D399"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 36}
                  strokeDashoffset={
                    2 * Math.PI * 36 -
                    (Math.max(0, Math.min(100, heroHeadline.rate)) / 100) * (2 * Math.PI * 36)
                  }
                  style={{ transition: 'stroke-dashoffset 0.5s cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg sm:text-xl font-bold font-mono tabular-nums leading-none">
                  {heroHeadline.rate.toFixed(0)}%
                </span>
                <span className="text-[10px] text-emerald-200 font-medium mt-0.5">มาเรียน</span>
              </div>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <img
                  src={SCHOOL_LOGO_URL}
                  alt="ตราโรงเรียนธรรมโฆสิต"
                  className="w-5 h-5 rounded-full object-contain bg-white p-0.5 shrink-0"
                />
                <span className="text-[11px] font-semibold text-sky-200 truncate">
                  {currentUserProfile.displayName}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold leading-tight">{heroHeadline.title}</h2>
              <p className="text-xs font-semibold text-amber-200 truncate">{homeroomLabel}</p>
              <p className="text-xs text-sky-100/95 truncate">{heroHeadline.sub}</p>
              <p className="text-[11px] text-emerald-200/95 font-medium truncate">
                {heroHeadline.meta}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Timeframe Segmented Control: รายวัน | รายเดือน | รายภาคเรียน */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2 flex flex-col gap-2">
        <div
          role="tablist"
          aria-label="ช่วงเวลาสถิติ"
          className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl"
        >
          {(
            [
              { id: 'daily', label: 'รายวัน', icon: Calendar },
              { id: 'monthly', label: 'รายเดือน', icon: CalendarDays },
              { id: 'semester', label: 'รายภาคเรียน', icon: Layers },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = timeframe === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setTimeframe(tab.id)}
                className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F3D5E] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Homeroom Classroom Filter (only shown when teacher oversees >1 homeroom) */}
        {classrooms.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 px-1">
            <span className="text-xs font-semibold text-slate-600">กรองห้องประจำชั้น</span>
            <select
              value={effectiveRoomFilter}
              onChange={(e) => setActiveRoomFilter(e.target.value)}
              aria-label="กรองห้องประจำชั้น"
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <option value="ALL">ทุกห้องประจำชั้น ({classrooms.length} ห้อง)</option>
              {classrooms.map((room) => (
                <option key={room} value={room}>
                  ห้อง {room}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* ==================== TAB 1: DAILY STATS ==================== */}
      {timeframe === 'daily' && (
        <motion.div
          key="stats-daily"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="space-y-4"
        >
          {/* Interactive Recent Day Scroller + Date Picker */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">เลือกวันที่ดูสถิติ</span>
              <input
                type="date"
                value={dailyDate}
                onChange={(e) => setDailyDate(e.target.value || getTodayDateKey())}
                className="min-h-[38px] px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {recentDates.map((dateKey) => {
                const active = dateKey === dailyDate;
                const dNum = Number(dateKey.slice(8, 10));
                const mShort = THAI_MONTHS_SHORT[Number(dateKey.slice(5, 7)) - 1] || '';
                return (
                  <button
                    key={dateKey}
                    type="button"
                    onClick={() => setDailyDate(dateKey)}
                    className={`min-h-[48px] min-w-[56px] px-2.5 py-1.5 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="text-sm font-bold font-mono tabular-nums leading-none">
                      {dNum}
                    </span>
                    <span
                      className={`text-[10px] mt-1 ${
                        active ? 'text-sky-100' : 'text-slate-500'
                      }`}
                    >
                      {mShort}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {dailyStats.isHoliday && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900 font-medium">
              วันที่ {formatThaiDate(dailyDate)} เป็นวันหยุด / งดกิจกรรมหน้าเสาธง
            </div>
          )}

          {/* 4 Radial Arc Status Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(
              [
                {
                  key: 'present',
                  label: 'มาเรียน',
                  count: dailyStats.present,
                  color: '#10B981',
                  track: '#D1FAE5',
                  bg: 'bg-emerald-50/70 border-emerald-200',
                  text: 'text-emerald-900',
                  icon: UserCheck,
                },
                {
                  key: 'late',
                  label: 'มาสาย',
                  count: dailyStats.late,
                  color: '#F59E0B',
                  track: '#FEF3C7',
                  bg: 'bg-amber-50/70 border-amber-200',
                  text: 'text-amber-900',
                  icon: Clock,
                },
                {
                  key: 'leave',
                  label: 'ลา',
                  count: dailyStats.leave,
                  color: '#0EA5E9',
                  track: '#E0F2FE',
                  bg: 'bg-sky-50/70 border-sky-200',
                  text: 'text-sky-900',
                  icon: Users,
                },
                {
                  key: 'absent',
                  label: 'ขาดเรียน',
                  count: dailyStats.absent,
                  color: '#F43F5E',
                  track: '#FFE4E6',
                  bg: 'bg-rose-50/70 border-rose-200',
                  text: 'text-rose-900',
                  icon: UserX,
                },
              ] as const
            ).map((card) => {
              const pct =
                dailyStats.total > 0 ? Math.round((card.count / dailyStats.total) * 100) : 0;
              return (
                <div
                  key={card.key}
                  className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2.5 ${card.bg}`}
                >
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold ${card.text}`}>{card.label}</p>
                    <p className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${card.text}`}>
                      {card.count}
                    </p>
                    <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                      จาก {dailyStats.total} คน
                    </p>
                  </div>
                  <CircularArcGauge
                    percent={pct}
                    color={card.color}
                    trackColor={card.track}
                    label={`${pct}%`}
                  />
                </div>
              );
            })}
          </div>

          {/* Low Attendance Risk Students (Homeroom only) */}
          {renderRiskStudentsCard(true)}

          {/* Segmented Horizontal Proportion Graphic */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">สัดส่วนการเข้าเรียนวันนี้</h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                รวม {dailyStats.total} คน
              </span>
            </div>
            <div className="h-4 w-full rounded-full overflow-hidden bg-slate-100 flex">
              {dailyStats.total > 0 && (
                <>
                  {dailyStats.present > 0 && (
                    <div
                      style={{ width: `${(dailyStats.present / dailyStats.total) * 100}%` }}
                      className="h-full bg-emerald-500 transition-all duration-300"
                    />
                  )}
                  {dailyStats.late > 0 && (
                    <div
                      style={{ width: `${(dailyStats.late / dailyStats.total) * 100}%` }}
                      className="h-full bg-amber-400 transition-all duration-300"
                    />
                  )}
                  {dailyStats.leave > 0 && (
                    <div
                      style={{ width: `${(dailyStats.leave / dailyStats.total) * 100}%` }}
                      className="h-full bg-sky-400 transition-all duration-300"
                    />
                  )}
                  {dailyStats.absent > 0 && (
                    <div
                      style={{ width: `${(dailyStats.absent / dailyStats.total) * 100}%` }}
                      className="h-full bg-rose-500 transition-all duration-300"
                    />
                  )}
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                มา {dailyStats.present}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" />
                สาย {dailyStats.late}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" />
                ลา {dailyStats.leave}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                ขาด {dailyStats.absent}
              </span>
            </div>
          </div>

          {/* Per-Room or Per-Period Breakdown Bars */}
          {dailyStats.breakdown.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">กราฟิกแยกตามห้องประจำชั้น</h3>
                <Users className="w-4 h-4 text-[#0F3D5E]" />
              </div>
              <div className="space-y-3">
                {dailyStats.breakdown.map((row) => (
                  <div key={row.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 truncate">
                        {row.name}
                        <span className="text-slate-400 font-normal"> · {row.subLabel}</span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#0F3D5E] shrink-0">
                        {row.rate}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                      {row.total > 0 && (
                        <>
                          <div
                            style={{ width: `${(row.present / row.total) * 100}%` }}
                            className="h-full bg-emerald-500"
                          />
                          <div
                            style={{ width: `${(row.late / row.total) * 100}%` }}
                            className="h-full bg-amber-400"
                          />
                          <div
                            style={{ width: `${(row.leave / row.total) * 100}%` }}
                            className="h-full bg-sky-400"
                          />
                          <div
                            style={{ width: `${(row.absent / row.total) * 100}%` }}
                            className="h-full bg-rose-500"
                          />
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Today Attention List */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">รายชื่อสาย / ลา / ขาด วันนี้</h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {dailyStats.attentionRows.length} คน
              </span>
            </div>
            {dailyStats.attentionRows.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs sm:text-sm text-emerald-700 font-medium flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>นักเรียนมาเรียนครบ 100% ในวันที่เลือก</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dailyStats.attentionRows.map((item) => {
                  const meta = STATUS_META[item.status];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!item.student || !onSelectStudent}
                      onClick={() => item.student && onSelectStudent?.(item.student)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer disabled:cursor-default"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {item.classroom} · {item.detail}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold shrink-0 ${
                          item.status === 'late'
                            ? 'text-amber-700'
                            : item.status === 'leave'
                              ? 'text-sky-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {meta.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* ==================== TAB 2: MONTHLY STATS ==================== */}
      {timeframe === 'monthly' && (
        <motion.div
          key="stats-monthly"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="space-y-4"
        >
          {/* Month Selector */}
          <div className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-slate-700 shrink-0">เดือนที่แสดง</span>
            <select
              value={activeMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="เลือกเดือน"
              className="min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatThaiMonthYear(m)}
                </option>
              ))}
            </select>
          </div>

          {/* Monthly Overview KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
              <p className="text-xs text-slate-500 font-medium">วันที่มีบันทึก</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0F3D5E] mt-1">
                {monthlyStats.schoolDays}
              </p>
              <p className="text-[11px] text-slate-500">วันในเดือน</p>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5">
              <p className="text-xs text-emerald-800 font-medium">อัตราเข้าเรียนเฉลี่ย</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">
                {monthlyStats.avgRate}%
              </p>
              <p className="text-[11px] text-emerald-700 font-mono tabular-nums">
                มา {monthlyStats.present} ครั้ง
              </p>
            </div>
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5">
              <p className="text-xs text-amber-800 font-medium">มาสาย / ลาสะสม</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-900 mt-1">
                {monthlyStats.late + monthlyStats.leave}
              </p>
              <p className="text-[11px] text-amber-800 font-mono tabular-nums">
                สาย {monthlyStats.late} · ลา {monthlyStats.leave}
              </p>
            </div>
            <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-3.5">
              <p className="text-xs text-rose-800 font-medium">ขาดเรียนสะสม</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-rose-900 mt-1">
                {monthlyStats.absent}
              </p>
              <p className="text-[11px] text-rose-700">ครั้งในเดือนนี้</p>
            </div>
          </div>

          {/* Visual Monthly Heatmap Calendar Strip */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">ปฏิทินกราฟิกรายวันประจำเดือน</h3>
              <span className="text-[11px] text-slate-500">แตะวันที่เพื่อดูรายละเอียด</span>
            </div>
            {monthlyStats.daysList.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                ยังไม่มีข้อมูลการเช็คชื่อในเดือนนี้
              </p>
            ) : (
              <>
                <div className="grid grid-cols-5 sm:grid-cols-7 gap-2">
                  {monthlyStats.daysList.map((d) => {
                    const toneClass =
                      d.rate >= 95
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : d.rate >= 85
                          ? 'bg-sky-50 border-sky-200 text-sky-900'
                          : d.rate >= 75
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-rose-50 border-rose-200 text-rose-900';
                    const barColor =
                      d.rate >= 95
                        ? 'bg-emerald-500'
                        : d.rate >= 85
                          ? 'bg-sky-500'
                          : d.rate >= 75
                            ? 'bg-amber-500'
                            : 'bg-rose-500';
                    return (
                      <button
                        key={d.dateKey}
                        type="button"
                        onClick={() => {
                          setDailyDate(d.dateKey);
                          setTimeframe('daily');
                        }}
                        className={`min-h-[54px] p-2 rounded-xl border flex flex-col justify-between text-left transition-transform active:scale-95 cursor-pointer ${toneClass}`}
                      >
                        <div className="flex items-center justify-between gap-1 w-full">
                          <span className="text-xs font-bold font-mono tabular-nums">
                            {d.dayNum}
                          </span>
                          <span className="text-[10px] font-mono tabular-nums font-semibold">
                            {d.rate.toFixed(0)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden mt-1">
                          <div
                            style={{ width: `${Math.max(8, d.rate)}%` }}
                            className={`h-full rounded-full ${barColor}`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                    ≥ 95% ดีมาก
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" />
                    85–94% ปกติ
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                    75–84% ควรติดตาม
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                    &lt; 75% เฝ้าระวัง
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Monthly Trend Area Chart */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">กราฟแนวโน้มอัตราเข้าเรียนรายเดือน</h3>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            {monthlyStats.daysList.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">ยังไม่มีข้อมูลกราฟ</p>
            ) : (
              <div className="w-full h-[220px]">
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={monthlyStats.daysList}>
                    <defs>
                      <linearGradient id="teacherMonthlyArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                    <Tooltip
                      formatter={(value) => [`${value ?? 0}%`, 'อัตราเข้าเรียน']}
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
                      fill="url(#teacherMonthlyArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Monthly Top Absent / Late Students */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">นักเรียนที่ขาด/สายสะสมในเดือนนี้</h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {monthlyStats.topStudents.length} คน
              </span>
            </div>
            {monthlyStats.topStudents.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs sm:text-sm text-emerald-700 font-medium">
                ไม่พบนักเรียนขาดหรือสายสะสมในเดือนนี้
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {monthlyStats.topStudents.map((item) => {
                  const stu = activeStudents.find((s) => s.id === item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!stu || !onSelectStudent}
                      onClick={() => stu && onSelectStudent?.(stu)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer disabled:cursor-default"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500">{item.room}</p>
                      </div>
                      <div className="text-right font-mono tabular-nums text-xs shrink-0 space-x-2">
                        {item.absent > 0 && (
                          <span className="font-bold text-rose-700">ขาด {item.absent}</span>
                        )}
                        {item.late > 0 && (
                          <span className="font-bold text-amber-700">สาย {item.late}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Low Attendance Risk Students (Homeroom only) */}
          {renderRiskStudentsCard(false)}
        </motion.div>
      )}

      {/* ==================== TAB 3: SEMESTER STATS ==================== */}
      {timeframe === 'semester' && (
        <motion.div
          key="stats-semester"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="space-y-4"
        >
          {/* Semester Attendance Tier Multi-Segment Donut Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                ภาพรวมเกณฑ์การเข้าเรียนตลอดภาคเรียน
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {semesterCode}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5">
              <MultiTierDonutGraphic
                centerValue={`${semesterStats.avgRate}%`}
                centerCaption="เข้าเรียนเฉลี่ย"
                segments={[
                  {
                    label: 'ดีเยี่ยม (>=90%)',
                    count: semesterStats.tierExcellent,
                    color: '#10B981',
                  },
                  {
                    label: 'ปกติ (80-89%)',
                    count: semesterStats.tierNormal,
                    color: '#0EA5E9',
                  },
                  {
                    label: 'เสี่ยง (<80%)',
                    count: semesterStats.tierRisk,
                    color: '#F43F5E',
                  },
                ]}
              />

              <div className="w-full flex-1 space-y-2.5">
                {[
                  {
                    label: 'มาเรียนดีเยี่ยม (≥ 90%)',
                    count: semesterStats.tierExcellent,
                    dot: 'bg-emerald-500',
                    text: 'text-emerald-800',
                  },
                  {
                    label: 'เกณฑ์ปกติ (80–89%)',
                    count: semesterStats.tierNormal,
                    dot: 'bg-sky-500',
                    text: 'text-sky-800',
                  },
                  {
                    label: 'เสี่ยงต่ำกว่าเกณฑ์ (< 80%)',
                    count: semesterStats.tierRisk,
                    dot: 'bg-rose-500',
                    text: 'text-rose-800',
                  },
                ].map((tier) => {
                  const totalTiers = Math.max(
                    1,
                    semesterStats.tierExcellent + semesterStats.tierNormal + semesterStats.tierRisk
                  );
                  const pct = Math.round((tier.count / totalTiers) * 100);
                  return (
                    <div key={tier.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <span className={`w-2.5 h-2.5 rounded-xs ${tier.dot}`} />
                          {tier.label}
                        </span>
                        <span className={`font-mono tabular-nums font-bold ${tier.text}`}>
                          {tier.count} คน ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${tier.dot}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Low Attendance Risk Students (Homeroom only) */}
          {renderRiskStudentsCard(false)}

          {/* Semester Weekly Trend Bar Graphic */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                กราฟแนวโน้มรายสัปดาห์ตลอดภาคเรียน
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                ขาด {semesterStats.absent} · สาย {semesterStats.late}
              </span>
            </div>
            {semesterStats.trendData.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                ยังไม่มีข้อมูลเพียงพอสำหรับกราฟภาคเรียน
              </p>
            ) : (
              <div className="w-full h-[220px]">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={semesterStats.trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                    <Tooltip
                      formatter={(value) => [`${value ?? 0}%`, 'เข้าเรียน']}
                      contentStyle={{
                        borderRadius: '12px',
                        borderColor: '#E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="rate" fill="#0F3D5E" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Classroom Comparison Bars */}
          {semesterStats.groupBars.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                เปรียบเทียบอัตราเข้าเรียนแต่ละห้องประจำชั้น
              </h3>
              <div className="space-y-3">
                {semesterStats.groupBars.map((bar) => (
                  <div key={bar.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 truncate">
                        {bar.label}{' '}
                        <span className="font-normal text-slate-400">· {bar.sub}</span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                        {bar.rate}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(4, bar.rate)}%` }}
                        className={`h-full rounded-full ${
                          bar.rate >= 90
                            ? 'bg-emerald-500'
                            : bar.rate >= 80
                              ? 'bg-sky-500'
                              : 'bg-rose-500'
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Compact Behavior Balance Graphic inside Semester View */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0F3D5E]" />
                <h3 className="text-sm font-bold text-slate-900">สรุปคะแนนความประพฤติในภาคเรียน</h3>
              </div>
              <span className="text-xs font-mono tabular-nums font-bold text-[#0F3D5E]">
                เฉลี่ย {behaviorOverview.avgBehaviorScore} คะแนน
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <p className="text-emerald-800 font-medium">เชิงบวก</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-900 mt-0.5">
                  +{behaviorOverview.meritPoints} คะแนน
                </p>
                <p className="text-[11px] text-emerald-700 font-mono tabular-nums">
                  {behaviorOverview.meritCount} รายการ
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                <p className="text-rose-800 font-medium">ต้องปรับปรุง</p>
                <p className="text-lg font-bold font-mono tabular-nums text-rose-900 mt-0.5">
                  -{behaviorOverview.demeritPoints} คะแนน
                </p>
                <p className="text-[11px] text-rose-700 font-mono tabular-nums">
                  {behaviorOverview.demeritCount} รายการ
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
