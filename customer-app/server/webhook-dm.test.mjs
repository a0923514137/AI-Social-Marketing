import test from "node:test";import assert from "node:assert";
import {privateReplyMeta,dmMessageForRule,sendPrivateReplyIfEnabled,processComment} from "./webhook-delivery.mjs";
const ev={platform:"facebook",account_id:"111",post_id:"111_222",comment_id:"333",author_id:"999",author_username:"fan",text:"AI"};
function mockFetch(calls,ok=true){return async(url,opts)=>{calls.push({url,opts});return {ok,status:ok?200:400,json:async()=>ok?{message_id:"m1"}:{error:{code:100}}};};}
test("FB private reply posts to page messages with comment_id recipient",async()=>{
 const calls=[];const r=await privateReplyMeta({platform:"facebook",account_id:"111"},ev,"hello link","tok",mockFetch(calls));
 assert.equal(r.status,"sent");assert.match(calls[0].url,/graph\.facebook\.com\/v22\.0\/111\/messages/);
 assert.deepEqual(JSON.parse(calls[0].opts.body),{recipient:{comment_id:"333"},message:{text:"hello link"}});});
test("IG private reply posts to me/messages with comment_id recipient",async()=>{
 const calls=[];const r=await privateReplyMeta({platform:"instagram",account_id:"178"}, {...ev,platform:"instagram"},"hi","tok",mockFetch(calls));
 assert.equal(r.status,"sent");assert.match(calls[0].url,/\/me\/messages/);});
test("Threads private reply unsupported",async()=>{
 await assert.rejects(()=>privateReplyMeta({platform:"threads",account_id:"1"},ev,"hi","tok",mockFetch([])));});
test("dm gate: disabled by default, dm_message preferred, reply fallback",()=>{
 assert.equal(dmMessageForRule({reply:"pub"}),null);
 assert.equal(dmMessageForRule({reply:"pub",dm_enabled:true}),"pub");
 assert.equal(dmMessageForRule({reply:"pub",dm_enabled:true,dm_message:"dm link"}),"dm link");});
function harness({claimDm=true,dmOutcome={status:"sent",id:"m1"},platform="facebook"}={}){
 const calls={dm:0,finishDm:[],finish:[]};
 const rule={user_id:"u",platform,account_id:"111",post_id:"111_222",keyword:"AI",reply:"pub",enabled:true,dm_enabled:true,dm_message:"dm link"};
 const db={owner:async()=>({user_id:"u",platform,account_id:"111"}),active:async()=>true,token:async()=>"tok",
  rules:async()=>[rule],claim:async()=>true,finish:async(s,id,o)=>calls.finish.push(o),
  claimDm:async()=>claimDm,finishDm:async(s,id,o)=>calls.finishDm.push(o)};
 const provider={identity:async()=>({id:"111",username:"me"}),commentTime:async()=>new Date().toISOString(),
  reply:async()=>({status:"sent",id:"r1"}),privateReply:async()=>{calls.dm++;if(dmOutcome instanceof Error)throw dmOutcome;return dmOutcome;}};
 return {calls,db,provider,event:{...ev,platform}};}
test("public sent then DM sent, outcomes recorded separately",async()=>{
 const h=harness();assert.equal(await processComment(h.event,{db:h.db,provider:h.provider}),"sent");
 assert.equal(h.calls.dm,1);assert.deepEqual(h.calls.finishDm,[{status:"sent",id:"m1"}]);});
test("DM failure does not change public outcome",async()=>{
 const h=harness({dmOutcome:new Error("boom")});assert.equal(await processComment(h.event,{db:h.db,provider:h.provider}),"sent");
 assert.deepEqual(h.calls.finishDm,[{status:"uncertain"}]);});
test("duplicate DM claim does not resend",async()=>{
 const h=harness({claimDm:false});await processComment(h.event,{db:h.db,provider:h.provider});assert.equal(h.calls.dm,0);});
test("Threads never calls DM",async()=>{
 const h=harness({platform:"threads"});await processComment(h.event,{db:h.db,provider:h.provider});assert.equal(h.calls.dm,0);});

test("prepared batch context skips per-comment lookups, claim still runs",async()=>{
 const h=harness();let lookups=0,claims=0;
 const boom=async()=>{lookups++;throw Error("should not be called");};
 h.db.owner=boom;h.db.active=boom;h.db.token=boom;h.db.rules=boom;
 h.provider.identity=boom;h.provider.commentTime=boom;
 const origClaim=h.db.claim;h.db.claim=async(...a)=>{claims++;return origClaim(...a);};
 const rule={user_id:"u",platform:"facebook",account_id:"111",post_id:"111_222",keyword:"AI",reply:"pub",enabled:true,dm_enabled:true,dm_message:"dm link"};
 const prepared={scope:{user_id:"u",platform:"facebook",account_id:"111"},token:"tok",identity:{id:"111",username:"me"},rule};
 const event={...h.event,comment_time:new Date().toISOString()};
 assert.equal(await processComment(event,{db:h.db,provider:h.provider,prepared}),"sent");
 assert.equal(lookups,0);assert.equal(claims,1);assert.equal(h.calls.dm,1);});
test("threads container poll starts at 0.5s with short early intervals",async()=>{
 const {replyThreads,THREADS_CONTAINER_POLL_MS}=await import("./webhook-provider.mjs");
 assert.deepEqual(THREADS_CONTAINER_POLL_MS,[500,1000,2000,4000,8000,15000]);
 const sleeps=[];let checks=0;
 const fetcher=async(url)=>{
  const u=String(url);
  if(u.includes("me/threads_publish"))return {ok:true,status:200,json:async()=>({id:"999"})};
  if(u.includes("me/threads"))return {ok:true,status:200,json:async()=>({id:"555"})};
  checks++;return {ok:true,status:200,json:async()=>({status:checks<2?"IN_PROGRESS":"FINISHED"})};};
 const r=await replyThreads({platform:"threads",account_id:"111"},
  {comment_id:"333"},"hi","tok",fetcher,async(ms)=>sleeps.push(ms));
 assert.equal(r.status,"sent");assert.deepEqual(sleeps,[500,1000]);});
