const text = (message: string, status = 200) =>
  new Response(message, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });

function equal(a: string, b: string) {
  const encoder = new TextEncoder();
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    diff |= (x[i] || 0) ^ (y[i] || 0);
  }
  return diff === 0;
}

type Change = {
  field?: string;
  value?: {
    item?: string;
    verb?: string;
    id?: string | number;
    comment_id?: string | number;
    from?: { id?: string | number };
  };
};

type Payload = {
  object?: string;
  entry?: Array<{ id?: string | number; changes?: Change[] }>;
};

export async function handleLegacyWebhook(req: Request): Promise<Response> {
  if (req.method === "GET") {
    const verify = Deno.env.get("FB_WEBHOOK_VERIFY_TOKEN") || "";
    const params = new URL(req.url).searchParams;
    const token = params.get("hub.verify_token") || "";
    const challenge = params.get("hub.challenge");
    return verify && params.get("hub.mode") === "subscribe" && token &&
        equal(token, verify) && challenge
      ? text(challenge)
      : text("verification_failed", 403);
  }
  if (req.method !== "POST") return text("method_not_allowed", 405);

  const signature = req.headers.get("x-hub-signature-256") || "";
  if (!/^sha256=[a-f0-9]{64}$/i.test(signature)) {
    console.log("r82_signature_missing_or_malformed");
    return text("invalid_signature", 403);
  }

  const raw = await req.arrayBuffer();
  if (raw.byteLength > 1024 * 1024) return text("payload_too_large", 413);
  let payload: Payload | null;
  try {
    payload = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return text("invalid_json", 400);
  }

  const platform = payload?.object === "instagram"
    ? "instagram"
    : payload?.object === "page"
    ? "facebook"
    : null;
  const secret = platform && Deno.env.get(
    platform === "instagram" ? "IG_APP_SECRET" : "FB_APP_SECRET",
  );
  if (!platform || !secret) {
    console.log("r82_platform_secret_missing_or_unsupported");
    return text("webhook_not_configured", 503);
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const mac = Uint8Array.from(
    signature.slice(7).match(/../g)!,
    (part) => parseInt(part, 16),
  );
  if (!await crypto.subtle.verify("HMAC", key, mac, raw)) {
    console.log("r82_signature_mismatch");
    return text("invalid_signature", 403);
  }

  const instagram = platform === "instagram";
  const account = Deno.env.get(
    instagram ? "IG_BUSINESS_ACCOUNT_ID" : "FB_PAGE_ID",
  ) || "";
  if (!/^\d+$/.test(account) || (instagram && !Deno.env.get("IG_USERNAME"))) {
    return text(instagram ? "missing_ig_config" : "missing_page_id", 503);
  }

  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  const seen = new Set<string>();
  let commentEvents = 0;
  for (const entry of entries) {
    if (String(entry?.id) !== account || !Array.isArray(entry?.changes)) {
      continue;
    }
    for (const change of entry.changes) {
      const value = change?.value;
      if (
        !value ||
        (instagram
          ? change.field !== "comments"
          : change.field !== "feed" || value.item !== "comment" ||
            value.verb !== "add")
      ) continue;
      commentEvents++;
      const id = String((instagram ? value.id : value.comment_id) || "");
      const author = String(value.from?.id || "");
      if (id && author && author !== account) seen.add(id);
    }
  }

  // This endpoint acknowledges existing subscriptions. The unified path owns replies.
  console.log(JSON.stringify({
    event: "r80_meta_webhook_preview",
    platform,
    comment_events: commentEvents,
    unique_comments: seen.size,
    mode: "staging_receive_only",
    sends: 0,
    production: "NO_GO",
  }));
  console.log(JSON.stringify({
    event: "fb_webhook_verified",
    entry_count: entries.length,
    mode: "staging_receive_only",
    sends: 0,
  }));
  return text("EVENT_RECEIVED");
}

if (import.meta.main) Deno.serve(handleLegacyWebhook);
