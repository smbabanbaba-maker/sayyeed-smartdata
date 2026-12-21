// Public reference market data only. Never places orders or changes balances.
const PAIRS = {BTC:'XBTUSD', ETH:'ETHUSD', USDC:'USDCUSD', USDT:'USDTUSD', SOL:'SOLUSD', TRX:'TRXUSD', XRP:'XRPUSD'} as const;
const RANGES = {'1D':{days:1,interval:15},'1W':{days:7,interval:240},'1M':{days:30,interval:1440},'1Y':{days:365,interval:1440}} as const;
type SymbolKey=keyof typeof PAIRS;
type RangeKey=keyof typeof RANGES;
const headers={'Cache-Control':'public, s-maxage=60, stale-while-revalidate=60'};
const unavailable=(message:string)=>Response.json({source:'Kraken',currency:'USD',error:message},{status:503,headers:{'Cache-Control':'no-store'}});
function positive(value:unknown):number|null{
 const n=typeof value==='string'&&value.trim()?Number(value):typeof value==='number'?value:NaN;
 return Number.isFinite(n)&&n>0?n:null;
}
async function marketRequest(path:string,params:URLSearchParams):Promise<Record<string,unknown>>{
 const response=await fetch('https://api.kraken.com/0/public/'+path+'?'+params.toString(),{headers:{accept:'application/json'},next:{revalidate:60},signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new Error('Market unavailable');
 const body=await response.json() as {error?:unknown;result?:unknown};
 if(!Array.isArray(body.error)||body.error.length||!body.result||typeof body.result!=='object')throw new Error('Invalid market response');
 return body.result as Record<string,unknown>;
}
export async function GET(request:Request){
 const search=new URL(request.url).searchParams;
 const symbol=search.get('symbol');
 const range=search.get('range')||'1D';
 if(symbol!==null){
  if(!Object.prototype.hasOwnProperty.call(PAIRS,symbol)||!Object.prototype.hasOwnProperty.call(RANGES,range))return Response.json({error:'Invalid symbol or range'},{status:400});
  const config=RANGES[range as RangeKey];
  try{
   const since=Math.floor(Date.now()/1000)-config.days*86400;
   const result=await marketRequest('OHLC',new URLSearchParams({pair:PAIRS[symbol as SymbolKey],interval:String(config.interval),since:String(since)}));
   const rows=Object.entries(result).find(([key,value])=>key!=='last'&&Array.isArray(value))?.[1];
   if(!Array.isArray(rows))throw new Error('No history');
   const points=rows.flatMap(row=>{
    if(!Array.isArray(row))return [];
    const price=positive(row[4]);const time=positive(row[0]);
    return price!==null&&time!==null&&time>=since&&time<=Date.now()/1000+60?[{time:time*1000,price}]:[];
   }).sort((a,b)=>a.time-b.time);
   if(points.length<2)throw new Error('No historical points');
   return Response.json({source:'Kraken',currency:'USD',symbol,range,points},{headers});
  }catch{return unavailable('Chart temporarily unavailable')}
 }
 const quotes=await Promise.all((Object.keys(PAIRS) as SymbolKey[]).map(async symbol=>{
  try{
   const result=await marketRequest('Ticker',new URLSearchParams({pair:PAIRS[symbol]}));
   const first=Object.values(result)[0] as {c?:unknown[];o?:unknown}|undefined;
   const price=positive(first?.c?.[0]);const open=positive(first?.o);
   if(price===null)return null;
   const change=open!==null?((price-open)/open)*100:null;
   return {symbol,price,changePercent:change!==null&&Number.isFinite(change)?change:null};
  }catch{return null}
 }));
 const valid=quotes.filter(q=>q!==null);
 if(!valid.length)return unavailable('Market prices temporarily unavailable');
 return Response.json({source:'Kraken',currency:'USD',asOf:Date.now(),quotes:valid},{headers});
}
