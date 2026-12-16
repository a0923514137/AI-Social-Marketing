import test from "node:test";import assert from "node:assert";
import {withTimeout} from "./timeout.mjs";
import {webhookDb} from "./webhook-db.mjs";

test("withTimeout resolves fast work and rejects hung work with label",async()=>{
 assert.equal(await withTimeout(async()=>42,1000,"database"),42);
 await assert.rejects(withTimeout(()=>new Promise(()=>{}),20,"database"),
  /database_timeout/);});

test("webhookDb hung rpc times out instead of stalling",async()=>{
 const client={rpc:()=>new Promise(()=>{})};
 const db=webhookDb(client,new Uint8Array(32),{timeoutMs:20});
 await assert.rejects(db.claim(
  {user_id:"u",platform:"threads",account_id:"111"},
  {post_id:"222",comment_id:"9"},{keyword:"追",reply:"謝謝"}),
  /database_timeout/);});
