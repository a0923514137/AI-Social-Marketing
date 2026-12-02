export async function mountPatrol(client,root){
 const {data:{user},error}=await client.auth.getUser();if(error||!user)return;
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
 const heading=el("h2","關鍵字海巡");root.replaceChildren(heading,el("p","各平台獨立設定｜預定每20分鐘搜尋（搜尋服務尚未啟用）"));
 for(const [platform,name] of [["facebook","Facebook"],["instagram","Instagram"],["threads","Threads"]]){
 const section=el("section"),list=el("ul"),form=el("form"),input=el("input"),msg=el("p");input.required=true;input.maxLength=200;input.placeholder="新增海巡關鍵字";input.setAttribute("aria-label",name+"海巡關鍵字");msg.setAttribute("role","status");
 const button=el("button","新增");button.type="submit";form.append(input,button);section.append(el("h3",name),form,list,msg);root.append(section);
 const table=()=>client.from("app_patrol_keywords");
 const load=async()=>{const {data,error}=await table().select("keyword,enabled").eq("user_id",user.id).eq("platform",platform).order("keyword");if(error)throw error;list.replaceChildren();for(const row of data){const li=el("li",row.keyword+" ");for(const action of ["toggle","edit","delete"]){const b=el("button",action==="toggle"?(row.enabled?"停用":"啟用"):action==="edit"?"修改":"刪除");b.type="button";b.onclick=()=>run(async()=>{let q;if(action==="delete"){if(!confirm("刪除這組關鍵字？"))return;q=table().delete();}else if(action==="edit"){const v=prompt("修改關鍵字",row.keyword);if(v===null||!v.trim()||v.trim().length>200)return;q=table().update({keyword:v.trim()});}else q=table().update({enabled:!row.enabled});const {error}=await q.eq("user_id",user.id).eq("platform",platform).eq("keyword",row.keyword).select().single();if(error)throw error;await load();msg.textContent="已儲存";});li.append(b);}list.append(li);}};
 const run=async fn=>{try{await fn();}catch{msg.textContent="操作失敗，請確認會員資格或關鍵字是否重複。";}};
 form.onsubmit=e=>{e.preventDefault();void run(async()=>{const keyword=input.value.trim();if(!keyword)return;const {error}=await table().insert({user_id:user.id,platform,keyword,enabled:false});if(error)throw error;input.value="";await load();msg.textContent="已新增（預設停用）";});};await run(load);
 }root.hidden=false;
}
