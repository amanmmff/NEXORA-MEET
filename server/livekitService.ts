import { AccessToken, RoomServiceClient, TrackType, WebhookReceiver } from 'livekit-server-sdk';
import { getServerConfig, isLiveKitConfigured } from './config.ts';

function getRoomServiceClient(): RoomServiceClient {
  const cfg = getServerConfig();
  if (!isLiveKitConfigured()) {
    throw new Error('LiveKit credentials are not configured on the server.');
  }
  const httpUrl = cfg.livekitUrl.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://');
  return new RoomServiceClient(httpUrl, cfg.livekitApiKey, cfg.livekitApiSecret);
}

export async function ensureLiveKitRoom(meetingId: string, maxParticipants: number): Promise<{ created: boolean; skipped?: boolean; error?: string }> {
  if (!isLiveKitConfigured()) {
    return { created: false, skipped: true };
  }
  try {
    const client = getRoomServiceClient();
    await client.createRoom({
      name: meetingId,
      maxParticipants: Math.min(Math.max(maxParticipants, 1), 100),
      emptyTimeout: 600,
    });
    return { created: true };
  } catch (err) {
    return {
      created: false,
      error: err instanceof Error ? err.message : 'Failed to provision LiveKit room',
    };
  }
}

export interface MintTokenParams {
  meetingId: string;
  identity: string;
  displayName: string;
  canPublish: boolean;
  role: 'host' | 'participant' | 'guest';
}

export async function mintLiveKitParticipantToken(params: MintTokenParams): Promise<{
  token: string;
  url: string;
  expiresAt: string;
}> {
  const cfg = getServerConfig();
  if (!isLiveKitConfigured()) {
    throw new Error('LIVEKIT_NOT_CONFIGURED');
  }

  const ttlSeconds = 15 * 60;
  const at = new AccessToken(cfg.livekitApiKey, cfg.livekitApiSecret, {
    identity: params.identity,
    name: params.displayName,
    ttl: ttlSeconds,
    metadata: JSON.stringify({ role: params.role }),
  });

  at.addGrant({
    roomJoin: true,
    room: params.meetingId,
    canPublish: params.canPublish,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: false, // Host moderation is enforced solely via backend API routes
  });

  const token = await at.toJwt();
  return {
    token,
    url: cfg.livekitUrl,
    expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
  };
}

export async function removeLiveKitParticipant(meetingId: string, identity: string): Promise<void> {
  if (!isLiveKitConfigured()) return;
  const client = getRoomServiceClient();
  try {
    await client.removeParticipant(meetingId, identity);
  } catch {
    // Participant may already have disconnected from LiveKit SFU
  }
}

export async function muteLiveKitParticipantAudio(meetingId: string, identity: string, muted: boolean): Promise<number> {
  if (!isLiveKitConfigured()) return 0;
  const client = getRoomServiceClient();
  let mutedCount = 0;
  try {
    const participant = await client.getParticipant(meetingId, identity);
    for (const track of participant.tracks || []) {
      if (track.type === TrackType.AUDIO) {
        await client.mutePublishedTrack(meetingId, identity, track.sid, muted);
        mutedCount += 1;
      }
    }
  } catch {
    // Ignore if participant is not currently connected in SFU
  }
  return mutedCount;
}

export async function deleteLiveKitRoom(meetingId: string): Promise<void> {
  if (!isLiveKitConfigured()) return;
  const client = getRoomServiceClient();
  try {
    await client.deleteRoom(meetingId);
  } catch {
    // Room may already be closed
  }
}

export async function verifyAndReceiveLiveKitWebhook(rawBody: string, authHeader: string) {
  const cfg = getServerConfig();
  if (!cfg.livekitApiKey || !cfg.livekitApiSecret) {
    throw new Error('LIVEKIT_NOT_CONFIGURED');
  }
  const receiver = new WebhookReceiver(cfg.livekitApiKey, cfg.livekitApiSecret);
  return receiver.receive(rawBody, authHeader);
}
