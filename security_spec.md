# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: All unspecified Firestore paths return `PERMISSION_DENIED`.
2. **Owner-Only Profile (`/users/{userId}`)**: Only an authenticated, verified user (`request.auth.uid == userId` and `request.auth.token.email_verified == true`) can `get`, `create`, `update`, or `delete` their own `/users/{userId}` document. Blanket `list` is forbidden (`allow list: if false`).
3. **Owner-Only Library State (`/userStates/{userId}`)**: Only the authenticated, verified owner (`request.auth.uid == userId`) can `get`, `create`, `update`, or `delete` their `/userStates/{userId}` document. Blanket `list` is forbidden.
4. **Immutable Ownership & Timestamps**: `uid` and `createdAt` cannot be modified after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Bounded Sizes & Strict Key Allowlists**: Every string, map, and list is explicitly type-checked and bounded (`playlists.size() <= 50`, `likedIds.size() <= 200`, `customTracks.size() <= 50`, `displayName.size() <= 60`, `bio.size() <= 200`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read of `/users/userA` -> `PERMISSION_DENIED`
2. Cross-user read of `/users/userB` while signed in as `userA` -> `PERMISSION_DENIED`
3. Collection `list` scraping of `/users` or `/userStates` -> `PERMISSION_DENIED`
4. Unverified email (`email_verified: false`) writing `/users/userA` -> `PERMISSION_DENIED`
5. Identity spoofing (`uid: "userB"` inside `/users/userA`) -> `PERMISSION_DENIED`
6. Ghost/shadow field injection (`isAdmin: true`, `role: "admin"`) -> `PERMISSION_DENIED`
7. Client-forged timestamp (`createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`) -> `PERMISSION_DENIED`
8. Mutating immutable `uid` or `createdAt` during `update` -> `PERMISSION_DENIED`
9. Invalid `favoriteMood` enum (`"UnknownMood"`) -> `PERMISSION_DENIED`
10. Oversized `bio` (`> 200` chars) or `displayName` (`> 60` chars or `< 2` chars) -> `PERMISSION_DENIED`
11. Resource exhaustion via oversized `likedIds` array (`201` items) -> `PERMISSION_DENIED`
12. Path ID poisoning (`userId` with invalid characters or `> 128` chars) -> `PERMISSION_DENIED`
