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

test("plan: keyword contains, self and expired skipped, all hits listed, sent cap 8",()=>{
 const events=[ev("1","我追蹤你了"),ev("2","追",{author_username:"me"}),
  ev("3","追",{comment_time:"2026-01-01T00:00:00Z"}),ev("4","路過"),
  ...Array.from({length:30},(_,i)=>ev(String(10+i),"追"))];
 const plan=planBackfill(events,{rule:{...rule,platform:"threads"},identity,now});
 assert.equal(plan.candidates.length,31);
 assert.equal(plan.limit,8);
 assert.equal(plan.matched,31);
 assert.equal(plan.remaining,0);
 assert.equal(plan.skippedSelf,1);assert.equal(plan.skippedExpired,1);assert.equal(plan.unmatched,1);});

test("plan: facebook lists all hits, sent cap 20",()=>{
 const events=Array.from({length:30},(_,i)=>ev(String(i),"追",{platform:"facebook"}));
 const plan=planBackfill(events,{rule:{...rule,platform:"facebook"},identity,now});
 assert.equal(plan.candidates.length,30);
 assert.equal(plan.limit,BACKFILL_EXECUTE_LIMIT);
 assert.equal(plan.remaining,0);});

test("execute: sequential delay, duplicate skipped, failure does not stop",async()=>{
 const sleeps=[];const order=[];
 const statuses={"1":"sent","2":"duplicate_or_inactive","3":new Error("boom"),"4":"sent"};
 const r=await executeBackfill([ev("1","追"),ev("2","追"),ev("3","追"),ev("4","追")],{
  sleep:async(ms)=>sleeps.push(ms),delayMs:3000,
  processOne:async(e)=>{order.push(e.comment_id);const s=statuses[e.comment_id];if(s instanceof Error)throw s;return s;}});
 assert.deepEqual(order,["1","2","3","4"]);
 assert.deepEqual(sleeps,[3000]);
 assert.deepEqual(r,{attempted:4,sent:2,skipped:1,failed:1,remaining:0,stoppedReason:null,failureReasons:{boom:1},lastError:"boom"});});

test("execute sent cap enforced even if caller passes more",async()=>{
 let n=0;const many=Array.from({length:30},(_,i)=>ev(String(i),"追"));
 const r=await executeBackfill(many,{sleep:async()=>{},processOne:async()=>{n++;return "sent";}});
 assert.equal(n,BACKFILL_EXECUTE_LIMIT);assert.equal(r.sent,BACKFILL_EXECUTE_LIMIT);
 assert.equal(r.remaining,10);assert.equal(r.stoppedReason,"sent_limit");});

test("execute threads sent limit 8 stops, remaining reported",async()=>{
 const progress=[];
 const many=Array.from({length:20},(_,i)=>ev(String(i),"追"));
 const r=await executeBackfill(many,{sleep:async()=>{},limit:8,
  onProgress:async(p)=>progress.push(p),processOne:async()=>"sent"});
 assert.equal(r.attempted,8);assert.equal(r.sent,8);assert.equal(r.remaining,12);
 // Heartbeat before first comment and after every comment.
 assert.deepEqual(progress.map(p=>p.done),[0,1,2,3,4,5,6,7,8]);
 assert.equal(progress[0].phase,"start");});
test("execute 50 hits mostly skipped runs through in one batch, no delay for skips",async()=>{
 const sleeps=[];const progress=[];
 const many=Array.from({length:50},(_,i)=>ev(String(i),"追"));
 const r=await executeBackfill(many,{sleep:async(ms)=>sleeps.push(ms),limit:8,
  onProgress:async(p)=>progress.push(p.done),
  processOne:async(e)=>Number(e.comment_id)<42?"duplicate_or_inactive":"sent"});
 assert.equal(r.attempted,50);assert.equal(r.skipped,42);assert.equal(r.sent,8);
 assert.equal(r.remaining,0);assert.equal(sleeps.length,7);
 assert.equal(progress.length,51);assert.equal(progress[0],0);assert.equal(progress.at(-1),50);});
