import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CURRENT_SEMESTER_CODE,
  DEFAULT_PERIOD_PRESETS,
  LEARNING_AREAS,
  PeriodConfig,
  SCHOOL_DAY_OPTIONS,
  Student,
  SubjectEntity,
  TimetableSlot,
  UserProfile,
} from '../types/attendance';
import { sortStudentsByClassAndNumber } from '../utils/classrooms';
import { AcademicTimetableGraphic } from './MobileGraphics';

interface AcademicSetupViewProps {
  semesterCode: string;
  classrooms: string[];
  students: Student[];
  users?: UserProfile[];
  periods: PeriodConfig[];
  subjects: SubjectEntity[];
  timetableSlots: TimetableSlot[];
  onSeedDefaultAcademic: () => Promise<{
    periodsCreated: number;
    subjectsCreated: number;
    slotsCreated: number;
  }>;
  onSavePeriod: (params: {
    periodNumber: number;
    label: string;
    startTime: string;
    endTime: string;
    active: boolean;
  }) => Promise<void>;
  onSaveSubject: (params: {
    existingId?: string;
    subjectCode: string;
    subjectName: string;
    learningArea: string;
    hoursPerWeek: number;
    totalSemesterHours: number;
    active: boolean;
  }) => Promise<string>;
  onDeleteSubject: (subject: SubjectEntity) => Promise<void>;
  onSaveTimetableSlot: (params: {
    existingId?: string;
    semesterCode: string;
    dayOfWeek: number;
    periodNumber: number;
    classroom: string;
    subject: SubjectEntity;
    teacherUid: string;
    teacherName: string;
    roomNote: string;
    isElective: boolean;
    studentIds: string[];
    active: boolean;
  }) => Promise<string>;
  onDeleteTimetableSlot: (slot: TimetableSlot) => Promise<void>;
}

