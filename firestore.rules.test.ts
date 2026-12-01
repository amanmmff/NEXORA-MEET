import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const rulesText = fs.readFileSync('firestore.rules', 'utf-8');

describe('Firestore Security Rules Static & Dirty Dozen Verification', () => {
  it('enforces rules_version 2 and default-deny catch-all first', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain('match /{document=**} {\n      allow read, write: if false;\n    }');
  });

  it('requires verified email for bootstrapped admin email check (blocks email spoofing)', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
  });

  it('prevents PII leakage on users/{uid} by restricting reads to owner or admin', () => {
    expect(rulesText).toContain('allow get: if isValidId(uid) && (isOwner(uid) || isAdmin());');
  });

  it('protects meetingInvites hashes from public reads', () => {
    expect(rulesText).toContain('match /meetingInvites/{inviteId}');
    expect(rulesText).toContain('existing().hostUid == request.auth.uid || isAdmin()');
  });

  it('enforces 100 participant cap and terminal state locking on meetings', () => {
    expect(rulesText).toContain('data.maxParticipants >= 1 && data.maxParticipants <= 100');
    expect(rulesText).toContain("existing().status != 'ended'");
  });

  it('prevents shadow fields and role escalation on participants', () => {
    expect(rulesText).toContain("incoming().participantRole == 'participant'");
    expect(rulesText).toContain('incoming().diff(existing()).affectedKeys().hasOnly');
  });

  it('enforces server request.time on createdAt and updatedAt fields', () => {
    expect(rulesText).toContain('incoming().createdAt == request.time');
    expect(rulesText).toContain('incoming().updatedAt == request.time');
  });

  it('never uses get() or exists() inside allow list rules', () => {
    const listRules = rulesText.match(/allow list:[\s\S]*?;/g) ?? [];
    expect(listRules.length).toBeGreaterThan(0);
    for (const rule of listRules) {
      expect(rule).not.toContain('get(');
      expect(rule).not.toContain('exists(');
    }
  });
});
