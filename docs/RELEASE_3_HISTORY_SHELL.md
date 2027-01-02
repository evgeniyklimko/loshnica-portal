# Release 3: history section shell

Date: 2027-01-02

Base: `release/directory-20270102`
Target: `release/directory-20270102`
Source: `sandbox/integration`

## Included
- Expanded history landing page: current-day intro, historical period filters, year selection, timeline, gallery, topic filters and responsive discovery controls.
- Expanded article template with breadcrumbs, date/category metadata, history image credits and source presentation.
- Existing shared site-wide styles and icons are inherited from Release 1.

## Explicitly excluded
- No files from `src/posts/` are copied in this release.
- No historical articles, claims, dates, images or editorial source records are promoted to Production in this slice.
- The new history page is a section shell only until individual stories are approved for content migration.
- No API handlers, D1 schema/data, KV, authentication, moderation or user uploads are changed.
- No Sandbox demo records are included.

## Reason
Historical content needs its own editorial review and source-by-source decision. A template release must not accidentally make draft or unverified Sandbox articles public.

## Acceptance
- [ ] Build workflow succeeds.
- [ ] Cloudflare Preview Build and Deploy succeed.
- [ ] History page renders correctly with an empty history collection.
- [ ] Timeline, gallery, era/year/topic filters and reset work when real entries exist.
- [ ] Article template renders with and without image/source metadata.
- [ ] Mobile and iPad layouts have no horizontal overflow.
- [ ] Production remains unchanged.

This is a stacked release. Retarget to `main` only after earlier release slices are accepted and merged.

## Preview setup

- Cloudflare Pages Preview branch allowlist includes `release/history-20270102`.
- Preview is configured to use isolated Sandbox D1 and KV bindings, not Production resources.
- GitHub Actions is enabled for pull requests targeting the Release 2 branch.
