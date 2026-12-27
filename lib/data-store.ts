import {alrahuzDataOffers,orderAlrahuzData,alrahuzDataQuotes} from './alrahuz-data';
import {alrahuzCapacity} from './alrahuz-checkout';
import type {admin} from './nomba';
export type DataSelection='1'|'2';
type Quote={sku:string;network:string;title:string;price:number;enabled:boolean};
export function dataQuotesForSelection(quotes:Quote[],_selection?:DataSelection):Quote[]{return quotes;}
export async function currentDataQuotes(_env=process.env,_now=Date.now(),_fresh=false):Promise<Quote[]>{
 return (await alrahuzDataQuotes(false)).map(q=>({sku:q.sku,network:q.network,title:q.title,price:q.price,enabled:q.eligible}));
}
export async function dataAvailability(db:ReturnType<typeof admin>,_fresh=true){return {alrahuz:await alrahuzCapacity(db,false)};}
export async function publicDataOffers(db:ReturnType<typeof admin>,_selection?:DataSelection,offlineOnly=false){
 return alrahuzDataOffers(db,offlineOnly);
}
export async function dataStoreAvailable(db:ReturnType<typeof admin>,selection?:{sku?:unknown;network?:unknown;amount?:unknown}){
 const offers=await publicDataOffers(db);
 if(typeof selection?.sku!=='string')return offers.some(q=>q.enabled);
 return offers.some(q=>q.sku===selection.sku&&q.network===selection.network&&q.price===selection.amount&&q.enabled);
}
export async function orderData(db:ReturnType<typeof admin>,uid:string,digest:string,x:any){
 if(x?.service!=='Data'||x.customerData!==true||x.acceptPilot!==true||typeof x.sku!=='string'||typeof x.phone!=='string'||!/^0[789]\\d{9}$/.test(x.phone)||typeof x.ref!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref)||typeof x.ported!=='boolean')return 'invalid';
 return orderAlrahuzData(db,uid,digest,x);
}
