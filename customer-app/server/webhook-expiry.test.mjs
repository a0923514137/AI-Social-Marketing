import test from "node:test";
import assert from "node:assert/strict";
import {processComment,commentWithinExpiry} from "./webhook-delivery.mjs";
import {metaReplyProvider} from "./webhook-provider.mjs";
for(const platform of ["facebook","instagram","threads"]){
 for(const kind of ["valid","old","unknown","future","expired_post","duplicate"]){
 test(platform+" "+kind,async()=>{
 const owner={user_id:"u",platform,account_id:"1"};
 const event={...owner,post_id:"2",comment_id:"3",author_id:"4",author_username:"other",text:"AI"};
 let claims=0,sends=0;
 const db={owner:async()=>owner,active:async()=>true,token:async()=>"mock",rules:async()=>[{...owner,post_id:"2",keyword:"AI",reply:"ok",enabled:true}],claim:async()=>{claims++;return !["expired_post","duplicate"].includes(kind)},finish:async()=>{}};
 const time=kind==="unknown"?null:kind==="old"?"2000-01-01T00:00:00Z":kind==="future"?"2999-01-01T00:00:00Z":new Date(Date.now()-60000).toISOString();
 const provider={identity:async()=>({id:"1",username:"owner"}),commentTime:async()=>time,reply:async()=>{sends++;return {status:"sent",id:"5"}}};
 await processComment(event,{db,provider});
 assert.equal(sends,kind==="valid"?1:0);
 assert.equal(claims,["unknown","old","future"].includes(kind)?0:1);
 });
 }
 test(platform+" provider timestamp",async()=>{
 const field=platform==="facebook"?"created_time":"timestamp";
 const time="2026-12-01T00:00:00Z";
 const provider=metaReplyProvider(async url=>{assert.ok(String(url).includes("fields=id,"+field));return {ok:true,json:async()=>({id:"3",[field]:time})}});
 assert.equal(await provider.commentTime({platform},{comment_id:"3"},"mock"),time);
 });
}
test("calendar month end boundary",()=>{
 assert.equal(commentWithinExpiry("2026-01-31T00:00:00Z",new Date("2026-04-29T23:59:59Z")),true);
 assert.equal(commentWithinExpiry("2026-01-31T00:00:00Z",new Date("2026-04-30T00:00:00Z")),false);
});
