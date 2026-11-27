import type { Database } from "./database.generated";
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
function connect() {
  if (!configured) throw new Error("Archive connection is not configured");
  return createClient<Database>(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}
// Lazy creation lets the public login explain missing configuration without issuing requests.
let client: ReturnType<typeof connect> | undefined;
export const db = new Proxy({} as ReturnType<typeof connect>, {
  get(_target, property) {
    client ??= connect();
    const value = Reflect.get(client, property);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
