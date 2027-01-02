# Release 1: UI foundation

Date: 2027-01-02

Source: `sandbox/integration`
Target: `main`
Release branch: `release/ui-foundation-20270102`

## Included
- Shared page layout, brand header and navigation.
- Homepage composition and its visual components.
- Site-wide light/blue visual layer.
- Header weather widget behavior.
- Navigation SVGs and weather SVGs.

## Excluded
- Pages Functions/API handlers.
- D1 schema, migrations and all database records.
- KV namespaces and uploaded files.
- Authentication, moderation and owner workflows.
- Directory, jobs, rides and historical/news content records.
- Sandbox-only test submissions, comments, rides and demo content.

## Preview safety
Cloudflare Pages preview deployments use the existing Preview environment and its isolated Sandbox D1 and KV bindings. They must not be pointed at Production resources.

## Acceptance checklist
- [ ] Build workflow succeeds.
- [ ] Cloudflare Preview build and deployment succeed.
- [ ] Homepage renders with and without a featured story.
- [ ] Header navigation and the “More” menu work on desktop, tablet and narrow mobile widths.
- [ ] Weather temperature and all weather icons render.
- [ ] No horizontal overflow at 320px, 375px, tablet and desktop widths.
- [ ] Existing section routes remain reachable.
- [ ] Production health and data remain unchanged.

This document records scope; it is not an approval to merge or publish.
