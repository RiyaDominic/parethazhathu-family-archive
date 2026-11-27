# Delivery and verification report

## Delivered

The source includes the bilingual sign-in and authenticated archive, family tree and directory, profile management, CSV and GEDCOM exchange, gallery, signed files, history, house and addresses, calendar, notifications, administration, and privacy removal. Six migrations define the database and its authorization policies. Ten Edge Function entry points handle trusted operations. Vercel configuration, CI, Windows setup, deployment instructions, and the Git history accompany the source. The generated still life is used only for sign-in. The family supplies the private home photo.

## Verification evidence

| Check | Result |
| --- | --- |
| npm run typecheck and npm run lint | Passed on the delivered source |
| npm test | 18 tests passed, including English/Malayalam key parity, login validation, dates and genealogy transformations |
| npm run build | Production Vite build passed after aligning the animation dependencies |
| Six SQL migrations and six SQL suites | Passed on PostgreSQL 17.12 using local Supabase-compatible Auth and Storage schemas, including the privacy-removal database workflow |
| Search stress check | Active member found the target in the first page among 2,000 synthetic people in 84 ms in one local SQL run |
| Playwright | Retained report confirms 36 passed, zero skipped and zero failures, at 360, 768 and 1280 pixels. This was the local integration build before the final dependency and privacy-workflow updates |
| Final public browser checks | All nine passed on the final production build at mobile, tablet and desktop widths |
| Final npm audit | Zero reported advisories in the locked dependency graph |
| Browser workflows | Included account suspension, invitation acceptance, password replacement, sign-in, tree navigation, family editing, notification preferences and private image upload/retrieval against local services |
| Reminders | SQL and loopback HTTP checks exercised duplicate prevention, retries after an ambiguous provider response and signed bounce processing |
| Image processing | Local codec checks exercised actual JPEG decoding, metadata removal and WebP thumbnail generation |

## Operator setup and remaining verification

Production is awaiting Supabase, Vercel and Resend configuration. Follow DEPLOYMENT.md for the domain, public environment variables, private secrets, SMTP, DNS, first administrator and backups. Enable the scheduler as described in OPERATIONS.md. Upload authorized family photographs and records after checking access in staging.

External inbox receipt, hosted cron, production headers and backup restoration require a configured deployment. The final privacy cleaner has database coverage. Its hosted Storage/Auth deletion and resumption need staging verification. The full browser suite has not been repeated after the final dependency update. Sign-in passed automated accessibility checks during the recorded run. Full-archive WCAG conformance, Lighthouse scores and a native-speaker editorial review remain unverified. GEDCOM exchange supports the documented 5.5.1 subset; consult GENEALOGY.md before importing complex historical records.
