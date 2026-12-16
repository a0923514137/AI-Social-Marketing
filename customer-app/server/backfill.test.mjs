import test from "node:test";import assert from "node:assert";
import {fetchPostComments,planBackfill,executeBackfill,BACKFILL_EXECUTE_LIMIT} from "./backfill.mjs";
const now=new Date("2026-12-16T00:00:00Z");
const rule={keyword:"追",reply:"感謝追蹤",enabled:true};
const identity={id:"111",username:"me"};
const ev=(id,text,extra={})=>({platform:"threads",account_id:"111",post_id:"222",comment_id:id,author_id:null,author_username:"fan"+id,comment_time:"2026-12-15T00:00:00Z",text,...extra});

test("fetch threads replies, nested and own replies dropped",async()=>{
 const calls=[];
 const fetcher=async(url)=>{calls.push(String(url));return {ok:true,json:async()=>({data:[
  {id:"1",text:"追",timestamp:"2026-12-15T00:00:00Z",username:"fan",replied_to:{id:"222"}},
  {id:"2",text:"追",timestamp:"2026-12-15T00:00:00Z",username:"fan",replied_to:{id:"999"}},
  {id:"3",text:"追",timestamp:"2026-12-15T00:00:00Z",username:"me",is_reply_owned_by_me:true,replied_to:{id:"222"}}
 ]})};};
 const rows=await fetchPostComments({platform:"threads",account_id:"111"},"222","tok",{fetcher});
 assert.equal(rows.length,1);assert.match(calls[0],/graph\.threads\.net\/v1\.0\/222\/replies/);
 assert.match(calls[0],/limit=50/);});

test("fetch FB comments fields and nested drop",async()=>{
 const fetcher=async()=>({ok:true,json:async()=>({data:[
  {id:"111_1",message:"我要軍火庫",created_time:"2026-12-15T00:00:00Z",from:{id:"999"}},
  {id:"111_2",message:"軍火庫",created_time:"2026-12-15T00:00:00Z",from:{id:"998"},parent:{id:"111_1"}}
 ]})});
 const rows=await fetchPostComments({platform:"facebook",account_id:"111"},"111_222","tok",{fetcher});
 assert.equal(rows.length,1);assert.equal(rows[0].author_id,"999");});

test("plan: keyword contains, self and expired skipped, threads cap 8 with remaining",()=>{
 const events=[ev("1","我追蹤你了"),ev("2","追",{author_username:"me"}),
  ev("3","追",{comment_time:"2026-01-01T00:00:00Z"}),ev("4","路過"),
  ...Array.from({length:30},(_,i)=>ev(String(10+i),"追"))];
 const plan=planBackfill(events,{rule:{...rule,platform:"threads"},identity,now});
 assert.equal(plan.candidates.length,8);
 assert.equal(plan.limit,8);
 assert.equal(plan.matched,31);
 assert.equal(plan.remaining,23);
 assert.equal(plan.skippedSelf,1);assert.equal(plan.skippedExpired,1);assert.equal(plan.unmatched,1);});

test("plan: facebook cap 20",()=>{
 const events=Array.from({length:30},(_,i)=>ev(String(i),"追",{platform:"facebook"}));
 const plan=planBackfill(events,{rule:{...rule,platform:"facebook"},identity,now});
 assert.equal(plan.candidates.length,BACKFILL_EXECUTE_LIMIT);
 assert.equal(plan.remaining,10);});

test("execute: sequential delay, duplicate skipped, failure does not stop",async()=>{
 const sleeps=[];const order=[];
 const statuses={"1":"sent","2":"duplicate_or_inactive","3":new Error("boom"),"4":"sent"};
 const r=await executeBackfill([ev("1","追"),ev("2","追"),ev("3","追"),ev("4","追")],{
  sleep:async(ms)=>sleeps.push(ms),delayMs:3000,
  processOne:async(e)=>{order.push(e.comment_id);const s=statuses[e.comment_id];if(s instanceof Error)throw s;return s;}});
 assert.deepEqual(order,["1","2","3","4"]);
 assert.deepEqual(sleeps,[3000,3000,3000]);
 assert.deepEqual(r,{attempted:4,sent:2,skipped:1,failed:1});});

test("execute cap enforced even if caller passes more",async()=>{
 let n=0;const many=Array.from({length:30},(_,i)=>ev(String(i),"追"));
 const r=await executeBackfill(many,{sleep:async()=>{},processOne:async()=>{n++;return "sent";}});
 assert.equal(n,BACKFILL_EXECUTE_LIMIT);assert.equal(r.sent,BACKFILL_EXECUTE_LIMIT);});

test("execute threads limit 8 and progress every 5",async()=>{
 const progress=[];
 const many=Array.from({length:20},(_,i)=>ev(String(i),"追"));
 const r=await executeBackfill(many,{sleep:async()=>{},limit:8,
  onProgress:async(p)=>progress.push(p),processOne:async()=>"sent"});
 assert.equal(r.attempted,8);assert.equal(r.sent,8);
 assert.deepEqual(progress.map(p=>p.done),[5]);
 assert.equal(progress[0].total,8);});
