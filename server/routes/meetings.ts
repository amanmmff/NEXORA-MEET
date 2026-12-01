import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { getIntegrationStatus, isLiveKitConfigured } from '../config.ts';
import { syncFirestoreDocWithUserToken } from '../firebaseAuth.ts';
import {
  deleteLiveKitRoom,
  ensureLiveKitRoom,
  mintLiveKitParticipantToken,
  muteLiveKitParticipantAudio,
  removeLiveKitParticipant,
} from '../livekitService.ts';
import { joinRateLimiter, optionalAuth, requireAuth } from '../middleware.ts';
import {
  generateInviteSecret,
  generateOpaqueIdentity,
  generateSecureMeetingId,
  getActiveParticipantsForMeeting,
  getAllParticipantsForMeeting,
  getState,
  hashInviteSecret,
  isMeetingExpiredOrEnded,
  saveState,
  signParticipantTicket,
  verifyInviteForMeeting,
  verifyParticipantTicket,
  type ParticipantRecord,
} from '../stateStore.ts';

const MEETING_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

const createMeetingSchema = z.object({
  title: z.string().trim().min(1, 'Meeting title is required').max(120),
  maxParticipants: z.number().int().min(2).max(100).default(100),
  guestAccessEnabled: z.boolean().default(true),
  waitingRoomEnabled: z.boolean().default(true),
  expiresInMinutes: z.number().int().min(15).max(60 * 24 * 30).default(180),
  scheduledFor: z.string().datetime().optional(),
});

const joinMeetingSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  inviteSecret: z.string().trim().max(256).optional(),
});

const inviteActionSchema = z.object({
  action: z.enum(['regenerate', 'revoke']).default('regenerate'),
  inviteId: z.string().trim().max(128).optional(),
  expiresInMinutes: z.number().int().min(15).max(60 * 24 * 30).default(180),
});

const participantActionSchema = z.object({
  participantId: z.string().trim().min(1).max(128),
});

const muteSchema = z.object({
  participantId: z.string().trim().min(1).max(128),
  muted: z.boolean().default(true),
});

const settingsSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  locked: z.boolean().optional(),
  waitingRoomEnabled: z.boolean().optional(),
  guestAccessEnabled: z.boolean().optional(),
  maxParticipants: z.number().int().min(2).max(100).optional(),
});

const chatMessageSchema = z.object({
  message: z.string().trim().min(1).max(1000),
});

function validateMeetingId(id: string): boolean {
  return MEETING_ID_REGEX.test(id);
}

function getTicketFromRequest(req: Request): string | null {
  const header = req.headers['x-participant-ticket'];
  if (typeof header === 'string' && header.trim()) return header.trim();
  return null;
}

function resolveCallerParticipant(req: Request, meetingId: string): ParticipantRecord | null {
  const state = getState();
  const ticketRaw = getTicketFromRequest(req);
  if (ticketRaw) {
    const decoded = verifyParticipantTicket(ticketRaw);
    if (decoded && decoded.meetingId === meetingId) {
      const p = state.participants[decoded.participantId];
      if (p && p.meetingId === meetingId) return p;
    }
  }
  if (req.user) {
    const match = Object.values(state.participants).find(
      (p) => p.meetingId === meetingId && p.userUid === req.user?.uid && p.status !== 'left' && p.status !== 'removed'
    );
    if (match) return match;
  }
  return null;
}

// Track basic chat rate throttling per participantId
const lastMessageTimestamp = new Map<string, number>();

