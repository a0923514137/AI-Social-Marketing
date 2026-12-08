import { management, managementEvent } from "./management.ts";
const j = (x: unknown, s = 200) =>
  new Response(JSON.stringify(x), {
    status: s,
    headers: { "content-type": "application/json" },
  });
export async function handleAdmin(req: Request): Promise<Response> {
  if (req.method !== "POST") return j({ error: "method_not_allowed" }, 405);
  const secret = Deno.env.get("R53_TELEGRAM_WEBHOOK_SECRET") || "";
  const owner = Deno.env.get("R53_TELEGRAM_ADMIN_ID") || "";
  const chat = Deno.env.get("R53_TELEGRAM_CHAT_ID") || "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!secret || !owner || !chat || !service || !url) {
    return j({ error: "not_configured" }, 503);
  }
  if (req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return j({ error: "unauthorized" }, 401);
  }
  let u: any;
  try {
    u = await req.json();
  } catch {
    return j({ error: "invalid_json" }, 400);
  }
  const cb = u?.callback_query, msg = u?.message;
  const sender = String((cb ? cb.from?.id : msg?.from?.id) ?? "");
  const chatId = String((cb ? cb.message?.chat?.id : msg?.chat?.id) ?? "");
  if (sender !== owner || chatId !== chat) return j({ ignored: true });
  if (!Number.isSafeInteger(u?.update_id) || u.update_id < 0) {
    return j({ error: "invalid_update" }, 400);
  }
  const data = typeof cb?.data === "string" ? cb.data : "";
  const event = managementEvent(
    typeof msg?.text === "string" ? msg.text : undefined,
    cb ? data : undefined,
  );
  if (event) {
    try {
      const notificationsEnabled =
        Deno.env.get("SOCIAL_TELEGRAM_ENABLED") === "true";
      const notified = await management(event, {
        base: url,
        service,
        actor: owner,
        chat,
        update: u.update_id,
        bot: Deno.env.get("TELEGRAM_BOT_TOKEN") || "",
        notificationsEnabled,
        callback: typeof cb?.id === "string" ? cb.id : undefined,
      });
      if (notified !== null) {
        return j({
          accepted: true,
          action: event.action,
          notified,
        });
      }
    } catch {
      console.warn("telegram_management_failed");
      return j({ error: "management_failed" }, 502);
    }
  }
  return j({ ignored: true });
}
if (import.meta.main) Deno.serve(handleAdmin);
