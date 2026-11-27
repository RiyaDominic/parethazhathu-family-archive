import { env, service, z } from "./runtime.ts";
export const mailSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(8000),
  href: z.string().url(),
  label: z.string().max(160),
  key: z.string().min(1).max(200),
});
type Mail = z.infer<typeof mailSchema>;
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]!),
  );
async function senderAddress() {
  const { data, error } = await service().from("family_settings").select(
    "sender_email",
  ).limit(1).maybeSingle();
  if (error) throw error;
  return data?.sender_email
    ? z.string().email().parse(data.sender_email)
    : env("EMAIL_FROM");
}
interface Envelope {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
}
export async function sendEmail(
  mail: Mail,
  sender?: string,
  freeze?: (envelope: Envelope) => Promise<Envelope>,
) {
  mailSchema.parse(mail);
  if (new URL(mail.href).origin !== new URL(env("SITE_URL")).origin) {
    throw new Error("Invalid link origin");
  }
  const html =
    '<main style="max-width:560px;margin:auto;padding:24px;background:#f8f6f0;color:#173d35;font:18px/1.65 Georgia,serif"><h1 style="font-size:26px">' +
    escape(mail.subject) + "</h1><p>" + escape(mail.body) + '</p><a href="' +
    escape(mail.href) + '">' + escape(mail.label) + "</a></main>";
  const proposed = {
    from: sender ?? await senderAddress(),
    to: [mail.to],
    subject: mail.subject,
    text: mail.body + "\n\n" + mail.label + ": " + mail.href,
    html,
  };
  const envelope = freeze ? await freeze(proposed) : proposed;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env("RESEND_API_KEY"),
      "Content-Type": "application/json",
      "Idempotency-Key": mail.key,
    },
    body: JSON.stringify(envelope),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error("Provider rejected email: " + response.status);
  }
  return z.object({ id: z.string().min(1) }).parse(await response.json()).id;
}
