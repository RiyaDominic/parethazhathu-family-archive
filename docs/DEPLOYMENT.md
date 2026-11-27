# Deploy the family archive

Use a dedicated staging project and a separate production project. Invitations and reminder messages contain private family information. Exercise staging with synthetic people and addresses belonging to testers.

## 1. Connect the database and application

1. Install Supabase CLI 3.2.0. Create a Supabase project, record its reference, region, public URL, anonymous key and database password in your password manager. Restrict project dashboard access. Keep service-role and database credentials out of browser settings.
2. Authenticate the CLI, check the selected project and review the pending migration list. Test against a fresh local database before applying any migration to a shared project.

```sh
supabase login
supabase projects list
supabase start
supabase db reset
for suite in supabase/tests/*.sql; do psql -X -v ON_ERROR_STOP=1 -d postgresql://postgres:postgres@127.0.0.1:54322/postgres -f "$suite" || exit 1; done
supabase link --project-ref YOUR_STAGING_PROJECT_REF
supabase migration list --remote
supabase db push --remote --dry-run
supabase db push --remote
```

3. Confirm all archive tables exist, have RLS enabled, and that member-photos, gallery, documents, and house are private. Confirm the service role key has never been added to Vercel variables prefixed VITE_. Deploy the functions after preparing the secrets below.

```sh
supabase secrets set --env-file /path/outside/repository/archive-edge.env
supabase functions deploy
```

The server-side secrets file needs SITE_URL (origin only), JOB_SECRET (random 32-byte or stronger secret), RESEND_API_KEY and EMAIL_FROM. The platform supplies SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. Follow the operations guide for the corresponding Vault entries and scheduled jobs.

[Supabase function deployment](https://supabase.com/docs/guides/functions/deploy) · [Reminder and invitation operations](OPERATIONS.md)

## 2. Restrict authentication and email

In Authentication, turn off new-user signups and anonymous sign-ins, leave email/password enabled and set a minimum password length of 12. Set the site URL to your HTTPS origin. Allow exact /reset-password and /accept-invite URLs for this origin. Give staging a separate allowlist. Configure Auth rate limits for sign-in and email sends. Verify rejected signup, throttling and successful recovery in staging.

Use a verified sending subdomain with Resend. Publish the exact SPF and DKIM records shown by the provider. Add or review DMARC with the domain owner, avoiding duplicate or conflicting SPF policies. Configure Supabase Auth custom SMTP using the verified sender and Resend SMTP credentials. Auth recovery uses SMTP; invitations and reminders use the Edge Function sender. Use both languages in the Auth password recovery email since the recipient may be signed out. Example template:

```html
<h1>Reset your archive password · പാസ്‌വേഡ് പുനഃസജ്ജമാക്കുക</h1>
<p>Use this link to choose a new password for the family archive.</p>
<p lang="ml">കുടുംബ ശേഖരത്തിനായി പുതിയ പാസ്‌വേഡ് തിരഞ്ഞെടുക്കാൻ ഈ ലിങ്ക് ഉപയോഗിക്കുക.</p>
<p><a href="{{ .ConfirmationURL }}">Reset password · പാസ്‌വേഡ് മാറ്റുക</a></p>
<p>If you did not request this email, you can ignore it.</p>
<p lang="ml">നിങ്ങൾ ആവശ്യപ്പെട്ടതല്ലെങ്കിൽ ഈ സന്ദേശം അവഗണിക്കാം.</p>
```

Set a bilingual subject. Use an inbox you control to verify links on desktop and mobile, expiration, password changes, and provider delivery logs. If an email scanner consumes single-use links, use the provider's documented confirmation landing page approach and retest.

[Verified sending domains](https://resend.com/docs/dashboard/domains/introduction) · [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)

## 3. Bootstrap the first administrator

Identify a real family member and verify their email directly. Create their Auth user through Supabase Dashboard's administrator interface. Use a random initial password with a private recovery email to let the person choose their own password. Copy the Auth UUID. In the trusted SQL editor, select the correct existing genealogy record or create it using verified family information. Replace both placeholders with real UUIDs. Run this once, as the database owner.

```sql
begin;
do $bootstrap$
declare
  account_id uuid := 'REPLACE_WITH_AUTH_USER_UUID';
  person_id uuid := 'REPLACE_WITH_EXISTING_PERSON_UUID';
begin
  perform pg_advisory_xact_lock(762348,2);
  if exists(select 1 from public.user_roles where role = 'SUPER_ADMIN') then
    raise exception 'Administrator already bootstrapped';
  end if;
  if not exists(select 1 from auth.users where id = account_id and email_confirmed_at is not null)
     or not exists(select 1 from public.family_members where id = person_id and deleted_at is null) then
    raise exception 'Confirm the account email and verify the existing person record first';
  end if;
  insert into public.profiles(id,member_id,status) values(account_id, person_id, 'ACTIVE');
  insert into public.user_roles(user_id,role) values(account_id,'SUPER_ADMIN');
end $bootstrap$;
commit;
```

Sign in, verify the profile, and invite a second trusted administrator using the application. Keep this procedure restricted to infrastructure owners. Family records do not require Auth accounts.

## 4. Deploy the frontend

Import the repository into Vercel. Select Vite, use npm ci to install, npm run build to build, and dist as the output directory. Define VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for each environment. Redeploy when either changes. Add the family domain in Vercel and apply its listed DNS records. Confirm HTTPS, deep links, access-denied behavior, language switching, signed file access and auth redirects on the final domain. Upload a family-authorized hero photo only after reviewing visibility and consent.

[Deploying Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Vercel environment settings](https://vercel.com/docs/environment-variables/managing-environment-variables)

## 5. Backup, recovery and rollback

Enable daily database backups on a plan providing the required retention. Review the additional price and retention of point-in-time recovery if needed. Database backups cover file metadata. Back up the private Storage **objects** separately using encrypted restricted storage. Keep migrations, functions, verified deployment references, provider configuration and secrets recovery procedures as part of your recovery plan. Avoid logging emails, tokens, private URLs or genealogy in monitoring services.

For a restore drill, select a backup, restore into an isolated project, disable outgoing mail and schedules, restore object contents and paths, reapply secrets, then verify account counts, role constraints, tree connections, file hashes, visibility, a signed photo request, and a denied anonymous read. Record the restore point, elapsed time, and any missing objects. Never point the production domain at a drill.

For rollback, pause the reminder jobs, record deployment IDs and the migration version, restore the previous compatible frontend/functions, and apply a reviewed corrective migration. If committed data is corrupted, restore to a new project, reconcile changes and files since the backup, recheck permissions, then switch configuration and resume delivery. Keep monitoring duplicate and failed deliveries after resumption.

[Supabase backups and restoration](https://supabase.com/docs/guides/platform/backups) · [Scheduling Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)

## Release checks

- Test each role in staging, including suspension, minor masking and administrative access.
- Confirm a real email in each language and check reply/sender domains.
- Verify the recurring jobs, failed deliveries, backup retention and alert recipients.
- Run all automated gates and a keyboard/screen-reader pass. Review [security checks](SECURITY_REVIEW.md) before uploading private records.
- Verify the organisation can access and recover its Vercel, Supabase, Resend and DNS accounts.
