import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Award,
  Check,
  ChevronRight,
  Download,
  Edit3,
  History,
  ListChecks,
  Lock,
  MinusCircle,
  Plus,
  PlusCircle,
  Power,
  Search,
  ShieldAlert,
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
  PdpaConsentRecord,
  Student,
  StudentBehaviorSummary,
  UserProfile,
} from '../types/attendance';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import { formatThaiShortDate, getTodayDateKey } from '../utils/thaiDates';
import { BehaviorBalanceGraphic } from './MobileGraphics';
import { BehaviorQuickPickerModal } from './BehaviorQuickPickerModal';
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
  isSemesterLocked?: boolean;
  pdpaConsentsByStudent?: Record<string, PdpaConsentRecord>;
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
  onBehaviorTapEffect?: (type: BehaviorIndicatorType, label?: string) => void;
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
  isSemesterLocked = false,
  pdpaConsentsByStudent,
  onSelectStudent,
  onRecordBehaviors,
  onDeleteRecord,
  onUpsertIndicator,
  onToggleIndicatorActive,
  onDeleteIndicator,
  onSeedDefaultIndicators,
  onSaveBaseScore,
  onBehaviorTapEffect,
}: BehaviorManageViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const isAdmin = currentUserProfile.role === 'admin';
  const readOnlyArchive = Boolean(isSemesterLocked && !isAdmin);
  const canManageIndicators =
    (currentUserProfile.role === 'admin' || currentUserProfile.role === 'student_affairs') &&
    !readOnlyArchive;
  const canRecordBehavior = currentUserProfile.role !== 'executive' && !readOnlyArchive;

  const [subTab, setSubTab] = useState<BehaviorSubTab>('scores');
  const [searchTerm, setSearchTerm] = useState('');
  const [roomFilter, setRoomFilter] = useState<string>('ALL');
  const [tierFilter, setTierFilter] = useState<'ALL' | 'risk' | BehaviorConductTier>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>(semesterCode || CURRENT_SEMESTER_CODE);
  const [logTypeFilter, setLogTypeFilter] = useState<'ALL' | BehaviorIndicatorType>('ALL');
  const [indicatorTypeFilter, setIndicatorTypeFilter] = useState<'ALL' | BehaviorIndicatorType>('ALL');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteRecordId, setConfirmDeleteRecordId] = useState<string | null>(null);
  const [confirmDeleteIndicatorId, setConfirmDeleteIndicatorId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pickerStudentId, setPickerStudentId] = useState<string | null>(null);
  const [recentPop, setRecentPop] = useState<{
    studentId: string;
    type: BehaviorIndicatorType;
    signedLabel: string;
    key: number;
  } | null>(null);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
    };
  }, []);

  const triggerPopEffect = (
    studentId: string,
    type: BehaviorIndicatorType,
    signedLabel: string
  ) => {
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
    }
    const popKey = Date.now();
    setRecentPop({ studentId, type, signedLabel, key: popKey });
    popTimerRef.current = window.setTimeout(() => {
      popTimerRef.current = null;
      setRecentPop((prev) => (prev?.key === popKey ? null : prev));
    }, 1350);
  };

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
      if (tierFilter === 'risk') {
        if (item.netScore >= 80) return false;
      } else if (tierFilter !== 'ALL' && item.conduct.tier !== tierFilter) {
        return false;
      }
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
      return {
        total: 0,
        avgScore: baseScore,
        excellentCount: 0,
        normalCount: 0,
        watchCount: 0,
        criticalCount: 0,
        riskCount: 0,
        meritEvents: 0,
        demeritEvents: 0,
      };
    }
    let sum = 0;
    let excellentCount = 0;
    let normalCount = 0;
    let watchCount = 0;
    let criticalCount = 0;
    let riskCount = 0;
    let meritEvents = 0;
    let demeritEvents = 0;
    for (const s of scope) {
      sum += s.netScore;
      meritEvents += s.meritCount;
      demeritEvents += s.demeritCount;
      if (s.conduct.tier === 'excellent') excellentCount += 1;
      else if (s.conduct.tier === 'normal') normalCount += 1;
      else if (s.conduct.tier === 'watch') watchCount += 1;
      else criticalCount += 1;
      if (s.netScore < 80) riskCount += 1;
    }
    return {
      total,
      avgScore: Math.round((sum / total) * 10) / 10,
      excellentCount,
      normalCount,
      watchCount,
      criticalCount,
      riskCount,
      meritEvents,
      demeritEvents,
    };
  }, [studentSummaries, roomFilter, baseScore]);

  const pickerSummary = useMemo(
    () => studentSummaries.find((s) => s.student.id === pickerStudentId) || null,
    [studentSummaries, pickerStudentId]
  );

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
    if (readOnlyArchive) return;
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
    if (readOnlyArchive) return;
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
      if (targetStudents.length === 1) {
        triggerPopEffect(targetStudents[0].id, selectedIndicatorObj.type, signed);
      }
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

  const handleQuickPickerSave = async (params: {
    indicator: BehaviorIndicator;
    customPointsMagnitude: number;
    dateKey: string;
    note: string;
  }) => {
    if (!pickerSummary || readOnlyArchive) return;
    setSavingRecord(true);
    setFeedback(null);
    try {
      await onRecordBehaviors({
        dateKey: params.dateKey,
        semesterCode: semesterCode || CURRENT_SEMESTER_CODE,
        students: [pickerSummary.student],
        indicator: params.indicator,
        customPointsMagnitude: params.customPointsMagnitude,
        note: params.note,
      });
      const signed =
        params.indicator.type === 'merit'
          ? `+${params.customPointsMagnitude}`
          : `-${params.customPointsMagnitude}`;
      triggerPopEffect(pickerSummary.student.id, params.indicator.type, signed);
      setFeedback({
        type: 'success',
        text: `บันทึก "${params.indicator.title}" (${signed} คะแนน) ให้ ${pickerSummary.student.fullName} เรียบร้อยแล้ว`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกพฤติกรรมได้',
      });
      throw err;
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
    if (readOnlyArchive) return false;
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
        avgScore={kpiStats.avgScore}
        totalStudents={kpiStats.total}
        excellentCount={kpiStats.excellentCount}
        normalCount={kpiStats.normalCount}
        watchCount={kpiStats.watchCount}
        criticalCount={kpiStats.criticalCount}
        meritEvents={kpiStats.meritEvents}
        demeritEvents={kpiStats.demeritEvents}
      />

      {/* Top Header & Sub-navigation */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="space-y-0.5 sm:space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            ระบบพฤติกรรมนักเรียนและตัวชี้วัดความประพฤติ
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            <span className="xl:hidden">แตะชื่อนักเรียนเพื่อเพิ่ม/หักคะแนนอย่างรวดเร็ว</span>
            <span className="hidden xl:inline">
              คะแนนตั้งต้น <span className="font-mono tabular-nums font-semibold text-slate-700">{baseScore}</span> คะแนน · ภาคเรียน {semesterCode} · ตัวชี้วัดที่เปิดใช้ {activeIndicators.length} รายการ
            </span>
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
            <motion.button
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              type="button"
              onClick={() => setSubTab('scores')}
              className={`min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === 'scores'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">คะแนน</span>
              <span className="hidden sm:inline">คะแนนรายบุคคล</span>
            </motion.button>
            <motion.button
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              type="button"
              onClick={() => setSubTab('logs')}
              className={`min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === 'logs'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">ประวัติ ({scopedRecords.length})</span>
              <span className="hidden sm:inline">ประวัติบันทึก ({scopedRecords.length})</span>
            </motion.button>
            <motion.button
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              type="button"
              onClick={() => setSubTab('indicators')}
              className={`min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === 'indicators'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">ตัวชี้วัด ({indicators.length})</span>
              <span className="hidden sm:inline">ตัวชี้วัดพฤติกรรม ({indicators.length})</span>
            </motion.button>
          </div>

          {canRecordBehavior && (
            <motion.button
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              type="button"
              onClick={() => openRecordModal({ presetType: 'merit' })}
              className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              บันทึกพฤติกรรม
            </motion.button>
          )}
        </div>
      </div>

      {readOnlyArchive && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-950 flex items-center gap-3">
          <Lock className="w-5 h-5 text-rose-700 shrink-0" />
          <div>
            <p className="font-semibold">ภาคเรียนนี้ถูกปิดและล็อกข้อมูลถาวรแล้ว (โหมดอ่านอย่างเดียว)</p>
            <p className="text-xs text-rose-800 mt-0.5">
              ผู้ดูแลระบบได้ปิดภาคเรียนนี้แล้ว จึงไม่สามารถบันทึกหรือลบรายการคะแนนพฤติกรรมเพิ่มเติมได้
            </p>
          </div>
        </div>
      )}

      {/* Animated Feedback Toast (matching RollCallView) */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-2xl border p-4 flex items-center justify-between gap-3 text-sm ${
              feedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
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
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
              aria-label="ปิดการแจ้งเตือน"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive 4-Column Status Filter Strip (matching RollCallView on Phone/Tablet & Desktop) */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 xl:gap-3">
        {(
          [
            {
              key: 'ALL' as const,
              label: 'นักเรียนที่ประเมิน',
              shortLabel: 'ทั้งหมด',
              count: kpiStats.total,
              sub: roomFilter === 'ALL' ? 'ทุกห้องเรียนที่รับผิดชอบ' : `ห้องเรียน ${roomFilter}`,
              textClass: 'text-slate-900',
              activeBorder: 'border-[#0F3D5E]/50 bg-sky-50/70 ring-2 ring-[#0F3D5E]/15',
              barClass: 'bg-[#0F3D5E]',
              pct: 100,
            },
            {
              key: 'excellent' as const,
              label: 'ดีเยี่ยม (≥100)',
              shortLabel: 'ดีเยี่ยม',
              count: kpiStats.excellentCount,
              sub: 'คะแนนสุทธิ ≥ 100 คะแนน',
              textClass: 'text-emerald-700',
              activeBorder: 'border-emerald-400 bg-emerald-50/80 ring-2 ring-emerald-500/20',
              barClass: 'bg-emerald-600',
              pct: kpiStats.total > 0 ? Math.round((kpiStats.excellentCount / kpiStats.total) * 100) : 0,
            },
            {
              key: 'normal' as const,
              label: 'ดี / ปกติ (80–99)',
              shortLabel: 'ปกติ',
              count: kpiStats.normalCount,
              sub: `ค่าเฉลี่ย ${kpiStats.avgScore} / ${baseScore}`,
              textClass: 'text-sky-700',
              activeBorder: 'border-sky-400 bg-sky-50/80 ring-2 ring-sky-500/20',
              barClass: 'bg-sky-600',
              pct: kpiStats.total > 0 ? Math.round((kpiStats.normalCount / kpiStats.total) * 100) : 0,
            },
            {
              key: 'risk' as const,
              label: 'เฝ้าระวัง (<80)',
              shortLabel: 'ดูแล',
              count: kpiStats.riskCount,
              sub: `เฝ้าระวัง ${kpiStats.watchCount} · พิเศษ ${kpiStats.criticalCount}`,
              textClass: 'text-amber-700',
              activeBorder: 'border-amber-400 bg-amber-50/80 ring-2 ring-amber-500/20',
              barClass: 'bg-amber-500',
              pct: kpiStats.total > 0 ? Math.round((kpiStats.riskCount / kpiStats.total) * 100) : 0,
            },
          ] as const
        ).map((card) => {
          const isSelected = tierFilter === card.key && subTab === 'scores';
          return (
            <motion.button
              key={card.key}
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => {
                setSubTab('scores');
                setTierFilter((prev) =>
                  card.key === 'ALL' ? 'ALL' : prev === card.key ? 'ALL' : card.key
                );
              }}
              aria-pressed={isSelected}
              className={`text-left rounded-xl xl:rounded-2xl border p-2.5 sm:p-3 xl:p-4 transition-all cursor-pointer space-y-1 xl:space-y-2 ${
                isSelected && card.key !== 'ALL'
                  ? card.activeBorder
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
              }`}
            >
              <span className="block text-[11px] sm:text-xs font-medium text-slate-600 truncate">
                <span className="sm:hidden">{card.shortLabel}</span>
                <span className="hidden sm:inline">{card.label}</span>
              </span>
              <div className="flex items-baseline justify-between gap-1">
                <p className={`text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums ${card.textClass}`}>
                  {card.count}
                  <span className="hidden xl:inline text-xs font-normal text-slate-500 ml-1.5 font-sans">
                    คน
                  </span>
                </p>
                <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-slate-400">
                  {card.pct}%
                </span>
              </div>
              <p className="hidden xl:block text-xs text-slate-500 truncate">{card.sub}</p>
              <div className="hidden xl:block h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: `${card.pct}%` }}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3, ease: 'easeOut' }}
                  className={`h-full rounded-full ${card.barClass}`}
                />
              </div>
            </motion.button>
          );
        })}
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
              onChange={(e) => setTierFilter(e.target.value as 'ALL' | 'risk' | BehaviorConductTier)}
              aria-label="กรองตามระดับพฤติกรรม"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#0F3D5E]"
            >
              <option value="ALL">ทุกระดับพฤติกรรม</option>
              <option value="excellent">ดีเยี่ยม (≥ 100)</option>
              <option value="normal">ดี / ปกติ (80–99)</option>
              <option value="risk">เฝ้าระวัง / ต้องดูแล (&lt; 80)</option>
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
            <>
              {/* Phone & Tablet (< xl): Touch-first Roster with RollCallView Pop Effects */}
              <div className="xl:hidden divide-y divide-slate-100">
                {filteredSummaries.map((item) => {
                  const popEffect =
                    recentPop?.studentId === item.student.id ? recentPop : null;
                  const tileToneClass =
                    item.conduct.tier === 'excellent'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : item.conduct.tier === 'normal'
                        ? 'border-sky-200 bg-sky-50 text-sky-800'
                        : item.conduct.tier === 'watch'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-red-200 bg-red-50 text-red-800';
                  const popRingClass =
                    popEffect?.type === 'merit'
                      ? 'ring-4 ring-emerald-400/50'
                      : popEffect?.type === 'demerit'
                        ? 'ring-4 ring-red-400/50'
                        : '';
                  const popBadgeClass =
                    popEffect?.type === 'merit'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-red-600 text-white';

                  return (
                    <div
                      key={item.student.id}
                      className="px-3.5 py-3 sm:px-5 sm:py-3.5 hover:bg-slate-50/70 transition-colors relative"
                    >
                      <button
                        type="button"
                        onClick={() => setPickerStudentId(item.student.id)}
                        className="group w-full text-left flex items-center gap-3 sm:gap-3.5 rounded-xl p-1 -m-1 hover:bg-slate-100/80 transition-colors cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <motion.div
                            animate={
                              popEffect && !prefersReducedMotion
                                ? { scale: [1, 1.16, 1] }
                                : { scale: 1 }
                            }
                            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition-colors ${tileToneClass} ${popRingClass}`}
                          >
                            <span className="text-sm font-bold font-mono tabular-nums">
                              {item.student.numberInRoom}
                            </span>
                          </motion.div>

                          {popEffect && (
                            <motion.span
                              key={popEffect.key}
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 1 }
                                  : { opacity: 0, y: 2, scale: 0.85 }
                              }
                              animate={
                                prefersReducedMotion
                                  ? { opacity: 1 }
                                  : { opacity: 1, y: -10, scale: 1 }
                              }
                              transition={{ duration: 0.16 }}
                              className={`pointer-events-none absolute -top-2 -right-3 px-1.5 py-0.5 rounded-md text-[10px] font-bold shadow-xs inline-flex items-center gap-0.5 whitespace-nowrap ${popBadgeClass}`}
                            >
                              <Check className="w-2.5 h-2.5" />
                              {popEffect.signedLabel}
                            </motion.span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm sm:text-base font-semibold text-slate-900 group-hover:text-[#0F3D5E] transition-colors truncate">
                            {item.student.fullName}
                          </p>
                          <div className="flex items-center gap-x-1.5 text-xs text-slate-500 mt-0.5 truncate">
                            <span className="shrink-0">{item.student.classroom}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums shrink-0">
                              รหัส {item.student.studentCode}
                            </span>
                            {item.meritPoints > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-emerald-700 font-medium shrink-0">
                                  +{item.meritPoints}
                                </span>
                              </>
                            )}
                            {item.demeritPoints > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-red-700 font-medium shrink-0">
                                  -{item.demeritPoints}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 pl-1">
                          <div className="text-right">
                            <p className="text-base font-bold font-mono tabular-nums text-slate-900 leading-none">
                              {item.netScore}
                            </p>
                            <p
                              className={`text-[10px] font-semibold mt-0.5 whitespace-nowrap ${
                                item.conduct.tier === 'excellent'
                                  ? 'text-emerald-700'
                                  : item.conduct.tier === 'normal'
                                    ? 'text-sky-700'
                                    : item.conduct.tier === 'watch'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                              }`}
                            >
                              {item.conduct.label}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#0F3D5E] transition-colors" />
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop (xl+): Preserved full data table */}
              <div className="hidden xl:block overflow-x-auto">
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
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-slate-900 group-hover:text-[#0F3D5E] group-hover:underline">
                              {item.student.fullName}
                            </p>
                            {pdpaConsentsByStudent?.[item.student.id]?.consentStatus === 'declined' && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-medium"
                                title="ผู้ปกครองไม่ยินยอม PDPA"
                              >
                                <ShieldAlert className="w-3 h-3" />
                                PDPA: ไม่ยินยอม
                              </span>
                            )}
                          </div>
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
            </>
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
            <>
              {/* Mobile & Tablet (< xl): Compact touch-friendly behavior log cards */}
              <div className="xl:hidden divide-y divide-slate-100">
                {filteredLogs.map((rec) => {
                  const isConfirming = confirmDeleteRecordId === rec.id;
                  const allowDelete = canDeleteRecord(rec);
                  return (
                    <div key={rec.id} className="px-4 py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {rec.studentName}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {formatThaiShortDate(rec.dateKey)} · {rec.classroom}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-xl font-mono tabular-nums text-xs font-bold shrink-0 ${
                            rec.pointsDelta > 0
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                              : 'bg-red-50 border border-red-200 text-red-700'
                          }`}
                        >
                          {rec.pointsDelta > 0 ? `+${rec.pointsDelta}` : rec.pointsDelta}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-800">{rec.indicatorTitle}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="truncate">
                          {rec.category} · โดย {rec.recordedByName}
                        </span>
                        {allowDelete &&
                          (isConfirming ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyId === rec.id}
                                onClick={() => handleConfirmDeleteRecord(rec)}
                                className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-red-600 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                              >
                                {busyId === rec.id ? 'กำลังลบ...' : 'ยืนยันลบ'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRecordId(null)}
                                className="min-h-[28px] px-2 py-0.5 rounded-lg border border-slate-200 text-slate-600 text-xs cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRecordId(rec.id)}
                              className="inline-flex items-center gap-1 text-red-600 font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              ลบ
                            </button>
                          ))}
                      </div>
                      {rec.note && (
                        <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-1.5">
                          {rec.note}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop (xl+): Preserved table */}
              <div className="hidden xl:block overflow-x-auto">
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
            </>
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
              <>
                {/* Mobile & Tablet (< xl): Touch-friendly indicator cards */}
                <div className="xl:hidden divide-y divide-slate-100">
                  {filteredIndicators.map((ind) => (
                    <div
                      key={ind.id}
                      className={`px-4 py-3.5 space-y-2 ${!ind.active ? 'bg-slate-50/60 opacity-75' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0F3D5E]">
                              {ind.code}
                            </span>
                            <span className="text-xs text-slate-500">{ind.category}</span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 mt-0.5">{ind.title}</p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-xl font-mono tabular-nums text-xs font-bold shrink-0 ${
                            ind.type === 'merit'
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                              : 'bg-red-50 border border-red-200 text-red-700'
                          }`}
                        >
                          {ind.type === 'merit' ? `+${ind.points}` : `-${ind.points}`}
                        </span>
                      </div>
                      {ind.description && (
                        <p className="text-xs text-slate-500">{ind.description}</p>
                      )}
                      {canManageIndicators && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className={ind.active ? 'text-xs text-emerald-700 font-medium' : 'text-xs text-slate-400'}>
                            {ind.active ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openIndicatorModal(ind)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              แก้ไข
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleIndicatorActive(ind)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Power className="w-3.5 h-3.5" />
                              {ind.active ? 'ปิด' : 'เปิด'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop (xl+): Preserved table */}
                <div className="hidden xl:block overflow-x-auto">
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
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal: Record Student Behavior (Single or Batch) */}
      <AnimatePresence>
        {recordModalOpen && (
          <motion.div
            key="record-behavior-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-behavior-title"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white/95 backdrop-blur-md border border-white/80 rounded-[28px] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-[0_24px_64px_-12px_rgba(15,23,42,0.22),0_8px_24px_-8px_rgba(15,23,42,0.10)]"
            >
            <div className="px-6 pt-5 pb-4 border-b border-slate-200/70 bg-gradient-to-b from-slate-50/90 to-white/60 flex items-center justify-between gap-3">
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
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBehaviorRecord} className="p-6 overflow-y-auto space-y-4 flex-1">
              {/* 2-Column Interactive Gradient Type Cards */}
              <div className="grid grid-cols-2 gap-3.5">
                <motion.button
                  whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  animate={{ scale: recordType === 'merit' && !prefersReducedMotion ? 1.03 : 1 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  type="button"
                  aria-pressed={recordType === 'merit'}
                  onClick={() => {
                    handleRecordTypeSwitch('merit');
                    onBehaviorTapEffect?.('merit', 'เลือก: เพิ่มคะแนน (+)');
                  }}
                  className={`relative rounded-[20px] border-2 p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-all duration-300 ease-out ${
                    recordType === 'merit'
                      ? 'bg-gradient-to-br from-emerald-50 via-emerald-100/85 to-teal-50 border-emerald-500 shadow-[0_14px_30px_-8px_rgba(16,185,129,0.34)]'
                      : 'bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 border-slate-200/80 hover:border-emerald-300 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12)]'
                  }`}
                >
                  {recordType === 'merit' && (
                    <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-emerald-500 text-white shadow-sm shadow-emerald-500/40 flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                    </span>
                  )}
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                      recordType === 'merit'
                        ? 'bg-emerald-500 text-white shadow-sm'
                        : 'bg-emerald-100/80 text-emerald-600'
                    }`}
                  >
                    <PlusCircle className="w-6 h-6 stroke-[2.1]" />
                  </div>
                  <div className="space-y-0.5">
                    <p
                      className={`text-sm font-bold leading-tight ${
                        recordType === 'merit' ? 'text-emerald-950' : 'text-slate-800'
                      }`}
                    >
                      เพิ่มคะแนน (+)
                    </p>
                    <p
                      className={`text-[11px] ${
                        recordType === 'merit' ? 'text-emerald-800/85' : 'text-slate-500'
                      }`}
                    >
                      พฤติกรรมเชิงบวก
                    </p>
                  </div>
                </motion.button>
                <motion.button
                  whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  animate={{ scale: recordType === 'demerit' && !prefersReducedMotion ? 1.03 : 1 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  type="button"
                  aria-pressed={recordType === 'demerit'}
                  onClick={() => {
                    handleRecordTypeSwitch('demerit');
                    onBehaviorTapEffect?.('demerit', 'เลือก: หักคะแนน (-)');
                  }}
                  className={`relative rounded-[20px] border-2 p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-all duration-300 ease-out ${
                    recordType === 'demerit'
                      ? 'bg-gradient-to-br from-rose-50 via-rose-100/85 to-red-50/80 border-rose-500 shadow-[0_14px_30px_-8px_rgba(244,63,94,0.34)]'
                      : 'bg-gradient-to-br from-rose-50/70 via-white to-red-50/40 border-slate-200/80 hover:border-rose-300 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12)]'
                  }`}
                >
                  {recordType === 'demerit' && (
                    <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-rose-500 text-white shadow-sm shadow-rose-500/40 flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                    </span>
                  )}
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                      recordType === 'demerit'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'bg-rose-100/80 text-rose-600'
                    }`}
                  >
                    <MinusCircle className="w-6 h-6 stroke-[2.1]" />
                  </div>
                  <div className="space-y-0.5">
                    <p
                      className={`text-sm font-bold leading-tight ${
                        recordType === 'demerit' ? 'text-rose-950' : 'text-slate-800'
                      }`}
                    >
                      หักคะแนน (-)
                    </p>
                    <p
                      className={`text-[11px] ${
                        recordType === 'demerit' ? 'text-rose-800/85' : 'text-slate-500'
                      }`}
                    >
                      พฤติกรรมต้องปรับปรุง
                    </p>
                  </div>
                </motion.button>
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal: Create / Edit Behavior Indicator */}
      <AnimatePresence>
        {indicatorModalOpen && (
          <motion.div
            key="indicator-modal-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="indicator-modal-title"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white/95 backdrop-blur-md border border-white/80 rounded-[28px] w-full max-w-lg overflow-hidden shadow-[0_24px_64px_-12px_rgba(15,23,42,0.22),0_8px_24px_-8px_rgba(15,23,42,0.10)]"
            >
            <div className="px-6 pt-5 pb-4 border-b border-slate-200/70 bg-gradient-to-b from-slate-50/90 to-white/60 flex items-center justify-between">
              <h3 id="indicator-modal-title" className="text-base sm:text-lg font-bold text-slate-900">
                {editingIndicator ? 'แก้ไขตัวชี้วัดพฤติกรรม' : 'เพิ่มตัวชี้วัดพฤติกรรมใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setIndicatorModalOpen(false)}
                className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile & Tablet Touch-First Motion Graphic Quick Picker Pop-up */}
      <BehaviorQuickPickerModal
        summary={pickerSummary}
        indicators={indicators}
        defaultDateKey={selectedDate || getTodayDateKey()}
        canRecord={canRecordBehavior}
        saving={savingRecord}
        onTapTypeEffect={(type) =>
          onBehaviorTapEffect?.(
            type,
            type === 'merit' ? 'เลือก: เพิ่มคะแนน (+)' : 'เลือก: หักคะแนน (-)'
          )
        }
        onQuickSave={handleQuickPickerSave}
        onOpenDetail={() => {
          if (pickerSummary) onSelectStudent(pickerSummary.student);
        }}
        onClose={() => setPickerStudentId(null)}
      />
    </div>
  );
}
