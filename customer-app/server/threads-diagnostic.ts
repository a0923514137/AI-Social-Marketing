import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { unseal } from "./security.mjs";
const origin = "https://a0923514137.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization,content-type,apikey,x-client-info",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json"
};
const json = (v, status = 200)=>new Response(JSON.stringify(v), {
    status,
    headers
  });
Deno.serve(async (req)=>{
  if (req.method === "OPTIONS") return new Response(null, {
    headers
  });
  if (req.method !== "POST" || req.headers.get("origin") !== origin) return json({
    error: "forbidden"
  }, 403);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: {
        persistSession: false
      }
    });
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return json({
      error: "unauthorized"
    }, 401);
    const { data, error } = await db.auth.getUser(jwt);
    if (error || !data.user) return json({
      error: "unauthorized"
    }, 401);
    const { account_id } = await req.json();
    const platform = "threads";
    if (![
      "facebook",
      "instagram",
      "threads"
    ].includes(platform) || typeof account_id !== "string" || !/^\d{1,40}$/.test(account_id)) return json({
      error: "invalid_account"
    }, 400);
    const scope = {
      user_id: data.user.id,
      platform,
      account_id
    };
    const r = await db.rpc("app_read_social_credential", {
      p_user: scope.user_id,
      p_platform: platform,
      p_account: account_id
    });
    if (r.error) throw Error("database_error");
    if (!r.data?.length) return json({
      error: "account_unavailable"
    }, 403);
    const key = Uint8Array.from(atob(Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY") || ""), (c)=>c.charCodeAt(0));
    if (r.data[0].key_version !== "v1") throw Error("key_version");
    const token = await unseal(r.data[0], scope, key);
    const me = await fetch("https://graph.threads.net/v1.0/me?fields=id,username", {
      headers: {
        Authorization: "Bearer " + token
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000)
    });
    const identity = await me.json();
    if (!me.ok || identity.id !== account_id || !identity.username) return json({
      error: "identity_unverified"
    }, 502);
    const rules = await db.from("app_post_rules").select("post_id,keyword").eq("user_id", scope.user_id).eq("platform", "threads").eq("account_id", account_id).eq("enabled", true);
    if (rules.error) throw Error("rules_unavailable");
    async function read(path) {
      const res = await fetch("https://graph.threads.net/v1.0/" + path, {
        headers: {
          Authorization: "Bearer " + token
        },
        redirect: "error",
        signal: AbortSignal.timeout(10000)
      });
      const b = await res.json();
      return {
        res,
        b
      };
    }
    const permissions = await read("me/permissions");
    const results = [];
    for (const rule of rules.data || []){
      if (!/^\d+$/.test(rule.post_id)) continue;
      const { res, b } = await read(rule.post_id + "/replies?fields=id,text,username,timestamp&limit=100");
      results.push({
        post_id: rule.post_id,
        http: res.status,
        error_code: b.error?.code ?? null,
        count: Array.isArray(b.data) ? b.data.length : null,
        matched: Array.isArray(b.data) ? b.data.filter((x)=>typeof x.text === "string" && x.text.includes(rule.keyword)).map((x)=>({
            id: x.id,
            timestamp: x.timestamp,
            self: x.username === identity.username
          })) : [],
        has_more: !!b.paging?.next
      });
    }
    return json({
      identity_verified: true,
      permissions_http: permissions.res.status,
      permissions: Array.isArray(permissions.b.data) ? permissions.b.data.map((x)=>({
          permission: x.permission,
          status: x.status
        })) : null,
      permissions_error: permissions.b.error?.code ?? null,
      results,
      sent: 0
    });
  } catch  {
    return json({
      error: "diagnostic_unavailable"
    }, 503);
  }
});
