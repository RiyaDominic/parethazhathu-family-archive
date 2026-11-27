import { env, service } from "./runtime.ts";
import { sendEmail } from "./mail.ts";
export async function dispatch() {
  const db = service();
  let sent = 0, failed = 0;
  // Bounded duration per invocation. Scheduled workers drain any remaining queue.
  const until = Date.now() + 35000;
  while (Date.now() < until && sent + failed < 25) {
    const { data: delivery, error } = await db.rpc("claim_delivery");
    if (error) throw error;
    if (!delivery) break;
    let providerId = null;
    try {
      providerId = await sendEmail(
        {
          to: delivery.to,
          subject: delivery.subject,
          body: delivery.body,
          href: new URL("/settings", env("SITE_URL")).href,
          label: delivery.lang === "ml"
            ? "അറിയിപ്പ് ക്രമീകരണങ്ങൾ"
            : "Notification preferences",
          key: "family-reminder-" + delivery.id,
        },
        undefined,
        async (proposed) => {
          const frozen = await db.rpc("lock_mail_payload", {
            target_delivery: delivery.id,
            lease: delivery.lease,
            proposed,
          });
          if (frozen.error || !frozen.data) {
            throw new Error("Delivery no longer available");
          }
          return frozen.data;
        },
      );
      sent++;
    } catch {
      failed++;
    }
    const result = await db.rpc("finish_delivery", {
      delivery_id: delivery.id,
      lease: delivery.lease,
      provider_id: providerId,
    });
    if (result.error) throw result.error;
  }
  return { sent, failed };
}
