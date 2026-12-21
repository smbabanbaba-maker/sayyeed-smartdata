// Public reference market data only. Never places orders or changes balances.
const PAIRS = {BTC:'XBTUSD', ETH:'ETHUSD', USDC:'USDCUSD', USDT:'USDTUSD', SOL:'SOLUSD', TRX:'TRXUSD', XRP:'XRPUSD', 'ADA':'ADAUSD', 'DOGE':'XDGUSD', 'AVAX':'AVAXUSD', 'DOT':'DOTUSD', 'LTC':'LTCUSD', 'LINK':'LINKUSD', 'BCH':'BCHUSD', 'XLM':'XLMUSD', 'UNI':'UNIUSD', 'ATOM':'ATOMUSD', 'ETC':'ETCUSD', 'AAVE':'AAVEUSD', 'ALGO':'ALGOUSD', 'FIL':'FILUSD', 'XTZ':'XTZUSD', 'DASH':'DASHUSD', 'ZEC':'ZECUSD', 'COMP':'COMPUSD', 'BAT':'BATUSD', 'MANA':'MANAUSD', 'SAND':'SANDUSD', 'CRV':'CRVUSD', 'SNX':'SNXUSD', 'KSM':'KSMUSD', 'GRT':'GRTUSD', 'ICP':'ICPUSD', '1INCH':'1INCHUSD'} as const;
const RANGES = {'LIVE':{days:1/48,interval:1},'1H':{days:1/24,interval:1},'4H':{days:1/6,interval:5},'1D':{days:1,interval:15},'1W':{days:7,interval:240},'1M':{days:30,interval:1440},'1Y':{days:365,interval:1440}} as const;
type SymbolKey=keyof typeof PAIRS;
type RangeKey=keyof typeof RANGES;
const headers={'Cache-Control':'public, s-maxage=60, stale-while-revalidate=60'};
const unavailable=(message:string)=>Response.json({source:'Kraken',currency:'USD',error:message},{status:503,headers:{'Cache-Control':'no-store'}});
function positive(value:unknown):number|null{
 const n=typeof value==='string'&&value.trim()?Number(value):typeof value==='number'?value:NaN;
 return Number.isFinite(n)&&n>0?n:null;
}
function nonnegative(value:unknown):number|null{
 const n=typeof value==='string'&&value.trim()?Number(value):typeof value==='number'?value:NaN;
 return Number.isFinite(n)&&n>=0?n:null;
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
    const price=positive(row[4]);const time=positive(row[0]);const open=positive(row[1]);const high=positive(row[2]);const low=positive(row[3]);const volume=nonnegative(row[6]);
    return price!==null&&time!==null&&open!==null&&high!==null&&low!==null&&high>=Math.max(open,price)&&low<=Math.min(open,price)&&time>=since&&time<=Date.now()/1000+60?[{time:time*1000,price,open,high,low,volume}]:[];
   }).sort((a,b)=>a.time-b.time);
   if(points.length<2)throw new Error('No historical points');
   return Response.json({source:'Kraken',currency:'USD',symbol,range,points},{headers});
  }catch{return unavailable('Chart temporarily unavailable')}
 }
 // Batch ticker calls to avoid one upstream request per displayed token. Fall back
 // to the individual market only where the batch does not supply its quote.
 const symbols=Object.keys(PAIRS) as SymbolKey[];
 function tickerQuote(symbol:SymbolKey,value:unknown){
  const ticker=value as {c?:unknown[];o?:unknown;h?:unknown[];l?:unknown[];v?:unknown[];p?:unknown[];t?:unknown[];a?:unknown[];b?:unknown[]}|undefined;
  const price=positive(ticker?.c?.[0]);const open=positive(ticker?.o);
  if(price===null)return null;
  const change=open!==null?((price-open)/open)*100:null;
  const v=nonnegative(ticker?.v?.[1]), vwap=positive(ticker?.p?.[1]);
  return {symbol,price,changePercent:change!==null&&Number.isFinite(change)?change:null,
    open,high24h:positive(ticker?.h?.[1]),low24h:positive(ticker?.l?.[1]),
    volume24h:v,volumeUsd24h:v!==null&&vwap!==null&&Number.isFinite(v*vwap)?v*vwap:null,
    trades24h:nonnegative(ticker?.t?.[1]),bid:positive(ticker?.b?.[0]),ask:positive(ticker?.a?.[0])};
 }
 function matchMarket(symbol:SymbolKey,result:Record<string,unknown>){
  const pair=PAIRS[symbol],base=pair.slice(0,-3);
  const keys=[pair,base+'ZUSD','X'+base+'USD','X'+base+'ZUSD'];
  return keys.map(key=>result[key]).find(value=>value!==undefined);
 }
 const groups=Array.from({length:Math.ceil(symbols.length/8)},(_,i)=>symbols.slice(i*8,i*8+8));
 const batches=await Promise.all(groups.map(async group=>{
  try{
   const result=await marketRequest('Ticker',new URLSearchParams({pair:group.map(s=>PAIRS[s]).join(',')}));
   return group.map(symbol=>tickerQuote(symbol,matchMarket(symbol,result)));
  }catch{return group.map(()=>null)}
 }));
 const bySymbol=new Map(batches.flat().filter(q=>q!==null).map(q=>[q!.symbol,q!]));
 const missing=symbols.filter(symbol=>!bySymbol.has(symbol));
 // Bound fallback concurrency even if a newly listed asset is unavailable.
 for(let i=0;i<missing.length;i+=4){
  const fallback=await Promise.all(missing.slice(i,i+4).map(async symbol=>{
   try{
    const result=await marketRequest('Ticker',new URLSearchParams({pair:PAIRS[symbol]}));
    return tickerQuote(symbol,Object.values(result)[0]);
   }catch{return null}
  }));
  for(const q of fallback)if(q)bySymbol.set(q.symbol,q);
 }
 const quotes=symbols.map(symbol=>bySymbol.get(symbol)??null);
 const valid=quotes.filter(q=>q!==null);
 if(!valid.length)return unavailable('Market prices temporarily unavailable');
 return Response.json({source:'Kraken',currency:'USD',asOf:Date.now(),quotes:valid},{headers});
}
