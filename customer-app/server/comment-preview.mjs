export function previewComments({platform,accountId,ownUsername,postId,rules,comments,baseline,now=Date.now()}){
 const normalize=v=>typeof v==="string"?v.trim().toLowerCase():"";
 const cutoff=Date.parse(baseline);if(!Number.isFinite(cutoff))throw Error("missing_baseline");
 const own=normalize(ownUsername);if(platform!=="facebook"&&!own)throw Error("missing_owner");
 const eligible=rules.filter(r=>r.enabled&&r.platform===platform&&r.account_id===accountId&&r.post_id===postId&&normalize(r.keyword)&&typeof r.reply==="string"&&r.reply.trim());
 const seen=new Set(),candidates=[];for(const c of comments){
 if(typeof c.id!=="string"||!/^\d+(?:_\d+)?$/.test(c.id)||seen.has(c.id))continue;
 const t=Date.parse(c.created_time??c.timestamp);if(!Number.isFinite(t)||t<=cutoff||t>now)continue;
 const author=platform==="facebook"?c.from?.id:normalize(c.username);
 if(typeof author!=="string"||!author||author===(platform==="facebook"?accountId:own))continue;
 const body=normalize(c.message??c.text);if(!body)continue;
 seen.add(c.id);const rule=eligible.find(r=>body.includes(normalize(r.keyword)));if(rule)candidates.push({comment_id:c.id,post_id:postId,keyword:rule.keyword,reply:rule.reply});
 }return {candidates,sent:0};
}
