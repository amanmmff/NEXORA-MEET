# NEXORA MEET — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Owner & PII Isolation**: A `users/{uid}` document contains PII (`email`) and may only be read or written by the authenticated user `uid` or a verified admin.
2. **Host Ownership Integrity**: A `meetings/{meetingId}` document can only be created with `hostUid == request.auth.uid`, `maxParticipants` in `[1, 100]`, and `createdAt == request.time`. Once `status == 'ended'`, non-admin updates are blocked (terminal state locking).
3. **Master Gate on Subcollections**: Participants and chat messages under `/meetings/{meetingId}/...` verify parent meeting existence and derive host permissions from `get(/databases/$(database)/documents/meetings/$(meetingId)).data.hostUid`.
4. **No Self-Promotion to Host or Admin**: Participants cannot set `participantRole: 'host'` unless they are the parent meeting's `hostUid`. Users cannot write to `admins/{uid}` or `adminLogs/{logId}`.
5. **Invitation Hash Confidentiality**: `meetingInvites/{inviteId}` stores only SHA-256 `tokenHash` (64+ hex chars) and is readable only by the meeting's `hostUid` or an admin — never publicly readable.
6. **Verified Admin Claims**: Admin privileges require `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` OR verified bootstrap admin email (`request.auth.token.email == 'localterabox1@gmail.com' && request.auth.token.email_verified == true`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on Meeting Create**: Authenticated User A attempts to create `meetings/m-123` with `hostUid: "userB"`.
2. **Shadow Field Injection on User Profile**: User A updates `users/userA` with an unexpected ghost key `isAdmin: true`.
3. **PII Cross-Read**: User A attempts `get` on `users/userB`.
4. **Unverified Admin Email Spoof**: Request with `email: "localterabox1@gmail.com"` and `email_verified: false` attempts to read `adminLogs`.
5. **Public Invitation Hash Read**: Non-host user attempts `get` or `list` on `meetingInvites`.
6. **Participant Role Escalation**: Non-host participant updates their `meetings/m-123/participants/p-1` document to `participantRole: "host"`.
7. **Terminal State Mutation**: Host attempts to reactivate a meeting already at `status: "ended"`.
8. **Capacity Limit Overflow**: Host attempts to create a meeting with `maxParticipants: 500` (> 100).
9. **Resource Poisoning via Oversized ID**: User attempts to write `meetings/<200-char-invalid-id>` or inject a 10KB `title`.
10. **Blanket List Scraping on History**: User A runs an unfiltered `list` query on `meetingHistory` without `where("userUid", "==", userA)`.
11. **Unauthorized Chat Injection**: Non-participant User C attempts to write to `meetings/m-123/messages/msg-1`.
12. **Client Timestamp Forgery**: User A creates a `contacts/c-1` doc with a backdated `createdAt` instead of `request.time`.
