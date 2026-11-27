import { handle, jobAuth } from "../_shared/runtime.ts";
import { mailSchema, sendEmail } from "../_shared/mail.ts";
handle(async (req) => {
  jobAuth(req);
  return { id: await sendEmail(mailSchema.parse(await req.json())) };
});
