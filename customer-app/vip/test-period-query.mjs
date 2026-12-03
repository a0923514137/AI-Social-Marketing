import {createCipheriv,createDecipheriv} from "node:crypto";
import {Buffer} from "node:buffer";
export async function queryTestPeriod(config,order,period,request=fetch){
 if(config.mode!=="test"||Buffer.byteLength(config.key||"")!==32||Buffer.byteLength(config.iv||"")!==16||! /^[A-Za-z0-9_]{1,15}$/.test(config.merchant||"")||! /^T[a-f0-9]{29}$/.test(order)||! /^[A-Za-z0-9]{1,20}$/.test(period))throw Error("INVALID_QUERY");
 const params=new URLSearchParams({RespondType:"JSON",Version:"1.0",TimeStamp:String(Math.floor(Date.now()/1000)),MerOrderNo:order,PeriodNo:period});
 const c=createCipheriv("aes-256-cbc",config.key,config.iv);
 const body=new URLSearchParams({MerchantID_:config.merchant,PostData_:c.update(params.toString(),"utf8","hex")+c.final("hex")});
 const response=await request("https://ccore.newebpay.com/MPG/period/query",{method:"POST",body,redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error("QUERY_HTTP_FAILED");
 const raw=await response.text();
 if(raw.length>65536)throw Error("QUERY_TOO_LARGE");
 const envelope=JSON.parse(raw);
 const encrypted=envelope.Period;
 if(typeof encrypted!=="string"||! /^(?:[a-fA-F0-9]{32})+$/.test(encrypted))throw Error("QUERY_RESPONSE_INVALID");
 const d=createDecipheriv("aes-256-cbc",config.key,config.iv);
 const decoded=JSON.parse(d.update(encrypted,"hex","utf8")+d.final("utf8"));
 const r=decoded.result;
 if(decoded.status!=="SUCCESS"||!r||r.MerchantID!==config.merchant||r.MerchantOrderNo!==order||r.PeriodNo!==period||r.PeriodType!=="M"||String(r.PeriodAmt)!=="60"||String(r.TotalTimes)!=="12")throw Error("MANDATE_MISMATCH");
 return {order,period,amount:60,mandateVerified:true,paymentVerified:false,status:r.Status,alreadyTimes:r.AlreadyTimes};
}
// A mandate query does not establish an individual successful charge.
