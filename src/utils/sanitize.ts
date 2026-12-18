const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Neutralize spreadsheet formula-injection payloads (e.g. =CMD(), +1+1, @SUM)
 * before writing text cells into .xlsx or .csv exports.
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  const str = String(value ?? '').replace(CONTROL_CHAR_REGEX, '');
  if (!str) return '';
  if (FORMULA_PREFIX_REGEX.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Sanitize every value in an array of exported spreadsheet row objects.
 */
export function sanitizeSpreadsheetRows<T extends Record<string, unknown>>(
  rows: T[]
): Array<Record<string, string | number>> {
  return rows.map((row) => {
    const clean: Record<string, string | number> = Object.create(null) as Record<
      string,
      string | number
    >;
    for (const [key, val] of Object.entries(row)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      clean[key] = sanitizeSpreadsheetCell(val);
    }
    return clean;
  });
}

/**
 * Copy parsed plain keys safely while stripping prototype-pollution keys and control chars.
 */
export function toSafePlainStringRecord(raw: Record<string, unknown>): Record<string, string> {
  const safe = Object.create(null) as Record<string, string>;
  for (const [k, v] of Object.entries(raw)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const cleanKey = k.replace(CONTROL_CHAR_REGEX, '').trim();
    if (!cleanKey) continue;
    safe[cleanKey] = String(v ?? '').replace(CONTROL_CHAR_REGEX, '').trim();
  }
  return safe;
}

/**
 * Generate a cryptographically strong password using Web Crypto API.
 */
export function generateStrongStaffPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%*?';
  const all = `${upper}${lower}${digits}${symbols}`;

  const pickRandomIndex = (max: number): number => {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let val = 0;
    do {
      crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % max;
  };

  const chars: string[] = [
    upper[pickRandomIndex(upper.length)],
    lower[pickRandomIndex(lower.length)],
    digits[pickRandomIndex(digits.length)],
    symbols[pickRandomIndex(symbols.length)],
  ];

  const targetLen = Math.max(10, length);
  while (chars.length < targetLen) {
    chars.push(all[pickRandomIndex(all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = pickRandomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

/**
 * Redact sensitive auth details from error strings before rendering in UI fallback boundaries.
 */
export function sanitizeErrorMessageForUi(rawMessage: string): string {
  if (!rawMessage) return 'เกิดข้อผิดพลาดที่ไม่คาดคิดในการเชื่อมต่อข้อมูล';
  if (rawMessage.includes('"authInfo"') && rawMessage.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      const baseMsg = parsed.error || 'การเข้าถึงข้อมูลถูกปฏิเสธตามสิทธิ์ความปลอดภัย';
      return parsed.path ? `${baseMsg} (${parsed.operationType || 'access'}: ${parsed.path})` : baseMsg;
    } catch {
      return 'การเข้าถึงข้อมูลถูกปฏิเสธตามสิทธิ์ความปลอดภัยของระบบ';
    }
  }
  return rawMessage.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
}
