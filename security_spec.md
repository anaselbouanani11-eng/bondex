# MeshBridge Community Security Specification

## 1. Data Invariants
1. **Identity & Ownership**: `profiles/{userId}`, `users_private/{userId}`, and all authored documents (`assets`, `likes`, `comments`, `follows`) must match `request.auth.uid` on creation and preserve immutable owner/author IDs on update.
2. **Verified Users for Writes**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: User email is stored exclusively in `/users_private/{userId}`, readable and writable only by `request.auth.uid == userId`. `/profiles/{userId}` contains zero PII.
4. **Public Read Integrity**: Every `allow list` rule explicitly enforces a `resource.data` boundary (`isPublic == true` for profiles, `visibility == 'public'` for assets, `userId == request.auth.uid` or parent asset public for likes/comments).
5. **Bounded Payloads**: `parts` is strictly bounded to 1–32 items; `tags` is strictly bounded to 0–8 items; all strings enforce `.size()` bounds; all IDs match `^[a-zA-Z0-9_\-]+$`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
7. **Atomic Counter Sync**: Creating/deleting a like atomically adjusts `assets/{assetId}.likeCount` by ±1 (`getAfter` + `existsAfter`). Creating/deleting a comment atomically adjusts `assets/{assetId}.commentCount` by ±1. Following/unfollowing atomically adjusts `profiles/{userId}.followerCount` by ±1. Publishing an asset atomically increments `profiles/{userId}.assetCount` by +1.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Spoofed Asset Author**: User A creates `/assets/a1` with `authorId: "userB"`.
2. **Ghost Shadow Field on Profile**: User creates `/profiles/u1` with extra key `isAdmin: true`.
3. **PII Leak Attempt**: User B reads `/users_private/userA`.
4. **Poisoned Asset ID**: User creates `/assets/invalid$id!with*spaces`.
5. **Oversized Comment**: User creates comment with `body` length > 500 chars.
6. **Fake Client Timestamp**: User creates asset with `createdAt` set to a hardcoded past date instead of `request.time`.
7. **Counter Manipulation Without Like Doc**: User updates `/assets/a1.likeCount` +100 directly without matching atomic like doc creation.
8. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to post a comment.
9. **Delete Someone Else's Asset**: User B tries to delete `/assets/a1` owned by User A.
10. **Modify Immutable `authorId`**: User A updates `/assets/a1` changing `authorId` to `"userB"`.
11. **Oversized Parts Array**: User submits `/assets/a1` with 50 items in `parts` (> 32 limit).
12. **Self-Follow Spoof**: User A creates `/profiles/userB/follows/userC` (`followerId != request.auth.uid`).