export function AcademicSetupView({
  semesterCode,
  classrooms,
  students,
  users = [],
  periods,
  subjects,
  timetableSlots,
  onSeedDefaultAcademic,
  onSavePeriod,
  onSaveSubject,
  onDeleteSubject,
  onSaveTimetableSlot,
  onDeleteTimetableSlot,
}: AcademicSetupViewProps) {
  const [subTab, setSubTab] = useState<'timetable' | 'subjects' | 'periods'>('timetable');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Timetable state
  const activeSemester = semesterCode || CURRENT_SEMESTER_CODE;
  const [selectedRoom, setSelectedRoom] = useState<string>(classrooms[0] || '');
  const activeSelectedRoom = classrooms.includes(selectedRoom) ? selectedRoom : classrooms[0] || '';
  const [editingSlot, setEditingSlot] = useState<{
    existingId?: string;
    dayOfWeek: number;
    periodNumber: number;
    classroom: string;
    subjectId: string;
    teacherUid: string;
    teacherName: string;
    roomNote: string;
    isElective: boolean;
    studentIds: string[];
  } | null>(null);
  const [savingSlot, setSavingSlot] = useState(false);
  const [electiveSearch, setElectiveSearch] = useState('');

  // Subject form state
  const [editingSubjectId, setEditingSubjectId] = useState<string | undefined>(undefined);
  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjArea, setSubjArea] = useState<string>(LEARNING_AREAS[0]);
  const [subjHoursWeek, setSubjHoursWeek] = useState(3);
  const [subjHoursSem, setSubjHoursSem] = useState(60);
  const [savingSubject, setSavingSubject] = useState(false);
  const [confirmDeleteSubjId, setConfirmDeleteSubjId] = useState<string | null>(null);

  // Period edit state
  const [periodForm, setPeriodForm] = useState<{
    periodNumber: number;
    label: string;
    startTime: string;
    endTime: string;
    active: boolean;
  }>({
    periodNumber: 1,
    label: 'คาบที่ 1',
    startTime: '08:30',
    endTime: '09:20',
    active: true,
  });
  const [savingPeriod, setSavingPeriod] = useState(false);

  const sortedPeriods = useMemo(() => {
    const base =
      periods.length > 0
        ? periods
        : DEFAULT_PERIOD_PRESETS.map((p) => ({
            id: `period_${p.periodNumber}`,
            schoolId: 'dhammakhosit' as const,
            ...p,
            active: true,
            ownerId: '',
          }));
    return [...base].sort((a, b) => a.periodNumber - b.periodNumber);
  }, [periods]);

  const sortedSubjects = useMemo(
    () => [...subjects].sort((a, b) => a.subjectCode.localeCompare(b.subjectCode, 'th')),
    [subjects]
  );

  const activeSubjects = useMemo(() => sortedSubjects.filter((s) => s.active), [sortedSubjects]);

  const teacherChoices = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; role?: string; assignedSubjects: string[] }
    >();
    for (const u of users) {
      if (u.active && u.role !== 'executive') {
        map.set(u.uid, {
          uid: u.uid,
          name: u.displayName,
          role: u.role,
          assignedSubjects: u.assignedSubjects || [],
        });
      }
    }
    for (const slot of timetableSlots) {
      if (slot.teacherUid && slot.teacherName && !map.has(slot.teacherUid)) {
        map.set(slot.teacherUid, {
          uid: slot.teacherUid,
          name: slot.teacherName,
          assignedSubjects: [],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }, [users, timetableSlots]);

  const slotTeacherChoices = useMemo(() => {
    const subjId = editingSlot?.subjectId || '';
    if (!subjId) return teacherChoices;
    return [...teacherChoices].sort((a, b) => {
      const aMatch = a.assignedSubjects.includes(subjId) ? 1 : 0;
      const bMatch = b.assignedSubjects.includes(subjId) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return a.name.localeCompare(b.name, 'th');
    });
  }, [teacherChoices, editingSlot?.subjectId]);

  const roomSlots = useMemo(() => {
    return timetableSlots.filter(
      (s) =>
        s.active &&
        s.semesterCode === activeSemester &&
        (s.classroom === activeSelectedRoom || (s.isElective && activeSelectedRoom === 'กลุ่มวิชาเลือก'))
    );
  }, [timetableSlots, activeSemester, activeSelectedRoom]);

  const electiveRoomsList = useMemo(() => {
    const hasElectives = timetableSlots.some((s) => s.isElective && s.active);
    return hasElectives && !classrooms.includes('กลุ่มวิชาเลือก')
      ? [...classrooms, 'กลุ่มวิชาเลือก']
      : classrooms;
  }, [classrooms, timetableSlots]);

  const activeStudentsSorted = useMemo(
    () => sortStudentsByClassAndNumber(students.filter((s) => s.active)),
    [students]
  );

  const filteredElectiveStudents = useMemo(() => {
    const q = electiveSearch.trim().toLowerCase();
    if (!q) return activeStudentsSorted;
    return activeStudentsSorted.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.classroom.toLowerCase().includes(q)
    );
  }, [activeStudentsSorted, electiveSearch]);

  const handleSeedAcademic = async () => {
    setSeeding(true);
    setBanner(null);
    try {
      const res = await onSeedDefaultAcademic();
      setBanner({
        type: 'success',
        text: `จัดเตรียมข้อมูลวิชาการสำเร็จ: คาบเรียน ${res.periodsCreated} คาบ, รายวิชา ${res.subjectsCreated} วิชา, ตารางสอน ${res.slotsCreated} ช่อง`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถสร้างข้อมูลตั้งต้นได้',
      });
    } finally {
      setSeeding(false);
    }
  };

  const openSlotModal = (dayOfWeek: number, periodNumber: number, existing?: TimetableSlot) => {
    if (existing) {
      setEditingSlot({
        existingId: existing.id,
        dayOfWeek: existing.dayOfWeek,
        periodNumber: existing.periodNumber,
        classroom: existing.classroom,
        subjectId: existing.subjectId,
        teacherUid: existing.teacherUid,
        teacherName: existing.teacherName,
        roomNote: existing.roomNote,
        isElective: existing.isElective,
        studentIds: existing.studentIds || [],
      });
    } else {
      const initialSubjectId = activeSubjects[0]?.id || '';
      const matchedTeacher =
        (initialSubjectId
          ? teacherChoices.find((t) => t.assignedSubjects.includes(initialSubjectId))
          : undefined) || teacherChoices[0];
      setEditingSlot({
        dayOfWeek,
        periodNumber,
        classroom: activeSelectedRoom || classrooms[0] || 'ป.4/1',
        subjectId: initialSubjectId,
        teacherUid: matchedTeacher?.uid || '',
        teacherName: matchedTeacher?.name || '',
        roomNote: activeSelectedRoom ? `ห้อง ${activeSelectedRoom}` : '',
        isElective: activeSelectedRoom === 'กลุ่มวิชาเลือก',
        studentIds: [],
      });
    }
    setElectiveSearch('');
    setBanner(null);
  };

  const handleSaveSlotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;
    const subject = subjects.find((s) => s.id === editingSlot.subjectId);
    if (!subject) {
      setBanner({ type: 'error', text: 'กรุณาเลือกรายวิชา (หากยังไม่มีวิชา กรุณาสร้างรายวิชาก่อน)' });
      return;
    }
    setSavingSlot(true);
    setBanner(null);
    try {
      await onSaveTimetableSlot({
        existingId: editingSlot.existingId,
        semesterCode: activeSemester,
        dayOfWeek: editingSlot.dayOfWeek,
        periodNumber: editingSlot.periodNumber,
        classroom: editingSlot.isElective
          ? editingSlot.classroom || 'กลุ่มวิชาเลือก'
          : editingSlot.classroom,
        subject,
        teacherUid: editingSlot.teacherUid,
        teacherName: editingSlot.teacherName,
        roomNote: editingSlot.roomNote,
        isElective: editingSlot.isElective,
        studentIds: editingSlot.studentIds,
        active: true,
      });
      setEditingSlot(null);
      setBanner({ type: 'success', text: 'บันทึกตารางสอนเรียบร้อยแล้ว' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกตารางสอนได้',
      });
    } finally {
      setSavingSlot(false);
    }
  };

  const handleDeleteSlotClick = async (slot: TimetableSlot) => {
    setBanner(null);
    try {
      await onDeleteTimetableSlot(slot);
      setEditingSlot(null);
      setBanner({ type: 'success', text: `ลบคาบเรียน ${slot.subjectName} เรียบร้อยแล้ว` });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถลบคาบเรียนได้',
      });
    }
  };

  const handleSaveSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSubject(true);
    setBanner(null);
    try {
      await onSaveSubject({
        existingId: editingSubjectId,
        subjectCode: subjCode,
        subjectName: subjName,
        learningArea: subjArea,
        hoursPerWeek: subjHoursWeek,
        totalSemesterHours: subjHoursSem,
        active: true,
      });
      setBanner({
        type: 'success',
        text: `${editingSubjectId ? 'แก้ไข' : 'เพิ่ม'}รายวิชา ${subjCode} ${subjName} เรียบร้อยแล้ว`,
      });
      setEditingSubjectId(undefined);
      setSubjCode('');
      setSubjName('');
      setSubjHoursWeek(3);
      setSubjHoursSem(60);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกรายวิชาได้',
      });
    } finally {
      setSavingSubject(false);
    }
  };

  const handleSavePeriodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPeriod(true);
    setBanner(null);
    try {
      await onSavePeriod(periodForm);
      setBanner({
        type: 'success',
        text: `บันทึกเวลา${periodForm.label} (${periodForm.startTime}–${periodForm.endTime} น.) เรียบร้อยแล้ว`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกเวลาคาบเรียนได้',
      });
    } finally {
      setSavingPeriod(false);
    }
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <AcademicTimetableGraphic
        subjectsCount={activeSubjects.length}
        periodsCount={sortedPeriods.length}
        slotsCount={timetableSlots.length}
      />
      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-medium hover:underline cursor-pointer shrink-0"
          >
            ปิด
          </button>
        </div>
      )}

      {/* Header + Sub-tabs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0F3D5E] text-white flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                จัดการรายวิชา คาบเรียน และตารางสอน
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                กำหนดช่วงเวลาคาบเรียน 1–8, คลังรายวิชา, ตารางสอนรายห้อง/กลุ่มวิชาเลือก (ภาคเรียน{' '}
                <span className="font-mono font-semibold text-slate-800">{activeSemester}</span>)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
            {(
              [
                { id: 'timetable', label: 'ตารางสอนรายห้อง', icon: CalendarDays },
                { id: 'subjects', label: `รายวิชา (${subjects.length})`, icon: BookOpen },
                { id: 'periods', label: `เวลาคาบ (${sortedPeriods.length})`, icon: Clock },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-white text-[#0F3D5E] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {(periods.length === 0 || subjects.length === 0 || timetableSlots.length === 0) && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-indigo-950">
                เริ่มต้นใช้งานระบบเช็คชื่อรายคาบได้ทันทีใน 1 คลิก
              </p>
              <p className="text-xs text-indigo-800">
                ระบบจะสร้างคาบเรียนที่ 1–8, รายวิชาพื้นฐาน 8 วิชา และตารางสอน จ.–ศ. ให้กับทุกห้องเรียนเพื่อทดสอบและปรับแก้ต่อได้ทันที
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedAcademic}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {seeding ? 'กำลังสร้างตารางสอนตั้งต้น...' : 'สร้างคาบเรียน วิชา และตารางสอนตั้งต้น'}
            </button>
          </div>
        )}
      </div>

      {/* Sub-tab 1: Weekly Timetable */}
      {subTab === 'timetable' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">เลือกห้องเรียน:</span>
              {electiveRoomsList.map((room) => {
                const selected = activeSelectedRoom === room;
                return (
                  <button
                    key={room}
                    type="button"
                    onClick={() => setSelectedRoom(room)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#0F3D5E] border-[#0F3D5E] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {room === 'กลุ่มวิชาเลือก' ? room : `ห้อง ${room}`}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => openSlotModal(1, 1)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              เพิ่มคาบสอน / วิชาเลือก
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <th className="text-left font-semibold px-4 py-3 w-36 border-r border-slate-200">
                    คาบ / เวลา
                  </th>
                  {SCHOOL_DAY_OPTIONS.slice(0, 5).map((d) => (
                    <th key={d.dayOfWeek} className="text-center font-semibold px-3 py-3 border-r border-slate-200 last:border-r-0">
                      {d.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedPeriods.filter((p) => p.active).map((p) => (
                  <tr key={p.periodNumber} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 border-r border-slate-200 align-top">
                      <p className="font-semibold text-slate-900">{p.label}</p>
                      <p className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
                        {p.startTime}–{p.endTime}
                      </p>
                    </td>
                    {SCHOOL_DAY_OPTIONS.slice(0, 5).map((day) => {
                      const slot = roomSlots.find(
                        (s) => s.dayOfWeek === day.dayOfWeek && s.periodNumber === p.periodNumber
                      );
                      return (
                        <td
                          key={day.dayOfWeek}
                          className="p-2 border-r border-slate-200 last:border-r-0 align-top"
                        >
                          {slot ? (
                            <button
                              type="button"
                              onClick={() => openSlotModal(day.dayOfWeek, p.periodNumber, slot)}
                              className="w-full text-left p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#0F3D5E] hover:bg-sky-50/40 transition-colors space-y-1 cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[11px] font-bold text-[#0F3D5E]">
                                  {slot.subjectCode}
                                </span>
                                {slot.isElective && (
                                  <span className="text-[10px] font-semibold text-indigo-700">
                                    วิชาเลือก
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-slate-900 line-clamp-1">
                                {slot.subjectName}
                              </p>
                              <p className="text-[11px] text-slate-600 truncate">
                                {slot.teacherName}
                              </p>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openSlotModal(day.dayOfWeek, p.periodNumber)}
                              className="w-full min-h-[68px] rounded-xl border border-dashed border-slate-200 hover:border-slate-400 hover:bg-slate-50 text-slate-400 hover:text-slate-600 flex items-center justify-center gap-1 text-[11px] cursor-pointer transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              จัดวิชา
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Subjects Catalog */}
      {subTab === 'subjects' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveSubjectSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingSubjectId ? 'แก้ไขรายวิชา' : 'เพิ่มรายวิชาใหม่'}
              </h3>
              {editingSubjectId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSubjectId(undefined);
                    setSubjCode('');
                    setSubjName('');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  ยกเลิกแก้ไข
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รหัสวิชา *</label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value)}
                  placeholder="เช่น ค21101"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">กลุ่มสาระฯ *</label>
                <select
                  value={subjArea}
                  onChange={(e) => setSubjArea(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                >
                  {LEARNING_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อรายวิชา *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={subjName}
                onChange={(e) => setSubjName(e.target.value)}
                placeholder="เช่น คณิตศาสตร์พื้นฐาน 1"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชั่วโมง/สัปดาห์</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={subjHoursWeek}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 1;
                    setSubjHoursWeek(val);
                    setSubjHoursSem(val * 20);
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รวมทั้งภาคเรียน (ชม.)</label>
                <input
                  type="number"
                  min={1}
                  max={400}
                  value={subjHoursSem}
                  onChange={(e) => setSubjHoursSem(Number(e.target.value) || 20)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSubject}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingSubject ? 'กำลังบันทึก...' : editingSubjectId ? 'อัปเดตรายวิชา' : 'เพิ่มรายวิชา'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">รายวิชาในระบบ ({sortedSubjects.length})</h3>
            </div>
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {sortedSubjects.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  ยังไม่มีรายวิชา — สามารถเพิ่มด้านซ้าย หรือกดปุ่ม &ldquo;สร้างคาบเรียน วิชา และตารางสอนตั้งต้น&rdquo; ด้านบน
                </div>
              ) : (
                sortedSubjects.map((s) => (
                  <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-mono font-bold text-[#0F3D5E]">{s.subjectCode}</span>
                        <span className="font-semibold text-slate-900 truncate">{s.subjectName}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {s.learningArea} · <span className="font-mono tabular-nums">{s.hoursPerWeek}</span> ชม./สัปดาห์ ({s.totalSemesterHours} ชม./เทอม)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubjectId(s.id);
                          setSubjCode(s.subjectCode);
                          setSubjName(s.subjectName);
                          setSubjArea(s.learningArea);
                          setSubjHoursWeek(s.hoursPerWeek);
                          setSubjHoursSem(s.totalSemesterHours);
                        }}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        แก้ไข
                      </button>
                      {confirmDeleteSubjId === s.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteSubject(s);
                            setConfirmDeleteSubjId(null);
                          }}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          ยืนยันลบ
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSubjId(s.id)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-red-200 hover:bg-red-50 text-xs text-red-700 cursor-pointer"
                          aria-label={`ลบวิชา ${s.subjectName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Period Time Configurations */}
      {subTab === 'periods' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSavePeriodSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5"
          >
            <h3 className="text-base font-bold text-slate-900">ตั้งค่าช่วงเวลาคาบเรียน</h3>
            <p className="text-xs text-slate-500">
              ระบบจะใช้ช่วงเวลานี้ในการตรวจจับ &ldquo;คาบเรียนปัจจุบัน&rdquo; ให้อัตโนมัติเมื่อครูเปิดหน้าเช็คชื่อในชั้นเรียน
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">คาบที่ (1–12)</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={periodForm.periodNumber}
                  onChange={(e) => {
                    const num = Number(e.target.value) || 1;
                    setPeriodForm((prev) => ({
                      ...prev,
                      periodNumber: num,
                      label: `คาบที่ ${num}`,
                    }));
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อเรียกคาบ</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={periodForm.label}
                  onChange={(e) => setPeriodForm((prev) => ({ ...prev, label: e.target.value }))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เวลาเริ่ม (HH:mm)</label>
                <input
                  type="time"
                  required
                  value={periodForm.startTime}
                  onChange={(e) => setPeriodForm((prev) => ({ ...prev, startTime: e.target.value }))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">เวลาสิ้นสุด (HH:mm)</label>
                <input
                  type="time"
                  required
                  value={periodForm.endTime}
                  onChange={(e) => setPeriodForm((prev) => ({ ...prev, endTime: e.target.value }))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={periodForm.active}
                onChange={(e) => setPeriodForm((prev) => ({ ...prev, active: e.target.checked }))}
                className="w-4 h-4 accent-[#0F3D5E]"
              />
              เปิดใช้งานคาบนี้ในตารางเรียน
            </label>
            <button
              type="submit"
              disabled={savingPeriod}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
            >
              {savingPeriod ? 'กำลังบันทึก...' : 'บันทึกเวลาคาบเรียน'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">โครงสร้างเวลาคาบเรียนประจำวัน</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {sortedPeriods.map((p) => (
                <div key={p.periodNumber} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {p.label}{' '}
                      {!p.active && <span className="text-xs text-slate-400 font-normal">(ปิดใช้งาน)</span>}
                    </p>
                    <p className="font-mono tabular-nums text-xs text-slate-500">
                      {p.startTime} – {p.endTime} น.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPeriodForm({
                        periodNumber: p.periodNumber,
                        label: p.label,
                        startTime: p.startTime,
                        endTime: p.endTime,
                        active: p.active,
                      })
                    }
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    แก้ไขเวลา
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit / Create Timetable Slot */}
      {editingSlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveSlotSubmit}
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden my-auto"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingSlot.existingId ? 'แก้ไขช่องตารางสอน' : 'จัดตารางสอนใหม่'}
                </h3>
                <p className="text-xs text-slate-500">
                  {SCHOOL_DAY_OPTIONS.find((d) => d.dayOfWeek === editingSlot.dayOfWeek)?.label} · คาบที่{' '}
                  {editingSlot.periodNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วัน</label>
                  <select
                    value={editingSlot.dayOfWeek}
                    onChange={(e) =>
                      setEditingSlot((prev) => prev && { ...prev, dayOfWeek: Number(e.target.value) })
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  >
                    {SCHOOL_DAY_OPTIONS.map((d) => (
                      <option key={d.dayOfWeek} value={d.dayOfWeek}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">คาบที่</label>
                  <select
                    value={editingSlot.periodNumber}
                    onChange={(e) =>
                      setEditingSlot((prev) => prev && { ...prev, periodNumber: Number(e.target.value) })
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  >
                    {sortedPeriods.map((p) => (
                      <option key={p.periodNumber} value={p.periodNumber}>
                        {p.label} ({p.startTime}–{p.endTime})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รายวิชา *</label>
                <select
                  required
                  value={editingSlot.subjectId}
                  onChange={(e) => {
                    const nextSubjectId = e.target.value;
                    const matchedTeacher = teacherChoices.find((t) =>
                      t.assignedSubjects.includes(nextSubjectId)
                    );
                    setEditingSlot((prev) =>
                      prev
                        ? {
                            ...prev,
                            subjectId: nextSubjectId,
                            teacherUid:
                              !prev.existingId && matchedTeacher
                                ? matchedTeacher.uid
                                : prev.teacherUid,
                            teacherName:
                              !prev.existingId && matchedTeacher
                                ? matchedTeacher.name
                                : prev.teacherName,
                          }
                        : null
                    );
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                >
                  <option value="">-- เลือกรายวิชา --</option>
                  {activeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.subjectCode} · {s.subjectName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ครูผู้สอน *</label>
                  {slotTeacherChoices.length > 0 && (
                    <select
                      value={editingSlot.teacherUid}
                      onChange={(e) => {
                        const found = slotTeacherChoices.find((t) => t.uid === e.target.value);
                        setEditingSlot(
                          (prev) =>
                            prev && {
                              ...prev,
                              teacherUid: e.target.value,
                              teacherName: found ? found.name : prev.teacherName,
                            }
                        );
                      }}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs mb-1.5"
                    >
                      <option value="">เลือกจากรายชื่อในระบบ (หรือพิมพ์ด้านล่าง)</option>
                      {slotTeacherChoices.map((t) => {
                        const isAssignedToSubject =
                          Boolean(editingSlot.subjectId) &&
                          t.assignedSubjects.includes(editingSlot.subjectId);
                        return (
                          <option key={t.uid} value={t.uid}>
                            {t.name}
                            {isAssignedToSubject ? ' (ครูผู้สอนวิชานี้)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={editingSlot.teacherName}
                    onChange={(e) =>
                      setEditingSlot((prev) => prev && { ...prev, teacherName: e.target.value })
                    }
                    placeholder="ชื่อครูผู้สอน"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานที่/ห้องเรียน</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={editingSlot.roomNote}
                    onChange={(e) =>
                      setEditingSlot((prev) => prev && { ...prev, roomNote: e.target.value })
                    }
                    placeholder="เช่น ห้อง ป.5/1 หรือ ห้องคอมฯ"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingSlot.isElective}
                  onChange={(e) =>
                    setEditingSlot((prev) =>
                      prev
                        ? {
                            ...prev,
                            isElective: e.target.checked,
                            classroom: e.target.checked
                              ? 'กลุ่มวิชาเลือก'
                              : classrooms[0] || prev.classroom,
                          }
                        : null
                    )
                  }
                  className="w-4 h-4 accent-[#0F3D5E]"
                />
                เป็นรายวิชาเลือก / ชุมนุม (ระบุรายชื่อนักเรียนเฉพาะกลุ่มได้ข้ามห้อง)
              </label>

              {!editingSlot.isElective ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ห้องเรียน</label>
                  <select
                    value={editingSlot.classroom}
                    onChange={(e) =>
                      setEditingSlot((prev) => prev && { ...prev, classroom: e.target.value })
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  >
                    {classrooms.map((r) => (
                      <option key={r} value={r}>
                        ห้อง {r}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-950 inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      เลือกนักเรียนในกลุ่ม ({editingSlot.studentIds.length} คน)
                    </span>
                    <input
                      type="search"
                      value={electiveSearch}
                      onChange={(e) => setElectiveSearch(e.target.value)}
                      placeholder="ค้นหาชื่อ/ห้อง..."
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-indigo-200 bg-white text-xs w-40"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-indigo-100 bg-white rounded-lg border border-indigo-100">
                    {filteredElectiveStudents.map((stu) => {
                      const checked = editingSlot.studentIds.includes(stu.id);
                      return (
                        <button
                          key={stu.id}
                          type="button"
                          onClick={() =>
                            setEditingSlot((prev) => {
                              if (!prev) return null;
                              const nextIds = checked
                                ? prev.studentIds.filter((id) => id !== stu.id)
                                : [...prev.studentIds, stu.id].slice(0, 100);
                              return { ...prev, studentIds: nextIds };
                            })
                          }
                          className="w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 cursor-pointer"
                        >
                          <span>
                            {stu.fullName}{' '}
                            <span className="text-slate-400">({stu.classroom})</span>
                          </span>
                          {checked && <Check className="w-3.5 h-3.5 text-indigo-700" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
              {editingSlot.existingId ? (
                <button
                  type="button"
                  onClick={() => {
                    const found = timetableSlots.find((s) => s.id === editingSlot.existingId);
                    if (found) handleDeleteSlotClick(found);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบคาบนี้
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingSlot}
                  className="min-h-[38px] px-5 py-1.5 rounded-xl bg-[#0F3D5E] hover:bg-[#0b2e47] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingSlot ? 'กำลังบันทึก...' : 'บันทึกตารางสอน'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
