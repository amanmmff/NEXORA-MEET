import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { deleteLiveKitRoom } from '../livekitService.ts';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware.ts';
import { appendAdminLog, getActiveParticipantsForMeeting, getState, saveState } from '../stateStore.ts';

const reportSchema = z.object({
  meetingId: z.string().trim().min(4).max(64),
  reason: z.string().trim().min(2).max(120),
  details: z.string().trim().max(1000).optional(),
});

const reportStatusSchema = z.object({
  status: z.enum(['open', 'reviewed', 'dismissed']),
});

const platformSettingsSchema = z.object({
  maxParticipantsCap: z.number().int().min(2).max(100).optional(),
  defaultWaitingRoom: z.boolean().optional(),
  defaultGuestAccess: z.boolean().optional(),
  maintenanceNotice: z.string().trim().max(300).optional(),
});

const contactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(160),
  company: z.string().trim().max(80).optional(),
  message: z.string().trim().min(5).max(2000),
});

export function createAdminRouter(): Router {
  const router = Router();

  // Public contact inquiry endpoint
  router.post('/contact', (req: Request, res: Response) => {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contact inquiry.' });
      return;
    }
    const state = getState();
    const record = {
      id: `cnt_${crypto.randomBytes(6).toString('hex')}`,
      name: parsed.data.name,
      email: parsed.data.email,
      company: parsed.data.company,
      message: parsed.data.message,
      createdAt: new Date().toISOString(),
    };
    state.contactSubmissions.unshift(record);
    if (state.contactSubmissions.length > 200) state.contactSubmissions.length = 200;
    saveState();
    res.status(201).json({ submitted: true, id: record.id });
  });

  // Submit abuse report (signed-in user or participant)
  router.post('/reports', optionalAuth, (req: Request, res: Response) => {
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid abuse report.' });
      return;
    }
    const state = getState();
    const now = new Date().toISOString();
    const report = {
      reportId: `rep_${crypto.randomBytes(6).toString('hex')}`,
      meetingId: parsed.data.meetingId,
      reporterUid: req.user?.uid || 'guest_participant',
      reason: parsed.data.reason,
      details: parsed.data.details,
      status: 'open' as const,
      createdAt: now,
      updatedAt: now,
    };
    state.abuseReports.unshift(report);
    saveState();
    res.status(201).json({ report });
  });

  // Admin: Overview statistics
  router.get('/admin/overview', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    const state = getState();
    const meetings = Object.values(state.meetings);
    const activeMeetings = meetings.filter((m) => m.status === 'active');
    const openReports = state.abuseReports.filter((r) => r.status === 'open');
    const activeParticipantsTotal = activeMeetings.reduce(
      (sum, m) => sum + getActiveParticipantsForMeeting(m.meetingId).length,
      0
    );

    res.json({
      stats: {
        registeredUsersCount: Object.keys(state.knownUsers).length,
        totalMeetingsCount: meetings.length,
        activeMeetingsCount: activeMeetings.length,
        activeParticipantsCount: activeParticipantsTotal,
        openReportsCount: openReports.length,
        auditLogsCount: state.adminLogs.length,
      },
      platformSettings: state.platformSettings,
    });
  });

  // Admin: User directory
  router.get('/admin/users', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    const state = getState();
    const users = Object.values(state.knownUsers).sort((a, b) =>
      b.lastSeenAt.localeCompare(a.lastSeenAt)
    );
    res.json({ users });
  });

  // Admin: All meetings
  router.get('/admin/meetings', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    const state = getState();
    const meetings = Object.values(state.meetings)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => ({
        ...m,
        activeParticipantsCount: getActiveParticipantsForMeeting(m.meetingId).length,
      }));
    res.json({ meetings });
  });

  // Admin: Terminate meeting
  router.post('/admin/meetings/:id/end', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    const meetingId = String(req.params.id || '');
    const state = getState();
    const meeting = state.meetings[meetingId];
    if (!meeting) {
      res.status(404).json({ error: 'Meeting not found.' });
      return;
    }

    const now = new Date().toISOString();
    meeting.status = 'ended';
    meeting.endedAt = now;
    meeting.updatedAt = now;
    saveState();

    await deleteLiveKitRoom(meetingId);
    appendAdminLog(req.user!.uid, 'END_MEETING', meetingId, `Terminated meeting "${meeting.title}"`);
    res.json({ ended: true });
  });

  // Admin: Abuse reports
  router.get('/admin/reports', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    const state = getState();
    res.json({ reports: state.abuseReports });
  });

  router.patch('/admin/reports/:id', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const reportId = String(req.params.id || '');
    const parsed = reportStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const state = getState();
    const report = state.abuseReports.find((r) => r.reportId === reportId);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    report.status = parsed.data.status;
    report.updatedAt = new Date().toISOString();
    saveState();
    appendAdminLog(req.user!.uid, 'UPDATE_ABUSE_REPORT', reportId, `Status -> ${parsed.data.status}`);
    res.json({ report });
  });

  // Admin: Platform settings
  router.patch('/admin/settings', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const parsed = platformSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid platform settings.' });
      return;
    }
    const state = getState();
    state.platformSettings = {
      ...state.platformSettings,
      ...parsed.data,
      updatedBy: req.user!.uid,
      updatedAt: new Date().toISOString(),
    };
    saveState();
    appendAdminLog(req.user!.uid, 'UPDATE_PLATFORM_SETTINGS', 'global', JSON.stringify(parsed.data));
    res.json({ platformSettings: state.platformSettings });
  });

  // Admin: Security audit logs
  router.get('/admin/logs', requireAuth, requireAdmin, (_req: Request, res: Response) => {
    const state = getState();
    res.json({ logs: state.adminLogs });
  });

  return router;
}
