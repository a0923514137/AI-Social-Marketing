import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {createState,digestState} from "./oauth-state.mjs";
test("state is random, hashed, scoped and expires",async()=>{const a=await createState("a","threads",webcrypto,0),b=await createState("a","threads",webcrypto,0);assert.notEqual(a.state,b.state);assert.notEqual(a.state,a.record.state_hash);assert.equal(await digestState(a.state,webcrypto),a.record.state_hash);assert.equal(a.record.user_id,"a");assert.equal(a.record.platform,"threads");assert.equal(Date.parse(a.record.expires_at),600000);await assert.rejects(createState("a","unknown",webcrypto));await assert.rejects(digestState("bad",webcrypto));});
