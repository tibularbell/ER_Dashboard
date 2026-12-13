# Security Specification — Don Phut Hospital ER Management System

## 1. Data Invariants
1. **Strict PII Isolation**: No full names, national IDs, phone numbers, or addresses are stored in `er_active_patients` or `er_imported_batches`. Staff `email` in `/users/{userId}` is readable only by the profile owner or a verified admin (`tibularbell@gmail.com` or `/admins/{uid}`).
2. **Self-Assigned Role Prevention**: Newly registered users in `/users/{userId}` can only create profiles with `role == 'viewer'` unless their verified email matches the designated initial administrator (`tibularbell@gmail.com`). Users cannot escalate their own `role` via updates.
3. **Immutable Ownership & Temporal Integrity**: `uid` and `createdAt` are immutable once created. All `createdAt` and `updatedAt` timestamps must match `request.time`.
4. **Validated Hospital Scope & Bounded Strings**: Every document ID matches `^[a-zA-Z0-9_-]+$` (<= 128 chars), and all string fields enforce explicit `.size()` bounds.
5. **Action-Based Updates & Strict Keys**: Every `create` enforces `hasAll` + `hasOnly` to block shadow fields, and every `update` validates `isValid[Entity]` + `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Escalation on Create**: `{ uid: "u1", email: "user@example.com", role: "admin", ... }` -> `PERMISSION_DENIED`
2. **Self-Escalation on Update**: `{ role: "admin", updatedAt: serverTimestamp }` by non-admin -> `PERMISSION_DENIED`
3. **Shadow Field Injection on Target**: `{ ...validTarget, isOverride: true }` -> `PERMISSION_DENIED`
4. **Spoofed Timestamp**: `{ ...validPatient, updatedAt: "2020-01-01T00:00:00Z" }` -> `PERMISSION_DENIED`
5. **Email Unverified Admin Spoof**: `request.auth.token.email == "tibularbell@gmail.com"` with `email_verified == false` -> `PERMISSION_DENIED`
6. **PII Cross-User Read**: Signed-in non-admin reading `/users/otherUid` -> `PERMISSION_DENIED`
7. **Blanket List Scrape on Users**: Non-admin running `list` on `/users` -> `PERMISSION_DENIED`
8. **ID Poisoning**: Document ID `"../../evil"` or 500-char string -> `PERMISSION_DENIED`
9. **Wrong Triage Range**: `triageLevel: 9` on `er_active_patients` -> `PERMISSION_DENIED`
10. **Oversized String Payload**: `chiefComplaint` > 120 chars or `summaryJson` > 120,000 chars -> `PERMISSION_DENIED`
11. **Non-Staff Active Queue Write**: Viewer attempting to write `/er_active_patients/p1` -> `PERMISSION_DENIED`
12. **Unscoped Active Queue Query**: Querying `/er_active_patients` without matching `hospitalId == 'donphut'` and `isArchived == false` -> `PERMISSION_DENIED`
