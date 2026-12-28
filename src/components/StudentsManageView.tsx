import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Layers,
  Phone,
  Plus,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  ClassroomEntity,
  ExcelImportStudentRow,
  PdpaConsentRecord,
  STANDARD_GRADE_LEVELS,
  Student,
  StudentPrivateContact,
  UserRole,
} from '../types/attendance';
import {
  mergeDynamicClassrooms,
  parseClassroomName,
  sortStudentsByClassAndNumber,
} from '../utils/classrooms';
import { StudentQRCardsModal } from './StudentQRToolsModal';
import { StudentsDirectoryGraphic } from './MobileGraphics';
import { sanitizeSpreadsheetRows, toSafePlainStringRecord } from '../utils/sanitize';

interface StudentsManageViewProps {
  students: Student[];
  classroomEntities: ClassroomEntity[];
  canManageStructure?: boolean;
  scopedClassrooms?: string[];
  pdpaConsentsByStudent?: Record<string, PdpaConsentRecord>;
  canManagePdpa?: boolean;
  onOpenPdpaConsent?: (student: Student) => void;
  onBulkApproveRoomPdpa?: (classroom: string, roomStudents: Student[]) => Promise<void>;
  onSelectStudent?: (student: Student) => void;
  onCreateStudent: (data: {
    studentCode: string;
    fullName: string;
    classroom: string;
    numberInRoom: number;
    parentName: string;
    parentPhone: string;
    parentLineId: string;
  }) => Promise<void>;
  actorRole?: UserRole;
  onUpdateStudent: (
    studentId: string,
    updates: {
      studentCode?: string;
      fullName: string;
      classroom: string;
      numberInRoom: number;
      parentName: string;
      active: boolean;
      parentPhone?: string;
      parentLineId?: string;
    },
    meta?: { previousCode?: string; previousName?: string }
  ) => Promise<void>;
  onDeleteStudent?: (params: {
    student: Student;
    deleteHistory?: boolean;
  }) => Promise<{
    deletedStudentsCount: number;
    deletedHistoryCount: number;
    updatedSlotsCount: number;
  }>;
  onBulkDeleteStudents?: (params: {
    students: Student[];
    deleteHistory?: boolean;
  }) => Promise<{
    deletedStudentsCount: number;
    deletedHistoryCount: number;
    updatedSlotsCount: number;
  }>;
  onFetchPrivateContact: (studentId: string) => Promise<StudentPrivateContact | null>;
  onUpsertClassroom: (params: {
    gradeLevel: string;
    roomNumber: string;
    active?: boolean;
  }) => Promise<ClassroomEntity>;
  onToggleClassroom: (classroomId: string, active: boolean) => Promise<void>;
  onCreateGradeWithRooms: (params: {
    gradeLevel: string;
    roomNumbers: string[];
  }) => Promise<{ created: ClassroomEntity[]; skippedExisting: string[] }>;
  onEditClassroom: (params: {
    existingClassroom: ClassroomEntity;
    nextGradeLevel: string;
    nextRoomNumber: string;
    nextActive: boolean;
  }) => Promise<{ updatedClassroom: ClassroomEntity; updatedStudents: number; updatedRecords: number }>;
  onDeleteClassroom: (params: {
    classroom: ClassroomEntity;
    reassignToClassroom?: string | null;
  }) => Promise<{ movedStudents: number }>;
  onRenameGradeLevel: (params: {
    oldGradeLevel: string;
    newGradeLevel: string;
    classroomsInGrade: ClassroomEntity[];
  }) => Promise<{ renamedRoomsCount: number; updatedStudents: number; updatedRecords: number }>;
  onDeleteGradeLevel: (params: {
    gradeLevel: string;
    classroomsInGrade: ClassroomEntity[];
    reassignToClassroom?: string | null;
  }) => Promise<{ deletedRoomsCount: number; movedStudents: number }>;
  onImportExcelStudents: (rows: ExcelImportStudentRow[]) => Promise<{
    createdCount: number;
    updatedCount: number;
    classroomsCreatedCount: number;
  }>;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./()]+/g, '');
}

function pickCell(normalizedRow: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const k = normalizeHeaderKey(alias);
    if (normalizedRow[k] !== undefined && normalizedRow[k] !== '') {
      return normalizedRow[k];
    }
  }
  return '';
}

