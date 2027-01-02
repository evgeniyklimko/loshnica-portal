# Release 4: resident vacancies page

Date: 2027-01-02

Base: `release/history-20270102`
Target: `release/history-20270102`
Source: `sandbox/integration`

## Included
- Updated vacancies page with local vacancy wording.
- Search through published resident/employer offers.
- Accessible loading, result-count, empty and no-results states.
- Author/avatar display, publication date, photos and location.
- Add-vacancy link to the existing Telegram sign-in submission flow.

## Existing contracts
- Uses the existing `GET /api/community?category=Работа или услуга` endpoint already present in Production.
- Existing three-calendar-month public listing expiry is preserved and checked by the repository's `check-job-expiry` workflow.
- Existing manual moderation and account rules are unchanged.

## Explicitly excluded
- No API handlers, D1 schema/data, KV, authentication, moderation or uploaded files are changed.
- No `src/jobs/` Markdown content or demo vacancies are copied.
- No Sandbox user submissions are promoted.

## Acceptance
- [ ] Build workflow succeeds, including exact job expiry and Eleventy build.
- [ ] Cloudflare Preview Build and Deploy succeed.
- [ ] Empty, populated, loading and search/no-results states work.
- [ ] Photos and author fallbacks render safely.
- [ ] Add-vacancy link routes to the existing submission form.
- [ ] Mobile and iPad layout has no horizontal overflow.
- [ ] Production remains unchanged.

This is a stacked release. Retarget to `main` only after earlier release slices are accepted and merged.

## Preview setup

- Cloudflare Pages Preview branch allowlist includes `release/jobs-20270102`.
- Preview uses isolated Sandbox D1/KV resources.
- GitHub Actions is enabled for pull requests targeting Release 3.
