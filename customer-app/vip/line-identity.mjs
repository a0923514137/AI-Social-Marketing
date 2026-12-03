// Candidate: no payment activation.
export async function verifyLineMember({auth, accessToken, channelId, fetcher=fetch, findMember}) {
 if (!auth || !accessToken || !channelId || typeof findMember !== "function") throw new Error("AUTH_REQUIRED");
 const {data,error}=await auth.getUser();
 if(error || !data?.user) throw new Error("AUTH_REQUIRED");
 const identities=(data.user.identities||[]).filter(i=>i.provider==="custom:line-oauth");
 if(identities.length!==1) throw new Error("LINE_IDENTITY_REQUIRED");
 const sub=identities[0].identity_data?.sub;
 if(typeof sub!=="string" || !/^U[0-9a-f]{32}$/i.test(sub)) throw new Error("LINE_SUB_REQUIRED");
 const verify=await fetcher("https://api.line.me/oauth2/v2.1/verify?"+new URLSearchParams({access_token:accessToken}),{redirect:"error"});
 if(!verify.ok) throw new Error("LINE_TOKEN_INVALID");
 const v=await verify.json();
 if(String(v.client_id)!==String(channelId)||!(v.expires_in>0)||!String(v.scope||"").split(" ").includes("profile")) throw new Error("LINE_TOKEN_INVALID");
 const profile=await fetcher("https://api.line.me/v2/profile",{headers:{Authorization:"Bearer "+accessToken},redirect:"error"});
 if(!profile.ok || (await profile.json()).userId!==sub) throw new Error("LINE_IDENTITY_MISMATCH");
 const member=await findMember(sub);
 if(!member || member.line_user_id!==sub) throw new Error("MEMBER_NOT_FOUND");
 return {lineUserId:sub};
}
