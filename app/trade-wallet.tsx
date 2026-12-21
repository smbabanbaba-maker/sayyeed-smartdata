'use client';
import {useEffect,useRef,useState} from 'react';

type TradeAction='Receive'|'Withdraw';
const tokens=[
  {symbol:'USDT',name:'Tether'},
  {symbol:'USDC',name:'USD Coin'},
  {symbol:'BTC',name:'Bitcoin'},
  {symbol:'ETH',name:'Ethereum'},
  {symbol:'SOL',name:'Solana'},
  {symbol:'TRX',name:'TRON'},
  {symbol:'XRP',name:'XRP'}
] as const;

type Quote={symbol:string;price:number;asOf:number|null;changePercent?:number|null};
const money=new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',minimumFractionDigits:2,maximumFractionDigits:2});
const percent=new Intl.NumberFormat('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'});

export default function TradeWallet({openWallet}:{openWallet:()=>void}){
 const [hidden,setHidden]=useState(false);
 const [allRates,setAllRates]=useState(false);
 const [paused,setPaused]=useState(false);
 const rail=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(allRates||paused||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const timer=window.setInterval(()=>{
   const el=rail.current;
   if(!el||document.hidden||el.scrollWidth<=el.clientWidth+2)return;
   const card=el.firstElementChild as HTMLElement|null;
   if(!card)return;
   const step=card.getBoundingClientRect().width+8;
   const end=el.scrollWidth-el.clientWidth;
   el.scrollTo({left:el.scrollLeft>=end-3?0:Math.min(end,el.scrollLeft+step),behavior:'smooth'});
  },1000);
  return()=>window.clearInterval(timer);
 },[allRates,paused]);
 const [notice,setNotice]=useState<TradeAction|null>(null);
 const [quotes,setQuotes]=useState<Quote[]>([]);
 const [rateStatus,setRateStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
 useEffect(()=>{
  let active=true;
  const controller=new AbortController();
  async function refresh(){
   try{
    const r=await fetch('/api/crypto-rates',{signal:controller.signal,cache:'no-cache'});
    if(!r.ok)throw new Error('Rates unavailable');
    const data=await r.json() as {currency?:string;quotes?:Quote[]};
    const valid=Array.isArray(data.quotes)?data.quotes.filter(q=>tokens.some(t=>t.symbol===q.symbol)&&Number.isFinite(q.price)&&q.price>0):[];
    if(data.currency!=='NGN'||!valid.length)throw new Error('Invalid rates');
    if(active){setQuotes(valid);setRateStatus('ready')}
   }catch{if(active){setQuotes([]);setRateStatus('unavailable')}}
  }
  void refresh();
  const timer=setInterval(refresh,60000);
  return()=>{active=false;clearInterval(timer);controller.abort()};
 },[]);
 const latest=quotes.reduce((max,q)=>q.asOf!=null&&Number.isFinite(q.asOf)?Math.max(max,q.asOf):max,0);
 const stale=latest>0&&Date.now()-latest>15*60*1000;
 const status=rateStatus==='ready'?(stale?'Last known':'Market data'):rateStatus==='loading'?'Updating':'Unavailable';
 return <section className="trade-wallet" aria-label="Crypto trade wallet">
  <div className="trade-console">
   <div className="trade-console-top"><h1>Trade</h1><span className="trade-currency">USD</span></div>
   <div className="trade-balance-line"><div><small>Trade balance</small><strong>{hidden?'••••••':'$—'}</strong></div><button type="button" className="trade-visibility" aria-label={hidden?'Show trade balance':'Hide trade balance'} onClick={()=>setHidden(v=>!v)}>{hidden?'Show':'Hide'}</button></div>
   <div className="trade-actions">
    {([{name:'Receive',icon:'↓'},{name:'Withdraw',icon:'↑'}] as const).map(a=><button type="button" key={a.name} onClick={()=>setNotice(a.name)}><span className="trade-action-icon" aria-hidden="true">{a.icon}</span>{a.name}</button>)}
   </div>
   <p className="trade-hero-note">Coming soon</p>
  </div>
  <div className="trade-market">
   <div className="trade-section-title"><h2>Market rates</h2><button className="trade-all" type="button" aria-expanded={allRates} onClick={()=>setAllRates(v=>!v)}>{allRates?'Show less':'All rates'} <span aria-hidden="true">{allRates?'⌃':'›'}</span></button></div>
   <div className="trade-market-sub"><span className={'trade-live '+(rateStatus==='ready'&&!stale?'is-ready':'')}><i aria-hidden="true"/>{status} · NGN</span>{!allRates&&<button type="button" className="trade-pause" aria-label={paused?'Resume moving rates':'Pause moving rates'} onClick={()=>setPaused(v=>!v)}>{paused?'Play':'Pause'}</button>}</div>
   <div className={'trade-rates-list'+(allRates?' expanded':'')} ref={rail} onTouchStart={()=>setPaused(true)} onPointerDown={()=>setPaused(true)} onKeyDown={()=>setPaused(true)} tabIndex={0} aria-label="Crypto market prices">
    {tokens.map(t=>{
     const quote=quotes.find(q=>q.symbol===t.symbol);
     const move=quote&&typeof quote.changePercent==='number'&&Number.isFinite(quote.changePercent)?quote.changePercent:null;
     const tone=move===null||Math.abs(move)<0.005?'neutral':move>0?'gain':'loss';
     return <div className="trade-token" key={t.symbol}>
      <div className="trade-asset"><img src={'/crypto-icons/'+t.symbol.toLowerCase()+'.png'} width={32} height={32} alt="" className="trade-coin-logo"/><div><strong>{t.symbol}</strong><small>{t.name}</small></div></div>
      <div className="trade-token-values"><div className="trade-quote"><strong>{quote?money.format(quote.price):'—'}</strong>{quote?.asOf!=null&&Date.now()-quote.asOf>15*60*1000&&<small>Last known</small>}</div>
       <div className={'trade-move '+tone} aria-label={move===null?'Change unavailable':percent.format(move)+' percent change from market open'}><span aria-hidden="true">{tone==='gain'?'▲':tone==='loss'?'▼':'·'}</span>{move===null?'—':percent.format(move)+'%'}</div></div>
     </div>
    })}
   </div>
   <p className="trade-rates-note">{rateStatus==='unavailable'?'Prices unavailable · Retrying automatically':'Reference prices · Change vs. market open · Updates every minute'}</p>
  </div>
  <div className="trade-history"><div className="trade-section-title"><h2>Trade history</h2><button className="trade-all" type="button" onClick={openWallet}>Personal wallet ›</button></div><div className="trade-empty"><span className="trade-empty-icon" aria-hidden="true">⇄</span><strong>No trades yet</strong></div></div>
  {notice&&<div className="trade-soon" role="status"><div><strong>Coming soon</strong><small>{notice} crypto will be available after activation.</small></div><button type="button" aria-label="Dismiss message" onClick={()=>setNotice(null)}>×</button></div>}
 </section>;
}
