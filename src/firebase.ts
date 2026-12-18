import { getApps, initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, inMemoryPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export function getSecondaryAuth() {
  const existing = getApps().find((a) => a.name === 'admin-provisioner');
  if (existing) {
    return getAuth(existing);
  }
  const secondaryApp = initializeApp(firebaseConfig, 'admin-provisioner');
  try {
    return initializeAuth(secondaryApp, { persistence: inMemoryPersistence });
  } catch {
    return getAuth(secondaryApp);
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface FirestoreErrorSummary {
  code: 'quota' | 'permission' | 'offline' | 'unknown';
  title: string;
  message: string;
  path: string | null;
  upgradeUrl?: string;
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function classifyFirestoreError(
  error: unknown,
  path: string | null = null
): FirestoreErrorSummary {
  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code).toLowerCase()
      : '';
  const rawMsg = error instanceof Error ? error.message : String(error || '');
  const lower = rawMsg.toLowerCase();

  const upgradeUrl = `https://console.firebase.google.com/project/${encodeURIComponent(
    firebaseConfig.projectId
  )}/firestore/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/data?openUpgradeDialog=true`;

  if (
    rawCode.includes('resource-exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('resource-exhausted')
  ) {
    return {
      code: 'quota',
      title: 'โควตาการใช้งานฐานข้อมูล Firebase ประจำวันเต็มชั่วคราว',
      message:
        'ระบบใช้งานเกินโควตาฟรีประจำวันของ Firestore (จะรีเซ็ตใหม่ในวันถัดไปตามเวลา Pacific) หรือสามารถอัปเกรดแพ็กเกจใน Firebase Console เพื่อใช้งานต่อเนื่อง',
      path,
      upgradeUrl,
    };
  }

  if (
    rawCode.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied') ||
    lower.includes('permission_denied')
  ) {
    return {
      code: 'permission',
      title: 'ไม่มีสิทธิ์เข้าถึงข้อมูลฐานข้อมูลในส่วนนี้',
      message:
        'บัญชีผู้ใช้งานยังไม่มีสิทธิ์อ่านข้อมูลชุดนี้ หรือสิทธิ์บัญชีในระบบยังไม่สอดคล้อง กรุณาลองรีเฟรช หรือติดต่อผู้ดูแลระบบ (Admin) ตรวจสอบสิทธิ์บัญชีของคุณ',
      path,
    };
  }

  if (
    rawCode.includes('unavailable') ||
    rawCode.includes('failed-precondition') ||
    lower.includes('client is offline') ||
    lower.includes('network') ||
    lower.includes('failed to get document') ||
    lower.includes('unavailable')
  ) {
    return {
      code: 'offline',
      title: 'ไม่สามารถเชื่อมต่อฐานข้อมูล Firebase ได้',
      message:
        'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต หรือปิดส่วนขยายบล็อกโฆษณา/ไฟร์วอลล์ที่อาจบล็อกการเชื่อมต่อฐานข้อมูล แล้วกดลองเชื่อมต่อใหม่',
      path,
    };
  }

  return {
    code: 'unknown',
    title: 'ไม่สามารถดึงข้อมูลจากฐานข้อมูลได้ชั่วคราว',
    message:
      'เกิดข้อขัดข้องระหว่างการดึงข้อมูลจาก Firestore กรุณากด "ลองเชื่อมต่อใหม่" หรือรีเฟรชหน้าเว็บ',
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const rawCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code).toLowerCase()
        : '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (
      rawCode.includes('unavailable') ||
      msg.includes('the client is offline') ||
      msg.includes('offline')
    ) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}
