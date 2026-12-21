'use client';
import {useEffect,useRef,useState} from 'react';

type TradeAction='Receive'|'Withdraw';
const tokens=[
 {symbol:'BTC',name:'Bitcoin'},
 {symbol:'ETH',name:'Ethereum'},
 {symbol:'USDC',name:'USD Coin'},
 {symbol:'USDT',name:'Tether'},
 {symbol:'SOL',name:'Solana'},
 {symbol:'TRX',name:'TRON'},
 {symbol:'XRP',name:'XRP'}
] as const;
type Token=typeof tokens[number];
type Quote={symbol:string;price:number;changePercent:number|null};
type Point={time:number;price:number};
const ranges=['1D','1W','1M','1Y'] as const;
type Range=typeof ranges[number];
const percent=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'});
function money(n:number){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:n<1?4:2}).format(n)}
function CoinLogo({token}:{token:Token}){return <img src={'/crypto-icons/'+token.symbol.toLowerCase()+'.png'} width={34} height={34} alt="" className="trade-coin-logo"/>}
function Change({value}:{value:number|null|undefined}){
 const v=typeof value==='number'&&Number.isFinite(value)?value:null;
 const tone=v===null||Math.abs(v)<0.005?'neutral':v>0?'gain':'loss';
 return <span className={'trade-move '+tone}>{v===null?'—':percent.format(v)+'%'}</span>;
}
function TradeActions({onAction}:{onAction:(action:TradeAction)=>void}){
 return <div className="trade-actions">{([{name:'Receive',icon:'↓'},{name:'Withdraw',icon:'↑'}] as const).map(a=><button type="button" key={a.name} onClick={()=>onAction(a.name)}><span aria-hidden="true" className="trade-action-icon">{a.icon}</span>{a.name}</button>)}</div>;
}
function PriceChart({points}:{points:Point[]}){
 const lo=Math.min(...points.map(p=>p.price)),hi=Math.max(...points.map(p=>p.price));
 const first=points[0].time,last=points[points.length-1].time;
 const scale=Math.max(hi-lo,hi*0.0001);
 const coords=points.map(p=>[6+((p.time-first)/Math.max(1,last-first))*308,12+(1-(p.price-lo)/scale)*132]);
 const line=coords.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' ');
 const fill='6,153 '+line+' 314,153';
 return <div className="trade-chart-body"><div className="trade-chart-scale"><span>{money(hi)}</span><span>{money(lo)}</span></div><svg viewBox="0 0 320 160" role="img" aria-label="Historical USD closing prices" preserveAspectRatio="none"><defs><linearGradient id="trade-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#ff1647" stopOpacity=".20"/><stop offset="100%" stopColor="#ff1647" stopOpacity=".025"/></linearGradient></defs><path d="M6 46 H314 M6 99 H314 M6 153 H314" stroke="#f1e5e9" strokeWidth="1" strokeDasharray="4 5" fill="none"/><polygon points={fill} fill="url(#trade-chart-fill)"/><polyline points={line} stroke="#d00032" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" fill="none" vectorEffect="non-scaling-stroke"/></svg></div>;
}
export default function TradeWallet({openWallet}:{openWallet:()=>void}){
 const [hidden,setHidden]=useState(false);
 const [notice,setNotice]=useState<TradeAction|null>(null);
 const [quotes,setQuotes]=useState<Quote[]>([]);
 const [rateStatus,setRateStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
 const [selected,setSelected]=useState<Token|null>(null);
 const [range,setRange]=useState<Range>('1D');
 const [chart,setChart]=useState<{symbol:string;range:Range;points:Point[];status:'loading'|'ready'|'unavailable'}|null>(null);
 const top=useRef<HTMLElement>(null);
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  async function refresh(){
   try{
    const response=await fetch('/api/crypto-market',{signal:controller.signal,cache:'no-cache'});
    if(!response.ok)throw new Error('Rates unavailable');
    const data=await response.json() as {currency?:string;quotes?:Quote[]};
    const valid=Array.isArray(data.quotes)?data.quotes.filter(q=>tokens.some(t=>t.symbol===q.symbol)&&Number.isFinite(q.price)&&q.price>0):[];
    if(data.currency!=='USD'||!valid.length)throw new Error('Invalid rates');
    if(active){setQuotes(valid);setRateStatus('ready')}
   }catch{if(active)setRateStatus('unavailable')}
  }
  void refresh();const timer=setInterval(refresh,60000);
  return()=>{active=false;clearInterval(timer);controller.abort()};
 },[]);
 useEffect(()=>{
  if(!selected)return;
  const symbol=selected.symbol;let active=true;const controller=new AbortController();
  setChart({symbol,range,points:[],status:'loading'});
  async function refresh(){
   try{
    const response=await fetch('/api/crypto-market?symbol='+symbol+'&range='+range,{signal:controller.signal,cache:'no-cache'});
    if(!response.ok)throw new Error('Chart unavailable');
    const data=await response.json() as {currency?:string;symbol?:string;range?:string;points?:Point[]};
    const valid=Array.isArray(data.points)?data.points.filter(p=>Number.isFinite(p.time)&&Number.isFinite(p.price)&&p.price>0).sort((a,b)=>a.time-b.time):[];
    if(data.currency!=='USD'||data.symbol!==symbol||data.range!==range||valid.length<2)throw new Error('Invalid chart');
    if(active)setChart({symbol,range,points:valid,status:'ready'});
   }catch{if(active)setChart({symbol,range,points:[],status:'unavailable'})}
  }
  void refresh();const timer=setInterval(refresh,60000);
  return()=>{active=false;clearInterval(timer);controller.abort()};
 },[selected,range]);
 useEffect(()=>{top.current?.scrollIntoView({block:'start',behavior:'auto'})},[selected]);
 function openToken(token:Token){setNotice(null);setRange('1D');setSelected(token)}
 function back(){setNotice(null);setSelected(null)}
 const quote=selected?quotes.find(q=>q.symbol===selected.symbol):undefined;
 const visibleChart=selected&&chart?.symbol===selected.symbol&&chart.range===range?chart:null;
 const rateLabel=rateStatus==='loading'?'Updating…':rateStatus==='unavailable'?(quotes.length?'Last known':'Unavailable'):'USD market rates';
 return <section ref={top} className={'trade-wallet'+(selected?' trade-detail':'')} aria-label={selected?selected.name+' market details':'Crypto trade wallet'}>
  <div className="trade-brandbar">
   {selected?<><button type="button" className="trade-back" aria-label="Back to Trade" onClick={back}>‹</button><strong>{selected.name}</strong><span className="trade-brand-spacer"/></>:<><img className="trade-brand-logo" src="/sayyeed-icon.svg" width={30} height={30} alt=""/><strong>EL SAYYEED SUB</strong><span className="trade-brand-spacer"/></>}
  </div>
  {selected?<div className="trade-detail-body">
   <div className="trade-detail-identity"><CoinLogo token={selected}/><h1>{selected.name} ({selected.symbol})</h1></div>
   <div className="trade-detail-price"><strong>{quote?money(quote.price):'—'}</strong><div><Change value={quote?.changePercent}/><small>Today · USD</small>{rateStatus==='unavailable'&&<small>{quote?'Last known':'Unavailable'}</small>}</div></div>
   <div className="trade-chart">
    {visibleChart?.status==='ready'?<PriceChart points={visibleChart.points}/>:<div className="trade-chart-empty" role="status">{visibleChart?.status==='unavailable'?'Chart temporarily unavailable':'Loading chart…'}</div>}
    <div className="trade-ranges" aria-label="Price history period">{ranges.map(r=><button type="button" key={r} className={range===r?'active':''} aria-pressed={range===r} onClick={()=>setRange(r)}>{r}</button>)}</div>
   </div>
   <div className="trade-holdings"><span>Holdings</span><strong>— {selected.symbol}</strong></div>
   <div className="trade-detail-empty"><span aria-hidden="true">≡</span><p>No transactions yet</p></div>
   <TradeActions onAction={setNotice}/>
   <p className="trade-detail-note">Trading coming soon · Market reference prices</p>
  </div>:<div className="trade-overview">
   <div className="trade-console">
    <h1>Trade wallet</h1><div className="trade-balance-line"><div><small>Balance</small><strong>{hidden?'••••••':'$0.00'}</strong></div><button type="button" className="trade-visibility" aria-label={hidden?'Show trade balance':'Hide trade balance'} onClick={()=>setHidden(v=>!v)}>{hidden?'Show':'Hide'}</button></div>
    <p className="trade-hero-note">Trading coming soon</p>
    <TradeActions onAction={setNotice}/>
   </div>
   <div className="trade-market"><div className="trade-section-title"><h2>{rateLabel}</h2><span>Holdings</span></div>
    <div className="trade-rates-list">{tokens.map(t=>{
     const q=quotes.find(x=>x.symbol===t.symbol);
     return <button type="button" className="trade-token" key={t.symbol} onClick={()=>openToken(t)} aria-label={'View '+t.name+' market details'}>
      <div className="trade-asset"><CoinLogo token={t}/><div><strong>{t.symbol}</strong><small>{t.name}</small></div></div>
      <div className="trade-quote"><strong>{q?money(q.price):'—'}</strong><Change value={q?.changePercent}/></div>
      <span className="trade-quantity">—</span><span className="trade-chevron" aria-hidden="true">›</span>
     </button>
    })}</div>
    <div className="trade-market-meta"><span>Market reference prices · Change today</span><button type="button" onClick={openWallet}>Personal wallet ›</button></div>
   </div>
  </div>}
  {notice&&<div className="trade-soon" role="status"><div><strong>Coming soon</strong><small>{notice} crypto will be available after activation.</small></div><button type="button" aria-label="Dismiss message" onClick={()=>setNotice(null)}>×</button></div>}
 </section>;
}
