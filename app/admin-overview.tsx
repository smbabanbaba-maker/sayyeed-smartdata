'use client';
import {useEffect,useState,useCallback} from 'react';
import AdminRecords from './admin-records';
import AdminPricing from './admin-pricing';
import AdminBanners from './admin-banners';
import {CustomerDataCheckout,CustomerDataReview} from './customer-data-checkout';
import {supabase} from './account';
import './admin-overview.css';
type Overview={
 updatedAt:string;accounts:number;pending:number;depositReview:number;orderCount:number;depositCount:number;
 recent:{orders:number;deposits:number;success:number;revenue:number;tracked:number;quotedMargin:number;credited:number;fees:number};
 recentOrders:{ref:string;service:string;state:string;cost:number;createdAt:string}[];
 recentDeposits:{state:string;gross:number;fee:number;credit:number;createdAt:string}[];
 funding:{operator:boolean;public:boolean;policy:{policy:string;max:number;daily:number}|null};
 data:{processor:string;offers:number;available:number;ceiling:number;automaticPriceConfigured:boolean}[];
 providers:{name:string;balance:number|null;available:number}[];
 pilots:{kyc:boolean;transfer:boolean}
};
const money=(v:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN'}).format(v/100);
const date=(v:string)=>new Date(v).toLocaleString('en-NG',{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'});
export default function AdminOverview(){
 const [section,setSection]=useState<'overview'|'pricing'|'customers'|'orders'|'report'|'banners'|'deposits'|'data'|'dataorders'>('overview');
 const [data,setData]=useState<Overview|null>(null),[status,setStatus]=useState('Loading business overview…'),[busy,setBusy]=useState(false);
 const refresh=useCallback(async()=>{
  setBusy(true);
  try{const {data:{session}}=await supabase().auth.getSession();if(!session)throw Error();const r=await fetch('/api/admin/overview',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});if(!r.ok)throw Error();setData(await r.json());setStatus('')}
  catch{setData(null);setStatus('Business overview unavailable. Check your sign-in and refresh.')}finally{setBusy(false)}
 },[]);
 useEffect(()=>{void refresh()},[refresh]);
 useEffect(()=>{if(section!=='overview')return;const id=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},60000);return ()=>clearInterval(id)},[section,refresh]);
 const tile=(title:string,value:string|number)=><div className="ao-tile"><small>{title}</small><strong>{value}</strong></div>;
 return <section className="ao-panel ao-dashboard"><div className="ao-admin-title"><span>EL SAYYEED SUB</span><h2>Admin centre</h2><small>Owner workspace</small></div><div className="ao-nav"><button aria-pressed={section==='overview'} onClick={()=>setSection('overview')}>Overview</button><button aria-pressed={section==='pricing'} onClick={()=>setSection('pricing')}>Pricing & services</button><button aria-pressed={section==='data'} onClick={()=>setSection('data')}>Buy Data</button><button aria-pressed={section==='dataorders'} onClick={()=>setSection('dataorders')}>Data orders</button><button aria-pressed={section==='customers'} onClick={()=>setSection('customers')}>Customers</button><button aria-pressed={section==='orders'} onClick={()=>setSection('orders')}>Transactions</button><button aria-pressed={section==='deposits'} onClick={()=>setSection('deposits')}>Deposits</button><button aria-pressed={section==='report'} onClick={()=>setSection('report')}>Reports</button><button aria-pressed={section==='banners'} onClick={()=>setSection('banners')}>Banners</button></div>{section==='banners'?<AdminBanners/>:section==='pricing'?<AdminPricing/>:section==='data'?<CustomerDataCheckout scope="admin" onHistory={()=>setSection('dataorders')}/>:section==='dataorders'?<CustomerDataReview go={()=>setSection('data')}/>:section!=='overview'?<AdminRecords key={section} view={section}/>:<>
  <div className="ao-overview-layout"><section className="ao-surface ao-full"><div className="ao-head"><div><h3>Business overview</h3><small>{data?'Updated '+date(data.updatedAt):'Private owner dashboard'}</small></div><button className="outline" disabled={busy} onClick={refresh}>{busy?'Checking…':'Refresh'}</button></div>
  {status&&<p role="status">{status}</p>}
  {data&&<div className="ao-grid">{tile('Assigned accounts',data.accounts)}{tile('Recorded orders',data.orderCount)}{tile('Pending orders',data.pending)}{tile('Deposits to review',data.depositReview)}</div>}</section>{data&&<>
<section className="ao-surface ao-full">
   <h4>Wallet & sales</h4><small>Latest {data.recent.orders} orders and {data.recent.deposits} deposits (up to 100 each)</small>
   <div className="ao-grid">{tile('Credited deposits',money(data.recent.credited))}{tile('Deposit fees',money(data.recent.fees))}{tile('Successful sales',money(data.recent.revenue))}{tile('Quoted gross margin',data.recent.tracked?money(data.recent.quotedMargin):'Not recorded')}</div>
   <small>Margin uses recorded supplier quotes on reconciled orders, not final business profit.</small>
   </section><section className="ao-surface"><h4>Provider wallets</h4><div className="ao-grid">{data.providers?.map(p=><div className="ao-tile" key={p.name}><small>{p.name} balance</small><strong>{p.balance===null?'Unavailable':money(p.balance)}</strong><small>Checkout capacity: {money(p.available)}</small></div>)}</div>
   </section><section className="ao-surface"><h4>Service readiness</h4>
   <div className="ao-status"><span>Public bank funding</span><b>{data.funding.public?'Enabled':'Awaiting approval'}</b></div>
   <div className="ao-status"><span>Operator bank funding</span><b>{data.funding.operator?'Enabled':'Unavailable'}</b></div>
   {data.data.map(p=><div className="ao-supplier" key={p.processor}><strong>{p.processor==='tosy'?'Tosy':'Alrahuz'}</strong><div className="ao-status"><span>Purchasable plans</span><b>{p.available} / {p.offers}</b></div><div className="ao-status"><span>Available spending ceiling</span><b>{money(p.ceiling)}</b></div><div className="ao-status"><span>Live catalogue configuration</span><b>{p.automaticPriceConfigured?'Configured':'Not configured'}</b></div></div>)}
   <div className="ao-status"><span>Identity verification pilot</span><b>{data.pilots.kyc?'Configured':'Not enabled'}</b></div><div className="ao-status"><span>Bank transfer pilot</span><b>{data.pilots.transfer?'Configured':'Not enabled'}</b></div>
   </section><section className="ao-surface"><h4>Recent orders</h4>{data.recentOrders.length?data.recentOrders.map(o=><div className="ao-row" key={o.ref}><div><strong>{o.service}</strong><small>{date(o.createdAt)} · {o.ref.slice(0,8)}</small></div><div><strong>{money(o.cost)}</strong><small>{o.state}</small></div></div>):<p>No orders recorded.</p>}
   </section><section className="ao-surface"><h4>Recent deposits</h4>{data.recentDeposits.length?data.recentDeposits.map((d,i)=><div className="ao-row" key={d.createdAt+i}><div><strong>{d.state==='credited'?'Deposit credited':'Review required'}</strong><small>{date(d.createdAt)} · fee {money(d.fee)}</small></div><div><strong>{money(d.gross)}</strong><small>{d.state==='credited'?'Net '+money(d.credit):'Not credited'}</small></div></div>):<p>No deposits recorded.</p>}</section>
  </>}</div>
 </>}
 </section>
}
