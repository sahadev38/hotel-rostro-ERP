import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export const STAFF_AUTH_DOMAIN = 'staff.greenleaf.app';

export function cleanUsernameInput(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

export function normalizeStaffIdentifier(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed;
  const clean = cleanUsernameInput(trimmed);
  return clean ? `${clean}@${STAFF_AUTH_DOMAIN}` : '';
}

export function usernameFromEmail(email?: string | null): string {
  if (!email) return '';
  const lower = email.toLowerCase();
  const suffix = `@${STAFF_AUTH_DOMAIN}`;
  if (lower.endsWith(suffix)) {
    return lower.slice(0, -suffix.length);
  }
  return email;
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithUsernamePassword(usernameOrEmail: string, password: string) {
  const email = normalizeStaffIdentifier(usernameOrEmail);
  if (!email) {
    throw new Error('Enter a valid username.');
  }
  return signInWithEmailAndPassword(auth, email, password);
}

export async function createStaffAuthAccount(
  usernameOrEmail: string,
  password: string
): Promise<{ uid: string; email: string; username: string }> {
  const email = normalizeStaffIdentifier(usernameOrEmail);
  if (!email) {
    throw new Error('Enter a valid username (letters, numbers, dot, dash, or underscore).');
  }
  const existingApp = getApps().find((a) => a.name === 'staffProvisioner');
  const provisionApp = existingApp ?? initializeApp(firebaseConfig, 'staffProvisioner');
  const provisionAuth = existingApp
    ? getAuth(provisionApp)
    : initializeAuth(provisionApp, { persistence: inMemoryPersistence });
  try {
    const cred = await createUserWithEmailAndPassword(provisionAuth, email, password);
    return {
      uid: cred.user.uid,
      email,
      username: usernameFromEmail(email),
    };
  } finally {
    await signOut(provisionAuth).catch(() => undefined);
  }
}

export async function signOutUser() {
  return signOut(auth);
}

export function toDateValue(raw: unknown): Date {
  if (raw instanceof Timestamp) return raw.toDate();
  if (raw instanceof Date) return raw;
  if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function sanitizeId(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .slice(0, 24);
}
