# Release 11 — visual refresh

This release carries the current Sandbox visual stylesheet into the isolated release chain.

## Scope

- Replace `assets/site.css` with the stylesheet from `sandbox/integration`.
- Preserve the already-integrated `src/_includes/layout.njk` and `src/index.njk`; their current release versions already match Sandbox.
- Bring the CSS design system in line with the current templates: illustrated navigation tiles, homepage feature/story cards, section layouts, cards and form surfaces, responsive spacing and breakpoints.
- Keep this as a presentation-only change. No API handlers, D1/KV bindings, user records, authentication, moderation or uploads are changed.

## Safety and verification

- The change is isolated in `release/visual-refresh-20270102`.
- Production remains on `main`.
- The CSS is taken from the existing Sandbox build. GitHub Actions and Cloudflare Pages Preview must pass before review.
- A successful build is not a substitute for visual acceptance. Check the home page, navigation, history, directory, announcements, people, services, jobs and rides on narrow phone width and iPad/tablet width. Check keyboard focus, readable contrast, image cropping and horizontal overflow.
- Do not merge this PR into Production until visual review is complete.
