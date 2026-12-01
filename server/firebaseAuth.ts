import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { firebaseAppletConfig } from './config.ts';

let initialized = false;

function ensureAdminApp() {
  if (!firebaseAppletConfig?.projectId) {
    throw new Error('Firebase is not configured.');
  }
  if (!initialized) {
    if (!getApps().length) {
      initializeApp({ projectId: firebaseAppletConfig.projectId });
    }
    initialized = true;
  }
  return getApps().length ? getApp() : initializeApp({ projectId: firebaseAppletConfig.projectId });
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const app = ensureAdminApp();
  return getAuth(app).verifyIdToken(idToken);
}

export interface FirestoreRestFieldMap {
  [key: string]: unknown;
}

function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

/**
 * Writes or updates a Firestore document via the REST API using the caller's verified Firebase ID token.
 * This respects firestore.rules while keeping server-originated writes synchronized on Starter Tier projects.
 */
export async function syncFirestoreDocWithUserToken(
  idToken: string,
  collectionPath: string,
  docId: string,
  fields: FirestoreRestFieldMap,
  serverTimestampFields: string[] = []
): Promise<boolean> {
  if (!firebaseAppletConfig?.projectId) return false;
  const databaseId = firebaseAppletConfig.firestoreDatabaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseAppletConfig.projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;

  const convertedFields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) {
      convertedFields[key] = toFirestoreValue(value);
    }
  }

  try {
    if (serverTimestampFields.length > 0) {
      const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseAppletConfig.projectId)}/databases/${encodeURIComponent(databaseId)}/documents:commit`;
      const docName = `projects/${firebaseAppletConfig.projectId}/databases/${databaseId}/documents/${collectionPath}/${docId}`;
      const fieldTransforms = serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));

      const res = await fetch(commitUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: docName,
                fields: convertedFields,
              },
              updateTransforms: fieldTransforms,
            },
          ],
        }),
      });
      return res.ok;
    }

    const res = await fetch(`${baseUrl}/${collectionPath}/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ fields: convertedFields }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
