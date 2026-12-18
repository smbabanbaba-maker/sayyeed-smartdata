import {createHmac,createHash,timingSafeEqual} from 'node:crypto';

const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function readBilalEvent(raw:string,signature:string,token:string){
 if(!token||token.startsWith('sk_test_')||raw.length>32768||!/^sha256=[A-Fa-f0-9]{64}$/.test(signature))return null;
 const expected=createHmac('sha256',token).update(raw,'utf8').digest();
 const supplied=Buffer.from(signature.slice(7),'hex');
 if(supplied.length!==expected.length||!timingSafeEqual(expected,supplied))return null;
 let data:unknown;
 try{data=JSON.parse(raw)}catch{return null}
 if(!data||typeof data!=='object'||Array.isArray(data))return null;
 const e=data as Record<string,unknown>;
 // Support both documented webhook shapes; never treat a wallet credit as a customer deposit.
 if(e.event!==undefined&&e.event!=='transaction.completed')return {ignored:true as const};
 const transid=validId(e.transid)?e.transid:null;
 const requestId=validId(e['request-id'])?e['request-id']:null;
 const state=e.status;
 if(!transid&&!requestId||typeof state!=='string'||!['success','fail','pending','process'].includes(state))return null;
 const status=state==='process'?'pending':state;
 const service=validId(e.service)?e.service.toLowerCase():null;
 return {ignored:false as const,row:{event_hash:createHash('sha256').update(raw,'utf8').digest('hex'),provider_transid:transid,request_id:requestId,service,status}};
}
