# Skill Swap — Security Specification

## 1. Data Invariants
1. **PII Isolation**: Email addresses live ONLY at `/users/{userId}/private/info` and are strictly readable and writable only by `request.auth.uid == userId`. `/profiles/{userId}` and `/swaps/{swapId}` contain zero email, phone, or address fields.
2. **Profile Ownership**: A user can create, update, or delete only their own profile at `/profiles/{request.auth.uid}`. Immutable fields (`userId`, `createdAt`) cannot be modified.
3. **Public Directory Boundary**: `list` queries on `/profiles` are allowed only when `resource.data.isListed == true`.
4. **Swap Participation Integrity**: A swap request can be created only by its sender (`fromUserId == request.auth.uid`), cannot target oneself (`fromUserId != toUserId`), must start with `status == 'pending'`, and must reference two existing profiles.
5. **Swap Status Transitions & Terminal Locking**: Only the recipient (`toUserId == request.auth.uid`) may update a `pending` swap to `accepted` or `rejected`. Once `accepted` or `rejected`, no further updates are permitted. Only the sender may delete/cancel a `pending` swap.
6. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Email Leak (Read)**: User B attempts `get` on `/users/userA/private/info` -> `PERMISSION_DENIED`.
2. **Email Injection (Shadow Field)**: User A creates `/profiles/userA` including `email: "a@example.com"` -> `PERMISSION_DENIED` (`hasOnly`).
3. **Profile Hijack (Create)**: User B attempts to create `/profiles/userA` -> `PERMISSION_DENIED`.
4. **Profile Tamper (Update)**: User B attempts to update `bio` on `/profiles/userA` -> `PERMISSION_DENIED`.
5. **Unbounded Skill Array**: User A writes 25 items into `skillsToTeach` -> `PERMISSION_DENIED` (`size() <= 15`).
6. **Self-Swap**: User A creates swap with `fromUserId == toUserId == userA` -> `PERMISSION_DENIED`.
7. **Spoofed Sender**: User A creates swap with `fromUserId == userB` -> `PERMISSION_DENIED`.
8. **State Shortcutting (Create)**: User A creates swap with `status: "accepted"` -> `PERMISSION_DENIED`.
9. **Unauthorized Accept**: Sender User A updates their own outgoing swap to `status: "accepted"` -> `PERMISSION_DENIED`.
10. **Terminal Re-open**: Recipient User B updates an already `accepted` swap back to `pending` or `rejected` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: Recipient User B updates swap `status` to `"approved"` or a 1MB string -> `PERMISSION_DENIED`.
12. **Cross-User Swap Read**: Third-party User C attempts `get` or `list` on User A ↔ User B swap -> `PERMISSION_DENIED`.

## 3. Verification Note
All 12 payloads are covered by the Fortress Rules in `firestore.rules` and verified against `@firebase/eslint-plugin-security-rules`.
