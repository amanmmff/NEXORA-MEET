# Firebase Setup Guide — NEXORA MEET

## 1. Configuration File
Firebase client initialization reads `firebase-applet-config.json` (or optional `VITE_FIREBASE_*` overrides) and binds Firestore strictly to `firebaseConfig.firestoreDatabaseId`.

## 2. Authentication Providers
Google Sign-In is enabled during provisioning. To enable Email/Password signup, login, email verification, and password reset:
1. Open the [Firebase Console](https://console.firebase.google.com/) and select your project.
2. Navigate to **Authentication -> Sign-in method**.
3. Enable **Email/Password** and click **Save**.
4. Confirm your app's preview and production domains appear under **Authentication -> Settings -> Authorized domains**.

## 3. Firestore Security Rules & Indexes
- Security rules live in `firestore.rules` and are validated with `@firebase/eslint-plugin-security-rules` (`npm run lint:rules`).
- Composite indexes for meeting queries, history, contacts, and audit logs live in `firestore.indexes.json`.
- Schema blueprint is documented in `firebase-blueprint.json`.

## 4. Admin Role Setup
- The project bootstrap administrator email is configured with verified email enforcement (`email_verified == true`) and server-side checks.
- Additional administrators can be added by creating a document at `admins/{uid}` or assigning custom claim `{ admin: true }` via Firebase Admin SDK on a user-owned project.
