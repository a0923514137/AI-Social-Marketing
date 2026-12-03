import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {createVipApi} from "./api.mjs";
import {createStore} from "./store.mjs";
const url=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
const origin="https://a0923514137.github.io";
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const admin=async(req:Request)=>{
 const auth=req.headers.get("authorization")||"";
 if(!auth.startsWith("Bearer "))return false;
 const client=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:u,error:e}=await client.auth.getUser(auth.slice(7));
 if(e||!u.user)return false;
 const {data,error}=await db.from("arsenal_admins").select("user_id").eq("user_id",u.user.id).maybeSingle();
 return !error&&data?.user_id===u.user.id;
};
const api=createVipApi({store:createStore(db),admin,origin});
Deno.serve(async(req)=>{
 const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,content-type,apikey","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin"};
 if(req.headers.get("origin")!==origin)return new Response(null,{status:403});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const u=new URL(req.url);
 u.pathname=u.pathname.replace(/^.*?\/vip-arsenal(?=\/|$)/,"");
 const response=await api(new Request(u,req));
 const headers=new Headers(response.headers);
 for(const [k,v] of Object.entries(cors))headers.set(k,v);
 return new Response(response.body,{status:response.status,headers});
});