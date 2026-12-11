import { auth } from '../firebase';
import { formatThaiShortDate } from '../utils/thaiDates';

export interface TelegramBotInfo {
  configured: boolean;
  botUsername: string | null;
  botName: string | null;
  error?: string;
}

export interface DiscoveredTelegramGroup {
  chatId: string;
  title: string;
  type: string;
  username?: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchTelegramBotInfo(): Promise<TelegramBotInfo> {
  try {
    const res = await fetch('/api/telegram/bot-info');
    if (!res.ok) {
      return { configured: false, botUsername: null, botName: null };
    }
    return (await res.json()) as TelegramBotInfo;
  } catch {
    return { configured: false, botUsername: null, botName: null };
  }
}

export async function discoverTelegramGroups(): Promise<{
  configured: boolean;
  groups: DiscoveredTelegramGroup[];
  error?: string;
}> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/telegram/discover-groups', { headers });
    const data = (await res.json()) as {
      configured: boolean;
      groups: DiscoveredTelegramGroup[];
      error?: string;
    };
    return data;
  } catch {
    return {
      configured: false,
      groups: [],
      error: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อค้นหากลุ่ม Telegram ได้',
    };
  }
}

export async function sendTelegramGroupMessage(
  chatId: string,
  text: string
): Promise<{
  ok: boolean;
  configured: boolean;
  messageId?: string;
  reason?: string;
  error?: string;
}> {
  try {
    const authHeaders = await getAuthHeaders();
    const res = await fetch('/api/telegram/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ chatId, text }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      configured: boolean;
      messageId?: string;
      reason?: string;
      error?: string;
    };
    return data;
  } catch {
    return {
      ok: false,
      configured: false,
      error: 'ไม่สามารถเชื่อมต่อ API ส่งข้อความ Telegram ได้',
    };
  }
}

export function formatTelegramAttendanceMessage(params: {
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
  return lines.join('\n');
}

export function buildTelegramShareUrl(text: string): string {
  return `https://t.me/share/url?url=&text=${encodeURIComponent(text)}`;
}

