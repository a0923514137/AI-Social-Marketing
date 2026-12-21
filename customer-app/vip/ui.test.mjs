import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
function setup({token=null,status=200,paidUntil='2099-01-01T00:00:00Z',search='',state=null,verifier=null,financeStatus=200}={}){
 const nodes=new Map(), storage=new Map(), requests=[];
 if(token)storage.set('arsenal-line-session',token);
 if(state)storage.set('arsenal-state',state);
 if(verifier)storage.set('arsenal-pkce',verifier);
 function el(){return {style:{},select(){},replaceWith(node){this.replacement=node},children:[],value:'',_text:'',get textContent(){return this._text},set textContent(v){this._text=v;this.children=[]},append(...x){this.children.push(...x)},replaceChildren(){this.children=[];this._text=''},querySelectorAll(s){assert.equal(s,'button');return this.buttons??=[el(),el()]},showModal(){this.open=true},close(){this.open=false}}}
 const get=id=>{if(!nodes.has(id))nodes.set(id,el());return nodes.get(id)};
 const financeHtml='<html><body><main>財務工具</main></body></html>'; const financeBytes=new TextEncoder().encode(financeHtml); const fixture=new Uint8Array(78068).fill(32); fixture.set(financeBytes); const opened=[]; const ctx=vm.createContext({TextDecoder,document:{getElementById:get,createElement:el},Blob,URL:class extends URL {static createObjectURL(blob){return URL.createObjectURL(blob)}},URLSearchParams,location:{assign:url=>opened.push(url),search,pathname:'/app/vip/'},history:{replaceState(){}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async(url,opt)=>{requests.push({url,opt});if(url.endsWith('/arsenal-subscription'))return {ok:true,json:async()=>({verified:true,session:'callback-token'})};if(url.endsWith('/member/finance'))return new Response(financeStatus===200?fixture:null,{status:financeStatus,headers:{'Content-Type':'application/octet-stream'}});assert.ok(url.endsWith('/member/resources'));assert.equal(opt.headers.Authorization,'Bearer '+storage.get('arsenal-line-session'));return {ok:status===200,status,json:async()=>({memberLevel:status===403?'free':'vip',paidUntil,resources:[{title:'VIP 教學',content:'private content'}]})}}});
 const run=s=>vm.runInContext(s,ctx);
 const ready=run(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
 return {get,run,ready,storage,requests,opened};
}
test('catalog categories, search and download placeholder',async()=>{const {get,run,ready}=setup();await ready;assert.equal(get('cards').children.length,10);run("select('LINE 系統')");assert.equal(get('cards').children.length,2);get('search').value='不存在';get('search').oninput();assert.equal(get('cards').children.length,0);run("select('下載專區')");get('search').value='';get('search').oninput();assert.equal(get('cards').children.length,9);assert.equal(get('cards').children[0].buttons[1].textContent,'下載技能 ZIP');const download=get('cards').children.map(card=>card.buttons[1]).find(button=>button.textContent==='VIP 下載剪輯 ZIP');assert.ok(download);assert.equal(download.textContent,'VIP 下載剪輯 ZIP');await download.onclick({currentTarget:download});assert.equal(get('dt').textContent,'會員專區');const onepage=get('cards').children.map(card=>card.buttons[1]).find(button=>button.textContent==='VIP 下載技能 ZIP');assert.ok(onepage,'onepage download button must be enabled');const fatherDaughter=get('cards').children.map(card=>card.buttons[1]).filter(button=>button.textContent==='VIP 下載技能 ZIP');assert.equal(fatherDaughter.length,2,'onepage and father-daughter download buttons must be enabled');const placeholder=get('cards').children[7].buttons[1];placeholder.onclick();assert.equal(get('dt').textContent,'下載尚未開放');});
test('guest cannot see VIP resources',async()=>{const {run,ready,requests,get}=setup();await ready;run('vip()');assert.equal(requests.length,0);assert.equal(run('member.kind'),'guest');assert.equal(get('db').children.some(x=>x.textContent==='private content'),false);});
test('verified VIP resources and logout',async()=>{const {run,ready,get,storage}=setup({token:'valid'});await ready;assert.equal(run('member.kind'),'vip');run('vip()');assert.match(get('db').textContent,/VIP 到期日/);assert.ok(get('db').children.some(x=>x.textContent==='private content'));get('db').children.find(x=>x.textContent==='登出').onclick();assert.equal(storage.has('arsenal-line-session'),false);assert.equal(run('member.resources.length'),0);run('vip()');assert.equal(get('db').children.some(x=>x.textContent==='private content'),false);});
for(const [status,kind] of [[401,'guest'],[403,'restricted'],[500,'unknown']])test('resource denial '+status,async()=>{const {run,ready,storage}=setup({token:'valid',status});await ready;assert.equal(run('member.kind'),kind);assert.equal(run('member.resources.length'),0);if(status===401)assert.equal(storage.has('arsenal-line-session'),false);});
test('expired response fails closed',async()=>{const {run,ready}=setup({token:'valid',paidUntil:'2000-01-01T00:00:00Z'});await ready;assert.equal(run('member.kind'),'unknown');assert.equal(run('member.resources.length'),0);});
test('OAuth callback validates state and retrieves resources',async()=>{const {run,ready,storage,requests}=setup({search:'?code=test&state=expected',state:'expected',verifier:'verifier'});await ready;assert.equal(run('member.kind'),'vip');assert.equal(storage.get('arsenal-line-session'),'callback-token');assert.equal(storage.has('arsenal-state'),false);assert.equal(requests.length,2);});
test('OAuth callback rejects mismatched state',async()=>{const {ready,requests,storage,get}=setup({search:'?code=test&state=wrong',state:'expected',verifier:'verifier'});await ready;assert.equal(requests.length,0);assert.equal(storage.has('arsenal-line-session'),false);assert.match(get('db').textContent,/驗證資料遺失|驗證失敗/);});

test('finance card forwards the existing LINE session and opens validated bytes',async()=>{
 const {get,ready,requests,opened}=setup({token:'existing-line-session'});
 await ready;
 const link=get('cards').children.map(card=>card.buttons[1]).find(button=>button.textContent==='立即使用'&&button.onclick?.name==='openFinance');
 assert.ok(link);
 await link.onclick({preventDefault(){}});
 const request=requests.at(-1);
 assert.ok(request.url.endsWith('/member/finance'));
 assert.equal(request.opt.method,'POST');
 assert.equal(request.opt.headers.Authorization,'Bearer existing-line-session');
 assert.equal(opened.length,1);
 const rendered=await (await fetch(opened[0])).text();
 assert.ok(rendered.includes('https://a0923514137.github.io/AI-Social-Marketing/app/vip/'));
 assert.ok(rendered.includes('返回 AI 軍火庫'));
 assert.ok(rendered.includes('<main>財務工具</main>'));
 assert.equal(new TextEncoder().encode(rendered.replace(/<nav aria-label="軍火庫導覽"[\s\S]*?<\/nav>/,'')).byteLength,78068);
 URL.revokeObjectURL(opened[0]);
});

test('finance card displays VIP denial without opening a document',async()=>{
 const {get,ready,opened}=setup({token:'existing-line-session',financeStatus:403});
 await ready;
 const link=get('cards').children.map(card=>card.buttons[1]).find(button=>button.textContent==='立即使用'&&button.onclick?.name==='openFinance');
 await link.onclick({preventDefault(){}});
 assert.equal(opened.length,0);
 assert.match(get('db').textContent,/VIP/);
});
test('product introductions stay isolated on repeated switching',async()=>{const {get,ready}=setup();await ready;const cards=get('cards').children;const intro=i=>{get('detail').close();cards[i].buttons[0].onclick();return [get('db').textContent,...get('db').children.map(x=>x.textContent)].join(' ')};const first=intro(0);assert.match(first,/README\.md/);assert.equal(intro(0),first);const stock=intro(2);assert.match(stock,/成交倍增股/);assert.doesNotMatch(stock,/README\.md|下載技能 ZIP 安裝包/);for(let i=2;i<cards.length;i++)assert.doesNotMatch(intro(i),/README\.md|下載技能 ZIP 安裝包/);assert.equal(intro(0),first);});

for(const [token,status,allowed] of [[null,200,false],['valid',403,false],['valid',200,true]])test('cloud social entry '+String(token)+status,async()=>{const {get,ready,opened}=setup({token,status});await ready;const button=get('cards').children.find(card=>card.buttons[1].onclick?.name==='openCloudSocial').buttons[1];await button.onclick();assert.equal(opened.length,allowed?1:0);if(allowed)assert.equal(opened[0],'../#museOnboarding');});

test('cloud and standalone cards are adjacent at top',async()=>{const {get,ready}=setup();await ready;const cards=get('cards').children;assert.equal(cards[0].buttons[1].textContent,'下載技能 ZIP');assert.equal(cards[1].buttons[1].onclick.name,'openCloudSocial');});

test('cloud card intro is short Muse-first summary without tutorial',async()=>{
 const {get,ready}=setup();await ready;
 const card=get('cards').children[1];
 card.buttons[0].onclick();
 const texts=[get('db').textContent,...get('db').children.map(x=>x.textContent||x.value||'')].join(' ');
 assert.match(get('dt').textContent,/Muse 先行版/);
 for(const s of ['串接 FB／IG／Threads','海巡分類','草擬回覆','你確認後才送出','半自動先行版','規則不用重設','下載技能版','立即使用'])assert.ok(texts.includes(s),s);
 assert.doesNotMatch(texts,/教學步驟|複製推薦碼|複製設定指令|QRI58J|48 小時|免下載、免自行架設|綁定 Telegram 管理機器人/);
});
