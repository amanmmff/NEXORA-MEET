import { Router, type Request, type Response } from 'express';
import { verifyAndReceiveLiveKitWebhook } from '../livekitService.ts';
import { getState, saveState } from '../stateStore.ts';

export function createWebhooksRouter(): Router {
  const router = Router();

  // Raw body middleware is attached in server/app.ts for this route
  router.post('/livekit', async (req: Request, res: Response) => {
    const rawAuth = req.headers.authorization || '';
    const authHeader = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth;
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf-8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body ?? {});

    try {
      const event = await verifyAndReceiveLiveKitWebhook(rawBody, authHeader);
      const state = getState();

      // Idempotent deduplication by webhook event ID
      const eventId = event.id || `${event.event}:${event.createdAt}:${event.room?.name || ''}:${event.participant?.identity || ''}`;
      if (state.processedWebhooks[eventId]) {
        res.status(200).json({ received: true, duplicate: true });
        return;
      }
      state.processedWebhooks[eventId] = Date.now();

      // Prune old processed webhook IDs (> 24h)
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      for (const [k, ts] of Object.entries(state.processedWebhooks)) {
        if (ts < cutoff) delete state.processedWebhooks[k];
      }

      const meetingId = event.room?.name;
      const meeting = meetingId ? state.meetings[meetingId] : undefined;
      const nowIso = new Date().toISOString();

      switch (event.event) {
        case 'room_started': {
          if (meeting && meeting.status === 'scheduled') {
            meeting.status = 'active';
            meeting.updatedAt = nowIso;
          }
          break;
        }
        case 'room_finished': {
          if (meeting && meeting.status !== 'ended') {
            meeting.status = 'ended';
            meeting.endedAt = nowIso;
            meeting.updatedAt = nowIso;
          }
          break;
        }
        case 'participant_joined': {
          const identity = event.participant?.identity;
          if (meetingId && identity) {
            const p = Object.values(state.participants).find(
              (item) => item.meetingId === meetingId && item.identity === identity
            );
            if (p) {
              p.status = 'admitted';
              p.joinedAt = p.joinedAt || nowIso;
              p.updatedAt = nowIso;
            }
          }
          break;
        }
        case 'participant_left': {
          const identity = event.participant?.identity;
          if (meetingId && identity) {
            const p = Object.values(state.participants).find(
              (item) => item.meetingId === meetingId && item.identity === identity
            );
            if (p && p.status === 'admitted') {
              p.status = 'left';
              p.leftAt = nowIso;
              p.updatedAt = nowIso;
            }
          }
          break;
        }
        default:
          break;
      }

      saveState();
      res.status(200).json({ received: true, event: event.event });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook verification failed';
      const status = msg === 'LIVEKIT_NOT_CONFIGURED' ? 503 : 401;
      res.status(status).json({ error: msg });
    }
  });

  return router;
}
