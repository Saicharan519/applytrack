import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_PORTALS,
  DEFAULT_PROFILE_LINKS,
  type JobApplication,
  type ProfileLinks,
} from '../types/application';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { ThemeMode } from './storage';

const APPS_COL = 'applications';
const PREFS_COL = 'user_prefs';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function normalizeProfileLinks(raw?: Partial<ProfileLinks>): ProfileLinks {
  return {
    linkedin: typeof raw?.linkedin === 'string' ? raw.linkedin : DEFAULT_PROFILE_LINKS.linkedin,
    github: typeof raw?.github === 'string' ? raw.github : DEFAULT_PROFILE_LINKS.github,
    leetcode: typeof raw?.leetcode === 'string' ? raw.leetcode : DEFAULT_PROFILE_LINKS.leetcode,
    portfolio: typeof raw?.portfolio === 'string' ? raw.portfolio : DEFAULT_PROFILE_LINKS.portfolio,
  };
}

export function subscribeApplications(
  userId: string,
  onData: (apps: JobApplication[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, APPS_COL), where('ownerId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const apps: JobApplication[] = snapshot.docs.map((d) => {
        const data = d.data() as JobApplication & { ownerId?: string };
        return {
          ...data,
          id: d.id,
          history: Array.isArray(data.history) ? data.history : [],
        };
      });
      onData(apps);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, APPS_COL);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserPrefs(
  userId: string,
  onData: (prefs: { portals: string[]; theme: ThemeMode; profileLinks: ProfileLinks }) => void
): Unsubscribe {
  const ref = doc(db, PREFS_COL, userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({
          portals: [...DEFAULT_PORTALS],
          theme: 'light',
          profileLinks: { ...DEFAULT_PROFILE_LINKS },
        });
        return;
      }
      const data = snap.data() as {
        portals?: string[];
        theme?: ThemeMode;
        profileLinks?: Partial<ProfileLinks>;
      };
      onData({
        portals: Array.isArray(data.portals) && data.portals.length > 0 ? data.portals : [...DEFAULT_PORTALS],
        theme: data.theme === 'dark' ? 'dark' : 'light',
        profileLinks: normalizeProfileLinks(data.profileLinks),
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `${PREFS_COL}/${userId}`);
      } catch {
        // Error already logged with structured FirestoreErrorInfo
      }
    }
  );
}

export async function saveApplicationDoc(
  userId: string,
  app: JobApplication
): Promise<void> {
  const path = `${APPS_COL}/${app.id}`;
  const { id: _ignored, ...rest } = app;
  const payload = stripUndefined({
    ...rest,
    ownerId: userId,
  });
  try {
    await setDoc(doc(db, APPS_COL, app.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteApplicationDoc(appId: string): Promise<void> {
  const path = `${APPS_COL}/${appId}`;
  try {
    await deleteDoc(doc(db, APPS_COL, appId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveUserPrefsDoc(
  userId: string,
  portals: string[],
  theme: ThemeMode,
  profileLinks?: ProfileLinks
): Promise<void> {
  const path = `${PREFS_COL}/${userId}`;
  const payload: Record<string, unknown> = {
    ownerId: userId,
    portals: portals.slice(0, 60),
    theme,
    updatedAt: new Date().toISOString(),
  };
  if (profileLinks) {
    payload.profileLinks = {
      linkedin: profileLinks.linkedin.trim().slice(0, 2048),
      github: profileLinks.github.trim().slice(0, 2048),
      leetcode: profileLinks.leetcode.trim().slice(0, 2048),
      portfolio: profileLinks.portfolio.trim().slice(0, 2048),
    };
  }
  try {
    await setDoc(doc(db, PREFS_COL, userId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function batchSaveApplications(
  userId: string,
  apps: JobApplication[]
): Promise<void> {
  const chunkSize = 400;
  for (let i = 0; i < apps.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = apps.slice(i, i + chunkSize);
    for (const app of slice) {
      const { id: _ignored, ...rest } = app;
      batch.set(
        doc(db, APPS_COL, app.id),
        stripUndefined({
          ...rest,
          ownerId: userId,
        })
      );
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, APPS_COL);
    }
  }
}

export async function batchDeleteApplications(appIds: string[]): Promise<void> {
  const chunkSize = 400;
  for (let i = 0; i < appIds.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const id of appIds.slice(i, i + chunkSize)) {
      batch.delete(doc(db, APPS_COL, id));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, APPS_COL);
    }
  }
}
