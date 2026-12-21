'use client';
import {useEffect,useState} from 'react';

type TradeAction = 'Receive' | 'Deposit' | 'Withdraw' | 'Buy' | 'Sell';

const tokens = [
  {symbol:'USDT',name:'Tether',mark:'₮',tone:'teal'},
  {symbol:'USDC',name:'USD Coin',mark:'$',tone:'blue'},
  {symbol:'BTC',name:'Bitcoin',mark:'₿',tone:'orange'},
  {symbol:'ETH',name:'Ethereum',mark:'Ξ',tone:'indigo'},
  {symbol:'SOL',name:'Solana',mark:'≋',tone:'violet'},
  {symbol:'TRX',name:'TRON',mark:'T',tone:'red'},
  {symbol:'XRP',name:'XRP',mark:'X',tone:'gray'}
] as const;

type Quote = {symbol:string;price:number;asOf:number|null};
const money = new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',minimumFractionDigits:2,maximumFractionDigits:2});

export default function TradeWallet({openWallet}:{openWallet:()=>void}){
  const [hidden,setHidden]=useState(false);
  const [notice,setNotice]=useState<TradeAction|null>(null);
  const [quotes,setQuotes]=useState<Quote[]>([]);
  const [rateStatus,setRateStatus]=useState<'loading'|'ready'|'unavailable'>('loading');
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    async function refresh(){
      try {
        const r=await fetch('/api/crypto-rates',{signal:controller.signal,cache:'no-cache'});
        if(!r.ok)throw new Error('Rates unavailable');
        const data=await r.json() as {currency?:string;quotes?:Quote[]};
        const valid=Array.isArray(data.quotes)?data.quotes.filter(q=>tokens.some(t=>t.symbol===q.symbol)&&Number.isFinite(q.price)&&q.price>0):[];
        if(data.currency!=='NGN'||!valid.length)throw new Error('Invalid rates');
        if(active){setQuotes(valid);setRateStatus('ready')}
      } catch {
        if(active){setQuotes([]);setRateStatus('unavailable')}
      }
    }
    void refresh();
    const timer=setInterval(refresh,60000);
    return ()=>{active=false;clearInterval(timer);controller.abort()};
  },[]);
  const comingSoon=(action:TradeAction)=>setNotice(action);
  return <section className="trade-wallet" aria-label="Crypto trade wallet">
    <div className="trade-hero">
      <div className="trade-topline"><span>Trade wallet</span><span className="trade-currency">NGN</span></div>
      <div className="trade-balance-line"><div><small>Available trade balance</small><strong>{hidden?'••••••':'—'}</strong></div><button type="button" className="trade-visibility" aria-label={hidden?'Show trade balance':'Hide trade balance'} onClick={()=>setHidden(v=>!v)}>{hidden?'Show':'Hide'}</button></div>
      <p className="trade-hero-note">Crypto trading is not active yet.</p>
      <div className="trade-actions">
        <button type="button" onClick={()=>comingSoon('Receive')}><span aria-hidden="true">↙</span> Receive</button>
        <button type="button" onClick={()=>comingSoon('Deposit')}><span aria-hidden="true">＋</span> Deposit</button>
        <button type="button" onClick={()=>comingSoon('Withdraw')}><span aria-hidden="true">↗</span> Withdraw</button>
      </div>
    </div>
    <div className="trade-market">
      <div className="trade-section-title"><h2>Market prices</h2><small>{rateStatus==='loading'?'Loading…':rateStatus==='ready'?'Quidax · NGN':'Unavailable'}</small></div>
      <div className="trade-market-grid trade-rates-list">{tokens.map(t=>{
        const quote=quotes.find(q=>q.symbol===t.symbol);
        const stale=quote?.asOf!=null && Date.now()-quote.asOf>15*60*1000;
        return <div className="trade-token" key={t.symbol}><span className={'trade-token-mark '+t.tone} aria-hidden="true">{t.mark}</span><div><strong>{t.name}</strong><small>{t.symbol}</small></div><div className="trade-quote"><b aria-label={quote?undefined:'No market price'}>{quote?money.format(quote.price):'—'}</b>{quote?.asOf!=null&&<small>{stale?'Last known · ':''}{new Date(quote.asOf).toLocaleTimeString('en-NG',{hour:'2-digit',minute:'2-digit'})}</small>}</div></div>
      })}</div>
      <p className="trade-rates-note">{rateStatus==='unavailable'?'Market prices could not be loaded. Retrying automatically.': 'Reference prices only, not EL SAYYEED SUB buy or sell rates. Refreshes every minute.'}</p>
      <div className="trade-buy-sell"><button type="button" onClick={()=>comingSoon('Buy')}>Buy crypto</button><button type="button" onClick={()=>comingSoon('Sell')}>Sell crypto</button></div>
    </div>
    <div className="trade-history"><div className="trade-section-title"><h2>Trade history</h2></div><div className="trade-empty"><span aria-hidden="true">⇄</span><strong>No trades yet</strong><p>Completed crypto trades will appear here once the service is connected.</p></div></div>
    <button type="button" className="trade-wallet-link" onClick={openWallet}>Open personal wallet <span aria-hidden="true">›</span></button>
    {notice&&<div className="trade-soon" role="status"><div><strong>Coming soon</strong><small>{notice} crypto will be available after activation.</small></div><button type="button" aria-label="Dismiss message" onClick={()=>setNotice(null)}>×</button></div>}
  </section>;
}
