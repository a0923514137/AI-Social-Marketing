export function createStore(db){
 const unwrap=({data,error})=>{if(error)throw Error("storage_failure");return data};
 return {
 async consumeRateLimit(req,path){return unwrap(await db.rpc("vip_consume_limit",{p_bucket:"vip:"+path}))===true},
 async setPassword(record){unwrap(await db.from("vip_passwords").upsert(record))},
 async getPassword(month){return unwrap(await db.from("vip_passwords").select("month,hash,enabled,version").eq("month",month).maybeSingle())},
 async saveSession(digest,s){unwrap(await db.from("vip_sessions").insert({digest,month:s.month,version:s.version,expires_at:new Date(s.expiresAt).toISOString()}))},
 async getSession(digest){const s=unwrap(await db.from("vip_sessions").select("month,version,expires_at").eq("digest",digest).maybeSingle());return s?{month:s.month,version:s.version,expiresAt:Date.parse(s.expires_at)}:null},
 async listResources(){return unwrap(await db.from("vip_resources").select("id,title,content,category,published").order("title"))},
 async saveResource(resource){if(resource.id){const {id,...fields}=resource;unwrap(await db.from("vip_resources").update(fields).eq("id",id).select("id").single())}else{unwrap(await db.from("vip_resources").insert(resource))}},
 async listPublishedResources(){return unwrap(await db.from("vip_resources").select("id,title,content,category").eq("published",true).order("title"))}
 };
}
