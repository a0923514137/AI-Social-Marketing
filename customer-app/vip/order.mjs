// No provider request or payment activation.
export function createOrderService({hash,findSession,findOpenOrder,insertOrder,random,clock=()=>Date.now()}){
 return async function createOrder(token){
 if(typeof token!=="string"||! /^[a-f0-9]{64}$/.test(token))throw Error("AUTH_REQUIRED");
 const session=await findSession(await hash(token));
 if(!session||session.kind!=="member"||!/^U[0-9a-f]{32}$/i.test(session.line_user_id)||!(Date.parse(session.expires_at)>clock()))throw Error("MEMBER_SESSION_REQUIRED");
 const sub=session.line_user_id;
 const existing=await findOpenOrder(sub);
 if(existing)return {order:existing.merchant_order_no,amount:60,status:existing.status,paymentEnabled:false};
 const order="A"+random().slice(0,29);
 if(!/^A[a-f0-9]{29}$/.test(order))throw Error("ORDER_ID_INVALID");
 try{await insertOrder({line_user_id:sub,merchant_order_no:order,amount:60,status:"pending"});}
 catch(e){if(e?.code!=="23505")throw e;const winner=await findOpenOrder(sub);if(!winner)throw e;return {order:winner.merchant_order_no,amount:60,status:winner.status,paymentEnabled:false};}
 return {order,amount:60,status:"pending",paymentEnabled:false};
 };
}
