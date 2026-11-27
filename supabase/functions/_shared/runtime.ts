import { createClient } from "npm:@supabase/supabase-js@2.78.0";
import { z } from "npm:zod@4.6.7";
export { z };
export function env(key: string) {
  const value = Deno.env.get(key);
  if (!value) throw new Error("Missing configuration: " + key);
  return value;
}
const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};
export const service = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), options);
export function userClient(req: Request) {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    ...options,
    global: {
      headers: { Authorization: req.headers.get("Authorization") || "" },
    },
  });
}
export class PublicError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
export async function user(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(
    /^Bearer /i,
    "",
  );
  if (!token) throw new PublicError(401, "Authentication required.");
  const { data, error } = await service().auth.getUser(token);
  if (error || !data.user) {
    throw new PublicError(401, "Authentication required.");
  }
  return data.user;
}
export function jobAuth(req: Request) {
  if (req.headers.get("X-Job-Key") !== env("JOB_SECRET")) {
    throw new PublicError(403, "Access denied.");
  }
}
export async function digest(input: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
export function httpHandler(run: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    const origin = req.headers.get("Origin");
    const headers = {
      "Access-Control-Allow-Origin":
        Deno.env.get("SITE_URL")?.replace(/\/$/, "") || "",
      "Access-Control-Allow-Headers":
        "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    };
    try {
      if (origin && origin !== headers["Access-Control-Allow-Origin"]) {
        throw new PublicError(403, "Access denied.");
      }
      if (req.method === "OPTIONS") {
        return new Response(null, { status: 204, headers });
      }
      if (req.method !== "POST") {
        throw new PublicError(405, "Method not allowed.");
      }
      return new Response(JSON.stringify(await run(req)), { headers });
    } catch (err) {
      const expected = err instanceof PublicError ||
        err instanceof z.ZodError || err instanceof SyntaxError;
      if (!expected) {
        console.error(
          "Function request failed",
          err instanceof Error ? err.name : "upstream failure",
        );
      }
      const status = err instanceof PublicError
        ? err.status
        : expected
        ? 400
        : 500;
      const message = err instanceof PublicError
        ? err.message
        : expected
        ? "Invalid request."
        : "The request could not be completed.";
      return new Response(JSON.stringify({ error: message }), {
        status,
        headers,
      });
    }
  };
}

export function handle(run: (req: Request) => Promise<unknown>) {
  Deno.serve(httpHandler(run));
}
