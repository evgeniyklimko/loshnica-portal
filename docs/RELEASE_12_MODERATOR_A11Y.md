# Release 12 — community moderation keyboard flow

## Changes

- The status region is programmatically focusable after the moderation queue becomes empty.
- When a card is successfully handled, focus moves to the first action on the next available card.
- All actions on the active card are disabled while the request is in flight, preventing duplicate moderation submissions.
- If the request fails, all actions are re-enabled.
- A dedicated static regression check protects these behaviors.

## Scope

The release changes only the community moderation page, its regression check and CI workflow. It does not change moderation policy, API behavior, roles, D1/KV, uploads or user data.
