import test from "node:test";
import assert from "node:assert/strict";
import {processComment,commentWithinExpiry} from "./webhook-delivery.mjs";
for(const platform of ["facebook","instagram","threads"]){
 test(platform+" replay after ledger cleanup and expired post isolation",async()=>{
 const owner={user_id:"test",platform,account_id:"1"};
 const event={...owner,post_id:"2",comment_id:"3",author_id:"4",author_username:"other",text:"AI"};
 const ledger=new Set(["3"]); let claims=0,sends=0,expiredPost=false;
 let timestamp="2026-08-01T00:00:00+0000";
 const db={owner:async()=>owner,active:async()=>true,token:async()=>"mock",rules:async()=>[{...owner,post_id:"2",keyword:"AI",reply:"ok",enabled:true}],claim:async()=>{claims++;if(expiredPost||ledger.has("3"))return false;ledger.add("3");return true},finish:async()=>{}};
 const provider={identity:async()=>({id:"1",username:"owner"}),commentTime:async()=>timestamp,reply:async()=>{sends++;return {status:"sent",id:"mock"}}};
 // Use a fixed historical timestamp relative to the actual test clock.
 timestamp=new Date(Date.now()-150*86400000).toISOString().replace("Z","+0000");
 ledger.clear();
 assert.equal(await processComment(event,{db,provider}),"comment_expired_or_unknown");
 assert.equal(claims,0);assert.equal(sends,0);assert.equal(ledger.size,0);
 timestamp=new Date(Date.now()-60000).toISOString().replace("Z","+0000");
 expiredPost=true;
 assert.equal(await processComment(event,{db,provider}),"duplicate_or_inactive");
 assert.equal(claims,1);assert.equal(sends,0);assert.equal(ledger.size,0);
 });
}
test("FB Graph timezone and calendar expiry",()=>{
 assert.equal(commentWithinExpiry("2026-08-01T00:00:00+0000",new Date("2026-12-02T00:00:00Z")),false);
 assert.equal(commentWithinExpiry("2026-08-01T00:00:00+0000",new Date("2026-10-31T23:59:59Z")),true);
});
