import test from "node:test";
import assert from "node:assert/strict";
import {createVipApi} from "./api.mjs";
test("VIP lifecycle, admin restriction, rotation, expiry and rate limit",async()=>{
 let now=new Date("2026-12-03T00:00:00Z"),record,limited=false;
 const sessions=new Map();
 const store={consumeRateLimit:async()=>!limited,setPassword:async r=>{record=r},getPassword:async m=>record?.month===m?record:null,saveSession:async(k,v)=>sessions.set(k,v),getSession:async k=>sessions.get(k),listPublishedResources:async()=>[{title:"test"}]};
 const origin="https://example.test";
 const api=createVipApi({store,origin,admin:async r=>r.headers.get("x-test-admin")==="yes",clock:()=>now});
 const call=(path,body={},headers={})=>api(new Request(origin+path,{method:"POST",headers:{origin,...headers},body:JSON.stringify(body)}));
 const password="test-password-123";
 assert.equal((await call("/admin/password",{password})).status,403);
 assert.equal((await call("/admin/password",{password},{"x-test-admin":"yes"})).status,200);
 assert.equal((await call("/login",{password:"wrong"})).status,401);
 assert.equal((await call("/resources")).status,401);
 const login=await call("/login",{password});assert.equal(login.status,200);
 const auth={authorization:"Bearer "+(await login.json()).token};
 assert.equal((await call("/resources",{},auth)).status,200);
 assert.equal((await call("/admin/password",{password:"new-password-123"},{"x-test-admin":"yes"})).status,200);
 assert.equal((await call("/resources",{},auth)).status,401);
 const next=await call("/login",{password:"new-password-123"});
 const auth2={authorization:"Bearer "+(await next.json()).token};
 now=new Date(now.getTime()+3600001);
 assert.equal((await call("/resources",{},auth2)).status,401);
 limited=true;assert.equal((await call("/login",{password})).status,429);
 limited=false;now=new Date("2026-12-31T16:00:00Z");
 assert.equal((await call("/login",{password:"new-password-123"})).status,503);
});

test("resource administration requires admin and validates publication",async()=>{
 const rows=[];const origin="https://example.test";
 const api=createVipApi({origin,admin:async r=>r.headers.get("x-test-admin")==="yes",store:{consumeRateLimit:async()=>true,listResources:async()=>rows,saveResource:async r=>rows.push(r)}});
 const call=(body,authorized=true)=>api(new Request(origin+"/admin/resources",{method:"POST",headers:{origin,"x-test-admin":authorized?"yes":"no"},body:JSON.stringify(body)}));
 assert.equal((await call({action:"list"},false)).status,403);
 assert.equal((await call({action:"save",title:"",content:"x",published:true})).status,400);
 assert.equal((await call({action:"save",title:"AI 教學",content:"test",published:false})).status,200);
 assert.equal((await (await call({action:"list"})).json()).resources[0].published,false);
});
