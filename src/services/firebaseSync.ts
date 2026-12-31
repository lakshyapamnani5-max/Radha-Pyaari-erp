import { ref, get, onValue, set, runTransaction, goOnline } from 'firebase/database';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { rtdb, firestore } from '../firebase';
import { AppDatabase, FDScheme, LoanEMIPayment, PersonalLoan, RDAccount, RDInstallment, StaffAttendanceRecord, StaffMember, StaffStatus } from '../types';
import { createDefaultSettings, createEmptyDatabase } from './storage';

const RTDB_ROOT_PATH = 'radha_pyaari/db';
const RTDB_STAFF_AUTH_PATH = 'radha_pyaari/staffAuth';
const MAX_FIRESTORE_DATA_URL_BYTES = 700_000;

export type KycDocKey = 'aadhaar' | 'pan' | 'addressProof' | 'photo' | 'signature';

export interface StoredKycDoc {
  docKey: KycDocKey;
  memberId: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  uploadedAt: string;
}

function toArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val.filter((item) => item !== null && item !== undefined);
  if (val && typeof val === 'object') {
    return Object.values(val as Record<string, T>).filter(
      (item) => item !== null && item !== undefined
    );
  }
  return [];
}

/**
 * Firebase Realtime Database drops empty arrays and null keys.
 * This reconstructs a valid AppDatabase shape on every read.
 */
export function normalizeDatabase(raw: unknown): AppDatabase {
  const base = createEmptyDatabase();
  if (!raw || typeof raw !== 'object') return base;

  const r = raw as Partial<AppDatabase>;
  const defaultSettings = createDefaultSettings();
  const mergedSettings = {
    ...defaultSettings,
    ...(r.settings ?? {}),
    fdSchemes:
      r.settings && r.settings.fdSchemes
        ? toArray<FDScheme>(r.settings.fdSchemes)
        : defaultSettings.fdSchemes,
  };

  const rdAccounts = toArray<RDAccount>(r.rdAccounts).map((rd) => ({
    ...rd,
    installments: toArray<RDInstallment>(rd.installments),
  }));

  const loans = toArray<PersonalLoan>(r.loans).map((l) => ({
    ...l,
    payments: toArray<LoanEMIPayment>(l.payments),
  }));

  return {
    version: r.version ?? base.version,
    admin: r.admin?.email ? r.admin : base.admin,
    staff: toArray(r.staff),
    members: toArray(r.members),
    credentials: toArray(r.credentials),
    savingsAccounts: toArray(r.savingsAccounts),
    mdAccounts: toArray(r.mdAccounts),
    fdAccounts: toArray(r.fdAccounts),
    rdAccounts,
    loans,
    attendance: toArray<StaffAttendanceRecord>(r.attendance),
    transactions: toArray(r.transactions),
    accountingLedgers:
      r.accountingLedgers && toArray(r.accountingLedgers).length > 0
        ? toArray(r.accountingLedgers)
        : base.accountingLedgers,
    accountingVouchers: toArray(r.accountingVouchers),
    settings: mergedSettings,
    counters: {
      ...base.counters,
      ...(r.counters ?? {}),
    },
  };
}

/**
 * RTDB rejects objects containing `undefined` properties.
 */
function sanitizeForRTDB<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function fetchDatabaseFromRTDB(): Promise<AppDatabase | null> {
  const dbRef = ref(rtdb, RTDB_ROOT_PATH);
  const snapshot = await get(dbRef);
  if (!snapshot.exists()) return null;
  return normalizeDatabase(snapshot.val());
}

export async function pushDatabaseToRTDB(db: AppDatabase): Promise<void> {
  const dbRef = ref(rtdb, RTDB_ROOT_PATH);
  await set(dbRef, sanitizeForRTDB(db));
}

/**
 * Atomically merges an update onto the latest server snapshot in Realtime DB.
 * Prevents one PC from overwriting accounts, members, staff, or transactions
 * created on another PC.
 */
export async function updateDatabaseInRTDB(
  updater: (current: AppDatabase) => AppDatabase,
  fallbackDb: AppDatabase
): Promise<AppDatabase> {
  const dbRef = ref(rtdb, RTDB_ROOT_PATH);
  let lastComputed: AppDatabase = fallbackDb;
  const result = await runTransaction(
    dbRef,
    (currentRaw) => {
      const base =
        currentRaw && typeof currentRaw === 'object'
          ? normalizeDatabase(currentRaw)
          : fallbackDb;
      const next = updater(base);
      lastComputed = next;
      return sanitizeForRTDB(next);
    },
    { applyLocally: false }
  );
  if (!result.committed) {
    throw new Error('Database update could not be committed. Please try again.');
  }
  return result.snapshot.exists()
    ? normalizeDatabase(result.snapshot.val())
    : lastComputed;
}

