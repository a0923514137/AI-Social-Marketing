// Local copy of server/timeout.mjs withTimeout: wizard stays import-free
// for the single-file deploy bundle. A hung clear/send must never swallow
// the completion message or leave the executing lock in place forever.
const withTimeout=(work,ms,label='request')=>{let timer;const task=Promise.resolve().then(()=>typeof work==='function'?work():work);task.catch(()=>{});return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+'_timeout')),ms);})]).finally(()=>clearTimeout(timer));};
const actions={'新增關鍵字':'add','修改回覆':'edit','刪除關鍵字':'delete','啟用自動回覆':'on','暫停自動回覆':'off','補掃舊留言':'backfill'};
const platforms={Facebook:'facebook',Instagram:'instagram',Threads:'threads'};
const names={facebook:'Facebook',instagram:'Instagram',threads:'Threads'};
export async function wizard({actor,text,owner,load,save,clear,latest,manage,backfill,send,schedule,jobTimeoutMs=135000,heartbeatMs=15000}){
 const user=await owner(actor);if(!user){await clear(actor);return send('請先綁定有效會員。');}
 const t=text.trim(), back=['取消','返回主選單'];
 const show=(msg,buttons=[])=>send(msg,[...buttons.map(x=>[x]),['取消']]);
 const put=async(s,msg,buttons)=>{await save(actor,{...s,user,expires:Date.now()+600000});return show(msg,buttons);};
 const finish=async(msg)=>{try{await withTimeout(()=>clear(actor),8000,'clear');}catch{}
  try{return await withTimeout(()=>send(msg),8000,'send');}
  catch{return withTimeout(()=>send(msg),8000,'send');}};
 const label=r=>`${names[r.platform]}｜${r.keyword}｜${r.enabled?'啟用':'暫停'}`;
 const s=await load(actor);
 // Execution lock: a batch is running in the background. Any further input
 // (including repeat confirm taps and cancel, which cannot stop the batch)
 // must not start a parallel batch or clear the lock early.
 if(s&&s.user===user&&s.expires>=Date.now()&&s.step==='backfill_executing')
  return send('補掃中，請稍候，完成會通知你。不要重複按確認。');
 if(back.includes(t))return finish('請選擇管理功能。');
 if(!s||s.user!==user||s.expires<Date.now()){
 if(t==='查看關鍵字'){await clear(actor);const rows=await manage(actor,'list');return send(rows.map(label).join('\n')||'目前沒有關鍵字');}
 if(['開啟留言通知','關閉留言通知'].includes(t)){const r=await manage(actor,t==='開啟留言通知'?'notify_on':'notify_off');return finish(r.ok?'通知設定已更新':'設定失敗');}
 if(actions[t]){const action=actions[t];if(action==='add')return put({action,step:'platform'},'請選擇平台',Object.keys(platforms));const rows=await manage(actor,'list');if(!rows.length)return finish('目前沒有關鍵字');return put({action,step:'rule',rows},'請選擇規則',rows.map((r,i)=>`${i+1}. ${label(r)}`));}
 return finish('請重新選擇管理功能。');
 }
 if(s.step==='platform'){if(!platforms[t])return show('請選擇平台',Object.keys(platforms));const rows=await latest(actor,platforms[t]);if(!rows.length)return finish('沒有符合條件的文字貼文');return put({...s,step:'post',rows},'請選擇最新貼文',rows.map((r,i)=>`${i+1}. ${r.published_at.slice(0,10)}｜${r.text}`));}
 if(['post','rule'].includes(s.step)){const n=Number(/^([1-9]\d*)\./.exec(t)?.[1])-1;const r=s.rows[n];if(!r)return show('請重新選擇編號或取消');const rule={platform:r.platform,account_id:r.account_id,post_id:r.post_id,keyword:r.keyword};if(s.step==='post')return put({...s,rows:undefined,rule,step:'keyword'},'請輸入關鍵字');if(s.action==='edit')return put({...s,rows:undefined,rule,step:'reply'},'請輸入新回覆');
 if(s.action==='backfill'){if(!r.enabled)return finish('這條規則目前暫停，請先啟用再補掃。');let plan;try{plan=await backfill.preview(actor,rule);}catch{return finish('補掃預覽失敗，請確認社群授權後再試。');}
  if(!plan.candidates.length)return finish(`掃描 ${plan.scanned} 則留言，命中 ${plan.matched??0} 則${plan.excludedReplied?`，已排除已回覆 ${plan.excludedReplied} 則`:''}，沒有需要補回的。`);
  const lines=plan.candidates.map((c,i)=>`${i+1}. ${c.author_username||'粉絲'}：${c.text}`).join('\n');
  const sendLimit=plan.limit||plan.candidates.length;
  const excludedNote=plan.excludedReplied?`已排除已回覆 ${plan.excludedReplied} 則，`:'';
  const batchNote=`${excludedNote}以下只列待補回，一次確認處理，真正送出最多 ${sendLimit} 則，達到上限或時間預算才停，剩餘再按一次補掃只會列還沒回的。`;
  return put({...s,rows:undefined,rule,step:'backfill_confirm',sendLimit,ids:plan.candidates.map(c=>c.comment_id)},`掃描 ${plan.scanned} 則，命中 ${plan.matched??plan.candidates.length} 則，待補回 ${plan.candidates.length} 則。${batchNote}\n${lines}\n確認後逐則回覆，送出之間間隔數秒。`,['確認補掃']);}
 return put({...s,rows:undefined,rule,step:'confirm'},`確認${s.action==='delete'?'刪除':s.action==='on'?'啟用':'暫停'}：${r.keyword}？`,['確認']);}
 if(s.step==='keyword'){if(!t||Array.from(t).length>100)return show('關鍵字須為1至100字');return put({...s,rule:{...s.rule,keyword:t},step:'reply'},'請輸入回覆內容');}
 if(s.step==='reply'){if(!t||Array.from(t).length>500)return show('回覆須為1至500字');return put({...s,rule:{...s.rule,reply:t},step:'confirm'},`關鍵字：${s.rule.keyword}\n回覆：${t}`, [s.action==='add'?'儲存並啟用':'確認']);}
 if(s.step==='backfill_confirm'){if(t!=='確認補掃')return show('請確認或取消',['確認補掃']);
  // Lock first, tell the user it started, then run in the background so the
  // webhook returns 200 immediately instead of holding the request open for
  // minutes (which risked a platform timeout killing the batch silently).
  await save(actor,{...s,user,step:'backfill_executing',expires:Date.now()+600000});
  await send(`補掃中，待補回 ${(s.ids||[]).length} 則，本批最多送出 ${s.sendLimit||(s.ids||[]).length} 則，完成會通知你。`);
  const job=async()=>{
   // Heartbeat sends are throttled: executeBackfill reports before the
   // first comment and after every comment, but the user only needs a
   // sign of life every ~15s, not one message per comment.
   let lastBeat=0;
   const beat=async(p)=>{
    const t=Date.now();
    if(p.phase!=='start'&&t-lastBeat<heartbeatMs)return;
    lastBeat=t;
    await send(`補掃進度：已處理 ${p.done}/${p.total}（成功 ${p.sent}、略過 ${p.skipped}、失敗 ${p.failed}），繼續中。`);
   };
   try{
    // Watchdog: even if some await inside execute hangs despite the
    // per-request timeouts, the user gets a terminal message and the
    // lock is released instead of silence. The abandoned work may still
    // land; the ledger claim prevents duplicate replies on re-run.
    const r=await withTimeout(()=>backfill.execute(actor,s.rule,s.ids||[],beat),jobTimeoutMs,'backfill_job');
    const reasons=Object.entries(r.failureReasons||{}).map(([k,v])=>`${k}×${v}`).join('、');
    const stopped=r.stoppedReason==='item_timeout'?'有一則請求逾時，本批先停，逾時那則可能稍後才送出，重新預覽會自動排除已回覆。'
     :r.stoppedReason==='time_budget'?'已達本批時間預算，先停在這裡。'
     :r.stoppedReason==='sent_limit'?'已達本批送出上限。':'';
    await finish(`補掃完成：成功 ${r.sent}、略過 ${r.skipped}、失敗 ${r.failed}${reasons?`（失敗原因：${reasons}）`:''}。${stopped}${r.remaining?`還有剩餘 ${r.remaining} 則未處理，再按一次補掃舊留言繼續。`:'待補回已全部處理完。'}`);
   }catch(e){
    const reason=/^[a-z0-9_]+$/.test(e?.message||'')?`（原因：${e.message}）`:'';
    await finish(`補掃執行失敗或逾時${reason}，未完成的部分可重新預覽再試，已回覆的不會重複。`);
   }
  };
  if(schedule){schedule(job);return;}
  return job();}
 if(s.step==='confirm'){if(t!==(s.action==='add'?'儲存並啟用':'確認'))return show('請確認或取消',[s.action==='add'?'儲存並啟用':'確認']);const r=await manage(actor,s.action==='add'?'add_enabled':s.action,s.rule);if(!r.ok)return finish('未變更，請確認規則是否重複或過期。');return finish('設定已更新');}
 return finish('請重新選擇功能。');
}
