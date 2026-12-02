import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { BenchmarkRunResult, ChecklistItem, LiveTelemetrySnapshot } from '../spec/androidSpec';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  provider.addScope(scope);
}

// Strict in-memory token caching only (never localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive access token was not returned. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const logoutGoogle = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

export interface DriveFileSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
  description?: string;
}

export interface NextCityReportPayload {
  schemaVersion: '1.0';
  app: 'NEXT CITY';
  reportTitle: string;
  exportedAtIso: string;
  authorEmail?: string | null;
  unsupportedNotes: string;
  liveTelemetry: LiveTelemetrySnapshot;
  latestBenchmark: BenchmarkRunResult | null;
  checklist: ChecklistItem[];
}

function requireToken(): string {
  if (!cachedAccessToken) {
    throw new Error('AUTH_REQUIRED');
  }
  return cachedAccessToken;
}

async function handleDriveResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Google Drive API error (${res.status}): ${errText}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export async function listCityReports(): Promise<DriveFileSummary[]> {
  const token = requireToken();
  const q = encodeURIComponent(
    "trashed = false and mimeType = 'application/json' and (appProperties has { key='app' and value='next-city' } or name contains 'next-city-report')"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,size,description)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=modifiedTime desc&pageSize=25`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await handleDriveResponse<{ files?: DriveFileSummary[] }>(res);
  return data.files ?? [];
}

export async function createCityReport(
  fileName: string,
  description: string,
  payload: NextCityReportPayload
): Promise<DriveFileSummary> {
  const token = requireToken();
  const safeName = fileName.endsWith('.json') ? fileName : `${fileName}.json`;

  const metadata = {
    name: safeName,
    mimeType: 'application/json',
    description,
    appProperties: {
      app: 'next-city',
      profile: payload.liveTelemetry.profile,
    },
  };

  const boundary = 'next_city_drive_boundary_' + Math.random().toString(36).slice(2);
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size,description',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  return handleDriveResponse<DriveFileSummary>(res);
}

export async function updateCityReport(
  fileId: string,
  payload: NextCityReportPayload
): Promise<DriveFileSummary> {
  const token = requireToken();
  const res = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,modifiedTime,size,description`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(payload, null, 2),
    }
  );
  return handleDriveResponse<DriveFileSummary>(res);
}

export async function readCityReport(fileId: string): Promise<NextCityReportPayload> {
  const token = requireToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return handleDriveResponse<NextCityReportPayload>(res);
}

export async function deleteCityReport(fileId: string): Promise<void> {
  const token = requireToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  await handleDriveResponse<void>(res);
}
