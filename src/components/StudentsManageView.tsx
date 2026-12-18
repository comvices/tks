import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Phone,
  Plus,
  QrCode,
  Search,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  ClassroomEntity,
  ExcelImportStudentRow,
  STANDARD_GRADE_LEVELS,
  Student,
  StudentPrivateContact,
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
  onUpdateStudent: (
    studentId: string,
    updates: {
      fullName: string;
      classroom: string;
      numberInRoom: number;
      parentName: string;
      active: boolean;
      parentPhone?: string;
      parentLineId?: string;
    }
  ) => Promise<void>;
  onFetchPrivateContact: (studentId: string) => Promise<StudentPrivateContact | null>;
  onUpsertClassroom: (params: {
    gradeLevel: string;
    roomNumber: string;
    active?: boolean;
  }) => Promise<ClassroomEntity>;
  onToggleClassroom: (classroomId: string, active: boolean) => Promise<void>;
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
  onSelectStudent,
  onCreateStudent,
  onUpdateStudent,
  onFetchPrivateContact,
  onUpsertClassroom,
  onToggleClassroom,
  onImportExcelStudents,
}: StudentsManageViewProps) {
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activePanel, setActivePanel] = useState<'none' | 'student' | 'classrooms' | 'excel'>('none');
  const [showQrCardsModal, setShowQrCardsModal] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add/Edit Student State
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentCode, setStudentCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [gradeLevel, setGradeLevel] = useState<string>('ป.4');
  const [customGradeLevel, setCustomGradeLevel] = useState('');
  const [roomNumber, setRoomNumber] = useState<string>('1');
  const [numberInRoom, setNumberInRoom] = useState(1);
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentLineId, setParentLineId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Classroom Manager State
  const [mgrGrade, setMgrGrade] = useState<string>('ป.4');
  const [mgrCustomGrade, setMgrCustomGrade] = useState('');
  const [mgrRoom, setMgrRoom] = useState<string>('2');
  const [savingClass, setSavingClass] = useState(false);
  const [classError, setClassError] = useState<string | null>(null);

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

  const activeSelectedRoom =
    selectedRoom === 'ALL' || dynamicClassrooms.includes(selectedRoom) ? selectedRoom : 'ALL';

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const matched = students.filter((s) => {
      if (activeSelectedRoom !== 'ALL' && s.classroom !== activeSelectedRoom) return false;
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
  }, [students, activeSelectedRoom, searchTerm]);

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
    setGradeLevel('ป.4');
    setCustomGradeLevel('');
    setRoomNumber('1');
    setNumberInRoom(1);
    setParentName('');
    setParentPhone('');
    setParentLineId('');
    setFormError(null);
  };

  const openAddStudentPanel = () => {
    if (activePanel === 'student' && !editingStudent) {
      setActivePanel('none');
      return;
    }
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
    }
    setActivePanel('student');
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
    setActivePanel('student');

    const contact = await onFetchPrivateContact(stu.id);
    if (contact) {
      setParentPhone(contact.parentPhone || '');
      setParentLineId(contact.parentLineId || '');
    }
  };

  const handleSubmitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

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
        await onUpdateStudent(editingStudent.id, {
          fullName,
          classroom: effectiveStudentClassroom,
          numberInRoom,
          parentName,
          active: editingStudent.active,
          parentPhone,
          parentLineId,
        });
        setBanner({
          type: 'success',
          text: `อัปเดตข้อมูล ${fullName} (${effectiveStudentClassroom}) เรียบร้อยแล้ว`,
        });
      } else {
        await onCreateStudent({
          studentCode,
          fullName,
          classroom: effectiveStudentClassroom,
          numberInRoom,
          parentName,
          parentPhone,
          parentLineId,
        });
        setBanner({
          type: 'success',
          text: `เพิ่มนักเรียน ${fullName} เข้าห้อง ${effectiveStudentClassroom} เรียบร้อยแล้ว`,
        });
      }
      resetStudentForm();
      setActivePanel('none');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลนักเรียนได้');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    setClassError(null);
    if (!effectiveMgrGrade || !mgrRoom.trim()) {
      setClassError('กรุณาระบุระดับชั้นและห้องให้ครบถ้วน');
      return;
    }
    if (effectiveMgrGrade.length > BLUEPRINT_LIMITS.MAX_GRADE_LEVEL) {
      setClassError(`ระดับชั้นต้องไม่เกิน ${BLUEPRINT_LIMITS.MAX_GRADE_LEVEL} ตัวอักษร`);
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

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        รหัสนักเรียน: '67407',
        'ชื่อ-นามสกุล': 'เด็กชายกิตติพงศ์ ใจดี',
        ระดับชั้น: 'ป.4',
        ห้อง: '1',
        เลขที่: 7,
        ชื่อผู้ปกครอง: 'นางสมหญิง ใจดี',
        เบอร์โทรผู้ปกครอง: '081-234-5678',
        'LINE ID ผู้ปกครอง': 'somying_jd',
      },
      {
        รหัสนักเรียน: '67408',
        'ชื่อ-นามสกุล': 'เด็กหญิงปวีณา รักเรียน',
        ระดับชั้น: 'ป.4',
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                {activePanel === 'student' && !editingStudent ? 'ปิดแบบฟอร์ม' : 'เพิ่มนักเรียนใหม่'}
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
                จัดการระดับชั้นและห้องเรียน
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                กำหนดระดับชั้น (เช่น อ.1–อ.3, ป.1–ป.6, ม.1–ม.6 หรือกำหนดเอง) คู่กับหมายเลขห้อง เพื่อใช้งานในหน้าเช็คชื่อและทะเบียนนักเรียน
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

          <form onSubmit={handleSaveClassroom} className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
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
                  <option value="__custom__">กำหนดระดับชั้นเอง...</option>
                </select>
              </div>

              {mgrGrade === '__custom__' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ระบุชื่อระดับชั้น (เช่น ปวช.1)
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

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ห้อง (เช่น 1, 2, พิเศษ)
                </label>
                <input
                  required
                  value={mgrRoom}
                  maxLength={BLUEPRINT_LIMITS.MAX_ROOM_NUMBER}
                  onChange={(e) => setMgrRoom(e.target.value)}
                  placeholder="1"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>

              <div>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0c314c] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {savingClass
                    ? 'กำลังบันทึก...'
                    : `เพิ่มห้อง ${effectiveMgrClassroom || ''}`}
                </button>
              </div>
            </div>
          </form>

          {/* Existing Classrooms List */}
          <div>
            <p className="text-xs font-medium text-slate-600 mb-2.5">
              ห้องเรียนทั้งหมดในระบบ ({sortedClassroomEntities.length} ห้อง)
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {sortedClassroomEntities.map((cls) => {
                const count = studentCountByRoom.get(cls.displayName) || 0;
                return (
                  <div
                    key={cls.id}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                      cls.active
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-50 border-slate-200 opacity-70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {cls.displayName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        ระดับชั้น {cls.gradeLevel} · ห้อง {cls.roomNumber} ·{' '}
                        <span className="font-mono tabular-nums">{count}</span> คน
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleClassroom(cls.id, !cls.active)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium shrink-0 cursor-pointer ${
                        cls.active
                          ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {cls.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                    </button>
                  </div>
                );
              })}
            </div>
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
                รองรับคอลัมน์ <span className="font-medium">รหัสนักเรียน, ชื่อ-นามสกุล, ระดับชั้น, ห้อง</span> (หรือคอลัมน์รวม <span className="font-medium">ห้องเรียน</span> เช่น ป.4/1), <span className="font-medium">เลขที่, ชื่อผู้ปกครอง, เบอร์โทรผู้ปกครอง, LINE ID</span> — ระบบจะสร้างระดับชั้น/ห้องเรียนใหม่ให้อัตโนมัติ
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

      {/* Panel 3: Add / Edit Student Form */}
      {activePanel === 'student' && (
        <form
          onSubmit={handleSubmitStudent}
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {editingStudent
                  ? `แก้ไขข้อมูลนักเรียน: ${editingStudent.fullName}`
                  : 'เพิ่มรายชื่อนักเรียนใหม่'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ระบุระดับชั้นและห้องแยกกันได้อิสระ (ห้องที่เลือก: <span className="font-semibold text-[#0F3D5E]">{effectiveStudentClassroom || '-'}</span>)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetStudentForm();
                setActivePanel('none');
              }}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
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

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                รหัสนักเรียน (เช่น 67107)
              </label>
              <input
                required
                disabled={Boolean(editingStudent)}
                value={studentCode}
                maxLength={BLUEPRINT_LIMITS.MAX_CODE}
                onChange={(e) => setStudentCode(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-100 disabled:text-slate-500 text-sm font-mono"
              />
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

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
                    list="existing-room-numbers"
                    value={roomNumber}
                    maxLength={BLUEPRINT_LIMITS.MAX_ROOM_NUMBER}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="1"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <datalist id="existing-room-numbers">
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {submitting
                  ? 'กำลังบันทึก...'
                  : editingStudent
                    ? 'บันทึกการแก้ไข'
                    : 'บันทึกนักเรียน'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => setSelectedRoom('ALL')}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
              activeSelectedRoom === 'ALL' ? 'bg-[#0F3D5E] text-white' : 'bg-slate-100 text-slate-700'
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
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeSelectedRoom === room
                    ? 'bg-[#0F3D5E] text-white'
                    : 'bg-slate-100 text-slate-700'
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

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left font-medium px-5 py-3">รหัส</th>
                <th className="text-left font-medium px-3 py-3">ชื่อ - นามสกุล</th>
                <th className="text-left font-medium px-3 py-3">ระดับชั้น / ห้อง</th>
                <th className="text-right font-medium px-3 py-3">เลขที่</th>
                <th className="text-left font-medium px-3 py-3">ผู้ปกครอง</th>
                <th className="text-left font-medium px-3 py-3">สถานะ</th>
                <th className="text-right font-medium px-5 py-3">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    ไม่พบรายชื่อนักเรียนในห้องเรียนหรือเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filtered.map((stu) => {
                  const parsed = parseClassroomName(stu.classroom);
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono tabular-nums text-slate-600">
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
                      <td className="px-3 py-3">
                        <span
                          className={`text-xs font-medium ${
                            stu.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {stu.active ? 'กำลังศึกษา' : 'พักสถานะ'}
                        </span>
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
                          onClick={() =>
                            onUpdateStudent(stu.id, {
                              fullName: stu.fullName,
                              classroom: stu.classroom,
                              numberInRoom: stu.numberInRoom,
                              parentName: stu.parentName,
                              active: !stu.active,
                            })
                          }
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          {stu.active ? 'ระงับ' : 'เปิดใช้'}
                        </button>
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
    </div>
  );
}
