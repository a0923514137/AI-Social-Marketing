// Race a promise against a deadline. External calls (Supabase RPC/table
// queries via supabase-js, Telegram sendMessage) have no built-in timeout:
// one hung request used to stall a whole backfill batch forever, because
// the time-budget check only runs between comments. Meta fetches already
// carry AbortSignal.timeout; everything else goes through here.
// Note: timing out abandons the wait, it does not cancel server-side work;
// callers must stay idempotent (the reply ledger claim does).
export function withTimeout(work,ms,label="request"){
 let timer;
 const deadline=new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error(label+"_timeout")),ms);
 });
 const task=Promise.resolve().then(()=>typeof work==="function"?work():work);
 // If the deadline wins, swallow the late result/error of the task.
 task.catch(()=>{});
 return Promise.race([task,deadline]).finally(()=>clearTimeout(timer));
}
export const DB_TIMEOUT_MS=10000;
