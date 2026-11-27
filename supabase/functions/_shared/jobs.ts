import { env, jobAuth, PublicError, service, z } from "./runtime.ts";
import { dispatch } from "./dispatch.ts";
import { validSignature } from "./webhook.ts";
export async function dailyReminders(req: Request) {
  jobAuth(req);
  const { data, error } = await service().rpc("queue_daily_reminders");
  if (error) throw error;
  return { created: data, ...await dispatch() };
}
export async function retryDeliveries(req: Request) {
  jobAuth(req);
  return await dispatch();
}
export async function deliveryFeedback(req: Request) {
  const raw = await req.text();
  if (!await validSignature(req.headers, raw, env("RESEND_WEBHOOK_SECRET"))) {
    throw new PublicError(401, "Invalid signature.");
  }
  const event = z.object({
    type: z.string(),
    data: z.object({ email_id: z.string().uuid() }),
  }).parse(JSON.parse(raw));
  if (event.type === "email.bounced" || event.type === "email.complained") {
    const { error } = await service().rpc("record_delivery_feedback", {
      message_id: event.data.email_id,
      feedback: event.type,
    });
    if (error) throw error;
  }
  return { received: true };
}
