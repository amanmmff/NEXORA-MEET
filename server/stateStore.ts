import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getServerConfig } from './config.ts';

export type MeetingStatus = 'scheduled' | 'active' | 'ended' | 'expired';
export type ParticipantRole = 'host' | 'participant' | 'guest';
export type ParticipantStatus = 'waiting' | 'admitted' | 'rejected' | 'removed' | 'left';

export interface MeetingRecord {
  meetingId: string;
  hostUid: string;
  hostName: string;
  title: string;
  status: MeetingStatus;
  maxParticipants: number;
  guestAccessEnabled: boolean;
  waitingRoomEnabled: boolean;
  locked: boolean;
  scheduledFor?: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  endedAt?: string;
}

export interface InviteRecord {
  inviteId: string;
  meetingId: string;
  hostUid: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ParticipantRecord {
  participantId: string;
  meetingId: string;
  identity: string;
  displayName: string;
  userUid?: string;
  participantRole: ParticipantRole;
  status: ParticipantStatus;
  joinedAt?: string;
  leftAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  messageId: string;
  meetingId: string;
  senderId: string;
  senderName: string;
  message: string;
  createdAt: string;
}

export interface AbuseReportRecord {
  reportId: string;
  meetingId: string;
  reporterUid: string;
  reason: string;
  details?: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt: string;
  updatedAt: string;
}

export interface AdminLogRecord {
  logId: string;
  adminUid: string;
  action: string;
  targetId?: string;
  details?: string;
  createdAt: string;
}

export interface KnownUserRecord {
  uid: string;
  email: string;
  displayName: string;
  lastSeenAt: string;
}

export interface ContactSubmissionRecord {
  id: string;
  name: string;
  email: string;
  company?: string;
  message: string;
  createdAt: string;
}

export interface PlatformSettingsRecord {
  maxParticipantsCap: number;
  defaultWaitingRoom: boolean;
  defaultGuestAccess: boolean;
  maintenanceNotice: string;
  updatedBy: string;
  updatedAt: string;
}

export interface PersistedState {
  meetings: Record<string, MeetingRecord>;
  invites: Record<string, InviteRecord>;
  participants: Record<string, ParticipantRecord>;
  messages: Record<string, ChatMessageRecord[]>;
  processedWebhooks: Record<string, number>;
  abuseReports: AbuseReportRecord[];
  adminLogs: AdminLogRecord[];
  knownUsers: Record<string, KnownUserRecord>;
  contactSubmissions: ContactSubmissionRecord[];
  platformSettings: PlatformSettingsRecord;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'nexora-state.json');

function createInitialState(): PersistedState {
  return {
    meetings: {},
    invites: {},
    participants: {},
    messages: {},
    processedWebhooks: {},
    abuseReports: [],
    adminLogs: [],
    knownUsers: {},
    contactSubmissions: [],
    platformSettings: {
      maxParticipantsCap: 100,
      defaultWaitingRoom: true,
      defaultGuestAccess: true,
      maintenanceNotice: '',
      updatedBy: 'system',
      updatedAt: new Date().toISOString(),
    },
  };
}

let stateCache: PersistedState | null = null;

export function getState(): PersistedState {
  if (stateCache) return stateCache;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      stateCache = { ...createInitialState(), ...(JSON.parse(raw) as Partial<PersistedState>) };
      return stateCache;
    }
  } catch {
    // Fall back to clean initial state if corrupted
  }
  stateCache = createInitialState();
  return stateCache;
}

export function saveState(): void {
  const current = getState();
  if (process.env.VITEST) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STATE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(current, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch {
    // Ignore disk write issues in read-only environments
  }
}

export function resetStateForTests(): void {
  stateCache = createInitialState();
}

export function generateSecureMeetingId(): string {
  const seg = () => crypto.randomBytes(2).toString('hex');
  return `nxr-${seg()}-${seg()}-${seg()}`;
}

export function generateInviteSecret(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function hashInviteSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

export function generateOpaqueIdentity(role: ParticipantRole): string {
  const prefix = role === 'host' ? 'hst' : role === 'guest' ? 'gst' : 'usr';
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export interface ParticipantTicketPayload {
  meetingId: string;
  participantId: string;
  identity: string;
  displayName: string;
  role: ParticipantRole;
  userUid?: string;
  exp: number;
}

export function signParticipantTicket(payload: Omit<ParticipantTicketPayload, 'exp'>, ttlSeconds = 60 * 60 * 12): string {
  const cfg = getServerConfig();
  const full: ParticipantTicketPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', cfg.sessionSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyParticipantTicket(ticket: string): ParticipantTicketPayload | null {
  try {
    const parts = ticket.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const cfg = getServerConfig();
    const expected = crypto.createHmac('sha256', cfg.sessionSecret).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as ParticipantTicketPayload;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function verifyInviteForMeeting(meetingId: string, inviteSecret: string): {
  valid: boolean;
  reason?: 'missing' | 'invalid' | 'expired' | 'revoked';
  invite?: InviteRecord;
} {
  if (!inviteSecret) return { valid: false, reason: 'missing' };
  const tokenHash = hashInviteSecret(inviteSecret);
  const state = getState();
  const matching = Object.values(state.invites).filter((inv) => inv.meetingId === meetingId);
  const invite = matching.find((inv) => {
    const a = Buffer.from(inv.tokenHash);
    const b = Buffer.from(tokenHash);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });

  if (!invite) return { valid: false, reason: 'invalid' };
  if (invite.revokedAt) return { valid: false, reason: 'revoked', invite };
  if (new Date(invite.expiresAt).getTime() <= Date.now()) return { valid: false, reason: 'expired', invite };
  return { valid: true, invite };
}

export function isMeetingExpiredOrEnded(meeting: MeetingRecord): {
  closed: boolean;
  reason?: 'ended' | 'expired';
} {
  if (meeting.status === 'ended') return { closed: true, reason: 'ended' };
  if (meeting.status === 'expired' || new Date(meeting.expiresAt).getTime() <= Date.now()) {
    return { closed: true, reason: 'expired' };
  }
  return { closed: false };
}

export function getActiveParticipantsForMeeting(meetingId: string): ParticipantRecord[] {
  const state = getState();
  return Object.values(state.participants).filter(
    (p) => p.meetingId === meetingId && p.status === 'admitted'
  );
}

export function getAllParticipantsForMeeting(meetingId: string): ParticipantRecord[] {
  const state = getState();
  return Object.values(state.participants).filter((p) => p.meetingId === meetingId);
}

export function appendAdminLog(adminUid: string, action: string, targetId?: string, details?: string): AdminLogRecord {
  const state = getState();
  const record: AdminLogRecord = {
    logId: `log_${crypto.randomBytes(6).toString('hex')}`,
    adminUid,
    action,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  };
  state.adminLogs.unshift(record);
  if (state.adminLogs.length > 500) state.adminLogs.length = 500;
  saveState();
  return record;
}
