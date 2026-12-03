import {createCipheriv} from "node:crypto";
import {Buffer} from "node:buffer";
export const endpoint="https://ccore.newebpay.com/MPG/period";
export function testCheckout(config,order,email,now=new Date()){
 if(config.mode!=="test"||Buffer.byteLength(config.key||"")!==32||Buffer.byteLength(config.iv||"")!==16||! /^[A-Za-z0-9_]{1,15}$/.test(config.merchant||""))throw Error("TEST_CONFIG_INVALID");
 if(!order||! /^T[a-f0-9]{29}$/.test(order.order)||order.amount!==60||order.status!=="pending")throw Error("TEST_ORDER_INVALID");
 if(typeof email!=="string"||email.length>50||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("EMAIL_REQUIRED");
 const day=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Taipei",day:"2-digit"}).format(now);
 const params=new URLSearchParams({RespondType:"JSON",TimeStamp:String(Math.floor(now.getTime()/1000)),Version:"1.5",LangType:"zh-Tw",MerOrderNo:order.order,ProdDesc:"AI 軍火庫 VIP",PeriodAmt:"60",PeriodType:"M",PeriodPoint:day,PeriodStartType:"2",PeriodTimes:"12",PayerEmail:email,PaymentInfo:"N",OrderInfo:"N",NotifyURL:"https://eziafqttckcdvjxxvxsv.supabase.co/functions/v1/arsenal-subscription/test-notify"});
 const cipher=createCipheriv("aes-256-cbc",config.key,config.iv);
 return {action:endpoint,fields:{MerchantID_:config.merchant,PostData_:cipher.update(params.toString(),"utf8","hex")+cipher.final("hex")},environment:"test",amount:60,periods:12};
}
