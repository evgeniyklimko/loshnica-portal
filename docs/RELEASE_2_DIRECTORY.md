# Release 2: local phone directory

Date: 2027-01-02

Base: `release/ui-foundation-20270102`
Target: `release/ui-foundation-20270102`
Source: `sandbox/integration`

## Included
- The redesigned local directory page with text/category/phone-digit search.
- Eleven local organization and service entries: bank, feed mill, gymnasium, hospital, kindergarten, two pharmacies, post office, rural executive committee, school and the “Tri Tseni” shop.
- Click-to-call telephone links and source links on each record.

## Data handling
- The eleven filenames did not exist in the Production base branch; no directory records were overwritten.
- Each entry retains its public source URL and caveat to confirm contact details/hours before visiting.
- No API handlers, D1 schema/data, KV, user accounts or moderation workflows are changed.
- No demo records are included.

## Acceptance
- [ ] Directory page loads with all 11 entries.
- [ ] Search works by name, address, category and phone digits.
- [ ] Category filters work on mobile and desktop.
- [ ] Telephone links open the device dialer.
- [ ] Source links open the cited directory/source page.
- [ ] No horizontal overflow on narrow phones and iPad.
- [ ] Production remains unchanged.

This is a stacked preview release. It depends on Release 1 (#93) for the shared layout and CSS and should be retargeted to `main` only after Release 1 is merged.

## Preview setup

- This stacked release has its own Cloudflare Pages Preview branch allowlist entry.
- Preview is configured to use the isolated Sandbox D1 and KV bindings, never Production resources.
- GitHub Actions also runs checks for pull requests targeting the Release 1 branch.
