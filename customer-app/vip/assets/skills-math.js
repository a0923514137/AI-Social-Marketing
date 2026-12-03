'use strict';
(function(root){
 function number(v,min,max,label){if(v===null||v===undefined||String(v).trim()==='')throw Error(label+'不可空白');const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw Error(label+'超出允許範圍');return n}
 function estimate(v,finance){const base=number(v.base,0,1e6,'原本月投資'),hours=number(v.hours,0,40,'每週時數'),util=number(v.util,0,1,'接案利用率'),cost=number(v.cost,0,1e6,'每月成本'),rate=number(v.rate,0,1e6,'報價');
 const availableHours=hours*52/12,billableHours=availableHours*util;let units=billableHours;
 if(v.unit==='job'){const per=number(v.hoursPerJob,0.25,500,'每案工時');units=Math.floor(billableHours/per)}else if(v.unit!=='hour')throw Error('不支援的計價單位');
 const gross=units*rate,profit=gross-cost,additional=Math.max(0,profit),after=base+additional;
 const rows=[1,5,10,20].map(years=>({years,principal:after*12*years,before:finance.futureValue(base,years),after:finance.futureValue(after,years),delta:finance.futureValue(additional,years)}));
 return {availableHours,billableHours,units,gross,cost,profit,additional,base,after,rows,curve:Array.from({length:21},(_,years)=>({years,before:finance.futureValue(base,years),after:finance.futureValue(after,years)}))};
 }
 function share(result,fields){const allowed={base:['原本每月投入',result.base],additional:['情境每月新增投入',result.additional],delta20:['20 年預估資產差距',result.rows[3].delta]};const keys=[...new Set(fields)];if(!keys.length||keys.some(k=>!allowed[k]))throw Error('請主動選擇允許分享的情境數字');return '匿名情境試算（固定年化 6%，非保證）\n'+keys.map(k=>allowed[k][0]+' NT$'+Math.round(allowed[k][1]).toLocaleString('zh-TW')).join('\n')}
 const api={estimate,share};if(typeof module!=='undefined')module.exports=api;else root.G10Math=api;
})(typeof window!=='undefined'?window:globalThis);
