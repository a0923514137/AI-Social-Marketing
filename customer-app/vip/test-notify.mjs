import {createDecipheriv} from "node:crypto";
export function parseTestNotification(period,config){
 if(config.mode!=="test"||typeof period!=="string"||period.length>32768||! /^(?:[a-fA-F0-9]{32})+$/.test(period))throw Error("INVALID_NOTIFICATION");
 const d=createDecipheriv("aes-256-cbc",config.key,config.iv);
 const data=JSON.parse(d.update(period,"hex","utf8")+d.final("utf8"));
 const r=data.Result;
 if(data.Status!=="SUCCESS"||!r||r.MerchantID!==config.merchant||! /^T[a-f0-9]{29}$/.test(r.MerchantOrderNo)||String(r.PeriodAmt)!=="60"||r.PeriodType!=="M"||String(r.AuthTimes)!=="12"||r.RespondCode!=="00"||! /^[A-Za-z0-9]{1,20}$/.test(r.TradeNo||"")||! /^[A-Za-z0-9]{1,20}$/.test(r.PeriodNo||"")||! /^\d{14}$/.test(r.AuthTime||""))throw Error("NOTIFICATION_MISMATCH");
 const t=r.AuthTime;const paidAt=new Date(t.slice(0,4)+"-"+t.slice(4,6)+"-"+t.slice(6,8)+"T"+t.slice(8,10)+":"+t.slice(10,12)+":"+t.slice(12,14)+"+08:00");
 if(!Number.isFinite(paidAt.getTime())||paidAt.getTime()>Date.now()+300000)throw Error("INVALID_AUTH_TIME");
 return {order:r.MerchantOrderNo,trade:r.TradeNo,period:r.PeriodNo,amount:60,periodNumber:1,paidAt:paidAt.toISOString(),verified:false};
}
// Decryption is not proof of payment. Independent provider reconciliation required.
