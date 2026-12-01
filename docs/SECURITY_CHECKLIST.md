# Security Checklist — NEXORA MEET

- [x] **No Server Secrets in Client Bundle**: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `NEXORA_SESSION_SECRET` stay strictly server-side (`process.env`), never in `VITE_*` variables.
- [x] **Opaque LiveKit Identities**: Participant tokens use opaque IDs (`hst_...`, `usr_...`, `gst_...`) with zero email addresses or PII.
- [x] **Hashed Invitations**: Only SHA-256 `tokenHash` values are stored for guest links; plaintext secrets are never persisted.
- [x] **Backend-Enforced Moderation**: Waiting room admission, rejection, participant mute/removal, room locking, and meeting termination validate host/admin identity on the server.
- [x] **Signed Webhooks**: `/api/webhooks/livekit` parses raw body and verifies signatures via `WebhookReceiver`, processing events idempotently.
- [x] **Hardened Firestore Rules**: Default-deny catch-all, Master Gate subcollection checks, strict `hasOnly()` key validation, PII isolation on `users/{uid}`, no `get()` inside `allow list`, verified email check on bootstrapped admin.
- [x] **Rate Limiting & Validation**: `express-rate-limit` and Zod schemas guard API inputs.
- [x] **Zero Recording**: No audio/video recording, silent capture, or media archiving endpoints exist.
