// Shared webhook ingress: authenticate raw bytes before processing any event.
export async function verifyWebhook(raw,signature,secret){
 if(!secret||!/^sha256=[a-f0-9]{64}$/i.test(signature||"")||raw.byteLength>1048576)return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
 return crypto.subtle.verify("HMAC",key,Uint8Array.from(signature.slice(7).match(/../g),x=>parseInt(x,16)),raw);
}
export function parseMetaComments(body){
 const platform=body?.object==="page"?"facebook":body?.object==="instagram"?"instagram":null;
 if(!platform)return [];
 const out=[];
 for(const e of Array.isArray(body.entry)?body.entry:[]){
 const account=typeof e.id==="string"?e.id:"";if(!/^\d+$/.test(account))continue;
 for(const c of Array.isArray(e.changes)?e.changes:[]){
 const v=c?.value;if(!v)continue;
 const ig=platform==="instagram";
 if(ig?c.field!=="comments":c.field!=="feed"||v.item!=="comment"||v.verb!=="add")continue;
 const id=ig?v.id:v.comment_id,post=ig?v.media?.id:v.post_id,author=v.from?.id;
 if(typeof id!=="string"||typeof post!=="string"||typeof author!=="string"||!/^\d+$/.test(author)||author===account)continue;
 if(ig?(!/^\d+$/.test(id)||!/^\d+$/.test(post)||v.parent_id||!v.from?.username||v.from?.self_ig_scoped_id===author):(!/^\d+(_\d+)?$/.test(id)||!/^\d+_\d+$/.test(post)||!post.startsWith(account+"_")||(v.parent_id&&v.parent_id!==post)))continue;
 const text=ig?v.text:v.message;if(typeof text!=="string"||!text.trim())continue;
 out.push({platform,account_id:account,post_id:post,comment_id:id,author_id:author,author_username:ig?v.from.username:null,comment_time:v.created_time??v.timestamp??null,text});
 }}
 return out;
}
export function matchMemberRule(event,owner,rules,ownUsername){
 if(!owner?.user_id||owner.platform!==event.platform||owner.account_id!==event.account_id)return null;
 if(["instagram","threads"].includes(event.platform)&&(!ownUsername||event.author_username.toLowerCase()===ownUsername.toLowerCase()))return null;
 return rules.filter(r=>r.enabled===true&&r.user_id===owner.user_id&&r.platform===event.platform&&r.account_id===event.account_id&&r.post_id===event.post_id&&typeof r.keyword==="string"&&r.keyword.trim()&&typeof r.reply==="string"&&r.reply.trim()&&event.text.toLowerCase().includes(r.keyword.trim().toLowerCase())).sort((a,b)=>b.keyword.length-a.keyword.length||a.keyword.localeCompare(b.keyword))[0]||null;
}

export function parseThreadsComments(body){
 const out=[],digits=x=>typeof x==="string"&&/^\d+$/.test(x);
 for(const c of Array.isArray(body?.values)?body.values:[body?.values]){
 const v=c?.value,root=v?.root_post,account=root?.owner_id,post=root?.id;
 if(c?.field!=="replies"||!digits(account)||!digits(post)||!digits(v?.id)||v.replied_to?.id!==post||typeof v.username!=="string"||!v.username.trim()||typeof v.text!=="string"||!v.text.trim()||v.is_reply_owned_by_me===true)continue;
 out.push({platform:"threads",account_id:account,post_id:post,comment_id:v.id,author_id:null,author_username:v.username,comment_time:v.timestamp??null,text:v.text});
 }return out;
}
