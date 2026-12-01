import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { AccessToken } from 'livekit-server-sdk';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app.ts';
import {
  generateInviteSecret,
  generateOpaqueIdentity,
  generateSecureMeetingId,
  getState,
  hashInviteSecret,
  resetStateForTests,
  signParticipantTicket,
} from '../server/stateStore.ts';

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

function seedMeeting(opts?: {
  waitingRoomEnabled?: boolean;
  guestAccessEnabled?: boolean;
  locked?: boolean;
  expired?: boolean;
  ended?: boolean;
  maxParticipants?: number;
}) {
  const state = getState();
  const meetingId = generateSecureMeetingId();
  const now = Date.now();
  const expiresAt = opts?.expired
    ? new Date(now - 60_000).toISOString()
    : new Date(now + 3600_000).toISOString();

  state.meetings[meetingId] = {
    meetingId,
    hostUid: 'host_user_1',
    hostName: 'Sarah Jenkins',
    title: 'Quarterly Engineering Sync',
    status: opts?.ended ? 'ended' : 'active',
    maxParticipants: opts?.maxParticipants ?? 100,
    guestAccessEnabled: opts?.guestAccessEnabled ?? true,
    waitingRoomEnabled: opts?.waitingRoomEnabled ?? true,
    locked: opts?.locked ?? false,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    expiresAt,
  };

  const inviteSecret = generateInviteSecret();
  const inviteId = `inv_${crypto.randomBytes(6).toString('hex')}`;
  state.invites[inviteId] = {
    inviteId,
    meetingId,
    hostUid: 'host_user_1',
    tokenHash: hashInviteSecret(inviteSecret),
    expiresAt,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };

  return { meetingId, inviteId, inviteSecret };
}

