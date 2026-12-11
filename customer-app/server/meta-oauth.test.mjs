import test from "node:test";
import assert from "node:assert/strict";
import {metaAdapter} from "./meta-oauth.mjs";
const cfg={id:"app",secret:"s",redirect:"https://example.com/cb",version:"v22.0"};
const scopeOf=p=>new URL(metaAdapter(p,cfg).authorizationUrl("state")).searchParams.get("scope");
test("facebook scopes include pages_messaging for keyword private replies",()=>{
 assert.ok(scopeOf("facebook").split(",").includes("pages_messaging"));
});
test("instagram scopes include instagram_manage_messages for keyword private replies",()=>{
 assert.ok(scopeOf("instagram").split(",").includes("instagram_manage_messages"));
});
test("threads scopes request no messaging permission",()=>{
 const s=scopeOf("threads");
 assert.ok(!s.includes("messaging")&&!s.includes("messages"));
});
