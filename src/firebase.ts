import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import { getDatabase } from 'firebase/database';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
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
export const rtdb = getDatabase(app);
export const firestore = getFirestore(app);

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
