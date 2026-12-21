'use client';
import {useState} from 'react';

type TradeAction = 'Receive' | 'Deposit' | 'Withdraw' | 'Buy' | 'Sell';

const tokens = [
  {symbol:'USDT',name:'Tether',mark:'₮',tone:'teal'},
  {symbol:'USDC',name:'USD Coin',mark:'$',tone:'blue'}
] as const;

export default function TradeWallet({openWallet}:{openWallet:()=>void}){
  const [hidden,setHidden]=useState(false);
  const [notice,setNotice]=useState<TradeAction|null>(null);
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
      <div className="trade-section-title"><h2>Exchange rates</h2><small>Unavailable</small></div>
      <div className="trade-market-grid">{tokens.map(t=><div className="trade-token" key={t.symbol}><span className={'trade-token-mark '+t.tone} aria-hidden="true">{t.mark}</span><div><strong>{t.name}</strong><small>{t.symbol}</small></div><b aria-label="No live quote">—</b></div>)}</div>
      <div className="trade-buy-sell"><button type="button" onClick={()=>comingSoon('Buy')}>Buy crypto</button><button type="button" onClick={()=>comingSoon('Sell')}>Sell crypto</button></div>
    </div>
    <div className="trade-history"><div className="trade-section-title"><h2>Trade history</h2></div><div className="trade-empty"><span aria-hidden="true">⇄</span><strong>No trades yet</strong><p>Completed crypto trades will appear here once the service is connected.</p></div></div>
    <button type="button" className="trade-wallet-link" onClick={openWallet}>Open personal wallet <span aria-hidden="true">›</span></button>
    {notice&&<div className="trade-soon" role="status"><div><strong>Coming soon</strong><small>{notice} crypto will be available after activation.</small></div><button type="button" aria-label="Dismiss message" onClick={()=>setNotice(null)}>×</button></div>}
  </section>;
}
