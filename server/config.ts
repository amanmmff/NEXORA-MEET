import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        return parsed;
      }
    } catch {
      return null;
    }
  }
  return null;
}

const ephemSecret = crypto.randomBytes(32).toString('hex');

export const firebaseAppletConfig = loadFirebaseConfig();

export function getServerConfig() {
  const livekitUrl = (process.env.LIVEKIT_URL || '').trim();
  const livekitApiKey = (process.env.LIVEKIT_API_KEY || '').trim();
  const livekitApiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
  const envAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const adminEmails = Array.from(new Set(['localterabox1@gmail.com', ...envAdmins]));
  const sessionSecret = (process.env.NEXORA_SESSION_SECRET || '').trim() || ephemSecret;

  return {
    port: Number(process.env.PORT || 3000),
    appUrl: (process.env.APP_URL || '').trim(),
    livekitUrl,
    livekitApiKey,
    livekitApiSecret,
    adminEmails,
    sessionSecret,
    firebaseConfig: firebaseAppletConfig,
  };
}

export function isLiveKitConfigured(): boolean {
  const cfg = getServerConfig();
  return Boolean(cfg.livekitUrl && cfg.livekitApiKey && cfg.livekitApiSecret);
}

export function getIntegrationStatus() {
  const cfg = getServerConfig();
  const missingLiveKit: string[] = [];
  if (!cfg.livekitUrl) missingLiveKit.push('LIVEKIT_URL');
  if (!cfg.livekitApiKey) missingLiveKit.push('LIVEKIT_API_KEY');
  if (!cfg.livekitApiSecret) missingLiveKit.push('LIVEKIT_API_SECRET');

  return {
    firebase: {
      configured: Boolean(cfg.firebaseConfig?.projectId),
      projectId: cfg.firebaseConfig?.projectId || null,
      databaseId: cfg.firebaseConfig?.firestoreDatabaseId || '(default)',
    },
    livekit: {
      configured: missingLiveKit.length === 0,
      missingVars: missingLiveKit,
      hostConfigured: Boolean(cfg.livekitUrl),
      turnManagedByLiveKit: missingLiveKit.length === 0,
      maxParticipantsConfiguredCap: 100,
    },
  };
}
