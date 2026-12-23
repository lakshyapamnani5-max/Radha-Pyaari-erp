import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
} from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyB8HrRdsViA-x40hIdPte622ZLkDYDrJR4',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'radhapyaari-719c6.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://radhapyaari-719c6-default-rtdb.firebaseio.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'radhapyaari-719c6',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'radhapyaari-719c6.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '262799386959',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID || '1:262799386959:web:0211005ecd95f87474fd3a',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-M8NKKCV93W',
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const rtdb = getDatabase(app);
export const firestore = getFirestore(app);

/**
 * Creates a new member/staff account in Firebase Authentication using a secondary app
 * instance so the currently signed-in Admin/Staff session is NOT interrupted.
 * If the Auth user already exists from a previous attempt whose DB save failed,
 * verifies the password on the secondary app and returns its UID.
 */
export async function createMemberAuthUser(
  email: string,
  password: string,
  allowExistingWithSamePassword = false
): Promise<string> {
  const secondaryName = 'memberCreator';
  const secondaryApp =
    getApps().find((a) => a.name === secondaryName) ??
    initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = credential.user.uid;
    await firebaseSignOut(secondaryAuth);
    return uid;
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (allowExistingWithSamePassword && code === 'auth/email-already-in-use') {
      try {
        const existing = await signInWithEmailAndPassword(secondaryAuth, email, password);
        const uid = existing.user.uid;
        await firebaseSignOut(secondaryAuth);
        return uid;
      } catch {
        // Password didn't match or other error — rethrow original email-already-in-use error
        throw err;
      }
    }
    throw err;
  }
}

/**
 * Updates an existing member's password in Firebase Authentication using the secondary
 * app instance so the currently signed-in Admin session is NOT interrupted.
 * Requires the member's current password (client SDK limitation without Admin SDK).
 */
export async function changeMemberAuthPassword(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const secondaryName = 'memberCreator';
  const secondaryApp =
    getApps().find((a) => a.name === secondaryName) ??
    initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const credential = await signInWithEmailAndPassword(
      secondaryAuth,
      email,
      currentPassword
    );
    await updatePassword(credential.user, newPassword);
  } finally {
    try {
      await firebaseSignOut(secondaryAuth);
    } catch {
      // ignore sign-out error
    }
  }
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is disabled in Firebase Console. Enable it under Authentication → Sign-in method.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists in Firebase Authentication.';
    case 'auth/user-disabled':
      return 'This user account has been disabled in Firebase Authentication.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase Authentication. Check your internet connection.';
    default:
      return err instanceof Error ? err.message : 'Firebase Authentication error.';
  }
}

let analyticsInstance: Analytics | null = null;

export async function initAnalytics(): Promise<Analytics | null> {
  if (analyticsInstance) return analyticsInstance;
  try {
    const supported = await isSupported();
    if (supported) {
      analyticsInstance = getAnalytics(app);
      return analyticsInstance;
    }
  } catch {
    // Analytics is optional (may be blocked by browser extensions or iframe rules)
  }
  return null;
}
