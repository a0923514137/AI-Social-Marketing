const actions={'新增關鍵字':'add','修改回覆':'edit','刪除關鍵字':'delete','啟用自動回覆':'on','暫停自動回覆':'off'};
const platforms={Facebook:'facebook',Instagram:'instagram',Threads:'threads'};
const names={facebook:'Facebook',instagram:'Instagram',threads:'Threads'};
export async function wizard({actor,text,owner,load,save,clear,latest,manage,send}){
 const user=await owner(actor);if(!user){await clear(actor);return send('請先綁定有效會員。');}
 const t=text.trim(), back=['取消','返回主選單'];
 const show=(msg,buttons=[])=>send(msg,[...buttons.map(x=>[x]),['取消']]);
 const put=async(s,msg,buttons)=>{await save(actor,{...s,user,expires:Date.now()+600000});return show(msg,buttons);};
 const finish=async(msg)=>{await clear(actor);return send(msg);};
 if(back.includes(t))return finish('請選擇管理功能。');
 const label=r=>`${names[r.platform]}｜${r.keyword}｜${r.enabled?'啟用':'暫停'}`;
 const s=await load(actor);
 if(!s||s.user!==user||s.expires<Date.now()){
 if(t==='查看關鍵字'){await clear(actor);const rows=await manage(actor,'list');return send(rows.map(label).join('\n')||'目前沒有關鍵字');}
 if(['開啟留言通知','關閉留言通知'].includes(t)){const r=await manage(actor,t==='開啟留言通知'?'notify_on':'notify_off');return finish(r.ok?'通知設定已更新':'設定失敗');}
 if(actions[t]){const action=actions[t];if(action==='add')return put({action,step:'platform'},'請選擇平台',Object.keys(platforms));const rows=await manage(actor,'list');if(!rows.length)return finish('目前沒有關鍵字');return put({action,step:'rule',rows},'請選擇規則',rows.map((r,i)=>`${i+1}. ${label(r)}`));}
 return finish('請重新選擇管理功能。');
 }
 if(s.step==='platform'){if(!platforms[t])return show('請選擇平台',Object.keys(platforms));const rows=await latest(actor,platforms[t]);if(!rows.length)return finish('沒有符合條件的文字貼文');return put({...s,step:'post',rows},'請選擇最新貼文',rows.map((r,i)=>`${i+1}. ${r.published_at.slice(0,10)}｜${r.text}`));}
 if(['post','rule'].includes(s.step)){const n=Number(/^([1-9]\d*)\./.exec(t)?.[1])-1;const r=s.rows[n];if(!r)return show('請重新選擇編號或取消');const rule={platform:r.platform,account_id:r.account_id,post_id:r.post_id,keyword:r.keyword};if(s.step==='post')return put({...s,rows:undefined,rule,step:'keyword'},'請輸入關鍵字');if(s.action==='edit')return put({...s,rows:undefined,rule,step:'reply'},'請輸入新回覆');return put({...s,rows:undefined,rule,step:'confirm'},`確認${s.action==='delete'?'刪除':s.action==='on'?'啟用':'暫停'}：${r.keyword}？`,['確認']);}
 if(s.step==='keyword'){if(!t||Array.from(t).length>100)return show('關鍵字須為1至100字');return put({...s,rule:{...s.rule,keyword:t},step:'reply'},'請輸入回覆內容');}
 if(s.step==='reply'){if(!t||Array.from(t).length>500)return show('回覆須為1至500字');return put({...s,rule:{...s.rule,reply:t},step:'confirm'},`關鍵字：${s.rule.keyword}\n回覆：${t}`, [s.action==='add'?'儲存並啟用':'確認']);}
 if(s.step==='confirm'){if(t!==(s.action==='add'?'儲存並啟用':'確認'))return show('請確認或取消',[s.action==='add'?'儲存並啟用':'確認']);const r=await manage(actor,s.action==='add'?'add_enabled':s.action,s.rule);if(!r.ok)return finish('未變更，請確認規則是否重複或過期。');return finish('設定已更新');}
 return finish('請重新選擇功能。');
}