export function ensureRTDBOnline(): void {
  try {
    goOnline(rtdb);
  } catch {
    // ignore if already online
  }
}

/**
 * Maintains a sibling lookup map (`radha_pyaari/staffAuth/{authUid}: true`)
 * so Realtime Database rules can securely grant write access to active staff
 * without allowing regular members to overwrite the database.
 * Only callable by the admin account under the recommended RTDB rules.
 */
export function buildStaffAuthIndex(staff: StaffMember[]): Record<string, boolean> {
  const index: Record<string, boolean> = {};
  for (const s of staff) {
    if (s.authUid && s.status === StaffStatus.Active) {
      index[s.authUid] = true;
    }
  }
  return index;
}

export async function syncStaffAuthIndexToRTDB(staff: StaffMember[]): Promise<void> {
  const indexRef = ref(rtdb, RTDB_STAFF_AUTH_PATH);
  const index = buildStaffAuthIndex(staff);
  await set(indexRef, Object.keys(index).length > 0 ? index : null);
}

export function subscribeAttendanceFromRTDB(
  onData: (attendance: StaffAttendanceRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const attRef = ref(rtdb, `${RTDB_ROOT_PATH}/attendance`);
  const unsubscribe = onValue(
    attRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData([]);
        return;
      }
      onData(toArray<StaffAttendanceRecord>(snapshot.val()));
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
  return unsubscribe;
}

export function subscribeDatabaseFromRTDB(
  onData: (db: AppDatabase | null) => void,
  onError: (err: Error) => void
): () => void {
  const dbRef = ref(rtdb, RTDB_ROOT_PATH);
  const unsubscribe = onValue(
    dbRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(normalizeDatabase(snapshot.val()));
    },
    (error) => {
      onError(error instanceof Error ? error : new Error(String(error)));
    }
  );
  return unsubscribe;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image for compression.'));
    img.src = dataUrl;
  });
}

async function compressFileForFirestore(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  const rawDataUrl = await readFileAsDataUrl(file);
  if (!file.type.startsWith('image/')) {
    if (rawDataUrl.length > MAX_FIRESTORE_DATA_URL_BYTES) {
      throw new Error('PDF is too large for Firestore storage (max ~500 KB).');
    }
    return { dataUrl: rawDataUrl, mimeType: file.type || 'application/octet-stream' };
  }

  if (rawDataUrl.length <= 280_000) {
    return { dataUrl: rawDataUrl, mimeType: file.type };
  }

  const img = await loadImage(rawDataUrl);
  const maxDim = 1024;
  let width = img.width;
  let height = img.height;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: rawDataUrl, mimeType: file.type };
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.78;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  while (compressed.length > MAX_FIRESTORE_DATA_URL_BYTES && quality > 0.35) {
    quality -= 0.12;
    compressed = canvas.toDataURL('image/jpeg', quality);
  }

  if (compressed.length > MAX_FIRESTORE_DATA_URL_BYTES) {
    throw new Error('Image is still too large after compression. Choose a smaller image.');
  }

  return { dataUrl: compressed, mimeType: 'image/jpeg' };
}

export async function saveKycDocToFirestore(
  memberId: string,
  docKey: KycDocKey,
  file: File
): Promise<StoredKycDoc> {
  const { dataUrl, mimeType } = await compressFileForFirestore(file);
  const payload: StoredKycDoc = {
    docKey,
    memberId,
    fileName: file.name,
    mimeType,
    dataUrl,
    uploadedAt: new Date().toISOString(),
  };
  const docRef = doc(firestore, 'member_kyc', memberId, 'documents', docKey);
  await setDoc(docRef, payload);
  return payload;
}

export async function getMemberKycDocsFromFirestore(
  memberId: string
): Promise<Partial<Record<KycDocKey, StoredKycDoc>>> {
  const colRef = collection(firestore, 'member_kyc', memberId, 'documents');
  const snapshot = await getDocs(colRef);
  const result: Partial<Record<KycDocKey, StoredKycDoc>> = {};
  snapshot.forEach((docSnap) => {
    const data = docSnap.data() as StoredKycDoc;
    if (data && data.docKey) {
      result[data.docKey] = data;
    }
  });
  return result;
}
