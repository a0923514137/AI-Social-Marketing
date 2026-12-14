export function membership(row,now=Date.now()){if(!row||row.revoked)return "blocked";const paid=Date.parse(row.paid_until),trial=Date.parse(row.trial_ends_at);if(paid>now)return "paid";if(trial>now)return "trial";return "expired";}
export async function login(client,provider){if(!["google","custom:line-oauth"].includes(provider))throw Error("Unsupported provider");const {error}=await client.auth.signInWithOAuth({provider,options:{redirectTo:(()=>{const u=new URL(location.href);for(const k of ["code","error","error_code","error_description","state"])u.searchParams.delete(k);u.hash="";return u.href;})()}});if(error)throw error;}
export async function loadMembership(client){const {data,error}=await client.auth.getUser();if(error||!data.user)return null;const r=await client.from("app_subscriptions").select("product_code,trial_ends_at,paid_until,revoked").eq("user_id",data.user.id).eq("product_code","social_auto").maybeSingle();if(r.error)throw r.error;return r.data;}
// 網址參數版拆分判頁：page=member/admin 以 page 為準（與登入回調
// code/error 共存時交換照常進行）；沒帶 page 的舊回調視為會員中心，
// 其餘（含無效 page 值）為公開教學，舊連結不失效。
export function resolvePage(search){const q=new URLSearchParams(search);const p=q.get("page");if(p==="member"||p==="admin")return p;return (q.has("code")||q.has("error"))?"member":"public";}
