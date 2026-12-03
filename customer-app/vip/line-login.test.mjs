import {test} from "node:test";
import assert from "node:assert/strict";
import {createLineLogin} from "./line-login.mjs";
const state="a".repeat(64),verifier="b".repeat(64),sub="U"+"c".repeat(32),nonce="n";
function fixture(overrides={},claims={}){
 let used=false;
 return createLineLogin({channelId:"2012904849",secret:"test",redirectUri:"https://example.com",consumeState:async()=>{if(used)return null;used=true;return nonce;},lookup:async()=>true,issueSession:async()=> "session",fetcher:async(url)=>({ok:true,json:async()=>url.endsWith("/token")?{id_token:"test"}:{iss:"https://access.line.me",aud:"2012904849",nonce,sub,exp:Date.now()/1000+60,...claims}}),...overrides});
}
const input={code:"test",state,verifier};
test("verified member and replay rejection",async()=>{const login=fixture();assert.deepEqual(await login(input),{session:"session",verified:true,paymentEnabled:false});await assert.rejects(login(input),/INVALID_STATE/);});
test("wrong audience",async()=>assert.rejects(fixture({}, {aud:"wrong"})(input),/IDENTITY_INVALID/));
test("wrong nonce",async()=>assert.rejects(fixture({}, {nonce:"wrong"})(input),/IDENTITY_INVALID/));
test("expired token",async()=>assert.rejects(fixture({}, {exp:0})(input),/IDENTITY_INVALID/));
test("unknown member",async()=>assert.rejects(fixture({lookup:async()=>false})(input),/MEMBER_NOT_FOUND/));
test("provider failure",async()=>assert.rejects(fixture({fetcher:async()=>({ok:false})})(input),/TOKEN_EXCHANGE_FAILED/));
test("invalid callback",async()=>assert.rejects(fixture()({...input,state:"bad"}),/INVALID_CALLBACK/));
