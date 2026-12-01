export function handler(fetcher=fetch){
return async (req)=>{
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(req.method!=="GET")return reply(405,{error:"method_not_allowed"});
 const auth=req.headers.get("authorization")||"";
 if(!/^Bearer [A-Za-z0-9._~+\/=-]{1,4096}$/i.test(auth))return reply(401,{error:"invalid_token"});
 try{
 const token=auth.slice(7);
 const verified=await fetcher("https://api.line.me/oauth2/v2.1/verify?access_token="+encodeURIComponent(token),{redirect:"error",signal:AbortSignal.timeout(5000)});
 if(!verified.ok)return reply(401,{error:"invalid_token"});
 const v=await verified.json();
 if(v.client_id!=="2012904849"||!(v.expires_in>0)||!String(v.scope||"").split(/\s+/).includes("profile"))return reply(401,{error:"invalid_token"});
 const p=await fetcher("https://api.line.me/v2/profile",{headers:{Authorization:auth},redirect:"error",signal:AbortSignal.timeout(5000)});
 if(!p.ok)return reply(401,{error:"invalid_token"});
 const u=await p.json();
 if(typeof u.userId!=="string"||!/^U[0-9a-f]{32}$/i.test(u.userId))return reply(502,{error:"invalid_profile"});
 return reply(200,{sub:u.userId,id:u.userId,name:typeof u.displayName==="string"?u.displayName:"",picture:typeof u.pictureUrl==="string"&&u.pictureUrl.startsWith("https://")?u.pictureUrl:undefined});
 }catch{return reply(502,{error:"upstream_failure"});}
};}
