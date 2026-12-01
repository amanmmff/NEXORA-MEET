# Testing Guide — NEXORA MEET

## 1. Automated Verification
Run all unit, API, security, and Firestore rules static tests:
```bash
npm test
npm run lint
npm run lint:rules
```

## 2. Manual & End-to-End Test Matrix
1. **Authentication**: Email signup + verification banner, email login, Google Sign-In popup, password reset, protected dashboard redirect.
2. **Meeting Creation & Invites**: Create instant/scheduled room -> verify shareable `/meet/:id?invite=...` link -> revoke/regenerate invite -> verify old link returns `INVITE_REVOKED`.
3. **Guest & Waiting Room Flow**: Open invite in incognito window -> allow/deny camera & mic in `PreJoinLobby` -> submit join -> wait in `WaitingRoomView` -> host admits/rejects in Participants drawer -> verify LiveKit token issuance.
4. **Media & Screen Share**: Toggle mic, camera, mobile facingMode switch, share screen (window/tab/monitor), stop via browser UI.
5. **Chat & Moderation**: Send persistent messages as host and admitted guest -> mute participant -> remove participant -> lock room -> end meeting for all.
6. **Staged Load Testing**: Test with 2, 10, 25, 50, and 100 participants using LiveKit load testing tools (`lk room join` / LiveKit CLI load-test) while verifying 3x3 pagination and visible-tile subscription bandwidth on target hardware.
