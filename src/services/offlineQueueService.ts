import { AttendanceStatus } from '../types/attendance';

export type OfflineQueuePayload =
  | {
      kind: 'flagpole_status';
      dateKey: string;
      studentId: string;
      status: AttendanceStatus;
      note: string;
    }
  | {
      kind: 'class_session_save';
      dateKey: string;
      semesterCode: string;
      slotId: string;
      statuses: Record<string, AttendanceStatus>;
      notes: Record<string, string>;
      teachingNote: string;
      isSubstitute: boolean;
    }
  | {
      kind: 'behavior_record';
      dateKey: string;
      semesterCode: string;
      studentIds: string[];
      indicatorId: string;
      customPointsMagnitude?: number;
      note: string;
    };

export interface OfflineQueueItem {
  id: string;
  uid: string;
  createdAtIso: string;
  label: string;
  retryCount: number;
  lastError?: string;
  payload: OfflineQueuePayload;
}

const STORAGE_PREFIX = 'dk_offline_queue_v1_';
const QUEUE_EVENT_NAME = 'dk-offline-queue-updated';
const MAX_QUEUE_ITEMS = 120;

function getStorageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

function emitQueueUpdated(uid: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(QUEUE_EVENT_NAME, { detail: { uid } }));
}

export function getOfflineQueue(uid: string): OfflineQueueItem[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineQueueItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.label === 'string' &&
        Boolean(item.payload) &&
        typeof item.payload.kind === 'string'
    );
  } catch {
    return [];
  }
}

function writeOfflineQueue(uid: string, items: OfflineQueueItem[]): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(items.slice(-MAX_QUEUE_ITEMS)));
    emitQueueUpdated(uid);
  } catch {
    // Ignore storage quota errors
  }
}

function getDedupeKey(payload: OfflineQueuePayload): string {
  if (payload.kind === 'flagpole_status') {
    return `flagpole:${payload.dateKey}:${payload.studentId}`;
  }
  if (payload.kind === 'class_session_save') {
    return `class:${payload.dateKey}:${payload.slotId}`;
  }
  return `beh:${payload.dateKey}:${payload.indicatorId}:${payload.studentIds.join(',')}`;
}

export function enqueueOfflineOperation(
  uid: string,
  payload: OfflineQueuePayload,
  label: string
): OfflineQueueItem {
  const existing = getOfflineQueue(uid);
  const dedupeKey = getDedupeKey(payload);
  const nextItem: OfflineQueueItem = {
    id: `oq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    uid,
    createdAtIso: new Date().toISOString(),
    label,
    retryCount: 0,
    payload,
  };

  // Replace earlier pending edit for the exact same flagpole student or class slot on the same day
  const filtered =
    payload.kind === 'behavior_record'
      ? existing
      : existing.filter((item) => getDedupeKey(item.payload) !== dedupeKey);

  writeOfflineQueue(uid, [...filtered, nextItem]);
  return nextItem;
}

export function removeOfflineOperation(uid: string, itemId: string): void {
  const current = getOfflineQueue(uid);
  const next = current.filter((item) => item.id !== itemId);
  writeOfflineQueue(uid, next);
}

export function markOfflineOperationFailed(uid: string, itemId: string, errorMessage: string): void {
  const current = getOfflineQueue(uid);
  const next = current.map((item) =>
    item.id === itemId
      ? {
          ...item,
          retryCount: item.retryCount + 1,
          lastError: errorMessage.slice(0, 180),
        }
      : item
  );
  writeOfflineQueue(uid, next);
}

export function clearOfflineQueue(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(getStorageKey(uid));
    emitQueueUpdated(uid);
  } catch {
    // Ignore storage removal errors
  }
}

export function subscribeOfflineQueue(
  uid: string,
  onChange: (items: OfflineQueueItem[]) => void
): () => void {
  if (typeof window === 'undefined' || !uid) return () => undefined;

  onChange(getOfflineQueue(uid));

  const handleCustom = (ev: Event) => {
    const customEv = ev as CustomEvent<{ uid?: string }>;
    if (!customEv.detail?.uid || customEv.detail.uid === uid) {
      onChange(getOfflineQueue(uid));
    }
  };

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === getStorageKey(uid)) {
      onChange(getOfflineQueue(uid));
    }
  };

  window.addEventListener(QUEUE_EVENT_NAME, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(QUEUE_EVENT_NAME, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export function isOfflineOrNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : typeof error === 'string'
        ? error.toLowerCase()
        : '';

  // Never treat Firestore permission/validation/quota failures as offline queueable errors
  if (
    message.includes('permission-denied') ||
    message.includes('permission_denied') ||
    message.includes('resource-exhausted') ||
    message.includes('invalid-argument')
  ) {
    return false;
  }

  return (
    message.includes('unavailable') ||
    message.includes('network') ||
    message.includes('failed to fetch') ||
    message.includes('offline') ||
    message.includes('deadline-exceeded')
  );
}
