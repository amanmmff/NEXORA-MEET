# NEXORA MEET

**Connect. Meet. Collaborate.**

NEXORA MEET is a full-stack, real-time video conferencing web application built for United States working professionals, freelancers, businesses, educators, and distributed teams.

## Architecture
- **Frontend**: React, TypeScript, Tailwind CSS, Vite, React Router, Lucide React, LiveKit Client SDK, LiveKit React Components, Firebase Web SDK.
- **Backend**: Node.js, Express, TypeScript, Zod validation, Firebase Admin ID Token verification, LiveKit Server SDK (`AccessToken`, `RoomServiceClient`, `WebhookReceiver`).
- **Media Plane**: LiveKit Cloud SFU with simulcast, adaptive streaming, dynamic visible-tile subscriptions, managed STUN/TURN, and TURN over TLS.
- **Database & Auth**: Firebase Authentication (Google Sign-In + Email/Password + Email Verification + Password Reset) and Cloud Firestore with hardened security rules.
- **Privacy Guarantee**: Strict zero-recording architecture. Audio, video, and screen shares are never recorded or archived.

## Quick Start
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment secrets (never put `LIVEKIT_API_SECRET` or `LIVEKIT_API_KEY` into `VITE_*` variables):
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
3. Start development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production and start:
   ```bash
   npm run build
   npm start
   ```

## Guides & Documentation
- [Firebase Setup Guide](docs/FIREBASE_SETUP.md)
- [LiveKit Setup Guide](docs/LIVEKIT_SETUP.md)
- [TURN & Network Connectivity](docs/TURN_DOCUMENTATION.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Security Checklist](docs/SECURITY_CHECKLIST.md)
- [Testing Guide](docs/TESTING.md)
