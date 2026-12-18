import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Award,
  Check,
  Download,
  Edit3,
  History,
  ListChecks,
  MinusCircle,
  Plus,
  PlusCircle,
  Power,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  BEHAVIOR_CATEGORIES,
  BehaviorCategory,
  BehaviorConductTier,
  BehaviorIndicator,
  BehaviorIndicatorType,
  BehaviorRecord,
  CURRENT_SEMESTER_CODE,
  DEFAULT_BEHAVIOR_BASE_SCORE,
  getBehaviorConductLevel,
  Student,
  StudentBehaviorSummary,
  UserProfile,
} from '../types/attendance';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import { formatThaiShortDate, getTodayDateKey } from '../utils/thaiDates';
import { BehaviorBalanceGraphic } from './MobileGraphics';
import { sanitizeSpreadsheetRows } from '../utils/sanitize';

interface BehaviorManageViewProps {
  currentUserProfile: UserProfile;
  students: Student[];
  classrooms: string[];
  indicators: BehaviorIndicator[];
  records: BehaviorRecord[];
  selectedDate: string;
  semesterCode: string;
  baseScore?: number;
  loading?: boolean;
  onSelectStudent: (student: Student) => void;
  onRecordBehaviors: (params: {
    dateKey: string;
    semesterCode: string;
    students: Student[];
    indicator: BehaviorIndicator;
    customPointsMagnitude?: number;
    note: string;
  }) => Promise<number>;
  onDeleteRecord: (record: BehaviorRecord) => Promise<void>;
  onUpsertIndicator: (params: {
    existingId?: string;
    code: string;
    title: string;
    category: BehaviorCategory;
    type: BehaviorIndicatorType;
    points: number;
    description: string;
    active?: boolean;
    sortOrder?: number;
  }) => Promise<void>;
  onToggleIndicatorActive: (indicator: BehaviorIndicator) => Promise<void>;
  onDeleteIndicator: (indicator: BehaviorIndicator) => Promise<void>;
  onSeedDefaultIndicators: () => Promise<number>;
  onSaveBaseScore?: (baseScore: number) => Promise<void>;
}

type BehaviorSubTab = 'scores' | 'logs' | 'indicators';