describe('NEXORA MEET Backend Security & Meeting Flow Tests', () => {
  beforeEach(() => {
    resetStateForTests();
    delete process.env.LIVEKIT_URL;
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
  });

  it('rejects unauthenticated meeting creation and admin access', async () => {
    await withServer(async (base) => {
      const createRes = await fetch(`${base}/api/meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Unauthorized Room' }),
      });
      expect(createRes.status).toBe(401);

      const adminRes = await fetch(`${base}/api/admin/overview`);
      expect(adminRes.status).toBe(401);
    });
  });

  it('validates guest invitation link, enforces waiting room, and blocks token before host admission', async () => {
    const { meetingId, inviteSecret } = seedMeeting({ waitingRoomEnabled: true });

    await withServer(async (base) => {
      // 1. Validate meeting & invite status
      const getRes = await fetch(`${base}/api/meetings/${meetingId}?invite=${encodeURIComponent(inviteSecret)}`);
      expect(getRes.status).toBe(200);
      const info = await getRes.json();
      expect(info.inviteStatus.valid).toBe(true);
      expect(info.meeting.title).toBe('Quarterly Engineering Sync');

      // 2. Guest joins into waiting room
      const joinRes = await fetch(`${base}/api/meetings/${meetingId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Marcus Vance', inviteSecret }),
      });
      expect(joinRes.status).toBe(201);
      const joinData = await joinRes.json();
      expect(joinData.waitingRoom).toBe(true);
      expect(joinData.participant.role).toBe('guest');
      expect(joinData.participant.identity.startsWith('gst_')).toBe(true);

      // 3. Token request MUST be rejected while still in waiting room
      const deniedTokenRes = await fetch(`${base}/api/meetings/${meetingId}/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-participant-ticket': joinData.participantTicket,
        },
        body: JSON.stringify({ inviteSecret }),
      });
      expect(deniedTokenRes.status).toBe(403);
    });
  });

  it('rejects revoked and expired invitations for guests', async () => {
    const { meetingId, inviteId, inviteSecret } = seedMeeting({ waitingRoomEnabled: false });
    getState().invites[inviteId].revokedAt = new Date().toISOString();

    await withServer(async (base) => {
      const joinRevoked = await fetch(`${base}/api/meetings/${meetingId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Guest A', inviteSecret }),
      });
      expect(joinRevoked.status).toBe(403);
      const body = await joinRevoked.json();
      expect(body.code).toBe('INVITE_REVOKED');
    });

    const expired = seedMeeting({ expired: true });
    await withServer(async (base) => {
      const joinExpired = await fetch(`${base}/api/meetings/${expired.meetingId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Guest B', inviteSecret: expired.inviteSecret }),
      });
      expect(joinExpired.status).toBe(410);
    });
  });

  it('mints scoped LiveKit JWT without PII when configured and returns 503 when unconfigured', async () => {
    const { meetingId, inviteSecret } = seedMeeting({ waitingRoomEnabled: false });

    await withServer(async (base) => {
      const joinRes = await fetch(`${base}/api/meetings/${meetingId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Guest Ready', inviteSecret }),
      });
      const joinData = await joinRes.json();

      // Unconfigured LiveKit -> honest 503 (never fake connection)
      const unconfRes = await fetch(`${base}/api/meetings/${meetingId}/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-participant-ticket': joinData.participantTicket,
        },
        body: JSON.stringify({ inviteSecret }),
      });
      expect(unconfRes.status).toBe(503);

      // Configure LiveKit test credentials -> valid short-lived JWT issued
      process.env.LIVEKIT_URL = 'wss://example.livekit.cloud';
      process.env.LIVEKIT_API_KEY = 'devkey';
      process.env.LIVEKIT_API_SECRET = 'secret_key_for_testing_livekit_tokens_32chars';

      const tokRes = await fetch(`${base}/api/meetings/${meetingId}/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-participant-ticket': joinData.participantTicket,
        },
        body: JSON.stringify({ inviteSecret }),
      });
      expect(tokRes.status).toBe(200);
      const tokData = await tokRes.json();
      expect(typeof tokData.token).toBe('string');
      expect(tokData.url).toBe('wss://example.livekit.cloud');
      expect(tokData.identity).not.toContain('@');
    });
  });

  it('enforces chat authorization only for admitted participants', async () => {
    const { meetingId } = seedMeeting({ waitingRoomEnabled: false });
    const state = getState();
    const pId = 'p_admitted_test';
    const identity = generateOpaqueIdentity('guest');
    state.participants[pId] = {
      participantId: pId,
      meetingId,
      identity,
      displayName: 'Admitted Guest',
      participantRole: 'guest',
      status: 'admitted',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const ticket = signParticipantTicket({
      meetingId,
      participantId: pId,
      identity,
      displayName: 'Admitted Guest',
      role: 'guest',
    });

    await withServer(async (base) => {
      const unauthChat = await fetch(`${base}/api/meetings/${meetingId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Intruder message' }),
      });
      expect(unauthChat.status).toBe(403);

      const authChat = await fetch(`${base}/api/meetings/${meetingId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-participant-ticket': ticket,
        },
        body: JSON.stringify({ message: 'Hello team!' }),
      });
      expect(authChat.status).toBe(201);
    });
  });

  it('verifies LiveKit webhook signatures and processes events idempotently', async () => {
    const { meetingId } = seedMeeting();
    process.env.LIVEKIT_URL = 'wss://example.livekit.cloud';
    process.env.LIVEKIT_API_KEY = 'devkey';
    process.env.LIVEKIT_API_SECRET = 'secret_key_for_testing_livekit_tokens_32chars';

    const payload = JSON.stringify({
      id: 'evt_unique_101',
      event: 'room_finished',
      createdAt: Math.floor(Date.now() / 1000),
      room: { name: meetingId },
    });
    const sha256 = crypto.createHash('sha256').update(payload).digest('base64');
    const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET);
    at.sha256 = sha256;
    const authToken = await at.toJwt();

    await withServer(async (base) => {
      // Invalid signature rejected
      const badSig = await fetch(`${base}/api/webhooks/livekit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/webhook+json',
          Authorization: 'Bearer invalid.jwt.sig',
        },
        body: payload,
      });
      expect(badSig.status).toBe(401);

      // Valid signed webhook accepted & ends room
      const goodSig = await fetch(`${base}/api/webhooks/livekit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/webhook+json',
          Authorization: authToken,
        },
        body: payload,
      });
      expect(goodSig.status).toBe(200);
      expect(getState().meetings[meetingId].status).toBe('ended');

      // Replay is deduplicated idempotently
      const replay = await fetch(`${base}/api/webhooks/livekit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/webhook+json',
          Authorization: authToken,
        },
        body: payload,
      });
      expect(replay.status).toBe(200);
      const replayJson = await replay.json();
      expect(replayJson.duplicate).toBe(true);
    });
  });
});
