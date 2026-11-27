# Invitations, corrections and scheduled mail

## Configuration

Keep `SUPABASE_SERVICE_ROLE_KEY`, `JOB_SECRET`, `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` in Supabase Edge secrets. `SITE_URL` is the canonical frontend **origin** including scheme, with no path. `EMAIL_FROM` uses a sender address verified with Resend. The super administrator can override the sender using the verified address in family settings. The functions also use the built-in `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

Disable public sign-up and enable password login in Supabase Auth. Set a password minimum of 12 characters and configure sign-in and password-recovery limits in Auth. Admin-created accounts are confirmed only after an unexpired invitation token and matching mailbox are presented.

Deploy the Edge Functions in `supabase/functions`. Keep JWT verification enabled for admin and internal routes when using legacy JWT-format anon keys. The `resend-webhook` route must accept provider requests without a Supabase JWT. Deploy it with `supabase functions deploy resend-webhook --no-verify-jwt`. Its handler verifies Svix signatures over the original request body and rejects timestamps outside five minutes. Register the URL with Resend for `email.bounced` and `email.complained`, and copy its signing secret to `RESEND_WEBHOOK_SECRET`. Preserve function-level user-token checks when configuring gateway auth for asymmetric keys. The public invitation acceptance form can send the project's browser key and requires the separately emailed token.

Enable Supabase Vault, pg_cron, and pg_net. In Vault create the secrets `project_url`, `anon_key`, and `job_secret`. Match the last value exactly to Edge `JOB_SECRET`. Use a fresh random 32-byte secret. Ensure the pg_cron scheduling timezone is UTC. From the SQL editor as the project owner run:

```sql
select archive_jobs.install_schedules();
select jobname, schedule, active from cron.job
where jobname in ('archive-daily-reminders','archive-retry-deliveries');
```

The daily job runs at 01:30 UTC. The retry worker also drains remaining deliveries every ten minutes. To pause both jobs, run `select cron.unschedule('archive-daily-reminders');` and `select cron.unschedule('archive-retry-deliveries');`. The installer recreates or updates the named schedules. Check `cron.job_run_details`, pg_net HTTP results, Edge Function logs, and delivery status together. A successful cron run alone means the HTTP request was queued.

## Workflow behavior

- The invitation link contains a 256-bit token in the URL fragment. The database stores its SHA-256 digest. Resending invalidates the original immediately. The new link lasts 24 hours. A failed email leaves a pending invitation an administrator can resend. A single administrator can issue ten invitation requests in ten minutes.
- A new Auth identity may briefly exist without a linked profile when account creation succeeds and the following database transaction fails. It has no archive access. Retry the same invitation with the original password while it is valid. Review orphaned identities in Supabase Auth after expiration, then revoke or reissue the invitation. Existing credentials are never reset by accepting an invitation.
- Approval updates the whitelisted member field, request state, audit log and in-app notification in one database transaction. The supported suggestions are textual profile fields. Date precision, relationships and media changes use the administrator's dedicated record forms.
- Reminders require an exact recorded date. The queue checks the recipient's current status, privacy and channel preferences. The delivery worker repeats these checks before claiming work. SHA-256 invitation hashes and credentials are excluded from audit records. Archived notifications also respect current profile visibility.
- The notification and email delivery each have a database uniqueness constraint. Workers take row locks and short delivery leases, reuse the delivery UUID as the provider idempotency key, and retry after 30 minutes and two hours. The first provider payload is frozen. Retried sends reuse the same mailbox, subject, body and sender, and an email-address change suppresses the old payload. There are at most three attempts, within 23 hours of the initial claim. A small residual window remains between authorization and an external provider accepting email. Previously delivered email cannot be withdrawn.
- Configure Resend DNS and the SMTP sender used for Supabase password recovery independently. Test with a verified test mailbox before activating production cron. Run the daily function twice and compare delivery counts. Exercise one English and one Malayalam account, a suspended account, a private date and a delivery failure. Use the staging project for these checks.
- Webhook feedback is idempotent and retained in a non-exposed table. If feedback arrives before the provider ID is saved locally, the sending worker reconciles it on completion. Both bounce and complaint events flag the delivery as BOUNCED for review.

Provider reference: [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys).

## Local HTTP contract test

Use a disposable **empty** local database with migrations applied. The test wraps its fixture in a transaction and rolls it back. It posts HTTP requests to the real reminder and webhook handlers. A loopback REST adapter executes the application RPCs in PostgreSQL. A Resend-compatible HTTP receiver records an accepted message and returns a transient error. The retry must submit exactly the same payload and key, then record the original provider ID. The test sends signed and unsigned webhook POST requests and checks the persisted delivery status.

```sh
export ARCHIVE_HTTP_TEST_DB='postgresql://postgres:postgres@127.0.0.1:54322/postgres'
deno test --config supabase/tests/http/deno.json --allow-env --allow-net=127.0.0.1 --allow-read supabase/tests/http/mail_flow_test.ts
```

The test uses reserved example addresses and makes no requests to Resend. Live inbox delivery, DNS configuration, production cron dispatch and the Supabase gateway require staging verification.

## Removing a living person's record

A super administrator can open the removal section of **Administration → Settings** and preview the affected records. Verify the person's request, check the relationship and media counts, and review the impact on other people in any tagged group photos. Confirm the preview using the member ID. The database revokes record and account access in a transaction. The privacy-removal function then deletes registered objects and the linked Auth identity. A pending job can be resumed after a storage or authentication service outage.

Review shared addresses, untagged narratives, exported copies and backup retention separately. Administrative audit records are retained and personal snapshots of affected records are hidden from application users. Test the complete workflow with synthetic media in staging before processing a real request.
