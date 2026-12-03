import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {verifyLineMember} from "./line-identity.mjs";
const url=Deno.env.get("SUPABASE_URL")!;
const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const origin="https://a0923514137.github.io";
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(async(req)=>{
 const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,content-type,apikey","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
 const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
 if(req.headers.get("origin")!==origin)return reply({error:"ORIGIN_DENIED"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"METHOD_NOT_ALLOWED"},405);
 const token=req.headers.get("authorization")||"";
 if(!token.startsWith("Bearer "))return reply({error:"AUTH_REQUIRED"},401);
 try{
 const raw=await req.text();
 if(raw.length>8192)return reply({error:"INVALID_REQUEST"},400);
 const body=JSON.parse(raw);
 if(body.action!=="verify")return reply({error:"PAYMENT_DISABLED"},403);
 if(typeof body.providerToken!=="string"||body.providerToken.length>4096)return reply({error:"AUTH_REQUIRED"},401);
 const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 await verifyLineMember({auth:{getUser:()=>client.auth.getUser(token.slice(7))},accessToken:body.providerToken,channelId:"2012904849",findMember:async(sub:string)=>{
 const {data,error}=await db.rpc("arsenal_lookup_line_member",{p_sub:sub});
 if(error)throw new Error("MEMBER_LOOKUP_UNAVAILABLE");
 return data===true?{line_user_id:sub}:null;
 }});
 return reply({verified:true,paymentEnabled:false,amount:60});
 }catch{return reply({error:"MEMBER_VERIFICATION_FAILED"},403);}
});
