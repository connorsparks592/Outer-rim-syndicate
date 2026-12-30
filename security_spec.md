# Outer Rim: Awakening — Firestore Security Specification

## 1. Data Invariants
- A `CharacterProfile` at `/users/{userId}` can only be read, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`.
- `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
- Zero PII (`email`, `displayName`) is stored on `/users/{userId}`, `/timeTrial*`, or `/guilds/**`; PII lives exclusively in `/users/{userId}/private/account`.
- All arrays (`playerPos`, `discoveredDistricts`, `inventory`, `defeatedEnemies`, `lootedCrates`) are strictly size-bounded (`<= 64`). Guild members and logs live exclusively in subcollections (`/guilds/{guildId}/members/{memberId}` and `/guilds/{guildId}/logs/{logId}`), never in unbounded document arrays.
- No blanket collection listing (`allow list`) is permitted on `/users` or `/users/{userId}/private`.
- Each `/timeTrialLandspeeder/{userId}` and `/timeTrialSwoop/{userId}` record must match `request.auth.uid`, enforce `timeMs` between `15000` and `600000`, enforce `isPublic == true`, and only allow updates that preserve or improve `timeMs` (`incoming().timeMs <= existing().timeMs`).
- Public leaderboard list queries on `/timeTrialLandspeeder` and `/timeTrialSwoop` require `resource.data.timeMs >= 15000 && resource.data.timeMs <= 600000` and `request.query.limit <= 25`.
- A `Guild` at `/guilds/{guildId}` must be created atomically alongside the founding leader's membership doc at `/guilds/{guildId}/members/{uid}` (`existsAfter`), with initial `level == 1`, `xp == 0`, `treasuryCredits == 0`, `memberCount == 1`, and `leaderId == request.auth.uid`.
- Public Guild directory `list` queries strictly require `resource.data.isPublic == true` and `request.query.limit <= 25`.
- Reading or listing `/guilds/{guildId}/members` and `/guilds/{guildId}/logs` is strictly gated by verified active membership in that guild (`exists(/databases/$(database)/documents/guilds/$(guildId)/members/$(request.auth.uid))`), ensuring immediate synchronous revocation upon removal.
- Guild updates follow strict Action-Based `affectedKeys().hasOnly(...)` branching: Leader settings (`name`, `motto`, `factionId`, `isPublic`), Member contribution (`xp`, `level`, `treasuryCredits`, strictly monotonic non-decreasing), Public Join (`memberCount == existing + 1` paired atomically with `existsAfter` member creation), and Member Leave/Kick (`memberCount == existing - 1` paired atomically with `!existsAfter` member deletion).
- Self-assigned role escalation is impossible: joining a guild strictly enforces `incoming().role == 'member'` (except atomic guild founding where `getAfter(guildDoc).data.leaderId == request.auth.uid && incoming().role == 'leader'`).

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/userA` or `/guilds/gld_1/members/userA`.
2. Unverified email user (`email_verified == false`) creating `/users/userA`, `/timeTrialSwoop/userA`, or `/guilds/gld_1`.
3. Cross-user read: `userB` attempting `get` on `/users/userA` or `/users/userA/private/account`.
4. Cross-user write: `userB` attempting `update` on `/users/userA`, `/timeTrialSwoop/userA`, or non-member updating `/guilds/gld_1`.
5. Collection scrape: `userA` attempting `list` on `/users`, unbounded `list` on `/guilds` (`limit > 25`), or listing private guilds (`isPublic == false`).
6. Identity spoofing: `userA` creating `/guilds/gld_1` with `leaderId: "userB"` or creating `/guilds/gld_1/members/userB`.
7. Self-assigned privilege escalation: `userB` joining `/guilds/gld_1` with `role: "leader"` or `role: "officer"`.
8. Ghost/shadow field injection: `userA` updating `/users/userA` or `/guilds/gld_1` with `{ isAdmin: true }`.
9. Oversized payload poisoning: `userA` writing `callsign` (`> 16`), `tag` (`> 4`), `name` (`> 28`), or `message` (`> 160`).
10. Client timestamp tampering: `userA` writing `createdAt` or `updatedAt` with a forged past timestamp (`!= request.time`).
11. Immutable field / treasury drain attack: `userA` altering `leaderId` / `guildId` / `createdAt`, or lowering `treasuryCredits` / `xp` during update.
12. Orphaned / desynced guild write: `userB` incrementing `memberCount` on `/guilds/gld_1` without creating `/guilds/gld_1/members/userB` in the same atomic batch, or non-member posting to `/guilds/gld_1/logs/{logId}`.
