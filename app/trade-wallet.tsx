'use client';
import {useEffect,useState} from 'react';

type TradeAction='Receive'|'Deposit'|'Withdraw'|'Buy'|'Sell';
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
   <div className="trade-console-top"><span className="trade-kicker"><span className="trade-led" aria-hidden="true"/> DIGITAL ASSETS</span><span className="trade-currency">NGN</span></div>
   <div className="trade-balance-line"><div><small>Trade balance</small><strong>{hidden?'••••••':'—'}</strong></div><button type="button" className="trade-visibility" aria-label={hidden?'Show trade balance':'Hide trade balance'} onClick={()=>setHidden(v=>!v)}>{hidden?'Show':'Hide'}</button></div>
   <p className="trade-hero-note">Trading coming soon</p>
   <div className="trade-actions">
    {([{name:'Receive',icon:'↙'},{name:'Deposit',icon:'+'},{name:'Withdraw',icon:'↗'},{name:'Buy',icon:'⇣'},{name:'Sell',icon:'⇡'}] as const).map(a=><button type="button" key={a.name} onClick={()=>setNotice(a.name)}><span className="trade-action-icon" aria-hidden="true">{a.icon}</span><span>{a.name}</span></button>)}
   </div>
  </div>
  <div className="trade-market">
   <div className="trade-section-title"><h2>Crypto assets</h2><span className={'trade-live '+(rateStatus==='ready'&&!stale?'is-ready':'')}><i aria-hidden="true"/>{status}</span></div>
   <div className="trade-table-head" aria-hidden="true"><span>Asset</span><span>Price (NGN)</span><span>Change</span></div>
   <div className="trade-rates-list">
    {tokens.map(t=>{
     const quote=quotes.find(q=>q.symbol===t.symbol);
     const move=quote&&typeof quote.changePercent==='number'&&Number.isFinite(quote.changePercent)?quote.changePercent:null;
     const tone=move===null||Math.abs(move)<0.005?'neutral':move>0?'gain':'loss';
     return <div className="trade-token" key={t.symbol}>
      <div className="trade-asset"><img src={'/crypto-icons/'+t.symbol.toLowerCase()+'.png'} width={32} height={32} alt="" className="trade-coin-logo"/><div><strong>{t.symbol}</strong><small>{t.name}</small></div></div>
      <div className="trade-quote"><strong>{quote?money.format(quote.price):'—'}</strong>{quote?.asOf!=null&&Date.now()-quote.asOf>15*60*1000&&<small>Last known</small>}</div>
      <div className={'trade-move '+tone} aria-label={move===null?'Change unavailable':percent.format(move)+' percent change from market open'}><span aria-hidden="true">{tone==='gain'?'↗':tone==='loss'?'↘':'·'}</span>{move===null?'—':percent.format(move)+'%'}</div>
     </div>
    })}
   </div>
   <div className="trade-market-meta"><span>Quidax · {latest?new Date(latest).toLocaleTimeString('en-NG',{hour:'2-digit',minute:'2-digit'}):'NGN'}</span><span>Change vs. market open</span></div>
   <p className="trade-rates-note">{rateStatus==='unavailable'?'Market prices temporarily unavailable. Retrying automatically.':'Market reference prices only · Updates every minute'}</p>
  </div>
  <div className="trade-history"><div className="trade-section-title"><h2>Trade history</h2><span className="trade-history-count">0 trades</span></div><p>No trades yet.</p></div>
  <button type="button" className="trade-wallet-link" onClick={openWallet}>Personal wallet <span aria-hidden="true">›</span></button>
  {notice&&<div className="trade-soon" role="status"><div><strong>Coming soon</strong><small>{notice} crypto will be available after activation.</small></div><button type="button" aria-label="Dismiss message" onClick={()=>setNotice(null)}>×</button></div>}
 </section>;
}
