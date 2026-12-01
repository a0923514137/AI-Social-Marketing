// Server-only OAuth state helpers. Persist digest, never raw state.
export async function digestState(state, cryptoImpl=globalThis.crypto){
 if(typeof state!=="string"||!/^[a-f0-9]{64}$/.test(state))throw Error("invalid_state");
 return Array.from(new Uint8Array(await cryptoImpl.subtle.digest("SHA-256",new TextEncoder().encode(state))),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function createState(userId,platform,cryptoImpl=globalThis.crypto,now=Date.now()){
 if(!userId||!["facebook","instagram","threads"].includes(platform))throw Error("invalid_scope");
 const state=Array.from(cryptoImpl.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
 return {state,record:{state_hash:await digestState(state,cryptoImpl),user_id:userId,platform,expires_at:new Date(now+600000).toISOString()}};
}
