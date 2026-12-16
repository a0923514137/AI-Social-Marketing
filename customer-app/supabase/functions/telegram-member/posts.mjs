// Internal only: call after authenticating Telegram webhook and private chat.
import {withTimeout,DB_TIMEOUT_MS} from '../../../server/timeout.mjs';
export async function latestPosts({db,telegramId,platform,owner,unseal,key,version,fetcher=fetch}) {
 if (!['facebook','instagram','threads'].includes(platform)) throw Error('invalid_platform');
 const user=await owner(telegramId);
 if(!user) throw Error('unbound');
 const rpc=async(name,args)=>{const r=await withTimeout(()=>db.rpc(name,args),DB_TIMEOUT_MS,'database');if(r.error)throw Error('database_error');return r.data;};
 if(await rpc('app_active',{p_user:user,p_product:'social_auto'})!==true)throw Error('inactive');
 const a=await withTimeout(()=>db.from('app_social_accounts').select('account_id').eq('user_id',user).eq('platform',platform),DB_TIMEOUT_MS,'database');
 if(a.error)throw Error('account_read_failed');
 const all=[];
 for(const {account_id} of a.data??[]){
 if(!/^\d{1,40}$/.test(account_id))throw Error('invalid_account');
 const scope={user_id:user,platform,account_id};
 const args={p_user:user,p_platform:platform,p_account:account_id};
 const rows=await rpc('app_read_social_credential',args);
 if(!rows?.length||rows[0].key_version!=='v1')throw Error('credential_unavailable');
 const token=await unseal(rows[0],scope,key);
 if(platform!=='threads'&&!/^v\d+\.\d+$/.test(version))throw Error('invalid_version');
 const base=platform==='threads'?'https://graph.threads.net/v1.0/':'https://graph.facebook.com/'+version+'/';
 const u=new URL(base+account_id+({facebook:'/posts',instagram:'/media',threads:'/threads'}[platform]));
 u.searchParams.set('fields',({facebook:'id,message,created_time',instagram:'id,caption,timestamp',threads:'id,text,timestamp'}[platform]));u.searchParams.set('limit','25');
 const found=new Set(), cursors=new Set();
 let page=0;
 while(page++<5 && found.size<3){
 const r=await fetcher(u,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)});const body=await r.json();
 if(!r.ok||body.error||!Array.isArray(body.data))throw Error('provider_read_failed');
 const posts=body.data.filter(p=>typeof p.id==='string'&&/^\d+(_\d+)?$/.test(p.id)&&typeof (p.message??p.caption??p.text)==='string'&&(p.message??p.caption??p.text).trim()&&Number.isFinite(Date.parse(p.created_time??p.timestamp))).map(p=>({post_id:p.id,published_at:new Date(p.created_time??p.timestamp).toISOString(),text:(p.message??p.caption??p.text).trim()}));
 const allowed=new Set(await rpc('app_store_post_dates',{...args,p_posts:posts.map(({post_id,published_at})=>({post_id,published_at}))}));
 for(const p of posts)if(allowed.has(p.post_id)&&!found.has(p.post_id)){found.add(p.post_id);all.push({...p,account_id,platform,text:Array.from(p.text).slice(0,30).join('')});}
 if(found.size>=3||!body.paging?.next)break;
 let cursor=body.paging?.cursors?.after;
 if(!cursor){try{cursor=new URL(body.paging.next).searchParams.get('after');}catch{throw Error('invalid_paging');}}
 if(typeof cursor!=='string'||!cursor||cursors.has(cursor))throw Error('invalid_paging');
 cursors.add(cursor);u.searchParams.set('after',cursor);
 }
 }
 return all.sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at)).filter((p,i,a)=>a.findIndex(q=>q.account_id===p.account_id&&q.post_id===p.post_id)===i).slice(0,3);
}
