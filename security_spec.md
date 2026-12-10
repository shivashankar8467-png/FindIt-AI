# FindIt AI — Firestore Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every item report (`reporterId`), claim (`claimantId`), match (`createdBy`), and notification (`createdBy`) must bind the creator UID to `request.auth.uid` on creation and keep it immutable on update.
2. **PII & Secret Isolation**:
   - User email and phone live strictly in `/users/{userId}/private/contact` (readable only by owner or admin).
   - Found item hidden ownership verification details live strictly in `/items/{itemId}/private/verification` (readable only by the item reporter or admin).
3. **Self-Assigned Role Prevention**: Users registering a `/users/{userId}` document cannot assign `role: 'admin'` unless `isAdmin()` is true.
4. **Temporal & Schema Integrity**: Every create validates `createdAt == request.time && updatedAt == request.time`, strict `keys().hasAll(...)` + `keys().hasOnly(...)`, bounded string lengths, and bounded arrays (`<= 10` tags, `<= 8` reasons).
5. **Terminal State Locking**: Once an item reaches `status == 'resolved'` or a claim reaches `'approved'` or `'rejected'`, non-admin users cannot revert or mutate the terminal state.
6. **Scoped List Queries**: Every `allow list` on private/scoped collections (`matches`, `claims`, `notifications`, `users`) enforces `resource.data` ownership or `isAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Role Escalation on Registration**: Creating `/users/attacker` with `{ role: "admin" }` -> **PERMISSION_DENIED**.
2. **PII Scraping**: Reading `/users/victim/private/contact` as another signed-in user -> **PERMISSION_DENIED**.
3. **Verification Secret Theft**: Reading `/items/item1/private/verification` as a claimant -> **PERMISSION_DENIED**.
4. **Reporter Spoofing**: Creating `/items/item1` with `reporterId: "other-user-uid"` -> **PERMISSION_DENIED**.
5. **Shadow Field Injection**: Creating `/items/item1` with an extra `{ isVerified: true }` field -> **PERMISSION_DENIED**.
6. **ID Poisoning**: Creating `/items/<1500-char-junk-id>` -> **PERMISSION_DENIED** (`isValidId` rejects `>128` chars).
7. **Unbounded Array / Payload Exhaustion**: Creating `/items/item1` with 25 tags or a 10KB description -> **PERMISSION_DENIED**.
8. **Timestamp Forgery**: Creating `/items/item1` with a backdated client `createdAt` -> **PERMISSION_DENIED** (`createdAt == request.time`).
9. **Orphaned Claim**: Creating `/claims/claim1` referencing a non-existent `itemId` -> **PERMISSION_DENIED** (`exists(...)` fails).
10. **Self-Approving Claim**: Claimant updating `/claims/claim1` to `{ status: "approved" }` -> **PERMISSION_DENIED**.
11. **Terminal State Reversal**: Non-admin updating an already `'approved'` claim back to `'pending'` -> **PERMISSION_DENIED**.
12. **Blanket Notification Scraping**: Listing `/notifications` without scoping to `userId == request.auth.uid` -> **PERMISSION_DENIED**.
