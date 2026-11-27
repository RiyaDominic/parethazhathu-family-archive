const decode = (value: string) =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
export async function validSignature(
  headers: Headers,
  body: string,
  secret: string,
  now = Date.now(),
) {
  const id = headers.get("svix-id"), stamp = headers.get("svix-timestamp");
  const signatures = headers.get("svix-signature") || "";
  if (
    !id || !stamp || !/^\d+$/.test(stamp) ||
    Math.abs(now / 1000 - Number(stamp)) > 300
  ) return false;
  if (!secret.startsWith("whsec_")) {
    throw new Error("Invalid webhook configuration");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    decode(secret.slice(6)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signed = new TextEncoder().encode([id, stamp, body].join("."));
  for (const pair of signatures.split(" ")) {
    const [version, hash] = pair.split(",");
    if (version !== "v1" || !hash || !/^[A-Za-z0-9+/]{43}=$/.test(hash)) {
      continue;
    }
    if (await crypto.subtle.verify("HMAC", key, decode(hash), signed)) {
      return true;
    }
  }
  return false;
}
