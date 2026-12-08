// Server only. Never bundle into the public website.
import { Buffer } from "node:buffer";
import { scryptSync, timingSafeEqual, randomBytes } from "node:crypto";
export function taiwanMonth(now=new Date()){
 const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit"}).formatToParts(now);
 return p.find(x=>x.type==="year").value+"-"+p.find(x=>x.type==="month").value;
}
export function hashPassword(password){
 if(typeof password!=="string"||password.length<8||password.length>128)throw new Error("invalid_password");
 const salt=randomBytes(16).toString("hex");
 return salt+":"+scryptSync(password,salt,64).toString("hex");
}
export function verifyMonthlyPassword(password,record,now=new Date()){
 if(!record||record.month!==taiwanMonth(now)||record.enabled!==true||typeof password!=="string"||password.length<8||password.length>128)return false;
 if(typeof record.hash!=="string"||! /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(record.hash))return false;
 const [salt,hash]=record.hash.split(":");
 return timingSafeEqual(scryptSync(password,salt,64),Buffer.from(hash,"hex"));
}
// Caller must enforce persistent rate limits before verification and protect every resource.
// This module does not issue sessions or expose resources.
