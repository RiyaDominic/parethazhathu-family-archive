import { sendEmail } from "./mail.ts";
import { validSignature } from "./webhook.ts";
import { digest } from "./runtime.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
Deno.test("token digest and webhook raw-body signature, tampering, and expiry", async () => {
  assert(
    (await digest("abc")) ===
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    "unexpected SHA256",
  );
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const stamp = "1700000000",
    body = '{"type":"email.bounced"}',
    id = "msg_demo";
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode([id, stamp, body].join(".")),
    ),
  );
  const header = new Headers({
    "svix-timestamp": stamp,
    "svix-id": id,
    "svix-signature": "v1," + btoa(String.fromCharCode(...signature)),
  });
  const signingSecret = "whsec_" + btoa(String.fromCharCode(...secret));
  assert(
    await validSignature(header, body, signingSecret, 1700000000000),
    "valid webhook rejected",
  );
  assert(
    !await validSignature(header, body + " ", signingSecret, 1700000000000),
    "tampering accepted",
  );
  assert(
    !await validSignature(header, body, signingSecret, 1700000500000),
    "stale signature accepted",
  );
});
Deno.test("delivery adapter escapes HTML and reuses idempotency key after provider failure", async () => {
  const previous = globalThis.fetch, seen: string[] = [];
  const fixture = {
    SITE_URL: "https://archive.example.invalid",
    EMAIL_FROM: "archive@example.invalid",
    RESEND_API_KEY: "test-only-key",
  };
  const prior = Object.fromEntries(
    Object.keys(fixture).map((k) => [k, Deno.env.get(k)]),
  );
  try {
    for (const [k, v] of Object.entries(fixture)) Deno.env.set(k, v);
    globalThis.fetch = (_input, init) => {
      seen.push(new Headers(init?.headers).get("Idempotency-Key") || "");
      const payload = JSON.parse(String(init?.body));
      assert(
        payload.html.includes("&lt;name&gt;") &&
          !payload.html.includes("<name>"),
        "unescaped content",
      );
      return Promise.resolve(
        new Response(JSON.stringify({ id: "provider-id" }), {
          status: seen.length === 1 ? 503 : 200,
        }),
      );
    };
    const m = {
      to: "person@example.invalid",
      subject: "Subject",
      body: "For <name>",
      href: fixture.SITE_URL + "/settings",
      label: "Preferences",
      key: "test-fixed-key",
    };
    let failed = false;
    try {
      await sendEmail(m, fixture.EMAIL_FROM);
    } catch {
      failed = true;
    }
    assert(failed, "provider failure lost");
    assert(await sendEmail(m, fixture.EMAIL_FROM) === "provider-id", "missing provider id");
    assert(seen.length === 2 && seen[0] === seen[1], "retry key mismatch");
  } finally {
    globalThis.fetch = previous;
    for (const [k, v] of Object.entries(prior)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});
