# Release 5: editorial news listing

Date: 2027-01-02

Base: `release/jobs-20270102`
Target: `release/jobs-20270102`
Source: `sandbox/integration`

## Included
- Updated local news landing page.
- Featured news card and responsive story list.
- Clear empty state when no editorial news is present.
- Links into existing article routes.

## Explicitly excluded
- No files from `src/posts/` are copied.
- No Sandbox test news, historic articles, demo stories, user submissions or media records are promoted.
- No API handlers, D1 schema/data, KV, authentication, moderation or user uploads are changed.

## Acceptance
- [ ] Build workflow succeeds.
- [ ] Cloudflare Preview Build and Deploy succeed.
- [ ] Featured story and empty-state layouts render correctly.
- [ ] News list cards link to the expected article URLs.
- [ ] Mobile and iPad layout has no horizontal overflow.
- [ ] Production remains unchanged.

This is a stacked release. Retarget to `main` only after earlier release slices are accepted and merged.

## Preview setup

- Cloudflare Pages Preview branch allowlist includes `release/news-20270102`.
- Preview uses isolated Sandbox D1/KV resources.
- GitHub Actions is enabled for pull requests targeting Release 4.
