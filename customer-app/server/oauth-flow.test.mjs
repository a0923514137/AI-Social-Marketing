import test from "node:test";
import assert from "node:assert/strict";
import {oauthFlow} from "./oauth-flow.mjs";
import {unseal} from "./security.mjs";
test("callback binds verified accounts to state owner and rejects replay",async()=>{
 const states=new Map(),key=new Uint8Array(32).fill(3);let saved=[],exchanges=0,subscriptions=0;
 const db={active:async u=>u==="a",storeState:async r=>states.set(r.state_hash,r),consumeState:async(h,p)=>{const r=states.get(h);if(r?.platform!==p)return null;states.delete(h);return r;},saveVerifiedAccounts:async r=>{saved=r;}};
 const adapter={authorizationUrl:s=>s,exchangeAndVerify:async()=>{exchanges++;return [{id:"page",token:"secret"}];},subscribeAccount:async account=>{assert.equal(account.id,"page");subscriptions++;return {status:"subscribed"};}};
 const flow=oauthFlow({db,providers:{facebook:adapter,threads:adapter},key});
 await assert.rejects(flow.start("b","facebook"));
 const state=await flow.start("a","facebook");
 await assert.rejects(flow.callback("threads",state,"code"));
 assert.equal(exchanges,0);
 assert.deepEqual(await flow.callback("facebook",state,"code"),{platform:"facebook",count:1,subscriptions:[{account_id:"page",status:"subscribed"}]});
 assert.equal(saved[0].user_id,"a");assert.equal(await unseal(saved[0],saved[0],key),"secret");
 await assert.rejects(flow.callback("facebook",state,"code"));assert.equal(exchanges,1);assert.equal(subscriptions,1);
});
