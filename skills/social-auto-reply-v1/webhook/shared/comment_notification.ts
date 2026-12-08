// Independent, at-most-once notification; no reply-path writes.
export function notifyComment(platform: string, id: string, author: string, message: string, timestamp?: unknown) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN"), chat = Deno.env.get("R53_TELEGRAM_CHAT_ID"), base = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (Deno.env.get("SOCIAL_TELEGRAM_ENABLED") !== "true" || !token || !chat || !base || !service) return;
  const run = async () => {
    const url = base + "/rest/v1/social_comment_notifications";
    const headers = {apikey:service, Authorization:"Bearer "+service,"Content-Type":"application/json"};
    const control = async () => {
      const res = await fetch(base+"/rest/v1/social_notification_switch?singleton=eq.true&select=enabled,activated_at,last_update",{headers,signal:AbortSignal.timeout(5000)});
      if (!res.ok) throw Error("notification_switch_unavailable");
      const rows = await res.json();
      return rows.length === 1 && rows[0].enabled === true ? rows[0] : null;
    };
    const active = await control();
    if (!active) return;
    const t = typeof timestamp === "number" ? timestamp * 1000 : Date.parse(String(timestamp));
    if (platform === "threads" && !Number.isFinite(t)) return;
    if (Number.isFinite(t) && t < Date.parse(active.activated_at)) return;
    const claim = await fetch(url+"?on_conflict=platform,comment_id",{method:"POST",headers:{...headers,Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({platform,comment_id:id}),signal:AbortSignal.timeout(5000)});
    if (!claim.ok) throw Error("notification_claim_failed");
    if (!(await claim.json()).length) return;
    let state = "uncertain";
    try {
      const current = await control();
      if (!current || current.last_update !== active.last_update) {
        state = "failed";
      } else {
      const label = platform === "facebook" ? "🔴 FB" : platform === "instagram" ? "🟢 IG" : "🟡 Threads";
      const response = await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chat,text:label+"｜新留言\n留言者："+author.slice(0,150)+"\n留言："+message.slice(0,3000)}),signal:AbortSignal.timeout(8000),redirect:"error"});
      const result = await response.json().catch(()=>null);
      state = response.ok && result?.ok === true ? "sent" : result?.ok === false ? "failed" : "uncertain";
      }
    } catch { /* ambiguous delivery: do not resend */ }
    const q = new URLSearchParams({platform:"eq."+platform,comment_id:"eq."+id});
    const finish = await fetch(url+"?"+q,{method:"PATCH",headers,body:JSON.stringify({state}),signal:AbortSignal.timeout(5000)});
    console.log(JSON.stringify({event:"comment_notification",platform,state,recorded:finish.ok}));
  };
  const runtime = (globalThis as any).EdgeRuntime;
  if (typeof runtime?.waitUntil !== "function") { console.warn("notification_background_unavailable"); return; }
  runtime.waitUntil(run().catch(()=>console.warn("comment_notification_failed")));
}
