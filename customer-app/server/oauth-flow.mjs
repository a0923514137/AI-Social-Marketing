import {createState,digestState} from "./oauth-state.mjs";
import {seal} from "./security.mjs";
// Provider adapters must verify account ownership with the provider API.
export function oauthFlow({db,providers,key,keyVersion="v1"}){
 const provider=p=>{if(!["facebook","instagram","threads"].includes(p)||!providers[p])throw Error("unsupported_platform");return providers[p];};
 return {
 async start(userId,platform){
 const adapter=provider(platform);
 if(!userId||!await db.active(userId))throw Error("membership_required");
 const {state,record}=await createState(userId,platform);
 await db.storeState(record);
 return adapter.authorizationUrl(state);
 },
 async callback(platform,state,code){
 const adapter=provider(platform);
 if(typeof code!=="string"||!code||code.length>4096)throw Error("invalid_code");
 const owner=await db.consumeState(await digestState(state),platform);
 if(!owner||owner.platform!==platform||!await db.active(owner.user_id))throw Error("invalid_or_expired_authorization");
 const accounts=await adapter.exchangeAndVerify(code);
 if(!Array.isArray(accounts)||!accounts.length)throw Error("no_verified_accounts");
 const records=[];
 for(const account of accounts){
 if(typeof account.id!=="string"||!account.id||account.id.length>255)throw Error("invalid_account");
 const scope={user_id:owner.user_id,platform,account_id:account.id};
 records.push({...scope,...await seal(account.token,scope,keyVersion,key)});
 }
 // Adapter must persist atomically and reject account ownership conflicts.
 await db.saveVerifiedAccounts(records);
 const subscriptions=[];
 for(const account of accounts){
 try{const result=await adapter.subscribeAccount(account);subscriptions.push({account_id:account.id,status:result.status});}
 catch{subscriptions.push({account_id:account.id,status:"subscription_failed"});}
 }
 return {platform,count:records.length,subscriptions};
 }
 };
}