test("execute time budget stops and reports remaining",async()=>{
 let t=0;const many=Array.from({length:50},(_,i)=>ev(String(i),"追"));
 const r=await executeBackfill(many,{sleep:async()=>{},limit:8,timeBudgetMs:1000,
  now:()=>t,processOne:async()=>{t+=600;return "duplicate_or_inactive";}});
 assert.equal(r.stoppedReason,"time_budget");assert.ok(r.remaining>0);
 assert.equal(r.attempted+r.remaining,50);});

test("plan: 40 hits 28 already replied lists only 12 pending",()=>{
 const events=Array.from({length:40},(_,i)=>ev(String(i),"追"));
 const repliedIds=Array.from({length:28},(_,i)=>String(i));
 const plan=planBackfill(events,{rule:{...rule,platform:"threads"},identity,now,repliedIds});
 assert.equal(plan.matched,40);
 assert.equal(plan.excludedReplied,28);
 assert.equal(plan.pending,12);
 assert.deepEqual(plan.candidates.map(e=>e.comment_id),
  Array.from({length:12},(_,i)=>String(28+i)));});

test("execute pending-only list clears remainder without reprocessing replied",async()=>{
 const events=Array.from({length:40},(_,i)=>ev(String(i),"追"));
 const repliedIds=new Set(Array.from({length:28},(_,i)=>String(i)));
 const plan=planBackfill(events,{rule:{...rule,platform:"threads"},identity,now,repliedIds});
 const progress=[];const processed=[];
 const r=await executeBackfill(plan.candidates,{sleep:async()=>{},limit:20,
  onProgress:async(p)=>progress.push(p.done),
  processOne:async(e)=>{processed.push(e.comment_id);return "sent";}});
 assert.equal(r.attempted,12);assert.equal(r.sent,12);assert.equal(r.skipped,0);
 assert.equal(r.remaining,0);
 assert.deepEqual(processed,Array.from({length:12},(_,i)=>String(28+i)));
 assert.equal(progress.length,13);assert.equal(progress.at(-1),12);});

test("default send delay is 1s",async()=>{
 const {BACKFILL_DELAY_MS}=await import("./backfill.mjs");
 assert.equal(BACKFILL_DELAY_MS,1000);
 const sleeps=[];
 await executeBackfill([ev("1","追"),ev("2","追")],{sleep:async(ms)=>sleeps.push(ms),processOne:async()=>"sent"});
 assert.deepEqual(sleeps,[1000]);});

test("execute hung comment times out, stops batch, reports reason",async()=>{
 const progress=[];
 const many=Array.from({length:25},(_,i)=>ev(String(i),"追"));
 const r=await executeBackfill(many,{sleep:async()=>{},limit:8,itemTimeoutMs:30,
  onProgress:async(p)=>progress.push(p),
  processOne:async(e)=>{if(e.comment_id==="2")await new Promise(()=>{});return "sent";}});
 assert.equal(r.sent,2);assert.equal(r.failed,1);assert.equal(r.attempted,3);
 assert.equal(r.remaining,22);assert.equal(r.stoppedReason,"item_timeout");
 assert.deepEqual(r.failureReasons,{item_timeout:1});assert.equal(r.lastError,"item_timeout");
 assert.equal(progress[0].phase,"start");assert.equal(progress.at(-1).done,3);});

test("execute hung progress send cannot stall batch",async()=>{
 const r=await executeBackfill([ev("1","追"),ev("2","追")],{sleep:async()=>{},
  progressTimeoutMs:20,onProgress:async()=>{await new Promise(()=>{});},
  processOne:async()=>"sent"});
 assert.equal(r.sent,2);assert.equal(r.remaining,0);});

test("execute failure reasons counted by status and error code",async()=>{
 const statuses={"1":"uncertain","2":new Error("database_timeout"),"3":"failed"};
 const r=await executeBackfill([ev("1","追"),ev("2","追"),ev("3","追")],{sleep:async()=>{},
  processOne:async(e)=>{const s=statuses[e.comment_id];if(s instanceof Error)throw s;return s;}});
 // A *_timeout failure stops the batch: the connection may be wedged.
 assert.equal(r.failed,2);assert.equal(r.remaining,1);
 assert.equal(r.stoppedReason,"item_timeout");
 assert.deepEqual(r.failureReasons,{uncertain:1,database_timeout:1});});
