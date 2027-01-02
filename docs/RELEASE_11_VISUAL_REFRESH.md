# Release 11 — visual refresh

This release carries the current Sandbox visual treatment into the isolated release chain while retaining important accessibility and page-specific styles already integrated in the release branch.

## Scope

- Synchronize `assets/site.css` with the current Sandbox stylesheet.
- Preserve the existing directory contact styles and resident-story primary-action contrast/focus treatment where the Sandbox copy had duplicate/overriding rules removed.
- Update `src/history.njk` to use the current history hero stamp, identify local illustrations correctly, and render the secondary postwar children's-home image.
- Add the iOS home-screen icon `assets/apple-touch-icon.png` and align the web-app theme colors in `src/manifest.webmanifest`.
- The common layout and homepage templates already matched Sandbox, so they were not copied again.

## Visual review points

- History hero and timeline cards, including the two-image postwar story.
- Directory phone-number tap targets and resident-story card images.
- Readable resident-story call to action and visible keyboard focus.
- iOS home-screen icon and installed-app theme colors.
- Check the home page, navigation, history, directory, announcements, people, services, jobs and rides on phone and iPad widths. Check text contrast, image cropping and horizontal overflow.

## Safety and verification

- Presentation, page markup and PWA metadata only.
- No API handlers, D1/KV bindings, user records, authentication, moderation or uploads changed.
- Production remains on `main`.
- GitHub Actions and Cloudflare Pages Preview must pass. A successful build is not a substitute for visual acceptance.
- Do not merge this PR into Production until visual review is complete.