export function createMeetingsRouter(): Router {
  const router = Router();

  // Create meeting (Host auth required)
  router.post('/', requireAuth, async (req: Request, res: Response) => {
    const parsed = createMeetingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid meeting configuration.' });
      return;
    }

    const user = req.user!;
    const state = getState();
    const cap = Math.min(state.platformSettings.maxParticipantsCap || 100, 100);
    const maxParticipants = Math.min(parsed.data.maxParticipants, cap);

    const meetingId = generateSecureMeetingId();
    const now = new Date();
    const startBase = parsed.data.scheduledFor ? new Date(parsed.data.scheduledFor) : now;
    const expiresAt = new Date(Math.max(startBase.getTime(), now.getTime()) + parsed.data.expiresInMinutes * 60 * 1000);

    const meeting = {
      meetingId,
      hostUid: user.uid,
      hostName: user.displayName,
      title: parsed.data.title,
      status: parsed.data.scheduledFor && startBase.getTime() > now.getTime() + 60_000 ? 'scheduled' as const : 'active' as const,
      maxParticipants,
      guestAccessEnabled: parsed.data.guestAccessEnabled,
      waitingRoomEnabled: parsed.data.waitingRoomEnabled,
      locked: false,
      scheduledFor: parsed.data.scheduledFor,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    const inviteId = `inv_${crypto.randomBytes(8).toString('hex')}`;
    const inviteSecret = generateInviteSecret();
    const inviteRecord = {
      inviteId,
      meetingId,
      hostUid: user.uid,
      tokenHash: hashInviteSecret(inviteSecret),
      expiresAt: expiresAt.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    state.meetings[meetingId] = meeting;
    state.invites[inviteId] = inviteRecord;
    saveState();

    // Provision LiveKit SFU room when configured
    const lkRoom = await ensureLiveKitRoom(meetingId, maxParticipants);

    // Sync to Firestore using the host's own verified Firebase ID token
    await syncFirestoreDocWithUserToken(
      user.idToken,
      'meetings',
      meetingId,
      {
        meetingId,
        hostUid: user.uid,
        hostName: user.displayName,
        title: meeting.title,
        status: meeting.status,
        maxParticipants,
        guestAccessEnabled: meeting.guestAccessEnabled,
        waitingRoomEnabled: meeting.waitingRoomEnabled,
        locked: false,
        expiresAt: new Date(meeting.expiresAt),
        ...(meeting.scheduledFor ? { scheduledFor: new Date(meeting.scheduledFor) } : {}),
      },
      ['createdAt', 'updatedAt']
    );

    await syncFirestoreDocWithUserToken(
      user.idToken,
      'meetingInvites',
      inviteId,
      {
        meetingId,
        hostUid: user.uid,
        tokenHash: inviteRecord.tokenHash,
        expiresAt: new Date(inviteRecord.expiresAt),
      },
      ['createdAt', 'updatedAt']
    );

    res.status(201).json({
      meeting,
      inviteId,
      inviteSecret,
      invitePath: `/meet/${meetingId}?invite=${encodeURIComponent(inviteSecret)}`,
      livekitRoomProvisioned: lkRoom.created,
      livekitConfigured: isLiveKitConfigured(),
    });
  });

  // Get safe public meeting details + invite status
  router.get('/:id', optionalAuth, (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    if (!validateMeetingId(meetingId)) {
      res.status(400).json({ error: 'Invalid meeting ID format.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }

    const closedCheck = isMeetingExpiredOrEnded(meeting);
    if (closedCheck.closed && meeting.status !== 'ended' && closedCheck.reason === 'expired') {
      meeting.status = 'expired';
      meeting.updatedAt = new Date().toISOString();
      saveState();
    }

    const inviteParam =
      (typeof req.query.invite === 'string' && req.query.invite) ||
      (typeof req.headers['x-invite-secret'] === 'string' && req.headers['x-invite-secret']) ||
      '';

    const inviteValidation = inviteParam ? verifyInviteForMeeting(meetingId, inviteParam) : null;
    const activeCount = getActiveParticipantsForMeeting(meetingId).length;
    const isHost = Boolean(req.user && req.user.uid === meeting.hostUid);
    const invitesForMeeting = isHost
      ? Object.values(state.invites)
          .filter((inv) => inv.meetingId === meetingId)
          .map((inv) => ({
            inviteId: inv.inviteId,
            expiresAt: inv.expiresAt,
            revokedAt: inv.revokedAt || null,
            createdAt: inv.createdAt,
          }))
      : undefined;

    res.json({
      meeting: {
        meetingId: meeting.meetingId,
        title: meeting.title,
        hostName: meeting.hostName,
        status: meeting.status,
        maxParticipants: meeting.maxParticipants,
        guestAccessEnabled: meeting.guestAccessEnabled,
        waitingRoomEnabled: meeting.waitingRoomEnabled,
        locked: meeting.locked,
        scheduledFor: meeting.scheduledFor || null,
        expiresAt: meeting.expiresAt,
        endedAt: meeting.endedAt || null,
        activeParticipantsCount: activeCount,
      },
      isHost,
      inviteStatus: inviteValidation
        ? {
            provided: true,
            valid: inviteValidation.valid,
            reason: inviteValidation.reason || null,
          }
        : { provided: false, valid: false, reason: 'missing' },
      invites: invitesForMeeting,
      integrationStatus: getIntegrationStatus(),
    });
  });

  // Host: regenerate or revoke invitation secrets
  router.post('/:id/invite', requireAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    if (!validateMeetingId(meetingId)) {
      res.status(400).json({ error: 'Invalid meeting ID.' });
      return;
    }

    const parsed = inviteActionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid invite action payload.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.hostUid !== req.user!.uid && !req.user!.isAdmin) {
      res.status(403).json({ error: 'Only the meeting host can manage invitations.' });
      return;
    }

    const now = new Date();
    if (parsed.data.action === 'revoke') {
      let revokedCount = 0;
      for (const inv of Object.values(state.invites)) {
        if (inv.meetingId === meetingId && !inv.revokedAt) {
          if (!parsed.data.inviteId || inv.inviteId === parsed.data.inviteId) {
            inv.revokedAt = now.toISOString();
            inv.updatedAt = now.toISOString();
            revokedCount += 1;
          }
        }
      }
      saveState();
      res.json({ revoked: true, revokedCount });
      return;
    }

    // Revoke previous active invites before issuing a new secret
    for (const inv of Object.values(state.invites)) {
      if (inv.meetingId === meetingId && !inv.revokedAt) {
        inv.revokedAt = now.toISOString();
        inv.updatedAt = now.toISOString();
      }
    }

    const inviteId = `inv_${crypto.randomBytes(8).toString('hex')}`;
    const inviteSecret = generateInviteSecret();
    const expiresAt = new Date(
      Math.min(
        new Date(meeting.expiresAt).getTime(),
        now.getTime() + parsed.data.expiresInMinutes * 60 * 1000
      )
    );
    const finalExpiry = expiresAt.getTime() > now.getTime() ? expiresAt : new Date(now.getTime() + 60 * 60 * 1000);

    const inviteRecord = {
      inviteId,
      meetingId,
      hostUid: req.user!.uid,
      tokenHash: hashInviteSecret(inviteSecret),
      expiresAt: finalExpiry.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    state.invites[inviteId] = inviteRecord;
    saveState();

    await syncFirestoreDocWithUserToken(
      req.user!.idToken,
      'meetingInvites',
      inviteId,
      {
        meetingId,
        hostUid: req.user!.uid,
        tokenHash: inviteRecord.tokenHash,
        expiresAt: new Date(inviteRecord.expiresAt),
      },
      ['createdAt', 'updatedAt']
    );

    res.status(201).json({
      inviteId,
      inviteSecret,
      invitePath: `/meet/${meetingId}?invite=${encodeURIComponent(inviteSecret)}`,
      expiresAt: inviteRecord.expiresAt,
    });
  });

  // Join meeting request (Host, Registered User, or Guest with valid invite)
  router.post('/:id/join', joinRateLimiter, optionalAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    if (!validateMeetingId(meetingId)) {
      res.status(400).json({ error: 'Invalid meeting ID.' });
      return;
    }

    const parsed = joinMeetingSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid join request.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }

    const closedCheck = isMeetingExpiredOrEnded(meeting);
    if (closedCheck.closed) {
      res.status(410).json({
        error: closedCheck.reason === 'ended' ? 'This meeting has already ended.' : 'This meeting has expired.',
        code: closedCheck.reason === 'ended' ? 'MEETING_ENDED' : 'MEETING_EXPIRED',
      });
      return;
    }

    const isHost = Boolean(req.user && req.user.uid === meeting.hostUid);
    if (meeting.locked && !isHost) {
      res.status(423).json({ error: 'This meeting has been locked by the host.', code: 'MEETING_LOCKED' });
      return;
    }

    // Validate guest invite if unauthenticated
    if (!req.user) {
      if (!meeting.guestAccessEnabled) {
        res.status(403).json({
          error: 'Guest access is disabled for this meeting. Please sign in to join.',
          code: 'GUEST_DISABLED',
        });
        return;
      }
      const inviteCheck = verifyInviteForMeeting(meetingId, parsed.data.inviteSecret || '');
      if (!inviteCheck.valid) {
        const msgMap: Record<string, string> = {
          missing: 'A valid invitation link is required to join as a guest.',
          invalid: 'This invitation link is invalid.',
          revoked: 'This invitation link has been revoked by the host.',
          expired: 'This invitation link has expired.',
        };
        res.status(403).json({
          error: msgMap[inviteCheck.reason || 'invalid'],
          code: `INVITE_${(inviteCheck.reason || 'invalid').toUpperCase()}`,
        });
        return;
      }
      if (!parsed.data.displayName) {
        res.status(400).json({ error: 'Please enter your display name to join.' });
        return;
      }
    }

    const activeParticipants = getActiveParticipantsForMeeting(meetingId);
    const existingForUser = req.user
      ? Object.values(state.participants).find(
          (p) =>
            p.meetingId === meetingId &&
            p.userUid === req.user?.uid &&
            p.status !== 'removed' &&
            p.status !== 'rejected'
        )
      : undefined;

    if (!existingForUser && !isHost && activeParticipants.length >= meeting.maxParticipants) {
      res.status(409).json({
        error: `This meeting has reached its maximum capacity of ${meeting.maxParticipants} participants.`,
        code: 'CAPACITY_REACHED',
      });
      return;
    }

    const now = new Date().toISOString();

    if (existingForUser) {
      if (isHost) {
        existingForUser.status = 'admitted';
        existingForUser.participantRole = 'host';
      } else if (existingForUser.status === 'left') {
        existingForUser.status = meeting.waitingRoomEnabled ? 'waiting' : 'admitted';
      }
      if (parsed.data.displayName) existingForUser.displayName = parsed.data.displayName;
      existingForUser.updatedAt = now;
      if (existingForUser.status === 'admitted' && !existingForUser.joinedAt) {
        existingForUser.joinedAt = now;
      }
      saveState();

      const ticket = signParticipantTicket({
        meetingId,
        participantId: existingForUser.participantId,
        identity: existingForUser.identity,
        displayName: existingForUser.displayName,
        role: existingForUser.participantRole,
        userUid: existingForUser.userUid,
      });

      res.json({
        participant: {
          participantId: existingForUser.participantId,
          identity: existingForUser.identity,
          displayName: existingForUser.displayName,
          role: existingForUser.participantRole,
          status: existingForUser.status,
        },
        participantTicket: ticket,
        waitingRoom: existingForUser.status === 'waiting',
      });
      return;
    }

    // Backend strictly assigns role — never trust client-provided role
    const role = isHost ? 'host' : req.user ? 'participant' : 'guest';
    const initialStatus = isHost || !meeting.waitingRoomEnabled ? 'admitted' : 'waiting';
    const participantId = req.user ? req.user.uid : `p_${crypto.randomBytes(8).toString('hex')}`;
    const identity = generateOpaqueIdentity(role);
    const displayName = parsed.data.displayName || req.user?.displayName || 'Guest';

    if (meeting.status === 'scheduled' && isHost) {
      meeting.status = 'active';
      meeting.updatedAt = now;
    }

    const record: ParticipantRecord = {
      participantId,
      meetingId,
      identity,
      displayName,
      userUid: req.user?.uid,
      participantRole: role,
      status: initialStatus,
      joinedAt: initialStatus === 'admitted' ? now : undefined,
      createdAt: now,
      updatedAt: now,
    };

    state.participants[participantId] = record;
    saveState();

    if (req.user) {
      await syncFirestoreDocWithUserToken(
        req.user.idToken,
        `meetings/${meetingId}/participants`,
        participantId,
        {
          identity,
          displayName,
          userUid: req.user.uid,
          hostUid: meeting.hostUid,
          participantRole: role,
          status: initialStatus,
          ...(record.joinedAt ? { joinedAt: new Date(record.joinedAt) } : {}),
        },
        ['createdAt', 'updatedAt']
      );
    }

    const ticket = signParticipantTicket({
      meetingId,
      participantId,
      identity,
      displayName,
      role,
      userUid: req.user?.uid,
    });

    res.status(201).json({
      participant: {
        participantId,
        identity,
        displayName,
        role,
        status: initialStatus,
      },
      participantTicket: ticket,
      waitingRoom: initialStatus === 'waiting',
    });
  });

  // Poll waiting room status
  router.get('/:id/join-status', optionalAuth, (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    const participant = resolveCallerParticipant(req, meetingId);
    if (!participant) {
      res.status(401).json({ error: 'Participant session not found.' });
      return;
    }
    res.json({
      status: participant.status,
      meetingStatus: meeting.status,
      locked: meeting.locked,
      role: participant.participantRole,
    });
  });

  // Issue short-lived LiveKit token for admitted participant or host
  router.post('/:id/token', joinRateLimiter, optionalAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    if (!validateMeetingId(meetingId)) {
      res.status(400).json({ error: 'Invalid meeting ID.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }

    const closedCheck = isMeetingExpiredOrEnded(meeting);
    if (closedCheck.closed) {
      res.status(410).json({
        error: closedCheck.reason === 'ended' ? 'Meeting has ended.' : 'Meeting has expired.',
      });
      return;
    }

    const participant = resolveCallerParticipant(req, meetingId);
    if (!participant) {
      res.status(401).json({ error: 'Unauthorized. Join the meeting lobby first.' });
      return;
    }

    // Re-verify guest invite has not been revoked between lobby and token issuance
    if (participant.participantRole === 'guest') {
      const inviteSecret =
        (typeof req.body?.inviteSecret === 'string' && req.body.inviteSecret) ||
        (typeof req.headers['x-invite-secret'] === 'string' && req.headers['x-invite-secret']) ||
        '';
      const inviteCheck = verifyInviteForMeeting(meetingId, inviteSecret);
      if (!inviteCheck.valid) {
        res.status(403).json({
          error: 'Invitation is no longer valid.',
          code: `INVITE_${(inviteCheck.reason || 'invalid').toUpperCase()}`,
        });
        return;
      }
    }

    if (participant.status !== 'admitted') {
      res.status(403).json({
        error:
          participant.status === 'waiting'
            ? 'Waiting for host approval before entering the room.'
            : 'Access to this meeting room was denied or removed.',
        status: participant.status,
      });
      return;
    }

    const activeCount = getActiveParticipantsForMeeting(meetingId).length;
    if (activeCount > meeting.maxParticipants && participant.participantRole !== 'host') {
      res.status(409).json({ error: 'Meeting participant limit reached.' });
      return;
    }

    if (!isLiveKitConfigured()) {
      const integration = getIntegrationStatus();
      res.status(503).json({
        error: 'LiveKit SFU credentials are not configured on the server.',
        code: 'LIVEKIT_NOT_CONFIGURED',
        missingVars: integration.livekit.missingVars,
      });
      return;
    }

    await ensureLiveKitRoom(meetingId, meeting.maxParticipants);

    const tokenResult = await mintLiveKitParticipantToken({
      meetingId,
      identity: participant.identity,
      displayName: participant.displayName,
      canPublish: true,
      role: participant.participantRole,
    });

    res.json({
      token: tokenResult.token,
      url: tokenResult.url,
      identity: participant.identity,
      role: participant.participantRole,
      roomName: meetingId,
      expiresAt: tokenResult.expiresAt,
    });
  });

  // Get participant roster & waiting queue
  router.get('/:id/participants', optionalAuth, (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }

    const isHost = Boolean(req.user && (req.user.uid === meeting.hostUid || req.user.isAdmin));
    const caller = resolveCallerParticipant(req, meetingId);
    if (!isHost && (!caller || caller.status !== 'admitted')) {
      res.status(403).json({ error: 'Only admitted participants or the host may view the roster.' });
      return;
    }

    const all = getAllParticipantsForMeeting(meetingId);
    const admitted = all
      .filter((p) => p.status === 'admitted')
      .map((p) => ({
        participantId: p.participantId,
        identity: p.identity,
        displayName: p.displayName,
        role: p.participantRole,
        joinedAt: p.joinedAt || p.createdAt,
      }));

    const waiting = isHost
      ? all
          .filter((p) => p.status === 'waiting')
          .map((p) => ({
            participantId: p.participantId,
            identity: p.identity,
            displayName: p.displayName,
            role: p.participantRole,
            requestedAt: p.createdAt,
          }))
      : [];

    res.json({ admitted, waiting });
  });

  // Host moderation: Admit waiting participant
  router.post('/:id/admit', requireAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const parsed = participantActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid participantId.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.hostUid !== req.user!.uid && !req.user!.isAdmin) {
      res.status(403).json({ error: 'Only the host can admit participants.' });
      return;
    }

    const target = state.participants[parsed.data.participantId];
    if (!target || target.meetingId !== meetingId) {
      res.status(404).json({ error: 'Participant not found in this meeting.' });
      return;
    }

    if (getActiveParticipantsForMeeting(meetingId).length >= meeting.maxParticipants) {
      res.status(409).json({ error: 'Meeting capacity reached.' });
      return;
    }

    const now = new Date().toISOString();
    target.status = 'admitted';
    target.joinedAt = target.joinedAt || now;
    target.updatedAt = now;
    saveState();

    res.json({ admitted: true, participantId: target.participantId });
  });

  // Host moderation: Reject waiting participant
  router.post('/:id/reject', requireAuth, (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const parsed = participantActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid participantId.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.hostUid !== req.user!.uid && !req.user!.isAdmin) {
      res.status(403).json({ error: 'Only the host can reject participants.' });
      return;
    }

    const target = state.participants[parsed.data.participantId];
    if (!target || target.meetingId !== meetingId) {
      res.status(404).json({ error: 'Participant not found.' });
      return;
    }

    target.status = 'rejected';
    target.updatedAt = new Date().toISOString();
    saveState();

    res.json({ rejected: true, participantId: target.participantId });
  });

  // Host moderation: Remove participant from LiveKit & meeting
  router.post('/:id/remove', requireAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const parsed = participantActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid participantId.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.hostUid !== req.user!.uid && !req.user!.isAdmin) {
      res.status(403).json({ error: 'Only the host can remove participants.' });
      return;
    }

    const target = state.participants[parsed.data.participantId];
    if (!target || target.meetingId !== meetingId) {
      res.status(404).json({ error: 'Participant not found.' });
      return;
    }
    if (target.participantRole === 'host') {
      res.status(400).json({ error: 'Host cannot be removed.' });
      return;
    }

    const now = new Date().toISOString();
    target.status = 'removed';
    target.leftAt = now;
    target.updatedAt = now;
    saveState();

    await removeLiveKitParticipant(meetingId, target.identity);
    res.json({ removed: true, participantId: target.participantId });
  });

  // Host moderation: Mute participant audio track via LiveKit Server SDK
  router.post('/:id/mute', requireAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const parsed = muteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid mute payload.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.hostUid !== req.user!.uid && !req.user!.isAdmin) {
      res.status(403).json({ error: 'Only the host can mute participants.' });
      return;
    }

    const target = state.participants[parsed.data.participantId];
    if (!target || target.meetingId !== meetingId) {
      res.status(404).json({ error: 'Participant not found.' });
      return;
    }

    const mutedTracks = await muteLiveKitParticipantAudio(meetingId, target.identity, parsed.data.muted);
    res.json({ muted: parsed.data.muted, mutedTracks });
  });

  // Host moderation: Update meeting settings (lock, waiting room, guest access, title)
  router.patch('/:id/settings', requireAuth, (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid meeting settings.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.hostUid !== req.user!.uid && !req.user!.isAdmin) {
      res.status(403).json({ error: 'Only the host can update meeting settings.' });
      return;
    }
    if (meeting.status === 'ended') {
      res.status(409).json({ error: 'Ended meetings cannot be modified.' });
      return;
    }

    if (parsed.data.title !== undefined) meeting.title = parsed.data.title;
    if (parsed.data.locked !== undefined) meeting.locked = parsed.data.locked;
    if (parsed.data.waitingRoomEnabled !== undefined) meeting.waitingRoomEnabled = parsed.data.waitingRoomEnabled;
    if (parsed.data.guestAccessEnabled !== undefined) meeting.guestAccessEnabled = parsed.data.guestAccessEnabled;
    if (parsed.data.maxParticipants !== undefined) {
      const cap = Math.min(state.platformSettings.maxParticipantsCap || 100, 100);
      meeting.maxParticipants = Math.min(parsed.data.maxParticipants, cap);
    }
    meeting.updatedAt = new Date().toISOString();
    saveState();

    res.json({ meeting });
  });

  // Host moderation: End meeting for all
  router.post('/:id/end', requireAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.hostUid !== req.user!.uid && !req.user!.isAdmin) {
      res.status(403).json({ error: 'Only the host can end the meeting.' });
      return;
    }

    const now = new Date().toISOString();
    meeting.status = 'ended';
    meeting.endedAt = now;
    meeting.updatedAt = now;

    for (const p of Object.values(state.participants)) {
      if (p.meetingId === meetingId && (p.status === 'admitted' || p.status === 'waiting')) {
        p.status = 'left';
        p.leftAt = now;
        p.updatedAt = now;
      }
    }
    saveState();

    await deleteLiveKitRoom(meetingId);

    await syncFirestoreDocWithUserToken(
      req.user!.idToken,
      'meetings',
      meetingId,
      {
        meetingId,
        hostUid: meeting.hostUid,
        hostName: meeting.hostName,
        title: meeting.title,
        status: 'ended',
        maxParticipants: meeting.maxParticipants,
        guestAccessEnabled: meeting.guestAccessEnabled,
        waitingRoomEnabled: meeting.waitingRoomEnabled,
        locked: meeting.locked,
        expiresAt: new Date(meeting.expiresAt),
        endedAt: new Date(now),
      },
      ['updatedAt']
    );

    res.json({ ended: true, endedAt: now });
  });

  // Participant voluntary leave
  router.post('/:id/leave', optionalAuth, (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const caller = resolveCallerParticipant(req, meetingId);
    if (!caller) {
      res.json({ left: true });
      return;
    }
    const now = new Date().toISOString();
    caller.status = 'left';
    caller.leftAt = now;
    caller.updatedAt = now;
    saveState();
    res.json({ left: true });
  });

  // Chat messages (authorized admitted participants + host)
  router.get('/:id/messages', optionalAuth, (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }

    const isHost = Boolean(req.user && req.user.uid === meeting.hostUid);
    const caller = resolveCallerParticipant(req, meetingId);
    if (!isHost && (!caller || caller.status !== 'admitted')) {
      res.status(403).json({ error: 'Only admitted participants can access meeting chat.' });
      return;
    }

    const list = state.messages[meetingId] || [];
    const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 200);
    const slice = list.slice(-limit);
    res.json({ messages: slice, total: list.length });
  });

  router.post('/:id/messages', optionalAuth, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const parsed = chatMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message must be between 1 and 1000 characters.' });
      return;
    }

    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }
    if (meeting.status === 'ended') {
      res.status(409).json({ error: 'Cannot send messages to an ended meeting.' });
      return;
    }

    const isHost = Boolean(req.user && req.user.uid === meeting.hostUid);
    const caller = resolveCallerParticipant(req, meetingId);
    if (!isHost && (!caller || caller.status !== 'admitted')) {
      res.status(403).json({ error: 'Only admitted participants can send chat messages.' });
      return;
    }

    const senderKey = caller?.participantId || req.user!.uid;
    const nowMs = Date.now();
    const lastMs = lastMessageTimestamp.get(senderKey) || 0;
    if (nowMs - lastMs < 600) {
      res.status(429).json({ error: 'You are sending messages too quickly.' });
      return;
    }
    lastMessageTimestamp.set(senderKey, nowMs);

    const messageId = `msg_${crypto.randomBytes(8).toString('hex')}`;
    const record = {
      messageId,
      meetingId,
      senderId: caller?.identity || req.user!.uid,
      senderName: caller?.displayName || req.user!.displayName,
      message: parsed.data.message,
      createdAt: new Date(nowMs).toISOString(),
    };

    if (!state.messages[meetingId]) state.messages[meetingId] = [];
    state.messages[meetingId].push(record);
    if (state.messages[meetingId].length > 500) {
      state.messages[meetingId] = state.messages[meetingId].slice(-500);
    }
    saveState();

    if (req.user) {
      await syncFirestoreDocWithUserToken(
        req.user.idToken,
        `meetings/${meetingId}/messages`,
        messageId,
        {
          senderId: req.user.uid,
          senderName: record.senderName,
          hostUid: meeting.hostUid,
          message: record.message,
        },
        ['createdAt']
      );
    }

    res.status(201).json({ message: record });
  });

  return router;
}
