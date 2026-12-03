// LINE authorization-code candidate. Payment remains disabled.
export function createLineLogin({channelId,secret,redirectUri,fetcher=fetch,lookup,consumeState,issueSession}){
 return async ({code,state,verifier})=>{
 if(!secret||!channelId||!redirectUri)throw Error("LOGIN_NOT_CONFIGURED");
 if(typeof code!=="string"||code.length>2048||!code||!/^\w{43,128}$/.test(state||"")||! /^[A-Za-z0-9_-]{43,128}$/.test(verifier||""))throw Error("INVALID_CALLBACK");
 const nonce=await consumeState(state,verifier);
 if(!nonce)throw Error("INVALID_STATE");
 const response=await fetcher("https://api.line.me/oauth2/v2.1/token",{method:"POST",redirect:"error",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:redirectUri,client_id:channelId,client_secret:secret,code_verifier:verifier})});
 if(!response.ok)throw Error("TOKEN_EXCHANGE_FAILED");
 const token=await response.json();
 if(typeof token.id_token!=="string")throw Error("ID_TOKEN_REQUIRED");
 const verified=await fetcher("https://api.line.me/oauth2/v2.1/verify",{method:"POST",redirect:"error",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({id_token:token.id_token,client_id:channelId,nonce})});
 if(!verified.ok)throw Error("ID_TOKEN_INVALID");
 const claims=await verified.json();
 if(claims.iss!=="https://access.line.me"||String(claims.aud)!==String(channelId)||claims.nonce!==nonce||!(claims.exp>Date.now()/1000)||!/^U[0-9a-f]{32}$/i.test(claims.sub||""))throw Error("IDENTITY_INVALID");
 if(!await lookup(claims.sub))throw Error("MEMBER_NOT_FOUND");
 return {session:await issueSession(claims.sub),verified:true,paymentEnabled:false};
 };
}
