import {
  digest,
  env,
  handle,
  PublicError,
  service,
  z,
} from "../_shared/runtime.ts";
import { createClient } from "npm:@supabase/supabase-js@2.78.0";
handle(async (req) => {
  const { email, password, token } = z.object({
    email: z.string().trim().email().transform((v) => v.toLowerCase()),
    password: z.string().min(12).max(128),
    token: z.string().regex(/^[a-f0-9]{64}$/),
  }).parse(await req.json());
  const db = service(), hash = await digest(token);
  const check = await db.from("family_invitations").select("id").eq(
    "email",
    email,
  ).eq("token_hash", hash)
    .eq("status", "PENDING").gt("expires_at", new Date().toISOString())
    .maybeSingle();
  const invalid = () =>
    new PublicError(400, "Invitation unavailable or expired.");
  if (check.error || !check.data) throw invalid();
  // Retry can recover an Auth user created immediately before an interrupted DB transaction.
  const created = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  let uid = created.data.user?.id;
  if (!uid) {
    const auth = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const login = await auth.auth.signInWithPassword({ email, password });
    if (login.error || !login.data.user) throw invalid();
    uid = login.data.user.id;
  }
  const linked = await db.rpc("consume_invitation", {
    signup_user: uid,
    token_digest: hash,
  });
  if (linked.error) throw invalid();
  return { accepted: true };
});
