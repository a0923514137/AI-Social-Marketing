import test from "node:test";import assert from "node:assert";
import {wizard} from "./wizard.mjs";
function harness(){
 const sent=[];let state=null;const calls={preview:0,execute:0};
 const rule={platform:"threads",account_id:"111",post_id:"222",keyword:"追",enabled:true};
 const deps={actor:1,owner:async()=>"u",load:async()=>state,
  save:async(a,s)=>{state=s;},clear:async()=>{state=null;},
  latest:async()=>[],manage:async()=> [rule],
  backfill:{preview:async()=>{calls.preview++;return {scanned:10,limit:8,candidates:[{comment_id:"9",author_username:"fan",text:"追"}]};},
   execute:async(a,r,ids)=>{calls.execute++;assert.deepEqual(ids,["9"]);return {sent:1,skipped:0,failed:0};}},
  send:async(msg)=>{sent.push(msg);}};
 return {sent,calls,deps};
}
test("wizard backfill: choose rule, preview, confirm, execute",async()=>{
 const h=harness();
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 assert.equal(h.calls.preview,1);
 assert.match(h.sent.at(-1),/命中 1 則，待補回 1 則/);
 await wizard({...h.deps,text:"確認補掃"});
 assert.equal(h.calls.execute,1);
 assert.match(h.sent.at(-1),/補掃完成：成功 1、略過 0、失敗 0/);});
test("wizard backfill: confirm replies started first, runs in background, lock blocks repeat",async()=>{
 const h=harness();const jobs=[];
 let release;h.deps.backfill.execute=async(a,r,ids,onProgress)=>{
  h.calls.execute++;
  await onProgress({done:5,total:8,sent:5,skipped:0,failed:0});
  await new Promise(res=>{release=res;});
  return {sent:8,skipped:0,failed:0};};
 h.deps.schedule=(job)=>{jobs.push(job());};
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 await wizard({...h.deps,text:"確認補掃"});
 // Started message sent before execution finished; webhook can return.
 assert.ok(h.sent.some(m=>/補掃中，待補回 1 則/.test(m)));
 assert.equal(jobs.length,1);
 // Repeat confirm while executing: locked, no parallel execute.
 await wizard({...h.deps,text:"確認補掃"});
 assert.match(h.sent.at(-1),/補掃中，請稍候/);
 assert.equal(h.calls.execute,1);
 release();await jobs[0];
 assert.ok(h.sent.some(m=>/補掃進度：已處理 5\/8/.test(m)));
 assert.match(h.sent.at(-1),/補掃完成：成功 8/);});

test("wizard backfill: preview lists all hits with sent cap note",async()=>{
 const h=harness();
 h.deps.backfill.preview=async()=>({scanned:49,limit:8,
  candidates:Array.from({length:40},(_,i)=>({comment_id:String(i),author_username:"fan"+i,text:"追"}))});
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 assert.match(h.sent.at(-1),/命中 40 則，待補回 40 則/);
 assert.match(h.sent.at(-1),/真正送出最多 8 則/);
 assert.match(h.sent.at(-1),/40\. fan39/);});

test("wizard backfill: execute failure sends failure message and unlocks",async()=>{
 const h=harness();const jobs=[];
 h.deps.backfill.execute=async()=>{throw Error("boom");};
 h.deps.schedule=(job)=>{jobs.push(job());};
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 await wizard({...h.deps,text:"確認補掃"});
 await jobs[0];
 assert.match(h.sent.at(-1),/補掃執行失敗或逾時/);
 // Unlocked: next input is not met with the executing lock message.
 await wizard({...h.deps,text:"查看關鍵字"});
 assert.doesNotMatch(h.sent.at(-1),/補掃中，請稍候/);});

test("wizard backfill: no candidates stops before confirm",async()=>{
 const h=harness();h.deps.backfill.preview=async()=>({scanned:5,candidates:[]});
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 assert.match(h.sent.at(-1),/沒有需要補回/);assert.equal(h.calls.execute,0);});

test("wizard backfill: preview excludes already replied, lists pending only",async()=>{
 const h=harness();
 h.deps.backfill.preview=async()=>({scanned:49,limit:8,matched:40,excludedReplied:28,
  candidates:Array.from({length:12},(_,i)=>({comment_id:String(28+i),author_username:"fan"+(28+i),text:"追"}))});
 h.deps.backfill.execute=async(a,r,ids)=>{h.calls.execute++;
  assert.deepEqual(ids,Array.from({length:12},(_,i)=>String(28+i)));
  return {sent:8,skipped:0,failed:0,remaining:4};};
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 assert.match(h.sent.at(-1),/命中 40 則，待補回 12 則/);
 assert.match(h.sent.at(-1),/已排除已回覆 28 則/);
 assert.match(h.sent.at(-1),/1\. fan28/);
 assert.doesNotMatch(h.sent.at(-1),/fan0：/);
 await wizard({...h.deps,text:"確認補掃"});
 assert.equal(h.calls.execute,1);
 assert.match(h.sent.at(-1),/還有剩餘 4 則/);});

test("wizard backfill: hung execute hits watchdog, notifies reason, unlocks",async()=>{
 const h=harness();const jobs=[];
 h.deps.backfill.execute=async()=>{await new Promise(()=>{});};
 h.deps.schedule=(job)=>{jobs.push(job());};
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 await wizard({...h.deps,text:"確認補掃",jobTimeoutMs:30});
 await jobs[0];
 assert.match(h.sent.at(-1),/補掃執行失敗或逾時（原因：backfill_job_timeout）/);
 await wizard({...h.deps,text:"查看關鍵字"});
 assert.doesNotMatch(h.sent.at(-1),/補掃中，請稍候/);});

test("wizard backfill: heartbeat throttled, completion shows reasons and stop cause",async()=>{
 const h=harness();const jobs=[];
 h.deps.backfill.execute=async(a,r,ids,onProgress)=>{
  for(let i=0;i<=10;i++)await onProgress({phase:i?"item":"start",done:i,total:25,sent:2,skipped:0,failed:1});
  return {sent:2,skipped:0,failed:1,remaining:22,stoppedReason:"item_timeout",failureReasons:{item_timeout:1}};};
 h.deps.schedule=(job)=>{jobs.push(job());};
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 await wizard({...h.deps,text:"確認補掃",heartbeatMs:60000});
 await jobs[0];
 assert.equal(h.sent.filter(m=>/補掃進度/.test(m)).length,1);
 assert.match(h.sent.at(-1),/失敗原因：item_timeout×1/);
 assert.match(h.sent.at(-1),/有一則請求逾時/);
 assert.match(h.sent.at(-1),/剩餘 22 則/);});
