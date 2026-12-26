import { UserRole } from '../types/attendance';

export interface NotificationPrefs {
  enabled: boolean;
  alertTruancy: boolean;
  alertDailyAbsent: boolean;
  alertAttendanceRisk80: boolean;
}

const PREFS_PREFIX = 'dk_notif_prefs_v1_';
const SENT_PREFIX = 'dk_notif_sent_v1_';

export function getDefaultNotificationPrefs(role: UserRole): NotificationPrefs {
  return {
    enabled: false,
    alertTruancy: role === 'admin' || role === 'student_affairs' || role === 'advisor' || role === 'executive',
    alertDailyAbsent: role === 'advisor' || role === 'student_affairs' || role === 'admin',
    alertAttendanceRisk80:
      role === 'advisor' ||
      role === 'subject_teacher' ||
      role === 'student_affairs' ||
      role === 'admin' ||
      role === 'executive',
  };
}

export function getNotificationPrefs(uid: string, role: UserRole): NotificationPrefs {
  const defaults = getDefaultNotificationPrefs(role);
  if (typeof window === 'undefined' || !uid) return defaults;
  try {
    const raw = window.localStorage.getItem(`${PREFS_PREFIX}${uid}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : defaults.enabled,
      alertTruancy: typeof parsed.alertTruancy === 'boolean' ? parsed.alertTruancy : defaults.alertTruancy,
      alertDailyAbsent:
        typeof parsed.alertDailyAbsent === 'boolean' ? parsed.alertDailyAbsent : defaults.alertDailyAbsent,
      alertAttendanceRisk80:
        typeof parsed.alertAttendanceRisk80 === 'boolean'
          ? parsed.alertAttendanceRisk80
          : defaults.alertAttendanceRisk80,
    };
  } catch {
    return defaults;
  }
}

export function saveNotificationPrefs(uid: string, prefs: NotificationPrefs): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${PREFS_PREFIX}${uid}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function hasSentDailyAlert(uid: string, dateKey: string, dedupeKey: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    const raw = window.localStorage.getItem(`${SENT_PREFIX}${uid}_${dateKey}`);
    if (!raw) return false;
    const list = JSON.parse(raw);
    return Array.isArray(list) && list.includes(dedupeKey);
  } catch {
    return false;
  }
}

export function markDailyAlertSent(uid: string, dateKey: string, dedupeKey: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const storageKey = `${SENT_PREFIX}${uid}_${dateKey}`;
    const raw = window.localStorage.getItem(storageKey);
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    const set = new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
    set.add(dedupeKey);
    window.localStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-200)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function dispatchBrowserNotification(params: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body: params.body,
    tag: params.tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    new Notification(params.title, options);
    return true;
  } catch {
    return false;
  }
}
