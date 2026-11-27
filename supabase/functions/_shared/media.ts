import { createClient } from "npm:@supabase/supabase-js@2.78.0";
import { z } from "npm:zod@4.6.7";

export const tables = z.enum([
  "member_photos",
  "family_gallery",
  "family_documents",
]);
export type MediaTable = z.infer<typeof tables>;
export const uuid = z.string().uuid();
export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function endpoint(run: (req: Request) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    try {
      if (req.method !== "POST") throw new HttpError(405, "Use POST.");
      return Response.json(await run(req), { headers: cors });
    } catch (error) {
      const status =
        error instanceof HttpError
          ? error.status
          : error instanceof z.ZodError
            ? 400
            : 500;
      if (status === 500)
        console.error(
          "Media operation failed",
          error instanceof Error ? error.name : "error",
        );
      const message =
        error instanceof HttpError
          ? error.message
          : status === 400
            ? "Invalid input."
            : "Media operation failed.";
      return Response.json({ error: message }, { status, headers: cors });
    }
  });
}
export async function clients(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const auth = req.headers.get("Authorization") || "";
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const token = auth.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new HttpError(401, "Sign in required.");
  const { data, error } = await caller.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Sign in required.");
  const { data: active, error: activeError } =
    await caller.rpc("is_active_user");
  if (activeError || !active) throw new HttpError(403, "Access denied.");
  const service = createClient(
    url,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  return { caller, service, storage: service.storage, user: data.user };
}
