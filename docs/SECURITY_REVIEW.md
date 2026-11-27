# Pre-release security review

This review uses OWASP ASVS Level 1 topics to organize evidence. It records application checks and the hosted checks that a project owner must complete before entering real family records.

| Area | Evidence and release condition |
| --- | --- |
| Authentication and recovery | Login, recovery and invitation pages use Supabase Auth. Browser tests at 360, 768 and 1280 px confirmed unauthenticated redirection, form validation and language persistence. Local Auth settings disable signup and set minimum password length. Confirm the same settings, SMTP and per-IP rate limits in the hosted project. |
| Authorisation | PostgreSQL enforces roles and active status, using a privacy-filtered directory for member access. Transactional SQL suites cover restricted profiles, roles, cycle rejection and private file grants. Execute them against a clean local Supabase before promoting a release. |
| Privileged operations | Administrator mutations recheck the actor's role. Changes to membership, account roles and invitation completion are transactional. Service-role, webhook and job credentials belong exclusively to the trusted backend. Test webhook secrets and job replay in staging. |
| Sessions | Auth sessions persist in the browser. A suspended session must lose database access. Verify suspension from another device and clearing of client caches on sign-out. Ask family members using shared computers to sign out. |
| Inputs and output | Validate request fields and dates on entry and enforce DB constraints. History rich text must render through the sanitization path. Importers should reject malformed dates, references and unexpected headers. Review user-provided rich content in both languages. |
| Files | Object access uses private buckets and expiring URLs. The upload endpoint verifies types, dimensions and byte signatures and re-encodes images. Use staging to verify signed URLs from two roles, expiry, revocation and stripped metadata. File links already issued can remain valid until their expiry. |
| Cryptography and secrets | Store invitation digests and generate random tokens. Compare the browser bundle and environment against .env.example. Rotate leaked server/vendor keys, invalidate outstanding invitations and inspect audit logs if an incident occurs. |
| Headers and transport | vercel.json defines CSP, HSTS, frame protection, Referrer-Policy and feature restrictions. After deployment inspect the response headers on both /login and a deep route. Tighten the Supabase origin in the CSP to the actual project/custom domain after it is known. |
| Logging and monitoring | Review audit entries for authorised actions, secret redaction, and failed email deliveries. Logs and exports may contain personal information. Restrict operator access and define retention with the family administrator. |
| Dependencies and delivery | CI includes npm audit and gitleaks. Run the current lockfile scan on each release and triage all findings. Inspect the committed WebAssembly license, provenance and checksums before replacing it. Verify the package-lock is synced with package.json. |
| Operational recovery | Test backups, restore of private objects, SMTP, scheduled reminders, DNS and incident contact details in the actual production accounts. The deployment guide supplies a restore drill. |

## Executed verification

- The first production dependency audit reported four high-severity findings. After updating the affected dependency pins, `npm audit --omit=dev --json` reported **zero** production dependency advisories. This result covers the reported npm dependency graph at scan time. It does not attest the embedded native codec or upstream hosting services.
- Gitleaks 8.30.1 reported zero detected secrets in Git history and in the application source snapshot. Compiled media codecs are outside text secret-scan coverage.
- Nine public Chromium browser checks passed across the three requested viewport widths, including axe tests on the English sign-in page. Manual contrast, screen-reader, focus order and Malayalam review of the entire site remain staging tasks.
- PostgreSQL authorization and workflow suites use generated, throwaway identities. See [current test results](PROGRESS.md) for the latest recorded checks and limitations.

## Review steps after deployment

1. Use one family-member, one family-admin and one suspended test account. Check direct APIs in addition to normal navigation.
2. Record a synthetic minor with a hidden birth date, a private portrait caption, and an admin-only document. Verify directory, relatives, calendars, notification deliveries, document lists and signed media from the member account.
3. Revoke an invitation, reuse its original link, then resend and accept the replacement once. Run reminders twice for a test date. Confirm one provider delivery and one in-app notification per eligible event and recipient.
4. Test sign-out, time-limited photo access, a lost-password link, keyboard navigation and a backup restore using the same configuration as production.
5. Record the staging commit, environment, test dates and remaining risks in the release log. Follow [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) for an independent assessment.

[Permissions matrix](PERMISSIONS.md) · [Deployment and recovery](DEPLOYMENT.md) · [Email and scheduler](OPERATIONS.md)
