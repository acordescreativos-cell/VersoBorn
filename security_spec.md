# Security Specification — VersoBorn

## Data Invariants
1. Public author profiles live in `/authors/{authorId}` and never contain PII (`email`, phone, address).
2. Private author PII (`email`) lives strictly in `/authors/{authorId}/private/info` and is only readable/writable by the owning verified user.
3. A comic document in `/comics/{comicId}` cannot be created unless the user is authenticated, email-verified, has an existing `/authors/{uid}` profile, and sets `authorId == request.auth.uid`.
4. Only `published` comics are readable by the public catalog. Draft comics are readable only by their owning author.
5. An episode in `/comics/{comicId}/episodes/{episodeId}` inherits read/write authority from its parent comic document (Master Gate).
6. All `createdAt` and `updatedAt` fields must match `request.time`.
7. Every ID path variable and stored ID field must match `^[a-zA-Z0-9_\-]+$` with length 1–128.
8. Every string field has strict `.size()` bounds and optional URLs must begin with `https://`.
9. Arrays (`pageUrls`) are strictly bounded to `<= 10` items with element-type validation on index 0.
10. Unknown/shadow fields are rejected on create (`hasOnly`) and update (`affectedKeys().hasOnly`).

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on Comic Create**: Authenticated user A submits `authorId: "userB"` to `/comics/comic-1`.
2. **Shadow Field Injection on Author Create**: Submitting `isAdmin: true` or `isVerified: true` to `/authors/{uid}`.
3. **Unverified Email Write**: User with `email_verified: false` creates a comic in `/comics/comic-2`.
4. **PII Leak Attempt**: User A calls `get` on `/authors/userB/private/info`.
5. **Draft Comic Scraping**: Anonymous user lists `/comics` without `status == 'published'` or gets a draft comic owned by user A.
6. **Timestamp Forgery**: Author creates a comic with client-supplied `createdAt` instead of `serverTimestamp()`.
7. **ID Poisoning**: Creating `/comics/invalid id with spaces!@#` or a 1KB document ID.
8. **Value Poisoning on Update**: Owner updates `episodeCount` to `"not-a-number"` or `title` to a 500-char string.
9. **Immutable Field Mutation**: Owner attempts to modify `authorId`, `comicId`, or `createdAt` on an existing comic.
10. **Orphaned Comic Create**: Verified user without an `/authors/{uid}` profile tries to create a comic.
11. **Unbounded Array Attack**: Owner publishes an episode with 25 entries in `pageUrls`.
12. **Insecure URL Scheme**: Author submits `coverUrl: "javascript:alert(1)"` or `socialUrl: "http://insecure.example"`.
