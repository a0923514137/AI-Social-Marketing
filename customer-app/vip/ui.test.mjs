import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
function setup(){
 const nodes=new Map(), cards=[];
 function el(){return {children:[],dataset:{},hidden:false,value:'',textContent:'',append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(k,f){this[k]=f},querySelector(){return this.button??=el()}}}
 const get=id=>{if(!nodes.has(id))nodes.set(id,el());return nodes.get(id)};
 const doc={querySelector:get,getElementById:id=>{for(const n of nodes.values())for(const l of n.children)for(const i of l.children)if(i.id===id)return i;return get(id)},createElement:el,querySelectorAll:()=>cards};
 let accepted=true, token='a'.repeat(64);
 const ctx=vm.createContext({document:doc,MutationObserver:class{observe(){}},sessionStorage:{getItem:key=>key==='arsenal-line-session'?token:null},fetch:async (url,options)=>{assert.ok(url.endsWith('/member/resources'));assert.equal(options.headers.Authorization,'Bearer '+token);return {ok:accepted,status:403,json:async()=>({paidUntil:'2027-01-01T00:00:00Z',resources:[{category:'tutorial',title:'LINE 股票教學',content:'測試'}]})}}});
 ctx.window=ctx;
 for(const p of ['finance','budget-core','skills-math'])vm.runInContext(read('./assets/'+p+'.js'),ctx);
 vm.runInContext(read('./index.html').match(/<script>([\s\S]*?)<\/script>/)[1],ctx);
 return {ctx,get,doc,cards,reject(){accepted=false},logout(){token=null}};
}
test('login and finance calculation handler',async()=>{
 const {get,doc,reject}=setup();
 await get('form').submit({preventDefault(){}});
 assert.equal(get('#finance-panel').hidden,false);
 doc.getElementById('calc-income').value='50000';
 doc.getElementById('calc-living').value='47000';
 get('#unit').value='hour';
 get('#calculate').onclick();
 assert.match(get('#finance-output').textContent,/可投資試算：NT\$3,000/);
 assert.match(get('#finance-output').textContent,/20年計畫資產/);
 doc.getElementById('calc-living').value='47001';
 get('#calculate').onclick();
 assert.match(get('#finance-output').textContent,/可投資試算：NT\$0/);
 reject();await get('form').submit({preventDefault(){}});
 assert.equal(get('#finance-panel').hidden,true);
});
test('resource categories and search',()=>{
 const {ctx,get,cards}=setup();
 const tags=vm.runInContext('resourceTags({category:"tutorial",title:"LINE 股票教學"})',ctx);
 assert.equal(tags,'tutorial line stock');
 for(const [title,tag] of [['自動回覆','automation'],['剪輯','video'],['財務','finance'],['電商','commerce'],['原始碼','download']])assert.ok(vm.runInContext('resourceTags('+JSON.stringify({category:'tool',title})+')',ctx).split(' ').includes(tag));
 cards.push({dataset:{tags},textContent:'LINE 股票教學'},{dataset:{tags:'finance'},textContent:'財務'});
 get('#nav').children[5].onclick();
 assert.equal(cards[0].hidden,false);assert.equal(cards[1].hidden,true);
 get('#search').value='不存在';get('#search').input();assert.equal(cards[0].hidden,true);
});

test('missing LINE session keeps VIP tools hidden',async()=>{const {get,logout}=setup();logout();await get('form').submit({preventDefault(){}});assert.equal(get('#finance-panel').hidden,true);assert.equal(get('#resources').hidden,true);assert.match(get('#status').textContent,/LINE/);});