export function StudentsManageView({
  students,
  classroomEntities,
  canManageStructure = true,
  scopedClassrooms,
  pdpaConsentsByStudent,
  canManagePdpa = false,
  onOpenPdpaConsent,
  onBulkApproveRoomPdpa,
  onSelectStudent,
  onCreateStudent,
  actorRole,
  onUpdateStudent,
  onDeleteStudent,
  onBulkDeleteStudents,
  onFetchPrivateContact,
  onUpsertClassroom,
  onToggleClassroom,
  onCreateGradeWithRooms,
  onEditClassroom,
  onDeleteClassroom,
  onRenameGradeLevel,
  onDeleteGradeLevel,
  onImportExcelStudents,
}: StudentsManageViewProps) {
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'active' | 'inactive'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activePanel, setActivePanel] = useState<'none' | 'classrooms' | 'excel'>('none');
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [showQrCardsModal, setShowQrCardsModal] = useState(false);
  const [bulkPdpaSaving, setBulkPdpaSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add/Edit Student State
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentCode, setStudentCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [gradeLevel, setGradeLevel] = useState<string>('ม.1');
  const [customGradeLevel, setCustomGradeLevel] = useState('');
  const [roomNumber, setRoomNumber] = useState<string>('1');
  const [numberInRoom, setNumberInRoom] = useState(1);
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentLineId, setParentLineId] = useState('');
  const [editStudentActive, setEditStudentActive] = useState(true);
  const [loadingContact, setLoadingContact] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Multi-select & Delete Student State
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; student: Student }
    | { mode: 'bulk'; students: Student[] }
    | null
  >(null);
  const [deleteHistory, setDeleteHistory] = useState(false);
  const [deletingStudents, setDeletingStudents] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Grade & Classroom Manager State
  const [mgrMode, setMgrMode] = useState<'single' | 'grade'>('single');
  const [mgrGrade, setMgrGrade] = useState<string>('ม.1');
  const [mgrCustomGrade, setMgrCustomGrade] = useState('');
  const [mgrRoom, setMgrRoom] = useState<string>('2');
  const [mgrRoomsBatch, setMgrRoomsBatch] = useState<string>('1, 2');
  const [savingClass, setSavingClass] = useState(false);
  const [classError, setClassError] = useState<string | null>(null);
  const mgrRoomInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Classroom Modal State
  const [editingClassroom, setEditingClassroom] = useState<ClassroomEntity | null>(null);
  const [editClsGrade, setEditClsGrade] = useState<string>('ม.1');
  const [editClsCustomGrade, setEditClsCustomGrade] = useState<string>('');
  const [editClsRoom, setEditClsRoom] = useState<string>('1');
  const [editClsActive, setEditClsActive] = useState<boolean>(true);
  const [editClsSaving, setEditClsSaving] = useState(false);
  const [editClsError, setEditClsError] = useState<string | null>(null);

  // Delete Classroom Modal State
  const [deletingClassroom, setDeletingClassroom] = useState<ClassroomEntity | null>(null);
  const [deleteClsReassign, setDeleteClsReassign] = useState<string>('');
  const [deleteClsSaving, setDeleteClsSaving] = useState(false);
  const [deleteClsError, setDeleteClsError] = useState<string | null>(null);

  // Edit Grade Level Modal State
  const [editingGrade, setEditingGrade] = useState<{
    gradeLevel: string;
    classrooms: ClassroomEntity[];
  } | null>(null);
  const [editGradeName, setEditGradeName] = useState('');
  const [editGradeSaving, setEditGradeSaving] = useState(false);
  const [editGradeError, setEditGradeError] = useState<string | null>(null);

  // Delete Grade Level Modal State
  const [deletingGrade, setDeletingGrade] = useState<{
    gradeLevel: string;
    classrooms: ClassroomEntity[];
  } | null>(null);
  const [deleteGradeReassign, setDeleteGradeReassign] = useState<string>('');
  const [deleteGradeSaving, setDeleteGradeSaving] = useState(false);
  const [deleteGradeError, setDeleteGradeError] = useState<string | null>(null);

  // Excel Import State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [excelFileName, setExcelFileName] = useState<string>('');
  const [excelRows, setExcelRows] = useState<ExcelImportStudentRow[]>([]);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);

  // Contact Modal
  const [contactModal, setContactModal] = useState<{
    student: Student;
    contact: StudentPrivateContact | null;
  } | null>(null);

  const dynamicClassrooms = useMemo(() => {
    const all = mergeDynamicClassrooms(classroomEntities, students);
    if (scopedClassrooms) {
      return all.filter((r) => scopedClassrooms.includes(r));
    }
    return all;
  }, [classroomEntities, students, scopedClassrooms]);

  const allGradeOptions = useMemo(() => {
    const set = new Set<string>(STANDARD_GRADE_LEVELS);
    for (const c of classroomEntities) {
      if (c.gradeLevel) set.add(c.gradeLevel);
    }
    return Array.from(set);
  }, [classroomEntities]);

  const sortedClassroomEntities = useMemo(() => {
    return [...classroomEntities].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName, 'th')
    );
  }, [classroomEntities]);

  const studentCountByRoom = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      map.set(s.classroom, (map.get(s.classroom) || 0) + 1);
    }
    return map;
  }, [students]);

  const gradeGroups = useMemo(() => {
    const map = new Map<string, ClassroomEntity[]>();
    for (const cls of sortedClassroomEntities) {
      const list = map.get(cls.gradeLevel) || [];
      list.push(cls);
      map.set(cls.gradeLevel, list);
    }
    return Array.from(map.entries()).map(([grade, rooms]) => {
      const activeCount = rooms.filter((r) => r.active).length;
      const totalStudents = rooms.reduce(
        (sum, r) => sum + (studentCountByRoom.get(r.displayName) || 0),
        0
      );
      return {
        gradeLevel: grade,
        classrooms: rooms,
        activeCount,
        totalStudents,
      };
    });
  }, [sortedClassroomEntities, studentCountByRoom]);

  const unregisteredStudentRooms = useMemo(() => {
    const configuredSet = new Set(classroomEntities.map((c) => c.displayName));
    const missing = new Map<string, number>();
    for (const s of students) {
      if (!configuredSet.has(s.classroom)) {
        missing.set(s.classroom, (missing.get(s.classroom) || 0) + 1);
      }
    }
    return Array.from(missing.entries()).map(([displayName, count]) => ({
      displayName,
      count,
      parsed: parseClassroomName(displayName),
    }));
  }, [classroomEntities, students]);

  const activeSelectedRoom =
    selectedRoom === 'ALL' || dynamicClassrooms.includes(selectedRoom) ? selectedRoom : 'ALL';

  const statusCounts = useMemo(() => {
    const roomStudents =
      activeSelectedRoom === 'ALL'
        ? students
        : students.filter((s) => s.classroom === activeSelectedRoom);
    let activeCount = 0;
    let inactiveCount = 0;
    for (const s of roomStudents) {
      if (s.active) activeCount += 1;
      else inactiveCount += 1;
    }
    return { total: roomStudents.length, active: activeCount, inactive: inactiveCount };
  }, [students, activeSelectedRoom]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const matched = students.filter((s) => {
      if (activeSelectedRoom !== 'ALL' && s.classroom !== activeSelectedRoom) return false;
      if (statusFilter === 'active' && !s.active) return false;
      if (statusFilter === 'inactive' && s.active) return false;
      if (
        q &&
        !s.fullName.toLowerCase().includes(q) &&
        !s.studentCode.toLowerCase().includes(q) &&
        !s.parentName.toLowerCase().includes(q) &&
        !s.classroom.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return sortStudentsByClassAndNumber(matched);
  }, [students, activeSelectedRoom, statusFilter, searchTerm]);

  const validSelectedIds = useMemo(() => {
    const existingSet = new Set(students.map((s) => s.id));
    const next = new Set<string>();
    for (const id of selectedStudentIds) {
      if (existingSet.has(id)) next.add(id);
    }
    return next;
  }, [students, selectedStudentIds]);

  const selectedStudentsList = useMemo(
    () => students.filter((s) => validSelectedIds.has(s.id)),
    [students, validSelectedIds]
  );

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((s) => validSelectedIds.has(s.id));

  const toggleSelectAllFiltered = () => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const s of filtered) next.delete(s.id);
      } else {
        for (const s of filtered) next.add(s.id);
      }
      return next;
    });
  };

  const toggleSelectStudent = (studentId: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  };

  const canDeleteStudents = Boolean(onDeleteStudent || onBulkDeleteStudents);
  const canEditStudentCode = actorRole === 'admin';

  const effectiveStudentGrade =
    gradeLevel === '__custom__' ? customGradeLevel.trim() : gradeLevel.trim();
  const effectiveStudentRoom = roomNumber.trim() || '1';
  const effectiveStudentClassroom = effectiveStudentGrade
    ? `${effectiveStudentGrade}/${effectiveStudentRoom}`
    : '';

  const effectiveMgrGrade = mgrGrade === '__custom__' ? mgrCustomGrade.trim() : mgrGrade.trim();
  const effectiveMgrClassroom =
    effectiveMgrGrade && mgrRoom.trim() ? `${effectiveMgrGrade}/${mgrRoom.trim()}` : '';

  const resetStudentForm = () => {
    setEditingStudent(null);
    setStudentCode('');
    setFullName('');
    setGradeLevel('ม.1');
    setCustomGradeLevel('');
    setRoomNumber('1');
    setNumberInRoom(1);
    setParentName('');
    setParentPhone('');
    setParentLineId('');
    setEditStudentActive(true);
    setLoadingContact(false);
    setFormError(null);
  };

  const openAddStudentPanel = () => {
    resetStudentForm();
    const targetInitialRoom =
      activeSelectedRoom !== 'ALL'
        ? activeSelectedRoom
        : scopedClassrooms && scopedClassrooms.length > 0
          ? scopedClassrooms[0]
          : '';
    if (targetInitialRoom) {
      const parsed = parseClassroomName(targetInitialRoom);
      if (allGradeOptions.includes(parsed.gradeLevel)) {
        setGradeLevel(parsed.gradeLevel);
      } else {
        setGradeLevel('__custom__');
        setCustomGradeLevel(parsed.gradeLevel);
      }
      setRoomNumber(parsed.roomNumber);
      const roomStudents = students.filter((s) => s.classroom === targetInitialRoom);
      const maxNum = roomStudents.reduce((m, s) => Math.max(m, s.numberInRoom || 0), 0);
      setNumberInRoom(Math.min(200, maxNum + 1));
    }
    setShowStudentModal(true);
  };

  const handleOpenEditStudent = async (stu: Student) => {
    setFormError(null);
    setEditingStudent(stu);
    setStudentCode(stu.studentCode);
    setFullName(stu.fullName);
    const parsed = parseClassroomName(stu.classroom);
    if (allGradeOptions.includes(parsed.gradeLevel)) {
      setGradeLevel(parsed.gradeLevel);
      setCustomGradeLevel('');
    } else {
      setGradeLevel('__custom__');
      setCustomGradeLevel(parsed.gradeLevel);
    }
    setRoomNumber(parsed.roomNumber);
    setNumberInRoom(stu.numberInRoom);
    setParentName(stu.parentName);
    setParentPhone('');
    setParentLineId('');
    setEditStudentActive(stu.active);
    setShowStudentModal(true);
    setLoadingContact(true);

    try {
      const contact = await onFetchPrivateContact(stu.id);
      if (contact) {
        setParentPhone(contact.parentPhone || '');
        setParentLineId(contact.parentLineId || '');
      }
    } catch {
      // Keep fields blank if contact fetch fails so user can still edit basic fields
    } finally {
      setLoadingContact(false);
    }
  };

  const handleSubmitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedCode = studentCode.trim();
    if (!editingStudent || canEditStudentCode) {
      if (
        trimmedCode.length < 2 ||
        trimmedCode.length > BLUEPRINT_LIMITS.MAX_CODE ||
        !BLUEPRINT_LIMITS.ID_PATTERN.test(trimmedCode)
      ) {
        setFormError(
          'รหัสนักเรียนต้องมี 2–20 ตัวอักษร และเป็นตัวอักษรภาษาอังกฤษ ตัวเลข ขีดกลาง หรือขีดล่างเท่านั้น'
        );
        return;
      }
    }

    if (!effectiveStudentGrade) {
      setFormError('กรุณาระบุระดับชั้น');
      return;
    }
    if (effectiveStudentGrade.length > BLUEPRINT_LIMITS.MAX_GRADE_LEVEL) {
      setFormError(`ชื่อระดับชั้นต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_GRADE_LEVEL} ตัวอักษร`);
      return;
    }
    if (effectiveStudentRoom.length > BLUEPRINT_LIMITS.MAX_ROOM_NUMBER) {
      setFormError(`ชื่อห้องต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM_NUMBER} ตัวอักษร`);
      return;
    }
    if (effectiveStudentClassroom.length > BLUEPRINT_LIMITS.MAX_ROOM) {
      setFormError(`ชื่อห้องเรียนรวมต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM} ตัวอักษร`);
      return;
    }

    setSubmitting(true);
    try {
      if (editingStudent) {
        await onUpdateStudent(
          editingStudent.id,
          {
            ...(canEditStudentCode ? { studentCode: trimmedCode } : {}),
            fullName: fullName.trim(),
            classroom: effectiveStudentClassroom,
            numberInRoom,
            parentName: parentName.trim(),
            active: editStudentActive,
            parentPhone: parentPhone.trim(),
            parentLineId: parentLineId.trim(),
          },
          { previousCode: editingStudent.studentCode, previousName: editingStudent.fullName }
        );
        setBanner({
          type: 'success',
          text: `อัปเดตข้อมูล ${fullName.trim()} (${effectiveStudentClassroom}) เรียบร้อยแล้ว`,
        });
      } else {
        await onCreateStudent({
          studentCode: trimmedCode,
          fullName: fullName.trim(),
          classroom: effectiveStudentClassroom,
          numberInRoom,
          parentName: parentName.trim(),
          parentPhone: parentPhone.trim(),
          parentLineId: parentLineId.trim(),
        });
        setBanner({
          type: 'success',
          text: `เพิ่มนักเรียน ${fullName.trim()} (รหัส ${trimmedCode}) เข้าห้อง ${effectiveStudentClassroom} เรียบร้อยแล้ว`,
        });
      }
      resetStudentForm();
      setShowStudentModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลนักเรียนได้');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStudentActive = async (stu: Student) => {
    setBanner(null);
    try {
      await onUpdateStudent(
        stu.id,
        {
          fullName: stu.fullName,
          classroom: stu.classroom,
          numberInRoom: stu.numberInRoom,
          parentName: stu.parentName,
          active: !stu.active,
        },
        { previousCode: stu.studentCode, previousName: stu.fullName }
      );
      setBanner({
        type: 'success',
        text: stu.active
          ? `พักสถานะนักเรียน ${stu.fullName} เรียบร้อยแล้ว (ประวัติเดิมยังคงอยู่)`
          : `เปิดใช้งานนักเรียน ${stu.fullName} กลับมาเรียนตามปกติแล้ว`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนสถานะนักเรียนได้',
      });
    }
  };

  const openSingleDeleteModal = (stu: Student) => {
    setDeleteError(null);
    setDeleteHistory(false);
    setDeleteTarget({ mode: 'single', student: stu });
  };

  const openBulkDeleteModal = () => {
    if (selectedStudentsList.length === 0) return;
    setDeleteError(null);
    setDeleteHistory(false);
    setDeleteTarget({ mode: 'bulk', students: selectedStudentsList });
  };

  const handleConfirmDeleteStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeletingStudents(true);
    try {
      if (deleteTarget.mode === 'single') {
        const stu = deleteTarget.student;
        let result = { deletedStudentsCount: 1, deletedHistoryCount: 0, updatedSlotsCount: 0 };
        if (onDeleteStudent) {
          result = await onDeleteStudent({ student: stu, deleteHistory });
        } else if (onBulkDeleteStudents) {
          result = await onBulkDeleteStudents({ students: [stu], deleteHistory });
        } else {
          throw new Error('ระบบยังไม่รองรับการลบนักเรียน');
        }
        setSelectedStudentIds((prev) => {
          const next = new Set(prev);
          next.delete(stu.id);
          return next;
        });
        setBanner({
          type: 'success',
          text: `ลบนักเรียน ${stu.fullName} (รหัส ${stu.studentCode}) เรียบร้อยแล้ว${
            deleteHistory && result.deletedHistoryCount > 0
              ? ` พร้อมลบประวัติที่เกี่ยวข้อง ${result.deletedHistoryCount} รายการ`
              : ''
          }`,
        });
      } else {
        const list = deleteTarget.students;
        let result = { deletedStudentsCount: list.length, deletedHistoryCount: 0, updatedSlotsCount: 0 };
        if (onBulkDeleteStudents) {
          result = await onBulkDeleteStudents({ students: list, deleteHistory });
        } else if (onDeleteStudent) {
          for (const stu of list) {
            const res = await onDeleteStudent({ student: stu, deleteHistory });
            result.deletedHistoryCount += res.deletedHistoryCount;
          }
        } else {
          throw new Error('ระบบยังไม่รองรับการลบนักเรียนแบบกลุ่ม');
        }
        setSelectedStudentIds((prev) => {
          const next = new Set(prev);
          for (const s of list) next.delete(s.id);
          return next;
        });
        setBanner({
          type: 'success',
          text: `ลบนักเรียนที่เลือกจำนวน ${result.deletedStudentsCount} คนเรียบร้อยแล้ว${
            deleteHistory && result.deletedHistoryCount > 0
              ? ` พร้อมลบประวัติที่เกี่ยวข้อง ${result.deletedHistoryCount} รายการ`
              : ''
          }`,
        });
      }
      setDeleteTarget(null);
      setDeleteHistory(false);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'ไม่สามารถลบข้อมูลนักเรียนได้');
    } finally {
      setDeletingStudents(false);
    }
  };

  const handleSuspendInsteadOfDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeletingStudents(true);
    try {
      const targets =
        deleteTarget.mode === 'single' ? [deleteTarget.student] : deleteTarget.students;
      let count = 0;
      for (const stu of targets) {
        if (!stu.active) continue;
        await onUpdateStudent(
          stu.id,
          {
            fullName: stu.fullName,
            classroom: stu.classroom,
            numberInRoom: stu.numberInRoom,
            parentName: stu.parentName,
            active: false,
          },
          { previousCode: stu.studentCode, previousName: stu.fullName }
        );
        count += 1;
      }
      setDeleteTarget(null);
      setSelectedStudentIds(new Set());
      setBanner({
        type: 'success',
        text: `เปลี่ยนสถานะเป็น "พักสถานะ" จำนวน ${count} คนเรียบร้อยแล้ว (ประวัติทั้งหมดยังคงอยู่)`,
      });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'ไม่สามารถพักสถานะนักเรียนได้');
    } finally {
      setDeletingStudents(false);
    }
  };

  const parsedBatchRooms = useMemo(() => {
    return Array.from(
      new Set(
        mgrRoomsBatch
          .split(/[,，\s]+/)
          .map((r) => r.trim())
          .filter(Boolean)
      )
    );
  }, [mgrRoomsBatch]);

  const handleSaveClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    setClassError(null);
    if (!effectiveMgrGrade) {
      setClassError('กรุณาระบุชื่อระดับชั้น');
      return;
    }
    if (effectiveMgrGrade.length > BLUEPRINT_LIMITS.MAX_GRADE_LEVEL) {
      setClassError(`ระดับชั้นต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_GRADE_LEVEL} ตัวอักษร`);
      return;
    }

    if (mgrMode === 'grade') {
      if (parsedBatchRooms.length === 0) {
        setClassError('กรุณาระบุหมายเลขห้องอย่างน้อย 1 ห้อง (คั่นด้วยจุลภาค เช่น 1, 2, 3)');
        return;
      }
      for (const rm of parsedBatchRooms) {
        if (rm.length > BLUEPRINT_LIMITS.MAX_ROOM_NUMBER) {
          setClassError(`ห้อง "${rm}" ต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM_NUMBER} ตัวอักษร`);
          return;
        }
        if (`${effectiveMgrGrade}/${rm}`.length > BLUEPRINT_LIMITS.MAX_ROOM) {
          setClassError(`ชื่อห้องเรียน "${effectiveMgrGrade}/${rm}" ต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM} ตัวอักษร`);
          return;
        }
      }

      setSavingClass(true);
      try {
        const res = await onCreateGradeWithRooms({
          gradeLevel: effectiveMgrGrade,
          roomNumbers: parsedBatchRooms,
        });
        if (res.created.length === 0 && res.skippedExisting.length > 0) {
          setClassError(`ห้องเรียนทั้งหมดที่ระบุ (${res.skippedExisting.join(', ')}) มีอยู่ในระบบแล้ว`);
        } else {
          setBanner({
            type: 'success',
            text: `สร้างระดับชั้น "${effectiveMgrGrade}" สำเร็จ (${res.created.map((c) => c.displayName).join(', ')})${
              res.skippedExisting.length > 0 ? ` · ข้ามห้องที่มีอยู่แล้ว ${res.skippedExisting.length} ห้อง` : ''
            }`,
          });
          setMgrCustomGrade('');
          setMgrRoomsBatch('1, 2');
        }
      } catch (err) {
        setClassError(err instanceof Error ? err.message : 'ไม่สามารถสร้างระดับชั้นและห้องเรียนได้');
      } finally {
        setSavingClass(false);
      }
      return;
    }

    if (!mgrRoom.trim()) {
      setClassError('กรุณาระบุระดับชั้นและห้องให้ครบถ้วน');
      return;
    }
    if (mgrRoom.trim().length > BLUEPRINT_LIMITS.MAX_ROOM_NUMBER) {
      setClassError(`ห้องต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM_NUMBER} ตัวอักษร`);
      return;
    }
    if (effectiveMgrClassroom.length > BLUEPRINT_LIMITS.MAX_ROOM) {
      setClassError(`ชื่อห้องเรียนรวมต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM} ตัวอักษร`);
      return;
    }

    setSavingClass(true);
    try {
      const created = await onUpsertClassroom({
        gradeLevel: effectiveMgrGrade,
        roomNumber: mgrRoom.trim(),
        active: true,
      });
      setBanner({
        type: 'success',
        text: `บันทึกห้องเรียน "${created.displayName}" (ระดับชั้น ${created.gradeLevel} ห้อง ${created.roomNumber}) เรียบร้อยแล้ว`,
      });
      setMgrRoom('');
    } catch (err) {
      setClassError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกห้องเรียนได้');
    } finally {
      setSavingClass(false);
    }
  };

  const openEditClassroomModal = (cls: ClassroomEntity) => {
    setEditClsError(null);
    setEditingClassroom(cls);
    if (allGradeOptions.includes(cls.gradeLevel)) {
      setEditClsGrade(cls.gradeLevel);
      setEditClsCustomGrade('');
    } else {
      setEditClsGrade('__custom__');
      setEditClsCustomGrade(cls.gradeLevel);
    }
    setEditClsRoom(cls.roomNumber);
    setEditClsActive(cls.active);
  };

  const handleConfirmEditClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClassroom) return;
    setEditClsError(null);
    const targetGrade = editClsGrade === '__custom__' ? editClsCustomGrade.trim() : editClsGrade.trim();
    const targetRoom = editClsRoom.trim();
    if (!targetGrade || !targetRoom) {
      setEditClsError('กรุณาระบุระดับชั้นและหมายเลขห้องให้ครบถ้วน');
      return;
    }
    if (targetGrade.length > BLUEPRINT_LIMITS.MAX_GRADE_LEVEL) {
      setEditClsError(`ชื่อระดับชั้นต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_GRADE_LEVEL} ตัวอักษร`);
      return;
    }
    if (targetRoom.length > BLUEPRINT_LIMITS.MAX_ROOM_NUMBER) {
      setEditClsError(`หมายเลขห้องต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM_NUMBER} ตัวอักษร`);
      return;
    }
    if (`${targetGrade}/${targetRoom}`.length > BLUEPRINT_LIMITS.MAX_ROOM) {
      setEditClsError(`ชื่อห้องเรียนรวมต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_ROOM} ตัวอักษร`);
      return;
    }

    setEditClsSaving(true);
    try {
      const res = await onEditClassroom({
        existingClassroom: editingClassroom,
        nextGradeLevel: targetGrade,
        nextRoomNumber: targetRoom,
        nextActive: editClsActive,
      });
      setBanner({
        type: 'success',
        text:
          editingClassroom.displayName !== res.updatedClassroom.displayName
            ? `เปลี่ยนห้อง ${editingClassroom.displayName} เป็น ${res.updatedClassroom.displayName} เรียบร้อยแล้ว (อัปเดตนักเรียน ${res.updatedStudents} คน)`
            : `อัปเดตสถานะห้อง ${res.updatedClassroom.displayName} เรียบร้อยแล้ว`,
      });
      setEditingClassroom(null);
    } catch (err) {
      setEditClsError(err instanceof Error ? err.message : 'ไม่สามารถแก้ไขห้องเรียนได้');
    } finally {
      setEditClsSaving(false);
    }
  };

  const openDeleteClassroomModal = (cls: ClassroomEntity) => {
    setDeleteClsError(null);
    setDeletingClassroom(cls);
    const fallbackTarget =
      sortedClassroomEntities.find((c) => c.displayName !== cls.displayName && c.active)?.displayName ||
      sortedClassroomEntities.find((c) => c.displayName !== cls.displayName)?.displayName ||
      '';
    setDeleteClsReassign(fallbackTarget);
  };

  const handleConfirmDeleteClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingClassroom) return;
    setDeleteClsError(null);
    const stuCount = studentCountByRoom.get(deletingClassroom.displayName) || 0;
    if (stuCount > 0 && (!deleteClsReassign || deleteClsReassign === deletingClassroom.displayName)) {
      setDeleteClsError('กรุณาเลือกห้องเรียนปลายทางสำหรับย้ายนักเรียนก่อนลบห้อง');
      return;
    }

    setDeleteClsSaving(true);
    try {
      const res = await onDeleteClassroom({
        classroom: deletingClassroom,
        reassignToClassroom: stuCount > 0 ? deleteClsReassign : null,
      });
      setBanner({
        type: 'success',
        text:
          res.movedStudents > 0
            ? `ลบห้องเรียน ${deletingClassroom.displayName} และย้ายนักเรียน ${res.movedStudents} คนไปห้อง ${deleteClsReassign} เรียบร้อยแล้ว`
            : `ลบห้องเรียน ${deletingClassroom.displayName} ออกจากระบบเรียบร้อยแล้ว`,
      });
      if (activeSelectedRoom === deletingClassroom.displayName) {
        setSelectedRoom('ALL');
      }
      setDeletingClassroom(null);
    } catch (err) {
      setDeleteClsError(err instanceof Error ? err.message : 'ไม่สามารถลบห้องเรียนได้');
    } finally {
      setDeleteClsSaving(false);
    }
  };

  const openEditGradeModal = (grade: string, rooms: ClassroomEntity[]) => {
    setEditGradeError(null);
    setEditingGrade({ gradeLevel: grade, classrooms: rooms });
    setEditGradeName(grade);
  };

  const handleConfirmEditGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGrade) return;
    setEditGradeError(null);
    const nextName = editGradeName.trim();
    if (!nextName) {
      setEditGradeError('กรุณาระบุชื่อระดับชั้นใหม่');
      return;
    }
    if (nextName.length > BLUEPRINT_LIMITS.MAX_GRADE_LEVEL) {
      setEditGradeError(`ชื่อระดับชั้นต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_GRADE_LEVEL} ตัวอักษร`);
      return;
    }
    if (nextName === editingGrade.gradeLevel) {
      setEditGradeError('ชื่อระดับชั้นใหม่ต้องแตกต่างจากชื่อเดิม');
      return;
    }

    setEditGradeSaving(true);
    try {
      const res = await onRenameGradeLevel({
        oldGradeLevel: editingGrade.gradeLevel,
        newGradeLevel: nextName,
        classroomsInGrade: editingGrade.classrooms,
      });
      setBanner({
        type: 'success',
        text: `เปลี่ยนชื่อระดับชั้น "${editingGrade.gradeLevel}" เป็น "${nextName}" เรียบร้อยแล้ว (${res.renamedRoomsCount} ห้อง, นักเรียน ${res.updatedStudents} คน)`,
      });
      setEditingGrade(null);
    } catch (err) {
      setEditGradeError(err instanceof Error ? err.message : 'ไม่สามารถแก้ไขชื่อระดับชั้นได้');
    } finally {
      setEditGradeSaving(false);
    }
  };

  const openDeleteGradeModal = (grade: string, rooms: ClassroomEntity[]) => {
    setDeleteGradeError(null);
    setDeletingGrade({ gradeLevel: grade, classrooms: rooms });
    const roomSet = new Set(rooms.map((r) => r.displayName));
    const fallbackTarget =
      sortedClassroomEntities.find((c) => !roomSet.has(c.displayName) && c.active)?.displayName ||
      sortedClassroomEntities.find((c) => !roomSet.has(c.displayName))?.displayName ||
      '';
    setDeleteGradeReassign(fallbackTarget);
  };

  const handleConfirmDeleteGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletingGrade) return;
    setDeleteGradeError(null);
    const roomSet = new Set(deletingGrade.classrooms.map((c) => c.displayName));
    const totalStudents = deletingGrade.classrooms.reduce(
      (sum, c) => sum + (studentCountByRoom.get(c.displayName) || 0),
      0
    );
    if (totalStudents > 0 && (!deleteGradeReassign || roomSet.has(deleteGradeReassign))) {
      setDeleteGradeError('กรุณาเลือกห้องปลายทาง (นอกระดับชั้นนี้) เพื่อย้ายนักเรียนก่อนลบ');
      return;
    }

    setDeleteGradeSaving(true);
    try {
      const res = await onDeleteGradeLevel({
        gradeLevel: deletingGrade.gradeLevel,
        classroomsInGrade: deletingGrade.classrooms,
        reassignToClassroom: totalStudents > 0 ? deleteGradeReassign : null,
      });
      setBanner({
        type: 'success',
        text:
          res.movedStudents > 0
            ? `ลบระดับชั้น ${deletingGrade.gradeLevel} (${res.deletedRoomsCount} ห้อง) และย้ายนักเรียน ${res.movedStudents} คนไปห้อง ${deleteGradeReassign} เรียบร้อยแล้ว`
            : `ลบระดับชั้น ${deletingGrade.gradeLevel} (${res.deletedRoomsCount} ห้อง) เรียบร้อยแล้ว`,
      });
      if (activeSelectedRoom !== 'ALL' && roomSet.has(activeSelectedRoom)) {
        setSelectedRoom('ALL');
      }
      setDeletingGrade(null);
    } catch (err) {
      setDeleteGradeError(err instanceof Error ? err.message : 'ไม่สามารถลบระดับชั้นได้');
    } finally {
      setDeleteGradeSaving(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        รหัสนักเรียน: '67107',
        'ชื่อ-นามสกุล': 'เด็กชายกิตติพงศ์ ใจดี',
        ระดับชั้น: 'ม.1',
        ห้อง: '1',
        เลขที่: 7,
        ชื่อผู้ปกครอง: 'นางสมหญิง ใจดี',
        เบอร์โทรผู้ปกครอง: '081-234-5678',
        'LINE ID ผู้ปกครอง': 'somying_jd',
      },
      {
        รหัสนักเรียน: '67108',
        'ชื่อ-นามสกุล': 'เด็กหญิงปวีณา รักเรียน',
        ระดับชั้น: 'ม.1',
        ห้อง: '2',
        เลขที่: 1,
        ชื่อผู้ปกครอง: 'นายสมชาย รักเรียน',
        เบอร์โทรผู้ปกครอง: '089-876-5432',
        'LINE ID ผู้ปกครอง': 'somchai_rr',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sanitizeSpreadsheetRows(sampleRows));
    worksheet['!cols'] = [
      { wch: 15 },
      { wch: 28 },
      { wch: 12 },
      { wch: 10 },
      { wch: 10 },
      { wch: 26 },
      { wch: 18 },
      { wch: 20 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'รายชื่อนักเรียน');
    XLSX.writeFile(workbook, 'ตัวอย่างนำเข้านักเรียน_โรงเรียนธรรมโฆสิต.xlsx');
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExcelError(null);
    setExcelFileName(file.name);

    const MAX_EXCEL_FILE_BYTES = 5 * 1024 * 1024;
    const MAX_EXCEL_ROWS = 5000;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setExcelError('รองรับเฉพาะไฟล์ .xlsx, .xls หรือ .csv เท่านั้น');
      setExcelRows([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > MAX_EXCEL_FILE_BYTES) {
      setExcelError('ไฟล์มีขนาดใหญ่เกิน 5 MB กรุณาแบ่งไฟล์หรือลดข้อมูลก่อนนำเข้า');
      setExcelRows([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, {
        type: 'array',
        cellFormula: false,
        cellHTML: false,
      });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setExcelError('ไม่พบแผ่นงาน (Sheet) ในไฟล์ Excel นี้');
        setExcelRows([]);
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      if (rawObjects.length === 0) {
        setExcelError('ไม่พบแถวข้อมูลนักเรียนในไฟล์ที่เลือก');
        setExcelRows([]);
        return;
      }
      if (rawObjects.length > MAX_EXCEL_ROWS) {
        setExcelError(`จำนวนแถวเกินขีดจำกัด (${MAX_EXCEL_ROWS} แถวต่อครั้ง)`);
        setExcelRows([]);
        return;
      }

      const existingCodeSet = new Set(students.map((s) => s.studentCode));
      const parsedRows: ExcelImportStudentRow[] = rawObjects.map((rawObj, idx) => {
        const safePlain = toSafePlainStringRecord(rawObj);
        const normalized = Object.create(null) as Record<string, string>;
        for (const [k, v] of Object.entries(safePlain)) {
          const nk = normalizeHeaderKey(k);
          if (!nk || nk === '__proto__' || nk === 'constructor' || nk === 'prototype') continue;
          normalized[nk] = v;
        }

        const rawCode = pickCell(normalized, [
          'รหัสนักเรียน',
          'รหัส',
          'studentcode',
          'student_code',
          'code',
          'id',
        ]);
        const rawName = pickCell(normalized, [
          'ชื่อ-นามสกุล',
          'ชื่อนามสกุล',
          'ชื่อ-สกุล',
          'ชื่อนักเรียน',
          'fullname',
          'full_name',
          'name',
        ]);
        const rawGrade = pickCell(normalized, ['ระดับชั้น', 'ชั้น', 'ระดับ', 'gradelevel', 'grade']);
        const rawRoom = pickCell(normalized, ['ห้อง', 'ห้องที่', 'roomnumber', 'room']);
        const rawClassroomCombined = pickCell(normalized, [
          'ห้องเรียน',
          'ชั้น/ห้อง',
          'classroom',
          'class',
        ]);
        const rawNumber = pickCell(normalized, ['เลขที่', 'numberinroom', 'number', 'no']);
        const rawParent = pickCell(normalized, [
          'ชื่อผู้ปกครอง',
          'ผู้ปกครอง',
          'parentname',
          'parent',
        ]);
        const rawPhone = pickCell(normalized, [
          'เบอร์โทรผู้ปกครอง',
          'เบอร์โทร',
          'โทรศัพท์',
          'เบอร์ติดต่อ',
          'parentphone',
          'phone',
          'tel',
        ]);
        const rawLine = pickCell(normalized, [
          'LINE ID ผู้ปกครอง',
          'LINE ID',
          'lineid',
          'parentlineid',
          'line',
        ]);

        let finalGrade = rawGrade;
        let finalRoom = rawRoom;
        if ((!finalGrade || !finalRoom) && rawClassroomCombined) {
          const parsed = parseClassroomName(rawClassroomCombined);
          if (!finalGrade) finalGrade = parsed.gradeLevel;
          if (!finalRoom) finalRoom = parsed.roomNumber;
        }
        if (finalGrade && !finalRoom) {
          const parsed = parseClassroomName(finalGrade);
          finalGrade = parsed.gradeLevel;
          finalRoom = parsed.roomNumber;
        }

        const classroom = finalGrade && finalRoom ? `${finalGrade}/${finalRoom}` : '';
        const numParsed = rawNumber ? Number(rawNumber) : 1;

        const errors: string[] = [];
        if (
          !rawCode ||
          rawCode.length < 2 ||
          rawCode.length > BLUEPRINT_LIMITS.MAX_CODE ||
          !BLUEPRINT_LIMITS.ID_PATTERN.test(rawCode)
        ) {
          errors.push('รหัสนักเรียนต้องเป็น A-Z, 0-9, -, _ (2–20 ตัว)');
        }
        if (!rawName || rawName.length < 2 || rawName.length > BLUEPRINT_LIMITS.MAX_NAME) {
          errors.push('ชื่อ-นามสกุลไม่ถูกต้อง');
        }
        if (
          !finalGrade ||
          !finalRoom ||
          finalGrade.length > BLUEPRINT_LIMITS.MAX_GRADE_LEVEL ||
          finalRoom.length > BLUEPRINT_LIMITS.MAX_ROOM_NUMBER ||
          classroom.length < 2 ||
          classroom.length > BLUEPRINT_LIMITS.MAX_ROOM
        ) {
          errors.push('ระดับชั้น/ห้องไม่ถูกต้อง');
        }
        if (
          Number.isNaN(numParsed) ||
          !Number.isInteger(numParsed) ||
          numParsed < 1 ||
          numParsed > 200
        ) {
          errors.push('เลขที่ต้องเป็น 1–200');
        }
        if (!rawParent || rawParent.length < 2 || rawParent.length > BLUEPRINT_LIMITS.MAX_NAME) {
          errors.push('ต้องระบุชื่อผู้ปกครอง (>= 2 ตัวอักษร)');
        }

        return {
          rowNumber: idx + 2,
          studentCode: rawCode,
          fullName: rawName,
          gradeLevel: finalGrade,
          roomNumber: finalRoom,
          classroom,
          numberInRoom: Number.isNaN(numParsed) ? 1 : Math.floor(numParsed),
          parentName: rawParent,
          parentPhone: rawPhone.slice(0, BLUEPRINT_LIMITS.MAX_PHONE),
          parentLineId: rawLine.slice(0, BLUEPRINT_LIMITS.MAX_LINE_ID),
          error: errors.length > 0 ? errors.join(', ') : undefined,
          isUpdate: existingCodeSet.has(rawCode),
        };
      });

      setExcelRows(parsedRows);
    } catch (err) {
      setExcelError(
        err instanceof Error
          ? `อ่านไฟล์ Excel ไม่สำเร็จ: ${err.message}`
          : 'ไม่สามารถอ่านไฟล์ Excel ได้ กรุณาตรวจสอบรูปแบบไฟล์'
      );
      setExcelRows([]);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const excelSummary = useMemo(() => {
    const valid = excelRows.filter((r) => !r.error);
    const errors = excelRows.filter((r) => Boolean(r.error));
    const updates = valid.filter((r) => r.isUpdate).length;
    const creates = valid.length - updates;
    const existingSet = new Set(classroomEntities.map((c) => c.displayName));
    const newRooms = Array.from(new Set(valid.map((r) => r.classroom))).filter(
      (room) => !existingSet.has(room)
    );
    return {
      total: excelRows.length,
      validCount: valid.length,
      errorCount: errors.length,
      creates,
      updates,
      newRooms,
    };
  }, [excelRows, classroomEntities]);

  const handleConfirmExcelImport = async () => {
    if (excelSummary.validCount === 0) return;
    setImportingExcel(true);
    setExcelError(null);
    try {
      const res = await onImportExcelStudents(excelRows);
      setBanner({
        type: 'success',
        text: `นำเข้าข้อมูลจาก Excel สำเร็จ: เพิ่มใหม่ ${res.createdCount} คน, อัปเดต ${res.updatedCount} คน${
          res.classroomsCreatedCount > 0 ? `, สร้างห้องเรียนใหม่อัตโนมัติ ${res.classroomsCreatedCount} ห้อง` : ''
        }`,
      });
      setExcelRows([]);
      setExcelFileName('');
      setActivePanel('none');
    } catch (err) {
      setExcelError(err instanceof Error ? err.message : 'นำเข้าข้อมูลไม่สำเร็จ');
    } finally {
      setImportingExcel(false);
    }
  };

  const handleOpenContact = async (stu: Student) => {
    try {
      const contact = await onFetchPrivateContact(stu.id);
      setContactModal({ student: stu, contact });
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถดึงข้อมูลเบอร์ติดต่อผู้ปกครองได้ กรุณาลองใหม่อีกครั้ง',
      });
    }
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <StudentsDirectoryGraphic
        totalStudents={students.filter((s) => s.active).length}
        totalClassrooms={dynamicClassrooms.length}
      />

      {/* Status Banner */}
      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-700 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium hover:underline shrink-0 cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {/* Header & Action Buttons */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            ทะเบียนนักเรียน{canManageStructure ? 'และระดับชั้น' : 'ในห้องที่ปรึกษา'} โรงเรียนธรรมโฆสิต
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {canManageStructure
              ? 'จัดการระดับชั้น ห้องเรียน เพิ่มรายชื่อนักเรียนรายบุคคล หรือนำเข้าข้อมูลจำนวนมากด้วยไฟล์ Excel'
              : scopedClassrooms && scopedClassrooms.length > 0
                ? `ดูแลรายชื่อและข้อมูลผู้ปกครองเฉพาะห้องเรียนที่ได้รับมอบหมาย: ${scopedClassrooms.join(', ')}`
                : 'ยังไม่ได้รับมอบหมายห้องเรียนที่ปรึกษา กรุณาติดต่อผู้ดูแลระบบ'}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 shrink-0">
          {canManageStructure && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActivePanel((prev) => (prev === 'classrooms' ? 'none' : 'classrooms'))
                }
                className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                  activePanel === 'classrooms'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Layers className="w-4 h-4" />
                จัดการระดับชั้น / ห้อง
              </button>

              <button
                type="button"
                onClick={() => setActivePanel((prev) => (prev === 'excel' ? 'none' : 'excel'))}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                  activePanel === 'excel'
                    ? 'bg-emerald-800 border-emerald-800 text-white'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                นำเข้าด้วย Excel
              </button>
            </>
          )}

          {(!scopedClassrooms || scopedClassrooms.length > 0) && (
            <>
              <button
                type="button"
                onClick={() => setShowQrCardsModal(true)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#0F3D5E]" />
                พิมพ์บัตร QR นักเรียน
              </button>
              <button
                type="button"
                onClick={openAddStudentPanel}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                เพิ่มนักเรียนใหม่
              </button>
            </>
          )}
        </div>
      </div>

      {/* Panel 1: Grade Level & Room Manager */}
      {activePanel === 'classrooms' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                จัดการระดับชั้นและห้องเรียน (เพิ่ม · แก้ไข · ลบ)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                เพิ่มระดับชั้นใหม่ แก้ไขชื่อระดับชั้น/หมายเลขห้อง หรือลบห้องเรียนพร้อมย้ายรายชื่อนักเรียนและเชื่อมโยงข้อมูลทุกส่วนให้อัตโนมัติ
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="ปิดหน้าต่างจัดการระดับชั้น"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Switcher & Add Form */}
          <form onSubmit={handleSaveClassroom} className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setClassError(null);
                    setMgrMode('single');
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    mgrMode === 'single'
                      ? 'bg-[#0F3D5E] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มห้องเรียนเดี่ยว
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClassError(null);
                    setMgrMode('grade');
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    mgrMode === 'grade'
                      ? 'bg-[#0F3D5E] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  เพิ่มระดับชั้นใหม่ / หลายห้อง
                </button>
              </div>
              <span className="text-xs text-slate-500">
                รวม {gradeGroups.length} ระดับชั้น · {sortedClassroomEntities.length} ห้องเรียน
              </span>
            </div>

            {classError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {classError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ระดับชั้น</label>
                <select
                  value={mgrGrade}
                  onChange={(e) => setMgrGrade(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {allGradeOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                  <option value="__custom__">กำหนดชื่อระดับชั้นเอง...</option>
                </select>
              </div>

              {mgrGrade === '__custom__' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ระบุชื่อระดับชั้น (เช่น ปวช.1, EP.1)
                  </label>
                  <input
                    required
                    value={mgrCustomGrade}
                    maxLength={BLUEPRINT_LIMITS.MAX_GRADE_LEVEL}
                    onChange={(e) => setMgrCustomGrade(e.target.value)}
                    placeholder="เช่น ปวช.1"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>
              )}

              {mgrMode === 'single' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ห้อง (เช่น 1, 2, พิเศษ)
                  </label>
                  <input
                    ref={mgrRoomInputRef}
                    required
                    value={mgrRoom}
                    maxLength={BLUEPRINT_LIMITS.MAX_ROOM_NUMBER}
                    onChange={(e) => setMgrRoom(e.target.value)}
                    placeholder="1"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>
              ) : (
                <div className={mgrGrade === '__custom__' ? '' : 'lg:col-span-2'}>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รายการห้องที่จะสร้าง (คั่นด้วย , หรือเว้นวรรค)
                  </label>
                  <input
                    required
                    value={mgrRoomsBatch}
                    onChange={(e) => setMgrRoomsBatch(e.target.value)}
                    placeholder="เช่น 1, 2, 3 หรือ 1, พิเศษ"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>
              )}

              <div>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {mgrMode === 'grade' ? <FolderPlus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {savingClass
                    ? 'กำลังบันทึก...'
                    : mgrMode === 'grade'
                      ? `สร้าง ${parsedBatchRooms.length} ห้อง`
                      : `เพิ่มห้อง ${effectiveMgrClassroom || ''}`}
                </button>
              </div>
            </div>

            {mgrMode === 'grade' && effectiveMgrGrade && parsedBatchRooms.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <span>ตัวอย่างห้องที่จะสร้าง:</span>
                {parsedBatchRooms.map((rm) => (
                  <span
                    key={rm}
                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-medium text-slate-800"
                  >
                    {effectiveMgrGrade}/{rm}
                  </span>
                ))}
              </div>
            )}
          </form>

          {/* Unregistered rooms from student roster */}
          {unregisteredStudentRooms.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-900">
                <p className="font-semibold">
                  พบห้องเรียนในรายชื่อนักเรียนที่ยังไม่ได้ลงทะเบียนโครงสร้าง ({unregisteredStudentRooms.length} ห้อง)
                </p>
                <p className="mt-0.5 text-amber-800">
                  {unregisteredStudentRooms.map((r) => `${r.displayName} (${r.count} คน)`).join(', ')}
                </p>
              </div>
              <button
                type="button"
                disabled={savingClass}
                onClick={async () => {
                  setSavingClass(true);
                  try {
                    for (const r of unregisteredStudentRooms) {
                      await onUpsertClassroom({
                        gradeLevel: r.parsed.gradeLevel,
                        roomNumber: r.parsed.roomNumber,
                        active: true,
                      });
                    }
                    setBanner({
                      type: 'success',
                      text: `ลงทะเบียนห้องเรียนจากรายชื่อนักเรียนครบ ${unregisteredStudentRooms.length} ห้องแล้ว`,
                    });
                  } catch (err) {
                    setClassError(err instanceof Error ? err.message : 'ไม่สามารถลงทะเบียนห้องได้');
                  } finally {
                    setSavingClass(false);
                  }
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium shrink-0 cursor-pointer"
              >
                เพิ่มห้องทั้งหมดเข้าระบบ
              </button>
            </div>
          )}

          {/* Grouped Grade Levels & Classrooms */}
          <div className="space-y-3">
            {gradeGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                ยังไม่มีระดับชั้นหรือห้องเรียนในระบบ กรุณาเพิ่มระดับชั้นและห้องเรียนด้านบน
              </div>
            ) : (
              gradeGroups.map((group) => (
                <div
                  key={group.gradeLevel}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden"
                >
                  {/* Grade Level Header */}
                  <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2.5 py-1 rounded-lg bg-[#0F3D5E]/10 text-[#0F3D5E] text-sm font-bold">
                        {group.gradeLevel}
                      </span>
                      <div className="text-xs text-slate-600">
                        <span className="font-medium text-slate-900">ระดับชั้น {group.gradeLevel}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span className="font-mono tabular-nums">{group.classrooms.length}</span> ห้อง
                        <span className="mx-1.5 text-slate-300">·</span>
                        นักเรียน <span className="font-mono tabular-nums font-medium text-slate-800">{group.totalStudents}</span> คน
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMgrMode('single');
                          if (allGradeOptions.includes(group.gradeLevel)) {
                            setMgrGrade(group.gradeLevel);
                            setMgrCustomGrade('');
                          } else {
                            setMgrGrade('__custom__');
                            setMgrCustomGrade(group.gradeLevel);
                          }
                          setMgrRoom(String(group.classrooms.length + 1));
                          setTimeout(() => mgrRoomInputRef.current?.focus(), 50);
                        }}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        เพิ่มห้อง
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditGradeModal(group.gradeLevel, group.classrooms)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        แก้ไขระดับชั้น
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteGradeModal(group.gradeLevel, group.classrooms)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ลบระดับชั้น
                      </button>
                    </div>
                  </div>

                  {/* Rooms Grid inside Grade */}
                  <div className="p-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {group.classrooms.map((cls) => {
                      const count = studentCountByRoom.get(cls.displayName) || 0;
                      return (
                        <div
                          key={cls.id}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                            cls.active
                              ? 'bg-white border-slate-200'
                              : 'bg-slate-100/80 border-slate-200 opacity-75'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {cls.displayName}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                ห้อง {cls.roomNumber} · นักเรียน{' '}
                                <span className="font-mono tabular-nums font-medium text-slate-700">{count}</span> คน
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium shrink-0 ${
                                cls.active
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {cls.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                            </span>
                          </div>

                          <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => openEditClassroomModal(cls)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              แก้ไข
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleClassroom(cls.id, !cls.active)}
                              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                                cls.active
                                  ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              }`}
                            >
                              {cls.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteClassroomModal(cls)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                              aria-label={`ลบห้องเรียน ${cls.displayName}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              ลบ
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Panel 2: Excel Import */}
      {activePanel === 'excel' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                นำเข้าข้อมูลนักเรียนด้วยไฟล์ Excel (.xlsx / .xls / .csv)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                รองรับคอลัมน์ <span className="font-medium">รหัสนักเรียน, ชื่อ-นามสกุล, ระดับชั้น, ห้อง</span> (หรือคอลัมน์รวม <span className="font-medium">ห้องเรียน</span> เช่น ม.1/1), <span className="font-medium">เลขที่, ชื่อผู้ปกครอง, เบอร์โทรผู้ปกครอง, LINE ID</span> — ระบบจะสร้างระดับชั้น/ห้องเรียนใหม่ให้อัตโนมัติ
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                ดาวน์โหลดไฟล์ตัวอย่าง (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('none')}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="ปิดหน้าต่างนำเข้า Excel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {excelError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              {excelError}
            </div>
          )}

          {/* File Picker */}
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-5 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {excelFileName ? `ไฟล์ที่เลือก: ${excelFileName}` : 'เลือกไฟล์รายชื่อนักเรียนจากเครื่อง'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  รองรับ .xlsx, .xls, .csv (ตรวจสอบข้อมูลก่อนบันทึกลง Firebase ทุกครั้ง)
                </p>
              </div>
            </div>

            <label className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer shrink-0">
              <FileSpreadsheet className="w-4 h-4" />
              เลือกไฟล์ Excel
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelFileChange}
                className="sr-only"
              />
            </label>
          </div>

          {/* Excel Preview Table */}
          {excelRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="text-slate-700">
                    อ่านได้ทั้งหมด <strong className="font-mono tabular-nums">{excelSummary.total}</strong> แถว
                  </span>
                  <span className="text-emerald-800 font-medium">
                    พร้อมนำเข้า <strong className="font-mono tabular-nums">{excelSummary.validCount}</strong> รายการ
                    (เพิ่มใหม่ {excelSummary.creates} · อัปเดต {excelSummary.updates})
                  </span>
                  {excelSummary.errorCount > 0 && (
                    <span className="text-red-700 font-medium">
                      พบข้อผิดพลาด <strong className="font-mono tabular-nums">{excelSummary.errorCount}</strong> แถว (จะถูกข้าม)
                    </span>
                  )}
                  {excelSummary.newRooms.length > 0 && (
                    <span className="text-sky-800 font-medium">
                      สร้างห้องใหม่อัตโนมัติ: {excelSummary.newRooms.join(', ')}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={importingExcel || excelSummary.validCount === 0}
                  onClick={handleConfirmExcelImport}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {importingExcel
                    ? 'กำลังนำเข้าสู่ Firebase...'
                    : `ยืนยันนำเข้า ${excelSummary.validCount} รายการ`}
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-80 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600 sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="text-left font-medium px-3 py-2.5">แถว</th>
                      <th className="text-left font-medium px-3 py-2.5">ผลการตรวจ</th>
                      <th className="text-left font-medium px-3 py-2.5">รหัส</th>
                      <th className="text-left font-medium px-3 py-2.5">ชื่อ-นามสกุล</th>
                      <th className="text-left font-medium px-3 py-2.5">ระดับชั้น</th>
                      <th className="text-left font-medium px-3 py-2.5">ห้อง</th>
                      <th className="text-right font-medium px-3 py-2.5">เลขที่</th>
                      <th className="text-left font-medium px-3 py-2.5">ผู้ปกครอง</th>
                      <th className="text-left font-medium px-3 py-2.5">เบอร์โทร</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {excelRows.map((row) => (
                      <tr
                        key={`${row.rowNumber}_${row.studentCode}`}
                        className={row.error ? 'bg-red-50/70' : 'hover:bg-slate-50'}
                      >
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-500">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2">
                          {row.error ? (
                            <span className="text-red-700 font-medium">{row.error}</span>
                          ) : row.isUpdate ? (
                            <span className="text-amber-700 font-medium">อัปเดตข้อมูล</span>
                          ) : (
                            <span className="text-emerald-700 font-medium">เพิ่มใหม่</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-800">
                          {row.studentCode || '-'}
                        </td>
                        <td className="px-3 py-2 text-slate-900 font-medium">
                          {row.fullName || '-'}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.gradeLevel || '-'}</td>
                        <td className="px-3 py-2 text-slate-700">{row.roomNumber || '-'}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                          {row.numberInRoom}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.parentName || '-'}</td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-600">
                          {row.parentPhone || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Panel 3 removed: Add / Edit Student is now rendered as a centered modal below */}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setSelectedRoom('ALL')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeSelectedRoom === 'ALL' ? 'bg-[#0F3D5E] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              ทุกห้อง ({students.length})
            </button>
            {dynamicClassrooms.map((room) => {
              const count = studentCountByRoom.get(room) || 0;
              return (
                <button
                  key={room}
                  type="button"
                  onClick={() => setSelectedRoom(room)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeSelectedRoom === room
                      ? 'bg-[#0F3D5E] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  {room} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหารหัส ชื่อ ระดับชั้น..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 mr-1">สถานะ:</span>
            {(
              [
                { id: 'ALL', label: `ทั้งหมด (${statusCounts.total})` },
                { id: 'active', label: `กำลังศึกษา (${statusCounts.active})` },
                { id: 'inactive', label: `พักสถานะ (${statusCounts.inactive})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  statusFilter === opt.id
                    ? opt.id === 'active'
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : opt.id === 'inactive'
                        ? 'border-slate-700 bg-slate-700 text-white'
                        : 'border-[#0F3D5E] bg-[#0F3D5E] text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSelectedRoom !== 'ALL' && canManagePdpa && onBulkApproveRoomPdpa && filtered.length > 0 && (
              <button
                type="button"
                disabled={bulkPdpaSaving}
                onClick={async () => {
                  setBulkPdpaSaving(true);
                  setBanner(null);
                  try {
                    const roomStudents = students.filter(
                      (s) => s.active && s.classroom === activeSelectedRoom
                    );
                    await onBulkApproveRoomPdpa(activeSelectedRoom, roomStudents);
                    setBanner({
                      type: 'success',
                      text: `บันทึกความยินยอม PDPA ทั้งห้อง ${activeSelectedRoom} (${roomStudents.length} คน) เรียบร้อยแล้ว`,
                    });
                  } catch (err) {
                    setBanner({
                      type: 'error',
                      text: err instanceof Error ? err.message : 'ไม่สามารถบันทึก PDPA แบบกลุ่มได้',
                    });
                  } finally {
                    setBulkPdpaSaving(false);
                  }
                }}
                className="min-h-[34px] px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{bulkPdpaSaving ? 'กำลังบันทึก...' : `อนุมัติ PDPA ทั้งห้อง ${activeSelectedRoom}`}</span>
              </button>
            )}
            <span className="text-xs text-slate-500">
              แสดง {filtered.length} คน
            </span>
          </div>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {canDeleteStudents && validSelectedIds.size > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-red-900">
            <CheckCircle2 className="w-4 h-4 text-red-700 shrink-0" />
            <span>
              เลือกนักเรียนแล้ว <strong>{validSelectedIds.size} คน</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedStudentIds(new Set())}
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-100/50 text-xs font-medium text-slate-700 cursor-pointer"
            >
              ยกเลิกการเลือก
            </button>
            <button
              type="button"
              onClick={openBulkDeleteModal}
              className="min-h-[36px] px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ลบนักเรียนที่เลือก ({validSelectedIds.size} คน)
            </button>
          </div>
        </div>
      )}

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                {canDeleteStudents && (
                  <th className="px-4 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      disabled={filtered.length === 0}
                      aria-label="เลือกนักเรียนทั้งหมดที่แสดง"
                      className="w-4 h-4 rounded border-slate-300 text-[#0F3D5E] cursor-pointer"
                    />
                  </th>
                )}
                <th className="text-left font-medium px-4 py-3">รหัส</th>
                <th className="text-left font-medium px-3 py-3">ชื่อ - นามสกุล</th>
                <th className="text-left font-medium px-3 py-3">ระดับชั้น / ห้อง</th>
                <th className="text-right font-medium px-3 py-3">เลขที่</th>
                <th className="text-left font-medium px-3 py-3">ผู้ปกครอง</th>
                <th className="text-left font-medium px-3 py-3">สถานะ</th>
                <th className="text-left font-medium px-3 py-3">PDPA</th>
                <th className="text-right font-medium px-5 py-3">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canDeleteStudents ? 9 : 8}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    ไม่พบรายชื่อนักเรียนในห้องเรียนหรือเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filtered.map((stu) => {
                  const parsed = parseClassroomName(stu.classroom);
                  const isSelected = validSelectedIds.has(stu.id);
                  return (
                    <tr
                      key={stu.id}
                      className={isSelected ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-slate-50/70'}
                    >
                      {canDeleteStudents && (
                        <td className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectStudent(stu.id)}
                            aria-label={`เลือกนักเรียน ${stu.fullName}`}
                            className="w-4 h-4 rounded border-slate-300 text-[#0F3D5E] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600">
                        {stu.studentCode}
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-900">{stu.fullName}</td>
                      <td className="px-3 py-3 text-slate-700">
                        <span className="font-medium text-slate-900">{stu.classroom}</span>
                        <span className="text-xs text-slate-400 ml-1.5">
                          ({parsed.gradeLevel} ห้อง {parsed.roomNumber})
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700">
                        {stu.numberInRoom}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{stu.parentName}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            stu.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {stu.active ? 'กำลังศึกษา' : 'พักสถานะ'}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {(() => {
                          const consent = pdpaConsentsByStudent?.[stu.id];
                          const status = consent?.consentStatus || 'pending';
                          const badgeCls =
                            status === 'consented'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : status === 'declined'
                                ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100';
                          const label =
                            status === 'consented'
                              ? 'ยินยอม'
                              : status === 'declined'
                                ? 'ไม่ยินยอม'
                                : 'รอเอกสาร';
                          if (canManagePdpa && onOpenPdpaConsent) {
                            return (
                              <button
                                type="button"
                                onClick={() => onOpenPdpaConsent(stu)}
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${badgeCls}`}
                                title="คลิกเพื่อแก้ไขความยินยอม PDPA ผู้ปกครอง"
                              >
                                {status === 'declined' ? (
                                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{label}</span>
                              </button>
                            );
                          }
                          return (
                            <span
                              className={`px-2 py-0.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${badgeCls}`}
                            >
                              {label}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-5 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {onSelectStudent && (
                          <button
                            type="button"
                            onClick={() => onSelectStudent(stu)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-xs font-medium text-sky-900 hover:bg-sky-100 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            ประวัติ/เชิญ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEditStudent(stu)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenContact(stu)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          ผู้ปกครอง
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStudentActive(stu)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          {stu.active ? 'ระงับ' : 'เปิดใช้'}
                        </button>
                        {canDeleteStudents && (
                          <button
                            type="button"
                            onClick={() => openSingleDeleteModal(stu)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบ
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Private Contact Modal */}
      {contactModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">ข้อมูลติดต่อผู้ปกครอง</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {contactModal.student.fullName} · {contactModal.student.classroom}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContactModal(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-2 text-sm">
              <p>
                <span className="text-slate-500">ชื่อผู้ปกครอง:</span>{' '}
                <span className="font-medium text-slate-900">{contactModal.student.parentName}</span>
              </p>
              <p className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#0F3D5E]" />
                <span className="font-mono tabular-nums text-slate-900">
                  {contactModal.contact?.parentPhone || 'ไม่ระบุ'}
                </span>
              </p>
              <p>
                <span className="text-slate-500">LINE ID:</span>{' '}
                <span className="font-mono text-slate-900">
                  {contactModal.contact?.parentLineId || 'ไม่ระบุ'}
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {showQrCardsModal && (
        <StudentQRCardsModal
          students={students}
          classrooms={dynamicClassrooms}
          onClose={() => setShowQrCardsModal(false)}
        />
      )}

      {/* Edit Classroom Modal */}
      {editingClassroom && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmEditClassroom}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  แก้ไขห้องเรียน {editingClassroom.displayName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  นักเรียนในห้องนี้: {studentCountByRoom.get(editingClassroom.displayName) || 0} คน
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingClassroom(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editClsError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {editClsError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ระดับชั้น</label>
                <select
                  value={editClsGrade}
                  onChange={(e) => setEditClsGrade(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {allGradeOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                  <option value="__custom__">กำหนดชื่อระดับชั้นเอง...</option>
                </select>
              </div>

              {editClsGrade === '__custom__' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ระบุชื่อระดับชั้น
                  </label>
                  <input
                    required
                    value={editClsCustomGrade}
                    maxLength={BLUEPRINT_LIMITS.MAX_GRADE_LEVEL}
                    onChange={(e) => setEditClsCustomGrade(e.target.value)}
                    placeholder="เช่น ปวช.1"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หมายเลขห้อง</label>
                <input
                  required
                  value={editClsRoom}
                  maxLength={BLUEPRINT_LIMITS.MAX_ROOM_NUMBER}
                  onChange={(e) => setEditClsRoom(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editClsActive}
                  onChange={(e) => setEditClsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#0F3D5E]"
                />
                เปิดใช้งานห้องเรียนนี้ในระบบ
              </label>
            </div>

            {(() => {
              const targetGrade =
                editClsGrade === '__custom__' ? editClsCustomGrade.trim() : editClsGrade.trim();
              const nextName = targetGrade && editClsRoom.trim() ? `${targetGrade}/${editClsRoom.trim()}` : '';
              const stuCount = studentCountByRoom.get(editingClassroom.displayName) || 0;
              if (nextName && nextName !== editingClassroom.displayName) {
                return (
                  <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900 flex items-start gap-2">
                    <ArrowRight className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      เปลี่ยนชื่อจาก <strong>{editingClassroom.displayName}</strong> เป็น{' '}
                      <strong>{nextName}</strong> ระบบจะย้ายนักเรียน ({stuCount} คน) ประวัติเช็คชื่อ พฤติกรรม ตารางสอน และ PDPA ให้อัตโนมัติ
                    </span>
                  </div>
                );
              }
              return null;
            })()}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingClassroom(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={editClsSaving}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {editClsSaving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Classroom Modal */}
      {deletingClassroom && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmDeleteClassroom}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    ลบห้องเรียน {deletingClassroom.displayName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ระดับชั้น {deletingClassroom.gradeLevel} · ห้อง {deletingClassroom.roomNumber}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingClassroom(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteClsError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {deleteClsError}
              </div>
            )}

            {(() => {
              const stuCount = studentCountByRoom.get(deletingClassroom.displayName) || 0;
              const otherRooms = sortedClassroomEntities.filter(
                (c) => c.displayName !== deletingClassroom.displayName
              );
              if (stuCount === 0) {
                return (
                  <p className="text-sm text-slate-700">
                    ห้องเรียนนี้ไม่มีรายชื่อนักเรียน ยืนยันการลบห้อง{' '}
                    <strong>{deletingClassroom.displayName}</strong> ออกจากระบบใช่หรือไม่?
                  </p>
                );
              }
              return (
                <div className="space-y-3">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    พบนักเรียนในห้องนี้ <strong>{stuCount} คน</strong> กรุณาเลือกห้องเรียนปลายทางสำหรับย้ายนักเรียนก่อนลบห้อง
                  </div>
                  {otherRooms.length === 0 ? (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      ยังไม่มีห้องเรียนปลายทางอื่นในระบบ กรุณาเพิ่มห้องเรียนใหม่อย่างน้อย 1 ห้องก่อนย้ายนักเรียนและลบห้องนี้
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ย้ายนักเรียนทั้งหมดไปที่ห้อง
                      </label>
                      <select
                        required
                        value={deleteClsReassign}
                        onChange={(e) => setDeleteClsReassign(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      >
                        <option value="">-- เลือกห้องเรียนปลายทาง --</option>
                        {otherRooms.map((r) => (
                          <option key={r.id} value={r.displayName}>
                            {r.displayName} ({studentCountByRoom.get(r.displayName) || 0} คน)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingClassroom(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={deleteClsSaving}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {deleteClsSaving ? 'กำลังลบ...' : 'ยืนยันลบห้องเรียน'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Grade Level Modal */}
      {editingGrade && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmEditGrade}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  แก้ไขชื่อระดับชั้น "{editingGrade.gradeLevel}"
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  มีผลกับทุกห้องเรียนในระดับชั้นนี้ ({editingGrade.classrooms.length} ห้อง)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGrade(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editGradeError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {editGradeError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ชื่อระดับชั้นใหม่ (เช่น ม.1, ม.1 พิเศษ, ม.4 วิทย์-คณิต)
              </label>
              <input
                required
                value={editGradeName}
                maxLength={BLUEPRINT_LIMITS.MAX_GRADE_LEVEL}
                onChange={(e) => setEditGradeName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            {editGradeName.trim() && editGradeName.trim() !== editingGrade.gradeLevel && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900 space-y-1">
                <p className="font-semibold">ตัวอย่างห้องที่จะเปลี่ยนชื่ออัตโนมัติ:</p>
                <div className="flex flex-wrap gap-1.5">
                  {editingGrade.classrooms.map((c) => (
                    <span
                      key={c.id}
                      className="px-2 py-0.5 rounded bg-white border border-sky-200 font-medium"
                    >
                      {c.displayName} → {editGradeName.trim()}/{c.roomNumber}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingGrade(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={editGradeSaving}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {editGradeSaving ? 'กำลังบันทึก...' : 'บันทึกชื่อระดับชั้น'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Grade Level Modal */}
      {deletingGrade && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmDeleteGrade}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    ลบระดับชั้น "{deletingGrade.gradeLevel}"
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    จะลบห้องเรียนทั้งหมดในระดับชั้นนี้ ({deletingGrade.classrooms.length} ห้อง)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingGrade(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteGradeError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {deleteGradeError}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              ห้องเรียนที่จะถูกลบ:{' '}
              <span className="font-semibold text-slate-900">
                {deletingGrade.classrooms.map((c) => c.displayName).join(', ')}
              </span>
            </div>

            {(() => {
              const roomSet = new Set(deletingGrade.classrooms.map((c) => c.displayName));
              const totalStudents = deletingGrade.classrooms.reduce(
                (sum, c) => sum + (studentCountByRoom.get(c.displayName) || 0),
                0
              );
              const outsideRooms = sortedClassroomEntities.filter((c) => !roomSet.has(c.displayName));
              if (totalStudents === 0) {
                return (
                  <p className="text-sm text-slate-700">
                    ไม่มีรายชื่อนักเรียนในระดับชั้นนี้ ยืนยันการลบระดับชั้น{' '}
                    <strong>{deletingGrade.gradeLevel}</strong> ทั้งหมดใช่หรือไม่?
                  </p>
                );
              }
              return (
                <div className="space-y-3">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    พบนักเรียนในระดับชั้นนี้รวม <strong>{totalStudents} คน</strong> กรุณาเลือกห้องเรียนปลายทางนอกระดับชั้นนี้สำหรับย้ายนักเรียนก่อนลบ
                  </div>
                  {outsideRooms.length === 0 ? (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      ยังไม่มีห้องเรียนในระดับชั้นอื่นสำหรับย้ายนักเรียน กรุณาเพิ่มระดับชั้น/ห้องเรียนปลายทางก่อนลบระดับชั้นนี้
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ย้ายนักเรียนทั้งหมดไปที่ห้อง
                      </label>
                      <select
                        required
                        value={deleteGradeReassign}
                        onChange={(e) => setDeleteGradeReassign(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      >
                        <option value="">-- เลือกห้องเรียนปลายทาง --</option>
                        {outsideRooms.map((r) => (
                          <option key={r.id} value={r.displayName}>
                            {r.displayName} ({studentCountByRoom.get(r.displayName) || 0} คน)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingGrade(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={deleteGradeSaving}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                {deleteGradeSaving ? 'กำลังลบ...' : 'ยืนยันลบระดับชั้น'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {showStudentModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitStudent}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xl my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingStudent
                    ? `แก้ไขข้อมูลนักเรียน: ${editingStudent.fullName}`
                    : 'เพิ่มรายชื่อนักเรียนใหม่'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ระบุระดับชั้นและห้องเรียนได้อิสระ (ห้องที่เลือก:{' '}
                  <span className="font-semibold text-[#0F3D5E]">
                    {effectiveStudentClassroom || '-'}
                  </span>
                  )
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetStudentForm();
                  setShowStudentModal(false);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="ปิดแบบฟอร์มนักเรียน"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {formError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  รหัสนักเรียน (เช่น 67107)
                </label>
                <input
                  required
                  disabled={Boolean(editingStudent && !canEditStudentCode)}
                  value={studentCode}
                  maxLength={BLUEPRINT_LIMITS.MAX_CODE}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="A-Z, 0-9, -, _"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 text-sm font-mono"
                />
                {editingStudent && !canEditStudentCode && (
                  <p className="text-[11px] text-slate-400 mt-1">
                    เฉพาะผู้ดูแลระบบเท่านั้นที่แก้ไขรหัสนักเรียนได้
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อ - นามสกุลนักเรียน
                </label>
                <input
                  required
                  value={fullName}
                  maxLength={BLUEPRINT_LIMITS.MAX_NAME}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="ด.ช./ด.ญ./นาย/นางสาว ..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {scopedClassrooms && scopedClassrooms.length > 0 ? (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ห้องเรียนที่ปรึกษา
                  </label>
                  <select
                    value={effectiveStudentClassroom}
                    onChange={(e) => {
                      const parsed = parseClassroomName(e.target.value);
                      if (allGradeOptions.includes(parsed.gradeLevel)) {
                        setGradeLevel(parsed.gradeLevel);
                        setCustomGradeLevel('');
                      } else {
                        setGradeLevel('__custom__');
                        setCustomGradeLevel(parsed.gradeLevel);
                      }
                      setRoomNumber(parsed.roomNumber);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {scopedClassrooms.map((room) => (
                      <option key={room} value={room}>
                        ห้อง {room}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ระดับชั้น</label>
                    <select
                      value={gradeLevel}
                      onChange={(e) => setGradeLevel(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                    >
                      {allGradeOptions.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                      <option value="__custom__">กำหนดระดับชั้นเอง...</option>
                    </select>
                  </div>

                  {gradeLevel === '__custom__' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ระบุระดับชั้น
                      </label>
                      <input
                        required
                        value={customGradeLevel}
                        maxLength={BLUEPRINT_LIMITS.MAX_GRADE_LEVEL}
                        onChange={(e) => setCustomGradeLevel(e.target.value)}
                        placeholder="เช่น ปวช.1"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      ห้อง (เช่น 1, 2)
                    </label>
                    <input
                      required
                      list="modal-existing-room-numbers"
                      value={roomNumber}
                      maxLength={BLUEPRINT_LIMITS.MAX_ROOM_NUMBER}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder="1"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <datalist id="modal-existing-room-numbers">
                      {Array.from(
                        new Set(
                          classroomEntities
                            .filter((c) => c.gradeLevel === effectiveStudentGrade)
                            .map((c) => c.roomNumber)
                        )
                      ).map((rm) => (
                        <option key={rm} value={rm} />
                      ))}
                    </datalist>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={200}
                  value={numberInRoom}
                  onChange={(e) => setNumberInRoom(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>

              <div className="sm:col-span-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-800">ข้อมูลติดต่อผู้ปกครอง</p>
                  {loadingContact && (
                    <span className="text-[11px] text-slate-500">กำลังโหลดเบอร์ติดต่อ...</span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อผู้ปกครอง</label>
                <input
                  required
                  value={parentName}
                  maxLength={BLUEPRINT_LIMITS.MAX_NAME}
                  onChange={(e) => setParentName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  เบอร์โทรผู้ปกครอง
                </label>
                <input
                  value={parentPhone}
                  maxLength={BLUEPRINT_LIMITS.MAX_PHONE}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="08x-xxx-xxxx"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  LINE ID ผู้ปกครอง
                </label>
                <input
                  value={parentLineId}
                  maxLength={BLUEPRINT_LIMITS.MAX_LINE_ID}
                  onChange={(e) => setParentLineId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>

              {editingStudent && (
                <div className="sm:col-span-3 pt-1">
                  <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editStudentActive}
                      onChange={(e) => setEditStudentActive(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-emerald-700"
                    />
                    สถานะกำลังศึกษา (หากนำเครื่องหมายออก จะเปลี่ยนเป็นพักสถานะโดยยังเก็บประวัติเดิมไว้)
                  </label>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  resetStudentForm();
                  setShowStudentModal(false);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting
                  ? 'กำลังบันทึก...'
                  : editingStudent
                    ? 'บันทึกการแก้ไข'
                    : 'บันทึกนักเรียนใหม่'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Student(s) Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmDeleteStudents}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {deleteTarget.mode === 'single'
                      ? 'ยืนยันลบรายชื่อนักเรียน'
                      : `ยืนยันลบนักเรียน ${deleteTarget.students.length} คน`}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    การลบจะนำรายชื่อ ข้อมูลติดต่อผู้ปกครอง และเอกสาร PDPA ออกจากระบบถาวร
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {deleteError}
              </div>
            )}

            {deleteTarget.mode === 'single' ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm space-y-1">
                <p className="font-semibold text-slate-900">{deleteTarget.student.fullName}</p>
                <p className="text-xs text-slate-600">
                  รหัส <span className="font-mono">{deleteTarget.student.studentCode}</span> · ห้อง{' '}
                  {deleteTarget.student.classroom} · เลขที่ {deleteTarget.student.numberInRoom}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 max-h-40 overflow-y-auto space-y-1">
                {deleteTarget.students.slice(0, 12).map((stu) => (
                  <p key={stu.id} className="text-xs text-slate-700">
                    • <span className="font-mono">{stu.studentCode}</span> {stu.fullName} ({stu.classroom})
                  </p>
                ))}
                {deleteTarget.students.length > 12 && (
                  <p className="text-xs text-slate-500 pt-1">
                    และอีก {deleteTarget.students.length - 12} คน...
                  </p>
                )}
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteHistory}
                onChange={(e) => setDeleteHistory(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-amber-300 text-red-600"
              />
              <span>
                {actorRole === 'admin'
                  ? 'ลบประวัติเช็คชื่อหน้าเสาธง รายคาบ คะแนนพฤติกรรม และการแจ้งเตือนที่เกี่ยวข้องทั้งหมดด้วย'
                  : 'ลบประวัติคะแนนพฤติกรรมที่เกี่ยวข้องด้วย (ประวัติเช็คชื่อเดิมจะถูกรักษาไว้เพื่อความถูกต้องทางวิชาการ)'}
              </span>
            </label>

            {(() => {
              const hasActive =
                deleteTarget.mode === 'single'
                  ? deleteTarget.student.active
                  : deleteTarget.students.some((s) => s.active);
              if (!hasActive) return null;
              return (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  <span>ต้องการเก็บข้อมูลไว้โดยไม่ลบถาวรใช่หรือไม่?</span>
                  <button
                    type="button"
                    disabled={deletingStudents}
                    onClick={handleSuspendInsteadOfDelete}
                    className="font-semibold text-[#0F3D5E] hover:underline shrink-0 cursor-pointer"
                  >
                    พักสถานะแทน
                  </button>
                </div>
              );
            })()}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={deletingStudents}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {deletingStudents
                  ? 'กำลังลบข้อมูล...'
                  : deleteTarget.mode === 'single'
                    ? 'ยืนยันลบนักเรียน'
                    : `ยืนยันลบ ${deleteTarget.students.length} คน`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
