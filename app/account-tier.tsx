'use client';
import './account-tier.css';

type Limit = { max:number; daily:number };
export type AccountTierStatus = {
  level:1;
  launchLimits:Limit;
  plannedHigherTierLimits:{tier2:Limit;tier3:Limit};
  activeDepositLimits:Limit|null;
  upgradeAvailable:boolean;
  fundingAvailable:boolean;
  publicPurchases:boolean;
};
const money=(kobo:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(kobo/100);

export default function AccountTierPanel({tier,verified,pilotData,go}:{tier:AccountTierStatus|null;verified:boolean;pilotData:boolean;go:(view:string)=>void}){
  return <section className="account-tier-panel">
    <div className="account-tier-hero">
      <div><small>EL SAYYEED SUB · ACCOUNT LEVEL</small><h2>Tier 1</h2><p>{verified?'Email verified':'Verify your email to continue'}</p></div>
      <span className="account-tier-mark" aria-hidden="true">1</span>
    </div>
    <div className="account-tier-card">
      <h3>Wallet deposit limits</h3>
      {!tier?<p role="status">Checking account limits…</p>:<>
        <div className="account-tier-limits"><div><small>{tier.activeDepositLimits?'Current per transfer':'Planned per transfer'}</small><strong>{money((tier.activeDepositLimits||tier.launchLimits).max)}</strong></div><div><small>{tier.activeDepositLimits?'Current daily limit':'Planned daily limit'}</small><strong>{money((tier.activeDepositLimits||tier.launchLimits).daily)}</strong></div></div>
        {tier.activeDepositLimits?<p>{tier.activeDepositLimits.max!==tier.launchLimits.max?'Operator test limits are currently in effect.':'Tier 1 bank funding is enabled.'}</p>:<p>Public bank deposits are not enabled for this account yet. The planned limits apply after approval.</p>}
        {tier.fundingAvailable&&<button type="button" className="outline" onClick={()=>go('Fund Wallet')}>Open bank account</button>}
      </>}
    </div>
    <div className="account-tier-card">
      <h3>Data and other services</h3>
      <p>Tier 1 is the standard level for buying data and available digital services; a higher account tier is not required for ordinary purchases.</p>
      <p>{tier?.publicPurchases?'Service purchases are enabled.':pilotData?'A real MTN operator test is available to verify delivery.':'Purchases will open after payment and delivery checks are complete.'}</p>
      <button type="button" className="outline" onClick={()=>go(pilotData?'Data':'Services')}>{pilotData?'Open data test':'View services'}</button>
    </div>
    {tier&&<div className="account-tier-card">
      <h3>Increase your limits</h3>
      {([['Tier 2', 'Identity verification',tier.plannedHigherTierLimits.tier2],['Tier 3','Enhanced verification',tier.plannedHigherTierLimits.tier3]] as const).map(([name,requirement,limits])=><div className="account-tier-upgrade" key={name}><div><strong>{name}</strong><small>{requirement}</small><small>Proposed: {money(limits.max)} per deposit · {money(limits.daily)} daily</small></div><span>Not active</span></div>)}
      <p>Higher tiers require approved verification. Do not submit BVN or identity documents until the secure verification process is available.</p>
    </div>}
    <button type="button" className="outline" onClick={()=>go('Profile')}>Back to profile</button>
  </section>;
}
