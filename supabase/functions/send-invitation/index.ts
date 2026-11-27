import {
  digest,
  env,
  handle,
  PublicError,
  service,
  user,
  z,
} from "../_shared/runtime.ts";
import { sendEmail } from "../_shared/mail.ts";
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send"),
    email: z.string().trim().email(),
    member_id: z.string().uuid(),
    role: z.enum(["FAMILY_MEMBER", "FAMILY_ADMIN", "SUPER_ADMIN"]),
  }),
  z.object({ action: z.literal("resend"), id: z.string().uuid() }),
  z.object({ action: z.literal("revoke"), id: z.string().uuid() }),
]);
handle(async (req) => {
  const caller = await user(req);
  const db = service();
  const quota = await db.rpc("take_invitation_attempt", {
    caller_id: caller.id,
  });
  if (quota.error) throw new PublicError(403, "Access denied.");
  if (!quota.data) {
    throw new PublicError(
      429,
      "Too many requests. Please wait before trying again.",
    );
  }
  const body = schema.parse(await req.json());
  const token = Array.from(
    crypto.getRandomValues(new Uint8Array(32)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const { data, error } = await db.rpc("manage_invitation", {
    actor_id: caller.id,
    operation: body.action,
    target_email: body.action === "send" ? body.email : null,
    target_member: body.action === "send" ? body.member_id : null,
    target_role: body.action === "send" ? body.role : null,
    target_id: body.action === "send" ? null : body.id,
    new_hash: await digest(token),
  });
  if (error) {
    throw new PublicError(
      error.message.includes("rate limit") ? 429 : 409,
      "Invitation unavailable. Check permissions, duplicates, and request limits.",
    );
  }
  if (body.action !== "revoke") {
    const url = new URL("/accept-invite", env("SITE_URL"));
    url.hash = new URLSearchParams({ token, email: data.email }).toString();
    await sendEmail({
      to: data.email,
      subject: "Parethazhathu Family · കുടുംബ ക്ഷണം",
      body:
        "You are invited to the private family archive. This link expires in 24 hours. സ്വകാര്യ കുടുംബ ശേഖരത്തിലേക്ക് സ്വാഗതം. ഈ ലിങ്ക് 24 മണിക്കൂർ വരെ ഉപയോഗിക്കാം.",
      href: url.href,
      label: "Accept invitation · ക്ഷണം സ്വീകരിക്കുക",
      key: "invite-" + data.id + "-" + (await digest(token)).slice(0, 20),
    });
  }
  return { id: data.id, status: data.status };
});
