export const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
] as const;

export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

export const THAI_WEEKDAYS = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
] as const;

export function getTodayDateKey(): string {
  const now = new Date();
  const bangkok = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return bangkok;
}

export function formatThaiDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dateObj = new Date(y, m - 1, d);
  const weekday = THAI_WEEKDAYS[dateObj.getDay()];
  const thaiYear = y + 543;
  return `วัน${weekday}ที่ ${d} ${THAI_MONTHS[m - 1]} ${thaiYear}`;
}

export function formatThaiShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const thaiYear = String(y + 543).slice(-2);
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${thaiYear}`;
}

export function formatThaiMonthYear(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${THAI_MONTHS[m - 1]} พ.ศ. ${y + 543}`;
}

export function formatThaiTime(isoString: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Generates weekday dateKeys spanning up to 20 weeks (1 full Thai academic semester)
 * ending on the Friday of the current week (or today if today is a weekday).
 */
export function buildSemesterSchoolDates(anchorDateKey: string, weeksCount = 20): {
  dateKey: string;
  monthKey: string;
  weekNumber: number;
  weekLabel: string;
  dayLabel: string;
}[] {
  const [ay, am, ad] = anchorDateKey.split('-').map(Number);
  const anchor = new Date(ay, am - 1, ad);
  const dayOfWeek = anchor.getDay(); // 0 Sun .. 6 Sat
  // Find Monday of current week
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const currentMonday = new Date(anchor);
  currentMonday.setDate(anchor.getDate() + mondayOffset);

  const startMonday = new Date(currentMonday);
  startMonday.setDate(currentMonday.getDate() - (weeksCount - 1) * 7);

  const results: {
    dateKey: string;
    monthKey: string;
    weekNumber: number;
    weekLabel: string;
    dayLabel: string;
  }[] = [];

  for (let w = 0; w < weeksCount; w++) {
    const weekNumber = w + 1;
    const weekLabel = `สัปดาห์ที่ ${weekNumber}`;
    for (let d = 0; d < 5; d++) {
      const current = new Date(startMonday);
      current.setDate(startMonday.getDate() + w * 7 + d);
      const yyyy = current.getFullYear();
      const mm = String(current.getMonth() + 1).padStart(2, '0');
      const dd = String(current.getDate()).padStart(2, '0');
      const dateKey = `${yyyy}-${mm}-${dd}`;
      if (dateKey > anchorDateKey) continue;
      results.push({
        dateKey,
        monthKey: `${yyyy}-${mm}`,
        weekNumber,
        weekLabel,
        dayLabel: `${THAI_WEEKDAYS[current.getDay()].slice(0, 2)} ${Number(dd)} ${THAI_MONTHS_SHORT[current.getMonth()]}`,
      });
    }
  }
  return results;
}

export function getWeekNumberForDate(dateKey: string, semesterDates: { dateKey: string; weekNumber: number }[]): number {
  const match = semesterDates.find((d) => d.dateKey === dateKey);
  return match ? match.weekNumber : 20;
}
