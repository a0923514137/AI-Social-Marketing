import test from "node:test";import assert from "node:assert";
import {wizard} from "./wizard.mjs";
function harness(){
 const sent=[];let state=null;const calls={preview:0,execute:0};
 const rule={platform:"threads",account_id:"111",post_id:"222",keyword:"追",enabled:true};
 const deps={actor:1,owner:async()=>"u",load:async()=>state,
  save:async(a,s)=>{state=s;},clear:async()=>{state=null;},
  latest:async()=>[],manage:async()=> [rule],
  backfill:{preview:async()=>{calls.preview++;return {scanned:10,candidates:[{comment_id:"9",author_username:"fan",text:"追"}]};},
   execute:async(a,r,ids)=>{calls.execute++;assert.deepEqual(ids,["9"]);return {sent:1,skipped:0,failed:0};}},
  send:async(msg)=>{sent.push(msg);}};
 return {sent,calls,deps};
}
test("wizard backfill: choose rule, preview, confirm, execute",async()=>{
 const h=harness();
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 assert.equal(h.calls.preview,1);
 assert.match(h.sent.at(-1),/命中 1 則待補回/);
 await wizard({...h.deps,text:"確認補掃"});
 assert.equal(h.calls.execute,1);
 assert.match(h.sent.at(-1),/補掃完成：成功 1、略過 0、失敗 0/);});
test("wizard backfill: no candidates stops before confirm",async()=>{
 const h=harness();h.deps.backfill.preview=async()=>({scanned:5,candidates:[]});
 await wizard({...h.deps,text:"補掃舊留言"});
 await wizard({...h.deps,text:"1. Threads｜追｜啟用"});
 assert.match(h.sent.at(-1),/沒有需要補回/);assert.equal(h.calls.execute,0);});
