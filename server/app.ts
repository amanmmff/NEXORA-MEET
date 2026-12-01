import express from 'express';
import { getIntegrationStatus } from './config.ts';
import { apiRateLimiter, securityHeaders } from './middleware.ts';
import { createAdminRouter } from './routes/admin.ts';
import { createMeetingsRouter } from './routes/meetings.ts';
import { createWebhooksRouter } from './routes/webhooks.ts';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeaders);

  // Raw body parser MUST run before express.json() for LiveKit webhook signature verification
  app.use('/api/webhooks/livekit', express.raw({ type: ['application/webhook+json', 'application/json'] }));

  app.use(express.json({ limit: '256kb' }));
  app.use('/api', apiRateLimiter);

  // Public integration readiness status (booleans only, zero secrets)
  app.get('/api/health/integrations', (_req, res) => {
    res.json({
      ok: true,
      service: 'NEXORA MEET',
      integrations: getIntegrationStatus(),
    });
  });

  app.use('/api/meetings', createMeetingsRouter());
  app.use('/api/webhooks', createWebhooksRouter());
  app.use('/api', createAdminRouter());

  // 404 handler for unknown /api/* paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}