function getRecordTimestampMs(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0;
  if ('seconds' in raw && typeof (raw as { seconds: number }).seconds === 'number') {
    return (raw as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function BehaviorManageView({
  currentUserProfile,
  students,
  classrooms,
  indicators,
  records,
  selectedDate,
  semesterCode,
  baseScore = DEFAULT_BEHAVIOR_BASE_SCORE,
  loading = false,
  onSelectStudent,
  onRecordBehaviors,
  onDeleteRecord,
  onUpsertIndicator,
  onToggleIndicatorActive,
  onDeleteIndicator,
  onSeedDefaultIndicators,
  onSaveBaseScore,
}: BehaviorManageViewProps) {
  const isAdmin = currentUserProfile.role === 'admin';
  const canManageIndicators =
    currentUserProfile.role === 'admin' || currentUserProfile.role === 'student_affairs';
  const canRecordBehavior = currentUserProfile.role !== 'executive';

  const [subTab, setSubTab] = useState<BehaviorSubTab>('scores');
  const [searchTerm, setSearchTerm] = useState('');
  const [roomFilter, setRoomFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | BehaviorConductTier>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>(semesterCode || CURRENT_SEMESTER_CODE);
  const [logTypeFilter, setLogTypeFilter] = useState<'ALL' | BehaviorIndicatorType>('ALL');
  const [indicatorTypeFilter, setIndicatorTypeFilter] = useState<'ALL' | BehaviorIndicatorType>('ALL');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteRecordId, setConfirmDeleteRecordId] = useState<string | null>(null);
  const [confirmDeleteIndicatorId, setConfirmDeleteIndicatorId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick Record Modal State
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [recordType, setRecordType] = useState<BehaviorIndicatorType>('merit');
  const [selectedIndicatorId, setSelectedIndicatorId] = useState<string>('');
  const [customPointsInput, setCustomPointsInput] = useState<string>('');
  const [recordDateKey, setRecordDateKey] = useState<string>(selectedDate || getTodayDateKey());
  const [recordNote, setRecordNote] = useState('');
  const [recordModalRoom, setRecordModalRoom] = useState<string>('ALL');
  const [recordStudentSearch, setRecordStudentSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [savingRecord, setSavingRecord] = useState(false);

  // Indicator Editor Modal State
  const [indicatorModalOpen, setIndicatorModalOpen] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState<BehaviorIndicator | null>(null);
  const [indCode, setIndCode] = useState('');
  const [indTitle, setIndTitle] = useState('');
  const [indCategory, setIndCategory] = useState<BehaviorCategory>('ความประพฤติ');
  const [indType, setIndType] = useState<BehaviorIndicatorType>('merit');
  const [indPoints, setIndPoints] = useState('5');
  const [indDesc, setIndDesc] = useState('');
  const [savingIndicator, setSavingIndicator] = useState(false);

  // Base score setting state (Admin)
  const [baseScoreDraft, setBaseScoreDraft] = useState(String(baseScore));
  const [savingBaseScore, setSavingBaseScore] = useState(false);

  const activeStudents = useMemo(
    () => sortStudentsByClassAndNumber(students.filter((s) => s.active)),
    [students]
  );

  const sortedIndicators = useMemo(
    () =>
      [...indicators].sort((a, b) => {
        if (a.type !== b.type) return a.type === 'merit' ? -1 : 1;
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return a.code.localeCompare(b.code);
      }),
    [indicators]
  );

  const activeIndicators = useMemo(
    () => sortedIndicators.filter((i) => i.active),
    [sortedIndicators]
  );

  const availableSemesters = useMemo(() => {
    const set = new Set<string>([semesterCode || CURRENT_SEMESTER_CODE]);
    for (const r of records) {
      if (r.semesterCode) set.add(r.semesterCode);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records, semesterCode]);

  const scopedRecords = useMemo(() => {
    if (semesterFilter === 'ALL') return records;
    return records.filter((r) => r.semesterCode === semesterFilter);
  }, [records, semesterFilter]);

  const studentSummaries = useMemo<StudentBehaviorSummary[]>(() => {
    const recordsByStudent = new Map<string, BehaviorRecord[]>();
    for (const r of scopedRecords) {
      const list = recordsByStudent.get(r.studentId) || [];
      list.push(r);
      recordsByStudent.set(r.studentId, list);
    }

    return activeStudents.map((stu) => {
      const stuRecords = (recordsByStudent.get(stu.id) || []).sort((a, b) => {
        if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
        return getRecordTimestampMs(b.createdAt) - getRecordTimestampMs(a.createdAt);
      });

      let meritPoints = 0;
      let demeritPoints = 0;
      let meritCount = 0;
      let demeritCount = 0;

      for (const r of stuRecords) {
        if (r.pointsDelta > 0) {
          meritPoints += r.pointsDelta;
          meritCount += 1;
        } else {
          demeritPoints += Math.abs(r.pointsDelta);
          demeritCount += 1;
        }
      }

      const netScore = baseScore + meritPoints - demeritPoints;
      return {
        student: stu,
        baseScore,
        meritPoints,
        demeritPoints,
        netScore,
        meritCount,
        demeritCount,
        totalEvents: stuRecords.length,
        conduct: getBehaviorConductLevel(netScore),
        records: stuRecords,
      };
    });
  }, [activeStudents, scopedRecords, baseScore]);

  const filteredSummaries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return studentSummaries.filter((item) => {
      if (roomFilter !== 'ALL' && item.student.classroom !== roomFilter) return false;
      if (tierFilter !== 'ALL' && item.conduct.tier !== tierFilter) return false;
      if (q) {
        const hit =
          item.student.fullName.toLowerCase().includes(q) ||
          item.student.studentCode.toLowerCase().includes(q) ||
          item.student.classroom.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [studentSummaries, roomFilter, tierFilter, searchTerm]);

  const kpiStats = useMemo(() => {
    const scope =
      roomFilter === 'ALL'
        ? studentSummaries
        : studentSummaries.filter((s) => s.student.classroom === roomFilter);
    const total = scope.length;
    if (total === 0) {
      return { total: 0, avgScore: baseScore, excellentCount: 0, riskCount: 0 };
    }
    let sum = 0;
    let excellentCount = 0;
    let riskCount = 0;
    for (const s of scope) {
      sum += s.netScore;
      if (s.netScore >= 100) excellentCount += 1;
      if (s.netScore < 80) riskCount += 1;
    }
    return {
      total,
      avgScore: Math.round((sum / total) * 10) / 10,
      excellentCount,
      riskCount,
    };
  }, [studentSummaries, roomFilter, baseScore]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scopedRecords
      .filter((r) => {
        if (roomFilter !== 'ALL' && r.classroom !== roomFilter) return false;
        if (logTypeFilter !== 'ALL' && r.type !== logTypeFilter) return false;
        if (q) {
          const hit =
            r.studentName.toLowerCase().includes(q) ||
            r.studentCode.toLowerCase().includes(q) ||
            r.indicatorTitle.toLowerCase().includes(q) ||
            r.note.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
        return getRecordTimestampMs(b.createdAt) - getRecordTimestampMs(a.createdAt);
      });
  }, [scopedRecords, roomFilter, logTypeFilter, searchTerm]);

  const filteredIndicators = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedIndicators.filter((ind) => {
      if (indicatorTypeFilter !== 'ALL' && ind.type !== indicatorTypeFilter) return false;
      if (q) {
        const hit =
          ind.code.toLowerCase().includes(q) ||
          ind.title.toLowerCase().includes(q) ||
          ind.category.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [sortedIndicators, indicatorTypeFilter, searchTerm]);

  const modalIndicatorsByType = useMemo(
    () => activeIndicators.filter((i) => i.type === recordType),
    [activeIndicators, recordType]
  );

  const selectedIndicatorObj = useMemo(
    () => modalIndicatorsByType.find((i) => i.id === selectedIndicatorId) || modalIndicatorsByType[0] || null,
    [modalIndicatorsByType, selectedIndicatorId]
  );

  const modalFilteredStudents = useMemo(() => {
    const q = recordStudentSearch.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (recordModalRoom !== 'ALL' && s.classroom !== recordModalRoom) return false;
      if (q) {
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.studentCode.toLowerCase().includes(q) ||
          s.classroom.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeStudents, recordModalRoom, recordStudentSearch]);

  const openRecordModal = (opts?: {
    presetType?: BehaviorIndicatorType;
    presetStudent?: Student;
  }) => {
    const type = opts?.presetType || 'merit';
    const candidates = activeIndicators.filter((i) => i.type === type);
    const firstInd = candidates[0];
    setRecordType(type);
    setSelectedIndicatorId(firstInd?.id || '');
    setCustomPointsInput(firstInd ? String(firstInd.points) : '5');
    setRecordDateKey(selectedDate || getTodayDateKey());
    setRecordNote('');
    setRecordModalRoom(opts?.presetStudent?.classroom || (roomFilter !== 'ALL' ? roomFilter : 'ALL'));
    setRecordStudentSearch('');
    setSelectedStudentIds(opts?.presetStudent ? [opts.presetStudent.id] : []);
    setFeedback(null);
    setRecordModalOpen(true);
  };

  const handleRecordTypeSwitch = (nextType: BehaviorIndicatorType) => {
    setRecordType(nextType);
    const candidates = activeIndicators.filter((i) => i.type === nextType);
    const firstInd = candidates[0];
    setSelectedIndicatorId(firstInd?.id || '');
    setCustomPointsInput(firstInd ? String(firstInd.points) : '5');
  };

  const handleSelectIndicatorInModal = (id: string) => {
    setSelectedIndicatorId(id);
    const found = activeIndicators.find((i) => i.id === id);
    if (found) {
      setCustomPointsInput(String(found.points));
    }
  };

  const toggleStudentInModal = (studentId: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleSelectAllVisibleModalStudents = () => {
    const visibleIds = modalFilteredStudents.map((s) => s.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedStudentIds.includes(id));
    if (allSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleSubmitBehaviorRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIndicatorObj) {
      setFeedback({ type: 'error', text: 'ยังไม่มีตัวชี้วัดที่เปิดใช้งานในหมวดนี้ กรุณาสร้างตัวชี้วัดก่อนบันทึก' });
      return;
    }
    const targetStudents = activeStudents.filter((s) => selectedStudentIds.includes(s.id));
    if (targetStudents.length === 0) {
      setFeedback({ type: 'error', text: 'กรุณาเลือกนักเรียนอย่างน้อย 1 คน' });
      return;
    }

    const parsedMagnitude = Math.max(1, Math.min(100, Math.round(Number(customPointsInput) || selectedIndicatorObj.points)));
    setSavingRecord(true);
    setFeedback(null);
    try {
      const count = await onRecordBehaviors({
        dateKey: recordDateKey,
        semesterCode: semesterCode || CURRENT_SEMESTER_CODE,
        students: targetStudents,
        indicator: selectedIndicatorObj,
        customPointsMagnitude: parsedMagnitude,
        note: recordNote,
      });
      const signed = selectedIndicatorObj.type === 'merit' ? `+${parsedMagnitude}` : `-${parsedMagnitude}`;
      setFeedback({
        type: 'success',
        text: `บันทึกพฤติกรรม "${selectedIndicatorObj.title}" (${signed} คะแนน) ให้นักเรียน ${count} คนเรียบร้อยแล้ว`,
      });
      setRecordModalOpen(false);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกพฤติกรรมได้',
      });
    } finally {
      setSavingRecord(false);
    }
  };

  const openIndicatorModal = (existing?: BehaviorIndicator) => {
    setFeedback(null);
    if (existing) {
      setEditingIndicator(existing);
      setIndCode(existing.code);
      setIndTitle(existing.title);
      setIndCategory(existing.category);
      setIndType(existing.type);
      setIndPoints(String(existing.points));
      setIndDesc(existing.description);
    } else {
      const meritCount = indicators.filter((i) => i.type === 'merit').length;
      setEditingIndicator(null);
      setIndCode(`M${String(meritCount + 1).padStart(2, '0')}`);
      setIndTitle('');
      setIndCategory('จิตอาสา');
      setIndType('merit');
      setIndPoints('5');
      setIndDesc('');
    }
    setIndicatorModalOpen(true);
  };

  const handleSubmitIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIndicator(true);
    setFeedback(null);
    try {
      await onUpsertIndicator({
        existingId: editingIndicator?.id,
        code: indCode,
        title: indTitle,
        category: indCategory,
        type: indType,
        points: Number(indPoints) || 5,
        description: indDesc,
        active: editingIndicator?.active ?? true,
        sortOrder: editingIndicator?.sortOrder,
      });
      setFeedback({
        type: 'success',
        text: editingIndicator
          ? `อัปเดตตัวชี้วัด "${indTitle.trim()}" เรียบร้อยแล้ว`
          : `เพิ่มตัวชี้วัด "${indTitle.trim()}" เรียบร้อยแล้ว`,
      });
      setIndicatorModalOpen(false);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกตัวชี้วัดได้',
      });
    } finally {
      setSavingIndicator(false);
    }
  };

  const handleConfirmDeleteRecord = async (record: BehaviorRecord) => {
    setBusyId(record.id);
    setFeedback(null);
    try {
      await onDeleteRecord(record);
      setConfirmDeleteRecordId(null);
      setFeedback({
        type: 'success',
        text: `ลบรายการบันทึกพฤติกรรมของ ${record.studentName} เรียบร้อยแล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบรายการบันทึกพฤติกรรมได้',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteIndicator = async (indicator: BehaviorIndicator) => {
    setBusyId(indicator.id);
    setFeedback(null);
    try {
      await onDeleteIndicator(indicator);
      setConfirmDeleteIndicatorId(null);
      setFeedback({
        type: 'success',
        text: `ลบตัวชี้วัด [${indicator.code}] เรียบร้อยแล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบตัวชี้วัดได้',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedDefaultsClick = async () => {
    setBusyId('seed_defaults');
    setFeedback(null);
    try {
      const added = await onSeedDefaultIndicators();
      setFeedback({
        type: 'success',
        text:
          added > 0
            ? `โหลดตัวชี้วัดพฤติกรรมมาตรฐานเพิ่ม ${added} รายการเรียบร้อยแล้ว`
            : 'ตัวชี้วัดมาตรฐานทั้ง 10 รายการมีอยู่ในระบบครบแล้ว',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถโหลดตัวชี้วัดมาตรฐานได้',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveBaseScoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveBaseScore) return;
    const val = Math.max(50, Math.min(1000, Math.round(Number(baseScoreDraft) || DEFAULT_BEHAVIOR_BASE_SCORE)));
    setSavingBaseScore(true);
    setFeedback(null);
    try {
      await onSaveBaseScore(val);
      setBaseScoreDraft(String(val));
      setFeedback({
        type: 'success',
        text: `อัปเดตคะแนนพฤติกรรมตั้งต้นเป็น ${val} คะแนนเรียบร้อยแล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกคะแนนตั้งต้นได้',
      });
    } finally {
      setSavingBaseScore(false);
    }
  };

  const handleExportBehaviorExcel = () => {
    const summaryRows = filteredSummaries.map((item) => ({
      รหัสนักเรียน: item.student.studentCode,
      ชื่อนามสกุล: item.student.fullName,
      ห้องเรียน: item.student.classroom,
      เลขที่: item.student.numberInRoom,
      คะแนนตั้งต้น: item.baseScore,
      คะแนนเพิ่มสะสม: item.meritPoints,
      คะแนนหักสะสม: item.demeritPoints,
      คะแนนสุทธิ: item.netScore,
      ระดับพฤติกรรม: item.conduct.label,
      จำนวนครั้งที่บันทึก: item.totalEvents,
    }));

    const logRows = filteredLogs.map((r) => ({
      วันที่: r.dateKey,
      รหัสนักเรียน: r.studentCode,
      ชื่อนักเรียน: r.studentName,
      ห้องเรียน: r.classroom,
      ประเภท: r.type === 'merit' ? 'เชิงบวก (+)' : 'ต้องปรับปรุง (-)',
      หมวดหมู่: r.category,
      ตัวชี้วัด: r.indicatorTitle,
      คะแนน: r.pointsDelta,
      หมายเหตุ: r.note,
      ผู้บันทึก: r.recordedByName,
    }));

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet(sanitizeSpreadsheetRows(summaryRows));
    const wsLogs = XLSX.utils.json_to_sheet(sanitizeSpreadsheetRows(logRows));
    XLSX.utils.book_append_sheet(wb, wsSummary, 'คะแนนรายบุคคล');
    XLSX.utils.book_append_sheet(wb, wsLogs, 'ประวัติบันทึกพฤติกรรม');
    XLSX.writeFile(wb, `พฤติกรรมนักเรียน_${semesterFilter}_${getTodayDateKey()}.xlsx`);
  };

  const canDeleteRecord = (rec: BehaviorRecord) => {
    if (isAdmin || currentUserProfile.role === 'student_affairs') return true;
    if (currentUserProfile.role === 'advisor') {
      return (
        rec.recordedByUid === currentUserProfile.uid &&
        currentUserProfile.assignedRooms.includes(rec.classroom)
      );
    }
    return false;
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <BehaviorBalanceGraphic
        activeIndicatorsCount={activeIndicators.length}
        baseScore={baseScore}
      />

      {/* Top Header & Sub-navigation */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900">
            ระบบพฤติกรรมนักเรียนและตัวชี้วัดความประพฤติ
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            คะแนนตั้งต้น <span className="font-mono tabular-nums font-semibold text-slate-700">{baseScore}</span> คะแนน · ภาคเรียน {semesterCode} · ตัวชี้วัดที่เปิดใช้ {activeIndicators.length} รายการ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('scores')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === 'scores'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              คะแนนรายบุคคล
            </button>
            <button
              type="button"
              onClick={() => setSubTab('logs')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === 'logs'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4" />
              ประวัติบันทึก ({scopedRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('indicators')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === 'indicators'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-4 h-4" />
              ตัวชี้วัดพฤติกรรม ({indicators.length})
            </button>
          </div>

          {canRecordBehavior && (
            <button
              type="button"
              onClick={() => openRecordModal({ presetType: 'merit' })}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              บันทึกพฤติกรรม
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border p-4 flex items-center justify-between gap-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <Check className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">นักเรียนที่ประเมิน</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {kpiStats.total} <span className="text-sm font-normal text-slate-500">คน</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {roomFilter === 'ALL' ? 'ทุกห้องเรียนที่รับผิดชอบ' : `ห้องเรียน ${roomFilter}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">คะแนนพฤติกรรมเฉลี่ย</p>
          <p className="text-2xl font-bold text-[#0F3D5E] font-mono tabular-nums mt-1">
            {kpiStats.avgScore}{' '}
            <span className="text-sm font-normal text-slate-500">/ {baseScore}</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">คำนวณจากคะแนนตั้งต้นและรายการจริง</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">กลุ่มประพฤติดีเยี่ยม</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {kpiStats.excellentCount} <span className="text-sm font-normal text-slate-500">คน</span>
          </p>
          <p className="text-xs text-emerald-700 mt-1">คะแนนสุทธิ ≥ 100 คะแนน</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">กลุ่มเฝ้าระวัง / ต้องดูแล</p>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1">
            {kpiStats.riskCount} <span className="text-sm font-normal text-slate-500">คน</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">คะแนนต่ำกว่า 80 คะแนน</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                subTab === 'indicators'
                  ? 'ค้นหารหัสตัวชี้วัด ชื่อ หรือหมวดหมู่...'
                  : 'ค้นหาชื่อนักเรียน รหัส หรือห้องเรียน...'
              }
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-[#0F3D5E] focus:bg-white"
            />
          </div>

          {subTab !== 'indicators' && (
            <>
              <select
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                aria-label="กรองตามห้องเรียน"
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
              >
                <option value="ALL">ทุกห้องเรียน ({activeStudents.length} คน)</option>
                {classrooms.map((room) => (
                  <option key={room} value={room}>
                    ห้อง {room}
                  </option>
                ))}
              </select>

              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                aria-label="เลือกภาคเรียน"
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
              >
                <option value="ALL">ทุกภาคเรียน</option>
                {availableSemesters.map((sem) => (
                  <option key={sem} value={sem}>
                    ภาคเรียน {sem}
                  </option>
                ))}
              </select>
            </>
          )}

          {subTab === 'scores' && (
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'ALL' | BehaviorConductTier)}
              aria-label="กรองตามระดับพฤติกรรม"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
            >
              <option value="ALL">ทุกระดับพฤติกรรม</option>
              <option value="excellent">ดีเยี่ยม (≥ 100)</option>
              <option value="normal">ดี / ปกติ (80–99)</option>
              <option value="watch">เฝ้าระวัง (60–79)</option>
              <option value="critical">ต้องดูแลพิเศษ (&lt; 60)</option>
            </select>
          )}

          {subTab === 'logs' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'ALL', label: 'ทั้งหมด' },
                  { id: 'merit', label: 'เพิ่มคะแนน (+)' },
                  { id: 'demerit', label: 'หักคะแนน (-)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLogTypeFilter(opt.id)}
                  className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    logTypeFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {subTab === 'indicators' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  { id: 'ALL', label: 'ทั้งหมด' },
                  { id: 'merit', label: 'เชิงบวก (+)' },
                  { id: 'demerit', label: 'ต้องปรับปรุง (-)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIndicatorTypeFilter(opt.id)}
                  className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    indicatorTypeFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {subTab !== 'indicators' ? (
            <button
              type="button"
              onClick={handleExportBehaviorExcel}
              disabled={activeStudents.length === 0}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              ส่งออก Excel
            </button>
          ) : (
            canManageIndicators && (
              <>
                <button
                  type="button"
                  onClick={handleSeedDefaultsClick}
                  disabled={busyId === 'seed_defaults'}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#0F3D5E]" />
                  {busyId === 'seed_defaults' ? 'กำลังโหลด...' : 'โหลดตัวชี้วัดมาตรฐาน'}
                </button>
                <button
                  type="button"
                  onClick={() => openIndicatorModal()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มตัวชี้วัดใหม่
                </button>
              </>
            )
          )}
        </div>
      </div>

      {/* TAB 1: Individual Student Behavior Scores */}
      {subTab === 'scores' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-11 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredSummaries.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Award className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  ไม่พบข้อมูลนักเรียนตามเงื่อนไขที่เลือก
                </p>
                <p className="text-xs text-slate-500">
                  ลองเปลี่ยนคำค้นหา ห้องเรียน หรือระดับคะแนนพฤติกรรม
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-3">ห้อง / เลขที่</th>
                    <th className="text-left font-medium px-4 py-3">นักเรียน</th>
                    <th className="text-right font-medium px-4 py-3">ตั้งต้น</th>
                    <th className="text-right font-medium px-4 py-3">เพิ่ม (+)</th>
                    <th className="text-right font-medium px-4 py-3">หัก (-)</th>
                    <th className="text-right font-medium px-4 py-3">คะแนนสุทธิ</th>
                    <th className="text-left font-medium px-4 py-3">ระดับพฤติกรรม</th>
                    <th className="text-right font-medium px-4 py-3">จัดการรายบุคคล</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSummaries.map((item) => (
                    <tr key={item.student.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap font-mono tabular-nums text-slate-700">
                        {item.student.classroom} · #{item.student.numberInRoom}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectStudent(item.student)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-semibold text-slate-900 group-hover:text-[#0F3D5E] group-hover:underline">
                            {item.student.fullName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            รหัส {item.student.studentCode} · บันทึกแล้ว {item.totalEvents} ครั้ง
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                        {item.baseScore}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {item.meritPoints > 0 ? `+${item.meritPoints}` : '0'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-red-700 font-medium">
                        {item.demeritPoints > 0 ? `-${item.demeritPoints}` : '0'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-base font-bold text-slate-900">
                        {item.netScore}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${item.conduct.surfaceClass}`}
                        >
                          {item.conduct.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canRecordBehavior && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openRecordModal({
                                    presetType: 'merit',
                                    presetStudent: item.student,
                                  })
                                }
                                title="เพิ่มคะแนนความประพฤติ"
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <PlusCircle className="w-3.5 h-3.5" />
                                เพิ่ม
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openRecordModal({
                                    presetType: 'demerit',
                                    presetStudent: item.student,
                                  })
                                }
                                title="หักคะแนนความประพฤติ"
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <MinusCircle className="w-3.5 h-3.5" />
                                หัก
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectStudent(item.student)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            รายละเอียด
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Behavior Records History */}
      {subTab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {filteredLogs.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <History className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  ยังไม่มีประวัติการบันทึกพฤติกรรมในเงื่อนไขนี้
                </p>
                <p className="text-xs text-slate-500">
                  เมื่อครูบันทึกการเพิ่มหรือหักคะแนนตามตัวชี้วัด รายการทั้งหมดจะแสดงที่นี่แบบเรียลไทม์
                </p>
              </div>
              {canRecordBehavior && (
                <button
                  type="button"
                  onClick={() => openRecordModal({ presetType: 'merit' })}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  บันทึกพฤติกรรมรายการแรก
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-3">วันที่</th>
                    <th className="text-left font-medium px-4 py-3">นักเรียน / ห้อง</th>
                    <th className="text-left font-medium px-4 py-3">ตัวชี้วัดและหมวดหมู่</th>
                    <th className="text-right font-medium px-4 py-3">คะแนน</th>
                    <th className="text-left font-medium px-4 py-3">หมายเหตุ</th>
                    <th className="text-left font-medium px-4 py-3">ผู้บันทึก</th>
                    <th className="text-right font-medium px-4 py-3">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((rec) => {
                    const isConfirming = confirmDeleteRecordId === rec.id;
                    const allowDelete = canDeleteRecord(rec);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap font-mono tabular-nums text-slate-700">
                          {formatThaiShortDate(rec.dateKey)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{rec.studentName}</p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {rec.classroom} · รหัส {rec.studentCode}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{rec.indicatorTitle}</p>
                          <p className="text-xs text-slate-500">
                            {rec.category} · {rec.type === 'merit' ? 'เชิงบวก' : 'ต้องปรับปรุง'}
                          </p>
                        </td>
                        <td
                          className={`px-4 py-3 text-right whitespace-nowrap font-mono tabular-nums font-bold ${
                            rec.pointsDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {rec.pointsDelta > 0 ? `+${rec.pointsDelta}` : rec.pointsDelta}
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-[220px]">
                          {rec.note || <span className="text-slate-400">-</span>}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          {rec.recordedByName}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {allowDelete ? (
                            isConfirming ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busyId === rec.id}
                                  onClick={() => handleConfirmDeleteRecord(rec)}
                                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                                >
                                  {busyId === rec.id ? 'กำลังลบ...' : 'ยืนยันลบ'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRecordId(null)}
                                  className="min-h-[30px] px-2 py-1 rounded-lg border border-slate-200 text-slate-600 text-xs cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRecordId(rec.id)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                ลบ
                              </button>
                            )
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Configurable Behavior Indicators */}
      {subTab === 'indicators' && (
        <div className="space-y-4">
          {isAdmin && onSaveBaseScore && (
            <form
              onSubmit={handleSaveBaseScoreSubmit}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#0F3D5E]" />
                  กำหนดคะแนนพฤติกรรมตั้งต้นของโรงเรียน
                </h3>
                <p className="text-xs text-slate-500">
                  คะแนนเริ่มต้นที่นักเรียนทุกคนจะได้รับในแต่ละภาคเรียน ก่อนบวกเพิ่มหรือหักตามตัวชี้วัด (ค่ามาตรฐาน 100 คะแนน)
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  min={50}
                  max={1000}
                  value={baseScoreDraft}
                  onChange={(e) => setBaseScoreDraft(e.target.value)}
                  aria-label="คะแนนตั้งต้น"
                  className="w-28 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono tabular-nums text-right focus:outline-none focus:border-[#0F3D5E]"
                />
                <button
                  type="submit"
                  disabled={savingBaseScore}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  {savingBaseScore ? 'กำลังบันทึก...' : 'บันทึกคะแนนตั้งต้น'}
                </button>
              </div>
            </form>
          )}

          {!canManageIndicators && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs sm:text-sm text-slate-600">
              หน้านี้แสดงเกณฑ์ตัวชี้วัดพฤติกรรมของโรงเรียนเพื่อใช้อ้างอิงในการประเมินนักเรียน (ผู้ดูแลระบบหรือเจ้าหน้าที่งานกิจการนักเรียนเป็นผู้กำหนดและแก้ไขตัวชี้วัด)
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {filteredIndicators.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <ListChecks className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800">
                    ยังไม่มีตัวชี้วัดพฤติกรรมในระบบ
                  </p>
                  <p className="text-xs text-slate-500">
                    กด &ldquo;โหลดตัวชี้วัดมาตรฐาน&rdquo; เพื่อเริ่มต้นด้วยชุดตัวชี้วัด 10 ข้อ หรือเพิ่มตัวชี้วัดเอง
                  </p>
                </div>
                {canManageIndicators && (
                  <button
                    type="button"
                    onClick={handleSeedDefaultsClick}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F3D5E] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    โหลดตัวชี้วัดมาตรฐาน 10 รายการ
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-4 py-3">รหัส</th>
                      <th className="text-left font-medium px-4 py-3">ชื่อตัวชี้วัดพฤติกรรม</th>
                      <th className="text-left font-medium px-4 py-3">หมวดหมู่</th>
                      <th className="text-left font-medium px-4 py-3">ประเภท</th>
                      <th className="text-right font-medium px-4 py-3">น้ำหนักคะแนน</th>
                      <th className="text-left font-medium px-4 py-3">สถานะ</th>
                      {canManageIndicators && (
                        <th className="text-right font-medium px-4 py-3">จัดการ</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredIndicators.map((ind) => {
                      const isConfirmingDel = confirmDeleteIndicatorId === ind.id;
                      return (
                        <tr key={ind.id} className={!ind.active ? 'bg-slate-50/60 opacity-75' : 'hover:bg-slate-50/70'}>
                          <td className="px-4 py-3 whitespace-nowrap font-mono font-semibold text-slate-800">
                            {ind.code}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{ind.title}</p>
                            {ind.description && (
                              <p className="text-xs text-slate-500 mt-0.5">{ind.description}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                            {ind.category}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-semibold ${
                                ind.type === 'merit'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-red-50 border-red-200 text-red-800'
                              }`}
                            >
                              {ind.type === 'merit' ? 'พฤติกรรมเชิงบวก' : 'ต้องปรับปรุง'}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-3 text-right whitespace-nowrap font-mono tabular-nums font-bold ${
                              ind.type === 'merit' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {ind.type === 'merit' ? `+${ind.points}` : `-${ind.points}`}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs">
                            <span className={ind.active ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                              {ind.active ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}
                            </span>
                          </td>
                          {canManageIndicators && (
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openIndicatorModal(ind)}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  แก้ไข
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onToggleIndicatorActive(ind)}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Power className="w-3.5 h-3.5" />
                                  {ind.active ? 'ปิด' : 'เปิด'}
                                </button>
                                {isAdmin &&
                                  (isConfirmingDel ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={busyId === ind.id}
                                        onClick={() => handleConfirmDeleteIndicator(ind)}
                                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer"
                                      >
                                        ยืนยันลบ
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteIndicatorId(null)}
                                        className="min-h-[32px] px-2 py-1 rounded-lg border border-slate-200 text-slate-600 text-xs cursor-pointer"
                                      >
                                        ยกเลิก
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteIndicatorId(ind.id)}
                                      className="min-h-[32px] px-2 py-1 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-500 hover:text-red-700 text-xs cursor-pointer"
                                      aria-label={`ลบตัวชี้วัด ${ind.code}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ))}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Record Student Behavior (Single or Batch) */}
      {recordModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-behavior-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 id="record-behavior-title" className="text-base sm:text-lg font-bold text-slate-900">
                  บันทึกคะแนนพฤติกรรมนักเรียน
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  เลือกตัวชี้วัดและนักเรียนที่ต้องการบันทึก (เลือกได้ 1 คนหรือหลายคนพร้อมกัน)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecordModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBehaviorRecord} className="p-6 overflow-y-auto space-y-4 flex-1">
              {/* Type Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleRecordTypeSwitch('merit')}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    recordType === 'merit'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <PlusCircle className="w-4 h-4" />
                  พฤติกรรมเชิงบวก (+คะแนน)
                </button>
                <button
                  type="button"
                  onClick={() => handleRecordTypeSwitch('demerit')}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    recordType === 'demerit'
                      ? 'bg-red-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <MinusCircle className="w-4 h-4" />
                  พฤติกรรมต้องปรับปรุง (-คะแนน)
                </button>
              </div>

              <div className="grid sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ตัวชี้วัดพฤติกรรม
                  </label>
                  <select
                    value={selectedIndicatorObj?.id || ''}
                    onChange={(e) => handleSelectIndicatorInModal(e.target.value)}
                    required
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:border-[#0F3D5E]"
                  >
                    {modalIndicatorsByType.length === 0 ? (
                      <option value="">ยังไม่มีตัวชี้วัดที่เปิดใช้งานในหมวดนี้</option>
                    ) : (
                      modalIndicatorsByType.map((ind) => (
                        <option key={ind.id} value={ind.id}>
                          [{ind.code}] {ind.title} ({ind.type === 'merit' ? `+${ind.points}` : `-${ind.points}`})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    คะแนน ({recordType === 'merit' ? 'เพิ่ม +' : 'หัก -'})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={customPointsInput}
                    onChange={(e) => setCustomPointsInput(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono tabular-nums text-right focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วันที่เกิดเหตุการณ์ / บันทึก
                  </label>
                  <input
                    type="date"
                    required
                    value={recordDateKey}
                    max={getTodayDateKey()}
                    onChange={(e) => setRecordDateKey(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
                <div className="sm:col-span-8">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รายละเอียด / หมายเหตุเพิ่มเติม (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={recordNote}
                    onChange={(e) => setRecordNote(e.target.value)}
                    placeholder="เช่น ช่วยจัดสถานที่ประชุมผู้ปกครอง หรือ ตักเตือนครั้งที่ 1"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
              </div>

              {/* Multi-select Students Box */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    เลือกนักเรียน (เลือกแล้ว{' '}
                    <span className="font-mono tabular-nums text-[#0F3D5E]">
                      {selectedStudentIds.length}
                    </span>{' '}
                    คน)
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      value={recordModalRoom}
                      onChange={(e) => setRecordModalRoom(e.target.value)}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="ALL">ทุกห้อง</option>
                      {classrooms.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleSelectAllVisibleModalStudents}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      เลือก/ยกเลิกทั้งรายการ
                    </button>
                  </div>
                </div>

                <div className="p-2.5 border-b border-slate-100">
                  <input
                    type="text"
                    value={recordStudentSearch}
                    onChange={(e) => setRecordStudentSearch(e.target.value)}
                    placeholder="ค้นหาชื่อหรือรหัสนักเรียน..."
                    className="w-full min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {modalFilteredStudents.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">ไม่พบนักเรียน</p>
                  ) : (
                    modalFilteredStudents.map((stu) => {
                      const checked = selectedStudentIds.includes(stu.id);
                      return (
                        <label
                          key={stu.id}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                            checked ? 'bg-[#0F3D5E]/5' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStudentInModal(stu.id)}
                              className="w-4 h-4 accent-[#0F3D5E] rounded cursor-pointer"
                            />
                            <span className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                              {stu.fullName}
                            </span>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                            {stu.classroom} · #{stu.numberInRoom}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecordModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingRecord || !selectedIndicatorObj || selectedStudentIds.length === 0}
                  className={`min-h-[42px] px-5 py-2 rounded-xl text-white text-sm font-medium disabled:opacity-50 cursor-pointer ${
                    recordType === 'merit'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-red-700 hover:bg-red-800'
                  }`}
                >
                  {savingRecord
                    ? 'กำลังบันทึก...'
                    : `บันทึก (${selectedStudentIds.length} คน)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Behavior Indicator */}
      {indicatorModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="indicator-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 id="indicator-modal-title" className="text-base sm:text-lg font-bold text-slate-900">
                {editingIndicator ? 'แก้ไขตัวชี้วัดพฤติกรรม' : 'เพิ่มตัวชี้วัดพฤติกรรมใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setIndicatorModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitIndicator} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสตัวชี้วัด (เช่น M06, D06)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={indCode}
                    onChange={(e) => setIndCode(e.target.value.toUpperCase())}
                    placeholder="M06"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono uppercase focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ประเภท
                  </label>
                  <select
                    value={indType}
                    onChange={(e) => setIndType(e.target.value as BehaviorIndicatorType)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-[#0F3D5E]"
                  >
                    <option value="merit">พฤติกรรมเชิงบวก (+คะแนน)</option>
                    <option value="demerit">ต้องปรับปรุง (-คะแนน)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อตัวชี้วัดพฤติกรรม
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={indTitle}
                  onChange={(e) => setIndTitle(e.target.value)}
                  placeholder="เช่น ช่วยเหลือดูแลความสะอาดห้องสมุด"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หมวดหมู่
                  </label>
                  <select
                    value={indCategory}
                    onChange={(e) => setIndCategory(e.target.value as BehaviorCategory)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-[#0F3D5E]"
                  >
                    {BEHAVIOR_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ค่าน้ำหนักคะแนน (1–100)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100}
                    value={indPoints}
                    onChange={(e) => setIndPoints(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono tabular-nums text-right focus:outline-none focus:border-[#0F3D5E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  คำอธิบายเกณฑ์การประเมิน (ไม่บังคับ)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={indDesc}
                  onChange={(e) => setIndDesc(e.target.value)}
                  placeholder="ระบุรายละเอียดหรือเงื่อนไขประกอบการพิจารณา..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:border-[#0F3D5E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIndicatorModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingIndicator}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  {savingIndicator ? 'กำลังบันทึก...' : editingIndicator ? 'บันทึกการแก้ไข' : 'เพิ่มตัวชี้วัด'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
