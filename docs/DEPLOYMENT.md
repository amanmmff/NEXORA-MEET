# Deployment Guide — NEXORA MEET

## Production Architecture
- **Web + Backend**: Cloud Run / Node.js 22+ serving the built Vite SPA (`dist/`) and Express `/api/*` endpoints on port `3000` (`npm run build` followed by `npm start`).
- **Database & Rules**: Cloud Firestore (`firestore.rules`, `firestore.indexes.json`).
- **Media Plane**: LiveKit Cloud SFU.

## Pre-Deployment Checklist
1. Set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `APP_URL` in your production secret manager.
2. Optionally set `NEXORA_SESSION_SECRET` (64-char hex) for persistent multi-instance guest ticket verification.
3. Deploy Firestore rules (`firebase deploy --only firestore:rules,firestore:indexes`).
4. Configure LiveKit Cloud Webhook pointing to `https://<your-production-domain>/api/webhooks/livekit`.
5. Run `npm run lint`, `npm run lint:rules`, `npm test`, and `npm run build` before rollout.
