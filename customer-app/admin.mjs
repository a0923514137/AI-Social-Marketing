import {membership} from "./member.mjs";
export async function mountAdmin(client,root){
const call=async(name,args={})=>{const r=await client.rpc(name,args);if(r.error)throw r.error;return r.data;};
if(!client||await call("app_is_admin")!==true)return;
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
let offset=0;const list=el("div"),msg=el("p");msg.setAttribute("role","status");
const button=(label,fn)=>{const b=el("button",label);b.onclick=async()=>{b.disabled=true;try{await fn();}catch{msg.textContent="操作失敗，請確認權限及資料。";}finally{b.disabled=false;}};return b;};
const refresh=async()=>{const rows=await call("app_members_page",{p_offset:offset});list.replaceChildren();for(const row of rows){const card=el("section");card.append(el("p",row.user_id+"｜"+membership(row)),el("p","試用："+new Date(row.trial_ends_at).toLocaleString("zh-TW")+"｜付費："+(row.paid_until?new Date(row.paid_until).toLocaleString("zh-TW"):"未付款")));
card.append(button("人工收款／續約",async()=>{const ref=prompt("收款單號");if(!ref)return;const amount=Number(prompt("實收金額（元）"));const days=Number(prompt("購買天數","30"));if(!Number.isInteger(amount)||amount<=0||!Number.isInteger(days)||days<1||days>366)throw Error("invalid");if(!confirm("確認已收款並延長會員效期？"))return;await call("app_record_payment",{p_user:row.user_id,p_product:"social_auto",p_reference:ref,p_amount:amount,p_days:days});await refresh();msg.textContent="收款已登記";}),button(row.revoked?"恢復":"停權",async()=>{const reason=prompt("操作原因");if(!reason||!confirm("確認變更會員資格？"))return;await call("app_set_status",{p_user:row.user_id,p_revoked:!row.revoked,p_reason:reason});await refresh();msg.textContent="資格已更新";}));list.append(card);}
next.disabled=rows.length<100;prev.disabled=offset===0;};
const prev=button("上一頁",async()=>{offset=Math.max(0,offset-100);await refresh();}),next=button("下一頁",async()=>{offset+=100;await refresh();});
root.replaceChildren(el("h2","管理員會員中心"),msg,list,prev,next);await refresh();root.hidden=false;
}