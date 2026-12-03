'use strict';
(function(root){
 const RATE=0.06, MONTHLY_RATE=RATE/12;
 function futureValue(monthly,years){const n=years*12;return monthly*Math.expm1(n*Math.log1p(MONTHLY_RATE))/MONTHLY_RATE;}
 function calculate(state){const amount=k=>{const n=Number(state[k]??0);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('金額必須介於 0 與 1 兆');return n};const income=amount('income'),expenses=['mortgage','car','loan','child','living','other'].reduce((s,k)=>s+amount(k),0),balance=income-expenses,invest=balance>=3000?balance:0;return {income,expenses,balance,invest,status:balance<3000?'RED':'GREEN',projections:[1,5,10,20].map(years=>({years,principal:invest*years*12,assets:futureValue(invest,years),gain:futureValue(invest,years)-invest*years*12}))};}
 const api={calculate,futureValue,RATE,MONTHLY_RATE};if(typeof module!=='undefined')module.exports=api;else root.G914Finance=api;
})(typeof window!=='undefined'?window:globalThis);
