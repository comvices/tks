import { ClassroomEntity, Student } from '../types/attendance';

export function parseClassroomName(raw: string): {
  gradeLevel: string;
  roomNumber: string;
  displayName: string;
} {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { gradeLevel: 'ป.1', roomNumber: '1', displayName: 'ป.1/1' };
  }

  if (cleaned.includes('/')) {
    const [g, ...rest] = cleaned.split('/');
    const gradeLevel = g.trim() || 'ป.1';
    const roomNumber = rest.join('/').trim() || '1';
    return {
      gradeLevel,
      roomNumber,
      displayName: `${gradeLevel}/${roomNumber}`,
    };
  }

  const spaceMatch = cleaned.match(/^(.+?)\s+ห้อง\s*([0-9a-zA-Zก-๙]+)$/);
  if (spaceMatch) {
    const gradeLevel = spaceMatch[1].trim();
    const roomNumber = spaceMatch[2].trim();
    return {
      gradeLevel,
      roomNumber,
      displayName: `${gradeLevel}/${roomNumber}`,
    };
  }

  return {
    gradeLevel: cleaned,
    roomNumber: '1',
    displayName: `${cleaned}/1`,
  };
}

export function computeClassroomSortOrder(gradeLevel: string, roomNumber: string): number {
  const g = gradeLevel.trim();
  let gradeWeight = 5000;

  const kMatch = g.match(/^(?:อ\.|อนุบาล)\s*([0-9]+)$/);
  const pMatch = g.match(/^(?:ป\.|ประถมศึกษาปีที่|ประถม)\s*([0-9]+)$/);
  const mMatch = g.match(/^(?:ม\.|มัธยมศึกษาปีที่|มัธยม)\s*([0-9]+)$/);

  if (kMatch) {
    gradeWeight = 100 + Number(kMatch[1]) * 100;
  } else if (pMatch) {
    gradeWeight = 1000 + Number(pMatch[1]) * 100;
  } else if (mMatch) {
    gradeWeight = 2000 + Number(mMatch[1]) * 100;
  }

  const roomNum = parseInt(roomNumber, 10);
  const roomWeight = Number.isNaN(roomNum) ? 90 : Math.min(99, Math.max(0, roomNum));
  return Math.min(9999, gradeWeight + roomWeight);
}

export function makeClassroomDocId(gradeLevel: string, roomNumber: string): string {
  const raw = `${gradeLevel.trim()}/${roomNumber.trim()}`;
  const bytes = new TextEncoder().encode(raw);
  let hex = '';
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, '0');
  }
  return `cls_${hex}`.slice(0, 128);
}

export function mergeDynamicClassrooms(
  configuredClassrooms: ClassroomEntity[],
  students: Student[]
): string[] {
  const map = new Map<string, { displayName: string; sortOrder: number }>();

  for (const cls of configuredClassrooms) {
    if (!cls.active) continue;
    map.set(cls.displayName, {
      displayName: cls.displayName,
      sortOrder: cls.sortOrder,
    });
  }

  for (const s of students) {
    if (!s.active) continue;
    if (!map.has(s.classroom)) {
      const parsed = parseClassroomName(s.classroom);
      map.set(s.classroom, {
        displayName: s.classroom,
        sortOrder: computeClassroomSortOrder(parsed.gradeLevel, parsed.roomNumber),
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName, 'th'))
    .map((item) => item.displayName);
}

export function sortStudentsByClassAndNumber(students: Student[]): Student[] {
  return [...students].sort((a, b) => {
    if (a.classroom !== b.classroom) {
      const pa = parseClassroomName(a.classroom);
      const pb = parseClassroomName(b.classroom);
      const oa = computeClassroomSortOrder(pa.gradeLevel, pa.roomNumber);
      const ob = computeClassroomSortOrder(pb.gradeLevel, pb.roomNumber);
      if (oa !== ob) return oa - ob;
      return a.classroom.localeCompare(b.classroom, 'th');
    }
    return a.numberInRoom - b.numberInRoom;
  });
}
