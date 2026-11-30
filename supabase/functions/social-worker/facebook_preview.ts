import { matchRule, socialDatabase, deliver, graphDelivery, sendTargetConfigured } from "../shared/social.ts";

export default async function facebookPreview(req: Request) {
  const base = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const page = Deno.env.get("FB_PAGE_ID");
  if (!base || !service || !page) {
    return Response.json({ error: "missing_configuration" }, { status: 503 });
  }
  const { mode, events, comment_id } = await req.json();
  const db = socialDatabase(base, service);
  if (mode === "run" && (Deno.env.get("SUPABASE_URL") !== "https://vnvrkbeyrhatbnjhglmv.supabase.co" || !sendTargetConfigured("facebook", comment_id))) return Response.json({error:"single_test_disabled",sends:0},{status:403});
  const rules = await socialDatabase(base, service).rules("facebook");
  if (mode === "preview" || mode === "run") {
    const token = Deno.env.get("FB_PAGE_ACCESS_TOKEN");
    if (!token || !/^\d+$/.test(page)) return Response.json({error:"missing_configuration",sends:0},{status:503});
    const deadline=Date.now()+25000;
    async function read(path:string) {
      const remaining=deadline-Date.now();
      if(remaining<=0) throw Error("deadline");
      const r=await fetch("https://graph.facebook.com/v22.0/"+path,{headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(Math.min(8000,remaining))});
      const d=await r.json().catch(()=>null);
      return {r,d};
    }
    try {
      const posts=await read(page+"/posts?fields=id&limit=10");
      if(!posts.r.ok||!Array.isArray(posts.d?.data)) return Response.json({error:"facebook_posts_unavailable",http_status:posts.r.status,meta_code:posts.d?.error?.code??null,sends:0},{status:502});
      let checked=0,matched=0,failures=0,missingAuthor=0,ownComments=0,sent=0,uncertain=0;
      const activation = mode === "run" ? await db.activation() : null;
      const seen = new Set<string>();
      const ids=new Set<string>();
      for(const p of posts.d.data) if(typeof p?.id==="string") ids.add(p.id);
      let feedAvailable=false, feedPartial=false;
      try {
        const feed=await read(page+"/feed?fields=id&limit=25");
        feedAvailable=feed.r.ok&&Array.isArray(feed.d?.data);
        if(feedAvailable){
          for(const p of feed.d.data) if(typeof p?.id==="string") ids.add(p.id);
          feedPartial=!!feed.d.paging?.next;
        }
      }catch{/* posts remain available */}
      const owned=[...ids].filter(id=>id.startsWith(page+"_")&&/^\d+_\d+$/.test(id));
      let scannedPosts=0;
      for(const post of owned.slice(0,25)){

        try{
          const c=await read(post+"/comments?fields=id,message,from,created_time&filter=toplevel&limit=50");
          if(!c.r.ok||!Array.isArray(c.d?.data)){failures++;continue;}
          scannedPosts++;
          for(const item of c.d.data.slice(0,50)){
            checked++;
            if(!item?.from?.id){missingAuthor++;continue;}
            if(String(item.from.id)===page){ownComments++;continue;}
            const id = String(item.id || "");
            if (!/^\d+(_\d+)?$/.test(id) || seen.has(id)) continue;
            seen.add(id);
            const rule = matchRule(rules,post,String(item.message||""));
            if (!rule) continue;
            matched++;
            if (mode !== "run" || id !== comment_id || !activation) continue;
            const outcome = await deliver(db,{platform:"facebook",comment:id,post,timestamp:item.created_time,activation},async()=>{
              const r=await fetch("https://graph.facebook.com/v22.0/"+id+"/comments",{method:"POST",headers:{Authorization:"Bearer "+token},body:new URLSearchParams({message:rule.reply_text}),redirect:"error",signal:AbortSignal.timeout(8000)});
              return graphDelivery(r,await r.json().catch(()=>null));
            });
            if(outcome==="sent")sent++;
            if(outcome==="uncertain")uncertain++;
          }
          if(c.d.paging?.next)failures++;
        }catch{failures++;}
      }
      return Response.json({status:failures||posts.d.paging?.next||feedPartial||!feedAvailable||owned.length>25?"partial":"pass",posts_checked:scannedPosts,posts_discovered:owned.length,feed_available:feedAvailable,missing_author:missingAuthor,own_comments:ownComments,checked,matched,failures,sends:sent,uncertain,preview_only:mode==="preview",production:"NO_GO"});
    }catch{return Response.json({error:"facebook_scan_failed",sends:0},{status:502});}
  }
  const seen = new Set<string>();
  const matches = [];
  const input = Array.isArray(events) ? events.slice(0, 100) : [];
  for (const event of input) {
    const id = String(event?.comment_id || "");
    const author = String(event?.author_id || "");
    if (
      !id || !author || author === page || String(event?.page) !== page ||
      seen.has(id)
    ) continue;
    seen.add(id);
    const rule = matchRule(
      rules,
      String(event.post_id || ""),
      String(event.message || ""),
    );
    if (rule) matches.push({ comment_id: id, proposed_reply: rule.reply_text });
  }
  return Response.json({
    status: "simulated",
    scanned: input.length,
    matched: matches.length,
    matches,
    sent: 0,
    writes: 0,
  });
}
