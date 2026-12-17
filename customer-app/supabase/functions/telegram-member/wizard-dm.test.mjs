import test from "node:test";import assert from "node:assert";
import {wizard} from "./wizard.mjs";
function harness(platform="instagram",existing=null){
 const sent=[];let state=null;const managed=[];
 const post={platform,account_id:"111",post_id:"222",published_at:"2026-12-17T00:00:00Z",text:"貼文"};
 const rule=existing||{platform,account_id:"111",post_id:"222",keyword:"數位",reply:"舊回覆",enabled:true,dm_enabled:true,dm_message:"舊私訊"};
 const deps={actor:1,owner:async()=>"u",load:async()=>state,
  save:async(a,s)=>{state=s;},clear:async()=>{state=null;},
  latest:async()=>[post],
  manage:async(a,action,r)=>{managed.push({action,rule:r});return action==="list"?[rule]:{ok:true};},
  backfill:{preview:async()=>({scanned:0,candidates:[]}),execute:async()=>({sent:0,skipped:0,failed:0})},
  send:async(msg)=>{sent.push(msg);}};
 const say=(text)=>wizard({...deps,text});
 return {sent,managed,say};
}
async function addFlow(h,platformName){
 await h.say("新增關鍵字");await h.say(platformName);
 await h.say("1. 2026-12-17｜貼文");await h.say("數位");await h.say("已私訊你");
}
test("wizard dm: add instagram rule with dm on and message",async()=>{
 const h=harness("instagram");await addFlow(h,"Instagram");
 assert.match(h.sent.at(-1),/要開私訊嗎/);
 await h.say("開私訊");assert.match(h.sent.at(-1),/請輸入私訊內容/);
 await h.say("這是清單 https://example.com");
 assert.match(h.sent.at(-1),/私訊：開/);
 await h.say("儲存並啟用");
 const call=h.managed.at(-1);assert.equal(call.action,"add_enabled");
 assert.equal(call.rule.dm_enabled,true);
 assert.equal(call.rule.dm_message,"這是清單 https://example.com");
 assert.match(h.sent.at(-1),/設定已更新/);});
test("wizard dm: add facebook rule with dm off",async()=>{
 const h=harness("facebook");await addFlow(h,"Facebook");
 await h.say("不開私訊");assert.match(h.sent.at(-1),/私訊：不開/);
 await h.say("儲存並啟用");
 const call=h.managed.at(-1);assert.equal(call.rule.dm_enabled,false);
 assert.equal(call.rule.dm_message,null);});
test("wizard dm: threads add skips dm question and says unsupported",async()=>{
 const h=harness("threads");await addFlow(h,"Threads");
 assert.match(h.sent.at(-1),/Threads 不支援私訊/);
 await h.say("儲存並啟用");
 const call=h.managed.at(-1);assert.equal(call.rule.dm_enabled,false);});
test("wizard dm: dm message length validated",async()=>{
 const h=harness("instagram");await addFlow(h,"Instagram");
 await h.say("開私訊");await h.say("x".repeat(2001));
 assert.match(h.sent.at(-1),/1至2000字/);
 await h.say("好");await h.say("儲存並啟用");
 assert.equal(h.managed.at(-1).rule.dm_message,"好");});
test("wizard dm: edit reply can turn dm off, message kept server-side",async()=>{
 const h=harness("instagram");
 await h.say("修改回覆");await h.say("1. Instagram｜數位｜啟用｜私訊開");
 await h.say("新回覆");assert.match(h.sent.at(-1),/目前這條私訊是開的/);
 await h.say("不開私訊");
 assert.match(h.sent.at(-1),/關閉私訊不會刪除舊私訊內容/);
 await h.say("確認");
 const call=h.managed.at(-1);assert.equal(call.action,"edit");
 assert.equal(call.rule.reply,"新回覆");assert.equal(call.rule.dm_enabled,false);
 assert.equal(call.rule.dm_message,null);});
test("wizard dm: 修改私訊 turns dm on with new content",async()=>{
 const h=harness("facebook",{platform:"facebook",account_id:"111",post_id:"222",keyword:"數位",enabled:true,dm_enabled:false,dm_message:null});
 await h.say("修改私訊");await h.say("1. Facebook｜數位｜啟用｜私訊關");
 assert.match(h.sent.at(-1),/要開私訊嗎/);
 await h.say("開私訊");await h.say("新私訊內容");await h.say("確認");
 const call=h.managed.at(-1);assert.equal(call.action,"dm");
 assert.equal(call.rule.dm_enabled,true);
 assert.equal(call.rule.dm_message,"新私訊內容");});
test("wizard dm: 修改私訊 on threads explains unsupported, no write",async()=>{
 const h=harness("threads",{platform:"threads",account_id:"111",post_id:"222",keyword:"數位",enabled:true,dm_enabled:false,dm_message:null});
 await h.say("修改私訊");await h.say("1. Threads｜數位｜啟用");
 assert.match(h.sent.at(-1),/Threads 不支援私訊/);
 assert.equal(h.managed.filter(c=>c.action!=="list").length,0);});
