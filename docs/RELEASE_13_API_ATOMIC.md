# Release 13 — atomic moderation and comment state transitions

## Changes

- Comment submission reserves its hourly rate-limit slot and creates the pending comment in one D1 batch.
- Admin comment, job and moderator-right changes use conditional updates so a stale request cannot overwrite a newer state.
- Moderation audit events and status notifications are written only after the guarded state transition succeeds.
- Community moderation rechecks the previous status inside the update.
- Added a static regression test for these transition guards.

## Database compatibility

No migration is added or changed. The required structures already exist in the Production migration chain:
- `moderation_events` and `submissions`: migration 0001.
- `community_moderation_events`, `community_moderator_admin_events` and moderator revocation columns: migration 0004.
- `comments`, `comment_rate_limits` and `comment_moderation_events`: migration 0007.
- `notifications`: migration 0015.
- `services` and `service_rate_limits`: migration 0017.

No Sandbox database rows, migrations or test records are copied.

## Safety

The changes are limited to API handlers and regression checks. Production D1/KV are not modified by this release branch. The code must pass CI and Preview checks before any Production review.
