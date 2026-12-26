// Only imported by Convex and tests. The exact UTF-8 message string is signed, not a re-serialized JSON object.
export type Envelope = { at: number; body: string; mac: string };
const encoder = new TextEncoder();
async function key(secret: string | undefined) {
  if (!secret || secret.length < 32) throw new Error("Missing shared secret");
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
function message(purpose: string, at: number, body: string) {
  return encoder.encode(["lendloop:v1", purpose, String(at), body].join("\n"));
}
export async function seal(
  purpose: string,
  value: unknown,
  secret: string | undefined,
): Promise<Envelope> {
  const at = Date.now(),
    body = JSON.stringify(value);
  const bytes = await crypto.subtle.sign(
    "HMAC",
    await key(secret),
    message(purpose, at, body),
  );
  const mac = Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  return { at, body, mac };
}
export async function open(
  purpose: string,
  input: unknown,
  secret: string | undefined,
): Promise<unknown> {
  if (!input || typeof input !== "object") throw new Error("Invalid envelope");
  const { at, body, mac } = input as Envelope;
  if (
    !Number.isSafeInteger(at) ||
    Math.abs(Date.now() - at) > 300_000 ||
    typeof body !== "string" ||
    body.length > 100_000 ||
    typeof mac !== "string" ||
    !/^[a-f0-9]{64}$/.test(mac)
  )
    throw new Error("Invalid envelope");
  const signature = Uint8Array.from(mac.match(/../g)!, (pair) =>
    parseInt(pair, 16),
  );
  if (
    !(await crypto.subtle.verify(
      "HMAC",
      await key(secret),
      signature,
      message(purpose, at, body),
    ))
  )
    throw new Error("Invalid signature");
  return JSON.parse(body);
}
