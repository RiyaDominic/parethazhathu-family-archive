// Disposable integration fixture. No production routing, data, or external email.
import pg from "pg";
import { httpHandler } from "../../functions/_shared/runtime.ts";
import {
  dailyReminders,
  deliveryFeedback,
  retryDeliveries,
} from "../../functions/_shared/jobs.ts";
function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error(detail);
}
function reply(data: unknown, status = 200) {
  return Response.json(data, { status });
}
Deno.test("HTTP contract: queue, ambiguous acceptance, replay, retry and signed bounce use real PostgreSQL", async () => {
  const dbUrl = Deno.env.get("ARCHIVE_HTTP_TEST_DB");
  if (!dbUrl || !["localhost", "127.0.0.1"].includes(new URL(dbUrl).hostname)) {
    throw new Error(
      "Set ARCHIVE_HTTP_TEST_DB to a disposable loopback PostgreSQL database with migrations applied.",
    );
  }
  const db = new pg.Client({ connectionString: dbUrl });
  await db.connect();
  const fetchOriginal = globalThis.fetch;
  const providerId = crypto.randomUUID(),
    user = crypto.randomUUID(),
    person = crypto.randomUUID();
  const captured = new Map<string, string>();
  const fixtureSecret = btoa("integration-fixture-signature-key");
  const routes = new Map([
    ["/functions/v1/daily-reminders", httpHandler(dailyReminders)],
    ["/functions/v1/retry-deliveries", httpHandler(retryDeliveries)],
    ["/functions/v1/resend-webhook", httpHandler(deliveryFeedback)],
  ]);
  const sqlRpc: Record<string, { sql: string; args: string[] }> = {
    queue_daily_reminders: {
      sql: "select public.queue_daily_reminders() as value",
      args: [],
    },
    claim_delivery: {
      sql: "select public.claim_delivery() as value",
      args: [],
    },
    lock_mail_payload: {
      sql: "select public.lock_mail_payload($1,$2,$3) as value",
      args: ["target_delivery", "lease", "proposed"],
    },
    finish_delivery: {
      sql: "select public.finish_delivery($1,$2,$3) as value",
      args: ["delivery_id", "lease", "provider_id"],
    },
    record_delivery_feedback: {
      sql: "select public.record_delivery_feedback($1,$2) as value",
      args: ["message_id", "feedback"],
    },
  };
  let providerCalls = 0;
  const server = Deno.serve({
    hostname: "127.0.0.1",
    port: 0,
    onListen: () => {},
  }, async (req) => {
    const path = new URL(req.url).pathname;
    const route = routes.get(path);
    if (route) return await route(req);
    if (path === "/emails") {
      if (req.headers.get("Authorization") !== "Bearer contract-provider") {
        return reply({}, 401);
      }
      const key = req.headers.get("Idempotency-Key"), body = await req.text();
      if (!key || !JSON.parse(body).html || !JSON.parse(body).text) {
        return reply({}, 422);
      }
      providerCalls++;
      const prior = captured.get(key);
      if (prior && prior !== body) {
        return reply({ error: "payload changed" }, 409);
      }
      captured.set(key, body);
      // Provider accepted the first request, but the caller received a transient error.
      return prior
        ? reply({ id: providerId })
        : reply({ error: "ambiguous upstream result" }, 503);
    }
    if (
      !path.startsWith("/rest/v1/") ||
      req.headers.get("Authorization") !== "Bearer contract-service"
    ) return reply({}, 403);
    if (path === "/rest/v1/family_settings") {
      return reply(
        (await db.query(
          "select sender_email from public.family_settings limit 1",
        )).rows,
      );
    }
    const rpc = sqlRpc[path.replace("/rest/v1/rpc/", "")];
    if (!rpc) return reply({ message: "unsupported fixture request" }, 404);
    const json = await req.json();
    const result = await db.query(rpc.sql, rpc.args.map((k) => json[k]));
    return reply(result.rows[0].value);
  });
  const url = "http://127.0.0.1:" + server.addr.port;
  const settings = {
    SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: "contract-service",
    SITE_URL: url,
    RESEND_API_KEY: "contract-provider",
    EMAIL_FROM: "sender@example.invalid",
    JOB_SECRET: "contract-job",
    RESEND_WEBHOOK_SECRET: "whsec_" + fixtureSecret,
  };
  const original = Object.fromEntries(
    Object.keys(settings).map((k) => [k, Deno.env.get(k)]),
  );
  async function post(
    name: string,
    headers: Record<string, string>,
    body = "{}",
  ) {
    const response = await fetchOriginal(url + "/functions/v1/" + name, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    });
    return { status: response.status, data: await response.json() };
  }
  try {
    await db.query("begin");
    check(
      (await db.query("select count(*) from public.profiles")).rows[0].count ===
        "0",
      "Use an empty disposable database.",
    );
    for (const [k, v] of Object.entries(settings)) Deno.env.set(k, v);
    globalThis.fetch = (input, init) =>
      fetchOriginal(
        input === "https://api.resend.com/emails" ? url + "/emails" : input,
        init,
      );
    await db.query("insert into auth.users(id,email) values($1,$2)", [
      user,
      "receiver@example.invalid",
    ]);
    await db.query(
      "update public.family_settings set hide_living_birth_dates=false,sender_email='verified@example.invalid'",
    );
    await db.query(
      "insert into public.family_members(id,first_name,status,birth_date,birth_date_precision) values($1,'Fixture','LIVING',((now() at time zone 'Asia/Kolkata')::date-interval '40 years')::date,'EXACT')",
      [person],
    );
    await db.query(
      "insert into public.profiles(id,member_id,status) values($1,$2,'ACTIVE')",
      [user, person],
    );
    await db.query(
      "insert into public.user_roles(user_id,role) values($1,'FAMILY_MEMBER')",
      [user],
    );
    const forbidden = await post("daily-reminders", {});
    check(forbidden.status === 403, "Unauthenticated cron request accepted");
    const jobs = { "X-Job-Key": "contract-job" };
    const first = await post("daily-reminders", jobs);
    check(
      first.status === 200 && first.data.created === 1 &&
        first.data.failed === 1,
      "Initial job failed: " + JSON.stringify(first),
    );
    check(
      (await post("daily-reminders", jobs)).data.created === 0,
      "Daily replay created duplicate",
    );
    await db.query(
      "update public.notification_deliveries set next_retry_at=now()-interval '1 second'",
    );
    await db.query(
      "update public.family_settings set sender_email='new-sender@example.invalid'",
    );
    const retried = await post("retry-deliveries", jobs);
    check(
      retried.status === 200 && retried.data.sent === 1 &&
        providerCalls === 2 && captured.size === 1,
      "Unexpected retry: " + JSON.stringify(retried),
    );
    check(
      JSON.parse([...captured.values()][0]).from === "verified@example.invalid",
      "Verified first sender not preserved",
    );
    const row = (await db.query(
      "select status, attempts,provider_message_id from public.notification_deliveries",
    )).rows[0];
    check(
      row.status === "SENT" && row.attempts === 2 &&
        row.provider_message_id === providerId,
      "Missing sent record",
    );
    const raw = JSON.stringify({
      type: "email.bounced",
      data: { email_id: providerId },
    });
    check(
      (await post("resend-webhook", {}, raw)).status === 401,
      "Missing signature accepted",
    );
    const stamp = String(Math.floor(Date.now() / 1000)), id = "msg-fixture";
    const hmac = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(atob(fixtureSecret)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = await crypto.subtle.sign(
      "HMAC",
      hmac,
      new TextEncoder().encode([id, stamp, raw].join(".")),
    );
    const signed = {
      "svix-id": id,
      "svix-timestamp": stamp,
      "svix-signature": "v1," +
        btoa(String.fromCharCode(...new Uint8Array(mac))),
    };
    check(
      (await post("resend-webhook", signed, raw)).status === 200,
      "Valid feedback rejected",
    );
    check(
      (await post("resend-webhook", signed, raw)).status === 200,
      "Feedback replay failed",
    );
    check(
      (await db.query("select status from public.notification_deliveries"))
        .rows[0].status === "BOUNCED",
      "Bounce missing",
    );
    check(
      (await db.query("select count(*) from public.notifications")).rows[0]
        .count === "1",
      "Duplicate notification",
    );
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const [k, v] of Object.entries(original)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
    await server.shutdown();
    await db.query("rollback");
    await db.end();
  }
});
