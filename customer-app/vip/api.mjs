import {randomBytes,createHash} from "node:crypto";
import {hashPassword,verifyMonthlyPassword,taiwanMonth} from "./password-gate.mjs";
// store must be private, persistent and implement atomic rate limiting.
// admin(request) must validate a trusted server-side administrator identity.
export function createVipApi({store,admin,origin,clock=()=>new Date()}){
 if(!store||typeof admin!=="function"||!origin||new URL(origin).protocol!=="https:")throw Error("invalid configuration");
 const digest=s=>createHash("sha256").update(s).digest("hex");
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 return async function handle(req){
 try{
 const path=new URL(req.url).pathname;
 if(req.method!=="POST"||req.headers.get("origin")!==origin)return json({error:"forbidden"},403);
 if(!["/login","/admin/password","/resources"].includes(path))return json({error:"not_found"},404);
 if(!await store.consumeRateLimit(req,path))return json({error:"rate_limited"},429);
 const raw=await req.text();if(raw.length>4096)return json({error:"invalid"},400);
 let body;try{body=JSON.parse(raw)}catch{return json({error:"invalid"},400)}
 if(!body||typeof body!=="object")return json({error:"invalid"},400);
 const now=clock(),month=taiwanMonth(now);
 if(path==="/admin/password"){
 if(!await admin(req))return json({error:"forbidden"},403);
 if(typeof body.password!=="string"||body.password.length<12||body.password.length>128)return json({error:"invalid_password"},400);
 await store.setPassword({month,hash:hashPassword(body.password),enabled:true,version:randomBytes(16).toString("hex")});
 return json({ok:true,month});
 }
 const record=await store.getPassword(month);
 if(!record||!record.enabled||!record.version)return json({error:"unavailable"},503);
 if(path==="/login"){
 if(!verifyMonthlyPassword(body.password,record,now))return json({error:"invalid_credentials"},401);
 const token=randomBytes(32).toString("hex");
 await store.saveSession(digest(token),{month,version:record.version,expiresAt:now.getTime()+3600000});
 return json({token,expiresIn:3600});
 }
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
 if(!/^[a-f0-9]{64}$/.test(token))return json({error:"unauthorized"},401);
 const session=await store.getSession(digest(token));
 if(!session||session.month!==month||session.version!==record.version||!(session.expiresAt>now.getTime()))return json({error:"unauthorized"},401);
 return json({resources:await store.listPublishedResources()});
 }catch{return json({error:"unavailable"},503)}
 };
}
