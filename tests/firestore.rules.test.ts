import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

const rulesContent = fs.readFileSync(rulesPath, 'utf-8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8')) as {
  entities: Record<string, unknown>;
  firestore: Record<string, unknown>;
};

describe('Firestore Security Rules & Blueprint Invariants', () => {
  it('defines rules_version 2 and global default-deny catch-all', () => {
    expect(rulesContent).toContain("rules_version = '2';");
    expect(rulesContent).toContain('match /{document=**}');
    expect(rulesContent).toContain('allow read, write: if false;');
  });

  it('covers every collection declared in firebase-blueprint.json', () => {
    const expectedCollections = [
      'match /users/{userId}',
      'match /admins/{userId}',
      'match /items/{itemId}',
      'match /matches/{matchId}',
      'match /claims/{claimId}',
      'match /notifications/{notificationId}',
    ];
    for (const block of expectedCollections) {
      expect(rulesContent).toContain(block);
    }
    expect(Object.keys(blueprint.firestore).length).toBeGreaterThanOrEqual(6);
  });

  it('enforces verified user emails, ID regex guards, and PII/verification isolation', () => {
    expect(rulesContent).toContain('request.auth.token.email_verified == true');
    expect(rulesContent).toContain("id.matches('^[a-zA-Z0-9_\\\\-]+$')");
    expect(rulesContent).toContain("docId == 'contact'");
    expect(rulesContent).toContain("docId == 'verification'");
    expect(rulesContent).toContain('incoming().claimantId != incoming().itemOwnerId');
  });

  it('enforces validation helpers and affectedKeys().hasOnly() on updates', () => {
    expect(rulesContent).toContain('isValidItem(incoming())');
    expect(rulesContent).toContain('isValidClaim(incoming())');
    expect(rulesContent).toContain('isValidMatch(incoming())');
    expect(rulesContent).toContain('isValidNotification(incoming())');
    expect(rulesContent).toContain('affectedKeys().hasOnly(');
    expect(rulesContent).toContain('incoming().createdAt == request.time');
  });
});
