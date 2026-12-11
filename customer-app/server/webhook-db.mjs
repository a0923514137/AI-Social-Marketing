import {unseal} from "./security.mjs";
export function webhookDb(client,key){
 const rpc=async(name,args)=>{const r=await client.rpc(name,args);if(r.error)throw Error("database_error");return r.data;};
 const params=s=>({p_user:s.user_id,p_platform:s.platform,p_account:s.account_id});
 return {
 async owner(platform,account){const r=await client.from("app_social_accounts").select("user_id,platform,account_id").eq("platform",platform).eq("account_id",account).maybeSingle();if(r.error)throw Error("database_error");return r.data;},
 async active(user){return await rpc("app_active",{p_user:user,p_product:"social_auto"})===true;},
 async token(s){const rows=await rpc("app_read_social_credential",params(s));if(!rows?.length||rows[0].key_version!=="v1")return null;return unseal(rows[0],s,key);},
 async rules(s,post){const r=await client.from("app_post_rules").select("*").eq("user_id",s.user_id).eq("platform",s.platform).eq("account_id",s.account_id).eq("post_id",post).eq("enabled",true);if(r.error)throw Error("database_error");return r.data;},
 async claim(s,e,r){return await rpc("app_claim_social_reply",{...params(s),p_post:e.post_id,p_comment:e.comment_id,p_keyword:r.keyword,p_reply:r.reply})===true;},
 async finish(s,id,o){if(await rpc("app_finish_social_reply",{...params(s),p_comment:id,p_status:o.status,p_reply_id:o.id??null})!==true)throw Error("outcome_not_saved");},
 async claimDm(s,e,r){return await rpc("app_claim_social_dm",{...params(s),p_comment:e.comment_id})===true;},
 async finishDm(s,id,o){if(await rpc("app_finish_social_dm",{...params(s),p_comment:id,p_status:o.status,p_dm_id:o.id??null})!==true)throw Error("dm_outcome_not_saved");}
 };
}
