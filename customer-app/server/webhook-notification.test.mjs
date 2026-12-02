import test from "node:test";
import assert from "node:assert/strict";
import {notifyComment} from "./webhook-notification.mjs";
for(const platform of ["facebook","instagram","threads"]){
 test(platform+" notification is scoped and deduplicated",async()=>{
 let claimed=false,sent=0;
 const event={platform,account_id:"1",comment_id:"2",author_id:"3",author_username:"visitor",text:"hello"};
 const deps={db:{owner:async()=>({user_id:"member"}),active:async()=>true,token:async()=>"token"},provider:{identity:async()=>({id:"1",username:"owner"}),commentTime:async()=>new Date().toISOString()},claim:async(s)=>{assert.equal(s.user_id,"member");if(claimed)return null;claimed=true;return 123;},send:async(a,t)=>{assert.equal(a,123);assert.ok(t.includes("hello"));sent++;}};
 assert.equal(await notifyComment(event,deps),"sent");
 assert.equal(await notifyComment(event,deps),"disabled_or_duplicate");
 assert.equal(sent,1);
 deps.provider.commentTime=async()=>null;
 assert.equal(await notifyComment(event,deps),"expired_or_unknown");
 deps.db.active=async()=>false;
 assert.equal(await notifyComment(event,deps),"inactive");
 });
}
