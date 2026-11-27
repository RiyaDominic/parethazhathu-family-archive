import {
  handle,
  PublicError,
  user,
  userClient,
  z,
} from "../_shared/runtime.ts";
handle(async (req) => {
  await user(req);
  const body = z.object({
    id: z.string().uuid(),
    decision: z.enum(["APPROVED", "REJECTED"]),
    review_note: z.string().max(4000).optional(),
    value: z.string().max(16000).optional(),
  }).parse(await req.json());
  const { error } = await userClient(req).rpc("review_correction", {
    target_id: body.id,
    result: body.decision,
    reviewer_note: body.review_note ?? null,
    revised_value: body.value ?? null,
  });
  if (error) {
    throw new PublicError(
      409,
      "Correction unavailable. Check permission, field and review status.",
    );
  }
  return { status: body.decision };
});
